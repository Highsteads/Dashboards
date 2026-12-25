// Loads the whole of Home's own script (without the line that starts it) and
// HomeView into a test's sandbox, so a test drives the shipped renderers with
// every helper they call, not a hand-picked list of them. A test's own stubs
// win: only what the sandbox does not already hold is supplied.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./minipage.mjs";

const require = createRequire(import.meta.url);
export const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..",
    "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");

export function pageSource(name = "index.html") {
    return fs.readFileSync(path.join(PAGES, name), "utf8");
}

export function homeScript() {
    const scripts = pageSource().match(/<script>[\s\S]*?<\/script>/g) || [];
    const js = scripts.map(s => s.slice(8, -9)).sort((a, b) => b.length - a.length)[0];
    const boot = js.search(/\n    if \(typeof IndigoAPI === "undefined" \|\| !IndigoAPI\.isConfigured\(\)\)/);
    if (boot < 0) throw new Error("Home's starting line was not found");
    return js.slice(0, boot);
}

export function homeView() {
    require(path.join(PAGES, "weather-view.js"));       // the rules of the weather, which it hands on
    require(path.join(PAGES, "alerts-view.js"));        // and the count of what is new in the log
    return require(path.join(PAGES, "home-view.js"));
}

export function loadHome(ctx) {
    const give = (name, value) => { if (ctx[name] === undefined) ctx[name] = value; };
    give("HomeView", homeView());
    give("window", {});
    give("document", { getElementById: () => null });
    ctx.document.addEventListener = ctx.document.addEventListener || (() => {});
    ctx.window.addEventListener = ctx.window.addEventListener || (() => {});
    ctx.window.INDIGO_CONFIG = ctx.window.INDIGO_CONFIG || {};
    give("DashUI", {
        liveness: () => ({ mark: () => {}, stale: () => false, why: () => "" }),
        cameraHealthTracker: () => ({ read: () => null }),
        authStrikes: () => ({ ok: () => {}, fail: () => {} }),
        serverNow: () => new Date(),
        serverTime: () => NaN,
    });
    give("EnergyFeed", require(path.join(PAGES, "energy-feed.js")));
    give("DashCalc", { fmtKw: n => String(n) });
    give("DashIcons", { has: () => false, svg: () => "" });
    give("DashNav", require(path.join(PAGES, "dashboards-nav.js")));
    if (ctx.window.DashAction) give("DashAction", ctx.window.DashAction);
    give("DashTile", ctx.window.DashTile || { lately: d => d, watts: () => null });
    give("setTimeout", () => 0);
    give("clearTimeout", () => {});
    give("setInterval", () => 0);
    give("clearInterval", () => {});
    const own = Object.entries(ctx);              // the test's stubs, which the script must not replace
    vm.runInContext(homeScript(), ctx, { filename: "index.html" });
    for (const [name, value] of own) ctx[name] = value;
    return ctx;
}

// The page and HomeView as one text, for a test that lifts single functions
// out: some moved from the page to home-view.js word for word.
export function homeSources() {
    return pageSource() + "\n" + pageSource("home-view.js");
}

const PAGE_SCRIPTS = ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "energy-calc.js",
                      "nightcheck-view.js", "floorplan-view.js", "plan-view.js", "weather-view.js", "alerts-view.js", "home-view.js", "energy-feed.js", "dashboards-nav.js"];

