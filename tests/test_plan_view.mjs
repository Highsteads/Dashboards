// Filename:    test_plan_view.mjs
// Description: Node contract test for PlanView (plan-view.js), the Battery plan
//              page (3.80.0). The main fixture, tests/fixtures/forward_plan_live.json,
//              is SigenEnergyManager 5.152.2's own forward_plan.json as this
//              house's server wrote it at 07:57 GMT on 14-12-2026 (a winter day:
//              run the house, sell 4pm to 6:30pm, no charge before 2am). The
//              charge and hold runs below are added by hand in the same shape,
//              with the words forward_plan.ACTION_WORDS gives those actions; no
//              live plan of that kind was to hand.
// Author:      CliveS & Claude Opus 5.5
// Date:        14-12-2026
// Version:     1.1 (14-12-2026, after review: to_dict fixtures, low point, held plan, edges)
//
// Run: node tests/test_plan_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const LIVE = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "forward_plan_live.json"), "utf8"));

function load(serverTz) {
    const ctx = { window: { INDIGO_CONFIG: serverTz ? { serverTz } : {} }, console, Date, Math, JSON, Intl };
    vm.createContext(ctx);
    if (serverTz) vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8"), ctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "plan-view.js"), "utf8"), ctx);
    return ctx.window.PlanView;
}
const P = load("Europe/London");
const MADE = Date.parse(LIVE.madeAt);
const NOW = MADE + 60000;
const clone = o => JSON.parse(JSON.stringify(o));
const strip = html => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

// ── the live plan, in words ───────────────────────────────────────────────
const rows = P.runRows(LIVE, NOW);
check(rows.length === 4, "four steps, as the plan has four runs");
check(rows[0].range === "7:57am to 4pm", "the first step runs from 7:57am to 4pm: " + rows[0].range);
check(rows[1].range === "4pm to 6:30pm" && /^Selling to the grid at the peak price$/.test(rows[1].what),
      "the sale is 4pm to 6:30pm and named in words");
check(rows[1].figure === "selling about 7 kWh", "the sale's amount as the manager says it: " + rows[1].figure);
check(rows[1].soc === "73% to 43%", "the battery goes from 73% to 43%");
check(rows[3].range === "7pm to 2am tomorrow", "the night run ends at 2am tomorrow: " + rows[3].range);
check(rows[0].figure === "about 1.8 kWh of sun", "the day run carries its sun: " + rows[0].figure);
check(rows.every(r => r.reason.length > 0), "every step keeps its reason");

const chips = P.chips(LIVE, NOW).map(c => c.text);
check(chips[0] === "Battery 90% now", "90.5% reads 90%, halves to even as the manager says it: " + chips[0]);
check(chips.includes("Does not fill"), "a plan that never fills says so");
check(chips.includes("Falls to 20% by the end"), "falling all the way: no low point, the end instead: " + chips.join(" | "));
check(chips.includes("Sells about 7 kWh") && !chips.some(c => /^Buys/.test(c)),
      "sells, and buys nothing so no buy chip");

// F-054: "now" was still said six hours on, beside "Full by 5am".
{
    const HOUR = 3600e3, old = P.chips(LIVE, MADE + 6 * HOUR).map(c => c.text);
    check(old[0] === "Battery 90% at 7:57am", "a plan left on screen says when that was: " + old[0]);
    check(P.chips(LIVE, MADE + 15 * 60000)[0].text === "Battery 90% now" && P.chips(LIVE, MADE + 16 * 60000)[0].text !== "Battery 90% now", "after a quarter of an hour");
    const full = P.chips({ ...LIVE, summary: { ...LIVE.summary, fullNow: true } }, MADE + 6 * HOUR).map(c => c.text);
    check(full.includes("Full at 7:57am"), "so does a full battery: " + full.join(" | "));
    const said = svg => [/aria-label="([^"]*)"/.exec(svg)[1].split(",")[0], /class="nowlab"[^>]*>([^<]*)</.exec(svg)[1]].join(" / ");
    check(said(P.chart(LIVE, NOW)) === "The battery level through the plan: 90% now / Now", "the picture says now while it is: " + said(P.chart(LIVE, NOW)));
    check(said(P.chart(LIVE, MADE + 6 * HOUR)) === "The battery level through the plan: 90% at 7:57am / 7:57am", "and the time when it is not: " + said(P.chart(LIVE, MADE + 6 * HOUR)));
    const top = at => /class="hero-verdict">(.*?)<\/div>/.exec(P.render(LIVE, at))[1];
    check(top(NOW) === LIVE.headline, "the manager's sentence stands as it came: " + top(NOW));
    check(top(MADE + 17 * HOUR).startsWith("At 7:57am yesterday: " + LIVE.headline[0].toLowerCase() + LIVE.headline.slice(1, 20)),
          "read the next day, its 'tomorrow' is said to be yesterday's: " + top(MADE + 17 * HOUR));
    check(said(P.chart(LIVE, MADE + 17 * HOUR)).endsWith(": 90% at 7:57am yesterday / 7:57am"), "the corner has the clock alone, whatever the day: " + said(P.chart(LIVE, MADE + 17 * HOUR)));
    const { madeAt, ...undated } = LIVE;
    check(P.chips(undated, NOW)[0].text === "Battery 90% now", "a plan with no time of its own is taken as it comes");
}
// F-055: a total that did not come was "nothing", the same as a true nought.
{
    const s = P.totals({ summary: { houseKwh: null, pvKwh: "", importKwh: 0 } }).map(kv => kv[1]);
    check(s.join(" | ") === "\u2014 | \u2014 | nothing | \u2014", "a missing total is a dash, and nought is still nothing: " + s.join(" | "));
}

