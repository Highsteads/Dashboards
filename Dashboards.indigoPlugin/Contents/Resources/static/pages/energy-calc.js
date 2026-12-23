/* Filename:    energy-calc.js
 * Description: Shared, DOM-free calculations for the Energy and Cost pages.
 *              Both pages had their own copies of the formatters and window
 *              helpers, and the arithmetic that mattered most sat inline in a
 *              2000-line <script> where nothing could test it. Everything here
 *              is a pure function of its arguments so tests/test_energy_cost.mjs
 *              can drive it directly.
 * Author:      CliveS & Claude Opus 5 (v1.0); Claude Fable 5 (v1.1-1.2)
 * Date:        13-08-2026
 * Version:     1.12 (batteryPart: the one sentence for the battery's part of
 *              the day's saving, for the Energy and Cost pages, F-024);
 *              1.11 (computeDayFlows: the energy flow split half hour by
 *              half hour, F-026);
 *              1.10 (sessionRange and sessionEndTime in house time, with the
 *              date for a booking six or more days away, review 16-12-2026);
 *              1.9 (chargerBoostView + boost in chargerView — the car
 *              charger card's boost buttons, Dashboards 3.58.0)
 *              prior 1.8 (chargerModeButtons — the car charger card's mode
 *              buttons, Dashboards 3.57.0)
 *              prior 1.7 (chargerDevices + chargerView — the Energy page's car
 *              charger card, from the Zappi plugin, Dashboards 3.55.0)
 *              prior 1.6 (dayPattern + dayPatternCaption — the Energy page's
 *              "through the day" card, from SigenEnergyManager 5.122.0)
 *              prior 1.5 (savingSessions — ONE Octopus Saving Session decision
 *              for the Energy page's alert bar and the hub's energy card),
 *              1.4 (packBalanceText + gridFrequencyState), 1.3, 1.2, 1.1
 */

