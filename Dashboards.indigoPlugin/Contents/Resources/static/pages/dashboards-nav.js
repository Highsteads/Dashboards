/* Filename:    dashboards-nav.js
 * Description: One way round, on every page (3.109.0). The one list of the
 *              dashboards' pages, and the frame built from it: a list down the
 *              left on a wide screen, a narrow rail on a tablet, a bar at the
 *              foot of a phone with More, the row of a section's pages under
 *              the title, the words "Live, 10:57pm" and the strip that says a
 *              page is out of date.
 *
 *              Every page puts config.js, dashboards-icons.js and this file
 *              straight after <body>, under a <nav id="dash-nav"> that holds a
 *              plain link home, so the frame is there at the first paint and a
 *              page whose script fails still has a way home.
 *
 *              The Every page list (menu.html), the page favourites offered in
 *              Settings and the "Open this device on" list are all read from
 *              PAGES here. dashboards-home.js keeps its own list of files, as
 *              it runs before anything else; a test holds the two together.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.2 (3.115.0: Find, and the size of the text and the glass look
 *              put on before the first paint; clockWords says the date of a
 *              moment six days or more away)
 */
(function (root) {
  'use strict';

  var doc = root.document;

  /* The sections, in order. A page's `needs` names an optional part of an
     install: without it the page is left out, and a section with no page left
     goes with it. A section's address is the first page it has left. A page
     marked `door` opens from another page of its section and from Every page
     (3.112.0): the list and the row under a section name it only while it is
     the page on the screen, so that they stay short. */
  var SECTIONS = [
    { key: 'home', name: 'Home', icon: 'house', pages: [
      { href: 'index.html', name: 'Home', purpose: 'The house at a glance', old: ['Hub'] },
      { href: 'nightcheck.html', key: true, name: 'Night check', purpose: 'Is the house shut?' }
    ] },
    { key: 'rooms', name: 'Rooms', icon: 'lounge', pages: [
      { href: 'menu.html?g=rooms', name: 'Every room', purpose: 'Lights, sensors and windows, room by room', old: ['Rooms'] },
      { href: 'floorplan.html', key: true, name: 'Floor plan', purpose: 'Every room at a glance', needs: 'floorPlan' },
      { href: 'scenes.html', key: true, name: 'Scenes', purpose: 'Set several things at once', needs: 'scenes' },
      { href: 'ecowitt.html', name: 'Weather', purpose: 'Outside, wind, rain and sun', needs: 'weather', old: ['Ecowitt'] },
      { href: 'levoit.html', name: 'Air', purpose: 'Purifier, air quality, filter', needs: 'levoit', old: ['Levoit'] }
    ] },
    { key: 'energy', name: 'Energy', icon: 'bolt', pages: [
      { href: 'energy.html', name: 'Now', purpose: 'Solar, battery, grid', needs: 'sigen', alone: 'Energy', old: ['Energy'] },
      { href: 'plan.html', key: true, name: 'Battery plan', purpose: 'What the battery will do next', needs: 'sigen' },
      { href: 'battery.html', key: true, name: 'Battery health', purpose: 'The battery, the inverter and the mains', needs: 'sigen' },
      { href: 'solar.html', key: true, name: 'Solar', purpose: 'Today against the forecast, tomorrow, each set of panels', needs: 'sigen' },
      { href: 'energy-history.html', key: true, name: 'Energy history', purpose: 'Half hours, days and weeks', needs: 'sigen' },
      { href: 'flow.html', key: true, door: true, name: 'Power flow', purpose: 'Where the power is going, live', needs: 'sigen', old: ['Flow', 'Sigenergy'] },
      { href: 'charger.html', key: true, door: true, name: 'Car charger', purpose: 'Charging mode and boost', needs: 'charger' },
      { href: 'plugs.html', key: true, name: 'Plugs', purpose: 'What each plug uses and costs, and how far to trust its meter', old: ['Mains'] }
    ] },
    { key: 'money', name: 'Money', icon: 'money', pages: [
      { href: 'money.html', key: true, name: 'Money', purpose: 'What electricity cost, and how much better off', needs: 'sigen', old: ['Cost', 'Savings'] },
      { href: 'bill.html', key: true, name: 'The whole bill', purpose: 'Electricity and gas, day by day, and what Octopus billed', needs: 'sigen' },
      { href: 'sessions.html', key: true, name: 'Paid on top', purpose: 'Grid events, Saving Sessions, free hours and what they paid', needs: 'paid', old: ['Octopus sessions'] }
    ] },
    { key: 'heating', name: 'Heating', icon: 'thermo', pages: [
      { href: 'heating.html', name: 'Heating', purpose: 'Zones, schedules, boost' }
    ] },
    { key: 'cameras', name: 'Cameras', icon: 'camera', needs: 'camera', pages: [
      { href: 'cameras.html', name: 'Live', purpose: 'Every camera, live', alone: 'Cameras' },
      { href: 'recordings.html', key: true, name: 'Recordings', purpose: 'Play back what the cameras recorded', needs: 'recordings' }
    ] },
    { key: 'whatson', name: 'What\u2019s on', icon: 'plug', pages: [
      { href: 'active.html', name: 'What\u2019s on', purpose: 'Everything you can switch, on or off', old: ['Active'] }
    ] },
    { key: 'history', name: 'History', icon: 'clock', pages: [
      { href: 'timeline.html', key: true, name: 'Day', purpose: 'Replay a day', alone: 'History', old: ['Timeline'] },
      { href: 'timeline.html?view=nights', key: true, name: 'Nights', purpose: 'Who the bedroom sensors saw', needs: 'presence', old: ['Presence'] },
      { href: 'timeline.html?view=chart', key: true, name: 'Chart', purpose: 'Anything the house has recorded, drawn', alone: 'Chart a reading', old: ['Graphs'] },
      { href: 'timeline.html?view=diary', key: true, name: 'Diary', purpose: 'Locks, doors, leaks and alarms', alone: 'House diary', old: ['Activity'] },
      { href: 'trips.html', key: true, name: 'Trips', purpose: 'A map of each trip, where the stops were', needs: 'trips' }
    ] },
    { key: 'system', name: 'System', icon: 'gear', pages: [
      { href: 'system-health.html', key: true, name: 'Health', purpose: 'Server, plugins, devices, automation', old: ['System'] },
      { href: 'devices.html', key: true, name: 'Devices', purpose: 'Computers, network, home and media, with what needs a look first' },
      { href: 'alerts.html', key: true, name: 'Alerts', purpose: 'Your rules, errors in the log' },
      { href: 'wifi.html', key: true, name: 'Wi-Fi', purpose: 'Access points and their health', old: ['WiFi'] },
      { href: 'automation.html', key: true, name: 'Automation', purpose: 'Variables, schedules, triggers' },
      { href: 'eventlog.html', key: true, name: 'Event log', purpose: 'What Indigo has done today, line by line' },
      { href: 'settings.html', key: true, name: 'Settings', purpose: 'Cameras, favourites, rooms' },
      { href: 'menu.html#screen', name: 'This screen', purpose: 'Look, sign-in, wall panel' }
    ] }
  ];

  /* The page that lists every page. It belongs to no section. */
  var EVERY = { href: 'menu.html', name: 'Every page', purpose: 'Every section and page', old: ['Menu'] };

  /* Pages that open from another page, and light it up. */
  var DETAILS = { 'room.html': 'menu.html?g=rooms', 'meter.html': 'plugs.html', 'wifi-ap.html': 'wifi.html' };

  /* Every page that only sends you on, and the page it opens. A favourite that still names one is drawn as the one it
     opens, and so is "Open this device on"; a wall panel set to open on one is at home there (panelAtHome). */
  var MOVED = { 'mains.html': 'plugs.html', 'cost.html': 'money.html', 'savings.html': 'money.html', 'carbon.html': 'energy.html', 'laundry.html': 'energy.html',
    'activity.html': 'timeline.html?view=diary', 'history.html': 'timeline.html?view=chart', 'presence.html': 'timeline.html?view=nights' };

  /* The bar at a phone's foot: the first four of these that exist, then More. */
  var BAR = ['home', 'rooms', 'energy', 'cameras', 'heating', 'whatson', 'history'];

  /* ---- the list ------------------------------------------------------- */

  function has(need, cfg, cams) {
    if (need === 'sigen') return cfg.sigenAvailable !== false;
    // Only a plugin that has read the figures for some hours says that there is nothing: until then the page is there.
    if (need === 'paid') return cfg.sigenAvailable !== false && cfg.paidOnTop !== false;
    if (need === 'levoit') return cfg.levoitAvailable !== false;
    // A weather station, or a forecast: with neither the page has nothing to say. A plugin that does not say leaves it there.
    if (need === 'weather') return cfg.weather !== false;
    if (need === 'recordings') return cfg.recordings === true;
    if (need === 'trips') return cfg.trips === true;
    // The script that watches the rooms by night. An older plugin says nothing of it.
    if (need === 'presence') return (cfg.scripts || {}).presence !== false;
    if (need === 'charger') return cfg.charger === true;
    // A plugin before 3.114.0 does not say: both pages stay.
    if (need === 'floorPlan') return cfg.floorPlan !== false;
    if (need === 'scenes') return cfg.scenes !== false;
    // Only a list the plugin really published can say there is no camera.
    if (need === 'camera') return !(cams && Array.isArray(cams.hosts) && cams.hosts.length === 0);
    return true;
  }

  /* A guest's device is given readings and no key: the pages marked `key` had
     nothing for it but an empty card, or sent it back to Home without a word.
     Read here, because the frame is drawn before dashboards-auth.js has run. */
  function isGuest() {
    var own = root.INDIGO_CONFIG || {};
    if (own.guestToken || own.apiKey) return !!own.guestToken;
    try {
      var kept = JSON.parse(root.localStorage.getItem('indigo_config') || 'null') || {};
      return !kept.apiKey && !!root.localStorage.getItem('dash_guest');
    } catch (e) { return false; }          // a private window
  }

  /* The sections and pages this install has, in order, as copies. */
  function sections(cfg, cams) {
    var c = cfg || root.INDIGO_CONFIG || {};
    var k = cams === undefined ? root.CAMERA_CONFIG : cams;
    var guest = cfg ? !!cfg.guestToken : isGuest();
    var out = [];
    SECTIONS.forEach(function (s) {
      if (s.needs && !has(s.needs, c, k)) return;
      var pages = s.pages.filter(function (p) { return !(guest && p.key) && (!p.needs || has(p.needs, c, k)); });
      if (!pages.length) return;
      var first = pages.filter(function (p) { return !p.door; })[0] || pages[0];
      // The doors are on Now: a house without an inverter has not got it, and its lists name every page.
      out.push({ key: s.key, name: s.name, icon: s.icon, href: first.href, pages: pages.map(function (p) {
        return { href: p.href, name: p.name, alone: p.alone || p.name, old: p.old || [], door: !!p.door && has('sigen', c, k),
                 purpose: (p.plain && c.sigenAvailable === false) ? p.plain : p.purpose };
      }) });
    });
    return out;
  }

  /* Every page by itself, in order. */
  function pages(cfg, cams) {
    var out = [];
    sections(cfg, cams).forEach(function (s) {
      s.pages.forEach(function (p) {
        out.push({ href: p.href, name: p.alone, purpose: p.purpose, old: p.old, section: s.key, sectionName: s.name, icon: s.icon });
      });
    });
    return out;
  }

  /* A page's entry by its address, whatever the install has: for a favourite
     pinned to a page, which keeps its name even when the page is not offered. */
  function page(href) {
    if (MOVED[href]) return page(MOVED[href]);
    if (href === EVERY.href) return { href: href, name: EVERY.name, purpose: EVERY.purpose };
    for (var i = 0; i < SECTIONS.length; i++) {
      var ps = SECTIONS[i].pages;
      for (var j = 0; j < ps.length; j++) {
        if (ps[j].href === href) return { href: href, name: ps[j].alone || ps[j].name, purpose: ps[j].purpose, icon: SECTIONS[i].icon };
      }
    }
    return null;
  }

  /* The pages a favourite can open: every page, and the list of them. */
  function favouritePages(cfg, cams) {
    var out = pages(cfg, cams).filter(function (p) { return p.href !== 'index.html' && p.href !== 'menu.html#screen'; })
      .map(function (p) { return { href: p.href, name: p.name }; });
    out.push({ href: EVERY.href, name: EVERY.name });
    return out;
  }

  /* Where an address is: {section, href, detail}. section '' is Every page. */
  function current(path, search, hash) {
    var file = String(path || '').replace(/^.*\//, '') || 'index.html';
    var q = String(search || '');
    var href = file, detail = false;
    if (file === 'menu.html') {
      if (/(^|[?&])g=rooms(&|$)/.test(q)) href = 'menu.html?g=rooms';
      else if (String(hash || '') === '#screen') href = 'menu.html#screen';
      else return { section: '', href: 'menu.html', detail: false };
    } else if (file === 'timeline.html') {
      // Four pages in one file. One that this house has not got is the first of them, as it is on the page itself.
      var view = (/(?:^|[?&])view=(nights|chart|diary)(?:&|$)/.exec(q) || [])[1];
      if (view && (view !== 'nights' || has('presence', root.INDIGO_CONFIG || {}))) href += '?view=' + view;
    } else if (DETAILS[file]) {
      href = DETAILS[file];
      detail = true;
    } else if (file === 'heating.html' && /(^|[?&])zone=/.test(q)) {
      detail = true;
    }
    for (var i = 0; i < SECTIONS.length; i++) {
      var found = SECTIONS[i].pages.some(function (p) { return p.href === href; });
      if (found) return { section: SECTIONS[i].key, href: href, detail: detail };
    }
    return { section: '', href: href, detail: detail };
  }

  /* The four sections in the phone's bar. */
  function barKeys(list) {
    var keys = list.map(function (s) { return s.key; });
    return BAR.filter(function (k) { return keys.indexOf(k) >= 0; }).slice(0, 4);
  }

  /* ---- words ----------------------------------------------------------- */

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* A moment on the house's clock, as a person writes it: "9:40pm", "6pm",
     "noon", and the day as well when it is not today: "Monday 9:40pm". Six
     days or more away, either way, a weekday alone would be taken for this
     week's, so the date is said, and the year when it is not this one:
     "Monday 14 December 9:40pm" (F-199). In a column of times (`column`) the
     minutes stay on the hour, "6:00pm". No moment gives "". The one clock for
     the pages: do not write another. */
  function houseAt(ms) {
    var ui = root.DashUI;
    return ui && ui.houseDate ? ui.houseDate(ms) : new Date(ms);
  }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function clockWords(ms, nowMs, column) {
    if (ms == null || !isFinite(ms)) return '';
    var d = houseAt(ms), n = houseAt(nowMs == null ? Date.now() : nowMs);
    var h = d.getHours(), m = d.getMinutes(), mm = ':' + (m < 10 ? '0' : '') + m;
    var t = ((h % 12) || 12) + (m || column ? mm : '') + (h < 12 ? 'am' : 'pm');
    if (!m && h % 12 === 0 && !column) t = h ? 'noon' : 'midnight';
    if (d.toDateString() === n.toDateString()) return t;
    // whole days on the calendar, so that the night the clocks change is one day
    var away = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    var date = Math.abs(away) < 6 ? '' : ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() === n.getFullYear() ? '' : ' ' + d.getFullYear());
    return DAYS[d.getDay()] + date + ' ' + t;
  }

  /* What the frame says for the readings of a page. Each source is
     {at, stale, why}: the last reading's time (0 for none), whether it has
     stopped, and 'unreachable' when the house gave no answer at all. One
     stopped source is enough: the oldest such reading is the one named. */
  function liveWords(list, nowMs, away) {
    var stale = list.filter(function (s) { return s && s.stale; });
    if (stale.length) {
      var at = 0;
      away = false;
      stale.forEach(function (s) {
        if (s.at && (!at || s.at < at)) at = s.at;
        if (s.why === 'unreachable') away = true;
      });
      var first = away ? 'Can\u2019t reach the house.' : 'Out of date.';
      var then = at ? 'Last reading ' + clockWords(at, nowMs) + '.' : 'No reading yet.';
      return { stale: true, words: at ? 'Last read ' + clockWords(at, nowMs) : 'No reading', strip: first + ' ' + then };
    }
    var newest = 0, waiting = false;
    list.forEach(function (s) {
      if (s && s.waiting) waiting = true;
      else if (s && s.at > newest) newest = s.at;
    });
    // Nothing fresh since the page was shown again: an old reading is not live.
    if (!newest && waiting) return { stale: false, waiting: true, words: 'Checking', strip: '' };
    // The house gave no answer just now, so the reading is the last one, however
    // young (F-001). The strip still waits until the page is out of date: one
    // look that got no answer must not move the page under a finger.
    if (newest && away) return { stale: true, words: 'Last read ' + clockWords(newest, nowMs), strip: '' };
    return { stale: false, words: newest ? 'Live, ' + clockWords(newest, nowMs) : '', strip: '' };
  }

  /* ---- what this screen has chosen, before the first paint ------------- */
  /* The glass look and the size of the text are put on <html> here, straight
     after <body>. Put on by a script at the page's foot, the plain look showed
     first at every page, and a larger text would have made the page jump.
     The choice of look, and its switch, are in dashboards-ui.js (lookSwitch).

     The size: every text is in rem, so one percentage on <html> sets them all,
     and a browser's own text setting still counts under it. With nothing
     chosen an iPhone's or iPad's own text size counts (F-194): it reaches a
     web page only through Apple's font names, of which -apple-system-body is
     17 px at the usual setting. Never on a Mac, where that font is 13 px. From
     100% to 150%: that is what the pages are measured at. */
  var TEXT_KEY = 'dashboards_text', PHONE_KEY = 'dashboards_text_phone', LOOK_KEY = 'dashboards_look';
  var TEXT_SIZES = ['100', '115', '130', '150'], BODY_PX = 17, LEAST = 100, MOST = 150;
  var chosen = '';                          // for this page, where the browser keeps nothing

  function kept(key) { try { return root.localStorage.getItem(key); } catch (e) { return null; } }
  function keep(key, value) {
    try {
      if (value) root.localStorage.setItem(key, value); else root.localStorage.removeItem(key);
      return (root.localStorage.getItem(key) || '') === value;
    } catch (e) { return false; }           // a private window
  }
  /* "iPhone", "iPad" or "": whose own text size can be read. An iPad says it is a Mac. */
  function hand() {
    var n = root.navigator || {};
    if (!(n.maxTouchPoints > 0) || !root.CSS || !root.CSS.supports || !root.CSS.supports('font', '-apple-system-body')) return '';
    return /iPhone|iPod/.test(n.userAgent || '') ? 'iPhone' : 'iPad';
  }
  function within(pct) { return Math.max(LEAST, Math.min(MOST, Math.round(pct))); }
  function phonePct() {
    if (!hand()) return LEAST;
    var last = Number(kept(PHONE_KEY)) || LEAST, px = 0;
    try {
      var e = doc.createElement('span');
      e.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body';
      doc.body.appendChild(e);
      px = parseFloat(root.getComputedStyle(e).fontSize);
      doc.body.removeChild(e);
    } catch (e) { px = 0; }
    if (!(px > 0)) return within(last);     // not to be read just now: as it was
    var now = within(px / BODY_PX * 100);
    if (now !== last) keep(PHONE_KEY, now === LEAST ? '' : String(now));
    return now;
  }
  function textChoice() {
    var v = kept(TEXT_KEY) || chosen;
    return TEXT_SIZES.indexOf(v) >= 0 ? v : '';
  }
  /* True where the size on the screen has changed. */
  function putText() {
    var to = Number(textChoice()) || phonePct(), css = to === LEAST ? '' : to + '%', style = doc.documentElement.style;
    if (style.fontSize === css) return false;
    style.fontSize = css;
    return true;
  }
  function tellSize() { if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event('resize')); }
  /* Choose a size for this browser, '' for its own, and show it at once. True where the browser keeps the choice. */
  function setText(size) {
    chosen = TEXT_SIZES.indexOf(size) >= 0 ? size : '';
    var held = keep(TEXT_KEY, chosen);
    if (putText()) tellSize();
    return held;
  }
  function dress() {
    if (!doc || !doc.documentElement || !doc.documentElement.style) return;
    if (kept(LOOK_KEY) === 'glass') doc.documentElement.setAttribute('data-look', 'glass');
    putText();
    // Changed in the phone's own settings meanwhile.
    var again = function () { if (!doc.hidden && putText()) tellSize(); };
    doc.addEventListener('visibilitychange', again);
    if (root.addEventListener) root.addEventListener('pageshow', again);
  }

  /* ---- Find (3.115.0) --------------------------------------------------- */
  /* A box that takes you to a page, a room, a thing, a scene or a setting: see
     dashboards-find.js, which is fetched when it is first opened. Until then
     it costs a button. Where it cannot be had the button is a plain link to
     Every page. */
  var FIND_FILE = 'dashboards-find.js', FIND_WAIT_MS = 10000;
  var finding = false, noFind = false;
  function canFind() {
    var d = root.HTMLDialogElement;
    return !noFind && Boolean(d && d.prototype && d.prototype.showModal);
  }
  function findButton(cls, words, from) {
    if (!canFind()) return link(EVERY.href, words, cls, 'search');
    var b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog');
    b.appendChild(icon('search'));
    b.appendChild(el('span', 'dn-name', words));
    b.addEventListener('click', function () { openFind(from || b); });
    return b;
  }
  /* from: what has the keyboard back when it is closed. */
  function openFind(from) {
    if (!canFind() || finding) return;
    setOpen(false);
    if (root.DashFind) { root.DashFind.open(from); return; }
    finding = true;
    var s = doc.createElement('script'), late = 0;
    var gone = function () {
      if (!finding) return;
      finding = false;
      noFind = true;
      render();
      var b = seen('.dn-find') || seen('.dn-more');
      if (b) b.focus();
    };
    s.setAttribute('onerror', 'void 0');    // what became of it is said here, not by partMissing
    s.addEventListener('error', gone);
    s.addEventListener('load', function () {
      if (!finding) return;
      if (!root.DashFind) return gone();
      finding = false;
      if (root.clearTimeout) root.clearTimeout(late);
      root.DashFind.open(from);
    });
    s.src = FIND_FILE;
    doc.body.appendChild(s);
    if (root.setTimeout) late = root.setTimeout(gone, FIND_WAIT_MS);
  }
  /* The first such thing that is on the screen. */
  function seen(sel) {
    return Array.prototype.filter.call(doc.querySelectorAll(sel), function (e) { return !e.getClientRects || e.getClientRects().length; })[0] || null;
  }
  /* "/" and Cmd+K, Ctrl+K elsewhere. Not while something is being typed or
     chosen, nor over another sheet or the night clock, nor where the frame is
     put away. A "/" may need Shift, as on a German keyboard. */
  var MAC = /Mac|iPhone|iPad/.test((root.navigator && root.navigator.platform) || '');
  function findKey(e) {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || !canFind()) return false;
    var slash = e.key === '/' && !e.metaKey && !e.ctrlKey;
    var k = (e.key === 'k' || e.key === 'K') && !e.shiftKey && (MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
    if (!slash && !k) return false;
    var at = doc.activeElement, tag = (at && at.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/.test(at.type || '')) return false;
    if (at && at.isContentEditable) return false;
    return !doc.querySelector('dialog[open]') && !doc.getElementById('dash-night') && Boolean(seen('.dash-nav'));
  }
  /* The place for the button in the head of Every page. */
  function findSlot() {
    var slot = doc.querySelector('[data-dn-find]');
    if (!slot) return;
    slot.textContent = '';
    if (here().href === EVERY.href) slot.appendChild(findButton('dn-seek', 'Find'));
  }

  /* ---- the frame ------------------------------------------------------- */

  var sources = {};
  var open = false;

  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function icon(name) {
    var s = el('span', 'dn-ico');
    s.setAttribute('aria-hidden', 'true');
    if (root.DashIcons && root.DashIcons.svg) s.innerHTML = root.DashIcons.svg(name, 20);
    return s;
  }
  function link(href, name, cls, ico) {
    var a = el('a', cls);
    a.href = href;
    if (ico) a.appendChild(icon(ico));
    a.appendChild(el('span', 'dn-name', name));
    return a;
  }
  function here() {
    var l = root.location || {};
    return current(l.pathname, l.search, l.hash);
  }
  function siteName() {
    var c = root.INDIGO_CONFIG || {};
    return String(c.siteName || '').trim() || 'Dashboards';
  }

  /* The pages named under a section: a door's page only while it is open. */
  function shown(s, at) {
    return s.pages.filter(function (p) { return !p.door || p.href === at.href; });
  }

  /* One page's link in a section's own list or row. */
  function subLink(p, at) {
    var a = link(p.href, p.name, 'dn-page');
    if (p.href === at.href) a.setAttribute('aria-current', at.detail ? 'true' : 'page');
    return a;
  }

  function build(nav) {
    var list = sections(), at = here(), bar = barKeys(list);
    var mine = null;
    list.forEach(function (s) { if (s.key === at.section) mine = s; });
    nav.textContent = '';
    var site = el('a', 'dn-site', siteName());
    site.href = 'index.html';
    nav.appendChild(site);
    var find = findButton('dn-find', 'Find');
    if (find.tagName === 'BUTTON') {
      find.setAttribute('aria-keyshortcuts', MAC ? '/ Meta+K' : '/ Control+K');
      var key = el('span', 'dn-key', '/');
      key.setAttribute('aria-hidden', 'true');
      find.appendChild(key);
    }
    nav.appendChild(find);

    var box = el('div', 'dn-list');
    list.forEach(function (s) {
      var a = link(s.href, s.name, 'dn-sec' + (bar.indexOf(s.key) < 0 ? ' dn-rest' : ''), s.icon);
      a.setAttribute('data-section', s.key);
      if (s === mine) a.setAttribute('aria-current', at.href === s.href && !at.detail ? 'page' : 'true');
      box.appendChild(a);
      var under = s === mine ? shown(s, at) : [];
      if (under.length > 1) {
        var sub = el('div', 'dn-sub');
        under.forEach(function (p) { sub.appendChild(subLink(p, at)); });
        box.appendChild(sub);
      }
    });

    // A phone has this under More.
    var all = link(EVERY.href, EVERY.name, 'dn-sec dn-rest dn-all', 'clipboard');
    if (at.href === 'menu.html') all.setAttribute('aria-current', 'page');
    box.appendChild(all);

    var more = el('button', 'dn-more');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', 'dash-more');
    more.appendChild(icon('clipboard'));
    more.appendChild(el('span', 'dn-name', 'More'));
    // More is the chosen one on any page the bar itself does not hold.
    if (bar.indexOf(at.section) < 0) more.setAttribute('data-current', 'true');
    box.appendChild(more);
    nav.appendChild(box);

    var live = el('p', 'dn-live');
    live.setAttribute('data-dn-live', '');
    nav.appendChild(live);

    var panel = el('div', 'dn-panel');
    panel.id = 'dash-more';
    panel.hidden = true;
    panel.appendChild(findButton('dn-item dn-seek', 'Find a page, a room or a thing', more));
    list.forEach(function (s) {
      if (bar.indexOf(s.key) >= 0) return;
      var a = link(s.href, s.name, 'dn-item', s.icon);
      if (s === mine && at.href !== 'menu.html#screen') a.setAttribute('aria-current', 'true');
      panel.appendChild(a);
    });
    var every = link(EVERY.href, EVERY.name, 'dn-item dn-every', 'clipboard');
    if (at.href === 'menu.html') every.setAttribute('aria-current', 'page');
    panel.appendChild(every);
    var screen = link('menu.html#screen', 'This screen', 'dn-item', 'gear');
    if (at.href === 'menu.html#screen') screen.setAttribute('aria-current', 'page');
    panel.appendChild(screen);
    nav.appendChild(panel);

    more.addEventListener('click', function () { setOpen(!open); });
    panel.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== panel) {
        if (t.tagName === 'A') { setOpen(false); return; }
        t = t.parentNode;
      }
    });
    open = false;
    // A phone on its side has room for half the rail: the chosen section is
    // brought into sight, and the page itself stays where it is.
    var chosen = nav.querySelector('.dn-sec[aria-current]');
    if (chosen && nav.scrollHeight > nav.clientHeight) {
      nav.scrollTop = Math.max(0, chosen.offsetTop + chosen.offsetHeight + 8 - nav.clientHeight);
    }
  }

  function setOpen(to, focusBack) {
    var panel = doc.getElementById('dash-more');
    var nav = doc.getElementById('dash-nav');
    var more = nav && nav.querySelector('.dn-more');
    open = Boolean(to && panel && more);
    if (!panel || !more) return;
    panel.hidden = !open;
    more.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open && focusBack) more.focus();
    // Only while it may be needed: a touch that has to wait for a listener is
    // a page that is slower to scroll. The press that closes the sheet is
    // still on its way when this runs.
    if (open) doc.addEventListener('touchstart', hold, HOLD);
    else if (root.setTimeout) root.setTimeout(function () { if (!open) doc.removeEventListener('touchstart', hold, HOLD); }, 500);
  }

  /* The press that closes the sheet does nothing else: a door or a slider may
     be under it. A slider moves with the finger itself, before any click, so
     the touch is stopped as well as the click. The bar's own links still work. */
  var swallow = false, HOLD = { capture: true, passive: false };
  function hold(e) {
    if (!swallow) return;
    e.preventDefault();
    if (e.type === 'touchstart') swallow = false;       // no click follows one that was stopped
  }

  /* The row of a section's pages under the title, for a tablet and a phone.
     A page that has its own place for it says so with data-dn-row. */
  function buildRow() {
    var at = here(), mine = null;
    sections().forEach(function (s) { if (s.key === at.section) mine = s; });
    var under = mine ? shown(mine, at) : [];
    var slot = doc.querySelector('[data-dn-row]');
    var head = doc.querySelector('body > header.topbar');
    if (under.length < 2 || (!slot && !head)) {
      if (slot) slot.textContent = '';
      return;
    }
    if (!slot) {
      slot = el('nav', 'dn-row');
      slot.setAttribute('data-dn-row', '');
      head.parentNode.insertBefore(slot, head.nextSibling);
    }
    slot.className = 'dn-row';
    slot.setAttribute('aria-label', 'Pages in ' + mine.name);
    slot.textContent = '';
    under.forEach(function (p) { slot.appendChild(subLink(p, at)); });
  }

  /* The strip for a page that has stopped. Made empty with the frame, so that
     a screen reader is already listening when its words arrive. */
  function strip() {
    var s = doc.getElementById('dash-stale');
    if (s || !doc.body) return s;
    s = el('div', 'dn-stale');
    s.id = 'dash-stale';
    s.setAttribute('role', 'status');
    var nav = doc.getElementById('dash-nav');
    doc.body.insertBefore(s, nav ? nav.nextSibling : doc.body.firstChild);
    return s;
  }

  function paintLive() {
    if (!doc) return;
    var list = Object.keys(sources).map(function (k) { return sources[k]; });
    var g = root.DashGate;
    var w = liveWords(list, undefined, Boolean(g && g.reason && g.reason() === 'unreachable'));
    var s = strip();
    if (s && s.textContent !== w.strip) s.textContent = w.strip;
    // The head's quiet line has its place for the words on a phone.
    var status = doc.querySelector('body > header.topbar .topbar-status');
    if (status && !status.querySelector('[data-dn-live]')) {
      var inline = el('span', 'dn-inline');
      inline.setAttribute('data-dn-live', '');
      status.appendChild(inline);
    }
    Array.prototype.forEach.call(doc.querySelectorAll('[data-dn-live]'), function (slot) {
      var text = w.words;
      slot.classList.toggle('dn-old', w.stale);
      slot.classList.toggle('dn-wait', Boolean(w.waiting));
      if (slot.getAttribute('data-words') === text && (slot.firstChild || !text)) return;
      slot.setAttribute('data-words', text);
      slot.textContent = '';
      if (!text) return;
      var dot = el('i', 'dn-dot');
      dot.setAttribute('aria-hidden', 'true');
      slot.appendChild(dot);
      slot.appendChild(el('span', '', text));
    });
  }

  /* A page, or DashUI.liveness for it, says how its readings stand. */
  function live(id, state) {
    if (state) sources[id] = { at: Number(state.at) || 0, stale: Boolean(state.stale), why: state.why || '',
                               waiting: Boolean(state.waiting) };
    else delete sources[id];
    paintLive();
  }

  function render() {
    if (!doc || !doc.body) return;
    var nav = doc.getElementById('dash-nav');
    if (!nav) return;
    build(nav);
    buildRow();
    findSlot();
    paintLive();
  }

  function start() {
    if (!doc || !doc.body) return;
    var nav = doc.getElementById('dash-nav');
    if (!nav) return;                       // guest, setup: no frame
    build(nav);
    var ready = function () { buildRow(); findSlot(); paintLive(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready);
    else ready();
    doc.addEventListener('keydown', function (e) {
      swallow = false;                      // a key's own press is never the tap below
      if (open && (e.key === 'Escape' || e.key === 'Esc')) { e.preventDefault(); setOpen(false, true); }
      else if (findKey(e)) { e.preventDefault(); openFind(null); }
    });
    var outside = function (e) {
      swallow = false;
      if (!open) return;
      var t = e.target, bar = false;
      while (t) {
        if (t.id === 'dash-more' || (t.className && String(t.className).indexOf('dn-more') >= 0)) return;
        if (t.id === 'dash-nav') bar = true;
        t = t.parentNode;
      }
      setOpen(false);
      swallow = !bar;
    };
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('mousedown', hold, true);
    doc.addEventListener('pointercancel', function () { swallow = false; }, true);
    doc.addEventListener('click', function (e) {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    if (root.addEventListener) root.addEventListener('hashchange', render);
  }

  /* A script or a sheet that did not arrive leaves the page half made: grey
     bars for good, and nothing to say why (3.109.0). So the page says it and
     loads itself again, soon at first and then every two minutes. One with an
     onerror of its own (config.js) has its own words. So does a page whose own
     lines stopped half way (3.110.0): the last of them is the mark "whole". */
  var AGAIN_S = [4, 10, 30, 60, 120], TRIES = 'dash_part_tries';
  var missing = false;
  function partMissing(cut) {
    if (missing) return;
    missing = true;
    var tries = 0, said = null;
    try { tries = Number(root.sessionStorage.getItem(TRIES)) || 0; root.sessionStorage.setItem(TRIES, String(tries + 1)); } catch (e) { /* private window */ }
    var tell = function () {
      var main = doc.querySelector('main') || doc.querySelector('.container') || (cut === true && doc.body), p = main && doc.createElement('p');
      if (!p) return false;
      p.className = 'dn-missing';
      p.setAttribute('role', 'status');
      p.textContent = 'Part of this page did not arrive. Trying again.';
      main.insertBefore(p, main.firstChild);
      said = p;
      return true;
    };
    if (!tell()) doc.addEventListener('DOMContentLoaded', tell);        // the page has no place for it yet
    root.setTimeout(function () {
      if (cut !== true || !doc.getElementById('whole')) { root.location.reload(); return; }
      if (said) said.parentNode.removeChild(said);                       // the rest came after all
      missing = false;
      try { root.sessionStorage.removeItem(TRIES); } catch (e) { /* private window */ }
    }, AGAIN_S[Math.min(tries, AGAIN_S.length - 1)] * 1000);
  }
  /* Chrome gives a sheet that did not arrive as one with no rules, or as one
     that will not show them. Safari gives none. */
  function arrived(link) { try { return link.sheet.cssRules.length > 0; } catch (e) { return false; } }
  /* A line that breaks off in the middle of the page's own lines. Chrome then
     says nothing for good, and nor does Safari: the page goes on "loading". So
     its length is looked at each second until the mark is there, and one that
     has not grown for ten is not coming. What grows is the number of parts, or
     the last script's text. A script that the page waits for has an end of its
     own, and on a slow line it may take longer. */
  var CUT_MS = 10000;
  function watchLength() {
    var was = -1, since = Date.now();
    (function look() {
      if (missing || doc.getElementById('whole')) return;
      var lines = doc.getElementsByTagName('script'), last = lines[lines.length - 1];
      var n = doc.getElementsByTagName('*').length * 1e7 + ((last && last.textContent) || '').length;
      if (n !== was || waited(last)) { was = n; since = Date.now(); }
      else if (Date.now() - since >= CUT_MS) return partMissing(true);
      root.setTimeout(look, 1000);
    })();
  }
  function waited(e) {
    var got = root.performance;
    if (!e || !e.src || !got || !got.getEntriesByName) return false;
    return !got.getEntriesByName(e.src).length;
  }
  function watchParts() {
    if (!root.addEventListener) return;
    if (doc.getElementsByTagName) watchLength();
    root.addEventListener('error', function (e) {
      var t = e && e.target, tag = t && t.tagName;
      if ((tag === 'SCRIPT' || (tag === 'LINK' && /stylesheet/.test(t.rel))) && !t.hasAttribute('onerror')) partMissing();
    }, true);
    doc.addEventListener('DOMContentLoaded', function () { if (!doc.getElementById('whole')) partMissing(); });
    // Those that stand above this script had failed before anybody listened.
    root.addEventListener('load', function () {
      var sheets = doc.querySelectorAll('link');
      for (var i = 0; i < sheets.length; i++) if (/stylesheet/.test(sheets[i].rel) && !arrived(sheets[i])) partMissing();
      if (!root.DashIcons) partMissing();
      if (!missing) try { root.sessionStorage.removeItem(TRIES); } catch (e) { /* private window */ }
    });
  }

  var api = {
    SECTIONS: SECTIONS, EVERY: EVERY, DETAILS: DETAILS, MOVED: MOVED, BAR: BAR,
    sections: sections, pages: pages, page: page, favouritePages: favouritePages,
    current: current, barKeys: barKeys, clockWords: clockWords, liveWords: liveWords,
    textSizes: TEXT_SIZES, textChoice: textChoice, setText: setText, hand: hand,
    findSlot: findSlot, find: openFind,
    live: live, render: render, close: function () { setOpen(false); }
  };
  root.DashNav = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  watchParts();
  try { dress(); } catch (e) { /* its size and look must never stop a page */ }
  try { start(); } catch (e) {
    // The plain link home in the page stays, so a fault here strands nobody.
    if (root.console) root.console.error('[dashboards-nav] frame not built:', e);
  }
})(typeof window !== 'undefined' ? window : this);
