// Filename:    tests/lib/syspage.mjs
// Description: Opens one page of the System family whole: its own markup and
//              scripts and the shared ones it links, over a small document
//              (navpage.mjs, with markup read into elements), and made-up
//              answers from the house. A test reads what the page drew
//              (page.html(id), page.all(selector)), presses what it made, and
//              sees what was sent (page.sent), asked (page.asked) and kept
//              (page.store). Nothing is fetched.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
import vm from "node:vm";
import { frame, read, Node } from "./navpage.mjs";

const VOID = new Set(["br", "img", "input", "hr", "meta", "link", "source", "col", "wbr"]);
const plain = t => t.replace(/&nbsp;/g, "\u00a0").replace(/&middot;/g, "\u00b7").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&hellip;/g, "\u2026").replace(/&amp;/g, "&");
function text(words) { const n = new Node("#text"); n._text = words; return n; }

/* Markup into elements, under `parent`. */
function grow(parent, markup) {
    const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
    const open = [parent];
    for (const m of String(markup).matchAll(re)) {
        const top = open[open.length - 1];
        if (m[1]) { const at = open.map(n => n.tagName).lastIndexOf(m[1].toUpperCase()); if (at > 0) open.length = at; }
        else if (m[5]) top.appendChild(Object.assign(text(plain(m[5])), { doc: parent.doc }));
        else if (m[2]) {
            const n = new Node(m[2]); n.doc = parent.doc;
            for (const a of (m[3] || "").matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))
                n.attrs[a[1]] = plain(a[2] ?? a[3] ?? a[4] ?? "");
            n.hidden = "hidden" in n.attrs; n.disabled = "disabled" in n.attrs; n.checked = n.defaultChecked = "checked" in n.attrs; n.open = "open" in n.attrs;
            if ("style" in n.attrs) n.style.cssText = n.attrs.style;
            top.appendChild(n);
            if (!m[4] && !VOID.has(m[2].toLowerCase())) open.push(n);
        }
    }
}

