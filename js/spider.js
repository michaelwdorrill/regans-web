/* The cartoon spider: an SVG <g> that can live in any view's SVG.
 * Coordinates are SVG user units, which equal CSS pixels in this site.
 */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  // Right-side leg rotations (degrees, 0 = pointing right, + = toward the rear).
  const LEG_ANGLES = [-58, -22, 16, 52];
  const LEG_PATH = 'M0,0 L8,-5 L16,1.5';

  function create(scale) {
    const root = el('g', { class: 'spider', 'aria-hidden': 'true' });
    const body = el('g', {});
    root.appendChild(body);

    const legs = [];
    for (const side of [-1, 1]) {
      LEG_ANGLES.forEach((a, i) => {
        const g = el('g', {});
        const inner = el('g', {});
        inner.appendChild(el('path', { d: LEG_PATH, class: 'leg-rim' }));
        inner.appendChild(el('path', { d: LEG_PATH, class: 'leg' }));
        g.appendChild(inner);
        body.appendChild(g);
        legs.push({ g, side, base: a, group: (i + (side > 0 ? 0 : 1)) % 2 });
      });
    }
    // abdomen, head, eyes
    body.appendChild(el('ellipse', { cx: 0, cy: 7, rx: 7.2, ry: 8.6, class: 'abdomen' }));
    body.appendChild(el('ellipse', { cx: -2.4, cy: 4.5, rx: 2, ry: 3, class: 'shine' }));
    body.appendChild(el('circle', { cx: 0, cy: -3.5, r: 5.6, class: 'head' }));
    const eyes = el('g', {});
    eyes.appendChild(el('circle', { cx: -2.3, cy: -5.2, r: 2.3, class: 'eye' }));
    eyes.appendChild(el('circle', { cx: 2.3, cy: -5.2, r: 2.3, class: 'eye' }));
    eyes.appendChild(el('circle', { cx: -2.1, cy: -6, r: 1.1, class: 'pupil' }));
    eyes.appendChild(el('circle', { cx: 2.5, cy: -6, r: 1.1, class: 'pupil' }));
    body.appendChild(eyes);
    body.appendChild(el('path', { d: 'M-1.6,-1.4 Q0,-0.2 1.6,-1.4', class: 'smile' }));

    const s = {
      el: root,
      x: 0,
      y: 0,
      angle: 0, // degrees; 0 = facing up
      phase: 0,
      scale: scale || 1,
      setPos(x, y) {
        const dx = x - s.x;
        const dy = y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.4) {
          const target = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          let diff = ((target - s.angle + 540) % 360) - 180;
          s.angle += diff * Math.min(1, 0.12 + d * 0.04);
          s.phase += d * 0.32;
        }
        s.x = x;
        s.y = y;
        s.render();
      },
      jump(x, y) {
        s.x = x;
        s.y = y;
        s.render();
      },
      face(deg) {
        s.angle = deg;
        s.render();
      },
      render() {
        root.setAttribute(
          'transform',
          `translate(${s.x.toFixed(2)},${s.y.toFixed(2)}) rotate(${s.angle.toFixed(1)}) scale(${s.scale})`
        );
        for (const L of legs) {
          const swing = Math.sin(s.phase + (L.group ? Math.PI : 0)) * 13;
          const a = L.base + swing;
          L.g.setAttribute('transform', `translate(${L.side * 3},-2.5) scale(${L.side},1) rotate(${a})`);
        }
      },
      attach(svg) {
        svg.appendChild(root);
        s.render();
      },
    };
    s.render();
    return s;
  }

  window.Spider = { create };
})();
