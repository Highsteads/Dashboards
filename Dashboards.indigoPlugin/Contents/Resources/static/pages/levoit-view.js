/* Filename:    levoit-view.js
 * Description: The Air page's decisions, kept out of the HTML so a node test
 *              can check them: which devices are purifiers, what each reading
 *              means, and whether a control the page pressed has taken.
 *              levoit.html only draws what this returns.
 *
 *              The devices are the Levoit Purifier plugin's, found by STATE
 *              SIGNATURE (pm25 + filterLife + fanLevel), never by id, so the
 *              page works for any number of purifiers on any install.
 *
 *              Each purifier's own modes, fan speeds and automatic settings
 *              (3.77.0) come from the lists the Levoit plugin publishes as
 *              device states; with none published, the fixed Core 400S lists
 *              below, as before. dash_common.levoit_lists reads them by the
 *              same rule on the server, which never trusts this page;
 *              tests/fixtures/levoit_lists.json pins the two together.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        22-12-2026, 1.3: why a purifier or a press is not answered, and
 *              times, in the words a person would use
 * Version:     1.3
 */

(function (root) {
  'use strict';

  var SIGNATURE = ['pm25', 'filterLife', 'fanLevel'];
  // The fixed lists: the Core 400S's, used while a purifier publishes none.
  var MODES = [['auto', 'Auto'], ['manual', 'Manual'], ['sleep', 'Sleep']];
  var AUTO_PREFS = [['default', 'Default'], ['efficient', 'Efficient'], ['quiet', 'Quiet']];
  var FAN_LEVELS = [1, 2, 3, 4];
  // Where the Levoit plugin publishes each purifier's own lists (3.77.0),
  // comma-separated; dash_common.LEVOIT_LIST_STATES names the same three.
  var LIST_STATES = { mode: 'supportedModes', fanSpeed: 'supportedFanLevels', autoPreference: 'supportedAutoPreferences' };
  var MAX_FAN_LEVEL = 20;
  var WORD = /^[a-z][a-z0-9_]{0,23}$/;
  var MODE_LABELS = { auto: 'Auto', manual: 'Manual', sleep: 'Sleep', pet: 'Pet', turbo: 'Turbo' };
  var AUTO_PREF_LABELS = { default: 'Default', efficient: 'Efficient', quiet: 'Quiet' };
  var FILTER_LOW = 10;          // the plugin warns below this too
  var CONFIRM_MS = 45000;       // a press not seen in the states by then is "not confirmed"

  // The purifier's own 1-4 verdict. The band picks the colour; the words are
  // what a person reads beside the number.
  var BANDS = {
    1: { band: 'good', words: 'Excellent' },
    2: { band: 'good', words: 'Good' },
    3: { band: 'moderate', words: 'Moderate' },
    4: { band: 'poor', words: 'Poor' },
  };

  function truthy(v) {
    // The v2 API hands custom Boolean states back as true/false, but a
    // string "True"/"False" has been seen from other plugins; take both.
    if (typeof v === 'string') return /^(true|on|yes|1)$/i.test(v.trim());
    return !!v;
  }

  function int(v, dflt) {
    var n = parseInt(v, 10);
    return isNaN(n) ? dflt : n;
  }

  // A comma-separated list state as clean tokens, in order, once each; the
  // same rule as dash_common._levoit_tokens. Not text: nothing. "none" is a
  // placeholder, never a value, so it is dropped.
  function tokens(value, speeds) {
    if (typeof value !== 'string') return [];
    var out = [];
    value.split(',').forEach(function (raw) {
      var t = raw.trim().toLowerCase();
      if (t === 'none') return;
      if (speeds) {
        if (!/^\d+$/.test(t)) return;
        var n = parseInt(t, 10);
        if (n < 1 || n > MAX_FAN_LEVEL) return;
        t = String(n);
      } else if (!WORD.test(t)) {
        return;
      }
      if (out.indexOf(t) < 0) out.push(t);
    });
    if (speeds) out.sort(function (a, b) { return a - b; });
    return out;
  }

  function label(labels, key) {
    // Own keys only: a token such as "constructor" must not find Object.prototype's.
    if (Object.prototype.hasOwnProperty.call(labels, key)) return labels[key];
    var words = key.replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  /* One purifier's own lists: {published, modes: [[key, label]], fanLevels:
     [n], autoPrefs: [[key, label]]}. Not published (neither modes nor speeds):
     copies of the fixed lists. Always fresh arrays, never the shared ones. */
  function lists(states) {
    var s = states || {};
    var modes = tokens(s[LIST_STATES.mode], false);
    var fans = tokens(s[LIST_STATES.fanSpeed], true);
    if (!modes.length && !fans.length) {
      return {
        published: false,
        modes: MODES.map(function (m) { return [m[0], m[1]]; }),
        fanLevels: FAN_LEVELS.slice(),
        autoPrefs: AUTO_PREFS.map(function (m) { return [m[0], m[1]]; }),
      };
    }
    return {
      published: true,
      modes: modes.map(function (k) { return [k, label(MODE_LABELS, k)]; }),
      fanLevels: fans.map(Number),
      autoPrefs: tokens(s[LIST_STATES.autoPreference], false).map(function (k) { return [k, label(AUTO_PREF_LABELS, k)]; }),
    };
  }

  function purifiers(devices) {
    return (devices || []).filter(function (d) {
      var s = (d && d.states) || {};
      return SIGNATURE.every(function (k) { return s[k] !== undefined; });
    }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
  }

  function airBand(airQuality) {
    return BANDS[int(airQuality, 0)] || { band: 'unknown', words: 'Not known yet' };
  }

  function view(d) {
    var s = (d && d.states) || {};
    // A purifier disabled in Indigo keeps deviceOnline true for good: the
    // Levoit plugin only clears it from its own poll, which has stopped. It
    // was drawn online, in live colours, with working controls (3.73.6).
    var disabled = !!d && d.enabled === false;
    var online = truthy(s.deviceOnline) && !(d && d.errorState) && !disabled;
    // Read at least once? Indigo creates the Integer states at 0, so before
    // the first reading a filter life of 0 and a PM2.5 of 0 are not readings.
    var everRead = !!String(s.lastUpdate || '').trim();
    var mode = String(s.mode || 'unknown').toLowerCase();
    var air = airBand(s.airQuality);
    var rawFilter = s.filterLife;
    var filter = (rawFilter === undefined || rawFilter === null || rawFilter === ''
                  || (!everRead && int(rawFilter, 0) === 0))
      ? null : Math.max(0, Math.min(100, int(rawFilter, 0)));
    var on = d && d.onState !== undefined ? truthy(d.onState) : truthy(s.onOffState);
    var own = lists(s);
    return {
      id: d.id,
      name: d.name || 'Air purifier',
      on: on,
      online: online,
      error: (d && d.errorState) || '',
      pm25: (s.pm25 === undefined || s.pm25 === null || s.pm25 === '' || (!everRead && int(s.pm25, 0) === 0))
        ? null : int(s.pm25, null),
      why: disabled ? 'Disabled in Indigo' : '',
      band: online ? air.band : 'unknown',
      bandWords: air.words,
      mode: mode,
      fan: int(s.fanLevel, 0),
      filter: filter,
      filterLow: filter !== null && filter < FILTER_LOW,
      childLock: truthy(s.childLock),
      display: truthy(s.displayOn),
      autoPref: String(s.autoPreference || '').toLowerCase(),
      lastUpdate: s.lastUpdate || '',
      modes: own.modes,
      fanLevels: own.fanLevels,
      fanMax: own.fanLevels.length ? own.fanLevels[own.fanLevels.length - 1] : 0,
      autoPrefs: own.autoPrefs,
    };
  }

  /* What the states must read for a press to count as done. The Levoit
     plugin reads the purifier back after VeSync accepts a command, so the
     states move once the purifier has really changed. */
  function confirmed(v, press) {
    if (!press) return true;
    switch (press.command) {
      case 'power':          return v.on === press.value;
      case 'fanSpeed':       return v.fan === Number(press.value) && v.on;
      case 'mode':           return v.mode === press.value;
      case 'autoPreference': return v.autoPref === press.value;
      case 'childLock':      return v.childLock === (press.value === 'on');
      case 'display':        return v.display === (press.value === 'on');
      default:               return true;
    }
  }

  /* 'waiting' while a press is in flight, 'late' once CONFIRM_MS has passed
     without the states agreeing, null when there is nothing to say. */
  function pressStatus(v, press, nowMs) {
    if (!press) return null;
    if (confirmed(v, press)) return null;
    return (nowMs - press.sentAt) > CONFIRM_MS ? 'late' : 'waiting';
  }

  /* "Updated 2 minutes ago" from the plugin's lastUpdate ("2026-10-24 13:30:05",
     local time). Plain words, rounded down; '' when there is no stamp. */
  function updatedWords(lastUpdate, nowMs) {
    var m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(String(lastUpdate || ''));
    if (!m) return '';
    // The server's clock, so an age is right on a device in another zone.
    var t = root.DashUI && root.DashUI.serverTime ? root.DashUI.serverTime(m[0], nowMs)
      : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
    var secs = Math.max(0, Math.floor((nowMs - t) / 1000));
    if (secs < 60) return 'just now';
    var mins = Math.floor(secs / 60);
    if (mins < 60) return mins + (mins === 1 ? ' minute ago' : ' minutes ago');
    var hours = Math.floor(mins / 60);
    if (hours < 48) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
    var days = Math.floor(hours / 24);
    return days + ' days ago';
  }

  /* Why a purifier cannot be reached: the Levoit plugin's own few words, made
     into the start of a sentence. Words it has not used before are kept. */
  var OFF_WORDS = { 'offline': 'Offline', 'not answering': 'VeSync is not answering',
                    'login refused': 'VeSync refused the sign-in', 'not listed': 'VeSync does not list it any more' };
  function offWords(error) {
    var e = String(error || '').trim();
    return e ? label(OFF_WORDS, e) : 'Not connected to VeSync';
  }

  /* What to say when a press was refused or lost. The server's own sentence is
     kept; a status number or a browser's error is put into words. A reply that
     never came does not prove that nothing was sent. */
  function whyNot(e) {
    var m = String((e && e.message) || e || '').trim();
    if (/timed out|abort/i.test(m)) return 'No answer came back in time, so the purifier may or may not have been told.';
    if (/^network error/i.test(m)) return 'Not sent: there is no answer from the house.';
    if (e && (e.status === 401 || e.status === 403) && !/read-only/.test(m)) return "Not sent: the house refused this device's key.";
    if (!m || /^HTTP \d+$/.test(m)) return 'Not sent: the house could not take it. Press again in a moment.';
    return 'Could not send that: ' + m;
  }

  /* A time as a person says it: "2:05pm", "4pm", "noon", "midnight". */
  function clock(d) {
    var h = d.getHours(), m = d.getMinutes();
    if (!m && h % 12 === 0) return h ? 'noon' : 'midnight';
    return ((h % 12) || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm');
  }

  root.LevoitView = {
    purifiers: purifiers, view: view, airBand: airBand, confirmed: confirmed,
    pressStatus: pressStatus, updatedWords: updatedWords, lists: lists,
    offWords: offWords, whyNot: whyNot, clock: clock,
    MODES: MODES, AUTO_PREFS: AUTO_PREFS, FAN_LEVELS: FAN_LEVELS, LIST_STATES: LIST_STATES,
    FILTER_LOW: FILTER_LOW, CONFIRM_MS: CONFIRM_MS, SIGNATURE: SIGNATURE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
