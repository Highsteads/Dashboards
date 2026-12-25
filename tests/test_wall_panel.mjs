// Filename:    test_wall_panel.mjs
// Description: Wall-panel mode (3.78.0, competitor review wave 3). Drives the
//              shipped dashboards-ui.js: nothing runs until a browser turns
//              it on; the stored choice is checked field by field; on, it
//              marks <html>, asks for the screen to stay awake (and says why
//              it cannot over plain http), and checks every 15 seconds;
//              panelPlan sends an idle page back to Home, scrolls the hub to
//              the top or reloads it after six hours, leaves Settings, Setup,
//              Alerts and a box being typed in alone, and shows the night
//              clock only inside its hours (across midnight) on an idle
//              screen; a touch takes the clock away; a page with no top bar
//              is left alone; the Menu page carries the controls; the night
//              clock's styles are in the sheet every framed page loads.
// Author:      CliveS & Claude Opus 5.5
// Date:        10-12-2026
// Version:     1.1 (the review: reload without a touch, the server must answer first, the wake lock never kept after Off, the clock swallows its tap)
//
// Run: node tests/test_wall_panel.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const CHROME = fs.readFileSync(path.join(PAGES, "dashboards-chrome.css"), "utf8");
const MENU = fs.readFileSync(path.join(PAGES, "menu.html"), "utf8");

function storage(init) {
    const m = new Map(Object.entries(init || {}));
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
             removeItem: k => m.delete(k), _m: m };
}

class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = [];
                       this.parentNode = null; this.textContent = ""; this.listeners = {}; this.style = {};
                       this.value = ""; this.disabled = false;
                       this.classList = { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); },
                                          contains(c) { return this.set.has(c); } }; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    fire(t) { (this.listeners[t] || []).forEach(f => f({ target: this })); }
    click() { this.fire("click"); }
    set id(v) { this._id = v; } get id() { return this._id; }
    set className(v) { this.attrs.class = v; } get className() { return this.attrs.class; }
    set href(v) { this.attrs.href = v; } get href() { return this.attrs.href; }
    set type(v) { this.attrs.type = v; }
}

function load({ store = storage(), topbar = true, file = "room.html", secure = true, wakeLock = "ok" } = {}) {
    const html = new El("html"), body = new El("body");
    const docListeners = {};
    const all = () => { const out = []; const walk = n => { out.push(n); n.children.forEach(walk); }; walk(body); return out; };
    const doc = {
        readyState: "complete", documentElement: html, body, hidden: false, activeElement: null,
        createElement: t => new El(t), createTextNode: t => ({ textContent: t, parentNode: null, children: [] }),
        getElementById: id => all().find(n => n.id === id) || null,
        querySelector: sel => (sel === "body > header.topbar, body > .dash-nav" && topbar ? {} : null),
        querySelectorAll: () => [],
        addEventListener(t, f) { (docListeners[t] ||= []).push(f); }, removeEventListener() {},
        fire(t) { (docListeners[t] || []).forEach(f => f({})); },
    };
    const timers = [];
    const requests = [];
    const nav = { userAgent: "test" };
    if (wakeLock === "ok") {
        nav.wakeLock = { request: (kind) => { requests.push(kind);
            const lock = { released: false, release() { this.released = true; }, addEventListener() {} };
            return Promise.resolve(lock); } };
    } else if (wakeLock === "refused") {
        nav.wakeLock = { request: () => { requests.push("screen"); return Promise.reject(new Error("not allowed")); } };
    }
    const went = [];
    const win = { document: doc, localStorage: store, isSecureContext: secure, navigator: nav,
                  location: { pathname: "/public/dashboards/" + file, search: "",
                              set href(v) { went.push(v); }, reload() { went.push("reload"); } },
                  scrollTo() { went.push("top"); },
                  addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
                  setInterval: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
                  clearInterval: (id) => { if (timers[id - 1]) timers[id - 1].gone = true; } };
    win.window = win;
    const ctx = vm.createContext(win);
    vm.runInContext(SRC, ctx);
    return { ui: win.DashUI, doc, store, timers, requests, went, win };
}
const tick = () => new Promise(r => setTimeout(r, 5));
const live = t => t.timers.filter(x => !x.gone);

// ── off: nothing runs ──
let t = load();
check("off by default", t.ui.storedPanel().on === false && t.ui.storedPanel().idle === 5 && t.ui.storedPanel().night === "");
check("off: no mark, no timer, no wake lock",
      !t.doc.documentElement.hasAttribute("data-panel") && live(t).length === 0 && t.requests.length === 0);