(function (root) {
  'use strict';

  /* Fallback only — the real figure arrives as battery.capacity_kwh from
     SigenEnergyManager v5.52.0. energy.html used to hardcode 35.04, which is
     this house's pack and nobody else's. */
  var DEFAULT_CAPACITY_KWH = 35.04;

  /* The inverter stops discharging here, so it is the floor for any
     "how long would the battery last" figure. An estimate, and the chip that
     shows it says so. */
  var BACKUP_RESERVE_PCT = 5;

  /* ── numbers ── */

  function num(v) {
    var n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  /* Watts, shown in the unit that suits the size. The old version always
     divided by 1000 and printed two decimals, so 30 W read "0.03 kW". */
  function fmtKw(w) {
    if (w === null || w === undefined || isNaN(Number(w))) return '—';
    var n = Number(w);
    var a = Math.abs(n);
    if (a < 1000) return Math.round(n) + ' W';
    if (a < 10000) return (n / 1000).toFixed(2) + ' kW';
    return (n / 1000).toFixed(1) + ' kW';
  }

  function fmtKwh(v, dp) {
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    return Number(v).toFixed(dp === undefined ? 1 : dp) + ' kWh';
  }

  /* U+2212 minus, not a hyphen — it aligns with the digits. */
  function gbp(v, opts) {
    opts = opts || {};
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    var n = Number(v);
    var a = Math.abs(n).toFixed(2);
    /* The sign is chosen after rounding: nought never carries one (F-071).
       A comma in the thousands, as every page writes money (F-075). */
    var sign = a === '0.00' ? '' : (n < 0 ? '−' : (opts.signed ? '+' : ''));
    return sign + '£' + a.replace(/\B(?=(\d{3})+\.)/g, ',');
  }

  function fmtPct(v, dp) {
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    return Number(v).toFixed(dp === undefined ? 1 : dp) + '%';
  }

  /* Pence per kWh. Whole pence hid a half-penny rate — a 12.5p rate printed
     as "13p" while the maths went on using 12.5. */
  function fmtPence(v) {
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    var n = Number(v);
    return (Math.abs(n * 100 - Math.round(n * 100)) < 1e-9 && n * 10 % 10 === 0)
      ? n.toFixed(0) : n.toFixed(2).replace(/0$/, '');
  }

  /* ── the battery's part of the day's saving (F-024) ──
     SigenEnergyManager counts what the battery holds now against what it held
     at midnight, and its saving includes that. An older one sends no such
     field and gets no words. Null means it could not be worked out, and then
     neither can the saving. The Cost page passes the name of its first part,
     which carries the battery. The Energy page passes nothing.
     Returns {state: 'none'|'unknown'|'partial'|'unpriced'|'more'|'less'|'same',
     words}. */
  function batteryPart(econ, firstHalf) {
    var v = econ ? econ.battery_change_gbp : undefined;
    if (v === undefined) return { state: 'none', words: '' };
    var kwh = typeof econ.battery_change_kwh === 'number' ? econ.battery_change_kwh : null;
    if (v === null) {
      // The kWh without the pounds: it is the price that is missing.
      if (kwh !== null) return { state: 'unpriced', words: 'The price is not known, so there is no figure for the saving.' };
      return { state: 'unknown', words: 'The change in the battery since midnight is not known, so there is no figure for the saving.' };
    }
    var down = v < 0;
    var money = '\u00a3' + Math.abs(v).toFixed(2);
    if (econ.solar_benefit_gbp === null) {
      // A known price with no saving: the meters were read late. Either way
      // there is no saving for the battery's part to be counted in.
      var late = econ.no_solar_cost_gbp != null;
      var only = late ? 'Only part of today was recorded, so there is no figure for the saving.' : '';
      var out = down || (v === 0 && kwh < 0);
      var held = firstHalf ? '' : (out ? 'From' : 'In') + ' the battery since midnight '
        + (out ? '\u2212' : '+') + money + (kwh === null ? '' : ', about ' + Math.abs(kwh).toFixed(1) + ' kWh');
      return { state: late ? 'partial' : 'unpriced',
               words: held && only ? held + '. ' + only : held || only };
    }
    // Under 0.05 kWh would print as "0.0 kWh more".
    if (Math.abs(v) < 0.005 || (kwh !== null && Math.abs(kwh) < 0.05)) return { state: 'same', words: 'The battery holds about what it did at midnight.' };
    var lead = down ? (firstHalf ? firstHalf + ' is after taking off ' : 'After taking off ')
      : (firstHalf ? firstHalf + ' counts ' : 'Counts ');
    var rest = kwh === null
      ? (down ? ' for what the battery is short of midnight\u2019s level.' : ' for what is in the battery beyond midnight\u2019s level.')
      : ' for the ' + Math.abs(kwh).toFixed(1) + ' kWh ' + (down ? 'less' : 'more') + ' in the battery than at midnight.';
    return { state: down ? 'less' : 'more', words: lead + money + rest };
  }

  /* ── today's energy allocation (the Sankey) ──
     Merit order for a self-consumption system: solar covers the house first,
     then charges the battery, then exports; the battery covers whatever the
     house still needs; the grid is last.

     Whatever a source cannot be matched to a sink is returned as `loss` rather
     than quietly dropped. The old version drew the SOLAR node at its full
     figure while its ribbons summed to less — about 1.9 kWh, 5.6%, invisible.
     It could also allocate more solar than was generated, because the battery
     charge was taken off `chg` without ever being capped at `pv`. */

  /* The seven ribbons: s = solar, b = battery out, g = grid in, to l = the
     house, b = battery in, g = grid out. */
  var RIBBONS = ['s2l', 's2b', 's2g', 'b2l', 'b2g', 'g2l', 'g2b'];

  /* `left` is what is still to be matched ({pv, imp, dis, home, chg, exp}).
     It is spent as the ribbons are drawn. */
  function meritOrder(left) {
    var r = {};
    function draw(name, from, to) {
      r[name] = Math.min(left[from], left[to]);
      left[from] -= r[name];
      left[to] -= r[name];
    }
    draw('s2l', 'pv', 'home'); draw('s2b', 'pv', 'chg'); draw('s2g', 'pv', 'exp');
    draw('b2l', 'dis', 'home'); draw('b2g', 'dis', 'exp');
    draw('g2l', 'imp', 'home'); draw('g2b', 'imp', 'chg');
    soldPower(r, left);
    return r;
  }

  /* The order above lets the battery (and the solar) cover the house before
     the grid is asked. On a tariff that sells at the peak the truth is the
     other way round for part of the day: the battery went to the grid and
     the grid fed the house. Left alone, that showed as import with nowhere
     to go ("losses") and export with no source ("the counters disagree"),
     on every such day (review 26-11-2026). Where import and export are both
     left over, move the matching amount across: it changes which ribbon
     carries the energy, never a total. */
  function soldPower(r, left) {
    ['b', 's'].forEach(function (from) {
      var x = Math.min(left.imp, left.exp, r[from + '2l']);
      if (x > 0) { r[from + '2l'] -= x; r[from + '2g'] += x; r.g2l += x; left.imp -= x; left.exp -= x; }
    });
  }

  /* The battery can run both ways within one half hour, which leaves some out
     and some in with nothing to join them: no ribbon runs from the battery to
     itself. So move it through one that does. First choice is solar: what was
     drawn as solar to the house went into the battery, and the battery fed the
     house. It is the choice nearest the inverter's own power readings, which
     for 10-Oct-2026 give about 11.5 kWh from the battery to the house. */
  var CYCLE_PATHS = [['s2l', 'b2l', 's2b'], ['g2l', 'b2l', 'g2b'], ['s2g', 'b2g', 's2b']];
  function cycledPower(r, left) {
    CYCLE_PATHS.forEach(function (p) {
      var x = Math.min(left.dis, left.chg, r[p[0]]);
      if (x > 0) { r[p[0]] -= x; r[p[1]] += x; r[p[2]] += x; left.dis -= x; left.chg -= x; }
    });
  }

  function dayTotals(s, chg, dis) {
    s = s || {};
    return {
      pv:   Math.max(0, s.pv_kwh     || 0),
      imp:  Math.max(0, s.import_kwh || 0),
      exp:  Math.max(0, s.export_kwh || 0),
      home: Math.max(0, s.home_kwh   || 0),
      chg:  Math.max(0, chg || 0),
      dis:  Math.max(0, dis || 0),
    };
  }

  function flowResult(t, r, left) {
    /* Supplied but not matched to a sink — conversion and round-trip losses. */
    var loss = left.pv + left.dis + left.imp;
    /* Consumed but not matched to a source. Should be ~0; a real figure here
       means the meters disagree, which is worth seeing rather than hiding. */
    var unmet = left.home + left.chg + left.exp;
    var out = {
      pv: t.pv, imp: t.imp, exp: t.exp, home: t.home, chg: t.chg, dis: t.dis,
      loss: loss, unmet: unmet,
      /* Both sides of the diagram now add up to the same number. */
      totalIn:  t.pv + t.dis + t.imp,
      totalOut: t.home + t.chg + t.exp + loss,
    };
    RIBBONS.forEach(function (k) { out[k] = r[k]; });
    return out;
  }

  function computeFlows(s, chg, dis) {
    var t = dayTotals(s, chg, dis);
    var left = { pv: t.pv, imp: t.imp, exp: t.exp, home: t.home, chg: t.chg, dis: t.dis };
    var r = meritOrder(left);
    return flowResult(t, r, left);
  }

  /* ── the same, half hour by half hour ──
     Splitting a whole day's totals at once gets a day wrong when the battery
     filled at noon and emptied at 5pm: 10-Oct-2026 showed 9.6 kWh lost and
     nothing from the battery to the house. So split each half hour, add the
     halves up, then settle what is left against the day's own counters, so
     every node still shows the counter's figure.

     The half hours must account for at least four fifths of the day's six
     counters (too few, or too many, both count against them). Below that the
     split would mostly be the day-level one under another name: just after
     midnight, after a long gap in the record, or with slots of another day.

     A half hour is filed under the day it ended. The one that ends a minute
     after midnight belongs to the day before. */
  var SLOT_MIN_AGREEMENT = 0.8;
  var SLOT_FIRST_END = '00:02';
  var SLOT_NODES = ['pv', 'imp', 'exp', 'home', 'chg', 'dis'];

  /* One history slot as totals, or null when it cannot be split. The battery's
     two figures come from the slot's own counters (SigenEnergyManager sends
     them from the version after 5.153.2), else from its change of level. */
  function slotTotals(slot, capacityKwh) {
    var pv = num(slot.pv_kwh), imp = num(slot.import_kwh),
        exp = num(slot.export_kwh), home = num(slot.home_kwh);
    if (pv === null || imp === null || exp === null || home === null) return null;
    var chg = num(slot.charge_kwh), dis = num(slot.discharge_kwh);
    if (chg === null || dis === null) {
      var a = num(slot.soc_start), b = num(slot.soc_end);
      if (a === null || b === null) return null;
      var moved = (b - a) / 100 * (capacityKwh || DEFAULT_CAPACITY_KWH);
      chg = Math.max(0, moved);
      dis = Math.max(0, -moved);
    }
    return dayTotals({ pv_kwh: pv, import_kwh: imp, export_kwh: exp, home_kwh: home }, chg, dis);
  }

  /* computeFlows' shape plus bySlot: true when the ribbons came from the half
     hours, false when they are the day-level best fit. `day` is the house's
     date, YYYY-MM-DD; only its half hours count. */
  function computeDayFlows(s, chg, dis, slots, day, capacityKwh) {
    var whole = computeFlows(s, chg, dis);
    whole.bySlot = false;
    s = s || {};
    /* A count that started part-way through the day cannot be shared out by
       half hours that cover all of it, and a counter that is missing is not
       a nought to settle against. */
    var known = [s.pv_kwh, s.import_kwh, s.export_kwh, s.home_kwh, chg, dis]
      .every(function (v) { return num(v) !== null; });
    if (!known || s.partial || !day) return whole;

    var t = dayTotals(s, chg, dis);
    var seen = { pv: 0, imp: 0, exp: 0, home: 0, chg: 0, dis: 0 };
    var r = {};
    RIBBONS.forEach(function (k) { r[k] = 0; });
    (Array.isArray(slots) ? slots : []).forEach(function (slot) {
      var end = String((slot && slot.t) || '');
      if (end.slice(0, 10) !== day || end.slice(11, 16) < SLOT_FIRST_END) return;
      var one = slotTotals(slot, capacityKwh);
      if (!one) return;
      SLOT_NODES.forEach(function (k) { seen[k] += one[k]; });
      var part = meritOrder(one);
      RIBBONS.forEach(function (k) { r[k] += part[k]; });
    });

    var total = 0, apart = 0;
    SLOT_NODES.forEach(function (k) { total += t[k]; apart += Math.abs(seen[k] - t[k]); });
    if (!(total > 0) || apart > total * (1 - SLOT_MIN_AGREEMENT) + 1e-9) return whole;

    /* Where the half hours add to more than a counter, shrink that node's
       ribbons to it. Then whatever each counter has left is shared out by the
       day-level order, so rounding between half hours is not called a loss. */
    var NODES = { pv: ['s2l', 's2b', 's2g'], dis: ['b2l', 'b2g'], imp: ['g2l', 'g2b'],
                  home: ['s2l', 'b2l', 'g2l'], chg: ['s2b', 'g2b'], exp: ['s2g', 'b2g'] };
    function used(node) { return NODES[node].reduce(function (sum, k) { return sum + r[k]; }, 0); }
    Object.keys(NODES).forEach(function (node) {
      var u = used(node);
      if (u > t[node]) NODES[node].forEach(function (k) { r[k] *= t[node] / u; });
    });
    var left = {};
    Object.keys(NODES).forEach(function (node) { left[node] = Math.max(0, t[node] - used(node)); });
    var rest = meritOrder(left);
    RIBBONS.forEach(function (k) { r[k] += rest[k]; });
    soldPower(r, left);
    cycledPower(r, left);

    var out = flowResult(t, r, left);
    out.bySlot = true;
    return out;
  }

  /* ── half-hourly supply/sink balance ──
     The old chart stacked Solar and Export on the positive side and Home and
     Import on the negative. Export is a SUBSET of solar (and of battery
     discharge), and import is a subset of what feeds home, so both stacks were
     inflated — on a live day, 34.4 kWh generated and 12.5 exported drew a
     positive stack reading nearly 47 kWh.

     Sources up, sinks down. Battery flow is the half hour's own charge and
     discharge, both of which can be more than nought. An older energy plugin
     or an old row has neither, and then it is the change of level, which
     nets one against the other and leaves out the losses. */
  function buildBalanceSeries(slots, capacityKwh) {
    var cap = capacityKwh || DEFAULT_CAPACITY_KWH;
    var out = { solar: [], batteryOut: [], gridIn: [],
                home: [], batteryIn: [], gridOut: [] };
    (slots || []).forEach(function (s) {
      s = s || {};                                 // a missing slot contributes zeros
      if (s.missing) {                             // an empty place (withGaps) is no reading
        Object.keys(out).forEach(function (k) { out[k].push(null); });
        return;
      }
      var chg = num(s.charge_kwh), dis = num(s.discharge_kwh);
      if (chg === null || dis === null) {
        var bat = 0;
        if (s.soc_start != null && s.soc_end != null) {
          bat = (s.soc_end - s.soc_start) / 100 * cap;   // + charging, − discharging
        }
        chg = bat > 0 ? bat : 0;
        dis = bat < 0 ? -bat : 0;
      }
      out.solar.push(s.pv_kwh || 0);
      out.batteryOut.push(dis);
      out.gridIn.push(s.import_kwh || 0);
      out.home.push(-(s.home_kwh || 0));
      out.batteryIn.push(chg ? -chg : 0);
      out.gridOut.push(-(s.export_kwh || 0));
    });
    return out;
  }

  /* ── half hours nothing was written for (F-039) ──
     A record runs from `start` to `t`. Where the next one starts more than ten
     minutes after the last one ended, what was used in between is in no bar:
     the chart gets an empty place for each half hour of it, and `gaps` says
     how long it was. An older plugin sends no start, and then a record is
     taken as half an hour. `at` reads a record's time as milliseconds. */
  var HALF_HOUR_MS = 1800000, GAP_MS = 600000;
  function withGaps(slots, at) {
    var out = [], gaps = [], last = null;
    (slots || []).forEach(function (s) {
      var end = s ? at(s.t) : NaN, start = s && s.start ? at(s.start) : end - HALF_HOUR_MS;
      if (last && start - last.end > GAP_MS) {
        var ms = start - last.end;
        gaps.push({ after: last.t, minutes: Math.round(ms / 60000) });
        for (var n = Math.max(1, Math.round(ms / HALF_HOUR_MS)); n > 0; n--) out.push({ missing: true });
      }
      out.push(s);
      if (isFinite(end)) last = { t: s.t, end: end };
    });
    return { slots: out, gaps: gaps };
  }

  /* ── SOC sparkline ──
     A null slot used to be read as 0, which dropped the trace to the floor and
     put a false "low 0%" in the caption. Nulls now break the line. */
  function socSeries(slots) {
    var pts = (slots || []).map(function (s) {
      return (s && s.soc_end != null && !isNaN(Number(s.soc_end)))
        ? Number(s.soc_end) : null;
    });
    var real = pts.filter(function (v) { return v !== null; });
    return {
      points: pts,
      min: real.length ? Math.min.apply(null, real) : null,
      max: real.length ? Math.max.apply(null, real) : null,
      count: real.length,
    };
  }

  /* The low and high for the sparkline's caption take in the level now: the
     series is finished half hours, so a falling battery read above its own
     low. A level that is missing is left out, never taken as nought. */
  function socRange(series, live) {
    var min = series.min, max = series.max;
    if (min !== null && typeof live === 'number' && isFinite(live)) {
      min = Math.min(min, live);
      max = Math.max(max, live);
    }
    return { min: min, max: max };
  }

  /* ── backup runtime ──
     How long the battery would hold the house up at the current draw. An
     estimate: the draw is a snapshot and solar is ignored. */
  function backupRuntime(socPct, homeW, capacityKwh, reservePct) {
    var cap = capacityKwh || DEFAULT_CAPACITY_KWH;
    var floor = (reservePct === undefined || reservePct === null)
      ? BACKUP_RESERVE_PCT : reservePct;
    if (socPct === null || socPct === undefined || isNaN(Number(socPct))) return null;
    if (homeW === null || homeW === undefined || !(Number(homeW) > 0)) return null;
    var usableKwh = Math.max(0, (Number(socPct) - floor) / 100 * cap);
    if (usableKwh <= 0) return null;
    var hours = usableKwh / (Number(homeW) / 1000);
    var label;
    if (hours >= 240)     label = '10+ days';
    else if (hours >= 48) label = (hours / 24).toFixed(1) + ' days';
    else if (hours >= 10) label = Math.round(hours) + ' hours';
    else if (hours >= 1)  label = hours.toFixed(1) + ' hours';
    else                  label = Math.max(5, Math.round(hours * 60 / 5) * 5) + ' minutes';
    return { hours: hours, label: label,
             state: hours >= 8 ? 'ok' : (hours >= 2 ? '' : 'warn') };
  }

  /* The day's average prices, in words: what each unit cost and earned, over
     the units that moved (F-074). Until something has been bought or sold there
     is no average: the manager sends its price bands averaged by the hour, and
     "average earned 11.82p" stood beside £0.00. */
  function dayAverages(t) {
    var moved = function (v) { return v != null && Math.abs(Number(v)) >= 0.005; };
    var parts = [];
    if (t && t.import_rate_p != null && moved(t.import_cost_gbp)) parts.push('verage paid today ' + fmtPence(t.import_rate_p) + 'p');
    if (t && t.export_rate_p != null && moved(t.export_revenue_gbp)) parts.push('verage earned ' + (parts.length ? '' : 'today ') + fmtPence(t.export_rate_p) + 'p');
    return parts.length ? 'A' + parts.join(', a') : '';
  }

  /* ── rolling windows ── */

  /* Noon-anchored so a clock change cannot slide the date. */
  function isoOffset(anchorMs, daysBack) {
    return new Date(anchorMs - daysBack * 86400000).toISOString().slice(0, 10);
  }

  function winSum(byDate, anchorMs, startBack, field) {
    var sum = 0, found = 0;
    for (var i = 0; i < 7; i++) {
      var rec = byDate.get(isoOffset(anchorMs, startBack + i));
      if (rec && rec[field] != null) { sum += rec[field]; found++; }
    }
    return { sum: sum, found: found };
  }

  /* What was used and what was bought over a week, of the days on which both
     are known: a day bought and not known to be used made a week look as if
     more had been bought than used. */
  function winShare(byDate, anchorMs, startBack) {
    var used = 0, bought = 0, found = 0;
    for (var i = 0; i < 7; i++) {
      var rec = byDate.get(isoOffset(anchorMs, startBack + i));
      if (!rec || rec.home_kwh == null || rec.grid_import_kwh == null || [].concat(rec.energy_unknown || []).indexOf('home') >= 0) continue;
      used += rec.home_kwh; bought += rec.grid_import_kwh; found++;
    }
    return { used: used, bought: bought, found: found };
  }

  /* Money over a 7-day window, valued at each day's own saved rates.

     `fallbackStandingP` matters more than it looks: 87 of the first 121 live
     history rows carry no elec_standing_p_day at all, and without a fallback
     those days billed at zero standing charge. Recent days carried ~62p, so
     the week-on-week comparison reported a bill rise that was nothing but the
     age of the data. */
  function winMoney(byDate, anchorMs, startBack, fallbackStandingP, fallbackUnitP, fallbackExportP) {
    var bill = 0, exp = 0, free = 0, found = 0, standingKnown = 0, rateKnown = 0, exportKnown = 0;
    for (var i = 0; i < 7; i++) {
      var rec = byDate.get(isoOffset(anchorMs, startBack + i));
      if (!rec) continue;
      found++;
      // A day that Octopus has settled carries its own cost and standing charge,
      // and the Totals use those too (F-064): the same week had two bills.
      var settled = rec.elec_unit_cost_gbp != null && !isNaN(Number(rec.elec_unit_cost_gbp));
      // A day missing its saved unit rate must not bill its import at £0 —
      // the same fault class the standing-charge fallback below already
      // fixed. Fall back to the latest known rate rather than pricing real
      // kWh as free.
      var rateP = rec.rate_today_p;
      if (rateP == null || isNaN(Number(rateP))) {
        rateP = (fallbackUnitP == null || isNaN(Number(fallbackUnitP)))
          ? 0 : Number(fallbackUnitP);
      } else {
        rateKnown++;
      }
      var unit = (rec.grid_import_kwh || 0) * Number(rateP) / 100;
      var stP  = rec.elec_standing_p_day;
      if (stP == null || isNaN(Number(stP))) {
        stP = (fallbackStandingP == null || isNaN(Number(fallbackStandingP)))
          ? 0 : Number(fallbackStandingP);
      } else {
        standingKnown++;
      }
      bill += settled ? Number(rec.elec_unit_cost_gbp) + (Number(rec.elec_standing_gbp) || 0) : unit + Number(stP) / 100;
      // Export gets the same fallback the import rate has: a day missing its
      // export rate used to be valued at zero, silently (v2.95.4).
      var exP = rec.export_rate_p;
      if (exP == null || isNaN(Number(exP))) {
        exP = (fallbackExportP == null || isNaN(Number(fallbackExportP))) ? 0 : Number(fallbackExportP);
      } else {
        exportKnown++;
      }
      exp  += (rec.grid_export_kwh || 0) * Number(exP) / 100;
      // A free hour's credit is on the day of the free hour (F-058). It is not
      // export, so it goes in the net only.
      free += Number(rec.free_credit_gbp) || 0;
    }
    /* Whole pennies first, so the net is the difference of what is shown. */
    bill = Number(bill.toFixed(2));
    exp = Number(exp.toFixed(2));
    return { bill: bill, exp: exp, free: Number(free.toFixed(2)),
             net: Number((exp - bill + Number(free.toFixed(2))).toFixed(2)),
             found: found, standingKnown: standingKnown, rateKnown: rateKnown,
             exportKnown: exportKnown };
  }

  /* Most recent export rate anywhere in the history: the fallback for a row
     that lacks one. */
  function latestExportP(records) {
    for (var i = (records || []).length - 1; i >= 0; i--) {
      var v = records[i] && records[i].export_rate_p;
      if (v != null && !isNaN(Number(v))) return Number(v);
    }
    return null;
  }

  /* Most recent standing charge anywhere in the history — the fallback for
     rows written before the plugin started freezing it per day. */
  function latestStandingP(records) {
    for (var i = (records || []).length - 1; i >= 0; i--) {
      var v = records[i] && records[i].elec_standing_p_day;
      if (v != null && !isNaN(Number(v))) return Number(v);
    }
    return null;
  }

  /* Most recent unit rate anywhere in the history — winMoney's fallback for
     days whose saved rate is missing (87 of the first 121 rows here). */
  function latestUnitP(records) {
    for (var i = (records || []).length - 1; i >= 0; i--) {
      var v = records[i] && records[i].rate_today_p;
      if (v != null && !isNaN(Number(v))) return Number(v);
    }
    return null;
  }

  /* Percentage change, or null when there is no honest comparison to make. */
  function pctDelta(cur, prev) {
    if (prev == null || cur == null || prev === 0) return null;
    var pct = ((cur - prev) / Math.abs(prev)) * 100;
    return isFinite(pct) ? pct : null;
  }

  /* ── self-sufficiency ──
     Share of what the house used that did NOT come off the grid. */
  function selfSufficiency(homeKwh, importKwh) {
    if (homeKwh == null || !(homeKwh > 0)) return null;
    return Math.max(0, Math.min(100, (homeKwh - (importKwh || 0)) / homeKwh * 100));
  }

  /* ── why self-sufficiency is low (v3.40.0) ──
     The figure counts every kWh off the grid against what the house used,
     which is the point of it. But on a tariff that fills the battery from
     the grid overnight, the grid can supply MORE than the house used in a
     day, and the figure reads 0% on a sunny afternoon — correct, and no use
     to anyone without the reason. Returns {short, long} words when a
     grid-charged battery explains a low figure, or null when it does not.
     ts: today_summary (home_kwh, import_kwh, battery_charge_kwh, self_suff). */
  function selfSuffReason(ts) {
    if (!ts) return null;
    var home = num(ts.home_kwh), imp = num(ts.import_kwh), chg = num(ts.battery_charge_kwh);
    var pct = ts.self_suff != null ? num(ts.self_suff) : selfSufficiency(home, imp);
    if (home == null || imp == null || chg == null || pct == null) return null;
    if (pct >= 50 || imp < 1 || chg < 1) return null;
    var r = function (v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ''); };
    if (imp >= home) {
      return { short: 'grid charged the battery',
               long: 'The grid supplied ' + r(imp) + ' kWh while the house used ' + r(home) +
                     ' kWh, because it also charged the battery. That energy runs the house later.' };
    }
    return { short: 'partly from charging the battery',
             long: 'Some of the ' + r(imp) + ' kWh from the grid charged the battery, to run the house later.' };
  }

  /* ── solar progress (v1.1): today's cumulative actual vs expected ──

     slots         /api/history slots (manager half-hours, local ISO `t`,
                   pv_kwh per slot) — any window; only today's rows are used
     hourly        the status payload's hourly_forecast dict {"HH:00": kWh},
                   bias-corrected; each bucket is the kWh generated DURING
                   that hour, so its cumulative point lands at the hour's END
     actualNowKwh  the authoritative running total (solar.actual_today_kwh) —
                   pins the line's last point at "now", since the current
                   half-hour slot hasn't been written yet
     nowMin        minutes since local midnight
     todayStr      "YYYY-MM-DD" local

     Returns {actual, expected (both [{m, kwh}]), expectedNow, deltaKwh,
     expectedTotal}. Malformed rows are skipped, never guessed at; a pinned
     total BEHIND the summed slots is ignored rather than drawing the line
     backwards. */
  function _interpCum(points, m) {
    if (!isFinite(m) || !points.length) return null;
    if (m <= points[0].m) return points[0].kwh;
    for (var i = 1; i < points.length; i++) {
      if (m <= points[i].m) {
        var a = points[i - 1], b = points[i];
        var f = (m - a.m) / Math.max(1, b.m - a.m);
        return Math.round((a.kwh + (b.kwh - a.kwh) * f) * 100) / 100;
      }
    }
    return points[points.length - 1].kwh;
  }

  function buildSolarProgress(slots, hourly, actualNowKwh, nowMin, todayStr) {
    var r2 = function (v) { return Math.round(v * 100) / 100; };

    var actual = [{ m: 0, kwh: 0 }];
    var cum = 0;
    (Array.isArray(slots) ? slots : []).forEach(function (s) {
      if (!s || typeof s.t !== 'string' || s.t.slice(0, 10) !== todayStr) return;
      var hh = Number(s.t.slice(11, 13));
      var mm = Number(s.t.slice(14, 16));
      var kwh = num(s.pv_kwh);
      if (!isFinite(hh) || !isFinite(mm) || kwh === null) return;
      cum += kwh;
      actual.push({ m: hh * 60 + mm, kwh: r2(cum) });
    });
    var pinned = num(actualNowKwh);
    if (pinned !== null && isFinite(nowMin)) {
      var last = actual[actual.length - 1];
      if (nowMin >= last.m && pinned >= last.kwh) {
        actual.push({ m: nowMin, kwh: r2(pinned) });
      }
    }

    var expected = [{ m: 0, kwh: 0 }];
    var ecum = 0;
    Object.keys(hourly || {}).map(function (k) {
      return { h: Number(String(k).slice(0, 2)), kwh: num(hourly[k]) };
    }).filter(function (x) {
      return isFinite(x.h) && x.h >= 0 && x.h <= 23 && x.kwh !== null;
    }).sort(function (a, b) { return a.h - b.h; })
      .forEach(function (x) {
        ecum += x.kwh;
        expected.push({ m: (x.h + 1) * 60, kwh: r2(ecum) });
      });

    var expectedNow = _interpCum(expected, nowMin);
    var deltaKwh = (pinned !== null && expectedNow !== null)
      ? r2(pinned - expectedNow) : null;
    return { actual: actual, expected: expected, expectedNow: expectedNow,
             deltaKwh: deltaKwh, expectedTotal: r2(ecum) };
  }

  /* Forecast accuracy is historical mean absolute percentage error, not a
     statistical confidence interval.  The range is therefore deliberately
     labelled "typical" in the UI, and bounded so one thin data point cannot
     draw either a misleadingly precise or uselessly huge band. */
  function solarTypicalRange(expected, mapePct) {
    var e = num(expected), mape = num(mapePct);
    if (e === null || e < 0 || mape === null || mape < 0) return null;
    var fraction = Math.max(0.05, Math.min(0.50, mape / 100));
    return {
      fraction: fraction,
      low: Math.max(0, Math.round(e * (1 - fraction) * 100) / 100),
      high: Math.round(e * (1 + fraction) * 100) / 100,
    };
  }

  /* A forecast in kWh: one decimal under 10, where a whole number is a
     quarter out on a winter day, else a whole number. null when unknown. */
  function fcKwh(v) {
    var n = num(v);
    if (n === null) return null;
    var r = Math.round(n * 10) / 10;
    return r < 10 ? r.toFixed(1) : String(Math.round(n));
  }

  /* ── grid events ──
     The plugin logs two lines a power cut, in UTC. This gives one line a cut,
     newest first, in the house's time (`zone`, else the device's). A line it
     cannot read is shown as it is. */
  var GRID_LINE = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d) UTC \S+ grid (LOST|RESTORED)(?: \(duration ([\d.]+) ?(s|min|h)\))?/;

  function zoneParts(ms, zone) {
    var d = new Date(ms);
    if (zone) {
      try {
        var p = {};
        new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23',
          year: 'numeric', month: 'numeric', day: 'numeric',
          hour: 'numeric', minute: 'numeric' }).formatToParts(d)
          .forEach(function (x) { p[x.type] = Number(x.value); });
        return { y: p.year, m: p.month - 1, d: p.day, h: p.hour, min: p.minute };
      } catch (e) { /* a zone this browser does not know */ }
    }
    return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(),
             h: d.getHours(), min: d.getMinutes() };
  }

  function outageWords(seconds) {
    if (seconds < 90) return 'about a minute';
    var mins = Math.round(seconds / 60);
    if (mins < 60) return 'about ' + mins + ' minutes';
    mins = Math.round(seconds / 600) * 10;
    var h = Math.floor(mins / 60), m = mins % 60;
    return 'about ' + h + (h === 1 ? ' hour' : ' hours') + (m ? ' ' + m + ' minutes' : '');
  }

  function gridEventLines(events, ongoing, zone, nowMs) {
    var thisYear = zoneParts(nowMs, zone).y;
    function when(ms) {
      var p = zoneParts(ms, zone);
      return WEEKDAYS[new Date(Date.UTC(p.y, p.m, p.d)).getUTCDay()] + ' ' + p.d + ' '
        + MONTHS_SHORT[p.m] + (p.y === thisYear ? '' : ' ' + p.y) + ', '
        + (p.h % 12 || 12) + ':' + (p.min < 10 ? '0' : '') + p.min + (p.h < 12 ? 'am' : 'pm');
    }
    var out = [], lostAt = null;
    function unfinished(tail) {
      if (lostAt !== null) out.push(when(lostAt) + ': power cut, ' + tail);
      lostAt = null;
    }
    (Array.isArray(events) ? events : []).forEach(function (line) {
      var g = GRID_LINE.exec(String(line));
      if (!g) { out.push(String(line)); return; }
      var ms = Date.UTC(+g[1], +g[2] - 1, +g[3], +g[4], +g[5]);
      if (g[6] === 'LOST') {
        unfinished('length not recorded');
        lostAt = ms;
        return;
      }
      var long = g[7] ? outageWords(Number(g[7]) * { s: 1, min: 60, h: 3600 }[g[8]]) : null;
      if (lostAt !== null) {
        unfinished(long ? 'back after ' + long : 'length not recorded');
      } else {
        out.push(when(ms) + ': power back' + (long ? ' after ' + long : ', length not recorded'));
      }
    });
    unfinished(ongoing ? 'still off' : 'length not recorded');
    return out.reverse();
  }

  /* ── solar hours (v1.3): the stacked hourly chart's row model ──

     Marries the available sources into one 24-row model, shared by the
     Energy page's full chart and the hub's compact one:
       stringHours  solarStringHours `hours` — null for an hour with no
                    per-string samples, else [kWh x4], each array's share
       siteHours    solarStringHours `site` — the hour's height: what the
                    meter went up by. It beats the arrays' sum, and covers
                    the hours the strings cannot
       slots        /api/history half-hour slots — LAST resort, for an
                    install with no SQL Logger (where the endpoint has
                    nothing to read). A slot's stamp is its END, so its
                    energy is attributed by MIDPOINT (stamp − 15 min): a
                    half-slot skew beats dropping the hour
       hourly       hourly_forecast {"HH:00": kWh}
     Returns {rows: [{h, mode: past|current|future, parts, total, forecast}],
     won, played} — won/played count COMPLETED daylight hours only (an hour
     still running can't have lost yet, and dark hours where both sides are
     ~0 prove nothing either way). A past hour with no data at all keeps
     total null: the chart shows the gap rather than a fabricated zero. */
  function buildSolarHours(stringHours, siteHours, slots, hourly, nowMin, todayStr) {
    var r2 = function (v) { return Math.round(v * 100) / 100; };
    var nowHour = Math.floor((isFinite(nowMin) ? nowMin : 0) / 60);

    var siteHour = {};
    (Array.isArray(slots) ? slots : []).forEach(function (s) {
      if (!s || typeof s.t !== 'string' || s.t.slice(0, 10) !== todayStr) return;
      var hh = Number(s.t.slice(11, 13));
      var mm = Number(s.t.slice(14, 16));
      var kwh = num(s.pv_kwh);
      if (!isFinite(hh) || !isFinite(mm) || kwh === null) return;
      var mid = Math.max(0, hh * 60 + mm - 15);
      var bucket = Math.floor(mid / 60);
      siteHour[bucket] = (siteHour[bucket] || 0) + kwh;
    });

    var rows = [], won = 0, played = 0;
    for (var h = 0; h < 24; h++) {
      var key = String(h).padStart(2, '0') + ':00';
      var forecast = num((hourly || {})[key]);
      forecast = forecast === null ? 0 : r2(forecast);
      var mode = h < nowHour ? 'past' : (h === nowHour ? 'current' : 'future');
      var parts = null, total = null;
      if (mode !== 'future') {
        var sh = (Array.isArray(stringHours) ? stringHours[h] : null);
        var site = (Array.isArray(siteHours) ? num(siteHours[h]) : null);
        if (Array.isArray(sh) && sh.length === 4) {
          parts = sh.map(function (v) { var n = num(v); return n === null ? 0 : n; });
          total = r2(parts.reduce(function (a, b) { return a + b; }, 0));
        }
        if (site !== null) {
          total = r2(site);
        } else if (total === null && siteHour[h] != null) {
          total = r2(siteHour[h]);
        }
      }
      if (mode === 'past' && total !== null && (forecast > 0.05 || total > 0.05)) {
        played++;
        // Level means within a tenth, and never more than 0.05 kWh.
        if (total >= forecast - Math.min(0.05, 0.1 * forecast) - 1e-9) won++;
      }
      rows.push({ h: h, mode: mode, parts: parts, total: total, forecast: forecast });
    }
    return { rows: rows, won: won, played: played };
  }

  /* ── battery pack balance (v1.4) ──────────────────────────────────────
     Turns SigenEnergyManager's pack_balance block into the sentence the
     card shows. The inverter publishes no per-pack registers, so the plugin
     infers the shape from max/min/mean across N identical packs; this only
     words the verdict.

     Returns {text, tone} or null when there is nothing honest to say —
     never "packs healthy" off a reading that could not be taken. */
  function packBalanceText(bal) {
    if (!bal || !bal.verdict) return null;
    var spread = num(bal.spread_c);
    var s = spread === null ? '' : spread.toFixed(1) + '°C apart';
    if (bal.verdict === 'one_hot') {
      var hot = num(bal.hot_gap_c);
      if (hot === null) return null;              // a verdict without its figure says nothing
      return { text: 'One pack ' + hot.toFixed(1) + '°C above the others',
               tone: hot >= 6 ? 'warn' : '' };
    }
    if (bal.verdict === 'one_cold') {
      var cold = num(bal.cold_gap_c);
      if (cold === null) return null;
      return { text: 'One pack ' + cold.toFixed(1) + '°C below the others',
               tone: cold >= 6 ? 'warn' : '' };
    }
    if (bal.verdict !== 'even') return null;      // an unknown verdict is not "good"
    return { text: s ? 'Evenly matched · ' + s : 'Evenly matched', tone: 'good' };
  }

  /* Grid frequency against the 50 Hz nominal. The band is the UK statutory
     operating range (49.5–50.5) with the normal band at ±0.2; outside that
     the grid is under real stress, which is when a VPP event turns up. */
  function gridFrequencyState(hz) {
    var f = num(hz);
    if (f === null || f <= 0) return null;
    var off = f - 50;
    var tone = Math.abs(off) <= 0.2 ? 'good' : (Math.abs(off) <= 0.5 ? 'warn' : 'bad');
    return { hz: f, offset: Math.round(off * 100) / 100, tone: tone,
             text: f.toFixed(2) + ' Hz' };
  }

  /* ── grid voltage (v1.5) ──────────────────────────────────────────────
     The UK statutory range is 230 V +10%/-6% = 216.2 to 253.0. Above the
     ceiling an inverter must curtail or disconnect, so this is an export-
     revenue reading, not a curiosity — and the cause is the DNO's network.
     Limits come from the payload rather than being hardcoded here, since
     they are not the same everywhere.
     Up to 3 V over is amber and not red. In a fortnight of December 2026 it
     went over on 13 days of 15, by 2.7 V at the most, at night with nothing
     sold as well as in the evening sale, and the sale never fell for it. */
  var OVER_A_LITTLE_V = 3;
  function gridVoltageState(v, maxV, minV) {
    var volts = num(v);
    if (volts === null || volts <= 0) return null;
    volts = Math.round(volts * 10) / 10;            // as it is shown: 253.0 is never "over the 253 V limit"
    var hi = num(maxV), lo = num(minV);
    if (hi === null) hi = 253.0;
    if (lo === null) lo = 216.2;
    var tone = 'good', note = 'normal';
    if (volts > hi + OVER_A_LITTLE_V) { tone = 'bad'; note = 'well over the ' + hi.toFixed(0) + ' V limit, so selling may stop'; }
    else if (volts > hi) { tone = 'warn'; note = 'a little over the ' + hi.toFixed(0) + ' V limit'; }
    else if (volts > hi - 3) { tone = 'warn'; note = 'close to the ' + hi.toFixed(0) + ' V limit'; }
    else if (volts < lo) { tone = 'bad'; note = 'below the statutory minimum'; }
    return { volts: volts, tone: tone, note: note,
             headroom: Math.round((hi - volts) * 100) / 100 };
  }

  /* ── Octopus Saving Sessions ────────────────────────────────────────────
     ONE decision, shared by the Energy page's alert bar and the hub's energy
     card. They present it differently and must never decide it differently:
     an intent expressed in two places drifts, and this estate has paid for that
     more than once.

     Reads `octopus_sessions.upcoming` (SigenEnergyManager 5.108.0), NOT
     `windows`. `windows` is the list the battery is DRIVEN from, so the plugin
     filters it to JOINED turn-downs and happy hours — an un-joined session is
     absent from it, and a reader built on it is silent in the one case worth
     shouting about.

     The fallback to `windows` covers an older plugin. Every row there is joined
     by construction, so labelling them joined cannot invent a false "opted in":
     the degraded mode LOSES the not-opted-in warning rather than getting it wrong.

     Returns [] when there is nothing to say. An empty list means "no session
     within a day", NOT "the feed is healthy" — `octopus_sessions` carries no
     health field, so neither caller may render "none announced" from it. */

  /* 800 Octopoints = GBP 1, i.e. one point is an eighth of a penny. Confirmed
     against the account 03-Sep-2026: a session paying 120 points settled at 15p. */
  var OCTOPOINTS_PER_PENNY = 8;
  var SS_TURN_DOWN  = 'TURN_DOWN';
  var SS_HAPPY_HOUR = 'WEEKEND_HAPPY_HOUR';
  /* A session six days out is real but it is not news. Live always shows. */
  var SS_LOOKAHEAD_MS = 24 * 3600 * 1000;
  /* A booked free hour shows from the moment it is booked: it is electricity to
     plan the house around, not an alert (CliveS, 03-Oct-2026 asked for a day
     earlier than the rest, 48 hours; 26-Nov-2026 asked for as soon as booked).
     Octopus announces on a Thursday for the weekend, so 8 days covers every
     booking that can exist. */
  var SS_HAPPY_LOOKAHEAD_MS = 8 * 24 * 3600 * 1000;

  /* "18:00-19:00", with a weekday in front when it is not today, and the date
     too when it is six or more days away, so a booking a week ahead cannot
     read as today's ("Sun 20 Dec 13:00-14:00"). Shared so the hub and the
     Energy page render the identical string. In the house's time when the
     plugin has said what zone it is in (review 16-12-2026: Flow showed the
     same booking in house time, these in the device's), else the viewer's
     clock and locale as before. */
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DATE_FROM_DAYS = 6;
  function houseClock(ms) {
    var ui = root.DashUI;
    if (!ui || typeof ui.serverNow !== 'function') return null;
    try {
      var p = ui.serverNow(ms);
      if (!p || !p.known) return null;
      var ymd = String(p.ymd).split('-').map(Number);
      return { y: ymd[0], m: ymd[1] - 1, d: ymd[2], min: p.min };
    } catch (e) { return null; }
  }
  function houseHm(h) {
    var hh = Math.floor(h.min / 60), mm = h.min % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  /* A Date to read words from, on the house's clock (F-198). */
  function houseDate(ms) {
    var ui = root.DashUI;
    return ui && typeof ui.houseDate === 'function' ? ui.houseDate(ms) : new Date(ms);
  }
  /* ' 2026' on a date from another year than the house's now (F-199). */
  function yearTail(ms, nowMs) {
    var y = houseDate(ms).getFullYear();
    var ui = root.DashUI;
    if (ui && typeof ui.yearTail === 'function') return ui.yearTail(y, nowMs);
    return y === new Date(nowMs == null ? Date.now() : nowMs).getFullYear() ? '' : ' ' + y;
  }
  function sessionRange(startMs, endMs, nowMs) {
    var hs = houseClock(startMs), he = houseClock(endMs), hn = houseClock(nowMs);
    if (hs && he && hn) {
      var days = Math.round((Date.UTC(hs.y, hs.m, hs.d) - Date.UTC(hn.y, hn.m, hn.d)) / 86400000);
      var wd = WEEKDAYS[new Date(Date.UTC(hs.y, hs.m, hs.d)).getUTCDay()];
      var dayH = days === 0 ? ''
        : wd + (days >= DATE_FROM_DAYS ? ' ' + hs.d + ' ' + MONTHS_SHORT[hs.m] : '') + ' ';
      return dayH + houseHm(hs) + '-' + houseHm(he);
    }
    function t(ms) {
      return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    }
    var sameDay = new Date(startMs).toDateString() === new Date(nowMs).toDateString();
    var a = new Date(startMs), b = new Date(nowMs);
    var far = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate())
      - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000) >= DATE_FROM_DAYS;
    var day = sameDay ? ''
      : new Date(startMs).toLocaleDateString('en-GB', far ? { weekday: 'short', day: 'numeric', month: 'short' }
                                                     : { weekday: 'short' }) + ' ';
    return day + t(startMs) + '-' + t(endMs);
  }

  function sessionEndTime(endMs) {
    var he = houseClock(endMs);
    if (he) return houseHm(he);
    return new Date(endMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  function savingSessions(oct, nowMs, lookaheadMs) {
    var ahead = lookaheadMs || SS_LOOKAHEAD_MS;
    var rows = (oct && oct.upcoming) || null;
    if (!rows) {
      rows = ((oct && oct.windows) || []).map(function (w) {
        var c = {}, k;
        for (k in w) { if (Object.prototype.hasOwnProperty.call(w, k)) c[k] = w[k]; }
        c.joined = true;
        return c;
      });
    }
    var out = [], i;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      var start = Date.parse(r.start), end = Date.parse(r.end);
      /* A row the plugin cached up to an hour ago can already be over, so the
         clock is re-checked here rather than trusting the cache to be fresh. */
      if (!isFinite(start) || !isFinite(end) || end <= nowMs) continue;
      var live = start <= nowMs;
      /* Beyond the lookahead is decided after the sort, so a booked free hour
         that runs on from one inside it is not cut off mid-stretch. */
      var reach = (r.direction === SS_HAPPY_HOUR && !lookaheadMs)
                  ? SS_HAPPY_LOOKAHEAD_MS : ahead;
      var beyond = !live && start - nowMs > reach;
      /* An unbooked free hour is left out (CliveS, 26-Sep-2026): only the hours
         that are booked are worth a line. Octopus offers several a Sunday and the
         plugin books the ones the battery can use, so "not booked" beside each of
         the rest was a list of decisions already made, not news. */
      if (r.direction === SS_HAPPY_HOUR && !r.joined) continue;
      out.push({
        id: r.id,
        startMs: start,
        endMs: end,
        live: live,
        joined: !!r.joined,
        beyond: beyond,
        direction: r.direction || null,
        /* A turn-down is the only one the battery earns by exporting into. */
        isTurnDown: r.direction === SS_TURN_DOWN,
        isHappyHour: r.direction === SS_HAPPY_HOUR,
        /* A direction neither page has heard of is carried through rather than
           dropped, so a new session type surfaces instead of vanishing. */
        isKnown: r.direction === SS_TURN_DOWN || r.direction === SS_HAPPY_HOUR
                 || r.direction === 'TURN_UP',
        points: Number(r.points) || 0,
        pence: (Number(r.points) || 0) / OCTOPOINTS_PER_PENNY,
        /* Wanting attention: an announced turn-down nobody has opted into earns
           nothing at all. A Happy Hour is BOOKED and booking spends a scarce
           token, so not having booked one is a decision, never a fault. */
        needsAttention: r.direction === SS_TURN_DOWN && !r.joined,
      });
    }
    out.sort(function (a, b) { return a.startMs - b.startMs; });
    /* A booked free hour that starts exactly where a kept row ends is the same
       stretch of free electricity, so it stays even past the lookahead. Without
       this, 11:00-12:00 tomorrow showed while the booked 12:00-13:00 was cut,
       because the second hour began 24h20m ahead (CliveS, 03-Oct-2026). */
    out = out.filter(function (r, i) {
      if (!r.beyond) return true;
      var prev = i > 0 ? out[i - 1] : null;
      if (prev && !prev._cut && prev.isHappyHour && r.isHappyHour && r.startMs === prev.endMs) return true;
      r._cut = true;
      return false;
    });
    /* Back-to-back booked free hours are one stretch of free electricity, so
       they become one row: "Free hours 13:00-15:00" (CliveS, 26-Sep-2026 — the
       hub shows only the soonest row and so showed only the first hour).
       `hours` says how many were joined; a single hour stays hours: 1. */
    var merged = [];
    out.forEach(function (r) {
      r.hours = 1;
      var prev = merged[merged.length - 1];
      if (prev && prev.isHappyHour && r.isHappyHour && r.startMs === prev.endMs) {
        prev.endMs = r.endMs;
        prev.hours += 1;
        prev.live = prev.live || r.live;
        return;
      }
      merged.push(r);
    });
    return merged;
  }

  /* ── The Octopus sessions card (v3.49.0) ────────────────────────────────
     CliveS, 26-Sep-2026: "show all the details it can", and keep showing the
     money Octopus owes for a free hour until it is paid. SigenEnergyManager
     5.116.0 publishes three things for it under octopus_sessions:
       history            every joined event with Octopus's OWN result;
       points_balance /
       token_balance      the balances, verbatim (null = not reported);
       free_hour_credits  one row per Sunday: what is owed and whether it is paid.
     Everything below turns those into words; the page only lays them out.
     Money is never shown as raw points (8 points = 1p): "256 points" reads
     like far more than 32p. */

  function penceWords(p) {
    var n = Math.round(Number(p));
    if (!isFinite(n)) return '\u2014';
    return Math.abs(n) < 100 ? n + 'p' : '\u00a3' + (n / 100).toFixed(2);
  }

  /* "6 kWh", "15.2 kWh": a whole number without the ".0". */
  function kwhWords(v) {
    var n = num(v);
    if (n == null) return '\u2014';
    var r = Math.round(n * 10) / 10;
    return (r === Math.round(r) ? r.toFixed(0) : r.toFixed(1)) + ' kWh';
  }

  /* ── how the house uses electricity through each kind of day (v1.6) ──
     SigenEnergyManager 5.122.0 publishes, per group of days, 48 half-hourly
     kWh the plan uses (`kwh`) and the everyday pattern at the same total
     (`everyday_kwh`). The page shows hours, and says in words where the day
     differs, so the numbers arrive with what they mean. */

  /* A difference smaller than this, in an hour, is not worth a sentence. */
  var PATTERN_HOUR_NOTICE_KWH = 0.1;
  /* ...and a whole stretch smaller than this is not either. */
  var PATTERN_BLOCK_NOTICE_KWH = 0.3;

  function _hourly(slots) {
    var out = [];
    for (var h = 0; h < 24; h++) {
      var a = num(slots && slots[2 * h]), b = num(slots && slots[2 * h + 1]);
      out.push(a == null || b == null ? null : Math.round((a + b) * 100) / 100);
    }
    return out;
  }

  /* The biggest run of consecutive hours where `diff` has `sign`, by total. */
  function _biggestBlock(diff, sign) {
    var best = null, start = null, sum = 0;
    for (var h = 0; h <= 24; h++) {
      var d = h < 24 && diff[h] != null ? diff[h] * sign : null;
      if (d != null && d >= PATTERN_HOUR_NOTICE_KWH) {
        if (start == null) { start = h; sum = 0; }
        sum += d;
      } else if (start != null) {
        if (sum >= PATTERN_BLOCK_NOTICE_KWH && (!best || sum > best.kwh)) {
          best = { from: start, to: h, kwh: Math.round(sum * 100) / 100 };
        }
        start = null;
      }
    }
    return best;
  }

  /* {hours, everyday, total, more, less} for one group from the payload, or
     null when the group is not usable. `more`/`less` are {from, to, kwh}
     (hours, `to` exclusive) or null. */
  function dayPattern(group) {
    if (!group || !group.kwh || group.kwh.length !== 48) return null;
    var hours = _hourly(group.kwh);
    var everyday = _hourly(group.everyday_kwh || []);
    var diff = hours.map(function (v, h) {
      return v == null || everyday[h] == null ? null : v - everyday[h];
    });
    return {
      hours: hours, everyday: everyday, total: num(group.total_kwh),
      more: group.own_pattern ? _biggestBlock(diff, 1) : null,
      less: group.own_pattern ? _biggestBlock(diff, -1) : null,
    };
  }

  /* "2pm", "noon", "midnight" — an hour as a person says it. */
  function hourWords(h) {
    h = ((Number(h) % 24) + 24) % 24;
    if (h === 0) return 'midnight';
    if (h === 12) return 'noon';
    return (h % 12) + (h < 12 ? 'am' : 'pm');
  }

  /* The sentence under the chart. */
  function dayPatternCaption(group, payload) {
    var p = dayPattern(group);
    if (!p) return '';
    if (payload && payload.away) {
      return 'The house is marked as empty, so every day is planned from the ' +
             'empty-house pattern.';
    }
    var many = (group.weekdays || []).length > 1;
    var noun = many ? 'of those days' : group.label;
    var total = kwhWords(p.total);
    if (!group.own_pattern) {
      return group.label + ' are planned at about ' + total + ' a day, from the everyday ' +
             'pattern for now: ' + (group.days_used || 0) + ' whole ' + noun +
             ' recorded, ' + (group.min_days || 6) + ' needed for their own.';
    }
    var weeks = Math.round((num(payload && payload.window_days) || 126) / 7);
    var text = group.label + ' are planned at about ' + total + ' a day.';
    var span = function (b) { return 'between ' + hourWords(b.from) + ' and ' + hourWords(b.to); };
    if (p.more && p.less) {
      text += ' Compared with the everyday pattern, more of it goes ' + span(p.more) +
              ', and less ' + span(p.less) + '.';
    } else if (p.more) {
      text += ' Compared with the everyday pattern, more of it goes ' + span(p.more) + '.';
    } else if (p.less) {
      text += ' Compared with the everyday pattern, less of it goes ' + span(p.less) + '.';
    } else {
      text += ' It runs much like the everyday pattern.';
    }
    return text + ' Worked out from ' + group.days_used + ' ' + noun +
           ' over the last ' + weeks + ' weeks.';
  }

  /* Octopus reports a Power Down's usage as NET import: negative is export. */
  function netKwhWords(v) {
    var n = num(v);
    if (n == null) return '\u2014';
    if (Math.abs(n) < 0.05) return 'none';
    return kwhWords(Math.abs(n)) + (n < 0 ? ' out' : ' in');
  }

  function dayWords(ms, nowMs) {
    return houseDate(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + yearTail(ms, nowMs);
  }

  function clock(ms) {
    return houseDate(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  function sessionKind(direction) {
    if (direction === SS_TURN_DOWN) return 'Power Down';
    if (direction === SS_HAPPY_HOUR) return 'Free hour';
    if (direction === 'TURN_UP') return 'Power Up';
    return 'Session "' + String(direction) + '"';
  }

  /* One row per joined event, newest first, from Octopus's own record. */
  function sessionHistoryRows(history, nowMs) {
    var out = [];
    (history || []).forEach(function (r) {
      var start = Date.parse(r.start), end = Date.parse(r.end);
      if (!isFinite(start) || !isFinite(end)) return;
      var free = r.direction === SS_HAPPY_HOUR;
      var result, cls = '';
      if (end > nowMs || r.status === 'UPCOMING') { result = start <= nowMs ? 'Running now' : 'Coming up'; }
      else if (r.results === 'SUCCESS') { result = free ? 'Used' : 'Won'; cls = 'good'; }
      else if (r.results === 'PARTIAL_SUCCESS') { result = 'Part won'; cls = 'good'; }
      else if (r.results === 'FAIL') { result = 'Missed'; }
      else { result = 'Being scored'; }
      var scored = Date.parse(r.results_set_at);
      out.push({
        when: houseDate(start).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + yearTail(start, nowMs)
              + ' ' + clock(start) + '-' + clock(end),
        kind: sessionKind(r.direction),
        result: result, cls: cls,
        scored: isFinite(scored) ? 'scored ' + houseDate(scored).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + yearTail(scored, nowMs) : '',
        usual: free ? '' : netKwhWords(r.baseline_kwh),
        actual: free ? '' : netKwhWords(r.consumption_kwh),
        counted: free ? '' : (num(r.energy_delta_kwh) == null ? '\u2014' : kwhWords(r.energy_delta_kwh)),
        /* A free hour pays nothing here: its money is the credit on the bill,
           which the free-hour list above tracks. */
        reward: free ? '' : (num(r.pence) != null && r.pence > 0) ? penceWords(r.pence)
              : (num(r.points) != null ? penceWords(r.points / OCTOPOINTS_PER_PENNY) : '\u2014'),
        co2: num(r.co2_g) != null ? Math.round(r.co2_g) + ' g CO\u2082' : '',
      });
    });
    return out;
  }

  function octopusSummary(oct) {
    oct = oct || {};
    var tokens = num(oct.token_balance), points = num(oct.points_balance);
    // An hour still being measured is OPEN too, with nothing yet known to be
    // owed. Left out, the card read "Nothing, every free hour is settled"
    // while one was still being worked out.
    var owed = 0, open = 0, unknown = 0;
    (oct.free_hour_credits || []).forEach(function (c) {
      if (['measuring', 'awaiting', 'late', 'short'].indexOf(c.state) < 0) return;
      open += 1;
      if (num(c.owed_p) != null) owed += c.owed_p; else unknown += 1;
    });
    return {
      tokens: tokens,
      hoursLeft: tokens == null ? null : Math.floor(tokens / 2),
      pointsText: points == null ? '\u2014' : penceWords(points / OCTOPOINTS_PER_PENNY),
      points: points,
      owedP: owed, openClaims: open, unknownClaims: unknown,
    };
  }
  /* [figure, line under it] for what Octopus owes for free hours. */
  function owedWords(sum) {
    sum = sum || {};
    if (!sum.openClaims) return ['Nothing', 'every free hour is settled'];
    if (sum.unknownClaims && !sum.owedP) return ['Being worked out', 'waiting for the meter reading'];
    return [penceWords(sum.owedP) + (sum.unknownClaims ? ' and more being worked out' : ''),
            'waiting for Octopus to credit it'];
  }

  /* One line per Sunday with booked free hours: what Octopus owes and whether
     it has paid. `cls` is '' | 'good' | 'warn'. */
  function freeHourCreditLines(rows, nowMs) {
    var out = [];
    (rows || []).forEach(function (c) {
      var p = (c.date || '').split('-').map(Number);
      // Noon on that day in the house, so a reader far away gets the same day.
      var ui = root.DashUI;
      var dayMs = p.length !== 3 ? NaN : ui && typeof ui.serverTime === 'function'
        ? ui.serverTime(c.date + ' 12:00') : new Date(p[0], p[1] - 1, p[2], 12).getTime();
      var head = isFinite(dayMs) ? dayWords(dayMs, nowMs) : c.date;
      var spans = (c.windows && c.windows.length) ? c.windows : [{ start: c.start, end: c.end }];
      var times = spans.map(function (w) {
        var s = Date.parse(w.start), e = Date.parse(w.end);
        return isFinite(s) && isFinite(e) ? clock(s) + '-' + clock(e) : '';
      }).filter(Boolean);
      if (times.length) head += ', ' + times.join(' and ');
      var rates = (c.rate_p || []).map(Number).filter(isFinite);
      var rate = rates.length === 1 ? rates[0].toFixed(1) + 'p' : 'the rates at the time';
      var used = num(c.kwh) != null
        ? 'The free hours used ' + kwhWords(c.kwh) + ' at ' + rate
          + ', so Octopus owes ' + penceWords(c.expected_p) + '.' : '';
      var estimate = c.kwh_source === 'inverter'
        ? ' That is our own reading; Octopus\u2019s meter reading replaces it in a day or two.' : '';
      var text, cls = '';
      var days = num(c.days_waiting) || 0;
      if (c.state === 'measuring') {
        text = 'Waiting for the reading of what the free hours used.';
      } else if (c.state === 'nothing_due') {
        text = 'No grid electricity was used, so nothing is owed.';
      } else if (c.state === 'paid') {
        var last = (c.credits || []).slice(-1)[0];
        var when = last ? Date.parse(last.posted) : NaN;
        text = 'Octopus has paid ' + penceWords(c.paid_p)
             + (isFinite(when) ? ' (on ' + dayWords(when, nowMs) + ')' : '')
             + ', which is what the free hours were worth.';
        cls = 'good';
      } else if (c.state === 'short') {
        text = used + ' Octopus has paid ' + penceWords(c.paid_p) + ', so '
             + penceWords(c.owed_p) + ' is still owed.';
        cls = 'warn';
      } else if (c.state === 'late') {
        text = used + ' Still not paid after ' + days + ' days.' + estimate;
        cls = 'warn';
      } else {
        text = used + ' Not paid yet' + (days > 0 ? ', ' + days + (days === 1 ? ' day' : ' days') + ' so far' : '') + '.' + estimate;
      }
      var others = (c.other_credits || []).map(function (o) {
        var t = Date.parse(o.posted);
        return penceWords(o.amount_p) + (isFinite(t) ? ' on ' + houseDate(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + yearTail(t, nowMs) : '')
             + (o.title ? ' (' + o.title + ')' : '');
      });
      out.push({ head: head, text: text, cls: cls, state: c.state,
                 others: others.length && c.state !== 'paid'
                   ? 'Other credits on the account since then: ' + others.join(', ') + '.' : '' });
    });
    return out;
  }

  /* Tomorrow's unit price and its change from today, for the Energy and Cost
     tariff rows. Octopus publishes tomorrow's price late in the afternoon, so
     tomorrow_p is null for most of every day: that must read "not published
     yet" (the old rows printed "TBDp") and must CLEAR yesterday's change, which
     used to stay on screen overnight beside a price that did not exist. */
  function tomorrowPrice(todayP, tomorrowP) {
    var t = num(tomorrowP), d = num(todayP);
    if (t == null) return { text: 'not published yet', delta: '', cls: '' };
    var out = { text: t.toFixed(2) + 'p', delta: '', cls: '' };
    if (d == null) return out;
    var diff = t - d;
    if (Math.abs(diff) < 0.05) return out;
    if (diff > 0) { out.delta = 'up ' + diff.toFixed(1) + 'p'; out.cls = 'tmrw-up'; }
    else { out.delta = 'down ' + (-diff).toFixed(1) + 'p'; out.cls = 'tmrw-down'; }
    return out;
  }

  /* ── car charger (v1.7, Dashboards 3.55.0) ──
     The Zappi plugin (com.clives.indigoplugin.zappi) writes one device per
     charger. These turn that device into what the Energy page shows. The
     device's own `status` line is the headline: the plugin owns that wording,
     so the page never words the same fact a second way. Everything else is
     withheld when the charger is not reachable or its last report is old —
     a device state is a last known value, and a stale "Charging 7 kW" is
     worse than a dash. */

  var CHARGER_PLUGIN = 'com.clives.indigoplugin.zappi';
  var CHARGER_STALE_MS = 10 * 60 * 1000;   // the plugin checks at least once a minute
  var PLUG_WORDS = { unplugged: 'Unplugged', connected: 'Plugged in', waiting: 'Waiting for the car',
                     ready: 'Ready to charge', charging: 'Charging', fault: 'Fault' };
  var CHARGE_WORDS = { paused: 'paused', charging: 'charging', boosting: 'boosting', complete: 'charge complete' };
  var MODE_WORDS = { fast: 'Fast', eco: 'Eco', ecoPlus: 'Eco+', stopped: 'Stopped' };
  var MODE_SUBS = { fast: 'full power', eco: 'surplus, topped up', ecoPlus: 'surplus only', stopped: 'not charging' };

  function chargerDevices(devices) {
    return (devices || []).filter(function (d) {
      return d && d.pluginId === CHARGER_PLUGIN && d.deviceTypeId === 'zappi' && d.enabled !== false;
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  }

  /* The v2 API can hand a custom bool back as the STRING "False", which is
     truthy — compare as text. */
  function stateTrue(v) {
    return v === true || String(v).toLowerCase() === 'true';
  }

  /* 'YYYY-MM-DD HH:MM:SS' in the Indigo server's local time -> ms, or null. */
  function localStamp(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(text || '').trim());
    if (!m) return null;
    // In the SERVER's zone where the page can tell (3.73.4): abroad, the
    // charger always read "No recent report".
    if (typeof DashUI !== 'undefined' && DashUI && DashUI.serverTime) {
      var t = DashUI.serverTime(m[0]);
      return isNaN(t) ? null : t;
    }
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
  }

  function words(map, key) {
    if (key === undefined || key === null || key === '') return '—';
    return map[key] || ('"' + key + '"');     // a value added later shows, never vanishes
  }

  function chargerView(dev, nowMs) {
    var st = (dev && dev.states) || {};
    var view = { id: dev && dev.id, name: (dev && dev.name) || 'Car charger',
                 headline: String(st.status || '—'), tone: '', note: '', tiles: [], live: false,
                 mode: st.mode,
                 // Zappi plugin 1.1+ reports a boost; before that the states are absent.
                 boost: { known: st.boostActive !== undefined, active: stateTrue(st.boostActive),
                          kwh: num(st.boostKwh) } };
    var err = String((dev && dev.errorState) || '');
    var reported = localStamp(st.lastReport);
    var age = reported === null ? null : (nowMs - reported);

    if (err || !stateTrue(st.online)) {
      view.tone = 'warn';
      view.headline = err === 'login refused' ? 'myenergi refused the login'
                                              : 'Not reachable through myenergi';
      view.note = 'The readings are held back until the charger answers again.';
      return view;
    }
    if (age === null || age > CHARGER_STALE_MS) {
      view.tone = 'warn';
      view.headline = 'No recent report from the charger';
      view.note = age === null ? 'It has not reported a time yet.'
                               : 'The last report was ' + Math.round(age / 60000) + ' minutes ago, so the readings are held back.';
      return view;
    }

    view.live = true;
    var plug = st.plugState, mode = st.mode, guard = st.guardState;
    view.plugged = plug !== undefined && plug !== 'unplugged' && plug !== 'unknown';
    // MEASURED 28-09-2026: a boost set with no car reads Boosting, so charging
    // also needs a car on the end of the lead.
    var plugged = plug !== undefined && plug !== 'unplugged' && plug !== 'unknown';
    var charging = plugged && (st.chargeState === 'charging' || st.chargeState === 'boosting');
    var watts = num(st.chargePowerW);
    var session = num(st.sessionKwh);

    view.tiles.push({ lab: 'Car', val: words(PLUG_WORDS, plug),
                      sub: plug === 'unplugged' ? 'nothing connected' : words(CHARGE_WORDS, st.chargeState),
                      cls: plug === 'fault' ? 'warn' : (charging ? 'good' : '') });
    view.tiles.push({ lab: 'Mode', val: words(MODE_WORDS, mode),
                      sub: guard === 'paused' ? 'held while the battery sells' : (MODE_SUBS[mode] || ''), cls: '' });
    view.tiles.push({ lab: 'Into the car', val: (charging && watts) ? fmtKw(watts) : 'Not charging',
                      sub: 'charging power', cls: (charging && watts) ? 'good' : '' });
    view.tiles.push({ lab: 'This session', val: session === null ? '—' : fmtKwh(session),
                      sub: 'charge added', cls: '' });

    // The plugin's export guard, in the words of what it is about: whether the
    // house battery is selling, and what that means for the car (F-011). It read
    // "Export guard: Watching", which told nobody anything. "exporting" is a sale
    // with nothing to hold: no car, Fast, a boost, or a mode chosen meanwhile.
    var g = { lab: 'House battery', val: '—', sub: '', cls: '', says: true };
    if (guard === 'paused') {
      g.val = 'Selling'; g.cls = 'warn';
      g.sub = 'the car waits' + (st.guardPausedFrom ? ', then back to ' + words(MODE_WORDS, st.guardPausedFrom) : ' until that ends');
    } else if (guard === 'arming') {
      g.val = 'Selling'; g.sub = 'the car is about to wait';
    } else if (guard === 'exporting') {
      g.val = 'Selling'; g.sub = plugged ? 'the car is not held back' : 'no car to hold back';
    } else if (guard === 'watching') {
      g.val = 'Not selling'; g.sub = 'the car is not held back'; g.cls = 'good';
    } else if (guard === 'unknown') {
      g.val = 'No reading'; g.sub = 'it may be selling'; g.cls = 'warn';
    } else if (guard === 'off') {
      g.val = 'Not watched'; g.sub = 'a sale does not hold the car back';
    } else {
      g.val = words({}, guard);
    }
    view.tiles.push(g);
    if (view.boost.active) {
      view.tiles.push({ lab: 'Boost', val: view.boost.kwh ? view.boost.kwh + ' kWh' : 'Set',
                        sub: 'at full power', cls: 'good' });
    }

    if (plug === 'fault') { view.tone = 'warn'; view.note = 'The charger is reporting a fault. The myenergi app has the detail.'; }
    else if (guard === 'paused') { view.tone = 'warn'; view.note = 'The house battery is selling to the grid, so the charger is stopped until that ends.'; }
    else if (charging) { view.tone = 'good'; }
    return view;
  }

  /* Mode buttons (v1.8, Dashboards 3.57.0). `pending` is what the page last
     asked for, {mode, sentAt}; the charger's own mode state is the only proof
     it happened, so a press stays "sending" until the device reports that
     mode or CHARGER_CONFIRM_MS passes, and then says it was not confirmed
     rather than pretending. Buttons are off while the readings are withheld:
     a mode cannot be judged, or safely changed, blind. */
  var CHARGER_MODES = [['fast', 'Fast'], ['eco', 'Eco'], ['ecoPlus', 'Eco+'], ['stopped', 'Stopped']];
  var CHARGER_CONFIRM_MS = 45 * 1000;

  function chargerModeButtons(view, pending, nowMs) {
    var waiting = !!(pending && pending.mode && view.mode !== pending.mode
                     && nowMs - pending.sentAt < CHARGER_CONFIRM_MS);
    var lapsed = !!(pending && pending.mode && view.mode !== pending.mode && !waiting);
    var label = function (m) { for (var i = 0; i < CHARGER_MODES.length; i++) if (CHARGER_MODES[i][0] === m) return CHARGER_MODES[i][1]; return m; };
    var buttons = CHARGER_MODES.map(function (m) {
      return { mode: m[0], label: m[1],
               current: view.mode === m[0],
               busy: waiting && pending.mode === m[0],
               disabled: !view.live || waiting || view.mode === m[0] };
    });
    var note = '';
    if (waiting) note = 'Asking the charger for ' + label(pending.mode) + '…';
    else if (lapsed && view.live) note = 'The charger has not confirmed ' + label(pending.mode) + '. It may not have heard; try again.';
    return { buttons: buttons, note: note, waiting: waiting };
  }

  /* Boost buttons (v1.9, Dashboards 3.58.0). A boost only runs in Eco or
     Eco+. `pending` = {action: 'start'|'stop', kwh, sentAt}; the Zappi plugin's
     boostActive / boostKwh states are the proof (measured: they move within
     about 6 s of the command). With a Zappi plugin too old to report a boost,
     the press is shown as sent, never as confirmed. */
  var CHARGER_BOOST_KWH = [5, 10, 20];

  function chargerBoostView(view, pending, nowMs) {
    var b = view.boost || { known: false, active: false, kwh: null };
    var inEco = view.mode === 'eco' || view.mode === 'ecoPlus';
    var confirmed = pending && pending.action && b.known &&
      (pending.action === 'stop' ? !b.active : (b.active && b.kwh === pending.kwh));
    var fresh = !!(pending && pending.action && nowMs - pending.sentAt < CHARGER_CONFIRM_MS);
    var waiting = fresh && b.known && !confirmed;
    var out = { active: b.active, kwh: b.kwh, waiting: waiting, note: '',
                chips: [], stop: { show: b.active || (waiting && pending.action === 'stop'), disabled: !view.live || waiting,
                                   busy: waiting && pending.action === 'stop' } };
    CHARGER_BOOST_KWH.forEach(function (k) {
      out.chips.push({ kwh: k, label: k + ' kWh',
                       busy: waiting && pending.action === 'start' && pending.kwh === k,
                       disabled: !view.live || !inEco || waiting || b.active });
    });
    if (!view.live) return out;
    if (waiting) out.note = pending.action === 'stop' ? 'Stopping the boost…' : 'Asking for a ' + pending.kwh + ' kWh boost…';
    else if (fresh && !b.known) out.note = 'Sent. This Zappi plugin cannot report a boost, so check the charger.';
    else if (pending && pending.action && !confirmed && b.known)
      out.note = 'The charger has not confirmed the ' + (pending.action === 'stop' ? 'stop' : 'boost') + '. Try again.';
    else if (b.active && view.plugged) out.note = 'Boosting ' + (b.kwh ? b.kwh + ' kWh ' : '') + 'at full power, whatever the sun is doing.';
    else if (b.active) out.note = 'A ' + (b.kwh ? b.kwh + ' kWh ' : '') + 'boost is set. No car is plugged in.';
    else if (!inEco) out.note = 'A boost works in Eco or Eco+.';
    return out;
  }

  /* ── the inverter's daily totals and the day they belong to ──
     SigenEnergyManager 5.150.26 writes dailyFiguresDate (London, YYYY-MM-DD)
     beside the six daily kWh states. After a night the inverter could not be
     read, the six still hold yesterday's totals, so a page must not show them
     as today's. Absent or empty means an older plugin: behave as before. */
  var DAILY_FIGURE_KEYS = ['pvDailyKwh', 'homeDailyKwh', 'gridDailyImportKwh',
    'gridDailyExportKwh', 'batteryDailyChargeKwh', 'batteryDailyDischargeKwh'];

  function londonDate(now) {
    var d = (now && typeof now.getTime === 'function') ? now : new Date();
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }

  function dailyFiguresAreToday(states, now) {
    var d = states ? states.dailyFiguresDate : null;
    if (d === undefined || d === null || d === '') return true;
    return String(d) === londonDate(now);
  }

  /* The states as they are, or, when the totals are from another day, a copy
     with the six set to null so every page's missing-figure handling applies. */
  function dailyStates(states, now) {
    if (!states || dailyFiguresAreToday(states, now)) return states;
    var out = {}, k;
    for (k in states) out[k] = states[k];
    for (var i = 0; i < DAILY_FIGURE_KEYS.length; i++) out[DAILY_FIGURE_KEYS[i]] = null;
    return out;
  }

  var API = {
    DEFAULT_CAPACITY_KWH: DEFAULT_CAPACITY_KWH,
    BACKUP_RESERVE_PCT: BACKUP_RESERVE_PCT,
    londonDate: londonDate, dailyFiguresAreToday: dailyFiguresAreToday, dailyStates: dailyStates,
    num: num, fmtKw: fmtKw, fmtKwh: fmtKwh, gbp: gbp,
    fmtPct: fmtPct, fmtPence: fmtPence,
    tomorrowPrice: tomorrowPrice,
    computeFlows: computeFlows, computeDayFlows: computeDayFlows,
    batteryPart: batteryPart,
    buildBalanceSeries: buildBalanceSeries, withGaps: withGaps,
    socSeries: socSeries,
    socRange: socRange,
    backupRuntime: backupRuntime,
    isoOffset: isoOffset, winSum: winSum, winShare: winShare, winMoney: winMoney, dayAverages: dayAverages,
    latestStandingP: latestStandingP, latestUnitP: latestUnitP, latestExportP: latestExportP, pctDelta: pctDelta,
    selfSufficiency: selfSufficiency,
    selfSuffReason: selfSuffReason,
    buildSolarProgress: buildSolarProgress,
    solarTypicalRange: solarTypicalRange,
    buildSolarHours: buildSolarHours,
    gridEventLines: gridEventLines,
    fcKwh: fcKwh,
    packBalanceText: packBalanceText,
    gridFrequencyState: gridFrequencyState,
    gridVoltageState: gridVoltageState,
    savingSessions: savingSessions,
    sessionRange: sessionRange,
    penceWords: penceWords, kwhWords: kwhWords, netKwhWords: netKwhWords,
    sessionHistoryRows: sessionHistoryRows, octopusSummary: octopusSummary, owedWords: owedWords,
    freeHourCreditLines: freeHourCreditLines,
    dayPattern: dayPattern, dayPatternCaption: dayPatternCaption, hourWords: hourWords,
    sessionEndTime: sessionEndTime,
    OCTOPOINTS_PER_PENNY: OCTOPOINTS_PER_PENNY,
    chargerDevices: chargerDevices, chargerView: chargerView,
    chargerModeButtons: chargerModeButtons, CHARGER_MODES: CHARGER_MODES,
    CHARGER_CONFIRM_MS: CHARGER_CONFIRM_MS,
    chargerBoostView: chargerBoostView, CHARGER_BOOST_KWH: CHARGER_BOOST_KWH,
    CHARGER_STALE_MS: CHARGER_STALE_MS,
  };

  root.DashCalc = API;
  if (typeof globalThis !== 'undefined') globalThis.DashCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
