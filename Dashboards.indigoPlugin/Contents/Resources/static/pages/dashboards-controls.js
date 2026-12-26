/* Filename:    dashboards-controls.js
 * Description: The controls every page shares: what is drawn for a light, a
 *              lamp, a radiator, a door, a window, a sensor, a lock and a thing
 *              that must stay on, and what a press on it does (v3.37.0, one
 *              tile system; 3.0, one row for each kind of thing).
 *
 *              Needs dashboards-ui.js and dashboards-action.js loaded first, and
 *              nightcheck-view.js on a page that draws a lock.
 *              DashTile.bind(indigo) once the page has its IndigoAPI, then:
 *                state(v) / isOn(v)          the one on/off rule (true / false / null)
 *                quiet(d, now)               why a thing cannot be read, in words
 *                row, lamp, radiator, opening, sensor, lock, door, always, line
 *                                            the HTML of one, for .d-list (dashboards-blocks.css)
 *                bulk(o)                     one button for several things
 *                temp, zone.meant            a temperature, and what a radiator is meant to be at
 *                sees(d), air(d)             what a sensor says of itself, and what air it reads
 *                words                       a time, a power, and a thing's name inside a sentence
 *                flip, slide, slideCommit, preset, pressDoor, sendBulk, zone.bump
 *                                            what a press on that HTML calls
 *                pressDevice(el, id, opts)   a press on a favourite of Home's, which is a tile
 *              A press is red until the device shows it, and what went wrong
 *              stands in the row, under its words (dashboards-action.js).
 *              docs/changelog.md has the history. tests/test_dash_tile.mjs,
 *              tests/test_control_rows.mjs, tests/test_radiator_card.mjs and
 *              tests/test_control_press.mjs hold it.
 * Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (3.0)
 * Date:        23-12-2026
 * Version:     3.0
 */
