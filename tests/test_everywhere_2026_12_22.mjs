// Filename:    test_everywhere_2026_12_22.mjs
// Description: Figures put right on 22-12-2026: pressure at the house, the
//              weakest Wi-Fi device, networks on 2.4 GHz, the house's clock on
//              every listed time, the year on an old date, and three smaller
//              matters of the same kinds. PAGES can point at another copy of
//              the pages, to show each check failing on the old code.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_everywhere_2026_12_22.mjs (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = process.env.PAGES
    || path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// The text of one top-level function in a page, by counting braces.
function fn(src, name) {
    const at = src.indexOf("function " + name + "(");
    if (at < 0) return "function " + name + "(){ return undefined; }";
    let i = src.indexOf("{", src.indexOf(")", at)), depth = 0;
    for (; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && --depth === 0) break;
    }
    return src.slice(at, i + 1);
}

function world(cfg, files, extra) {
    const node = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} });
    const doc = { readyState: "complete", hidden: false, addEventListener() {}, removeEventListener() {},
                  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
                  createElement: node, documentElement: Object.assign(node(), { getAttribute: () => null }),
                  body: Object.assign(node(), { classList: { add() {}, remove() {} } }), head: node() };
    const store = { getItem: () => null, setItem() {}, removeItem() {} };
    const win = { document: doc, INDIGO_CONFIG: cfg, location: { hostname: "192.168.1.5", pathname: "/x", search: "" },
                  setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, Intl,
                  addEventListener() {}, removeEventListener() {}, navigator: { userAgent: "t" },
                  sessionStorage: store, localStorage: store,
                  matchMedia: () => ({ matches: false, addEventListener() {} }) };
    Object.assign(win, extra || {});
    win.window = win;
    vm.createContext(win);
    (files || ["dashboards-ui.js"]).forEach(f => vm.runInContext(read(f), win));
    return win;
}

// ── F-147: pressure ────────────────────────────────────────────────────
{
    const label = world({}).DashUI.wx.pressLabel || (() => undefined);
    check("F-147 two equal pressures are the house's",
          label({ pressureAbsolute: "979.3", pressureRelative: "979.3" }) === "Pressure at the house");
    check("F-147 a sea-level figure is plain Pressure",
          label({ pressureAbsolute: "967.0", pressureRelative: "995.0" }) === "Pressure");
    check("F-147 the absolute figure alone is the house's", label({ pressureAbsolute: "967" }) === "Pressure at the house");
    check("F-147 the sea-level figure alone is plain Pressure", label({ pressureRelative: "995" }) === "Pressure");
    check("F-147 an empty state is not a nought",
          label({ pressureAbsolute: "", pressureRelative: "" }) === "Pressure");

    const eco = world({});
    eco.weatherCard = (id, name, head, rows) => rows;
    vm.runInContext("var escapeHtml = DashUI.esc, pressUnit = DashUI.wx.pressUnit;"
        + "var tempUnit = DashUI.wx.tempUnit, tempC = DashUI.wx.tempC; function tempClass(){return ''}"
        + fn(read("ecowitt.html"), "num") + fn(read("ecowitt.html"), "renderIndoor"), eco);
    const row = states => (eco.renderIndoor({ id: 1, states }).filter(r => /Pressure/.test(r[0]))[0] || []).join(": ");
    check("F-147 weather page names it", row({ pressureAbsolute: "979.3", pressureRelative: "979.3" }) === "Pressure at the house: 979 hPa");
    check("F-147 weather page shows the absolute figure when it is all there is",
          row({ pressureAbsolute: "967", pressureRelative: "" }) === "Pressure at the house: 967 hPa");
    check("F-147 no pressure, no row", row({ pressureAbsolute: "", pressureRelative: "" }) === "");
    check("F-147 the home page uses the same words",
          read("index.html").includes("${escapeAttr(WX.pressLabel(i))}"));
}

