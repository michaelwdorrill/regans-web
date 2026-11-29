# Regan's Web (.site)

A mockup personal site for Regan. A spider weaves a web across a doorway, and the words in the web are part of the silk itself, Charlotte's Web style. Static HTML/CSS/JS with no build step, so it can go straight onto GitHub Pages.

Live: https://regansweb.site (also https://michaelwdorrill.github.io/regans-web/; GitHub Pages, served from `main`; a push to `main` republishes it in about a minute).

## Run locally

```powershell
cd <this folder>
python -m http.server 8737
```

Then open http://localhost:8737. Opening `index.html` directly also works.

## Files

- `index.html`: the single page. Routes are `#/`, `#/death-doula`, `#/whore-hole`, `#/safety-team` and `#/schedule`.
- `js/silkfont.js`: the single-stroke alphabet the spider writes with.
- `js/silk.js`: helpers for drawing silk, turning letters into woven thread, and the Weaver animation engine.
- `js/spider.js`: the cartoon spider.
- `js/landing.js`: the doorway, the web built around the words, and the spider that walks along the silk to follow the pointer.
- `js/pages.js`: subpage banners, the silk X back to the web, and page copy.
- `js/calendar.js`: the December 2026 booking calendar and its email and invite handoff.
- `js/availability.js`: **edit this one** for Michael's hours and unavailable dates.

## Notes

- Click or tap during any animation to skip it. Click "Regan's Web" in the middle to weave it again.
- Visitors who set "reduce motion" in their system settings see everything already drawn.
- After editing a CSS or JS file, bump the `?v=` number on its link in `index.html` so browsers load the new copy instead of a cached one.
