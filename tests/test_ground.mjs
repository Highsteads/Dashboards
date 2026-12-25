// Filename:    test_ground.mjs
// Description: The shared parts the last pages of the new look stand on
//              (3.115.0): the box, the tick, the save bar and the dialog in
//              dashboards-blocks.css, what every page has whatever it draws,
//              DashUI.whyWords, DashNav.clockWords for moments far off, and
//              DashUI.arrive.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_ground.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, done } from "./lib/check.mjs";
import { frame, read } from "./lib/navpage.mjs";

/* ── a sheet as its rules: {media, sel, body} ──────────────────────────── */
function rules(file) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, ""), out = [];
    const walk = (text, media) => {
        for (let i = 0, open; (open = text.indexOf("{", i)) >= 0;) {
            let depth = 1, j = open + 1;
            for (; depth && j < text.length; j++) depth += text[j] === "{" ? 1 : text[j] === "}" ? -1 : 0;
            const sel = text.slice(i, open).trim(), body = text.slice(open + 1, j - 1);
            if (sel.startsWith("@")) walk(body, sel); else out.push({ media, sel, body });
            i = j;
        }
    };
    walk(css, "");
    return out;
}
const blocks = rules("dashboards-blocks.css");
const TOUCH = /max-width:\s*699px.*pointer:\s*coarse/;
// The declarations of every rule whose selector passes, outside any @media unless one is asked for.
const said = (test, media = null) => blocks.filter(r => (media ? media.test(r.media) : !r.media) && test(r.sel)).map(r => r.body).join(";");
const has = (body, decl) => body.split(";").map(d => d.trim()).includes(decl);
const begins = s => sel => sel.startsWith(s);

console.log("a box to type in");
const box = said(s => s.startsWith(".d-field>:where(input:not(") && s.includes("textarea"));
check("one box for typing, choosing and long text", box !== "" && /font:400 var\(--t-title\)/.test(box));
check("on the quiet ground, with an edge that can be seen", has(box, "background-color:var(--inset)") && has(box, "border:1px solid var(--edge)"));
check("its name stands over it", has(said(s => s === ".d-field"), "flex-direction:column"));
check("44 px to touch", has(said(s => s.startsWith(".d-field>") && s.includes("select"), TOUCH), "min-height:44px"));
check("a list to choose from grows with larger text, never held at 44 px", has(said(s => s.startsWith(".d-field>:where(select:not("), TOUCH), "height:max(44px,calc(1.412em + 12px))"));
check("a refused one is edged red", has(said(s => s === '.d-field>[aria-invalid="true"]'), "border-color:var(--bad)"));
check("a tick is left out of the box's rules", /\[type="checkbox"\]/.test(blocks.find(r => r.sel.startsWith(".d-field>:where(input:not(")).sel));

console.log("\na tick");
check("its words beside it, 44 px to touch", has(said(s => s === ":where(.d-tick)"), "display:flex") && has(said(s => s === ":where(.d-tick)", TOUCH), "min-height:44px"));
check("and a row of a list may be one, at the row's height (no weight of its own)", !blocks.some(r => r.sel === ".d-tick"));

console.log("\nthe save bar");
const bar = said(s => s === ".d-save");
check("held above the foot of the screen, over the phone's bar", has(bar, "position:sticky") && has(bar, "bottom:calc(var(--foot,0px) + 8px)"));
check("gone when nothing is changed", has(said(s => s === ".d-save[hidden]"), "display:none"));
check("what the keyboard brings up stops above it", /scroll-padding-bottom/.test(said(begins("html:has(.d-save"))));
const primary = blocks.find(r => r.sel.startsWith(".d-btn.d-primary"));
check("its button is blue", primary && has(primary.body, "background:var(--accent)"));
check("but red while it is on its way, and quiet when it can do nothing", primary && /:not\(\.d-waiting,:disabled,\[aria-disabled="true"\]\)/.test(primary.sel));

console.log("\na dialog");
check("on a card, with the only shadow of its kind", has(said(s => s === ".d-dialog"), "box-shadow:var(--lift-dialog)") && has(said(s => s === ".d-dialog"), "background:var(--card)"));
check("never taller than the screen", /max-height:calc\(100dvh - 48px\)/.test(said(s => s === ".d-dialog")) && has(said(s => s === ".d-dialog"), "overflow-y:auto"));
check("the page dimmed behind it", has(said(s => s === ".d-dialog::backdrop"), "background:var(--scrim)"));
check("its buttons in a row that wraps", has(said(s => s === ".d-acts"), "flex-wrap:wrap"));

