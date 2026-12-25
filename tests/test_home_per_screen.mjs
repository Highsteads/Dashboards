// Filename:    test_home_per_screen.mjs
// Description: The page each screen opens on (3.101.0). Drives the shipped
//              dashboards-home.js and dashboards-ui.js: only a page of the
//              dashboards can be chosen (never Home, setup or the guest page,
//              nor another site); the Home page moves on only when the
//              dashboards are being opened, so Home in the top bar and a page
//              of ours leading back still reach the usual Home page;
//              ?home=1 always moves on and ?hub=1 never does; a damaged
//              store reads as no choice; on the Home page the move happens in
//              its <head>, before it draws; a wall panel left alone goes back
//              to the screen's own page and treats that page as Home; the
//              Menu page offers the choice.
// Author:      CliveS & Claude Opus 5.5
// Date:        15-12-2026
// Version:     1.1 (the review: the usual Home page with a choice, rooms spelt differently, pages that add to their address, the page list)
//
// Run: node tests/test_home_per_screen.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const HOME_SRC = fs.readFileSync(path.join(PAGES, "dashboards-home.js"), "utf8");
const UI_SRC = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const INDEX = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");
const MENU = fs.readFileSync(path.join(PAGES, "menu.html"), "utf8");

function storage(init) {
    const m = new Map(Object.entries(init || {}));
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
             removeItem: k => m.delete(k), _m: m };
}

const BASE = "http://192.0.2.10:8176/public/dashboards/";

/* Load dashboards-home.js as the Home page would, and run its head call. */
function openHome({ store = storage(), session = storage(), search = "", referrer = "" } = {}) {
    const went = [];
    const win = {
        localStorage: store, sessionStorage: session, URL,
        document: { referrer },
        location: { search, href: BASE + "index.html" + search, replace: v => went.push(v) },
    };
    win.window = win;
    vm.runInContext(HOME_SRC, vm.createContext(win));
    win.DashHome.onHomePage();
    return { H: win.DashHome, went, store, session };
}

// ── what can be chosen ──
const { H } = openHome();
for (const ok of ["energy.html", "nightcheck.html", "room.html?room=Kitchen", "room.html?room=Bedroom%201", "floorplan.html"]) {
    check(`${ok} can be chosen`, H.valid(ok));
}
for (const bad of ["", "index.html", "setup.html", "guest.html", "gone.html", "room.html", "energy.html?room=Kitchen", "room.html?room=%E0%A4%A", "https://example.com/x.html", "//evil/x.html",
                   "../x.html", "energy.html#x", "room.html?room=a&b=c", "javascript:alert(1)", "Energy.HTML",
                   "energy.html?x=1", null, 42]) {
    check(`${JSON.stringify(bad)} cannot be chosen`, !H.valid(bad));
}

// ── the page list is the real pages, and covers every page in the list of pages ──
const files = fs.readdirSync(PAGES).filter(f => f.endsWith(".html"));
check("every page in the list exists", H.PAGES.every(f => files.includes(f)), H.PAGES.filter(f => !files.includes(f)).join());
const notPages = ["index.html", "setup.html", "guest.html"];
check("every other page file is in the list", files.filter(f => !notPages.includes(f)).every(f => H.PAGES.includes(f)),
      files.filter(f => !notPages.includes(f) && !H.PAGES.includes(f)).join());
