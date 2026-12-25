// A stand-in for the browser's page, for driving Home's own script with the
// markup it ships: enough of a document to parse plain HTML, find nodes by the
// selectors the page uses, move them and read them back. No layout.
const VOID = new Set(["img", "br", "input", "link", "meta", "hr", "source", "path", "circle", "rect", "line"]);
const unescape = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&middot;/g, "\u00b7").replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");
const escape = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

class Base {
    constructor() { this.parentNode = null; this.childNodes = []; }
    get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return !!n.isRoot; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get parentElement() { return this.parentNode; }
}
class Text extends Base {
    constructor(v) { super(); this.nodeType = 3; this.nodeName = "#text"; this.nodeValue = v; }
    get textContent() { return this.nodeValue; }
    get html() { return escape(this.nodeValue); }
}
export class El extends Base {
    constructor(tag) {
        super();
        this.nodeType = 1; this.tagName = this.nodeName = tag.toUpperCase(); this.attrs = {}; this.listeners = {};
        this.style = {};
        const el = this;
        this.dataset = new Proxy({}, {
            get: (_, k) => (typeof k === "string" && el.attrs["data-" + dash(k)] !== undefined ? el.attrs["data-" + dash(k)] : undefined),
            set: (_, k, v) => { el.attrs["data-" + dash(k)] = String(v); return true; },
            has: (_, k) => el.attrs["data-" + dash(k)] !== undefined,
        });
    }
    // attributes
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k in this.attrs; }
    removeAttribute(k) { delete this.attrs[k]; }
    setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === "style") for (const m of String(v).matchAll(/([a-z-]+)\s*:\s*([^;]+)/g)) this.style[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = m[2].trim();
    }
    get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
    get hidden() { return "hidden" in this.attrs; } set hidden(on) { if (on) this.attrs.hidden = ""; else delete this.attrs.hidden; }
    get className() { return this.attrs.class || ""; } set className(v) { this.attrs.class = String(v); }
    get classList() {
        const el = this, now = () => el.className.split(/\s+/).filter(Boolean), put = l => { el.className = l.join(" "); };
        return { contains: c => now().includes(c), add: (...c) => put([...new Set(now().concat(c))]),
                 remove: (...c) => put(now().filter(x => !c.includes(x))),
                 toggle: (c, on = !now().includes(c)) => { put(on ? [...new Set(now().concat(c))] : now().filter(x => x !== c)); return !!on; },
                 [Symbol.iterator]: () => now()[Symbol.iterator]() };
    }
    // the tree
    get children() { return this.childNodes.filter(n => n.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get lastElementChild() { return this.children[this.children.length - 1] || null; }
    sibling(step) { const all = this.parentNode ? this.parentNode.children : []; return all[all.indexOf(this) + step] || null; }
    get nextElementSibling() { return this.sibling(1); } get previousElementSibling() { return this.sibling(-1); }
    insertBefore(n, before) {
        n.remove();
        const i = before ? this.childNodes.indexOf(before) : this.childNodes.length;
        if (i < 0) throw new Error("insertBefore: not a child");
        n.parentNode = this; this.childNodes.splice(i, 0, n);
        return n;
    }
    appendChild(n) { return this.insertBefore(n, null); }
    removeChild(n) { this.childNodes = this.childNodes.filter(x => x !== n); n.parentNode = null; return n; }
    replaceChild(n, old) { this.insertBefore(n, old); this.removeChild(old); return old; }
    insertAdjacentElement(where, n) {
        if (where === "afterend") this.parentNode.insertBefore(n, this.nextElementSibling);
        else if (where === "beforebegin") this.parentNode.insertBefore(n, this);
        else if (where === "afterbegin") this.insertBefore(n, this.firstChild); else this.appendChild(n);
        return n;
    }
    contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
    // text and markup
    get textContent() { return this.childNodes.map(c => c.textContent).join(""); }
    set textContent(v) { this.childNodes.slice().forEach(c => this.removeChild(c)); if (v !== "") this.appendChild(new Text(String(v))); }
    get innerHTML() { return this.childNodes.map(c => c.html).join(""); }
    set innerHTML(v) { this.textContent = ""; parseInto(this, String(v)); }
    get html() {
        const tag = this.tagName.toLowerCase(), a = this.attributes.map(x => ` ${x.name}="${escape(x.value)}"`).join("");
        return VOID.has(tag) ? `<${tag}${a}>` : `<${tag}${a}>${this.innerHTML}</${tag}>`;
    }
    // finding
    matches(sel) { return sel.split(",").some(one => fits(this, one.trim())); }
    closest(sel) { let n = this; while (n && !(n.nodeType === 1 && n.matches(sel))) n = n.parentNode; return n || null; }
    querySelectorAll(sel) { if (sel.startsWith(":scope > ")) return this.children.filter(c => c.matches(sel.slice(9))); const out = []; (function walk(n) { n.children.forEach(c => { if (c.matches(sel)) out.push(c); walk(c); }); })(this); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    // being pressed
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); } removeEventListener() {}
    focus() {} blur() {} getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
}
for (const k of ["id", "href", "src", "alt", "title", "type"]) {
    Object.defineProperty(El.prototype, k, { get() { return this.attrs[k] || ""; }, set(v) { this.attrs[k] = String(v); } });
}
const dash = k => k.replace(/[A-Z]/g, c => "-" + c.toLowerCase());

