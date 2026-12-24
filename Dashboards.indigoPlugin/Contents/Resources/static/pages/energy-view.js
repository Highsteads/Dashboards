/* Filename:    energy-view.js
 * Description: The words and sums of the pages under Energy. Pure functions:
 *              what a page has read goes in, with the time, and plain data and
 *              plain words come out. No document, no fetch, no clock of its
 *              own, and never HTML: the page escapes what it draws.
 *
 *              A thing is worked out in one place. The sentence at the top is
 *              head(), for Energy and for Battery plan alike. Today's money,
 *              power now and what is coming up are Home's (home-view.js),
 *              tonight's charge and a step's reason Battery plan's
 *              (plan-view.js), and the sums energy-calc.js's.
 *
 *              Every function takes (src, nowMs). `src` is what the page has
 *              read, and any of it may be missing:
 *                status, statusAtMs   SigenEnergyManager's status, and when it was read (0 where it does not say)
 *                statusErr            why the last ask for it failed
 *                plan, planErr        its plan, and why the last ask for it failed
 *                device, readAtMs     the battery's device; when the device list was read
 *                devices              the whole device list
 *                slots, slotsErr      its half hours with every column, null until they have come, and why the last ask for them failed.
 *                                     own() has to know what filled the battery, so ask for 96 hours of them on every page
 *                slotHours            how many hours were asked for, so that a longer choice waits for its own
 *                stringHours          its history/strings-hourly, the sun by the hour and by each set of panels
 *                days, daysErr        its days on record (history/daily), and why the last ask for them failed
 *                first, partly        beside them in the plugin's reply: when the records began, and the days read in part
 *                sync                 the inverter's count against Octopus's (history/export-sync)
 *                patterns             how the house uses power through each kind of day (day-patterns)
 *                savings              the plugin's savingsReport, for the share of the last 30 days
 *                forecast             weather.json
 *                roomsJson, laundry   as Home has them
 *                available            false where there is no SigenEnergyManager
 *                guest                true on a guest's device, which has no key
 *              An old reading is told in the past tense, with its time. What
 *              this house does not have is null, and the page leaves it out.
 *              What it has and cannot be read says so.
 *
 *              Needs, loaded first: dashboards-action.js, dashboards-controls.js,
 *              dashboards-ui.js, energy-calc.js, energy-words.js, plan-view.js,
 *              home-view.js; and charger-card.js where a page has the charger
 *              on it. Run under Node by tests/test_energy_view.mjs.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var MIN = 60000, HOUR = 3600000, DAY = 86400000;
  var FLOWS_W = 50;          // less than this is said not to flow, as on Home's Power now
  var RESTS_W = 100;         // a battery that moves less than this is at rest
  var EDGE = 5 * MIN;        // a step may begin or end this much beside its time in the plan

  function H() { return root.HomeView; }
  function T() { return root.HomeView.tools; }
  function C() { return root.DashCalc; }
  function P() { return root.PlanView; }
  function W() { return root.EnergyWords; }
  function num(v) { return T().finite(v); }
  function cap(s) { return T().cap(s); }
  function and(list) { return T().joinAnd(list); }
  function clock(ms) { return T().clockAt(ms); }
  /* A figure as Home rounds it. */
  function pct(v) { return Math.round(v) + '%'; }
  function pence(p) { return String(Math.round(p * 10) / 10) + 'p'; }
  /* A time still to come: the clock alone while it can only be the next one,
     else with its day. At 11pm "until 2am" is plain. */
  function when(ms, nowMs) { return ms - nowMs < 12 * HOUR ? clock(ms) : P().when(ms, nowMs); }
  /* The end of a stretch whose start has just been told: its day only when it is another. */
  function until(end, start, nowMs) { return T().ymdAt(end) === T().ymdAt(start) ? clock(end) : when(end, nowMs); }
  function sentences(list) { return list.filter(Boolean).join(' '); }
  function opts(src) {
    return { statusAtMs: src.statusAtMs, readAtMs: src.readAtMs, device: src.device || null, available: src.available, guest: src.guest };
  }
  function live(src, nowMs) { return T().fresh(src.status, src.statusAtMs, nowMs); }
  /* A sum in kWh as a headline: one figure after the point under 10, none from there up. */
  function curly(t) { return String(t).replace(/'/g, '\u2019'); }              // as every other word on these pages has it
  /* The sentences of `text` that are not in `told`, which stands above it. */
  function unsaid(text, told) {
    return String(text || '').replace(/([.!?]) (?=[A-Z])/g, '$1\n').split('\n').filter(function (t) { return String(told || '').indexOf(t) < 0; }).join(' ');
  }
  function big(v) { return C().fcKwh(v) + ' kWh'; }
  function one(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function r2(v) { return Math.round(v * 100) / 100; }

  /* ── the half hours ──────────────────────────────────────────────── */
  /* [{a, b, s}]: each record s with the moments it began and ended, earliest
     first. Everything here goes by this list, so a chart, its sums and the
     words about its gaps cannot differ.

     SigenEnergyManager writes both times by the house's clock. On the spring
     night they stand an hour further apart than the time between them, and in
     autumn it writes the start as the end less the length: so the shorter of
     the two spans is the right one. In the hour that comes twice a record is
     from the first time round, unless another stands there already.

     A record can hold more than its half hour. After a stop of up to three
     hours all that was used since the last one is in it; and while the inverter
     is silent the counters stand still, those records are all noughts, and the
     first one after them holds the lot. Such a one is cut into half hours that
     share it out evenly, and `of` is the time that it covers. After a longer
     stop nothing was written: that is a gap. */
  var COUNTS = ['home_kwh', 'pv_kwh', 'import_kwh', 'export_kwh', 'charge_kwh', 'discharge_kwh'], LONG = 45 * MIN;
  var held = { slots: null, now: 0, list: [] };
  function timed(src, nowMs) {
    if (held.slots === src.slots && held.now === nowMs) return held.list;
    var ui = root.DashUI, placed = [], out = [], still = null, text = function (x) { return Date.parse(String(x).slice(0, 19) + 'Z'); };
    (src.slots || []).forEach(function (s) {
      var b = s ? ui.serverTime(s.t, nowMs) : NaN;
      if (!isFinite(b)) return;
      var spans = [text(s.t) - text(s.start), b - ui.serverTime(s.start, nowMs)].filter(function (x) { return x >= 0; });
      var long = spans.length ? Math.min.apply(null, spans) : 30 * MIN;
      if (Number(String(s.t).slice(11, 13)) < 4) {                            // no zone changes its clocks later in the day
        var day = ui.serverNow(b), like = function (t) { var d = ui.serverNow(t); return d.min === day.min && d.ymd === day.ymd; };
        var first = like(b - HOUR) ? b - HOUR : b, second = like(b + HOUR) ? b + HOUR : b;
        b = second > first && placed.some(function (x) { return x.a + EDGE < first && x.b - EDGE > first - long; }) ? second : first;
      }
      placed.push({ a: b - long, b: b, s: s });
    });
    placed.sort(function (x, y) { return x.b - y.b; }).forEach(function (x) {
      var s = x.s, joins = still && x.a - still.b < 2 * EDGE, a = joins ? still.a : x.a, v0 = num((joins ? still.s : s).soc_start), v1 = num(s.soc_end);
      if (COUNTS.slice(0, 4).every(function (k) { return k in s && !num(s[k]); })) { still = { a: a, b: x.b, s: joins ? still.s : s }; return; }    // a house always uses something
      still = null;
      if (x.b - a <= LONG) { out.push({ a: a, b: x.b, s: s }); return; }
      var n = Math.max(2, Math.round((x.b - a) / (30 * MIN))), of = { a: a, b: x.b };
      var time = function (i) { return a + (x.b - a) * i / n; }, soc = function (i) { return i === n ? v1 : v0 == null || v1 == null ? null : v0 + (v1 - v0) * i / n; };
      for (var i = 0; i < n; i++) {
        var part = { start: written(time(i)), t: written(time(i + 1)), soc_start: soc(i), soc_end: soc(i + 1) };
        COUNTS.forEach(function (k) { part[k] = num(s[k]) == null ? null : s[k] / n; });
        out.push({ a: time(i), b: time(i + 1), s: part, of: of });
      }
    });
    held = { slots: src.slots, now: nowMs, list: out };
    return out;
  }
  /* The same as a list of records, for energy-calc.js. */
  function records(src, nowMs) { return src.slots ? timed(src, nowMs).map(function (x) { return x.s; }) : src.slots; }
  /* A moment as SigenEnergyManager writes it. */
  function written(ms) {
    var day = root.DashUI.serverNow(ms), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return day.ymd + 'T' + p2(Math.floor(day.min / 60)) + ':' + p2(day.min % 60) + ':00';
  }

  /* ── the tariff ────────────────────────────────────────────────────── */
  var BAND = { 'Off-peak': 'cheap rate', 'Day': 'day rate', 'Peak': 'peak', 'Standard': 'standard rate' };
  function minutes(text) {
    var m = /^(\d{1,2}):(\d\d)/.exec(String(text || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  /* One side of the tariff as the house's day: [{a, b, p, name}], a and b in
     minutes after midnight. A band over midnight has its end before its start,
     and one price all day has them the same. */
  function bands(side) {
    var out = [];
    ((side && side.tiers) || []).forEach(function (t) {
      (t.windows || []).forEach(function (w) {
        var a = minutes(w.start), b = minutes(w.end), p = num(t.p);
        if (a != null && b != null && p != null) out.push({ a: a % 1440, b: b % 1440, p: p, name: BAND[t.label] || String(t.label || '').toLowerCase() });
      });
    });
    return out;
  }
  function bandAt(list, min) {
    return list.filter(function (w) { return w.a < w.b ? min >= w.a && min < w.b : min >= w.a || min < w.b; })[0] || null;
  }
  function ymdPlus(ymd, days) { return new Date(Date.parse(ymd + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10); }
  /* A minute of one of the house's days as a moment. 1440 is the next midnight, and so on either way. */
  function moment(ymd, min, nowMs) {
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; }, m = ((min % 1440) + 1440) % 1440;
    return root.DashUI.serverTime(ymdPlus(ymd, Math.floor(min / 1440)) + ' ' + p2(Math.floor(m / 60)) + ':' + p2(m % 60), nowMs);
  }
  /* The next time that the house's clock shows `min` minutes after midnight. */
  function nextAt(min, nowMs) {
    var ymd = T().ymdAt(nowMs);
    for (var i = 0; i < 2; i++) { var t = moment(ymd, min + i * 1440, nowMs); if (t > nowMs) return t; }
    return null;
  }
  /* The status's block of prices, or null. A day's bands hold for the day, however
     old the reading. One read just before midnight still does where it has bands. */
  function rates(src, nowMs) {
    var tar = (src.status && src.status.tariff) || null, fresh = !!live(src, nowMs);
    if (!tar || !(src.statusAtMs > 0)) return tar && fresh ? tar : null;
    return T().ymdAt(src.statusAtMs) === T().ymdAt(nowMs) || (fresh && bands(tar.import_side).length > 1) ? tar : null;
  }
  /* What a kWh costs now and next, and what one sold pays: "Octopus Flux. Day
     rate 25.6p until 4pm, then peak 35.8p. Selling pays 10.6p." The bands are
     read by the house's clock, so they turn at 4pm and not when the next status
     comes. SigenEnergyManager's one price is the day's on Tracker and Flexible,
     and the price in force on every other tariff.
       cheap  {atMs, endMs, now, p}: the cheapest band, on now or next */
  function tariff(src, nowMs) {
    var out = { name: '', text: '', parts: [], now: null, next: null, cheap: null, sell: '' };
    var st = src.status, tar = rates(src, nowMs), day = root.DashUI.serverNow(nowMs);
    if (!tar) return out;
    var fresh = !!live(src, nowMs), buy = bands(tar.import_side), sell = bands(tar.export_side);
    var known = function (n) { return n && !/^unknown$/i.test(n) ? String(n) : ''; };
    out.name = known(tar.name) || String((tar.import_side || {}).name || '').replace(/\s+import\b.*$/i, '');
    var here = bandAt(buy, day.min);
    if (here && buy.some(function (w) { return w.p !== here.p; })) {
      var then = buy.filter(function (w) { return w.a === here.b; })[0] || null, end = nextAt(here.b, nowMs);
      out.now = { name: here.name, p: here.p, endMs: end };
      if (then) out.next = { name: then.name, p: then.p, atMs: end };
      out.parts.push(cap(here.name) + ' ' + pence(here.p) + ' until ' + clock(end) + (then ? ', then ' + then.name + ' ' + pence(then.p) : ''));
      var least = buy.slice().sort(function (x, y) { return x.p - y.p; })[0], on = here.p === least.p;
      var low = on ? here : buy.filter(function (w) { return w.p === least.p; }).sort(function (x, y) { return nextAt(x.a, nowMs) - nextAt(y.a, nowMs); })[0];
      var from = on ? nowMs : nextAt(low.a, nowMs);
      out.cheap = { now: on, atMs: from, endMs: nextAt(low.b, from), p: low.p };
    } else {
      var p = here ? here.p : num(tar.today_p), after = num(tar.tomorrow_p), kind = String(tar.product_code || '') + ' ' + out.name;
      var daily = here || /tracker|silver|flexible|^var-|fix/i.test(kind);
      if (p != null && (daily || fresh)) {
        out.now = { name: '', p: p, endMs: null };
        out.parts.push(pence(p) + (here ? ' all day' : !daily ? ' now' : /tracker|silver/i.test(kind) ? ' today' + (after == null ? '' : ', ' + pence(after) + ' tomorrow') : ' a kWh'));
      }
    }
    var soldNow = bandAt(sell, day.min), pays = soldNow ? soldNow.p : fresh ? num((tar.export_side || {}).now_p) : null;
    if (pays == null && fresh) pays = num((st.solar || {}).export_rate_p);
    if (pays > 0) { out.sell = pence(pays); out.parts.push('Selling pays ' + out.sell); }
    out.text = out.parts.length ? (out.name ? [out.name] : []).concat(out.parts).map(function (s) { return s + '.'; }).join(' ') : '';
    return out;
  }

  /* ── what there is to go by ────────────────────────────────────────── */
  /* The readings, and whether they are live: the same four powers and the same
     level that Home shows, so that a sentence here agrees with a figure there.
     `why`, a sentence, is empty while they are live. Old by Home's own rule. */
  var FAR = 'Nothing has come from the house since.';
  function readings(src, nowMs) {
    var t = T(), st = live(src, nowMs), o = opts(src), dev = o.device, s = t.statesOf(dev);
    var last = st || src.status || {}, bat = last.battery || {}, first = function (a, b) { return a == null ? num(b) : a; };
    var p = H().power(src.status, dev, nowMs, { statusAtMs: o.statusAtMs, readAtMs: o.readAtMs });
    var down = !!(st && st.flags && st.flags.modbus_connected === false);
    var r = { st: st, live: false, at: null, why: '', pct: first(st ? num(bat.soc_pct) : null, (s || {}).batterySoc),
              bat: first(p.battery.w, bat.power_w), grid: first(p.grid.w, (last.grid || {}).power_w),
              home: first(p.house.w, (last.home || {}).load_w), sun: first(p.solar.w, (last.solar || {}).power_w),
              capacity: num(bat.capacity_kwh), reserve: src.plan ? num(src.plan.ownReservePct) : null };
    r.pct = first(r.pct, bat.soc_pct);
    r.any = !!(src.status || s);
    // The status says whether there is a battery, as Power flow has it: the device has its states in every house, at nought where there is none.
    r.battery = last.battery ? num(bat.soc_pct) != null || num(bat.power_w) != null || r.capacity > 0 : r.pct != null || r.bat != null || !!(s && 'batterySoc' in s);
    if (!r.battery) r.pct = r.bat = null;
    var said = t.notLive(dev, st, nowMs, o), changed = dev && dev.lastChanged ? root.DashUI.serverTime(dev.lastChanged, nowMs) : NaN;
    if (down) {
      r.why = 'The inverter is not answering.';
      r.at = isFinite(changed) ? changed : null;                               // the status says when it was put together, not when the inverter was last read
    } else if (said) {
      r.why = cap(said.replace(/^Not live: /, '').replace(/ Last change .*$/, ''));
      if (r.why === cap(t.silentPlugin()) + '.') r.why = causeSentence(src.statusErr, src, nowMs);
      r.at = isFinite(changed) ? changed : src.statusAtMs || null;
    } else if (!st && t.listOld(src.readAtMs, nowMs)) {
      r.why = FAR;
      r.at = src.readAtMs;
    } else if (r.any) {
      r.live = true;
      r.at = st ? src.statusAtMs : src.readAtMs;
    }
    // Most silences end by themselves: one is red once it has lasted a quarter of an hour, but for a device that cannot reach the house.
    r.tone = r.live ? '' : r.at > 0 && nowMs - r.at >= 15 * MIN && r.why !== FAR ? 'bad' : 'later';
    return r;
  }
  /* Why an ask failed, in the same words wherever a page says it, to follow a
     colon. It knows better than the silence what is wrong. But that "the house
     is not answering" is not so while the list of devices still comes: then it
     is the one that Home names. */
  function cause(err, src, nowMs) {
    var said = err ? W().why(err) : '';
    return !said || (said === 'the house is not answering' && src.readAtMs > 0 && !T().listOld(src.readAtMs, nowMs)) ? T().silentPlugin() : said;
  }
  function causeSentence(err, src, nowMs) { return cap(cause(err, src, nowMs)) + '.'; }
  /* The silence as an answer of its own: "The inverter has not answered since 9:12am." */
  function silentSince(r, nowMs) {
    if (!(r.at > 0)) return r.why;
    var since = ' since ' + H().sinceWords(r.at, nowMs) + '.';
    return r.why.replace(/ is not answering\.$/, ' has not answered' + since).replace(/ since\.$/, since);
  }
  /* Whether the mains is off, by a fresh reading. */
  function isOff(src, nowMs) { return ((live(src, nowMs) || {}).power_cut || {}).ongoing === true; }
  /* A house that has been read, and has no battery. */
  function bare(src, nowMs) { var r = readings(src, nowMs); return r.any && !r.battery; }
  /* What the meters say the battery does. It also runs what the sun does not
     when it sells, and only what is beyond that is a sale. */
  function moves(r) {
    if (r.bat == null) return '';
    if (r.bat > RESTS_W) return r.grid != null && r.grid > r.bat / 2 ? 'grid' : 'fills';
    if (r.bat >= -RESTS_W) return mostOf(r.home, -r.bat) ? 'falls' : 'rests';
    var need = Math.max(0, (r.home || 0) - (r.sun || 0));
    return r.grid != null && r.grid <= -C().NAMED_W && -r.bat - need >= C().NAMED_W ? 'sells' : 'falls';
  }
  function mostOf(house, gives) { return house > 0 && gives > house / 2; }     // a flat can use less at night than a battery at rest gives
  /* Who runs the house, by watts or by kWh alike: the sun first, then the
     battery, then the grid. Named is who gives most, however little, and who
     beside it gives a tenth of what it uses, and at least `least`. The sun beside the battery is named where it gives as much,
     because it is the battery that goes on when the sun is gone. */
  function carries(house, sun, battery, grid, least) {
    if (!(house > 0)) return [];
    var left = house, all = [['sun', sun], ['battery', battery], ['grid', grid]].map(function (x) {
      var part = Math.min(left, Math.max(0, x[1] || 0));
      left -= part;
      return { who: x[0], part: part };
    });
    var out = all.filter(function (x) { return x.part >= least && x.part >= house / 10; });
    if (out.length === 2 && out[1].who === 'battery' && out[0].part < out[1].part) out.shift();
    var most = all.slice().sort(function (x, y) { return y.part - x.part; })[0];
    return (out.length || !most.part ? out : [most]).map(function (x) { return x.who; });
  }
  function runBy(names, one, more) { return T().joinAnd(names.map(function (n) { return 'the ' + n; })) + (names.length > 1 ? more : one); }
  /* What goes on by the meters alone, in words that can be put in the past:
     {kind, names, say, it}. `it`: the battery is who it is about, so that what
     follows can say "it". */
  function goesOn(r) {
    var kind = moves(r), out = function (say, it, names) { return { kind: kind, say: say, it: !!it, names: names || [] }; };
    if (kind === 'fills') return out(r.home > FLOWS_W ? 'The sun is running the house and filling the battery' + (r.grid <= -C().NAMED_W ? ', and what is over is sold' : '') : 'The sun is filling the battery' + (r.grid <= -C().NAMED_W ? ', and what is over is sold' : ''));
    if (kind === 'grid') return out('The battery is charging from the grid', true);
    if (kind === 'sells') return out('The battery is ' + (mostOf(r.home, r.home - (r.sun || 0)) ? 'running the house and ' : '') + 'selling to the grid', true);
    var names = carries(r.home, r.sun, r.bat == null ? 0 : -r.bat, r.grid, C().NAMED_W), only = names.length === 1 ? names[0] : '';
    if (!names.length) {
      return kind === 'falls' && r.home == null ? out('The battery is running the house', true, ['battery']) : r.home != null ? out('The house is using ' + (r.home > 0 ? C().fmtKw(r.home) : 'no power'))
        : r.battery ? out('The battery is at rest', true) : out('There is no reading of what the house uses');
    }
    if (only === 'grid' && !r.battery) return out('The house is running on the grid', false, names);
    if (only === 'grid' && r.pct != null && r.reserve != null && r.pct <= r.reserve + 1) return out('The battery is down to its reserve, so the grid is running the house', true, names);
    return out(cap(runBy(names, ' is', ' are')) + ' running the house' + (only === 'sun' && r.grid <= -C().NAMED_W ? ' and what is over is sold' : ''), only === 'battery', names);
  }

  /* ── the plan as a person would tell it ────────────────────────────── */
  /* The plan's steps are SigenEnergyManager's own, and one of them, "running
     the house on its own", can take in a night, a morning's sun and a free hour.
     This is what the battery does in turn: [{kind, a, b, to, ...}], `to` being
     the level it ends at.
       'charge' 'sell' 'hold'   the plan's own steps
       'falls'                  the battery runs the house
       'fills'                  the sun fills it
       'grid'                   it fills from the grid outside the cheap hours
       'rests'                  it does neither */
  var STEP = { charge: 1, sell: 1, hold: 1 };
  function stretches(plan) {
    var out = [];
    ((plan && plan.slots) || []).forEach(function (s) {
      var a = Date.parse(s.start), b = Date.parse(s.end), bat = num(s.batteryKwh), kind = s.action;
      if (!(b > a)) return;
      if (!STEP[kind]) {
        var w = (bat || 0) / ((b - a) / HOUR) * 1000;
        kind = w < -RESTS_W || mostOf(num(s.houseKwh), -bat) ? 'falls' : w <= RESTS_W ? 'rests' : (num(s.importKwh) || 0) > bat / 2 ? 'grid' : 'fills';
      }
      out.push({ kind: kind, a: a, b: b, to: num(s.socEndPct), sun: num(s.pvKwh) || 0, house: num(s.houseKwh) || 0,
                 gave: Math.max(0, -bat || 0), bought: num(s.importKwh) || 0, sold: num(s.exportKwh) || 0 });
    });
    function join(x, y) {
      ['sun', 'house', 'gave', 'bought', 'sold'].forEach(function (k) { x[k] += y[k]; });
      x.b = y.b; x.to = y.to;
      return x;
    }
    function merge(list) {
      return list.reduce(function (done, s) {
        var last = done[done.length - 1];
        if (last && last.kind === s.kind && s.a - last.b < EDGE) join(last, s); else done.push(s);
        return done;
      }, []);
    }
    out = merge(out);
    // Half an hour of cloud between two sunny ones is no news.
    for (var i = 1; i < out.length - 1; i++) {
      var s = out[i];
      if (!STEP[s.kind] && s.b - s.a < HOUR && !STEP[out[i - 1].kind] && out[i - 1].kind === out[i + 1].kind) {
        join(join(out[i - 1], s), out[i + 1]);
        out.splice(i, 2);
        i--;
      }
    }
    return out;
  }
  function runsIt(s) { return carries(s.house, s.sun, s.gave, s.bought, 0); }
  /* Whether what goes on now goes on through all of a stretch, so that "until"
     is true of it. The sun may join; it may not go. */
  function lastsThrough(on, s) {
    if (STEP[s.kind] || !on.names.length) return s.kind === on.kind;
    if (s.kind !== 'falls' && s.kind !== 'rests') return false;
    var then = runsIt(s), other = function (n) { return n !== 'sun'; }, now = on.names.filter(other);
    return now.length < 2 && now[0] === then.filter(other)[0] && (on.names[0] !== 'sun' || then[0] === 'sun');
  }
  function planned(src, nowMs) {
    return src.plan && P().verdict(src.plan, nowMs).state === 'ok' ? stretches(src.plan) : [];
  }
  /* The next thing worth a "then": a stretch under an hour that is no step of
     the plan is passed over. */
  function nextFrom(list, end) {
    for (var i = 0; i < list.length; i++) {
      var s = list[i], left = s.b - Math.max(s.a, end);                      // it may have begun before: an event can outlast the sale that was planned
      if (left > EDGE && (STEP[s.kind] || left >= HOUR || i === list.length - 1)) return s;
    }
    return null;
  }
  /* The free hours that are booked: [{startMs, endMs, live}]. */
  function freeHours(src, nowMs) {
    var st = live(src, nowMs);
    return C().savingSessions((st && st.octopus_sessions) || null, nowMs).filter(function (r) { return r.isHappyHour; });
  }
  function inFree(free, s) { return free.some(function (f) { return f.startMs < s.b && f.endMs > s.a; }); }

  /* ── the sentence, for Energy and for Battery plan (one, never two) ── */
  /* What goes on is what the meters show, never what was planned; until when,
     and at which rate, is SigenEnergyManager's step and its plan, where they say the
     same. "until 4pm" is by the clock where a step of the plan, a session or a
     rate begins or ends, and "about 1pm" where the sun decides. */
  function nowDoing(r, src, list, free, nowMs) {
    var st = r.st || {}, vpp = st.vpp || {}, flux = st.flux && st.flux.owns === true ? String(st.flux.mode || '') : '';
    var action = String((st.decision || {}).action || ''), on = goesOn(r), does = on.kind, tar = tariff(src, nowMs);
    var here = list.filter(function (s) { return s.a <= nowMs && s.b > nowMs; })[0] || null;
    var forced = /import|export|saving_session/.test(action) && !/^stop_|^schedule_/.test(action);
    var out = function (kind, say, end, about, it, sun) { return { kind: kind, say: say, end: end > nowMs ? end : null, about: !!about, it: !!it, sun: !!sun }; };
    var session = C().savingSessions(st.octopus_sessions || null, nowMs).filter(function (x) { return x.live; })[0];
    var selling = does === 'sells' || (r.grid <= -C().NAMED_W && r.bat < -RESTS_W);
    if (vpp.active) {
      var ends = T().gridEvent(vpp, src.statusAtMs, nowMs).end;
      return selling ? out('event', 'The battery is selling to the grid for a grid event', ends, false, true)
        : out('event', 'A grid event is on' + (ends > nowMs ? ' until ' + when(ends, nowMs) : '') + ', and the battery is ' +
              (does === 'falls' ? 'running the house' : does === 'rests' ? 'at rest' : does ? 'charging' : 'not answering'), null);
    }
    if (session && session.isHappyHour && r.grid > FLOWS_W) {
      return r.bat > RESTS_W ? out('free', 'The battery is charging in a free hour', session.endMs, false, true)
                             : out('free', 'The house is running on free electricity', session.endMs);
    }
    if (session && session.isTurnDown && selling && (session.joined || action === 'saving_session')) return out('sell', 'The battery is selling for a Saving Session', session.endMs, false, true);
    if (r.battery && r.bat == null) return out('', r.pct == null ? 'There is no reading from the battery' : 'There is no reading of what the battery is doing', null);
    var step = { charge: 'charge', 'export': 'sell', hold: 'hold' }[flux] || (here && STEP[here.kind] && !forced ? here.kind : ''), cheap = !tar.cheap || tar.cheap.now;
    var byGrid = does === 'rests' && on.names.join() === 'grid', full = byGrid && step === 'charge' && r.pct >= 99.5;
    var say = step === 'sell' ? (does === 'sells' ? 'The battery is selling to the grid' : '') : !step || !cheap ? ''
      : step === 'charge' && does === 'grid' ? 'The battery is charging at the cheap rate'
      : byGrid ? (full ? 'The battery is full, and the' : 'The') + ' grid is running the house at the cheap rate' : '';
    if (say) {
      var its = list.filter(function (s) { return s.kind === step && s.a <= nowMs + EDGE && s.b > nowMs; })[0];
      return out(step, say, its ? its.b : step !== 'sell' && tar.cheap ? tar.cheap.endMs : null, false, !byGrid);
    }
    // The rest is nobody's step, and what the sun decides may begin up to an hour before its time in the plan.
    var after = list[list.indexOf(here) + 1], s = !here || STEP[here.kind] || forced ? null : lastsThrough(on, here) ? here
      : after && after.a - nowMs <= HOUR && lastsThrough(on, after) ? after : null, next = s ? list[list.indexOf(s) + 1] : null;
    return out(does, on.say, next ? s.b : null, !!next && !STEP[next.kind] && !(next.kind === 'grid' && inFree(free, next)), on.it, on.names.join() === 'sun');
  }
  function thenWords(s, free, it, sun) {
    var her = it ? 'it' : 'the battery';
    if (s.kind === 'charge') return her + ' charges at the cheap rate';
    if (s.kind === 'sell') return her + ' sells at the peak';
    if (s.kind === 'hold') return 'the grid runs the house at the cheap rate';
    if (s.kind === 'falls') return her + (it ? ' runs the house' : ' takes over');
    if (s.kind === 'fills') return sun ? 'it fills the battery too' : 'the sun fills ' + her;       // `sun`: the sentence is about the sun already
    if (s.kind === 'grid') return her + ' charges ' + (inFree(free, s) ? 'in a free hour' : 'from the grid');
    var names = runsIt(s);
    return runBy(names.length ? names : ['grid'], ' runs', ' run') + ' the house' + (names.join() === 'sun' && s.sold > 0.2 ? ' and what is over is sold' : '');
  }

  /* The line under it: how full, the lowest to come, the next cheap or peak
     time. At most three sentences, in the order they will happen. */
  function headLine(r, src, list, does, next, nowMs, wait) {
    var who = does.it ? 'It' : 'The battery', level = r.pct == null ? '' : r.pct >= 99.5 ? 'full' : 'at ' + pct(r.pct), out = [];
    if (r.pct == null) return sentences([r.bat == null ? '' : 'No reading of how full the battery is.', cheapLine(src, nowMs)]);
    var sum = (src.plan && src.plan.summary) || {}, lowAt = Date.parse(sum.lowestAt), low = num(sum.lowestPct), ending = num(sum.endPct);
    // lowestAt is where the level turns. A plan that still falls where it stops can end lower (docs/pages/plan.md), and then that is told instead.
    var falls = !wait.sale && (sum.lowestAt === null || (sum.fallingAtEnd === true && ending != null && ending < low && pct(ending) !== pct(low)));
    if (wait.sale) low = null;                                                  // of the whole plan, with the sale in it
    var end = does.end, at = end && list.filter(function (s) { return Math.abs(s.b - end) < EDGE; }).pop(), to = at ? at.to : null, told = false;
    if (to == null) out.push(who + ' is ' + level + '.');
    else {
      told = !falls && Math.abs(lowAt - end) < EDGE;
      out.push(who + ' is ' + level + (to >= 99.5 ? (r.pct >= 99.5 ? ' and stays so.' : ' and should be full by then.')
        : pct(to) === pct(r.pct) ? ' and should be about the same by then.' : ' and should be about ' + pct(to) + ' by then' + (told ? ', its lowest.' : '.')));
    }
    if (!list.length) return sentences(out.concat(planLess(src, nowMs), cheapLine(src, nowMs)));
    var noSale = Date.parse(src.plan.noSaleUntil), items = [], from = end || nowMs;
    if (wait.say) out.push(wait.say);
    if (noSale > nowMs) out.push('Nothing is sold until ' + when(noSale, nowMs) + ', after the power cut.');
    // A step the plan has just begun, and that the status does not know of yet, is still to come.
    var ahead = list.filter(function (s) { return s.b > nowMs && s.a >= from - EDGE && s.kind !== does.kind; });
    var charge = ahead.filter(function (s) { return s.kind === 'charge'; })[0], sale = ahead.filter(function (s) { return s.kind === 'sell'; })[0];
    var last = list[list.length - 1].b;
    if (falls) {
      var stops = ending == null ? low : ending;
      if (stops != null) items.push({ t: last, say: 'It should be about ' + pct(stops) + ' at ' + when(last, nowMs) + ', where the plan stops' });
    } else if (!told && low != null && lowAt > nowMs + EDGE && low < r.pct && pct(low) !== pct(r.pct)) {
      var fills = charge && Math.abs(charge.a - lowAt) < EDGE ? charge : null;
      items.push({ t: lowAt, say: 'Its lowest is about ' + pct(low) + ', at ' + when(lowAt, nowMs) + (!fills ? '' : ', when it charges at the cheap rate' + (fills.b >= last ? '' : ' until ' + until(fills.b, fills.a, nowMs))) });
      if (fills) charge = null;
    }
    var verbs = [];
    if (charge && charge.b >= last) verbs.push({ t: charge.a, b: charge.b, say: 'charges at the cheap rate from ' + when(charge.a, nowMs) });     // the plan stops inside it
    else if (charge) verbs.push({ t: charge.a, b: charge.b, say: 'charges ' + (charge === next ? '' : 'at the cheap rate ') + (charge.to == null ? 'until ' : charge.to >= 99.5 ? 'to be full by ' : 'to about ' + pct(charge.to) + ' by ') + when(charge.b, nowMs) });
    // In a grid event the plan's own sale may have begun, and the sentence is about the event.
    if (sale && sale !== next && sale.a <= nowMs) items.push({ t: sale.a, say: 'The plan sells' + (sale.b >= last ? ' now' : ' until ' + when(sale.b, nowMs)) });
    else if (sale && sale !== next) verbs.push({ t: sale.a, b: sale.b, say: 'sells at the peak from ' + (sale.b >= last ? when(sale.a, nowMs) : P().range(sale.a, sale.b, nowMs)) });
    verbs.sort(function (x, y) { return x.t - y.t; });
    if (verbs.length) items.push({ t: verbs[0].t, say: 'It ' + verbs.map(function (v) { return v.say; }).join(', and ') });
    items.sort(function (x, y) { return x.t - y.t; });
    return sentences(out.concat(items.map(function (i) { return i.say + '.'; })).slice(0, 3));
  }
  /* Where the strategy that makes the plan is off, or was never set up, there will
     never be one. That is how the house is, and no fault. */
  function unplanned(src) {
    return !!src.plan && src.plan.available === false && /switched off|commission/.test(String(src.plan.stopped || ''));
  }
  /* What of the plan waits, and why (PlanView.waits), by the status while it is fresh. */
  function waitsFor(src, nowMs) { return P().waits(src.plan, live(src, nowMs), nowMs); }
  /* Without a plan: that there is none, and the next cheap time by the tariff.
     A manager too old to make plans is not blamed for it. */
  function planLess(src, nowMs) {
    if (src.guest || unplanned(src)) return '';
    var old = !!src.plan && P().verdict(src.plan, nowMs).state === 'old', wait = waitsFor(src, nowMs).say;
    if (old || wait) return old ? 'The battery plan is out of date.' : wait;
    if (src.plan) return 'There is no battery plan at the moment.';
    return '';
  }
  function cheapLine(src, nowMs) {
    var c = tariff(src, nowMs).cheap;
    return !c ? '' : c.now ? 'The cheap rate lasts until ' + when(c.endMs, nowMs) + '.' : 'The cheap rate starts at ' + when(c.atMs, nowMs) + '.';
  }

  var KEEPS = 'This page keeps asking.';
  /* {state, over, say, line, stamp, tone}. state: 'live'; 'old', as it was when
     the readings stopped; 'out', the mains is off; 'waiting' for a first reading;
     'none', there is none and `line` says why. null where there is no
     SigenEnergyManager. `stamp` is "Live, 9:38am" or "Last reading at 9:12am".
     `near`: the plan takes the battery within three points of its reserve, so
     that the line may be amber. A `tone`, here and below, is '' for plain,
     'later' for what can wait (amber) and 'bad' for what needs a person (red). */
  function head(src, nowMs) {
    if (src.available === false) return null;
    var r = readings(src, nowMs), out = { state: 'live', over: src.guest ? '' : tariff(src, nowMs).text, say: '', line: '', stamp: '', tone: '' };
    if (!r.any || (r.bat == null && r.pct == null && r.home == null && !(r.st && r.why))) {
      out.state = src.statusErr || r.any ? 'none' : 'waiting';
      if (out.state === 'none') {
        out.say = 'Nothing to show yet.';
        out.line = sentences([src.statusErr ? causeSentence(src.statusErr, src, nowMs) : r.why || 'SigenEnergyManager has sent no readings yet.', KEEPS]);
        out.tone = 'later';
      }
      return out;
    }
    var cut = isOff(src, nowMs);
    if (!r.live) {                                                              // the same sentence, of the time it was true
      var at = r.at > 0 ? ' ' + H().atWords(r.at, nowMs) : '', was = goesOn(r);
      cut = ((src.status || {}).power_cut || {}).ongoing === true;
      out.state = 'old'; out.tone = cut ? 'bad' : r.tone;
      out.say = (cut ? 'The mains was off' : r.battery && r.bat == null || r.home == null ? 'The last reading came' : was.say.replace(/\bis\b/g, 'was').replace(/\bare\b/g, 'were')) + at + '.';
      out.line = sentences([r.pct == null ? '' : (was.it && !cut ? 'It' : 'The battery') + ' was ' + (r.pct >= 99.5 ? 'full' : 'at ' + pct(r.pct)) + '.', r.why, KEEPS]);
      out.stamp = at ? 'Last reading' + at : '';
      return out;
    }
    out.stamp = r.at > 0 ? 'Live, ' + clock(r.at) : '';
    if (cut) {
      var lasts = lasting(r);
      out.state = 'out'; out.tone = 'bad';
      if (!r.battery) { out.say = 'The mains is off.'; return out; }
      out.say = 'The mains is off. ' + (r.sun > RESTS_W ? 'The sun and the battery are' : 'The battery is') + ' running the house.';
      out.line = r.pct == null ? 'No reading of how full the battery is.' : (r.sun > RESTS_W ? 'The battery is ' : 'It is ') + (r.pct >= 99.5 ? 'full' : 'at ' + pct(r.pct)) +
        (lasts ? ', enough for ' + lasts.words + (r.sun > RESTS_W ? ' without the sun,' : '') + ' at what the house uses now.' : '.');
      return out;
    }
    if (!r.battery) {
      var runs = nowDoing(r, src, [], [], nowMs);
      out.say = runs.say + '.';
      out.line = cheapLine(src, nowMs);
      return out;
    }
    var wait = waitsFor(src, nowMs), list = wait.charge || (wait.sale && !wait.cheap) ? [] : planned(src, nowMs), free = freeHours(src, nowMs), now = nowDoing(r, src, list, free, nowMs);
    // The cheap hours go on under a warning. What comes after the sale goes by it, so nothing is told of the plan from there.
    if (wait.sale) list = list.slice(0, list.map(function (s) { return s.kind; }).concat('sell').indexOf('sell'));
    var next = now.end ? nextFrom(list, now.end) : null;
    if (next && next.kind === now.kind) next = null;
    out.say = now.say + (now.end ? ' until ' + (now.about ? 'about ' : '') + when(now.end, nowMs) : '') + (next ? ', then ' + thenWords(next, free, now.it, now.sun) : '') + '.';
    out.line = src.guest ? (r.pct == null ? '' : (now.it ? 'It' : 'The battery') + ' is ' + (r.pct >= 99.5 ? 'full' : 'at ' + pct(r.pct)) + '.')
                         : headLine(r, src, list, now, next, nowMs, wait);
    out.kind = now.kind;
    out.near = !src.guest && list.length > 0 && !wait.sale && nearReserve(src.plan, lowestTo(src.plan));
    return out;
  }
  /* The least that the plan leaves in the battery, a fall at its end counted too. */
  function lowestTo(plan) {
    var s = (plan && plan.summary) || {}, all = [num(s.minPct), num(s.lowestPct), num(s.endPct)].filter(function (v) { return v != null; });
    return all.length ? Math.min.apply(null, all) : null;
  }
  function reserveOf(plan) { return plan ? num(plan.ownReservePct) == null ? num(plan.reservePct) : num(plan.ownReservePct) : null; }
  function nearReserve(plan, v) { return v != null && reserveOf(plan) != null && v <= reserveOf(plan) + 3; }

  /* ── what needs a person, under the sentence ───────────────────────── */
  /* [{key, tone, say, href}], worst first. What is merely coming is a line of
     coming(). An inverter that is silent, a mains that is off and a status that
     is old are what head() itself says, so they are not here a second time. */
  function notices(src, nowMs) {
    var st = live(src, nowMs), out = [];
    if (!st || src.available === false || src.guest) return out;
    var vpp = st.vpp || {}, storm = st.storm || {}, oct = st.octopus_sessions || {};
    var add = function (key, tone, say, href) { out.push({ key: key, tone: tone, say: say + '.', href: href }); };
    if (vpp.active) {
      var end = T().gridEvent(vpp, src.statusAtMs, nowMs).end;
      add('grid', 'later', 'Grid event on now: Axle has the battery' + (end > nowMs ? ' until ' + clock(end) : vpp.event_str ? ', ' + W().times(vpp.event_str) : ''), 'sessions.html');
    }
    C().savingSessions(oct, nowMs).filter(function (s) { return s.canJoin; }).forEach(function (s) {
      var pays = s.pence > 0 ? ', ' + (s.pence >= 1 ? s.pence.toFixed(0) : s.pence.toFixed(1)) + 'p a kWh extra' : '';
      add('session', 'later', 'Saving Session ' + W().times(C().sessionRange(s.startMs, s.endMs, nowMs)) + ', not joined' + pays, 'sessions.html');
    });
    if (storm.level && storm.level !== 'none') add('storm', 'later', 'Storm watch, ' + storm.level + ': more is kept in the battery until morning', 'battery.html');
    var late = owedLate(oct);
    if (late) add('owed', 'later', 'Octopus still owes ' + C().penceWords(late) + ' for free hours', 'sessions.html');
    return out;
  }
  /* What Octopus owes for free hours and should have paid by now, in pence. */
  function owedLate(oct) {
    return ((oct || {}).free_hour_credits || []).reduce(function (a, c) { return a + ((c.state === 'late' || c.state === 'short') && num(c.owed_p) > 0 ? num(c.owed_p) : 0); }, 0);
  }

  /* ── how long it would last in a power cut ─────────────────────────── */
  /* {hours, words, say, low}, or null where it cannot be told. At what the
     house uses at this moment, down to the 5% the inverter keeps. */
  function backup(src, nowMs) {
    var r = readings(src, nowMs), b = r.live && r.battery && !isOff(src, nowMs) ? lasting(r) : null;     // in a cut head() says it
    return b && { hours: b.hours, words: b.words, low: b.hours < 2, say: 'In a power cut the battery would run the house for ' + b.words + ', at what it uses now.' };
  }
  function lasting(r) {
    var b = r.capacity > 0 ? C().backupRuntime(r.pct, r.home, r.capacity, C().BACKUP_RESERVE_PCT) : null;
    if (!b) return null;
    var h = b.hours, mins = Math.max(5, Math.round(h * 12) * 5);
    return { hours: h, words: h >= 240 ? 'more than 10 days' : h >= 72 ? 'about ' + Math.round(h / 24) + ' days'
      : h >= 1.75 ? 'about ' + Math.round(h) + ' hours' : h >= 0.95 ? 'about ' + (h < 1.25 ? 'an hour' : 'an hour and a half') : 'about ' + mins + ' minutes' };
  }

  /* ── power now ─────────────────────────────────────────────────────── */
  function hasSun(src) {
    var s = (src.status || {}).solar, d = T().statesOf(src.device);
    if (s && (num(s.total_kwp) > 0 || (s.strings || []).length || num(s.lifetime_kwh) > 0 || num(s.actual_today_kwh) > 0)) return true;
    return !s && !!d && 'pvPowerWatts' in d;
  }
  /* Home's four powers, with the word for each and what flows between them.
     No share is worked out: the figures are the plugin's own.
       marks  [{key, name, w, text, word}]  sun, grid, house, battery; what the house has not is left out
       flows  [{from, to, w}]               only what passes 50 W or more
       say    the four as one sentence, for a screen reader
       notes  the quiet lines under it */
  function power(src, nowMs) {
    var o = opts(src), p = H().power(src.status, o.device, nowMs, o);
    if (!p) return null;
    var r = readings(src, nowMs), was = !r.live, out = { live: r.live, marks: [], flows: [], say: '', notes: [] };
    var mark = function (key, name, x, plus, minus) {
      out.marks.push({ key: key, name: name, w: x.w, text: x.text, word: x.w == null ? 'No reading' : Math.abs(x.w) < FLOWS_W ? 'Idle' : x.w > 0 ? plus : minus });
    };
    if (hasSun(src)) mark('sun', 'Sun', p.solar, 'Giving', 'Giving');
    mark('grid', 'Grid', p.grid, 'Buying', 'Selling');
    if (isOff(src, nowMs)) out.marks[out.marks.length - 1].word = 'Off';
    mark('house', 'House', p.house, 'Using', 'Using');
    if (r.battery) mark('battery', 'Battery', p.battery, 'Charging', 'Giving');
    if (r.home != null) {
      var f = C().computeFlows({ pv_kwh: r.sun, import_kwh: r.grid, export_kwh: -r.grid, home_kwh: r.home }, r.bat, -r.bat);
      [['s2l', 'sun', 'house'], ['s2b', 'sun', 'battery'], ['s2g', 'sun', 'grid'], ['b2l', 'battery', 'house'], ['b2g', 'battery', 'grid'],
       ['g2l', 'grid', 'house'], ['g2b', 'grid', 'battery']].forEach(function (k) {
        if (f[k[0]] >= FLOWS_W) out.flows.push({ from: k[1], to: k[2], w: Math.round(f[k[0]]) });
      });
    }
    var tell = out.marks.map(function (m) {
      var idle = m.w != null && Math.abs(m.w) < FLOWS_W, is = was ? ' was ' : ' is ';
      if (m.w == null) return 'there is no reading ' + (m.key === 'sun' ? 'of the sun' : 'from the ' + m.name.toLowerCase());
      if (m.key === 'grid') return idle ? 'nothing' + is + 'bought or sold' : m.text + is + (m.w > 0 ? 'bought' : 'sold');
      if (m.key === 'house') return 'the house ' + (was ? 'used ' : 'uses ') + (idle ? 'next to nothing' : m.text);
      if (m.key === 'sun') return 'the sun ' + (was ? 'gave ' : 'gives ') + (idle ? 'nothing' : m.text);
      return 'the battery' + (idle ? is + 'at rest' : (m.w > 0 ? (was ? ' took in ' : ' takes in ') : (was ? ' gave ' : ' gives ')) + m.text);
    });
    if (r.any) out.say = (was && r.at ? cap(H().atWords(r.at, nowMs)) + ' ' : '') + and(tell) + '.';
    if (!was || !r.at) out.say = cap(out.say);
    var lasts = backup(src, nowMs);
    if (lasts) out.notes.push(lasts.say);
    if (p.note) out.notes.push(p.note.replace(T().silentPlugin(), cause(src.statusErr, src, nowMs)));
    else if (was && r.why) out.notes.push(r.why);
    return out;
  }

  /* ── coming up: Home's own list, its lines leading to the pages here ── */
  var LEADS = { plan: 'plan.html', heating: 'heating.html', sun: 'solar.html', event: 'sessions.html', laundry: '' };
  function coming(src, nowMs) {
    return H().coming(src, nowMs).map(function (x) {
      var c = {}, k;
      for (k in x) c[k] = x[k];
      c.href = src.guest ? '' : x.kind === 'sun' && !hasSun(src) ? '' : LEADS[x.kind] == null ? x.href : LEADS[x.kind];
      return c;
    });
  }

  /* ── today's money: Home's own figures and words, and what was traded ── */
  function cash(v) { return T().pounds(v); }
  /* As HomeView.money, and beside it
       bought, sold  {kwh, gbp}
       trade     "Bought 20.0 kWh for £3.00 and sold 5.0 kWh for £1.50."
       battery   what the battery holds more or less than at midnight, in one sentence
       small     what a kWh cost on average, and where the standing charge is
       partial   said when the count began after midnight */
  function money(src, nowMs) {
    var m = H().money(src.status, nowMs, opts(src)), st = live(src, nowMs), econ = st && st.economics && st.economics.today;
    if (!m || src.guest) return null;
    m.bought = m.sold = null; m.trade = m.battery = m.small = m.partial = '';
    // HomeView does not know why an ask failed. The head and the other cards do, and an answer that is still to come is no failure.
    if (!st) m.why = !src.status && !src.statusErr ? '' : readings(src, nowMs).why || causeSentence(src.statusErr, src, nowMs);
    // While the plugin says that the day has only begun, the manager's totals may still be yesterday's.
    if (!econ || (m.state === 'adding' && root.DashUI.serverNow(src.statusAtMs || nowMs).min < 5)) return m;
    var sum = st.today_summary || {}, a = { kwh: num(sum.import_kwh), gbp: num(econ.import_cost_gbp) }, b = { kwh: num(sum.export_kwh), gbp: num(econ.export_revenue_gbp) };
    m.bought = a; m.sold = b;
    var told = function (x) { return x.kwh == null || x.gbp == null ? null : x.kwh < 0.05 && Math.abs(x.gbp) < 0.005 ? '' : one(x.kwh) + ' kWh for ' + cash(x.gbp); };
    var got = told(a), gave = told(b);
    if (got != null && gave != null) m.trade = got && gave ? 'Bought ' + got + ' and sold ' + gave + '.' : got ? 'Bought ' + got + ', and sold nothing.'
      : gave ? 'Bought nothing, and sold ' + gave + '.' : 'Nothing has been bought or sold today.';
    var today = st.money_today || {}, kwh = num(today.heldKwh), standing = num(today.standing), rates = C().dayAverages(econ);
    m.battery = !readings(src, nowMs).battery ? '' : m.held && kwh != null && Math.abs(kwh) >= 0.05
      ? m.held.replace(/\.$/, '') + ': ' + one(Math.abs(kwh)) + ' kWh ' + (today.held > 0 ? 'more' : 'less') + ' than at midnight.' : m.held;
    m.small = sentences([rates ? rates + '.' : '', standing > 0 ? 'The standing charge, ' + cash(standing / 100) + ' a day, is in ' + (m.standardText ? 'both.' : 'the cost.') : '']);
    if (sum.partial) m.partial = 'The count began after midnight, so this is part of the day.';
    return m;
  }

  /* ── how much of the house's use was its own sun (F-029) ───────────── */
  /* The meaning is Money's: the sun that went straight to the house, and what
     came out of the battery that the sun had put there. The battery is a pool
     of sun and bought power, and what leaves it has the mix that it holds, as
     savings_model._day_from_slots counts it. (That also takes the inverter's own
     losses off both sides, which moves the share by up to two points.) In
     winter, when the grid fills the battery, buying more than the house uses is
     no longer "0.0%", and nor is every kWh from the battery called the house's own.

     What the battery held before the first half hour is not known, so it is
     counted twice, as all bought and as all sun, and the truth is between. Two
     or three days of half hours bring the two together.
       {house, low, high}  kWh the house used, and the least and most of it that was its own sun
       {mix: [least, most]}  how much of what the battery gave the house was sun, from 0 to 1 */
  function ownPool(slots, capacity, wanted) {
    var count = function (mix) {
      var sun = null, bought = 0, kept = mix, house = 0, own = 0, gave = 0, lit = 0;
      slots.forEach(function (s, i) {
        var read = function (k) { return Math.max(num(s[k]) || 0, 0); };
        var pv = read('pv_kwh'), use = read('home_kwh'), net = pv + read('import_kwh') - read('export_kwh') - use;
        var into = Math.max(net, 0), out = Math.max(-net, 0), direct = Math.min(pv, use);
        var fromSun = Math.min(into, pv - direct), toHouse = Math.min(out, use - direct);
        if (sun === null) {
          var held = capacity * (num(s.soc_start) || 0) / 100;
          sun = held * mix; bought = held * (1 - mix);
        }
        var part = sun + bought > 1e-9 ? sun / (sun + bought) : kept;
        if (wanted(s, i)) { house += use; own += direct + toHouse * part; gave += toHouse; lit += toHouse * part; }
        sun = Math.max(sun - out * part, 0) + fromSun;
        bought = Math.max(bought - out * (1 - part), 0) + into - fromSun;
        var total = sun + bought, end = num(s.soc_end);
        kept = part;
        if (total > 1e-9) {
          kept = sun / total;
          if (end != null) { sun = capacity * end / 100 * kept; bought = capacity * end / 100 * (1 - kept); }
        }
      });
      return { house: house, own: own, mix: gave > 0 ? lit / gave : kept };
    };
    var a = count(0), b = count(1);
    return { house: a.house, low: Math.min(a.own, b.own), high: Math.max(a.own, b.own), mix: [Math.min(a.mix, b.mix), Math.max(a.mix, b.mix)] };
  }
  /* The day's own counters, split half hour by half hour (DashCalc.computeDayFlows). */
  function dayFlows(src, nowMs, sum, capacity) {
    var s = T().statesOf(src.device) || {}, either = function (a, b) { return num(a) == null ? num(b) : num(a); };
    return C().computeDayFlows(sum, either(s.batteryDailyChargeKwh, sum.battery_charge_kwh), either(s.batteryDailyDischargeKwh, sum.battery_discharge_kwh),
                               records(src, nowMs), root.DashUI.serverNow(nowMs).ymd, capacity);
  }
  /* `hours`: the last so many; without it, today since midnight.
       {pct, low, high, say, tail}, or null: no panels, no half hours, or too few
     before them to say. `tail` goes into a sentence: "9% of it was its own sun". */
  function own(src, nowMs, hours) {
    var r = readings(src, nowMs), day = T().ymdAt(nowMs), list = timed(src, nowMs).filter(function (x) { return num(x.s.home_kwh) != null; });
    if (!hasSun(src) || !list.length || (r.battery && !(r.capacity > 0))) return null;
    var got = ownPool(list.map(function (x) { return x.s; }), r.capacity || 0, function (s, i) {
      return hours ? list[i].b > nowMs - hours * HOUR : String(s.start || s.t).slice(0, 10) === day;
    });
    var sum = hours ? null : (live(src, nowMs) || {}).today_summary, counted = sum ? num(sum.home_kwh) : null;
    if (!(got.house > 0.05) || got.house < counted * 0.8) return null;           // under four fifths of the day's use, as computeDayFlows has it
    if (counted > 0.05) {
      // Today is told beside what came straight from the sun and from the battery until this minute, and has to agree with it.
      var f = dayFlows(src, nowMs, sum, r.capacity), of = function (mix) { return f.s2l + f.b2l * mix; };
      got = { house: counted, low: of(got.mix[0]), high: of(got.mix[1]) };
    }
    var low = got.low / got.house * 100, high = Math.min(100, got.high / got.house * 100);
    if (high - low > 10) return null;
    var close = high - low <= 2 || Math.round(low) === Math.round(high), mid = (low + high) / 2;
    var much = close ? (mid < 0.05 ? 'None' : mid < 0.95 ? 'Less than 1%' : mid >= 99.5 ? 'All' : Math.round(mid) + '%') : 'Between ' + Math.round(low) + '% and ' + Math.round(high) + '%';
    var span = hours ? 'in the last ' + (hours >= 72 && hours % 24 === 0 ? hours / 24 + ' days' : hours + ' hours') : 'today';
    return { pct: close ? mid : null, low: low, high: high,
             say: much + ' of what the house used ' + span + ' came from its own panels, straight away or through the battery.'.replace(r.battery ? '' : ', straight away or through the battery', ''),
             tail: much.replace(/^[A-Z]/, function (c) { return c.toLowerCase(); }) + ' of it was its own sun' };
  }

  /* ── where the house's power came from ─────────────────────────────── */
  /* Today, by dayFlows().
       parts  [{key, name, kwh, text, share}]  make `used` as shown; share for the bar
       say    the same as a sentence
       also   what the battery took in, and what was sold
       own    own()'s sentence, or ''
       how    how the split was made, for the small print: no meter counts it
     state: 'ok', 'none', or 'waiting' until the half hours have come, because
     without them the split is another one. */
  function source(src, nowMs) {
    if (src.available === false || src.guest) return null;
    var st = live(src, nowMs), sum = (st && st.today_summary) || {}, r = readings(src, nowMs), used = num(sum.home_kwh);
    var out = { state: 'ok', used: used, usedText: '', parts: [], say: '', also: '', own: '', how: '', partial: '' };
    if (!src.status && !src.statusErr) { out.state = 'waiting'; return out; }
    if (used == null) { out.state = 'none'; out.say = st ? 'Today\u2019s figures are not ready yet.' : causeSentence(src.statusErr, src, nowMs); return out; }
    if (!src.slots && !src.slotsErr) { out.state = 'waiting'; return out; }
    var f = dayFlows(src, nowMs, sum, r.capacity);
    out.usedText = one(used) + ' kWh';
    if (sum.partial) out.partial = 'The count began after midnight, so this is part of the day.';
    if (used < 0.05) { out.state = 'none'; out.say = 'Too little used yet today to say.'; return out; }
    var list = [['battery', 'From the battery', f.b2l], ['grid', 'Straight from the grid', f.g2l], ['sun', 'Straight from the sun', f.s2l]]
      .filter(function (p) { return p[0] === 'battery' ? r.battery : p[0] === 'sun' ? hasSun(src) : true; });
    var lost = used - list.reduce(function (a, p) { return a + p[2]; }, 0);
    if (lost > Math.max(0.3, used * 0.05)) list.push(['unknown', 'Not accounted for', lost]);
    // No part is shown as more than the whole that it came from, as the cards beside this one show that.
    var wholes = { sun: num((st.solar || {}).actual_today_kwh) == null ? f.pv : st.solar.actual_today_kwh, battery: f.dis, grid: f.imp };
    var fair = P().addUp(list.map(function (p) { return p[2]; }), used, 1, list.map(function (p) { return wholes[p[0]]; }));
    out.parts = list.map(function (p, i) { return { key: p[0], name: p[1], kwh: fair[i], text: fair[i].toFixed(1) + ' kWh', share: fair[i] / used * 100 }; });
    var whole = Math.max(used, fair.reduce(function (a, v) { return a + v; }, 0));
    out.parts.forEach(function (p) { p.share = p.kwh / whole * 100; });
    var some = out.parts.filter(function (p) { return p.kwh > 0; });
    out.say = 'The house has used ' + out.usedText + ' today' + (some.length === 1 ? ', all of it ' + some[0].name.toLowerCase()
      : ': ' + and(some.map(function (p, i) { return p.text.replace(' kWh', '') + ' ' + p.name.toLowerCase(); }))) + '.';
    var took = [[f.g2b, 'from the grid'], [f.s2b, 'from the sun']].filter(function (x) { return x[0] >= 0.05; });
    var sold = [[f.b2g, 'from the battery', wholes.battery], [f.s2g, 'from the sun', wholes.sun]].filter(function (x) { return x[0] >= 0.05; });
    var bits = [];
    if (r.battery && took.length) bits.push('The battery took in ' + took.map(function (x, i) { return one(x[0]) + (i ? ' ' : ' kWh ') + x[1]; }).join(' and '));
    if (f.exp >= 0.05) bits.push(one(f.exp) + ' kWh was sold' + (sold.length === 1 ? ', ' + sold[0][1] : sold.length ? ', ' + P().addUp(sold.map(function (x) { return x[0]; }), f.exp, 1, sold.map(function (x) { return x[2]; }))
      .map(function (v, i) { return v.toFixed(1) + ' ' + sold[i][1]; }).join(' and ') : ''));
    out.also = bits.map(function (b) { return b + '.'; }).join(' ');
    var share = own(src, nowMs);
    out.own = share ? share.say : '';
    out.how = f.bySlot ? 'The split is worked out half hour by half hour and made to agree with the day\u2019s totals. No meter counts it.'
      : 'The split is a best fit from the day\u2019s totals, because the half hours do not cover the day. No meter counts it.';
    return out;
  }

  /* ── Battery plan ──────────────────────────────────────────────────── */
  /* The manager's names for what it is doing, in words. One that is not here is
     quoted, so that a new one shows up rather than vanishing. */
  var DOES = {
    self_consumption: 'Running the house on its own', start_import: 'Charging from the grid', stop_import: 'Finishing a grid charge',
    schedule_import: 'Waiting to charge from the grid', start_export: 'Selling to the grid overnight', stop_export: 'Finishing a sale',
    solar_overflow: 'Selling the spare solar', vpp_export: 'Selling for a grid event', saving_session: 'Selling for a Saving Session',
    happy_hour_import: 'Charging in a free hour', unknown: 'Not known'
  };
  function deciding(st) {
    var flux = root.DashUI.fluxDoing ? root.DashUI.fluxDoing(st) : null, action = String((st.decision || {}).action || '');
    return flux ? flux.label : !action ? '' : Object.prototype.hasOwnProperty.call(DOES, action) ? DOES[action] : '\u201c' + action + '\u201d';
  }
  /* Tonight's charge by its time: by the plan, else by the tariff, else not said. */
  function chargeName(src, nowMs) {
    var c = P().charge(src.plan, nowMs), cheap = tariff(src, nowMs).cheap, at = c.start || (cheap && !cheap.now ? cheap.atMs : null);
    return c.state === 'now' ? 'this charge' : 'the ' + (at ? clock(at) + ' ' : '') + 'charge';
  }
  /* The battery at sunrise (F-027). SigenEnergyManager takes it from the plan
     and says which it is. Where the plan stops short of sunrise the basis is
     "no-charge": tonight's charge is left out, so the figure answers only when
     the battery lasts even with nothing bought. A null basis: nothing to say.
     An older one sends no basis, and a figure that leaves out any charge to come.
     A house that is never sent a plan has "no-charge" all year, and is told the
     figure with that said: "may not last".
     "Does not last" is of the whole way there: the battery can be down to its
     reserve by midnight and well filled at sunrise, and then it runs low before
     the charge. Once that charge is on, it is no longer to be feared.
       {lasts: 'yes' | 'no' | 'unknown', value, when, say, short, tone, pct, atMs}, or null */
  function dawn(src, nowMs) {
    var st = live(src, nowMs), dec = st && st.decision;
    if (!dec || src.guest || dec.soc_at_dawn_basis === null || (dec.soc_at_dawn_basis === undefined && num(dec.soc_at_dawn_kwh) == null && dec.dawn_viable == null)) return null;
    var basis = dec.soc_at_dawn_basis, kwh = num(dec.soc_at_dawn_kwh), size = num((st.battery || {}).capacity_kwh), at = Date.parse(dec.dawn_at || '');
    var level = num(dec.soc_at_dawn_pct);
    if (level == null && kwh != null && size > 0) level = kwh / size * 100;
    var out = { lasts: dec.dawn_viable === true ? 'yes' : dec.dawn_viable === false && basis !== 'no-charge' ? 'no' : 'unknown',
                value: 'not known yet', when: '', say: '', short: '', tone: '', pct: null, atMs: isFinite(at) ? at : null };
    var filled = basis === 'plan' && dec.soc_at_dawn_after_charge === true, charge = chargeName(src, nowMs);
    var early = out.lasts === 'no' && filled && level != null && !nearReserve(src.plan, level);       // low on the way there, not at the end of it
    if (early && charge === 'this charge') { early = false; out.lasts = 'yes'; }
    if (isOff(src, nowMs)) {                                                    // the plan is made with the mains in it
      out.lasts = 'unknown';
      out.say = 'Whether the battery lasts until sunrise is not known while the mains is off, because the plan counts on it.';
      return out;
    }
    if (waitsFor(src, nowMs).charge && basis === 'plan') {
      out.lasts = 'unknown';
      out.say = 'Whether the battery lasts until sunrise is not known while the plan waits.';
      return out;
    }
    out.tone = out.lasts === 'no' ? 'later' : '';
    var amount = kwh == null ? '' : one(kwh) + ' kWh' + (level == null ? '' : ' (' + pct(level) + ')'), rises = isFinite(at) ? when(at, nowMs) : '', sunrise = rises && ' at ' + rises;
    var LEFT = 'not counting any charge still to come', noPlan = unplanned(src);
    if (out.lasts === 'unknown' && basis === 'no-charge' && noPlan && amount) {
      // The manager's own sum has no charge in it, so it never says "no" by that one, and nor does this. Many a house is down to its reserve by morning.
      out.short = 'May not last until sunrise';
      out.value = one(kwh) + ' kWh' + (level == null ? '' : ', ' + pct(level));
      out.pct = level;
      out.when = [rises && 'at ' + rises, LEFT].filter(Boolean).join(', ');
      out.say = 'The battery may not last until sunrise' + sunrise + ': it would be down to about ' + amount + ' by then, ' + LEFT + '.';
      return out;
    }
    if (out.lasts === 'unknown' && basis === 'no-charge') {
      if (amount) out.when = 'without tonight\u2019s charge it would be ' + amount;
      out.say = 'Whether the battery lasts until sunrise is not known yet' + (amount ? ': without tonight\u2019s charge it would be down to ' + amount + '.' : '.');
      return out;
    }
    out.short = out.lasts === 'yes' ? 'Lasts until sunrise' : early ? 'Runs low before ' + charge : out.lasts === 'no' ? 'Does not last until sunrise' : '';
    if (!amount) {
      out.say = out.lasts === 'yes' ? 'The battery lasts until sunrise' + sunrise + '.' : out.lasts === 'no' ? 'The battery does not last until sunrise' + sunrise + '.'
        : 'The battery at sunrise is not known yet.';
      return out;
    }
    if (out.lasts === 'yes' && level != null) out.short += ', with ' + pct(level) + ' left';
    if (basis === 'plan' && nearReserve(src.plan, level)) out.tone = 'later';
    var tail = basis === 'no-charge' && !noPlan ? 'even without tonight\u2019s charge' : basis !== 'plan' ? LEFT : filled ? 'after ' + charge : '';
    out.value = one(kwh) + ' kWh' + (level == null ? '' : ', ' + pct(level));
    out.pct = level;
    out.when = [rises && 'at ' + rises, tail].filter(Boolean).join(', ');
    out.say = early ? 'The battery runs low before ' + charge + '. At sunrise' + (rises && ', ' + rises + ',') + ' it should have about ' + amount + '.'
      : out.lasts === 'no' ? 'The battery does not last until sunrise' + sunrise + ': it should be down to about ' + amount + ' by then' + (tail ? ', ' + tail : '') + '.'
      : out.lasts === 'yes' ? 'The battery lasts until sunrise' + sunrise + ', with about ' + amount + ' left' + (tail ? ', ' + tail : '') + '.'
      : 'The battery should have about ' + amount + ' in it at sunrise' + (rises && ', ' + rises) + (tail ? ', ' + tail : '') + '.';
    return out;
  }
  /* Whether there is a plan to show, and what is to be said of it: that there is
     none and why, that it is old, or that the last ask for a new one failed.
       {state: 'ok' | 'old' | 'none' | 'waiting', note, tone} */
  function planState(src, nowMs) {
    if (src.available === false || src.guest) return null;
    if (bare(src, nowMs)) return { state: 'none', note: 'There is no battery here to plan for.', tone: '' };
    if (!src.plan) return src.planErr ? { state: 'none', note: P().failure(src.planErr).replace(W().whySentence(src.planErr), causeSentence(src.planErr, src, nowMs)), tone: 'later' } : { state: 'waiting', note: '', tone: '' };
    var v = P().verdict(src.plan, nowMs), failed = src.planErr ? 'It could not be asked for again: ' + cause(src.planErr, src, nowMs) + '.' : '';
    var off = v.state !== 'none' && isOff(src, nowMs) ? 'The mains is off, and this plan counts on it.' : '';
    var calm = unplanned(src);
    off = off || (v.state === 'none' ? '' : waitsFor(src, nowMs).say);
    return { state: v.state, note: curly(sentences([off, calm ? v.text.replace(' at the moment', '') : v.text, failed])), tone: (v.state === 'ok' || calm) && !failed && !off ? '' : 'later' };
  }
  /* What it does next, step by step: PlanView's own reasons and figures, with
     the step's price. The house through the peak and the house after it say
     the same thing, so they are one step.
     A step that waits says for what instead of why, and none is `now` that the
     house is not known to be in.
       [{key, action, when, say, level, why, now}] */
  function steps(src, nowMs) {
    var plan = src.plan, tar = rates(src, nowMs) || {};
    if (!plan || P().verdict(plan, nowMs).state === 'none') return [];
    var runs = [];
    (plan.runs || []).forEach(function (r) {
      var last = runs[runs.length - 1], own = function (x) { return x.action === 'self' || x.action === 'house'; };
      if (!last || !own(last) || !own(r)) { runs.push(r); return; }
      var longer = Date.parse(r.end) - Date.parse(r.start) > Date.parse(last.end) - Date.parse(last.start) ? r : last, both = {}, k;
      for (k in longer) both[k] = longer[k];
      ['pvKwh', 'houseKwh', 'importKwh', 'exportKwh', 'eventExportKwh'].forEach(function (f) {
        both[f] = num(last[f]) == null && num(r[f]) == null ? null : (num(last[f]) || 0) + (num(r[f]) || 0);
      });
      both.start = last.start; both.socStartPct = last.socStartPct; both.end = r.end; both.socEndPct = r.socEndPct;
      runs[runs.length - 1] = both;
    });
    var view = {}, k, wait = waitsFor(src, nowMs), asPlanned = readings(src, nowMs).live && !isOff(src, nowMs) && (!wait.sale || wait.cheap);
    for (k in plan) view[k] = plan[k];
    view.runs = runs;
    // The step that is on. One that begins within minutes is on only where none is.
    var on = P().verdict(plan, nowMs).state !== 'ok' ? null : [0, EDGE].reduce(function (found, early) {
      return found || runs.filter(function (r) { return Date.parse(r.start) <= nowMs + early && Date.parse(r.end) > nowMs; })[0] || null;
    }, null);
    return P().runRows(view, nowMs, { free: freeHours(src, nowMs) }).map(function (r, i) {
      var run = runs[i], a = Date.parse(run.start), side = run.action === 'charge' ? tar.import_side : run.action === 'sell' ? tar.export_side : null;
      var band = side ? bandAt(bands(side), root.DashUI.serverNow(a).min) : null, figure = r.figure;
      var say = run.action === 'charge' ? cap(figure.replace(/^buying/, 'buys')) || 'Charges at the cheap rate'
        : run.action === 'sell' ? cap(figure.replace(/^selling/, 'sells')) || 'Sells at the peak'
        : run.action === 'hold' ? 'The grid runs the house, and the battery keeps what it has'
        : run.action === 'self' || run.action === 'house' ? 'Runs the house' + (figure ? ', with ' + figure : '') : r.what + (figure ? ', ' + figure : '');
      var held = run.action === 'charge' ? wait.charge : run.action === 'sell' ? wait.sale : '', begun = i === runs.length - 1 && i > 0 && cutShort(plan, run, band);
      return { key: r.key, action: r.action, when: cap(r.range), say: say + (band && figure ? ' at ' + pence(band.p) : ''),
               level: levels(plan, run) || r.soc, why: curly(held ? 'This waits: ' + held + '.' : begun ? 'The plan stops there, so this is only the start of it.' : r.why), now: asPlanned && run === on };
    });
  }
  /* A charge or a sale that has only begun where the plan stops, a day from now:
     its size and its end are the plan's and not its own. */
  function cutShort(plan, run, band) {
    var end = Date.parse(run.end);
    return (run.action === 'charge' || run.action === 'sell') && end >= Date.parse((plan.summary || {}).to) - MIN && !(band && band.b === root.DashUI.serverNow(end).min);
  }
  /* A step's level where it goes down and up again, or up and down: "56%, down to
     48%, then 74%". '' where the ends tell it all. */
  function levels(plan, run) {
    var a = num(run.socStartPct), b = num(run.socEndPct), from = Date.parse(run.start), to = Date.parse(run.end);
    var all = (plan.slots || []).filter(function (s) { return Date.parse(s.start) >= from - EDGE && Date.parse(s.end) <= to + EDGE; }).map(function (s) { return num(s.socEndPct); })
      .filter(function (v) { return v != null; });
    if (a == null || b == null || !all.length) return '';
    var low = Math.min.apply(null, all), high = Math.max.apply(null, all);
    return high > Math.max(a, b) + 2 ? pct(a) + ', up to ' + pct(high) + ', then ' + pct(b) : low < Math.min(a, b) - 2 ? pct(a) + ', down to ' + pct(low) + ', then ' + pct(b) : '';
  }
  /* Tonight's charge, as PlanView works it out, with its price and what it costs:
       {state, say, short, kwh, rows: [{key, label, text, total}], notes, ...} */
  function charge(src, nowMs) {
    if (src.available === false || src.guest || bare(src, nowMs)) return null;
    var c = P().charge(src.plan, nowMs), wait = waitsFor(src, nowMs);
    if (wait.charge && c.state !== 'unknown') return { state: 'unknown', say: 'What will be bought tonight is not known: ' + wait.charge + '.', short: '', kwh: null, start: null, end: null, toPct: null, rows: [], notes: [cheapLine(src, nowMs)].filter(Boolean) };
    var run = c.start == null ? null : (src.plan.runs || []).filter(function (r) { return Date.parse(r.start) === c.start; })[0];
    var band = run && bandAt(bands((rates(src, nowMs) || {}).import_side), root.DashUI.serverNow(c.start).min), p = band ? band.p : parseFloat(c.price);
    if (c.state === 'unknown') {
      c.say = 'What will be bought tonight is not known: ' + (!src.plan ? (P().never(src.planErr) ? 'there is no plan to go by.' : 'the plan has not come yet.') : P().verdict(src.plan, nowMs).state === 'old' ? 'the plan is out of date.' : 'there is no plan to go by.');
      c.notes = [cheapLine(src, nowMs)].filter(Boolean);
    }
    if (c.state === 'ahead' && cutShort(src.plan, run, band)) {
      c.short = 'Charges next at ' + when(c.start, nowMs);
      c.say = 'The next charge begins at ' + when(c.start, nowMs) + '. How much it buys is not worked out yet.';
      c.kwh = c.end = c.toPct = null; c.rows = []; c.notes = [];
    }
    if (wait.sale && c.rows.some(function (x) { return x.key === 'sell'; })) c.notes.push('What is for the sale stays in the battery while the warning stands.');
    if (c.rows.length && p > 0 && c.kwh > 0) {
      c.rows.push({ key: 'price', label: 'Price', text: pence(p) + ' a kWh' + (Date.parse(src.plan.pricesAssumedFrom) <= c.start ? ', as today' : ''), total: false }, { key: 'cost', label: 'What it costs', text: 'about ' + cash(c.kwh * p / 100), total: true });
      c.cost = c.kwh * p / 100;
    }
    return c;
  }
  /* "In these 24 hours: 2 kWh of sun, 23 used in the house, 27 bought, 8 sold." */
  function planTotals(src, nowMs) {
    if (!src.plan || P().verdict(src.plan, nowMs).state === 'none') return '';
    var s = src.plan.summary || {}, hours = Math.round((Date.parse(s.to) - Date.parse(s.from)) / HOUR), first = true;
    var bit = function (v, tail) {
      if (num(v) == null) return '';
      var n = v < 0.05 ? 'no' : P().kwh(v).replace(' kWh', ''), unit = first && n !== 'no' ? ' kWh' : '';
      if (n !== 'no') first = false;
      return n === 'no' ? { sun: 'no sun', house: 'nothing used in the house', bought: 'nothing bought', sold: 'nothing sold' }[tail]
        : n + unit + { sun: ' of sun', house: ' used in the house', bought: ' bought', sold: ' sold' }[tail];
    };
    var list = [hasSun(src) ? bit(s.pvKwh, 'sun') : '', bit(s.houseKwh, 'house'), bit(s.importKwh, 'bought'), bit(s.exportKwh, 'sold')].filter(Boolean);
    return list.length ? (waitsFor(src, nowMs).sale ? 'By the plan, in ' : 'In ') + (hours > 0 ? 'these ' + hours + ' hours' : 'this plan') + ': ' + list.join(', ') + '.' : '';
  }
  /* What the plan does not know, a sentence each. The manager's name for its own daytime part tells nobody anything. */
  function leftOut(plan) {
    return ((plan && plan.notInPlan) || []).filter(Boolean).map(function (t) {
      return /^the daytime manager.s own moves/.test(t) ? 'Anything the manager decides by day, such as selling before a sunny afternoon.' : cap(curly(t)) + '.';
    });
  }
  /* SigenEnergyManager's own words, unedited, for the closed part.
       {doing, reason, headline, sentences: [], steps: [{when, reason}]}, or null */
  function why(src, nowMs) {
    var st = live(src, nowMs) || {}, plan = src.plan && P().verdict(src.plan, nowMs).state !== 'none' ? src.plan : {};
    var out = { doing: deciding(st), reason: curly((st.decision || {}).reason || ''), headline: curly(plan.headline || ''),
                sentences: (plan.sentences || []).map(curly),
                steps: (plan.runs || []).filter(function (r) { return r.reason; }).map(function (r) {
                  return { when: cap(P().range(Date.parse(r.start), Date.parse(r.end), nowMs)), reason: curly(r.reason) };
                }) };
    return src.guest || !(out.doing || out.reason || out.headline || out.steps.length) ? null : out;
  }
  /* The level so far and to come, for the picture on Now and for the larger one
     on Battery plan, in the shape that DashChart takes. `from`: where it begins,
     midnight today if it is left out.
       past, ahead  [{at, v}], v null where there is no record
       bands        [{from, to, kind: 'cheap' | 'peak', name, price, word}]
       low, high    the plan's lowest and highest {at, v, word, tone}; amber within three points of the reserve
       old          the plan is more than an hour old: ahead does not start from the level now
       reserve      {at: per cent, word}
       to           where it ends; say: one sentence for the picture
       gaps         said under it: how long nothing was recorded; '' when all of it was
     null: this house has no battery, or this is a guest's device. */
  function level(src, nowMs, from) {
    var ui = root.DashUI, r = readings(src, nowMs), midnight = ui.serverTime(T().ymdAt(nowMs) + ' 00:00', nowMs);
    var out = { from: from || midnight, to: nowMs, past: [], ahead: [], bands: [], low: null, high: null, reserve: null, old: false, say: '', gaps: '' }, last = null;
    from = out.from;
    if (src.available === false || src.guest || (r.any && !r.battery)) return null;
    timed(src, nowMs).forEach(function (x) {
      var a = x.a, b = x.b, v = num(x.s.soc_end), v0 = num(x.s.soc_start);
      if (!(b > from) || !(b <= nowMs + EDGE)) return;
      if (last && a - last > 10 * MIN) out.past.push({ at: last + 1, v: null }, { at: a, v: v0 });
      else if (!last && a >= from) out.past.push({ at: a, v: v0 });
      out.past.push({ at: b, v: v });
      last = b;
    });
    var state = src.plan ? P().verdict(src.plan, nowMs).state : 'none', plan = state === 'none' ? null : src.plan;
    out.old = state === 'old';
    if (r.live && r.pct != null) {
      if (last && nowMs - last > 40 * MIN) out.past.push({ at: last + 1, v: null });      // as holesIn has it
      if (!(last >= nowMs)) out.past.push({ at: nowMs, v: r.pct });
      if (plan && !out.old) out.ahead.push({ at: nowMs, v: r.pct });
    }
    if (plan) {
      (plan.slots || []).forEach(function (s) {
        var t = Date.parse(s.end), v = num(s.socEndPct);
        if (!(t > nowMs)) return;
        out.ahead.push({ at: t, v: v }); out.to = t;
        if (v == null) return;
        if (!out.low || v < out.low.v) out.low = { at: t, v: v };
        if (!out.high || v > out.high.v) out.high = { at: t, v: v };
      });
      [out.low, out.high].forEach(function (x) { if (x) { x.word = pct(x.v) + (x.at === out.to ? '' : ' at ' + when(x.at, nowMs)); x.tone = nearReserve(plan, x.v) ? 'later' : ''; } });
      if (reserveOf(plan) != null) out.reserve = { at: reserveOf(plan), word: 'Kept back ' + pct(reserveOf(plan)) };
    }
    var list = bands((rates(src, nowMs) || {}).import_side), prices = list.map(function (w) { return w.p; });
    if (list.length > 1) for (var n = -1; n * DAY < out.to - from + 2 * DAY; n++) list.forEach(function (w) {
      var kind = w.p === Math.min.apply(null, prices) ? 'cheap' : w.p === Math.max.apply(null, prices) ? 'peak' : '';
      var a = moment(T().ymdAt(from), w.a + n * 1440, nowMs), b = nextAt(w.b, a);
      if (kind && b > from && a < out.to) out.bands.push({ from: Math.max(a, from), to: Math.min(b, out.to), kind: kind, name: cap(kind), price: pence(w.p), word: cap(kind) + ' ' + pence(w.p) });
    });
    out.bands.sort(function (x, y) { return x.from - y.from; });
    var seen = out.past.filter(function (x) { return x.v != null; }).map(function (x) { return x.v; });
    var least = Math.min.apply(null, seen), most = Math.max.apply(null, seen);
    out.say = sentences([seen.length > 1 ? 'The battery has been ' + (pct(least) === pct(most) ? 'at about ' + pct(most) : 'between ' + pct(least) + ' and ' + pct(most)) + ' so far' + (from === midnight ? ' today.' : '.') : '',
      out.low && !out.old ? planSays(out, r, nowMs) : '']);
    out.gaps = W().gapWords(holesIn(timed(src, nowMs).filter(function (x) { return x.b > from; }), from, nowMs), T().ymdAt(nowMs), '. The line is broken there.');
    return out;
  }
  /* "The plan goes down to about 20%, at 2am tomorrow, and never above what it holds now." */
  function planSays(out, r, nowMs) {
    // At the drawing's own end the level is still on its way: that is no time of a highest or a lowest.
    var ended = function (x) { return x.at === out.to ? '' : ', at ' + when(x.at, nowMs); };
    var now = r.live ? r.pct : null, falls = now == null || out.low.v < now - 0.5, rises = now == null || out.high.v > now + 0.5;
    var down = 'down to about ' + pct(out.low.v) + ended(out.low), up = 'up to about ' + pct(out.high.v) + ended(out.high);
    return falls && rises ? 'The plan goes ' + down + ', and ' + up + '.' : falls ? 'The plan goes ' + down + ', and never above what it holds now.'
      : rises ? 'The plan goes ' + up + ', and never below what it holds now.' : 'The plan leaves it where it is.';
  }

  /* ── Battery health ────────────────────────────────────────────────── */
  function deg(v) { return root.DashUI.deg(v, 1) + '\u00b0'; }
  /* A row of facts: the name, the figure with its word, what it means, and a tone. */
  function row(key, name, text, note, tone) { return { key: key, name: name, text: text, note: note || '', tone: tone || '' }; }
  /* When the mains last came back or went, by the manager's record of cuts. */
  function mainsSince(cut) {
    var line = ((cut && cut.events) || []).slice(-1)[0], m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC .* grid (LOST|RESTORED)/.exec(String(line || ''));
    return m && (m[3] === 'LOST') === (cut.ongoing === true) ? Date.parse(m[1] + 'T' + m[2] + ':00Z') : null;
  }
  /* The lowest and the highest of the last day, with their times. */
  function dayRange(src, nowMs, r) {
    var low = null, high = null;
    timed(src, nowMs).forEach(function (x) {
      var t = x.b, v = num(x.s.soc_end);
      if (v == null || !(t > nowMs - DAY) || t > nowMs + EDGE) return;
      if (!low || v < low.pct) low = { pct: v, atMs: t };
      if (!high || v > high.pct) high = { pct: v, atMs: t };
    });
    if (low && r.live && r.pct != null) {
      if (r.pct < low.pct) low = { pct: r.pct, atMs: nowMs };
      if (r.pct > high.pct) high = { pct: r.pct, atMs: nowMs };
    }
    return low ? { low: low, high: high } : null;
  }
  /* The whole page: what needs a person is the answer, else "The battery is in
     good health and 85% full." A figure has a word that says whether it is
     good, or it stands in `technical`, with what it is and when it matters.
       {state, say, line, tone, old, day, health, inverter, mains, cuts, events, technical, backup}
     health, inverter, mains and technical are rows, cuts [{when, say, tone}].
     `old`: said when the readings are not live. */
  function battery(src, nowMs) {
    if (src.available === false || src.guest) return null;
    var h = head(src, nowMs), r = readings(src, nowMs), st = r.st || src.status || {}, b = st.battery || {}, s = T().statesOf(src.device) || {};
    var out = { state: h.state, say: '', line: '', tone: '', old: '', day: null, health: [], inverter: [], mains: [], cuts: [], events: '', technical: [], backup: '' };
    if (h.state === 'waiting' || h.state === 'none') { out.say = h.say; out.line = h.line; out.tone = h.tone; return out; }
    var pick = function (a, k) { return !r.battery ? null : num(a) == null ? num(s[k]) : num(a); };          // the device has a battery's states in every house, at nought where there is none
    var need = [], ask = function (tone, say) { need.push({ tone: tone, say: say }); };      // the first is the answer: a cut, a silence, then what is red before what is amber
    var cut = st.power_cut || {}, storm = st.storm || {}, vpp = st.vpp || {}, gq = st.grid_quality || {}, ih = st.inverter_health || {};
    var from = function (ms) { return ms ? ' since ' + H().sinceWords(ms, nowMs) : ''; }, at = r.at ? ' ' + H().atWords(r.at, nowMs) : '', since = from(r.at);
    if (cut.ongoing === true) ask('bad', h.say);
    if (!r.live) {
      ask(r.tone, silentSince(r, nowMs));
      var read = r.st || !(src.statusAtMs > 0) ? r.at : src.statusAtMs;        // most of what is below is the status's
      if (read) out.old = 'The readings below are from ' + H().sinceWords(read, nowMs) + '.';
    }
    // the inverter
    out.inverter.push(row('link', 'Answering', r.live ? 'Yes' + (r.at ? ', ' + clock(r.at) : '') : /^The inverter/.test(r.why) ? 'No' + (since ? ', not' + since : '') : 'Not known' + since, '', r.tone));
    if (ih.alarm) {
      var names = (ih.alarm_names || []).map(String).join(', '), clear = ih.alarm === 'clear';
      if (!clear) ask('bad', 'The inverter has raised an alarm' + (names ? ': ' + names : '') + '.');
      out.inverter.push(row('alarm', 'Alarms', clear ? 'None' : names || 'Raised', clear ? '' : 'The inverter\u2019s own app has the detail.', clear ? '' : 'bad'));
    }
    if (num(ih.pcs_temp_c) != null) out.inverter.push(row('pcs', 'Temperature', deg(ih.pcs_temp_c) + (ih.pcs_temp_c >= 80 ? ', hot' : ', normal'), '', ih.pcs_temp_c >= 80 ? 'later' : ''));
    // the mains
    var on = mainsSince(cut), v = C().gridVoltageState(gq.voltage_v, gq.statutory_max_v, gq.statutory_min_v), hz = C().gridFrequencyState(gq.frequency_hz);
    var tone = { good: '', warn: 'later', bad: 'bad' };
    out.mains.push(row('mains', 'The mains', (cut.ongoing ? 'Off' : 'On') + from(on), '', cut.ongoing ? 'bad' : ''));
    if (v && !cut.ongoing) {
      if (v.tone === 'bad') ask('bad', 'The mains is at ' + v.volts.toFixed(0) + ' V, ' + v.note + '.');
      out.mains.push(row('volts', 'Voltage', v.volts.toFixed(1) + ' V, ' + v.note, 'Selling lifts it by a few volts.' + (/limit/.test(v.note) ? '' : ' The limit is ' + (num(gq.statutory_max_v) || 253).toFixed(0) + ' V.'), tone[v.tone]));
    }
    if (hz && !cut.ongoing) out.mains.push(row('hertz', 'Frequency', hz.text + (hz.tone === 'good' ? ', normal' : hz.tone === 'warn' ? ', a little off' : ', well off'), 'It should be 50 Hz.', tone[hz.tone]));
    var held = Date.parse((src.plan || {}).noSaleUntil), wait = waitsFor(src, nowMs);
    if (!cut.ongoing && ((st.tariff && st.tariff.export_side) || num((st.solar || {}).export_rate_p) > 0)) out.mains.push(
      cut.export_suppressed || held > nowMs ? row('selling', 'Selling', 'Held back' + (held > nowMs && !wait.sale ? ' until ' + when(held, nowMs) : ''), wait.sale && !wait.charge ? 'It waits for four hours after the power cut, and then for as long as the storm warning stands.' : 'Selling waits for a while after a power cut, in case there is another.', 'later')
        : storm.export_suppressed || (wait.sale && !wait.charge) ? row('selling', 'Selling', 'Held back', storm.export_suppressed ? 'The storm watch keeps the battery charged.' : 'The sale at the peak waits for the storm warning. Sun that the battery has no room for is still sold.', 'later')
        : wait.charge ? row('selling', 'Selling', 'Held back', wait.say, 'later') : row('selling', 'Selling', 'Allowed'));
    // its health
    var soh = pick(b.soh_pct, 'batterySoh'), temp = pick(b.temp_c, 'batteryTempC'), lo = pick(b.temp_min_c, 'batteryMinTempC'), hi = pick(b.temp_max_c, 'batteryMaxTempC');
    if (soh != null) {
      if (soh < 80) ask('later', 'The battery holds ' + pct(soh) + ' of what it did when it was new.');
      out.health.push(row('soh', 'Condition', pct(soh) + (soh >= 98 ? ', as good as new' : soh >= 90 ? ', good' : soh >= 80 ? ', a little worn' : ', worn'), 'How much it holds, against when it was new.', soh < 90 ? 'later' : ''));
    }
    if (temp != null) {
      var odd = temp > 45 ? 'hot' : temp < 2 ? 'cold' : '';
      if (odd) ask('later', 'The battery is ' + odd + ', at ' + deg(temp) + (temp < 2 ? ', so it charges slowly.' : '.'));
      out.health.push(row('temp', 'Temperature', deg(temp) + ', ' + (odd || (temp < 10 ? 'cool' : temp > 35 ? 'warm' : 'normal')),
        (lo != null && hi != null ? 'Between ' + deg(lo) + ' and ' + deg(hi) + ' inside. ' : '') + 'It is at its best from 10\u00b0 to 35\u00b0. In the cold it charges more slowly, and below 0\u00b0 it warms itself first.', odd ? 'later' : ''));
    }
    var bal = b.pack_balance, even = C().packBalanceText(bal), packs = num(b.pack_count) || (bal && num(bal.packs));
    if (even || packs) {
      var gap = bal && (bal.verdict === 'one_hot' ? num(bal.hot_gap_c) : bal.verdict === 'one_cold' ? num(bal.cold_gap_c) : null), words = !even ? '' : gap == null ? 'evenly warm' : 'one ' + deg(gap) + (bal.verdict === 'one_hot' ? ' warmer' : ' colder') + ' than the others';
      if (even && even.tone === 'warn') ask('later', 'One module is ' + deg(gap) + (bal.verdict === 'one_hot' ? ' warmer' : ' colder') + ' than the others.');
      out.health.push(row('modules', 'Modules', packs ? packs + (words ? ', ' + words : '') : cap(words), '', even && even.tone === 'warn' ? 'later' : ''));
    }
    if (r.capacity > 0) out.health.push(row('holds', 'Holds', one(r.capacity) + ' kWh', 'What can be used of it when it is full.'));
    // technical
    var cell = pick(b.cell_v, 'batteryCellVoltage'), spread = bal && num(bal.spread_c), rated = num(b.rated_capacity_kwh);
    if (cell != null) out.technical.push(row('cell', 'Cell voltage', cell.toFixed(3) + ' V', 'The average of the cells. It stays near 3.3 V through most of a charge, so by itself it says little. It matters if it differs from other days at the same level.'));
    if (num(ih.insulation_mohm) != null) out.technical.push(row('insulation', 'Panel insulation', Number(ih.insulation_mohm).toFixed(2) + ' M\u03a9', 'How well the panels\u2019 wires are kept from the ground. The maker gives no limit, so there is no verdict here. It is lower in the wet. A steady fall over weeks is worth a call to the installer.'));
    if (spread != null) out.technical.push(row('spread', 'Between the modules', deg(spread), 'The warmest against the coldest. One module alone 6\u00b0 away from the rest is worth a look.'));
    if (rated > 0) out.technical.push(row('rated', 'Size on the label', one(rated) + ' kWh', r.capacity > 0 ? one(r.capacity) + ' kWh of it can be used.' : ''));
    // the last 24 hours
    var chg = pick((st.today_summary || {}).battery_charge_kwh, 'batteryDailyChargeKwh'), dis = pick((st.today_summary || {}).battery_discharge_kwh, 'batteryDailyDischargeKwh'), range = dayRange(src, nowMs, r);
    out.day = { low: range && range.low, high: range && range.high,
                say: range ? 'In the last 24 hours between ' + pct(range.low.pct) + ', ' + H().atWords(range.low.atMs, nowMs) + ', and ' + pct(range.high.pct) + ', ' + H().atWords(range.high.atMs, nowMs) + '.' : '',
                moved: !r.st || !r.battery || chg == null || dis == null || chg + dis < 0.05 ? '' : 'Took in ' + (chg < 0.05 ? 'nothing' : one(chg) + ' kWh') + ' today and gave out ' + (dis < 0.05 ? 'nothing' : one(dis) + (chg < 0.05 ? ' kWh' : '')) + '.' };
    // cuts, events
    out.cuts = C().gridEventLines(cut.events, cut.ongoing, (root.INDIGO_CONFIG || {}).serverTz, nowMs).map(function (line) {
      var m = /^(.*?\d[ap]m): (?:power cut, )?(.*)$/.exec(line), tail = m && m[2].replace(/^length not recorded$/, 'how long is not known').replace(', length not recorded', ', how long after is not known');
      return m ? { when: m[1].replace(':00', '').replace('12am', 'midnight').replace('12pm', 'noon'), say: cap(tail), tone: tail === 'still off' ? 'bad' : '' } : { when: '', say: line, tone: '' };
    });
    var said = [], state = String(vpp.state || 'idle'), unread = vpp.api_status && vpp.api_status !== 'OK';
    if (vpp.active) said.push('A grid event is on' + (vpp.event_str ? ', ' + W().times(vpp.event_str) : '') + '.');
    else if (state !== 'idle') said.push('A grid event is ' + (state === 'pre_charging' ? 'about to start' : state.toLowerCase().replace(/_/g, ' ')) + (vpp.event_str ? ', ' + W().times(vpp.event_str) : '') + '.');
    if (unread) said.push(W().FEED_UNREAD);
    if (storm.level && storm.level !== 'none') said.push('Storm watch, ' + storm.level + ': more is kept in the battery until morning.');
    out.events = !r.st ? 'Whether a grid event or a storm is coming is not known at the moment.' : said.length ? said.join(' ') : st.vpp && st.storm ? 'No grid event is planned and no storm is watched.' : st.storm ? 'No storm is watched.' : '';
    var lasts = backup(src, nowMs);
    out.backup = lasts ? lasts.say : '';
    // the answer
    var full = r.pct == null ? '' : r.pct >= 99.5 ? 'full' : pct(r.pct) + ' full';
    out.tone = need.length ? need[0].tone : '';
    out.say = need.length ? need[0].say : !r.battery ? 'There is no battery here. The inverter is answering.' : r.pct == null ? 'No reading of how full the battery is.' : 'The battery is ' + (soh == null ? '' : soh < 90 ? 'a little worn and ' : 'in good health and ') + full + '.';
    var stored = r.pct != null && r.capacity > 0 ? one(r.capacity * r.pct / 100) + ' kWh stored' : '', kw = r.bat == null ? '' : C().fmtKw(Math.abs(r.bat)), does = moves(r), needs = (r.home || 0) - (r.sun || 0);
    out.line = sentences([need.length && full && r.live ? 'The battery is ' + full + '.' : '', stored ? stored + (r.live ? '.' : at + '.') : '',
      !r.live || !kw ? '' : does === 'falls' ? (needs > FLOWS_W || r.home == null ? 'Giving the house ' : 'Giving ') + kw + '.' : does === 'sells' ? 'Giving ' + kw + ', to the grid' + (needs >= C().NAMED_W ? ' and the house' : '') + '.'
        : does === 'rests' ? 'At rest.' : 'Taking in ' + kw + (does === 'grid' ? ' from the grid.' : ' from the sun.')]);
    return out;
  }

  /* ── Solar ─────────────────────────────────────────────────────────── */
  /* A clear day's sun for a kWp of panels, by the hours from sunrise to sunset:
     about 1 kWh in the depth of a UK winter and 6 in June. Good enough to tell
     a dull day from a bright one, and for nothing else. */
  function daySaid(kwh, kwp, hours) {
    if (!(kwp > 0) || !(hours > 7 && hours < 18) || kwh == null) return '';
    var part = kwh / (kwp * (0.52 * (hours - 7) + 0.9));
    return part < 0.3 ? 'a dull day' : part < 0.65 ? 'some sun' : 'a bright day';
  }
  /* "about 32,100": a figure that was guessed at does not go down to its last digit. */
  function roughly(v) { return (v >= 1000 ? Math.round(v / 100) * 100 : Math.round(v)).toLocaleString('en-GB'); }
  function hourly(map) {
    return map && Object.keys(map).some(function (k) { return num(map[k]) > 0; }) ? map : null;
  }
  /* The sun by the hour, made and expected, and the minutes between which there is any. */
  function sunHours(src, st, forecast, nowMs) {
    var day = root.DashUI.serverNow(nowMs), by = src.stringHours && src.stringHours.date === day.ymd ? src.stringHours : null;
    var model = C().buildSolarHours(by && by.hours, by && by.site, by && by.site && by.site.length ? null : records(src, nowMs), forecast, day.min, day.ymd);
    var lit = model.rows.filter(function (r) { return r.forecast > 0.005 || r.total > 0.005; }).map(function (r) { return r.h; });
    model.a = lit.length ? Math.max(0, lit[0] * 60 - 60) : 360;
    model.b = lit.length ? Math.min(1440, lit[lit.length - 1] * 60 + 120) : 1200;
    return model;
  }
  /* The day's first forecast, or null: an older plugin sends none, and one that was
     first seen in the middle of the day is no morning's forecast. */
  function morningOf(st, ymd) {
    var first = st && st.first_forecast;
    return first && first.date === ymd && !first.late && hourly(first.hours) ? first : null;
  }
  /* Today against the forecast that was made in the morning (F-036):
     SigenEnergyManager makes its forecast anew all day, so against that one the
     sun is always "on forecast". Where there is no morning's forecast the present
     one stands in, and the words say so.
       {morning, seen, expected, delta, state, say, range, score, made, forecast, band}, or null
     seen   when the morning's forecast was first read, "12:45am"
     state  '' | 'early' | 'on' | 'ahead' | 'behind'
     score  "Level with or above it in 3 of 5 daylight hours so far.", by the morning's only
     made, forecast  the running totals as [{at, v}]; one point where there is a total and no record of its hours
     band   the forecast's usual error round it, [{at, low, high}] */
  function against(src, nowMs) {
    var st = live(src, nowMs), day = root.DashUI.serverNow(nowMs), s = (st && st.solar) || {}, first = morningOf(st, day.ymd);
    var hours = first ? first.hours : hourly(st && st.hourly_forecast);
    if (!hours) return null;
    var got = num(s.actual_today_kwh), prog = C().buildSolarProgress(records(src, nowMs), hours, got, day.min, day.ymd), err = st.forecast_accuracy || {};
    var range = err.days > 0 ? C().solarTypicalRange(prog.expectedTotal, err.mape_pct) : null, d = prog.deltaKwh, now = prog.expectedNow, model = sunHours(src, st, hours, nowMs);
    var points = function (list) {
      return list.filter(function (x) { return x.m >= model.a && x.m <= model.b; }).map(function (x) { return { at: moment(day.ymd, x.m, nowMs), v: x.kwh }; });
    };
    var out = { morning: !!first, seen: first ? P().clock(minutes(first.seen)) : '', expected: prog.expectedTotal, delta: d, state: '', say: '', range: range, score: '',
                made: prog.actual.length > 2 ? points(prog.actual) : points(prog.actual.slice(-1)), forecast: points(prog.expected), band: [] };
    if (range) out.band = out.forecast.map(function (x) { return { at: x.at, low: r2(x.v * (1 - range.fraction)), high: r2(x.v * (1 + range.fraction)) }; });
    if (d == null || now == null) return out;
    var over = day.min >= model.b - 60, far = over ? '' : ' so far', what = first ? 'the morning\u2019s forecast' : 'the present forecast', near = Math.abs(d) <= Math.min(0.3, Math.max(0.1, now * 0.1));
    if (first && model.played) out.score = 'Level with or above it in ' + model.won + ' of ' + model.played + ' daylight ' + (model.played === 1 ? 'hour' : 'hours') + far + '.';
    out.state = now < 0.05 && !(got > 0.05) ? 'early' : near ? 'on' : d > 0 ? 'ahead' : 'behind';
    var within = !range ? '' : Math.abs(d) <= Math.max(0.3, now * range.fraction) ? ', which is within its usual error' : ', more than its usual error';
    out.say = out.state === 'early' ? '' : (out.state === 'on' ? 'On ' + what + far : one(Math.abs(d)) + ' kWh ' + out.state + (d > 0 ? ' of ' : ' ') + what + within) + '.' +
      (first ? '' : ' That one is made anew through the day' + (out.state === 'on' ? ', so it is never far out' : '') + '.');
    return out;
  }
  /* The whole page, and the card on Now.
       {state, say, line, old, card, hours, from, to, against, sets, tomorrow, accuracy, since, made, most}, or null: no panels
     old       said when the figures are from earlier: SigenEnergyManager does not answer, or the inverter does not
     card      "0.2 kWh of the 2.1 expected", for the head of the bars
     hours     [{at, to, made, forecast, morning, state: 'past' | 'now' | 'future'}] from an hour before the
               first sun (from) to an hour after the last (to); made is null where nothing is on record,
               and morning, what the day's first forecast said of the hour, where there is none
     sets      [{key, name, size, w, text, share, kwh, kwhText, byHour, each, note, tone}], byHour beside `hours`
     made      how the forecast is made, for the closed part */
  function solar(src, nowMs) {
    if (src.available === false || src.guest || (src.status && !hasSun(src))) return null;
    var r = readings(src, nowMs), st = r.st, s = (st && st.solar) || {}, day = root.DashUI.serverNow(nowMs), h = head(src, nowMs);
    var out = { state: h.state === 'out' ? 'live' : h.state, say: '', line: '', old: '', card: '', hours: [], from: null, to: null, against: null, sets: [], tomorrow: null, accuracy: '', since: null, made: [], most: '' };
    if (!st) {
      // An old status of today's still has a morning in it: told as it was then, with its time.
      var then = src.statusAtMs, was = src.status && then > 0 && then < nowMs && T().ymdAt(then) === day.ymd ? solar(src, then) : null;
      if (was && was.state !== 'live' && was.state !== 'old') was = null;
      var by = was && num((src.status.solar || {}).actual_today_kwh), waits = h.state === 'waiting' || (!src.status && !src.statusErr);
      if (was) {
        out = was; out.state = 'old';
        out.old = 'The figures below are from ' + H().sinceWords(then, nowMs) + '.';
        out.say = by == null ? 'There is no reading of today\u2019s sun.' : out.card = by < 0.05 ? 'No sun by ' + clock(then) : big(by) + ' by ' + clock(then);
        out.say = out.say.replace(/([^.])$/, '$1.');
      } else { out.state = waits ? 'waiting' : 'none'; out.say = waits ? '' : 'Nothing to show yet.'; }
      out.line = waits ? '' : sentences([r.why || causeSentence(src.statusErr, src, nowMs), KEEPS]);
      return out;
    }
    var got = num(s.actual_today_kwh), kwp = num(s.total_kwp), fc = H().freshWeather(src.forecast, nowMs) || {};
    var rise = num(fc.sunrise), set = num(fc.sunset), light = rise && set ? (set - rise) / 3600 : null, some = hourly(st.hourly_forecast);
    var lit = some ? Object.keys(some).filter(function (k) { return num(some[k]) > 0; }).map(function (k) { return Number(k.slice(0, 2)); }) : [];
    if (light != null) light = ((light % 24) + 24) % 24;
    var total = C().sunToday(st, day.min).total, a = against(src, nowMs);
    out.against = a;
    // The day's sun is over: by the last hour of the forecast, else by sunset. Without either nothing says so before 10pm.
    var dark = day.min >= (some ? Math.max.apply(null, lit) * 60 + 60 : set ? root.DashUI.serverNow(set * 1000).min : 1320);
    var night = dark || (some && day.min < Math.min.apply(null, lit) * 60);
    var model = sunHours(src, st, st.hourly_forecast, nowMs), shown = model.rows.filter(function (x) { return x.h * 60 >= model.a && x.h * 60 < model.b; });
    out.from = moment(day.ymd, model.a, nowMs); out.to = moment(day.ymd, model.b, nowMs);
    var early = morningOf(st, day.ymd);
    out.hours = shown.map(function (x) {
      return { at: moment(day.ymd, x.h * 60, nowMs), to: moment(day.ymd, x.h * 60 + 60, nowMs), made: x.total, forecast: some ? x.forecast : null,
               morning: early ? num(early.hours[(x.h < 10 ? '0' : '') + x.h + ':00']) || 0 : null, state: x.mode === 'current' ? 'now' : x.mode };
    });
    var word = daySaid(total, kwp, light), promised = a && a.morning ? a.expected : null;
    var than = got == null || !(promised > 0) ? '' : Math.abs(got - promised) < Math.max(0.3, promised * 0.05) ? ', about what was expected' : ', ' + C().fcKwh(Math.abs(got - promised)) + (got > promised ? ' more' : ' less') + ' than expected';
    out.say = got == null ? 'There is no reading of today\u2019s sun.'
      : dark ? big(got) + ' today' + than + '.'
      : total == null ? big(got) + ' so far today.'
      : total < 0.05 ? 'Hardly any sun is expected today.'
      : got < 0.05 ? 'About ' + big(total) + ' of sun expected today' + (word ? ', ' + word : '') + '.'
      : big(got) + ' so far, and about ' + C().fcKwh(total) + ' expected' + (word ? ': ' + word : '') + '.';
    out.card = got == null ? '' : dark ? big(got) + ' in all' + than : total == null ? big(got) + ' so far' : total < 0.05 ? 'Hardly any expected' : got < 0.05 ? 'About ' + big(total) + ' expected' : big(got) + ' of the ' + C().fcKwh(total) + ' expected';
    var next = num(s.tomorrow_kwh), forecast = !!some || next > 0, err = st.forecast_accuracy || {};
    if (!r.live && r.at) out.old = 'The figures below are from ' + H().sinceWords(r.at, nowMs) + '.';
    out.line = sentences([r.why, r.sun == null || night && r.sun < FLOWS_W ? '' : (r.live ? C().fmtKw(Math.max(0, r.sun)) + ' now.' : 'The last reading of its power was ' + C().fmtKw(Math.max(0, r.sun)) + (r.at ? ', ' + H().atWords(r.at, nowMs) : '') + '.'),
      !forecast || next == null ? 'There is no forecast at the moment.' : next < 0.05 ? 'Hardly any tomorrow.' : 'Tomorrow about ' + big(next) + '.']);
    if (num(s.peak_w) > 0) out.most = 'The most so far today was ' + C().fmtKw(s.peak_w) + (s.peak_time ? ', at ' + W().clock(s.peak_time) : '') + '.';
    // the sets of panels
    var by = src.stringHours && src.stringHours.date === day.ymd && Array.isArray(src.stringHours.hours) ? src.stringHours.hours : null, list = Array.isArray(s.strings) ? s.strings : [];
    var sum = function (n) { return by ? by.reduce(function (t, h) { return t + (Array.isArray(h) ? Number(h[n - 1]) || 0 : 0); }, 0) : null; };
    var busy = list.filter(function (x) { return num(x.w) > (num(x.kwp) > 0 ? x.kwp * 30 : 100); }).length;
    out.sets = list.map(function (x, i) {
      var w = num(x.w), size = num(x.kwp), kwh = sum(x.n || i + 1), idle = w != null && w < 5 && busy > 0 && busy >= list.length - 1;
      return { key: String(x.n || i + 1), name: String(x.label || 'Set ' + (x.n || i + 1)), size: size > 0 ? size + ' kW' : '', w: w, text: w == null ? 'No reading' : C().fmtKw(w),
               share: size > 0 && w != null ? Math.max(0, Math.min(100, Math.round(w / size / 10))) : null, kwh: kwh, kwhText: kwh == null ? '' : one(kwh) + ' kWh today',
               byHour: shown.map(function (r) { return r.parts ? r.parts[(x.n || i + 1) - 1] : null; }),
               each: size > 0 && kwh >= 0.1 ? (kwh / size).toFixed(2) + ' kWh for each kW' : '', note: idle ? 'Gives nothing while the others do.' : '', tone: idle ? 'later' : '' };
    });
    // tomorrow
    if (forecast && next != null) {
      var likely = err.days > 0 ? C().solarTypicalRange(next, err.mape_pct) : null, spare = num(s.tomorrow_surplus_kwh), worth = num(s.tomorrow_revenue_gbp);
      out.tomorrow = { kwh: next, say: next < 0.05 ? 'Hardly any sun is expected.' : 'About ' + big(next) + '.', likely: likely && next > 0.5 ? 'Between ' + C().fcKwh(likely.low) + ' and ' + big(likely.high) + ' is likely.' : '',
                       spare: spare >= 0.5 ? 'About ' + big(spare) + ' of it should be spare to sell' + (worth >= 0.005 ? ', worth ' + cash(worth) : '') + '.' : '' };
    }
    // how good the forecast has been
    var over = num(err.over_count) || 0, under = num(err.under_count) || 0, days = num(err.days) || 0;
    out.accuracy = !(days > 0) || num(err.mape_pct) == null ? 'There is no record yet of how good the forecast is.'
      : 'Over the last ' + (days === 1 ? 'day' : days + ' days') + ' it was ' + Math.round(err.mape_pct) + '% out' + (days === 1 ? '' : ' on an average day') +
        (over && under ? ', too high on ' + over + ' and too low on ' + under : over ? ', too high' + (days === 1 ? '' : over === days ? ' every time' : ' on ' + over) : under ? ', too low' + (days === 1 ? '' : under === days ? ' every time' : ' on ' + under) : '') + '.';
    // since it was put in
    var life = num(s.lifetime_kwh);
    if (life > 0) {
      var kg = Math.round(life * 0.207), trees = Math.round(kg / 21);          // the grid's carbon for a kWh, and what a grown tree takes up in a year
      out.since = { kwh: life, text: Math.round(life).toLocaleString('en-GB') + ' kWh', say: 'The panels have made ' + Math.round(life).toLocaleString('en-GB') + ' kWh since they were put in.',
                    air: 'That kept about ' + (kg >= 1000 ? (kg / 1000).toFixed(1) + ' tonnes' : kg + ' kg') + ' of carbon dioxide out of the air' +
                      (trees < 1 ? '' : ', as much as ' + (trees === 1 ? 'one grown tree takes' : trees.toLocaleString('en-GB') + ' grown trees take') + ' up in a year') + '.', miles: 'It would drive an electric car about ' + roughly(life * 3.5) + ' miles.' };
    }
    // how the forecast is made
    var turn = num(s.bias_factor), sizes = list.filter(function (x) { return num(x.kwp) > 0; });
    if (turn > 0 && forecast) out.made.push(Math.abs(turn - 1) < 0.005 ? 'The forecast is used as it comes, because the last weeks made what it said.'
      : 'The house turns the forecast ' + (turn < 1 ? 'down' : 'up') + ' by ' + Math.max(1, Math.round(Math.abs(turn - 1) * 100)) + '%, because the last weeks made ' + (turn < 1 ? 'less' : 'more') + ' than it said.');
    if (kwp > 0) out.made.push('The panels come to ' + kwp + ' kW' + (list.length ? ' in ' + list.length + (list.length === 1 ? ' set' : ' sets') : '') + (got != null && got >= 0.05 ? ', and have made ' + (got / kwp).toFixed(2) + ' kWh for each kW today' : '') + '.');
    if (sizes.length > 1) out.made.push('The roofs face different ways and catch different shade, so one that makes less is not a fault.');
    return out;
  }

  /* ── Energy history ────────────────────────────────────────────────── */
  var WIDE = { 24: 30, 48: 30, 168: 60 };        // minutes to a bar, as the page is laid out on a Mac
  /* What a stretch of records adds up to. Before the battery's own meters were
     kept, what it took and gave is what is left over between the others. */
  function added(rows) {
    var out = { sun: 0, bought: 0, sold: 0, house: 0, taken: 0, given: 0 };
    rows.forEach(function (s) {
      var c = num(s.charge_kwh), d = num(s.discharge_kwh);
      if (c == null && d == null) {
        var net = (num(s.pv_kwh) || 0) + (num(s.import_kwh) || 0) - (num(s.export_kwh) || 0) - (num(s.home_kwh) || 0);
        if (num(s.home_kwh) == null || Math.abs(net) < 0.005) net = 0;
        c = Math.max(net, 0); d = Math.max(-net, 0);
      }
      out.sun += num(s.pv_kwh) || 0; out.bought += num(s.import_kwh) || 0; out.sold += num(s.export_kwh) || 0;
      out.house += num(s.home_kwh) || 0; out.taken += c || 0; out.given += d || 0;
    });
    return out;
  }
  function howLong(mins) { return W().wait(mins * 60).slice(3); }
  var UNREAD = { pv: 'pv_kwh', home: 'home_kwh', gridImport: 'grid_import_kwh', gridExport: 'grid_export_kwh', batteryCharge: 'battery_charge_kwh', batteryDischarge: 'battery_discharge_kwh' };
  /* The days on record, oldest first. What was not read in one is null: the
     manager writes a nought there and names it beside, and the plugin has
     already taken the nought out. */
  function daysOf(src) {
    return (src.days || []).filter(function (d) { return d && d.date; }).map(function (d) {
      var c = {}, k;
      for (k in d) c[k] = d[k];
      [].concat(d.energy_unknown || []).forEach(function (u) { if (UNREAD[u]) c[UNREAD[u]] = null; });
      return c;
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  /* The last day that should be on record by now: yesterday, an hour after its end. */
  function lastDay(days, nowMs) {
    var over = ymdPlus(T().ymdAt(nowMs - HOUR), -1), newest = days.length ? days[days.length - 1].date : '';
    return newest > over ? newest : over;
  }
  /* The time since `since` with no record, before the first of them too: [{after, minutes, from, to}], as EnergyWords.gapWords takes it. */
  function holesIn(list, since, nowMs) {
    var reach = since, out = [], gap = function (a, b) { out.push({ after: written(a), minutes: Math.round((b - a) / MIN), from: a, to: b }); };
    list.forEach(function (x) {
      if (x.a - reach > 10 * MIN) gap(reach, x.a);
      reach = Math.max(reach, x.b);
    });
    if (list.length && nowMs - reach > 40 * MIN) gap(reach, nowMs);               // they come every half hour, and a little over
    return out;
  }
  /* What is said of a record that holds an hour or more: "One reading covers
     the time from 10:05am to 12:25pm, so what was used then is spread evenly over it." */
  function spreadWords(list, ymd) {
    var seen = {}, all = list.map(function (x) { return x.of; }).filter(function (o) { return o && o.b - o.a >= HOUR && !seen[o.a] && (seen[o.a] = true); });
    if (!all.length) return '';
    if (all.length > 1) return 'In ' + all.length + ' places one reading covers more than an hour, and what was used then is spread evenly over it.';
    var a = written(all[0].a), b = written(all[0].b), stamp = W().stamp;
    return 'One reading covers the time from ' + (a.slice(0, 10) === b.slice(0, 10) ? W().clock(a.slice(11, 16)) : stamp(a, ymd)) + ' to ' + stamp(b, ymd) + ', so what was used then is spread evenly over it.';
  }
  /* One choice of time for the whole page: 24, 48 or 168 hours from the half
     hours, and 720 from the days on record. src.savings is the plugin's
     report, for the share of the 30 days: the same figure as there. `wide`:
     minutes to a bar, 60 and 180 on a phone for 48 hours and for 7 days.
       {state, say, line, gaps, from, to, total, balance, x, bars, own}
     x             {from, to}: the time the chart covers, also where nothing was recorded at either end
     state         'ok', 'waiting' for a first answer, or 'none'
     from and to   [{key, name, kwh, text, share}], two bars of one length
     bars          [{at, to, sun, bought, given, house, taken, sold}], null where nothing is on record
     gaps          said under a chart: what is missing, and what was read all at once; '' for neither */
  function history(src, nowMs, hours, wide) {
    hours = hours || 24;
    var ui = root.DashUI, r = readings(src, nowMs), monthly = hours > 168, name = monthly ? '30 days' : hours === 168 ? '7 days' : hours + ' hours';
    var out = { state: 'ok', say: '', line: '', gaps: '', from: [], to: [], total: 0, balance: '', x: null, bars: [], own: '' }, rows, lost = '', mins = 0;
    if (src.available === false || src.guest) return null;
    if (monthly) {
      var days = daysOf(src), last = lastDay(days, nowMs), began = src.first || (days[0] || {}).date, by = {}, partly = {}, none = 0, part = 0;
      days.forEach(function (d) { by[d.date] = d; });
      (src.partly || []).forEach(function (p) { if (p) partly[p.date] = true; });
      for (var i = 29; days.length && i >= 0; i--) {
        var iso = ymdPlus(last, -i), d = by[iso];
        if (!d && iso < began) continue;
        var one1 = !d ? null : { pv_kwh: num(d.pv_kwh), import_kwh: num(d.grid_import_kwh), export_kwh: num(d.grid_export_kwh), home_kwh: num(d.home_kwh),
                                 charge_kwh: num(d.battery_charge_kwh), discharge_kwh: num(d.battery_discharge_kwh) };
        if (!d) none++; else if (partly[iso] || d.energy_partial === true || one1.pv_kwh == null || one1.import_kwh == null || one1.export_kwh == null || one1.home_kwh == null) part++;
        out.bars.push({ day: iso, at: ui.serverTime(iso + ' 00:00', nowMs), to: ui.serverTime(ymdPlus(iso, 1) + ' 00:00', nowMs), row: one1 });
      }
      rows = out.bars.map(function (b) { return b.row; }).filter(Boolean);
      if (rows.length && out.bars.length < 30) name = out.bars.length === 1 ? 'day on record' : out.bars.length + ' days';
      lost = none ? (none === 1 ? 'One day is' : none + ' days are') + ' missing.' : '';
      out.gaps = sentences([none ? (none === 1 ? 'One day has' : none + ' days have') + ' no record, and the chart is empty there.' : '',
                            part ? (part === 1 ? 'One day was' : part + ' days were') + ' read only in part.' : '']);
    } else {
      var since = nowMs - hours * HOUR, bar = wide || WIDE[hours] || 60, step = bar * MIN, inBar = {}, list = timed(src, nowMs).filter(function (x) { return x.b > since; });
      rows = list.map(function (x) { return x.s; });
      var barOf = function (ms) {
        var day = ui.serverNow(ms), at = ms - ms % MIN - day.min % bar * MIN;                                       // from a whole hour of the house's clock
        return ui.serverNow(at).min % bar ? moment(day.ymd, day.min - day.min % bar, nowMs) : at;                   // which has changed since the bar began
      };
      list.forEach(function (x) { var at = barOf((x.a + x.b) / 2); (inBar[at] = inBar[at] || []).push(x.s); });
      // Where nothing was written at either end the chart has bars without a figure, up to the one that is running.
      var holes = holesIn(list, since, nowMs), begun = barOf(since), running = barOf(nowMs), empty = function (at) { if (at >= since && !inBar[at]) inBar[at] = null; };
      holes.forEach(function (g) {
        if (g.from === since) empty(begun < since ? barOf(begun + step * 1.4) : begun);
        if (g.to === nowMs) empty(barOf(running - MIN));
      });
      var starts = Object.keys(inBar).map(Number).sort(function (a, b) { return a - b; });
      for (var t = starts[0], end; starts.length && t <= starts[starts.length - 1]; t = end) {
        var next = starts.filter(function (x) { return x > t; })[0] || running;
        end = next > t && next - t < step * 1.5 ? next : t + step;            // a night when the clock changes makes a bar of three hours one of two or of four
        out.bars.push({ at: t, to: end, rows: inBar[t] || null });
      }
      var ymd = ui.serverNow(nowMs).ymd;
      mins = holes.reduce(function (a, g) { return a + g.minutes; }, 0);
      lost = mins ? howLong(mins) + (mins >= 120 || (mins < 60 && mins > 1) ? ' are' : ' is') + ' missing.' : '';
      out.gaps = sentences([W().gapWords(holes, ymd), spreadWords(list, ymd)]);
    }
    if (!monthly && src.slotHours < hours) rows = [];                         // these are of a shorter choice
    if (!rows.length) {
      var failed = monthly ? src.daysErr : src.slotsErr, read = monthly ? src.days : src.slotHours < hours ? null : src.slots;
      out.state = read || failed ? 'none' : 'waiting';
      out.say = read ? 'Nothing is on record for the last ' + name + '.' : failed ? 'Nothing to show yet.' : '';
      out.line = !read && failed ? sentences([causeSentence(failed, src, nowMs), KEEPS]) : '';
      out.bars = []; out.gaps = '';
      return out;
    }
    out.x = { from: out.bars[0].at, to: out.bars[out.bars.length - 1].to };
    if (!monthly) out.x = { from: Math.min(out.x.from, nowMs - hours * HOUR), to: Math.max(out.x.to, nowMs) };
    out.bars = out.bars.map(function (b) {
      var list = b.rows || (b.row ? [b.row] : null), sum = list ? added(list) : null, has = function (k) { return !!list && list.some(function (s) { return num(s[k]) != null; }); };
      var moved = function (k) { return monthly ? has(k) : !!list; };                    // over a day what is left between the others is not what it took and gave
      return { at: b.at, to: b.to, day: b.day, sun: has('pv_kwh') ? r2(sum.sun) : null, bought: has('import_kwh') ? r2(sum.bought) : null, sold: has('export_kwh') ? r2(sum.sold) : null,
               house: has('home_kwh') ? r2(sum.house) : null, given: moved('discharge_kwh') ? r2(sum.given) : null, taken: moved('charge_kwh') ? r2(sum.taken) : null };
    });
    var a = added(rows), into = a.sun + a.bought + a.given, went = a.house + a.taken + a.sold;
    var from = [['sun', 'Sun', a.sun, hasSun(src) || a.sun >= 0.05], ['bought', 'Bought', a.bought, true], ['battery', 'Battery', a.given, r.battery || a.given >= 0.05], ['unknown', 'Not accounted for', went - into, went - into >= 0.05]];
    var to = [['house', 'House', a.house, true], ['battery', 'Battery', a.taken, r.battery || a.taken >= 0.05], ['sold', 'Sold', a.sold, a.sold >= 0.05], ['lost', 'Lost on the way', into - went, into - went >= 0.05]];
    var most = Math.max(into, went), side = function (list) {
      list = list.filter(function (x) { return x[3]; });
      var fair = P().addUp(list.map(function (x) { return x[2]; }), most, 1);
      return list.map(function (x, i) { return { key: x[0], name: x[1], kwh: fair[i], text: fair[i].toFixed(1) + ' kWh', share: most > 0 ? fair[i] / most * 100 : 0 }; });
    };
    out.total = Math.round(most * 10) / 10; out.from = side(from); out.to = side(to);
    // The sentences say what the bars say, which are rounded so that they add up.
    var told = function (list, key) { return (list.filter(function (x) { return x.key === key; })[0] || { kwh: 0 }).kwh; };
    var used = told(out.to, 'house'), got = told(out.from, 'bought'), gave = told(out.to, 'sold');
    var tell = function (list, words) {
      var first = true;
      return and(list.filter(function (x) { return x.kwh >= 0.05; }).map(function (x) { var w = x.kwh.toFixed(1) + (first ? ' kWh ' : ' ') + words[x.key]; first = false; return w; }));
    };
    var came = tell(out.from, { sun: 'came from the sun', bought: 'was bought', battery: 'came out of the battery', unknown: 'is not accounted for' });
    var left = tell(out.to, { house: 'went to the house', battery: 'into the battery', sold: 'was sold', lost: 'was lost on the way' });
    out.balance = sentences([came ? cap(came) + '.' : '', left ? cap(left) + '.' : '']);
    // the answer
    var seen = monthly || !(mins > hours * 30) ? '' : howLong(hours * 60 - mins);         // under half of the time is on record
    var mine = monthly ? null : own(src, nowMs, hours), share = '', month = monthly && ((src.savings || {}).periods || {})['1m'];
    if (mine) share = ', and ' + mine.tail;
    else if (month && num(month.selfSufficiencyPct) != null) share = ', and ' + (month.selfSufficiencyPct < 0.5 ? 'less than 1%' : Math.round(month.selfSufficiencyPct) + '%') + ' of it was its own sun';
    var shorter = '';
    if (!share && hours === 168) for (var n = 6; n >= 3 && !shorter; n--) {   // what the battery held a week ago is not known
      var some = own(src, nowMs, n * 24);
      if (some) shorter = 'Over the last ' + n + ' days ' + some.tail.replace(/ of it /, ' of what the house used ') + '.';
    }
    out.say = seen ? 'There is a record of ' + seen + ' of the last ' + name + '. In that time the house used ' + big(used) + share + '.'
      : 'The house used ' + big(used) + ' in the last ' + name + share + '.';
    out.own = mine ? mine.say : '';
    var trade = !got && !gave ? 'Nothing was bought or sold.'
      : !got ? 'Nothing was bought, and ' + big(gave) + ' was sold.' : !gave ? big(got) + ' was bought, and nothing was sold.'
      : big(got) + ' bought, ' + C().fcKwh(gave) + ' sold.';
    out.line = sentences([shorter, trade, seen ? '' : lost]);
    return out;
  }

  /* The last seven days on record beside the seven before them, and the same
     week a year ago when there is one. The difference is taken between the
     figures as they stand, so that it can be checked by eye.
       {names: [], rows: [{key, name, now, before, year, change, part}], note}, or null
     part: the difference against the seven before, "5%", where it comes to 1% or more;
     until there have been 14 days. Ask for back: [[0, 13], [364, 370]]. */
  function weeks(src, nowMs) {
    var days = daysOf(src), last = lastDay(days, nowMs), by = new Map();
    if (src.available === false || src.guest || !days.length || (src.first || days[0].date) > ymdPlus(last, -13)) return null;
    days.forEach(function (d) { by.set(d.date, d); });
    var anchor = Date.parse(last + 'T12:00:00Z'), sum = function (back, field) { return C().winSum(by, anchor, back, field); };
    var had = function (back) { return Math.max.apply(null, Object.keys(UNREAD).map(function (k) { return sum(back, UNREAD[k]).found; })); };
    var n0 = had(0), n7 = had(7), n364 = had(364), old = n364 >= 5;
    var told = function (n) { return n < 7 ? ' (' + (n || 'none') + ' recorded)' : ''; };
    var rows = [['sun', 'The sun made', 'pv_kwh'], ['house', 'The house used', 'home_kwh'], ['bought', 'Bought', 'grid_import_kwh'], ['sold', 'Sold', 'grid_export_kwh'],
                ['taken', 'Into the battery', 'battery_charge_kwh'], ['given', 'Out of the battery', 'battery_discharge_kwh']].map(function (m) {
      var a = sum(0, m[2]), b = sum(7, m[2]), y = old ? sum(364, m[2]) : { found: 0 }, dp = Math.min(a.found ? a.sum : 0, b.found ? b.sum : 0) >= 9.95 ? 0 : 1;
      if (!((a.found && a.sum >= 0.05) || (b.found && b.sum >= 0.05))) return null;            // a thing this house has not, or did not do
      var show = function (w, n) { return w.found ? w.sum.toFixed(dp) + ' kWh' + (w.found < n ? ' in ' + w.found + (w.found === 1 ? ' day' : ' days') : '') : 'not known'; }, d = Number(a.sum.toFixed(dp)) - Number(b.sum.toFixed(dp));
      var of = a.found && a.found === b.found && b.sum >= 0.05 ? Math.round(Math.abs(d) / Number(b.sum.toFixed(dp)) * 100) : 0;
      return { key: m[0], name: m[1], now: show(a, n0), before: show(b, n7), year: old ? show(y, n364) : '',
               change: !a.found || a.found !== b.found ? '' : Math.abs(d) < 0.05 ? 'the same' : Math.abs(d).toFixed(dp) + (d > 0 ? ' more' : ' less'),
               part: of >= 1 ? of + '%' : '' };
    }).filter(Boolean);
    return { names: ['Last 7 days' + told(n0), 'The 7 before' + told(n7)].concat(old ? ['A year ago' + told(n364)] : []), rows: rows,
             note: old ? 'The week a year ago is 364 days back, so that the days of the week are the same.'
                       : 'The same week a year ago joins them once there is a year on record.' + (src.first ? ' The records began on ' + W().day(src.first, nowMs) + '.' : '') };
  }

  /* A usual day: what the house uses in each hour of one kind of day, as the
     manager plans for it, and what it has used today. The sums of the pattern and
     its sentence are DashCalc's (dayPattern, dayPatternCaption). `key` is the kind
     that was chosen; without one it is today's.
       {kinds: [{key, name, on}], say, line, hours: [{at, to, usual, everyday, today}]}
     hours     today's by the house's clock, 23 or 25 of them when it changes
     everyday  null for a kind of day that has no pattern of its own
     today     null for an hour that is not over or was not read whole
     line      today against the plan, by the end of the last hour; only beside today's kind
     null: the manager has made no pattern yet, or it is older than 5.122. */
  function usual(src, nowMs, key) {
    var d = src.patterns, now = root.DashUI.serverNow(nowMs), dow = (new Date(now.ymd + 'T12:00:00Z').getUTCDay() + 6) % 7;      // Monday is 0, as there
    var groups = ((d && d.available && d.groups) || []).filter(function (g) { return C().dayPattern(g); });
    if (src.available === false || src.guest || !groups.length) return null;
    var todays = groups.filter(function (g) { return (g.weekdays || []).indexOf(dow) >= 0; })[0];
    var g = groups.filter(function (x) { return x.key === key; })[0] || todays || groups[0], p = C().dayPattern(g);
    var out = { kinds: groups.map(function (x) { return { key: x.key, name: String(x.label || x.key), on: x === g }; }), say: C().dayPatternCaption(g, d), line: '', hours: [] };
    var list = timed(src, nowMs), end = moment(now.ymd, 1440, nowMs);
    for (var t = moment(now.ymd, 0, nowMs); t < end; t += HOUR) {
      var h = Math.floor(root.DashUI.serverNow(t).min / 60), used = 0, read = 0;
      list.forEach(function (x) {
        var part = Math.min(x.b, t + HOUR) - Math.max(x.a, t);
        if (part > 0 && num(x.s.home_kwh) != null) { used += x.s.home_kwh * part / (x.b - x.a); read += part; }
      });
      out.hours.push({ at: t, to: t + HOUR, usual: p.hours[h], everyday: g.own_pattern ? p.everyday[h] : null, today: t + HOUR <= nowMs + EDGE && read >= 50 * MIN ? r2(used) : null });
    }
    var till = 0, sum = function (k) { return out.hours.slice(0, till).reduce(function (a, x) { return a + (x[k] || 0); }, 0); };
    while (till < out.hours.length && out.hours[till].today != null) till++;
    var last = out.hours[till - 1], a = sum('today'), b = sum('usual');
    if (g === todays && till >= 3 && nowMs - last.to < 2 * HOUR) {
      out.line = 'Up to ' + clock(last.to) + ' today the house used ' + big(a) + ', ' + (Math.abs(a - b) < Math.max(0.3, b * 0.05) ? 'about what is planned for by then.' : C().fcKwh(Math.abs(a - b)) + (a > b ? ' more' : ' less') + ' than is planned for by then.');
    }
    return out;
  }

  /* What the inverter counted as sold against what Octopus counted, for the
     closed part of the page. src.sync is the export-sync reply.
       {say, rows: [{key, day, mine, theirs, change, verdict, tone}]}, or null */
  function sync(src, nowMs) {
    var d = src.sync;
    if (!d || src.available === false || src.guest) return null;
    if (!d.available) return { say: d.reason ? cap(String(d.reason)).replace(/([^.!?])$/, '$1.') : 'The two are not compared: that is switched off.', rows: [] };
    var SAYS = { ok: 'the same', drift: 'apart', unsettled: 'not settled yet', fetch_error: 'could not be read', no_sigen_record: 'no record here', partial: 'part of the day only' };
    var s = d.summary || {}, n = num(s.days_compared) || 0, wait = num(s.days_unsettled) || 0, part = num(s.days_partial) || 0, f2 = function (v) { return num(v) == null ? 'not known' : v.toFixed(2) + ' kWh'; };
    var rows = (d.rows || []).map(function (r) {
      return { key: String(r.date), day: W().day(r.date, nowMs), mine: f2(r.sigen_kwh), theirs: f2(r.octopus_kwh),
               change: num(r.diff_kwh) == null ? '' : W().signed(r.diff_kwh, 2, 'kWh') + (num(r.diff_pct) == null || !(num(r.octopus_kwh) >= 0.5) ? '' : ', ' + W().signed(r.diff_pct, 1) + '%'),
               verdict: SAYS[r.status] || String(r.status || ''), tone: r.status === 'drift' || r.status === 'fetch_error' ? 'later' : '' };
    });
    var apart = rows.filter(function (r) { return r.verdict === 'apart'; }).length, avg = num(s.avg_diff_pct), per = function (v) { return Math.abs(v).toFixed(1) + '%'; };
    var say = !rows.length || !n ? 'No day can be compared yet: Octopus sends its figures a few days late.'
      : (apart ? 'On ' + (n === 1 ? 'the one day compared' : (apart === n ? 'all ' : (apart === 1 ? 'one' : apart) + ' of ') + n + ' days') + ' the two are further apart than they should be.' : 'The inverter and Octopus agree on ' + (n === 1 ? 'the one day' : n === 2 ? 'both days' : 'all ' + n + ' days') + '.') +
        (avg == null ? '' : ' On average the inverter counts ' + (Math.abs(avg) < 0.05 ? 'the same' : per(avg) + (avg > 0 ? ' more' : ' less')) + '.') +
        (s.worst && n > 1 && num(s.worst.diff_pct) != null ? ' The furthest apart was ' + W().day(s.worst.date, nowMs) + ', by ' + per(s.worst.diff_pct) + '.' : '');
    return { say: say + (wait && n ? ' ' + (wait === 1 ? 'One more day is' : wait + ' more days are') + ' not settled yet.' : '') +
             (part ? ' ' + (part === 1 ? 'One day is' : part + ' days are') + ' left out, because the inverter\u2019s own figure covers only part of ' + (part === 1 ? 'it' : 'them') + '.' : ''), rows: rows };
  }

  /* ── the way on from Now ───────────────────────────────────────────── */
  /* The car charger is a card on Now while a car is plugged in or a boost is
     set, and a door otherwise; one that is silent is a door that says so. Both
     the rule and the words are ChargerCard's (charger-card.js), as on the page
     of its own. A guest has no other page of it, and always has the card.
       {card, say, tone, now, was}; null: this house has none.
     now, was  what ChargerCard is to go by: a list that has stopped coming is
               told as it was, from when head() calls the page old, or after as long */
  function charger(src, nowMs) {
    var list = C().chargerDevices(src.devices), card = root.ChargerCard;
    if (!list.length) return null;
    var old = T().listOld(src.readAtMs, nowMs) && (!readings(src, nowMs).live || !T().fresh(list, src.readAtMs, nowMs)), at = old ? src.readAtMs : nowMs;
    var was = old && card ? card.clock(at, nowMs) : '', told = card ? card.answer(src.devices, { now: at, was: was }) : null;
    var heard = list.some(function (d) { return C().chargerView(d, at).live; });
    return { card: !!card && (!!src.guest || card.busy(src.devices, at) === true), now: at, was: was, tone: (told && told.tone) || (heard ? '' : 'later'),
             say: told ? told.title : heard ? 'Its modes, a boost and this charge' : 'Not answering' };
  }
  /* When the house used the most today, as a time by the half hour. One of a few
     minutes has no say in it, and where the most falls in a record that holds
     more than its half hour the time is not known. */
  function busiest(src, nowMs) {
    var top = null, day = T().ymdAt(nowMs);
    timed(src, nowMs).forEach(function (x) {
      var hours = (x.b - x.a) / HOUR, kw = num(x.s.home_kwh) == null || hours < 0.2 || T().ymdAt(x.a) !== day ? null : x.s.home_kwh / hours;
      if (kw != null && (!top || kw > top.kw)) top = { kw: kw, at: x.a, known: !x.of };
    });
    return top && top.known && top.kw >= 0.2 ? P().clock(Math.round(root.DashUI.serverNow(top.at).min / 30) * 30) : '';
  }
  /* The plug that takes the most now, in words; '' where none has a meter. */
  function hungriest(src, nowMs) {
    var D = root.DashTile, top = null, any = false;
    (src.devices || []).forEach(function (d) {
      var w = !d || d.enabled === false || !/Relay|Dimmer/.test(d['class'] || '') || D.isLock(d) ? null : D.watts(d);
      if (w == null) return;
      any = true;
      if (!D.unknownReason(d, nowMs) && (!top || w > top.w)) top = { name: D.words.plugless(d.name) || d.name, w: w };
    });
    return !any ? '' : !top ? 'None is answering' : top.w >= 10 ? top.name + ' takes the most, ' + C().fmtKw(top.w) : 'None takes more than 10 W now';
  }
  /* What the door to Paid on top says, or null where nothing has ever come from
     Octopus or from Axle. The page's own words are its own (sessions-view.js); what needs
     a person is said here as notices() says it. */
  function paidOnTop(oct, st, nowMs) {
    var sum = C().octopusSummary(oct), ahead = C().savingSessions(oct || null, nowMs, 8 * DAY), n = sum.hoursLeft, late = st ? owedLate(oct) : 0;
    if (!C().paidFrom(oct).octopus) return atAxle(st);
    if (st && ahead.some(function (x) { return x.canJoin; })) return { say: 'A Saving Session is not joined', tone: 'later' };
    return late ? { say: C().penceWords(late) + ' still owed', tone: 'later' }
      : { say: n > 0 ? n + (n === 1 ? ' free hour' : ' free hours') + ' left to book' : sum.points != null ? Math.round(sum.points).toLocaleString('en-GB') + ' OctoPoints' : ahead.length ? 'What is booked, and what it paid' : 'Nothing is booked', tone: '' };
  }
  /* A house with Axle and nothing from Octopus: what stands there for it. */
  function atAxle(st) {
    var vpp = (st || {}).vpp || {}, there = num((vpp.earnings || {}).available_gbp);
    return there != null ? { say: T().pounds(there) + ' at Axle', tone: '' } : C().paidFrom(null, vpp).axle ? { say: 'Grid events, and what they paid', tone: '' } : null;
  }
  /* A door for each page: its name, and one live figure or word that stands
     nowhere else on Now (what is coming, the level and the powers do). What
     cannot be read has the page's purpose there instead.
       [{key, name, href, say, tone}] */
  function doors(src, nowMs) {
    if (src.guest) return [];
    var out = [], st = live(src, nowMs), sem = src.available !== false, r = readings(src, nowMs);
    var add = function (key, name, href, say, tone) { out.push({ key: key, name: name, href: href, say: say, tone: tone || '' }); };
    var fact = function (rows, key) { return (rows.filter(function (x) { return x.key === key; })[0] || {}).text || ''; };
    if (sem && r.battery) {
      var up = dawn(src, nowMs), c = charge(src, nowMs) || { state: 'unknown' }, b = battery(src, nowMs), soh = fact(b.health, 'soh').replace(/^\d+%, /, ''), temp = fact(b.health, 'temp').split(',')[0];
      add('plan', 'Battery plan', 'plan.html', isOff(src, nowMs) ? 'It counts on the mains' : waitsFor(src, nowMs).charge ? 'It waits' : (up && up.short) || (c.state !== 'unknown' ? c.short : unplanned(src) ? 'What the battery is doing, and why' : 'What the battery will do next, and why'), up && up.short ? up.tone : '');
      var volts = b.mains.filter(function (x) { return x.key === 'volts' && x.tone; })[0];      // near its limit, which is no fault of the battery's and has no other place here
      if (volts && !b.tone) b = { say: 'The mains is at ' + volts.text.replace(/ V/g, '\u00a0V') + '.', tone: volts.tone, health: [] };
      add('battery', 'Battery health', 'battery.html', b.tone ? b.say.split('. ')[0].replace(/\.$/, '') : cap([soh, temp].filter(Boolean).join(', ')) || 'The battery, the inverter and the mains', b.tone);
    }
    if (sem && (hasSun(src) || !src.status)) {
      var s = st ? solar(src, nowMs) : null;
      add('solar', 'Solar', 'solar.html', s && s.tomorrow ? (s.tomorrow.kwh < 0.05 ? 'Hardly any' : 'About ' + big(s.tomorrow.kwh)) + ' tomorrow' : s && s.card ? s.card : 'Today, tomorrow and each set of panels');
    }
    if (sem) {
      var y = st && ((st.economics || {}).whole_house || {}).yesterday, bought = y ? num(y.import_kwh) : null, sold = y ? num(y.export_kwh) : null;
      add('history', 'Energy history', 'energy-history.html', bought != null && sold != null ? 'Yesterday ' + big(bought) + ' bought, ' + C().fcKwh(sold) + ' sold' : 'Half hours, days and weeks');
    }
    var car = charger(src, nowMs);
    if (car && !car.card) add('charger', 'Car charger', 'charger.html', car.say.replace(/\.$/, ''), car.tone);
    if (sem) {
      var oct = (st && st.octopus_sessions) || (src.status || {}).octopus_sessions, told = paidOnTop(oct, st, nowMs), most = busiest(src, nowMs);
      if (told) add('sessions', 'Paid on top', 'sessions.html', told.say, told.tone);
      add('flow', 'Power flow', 'flow.html', most ? 'The house used most around ' + most : 'Where the power is going, live');
    }
    var plug = hungriest(src, nowMs);
    if (plug) add('plugs', 'Plugs', 'plugs.html', plug);
    return out;
  }

  root.EnergyView = {
    tariff: tariff, head: head, notices: notices, backup: backup, stretches: stretches, readings: readings, cause: cause, causeSentence: causeSentence,
    power: power, coming: coming, money: money, own: own, ownPool: ownPool, source: source,
    dawn: dawn, planState: planState, steps: steps, planTotals: planTotals, leftOut: leftOut, unsaid: unsaid, charge: charge, why: why, level: level,
    battery: battery, solar: solar, against: against, history: history, usual: usual, weeks: weeks, sync: sync, charger: charger, doors: doors
  };
})(typeof window !== 'undefined' ? window : globalThis);
