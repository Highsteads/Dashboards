/*
 * Filename:    floorplan-view.js
 * Description: The Floor plan page's words and picture (3.81.0), kept apart
 *              from floorplan.html so a test can drive them with real devices.
 *
 *              The plan is the house's own drawing, set in Settings (Raw JSON,
 *              key floorPlan) and sent by the floorPlan message behind the API
 *              key, never in rooms.json: outlines on one
 *              picture, each tied to a room name. Each room is coloured by
 *              what its devices say, read the way the room pages read them
 *              (DashTile): lights on, an open window or door, movement, and
 *              the radiator temperature with whether it is heating. A device
 *              that cannot be read (off, in error, not heard, no reading)
 *              counts as not reading, never as off or shut.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        14-12-2026
 * Version:     3.0 (the new look: the words on the picture are the theme's own
 *              sizes, never under 12px, each line inside the room's real
 *              walls; a room too small for its name shows its temperature)
 *              2.9 (3.106.1: only a sensor with a temperature counts as not
 *              reading; an on/off door sensor in a motion list is an opening,
 *              by Night check's rule)
 *              2.8 (review 16-12-2026: a motion or camera sensor named door is
 *              movement, not an open door; a placed door is drawn as the room reads
 *              it; a temperature sensor 3 hours silent or reading the seed zero is
 *              not reading; a valve or sensor that cannot be read is counted; the
 *              Fire section read; a missing device drawn and named; a relay lamp
 *              is a light)
 *              2.7.1 (3.92.1: placed devices use their own class, fp-dev, not the room text's fp-mark)
 *              2.7 (3.92.0: single lamps and motion sensors placed on the plan)
 *              2.6 (3.91.0: openings with no sensor, drawn shut; plain dashed lines)
 *              2.5 (3.90.0: a garage door on the plan, read by its doorState; overhead doors)
 *              2.4 (3.89.1: the leaf opens 20 degrees)
 *              2.3 (3.89.0: openings drawn as a plan draws them, a leaf 15 degrees out or a gap)
 *              2.2 (3.88.1: a placed opening does not also redden the room's outline)
 *              2.1 (3.88.0: windows and doors drawn where they are)
 *              2.0 (3.87.0: humidity beside the temperature)
 *              1.9 (3.86.0: temperatures coloured by the radiator tiles' four bands)
 *              1.8 (3.85.0: radiator valves never averaged; placed readings)
 *              1.7 (3.84.1: source counts in words, verb agrees)
 *              1.6 (3.84.0: room temperature from the best sensor in it)
 *              1.5 (3.83.0: other switches named, never lights)
 *              1.4 (3.82.1: fixture names shown on a phone where they fit)
 *              1.3 (3.82.0: a room's size under its name)
 *              1.2 (3.81.1: a device switched off in Indigo is left out)
 *              1.1 (after review: doors, fire, leak sensors, not reading,
 *              dot placement, text sizes)
 */
