// Filename:    tests/lib/page.mjs
// Description: One page of the dashboards, run whole. Its markup is read into
//              a small stand-in document, its own script and the shared
//              scripts it names run in one sandbox, and the clock is the
//              test's to turn. A test sends readings, presses what the page
//              drew, and reads what the page then says.
//
//              Stand-ins, never the real thing: the house (IndigoAPI, every
//              call recorded), the network (fetch, answered by the test), the
//              frame, the gate and the chart library. A selector or an
//              element the stand-in does not know throws, so a test cannot
//              pass because nothing was found.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

export const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..",
    "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
export const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

const VOID = /^(area|base|br|col|hr|img|input|link|meta|source|track|wbr)$/;
const RAW = /^(script|style|textarea|title)$/;
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", hellip: "\u2026" };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] !== "#" ? ENT[e] || m
    : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
const encode = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const kebab = s => s.replace(/[A-Z]/g, c => "-" + c.toLowerCase());

// ── the document ────────────────────────────────────────────────────────────
class Text {
    constructor(data) { this.nodeType = 3; this.data = data; this.parentNode = null; }
    get textContent() { return this.data; }
    get outerHTML() { return encode(this.data); }
}

function parse(html, doc, into) {
    const stack = [into], top = () => stack[stack.length - 1];
    const rx = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?|\s*\/(?=>))*)\s*>|[^<]+|</gi;
    let m;
    while ((m = rx.exec(html))) {
        if (m[1]) {
            const at = stack.map(e => e.localName).lastIndexOf(m[1].toLowerCase());
            if (at > 0) stack.length = at;
        } else if (m[2]) {
            const el = new El(m[2].toLowerCase(), doc);
            for (const a of m[3].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))
                el.attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? "");
            top().appendChild(el);
            if (RAW.test(el.localName)) {
                const end = html.toLowerCase().indexOf("</" + el.localName, rx.lastIndex);
                if (end > rx.lastIndex) el.appendChild(new Text(html.slice(rx.lastIndex, end)));
                rx.lastIndex = html.indexOf(">", end) + 1;
            } else if (!VOID.test(el.localName)) stack.push(el);
        } else if (!m[0].startsWith("<!")) top().appendChild(new Text(decode(m[0])));
    }
}