/* One simple selector: tag, .class, #id, [name], [name="value"], :checked, :not(...). */
function fits(n, sel) {
    if (n.tagName === "#TEXT") return false;
    const bits = sel.match(/^\*|^[a-z][\w-]*|\.[\w-]+|#[\w-]+|\[[\w-]+(?:="[^"]*")?\]|:not\([^)]*\)|:[\w-]+/gi) || [];
    return bits.length > 0 && bits.every(b => {
        if (b === "*") return true;
        if (b[0] === ".") return n.has(b.slice(1));
        if (b[0] === "#") return n.id === b.slice(1);
        if (b.startsWith(":not(")) return !b.slice(5, -1).split(",").some(x => fits(n, x.trim()));
        if (b === ":checked") return !!n.checked;
        if (b === ":disabled") return !!n.disabled;
        if (b[0] === ":") return false;
        if (b[0] !== "[") return n.tagName === b.toUpperCase();
        const [, name, want] = b.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
        const have = name === "hidden" ? (n.hidden ? "" : null) : n.getAttribute(name);
        return have !== null && (want === undefined || have === want);
    });
}
function found(root, sel) {
    const ways = sel.split(/,(?![^[(]*[\])])/).map(w => w.trim().replace(/\s*>\s*/g, " >").split(/\s+/));
    return root.all().filter(n => n !== root && ways.some(way => {
        const last = way[way.length - 1].replace(/^>/, "");
        if (!fits(n, last)) return false;
        let up = n.parentNode, tight = way[way.length - 1][0] === ">";
        for (let i = way.length - 2; i >= 0; i--) {
            const want = way[i].replace(/^>/, "");
            if (tight) { if (!up || !fits(up, want)) return false; }
            else { while (up && !fits(up, want)) up = up.parentNode; if (!up) return false; }
            tight = way[i][0] === ">";
            up = up.parentNode;
        }
        return true;
    }));
}

const kebab = k => "data-" + k.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
Object.defineProperties(Node.prototype, {
    innerHTML: { get() { return this.html || ""; }, set(v) { this.textContent = ""; this.html = String(v); grow(this, v); } },
    style: { get() { return (this._style ||= { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } }); } },
    dataset: { get() { const a = this.attrs; return (this._data ||= new Proxy({}, {
        get: (t, k) => (typeof k === "string" && kebab(k) in a ? a[kebab(k)] : undefined), set: (t, k, v) => { a[kebab(k)] = String(v); return true; },
        has: (t, k) => kebab(k) in a, deleteProperty: (t, k) => { delete a[kebab(k)]; return true; } })); } },
    options: { get() { return found(this, "option"); } },
    selected: { get() { return "selected" in this.attrs; }, set(on) { if (on) this.attrs.selected = ""; else delete this.attrs.selected; } },
    selectedIndex: { get() { const v = this.value; return this.options.findIndex(o => o.value === v); } },
    selectedOptions: { get() { return this.options.filter((o, i) => i === this.selectedIndex); } },
    text: { get() { return this.textContent; } },
    content: { get() { return this; } },          // what a <template> holds
    value: {
        get() {
            if (this._value !== undefined) return this._value;
            if (this.tagName === "SELECT") { const o = this.options.find(x => "selected" in x.attrs) || this.options[0]; return o ? o.value : ""; }
            return this.attrs.value ?? (this.tagName === "OPTION" || this.tagName === "TEXTAREA" ? this.textContent : "");
        },
        set(v) { this._value = String(v); },
    },
    ownerDocument: { get() { return this.doc; } },
    type: { get() { return this.attrs.type || (this.tagName === "INPUT" ? "text" : ""); }, set(v) { this.attrs.type = String(v); } },
    defaultValue: { get() { return this.attrs.value || ""; } },
    firstChild: { get() { return this.childNodes[0] || null; } },
    firstElementChild: { get() { return this.childNodes.find(n => n.tagName !== "#TEXT") || null; } },
    lastElementChild: { get() { return this.childNodes.filter(n => n.tagName !== "#TEXT").pop() || null; } },
    parentElement: { get() { return this.parentNode; } },
    nextElementSibling: { get() { const s = this.parentNode ? this.parentNode.children : []; return s[s.indexOf(this) + 1] || null; } },
    previousElementSibling: { get() { const s = this.parentNode ? this.parentNode.children : []; return s[s.indexOf(this) - 1] || null; } },
    childElementCount: { get() { return this.childNodes.filter(n => n.tagName !== "#TEXT").length; } },
    children: { get() { return this.childNodes.filter(n => n.tagName !== "#TEXT"); } },
});
Object.assign(Node.prototype, {
    matches(sel) { return sel.split(",").some(s => fits(this, s.trim())); },
    querySelectorAll(sel) { return found(this, sel); },
    append(...kids) { kids.forEach(k => this.appendChild(typeof k === "string" ? text(k) : k)); },
    replaceChildren(...kids) { this.textContent = ""; this.append(...kids); },
    insertAdjacentHTML(where, markup) { grow(this, markup); },
    remove() { if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this); this.parentNode = null; } },
    contains(n) { return this.all().includes(n); },
    closest(sel) { for (let n = this; n && n.tagName; n = n.parentNode) if (n.matches(sel)) return n; return null; },
    removeEventListener() {}, scrollIntoView() { this.scrolled = (this.scrolled || 0) + 1; }, setSelectionRange() {}, blur() {}, select() {}, showModal() { this.open = true; }, close() { this.open = false; },
    getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 20, bottom: 20, right: 100 }; },
    /* As the browser would: this element's own listeners, then its parents'. */
    fire(type, more) {
        const e = Object.assign({ type, target: this, preventDefault() {}, stopPropagation() { e.stopped = true; } }, more), runs = [];
        for (let n = this; n && !e.stopped; n = n.parentNode) {
            if (typeof n["on" + type] === "function") runs.push(n["on" + type](Object.assign(e, { currentTarget: n })));
            (n.listeners[type] || []).forEach(f => runs.push(f.call(n, Object.assign(e, { currentTarget: n }))));
        }
        (this.doc.listeners[type] || []).forEach(f => runs.push(f(e)));
        return Promise.all(runs);
    },
    /* A press on the words of a <details> opens or shuts it, as in a browser. */
    async click() {
        if (this.disabled) return;
        let kept = false;
        await this.fire("click", { preventDefault() { kept = true; } });
        const words = kept ? null : this.closest("summary"), fold = words && words.parentNode;
        if (fold && fold.tagName === "DETAILS") { fold.open = !fold.open; await fold.fire("toggle"); }
    },
});

export const settle = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
/* A failure as DashUI.message makes one. */
export const failed = (words, status = 0, more) => Object.assign(new Error(words), { status, auth: status === 401 || status === 403 }, more);

/* open("system-health.html", {answers: {systemHealth: {...}}})
     answers  name -> reply, an Error to throw, or a function of the question
     files    name -> what a plain fetch gives: an object, or a number for a status
     api      what Indigo's own list gives: {getDevices: async () => [...]}
     says     what confirm() is answered with (default true)                    */
