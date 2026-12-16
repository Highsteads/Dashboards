// Filename:    test_device_ask.mjs
// Description: Whose device is this? (3.100.0), the browser's side. Drives the
//              shipped dashboards-auth.js and dashboards-ui.js: nothing is
//              asked or sent until the settings hold names; then each browser
//              is asked once, "Not now" and Escape ask again in a week and
//              "None of these" does not; a guest, a wall panel, a driven
//              browser and a hidden page are not asked; a tap in the first half second is
//              not an answer; the chosen name goes, percent-encoded, with
//              commands and plugin messages, never with a plain read; the Menu page
//              shows it and can change it.
// Author:      CliveS & Claude Fable 5.2
// Date:        15-12-2026
// Version:     1.0
//
// Run: node tests/test_device_ask.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const AUTH = read("dashboards-auth.js"), UI = read("dashboards-ui.js"), API = read("dashboard.js");
const NAMES = ["Sam’s iPhone", "Kitchen tablet"];
const WEEK = 7 * 86400000;

class El {
    constructor(tag) {
        this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = []; this.parentNode = null;
        this.textContent = ""; this.listeners = {}; this.style = {}; this.className = ""; this.disabled = false;
        const set = new Set();
        this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c),
                           toggle: (c, on) => (on ? set.add(c) : set.delete(c)) };
        if (tag === "dialog") { this.open = false; this.showModal = () => { this.open = true; }; this.close = () => { this.open = false; }; }
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k in this.attrs; }
    removeAttribute(k) { delete this.attrs[k]; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    fire(t, e) { (this.listeners[t] || []).forEach(f => f(e || { target: this })); }
    focus() { this.focused = true; }
}

function load({ ask = true, key = "k1", store = {}, names = NAMES, webdriver = false, hidden = false, guest = "", fail = false, leaving = false } = {}) {
    const m = new Map(Object.entries(store));
    if (key) m.set("indigo_config", JSON.stringify({ apiKey: key }));
    if (guest) m.set("dash_guest", guest);
    const storage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
    const body = new El("body"), listeners = {}, calls = [];
    const doc = { readyState: "complete", documentElement: new El("html"), body, hidden, title: "Dashboards",
                  createElement: t => new El(t), createTextNode: t => ({ textContent: t }),
                  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
                  addEventListener(t, f) { (listeners[t] ||= []).push(f); }, removeEventListener() {},
                  fire(t) { const l = listeners[t] || []; listeners[t] = []; l.forEach(f => f({})); } };
    const clock = { at: 1.8e12 };
    class FakeDate extends Date { static now() { return clock.at; } }
    const win = { document: doc, localStorage: storage, sessionStorage: { getItem: () => "1", setItem() {} },
                  navigator: { userAgent: "t", webdriver }, console, AbortController, JSON, Math, Promise,
                  Date: FakeDate, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
                  addEventListener() {}, removeEventListener() {},
                  location: { protocol: "http:", origin: "http://h:8176", hostname: "192.168.1.5",
                              pathname: "/public/dashboards/index.html", search: "", reload() {}, replace() {} },
                  INDIGO_CONFIG: { baseURL: "http://h:8176", ...(ask === null ? {} : { askDevice: ask }) },
                  fetch: async (url, opts) => {
                      calls.push({ url, opts });
                      if (fail) throw new Error("no answer");
                      return { ok: true, status: 200, headers: { get: () => "application/json" },
                               clone() { return this; }, json: async () => ({ ok: true, names }) };
                  } };
    win.window = win;
    if (leaving) win.DASH_HOME_LEAVING = true;
    vm.createContext(win);
    vm.runInContext(AUTH, win);
    vm.runInContext(UI, win);
    const dialog = () => body.children.find(c => c.tagName === "DIALOG") || null;
    const press = words => dialog().children.find(c => c.tagName === "BUTTON" && c.textContent === words).fire("click");
    return { win, m, calls, doc, dialog, press, clock, saved: () => JSON.parse(m.get("dash_device") || "null") };
}
const tick = () => new Promise(r => setTimeout(r, 5));
const header = call => call.opts.headers["X-Dashboards-Device"];