// ── the Wi-Fi page ─────────────────────────────────────────────────────
function wifi() {
    const w = world({});
    const src = read("wifi.html");
    vm.runInContext("function controllerStaleNote(){return ''}"
        + ["num", "utilClass", "satClass", "fmtSat", "parseJson", "staleSub", "escapeHtml", "renderController", "renderRF"]
            .map(n => fn(src, n)).join("\n"), w);
    return w;
}
// F-176
{
    const card = states => wifi().renderController({ states });
    const metric = html => {
        const m = /<div class="m-val ([a-z]*)">([^<]*)<\/div><div class="m-lab">(Weak[^<]*|Worst sat)<\/div>/.exec(html);
        return m ? [m[2], m[3], m[1]].join("|") : "";
    };
    check("F-176 the headline is the first Wi-Fi device, not the state",
          metric(card({ worstClientSatisfaction: "75", worstClientsJson: JSON.stringify([{ n: "Plug A", sat: 88 }, { n: "Plug B", sat: 99 }]) }))
          === "88|Weakest: Plug A|warn");
    check("F-176 a device with no score is passed over",
          metric(card({ worstClientsJson: JSON.stringify([{ n: "Plug A", sat: -1 }, { n: "Plug B" }, { n: "Plug C", sat: 94 }]) }))
          === "94|Weakest: Plug C|good");
    check("F-176 nothing scored is a dash",
          metric(card({ worstClientSatisfaction: "75", worstClientsJson: "[]" })) === "\u2014|Weakest connection|");
    check("F-176 no list at all is a dash", metric(card({ worstClientSatisfaction: "75" })) === "\u2014|Weakest connection|");
    check("F-176 the name is escaped",
          card({ worstClientsJson: JSON.stringify([{ n: "<b>x", sat: 90 }]) }).includes("Weakest: &lt;b&gt;x"));
}

// F-177
{
    const html = wifi().renderRF({ states: { neighbourApCount: "123",
        rfJson: JSON.stringify({ total: 123, ch24: { 6: 37, 11: 33, 1: 21, 8: 1 }, n5: 31 }) } });
    check("F-177 the 2.4 GHz card counts its own bars", html.includes(">92 networks nearby<"));
}