console.log("\nwhat every page has, whatever it draws");
const moved = [[":root :where(button,input,select,textarea)", "font-family:inherit", ""],
    [':root input[type="range"]:focus-visible', "outline:3px solid var(--accent)", ""],
    [":root :where(b,strong,th,h1,h2,h3,h4)", "font-weight:600", ""],
    [":root :where(dialog)", "box-shadow:var(--lift-dialog)", ""],
    [":root :where(select:not([multiple],[size]))", "height:44px", TOUCH]];
for (const [sel, decl, media] of moved) check(`${decl}`, has(said(s => s === sel, media || null), decl));

console.log("\nwhy a question failed");
function page({ hash = "", found = () => null, observer = true } = {}) {
    let now = 0, ids = 0;
    const timers = new Map(), heard = { doc: {}, win: {} }, watching = [];
    const on = where => (t, f) => (heard[where][t] ||= new Set()).add(f);
    const off = where => (t, f) => heard[where][t] && heard[where][t].delete(f);
    const doc = { documentElement: {}, addEventListener: on("doc"), removeEventListener: off("doc"), querySelector: s => found(s),
                  getElementById: () => null, querySelectorAll: () => [], readyState: "complete" };
    const win = { document: doc, location: { hash, pathname: "/room.html", search: "" }, console, Date, Math, JSON, Promise,
                  addEventListener: on("win"), removeEventListener: off("win"),
                  setTimeout: (f, ms) => { timers.set(++ids, { f, at: now + ms }); return ids; }, clearTimeout: id => timers.delete(id),
                  setInterval: () => 0, clearInterval() {} };
    if (observer) win.MutationObserver = class { constructor(f) { this.f = f; } observe() { watching.push(this); } disconnect() { watching.splice(watching.indexOf(this), watching.includes(this) ? 1 : 0); } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    return { win, ui: win.DashUI, watching,
             drawn: () => watching.slice().forEach(w => w.f()),
             press: (t = "pointerdown") => [...(heard.doc[t] || [])].forEach(f => f({ type: t })),
             goTo: h => { win.location.hash = h; [...(heard.win.hashchange || [])].forEach(f => f()); },
             wait: ms => { now += ms; for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.f(); } },
             hears: () => Object.values(heard.doc).reduce((n, s) => n + s.size, 0) };
}
const { ui } = page();
const err = (message, more = {}) => Object.assign(new Error(message), more);
const why = e => ui.whyWords(e);
check("a key refused", why(err("HTTP 401", { status: 401, auth: true })) === "the house refused this device's key"
      && why(err("HTTP 403", { status: 403 })) === "the house refused this device's key");
check("the plugin's own words, with no full stop to double", why(err("That rule is not there.", { status: 409 })) === "That rule is not there");
check("words for what never left this device", why(err("the Dashboards plugin is restarting", { status: 0, sent: false })) === "the Dashboards plugin is restarting");
check("never a bare code", why(err("HTTP 500", { status: 500 })) === "the house did not answer");
check("a plugin that is not up, in the words of the gate", why(err("HTTP 503", { status: 503 })) === "the Dashboards plugin is restarting" && why(err("", { status: 503 })) === "the Dashboards plugin is restarting"
      && why(err("The heating controller is not running.", { status: 503 })) === "The heating controller is not running");
check("nor the browser's English", why(err("network error: Load failed", { status: 0 })) === "the house did not answer"
      && why(err("no answer from the plugin (timed out)", { status: 0 })) === "the house did not answer" && why(new TypeError("Failed to fetch")) === "the house did not answer");
check("nothing at all", why(null) === "the house did not answer" && why(err("")) === "the house did not answer");
check("the reflector's refusal is not a bad key: its own words",
      why(err("Not over the reflector: use the house's own address.", { status: 403, auth: true, body: { reason: "reflector_blocked", error: "Not over the reflector: use the house's own address." } }))
      === "Not over the reflector: use the house's own address");

