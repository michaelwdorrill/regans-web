/* Subpages: a silk banner the spider writes the title into, a silk X back
 * to the web, and the page's content underneath.
 */
(function () {
  const { el, placeLayout, Weaver, lengthOf, strand, queueStrands } = window.Silk;
  const F = window.SilkFont;

  const LOREM = [
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer posuere erat a ante venenatis dapibus posuere velit aliquet. Donec ullamcorper nulla non metus auctor fringilla. Vestibulum id ligula porta felis euismod semper, sed posuere consectetur est at lobortis.',
    'Cras mattis consectetur purus sit amet fermentum. Aenean lacinia bibendum nulla sed consectetur. Nullam quis risus eget urna mollis ornare vel eu leo. Maecenas faucibus mollis interdum, curabitur blandit tempus porttitor, etiam porta sem malesuada magna mollis euismod.',
    'Morbi leo risus, porta ac consectetur ac, vestibulum at eros. Praesent commodo cursus magna, vel scelerisque nisl consectetur et. Duis mollis, est non commodo luctus, nisi erat porttitor ligula, eget lacinia odio sem nec elit. Sed posuere consectetur est at lobortis.',
  ];

  const PAGES = {
    'death-doula': { title: 'Death Doula', lead: "Regan's there to help as you leave something behind." },
    'whore-hole': { title: 'Whore Hole', lead: "Regan's there to push your boundaries in the cold across the ocean." },
    'safety-team': { title: 'Safety Team', lead: "Regan's there to make sure the only vibes at the camp are the good ones." },
    schedule: { title: 'Schedule Call With Michael', calendar: true },
  };

  let current = null;

  function render(container, key, animate) {
    teardown();
    const P = PAGES[key];
    container.innerHTML = '';
    document.title = `${P.title} · Regan's Web`;

    const bannerWrap = document.createElement('header');
    bannerWrap.className = 'banner';
    container.appendChild(bannerWrap);
    const main = document.createElement('main');
    main.className = 'content';
    container.appendChild(main);

    if (P.calendar) {
      window.Calendar.render(main);
    } else {
      const lead = document.createElement('p');
      lead.className = 'lead';
      lead.textContent = P.lead;
      main.appendChild(lead);
      for (const t of LOREM) {
        const p = document.createElement('p');
        p.textContent = t;
        main.appendChild(p);
      }
    }

    current = { container, key, weaver: null };
    drawBanner(bannerWrap, P.title, animate, () => main.classList.add('show'));
    if (!animate || window.Silk.reducedMotion()) main.classList.add('show');
  }

  function drawBanner(wrap, title, animate, onDone) {
    const W = wrap.clientWidth || window.innerWidth;
    const narrow = W < 600;
    const xs = narrow ? 22 : 30; // X size
    const sidePad = narrow ? 14 : 28;
    const tw = F.measure(title);
    const avail = W - 2 * (sidePad + xs + 30);
    const s = Math.min(avail / tw, narrow ? 3.4 : 5.6);
    const top = narrow ? 14 : 20;
    const textTop = top + (narrow ? 26 : 38);
    const textH = F.CAP * s;
    const bottom = textTop + textH + (narrow ? 22 : 30);
    const H = bottom + (narrow ? 10 : 16);

    const svg = el('svg', { class: 'banner-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}` }, wrap);
    el('title', {}, svg).textContent = title;
    const defs = el('defs', {}, svg);
    const glow = el('filter', { id: 'bglow', x: '-20%', y: '-50%', width: '140%', height: '200%' }, defs);
    el('feGaussianBlur', { stdDeviation: '1.4', result: 'b' }, glow);
    const mg = el('feMerge', {}, glow);
    el('feMergeNode', { in: 'b' }, mg);
    el('feMergeNode', { in: 'SourceGraphic' }, mg);

    const web = el('g', { class: 'banner-web' }, svg);
    const words = el('g', { class: 'words' }, svg);

    const tx0 = (W - tw * s) / 2;
    const tx1 = tx0 + tw * s;
    const sag = narrow ? 6 : 10;
    // top and bottom strands with a little sag, plus tie lines
    const topS = strand(web, `M0,${top} Q${W / 2},${top + sag * 2} ${W},${top}`);
    const botY = bottom;
    const botS = strand(web, `M${W},${botY - 4} Q${W / 2},${botY + sag * 2} 0,${botY - 4}`);
    const yTop = (x) => {
      const u = x / W;
      return top + 2 * u * (1 - u) * sag * 2;
    };
    const yBot = (x) => {
      const u = x / W;
      return botY - 4 + 2 * u * (1 - u) * (sag * 2 + 4);
    };
    const anchors = [
      strand(web, `M0,${top + 30} L${Math.max(20, tx0 * 0.5)},${yTop(Math.max(20, tx0 * 0.5))}`),
      strand(web, `M0,${botY + 14} L${Math.max(24, tx0 * 0.6)},${yBot(Math.max(24, tx0 * 0.6))}`),
    ];

    const lay = F.layout(title);
    const titleStrands = window.Silk.weave(placeLayout(words, lay, tx0, textTop, s, 1), words, {
      passes: s > 3 ? 3 : 2, gap: s > 3 ? 1.2 : 1, wobble: 0.5, seed: title.length,
    });
    // Every letter hangs from the top strand and is tied down to the bottom one.
    const allPts = titleStrands.flatMap((st) => st.pts);
    const ties = [];
    const nT = Math.max(3, Math.round((tx1 - tx0) / (narrow ? 55 : 80)));
    for (let i = 0; i <= nT; i++) {
      const x = tx0 + ((tx1 - tx0) * i) / nT;
      let up = null;
      let dn = null;
      for (const p of allPts) {
        if (Math.abs(p.x - x) > s * 3) continue;
        if (!up || p.y < up.y) up = p;
        if (!dn || p.y > dn.y) dn = p;
      }
      // fan the threads outward from the middle so they splay like guy-lines
      const lean = ((x - W / 2) / W) * (narrow ? 40 : 90) + (i % 2 ? 9 : -9);
      if (up) {
        const ux = up.x + lean;
        ties.push(strand(web, `M${ux.toFixed(1)},${yTop(ux).toFixed(1)} L${up.x.toFixed(1)},${up.y.toFixed(1)}`));
      }
      if (dn) {
        const bx = dn.x + lean * 0.8;
        ties.push(strand(web, `M${dn.x.toFixed(1)},${dn.y.toFixed(1)} L${bx.toFixed(1)},${yBot(bx).toFixed(1)}`));
      }
    }

    // silk X, hung from the top strand
    const xc = W - sidePad - xs / 2;
    const yc = top + (narrow ? 26 : 34) + xs / 2;
    const xG = el('g', { class: 'xmark' }, svg);
    const hang = strand(xG, `M${xc},${yTop(xc)} L${xc},${yc - xs / 2 - 2}`);
    const x1 = strand(xG, `M${xc - xs / 2},${yc - xs / 2} L${xc + xs / 2},${yc + xs / 2}`);
    const x2 = strand(xG, `M${xc + xs / 2},${yc - xs / 2} L${xc - xs / 2},${yc + xs / 2}`);
    [x1, x2].forEach((st) => st.path.setAttribute('class', 'x-strand'));
    const a = el('a', { href: '#/', 'aria-label': "Back to Regan's Web", class: 'hit xhit' }, svg);
    el('rect', { x: xc - 24, y: yc - 24, width: 48, height: 48, rx: 10 }, a);
    a.addEventListener('mouseenter', () => xG.classList.add('lit'));
    a.addEventListener('mouseleave', () => xG.classList.remove('lit'));
    a.addEventListener('focus', () => xG.classList.add('lit'));
    a.addEventListener('blur', () => xG.classList.remove('lit'));

    const spider = window.Spider.create(narrow ? 0.62 : 0.8);
    spider.attach(svg);
    const rest = { x: xc - xs / 2 - (narrow ? 14 : 18), y: yTop(xc - xs / 2 - 18) + 2 };

    if (!animate || window.Silk.reducedMotion()) {
      spider.jump(rest.x, rest.y);
      spider.face(200);
      if (onDone) onDone();
      return;
    }

    const w = Weaver(spider);
    current.weaver = w;
    spider.jump(-20, top);
    spider.face(90);
    const lineSpeed = W / 0.45;
    w.draw(topS, lineSpeed);
    const tl = lengthOf(titleStrands);
    const textSpeed = Math.max(200, tl / (narrow ? 1.5 : 1.8));
    queueStrands(w, titleStrands, textSpeed, Math.max(textSpeed * 1.6, 700));
    // the words are up: bring in the page, then finish tying off the banner
    w.call(() => onDone && onDone());
    const bstart = botS.map(botS.path.getPointAtLength(0));
    w.move(bstart.x, bstart.y, 1400);
    w.draw(botS, lineSpeed);
    // tie every letter in, right to left
    const tieSpeed = Math.max(300, lengthOf(ties) / 0.5);
    for (let i = ties.length - 1; i >= 0; i--) {
      const st = ties[i];
      const p = st.map(st.path.getPointAtLength(0));
      w.move(p.x, p.y, 1600);
      w.draw(st, tieSpeed);
    }
    for (const st of anchors) {
      const p = st.map(st.path.getPointAtLength(0));
      w.move(p.x, p.y, 1400);
      w.draw(st, 600);
    }
    const hs = hang.map(hang.path.getPointAtLength(0));
    w.move(hs.x, hs.y, 1600);
    w.draw(hang, 500);
    for (const st of [x1, x2]) {
      const p = st.map(st.path.getPointAtLength(0));
      w.move(p.x, p.y, 900);
      w.draw(st, 260);
    }
    w.move(hs.x, hs.y + 2, 900);
    w.move(rest.x, rest.y, 300);
    w.prepare();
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
    w.run();
  }

  function teardown() {
    if (current && current.weaver && current.weaver.running) current.weaver.finish();
    current = null;
  }

  window.Pages = {
    has: (key) => !!PAGES[key],
    show(container, key) {
      render(container, key, true);
    },
    resize(container) {
      if (!current) return;
      const wrap = container.querySelector('.banner');
      if (!wrap) return;
      if (current.weaver && current.weaver.running) current.weaver.finish();
      wrap.innerHTML = '';
      const P = PAGES[current.key];
      current.weaver = null;
      drawBanner(wrap, P.title, false, null);
    },
    hide: teardown,
  };
})();