// tag, #id, .class, [attr], [attr="v"], [attr~="v"], :checked, :not(...), joined by spaces or >
function compound(el, sel) {
    let rest = sel;
    const eat = rx => { const m = rx.exec(rest); if (m) rest = rest.slice(m[0].length); return m; };
    let m = eat(/^(\*|[a-z][\w-]*)/i);
    if (m && m[0] !== "*" && el.localName !== m[0].toLowerCase()) return false;
    while (rest) {
        if ((m = eat(/^#([\w-]+)/))) { if (el.id !== m[1]) return false; }
        else if ((m = eat(/^\.([\w-]+)/))) { if (!el.classList.contains(m[1])) return false; }
        else if ((m = eat(/^\[([\w-]+)(?:(~?)=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/))) {
            const v = el.getAttribute(m[1]), want = m[3] ?? m[4] ?? m[5];
            if (v === null || (want !== undefined && (m[2] ? !v.split(/\s+/).includes(want) : v !== want))) return false;
        } else if (eat(/^:checked/)) { if (!el.checked) return false; }
        else if ((m = eat(/^:not\(([^()]+)\)/))) { if (compound(el, m[1])) return false; }
        else throw new Error("the stand-in page does not know the selector " + sel);
    }
    return true;
}
function matches(el, selector, scope) {
    return selector.split(",").some(one => {
        const parts = one.trim().replace(/\s*>\s*/g, " > ").split(/\s+(?![^[]*\])/);
        const up = (node, i) => {
            if (i < 0) return true;
            if (parts[i] === ">") { const p = node.parentNode; return !!p && fits(p, parts[i - 1]) && up(p, i - 2); }
            for (let p = node.parentNode; p; p = p.parentNode) if (fits(p, parts[i]) && up(p, i - 1)) return true;
            return false;
        };
        const fits = (node, part) => part === ":scope" ? node === scope : node.nodeType === 1 && compound(node, part);
        return fits(el, parts[parts.length - 1]) && up(el, parts.length - 2);
    });
}

class El {
    constructor(tag, doc) {
        this.nodeType = 1; this.localName = tag; this.tagName = tag.toUpperCase(); this.doc = doc;
        this.attrs = {}; this.childNodes = []; this.parentNode = null; this.listeners = {}; this.scrolled = [];
        const set = {};
        this.style = new Proxy(set, { get: (s, k) => k === "setProperty" ? (n, v) => { s[n] = String(v); }
            : k === "removeProperty" ? n => { delete s[n]; } : k === "getPropertyValue" ? n => s[n] || "" : s[k] ?? "" });
        this.dataset = new Proxy({}, {
            get: (_, k) => typeof k === "string" ? this.getAttribute("data-" + kebab(k)) ?? undefined : undefined,
            set: (_, k, v) => { this.setAttribute("data-" + kebab(k), v); return true; },
            has: (_, k) => this.hasAttribute("data-" + kebab(k)),
            deleteProperty: (_, k) => { this.removeAttribute("data-" + kebab(k)); return true; } });
    }
    getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = String(v); }
    get className() { return this.attrs.class || ""; } set className(v) { this.attrs.class = String(v); }
    get classList() {
        const list = () => this.className.split(/\s+/).filter(Boolean), put = l => { this.className = l.join(" "); };
        return Object.assign(list(), {
            contains: c => list().includes(c),
            add: (...c) => put([...new Set([...list(), ...c])]), remove: (...c) => put(list().filter(x => !c.includes(x))),
            toggle: (c, on) => { const want = on ?? !list().includes(c); put(list().filter(x => x !== c).concat(want ? c : [])); return want; } });
    }
    get hidden() { return this.hasAttribute("hidden"); } set hidden(v) { v ? this.setAttribute("hidden", "") : this.removeAttribute("hidden"); }
    get disabled() { return this.hasAttribute("disabled"); } set disabled(v) { v ? this.setAttribute("disabled", "") : this.removeAttribute("disabled"); }
    get open() { return this.hasAttribute("open"); }
    set open(v) { if (!!v === this.open) return; if (v) this.setAttribute("open", ""); else this.removeAttribute("open"); if (this.localName === "details") this.doc.fire(this, "toggle"); }
    get checked() { return this._checked ?? this.hasAttribute("checked"); } set checked(v) { this._checked = !!v; }
    get value() {
        if (this._value !== undefined) return this._value;
        if (this.localName !== "select") return this.attrs.value ?? "";
        const all = this.querySelectorAll("option"); return ((all.find(o => o.hasAttribute("selected")) || all[0] || {}).attrs || {}).value ?? "";
    }
    set value(v) { this._value = String(v); }
    get defaultChecked() { return this.hasAttribute("checked"); } get defaultValue() { return this.attrs.value ?? ""; }      // as it was drawn
    get type() { return this.attrs.type || (this.localName === "input" ? "text" : ""); } set type(v) { this.attrs.type = String(v); }
    get title() { return this.attrs.title || ""; } set title(v) { this.attrs.title = String(v); }
    get children() { return this.childNodes.filter(n => n.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    get ownerDocument() { return this.doc; }
    get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.doc.root; }
    get textContent() { return this.childNodes.map(n => n.textContent).join(""); }
    set textContent(v) { this.empty(); if (v !== "") this.appendChild(new Text(String(v))); }
    get innerHTML() { return this.childNodes.map(n => n.outerHTML).join(""); }
    set innerHTML(v) { this.empty(); parse(String(v), this.doc, this); }
    get outerHTML() {
        const at = Object.entries(this.attrs).map(([k, v]) => v === "" ? ` ${k}` : ` ${k}="${encode(v).replace(/"/g, "&quot;")}"`).join("");
        return `<${this.localName}${at}>` + (VOID.test(this.localName) ? "" : this.innerHTML + `</${this.localName}>`);
    }
    // What a reader sees: no hidden part, no script, a space for any gap, and
    // between two parts that stand side by side with nothing written between.
    get words() {
        const out = [], walk = (n, i, all) => {
            if (n.nodeType === 3) { out.push(n.data); return; }
            if (n.hidden || /^(script|style|svg|dialog)$/.test(n.localName) && !n.open) return;
            const apart = !/^(b|i|em|strong|span|a|time|code|wbr)$/.test(n.localName) || (all && i && all[i - 1].nodeType === 1);
            if (apart) out.push(" "); n.childNodes.forEach(walk); if (apart && !/^(span|a|time)$/.test(n.localName)) out.push(" ");
        };
        walk(this); return out.join("").replace(/\s+/g, " ").trim();
    }
    empty() {
        const at = this.doc.activeElement;
        if (at && at !== this && this.contains(at)) this.doc.activeElement = this.doc.body;   // as a browser does
        this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = [];
    }
    appendChild(n) { if (n.parentNode) n.remove(); n.parentNode = this; this.childNodes.push(n); return n; }
    append(...all) { all.forEach(n => this.appendChild(typeof n === "string" ? new Text(n) : n)); }
    insertBefore(n, before) {
        if (n.parentNode) n.remove(); n.parentNode = this;
        const i = before ? this.childNodes.indexOf(before) : -1;
        if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); return n;
    }
    removeChild(n) { this.childNodes = this.childNodes.filter(x => x !== n); n.parentNode = null; return n; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
    querySelectorAll(sel) {
        const out = [], walk = n => n.childNodes.forEach(c => { if (c.nodeType === 1) { if (matches(c, sel, this)) out.push(c); walk(c); } });
        walk(this); return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    matches(sel) { return matches(this, sel, this); }
    closest(sel) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (n.matches(sel)) return n; return null; }
    addEventListener(t, f, o) { const on = o === true || (o && o.capture) ? (this.catches ||= {}) : this.listeners; (on[t] ||= []).push(f); }
    removeEventListener(t, f) { for (const on of [this.listeners, this.catches || {}]) on[t] = (on[t] || []).filter(x => x !== f); }
    dispatchEvent(e) { this.doc.fire(this, e.type, e); return true; }
    focus() { if (this.isConnected && !this.disabled) this.doc.activeElement = this; }
    blur() { this.doc.activeElement = this.doc.body; }
    click() { this.doc.press(this); }
    showModal() { this.setAttribute("open", ""); const b = this.querySelector("button"); if (b) b.focus(); }
    close() { if (!this.open) return; this.removeAttribute("open"); this.doc.fire(this, "close", { bubbles: false }); }
    scrollIntoView(o) { this.scrolled.push(o || {}); }
    get clientWidth() { return this.doc.width; }
    // A pen that measures: every letter 0.55 of the size asked for.
    getContext() { return { font: "", measureText(s) { return { width: String(s).length * 0.55 * parseFloat((/([\d.]+)px/.exec(this.font) || [0, 16])[1]) }; }, beginPath() {}, arc() {}, fill() {} }; }
    getBoundingClientRect() { return this.rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
}

// ── the clock ───────────────────────────────────────────────────────────────
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
function makeClock(start) {
    let now = start, seq = 0, due = [];
    const later = (every) => (fn, ms = 0, ...a) => { due.push({ id: ++seq, at: now + Math.max(+ms || 0, every ? 1 : 0), every: every ? Math.max(+ms || 0, 1) : 0, fn: () => fn(...a) }); return seq; };
    const drop = id => { due = due.filter(d => d.id !== id); };
    return {
        now: () => now, setTimeout: later(false), setInterval: later(true), clearTimeout: drop, clearInterval: drop,
        // The computer slept: hours on by the clock, and nothing ran.
        sleep(ms) { now += ms; },
        // Time passes, everything that falls due runs in its order, and what each one starts is let finish.
        async pass(ms) {
            const end = now + ms;
            await settle();
            for (;;) {
                const next = due.filter(d => d.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
                if (!next) break;
                now = Math.max(now, next.at);
                if (next.every) next.at = now + next.every; else drop(next.id);
                next.fn(); await settle();
            }
            now = end; await settle();
        },
    };
}

const STAND_INS = /^(config|dashboards-nav|dashboards-auth|dashboards-gate|dashboard|dashboards-alerts|a11y|standalone-nav|chart\.umd\.min)\.js$/;

/* openPage("room.html", {...}) runs the page as far as its first question.
     html     markup to run in place of the page's own file: the shared controls
              belong to no one page
     search   the address after the page's name, "?room=Hall"; hash, "#part"
     config   what config.js would have said
     answer   (what, body, page) => the reply to a file ("rooms.json") or to a
              call of the plugin ("cameraStills"): an object, a number for an
              HTTP status (an object with `httpStatus` has both), or an Error
              for no answer at all
     house    { turnOn(id) {...} }: what a command to the house does; a call
              with nothing here succeeds
     at, media, width   the time it is, in ms; (query) => whether it holds;
                        how wide the screen is
     stored   what this browser has kept from an earlier visit (localStorage)
     session  what this tab keeps from page to page, one store for them all */
export async function openPage(name, { html: markup = "", search = "", hash = "", config = {}, answer = () => 404, house = {}, at = Date.UTC(2026, 11, 22, 12, 0, 0), media = () => false, width = 390, stored = {}, session = null } = {}) {
    const html = markup || read(name), clock = makeClock(at), commands = [], asked = [], warnings = [];
    const doc = { nodeType: 9, readyState: "complete", hidden: false, visibilityState: "visible", listeners: {}, title: "", cookie: "", width };
    doc.root = new El("#document", doc);
    parse(html, doc, doc.root);
    const find = s => doc.root.querySelector(s);
    Object.assign(doc, {
        documentElement: find("html"), head: find("head"), body: find("body"), title: (find("title") || { textContent: "" }).textContent,
        getElementById: id => find(`[id="${id}"]`), querySelector: find, querySelectorAll: s => doc.root.querySelectorAll(s),
        createElement: t => new El(t.toLowerCase(), doc), createElementNS: (_, t) => new El(t, doc), createTextNode: t => new Text(t),
        addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }, removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); },
    });
    doc.activeElement = doc.body;

    const watching = new Set();
    const page = { name, doc, clock, commands, reads: [], asked, warnings, went: "", answer, house, live: [], media };
    class PageDate extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now()); } static now() { return clock.now(); } }
    const reply = async (what, body, signal) => {
        asked.push(body === undefined ? [what] : [what, body]);
        const given = new Promise((_, no) => signal && signal.addEventListener("abort", () => no(Object.assign(new Error("aborted"), { name: "AbortError" }))));
        const r = await Promise.race([page.answer(what, body, page), given]);
        if (r instanceof Error) throw r;
        const status = typeof r === "number" ? r : (r && r.httpStatus) || 200;
        return { ok: status < 300, status, headers: { get: () => null }, json: async () => { if (typeof r === "number") throw new Error("no body"); return structuredClone(r); }, text: async () => JSON.stringify(r) };
    };
    const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, clear: () => m.clear() }; };
    const refused = [];
    const api = new Proxy({}, { get: (_, k) => typeof k !== "string" || k === "then" ? undefined : k === "_guest" ? false
        : k === "onAuthFailure" ? f => { refused.push(f); }
        : k === "observeAll" ? (draw, ms, bad, good) => { page._draw = draw; page._bad = bad; page._good = good; }
        : async (...a) => { (/^get/.test(k) ? page.reads : commands).push([k, ...a]);
            // As the shipped client does: a refusal is told to whoever listens for one, and thrown.
            try { return page.house[k] ? await page.house[k](...a) : { success: true }; }
            catch (e) { if (e && (e.status === 401 || e.status === 403)) refused.forEach(f => f(e)); throw e; } } });
    const address = { pathname: "/public/dashboards/" + name, search, hash, host: "192.0.2.10:8176", hostname: "192.0.2.10", origin: "http://192.0.2.10:8176", protocol: "http:",
        get href() { return page.went || this.origin + this.pathname + search + hash; }, set href(v) { page.went = v; }, assign(v) { page.went = v; }, replace(v) { page.went = v; }, reload() { page.went = "reload"; } };
    const quiet = (...a) => { warnings.push(a.map(x => (x && x.message) || String(x)).join(" ")); };
    const win = {
        document: doc, location: address, history: { replaceState(a, b, u) { page.kept = String(u); }, pushState() {} }, navigator: { userAgent: "", language: "en-GB", clipboard: {} }, localStorage: store(), sessionStorage: session || store(),
        INDIGO_CONFIG: Object.assign({ baseURL: address.origin, apiKey: "test", serverTz: "Europe/London" }, config), listeners: {}, innerWidth: width, innerHeight: 844, devicePixelRatio: 1,
        console: { log() {}, info() {}, debug() {}, warn: quiet, error: quiet }, Date: PageDate, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, setInterval: clock.setInterval, clearInterval: clock.clearInterval,
        requestAnimationFrame: f => clock.setTimeout(() => f(clock.now()), 16), cancelAnimationFrame: clock.clearTimeout, performance: { now: () => clock.now() },
        fetch: (url, o) => { const msg = /\/message\/[^/]+\/([^/]+)\//.exec(url); return reply(msg ? msg[1] : String(url).replace(/\?.*$/, ""), msg ? JSON.parse(o.body) : undefined, o && o.signal); },
        matchMedia: q => ({ get matches() { return !!page.media(q); }, addEventListener() {}, removeEventListener() {} }),
        getComputedStyle: () => ({ getPropertyValue: () => "#123456" }), AbortController, URL, URLSearchParams, structuredClone, Intl, TextEncoder,
        addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }, removeEventListener() {},
        ResizeObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} }, MutationObserver: class { constructor(f) { this.look = f; } observe() { watching.add(this); } disconnect() { watching.delete(this); } },
        IndigoAPI: class { constructor() { return api; } static isConfigured() { return true; } static isNotUsed(d) { return /\bnot\s+used\b/i.test(String((d && d.name) || "")); } },
        DashGate: { check: async () => "up", reason: () => "" }, DashNav: { live: (k, v) => page.live.push([k, v]), rooms() {} },
        // What it keeps on the way, and where that leads, is in test_first_pairing.mjs.
        DashPair: { need() { address.href = "index.html"; }, keep() { page.asksBack = true; } },
    };
    Object.entries(stored).forEach(([k, v]) => win.localStorage.setItem(k, v));
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    // The frame is a stand-in, but how it says a time is the shipped file's own.
    const frame = vm.createContext({ Date: PageDate, get DashUI() { return win.DashUI; } });
    vm.runInContext("var window = globalThis;\n" + read("dashboards-nav.js"), frame);
    win.DashNav.clockWords = frame.DashNav.clockWords;

    // An event as the browser gives it: the element's own handler, what was listened for, then its parents'.
    doc.fire = (el, type, init = {}) => {
        let on = true;
        const e = Object.assign({ type, target: el, bubbles: true, key: undefined, defaultPrevented: false }, init, {
            preventDefault() { e.defaultPrevented = true; }, stopPropagation() { on = false; }, stopImmediatePropagation() { on = false; } });
        const down = []; for (let n = el; n; n = n.parentNode) down.unshift(n);
        for (const n of down) { e.currentTarget = n; for (const f of (on && n.catches && n.catches[type]) || []) f.call(n, e); }
        for (let n = el; n && on; n = init.bubbles === false ? null : n.parentNode) {
            e.currentTarget = n;
            const code = n.attrs && n.getAttribute("on" + type);
            if (code) vm.runInContext(`(function (event) { ${code} })`, win).call(n, e);
            for (const f of (n.listeners && n.listeners[type]) || []) f.call(n, e);
            if (typeof n["on" + type] === "function") n["on" + type](e);
        }
        if (on && init.bubbles !== false) for (const f of [...(doc.listeners[type] || []), ...(win.listeners[type] || [])]) f(e);
        return e;
    };
    doc.press = el => {
        if (!el) throw new Error("nothing to press");
        if (el.disabled) return;
        const before = el.checked;
        if (el.localName === "input" && el.type === "checkbox") el.checked = !before;
        const e = doc.fire(el, "click");
        if (el.localName === "input" && el.type === "checkbox" && !e.defaultPrevented) { doc.fire(el, "input"); doc.fire(el, "change"); }
        if (el.localName === "a" && !e.defaultPrevented && el.getAttribute("href")) page.went = el.getAttribute("href");
        if (el.localName === "label" && !e.defaultPrevented) { const box = el.querySelector("input"); if (box) doc.press(box); }
    };

    const run = (code, file) => vm.runInContext(code, win, { filename: file });
    Object.assign(page, {
        win, run,
        one: s => { const e = find(s); if (!e) throw new Error(`${name} shows nothing for ${s}`); return e; },
        all: s => doc.root.querySelectorAll(s), has: s => !!find(s),
        text: s => page.one(s).words,
        button: words => { const b = doc.root.querySelectorAll("button").find(x => x.words === words || x.getAttribute("aria-label") === words); if (!b) throw new Error(`${name} has no button "${words}"`); return b; },
        async press(el) { doc.press(typeof el === "string" ? page.one(el) : el); await settle(); },
        async key(el, k) { const e = doc.fire(typeof el === "string" ? page.one(el) : el, "keydown", { key: k }); await settle(); return e; },
        async set(el, v) { const x = typeof el === "string" ? page.one(el) : el; x.value = v; doc.fire(x, "input"); doc.fire(x, "change"); await settle(); },
        async readings(d) { if (!page._draw) throw new Error(name + " has not asked for the devices"); const list = structuredClone(d); if (page._good) page._good(list); page._draw(list); await settle(); },
        async noAnswer(e = new Error("Network error: Failed to fetch")) { if (!page._bad) throw new Error(name + " has not asked for the devices"); page._bad(e); await settle(); },
        pass: ms => clock.pass(ms),
        // What a browser does after each change of the page: whoever watches it is told.
        async changed() { for (const w of [...watching]) w.look([]); await settle(); },
    });
    // The page's own script tags, in the order they stand, and then those it has added to itself.
    const ran = new Set();
    for (let s; (s = doc.root.querySelectorAll("script").find(x => !ran.has(x)));) {
        ran.add(s);
        const src = s.getAttribute("src") || s.src;
        if (!src) run(s.textContent, name);
        else if (!STAND_INS.test(src)) run(read(src), src);
    }
    await settle();
    return page;
}
