/*
 * Filename:    dashboards-home.js
 * Description: The page this browser opens on (3.101.0, CliveS 15-12-2026).
 *              Each screen can open on its own page: the kitchen tablet on
 *              the Kitchen, a phone on Energy, another on Night check. The
 *              choice is this browser's own, kept in localStorage under
 *              dashboards_home, like the look and the wall panel.
 *
 *              Loaded in the <head> of the Home page (index.html), so the
 *              move happens before the Home page draws anything, and on the
 *              Menu page, which offers the choice. The Home page moves on
 *              only when the dashboards are being OPENED - no page of the
 *              dashboards led here in this tab - so the Home button in the
 *              top bar still opens the usual Home page. index.html?home=1
 *              (what a wall panel left alone goes back to) always moves on.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        24-12-2026
 * Version:     1.5 (3.115.0: not while a page is waiting for a key, DashPair);
 *              1.4 (3.114.0: History's Nights, Chart and Diary);
 *              1.3 (3.102.0: the Automation page);
 *              1.2 (the Home page says it is moving on);
 *              1.1 (the review: only pages that exist, a room page needs its room)
 */
(function (root) {
  'use strict';

  var KEY = 'dashboards_home';
  var SEEN = 'dashboards_home_seen';   // sessionStorage: this tab has opened once

  // A page of the dashboards, with at most a room name or a page of History. Only the pages that
  // exist (a test holds this list to the files and the Menu page's tiles),
  // so a page renamed in a later release reads as no choice rather than
  // sending a Home Screen app, which has no address bar, to a missing page.
  // Never Home itself, the first-run setup or the guest page.
  // History is one file with four pages, told apart by ?view= (3.114.0).
  var SHAPE = /^([a-z0-9][a-z0-9-]*\.html)(\?room=[^&#]+|\?view=(?:nights|chart|diary))?$/;
  var PAGES = ['active.html', 'activity.html', 'alerts.html', 'automation.html', 'battery.html',
    'bill.html', 'cameras.html', 'carbon.html', 'charger.html', 'cost.html', 'devices.html', 'ecowitt.html',
    'energy-history.html', 'energy.html', 'eventlog.html', 'floorplan.html', 'flow.html', 'heating.html',
    'history.html', 'laundry.html', 'levoit.html', 'mains.html', 'menu.html', 'meter.html',
    'money.html', 'nightcheck.html', 'plan.html', 'plugs.html', 'presence.html', 'recordings.html',
    'room.html', 'savings.html', 'scenes.html', 'sessions.html', 'settings.html', 'solar.html',
    'system-health.html', 'timeline.html', 'trips.html', 'wifi-ap.html', 'wifi.html'];

  function valid(href) {
    var m = SHAPE.exec(String(href || ''));
    if (!m || PAGES.indexOf(m[1]) < 0) return false;
    // A room page needs its room, and only a room page has one; only History has views.
    var room = /^\?room=/.test(m[2] || '');
    if ((m[1] === 'room.html') !== room || (m[2] && !room && m[1] !== 'timeline.html')) return false;
    if (room) { try { decodeURIComponent(m[2].slice(6)); } catch (e) { return false; } }
    return true;
  }

  function get() {
    try {
      var v = root.localStorage && root.localStorage.getItem(KEY);
      return valid(v) ? v : '';
    } catch (e) { return ''; }
  }

  /* '' or anything not a page goes back to the usual Home page. */
  function set(href) {
    try {
      if (!root.localStorage) return get();
      if (valid(href)) root.localStorage.setItem(KEY, href);
      else root.localStorage.removeItem(KEY);
    } catch (e) { /* for this visit only */ }
    return get();
  }

  /* Did one of the dashboards' own pages lead here? */
  function fromOurPages(referrer, here) {
    try {
      if (!referrer) return false;
      var r = new URL(referrer), h = new URL(here);
      if (r.origin !== h.origin) return false;
      var dir = h.pathname.replace(/[^\/]*$/, '');
      return r.pathname.indexOf(dir) === 0;
    } catch (e) { return false; }
  }

  /* Where the Home page should send this visit, or '' to stay. Pure, so it
     can be tested: c = {home, search, referrer, href, seen, asked}. `asked`: a
     page was opened with no key, and Home goes on to that one (DashPair). */
  function target(c) {
    if (!valid(c.home) || c.asked) return '';
    if (/(?:^|[?&])home=1(?:&|$)/.test(String(c.search || '').replace(/^\?/, ''))) return c.home;
    if (/(?:^|[?&])hub=1(?:&|$)/.test(String(c.search || '').replace(/^\?/, ''))) return '';
    if (c.seen) return '';
    if (fromOurPages(c.referrer, c.href)) return '';
    return c.home;
  }

  /* Run in the Home page's <head>. */
  function onHomePage() {
    try {
      var loc = root.location;
      var seen = false, asked = false;
      try { asked = Boolean(root.sessionStorage && root.sessionStorage.getItem('dash_asked')); } catch (e) { /* no store */ }
      try { seen = root.sessionStorage && root.sessionStorage.getItem(SEEN) === '1'; } catch (e) { /* no store */ }
      var go = target({
        home: get(), search: loc.search, seen: seen, asked: asked,
        referrer: root.document ? root.document.referrer : '', href: loc.href,
      });
      try { if (root.sessionStorage) root.sessionStorage.setItem(SEEN, '1'); } catch (e) { /* no store */ }
      if (go) {
        // The rest of the Home page still loads for a moment; tell it not to
        // start anything that the move would cut off (dashboards-alerts.js).
        root.DASH_HOME_LEAVING = true;
        loc.replace(go);
      }
    } catch (e) { /* the Home page must always be able to load */ }
  }

  var API = { KEY: KEY, PAGES: PAGES, valid: valid, get: get, set: set, target: target, fromOurPages: fromOurPages, onHomePage: onHomePage };
  root.DashHome = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