function one(el, sel) {
    const bits = sel.match(/^[a-z][\w-]*|\*|#[\w-]+|\.[\w-]+|\[[^\]]+\]|:[a-z-]+(?:\([^)]*\))?/gi) || [];
    return bits.length > 0 && bits.every(b => {
        if (b === "*") return true;
        if (b[0] === "#") return el.id === b.slice(1);
        if (b[0] === ".") return el.classList.contains(b.slice(1));
        if (b[0] === "[") { const m = /^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(b); return !!m && el.hasAttribute(m[1]) && (m[2] === undefined || el.attrs[m[1]] === m[2]); }
        const kin = el.parentNode ? el.parentNode.children : [el];
        if (b === ":first-child") return kin[0] === el;
        if (b === ":last-child") return kin[kin.length - 1] === el;
        if (b === ":last-of-type") return kin.filter(k => k.tagName === el.tagName).pop() === el;
        if (b[0] === ":") throw new Error("this page stand-in does not know " + b);
        return el.tagName === b.toUpperCase();
    });
}
function fits(el, sel) {
    const parts = sel.replace(/\s*>\s*/g, " > ").split(/\s+/);
    const last = parts.pop();
    if (!one(el, last)) return false;
    if (!parts.length) return true;
    const direct = parts[parts.length - 1] === ">";
    if (direct) parts.pop();
    const rest = parts.join(" ");
    for (let up = el.parentNode; up && up.nodeType === 1; up = up.parentNode) {
        if (fits(up, rest)) return true;
        if (direct) return false;
    }
    return false;
}
function parseInto(root, html) {
    let at = root;
    for (const m of html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g)) {
        if (m[5] !== undefined) { at.appendChild(new Text(unescape(m[5]))); continue; }
        if (m[1]) { let n = at; while (n !== root && n.tagName !== m[1].toUpperCase()) n = n.parentNode; if (n !== root) at = n.parentNode; continue; }
        const el = new El(m[2]);
        for (const a of m[3].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) el.setAttribute(a[1], unescape(a[2] ?? a[3] ?? a[4] ?? ""));
        at.appendChild(el);
        if (!m[4] && !VOID.has(m[2].toLowerCase())) at = el;
    }
}

// A document holding `html`. `document.hidden` can be set by the test, and
// `document.say(type)` tells its listeners.
export function makeDocument(html) {
    const body = new El("body");
    body.isRoot = true;
    body.innerHTML = html;
    const listeners = {};
    return { body, head: new El("head"), documentElement: new El("html"), hidden: false, readyState: "complete", activeElement: null,
             createElement: tag => new El(tag), createElementNS: (_, tag) => new El(tag),
             getElementById: id => body.querySelector("#" + id), querySelector: s => body.querySelector(s), querySelectorAll: s => body.querySelectorAll(s),
             addEventListener(t, f) { (listeners[t] ||= []).push(f); }, removeEventListener() {},
             say: t => (listeners[t] || []).forEach(f => f({ type: t })) };
}