// ── the stored choice is checked ──
t = load({ store: storage({ dashboards_panel: '{"on":"yes","idle":7,"night":"25:00-07:00"}' }) });
check("odd stored fields are their defaults", JSON.stringify(t.ui.storedPanel()) === '{"on":false,"idle":5,"night":""}');
t = load({ store: storage({ dashboards_panel: "{not json" }) });
check("a damaged store is the defaults", t.ui.storedPanel().on === false);

// ── on ──
t = load();
t.ui.setPanel({ on: true, idle: 10, night: "22:00-07:00" });
await tick();
check("on marks the page", t.doc.documentElement.getAttribute("data-panel") === "on");
check("on is remembered", JSON.parse(t.store.getItem(t.ui.PANEL_KEY)).idle === 10);
check("on checks every 15 seconds, once", live(t).length === 1 && live(t)[0].ms === 15000);
check("on asks for the screen to stay awake", t.requests.join() === "screen");
check("and says it is", /being kept awake/.test(t.ui._panelState.wake));
t.ui.setPanel({ idle: 5 });
check("a second change does not start a second timer", live(t).length === 1);
t.ui.setPanel({ idle: 7 });
check("an idle time not offered is ignored", t.ui.storedPanel().idle === 5);
t.ui.setPanel({ on: false });
check("off again stops it and lets the screen sleep",
      !t.doc.documentElement.hasAttribute("data-panel") && live(t).length === 0 && t.ui._panelState.lock === null);

