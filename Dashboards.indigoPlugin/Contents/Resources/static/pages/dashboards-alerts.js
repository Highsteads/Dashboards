/* Filename:    dashboards-alerts.js
 * Description: Browser notifications for the Alerts rules, on every main page.
 *
 *              2.0 (3.47.0): the PLUGIN keeps and judges the rules now, on
 *              Indigo's own change callbacks, and sends them by Pushover or
 *              email with no page open. Until then they lived in each
 *              browser's localStorage (dash_alerts) and were judged here, so
 *              a rule only fired while a dashboard tab was open. This file no
 *              longer judges anything, which is what stops a change being
 *              announced twice (once by the plugin, once by a page). It asks
 *              the plugin for its recent firings (alertRules with
 *              firingsSince) and raises a browser notification for each one
 *              whose rule includes "browser".
 *
 *              Several tabs may be open at once, so the 3.46.0 machinery that
 *              stops one firing being announced twice stays:
 *                - one tab polls at a time: each writes a beat
 *                  (dash_alerts_beat) and a tab that sees another's fresh
 *                  beat stands by; Alerts always polls;
 *                - a firing is CLAIMED in dash_alerts_fired (by its sequence
 *                  number), and only the tab still holding the claim a moment
 *                  later raises it;
 *                - the newest sequence seen is shared (dash_alerts_seen), so
 *                  a tab that takes over does not raise what another already
 *                  has, and a newly opened page does not raise old firings.
 *              Every localStorage touch is wrapped: a private window, or a
 *              browser with site data blocked, falls back to this tab alone.
 *
 *              judgeDevice, judgeVariable, deviceNow and ruleKey stay as the
 *              statement of what a rule means: the plugin's Python
 *              (alerts_mixin.py) is a port of them, and both are held to the
 *              same answers by tests/lib/alert_rule_cases.json. The legacy
 *              helpers read and clear a browser's old rules for the Alerts
 *              page's one-click move to the plugin.
 *
 *              3.70.1: judgeDevice takes the device's own name, and a turns
 *              on / turns off rule whose name differs from it reads as that
 *              name alone (hasOwnName). A rule carrying `own`, settled by
 *              the plugin at save, is believed over that comparison.
 *
 *              2.1 (3.78.0): rules can compare a number with a limit (above /
 *              below), wait until a condition has held ("for"), keep to hours
 *              and carry a Pushover priority and sound. The PLUGIN alone
 *              judges those (alerts_mixin.py); here are only ruleKey (built
 *              the same way, so the page can spot a repeat), ruleSummary and
 *              episodeText (what the rule list says), and firingOutcome's
 *              "kept back" for an alert that came outside its rule's hours.
 * Author:      CliveS & Claude; Claude Opus 5.5 (2.1); Claude Opus 5.6 (2.3)
 * Date:        23-12-2026
 * Version:     2.3 (3.110.0: asks only where a notification can be shown, F-217)
 *              2.2 (3.101.0: no worker while the Home page is moving on)
 */