export async function open(file, { search = "", hash = "", answers = {}, files = {}, api = {}, config = {}, cameras, store = {}, says = true, extra = {}, before, at = Date.UTC(2026, 11, 22, 18, 33) } = {}) {
    class PageDate extends Date { constructor(...a) { if (a.length) super(...a); else super(at); } static now() { return at; } }
    const html = read(file).replace(/<!--[\s\S]*?-->/g, "");
    const { win, doc, body, main } = frame({ url: "/public/dashboards/" + file + search + hash,
        config: Object.assign({ apiKey: "test-key", serverTz: "Europe/London" }, config), cameras });
    const sent = [], asked = [], polls = [], went = [], told = [], keep = Object.assign({}, store);
    // the page's own head and content in place of the frame's plain ones
    const holder = new Node("div"); holder.doc = doc;
    grow(holder, html.slice(html.search(/<body[^>]*>/)).replace(/^<body[^>]*>/, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<nav id="dash-nav"[\s\S]*?<\/nav>/, "").replace(/<\/body>[\s\S]*$/, ""));
    body.querySelectorAll("header").concat(main).forEach(n => n.remove());
    holder.childNodes.slice().forEach(n => body.appendChild(n));
    body.className = (html.match(/<body[^>]*class="([^"]*)"/) || [, ""])[1];
    Object.assign(doc, {
        documentElement: Object.assign(new Node("html"), { doc }), head: Object.assign(new Node("head"), { doc }), hidden: false, visibilityState: "visible",
        title: (html.match(/<title>([^<]*)/) || [, ""])[1], createTextNode: text, createDocumentFragment: () => Object.assign(new Node("fragment"), { doc }),
        querySelector: s => found({ all: () => [body, ...body.all().slice(1)] }, s.replace(/\bbody\s*>\s*|\bbody\s+/, ""))[0] || null,
        querySelectorAll: s => found(body, s),
    });
    Object.assign(win.location, { hostname: "192.0.2.10", protocol: "http:", origin: "http://192.0.2.10:8176", href: "http://192.0.2.10:8176/public/dashboards/" + file + search + hash,
                                  reload() { went.push("reload"); }, replace(u) { went.push(u); }, assign(u) { went.push(u); } });
    Object.assign(win, {
        localStorage: { getItem: k => (k in keep ? keep[k] : null), setItem: (k, v) => { keep[k] = String(v); }, removeItem: k => { delete keep[k]; } },
        sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, isSecureContext: false,
        navigator: { userAgent: "test", maxTouchPoints: 0 }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
        Date: PageDate, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: fn => setImmediate(fn), Intl, URLSearchParams, URL,
        getComputedStyle: () => ({ getPropertyValue: () => "" }), CSS: { escape: s => s }, scrollTo() {}, removeEventListener() {}, history: { replaceState() {}, pushState() {} },
        confirm: q => { asked.push(q); return typeof says === "function" ? says(q) : says; }, prompt: q => { asked.push(q); return null; }, alert: q => { asked.push(q); },
        fetch: async url => {
            const v = files[String(url).replace(/\?.*$/, "").replace(/^.*\//, "")], bad = v === undefined || typeof v === "number";
            return { ok: !bad, status: bad ? v || 404 : 200, headers: { get: () => null }, text: async () => (typeof v === "string" ? v : JSON.stringify(v)),
                     json: async () => { if (bad) throw new Error("not JSON"); return typeof v === "string" ? JSON.parse(v) : v; } };
        },
    }, extra);
    const SKIP = ["config.js", "dashboards-icons.js", "dashboards-nav.js", "standalone-nav.js", "a11y.js", "dashboards-gate.js", "dashboard.js"];
    for (const src of [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) if (!SKIP.includes(src)) vm.runInContext(read(src), win, { filename: src });
    win.DashIcons = { svg: n => `<svg data-icon="${n}"></svg>`, has: () => true, upgrade() {} };
    // Only for a page that loads dashboard.js: one that does not has no IndigoAPI in a browser either.
    if (/<script src="dashboard\.js"/.test(html)) {
        win.IndigoAPI = class { static isConfigured() { return true; } static clearConfig() { went.push("cleared"); } };
        Object.assign(win.IndigoAPI.prototype, { onAuthFailure() {}, observeAll() {}, getDevices: async () => [], getDevice: async () => { throw new Error("no answer"); }, getVariables: async () => [] }, api);
    }
    const nav = win.DashNav.live;
    win.DashNav.live = (key, state) => { told.push(state); nav(key, state); };
    if (win.DashUI) Object.assign(win.DashUI, {
        poll(fn) { polls.push(fn); return { stop() {}, run: fn }; },
        message: async (name, q) => {
            sent.push([name, JSON.parse(JSON.stringify(q || {}))]);
            let a = answers[name];
            if (typeof a === "function") a = a(q || {});
            if (a === undefined) a = failed("HTTP 503", 503);
            if (a instanceof Error) throw a;
            return JSON.parse(JSON.stringify(a));
        },
    });
    if (win.DashAlerts) win.DashAlerts.watch = () => ({ stop() {}, poll() {} });
    if (before) before(win);
    for (const js of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])) vm.runInContext(js, win, { filename: file });
    const poll = async () => { for (const fn of polls) await fn(); await settle(); };
    await settle();
    return { win, doc, body, sent, asked, went, told, polls, poll, answers, store: keep, el: id => doc.getElementById(id), all: s => found(body, s), one: s => found(body, s)[0] || null,
             html: id => (doc.getElementById(id) || {}).innerHTML || "", run: js => vm.runInContext(js, win) };
}

/* The words of a piece of markup, or of an element, as a reader gets them. */
export const words = what => (typeof what === "string" ? plain(what.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " "))
    : what.all().filter(n => n._text).map(n => n._text).join(" ")).replace(/\s+/g, " ").trim();
