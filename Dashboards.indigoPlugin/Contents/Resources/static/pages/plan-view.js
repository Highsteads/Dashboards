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
 * Date:        24-12-2026
 * Version:     1.3 (tonight's charge as a sum that adds up, and a reason that starts
 *              with its step's own figure; a level is rounded as Home rounds it)
 *              1.2 (drawn at its real width, so its words are 12 px on every screen;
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
    charge: { short: 'Buying cheap',              long: 'charging from the grid at the cheap rate',                          colour: 'var(--e-buy)' },
    hold:   { short: 'Holding',                   long: 'holding the battery while the grid runs the house at the cheap rate', colour: 'var(--text-2)' },
    sell:   { short: 'Selling',                   long: 'selling to the grid at the peak price',                             colour: 'var(--e-sell)' },
    house:  { short: 'Battery through the peak',  long: 'running the house from the battery through the peak',               colour: 'var(--e-home)' },
    self:   { short: 'Running on its own',        long: 'running the house on its own',                                     colour: 'var(--e-battery)' }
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
  /* A half goes up, as on Home and on Energy: the same level is the same figure
     on every page. SigenEnergyManager's own sentence takes a half to the even
     number, so there 90.5% can read 90%. */
  function pct(v) { v = num(v); return v == null ? '—' : Math.round(v) + '%'; }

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

  /* "now" only while the plan is fresh. One left on screen says the time it
     was made instead (F-054). */
  function nowWords(plan, nowMs) {
    var made = ms(plan.madeAt);
    return made == null || nowMs - made <= FRESH_MS ? 'now' : 'at ' + when(made, nowMs);
  }

  /* ── figures that add up as they are shown ─────────────────────────── */
  /* `values` rounded to `dp` places so that they make the rounded `total`:
     each is cut down, and what is then short goes to those that lost most.
     8.4, 3.4 and 1.4 of 13.2 are 8, 4 and 1, never three figures that make 12.
     `wholes`: what each part came out of. None is lifted above its own, as that
     is shown, and where none has room they make a tenth less. */
  function addUp(values, total, dp, wholes) {
    var k = Math.pow(10, dp || 0), goal = Math.round(total * k);
    var cut = values.map(function (v) { return Math.floor(v * k + 1e-6); });
    var short = goal - cut.reduce(function (a, b) { return a + b; }, 0);
    var order = values.map(function (v, i) { return i; }).sort(function (a, b) {
      return (values[b] * k - cut[b]) - (values[a] * k - cut[a]) || values[b] - values[a];
    });
    if (short < 0) order.sort(function (a, b) { return values[b] - values[a]; });
    // A part that is nothing stays nothing, unless there is no other.
    var some = order.filter(function (i) { return values[i] > 0; });
    if (some.length) order = some;
    var room = function (i) { var w = num((wholes || [])[i]); return w == null || cut[i] < Math.round(w * k); };
    for (var n = 0; order.length && short !== 0 && n < 10000; n++) {
      if (short > 0 && !(order = order.filter(room)).length) break;
      var i = order[short < 0 ? 0 : n % order.length];
      cut[i] += short < 0 ? -1 : 1;
      short += short < 0 ? 1 : -1;
    }
    return cut.map(function (v) { return v / k; });
  }

  /* ── what a step is for, with the step's own figure (F-052) ─────────── */
  /* SigenEnergyManager writes a reason for its own log. The amount in a
     charge's reason is what goes into the battery, and the step's is what the
     meter will read, so "buying about 28 kWh" stood under "buying about
     32 kWh" and the sale's "about 13 kWh" under "about 12". The reasons it is
     known to write are said here with the step's figure first and the parts
     adding up to it. Any other follows the step's figure in the manager's own
     words, so nothing it says is lost. */
  var N = '([\\d.]+)';
  var CHARGE = new RegExp('^(?:charge: )?cheap window - buying about ' + N + ' kWh at ' + N + 'p to ' + N +
    '%, of which ' + N + ' kWh is what the house and its commitments need');
  var SALE = new RegExp('^(?:export: )?peak window - about ' + N + ' kWh is spare above what the house needs before (\\S+), selling at ' +
    N + 'p for a ' + N + 'p margin after losses and wear, holding ' + N + '% back');
  var NO_SALE = /^(?:supply house: |solar: )?peak window, but (.+), (so the battery runs the house|and the roof is still generating.*)$/;
  var HOLD = /^(?:hold: )?the cheap window is open and the battery already holds everything/;
  var OUTSIDE = /^\W*(?:[a-z ]+: )?outside the flux windows/i;
  function grab(text, before, after) {
    var m = new RegExp(before + N + after).exec(text);
    return m ? Number(m[1]) : 0;
  }
  function said(text) { return root.EnergyWords ? root.EnergyWords.reason(text) : String(text || ''); }
  function spoken(text) { return root.EnergyWords ? root.EnergyWords.times(text) : String(text || ''); }
  function one(v) { return (Math.round(v * 10 + 1e-6) / 10).toFixed(1); }
  function pence(p) { return String(Math.round(Number(p) * 10) / 10) + 'p'; }

  /* A charge as a sum, to 0.1 kWh: `parts` are what the manager says it is
     for and make `into`, which goes into the battery; `into` and `house`, what
     the house uses meanwhile, make `bought`, which is what the meter reads.
     `house` is below nought when the sun gives more than that. No parts where
     the manager gave none, or where its own sum is not this step's. Null when
     the step has no figure. */
  function chargeSum(run) {
    var bought = num(run && run.importKwh);
    if (bought == null) return null;
    var text = String(run.reason || ''), m = CHARGE.exec(text), used = num(run.houseKwh);
    var into = used == null ? null : bought + (num(run.pvKwh) || 0) - used - (num(run.exportKwh) || 0);
    var own = m ? Number(m[1]) : null, ours = own != null && (into == null || Math.abs(own - into) <= 0.35);
    var out = { bought: Math.round(bought * 10) / 10, into: null, house: null, parts: [],
                price: m ? pence(m[2]) : '', to: m ? Number(m[3]) : null, margin: grab(text, 'peak window at a ', 'p margin'),
                sun: grab(text, 'because only about ', ' kWh of sun'), minimum: grab(text, 'battery up to the ', '% minimum'),
                own: own, matched: ours };
    if (ours) into = own;
    if (into == null) return out;
    into = Math.max(0, Math.round(into * 10) / 10);
    out.into = into;
    out.house = Math.round((out.bought - into) * 10) / 10;
    if (!ours) return out;
    var parts = [
      { key: 'house', label: 'For the house and what is promised', kwh: Number(m[4]) },
      { key: 'sell', label: 'To sell at the peak', kwh: grab(text, ', and ', ' kWh is for the peak window') },
      { key: 'kept', label: 'Kept back, in case more is used', kwh: grab(text, ', and ', ' kWh is kept back as a margin') },
      { key: 'fill', label: 'To fill the battery, as little sun is forecast', kwh: grab(text, ', and ', ' kWh fills the battery because') },
      { key: 'raise', label: 'To bring the battery up to its minimum', kwh: grab(text, ', and ', ' kWh of that is to bring the battery up') }
    ].filter(function (p) { return p.kwh > 0; });
    var rest = into - parts.reduce(function (a, p) { return a + p.kwh; }, 0);
    // The manager leaves out a part too small to trade. More than rounding
    // can account for is a line of its own.
    if (rest > 0.25) parts.push({ key: 'rest', label: 'The rest', kwh: rest });
    if (rest < -0.25) return out;                       // parts that make more than the whole are no sum
    var fair = addUp(parts.map(function (p) { return p.kwh; }), into, 1);
    parts.forEach(function (p, i) { p.kwh = fair[i]; });
    out.parts = parts.filter(function (p) { return p.kwh > 0; });
    return out;
  }
  /* What is still to be said of a charge once its sum is told. */
  function chargeNotes(text) {
    var out = [], min = grab(text, 'short of the ', '% minimum'), v;
    if ((v = grab(text, 'charge rate fall about ', ' kWh short'))) out.push('There is not time for all of it: the battery will be about ' + kwh(v) + ' short of its ' + min + '% minimum.');
    if ((v = grab(text, 'room for up to ', ' kWh of free'))) out.push('It leaves room for up to ' + kwh(v) + ' of free electricity later in the day.');
    if ((v = grab(text, 'About ', ' kWh of what is needed will not fit'))) out.push('About ' + kwh(v) + ' of what is needed will not fit in the battery, so the house will buy some at the day rate.');
    if ((v = grab(text, 'About ', ' kWh of it cannot be bought'))) out.push('About ' + kwh(v) + ' of it cannot be bought in the time that is left.');
    return out;
  }
  function chargeWhy(run) {
    var sum = chargeSum(run), text = String(run.reason || '');
    if (!sum) return said(text);
    var out = ['Buys ' + about(run.importKwh)], first = out[0];
    if (sum.into != null && sum.house > 0) out[0] = first + ': ' + one(sum.into) + ' goes into the battery and ' + one(sum.house) + ' runs the house meanwhile.';
    else if (sum.into != null && sum.house < 0) out[0] = first + ', and the sun adds ' + one(-sum.house) + ': ' + one(sum.into) + ' goes into the battery.';
    else out[0] = first + (sum.into != null ? ', all of it for the battery.' : '.');
    if (!sum.matched) return out.concat(text ? (CHARGE.test(text) ? 'SigenEnergyManager\u2019s own sum: ' : '') + said(text) : []).join(' ');
    var say = { house: 'is for the house and what is promised', kept: 'is kept back in case more is used',
                sell: 'is to sell at the peak',
                fill: 'fills the battery, as only about ' + kwh(sum.sun) + ' of sun is forecast',
                raise: 'brings the battery up to its ' + sum.minimum + '% minimum', rest: 'is the rest' };
    if (sum.parts.length > 1) out.push('Of the ' + one(sum.into) + ', ' + joinAnd(sum.parts.map(function (p) { return one(p.kwh) + ' ' + say[p.key]; })) + '.');
    else if (sum.parts.length && sum.parts[0].key !== 'rest') out.push('It ' + say[sum.parts[0].key] + '.');      // the rest of what, nobody could tell
    if (sum.margin) out.push('What is sold gains ' + pence(sum.margin) + ' a kWh after losses and wear.');
    return out.concat(chargeNotes(text)).join(' ');
  }
  function saleWhy(run) {
    var text = String(run.reason || ''), m = SALE.exec(text), event = num(run.eventExportKwh) || 0;
    var sold = num(run.exportKwh) == null ? null : num(run.exportKwh) - event;
    if (!m) return (sold == null || sold < NOTHING_KWH ? '' : 'Sells ' + about(sold) + '. ') + said(text);
    var spare = Number(m[1]), before = spoken(m[2]), left = num(run.socEndPct), v, at;
    var out = [], tail = ' above what the house needs before ' + before;
    if (sold == null || sold < NOTHING_KWH) out.push('About ' + kwh(spare) + ' is spare' + tail + '.');
    else if (spare - sold >= 0.25) out.push('Sells about ' + one(sold) + ' of the ' + one(spare) + ' kWh that is spare' + tail + '.');
    else if (sold - spare >= 0.25) out.push('Sells ' + about(sold) + '. About ' + one(spare) + ' of it is spare' + tail + '.');
    else out.push('Sells ' + about(sold) + ', all that is spare' + tail + '.');
    out.push('At ' + pence(m[3]) + ' that gains ' + pence(m[4]) + ' a kWh after losses and wear.');
    /* The manager says what it holds back as the sale begins. That falls as the
       evening goes on, so "holding 51% back" stood over a step that ends at 43%. */
    out.push(left == null ? 'It begins by keeping ' + Math.round(Number(m[5])) + '% in the battery, and less as the evening goes on.'
                          : 'It leaves about ' + pct(left) + ' in the battery.');
    if ((v = grab(text, ', and ', ' kWh more for the Saving Session')) && (at = /Saving Session at (\d\d:\d\d)/.exec(text)))
      out.push('Another ' + kwh(v) + ' waits for the Saving Session at ' + spoken(at[1]) + '.');
    if ((v = grab(text, 'including ', ' kWh already promised'))) out.push(kwh(v) + ' of what it holds is promised to a grid event, which is paid for apart.');
    return out.join(' ');
  }
  /* What a step takes from the grid in the free hours that are booked, as
     [{startMs, endMs}]: the grid power in a step that is not a charge had
     nothing to say why it was there. */
  function gift(run, plan, free) {
    var bought = num(run.importKwh) || 0, a = ms(run.start), b = ms(run.end), got = 0;
    if (bought < EXTRA_KWH || !(free || []).length) return '';
    ((plan && plan.slots) || []).forEach(function (s) {
      var x = ms(s.start), y = ms(s.end);
      if (x == null || y == null || x < a || x >= b) return;
      if (free.some(function (f) { return f.startMs < y && f.endMs > x; })) got += num(s.importKwh) || 0;
    });
    if (got < EXTRA_KWH) return '';
    return ' ' + (got >= bought * 0.95 ? 'All of the ' + kwh(bought) : 'About ' + kwh(got).replace(' kWh', '') + ' of the ' + kwh(bought)) +
           ' from the grid comes in the free hours that are booked.';
  }
  /* The reason under one step. */
  function why(run, plan, free) {
    var text = String((run && run.reason) || '').trim();
    if (!text) return '';
    if (run.action === 'charge') return chargeWhy(run);
    if (run.action === 'sell') return saleWhy(run);
    var used = num(run.houseKwh), uses = used == null || used < NOTHING_KWH ? '' : 'about ' + kwh(used), m;
    var given = gift(run, plan, free);
    if (HOLD.test(text))
      return ['The battery already holds all that the day ahead should need, so the grid runs the house' + (uses ? ', ' + uses : '') + '.'].concat(chargeNotes(text)).join(' ') + given;
    if ((m = NO_SALE.exec(text))) {
      var no = spoken(m[1])
        .replace(/^there is nothing spare above what the house and its commitments need/, 'nothing is spare above what the house needs');
      return (uses ? 'The house uses ' + uses + ' here. ' : '') + 'Nothing is sold, as ' + no + '.' +
             (/roof/.test(m[2]) ? ' The sun goes into the battery.' : '') + given;
    }
    if (OUTSIDE.test(text)) {
      var sun = num(run.pvKwh) >= NOTHING_KWH, bought = num(run.importKwh) || 0, floor = num(plan && plan.ownReservePct), end = num(run.socEndPct);
      var here = uses ? 'The house uses ' + uses + ' here' : '', runs = sun ? 'The battery and the sun run the house.' : 'The battery runs the house.';
      if (floor == null) floor = num(plan && plan.reservePct);
      if (given) return (here ? here + '.' : runs) + given;
      // An hour of a night's use is less than the bar for naming the grid, and is all bought when nothing is left.
      if (used > 0 && bought >= used * 0.8 && end != null && floor != null && end <= floor + 1.5 && num(run.socStartPct) != null && num(run.socStartPct) <= floor + 1.5)
        return (here ? here + '. ' : '') + 'The battery is down to the ' + pct(floor) + ' it keeps back, so the grid runs the house.';
      if (bought >= EXTRA_KWH && end != null && floor != null && end <= floor + 1.5)
        return (here ? here + '. ' : '') + 'Once the battery is down to its ' + pct(floor) + ', the grid runs the house.';
      if (bought >= EXTRA_KWH && used != null && bought < used) return here + ', and ' + about(bought) + ' of it comes from the grid.';
      if (bought >= EXTRA_KWH) return (here ? here + '. ' : '') + 'About ' + kwh(bought) + ' comes from the grid.';
      return here ? here + ', and ' + (sun ? 'the battery and the sun cover it.' : 'the battery covers it.') : runs;
    }
    return (uses ? 'The house uses ' + uses + ' here. ' : '') + said(text) + given;
  }

  /* ── tonight's charge, one answer for every page (F-032) ────────────── */
  /* The first charge from the grid that is not over yet, by the plan. The
     figure is what the meter will read; `rows` is how it is worked out, as a
     sum that adds up as shown.
       state 'ahead' | 'now'  a charge: say, short, kwh, start, end, rows
             'none'           the plan has none: say, short
             'unknown'        no plan to go by: say and short are empty */
  function charge(plan, nowMs) {
    var out = { state: 'unknown', say: '', short: '', kwh: null, start: null, end: null, toPct: null, rows: [], notes: [] };
    if (verdict(plan, nowMs).state !== 'ok') return out;
    var ahead = (plan.runs || []).filter(function (r) { return ms(r.end) > nowMs; });
    var run = ahead.filter(function (r) { return r.action === 'charge' && !(num(r.importKwh) < NOTHING_KWH); })[0];
    if (!run) {
      var to = ms((plan.summary || {}).to), held = ahead.some(function (r) { return r.action === 'hold'; });
      out.state = 'none';
      out.short = 'No charge planned';
      out.say = held ? 'No charge is planned: the battery already holds what the day ahead should need.'
        : plan.stopped && to != null ? 'No charge is planned before ' + when(to, nowMs) + ', where the plan stops.'
        : 'No charge from the grid is planned.';
      return out;
    }
    var a = ms(run.start), b = ms(run.end), sum = chargeSum(run), on = a <= nowMs, amount = about(run.importKwh);
    out.state = on ? 'now' : 'ahead';
    out.start = a; out.end = b; out.toPct = num(run.socEndPct); out.kwh = num(run.importKwh);
    out.price = sum ? sum.price : '';
    if (!sum) { out.short = on ? 'Charging until ' + when(b, nowMs) : 'Charges from ' + when(a, nowMs); out.say = out.short + '.'; return out; }
    var sale = sum.parts.filter(function (p) { return p.key === 'sell'; })[0], fill = sum.parts.some(function (p) { return p.key === 'fill'; });
    var reasons = sum.parts.some(function (p) { return p.key === 'house'; }) || sum.house > 0 ? ['the house'] : [];
    if (sale && sale.kwh >= EXTRA_KWH) reasons.push('a sale of ' + about(sale.kwh) + ' at the peak');
    if (fill) reasons.push('a day with little sun');
    out.short = on ? 'Buying ' + amount.replace(' kWh', ' more kWh') + ' by ' + when(b, nowMs) : 'Buys ' + amount + ' from ' + when(a, nowMs);
    out.say = (on ? out.short : 'Buys ' + amount + ' ' + 'from ' + range(a, b, nowMs)) + (reasons.length ? ', for ' + joinAnd(reasons) : '') + '.';
    if (sum.into != null) {
      if (sum.parts.length > 1) sum.parts.forEach(function (p) { out.rows.push({ key: p.key, label: p.label, kwh: p.kwh, text: one(p.kwh) + ' kWh', total: false }); });
      out.rows.push({ key: 'into', label: 'Into the battery', kwh: sum.into, text: one(sum.into) + ' kWh', total: true });
      if (sum.house) out.rows.push(sum.house > 0
        ? { key: 'meanwhile', label: 'Used by the house meanwhile', kwh: sum.house, text: one(sum.house) + ' kWh', total: false }
        : { key: 'meanwhile', label: 'Less what the sun gives meanwhile', kwh: sum.house, text: '\u2212' + one(-sum.house) + ' kWh', total: false });
      if (sum.house) out.rows.push({ key: 'bought', label: 'Bought from the grid', kwh: sum.bought, text: one(sum.bought) + ' kWh', total: true });
    }
    out.notes = chargeNotes(String(run.reason || ''));
    return out;
  }

  /* ── the steps ─────────────────────────────────────────────────────── */
  /* opts.free: the free hours that are booked, [{startMs, endMs}]. */
  function runRows(plan, nowMs, opts) {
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
      var soc = r.action === 'hold' || pct(r.socStartPct) === pct(r.socEndPct) ? 'stays at about ' + pct(r.socEndPct)
              : pct(r.socStartPct) + ' to ' + pct(r.socEndPct);
      return {
        action: String(r.action || ''), colour: a.colour,
        range: range(ms(r.start), ms(r.end), nowMs), key: String(ms(r.start) || ''),
        what: cap(a.long), soc: soc, figure: figure,
        reason: String(r.reason || ''), why: why(r, plan, opts && opts.free)
      };
    });
  }

  /* ── the picture ───────────────────────────────────────────────────── */
  /* Drawn at the size it is shown (opts.width, in pixels), so its letters
     stay the size the theme gives them on every screen. Without a width it is
     640 wide, or 360 on a narrow screen (opts.narrow). Under 520 there is a
     label every six hours, not three. */
  var PR = 10, PT = 12, PB = 26;
  /* Where a label goes: the first of the places offered that is inside the
     picture and clear of the line and of the labels already there; failing
     that, clear of the labels; failing that, inside. Letters are taken as 7
     wide, a shade over what they are. */
  function placeLabel(text, places, pts, taken, W, H, em, PL) {
    var w = text.length * 7 * em;
    var box = function (p) { var x0 = p[2] === 'start' ? p[0] : p[2] === 'end' ? p[0] - w : p[0] - w / 2; return [x0, p[1] - 11 * em, x0 + w, p[1] + 3 * em]; };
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
    // How much larger than usual the reader's letters are: the room for words is made of it, so none crosses another.
    var em = opts && opts.em > 1 ? opts.em : 1, PL = 42 + Math.round(30 * (em - 1));
    var W = given || (narrow ? 360 : 640), H = W < 520 ? 200 : given ? 240 : 220, EVERY = W < 520 * em ? 360 : 180;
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
      out.push('<text class="ylab" x="' + (PL - 6) + '" y="' + f(y(p) + 4 * em) + '">' + p + '%</text>');
    });
    // hours, every three (six when narrow), on the house's clock
    var edges = [t0].concat(slots.map(function (s) { return ms(s.end); }));
    for (var k = 1; k < edges.length; k++) {
      var m0 = houseMinutes(edges[k - 1]), m1 = houseMinutes(edges[k]);
      var mark = Math.floor(m1 / EVERY) * EVERY;           // the last boundary at or before this edge
      if (!(mark > m0 || (k === 1 && mark === m0))) continue;
      var at = edges[k] - (m1 - mark) * 60000, px = x(at);
      out.push('<text class="xlab" x="' + f(px) + '" y="' + (H - 8) + '" text-anchor="' + anchorAt(px, 22 * em) + '">' +
               esc(clock(((mark % 1440) + 1440) % 1440)) + '</text>');
    }
    var pts = levels.map(function (v, j) { return v == null ? null : [x(edges[j]), y(v)]; });
    var first = cap(now === 'now' ? now : clock(houseAt(ms(plan.madeAt)).min));   // the word in the top-left corner
    var taken = [[PL, PT, PL + Math.max(30, 2 + first.length * 7 * em), PT + 15 * em]];
    // Where the two labels go. The lowest point first: above it, beside it,
    // under the reserve line, or the nearest place that is clear; then the
    // reserve's own words, on the left where they can be.
    var lx = pts[lo][0], ly = pts[lo][1], ltext = 'Lowest ' + pct(levels[lo]);
    var ry = reserve == null ? null : y(reserve), rtext = 'Reserve ' + pct(reserve);
    var spots = [[0, -9], [10, 4], [-10, 4], [0, 5 + 13 * em]], rest = [];
    if (ry != null) {
      var drop = Math.max(5 + 13 * em, ry + 1 + 13 * em - ly);
      spots.push([0, drop], [4, drop], [-4, drop]);
      taken.push([PL, ry, W - PR, ry]);
    }
    for (var dy = -60; dy <= 72; dy += 6) for (var dx = 4; dx <= 64; dx += 12) rest.push([dx, dy], [-dx, dy]);
    rest.sort(function (a, b) { return Math.abs(a[0]) + Math.abs(a[1] - 4) - Math.abs(b[0]) - Math.abs(b[1] - 4); });
    var lp = placeLabel(ltext, spots.concat(rest).map(function (s) {
      return [lx + s[0], ly + s[1], s[0] > 0 ? 'start' : s[0] < 0 ? 'end' : 'middle'];
    }), pts, taken, W, H, em, PL);
    // the reserve
    if (ry != null) {
      taken.splice(1, 1);                                  // its own line is no obstacle to its words
      var rspots = [[PL + 4, ry + 1 + 13 * em, 'start'], [W - PR - 4, ry + 1 + 13 * em, 'end'], [W - PR - 4, ry - 5, 'end'], [PL + 4, ry - 5, 'start']];
      for (var q = 1; q < 8; q++) [1 + 13 * em, -5].forEach(function (d) { rspots.push([PL + (W - PL - PR) * q / 8, ry + d, 'middle']); });
      var rp = placeLabel(rtext, rspots, pts, taken, W, H, em, PL);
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
    out.push('<text class="nowlab" x="' + (PL + 2) + '" y="' + f(PT + 12 * em) + '">' + esc(first) + '</text>');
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

  function smallPrint(plan, nowMs) {
    var out = [], s = plan.summary || {};
    /* SigenEnergyManager 5.154.2 on: until Octopus sends the next day's prices the
       plan goes on with today's, and says from when. */
    var assumed = ms(plan.pricesAssumedFrom);
    if (assumed !== null)
      out.push('No prices have come from Octopus beyond ' + when(assumed, nowMs)
               + ' yet, so from then on it uses today\u2019s.');
    if (plan.stopped && s.to)
      out.push('It stops at ' + when(ms(s.to), nowMs) + ' because ' + plan.stopped + '.');
    var left = Array.isArray(plan.notInPlan) ? plan.notInPlan.filter(Boolean) : [];
    if (left.length) out.push('It leaves out ' + joinAnd(left) + '.');
    return out;
  }

  /* A manager that is not there, or is too old to send a plan: no use waiting.
     The plugin says `sem_older`; before that it passed on the manager's 404, as
     its own 502 with the upstream error in `detail`. */
  function never(err) {
    var status = err && err.status, body = (err && err.body) || {};
    return body.reason === 'sem_absent' || body.reason === 'sem_older' || status === 400 || status === 404 ||
           /unknown path/i.test(String(body.error || '')) || (status === 502 && /\b404\b/.test(String(body.detail || '')));
  }
  /* An error from the proxy, in words (pure). */
  function failure(err) {
    var status = err && err.status, body = (err && err.body) || {};
    if (body.reason === 'sem_absent')
      return 'SigenEnergyManager is not installed, so there is no battery plan to show.';
    if (never(err)) return 'The battery plan needs SigenEnergyManager 5.152.0 or later.';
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
  /* What of the plan waits, and why: every sentence, step, door and list goes by this.
       charge, sale  the reason, "a storm warning (yellow)", or ''. A warning holds the sale alone, and the cheap charge
                     goes ahead. A flood hold, a pause and a mains that is off hold both.
       cheap         the plan is in its cheap hours, which run although the sale waits
       say           "The plan waits: a storm warning (yellow)." In the cheap hours it is "The sale waits", if one is to come.
     `status`: the manager's own, null where it is not fresh. It knows of the mains at once, and the plan is made only every
     five minutes. In the cheap hours the manager names no warning, although the sale still waits for it. */
  function waits(plan, status, nowMs) {
    var out = { charge: '', sale: '', cheap: false, say: '' }, st = status || {}, word = aside(plan), level = String((st.storm || {}).level || '').toLowerCase();
    if (!plan || (plan.available === false && !word)) return out;
    var runs = plan.runs || [], on = runs.filter(function (r) { return ms(r.start) <= nowMs && ms(r.end) > nowMs; })[0];
    var off = (st.power_cut || {}).ongoing === true, back = !off && !!status && /grid is down/.test(word);
    out.charge = off || (!status && /grid is down/.test(word)) ? 'the mains is off' : back ? 'the mains has only just come back' : /warning/.test(word) ? '' : word;
    out.sale = out.charge || word || (level && level !== 'none' && level !== 'clear' ? 'a storm warning (' + level + ')' : '');
    out.cheap = !out.charge && !!on && (on.action === 'charge' || on.action === 'hold');
    if (!out.sale) return out;
    if (!out.cheap) out.say = 'The plan waits: ' + out.sale + '.';
    else if (runs.some(function (r) { return r.action === 'sell' && ms(r.end) > nowMs; })) out.say = 'The sale waits: ' + out.sale + '.';
    return out;
  }

  root.PlanView = {
    waits: waits,
    verdict: verdict, runRows: runRows, chart: chart,
    legend: legend, smallPrint: smallPrint, failure: failure, never: never, range: range,
    when: when, clock: clock, about: about, kwh: kwh, ACTIONS: ACTIONS,
    charge: charge, why: why, addUp: addUp
  };
})(typeof window !== 'undefined' ? window : globalThis);