(function (root) {
  'use strict';

  var LEGACY_KEY = 'dash_alerts';          // {rules: [...], active: bool} — before 3.47.0
  var FIRED_KEY = 'dash_alerts_fired';    // {"firing:1758800000123": {t, tab}}
  var BEAT_KEY = 'dash_alerts_beat';      // {tab, t}
  var SEEN_KEY = 'dash_alerts_seen';      // {seq}: the newest firing any tab has handled
  var COOLDOWN_MS = 30000;                // the claim window
  var FAST_MS = 5000;                     // poll while any rule wants the browser
  var SLOW_MS = 30000;                    // poll while none does (a rule may be added)
  var BEAT_STALE_MS = 25000;              // a tab quiet this long is taken over
  var CONFIRM_MS = 250;                   // how long a claim must survive before it is raised
  var WINDOW_S = 600;                     // raise nothing older than this (the plugin says too)
  var RULES_MAX = 100;

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  function readJson(store, key, fallback) {
    try {
      var raw = store && store.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJson(store, key, value) {
    try { if (!store) return false; store.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  /* ── what a rule means (pure; the plugin's Python is held to these) ─── */
  /* kind:id:cond, then (3.78.0) everything else that decides when a rule
     fires: ":<state>:<limit>" for above / below, ":for<minutes>" for a wait,
     ":<mode>:<from>-<to>" for hours. alerts_mixin.rule_key builds the same
     string (tests/lib/alert_rule_cases.json holds both to it). */
  function ruleKey(r) {
    var key = r.kind + ':' + r.id + ':' + r.cond;
    if (r.cond === 'above' || r.cond === 'below') {
      key += ':' + (r.state || '') + ':' + (typeof r.limit === 'number' ? String(r.limit) : String(r.limit));
    }
    if (typeof r.hold === 'number' && Math.floor(r.hold) === r.hold && r.hold > 0) key += ':for' + r.hold;
    if (r.hours && typeof r.hours === 'object') key += ':' + r.hours.mode + ':' + r.hours.from + '-' + r.hours.to;
    return key;
  }

  /* ── what the rule list says (3.78.0) ──────────────────────────────── */
  /* "22:00" -> "10pm", "06:30" -> "6:30am", as alerts_mixin.clock_words. */
  function clockWords(hhmm) {
    var m = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(String(hhmm));
    if (!m) return String(hhmm);
    var h = +m[1], mm = +m[2];
    if (!h && !mm) return 'midnight';
    if (h === 12 && !mm) return 'noon';
    var h12 = (h % 12) || 12, tail = h < 12 ? 'am' : 'pm';
    return mm ? h12 + ':' + m[2] + tail : h12 + tail;
  }
  /* A moment in the house's time, as the rule's hours and the alert's own
     text are (review 16-12-2026): a phone in another zone was shown its own
     clock. The device's clock only while the plugin has not said its zone. */
  function timeWords(tSeconds) {
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var ui = root.DashUI;
    if (ui && typeof ui.serverNow === 'function') {
      try {
        var house = ui.serverNow(tSeconds * 1000);
        if (house && house.known && typeof house.min === 'number') {
          return clockWords(two(Math.floor(house.min / 60)) + ':' + two(house.min % 60));
        }
      } catch (e) { /* fall back to this device's clock */ }
    }
    var d = new Date(tSeconds * 1000);
    return clockWords(two(d.getHours()) + ':' + two(d.getMinutes()));
  }
  function minutesWords(m) {
    if (m < 60) return m + (m === 1 ? ' minute' : ' minutes');
    var h = Math.floor(m / 60), r = m % 60;
    return h + (h === 1 ? ' hour' : ' hours') + (r ? ' and ' + r + (r === 1 ? ' minute' : ' minutes') : '');
  }
  function hoursWords(hours) {
    if (!hours || typeof hours !== 'object') return '';
    return (hours.mode === 'only' ? 'only between ' : 'not between ')
      + clockWords(hours.from) + ' and ' + clockWords(hours.to);
  }
  var COND_WORDS = { on: 'turns on', off: 'turns off', change: 'changes',
                     above: 'goes above', below: 'goes below' };
  var PRIORITY_WORDS = { '-1': 'quiet', '1': 'high priority' };
  /* "goes above -12 (temperature) · for 10 minutes · only between 10pm and
     7am · high priority · siren". The parts a rule does not use are left
     out, so an old rule reads "turns on" as it always did. */
  function ruleSummary(r) {
    var bits = [COND_WORDS[r.cond] || String(r.cond)];
    if (r.cond === 'above' || r.cond === 'below') {
      bits[0] += ' ' + r.limit + (r.kind === 'device' && r.state ? ' (' + r.state + ')' : '');
    }
    if (r.hold > 0) bits.push('for ' + minutesWords(r.hold));
    if (r.hours) bits.push(hoursWords(r.hours));
    if (PRIORITY_WORDS[String(r.priority)]) bits.push(PRIORITY_WORDS[String(r.priority)]);
    if (r.sound && r.sound !== 'vibrate') bits.push('sound: ' + r.sound);
    return bits.join(' · ');
  }
  /* What a level rule has seen, from the plugin's `episode` record, or ''.
     Review 16-12-2026: `quiet` is a rule first seen already true, marked done
     with nothing sent, which read "told". `until` is an alert waiting out the
     rule's 30 s between alerts. */
  function episodeText(r) {
    var e = r && r.episode;
    if (!e || !e.on) return '';
    var since = typeof e.since === 'number' ? timeWords(e.since) : 'a while';
    if (e.owed && typeof e.until === 'number') {
      return 'true since ' + since + ', sends at ' + timeWords(e.until)
        + ' if still so, as each rule waits 30 seconds between alerts';
    }
    if (e.owed) return 'kept back since ' + since + ', sends when its hours begin if still so';
    if (!e.done && r.hold > 0) {
      return 'true since ' + since + ', sends at ' + timeWords(e.since + r.hold * 60) + ' if it holds';
    }
    if (e.quiet) {
      return 'already so when first seen at ' + since + ', so nothing was sent. It tells you the next time it happens';
    }
    return 'true since ' + since + ', told';
  }
  function deviceNow(d) {
    var ui = d.displayStateValUi;
    return { on: !!d.onState, ui: String(ui === null || ui === undefined ? '' : ui) };
  }
  function deviceText(now) { return now.ui || (now.on ? 'ON' : 'OFF'); }
  /* A rule whose name is not simply its device's name was written by somebody
     ("Someone is at the front door"): that name is the message, so nothing is
     added to it. With no target name to compare, the old wording stands. */
  function nameKey(t) { return t.trim().slice(0, 80).trim().toLowerCase(); }
  function hasOwnName(rule, targetName) {
    if (typeof rule.name !== 'string' || typeof targetName !== 'string') return false;
    var own = nameKey(rule.name), target = nameKey(targetName);
    return !!own && !!target && own !== target;
  }
  function judgeDevice(rule, was, now, targetName) {
    if (!was || !now) return null;
    /* `own`, settled by the plugin when the rule was saved, is believed over
       the comparison: a device renamed later keeps its "turned on". */
    var own = typeof rule.own === 'boolean' ? rule.own : hasOwnName(rule, targetName);
    if (rule.cond === 'on' && now.on && !was.on) return own ? rule.name : rule.name + ' turned on';
    if (rule.cond === 'off' && !now.on && was.on) return own ? rule.name : rule.name + ' turned off';
    if (rule.cond === 'change' && (now.on !== was.on || now.ui !== was.ui)) return rule.name + ': ' + deviceText(now);
    return null;
  }
  function judgeVariable(rule, was, value) {
    if (!was) return null;
    return String(value) !== was.val ? rule.name + ' is now ' + value : null;
  }

  /* ── this browser's rules from before 3.47.0 ───────────────────────── */
  function loadLegacy(store) {
    var d = readJson(store === undefined ? storage() : store, LEGACY_KEY, {});
    return {
      rules: (d && Array.isArray(d.rules)) ? d.rules.filter(function (r) { return r && typeof r === 'object'; }) : [],
      active: !(d && d.active === false)
    };
  }
  function clearLegacy(store) {
    var s = store === undefined ? storage() : store;
    try { if (s) { s.removeItem(LEGACY_KEY); s.removeItem('dash_alerts_log'); } return true; }
    catch (e) { return false; }
  }
  /* The old rules as the plugin will take them: {kind, id, cond, name,
     enabled}, no channels (the plugin gives each its default). A rule the
     plugin would refuse is left out and counted, so one bad entry cannot
     stop the rest moving. */
  function migrationRules(legacy) {
    var out = [], skipped = 0, seen = {};
    ((legacy && legacy.rules) || []).forEach(function (r) {
      var kind = r.kind, id = r.id, cond = r.kind === 'variable' ? 'change' : r.cond;
      var ok = (kind === 'device' || kind === 'variable') && typeof id === 'number'
        && isFinite(id) && Math.floor(id) === id && id > 0
        && (kind === 'variable' || cond === 'on' || cond === 'off' || cond === 'change');
      var key = kind + ':' + id + ':' + cond;
      if (!ok || seen[key] || out.length >= RULES_MAX) { skipped++; return; }
      seen[key] = true;
      var name = (typeof r.name === 'string' && r.name.trim()) ? r.name.trim().slice(0, 80)
        : (kind === 'device' ? 'Device ' : 'Variable ') + id;
      out.push({ kind: kind, id: id, cond: cond, name: name, enabled: r.enabled !== false });
    });
    return { rules: out, skipped: skipped };
  }

  /* ── what a channel's state reads as ────────────────────────────────── */
  function channelLine(name, st) {
    var label = name === 'pushover' ? 'Pushover' : name === 'email' ? 'Email' : name;
    if (!st) return label + ': unknown';
    if (st.ready) {
      return label + ': ready' + (name === 'email' && st.source === 'secrets' ? ' (IndigoSecrets address)' : '');
    }
    return label + ': ' + (st.status || 'not set up');
  }
  /* "pushover sent · email failed (no address) · browser". */
  function firingOutcome(f) {
    var bits = [];
    if (f.held) bits.push(String(f.held));
    (f.delivered || []).forEach(function (c) { bits.push(c + ' sent'); });
    (f.failed || []).forEach(function (x) { bits.push(x.channel + ' failed (' + x.reason + ')'); });
    if (f.pending) bits.push('sending…');
    if ((f.channels || []).indexOf('browser') >= 0) bits.push('browser');
    return bits.join(' · ');
  }

  /* ── one announcement across tabs ──────────────────────────────────── */
  var _memFired = {};   // this tab's own record, used when storage is not there
  function claim(key, tab, now, store) {
    var mine = _memFired[key];
    if (mine && now >= mine && now - mine < COOLDOWN_MS) return false;
    var fired = readJson(store, FIRED_KEY, {});
    if (!fired || typeof fired !== 'object' || Array.isArray(fired)) fired = {};
    var last = fired[key];
    if (last && typeof last.t === 'number' && now >= last.t && now - last.t < COOLDOWN_MS) return false;
    fired[key] = { t: now, tab: tab };
    // Keep the record small: nothing older than a day matters.
    Object.keys(fired).forEach(function (k) {
      if (!fired[k] || !(now - fired[k].t < 86400000)) delete fired[k];
    });
    writeJson(store, FIRED_KEY, fired);
    _memFired[key] = now;
    return true;
  }
  /* Still ours a moment later? Two tabs that read the record before either
     wrote it both claim; the last writer wins and the other stands down. No
     record at all (storage refused) means this tab is alone: it is ours. */
  function stillOurs(key, tab, store) {
    var fired = readJson(store, FIRED_KEY, null);
    if (!fired || !fired[key]) return true;
    return fired[key].tab === tab;
  }
  /* May this tab poll? Another tab's fresh beat means no. */
  function mayPoll(tab, now, store, always) {
    var b = readJson(store, BEAT_KEY, null);
    var other = b && b.tab !== tab && typeof b.t === 'number' && now >= b.t && now - b.t < BEAT_STALE_MS;
    if (other && !always) return false;
    // A tab that always polls (Alerts) still beats, so the others stand by.
    if (!other || always) writeJson(store, BEAT_KEY, { tab: tab, t: now });
    return true;
  }

  /* Which of the plugin's firings this browser should raise (pure).
     `reply` is alertRules' {seq, firings, now}; `seen` the shared {seq} or
     null. Returns {raise: [...], seen: newSeq}. With no `seen` yet this
     browser has never polled: it starts from the newest firing and raises
     nothing already past. A server whose numbers went backwards (its list
     was lost) is followed down, again without raising the past. */
  function pickFirings(reply, seen, windowS) {
    var seq = (reply && typeof reply.seq === 'number') ? reply.seq : 0;
    var rows = (reply && Array.isArray(reply.firings)) ? reply.firings : [];
    if (!seen || typeof seen.seq !== 'number' || seq < seen.seq) return { raise: [], seen: seq };
    var nowS = (reply && typeof reply.now === 'number') ? reply.now : Date.now() / 1000;
    var win = windowS || WINDOW_S;
    var raise = rows.filter(function (f) {
      return f && typeof f.seq === 'number' && f.seq > seen.seq
        && (f.channels || []).indexOf('browser') >= 0
        && typeof f.t === 'number' && nowS - f.t <= win;
    }).sort(function (a, b) { return a.seq - b.seq; });
    return { raise: raise, seen: Math.max(seen.seq, seq) };
  }

  /* ── the notification itself ───────────────────────────────────────── */
  var _swReg = null, _swAsked = false;
  function registerWorker() {
    if (_swAsked) return;
    // 3.101.0: the Home page is moving on to this screen's own page; the
    // next page registers it, and a fetch cut off here only logs an error.
    if (root.DASH_HOME_LEAVING) return;
    _swAsked = true;
    try {
      var nav = root.navigator;
      if (nav && 'serviceWorker' in nav) {
        nav.serviceWorker.register('sw.js').then(function (r) { _swReg = r; }).catch(function () {});
      }
    } catch (e) { /* no worker: new Notification() below still works on desktop */ }
  }
  /* 3.96.0: a firing's recording link as a path on this page's own address
     (the link the plugin built may name another address for the phone), or
     null when it is not a link to the Recordings page. */
  function recordingPath(link) {
    if (typeof link !== 'string' || !link) return null;
    var m = /^https?:\/\/[^\/?#]+(\/public\/dashboards\/recordings\.html\?[^#\s]*)$/.exec(link);
    return m ? m[1] : null;
  }

  /* True when a notification was handed to the browser. `url` (optional, a
     path on this address) is opened when the notification is tapped. */
  function notify(title, body, url) {
    var N = root.Notification;
    if (!N || N.permission !== 'granted') return false;
    try {
      var opts = { body: body, icon: 'apple-touch-icon-192.png', tag: title + '|' + body };
      if (url) opts.data = { url: url };
      if (_swReg && _swReg.showNotification) _swReg.showNotification(title, opts);
      else {
        var n = new N(title, opts);
        if (url) n.onclick = function () { try { root.focus(); root.location.href = url; } catch (e) { /* closed */ } };
      }
      return true;
    } catch (e) { return false; }
  }

  /* ── the watcher ───────────────────────────────────────────────────── */
  var _started = null;
  /* watch(opts) polls the plugin's firings. opts:
       message(name, body)  resolves to the plugin's reply (default DashUI.message)
       alwaysPoll   true on alerts.html: poll whatever the other tabs do
       autoTick     false to drive poll() by hand (the tests)
       onFirings(reply)     every reply this tab received
       onRaise(firing)      after this tab has raised a notification
     Returns {stop, poll}. One watcher per page. */
  function watch(opts) {
    var o = opts || {};
    if (_started) return _started;
    var ask = o.message || function (name, body) {
      var ui = root.DashUI;
      if (!ui || typeof ui.message !== 'function') return Promise.reject(new Error('no DashUI'));
      return ui.message(name, body);
    };
    var tab = Math.random().toString(36).slice(2) + Date.now().toString(36);
    var timer = null, stopped = false, wantsBrowser = false, ownSeen = null;

    function raise(f) {
      var key = 'firing:' + f.seq;
      if (!claim(key, tab, Date.now(), storage())) return;
      setTimeout(function () {
        if (!stillOurs(key, tab, storage())) return;
        var cfg = root.INDIGO_CONFIG || {};
        notify(cfg.siteName || 'Dashboards', f.text, recordingPath(f.link));
        if (typeof o.onRaise === 'function') { try { o.onRaise(f); } catch (e) { /* page's problem */ } }
      }, CONFIRM_MS);
    }
    function readSeen(store) { return readJson(store, SEEN_KEY, null) || ownSeen; }
    async function poll() {
      if (stopped || !mayPoll(tab, Date.now(), storage(), !!o.alwaysPoll)) return;
      var seen = readSeen(storage());
      var reply;
      try {
        reply = await ask('alertRules', { firingsSince: (seen && typeof seen.seq === 'number') ? seen.seq : 0 });
      } catch (e) { return; }
      if (!reply || reply.ok === false) return;
      wantsBrowser = (reply.browserRules || 0) > 0;
      if (wantsBrowser) registerWorker();
      // Read again: another tab may have moved it on while we were asking.
      var pick = pickFirings(reply, readSeen(storage()) || seen, reply.browserWindow);
      ownSeen = { seq: pick.seen };
      writeJson(storage(), SEEN_KEY, ownSeen);
      pick.raise.forEach(raise);
      if (typeof o.onFirings === 'function') { try { o.onFirings(reply); } catch (e) { /* page's problem */ } }
    }
    // A timer chain, NOT DashUI.poll: an alert is most useful in a tab you are
    // not looking at, and poll() pauses in a hidden one. Fast while any rule
    // wants the browser, slow otherwise (a rule may be added elsewhere).
    function tick() {
      if (stopped) return;
      Promise.resolve(poll()).catch(function () {}).then(function () {
        if (!stopped) timer = setTimeout(tick, wantsBrowser || o.alwaysPoll ? FAST_MS : SLOW_MS);
      });
    }
    if (o.autoTick !== false) tick();
    _started = {
      stop: function () { stopped = true; if (timer) clearTimeout(timer); _started = null; },
      poll: poll
    };
    return _started;
  }

  /* The hub, room and Energy pages load this file and do nothing more: once
     the page has parsed, the watcher starts itself for a paired browser. A
     guest holds no key, so it raises no alerts. alerts.html starts it itself, with alwaysPoll.
     Only where one can be shown (3.110.0, F-217): a secure page that has the
     permission. On a plain http address it asked every five seconds for alerts
     that no browser would have let it show. The permission is given on the
     Alerts page, maybe while this one is open, so a page that is shown again
     looks again. */
  function autoStart() {
    if (_started) return;
    if (!root.isSecureContext || !root.Notification || root.Notification.permission !== 'granted') return;
    try {
      var cfg = root.INDIGO_CONFIG || {};
      if (!cfg.apiKey) return;
      // dashboard.js declares `class IndigoAPI` at the top level of a classic
      // script: a global binding, but not a property of window.
      var Api = (typeof IndigoAPI === 'function') ? IndigoAPI : root.IndigoAPI;   // eslint-disable-line no-undef
      if (typeof Api !== 'function' || !Api.isConfigured()) return;
      watch({});
    } catch (e) { /* alerts are a nicety: never break the page that carries them */ }
  }

  var API = {
    ruleKey: ruleKey, deviceNow: deviceNow, deviceText: deviceText,
    ruleSummary: ruleSummary, episodeText: episodeText, clockWords: clockWords,
    minutesWords: minutesWords, hoursWords: hoursWords,
    judgeDevice: judgeDevice, judgeVariable: judgeVariable, hasOwnName: hasOwnName,
    loadLegacy: loadLegacy, clearLegacy: clearLegacy, migrationRules: migrationRules,
    channelLine: channelLine, firingOutcome: firingOutcome, pickFirings: pickFirings,
    claim: claim, stillOurs: stillOurs, mayPoll: mayPoll,
    registerWorker: registerWorker, notify: notify, recordingPath: recordingPath,
    watch: watch, autoStart: autoStart,
    LEGACY_KEY: LEGACY_KEY, SEEN_KEY: SEEN_KEY, COOLDOWN_MS: COOLDOWN_MS,
    BEAT_STALE_MS: BEAT_STALE_MS, RULES_MAX: RULES_MAX
  };
  root.DashAlerts = API;
  if (typeof globalThis !== 'undefined') globalThis.DashAlerts = API;

  var d = root.document;
  if (d && typeof d.addEventListener === 'function') {
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', autoStart);
    else setTimeout(autoStart, 0);
    d.addEventListener('visibilitychange', autoStart);
    if (typeof root.addEventListener === 'function') root.addEventListener('pageshow', autoStart);
  }
})(typeof window !== 'undefined' ? window : globalThis);
