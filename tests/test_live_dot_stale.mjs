// Filename:    test_live_dot_stale.mjs
// Description: The top bar's "· live" can say it is not (3.46.0). The hub,
//              Energy, Cost and System pages printed "· live" or "every 30s"
//              beside a pulsing green dot as fixed text, so a page whose data
//              had stopped still claimed to be live. DashUI.liveness turns the
//              bar amber and its words to "out of date" when nothing has been
//              marked for staleAfterMs, runs on its own timer, ignores time
//              spent hidden, and puts the page's own words back on the next
//              mark. The four pages must use it, and mark it only on data.
// Author:      CliveS & Claude Opus 5.5
// Date:        25-09-2026
// Version:     1.0
//
// Run: node tests/test_live_dot_stale.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { openAir, openWeather, station } from "./lib/weather-air.mjs";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const UI = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const CSS = fs.readFileSync(path.join(PAGES, "dashboards-chrome.css"), "utf8");

function fakeBar(freshHtml) {
    const classes = new Set();
    const cad = { innerHTML: freshHtml };
    return {
        cad,
        classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
                     contains: (c) => classes.has(c) },
        querySelector: (sel) => (sel === ".live-cadence" ? cad : null),
    };
}

function world() {
    const listeners = {};
    const timers = [];
    let t = 1_000_000;
    const doc = {
        hidden: false, readyState: "complete",
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        removeEventListener() {},
        querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
        createElement: () => ({ set textContent(_v) {}, style: {} }),
        head: { appendChild: () => {} },
        documentElement: { style: {} }, body: { classList: { add() {}, remove() {} } },
    };
    const win = { document: doc, location: { hostname: "192.168.1.10" }, INDIGO_CONFIG: {},
                  setInterval: (fn) => { timers.push(fn); return timers.length; }, clearInterval() {},
                  setTimeout, clearTimeout, Date, Math,
                  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
                  matchMedia: () => ({ matches: false, addEventListener() {} }),
                  getComputedStyle: () => ({ getPropertyValue: () => "" }),
                  requestAnimationFrame: (f) => setTimeout(f, 0), performance: { now: () => Date.now() } };
    win.window = win; win.self = win;
    vm.createContext(win);
    vm.runInContext(UI, win, { filename: "dashboards-ui.js" });
    return {
        win, doc,
        now: () => t,
        advance: (ms) => { t += ms; timers.forEach(fn => fn()); },
        fire: (ev) => (listeners[ev] || []).forEach(fn => fn()),
    };
}

// ── the pure rule ──
{
    const w = world();
    const st = (a, s) => w.win.DashUI.livenessState(a, s).stale;
    check("fresh at 0 ms", st(0, 30000) === false);
    check("the window itself is not stale", st(30000, 30000) === false);
    check("past the window is stale", st(30001, 30000) === true);
    check("no age yet is never stale", st(undefined, 30000) === false && st(NaN, 30000) === false);
    check("a clock that stepped back is not stale", st(-5, 30000) === false);
}

// ── the helper on a bar ──
{
    const w = world();
    const bar = fakeBar("&middot; live");
    const live = w.win.DashUI.liveness({ staleAfterMs: 30000, bars: [bar], now: w.now });
    w.advance(29000);
    check("before the first mark, inside the window, nothing turns amber", !bar.classList.contains("stale")
          && bar.cad.innerHTML === "&middot; live");
    // review 16-12-2026 (58): a page that never gets a reading says so
    w.advance(91000);
    check("a page that never gets a first reading turns amber after the window", bar.classList.contains("stale")
          && bar.cad.innerHTML === "&middot; out of date");
    live.mark();
    check("a mark is live", !bar.classList.contains("stale"));
    w.advance(29000);
    check("inside the window it stays live", !bar.classList.contains("stale"));
    w.advance(2000);
    check("its OWN timer turns it amber with no poll at all", bar.classList.contains("stale"));
    check("the words say so", bar.cad.innerHTML === "&middot; out of date", bar.cad.innerHTML);
    check("and no longer claim to be live", !/live/.test(bar.cad.innerHTML));
    live.mark();
    check("the next mark clears the amber at once", !bar.classList.contains("stale"));
    check("and puts the page's own words back", bar.cad.innerHTML === "&middot; live", bar.cad.innerHTML);

    // hidden time does not count
    w.doc.hidden = true;
    w.advance(600000);
    check("a hidden page is never painted amber", !bar.classList.contains("stale"));
    w.doc.hidden = false;
    w.fire("visibilitychange");
    check("coming back does not flash amber before the first poll", !bar.classList.contains("stale"));
    w.advance(31000);
    check("but a poll that stays dead after coming back is caught", bar.classList.contains("stale"));
    // review 16-12-2026 (56): amber when hidden stays amber on return until a mark
    w.doc.hidden = true;
    w.advance(5000);
    w.doc.hidden = false;
    w.fire("visibilitychange");
    check("a bar that was amber when hidden stays amber on return", bar.classList.contains("stale"));
    w.advance(5000);
    check("and stays so with no new data", bar.classList.contains("stale"));
    live.mark();
    check("until a poll returns data", !bar.classList.contains("stale"));
}