// ── F-198: the house's clock, wherever the reader is ───────────────────
const LONDON = { serverTz: "Europe/London" };
const at17 = Date.UTC(2026, 11, 21, 17, 0), now22 = Date.UTC(2026, 11, 22, 12, 0);
const HOME_TZ = process.env.TZ;
for (const zone of ["America/New_York", "Australia/Perth", "Europe/London"]) {
    process.env.TZ = zone;
    const t = s => "F-198 " + zone + ": " + s;
    const w = world(LONDON, ["energy-calc.js", "dashboards-ui.js", "sigen-flow-bridge.js",
                             "when-to-run.js", "levoit-view.js", "dashboards-controls.js", "savings-view.js"]);
    const ui = w.DashUI, hd = ui.houseDate || (() => new Date(NaN));
    check(t("houseDate reads the house's hour and day"),
          hd(at17).getHours() === 17 && hd(at17).getDate() === 21 && hd(Date.UTC(2026, 11, 21, 23, 59)).getDate() === 21);
    check(t("houseDate in summer is British Summer Time"), hd(Date.UTC(2026, 6, 1, 11, 0)).getHours() === 12);
    check(t("houseDate of nothing is no date"), isNaN(hd(NaN)));
    const row = w.DashCalc.sessionHistoryRows([{ start: "2026-12-21T17:00:00+00:00", end: "2026-12-21T18:00:00+00:00",
        direction: "TURN_UP", results: "SUCCESS", results_set_at: "2026-12-22T23:30:00+00:00" }], now22)[0];
    check(t("session history gives the house's hours"), /21/.test(row.when) && /17:00.*18:00|05:00.*06:00 pm/i.test(row.when));
    check(t("and the house's day of scoring"), /22/.test(row.scored));
    const line = w.DashCalc.freeHourCreditLines([{ date: "2026-12-20", state: "paid", paid_p: 100,
        start: "2026-12-20T11:00:00+00:00", end: "2026-12-20T12:00:00+00:00",
        credits: [{ posted: "2026-12-21T23:30:00+00:00" }] }], now22)[0];
    check(t("a free hour keeps its own Sunday"), /20/.test(line.head) && /Sunday/.test(line.head) && /11:00/.test(line.head));
    check(t("and the day it was paid"), /21/.test(line.text));
    const sig = w.SigenFlowBridge._t;
    check(t("Flow reads a half hour in the house's time"),
          sig.localStamp("2026-12-22 14:00:00") === Date.UTC(2026, 11, 22, 14, 0));
    check(t("and says nothing for a bad stamp"), sig.localStamp("never") === null);
    check(t("Flow's solar forecast starts at the house's midnight"),
          Object.keys(sig.solarForecast({ "13:00": 1 }, now22).sigenergy_manager.wh_hours)[0] === "2026-12-22T13:00:00.000Z");
    const B = new w.SigenFlowBridge.Bridge({ wx: {}, message: null, ymdOf: null });
    check(t("the card is told the house's zone"), B.hass({}).config.time_zone === "Europe/London");
    const wtr = w.WhenToRun._t;
    check(t("a run time is the house's"), wtr.clock("2026-12-22T13:30:00+00:00") === "1:30pm");
    check(t("a run time written without a zone is the house's too"), wtr.clock("2026-12-22T13:30:00") === "1:30pm");
    check(t("the lit finish-by chip is the house's"),
          wtr.chipsFor({ key: "w", deadline: "2026-12-22T16:00:00+00:00" })
             .includes('data-v="16:00" aria-pressed="true"'));
    check(t("an age is counted from the server's clock"),
          w.LevoitView.updatedWords("2026-12-22 11:50:00", now22) === "10 minutes ago");
    w.DashTile.zone.setHolds([{ id: 5, until: Date.UTC(2099, 0, 2, 14, 5) / 1000 }]);
    check(t("a hand hold ends at the house's time"), /2:05pm/.test(w.DashTile.zone.holdText(5)));
    const heat = world(LONDON);
    vm.runInContext("function _pad(n){return String(n).padStart(2,'0')}" + fn(read("heating.html"), "_clockWords"), heat);
    check(t("a heating boost ends at the house's time"), heat._clockWords(at17) === "5pm");
    const met = world(LONDON);
    vm.runInContext(fn(read("meter.html"), "hhmm"), met);
    check(t("a meter chart's end is the house's time"), met.hhmm(at17 / 1000, false) === "17:00");
    const hub = world(LONDON);
    vm.runInContext(fn(read("index.html"), "spokenWhen"), hub);
    check(t("Home says today by the house's day"),
          vm.runInContext("DashUI.houseDate = (f => ms => f(" + Date.UTC(2026, 11, 22, 23, 30) + "))(DashUI.houseDate);"
              + "spokenWhen('2026-12-22 20:00:00')", hub) === "8pm today");
    const sv = world(LONDON, ["dashboards-ui.js"]);
    sv.DashCalc = { sessionRange: () => "x", sessionEndTime: () => "x",
                    savingSessions: () => [{ startMs: at17, endMs: at17 + 3600e3, isTurnDown: false,
                                             isHappyHour: false, direction: "TURN_UP" }] };
    vm.runInContext("function escapeAttr(s){return s}" + fn(read("index.html"), "savingSessionChip"), sv);
    check(t("the hub chip says tonight by the house's clock"),
          / tonight/.test(JSON.stringify(sv.savingSessionChip({}, Date.UTC(2026, 11, 21, 9, 0)))));
    check(t("the highlighted solar hour is the house's"),
          read("dashboards-ui.js").includes("Math.floor(serverNow().min / 60)"));
}
process.env.TZ = HOME_TZ || "Europe/London";
// Every place that reads a moment out as words, in one list.
{
    const want = { "alerts.html": 2, "energy.html": 1, "system-health.html": 1, "meter.html": 3, "timeline.html": 1,
                   "cost.html": 1, "index.html": 3, "savings-view.js": 1, "heating.html": 1 };
    const short = Object.keys(want).filter(f => (read(f).match(/houseDate\(/g) || []).length < want[f]);
    check("F-198 every listed page reads moments on the house's clock " + short.join(" "), !short.length);
    check("F-198 the Timeline measures from the house's midnight",
          read("timeline.html").includes('DashUI.serverTime(ymd(selDate) + " 00:00")'));
}

done();
