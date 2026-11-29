/* December 2026 booking calendar: shows availability, lets a visitor pick an
 * hour, then hands off to their email app or calendar with the details.
 */
(function () {
  const A = () => window.AVAILABILITY;
  const pad2 = (n) => String(n).padStart(2, '0');
  const toMin = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };

  /** Bookable windows for a date, as [startMin, endMin] pairs. */
  function windowsFor(dateStr) {
    const cfg = A();
    const entry = cfg.unavailable[dateStr];
    if (entry === 'all') return [];
    let hours = cfg.defaultHours;
    let blocks = [];
    if (Array.isArray(entry)) blocks = entry;
    else if (entry && entry.hours) {
      hours = entry.hours;
      blocks = entry.blocks || [];
    }
    let wins = [[toMin(hours[0]), toMin(hours[1])]];
    for (const [bs, be] of blocks.map(([a, b]) => [toMin(a), toMin(b)])) {
      const next = [];
      for (const [s, e] of wins) {
        if (be <= s || bs >= e) next.push([s, e]);
        else {
          if (bs > s) next.push([s, bs]);
          if (be < e) next.push([be, e]);
        }
      }
      wins = next;
    }
    return wins.filter(([s, e]) => e - s >= 60);
  }

  function slotsFor(wins) {
    const out = [];
    for (const [s, e] of wins) {
      for (let t = Math.ceil(s / 60) * 60; t + 60 <= e; t += 60) out.push(t);
    }
    return out;
  }

  /* ---- time zone math ---- */
  function tzOffsetMs(utcMs, tz) {
    const f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p = {};
    for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = x.value;
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return asUtc - utcMs;
  }
  /** Wall-clock time in tz -> Date. */
  function zoned(y, mo, d, minutes, tz) {
    const guess = Date.UTC(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60);
    let t = guess - tzOffsetMs(guess, tz);
    t = guess - tzOffsetMs(t, tz);
    return new Date(t);
  }

  function fmtMin(min, short) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    const ap = h % 24 >= 12 ? 'pm' : 'am'; // 24:00 is midnight
    const h12 = h % 12 === 0 ? 12 : h % 12;
    if (short) return `${h12}${m ? ':' + pad2(m) : ''}${ap}`;
    return `${h12}:${pad2(m)} ${ap.toUpperCase()}`;
  }
  function fmtDateLong(y, mo, d) {
    return new Date(Date.UTC(y, mo - 1, d, 12)).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  function tzName(tz, date, style) {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: style || 'long' }).formatToParts(date);
    const n = p.find((x) => x.type === 'timeZoneName');
    return n ? n.value : tz;
  }
  function localTime(date) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const icsStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  /* ---- render ---- */
  function render(main) {
    const cfg = A();
    const { year, month, timezone } = cfg;
    const visitorTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const daysIn = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const now = Date.now();
    const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const zoneLong = tzName(timezone, zoned(year, month, 1, 720, timezone));

    const wrap = document.createElement('section');
    wrap.className = 'cal';
    wrap.innerHTML = `
      <p class="lead">Pick a day, then an hour. Michael will get the request.</p>
      <h2 class="cal-month">${monthName}</h2>
      <p class="cal-tz">Times are ${zoneLong}${visitorTz !== timezone ? ` · you're in ${tzName(visitorTz, new Date(), 'short')}` : ''}.</p>
      <div class="cal-grid" role="grid" aria-label="${monthName}"></div>
      <ol class="cal-list" aria-label="${monthName}"></ol>`;
    main.appendChild(wrap);
    const grid = wrap.querySelector('.cal-grid');
    const list = wrap.querySelector('.cal-list');
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d) => {
      const h = document.createElement('div');
      h.className = 'dow';
      h.textContent = d;
      grid.appendChild(h);
    });
    for (let i = 0; i < firstDow; i++) {
      const b = document.createElement('div');
      b.className = 'day blank';
      grid.appendChild(b);
    }

    for (let d = 1; d <= daysIn; d++) {
      const ds = `${year}-${pad2(month)}-${pad2(d)}`;
      const wins = windowsFor(ds);
      const slots = slotsFor(wins).filter((m) => zoned(year, month, d, m, timezone).getTime() > now + 30 * 60000);
      const open = slots.length > 0;
      const status = open ? wins.map(([s, e]) => `${fmtMin(s, true)}–${fmtMin(e, true)}`) : [wins.length ? 'Booked up' : 'Unavailable'];
      const dow = new Date(Date.UTC(year, month - 1, d)).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });

      const cell = document.createElement(open ? 'button' : 'div');
      cell.className = `day ${open ? 'open' : 'closed'}`;
      cell.innerHTML = `<span class="num">${d}</span>${status.map((s) => `<span class="win">${s}</span>`).join('')}`;
      if (open) {
        cell.type = 'button';
        cell.setAttribute('aria-label', `${fmtDateLong(year, month, d)}: available ${status.join(', ')}`);
        cell.addEventListener('click', () => openDay(d, slots));
      }
      grid.appendChild(cell);

      const li = document.createElement('li');
      const row = document.createElement(open ? 'button' : 'div');
      row.className = `row ${open ? 'open' : 'closed'}`;
      row.innerHTML = `<span class="rdate"><b>${dow}</b> ${d}</span><span class="rwin">${status.join(', ')}</span>`;
      if (open) {
        row.type = 'button';
        row.addEventListener('click', () => openDay(d, slots));
      }
      li.appendChild(row);
      list.appendChild(li);
    }

    /* ---- slot picker / confirm panel ---- */
    const panel = document.createElement('div');
    panel.className = 'slot-panel';
    panel.hidden = true;
    panel.innerHTML = '<div class="slot-card" role="dialog" aria-modal="true" aria-labelledby="slot-title"></div>';
    document.body.appendChild(panel);
    const card = panel.querySelector('.slot-card');
    panel.addEventListener('click', (e) => {
      if (e.target === panel) close();
    });
    const onKey = (e) => {
      if (e.key === 'Escape' && !panel.hidden) close();
    };
    document.addEventListener('keydown', onKey);
    // Remove the panel when the page changes.
    const obs = new MutationObserver(() => {
      if (!document.body.contains(wrap)) {
        panel.remove();
        document.removeEventListener('keydown', onKey);
        obs.disconnect();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });

    let lastFocus = null;
    function close() {
      panel.hidden = true;
      if (lastFocus) lastFocus.focus();
    }

    function openDay(d, slots) {
      lastFocus = document.activeElement;
      const shortZone = tzName(timezone, zoned(year, month, d, 720, timezone), 'short');
      card.innerHTML = `
        <button class="close" type="button" aria-label="Close">×</button>
        <h3 id="slot-title">${fmtDateLong(year, month, d)}</h3>
        <p class="hint">Choose an hour (${shortZone}).</p>
        <div class="slots"></div>`;
      const box = card.querySelector('.slots');
      for (const m of slots) {
        const start = zoned(year, month, d, m, timezone);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'slot';
        b.innerHTML = `${fmtMin(m)} – ${fmtMin(m + 60)}${visitorTz !== timezone ? `<small>${localTime(start)} your time</small>` : ''}`;
        b.addEventListener('click', () => confirm(d, m));
        box.appendChild(b);
      }
      card.querySelector('.close').addEventListener('click', close);
      panel.hidden = false;
      (box.querySelector('button') || card.querySelector('.close')).focus();
    }

    function confirm(d, m) {
      const start = zoned(year, month, d, m, timezone);
      const end = new Date(start.getTime() + 3600000);
      const shortZone = tzName(timezone, start, 'short');
      const when = `${fmtDateLong(year, month, d)}, ${fmtMin(m)} – ${fmtMin(m + 60)} ${shortZone}`;
      card.innerHTML = `
        <button class="close" type="button" aria-label="Close">×</button>
        <h3 id="slot-title">Call with Michael</h3>
        <p class="when">${when}</p>
        <label>Your name <input type="text" name="name" autocomplete="name"></label>
        <label>Anything Michael should know? <textarea name="note" rows="3"></textarea></label>
        <div class="actions">
          <a class="btn primary" data-act="mail" href="#">Email Michael</a>
          <a class="btn" data-act="gcal" href="#" target="_blank" rel="noopener">Send a Google Calendar invite</a>
          <a class="btn" data-act="ics" href="#">Download invite (.ics)</a>
        </div>
        <p class="fine">"Email Michael" opens your email app with the request filled in. The calendar options create an event with Michael as a guest, so he gets a real invite once you save or send it.</p>
        <button class="back" type="button">← other times</button>`;
      card.querySelector('.close').addEventListener('click', close);
      card.querySelector('.back').addEventListener('click', () => {
        const slots = slotsFor(windowsFor(`${year}-${pad2(month)}-${pad2(d)}`)).filter((x) => zoned(year, month, d, x, timezone).getTime() > Date.now() + 30 * 60000);
        openDay(d, slots);
      });
      const val = (n) => card.querySelector(`[name=${n}]`).value.trim();
      const details = () => {
        const name = val('name');
        const note = val('note');
        return [
          `Call requested through Regan's Web.`,
          `When: ${when}`,
          name ? `From: ${name}` : '',
          note ? `Note: ${note}` : '',
        ].filter(Boolean).join('\n');
      };
      const subject = () => `Call with Michael${val('name') ? ' & ' + val('name') : ''}`;

      card.querySelector('[data-act=mail]').addEventListener('click', (e) => {
        e.preventDefault();
        const body = `Hi Michael,\n\nI'd like to schedule a call on ${when}.\n\n${details()}\n`;
        window.location.href = `mailto:${cfg.email}?subject=${encodeURIComponent(subject() + ' – ' + when)}&body=${encodeURIComponent(body)}`;
      });
      const gcal = card.querySelector('[data-act=gcal]');
      const setG = () => {
        const q = new URLSearchParams({ action: 'TEMPLATE', text: subject(), dates: `${icsStamp(start)}/${icsStamp(end)}`, details: details(), add: cfg.email });
        gcal.href = `https://calendar.google.com/calendar/render?${q.toString()}`;
      };
      setG();
      gcal.addEventListener('mousedown', setG);
      gcal.addEventListener('focus', setG);
      gcal.addEventListener('click', setG);
      card.querySelector('[data-act=ics]').addEventListener('click', (e) => {
        e.preventDefault();
        const esc = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
        const ics = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          "PRODID:-//Regan's Web//Schedule//EN",
          'CALSCALE:GREGORIAN',
          'METHOD:REQUEST',
          'BEGIN:VEVENT',
          `UID:${icsStamp(start)}-${Math.random().toString(36).slice(2)}@regans.web`,
          `DTSTAMP:${icsStamp(new Date())}`,
          `DTSTART:${icsStamp(start)}`,
          `DTEND:${icsStamp(end)}`,
          `SUMMARY:${esc(subject())}`,
          `DESCRIPTION:${esc(details())}`,
          `ATTENDEE;CN=Michael;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${cfg.email}`,
          'END:VEVENT',
          'END:VCALENDAR',
          '',
        ].join('\r\n');
        const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `call-with-michael-${year}${pad2(month)}${pad2(d)}.ics`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      });
      card.querySelector('[name=name]').focus();
    }
  }

  window.Calendar = { render, _test: { windowsFor, slotsFor, zoned } };
})();