const tot = P.totals(LIVE);
check(tot[0][1] === "about 19 kWh" && tot[2][1] === "nothing" && tot[3][1] === "about 7 kWh",
      "totals in words: " + JSON.stringify(tot));
const notes = P.smallPrint(LIVE, NOW);
check(notes[0] === "It stops at 2am tomorrow because the published Flux rates do not reach that time.",
      "why it stops: " + notes[0]);
check(/^It leaves out the daytime manager's .+, grid events .+ and tomorrow's prices where they differ from today's\.$/.test(notes[1]),
      "what it leaves out, joined with 'and'");

// ── today's prices until tomorrow's arrive (SigenEnergyManager 5.154.2) ─────
const onToday = P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: LIVE.summary.to }, NOW);
check(onToday.length === 2 && onToday[0] === "No prices have come from Octopus beyond 2am tomorrow yet, so from then on it uses today's.",
      "a plan on today's prices says so, and from when: " + onToday[0]);
check(P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: null }, NOW).length === 1,
      "with tomorrow's prices out there is nothing to say about them");
check(P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: "<b>soon</b>" }, NOW).length === 1,
      "a time that cannot be read is left out, not shown");

// ── the plain-English rules, over everything the page says ────────────────
const page = P.render(LIVE, NOW);
const words = strip(page);
check(!/\|/.test(words) && !/\w=\w/.test(words), "no pipes or key=value in the page's words");
check(!/\b\d{2}:\d{2}\b/.test(words.replace(/made [^ ]+/, "")), "no 24-hour clock times");
check(!/\d+\.0 kWh/.test(words), "no 6.0 kWh");
check(words.includes(LIVE.headline.slice(0, 40)), "the manager's own headline leads");

// ── house time, not the phone's ───────────────────────────────────────────
{
    const T = load("Asia/Tokyo");
    const r = T.runRows(LIVE, NOW);
    check(r[1].range === "1am to 3:30am tomorrow",
          "a Tokyo house reads the 16:00 UTC sale as 1am to 3:30am tomorrow: " + r[1].range);
}
check(P.when(Date.UTC(2026, 6, 1, 15, 0), Date.UTC(2026, 6, 1, 9, 0)) === "4pm", "summer time: 15:00 UTC is 4pm");
check(P.clock(0) === "midnight" && P.clock(720) === "noon" && P.clock(18 * 60 + 30) === "6:30pm", "clock words");
check(P.kwh(6.0) === "6 kWh" && P.kwh(0.44) === "0.4 kWh" && P.about(0.01) === "nothing", "kWh as the manager says it");

