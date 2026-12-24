/*
 * Filename:    flow-popups.js
 * Description: What Power flow's battery and grid windows say (3.67.0). Pure:
 *              SigenEnergyManager's status in, a list of plain-English lines
 *              out, so the node test can drive every sentence. The page
 *              (flow.html) only draws them. The sentence at its head is
 *              Energy's own (energy-view.js).
 *
 *              Written to the estate's notification rules: sentences, not
 *              key: value; every number with what it means; internal names
 *              translated, an unknown one shown in quotes rather than dropped;
 *              times as a person says them ("4pm", "6:58pm").
 *
 *              `was`: the reading is an old one, and this is when it came
 *              ("9:12am"). Nothing then says "now".
 * Author:      CliveS & Claude Opus 5.6
 * Date:        29-10-2026; 13-12-2026 (1.1, house time); 22-12-2026 (1.2,
 *              the battery at sunrise from the plan, and "not known yet" when
 *              only a sum without tonight's charge says it would run low);
 *              22-12-2026 (1.3, Octopus bookings by DashCalc.savingSessions,
 *              the rule Home and Energy use); 22-12-2026 (1.4, the modules by
 *              the rule Energy uses, a grid event and a storm in its words);
 *              24-12-2026 (1.5, an old reading with its time, under 50 W is
 *              at rest, the names of the other pages and the ways to them;
 *              after a power cut the end of the hold as the plan has it, the
 *              battery's health in Battery health's words)
 * Version:     1.5
 */
