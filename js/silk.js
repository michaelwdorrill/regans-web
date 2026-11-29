/* Shared silk helpers: SVG creation, writing text as strands, and the Weaver,
 * which animates strands being laid down with the spider at the tip.
 */
(function () {
  const NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Write lines of text as silk into `parent`.
   * opts: { x, y (top-left of block), s (scale), lineAlign: 'center'|'left', width (block width for centering),
   *         lineHeight (units), strokeWidth (px), cls }
   * Returns { group, strands: [{ path, map }], bbox }.
   * `map(pt)` converts a point on the strand to SVG coordinates.
   */
  function writeLines(parent, lines, opts) {
    const F = window.SilkFont;
    const s = opts.s;
    const lh = opts.lineHeight || F.LINE;
    const g = el('g', { class: opts.cls || 'silk-text' }, parent);
    const strands = [];
    let maxW = 0;
    const layouts = lines.map((ln) => {
      const L = F.layout(ln);
      maxW = Math.max(maxW, L.width);
      return L;
    });
    const blockW = opts.width != null ? opts.width : maxW * s;
    layouts.forEach((L, li) => {
      const lx = opts.x + (opts.lineAlign === 'left' ? 0 : (blockW - L.width * s) / 2);
      const ly = opts.y + li * lh * s;
      strands.push(...placeLayout(g, L, lx, ly, s, opts.strokeWidth));
    });
    const h = ((lines.length - 1) * lh + F.CAP) * s;
    return { group: g, strands, bbox: { x: opts.x, y: opts.y, w: blockW, h } };
  }

  let lineCounter = 0;
  let glyphCounter = 0;

  /** Place a laid-out line with its top-left at (lx, ly) and scale s. */
  function placeLayout(parent, L, lx, ly, s, strokeWidth) {
    const out = [];
    const sw = (strokeWidth || 2) / s;
    const line = ++lineCounter;
    for (const gl of L.glyphs) {
      const gx = lx + gl.x * s;
      const gid = ++glyphCounter;
      const gg = el('g', { transform: `translate(${gx},${ly}) scale(${s})` }, parent);
      for (const d of gl.strands) {
        const p = el('path', { d, 'stroke-width': sw }, gg);
        out.push({ path: p, map: (pt) => ({ x: gx + pt.x * s, y: ly + pt.y * s }), scale: s, gid, line, cap: 10 * s, base: ly + 10 * s });
      }
    }
    return out;
  }

  /* ---------------- Weaver ---------------- */

  function Weaver(spider) {
    const tasks = [];
    let raf = 0;
    let last = 0;
    let resolveDone = null;
    let finished = false;

    const api = {
      running: false,
      /** Lay a strand. strand = {path, map, scale}. speed in px/s (screen). */
      draw(strand, speed) {
        tasks.push({ kind: 'draw', strand, speed });
        return api;
      },
      /** Walk the spider (no silk) to x,y at speed px/s. */
      move(x, y, speed) {
        tasks.push({ kind: 'move', x, y, speed });
        return api;
      },
      wait(ms) {
        tasks.push({ kind: 'wait', ms });
        return api;
      },
      call(fn) {
        tasks.push({ kind: 'call', fn });
        return api;
      },
      /** Hide every queued strand until its turn. */
      prepare() {
        for (const t of tasks) if (t.kind === 'draw') t.strand.path.style.visibility = 'hidden';
        return api;
      },
      run() {
        api.running = true;
        if (reducedMotion()) {
          api.finish();
          return Promise.resolve();
        }
        return new Promise((res) => {
          resolveDone = res;
          last = performance.now();
          raf = requestAnimationFrame(tick);
        });
      },
      /** Complete everything immediately (skip). */
      finish() {
        cancelAnimationFrame(raf);
        let lastPos = null;
        while (tasks.length) {
          const t = tasks.shift();
          if (t.kind === 'draw') {
            reveal(t.strand.path);
            const P = t.strand.path;
            const L = P.getTotalLength();
            lastPos = t.strand.map(P.getPointAtLength(L));
          } else if (t.kind === 'move') {
            lastPos = { x: t.x, y: t.y };
          } else if (t.kind === 'call') {
            t.fn();
          }
        }
        if (lastPos && spider) spider.jump(lastPos.x, lastPos.y);
        done();
      },
    };

    function reveal(p) {
      p.style.visibility = '';
      p.style.strokeDasharray = '';
      p.style.strokeDashoffset = '';
    }

    function done() {
      if (finished) return;
      finished = true;
      api.running = false;
      if (resolveDone) resolveDone();
    }

    function tick(now) {
      let budget = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (budget > 0 && tasks.length) {
        budget = step(tasks[0], budget);
        if (budget >= 0) tasks.shift();
        else budget = 0;
      }
      if (tasks.length) raf = requestAnimationFrame(tick);
      else done();
    }

    // Returns leftover time (>=0) when the task completes, or -1 if still running.
    function step(t, dt) {
      if (t.kind === 'call') {
        t.fn();
        return dt;
      }
      if (t.kind === 'wait') {
        t.el = (t.el || 0) + dt * 1000;
        return t.el >= t.ms ? (t.el - t.ms) / 1000 : -1;
      }
      if (t.kind === 'move') {
        if (!t.init) {
          t.init = true;
          t.fx = spider.x;
          t.fy = spider.y;
          t.dur = Math.hypot(t.x - t.fx, t.y - t.fy) / t.speed;
          t.el = 0;
        }
        t.el += dt;
        const p = t.dur ? Math.min(1, t.el / t.dur) : 1;
        spider.setPos(t.fx + (t.x - t.fx) * p, t.fy + (t.y - t.fy) * p);
        return p >= 1 ? t.el - t.dur : -1;
      }
      // draw
      const P = t.strand.path;
      if (!t.init) {
        t.init = true;
        t.L = P.getTotalLength();
        t.dur = (t.L * t.strand.scale) / t.speed;
        t.el = 0;
        P.style.visibility = '';
        P.style.strokeDasharray = `${t.L} ${t.L + 2}`;
        P.style.strokeDashoffset = t.L;
      }
      t.el += dt;
      const p = t.dur ? Math.min(1, t.el / t.dur) : 1;
      P.style.strokeDashoffset = t.L * (1 - p);
      const pt = t.strand.map(P.getPointAtLength(t.L * p));
      spider.setPos(pt.x, pt.y);
      if (p >= 1) {
        reveal(P);
        return t.el - t.dur;
      }
      return -1;
    }

    return api;
  }

  /** Sum the on-screen length of strands. */
  function lengthOf(strands) {
    let sum = 0;
    for (const st of strands) sum += st.path.getTotalLength() * st.scale;
    return sum;
  }

  /** Queue a set of strands, walking between them. */
  function queueStrands(w, strands, speed, moveSpeed) {
    for (const st of strands) {
      const P = st.path;
      const a = st.map(P.getPointAtLength(0));
      w.move(a.x, a.y, moveSpeed);
      w.draw(st, speed);
    }
  }

  /** A plain screen-space strand from path data. */
  function strand(parent, d, attrs) {
    const p = el('path', Object.assign({ d }, attrs || {}), parent);
    return { path: p, map: (pt) => pt, scale: 1 };
  }

  /**
   * Turn clean glyph strands into a spider's scrawl. Silk can only stretch in
   * straight lines between anchor points, so every stroke becomes a chain of
   * straight segments with jittered corners. Each letter gets its own tilt,
   * size and baseline wobble; threads overshoot their ends a little; and the
   * spider strings a joining thread from each letter to the next.
   * The original glyph paths are removed.
   * Returns [{ path, map, scale, pts, gid }] where pts are evenly spaced points
   * along the main thread (for hit-testing and walking).
   */
  function weave(strandsIn, parent, opts) {
    const o = Object.assign(
      { passes: 2, gap: 1.2, seed: 1, rot: 7, sc: 0.1, base: 0.07, wave: 0.05, seg: 0.17, jit: 0.028, over: 0.1, joins: true },
      opts || {}
    );
    let seed = (o.seed * 2654435761) >>> 0;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rr = (a) => (rand() - 0.5) * 2 * a;

    // 1. sample every stroke finely, in screen space
    const raw = strandsIn.map((st) => {
      const P = st.path;
      const L = P.getTotalLength();
      const n = Math.max(3, Math.ceil((L * st.scale) / 1.5));
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push(st.map(P.getPointAtLength((L * i) / n)));
      const g = P.parentNode;
      g.removeChild(P);
      if (!g.childNodes.length && g.parentNode) g.parentNode.removeChild(g);
      return { pts, gid: st.gid, line: st.line, cap: st.cap || 10 * st.scale, base: st.base };
    });

    // 2. per-letter wobble: tilt, squash, hop off the baseline
    const glyphs = new Map();
    for (const r of raw) {
      if (!glyphs.has(r.gid)) glyphs.set(r.gid, { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, cap: r.cap });
      const b = glyphs.get(r.gid);
      for (const p of r.pts) {
        b.x0 = Math.min(b.x0, p.x);
        b.x1 = Math.max(b.x1, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.y1 = Math.max(b.y1, p.y);
      }
    }
    const wavePh = rand() * 6.28;
    for (const b of glyphs.values()) {
      const a = (rr(o.rot) * Math.PI) / 180;
      b.cx = (b.x0 + b.x1) / 2;
      b.cy = (b.y0 + b.y1) / 2;
      b.cos = Math.cos(a);
      b.sin = Math.sin(a);
      b.sx = 1 + rr(o.sc);
      b.sy = 1 + rr(o.sc);
      b.dx = rr(o.base * 0.5) * b.cap;
      b.dy = rr(o.base) * b.cap + Math.sin(b.cx / (b.cap * 2.2) + wavePh) * o.wave * b.cap;
    }
    const warp = (p, b) => {
      const x = (p.x - b.cx) * b.sx;
      const y = (p.y - b.cy) * b.sy;
      return { x: b.cx + x * b.cos - y * b.sin + b.dx, y: b.cy + x * b.sin + y * b.cos + b.dy };
    };

    // 3. straight-segment simplification with corners kept
    const out = [];
    const lineOf = (r) => r.line;
    const byGlyph = new Map();
    for (const r of raw) {
      const b = glyphs.get(r.gid);
      const pts = r.pts.map((p) => warp(p, b));
      const cap = r.cap;
      const segLen = cap * o.seg;
      const win = Math.max(2, Math.round((cap * 0.05) / 1.5));
      const turn = (i) => {
        const a = pts[Math.max(0, i - win)];
        const c = pts[i];
        const d = pts[Math.min(pts.length - 1, i + win)];
        const a1 = Math.atan2(c.y - a.y, c.x - a.x);
        const a2 = Math.atan2(d.y - c.y, d.x - c.x);
        let t = Math.abs(a2 - a1);
        if (t > Math.PI) t = 2 * Math.PI - t;
        return t;
      };
      const verts = [pts[0]];
      let acc = 0;
      let target = segLen * (0.7 + rand() * 0.6);
      for (let i = 1; i < pts.length - 1; i++) {
        acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        const isCorner = turn(i) > 0.9 && turn(i) >= turn(i - 1) && turn(i) >= turn(i + 1);
        if ((isCorner && acc > segLen * 0.3) || acc >= target) {
          verts.push(pts[i]);
          acc = 0;
          target = segLen * (0.7 + rand() * 0.6);
        }
      }
      const lastP = pts[pts.length - 1];
      const closed = Math.hypot(lastP.x - pts[0].x, lastP.y - pts[0].y) < cap * 0.05;
      verts.push(closed ? { x: pts[0].x, y: pts[0].y } : lastP);
      // jitter anchor points; a closed loop overlaps where it started
      const J = verts.map((v) => ({ x: v.x + rr(cap * o.jit), y: v.y + rr(cap * o.jit) }));
      if (closed) {
        J[J.length - 1] = { x: J[0].x + rr(cap * 0.04), y: J[0].y + rr(cap * 0.04) };
      }
      // overshoot the loose ends, as silk does when it's pulled past an anchor
      const ext = (a, b2) => {
        const dx = a.x - b2.x;
        const dy = a.y - b2.y;
        const d = Math.hypot(dx, dy) || 1;
        const e = cap * o.over * rand();
        return { x: a.x + (dx / d) * e, y: a.y + (dy / d) * e };
      };
      if (J.length >= 2) {
        J[0] = ext(J[0], J[1]);
        if (!closed) J[J.length - 1] = ext(J[J.length - 1], J[J.length - 2]);
      }
      // several passes along the same anchors, each slightly off
      const parts = [];
      for (let k = 0; k < o.passes; k++) {
        const off = (k - (o.passes - 1) / 2) * o.gap;
        const order = k % 2 === 0 ? J : J.slice().reverse();
        order.forEach((v, i) => {
          const a = order[Math.max(0, i - 1)];
          const c = order[Math.min(order.length - 1, i + 1)];
          const dx = c.x - a.x;
          const dy = c.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const w = off + rr(o.gap * 0.45);
          parts.push(`${(v.x + (-dy / d) * w).toFixed(1)},${(v.y + (dx / d) * w).toFixed(1)}`);
        });
      }
      const path = el('path', { d: 'M' + parts.join(' L') }, parent);
      // evenly spaced points along the main thread
      const even = [];
      for (let i = 0; i < J.length - 1; i++) {
        const a = J[i];
        const c = J[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 3));
        for (let q = 0; q < n; q++) even.push({ x: a.x + ((c.x - a.x) * q) / n, y: a.y + ((c.y - a.y) * q) / n });
      }
      even.push(J[J.length - 1]);
      const s = { path, map: (pt) => pt, scale: 1, pts: even, gid: r.gid, line: lineOf(r), cap, base: r.base };
      out.push(s);
      if (!byGlyph.has(r.gid)) byGlyph.set(r.gid, []);
      byGlyph.get(r.gid).push(s);
    }

    if (!o.joins) return out;

    // 4. joining threads between neighbouring letters on the same line
    const result = [];
    const gids = [...byGlyph.keys()];
    gids.forEach((gid, gi) => {
      const mine = byGlyph.get(gid);
      result.push(...mine);
      const nextGid = gids[gi + 1];
      if (nextGid == null) return;
      const next = byGlyph.get(nextGid);
      if (next[0].line !== mine[0].line) return;
      const cap = mine[0].cap;
      const base = mine[0].base;
      // joins run along the baseline, like cursive connectors, so they never look like a crossbar
      const nearBase = (p) => base == null || Math.abs(p.y - base) < cap * 0.22;
      const A = mine.flatMap((s) => s.pts).filter(nearBase);
      const B = next.flatMap((s) => s.pts).filter(nearBase);
      let best = null;
      let bd = Infinity;
      for (let i = 0; i < A.length; i++)
        for (let j = 0; j < B.length; j++) {
          // prefer joins in the lower half, like handwriting
          const d = Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y);
          if (d < bd) {
            bd = d;
            best = [A[i], B[j]];
          }
        }
      if (!best) return;
      const [a, c] = best;
      const gapD = Math.hypot(c.x - a.x, c.y - a.y);
      if (gapD < 2 || gapD > cap * 0.45) return;
      const mx = (a.x + c.x) / 2;
      const my = (a.y + c.y) / 2 + gapD * 0.12;
      const path = el('path', { d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${c.x.toFixed(1)},${c.y.toFixed(1)}`, class: 'join' }, parent);
      const pts = [];
      for (let q = 0; q <= 6; q++) {
        const t = q / 6;
        pts.push({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * c.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * c.y });
      }
      result.push({ path, map: (pt) => pt, scale: 1, pts, gid, line: mine[0].line, cap, join: true });
    });
    return result;
  }

  window.Silk = { el, writeLines, placeLayout, Weaver, lengthOf, queueStrands, strand, reducedMotion, weave };
})();
