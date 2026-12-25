// Filename:    test_plan_view.mjs
// Description: Node contract test for PlanView (plan-view.js), the Battery plan
//              page (3.80.0). The main fixture, tests/fixtures/forward_plan_live.json,
//              is SigenEnergyManager 5.152.2's own forward_plan.json as this
//              house's server wrote it at 07:57 GMT on 14-12-2026 (a winter day:
//              run the house, sell 4pm to 6:30pm, no charge before 2am). The
//              charge and hold runs below are added by hand in the same shape,
//              with the words forward_plan.ACTION_WORDS gives those actions; no
//              live plan of that kind was to hand.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.2 (24-12-2026: a half goes up as on Home, where it went to the even number
//              as in the manager's own sentence; tonight's charge as a sum; a reason that
//              starts with its step's own figure)
//              1.1 (14-12-2026, after review: to_dict fixtures, low point, held plan, edges)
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

// F-054: "now" was still said six hours on.
{
    const HOUR = 3600e3;
    const said = svg => [/aria-label="([^"]*)"/.exec(svg)[1].split(",")[0], /class="nowlab"[^>]*>([^<]*)</.exec(svg)[1]].join(" / ");
    check(said(P.chart(LIVE, NOW)) === "The battery level through the plan: 91% now / Now", "the picture says now while it is: " + said(P.chart(LIVE, NOW)));
    check(said(P.chart(LIVE, MADE + 6 * HOUR)) === "The battery level through the plan: 91% at 7:57am / 7:57am", "and the time when it is not: " + said(P.chart(LIVE, MADE + 6 * HOUR)));
    check(said(P.chart(LIVE, MADE + 17 * HOUR)).endsWith(": 91% at 7:57am yesterday / 7:57am"), "the corner has the clock alone, whatever the day: " + said(P.chart(LIVE, MADE + 17 * HOUR)));
    check(said(P.chart(LIVE, MADE + 15 * 60000)).endsWith("now / Now") && !said(P.chart(LIVE, MADE + 16 * 60000)).endsWith("Now"), "after a quarter of an hour");
    const { madeAt, ...undated } = LIVE;
    check(said(P.chart(undated, NOW)).endsWith(": 91% now / Now"), "a plan with no time of its own is taken as it comes");
}
const notes = P.smallPrint(LIVE, NOW);
check(notes[0] === "It stops at 2am tomorrow because the published Flux rates do not reach that time.",
      "why it stops: " + notes[0]);
check(/^It leaves out the daytime manager's .+, grid events .+ and tomorrow's prices where they differ from today's\.$/.test(notes[1]),
      "what it leaves out, joined with 'and'");

// ── today's prices until tomorrow's arrive (SigenEnergyManager 5.154.2) ─────
const onToday = P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: LIVE.summary.to }, NOW);
check(onToday.length === 2 && onToday[0] === "No prices have come from Octopus beyond 2am tomorrow yet, so from then on it uses today\u2019s.",
      "a plan on today's prices says so, and from when: " + onToday[0]);
check(P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: null }, NOW).length === 1,
      "with tomorrow's prices out there is nothing to say about them");
check(P.smallPrint({ ...LIVE, stopped: "", pricesAssumedFrom: "<b>soon</b>" }, NOW).length === 1,
      "a time that cannot be read is left out, not shown");

