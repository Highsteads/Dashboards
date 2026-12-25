// Filename:    test_build_reload.mjs
// Description: An open page reloads itself when the plugin is newer than the
//              code it is running (3.45.8). The stamp carries "build"; the
//              page knows window.DASHBOARDS_BUILD from config.js. A Safari
//              web app left open on the Mac mini ran 3.45.0 for hours after
//              3.45.7 was installed, and kept its old camera code with it.
//              Not on Settings and Alerts, where somebody may be typing
//              (F-182), nor on a page with something open to fill in
//              (data-editing): there the page says so and offers it.
// Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (1.1)
// Date:        23-12-2026
// Version:     1.1
//
// Run: node tests/test_build_reload.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { open, settle, words } from "./lib/syspage.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE_FILES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGE_FILES, "dashboards-gate.js"), "utf8");
// Where a line about the page stands: dashboards-auth.js's own function.
const PLACE = /window\.DashPageLine = (function[\s\S]*?\n    \});\n/.exec(fs.readFileSync(path.join(PAGE_FILES, "dashboards-auth.js"), "utf8"))[1];

function page({ mine = "3.45.7", hidden = false, hideDuringFetch = false, store = new Map(), cams = undefined, kept = undefined, path = "/public/dashboards/index.html" } = {}) {
    const calls = { reload: 0, replace: [] }, listeners = {};
    let now = 1_000_000;
    const on = {}, win = { DASHBOARDS_BUILD: mine, DASHBOARDS_CAMS: cams, DASHBOARDS_KEPT: kept,
        addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); },
        removeEventListener: (t, f) => { on[t] = (on[t] || []).filter(x => x !== f); } };
    const doc = { hidden, open: null, querySelector: s => (s === "[data-editing]" ? doc.open : null),
                  addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
                  removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); } };
    let stamp = { v: 1, boot: 1, ts: 1, hwm: 0, state: "run", build: "3.45.7" };
    const ctx = {
        window: win, document: doc, URL,
        location: { href: "http://h:8176" + path, pathname: path.replace(/[?#].*$/, ""),
                    reload: () => { calls.reload++; }, replace: u => calls.replace.push(u) },
        sessionStorage: { getItem: k => (store.has(k) ? store.get(k) : null),
                          setItem: (k, v) => store.set(k, String(v)) },
        Date: { now: () => now },
        fetch: async () => { if (hideDuringFetch) doc.hidden = true; return { status: 200, ok: true, json: async () => stamp }; },
        AbortController: class { constructor() { this.signal = {}; } abort() {} },
        setTimeout: () => 0, clearTimeout: () => {}, console,
    };
    vm.createContext(ctx);
    vm.runInContext(SRC, ctx);
    const G = win.DashGate;
    return {
        calls, doc, listeners, store, win, on, ctx, clock: ms => { now += ms; },
        async tick(build, cams, keeps) { stamp = Object.assign({}, stamp, { build, ts: stamp.ts + 1 }, cams === undefined ? {} : { cams }, keeps === undefined ? {} : { kept: keeps }); now += 3000; return G.check(); },
    };
}

let p = page();
await p.tick("3.45.7");
check("the same build as the page: no reload", p.calls.reload === 0 && !p.calls.replace.length);

p = page();
await p.tick("3.45.8");
check("a newer build on the server reloads a visible page", p.calls.reload === 1);
await p.tick("3.45.8");
check("…once, not on every stamp", p.calls.reload === 1);

// The reload came back with the old page (a stale cache): the second go puts
// the build in the address, which no cache can answer with the old page.
const shared = new Map();
p = page({ store: shared });
await p.tick("3.45.8");
p = page({ store: shared });                      // same tab, reloaded, still old code
await p.tick("3.45.8");
check("a second attempt navigates to an address carrying the build",
      p.calls.reload === 0 && p.calls.replace.length === 1 && /[?&]build=3\.45\.8/.test(p.calls.replace[0]),
      JSON.stringify(p.calls));
p = page({ store: shared });
await p.tick("3.45.8");
check("…and after two goes it stops (no reload loop)", p.calls.reload === 0 && !p.calls.replace.length);

// Since gate 1.1 a hidden page sends no stamp request at all, so the only way to
// learn of a new build while hidden is a fetch already in flight when the page went away.
p = page({ hideDuringFetch: true });
await p.tick("3.45.8");
check("a hidden page waits", p.calls.reload === 0);
p.doc.hidden = false;
(p.listeners.visibilitychange || []).forEach(f => f());
check("…and reloads when it is shown", p.calls.reload === 1);

p = page({ mine: null });
await p.tick("3.45.8");
check("a page that does not know its own build never reloads", p.calls.reload === 0);


// ── 3.79.0: a changed camera list reloads an open page ─────────────────
p = page({ cams: "aaaa" });
await p.tick("3.45.7", "aaaa");
check("same camera list: no reload", p.calls.reload === 0);
await p.tick("3.45.7", "bbbb");
check("a changed camera list reloads a visible page", p.calls.reload === 1);
await p.tick("3.45.7", "bbbb");
check("…once, not on every stamp", p.calls.reload === 1);
p = page({ cams: "aaaa", path: "/public/dashboards/settings.html" });
await p.tick("3.45.7", "bbbb");
check("never on the Settings page, where an edit may be open", p.calls.reload === 0 && !p.calls.replace.length);
p = page({ cams: undefined });
await p.tick("3.45.7", "bbbb");
check("an older config.js without the list fingerprint never reloads for it", p.calls.reload === 0);
p = page({ cams: "aaaa" });
await p.tick("3.45.7", undefined);
check("an older stamp without it never reloads for it", p.calls.reload === 0);


// ── 3.110.1: so does a change to what must stay on ─────────────────────
// Until somebody loaded the page again, a wall tablet gave a freezer a switch.
p = page({ kept: "aaaa" });
await p.tick("3.45.7", undefined, "aaaa");
await p.tick("3.45.7", undefined, undefined);
check("the same list, or an older stamp without one: no reload", p.calls.reload === 0);
await p.tick("3.45.7", undefined, "bbbb");
await p.tick("3.45.7", undefined, "bbbb");
check("a changed list of what must stay on reloads a visible page, once", p.calls.reload === 1);
p = page({ kept: "aaaa", path: "/public/dashboards/settings.html" });
await p.tick("3.45.7", undefined, "bbbb");
check("but not Settings, where that very list is being ticked", p.calls.reload === 0 && !p.calls.replace.length);


// Every page that shows cameras must load the gate, or it never hears that the
// list changed: cameras.html did not, and alone kept polling a removed camera.
{
    for (const f of fs.readdirSync(PAGE_FILES).filter(n => n.endsWith(".html"))) {
        const html = fs.readFileSync(path.join(PAGE_FILES, f), "utf8");
        if (!html.includes("CAMERA_CONFIG")) continue;
        check(`${f} shows cameras and loads dashboards-gate.js`, html.includes('src="dashboards-gate.js"'));
        if (!html.includes('src="dashboard.js"'))
            check(`${f} asks the gate itself`, /DashGate\.check\(\)/.test(html));
    }
}

// ── F-182: a page on which somebody may be typing is not loaded again under them ──
// The page's own content begins 74 px down, and 46 further once a card stands
// above it: under the title, where the page has the frame's head ("header"),
// or at the top of a page of the new look ("main"). `under` is where that
// content stands in the window.
function editing(file, { mine = "3.45.7", query = "", y = 0, top: kind = "header" } = {}) {
    const p = page({ mine, path: "/public/dashboards/" + file + query });
    const node = tag => ({ tag, style: {}, kids: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(k) { this.kids.push(k); return k; }, append(...k) { this.kids.push(...k); },
                           getBoundingClientRect: () => ({ bottom: 74 + 46 * cards().length - scrolled }) });
    const own = { className: "d-wrap d-narrow", kids: [] }, top = node(kind), cards = () => top.kids.flatMap(k => k.kids);
    let scrolled = y, ticks = [];
    if (kind === "main") Object.assign(top, { kids: [own], querySelector: s => (s === ".d-wrap" ? own : null), get firstChild() { return this.kids[0]; },
                                              insertBefore(k, at) { this.kids.splice(this.kids.indexOf(at), 0, k); return k; } });
    p.doc.querySelector = s => (s === "[data-editing]" ? p.doc.open : { "body > header.topbar": kind === "header" && top, "body > main.d-page": kind === "main" && top }[s]) || null;
    p.doc.createElement = node;
    p.win.DashPageLine = vm.runInNewContext("(" + PLACE + ")", { document: p.doc });
    p.win.scrollBy = (x, by) => { scrolled += by; };
    p.ctx.setInterval = fn => ticks.push(fn);
    p.ctx.clearInterval = id => { ticks[id - 1] = null; };
    return Object.assign(p, {
        top, cards, under: () => 74 + 46 * cards().length - scrolled, by: () => scrolled - y,
        does: type => (p.on[type] || []).slice().forEach(f => f({ type })),
        pass(ms) { for (let t = 0; t < ms; t += 100) { p.clock(100); ticks.forEach(f => f && f()); } },
        says: () => cards().map(c => c.kids.map(k => k.textContent).join(" | ")),
        listens: () => ["pointerdown", "pointerup", "pointercancel", "scroll"].map(t => (p.on[t] || []).length).join(),
    });
}
for (const file of ["settings.html", "alerts.html"]) {
    p = editing(file, { query: "?zone=3&build=3.45.1#cameras" });
    await p.tick("3.45.7");
    p.pass(2000);
    check(`${file}: nothing is said while the plugin is the page's own`, !p.top.kids.length);
    await p.tick("3.45.8");
    check(`${file}: a newer plugin does not load it again`, p.calls.reload === 0 && !p.calls.replace.length);
    checkEq(`${file}: a place for the words is there before they are, for a screen reader`, [p.top.kids.length, p.top.kids[0].attrs.role, p.says()], [1, "status", []]);
    p.pass(1000);
    checkEq(`${file}: it says so, with a way to do it`, p.says(), ["Dashboards has been updated. Reload when you have finished. | Reload"]);
    const again = p.cards()[0].kids[1];
    checkEq(`${file}: a link that Settings can ask about, to an address no cache can answer with the old page`, [again.tag, again.attrs.href], ["a", `http://h:8176/public/dashboards/${file}?zone=3&build=3.45.8`]);
    checkEq(`${file}: nothing under the title has moved`, [p.under(), p.by()], [74, 46]);
    for (let i = 0; i < 5; i++) { await p.tick("3.45.8"); p.pass(1000); }
    checkEq(`${file}: once, and never by itself`, [p.says().length, p.calls.reload, p.calls.replace.length], [1, 0, 0]);
    checkEq(`${file}: and it listens no longer`, p.listens(), "0,0,0,0");
}
{
    // A page of the new look has its title in its answer, and no head.
    p = editing("alerts.html", { top: "main", y: 900 });
    await p.tick("3.45.8"); p.pass(1000);
    checkEq("with no head it stands above the answer, as wide as that", [p.says().length, p.top.kids.map(k => k.className)], [1, ["d-wrap d-narrow", "d-wrap d-narrow"]]);
    check("before it, not after", p.top.kids[0].attrs.role === "status" && !p.top.kids[1].attrs);
    checkEq("and what is being read has not moved", [p.under(), p.by()], [74 - 900, 46]);
}
{
    p = editing("settings.html", { y: 900 });
    await p.tick("3.45.8");
    p.does("pointerdown");
    p.pass(3000);
    checkEq("not while a finger or a mouse button is down", p.says(), []);
    p.does("scroll");                                             // a scroll bar that is held, say
    p.pass(3000);
    checkEq("nor when the page has scrolled under it", p.says(), []);
    p.does("pointerup");
    p.pass(300);
    checkEq("nor in the moment after it", p.says(), []);
    for (let i = 0; i < 10; i++) { p.does("scroll"); p.pass(300); }
    checkEq("nor while the page is being scrolled", p.says(), []);
    p.does("pointerdown"); p.does("pointercancel");               // a press that turned into a scroll is no longer held
    p.pass(700);
    checkEq("but once it is still", [p.says().length, p.under(), p.by()], [1, 74 - 900, 46]);
}
{
    // Night check, with its list of what is counted open: the ticks are nobody's to throw away.
    p = editing("nightcheck.html", { top: "main" });
    p.doc.open = {};
    await p.tick("3.45.8"); p.pass(1000);
    checkEq("a page with something open to fill in waits too, and says so", [p.calls.reload, p.says()], [0, ["Dashboards has been updated. Reload when you have finished. | Reload"]]);
    p.doc.open = null;
    await p.tick("3.45.8");
    checkEq("once that is put away it loads itself again", [p.calls.reload, p.says().length], [1, 1]);
    p = page({ cams: "aaaa", path: "/public/dashboards/nightcheck.html" });
    p.doc.open = {};
    await p.tick("3.45.7", "bbbb");
    check("nor does a changed camera list load it again", p.calls.reload === 0);
    p.doc.open = null;
    await p.tick("3.45.7", "bbbb");
    check("until then", p.calls.reload === 1);
}
{
    p = editing("setup.html", { top: "" });
    await p.tick("3.45.8"); p.pass(1000);
    check("a page with no place for it has nothing said and is left alone", p.calls.reload === 0 && !p.top.kids.length);
    p = editing("setup.html"); delete p.win.DashPageLine;          // it has no dashboards-auth.js
    checkEq("nor has one without dashboards-auth.js, where the gate goes on", [await p.tick("3.45.8"), p.calls.reload, p.top.kids.length], ["ok", 0, 0]);
    p = editing("settings.html", { mine: null });
    await p.tick("3.45.8"); p.pass(1000);
    check("a page that does not know its own build says nothing", !p.top.kids.length);
}

// The whole of Settings, with the shipped gate: a save under way when the
// plugin is updated is answered, and what is not saved is asked about.
{
    let now = Date.UTC(2026, 11, 22, 18, 33), step = null;
    const stamp = { v: 1, boot: 1, ts: 5, hwm: 0, state: "run", build: "3.45.7" };
    const form = { ok: true, source: "store", rev: "17.5", config: { customLinks: [{ title: "Router", url: "http://192.0.2.1/" }] }, devices: [], actionGroups: [], folders: [], thermostats: [] };
    const s = await open("settings.html", {
        says: false, files: { "changed.stamp": stamp },
        answers: { getDashboardsConfig: form, saveDashboardsConfig: { ok: true, refreshed: true } },
        extra: { DASHBOARDS_BUILD: "3.45.7", AbortController, scrollBy() {}, setInterval: fn => { step = fn; return 1; } },
        before(win) {
            win.Date.now = () => now;
            vm.runInContext(SRC, win);
            const ask = win.DashUI.message;                       // the shared question looks at the gate first
            win.DashUI.message = async (n, q) => { now += 3000; stamp.ts++; await win.DashGate.check(); return ask(n, q); };
        },
    });
    const line = () => { const l = s.all('main [role="status"]').find(n => /updated/.test(n.textContent)); return l ? words(l) : null; };
    checkEq("Settings opens with nothing said of an update", line(), null);
    stamp.build = "3.45.8";
    await s.el("save-btn").click(); await settle();
    now += 1000; if (step) step(); await settle();
    checkEq("a save under way when the plugin is updated is answered", [s.el("save-msg").textContent, s.went], ["Saved. The pages use it now.", []]);
    checkEq("and the update is said above it all", line(), "Dashboards has been updated. Reload when you have finished. Reload");
    const box = s.el("site-name-in");
    box.value += " x"; await box.fire("input");
    let kept = false;
    await s.all('main [role="status"]').find(n => /updated/.test(n.textContent)).querySelector("a").fire("click", { preventDefault() { kept = true; } });
    checkEq("Reload asks first about a change that is not saved", [kept, s.asked], [true, ["You have changes that are not saved. Leave this page and lose them?"]]);
}

done();
