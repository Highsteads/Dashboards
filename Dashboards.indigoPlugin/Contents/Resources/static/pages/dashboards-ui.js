/* Filename:    dashboards-ui.js
 * Description: Shared DOM helpers for the dashboard pages. Everything that
 *              touches the DOM lives here; the pure arithmetic stays in
 *              energy-calc.js, which is DOM-free so its tests can drive it.
 * Author:      CliveS & Claude Opus 5 (v1.0); Claude Fable 5 (v1.1); Claude Opus 5.5 (v1.2)
 * Date:        01-01-2027
 * Version:     1.16 (3.122.0: a choice from a list is drawn at once);
 *              1.15 (3.115.0: a wall panel closes Find and any sheet left open
 *              before its clock, and its clock is the house's; whyWords, one set of words for a question that
 *              failed, and arrive, which brings a reader to the row the
 *              address names);
 *              1.13 (3.109.0: the frame is dashboards-nav.js's, so the glass
 *              tab bar, the header's Menu and the fixed bar's growth are gone,
 *              and liveness tells the frame how the readings stand);
 *              1.12 (3.106.1: liveness takes a limit that may change); 1.11 (a wall panel goes back to the page this screen opens on);
 *              1.10 (whose device is this: the question and the Menu page's row);
 *              1.9 (wall-panel mode: wake lock, back to Home when idle, night clock);
 *              1.8 (the header's Menu: one slim row on a phone);
 *              1.7 (the look: current or glass, and the glass tab bar);
 *              1.6 (noteStillWanted: the plugin takes stills only of the
 *              cameras a page reports it is showing); 1.5 (liveness: the top bar's "live" turns amber when the
 *              data stops); 1.4 (the MJPEG bandwidth probe is gone with MJPEG); 1.3 (swapImage:
 *              camera frames cross-fade instead of cutting);
 *              1.2 (tap guard: a scroll touch never presses a tile, and only
 *              tiles that do something flash)
 */