// A whole Home in a sandbox: the real rules HomeView leans on, HomeView, and
// the page's own script, over stand-in elements. `el(id)` is what a renderer
// wrote into; `run(expression)` runs a page function by name.
export function houseContext(nowMs, config = {}) {
    const els = {};
    const el = id => els[id] || (els[id] = { id, innerHTML: "", hidden: true, style: {}, className: "",
        attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; },
        classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [] });
    const ctx = { console, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        INDIGO_CONFIG: Object.assign({ serverTz: "Europe/London", sigenDeviceId: 900 }, config), CAMERA_CONFIG: {} };
    ctx.window = ctx;
    vm.createContext(ctx);
    if (nowMs) vm.runInContext(`Date.now = () => ${nowMs};`, ctx);
    for (const f of PAGE_SCRIPTS) vm.runInContext(pageSource(f), ctx, { filename: f });
    ctx.document = { getElementById: el, querySelector: () => null, addEventListener() {}, hidden: false };
    ctx.addEventListener = () => {};
    ctx.DashIcons = { has: () => false, svg: n => `<svg data-n="${n}"></svg>` };
    vm.runInContext(homeScript(), ctx, { filename: "index.html" });
    vm.runInContext("NIGHT_READ = true", ctx);         // Night check has answered: nothing chosen
    return { ctx, el, run: code => vm.runInContext(code, ctx) };
}