// ── the picture ───────────────────────────────────────────────────────────
const svg = P.chart(LIVE, NOW);
check(/<svg class="plan-chart"/.test(svg) && (svg.match(/<rect class="band/g) || []).length === 4,
      "one band per run");
check(/>Reserve 15%</.test(svg), "the reserve is drawn and labelled");
check(/>Lowest 20%</.test(svg), "the lowest point is marked");
check(/>9am</.test(svg) && />noon</.test(svg) && />6pm</.test(svg) && />midnight</.test(svg) && !/>4pm</.test(svg), "hour labels every three hours, in house time");
check(!/NaN/.test(svg), "no NaN anywhere in the picture");
const pts = svg.match(/points="([^"]+)"/)[1].split(" ");
check(pts.length === LIVE.slots.length + 1, "a point at the start and the end of every slot");
{
    const n = P.chart(LIVE, NOW, { narrow: true });
    check(/viewBox="0 0 360 200"/.test(n), "a narrow screen gets a narrow picture");
    check(/>noon</.test(n) && /><?6pm</.test(n) && !/>9am</.test(n) && !/>3pm</.test(n), "and a label every six hours");
    check(/viewBox="0 0 640 220"/.test(P.chart(LIVE, NOW)), "and a wide one goes back to wide");
}
/* Round two of the new look: drawn at the width it is shown at, so a word in
   it is the theme's 12 px on a phone and on a Mac; the scale fits "100%"; and
   neither the line nor the reserve runs through a label. */
{
    check(/viewBox="0 0 326 200"/.test(P.chart(LIVE, NOW, { width: 326.4, narrow: true })), "given its real width it is drawn that wide");
    check(/viewBox="0 0 890 240"/.test(P.chart(LIVE, NOW, { width: 890 })), "on a Mac too");
    check(!/>9am</.test(P.chart(LIVE, NOW, { width: 326 })) && />9am</.test(P.chart(LIVE, NOW, { width: 890 })), "and the hours it names go by that width");
    const text = (s, cls) => { const m = new RegExp(`<text class="${cls}" x="([^"]+)" y="([^"]+)"(?: text-anchor="([^"]+)")?>([^<]+)<`).exec(s);
        const w = m[4].length * 6.4, x = Number(m[1]), y = Number(m[2]), a = m[3] || (cls === "ylab" ? "end" : "start");
        const x0 = a === "end" ? x - w : a === "middle" ? x - w / 2 : x; return { x0, x1: x0 + w, y0: y - 9, y1: y + 2, words: m[4] }; };
    const crosses = (s, b) => { const q = s.match(/<polyline class="soc" points="([^"]+)"/)[1].split(" ").map(v => v.split(",").map(Number));
        for (let i = 1; i < q.length; i++) for (let k = 0; k <= 40; k++) { const x = q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k / 40, y = q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k / 40;
            if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true; }
        return false; };
    // A battery that runs down to 19% and is charged straight up again: the
    // words used to be written across the line.
    const v = clone(LIVE), n = v.slots.length, turn = Math.floor(n / 3);
    v.slots.forEach((s, i) => { s.socStartPct = i <= turn ? 44 - 25 * i / (turn + 1) : Math.min(100, 19 + 40 * (i - turn - 1));
                                s.socEndPct = i < turn ? 44 - 25 * (i + 1) / (turn + 1) : Math.min(100, 19 + 40 * (i - turn)); });
    for (const width of [246, 326, 376, 754, 890, 1000]) {
        const s = P.chart(v, NOW, { width }), low = text(s, "lolab"), res = text(s, "rlab");
        const ry = Number(s.match(/<line class="reserve"[^>]* y1="([^"]+)"/)[1]);
        check(low.words === "Lowest 19%" && !crosses(s, low) && !crosses(s, res), `at ${width} wide the line runs through neither label`, JSON.stringify([low, res]));
        check(!(ry > low.y0 && ry < low.y1), `nor does the reserve through the lowest`, JSON.stringify([ry, low]));
        check(low.x0 >= 0 && low.x1 <= width && (low.x1 < res.x0 || low.x0 > res.x1 || low.y1 < res.y0 || low.y0 > res.y1), "and they are inside it and apart", JSON.stringify([low, res]));
    }
    const top = [...svg.matchAll(/class="ylab" x="([^"]+)"[^>]*>100%</g)][0];
    check(Number(top[1]) >= 32, "the scale leaves room for the 1 of 100%");
}
check(P.legend(LIVE).includes("Selling") && P.legend(LIVE).includes("Running on its own"), "legend names the actions shown");

