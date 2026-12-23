/* Filename: heating-history.js
 * Description: A radiator's own page (heating.html?zone=): the frame it stands
 *              in, its chart with one sentence of the same numbers, and what
 *              changed and why. What it says of the radiator itself is
 *              heating-view.js, its card the shared controls.
 *              The chart library (205 KB) is fetched here and only here, so
 *              the Heating page itself never loads it (F-051).
 * Author: CliveS & Codex GPT-6, Claude Opus 5.6
 * Date: 23-12-2026
 * Version: 2.0 (the new look: the card with its buttons, the timetable, every radiator one press away)
 */
(function (root) {
  'use strict';
  const number = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  /* Every time here is the house's, whatever clock the reader's phone keeps
     (F-198), and said as "7:21pm" (F-200), on the graph's scale as well. */
  const house = t => root.DashUI && root.DashUI.houseDate ? root.DashUI.houseDate(t * 1000) : new Date(t * 1000);
  const pad = n => String(n).padStart(2, '0');
  const said = t => {
    const d = house(t), h = d.getHours(), m = d.getMinutes();
    if (!m && h % 12 === 0) return h ? 'noon' : 'midnight';
    return (h % 12 || 12) + (m ? ':' + pad(m) : '') + (h < 12 ? 'am' : 'pm');
  };
  const day = (t, weekday) => house(t).toLocaleDateString('en-GB', Object.assign({day:'numeric', month:'long'}, weekday ? {weekday:'long'} : {}));
  const stamp = t => said(t) + ' on ' + day(t);
  const between = (a, b) => (day(a) === day(b) ? said(a) : stamp(a)) + ' to ' + stamp(b);
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const lasting = minutes => [Math.floor(minutes / 60) && plural(Math.floor(minutes / 60), 'hour'), minutes % 60 && plural(minutes % 60, 'minute')]
    .filter(Boolean).join(' ') || 'no time';

  /* The controller's own words, as a person would say them (F-134). Whatever
     it does not know is shown as it came.
     "Schedule step" is what it says of every change without a reason of its
     own: seven in ten of a real week's were the end of a hold, or a degree
     less in mild weather, and no step at all. The timetable stands beside
     these words, so it is asked. plan: HeatingView.planned at that time, and
     without one the controller's word is taken. */
  function sayReason(text, target, plan) {
    const r = String(text == null ? '' : text), step = /^Schedule step (up|down)$/.exec(r);
    if (step && plan && Math.abs(plan.temp - target) > 0.25) return 'Its timetable says ' + root.DashTile.temp.whole(plan.temp);
    if (step && plan && plan.temp === plan.was) return 'Back to its timetable';
    if (step) return 'Its timetable went ' + (plan ? plan.temp > plan.was ? 'up' : 'down' : step[1]);
    if (r === 'Overheat prevention') return 'Turned down so that it does not get too warm';
    // The controller gives this name to any radiator that is still warm a while after it
    // was turned down, at 10pm in December too, so the sun is not named.
    const gain = /^Solar\/passive gain \(\+?(\d+(?:\.\d+)?)degC\)$/.exec(r);
    if (gain) return 'Still ' + gain[1] + ' degrees over its target';
    if (r === 'Passive warmth') return 'Still warm';
    if (r === 'En Suite morning schedule active') return 'Its warm-up for the morning';
    if (r === 'Both out mode active') return 'Everybody was out';
    if (r === 'Away mode active') return 'Away mode was on';
    const over = /^Overheat \+?(\d+(?:\.\d+)?)degC above target$/.exec(r);
    if (over) return Number(over[1]) ? over[1] + ' degrees over its target' : 'It reached its target';
    const early = /^Still warming, turned down early (\d+(?:\.\d+)?)degC below target$/.exec(r);
    if (early) return 'Still warming, so turned down early' + (Number(early[1]) ? ', ' + early[1] + ' degrees under its target' : '');
    // "Slide door closed", "Window/door closed": what is not open is shut, on every page.
    return r.replace(/\s*\(\+?(\d+(?:\.\d+)?)degC\)/g, ', $1 degrees').replace(/\+?(\d+(?:\.\d+)?)degC/g, '$1 degrees')
      .replace(/\bWindow\/door\b/, 'Window or door').replace(/\bclosed\b/g, 'shut');
  }

  /* One line a change (F-134). What the controller asked for and what the
     thermostat then reported are one change when the figures agree and the
     report followed within ten minutes: in a week of real records it took 41
     seconds at most. A request with no change after it says so (it may have
     stood there already), and a change the controller did not ask for is the
     thermostat's own. Newest first. */
  const CONFIRM_S = 600, EARLY_S = 120;
  function changes(requests, reported) {
    const asked = (requests || []).map(r => ({t:r.t, target:r.target, reason:r.reason, asked:true, confirmed:false})).sort((a, b) => a.t - b.t);
    const own = [];
    (reported || []).slice().sort((a, b) => a.t - b.t).forEach(e => {
      const match = asked.filter(r => !r.confirmed && number(r.target) === number(e.target)
        && e.t - r.t >= -EARLY_S && e.t - r.t <= CONFIRM_S).pop();
      if (match) match.confirmed = true;
      else own.push({t:e.t, target:e.target, reason:e.reason, asked:false, confirmed:true});
    });
    return asked.concat(own).sort((a, b) => b.t - a.t);
  }
  function sayChange(c, now, plan) {
    if (c.on !== undefined) return c.on ? 'Switched on.' : 'Switched off.';
    const deg = root.DashTile.temp.whole(c.target), why = sayReason(c.reason, c.target, plan);
    if (c.asked && c.confirmed) return 'Set to ' + deg + (why ? '. ' + why : '') + '.';
    if (c.asked) return deg + ' was asked for' + (why ? '. ' + why : '') + (now - c.t < CONFIRM_S ? '. The thermostat has not reported it yet.' : '. The thermostat reported no change.');
    return 'The thermostat reports ' + deg + (why && why !== REPORTED ? '. ' + why : '') + '.';
  }
  const REPORTED = 'Target reported by the thermostat';

  function plot(data) {
    const series = data.series || {}, start = data.start, end = data.end, gap = data.gapSeconds || 10800;
    const keys = Object.keys(series), cursors = {}, current = {};
    const moments = new Set([start, end]);
    keys.forEach(k => {
      cursors[k] = 0;
      (series[k] || []).forEach(p => {
        if (p.t >= start && p.t <= end) moments.add(p.t);
        if (k === 'temperatureseenepoch' || k === 'temperatureinput1' || k === 'temperature') {
          const expiry = (k === 'temperatureseenepoch' ? number(p.v) : p.t) + gap;
          if (expiry > start && expiry < end) moments.add(expiry);
        }
      });
    });
    const temperature = [], target = [], call = [], events = [];
    let lastTarget = null;
    // Does this device record WHEN it last reported (RAMSES ESP's valves do)?
    // One that does not, the floor thermostat and the outdoor sensor among
    // them, logs a row only when its reading changes, so the time of its last
    // row is the last CHANGE. Taking that as the last time it was heard drew a
    // slab that sat at one temperature overnight as three hours of reading
    // and then a hole, and called it unavailable (3.73.13). Such a device
    // holds its last value; only the gateway going offline ends its line.
    const hasHeartbeat = Object.prototype.hasOwnProperty.call(series, 'temperatureseenepoch');
    Array.from(moments).sort((a,b) => a-b).forEach(t => {
      keys.forEach(k => {
        const points = series[k] || [];
        while (cursors[k] < points.length && points[cursors[k]].t <= t) current[k] = points[cursors[k]++];
      });
      const tp = current.temperatureinput1 || current.temperature;
      const heartbeat = current.temperatureseenepoch;
      const seen = heartbeat ? number(heartbeat.v) : tp ? tp.t : null;
      const gateway = current.gatewaystatus ? String(current.gatewaystatus.v).toLowerCase() : '';
      const heard = hasHeartbeat ? (seen != null && seen <= t + 60 && t - seen < gap) : !!tp;
      const fresh = heard && (!gateway || gateway === 'online');
      const temp = fresh && tp ? number(tp.v) : null;
      const sp = current.setpointheat ? number(current.setpointheat.v) : null;
      const hv = fresh && current.hvacheaterison ? number(current.hvacheaterison.v) : null;
      temperature.push({x:t, y:temp});
      target.push({x:t, y:fresh ? sp : null});
      call.push({x:t, y:hv === 0 || hv === 1 ? hv : null});
      if (sp != null && lastTarget != null && sp !== lastTarget && current.setpointheat.t === t) {
        const source = current.setpointsource;
        const why = source && source.t === t ? ({manual:'Changed by hand', indigo:'Changed through Indigo', timetable:'Evohome timetable'})[source.v] : '';
        events.push({t, target:sp, reason:why || REPORTED, reported:true});
      }
      if (sp != null) lastTarget = sp;
    });
    function compact(points) {
      return points.filter((p,i) => i === 0 || i === points.length-1 || p.y !== points[i-1].y || p.y !== points[i+1].y);
    }
    let calling = 0, known = 0;
    for (let i=0;i<call.length-1;i++) {
      const seconds = call[i+1].x-call[i].x;
      if (call[i].y != null) known += seconds;
      if (call[i].y === 1) calling += seconds;
    }
    return {temperature:compact(temperature), target:compact(target), call:compact(call), events, calling, known, heartbeat:hasHeartbeat,
      on:(series.hvacheaterison || []).length ? null : switchedOn(series.hvacoperationmode, start, end)};      // a valve that heats or not is no switch
  }

  /* When it was switched on, for a device that keeps no record of heating and does
     of that: [[from, to]], [] when it was off all that time, null when nobody knows. */
  function switchedOn(points, start, end) {
    const list = (points || []).filter(p => p.t <= end && number(p.v) !== null), runs = [];
    if (!list.length || list[0].t > start) return null;
    list.forEach((p, i) => {
      const from = Math.max(p.t, start), to = i + 1 < list.length ? list[i + 1].t : end, last = runs[runs.length - 1];
      if (!number(p.v) || to <= from) return;
      if (last && last[1] === from) last[1] = to; else runs.push([from, to]);
    });
    return runs;
  }
  /* "It was switched on from 6am to 9:19am.", "It was switched on 7 times, for 23 hours in all." */
  function onWords(runs, start, end) {
    if (!runs.length) return 'It was switched off all that time.';
    if (runs[0][0] <= start && runs[0][1] >= end) return 'It was switched on all that time.';
    const when = t => root.DashTile.words.since(t * 1000, end * 1000);
    const last = runs[runs.length - 1], still = last[1] >= end ? 'since ' + when(last[0]) + '.' : '', over = still ? runs.slice(0, -1) : runs;
    const one = r => 'from ' + (day(r[0]) === day(r[1]) ? said(r[0]) : when(r[0])) + ' to ' + when(r[1]);
    if (still && !over.length) return 'It has been switched on ' + still;
    if (runs.length < 3) return 'It was switched on ' + over.map(one).join(' and ') + (still ? ', and has been ' + still : '.');
    return 'It was switched on ' + runs.length + ' times, for ' + lasting(Math.round(runs.reduce((n, r) => n + r[1] - r[0], 0) / 60)) + ' in all.';
  }

  /* The same as the strip under the chart: [{ word, from, to }], from end to end. */
  function strip(runs, start, end) {
    const out = [], add = (word, from, to) => { if (to > from) out.push({word, from, to}); };
    let at = start;
    runs.forEach(r => { add('Off', at, r[0]); add('On', r[0], r[1]); at = r[1]; });
    add('Off', at, end);
    return out;
  }
  /* Its switchings, as lines of What changed. */
  const switches = (runs, start, end) => (runs || []).flatMap(r => [r[0] > start && {t:r[0], on:true}, r[1] < end && {t:r[1], on:false}]).filter(Boolean);

  /* What a gap in the line means, which depends on the device. */
  function gapsHelp(heartbeat) {
    return heartbeat ? 'Gaps mean readings were unavailable or over three hours old.'
      : 'This device records a reading only when it changes, so a steady reading is drawn as a level line. A gap means its gateway was offline or nothing had been recorded yet.';
  }

  /* The chart in words, from the numbers that are drawn (F-206): how warm it
     was, how long it heated and what it is set to. where: "at the radiator". */
  function says(view, range, where, valve) {
    const T = root.DashTile.temp, span = 'the last ' + (range === 168 ? 'seven days' : (range === 6 ? 'six' : range) + ' hours'), out = [];
    const read = view.temperature.map(p => p.y).filter(y => y != null);
    const low = T.say(read.reduce((a, b) => Math.min(a, b), Infinity)), high = T.say(read.reduce((a, b) => Math.max(a, b), -Infinity));
    out.push(!read.length ? 'There are no usable readings from ' + span + '.'
      : low === high ? 'It stayed at ' + low + ' ' + where + ' in ' + span + '.'
      : 'It was between ' + low + ' and ' + high + ' ' + where + ' in ' + span + '.');
    const minutes = Math.round(view.calling / 60), all = view.known / 3600 > range - 0.05;
    const heard = all ? 'that time' : 'the ' + (view.known / 3600).toFixed(1) + ' hours it was heard from';
    out.push(!view.known ? (view.on ? onWords(view.on, view.target[0].x, view.target[view.target.length - 1].x) : 'Whether it was heating is not known.')
      : minutes ? 'It was heating for ' + lasting(minutes) + ' of ' + heard + '.' : 'It did not heat in ' + heard + '.');
    const set = view.target, last = set[set.length - 1], off = view.on && !(view.on.length && view.on[view.on.length - 1][1] >= last.x);
    // What one that is switched off is set to warms nothing.
    if (last && last.y != null && !off) {
      let i = set.length - 1;
      while (i > 0 && set[i - 1].y === last.y) i--;
      out.push((valve ? 'Its valve has been set to ' : 'It has been set to ') + T.whole(last.y)
        + (i > 0 ? ' since ' + root.DashTile.words.since(set[i].x * 1000, last.x * 1000) : ' all that time') + '.');
    }
    return out.join(' ');
  }

  /* ---- the page --------------------------------------------------------- */
  let api, deviceId, zone = null, chart = null, hours = 24, busy = false, generation = 0, asking = null;
  let data = null, outside = null, outsideId = null, withOutside = false, showAll = false, otherDays = false;
  const READING = 'Reading what was recorded…', REQUEST = 'Asked for', TARGET = 'Set to', DASHES = [6, 4];
  /* The strip under the chart, and its key. */
  const STRIP = { 'Heating': 'var(--c-3)', 'Not heating': 'var(--trough)', 'Not known': 'repeating-linear-gradient(45deg,var(--edge) 0 4px,transparent 4px 8px)' };
  const SWITCHED = { 'On': STRIP['Heating'], 'Off': STRIP['Not heating'] };       // for one that only says that
  const keyHtml = of => Object.keys(of).map(k => '<span><i class="d-key" style="--k:' + of[k] + '"></i>' + k + '</span>').join('');
  const NONE_KEPT = 'No history is kept: the SQL Logger plugin is not running in Indigo.';
  /* Whether that was the last answer, kept for as long as the tab is open. */
  function noneKept(is) {
    try {
      if (is === undefined) return root.sessionStorage.getItem('dash:no-history') === '1';
      if (is) root.sessionStorage.setItem('dash:no-history', '1'); else root.sessionStorage.removeItem('dash:no-history');
    } catch (_) { /* a private window: asked each time */ }
    return false;
  }
  const CHEVRON = '<svg class="dsh-icon d-go" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.5 5.5L16 12l-6.5 6.5"/></svg>';
  const el = id => root.document.getElementById(id);
  const esc = text => root.DashUI.esc(text);
  const isValve = () => !zone || root.DashTile.zone.valve(zone.d);
  const planned = t => zone && root.HeatingView.planned(zone.d, t * 1000);
  const where = () => zone && zone.floor ? 'at the floor' : isValve() ? 'at the radiator' : 'at the thermostat';

  /* The frame of it, at once: everything the page will hold stands in its
     place, and what was recorded is asked for without waiting for the rest. */
  function open(host, instance, id) {
    api = instance; deviceId = id;
    host.className += ' h-one z-page';
    host.innerHTML = '<div id="z-others"></div>' +
      '<div class="d-answer"><div class="d-over d-s"><a class="dn-back" href="heating.html">' + (root.DashIcons ? root.DashIcons.svg('back') : '') + 'Heating</a>' +
      ' <span class="d-phone h-live" data-live><span id="ts"></span><span data-dn-live></span></span></div>' +
      '<h1 id="ans-title"><span class="d-skel h-skel-title"></span></h1><p id="ans-line">Asking the house</p></div>' +
      '<div class="d-stack z-side" id="z-side"><div id="z-now" hidden></div><div id="z-plan" hidden></div><div id="z-about" hidden></div></div>' +
      '<div class="d-stack z-main" id="z-main"><section id="z-chart"><header><h2>Temperature</h2>' +
      '<div class="d-choice d-s" role="group" aria-label="How far back">' + [6, 24, 168].map(h =>
        '<button type="button" data-hours="' + h + '" aria-pressed="' + (h === hours) + '">' + (h === 168 ? '7 days' : h + ' hours') + '</button>').join('') + '</div></header>' +
      '<div class="d-card d-pad"><div class="z-canvas"><canvas id="heat-chart" role="img" aria-label="Its temperature over time"></canvas></div>' +
      '<div id="heat-call" class="d-split" style="gap:0" role="img" aria-label="When it was heating"></div>' +
      '<div id="heat-key" class="d-legend d-s">' + keyHtml(STRIP) + '</div>' +
      '<p id="heat-summary"></p><p id="heat-status" class="d-s d-dim">' + READING + '</p>' +
      '<p id="heat-help" class="d-s d-dim"></p><button type="button" class="d-btn" id="heat-outside" aria-pressed="false" hidden>Outside temperature</button></div></section>' +
      '<section id="z-changed" hidden><header><h2>What changed</h2></header><div class="d-card d-pad"><p id="heat-reason-status" class="d-s d-dim"></p><div id="heat-events"></div></div></section></div>';
    root.document.querySelectorAll('#z-chart button[data-hours]').forEach(button => { button.onclick = () => {
      hours = Number(button.getAttribute('data-hours'));
      root.document.querySelectorAll('#z-chart button[data-hours]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      again();
    }; });
    el('heat-outside').onclick = () => {
      withOutside = !withOutside;
      el('heat-outside').setAttribute('aria-pressed', String(withOutside));
      again();
    };
    // A house that keeps no history was asked before: the graph is not drawn to be folded away.
    if (noneKept()) { el('z-chart').classList.add('z-none'); el('heat-status').textContent = NONE_KEPT; }
    library();
    if (deviceId > 0) asking = root.DashUI.poll(refresh, 60000);
  }
  /* Asked for again at the next reading if it does not come. */
  let fetching = false;
  function library() {
    if (root.Chart || fetching) return;
    fetching = true;
    const script = root.document.createElement('script');
    script.src = 'chart.umd.min.js';
    script.onload = () => { fetching = false; draw(); };
    script.onerror = () => { fetching = false; if (data) draw(); };
    root.document.head.appendChild(script);
  }

  function fill(id, html) {
    const box = el(id), drawn = html || !box.hidden ? root.DashUI.draw(box, html) : false;
    box.hidden = !html;
    return drawn;
  }
  /* At every reading. o: { list (HeatingView.zones), now, air(zone), devices, answer: said instead of its own }. */
  function show(o) {
    const V = root.HeatingView, draws = root.DashUI.draw, same = () => where() + isValve() + !zone, was = same();
    zone = o.list.find(z => z.id === deviceId) || null;
    others(o.list);
    const a = !zone ? { title: 'That radiator is not here now.', line: [{ t: 'It may have been renamed or taken out.' }] }
      : o.answer || V.oneAnswer(zone, o.now, o.air(zone));
    draws(el('ans-title'), esc(a.title));
    draws(el('ans-line'), a.line.map(p => p.b ? '<b>' + esc(p.t) + '</b>' : esc(p.t)).join(''));
    el('z-side').hidden = el('z-main').hidden = !zone;
    if (!zone) { if (asking) asking.stop(); asking = null; return; }
    if (!asking) asking = root.DashUI.poll(refresh, 60000);
    root.document.title = zone.name + ' · Heating · Dashboards';
    const d = zone.d, sensor = V.outsideSensor(o.devices, o.now);
    outsideId = sensor ? Number(sensor.id) : null;
    el('heat-outside').hidden = !outsideId && !withOutside;
    fill('z-now', '<section><header><h2>Now</h2></header><div class="d-zones">' +
      root.DashTile.radiator(d, { name: zone.name, notRoom: zone.floor, inRoom: o.air(zone), now: o.now }) + '</div></section>');
    const now = root.DashTile.zone.notLive(d) ? null : root.DashTile.zone.meant(d, o.now);
    fill('z-plan', timetable(V.timetable(d, o.now), V.timetableRead(d, o.now), now && now.from === 'guest'));
    const fold = el('z-plan').querySelector('summary');
    if (fold) fold.onclick = () => { otherDays = !otherDays; };
    const about = V.about(d, o.now);
    fill('z-about', about.length ? '<section><header><h2>Readings</h2></header><div class="d-card d-pad d-s">' +
      about.map(r => '<div class="d-kv"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>').join('') + '</div></section>' : '');
    // Where the reading is taken and what its timetable has, only the device can say.
    if (data && was !== same()) draw();
  }
  /* Every radiator, one press away, the one on the page in blue and in view. */
  function others(list) {
    const now = '" aria-current="page', many = list.length > 20 ? ' z-many' : '';
    if (!fill('z-others', list.length < 2 && zone ? '' : list.length ? '<nav class="d-switcher' + many + '" aria-label="Every radiator">' +
      list.map(z => '<a href="heating.html?zone=' + z.id + (z.id === deviceId ? now : '') + '">' + esc(z.name) + '</a>').join('') + '</nav>' : '')) return;
    const row = el('z-others').querySelector('nav'), here = row && row.querySelector('[aria-current]');
    if (!here || !here.getBoundingClientRect) return;
    const a = here.getBoundingClientRect(), b = row.getBoundingClientRect();
    row.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2;
  }
  /* Today's changes, the one it is in now in bold, and the days that differ a press away.
     guest: the room has one, and goes by another timetable, which only the controller has. */
  function timetable(week, read, guest) {
    if (!week.length) return '';
    const day = g => (g === week[1] && !week[2] ? '' : '<h3 class="d-b">' + esc(g.days) + '</h3>') + g.times.map(t => { const now = t.now && !guest; return '<div class="d-kv' + (now ? ' d-sum' : '') + '"><span>' +
      (now && t.at !== 'All day' ? 'Since ' : '') + esc(t.at) + '</span><span>' + esc(t.temp) + '</span></div>'; }).join('');
    const rest = week.slice(1), name = rest.length === 1 ? rest[0].days : 'The other days';
    return '<section><header><h2>Timetable</h2></header><div class="d-card d-pad d-s">' + day(week[0]) +
      (rest.length ? '<details class="d-fold"' + (otherDays ? ' open' : '') + '><summary>' + esc(name) + CHEVRON + '</summary>' + rest.map(day).join('') + '</details>' : '') +
      (guest ? '<p>Not in force: with a guest in it the room goes by the guest timetable.</p>' : '') + (read ? '<p class="d-dim">' + esc(read) + '</p>' : '') + '</div></section>';
  }

  async function request(id, range) {
    if (api._guest) return api._guestFetch('/guest/history?action=heating&deviceId='+id+'&hours='+range);
    return root.DashUI.message('historyQuery', {action:'heating',deviceId:id,hours:range});
  }
  /* Another span, or with the outside: asked for at once, whatever is still on
     its way, and what comes of it is said aloud. The minute's own are not. */
  let tell = false;
  function again() {
    generation++; busy = false; tell = true;
    el('heat-status').textContent = READING;
    refresh();
  }
  function aloud(id) {
    if (tell) root.DashAction.aloud(el(id).textContent);
    tell = false;
  }
  async function refresh() {
    if (busy) return;
    busy = true; const mine = ++generation, range = hours;
    library();
    try {
      const result = await request(deviceId, range);
      if (mine !== generation) return;
      let other = null;
      if (withOutside && outsideId) {
        try { other = await request(outsideId, range); }
        catch (_) { /* said under the chart */ }
      }
      if (mine !== generation) return;
      data = result; outside = other;
      noneKept(false);
      el('z-chart').classList.remove('z-none');
      draw();
      aloud('heat-summary');
    } catch (e) {
      if (mine !== generation) return;
      // An empty graph a screen high over the reason for it says less than the reason alone.
      const none = /SQL Logger/.test(e && e.message);
      el('z-chart').classList.toggle('z-none', none && !data);
      noneKept(none);
      el('heat-status').textContent = none ? NONE_KEPT
        : 'The history cannot be read just now. ' + (data ? 'What is drawn is the last that came. ' : '') + 'It is asked for again each minute.';
      aloud('heat-status');
    } finally { if (mine === generation) busy = false; }
  }
  /* The graph's own list of its lines: the target dashed, as it is drawn, and a
     round dot for the requests, as the width that makes a line would stretch it. */
  function legendMarks(c) {
    const marks = root.Chart.defaults.plugins.legend.labels.generateLabels(c), dot = root.document.createElement('canvas');
    marks.forEach(m => { if (m.text === TARGET) m.lineDash = DASHES; });
    dot.width = dot.height = 10;
    const pen = dot.getContext('2d'), request = marks.find(m => m.text === REQUEST);
    if (pen && request) {
      pen.fillStyle = ink('--c-4');
      pen.beginPath(); pen.arc(5, 5, 4, 0, 7); pen.fill();
      request.pointStyle = dot;
    }
    return marks;
  }
  /* The scale's marks stand on whole hours of the house's clock: every hour
     of six, every sixth of a day, midnight of a week. */
  function hourMarks(start, end) {
    const span = (end - start) / 3600, step = span > 48 ? 24 : span > 12 ? (root.innerWidth < 500 ? 6 : 3) : (root.innerWidth < 500 ? 2 : 1), marks = [];
    for (let t = Math.ceil(start / 900) * 900; t <= end; t += 900) {
      const d = house(t);
      if (d.getMinutes() === 0 && d.getHours() % step === 0) marks.push({value:t});
    }
    return marks;
  }
  /* A canvas cannot read a CSS name, so the colour is looked up first. */
  const ink = name => root.getComputedStyle(root.document.documentElement).getPropertyValue(name).trim();
  function draw() {
    if (!data) return;
    const view = plot(data), range = data.end - data.start > 90000 ? 168 : data.end - data.start > 25200 ? 24 : 6, decisions = data.decisions || {items:[],available:false};
    const words = says(view, range, where(), isValve());
    el('heat-summary').textContent = words;
    el('heat-chart').setAttribute('aria-label', words);
    const switched = !!view.on, named = switched ? SWITCHED : STRIP;
    el('heat-help').textContent = (switched ? 'It says when it is switched on, not when it is heating. '
      : 'Heating is what the ' + (isValve() ? 'valve' : 'thermostat') + ' asks for, not a measurement of the warmth it gives. ') + gapsHelp(view.heartbeat);
    el('heat-status').textContent = 'From ' + between(data.start, data.end) + '.' + (data.truncated ? ' There is more than can be shown, so part of this time is missing.' : '') +
      (withOutside && !outside ? ' The outside temperature cannot be read just now.' : '') + (!root.Chart && !fetching ? ' The chart itself cannot be drawn just now.' : '');
    const runs = switched ? strip(view.on, data.start, data.end) : [];
    if (!switched) view.call.slice(0, -1).forEach((p, i) => {
      const last = runs[runs.length-1], to = view.call[i+1].x, word = p.y == null ? 'Not known' : p.y === 1 ? 'Heating' : 'Not heating';
      if (last && last.word === word) last.to = to; else runs.push({word, from:p.x, to});
    });
    el('heat-key').innerHTML = keyHtml(named);
    el('heat-call').setAttribute('aria-label', switched ? 'When it was switched on' : 'When it was heating');
    el('heat-call').innerHTML = runs.map(r => '<i style="--k:'+named[r.word]+';width:'+((r.to-r.from)/(data.end-data.start)*100)+'%" title="'+esc(between(r.from, r.to)+': '+r.word.toLowerCase())+'"></i>').join('');
    const list = changes(decisions.items, view.events).concat(switched ? switches(view.on, data.start, data.end) : []).sort((a, b) => b.t - a.t), dots = (decisions.items || []).length > 0;
    const notes = !decisions.available ? (list.length ? 'The reasons are not recorded here, so these are the changes the thermostat reports.' : '') :
      (dots ? 'Each dot on the chart is a change the heating controller asked for. ' : '') +
      (decisions.ambiguous ? 'Some reasons fell in the hour the clocks went back, and cannot be placed on the chart. ' : '') +
      (decisions.truncated ? 'The record of reasons is not complete.' : '');
    el('heat-reason-status').textContent = notes;
    el('heat-reason-status').hidden = !notes;
    el('z-changed').hidden = false;
    drawChanges(list, view.target.some(p => p.y != null) || switched);
    if (root.Chart) drawChart(view, decisions, range);
  }
  function drawChart(view, decisions, range) {
    const at = where(), colour = ink('--text-2'), line = ink('--line');
    /* Round joins: a sharp one stands well past the reading it is drawn from. */
    const drawn = {pointRadius:0,pointStyle:'line',spanGaps:false,borderJoinStyle:'round'};
    const datasets = [Object.assign({label:at.charAt(0).toUpperCase()+at.slice(1),data:view.temperature,borderColor:ink('--c-1'),backgroundColor:ink('--c-1'),borderWidth:3}, drawn)];
    if (view.target.some(p => p.y != null)) datasets.push(Object.assign({label:TARGET,data:view.target,borderColor:ink('--c-3'),borderWidth:2,borderDash:DASHES,stepped:'before'}, drawn));
    const markers = (decisions.items || []).map(e => ({x:e.t,y:e.target,reason:e.reason}));
    if (markers.length) datasets.push({label:REQUEST,data:markers,borderColor:ink('--c-4'),backgroundColor:ink('--c-4'),pointRadius:4,pointHoverRadius:7,showLine:false});
    if (withOutside && outside) datasets.push(Object.assign({label:'Outside',data:plot(outside).temperature,borderColor:ink('--c-2'),borderWidth:2}, drawn));
    if (chart) chart.destroy();
    root.DashUI.chartType(root.Chart);
    chart = new root.Chart(el('heat-chart'), {type:'line',data:{datasets},options:{responsive:true,maintainAspectRatio:false,animation:false,parsing:false,onResize:() => root.setTimeout(under, 100),
      interaction:{mode:'nearest',intersect:false},plugins:{legend:{labels:{color:colour,usePointStyle:true,pointStyleWidth:22,padding:14,generateLabels:legendMarks}},tooltip:{callbacks:{title:items => items.length?stamp(items[0].parsed.x):'',
        label:item => item.raw.reason ? root.DashTile.temp.whole(item.parsed.y)+' asked for: '+sayReason(item.raw.reason, item.parsed.y, planned(item.parsed.x)) : item.dataset.label+': '+root.DashTile.temp.say(item.parsed.y)}}},
      scales:{x:{type:'linear',min:data.start,max:data.end,afterBuildTicks:axis => { axis.ticks = hourMarks(data.start,data.end); },
          grid:{color:line},ticks:{color:colour,autoSkip:true,maxRotation:0,callback:t => range>24?house(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric'}):said(t)}},
        y:{grid:{color:line},ticks:{color:colour,callback:v => Number(v.toFixed(1))+'\u00b0'}}}}});
    under();
  }
  /* The strip stands exactly under the chart's own time. */
  function under() {
    if (!chart || !chart.chartArea || !el('heat-call')) return;
    el('heat-call').style.marginLeft = chart.chartArea.left + 'px';
    el('heat-call').style.marginRight = (chart.width - chart.chartArea.right) + 'px';
  }
  /* The changes by day, the newest dozen first and the rest a press away. */
  const FIRST_SHOWN = 12;
  function drawChanges(list, recorded) {
    const now = data.end, shown = showAll ? list : list.slice(0, FIRST_SHOWN);
    let html = '', heading = '';
    shown.forEach(c => {
      const name = dayName(c.t, now);
      if (name !== heading) { html += (heading ? '</ul>' : '')+'<h3 class="d-b">'+esc(name)+'</h3><ul class="d-when d-s">'; heading = name; }
      html += '<li><span class="d-dim">'+esc(said(c.t))+'</span><span>'+esc(sayChange(c, now, planned(c.t)))+'</span></li>';
    });
    if (heading) html += '</ul>';
    if (!list.length) html = '<p>' + (recorded ? 'Nothing changed in this time.' : 'What it was set to is not recorded.') + '</p>';
    if (shown.length < list.length) html += '<button type="button" id="heat-more" class="d-btn">Show all '+list.length+'</button>';
    root.DashUI.draw(el('heat-events'), html);
    if (el('heat-more')) el('heat-more').onclick = () => { showAll = true; drawChanges(list); };
  }
  function dayName(t, now) {
    const key = x => house(x).toDateString();
    return key(t) === key(now) ? 'Today' : key(t) === key(now - 86400) ? 'Yesterday' : day(t, true);
  }
  root.HeatingHistory = {plot,strip,switches,open,show,says,gapsHelp,sayReason,changes,sayChange,lasting,hourMarks};
})(typeof window !== 'undefined' ? window : globalThis);
