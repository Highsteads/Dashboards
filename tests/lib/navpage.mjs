// A small page for driving the shipped dashboards-nav.js: just enough of a
// document for the frame it builds. Used by test_nav.mjs and
// test_header_menu.mjs.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PAGES = path.join(HERE, "..", "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
export const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

export class Node {
    constructor(tag) {
        this.tagName = tag.toUpperCase(); this.attrs = {}; this.childNodes = []; this.parentNode = null;
        if (!("style" in this)) this.style = {};       // lib/syspage.mjs has one of its own
        this.listeners = {}; this._text = ""; this.hidden = false; this.doc = null;
    }
    get children() { return this.childNodes; }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() { const s = this.parentNode && this.parentNode.childNodes; return (s && s[s.indexOf(this) + 1]) || null; }
    set className(v) { this.attrs.class = v; } get className() { return this.attrs.class || ""; }
    set id(v) { this.attrs.id = v; } get id() { return this.attrs.id || ""; }
    set href(v) { this.attrs.href = v; } get href() { return this.attrs.href; }
    set type(v) { this.attrs.type = v; }
    set textContent(v) { this.childNodes.forEach(c => { c.parentNode = null; }); this.childNodes = []; this._text = String(v); }
    get textContent() { return this._text + this.childNodes.map(c => c.textContent).join(""); }
    set innerHTML(v) { this.textContent = ""; this.html = v; } get innerHTML() { return this.html || ""; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    get classList() {
        const set = () => new Set(this.className.split(/\s+/).filter(Boolean));
        return { contains: c => set().has(c),
                 toggle: (c, on) => { const s = set(); (on ?? !s.has(c)) ? s.add(c) : s.delete(c); this.className = [...s].join(" "); },
                 add: c => { const s = set(); s.add(c); this.className = [...s].join(" "); },
                 remove: c => { const s = set(); s.delete(c); this.className = [...s].join(" "); } };
    }
    has(cls) { return this.className.split(/\s+/).includes(cls); }
    appendChild(c) { return this.insertBefore(c, null); }
    insertBefore(c, before) {
        if (c.parentNode) c.parentNode.childNodes = c.parentNode.childNodes.filter(x => x !== c);
        c.parentNode = this;
        const i = before ? this.childNodes.indexOf(before) : -1;
        if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
        return c;
    }
    removeChild(c) { this.childNodes = this.childNodes.filter(x => x !== c); c.parentNode = null; return c; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    focus() { this.doc.activeElement = this; }
    all() { const out = []; const walk = n => { out.push(n); n.childNodes.forEach(walk); }; walk(this); return out; }
    matches(sel) {
        if (sel.startsWith(".")) return this.has(sel.slice(1));
        if (sel.startsWith("#")) return this.id === sel.slice(1);
        if (sel.startsWith("[")) return this.hasAttribute(sel.slice(1, -1));
        return this.tagName === sel.toUpperCase();
    }
    querySelectorAll(sel) {
        const parts = sel.split(/\s*>\s*|\s+/), last = parts.pop();
        return this.all().filter(n => {
            if (n === this || !compound(n, last)) return false;
            let up = n.parentNode;
            for (let i = parts.length - 1; i >= 0; i--) {
                while (up && !compound(up, parts[i])) up = up.parentNode;
                if (!up) return false;
            }
            return true;
        });
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function compound(n, sel) {
    const bits = sel.match(/^[a-z]+|\.[\w-]+|#[\w-]+|\[[\w-]+\]/gi) || [];
    return bits.length > 0 && bits.every(b => n.matches(b));
}

// One page at an address, with its frame built.
// `win` is anything more that the window has, `html` the page's own <html>.
// `coming` is a page still on its way: {list, got, t, w}, what has come so far, the scripts that have, the clock and what waits on it.
export function frame({ url = "/public/dashboards/room.html", config = {}, cameras, header = true, ui = true, store = {}, coming, win: more = {}, html } = {}) {
    const doc = { readyState: "complete", listeners: {}, activeElement: null, documentElement: html };
    const make = tag => { const n = new Node(tag); n.doc = doc; return n; };
    const body = make("body");
    const nav = make("nav"); nav.id = "dash-nav"; nav.className = "dash-nav"; body.appendChild(nav);
    let status = null;
    if (header) {
        const head = make("header"); head.className = "topbar"; body.appendChild(head);
        status = make("span"); status.className = "topbar-status"; head.appendChild(status);
    }
    const main = make("main"); body.appendChild(main);
    Object.assign(doc, {
        body, createElement: make,
        getElementById: id => body.all().find(n => n.id === id) || null,
        querySelector: s => body.querySelector(s.replace(/^body\s*>\s*/, "")),
        querySelectorAll: s => body.querySelectorAll(s),
        addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }, removeEventListener() {},
    });
    const u = new URL(url, "http://192.0.2.10:8176");
    const win = { document: doc, location: { pathname: u.pathname, search: u.search, hash: u.hash },
                  INDIGO_CONFIG: config, CAMERA_CONFIG: cameras, console, Date, Math,
                  listeners: {}, addEventListener(t, f) { (this.listeners[t] ||= []).push(f); },
                  localStorage: { getItem: k => (k in store ? store[k] : null) },
                  DashIcons: { svg: n => `<svg data-icon="${n}"></svg>` }, ...more };
    if (coming) {
        doc.readyState = "loading"; doc.getElementsByTagName = tag => coming.list.filter(x => tag === "*" || x.tagName === tag.toUpperCase());
        win.performance = { getEntriesByName: src => coming.got.filter(x => x === src) };
        win.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [coming.t])); } static now() { return coming.t; } };
        win.setTimeout = (f, ms) => coming.w.push({ f, at: coming.t + ms });
        win.location.reload = () => { coming.loads = (coming.loads || 0) + 1; };
    }
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-nav.js"), win, { filename: "dashboards-nav.js" });
    // Press a node as the browser would: what the page catches on the way down,
    // which may stop it there, then its own listeners, then its parents'.
    // Gives back whether the press reached the node.
    const say = (type, node) => { let stopped = false;
        (doc.listeners[type] || []).forEach(f => f({ type, target: node, preventDefault() {}, stopPropagation() { stopped = true; } })); return !stopped; };
    const click = node => {
        if (!say("click", node)) return false;
        for (let n = node; n; n = n.parentNode) (n.listeners.click || []).forEach(f => f({ target: node }));
        return true;
    };
    const press = node => { say("pointerdown", node); return click(node); };
    const key = k => (doc.listeners.keydown || []).forEach(f => f({ key: k, preventDefault() {} }));
    const all = sel => body.querySelectorAll(sel);
    const one = sel => body.querySelector(sel);
    const current = sel => all(sel).filter(n => n.hasAttribute("aria-current")).map(n => n.textContent);
    return { win, doc, body, nav, status, main, press, click, say, key, all, one, current, DashNav: win.DashNav };
}