// ── a night with a charge and a hold ──────────────────────────────────────
{
    const p = clone(LIVE);
    const t = Date.parse("2026-12-15T02:00:00Z");
    const iso = ms => new Date(ms).toISOString().replace(".000Z", "Z");
    p.runs.push({ action: "charge", start: iso(t), end: iso(t + 2.5 * 3600e3), reason: "cheap window",
                  socStartPct: 20.1, socEndPct: 95, pvKwh: 0, houseKwh: 1.2, importKwh: 27.4, exportKwh: 0 });
    p.runs.push({ action: "hold", start: iso(t + 2.5 * 3600e3), end: iso(t + 3 * 3600e3), reason: "full",
                  socStartPct: 95, socEndPct: 95, pvKwh: 0, houseKwh: 0.3, importKwh: 0.3, exportKwh: 0 });
    p.summary.importKwh = 27.7;
    const r = P.runRows(p, NOW);
    check(r[4].figure === "buying about 27 kWh" || r[4].figure === "buying about 28 kWh", "a charge says what it buys: " + r[4].figure);
    check(r[4].range === "2am to 4:30am tomorrow", "the charge's times, tomorrow said once: " + r[4].range);
    check(r[5].soc === "stays at about 95%", "a hold says the level stays");
    check(P.chips(p, NOW).some(c => c.text === "Buys about 28 kWh"), "a buy chip once it buys");
    check(P.legend(p).includes("Buying cheap") && P.legend(p).includes("Holding"), "legend gains the new actions");
}

// ── an action this page does not know is quoted, not dropped ──────────────
{
    const p = clone(LIVE);
    p.runs[0].action = "vpp_event";
    const r = P.runRows(p, NOW);
    check(r[0].what === '"vpp_event"', "an unknown action is quoted: " + r[0].what);
}

// ── states ────────────────────────────────────────────────────────────────
check(P.verdict(LIVE, NOW).state === "ok" && P.verdict(LIVE, NOW).text === "", "a fresh plan: ok, nothing to say");
{
    const v = P.verdict(LIVE, MADE + 20 * 60000);
    check(v.state === "ok" && /20 minutes ago/.test(v.text), "20 minutes old: said, not alarmed: " + v.text);
    const o = P.verdict(LIVE, MADE + 2 * 3600e3);
    check(o.state === "old" && /2 hours ago/.test(o.text), "two hours old: marked old");
    check(/class="card hero old"/.test(P.render(LIVE, MADE + 2 * 3600e3)), "an old plan's top card is amber");
}
{
    const none = { version: 1, available: false, slots: [], runs: [], summary: null,
                   stopped: "the Flux strategy is switched off", headline: "No plan: the Flux strategy is switched off." };
    const v = P.verdict(none, NOW);
    check(v.state === "none" && v.text === "There is no plan at the moment: the Flux strategy is switched off.",
          "no plan says the manager's reason: " + v.text);
    check(/No plan right now/.test(P.render(none, NOW)) && !/<svg/.test(P.render(none, NOW)), "no plan, no picture");
    check(P.verdict(null, NOW).state === "none", "nothing readable is no plan");
}
{
    const held = clone(LIVE);
    held.heldBecause = "a reading was missed";
    check(/last good plan, made 1 minute ago: a new one could not be made because a reading was missed\./.test(P.verdict(held, NOW).text),
          "a held-over plan says why");
}
check(/5\.152\.0 or later/.test(P.failure({ status: 502, body: { error: "Sigenergy data API unavailable", detail: "HTTP Error 404: Not Found" } })),
      "an older manager (its 404, as the proxy passes it on) says what version is needed");
check(/not installed/.test(P.failure({ status: 503, body: { reason: "sem_absent" } })), "no manager: said plainly");
check(/not answering/.test(P.failure({ status: 502, body: {} })), "manager down: said plainly");
for (const e of [Object.assign(new Error("HTTP 500"), { status: 500 }), new Error("Failed to fetch"), null]) {
    check(P.failure(e) === "The house is not answering. Trying again shortly.", "no web server's words: " + P.failure(e));
}
check(/<details class="fold"[^>]*><summary>Why<span class="go"><\/span><\/summary>/.test(P.render(LIVE, NOW)), "Why folds as every other fold does");

// ── escaping: the manager's text can never become markup ──────────────────
{
    const p = clone(LIVE);
    p.headline = '<img src=x onerror="alert(1)">';
    p.runs[0].reason = "<script>bad()</script>";
    const h = P.render(p, NOW);
    check(!/<img src=x/.test(h) && !/<script>bad/.test(h), "headline and reasons are escaped");
}

// ── the page and the server agree on the path ─────────────────────────────
{
    const html = fs.readFileSync(path.join(PAGES, "plan.html"), "utf8");
    const py = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin", "plugin.py"), "utf8");
    check(/path: "plan"/.test(html) && /_SIGEN_ALLOWED_PATHS = frozenset\(\{[\s\S]*?"plan",[\s\S]*?\}\)/.test(py),
          "plan.html asks for path plan, and the proxy allows it");
    check(/src="plan-view\.js"/.test(html) && /src="dashboards-gate\.js"/.test(html), "the page loads its view and the gate");
    check(/href="plan\.html"/.test(fs.readFileSync(path.join(PAGES, "energy.html"), "utf8")), "Energy links to it");
}

