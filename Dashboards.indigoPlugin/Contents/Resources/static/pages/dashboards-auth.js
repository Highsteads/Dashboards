// Filename:    dashboards-auth.js
// Description: Browser-side credential merge + LAN auto-seed for the
//              Dashboards pages. Loaded immediately AFTER config.js on every
//              page that talks to the Indigo REST API.
// Author:      CliveS & Claude Fable 5; Claude Opus 5.6 (1.6)
// Date:        24-12-2026
// Version:     1.7 (DashPair: a new browser goes on to the page it opened,
//              3.115.0)
//              1.6 (DashSettingsFile: config.js did not come, 3.110.0, F-196)
//              1.5 (DashDevice.answered: a "None of these" survives the list
//              being opened again and put away, review 16-12-2026)
//              1.4 (DashDevice: whose device this is, 3.100.0)
//
// As of plugin v1.20.0 the server no longer publishes the Indigo API key in
// config.js — the /public/ namespace is served by IWS with NO authentication
// and is reachable over the Indigo reflector (i.e. from the public internet).
// config.js now carries only the server baseURL.
//
// The key lives in this browser's localStorage under "indigo_config" — the
// same store the pages' existing Connect form (index.html) has always
// written. This shim merges the two sources into window.INDIGO_CONFIG so the
// per-page IndigoAPI classes keep working unchanged.
//
// v1.1 (plugin v1.20.1) adds two things:
//
// 1. ORIGIN-PREFERRING baseURL. The pages are always served by the same IWS
//    instance as the API, so the page's own origin IS the right API base on
//    every route — LAN, Tailscale IP, or reflector. The configured/stored
//    baseURL is only a fallback for non-http contexts (e.g. an app webview).
//    This is what makes the dashboards actually work over the reflector.
//
// 2. LAN/TAILSCALE AUTO-SEED. With no stored key, the shim asks the plugin's
//    proxy on :8177 for /bootstrap (that port is never fronted by the
//    reflector and the plugin additionally refuses non-private source IPs).
//    On success the key is stored and the page reloads — so devices at home
//    or on the Tailnet never see the Connect form at all. Over the reflector
//    the fetch fails fast (mixed content / unreachable) and the existing
//    Connect form takes over.
(function () {
    "use strict";

    // --- Optional plugins (v1.2, plugin v3.13.0; v1.3, plugin 3.48.2) --------
    // config.js says which optional plugins are present. Hoisted, so
    // window.DashFeatures below exists on every page whichever early return
    // this file takes.
    function _dashSigenOn() {
        return !(window.INDIGO_CONFIG && window.INDIGO_CONFIG.sigenAvailable === false);
    }
    function _dashSigenAbsent(pageLabel) {
        // Return false and touch nothing when SigenEnergyManager is present.
        // When it is absent, go back to the hub and return true, so the page
        // skips its boot. Until 3.48.2 this drew a card saying the plugin was
        // missing; almost nobody running Indigo has a Sigenergy system, so the
        // Energy and Money pages are now left out as quietly as their menu
        // tiles, and a bookmark to one simply opens the hub. pageLabel is kept
        // so the callers need not change.
        if (_dashSigenOn()) return false;
        try { document.documentElement.style.visibility = "hidden"; } catch (e) { /* no flash */ }
        location.replace("index.html");
        return true;
    }

    // --- Whose device is this? (v1.4, plugin 3.100.0) -----------------------
    // The name this browser was given when it asked, sent with each command as
    // a header so a server that keeps a record can say who sent it. Only a
    // label: it opens nothing. Off, and nothing is sent, until the settings
    // hold some names (config.js askDevice). dashboards-ui.js asks the question.
    var DEVICE_KEY = "dash_device";
    var DEVICE_AGAIN_MS = 7 * 86400000;          // "Not now" asks again in a week
    function deviceRead() {
        try { return JSON.parse(localStorage.getItem(DEVICE_KEY) || "null") || {}; }
        catch (e) { return {}; }
    }
    function deviceWrite(v) {
        try { localStorage.setItem(DEVICE_KEY, JSON.stringify(v)); return true; }
        catch (e) { return false; }              // a private window: ask again next time
    }
    function deviceOn() {
        var c = window.INDIGO_CONFIG || {};
        return c.askDevice === true && !!c.apiKey && !c.guestToken;
    }
    window.DashDevice = {
        on: deviceOn,
        name: function () {
            var n = deviceRead().name;
            return typeof n === "string" ? n : "";
        },
        // True when the question has not been answered (or put off lately).
        wanted: function () {
            if (!deviceOn()) return false;
            var d = deviceRead();
            if (typeof d.name === "string") return false;
            var since = Date.now() - Number(d.later || 0);
            return !(d.later && since >= 0 && since < DEVICE_AGAIN_MS);
        },
        // Has this browser answered, a name or "None of these" ("")? Then
        // putting the list away again must not wipe the answer.
        answered: function () { return typeof deviceRead().name === "string"; },
        // "" is an answer too: none of these, so do not ask again.
        choose: function (name) { return deviceWrite({ name: String(name || "") }); },
        later: function () { return deviceWrite({ later: Date.now() }); },
        // A header holds plain characters only, so the name is percent-encoded.
        headers: function () {
            var n = deviceOn() ? this.name() : "";
            try { return n ? { "X-Dashboards-Device": encodeURIComponent(n) } : {}; }
            catch (e) { return {}; }
        }
    };

    // --- A browser with no key (v1.7, plugin 3.115.0) ------------------------
    // A page that can do nothing without a key sends its browser to Home, where
    // it is paired. Until 3.115.0 a new browser that opened Heating was left on
    // Home. Now the page asked for is kept for this tab, and Home goes on to it
    // once there is a key.
    //   need()   the page cannot go on: to Home. Remembered only by a browser
    //            that holds nothing; a guest's is not told of a key's page.
    //   keep()   remember this page, whatever is held (a key that was refused).
    //   goOn()   Home, with a key or a guest's pass: on to the page. Once.
    //   name()   what the page asked for is called, "" for none.
    var ASKED = "dash_asked";
    function askedPage() {
        var href = "";
        try { href = sessionStorage.getItem(ASKED) || ""; } catch (e) { return ""; }
        // A page of these, by its bare name: never an address, never a link's code.
        var m = /^([a-z0-9][a-z0-9-]*\.html)(\?[^#\s\\]*)?(#[^\s\\]*)?$/.exec(href), nav = window.DashNav;
        if (!m || href.length > 300 || href.indexOf("//") >= 0 || !nav) return "";
        // One this house has, and this browser may open.
        var file = function (h) { return String(h).replace(/[?#].*$/, ""); };
        var at = file(nav.DETAILS[m[1]] || nav.MOVED[m[1]] || m[1]);
        if (at === "index.html") return "";
        return nav.pages().some(function (p) { return file(p.href) === at; }) ? href : "";
    }
    window.DashPair = {
        keep: function () {
            var file = location.pathname.split("/").pop() || "";
            if (!file || /^(index|setup|guest)\.html$/.test(file)) return;
            try { sessionStorage.setItem(ASKED, file + (location.search || "") + (location.hash || "")); } catch (e) { /* then it is Home */ }
        },
        need: function () {
            var c = window.INDIGO_CONFIG || {};
            if (!c.apiKey && !c.guestToken) this.keep();
            location.replace("index.html");              // not a step for Back, which would come straight here again
        },
        goOn: function () {
            var c = window.INDIGO_CONFIG || {}, href = c.apiKey || c.guestToken ? askedPage() : "";
            if (!c.apiKey && !c.guestToken) return false;
            try { sessionStorage.removeItem(ASKED); } catch (e) { return false; }      // it would send us for ever
            if (!href) return false;
            window.DASH_HOME_LEAVING = true;             // as dashboards-home.js: start nothing that this cuts off
            location.replace(href);
            return true;
        },
        name: function () {
            var href = askedPage(), nav = window.DashNav;
            if (!href) return "";
            var m = /^([^?#]*)([^#]*)(.*)$/.exec(href), at = nav.current(m[1], m[2], m[3]), p = at.detail ? null : nav.page(nav.MOVED[at.href] || at.href);
            return p ? p.name : "the page you opened";
        }
    };

    var cfg = window.INDIGO_CONFIG || {};
    var stored = null;
    try {
        stored = JSON.parse(localStorage.getItem("indigo_config") || "null");
    } catch (e) {
        stored = null;
    }
    stored = stored || {};

    var origin = (location.protocol === "http:" || location.protocol === "https:")
        ? location.origin : "";
    // A MERGE, not a whitelist (v2.95.1). This used to rebuild the object
    // field by field, so anything config.js published that the list omitted
    // was silently dropped before any page saw it — favourites (v2.10.0),
    // customLinks (v2.13.1) and then colourPresets (the plugin published the
    // preset table from v2.94.0 and room.html never received it, so editing a
    // preset changed nothing on the page). Everything config.js carries now
    // passes through; only the three fields this file OWNS are set here.
    window.INDIGO_CONFIG = Object.assign({}, cfg, {
        baseURL:    origin || cfg.baseURL || stored.baseURL || "",
        apiKey:     cfg.apiKey || stored.apiKey || "",
        guestToken: ""
    });
    // The fields the pages have always been able to assume exist:
    window.INDIGO_CONFIG.sigenDeviceId = cfg.sigenDeviceId || 0;
    window.INDIGO_CONFIG.pinRequired   = cfg.pinRequired || [];
    window.INDIGO_CONFIG.pinActions    = cfg.pinActions || [];   // 3.116.0: the scenes that work one of them
    window.INDIGO_CONFIG.favourites    = cfg.favourites || [];   // v2.10.0: hub Favourites
    window.INDIGO_CONFIG.customLinks   = cfg.customLinks || [];  // v2.13.0: hub Custom links
    window.INDIGO_CONFIG.arrayKwp      = cfg.arrayKwp || 0;      // v2.72.0: solar array rating
    window.INDIGO_CONFIG.actionWatch   = cfg.actionWatch || {};  // v2.75.0: DashAction watches
    // Optional-plugin flags (v3.13.0). Absent from an older config.js the
    // key reads as true — an upgrade must never hide pages that were there
    // yesterday. heatingControls has always been read raw by the heating page.
    window.INDIGO_CONFIG.sigenAvailable = (cfg.sigenAvailable !== false);
    // v3.33.0: which companion scripts are installed. Absent from an older
    // config.js, every one reads as installed, for the same reason.
    var _sc = (cfg.scripts && typeof cfg.scripts === "object") ? cfg.scripts : {};
    window.INDIGO_CONFIG.scripts = { presence: _sc.presence !== false, laundry: _sc.laundry !== false };
    // WHAT TO ASK FOR AND WHAT TO LEAVE ALONE, KEPT (3.110.0, F-196). While the
    // settings file does not come, a page knew of no device that asks for the
    // PIN and of none that must stay on, and switched them like any other. So
    // the last two lists this browser was given, numbers only, stand in.
    var CAREFUL = "dash_careful";
    try {
        if (!window.INDIGO_CONFIG_MISSING) {
            localStorage.setItem(CAREFUL, JSON.stringify([cfg.pinRequired || [], cfg.mustStayOn || [], cfg.pinActions || []]));
        } else {
            var _kept = JSON.parse(localStorage.getItem(CAREFUL) || "[]");
            if (Array.isArray(_kept[0])) window.INDIGO_CONFIG.pinRequired = _kept[0];
            if (Array.isArray(_kept[1])) window.INDIGO_CONFIG.mustStayOn = _kept[1];
            if (Array.isArray(_kept[2])) window.INDIGO_CONFIG.pinActions = _kept[2];
        }
    } catch (e) { /* private mode: nothing was kept, and the page is as it was */ }
    window.DashFeatures = { sigen: _dashSigenOn, sigenAbsent: _dashSigenAbsent };
    // "Reset connection", for whichever page offers it (This screen): forget
    // what this browser holds and start again.
    window.resetConfig = function () {
        // A guest's pass is forgotten too, and only where the question says so (3.115.0).
        var pass = "", key = !!(window.INDIGO_CONFIG || {}).apiKey;
        try { pass = localStorage.getItem("dash_guest") || ""; } catch (e) { /* this browser keeps nothing */ }
        if (!confirm(!pass ? "Forget this browser\u2019s key? It may need pairing again before it can show anything."
            : key ? "Forget this browser\u2019s key, and the guest pass it has as well? It may need pairing again before it can show anything."
            : "Forget this device\u2019s guest pass? It will show nothing of the house until it is given the guest link again.")) return;
        try {
            ["indigo_config", "dash_night_choice", "dash_careful"].concat(pass ? ["dash_guest"] : []).forEach(function (k) { localStorage.removeItem(k); });
            // A guest who has done with the pass is not handed the house's own key in its place.
            if (pass && !key) localStorage.setItem("dash_guest_ended", "1");
        } catch (e) { /* private mode */ }
        try { sessionStorage.removeItem("dash_list"); } catch (e) { /* the list this tab kept (3.110.0) */ }
        location.reload();
    };

    // WHERE A LINE ABOUT THE PAGE ITSELF STANDS (3.110.0): under the title in
    // the head, or above the answer of a page of the new look, which has no
    // such head. Outside what a page draws, so that no redraw takes it away.
    // What comes back ends where the page's own content begins: the head, or
    // the line. Null where a page has no place for one.
    window.DashPageLine = function (line) {
        var head = document.querySelector("body > header.topbar"), main = document.querySelector("body > main.d-page");
        if (head) {
            line.className = "d-page";
            line.style.gridColumn = "1 / -1";
            head.appendChild(line);
        } else if (main) {
            var own = main.querySelector(".d-wrap");
            line.className = own ? own.className : "d-wrap";       // as wide as what it stands above
            main.insertBefore(line, main.firstChild);
        }
        return head || (main ? line : null);
    };

    // THE SETTINGS FILE DID NOT COME (3.110.0, F-196). When config.js fails, a
    // page goes on with what this browser holds and is short of something: the
    // favourites, the cameras, the heating's timed boost. Home said so and
    // tried again; now every page does. Not Settings, which reads its settings
    // from the plugin and may hold something that is not saved.
    // Three tries, ten seconds apart: the file is asked for, and the page is
    // loaded again once it is there, so a house that does not answer never
    // costs the reader the page they have. A press puts a try off, and once a
    // box has been filled in or ticked the reload is left to the reader.
    var TRIES = 3, WAIT_MS = 10000, TRIED = "dash_config_tries";
    /* again(say): say(true) while it is still trying, say(false) once it is not. */
    function settingsFileAgain(say) {
        var tries = TRIES, at = Date.now(), filled = false;
        try { tries = Number(sessionStorage.getItem(TRIED)) || 0; } catch (e) { /* nowhere to count them, so none */ }
        ["pointerdown", "keydown"].forEach(function (t) { document.addEventListener(t, function () { at = Date.now(); }, true); });
        document.addEventListener("input", function () { filled = true; }, true);
        function next() {
            say(tries < TRIES);
            if (tries >= TRIES) return;
            var timer = setInterval(function () {
                if (filled) { clearInterval(timer); say(false); return; }
                if (document.hidden || Date.now() - at < WAIT_MS) return;
                clearInterval(timer);
                try { sessionStorage.setItem(TRIED, String(++tries)); } catch (e) { say(false); return; }
                var ctrl = new AbortController(), limit = setTimeout(function () { ctrl.abort(); }, WAIT_MS);
                fetch("config.js", { cache: "no-store", signal: ctrl.signal }).then(function (r) {
                    if (!r.ok) throw new Error("config.js " + r.status);
                    location.reload();
                }).catch(function () { clearTimeout(limit); at = Date.now(); next(); });
            }, 1000);
        }
        next();
    }
    window.DashSettingsFile = { again: settingsFileAgain };      // Home has its own words for it, and its own place
    if (!window.INDIGO_CONFIG_MISSING) {
        try { sessionStorage.removeItem(TRIED); } catch (e) { /* private mode */ }
    } else if (!/\/settings\.html$/.test(location.pathname) && document.body.getAttribute("data-page") !== "home") {
        (function () {
            var line = document.createElement("div"), card = document.createElement("div");
            var words = document.createElement("p"), again = document.createElement("button");
            var above = window.DashPageLine(line);
            if (!above) return;
            card.className = "d-card d-row";
            card.style.margin = above === line ? "0 0 20px" : "12px 0 0";
            words.className = "d-txt";
            words.setAttribute("role", "status");
            again.className = "d-btn";
            again.setAttribute("type", "button");
            again.textContent = "Reload";
            again.addEventListener("click", function () { location.reload(); });
            card.appendChild(words);
            card.appendChild(again);
            line.appendChild(card);
            settingsFileAgain(function (trying) {
                words.textContent = "The settings file could not be loaded, so parts of this page may be missing."
                    + (trying ? " Trying again." : " Press Reload.");
            });
        })();
    }

    // REFUSE THE REFLECTOR (v3.1.0). The server refuses the data; this stops
    // the page ASKING, which matters because a page's camera pictures come
    // from /public — anonymous static files the plugin never sees a request
    // for. A tab left open on the reflector address was pulling those
    // regardless of what any handler decided.
    // NOT via DashUI.linkClass: dashboards-ui.js loads AFTER this file on 18
    // of the 20 pages, so `window.DashUI && ...` would be a silent no-op on
    // exactly the pages that matter. The address half of that verdict is four
    // lines, so this owns it rather than depending on load order.
    var _isReflectorAddress = function () {
        var h = (location.hostname || "").toLowerCase();
        var v6 = h.replace(/^\[|\]$/g, "");
        if (h === "localhost" || v6 === "::1" || /\.local$/.test(h) || /\.ts\.net$/.test(h)) return false;
        if (/^f[cd][0-9a-f]{2}:/.test(v6)) return false;
        // Only the reflector's own domain is refused by name. Any other name is a
        // local DNS entry as often as not (indigo.lan), and refusing it locked
        // those users out at home; the server's own reflector check still
        // stands behind this.
        if (/(^|\.)indigodomo\.net$/.test(h)) return true;
        var m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
        if (!m) return false;                     // any other NAME: not the reflector
        var a = +m[1], b = +m[2];
        if (a === 127 || a === 10) return false;
        if (a === 192 && b === 168) return false;
        if (a === 172 && b >= 16 && b <= 31) return false;
        if (a === 100 && b >= 64 && b <= 127) return false;   // Tailscale CGNAT
        return true;
    };
    if (cfg.reflectorBlock === true && _isReflectorAddress()) {
        var lan = String(cfg.lanURL || "").replace(/\/$/, "");
        var here = (location.pathname.split("/").pop() || "index.html");
        var url = lan ? lan + "/public/dashboards/" + here : "";
        var say = function () {
            document.title = "Not over the reflector";
            document.body.innerHTML =
                '<div style="max-width:34em;margin:12vh auto;padding:0 1.2em;font:var(--t-body)/1.6 -apple-system,' +
                'BlinkMacSystemFont,\'Segoe UI\',sans-serif;color:var(--text)">' +
                '<h1 style="font-size:var(--t-title)">This dashboard is not served over the reflector</h1>' +
                '<p>The Indigo reflector relays through Indigo Domotics\' own servers, and the camera ' +
                'pictures on these pages are far heavier than it is meant to carry. This server is set ' +
                'to serve the dashboards on the local network and VPN only.</p>' +
                (url ? '<p>At home, or with the VPN connected: <a href="' + url + '">' + url + '</a></p>' : '') +
                '<p style="color:var(--text-2);font-size:var(--t-small)">Plugins &rarr; Dashboards &rarr; Configure &rarr; ' +
                '"Refuse the reflector" turns this off again.</p></div>';
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", say);
        else say();
        return;
    }

    // Site name (v2.96.0): the pages ship saying "Dashboards"; a siteName in
    // the settings store renames the tab title and the home-screen label, so
    // another install is not called after the author's house.
    var site = String(cfg.siteName || "").trim();
    if (site && site !== "Dashboards") {
        try {
            document.title = document.title.replace(/^Dashboards\b/, site);
            var mt = document.querySelector('meta[name="apple-mobile-web-app-title"]');
            if (mt) mt.setAttribute("content", site);
        } catch (e) { /* presentation only */ }
    }
    // (History of the whitelist, kept because the shape of the fault matters:
    // it bit twice before the merge — favourites (v2.10.0) and customLinks (v2.13.1)
    // both shipped, looked correct in config.js, and rendered nothing. ANY new
    // config.js field must be added above as well.

    // --- Guest mode (v2.1.0) ------------------------------------------------
    // A device paired via guest.html holds ONLY the guest token (localStorage
    // "dash_guest") — read-only data via the :8177 proxy, no API key, no
    // control surface. Guest mode takes priority and skips the full-key
    // auto-seed so a guest device never acquires the master key.
    var guest = "";
    try { guest = localStorage.getItem("dash_guest") || ""; } catch (e) { /* this browser keeps nothing for a page */ }
    if (guest && !window.INDIGO_CONFIG.apiKey) {
        window.INDIGO_CONFIG.guestToken = guest;
        return;
    }

    // --- LAN/Tailscale auto-seed -------------------------------------------
    if (window.INDIGO_CONFIG.apiKey) {                       // already paired
        try { localStorage.removeItem("dash_guest_ended"); } catch (e) { /* nothing was kept */ }
        return;
    }
    try { if (localStorage.getItem("dash_guest_ended")) return; } catch (e) { /* nowhere to keep the key either: see below */ }
    if (!origin) return;                                     // non-http context
    try {
        if (sessionStorage.getItem("dash_bootstrap_tried")) return;  // once per tab
    } catch (e) { return; }                                  // nowhere to keep the key
    // Once ANSWERED, not once asked (3.109.0): most pages send a browser with
    // no key on to Home at once, which cut the question off, and Home then
    // took it as asked and showed the form.
    function tried() {
        try { sessionStorage.setItem("dash_bootstrap_tried", "1"); } catch (e) { /* asked again on the next page */ }
    }

    var bootstrapURL = location.protocol + "//" + location.hostname + ":8177/bootstrap";
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    if (ctrl) setTimeout(function () { ctrl.abort(); }, 10000);

    fetch(bootstrapURL, ctrl ? { signal: ctrl.signal } : {})
        .then(function (res) {
            if (!res.ok) throw new Error("bootstrap " + res.status);
            return res.json();
        })
        .then(function (data) {
            if (!data || !data.apiKey) throw new Error("no key in bootstrap");
            localStorage.setItem("indigo_config", JSON.stringify({
                baseURL: origin,
                apiKey:  data.apiKey
            }));
            tried();
            location.reload();
        })
        .catch(function () {
            setTimeout(tried, 1500);      // a page that is being left never gets here
            // Not on the LAN/Tailnet (or proxy down) — the normal Connect
            // form / redirect-to-index flow handles it from here.
        });
})();
