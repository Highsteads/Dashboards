// The hub's solar card takes "today" from the house's clock, never from the
// hourly payload it is judging: yesterday's payload judged by its own date
// passes, and yesterday's bars were drawn as today's.
// Run: node tests/test_hub_server_day.mjs   (exit 0 = pass)
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin",
    "Contents", "Resources", "static", "pages", "index.html"), "utf8");

/* A whole function as the page has it: from its line to the closing brace at
   the same indent. */
function fn(name) {
    const m = new RegExp(`^( *)(?:async )?function ${name}\\(`, "m").exec(HTML);
    assert.ok(m, name + " is in index.html");
    const end = HTML.indexOf(`\n${m[1]}}\n`, m.index);
    assert.ok(end > m.index, name + " closes");
    return HTML.slice(m.index, end + m[1].length + 2);
}

let passed = 0, failed = 0;
function test(name, body) {
    try { body(); passed++; }
    catch (e) { failed++; console.error(`  FAIL  ${name}\n        ${e.message}`); }
}

const deviceToday = () => {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
        + "-" + String(d.getDate()).padStart(2, "0");
};

function clock(serverNow, payload, sigen) {
    const DashUI = serverNow ? { serverNow: () => serverNow } : {};
    return new Function("window", "DashUI", "_wxStringHours", "_sigen",
        fn("_serverClock") + "\nreturn _serverClock();")(
        { DashUI }, DashUI, payload, () => sigen || null);
}

test("today is the house's date, not the date on the payload being judged", () => {
    const c = clock({ ymd: "2031-03-05", min: 615, known: true }, { date: "2031-03-04" });
    assert.equal(c.todayStr, "2031-03-05");
    assert.equal(c.nowMin, 615);
});

test("with no server zone the device's date is used, still not the payload's", () => {
    const c = clock({ ymd: "1999-01-01", min: 1, known: false }, { date: "2001-02-03" });
    assert.equal(c.todayStr, deviceToday());
});

test("the status reading's own time still sets the minute", () => {
    const c = clock({ ymd: "2031-03-05", min: 615, known: true }, null, { timestamp: "10:40:00" });
    assert.equal(c.nowMin, 640);
});

/* The card itself: yesterday's payload is dropped and asked for again. */
function render(payloadDate, todayStr, times) {
    const asked = [], built = [];
    const el = () => ({ style: {}, textContent: "", innerHTML: "" });
    const els = new Map();
    const doc = { documentElement: { dataset: {} },
        getElementById: id => { if (!els.has(id)) els.set(id, el()); return els.get(id); } };
    const DashCalc = { buildSolarHours: (hours, site) => { built.push([hours, site]); return { rows: [], won: 0, played: 0 }; },
                       fcKwh: v => (v == null ? null : String(v)) };
    const DashUI = { solarHoursChart() {}, STRING_STACK_ORDER: [], STRING_COLOURS: [] };
    const env = { d: { solar: { actual_today_kwh: 1, today_kwh: 2 } } };
    const go = new Function("window", "document", "DashCalc", "DashUI", "env", "asked",
        "payload", "today", "Date",
        `let _wxStringHours = payload, _wxFcSig = null, _wxStringAskedAt = 0;
         const _sigen = () => env.d;
         const _serverClock = () => ({ todayStr: today, nowMin: 700 });
         const _ensureSolarShell = () => {};
         // The server can still answer with yesterday's, so give it back.
         const _refreshStringHours = () => { asked.push(1); _wxStringHours = payload; };
         const escapeAttr = s => s;
         ${fn("renderWeatherSolar")}
         return () => renderWeatherSolar();`);
    let now = 1000000;
    const FakeDate = { now: () => now };
    const run = go({ DashUI, DashCalc, INDIGO_CONFIG: {} }, doc, DashCalc, DashUI, env, asked,
        { date: payloadDate, hours: ["H"], site: ["S"] }, todayStr, FakeDate);
    for (const t of times) { now = 1000000 + t; run(); }
    return { asked: asked.length, built };
}

test("yesterday's payload is not drawn and is asked for again, once a minute", () => {
    const r = render("2031-03-04", "2031-03-05", [0, 3000, 6000]);
    assert.deepEqual(r.built[0], [null, null]);
    assert.equal(r.asked, 1);
});

test("still yesterday's after a minute: asked again", () => {
    assert.equal(render("2031-03-04", "2031-03-05", [0, 30000, 61000]).asked, 2);
});

test("today's payload is drawn and nothing is asked", () => {
    const r = render("2031-03-05", "2031-03-05", [0]);
    assert.deepEqual(r.built[0], [["H"], ["S"]]);
    assert.equal(r.asked, 0);
});

test("coming back to the page asks for the hourly figures again", () => {
    const at = HTML.indexOf('addEventListener("visibilitychange"');
    const body = HTML.slice(at, HTML.indexOf('addEventListener("pagehide"', at));
    assert.match(body, /if \(_heavyStarted\) \{[^}]*_refreshStringHours\(\);[^}]*\}/);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
