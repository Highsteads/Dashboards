/*
 * Filename:    plan-view.js
 * Description: The Battery plan page's words and picture (3.80.0), kept apart
 *              from plan.html so a test can drive them with a real plan.
 *
 *              The plan is SigenEnergyManager's own (5.152.0 and later,
 *              /api/plan, the same thing it writes to forward_plan.json): what
 *              its Flux controller means to do with the battery over the next
 *              day, half hour by half hour, already joined into runs with a
 *              reason each. Nothing here re-plans or second-guesses it. This
 *              file only says it in the house's words and draws it:
 *                - every time is the HOUSE's clock (DashUI.serverNow), never
 *                  the phone's, so a plan read from abroad says 4pm for 4pm;
 *                - an amount too small to name is "nothing", and kWh are said
 *                  the way SigenEnergyManager says them ("6 kWh", "0.4 kWh").
 *                  The figures reach this page already rounded (to 0.1 kWh in
 *                  the summary, 0.01 in each step), so one can now and then
 *                  read a kWh away from the manager's own sentence;
 *                - a plan that has stopped being refreshed says how old it is,
 *                  and a missing or older manager says what is needed.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        22-12-2026
 * Version:     1.2 (drawn at its real width, so its words are 12 px on every screen;
 *              the two labels keep off the line; no web server's words in an error)
 *              1.1 (review 16-12-2026: a missing figure is missing, never 0, and the
 *              chart leaves a gap for it; a plan that could not be refreshed says so)
 *              1.0
 */
