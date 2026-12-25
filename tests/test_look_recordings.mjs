// Filename:    test_look_recordings.mjs
// Description: The Recordings page in the new look (22-12-2026). One check for
//              each fault mended in that round that a machine can see: the way
//              back the frame now gives, characters used as icons, the list in
//              a box of its own (F-137), a wait with no end to it, an error
//              code shown to a person, and the reader's place and keyboard
//              when today's list is asked for again. Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_look_recordings.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const src = read("recordings.html");
const css = src.slice(src.indexOf("<style>"), src.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const body = src.slice(src.indexOf('<main class="d-page"'), src.indexOf("</main>"));
function fn(name) {
    const start = src.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = src.indexOf("{", start); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && !--depth) return src.slice(start, j + 1);
    }
    throw new Error("unbalanced: " + name);
}
const D = Math.floor(Date.UTC(2026, 11, 14) / 1000);
const ui = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl };
vm.createContext(ui);
vm.runInContext(read("dashboards-ui.js"), ui);
ui.window.DashIcons = { svg: n => `<svg ${n}>` };
vm.runInContext(read("recordings-view.js"), ui);
const RV = ui.window.RecordingsView;

console.log("\nthe frame gives the way back");
check("no link of the page's own, no top bar and no bridge", !/<a |topbar/.test(body) && !/dashboards-bridge/.test(src));
{
    const links = [{ href: "cameras.html" }, { href: "cameras.html?camera=192.0.2.8" }], home = { href: "index.html", getAttribute: () => "index.html" };
    links.forEach(l => { l.setAttribute = (k, v) => { l[k] = v; }; l.getAttribute = k => l[k]; });
    const c = { host: "192.0.2.9", every: () => c.host === "all", encodeURIComponent,
                document: { querySelectorAll: () => [home, ...links], addEventListener() {} } };
    vm.createContext(c);
    vm.runInContext(fn("tieLive"), c);
    c.tieLive();
    checkEq("Live and Cameras lead to the camera shown", links.map(l => l.href), Array(2).fill("cameras.html?camera=192.0.2.9"));
    c.host = "all"; c.tieLive();
    checkEq("and to them all from every camera's day", links.map(l => l.href), ["cameras.html", "cameras.html"]);
}

