/* Filename:    dashboards-charts.js
 * Description: One chart script for every page: SVG in real pixels, drawn
 *              again when the box or the reader's text changes size.
 *
 *                DashChart.show(box, { id, name, says, height, stack, x, y, marks,
 *                  bands: [{ from, to, word, colour }], levels: [{ at, word, key }],
 *                  now: { at, v, word }, points: [{ at, v, word, colour }] })
 *              x      { from, to } by the HOUSE's clock; { day: true } or
 *                     { day: [5, 22] }, one day; { days: ['2026-12-22', ...] };
 *                     or { names: [...] }. `until`: how far figures are due.
 *                     `hours`: those to be named where there is room, else the
 *                     chart's own choice: a list, 3 for every third of the day,
 *                     or 'bands' for where the bands begin and end, or begin.
 *                     `head`: what a place is called over its table, where
 *                     it is not a Day: 'Week from'.
 *              y      { from, to, unit, dp, ticks, say(v), and `words`
 *                     if the axis says it so too }, only what matters
 *              marks  { kind, name, colour: '--e-solar', data, total }: line
 *                     (dash: true for a plan), area, range, points or bars
 *                     (down: true below nought). `total` is for the key alone,
 *                     `short` for the head of a table on a phone, and a `quiet`
 *                     line is a thin one. `step`: each figure holds until
 *                     the next, so no time between two of them is missing.
 *                     `key: false` leaves it out of the key.
 *              levels a dotted line; `key: true` where the picture is too low
 *                     for its word.
 *              data   { at, v }, `to` for a bar, `open: true` if it still runs,
 *                     low and high for a range; or plain figures, one a place.
 *                     A time is milliseconds or the house's own
 *                     "2026-12-22 14:30"; on a day, minutes.
 *
 *              A missing figure (null) is a gap: no line crosses it, and it is
 *              never nought. A word with no room is left out, never cut off.
 *              Needs dashboards-ui.js and its block in dashboards-blocks.css.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  const doc = root.document, HOUR = 3600000, DAY = 1440, HELD_MS = 10000, AFTER_MS = 300, POUND = '\u00a3';
  const esc = s => root.DashUI.esc(s), r1 = v => Math.round(v * 10) / 10, last = list => list[list.length - 1], cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), longest = list => list.reduce((a, b) => (b.length > a.length ? b : a), '');
  // Number(null) is 0, and a reading that did not come is not nought.
  const num = v => (typeof v === 'boolean' || String(v ?? '').trim() === '' || !isFinite(v) ? null : Number(v));

  /* ---- the house's clock ---- */
  let asked = {};                           // asking is slow: each thing once in a drawing
  const once = (key, ask) => asked[key] || (asked[key] = ask()), house = ms => once(ms, () => root.DashUI.serverNow(ms));
  const dayAfter = ymd => new Date(Date.parse(ymd) + 24 * HOUR).toISOString().slice(0, 10);
  // Minutes after midnight: "2am", "6:30pm", "noon", "midnight".
  function clock(min) {
    const m = Math.round(min) % DAY, h = Math.floor(m / 60), n = m % 60;
    return m % 720 ? (h % 12 || 12) + (n ? ':' + String(n).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm') : m ? 'noon' : 'midnight';
  }
  // day('2026-12-22', 'W d m') is "Tue 22 Dec".
  function day(ymd, form) {
    const [W, d, m] = new Date(ymd).toUTCString().split(/,? /);
    return form.replace(/[Wdm]/g, c => ({ W, d: Number(d), m }[c]));
  }
  const dayName = ymd => once(ymd, () => {
    const n = Math.round((Date.parse(ymd) - Date.parse(root.DashUI.serverNow().ymd)) / (24 * HOUR));
    return ['yesterday', 'today', 'tomorrow'][n + 1] || day(ymd, 'W d m') + root.DashUI.yearTail(ymd.slice(0, 4));
  });
  /* The house's own times, in the order they came, as milliseconds. In the hour
     that comes twice it is the second, unless only the first has been yet, or
     the time that follows is no later. */
  function moments(list) {
    const twice = t => house(t).min === house(t + HOUR).min, soon = Date.now() + 60000;
    let next = null;
    return list.map(t => num(typeof t === 'string' ? root.DashUI.serverTime(t) : t)).reduceRight((out, t, i) => {
      if (t !== null && typeof list[i] === 'string') {
        if (twice(t) && (t > soon || t + HOUR <= soon)) t += HOUR;
        if (next !== null && t >= next && twice(t - HOUR)) t -= HOUR;
      }
      if (t !== null) next = t;
      out[i] = t;
      return out;
    }, []);
  }

  /* ---- figures ---- */
  /* As the pages write it: 62%, 1.24 kWh, 42p, £1.64. On the axis (1, or 2 for
     its top) it is round, and a unit such as kWh is said once, by the top one. */
  function say(y, v, axis) {
    if (y.say && (y.words || !axis)) return y.say(v);
    const a = Math.abs(v), money = y.unit === POUND, pence = money && a < .995 && (a || !axis || y.pence), n = pence ? a * 100 : a, unit = pence ? 'p' : money ? '' : y.unit || '';
    const round = y.unit === 'p' || (axis && (pence || !money)), dp = pence ? 0 : money ? ((axis ? a % 1 : a < 100) ? 2 : 0) : y.dp;
    const t = !n ? '0' : round ? String(Number(n.toFixed(axis ? 6 : dp))) : n.toFixed(dp);
    return (v < 0 && Number(t) && !(axis && y.sides) ? '\u2212' : '') + (money && !pence ? POUND : '') + t.replace(/^\d+/, w => w.replace(/\B(?=(\d{3})+$)/g, ',')) +
      (/^(%|p$|\u00b0)/.test(unit) ? unit : unit && axis !== 1 ? ' ' + unit : '');
  }
  // From lo to hi by the smallest round step that takes at most n, or two: one cannot do from below nought to above it.
  function ladder(lo, hi, n, whole) {
    n = Math.max(2, n || 2);
    const by = sizes => {
      for (let p = Math.floor(Math.log10((hi - lo) / n)); ; p++) for (const s of sizes) {
        const step = Number((s * 10 ** p).toPrecision(6)), a = Math.floor(lo / step + 1e-9), b = Math.ceil(hi / step - 1e-9);
        if (b - a <= n && !(whole && step % 1)) return Array.from({ length: b - a + 1 }, (_, i) => Number(((a + i) * step).toPrecision(12)));
      }
    };
    // Threes and fours only where they leave less of it empty: 6 and 8 do not need a scale of 10.
    const long = list => last(list) - list[0], round = by([1, 2, 2.5, 5]);
    return [by([4]), by([3])].reduce((a, b) => (long(b) < long(a) * .95 ? b : a), round);
  }

  /* ---- the bottom axis ---- */
  // `due`: a figure not there before it is missing, and one after it is still to come.
  function axisOf(x) {
    const list = x.days || x.names, days = [];
    if (list) return { kind: x.days ? 'days' : 'names', hourly: false, list, days, from: 0, to: list.length, due: x.days ? list.filter(d => d < root.DashUI.serverNow().ymd).length : Infinity };
    if (x.day) return { kind: 'day', hourly: true, days, from: (x.day[0] || 0) * 60, to: (x.day[1] || 24) * 60 };
    const [from, to] = moments([x.from, x.to]);
    for (let at = from, ymd = house(from).ymd; at !== null && at < to && days.length < 1500;) {
      const next = dayAfter(ymd), end = root.DashUI.serverTime(next + ' 00:00:00');
      days.push({ ymd, from: at, to: Math.min(end, to) });
      ymd = next; at = end;
    }
    return { kind: 'time', hourly: to - from <= 4.3 * 24 * HOUR, days, from, to, due: Date.now() };
  }
  // Places on it, from a time, a date, a name or a number.
  const placed = (ax, list) => (ax.kind === 'time' ? moments(list) : list.map(t => {
    const i = ax.list && typeof t === 'string' ? ax.list.indexOf(t) : num(t);
    return i < 0 ? null : i;
  }));
  const inside = (ax, a) => a !== null && a >= ax.from && a <= ax.to, long = e => e.to > e.at, on = (ax, e) => (long(e) ? e.to > ax.from && e.at < ax.to : inside(ax, e.at));
  // What a stretch of it is called: "Tomorrow, 2pm to 2:30pm".
  function called(ax, e) {
    const join = (a, b) => cap(a + (long(e) ? ' to ' + b : '')), name = i => (ax.kind === 'days' ? dayName(ax.list[i]) : ax.list[i]);
    if (ax.list) return cap(name(e.at) + (e.to - e.at > 1 ? ' to ' + name(e.to - 1) : ''));
    if (ax.kind === 'day') return join(clock(e.at), clock(e.to));
    const a = house(e.at), b = house(e.to), next = b.ymd !== a.ymd, again = house(e.at - HOUR).min === a.min || (long(e) && !next && b.min <= a.min);
    if (long(e) && !a.min && !b.min && dayAfter(a.ymd) === b.ymd) return cap(dayName(a.ymd));
    return join((ax.days.length > 1 ? dayName(a.ymd) + ', ' : '') + clock(a.min), (next && b.min ? dayName(b.ymd) + ', ' : '') + clock(b.min)) + (again ? ', when the clocks went back' : '');
  }
  // The words along it: as many as there is room for, and none over an edge.
  function bottomWords(ax, hours, X, wide, W, fs) {
    const list = ax.list || ax.days, n = list.length, all = [], time = ax.kind === 'time', g = time ? HOUR / 12 : 5;
    let tries, got = [];
    if (ax.hourly) {
      for (let at = Math.ceil(ax.from / g) * g; at <= ax.to; at += g) {
        const min = time ? house(at).min : at % DAY;
        if (min || n < 2) all.push({ at, min, word: clock(min) });         // else midnight has the day's name
      }
      tries = [].concat(hours || []).map(h => t => (h.includes ? h.includes(t.min / 60) : t.min % (60 * h) === 0)).concat([5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720].map(step => t => t.min % step === 0)).map(f => () => all.filter(f));
    } else {                                // thinned, if they must be, counting back from the last
      const words = (form, k) => list.map((d, i) => ({ at: ax.list ? i + .5 : (d.from + d.to) / 2, word: ax.kind === 'names' ? String(d) : day(d.ymd || d, form) })).filter((_, i) => (n - 1 - i) % k === 0);
      tries = ['W d m', 'W d', 'W'].slice(0, n > 16 ? 0 : n > 8 ? 2 : 3).map(form => () => words(form, 1)).concat(list.map((_, k) => () => words('d m', k + 1)));
    }
    for (const make of tries) {
      const some = make();
      let end = -Infinity;
      got = some.filter(t => {
        const w = wide(t.word);
        t.x = clamp(X(t.at) - w / 2, 0, W - w);
        if (t.x < end + fs * .85) return false;
        end = t.x + w;
        return true;
      });
      if (some.length && got.length === some.length) break;
    }
    return got;
  }

  /* ---- a page's figures, made ready ---- */
  // The step of figures that come at a steady pace, or null.
  function pace(items) {
    const s = items.slice(1).map((e, i) => Math.abs(e.at - items[i].at)).filter(d => d).sort((a, b) => a - b), mid = s[s.length >> 1];
    return s.length > 3 && s.filter(d => d > mid * .6 && d < mid * 1.4).length >= s.length * .7 ? mid : null;
  }
  function itemsOf(m, ax, due, late) {
    const d = m.data || [], plain = !d.some(e => e && typeof e === 'object'), time = ax.kind === 'time', step = ax.list ? 1 : (time ? ax.to - ax.from : DAY) / d.length;
    const all = key => placed(ax, d.map(e => e?.[key])), at = plain ? d.map((_, i) => (time ? ax.from : 0) + i * step) : all('at'), to = plain || ax.list ? at.map(a => a + step) : all('to');
    const items = d.map((e, i) => {
      const o = plain ? { v: e } : e || {}, low = num(o.low);
      return { at: at[i], to: to[i], open: o.open, low, v: m.kind !== 'range' ? num(o.v) : low === null ? null : num(o.high) };
    }).filter(e => e.at !== null).sort((a, b) => b.at - a.at), steady = pace(items), usual = steady || (time ? HOUR : 60);
    // Backwards: an empty place is missing if a figure follows, or it was due. Else it is still to come.
    let later = false;
    const out = items.filter(e => {
      if (e.to === null || e.to < e.at) e.to = m.kind === 'bars' ? e.at + usual : e.at;
      return (later = later || e.v !== null || (due !== null && e.to <= due));
    }).reverse();
    // So is a bar that never came: after the last of them, once it is late, and between two.
    if (m.kind !== 'bars' || !steady || !out.length) return out;
    for (let at = last(out).to; at + steady / 2 < ax.to && at + steady * late <= due; at += steady) out.push({ at, to: at + steady, v: null });
    return out.flatMap((e, i) => {
      const from = i ? out[i - 1].to : e.at, n = Math.round((e.at - from) / steady);
      return Array.from({ length: n }, (_, k) => ({ at: from + k * steady, to: k < n - 1 ? from + (k + 1) * steady : e.at, v: null })).concat(e);
    });
  }
  /* A line in pieces, and its gaps: it ends where a figure is missing, or did
     not come when it was due, and the gap goes on to the next, or to `end`. */
  function piecesOf(m, items, usual, end) {
    const far = m.gap || (usual && !m.dash && !m.step ? usual * 1.9 : Infinity), pieces = [[]], gaps = [];
    let from = null;
    items.forEach((e, i) => {
      const was = items[i - 1];
      if (e.v === null || (was && e.at - was.at > far)) { pieces.push([]); from = from ?? (was ? was.to : e.at); }
      if (e.v === null) return;
      if (from !== null) gaps.push([from, e.at]);
      from = null;
      last(pieces).push(e);
    });
    if (from !== null) gaps.push([from, end]);
    return { pieces: pieces.filter(p => p.length), gaps };
  }
  /* The places a reader can stop at, with what each mark has there. A bar's
     stretch takes the points that fall in it, and points no further apart than
     half the smaller of their steps are one place. */
  function stopsOf(marks, ax) {
    const stops = [];
    marks.flatMap((m, n) => m.items.filter(e => on(ax, e) && (long(e) || e.v !== null)).map(e => ({ e, n, near: (m.pace || 0) / 2 }))).sort((a, b) => a.e.at - b.e.at || b.e.to - a.e.to).forEach(({ e, n, near }) => {
      let s = last(stops);
      const joins = s && (e.at === s.at && e.to === s.to || !long(e) && (long(s) ? e.at < s.to : e.at - s.at <= Math.min(near, s.near) && !s.got[n]));
      if (!joins) stops.push(s = { at: e.at, to: e.to, got: [], near });
      s.near = Math.min(s.near, near);
      s.got[n] = s.got[n] || e;
    });
    // A gap in a line is told at every place in it, or is one place itself.
    marks.forEach((m, n) => m.gaps.forEach(([from, end]) => {
      const at = Math.max(from, ax.from), to = Math.min(end, ax.to), over = stops.filter(s => s.to > at && s.at < to);
      over.forEach(s => { s.got[n] = s.got[n] || { v: null }; });
      if (!over.length && to > at) stops.push({ at, to, got: [], gap: true });
    }));
    stops.sort((a, b) => a.at - b.at);
    stops.forEach((s, i) => {
      marks.forEach((m, n) => { if (m.step && i) s.got[n] = s.got[n] || stops[i - 1].got[n]; });
      s.gone = !s.got.some(e => e && e.v !== null);
      if (marks.every(m => m.step) && stops[i + 1]) s.to = stops[i + 1].at;        // it is told from when to when
    });
    return stops;
  }

  /* ---- drawing ---- */
  // Each part of a picture is a group of its own, made again only when it has changed.
  const put = (el, html) => { if (el._was !== html) { el.innerHTML = html; el._was = html; } }, set = (el, all) => Object.entries(all).forEach(([k, a]) => el.setAttribute(k, String(a)));
  const ink = c => ` style="--k:var(${/^--[\w-]+$/.test(c) ? c : '--c-1'})"`;
  const text = (x, mid, word, fs, bold) => `<text x="${r1(x)}" y="${r1(mid + fs * .355)}"${bold ? ' class="d-t"' : ''}>${esc(word)}</text>`;
  const path = (cls, d, colour) => `<path class="${cls}" d="${d}"${ink(colour)}></path>`;
  const across = (cls, y, l, r) => path(cls, `M${l} ${Math.round(y) + .5}H${r}`), down = (cls, x, t, b) => path(cls, `M${Math.round(x) + .5} ${t}V${b}`);
  const ring = (cls, x, y, r, colour) => `<circle class="${cls}" cx="${r1(x)}" cy="${r1(y)}" r="${r}"${ink(colour)}></circle>`;
  const block = (cls, l, r, t, b, colour) => path(cls, `M${r1(l)} ${r1(t)}H${r1(r)}V${r1(b)}H${r1(l)}z`, colour);
  const sign = m => `<i class="${{ bars: 'd-key', range: 'd-key soft', points: 'd-dot' }[m.kind] || (m.dash ? 'd-dash' : 'd-line')}"${ink(m.colour)}></i>`;

  const widths = {}, sizeOf = c => parseFloat(root.getComputedStyle(c.em).fontSize) || 12;
  const there = list => (list || []).filter(Boolean);   // null: what is not there
  // An A4 sheet between the margins. A phone's chart went on it half as wide as the words,
  // so it is drawn again: wider by what the page is, or by the part of it (`paper`) the page
  // says. A wider picture is only made smaller.
  const PAPER = 718;
  let printing = false;
  function onPaper(c) {
    const W = c.el.clientWidth, more = printing && W ? PAPER - (c.el.closest('.d-wrap') || doc.body).clientWidth : 0;
    return more > 0 && (W + more) * (c.spec.paper || 1);
  }
  function draw(c) {
    const W = onPaper(c) || c.el.clientWidth;
    if (!W) { c.view = null; return; }                      // shut away: it is drawn when it has a width
    asked = {};
    const s = typeof c.spec === 'function' ? c.spec(W) : c.spec, small = !!s.small, y = { ...s.y }, { until, hours } = s.x || {}, ax = axisOf(s.x || {});
    // A day or a name has a width: a point stands in its middle, and what goes on to it takes it in.
    const plus = (a, more) => (a !== null && ax.list ? a + more : a), place = (at, more) => plus(placed(ax, [at])[0], more);
    const spot = e => ({ ...e, at: place(e.at, .5), v: num(e.v) }), now = spot(s.now || {}), due = until === undefined ? ax.due || now.at : place(until, 1);
    // By the clock a bar has half its step to come in. A day is over when it is over, and so is what the page itself says is due.
    const late = ax.list || until !== undefined ? 1 : 1.5;
    const points = there(s.points).map(spot).filter(p => inside(ax, p.at) && p.v !== null), levels = there(s.levels).filter(l => num(l.at) !== null);
    const marks = (ax.from !== null && ax.to > ax.from ? there(s.marks) : []).map(m => {
      const items = itemsOf(m, ax, due, late), bar = m.kind === 'bars', step = pace(items);
      return { ...m, name: m.name || s.name || '', unnamed: !m.name, bar, items, pace: step, ...(bar ? { pieces: [], gaps: [] } : piecesOf(m, items, step, Math.min(due, ax.to))) };
    });
    const stops = stopsOf(marks, ax), known = stops.filter(p => !p.gone), bars = marks.filter(m => m.bar), v = c.view = { W, ax, y, marks, stops, small, s };
    y.sides = marks.some(m => m.down) && y.unit !== POUND;     // below the line energy went the other way. Money there is less, and has its minus

    /* the least and the most of it, with the bars heaped up */
    const heap = {}, see = a => { if (a !== null) { lo = Math.min(lo, a); hi = Math.max(hi, a); } };
    let lo = Infinity, hi = -Infinity;
    marks.forEach(m => m.items.filter(e => e.v !== null && on(ax, e)).forEach(e => {
      if (m.bar) {
        const a = m.down ? -Math.abs(e.v) : e.v;
        e.key = e.at + (a < 0 ? 'down' : 'up');
        e.y0 = (s.stack && heap[e.key]) || 0;
        e.y1 = heap[e.key] = e.y0 + a;
      }
      see(m.bar ? e.y1 : e.v);
      if (m.kind === 'range') see(e.low);
      if (m.bar || (m.kind === 'area' && y.from === undefined)) see(0);
    }));
    const most = Math.max(Math.abs(lo), Math.abs(hi)), one = !bars.length && known.length === 1 && known[0], none = !known.length || !!one;
    if (y.dp === undefined) y.dp = y.unit === '%' || most >= 100 ? 0 : most >= 10 ? 1 : 2;
    stops.forEach(p => { p.name = called(ax, p); p.says = valuesAt(v, p); });
    c.none.hidden = !none; c.all.hidden = none;
    if (none) {
      put(c.none, s.empty === '' ? '' : esc(one ? `Only one reading so far: ${one.says.filter(Boolean).join(', ')} (${one.name}).` : s.empty || 'Nothing has been recorded yet.'));
      c.at = c.view = null;
      return;
    }
    [now.v, y.from, y.to].concat(y.ticks || [], levels.map(l => l.at), points.map(p => p.v)).forEach(a => see(num(a)));
    if (!(hi > lo)) { const d = Math.abs(hi) * .02 || 1; hi += d; if (lo) lo -= d; }

    /* the room: the rows of words grow with the reader's text, the plot keeps its height */
    const fs = v.fs = sizeOf(c), wide = (word, bold) => {
      const key = fs + (bold ? 'b' : 'n') + word, el = c.ruler[bold ? 1 : 0];
      if (!widths[key]) { el.textContent = word; widths[key] = el.getComputedTextLength?.(); }
      return widths[key] || word.length * fs * .56;
    };
    const bands = there(s.bands).map(b => { const [l, r] = placed(ax, [b.from, b.to]); return { colour: '--text-2', ...b, l: Math.max(l ?? NaN, ax.from), r: Math.min(plus(r, 1), ax.to) }; }).filter(b => b.r > b.l);
    // Of the bands both ends, or where there is no room for them the beginnings alone.
    const ends = key => there(s.bands).map(b => placed(ax, [b[key]])[0]).filter(a => a !== null).map(a => (ax.kind === 'time' ? house(a).min : a) / 60);
    const named = hours !== 'bands' ? hours && [hours] : [ends('from').concat(ends('to')), ends('from')];
    const many = ax.hourly && ax.days.length > 1, rows = many + bands.some(b => b.word), row = f => Math.round(f * 1.45);
    const above = f => (small ? 4 : Math.ceil(f * .75) + rows * row(f)), below = f => (small ? 4 : row(f) + 7);
    const top = above(fs), tall = Math.max(small ? 16 : 72, (s.height || (small ? 40 : 240)) - above(12) - below(12)), base = top + tall, H = base + below(fs);
    let steps = small ? [] : y.ticks || ladder(lo, hi, Math.min(lo < 0 && hi > 0 ? 4 : 3, Math.floor(tall / Math.max(36, fs * 1.9))), y.dp === 0 && y.unit !== '%');
    if (!y.ticks && !small) { if (y.from === undefined) lo = steps[0]; if (y.to === undefined) hi = last(steps); }
    steps = steps.filter(t => t >= lo && t <= hi);
    y.pence = steps.every(t => Math.abs(t) < .995);             // under 40p and 20p stands 0p, not £0
    const marked = steps.map((t, i) => say(y, t, i === steps.length - 1 ? 2 : 1)), left = small ? 4 : Math.ceil(Math.max(0, ...marked.map(t => wide(t)))) + 8, right = W - 6;
    const X = a => left + (a - ax.from) / (ax.to - ax.from) * (right - left), Y = a => base - (a - lo) / (hi - lo) * tall, mid = e => X((e.at + e.to) / 2);
    Object.assign(v, { X, Y, mid, top, base });

    let ground = '', frame = '', over = '', words = '';
    // What stands already, as boxes: a word is laid at the first of its places that is free, or left out.
    const walls = [], stand = (l, r, t, b) => walls.push({ l, r, t, b });
    const lay = (word, bold, spots) => !word || spots.some(([x, m, side]) => {
      const w = wide(word, bold), l = clamp(x - w * (side || 0), left, W - w), r = l + w, t = m - fs * .55, b = m + fs * .55;
      if (r > W || t < (many ? row(fs) : 0) || b > base || walls.some(o => o.l < r + 5 && o.r > l - 5 && o.t < b && o.b > t)) return false;
      stand(l, r, t, b);
      words += text(l, m, word, fs, bold);
      return true;
    });

    /* the frame: the level lines, the days, and the words of both axes */
    steps.forEach((t, i) => { frame += across(t === 0 ? 'base' : 'grid', Y(t), left, right) + text(left - 8 - wide(marked[i]), Y(t), marked[i], fs); });
    if (!small) {
      if (!steps.includes(0)) frame += across('base', base, left, right);
      if (ax.days.length < 17) ax.days.forEach((d, i) => {
        const x = X(d.from), l = x + (i ? 7 : 0), t = many ? 0 : top, word = many && [cap(dayName(d.ymd)), day(d.ymd, 'W')].find(w => l + wide(w, 1) < X(d.to));
        if (i) { frame += down('grid', x, t, base); stand(x, x, t, top); }
        if (word) frame += text(l, fs * .75, word, fs, 1);
      });
      bottomWords(ax, named, X, wide, W, fs).forEach(t => { frame += (ax.hourly ? down('base', X(t.at), base, base + 5) : '') + text(t.x, base + 6 + fs * .7, t.word, fs); });
    }

    /* the bands, a pale ground where the bars are missing, and the marks */
    const lost = [], bare = p => { const all = p.got.filter((e, i) => e && marks[i].bar); return all.length && all.every(e => e.v === null); };
    stops.forEach((p, i) => { if (bare(p)) { if (i && bare(stops[i - 1])) last(lost).to = p.to; else lost.push({ ...p }); } });
    bands.forEach(b => { ground += block('band', X(b.l), X(b.r), top, base, b.colour); });
    lost.forEach(p => { ground += block('lost', X(p.at), X(p.to), top, base); });
    const drawn = marks.map(m => {
      const go = pts => pts.map(([x, h], i) => {
        const [a, b] = pts[i + 1] || [x, h], n = Math.ceil(Math.hypot(a - x, b - h) / 5) || 1;
        for (let j = 0; j < n; j++) stand(x + (a - x) * j / n, x + (a - x) * j / n, h + (b - h) * j / n - 2, h + (b - h) * j / n + 2);
        return r1(x) + ' ' + r1(h);
      }).join('L');
      let d = '', half = '', rings = '';
      if (m.bar) {
        const n = s.stack ? 1 : bars.length, side = s.stack ? 0 : bars.indexOf(m);
        m.items.filter(e => e.v && e.key).forEach(e => {
          const l = X(Math.max(e.at, ax.from)), step = X(Math.min(e.to, ax.to)) - l, all = step < 4 * n ? step : Math.min(28 * n, step * .72), w = all / n - (n > 1 && all > 3 * n ? 1 : 0), x = l + (step - all) / 2 + side * all / n;
          // from its foot to the figure's end, where the corners are a little round
          const end = Y(e.y1), dir = e.y1 < e.y0 ? 1 : -1, size = Math.abs(end - Y(e.y0)), foot = r1(end - dir * Math.max(1, size - (e.y0 && w > 4 && size > 3 ? 1 : 0)));
          const r = (!s.stack || heap[e.key] === e.y1) && w >= 5 ? r1(Math.min(3, Math.abs(end - foot))) : 0, k = dir * r;
          const bar = `M${r1(x)} ${foot}V${r1(end - k)}${r ? `q0 ${k} ${r} ${k}` : ''}H${r1(x + w - r)}${r ? `q${r} 0 ${r} ${-k}` : ''}V${foot}z`;
          if (e.open) half += bar; else d += bar;
          stand(x, x + w, Math.min(end, foot), Math.max(end, foot));
        });
        return path('fill', d, m.colour) + (half && path('fill open', half, m.colour));
      }
      m.pieces.forEach(p => {
        const at = p.map(e => [mid(e), Y(e.v)]), pts = m.step ? at.flatMap(([x, h], i) => (i ? [[x, at[i - 1][1]], [x, h]] : [[x, h]])) : at, way = go(pts), foot = r1(Y(clamp(0, lo, hi)));
        if (m.kind === 'area') d += path('soft', `M${r1(pts[0][0])} ${foot}L${way}V${foot}z`, m.colour);
        if (m.kind === 'range') d += path('soft', `M${way}L${go(p.map(e => [mid(e), Y(e.low)]).reverse())}z`, m.colour);
        // one reading between two gaps is a dot: a line of no length, with round ends
        else if (m.kind !== 'points') d += path('line' + (m.dash ? ' dash' : '') + (m.quiet ? ' thin' : ''), 'M' + way + (pts.length < 2 ? 'h.01' : ''), m.colour);
        if (m.dots || m.kind === 'points') p.forEach(e => { if (inside(ax, (e.at + e.to) / 2)) rings += ring('ring', mid(e), Y(e.v), 3, m.colour); });
        if (small && p === last(m.pieces)) rings += ring('fill', ...last(pts), 3, m.colour);
      });
      const box = [left, top - 4, right - left, tall + 8];  // cut at both ends of the axis
      return `<svg x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" viewBox="${box.join(' ')}">${d}</svg>${rings}`;
    });

    /* now, the points and the levels, then every word */
    const here = inside(ax, now.at), x = X(now.at), h = now.v === null ? top + fs * .7 : Y(now.v);
    if (here) {
      over += down('now', x, top, base) + (now.v === null ? '' : ring('now-dot', x, h, 4));
      stand(x, x, top, base);
    }
    points.forEach(p => { const x = X(p.at), h = Y(p.v); over += ring('ring', x, h, 4, p.colour); stand(x - 3, x + 3, h - 5, h + 5); });
    // Each word of a band is said once before any is said twice. One with no room goes to the key, and so does a level's.
    const saidIn = b => b.named || (b.named = lay(b.word, 0, [.5, 1, 0].map(f => [X(b.l) + (X(b.r) - X(b.l)) * f, top - fs * 1.35, f])));
    const spare = bands.filter((b, i) => b.word && !bands.slice(0, i).some(o => o.word === b.word) && !bands.some(o => o.word === b.word && saidIn(o))).map(b => ({ kind: 'range', name: b.word, colour: b.colour }));
    if (here) {
      lay(now.word, 1, [h, h - 1.3 * fs, h + 1.3 * fs, top + fs * .7, base - fs, top + tall / 2].flatMap(m => [[x - 9, m, 1], [x + 9, m]]));
      stand(x - 9, x + 9, h - fs, h + fs);                  // no other word so near that it could be this one's
    }
    // A point's word is on a level with it where that is free: over a further part of the line it reads as that part's.
    // It keeps off the line of a level as well, if it has another place.
    const off = ([, m]) => levels.every(l => Math.abs(Y(l.at) - m) > fs * .6);
    points.forEach(p => {
      const x = X(p.at), h = Y(p.v), spots = [[x + 11, h, 0], [x - 11, h, 1]].concat([0, 1, .5].flatMap(side => [.1, .6, 1, 1.4, 2.2].flatMap(f => [-1, 1].map(d => [x + 8 - 16 * side, h + d * (6 + f * fs), side]))));
      lay(p.word, 1, spots.filter(off)) || lay(p.word, 1, spots);
    });
    levels.forEach(l => {
      over += across('level', Y(l.at), left, right);
      if (l.key || !lay(l.word, 0, [1, 0, .5, .75, .25].flatMap(f => [.8, -.8].map(d => [left + (right - left) * f, Y(l.at) + d * fs, f])))) spare.push({ dash: true, name: l.word, colour: '--text-2' });
    });
    lost.forEach(p => lay(['Nothing recorded', 'No record'].find(t => wide(t) + 8 < X(p.to) - X(p.at)), 0, [top + fs, top + tall / 2, base - fs].map(m => [mid(p), m, .5])));
    bands.forEach(saidIn);

    const layers = [ground, frame].concat(drawn, over + words, '');
    if (c.svg.children.length !== layers.length) c.svg.innerHTML = '<g></g>'.repeat(layers.length);
    layers.forEach((html, i) => put(c.svg.children[i], html));
    set(c.svg, { viewBox: `0 0 ${W} ${H}`, height: H, style: `--drawn:${H}px` });
    v.widest = marks.map((m, i) => longest(stops.map(p => p.says[i])));
    v.start = Math.max(0, stops.reduce((a, p, i) => (!p.gone && (now.at === null || p.at <= now.at) ? i : a), -1));
    c.top.hidden = small; c.fold.hidden = small || s.table === false;
    set(c.plot, small ? { role: 'img', 'aria-label': s.name + (s.says ? '. ' + s.says : '') }
      : { role: 'slider', tabindex: 0, 'aria-label': s.name, 'aria-describedby': s.saysAt || c.says.id, 'aria-valuemin': 1, 'aria-valuemax': stops.length });
    if (small) return;
    c.says.hidden = !s.says;
    put(c.says, esc(s.says));
    put(c.key, s.key === false ? '' : marks.filter(m => !m.unnamed && m.key !== false).concat(spare).map(m => `<span>${sign(m)}${[m.name, m.total].filter(t => t || t === 0).map(esc).join(' ')}</span>`).join(''));
    put(c.ghost, readHtml(v, { name: longest(stops.map(p => p.name)), says: v.widest }));      // its room is always kept
    put(c.sum, `Show as a table<span class="sr-only">: ${esc(s.name)}</span>${root.DashIcons ? root.DashIcons.svg('next', 16) : ''}`);
    table(c);
    const was = c.at;
    if (!was || !on(ax, was)) { rest(c); return; }
    const same = stops.findIndex(p => p.at === was.at && p.to === was.to);
    read(c, same < 0 ? nearest(v, mid(was)) : same);
  }

  /* ---- reading it ---- */
  let held = 0, reading = null, count = 0;  // until when a finger is on a chart; the one that is read
  function valuesAt(v, p) {
    const t = a => say(v.y, a);
    return v.marks.map((m, i) => {
      const e = p.got[i];
      return !e || p.gone ? '' : e.v === null ? 'no reading' : m.kind === 'range' && t(e.low) !== t(e.v) ? t(e.low).split(' ' + v.y.unit)[0] + ' to ' + t(e.v) : t(m.down ? Math.abs(e.v) : e.v) + (e.open ? ' so far' : '');
    });
  }
  const told = (v, p) => v.marks.map((m, i) => ({ m, t: p.says[i], room: v.widest[i] })).filter(a => a.t);
  // Each value has the room of the widest, so nothing beside it moves.
  const readHtml = (v, p) => `<b>${esc(p.name)}</b>` + (told(v, p).map(a => `<span class="d-ch-v">${sign(a.m)}${esc(a.m.name)} <b>${esc(a.t)}<i>${esc(a.room)}</i></b></span>`).join('') || '<span class="d-ch-v">Nothing recorded</span>');
  // The place whose middle is nearest, but a bar under the pointer first. A gap in a line goes by its middle: its ends are readings.
  function nearest(v, x) {
    const far = p => Math.abs(v.mid(p) - x) - (long(p) && !p.gap && x >= v.X(p.at) && x < v.X(p.to) ? 1e6 : 0);
    return v.stops.reduce((a, p, i) => (far(p) < far(v.stops[a]) ? i : a), 0);
  }
  function tell(c, i) {
    const p = c.view.stops[i];
    set(c.plot, { 'aria-valuenow': i + 1, 'aria-valuetext': p.name + ': ' + (told(c.view, p).map(a => a.m.name + ' ' + a.t).join(', ') || 'nothing recorded') });
  }
  function read(c, i) {
    const v = c.view, p = v.stops[i], l = v.X(Math.max(p.at, v.ax.from)), r = v.X(Math.min(p.to, v.ax.to)), x = (l + r) / 2, column = r - l > 3;
    c.at = { i, at: p.at, to: p.to };
    if (reading && reading !== c) rest(reading);
    reading = c;
    put(last(c.svg.children), (column ? block('read-col', l, r, v.top, v.base) : '') + (column && v.marks.some(m => m.bar) ? '' : down('read', x, v.top, v.base)) +
      v.marks.map((m, j) => {
        const e = p.got[j], dot = a => ring('read-dot', v.mid(e), v.Y(a), 4, m.colour);
        return !e || e.v === null || m.bar ? '' : dot(e.v) + (m.kind === 'range' ? dot(e.low) : '');
      }).join(''));
    put(c.out, readHtml(v, p));
    // It stands over its place, on the key's lines, and on the sentence's only when it needs more.
    c.top.classList.add('on');
    if (c.out.offsetHeight > c.top.offsetHeight - c.says.offsetHeight) c.top.classList.add('over');
    const w = c.out.offsetWidth || 0;
    c.out.style.transform = `translateX(${Math.round(clamp(x - w / 2, 0, v.W - w))}px)`;
    tell(c, i);
  }
  function rest(c) {
    c.at = null;
    if (reading === c) reading = null;
    c.top.classList.remove('on', 'over');
    if (!c.view || c.view.small) return;
    put(last(c.svg.children), '');
    tell(c, c.view.start);
  }
  /* On a phone a table of many columns has its unit once, over it, and of each
     row's time only when it begins, under its day; so no column is cut off. */
  function table(c) {
    const v = c.view, n = v ? v.marks.length : 0, th = (scope, t, more = '') => `<th scope="${scope}"${more}>${esc(t)}</th>`;
    if (!v || !c.fold.open) return;
    const unit = v.y.unit, tight = !!unit && v.ax.kind === 'time' && n > 3 && v.W < 34 * v.fs, ymd = p => house(p.at).ymd;
    const whole = tight && v.stops.every(p => !house(p.at).min && !house(p.to).min), days = tight && !whole && v.ax.days.length > 1;
    const head = p => (whole ? day(ymd(p), 'd m') : tight ? cap(clock(house(p.at).min)) : p.name), cell = t => (tight ? t.replace(' ' + unit, '') : t);
    const over = (p, i) => (days && (!i || ymd(v.stops[i - 1]) !== ymd(p)) ? `<tr class="d-ch-day">${th('colgroup', cap(dayName(ymd(p))), ` colspan="${n + 1}"`)}</tr>` : '');
    put(c.rows, `<table${tight ? ` class="tight"><caption>In ${esc(unit)}${whole ? '' : ', each row from its time to the next'}.</caption` : ''}><thead><tr>${
      th('col', (v.s.x || {}).head || (v.ax.kind === 'days' || whole ? 'Day' : v.ax.hourly || tight ? 'Time' : 'When'))}${v.marks.map(m => th('col', (tight && m.short) || m.name)).join('')}</tr></thead><tbody>${v.stops.map((p, i) => `${over(p, i)}<tr>${th('row', head(p))}${p.gone
      ? `<td colspan="${n}">Nothing recorded</td>` : p.says.map(t => `<td>${esc(cell(t))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    set(c.rows, { 'aria-label': v.s.name + ', as a table' });
  }

  function listen(c) {
    const p = c.plot, hear = (names, f) => names.split(' ').forEach(n => p.addEventListener(n, e => { if (c.view && !c.view.small) f(e, e.pointerType === 'mouse'); }));
    const look = e => { const r = p.getBoundingClientRect(); read(c, nearest(c.view, (e.clientX - r.left) * (r.width ? c.view.W / r.width : 1))); };
    let soon = 0;                           // a finger on its way past, to scroll, reads nothing
    const never = () => { root.clearTimeout(soon); soon = 0; };
    c.el.addEventListener('pointerdown', () => { held = Date.now() + HELD_MS; }, true);
    hear('pointerdown', (e, mouse) => {
      never();
      if (mouse) look(e); else soon = root.setTimeout(() => { soon = 0; look(e); }, 120);
    });
    hear('pointermove', e => { if (!soon) look(e); });
    hear('pointerup', e => { if (soon) look(e); });
    hear('pointercancel', () => { if (!soon) rest(c); });     // it went on to scroll the page
    hear('pointerup pointercancel', never);
    hear('pointerleave', (e, mouse) => { if (mouse) rest(c); });
    hear('focus', () => { if (!c.at) read(c, c.view.start); });
    // A page that draws its card anew takes the focus away for a moment, and show gives it back.
    hear('blur', () => root.setTimeout(() => { if (doc.activeElement !== p && c.at) rest(c); }, 0));
    hear('keydown', e => {
      const n = c.view.stops.length, far = Math.max(2, Math.round(n / 10)), go = { ArrowLeft: -1, ArrowRight: 1, PageDown: -far, PageUp: far, Home: -n, End: n }[e.key];
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') rest(c);
      if (!go) return;
      e.preventDefault();
      read(c, clamp(c.at ? c.at.i + go : Math.abs(go) < n ? c.view.start : go, 0, n - 1));
    });
    c.fold.addEventListener('toggle', () => table(c));
    c.rows.addEventListener('scroll', () => { if (c.el.isConnected) c.scrolled = [c.rows.scrollLeft, c.rows.scrollTop]; });
    c.el.addEventListener('focus', e => { c.focused = e.target; }, true);
    c.el.addEventListener('blur', e => root.setTimeout(() => { if (doc.activeElement !== e.target && c.focused === e.target) c.focused = null; }, 0), true);
  }

  /* ---- one chart, and all of them ---- */
  const bit = (tag, name, inner = '', more = '') => `<${tag} class="d-ch-${name}"${more}>${inner}</${tag}>`, HIDE = ' aria-hidden="true"';
  const HTML = bit('i', 'em') + bit('p', 'none') + bit('div', 'all', bit('div', 'top', bit('div', 'rest', bit('p', 'says') + bit('div', 'key d-legend')) + bit('div', 'ghost d-ch-read d-legend', '', HIDE) + bit('div', 'out d-ch-read d-legend', '', HIDE)) +
    bit('div', 'plot', bit('svg', 'svg d-chart', '', HIDE) + bit('svg', 'ruler d-chart', '<text></text><text class="d-t"></text>', HIDE)) +
    bit('details', 'fold d-fold', bit('summary', 'sum') + bit('div', 'rows', '', ' tabindex="0" role="region"')));
  doc.addEventListener('pointerdown', e => { if (reading && !reading.el.contains(e.target)) rest(reading); }, true);
  ['pointerup', 'pointercancel'].forEach(n => doc.addEventListener(n, () => { if (held) held = Date.now() + AFTER_MS; }, true));       // the click comes a moment later
  const charts = {};                        // by id: a page that makes its box anew has the chart as it was
  ['beforeprint', 'afterprint'].forEach(n => root.addEventListener?.(n, () => {
    printing = n === 'beforeprint';
    doc.querySelectorAll('.d-ch').forEach(e => { const c = e.parentNode._chart; if (c && c.el === e && c.view) draw(c); });
  }));
  function make() {
    const el = doc.createElement('div'), c = { el, at: null };
    el.className = 'd-ch';
    el.innerHTML = HTML;
    'em none all top says key ghost out plot svg fold sum rows'.split(' ').forEach(name => { c[name] = el.querySelector('.d-ch-' + name); });
    c.ruler = el.querySelectorAll('.d-ch-ruler text');
    c.says.id = 'd-ch-says-' + (++count);
    listen(c);
    // In the next frame: to Safari an observer that resizes what it watches is an error.
    if (root.ResizeObserver) {
      const watch = new root.ResizeObserver(() => root.requestAnimationFrame(() => {
        if (printing) return;
        if (!c.view || el.clientWidth !== c.view.W || sizeOf(c) !== c.view.fs) again(c);
      }));
      watch.observe(el); watch.observe(c.em);
    }
    return c;
  }
  // Nothing is drawn under a finger or a held button: it waits.
  function again(c) {
    const left = held - Date.now();
    root.clearTimeout(c.later);
    if (left > 0 && left <= HELD_MS) c.later = root.setTimeout(() => again(c), Math.min(left, AFTER_MS)); else draw(c);
  }
  function show(box, spec) {
    if (!box) return;
    const id = spec.id || box.id, was = id ? charts[id] : box._chart, c = was && (was === box._chart || !was.el.isConnected) ? was : make();
    box._chart = c;
    if (id) charts[id] = c;
    c.spec = spec;
    if (c.el.parentNode !== box) {
      box.textContent = '';
      box.appendChild(c.el);
      if (c.scrolled) [c.rows.scrollLeft, c.rows.scrollTop] = c.scrolled;
      if (c.focused && doc.activeElement === doc.body) c.focused.focus({ preventScroll: true });
    }
    again(c);
  }

  root.DashChart = { show, clock, parts: { ladder, moments, say } };
}(typeof window !== 'undefined' ? window : globalThis));
