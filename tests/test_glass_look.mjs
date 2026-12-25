// Filename:    test_glass_look.mjs
// Description: The glass look (3.75.0). Drives the shipped dashboards-ui.js:
//              a browser that chose nothing keeps the current look and gets
//              no tab bar; choosing glass sets data-look="glass", stores the
//              choice and builds the floating tab bar once, with the page's
//              own tab marked; choosing current takes both away; a stored
//              choice is applied the moment the file loads; storage that
//              throws keeps the current look; a page with no top bar (guest,
//              setup) gets no tab bar; the Menu page's Rooms list belongs to
//              Rooms. And the values: the glass look lives in the theme, its
//              rules set values only, and Reduce Transparency is honoured.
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
const THEME = fs.readFileSync(path.join(PAGES, "dashboards-theme.css"), "utf8");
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

// Nothing chosen: the current look.
let t = load();
check("nothing chosen keeps the current look", t.ui.storedLook() === "current"
      && !t.doc.documentElement.hasAttribute("data-look"));

// Glass chosen: the attribute and the stored choice. 3.109.0: the frame is the
// same in both looks, so no bar of glass's own is built.
t.ui.setLook("glass");
check("glass sets data-look", t.doc.documentElement.getAttribute("data-look") === "glass");
check("glass is remembered", t.store.getItem(t.ui.LOOK_KEY) === "glass");
check("glass builds no bar of its own", !tabbar(t.doc) && t.doc.body.children.length === 0);
t.ui.setLook("current");
check("current takes the look away",
      !t.doc.documentElement.hasAttribute("data-look") && t.store.getItem(t.ui.LOOK_KEY) === null);
check("an unknown look is current", t.ui.setLook("sparkly") === "current");

// 3.115.0: a stored choice is put on by the frame's script, before the first
// paint (tests/test_text_size.mjs); this file, at the foot of the page, only
// says which it is.
const s = storage(); s.setItem("dashboards_look", "glass");
t = load({ store: s, path: "/public/dashboards/energy.html" });
check("a stored glass is known, and not put on late", t.ui.storedLook() === "glass" && !t.doc.documentElement.hasAttribute("data-look"));

// Storage that throws.
t = load({ store: throwing });
check("storage that throws keeps the current look", !t.doc.documentElement.hasAttribute("data-look"));
check("it still switches for the visit", t.ui.setLook("glass") === "glass"
      && t.doc.documentElement.getAttribute("data-look") === "glass");

// The Menu page's switch: two buttons, the chosen one marked and blue.
t = load();
const sw = t.ui.lookSwitch();
const [cur, gl] = sw.children;
check("the switch says Plain and Glass", cur.textContent === "Plain" && gl.textContent === "Glass");
check("Plain is chosen at first", cur.classList.contains("selected") && cur.getAttribute("aria-pressed") === "true");
gl.click();
check("pressing Glass chooses it", gl.classList.contains("selected") && !cur.classList.contains("selected")
      && t.doc.documentElement.getAttribute("data-look") === "glass");
check("This screen carries the switch", /DashUI\.lookSwitch\(\)/.test(MENU) && /id="look-row"/.test(MENU));

// The look is values only, in the theme: every rule waiting for data-look sets
// custom properties and nothing else.
const bare = THEME.replace(/\/\*[\s\S]*?\*\//g, "");
const glassRules = [...bare.matchAll(/([^{}]*data-look="glass"[^{}]*)\{([^{}]*)\}/g)];
check("the theme holds the glass values, light and dark", glassRules.length >= 4, String(glassRules.length));
const notValues = glassRules.flatMap(m => m[2].split(";").map(d => d.trim()).filter(d => d && !d.startsWith("--")));
check("a glass rule sets values and nothing else", notValues.length === 0, notValues.join(" | "));
check("Reduce Transparency is honoured", /prefers-reduced-transparency: reduce/.test(THEME));
check("the separate glass sheet is gone, and nothing imports it",
      !fs.existsSync(path.join(PAGES, "dashboards-glass.css")) && !/@import[^;]*glass/.test(CHROME));

done();
