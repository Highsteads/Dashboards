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
import { frame } from "./lib/navpage.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { radiator } from "./lib/controls.mjs";
import { house } from "./lib/energy-house.mjs";
import { openPage } from "./lib/page.mjs";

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
    // Home's small weather card shows no pressure (3.109.0): it is on the
    // Weather page, under these words.
    check("F-147 the home page shows no pressure of its own",
          !/pressure(Absolute|Relative)[^\n]*hPa/.test(read("index.html") + read("home-view.js")));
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

// ── F-010: a list of rooms that is never answered is not waited for without end ──
{
    const readers = fs.readdirSync(PAGES).filter(f => /\.(html|js)$/.test(f)).flatMap(f => (read(f).match(/fetch\("rooms\.json[^;]*;/g) || []).map(c => [f, c]));
    // Nor is any other request. Three hand theirs on: the video link's is given
    // by its caller, and the power picture's own two are not requests.
    const open = fs.readdirSync(PAGES).filter(f => /\.(html|js)$/.test(f) && !/\.min\.js$|^dashboards-webrtc\.js$|^sigenergy-flow-card\.js$/.test(f)).flatMap(f => {
        const s = read(f), out = [];
        for (const m of s.matchAll(/(?<![\w.])(?:window\.|root\.)?fetch\(/g)) {
            let i = m.index + m[0].length, d = 1;
            for (; d && i < s.length; i++) d += s[i] === "(" ? 1 : s[i] === ")" ? -1 : 0;
            if (!/\bsignal\b/.test(s.slice(m.index, i))) out.push(f + ":" + s.slice(0, m.index).split("\n").length);
        }
        return out;
    });
    check("F-010 no page waits without end for an answer", open.length === 0, open.join(" "));
    check("F-010 every page that reads the rooms gives up on them in the end",
          readers.length >= 6 && readers.every(([, c]) => /signal: (DashUI\.giveUp\(8000\)|stop\.signal)/.test(c)));
    const gave = [], w = world({}, null, { AbortSignal: { timeout: ms => (gave.push(ms), "a signal") } });
    check("F-010 after the time given", w.DashUI.giveUp(8000) === "a signal" && gave[0] === 8000);
    check("F-010 and a browser without that waits, as before", world({}, null, { AbortSignal: undefined }).DashUI.giveUp(8000) === undefined);
}

// ── F-198: the house's clock, wherever the reader is ───────────────────
const LONDON = { serverTz: "Europe/London" };
const at17 = Date.UTC(2026, 11, 21, 17, 0), now22 = Date.UTC(2026, 11, 22, 12, 0);
const iso = (...a) => new Date(Date.UTC(...a)).toISOString();
const HOME_TZ = process.env.TZ;
for (const zone of ["America/New_York", "Australia/Perth", "Europe/London"]) {
    process.env.TZ = zone;
    const t = s => "F-198 " + zone + ": " + s;
    const w = world(LONDON, ["energy-calc.js", "dashboards-ui.js", "energy-feed.js", "sigen-flow-bridge.js",
                             "levoit-view.js", "dashboards-controls.js", "savings-view.js"]);
    const ui = w.DashUI, hd = ui.houseDate || (() => new Date(NaN));
    check(t("houseDate reads the house's hour and day"),
          hd(at17).getHours() === 17 && hd(at17).getDate() === 21 && hd(Date.UTC(2026, 11, 21, 23, 59)).getDate() === 21);
    check(t("houseDate in summer is British Summer Time"), hd(Date.UTC(2026, 6, 1, 11, 0)).getHours() === 12);
    check(t("houseDate of nothing is no date"), isNaN(hd(NaN)));
    const asAt = (ms, now) => { const D = vm.runInContext("Date", w), was = D.now; D.now = () => now; try { return ui.asAt(ms); } finally { D.now = was; } };
    check(t("when figures were worked out is said by the house's clock"), asAt(at17, at17 + 3600000) === "5pm" || asAt(at17, at17 + 3600000) === "5:00pm");
    check(t("with the day when it is not today, and the year when it is another"),
          /^Mon,? 21 Dec 5:00pm$/.test(asAt(at17, now22)) && /^Mon,? 21 Dec 2026 5:00pm$/.test(asAt(at17, Date.UTC(2027, 0, 4, 12, 0))));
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
    check(t("an age is counted from the server's clock"),
          w.LevoitView.updatedWords("2026-12-22 11:50:00", now22) === "10 minutes ago");
    w.DashTile.zone.setHolds([{ id: 5, until: Date.UTC(2026, 11, 22, 14, 5) / 1000 }]);
    const held = w.DashTile.radiator(radiator(5, "Hall", 17, 19), { now: now22 });
    check(t("a hand hold ends at the house's time"), />Held until 2:05pm, then 17°\.</.test(held), held);
    const heat = world(LONDON, ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "home-view.js", "heating-view.js"]);
    const boost = heat.HeatingView.answer({ list: [], now: at17 - 1800000, status: { boost: { endsMs: at17, leftMs: 1800000 } }, rooms: [] }).title;
    check(t("a heating boost ends at the house's time"), boost === "Boost is on until 5pm.", boost);
    const met = world(LONDON);
    vm.runInContext(read("energy-words.js") + fn(read("meter.html"), "hhmm"), met);
    check(t("a meter chart's end is the house's time"), met.hhmm(at17 / 1000, false) === "5pm" && met.hhmm(at17 / 1000, true) === "Mon 5pm");
    const hub = world(LONDON, ["energy-calc.js", "dashboards-ui.js", "plan-view.js"]);
    vm.runInContext(read("home-view.js"), hub);
    // Booked for 3pm to 4pm today and 11pm to midnight, read at 9am in the house.
    const free = (h) => ({ start: iso(2026, 11, 22, h), end: iso(2026, 11, 22, h + 1), direction: "WEEKEND_HAPPY_HOUR", joined: true, points: 0 });
    const nine = Date.UTC(2026, 11, 22, 9, 0);
    const told = hub.HomeView.coming({ statusAtMs: nine, status: { octopus_sessions: { upcoming: [free(15), free(23)] } } }, nine);
    check(t("Home's Coming up gives a free hour at the house's time"),
          told.map(x => x.when + " " + x.say).join("|") === "3pm Free electricity today until 4pm and from 11pm to midnight.", told.map(x => x.when + " " + x.say).join("|"));
    check(t("Home says today by the house's day"),
          vm.runInContext("DashUI.houseDate = (f => ms => f(" + Date.UTC(2026, 11, 22, 23, 30) + "))(DashUI.houseDate);"
              + "HomeView.spokenWhen('2026-12-22 20:00:00')", hub) === "8pm today");
    // Solar's bar of the hour that is running, at 1:10pm in the house.
    const h = house({ now: "2026-12-22 13:10" }), sol = await openPage("solar.html", { at: h.now, config: { ...LONDON, sigenDeviceId: 900 }, house: { getDevice: () => h.src.device },
        answer: (what, body) => (what !== "sigenApi" ? 404 : { stamp: "", whole: true, data: body.path === "history" ? { hours: 24, slots: h.src.slots.slice(-48) } : h.src.status }) });
    let drawn = null;
    sol.win.DashChart.show = (box, spec) => { if (spec.id === "solar") drawn = spec; };
    await sol.pass(6000);
    const open = drawn ? drawn.marks[0].data.filter(x => x.open).map(x => new Date(x.at).toISOString()) : null;
    check(t("the solar hour that is running is the house's"), JSON.stringify(open) === '["2026-12-22T13:00:00.000Z"]', JSON.stringify(open));
}
// Fourteen hours ahead, noon on the reader's clock is still the day before in
// the house.
{
    process.env.TZ = "Pacific/Kiritimati";
    const w = world(LONDON, ["energy-calc.js", "dashboards-ui.js"]);
    const line = w.DashCalc.freeHourCreditLines([{ date: "2026-12-20", state: "measuring" }], now22)[0];
    check("F-198 a free hour's day is not the reader's noon", /Sunday/.test(line.head) && /20/.test(line.head));
}
process.env.TZ = HOME_TZ || "Europe/London";
// Every place that reads a moment out as words, in one list.
{
    const want = { "alerts.html": 2, "system-health.html": 1, "meter.html": 3, "timeline.html": 1,
                   "cost.html": 1, "index.html": 3, "savings-view.js": 1, "heating-history.js": 1 };
    const short = Object.keys(want).filter(f => ((read(f) + (f === "index.html" ? read("home-view.js") : "")).match(/houseDate\(/g) || []).length < want[f]);
    check("F-198 every listed page reads moments on the house's clock " + short.join(" "), !short.length);
    check("F-198 the Timeline measures from the house's midnight",
          read("timeline.html").includes('DashUI.serverTime(ymd(selDate) + " 00:00")'));
}

// ── F-199: a date from another year says which ─────────────────────────
{
    process.env.TZ = "Europe/London";
    const jan = Date.UTC(2027, 0, 2, 12, 0), dec = Date.UTC(2026, 11, 22, 12, 0);
    const w = world(LONDON, ["dashboards-ui.js", "energy-calc.js", "savings-view.js", "recordings-view.js", "flow-popups.js"]);
    const tail = w.DashUI.yearTail || (() => undefined);
    check("F-199 no year for this year", tail(2027, jan) === "" && tail("2026", dec) === "");
    check("F-199 a year for another", tail("2026", jan) === " 2026");
    check("F-199 the year turns at the house's midnight",
          world(LONDON).DashUI.yearTail && world({ serverTz: "Australia/Perth" }).DashUI.yearTail(2026, Date.UTC(2026, 11, 31, 20, 0)) === " 2026");
    const words = w.SavingsView._t.dateWords;
    check("F-199 Savings carries last year", words("2026-03-27", false, jan) === "27 March 2026");
    check("F-199 and not this one", words("2026-03-27", false, dec) === "27 March" && words("2027-01-01", false, jan) === "1 January");
    check("F-199 a year asked for is not said twice", words("2026-03-27", true, jan) === "27 March 2026");
    const C = w.DashCalc;
    const row = C.sessionHistoryRows([{ start: "2026-12-21T17:00:00+00:00", end: "2026-12-21T18:00:00+00:00",
        direction: "TURN_UP", results: "SUCCESS", results_set_at: "2026-12-22T10:00:00+00:00" }], jan)[0];
    check("F-199 a session from last year says so", /2026/.test(row.when) && /2026/.test(row.scored));
    const credit = [{ date: "2026-12-20", state: "paid", paid_p: 100, start: "2026-12-20T11:00:00+00:00",
        end: "2026-12-20T12:00:00+00:00", credits: [{ posted: "2026-12-21T12:00:00+00:00" }] }];
    const late = C.freeHourCreditLines(credit, jan)[0], same = C.freeHourCreditLines(credit, dec)[0];
    check("F-199 a free hour from last year says so", /2026/.test(late.head) && /2026/.test(late.text));
    check("F-199 and not in its own year", !/2026/.test(same.head + same.text));
    const other = C.freeHourCreditLines([Object.assign({}, credit[0], { state: "awaiting",
        other_credits: [{ posted: "2026-12-21T12:00:00+00:00", amount_p: 5 }] })], jan)[0];
    check("F-199 another credit too", /2026/.test(other.others));
    const rec = w.RecordingsView.dayWords;
    check("F-199 a recording from last year", rec("2026-12-20", "2027-01-02") === "Sunday 20 December 2026");
    check("F-199 a recording from this year", rec("2026-12-12", "2026-12-14") === "Saturday 12 December");
    const flow = w.FlowPopups._t.dayWords;
    check("F-199 a power cut from last year", flow(Date.UTC(2026, 11, 20, 12), jan) === "20 December 2026");
    check("F-199 a power cut from this year", flow(Date.UTC(2026, 11, 12, 12), dec) === "12 December");

    const al = world(LONDON);
    vm.runInContext(fn(read("alerts.html"), "alertWhen"), al);
    const when = (d, n) => String(al.alertWhen(d, n));
    const today = new Date(2026, 11, 22, 9, 0);
    check("F-199 an alert five days old: the weekday", when(new Date(2026, 11, 17, 16, 27), today) === "Thu 4:27pm");
    check("F-199 six days old: the date as well", when(new Date(2026, 11, 16, 16, 27), today) === "Wed 16 Dec 4:27pm");
    check("F-199 a week old", when(new Date(2026, 11, 15, 16, 27), today) === "Tue 15 Dec 4:27pm");
    check("F-199 last year's", when(new Date(2026, 11, 31, 8, 5), new Date(2027, 0, 1, 9, 0)) === "Thu 31 Dec 2026 8:05am");
    check("F-200 today's: the time alone, as a person says it", when(new Date(2026, 11, 22, 0, 5), today) === "12:05am" && when(new Date(2026, 11, 22, 12, 30), today) === "12:30pm");
    check("F-199 both alert lists use it", (read("alerts.html").match(/alertWhen\(/g) || []).length === 3);

    // The one-line makers of a date, run against a house clock a year on.
    const later = world(LONDON);
    later.DashUI.yearTail = y => (Number(y) === 2027 ? "" : " " + y);
    vm.runInContext("var pad=n=>String(n).padStart(2,'0'); var esc=DashUI.esc; var CARRY_OLD_DAYS=7;"
        + "function has(v){return v!=null&&v!==''} function num(v,p){return Number(v).toFixed(p)}"
        + fn(read("cost.html"), "fmtDate") + fn(read("plugs.html"), "dayWords") + fn(read("meter.html"), "usedLabel")
        + fn(read("meter.html"), "totalLabel") + fn(read("mains.html"), "todayWords")
        + "function houseToday(){return new Date(2027,0,2,12)}" + fn(read("timeline.html"), "dayLabel")
        + fn(read("timeline.html"), "carriedSince") + ["clockWords", "timeWords"].map(n => fn(read("timeline-views.js"), n)).join("")
        + fn(read("timeline-views.js"), "presenceAge").replace("PRESENCE_OLD_S", "0"), later);
    check("F-199 Cost", /2026/.test(later.fmtDate("2026-12-20")) && !/2027/.test(later.fmtDate("2027-01-01")));
    check("F-199 Plugs", /2026/.test(later.dayWords("2026-12-20")));
    check("F-199 a meter's day", /20 December 2026$/.test(later.usedLabel({ todayOf: "2026-12-20" })));
    check("F-199 a meter's month", later.totalLabel({ totalMonthOf: "2026-11-30" }, "month") === "Used in November 2026");
    check("F-199 Mains", / 2026$/.test(later.todayWords({ todayKwh: 1, todayOf: "2026-03-03" })));
    check("F-199 the Timeline's day", /2026/.test(later.dayLabel(new Date(2026, 11, 20, 12))));
    check("F-199 the Timeline's on since",
          /2026/.test(later.carriedSince({ onSince: Date.UTC(2026, 11, 1) / 1000 }, [0, 10], Date.UTC(2027, 0, 2) / 1000).words));
    check("F-199 presence last built", /2026/.test(later.presenceAge({ ageSeconds: 99999, generatedLocal: "2026-12-20 10:00" }).words));
    check("F-199 the rest of the pages ask",
          ["system-health.html", "timeline-views.js", "savings-view.js"].every(f => /yearTail\(/.test(read(f))));
    process.env.TZ = HOME_TZ || "Europe/London";
}

// ── one reading, one figure ────────────────────────────────────────────
{
    // The Heating page's words are the shared controls' own since 3.110.0: a set temperature by whole, a reading by say.
    const heat = world(LONDON, ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "home-view.js", "heating-view.js"]);
    const line = set => heat.HeatingView.boostRooms({ boostRooms: [{ id: 1, room: "Hall", held: "a window is open", requested: set }] }, [], at17).lines[0].words;
    check("boost wording rounds a half as the tiles do", /17\.5° was sent/.test(line(17.45)) && !/-0/.test(line("-0.04")), line(17.45) + " " + line("-0.04"));
    check("boost wording keeps a whole number whole, and says nothing of a figure that is not there",
          /\. 21° was sent/.test(line(21)) && line(null) === "not boosted, because a window is open", line(21) + " " + line(null));
    // A device's sheet on a room's page, the page run whole (3.110.0).
    const sheet = async (reads, set) => {
        const p = await openRoom({ radiators: [1] }, [radiator(1, "Hall Radiator", reads, set)]);
        await p.press(p.one('.d-i[data-details-id="1"]'));
        return p.all("#details-now .d-kv").map(k => k.words);
    };
    const got = await sheet("17.45", 16.25);
    check("the details panel rounds a temperature as the tiles do", got.includes("Temperature 17.5\u00b0"), got.join("; "));
    check("and a target", got.includes("Valve set to 16.3\u00b0"), got.join("; "));
    const none = await sheet("", 21);
    check("a whole target stays whole", none.includes("Valve set to 21\u00b0"), none.join("; "));
    check("no temperature, no row", !none.some(k => /^Temperature/.test(k)), none.join("; "));
}

// ── the target line steps when the target was changed ──────────────────
{
    // Chart.js's own stepped-line drawing, run on the page's own setting.
    const lib = read("chart.umd.min.js");
    const m = /function (\w+)\(t,e,i,s,n\)\{if\(!e\)return t\.lineTo\(i\.x,i\.y\);if\("middle"===n\)/.exec(lib);
    const box = {};
    vm.createContext(box);
    if (m) vm.runInContext(fn(lib, m[1]) + ";var draw=" + m[1], box);
    const mode = (/label:TARGET[^}]*stepped:'(\w+)'/.exec(read("heating-history.js")) || [])[1];
    const path = [];
    if (box.draw) box.draw({ lineTo: (x, y) => path.push([x, y]) }, { x: 10, y: 17 }, { x: 20, y: 21 }, false, mode);
    check("the target keeps its old value until the time it was changed",
          JSON.stringify(path) === "[[20,17],[20,21]]");
}

// The boot line: the year goes after the date and before the time.
{
    process.env.TZ = "America/New_York";
    const w = world(LONDON);
    const f = frame({ config: LONDON });
    f.win.DashUI = w.DashUI;
    w.DashNav = f.DashNav;
    vm.runInContext(fn(read("system-health.html"), "bootWords"), w);
    const epoch = Date.UTC(2026, 11, 30, 9, 12) / 1000;
    const tail = w.DashUI.yearTail;
    w.DashUI.yearTail = () => " 2026";
    check("boot line: year before the time, on the house's clock",
          /^Wed,? 30 Dec 2026, 9:12am$/.test(String(w.bootWords(epoch))));
    w.DashUI.yearTail = () => "";
    check("boot line: no year for this year", /^Wed,? 30 Dec, 9:12am$/.test(String(w.bootWords(epoch))));
    w.DashUI.yearTail = tail;
    check("boot line is what the page shows", read("system-health.html").includes("? bootWords(mac.boot_epoch) : null"));
    process.env.TZ = HOME_TZ || "Europe/London";
}

// The clocks go back on 31 October 2027: 01:30 happens twice.
{
    process.env.TZ = "Europe/London";
    const w = world(LONDON, ["dashboards-ui.js", "levoit-view.js"]);
    const first = Date.UTC(2027, 9, 31, 0, 30), second = Date.UTC(2027, 9, 31, 1, 30);
    const stamp = "2027-10-31 01:30:00", age = now => w.LevoitView.updatedWords(stamp, now);
    check("clocks back: five minutes after the first 01:30", age(first + 5 * 60000) === "5 minutes ago");
    check("clocks back: half an hour after it", age(first + 30 * 60000) === "30 minutes ago");
    check("clocks back: five minutes after the second 01:30", age(second + 5 * 60000) === "5 minutes ago");
    check("clocks back: the shared age says the same", w.DashUI.ago(stamp, { now: first + 5 * 60000 }) === "5m ago");
    check("clocks back: before either, the time is left as it was",
          w.DashUI.serverTime(stamp, first - 3600000) === second);
    check("an ordinary time still to come is left alone",
          w.DashUI.serverTime("2027-10-31 05:00:00", first) === Date.UTC(2027, 9, 31, 5, 0));
    process.env.TZ = HOME_TZ || "Europe/London";
}

// The line under the Timeline's replay time.
{
    const w = world(LONDON);
    w.DashUI.yearTail = y => (Number(y) === 2027 ? "" : " " + y);
    vm.runInContext(fn(read("timeline.html"), "replayDay"), w);
    check("replay line carries an old year", /^Thu,? 31 Dec 2026$/.test(String(w.replayDay(new Date(2026, 11, 31, 12)))));
    check("replay line: none for this year", !/2027/.test(String(w.replayDay(new Date(2027, 0, 1, 12)))));
    check("replay line is what the page shows",
          read("timeline.html").includes("replayDay(selDate) + asAtWords("));
}

// Cost's month, when the plugin names none, is the house's.
{
    process.env.TZ = "America/New_York";
    const w = world(LONDON);
    const real = w.DashUI.houseDate;
    w.DashUI.houseDate = () => new Date(2031, 4, 1, 0, 30);
    const said = {};
    Object.assign(w, { setText: (id, v) => { said[id] = v; }, setTile() {}, setBar() {}, gbp: String,
                       serverMonthKey: () => null, MIN_PROJECTION_DAYS: 5, renderChart30() {}, renderChartCum() {}, renderMix() {} });
    vm.runInContext(fn(read("cost.html"), "renderMonth"), w);
    w.renderMonth({});
    check("Cost's spare month is the house's", /^May 2031:/.test(said["month-sub"] || ""));
    w.DashUI.houseDate = real;
    process.env.TZ = HOME_TZ || "Europe/London";
}
// A key the house does not know is a refusal, on every page, not a house that is away.
{
    const w = world(LONDON, ["energy-calc.js", "dashboards-ui.js", "timeline-views.js"]);
    const no = Object.assign(new Error("Unauthorized Access"), { status: 401 }), away = new Error("HTTP 503");
    vm.runInContext(fn(read("nightcheck.html"), "sayWhy"), w);
    check("History says a key is refused", w.TimelineViews.why(no) === "the house refused this device's key", w.TimelineViews.why(no));
    check("and only then", w.TimelineViews.why(away) === "the Dashboards plugin could not answer", w.TimelineViews.why(away));
    check("Night check says it too", w.sayWhy(no) === "the house refused this device's key" && w.sayWhy(away) === "no answer from the house", w.sayWhy(no));
}
// Nights, once the watch has stopped: the night is named by its date and year.
{
    const bits = {};
    const bit = () => ({ textContent: "", innerHTML: "", addEventListener() {} });
    const el = { innerHTML: "", querySelector: s => (bits[s] = bits[s] || bit()), querySelectorAll: () => [] };
    const w = world(LONDON, ["timeline-views.js"], { DashUI: {
        yearTail: y => (Number(y) === 2027 ? "" : " " + y), esc: String,
        message: async () => ({ dates: ["2026-12-20"], labels: {}, rooms: {}, ageSeconds: 9e6 }),
        poll: f => { f(); return { stop() {} }; } } });
    const views = w.TimelineViews;
    views.nights(el, () => {}).show();
    await new Promise(r => setTimeout(r, 20));
    check("a stale night's short date has its year", / 2026$/.test((bits[".n-dlabel"] || {}).textContent || ""));
    check("and its long date", / 2026$/.test((bits[".n-dsub"] || {}).textContent || ""));
}
// Savings says the year its prices were read, when it is not this one.
{
    process.env.TZ = "Europe/London";
    const w = world(LONDON, ["dashboards-ui.js", "savings-view.js"]);
    w.DashUI.yearTail = y => (Number(y) === 2027 ? "" : " " + y);
    const html = w.SavingsView._t.notesCard({ first: "2026-03-27", last: "2026-11-20",
        rates: { fetched: Date.UTC(2026, 11, 20, 12) / 1000, products: {} } }, {});
    check("the day the prices were read carries its year", /read 20 December 2026\./.test(html));
    process.env.TZ = HOME_TZ || "Europe/London";
}

done();