// ── plans built by SigenEnergyManager's own to_dict (tools/make_plan_fixtures.py) ──
const MADE_PLANS = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "forward_plan_made.json"), "utf8"));
{
    const p = MADE_PLANS.summer, now = Date.parse(p.madeAt) + 60000;
    const c = P.chips(p, now).map(x => x.text + (x.cls ? "[" + x.cls + "]" : ""));
    check(c.includes("About full by 11:30am[good]"), "about full by 11:30am: " + c.join(" | "));
    check(c.includes("Lowest 81% at 8:30am") && c.includes("Then 26% and still falling at the end"),
          "the low point where it turns, then the lower end, as the manager's headline says: " + c.join(" | "));
    const tight = clone(p); tight.reservePct = 25;
    const falls = clone(LIVE); falls.reservePct = 18;
    check(P.chips(falls, NOW).some(x => x.text === "Falls to 20% by the end" && x.cls === "warn"),
          "a plan falling to within three points of the reserve is amber");
    check(P.chips(tight, now).some(x => x.text === "Then 26% and still falling at the end" && x.cls === "warn"),
          "the amber goes on the end when the end is what nears the reserve");
    check(!P.chips(tight, now).some(x => /^Lowest 81%/.test(x.text) && x.cls), "and not on a low point far above it");
    const r = P.runRows(p, now);
    check(r[0].figure === "about 24 kWh of sun and about 8 kWh of spare sun to the grid",
          "spare sun sold in a step that is not a sale is named: " + r[0].figure);
}
{
    const p = MADE_PLANS.night, now = Date.parse(p.madeAt) + 60000;
    const r = P.runRows(p, now);
    check(r[0].figure === "about 6 kWh to the grid for a grid event", "a grid event inside a step is named: " + r[0].figure);
    check(r[1].range === "10:30pm to 1:30am tomorrow" && r[2].range === "1:30am to 4:30am tomorrow",
          "times across midnight: " + r[1].range + " / " + r[2].range);
    check(r[2].figure === "buying about 39 kWh" && r[3].soc === "stays at about 89%", "charge and hold in words");
    check(r[3].figure === "about 0.8 kWh from the grid", "a hold's grid use, above the manager's 0.5 kWh bar");
    check(P.chips(p, now).some(x => x.text === "Lowest 23% at 1:30am tomorrow"), "a low point tomorrow");
}
{
    const p = MADE_PLANS.full, now = Date.parse(p.madeAt) + 60000;
    const c = P.chips(p, now).map(x => x.text);
    check(c.includes("Full now") && c.includes("Lowest 100% now"), "full all day: " + c.join(" | "));
    const svg = P.chart(p, now), cy = Number(svg.match(/<circle class="lowest" cx="[^"]+" cy="([^"]+)"/)[1]);
    const ly = Number(svg.match(/<text class="lolab" x="[^"]+" y="([^"]+)"/)[1]);
    check(ly > cy, "a lowest point at the very top is labelled below it, inside the picture");
    check(ly >= 12 + 12 + 20, "and at least 20px under the 'now' label: " + ly);
    check(/lowest 100% now/.test(svg), "the picture's description says 'now' for a lowest point at the start");
}
{
    const p = MADE_PLANS.summer, now = Date.parse(p.madeAt) + 60000;
    check(P.chips(p, now).length === 5, "summer chips: now, full, lowest, then the end, sells");
    const s2 = clone(p); s2.summary.lowestAt = s2.summary.from;
    check(P.chips(s2, now).some(x => x.text === "Ends lower, at 26% and still falling"),
          "lowest now but lower at the end says the end, as the manager does");
}

// ── words the reviewer asked to be pinned ─────────────────────────────────
{
    const day = Date.UTC(2026, 11, 14, 12, 0);
    check(P.when(Date.UTC(2026, 11, 15, 0, 0), day) === "midnight tonight", "the midnight that ends today is tonight's");
    check(P.when(Date.UTC(2026, 11, 15, 2, 0), day) === "2am tomorrow", "2am tomorrow");
    check(P.when(Date.UTC(2026, 11, 13, 21, 0), day) === "9pm yesterday", "yesterday");
    check(P.when(Date.UTC(2026, 11, 16, 9, 0), day) === "9am on Wednesday", "a later day by name");
    check(P.range(Date.UTC(2026, 11, 14, 19, 0), Date.UTC(2026, 11, 15, 0, 0), day) === "7pm to midnight tonight", "to midnight tonight");
    check(P.runRows({ runs: [{ action: "constructor", start: "2026-12-14T12:00:00Z", end: "2026-12-14T13:00:00Z" }] }, day)[0].what === '"constructor"',
          "an action named like an Object property is quoted, not lost");
}
{
    const old = P.verdict(LIVE, MADE + 20 * 60000);
    const held = clone(LIVE); held.heldBecause = "a reading was missed";
    const v = P.verdict(held, MADE + 20 * 60000);
    check(/made 20 minutes ago: a new one could not be made because a reading was missed/.test(v.text) && !/stopped planning/.test(v.text),
          "a held plan past 15 minutes keeps its reason rather than 'may have stopped': " + v.text);
    check(/stopped planning/.test(old.text), "an unexplained old plan still says it may have stopped");
}

// ── escaping everywhere the manager's text lands ──────────────────────────
{
    const p = clone(LIVE);
    p.heldBecause = "<b>held</b>"; p.stopped = "<i>stopped</i>"; p.notInPlan = ["<u>left</u>"];
    p.runs[0].action = '"><script>x()</script>';
    const h = P.render(p, NOW);
    check(!/<b>held|<i>stopped|<u>left|<script>x/.test(h), "held reason, stop reason, left-out list and action are all escaped");
}

// ── the picture's edges ───────────────────────────────────────────────────
{
    const p = clone(LIVE); p.slots[3].socEndPct = 150; p.slots[4].socEndPct = -20;
    const ys = P.chart(p, NOW).match(/points="([^"]+)"/)[1].split(" ").map(q => Number(q.split(",")[1]));
    check(Math.min(...ys) >= 12 && Math.max(...ys) <= 220 - 26, "levels outside 0 to 100 stay inside the picture");
    const z = clone(LIVE); z.slots = [Object.assign({}, z.slots[0], { end: z.slots[0].start })];
    check(P.chart(z, NOW) === "", "a plan of no length draws nothing rather than dividing by nothing");
    const one = clone(LIVE); one.slots = one.slots.slice(1, 2);
    check(/<polyline class="soc" points="[^ "]+ [^ "]+"/.test(P.chart(one, NOW)), "a one-slot plan still draws its line");
    const lab = svg => [...svg.matchAll(/class="xlab" x="([^"]+)"[^>]*>([^<]+)</g)].map(m => [Number(m[1]), m[2]]);
    const flat = (start, n) => ({ runs: [], reservePct: 15, slots: Array.from({ length: n }, (_, i) => ({
        start: new Date(start + i * 1800e3).toISOString(), end: new Date(start + (i + 1) * 1800e3).toISOString(),
        socStartPct: 50, socEndPct: 50 })) });
    for (const [name, start, want] of [["October clock change", Date.UTC(2026, 9, 24, 18, 0), ["9pm", "midnight", "3am", "6am", "9am", "noon", "3pm"]],
                                       ["March clock change", Date.UTC(2027, 2, 27, 18, 0), ["9pm", "midnight", "3am", "6am", "9am", "noon", "3pm"]]]) {
        const l = lab(P.chart(flat(start, 48), start));
        check(JSON.stringify(l.map(q => q[1]).filter(t => want.includes(t))) === JSON.stringify(want) &&
              l.every((q, i) => i === 0 || q[0] > l[i - 1][0]),
              name + ": each three-hour mark once, in order: " + l.map(q => q[1]).join(" "));
    }
    const N = load("Asia/Kathmandu");
    check(lab(N.chart(flat(Date.UTC(2026, 11, 14, 8, 0), 48), Date.UTC(2026, 11, 14, 8, 0))).length >= 7,
          "a house whose clock is at :45 past UTC still gets its hour labels");
    // A plan ending exactly on a three-hour mark puts its last label at the right edge.
    const edge = P.chart(flat(Date.UTC(2026, 11, 14, 12, 0), 24), Date.UTC(2026, 11, 14, 12, 0));
    check(/x="630" y="[^"]+" text-anchor="end">midnight</.test(edge), "a label at the right edge is anchored inside it");
    check(/text-anchor="start">3pm</.test(P.chart(flat(Date.UTC(2026, 11, 14, 15, 0), 6), Date.UTC(2026, 11, 14, 15, 0))) ,
          "a plan starting on a mark labels its first moment, anchored inside the left edge");
}

done();
