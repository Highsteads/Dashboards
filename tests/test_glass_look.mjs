// Filename:    test_glass_look.mjs
// Description: The glass look (3.75.0). Drives the shipped dashboards-ui.js:
//              a browser that chose nothing keeps the current look and gets
//              no tab bar; choosing glass sets data-look="glass", stores the
//              choice and builds the floating tab bar once, with the page's
//              own tab marked; choosing current takes both away; a stored
//              choice is applied the moment the file loads; storage that
//              throws keeps the current look; a page with no top bar (guest,
//              setup) gets no tab bar; the Menu page's Rooms list belongs to
//              Rooms. And the sheets: every glass rule waits for
//              data-look="glass" (bar the hidden tab bar and the Menu switch),
//              dashboards-chrome.css imports it first, and Reduce
//              Transparency is honoured.
// Author:      CliveS & Claude Opus 5.5
// Date:        02-12-2026
// Version:     1.0
//
// Run: node tests/test_glass_look.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const GLASS = fs.readFileSync(path.join(PAGES, "dashboards-glass.css"), "utf8");
const CHROME = fs.readFileSync(path.join(PAGES, "dashboards-chrome.css"), "utf8");
const MENU = fs.readFileSync(path.join(PAGES, "menu.html"), "utf8");

function storage() {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
             removeItem: k => m.delete(k), _m: m };
}
const throwing = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); },
                   removeItem() { throw new Error("no"); } };

// Just enough of a document for the look code.
class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = [];
                       this.parentNode = null; this.textContent = ""; this.listeners = {};
                       this.classList = { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); },
                                          contains(c) { return this.set.has(c); } }; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    click() { (this.listeners.click || []).forEach(f => f()); }
    set id(v) { this._id = v; } get id() { return this._id; }
    set className(v) { this.attrs.class = v; } get className() { return this.attrs.class; }
    set href(v) { this.attrs.href = v; } get href() { return this.attrs.href; }
    set type(v) { this.attrs.type = v; }
}
function page({ topbar = true } = {}) {
    const html = new El("html"), body = new El("body");
    const all = () => { const out = []; const walk = n => { out.push(n); n.children.forEach(walk); }; walk(body); return out; };
    const doc = {
        readyState: "complete", documentElement: html, body,
        createElement: t => new El(t), createTextNode: t => ({ textContent: t, parentNode: null, children: [] }),
        getElementById: id => all().find(n => n.id === id) || null,
        querySelector: sel => (sel === "body > header.topbar" && topbar ? {} : null),
        querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
        hidden: false,
    };
    return doc;
}
function load({ store = storage(), doc = page(), path = "/public/dashboards/room.html", search = "" } = {}) {
    const win = { document: doc, localStorage: store, location: { pathname: path, search },
                  addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
                  navigator: { userAgent: "test" } };
    win.window = win;
    const ctx = vm.createContext(win);
    vm.runInContext(SRC, ctx);
    return { ui: win.DashUI, doc, store };
}
const tabbar = doc => doc.getElementById("dash-tabbar");

// Nothing chosen: the current look, no tab bar.
let t = load();
check("nothing chosen keeps the current look", t.ui.storedLook() === "current"
      && !t.doc.documentElement.hasAttribute("data-look") && !tabbar(t.doc));

// Glass chosen: the attribute, the stored choice, one tab bar with Rooms marked on a room page.
t.ui.setLook("glass");
const bar = tabbar(t.doc);
check("glass sets data-look", t.doc.documentElement.getAttribute("data-look") === "glass");
check("glass is remembered", t.store.getItem(t.ui.LOOK_KEY) === "glass");
check("glass builds the tab bar", !!bar && bar.children.length === 5);
check("the room page's tab is Rooms", bar.children.filter(a => a.getAttribute("aria-current") === "page")
      .map(a => a.children[1].textContent).join() === "Rooms");
t.ui.setLook("glass");
check("the tab bar is built once", t.doc.body.children.filter(c => c.id === "dash-tabbar").length === 1);
t.ui.setLook("current");
check("current takes the look and the tab bar away",
      !t.doc.documentElement.hasAttribute("data-look") && !tabbar(t.doc) && t.store.getItem(t.ui.LOOK_KEY) === null);
check("an unknown look is current", t.ui.setLook("sparkly") === "current");

// A stored choice is applied as the file loads.
const s = storage(); s.setItem("dashboards_look", "glass");
t = load({ store: s, path: "/public/dashboards/energy.html" });
check("a stored glass is applied on load", t.doc.documentElement.getAttribute("data-look") === "glass" && !!tabbar(t.doc));
check("the Energy page's tab is Energy", tabbar(t.doc).children.find(a => a.getAttribute("aria-current") === "page")
      .children[1].textContent === "Energy");

// Storage that throws, and a page with no frame.
t = load({ store: throwing });
check("storage that throws keeps the current look", !t.doc.documentElement.hasAttribute("data-look"));
check("it still switches for the visit", t.ui.setLook("glass") === "glass"
      && t.doc.documentElement.getAttribute("data-look") === "glass");
t = load({ store: s, doc: page({ topbar: false }) });
check("a page with no top bar gets no tab bar", t.doc.documentElement.getAttribute("data-look") === "glass" && !tabbar(t.doc));

// Which tab a page belongs to.
const ui = load().ui;
check("the hub folder is Home", ui.tabFor("/public/dashboards/", "") === 0);
check("index.html is Home", ui.tabFor("/public/dashboards/index.html", "") === 0);
check("the Rooms list is Rooms", ui.tabFor("/public/dashboards/menu.html", "?g=rooms") === 1);
check("the Menu is Menu", ui.tabFor("/public/dashboards/menu.html", "") === 4);
check("Heating is Heating", ui.tabFor("/public/dashboards/heating.html", "") === 3);
check("a page no tab names has none", ui.tabFor("/public/dashboards/cameras.html", "") === -1);

// The Menu page's switch: two buttons, the chosen one marked and blue.
t = load();
const sw = t.ui.lookSwitch();
const [cur, gl] = sw.children;
check("the switch says Current and Glass", cur.textContent === "Current" && gl.textContent === "Glass");
check("Current is chosen at first", cur.classList.contains("selected") && cur.getAttribute("aria-pressed") === "true");
gl.click();
check("pressing Glass chooses it", gl.classList.contains("selected") && !cur.classList.contains("selected")
      && t.doc.documentElement.getAttribute("data-look") === "glass");
check("the Menu page carries the switch", /DashUI\.lookSwitch\(\)/.test(MENU) && /id="look-row"/.test(MENU));

// The sheets.
const rules = GLASS.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map(r => r.split("{")[0].trim())
    .filter(sel => sel && !sel.startsWith("@media") && !/^(from|to|\d)/.test(sel));
const loose = rules.filter(sel => !sel.replace(/\([^)]*\)/g, "()").split(",").every(p => /:root\[data-look="glass"\]/.test(p)
    || /^\.(dash-tabbar|look-row|look-switch)/.test(p.trim().replace(/^@media[^{]*/, "").trim())));
check("every glass rule waits for data-look, bar the hidden bar and the switch", loose.length === 0, loose.join(" | "));
check("the hidden tab bar is hidden outside glass", /\.dash-tabbar \{ display: none; \}/.test(GLASS));
check("Reduce Transparency is honoured", /prefers-reduced-transparency: reduce/.test(GLASS));
const firstRule = CHROME.replace(/\/\*[\s\S]*?\*\//g, "").trim();
check("dashboards-chrome.css imports the glass sheet first", firstRule.startsWith('@import url("dashboards-glass.css");'));

done();