console.log("\nno character stands in for an icon");
for (const c of ["&larr;", "&rarr;", "\u2190", "\u2192"]) check("no " + c, !src.includes(c));
for (const [id, says] of [["prev", "The day before"], ["next", "The day after"]])
    check(`${says} is drawn and named`, new RegExp(`id="${id}" aria-label="${says}"><span data-icon="back"></span></button>`).test(body));
{
    const rows = RV.seenHtml({ clips: [{ id: 1, start: D, stop: D + 3600, src: "/r" }], detections:
        [{ at: D + 60, kind: "person" }, { at: D + 900, kind: "vehicle" }, { at: D + 1900, kind: "doorbell" }] }, "all", D + 4000);
    checkEq("each kind has a drawing of its own, not a coloured dot", [...rows.matchAll(/kind-icon" aria-hidden="true"><svg (\w+)>/g)].map(m => m[1]),
            ["bell", "car", "person"]);
    check("a row that plays says so with a mark at its end", (rows.match(/class="go"/g) || []).length === 3);
    check("no status colour on a sighting", !/seen-dot/.test(rows + css));
}

console.log("\nthe page scrolls, not a box in it (F-137)");
check("nothing scrolls inside the page", !/overflow-y|overflow:\s*auto|scrollTop/.test(css + src));
{
    // a page with a list of 44-pixel rows whose first row stands at `top`
    let active = null, scrolled = 0, list, top;
    const button = data => ({ dataset: data, focus(o) { active = this; this.quiet = !!(o && o.preventScroll); } });
    const box = {
        rows: [],
        getBoundingClientRect: () => ({ top: top - scrolled, bottom: top - scrolled + 44 * box.rows.length }),
        querySelectorAll: () => box.rows,
        contains: el => box.rows.includes(el),
        set innerHTML(html) {
            list = JSON.parse(html);
            box.rows = list.map((at, i) => Object.assign(button({ at: String(at), host: "192.0.2.9" }),
                { getBoundingClientRect: () => ({ top: top - scrolled + 44 * i, bottom: top - scrolled + 44 * (i + 1) }) }));
        },
    };
    const c = { $: () => box, JSON, Object, document: { get activeElement() { return active; } },
                window: { scrollBy: (x, y) => { scrolled += y; } } };
    vm.createContext(c);
    vm.runInContext(src.slice(src.indexOf("const written"), src.indexOf("function put(")) + fn("put") + "\nglobalThis.put = put;", c);
    top = 100; c.put("seen", "[9,8,7,6]");
    active = box.rows[2];
    c.put("seen", "[9,8,7,6]");
    check("the same list is not written again", active === box.rows[2]);
    c.put("seen", "[10,9,8,7,6]");
    check("the keyboard stays on the row it was on", active === box.rows[3] && active.dataset.at === "7" && active.quiet);
    checkEq("and nothing moves for a reader at the top", scrolled, 0);
    top = -60;                                    // the second row stands at the top of the screen
    c.put("seen", "[11,10,9,8,7,6]");
    checkEq("a new sighting above the screen moves nothing on it", scrolled, 44);
    scrolled = 0; top = -900;                     // the whole list is above the screen
    c.put("seen", "[12,11,10,9,8,7,6]");
    checkEq("nor what is below the list", scrolled, 44);
    scrolled = 0; top = -60; active = null;
    c.put("seen", "[3,2,1]");
    checkEq("another list altogether is left where it is", scrolled, 0);
}

console.log("\nwhich day");
{
    const el = {}, $ = id => el[id] || (el[id] = { focus() { focused = id; }, setAttribute() { this.every = true; }, removeAttribute() { this.every = false; } });
    let focused = null;
    const c = { $, today: () => "2026-12-14", oldestYmd: () => null, dayYmd: "2026-12-12", day: null, every: () => false,
                RV, document: { get activeElement() { return el.today; } } };
    vm.createContext(c);
    vm.runInContext(fn("drawDay"), c);
    c.drawDay();
    checkEq("a day further back has a way to today", [el.day.textContent, el.today.hidden, el.next.disabled], ["Saturday 12 December", false, false]);
    check("one camera has its lists side by side", el.lists.every === false && focused === null);
    c.dayYmd = "2026-12-14"; c.drawDay();
    checkEq("today needs none", [el.day.textContent, el.today.hidden, el.next.disabled], ["Today", true, true]);
    checkEq("and the keyboard is not left on a button that has gone", focused, "prev");
}

console.log("\nwaiting, and no answer");
checkEq("a wait says how long it can be", RV.answer({ key: true, state: "waiting" }).line, "Asking the Synology. It can take up to 45 seconds.");
check("which is what the page waits", /pendingMs: 45000/.test(src));
for (const status of [500, 503, 0])
    checkEq(`no code for a person (${status})`, RV.failure({ status }), "The Dashboards plugin did not answer.");
checkEq("a day that failed says when it is asked again", RV.answer({ key: true, state: "failed", why: "It did not answer." }).line, "It did not answer. It will be asked again in a minute.");

console.log("\nplaying");
{
    const run = reduced => {
        let how = null;
        const el = { video: { play: () => ({ catch() {} }), removeAttribute() {} }, perr: {}, cap: {},
                     player: { classList: { add() {} }, scrollIntoView: o => { how = o; } } };
        const c = { $: id => el[id], RV: { caption: () => "", blockedHere: () => "", streamUrl: () => "" }, cameras: [], host: "", dayYmd: "",
                    today: () => "", wantSound: false, location: {}, CAMCFG: {}, drawList() {}, retried: 0, lastT: 0, playing: null, pendingSeek: null,
                    window: { matchMedia: 1 }, matchMedia: q => ({ matches: reduced && /reduced-motion/.test(q) }) };
        vm.createContext(c);
        vm.runInContext(fn("play"), c);
        c.play({ src: "/r" }, 0);
        return how;
    };
    checkEq("the page glides to the player", run(false), { behavior: "smooth", block: "nearest" });
    checkEq("but not for a reader who asked for less motion (F-208)", run(true), { behavior: "auto", block: "nearest" });
}
check("the player's box does not jump when the picture arrives", /\.player video\{[^}]*aspect-ratio:auto 16\/9/.test(css));
check("a phone does not zoom in for the time box, nor when it is held on its side (F-184)", /@media \(max-width:699px\),\(pointer:coarse\)\{\.goto input\{min-height:44px;font-size:var\(--t-title\)\}\}/.test(css));

done();
