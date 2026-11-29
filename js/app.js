/* Hash router: #/ is the web, #/<page> is a subpage. */
(function () {
  const landingEl = document.getElementById('landing');
  const pageEl = document.getElementById('page');
  let view = null;

  function route() {
    const key = location.hash.replace(/^#\/?/, '');
    if (key && window.Pages.has(key)) {
      window.Landing.hide();
      landingEl.hidden = true;
      pageEl.hidden = false;
      document.body.classList.remove('on-landing');
      window.scrollTo(0, 0);
      view = 'page';
      window.Pages.show(pageEl, key);
    } else {
      window.Pages.hide();
      pageEl.hidden = true;
      pageEl.innerHTML = '';
      landingEl.hidden = false;
      document.body.classList.add('on-landing');
      document.title = "Regan's Web";
      view = 'landing';
      window.Landing.show(landingEl);
    }
  }

  let rt = 0;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      // Mobile browsers resize the height as the URL bar slides; ignore small changes.
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w === lastW && Math.abs(h - lastH) < 90) return;
      lastW = w;
      lastH = h;
      if (view === 'landing') window.Landing.resize(landingEl);
      else window.Pages.resize(pageEl);
    }, 160);
  });

  window.addEventListener('hashchange', route);
  route();
})();