// ── the plain-English rules, over everything the page says ────────────────
const words = rows.flatMap(r => [r.range, r.what, r.figure, r.soc, r.why]).concat(notes, strip(P.legend(LIVE)), strip(P.chart(LIVE, NOW))).join(" ");
check(!/\|/.test(words) && !/\w=\w/.test(words), "no pipes or key=value in the page's words");
check(!/\b\d{2}:\d{2}\b/.test(words), "no 24-hour clock times");
check(!/\d+\.0 kWh/.test(words), "no 6.0 kWh");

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
    // With larger letters the room for words grows with them (3.115.0).
    const big = (s, cls, em) => { const b = text(s, cls), m = new RegExp(`<text class="${cls}" x="([^"]+)" y="([^"]+)"(?: text-anchor="([^"]+)")?>`).exec(s), w = b.words.length * 6.4 * em, x = Number(m[1]);
        const x0 = m[3] === "end" ? x - w : m[3] === "middle" ? x - w / 2 : x; return { ...b, x0, x1: x0 + w, y0: Number(m[2]) - 9 * em, y1: Number(m[2]) + 2 * em }; };
    const apart = (a, b) => a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1;
    const bad = [];
    for (const em of [1, 1.15, 1.3, 1.5]) for (const width of [480, 560, 754, 890]) {
        const s = P.chart(v, NOW, { width, em }), [low, res, now] = ["lolab", "rlab", "nowlab"].map(c => big(s, c, em));
        if (!apart(low, res) || !apart(low, now) || !apart(res, now) || [low, res].some(b => b.x0 < 0 || b.x1 > width)) bad.push(`${width} at ${em}`);
        const along = [...s.matchAll(/class="xlab" x="([^"]+)"[^>]*text-anchor="([^"]+)">([^<]+)</g)].map(m => { const w = m[3].length * 6.4 * em, x = Number(m[1]); return m[2] === "end" ? [x - w, x] : m[2] === "middle" ? [x - w / 2, x + w / 2] : [x, x + w]; });
        if (along.some((a, i) => i && a[0] < along[i - 1][1])) bad.push(`hours, ${width} at ${em}`);
        if (Number([...s.matchAll(/class="ylab" x="([^"]+)"[^>]*>100%</g)][0][1]) < 4 * 6.4 * em) bad.push(`scale, ${width} at ${em}`);
    }
    check("at every size of text no word of it crosses another or an edge", bad.length === 0, bad.join("; "));
    check("and at the usual size nothing moved", P.chart(v, NOW, { width: 754, em: 1 }) === P.chart(v, NOW, { width: 754 }));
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
}
{
    const none = { version: 1, available: false, slots: [], runs: [], summary: null,
                   stopped: "the Flux strategy is switched off", headline: "No plan: the Flux strategy is switched off." };
    const v = P.verdict(none, NOW);
    check(v.state === "none" && v.text === "There is no plan at the moment: the Flux strategy is switched off.",
          "no plan says the manager's reason: " + v.text);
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
check(/5\.152\.0 or later/.test(P.failure({ status: 503, body: { reason: "sem_older" } })), "an older manager, as the plugin names it from 3.112.0");
check(/^Still asking/.test(P.failure({ status: 503, body: { reason: "sigen_pending", pending: true } })), "a slow manager is still being asked");
{
    // whether waiting can help: a page goes on asking only while it can
    const cases = [[{ status: 503, body: { reason: "sem_absent" } }, true], [{ status: 503, body: { reason: "sem_older" } }, true], [{ status: 404 }, true], [{ status: 400 }, true],
                   [{ status: 502, body: { detail: "HTTP Error 404: Not Found" } }, true], [{ status: 502, body: {} }, false], [{ status: 503, body: { reason: "sigen_pending", pending: true } }, false],
                   [{ status: 500 }, false], [new Error("Failed to fetch"), false], [null, false]];
    for (const [e, want] of cases) check(P.never(e) === want, `${want ? "no plan will ever come" : "a plan may still come"} after ${JSON.stringify(e && (e.status ? e : e.message))}`);
}
for (const e of [Object.assign(new Error("HTTP 500"), { status: 500 }), new Error("Failed to fetch"), null]) {
    check(P.failure(e) === "The house is not answering. Trying again shortly.", "no web server's words: " + P.failure(e));
}

// ── the page and the server agree on the path ─────────────────────────────
{
    const html = fs.readFileSync(path.join(PAGES, "plan.html"), "utf8");
    const py = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin", "plugin.py"), "utf8");
    const asker = fs.readFileSync(path.join(PAGES, "battery-page.js"), "utf8");
    check(/src="battery-page\.js"/.test(html) && /feed\.get\('plan'/.test(asker) && /_SIGEN_ALLOWED_PATHS = frozenset\(\{[\s\S]*?"plan",[\s\S]*?\}\)/.test(py),
          "plan.html asks for path plan, and the proxy allows it");
    check(/src="plan-view\.js"/.test(html) && /src="dashboards-gate\.js"/.test(html), "the page loads its view and the gate");
    check(/more\("plan\.html"/.test(fs.readFileSync(path.join(PAGES, "energy.html"), "utf8")), "Energy links to it");
}

// ── plans built by SigenEnergyManager's own to_dict (tools/make_plan_fixtures.py) ──
const MADE_PLANS = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "forward_plan_made.json"), "utf8"));
{
    const p = MADE_PLANS.summer, now = Date.parse(p.madeAt) + 60000;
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
}
{
    const p = MADE_PLANS.full, now = Date.parse(p.madeAt) + 60000;
    const svg = P.chart(p, now), cy = Number(svg.match(/<circle class="lowest" cx="[^"]+" cy="([^"]+)"/)[1]);
    const ly = Number(svg.match(/<text class="lolab" x="[^"]+" y="([^"]+)"/)[1]);
    check(ly > cy, "a lowest point at the very top is labelled below it, inside the picture");
    check(ly >= 12 + 12 + 20, "and at least 20px under the 'now' label: " + ly);
    check(/lowest 100% now/.test(svg), "the picture's description says 'now' for a lowest point at the start");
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

// ── a reason with its step's own figure (F-052) ───────────────────────────
// The manager's exact words (flux_strategy.py), with round figures of our own.
const W = (() => {
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London" }, console };
    ctx.window = ctx;
    vm.createContext(ctx);
    for (const f of ["dashboards-ui.js", "energy-words.js", "plan-view.js"]) vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
    return ctx.PlanView;
})();
const T = "2026-12-14T";
const step = (action, reason, o) => Object.assign({ action, reason, start: T + "02:00:00Z", end: T + "05:00:00Z", socStartPct: 20, socEndPct: 60,
    pvKwh: 0, houseKwh: 3, importKwh: 0, exportKwh: 0, eventExportKwh: 0 }, o);
const BUY = "cheap window - buying about 14.0 kWh at 15.5p to 60%, of which 2.0 kWh is what the house and its commitments need, and 8.0 kWh is for the peak window at a 10.6p margin, and 4.0 kWh is kept back as a margin";
const same = (got, want, what) => check(got === want, what + (got === want ? "" : "\n       got  " + got + "\n       want " + want));
{
    const buy = step("charge", BUY, { importKwh: 17.02 });
    same(W.why(buy), "Buys about 17 kWh: 14.0 goes into the battery and 3.0 runs the house meanwhile. Of the 14.0, 2.0 is for the house and what is promised, 8.0 is to sell at the peak and 4.0 is kept back in case more is used. What is sold gains 10.6p a kWh after losses and wear.",
         "a charge says the meter's figure and the battery's, and how one makes the other");
    const row = W.runRows({ runs: [buy] }, Date.parse(T + "01:00:00Z"))[0];
    const level = (a, b) => W.runRows({ runs: [step("self", "", { socStartPct: a, socEndPct: b })] }, Date.parse(T + "01:00:00Z"))[0].soc;
    same(level(77.6, 78.4), "stays at about 78%", "a step that ends where it began says so once");
    same(level(77.4, 78.6), "77% to 79%", "and one that moves says both");
    check(row.figure === "buying about 17 kWh" && row.why.startsWith("Buys about 17 kWh") && row.reason === BUY, "the step and its reason give one figure, and the manager's own words are kept: " + row.figure);
    same(W.why(step("charge", BUY + ", and 3.0 kWh fills the battery because only about 2 kWh of sun is forecast for the day, leaving room for up to 9 kWh of free Happy Hour electricity later in the day. About 1.5 kWh of what is needed will not fit in the battery, so the house will import some of it at the day rate. About 2.0 kWh of it cannot be bought in the time left before 05:00", { importKwh: 17 })).split(". ").slice(-3).join(". "),
         "It leaves room for up to 9 kWh of free electricity later in the day. About 1.5 kWh of what is needed will not fit in the battery, so the house will buy some at the day rate. About 2 kWh of it cannot be bought in the time that is left.",
         "a free hour, what will not fit and what there is no time for are all told");
    const dull = "cheap window - buying about 12.0 kWh at 15.5p to 95%, of which 2.0 kWh is what the house and its commitments need, and 10.0 kWh fills the battery because only about 2 kWh of sun is forecast for the day";
    same(W.why(step("charge", dull, { importKwh: 15 })), "Buys about 15 kWh: 12.0 goes into the battery and 3.0 runs the house meanwhile. Of the 12.0, 2.0 is for the house and what is promised and 10.0 fills the battery, as only about 2 kWh of sun is forecast.",
         "a dull day fills the battery, and it says so");
    const least = "cheap window - buying about 9.0 kWh at 15.5p to 50%, of which 2.0 kWh is what the house and its commitments need, and 5.0 kWh of that is to bring the battery up to the 50% minimum. The time left and the charge rate fall about 2.5 kWh short of the 50% minimum by 05:00";
    same(W.why(step("charge", least, { importKwh: 12 })), "Buys about 12 kWh: 9.0 goes into the battery and 3.0 runs the house meanwhile. Of the 9.0, 2.0 is for the house and what is promised, 5.0 brings the battery up to its 50% minimum and 2.0 is the rest. There is not time for all of it: the battery will be about 3 kWh short of its 50% minimum.",
         "a part the manager leaves out has a line of its own, so the parts still make the whole");
    same(W.why(step("charge", BUY, { importKwh: 25 })), "Buys about 25 kWh: 22.0 goes into the battery and 3.0 runs the house meanwhile. SigenEnergyManager\u2019s own sum: Cheap window: buying about 14.0 kWh at 15.5p to 60%, of which 2.0 kWh is what the house and its commitments need, and 8.0 kWh is for the peak window at a 10.6p margin, and 4.0 kWh is kept back as a margin.",
         "a sum that is not this step's is shown as the manager's and not passed off as this one's");
    same(W.why(step("charge", BUY, { importKwh: 13.7, houseKwh: 0.5, pvKwh: 0.8 })), "Buys about 14 kWh, and the sun adds 0.3: 14.0 goes into the battery. Of the 14.0, 2.0 is for the house and what is promised, 8.0 is to sell at the peak and 4.0 is kept back in case more is used. What is sold gains 10.6p a kWh after losses and wear.",
         "a charge in the light, where the sun covers the house");
    same(W.why(step("charge", "the winds are fair at 18:30", { importKwh: 9 })), "Buys about 9 kWh: 6.0 goes into the battery and 3.0 runs the house meanwhile. The winds are fair at 6:30pm.",
         "words it has never met follow the step's figure and are not lost");
    same(W.why(step("charge", "", { importKwh: 9 })), "", "a step without a reason has none made up for it");
    check(W.why(step("charge", BUY, { importKwh: null })).startsWith("Cheap window: buying about 14.0 kWh"), "no figure for the step: the manager's words, and no 0 kWh");
}
{
    const SELL = "peak window - about 9.4 kWh is spare above what the house needs before 2am, selling at 29.0p for a 10.6p margin after losses and wear, holding 51% back";
    same(W.why(step("sell", SELL, { exportKwh: 8.0, socEndPct: 43 })), "Sells about 8.0 of the 9.4 kWh that is spare above what the house needs before 2am. At 29p that gains 10.6p a kWh after losses and wear. It leaves about 43% in the battery.",
         "a sale says how much of what is spare it sells, and the level the step ends at");
    same(W.why(step("sell", SELL, { exportKwh: 9.3, socEndPct: null })), "Sells about 9 kWh, all that is spare above what the house needs before 2am. At 29p that gains 10.6p a kWh after losses and wear. It begins by keeping 51% in the battery, and less as the evening goes on.",
         "all of it, and no level where the plan gives none");
    same(W.why(step("sell", SELL + ", and 2.0 kWh more for the Saving Session at 17:00 (including 1.5 kWh already promised to a grid event, which is paid separately and is not part of this sale)", { exportKwh: 9.5, eventExportKwh: 1.5, socEndPct: 43 })),
         "Sells about 8.0 of the 9.4 kWh that is spare above what the house needs before 2am. At 29p that gains 10.6p a kWh after losses and wear. It leaves about 43% in the battery. Another 2 kWh waits for the Saving Session at 5pm. 1.5 kWh of what it holds is promised to a grid event, which is paid for apart.",
         "what waits for a Saving Session, and what is promised to a grid event");
}
{
    const no = w => W.why(step("house", "peak window, but " + w + ", so the battery runs the house", { houseKwh: 0.55 }));
    same(no("the 0.3 kWh still spare is too little to be worth selling"), "The house uses about 0.6 kWh here. Nothing is sold, as the 0.3 kWh still spare is too little to be worth selling.", "a peak with nothing sold says why");
    same(no("there is nothing spare above what the house and its commitments need before the cheap rate comes back"), "The house uses about 0.6 kWh here. Nothing is sold, as nothing is spare above what the house needs before the cheap rate comes back.", "nothing spare");
    same(no("the 2.0 kWh spare is kept for the Saving Session at 17:30, so it sells then"), "The house uses about 0.6 kWh here. Nothing is sold, as the 2.0 kWh spare is kept for the Saving Session at 5:30pm, so it sells then.", "kept for a session, with the time as people say it");
    same(W.why(step("house", "peak window, but selling does not cover what it cost to store, after losses and wear, and the roof is still generating, so the existing manager keeps the inverter and banks the solar", {})),
         "The house uses about 3 kWh here. Nothing is sold, as selling does not cover what it cost to store, after losses and wear. The sun goes into the battery.", "the sun still shining at the peak");
    same(W.why(step("hold", "the cheap window is open and the battery already holds everything the day ahead is forecast to need, leaving room for up to 6 kWh of free Happy Hour electricity later in the day", { importKwh: 3 })),
         "The battery already holds all that the day ahead should need, so the grid runs the house, about 3 kWh. It leaves room for up to 6 kWh of free electricity later in the day.", "a hold says what the grid gives the house");
    const out = "outside the Flux windows - the battery runs the house, and self consumption and solar overflow are the existing manager's job, so Flux is not holding the inverter";
    const day = step("self", out, { start: T + "05:00:00Z", end: T + "16:00:00Z", houseKwh: 5, importKwh: 10 });
    const plan = { runs: [day], slots: [["08:00", "08:30", 5], ["08:30", "09:00", 4.8], ["09:00", "09:30", 0.2]].map(([a, b, k]) => ({ start: T + a + ":00Z", end: T + b + ":00Z", importKwh: k })) };
    const free = [{ startMs: Date.parse(T + "08:00:00Z"), endMs: Date.parse(T + "09:00:00Z") }];
    same(W.runRows(plan, Date.parse(T + "05:00:00Z"), { free })[0].why, "The house uses about 5 kWh here. All of the 10 kWh from the grid comes in the free hours that are booked.",
         "grid power in a booked free hour says that is what it is");
    plan.slots[1].importKwh = 1; plan.slots[2].importKwh = 4;
    check(/About 6 of the 10 kWh from the grid comes in the free hours/.test(W.runRows(plan, Date.parse(T + "05:00:00Z"), { free })[0].why), "and only as much of it as falls in them");
    check(!/free hours/.test(W.runRows(plan, Date.parse(T + "05:00:00Z"))[0].why), "no free hour booked, nothing said of one");
    // The ordinary step: one sentence, true of this step and not of every one.
    const self = (o, p) => W.why(step("self", out, Object.assign({ houseKwh: 8 }, o)), p);
    same(self({}), "The house uses about 8 kWh here, and the battery covers it.", "a night on the battery says no word of sun");
    same(self({ pvKwh: 1.8 }), "The house uses about 8 kWh here, and the battery and the sun cover it.", "a day with sun");
    same(self({ pvKwh: 1.8, houseKwh: null }), "The battery and the sun run the house.", "a step without the house's own figure");
    same(self({ importKwh: 5, socEndPct: 15.4 }, { ownReservePct: 15, reservePct: 50 }), "The house uses about 8 kWh here. Once the battery is down to its 15%, the grid runs the house.",
         "an empty battery: from there on the grid runs it, and it goes by the battery's own reserve");
    same(self({ importKwh: 3, socEndPct: 40 }, { ownReservePct: 15 }), "The house uses about 8 kWh here, and about 3 kWh of it comes from the grid.", "some of it bought with the battery above its reserve");
    same(self({ importKwh: 12, socEndPct: 80 }, { ownReservePct: 15 }), "The house uses about 8 kWh here. About 12 kWh comes from the grid.", "more bought than the house uses, and no free hour booked");
}

// ── tonight's charge: one figure, and a sum that adds up (F-032) ──────────
{
    const at = s => Date.parse(T + s + ":00Z"), HOUR = 3600e3;
    const mk = (runs, o) => Object.assign({ available: true, madeAt: T + "01:00:00Z", slots: [{ start: T + "01:00:00Z", end: T + "05:00:00Z" }],
        summary: { to: "2026-12-15T01:00:00Z" }, runs }, o);
    const adds = c => {
        const v = Object.fromEntries(c.rows.map(r => [r.key, r.kwh])), t = r => Math.round(r * 10);
        const parts = c.rows.filter(r => !r.total && r.key !== "meanwhile").reduce((a, r) => a + t(r.kwh), 0);
        return (!parts || parts === t(v.into)) && t(v.into) + t(v.meanwhile || 0) === t(v.bought == null ? v.into : v.bought);
    };
    let c = W.charge(mk([step("self", "", { start: T + "01:00:00Z", end: T + "02:00:00Z" }), step("charge", BUY, { importKwh: 17.02 })]), at("01:00"));
    check(c.state === "ahead" && c.short === "Buys about 17 kWh from 2am" && c.say === "Buys about 17 kWh from 2am to 5am, for the house and a sale of about 8 kWh at the peak.", "tonight's charge, in short and in a sentence: " + c.say);
    check(c.rows.map(r => r.key + " " + r.text).join(", ") === "house 2.0 kWh, sell 8.0 kWh, kept 4.0 kWh, into 14.0 kWh, meanwhile 3.0 kWh, bought 17.0 kWh" && adds(c), "its sum adds up as shown: " + c.rows.map(r => r.key + " " + r.text).join(", "));
    check(W.runRows(mk([step("charge", BUY, { importKwh: 17.02 })]), at("01:00"))[0].figure.replace("buying ", "") === c.short.replace(/^Buys | from.*$/g, ""), "the same figure as the step's");
    // Every split of a tenth: what is shown always adds up.
    let bad = 0;
    for (let i = 0; i < 400; i++) {
        const h = (i % 37) / 10, a = (i % 53) / 10, k = (i % 41) / 10 + 0.3, sum = h + a + k + (i % 3 - 1) / 10;
        const r = `cheap window - buying about ${sum.toFixed(1)} kWh at 15.5p to 60%, of which ${h.toFixed(1)} kWh is what the house and its commitments need` +
            (a >= 0.5 ? `, and ${a.toFixed(1)} kWh is for the peak window at a 10.6p margin` : "") + `, and ${k.toFixed(1)} kWh is kept back as a margin`;
        const x = W.charge(mk([step("charge", r, { importKwh: sum + 3 + (i % 7) / 100, houseKwh: 3 })]), at("01:00"));
        if (!adds(x)) bad++;
    }
    check(bad === 0, "400 made-up charges, each a sum that adds up: " + bad + " do not");
    c = W.charge(mk([step("charge", BUY.replace("14.0", "5.0").replace("8.0", "3.0").replace("4.0 kWh is kept", "0.0 kWh is kept"), { importKwh: 6.5, houseKwh: 1.5, start: T + "03:30:00Z" })], { madeAt: T + "03:30:00Z" }), at("03:32"));
    check(c.state === "now" && c.short === "Buying about 7 more kWh by 5am" && adds(c), "while it charges, what is still to come: " + c.short);
    c = W.charge(mk([step("self", "", { start: T + "01:00:00Z", end: "2026-12-15T01:00:00Z" })]), at("01:00"));
    check(c.state === "none" && c.say === "No charge from the grid is planned." && !c.rows.length, "a plan with no charge says so");
    c = W.charge(mk([step("hold", "x", {})]), at("01:00"));
    check(c.say === "No charge is planned: the battery already holds what the day ahead should need.", "a hold says why there is none");
    c = W.charge(mk([step("self", "", { end: T + "20:00:00Z" })], { stopped: "no prices beyond", summary: { to: T + "20:00:00Z" } }), at("01:00"));
    check(c.say === "No charge is planned before 8pm, where the plan stops.", "a plan that stops short does not say there is none tonight: " + c.say);
    for (const [p, what] of [[null, "no plan"], [mk([], { available: false }), "a plan that could not be made"], [mk([step("charge", BUY, { importKwh: 17 })], { madeAt: "2026-12-13T23:00:00Z" }), "a plan two hours old"]])
        check(W.charge(p, at("01:00")).state === "unknown" && W.charge(p, at("01:00")).say === "", what + ": nothing is said, and nothing made up");
    c = W.charge(mk([step("charge", BUY, { importKwh: 17, start: T + "02:00:00Z" })], { madeAt: T + "04:59:00Z" }), at("05:00"));
    check(c.state === "none", "a charge that is over is not tonight's");
    c = W.charge(mk([step("charge", BUY, { importKwh: 13.7, houseKwh: 0.3, pvKwh: 0.6 })]), at("01:00"));
    check(c.rows.some(r => r.label === "Less what the sun gives meanwhile" && r.text === "\u22120.3 kWh") && adds(c), "a charge in the light: what the sun gives is taken off, and it still adds up: " + c.rows.map(r => r.key + " " + r.text).join(", "));
}
{
    const near = (v, t, d) => W.addUp(v, t, d).reduce((a, b) => a + b, 0), r = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
    check(JSON.stringify(W.addUp([8.4, 3.4, 1.4], 13.2, 0)) === "[9,3,1]" && near([0.05, 0.05, 0.05], 0.15, 1).toFixed(1) === "0.2", "figures rounded so that they add up as shown");
    let off = 0;
    for (let i = 1; i < 500; i++) { const v = [i * 0.37 % 9, i * 0.71 % 7, i * 0.13 % 3], t = v[0] + v[1] + v[2]; for (const d of [0, 1]) if (r(near(v, t, d), d) !== r(t, d) || W.addUp(v, t, d).some((x, k) => Math.abs(x - v[k]) > 1 / 10 ** d + 1e-9)) off++; }
    check(off === 0, "and none is moved by more than its last figure: " + off);
    check(JSON.stringify(W.addUp([0, 2.96, 0], 3, 1)) === "[0,3,0]" && JSON.stringify(W.addUp([], 3, 1)) === "[]", "a part that is nothing stays nothing");
}

done();