console.log("\na moment far off");
const Nav = frame().DashNav;
const at = (d, m = 11, y = 2026, h = 21) => new Date(y, m, d, h, 40).getTime();
const noon = new Date(2026, 11, 22, 12, 0).getTime();
check("five days back is still its weekday", Nav.clockWords(at(17), noon) === "Thursday 9:40pm");
check("six days back says the date", Nav.clockWords(at(16), noon) === "Wednesday 16 December 9:40pm");
check("and so does six days on", Nav.clockWords(at(28), noon) === "Monday 28 December 9:40pm" && Nav.clockWords(at(27), noon) === "Sunday 9:40pm");
check("another year says the year", Nav.clockWords(at(30, 10, 2025), noon) === "Sunday 30 November 2025 9:40pm");
check("tomorrow, over the year's end, is a weekday", Nav.clockWords(at(1, 0, 2027), new Date(2026, 11, 31, 12).getTime()) === "Friday 9:40pm");
check("no moment, no words", Nav.clockWords(null, noon) === "" && Nav.clockWords(NaN, noon) === "");

console.log("\nbrought to the row the address names");
function row({ fold = false } = {}) {
    const classes = new Set(), attrs = {}, did = [];
    const details = fold ? { tagName: "DETAILS", open: false, parentElement: null } : null;
    return { did, attrs, details, classes, parentElement: details ? { tagName: "LI", parentElement: details } : null,
             classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
             hasAttribute: k => k in attrs, setAttribute: (k, v) => { attrs[k] = v; },
             scrollIntoView: o => did.push("scroll " + o.block), focus: () => did.push("focus") };
}
{
    let r = null; const asked = [];
    const p = page({ hash: "#d-123", found: s => { asked.push(s); return r; } });
    p.ui.arrive();
    check("asked for by the row's mark", asked.includes('[data-d~="123"]'));
    p.wait(5000);
    r = row({ fold: true });
    p.drawn();
    check("waited for, then ringed, brought to the middle and given the keyboard", r.classes.has("d-arrived") && r.did.join() === "scroll center,focus" && r.attrs.tabindex === "-1");
    check("the fold it is in is opened", r.details.open === true);
    const again = row(); r = again; p.drawn();
    check("a page that draws it anew keeps the ring and the keyboard, and does not jump again", again.classes.has("d-arrived") && again.did.join() === "focus");
    p.wait(3900);
    check("for four seconds", again.classes.has("d-arrived"));
    p.wait(200);
    check("and no longer", !again.classes.has("d-arrived") && p.watching.length === 0 && p.hears() === 0);
}
{
    const r = row(), p = page({ hash: "#a-456", found: s => (s === '[data-d~="a-456"]' ? r : null) });
    p.ui.arrive();
    check("a scene, by its own mark", r.classes.has("d-arrived"));
    p.press("keydown");
    check("the next press takes the ring away", !r.classes.has("d-arrived"));
}
{
    let r = null;
    const p = page({ hash: "#d-7", found: () => r });
    p.ui.arrive(); p.press(); r = row(); p.drawn();
    check("a press before it is there gives up: nothing jumps under a finger", !r.classes.has("d-arrived") && r.did.length === 0);
}
{
    let r = null;
    const p = page({ hash: "#d-7", found: () => r });
    p.ui.arrive(); p.press("wheel"); r = row(); p.drawn();
    check("nor under somebody who has begun to read on with the wheel", !r.classes.has("d-arrived") && r.did.length === 0 && p.hears() === 0);
    const q = page({ hash: "#d-7", found: () => r });
    r = row(); q.ui.arrive(); q.press("wheel");
    check("a wheel once the row is there leaves the ring", r.classes.has("d-arrived"));
    q.wait(5000);
    check("and then nothing is listened for", !r.classes.has("d-arrived") && q.hears() === 0);
}
{
    let r = null;
    const p = page({ hash: "#d-7", found: () => r });
    p.ui.arrive(); p.wait(21000); r = row(); p.drawn();
    check("nor after twenty seconds", r.did.length === 0 && p.watching.length === 0);
}
{
    const rows = { '[data-d~="1"]': row(), '[data-d~="2"]': row() };
    const p = page({ hash: "", found: s => rows[s] || null });
    p.ui.arrive();
    check("an address with no thing in it does nothing", p.hears() === 0 && p.watching.length === 0);
    p.goTo("#d-1");
    p.goTo("#d-2");
    check("a change of address on the same page is heard, and only the new one is ringed", !rows['[data-d~="1"]'].classes.has("d-arrived") && rows['[data-d~="2"]'].classes.has("d-arrived"));
    p.goTo("#money");
    check("another kind of address is left alone", !rows['[data-d~="2"]'].classes.has("d-arrived"));
}
check("the ring is a rule of the shared sheet", has(said(s => s === ".d-arrived.d-arrived"), "outline:2px solid var(--accent)"));

done("ground");
