/* Filename: heating-history.js
 * Description: Read-only room heating detail, sparse history and recorded decisions.
 * Author: CliveS & Codex GPT-6
 * Date: 26-10-2026
 * Version: 1.1 (22-12-2026: times and reasons as a person says them, one line a change)
 */
(function (root) {
  'use strict';
  const number = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  /* Every time here is the house's, whatever clock the reader's phone keeps
     (F-198), and said as "7:21pm" (F-200). Only the graph's scale has the
     24-hour clock. */
  const house = t => root.DashUI && root.DashUI.houseDate ? root.DashUI.houseDate(t * 1000) : new Date(t * 1000);
  const pad = n => String(n).padStart(2, '0');
  const clock = t => pad(house(t).getHours()) + ':' + pad(house(t).getMinutes());
  const said = t => {
    const d = house(t), h = d.getHours(), m = d.getMinutes();
    if (!m && h % 12 === 0) return h ? 'noon' : 'midnight';
    return (h % 12 || 12) + (m ? ':' + pad(m) : '') + (h < 12 ? 'am' : 'pm');
  };
  const day = (t, weekday) => house(t).toLocaleDateString('en-GB', Object.assign({day:'numeric', month:'long'}, weekday ? {weekday:'long'} : {}));
  const stamp = t => said(t) + ' on ' + day(t);
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const lasting = minutes => [Math.floor(minutes / 60) && plural(Math.floor(minutes / 60), 'hour'), minutes % 60 && plural(minutes % 60, 'minute')]
    .filter(Boolean).join(' ') || 'no time';

  /* The controller's own words, as a person would say them (F-134). Whatever
     it does not know is shown as it came. */
  function sayReason(text) {
    const r = String(text == null ? '' : text);
    if (r === 'Schedule step up') return 'Its timetable went up';
    if (r === 'Schedule step down') return 'Its timetable went down';
    if (r === 'Overheat prevention') return 'Turned down so that it does not get too warm';
    const gain = /^Solar\/passive gain \(\+?(\d+(?:\.\d+)?)degC\)$/.exec(r);
    if (gain) return 'The sun or other warmth has it ' + gain[1] + ' degrees over its target';
    const over = /^Overheat \+?(\d+(?:\.\d+)?)degC above target$/.exec(r);
    if (over) return Number(over[1]) ? over[1] + ' degrees over its target' : 'It reached its target';
    const early = /^Still warming, turned down early (\d+(?:\.\d+)?)degC below target$/.exec(r);
    if (early) return 'Still warming, so turned down early' + (Number(early[1]) ? ', ' + early[1] + ' degrees under its target' : '');
    return r.replace(/\s*\(\+?(\d+(?:\.\d+)?)degC\)/g, ', $1 degrees').replace(/\+?(\d+(?:\.\d+)?)degC/g, '$1 degrees');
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
  function sayChange(c, now) {
    const deg = root.DashUI.deg(c.target) + '°C', why = sayReason(c.reason);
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
    return {temperature:compact(temperature), target:compact(target), call:compact(call), events, calling, known, heartbeat:hasHeartbeat};
  }

  /* What a gap in the line means, which depends on the device. */
  function gapsHelp(heartbeat) {
    return heartbeat ? 'Gaps mean readings were unavailable or over three hours old.'
      : 'This device records a reading only when it changes, so a steady reading is drawn as a level line. A gap means its gateway was offline or nothing had been recorded yet.';
  }

  let api, deviceId, chart, deviceList = [], hours = 24, busy = false, generation = 0, mounted = false, outsideId = null, showAll = false;
  let data = null, outside = null;
  const READING = 'Reading what was recorded…', REQUEST = 'Controller request', TARGET = 'Target temperature', DASHES = [6, 4];
  const el = id => root.document.getElementById(id);
  const esc = text => root.DashUI.esc(text);
  const roomName = d => String(d.name || '').replace(/\s+(Radiator|Thermostat)$/i, '');
  function selectedZone() { return deviceList.find(d => Number(d.id) === deviceId); }
  /* The line under the title. Never "now": the temperature with when it was
     measured, led by the Heating tile's own reason when it is not live. */
  const REASONS = {'disabled':'Disabled in Indigo', 'error':'The device reports an error', 'gateway offline':'Heating gateway offline'};
  function summary(d) {
    const z = root.DashTile.zone, deg = root.DashUI.deg;
    const temp = z.currentTemp(d), sp = z.setpoint(d), why = z.notLive(d), seen = z.tempSeen(d);
    const age = seen > 0 ? ', ' + ('temperatureSeenEpoch' in (d.states || {}) ? 'measured ' : 'heard ') + root.DashUI.ago(Date.now() - seen) : '';
    const body = temp == null ? 'Temperature unavailable' : deg(temp) + '°C' + age;
    const text = why ? (REASONS[why] || 'Not answering') + '. ' + (temp == null ? body : 'Last reading ' + body)
      : (z.stale(d) ? 'Old reading: ' : '') + body;
    return text + (sp == null ? '' : '. Set to ' + deg(sp) + '°C');
  }
  function mount(instance, id, devices) {
    api = instance; deviceId = Number(id); deviceList = devices;
    const d = selectedZone();
    if (!d) { el('content').innerHTML = '<p class="card loading">That radiator is not here now. It may have been renamed or taken out. <a href="heating.html">Every radiator</a></p>'; return; }
    if (mounted) { el('heat-now').textContent = summary(d); return; }
    mounted = true;
    root.document.querySelector('h1').textContent = roomName(d);
    // The small way back over the title, shown only on a zone's own page.
    const back = root.document.querySelector('.hdr-left a'); back.hidden = false;
    el('evo-panel').hidden = true;
    const chevron = root.DashIcons ? root.DashIcons.svg('back') : '';
    el('content').innerHTML = '<section class="card heat-detail" aria-label="'+esc(d.name)+'"><p id="heat-now"></p>' +
      '<div class="heat-nav"><button id="heat-prev" class="d-btn ctrl-btn" aria-label="Previous room">'+chevron+'</button>' +
      '<select id="heat-room" aria-label="Room"></select><button id="heat-next" class="d-btn ctrl-btn next" aria-label="Next room">'+chevron+'</button></div>' +
      '<div class="heat-ranges"><div class="d-choice" role="group" aria-label="How far back">' +
      [6,24,168].map(h => '<button data-hours="'+h+'" aria-pressed="'+(h===24)+'">'+(h===168?'7 days':h+' hours')+'</button>').join('') + '</div>' +
      (outsideId ? '<label><input type="checkbox" id="heat-outside"> Outside temperature</label>' : '') + '</div>' +
      '<p id="heat-status" role="status">'+READING+'</p>' +
      '<div class="heat-chart"><canvas id="heat-chart" role="img" aria-label="Room temperature, target and recorded heating changes"></canvas></div>' +
      '<p class="heat-strip-label">Calling for heat <span><i class="calling"></i>Calling</span><span><i class="resting"></i>Not calling</span><span><i class="unknown-call"></i>Not known</span></p>' +
      '<div id="heat-call" class="heat-call" role="img" aria-label="When it called for heat"></div>' +
      '<p id="heat-summary"></p><p class="heat-help">Calling for heat is what the thermostat asks for, not a measurement of heat from the radiator. <span id="heat-gaps">Gaps mean readings were unavailable or over three hours old.</span></p>' +
      '<details class="d-fold" open><summary>What changed'+chevron+'</summary><p id="heat-reason-status"></p><div id="heat-events"></div></details></section>';
    el('heat-now').textContent = summary(d);
    el('heat-room').innerHTML = devices.map(x => '<option value="'+Number(x.id)+'"'+(Number(x.id)===deviceId?' selected':'')+'>'+esc(roomName(x))+'</option>').join('');
    el('heat-room').onchange = event => { root.location.href = 'heating.html?zone='+Number(event.target.value); };
    function move(step) {
      const i = devices.findIndex(x => Number(x.id)===deviceId);
      root.location.href = 'heating.html?zone='+Number(devices[(i+step+devices.length)%devices.length].id);
    }
    el('heat-prev').onclick = () => move(-1); el('heat-next').onclick = () => move(1);
    root.document.querySelectorAll('.heat-ranges button').forEach(button => { button.onclick = () => {
      hours = Number(button.dataset.hours); generation++; busy = false;
      el('heat-status').textContent = READING;
      root.document.querySelectorAll('.heat-ranges button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.hours)===hours)));
      refresh();
    }; });
    if (el('heat-outside')) el('heat-outside').onchange = () => { generation++; busy = false; refresh(); };
    root.DashUI.poll(refresh, 60000);
  }
  async function request(id, range) {
    if (api._guest) return api._guestFetch('/guest/history?action=heating&deviceId='+id+'&hours='+range);
    return root.DashUI.message('historyQuery', {action:'heating',deviceId:id,hours:range});
  }
  async function refresh() {
    if (busy || !mounted) return;
    busy = true; const mine = ++generation, range = hours;
    if (!data) el('heat-status').textContent = READING;
    try {
      const result = await request(deviceId, range);
      if (mine !== generation) return;
      data = result; outside = null;
      if (outsideAsked() && outsideId) {
        try { outside = await request(outsideId, range); }
        catch (_) { outside = null; }
      }
      if (mine !== generation) return;
      draw();
    } catch (_) {
      if (mine === generation) el('heat-status').textContent = 'The history cannot be read just now. ' + (data ? 'What is drawn below is the last that came. ' : '') + 'It is asked for again each minute.';
    } finally { if (mine === generation) busy = false; }
  }
  function outsideAsked() { const box = el('heat-outside'); return !!(box && box.checked); }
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
    const view = plot(data), wantsOutside = outsideAsked();
    if (el('heat-gaps')) el('heat-gaps').textContent = gapsHelp(view.heartbeat);
    const points = view.temperature.filter(p => p.y != null);
    const decisions = data.decisions || {items:[],available:false};
    const markers = (decisions.items || []).map(e => ({x:e.t,y:e.target,reason:e.reason}));
    const datasets = [
      {label:'Room temperature',data:view.temperature,borderColor:ink('--c-1'),backgroundColor:ink('--c-1'),borderWidth:3,pointRadius:0,pointStyle:'line',spanGaps:false,tension:0},
      {label:TARGET,data:view.target,borderColor:ink('--c-3'),borderWidth:2,borderDash:DASHES,pointRadius:0,pointStyle:'line',stepped:'before',spanGaps:false}
    ];
    if (markers.length) datasets.push({label:REQUEST,data:markers,borderColor:ink('--c-4'),backgroundColor:ink('--c-4'),pointRadius:4,pointHoverRadius:7,showLine:false});
    if (wantsOutside && outside) datasets.push({label:'Outside',data:plot(outside).temperature,borderColor:ink('--c-2'),borderWidth:2,pointRadius:0,pointStyle:'line',spanGaps:false});
    if (chart) chart.destroy();
    const colour = ink('--text-2');
    if (root.DashUI && root.DashUI.chartType) root.DashUI.chartType(root.Chart);
    chart = new root.Chart(el('heat-chart'), {type:'line',data:{datasets},options:{responsive:true,maintainAspectRatio:false,animation:false,parsing:false,onResize:() => { root.setTimeout(() => { if(chart && chart.chartArea && el('heat-call')) { el('heat-call').style.marginLeft=chart.chartArea.left+'px'; el('heat-call').style.marginRight=(chart.width-chart.chartArea.right)+'px'; } }, 100); },
      interaction:{mode:'nearest',intersect:false},plugins:{legend:{labels:{color:colour,usePointStyle:true,pointStyleWidth:22,padding:14,generateLabels:legendMarks}},tooltip:{callbacks:{title:items => items.length?stamp(items[0].parsed.x):'',
        label:item => item.raw.reason ? item.parsed.y+'°C asked for: '+sayReason(item.raw.reason) : item.dataset.label+': '+root.DashUI.deg(item.parsed.y)+'°C'}}},
      scales:{x:{type:'linear',min:data.start,max:data.end,afterBuildTicks:axis => { axis.ticks = hourMarks(data.start,data.end); },
          grid:{color:ink('--line')},ticks:{color:colour,autoSkip:true,maxRotation:0,callback:t => hours>24?house(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric'}):clock(t)}},
        y:{title:{display:true,text:'Temperature °C',color:colour},grid:{color:ink('--line')},ticks:{color:colour}}}}});
    const span = data.end-data.start;
    el('heat-call').style.marginLeft = chart.chartArea.left + 'px';
    el('heat-call').style.marginRight = (chart.width - chart.chartArea.right) + 'px';
    el('heat-call').innerHTML = view.call.slice(0,-1).map((p,i) => '<span class="'+(p.y==null?'unknown-call':p.y===1?'calling':'resting')+'" style="left:'+((p.x-data.start)/span*100)+'%;width:'+((view.call[i+1].x-p.x)/span*100)+'%" title="'+esc(stamp(p.x)+' to '+stamp(view.call[i+1].x)+': '+(p.y==null?'Not known':p.y===1?'Calling for heat':'Not calling for heat'))+'"></span>').join('');
    const minutes = Math.round(view.calling/60), knownHours = view.known/3600, whole = knownHours > span/3600 - 0.05;
    el('heat-summary').textContent = (points.length ? 'It read from '+root.DashUI.deg(Math.min(...points.map(p=>p.y)))+' to '+root.DashUI.deg(Math.max(...points.map(p=>p.y)))+'°C. ' : 'There are no usable readings in this time. ') +
      (view.known ? 'It called for heat for '+lasting(minutes)+' of the '+(whole ? (hours === 168 ? 'seven days' : hours+' hours') : knownHours.toFixed(1)+' hours it was heard from')+'.' : 'Whether it called for heat is not known.');
    el('heat-status').textContent = 'From '+stamp(data.start)+' to '+stamp(data.end)+'.' + (data.truncated?' There is more than can be shown, so part of this time is missing.':'') +
      (wantsOutside && !outside?' The outside temperature cannot be read just now.':'');
    el('heat-reason-status').textContent = !decisions.available ? 'The reasons are not recorded here, so these are the changes the thermostat reports.' :
      (markers.length?'Each dot on the graph is a change the heating controller asked for. ':'') +
      (decisions.ambiguous?'Some reasons fell in the hour the clocks went back, and cannot be placed on the graph. ': '') +
      (decisions.truncated?'The record of reasons is not complete.':'');
    drawChanges(changes(decisions.items, view.events));
  }
  /* The changes by day, the newest dozen first and the rest a press away. */
  const FIRST_SHOWN = 12;
  function drawChanges(list) {
    const box = el('heat-events'), now = Date.now()/1000, shown = showAll ? list : list.slice(0, FIRST_SHOWN);
    let html = '', heading = '';
    shown.forEach(c => {
      const name = dayName(c.t, now);
      if (name !== heading) { html += (heading ? '</ul>' : '')+'<h2>'+esc(name)+'</h2><ul>'; heading = name; }
      html += '<li><time>'+esc(said(c.t))+'</time><span>'+esc(sayChange(c, now))+'</span></li>';
    });
    if (heading) html += '</ul>';
    if (!list.length) html = '<p>Nothing changed in this time.</p>';
    if (shown.length < list.length) html += '<button id="heat-more" class="d-btn ctrl-btn">Show all '+list.length+'</button>';
    if (box.innerHTML !== html) box.innerHTML = html;
    if (el('heat-more')) el('heat-more').onclick = () => { showAll = true; drawChanges(list); };
  }
  function dayName(t, now) {
    const key = x => house(x).toDateString();
    return key(t) === key(now) ? 'Today' : key(t) === key(now - 86400) ? 'Yesterday' : day(t, true);
  }
  root.HeatingHistory = {plot,mount,summary,gapsHelp,sayReason,changes,sayChange,lasting,hourMarks,setOutside:id=>{outsideId=id;}};
})(typeof window !== 'undefined' ? window : globalThis);