console.log("nothing is asked or sent unless the settings hold names");
for (const [what, opts] of [["switched off", { ask: false }], ["an older config.js", { ask: null }],
                            ["no key yet, or a guest", { key: "", guest: "g1" }],
                            ["a wall panel", { store: { dashboards_panel: '{"on":true,"idle":0,"night":""}' } }],
                            ["a browser driven by a program", { webdriver: true }]]) {
    const t = load(opts); await tick();
    check(what + ": no question, no request", !t.dialog() && t.calls.length === 0);
}
{
    const t = load({ ask: false, store: { dash_device: '{"name":"Kitchen tablet"}' } });
    checkEq("a name kept from before is not sent once it is switched off", { ...t.win.DashDevice.headers() }, {});
}
{
    const t = load({ names: [] }); await tick();
    check("a list with no names asks nothing", !t.dialog());
    const u = load({ fail: true }); await tick();
    check("no answer from the plugin asks nothing, and the next page tries again", !u.dialog() && u.win.DashDevice.wanted());
}

console.log("\nthe question, once");
{
    const t = load(); await tick();
    const d = t.dialog();
    check("asked, over the page", d && d.open && d.children[0].textContent === "Whose device is this?");
    checkEq("each name, then the two ways out", d.children.filter(c => c.tagName === "BUTTON").map(b => b.textContent),
            [...NAMES, "None of these", "Not now"]);
    check("the title takes the focus, so Return chooses nobody", d.children[0].focused === true);
    t.press(NAMES[0]);
    check("a tap in the first half second is not an answer", t.dialog() && t.saved() === null);
    t.clock.at += 600;
    t.press(NAMES[0]);
    check("a tap after it is", !t.dialog() && t.saved().name === NAMES[0]);
    check("and it is not asked again", t.win.DashDevice.wanted() === false);
    const u = load({ store: { dash_device: t.m.get("dash_device") } }); await tick();
    check("nor on the next page", !u.dialog() && u.calls.length === 0);
}
for (const [what, act] of [["Not now", t => t.press("Not now")],
                           ["Escape", t => t.dialog().fire("cancel", { preventDefault() {} })]]) {
    const t = load(); await tick(); t.clock.at += 600; act(t);
    check(what + ": closed, no name", !t.dialog() && t.win.DashDevice.name() === "" && !t.win.DashDevice.wanted());
    t.clock.at += WEEK - 1000; check(what + ": still quiet inside the week", !t.win.DashDevice.wanted());
    t.clock.at += 2000; check(what + ": asked again after it", t.win.DashDevice.wanted());
    t.clock.at -= 2 * WEEK; check(what + ": a clock put back does not silence it for good", t.win.DashDevice.wanted());
}
{
    const t = load(); await tick(); t.clock.at += 600; t.press("None of these");
    t.clock.at += 10 * WEEK;
    check("None of these is an answer: never asked again, nothing sent",
          !t.win.DashDevice.wanted() && Object.keys(t.win.DashDevice.headers()).length === 0);
}
{
    const t = load({ hidden: true }); await tick();
    check("not asked of a page nobody is looking at", !t.dialog());
    t.doc.hidden = false; t.doc.fire("visibilitychange"); await tick();
    check("asked when it is looked at", !!t.dialog());
}
for (const bad of ["{not json", "null", "5", '{"name":7}']) {
    const t = load({ store: { dash_device: bad } }); await tick();
    check("a damaged store asks afresh: " + bad, !!t.dialog() && t.win.DashDevice.name() === "");
}

console.log("\nwhat is sent");
{
    const t = load({ store: { dash_device: JSON.stringify({ name: NAMES[0] }) } });
    vm.runInContext(API + "\nglobalThis.API_ = IndigoAPI;", t.win);
    const api = new t.win.API_();
    api._gate = async () => {};
    await t.win.DashUI.message("boost", {});
    await api._cmd("indigo.device.turnOn", 5);
    await api._fetch("/v2/api/indigo.devices/5");
    const want = encodeURIComponent(NAMES[0]);
    check("a message carries the name, in plain characters", header(t.calls[0]) === want && /^[\x21-\x7e]+$/.test(want));
    check("so does a command, beside its key", header(t.calls[1]) === want && t.calls[1].opts.headers.Authorization === "Bearer k1");
    await api._fetch("/message/com.clives.indigoplugin.dashboards/changedSince/", { method: "POST", body: "{}" });
    check("a read does not, nor the poll for changes", header(t.calls[2]) === undefined && header(t.calls[3]) === undefined);
    await api.applyColour(5, { preset: "warm" });
    check("a colour does", header(t.calls[4]) === want);
    const long = "x".repeat(36) + "\u{1F4F1}".repeat(4);
    t.win.DashDevice.choose(long);
    check("a 40-character name with pictures in it is sent whole", decodeURIComponent(t.win.DashDevice.headers()["X-Dashboards-Device"]) === long);
    t.win.DashDevice.choose("\ud800");
    checkEq("a name that cannot be encoded sends none, and stops nothing", { ...t.win.DashDevice.headers() }, {});
}

