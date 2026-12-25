/*
 * Filename:    nightcheck-view.js
 * Description: The Night check page's reading (3.99.0): is the house shut?
 *              Pure functions over the device poll, so the page and the tests
 *              share one rule.
 *                pick(devices, setup)   which devices count, by kind
 *                candidates(devices)    every device that could count
 *                check(devices, setup)  each one read, and the answer
 *              A window or door sensor reads open or shut through DashTile's
 *              on/off rule; a lock reads locked, unlocked or jammed; a garage
 *              door reads its own doorState through DashAction.doorTile. A
 *              device that is off in Indigo, in error, not answering or not
 *              heard from is "cannot tell", never shut: a frozen "Closed"
 *              is how a dead sensor lies.
 * Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (1.4)
 * Date:        23-12-2026
 * Version:     1.4 (3.110.0: "movement" rules an opening out as "motion" does)
 *              1.3 (3.106.1: the words that rule an opening out are whole
 *              words in a name, so a door named Block or Waterloo counts)
 *              1.2 (review 16-12-2026: a window or door sensor of any plugin, by
 *              its name and its on/off reading, not only a contact type; other on/off
 *              sensors offered in the chooser; a garage door moving says moving; a
 *              lower-case lock type; the verdict withdrawn when the readings stop)
 *              1.1 (15-12-2026, after review: a chosen sensor switched off or
 *              gone is cannot tell; every lock word read; a lock not answering;
 *              a blank lockState; clock is not a lock)
 */
