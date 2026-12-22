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
 * Version:     2.9 (3.106.1: only a sensor with a temperature counts as not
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
  function believed(d) {
    var t = tile();
    return !!d && !(t.unknownReason && t.unknownReason(d));
  }
  /* true, false, or null for "cannot say": a device that is off in Indigo,
     in error, not heard from, or has no reading. A null is never read as
     off or shut; the room says something is not reading instead. */
  function reading(d) {
    if (!believed(d)) return null;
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
     Returns { temp, humidity, from: 'sensor'|'presence'|'radiator', count,
     heating } or null when nothing in the room measures it. heating is
     whether a live radiator in the room is calling for heat, whichever
     source gave the temperature. */
  function roomTemp(def, byId, opts) {
    return airSources(def, byId, opts).rt;
  }
  /* roomTemp's working, with what it had to leave out: { rt, skipped,
     staleSensors }. skipped counts the radiators and temperature sensors in
     the room's lists that could not be read (in error, not heard, silent
     for 3 hours, no reading) and are not shown some other way, so the room
     says "a device not reading" rather than "all quiet" (review 16-12-2026).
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
    var live = function (key) { return listed(key).filter(function (d) { return believed(d); }); };
    var zone = tile().zone || {};
    var rads = [], parts = [], heating = false, radSkipped = 0, sensSkipped = 0, staleSensors = 0;
    var valves = listed('radiators').filter(function (d) { return !notRoom[d.id]; });
    valves.forEach(function (d) {
      var name = valveName(d.name, opts && opts.room);
      var t = null;
      // A reading the valve has not refreshed for hours is not this room
      // now, and nor is its call for heat.
      if (believed(d) && !(zone.notLive && zone.notLive(d)) && !(zone.stale && zone.stale(d, now))) {
        t = zone.currentTemp ? zone.currentTemp(d) : null;
      }
      if (t == null) {
        radSkipped++;
        parts.push({ id: d.id, name: name, temp: null, heating: false, notReading: true });
        return;
      }
      rads.push(t);
      var heat = !!(zone.heating && zone.heating(d, now));
      if (heat) heating = true;
      parts.push({ id: d.id, name: name, temp: round1(t), heating: heat });
    });
    var air = [];
    listed('sensors').forEach(function (d) {
      if (samples(d) === false) return;
      // 3.106.1: only a device that has a temperature counts. A door or
      // light sensor in the Sensors list never measures the air, so it is
      // not "not reading".
      if (!d.states || !('temperature' in d.states)) return;
      var a = believed(d) && !airStale(d, now) ? airOf(d) : null;
      if (a) { air.push(a); return; }
      sensSkipped++;
      if (believed(d) && airStale(d, now)) staleSensors++;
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
             from: from, count: air.length, heating: heating };
    } else if (valves.length > 1 && rads.length) {
      // Radiator valves are never averaged (3.85.0, CliveS): two in one room
      // sit in different places, as the Hall's by the bedrooms and by the
      // kitchen, so each is shown by itself and the room has no one figure.
      // One that cannot be read is shown as not reading beside the other,
      // never dropped so the other stands for the room.
      rt = { temp: null, humidity: null, from: 'radiator', count: valves.length, heating: heating, parts: parts };
      radSkipped = 0;   // each is named in the parts
    } else if (rads.length === 1) {
      rt = { temp: round1(rads[0]), humidity: null, from: 'radiator', count: 1, heating: heating, parts: parts };
    }
    if (rt && staleSensors) rt.staleSensors = staleSensors;
    return { rt: rt, skipped: radSkipped + sensSkipped, staleSensors: staleSensors };
  }
  /* A valve's own name, the room and "Radiator" taken off: "Hall Bedroom
     Radiator" in the Hall is "Bedroom". */
  function valveName(name, room) {
    var n = String(name || '').trim();
    if (room && n.toLowerCase().indexOf(String(room).toLowerCase() + ' ') === 0) n = n.slice(String(room).length + 1);
    n = n.replace(/\s+(radiator|thermostat|trv|valve)$/i, '').trim();
    return n || 'Radiator';
  }
  /* The colour band for a temperature (3.86.0): the radiator tiles' own
     four bands (DashTile.zone.tempClass): under 16 cold, 16 to 21 plain, 21
     to 24 warm, 24 and over hot. Returned as a class: 't-cold', '' ... */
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
    var roomName = (opts && opts.room) || '';
    // A device switched off in Indigo is left out: it was turned off on
    // purpose (a retired camera's sensors), so it is neither counted as on
    // or open nor reported as not reading for ever (3.81.1).
    var off = function (d) { return !!d && d.enabled === false; };
    var pick = function (key) {
      return (def[key] || []).map(function (id) { return byId[id]; })
        .filter(function (d) { return d && !off(d); });
    };
    var unread = 0, lit = 0, open = [], openIds = [], wet = 0, moving = false, fire = false;
    // How each window and door this room reads was judged (true open, false
    // shut, null not reading), by id, so the plan draws a placed one exactly
    // as the room's words read it (review 16-12-2026).
    var seen = {};
    // Lights are the room page's Lights list, less anything open-loop: a
    // device whose state is only the last command sent (the RF fire) is not
    // a light that is on. The fire says so only when its plug was measured.
    var openLoop = {};
    (def.openLoop || []).forEach(function (id) { openLoop[id] = true; });
    var measuredOn = function (d) {
      var m = String(((d.states || {}).measuredState) || '').toLowerCase();
      if (believed(d) && m === 'on' && !fire) fire = String(d.name || 'the fire');
    };
    pick('lights').forEach(function (d) {
      if (openLoop[d.id]) { measuredOn(d); return; }
      var r = reading(d);
      if (r === null) unread++;
      else if (r) lit++;
    });
    // The room's Fire section (review 16-12-2026), the documented home for a
    // fire: read the same way, by its measured plug where it has one, else
    // by its own on/off.
    pick('fire').forEach(function (d) {
      if (openLoop[d.id] || 'measuredState' in (d.states || {})) { measuredOn(d); return; }
      var r = reading(d);
      if (r === null) unread++;
      else if (r && !fire) fire = String(d.name || 'the fire');
    });
    // Other switches (3.83.0): named when on, never counted as lights.
    var switchesOn = [];
    pick('switches').forEach(function (d) {
      var r = reading(d);
      if (r === null) unread++;
      else if (r) switchesOn.push(switchWords(d.name, roomName));
    });
    pick('windows').forEach(function (d) {
      var r = reading(d);
      seen[d.id] = r;
      if (r === null) unread++;
      else if (r) { open.push(d.name); openIds.push(d.id); }
    });
    pick('motion').forEach(function (d) {
      var r = reading(d), k = sensorKind(d);
      if (k === 'open') seen[d.id] = r;
      if (r === null) { unread++; return; }
      if (!r) return;
      if (k === 'wet') wet++;
      else if (k === 'open') { open.push(d.name); openIds.push(d.id); }
      else moving = true;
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
        var cr = reading(cd);
        seen[Number(door.statusContactId)] = cr === null ? null : cr === !!door.openWhenContactOnState;
        if (cr === null) { unread++; return; }
        if (cr === !!door.openWhenContactOnState) {
          var cl = String(door.label || (cd && cd.name) || 'Door');
          open.push(cl + (/\bdoor\b/i.test(cl) ? '' : ' door'));
          openIds.push(Number(door.statusContactId));
        }
        return;
      }
      var d = byId[Number(door.deviceId)];
      if (off(d)) return;
      if (!believed(d)) { unread++; seen[Number(door.deviceId)] = null; return; }
      var raw = (d.states || {})[door.state || 'doorState'];
      var t = root.DashAction && root.DashAction.doorTile ? root.DashAction.doorTile(raw) : { key: String(raw || '').toLowerCase() };
      seen[Number(door.deviceId)] = t.key === 'unknown' ? null : t.key !== 'closed';
      if (t.key === 'unknown') unread++;
      else if (t.key !== 'closed') {
        open.push(String(door.label || d.name || 'Door') + (/\bdoor\b/i.test(door.label || d.name || '') ? '' : ' door'));
        openIds.push(Number(door.deviceId));
      }
    });
    // The room's air temperature, as its page shows it (3.84.0).
    var air = airSources(def, byId, opts), rt = air.rt;
    unread += air.skipped;
    return {
      lightsOn: lit, switchesOn: switchesOn, open: open, openIds: openIds, seen: seen, wet: wet, moving: moving, fire: fire, unread: unread,
      temp: rt ? rt.temp : null,
      humidity: rt && rt.temp != null && rt.humidity != null ? rt.humidity : null,
      parts: rt && rt.temp == null && rt.parts && rt.parts.length > 1 ? rt.parts : null,
      heating: rt ? rt.heating : false
    };
  }

  /* What is open, by kind: a contact whose name says door is a door, the
     rest windows. "a window open", "2 windows and a door open". */
  function openWords(names) {
    var doors = names.filter(function (n) { return /\bdoor\b/i.test(n); }).length;
    var wins = names.length - doors, parts = [];
    if (wins) parts.push(wins === 1 ? 'a window' : wins + ' windows');
    if (doors) parts.push(doors === 1 ? 'a door' : doors + ' doors');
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
    if (s.moving) bits.push('movement');
    if (s.unread) bits.push(s.unread === 1 ? 'a device not reading' : s.unread + ' devices not reading');
    var temp = [];
    if (s.temp != null) temp.push(root.DashUI.deg(s.temp) + '\u00b0');
    if (s.temp != null && s.humidity != null) temp.push(s.humidity + '% humidity');
    if (s.temp != null && s.heating) temp.push('heating');
    // Two or more radiators, each by itself: "bedroom radiator 16.3\u00b0
    // and kitchen radiator 17.7\u00b0 heating".
    if (s.temp == null && s.parts) {
      temp.push(joinAnd(s.parts.map(function (p) {
        return p.name.toLowerCase() + ' radiator ' + (p.temp == null ? 'not reading' : root.DashUI.deg(p.temp) + '\u00b0' + (p.heating ? ' heating' : ''));
      })));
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
  /* A dot of radius r at pt lies inside: its middle and eight points round
     its edge all do. */
  function dotInside(pt, r, poly) {
    if (!inside(pt, poly)) return false;
    for (var a = 0; a < 8; a++) {
      var t = a * Math.PI / 4;
      if (!inside([pt[0] + r * Math.cos(t), pt[1] + r * Math.sin(t)], poly)) return false;
    }
    return true;
  }
  /* Where the movement dot goes in a room, or null when it cannot sit
     wholly inside the outline clear of the words. See svg(). */
  function placeDot(poly, b, c, kept, fs, dotR, scale) {
    var total = kept.reduce(function (n, l) { return n + l.size * 1.25; }, 0);
    var top = c[1] - total / 2, nameY = top + fs * 0.55;
    var nameW = kept.length ? kept[0].t.length * fs * 0.58 : 0;
    var spots = [[c[0] - nameW / 2 - dotR * 2, nameY], [c[0] + nameW / 2 + dotR * 2, nameY],
                 [c[0], top - dotR * 1.6], [c[0], top + total + dotR * 1.2]];
    var hit = spots.filter(function (p) { return dotInside(p, dotR, poly); })[0];
    if (hit) return { x: hit[0], y: hit[1], r: dotR };
    var widest = kept.reduce(function (n, l) { return Math.max(n, l.t.length * l.size * 0.58); }, 0);
    var radii = [dotR, Math.max(dotR * 0.6, 3 / scale)];
    for (var k = 0; k < radii.length; k++) {
      var rr = radii[k];
      var tx0 = c[0] - widest / 2 - rr, tx1 = c[0] + widest / 2 + rr, ty0 = top - rr, ty1 = top + total + rr;
      var best = null, bestD = Infinity, step = Math.max(rr / 2, 1);
      for (var gx = b.x + rr; gx <= b.x + b.w - rr; gx += step) {
        for (var gy = b.y + rr; gy <= b.y + b.h - rr; gy += step) {
          if (gx > tx0 && gx < tx1 && gy > ty0 && gy < ty1) continue;
          var dd = (gx - c[0]) * (gx - c[0]) + (gy - nameY) * (gy - nameY);
          if (dd < bestD && dotInside([gx, gy], rr, poly)) { best = [gx, gy]; bestD = dd; }
        }
      }
      if (best) return { x: best[0], y: best[1], r: rr };
    }
    return null;
  }
  function f(v) { return Math.round(v * 10) / 10; }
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
  function openingState(o, d, judged) {
    if (o.id == null) return false;
    if (!d) return null;
    if (judged && Object.prototype.hasOwnProperty.call(judged, String(o.id))) return judged[String(o.id)];
    var ds = (d.states || {}).doorState;
    if (ds != null) {
      var dk = !believed(d) ? 'unknown'
        : (root.DashAction && root.DashAction.doorTile ? root.DashAction.doorTile(ds).key : String(ds).toLowerCase());
      return dk === 'closed' ? false : dk === 'unknown' ? null : true;
    }
    return reading(d);
  }
  /* Names of the placed windows and doors that cannot be read, and the ids
     the plan names that are not in Indigo, for the note under the plan. */
  function placedProblems(plan, byId, states) {
    var judged = judgedOpenings(states), unread = [], missing = [];
    (plan && plan.openings || []).forEach(function (o) {
      if (o.id == null) return;
      var d = byId[o.id];
      if (!d) { if (missing.indexOf(o.id) < 0) missing.push(o.id); return; }
      if (d.enabled === false) return;
      if (openingState(o, d, judged) === null) unread.push(String(d.name || 'Window or door'));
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
     pixels to one plan unit, so the words stay readable on a phone: a name
     is never under 10px, and a line that would be under 9px or would not
     fit is left out (the colours say it, and the list below says it all). */
  function svg(plan, states, opts) {
    states = states || {};
    var W = plan.width, H = plan.height, out = [];
    var scale = (opts && opts.scale > 0) ? opts.scale : 1;
    var nameMin = 10 / scale, subMin = 9 / scale;
    var base = Math.max(W / 36, nameMin);
    out.push('<svg class="fp" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Floor plan">');
    (plan.shapes || []).forEach(function (s) {
      out.push('<polygon class="fp-fixture" points="' + ptsAttr(s.points) + '"/>');
      if (s.label) {
        var b = bbox(s.points), c = centre(s.points);
        // Up to the smallest readable size even where base * 0.6 is under it
        // (a phone), so a porch or wardrobe that has room keeps its name.
        var fs = Math.min(Math.max(base * 0.6, subMin), b.w / (s.label.length * 0.6), b.h * 0.5);
        if (fs >= subMin) {
          out.push('<text class="fp-fixlab" x="' + f(c[0]) + '" y="' + f(c[1] + fs / 3) + '" font-size="' + f(fs) + '">' +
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
      var b = bbox(r.points), c = r.at || centre(r.points);
      // No label given is the room's name; an empty one is none (a lobby
      // drawn as a second outline of the hall).
      var name = r.label == null ? r.room : r.label;
      // Each line has a place under the name (at) and a priority (pri): when
      // the room is short of space the live lines are kept before the size.
      var lines = [];
      if (name && r.size) lines.push({ t: r.size, k: 'fp-size', at: 0, pri: 2 });
      if (name && s) {
        if (s.temp != null) {
          // The temperature in its band's colour, then the humidity where the
          // room's source measures it (3.87.0). A room too narrow for both
          // keeps the temperature alone (alt).
          var tt = root.DashUI.deg(s.temp) + '\u00b0', heatT = s.heating ? ' heating' : '', band = tempBand(s.temp);
          var tl = { t: tt + heatT, k: 'fp-temp' + (s.heating ? ' heat' : '') + (band ? ' ' + band : ''), at: 1, pri: 0 };
          if (s.humidity != null) {
            tl.alt = { t: tl.t, k: tl.k };
            tl.t = tt + ' \u00b7 ' + s.humidity + '%' + heatT;
            tl.k = 'fp-temp' + (s.heating ? ' heat' : '');
            tl.segs = [{ t: tt, k: band || 'fp-tnum' }, { t: ' \u00b7 ' + s.humidity + '%', k: 'fp-hum' }].concat(heatT ? [{ t: heatT, k: '' }] : []);
          }
          lines.push(tl);
        }
        // Radiators shown each by itself: at its own place when the plan
        // gives one (readings), else together on one line under the name.
        var placed = {};
        (r.readings || []).forEach(function (p) { placed[p.id] = p.at; });
        var loose = (s.parts || []).filter(function (p) { return !placed[p.id]; });
        if (loose.length) {
          // One line, each number in its own band's colour.
          var segs = [];
          loose.forEach(function (p, i) {
            if (i) segs.push({ t: ' \u00b7 ', k: '' });
            segs.push(p.temp == null ? { t: 'not reading', k: '' } : { t: root.DashUI.deg(p.temp) + '\u00b0', k: tempBand(p.temp) });
          });
          var anyHeat = loose.some(function (p) { return p.heating; });
          if (anyHeat) segs.push({ t: ' heating', k: '' });
          lines.push({ t: segs.map(function (g) { return g.t; }).join(''), segs: segs,
                       k: 'fp-temp' + (anyHeat ? ' heat' : ''), at: 1, pri: 0 });
        }
        var marks = [];
        if (s.wet) marks.push('water found');
        if (s.lightsOn) marks.push(plural(s.lightsOn, 'light') + ' on');
        (s.switchesOn || []).forEach(function (n) { marks.push(n + ' on'); });
        if (s.fire) marks.push(fireWords(s.fire));
        if (s.open.length) marks.push(openWords(s.open));
        if (s.unread) marks.push('not reading');
        if (marks.length) lines.push({ t: marks.join(' \u00b7 '), k: 'fp-mark', at: 2, pri: 1 });
      }
      // The name sets the size, fitted to the room, never under nameMin. Each
      // line under it is kept only while it fits the room at subMin or more.
      // A name that will not fit the room even at nameMin is left out: the
      // list below and the link's label still name the room.
      var fs = 0, kept = [];
      if (name && name.length * nameMin * 0.58 > b.w * 0.95) name = '';
      if (name) {
        fs = Math.max(nameMin, Math.min(base, (b.w * 0.9) / (name.length * 0.58), b.h * 0.4));
        kept.push({ t: name, k: 'fp-name', size: fs });
        var sub = Math.max(subMin, fs * 0.82), used = fs * 1.25, fits = [];
        lines.slice().sort(function (x, y) { return x.pri - y.pri; }).forEach(function (l) {
          if (l.alt && l.t.length * sub * 0.58 > b.w * 0.92) l = { t: l.alt.t, k: l.alt.k, at: l.at, pri: l.pri };
          if (l.t.length * sub * 0.58 <= b.w * 0.92 && used + sub * 1.25 <= b.h * 0.9) {
            fits.push({ t: l.t, segs: l.segs, k: l.k, size: sub, at: l.at, pri: l.pri }); used += sub * 1.25;
          }
        });
        fits.sort(function (x, y) { return x.at - y.at; }).forEach(function (l) { kept.push(l); });
      }
      // Movement: a dot beside the name, never in a corner of the room's box,
      // which can fall in the next room. The first place wholly inside the
      // outline wins: left of the name, right of it, above the words, below
      // them; then, in a small room, the nearest clear place on a grid, with
      // a smaller dot; then the same with only the name kept.
      var dot = null;
      if (s && s.moving) {
        dot = placeDot(r.points, b, c, kept, name ? fs : 0, Math.max(base * 0.3, 5 / scale), scale);
        // Short of room: drop the lines under the name one at a time, least
        // needed first (the size, then the marks, then the temperature).
        while (!dot && kept.length > 1) {
          var worst = 1;
          for (var q = 2; q < kept.length; q++) if (kept[q].pri > kept[worst].pri) worst = q;
          kept.splice(worst, 1);
          dot = placeDot(r.points, b, c, kept, fs, Math.max(base * 0.3, 5 / scale), scale);
        }
        if (!dot && kept.length) {
          kept = [];
          dot = placeDot(r.points, b, c, kept, 0, Math.max(base * 0.3, 5 / scale), scale);
        }
        // A room too small for even a small dot gets none; the words still
        // say movement.
      }
      var label = r.room + ': ' + (s ? words(s) : 'not read yet');
      out.push('<a class="fp-link" data-fp="plan:' + idx + '" href="room.html?room=' + encodeURIComponent(r.room) +
               '" aria-label="' + esc(label) + '">');
      out.push('<polygon class="' + cls + '" points="' + ptsAttr(r.points) + '"/>');
      var total = kept.reduce(function (n, l) { return n + l.size * 1.25; }, 0);
      var y = c[1] - total / 2 + (kept.length ? kept[0].size * 0.9 : 0);
      kept.forEach(function (l, i) {
        var body = l.segs ? l.segs.map(function (g) { return g.k ? '<tspan class="' + g.k + '">' + esc(g.t) + '</tspan>' : esc(g.t); }).join('') : esc(l.t);
        out.push('<text class="' + l.k + '" x="' + f(c[0]) + '" y="' + f(y) + '" font-size="' + f(l.size) + '">' + body + '</text>');
        if (i + 1 < kept.length) y += l.size * 0.35 + kept[i + 1].size * 0.9;
      });
      if (dot) out.push('<circle class="fp-move" cx="' + f(dot.x) + '" cy="' + f(dot.y) + '" r="' + f(dot.r) + '"/>');
      // Each placed radiator reading at its own spot in the room.
      if (s && s.parts) {
        var pf = Math.max(subMin, base * 0.5);
        (r.readings || []).forEach(function (p) {
          var part = s.parts.filter(function (x) { return x.id === p.id; })[0];
          if (!part) return;
          out.push('<text class="fp-temp fp-spot' + (part.heating ? ' heat' : '') + (tempBand(part.temp) ? ' ' + tempBand(part.temp) : '') + '" x="' + f(p.at[0]) + '" y="' + f(p.at[1] + pf / 3) +
                   '" font-size="' + f(pf) + '">' + esc(part.temp == null ? 'not reading' : root.DashUI.deg(part.temp) + '\u00b0') + '</text>');
        });
      }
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
        var r = openingState(o, d, judged);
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
        var r = d.missing ? null : reading(d);
        var cls = 'fp-dev ' + kind + (r === true ? ' on' : r === false ? '' : ' unread');
        var what = kind === 'light' ? (r === true ? ': on' : r === false ? ': off' : ': not reading')
                                    : (r === true ? ': movement' : r === false ? ': no movement' : ': not reading');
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
    summarise: summarise, roomTemp: roomTemp, airSources: airSources, roomTempSource: roomTempSource, tempBand: tempBand, words: words, openWords: openWords, sensorKind: sensorKind, svg: svg, list: list,
    unknownRooms: unknownRooms, placedProblems: placedProblems, markKind: markKind, centre: centre, bbox: bbox, AIR_STALE_MS: AIR_STALE_MS
  };
})(typeof window !== 'undefined' ? window : globalThis);