(function (root) {
  'use strict';

  var NOTHING_KWH = 0.05;          // forward_plan.NOTHING_KWH: below this, "nothing"
  var FRESH_MS    = 15 * 60000;    // a new plan comes every 5 minutes; three missed is worth saying
  var OLD_MS      = 60 * 60000;    // an hour old: say so at the top, in amber
  var EXTRA_KWH   = 0.5;           // forward_plan's own bar for naming sun, grid or an event in a step

  /* What each action is called, and its colour. The long words are
     SigenEnergyManager's own (forward_plan.ACTION_WORDS); the short ones are
     for the legend. An action this page does not know is quoted, not
     dropped, so a new one shows up rather than vanishing. */
  var ACTIONS = {
    charge: { short: 'Buying cheap',              long: 'charging from the grid at the cheap rate',                          colour: 'var(--grid-imp)' },
    hold:   { short: 'Holding',                   long: 'holding the battery while the grid runs the house at the cheap rate', colour: 'var(--text-secondary)' },
    sell:   { short: 'Selling',                   long: 'selling to the grid at the peak price',                             colour: 'var(--grid-exp)' },
    house:  { short: 'Battery through the peak',  long: 'running the house from the battery through the peak',               colour: 'var(--home-load)' },
    self:   { short: 'Running on its own',        long: 'running the house on its own',                                     colour: 'var(--bat)' }
  };
  function actionOf(name) {
    var key = String(name || '');
    if (Object.prototype.hasOwnProperty.call(ACTIONS, key)) return ACTIONS[key];
    var quoted = '"' + String(name || 'unknown') + '"';
    return { short: quoted, long: quoted, colour: 'var(--warn)' };
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* A figure, or null when there is none: Number(null) and Number('') are 0,
     which read a missing battery level as an empty battery. */
  function num(v) {
    if (v == null || v === '' || typeof v === 'boolean') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function ms(iso) { var t = Date.parse(iso); return isFinite(t) ? t : null; }

  /* ── words for numbers ─────────────────────────────────────────────── */
  function kwh(v) {
    v = Number(v);
    if (v >= 1.95) return Math.floor(v + 0.5) + ' kWh';
    return (Math.floor(v * 10 + 0.5) / 10).toFixed(1) + ' kWh';
  }
  function about(v) {
    v = num(v);
    return v == null || v < NOTHING_KWH ? 'nothing' : 'about ' + kwh(v);
  }
  /* Halves to the even number, as SigenEnergyManager's f"{v:.0f}" does, so
     90.5 reads 90% here as it does in the manager's own sentence. */
  function roundHalfEven(v) {
    var f = Math.floor(v), d = v - f;
    if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
    return Math.round(v);
  }
  function pct(v) { v = num(v); return v == null ? '—' : roundHalfEven(v) + '%'; }

  /* ── the house's clock ─────────────────────────────────────────────── */
  function houseAt(t) {
    var ui = root.DashUI;
    if (ui && typeof ui.serverNow === 'function') {
      var p = ui.serverNow(t), ymd = p.ymd.split('-').map(Number);
      return { y: ymd[0], m: ymd[1] - 1, d: ymd[2], min: p.min };
    }
    var dt = new Date(t);
    return { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(),
             min: dt.getHours() * 60 + dt.getMinutes() };
  }
  /* minutes after midnight -> "4pm", "6:30pm", "midnight", "noon" */
  function clock(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    if (mins === 0) return 'midnight';
    if (mins === 720) return 'noon';
    var h = Math.floor(mins / 60), m = mins % 60;
    return (h % 12 === 0 ? 12 : h % 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm');
  }
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dayDiff(t, nowMs) {
    var a = houseAt(t), n = houseAt(nowMs);
    return Math.round((Date.UTC(a.y, a.m, a.d) - Date.UTC(n.y, n.m, n.d)) / 86400000);
  }
  /* "4pm", "2am tomorrow", "9am on Wednesday": the day only when it is not
     today. The midnight that ends today is "midnight tonight", as
     forward_plan.spoken_time says it: "midnight tomorrow" reads as the one a
     day later. */
  function when(t, nowMs) {
    if (t == null) return '';
    var a = houseAt(t), diff = dayDiff(t, nowMs);
    var c = clock(a.min);
    if (diff === 0) return c;
    if (diff === 1) return c + (a.min === 0 ? ' tonight' : ' tomorrow');
    if (diff === -1) return c + ' yesterday';
    return c + ' on ' + DAYS[new Date(Date.UTC(a.y, a.m, a.d)).getUTCDay()];
  }
  /* "4pm to 6:30pm", "7pm to 2am tomorrow", and "2am to 4:30am tomorrow"
     rather than naming tomorrow twice, as the manager's sentences do. */
  function range(a, b, nowMs) {
    var end = when(b, nowMs), start = when(a, nowMs);
    if (a != null && b != null && dayDiff(a, nowMs) === dayDiff(b, nowMs) &&
        dayDiff(a, nowMs) !== 0 && houseAt(a).min !== 0 && houseAt(b).min !== 0) {
      start = clock(houseAt(a).min);
    }
    return start + ' to ' + end;
  }
  function agoWords(t) {
    var mins = Math.floor(t / 60000);
    if (mins < 1) return 'less than a minute';
    if (mins < 60) return mins + (mins === 1 ? ' minute' : ' minutes');
    var h = Math.floor(mins / 60);
    return h + (h === 1 ? ' hour' : ' hours');
  }
  function joinAnd(list) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ── what state the plan is in ─────────────────────────────────────── */
  /* 'ok' a plan to show; 'old' a plan to show, marked as old; 'none' no plan,
     with the manager's reason. Pure, so a test can drive it. */
  function verdict(plan, nowMs) {
    if (!plan || typeof plan !== 'object')
      return { state: 'none', text: 'SigenEnergyManager sent nothing this page can read.' };
    if (!plan.available || !Array.isArray(plan.slots) || !plan.slots.length) {
      var why = String(plan.stopped || '').trim();
      return { state: 'none',
               text: why ? 'There is no plan at the moment: ' + why + '.'
                         : 'There is no plan at the moment.' };
    }
    var made = ms(plan.madeAt), age = made == null ? null : nowMs - made;
    // A held plan first: SigenEnergyManager keeps the last good one for up to
    // half an hour and says why, so past 15 minutes it is still planning and
    // "it may have stopped" would be wrong.
    if (plan.heldBecause) {
      return { state: age != null && age > OLD_MS ? 'old' : 'ok', age: age,
               text: 'This is the last good plan' + (age != null ? ', made ' + agoWords(age) + ' ago' : '') +
                     ': a new one could not be made because ' + plan.heldBecause + '.' };
    }
    if (age != null && age > FRESH_MS) {
      return { state: age > OLD_MS ? 'old' : 'ok', age: age,
               text: 'This plan was made ' + agoWords(age) + ' ago. SigenEnergyManager usually makes a new one every five minutes, so it may have stopped planning.' };
    }
    return { state: 'ok', age: age, text: '' };
  }

  /* ── the chips under the headline ──────────────────────────────────── */
  /* "now" only while the plan is fresh. One left on screen says the time it
     was made instead (F-054). */
  function nowWords(plan, nowMs) {
    var made = ms(plan.madeAt);
    return made == null || nowMs - made <= FRESH_MS ? 'now' : 'at ' + when(made, nowMs);
  }
  function chips(plan, nowMs) {
    var s = plan.summary || {}, out = [], now = nowWords(plan, nowMs);
    out.push({ text: 'Battery ' + pct(s.socNowPct) + ' ' + now, cls: '' });
    if (s.fullNow) out.push({ text: 'Full ' + now, cls: 'good' });
    else if (s.fullAt) out.push({ text: 'About full by ' + when(ms(s.fullAt), nowMs), cls: 'good' });
    else out.push({ text: 'Does not fill', cls: '' });
    /* The low point, read as forward_plan.summary means it: lowestPct is where
       the level stops falling and turns, with a final fall left out, so the
       plan's end can be lower still (endPct, fallingAtEnd). The amber is
       judged on the true minimum (minPct), wherever it falls. */
    var low = num(s.lowestPct), end = num(s.endPct), reserve = num(plan.reservePct);
    var min = num(s.minPct) != null ? num(s.minPct) : Math.min(low == null ? 100 : low, end == null ? 100 : end);
    var near = function (v) { return reserve != null && v != null && v <= reserve + 3 ? 'warn' : ''; };
    var endsLower = s.lowestAt != null && s.fallingAtEnd && end != null && low != null && pct(end) !== pct(low) && end < low;
    var isNow = s.lowestAt != null && s.lowestAt === s.from;
    if (low != null && s.lowestAt == null) {
      out.push({ text: 'Falls to ' + pct(end != null ? end : low) + ' by the end', cls: near(min) });
    } else if (low != null && isNow && endsLower) {
      out.push({ text: 'Ends lower, at ' + pct(end) + ' and still falling', cls: near(min) });
    } else if (low != null) {
      out.push({ text: 'Lowest ' + pct(low) + ' ' + (isNow ? now : 'at ' + when(ms(s.lowestAt), nowMs)), cls: near(low) });
      if (endsLower) out.push({ text: 'Then ' + pct(end) + ' and still falling at the end', cls: near(end) });
    }
    if (num(s.exportKwh) >= NOTHING_KWH) out.push({ text: 'Sells ' + about(s.exportKwh), cls: '' });
    if (num(s.importKwh) >= NOTHING_KWH) out.push({ text: 'Buys ' + about(s.importKwh), cls: '' });
    return out;
  }

  /* ── the steps ─────────────────────────────────────────────────────── */
  function runRows(plan, nowMs) {
    return (plan.runs || []).map(function (r) {
      var a = actionOf(r.action), figure = '';
      if (r.action === 'charge') figure = num(r.importKwh) >= NOTHING_KWH ? 'buying ' + about(r.importKwh) : '';
      else if (r.action === 'sell') figure = num(r.exportKwh) >= NOTHING_KWH ? 'selling ' + about(r.exportKwh) : '';
      else {
        // As forward_plan.sentences names them, at its own 0.5 kWh bar: an
        // export in a step that is not a sale is a grid event or spare sun,
        // and a step losing forty points with neither named would hide it.
        var bits = [], ev = num(r.eventExportKwh) || 0, spare = (num(r.exportKwh) || 0) - ev;
        if (num(r.pvKwh) >= EXTRA_KWH) bits.push(about(r.pvKwh) + ' of sun');
        if (num(r.importKwh) >= EXTRA_KWH) bits.push(about(r.importKwh) + ' from the grid');
        if (ev >= EXTRA_KWH) bits.push(about(ev) + ' to the grid for a grid event');
        if (spare >= EXTRA_KWH) bits.push(about(spare) + ' of spare sun to the grid');
        figure = joinAnd(bits);
      }
      var soc = r.action === 'hold' ? 'stays at about ' + pct(r.socEndPct)
              : pct(r.socStartPct) + ' to ' + pct(r.socEndPct);
      return {
        action: String(r.action || ''), colour: a.colour,
        range: range(ms(r.start), ms(r.end), nowMs), key: String(ms(r.start) || ''),
        what: cap(a.long), soc: soc, figure: figure,
        reason: String(r.reason || '')
      };
    });
  }

  /* ── the picture ───────────────────────────────────────────────────── */
  /* Drawn at the size it is shown (opts.width, in pixels), so its letters
     stay the size the theme gives them on every screen. Without a width it is
     640 wide, or 360 on a narrow screen (opts.narrow). Under 520 there is a
     label every six hours, not three. */
  var PL = 42, PR = 10, PT = 12, PB = 26;
  /* Where a label goes: the first of the places offered that is inside the
     picture and clear of the line and of the labels already there; failing
     that, clear of the labels; failing that, inside. Letters are taken as 7
     wide, a shade over what they are. */
  function placeLabel(text, places, pts, taken, W, H) {
    var w = text.length * 7;
    var box = function (p) { var x0 = p[2] === 'start' ? p[0] : p[2] === 'end' ? p[0] - w : p[0] - w / 2; return [x0, p[1] - 11, x0 + w, p[1] + 3]; };
    var hitsLine = function (b) {
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], c = pts[i];
        if (!a || !c || c[0] < b[0] || a[0] > b[2]) continue;
        // the line's height over the part of it that runs through the box
        var at = function (x) { return c[0] === a[0] ? c[1] : a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]); };
        var y0 = at(Math.max(a[0], b[0])), y1 = at(Math.min(c[0], b[2]));
        if (Math.max(y0, y1) >= b[1] - 2 && Math.min(y0, y1) <= b[3] + 2) return true;
      }
      return false;
    };
    var inside = places.filter(function (p) { var b = box(p); return b[0] >= PL && b[2] <= W - PR && b[1] >= PT - 2 && b[3] <= H - PB + 2; });
    var apart = inside.filter(function (p) {
      var b = box(p);
      return !taken.some(function (t) { return b[0] < t[2] + 4 && b[2] > t[0] - 4 && b[1] < t[3] + 2 && b[3] > t[1] - 2; });
    });
    var best = apart.filter(function (p) { return !hitsLine(box(p)); })[0] || apart[0] || inside[0] || places[0];
    taken.push(box(best));
    return best;
  }
  /* The house-clock minute count since an epoch, for finding where the hour
     boundaries fall: a label goes where the count crosses a multiple of
     `every`, so a house whose clock sits at :45 past UTC (Nepal) still gets
     its labels, and a clock-change day neither doubles nor drops one. */
  function houseMinutes(t) {
    var h = houseAt(t);
    return Date.UTC(h.y, h.m, h.d) / 60000 + h.min;
  }
  function chart(plan, nowMs, opts) {
    var narrow = !!(opts && opts.narrow), given = opts && opts.width > 0 ? Math.max(240, Math.round(opts.width)) : 0;
    var W = given || (narrow ? 360 : 640), H = W < 520 ? 200 : given ? 240 : 220, EVERY = W < 520 ? 360 : 180;
    var slots = (plan.slots || []).filter(function (s) { return ms(s.start) != null && ms(s.end) != null; });
    if (!slots.length) return '';
    var t0 = ms(slots[0].start), t1 = ms(slots[slots.length - 1].end);
    if (!(t1 > t0)) return '';
    var x = function (t) { return PL + (W - PL - PR) * (t - t0) / (t1 - t0); };
    var y = function (p) { return PT + (H - PT - PB) * (1 - Math.max(0, Math.min(100, p)) / 100); };
    var f = function (v) { return Math.round(v * 10) / 10; };
    var anchorAt = function (px, half) { return px > W - PR - half ? 'end' : (px < PL + half ? 'start' : 'middle'); };
    // A level the plan does not give is null: a gap in the line, never 0%.
    var levels = [num(slots[0].socStartPct)].concat(slots.map(function (s) { return num(s.socEndPct); }));
    var reserve = num(plan.reservePct);
    var lo = -1;
    for (var i = 0; i < levels.length; i++) if (levels[i] != null && (lo < 0 || levels[i] < levels[lo])) lo = i;
    if (lo < 0) return '';
    var out = [];
    var now = nowWords(plan, nowMs);
    var label = 'The battery level through the plan: ' + pct(levels[0]) + ' ' + now + ', lowest ' + pct(levels[lo]) + ' ' +
                (lo === 0 ? now : 'at ' + when(ms(slots[lo - 1].end), nowMs)) + ', ' +
                pct(levels[levels.length - 1]) + ' at the end' +
                (reserve != null ? ', against a reserve of ' + pct(reserve) : '') + '.';
    out.push('<svg class="plan-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">');
    // what it is doing, as bands behind the line
    (plan.runs || []).forEach(function (r) {
      var a = ms(r.start), b = ms(r.end);
      if (a == null || b == null) return;
      a = Math.max(a, t0); b = Math.min(b, t1);
      if (!(b > a)) return;
      out.push('<rect class="band band-' + esc(r.action) + '" x="' + f(x(a)) + '" y="' + PT + '" width="' +
               f(x(b) - x(a)) + '" height="' + (H - PT - PB) + '" style="fill:' + actionOf(r.action).colour + '"/>');
    });
    // the scale
    [0, 25, 50, 75, 100].forEach(function (p) {
      out.push('<line class="grid" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + f(y(p)) + '" y2="' + f(y(p)) + '"/>');
      out.push('<text class="ylab" x="' + (PL - 6) + '" y="' + f(y(p) + 4) + '">' + p + '%</text>');
    });
    // hours, every three (six when narrow), on the house's clock
    var edges = [t0].concat(slots.map(function (s) { return ms(s.end); }));
    for (var k = 1; k < edges.length; k++) {
      var m0 = houseMinutes(edges[k - 1]), m1 = houseMinutes(edges[k]);
      var mark = Math.floor(m1 / EVERY) * EVERY;           // the last boundary at or before this edge
      if (!(mark > m0 || (k === 1 && mark === m0))) continue;
      var at = edges[k] - (m1 - mark) * 60000, px = x(at);
      out.push('<text class="xlab" x="' + f(px) + '" y="' + (H - 8) + '" text-anchor="' + anchorAt(px, 22) + '">' +
               esc(clock(((mark % 1440) + 1440) % 1440)) + '</text>');
    }
    var pts = levels.map(function (v, j) { return v == null ? null : [x(edges[j]), y(v)]; });
    var first = cap(now === 'now' ? now : clock(houseAt(ms(plan.madeAt)).min));   // the word in the top-left corner
    var taken = [[PL, PT, PL + Math.max(30, 2 + first.length * 7), PT + 15]];
    // Where the two labels go. The lowest point first: above it, beside it,
    // under the reserve line, or the nearest place that is clear; then the
    // reserve's own words, on the left where they can be.
    var lx = pts[lo][0], ly = pts[lo][1], ltext = 'Lowest ' + pct(levels[lo]);
    var ry = reserve == null ? null : y(reserve), rtext = 'Reserve ' + pct(reserve);
    var spots = [[0, -9], [10, 4], [-10, 4], [0, 18]], rest = [];
    if (ry != null) {
      var drop = Math.max(18, ry + 14 - ly);
      spots.push([0, drop], [4, drop], [-4, drop]);
      taken.push([PL, ry, W - PR, ry]);
    }
    for (var dy = -60; dy <= 72; dy += 6) for (var dx = 4; dx <= 64; dx += 12) rest.push([dx, dy], [-dx, dy]);
    rest.sort(function (a, b) { return Math.abs(a[0]) + Math.abs(a[1] - 4) - Math.abs(b[0]) - Math.abs(b[1] - 4); });
    var lp = placeLabel(ltext, spots.concat(rest).map(function (s) {
      return [lx + s[0], ly + s[1], s[0] > 0 ? 'start' : s[0] < 0 ? 'end' : 'middle'];
    }), pts, taken, W, H);
    // the reserve
    if (ry != null) {
      taken.splice(1, 1);                                  // its own line is no obstacle to its words
      var rspots = [[PL + 4, ry + 14, 'start'], [W - PR - 4, ry + 14, 'end'], [W - PR - 4, ry - 5, 'end'], [PL + 4, ry - 5, 'start']];
      for (var q = 1; q < 8; q++) [14, -5].forEach(function (d) { rspots.push([PL + (W - PL - PR) * q / 8, ry + d, 'middle']); });
      var rp = placeLabel(rtext, rspots, pts, taken, W, H);
      out.push('<line class="reserve" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + f(ry) + '" y2="' + f(ry) + '"/>');
      out.push('<text class="rlab" x="' + f(rp[0]) + '" y="' + f(rp[1]) + '" text-anchor="' + rp[2] + '">' + rtext + '</text>');
    }
    // the battery level
    var run = [];
    var flush = function () {
      if (run.length > 1)
        out.push('<polyline class="soc" points="' + run.map(function (q) { return f(q[0]) + ',' + f(q[1]); }).join(' ') + '"/>');
      run = [];
    };
    pts.forEach(function (q) { if (q) run.push(q); else flush(); });
    flush();
    // its lowest point
    out.push('<circle class="lowest" cx="' + f(lx) + '" cy="' + f(ly) + '" r="4"/>');
    out.push('<text class="lolab" x="' + f(lp[0]) + '" y="' + f(lp[1]) + '" text-anchor="' + lp[2] + '">' + ltext + '</text>');
    out.push('<text class="nowlab" x="' + (PL + 2) + '" y="' + (PT + 12) + '">' + esc(first) + '</text>');
    out.push('</svg>');
    return out.join('');
  }
  function legend(plan) {
    var seen = [];
    (plan.runs || []).forEach(function (r) { if (seen.indexOf(r.action) < 0) seen.push(r.action); });
    return seen.map(function (n) {
      var a = actionOf(n);
      return '<span class="key"><i style="background:' + a.colour + '"></i>' + esc(a.short) + '</span>';
    }).join('');
  }

  /* ── totals and small print ────────────────────────────────────────── */
  function totals(plan) {
    var s = plan.summary || {};
    // A total that did not come is a dash: "nothing" is a true nought (F-055).
    var said = function (v) { return num(v) == null ? '\u2014' : about(v); };
    return [
      ['The house uses', said(s.houseKwh)],
      ['Sun forecast', said(s.pvKwh)],
      ['Bought from the grid', said(s.importKwh)],
      ['Sold to the grid', said(s.exportKwh)]
    ];
  }
  function smallPrint(plan, nowMs) {
    var out = [], s = plan.summary || {};
    /* SigenEnergyManager 5.154.2 on: until Octopus sends the next day's prices the
       plan goes on with today's, and says from when. */
    var assumed = ms(plan.pricesAssumedFrom);
    if (assumed !== null)
      out.push('No prices have come from Octopus beyond ' + when(assumed, nowMs)
               + " yet, so from then on it uses today's.");
    if (plan.stopped && s.to)
      out.push('It stops at ' + when(ms(s.to), nowMs) + ' because ' + plan.stopped + '.');
    var left = Array.isArray(plan.notInPlan) ? plan.notInPlan.filter(Boolean) : [];
    if (left.length) out.push('It leaves out ' + joinAnd(left) + '.');
    return out;
  }

  /* The manager's own sentence. Its "tomorrow" is counted from the day it was
     said, so read on another day it carries when that was (F-054). */
  function headline(plan, nowMs) {
    var said = String(plan.headline || '').trim(), made = ms(plan.madeAt);
    if (!said) return 'The plan ahead';
    if (made == null || dayDiff(made, nowMs) === 0) return said;
    return 'At ' + when(made, nowMs) + ': ' + said.charAt(0).toLowerCase() + said.slice(1);
  }

  /* ── the whole page body ───────────────────────────────────────────── */
  function render(plan, nowMs, opts) {
    var v = verdict(plan, nowMs);
    if (v.state === 'none') {
      return '<section class="card hero"><div class="hero-verdict">No plan right now</div>' +
             '<p class="hero-sub">' + esc(v.text) + '</p></section>';
    }
    var h = [];
    var failed = opts && opts.refreshFailed ? String(opts.refreshFailed) : '';
    h.push('<section class="card hero' + (v.state === 'old' ? ' old' : '') + '">');
    h.push('<div class="hero-verdict">' + esc(headline(plan, nowMs)) + '</div>');
    if (v.text) h.push('<p class="hero-note' + (v.state === 'old' ? ' warn' : '') + '">' + esc(v.text) + '</p>');
    if (failed) h.push('<p class="hero-note warn">This plan could not be refreshed: ' + esc(failed) + '</p>');
    h.push('<div class="hero-chips">' + chips(plan, nowMs).map(function (c) {
      return '<span class="chip' + (c.cls ? ' ' + c.cls : '') + '">' + esc(c.text) + '</span>';
    }).join('') + '</div></section>');
    h.push('<section class="card"><h2>Battery level <span class="h2sub">plan made ' +
           esc(when(ms(plan.madeAt), nowMs)) + '</span></h2>' + chart(plan, nowMs, opts) +
           '<div class="legend">' + legend(plan) + '</div></section>');
    h.push('<section class="card"><h2>Step by step</h2><ol class="steps">');
    runRows(plan, nowMs).forEach(function (r, i) {
      h.push('<li class="step" style="--step:' + r.colour + '">' +
             '<div class="step-top"><span class="step-when">' + esc(cap(r.range)) + '</span>' +
             '<span class="step-soc">' + esc(r.soc) + '</span></div>' +
             '<div class="step-what">' + esc(r.what) + (r.figure ? ', ' + esc(r.figure) : '') + '</div>' +
             (r.reason ? '<details class="fold" id="why-' + esc(r.key || i) + '"><summary>Why<span class="go"></span></summary><p>' + esc(root.EnergyWords ? root.EnergyWords.reason(r.reason) : r.reason) + '</p></details>' : '') +
             '</li>');
    });
    h.push('</ol></section>');
    h.push('<section class="card"><h2>Over the whole plan</h2>' + totals(plan).map(function (kv) {
      return '<div class="kv"><span>' + esc(kv[0]) + '</span><b>' + esc(kv[1]) + '</b></div>';
    }).join('') + '</section>');
    var notes = smallPrint(plan, nowMs);
    if (notes.length) h.push('<p class="note">' + notes.map(esc).join(' ') + '</p>');
    return h.join('');
  }

  /* An error from the proxy, in words (pure). */
  function failure(err) {
    var status = err && err.status, body = (err && err.body) || {};
    if (body.reason === 'sem_absent')
      return 'SigenEnergyManager is not installed, so there is no battery plan to show.';
    // An older manager answers 404, which reaches the page as the proxy's 502
    // with the upstream error in `detail`.
    if (status === 400 || status === 404 || /unknown path/i.test(String(body.error || '')) ||
        (status === 502 && /\b404\b/.test(String(body.detail || ''))))
      return 'The battery plan needs SigenEnergyManager 5.152.0 or later.';
    if (status === 502)
      return 'SigenEnergyManager is not answering. Trying again shortly.';
    if (status === 503)
      return 'Still asking SigenEnergyManager for its plan.';
    return (root.EnergyWords ? root.EnergyWords.whySentence(err) : 'The house is not answering.') + ' Trying again shortly.';
  }

  /* Who has the inverter instead of the plan: a weather warning, a flood hold, a pause or a grid that is down, or ''. Nobody knows until
     when, so the plan's sale is not to be promised. Under a warning the cheap charge still goes ahead, and nothing else of the plan is sure.
     What ends by the clock (a cut's hold, a free hour, an event) is in the plan already. */
  function aside(plan) {
    var who = String((plan || {}).standingAside || '');
    return /warning|flood|paused|grid is down/.test(who) ? who : '';
  }

  root.PlanView = {
    aside: aside,
    render: render, verdict: verdict, chips: chips, runRows: runRows, chart: chart,
    legend: legend, totals: totals, smallPrint: smallPrint, failure: failure, range: range,
    when: when, clock: clock, about: about, kwh: kwh, ACTIONS: ACTIONS
  };
})(typeof window !== 'undefined' ? window : globalThis);