// Home as a browser holds it: the markup it ships in a stand-in page
// (minipage.mjs), its own script, a clock and timers the test moves on, a
// window that can be resized, cameras that answer or do not, and a live video
// link that records what was asked of it. Nothing reaches a network. `keep`
// names the page's own questions a test wants asked (they are stubs otherwise).
export function homePage({ now = Date.UTC(2026, 11, 22, 18, 0, 0), width = 1440, height = 900, touch = false, config = {}, cameras = {},
                           link = "vpn", verdict = { live: true, mbps: 60, needMbps: 11.2, why: "" }, observes = true, nightRead = true, keep = [], store = {} } = {}) {
    const html = pageSource();
    const doc = makeDocument(html.slice(html.indexOf("<main"), html.indexOf("</main>") + 7));
    const page = { doc, now, width, height, link, verdict, streams: [], asked: [], observers: [], decided: 0, idle: null, store: Object.assign({}, store), said: [],
                   patterns: { thumbPattern: "/t/{host}.jpg", imagePattern: "/f/{host}.jpg" }, pictures: {} };
    // the clock
    let timers = [], id = 0;
    const later = (f, ms, every) => { timers.push({ id: ++id, f, at: page.now + (ms || 0), every }); return id; };
    const flush = async () => { for (let i = 0; i < 40; i++) await null; };
    page.advance = async ms => {
        const end = page.now + ms;
        await flush();
        for (;;) {
            const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
            if (!next) break;
            page.now = Math.max(page.now, next.at);
            if (next.every) next.at += next.every; else timers = timers.filter(t => t !== next);
            next.f();
            await flush();
        }
        page.now = end;
    };
    // the window
    const media = [];
    const fits = q => q.split(",").some(one => one.split(/\s+and\s+/).every(part => {
        const m = /\(\s*([a-z-]+)\s*:\s*([^)]+?)\s*\)/.exec(part) || [];
        if (m[1] === "min-width") return page.width >= parseFloat(m[2]);
        if (m[1] === "max-width") return page.width <= parseFloat(m[2]);
        if (m[1] === "min-height") return page.height >= parseFloat(m[2]);
        if (m[1] === "max-height") return page.height <= parseFloat(m[2]);
        return m[1] === "pointer" ? (m[2] === "coarse") === touch : false;
    }));
    const matchMedia = q => {
        const mq = { media: q, get matches() { return fits(q); }, listeners: [], addEventListener(_, f) { this.listeners.push(f); }, removeEventListener() {} };
        media.push(mq);
        return mq;
    };
    page.resize = (w, h = 900) => {
        const before = media.map(m => m.matches);
        page.width = ctx.innerWidth = w;
        page.height = h;
        media.forEach((m, i) => { if (m.matches !== before[i]) m.listeners.forEach(f => f({ matches: m.matches })); });
    };
    const ctx = { console: { info() {}, log() {}, warn: (...a) => page.said.push(a.join(" ")), error: (...a) => page.said.push(a.join(" ")) },
        setTimeout: (f, ms) => later(f, ms), clearTimeout: t => { timers = timers.filter(x => x.id !== t); },
        setInterval: (f, ms) => later(f, ms, ms || 1), clearInterval: t => { timers = timers.filter(x => x.id !== t); },
        INDIGO_CONFIG: Object.assign({ serverTz: "Europe/London", sigenDeviceId: 900 }, config),
        CAMERA_CONFIG: Object.assign({ webrtcPath: "/webrtc/{host}" }, cameras), RTCPeerConnection: function () {}, matchMedia,
        localStorage: { getItem: k => page.store[k] ?? null, setItem: (k, v) => { page.store[k] = String(v); }, removeItem: k => { delete page.store[k]; } },
        __now: () => page.now, scrollY: 0, innerWidth: width };
    const winListeners = {};
    if (observes) ctx.IntersectionObserver = class {
        constructor(f) { this.f = f; this.of = []; page.observers.push(this); }
        observe(el) { this.of.push(el); } disconnect() { this.of = []; }
    };
    page.see = (elId, on) => page.observers.forEach(o => { if (o.of.some(el => el.id === elId)) o.f([{ isIntersecting: on }]); });
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext("Date.now = () => __now();", ctx);
    ctx.addEventListener = (t, f) => { (winListeners[t] ||= []).push(f); };
    page.say = (t, e = {}) => (winListeners[t] || []).forEach(f => f(e));
    ctx.document = doc;
    for (const f of PAGE_SCRIPTS) vm.runInContext(pageSource(f), ctx, { filename: f });
    ctx.DashIcons = { has: () => false, svg: n => `<svg data-n="${n}"></svg>` };
    // the cameras: page.pictures[host] = { at } (when its newest picture was
    // taken), { status } (refused) or nothing at all (no answer)
    ctx.DashUI.linkClass = () => page.link;
    ctx.DashUI.cameraStills = async () => page.patterns;
    ctx.DashUI.idleGuard = (ms, onIdle, onResume) => { page.idle = { ms, onIdle, onResume }; return page.idle; };
    ctx.DashUI.refreshStill = async (img, url) => {
        page.asked.push(url);
        const p = page.pictures[img.dataset.host];
        if (!p || p.status) throw Object.assign(new Error("no picture"), { status: p ? p.status : 0 });
        const stamp = new Date(p.at).toUTCString();
        if (img._stillMod === stamp) return "same";
        img._stillMod = stamp; img._stillObj = "blob:" + url; img.src = img._stillObj;
        return true;
    };
    ctx.DashRTC = {
        decide: async (n, o) => { page.decided++; page.decidedFor = o.hosts.slice(); return page.verdict; },
        makeVideo: () => { const v = doc.createElement("video"); v.srcObject = {}; return v; },
        url: h => "/webrtc/" + h, watchConnection: f => { page.connectionChanged = f; return () => {}; },
        start: (host, video, opts) => { const s = { host, video, opts, stopped: false, stop() { this.stopped = true; } }; page.streams.push(s); return s; },
    };
    vm.runInContext(homeScript(), ctx, { filename: "index.html" });
    for (const f of ["loadSummary", "_refreshBatteries", "_refreshSigen", "_refreshInsights", "_refreshLogWatch", "_refreshCamHealth"]) if (!keep.includes(f)) ctx[f] = async () => {};
    page.ctx = ctx;
    page.run = code => vm.runInContext(code, ctx);
    if (nightRead !== "own") page.run(`NIGHT_READ = ${nightRead}`);     // has Night check's choice come? "own": as the page itself starts
    page.el = elId => doc.getElementById(elId);
    page.live = () => page.streams.filter(s => !s.stopped).map(s => s.host);
    page.draw = devices => { ctx.__D = devices || []; page.run("_lastUpdate = Date.now(); _lastDevices = __D; renderAll(__D)"); };
    // Both pictures' places, as the page starts them at boot and once the link is known.
    page.cameras = async () => { page.run("renderPeek()"); await page.advance(0); page.run("renderCamerasOnce()"); await page.advance(0); };
    return page;
}