(function (root) {
  'use strict';

  function tile() { return root.DashTile || {}; }
  function notUsed(d) { return /\bnot used\b/i.test(String((d && d.name) || '')); }
  /* An on/off sensor of any kind: not a relay or dimmer (an output), not a
     button or remote, and it gives a true or false on state. */
  function isBinarySensor(d) {
    if (!d || typeof d.onState !== 'boolean') return false;
    if (/relay|dimmer/i.test(String(d['class'] || ''))) return false;
    return !/button|remote|scene/i.test(String(d.deviceTypeId || ''));
  }
  /* Words that make a sensor something other than a window or door,
     whatever its name says: a camera's person at the front door, a doorbell
     press, a motion or leak sensor beside the back door, a freezer door. */
  /* 3.106.1: in a NAME a stop word must start a word, so a door called
     "Block", "Bleak House" or "Waterloo" still counts. It may carry "un"
     before it and a common ending after it (Locked, Unlocked, Tampered,
     Leaking, Waterleak, Motionsensor, PIRsensor). A TYPE is camelCase
     (zwLockType, dahuaDetection), so there they are matched anywhere in it. */
  var NOT_OPENING_WORDS = 'motion|movement|presence|occupancy|pir|leak|water|person|vehicle|detection|bell|doorbell|smoke|tamper|freezer|fridge|lock';
  var NOT_OPENING = new RegExp(NOT_OPENING_WORDS, 'i');
  var NOT_OPENING_NAME = new RegExp('(^|[^a-z])(?:un)?(' + NOT_OPENING_WORDS + ')(?:s|es|ed|ing|sensors?|detectors?|leaks?|leaking)?([^a-z]|$)', 'i');
  /* A window or door sensor: a contact type, or a contact state (some
     Zigbee window sensors are a plain z2mSensor with one), as DashControls
     says. Since review 16-12-2026 also any on/off sensor named window, door
     or contact, as the server's own rule (plugin.py _classify_device) puts
     them on the room pages: a Z-Wave, Insteon, ESPHome or Shelly door
     sensor has no contact type or state, and the page used to leave it out
     and still say every sensor was counted. */
  function isOpening(d) {
    if (!d) return false;
    var dc = root.DashControls || root.DashTile || {};
    if (dc.isContact ? dc.isContact(d) : /contact/i.test(String(d.deviceTypeId || ''))) return true;
    if (!isBinarySensor(d)) return false;
    var name = String(d.name || '');
    if (!/(^|[^a-z])(contact|window|door)([^a-z]|$)/i.test(name)) return false;
    return !NOT_OPENING.test(String(d.deviceTypeId || '')) && !NOT_OPENING_NAME.test(name);
  }
  /* A garage door: a doorState from a device that says garage in its type
     or its name. Appliance Monitor gives a washing machine a doorState too. */
  function isGarage(d) {
    if (!d || !d.states || d.states.doorState == null) return false;
    return /garage/i.test(String(d.deviceTypeId || '')) || /garage/i.test(String(d.name || ''));
  }
  function isLock(d) {
    if (!d) return false;
    var typ = String(d.deviceTypeId || ''), st = d.states || {};
    // lock as a word or a camelCase part (zwLockType, zwaveLock, doorLock,
    // lock): never the lock inside clock or block.
    var hasLockState = st.lockState != null || st.jammed != null;
    // A lower-case compound type (doorlock, smartlock) counts when the device
    // carries a lock's own state (review 16-12-2026).
    var compound = /lock$/i.test(typ) && !/(?:^|[^a-z])[bc]lock$/i.test(typ);   // never clock or block
    if (!/(?:^|[^A-Za-z])lock|[a-z0-9]Lock|^Lock/.test(typ) && !(compound && hasLockState)) return false;
    return hasLockState || typeof d.onState === 'boolean';
  }
  /* "Kitchen Window Contact Sensor" says "Kitchen Window": the answer reads
     "Kitchen Window is open". A name that would be left empty is kept. */
  function shortName(n) {
    var s = String(n || '').replace(/\s+(contact\s+sensor|contact|sensor)\s*$/i, '');
    return s || String(n || '');
  }
  function byName(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); }

  /* Every device that could be counted, by kind, sorted by name. Devices
     switched off in Indigo and spare channels marked NOT USED are left out.
     others (review 16-12-2026) is every other on/off sensor: never counted
     unless chosen, but offered in the chooser, so a door sensor this page
     does not recognise can still be ticked as a window or door. */
  function candidates(devices) {
    var out = { openings: [], locks: [], garages: [], others: [] };
    (devices || []).forEach(function (d) {
      if (!d || d.enabled === false || notUsed(d)) return;
      if (isGarage(d)) out.garages.push(d);
      else if (isLock(d)) out.locks.push(d);
      else if (isOpening(d)) out.openings.push(d);
      else if (isBinarySensor(d)) out.others.push(d);
    });
    out.openings.sort(byName); out.locks.sort(byName); out.garages.sort(byName); out.others.sort(byName);
    return out;
  }

  /* Which devices count. With a saved choice, those ids in that order (an id
     no longer in the house is reported as missing); without one, every
     candidate. */
  function pick(devices, setup) {
    var all = candidates(devices);
    if (!setup) return { openings: all.openings, locks: all.locks, garages: all.garages, missing: [], chosen: false };
    var byId = {};
    (devices || []).forEach(function (d) { if (d) byId[Number(d.id)] = d; });
    var missing = [];
    var take = function (ids) {
      var list = [];
      (ids || []).forEach(function (id) {
        var d = byId[Number(id)];
        if (!d) { missing.push(Number(id)); return; }
        // One switched off in Indigo is kept: it reads cannot tell, so a
        // sensor off for a battery change never counts as shut.
        list.push(d);
      });
      return list;
    };
    return { openings: take(setup.openings), locks: take(setup.locks), garages: take(setup.garages),
             missing: missing, chosen: true };
  }

  function why(d, nowMs) {
    var t = tile();
    var w = (t.unknownReason && t.unknownReason(d, nowMs)) || '';
    return w === 'disabled' ? 'switched off in Indigo' : w;
  }
  function isFalse(v) { return v === false || /^(false|no|0)$/i.test(String(v == null ? '' : v).trim()); }
  /* Every word a lock plugin is known to write in lockState, by what it
     means here. Z-Wave Lock writes "not fully locked" after a failed lock,
     Zigbee2MQTT Bridge "not_fully_locked", ESPHome Bridge open, opening,
     locking and unlocking. Anything not yet locked is not locked. */
  var LOCK_WORDS = {
    'locked': ['locked', 'locked'],
    'unlocked': ['unlocked', 'unlocked'],
    'jammed': ['jammed', 'jammed'],
    'not fully locked': ['unlocked', 'did not lock fully'],
    'not_fully_locked': ['unlocked', 'did not lock fully'],
    'open': ['unlocked', 'open'],
    'opening': ['unlocked', 'opening'],
    'unlocking': ['unlocked', 'unlocking'],
    'locking': ['unlocked', 'still locking']
  };

  function readOpening(d, nowMs) {
    var w = why(d, nowMs);
    if (w) return { key: 'unknown', words: w };
    var t = tile();
    var v = t.state ? t.state(d.onState) : (d.onState === true ? true : d.onState === false ? false : null);
    if (v === true) return { key: 'open', words: 'open' };
    if (v === false) return { key: 'shut', words: 'shut' };
    return { key: 'unknown', words: 'no reading' };
  }

  function readLock(d, nowMs) {
    var w = why(d, nowMs);
    if (w) return { key: 'unknown', words: w };
    var st = d.states || {};
    // Z-Wave Lock marks a lock that has stopped answering with lockAnswering
    // false and keeps its last lockState: that is not a reading.
    if ('lockAnswering' in st && isFalse(st.lockAnswering)) return { key: 'unknown', words: 'not answering' };
    if (st.jammed === true || /^true$/i.test(String(st.jammed))) return { key: 'jammed', words: 'jammed' };
    var s = st.lockState == null ? '' : String(st.lockState).trim().toLowerCase();
    if (s) {
      var w = LOCK_WORDS[s];
      if (w) return { key: w[0], words: w[1] };
      return { key: 'unknown', words: 'says "' + s + '"' };
    }
    if (d.onState === true) return { key: 'locked', words: 'locked' };
    if (d.onState === false) return { key: 'unlocked', words: 'unlocked' };
    return { key: 'unknown', words: 'no reading' };
  }

  function readGarage(d, nowMs) {
    var w = why(d, nowMs);
    if (w) return { key: 'unknown', words: w };
    var raw = (d.states || {}).doorState;
    var a = root.DashAction;
    var k = a && a.doorTile ? a.doorTile(raw).key : String(raw == null ? '' : raw).trim().toLowerCase();
    if (k === 'closed') return { key: 'shut', words: 'shut' };
    if (k === 'unknown' || !k) return { key: 'unknown', words: 'position not known' };
    if (k === 'stuck') return { key: 'open', words: 'stuck part way' };
    if (k === 'opening') return { key: 'open', words: 'opening' };
    if (k === 'closing') return { key: 'open', words: 'closing' };
    // Moving with no direction known (after a restart): still not shut,
    // but not "open" either (review 16-12-2026).
    if (k === 'moving') return { key: 'open', words: 'moving' };
    return { key: 'open', words: 'open' };
  }

  var SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
               'eleven', 'twelve'];
  function count(n) { return n >= 0 && n < SMALL.length ? SMALL[n] : String(n); }
  function joinAnd(list) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  // "Neither of the two lights", "None of the six lights".
  function noneOf(n, many) { return (n === 2 ? 'Neither' : 'None') + ' of the ' + count(n) + ' ' + many; }
  function things(n, one, many) { return count(n) + ' ' + (n === 1 ? one : many); }

  /* Each device read, and the answer.
     level: 'good' all shut; 'warn' nothing open but something cannot be
     read; 'bad' something open, unlocked or jammed; 'none' nothing counted.
     nowMs: when these devices were read, so that a list hours old is not one
     in which every sensor has gone silent. */
  function check(devices, setup, nowMs) {
    var p = pick(devices, setup);
    var rows = {
      openings: p.openings.map(function (d) { return { id: d.id, name: shortName(d.name), r: readOpening(d, nowMs) }; }),
      locks:    p.locks.map(function (d) { return { id: d.id, name: shortName(d.name), r: readLock(d, nowMs) }; }),
      garages:  p.garages.map(function (d) { return { id: d.id, name: shortName(d.name), r: readGarage(d, nowMs) }; })
    };
    var bad = [], unknown = [];
    rows.openings.forEach(function (x) {
      if (x.r.key === 'open') bad.push({ id: x.id, name: x.name, words: 'is open' });
      else if (x.r.key === 'unknown') unknown.push(x.name);
    });
    rows.garages.forEach(function (x) {
      if (x.r.key === 'open') bad.push({ id: x.id, name: x.name, words: x.r.words === 'open' ? 'is open' : 'is ' + x.r.words });
      else if (x.r.key === 'unknown') unknown.push(x.name);
    });
    rows.locks.forEach(function (x) {
      if (x.r.key === 'unlocked') bad.push({ id: x.id, name: x.name, words: x.r.words === 'unlocked' ? 'is unlocked' : x.r.words === 'did not lock fully' ? 'did not lock fully' : 'is ' + x.r.words });
      else if (x.r.key === 'jammed') bad.push({ id: x.id, name: x.name, words: 'is jammed' });
      else if (x.r.key === 'unknown') unknown.push(x.name);
    });
    // A chosen device that has gone (a sensor swapped for a new one) is not
    // a reading either.
    var gone = !p.missing.length ? '' : p.missing.length === 1 ? 'a chosen device is no longer in the house'
             : count(p.missing.length) + ' chosen devices are no longer in the house';
    var total = rows.openings.length + rows.locks.length + rows.garages.length + p.missing.length;
    var v;
    if (!total) {
      v = { level: 'none', title: 'Nothing to check',
            sub: 'No window or door sensor, lock or garage door has been found or chosen.' };
    } else if (bad.length === 1) {
      v = { level: 'bad', title: cap(bad[0].name + ' ' + bad[0].words), sub: '' };
    } else if (bad.length) {
      v = { level: 'bad', title: cap(things(bad.length, 'thing needs', 'things need')) + ' seeing to',
            sub: joinAnd(bad.map(function (b) { return b.name + ' ' + b.words; })) + '.' };
    } else if (unknown.length || gone) {
      var why2 = [];
      if (unknown.length) why2.push(joinAnd(unknown) + (unknown.length === 1 ? ' is' : ' are') + ' not reading');
      if (gone) why2.push(gone);
      v = { level: 'warn', title: 'Cannot tell if it is all shut',
            sub: 'Nothing is open, but ' + joinAnd(why2) + ', so the page cannot say whether everything is shut.' };
    } else {
      var parts = [];
      var all = function (n) { return n === 2 ? 'both' : 'all ' + count(n); };
      if (rows.openings.length) parts.push(rows.openings.length === 1 ? 'the one window or door is shut'
                                           : all(rows.openings.length) + ' windows and doors are shut');
      if (rows.locks.length) parts.push(rows.locks.length === 1 ? rows.locks[0].name + ' is locked'
                                        : all(rows.locks.length) + ' locks are locked');
      if (rows.garages.length) parts.push(rows.garages.length === 1 ? rows.garages[0].name + ' is down'
                                          : all(rows.garages.length) + ' garage doors are down');
      v = { level: 'good', title: 'All shut', sub: cap(joinAnd(parts)) + '.' };
    }
    if (bad.length && unknown.length) {
      v.sub = (v.sub ? v.sub + ' ' : '') + 'Also not reading: ' + joinAnd(unknown) + '.';
    }
    if (bad.length && gone) v.sub = (v.sub ? v.sub + ' ' : '') + cap(gone) + '.';
    v.bad = bad; v.unknown = unknown;
    return { rows: rows, verdict: v, chosen: p.chosen, missing: p.missing };
  }

  /* "at 10:52pm", "on Monday at 10:52pm". */
  function when(words) {
    var m = /^([A-Z][a-z]+day) (.+)$/.exec(words);
    return m ? 'on ' + m[1] + ' at ' + m[2] : 'at ' + words;
  }

  /* The verdict once the readings have stopped (review 16-12-2026). A
     green "All shut" left on a wall panel after the plugin or the connection
     stopped kept saying all shut, with only the small status line amber. A
     verdict older than its limit is withdrawn: cannot tell, and what it last
     said, and when. lastWords is "10:52pm" (the time of the last good read),
     or "Monday 10:52pm" when that was another day; ago "5 minutes" or
     similar; down says the house cannot be reached. */
  function staleVerdict(v, ago, lastWords, down) {
    var was = v && v.level === 'good' ? 'all shut'
            : v && v.level === 'bad' ? 'something open'
            : v && v.level === 'warn' ? 'that it could not tell' : '';
    var why = down ? 'The house cannot be reached' : 'No reading has come for ' + (ago || 'a while');
    return { level: 'warn', title: 'Cannot tell: the readings have stopped',
             sub: why + '.' + (was ? ' It last read ' + was + (lastWords ? ' ' + when(lastWords) : '') + '.' : ''),
             bad: [], unknown: [], stale: true };
  }

  root.NightCheckView = {
    candidates: candidates, pick: pick, check: check, staleVerdict: staleVerdict, isOpening: isOpening, isGarage: isGarage,
    readOpening: readOpening, readLock: readLock, readGarage: readGarage, joinAnd: joinAnd, shortName: shortName,
    count: count, noneOf: noneOf, cap: cap
  };
})(typeof window !== 'undefined' ? window : this);