console.log("\nthe Menu page's row");
{
    const t = load({ store: { dash_device: '{"name":"Kitchen tablet"}' } });
    const row = t.win.DashUI.deviceControls(), [name, b] = row.children;
    check("shows the name and Change", name.textContent === "Kitchen tablet" && b.textContent === "Change");
    b.fire("click"); await tick();
    check("Change asks, with today's name marked", t.dialog().children.find(c => c.textContent === "Kitchen tablet").classList.contains("selected"));
    t.clock.at += 600; t.press("Not now");
    check("Not now keeps the name it had", t.win.DashDevice.name() === "Kitchen tablet" && !b.disabled);
    b.fire("click"); await tick(); t.clock.at += 600; t.press(NAMES[0]);
    check("a new choice shows at once", name.textContent === NAMES[0]);
    const u = load({ fail: true, store: { dash_device: '{"name":""}' } });
    const [n2, b2] = u.win.DashUI.deviceControls().children;
    check("with none chosen it offers Choose", n2.textContent === "Not set" && b2.textContent === "Choose");
    b2.fire("click"); await tick();
    check("and says when the names cannot be had", /Could not get the names/.test(n2.textContent) && !b2.disabled);
    const menu = read("menu.html");
    check("the Menu page carries the row, hidden until it applies",
          /id="device-row" hidden/.test(menu) && /DashDevice\.on\(\)\) return;/.test(menu));
}

console.log("\nreview 16-12-2026");
for (const [what, act] of [["Not now", t => t.press("Not now")],
                           ["Escape", t => t.dialog().fire("cancel", { preventDefault() {} })]]) {
    // (53) None of these, then the list opened again from the Menu page and put away
    const t = load({ store: { dash_device: '{"name":""}' } });
    const [, b] = t.win.DashUI.deviceControls().children;
    b.fire("click"); await tick(); t.clock.at += 600; act(t);
    t.clock.at += 10 * WEEK;
    check(what + " after None of these keeps the answer: never asked again",
          !t.dialog() && t.saved().name === "" && !t.win.DashDevice.wanted());
}
{
    // (98) a Home page about to move on asks nothing
    const t = load({ leaving: true }); await tick();
    check("a Home page that is leaving neither asks nor sends a request", !t.dialog() && t.calls.length === 0);
    const u = load(); await tick();
    check("the question is still asked on an ordinary page", !!u.dialog());
}
{
    // (99) a name since taken out of Settings is marked
    const t = load({ store: { dash_device: '{"name":"Old phone"}' } });
    const [name, b] = t.win.DashUI.deviceControls().children;
    await tick();
    check("the Menu row says a name is no longer in the list", name.textContent === "Old phone (no longer in the list)");
    b.fire("click"); await tick();
    check("and so does the question", t.dialog().children.some(c => c.className === "dash-ask-gone" && /Old phone, which is no longer in the list/.test(c.textContent)));
    const u = load({ store: { dash_device: '{"name":"Kitchen tablet"}' } });
    const [n2] = u.win.DashUI.deviceControls().children; await tick();
    check("a name still in the list is shown plain", n2.textContent === "Kitchen tablet");
}

{
    const rule = /\.dash-ask \{([^}]*)\}/.exec(read("dashboards-chrome.css"))[1];
    check("the question is centred: the pages' reset zeroes a dialog's own margin", /margin: auto;/.test(rule));
}

console.log("\nthe Settings page");
{
    const src = read("settings.html");
    const at = src.indexOf("function collectDeviceNames");
    const fn = src.slice(at, src.indexOf("\n        }", at) + 10);
    const ctx = vm.createContext({});
    vm.runInContext(fn, ctx);
    const collect = value => vm.runInContext("collectDeviceNames", ctx)({ querySelector: () => (value === null ? null : { value }) });
    checkEq("one name to a line, blanks dropped", [...collect(" Sam's iPhone \n\nKitchen tablet\n")], ["Sam's iPhone", "Kitchen tablet"]);
    check("left alone when the card is not on the page", collect(null) === null && /deviceNames \? \{ deviceNames \} : \{\}/.test(src));
}
done();