(function (root) {
  'use strict';

  var api = null, after = null;
  /* then: called a moment after a press has ended, for a page whose sentence
     should follow it at once and not at the next reading. */
  function bind(indigoApi, then) { api = indigoApi; after = typeof then === 'function' ? then : null; }
  function ended() { if (after) root.setTimeout(after, 400); }

  function esc(s) {
    if (root.DashUI && root.DashUI.esc) return root.DashUI.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(n) { return root.DashIcons ? root.DashIcons.svg(n) : ''; }

  /* THE on/off rule, and there is one copy of it: DashAction's reader,
     which dashboards-action.js defines and this file requires. A native
     onState arrives as a real boolean, a plugin's custom state comes back
     from the v2 API as "True"/"False", and a few report 1/0 or "on".
     state() answers true, false, or null for "cannot say", which a tile
     must show as unknown rather than as off. */
  function state(v) {
    var r = root.DashAction && root.DashAction.truthy ? root.DashAction.truthy(v) : null;
    return r === true ? true : r === false ? false : null;
  }
  function isOn(v) { return state(v) === true; }

  /* Can this device's readings be believed right now? An Indigo
     state is a LAST KNOWN VALUE: a plug that drops off the network keeps its
     last watts and its last on-state, and each plugin says "I cannot reach
     it" in its own way — ShellyDirect deviceOnline (a bool, or the string
     "false" through the v2 API), Tasmota and z2m availability "offline",
     ESPHome connected false — plus Indigo's own errorState. Absent means
     reachable: a device that never reports reachability is not marked down. */
  function isReachable(d) {
    if (!d) return false;
    if (String(d.errorState || '').trim()) return false;
    var s = d.states || {};
    var flag = function (v) { return v === false || String(v).toLowerCase() === 'false'; };
    if ('deviceOnline' in s && flag(s.deviceOnline)) return false;
    if ('connected' in s && flag(s.connected)) return false;
    if ('availability' in s && String(s.availability).toLowerCase() === 'offline') return false;
    return true;
  }

  /* Why a tile cannot show a device as live: 'disabled', 'error',
     'not answering', or ''. The room page's motion tile had this rule; light,
     sensor and appliance tiles painted a disabled device's frozen state as
     current. 3.73.4 adds 'not answering': a Shelly that has dropped off the
     network keeps its last on/off and watts. ShellyDirect before 4.7.0, and
     any Shelly with Suppress Offline Alerts ticked, leaves errorState empty,
     so isReachable has to be part of the one rule every tile asks.
     nowMs is when the device was read, on a page whose readings may have
     stopped: judged by the clock on the wall, every window sensor in an old
     list goes silent with the page (3.109.0). Nothing, or 0, is now. */
  function unknownReason(d, nowMs) {
    if (!d) return 'no reading';
    if (d.enabled === false) return 'disabled';
    var err = String(d.errorState || '').trim();
    // ShellyDirect 4.7.0 and Shelly Gen 1 mark a Shelly that has stopped
    // answering with the error 'unreachable': that is 'not answering'.
    if (err && err.toLowerCase() !== 'unreachable') return 'error';
    if (!isReachable(d)) return 'not answering';
    if (silentHours(d, nowMs) > 0) return 'not heard from';
    return '';
  }

  /* A window or door sensor that has stopped reporting keeps its last state
     for good, and a frozen "Closed" passes every other test here (3.74.0).
     One that says when it was last heard (Zigbee2MQTT's lastSeen) and has
     not been heard for longer than its limit is unknown. The limit is the
     install's (config.js contactSilent: hours for every sensor, byDevice for
     one that checks in more often; 0 is off). Returns the hours of silence
     when over the limit, else 0. Contact sensors only: other devices keep
     other rhythms, and nobody has measured those. */
  /* A contact sensor: its type says so, or (3.99.0) it has a contact state
     and its name says window, door or contact. Zigbee2MQTT Bridge makes some
     window and door sensors a plain z2mSensor (this house's Front Door and
     Kitchen Window), and those were never checked for silence. The name is
     needed because its motion, presence and leak sensors carry a contact
     state too. */
  /* Review 16-12-2026: the name words are matched between any non-letters,
     so "Kitchen_Window" counts (\b treats _ as a letter), and a sensor whose
     type or name says it is a leak, water, motion, presence or occupancy
     sensor is never a contact sensor, whatever else its name says. */
  /* 3.106.1: in a NAME a stop word must start a word, so "Bleak House
     Door" or "Waterloo Window" is not a leak or water sensor. It may carry a
     common ending (Leaks, Leaking, Waterleak, Motionsensor). A TYPE is
     camelCase (z2mWaterLeak, zwLeakSensorType), so there they are matched
     anywhere in it. Night check's NOT_OPENING_NAME follows the same shape. */
  var NOT_CONTACT = /leak|water|motion|movement|presence|occupancy/i;
  var NOT_CONTACT_NAME = /(^|[^a-z])(leak|water|motion|movement|presence|occupancy)(?:s|es|ed|ing|sensors?|detectors?|leaks?|leaking)?([^a-z]|$)/i;
  function isContact(d) {
    if (!d) return false;
    var typ = String(d.deviceTypeId || ''), name = String(d.name || '');
    if (/contact/i.test(typ)) return true;
    if (NOT_CONTACT.test(typ) || NOT_CONTACT_NAME.test(name)) return false;
    return !!(d.states && 'contact' in d.states) && /(^|[^a-z])(contact|window|door)([^a-z]|$)/i.test(name);
  }
  function silentHours(d, nowMs) {
    if (!d || !isContact(d)) return 0;
    var c = (root.INDIGO_CONFIG || {}).contactSilent;
    if (!c || typeof c !== 'object') return 0;
    var own = c.byDevice && c.byDevice[String(d.id)];
    var limit = Number(own != null ? own : c.hours);
    if (!isFinite(limit) || limit <= 0) return 0;
    var seen = (d.states || {}).lastSeen;
    if (!seen || !(root.DashUI && root.DashUI.serverTime)) return 0;
    var at = root.DashUI.serverTime(seen);
    if (!isFinite(at)) return 0;
    var hrs = ((nowMs || Date.now()) - at) / 3600000;
    return hrs > limit ? hrs : 0;
  }

  /* ---- a press on its way ---------------------------------------------- */
  /* A pressed switch or tile is red until the device shows what was asked of
     it, and pressed again meanwhile it does nothing. Kept by the control's key
     and not on its element, because the page draws itself again every few
     seconds: the new row used to come up as though nothing had been pressed
     (3.109.0). Every page that draws calls DashAction.repaint(), which calls
     stillGoing(). */
  var CONFIRM_MS = 4000, LOOK_MS = 300;
  var going = {};            // key -> { want, pick, says }
  function busy(key) {
    var a = root.DashAction;
    return !!going[key] || !!(a && a.pending && a.pending(key));
  }
  function mark(el, press) {
    var find = function (s) { return el.querySelector ? el.querySelector(s) : null; };
    var c = (press.pick != null && find('[data-pick="' + press.pick + '"]')) || find('.d-sw') || find('[data-act]');
    if (c || find('.d-note')) { markRow(el, c, press); return; }     // a row, whether or not it still has a button
    el.classList.add('busy');                                  // a tile of Home's
  }
  function unmark(el, on) {
    if (el._was) { unmarkRow(el, on); return; }
    el.classList.remove('busy');
    if (on !== undefined) paintTile(el, on);
  }
  /* A row (3.0): the part that was pressed is red, and the row's own line says
     what is being done. How it was drawn is kept on it, so a press that comes
     to nothing puts it back as it stood. */
  function markRow(el, c, press) {
    var line = el.querySelector('.d-state');
    if (!el._was) {
      el._was = { c: c, on: c ? c.getAttribute('aria-checked') : null, cls: c ? c.className : '',
                  line: line, words: line ? line.textContent : '', lineCls: line ? line.className : '' };
    }
    if (c) {
      c.classList.add('d-waiting');
      c.setAttribute('aria-busy', 'true');
      if (press.want !== undefined && c.getAttribute('aria-checked') !== null) c.setAttribute('aria-checked', String(press.want));
    }
    if (line && press.says) { line.textContent = press.says; line.classList.add('d-wait-word'); }
  }
  function unmarkRow(el, on) {
    var w = el._was;
    el._was = null;
    if (w.c) { w.c.className = w.cls; w.c.removeAttribute('aria-busy'); }
    if (w.on !== null) w.c.setAttribute('aria-checked', w.on);
    if (w.line) { w.line.className = w.lineCls; w.line.textContent = w.words; }
    if (w.on !== null && on !== undefined && String(on) !== w.on) paintRow(el, on);
  }
  /* The row as its device now stands, until the next reading draws it whole. */
  function paintRow(el, on, words) {
    var sw = el.querySelector('.d-sw'), line = el.querySelector('.d-state');
    var its = el.classList.contains('d-row') ? el : el.querySelector('.d-row');
    if (sw) sw.setAttribute('aria-checked', String(on));
    if (its) its.classList.toggle('d-on', on);
    if (line) line.textContent = words || (on ? 'On' : 'Off');
  }
  function drawnAs(key, fn) {
    var all = root.document && root.document.querySelectorAll ? root.document.querySelectorAll('[data-dsh-act-key]') : [];
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-dsh-act-key') === key) fn(all[i]);
  }
  function stillGoing() {
    Object.keys(going).forEach(function (key) { drawnAs(key, function (el) { mark(el, going[key]); }); });
  }
  /* Holds `key` red while work() runs. work says how the control stands when
     it ends: true or false, or undefined for one that is painted elsewhere.
     more, for a row: { pick: which of its buttons, says: what its line says }. */
  function hold(key, want, work, more) {
    if (going[key]) return Promise.resolve();
    if (root.DashAction && root.DashAction.forget) root.DashAction.forget(key);
    delete doubts[key];
    more = more || {};
    going[key] = { want: want, pick: more.pick,
                   says: more.says || (want === true ? 'Turning on' : want === false ? 'Turning off' : '') };
    stillGoing();
    function end(on) {
      delete going[key];
      drawnAs(key, function (el) { unmark(el, on); });
      ended();
      return on;
    }
    return (going[key].over = Promise.resolve().then(work).then(end, function (e) { end(); throw e; }));
  }
  /* What a press came to. row: the words for a row, which has room for them. */
  function say(key, phase, text, row) {
    try { if (root.DashAction) root.DashAction.note(key, phase, text, { row: row || '' }); } catch (_) {}
  }
  /* Every failure is said, or a dead network and a refused key look exactly
     like success. Not twice: a guest has had the alert (dashboard.js, _gate),
     and what the reflector may not do is on the page's own bar. */
  function sayFailed(key, e) {
    if (e && e.status === 403 && (/^Guest/.test(e.message || '') || (root.DashUI && root.DashUI.isReflectorRefusal && root.DashUI.isReflectorRefusal(e)))) return;
    var a = root.DashAction;
    say(key, 'error', 'Failed — ' + (a && a.why ? a.why(e || 'no answer') : 'no answer'), a && a.inRow ? a.inRow(e || 'no answer') : '');
  }
  /* "No confirmation" is said of a device that has not shown in time what was
     asked of it, and "Failed" when no answer came. When a later reading shows
     it did as it was asked, the words are untrue, and go. */
  var doubts = {};           // key -> { ids, asked(d), until }
  function doubt(key, ids, asked, text) {
    var a = root.DashAction;
    if (text) say(key, 'timeout', text);
    doubts[key] = { ids: ids, asked: asked, until: Date.now() + ((a && a.HOLD_MS && a.HOLD_MS.timeout) || 10000) };
  }
  function isAsked(want) { return function (d) { return !unknownReason(d) && state(d.onState) === want; }; }
  /* The list a page has just read (DashAction.tick hands it on). */
  function seen(devices) {
    var keys = Object.keys(doubts), byId = {};
    if (!keys.length) return;
    (devices || []).forEach(function (d) { if (d) byId[d.id] = d; });
    keys.forEach(function (key) {
      var q = doubts[key];
      var come = q.ids.every(function (id) { return byId[id] && q.asked(byId[id]); });
      if (come && Date.now() < q.until && root.DashAction && root.DashAction.forget) root.DashAction.forget(key);
      if (come || Date.now() >= q.until) delete doubts[key];
    });
  }
  /* What a device was seen to do is kept a moment. A list that was already on
     its way when the device answered is older than the answer, and would flick
     the row back (Home has had the same rule since F-016). */
  var KEEP_MS = 3500, kept = {};      // device id -> { on, level, until }
  function keep(id, on, level, pick) {
    kept[id] = { on: on, level: level, pick: pick, until: Date.now() + KEEP_MS };
    // A lamp that went off meanwhile is drawn so then, and not at the next change in the house.
    root.setTimeout(ended, KEEP_MS + 50);
  }
  function keptFor(d) {
    var k = kept[d.id];
    if (!k) return null;
    if (Date.now() < k.until && (state(d.onState) !== k.on
        || (k.level != null && Math.abs(levelOf(d) - k.level) > SLIDE_TOLERANCE) || (k.pick && standsAt(d, presets()) !== k.pick))) return k;
    delete kept[d.id];
    return null;
  }

  /* A device as a press was just seen to leave it, for a tile that is drawn from
     a list that may be older than the press (Home's group tiles). */
  function lately(d) {
    var k = d && keptFor(d);
    return k ? Object.assign({}, d, { onState: k.on }) : d;
  }

  /* ---- a change that waits a moment ------------------------------------ */
  /* A run of taps, or a slider still being moved, settles before one command
     goes. A page left within that moment lost the change, and a phone that was
     locked sent it when it was next picked up, however much later (F-129). So
     whatever waits is sent at once when the page is hidden or left, and one
     that has waited over ten seconds all the same is not sent, and says so. */
  var TOO_LATE_MS = 10000;
  var soon = {};             // name -> { at, go, late }
  function later(name, ms, go, late) {
    var mine = soon[name] = { at: Date.now(), go: go, late: late };
    root.setTimeout(function () { return soon[name] === mine ? goNow(name) : undefined; }, ms);
  }
  function goNow(name) {
    var w = soon[name];
    if (!w) return undefined;
    delete soon[name];
    return Date.now() - w.at > TOO_LATE_MS ? w.late() : w.go();
  }
  function sendAll() { Object.keys(soon).forEach(goNow); }
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('visibilitychange', function () { if (root.document.hidden) sendAll(); });
  }
  if (root.addEventListener) root.addEventListener('pagehide', sendAll);

  /* ---- on, off and brightness ------------------------------------------ */

  /* Send the state the reader ASKED FOR, never a toggle. A toggle flips
     whatever the device is now, so a light a motion rule had just switched
     on went OFF when somebody tapped it on, and the failure veil then blamed
     the device. The control knows the intent; this sends it. */
  function command(a, id, wantOn) {
    return wantOn ? a.turnOn(id) : a.turnOff(id);
  }

  /* CONFIRMED from the device, not assumed (v2.95.3). A device whose
     communication is disabled, or whose plugin has stopped, swallows the
     command without an error, and the switch used to stay flipped for ever.
     Asks until a reading is as `asked` wants it, for four seconds. True once it
     is, false when it is not by then. Null when no reading could be had, which
     is no verdict: the next poll paints it. `has` says whether a reading tells
     anything, and `last` is handed each one. */
  function watch(a, id, has, asked, last) {
    var looks = Math.ceil(CONFIRM_MS / LOOK_MS), until = Date.now() + CONFIRM_MS, heard = false;
    function look() {
      looks--;
      return Promise.resolve(a.getDevice(id)).then(function (d) {
        if (d && has(d)) { heard = true; if (last) last(d); if (asked(d)) return true; }
        return again();
      }, again);
    }
    function again() {
      if (looks <= 0 || Date.now() >= until) return heard ? false : null;
      return new Promise(function (go) { root.setTimeout(go, LOOK_MS); }).then(look);
    }
    return look();
  }
  function shown(a, id, want) {
    return watch(a, id, function (d) { return typeof d.onState === 'boolean'; }, function (d) { return d.onState === want; })
      .then(function (did) { if (did) keep(id, want); return did; });
  }
  /* One device sent one state. Ends with the state its control is to say. */
  function send(a, key, id, want) {
    return Promise.resolve().then(function () { return command(a, id, want); })
      .then(function () { return shown(a, id, want); })
      .then(function (did) {
        if (did === false) doubt(key, [id], isAsked(want), 'No confirmation — check it');
        return did === false ? !want : want;
      }, function (e) { sayFailed(key, e); doubt(key, [id], isAsked(want)); return !want; });
  }

  /* Several devices behind one press (a group tile, a room's All Off): over
     when each has shown it or had its four seconds, and then it says how many
     did. `bad`: how many commands failed, which has been said already. */
  function allShown(a, key, ids, want, bad) {
    return Promise.all(ids.map(function (id) { return shown(a, id, want); })).then(function (did) {
      var read = did.filter(function (x) { return x !== null; }), n = read.filter(Boolean).length;
      if (!bad && n < read.length) doubt(key, ids, isAsked(want), n + ' of ' + read.length + (want ? ' came on' : ' went off'));
    });
  }

  /* A row's switch pressed. */
  function keyOf(el) {
    var its = el.closest ? el.closest('[data-dsh-act-key]') : null;
    return its ? its.getAttribute('data-dsh-act-key') : '';
  }
  function flip(el) {
    var id = Number(el.getAttribute('data-id')), key = keyOf(el);
    if (!api || !id || !key || busy(key)) return Promise.resolve();
    dropLevel(id, key);
    var a = api, want = el.getAttribute('aria-checked') !== 'true';
    return hold(key, want, function () { return send(a, key, id, want); });
  }

  /* A device TILE pressed (the hub's favourites, v3.41.0): the same rules as
     a row's switch. opts.api overrides the bound API (the hub makes
     one per press); opts.key is the DashAction key its tile carries. Ends with
     true when the device did as it was asked. */
  function paintTile(el, on) {
    el.classList.toggle('on', on);
    var st = el.querySelector && el.querySelector('.fav-state');
    if (st) st.textContent = on ? 'On' : 'Off';
  }
  function pressDevice(el, id, opts) {
    opts = opts || {};
    var a = opts.api || api, key = opts.key || ('device:' + id);
    if (!a || !el) return Promise.resolve(false);
    var want = !el.classList.contains('on');
    return hold(key, want, function () { return send(a, key, id, want); }).then(function (on) { return on === want; });
  }

  /* The figure beside a slider: red, with the row's line, while the lamp is on
     its way to it. */
  function figureOf(id) { return root.document ? root.document.getElementById('pct-' + id) : null; }
  function redFigure(id, key, on) {
    var f = figureOf(id);
    if (f && f.classList) f.classList.toggle('d-waiting', on);
    drawnAs(key, function (el) {
      var line = el.querySelector && el.querySelector('.d-sw') && el.querySelector('.d-state');
      if (!line) return;
      if (on) { line.textContent = 'Changing'; line.classList.add('d-wait-word'); return; }
      line.classList.remove('d-wait-word');
      line.textContent = el.querySelector('.d-sw').getAttribute('aria-checked') === 'true' ? 'On' : 'Off';
    });
  }
  function slide(el) {
    var pct = parseInt(el.value, 10);
    el.style.setProperty('--v', pct + '%');       // how far it is lit (dashboards-blocks.css)
    var lbl = figureOf(el.dataset.id);
    if (lbl) lbl.textContent = pct + '%';
    keepStill(el);
  }
  /* Nothing is drawn under a finger (DashUI.draw), and a slow drag can be
     longer than the ten seconds that allows for. */
  function keepStill(el) {
    for (var n = el; n; n = n.parentNode) {
      if (n._dashDraw && n._dashDraw.held) { n._dashDraw.held = Math.max(n._dashDraw.held, Date.now() + TOO_LATE_MS); return; }
    }
  }

  /* A brightness change is confirmed from the device too. It used to be
     sent and forgotten, so a lamp that never moved kept the slider's level
     until the next poll repainted it, and a failure vanished. Only the LAST
     commit per device reads back, so a drag that sends several levels is
     judged on the one it ended on. */
  var SLIDE_TOLERANCE = 2;   // percent: dimmers round, and some step in 2s
  var LEVEL_DELAY_MS = 300;
  var levels = {};           // device id -> { v } while the lamp is on its way to it
  function levelOf(d) { return d && d.brightness != null ? parseInt(d.brightness, 10) : NaN; }
  function dropLevel(id, key) {
    if (!levels[id]) return;
    delete soon['level:' + id];
    delete levels[id];
    redFigure(id, key, false);
  }
  /* A finger that lands on a slider and then scrolls the page has asked for no
     level: a lamp that was off came on at half (3.109.0). The browser takes
     the finger over for the scroll and says so (pointercancel). */
  var held = null;           // the slider under the finger, and where it stood
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('pointerdown', function (e) {
      var t = e.target;
      held = t && t.type === 'range' && t.dataset && t.dataset.id ? { el: t, was: t.value } : null;
      if (held) t._scrolled = false;
    }, true);
    root.document.addEventListener('pointercancel', function () {
      if (!held) return;
      held.el.value = held.was;
      slide(held.el);
      held.el._scrolled = true;            // the change event that follows is not a press
      held = null;
    }, true);
  }
  function slideCommit(el) {
    if (el._scrolled) { el._scrolled = false; return; }
    var id = parseInt(el.dataset.id, 10), value = parseInt(el.value, 10), key = keyOf(el) || 'device:' + id;
    if (!api) return;
    var a = api, mine = levels[id] = { v: value }, at = NaN;
    if (root.DashAction && root.DashAction.forget) root.DashAction.forget(key);
    delete doubts[key];
    redFigure(id, key, true);
    function asked(d) { return Math.abs(levelOf(d) - value) <= SLIDE_TOLERANCE; }
    /* Over, unless a later change has taken it up. The knob goes where the lamp
       stands, and its row says so; where that is not known both are left. */
    function over(stands) {
      if (levels[id] !== mine) return false;
      delete levels[id];
      redFigure(id, key, false);
      if (isNaN(stands)) return true;
      el.value = String(stands);
      slide(el);
      drawnAs(key, function (its) {
        if (its.querySelector && its.querySelector('.d-sw')) paintRow(its, stands > 0, stands > 0 ? 'On at ' + stands + '%' : 'Off');
      });
      return true;
    }
    function whereItIs() { return Promise.resolve(a.getDevice(id)).then(levelOf).catch(function () { return NaN; }); }
    later('level:' + id, LEVEL_DELAY_MS, function () {
      Promise.resolve().then(function () { return a.setBrightness(id, value); }).then(function () {
        return watch(a, id, function (d) { return !isNaN(levelOf(d)); },
          function (d) { return levels[id] !== mine || asked(d); }, function (d) { at = levelOf(d); });
      }).then(function (did) {
        // No reading at all is no verdict: as asked, and the next poll paints it.
        if (!over(did === false ? at : value)) return;
        if (did) keep(id, value > 0, value);
        if (did === false) doubt(key, [id], asked, 'No confirmation — it is at ' + at + '%');
        ended();
      }, function (e) {
        if (levels[id] !== mine) return undefined;
        sayFailed(key, e);
        doubt(key, [id], asked);
        return whereItIs().then(over);
      });
    }, function () {
      say(key, 'error', 'Failed — not sent in time', NOT_SENT);
      whereItIs().then(over);
    });
  }
  /* Said of a change that waited too long, in a page that was put to sleep. */
  var NOT_SENT = 'Not sent';

  /* ---- heating zone ---------------------------------------------------- */
  var SETPOINT_MIN = 8;      // RAMSES TRVs clamp at 8°C — 5 was silently raised
  var SETPOINT_MAX = 28;
  var PENDING_MS   = 305000;   // bound confirmation waiting; RAMSES retries for five minutes
  var READBACK_MS  = 5000;
  var SEND_DELAY_MS = 1200;    // a run of taps settles before one command is sent
  var TRV_STALE_MS = 3 * 3600 * 1000;   // flag a TRV unheard for more than 3 hours
  var pending = {};          // device id -> { v, t }
  var sentSp = {};           // device id -> a setting sent and not yet shown by the radiator
  var notices = {};          // said in the card's own line, never laid over it
  var NOTE_KEEP_MS = 120000; // a settled note goes after this (3.73.5): "Confirmed at 21
                             // degrees" used to stay for good, long after the setting changed
  var presses = {};          // device id -> how many presses so far (see bump)
  var holds = {};            // device id -> { until: ms, or null for a permanent one }

  /* Rooms the heating controller is leaving alone because somebody set them
     by hand (v3.72.0), from the evoHomeStatus reply's handHolds. The page
     hands the list over each time it has one; an empty or missing list
     clears it, so a hold that was cancelled does not linger on the card. */
  function setHolds(list) {
    var next = {};
    (Array.isArray(list) ? list : []).forEach(function (h) {
      if (!h || !isFinite(Number(h.id))) return;
      var until = h.until == null ? null : Number(h.until) * 1000;
      if (until !== null && !isFinite(until)) return;
      next[Number(h.id)] = { until: until };
    });
    holds = next;
  }
  /* "2:05pm", "noon", "midnight": a time as a person says it. */
  function clockWords(ms) {
    var d = root.DashUI && root.DashUI.houseDate ? root.DashUI.houseDate(ms) : new Date(ms);
    var h = d.getHours(), m = d.getMinutes();
    if (h === 0 && m === 0) return 'midnight';
    if (h === 12 && m === 0) return 'noon';
    return (h % 12 || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm');
  }

  function currentTemp(d) {
    var s = d.states || {};
    // A RAMSES zone that has never reported a temperature holds the 0.0 it
    // was created with. That is not a reading (3.73.5).
    if (neverMeasured(s)) return null;
    var cand = [s.temperatureInput1, s.temperature, d.displayStateValRaw];
    for (var i = 0; i < cand.length; i++) {
      var n = parseFloat(cand[i]);
      if (!isNaN(n) && n > -50 && n < 100) return n;
    }
    return null;
  }
  function setpoint(d) {
    var seeded = neverMeasured(d.states || {});
    if (d.setpointHeat != null) {
      var own = parseFloat(d.setpointHeat);
      if (!isNaN(own) && !(seeded && own <= 0)) return own;   // "n/a" is no setpoint; nor is a seed 0
    }
    if (seeded && !(parseFloat((d.states || {}).setpointHeat) > 0)) return null;
    var n = parseFloat((d.states || {}).setpointHeat);
    return isNaN(n) ? null : n;
  }
  /* RAMSES ESP creates a zone with temperature 0.0, setpoint 0.0 and
     temperatureSeenEpoch 0, and fills them in as the valve reports. */
  function neverMeasured(s) {
    return ('temperatureSeenEpoch' in s) && !(Number(s.temperatureSeenEpoch) > 0);
  }
  /* Calling for heat = the valve is open, or the radiator's own call-for-heat
     flag is on, or its own heat demand is above nought. They are believed as
     they are: a page used to want the room 0.2 degrees under its setting
     too, and hid a radiator that was asking. The flag is read from the states
     first and the device second: the room page's old copy read only the second
     and missed it on every RAMSES zone. A radiator that cannot be believed now
     is not calling: not answering, behind a gateway that has gone, or with an
     old reading, whose flag and demand are as old. now is for stale(). */
  /* Can this zone say whether it is calling for heat? A Z-Wave floor
     thermostat reports neither a valve nor a call-for-heat state, and was told
     "Not calling for heat" while it heated (3.73.5). */
  function knowsDemand(d) {
    var s = d.states || {};
    return s.hvacHeaterIsOn !== undefined || d.hvacHeaterIsOn !== undefined
        || demand(d) != null
        || ('valve-position' in s) || ('valvePosition' in s);
  }
  /* The radiator's own heat demand, 0 to 100, or null when it has none.
     RAMSES ESP writes -1 while it has no fresh figure. Only a device with a
     setting counts: the boiler relay has a heat demand too, and is not a
     radiator. */
  function demand(d) {
    var s = d.states || {};
    if (d.setpointHeat == null && s.setpointHeat === undefined) return null;
    var n = parseFloat(s.heatDemand);
    return n >= 0 ? n : null;
  }
  function heating(d, now) {
    if (notLiveReason(d) || stale(d, now)) return false;
    var s = d.states || {};
    var valve = parseFloat(s['valve-position'] || s.valvePosition || 0);
    var hv = s.hvacHeaterIsOn !== undefined ? s.hvacHeaterIsOn : d.hvacHeaterIsOn;
    return valve > 0 || isOn(hv) || demand(d) > 0;
  }
  function tempClass(t) {
    if (t == null) return '';
    if (t < 16) return 'cold';
    if (t < 21) return '';
    if (t < 24) return 'warm';
    return 'hot';
  }
  /* RAMSES TRVs report lastSeen as a local "YYYY-MM-DD HH:MM:SS" string; a
     TRV that has dropped off the radio stops updating it. */
  function lastSeen(d) {
    var v = (d.states || {}).lastSeen;
    if (!v) return null;
    // Read in the SERVER's zone (DashUI.serverTime): read in the browser's,
    // every valve looked eleven hours silent from Australia.
    var t = (root.DashUI && root.DashUI.serverTime) ? root.DashUI.serverTime(v)
                                                    : Date.parse(String(v).replace(' ', 'T'));
    return isNaN(t) ? null : t;
  }
  /* When the zone's TEMPERATURE was last reported, in ms: 0 for never, null
     when the zone does not say. RAMSES ESP keeps temperatureSeenEpoch for
     exactly this. lastSeen also moves on setpoint and mode reports, so a
     valve whose sensor had died kept a frozen temperature looking fresh. */
  /* The radio gateway this zone is heard through has gone (RAMSES ESP's own
     states). One rule for the card and for anything else that asks whether
     a zone's setpoint can be believed (3.73.13). */
  function gatewayOff(d) {
    var s = (d && d.states) || {};
    return String(s.gatewayStatus == null ? '' : s.gatewayStatus).toLowerCase() === 'offline'
        || String(s.online == null ? '' : s.online).toLowerCase() === 'false';
  }
  /* '' when the zone can be believed, else why not: unknownReason's words,
     or 'gateway offline'. */
  function notLiveReason(d) {
    return unknownReason(d) || (gatewayOff(d) ? 'gateway offline' : '');
  }

  function tempSeen(d) {
    var s = d.states || {};
    if ('temperatureSeenEpoch' in s) {
      var e = Number(s.temperatureSeenEpoch);
      return (isFinite(e) && e > 0) ? e * 1000 : 0;
    }
    return lastSeen(d);
  }
  /* Is the zone's temperature too old to count? Unheard for TRV_STALE_MS, or
     called silent by the heating plugin. A zone that gives no time is never
     stale: absence is not evidence. */
  function stale(d, now) {
    var s = d.states || {};
    if (String(s.trvStatus || '').toLowerCase() === 'silent') return true;
    var t = tempSeen(d);
    if (t == null || t === 0) return false;
    return ((now == null ? Date.now() : now) - t) > TRV_STALE_MS;
  }
  /* It answers, and has sent no temperature for hours: its last one is old, its
     setting is not. Home, Heating and the room page tell it apart from one that
     does not answer, by this one rule. */
  function unmeasured(d, now) {
    var heard = lastSeen(d);
    if (now == null) now = Date.now();
    return !notLiveReason(d) && stale(d, now) && !/^silent$/i.test((d.states || {}).trvStatus || '') && heard != null && now - heard <= TRV_STALE_MS;
  }
  /* A radiator by its name in a sentence: "the Study radiator", "the Hall
     thermostat". One whose name says what it is needs no word more. */
  function zoneNamed(d) {
    var n = String(d.name || '').replace(/\s+(Radiator|Thermostat)$/i, '');
    return 'the ' + n + (/heat|floor|rail|boiler|radiator|thermostat|\btrv\b/i.test(n) ? '' : isValve(d) ? ' radiator' : ' thermostat');
  }
  function shownPending(id) {
    var p = pending[id];
    if (p && Date.now() - p.t >= PENDING_MS) { delete pending[id]; p = null; }
    return p ? p.v : null;
  }
  /* What was said of the last change to a radiator, while it still holds. A
     settled note goes once it is old: nothing else ever removed one (3.73.5).
     "Not confirmed" goes as soon as the radiator is found as asked. */
  var noteOf = {};           // device id -> { at, kind: 'wait'|'ok'|'bad', want }
  function noticeOf(d) {
    var n = noteOf[d.id];
    if (!notices[d.id] || pending[d.id]) return notices[d.id] || '';
    var own = n && n.kind === 'bad' && n.want != null && !notLiveReason(d) ? setpoint(d) : null;
    if (!n || Date.now() - n.at > NOTE_KEEP_MS || (own != null && Math.abs(own - n.want) < 0.5)) {
      delete notices[d.id];
      delete noteOf[d.id];
    }
    return notices[d.id] || '';
  }

  /* One step up or down. Integer steps only (the REST API rejects fractional
     setpoints), rounded in the direction of the tap, chained from any value
     still pending, and READ BACK: a stopped heating plugin swallows the
     command without an error, and the page used to show the new number as
     if it had landed. It starts from the figure the card shows, what the
     room is meant to be at (data-from), and not from the valve's own setting.

     Only the LAST press on a radiator checks (v3.41.1). Every press used to
     check its own value 2.5 s later, so four quick taps from 8 to 12 had the
     first one find 12 where it expected 9 and report the change as refused
     — when the radiator had taken all four. Live-found on an iPhone.

     Only the last press SENDS, too (v3.71.4). Each tap used to go out as its
     own command, so a climb from 12 to 22 put 13, 17, 21 and 22 on the
     heating radio one after another, each resent while unconfirmed. The
     card shows every tap at once, and one command leaves SEND_DELAY_MS
     after the last of them, or at once when the page is left (later()).

     A zone whose gateway is offline is not sent to at all: the heating
     plugin would refuse it, and the page used to wait five minutes to say
     so. gatewayStatus is RAMSES ESP's state; a zone without it is sent as
     before. */
  function bump(id, dir) {
    var el = root.document && root.document.getElementById('sp-' + id);
    if (!el || !api) return Promise.resolve(false);
    var actual = parseFloat(el.dataset.from), low = parseFloat(el.dataset.min), high = parseFloat(el.dataset.max);
    if (isNaN(actual)) return Promise.resolve(false);
    var base = pending[id] ? pending[id].v : actual;
    // Already at or past the end: set to 30 elsewhere, plus would have sent 28.
    if (dir > 0 ? base >= high : base <= low) return Promise.resolve(false);
    var next = base % 1 === 0 ? base + dir : (dir > 0 ? Math.ceil(base) : Math.floor(base));
    next = Math.max(low, Math.min(high, next));
    if (next === base) return Promise.resolve(false);          // at the clamp: nothing to send
    var mine = presses[id] = (presses[id] || 0) + 1, name = el.dataset.name || '';
    function note(text, kind) {
      if (presses[id] !== mine) return;
      notices[id] = text;
      noteOf[id] = { at: Date.now(), kind: kind, want: next };
      var node = root.document.getElementById('zone-note-' + id);
      if (!node) return;                                       // its card has gone from the page
      node.textContent = text || node.dataset.then || '';
      node.classList.toggle('d-bad', kind === 'bad');
      node.classList.toggle('d-dim', kind !== 'bad');
      if (text && root.DashAction && root.DashAction.aloud) root.DashAction.aloud((name ? name + '. ' : '') + text);
    }
    /* The figure as it now stands, wherever the page has drawn it since. */
    function figure(text, waiting) {
      var live = root.document.getElementById('sp-' + id) || el;
      live.textContent = text;
      if (live.classList) live.classList.toggle('d-waiting', !!waiting);
      return live;
    }
    function asItWas() {
      var live = root.document.getElementById('sp-' + id) || el, v = parseFloat(live.dataset.from);
      figure(temp.whole(isNaN(v) ? actual : v));
    }
    if (el.dataset.gw === 'offline') {
      delete pending[id];
      asItWas();
      note('Not sent. The heating gateway is offline or cannot hear the heating controller, ' +
           'so the radiator would not get it.', 'bad');
      return Promise.resolve(false);
    }
    pending[id] = { v: next, t: Date.now() };
    figure(next.toFixed(0) + '°', true);
    note('Waiting for ' + next.toFixed(0) + ' degrees to be confirmed.', 'wait');
    later('setpoint:' + id, SEND_DELAY_MS, function () {
      if (presses[id] !== mine) return undefined;      // a later tap took over: it sends, not this one
      // Plus then minus: back at what it was. Nothing to send, and nothing
      // to wait for (3.73.9).
      var settled = root.document.getElementById('sp-' + id) || el;
      if (parseFloat(settled.dataset.from) === next && sentSp[id] == null) {
        delete pending[id];
        figure(temp.whole(next));
        note('');
        return undefined;
      }
      return send();
    }, function () {
      if (presses[id] !== mine) return;
      delete pending[id];
      asItWas();
      note('Not sent. This device went to sleep before it could be.', 'bad');
    });
    return Promise.resolve(true);

    function send() {
    sentSp[id] = next;                       // on its way until the radiator shows it
    return Promise.resolve(api.setHeatSetpoint(id, next)).then(function () {
      var attempts = 0;
      function check() {
        if (presses[id] !== mine) return Promise.resolve();
        attempts++;
        return Promise.resolve(api.getDevice(id)).then(function (d) {
          if (presses[id] !== mine) return;
          var got = d ? setpoint(d) : null;
          if (got != null && isFinite(got) && Math.abs(got - next) < 0.5) {
            delete pending[id];
            delete sentSp[id];
            byHand[id] = { v: got, at: Date.now(), until: Date.now() + BY_HAND_MS };
            try { root.sessionStorage.setItem(BY_HAND, JSON.stringify(byHand)); } catch (e) { /* only this page knows then */ }
            figure(temp.whole(got)).dataset.from = String(got);
            note('Confirmed at ' + root.DashUI.deg(got, 0) + ' degrees.', 'ok');
            ended();
            return;
          }
          if (attempts < 60) {
            root.setTimeout(check, READBACK_MS);
            return;
          }
          delete pending[id];
          delete sentSp[id];
          asItWas();
          note('Not confirmed after five minutes.' + (got == null || !isFinite(got) ?
            ' The current target is unavailable.' : ' The controller still reports ' + root.DashUI.deg(got) + ' degrees.') +
            ' The controller may not have received it, or a heating rule changed it.', 'bad');
        }).catch(function () {
          if (presses[id] !== mine) return;
          if (attempts < 60) { root.setTimeout(check, READBACK_MS); return; }
          delete pending[id];
          asItWas();
          note('Cannot check the temperature change. The connection is unavailable.', 'bad');
        });
      }
      root.setTimeout(check, READBACK_MS);
      return true;
    }).catch(function (error) {
      if (presses[id] !== mine) return false;
      delete pending[id];
      asItWas();
      var why = root.DashAction && root.DashAction.why ? root.DashAction.why(error || 'no answer') : 'no answer from the house';
      note(/^no answer/.test(why) ? 'No answer from the house, so it may not have been set.' : 'Not sent: ' + why + '.', 'bad');
      return false;
    });
    }
  }

  /* ---- temperatures (3.0) ------------------------------------------------- */
  /* One way of saying a temperature, and one place for its unit and limits, in
     a house that reads Celsius or Fahrenheit. The valves take whole degrees. */
  function unitOf(d) {
    var set = String((root.INDIGO_CONFIG || {}).temperatureUnit || ''), s = (d && d.states) || {}, m, own;
    if (set) return /^\W*f/i.test(set) ? 'F' : 'C';
    ['setpointHeat.ui', 'temperatureInput1.ui', 'temperature.ui'].forEach(function (k) {
      m = m || /\d\s*(?:\u00b0|deg(?:rees)?)?\s*([CF])\s*$/i.exec(String(s[k] == null ? '' : s[k]));
    });
    if (m) return m[1].toUpperCase();
    own = d ? setpoint(d) : null;
    return own != null && own > 40 ? 'F' : 'C';          // nobody sets a radiator to 40 degrees Celsius
  }
  var temp = {
    unit: unitOf,
    min: function (d) { return unitOf(d) === 'F' ? 46 : SETPOINT_MIN; },
    max: function (d) { return unitOf(d) === 'F' ? 82 : SETPOINT_MAX; },
    say: function (v) { var t = root.DashUI.deg(v); return t == null ? 'No reading' : t + '\u00b0'; },
    whole: function (v) {
      if (root.DashUI.deg(v) == null) return 'No reading';
      return root.DashUI.deg(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1) + '\u00b0';
    },
    band: function (v, d) { return tempClass(v != null && unitOf(d) === 'F' ? (v - 32) / 1.8 : v); }
  };

  /* ---- what a radiator is meant to be at (F-127) ---------------------------- */
  /* RAMSES ESP's timetableData: a week, Monday first ("0" to "6"), each day a
     list of [minute of the day, degrees]. Null when there is none. */
  function weekOf(d) {
    var table = ((d && d.states) || {}).timetableData, any = false, week = [];
    try { if (typeof table === 'string') table = JSON.parse(table); } catch (_) { return null; }
    if (!table || typeof table !== 'object') return null;
    for (var day = 0; day < 7; day++) {
      week[day] = (Array.isArray(table[day]) ? table[day] : []).filter(function (p) {
        return Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && p[0] >= 0 && p[0] < 1440;
      }).sort(function (a, b) { return a[0] - b[0]; });
      any = any || week[day].length > 0;
    }
    return any ? week : null;
  }
  /* What the timetable wants at `ms`, and its next change to something else:
     { temp, next: { atMs, temp } or null }. By the house's own clock. */
  function planAt(week, ms) {
    var at = root.DashUI.serverNow(ms), day = (new Date(dayOf(ms)).getUTCDay() + 6) % 7, want = null, n, list, i, p, ymd;
    for (n = 0; n <= 7 && want === null; n++) {                  // the last one gone by, looking back a week
      list = week[(day - n + 14) % 7];
      for (i = list.length - 1; i >= 0 && want === null; i--) if (n > 0 || list[i][0] <= at.min) want = list[i][1];
    }
    for (n = 0; n <= 7; n++) {
      list = week[(day + n) % 7];
      for (i = 0; i < list.length; i++) {
        p = list[i];
        if (p[1] === want || (n === 0 && p[0] <= at.min) || (n === 7 && p[0] > at.min)) continue;
        ymd = new Date(dayOf(ms) + n * DAY_MS).toISOString().slice(0, 10);
        return { temp: want, next: { atMs: root.DashUI.serverTime(ymd + ' ' + two(Math.floor(p[0] / 60)) + ':' + two(p[0] % 60) + ':00', ms), temp: p[1] } };
      }
    }
    return { temp: want, next: null };
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }

  /* The heating controller's own reply (evoHomeStatus): the rooms it leaves
     alone because somebody set them by hand, and while a Boost runs, what each
     boosted room was sent. */
  var boosts = {}, toBoost = {};           // device id -> { temp, untilMs, held: why not }, and of every room a boost is for { temp, untilMs }
  /* How long the controller leaves a change made by hand alone, in minutes:
     its owner may choose another time than the usual hour, or none at all. */
  var holdMin = 60;
  /* What the controller puts on every timetable for the weather, in degrees
     Celsius: a degree or two less when it is mild outside, more when snow is
     forecast. 0 when there is none, or nobody can say. */
  var weatherBy = 0;
  /* What the controller says of each radiator at its last check (EvoHomeControl
     1.36.0): { why, temp, rule, firm, untilMs, guest }. why is the reason for
     its setting (temp), and rule the one that stands behind it, which decides
     the radiator once the window is shut, the room has cooled, or the change
     made by hand or the boost is over. A page that took the timetable for what
     comes next promised 18 at 5pm to a room held at 12 by its sliding door,
     nearly every afternoon as that door was shut on a warm room (23-12-2026).
     One radiator has a warm morning, and a floor its hours. bothOutBy: the
     degrees off every timetable while everybody is out. turns: when the
     heating next goes off for the summer, and when it comes back on. An older
     controller sends none of it. */
  var reasons = {}, checkedMs = 0, morning = null, floorRun = null, floorId = null, bothOutBy = 0, turns = { offMs: null, onMs: null };
  function daily(x) {
    var from = x ? Number(x.from) * 1000 : NaN, until = x ? Number(x.until) * 1000 : NaN;
    return from > 0 && until > from && isFinite(Number(x.temp)) ? { id: Number(x.id), temp: Number(x.temp), fromMs: from, untilMs: until, on: x.on === true, waits: x.waits === true, window: x.window } : null;
  }
  function toMs(s) { return Number(s) > 0 ? Number(s) * 1000 : null; }
  /* everyMs: how often the page asks. One answer that does not come says
     nothing of the house, so what was said last stands for two rounds, and for
     40 seconds at least. A page without it (Heating) keeps its own count. */
  var saidAt = 0;
  function setStatus(r, everyMs) {
    r = r && r.ok ? r : null;
    if (r) saidAt = Date.now();
    else if (everyMs && Date.now() - saidAt < Math.max(40000, 2.2 * everyMs)) return;
    var ends = r ? Number(r.boostExpiry) * 1000 : 0, held = r ? r.handHoldMinutes : null, off = (r && r.summer) || {};
    reasons = {};
    checkedMs = r ? Number(r.checkedAt) * 1000 || 0 : 0;
    (r && Array.isArray(r.reasons) ? r.reasons : []).forEach(function (x) {
      if (x && isFinite(Number(x.id)) && isFinite(parseFloat(x.temp))) {
        reasons[Number(x.id)] = { why: String(x.why || ''), temp: Number(x.temp), rule: String(x.rule || ''), firm: x.firm === true,
                                  untilMs: toMs(x.until), guest: typeof x.guest === 'number' ? x.guest : null, askedMs: toMs(x.asked) || 0 };
      }
    });
    morning = r ? daily(r.morning) : null;
    floorRun = r ? daily(r.floor) : null;
    floorId = r && Number(r.floorId) > 0 ? Number(r.floorId) : null;
    bothOutBy = r && typeof r.bothOut === 'number' ? r.bothOut : 0;
    turns = { offMs: toMs(off.off), onMs: toMs(off.on) };
    weatherBy = r && typeof r.weatherOffset === 'number' && Math.abs(r.weatherOffset) <= 5 ? r.weatherOffset : 0;
    if (r) holdMin = typeof held === 'number' && held >= 0 && held <= 1440 ? Math.round(held) : 60;
    setHolds(r ? r.handHolds : []);
    boosts = {}; toBoost = {};
    if (!(ends > 0)) return;
    // One set by hand gets the boost when its hour is over, unless something keeps the boost from it.
    (Array.isArray(r.boostFor) ? r.boostFor : []).forEach(function (b) { if (b) toBoost[Number(b.id)] = { temp: Number(b.temp), untilMs: ends }; });
    (Array.isArray(r.boostRooms) ? r.boostRooms : []).forEach(function (b) {
      if (b && !b.byHand) boosts[Number(b.id)] = { temp: b.requested == null ? null : Number(b.requested), untilMs: ends, held: String(b.held || '') };
    });
  }
  /* A change made here and shown by the radiator is one made by hand. The
     controller's own list says so only after its next check. */
  var BY_HAND_MS = 600000, OLD_LIST_MS = 10000;
  function forHowLong() {
    if (holdMin === 60) return 'For an hour';
    if (holdMin === 0) return 'Change';
    return 'For ' + (holdMin % 60 ? holdMin + ' minutes' : holdMin / 60 + ' hours');
  }
  var BY_HAND = 'dash_by_hand', byHand = {};       // device id -> { v, at, until }, kept for the next page of this tab
  try { byHand = JSON.parse(root.sessionStorage.getItem(BY_HAND)) || {}; } catch (e) { byHand = {}; }

  /* A radiator takes half a minute or so to show the setting it was sent (636 of
     them in the five days to 23-12-2026: 6 seconds as a rule, 47 at the longest),
     and until then the figure it shows and the controller's reason do not go
     together: "Turned down to 19\u00b0 for now", at every step of the timetable.
     The controller says since when it waits for an answer. unanswered: since when,
     or 0. A setting changed after that is the answer, or somebody's own. */
  var NOT_TAKEN_MS = 120000;
  function changedMs(d) { return Number((d.states || {}).setpointChangedAtEpoch) * 1000 || 0; }
  function unanswered(d, said) {
    if (!said || !said.askedMs || setpoint(d) == null || Math.abs(setpoint(d) - said.temp) < 0.26) return 0;
    return changedMs(d) >= said.askedMs ? 0 : said.askedMs;
  }
  /* The other way round: the radiator shows a new setting, and the reason for it
     has not been read yet. A page asks for those every 15 seconds, Home every 60. */
  var READ_MS = 75000;
  function unread(d, said, now) {
    return !!said && checkedMs > 0 && changedMs(d) > checkedMs && now - changedMs(d) < READ_MS;
  }
  /* What it is meant to be at, and who says so. "Setpoint" is only the last
     figure sent to the valve: a heating controller sends figures of its own,
     and on nine radiators of twelve they were not what the room was meant to
     have (22-12-2026).
       hold    set by hand, and left alone until untilMs (null: until it is changed)
       boost   a Boost runs, and the valve shows its figure
       plan    the timetable
       guest   the room's guest timetable, which only the controller knows
       set     none of these: the valve's own setting
     and by a rule of the controller's own, which it names itself (OWN below):
       shut, away, morning, drying, cancelled, summer
     next is the change that comes after it: { atMs, temp }, with temp null
     where nobody here can say to what, and off: true where the heating goes
     off for the summer. aim, with a timetable, is what the heating goes for
     just now: temp, or some degrees from it in this weather. A valve set
     higher than that is in the hands of another of the controller's rules, and
     then it is temp too. why is the rule that keeps the valve from it:
     "window", "mild". late: the timetable has stepped since the last check;
     stuck: the last setting was not taken; kept: it does not follow its
     timetable; sent: the setting it was sent last, which it may not show yet;
     unread: it shows a new one, and why has not been read yet; warm: the
     controller turned it down because it is warm enough, or nearly. */
  function meant(d, now, o) {
    if (!d) return null;
    now = now || page.now || Date.now();
    o = o || {};
    if (cools(d)) return coolTo(d) == null ? null : { temp: coolTo(d), from: 'cool', next: null };
    var id = d.id, own = setpoint(d), week = weekOf(d), runs = (root.INDIGO_CONFIG || {}).heatingControls === true;
    var near = function (v) { return own != null && v != null && Math.abs(own - v) < 0.26; };
    var said = o.reason !== undefined ? o.reason : reasons[id], rule = (said && said.rule) || '', firmly = !!(said && said.firm);

    var h = o.hold !== undefined ? o.hold : holds[id] && { untilMs: holds[id].until }, mine = byHand[id];
    // A list that was read before the radiator took it still has the old figure,
    // which is no sign that somebody has changed it since: the card went back to
    // the timetable's, and the next press started from there.
    if (mine && own != null && !near(mine.v) && Date.now() - mine.at < OLD_LIST_MS) own = mine.v;
    if (h && own != null && !(h.untilMs != null && h.untilMs <= now)) {
      return { temp: own, from: 'hold', untilMs: h.untilMs == null ? null : h.untilMs, next: h.untilMs == null ? null : goesTo(d, h.untilMs, said, toBoost[id]) };
    }
    // The next press's figure, in the list a moment before it is confirmed.
    if (mine && !near(mine.v) && near(shownPending(id))) mine = { v: own, until: Infinity };
    if (mine && (mine.until < Date.now() || !near(mine.v))) mine = byHand[id] = null;
    if (mine && runs && week) return { temp: own, from: 'hold', untilMs: undefined, next: null };

    // The controller's own word for the setting, while the radiator still has that
    // setting or has yet to show it. A room over its plan, or one whose window has just
    // been shut, is held by the rule behind that too, and it is the one that lasts.
    var asked = unanswered(d, said), why = said && (asked || near(said.temp)) ? said.why : null, by = why;
    var stuck = why === 'refused' || (asked > 0 && now - asked > NOT_TAKEN_MS);
    if (why !== null && rule && (/^(limit|warm)?$/.test(why) || (why === 'boost cancelled' && rule === 'sliding door'))) by = rule;

    var b = o.boost !== undefined ? o.boost : boosts[id];
    if (b && !(b.untilMs <= now) && !(b.held && by && (OWN[by] || RULE[by]))) {
      if (near(b.temp) && !b.held) return { temp: own, from: 'boost', untilMs: b.untilMs, next: goesTo(d, b.untilMs, said) };
      return { temp: own, from: 'set', asked: b.held ? null : b.temp, held: b.held || '', next: null };
    }
    if (asked) own = said.temp;            // a Boost says what the radiator shows, and the rest what it was sent
    if (by && OWN[by]) {
      var ends = by === 'morning' ? morning && morning.untilMs : by === 'summer' ? turns.onMs : by === 'boost cancelled' ? said.untilMs : null;
      return { temp: own, from: OWN[by], untilMs: ends || null, firm: firmly, stuck: stuck, soon: by === 'summer' && ends - now < DAY_MS,
               next: by === 'summer' ? planAfter(d, now, said) : ends ? goesTo(d, ends, said) : null };
    }
    /* An override that lasts is not the timetable: the summer hold of an older
       controller, one made at the heating's own controller. The controller here
       renews its figures every hour or two, and they are only its way of
       keeping to the plan. */
    var s = d.states || {}, mode = String(s.zoneMode || ''), over = s.zoneOverrideUntil ? root.DashUI.serverTime(s.zoneOverrideUntil, now) : NaN;
    var forced = /permanent/i.test(mode) || (/override/i.test(mode) && (!runs || over - now > DAY_MS));
    var guest = said && said.guest != null, plan = guest ? said.guest : week ? wants(d, week, now) : null, from = guest ? 'guest' : 'plan';
    if (!forced && by && RULE[by]) {
      // Where another rule would have it once this one has passed, it is not meant to be at its timetable's figure either.
      if (plan == null || (HOLDS[rule] && rule !== by)) return { temp: own, from: 'set', why: by, aim: own, next: planAfter(d, now, said), firm: firmly, stuck: stuck };
      return { temp: plan, from: from, why: by, aim: own, next: planAfter(d, now, said), firm: firmly, stuck: stuck };
    }
    if (plan != null && !forced) {
      var warm = !guest && !!morningAt(d, now), aim = weatherBy && unitOf(d) === 'C' && !warm ? plan + weatherBy : plan;
      var late = !!checkedMs && !guest && wants(d, week, checkedMs) !== plan;
      // Just after its timetable has gone down it still has the figure from before, and that tells of no other rule.
      if (own != null && own > aim + 0.26 && !late) aim = plan;
      // What it was sent at the last check is what it goes for, unless its timetable has moved on since.
      if ((why === '' || why === 'limit') && checkedMs && !late) aim = own;
      return { temp: plan, from: from, next: planAfter(d, now, said), aim: aim, sent: own, late: late, warm: why === 'warm', firm: firmly, stuck: stuck, kept: !!HOLDS[rule],
               unread: why === null && unread(d, said, now) };
    }
    if (own == null) return null;
    return { temp: own, from: 'set', untilMs: forced && over > now ? over : null, next: forced && over > now ? goesTo(d, over, said) : null, forced: forced, firm: firmly };
  }

  /* Where one goes at `at`, when what holds it now is over: { atMs, temp }.
     temp is null where the timetable's figure is not what it would get: with a
     guest, or while everybody is out. Null where a rule holds it whatever its
     timetable has, so nothing is known to come. boost: one that will have it. */
  function goesTo(d, at, said, boost) {
    var week = weekOf(d), r = said || {};
    if (turns.offMs && at >= turns.offMs) return null;
    if (boost && at < boost.untilMs && (!HOLDS[r.rule] || r.rule === 'mild')) return { atMs: at, temp: boost.temp, untilMs: boost.untilMs };
    if (HOLDS[r.rule]) return null;
    return { atMs: at, temp: week && !r.rule && r.guest == null ? wants(d, week, at) : null };
  }
  /* The change after `at`, by the timetable with the warm morning laid over the
     hours it has: { atMs, temp }, { atMs, off: true } where the heating goes
     off for the summer, or null. Null too where the timetable is not what the
     heating goes by, but for the warm morning, which comes on a mild day too. */
  function planAfter(d, at, said) {
    var week = weekOf(d), r = said || reasons[d.id] || {}, m = morningOf(d), off = turns.offMs, next;
    if (!week || (off && at >= off)) return null;
    if (r.rule === 'summer') {
      if (!turns.onMs || r.firm) return null;                      // firm: its sliding door is shut, and that holds it when the summer is over
      if (at < turns.onMs) return { atMs: turns.onMs, temp: wants(d, week, turns.onMs) };
    } else if (r.guest != null || HOLDS[r.rule]) {
      return r.rule === 'mild' && m && at < m.fromMs && !(off && m.fromMs >= off) ? { atMs: m.fromMs, temp: m.temp } : null;
    }
    next = planAt(week, at).next;
    if (m && at < m.untilMs) {
      if (at >= m.fromMs) next = { atMs: m.untilMs, temp: planAt(week, m.untilMs).temp };
      else if (!next || next.atMs >= m.fromMs) next = { atMs: m.fromMs, temp: m.temp };
    }
    return off && (!next || next.atMs >= off) ? { atMs: off, temp: null, off: true } : next;
  }
  /* The changes to come in one radiator before `endMs`: [{ atMs, temp }], each to
     another figure than the last, and { atMs, off: true } as above. boost: it is
     the boost's end. One list for every page: Heating's changes ahead, and the
     line of Home and Night check. Worked out on each, they gave one house two
     lists while a boost ran. */
  function changesOf(d, now, endMs) {
    var m = notLiveReason(d) || !weekOf(d) ? null : meant(d, now), said = reasons[d.id], b = boosts[d.id], out = [], n = 0, was, next;
    if (!m) return out;
    var ends = (b || toBoost[d.id] || {}).untilMs;
    was = m.temp; next = m.next;
    // One that the boost leaves alone, or that has not taken it yet, goes on with its timetable when that ends.
    if (m.from === 'set' && !m.why && b) next = b.held ? { atMs: ends, temp: null } : goesTo(d, ends, said);
    for (; next && next.atMs < endMs && n < 200; n++) {
      if (next.off) { if (next.atMs > now) out.push(next); break; }
      if (next.atMs > now && next.temp !== was) {
        was = next.temp;                                                     // null: to a figure that nobody here knows
        if (was != null) out.push({ atMs: next.atMs, temp: was, boost: next.atMs === ends });
      }
      next = next.untilMs ? goesTo(d, next.untilMs, said) : planAfter(d, next.atMs, said);
    }
    return out;
  }
  /* The warm morning of this radiator, and the same while `at` is in its hours. Its hour
     has come and its window is open: shut, it goes straight to the morning's figure. */
  function morningOf(d) { return morning && morning.id === Number(d.id) ? morning : null; }
  function morningAt(d, at) { var m = morningOf(d); return m && at >= m.fromMs && at < m.untilMs ? m : null; }
  /* What its timetable has at `at`. */
  function wants(d, week, at) { var m = morningAt(d, at); return m ? m.temp : planAt(week, at).temp; }

  /* The controller's own rules, by the names it gives them. OWN: the setting is
     the rule's, whatever the timetable has. RULE: the timetable stands, and the
     rule keeps the valve from it for now: what is so, after "while". HOLDS: as
     long as one of these stands, no change of the timetable comes. */
  var OWN = { 'sliding door': 'shut', away: 'away', morning: 'morning', drying: 'drying', 'boost cancelled': 'cancelled', boost: 'boost', summer: 'summer' };
  var RULE = { window: 'a window is open', door: 'an outside door is open', 'window and door': 'a window and an outside door are open',
               'conservatory window': 'a conservatory window is open', 'conservatory door': "the conservatory's outside door is open",
               'conservatory window and door': "a conservatory window and its outside door are open",
               mild: 'it is this mild outside', 'both out': 'everybody is out' };
  var HOLDS = { 'sliding door': true, away: true, mild: true, summer: true };
  /* No change made by hand holds against these: the next check puts it back. */
  function firm(m) { return !!m && (m.firm || m.from === 'shut' || /window|door/.test(m.why || '')); }
  /* "Off while a window is open." */
  function ruleWords(m, d) { return (m.aim > temp.min(d) ? 'Turned down to ' + temp.whole(m.aim) : 'Off') + ' while ' + RULE[m.why] + '.'; }
  /* For a sentence, round the figure: "held at 12 degrees while the sliding door is shut". */
  var AROUND = { plan: ['meant to be ', ''], hold: ['set by hand to ', ''], boost: ['boosted to ', ''], set: ['set to ', ''], cool: ['set to cool to ', ''],
                 shut: ['held at ', ' while the sliding door is shut'], away: ['held at ', ' while you are away'], morning: ['warmed to ', ' for the morning'],
                 drying: ['warmed to ', ' to dry the room'], guest: ['meant to be ', ' by the guest timetable'], cancelled: ['held at ', ' since the boost was cancelled'],
                 summer: ['held at ', ' for the summer'] };

  /* The room's own temperature, for a radiator's card: a figure, false when its
     sensor gives none just now, null when the room has no sensor. The Floor
     plan's rule, so that the two agree (floorplan-view.js). */
  function inRoom(def, byId, now) {
    var fp = root.FloorPlanView, got;
    if (!fp || !fp.airSources || !def) return null;
    byId = byId || {};
    got = fp.airSources(def, byId, { now: now || page.now || Date.now(), notRoomTemp: (root.INDIGO_CONFIG || {}).notRoomTemp || [] });
    if (got.rt && got.rt.from !== 'radiator' && got.rt.from !== 'thermostat') return got.rt.temp;
    // A presence sensor measures the air only where that is switched on.
    var there = function (key, ask) {
      return (def[key] || []).some(function (id) {
        var d = byId[id], s = (d && d.states) || {};
        return d && d.enabled !== false && 'temperature' in s && !airOff(s) && (!ask || 'tempAndHumiditySampling' in s);
      });
    };
    return there('sensors') || there('motion', true) ? false : null;
  }

  /* A radiator or a thermostat: what the room reads, what the valve reads and
     what it is meant to be at, each by name; minus and plus, which start from
     that last figure; and what comes next. */
  var FROM = { plan: 'Meant to be', hold: 'Set by hand', boost: 'Boosted to', set: 'Set to', cool: 'Cool to',
               shut: 'Held at', away: 'Held at', cancelled: 'Held at', summer: 'Held at', morning: 'Warmed to', drying: 'Warmed to', guest: 'Meant to be' };
  var FLOOR = 'Floor temperature, not counted in the room figures.', APART = 'Not counted in the room figures.';
  function underFloor(d) { return /\bfloor\b/i.test(d.name || ''); }
  var SAID_MS = 10000;       // "Confirmed at 17 degrees." and then what comes next
  function isValve(d) {
    var s = d.states || {};
    return s.trvStatus != null || s.trvBattery != null || s.valvePosition != null || s['valve-position'] != null || demand(d) != null || !!weekOf(d)
        || /radiator|\btrv\b|valve/i.test(d.name || '');
  }
  /* One set to cool goes by its cooling figure. Plus and minus send the heating
     one, so it has none. Set to do both, it is shown by its heating. */
  function cools(d) { return /(^|\.)(program)?cool$/i.test(String(d.hvacMode || '').trim()); }
  function cooling(d) {
    var s = d.states || {};
    return cools(d) && isOn(s.hvacCoolerIsOn !== undefined ? s.hvacCoolerIsOn : d.hvacCoolerIsOn);
  }
  function coolTo(d) {
    var n = parseFloat(d.setpointCool != null ? d.setpointCool : (d.states || {}).setpointCool);
    return isNaN(n) ? null : n;
  }
  // The arrow after a name is one piece with its last word, or it goes to a line of its own.
  function withArrow(name) {
    return esc(name).replace(/(\S*)$/, function (w) { return w.length > 14 ? w + icon('next') : '<span class="d-nowrap">' + w + icon('next') + '</span>'; });
  }
  function radiator(d, o) {
    if (!d) return '';
    o = o || {};
    var now = at(o), id = Number(d.id), name = nameOf(d, o), s = d.states || {};
    var q = quiet(d, now), gone = !q && gatewayOff(d), dead = !!q, off = q && q.why === 'disabled';
    var m = meant(d, now, o), wanted = shownPending(id), cur = dead ? null : currentTemp(d), old = !dead && stale(d, now), hot = !dead && heating(d, now);
    var runs = (root.INDIGO_CONFIG || {}).heatingControls === true && (weekOf(d) || holds[id]);
    var cold = cools(d), running = !dead && cooling(d), isOff = /off/i.test(d.hvacMode || '');
    if (cold) hot = false;
    // A floor that the controller switches on and off: what it is set to while it is off
    // warms nothing, whether or not a run of it is to come (floor).
    var floor = floorRun && floorRun.id === id ? floorRun : null, idle = !dead && isOff && (floor || floorId === id);

    var figs = [];
    // A room without a sensor of its own opens with the figure it has.
    if (o.inRoom != null) figs.push(figHtml(o.inRoom === false ? '' : temp.say(o.inRoom), 'In the room'));
    figs.push(linkHtml(o, id, figHtml(cur == null ? '' : temp.say(cur), o.notRoom && underFloor(d) ? 'At the floor' : isValve(d) ? 'At radiator' : 'At thermostat', old || gone), name));
    if (!idle) figs.push(figHtml(m && m.temp != null ? temp.whole(m.temp) : '', m ? FROM[m.from] : 'Set to'));
    else if (floor && !floor.waits && now < floor.fromMs) figs.push(figHtml(temp.whole(floor.temp), 'From ' + clockWords(floor.fromMs)));       // the line under it says tomorrow

    var room = typeof o.inRoom === 'number' ? o.inRoom : cur;
    var says = q ? (off ? 'Disabled in Indigo' : q.why === 'error' ? 'Reports an error' : 'Not answering') : gone ? 'Gateway offline'
             : hot ? 'Heating' + (o.demand !== false && demand(d) > 0 ? ', ' + Math.round(demand(d)) + '%' : '')
             : isOff ? 'Off'
             : cold ? (running ? 'Cooling' : 'Not cooling')
             : m && (m.why || heldOff(m)) && knowsDemand(d) && !old ? 'Not heating'
             : old || !knowsDemand(d) || room == null || !m ? '' : room >= (m.aim != null ? m.aim : m.temp) - 0.5 ? 'Warm enough' : 'Not heating';
    var head = !says ? '' : hot ? '<span class="d-s d-flame">' + icon('flame') + esc(says) + '</span>'
             : '<span class="d-s ' + ((q && !off) || gone ? 'd-bad' : 'd-dim') + '">' + says + '</span>';

    var low = temp.min(d), high = temp.max(d), shows = wanted != null ? wanted : m ? m.temp : null;
    // Where a change by hand would be put back at the next check, there is nothing to press.
    var step = dead || cold || shows == null || firm(m) || idle || (floor && now >= floor.fromMs) ? '' :
      '<div class="d-step"><span class="d-s d-dim">' + (runs ? forHowLong() : 'Change') + '</span><span class="d-ctl">' +
        stepHtml(id, -1, name, shows <= low) +
        '<output class="d-b' + (wanted != null ? ' d-waiting' : '') + '" id="sp-' + id + '" aria-live="off" data-from="' + (m ? m.temp : '') +
          '" data-min="' + low + '" data-max="' + high + '" data-name="' + esc(name) +
          '" data-gw="' + esc(String(s.gatewayStatus == null ? '' : s.gatewayStatus).toLowerCase()) + '">' + temp.whole(shows) + '</output>' +
        stepHtml(id, 1, name, shows >= high) + '</span></div>';

    var then = q ? (q.sinceMs && !off ? 'No answer since ' + sinceWords(q.sinceMs, now) + '.' : '')
             : floor && (isOff || now >= floor.fromMs) ? floorNext(floor, isOff, now) : idle ? '' : comesNext(m, now);
    var said = noticeOf(d), n = noteOf[id] || {}, foot = [], b = battery(d);
    if (n.kind === 'ok' && Date.now() - n.at > SAID_MS) said = '';
    if (!dead && old) foot.push(['d-bad', tempSeen(d) > 0 ? 'Last measured ' + atWords(tempSeen(d), now) + '.' : 'The valve has gone silent.']);
    // Why it does not heat, or does, where the figures alone would puzzle: below
    // what it goes for and turned down; below its timetable, and that is the weather.
    if (!dead && m && m.stuck) foot.push(['d-bad', 'It has not taken the last setting it was sent.']);
    else if (!dead && m && m.why) foot.push(['d-dim', ruleWords(m, d)]);
    else if (!dead && m && /^(plan|guest)$/.test(m.from) && room != null && m.sent != null) {
      var aims = 'Aiming for ' + temp.whole(m.aim) + ' ' + weatherWords(m);
      // The heating goes by the figure at the radiator, and never sees the room's own sensor.
      var near = cur != null && cur >= m.aim - 1 && !old && !gone, apartFrom = near && !hot && typeof o.inRoom === 'number' && room < m.aim - 0.5 && cur - room > 0.5;
      if (m.late && m.sent < m.aim - 0.5) { if (!near) foot.push(['d-dim', 'It is raised at the next check.']); }
      else if (m.unread && m.sent < m.aim - 0.5) { /* it was turned down a moment ago, and why comes with the next answer */ }
      else if (apartFrom) foot.push(['d-dim', m.aim < m.temp && cur < m.temp - 0.5 ? aims + ', by the figure at the ' + (isValve(d) ? 'radiator' : 'thermostat') + '.'
        : 'The heating goes by the ' + (isValve(d) ? 'radiator' : 'thermostat') + ', which is at ' + temp.say(cur) + ', so it has stopped for now.']);
      else if (room < m.aim - 0.5 && m.sent < m.aim - 0.5) {
        // Within a degree of its aim the controller lets it rest; further off it comes on again at the next check.
        foot.push(['d-dim', near ? (m.aim < m.temp ? aims + ', and nearly there.' : 'Nearly warm enough, so it has ' + (hot ? 'been turned down.' : 'stopped for now.'))
          : m.warm && !old && !gone ? 'It is raised at the next check.' : 'Turned down to ' + temp.whole(m.sent) + ' for now.']);
      } else if (m.aim < m.temp ? room < m.temp - 0.5 : m.aim > m.temp && hot && room >= m.temp - 0.5) foot.push(['d-dim', aims + '.']);
    }
    if (b != null && b <= LOW_BATTERY && !off) foot.push(['d-bad', 'Valve battery at ' + b + '%. Change it soon.']);
    var apart = !o.notRoom ? '' : underFloor(d) ? FLOOR : APART;
    if (apart) { if (then) foot.push(['d-dim', apart]); else then = apart; }

    return '<div class="d-rad' + (hot ? ' d-heat' : '') + '" data-dsh-act-key="' + esc(keyFor(d, o)) + '"' + markHtml(id) + '>' +
      '<div class="d-h"><span class="d-name">' + (o.history ? '<a class="d-b" href="heating.html?zone=' + id + '">' + withArrow(name) + '</a>' : '<span class="d-b">' + esc(name) + '</span>') +
        (o.info ? infoHtml(id, name) : '') + '</span>' + head + '</div>' +
      '<div class="d-figs' + (figs.length === 2 ? ' d-two' : '') + '">' + figs.join('') + '</div>' + step +
      '<p class="d-s ' + (said && n.kind === 'bad' ? 'd-bad' : 'd-dim') + ' d-then" id="zone-note-' + id + '" data-then="' + esc(then) + '">' + esc(said || then) + '</p>' +
      foot.map(function (f) { return '<p class="d-s ' + f[0] + ' d-foot">' + esc(f[1]) + '</p>'; }).join('') +
      '<span class="d-s d-note"></span></div>';
  }
  /* One that a rule holds at its own figure is never "warm enough". */
  function heldOff(m) { return /^(shut|away|cancelled|summer)$/.test(m.from); }
  /* One figure over its name. faint: it was read, but not lately. */
  function figHtml(v, label, faint) {
    return '<span><span class="' + (v ? 'd-big' : 'd-none') + (!v || faint ? ' d-dim' : '') + '">' + esc(v || 'No reading') +
      '</span><span class="d-c d-dim">' + esc(label) + '</span></span>';
  }
  function linkHtml(o, id, html, name) {
    return o.history ? '<a class="d-figlink" href="heating.html?zone=' + id + '">' + html + '<span class="sr-only">, ' + esc(name) + '</span></a>' : html;
  }
  function stepHtml(id, dir, name, end) {
    return '<button type="button" class="d-btn"' + (end ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(name) + (dir < 0 ? ', one degree cooler' : ', one degree warmer') +
      '" onclick="DashTile.zone.bump(' + id + ',' + dir + ')">' + (dir < 0 ? MINUS : PLUS) + '</button>';
  }
  /* Why the heating goes for more or less than the timetable has. */
  function weatherWords(m) {
    return Math.abs(m.aim - m.temp - weatherBy) > 0.26 ? 'for now' : m.aim < m.temp ? 'while it is mild outside' : 'while snow is forecast';
  }
  /* What the weather does to every timetable just now: -2 on a mild day, 1 when
     snow is forecast, 0 when no radiator of these is under it, and "off" where
     it is so mild that the controller has turned the radiators off. */
  function byWeather(list, now) {
    var all = list.map(function (d) { return notLiveReason(d) ? null : meant(d, now); }).filter(function (m) { return m && /^(plan|guest)$/.test(m.from); });
    if (all.some(function (m) { return m.why === 'mild'; })) return 'off';
    return all.some(function (m) { return m.why === 'both out' || (!m.why && m.aim !== m.temp); }) ? weatherBy : 0;
  }
  /* The degrees that a house with nobody in takes off every timetable: -4, or 0. */
  function whileOut(list) { return list.some(function (d) { return (reasons[d.id] || {}).rule === 'both out'; }) ? bothOutBy : 0; }
  /* Beside a list of the changes to come before `untilMs`, whose figures are the
     timetable's: what the weather, or a house with nobody in, takes off them. Nobody
     knows at noon how mild it will be at seven. The warm morning is the one that is as
     warm as it says, whatever the weather. On a day so mild that the rest is off,
     it is the one line there is. */
  function weatherNote(list, now, untilMs) {
    var by = byWeather(list, now), due = morning && !morning.waits && morning.fromMs > now && morning.fromMs <= untilMs;
    var warm = due ? list.filter(function (d) { return Number(d.id) === morning.id && !notLiveReason(d); })[0] : null;
    var out = whileOut(list) ? temp.whole(-bothOutBy) + ' lower while everybody is out' : '';
    if (by === 'off') return 'The rest of the heating is off while it is this mild outside.';
    var weather = by ? temp.whole(Math.abs(by)) + (by < 0 ? ' lower' + (out ? ' again' : '') + ' while it is mild outside' : ' higher while snow is forecast') : '';
    return out || weather ? "The figures are the timetable's. The heating aims " + [out, weather].filter(Boolean).join(', and ')
           + (weather && !out && warm ? ', except for ' + zoneNamed(warm) + ' at ' + clockWords(morning.fromMs) : '') + '.' : '';
  }
  /* A floor's own hours: "Comes on at 6am tomorrow, until 10am or until the window opens." */
  function floorNext(f, isOff, now) {
    var ends = clockWords(f.untilMs) + ' or until the window opens.';
    if (!isOff) return 'Until ' + ends;
    if (now < f.fromMs) return 'Comes on at ' + untilWords(f.fromMs, now) + ', until ' + ends;
    // Off in its own hours: its window is open, or says nothing, and then it stays off too.
    if (f.window === 'unknown') return 'Off until its window sensor answers.';
    return f.waits || f.window === 'open' ? 'Comes on once the window is shut, until ' + clockWords(f.untilMs) + '.' : 'Comes on at the next check, until ' + ends;
  }
  /* "Then 19 degrees at 3am tomorrow.", "Held until 2:05pm, then 16." */
  function comesNext(m, now) {
    if (!m) return '';
    var to = m.next && m.next.temp != null ? ', then ' + temp.whole(m.next.temp) : '';
    if (m.from === 'shut') return 'While the sliding door is shut. A change by hand would not hold.';
    if (m.from === 'away') return 'While you are away.';
    if (m.from === 'drying') return 'To dry the room.';
    if (m.from === 'guest') return 'By the guest timetable.';
    if (m.from === 'summer') return 'Off for the summer' + (!m.untilMs ? '' : ' until ' + (m.soon ? untilWords(m.untilMs, now) + to : dayWords(m.untilMs, now))) + '.';
    if (m.from === 'morning') return 'For the morning' + (m.untilMs ? ', until ' + untilWords(m.untilMs, now) + to : '') + '. An open window ends it sooner.';
    if (m.from === 'cancelled') return 'Since the boost was cancelled' + (m.untilMs ? ', until ' + untilWords(m.untilMs, now) + to : '') + '.';
    if (m.from === 'boost' && !m.untilMs) return 'Until the boost is switched off.';
    // A room with one figure all year has nothing else to come, in December too.
    if (m.next && m.next.off) return dayGap(m.next.atMs, now) < 7 ? 'Then off for the summer, from ' + untilWords(m.next.atMs, now) + '.' : 'No change planned.';
    if (m.from === 'plan' || (m.from === 'set' && m.why)) {
      return m.next ? 'Then ' + temp.whole(m.next.temp) + ' ' + (dayGap(m.next.atMs, now) < 7 ? 'at ' : 'on ') + untilWords(m.next.atMs, now) + '.' : m.why || m.kept ? '' : 'No change planned.';
    }
    if (m.from === 'boost') return 'Until ' + untilWords(m.untilMs, now) + to + '.';
    if (m.from === 'hold') return m.untilMs === undefined ? 'Held for now.' : m.untilMs === null ? 'Held until it is changed.' : 'Held until ' + untilWords(m.untilMs, now) + to + '.';
    if (m.held) return 'Not boosted because ' + m.held.replace(/\.$/, '') + '.';
    if (m.asked != null) return 'Boost to ' + temp.whole(m.asked) + ' asked for, not confirmed yet.';
    if (m.untilMs) return 'Held until ' + untilWords(m.untilMs, now) + to + '.';
    return m.forced ? 'Held until it is changed.' : '';
  }

  /* ---- words for a time -------------------------------------------------- */
  /* All by the house's own clock. dayGap: how many days `ms` lies after now. */
  var DAY_MS = 86400000;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dayOf(ms) { return Date.parse(root.DashUI.serverNow(ms).ymd + 'T00:00:00Z'); }
  function dayGap(ms, now) { return Math.round((dayOf(ms) - dayOf(now)) / DAY_MS); }
  function dateWords(ms, now) {
    var d = new Date(dayOf(ms));
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + (d.getUTCFullYear() === new Date(dayOf(now)).getUTCFullYear() ? '' : ' ' + d.getUTCFullYear());
  }
  /* After "since": "4:56pm", "4:56pm yesterday", "Monday at 4:56pm",
     "12 December". Home says it the same way (HomeView.sinceWords). */
  function sinceWords(ms, now) {
    var gap = dayGap(ms, now), clock = clockWords(ms);
    return gap >= 0 ? clock : gap === -1 ? clock + ' yesterday' : gap > -7 ? DAYS[new Date(dayOf(ms)).getUTCDay()] + ' at ' + clock : dateWords(ms, now);
  }
  /* The same with a word of its own: "at 4:56pm yesterday", "on 12 December". */
  function atWords(ms, now) { return (dayGap(ms, now) >= -1 ? 'at ' : 'on ') + sinceWords(ms, now); }
  /* A time to come: "3am tomorrow", or with its "at": "at 7am on Saturday".
     Midnight belongs to the evening before it, as people say it: the one that
     ends today is "midnight", and the one that ends Friday "midnight on Friday". */
  function untilWords(ms, now) {
    var night = root.DashUI.serverNow(ms).min === 0 && dayGap(ms, now) > 0, day = night ? ms - 60000 : ms;
    var gap = dayGap(day, now), clock = clockWords(ms);
    return gap <= 0 ? clock : gap === 1 ? clock + ' tomorrow' : gap < 7 ? clock + ' on ' + DAYS[new Date(dayOf(day)).getUTCDay()] : dateWords(ms, now);
  }
  /* A day to come, by the midnight that begins it: "tomorrow", "Friday", "9 October". */
  function dayWords(ms, now) {
    var gap = dayGap(ms, now);
    return gap === 1 ? 'tomorrow' : gap > 1 && gap < 7 ? DAYS[new Date(dayOf(ms)).getUTCDay()] : dateWords(ms, now);
  }
  function agoWords(ms) {
    if (!(ms >= 60000)) return 'just now';
    if (ms < 120000) return 'a minute ago';
    var hours = Math.floor(ms / 3600000);
    if (hours >= 48) return Math.floor(hours / 24) + ' days ago';
    return root.DashUI.ago(ms, { words: true }) + ' ago';
  }
  function cap(t) { t = String(t == null ? '' : t); return t.charAt(0).toUpperCase() + t.slice(1); }

  /* ---- a row for each kind of thing (3.0) -------------------------------- */
  /* One way of drawing a light, a lamp, a radiator, a door, a window, a
     sensor, a lock, a thing that must stay on and one that cannot be read,
     for every page. Each gives the HTML of one <li> for the page's own
     <ul class="d-card d-list">, a radiator one <div>. The words, the red of a
     press, what went wrong and who has no switch are settled here, once.
     Everything from outside is made safe here (esc).

     A page says once a drawing how old its list is: now, when it was read.
     No door, window or lock is called shut, open or locked from a list kept
     from before: dashboard.js marks each of them (d.checking), and a page may
     say it of the whole list (checking). */
  var page = { now: 0, checking: false };
  function reading(o) { page = { now: Number(o && o.now) || 0, checking: !!(o && o.checking) }; }
  function at(o) { return Number(o && o.now) || page.now || Date.now(); }
  function unsure(o, d) { return o && o.checking !== undefined ? !!o.checking : page.checking || !!(d && d.checking); }
  function nameOf(d, o) { return o && o.name != null ? o.name : (d && d.name) || ''; }

  /* The icon for a thing, by its name, as Home's tiles choose theirs, then by
     what it is. A list may say (o.icon): a relay called Ceiling is a light. */
  var ICONS = [[/garage/, 'garage'], [/blanket|mattress/, 'bed'], [/fire|heat|radiator/, 'flame'], [/\bfan\b/, 'fan'],
    [/purif|\bair\b/, 'purifier'], [/lamp|light|led|lantern/, 'bulb'], [/door/, 'door'], [/window/, 'window'],
    [/plug|socket|kettle|charger/, 'plug'], [/tv|television|film/, 'film'], [/camera/, 'camera'], [/alarm/, 'shield']];
  function iconFor(d, o) {
    if (o && o.icon) return o.icon;
    var n = String(nameOf(d, o)).toLowerCase() || '';
    for (var i = 0; i < ICONS.length; i++) if (ICONS[i][0].test(n)) return ICONS[i][1];
    return dims(d) ? 'bulb' : 'plug';
  }

  /* One row's HTML from what is to stand in it. words is the line a press
     speaks in; note is where what went wrong is said (dashboards-action.js).
     d: the device it stands for, by which DashUI.arrive() finds the row. */
  function markHtml(d) { return d ? ' data-d="' + esc(d) + '"' : ''; }
  function rowHtml(r) {
    var cls = 'd-row' + (r.on ? ' d-on' : '') + (r.fault ? ' d-fault' : r.later ? ' d-later' : '');
    var tag = r.tag || 'li', name = esc(r.name);
    return '<' + tag + ' class="' + cls + '"' + (r.key && !r.tag ? ' data-dsh-act-key="' + esc(r.key) + '"' : '') + (r.tag ? '' : markHtml(r.d)) + '>' +
      (r.icon === null ? '' : '<span class="d-ico">' + icon(r.icon) + '</span>') +
      '<span class="d-txt">' + (r.href ? '<a class="d-b d-name" href="' + esc(r.href) + '">' + name + '</a>' : '<span class="d-b">' + name + '</span>') +
        (r.words || r.low || r.icon === null ? '<span class="d-s d-state' + (r.waiting ? ' d-wait-word' : r.bad ? ' d-bad' : r.lively ? '' : ' d-dim') + '">' + esc(r.words) +
          (r.low ? (r.words ? '. ' : '') + '<span class="d-bad">' + esc(r.low) + '</span>' : '') + '</span>' : '') +
        (r.also ? '<span class="d-s d-dim">' + esc(r.also) + '</span>' : '') +
        '<span class="d-s d-note' + (r.note ? ' d-bad">' + esc(r.note) : '">') + '</span></span>' +
      endHtml(r.end) + (r.info ? infoHtml(r.info, r.name) : '') + (r.tail || '') + '</' + tag + '>';
  }
  /* At the right of a row: one thing small, or a figure over a small one. */
  function endHtml(end) {
    var two = Array.isArray(end) ? end : [null, end];
    if (two[0] == null && (two[1] == null || two[1] === '')) return '';
    return '<span class="d-end">' + (two[0] == null ? '' : '<span>' + esc(two[0]) + '</span>') +
      (two[1] == null ? '' : '<span class="d-s d-dim">' + esc(two[1]) + '</span>') + '</span>';
  }
  function infoHtml(id, name) {
    return '<button type="button" class="d-i" aria-label="Details for ' + esc(name) + '" data-details-id="' + Number(id) +
      '" onclick="openDeviceDetails(' + Number(id) + ')">' + icon('info') + '</button>';
  }
  function switchHtml(d, name, on, waiting) {
    return '<button type="button" class="d-sw' + (waiting ? ' d-waiting' : '') + '" role="switch" aria-checked="' + (on === true) +
      '" aria-label="' + esc(name) + '" data-id="' + Number(d.id) + '" onclick="DashTile.flip(this)"><i></i></button>';
  }
  /* A row of a page's own making, an appliance say, with the same parts:
     { name, words, also, end, icon, info: id, fault, later, on, key }. d: the
     device it stands for, where that has no button for its details. */
  function line(o) {
    return rowHtml({ name: o.name, words: o.words, also: o.also, end: o.end, icon: o.icon || 'plug', info: o.info,
                     fault: o.fault, later: o.later, on: o.on, lively: o.on, key: o.key, d: o.d || o.info });
  }

  /* Why a thing cannot be read, in words, or null when it can. fault is false
     for one switched off in Indigo, and for one that is not answering while its
     own plugin counts that as no fault: some plugs are off with their machine
     (Home's cards go by the same rule). later: a fault that can wait, because
     the thing is only out of reach. It is amber, as it is on Home's list. */
  function quiet(d, now) {
    now = now || page.now || Date.now();
    var why = unknownReason(d, now);
    if (!why) return null;
    var since = NaN, words;
    if (why === 'not answering' && d && d.lastChanged) since = root.DashUI.serverTime(d.lastChanged, now);
    if (why === 'not heard from') since = root.DashUI.serverTime((d.states || {}).lastSeen, now);
    var when = isFinite(since) && since <= now + 60000 ? ' since ' + sinceWords(since, now) : '';
    words = why === 'disabled' ? 'Disabled in Indigo'
          : why === 'error' ? 'The device reports an error'
          : why === 'no reading' ? 'Not in Indigo'
          : why === 'not heard from' ? 'Not heard from' + when
          : when ? 'No answer' + when : 'Not answering';
    var away = why === 'not answering', said = !!String((d || {}).errorState || '').trim();
    return { why: why, words: words, sinceMs: isFinite(since) ? since : null,
             fault: why !== 'disabled' && !(away && !said), later: away && said };
  }
  /* A plug or a switch that does not answer, which its own plugin counts as no
     fault, is off with its machine, and that is how it is meant to be. q is
     what quiet() gave, must whether nobody may miss it: a lock, or a thing that
     must stay on. That it is a plug is for the caller to know: a lamp that does
     not answer is just that. name: a freezer's plug is never off with its
     machine, whether or not somebody has said that it must stay on. */
  function withMachine(q, must, name) { return !!q && !q.fault && q.why === 'not answering' && !must && !keepsCold(name); }
  function machineWords(q, now) { return 'Off' + (q.sinceMs ? ' since ' + sinceWords(q.sinceMs, now) : '') + '. Normal when the machine is off.'; }
  /* A washing machine, a fridge: the plug it is on (monitorId), Appliance
     Monitor's own device for it (cycleId), or both. A fridge's device is in
     error for the whole of a meter fault, and "Cannot read the meter" is then
     the news, not a reason to hide it. One that keeps food cold is never off
     because its machine is: it is wrong for as long as nobody can tell. */
  var TROUBLE = ['meterFault', 'plugOff', 'runningLong', 'notRunning', 'workingHarder'];
  function keepsCold(name) { return /\b(freezer|fridge)\b/i.test(name || ''); }
  // Of the things beside the TV, one that is there to be heard.
  function makesSound(name) { return /sonos|sound|speaker|woofer|\bamp\b|amplifier|hi-?fi|stereo|radio|music|receiver/i.test(name || ''); }
  /* What is in a room's TV list is picked by hand, so it may be a box or a
     projector: those go by their names, and only what is called a TV is one.
     Its name ends in the word, but for a plug's own words after it: "Samsung
     TV Plug" is, "TV Room Heater" and "TV Recorder" are not, and the button
     for the TV would have switched both of them off. After it a model or a size
     may stand too ("LG TV C2"), or, where the kind comes first, the room. */
  var PLUG_TAIL = new RegExp('\\s(\\d{1,3}(\\.\\d{1,3}){3}|gen ?\\d+|shelly( [a-z0-9]+)*' +
    '|((smart|wall|mains|energy|power) )*(plug|socket|outlet|switch|relay|meter|monitor)( \\d+| [a-z])?( \\([^)]*\\))?' +
    '|\\((smart )?(plug|socket|outlet|switch|relay)\\)|mains|power|[a-z]?\\d+[a-z]?(["\u201d\u2033]| ?in(ch)?)?)$', 'i');
  var TV_FIRST = /^(tv|television|telly)( -)? (\w+ rooms?|\w*bedroom|lounge|kitchen|den|study|office|hall|snug|conservatory)( \d+)?$/i;
  function isTv(name) {
    var n = String(name || '').trim(), was;
    do { was = n; n = n.replace(PLUG_TAIL, '').trim(); } while (n !== was);
    return !makesSound(name) && (TV_FIRST.test(n) || (/\b(tv|television|telly)s?$/i.test(n) && !/\b(apple|fire) ?tv$/i.test(n)));
  }
  /* A plug that is on does not mean that the TV is: on standby one still draws
     some watts. Measured on one over the 30 days to 4 September 2026, 15,106
     readings: 10 to 17 W on standby, 40 W and more when on. */
  var TV_ON_W = 20;
  function standby(d) { return isTv(d.name) && watts(d) != null && !runs(d, TV_ON_W) && state(d.onState) === true; }
  /* Which of the things in a room's TV list are at work, and not only switched
     on. A speaker draws much the same whether it plays or not, so while every
     TV that is measured is off or on standby, one that draws little is not
     said to be on. */
  function playing(list, now) {
    var heard = list.filter(function (d) { return !quiet(d, now); }), tvs = heard.filter(function (d) { return isTv(d.name) && watts(d) != null; });
    var rest = tvs.length > 0 && tvs.every(function (d) { return standby(d) || state(d.onState) === false; });
    return heard.filter(function (d) {
      return state(d.onState) === true && !standby(d) && !(rest && makesSound(d.name) && watts(d) != null && watts(d) < TV_ON_W);
    });
  }
  function appliance(spec, byId, now) {
    var plug = byId[Number(spec.monitorId)] || null, its = byId[Number(spec.cycleId)] || null, name = spec.label || 'Appliance';
    var health = String(((its || {}).states || {}).health || ''), meter = !!its && its.enabled !== false && health === 'meterFault';
    var plugQuiet = plug ? quiet(plug, now) : null, q = meter ? null : plugQuiet || (its || !plug ? quiet(its, now) : null);
    var must = keepsCold(name) || (!!plug && mustStayOn(plug)) || (!!its && mustStayOn(its));
    var checking = !q && !!((its && its.checking) || (plug && plug.checking));
    if (q || checking) health = '';
    var trouble = TROUBLE.indexOf(health) >= 0, stopped = !q && !checking && !!plug && mustStayOn(plug) && state(plug.onState) === false;
    return { d: its || plug, plug: plug, its: its, name: name, quiet: q, plugQuiet: plugQuiet, meter: meter, checking: checking,
             health: health, trouble: trouble, stopped: stopped, byDesign: withMachine(q, must),
             running: !q && !checking && String(((its || {}).states || {}).cycleState || '').toLowerCase() === 'running',
             fault: q ? (must ? q.why !== 'disabled' : q.fault) : trouble || stopped, later: !!q && !!q.later && !must };
  }
  /* o.byDesign: a plug whose machine is off at the wall and is meant to be.
     o.grave: a lock, a thing that must stay on, or a window or door that
     counts: red also when it is only out of reach, whether or not its plugin
     calls that an error. Nobody can tell how it stands. */
  function quietRow(d, o, q) {
    var fault = q.fault && !(o.byDesign && q.why === 'not answering'), later = fault && q.later && !o.grave;
    var words = !o.byDesign || q.why !== 'not answering' ? q.words
      : machineWords(q, at(o));
    return rowHtml({ name: nameOf(d, o), words: words, also: o.also, icon: fault ? 'warn' : iconFor(d, o),
                     fault: fault && !later, later: later, info: o.info && d ? d.id : 0, href: o.href, tag: o.tag, key: keyFor(d, o), d: d && d.id });
  }
  function keyFor(d, o) { return (o && o.key) || (d ? 'device:' + d.id : ''); }

  /* What it uses, in watts, or null. A plug says it in one of four ways, and a
     meter in its one reading ("34 W"). A relay without a meter has the states
     of one all the same, made as 0 and never written to: neither a voltage nor
     any energy counted, and its 0 watts then say nothing. */
  function noMeter(s) {
    var has = ['voltage', 'accumEnergyTotal'].filter(function (k) { return k in s; });
    return has.length > 0 && !has.some(function (k) { return parseFloat(s[k]) > 0; });
  }
  var WATTS = ['powerWatts', 'power', 'curEnergyLevel', 'activePower'];
  function watts(d) {
    var s = (d && d.states) || {};
    for (var i = 0; i < WATTS.length; i++) { var n = parseFloat(s[WATTS[i]]); if (isFinite(n)) return n === 0 && noMeter(s) ? null : n; }
    n = parseFloat(d && d.sensorValue != null ? d.sensorValue : s.sensorValue);
    return isFinite(n) && /\dW$/.test(String(s['sensorValue.ui'] || '').replace(/\s+/g, '')) ? n : null;
  }
  /* The watts from which a thing counts as running, where Settings has them
     (config.js runsAbove, 3.113.0), else 0. A boiler at rest draws six. */
  function runsAbove(d) { var set = (root.INDIGO_CONFIG || {}).runsAbove; return (d && set && Number(set[d.id])) || 0; }
  /* Is it at work, by what it draws? By its own figure, else by `usual`, the
     asking page's. Words only: nothing in the house acts on it. */
  function runs(d, usual) { var w = watts(d); return w != null && Math.abs(w) >= (runsAbove(d) || usual); }
  function wattWords(w) {
    if (w <= -1) return '\u2212' + wattWords(-w);              // a plug that feeds power in: a panel on a balcony
    var n = Math.round(w);
    return w <= 0 ? 'nothing' : w < 1 ? 'almost nothing' : n >= 1000 ? (w / 1000).toFixed(2) + ' kW' : n + ' W';
  }

  /* A thing's name inside a sentence: "the left window", "Alex's lamp", "the
     Samsung TV". These words take a small letter there. Any other is a person,
     a make or a word this list has not got, and is left as the house wrote it. */
  var PLAIN = Object.create(null);
  ('a an and by for in of off on the to with room rooms kitchen hall hallway landing lounge living dining sitting family bathroom bedroom en suite ' +
   'ensuite toilet cloakroom shower study office library conservatory sunroom utility laundry garage loft attic cellar basement porch garden patio ' +
   'terrace deck drive driveway shed greenhouse workshop stairs upstairs downstairs corridor nursery playroom pantry larder cupboard cupboards ' +
   'undercupboard wardrobe front back side rear left right middle centre top bottom upper lower inner outer corner inside outside indoor outdoor under ' +
   'over behind beside above below near island worktop counter alcove step steps doorway doorways main small big large little old new spare guest master colour coloured white warm light lights lamp lamps ' +
   'lantern lanterns bulb bulbs spot spots spotlight spotlights strip strips chandelier uplighter downlight downlights ceiling wall floor table desk ' +
   'standard bedside headboard reading night picture display cabinet shelf mirror fairy tree string flood floodlight security path kettle toaster oven ' +
   'hob cooker microwave fridge freezer dishwasher washing machine washer tumble dryer drier iron vacuum dehumidifier humidifier heater fire stove fan ' +
   'purifier air conditioner boiler pump heating cooling radiator thermostat towel rail blanket electric water cooler coffee maker grinder blender slow ' +
   'fryer extractor hood printer computer laptop monitor screen speaker speakers soundbar woofer subwoofer amplifier radio television router switch hub ' +
   'bridge repeater network server storage charger battery car bike plug plugs socket sockets adapter power supply smart test virtual opener door doors ' +
   'sliding gate window windows skylight blind blinds curtain curtains shutter shutters coat bell doorbell lock locks clock alarm camera sensor contact ' +
   'motion movement presence person vehicle leak temperature humidity valve fish tank pond aquarium fountain bed chair sofa sink basin bath bar games media')
    .split(' ').forEach(function (w) { PLAIN[w] = true; });
  function said(name) {
    var s = String(name || '').trim().replace(/[A-Za-z][A-Za-z'\u2019]*/g, function (w) { return PLAIN[w.toLowerCase()] ? w.toLowerCase() : w; });
    return /^the\s/i.test(s) || /^\S+['\u2019]s\b/i.test(s) ? s : 'the ' + s;
  }
  /* "The hall lights are", also the second set of them, and "the Sonos is". */
  var ONE_IN_S = /(ss|us|is|\b(sonos|gas|canvas|christmas|atlas|lens|series|news))$/i;
  function isAre(name) { var n = String(name || '').trim().replace(/\s+\d+$/, ''); return /s$/i.test(n) && !ONE_IN_S.test(n) ? 'are' : 'is'; }
  /* A place outside, by its name: many a light there burns all night on
     purpose. Of the words that say where, the last one tells: a "Garden Room"
     is a room, and a "Bedroom Balcony" is outside. A kitchen is no such word,
     for some are in the garden, and "house" may only say which side of it. */
  var PLACE = /\b(?:(?:garden|yard|pool|summer) ?house\b(?! side)|(drive(?:way)?|gardens?|patio|(?:back|court|farm)?yards?|porch|terrace|balcony|deck(?:ing)?|lawn)|\w*rooms?|suite|lounge|office|studio|flat|annexe?|cabin)\b/gi;
  function outdoor(name) {
    var n = String(name || ''), last = false;
    if (/\b(outside|outdoors?|exterior)\b/i.test(n)) return true;
    n.replace(PLACE, function (word, open) { last = !!open; return word; });
    return last;
  }
  /* Dimming is a fact of its own: a colour lamp dims too (v2.95.1). */
  function dims(d) {
    var c = root.Capabilities && root.Capabilities.loaded ? root.Capabilities.controlFor(d) : null;
    return c ? c.control === 'dimmer' || c.control === 'color' : /Dimmer/.test((d && d.class) || '');
  }
  function hasColours(d) {
    return d.supportsRGB === true || d.supportsWhiteTemperature === true || d.supportsColor === true;
  }
  /* Whether a fire's heater runs, or only its flames: null where nobody can
     say. heavyLoad is False whatever is drawn until somebody has told Broadlink
     RF where the heater begins, and that is blank at first, so what it measures
     is asked as well: flames alone take some tens of watts, and 500 is the
     figure the plugin gives as its example. */
  var HEATER_W = 500;
  function fireHeats(d) {
    var s = (d && d.states) || {}, heavy = s.heavyLoad == null || s.heavyLoad === '' ? null : state(s.heavyLoad);
    return heavy === true || parseFloat(s.measuredWatts) >= HEATER_W ? true : heavy;
  }
  var A_FIRE = /\b(fire|fireplace|stove)s?\b/i;
  /* The fire's own line (v3.21.0). Broadlink RF 1.4.0 reads the fire's plug and
     says whether it is on, whether the heater runs and how the last press went
     (feedbackStatus). Null for every other relay, and for an older plugin. The
     same plugin has lamps, and those have no flames. */
  function fireWords(d) {
    var s = d.states || {}, measured = String(s.measuredState == null ? '' : s.measuredState).toLowerCase();
    if (!measured) return null;
    var how = String(s.feedbackStatus || ''), w = parseFloat(s.measuredWatts);
    var using = isFinite(w) ? ', using ' + Math.round(w).toLocaleString('en-GB') + ' W' : '';
    if (how.indexOf('Waiting for on') === 0) return { words: 'Turning on', waiting: true };
    if (how.indexOf('Waiting for off') === 0) return { words: 'Turning off', waiting: true };
    if (how.indexOf('Did not turn') === 0) return { words: 'Did not respond, still ' + (measured === 'on' ? 'on' : 'off'), bad: true };
    var heats = A_FIRE.test(d.name || '') ? fireHeats(d) : null;
    if (measured === 'on') return { words: (heats === null ? 'On' : heats ? 'Heater on' : 'Flame only') + using };
    if (measured === 'off') return { words: 'Off' };
    return { words: (isOn(d.onState) ? 'On' : 'Off') + ', not confirmed' };
  }

  /* "Kettle Plug" is said "Kettle", where that is no other thing's name. */
  var PLUG_END = /\s+(smart\s+)?(plug|socket)(\s*\([^)]*\))?\s*$/i;
  function plugless(name) { return String(name || '').replace(PLUG_END, '').trim(); }

  /* Has it a switch at all? A meter and a sensor have an on and an off, or a
     figure, and nothing to press; nor has a plugin's own status device. */
  function switches(d) {
    var c = root.Capabilities && root.Capabilities.loaded ? root.Capabilities.controlFor(d).control : '';
    return c ? c === 'switch' || c === 'dimmer' || c === 'color'
             : d.class ? /Relay|Dimmer|SpeedControl/.test(d.class) : typeof d.onState === 'boolean';
  }
  function onOff(d, o) {
    var k = keptFor(d), on = k ? k.on : state(d.onState), pct = dims(d) ? (k && k.level != null ? k.level : levelOf(d)) : NaN;
    var w = watts(d), fire = fireWords(d) || {};
    // o.noWatts: the fire's figure is its plug's, and that has a row of its own beside it.
    // On, and below the figure that Settings has for it: "On, not running, 6 W".
    var rests = on && runsAbove(d) > 0 && w != null && !runs(d) && !standby(d);
    var words = o.say != null ? o.say : fire.words ? (o.noWatts ? fire.words.replace(/, using .*$/, '') : fire.words)
      : on === null ? (w == null || switches(d) ? 'No reading' : 'Using ' + wattWords(w)) : !on ? 'Off'
      : (pct > 0 ? 'On at ' + pct + '%' : standby(d) ? 'On standby' : rests ? 'On, not running' : 'On') + (w == null ? '' : rests ? (w > 0 ? ', ' + wattWords(w) : '') : ', using ' + wattWords(w));
    // o.since: { on, at: '9:23pm' }, where the page knows since when it stands so. Not once a press has changed that.
    var since = o.since && o.say == null && !fire.waiting && !fire.bad && o.since.on === on ? ' since ' + o.since.at : '';
    if (!on) words += since;
    return { d: d.id, on: on === true, name: nameOf(d, o), words: words, waiting: o.say == null && fire.waiting, bad: o.say == null && fire.bad,
             also: o.also || (since && on ? 'On' + since + '.' : ''), end: o.end, icon: iconFor(d, o), info: o.info ? d.id : 0, href: o.href, key: keyFor(d, o), tag: o.tag,
             tail: lockedOn(d) ? endHtml('Stays on') : switches(d) ? switchHtml(d, nameOf(d, o), on, o.say == null && fire.waiting) : '' };
  }
  /* A light, a plug, a fan, a TV. One with no switch to offer is drawn as what
     it is: a lock (F-141), a thing that must stay on (F-142), one that cannot
     be read, one that nobody has looked at yet. */
  function plainRow(d, o) {
    if (isLock(d)) return lock(d, o);
    if (mustStayOn(d)) return always(d, o);
    var q = quiet(d, at(o));
    return q ? quietRow(d, o, q) : d.checking ? checkingRow(d, o, iconFor(d, o)) : '';
  }
  function checkingRow(d, o, pic) {
    return rowHtml({ name: nameOf(d, o), words: 'Checking', also: o.also, icon: pic, info: o.info ? d.id : 0, key: keyFor(d, o), tag: o.tag, d: d.id });
  }
  function row(d, o) {
    if (!d) return '';
    o = o || {};
    return plainRow(d, o) || rowHtml(onOff(d, o));
  }

  /* A lamp that dims: its row, then its slider, then its colours. */
  function lamp(d, o) {
    if (!d) return '';
    o = o || {};
    if (!dims(d) || lockedOn(d)) return row(d, o);
    var plain = plainRow(d, o);
    if (plain) return plain;
    var m = onOff(d, o), id = Number(d.id), wanted = levels[id], k = keptFor(d);
    var pct = wanted ? wanted.v : k && k.level != null ? k.level : m.on ? levelOf(d) : 0;
    var blind = !wanted && !k && state(d.onState) === null;
    if (isNaN(pct)) pct = m.on ? 100 : 0;
    m.tag = 'div';
    if (wanted && o.say == null) { m.words = 'Changing'; m.waiting = true; }
    return '<li class="d-lamp" data-dsh-act-key="' + esc(m.key) + '"' + markHtml(id) + '>' + rowHtml(m) +
      '<div class="d-dimmer"><input type="range" min="0" max="100" value="' + pct + '" data-id="' + id + '" style="--v:' + pct + '%"' +
        ' aria-label="' + esc(m.name) + ' brightness" oninput="DashTile.slide(this)" onchange="DashTile.slideCommit(this)">' +
        '<output class="d-s' + (wanted ? ' d-waiting' : ' d-dim') + '" id="pct-' + id + '" aria-live="off">' + (blind ? '\u2013' : pct + '%') + '</output></div>' +
      (o.colours === false || (o.colours == null && !hasColours(d)) ? '' : presetsHtml(d, m)) + '</li>';
  }
  /* The colours come from the plugin (config.js), and a press sends the
     colour's key, never its figures. The pair here is for a page beside an
     older plugin. */
  function presets() {
    return (root.INDIGO_CONFIG || {}).colourPresets || {
      warm: { label: 'Warm white', mode: 'white', whiteTemperature: 2700, brightness: 100 },
      movie: { label: 'Movie', mode: 'color', redLevel: 100, greenLevel: 35, blueLevel: 8, brightness: 18 }
    };
  }
  /* The end of a button's tag and its words, which it also keeps in bold for its width. */
  function inBold(words) { return ' data-words="' + esc(words) + '">' + esc(words); }
  function presetsHtml(d, m) {
    var all = presets(), k = keptFor(d), chosen = m.on ? (k && k.pick) || standsAt(d, all) : '';
    return '<div class="d-presets">' + Object.keys(all).map(function (key, i) {
      return '<button type="button" class="d-btn d-s" aria-pressed="' + (key === chosen) + '" data-id="' + Number(d.id) + '" data-pick="' + i +
        '" onclick="DashTile.preset(this, ' + i + ')"' + inBold(all[key].label || key) + '</button>';
    }).join('') + '<button type="button" class="d-btn d-s" data-id="' + Number(d.id) + '" data-pick="more" onclick="openColorPicker(' + Number(d.id) + ')">More colours</button></div>';
  }
  /* The preset a lamp stands at, by its own brightness and colour, or ''. Its
     figures come back a little rounded. */
  function standsAt(d, all) {
    var s = d.states || {}, near = function (name, want, by) {
      var v = parseFloat(d[name] != null ? d[name] : s[name]);
      return want == null || Math.abs(v - want) <= by;
    };
    var white = /temp|white/i.test(String(s.colorMode || (d.supportsRGB ? '' : 'white')));
    return Object.keys(all).filter(function (key) {
      var p = all[key];
      if (p.brightness != null && !(Math.abs(levelOf(d) - p.brightness) <= SLIDE_TOLERANCE)) return false;
      if (p.whiteTemperature != null) return white && near('whiteTemperature', p.whiteTemperature, 80);
      return !white && p.redLevel != null && near('redLevel', p.redLevel, 6) && near('greenLevel', p.greenLevel, 6) && near('blueLevel', p.blueLevel, 6);
    })[0] || '';
  }
  /* One request; the plugin does the steps in order and says how each went.
     Red until the lamp is seen on, at the brightness and in the colour asked for.
     One that is on and as bright, and has not shown the colour, may round it or
     may have ignored it: it was sent, and the button is not blue for it. */
  function preset(el, i) {
    var all = presets(), name = Object.keys(all)[i], p = all[name], id = Number(el.getAttribute('data-id')), key = keyOf(el);
    if (!api || !p || !id || !key || busy(key)) return Promise.resolve();
    dropLevel(id, key);
    var a = api, one = {}, last = null, asked = function (d) {
      return state(d.onState) === true && (p.brightness == null || isNaN(levelOf(d)) || Math.abs(levelOf(d) - p.brightness) <= SLIDE_TOLERANCE);
    };
    one[name] = p;
    function looks(d) { return asked(d) && (!tellsIt(d, p) || standsAt(d, one) === name); }
    return hold(key, undefined, function () {
      return Promise.resolve().then(function () { return a.applyColour(id, { preset: name }); }).then(function () {
        return watch(a, id, function (d) { return typeof d.onState === 'boolean'; }, looks, function (d) { last = d; });
      }).then(function (did) {
        if (did) keep(id, true, p.brightness, name);
        else if (did === false && last && asked(last)) { keep(id, true, p.brightness); say(key, 'done', 'Sent', 'Sent'); }
        else if (did === false) doubt(key, [id], asked, 'No confirmation — check it');
      }, function (e) { sayFailed(key, e); doubt(key, [id], asked); });
    }, { pick: i, says: 'Changing' });
  }
  function tellsIt(d, p) { return p.whiteTemperature != null ? d.supportsWhiteTemperature : d.supportsRGB; }
  /* A white or a colour of one's own, from the page's sheet: { whiteTemperature }
     or the three levels. Its button is red until the lamp shows it; a lamp that
     has not in four seconds was sent it, and that is all that can be said. */
  function colour(id, what) {
    var key = 'device:' + Number(id), a = api, last = null, name = 'colour:' + Number(id);
    // The sheet hides the row, so nobody saw that a press is still on its way: this
    // one goes after it, or at once when the page is left (F-129).
    if (a && going[key] && going[key].over) {
      var next = function () { return goNow(name); };
      later(name, TOO_LATE_MS / 2, function () {
        return going[key] ? a.applyColour(id, what).catch(function (e) { sayFailed(key, e); }) : colour(id, what);
      }, function () { say(key, 'error', 'Failed \u2014 not sent in time', NOT_SENT); });
      return going[key].over.then(next, next);
    }
    if (!a || !id || busy(key)) return Promise.resolve();
    return hold(key, undefined, function () {
      return Promise.resolve().then(function () { return a.applyColour(id, what); }).then(function () {
        return watch(a, id, function () { return true; }, function (d) { return !!tellsIt(d, what) && standsAt(d, { own: what }) === 'own'; }, function (d) { last = d; });
      }).then(function (did) {
        // The page's own list may still have it at the preset it stood at before.
        if (did && last) keep(id, state(last.onState), isNaN(levelOf(last)) ? undefined : levelOf(last), standsAt(last, presets()) || 'own');
        else say(key, 'done', 'Sent', 'Sent');
      }, function (e) { sayFailed(key, e); });
    }, { pick: 'more', says: 'Changing' });
  }

  /* ---- things that must stay on ------------------------------------------ */
  /* A freezer, a router: no switch in any list (F-142). The user chooses them
     in Settings and config.js brings their ids. */
  function mustStayOn(d) {
    var id = Number(d && d.id != null ? d.id : d);
    return ((root.INDIGO_CONFIG || {}).mustStayOn || []).map(Number).indexOf(id) >= 0;
  }
  /* A plug that its own setting holds on, a Zigbee plug in its metering-only
     mode say: neither its button nor Indigo can switch it off. Its row says
     "Stays on" where the switch would be, and no button for several sends to it. */
  function lockedOn(d) { return !!d && state((d.states || {}).meteringOnlyMode) === true && state(d.onState) === true; }
  function always(d, o) {
    if (!d) return '';
    o = o || {};
    var q = quiet(d, at(o)), on = state(d.onState), w = watts(d);
    if (q) { q.fault = q.why !== 'disabled'; return quietRow(d, { name: o.name, info: o.info, now: o.now, also: 'It must stay on.', icon: o.icon, key: o.key, grave: true }, q); }
    var off = on === false;
    return rowHtml({ name: nameOf(d, o), icon: off ? 'warn' : iconFor(d, o), fault: off, info: o.info ? d.id : 0, also: o.also, end: o.end, key: keyFor(d, o), d: d.id,
      words: off ? 'Off. It must stay on.' : o.say != null ? o.say : 'Must stay on.' + (w == null ? '' : ' Using ' + wattWords(w) + (w <= 0 ? ' now' : '')) });
  }

  /* ---- locks, doors and windows ------------------------------------------ */
  /* What counts as a lock: Night check's own rule (a test holds the two to the
     same answers). lock() has its words from there too. One in a list kept from
     before has the names of its states and no readings. */
  function isLock(d) {
    var typ = String((d && d.deviceTypeId) || ''), st = (d && d.states) || {}, blank = !!(d && d.checking);
    var says = blank ? 'lockState' in st || 'jammed' in st : st.lockState != null || st.jammed != null;
    var joined = /lock$/i.test(typ) && !/(?:^|[^a-z])[bc]lock$/i.test(typ);       // never a clock or a block
    if (!/(?:^|[^A-Za-z])lock|[a-z0-9]Lock|^Lock/.test(typ) && !(joined && says)) return false;
    return says || blank || typeof (d && d.onState) === 'boolean';
  }
  /* Locked or Unlocked, never a switch (F-141). A door that opens from Home has
     its button there, and the row leads to it. */
  function lock(d, o) {
    if (!d) return '';
    o = o || {};
    var q = quiet(d, at(o)), name = nameOf(d, o);
    if (q) { q.fault = q.why !== 'disabled'; return quietRow(d, { name: o.name, icon: 'lock', info: o.info, now: o.now, also: o.also, key: o.key, grave: true }, q); }
    var r = unsure(o, d) ? { key: '', words: 'checking' } : root.NightCheckView.readLock(d, at(o));
    var its = ((root.INDIGO_CONFIG || {}).favourites || []).filter(function (f) { return f && f.type === 'door' && Number(f.lockId) === Number(d.id); })[0];
    return rowHtml({ name: name, words: o.say != null ? o.say : cap(r.words), also: o.also, end: o.end, icon: 'lock', info: o.info ? d.id : 0,
      key: keyFor(d, o), d: d.id, fault: !!r.key && r.key !== 'locked',
      tail: its ? '<a class="d-more d-s" href="index.html" aria-label="' + esc(name) + ': its door button is on Home">Door button' + CHEVRON + '</a>' : '' });
  }
  function mark24(path, cls) {
    return '<svg class="dsh-icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + path + '"/></svg>';
  }
  var CHEVRON = mark24('M9.5 5.5L16 12l-6.5 6.5', 'd-go'), MINUS = mark24('M5 12h14'), PLUS = mark24('M5 12h14M12 5v14');

  /* A battery reading worth showing, or null. Nought is none: Zigbee2MQTT
     Bridge writes it until the sensor first reports. */
  var LOW_BATTERY = 20;
  function battery(d) {
    var s = (d && d.states) || {}, n = parseFloat(s.battery != null ? s.battery : s.trvBattery != null ? s.trvBattery : s.batteryLevel);
    return isFinite(n) && n > 0 ? Math.round(n) : null;
  }
  function nearlyFlat(b) { return 'Battery ' + b + '%. Change it soon.'; }
  /* A window or a door. Open is a thing to see to, so it is pale red, with the
     time it was opened where the plugin saw it happen. o.inner: one that Night
     check does not count, a bathroom or cupboard door: open is said, not red. */
  function opening(d, o) {
    if (!d) return '';
    o = o || {};
    var now = at(o), q = quiet(d, now), b = battery(d), name = nameOf(d, o);
    var pic = o.icon || (/window/i.test(name + ' ' + d.name) ? 'window' : 'door');
    var low = o.end == null && b != null && b <= LOW_BATTERY, end = o.end != null ? o.end : b == null || low ? '' : 'Battery ' + b + '%';
    if (q) { q.fault = q.fault || (!o.inner && q.why !== 'disabled'); return quietRow(d, { name: o.name, icon: pic, info: o.info, now: now, also: o.also, key: o.key, grave: !o.inner }, q); }
    var open = state(d.onState), wait = unsure(o, d), words, since;
    if (wait) words = 'Checking';
    else if (open === null) words = 'No reading';
    else if (open) {
      since = root.DashUI.openFor ? root.DashUI.openFor(d.id, now) : null;
      words = 'Open' + (since == null ? '' : ' since ' + sinceWords(now - since, now));
    } else {
      var heard = lastSeen(d);
      words = 'Shut' + (heard ? '. Heard ' + agoWords(now - heard) : '');
    }
    return rowHtml({ name: name, words: o.say != null ? o.say : words, also: o.also, end: end, low: low ? nearlyFlat(b) : '', icon: pic, info: o.info ? d.id : 0,
                     key: keyFor(d, o), d: d.id, fault: !wait && (open === null || open && !o.inner), lively: open });
  }

  /* ---- sensors ------------------------------------------------------------ */
  /* What a sensor sees, in words. The Floor plan's own rule for its kind
     (FloorPlanView.sensorKind), so that a page and the plan agree. */
  function seesWords(d) {
    var fp = root.FloorPlanView, what = (d.name || '') + ' ' + (d.deviceTypeId || '');
    var kind = fp && fp.sensorKind ? fp.sensorKind(d) : /\b(water|leak)\b/i.test(d.name || '') ? 'wet' : isContact(d) ? 'open' : 'move';
    if (kind === 'wet') return { on: 'Wet', off: 'Dry', bad: true, icon: 'drop' };
    if (kind === 'open') return { opening: true };
    if (/\bdoorbell( (press(ed)?|button|ring))?$/i.test(d.name || '')) return { on: 'Pressed', off: 'Not pressed', icon: 'bell' };
    if (tellsPresence(d)) return { on: 'Somebody there', off: 'Nobody seen', icon: 'person', moves: true, there: true };
    if (/motion|movement|presence|occupancy|\bpir\b|person|people|human|vehicle|\bcar\b|animal|\bpet\b/i.test(what)) {
      return { on: 'Movement', off: 'No movement', icon: 'person', moves: true };
    }
    return { on: 'Set off', off: 'Clear', icon: 'bell' };
  }
  /* One that says whether somebody is in the room, by its name: a presence
     sensor sees two people asleep, and a movement sensor sees them walk by. */
  function tellsPresence(d) { var n = (d && d.name) || ''; return /\b(presence|occupancy)\b/i.test(n) && !/motion|movement|\bpir\b/i.test(n); }
  /* Its air: { t, h }, or null. Not from one whose measuring is switched off,
     nor the 0 degrees and 0% the bridge writes before the first report. */
  function airOff(s) { return 'tempAndHumiditySampling' in s && /^(false|off|none|null|)$/i.test(String(s.tempAndHumiditySampling)); }
  function air(d) {
    var s = d.states || {}, t = parseFloat(s.temperature), h = parseFloat(s.humidity);
    if (airOff(s) || !isFinite(t) || (t === 0 && h === 0)) return null;
    return { t: t, h: isFinite(h) ? h : null };
  }
  /* There for its figure alone, as a light meter is: it has no on and off, so
     that it says neither is no fault. */
  function gauge(d) { return typeof d.onState !== 'boolean' && d.supportsOnState === false; }
  /* The same for one in a room's list of sensors, whether or not it says on or
     off. Not so a leak sensor, or a window's or a door's own: those send a
     temperature or their battery's voltage beside what they see. */
  function forFigures(d) {
    var s = d.states || {};
    if (gauge(d)) return true;
    if (!isFinite(parseFloat(s.temperature)) && !isFinite(parseFloat(s.voltage))) return false;
    return typeof d.onState !== 'boolean' || !(isContact(d) || /\bleak\b/i.test(d.name || '') || /leak|flood|water/i.test(d.deviceTypeId || ''));
  }
  /* o.measures: a sensor that is there for what it measures, not for what it
     sees: the list of a room's temperature sensors. Left out, one that has no
     on and off, and has a temperature or a voltage, is one. */
  function sensor(d, o) {
    if (!d) return '';
    o = o || {};
    var now = at(o), q = quiet(d, now), sees = seesWords(d), s = d.states || {}, a = air(d), volt = parseFloat(s.voltage);
    var measures = o.measures != null ? o.measures : !sees.opening && (a || isFinite(volt)) && typeof d.onState !== 'boolean'
      && (d.supportsOnState === false || (!sees.moves && !sees.bad));
    if (sees.opening && !measures) return opening(d, o);
    var pic = o.icon || (!measures ? sees.icon : a || !isFinite(volt) ? 'thermo' : 'battery');
    if (q) return quietRow(d, { name: o.name, icon: pic, info: o.info, now: now, also: o.also, key: o.key }, q);
    if (d.checking) return checkingRow(d, o, pic);            // one named after a door
    var on = state(d.onState), b = battery(d), heard = lastSeen(d), old = measures && heard != null && now - heard > TRV_STALE_MS;
    var words = measures ? (old ? 'Not heard from since ' + sinceWords(heard, now) : '') : on === null ? 'No reading' : on ? sees.on : sees.off;
    // One that is there for what it sees may have nothing to report for hours, so its silence is no fault. It is said, and its old air is not shown.
    if (!measures && heard != null && now - heard > TRV_STALE_MS) { words += '. Heard ' + agoWords(now - heard); a = null; }
    var bat = b == null ? '' : 'Battery ' + b + '%', low = b != null && b <= LOW_BATTERY;
    if (bat && !low) words += (words ? '. ' : '') + bat;
    var end = o.end != null ? o.end : a ? [temp.say(a.t), a.h == null ? null : Math.round(a.h) + '%']
            : !measures ? '' : isFinite(volt) ? [s['voltage.ui'] || volt.toFixed(2) + ' V', null]
            : gauge(d) && !old && (s['sensorValue.ui'] || d.displayStateValUi) ? [String(s['sensorValue.ui'] || d.displayStateValUi), null] : '';
    return rowHtml({ name: nameOf(d, o), words: o.say != null ? o.say : words, also: o.also, end: end, icon: pic, info: o.info ? d.id : 0, key: keyFor(d, o), d: d.id,
      low: o.say == null && low ? nearlyFlat(b) : '', fault: old || (!measures && ((on && sees.bad) || on === null)), lively: !measures && on === true });
  }

  /* ---- a door that opens from here --------------------------------------- */
  /* cfg is the room's own entry (rooms.json), of either kind, or a door
     favourite of Home's:
     deviceId     a door with a device of its own, which says closed, opening,
                  open or stuck, and an action for each way;
     lockId       a front door: its contact, its lock, and one action that opens;
     pulseRelay   a plain relay: one timed press made by the plugin (F-116). */
  function readDoor(cfg, get, now) {
    var A = root.DashAction;
    var out = { state: '', intent: null, moving: false, bad: false }, q, t;
    if (cfg.deviceId || cfg.lockId) {
      var id = Number(cfg.deviceId || cfg.id), d = get(id), s = (d && d.states) || {};
      q = quiet(d, now) || (cfg.lockId ? quiet(get(cfg.lockId), now) : null);
      out.key = 'door:' + (cfg.lockId ? id : 'dev:' + id);
      out.set = !!(cfg.openAction || cfg.closeAction);
      if (q) { out.words = q.words; out.bad = q.why !== 'disabled'; return out; }
      t = cfg.lockId ? A.lockTile(s[cfg.state || 'onOffState'], (get(cfg.lockId).states || {}).onOffState)
                     : A.doorTileRemembered(id, s[cfg.state || 'doorState'], s[cfg.directionState || 'direction']);
      out.intent = t.intent;
      out.action = Number(t.intent === 'open' ? cfg.openAction : t.intent === 'close' ? cfg.closeAction : 0) || 0;
      out.moving = /^(opening|closing|moving)$/.test(t.key);
      out.bad = !out.moving && t.key !== 'closed';
      out.sure = /^(closed|open|unlocked)$/.test(t.key);
      out.words = t.key === 'unknown' ? 'No reading' : t.key === 'stuck' ? 'Stuck part way. Check it.' : t.label.replace(/…$/, '');
      return out;
    }
    var c = get(cfg.statusContactId), on = c && !quiet(c, now) ? state(c.onState) : null, relay = Number(cfg.pulseRelay) || 0;
    out.key = 'door:relay:' + (relay || Number(cfg.statusContactId) || 0);
    out.set = !!relay;
    out.relay = relay;
    out.contact = on === null ? 0 : Number(cfg.statusContactId);
    out.sensor = Number(cfg.statusContactId) || 0;            // for the PIN, silent or not
    out.open = on === null ? null : on === !!cfg.openWhenContactOnState;
    out.words = on !== null ? (out.open ? 'Open' : 'Shut') : c ? (quiet(c, now) || { words: 'No reading' }).words : 'No sensor says if it is open';
    out.bad = out.open === true || (!!c && c.enabled !== false && on === null);
    out.intent = on === null ? 'press' : out.open ? 'close' : 'open';
    q = relay ? quiet(get(relay), now) : null;
    if (q) { out.intent = null; out.also = 'Its opener: ' + q.words.charAt(0).toLowerCase() + q.words.slice(1) + '.'; }
    return out;
  }
  /* o.scenes: the scenes that its button runs, or would, where the page has no
     other row for them. */
  function door(cfg, byId, o) {
    o = o || {};
    if (!cfg) return '';
    var stands = Number(cfg.deviceId || cfg.statusContactId || cfg.id) || 0;
    var get = function (id) { return id && byId ? byId[id] || (typeof byId.get === 'function' && byId.get(Number(id))) || null : null; };
    var now = at(o), r = readDoor(cfg, get, now), its = cfg.deviceId || cfg.lockId ? get(cfg.deviceId || cfg.id) : null;
    var wait = unsure(o, its || get(cfg.statusContactId)) || !!cfg.lockId && unsure(o, get(cfg.lockId));
    var name = o.name != null ? o.name : cfg.label || (its && its.name) || 'Door';
    var does = r.intent === 'press' ? 'Open or close' : r.intent === 'close' || (r.moving && /clos/i.test(r.words)) ? 'Close' : 'Open';
    var can = !wait && !r.moving && r.set && r.intent && (r.relay || r.action);
    var button = !can && !r.moving ? '' : '<button type="button" class="d-btn' + (r.moving ? ' d-waiting" aria-busy="true" disabled' : '"') +
      ' data-act data-title="' + esc(name) + '"' + (r.action ? ' data-action="' + r.action + '"' : '') +
      (r.relay ? ' data-relay="' + r.relay + '" data-sensor="' + (r.sensor || 0) + '" data-contact="' + (r.contact || 0) + '" data-open-on="' + (cfg.openWhenContactOnState ? 1 : 0) +
                 '" data-open="' + (r.open === null ? '' : r.open ? 1 : 0) + '" data-room="' + esc(o.room || '') + '"' : '') +
      ' aria-label="' + esc(does + ' ' + name) + '" onclick="DashTile.pressDoor(this)"' + inBold(does) + '</button>';
    return rowHtml({ name: name, words: wait ? 'Checking' : r.words, waiting: !wait && r.moving, fault: !wait && r.bad,
      also: o.also || r.also || (r.set ? '' : 'It cannot be opened from here: no opener is set up.'),
      icon: o.icon || (/garage/i.test(name) ? 'garage' : cfg.lockId ? 'lock' : 'door'), info: o.info ? stands : 0, key: r.key, tail: button,
      d: [stands || ''].concat(sceneMarks(o.scenes)).join(' ').trim() });
  }
  /* What a door says, for a sentence: { words, intent, bad,
     moving, sure: it is known how the door stands, key }. */
  function doorReads(cfg, byId, now) {
    return readDoor(cfg, function (id) { return (id && byId && byId[id]) || null; }, now || Date.now());
  }
  /* A row of scenes. A scene has no state, so the row has no picture, no button
     of it is drawn as chosen, and its line is there for a press to speak in.
     o: { name, words, note: what went wrong, key, act: the id of the button that
     is red while its press is on its way, buttons: [{ id, label, say }] } */
  function sceneMarks(ids) { return (ids || []).map(function (id) { return 'a-' + Number(id); }); }
  function scene(o) {
    return rowHtml({ name: o.name, words: o.words || '', note: o.note, icon: null, key: o.key, d: sceneMarks(o.buttons.map(function (b) { return b.id; })).join(' '), tail:
      '<span class="d-btns">' + o.buttons.map(function (b, i) {
        return '<button type="button" class="d-btn"' + ((o.act == null ? i === 0 : b.id === o.act) ? ' data-act' : '') + ' data-id="' + Number(b.id) +
          '" aria-label="' + esc(b.say) + '" onclick="runScene(this)"' + inBold(b.label) + '</button>';
      }).join('') + '</span>' });
  }
  function pressDoor(el) {
    var A = root.DashAction, key = keyOf(el), num = function (n) { return Number(el.getAttribute('data-' + n)) || 0; };
    if (!api || !A || !key || busy(key)) return Promise.resolve(false);
    var a = api, action = num('action'), relay = num('relay'), title = el.getAttribute('data-title') || 'Door', spec;
    if (action) {
      spec = A.watchSpec(action);
      return A.run({ api: a, key: key, actionId: action, title: title, spec: spec ? Object.assign({}, spec, { theme: 'door', holdDone: 0 }) : null });
    }
    if (!relay) return Promise.resolve(false);
    var contact = num('contact'), open = el.getAttribute('data-open'), reply = null, turned = null;
    if (contact && open !== '') {
      var opens = open !== '1', moves = opens ? 'Opening…' : 'Closing…';        // a press turns it about
      turned = opens === (el.getAttribute('data-open-on') === '1');             // what its contact then says
      spec = { timeoutSec: 45, holdDone: 0, theme: 'door', sendingText: moves, workingText: moves, timeoutText: 'No confirmation — check the door',
        rules: [{ when: [{ id: contact, state: 'onState', is: turned }], phase: 'done', text: opens ? 'Open' : 'Shut' },
                { when: [], phase: 'working', text: moves }] };
    }
    return A.run({ api: a, key: key, title: title, spec: spec, sentText: 'Pressed', exec: function () {
      return Promise.resolve(a.gateAny ? a.gateAny([relay, num('sensor')].filter(Boolean)) : null).then(function () {
        return root.DashUI.message('pulseRelay', { deviceId: relay, room: el.getAttribute('data-room') || '' }, { keepalive: true });
      }).then(function (r) { reply = r; }, function (e) {
        // Only the answer may have been lost: then the gate moves all the same.
        if (e && !e.status && e.sent !== false && !/PIN|^Guest/.test(e.message || '')) e.row = 'No answer from the house, so it may not have been done.';
        throw e;
      });
    } }).then(function (sent) {
      if (sent && reply) follow(key, relay, reply);
      if (!sent && turned !== null) doubt(key, [contact], isAsked(turned));     // seen to move, it takes the words away
      return sent;
    });
  }
  /* The plugin times the press, so it alone knows whether the relay went on and
     off again. Asked each second until it says; what went wrong stands for a
     minute, since a relay left on is not to be missed. */
  function follow(key, relay, press) {
    var until = Date.now() + (Number(press.ms) || 1500) + TOO_LATE_MS;
    function again() { if (Date.now() < until) root.setTimeout(ask, 1000); }
    function ask() {
      return root.DashUI.message('pulseState', { deviceId: relay }).then(function (r) {
        if (!r || (press.press != null && r.press !== press.press)) return;       // a later press has its own
        if (r.state === 'failed') root.DashAction.note(key, 'error', 'Failed — check the door', { row: r.error || 'Failed: check the door', over: true, ms: 60000 });
        else if (r.state === 'working') again();
      }, again);
    }
    again();
  }

  /* ---- one button for several things -------------------------------------- */
  /* It says what it will do, and does what it said: "All off" while any of them
     is on (F-112). send: every id the command goes to. look: the devices that
     decide the words and are read back. openLoop: ids whose state is only what
     was last sent, which decide nothing. want and label: for a button that
     always does the one thing. off: its words for "All off". icon: a mark in
     front of them. Nothing that must stay on is ever sent off, so that one
     which is on does not make the button say "off", and what its own setting
     holds on is sent nothing and decides nothing. */
  function bulk(o) {
    var blind = (o.openLoop || []).map(Number), now = at(o), held = (o.look || []).filter(lockedOn).map(function (d) { return Number(d.id); });
    var look = (o.look || []).filter(function (d) { return d && !quiet(d, now) && blind.concat(held).indexOf(Number(d.id)) < 0; });
    var want = o.want != null ? !!o.want : !look.some(function (d) { var k = keptFor(d); return !mustStayOn(d) && (k ? k.on : isOn(d.onState)); });
    var ids = (o.send || []).map(Number).filter(function (id) { return id && held.indexOf(id) < 0 && (want || !mustStayOn(id)); });
    if (!ids.length) return '';
    return '<span class="d-bulk" data-dsh-act-key="' + esc(o.key) + '"><span class="d-s d-note"></span>' +
      '<button type="button" class="d-btn" data-act data-send="' + ids.join(',') + '" data-want="' + (want ? 1 : 0) + '" data-look="' +
      look.map(function (d) { return Number(d.id); }).filter(function (id) { return ids.indexOf(id) >= 0; }).join(',') +
      '" onclick="DashTile.sendBulk(this)"' + (o.icon ? '>' + icon(o.icon) + '<span' : '') + inBold(o.label || (want ? 'All on' : o.off || 'All off')) +
      (o.icon ? '</span>' : '') + '</button></span>';
  }
  function sendBulk(el) {
    var key = keyOf(el), want = el.getAttribute('data-want') === '1';
    var list = function (n) { return (el.getAttribute('data-' + n) || '').split(',').map(Number).filter(Boolean); };
    var ids = list('send'), look = list('look'), a = api;
    if (!a || !key || !ids.length || busy(key)) return Promise.resolve();
    return hold(key, undefined, function () {
      // Asked once whether this browser may switch them: a guest is told once and the PIN is
      // asked for once, not once a lamp, and a PIN that is not given sends nothing.
      return Promise.resolve(a.gateAny ? a.gateAny(ids) : null).then(function () {
        return Promise.all(ids.map(function (id) {
          return Promise.resolve().then(function () { return command(a, id, want); }).then(function () { return null; }, function (e) { return e || 'no answer'; });
        }));
      }).then(function (went) {
        var bad = went.filter(Boolean), n = bad.length;
        if (n === ids.length) { sayFailed(key, bad[0]); return undefined; }
        if (n) say(key, 'error', n + ' of ' + ids.length + ' failed');
        return allShown(a, key, look.filter(function (id) { return !went[ids.indexOf(id)]; }), want, n);
      }, function (e) { sayFailed(key, e); });
    });
  }

  root.DashTile = {
    bind: bind,
    state: state,
    isOn: isOn,
    isReachable: isReachable,
    unknownReason: unknownReason,
    silentHours: silentHours,
    isContact: isContact,
    pressDevice: pressDevice,
    hold: hold,
    allShown: allShown,
    lately: lately,
    keep: keep,
    stillGoing: stillGoing,
    slide: slide,
    slideCommit: slideCommit,
    reading: reading,
    seen: seen,
    quiet: quiet,
    withMachine: withMachine, machineWords: machineWords,
    appliance: appliance,
    keepsCold: keepsCold,
    runs: runs, runsAbove: runsAbove,
    makesSound: makesSound, isTv: isTv, playing: playing, fireHeats: fireHeats, isFire: function (name) { return A_FIRE.test(name || ''); }, outdoor: outdoor,
    gauge: gauge,
    forFigures: forFigures,
    row: row,
    lamp: lamp,
    radiator: radiator,
    inRoom: inRoom,
    opening: opening,
    sensor: sensor,
    sees: seesWords,
    air: air,
    lock: lock,
    isLock: isLock,
    door: door,
    doorReads: doorReads,
    scene: scene,
    always: always,
    mustStayOn: mustStayOn, lockedOn: lockedOn, tellsPresence: tellsPresence,
    line: line,
    bulk: bulk,
    flip: flip,
    preset: preset,
    colour: colour,
    pressDoor: pressDoor,
    sendBulk: sendBulk,
    watts: watts,
    battery: battery,
    temp: temp,
    words: { since: sinceWords, at: atWords, until: untilWords, day: dayWords, ago: agoWords, clock: clockWords, watts: wattWords, said: said, isAre: isAre, plugless: plugless },
    zone: {
      bump: bump,
      setHolds: setHolds,
      setStatus: setStatus,
      meant: meant, weatherWords: weatherWords, byWeather: byWeather, weatherNote: weatherNote, whileOut: whileOut, around: function (m) { return AROUND[m.from]; }, rule: function (m) { return RULE[m.why] || ''; },
      floorNext: function (d, now) { return floorRun && floorRun.id === Number(d.id) ? floorNext(floorRun, /off/i.test(d.hvacMode || ''), now) : ''; },
      cools: cools, cooling: cooling,
      after: planAfter, changes: changesOf, heldOff: heldOff,
      calling: heating,
      clockWords: clockWords,
      currentTemp: currentTemp,
      setpoint: setpoint,
      heating: heating,
      tempClass: tempClass,
      lastSeen: lastSeen,
      tempSeen: tempSeen,
      notLive: notLiveReason,
      stale: stale,
      unmeasured: unmeasured,
      named: zoneNamed,
      knowsDemand: knowsDemand,
      week: weekOf,
      valve: isValve,
      NOTE_KEEP_MS: NOTE_KEEP_MS,
      TRV_STALE_MS: TRV_STALE_MS,
      SETPOINT_MIN: SETPOINT_MIN,
      SETPOINT_MAX: SETPOINT_MAX,
      _pending: pending,
      _notices: notices,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
