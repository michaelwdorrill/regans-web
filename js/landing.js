/* Landing view: the doorway, the orb web, the words woven into it,
 * and the spider that follows the pointer along the silk.
 */
(function () {
  const { el, placeLayout, Weaver, lengthOf, strand, weave } = window.Silk;
  const F = window.SilkFont;

  const LABELS = [
    { key: 'death-doula', land: ['Death', 'Doula'], port: ['Death', 'Doula'], name: 'Death Doula' },
    { key: 'whore-hole', land: ['Whore', 'Hole'], port: ['Whore', 'Hole'], name: 'Whore Hole' },
    { key: 'schedule', land: ['Schedule Call', 'With Michael'], port: ['Schedule', 'Call With', 'Michael'], name: 'Schedule Call With Michael' },
    { key: 'safety-team', land: ['Safety', 'Team'], port: ['Safety', 'Team'], name: 'Safety Team' },
  ];
  // Positions are fractions of the doorway opening: TL, TR, BL, BR.
  const LAYOUT = {
    land: { pos: [[0.19, 0.21], [0.81, 0.21], [0.19, 0.79], [0.81, 0.79]], box: [0.3, 0.24], center: [0.4, 0.33], spokes: 20 },
    port: { pos: [[0.26, 0.14], [0.74, 0.14], [0.26, 0.86], [0.74, 0.86]], box: [0.43, 0.16], center: [0.76, 0.24], spokes: 16 },
  };
  const WRITE_ORDER = [0, 1, 3, 2]; // TL, TR, BR, BL: clockwise around the web

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  let state = null; // current build
  let hasWoven = false;

  /* ---------- graph for walking on silk ---------- */
  function Graph() {
    const nodes = [];
    const STEP = 12;
    const g = {
      nodes,
      add(x, y) {
        nodes.push({ x, y, adj: [] });
        return nodes.length - 1;
      },
      link(a, b) {
        const w = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
        nodes[a].adj.push(b, w);
        nodes[b].adj.push(a, w);
      },
      /** Connect key nodes a and b along curve fn(t), adding intermediate nodes. */
      curve(a, b, fn) {
        let len = 0;
        let p = fn(0);
        for (let i = 1; i <= 16; i++) {
          const q = fn(i / 16);
          len += Math.hypot(q.x - p.x, q.y - p.y);
          p = q;
        }
        const n = Math.max(1, Math.ceil(len / STEP));
        let prev = a;
        for (let k = 1; k < n; k++) {
          const q = fn(k / n);
          const id = g.add(q.x, q.y);
          g.link(prev, id);
          prev = id;
        }
        g.link(prev, b);
      },
      line(a, b) {
        const A = nodes[a];
        const B = nodes[b];
        g.curve(a, b, (t) => ({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t }));
      },
      nearest(x, y) {
        let best = -1;
        let bd = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          const d = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        return best;
      },
      /** Dijkstra from src: returns {dist, pred}; pred points one step toward src. */
      from(src) {
        const n = nodes.length;
        const dist = new Float64Array(n).fill(Infinity);
        const pred = new Int32Array(n).fill(-1);
        const heap = [[0, src]];
        dist[src] = 0;
        while (heap.length) {
          const [d, u] = pop(heap);
          if (d > dist[u]) continue;
          const adj = nodes[u].adj;
          for (let i = 0; i < adj.length; i += 2) {
            const v = adj[i];
            const nd = d + adj[i + 1];
            if (nd < dist[v]) {
              dist[v] = nd;
              pred[v] = u;
              push(heap, [nd, v]);
            }
          }
        }
        return { dist, pred };
      },
    };
    return g;
  }
  function push(h, item) {
    h.push(item);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  function pop(h) {
    const top = h[0];
    const last = h.pop();
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && h[l][0] < h[m][0]) m = l;
        if (r < h.length && h[r][0] < h[m][0]) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return top;
  }

  /* ---------- build ---------- */
  function build(container, animate) {
    teardown();
    container.innerHTML = '';
    const W = container.clientWidth;
    const H = container.clientHeight;
    if (W < 120 || H < 120) {
      // not laid out yet (hidden tab or zero-size frame): try again next frame
      requestAnimationFrame(() => !container.hidden && build(container, animate));
      return;
    }
    const portrait = H > W * 1.05;
    const cfg = portrait ? LAYOUT.port : LAYOUT.land;
    const minD = Math.min(W, H);
    const rand = rng(7 + (portrait ? 1 : 0));

    const svg = el('svg', { class: 'landing-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img' }, container);
    el('title', {}, svg).textContent = "Regan's Web";

    // geometry
    const m = Math.round(clamp(minD * 0.035, 8, 34));
    const t = Math.round(clamp(minD * 0.045, 14, 42));
    const floor = Math.round(t * 0.5);
    const O = { x0: m + t, y0: m + t, x1: W - m - t, y1: H - floor };
    const ow = O.x1 - O.x0;
    const oh = O.y1 - O.y0;
    const cx = (O.x0 + O.x1) / 2;
    const cy = (O.y0 + O.y1) / 2;

    /* defs */
    const defs = el('defs', {}, svg);
    const night = el('radialGradient', { id: 'night', cx: '50%', cy: '42%', r: '75%' }, defs);
    el('stop', { offset: '0', 'stop-color': '#2a3953' }, night);
    el('stop', { offset: '0.55', 'stop-color': '#131b2a' }, night);
    el('stop', { offset: '1', 'stop-color': '#07090f' }, night);
    const woodV = el('linearGradient', { id: 'woodV', x1: '0', y1: '0', x2: '1', y2: '0' }, defs);
    [['0', '#22150e'], ['0.25', '#4e3424'], ['0.55', '#654531'], ['0.85', '#45301f'], ['1', '#1d120c']].forEach(([o, c]) =>
      el('stop', { offset: o, 'stop-color': c }, woodV)
    );
    const woodH = el('linearGradient', { id: 'woodH', x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    [['0', '#22150e'], ['0.3', '#5a3c29'], ['0.7', '#4b3221'], ['1', '#1d120c']].forEach(([o, c]) =>
      el('stop', { offset: o, 'stop-color': c }, woodH)
    );
    const glow = el('filter', { id: 'glow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    el('feGaussianBlur', { stdDeviation: '1.6', result: 'b' }, glow);
    const merge = el('feMerge', {}, glow);
    el('feMergeNode', { in: 'b' }, merge);
    el('feMergeNode', { in: 'SourceGraphic' }, merge);
    const soft = el('filter', { id: 'soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
    el('feGaussianBlur', { stdDeviation: String(Math.round(minD * 0.02)) }, soft);

    /* doorway interior */
    el('rect', { x: O.x0, y: O.y0, width: ow, height: oh, fill: 'url(#night)' }, svg);
    const stars = el('g', { class: 'stars' }, svg);
    for (let i = 0; i < Math.round((ow * oh) / 9000); i++) {
      el('circle', { cx: O.x0 + rand() * ow, cy: O.y0 + rand() * oh * 0.8, r: (0.4 + rand() * 0.9).toFixed(2), opacity: (0.15 + rand() * 0.45).toFixed(2) }, stars);
    }

    /* door frame (mitred casing) */
    const fx0 = m;
    const fx1 = W - m;
    const fy0 = m;
    const frame = el('g', { class: 'frame' }, svg);
    el('polygon', { points: `${fx0},${fy0} ${fx1},${fy0} ${fx1 - t},${fy0 + t} ${fx0 + t},${fy0 + t}`, fill: 'url(#woodH)' }, frame);
    el('polygon', { points: `${fx0},${fy0} ${fx0 + t},${fy0 + t} ${fx0 + t},${H} ${fx0},${H}`, fill: 'url(#woodV)' }, frame);
    el('polygon', { points: `${fx1},${fy0} ${fx1},${H} ${fx1 - t},${H} ${fx1 - t},${fy0 + t}`, fill: 'url(#woodV)' }, frame);
    el('rect', { x: O.x0, y: O.y1, width: ow, height: floor, fill: '#2b1d14' }, frame);
    const grain = el('g', { class: 'grain' }, frame);
    for (let i = 1; i <= 3; i++) {
      const gxL = fx0 + (t * i) / 4;
      const gxR = fx1 - (t * i) / 4;
      const w1 = (rand() - 0.5) * 3;
      el('path', { d: `M${gxL},${fy0 + (t * i) / 4} C${gxL + w1},${H * 0.35} ${gxL - w1},${H * 0.65} ${gxL + w1 * 0.5},${H}` }, grain);
      el('path', { d: `M${gxR},${fy0 + (t * i) / 4} C${gxR - w1},${H * 0.4} ${gxR + w1},${H * 0.7} ${gxR},${H}` }, grain);
      const gy = fy0 + (t * i) / 4;
      el('path', { d: `M${fx0 + (t * i) / 4},${gy} C${W * 0.35},${gy + w1} ${W * 0.65},${gy - w1} ${fx1 - (t * i) / 4},${gy}` }, grain);
    }
    el('rect', { x: O.x0 - 1, y: O.y0 - 1, width: ow + 2, height: oh + 1, class: 'frame-edge' }, frame);

    /* ---------- layers ---------- */
    const web = el('g', { class: 'web' }, svg);
    const spokeG = el('g', { class: 'spokes' }, web);
    const spiralG = el('g', { class: 'spiral' }, web);
    const tieG = el('g', { class: 'ties' }, web);
    const textLayer = el('g', { class: 'words' }, svg);
    const linkLayer = el('g', { class: 'links' }, svg);

    /* ---------- words, woven as silk ---------- */
    const capPx = (s) => F.CAP * s;
    const clear = (s) => clamp(capPx(s) * 0.15, 5, 16);

    // centre: Regan's / Web .site
    const wReg = F.measure("Regan's");
    const wWeb = F.measure('Web');
    const wSite = F.measure('.site');
    const k = 0.36;
    const gap = 1.3;
    const needW = Math.max(wReg, wWeb + 2 * (gap + wSite * k));
    const needH = F.LINE + F.CAP;
    const cs = Math.min((ow * cfg.center[0]) / needW, (oh * cfg.center[1]) / needH);
    const centerTop = cy - (needH * cs) / 2;
    const regL = F.layout("Regan's");
    const webL = F.layout('Web');
    const siteL = F.layout('.site');
    const centerG = el('g', { class: 'label center' }, textLayer);
    const rawCenter = [
      ...placeLayout(centerG, regL, cx - (regL.width * cs) / 2, centerTop, cs, 1),
      ...placeLayout(centerG, webL, cx - (webL.width * cs) / 2, centerTop + F.LINE * cs, cs, 1),
    ];
    const rawSite = placeLayout(centerG, siteL, cx + (webL.width * cs) / 2 + gap * cs, centerTop + F.LINE * cs + F.CAP * cs * (1 - k), cs * k, 1);
    const centerStrands = [
      ...weave(rawCenter, centerG, { passes: cs > 6 ? 3 : 2, gap: 1.4, seed: 11 }),
      ...weave(rawSite, centerG, { passes: 2, gap: 0.9, seed: 12, seg: 0.24, rot: 3, jit: 0.02, base: 0.04, joins: false }),
    ];
    const cHalfW = Math.max(regL.width / 2, webL.width / 2 + gap + siteL.width * k) * cs;
    const cHalfH = (needH * cs) / 2;

    // corners
    const lk = portrait ? 'port' : 'land';
    let ls = cs * 0.62;
    for (const L of LABELS) {
      const lines = L[lk];
      const mw = Math.max(...lines.map(F.measure));
      const hh = (lines.length - 1) * F.LINE + F.CAP;
      ls = Math.min(ls, (ow * cfg.box[0]) / mw, (oh * cfg.box[1]) / hh);
    }
    const boxes = [];
    const labelGroups = [];
    const cornerStrands = [];
    LABELS.forEach((L, i) => {
      const lines = L[lk];
      const mw = Math.max(...lines.map(F.measure)) * ls;
      const hh = ((lines.length - 1) * F.LINE + F.CAP) * ls;
      const px = O.x0 + ow * cfg.pos[i][0];
      const py = O.y0 + oh * cfg.pos[i][1];
      const g = el('g', { class: 'label' }, textLayer);
      const raw = [];
      lines.forEach((ln, li) => {
        const lay = F.layout(ln);
        raw.push(...placeLayout(g, lay, px - (lay.width * ls) / 2, py - hh / 2 + li * F.LINE * ls, ls, 1));
      });
      const p = capPx(ls) * 0.45;
      boxes.push({ x0: px - mw / 2 - p, y0: py - hh / 2 - p, x1: px + mw / 2 + p, y1: py + hh / 2 + p * 1.2 });
      labelGroups.push(g);
      cornerStrands.push(weave(raw, g, { passes: 2, gap: 1.1, seed: 20 + i, seg: 0.2 }));
    });

    /* ---------- walking graph + text point index ---------- */
    const G = Graph();
    const CENTER = 4;
    const textPts = [];
    const clr = [...LABELS.map(() => clear(ls)), clear(cs)];
    const addTextStrands = (strands, label) => {
      for (const st of strands) {
        let prevNode = -1;
        st.pts.forEach((p, i) => {
          const tp = { x: p.x, y: p.y, label, node: -1, gid: st.gid, line: st.line, join: !!st.join };
          if (i % 2 === 0 || i === st.pts.length - 1) {
            tp.node = G.add(p.x, p.y);
            if (prevNode >= 0) G.link(prevNode, tp.node);
            prevNode = tp.node;
          }
          textPts.push(tp);
        });
      }
    };
    addTextStrands(centerStrands, CENTER);
    cornerStrands.forEach((s, i) => addTextStrands(s, i));
    const textNodeEnd = G.nodes.length;
    const CELL = Math.max(...clr) + 1;
    const grid = new Map();
    textPts.forEach((p, i) => {
      const key = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    });
    const blockedBy = (x, y) => {
      const gx = Math.floor(x / CELL);
      const gy = Math.floor(y / CELL);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const list = grid.get(`${gx + a},${gy + b}`);
          if (!list) continue;
          for (const i of list) {
            const p = textPts[i];
            if ((p.x - x) ** 2 + (p.y - y) ** 2 < clr[p.label] ** 2) return p.label;
          }
        }
      return -1;
    };
    const nearestText = (x, y, maxR) => {
      const R = Math.ceil(maxR / CELL);
      const gx = Math.floor(x / CELL);
      const gy = Math.floor(y / CELL);
      let best = null;
      let bd = maxR * maxR;
      for (let a = -R; a <= R; a++)
        for (let b = -R; b <= R; b++) {
          const list = grid.get(`${gx + a},${gy + b}`);
          if (!list) continue;
          for (const i of list) {
            const p = textPts[i];
            if (p.node < 0) continue;
            const d = (p.x - x) ** 2 + (p.y - y) ** 2;
            if (d < bd) {
              bd = d;
              best = p;
            }
          }
        }
      return best;
    };

    /* ---------- spokes: one straight thread each, from the hub through the words ---------- */
    const N = cfg.spokes;
    const step = (Math.PI * 2) / N;
    const hubR = clamp(minD * 0.022, 7, 16);
    const nearText = (x, y, r) => {
      const t = nearestText(x, y, r);
      return t;
    };
    const spokes = [];
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + i * step + (i ? (rand() - 0.5) * step * 0.36 : 0);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const tx = c > 1e-6 ? (O.x1 - cx) / c : c < -1e-6 ? (O.x0 - cx) / c : Infinity;
      const ty = s > 1e-6 ? (O.y1 - cy) / s : s < -1e-6 ? (O.y0 - cy) / s : Infinity;
      const L = Math.min(tx, ty);
      const at = (r) => ({ x: cx + c * r, y: cy + s * r });
      // where does the centre text end along this spoke? the spiral starts past it
      const ell = 1 / Math.sqrt((c / (cHalfW * 1.05)) ** 2 + (s / (cHalfH * 1.1)) ** 2);
      let rIn = Math.min(ell, L * 0.6);
      const crossings = [];
      let lastCross = -Infinity;
      for (let r = hubR; r <= L; r += 2) {
        const p = at(r);
        const b = blockedBy(p.x, p.y);
        if (b === CENTER && r < L * 0.8) rIn = Math.max(rIn, r);
        if (b >= 0 && r - lastCross > 10) {
          const t = nearText(p.x, p.y, 3);
          if (t) {
            crossings.push({ r, to: t });
            lastCross = r;
          }
        }
      }
      spokes.push({ c, s, L, at, rIn, crossings, start: at(hubR), end: at(L) });
    }

    /* ---------- capture spiral, outside-in, hugging the words ---------- */
    const spacing = clamp(minD / 24, 15, 34);
    const avgGap = spokes.reduce((acc, sp) => acc + (sp.L * 0.97 - sp.rIn), 0) / N;
    const T = Math.round(clamp(avgGap / spacing, 4, 18));
    const total = T * N;
    const spiral = [];
    for (let gi = 0; gi <= total; gi++) {
      const sp = spokes[gi % N];
      const u = gi / total;
      const a0 = sp.rIn + spacing * 0.45;
      const r = a0 + u * (sp.L * 0.97 - a0);
      const p = sp.at(r);
      spiral.push({ x: p.x, y: p.y, r, spoke: gi % N, valid: blockedBy(p.x, p.y) < 0, id: -1 });
    }
    const segCtrl = (A, B) => {
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      return { x: mx + (cx - mx) * 0.035, y: my + (cy - my) * 0.035 };
    };
    const quad = (A, C, B, tt) => ({
      x: (1 - tt) * (1 - tt) * A.x + 2 * (1 - tt) * tt * C.x + tt * tt * B.x,
      y: (1 - tt) * (1 - tt) * A.y + 2 * (1 - tt) * tt * C.y + tt * tt * B.y,
    });
    const kept = [];
    for (let gi = 0; gi < total; gi++) {
      const A = spiral[gi];
      const B = spiral[gi + 1];
      let ok = A.valid && B.valid;
      if (ok) {
        const C = segCtrl(A, B);
        for (let q = 1; q < 8 && ok; q++) {
          const p = quad(A, C, B, q / 8);
          if (blockedBy(p.x, p.y) >= 0) ok = false;
        }
      }
      kept[gi] = ok;
    }

    /* ---------- strands ---------- */
    // spokes pass behind the words a little dimmer, so the letters still read
    const mask = el('mask', { id: 'wordMask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H }, defs);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }, mask);
    const mg = el('g', { filter: 'url(#soft)' }, mask);
    for (const b of boxes) el('rect', { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, rx: 16, fill: '#666' }, mg);
    el('ellipse', { cx, cy, rx: cHalfW * 1.02, ry: cHalfH * 1.02, fill: '#555' }, mg);
    spokeG.setAttribute('mask', 'url(#wordMask)');

    const spokeDraw = spokes.map((sp, i) =>
      i === 0
        ? strand(spokeG, `M${sp.end.x},${sp.end.y} L${sp.start.x},${sp.start.y}`)
        : strand(spokeG, `M${sp.start.x},${sp.start.y} L${sp.end.x},${sp.end.y}`)
    );
    // a little hub: two rough rings joining the spokes' inner ends
    const hubRing = (rr) =>
      'M' + spokes.map((sp) => { const p = sp.at(rr); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' L') + ' Z';
    const hubStrands = [strand(spokeG, hubRing(hubR)), strand(spokeG, hubRing(hubR * 1.9))];
    const runs = [];
    let cur = null;
    for (let gi = total - 1; gi >= 0; gi--) {
      if (kept[gi]) {
        const B = spiral[gi + 1];
        const A = spiral[gi];
        const C = segCtrl(A, B);
        if (!cur) cur = { d: `M${B.x.toFixed(1)},${B.y.toFixed(1)}` };
        cur.d += ` Q${C.x.toFixed(1)},${C.y.toFixed(1)} ${A.x.toFixed(1)},${A.y.toFixed(1)}`;
      } else if (cur) {
        runs.push(cur);
        cur = null;
      }
    }
    if (cur) runs.push(cur);
    const spiralStrands = runs.map((r) => strand(spiralG, r.d));

    /* ---------- graph: spokes (hub to frame, attached where they cross letters), spiral, rim ---------- */
    for (const p of spiral) if (p.valid) p.id = G.add(p.x, p.y);
    const endIds = [];
    const hubIds = [];
    const ties = []; // { from: {x,y,id}, to: textPt }
    spokes.forEach((sp, i) => {
      const startId = G.add(sp.start.x, sp.start.y);
      const endId = G.add(sp.end.x, sp.end.y);
      hubIds.push(startId);
      endIds.push(endId);
      const keys = [];
      for (let gi = i; gi <= total; gi += N) if (spiral[gi].valid) keys.push({ r: spiral[gi].r, id: spiral[gi].id });
      for (const cr of sp.crossings) {
        const p = sp.at(cr.r);
        const id = G.add(p.x, p.y);
        G.link(id, cr.to.node);
        keys.push({ r: cr.r, id });
      }
      keys.sort((a, b) => a.r - b.r);
      let prev = startId;
      for (const kk of keys) {
        G.line(prev, kk.id);
        prev = kk.id;
      }
      G.line(prev, endId);
    });
    for (let i = 0; i < N; i++) G.line(hubIds[i], hubIds[(i + 1) % N]);
    for (let gi = 0; gi < total; gi++) {
      if (!kept[gi]) continue;
      const A = spiral[gi];
      const B = spiral[gi + 1];
      const C = segCtrl(A, B);
      G.curve(A.id, B.id, (tt) => quad(A, C, B, tt));
    }
    // spiral ends that stop at a word get tied to it
    for (let gi = 0; gi <= total; gi++) {
      const p = spiral[gi];
      if (!p.valid) continue;
      const before = gi > 0 && kept[gi - 1];
      const after = gi < total && kept[gi];
      if (before === after) continue;
      const t = nearestText(p.x, p.y, spacing * 1.6);
      if (t) ties.push({ from: { x: p.x, y: p.y, id: p.id }, to: t });
    }
    const tieStrands = LABELS.map(() => []).concat([[]]);
    for (const t of ties) {
      G.line(t.from.id, t.to.node);
      tieStrands[t.to.label].push(strand(tieG, `M${t.from.x.toFixed(1)},${t.from.y.toFixed(1)} L${t.to.x.toFixed(1)},${t.to.y.toFixed(1)}`));
    }
    // the doorway edge
    const per = (p) => {
      if (Math.abs(p.y - O.y0) < 0.5) return p.x - O.x0;
      if (Math.abs(p.x - O.x1) < 0.5) return ow + (p.y - O.y0);
      if (Math.abs(p.y - O.y1) < 0.5) return ow + oh + (O.x1 - p.x);
      return 2 * ow + oh + (O.y1 - p.y);
    };
    const rim = endIds.map((id) => ({ id, k: per(G.nodes[id]) }));
    [[O.x0, O.y0], [O.x1, O.y0], [O.x1, O.y1], [O.x0, O.y1]].forEach(([x, y]) => {
      const id = G.add(x, y);
      rim.push({ id, k: per({ x, y }) });
    });
    rim.sort((a, b) => a.k - b.k);
    for (let i = 0; i < rim.length; i++) G.line(rim[i].id, rim[(i + 1) % rim.length].id);

    /* ---------- connective silk: every letter is guyed out to the web around it ---------- */
    const textNodeCount = textNodeEnd;
    const webNodes = [];
    for (let i = textNodeCount; i < G.nodes.length; i++) {
      const n = G.nodes[i];
      if (blockedBy(n.x, n.y) < 0) webNodes.push(i);
    }
    // is the straight thread from a letter point p to q clear of other letters?
    const clearPath = (p, q, skip, allow) => {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      const n = Math.ceil(d / 3);
      for (let j = 1; j < n; j++) {
        const tt = j / n;
        if (tt * d < skip) continue;
        const b = blockedBy(p.x + (q.x - p.x) * tt, p.y + (q.y - p.y) * tt);
        if (b >= 0 && !(allow && (1 - tt) * d < skip)) return false;
      }
      return true;
    };
    const glyphPts = new Map();
    for (const tp of textPts) {
      if (tp.node < 0 || tp.join) continue;
      if (!glyphPts.has(tp.gid)) glyphPts.set(tp.gid, []);
      glyphPts.get(tp.gid).push(tp);
    }
    const tieKey = new Set();
    const addTie = (a, bx, by, bid, label) => {
      const key = a.node + ':' + bid;
      if (tieKey.has(key)) return;
      tieKey.add(key);
      G.line(a.node, bid);
      tieStrands[label].push(strand(tieG, `M${bx.toFixed(1)},${by.toFixed(1)} L${a.x.toFixed(1)},${a.y.toFixed(1)}`));
    };
    const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];
    for (const pts of glyphPts.values()) {
      const label = pts[0].label;
      const cap = label === CENTER ? capPx(cs) : capPx(ls);
      const reach = Math.max(spacing * 1.7, cap * 0.9);
      const skip = clr[label] * 1.2;
      for (const [dx, dy] of DIRS) {
        // the letter's extreme point in this direction
        let ex = null;
        let best = -Infinity;
        for (const tp of pts) {
          const v = tp.x * dx + tp.y * dy;
          if (v > best) {
            best = v;
            ex = tp;
          }
        }
        let pick = -1;
        let pd = Infinity;
        for (const id of webNodes) {
          const n = G.nodes[id];
          const vx = n.x - ex.x;
          const vy = n.y - ex.y;
          const d = Math.hypot(vx, vy);
          if (d < skip || d > reach) continue;
          if ((vx * dx + vy * dy) / d < 0.6) continue;
          const score = d * (1.6 - (vx * dx + vy * dy) / d);
          if (score < pd && clearPath(ex, n, skip, false)) {
            pd = score;
            pick = id;
          }
        }
        if (pick >= 0) addTie(ex, G.nodes[pick].x, G.nodes[pick].y, pick, label);
      }
    }
    // threads strung between the lines of a label, letter to letter
    const byLabelLine = new Map();
    for (const pts of glyphPts.values()) {
      const k = pts[0].label + '/' + pts[0].line;
      if (!byLabelLine.has(k)) byLabelLine.set(k, []);
      byLabelLine.get(k).push(...pts);
    }
    for (const [k, pts] of byLabelLine) {
      const label = pts[0].label;
      const cap = label === CENTER ? capPx(cs) : capPx(ls);
      const below = [...byLabelLine.entries()].find(([k2, p2]) => k2 !== k && p2[0].label === label && p2[0].line === pts[0].line + 1);
      if (!below) continue;
      const lower = below[1];
      const x0 = Math.max(Math.min(...pts.map((p) => p.x)), Math.min(...lower.map((p) => p.x)));
      const x1 = Math.min(Math.max(...pts.map((p) => p.x)), Math.max(...lower.map((p) => p.x)));
      const n = Math.max(2, Math.round((x1 - x0) / (cap * 0.9)));
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * j) / n;
        let a = null;
        for (const p of pts) if (Math.abs(p.x - x) < cap * 0.35 && (!a || p.y > a.y)) a = p;
        if (!a) continue;
        let b = null;
        let bd = Infinity;
        for (const p of lower) {
          const d = Math.hypot(p.x - a.x, p.y - a.y);
          if (p.y > a.y && d < bd && Math.abs(p.x - a.x) < cap * 0.5) {
            bd = d;
            b = p;
          }
        }
        if (b && bd > clr[label] && bd < cap * 1.6) addTie(a, b.x, b.y, b.node, label);
      }
    }

    /* ---------- links / hover ---------- */
    LABELS.forEach((L, i) => {
      const b = boxes[i];
      const a = el('a', { href: `#/${L.key}`, 'aria-label': L.name, class: 'hit' }, linkLayer);
      el('rect', { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, rx: 14 }, a);
      const on = () => labelGroups[i].classList.add('lit');
      const off = () => labelGroups[i].classList.remove('lit');
      a.addEventListener('mouseenter', on);
      a.addEventListener('mouseleave', off);
      a.addEventListener('focus', on);
      a.addEventListener('blur', off);
    });
    const ca = el('a', { href: '#/', 'aria-label': "Regan's Web: weave it again", class: 'hit' }, linkLayer);
    el('rect', { x: cx - cHalfW, y: cy - cHalfH, width: cHalfW * 2, height: cHalfH * 2, rx: 20 }, ca);
    ca.addEventListener('click', (e) => {
      e.preventDefault();
      if (state && !(state.weaver && state.weaver.running)) build(container, true);
    });

    /* ---------- spider ---------- */
    const spider = window.Spider.create(minD < 520 ? 0.75 : 1);
    spider.attach(svg);
    state = { container, svg, spider, graph: G, weaver: null, follow: null, W, H };

    const homeId = 0; // set below
    void homeId;
    if (!animate || window.Silk.reducedMotion()) {
      const n = G.nearest(spokes[0].start.x, spokes[0].start.y);
      spider.jump(G.nodes[n].x, G.nodes[n].y);
      startFollow(n);
      hasWoven = true;
      return;
    }

    /* ---------- weaving sequence ---------- */
    const w = Weaver(spider);
    state.weaver = w;
    const spokeLen = lengthOf(spokeDraw);
    const spokeSpeed = spokeLen / 1.3;
    const fast = Math.max(spokeSpeed * 3, 1400);
    const top = spokes[0].end;
    spider.jump(top.x, O.y0 - 24);
    spider.face(180);
    w.move(top.x, top.y, 500);
    w.draw(spokeDraw[0], spokeSpeed * 0.8);
    for (let i = 1; i < N; i++) {
      w.move(spokes[i].start.x, spokes[i].start.y, fast);
      w.draw(spokeDraw[i], spokeSpeed);
      w.move(spokes[i].start.x, spokes[i].start.y, fast * 1.4);
    }
    for (const st of hubStrands) {
      const a = st.map(st.path.getPointAtLength(0));
      w.move(a.x, a.y, fast);
      w.draw(st, 260);
    }
    const spiralSpeed = Math.max(400, lengthOf(spiralStrands) / 1.9);
    for (const st of spiralStrands) {
      const a = st.map(st.path.getPointAtLength(0));
      w.move(a.x, a.y, fast);
      w.draw(st, spiralSpeed);
    }
    const writeGroup = (strands, secs) => {
      const sp = Math.max(160, lengthOf(strands) / secs);
      window.Silk.queueStrands(w, strands, sp, Math.max(sp * 1.6, 700));
    };
    writeGroup(centerStrands, 1.6);
    writeGroup(tieStrands[CENTER], 0.8);
    for (const i of WRITE_ORDER) {
      writeGroup(cornerStrands[i], 0.8);
      writeGroup(tieStrands[i], 0.6);
    }
    w.prepare();
    hint(container, true);
    svg.addEventListener(
      'click',
      (e) => {
        if (w.running) {
          e.preventDefault();
          e.stopPropagation();
          w.finish();
        }
      },
      true
    );
    w.run().then(() => {
      if (state && state.weaver === w) {
        hint(container, false);
        hasWoven = true;
        startFollow(G.nearest(spider.x, spider.y));
      }
    });
  }

  function hint(container, show) {
    let h = container.querySelector('.skip-hint');
    if (show && !h) {
      h = document.createElement('div');
      h.className = 'skip-hint';
      h.textContent = 'tap to skip';
      container.appendChild(h);
    } else if (!show && h) {
      h.classList.add('gone');
    }
  }

  /* ---------- follow the pointer along the silk ---------- */
  function startFollow(startNode) {
    const S = state;
    const G = S.graph;
    const sp = S.spider;
    const f = { head: startNode, prev: startNode, route: [], targetNode: startNode, pending: null, raf: 0, last: performance.now() };
    S.follow = f;

    const onMove = (e) => {
      const r = S.svg.getBoundingClientRect();
      f.pending = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    S.svg.addEventListener('pointermove', onMove);
    S.svg.addEventListener('pointerdown', onMove);
    f.cleanup = () => {
      S.svg.removeEventListener('pointermove', onMove);
      S.svg.removeEventListener('pointerdown', onMove);
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - f.last) / 1000);
      f.last = now;
      if (f.pending) {
        const n = G.nearest(f.pending.x, f.pending.y);
        f.pending = null;
        if (n !== f.targetNode) {
          f.targetNode = n;
          const { dist, pred } = G.from(n);
          const H = G.nodes[f.head];
          const P = G.nodes[f.prev];
          const viaHead = Math.hypot(H.x - sp.x, H.y - sp.y) + dist[f.head];
          const viaPrev = Math.hypot(P.x - sp.x, P.y - sp.y) + dist[f.prev];
          if (viaPrev < viaHead) {
            const tmp = f.head;
            f.head = f.prev;
            f.prev = tmp;
          }
          f.route = [];
          let u = f.head;
          while (u !== n && pred[u] !== -1) {
            u = pred[u];
            f.route.push(u);
          }
          f.remain = Math.min(viaHead, viaPrev);
        }
      }
      // walk
      const remain = f.route.length * 12 + Math.hypot(G.nodes[f.head].x - sp.x, G.nodes[f.head].y - sp.y);
      const speed = clamp(260 + remain * 2.6, 260, 1500);
      let budget = speed * dt;
      let x = sp.x;
      let y = sp.y;
      while (budget > 0) {
        const H = G.nodes[f.head];
        const d = Math.hypot(H.x - x, H.y - y);
        if (d <= budget) {
          x = H.x;
          y = H.y;
          budget -= d;
          if (f.route.length) {
            f.prev = f.head;
            f.head = f.route.shift();
          } else break;
        } else {
          x += ((H.x - x) / d) * budget;
          y += ((H.y - y) / d) * budget;
          budget = 0;
        }
      }
      if (x !== sp.x || y !== sp.y) sp.setPos(x, y);
      f.raf = requestAnimationFrame(tick);
    };
    f.raf = requestAnimationFrame(tick);
  }

  function teardown() {
    if (!state) return;
    if (state.weaver && state.weaver.running) state.weaver.finish();
    if (state.follow) {
      cancelAnimationFrame(state.follow.raf);
      state.follow.cleanup && state.follow.cleanup();
    }
    state = null;
  }

  window.Landing = {
    show(container) {
      build(container, !hasWoven);
    },
    resize(container) {
      if (state) build(container, false);
    },
    hide() {
      teardown();
    },
  };
})();