(function (root) {
  'use strict';

  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function tile() { return root.DashTile || {}; }
  /* `now`, here and below, is when the devices were read (opts.now): a plan
     whose readings have stopped shows the house as it last was, and does not
     say that every sensor in it has gone silent. */
  function believed(d, now) {
    var t = tile();
    return !!d && !(t.unknownReason && t.unknownReason(d, now));
  }
  /* true, false, or null for "cannot say": a device that is off in Indigo,
     in error, not heard from, or has no reading. A null is never read as
     off or shut; the room says something is not reading instead. */
  function reading(d, now) {
    if (!believed(d, now)) return null;
    var t = tile(), v = t.state ? t.state(d.onState) : (d.onState === true ? true : d.onState === false ? false : null);
    return v === true ? true : v === false ? false : null;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function joinAnd(list) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  /* What a sensor in the room's `motion` list is, by the room page's own
     rule (room.html _motionWording): water or leak in the name is a leak
     sensor, a contact sensor (DashTile.isContact: its type says so, or it
     has a contact state and its name says contact, window or door) is an
     opening, and the rest see movement. A name alone is not enough (review
     16-12-2026): "Front Door Motion" and the camera's "Front Door Person"
     are movement, never an open door. */
  /* 3.106.1: Night check's opening rule (NightCheckView.isOpening) when the
     page loads it, so an on/off door sensor with no contact type or state
     (a Z-Wave "Back Door") reads open or closed, not motion or clear. */
  function sensorKind(d) {
    var name = String(d.name || ''), typ = String(d.deviceTypeId || '');
    if (/\b(water|leak)\b/i.test(name)) return 'wet';
    if (typ === 'z2mContactSensor' || typ === 'zwContactSensorType') return 'open';
    var nc = root.NightCheckView;
    if (nc && nc.isOpening) return nc.isOpening(d) ? 'open' : 'move';
    var t = tile();
    if (t.isContact) return t.isContact(d) ? 'open' : 'move';
    return /\b(contact|window|door)\b/i.test(name) && !/occupancy|motion|presence|detection/i.test(typ) ? 'open' : 'move';
  }

  /* ── the room's temperature (3.84.0) ─────────────────────────────────── */
  /* Is this device's air reading switched on? An Aqara presence sensor has a
     tempAndHumiditySampling setting; with it off, its temperature is a value
     frozen months ago, so it is not a reading. A sensor without the setting
     (a plain temperature sensor) always samples. */
  function samples(d) {
    var st = d.states || {};
    if (!('tempAndHumiditySampling' in st)) return null;
    var v = st.tempAndHumiditySampling;
    return !(v === false || v == null || /^(false|off|none|)$/i.test(String(v)));
  }
  /* A sensor's air reading, or null. 0 degrees with 0% humidity is the
     bridge's seed before the sensor first reports (Zigbee2MQTT Bridge seeds
     both to 0.0), not a reading. */
  function airOf(d) {
    var st = d.states || {}, t = parseFloat(st.temperature), h = parseFloat(st.humidity);
    if (!isFinite(t)) return null;
    if (t === 0 && h === 0) return null;
    return { t: t, h: isFinite(h) ? h : null };
  }
  /* An air sensor not heard from for longer than the valves' own limit
     (DashTile.zone.TRV_STALE_MS, 3 hours) keeps its last figure for good, so
     that figure is not the room now. One that does not say when it was last
     heard is never called silent: absence is not evidence. */
  var AIR_STALE_MS = 3 * 3600 * 1000;
  function airStale(d, now) {
    var z = tile().zone || {};
    var seen = z.lastSeen ? z.lastSeen(d) : null;
    if (seen == null || !isFinite(seen)) return false;
    var limit = z.TRV_STALE_MS || AIR_STALE_MS;
    return ((now == null ? Date.now() : now) - seen) > limit;
  }
  function mean(list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; }
  function round1(v) { return Number(root.DashUI.deg(v)); }
  /* The room's air temperature, from the best thing that measures it:
     1. a temperature sensor in the room's Sensors list;
     2. else presence sensors with their temperature sampling switched on;
     3. else the radiator valve, which sits by a hot radiator and often reads
        a degree or so away from the room's air.
     Never from a device that is off, in error or not heard from, a sensor
     whose sampling is off, or a thermostat ticked as not measuring the room.
     Returns { rt, skipped, staleSensors }. rt is { temp, humidity,
     from: 'sensor'|'presence'|'radiator'|'thermostat', count, heating }, or
     null when nothing in the room measures it. heating is whether a live
     radiator in the room is calling for heat, whichever source gave the
     temperature. skipped counts the radiators and temperature sensors in
     the room's lists that could not be read (in error, not heard, silent
     for 3 hours, no reading) and are not shown some other way, so the room
     says "a device not reading" rather than "all quiet" (review 16-12-2026).
     mute is the same ones by themselves, as summarise() gives them.
     A device switched off in Indigo, or ticked as not measuring the room, is
     left out without a word. Presence sensors are counted by the motion list. */
  function airSources(def, byId, opts) {
    def = def || {};
    var now = opts && opts.now != null ? opts.now : null;
    var notRoom = {};
    ((opts && opts.notRoomTemp) || []).forEach(function (id) { notRoom[Number(id)] = true; });
    var listed = function (key) {
      return (def[key] || []).map(function (id) { return byId[id]; })
        .filter(function (d) { return d && d.enabled !== false; });
    };
    var live = function (key) { return listed(key).filter(function (d) { return believed(d, now); }); };
    var zone = tile().zone || {};
    var rads = [], parts = [], heating = false, cooling = false, deadRads = [], deadSensors = [], staleSensors = 0;
    var valves = listed('radiators').filter(function (d) { return !notRoom[d.id]; });
    valves.forEach(function (d) {
      var name = valveName(d.name, opts && opts.room);
      // A reading the valve has not refreshed for hours is not this room
      // now, and nor is its call for heat.
      var live = believed(d, now) && !(zone.notLive && zone.notLive(d)) && !(zone.stale && zone.stale(d, now));
      var t = live && zone.currentTemp ? zone.currentTemp(d) : null;
      if (t == null) {
        // blank: it answers, and has sent no figure yet.
        deadRads.push({ d: d, sure: !live, blank: live });
        parts.push({ id: d.id, name: name, temp: null, heating: false, notReading: true, blank: live, valve: !zone.valve || zone.valve(d) });
        return;
      }
      rads.push(t);
      var heat = !!(zone.heating && zone.heating(d, now));
      if (heat) heating = true;
      if (zone.cooling && zone.cooling(d)) cooling = true;
      parts.push({ id: d.id, name: name, temp: round1(t), heating: heat, valve: !zone.valve || zone.valve(d) });
    });
    var air = [];
    listed('sensors').forEach(function (d) {
      if (samples(d) === false) return;
      // 3.106.1: only a device that has a temperature counts. A door or
      // light sensor in the Sensors list never measures the air, so it is
      // not "not reading".
      if (!d.states || !('temperature' in d.states)) return;
      var a = believed(d, now) && !airStale(d, now) ? airOf(d) : null;
      if (a) { air.push(a); return; }
      // A leak sensor's own temperature may be hours old: it is there for water.
      deadSensors.push({ d: d, sure: believed(d, now) && airStale(d, now) && tile().forFigures(d), blank: believed(d, now) });
      if (believed(d, now) && airStale(d, now)) staleSensors++;
    });
    var from = 'sensor';
    if (!air.length) {
      air = live('motion').filter(function (d) { return samples(d) === true && !airStale(d, now); })
        .map(airOf).filter(function (a) { return a; });
      from = 'presence';
    }
    var rt = null;
    if (air.length) {
      var hs = air.map(function (a) { return a.h; }).filter(function (h) { return h != null; });
      rt = { temp: round1(mean(air.map(function (a) { return a.t; }))),
             humidity: hs.length ? Math.round(mean(hs)) : null,
             from: from, count: air.length, heating: heating, cooling: cooling };
    } else if (valves.length > 1 && rads.length) {
      // Radiator valves are never averaged (3.85.0, CliveS): two in one room
      // sit in different places, as the Hall's by the bedrooms and by the
      // kitchen, so each is shown by itself and the room has no one figure.
      // One that cannot be read is shown as not reading beside the other,
      // never dropped so the other stands for the room.
      rt = { temp: null, humidity: null, from: 'radiator', count: valves.length, heating: heating, cooling: cooling, parts: parts };
      deadRads = [];    // each is named in the parts
    } else if (rads.length === 1) {
      // A thermostat on the wall measures the room: only a valve reads low.
      var said = parts.filter(function (p) { return !p.notReading; })[0] || {}, isValve = (tile().zone || {}).valve;
      var by = valves.filter(function (d) { return d.id === said.id; })[0];
      rt = { temp: round1(rads[0]), humidity: null, from: isValve && by && !isValve(by) ? 'thermostat' : 'radiator', count: 1, heating: heating, cooling: cooling, parts: parts };
    }
    if (rt && staleSensors) rt.staleSensors = staleSensors;
    return { rt: rt, skipped: deadRads.length + deadSensors.length, staleSensors: staleSensors, mute: deadRads.concat(deadSensors) };
  }
  /* A valve's own name, the room and "Radiator" taken off: "Hall Bedroom
     Radiator" in the Hall is "Bedroom". */
  function valveName(name, room) {
    var n = String(name || '').trim();
    if (room && n.toLowerCase().indexOf(String(room).toLowerCase() + ' ') === 0) n = n.slice(String(room).length + 1);
    n = n.replace(/\s+(radiator|thermostat|trv|valve)$/i, '').trim();
    return n || 'Radiator';
  }
  /* The colour band for a temperature (3.86.0), by the one rule for them
     (DashTile.zone.tempClass): under 16 cold, 16 to 21 plain, 21 to 24 warm,
     24 and over hot. Returned as a class: 't-cold', '' ... */
  function tempBand(t) {
    if (t == null || !isFinite(t)) return '';
    var z = tile().zone || {};
    var k = z.tempClass ? z.tempClass(t) : (t < 16 ? 'cold' : t < 21 ? '' : t < 24 ? 'warm' : 'hot');
    return k ? 't-' + k : '';
  }
  /* Where a room's temperature came from, in words for its page. */
  function roomTempSource(rt) {
    if (!rt) return '';
    var n = rt.count, many = n > 1, num = ['', 'one', 'two', 'three', 'four', 'five', 'six'][n] || String(n);
    if (rt.from === 'thermostat') return 'from the thermostat';
    if (rt.from === 'sensor') return many ? 'the average of ' + num + ' temperature sensors' : 'from the temperature sensor';
    if (rt.from === 'presence') return many ? 'the average of ' + num + ' presence sensors' : 'from the presence sensor';
    return many ? 'from ' + num + ' radiator valves, each shown by itself, which often read a degree or so low'
                : 'from the radiator valve, which often reads a degree or so low';
  }

  /* ── one room's state ──────────────────────────────────────────────── */
  /* def: the room's rooms.json entry. byId: id -> device. opts.notRoomTemp:
     ids of thermostats that do not measure the room's air (Settings), left
     out of the temperature as the Heating page leaves them out. */
  function summarise(def, byId, opts) {
    def = def || {};
    var roomName = (opts && opts.room) || '', now = opts && opts.now;
    // A device switched off in Indigo is left out: it was turned off on
    // purpose (a retired camera's sensors), so it is neither counted as on
    // or open nor reported as not reading for ever (3.81.1).
    var off = function (d) { return !!d && d.enabled === false; };
    // A lock is a lock, whichever list it is in: never a light or a switch
    // that is on, and never a door that is open.
    var t = tile(), isLock = function (d) { return !!(t.isLock && t.isLock(d)); };
    var listed = function (key) {
      return (def[key] || []).map(function (id) { return byId[id]; })
        .filter(function (d) { return d && !off(d); });
    };
    var pick = function (key) { return listed(key).filter(function (d) { return !isLock(d); }); };
    var lit = 0, open = [], openIds = [], wet = 0, moving = false, present = false, fire = false, fireHeats = null;
    // One that stands in two of the room's lists is open once.
    var isOpen = function (name, id) { if (openIds.indexOf(Number(id)) < 0) { open.push(name); openIds.push(Number(id)); } };
    // What cannot be read, each thing by itself, so that one which can wait
    // never hides one which cannot. sure: a fault whatever its plugin calls
    // it, as for a garage door, a radiator, or a device that has no reading
    // and gives no reason.
    var mute = [];
    var dumb = function (d, sure) { mute.push({ d: d, sure: !!sure || believed(d, now) }); };
    // How each window and door this room reads was judged (true open, false
    // shut, null not reading), by id, so the plan draws a placed one exactly
    // as the room's words read it (review 16-12-2026).
    var seen = {};
    // Lights are the room page's Lights list, less anything open-loop: a
    // device whose state is only the last command sent (the RF fire) is not
    // a light that is on. The fire says so only when its plug was measured.
    var openLoop = {};
    (def.openLoop || []).forEach(function (id) { openLoop[id] = true; });
    // Its heater, or only its flames: null where nobody can say.
    var burns = function (d) {
      fire = String(d.name || 'the fire');
      fireHeats = t.fireHeats ? t.fireHeats(d) : null;
    };
    var measuredOn = function (d) {
      var m = String(((d.states || {}).measuredState) || '').toLowerCase();
      if (believed(d, now) && m === 'on' && !fire) burns(d);
      else if (!believed(d, now)) dumb(d);
    };
    // Other switches (3.83.0) and a fan among the lights (3.110.0): named when
    // on, never counted as lights.
    var switchesOn = [];
    pick('lights').forEach(function (d) {
      if (openLoop[d.id]) { measuredOn(d); return; }
      var r = reading(d, now);
      if (r === null) dumb(d);
      else if (r && isFan(d)) switchesOn.push(switchWords(d.name, roomName));
      else if (r) lit++;
    });
    // The room's Fire section (review 16-12-2026), the documented home for a
    // fire: read the same way, by its measured plug where it has one, else
    // by its own on/off.
    pick('fire').forEach(function (d) {
      if (openLoop[d.id] || 'measuredState' in (d.states || {})) { measuredOn(d); return; }
      var r = reading(d, now);
      if (r === null) dumb(d);
      else if (r && !fire) burns(d);
    });
    pick('switches').forEach(function (d) {
      var r = reading(d, now);
      if (r === null) { if (!(t.withMachine && t.withMachine(t.quiet(d, now), t.mustStayOn(d), d.name))) dumb(d); }
      else if (r) switchesOn.push(switchWords(d.name, roomName));
    });
    var unlocked = [], jammed = [], stopped = [], locks = [];
    ['lights', 'switches', 'plugs', 'windows', 'motion', 'sensors'].forEach(function (key) {
      listed(key).forEach(function (d) { if (isLock(d) && !d.checking && locks.indexOf(d) < 0) locks.push(d); });
    });
    locks.forEach(function (d) {
      var nc = root.NightCheckView, k = !believed(d, now) ? 'unknown' : nc && nc.readLock ? nc.readLock(d, now).key : reading(d, now) ? 'locked' : 'unlocked';
      if (k === 'unknown') dumb(d, true); else if (k !== 'locked') (k === 'jammed' ? jammed : unlocked).push(d);
    });
    // What must stay on (Settings), and is off.
    ['lights', 'switches', 'plugs', 'tv'].forEach(function (key) {
      pick(key).forEach(function (d) { if (t.mustStayOn && t.mustStayOn(d) && reading(d, now) === false && stopped.indexOf(d) < 0) stopped.push(d); });
    });
    // The TV is off at the wall as often as not: only an error is said. On standby it is not on (DashTile.playing).
    var playing = [], running = [], work = t.playing ? t.playing(pick('tv'), now) : pick('tv');
    pick('tv').forEach(function (d) {
      if (reading(d, now)) { if (work.indexOf(d) >= 0) playing.push(d); } else if (!believed(d, now) && (String(d.errorState || '').trim() || t.mustStayOn(d))) dumb(d);
    });
    // A washing machine or a fridge, by the rule its row on the room's page has.
    var needsLook = [];
    (def.appliances || []).forEach(function (a) {
      var x = a && (a.monitorId || a.cycleId) && tile().appliance ? tile().appliance(a, byId, now) : null;
      if (!x) return;
      if (x.running) running.push(x.name);
      if (x.trouble) needsLook.push(x.name);
      else if (x.stopped) { if (stopped.indexOf(x.plug) < 0) stopped.push(x.plug); }
      else if (x.quiet && !x.byDesign && x.quiet.why !== 'disabled') mute.push({ d: x.plugQuiet ? x.plug : x.d, sure: x.fault && !x.later });
    });
    pick('windows').forEach(function (d) {
      var r = reading(d, now);
      seen[d.id] = r;
      if (r === null) dumb(d);
      else if (r) isOpen(d.name, d.id);
    });
    // One that is there for its figures is not on or off: it is wrong only
    // when it cannot be read, or its figures are hours old.
    ['motion', 'sensors'].forEach(function (key) {
      pick(key).forEach(function (d) {
        var r = reading(d, now), k = sensorKind(d);
        if (key === 'sensors' ? t.forFigures(d) : t.gauge(d)) {
          if (!believed(d, now)) dumb(d); else if (airStale(d, now)) dumb(d, true);
          return;
        }
        if (k === 'open') seen[d.id] = r;
        if (r === null) { dumb(d); return; }
        if (!r) return;
        if (k === 'wet') wet++;
        else if (k === 'open') isOpen(d.name, d.id);
        else { moving = true; present = present || t.tellsPresence(d); }        // somebody is there, asleep or not
      });
    });
    // A radiator or a floor that does not measure the room can fail all the same,
    // and an air purifier among the extras.
    var notRoom = ((opts && opts.notRoomTemp) || []).map(Number), zone = t.zone || {};
    pick('radiators').forEach(function (d) {
      if (notRoom.indexOf(Number(d.id)) >= 0 && (!believed(d, now) || (zone.notLive && zone.notLive(d)) || (zone.stale && zone.stale(d, now)))) dumb(d, true);
    });
    pick('extras').forEach(function (d) {
      var s = d.states || {}, purifier = ['pm25', 'filterLife', 'fanLevel'].every(function (k) { return s[k] !== undefined; });
      if (purifier && (String(d.errorState || '').trim() || !/^(true|1|on|yes)$/i.test(String(s.deviceOnline)))) dumb(d, true);
    });
    // A door the GarageDoor plugin reports (its own doorState), as the room
    // page's door tile reads it: anything but closed is open.
    (def.doors || []).forEach(function (door) {
      if (!door) return;
      if (!door.deviceId) {
        // An older relay-pulse door: its contact says open or shut, read as
        // the room page's door tile reads it. Its contact is kept out of
        // `windows`, so this is the only place it is counted.
        if (!door.statusContactId) return;
        var cd = byId[Number(door.statusContactId)];
        if (off(cd)) return;
        var cr = reading(cd, now);
        seen[Number(door.statusContactId)] = cr === null ? null : cr === !!door.openWhenContactOnState;
        if (cr === null) { dumb(cd, true); return; }
        if (cr === !!door.openWhenContactOnState) {
          var cl = String(door.label || (cd && cd.name) || 'Door');
          isOpen(cl + (/\bdoor\b/i.test(cl) ? '' : ' door'), door.statusContactId);
        }
        return;
      }
      var d = byId[Number(door.deviceId)];
      if (off(d)) return;
      if (!believed(d, now)) { dumb(d, true); seen[Number(door.deviceId)] = null; return; }
      var raw = (d.states || {})[door.state || 'doorState'];
      var stands = root.DashAction && root.DashAction.doorTile ? root.DashAction.doorTile(raw) : { key: String(raw || '').toLowerCase() };
      seen[Number(door.deviceId)] = stands.key === 'unknown' ? null : stands.key !== 'closed';
      if (stands.key === 'unknown') dumb(d, true);
      else if (stands.key !== 'closed') {
        isOpen(String(door.label || d.name || 'Door') + (/\bdoor\b/i.test(door.label || d.name || '') ? '' : ' door'), door.deviceId);
      }
    });
    // The room's air temperature, as its page shows it (3.84.0).
    var air = airSources(def, byId, opts), rt = air.rt;
    // One that stands in two of the room's lists is one device.
    var each = [];
    mute.concat(air.mute).forEach(function (x) {
      var same = x.d && each.filter(function (y) { return y.d === x.d; })[0];
      if (same) same.sure = same.sure || x.sure; else each.push(x);
    });
    return {
      lightsOn: lit, switchesOn: switchesOn, open: open, openIds: openIds, seen: seen, wet: wet, moving: moving, present: present, fire: fire, fireHeats: fireHeats, unread: each.length, mute: each, needsLook: needsLook, unlocked: unlocked, jammed: jammed, stopped: stopped, playing: playing, running: running,
      temp: rt ? rt.temp : null,
      humidity: rt && rt.temp != null && rt.humidity != null ? rt.humidity : null,
      parts: rt && rt.temp == null && rt.parts && rt.parts.length > 1 ? rt.parts : null,
      heating: rt ? rt.heating : false,
      cooling: rt ? rt.cooling : false
    };
  }

  /* What is open, by kind: a contact whose name says door is a door, the
     rest windows. "a window open", "2 windows and a door open". inside: they
     are inside doors, and say so. */
  function openWords(names, inside) {
    var doors = names.filter(function (n) { return /\bdoor\b/i.test(n); }).length;
    var wins = names.length - doors, parts = [];
    if (wins) parts.push(wins === 1 ? 'a window' : wins + ' windows');
    if (doors) parts.push(doors === 1 ? (inside ? 'an inside door' : 'a door') : doors + (inside ? ' inside doors' : ' doors'));
    return parts.length ? joinAnd(parts) + ' open' : '';
  }
  /* "water found, 2 lights on, a window open, movement, 20.5\u00b0 and
     heating". "All quiet" only when every device in the room can be read:
     a room with a sensor not reading says so instead. */
  function words(s) {
    var bits = [];
    if (s.wet) bits.push('water found');
    if (s.fire) bits.push(fireWords(s.fire));
    if (s.lightsOn) bits.push(plural(s.lightsOn, 'light') + ' on');
    (s.switchesOn || []).forEach(function (n) { bits.push(n + ' on'); });
    if (s.open.length) bits.push(openWords(s.open));
    if (s.moving) bits.push(s.present ? 'occupied' : 'movement');
    var w = (root.DashTile || {}).words;
    [[s.unlocked, 'a door unlocked', ' doors unlocked'], [s.jammed, 'a lock jammed', ' locks jammed']].forEach(function (l) {
      if (l[0] && l[0].length) bits.push(l[0].length === 1 ? l[1] : l[0].length + l[2]);
    });
    (s.stopped || []).forEach(function (d) { bits.push(w.said(String(d.name).replace(/\s+plug$/i, '')) + ' off, which must stay on'); });
    (s.needsLook || []).forEach(function (n) { bits.push(w.said(n) + (w.isAre(n) === 'are' ? ' need a look' : ' needs a look')); });
    if (s.unread) bits.push(s.unread === 1 ? 'a device not reading' : s.unread + ' devices not reading');
    var temp = [];
    if (s.temp != null) temp.push(root.DashUI.deg(s.temp) + '\u00b0');
    if (s.temp != null && s.humidity != null) temp.push(s.humidity + '% humidity');
    if (s.temp != null && s.heating) temp.push('heating');
    if (s.temp != null && s.cooling) temp.push('cooling');
    // Two or more radiators, each by itself: "bedroom radiator 16.3\u00b0
    // and kitchen radiator 17.7\u00b0 heating".
    if (s.temp == null && s.parts) {
      temp = s.parts.map(function (p) {
        var kind = p.valve === false ? 'thermostat' : 'radiator', n = p.name.toLowerCase();
        return n + (n.slice(-kind.length) === kind ? '' : ' ' + kind) + ' ' + (p.temp == null ? 'not reading' : root.DashUI.deg(p.temp) + '\u00b0' + (p.heating ? ' heating' : ''));
      });
    }
    if (!bits.length) return 'all quiet' + (temp.length ? ', ' + joinAnd(temp) : '');
    return joinAnd(bits.concat(temp));
  }
  /* An open-loop device measured on: "the fire on" for a fire, else its name. */
  function fireWords(name) {
    name = String(name || '');
    return /\bfire\b/i.test(name) || !name ? 'the fire on' : name + ' on';
  }
  function busy(s) { return !!(s && (s.wet || s.fire || s.lightsOn || (s.switchesOn || []).length || s.open.length || s.moving)); }
  /* A fan that a room lists among its lights is not one; a fan's light is. */
  function isFan(d) {
    var n = String((d && d.name) || '');
    return /\bfans?\b/i.test(n) && !/\b(light|lamp)s?\b/i.test(n);
  }
  /* A switch's name as words: the room's name and a trailing "Switch" taken
     off, in lower case. "En Suite Floor Heating Switch" in the En Suite is
     "floor heating". */
  function switchWords(name, room) {
    var n = String(name || '').trim();
    if (room && n.toLowerCase().indexOf(String(room).toLowerCase() + ' ') === 0) n = n.slice(String(room).length + 1);
    n = n.replace(/\s+switch$/i, '').trim();
    return (n || 'a switch').toLowerCase();
  }

  /* ── geometry ──────────────────────────────────────────────────────── */
  function bbox(pts) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) {
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]);
      x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /* The area-weighted middle of an outline. An L-shaped room's middle can
     fall outside it, which is why a room may give its own label point. */
  function centre(pts) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length], k = p[0] * q[1] - q[0] * p[1];
      a += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k;
    }
    if (Math.abs(a) < 1e-6) { var b = bbox(pts); return [b.x + b.w / 2, b.y + b.h / 2]; }
    return [cx / (3 * a), cy / (3 * a)];
  }
  /* Is a point inside an outline (ray casting)? */
  function inside(pt, poly) {
    var c = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  /* The stretches from left to right that lie inside an outline at height y. */
  function across(pts, y) {
    var xs = [], out = [];
    pts.forEach(function (p, i) {
      var q = pts[(i + 1) % pts.length];
      if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]));
    });
    xs.sort(function (m, n) { return m - n; });
    for (var i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
    return out;
  }
  /* What two lists of stretches have in common. */
  function meet(a, b) {
    var out = [];
    a.forEach(function (p) {
      b.forEach(function (q) {
        var lo = Math.max(p[0], q[0]), hi = Math.min(p[1], q[1]);
        if (hi >= lo) out.push([lo, hi]);
      });
    });
    return out;
  }
  /* The stretches that stay inside all the way from y0 down to y1. */
  function band(pts, y0, y1) {
    var ys = [y0, y1];
    pts.forEach(function (p) { if (p[1] > y0 && p[1] < y1) ys.push(p[1] - 0.01, p[1] + 0.01); });
    return ys.map(function (y) { return across(pts, y); }).reduce(meet);
  }
  /* The point of a list of stretches nearest to x, or null. */
  function nearest(list, x) {
    var best = null;
    list.forEach(function (p) {
      var v = Math.min(Math.max(x, p[0]), p[1]);
      if (best === null || Math.abs(v - x) < Math.abs(best - x)) best = v;
    });
    return best;
  }
  /* Where a block of centred lines goes: the place nearest to `at` where
     every line, with `gap` round it, is inside the walls, or null. A line is
     { w: its width, lead: room before it for the movement dot, size: its
     type }; the answer is each line's middle and foot. The lines stand under
     one another where they can; in a room with a corner cut out of it each
     may move over by up to a letter or two. */
  function settle(lines, pts, at, gap) {
    var b = bbox(pts), step = lines[0].size / 5, best = null, cost = Infinity;
    var total = lines.reduce(function (n, l) { return n + l.size * 1.25; }, 0);
    if (total > b.h || lines.some(function (l) { return l.lead + l.w + gap * 2 > b.w; })) return null;
    for (var y0 = b.y; y0 + total <= b.y + b.h + step; y0 += step) {
      var y = y0, off = y0 + total / 2 - at[1], feet = [];
      var free = lines.map(function (l) {
        var foot = y + l.size * 0.9;
        y += l.size * 1.25;
        feet.push(foot);
        return band(pts, foot - l.size * 0.8 - gap, foot + l.size * 0.22 + gap)
          .map(function (p) { return [p[0] + gap + l.lead + l.w / 2, p[1] - gap - l.w / 2]; })
          .filter(function (p) { return p[1] >= p[0]; });
      });
      if (free.some(function (p) { return !p.length; })) continue;
      var x = nearest(free.reduce(meet), at[0]);
      var xs = free.map(function (p) { return x === null ? nearest(p, at[0]) : x; });
      var spread = Math.max.apply(null, xs) - Math.min.apply(null, xs);
      if (spread > lines[0].size * 1.2) continue;
      var move = xs[0] - at[0], c = off * off + move * move + spread * spread * 9;
      if (c < cost) {
        cost = c;
        best = xs.map(function (v, i) { return { x: v, y: feet[i] }; });
      }
    }
    return best;
  }
  /* The place nearest to `want` for a dot of radius `rad` that is inside the
     walls and clear of the words, or null. A word is { x: its middle, y: its
     foot, w: its width, size: its type }. */
  function clearOf(texts, pts, want, rad, gap) {
    var b = bbox(pts), best = null, cost = Infinity;
    for (var y = b.y + rad; y <= b.y + b.h - rad; y += rad / 4) {
      var free = band(pts, y - rad - gap, y + rad + gap).map(function (p) { return [p[0] + rad + gap, p[1] - rad - gap]; });
      texts.forEach(function (t) {
        if (t.y + t.size * 0.22 + gap < y - rad || t.y - t.size * 0.8 - gap > y + rad) return;
        var half = t.w / 2 + gap + rad;
        free = free.reduce(function (out, p) {
          return out.concat([[p[0], Math.min(p[1], t.x - half)], [Math.max(p[0], t.x + half), p[1]]]);
        }, []);
      });
      var x = nearest(free.filter(function (p) { return p[1] >= p[0]; }), want.x);
      if (x === null) continue;
      var c = (x - want.x) * (x - want.x) + (y - want.y) * (y - want.y);
      if (c < cost) { cost = c; best = { x: x, y: y, r: rad }; }
    }
    return best;
  }
  /* Does any of the words stand on a line the plan draws, such as a roof ridge? */
  function meetsLine(texts, lines) {
    return (lines || []).some(function (l) {
      var b = bbox([l.from, l.to]);
      return texts.some(function (t) {
        return b.x <= t.x + t.w / 2 && b.x + b.w >= t.x - t.w / 2 && b.y <= t.y + t.size * 0.22 && b.y + b.h >= t.y - t.size * 0.8;
      });
    });
  }
  function f(v) { return Math.round(v * 10) / 10; }
  function up(v) { return Math.ceil(v * 10 - 1e-6) / 10; }   // a type size, never rounded under its floor
  function ptsAttr(pts) { return pts.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' '); }

  /* A placed lamp or sensor with no kind given: a dimmer, a relay or
     anything with brightness or colour is a light, the rest sensors. */
  function markKind(d) {
    var st = d.states || {}, cls = String(d['class'] || '');
    if (d.brightness != null || st.brightnessLevel != null || d.supportsColor) return 'light';
    if (/Dimmer|Relay/.test(cls)) return 'light';
    return 'motion';
  }
  /* id -> true (open), false (shut) or null (not reading), as the rooms'
     own words judged each window and door (summarise's seen). */
  function judgedOpenings(states) {
    var out = {};
    Object.keys(states || {}).forEach(function (n) {
      var sn = (states[n] && states[n].seen) || {};
      Object.keys(sn).forEach(function (id) {
        // Should two rooms list one device, not reading wins, then open.
        if (!(id in out) || sn[id] === null || (sn[id] === true && out[id] === false)) out[id] = sn[id];
      });
    });
    return out;
  }
  /* A placed opening: true open, false shut, null not reading. One with no
     sensor (3.91.0) is always shut. One a room reads is drawn as that room
     reads it, so a relay door whose contact is off when open is open on the
     wall as in the words (review 16-12-2026). A device not in Indigo is not
     reading. Otherwise: a door the GarageDoor plugin reports (3.90.0) by its
     own doorState, anything but closed or unknown open; else its on/off. */
  function openingState(o, d, judged, now) {
    if (o.id == null) return false;
    if (!d) return null;
    if (judged && Object.prototype.hasOwnProperty.call(judged, String(o.id))) return judged[String(o.id)];
    var ds = (d.states || {}).doorState;
    if (ds != null) {
      var dk = !believed(d, now) ? 'unknown'
        : (root.DashAction && root.DashAction.doorTile ? root.DashAction.doorTile(ds).key : String(ds).toLowerCase());
      return dk === 'closed' ? false : dk === 'unknown' ? null : true;
    }
    return reading(d, now);
  }
  /* Names of the placed windows and doors that cannot be read, and the ids
     the plan names that are not in Indigo, for the note under the plan. */
  function placedProblems(plan, byId, states, now) {
    var judged = judgedOpenings(states), unread = [], missing = [];
    (plan && plan.openings || []).forEach(function (o) {
      if (o.id == null) return;
      var d = byId[o.id];
      if (!d) { if (missing.indexOf(o.id) < 0) missing.push(o.id); return; }
      if (d.enabled === false) return;
      if (openingState(o, d, judged, now) === null) unread.push(String(d.name || 'Window or door'));
    });
    (plan && plan.marks || []).forEach(function (m) {
      if (!byId[m.id] && missing.indexOf(m.id) < 0) missing.push(m.id);
    });
    (plan && plan.rooms || []).forEach(function (r) {
      (r.readings || []).forEach(function (p) {
        if (!byId[p.id] && missing.indexOf(p.id) < 0) missing.push(p.id);
      });
    });
    return { unread: unread, missing: missing };
  }

  /* ── the picture ───────────────────────────────────────────────────── */
  /* plan: the floor plan. states: room name -> summarise() result, or absent
     before the first poll (then nothing is coloured). opts.scale: screen
     pixels to one plan unit, so the words are the theme's own sizes on the
     screen and never under the smallest. opts.measure(text, px, bold): how
     wide a word is there; without it the width is reckoned from its letters.
     opts.now: when the devices in opts.byId were read.
     A line that has no place inside its room's walls is left out (the
     colours say it, and the list below says it all). */
  var PX = [17, 15, 13, 12];
  function svg(plan, states, opts) {
    states = states || {};
    var W = plan.width, H = plan.height, out = [];
    var scale = (opts && opts.scale > 0) ? opts.scale : 1;
    var measure = (opts && opts.measure) || function (t, px) { return t.length * px * 0.58; };
    var last = PX.length - 1, first = 0, small = PX[last];
    while (first < last && PX[first] > W / 36 * scale + 0.5) first++;
    var clear = [3 / scale + 1.5, 1.5 / scale + 1.5];   // from the wall's own line, and at a pinch
    var base = Math.max(W / 36, 10 / scale);       // the measure of the drawn marks
    out.push('<svg class="fp" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Floor plan">');
    (plan.shapes || []).forEach(function (s) {
      out.push('<polygon class="fp-fixture" points="' + ptsAttr(s.points) + '"/>');
      if (s.label) {
        // At the smallest size, so a porch or wardrobe that has room keeps
        // its name on a phone.
        var lab = settle([{ w: measure(s.label, small, false) / scale, lead: 0, size: small / scale }], s.points, centre(s.points), 1.5 / scale);
        if (lab) {
          out.push('<text class="fp-fixlab" x="' + f(lab[0].x) + '" y="' + f(lab[0].y) + '" font-size="' + up(small / scale) + '">' +
                   esc(s.label) + '</text>');
        }
      }
    });
    // A window or door drawn on its wall (3.88.1) says it is open there, so
    // it does not also turn the room's outline red: the outline is for what
    // is open somewhere the plan does not place.
    var onWall = {};
    if (opts && opts.byId) {
      (plan.openings || []).forEach(function (o) {
        var d = opts.byId[o.id];
        if (d && d.enabled !== false) onWall[o.id] = true;
      });
    }
    (plan.rooms || []).forEach(function (r, idx) {
      var s = states[r.room], cls = 'fp-room';
      if (s) {
        if (s.lightsOn || s.fire) cls += ' lit';
        var unplaced = s.open.length - (s.openIds || []).filter(function (id) { return onWall[id]; }).length;
        if (unplaced > 0) cls += ' open';
        if (s.wet) cls += ' wet';
        if (s.unread) cls += ' unread';
      }
      var c = r.at || centre(r.points);
      // No label given is the room's name; an empty one is none (a lobby
      // drawn as a second outline of the hall).
      var name = r.label == null ? r.room : r.label;
      // `loss`: how much a shorter way of saying it leaves out (see below).
      var temps = [], loose = [], marks = [], spots = [], taken = [];
      if (name && s) {
        if (s.temp != null) {
          // The temperature in its band's colour, then the humidity where the
          // room's source measures it (3.87.0): fullest first.
          var tt = root.DashUI.deg(s.temp) + '\u00b0', band0 = tempBand(s.temp);
          var tk = 'fp-temp' + (s.heating ? ' heat' : ''), alone = tk + (band0 ? ' ' + band0 : '');
          if (s.humidity != null) {
            temps.push({ loss: 0, k: tk, segs: [{ t: tt, k: band0 || 'fp-tnum' }, { t: ' \u00b7 ' + s.humidity + '%', k: 'fp-hum' }]
              .concat(s.heating ? [{ t: ' heating', k: '' }] : []) });
          }
          var dry = s.humidity != null ? 2 : 0;
          if (s.heating) temps.push({ loss: dry, t: tt + ' heating', k: alone });
          temps.push({ loss: dry + (s.heating ? 8 : 0), t: tt, k: alone });
        }
        // Radiators shown each by itself: at its own place when the plan
        // gives one (readings) and there is room for it there, moved over a
        // little in a narrow hall; else together on one line under the name.
        loose = (s.parts || []).filter(function (part) {
          var own = (r.readings || []).filter(function (x) { return x.id === part.id; })[0];
          if (!own) return true;
          var t = part.temp == null ? 'not reading' : root.DashUI.deg(part.temp) + '\u00b0';
          var pf = small / scale, w = measure(t, small, !!(part.heating || tempBand(part.temp))) / scale, y = own.at[1] + pf / 3;
          var x = nearest(band(r.points, y - pf * 0.8, y + pf * 0.1).map(function (q) { return [q[0] + 1 + w / 2, q[1] - 1 - w / 2]; })
            .filter(function (q) { return q[1] >= q[0]; }), own.at[0]);
          if (x === null) return true;
          taken.push({ x: x, y: y, w: w, size: pf });
          spots.push('<text class="fp-temp fp-spot' + (part.heating ? ' heat' : '') + (tempBand(part.temp) ? ' ' + tempBand(part.temp) : '') +
                     '" x="' + f(x) + '" y="' + f(y) + '" font-size="' + up(pf) + '">' + esc(t) + '</text>');
          return false;
        });
        if (loose.length) {
          // One line, each number in its own band's colour.
          var segs = [];
          loose.forEach(function (p, i) {
            if (i) segs.push({ t: ' \u00b7 ', k: '' });
            segs.push(p.temp == null ? { t: 'not reading', k: '' } : { t: root.DashUI.deg(p.temp) + '\u00b0', k: tempBand(p.temp) });
          });
          var anyHeat = loose.some(function (p) { return p.heating; });
          var lk = 'fp-temp' + (anyHeat ? ' heat' : '');
          if (anyHeat) temps.push({ loss: 0, segs: segs.concat([{ t: ' heating', k: '' }]), k: lk });
          temps.push({ loss: anyHeat ? 8 : 0, segs: segs, k: lk });
        }
        if (s.wet) marks.push('water found');
        if (s.lightsOn) marks.push(plural(s.lightsOn, 'light') + ' on');
        (s.switchesOn || []).forEach(function (n) { marks.push(n + ' on'); });
        if (s.fire) marks.push(fireWords(s.fire));
        if (s.open.length) marks.push(openWords(s.open));
        if (s.unread) marks.push('not reading');
      }
      // Every way the room could say it, and of those with a place inside its
      // walls the one that leaves out least is drawn. The room's size is the
      // least loss, then the humidity, what is on (the colours say that too),
      // the word heating, the name (a room too small for both shows its
      // temperature), the temperature, and last of all water found. The list
      // below and the link's own words say it all.
      var title = name ? { t: name, k: 'fp-name' } : null, sets = [];
      if (title) {
        var mark = marks.map(function (t) { return { t: t, k: 'fp-mark' }; });
        var sizes = [[1, []]].concat(r.size ? [[0, [{ t: r.size, k: 'fp-size' }]]] : []);
        var ons = [[s && s.wet ? 64 : mark.length ? 4 : 0, []]];
        if (mark.length) ons.push([0, [{ t: marks.join(' \u00b7 '), k: 'fp-mark' }]]);
        if (mark.length > 1) ons.push([0.5, mark]);
        if (mark.length > 1 && s.wet) ons.push([4, [mark[0]]]);
        [[0, [title]], [16, []]].forEach(function (nm) {
          sizes.forEach(function (sz) {
            ons.forEach(function (on) {
              temps.map(function (t) { return [t.loss, [t]]; }).concat([[temps.length ? 32 : 0, []]]).forEach(function (tm) {
                var set = nm[1].concat(sz[1], tm[1], on[1]);
                // A size or a light on means nothing without the name; a leak does.
                if (set.length && (nm[1].length || !sz[1].length && (s && s.wet || !on[1].length))) sets.push({ loss: nm[0] + sz[0] + on[0] + tm[0], roomy: !sz[0], lines: set });
              });
            });
          });
        });
        sets.sort(function (m, n) { return m.loss - n.loss; });
      }
      // The fullest of them that has a place, `lead` being the room kept
      // before its first line. At the picture's own size or one step smaller;
      // only a room too small for anything there goes down to the smallest.
      var choose = function (lead) {
        var got = null;
        [PX.slice(first, first + 2), PX.slice(first + 2)].some(function (sizes) {
          return sets.some(function (set) {
            return clear.some(function (gap, roomy) {
              return !(roomy && set.roomy) && sizes.some(function (px) {
                var lines = set.lines.map(function (l, i) {
                  var p = l === title ? px : PX[Math.min(PX.indexOf(px) + 1, last)];
                  var wide = (l.segs || [l]).reduce(function (n, g) {
                    return n + measure(g.t, p, g.k !== 'fp-hum' && /name|mark|heat|t-/.test(l.k + ' ' + (l.segs ? g.k : '')));
                  }, 0);
                  return { l: l, w: wide / scale, lead: i ? 0 : lead, size: p / scale };
                });
                var at = settle(lines, r.points, c, gap);
                if (at) got = { set: set, px: px, lines: lines.map(function (n, i) { n.x = at[i].x; n.y = at[i].y; return n; }) };
                return !!at;
              });
            });
          });
        });
        return got;
      };
      // Movement: a dot before the first line. It never costs a room a word
      // or a size, or a name would go each time somebody walks in: where the
      // two have no place side by side, the dot takes the nearest clear place
      // in the room, or stands over the words with those moved down a little.
      // Only a room too small for that gives up words for it, and one too
      // small for even a small dot has none (its row in the list says it).
      var dotR = 5 / scale, dotGap = 5 / scale, dot = null, said = choose(0);
      var before = function (n) { return { x: n.x - n.w / 2 - dotGap - dotR, y: n.y - n.size * 0.35, r: dotR }; };
      var clearDot = function (texts, want) {
        return clearOf(texts, r.points, want, dotR, clear[1]) || clearOf(texts, r.points, want, 3.5 / scale, clear[1]);
      };
      var dotOver = function (rad) {
        var at = settle([{ w: rad * 2, lead: 0, size: rad * 2 }].concat(said.lines), r.points, c, clear[1]);
        if (!at) return null;
        said.lines.forEach(function (n, i) { n.x = at[i + 1].x; n.y = at[i + 1].y; });
        return { x: at[0].x, y: at[0].y - rad * 0.6, r: rad };
      };
      if (s && s.moving) {
        var beside = said && choose(dotR * 2 + dotGap);
        var asGood = beside && beside.set === said.set && beside.px === said.px && !meetsLine(beside.lines, plan.lines);
        if (said && !asGood) dot = clearDot(said.lines.concat(taken), before(said.lines[0])) || dotOver(dotR) || dotOver(3.5 / scale);
        if (!dot && beside) { said = beside; dot = before(said.lines[0]); }
        if (!dot) { said = null; dot = clearDot(taken, { x: c[0], y: c[1] }); }
      }
      var kept = said ? said.lines : [];
      var label = r.room + ': ' + (s ? words(s) : 'not read yet');
      out.push('<a class="fp-link" data-fp="plan:' + idx + '" href="room.html?room=' + encodeURIComponent(r.room) +
               '" aria-label="' + esc(label) + '">');
      out.push('<polygon class="' + cls + '" points="' + ptsAttr(r.points) + '"/>');
      kept.forEach(function (n) {
        var l = n.l;
        var body = l.segs ? l.segs.map(function (g) { return g.k ? '<tspan class="' + g.k + '">' + esc(g.t) + '</tspan>' : esc(g.t); }).join('') : esc(l.t);
        out.push('<text class="' + l.k + '" x="' + f(n.x) + '" y="' + f(n.y) + '" font-size="' + up(n.size) + '">' + body + '</text>');
      });
      if (dot) out.push('<circle class="fp-move" cx="' + f(dot.x) + '" cy="' + f(dot.y) + '" r="' + f(dot.r) + '"/>');
      out = out.concat(spots);
      out.push('</a>');
    });
    // Windows and doors where they are on the walls (3.89.0), drawn as a
    // plan draws them rather than in colour. Shut: a thin line on the wall.
    // Open: a gap in the wall and, for a hinged one, its leaf swung 20
    // degrees outwards from its hinge (`from`, or `to` with hinge "to"). A
    // sliding door shows the gap alone. Not reading: a dashed line. A
    // sensor switched off in Indigo is not drawn.
    // Plain dashed lines, such as a roof ridge (3.91.0).
    (plan.lines || []).forEach(function (l) {
      out.push('<line class="fp-line" x1="' + f(l.from[0]) + '" y1="' + f(l.from[1]) + '" x2="' + f(l.to[0]) + '" y2="' + f(l.to[1]) +
               '" stroke-width="' + f(Math.max(base * 0.08, 1.5 / scale)) + '" stroke-dasharray="' + f(base * 0.6) + ' ' + f(base * 0.4) + '"/>');
    });
    var byId = (opts && opts.byId) || null;
    if (byId) {
      var lw = Math.max(base * 0.14, 2 / scale), gw = Math.max(base * 0.3, 5 / scale);
      var judged = judgedOpenings(states);
      (plan.openings || []).forEach(function (o) {
        var d = o.id == null ? { name: o.label || 'Door or window with no sensor' } : byId[o.id];
        if (d && d.enabled === false) return;
        var r = openingState(o, d, judged, opts.now);
        var cls = r === true ? 'open' : r === false ? 'shut' : 'unread';
        var who = d ? String(d.name || 'Window or door') : String(o.label || 'Device ' + o.id) + ' (device ' + o.id + ' is not in Indigo)';
        var title = '<title>' + esc(who + (o.id == null ? '' : !d ? ': not reading' : r === true ? ': open' : r === false ? ': shut' : ': not reading')) + '</title>';
        var seg = ' x1="' + f(o.from[0]) + '" y1="' + f(o.from[1]) + '" x2="' + f(o.to[0]) + '" y2="' + f(o.to[1]) + '"';
        // A short mark across the wall at each end, so a shut one still shows
        // where it is.
        var jx = o.to[0] - o.from[0], jy = o.to[1] - o.from[1], jl = Math.sqrt(jx * jx + jy * jy) || 1;
        var px = -jy / jl * gw * 0.7, py = jx / jl * gw * 0.7;
        var jambs = [o.from, o.to].map(function (p) {
          return '<line class="fp-jamb" x1="' + f(p[0] - px) + '" y1="' + f(p[1] - py) + '" x2="' + f(p[0] + px) + '" y2="' + f(p[1] + py) +
                 '" stroke-width="' + f(lw * 0.8) + '"/>';
        }).join('');
        if (cls !== 'open') {
          out.push('<g class="fp-opening ' + cls + '">' + title + '<line class="fp-glass"' + seg + ' stroke-width="' + f(lw * 0.45) + '"/>' + jambs + '</g>');
          return;
        }
        out.push('<g class="fp-opening open">' + title + '<line class="fp-gap"' + seg + ' stroke-width="' + f(gw) + '"/>' + jambs);
        if (o.kind !== 'sliding' && o.kind !== 'overhead') {
          var h = o.hinge === 'to' ? o.to : o.from, e = o.hinge === 'to' ? o.from : o.to;
          var dx = e[0] - h[0], dy = e[1] - h[1], len = Math.sqrt(dx * dx + dy * dy) || 1;
          var ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
          // Outwards is the side of the wall that lies outside every room;
          // a wall between two rooms keeps the first side unless flip is set.
          var mid = [(h[0] + e[0]) / 2, (h[1] + e[1]) / 2], eps = Math.max(len * 0.05, 2);
          var inRoom = function (p) { return (plan.rooms || []).some(function (rm) { return inside(p, rm.points); }); };
          if (inRoom([mid[0] + nx * eps, mid[1] + ny * eps]) && !inRoom([mid[0] - nx * eps, mid[1] - ny * eps])) { nx = -nx; ny = -ny; }
          if (o.flip) { nx = -nx; ny = -ny; }
          var c15 = Math.cos(Math.PI / 9), s15 = Math.sin(Math.PI / 9);   // 20 degrees (3.89.1)
          var tip = [h[0] + len * (c15 * ux + s15 * nx), h[1] + len * (c15 * uy + s15 * ny)];
          out.push('<line class="fp-leaf" x1="' + f(h[0]) + '" y1="' + f(h[1]) + '" x2="' + f(tip[0]) + '" y2="' + f(tip[1]) +
                   '" stroke-width="' + f(lw) + '"/>');
        }
        out.push('</g>');
      });
      // Single lamps and sensors where they are (3.92.0): a lamp is a ring,
      // filled when on; a motion sensor a smaller ring, filled blue when it
      // sees movement; dashed when not reading.
      (plan.marks || []).forEach(function (m) {
        // A device no longer in Indigo (a sensor swapped for a new one) is
        // drawn as not reading and named under the plan, never left out.
        var d = byId[m.id] || { name: 'Device ' + m.id + ' (not in Indigo)', missing: true };
        if (d.enabled === false) return;
        var kind = m.kind || markKind(d);
        var r = d.missing ? null : reading(d, opts.now);
        var cls = 'fp-dev ' + kind + (r === true ? ' on' : r === false ? '' : ' unread');
        var sees = kind === 'light' ? { on: 'on', off: 'off' } : sensorKind(d) === 'open' ? { on: 'open', off: 'shut' } : (tile().sees && tile().sees(d)) || { on: 'movement', off: 'no movement' };
        var what = ': ' + (r == null ? 'not reading' : String(r ? sees.on : sees.off).toLowerCase());
        out.push('<circle class="' + cls + '" cx="' + f(m.at[0]) + '" cy="' + f(m.at[1]) + '" r="' + f(base * (kind === 'light' ? 0.42 : 0.3)) +
                 '" stroke-width="' + f(Math.max(base * 0.1, 1.5 / scale)) + '"><title>' + esc(String(d.name || 'Device') + what) + '</title></circle>');
      });
    }
    out.push('</svg>');
    return out.join('');
  }

  /* ── the rooms in words, and those not on the plan ─────────────────── */
  /* Every room with something to say, plan rooms first in plan order, then
     the rest alphabetically. A room on the plan twice (a hall and its lobby)
     is listed once. A folder with nothing this page reads (only plugs or
     extras) is left out. */
  function list(plan, rooms, states) {
    var onPlan = [], seen = {};
    ((plan && plan.rooms) || []).forEach(function (r) {
      if (!seen[r.room]) { seen[r.room] = true; onPlan.push(r.room); }
    });
    var reads = function (n) {
      var d = rooms[n] || {};
      return ['lights', 'switches', 'windows', 'motion', 'radiators', 'doors', 'sensors', 'fire'].some(function (k) { return (d[k] || []).length; });
    };
    var others = Object.keys(rooms || {}).filter(function (n) { return !seen[n] && reads(n); }).sort();
    var row = function (n, where) {
      var s = states[n];
      return { room: n, where: where, text: s ? words(s) : 'not read yet', busy: busy(s) };
    };
    return onPlan.filter(function (n) { return rooms[n]; }).map(function (n) { return row(n, 'plan'); })
      .concat(others.map(function (n) { return row(n, 'elsewhere'); }));
  }

  /* Rooms named on the plan that rooms.json does not know: a renamed folder,
     or a typing slip. Said on the page so the outline is not left dead. */
  function unknownRooms(plan, rooms) {
    var out = [];
    ((plan && plan.rooms) || []).forEach(function (r) {
      if (!(rooms || {})[r.room] && out.indexOf(r.room) < 0) out.push(r.room);
    });
    return out;
  }

  root.FloorPlanView = {
    summarise: summarise, airSources: airSources, roomTempSource: roomTempSource, tempBand: tempBand, words: words, openWords: openWords, isFan: isFan, sensorKind: sensorKind, svg: svg, list: list,
    unknownRooms: unknownRooms, placedProblems: placedProblems, markKind: markKind, centre: centre, bbox: bbox, AIR_STALE_MS: AIR_STALE_MS
  };
})(typeof window !== 'undefined' ? window : globalThis);