// Plain http: no wake lock to ask for, and the page says what to do instead.
t = load({ secure: false, wakeLock: "none", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
check("a stored on is applied as the file loads", t.doc.documentElement.getAttribute("data-panel") === "on");
check("over http it says the screen cannot be kept awake", /plain http address/.test(t.ui._panelState.wake));
t = load({ wakeLock: "refused", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
await tick();
check("a refusal is said with its reason", /would not keep the screen awake \(not allowed\)/.test(t.ui._panelState.wake));
t = load({ topbar: false, store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
check("a page with no top bar is left alone", !t.doc.documentElement.hasAttribute("data-panel") && live(t).length === 0);

// ── panelPlan ──
const P = load().ui.panelPlan;
const ON = { on: true, idle: 5, night: "22:00-07:00" };
// All day but one minute, as the end minute is out: which minute goes by the clock, or this fails when it runs at 11:59pm.
const allDay = new Date().getMinutes() < 45 ? "00:00-23:59" : "00:30-00:29";
const base = { now: 10 * 60000, last: 0, file: "room.html", loadedAt: 0, visible: true, typing: false,
               minutes: 12 * 60, returned: false };
const plan = (s, over) => JSON.stringify(P(s, Object.assign({}, base, over)));
check("idle long enough: back to Home", plan(ON, {}) === '{"go":"hub","clock":false}');
check("not idle long enough: stay", plan(ON, { now: 4 * 60000 }) === '{"go":"stay","clock":false}');
check("off: stay", plan(Object.assign({}, ON, { on: false }), {}) === '{"go":"stay","clock":false}');
check("never go back: stay", plan(Object.assign({}, ON, { idle: 0 }), {}) === '{"go":"stay","clock":false}');
check("already went back since the last touch: stay", plan(ON, { returned: true }) === '{"go":"stay","clock":false}');
check("a hub nobody touches still reloads after six hours",
      plan(ON, { file: "index.html", returned: true, now: 7 * 3600000, last: 0 }) === '{"go":"reload","clock":false}');
check("hidden: stay", plan(ON, { visible: false }) === '{"go":"stay","clock":false}');
check("typing in a box: stay", plan(ON, { typing: true }) === '{"go":"stay","clock":false}');
for (const f of ["settings.html", "setup.html", "alerts.html"]) {
    check(`${f} is left alone`, plan(ON, { file: f }) === '{"go":"stay","clock":false}');
}
check("on the hub: back to the top", plan(ON, { file: "index.html" }) === '{"go":"top","clock":false}');
check("the hub folder counts as the hub", plan(ON, { file: "" }) === '{"go":"top","clock":false}');
check("a hub open six hours reloads", plan(ON, { file: "index.html", now: 6 * 3600000, last: 6 * 3600000 - 5 * 60000 })
      === '{"go":"reload","clock":false}');
check("night and idle: the clock", plan(ON, { file: "index.html", returned: true, minutes: 23 * 60 }) === '{"go":"stay","clock":true}');
check("across midnight", plan(ON, { returned: true, minutes: 3 * 60 }) === '{"go":"stay","clock":true}');
check("the end minute is out", plan(ON, { returned: true, minutes: 7 * 60 }) === '{"go":"stay","clock":false}');
check("the start minute is in", plan(ON, { returned: true, minutes: 22 * 60 }) === '{"go":"stay","clock":true}');
check("night but touched lately: no clock", plan(ON, { now: 60000, minutes: 23 * 60 }) === '{"go":"stay","clock":false}');
check("with no idle return the clock waits a minute",
      plan(Object.assign({}, ON, { idle: 0 }), { now: 61000, minutes: 23 * 60 }) === '{"go":"stay","clock":true}');
check("no night hours: no clock", plan(Object.assign({}, ON, { night: "" }), { returned: true, minutes: 23 * 60 })
      === '{"go":"stay","clock":false}');

// ── the check itself ──
t = load({ file: "energy.html", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
t.ui._panelState.last = Date.now() - 6 * 60000;
t.ui._panelCheck();
check("an idle page goes to Home", t.went.join() === "index.html");
t.ui._panelCheck();
check("and only once until it is touched", t.went.length === 1);

t = load({ file: "index.html", store: storage({ dashboards_panel: JSON.stringify({ on: true, idle: 5, night: allDay }) }) });
t.ui._panelState.last = Date.now() - 6 * 60000;
t.ui._panelCheck();
const clock = t.doc.getElementById("dash-night");
check("the hub scrolls to the top", t.went.join() === "top");
check("the night clock shows", !!clock && /^\d{1,2}:\d\d(am|pm)$/.test(clock.children[0].textContent), clock && clock.children[0].textContent);
t.doc.fire("pointerdown");
check("a touch on the page leaves it, so the tap cannot press what is beneath", !!t.doc.getElementById("dash-night"));
let swallowed = 0;
clock.listeners.click.forEach(f => f({ preventDefault() { swallowed++; }, stopPropagation() { swallowed++; } }));
check("tapping the clock takes it away and swallows the tap", !t.doc.getElementById("dash-night") && swallowed === 2);

// A focused list or button is not typing; a text box is (review 10-12-2026).
for (const [el, want] of [[{ tagName: "SELECT" }, 1], [{ tagName: "INPUT", type: "checkbox" }, 1],
                          [{ tagName: "INPUT", type: "text" }, 0], [{ tagName: "TEXTAREA" }, 0],
                          [{ tagName: "DIV", isContentEditable: true }, 0]]) {
    t = load({ file: "energy.html", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
    t.doc.activeElement = el;
    t.ui._panelState.last = Date.now() - 6 * 60000;
    t.ui._panelCheck();
    check(`focus on ${el.tagName}${el.type ? " " + el.type : ""}${el.isContentEditable ? " editable" : ""}: ${want ? "goes" : "stays"}`,
          t.went.length === want);
}

// Find has the cursor from the moment it opens (3.115.0): left open, it held
// the panel off Home for good, and a box stands above the night clock.
{
    const idle = (file, night, more = {}) => {
        const p = load({ file, store: storage({ dashboards_panel: JSON.stringify({ on: true, idle: 5, night }) }) });
        const dialog = (id, stays) => { const d = new El("dialog"); d.id = id; d.open = true; d.close = () => { if (stays) throw new Error("no"); d.open = false; }; p.doc.body.appendChild(d); return d; };
        p.doc.querySelectorAll = sel => (sel === "dialog[open]" ? p.doc.body.children.filter(c => c.tagName === "DIALOG" && c.open) : []);
        if (more.find) { p.find = dialog("dash-find"); const i = new El("input"); i.type = "search"; Object.defineProperty(i, "type", { value: "search" }); p.find.appendChild(i); p.doc.activeElement = i; }
        if (more.sheet) p.sheet = dialog("some-sheet", more.stays);
        p.ui._panelState.last = Date.now() - (more.minutes ?? 6) * 60000;
        p.ui._panelCheck();
        return p;
    };
    const ALL = allDay;
    let p = idle("energy.html", "", { find: true });
    check("Find left open does not keep the panel from Home, and is shut", p.went.join() === "index.html" && !p.find.open);
    p = idle("energy.html", "", { find: true, minutes: 2 });
    check("while it is in use it stays, and so does the page", p.find.open && p.went.length === 0);
    p = idle("index.html", ALL, { sheet: true });
    check("a sheet left open is shut before the night clock comes, not left standing on it", !p.sheet.open && !!p.doc.getElementById("dash-night"));
    p = idle("settings.html", ALL, { find: true, sheet: true });
    check("where words may be unsaved only Find is shut, and the clock waits", !p.find.open && p.sheet.open && !p.doc.getElementById("dash-night") && p.went.length === 0);
    p = idle("settings.html", ALL, { find: true });
    check("with nothing else open there the clock comes", !p.find.open && !!p.doc.getElementById("dash-night"));
}

// The night clock and its hours go by the house's clock, not the tablet's.
{
    const p = load({ file: "index.html", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":"22:00-07:00"}' }) });
    const at = Date.UTC(2026, 6, 10, 21, 30);              // 10:30pm in London, whatever the tablet says
    p.win.INDIGO_CONFIG = { serverTz: "Europe/London" };
    p.win.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };
    p.ui._panelState.last = at - 6 * 60000;
    p.ui._panelCheck();
    const c = p.doc.getElementById("dash-night");
    check("10:30pm at the house is night, and is what the clock says", !!c && c.children[0].textContent === "10:30pm", c && c.children[0].textContent);
}

// The server must answer before the panel leaves the page.
{
    t = load({ file: "energy.html", store: storage({ dashboards_panel: '{"on":true,"idle":5,"night":""}' }) });
    let answer = false, asked = 0;
    t.win.fetch = () => { asked++; return answer ? Promise.resolve({ ok: true }) : Promise.reject(new Error("down")); };
    t.ui._panelState.last = Date.now() - 6 * 60000;
    t.ui._panelCheck();
    await tick();
    check("a server that does not answer keeps the panel where it is", t.went.length === 0 && asked === 1);
    answer = true;
    t.ui._panelCheck();
    await tick();
    check("it tries again on the next check and goes when it answers", t.went.join() === "index.html" && asked === 2);
}

// The night clock keeps going while the server does not answer (second review).
{
    t = load({ file: "energy.html", store: storage({ dashboards_panel: JSON.stringify({ on: true, idle: 5, night: allDay }) }) });
    t.win.fetch = () => Promise.reject(new Error("down"));
    t.ui._panelState.last = Date.now() - 6 * 60000;
    t.ui._panelCheck();
    await tick();
    check("the clock shows while the jump to Home waits", !!t.doc.getElementById("dash-night") && t.went.length === 0);
}

// The wake lock is never kept once the panel is off (review 10-12-2026).
{
    let resolve;
    const locks = [];
    t = load();
    t.win.navigator.wakeLock = { request: () => new Promise(r => { resolve = r; }) };
    t.ui.setPanel({ on: true });
    t.ui.setPanel({ on: false });
    const lock = { released: false, release() { this.released = true; }, addEventListener() {} };
    resolve(lock);
    await tick();
    check("a lock that arrives after Off is let go at once", lock.released && t.ui._panelState.lock === null);
    const listeners = [];
    t.win.navigator.wakeLock = { request: () => { const l = { released: false, release() { this.released = true; listeners.forEach(f => f()); },
                                                              addEventListener(_, f) { listeners.push(f); } };
                                                   locks.push(l); return Promise.resolve(l); } };
    t.ui.setPanel({ on: true });
    await tick();
    const first = t.ui._panelState.lock;
    first.released = true;                      // the browser dropped it (page hidden)
    t.ui.setPanel({ idle: 10 });                // asked again: a second lock
    await tick();
    const second = t.ui._panelState.lock;
    listeners[0]();                             // the first lock's late release event
    check("an old lock's release does not forget the new one", second && second !== first && t.ui._panelState.lock === second);
    t.ui.setPanel({ on: false });
    check("and Off lets the new one go", second.released && t.ui._panelState.lock === null);
}

// The clock's words.
const ui = load().ui;
check("clock text", ui.panelClockText(new Date(2026, 11, 10, 21, 5)) === "9:05pm"
      && ui.panelClockText(new Date(2026, 11, 10, 0, 0)) === "12:00am"
      && ui.panelClockText(new Date(2026, 11, 10, 12, 30)) === "12:30pm");
check("night choice words", ui.panelNightWords("22:00-07:00") === "Night clock 10pm to 7am"
      && ui.panelNightWords("") === "No night clock");

// ── the Menu page's controls ──
t = load();
const box = t.ui.panelControls();
const [sw, idle, night, note] = box.children;
check("Off is chosen at first", sw.children[0].classList.contains("selected") && idle.disabled && night.disabled);
check("the idle choices", idle.children.map(o => o.value).join() === "0,2,5,10,15,30");
sw.children[1].click();
await tick();
check("pressing On turns it on", t.ui.storedPanel().on && sw.children[1].classList.contains("selected") && !idle.disabled);
check("and the note says the screen is kept awake", /being kept awake/.test(note.textContent));
night.value = "23:00-06:00"; night.fire("change");
check("a night choice is saved", t.ui.storedPanel().night === "23:00-06:00");
idle.value = "15"; idle.fire("change");
check("an idle choice is saved", t.ui.storedPanel().idle === 15);
check("the Menu page carries the controls", /DashUI\.panelControls\(\)/.test(MENU) && /id="panel-row"/.test(MENU));
check("the night clock is styled in the sheet every framed page loads",
      /\.dash-night \{[^}]*position: fixed/.test(CHROME) && /\.panel-controls/.test(CHROME));

done();
