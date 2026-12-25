// Filename:    test_first_pairing.mjs
// Description: A browser that holds no key asks the house for one. The question
//              counts as asked once it has been answered: most pages send such
//              a browser on to Home at once, which cuts the question off, and
//              Home used to take it as asked and show the form (3.109.0).
//              And where the browser goes then: on to the page it first opened,
//              once, and only if that is a page of these it may open (3.115.0).
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.1

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGES, "dashboards-auth.js"), "utf8");
const settle = () => new Promise(r => setImmediate(r));
const box = m => ({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } });

/* One page opened in one tab: `tab` and `kept` outlive it, as the browser's do. */
function open(tab, kept, answer) {
    const page = { asked: 0, reloads: 0, timers: [] };
    const ctx = {
        console, JSON, Object, String, Number, Date, Promise, Error, isFinite,
        location: { protocol: "http:", origin: "http://192.0.2.10:8176", hostname: "192.0.2.10", pathname: "/public/dashboards/active.html", reload: () => { page.reloads++; } },
        document: { title: "Dashboards", readyState: "complete", querySelector: () => null, addEventListener() {} },
        localStorage: box(kept), sessionStorage: box(tab), INDIGO_CONFIG: { baseURL: "http://192.0.2.10:8176" },
        setTimeout: (fn, ms) => { page.timers.push([fn, ms]); return page.timers.length; }, clearTimeout() {},
        fetch: () => { page.asked++; return answer; },
    };
    ctx.window = ctx;
    vm.runInContext(SRC, vm.createContext(ctx));
    page.ctx = ctx;
    return page;
}
const reply = o => Promise.resolve({ ok: true, json: async () => o });

{
    const tab = {}, kept = {};
    const left = open(tab, kept, new Promise(() => {}));           // sent on to Home before the answer came
    await settle();
    checkEq("asked, and not yet counted as asked", [left.asked, "dash_bootstrap_tried" in tab], [1, false]);
    const home = open(tab, kept, reply({ apiKey: "made-up" }));
    await settle(); await settle();
    checkEq("Home asks again, keeps the key and loads itself once", [home.asked, JSON.parse(kept.indigo_config).apiKey, home.reloads], [1, "made-up", 1]);
    checkEq("and with a key nobody asks", open(tab, kept, reply({})).asked, 0);
}
{
    const tab = {}, kept = {};
    const p = open(tab, kept, Promise.resolve({ ok: false, status: 403 }));
    await settle(); await settle();
    p.timers.filter(t => t[1] === 1500).forEach(t => t[0]());
    check("a house that says no is asked once in a tab", tab.dash_bootstrap_tried === "1" && !p.reloads);
    checkEq("not on the next page either", open(tab, kept, reply({ apiKey: "x" })).asked, 0);
}

// ── Reset connection (3.115.0) ──────────────────────────────────────────
console.log("\nReset connection forgets what it says it forgets");
{
    const press = (kept, yes = true) => { const p = open({}, kept, new Promise(() => {})), said = []; p.ctx.confirm = q => { said.push(q); return yes; }; p.ctx.resetConfig(); return { said: said.join("|"), left: Object.keys(kept).sort(), reloads: p.reloads }; };
    const KEY = JSON.stringify({ baseURL: "http://192.0.2.10:8176", apiKey: "made-up" }), LOOK = { dashboards_text: "130" };
    checkEq("a browser with the key: as it was", press({ indigo_config: KEY, dash_careful: "[]", ...LOOK }), { said: "Forget this browser\u2019s key? It may need pairing again before it can show anything.", left: ["dashboards_text"], reloads: 1 });
    const kept = { dash_guest: "made-up-pass", dash_careful: "[]", ...LOOK };
    checkEq("a guest who says no keeps the pass", press({ ...kept }, false), { said: "Forget this device\u2019s guest pass? It will show nothing of the house until it is given the guest link again.", left: ["dash_careful", "dash_guest", "dashboards_text"], reloads: 0 });
    checkEq("one who says yes to the same words has none", press(kept).left, ["dash_guest_ended", "dashboards_text"]);
    checkEq("and is not handed the house's key in its place, in this tab or another", [open({}, kept, reply({ apiKey: "made-up" })).asked, open({}, kept, reply({ apiKey: "made-up" })).asked], [0, 0]);
    kept.dash_guest = "another-pass";
    checkEq("a new guest link is a guest again", [open({}, kept, reply({})).ctx.INDIGO_CONFIG.guestToken, open({}, kept, reply({})).asked], ["another-pass", 0]);
    delete kept.dash_guest; kept.indigo_config = KEY; open({}, kept, reply({}));
    check("and once it has been given the key it is a browser like any other", !("dash_guest_ended" in kept));
    checkEq("one that holds both is told of both", press({ indigo_config: KEY, dash_guest: "made-up-pass" }), { said: "Forget this browser\u2019s key, and the guest pass it has as well? It may need pairing again before it can show anything.", left: [], reloads: 1 });
}