(function (root) {
  'use strict';

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function round(v, dp) { var f = Math.pow(10, dp || 0); return Math.round(v * f) / f; }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* Less than this is said not to flow, as on every page that shows a power. */
  var FLOWS_W = 50;

  /* 1.4 kW, 380 W */
  function power(w) {
    var a = Math.abs(w);
    if (a >= 1000) return round(a / 1000, a >= 10000 ? 0 : 1) + ' kW';
    return Math.round(a) + ' W';
  }
  /* 6.0 kWh, 14.9 kWh: one place always, as Home and Energy write it */
  function kwh(v) {
    return v.toFixed(1) + ' kWh';
  }
  function pence(p) { return round(p, 1) + 'p'; }
  function pounds(v) { return '£' + Math.abs(v).toFixed(2); }

  /* minutes after midnight -> "4pm", "6:58pm", "midnight", "noon" */
  function clock(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    if (mins === 0) return 'midnight';
    if (mins === 720) return 'noon';
    var h = Math.floor(mins / 60), m = mins % 60;
    var suffix = h < 12 ? 'am' : 'pm';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + (m ? ':' + (m < 10 ? '0' : '') + m : '') + suffix;
  }
  function hhmm(text) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(text || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];
  /* The house's wall clock at an instant (3.79.0): its date and minute of the
     day, from DashUI.serverNow, which knows the server's zone. These popups
     took both from the phone in the reader's hand, so from abroad a power cut
     at 6:58pm in the house read 8:58am, on the next day from Kiritimati.
     With no DashUI (or no zone from the plugin) the device's clock stands. */
  function houseAt(ms) {
    var ui = root.DashUI;
    if (ui && typeof ui.serverNow === 'function') {
      var p = ui.serverNow(ms), ymd = p.ymd.split('-').map(Number);
      return { y: ymd[0], m: ymd[1] - 1, d: ymd[2], min: p.min };
    }
    var dt = new Date(ms);
    return { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(),
             min: dt.getHours() * 60 + dt.getMinutes() };
  }
  function dayWords(ms, nowMs) {
    var d = houseAt(ms), n = houseAt(nowMs);
    var diff = Math.round((Date.UTC(d.y, d.m, d.d) - Date.UTC(n.y, n.m, n.d)) / 86400000);
    if (diff === 0) return 'today';
    if (diff === -1) return 'yesterday';
    if (diff === 1) return 'tomorrow';
    return d.d + ' ' + MONTHS[d.m] + (d.y !== n.y ? ' ' + d.y : '');
  }
  function timeOf(ms) { return clock(houseAt(ms).min); }
  /* "9:12am", "9:12am yesterday", "9:12am on 22 December" */
  function when(ms, nowMs) {
    var d = dayWords(ms, nowMs);
    return timeOf(ms) + (d === 'today' ? '' : (/\d/.test(d) ? ' on ' : ' ') + d);
  }
  function hoursWords(h) {
    if (h >= 48) return 'about ' + Math.round(h / 24) + ' days';
    if (h >= 2) return 'about ' + Math.round(h) + ' hours';
    if (h >= 1) return 'about an hour';
    var m = Math.max(5, Math.round(h * 60 / 5) * 5);
    return 'about ' + m + ' minutes';
  }
  function quoted(s) { return '"' + String(s) + '"'; }
  /* "19:00-20:00" -> "7pm to 8pm", as the Energy page writes it. */
  function eventTimes(s) { return root.EnergyWords ? root.EnergyWords.times(s) : String(s); }
  /* How far ahead the Grid pop-up lists Octopus events, as Energy's list does. */
  var EVENTS_AHEAD_MS = 8 * 24 * 3600 * 1000;

  /* The plugin's decision codes, said as what the battery is doing. */
  var DOING = {
    self_consumption: 'Running the house on its own',
    solar_overflow:   'Sending the spare solar out to the grid',
    start_import:     'Charging from the grid',
    stop_import:      'Just finishing a grid charge',
    schedule_import:  'Waiting to charge from the grid',
    start_export:     'Selling to the grid overnight',
    stop_export:      'Just finishing an export',
    vpp_export:       'Selling to the grid for a grid event',
    saving_session:   'Selling to the grid for a Saving Session',
    happy_hour_import: 'Charging from the grid in a free hour',
  };

  /* Minimum energy kept back in a power cut (DashCalc.BACKUP_RESERVE_PCT). */
  var RESERVE_PCT = 5;

  /* The battery at sunrise (F-027). SigenEnergyManager takes it from the plan
     ahead and says which it is. "no-charge" is a sum with tonight's charge
     left out, so only its yes is a verdict. An older one sends no basis, and
     its figure is the manager's own sum, which leaves out any charge still to
     come.
     dawn_viable is null when the manager has no verdict (SigenEnergyManager
     5.145.2). Only a real true may promise it will last (3.70.2). */
  function dawnLine(dec, dawn, cap) {
    var ms = Date.parse(dec.dawn_at || '');
    var at = isFinite(ms) ? timeOf(ms) : '';
    var comesUp = 'the sun comes up' + (at ? ' at ' + at : '');
    // A basis with no figure: there is no sum yet for the next sunrise.
    if (dawn === null) return { key: 'dawn', tone: '', text: 'How much will be left when ' + comesUp + ' is not known yet.' };
    var p = num(dec.soc_at_dawn_pct);
    if (p === null && cap) p = dawn / cap * 100;
    var amount = kwh(dawn) + (p === null ? '' : ' (' + Math.round(p) + '%)');
    var basis = dec.soc_at_dawn_basis;
    if (basis === 'no-charge') {
      var exact = dawn.toFixed(1) + ' kWh' + (p === null ? '' : ' (' + Math.round(p) + '%)');
      return { key: 'dawn', tone: '', text: dec.dawn_viable === true
        ? 'It should last until ' + comesUp + ' even without tonight\'s charge, with about ' + exact + ' left at dawn.'
        : 'How much will be left when ' + comesUp + ' is not known yet. Without tonight\'s charge it would be about ' + exact + '.' };
    }
    var charged = basis === 'plan' && dec.soc_at_dawn_after_charge === true;
    var tail = basis === 'plan' ? (charged ? ', after the 2am charge' : '')
      : ', not counting any charge still to come';
    var text;
    if (dec.dawn_viable === false) {
      // With the charge counted it can run low and still be full by sunrise,
      // so the two are two sentences.
      text = charged
        ? 'It is expected to run low before ' + comesUp + '. After the 2am charge it should have about ' + amount + ' at dawn.'
        : 'It is expected to run low before ' + comesUp + ', with about ' + amount + ' left at dawn' + tail + '.';
    } else if (dec.dawn_viable === true) {
      text = 'It should last until ' + comesUp + ', with about ' + amount + ' left at dawn' + tail + '.';
    } else {
      text = 'About ' + amount + ' is expected to be left at dawn' + (at ? ', ' + at : '') + tail + '.';
    }
    return { key: 'dawn', tone: dec.dawn_viable === false ? 'warn' : '', text: text };
  }

  /* The first line of a window on an old reading. */
  function oldLine(was) { return { key: 'was', tone: 'warn', text: 'No new reading has come since ' + was + '. This is how it stood then.' }; }

  /* ---- the battery ---------------------------------------------------- */
  /* `plan`: SigenEnergyManager's plan, where the page has one. */
  function batteryView(status, nowMs, was, plan, sunrise) {
    var s = status || {};
    var bat = s.battery || {}, dec = s.decision || {}, home = s.home || {}, day = s.today_summary || {};
    var soc = num(bat.soc_pct), cap = num(bat.capacity_kwh), w = num(bat.power_w);
    var lines = was ? [oldLine(was)] : [];
    var headline = soc === null ? 'Battery' : 'Battery ' + Math.round(soc) + '%';
    var sub = (soc !== null && cap) ? (soc / 100 * cap).toFixed(1) + ' of ' + kwh(cap) + ' stored' : '';

    // What it is doing, and how hard. Charging while it runs the house on
    // its own can only be the solar.
    // While the Flux controller holds the inverter the manager's decision
    // is not what is happening (3.74.0): it reads "self consumption" through
    // a 2am grid charge, which this then called the solar charging it.
    var flux = (root.DashUI && root.DashUI.fluxDoing) ? root.DashUI.fluxDoing(s) : null;
    var doing = flux ? flux.doing
      : (DOING[dec.action] || (dec.action ? 'The manager says ' + quoted(dec.action) : 'No word from the manager'));
    var flow = w === null ? ''
      : flux ? (w >= FLOWS_W ? ', taking ' + power(w) : w <= -FLOWS_W ? ', giving ' + power(w) : ', resting')
      : w >= FLOWS_W ? (dec.action === 'self_consumption' ? ', and the solar is charging it at ' : ', charging at ') + power(w)
      : w <= -FLOWS_W ? ', supplying ' + power(w) : ', resting';
    lines.push({ key: 'doing', text: doing + flow + '.' });

    // Will it last the night
    var dawn = num(dec.soc_at_dawn_kwh);
    // With no basis sent at all (an older plugin) only a figure makes a line.
    // While the plan waits (the mains off, a pause, a flood hold) the charge in this figure may not come: Battery plan's own words.
    if (sunrise && sunrise.lasts === 'unknown' && dec.soc_at_dawn_basis === 'plan') lines.push({ key: 'dawn', tone: '', text: sunrise.say });
    else if (dec.soc_at_dawn_basis || (dawn !== null && dec.soc_at_dawn_basis === undefined)) lines.push(dawnLine(dec, dawn, cap));

    // Backup time at the house's draw now
    var load = num(home.load_w);
    if (soc !== null && cap && load && load > 0) {
      var usable = Math.max(0, (soc - RESERVE_PCT) / 100 * cap);
      if (usable > 0) {
        var hrs = usable / (load / 1000);
        lines.push({ key: 'backup', tone: hrs < 2 ? 'warn' : '',
                     text: 'In a power cut it would run the house for ' + hoursWords(hrs) +
                           ' at the ' + power(load) + (was ? ' it was using then.' : ' it is using now.') });
      }
    }

    // Health, in the words of the page of that name
    var soh = num(bat.soh_pct), tmin = num(bat.temp_min_c), tmax = num(bat.temp_max_c);
    var bal = (bat.pack_balance || {}).verdict, modules = num(bat.pack_count);
    var health = [], balTone = '';
    if (soh !== null) health.push('Health ' + Math.round(soh) + '%' + (soh >= 98 ? ', as good as new' : soh >= 90 ? ', good' : soh >= 80 ? ', a little worn' : ', worn'));
    if (tmin !== null && tmax !== null) {
      var t = 'cells between ' + Math.round(tmin) + ' and ' + Math.round(tmax) + ' degrees';
      var said = bal && root.DashCalc ? root.DashCalc.packBalanceText(bat.pack_balance) : null;
      if (bal === 'even') t += (modules ? ', all ' + (modules === 4 ? 'four' : modules) + ' modules' : ', the modules') + ' evenly warm';
      else if (said) {
        var hot = bal === 'one_hot';
        t += ', one module ' + num(hot ? bat.pack_balance.hot_gap_c : bat.pack_balance.cold_gap_c).toFixed(1) + ' degrees ' + (hot ? 'warmer' : 'colder') + ' than the others';
        balTone = said.tone;
      } else if (bal && bal !== 'one_hot' && bal !== 'one_cold') { t += ', modules ' + quoted(bal); balTone = 'warn'; }
      health.push(t);
    }
    if (health.length) lines.push({ key: 'health', tone: balTone, text: health.join('; ') + '.' });

    // Today
    var ch = num(day.battery_charge_kwh), dis = num(day.battery_discharge_kwh);
    if (ch !== null && dis !== null) lines.push({ key: 'today', text: 'Today it has taken in ' + kwh(ch) + ' and given out ' + kwh(dis) + '.' });

    // Only when something unusual is going on
    var vpp = s.vpp || {}, storm = s.storm || {}, cut = s.power_cut || {}, held = Date.parse((plan || {}).noSaleUntil);
    if (cut.ongoing) lines.push({ key: 'cut', tone: 'bad', text: 'Power cut: the battery is running the house.' });
    // The plan knows when the hold ends, and that the sale at the peak waits for all of it: the sentence at the page's head.
    else if (held > nowMs) lines.push({ key: 'lockout', tone: 'warn', text: 'Nothing is sold until ' + timeOf(held) + ', after the power cut.' });
    else if (cut.lockout_active && cut.export_suppressed !== false) {
      var floor = num(cut.lockout_soc_floor);
      // SigenEnergyManager: export resumes early at the SOC floor, or once
      // today's solar can refill that reserve on its own.
      lines.push({ key: 'lockout', tone: 'warn',
                   text: 'After the recent power cut, selling is held off for a while as a precaution' +
                         (floor !== null ? ', until the battery reaches ' + Math.round(floor) + '% or the day\'s solar can refill it' : '') + '.' });
    }
    if (vpp.active) lines.push({ key: 'vpp', text: 'A grid event is on, and Axle has the battery' + (vpp.event_str ? ', ' + eventTimes(vpp.event_str) : '') + '.' });
    if (storm.level && storm.level !== 'none' && storm.level !== 'clear') {
      var release = num(storm.export_release_pct);
      lines.push({ key: 'storm', tone: 'warn',
                   text: 'Storm watch, ' + storm.level + ': charge is being kept back in case the power goes' +
                         (storm.export_suppressed ? (release !== null ? ', and nothing is sold below ' + Math.round(release) + '%' : ', and nothing is sold') : '') + '.' });
    }
    return { title: headline, sub: sub, lines: lines,
             links: [{ href: 'plan.html', text: 'Battery plan' }, { href: 'battery.html', text: 'Battery health' }] };
  }

  /* ---- tariff bands --------------------------------------------------- */
  /* SigenEnergyManager's names for the hours of a tariff, as the pages say them. */
  var RATES = { 'Off-peak': 'cheap rate', 'Peak': 'peak' };
  function rate(label) { return RATES[label] || String(label).toLowerCase() + ' rate'; }
  /* The band now, when it ends and what follows, from SigenEnergyManager's
     tiers ({label, p, current, windows:[{start, end, current}]}). */
  function bands(side) {
    var tiers = (side && side.tiers) || [];
    var now = null, end = null;
    tiers.forEach(function (t) {
      (t.windows || []).forEach(function (w) { if (w.current) { now = t; end = hhmm(w.end); } });
    });
    if (!now) return null;
    var next = null;
    tiers.forEach(function (t) {
      (t.windows || []).forEach(function (w) { if (hhmm(w.start) === end && t !== now) next = t; });
    });
    return { now: now, end: end, next: next };
  }
  function tierPrice(side, label) {
    var t = ((side && side.tiers) || []).filter(function (x) { return x.label === label; })[0];
    return t ? num(t.p) : null;
  }

  /* "2026-10-25 18:58 UTC — grid LOST (...)" -> ms */
  function eventTime(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) UTC/.exec(String(text || ''));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
  }
  function lastCut(events) {
    var list = events || [];
    for (var i = list.length - 1; i >= 0; i--) {
      if (/grid LOST/.test(list[i])) {
        var at = eventTime(list[i]);
        var back = null;
        for (var j = i + 1; j < list.length; j++) {
          var m = /grid RESTORED \(duration ([^)]+)\)/.exec(list[j]);
          if (m) { back = m[1]; break; }
        }
        return at === null ? null : { at: at, lasted: back };
      }
    }
    return null;
  }
  function durationWords(text) {
    var m = /^([\d.]+)\s*(s|m|min|h)$/.exec(String(text || '').trim());
    if (!m) return text ? quoted(text) : null;
    var v = Number(m[1]), u = m[2];
    var secs = u === 's' ? v : (u === 'h' ? v * 3600 : v * 60);
    if (secs < 90) return 'about a minute';
    if (secs < 3600) return 'about ' + Math.round(secs / 60) + ' minutes';
    var h = secs / 3600;
    return h < 1.5 ? 'about an hour' : 'about ' + round(h, h < 10 ? 1 : 0) + ' hours';
  }

  /* ---- the grid ------------------------------------------------------- */
  function gridView(status, nowMs, was) {
    var s = status || {};
    var grid = s.grid || {}, tariff = s.tariff || {}, econ = (s.economics || {}).today || {};
    var day = s.today_summary || {}, q = s.grid_quality || {}, cut = s.power_cut || {};
    var w = num(grid.power_w);
    var lines = was ? [oldLine(was)] : [];
    var title = cut.ongoing ? 'Power cut' : w === null ? 'Grid' : w >= FLOWS_W ? 'Buying ' + power(w) : w <= -FLOWS_W ? 'Selling ' + power(w) : 'Barely using the grid';

    // Price now and next
    var imp = tariff.import_side, exp = tariff.export_side;
    var b = bands(imp);
    if (b) {
      var sell = tierPrice(exp, b.now.label);
      var t = cap(rate(b.now.label)) + (was ? ' at ' + was : ' now') + ': ' + pence(num(b.now.p)) + ' a unit to buy' +
              (sell !== null ? ' and ' + pence(sell) + ' to sell' : '') + ', until ' + clock(b.end) + '.';
      lines.push({ key: 'price', tone: /peak/i.test(b.now.label) && !/off/i.test(b.now.label) ? 'warn' : '', text: t });
      if (b.next) {
        var sellNext = tierPrice(exp, b.next.label);
        lines.push({ key: 'next', text: 'Then ' + rate(b.next.label) + ': ' + pence(num(b.next.p)) + ' to buy' +
                                        (sellNext !== null ? ' and ' + pence(sellNext) + ' to sell' : '') + '.' });
      }
    } else if (num(imp && imp.now_p) !== null) {
      lines.push({ key: 'price', text: 'A unit ' + (was ? 'cost ' : 'costs ') + pence(num(imp.now_p)) + ' to buy ' + (was ? 'at ' + was : 'now') + '.' });
    }

    // Today, money and energy together
    var ic = num(econ.import_cost_gbp), er = num(econ.export_revenue_gbp);
    var ik = num(day.import_kwh), ek = num(day.export_kwh);
    if (ic !== null || ik !== null) {
      var bought = 'Today the house has bought ' + (ik !== null ? kwh(ik) : 'some electricity') + (ic !== null ? ' for ' + pounds(ic) : '');
      var sold = ek !== null && ek >= 0.05 ? ' and sold ' + kwh(ek) + (er !== null ? ' for ' + pounds(er) : '') : ' and sold nothing';
      lines.push({ key: 'today', text: bought + sold + '.' });
    }

    // Supply quality
    var v = num(q.voltage_v), hz = num(q.frequency_hz), vmin = num(q.statutory_min_v), vmax = num(q.statutory_max_v);
    if (v !== null) {
      v = round(v, 1);
      var inside = vmin === null || vmax === null || (v >= vmin && v <= vmax), said = root.DashCalc ? root.DashCalc.gridVoltageState(v, vmax, vmin) : null;
      var little = !inside && !!said && said.tone === 'warn', hzOut = hz !== null && Math.abs(hz - 50) > 0.5;      // a volt or two over is no fault: Energy's rule
      var vt = 'The supply is at ' + (inside ? Math.round(v) : v) + ' volts';
      if (vmin !== null && vmax !== null) vt += little ? ', a little over the legal limit of ' + Math.round(vmax) : (inside ? ', inside' : ', outside') + ' the legal ' + Math.round(vmin) + ' to ' + Math.round(vmax);
      if (hz !== null) vt += ', at ' + round(hz, 2) + ' hertz' + (hzOut ? ', which is outside the normal 49.5 to 50.5' : '');
      lines.push({ key: 'supply', tone: hzOut || (!inside && !little) ? 'bad' : little ? 'warn' : '', text: vt + '.' });
    }

    // Octopus events, by the rule Home and Energy use (DashCalc). This list had
    // its own: it said every free hour on offer was booked, and by its code word.
    // With no DashCalc it says nothing rather than something untrue.
    var calc = root.DashCalc;
    var events = calc && calc.savingSessions
      ? calc.savingSessions(s.octopus_sessions, nowMs, EVENTS_AHEAD_MS) : [];
    events.slice(0, 3).forEach(function (e) {
      var many = e.hours > 1;
      var kind = e.isHappyHour ? (many ? 'Free hours' : 'Free hour')
        : e.isTurnDown ? 'Saving Session (use less)'
        : e.direction === 'TURN_UP' ? 'Power Up (use more)'
        : quoted(e.direction || 'Octopus event');
      var text = kind + (e.live ? ' running until ' + timeOf(e.endMs) : ' ' + dayWords(e.startMs, nowMs) + ', ' + timeOf(e.startMs) + ' to ' + timeOf(e.endMs));
      lines.push({ key: 'session', tone: e.needsAttention ? 'warn' : '', text: text + ', ' + (e.joined ? '' : 'not ') + (e.isHappyHour ? 'booked.' : 'joined.') });
    });

    // Power cuts
    if (cut.ongoing) lines.push({ key: 'cut', tone: 'bad', text: 'The grid is down. The battery is running the house.' });
    else {
      var last = lastCut(cut.events);
      if (last) {
        var lasted = durationWords(last.lasted);
        lines.push({ key: 'lastcut', text: 'The last power cut was ' + dayWords(last.at, nowMs) + ' at ' + timeOf(last.at) +
                                            (lasted ? ' and lasted ' + lasted : '') + '.' });
      }
    }
    var paid = calc && calc.paidFrom ? calc.paidFrom(s.octopus_sessions, s.vpp) : null;
    return { title: title, sub: tariff.name || '', lines: lines,
             links: [{ href: 'money.html', text: 'Money' }, { href: 'battery.html', text: 'Battery health' }]
               .concat(paid && (paid.octopus || paid.axle) ? [{ href: 'sessions.html', text: 'Paid on top' }] : []) };
  }

  root.FlowPopups = { when: when, batteryView: batteryView, gridView: gridView,
                      _t: { clock: clock, power: power, kwh: kwh, bands: bands, lastCut: lastCut,
                            durationWords: durationWords, dayWords: dayWords, hoursWords: hoursWords } };
})(typeof window !== 'undefined' ? window : globalThis);