(function (root) {
  'use strict';

  var doc = root.document;

  /* ── small DOM helpers (moved out of energy.html) ── */

  function cssVar(name, fallback) {
    if (!doc) return fallback;
    var v = getComputedStyle(doc.documentElement).getPropertyValue(name).trim();
    return v || fallback || '';
  }

  /* HTML-escape for text AND attributes (v3.25.0). Pages each carried their
     own, and most escaped via textContent -> innerHTML, which leaves quote
     marks alone, so a name with a double quote in it broke any attribute it
     was placed in. One version, escaping all five characters that matter. */
  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
  }

  /* A name whose value would let somebody in: a password, a key, a token, a
     pairing code, or Indigo's own wording of one (passkey.ui). The plugin holds
     the same rule for the lists it sends (mains_mixin._mains_is_secret), and the
     tests read both over the one list in tests/lib/secret_names.json. */
  var SECRET_NAME = /key(\.ui)?$|password|passwd|passphrase|passcode|secret|token|credential|cookie|authorization|api_?key|private_?key|pin_?code|qr_?code/i;
  /* The shorter words, only as whole words at the end: mqttPass, userPin2 and
     doorCode, but not bypass, pinMode, errorCode or postCode. */
  var SECRET_END = new RegExp('(?:^|[^a-z])(?:(?:pwd|psw|pswd|pass|psk)\\d*|pin(?:_?(?:number|no))?_?\\d*' +
    '|(?:user|lock|unlock|door|gate|alarm|access|entry|master|setup|pair|pairing|homekit|security' +
    '|keypad|action|last|entered)_?codes?_?\\d*)(?:\\.ui)?$');
  function isSecretName(name) {
    var n = String(name);
    return SECRET_NAME.test(n) || SECRET_END.test(
      n.replace(/([a-z0-9])(?=[A-Z])/g, '$1_').replace(/([A-Z])(?=[A-Z][a-z])/g, '$1_').toLowerCase());
  }

  /* The same text with no login in any address it holds: name:password@ goes,
     and password=, token= and their like lose their value. The plugin's own
     rule is dash_secrets.no_logins, and the tests hold both to one list. */
  var END = '\\x00-\\x20"\'<>';
  var VALUE = '(?:\'[^\']*\'|"[^"]*"|["\']?[^&' + END + ']+?(?=$|[&' + END + ']|_[a-z]+=))';
  var LOGIN_IN_ADDRESS = new RegExp('\\b([a-z][a-z0-9+.-]{0,30}://)(?:[^/?#' + END + ']{0,500}@' +
    '|[^/?#:@\\[' + END + ']{0,100}:(?![0-9]*(?:[/?#' + END + ']|$))[^' + END + ']{0,500}@)', 'gi');
  var LOGIN_IN_PATH = new RegExp('(rtsps?://[^' + END + ']{0,500}?/[^/:?@' + END + ']{1,64}:)[^/?' + END + ']+', 'gi');
  var PASSWORD_NAMED = new RegExp('((?:password|passwd|passwort|passphrase|passcode|pwd|psw|loginpas|secret|token|api[_-]?key)=' +
    '|auth(?:basic)?=(?=[^&' + END + ']{8}))' + VALUE, 'gi');
  var PASS_NAMED = new RegExp('((?:^|[^a-z])(?:pass|pw)=)' + VALUE, 'gi');      // no look-behind: an older iPad cannot read one
  var KEY_ASKED = new RegExp('([?&]key=)' + VALUE, 'gi');                      // in an address, never a plain "key=" in a text
  function noLogins(text) {
    return text.replace(LOGIN_IN_ADDRESS, '$1').replace(LOGIN_IN_PATH, '$1****')
      .replace(PASSWORD_NAMED, '$1****').replace(PASS_NAMED, '$1****').replace(KEY_ASKED, '$1****');
  }

  /* A whole record as text, for the pages' full record. A plugin may keep a
     password in a device's settings or its readings, and a page is a thing
     people hold up, photograph and paste into a forum. Such a field is named,
     so the reader knows it is set, and its value is not shown. An empty one, or
     a plain yes or no, gives nothing away and stays. */
  function recordText(record) {
    return JSON.stringify(record, function (name, value) {
      var bare = value == null || value === '' || typeof value === 'boolean';
      // A device's main reading is sent again as displayStateValRaw and displayStateValUi.
      var hidden = isSecretName(name) || /^displayStateVal/.test(name) && isSecretName(this.displayStateId || '');
      return !bare && hidden ? 'not shown here' : typeof value === 'string' ? noLogins(value) : value;
    }, 2);
  }

  /* "Show the full record" (3.110.0). The list that the pages share leaves out
     a device's settings, so when somebody looks the device is read for itself.
     `dev`, what the list has of it, is what shows when it does not come. */
  function wholeRecord(box, api, dev) {
    var mine = box._wanted = {};
    return Promise.resolve(api.getDevice(dev.id)).then(function (d) {
      if (!d || d.id !== dev.id) throw new Error('not that device');
      if (box._wanted === mine) box.textContent = recordText(d);
    }).catch(function () {
      if (box._wanted === mine) box.textContent = recordText(dev) + '\n\nThis is without its settings: the house did not send them.';
    });
  }

  /* A time from the Indigo server, as epoch milliseconds (3.73.4). Indigo
     sends "2026-11-25T23:12:32" and its plugins "2026-11-25 23:12:32": the
     server's own wall clock with no zone. Date.parse reads that in the
     BROWSER's zone, so from a phone in Sydney every age was eleven hours
     out, every radiator read as not heard for hours and the hub's energy
     card went "Not live". config.js now carries the server's zone name
     (serverTz) and its offset now (serverUtcOffsetMin); the zone is used
     where the browser knows it, so a time from the other side of a clock
     change is right too. With neither (an older plugin) the browser's own
     reading stands, as before. A time that names its zone is left alone.
     Returns NaN for anything that is not a time. */
  var _zoneFmt = {};
  function zoneOffsetMin(zone, utcMs) {
    try {
      var f = _zoneFmt[zone] || (_zoneFmt[zone] = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      var p = {};
      f.formatToParts(new Date(utcMs)).forEach(function (x) { p[x.type] = x.value; });
      var wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
      return Math.round((wall - Math.floor(utcMs / 1000) * 1000) / 60000);
    } catch (e) { return null; }
  }
  function serverTime(v, nowMs) {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return v;
    var s = String(v).trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(s);
    if (!m) return Date.parse(s);
    var cfg = root.INDIGO_CONFIG || {};
    var wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    var off = null;
    if (cfg.serverTz && typeof Intl !== 'undefined') {
      off = zoneOffsetMin(cfg.serverTz, wall);
      if (off != null) off = zoneOffsetMin(cfg.serverTz, wall - off * 60000);
    }
    if (off == null && typeof cfg.serverUtcOffsetMin === 'number' && isFinite(cfg.serverUtcOffsetMin)) {
      off = cfg.serverUtcOffsetMin;
    }
    if (off == null) return Date.parse(s.replace(' ', 'T'));
    var at = wall - off * 60000;
    /* The hour the clocks go back happens twice. A time in it that would be
       still to come, but has already been once, is the first one. Without
       this an age read "just now" for about an hour. */
    var now = typeof nowMs === 'number' && nowMs > 1e11 ? nowMs : Date.now();
    if (at > now + 60000 && cfg.serverTz && typeof Intl !== 'undefined') {
      var was = zoneOffsetMin(cfg.serverTz, at - 3 * 3600000);
      var first = was == null ? at : wall - was * 60000;
      if (first < at && first <= now + 60000 && zoneOffsetMin(cfg.serverTz, first) === was) return first;
    }
    return at;
  }

  /* The house's wall clock: its date and the minute of its day (3.73.13).
     The Timeline took "today" and "now" from the device in the reader's
     hand, so a phone in another time zone was shown a day the house had not
     reached, headed Today. Same zone source as serverTime. known is false
     when the plugin has not said what zone it is in, and the device's own
     clock is used. */
  function serverNow(nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var cfg = root.INDIGO_CONFIG || {};
    var off = null;
    if (cfg.serverTz && typeof Intl !== 'undefined') off = zoneOffsetMin(cfg.serverTz, now);
    if (off == null && typeof cfg.serverUtcOffsetMin === 'number' && isFinite(cfg.serverUtcOffsetMin)) {
      off = cfg.serverUtcOffsetMin;
    }
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var d = new Date(now);
    if (off == null) {
      return { ymd: d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()),
               min: d.getHours() * 60 + d.getMinutes(), known: false };
    }
    d = new Date(now + off * 60000);
    return { ymd: d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()),
             min: d.getUTCHours() * 60 + d.getUTCMinutes(), known: true };
  }

  /* A Date whose getHours, getDate and toLocale... read the HOUSE's wall
     clock, for a time that is to be read out (F-198). Only for words: never
     take it from Date.now(). With no zone from the plugin it is the instant
     itself, read on the device's clock as before. */
  function houseDate(ms) {
    if (!isFinite(ms)) return new Date(NaN);
    var p = serverNow(ms), real = new Date(ms);
    if (!p.known) return real;
    var y = p.ymd.split('-').map(Number);
    return new Date(y[0], y[1] - 1, y[2], Math.floor(p.min / 60), p.min % 60, real.getSeconds());
  }

  /* Whether to ask for weather.json. With no weather key there is none, and
     config.js says so (forecast: false). A key may be entered while a page
     stands open on a wall, so then it is looked for once an hour. */
  var lookedMs = Date.now();
  function wantsForecast() {
    if ((root.INDIGO_CONFIG || {}).forecast !== false) return true;
    if (Date.now() - lookedMs < 3600000) return false;
    lookedMs = Date.now();
    return true;
  }

  /* What a fetch is given so that it ends by itself after `ms`: a request that
     is never answered would otherwise be waited for without end (F-010). */
  function giveUp(ms) {
    return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
  }

  /* ---- a page that draws itself anew at every reading ------------------- */
  /* draw(box, html) puts `html` in `box`. True when it did.
     - The same words again make no new parts. Eight changes elsewhere in the
       house built What's on, of 600 parts, more than twice over (F-202).
     - Unless a switch or a slider no longer stands as it was drawn, or a press
       was made since: what a press painted has to give way to what the house
       says, however late the house says it.
     - Nothing is drawn under a finger or a held mouse button: the part that
       was pressed had gone before it was let go, and the press with it.
     - The keyboard keeps its place (F-203). */
  var DRAW_HELD_MS = 10000, DRAW_CLICK_MS = 300, DRAW_AFTER_MS = 15000;
  function draw(box, html) {
    var d = box._dashDraw || (box._dashDraw = drawWatch(box)), now = Date.now();
    if (now < d.held && d.held - now <= DRAW_HELD_MS) return false;     // longer: the clock was put back
    if (html === d.html && box.firstChild === d.first && !d.pressed && asDrawn(box)) return false;
    var back = placeOf(box, box.ownerDocument && box.ownerDocument.activeElement);
    box.innerHTML = html;
    d.html = html;
    d.first = box.firstChild;
    if (now - d.pressed > DRAW_AFTER_MS) d.pressed = 0;
    var el = back && back();
    if (el) el.focus({ preventScroll: true });
    return true;
  }
  function asDrawn(box) {
    var all = box.querySelectorAll('input');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (/^(checkbox|radio)$/.test(e.type) ? e.checked !== e.defaultChecked : e.value !== e.defaultValue) return false;
    }
    return true;
  }
  function drawWatch(box) {
    var d = { html: null, first: null, held: 0, pressed: 0 };
    if (!box.addEventListener || !box.ownerDocument) return d;
    box.addEventListener('pointerdown', function () { d.held = Date.now() + DRAW_HELD_MS; }, true);
    // Let go anywhere on the page. The click itself comes a moment later.
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      box.ownerDocument.addEventListener(ev, function () {
        if (d.held) { d.pressed = Date.now(); d.held = d.pressed + DRAW_CLICK_MS; }
      }, true);
    });
    ['click', 'input', 'change'].forEach(function (ev) {
      // A choice from a list is over when it changes: the list may have kept the finger's going up to itself.
      box.addEventListener(ev, function (e) { d.pressed = Date.now(); if (ev === 'click' || (ev === 'change' && e.target.tagName === 'SELECT')) d.held = 0; }, true);
    });
    return d;
  }
  /* A function that finds the same control in `box` once it has been drawn
     again. By what the control does, since its words change with the device. */
  var PLACES = 'a[href],button,input,select,textarea,summary,[tabindex]';
  var PLACE_BY = ['type', 'id', 'data-id', 'data-details-id', 'data-dsh-act-key', 'href', 'onclick'];
  function does(e) { return e.tagName + PLACE_BY.map(function (a) { return '\n' + (e.getAttribute(a) || ''); }).join(''); }
  function placeOf(box, el) {
    if (!el || el === box || !box.contains || !box.contains(el)) return null;
    function all() { return Array.prototype.slice.call(box.querySelectorAll(PLACES)); }
    var at = all().indexOf(el), same = does(el);
    return function () {
      var now = all();
      return now[at] && does(now[at]) === same ? now[at] : now.filter(function (e) { return does(e) === same; })[0] || null;
    };
  }

  /* A drawing can put another control under a finger that is on its way: the
     house's answer takes the place of the list the last page left, a lamp comes
     on by itself and adds a row, a sentence grows by a line. The plus of one
     room was then the plus of another, and "All off" was "All on" (3.110.0).
     A finger needs about half a second from seeing a thing to touching it. So a
     press that comes down within that of a drawing, on a control which that
     drawing put there or turned the other way round, is dropped. One that was
     down already does what it saw, and a key is not aimed. A page draws itself
     inside drawing(); IndigoAPI.observeAll does that by itself. */
  var AIM_MS = 500, AIM_AT = 'button,input,a[href],summary', AIM_BY = ['aria-checked', 'data-want', 'data-group-intent', 'data-title', 'data-action', 'data-open', 'data-door-intent'];
  var moves = [], isDrawing = false;
  function aims(e) {
    var row = e.closest && e.closest('[data-dsh-act-key]');
    return does(e) + AIM_BY.map(function (a) { return '\n' + (e.getAttribute(a) || ''); }).join('') + (row ? '\n' + row.getAttribute('data-dsh-act-key') : '') + (e.classList && e.classList.contains('on') ? '\non' : '');
  }
  function standing() {
    return Array.prototype.map.call(root.document.querySelectorAll(AIM_AT), function (e) {
      var r = e.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), x2: Math.round(r.right), y2: Math.round(r.bottom), does: aims(e) };
    });
  }
  function drawing(draw) {
    if (isDrawing || !root.document || !root.document.querySelectorAll) return draw();
    var was = standing();
    isDrawing = true;
    try { return draw(); }
    finally {
      isDrawing = false;
      var is = standing(), now = Date.now();
      moves = moves.filter(function (m) { return Math.abs(now - m.at) < AIM_MS; });
      if (JSON.stringify(was) !== JSON.stringify(is)) moves.push({ at: now, was: was, is: is });
    }
  }
  /* p: when and where the finger came down. A browser gives a tap that lands
     just beside a button to that button, so it is the click's own target that
     is asked about, and a control counts as having stood there when it was
     within a finger's reach of the place, or was hardly moved. */
  var AIM_NEAR = 16;
  function aimed(target, p) {
    var e = target && target.closest && target.closest(AIM_AT);
    if (!e || !moves.length) return true;
    var me = aims(e), mine = function (i) { return i.does === me; };
    return !moves.some(function (m) {
      if (Math.abs(p.at - m.at) >= AIM_MS || !m.is.some(mine)) return false;    // either way: a clock can be put back
      return !m.was.filter(mine).some(function (w) {
        return (p.x >= w.x - AIM_NEAR && p.x <= w.x2 + AIM_NEAR && p.y >= w.y - AIM_NEAR && p.y <= w.y2 + AIM_NEAR)
          || m.is.filter(mine).some(function (i) { return Math.abs(i.x - w.x) < AIM_NEAR && Math.abs(i.y - w.y) < AIM_NEAR; });
      });
    });
  }

  /* The sentence at the head of a page changes with the house, and a line more
     or less of it moves everything below. So once the house has answered, its
     place is never made lower than it has been, until the window has another
     width. free: it has not answered yet. */
  function steady(box, free) {
    if (!box || !box.style) return;
    function turned() { if (box._wide !== root.innerWidth) { box._wide = root.innerWidth; box.style.minHeight = ''; } }
    if (box._wide === undefined && root.addEventListener) root.addEventListener('resize', turned);
    turned();
    if (free) box.style.minHeight = '';
    else if (box.offsetHeight) box.style.minHeight = Math.max(parseFloat(box.style.minHeight) || 0, box.offsetHeight) + 'px';
  }

  /* What a camera saw, as every page says it: Home, Night check and Recordings. */
  var SAW = { person: 'somebody', vehicle: 'a vehicle' };
  function sawWords(kind) { return SAW[kind] || ''; }

  /* When the figures on a page were worked out, by the house's clock: "4:38pm"
     and "6pm", with its day when that is not today, and its year when it is another one. */
  function asAt(ms) {
    var d = houseDate(ms), h = d.getHours();
    return (d.toDateString() === houseDate(Date.now()).toDateString() ? ''
      : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + yearTail(d.getFullYear()) + ' ') +
      ((h % 12) || 12) + (d.getMinutes() ? ':' + ('0' + d.getMinutes()).slice(-2) : '') + (h < 12 ? 'am' : 'pm');
  }

  /* Where the history of a device is drawn, and of one of its states: '' for a
     guest, whose link does not open History, so that no page offers it. */
  function historyHref(id, state) {
    if (!Number(id) || (root.INDIGO_CONFIG || {}).guestToken) return '';
    return 'timeline.html?view=chart&device=' + Number(id) + (state ? '&state=' + encodeURIComponent(state) : '');
  }

  /* ' 2026' when that year is not the house's current one, else ''. For a
     date read out without its year (F-199). */
  function yearTail(year, nowMs) {
    return Number(year) === houseDate(nowMs == null ? Date.now() : nowMs).getFullYear() ? '' : ' ' + year;
  }

  /* What the Flux controller is doing, while it holds the inverter (3.74.0,
     with SigenEnergyManager 5.148.0, which sends status.flux). The manager's
     own decision reads "self consumption" all through a Flux charge or
     sale, so a page that quoted it called a 2am grid charge "the solar is
     charging it". One answer for every page: null when Flux is not in
     charge (or the manager is older and sends no flux block), else the
     words for a chip (label), a sentence (doing) and the chip's colour. */
  var FLUX_DOING = {
    charge:       { label: 'Charging from the grid', doing: 'Charging from the grid on the cheap rate', cls: 'warn' },
    'export':     { label: 'Selling to the grid',    doing: 'Selling to the grid at the peak rate',     cls: 'ok' },
    hold:         { label: 'Holding its charge',     doing: 'Holding its charge',                       cls: '' },
    supply_house: { label: 'Running the house',      doing: 'Running the house from the battery',       cls: 'ok' }
  };
  function fluxDoing(status) {
    var f = status && status.flux;
    if (!f || f.owns !== true) return null;
    var known = FLUX_DOING[String(f.mode || '')];
    if (!known) return null;
    return { label: known.label, doing: known.doing, cls: known.cls, status: String(f.status || '') };
  }

  /* How long a window or door has been open (3.74.0). Indigo cannot say:
     its one "last changed" time moves on any state write. The plugin
     records each opening itself and sends {id: epoch} with every change
     poll (dashboard.js hands it to noteOpenSince with the server's clock).
     openFor(id) is the time open in ms, or null when the plugin did not see
     it open (it started with the window already open). Worked out from the
     server's clock at the reply plus this device's time since, so a phone
     whose clock is wrong still gets the right length. */
  var _openSince = { map: {}, serverNow: 0, at: 0 };
  function noteOpenSince(map, serverNowS, nowMs) {
    if (!map || typeof map !== 'object') return;
    _openSince = { map: map, serverNow: Number(serverNowS) || 0, at: nowMs == null ? Date.now() : nowMs };
  }
  function openFor(id, nowMs) {
    var since = Number(_openSince.map[String(id)]);
    if (!(since > 0) || !(_openSince.serverNow > 0)) return null;
    var now = nowMs == null ? Date.now() : nowMs;
    return Math.max(0, (_openSince.serverNow - since) * 1000 + (now - _openSince.at));
  }
  /* "open for 40 minutes", or just "open" when the length is not known. */
  function openWords(id, nowMs) {
    var ms = openFor(id, nowMs);
    return ms == null ? 'open' : 'open for ' + ago(ms, { words: true });
  }

  /* How long ago, said ONE way (v3.28.0). Five page-local copies disagreed:
     some rounded (1 h 40 m read "2h ago" on a room page) and some rounded
     down (the same age read "1h ago" on Heating). Now every figure rounds
     DOWN, so an age never claims more time than has passed.
       ago(iso or Date string)          -> "just now" | "12m ago" | "3h ago" | "2d ago"
       ago(ageMs)                       -> the same, from an age in milliseconds
       ago(x, {words: true})            -> "45 seconds" | "5 minutes" | "2 hours"
       ago(bad, {bad: "—"})             -> what to show for a value that is not a time
                                           (default: the value itself, or "") */
  function ago(when, opts) {
    var o = opts || {};
    var now = (o.now != null) ? o.now : Date.now();
    var ms;
    if (typeof when === 'number') {
      ms = when;
    } else {
      var t = serverTime(when, now);
      if (isNaN(t)) return (o.bad != null) ? o.bad : (when ? String(when) : '');
      ms = now - t;
    }
    if (!(ms >= 0)) ms = 0;
    var sec = Math.floor(ms / 1000), min = Math.floor(sec / 60), hr = Math.floor(min / 60);
    if (o.words) {
      var plural = function (n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); };
      if (sec < 90) return plural(sec, 'second');
      if (min < 60) return plural(min, 'minute');
      return plural(hr, 'hour');
    }
    if (min < 1) return 'just now';
    if (min < 60) return min + 'm ago';
    if (hr < 24) return hr + 'h ago';
    return Math.floor(hr / 24) + 'd ago';
  }

  /* A temperature as text, one way everywhere: halves go away from nought,
     and there is no "-0". null for no reading, so each caller keeps its own
     dash. toFixed(1) on its own said 17.4 where the floor plan said 17.5. */
  function deg(v, places) {
    if (v == null || v === '' || !isFinite(v)) return null;
    var p = places == null ? 1 : places, k = Math.pow(10, p);
    var r = Math.round(Math.abs(+v) * k + 1e-6) / k;
    return (v < 0 && r !== 0 ? '-' : '') + r.toFixed(p);
  }

  function reducedMotion() {
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Swap a camera picture for its next frame WITHOUT the cut (v1.3).
     The next frame is decoded off-screen first, so the tile is never blank
     while it downloads, then laid over the old one and faded in. When the
     fade ends the base image takes the new frame and the overlay goes, so at
     rest there is only ever one <img> per tile. Reduced motion, or a parent
     that cannot hold an overlay, gets the plain swap.

     Returns a promise of true (swapped), false (skipped: a fade is still
     running, the tile has gone, or the page is hidden), and rejects when the
     frame will not load, so the caller can fall back to another address. */
  var XFADE_MS = 280;
  function swapImage(img, src) {
    return new Promise(function (resolve, reject) {
      if (!img || !img.isConnected || img._xfading) { resolve(false); return; }
      var next = new root.Image();
      if (img.crossOrigin) next.crossOrigin = img.crossOrigin;
      next.onerror = function () { reject(new Error('frame failed')); };
      next.onload = function () {
        if (!img.isConnected) { resolve(false); return; }
        var parent = img.parentElement;
        var style = root.getComputedStyle && parent ? root.getComputedStyle(parent) : null;
        var canOverlay = parent && style && style.position !== 'static';
        if (reducedMotion() || !canOverlay || !img.getAttribute('src')) {
          img.src = src; resolve(true); return;
        }
        img._xfading = true;
        var top = doc.createElement('img');
        top.alt = '';
        top.setAttribute('aria-hidden', 'true');
        top.className = 'dash-xfade';
        top.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:' +
          (root.getComputedStyle(img).objectFit || 'cover') + ';opacity:0;pointer-events:none;' +
          'transition:opacity ' + XFADE_MS + 'ms ease;';
        top.src = next.src;
        // Straight after the picture, so badges and buttons drawn later in
        // the tile stay on top of the fade.
        if (img.insertAdjacentElement) img.insertAdjacentElement('afterend', top);
        else parent.appendChild(top);
        var finished = false;
        var finish = function () {
          if (finished) return;
          finished = true;
          img.src = src;
          // One frame later, so the base has painted the new picture before
          // the overlay leaves — otherwise the old frame blinks back.
          // A page that is showing but not being painted (a covered window,
          // an embedded pane) never gets the frame callback. The fade then
          // never ended, _xfading stayed set, and every later frame for that
          // tile was skipped for as long as the page was open (3.73.12). So
          // the timer below ends it if the frame callback has not.
          var ended = false;
          var end = function () {
            if (ended) return;
            ended = true;
            if (top.parentNode) top.parentNode.removeChild(top);
            img._xfading = false;
            resolve(true);
          };
          root.requestAnimationFrame(end);
          root.setTimeout(end, 120);
        };
        top.addEventListener('transitionend', finish);
        root.setTimeout(finish, XFADE_MS + 150);   // a hidden tab never fires transitionend
        root.requestAnimationFrame(function () {
          root.requestAnimationFrame(function () { top.style.opacity = '1'; });
        });
      };
      next.src = src;
    });
  }

  /* ---- charts that change rather than rebuild (v3.38.0) ----------------
     Every chart on these pages was destroyed and drawn again on each
     refresh, so bars regrew from nothing and lines redrew from the left
     every few minutes. chartRender keeps the chart and hands it the new
     figures, so each bar or point eases from where it was to where it is.
     A chart whose shape changed (a different type or number of series) is
     rebuilt, since there is nothing to ease between. One motion for every
     chart: 650 ms, easing out, and none at all with reduced motion. */
  var CHART_MS = 650;
  function chartAnimation() {
    return reducedMotion() ? false : { duration: CHART_MS, easing: 'easeOutQuart' };
  }
  /* Every chart writes in the page's own type, at the smallest of the six sizes. */
  function chartType(C) {
    if (!C.defaults || !C.defaults.font) return;
    C.defaults.font.size = 12;
    C.defaults.font.family = cssVar('--font-ui', 'system-ui, sans-serif');
    C.defaults.color = cssVar('--text-2');
  }
  function chartRender(canvas, config) {
    var C = root.Chart;
    if (!C || !canvas || !config) return null;
    config.options = config.options || {};
    if (config.options.animation === undefined) config.options.animation = chartAnimation();
    chartType(C);
    var old = C.getChart ? C.getChart(canvas) : null;
    var ds = (config.data && config.data.datasets) || [];
    if (old && old.config.type === config.type && old.data.datasets.length === ds.length) {
      old.data.labels = config.data.labels;
      ds.forEach(function (d, i) {
        var o = old.data.datasets[i];
        Object.keys(d).forEach(function (k) { o[k] = d[k]; });
      });
      old.options = config.options;
      old.update();
      return old;
    }
    if (old) old.destroy();
    return new C(canvas, config);
  }

  /* Headline numbers update immediately. Custom graphical apply callbacks may tween.
     `format` exists because the power figures switch unit at 1 kW and again at
     10 kW (DashCalc.fmtKw), which the prefix/suffix/decimals form cannot say.
     `apply` lets a caller drive something that is not text — the battery ring
     tweens its stroke-dashoffset through the same easing.
     Each tween stamps a generation on the element so a second update arriving
     mid-flight cancels the first instead of two loops fighting over it. */
  function tweenNumber(el, target, opts) {
    if (!el) return;
    opts = opts || {};
    var dur = opts.duration || 600;
    var decimals = opts.decimals || 0;
    var prefix = opts.prefix || '';
    var suffix = opts.suffix || '';
    var apply = opts.apply || function (e, v) {
      if (opts.format) e.textContent = opts.format(v);
      else e.textContent = prefix + v.toFixed(decimals) + suffix;
    };

    var from = parseFloat(el.dataset._val);
    if (isNaN(from)) from = (target === null || target === undefined || isNaN(target)) ? 0 : Number(target);
    var to = (target === null || target === undefined || isNaN(target)) ? 0 : Number(target);
    el.dataset._val = String(to);

    var gen = String((parseInt(el.dataset._gen || '0', 10) + 1) % 100000);
    el.dataset._gen = gen;

    if (!opts.apply || reducedMotion() || Math.abs(to - from) < 0.005 || !root.requestAnimationFrame) {
      apply(el, to);
      return;
    }
    var t0 = root.performance ? performance.now() : 0;
    function step(t) {
      if (el.dataset._gen !== gen) return;          // superseded
      var p = Math.min(1, (t - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      apply(el, from + (to - from) * eased);
      if (p < 1) root.requestAnimationFrame(step);
    }
    root.requestAnimationFrame(step);
  }

  /* ── the sets of panels ──────────────────────────────────────────────
     Their colours by the inverter's own order (West, East, South, Garage), and
     the order they are heaped in, the biggest at the foot, so that the shape
     stays the same as the day turns. */
  var STRING_COLOURS = ['var(--roof-west)', 'var(--roof-east)', 'var(--roof-south)', 'var(--roof-garage)'];  /* W E S G */
  var STRING_STACK_ORDER = [2, 1, 0, 3];                              /* S E W G */

  /* ── how are we reaching the server? ─────────────────────────────────
     The camera work needs this. Live video (WebRTC) signals on the plugin's
     own port and streams from go2rtc's, neither of which the Indigo
     reflector fronts — so over the reflector a live tile cannot work at all,
     and over Tailscale it works but costs mobile data.

     This is the honest trigger for cutting the cameras down: it is the link
     itself, known the moment the page loads. Presence would only be a proxy
     for it, and a wrong one when you are at home on a poor signal or away on
     someone else's wifi.

       'home'      RFC1918 or loopback — the LAN. Everything is cheap.
       'vpn'       Tailscale's CGNAT range. Streams reachable but expensive.
       'reflector' the Indigo reflector (*.indigodomo.net) or a public IPv4
                   address. The video ports are not reachable at all.
       Any other NAME reads 'home' and is then measured (measuredClass). */
  function linkClass() {
    /* The SERVER's verdict wins (v2.96.1): a changedSince reply that carried
       via:"reflector" was seen arriving through the reflector, whatever the
       address bar says. Only ever downgrades. */
    if (root.__DASH_VIA === 'reflector') return 'reflector';
    var h = (root.location && root.location.hostname) || '';
    // An IPv6 literal arrives from location.hostname wrapped in brackets, so a
    // bare '::1' comparison could never match what a browser actually reports.
    var v6 = h.replace(/^\[|\]$/g, '').toLowerCase();
    if (h === 'localhost' || v6 === '::1' || /\.local$/i.test(h)) return 'home';
    // Tailscale MagicDNS (<host>.<tailnet>.ts.net) is a NAME, not an address,
    // so the IPv4 test below fell through and classified it 'reflector' —
    // which switches live streaming off entirely. The tailnet routes arbitrary
    // ports perfectly well, so it belongs with the CGNAT range as 'vpn'.
    if (/\.ts\.net$/i.test(h)) return 'vpn';
    // IPv6 unique-local (fc00::/7) is the v6 equivalent of a private range.
    if (/^f[cd][0-9a-f]{2}:/.test(v6)) return 'home';
    // The Indigo reflector is the one NAME known to be remote. Any other name
    // (indigo.lan, a home.arpa entry, a router's local DNS) was classed as the
    // reflector too, which switched live video off for everyone who reaches
    // Indigo by a local hostname. A name now counts as 'home' and has to
    // SURVIVE measuredClass's round-trip probe, and the server's via verdict
    // above still catches real reflector traffic whatever the name.
    if (/(^|\.)indigodomo\.net$/i.test(h)) return 'reflector';
    var m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return h ? 'home' : 'reflector';
    var a = +m[1], b = +m[2];
    if (a === 127) return 'home';
    if (a === 10) return 'home';
    if (a === 192 && b === 168) return 'home';
    if (a === 172 && b >= 16 && b <= 31) return 'home';
    if (a === 100 && b >= 64 && b <= 127) return 'vpn';   // Tailscale CGNAT
    return 'reflector';
  }
  /* ---- how fast is this link, really? ---------------------------------
     A HOSTNAME CANNOT ANSWER THIS, and assuming it could is what made
     "the cameras stop when I'm away" survive three attempts at fixing it.

     A LAN address reached over a VPN subnet route is byte-identical to
     being on the LAN. A tailnet with a subnet router advertising, say,
     192.168.1.0/24 lets a phone on mobile data open the bookmarked
     http://192.168.1.10:8176/ through the tunnel while location.hostname
     still reads 192.168.1.10 — the page concluded
     'home', opened six live MJPEG streams and pushed 5.5 MB/s (44 Mbit/s)
     down a mobile connection, which is what actually stalled the tiles.

     So measure the round trip instead. The result is cached for the session
     so pages do not re-probe on every navigation.

     THE THRESHOLD WAS ORIGINALLY 20 ms AND THAT WAS WRONG. It came from the
     assumption that "a LAN fetch is single-digit milliseconds", which is true
     of a wired Mac and NOT of a phone on wi-fi — the client that actually
     matters here. Measured on CliveS's iPhone, from the page footer:

         home wi-fi, no VPN     21 ms      <- the real "home" case
         home wi-fi over VPN   116 ms
         5G over VPN           245 ms

     So he missed being classified as home BY ONE MILLISECOND, on his own
     network, and never got live video anywhere — the symptom was silent
     because falling back to stills looks like a deliberate choice.

     50 ms sits at the geometric mean of the two nearest readings (21 and 116),
     giving a 2.4x margin below and 2.3x above. The remote readings cannot
     realistically come down to meet it: 116 ms was a tunnel between two
     devices in the SAME BUILDING, so any genuinely remote path is worse. It is
     also kinder to anyone whose wi-fi is slower than his, which a 20 ms bar
     would have shut out of live video entirely. */
  var RTT_HOME_MS   = 50;     /* above this, treat the link as remote */
  var RTT_PROBE_KEY = 'dash_link_rtt';

  /* The verdict used to be cached for the WHOLE browser session, which meant a
     device that changed network kept the old answer until the tab was closed.
     CliveS hit exactly that: he turned wi-fi off, moved to mobile data, and the
     page went on behaving as though it were at home. So the cache now expires,
     and a page can drop it deliberately when it has reason to think the network
     moved — see forgetRtt() and the visibility handler in cameras.html. Long
     enough that ordinary navigation between pages does not re-probe; short
     enough that picking the phone up somewhere else gets a fresh answer. */
  var RTT_CACHE_MS = 60000;

  function _cachedRtt() {
    try {
      var raw = sessionStorage.getItem(RTT_PROBE_KEY);
      if (raw === null) return null;
      var v = JSON.parse(raw);
      if (!v || typeof v.ms !== 'number') return null;
      if (Date.now() - v.at > RTT_CACHE_MS) return null;
      return v.ms;
    } catch (e) { return null; }
  }

  /* Throw the cached verdict away, so the next measuredClass() really measures. */
  function forgetRtt() {
    try { sessionStorage.removeItem(RTT_PROBE_KEY); } catch (e) {}
  }

  /* FASTEST of three small same-origin fetches.

     It was the median until v2.95.0, and the median measures the wrong thing.
     Latency noise is one-sided: a sleeping wi-fi radio, a busy CPU or a
     retried frame can only ever make a request arrive LATER, and nothing can
     make one arrive sooner than the path allows. So the quickest sample is the
     honest reading of the link, and the median mostly reports how noisy the
     DEVICE is.

     That distinction cost CliveS his camera mosaic. A phone and a laptop sat
     on the same LAN, feet apart, and the phone was classed remote: iOS parks
     the wi-fi radio between requests, so a phone pays a wake-up on samples a
     laptop never pays, and two slow samples out of three are enough to drag
     the median over a 50 ms bar. The floor of the three was always well under
     it. Taking the minimum keeps the bar strict rather than loosening it — a
     genuinely remote link cannot produce a sub-50 ms sample at all, however
     many times it is asked. */
  /* Guard on the FUNCTION, never on its return value: performance.now() is
     falsy at exactly 0, and the old `performance.now() ? ... : Date.now()`
     form then took the start from one clock and the end from the other. */
  var _now = function () {
    return (root.performance && performance.now) ? performance.now() : Date.now();
  };

  function probeRtt() {
    var cached = _cachedRtt();
    if (cached !== null) return Promise.resolve(cached);
    // The plugin's liveness stamp, about 150 bytes, not the 5 KB settings
    // file (F-023). Three samples still, and the best of them counts.
    var url = 'changed.stamp';
    var runs = [];
    var chain = Promise.resolve();
    for (var i = 0; i < 3; i++) {
      chain = chain.then(function () {
        var t0 = _now();
        return fetch(url + '?rtt=' + Date.now() + Math.random(), { cache: 'no-store', signal: giveUp(4000) })
          .then(function () {
            var t1 = _now();
            runs.push(t1 - t0);
          })
          .catch(function () { runs.push(9999); });
      });
    }
    return chain.then(function () {
      // Math.min over the samples. A failed fetch pushed 9999, so a probe that
      // could not reach the server at all still reads as remote.
      var best = runs.length ? Math.min.apply(null, runs) : 9999;
      try {
        sessionStorage.setItem(RTT_PROBE_KEY,
          JSON.stringify({ ms: Math.round(best), at: Date.now() }));
      } catch (e) {}
      return best;
    });
  }

  /* The class to actually act on. Resolves to the address-based answer,
     except that a 'home' verdict must SURVIVE the measurement — a slow link
     wearing a LAN address is remote, whatever the address says. Never
     upgrades: a genuinely remote address is not made local by a fast probe. */
  function measuredClass() {
    var addr = linkClass();
    if (addr !== 'home') return Promise.resolve(addr);
    return probeRtt().then(function (ms) {
      return ms <= RTT_HOME_MS ? 'home' : 'vpn';
    });
  }

  /* The bandwidth probe that sized live MJPEG tiles (probeBandwidth,
     streamBudget, v2.97.0-v3.35.0) went with the MJPEG streams in v3.36.0:
     live video is WebRTC, which drops frames on a thin link instead of
     queueing behind them, and a page decides by link class alone. */

  /* ---- tap guard + press feedback (v3.24.0) ----------------------------
     Two faults on a phone, one cause: the pages reacted to a finger LANDING
     rather than to a tap.
       1. A tile that switches something could fire when a finger only
          brushed it on the way down the page. A short drag, or the touch
          that stops a page still gliding, can still arrive as a click.
       2. Every tile flashed the instant it was touched (v2.97.0 marked it on
          pointerdown), reading tiles included, so scrolling lit the page up
          and looked like a string of presses.
     So a click from a finger is now thrown away, before any page handler
     sees it, when the finger travelled more than TAP_SLOP_PX, when anything
     scrolled while it was down, or when the page was still gliding from a
     swipe as it landed. The flash now marks a tap that got through, on an
     element that actually does something. Mouse and keyboard clicks are
     never judged: neither of them can be a scroll.
     The CSS :active shrink on tiles is switched off on touch screens for
     the same reason — it cannot tell a tap from a scroll either. */
  var TAP_SLOP_PX      = 10;    // about the browsers' own touch slop
  var SCROLL_SETTLE_MS = 250;   // a touch this soon after a glide is stopping it
  var PRESS_SEL = '.fav-tile, .home-cam, button';
  /* Tiles that look like buttons but do nothing when pressed: a reading, a
     door already moving or in an unknown state, a lock with nothing to do,
     and anything the action veil has already taken over. */
  var INERT_SEL = '.fav-reading, .fav-tile.off-line, .fav-door-opening, .fav-door-closing, ' +
                  '.fav-door-moving, .fav-door-unknown, .fav-door-unlocked, ' +
                  '.dsh-act-sending, .dsh-act-working, [aria-disabled="true"], :disabled';
  /* Controls whose clicks are not taps on a tile: typing and sliders. */
  var FIELD_SEL = 'textarea, select, input:not([type="checkbox"]):not([type="radio"])' +
                  ':not([type="button"]):not([type="submit"])';
  /* Everything whose :active rule moves, dims or brightens it. On a touch
     screen those rules fire under a scrolling finger too, so there the
     confirmed-tap flash stands in for all of them. (A few small buttons also
     change colour on :active; that part is left alone, since only the page
     knows what colour to go back to.) */
  var TOUCH_TILE_SEL = '.fav-tile, .home-cam, .cam-btn';

  /* The decision on its own, so a test can drive it without a DOM.
     p = { travel, scrolledWhileDown, downAt, glideAt } — glideAt is when the
     last scroll that followed a swipe happened (-Infinity if none). */
  function isScrollTouch(p) {
    if (!p) return false;
    if (p.travel > TAP_SLOP_PX) return true;
    if (p.scrolledWhileDown) return true;
    return (p.downAt - p.glideAt) < SCROLL_SETTLE_MS;
  }

  /* Does pressing this element do anything? A button or link does unless it
     is marked inert; any other element only when it carries a handler or
     calls itself a button. "It has a pointer cursor" is not enough — the
     hub's insights card has one and does nothing. */
  function isActionable(el) {
    if (!el || typeof el.matches !== 'function') return false;
    try { if (el.matches(INERT_SEL)) return false; } catch (e) { return false; }
    var tag = el.tagName;
    if (tag === 'BUTTON') return true;
    if (tag === 'A') return el.hasAttribute('href');
    return el.hasAttribute('onclick') || el.getAttribute('role') === 'button';
  }

  function pressFeedback() {
    var d = root.document;
    // Presentation only, and it runs on load in every context this file is
    // pulled into — including a contract test's fake window. Anything missing
    // means "not a real page": say nothing and do nothing.
    if (!d || root.__dashPressWired
        || typeof d.addEventListener !== 'function'
        || typeof d.createElement !== 'function' || !d.head) return;
    root.__dashPressWired = true;
    var st = d.createElement('style');
    st.textContent =
      'html{-webkit-tap-highlight-color:transparent}' +
      '.dash-pressed{transform:scale(.96)!important;' +
      '' +
      'filter:brightness(1.12);transition:transform .06s ease-out!important}' +
      '@media (hover: none){' + TOUCH_TILE_SEL.split(', ').map(function (s) {
        return s + ':active';
      }).join(',') + '{transform:none!important;filter:none!important;opacity:1!important}}' +
      '@media (prefers-reduced-motion: reduce){.dash-pressed{transform:none!important}}';
    d.head.appendChild(st);

    var press = null;            // the finger currently down, if any
    var swiped = false;          // the last press ended in a scroll
    var glideAt = -Infinity;     // last scroll that belongs to that swipe
    var CAP = { passive: true, capture: true };

    d.addEventListener('pointerdown', function (ev) {
      if (!ev || (ev.pointerType !== 'touch' && ev.pointerType !== 'pen')) { press = null; return; }
      press = { x: ev.clientX, y: ev.clientY, travel: 0, scrolledWhileDown: false,
                downAt: Date.now(), glideAt: swiped ? glideAt : -Infinity };
    }, CAP);
    d.addEventListener('pointermove', function (ev) {
      if (!press || !ev) return;
      var dx = ev.clientX - press.x, dy = ev.clientY - press.y;
      press.travel = Math.max(press.travel, Math.sqrt(dx * dx + dy * dy));
    }, CAP);
    d.addEventListener('pointercancel', function () {
      // The browser took the gesture for a scroll. No click should follow,
      // and if one does it is not a tap.
      // swiped carries the verdict to the next press; the cancelled press
      // itself is dropped, or a keyboard click in the next five seconds would
      // be judged against it and cancelled.
      press = null;
      swiped = true;
    }, CAP);
    d.addEventListener('pointerup', function () {
      if (press && (press.scrolledWhileDown || press.travel > TAP_SLOP_PX)) swiped = true;
      else if (press) swiped = false;
    }, CAP);
    d.addEventListener('scroll', function () {
      glideAt = Date.now();
      if (press) { press.scrolledWhileDown = true; swiped = true; }
    }, CAP);

    // Registered before the flash, and in the capture phase, so a rejected
    // click never reaches a page handler, an inline onclick or a link.
    d.addEventListener('click', function (ev) {
      var p = press;
      press = null;
      if (!p || !ev || !ev.target) return;               // mouse, keyboard, or no press seen
      if (ev.detail === 0) return;                        // keyboard / assistive click: never judged
      if (Date.now() - p.downAt > 5000) return;           // stale — not this click
      if (ev.target.closest && ev.target.closest(FIELD_SEL)) return;
      if (!isScrollTouch(p)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, { capture: true });

    // A press on a control that a drawing has only just put there (drawing()).
    // A slider's knob is under the finger at once, so it is put back.
    var down = null, late = null;
    d.addEventListener('pointerdown', function (ev) {
      down = ev ? { at: Date.now(), x: ev.clientX, y: ev.clientY } : null;
      late = down && ev.target && ev.target.type === 'range' && !aimed(ev.target, down) ? { el: ev.target, was: ev.target.value } : null;
    }, CAP);
    ['input', 'change'].forEach(function (name) {
      d.addEventListener(name, function (ev) {
        if (!late || !ev || ev.target !== late.el) return;
        ev.stopImmediatePropagation();
        if (name === 'change') { late.el.value = late.was; late = null; }
      }, { capture: true });
    });
    d.addEventListener('click', function (ev) {
      var p = down;
      down = null;
      if (!p || !ev || ev.detail === 0 || Date.now() - p.at > 5000 || aimed(ev.target, p)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, { capture: true });

    // One timer PER ELEMENT: a single shared one meant a second tap within
    // 220 ms cancelled the first tile's clear, leaving it shrunk until pressed
    // again.
    d.addEventListener('click', function (ev) {
      var el = ev && ev.target && ev.target.closest && ev.target.closest(PRESS_SEL);
      if (!isActionable(el)) return;
      el.classList.add('dash-pressed');
      clearTimeout(el.__dashPressT);
      el.__dashPressT = setTimeout(function () { el.classList.remove('dash-pressed'); }, 220);
    }, CAP);
  }
  if (root.document && typeof root.document.addEventListener === 'function') {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', pressFeedback);
    } else { pressFeedback(); }
  }


  /* ---- idle guard (v2.96.1) ------------------------------------------
     A page left open on a table keeps polling for ever. On the LAN that is
     nobody's problem; through the Indigo reflector every still is carried by
     Indigo's own servers, and Indigo Domotics wrote to say so. So a page on
     that route stops its pictures after idleMs with nothing touched, and one
     tap starts them again. Returns {isIdle, stop}. */
  function idleGuard(idleMs, onIdle, onResume) {
    var doc = root.document, last = Date.now(), idle = false;
    function touch() {
      last = Date.now();
      if (idle) { idle = false; try { onResume && onResume(); } catch (e) { /* page's problem */ } }
    }
    if (doc) {
      ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(function (ev) {
        doc.addEventListener(ev, touch, { passive: true });
      });
      doc.addEventListener('visibilitychange', function () { if (!doc.hidden) touch(); });
    }
    var every = Math.max(250, Math.min(15000, idleMs / 4));
    var timer = setInterval(function () {
      if (!idle && Date.now() - last >= idleMs) { idle = true; try { onIdle && onIdle(); } catch (e) { /* ditto */ } }
    }, every);
    return { isIdle: function () { return idle; }, stop: function () { clearInterval(timer); } };
  }

  /* The dashboards' LAN address for a page, from config.js — what a
     reflector-origin page offers the reader as the way home. '' if unknown. */
  function lanUrl(page) {
    var c = root.INDIGO_CONFIG || {};
    var b = String(c.lanURL || c.baseURL || '').replace(/\/$/, '');
    if (!b || /^https?:\/\/(127\.|localhost)/i.test(b)) return '';
    return b + '/public/dashboards/' + (page || 'index.html');
  }


  /* ── Waiting for work the server moved off its dispatch path ──────────────
   * Dashboards 3.19.0 stopped doing slow work inside a /message/ handler,
   * because that handler runs on the path IWS serves everything else from —
   * timelineDay took 1707 ms and systemHealth 262 ms, and every one of those
   * milliseconds stalled every other dashboard in the house.
   *
   * The server now answers in about a sixth of a second either way, and at once
   * when asked again: with the data, or with 503 and {"pending": true} meaning
   * a worker is building it. The first view of a slow page therefore ALWAYS
   * lands on pending, so a page that treats it as an error shows one. Poll
   * until it is ready.
   *
   * Anything that is not a pending reply — a 400, a 500, a network failure —
   * comes straight back. Retrying a bad date for ever would be worse than the
   * stall this replaced.
   */
  /* ---- message: ONE way for a page to call this plugin (v3.28.0) -------
     Every page used to carry its own "check the gate, add the Bearer, POST"
     helper — about fifteen copies, only a few with a timeout, one or two
     retrying a pending reply. The gate is what stops a request landing on a
     restarting plugin and wedging the whole web server for five minutes, so
     it belongs in one place that cannot be forgotten.

     message(name, body, opts) POSTs /message/<plugin>/<name>/ and resolves to
     the parsed JSON reply. It:
       - refuses while the plugin is restarting (DashGate says "down"),
         asking again before every retry;
       - gives up after opts.timeoutMs (12 s), body included;
       - on 503 + {pending: true} waits opts.everyMs (400 ms twice, then a
         second) and asks again, for up to opts.pendingMs (30 s), calling
         opts.onWait(body) once;
       - rejects with an Error whose message is the server's own `error`
         text when it gave one, carrying .status, .body and .auth (401/403).
     A page that needs the raw status can read err.status. */
  var MSG_BASE = '/message/com.clives.indigoplugin.dashboards/';
  function msgError(text, status, body) {
    var e = new Error(text);
    e.status = status || 0;
    e.body = body || null;
    e.auth = status === 401 || status === 403;
    return e;
  }
  async function message(name, body, opts) {
    var o = opts || {};
    var cfg = root.INDIGO_CONFIG || {};
    var key = cfg.apiKey || '';
    if (!key) { var nk = msgError('this device has no API key', 0, null); nk.sent = false; throw nk; }
    var deadline = Date.now() + (o.pendingMs || 30000);
    var onWait = o.onWait, waits = 0;
    for (;;) {
      // The gate is asked before EVERY post, retries included (review
      // 02-10-2026): a plugin that starts stopping while a pending reply is
      // being waited out must not be sent another /message/ call. DashGate
      // memoises its stamp fetch, so this costs nothing on a healthy plugin.
      if (root.DashGate && typeof root.DashGate.check === 'function'
          && await root.DashGate.check() === 'down') {
        var gd = msgError(typeof root.DashGate.downWords === 'function'
                       ? root.DashGate.downWords() : 'the Dashboards plugin is restarting', 0, null);
        gd.sent = false;
        throw gd;
      }
      // ONE deadline covers the headers AND the body (review 02-10-2026): the
      // timer used to stop when the headers arrived, so a reply that stalled
      // part-way through its body left the call, and any poll waiting on it,
      // hanging for good. Racing each await against `expired` holds even where
      // aborting the request does not interrupt a body already being read.
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timedOut = false, expire = null;
      var expired = new Promise(function (res, rej) { expire = rej; });
      expired.catch(function () { /* raced below */ });
      var timer = setTimeout(function () {
        timedOut = true;
        if (ctrl) ctrl.abort();
        expire(new Error('timed out'));
      }, o.timeoutMs || 12000);
      var r, data = null;
      try {
        try {
          var req = root.fetch(MSG_BASE + name + '/', {
            method: 'POST',
            headers: Object.assign({ 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
              root.DashDevice ? root.DashDevice.headers() : {}),
            body: JSON.stringify(body || {}),
            keepalive: o.keepalive === true,     // a press that must go though the page is left (3.110.0)
            signal: ctrl ? ctrl.signal : undefined
          });
          Promise.resolve(req).catch(function () { /* raced below */ });
          r = await Promise.race([req, expired]);
        } catch (e) {
          throw msgError(timedOut || (e && e.name === 'AbortError')
                         ? 'no answer from the plugin (timed out)'
                         : 'network error: ' + ((e && e.message) || e), 0, null);
        }
        try {
          var parse = r.json();
          Promise.resolve(parse).catch(function () { /* raced below */ });
          data = await Promise.race([parse, expired]);
        } catch (e) {
          if (timedOut || (e && e.name === 'AbortError')) {
            throw msgError('the plugin\'s answer stopped part-way (timed out)', 0, null);
          }
          data = null;                     // not JSON: judged on the status below
        }
      } finally {
        clearTimeout(timer);
      }
      if (r.status === 503 && data && data.pending) {
        if (Date.now() >= deadline) throw msgError(data.error || 'still not ready', 503, data);
        if (typeof onWait === 'function') { try { onWait(data); } catch (e) { /* page's problem */ } onWait = null; }
        var gap = o.everyMs || (waits++ < 2 ? 400 : 1000);
        await new Promise(function (res) { setTimeout(res, gap); });
        continue;
      }
      if (!r.ok) throw msgError((data && data.error) || ('HTTP ' + r.status), r.status, data);
      return data;
    }
  }

  /* ---- poll: one polling loop for every page (v3.28.0) ----------------
     Eight pages polled with a bare setInterval: they carried on in a
     background tab, where nobody can see the answer, and a slow reply could
     be overtaken by the next tick so requests stacked up — which matters
     most over the reflector. poll(fn, ms) runs fn now and every ms, but
     skips a tick while the tab is hidden or while the last run (a promise)
     has not settled, and runs at once when the tab comes back. Returns
     {stop, run}. Pass {immediate: false} to wait for the first tick, and
     {backAfterMs: n} for a long answer that a tab shown again within n ms of
     the last one need not fetch anew. */
  var AGAIN_MS = 30000;
  function poll(fn, ms, opts) {
    var o = opts || {};
    var doc = root.document;
    var busy = false, stopped = false, soon = 0, answered = 0;
    function run() {
      if (stopped || busy || (doc && doc.hidden)) return;
      busy = true;
      var p;
      try { p = fn(); } catch (e) { busy = false; return; }
      Promise.resolve(p).catch(function () { /* the page reports its own */ })
        .then(function (got) {
          busy = false;
          answered = got === false ? 0 : Date.now();
          // false: nothing came. Asked again in half a minute, not at the next
          // round: Savings, opened while the plugin restarted, said so for a
          // quarter of an hour after it was back (3.109.0).
          clearTimeout(soon);
          if (got === false && ms > AGAIN_MS) soon = setTimeout(run, AGAIN_MS);
        });
    }
    function onVisible() { if (doc && !doc.hidden && !(Date.now() - answered < (o.backAfterMs || 0))) run(); }
    if (o.immediate !== false) run();
    var timer = setInterval(run, ms);
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', onVisible);
    }
    return {
      run: run,
      stop: function () {
        stopped = true;
        clearInterval(timer);
        clearTimeout(soon);
        if (doc && typeof doc.removeEventListener === 'function') {
          doc.removeEventListener('visibilitychange', onVisible);
        }
      }
    };
  }

  /* ---- whyWords: why a question to the house failed (3.115.0) ----------
     To stand after a colon, or with a capital and a full stop of the caller's
     own: the plugin's own words where it gave some, never "HTTP 503" or the
     browser's English. Takes what message() and IndigoAPI reject with. A bare
     503 is Indigo's own answer for a plugin that is not up: the gate's words
     for it (dashboards-gate.js) are said here too. */
  function whyWords(err) {
    var said = String((err && err.message) || '').replace(/[.\s]+$/, '');
    var status = err && err.status;
    // the reflector refused, not the key: its own words say where to go
    if (isReflectorRefusal(err) && err.body && err.body.error) return String(err.body.error).replace(/[.\s]+$/, '');
    if (keyRefused(err)) return "the house refused this device's key";
    if (status === 503 && (!said || /^HTTP \d/.test(said))) return 'the Dashboards plugin is restarting';
    var ours = said && (err.sent === false || (status && !/^HTTP \d/.test(said)));
    return ours ? said : 'the house did not answer';
  }

  /* A key that is no longer good. Asking again will not help, so a page with
     nothing to show says SIGN_IN in place of when it asks next. */
  function keyRefused(err) {
    return !!err && !isReflectorRefusal(err) && !!(err.auth || err.status === 401 || err.status === 403);
  }
  var SIGN_IN = 'Open <a class="d-link" href="menu.html#screen">This screen</a> to sign this device in again.';

  /* What a page says of itself when the last question failed and it still shows
     an earlier answer: "The house has not answered since 4:56pm. This is what it
     said then." Where the house gave a reason, the reason and the time: the time
     alone when the page has said the reason already. */
  function oldWords(err, atMs, nowMs, said) {
    var why = whyWords(err), at = root.DashNav ? root.DashNav.clockWords(atMs, nowMs) : '';
    if (!said && /did not answer$/.test(why)) return 'The house has not answered since ' + at + '. This is what it said then.';
    return (said ? '' : why.charAt(0).toUpperCase() + why.slice(1) + '. ') + 'This is what it said ' + (/^(\d|noon|midnight)/.test(at) ? 'at ' : 'on ') + at + '.';
  }

  /* ---- arrive: the thing an address points at (3.115.0) ----------------
     room.html?room=Kitchen#d-123 (a device) and scenes.html#a-456 (a scene).
     The row is the one marked data-d="123" or data-d="a-456"; one that stands
     for several scenes has them all, with spaces between. It is waited
     for, as a page draws it only when the house has answered; the folds it is
     in are opened; it is brought to the middle, given the keyboard and ringed
     until the next press or four seconds, through any redraw in that time. A
     press or a turn of the wheel before it is there gives up. Call it once; it hears later changes of
     the address itself. */
  var ARRIVE_WAIT_MS = 20000, ARRIVE_MARK_MS = 4000;
  var arriving = null, arriveListening = false;
  function arrive() {
    if (!arriveListening && root.addEventListener) {
      arriveListening = true;
      root.addEventListener('hashchange', arrive);
    }
    if (arriving) arriving();
    var m = /^#([da])-(\d+)$/.exec((root.location && root.location.hash) || '');
    if (!m || !doc || !doc.querySelector) return;
    var sel = '[data-d~="' + (m[1] === 'a' ? 'a-' : '') + m[2] + '"]';
    var row = null, watch = null;
    var timer = setTimeout(end, ARRIVE_WAIT_MS);
    arriving = end;
    function end() {
      clearTimeout(timer);
      if (watch) watch.disconnect();
      doc.removeEventListener('pointerdown', end, true);
      doc.removeEventListener('keydown', end, true);
      doc.removeEventListener('wheel', gone, true);
      if (row) row.classList.remove('d-arrived');
      arriving = null;
    }
    /* Somebody reads on without waiting for it: the page is theirs. Once the row is there, a wheel takes nothing away. */
    function gone() { if (!row) end(); }
    function look() {
      if (arriving !== end) return;
      var el = doc.querySelector(sel);
      if (!el) return;
      for (var up = el.parentElement; up; up = up.parentElement) {
        if (up.tagName === 'DETAILS' && !up.open) up.open = true;
      }
      if (el === row && el.classList.contains('d-arrived')) return;
      var first = !row;
      row = el;
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.classList.add('d-arrived');
      if (first) {
        el.scrollIntoView({ block: 'center' });
        clearTimeout(timer);
        timer = setTimeout(end, ARRIVE_MARK_MS);
      }
      el.focus({ preventScroll: true });
    }
    doc.addEventListener('pointerdown', end, true);
    doc.addEventListener('keydown', end, true);
    doc.addEventListener('wheel', gone, { capture: true, passive: true });
    if (root.MutationObserver) {
      watch = new root.MutationObserver(look);
      watch.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open', 'data-d'] });
    }
    look();
  }

  /* ---- authStrikes: when a refusal means the key is really wrong -------
     A single 401/403 used to wipe the stored key on six pages and send the
     reader back to pairing. One transient refusal (an IWS restart, a proxy
     hiccup) was enough, and re-pairing away from home needs a setup link, so
     somebody out of the house was locked out until they got back. The hub had
     already moved to three strikes; this is that counter, shared.

       var auth = DashUI.authStrikes();
       indigo.onAuthFailure(auth.fail);           // each 401/403
       ... onOk: function () { auth.ok(); }       // each successful poll

     THREE CONSECUTIVE refusals trip it (a success in between starts again).
     A 403 whose body says reason "reflector_blocked" is not a bad key at all:
     the server was told to refuse the reflector. It is shown as that refusal
     and never counted, so a phone on the reflector keeps its key for the
     day it is back on the home network.
     opts: limit (3), onTrip() (default: forget the key, go to the hub),
           onRefused(err) (default: a banner naming the home address). */
  var REFLECTOR_REFUSED = 'reflector_blocked';
  function isReflectorRefusal(err) {
    if (!err) return false;
    if (err.reason === REFLECTOR_REFUSED) return true;
    var b = err.body;
    return !!(b && typeof b === 'object' && b.reason === REFLECTOR_REFUSED);
  }
  function showRefusal(err) {
    var d = root.document;
    if (!d || typeof d.getElementById !== 'function' || !d.body) return;
    if (d.getElementById('dash-refusal')) return;
    var lan = (err && err.body && err.body.lanURL) || lanUrl(
      ((root.location && root.location.pathname) || '').split('/').pop() || 'index.html');
    var el = d.createElement('div');
    el.id = 'dash-refusal';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'margin:8px auto;max-width:900px;padding:10px 14px;border-radius:var(--r-control);' +
      'background:var(--warn-tint);color:var(--text);font-size:var(--t-body);line-height:1.45';
    el.innerHTML = 'This server does not answer the dashboards over the Indigo reflector, ' +
      'so what is shown here will not update.' +
      (lan ? ' At home, or with the VPN connected, use <a href="' + esc(lan) + '">' + esc(lan) + '</a>.' : '');
    d.body.insertBefore(el, d.body.firstChild);
  }
  function authStrikes(opts) {
    var o = opts || {};
    var limit = o.limit || 3;
    var fails = 0;
    // One refused POLL is one strike (3.73.6). A poll re-reads every changed
    // device at once, and each refused read came here on its own, so a single
    // poll with three of them wiped the stored key. Refusals within
    // STRIKE_GAP_MS of the last one counted are the same poll.
    var STRIKE_GAP_MS = 1500;
    var clock = typeof o.now === 'function' ? o.now : function () { return Date.now(); };
    var lastStrike = -Infinity;
    function trip() {
      if (typeof o.onTrip === 'function') { o.onTrip(); return; }
      /* global IndigoAPI */
      var C = (typeof IndigoAPI === 'function') ? IndigoAPI : root.IndigoAPI;
      try { if (root.DashPair) root.DashPair.keep(); } catch (e) { /* Home it is */ }       // and back here, once it is paired again
      try { if (C && typeof C.clearConfig === 'function') C.clearConfig(); } catch (e) { /* storage blocked */ }
      try { root.sessionStorage.setItem('dash_key_refused', '1'); } catch (e) { /* storage blocked: the form says nothing of it */ }
      if (root.location) root.location.href = 'index.html';
    }
    return {
      /* Returns what it decided: 'refused', 'counted' or 'tripped'. */
      fail: function (err) {
        if (isReflectorRefusal(err)) {
          try { (typeof o.onRefused === 'function' ? o.onRefused : showRefusal)(err); } catch (e) { /* presentation */ }
          return 'refused';
        }
        var at = clock();
        if (at - lastStrike < STRIKE_GAP_MS) return 'counted';
        lastStrike = at;
        fails += 1;
        if (fails < limit) return 'counted';
        fails = 0;
        trip();
        return 'tripped';
      },
      ok: function () { fails = 0; lastStrike = -Infinity; },
      count: function () { return fails; }
    };
  }

  /* ---- cameraStills: where this install's camera pictures are ----------
     The snapshot poller used to write cam-<host>.jpg straight into /public,
     and config.js (also anonymous) named the pattern, so anyone who could
     reach the web server could watch every camera. The stills now live in a
     folder named by a per-install secret, and only the Bearer-authenticated
     cameraStills action says what it is. ONE ask per page, shared by every
     caller. Resolves to {imagePattern, thumbPattern} or null — and null
     means "show no picture", never "guess the old public name". A failure is
     not remembered, so a page can ask again later.

     A guest's device holds no key and is never told that folder. It asks the
     plugin's own port, at home only, which hands it each picture itself; the
     patterns then carry that port's address and the guest's mark. */
  function guestMark() {
    var c = root.INDIGO_CONFIG || {};
    return !c.apiKey && c.guestToken ? String(c.guestToken) : '';
  }
  function guestStills(mark) {
    // The reflector does not carry that port.
    if (!root.fetch || !root.location || linkClass() === 'reflector') return Promise.resolve(null);
    var base = root.location.protocol + '//' + root.location.hostname + ':' + ((root.CAMERA_CONFIG || {}).proxyPort || 8177);
    var ctrl = root.AbortController ? new root.AbortController() : null;
    var timer = ctrl ? root.setTimeout(function () { ctrl.abort(); }, 20000) : null;
    var done = function () { if (timer) root.clearTimeout(timer); };
    var full = function (p) { return typeof p === 'string' && p ? base + p + '&token=' + encodeURIComponent(mark) : p; };
    return Promise.resolve(root.fetch(base + '/guest/cameraStills', { cache: 'no-store', headers: { 'X-Guest-Token': mark }, signal: ctrl ? ctrl.signal : undefined }))
      .then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); })
      .then(function (d) { done(); return d && { ok: d.ok, imagePattern: full(d.imagePattern), thumbPattern: full(d.thumbPattern) }; },
            function (e) { done(); throw e; });
  }
  var _stillsAsk = null, _stillsNo = false;
  /* The last ask was turned away: this device's key or guest link is no good. */
  function stillsRefused() { return _stillsNo; }
  /* The next cameraStills() asks the house again, whatever it said last. */
  function forgetStills() { _stillsAsk = null; }
  function cameraStills() {
    if (_stillsAsk) return _stillsAsk;
    var mark = guestMark();
    _stillsNo = false;
    var p = (mark ? guestStills(mark) : message('cameraStills', {}, { pendingMs: 20000 })).then(function (d) {
      if (!d || d.ok === false || typeof d.imagePattern !== 'string' || !d.imagePattern
          || d.imagePattern.indexOf('{host}') < 0) return null;
      var thumb = (typeof d.thumbPattern === 'string' && d.thumbPattern.indexOf('{host}') >= 0)
        ? d.thumbPattern : d.imagePattern;
      return { imagePattern: d.imagePattern, thumbPattern: thumb };
    }, function (e) {
      _stillsNo = !!e && e.status === 401;
      return null;
    });
    _stillsAsk = p;
    p.then(function (v) { if (!v && _stillsAsk === p) _stillsAsk = null; });
    return p;
  }
  /* The picture for one host from a pattern. Relative to the page, as the
     hub and room pages always resolved it (they live in /public/dashboards/).
     '' when there is no pattern. */
  function stillUrl(pattern, host) {
    if (!pattern) return '';
    return String(pattern).split('{host}').join(String(host));
  }
  /* How often a page polls a still, by link: the hub's rule, shared with the
     room page. The reflector is carried by Indigo's own servers, so it is
     asked five times less often and pauses when nobody touches the page. */
  function stillPollMs(link) {
    return link === 'home' ? 2000 : link === 'reflector' ? 15000 : 3000;
  }
  /* Fetch one still for an <img> only if it has changed, then cross-fade it
     in. The Cameras page's rule, shared with the hub strip and the room
     tiles, which used to add a ?_t= cache-buster and download the whole
     picture every tick. With If-Modified-Since, IWS answers a picture that
     has not changed (an offline camera, a paused poller) with a 304 of about
     53 bytes, which matters most on the metered reflector.

     The Last-Modified it holds is kept per address on the <img>, so moving
     from the thumbnail to the full picture starts afresh. Resolves 'same'
     (304), true (swapped in) or false (skipped: busy, hidden, mid-fade);
     rejects with .status set when the server answered with an error (404 is
     "no such picture", so the caller can fall back to the full size), or
     with no status when the request failed. */
  var STILL_FETCH_TIMEOUT_MS = 10000;
  function refreshStill(img, url, opts) {
    opts = opts || {};
    if (!img || !url) return Promise.resolve(false);
    // Bookkeeping for the plugin (3.48.0); it must never cost the picture.
    try { noteStillWanted(url); } catch (e) { /* the next still tries again */ }
    if (img._stillBusy) return Promise.resolve(false);
    var f = opts.fetch || root.fetch;
    if (!f) return Promise.reject(new Error('no fetch'));
    if (img._stillUrl !== url) { img._stillUrl = url; img._stillMod = null; }
    var headers = img._stillMod ? { 'If-Modified-Since': img._stillMod } : {};
    var ctrl = root.AbortController ? new root.AbortController() : null;
    var timer = ctrl ? root.setTimeout(function () { ctrl.abort(); }, STILL_FETCH_TIMEOUT_MS) : null;
    img._stillBusy = true;
    var done = function () { img._stillBusy = false; if (timer) root.clearTimeout(timer); };
    // no-store so the browser cannot answer from its own cache and hide the
    // 304; the conditional header is the caching.
    return Promise.resolve(f(url, { cache: 'no-store', headers: headers, signal: ctrl ? ctrl.signal : undefined }))
      .then(function (r) {
        if (r.status === 304) return 'same';
        if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
        var mod = r.headers && r.headers.get ? r.headers.get('Last-Modified') : null;
        return r.blob().then(function (blob) {
          var obj = root.URL.createObjectURL(blob);
          var adopt = function (ok) {
            if (ok) {
              // The previous picture's blob goes only once the new one shows.
              if (img._stillObj && img._stillObj !== obj) root.URL.revokeObjectURL(img._stillObj);
              img._stillObj = obj;
              if (mod) img._stillMod = mod;
            } else {
              root.URL.revokeObjectURL(obj);
            }
            return ok;
          };
          return swapImage(img, obj).then(adopt, function (err) { adopt(false); throw err; });
        });
      })
      .then(function (v) { done(); return v; }, function (err) { done(); throw err; });
  }

  /* ---- which cameras this page is showing (3.48.0) ----------------------
     The plugin used to take a still of every camera every 2 s around the
     clock, whether or not any page was open. Each still opens a fresh video
     connection to the camera, so that was five connections a second for
     pictures nobody saw. It now takes stills only of the cameras a page says
     it is showing, and gives the rest an occasional health check.

     The stills are plain files the web server hands out, so the plugin never
     sees them being read. Instead, everything that fetches a still calls
     noteStillWanted (refreshStill does it for the hub and room pages, the
     Cameras page calls it from its own fetch), and this reports the hosts
     with watchCameras: at once when a camera is new to the report, so its
     first fresh picture is not ten seconds away, then every WATCH_PING_MS.
     A host not fetched for WATCH_FORGET_MS drops out of the report, and a
     hidden tab fetches nothing and reports nothing, so the plugin lets
     those cameras go idle by itself. */
  var WATCH_PING_MS = 10000, WATCH_FORGET_MS = 15000, WATCH_SOON_MS = 250;
  var _watchSeen = {};          // host -> when a still for it was last fetched
  var _watchSent = {};          // hosts named in the last report
  var _watchTimer = null, _watchSoon = null, _watchBusy = false, _watchFailed = false;
  /* The camera host a still's address is for: cam-<host>.jpg or
     cam-<host>-thumb.jpg, the names the plugin writes. null otherwise. */
  function stillHost(url) {
    var m = /(?:^|\/)cam-(.+?)(?:-thumb)?\.jpg(?:[?#].*)?$/.exec(String(url || ''));
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function watchedHosts(now) {
    return Object.keys(_watchSeen)
      .filter(function (h) { return now - _watchSeen[h] <= WATCH_FORGET_MS; })
      .sort();
  }
  function reportWatching() {
    if (_watchSoon) { clearTimeout(_watchSoon); _watchSoon = null; }
    // The port that hands a guest its pictures sees each one being asked for.
    if (guestMark()) return Promise.resolve(false);
    if (_watchBusy || (doc && doc.hidden)) return Promise.resolve(false);
    var hosts = watchedHosts(Date.now());
    if (!hosts.length) return Promise.resolve(false);
    _watchBusy = true;
    var sent = {};
    hosts.forEach(function (h) { sent[h] = true; });
    return message('watchCameras', { hosts: hosts }, { timeoutMs: 8000 })
      .then(function () { _watchSent = sent; return true; },
            function () { return false; })   // an older plugin, a restart, a refused key: the next ping tries again,
      .then(function (ok) {                  // and nothing before it, or it was asked four times a second
        _watchBusy = false;
        _watchFailed = !ok;
        if (!ok) return ok;
        // A camera that turned up while this was in flight is not in it.
        if (watchedHosts(Date.now()).some(function (h) { return !_watchSent[h]; })) {
          _watchSoon = setTimeout(reportWatching, WATCH_SOON_MS);
        }
        return ok;
      });
  }
  /* Say that this page is showing a camera's still. Takes the still's
     address or the bare host. */
  function noteStillWanted(urlOrHost) {
    var s = String(urlOrHost || '');
    var host = s.indexOf('.jpg') >= 0 ? stillHost(s) : s;
    if (!host) return;
    _watchSeen[host] = Date.now();
    if (!_watchTimer) _watchTimer = setInterval(reportWatching, WATCH_PING_MS);
    if (!_watchSent[host] && !_watchSoon && !_watchBusy && !_watchFailed) {
      _watchSoon = setTimeout(reportWatching, WATCH_SOON_MS);
    }
  }

  /* ---- camera health: is streams.json still being written? -------------
     streams.json carries _cameraHealth, _writeTs (server clock, seconds) and,
     since the stills moved, _go2rtcUp. A page that painted _cameraHealth alone showed
     "health OK" through a full go2rtc outage, because the plugin stopped
     rewriting the file and the last healthy summary stayed on screen.
     The tracker judges freshness by _writeTs ADVANCING between reads, on this
     device's own clock, so a phone whose clock is wrong cannot fake it. The
     first read has nothing to compare with, so it falls back to the clocks
     with a wide margin. feed(data, nowMs) returns {state, health}:
       'ok'      being written, go2rtc up — health is the summary
       'down'    written, but go2rtc (the camera service) is not answering
       'stale'   not rewritten for longer than staleMs
       'checking' first read, not yet seen to advance: read again shortly
       'unknown' no file, or no write time in it                        */
  var CAM_HEALTH_STALE_MS = 60000;
  var CAM_HEALTH_FIRST_READ_SKEW_MS = 10 * 60000;
  /* How new the file must be, by the two clocks, for the FIRST read to be
     believed at once (3.73.12). Between this and the wide skew margin the
     first read is 'checking': the page reads again a few seconds later and
     an advanced _writeTs settles it. A file the writer abandoned up to ten
     minutes ago used to read as health OK on a freshly opened page. */
  var CAM_HEALTH_FIRST_FRESH_MS = 15000;
  function cameraHealthTracker(staleMs) {
    var limit = staleMs || CAM_HEALTH_STALE_MS;
    var lastTs = null, seenAt = 0, proven = false;
    return {
      feed: function (data, nowMs) {
        var now = nowMs == null ? Date.now() : nowMs;
        if (!data || typeof data !== 'object') return { state: 'unknown', health: null };
        var ts = Number(data._writeTs);
        if (!isFinite(ts) || ts <= 0) return { state: 'unknown', health: null };
        if (ts !== lastTs) {
          var first = lastTs === null;
          lastTs = ts; seenAt = now;
          if (first && now - ts * 1000 > CAM_HEALTH_FIRST_READ_SKEW_MS) {
            // Stale until the file is WRITTEN again (3.73.7). With seenAt left
            // at now, the second read of the same old file passed as "written
            // within the last minute", so a page opened after the writer had
            // stopped showed "stale" once and then health OK.
            seenAt = now - limit - 1;
            return { state: 'stale', health: null };
          }
          // Seen to advance, or new enough by the clocks: believed.
          proven = !first || Math.abs(now - ts * 1000) <= CAM_HEALTH_FIRST_FRESH_MS;
          if (!proven) return { state: 'checking', health: null };
        } else if (now - seenAt > limit) {
          return { state: 'stale', health: null };
        } else if (!proven) {
          return { state: 'checking', health: null };
        }
        if (data._go2rtcUp === false) return { state: 'down', health: null };
        var h = data._cameraHealth;
        return { state: 'ok', health: (h && typeof h === 'object') ? h : null };
      }
    };
  }

  /* ---- weather station units (were ecowitt.html's own) ----------
     The Ecowitt plugin publishes each reading in the unit its Configure
     dialog chose and names it in a sibling state. The hub's Weather card
     assumed m/s, degrees C and hPa, so on the plugin's DEFAULT (km/h) it
     printed wind about 1.6 times too high as mph. One set of rules now. */
  var WIND_TO_MPH = { 'm/s': 2.23694, 'ms': 2.23694, 'km/h': 0.621371, 'kmh': 0.621371,
                      'mph': 1, 'kts': 1.15078, 'kn': 1.15078, 'knots': 1.15078 };
  var PRESS_TO_HPA = { 'hpa': 1, 'mbar': 1, 'mb': 1, 'kpa': 10, 'inhg': 33.8639, 'mmhg': 1.33322 };
  var wx = {
    windMph: function (v, unit) {
      if (v == null || !isFinite(v)) return null;
      var f = WIND_TO_MPH[String(unit || '').toLowerCase()];
      return f == null ? null : v * f;   // unknown unit: say nothing rather than a wrong number
    },
    /* Is this station reading weather, or history? (3.73.12) The Ecowitt
       page had this rule and the hub had none, so a gateway that dropped
       off the Wi-Fi hours ago went on being printed there as now, "dry"
       included. One rule for both. why is '', 'disabled', 'error',
       'offline' or 'old'; at is the last report in ms, or null. */
    freshness: function (dev, nowMs) {
      var st = (dev && dev.states) || {};
      var online = String(st.deviceOnline == null ? 'true' : st.deviceOnline).toLowerCase() !== 'false';
      var at = st.lastUpdate ? serverTime(st.lastUpdate) : NaN;
      var ageMin = isFinite(at) ? Math.round((nowMs - at) / 60000) : null;
      var why = '';
      if (dev && dev.enabled === false) why = 'disabled';
      else if (dev && String(dev.errorState || '').trim()) why = 'error';
      else if (!online) why = 'offline';
      else if (ageMin != null && ageMin > 30) why = 'old';
      var last = isFinite(at) ? 'last report ' + ago(Math.max(0, nowMs - at)) : '';
      var words = why === 'disabled' ? 'the station is disabled in Indigo'
        : why === 'error' ? 'the station is reporting an error'
        : why === 'offline' ? 'the station is offline' + (last ? ', ' + last : '')
        : why === 'old' ? last : '';
      return { stale: !!why, why: why, at: isFinite(at) ? at : null, ageMin: ageMin, words: words };
    },
    tempUnit: function (s) { return /f/i.test(String((s || {}).temperatureUnit || '')) ? '°F' : '°C'; },
    tempC: function (v, s) {
      if (v == null || !isFinite(v)) return null;
      return wx.tempUnit(s) === '°F' ? (v - 32) / 1.8 : v;
    },
    pressUnit: function (s) {
      s = s || {};
      var u = String(s.pressureRelativeUnit || s.pressureAbsoluteUnit || 'hPa').trim();
      return u || 'hPa';
    },
    /* A station whose two pressures agree, or which gives only the absolute
       one, has no sea-level figure: it reads the air at the house (F-147). */
    pressLabel: function (s) {
      s = s || {};
      var read = function (v) { return v == null || v === '' || !isFinite(v) ? null : Number(v); };
      var abs = read(s.pressureAbsolute), rel = read(s.pressureRelative);
      return abs !== null && (rel === null || Math.abs(rel - abs) < 1e-6) ? 'Pressure at the house' : 'Pressure';
    },
    /* A pressure in hPa, whatever it was published in — for trends and
       thresholds, which are set in hPa. null for a unit it does not know. */
    pressHpa: function (v, s) {
      if (v == null || !isFinite(v)) return null;
      var f = PRESS_TO_HPA[wx.pressUnit(s).toLowerCase()];
      return f == null ? null : v * f;
    },
    rainMm: function (v, unit) {
      if (v == null || !isFinite(v)) return null;
      var u = String(unit || '').toLowerCase();
      return (u === 'in' || u === 'inch' || u === 'inches') ? v * 25.4 : v;
    }
  };

  /* ---- liveness: the top bar's "· live" that can say it is not (3.46.0) --
     The hub, Energy, Cost and System pages printed "· live" (or "every 30s")
     beside a pulsing green dot as fixed text, so a page whose data had
     stopped arriving still claimed to be live, with only a frozen clock to
     give it away. Meter already turned amber (their freshness
     indicator); this is the same idea in one place the other pages share.

     liveness(opts) watches every `[data-live]` status bar (or opts.bars,
     elements or ids) and returns {mark, paint, stop}. The page calls mark()
     when a poll has RETURNED DATA and nowhere else. A bar is stale once
     nothing has been marked for opts.staleAfterMs; it then gains the class
     "stale" (amber dot, no pulse — dashboards-chrome.css) and its
     `.live-cadence` text reads "· out of date" until the next mark() puts
     the page's own wording back.

     It runs on its OWN timer, never the poll's: a poll that has died cannot
     report that it has died. Time spent hidden does not count — a hidden tab
     does not poll, and coming back should not flash amber before the first
     poll has had its chance, unless the bar was already amber when the page
     was hidden: then it stays amber until a mark (review 16-12-2026, a phone
     woken with no route to the house read "live" for a window). A page that
     never gets a first reading is measured from when it started, so it too
     turns amber rather than spinning on "Connecting" for ever. */
  var LIVE_STALE_TEXT = '&middot; out of date';
  /* When the gate's last look got no answer at all, the reader is most likely
     somewhere with no signal, so say that rather than "out of date" (3.98.0). */
  var LIVE_UNREACHABLE_TEXT = '&middot; can&rsquo;t reach the house';
  function liveStaleText() {
    var g = root.DashGate;
    return g && typeof g.reason === 'function' && g.reason() === 'unreachable'
      ? LIVE_UNREACHABLE_TEXT : LIVE_STALE_TEXT;
  }
  /* What stands where no reading has come yet (3.110.0, F-192). The gate knows
     why: a plugin that is being restarted is back in seconds, so the page says
     that and not that the house cannot be reached. */
  function noReadingWords() {
    var g = root.DashGate;
    return g && typeof g.reason === 'function' && g.reason() === 'stopped'
      ? 'The dashboard is restarting. This page will fill in by itself.'
      : 'Cannot reach the house yet. Trying again.';
  }
  function livenessState(ageMs, staleAfterMs) {
    if (!(ageMs >= 0) || !(staleAfterMs > 0)) return { stale: false };
    return { stale: ageMs > staleAfterMs };
  }
  var livenessCount = 0;
  function liveness(opts) {
    var o = opts || {};
    var d = root.document;
    // staleAfterMs may be a function (3.106.1), for a page whose own pace
    // changes, as Recordings asks less often for a past day.
    var staleAfterOf = function () {
      var v = typeof o.staleAfterMs === 'function' ? o.staleAfterMs() : o.staleAfterMs;
      return v > 0 ? v : 90000;
    };
    var now = typeof o.now === 'function' ? o.now : function () { return Date.now(); };
    var last = 0, resumed = 0, born = now(), staleShown = false;
    var bars = [];
    // Each watcher tells the frame how it stands (dashboards-nav.js), which
    // shows "Live, 10:57pm" or the strip that says the page is out of date.
    var key = 'liveness' + (++livenessCount);
    function tell(stale) {
      var nav = root.DashNav;
      if (!nav || (!last && !stale)) return;
      var g = root.DashGate;
      var away = g && typeof g.reason === 'function' && g.reason() === 'unreachable';
      // Shown again after a night asleep: asked, and not answered yet.
      nav.live(key, { at: last, stale: stale, why: stale && away ? 'unreachable' : '',
                      waiting: !stale && now() - last > staleAfterOf() });
    }
    function collect() {
      var list = o.bars || (d && d.querySelectorAll ? d.querySelectorAll('[data-live]') : []);
      bars = [];
      for (var i = 0; i < list.length; i++) {
        var bar = (typeof list[i] === 'string' && d) ? d.getElementById(list[i]) : list[i];
        if (!bar || bars.some(function (b) { return b.bar === bar; })) continue;
        var cad = bar.querySelector ? bar.querySelector('.live-cadence') : null;
        bars.push({ bar: bar, cad: cad, fresh: cad ? cad.innerHTML : '' });
      }
    }
    function paint() {
      if (d && d.hidden) return;
      if (!bars.length) collect();
      var st = livenessState(now() - Math.max(last || born, resumed), staleAfterOf());
      staleShown = st.stale;
      tell(st.stale);
      bars.forEach(function (b) {
        if (b.bar.classList) b.bar.classList.toggle('stale', st.stale);
        if (b.cad) {
          // Written only when it changes between fresh and stale (3.98.0).
          // Comparing against the copy every paint put a page's running
          // countdown back to the copied value every few seconds.
          var want = st.stale ? liveStaleText() : b.fresh;
          var shown = st.stale ? want : 'fresh';
          if (b.shown !== shown) {
            if (b.shown !== undefined || b.cad.innerHTML !== want) b.cad.innerHTML = want;
            b.shown = shown;
          }
        }
      });
    }
    function mark() { last = now(); paint(); }
    function onVisible() {
      if (!d || d.hidden) return;
      // A bar that was amber when the page was hidden stays amber until a
      // poll returns data: coming back has proved nothing.
      if (!staleShown) resumed = now();
      paint();
    }
    if (d && typeof d.addEventListener === 'function') {
      d.addEventListener('visibilitychange', onVisible);
      // A page may mark before its footer bar has been parsed; look again
      // once the whole document is there.
      if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { bars = []; paint(); });
    }
    var timer = setInterval(paint, Math.max(1000, Math.min(5000, staleAfterOf() / 6)));
    return {
      mark: mark,
      paint: paint,
      stop: function () {
        clearInterval(timer);
        if (root.DashNav) root.DashNav.live(key, null);
        if (d && typeof d.removeEventListener === 'function') d.removeEventListener('visibilitychange', onVisible);
      }
    };
  }

  /* ---- UniFi access point: is its reading live? ------------------------
     One rule for wifi.html and wifi-ap.html, which used to disagree about
     the same AP (the list said stale, the detail page said online). A
     reading is stale when the controller is not Connected, or the AP is
     disabled or in error. controller may be null (none found). */
  function unifiStale(ap, controller) {
    if (!ap) return true;
    if (controller && String((controller.states || {}).status || '') !== 'Connected') return true;
    // A controller that is disabled or in error keeps its last status word,
    // "Connected" included, so the word alone proved nothing (3.73.6).
    if (controller && (controller.enabled === false || String(controller.errorState || '').trim())) return true;
    return ap.enabled === false || !!String(ap.errorState || '').trim();
  }

  /* ── the look: plain ("current" where it is kept) or glass (3.75.0, CliveS 02-12-2026) ──
     "glass" puts data-look="glass" on <html>, which turns on the glass
     colours of dashboards-theme.css: frosted panels
     over a soft coloured background and a floating tab bar along the bottom.
     It is this browser's own choice, kept in localStorage under
     dashboards_look, so the wall tablet and a phone can differ. A browser
     that will not store it keeps the current look. A stored choice is put on
     by dashboards-nav.js, before the first paint (3.115.0): put on here, at
     the foot of the page, the plain look showed first. */
  var LOOK_KEY = 'dashboards_look';
  var LOOKS = ['current', 'glass'];
  var LOOK_WORDS = { current: 'Plain', glass: 'Glass' };
  function storedLook() {
    try {
      var v = root.localStorage && root.localStorage.getItem(LOOK_KEY);
      return LOOKS.indexOf(v) >= 0 ? v : 'current';
    } catch (e) { return 'current'; }
  }

  function applyLook(look) {
    try { applyLookNow(look); } catch (e) { /* the look must never stop a page loading */ }
  }

  function applyLookNow(look) {
    if (!doc || !doc.documentElement) return;
    // Glass changes values only (the theme): the frame is the same in both.
    if (look === 'glass') doc.documentElement.setAttribute('data-look', 'glass');
    else doc.documentElement.removeAttribute('data-look');
  }

  var lookPainters = [];   // every Look switch on the page, so they all agree

  /* Choose a look for this browser and show it at once. */
  function setLook(look) {
    if (LOOKS.indexOf(look) < 0) look = 'current';
    try {
      if (root.localStorage) {
        if (look === 'current') root.localStorage.removeItem(LOOK_KEY);
        else root.localStorage.setItem(LOOK_KEY, look);
      }
    } catch (e) { /* switches for this visit only */ }
    applyLook(look);
    lookPainters.forEach(function (paint) { try { paint(); } catch (e) { /* ignore */ } });
    return look;
  }

  /* A two-part switch, Plain | Glass, the chosen one blue. */
  function lookSwitch() {
    var wrap = doc.createElement('div');
    wrap.className = 'look-switch d-choice';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Look');
    function paint() {
      var now = storedLook();
      Array.prototype.forEach.call(wrap.children, function (b) {
        var on = b.getAttribute('data-look') === now;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    LOOKS.forEach(function (l) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('data-look', l);
      b.textContent = LOOK_WORDS[l];
      b.addEventListener('click', function () { setLook(l); });
      wrap.appendChild(b);
    });
    lookPainters.push(paint);
    paint();
    return wrap;
  }

  /* ── wall-panel mode (3.78.0, competitor review wave 3) ──
     For a tablet fixed to a wall. Switched per browser, like the look, and
     kept in localStorage under dashboards_panel as {on, idle, night}:
       - the screen is asked to stay awake (the Screen Wake Lock API, which a
         browser offers only on an https address; This screen says which);
       - after `idle` minutes with no touch it goes back to the hub, scrolled
         to the top, and the hub reloads itself if it has been open six hours
         (a fresh copy after an update). Settings, Setup and Alerts are left
         alone, as is a page with a box being typed in. 0 = never;
       - between the `night` times ("22:00-07:00", or '' for none) an idle
         screen shows a dim clock, moved a little each minute so it does not
         mark the screen. A touch takes it away.
     Pages with no frame (guest, setup) are left alone. Nothing here runs
     until a browser turns it on. */
  var PANEL_KEY = 'dashboards_panel';
  var PANEL_IDLE_CHOICES = [0, 2, 5, 10, 15, 30];
  var PANEL_NIGHT_CHOICES = ['', '21:00-07:00', '22:00-07:00', '23:00-06:00'];
  var PANEL_KEEP = /^(settings|setup|alerts)\.html$/;
  var PANEL_RELOAD_MS = 6 * 3600 * 1000;
  var PANEL_CLOCK_IDLE_MS = 60 * 1000;   // the night clock when idle return is off
  var PANEL_DEFAULT = { on: false, idle: 5, night: '' };

  function panelWindow(night) {
    var m = /^([01][0-9]|2[0-3]):([0-5][0-9])-([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(String(night || ''));
    if (!m) return null;
    var from = (+m[1]) * 60 + (+m[2]), to = (+m[3]) * 60 + (+m[4]);
    return from === to ? null : { from: from, to: to };
  }

  /* The stored choice, every field checked: anything odd is its default. */
  function storedPanel() {
    var out = { on: PANEL_DEFAULT.on, idle: PANEL_DEFAULT.idle, night: PANEL_DEFAULT.night };
    try {
      var raw = root.localStorage && root.localStorage.getItem(PANEL_KEY);
      var v = raw ? JSON.parse(raw) : null;
      if (v && typeof v === 'object') {
        if (v.on === true) out.on = true;
        if (PANEL_IDLE_CHOICES.indexOf(v.idle) >= 0) out.idle = v.idle;
        if (v.night === '' || panelWindow(v.night)) out.night = v.night;
      }
    } catch (e) { /* the defaults */ }
    return out;
  }

  /* Is minute-of-day `mins` inside the window? It may cross midnight; the
     start minute is inside, the end minute is not. */
  function inPanelWindow(win, mins) {
    if (!win) return false;
    return win.from < win.to ? (mins >= win.from && mins < win.to)
                             : (mins >= win.from || mins < win.to);
  }

  /* What the panel should do now. Pure, so it can be tested:
       s: {on, idle, night}; c: {now (ms), last (ms of the last touch),
       file, loadedAt (ms), visible, typing (a text box has focus),
       minutes (of the local day), returned (the idle return already
       happened since the last touch)}.
     Returns {go: 'stay' | 'top' | 'reload' | 'hub', clock: bool}. */
  function panelPlan(s, c) {
    var plan = { go: 'stay', clock: false };
    if (!s || !s.on || !c.visible) return plan;
    var quiet = c.now - c.last;
    // 3.101.0: where this screen has a page of its own (atHome says whether
    // this is it), that page is its Home and the usual Home page is not.
    var hub = typeof c.atHome === 'boolean' ? c.atHome : (c.file === 'index.html' || c.file === '');
    if (s.idle > 0 && quiet >= s.idle * 60000 && !c.typing && !PANEL_KEEP.test(c.file)) {
      // The six-hour reload does not wait for a touch: a hub nobody uses is
      // just the one that needs it (review 10-12-2026).
      if (hub && c.now - c.loadedAt >= PANEL_RELOAD_MS) plan.go = 'reload';
      else if (!c.returned) plan.go = hub ? 'top' : 'hub';
    }
    var clockAfter = s.idle > 0 ? s.idle * 60000 : PANEL_CLOCK_IDLE_MS;
    if (quiet >= clockAfter && !c.typing && inPanelWindow(panelWindow(s.night), c.minutes)) plan.clock = true;
    return plan;
  }

  /* "9:05pm", as the rest of the dashboards write a time. */
  function panelClockText(d) {
    var h = d.getHours(), m = d.getMinutes();
    return ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? 'am' : 'pm');
  }

  var panel = { timer: 0, lock: null, asking: false, wake: '', last: Date.now(), loadedAt: Date.now(),
                returned: false, wired: false, clock: null, going: false };
  var panelPainters = [];

  function paintPanels() {
    panelPainters.forEach(function (paint) { try { paint(); } catch (e) { /* ignore */ } });
  }

  /* 3.101.0: the page this screen opens on (dashboards-home.js), read
     straight from the store so every page can tell without loading that
     file. Only a page that looks like one counts; the Home page itself
     checks the choice properly when it is asked to move on. */
  function panelHomeChoice() {
    try {
      var v = root.localStorage && root.localStorage.getItem('dashboards_home');
      if (!/^[a-z0-9][a-z0-9-]*\.html(\?room=[^&#]+|\?view=(?:nights|chart|diary))?$/.test(String(v || ''))) return '';
      // Where dashboards-home.js is loaded (the Home page), its own full
      // check decides (review 16-12-2026): a stored page that has gone, or a
      // room page with no room, is no choice, or a wall panel on the Home
      // page reloaded itself every idle period looking for it.
      if (root.DashHome && root.DashHome.valid && !root.DashHome.valid(v)) return '';
      return v;
    } catch (e) { return ''; }
  }

  /* Is this the page this screen opens on? The file must match; for a room
     page, the room too, compared decoded (a browser may spell the address
     differently: Guest's Room arrives as Guest%27s%20Room), and for History,
     which of its pages (3.114.0). Other parts of the
     address are ignored, as a page such as Recordings adds its own. */
  function panelAtHome() {
    var h = panelHomeChoice();
    if (!h) return false;
    // A page that has moved is on the screen as the one it opens (dashboards-nav.js), and
    // without this the panel went looking for it at every idle time (3.113.0).
    h = ((root.DashNav && root.DashNav.MOVED) || {})[h] || h;
    var q = h.indexOf('?'), file = q < 0 ? h : h.slice(0, q);
    if (panelFile() !== file) return false;
    try {
      var have = new URLSearchParams(String((root.location && root.location.search) || ''));
      if (file === 'timeline.html') {
        var view = have.get('view');
        return (/^(nights|chart|diary)$/.test(view) ? view : '') === h.slice(q < 0 ? h.length : q + 6);
      }
      return q < 0 || have.get('room') === decodeURIComponent(h.slice(q + 6));
    } catch (e) { return false; }
  }

  function panelFile() {
    return String((root.location && root.location.pathname) || '').replace(/^.*\//, '');
  }

  function panelTouched() {
    panel.last = Date.now();
    panel.returned = false;
    // The night clock stays until it is itself tapped (panelClock), so the
    // tap that wakes the screen does not also press what is underneath.
  }

  /* Ask for the screen to stay awake; say why when it cannot. A lock the
     browser drops when the page is hidden is asked for again on return. */
  function panelWake(want) {
    var nav = root.navigator || {};
    if (!want) {
      if (panel.lock) { try { panel.lock.release(); } catch (e) { /* gone */ } }
      panel.lock = null;
      panel.wake = '';
      paintPanels();
      return;
    }
    if ((panel.lock && !panel.lock.released) || panel.asking) return;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      panel.wake = root.isSecureContext === false
        ? 'The screen cannot be kept awake from a plain http address; set the tablet never to sleep instead.'
        : 'This browser cannot keep the screen awake; set the tablet never to sleep instead.';
      paintPanels();
      return;
    }
    if (doc && doc.hidden) return;
    panel.asking = true;
    try {
      nav.wakeLock.request('screen').then(function (lock) {
        panel.asking = false;
        // Turned off while the browser was answering: let it go at once.
        if (!storedPanel().on) { try { lock.release(); } catch (e) { /* gone */ } return; }
        panel.lock = lock;
        panel.wake = 'The screen is being kept awake.';
        try {
          lock.addEventListener('release', function () {
            if (panel.lock !== lock) return;   // an older lock, already replaced
            panel.lock = null;
            if (!storedPanel().on) return;
            panel.wake = 'The screen was allowed to sleep; it is kept awake again when this page is shown.';
            paintPanels();
          });
        } catch (e) { /* older browsers */ }
        paintPanels();
      }, function (err) {
        panel.asking = false;
        panel.wake = 'The browser would not keep the screen awake (' + String((err && err.message) || err) + ').';
        paintPanels();
      });
    } catch (e) {
      panel.asking = false;
      panel.wake = 'The browser would not keep the screen awake.';
      paintPanels();
    }
  }

  /* A sheet or Find left open (3.115.0): a <dialog> stands above everything,
     the night clock too. On a page that may hold unsaved words (PANEL_KEEP)
     only Find is shut. True when none is left. */
  function panelShut(all) {
    var left = 0;
    Array.prototype.slice.call((doc && doc.querySelectorAll && doc.querySelectorAll('dialog[open]')) || []).forEach(function (d) {
      if (all || d.id === 'dash-find') { try { d.close(); } catch (e) { left++; } } else left++;
    });
    return !left;
  }
  function inFind(el) {
    for (; el; el = el.parentNode) if (el.id === 'dash-find') return true;
    return false;
  }

  function panelClock(show) {
    if (!doc || !doc.body) return;
    var el = panel.clock;
    if (!show) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
      panel.clock = null;
      return;
    }
    if (!el) {
      el = doc.createElement('div');
      el.id = 'dash-night';
      el.className = 'dash-night';
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', 'Night clock. Touch to wake the screen.');
      var t = doc.createElement('span');
      t.className = 'dash-night-time';
      el.appendChild(t);
      el.addEventListener('click', function (ev) {
        try { ev.preventDefault(); ev.stopPropagation(); } catch (e) { /* ignore */ }
        panelTouched();
        panelClock(false);
      });
      doc.body.appendChild(el);
      panel.clock = el;
    }
    var now = houseDate(Date.now());         // the house's clock, wherever the screen was made
    el.children[0].textContent = panelClockText(now);
    // A small step each minute, round a ring, so nothing stays lit in one place.
    var step = now.getMinutes() % 8;
    el.style.paddingTop = (8 + step * 3) + 'vh';
    el.style.paddingLeft = (4 + ((step * 5) % 16)) + 'vw';
  }

  function panelCheck() {
    var s = storedPanel();
    var a = doc && doc.activeElement;
    var tag = a && a.tagName ? String(a.tagName).toUpperCase() : '';
    var kind = a && a.type ? String(a.type).toLowerCase() : 'text';
    // A box being typed in; a focused list or button is not typing (review
    // 10-12-2026: a chosen option kept its focus and stopped the return). Nor
    // is Find, which holds nothing worth keeping and has the cursor from the
    // moment it opens: left open it kept the panel off Home for good.
    var typing = !inFind(a) && (tag === 'TEXTAREA' || Boolean(a && a.isContentEditable)
      || (tag === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/.test(kind)));
    var now = Date.now(), clock = houseDate(now);
    var plan = panelPlan(s, {
      now: now, last: panel.last, file: panelFile(), loadedAt: panel.loadedAt,
      atHome: panelHomeChoice() ? panelAtHome() : undefined,
      visible: !(doc && doc.hidden), typing: typing,
      minutes: clock.getHours() * 60 + clock.getMinutes(), returned: panel.returned,
    });
    var spare = PANEL_KEEP.test(panelFile());
    if (s.on && s.idle > 0 && now - panel.last >= s.idle * 60000) panelShut(false);
    if (plan.clock || plan.go === 'hub' || plan.go === 'top') {
      // Something of the page's own is still open where words may be unsaved: the clock waits, or it would lie under it.
      if (!panelShut(!spare)) plan.clock = false;
    }
    if (plan.go === 'hub' || plan.go === 'reload') {
      // Keep the night clock going while the server is not answering.
      panelClock(plan.clock);
      panelGo(plan.go);
      return plan;
    }
    if (plan.go === 'top') {
      panel.returned = true;
      try { root.scrollTo(0, 0); } catch (e) { /* ignore */ }
      if (root.DashNav) root.DashNav.close();   // More, left open
    }
    panelClock(plan.clock);
    return plan;
  }

  /* Leave the page only once the server answers for the hub, so a tablet
     never strands itself on the browser's own error page while Indigo is
     restarting; it tries again on the next check (review 10-12-2026). */
  function panelGo(where) {
    if (panel.going) return;
    function go() {
      panel.going = false;
      panel.returned = true;
      if (where === 'reload') root.location.reload();
      else root.location.href = panelHomeChoice() ? 'index.html?home=1' : 'index.html';
    }
    if (typeof root.fetch !== 'function') { go(); return; }
    panel.going = true;
    try {
      root.fetch(where === 'reload' ? root.location.href : 'index.html', { cache: 'no-store', signal: giveUp(8000) }).then(function (r) {
        if (r && r.ok) go(); else panel.going = false;
      }, function () { panel.going = false; });
    } catch (e) { panel.going = false; }
  }

  function applyPanelNow() {
    if (!doc || !doc.documentElement) return;
    var s = storedPanel();
    var framed = Boolean(doc.querySelector && doc.querySelector('body > header.topbar, body > .dash-nav'));
    if (!s.on || !framed) {
      doc.documentElement.removeAttribute('data-panel');
      if (panel.timer) { clearInterval(panel.timer); panel.timer = 0; }
      panelClock(false);
      panelWake(false);
      return;
    }
    doc.documentElement.setAttribute('data-panel', 'on');
    if (!panel.wired) {
      panel.wired = true;
      ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(function (ev) {
        doc.addEventListener(ev, panelTouched, { passive: true });
      });
      doc.addEventListener('visibilitychange', function () {
        if (doc.hidden) return;
        panelTouched();
        if (storedPanel().on) panelWake(true);
      });
    }
    if (!panel.timer) panel.timer = setInterval(panelCheck, 15000);
    panelWake(true);
  }

  function applyPanel() {
    try {
      if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', applyPanel);
      else applyPanelNow();
    } catch (e) { /* the panel must never stop a page loading */ }
  }

  /* Change the stored choice (any of on, idle, night) and apply it at once. */
  function setPanel(change) {
    var s = storedPanel();
    change = change || {};
    if (typeof change.on === 'boolean') s.on = change.on;
    if (PANEL_IDLE_CHOICES.indexOf(change.idle) >= 0) s.idle = change.idle;
    if (change.night === '' || panelWindow(change.night)) s.night = change.night;
    try {
      if (root.localStorage) {
        if (!s.on && s.idle === PANEL_DEFAULT.idle && s.night === PANEL_DEFAULT.night) {
          root.localStorage.removeItem(PANEL_KEY);
        } else {
          root.localStorage.setItem(PANEL_KEY, JSON.stringify(s));
        }
      }
    } catch (e) { /* for this visit only */ }
    panel.last = Date.now();
    panel.returned = false;
    applyPanel();
    paintPanels();
    return storedPanel();
  }

  function panelNightWords(night) {
    if (!night) return 'No night clock';
    var w = panelWindow(night);
    var words = function (mins) {
      var h = Math.floor(mins / 60), m = mins % 60;
      if (!h && !m) return 'midnight';
      return ((h % 12) || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm');
    };
    return 'Night clock ' + words(w.from) + ' to ' + words(w.to);
  }

  /* The controls on This screen: an Off | On switch, the idle return, the night
     clock and a line saying whether the screen can be kept awake. */
  function panelControls() {
    var box = doc.createElement('div');
    box.className = 'panel-controls';
    var sw = doc.createElement('div');
    sw.className = 'look-switch d-choice';
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', 'Wall panel');
    [['off', 'Off'], ['on', 'On']].forEach(function (pair) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('data-panel', pair[0]);
      b.textContent = pair[1];
      b.addEventListener('click', function () { setPanel({ on: pair[0] === 'on' }); });
      sw.appendChild(b);
    });
    var idle = doc.createElement('select');
    idle.setAttribute('aria-label', 'When nobody touches it');
    PANEL_IDLE_CHOICES.forEach(function (m) {
      var o = doc.createElement('option');
      o.value = String(m);
      o.textContent = m ? 'Back to Home after ' + m + ' minutes' : 'Never go back to Home';
      idle.appendChild(o);
    });
    idle.addEventListener('change', function () { setPanel({ idle: parseInt(idle.value, 10) }); });
    var night = doc.createElement('select');
    night.setAttribute('aria-label', 'Night clock');
    PANEL_NIGHT_CHOICES.forEach(function (n) {
      var o = doc.createElement('option');
      o.value = n;
      o.textContent = panelNightWords(n);
      night.appendChild(o);
    });
    night.addEventListener('change', function () { setPanel({ night: night.value }); });
    var note = doc.createElement('div');
    note.className = 'panel-note';
    box.appendChild(sw);
    box.appendChild(idle);
    box.appendChild(night);
    box.appendChild(note);
    function paint() {
      var s = storedPanel();
      Array.prototype.forEach.call(sw.children, function (b) {
        var on = (b.getAttribute('data-panel') === 'on') === s.on;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      idle.value = String(s.idle);
      night.value = s.night;
      idle.disabled = night.disabled = !s.on;
      note.textContent = s.on ? (panel.wake || 'Asking for the screen to stay awake.') : '';
    }
    panelPainters.push(paint);
    paint();
    return box;
  }

  applyPanel();

  /* ── whose device is this? (3.100.0, CliveS 15-12-2026) ──
     Asked once in each browser when the settings hold some names: the answer
     goes with every command this browser sends, and with what it asks the
     plugin (dashboards-auth.js, DashDevice), so a server that keeps a record
     can say whose phone it was. "Not now" and Escape ask again in a week.
     Never asked of a guest, of a wall panel (which nobody may be standing at;
     This screen can still set it), of a browser that says a program is
     driving it, or over a hidden page. A tap in the first half second is not
     an answer: the question can arrive under a finger already on its way to
     a tile. */
  var deviceAsk = { open: null, painters: [], names: null };
  var DEVICE_TAP_MS = 500;

  function paintDevices() { deviceAsk.painters.forEach(function (fn) { fn(); }); }

  function deviceDialog(names) {
    if (deviceAsk.open) return deviceAsk.open;
    var box = doc.createElement('dialog');
    if (typeof box.showModal !== 'function') return null;
    var now = root.DashDevice.name(), shownAt = Date.now();
    // "Not now" and Escape put the question off only for a browser that has
    // not answered: one that chose "None of these" keeps that answer (review
    // 16-12-2026), as one that chose a name keeps the name.
    var answered = root.DashDevice.answered ? root.DashDevice.answered() : !!now;
    box.className = 'dash-ask';
    box.setAttribute('aria-labelledby', 'dash-ask-title');
    var h = doc.createElement('h2');
    h.id = 'dash-ask-title';
    h.tabIndex = -1;
    h.textContent = 'Whose device is this?';
    var p = doc.createElement('p');
    p.textContent = 'The name goes with every command sent from this browser. '
      + 'You can change it on This screen, under More or System.';
    box.appendChild(h);
    box.appendChild(p);
    // A name taken out of Settings since it was chosen (review 16-12-2026)
    // still goes with every command until it is changed, so say so.
    if (now && names.indexOf(now) < 0) {
      var gone = doc.createElement('p');
      gone.className = 'dash-ask-gone';
      gone.textContent = 'This browser is called ' + now + ', which is no longer in the list.';
      box.appendChild(gone);
    }
    function finish() {
      deviceAsk.open = null;
      if (box.open) box.close();
      box.remove();
      paintDevices();
    }
    function button(words, cls, act) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = words;
      b.addEventListener('click', function () {
        if (Date.now() - shownAt < DEVICE_TAP_MS) return;
        act();
        finish();
      });
      box.appendChild(b);
      return b;
    }
    names.forEach(function (n) {
      var b = button(n, 'dash-ask-name', function () { root.DashDevice.choose(n); });
      b.setAttribute('aria-pressed', n === now ? 'true' : 'false');
      if (n === now) b.classList.add('selected');
    });
    button('None of these', 'dash-ask-other', function () { root.DashDevice.choose(''); });
    button('Not now', 'dash-ask-other', function () { if (!answered) root.DashDevice.later(); });
    box.addEventListener('cancel', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (!answered) root.DashDevice.later();
      finish();
    });
    // Shut by a wall panel, not by an answer.
    box.addEventListener('close', function () { if (deviceAsk.open === box) finish(); });
    doc.body.appendChild(box);
    box.showModal();
    h.focus();
    deviceAsk.open = box;
    return box;
  }

  async function deviceNames() {
    var r = await message('deviceNames', {});
    var names = (r && Array.isArray(r.names) ? r.names : []).filter(function (n) {
      return typeof n === 'string' && n;
    });
    deviceAsk.names = names;
    paintDevices();
    return names;
  }

  async function askDevice() {
    var names = await deviceNames();
    return names.length ? deviceDialog(names) : null;
  }

  function maybeAskDevice() {
    try {
      // A Home page about to move on to this screen's own page (DashHome)
      // asks nothing: the move would only abandon the request (review 16-12-2026).
      if (root.DASH_HOME_LEAVING) return;
      if (!doc || !root.DashDevice || !root.DashDevice.wanted()) return;
      if (root.navigator && root.navigator.webdriver) return;
      if (storedPanel().on) return;
      if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', maybeAskDevice, { once: true }); return; }
      if (doc.hidden) { doc.addEventListener('visibilitychange', maybeAskDevice, { once: true }); return; }
      askDevice().catch(function () { /* no answer now: the next page asks */ });
    } catch (e) { /* the question must never stop a page loading */ }
  }

  /* The row on This screen: the name this browser goes by, and Change. */
  function deviceControls() {
    var box = doc.createElement('div');
    box.className = 'device-controls';
    var name = doc.createElement('span');
    name.className = 'device-name';
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'd-btn';
    b.addEventListener('click', function () {
      if (typeof doc.createElement('dialog').showModal !== 'function') {
        name.textContent = 'This browser is too old to show the list.';
        return;
      }
      b.disabled = true;
      askDevice().then(function (shown) {
        if (!shown) name.textContent = 'No names to choose from. Add some on the Settings page.';
      }, function (e) {
        var said = (e && e.message) || '';
        name.textContent = 'Could not get the names: ' + (!said || /^(HTTP |network error|no answer)/i.test(said) ? 'the house did not answer.' : said);
      }).then(function () { b.disabled = false; });
    });
    box.appendChild(name);
    box.appendChild(b);
    function paint() {
      var n = root.DashDevice ? root.DashDevice.name() : '';
      // A name since taken out of Settings is still sent until it is changed.
      var gone = n && deviceAsk.names && deviceAsk.names.indexOf(n) < 0;
      name.textContent = n ? n + (gone ? ' (no longer in the list)' : '') : 'Not set';
      b.textContent = n ? 'Change' : 'Choose';
    }
    deviceAsk.painters.push(paint);
    paint();
    // Fetch the list once, quietly, so a name no longer in it shows as such.
    if (root.DashDevice && root.DashDevice.name()) deviceNames().catch(function () {});
    return box;
  }

  maybeAskDevice();

  var API = {
    cssVar: cssVar,
    esc: esc,
    isSecretName: isSecretName,
    noLogins: noLogins,
    recordText: recordText,
    wholeRecord: wholeRecord,
    noReadingWords: noReadingWords,
    ago: ago,
    deg: deg,
    serverTime: serverTime,
    serverNow: serverNow,
    houseDate: houseDate,
    giveUp: giveUp,
    wantsForecast: wantsForecast,
    draw: draw,
    drawing: drawing,
    steady: steady,
    placeOf: placeOf,
    asAt: asAt,
    sawWords: sawWords,
    yearTail: yearTail,
    historyHref: historyHref,
    fluxDoing: fluxDoing,
    noteOpenSince: noteOpenSince,
    openFor: openFor,
    openWords: openWords,
    tweenNumber: tweenNumber,
    reducedMotion: reducedMotion,
    swapImage: swapImage,
    chartRender: chartRender,
    chartType: chartType,
    STRING_COLOURS: STRING_COLOURS,
    STRING_STACK_ORDER: STRING_STACK_ORDER,
    message: message,
    whyWords: whyWords,
    keyRefused: keyRefused,
    oldWords: oldWords,
    SIGN_IN: SIGN_IN,
    arrive: arrive,
    poll: poll,
    authStrikes: authStrikes,
    isReflectorRefusal: isReflectorRefusal,
    cameraStills: cameraStills,
    stillsRefused: stillsRefused,
    forgetStills: forgetStills,
    stillUrl: stillUrl,
    stillPollMs: stillPollMs,
    refreshStill: refreshStill,
    noteStillWanted: noteStillWanted,
    stillHost: stillHost,
    cameraHealthTracker: cameraHealthTracker,
    wx: wx,
    unifiStale: unifiStale,
    liveness: liveness,
    livenessState: livenessState,
    linkClass: linkClass,
    pressFeedback: pressFeedback,
    isScrollTouch: isScrollTouch,
    isActionable: isActionable,
    TAP_SLOP_PX: TAP_SLOP_PX,
    idleGuard: idleGuard,
    lanUrl: lanUrl,
    measuredClass: measuredClass,
    probeRtt: probeRtt,
    forgetRtt: forgetRtt,
    RTT_HOME_MS: RTT_HOME_MS,
    storedLook: storedLook,
    setLook: setLook,
    lookSwitch: lookSwitch,
    LOOK_KEY: LOOK_KEY,
    storedPanel: storedPanel,
    setPanel: setPanel,
    panelControls: panelControls,
    panelPlan: panelPlan,
    _panelCheck: panelCheck,
    _panelState: panel,
    panelClockText: panelClockText,
    panelNightWords: panelNightWords,
    PANEL_KEY: PANEL_KEY,
    askDevice: askDevice,
    deviceControls: deviceControls,
  };

  root.DashUI = API;
  if (typeof globalThis !== 'undefined') globalThis.DashUI = API;
})(typeof window !== 'undefined' ? window : globalThis);