// The list of pages (dashboards-nav.js) and this safety list are held together:
// Open this device on offers the first and the second decides what it may open.
const DashNav = (await import("node:module")).createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
const EVERYTHING = { sigenAvailable: true, levoitAvailable: true, recordings: true, trips: true, charger: true };
const listed = DashNav.pages(EVERYTHING).map(p => p.href);
check("the list of pages was read", listed.length >= 20, String(listed.length));
const plain = listed.filter(h => !/[?#]/.test(h) && h !== "index.html");
check("every page in the list can be chosen", plain.every(h => H.valid(h)), plain.filter(h => !H.valid(h)).join());
const named = new Set(listed.map(h => h.replace(/[?#].*$/, "")).concat(Object.keys(DashNav.DETAILS), "menu.html", "index.html"));
const stubs = files.filter(f => /http-equiv="refresh"/.test(fs.readFileSync(path.join(PAGES, f), "utf8")));
check("and every page that can be chosen is in the list, opens from one in it, or only sends you on",
      H.PAGES.every(p => named.has(p) || stubs.includes(p)), H.PAGES.filter(p => !named.has(p) && !stubs.includes(p)).join());
check("a room with an apostrophe can be chosen", H.valid("room.html?room=" + encodeURIComponent("Visitor's Room")));

// ── set and get ──
let t = openHome();
check("no choice at first", t.H.get() === "");
check("a page is kept", t.H.set("cameras.html") === "cameras.html" && t.store.getItem("dashboards_home") === "cameras.html");
check("a choice that is not a page clears it", t.H.set("https://example.com/") === "" && t.store.getItem("dashboards_home") === null);
t = openHome({ store: storage({ dashboards_home: "setup.html" }) });
check("a damaged store reads as no choice", t.H.get() === "" && t.went.length === 0);

// ── the Home page moves on only when the dashboards are being opened ──
const chosen = () => storage({ dashboards_home: "room.html?room=Kitchen" });
t = openHome({ store: chosen() });
check("opened with no page before it: goes to the chosen page", t.went.join() === "room.html?room=Kitchen");
check("and the tab remembers it has opened", t.session.getItem("dashboards_home_seen") === "1");
{
    const w = { localStorage: chosen(), sessionStorage: storage(), URL, document: { referrer: "" },
                location: { search: "", href: BASE + "index.html", replace() {} } };
    w.window = w;
    vm.runInContext(HOME_SRC, vm.createContext(w)); w.DashHome.onHomePage();
    check("moving on tells the rest of the Home page so", w.DASH_HOME_LEAVING === true);
    const ALERTS = fs.readFileSync(path.join(PAGES, "dashboards-alerts.js"), "utf8");
    check("and the alerts code starts no worker then", /if \(root\.DASH_HOME_LEAVING\) return;/.test(ALERTS));
}
t = openHome({ store: chosen(), referrer: BASE + "energy.html" });
check("Home from a page of ours stays on Home", t.went.length === 0);
t = openHome({ store: chosen(), referrer: BASE + "room.html?room=Kitchen" });
check("Home from the chosen page itself stays on Home", t.went.length === 0);
t = openHome({ store: chosen(), referrer: "https://www.google.com/" });
check("a link from another site moves on", t.went.join() === "room.html?room=Kitchen");
t = openHome({ store: chosen(), referrer: "http://192.0.2.10:8176/other/page.html" });
check("another part of the same server is not one of our pages", t.went.join() === "room.html?room=Kitchen");
t = openHome({ store: chosen(), session: storage({ dashboards_home_seen: "1" }) });
check("a tab that has opened once stays on Home, even with no page before it", t.went.length === 0);
t = openHome({ store: chosen(), session: storage({ dashboards_home_seen: "1" }), referrer: BASE + "energy.html", search: "?home=1" });
check("?home=1 always moves on", t.went.join() === "room.html?room=Kitchen");
t = openHome({ store: chosen(), search: "?hub=1" });
check("?hub=1 never moves on", t.went.length === 0);
t = openHome({ search: "?home=1" });
check("?home=1 with no choice stays on Home", t.went.length === 0);
t = openHome({ store: storage({ dashboards_home: "guest.html" }), search: "?home=1" });
check("?home=1 never goes to a page that cannot be chosen", t.went.length === 0);

// A store that throws must not stop the Home page loading.
{
    const went = [];
    const bad = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() {} };
    const win = { localStorage: bad, sessionStorage: bad, URL, document: { referrer: "" },
                  location: { search: "", href: BASE + "index.html", replace: v => went.push(v) } };
    win.window = win;
    let threw = false;
    try { vm.runInContext(HOME_SRC, vm.createContext(win)); win.DashHome.onHomePage(); } catch (e) { threw = true; }
    check("a store that throws: Home loads, nowhere to go", !threw && went.length === 0);
}

// ── the Home page asks in its <head>, before it draws ──
const head = INDEX.slice(0, INDEX.indexOf("</head>"));
check("index.html loads dashboards-home.js in its head", /<script src="dashboards-home\.js"><\/script>/.test(head));
check("and calls onHomePage there", /DashHome\.onHomePage\(\)/.test(head));
check("the Menu page loads it and offers the choice",
      /<script src="dashboards-home\.js"><\/script>/.test(MENU) && /id="home-row"/.test(MENU) && /DashHome\.set\(want\)/.test(MENU));

// ── the wall panel goes back to the screen's own page ──
class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = []; this.style = {};
                       this.classList = { toggle() {}, contains() { return false; }, add() {} }; }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; }
    removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; }
    appendChild(c) { this.children.push(c); return c; } removeChild() {} addEventListener() {}
}
function ui({ store, file, search = "", withHome = false, nav = null }) {
    const went = [];
    const doc = { readyState: "complete", documentElement: new El("html"), body: new El("body"), hidden: false,
                  activeElement: null, createElement: t => new El(t), getElementById: () => null,
                  querySelector: s => (s === "body > header.topbar, body > .dash-nav" ? {} : null), querySelectorAll: () => [],
                  addEventListener() {}, removeEventListener() {} };
    const win = { document: doc, localStorage: store, isSecureContext: true, navigator: { userAgent: "test" },
                  location: { pathname: "/public/dashboards/" + file, search, href: BASE + file + search,
                              set href(v) { went.push(v); }, get href() { return BASE + file + search; },
                              reload() { went.push("reload"); } },
                  scrollTo() { went.push("top"); }, addEventListener() {}, removeEventListener() {},
                  setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
                  fetch: () => Promise.resolve({ ok: true }), URLSearchParams, DashNav: nav };
    win.window = win;
    const box = vm.createContext(win);
    if (withHome) vm.runInContext(HOME_SRC, box);
    vm.runInContext(UI_SRC, box);
    return { ui: win.DashUI, went, win };
}
const tick = () => new Promise(r => setTimeout(r, 5));
const panelOn = extra => storage(Object.assign({ dashboards_panel: '{"on":true,"idle":2,"night":""}' }, extra || {}));
const P = ui({ store: storage(), file: "room.html" }).ui.panelPlan;
const ON = { on: true, idle: 2, night: "" };
const idle = { now: 10 * 60000, last: 0, loadedAt: 0, visible: true, typing: false, minutes: 600, returned: false };
check("panelPlan: the screen's own page counts as Home (scroll, not leave)",
      P(ON, Object.assign({}, idle, { file: "room.html", atHome: true })).go === "top");
check("panelPlan: another page still goes back",
      P(ON, Object.assign({}, idle, { file: "energy.html", atHome: false })).go === "hub");
check("panelPlan: with a page chosen, the usual Home page is not this screen's Home",
      P(ON, Object.assign({}, idle, { file: "index.html", atHome: false })).go === "hub");
check("panelPlan: and its six-hour reload is of the chosen page",
      P(ON, Object.assign({}, idle, { file: "room.html", atHome: true, now: 7 * 3600000 })).go === "reload");
check("panelPlan: no atHome given is the old rule",
      P(ON, Object.assign({}, idle, { file: "room.html" })).go === "hub");

async function idleReturn(store, file, search, withHome, nav) {
    const u = ui({ store, file, search, withHome, nav });
    u.ui._panelState.last = Date.now() - 10 * 60000;
    u.ui._panelState.returned = false;
    u.ui._panelCheck();
    await tick();
    return u.went;
}
let went = await idleReturn(panelOn({ dashboards_home: "room.html?room=Kitchen" }), "energy.html");
check("a wall panel left alone on another page goes to index.html?home=1", went.join() === "index.html?home=1");
went = await idleReturn(panelOn(), "energy.html");
check("with no choice it goes to index.html as before", went.join() === "index.html");
went = await idleReturn(panelOn({ dashboards_home: "room.html?room=Kitchen" }), "room.html", "?room=Kitchen");
check("on the screen's own page it scrolls to the top instead of leaving", went.join() === "top");
went = await idleReturn(panelOn({ dashboards_home: "room.html?room=Kitchen" }), "room.html", "?room=Hall");
check("another room is not the screen's own page", went.join() === "index.html?home=1");
went = await idleReturn(panelOn({ dashboards_home: "room.html?room=Kitchen" }), "index.html");
check("left alone on the usual Home page, it goes to the chosen page", went.join() === "index.html?home=1");
went = await idleReturn(panelOn({ dashboards_home: "room.html?room=" + encodeURIComponent("Visitor's Room") }), "room.html", "?room=Visitor%27s%20Room");
check("a room the browser spells differently is still the screen's own page", went.join() === "top");
went = await idleReturn(panelOn({ dashboards_home: "recordings.html" }), "recordings.html", "?camera=all&date=2026-12-15");
check("a page that adds to its own address is still the screen's own page", went.join() === "top");
went = await idleReturn(panelOn({ dashboards_home: "https://example.com/x.html" }), "energy.html");
check("a damaged choice is no choice", went.join() === "index.html");
// review 16-12-2026 (54): on the Home page, where dashboards-home.js is loaded,
// a stored page that has gone is no choice: scroll to the top, never reload for ever
went = await idleReturn(panelOn({ dashboards_home: "gone.html" }), "index.html", "", true);
check("a Home-page wall panel with a gone page stored scrolls to the top: " + went.join(), went.join() === "top");
went = await idleReturn(panelOn({ dashboards_home: "room.html" }), "index.html", "", true);
check("and so with a room page stored without its room: " + went.join(), went.join() === "top");
went = await idleReturn(panelOn({ dashboards_home: "room.html?room=Kitchen" }), "index.html", "", true);
check("a real choice still sends it on: " + went.join(), went.join() === "index.html?home=1");

// ── History is one file with four pages (3.114.0) ──
const viewsOf = DashNav.SECTIONS.find(s => s.key === "history").pages.map(p => p.href).filter(h => h.startsWith("timeline.html"));
for (const h of viewsOf) check(`${h} can be what a screen opens on`, viewsOf.length === 4 && H.valid(h));
for (const h of ["timeline.html?view=trips", "timeline.html?view=", "timeline.html?view=nights&date=2026-12-20", "energy.html?view=nights", "room.html?view=nights", "timeline.html?room=Kitchen"])
    check(`and ${h} cannot`, !H.valid(h));
const onHistory = async (choice, search) => (await idleReturn(panelOn({ dashboards_home: choice }), "timeline.html", search)).join();
check("a wall panel that opens on Nights is at home there, on whichever night", await onHistory("timeline.html?view=nights", "?view=nights") === "top" && await onHistory("timeline.html?view=nights", "?view=nights&date=2026-12-20") === "top");
check("and not on the Day or the Diary", await onHistory("timeline.html?view=nights", "") === "index.html?home=1" && await onHistory("timeline.html?view=nights", "?view=diary") === "index.html?home=1");
check("one that opens on the Day is at home on any day, and not on Nights", await onHistory("timeline.html", "?date=2026-12-20") === "top" && await onHistory("timeline.html", "?view=nights") === "index.html?home=1");

// ── a page that was chosen and has moved since (3.113.0) ──
// The panel stood on Money and looked for cost.html: it left for Home at every idle time, and its night clock never stayed.
const NAV = { MOVED: DashNav.MOVED, close() {} };
const sentTo = f => (/location\.replace\("([a-z-]+\.html(?:\?view=[a-z]+)?)/.exec(fs.readFileSync(path.join(PAGES, f), "utf8")) || [])[1];
check("every page that only sends you on is in the list of those that moved, with the page it opens: " + stubs.join(),
      stubs.length >= 8 && stubs.every(f => sentTo(f) && DashNav.MOVED[f] === sentTo(f)) && Object.keys(DashNav.MOVED).every(f => stubs.includes(f)));
for (const f of stubs) {
    went = await idleReturn(panelOn({ dashboards_home: f }), ...sentTo(f).split(/(?=\?)/).concat("").slice(0, 2), false, NAV);
    check(`a wall panel set to open on ${f} is at home on ${sentTo(f)}: ${went.join()}`, went.join() === "top");
}
went = await idleReturn(panelOn({ dashboards_home: "cost.html" }), "plugs.html", "", false, NAV);
check("and on no other page", went.join() === "index.html?home=1");
check("the panel's own reading of the choice has the same shape as dashboards-home.js",
      UI_SRC.includes("/^[a-z0-9][a-z0-9-]*\\.html(\\?room=[^&#]+|\\?view=(?:nights|chart|diary))?$/") && HOME_SRC.includes("/^([a-z0-9][a-z0-9-]*\\.html)(\\?room=[^&#]+|\\?view=(?:nights|chart|diary))?$/"));

done();