// ── what the frame shows (3.109.0) ──
check("the strip across the page is amber", /\.dn-stale\s*\{[^}]*var\(--warn\)/.test(CSS));
check("and so is the dot", /\.dn-old \.dn-dot\s*\{[^}]*var\(--warn\)/.test(CSS));
check("the dot does not pulse, so there is nothing to still for Reduce Motion",
      !/\.dn-dot[^{]*\{[^}]*animation/.test(CSS));
{
    const w = world();
    const told = [];
    let why = "unreachable";
    w.win.DashGate = { reason: () => why };
    w.win.DashNav = { live: (key, state) => told.push([key, state]) };
    const live = w.win.DashUI.liveness({ staleAfterMs: 30000, bars: [fakeBar("")], now: w.now });
    w.advance(5000);
    check("before a first reading the frame is told nothing", told.length === 0);
    live.mark();
    const at = w.now();
    check("a reading is passed on with its time", told.at(-1)[1].at === at && told.at(-1)[1].stale === false && told.at(-1)[1].why === "");
    w.advance(31000);
    check("a reading that stops is passed on as stale, naming the last one",
          told.at(-1)[1].stale === true && told.at(-1)[1].at === at && told.at(-1)[1].why === "unreachable");
    why = "stopped"; w.advance(5000);
    check("and not as out of reach while the plugin restarts", told.at(-1)[1].why === "");
    const key = told.at(-1)[0];
    live.stop();
    check("a watcher that stops is withdrawn", told.at(-1)[0] === key && told.at(-1)[1] === null);
}

// ── the five pages ──
for (const [page, window] of [["index.html", 30000], ["energy.html", 30000],
                              ["money.html", 300000], ["bill.html", 720000], ["system-health.html", 90000]]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    // Home (3.109.0), Energy (3.112.0), Money and The whole bill (3.113.0) have no top bar: the line over its answer is what is
    // watched, and it carries no fixed "live" words of its own to go stale.
    if (page !== "system-health.html")
        check(`${page}: its status line is watched (data-live), with the frame's place for the words`,
              /data-live><span id="ts"><\/span><span data-dn-live><\/span>/.test(src));
    else check(`${page}: its status line is watched (data-live)`, /class="topbar-status" data-live>/.test(src));
    check(`${page}: no fixed "live" or "every 30s" words left in it`, !/(·|&middot;)\s*(live|every)\b/.test(src));
    const old = /\bOLD_MS = (?:(\d+) \* MIN|(\d+))/.exec(code) || [];
    check(`${page}: it uses the shared helper with a ${window / 1000} s window`,
          new RegExp(`DashUI\\.liveness\\(\\{\\s*staleAfterMs:\\s*${window}\\s*\\}\\)`).test(code.replace("OLD_MS }", (old[1] ? old[1] * 60000 : old[2]) + " }")));
    const marks = code.split("_liveness.mark()").length - 1;
    check(`${page}: marked in exactly one place`, marks === 1, `found ${marks}`);
}
// Marked on data only: next to the line that stamps the time from a good reply.
{
    const energy = fs.readFileSync(path.join(PAGES, "energy.html"), "utf8");
    // 3.73.5: not for readings held over from before the inverter link dropped, and not for a reply that failed.
    check("energy: marked once for each answer, and only while the power itself is live", /if \(read\.live && heard !== _marked\) \{ _marked = heard; _liveness\.mark\(\); \}/.test(energy));
    for (const page of ["money.html", "bill.html"])
        check(`${page}: marked only once an answer has come`, /const r = await feed\.(live|economics)\([^)]*\);\s*auth\.ok\(\); _liveness\.mark\(\);/.test(fs.readFileSync(path.join(PAGES, page), "utf8")));
    const hub = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");
    check("hub: there is no second, footer line to go stale", !/id="ts-bot"|class="bottombar/.test(hub));
}

// ── 3.98.0: a page that cannot reach the house says so ──
{
    const w = world();
    let why = "unreachable";
    w.win.DashGate = { reason: () => why };
    const bar = fakeBar("&middot; live");
    const live = w.win.DashUI.liveness({ staleAfterMs: 30000, bars: [bar], now: w.now });
    live.mark();
    w.advance(31000);
    check("stale with no answer from the house says it cannot reach it",
          bar.cad.innerHTML === "&middot; can&rsquo;t reach the house", bar.cad.innerHTML);
    why = "stopped";
    w.advance(5000);
    check("stale while the plugin restarts still says out of date",
          bar.cad.innerHTML === "&middot; out of date", bar.cad.innerHTML);
    live.mark();
    check("and the next good poll puts the page's words back", bar.cad.innerHTML === "&middot; live");
    // The page's own countdown moves on between marks; a fresh bar is left alone.
    bar.cad.innerHTML = "&middot; Next 2s";
    w.advance(5000);
    check("a fresh bar is not rewritten, so a running countdown is not put back",
          bar.cad.innerHTML === "&middot; Next 2s", bar.cad.innerHTML);
}

// ── 3.98.0: four pages that sat at "Next 0s" through an outage; Weather and Air have the new look's form of it ──
for (const page of ["wifi.html", "wifi-ap.html"]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    check(`${page}: its status line is watched (data-live)`, /class="topbar-status" data-live>/.test(src));
    check(`${page}: it uses the shared helper`, /DashUI\.liveness\(\{\s*staleAfterMs:\s*15000\s*\}\)/.test(code));
    check(`${page}: marked only where a good poll is recorded`,
          /function markRefreshed\(\) \{[^}]*_liveness\.mark\(\)/.test(code)
          && code.split("_liveness.mark()").length - 1 === 1);
}
for (const [page, open, first] of [["ecowitt.html", () => openWeather(), p => p.show(station())], ["levoit.html", () => openAir(), p => p.beat()]]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8"), p = await open();
    check(`${page}: it uses the shared helper, marked only where a good poll is recorded`,
          /DashUI\.liveness\(\{\s*staleAfterMs:\s*OLD_MS\s*\}\)/.test(src) && /OLD_MS = 15000/.test(src) && src.split("_liveness.mark()").length - 1 === 1 && /_goodAt = Date\.now\(\); _liveness\.mark\(\);/.test(src));
    await first(p);
    const good = p.says();
    await p.noAnswer(); await p.pass(1000);
    check(`${page}: a failed poll leaves readings already shown on screen`, good[0] && p.says().join() === good.join(), p.says().join(" "));
    await p.pass(60000);
    check(`${page}: and an outage is told in the past`, /^The house last answered at/.test(p.says()[0]), p.says().join(" "));
    check(`${page}: no bare "Connection error" banner`, !/Connection error/.test(src));
}
// review 16-12-2026 (61) held the bottom line to the top one; 3.109.0 took the
// bottom line and the countdown away, so there is one wording to go stale.
for (const page of ["ecowitt.html", "levoit.html", "wifi.html", "wifi-ap.html", "heating.html", "room.html", "active.html"]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    check(`${page}: no fixed bottom line`, !/class="bottombar/.test(src) && !/id="ts-bot"/.test(src));
    check(`${page}: no countdown`, !/id="cdwn|setInterval\(tickRefreshStatus/.test(src));
}
for (const page of ["energy.html", "money.html", "bill.html"]) {
    const src = fs.readFileSync(path.join(PAGES, page), "utf8");
    check(`${page}: a failed poll no longer replaces the time with "Fetch error"`, !/'Fetch error: '/.test(src));
}

done();