// ── on to the page it asked for (3.115.0) ───────────────────────────────
console.log("\non to the page it asked for");
const NAV = fs.readFileSync(path.join(PAGES, "dashboards-nav.js"), "utf8"), HOME = fs.readFileSync(path.join(PAGES, "dashboards-home.js"), "utf8");
const AT = "http://192.0.2.10:8176/public/dashboards/";
/* A tab: its pages come and go, what it keeps does not. Follows the page's own moves, and gives where it ends up. */
function browser({ kept = {}, tab = {}, config = {}, blocked = false, answer = () => new Promise(() => {}) } = {}) {
    const b = { kept, tab, trail: [], page: null,
        load(href, referrer = "") {
            const u = new URL(href, AT), moves = [];
            const store = blocked ? { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }, removeItem() { throw new Error("SecurityError"); } } : box(tab);
            const ctx = { console, JSON, Object, String, Number, Date, Promise, Error, isFinite, URL, AbortController, clearTimeout() {}, setTimeout: () => 0,
                location: { protocol: "http:", origin: u.origin, hostname: u.hostname, href: u.href, pathname: u.pathname, search: u.search, hash: u.hash, reload: () => moves.push(["reload", href]), replace: h => moves.push(["replace", h]) },
                document: { title: "Dashboards", readyState: "complete", referrer, querySelector: () => null, getElementById: () => null, addEventListener() {} },
                localStorage: box(kept), sessionStorage: store, INDIGO_CONFIG: Object.assign({ baseURL: u.origin }, config), fetch: () => answer() };
            ctx.window = ctx;
            vm.createContext(ctx);
            const run = src => vm.runInContext(src, ctx);
            const file = u.pathname.split("/").pop() || "index.html";
            b.trail.push(file + u.search + u.hash);
            if (file === "index.html") { run(HOME); run("DashHome.onHomePage()"); }
            if (!moves.length) { run(NAV); run(SRC); if (file === "index.html") run("DashPair.goOn()"); }
            b.page = ctx;
            const m = moves.shift();
            return m ? b.load(m[1], m[0] === "reload" ? referrer : u.href) : b;
        },
        /* What a page that can do nothing without a key does. */
        open(href) { const p = b.load(href).page; let to = ""; p.location.replace = h => { to = h; }; p.DashPair.need(); return b.load(to, p.location.href); },
        pair() { kept.indigo_config = JSON.stringify({ baseURL: "", apiKey: "made-up" }); return b; },
        at: () => b.trail[b.trail.length - 1] };
    return b;
}
{
    const b = browser().open("heating.html?zone=301#boost");
    checkEq("no key: Home, with the page's name for the form", [b.at(), b.page.DashPair.name()], ["index.html", "the page you opened"]);
    checkEq("a key: on to the page as it was asked for", b.pair().load("index.html").at(), "heating.html?zone=301#boost");
    checkEq("once: Home is Home the next time", b.load("index.html", AT + "heating.html").at(), "index.html");
}
for (const [href, name] of [["heating.html", "Heating"], ["settings.html#cameras", "Settings"], ["timeline.html?view=nights", "Nights"], ["plan.html", "Battery plan"], ["cost.html", "Money"], ["room.html?room=The%20Hall", "the page you opened"], ["meter.html?id=104", "the page you opened"], ["wifi-ap.html?id=5", "the page you opened"]]) {
    const b = browser().open(href);
    checkEq(`${href}: named, and gone on to`, [b.page.DashPair.name(), b.pair().load("index.html").at()], [name, href]);
}
{
    const b = browser({ answer: () => reply({ apiKey: "made-up" }) }).load("index.html");
    b.tab.dash_asked = "heating.html";
    await settle(); await settle();
    checkEq("the house gave the key itself: the same", [b.kept.indigo_config !== undefined, b.load("index.html").at()], [true, "heating.html"]);
}
{
    const b = browser().open("heating.html");
    checkEq("through the setup link, in the same tab", b.pair().load("index.html", AT + "setup.html").at(), "heating.html");
}
for (const bad of ["https://example.com/", "//example.com/x.html", "../other.html", "x\\y.html", "javascript:alert(1)", "setup.html#code", "guest.html", "index.html", "nothing.html", "heating.html?x=//example.com", "heating.html\nx", "a".repeat(400) + ".html"]) {
    const b = browser({ tab: { dash_asked: bad } }).pair().load("index.html");
    checkEq(`never to ${JSON.stringify(bad.slice(0, 40))}, and it is forgotten`, [b.at(), "dash_asked" in b.tab], ["index.html", false]);
}
for (const page of ["setup.html#" + "a".repeat(24), "guest.html", "index.html?hub=1", ""]) checkEq(`${page.slice(0, 12) || "the folder"} is not remembered`, "dash_asked" in browser().open(page).tab, false);
{
    const b = browser({ kept: { dash_guest: "made-up" } });
    checkEq("a guest is not kept waiting for a page that needs the key", [b.open("plan.html").at(), "dash_asked" in b.tab], ["index.html", false]);
    const g = browser().open("plan.html");
    g.kept.dash_guest = "made-up";
    checkEq("nor sent to one, paired as a guest after asking for it", g.load("index.html").at(), "index.html");
    const h = browser().open("heating.html");
    h.kept.dash_guest = "made-up";
    checkEq("but goes on to one a guest may see", h.load("index.html").at(), "heating.html");
}
checkEq("a page this house has not got: Home", browser({ config: { sigenAvailable: false } }).open("plan.html").pair().load("index.html").at(), "index.html");
{
    const own = { dashboards_home: "scenes.html" };
    const b = browser({ kept: Object.assign({}, own) }).open("heating.html");
    checkEq("a browser with a page of its own to open on still goes to the one it asked for", b.pair().load("index.html?home=1").at(), "heating.html");
    checkEq("and after that to its own", b.load("index.html?home=1").at(), "scenes.html");
}
{
    const b = browser({ blocked: true });
    checkEq("a browser that keeps nothing goes to Home, as it always did", [b.open("heating.html").at(), b.pair().load("index.html").at()], ["index.html", "index.html"]);
}
{
    // A key the house refuses is forgotten by the page that found out, and the page is remembered.
    const UI = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
    check("a refused key: the page is remembered before the key goes", /root\.DashPair\.keep\(\)[\s\S]{0,160}C\.clearConfig\(\)/.test(UI));
    const b = browser().pair().load("heating.html");
    b.page.DashPair.keep();
    delete b.kept.indigo_config;
    checkEq("and gone on to once there is a new one", [b.load("index.html").at(), b.pair().load("index.html").at()], ["index.html", "heating.html"]);
}

done("first pairing");
