// Filename:    test_look_history.mjs
// Description: The History section's pages in the new look (3.114.0), each run
//              whole on a made-up house: what each says first when there is a
//              lot to tell, nothing, an old reading, no answer or never one,
//              in a house without the thing and on a wall panel; that the Day
//              counts what was opened and not what stood open, and every name
//              can be reached by a finger; that a night opens on one with
//              something in it and counts all its dropouts; that the Chart
//              offers no words, joins no two units and goes by the house's
//              clock; that the Diary has any day and says nothing twice; and
//              what each of them asks the house for, to the letter.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_look_history.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { MIN, TODAY, at, day, line, night, nights, openHistory, series, slept, thing } from "./lib/history.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const page = read("timeline.html"), views = read("timeline-views.js");
const css = page.slice(page.indexOf("<style>"), page.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const later = p => p.one("#ans-title").className;
process.env.TZ = "Europe/London";

console.log("\nthe page");
check("one switcher: the section's own row of pages, and no second one in the page", !/d-choice|tl-tab|role="tab|topbar/.test(page));
check("no Chart.js, and nothing of the old look's bridge", !/chart\.umd|dashboards-bridge/.test(page) && !/new Chart\(|chartRender/.test(views));
check("no time of the page's own beside the frame's", !/Scrub to replay|Updated|Building/.test(page + views.replace(/\/\*[\s\S]*?\*\//g, "")));
for (const c of ["\u2039", "\u203a", "\u25be", "\u2190", "\u2192", "&larr;", "&rarr;", "&lsaquo;", "&rsaquo;", "&times;", "\u00d7"])
    check("no " + c + " drawn as an icon", !(page + views).includes(">" + c));
{
    const asks = {};
    for (const view of ["", "nights", "chart", "diary"]) asks[view] = (await openHistory({ view, search: view === "chart" ? "device=7" : "" })).commands;
    checkEq("nothing on these pages reaches a device", Object.values(asks).flat(), []);
}

console.log("\nDay: the sentence");
{
    const p = await openHistory();
    checkEq("the day, and how far it is known", p.over(), "Tuesday 22 December, up to 6:47pm");
    checkEq("what was opened today and what heated, a window open since Saturday told apart", p.says(),
            ["Two doors and windows were opened today, and two radiators heated.", "The battery went from 24% to 41%. The front door was opened most, three times. The kitchen window has been open since Saturday."]);
    checkEq("today is asked for by the house's date", p.asked, [["timelineDay", { date: TODAY }]]);
    checkEq("the frame is told when the day was read", p.live.at(-1), ["history", { at: at("18:47"), stale: false, why: "" }]);

    const quiet = await openHistory({ day: d => day(d, 1127, { lanes: day(d, 1127).lanes.map(l => ({ ...l, devices: [] })) }) });
    checkEq("a day with nothing in it", quiet.says(), ["No door or window was opened today.", "The battery went from 24% to 41%."]);
    const empty = await openHistory({ day: d => day(d, 200, { lanes: [], energy: null }) });
    checkEq("a day with no record, and no empty cards under it", [...empty.says(), empty.one("#parts").hidden], ["Nothing has been recorded yet today.", "", true]);

    const past = await openHistory({ search: "date=2026-12-20" });
    checkEq("a past day is told as past, and is neither live nor old", [...past.says(), past.over(), past.live.at(-1)[1]],
            ["Two doors and windows were opened on Sunday 20 December, and two radiators heated.", "The battery went from 24% to 41%. The front door was opened most, three times. The kitchen window was open all day.", "Sunday 20 December", null]);
    checkEq("it opens on its last minute, not on nothing (F-160)", [p.text("#now-time"), past.text("#now-time"), /Lights Hall Lamp, Porch 2/.test(past.text("#now-chips"))], ["6:47pm", "11:59pm", true]);
}
for (const [err, says] of [[503, "The Dashboards plugin could not answer."], [new Error("no answer (timed out)"), "The Dashboards plugin did not answer in time."],
                           [new TypeError("Failed to fetch"), "There is no answer from the house."], [401, "The house refused this device\u2019s key.".replace("\u2019", "'")]]) {
    const p = await openHistory({ day: () => err }); await p.pass(40000);
    checkEq(`"${err.message || err}" is said in words, with nothing under it`, [...p.says(), later(p), p.one("#parts").hidden], ["The day could not be read.", says, "d-later", true]);
}
{
    const p = await openHistory({ day: () => ({ httpStatus: 400, ok: false, error: "SQL Logger database not found" }) });
    checkEq("a house with no SQL Logger is told what History needs", p.says(), ["Nothing can be shown of the past.", "Indigo\u2019s SQL Logger is not recording. It comes with Indigo; turn it on in the Plugins menu."]);
    checkEq("a reply that is a refusal, sent as if all were well, is not waited on for ever", (await openHistory({ day: () => ({ ok: false }) })).says(), ["The day could not be read.", "The Dashboards plugin could not answer."]);
    const old = await openHistory({ day: d => day(d, 1127, { historyAgeSeconds: 3 * 86400 }) });
    checkEq("a database that stopped being written says so, and nothing is claimed of today", [...old.says(), old.one("#ans-line").className],
            ["Nothing has been recorded since Saturday.", "The history database was last written to 3 days ago, so nothing after that is shown. The SQL Logger may be recording somewhere else.", "t-old"]);
    checkEq("nor of now: what was on or open then is the last that is known", [old.text("#now-sub"), old.over(), old.live.at(-1)[1]], ["Tue 22 Dec \u00b7 last known", "Tuesday 22 December", null]);
    const none = await openHistory({ day: d => { const x = day(d, 1127, { historyAgeSeconds: 3 * 86400 }); x.lanes[2].devices = []; return x; } });
    check("a lane with nothing in it is not recorded, not none", /Doors & windows Not recorded/.test(none.text("#now-chips")) && none.text("#tl-body").includes("Not recorded") && !/None (open|today)/.test(none.text("#parts")), none.text("#parts").slice(0, 300));
    const kept = await openHistory({ search: "date=2026-12-19", day: d => day(d, 1440, { builtAt: at("18:47") / 1000, historyAgeSeconds: 3 * 86400 }) });
    checkEq("a day that was recorded is told as ever", [kept.says()[0], kept.text("#now-sub")], ["Two doors and windows were opened on Saturday 19 December, and two radiators heated.", "Sat 19 Dec"]);
    let go = null;
    const slow = await openHistory({ day: () => new Promise(ok => { go = ok; }) });
    check("at first a place is kept for the sentence", slow.has("#ans-title .d-skel") && slow.says()[1] === "");
    await slow.pass(2500);
    checkEq("after two seconds it says how long it can take", slow.says()[1], "Reading the day. It can take up to 20 seconds.");
    go(day(TODAY, 1127)); await slow.pass(1);
    check("and that goes when the day comes", !/Reading/.test(slow.says()[1]) && !slow.one("#parts").hidden);
}
{
    let down = "", why = "";
    const p = await openHistory({ day: d => down ? new Error(down) : day(d, 1127) });
    p.win.DashGate.reason = () => why;
    const said = p.says(), last = () => p.live.at(-1)[1];
    down = "HTTP 503"; await p.pass(5 * MIN);
    checkEq("the plugin stopped: the day that was read stays, and the frame is told it is old", [p.says(), last().stale, last().why], [said, true, ""]);
    why = "unreachable"; await p.pass(5 * MIN);
    checkEq("and why, when the house cannot be reached", last().why, "unreachable");
    down = ""; await p.pass(5 * MIN);
    checkEq("the next good one is live again", last().stale, false);
}
{
    // A room can list the freezer's door among its windows. It keeps its bar, and is no door of the house.
    const doors = list => openHistory({ day: d => { const x = day(d, 1127), l = x.lanes.find(y => y.key === "doors"); l.devices = list; l.has = 9; return x; } });
    const freezer = thing(35, "Garage Freezer Door", [[100, 101], [200, 201], [300, 301], [400, 401]]), front = thing(31, "Front Door", [[480, 482], [700, 701]]), garage = thing(36, "Garage Door", [[727, 729]], { state: "doorstate_open" });
    const p = await doors([front, freezer, garage]), said = p.says().join(" ");
    checkEq("a freezer's door is not among the doors that were opened, nor the one opened most", [p.says()[0], /freezer/i.test(said), /The front door was opened most, twice\./.test(said)], ["Two doors and windows were opened today, and two radiators heated.", false, true]);
    checkEq("under the lane it is told apart, and its bar stays", [p.of(".lane .lane-n")[2], p.of("#open-doors .t-dev").length], ["2 opened, 1 freezer", 3]);
    checkEq("a garage door links to the reading that can be drawn, a door to its own", p.of("#open-doors a", "href"), ["timeline.html?view=chart&device=31&state=onoffstate", "timeline.html?view=chart&device=35&state=onoffstate", "timeline.html?view=chart&device=36&state=doorstate_open"]);
    checkEq("a freezer alone is no door opened", [(await doors([freezer])).says()[0], (await doors([thing(37, "Kitchen Fridge", [[1, 2]])])).of(".lane .lane-n")[2]], ["No door or window was opened today, and two radiators heated.", "1 fridge or freezer"]);
    const odd = await doors([thing(38, "Loft <b>Hatch</b> & Co", [[480, 482]])]);
    check("a name with a bracket in it is a name", odd.says()[0].includes("oft <b>hatch</b> & co was opened once today") || odd.says()[0].includes("<b>Hatch</b> & Co was opened once today"), odd.says()[0]);
    check("and in the lane too", odd.of("#open-doors .t-dev a")[0].includes("<b>Hatch</b> & Co") && !odd.has("#open-doors b"), odd.of("#open-doors .t-dev a")[0]);
}

console.log("\nthe bars on paper and in a reader's own colours");
{
    const kept = /\.t-view :is\(([^)]*)\)\{([^}]*)\}/.exec(css) || ["", "", ""];
    check("every bar, the slider's line and the key keep their colours", [".t-track", ".mini", ".actstrip", ".scrubline", ".d-key"].every(x => kept[1].split(",").includes(x)) && /print-color-adjust:exact/.test(kept[2]) && /forced-color-adjust:none/.test(kept[2]), kept[0]);
    check("the slider's line, which stands by the screen's width, is not printed", /@media print\{\.scrubline\{display:none\}\}/.test(css));
    check("the line breaks round the words of a device's day, which have a ground of their own", /\.t-dev>div:last-child\{[^}]*z-index:2[^}]*background:var\(--card\)/.test(css));
    check("the button beside a reading's name goes under it where the text is too large for both", /\.c-line\{[^}]*flex-wrap:wrap/.test(css));
    check("the four spans of the Chart fold where they do not fit", /\.ranges\{[^}]*max-width:100%[^}]*flex-wrap:wrap/.test(css));
    check("an open row does not say its names twice", /\.t-mom\[open\]>summary \.d-s\{display:none\}/.test(css));
}

console.log("\nDay: the moment and the lanes");
{
    const many = Array.from({ length: 7 }, (_, i) => thing(50 + i, `Lamp ${i + 1} Light`, [[960, 1440]]));
    const p = await openHistory({ day: d => { const x = day(d, 1127); x.lanes[1].devices = many; x.lanes[1].has = 7; return x; } });
    checkEq("the rest of a long list is counted, and every name is in its fold", [p.of(".t-mom .t-row")[1], p.of('[data-names="lights"] li').length, p.of('[data-names="lights"] a', "href")[6]],
            ["Lights Lamp 1, Lamp 2 and 5 more 7", 7, "timeline.html?view=chart&device=56&state=onoffstate"]);
    const q = await openHistory();
    checkEq("a lane says of what its number is (F-166), and what stood open or on already is told apart", q.of(".lane .lane-n"), ["2 sensors saw somebody", "2 switched on, 1 already on", "2 opened, 1 already open", "2 heated"]);
    {
        // Some of the sensors in this lane see vehicles, and a vehicle is not somebody. Only one that saw something is counted.
        const lane0 = async bars => (await openHistory({ day: d => { const x = day(d, 1127), l = x.lanes.find(y => y.key === "presence"); l.devices = [thing(71, "Hall Presence", [[500, 510]]), thing(72, "Drive Vehicle", bars)]; return x; } })).of(".lane .lane-n")[0];
        checkEq("a sensor that sees vehicles does not say somebody", [await lane0([[600, 601]]), await lane0([])], ["2 sensors saw somebody or a vehicle", "1 sensor saw somebody"]);
        const alone = async name => (await openHistory({ day: d => { const x = day(d, 1127); x.lanes = x.lanes.filter(l => l.key === "presence"); x.lanes[0].devices = [thing(72, name, [[600, 601]])]; return x; } })).says()[0];
        checkEq("nor does the sentence, on a day when only that one saw anything", [await alone("Drive Vehicle"), await alone("Hall Presence")], ["One sensor saw somebody or a vehicle today.", "One sensor saw somebody today."]);
        const minute = q.win.TimelineViews.words.minute;
        checkEq("a time is cut to the minute, as the Diary writes it", [727.6, 728.7, 1439.9, 0.2, 1440].map(minute), ["12:07pm", "12:08pm", "11:59pm", minute(0), minute(0)]);
    }
    checkEq("all closed at first", q.all("button[data-lane]").map(b => b.getAttribute("aria-expanded")), ["false", "false", "false", "false"]);
    await q.press('button[data-lane="doors"]');
    checkEq("a name opens each device's own times", [q.one("#open-doors").hidden, q.of("#open-doors .t-dev")], [false,
            ["Front Door 8am to 8:02am, 11:40am to 11:41am, noon to 12:05pm", "Kitchen Window All day so far, since 19 Dec", "Back Door 8:20am to 8:30am"]]);
    await q.pass(5 * MIN);
    checkEq("and stays open when the day is read again", [q.one("#open-doors").hidden, q.one('button[data-lane="doors"]').getAttribute("aria-expanded")], [false, "true"]);
    checkEq("each leads to its chart", q.of("#open-doors a", "href"), [31, 32, 33].map(id => `timeline.html?view=chart&device=${id}&state=onoffstate`));
    checkEq("a radiator's to its temperature, which the chart picks itself", q.of("#open-heating a", "href")[0], "timeline.html?view=chart&device=41");

    // The words are the spans, stopped at what was read.
    const D = q.win.TimelineViews.day, sum = spans => D.spansTotal({ spans }, 1127);
    checkEq("an on that has not ended is not given an end", D.spansWords({ spans: [[960, 1440]] }, 1127), ["from 4pm"]);
    check("and is counted to the minute that was read", /2 hours 57 minutes|3 hours/.test(sum([[960, 1440], [10, 20]])), sum([[960, 1440], [10, 20]]));
    const busy = await openHistory({ day: d => { const x = day(d, 1127); x.lanes[0].devices[1].spans = Array.from({ length: 9 }, (_, i) => [i * 60, i * 60 + 10]); return x; } });
    check("nine times are folded under their total", /^9 times, 1 hour 30 minutes|nine times/i.test(busy.text('[data-times="12"] summary')), busy.text('[data-times="12"] summary'));

    const none = await openHistory({ day: d => { const x = day(d, 1127); x.lanes[3].devices = []; x.lanes[2] = { ...x.lanes[2], devices: [], has: 0 }; return x; } });
    checkEq("a kind the house has none of is left out, one it has and did not use says so", [none.of("#tllanes .lane").length, /Doors/.test(none.text("#parts")), /Heating None today/.test(none.text("#tl-body")), /Heating None heating/.test(none.text("#now-chips"))], [4, false, true, true]);
    checkEq("nor does the sentence speak of doors", none.says()[0], "Two lights were switched on today.");
    checkEq("the hours stand in words", q.of(".t-marks.day span"), ["midnight", "3am", "6am", "9am", "noon", "3pm", "6pm", "9pm", "midnight"]);
}
{
    const p = await openHistory(), said = "Battery highest 96% at 5am.";
    checkEq("what the picture shows and the sentence has not said is told in words, on the page and to a screen reader (F-206)", [p.one("#energy-svg").getAttribute("aria-label"), p.text("#tl-body").includes(said)], ["The battery and the sun through the day. " + said, true]);
    // A point is the average of its five minutes: how much there was at most is on the Solar page.
    const words = p.win.TimelineViews.day.energyWords, sun = (list, limit = 1440) => words(list.map(([m, pv, pvEnd]) => ({ m, pv, pvEnd })), limit);
    checkEq("the sun by when it began and ended, and never by how much there was at most", [
        sun([[0, 0], [530, 0, 12], [535, 40], [700, 3100, 2900], [890, 20, 0], [895, 0], [1435, 0]]), sun([[0, 0], [530, 12], [535, 40]], 537), sun([[0, 0], [530, 12], [535, 9, 0]], 540),
        sun([[600, 900], [605, 950], [610, 0]]), sun([[0, 0], [400, 0], [600, 900], [605, 950], [610, 0]]), sun([[0, 0], [530, 12], [535, 40], [900, 0]]), sun([[0, 0], [5, 0]]), sun([])],
        ["Solar from 8:50am to 2:55pm.", "Solar since 8:50am.", "Solar from 8:50am to 9am.", "Solar until 10:10am.", "Solar until 10:10am.", "Solar from 8:50am.", "No solar.", ""]);
    const bat = list => words(list.map(([m, soc, socEnd]) => ({ m, soc, socEnd })), 1440);
    checkEq("the battery only where it went higher or lower than it began and ended", [bat([[0, 50, 50], [600, 80, 80], [900, 30, 30], [1435, 60, 60]]), bat([[0, 50, 50], [1435, 60, 60]])], ["Battery highest 80% at 10am, lowest 30% at 3pm.", ""]);
    const no = await openHistory({ config: { sigenAvailable: false } });
    checkEq("a house without the inverter: no lane, no rows, no words of a battery, no door to its page", [no.has("#energy-svg"), /Battery|Solar/i.test(no.text("main")), no.of("#doors a", "href")], [false, false, ["timeline.html?view=diary"]]);
    checkEq("today's other pages", p.of("#doors a", "href"), ["timeline.html?view=diary", "energy-history.html"]);
    checkEq("a past day's go to that day, as near as they can", (await openHistory({ search: "date=2026-12-20" })).of("#doors a", "href"), ["timeline.html?view=diary&date=2026-12-20", "energy-history.html?h=168"]);
    checkEq("further back than the energy records go: no door", (await openHistory({ search: "date=2026-10-20" })).of("#doors a", "href"), ["timeline.html?view=diary&date=2026-10-20"]);
}
{
    const p = await openHistory(), say = () => p.one("#scrub").getAttribute("aria-valuetext");
    checkEq("it is a slider with a name, in the tab order, that says the time", ["role", "tabindex", "aria-label", "aria-valuemax", "aria-valuetext"].map(a => p.one("#scrub").getAttribute(a)), ["slider", "0", "Time of day", "1127", "6:47pm"]);
    for (const [k, to, what] of [["ArrowLeft", "6:42pm", "an arrow is five minutes"], ["ArrowDown", "6:37pm", "down too"], ["ArrowRight", "6:42pm", "and back"], ["PageDown", "5:42pm", "a page is an hour"], ["PageUp", "6:42pm", "and up"],
                                 ["End", "6:47pm", "End is as far as was read"], ["ArrowUp", "6:47pm", "and no further"], ["Home", "midnight", "Home is the start"]]) {
        const e = await p.key("#scrub", k); checkEq(what, [say(), e.defaultPrevented], [to, true]);
    }
    checkEq("another key is the browser's", (await p.key("#scrub", "Tab")).defaultPrevented, false);
}

{
    // The first minute after midnight: the plugin counts whole minutes, so nought of them are read.
    const soon = (d, page) => day(d, d === TODAY ? 1430 : Math.floor((page.clock.now() - at("00:00", "2026-12-23")) / MIN)), begin = at("00:00", "2026-12-23") + 30000;
    const p = await openHistory({ now: begin, day: soon });
    checkEq("half a minute into a day it is that day, with what was open already", [p.over(), p.says()[0], later(p), p.one("#parts").hidden], ["Wednesday 23 December, up to midnight", "No door or window was opened today, and one radiator heated.", "", false]);
    checkEq("and since when", [p.of(".lane .lane-n")[2], p.of("#open-doors .t-dev")[1]], ["1 already open", "Kitchen Window Open since 20 Dec"]);
    const f = await openHistory({ now: begin - 5 * MIN, day: soon });
    await f.pass(5 * MIN);
    checkEq("a page left open over midnight goes to the new day in that minute", [f.over(), /now$/.test(f.text("#now-sub")), f.live.at(-1)[1].stale], ["Wednesday 23 December, up to midnight", true, false]);
}
{
    // Times come to a tenth of a minute, so an opening of two seconds begins and ends on the same one.
    const p = await openHistory({ day: d => { const x = day(d, 1127); x.lanes[2].devices = [thing(31, "Front Door Contact Sensor", [[435, 435], [480, 482], [700.2, 700.2], [1127.4, 1127.4]]), thing(33, "Back Door", [[1127.3, 1440]])]; return x; } });
    const row = p.all("#open-doors .t-dev")[0];
    checkEq("an opening of two seconds is counted, listed and drawn alike, and none that began after the day was read", [p.says()[0], p.of(".lane .lane-n")[2], row.words, row.querySelectorAll(".seg").length],
            ["The front door was opened three times today, and two radiators heated.", "1 opened", "Front Door At 7:15am, 8am to 8:02am, at 11:40am", 3]);
    const D = p.win.TimelineViews.day, dev = { spans: Array.from({ length: 8 }, (_, i) => [60 + i * 10, 60 + i * 10]) };
    checkEq("the total has them all", [D.spansTotal(dev, 1127), D.spansWords(dev, 1127).length, D.known(dev, 1127).length], ["Eight times, under a minute in all", 8, 8]);
}
{
    const sun = first => async at => { const p = await openHistory({ search: "date=2026-12-20&at=" + at, day: d => day(d, 1440, { energy: { points: [{ m: 0, soc: 24, pv: null }, { m: 505, soc: 30, pv: first }, { m: 730, soc: 90, pv: 3100 }] } }) }); return / Solar (.*)$/.exec(p.text("#now-chips"))[1]; };
    checkEq("before the first sun of a day there is none yet, not no record", [await sun(12)("03:00"), await sun(12)("08:30")], ["none yet", "12 W"]);
    checkEq("a day whose first figure is high was not dark before it", await sun(2400)("03:00"), "not recorded");
}

console.log("\nDay: which day");
{
    const p = await openHistory({ search: "date=2026-12-20&at=07:30" });
    checkEq("an address holds a day and a moment of it", [p.asks("timelineDay"), p.text("#now-time"), p.one("#date").value], [[{ date: "2026-12-20" }], "7:30am", "2026-12-20"]);
    await p.key("#scrub", "ArrowRight"); await p.pass(500);
    checkEq("which is kept as it is moved", p.address(), "/public/dashboards/timeline.html?date=2026-12-20&at=07:35");
    await p.press("#next");
    checkEq("the day after", [p.asks("timelineDay").at(-1).date, p.over(), p.address(), p.one("#next").disabled, p.one("#today").hidden], ["2026-12-21", "Monday 21 December", "/public/dashboards/timeline.html?date=2026-12-21", false, false]);
    await p.press("#today");
    checkEq("today has a plain address, no day after it and no way to itself", [p.address(), p.one("#next").disabled, p.one("#today").hidden, p.one("#date").getAttribute("max")], ["/public/dashboards/timeline.html", true, true, TODAY]);
    await p.set("#date", "2026-06-01");
    checkEq("a day can be picked", p.asks("timelineDay").at(-1).date, "2026-06-01");
    const n = p.asked.length; await p.set("#date", "0202-06-01");
    checkEq("a year half typed is no day", p.asked.length, n);
    for (const [q, what] of [["date=2027-02-31", "a date there is not"], ["date=2026-12-23", "one that is to come"], ["date=yesterday&at=25:00", "or that is no date"]])
        checkEq(what + " is today", (await openHistory({ search: q })).asks("timelineDay"), [{ date: TODAY }]);
    for (const [d, now, dawn] of [["2026-03-29", Date.UTC(2026, 2, 30, 11), "the short day"], ["2026-10-25", Date.UTC(2026, 9, 26, 12), "the long day"]]) {
        const c = await openHistory({ now, search: "date=" + d + "&at=12:00" });
        await c.press("#prev"); const back = c.asks("timelineDay").at(-1).date; await c.press("#next"); await c.press("#next");
        checkEq(dawn + " is stepped over a day at a time", [back, c.asks("timelineDay").map(x => x.date).slice(-2)], [d.replace(/\d\d$/, x => x - 1), [d, d.replace(/\d\d$/, x => +x + 1)]]);
    }
}
{
    // A wall panel shows now, once nobody has touched it for ten minutes.
    const p = await openHistory({ search: "date=2026-12-20" });
    await p.pass(20 * MIN); checkEq("a phone stays on the day it was left on", p.over(), "Sunday 20 December");
    p.doc.documentElement.dataset.panel = "on";
    await p.key("#scrub", "ArrowLeft"); await p.pass(9 * MIN); checkEq("so does a wall panel, for nine minutes", p.over(), "Sunday 20 December");
    await p.pass(2 * MIN); check("after ten it is back on today, at the end", /^Tuesday 22 December, up to/.test(p.over()) && /now$/.test(p.text("#now-sub")), p.over());
    await p.key("#scrub", "PageDown"); const moved = p.text("#now-time"); await p.pass(11 * MIN);
    check("and a moment somebody left goes back to now", moved !== p.text("#now-time") && /now$/.test(p.text("#now-sub")), p.text("#now-time"));
}

{
    // A name is there to be pressed, and the page names one that can be: a kind that nothing was on of has none.
    const told = async over => (await openHistory({ day: d => day(d, d === TODAY ? 1127 : 1440, over) })).of(".n-after").at(-1), none = lanes => lanes.map(l => ({ ...l, devices: [] }));
    const all = day(TODAY, 1127).lanes;
    checkEq("the names are said to be there to press", await told({}), "Drag along the bars to see any moment of the day. Press a name, such as Lights, to see each one by itself.");
    checkEq("with no light on, another kind is named", await told({ lanes: all.map(l => l.key === "lights" ? { ...l, devices: [] } : l) }), "Drag along the bars to see any moment of the day. Press a name, such as Presence, to see each one by itself.");
    checkEq("with nothing on, no name is", await told({ lanes: none(all) }), "Drag along the bars to see any moment of the day.");
}

console.log("\nNights");
{
    // Large text: two figures stand side by side only while a name fits in half, and a name gives way to nothing beside it.
    check("the figures go one under another when a name does not fit in half", /\.n-figs\{[^}]*grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,max\(8\.5rem,50% - 12px\)\),1fr\)\)/.test(css) && !/n-figs \.d-kv:nth-child/.test(css));
    check("a sensor's name is not cut in two by what stands beside it", /\.n-rooms \.d-kv>span:first-child\{overflow-wrap:break-word\}/.test(css));
}
{
    const both = { snug: { "2026-12-21": night(), "2026-12-20": night({}, { occMin: 0, firstSeenMin: null }) }, bedroom: { "2026-12-21": slept(), "2026-12-20": slept({}, { outMin: 0, wakeups: 0 }) } };
    let fail = false;
    const p = await openHistory({ view: "nights", now: at("12:00"), nights: () => fail ? 500 : nights(both) });
    checkEq("at noon it opens on last night, the bedroom first", [...p.says(), p.text(".n-day")], ["Last night somebody was in the bedroom from 10:52pm to 7:14am.", "That is 8 hours 22 minutes, with two breaks. Nobody was seen for 12 minutes of it. Somebody was in the snug for 1 hour.", "Monday 21 December"]);
    checkEq("it asks for the file, and names no night", p.asked, [["presenceData", {}]]);
    checkEq("the hours watched, in words", p.of(".n-rooms header"), ["Snug 6pm to 11pm", "Bedroom 8:30pm to 8am"]);
    check("one change, not 1 changes", /Shelf 1h, 20%\s?one change, longest 40m/.test(p.text(".n-rooms")) && /three changes/.test(p.text(".n-rooms")));
    check("it does not claim the sensors agreed, only what the script looks for (F-167)", /Neither sensor dropped out for two minutes or more\./.test(p.text(".n-rooms")) && !/\bagreed/.test(p.text(".n-rooms")));
    checkEq("a night is a button that says whether it is shown", p.all(".n-night").map(b => [b.words, b.getAttribute("aria-pressed")]), [["Last night", "true"], ["Sun 20 Dec", "false"]]);
    await p.press(p.all(".n-night")[1]);
    checkEq("another night", [...p.says(), p.one(".n-prev").disabled, p.one(".n-next").disabled], ["On Sunday 20 December somebody was in the bedroom from 10:52pm to 7:14am.", "That is 8 hours 22 minutes, with no breaks.", false, false]);
    fail = true; await p.pass(2 * MIN);
    checkEq("a refresh that fails keeps the nights and says they are old", [p.says()[0].slice(0, 21), p.live.at(-1)[1].stale], ["On Sunday 20 December", true]);
    const n = p.asked.length; await p.pass(31000);
    checkEq("and is asked again in half a minute", p.asked.length, n + 1);
}
{
    const tonight = slept({ live: true, nowMin: 60, tracks: { a: [[30, 60]], b: [[30, 60]] } }, { settledMin: 30, upMin: 60, upState: "there", inBedMin: 30, outMin: 0, wakeups: 0 }, { occMin: 30, firstSeenMin: 30, pctSoFar: true });
    const p = await openHistory({ view: "nights", now: at("21:30"), nights: nights({ bedroom: { "2026-12-22": tonight, "2026-12-21": slept() } }) });
    checkEq("at half past nine it opens on tonight", p.says(), ["Tonight somebody has been in the bedroom since 9pm.", "That is 30 minutes so far, with no breaks."]);
    // The script knows when somebody was seen in the room, and not who, nor whether they slept: nor does the sentence claim it.
    const said = (time, sleep, over = {}, live = true) => openHistory({ view: "nights", now: at(time), nights: nights({ bedroom: { "2026-12-21": slept({ live, nowMin: 600 }, { settledMin: 30, wakeups: 0, outMin: 0, ...sleep }) } }, over) }).then(p => p.says());
    checkEq("in the morning, still there", await said("06:30", { upState: "there", upMin: 600, inBedMin: 570, outMin: 6, wakeups: 1 }), ["Somebody has been in the bedroom since 9pm.", "That is 9 hours 30 minutes so far, with one break."]);
    checkEq("back a moment ago: that stay is not counted yet, so it is at least", await said("06:30", { upState: "there", upMin: 600, inBedMin: 540, outMin: 0, wakeups: 0 }), ["Somebody has been in the bedroom since 9pm.", "That is at least 9 hours so far, with no breaks."]);
    checkEq("just left, and it may not be for good", await said("06:30", { upState: "wait", upMin: 590, inBedMin: 560 }), ["Last night somebody was in the bedroom from 9pm, and nobody is seen there now.", "That is 9 hours 20 minutes so far, with no breaks. It is too soon to say whether the night is over."]);
    checkEq("there past noon", await said("12:30", { upState: "noon", upMin: 930, inBedMin: 900 }, {}, false), ["Last night somebody was in the bedroom from 9pm, and was still there at noon.", "That is at least 15 hours, with no breaks."]);
    checkEq("the script has stopped: nothing is said of now", (await said("06:30", { upState: "there", upMin: 200, inBedMin: 170 }, { ageSeconds: 9 * 3600 })).map(t => t.replace(/^.*has stopped\. /, "")), ["Last night somebody was in the bedroom from 9pm.", "That is at least 2 hours 50 minutes, with no breaks."]);
    checkEq("a break after the watch is in the minutes and not in the count", (await said("12:00", { upState: "up", upMin: 720, inBedMin: 690, outMin: 5 }, {}, false))[1], "That is 11 hours 30 minutes. Nobody was seen for 5 minutes of it.");
    checkEq("a file from before 1.7 knows of no minutes", (await said("12:00", { upState: undefined, outMin: undefined, upMin: 600, inBedMin: 570, wakeups: 3 }, {}, false)), ["Last night somebody was in the bedroom from 9pm to 6:30am.", "That is 9 hours 30 minutes, with three breaks."]);
    check("nobody settled, and nothing is said of a bed", !/settled|wakeup|\bin bed\b|got up/i.test(p.text(".n-rooms") + p.says().join(" ")) && /Night began 9pm Night ended not yet How long 30m so far Breaks 0/.test(p.text(".n-rooms")), p.text(".n-rooms"));
    const quiet = await openHistory({ view: "nights", now: at("21:00"), nights: nights({ snug: { "2026-12-22": night({ live: true }, { occMin: 0, firstSeenMin: null }), "2026-12-21": night({}, { occMin: 0, firstSeenMin: null }) } }) });
    checkEq("a night with nobody in it", quiet.says(), ["Nobody has been seen yet tonight.", ""]);
    // Presence_Watch.py writes a night although no sensor has a record of it.
    const none = { occMin: 0, occPct: 0, firstSeenMin: null, lastClearMin: null, bothPresent: false, reportingCount: 0 }, gone = { stats: { a: { hasData: false }, b: { hasData: false } }, tracks: {}, both: { green: [], amber: [] }, activity: null };
    const dead = async (date, live, sum) => (await openHistory({ view: "nights", now: at("21:00"), nights: nights({ snug: { [date]: night({ ...gone, live }, { ...none, ...sum }) } }) }));
    const p0 = await dead("2026-12-22", true, {}), N = p0.win.TimelineViews._t.nightAnswer, past = (d, sum = {}) => { const a = N(nights({ snug: { [d]: night(gone, { ...none, ...sum }) } }), d, false); return [a.h1, a.line]; };
    checkEq("no sensor has reported: a silent sensor is not an empty room", [p0.says(), past("2026-12-21")[0], past("2026-12-20")[0]],
            [["No sensor has reported yet tonight.", ""], "No sensor reported last night.", "No sensor reported on Sunday 20 December."]);
    check("nor does the card say that nobody was seen", !/nobody seen|not at all/i.test(p0.text(".n-figs")) && /First seen not known Left the room not known Somebody there not known Sensors 0 of 2/.test(p0.text(".n-figs")) && !/seen by every/.test(p0.one(".n-rooms").outerHTML), p0.text(".n-figs"));
    checkEq("and no bar has the grey that stands for nobody", [p0.all(".n-rooms .t-track").length, p0.all(".n-rooms .n-blank").length, quiet.all(".n-blank").length, /\.n-blank\{background:none/.test(css)], [3, 3, 0, true]);
    const row = await openHistory({ view: "nights", now: at("12:00"), nights: nights({ snug: { "2026-12-21": night(), "2026-12-20": night(gone, none) } }) });
    checkEq("nor in the row of the last nights", row.of(".n-night .mini", "class"), ["mini", "mini n-blank"]);
    checkEq("one that is quiet and one that is dead", past("2026-12-21", { reportingCount: 1 }), ["Nobody was seen last night.", "One of two sensors reported."]);
    const some = await openHistory({ view: "nights", now: at("12:00"), nights: nights({ snug: { "2026-12-21": night({}, { reportingCount: 1 }) } }) });
    checkEq("somebody seen by the one that did", some.says(), ["Last night somebody was in the snug for 1 hour.", "One of two sensors reported."]);
    // A watch that stopped days ago has a night that was running then.
    const stopped = await openHistory({ view: "nights", now: at("21:00"), nights: nights({ snug: { "2026-12-22": night({ live: true }) } }, { ageSeconds: 3 * 86400, generatedLocal: "2026-12-19 21:00:00" }) });
    check("a night that was running when the watch stopped is told as past", /^Tonight somebody was in the snug for 1 hour\.$/.test(stopped.says()[0]) && !/has been|so far/.test(stopped.says().join(" ")), stopped.says().join(" "));
    checkEq("without a room somebody sleeps in, the room most sat in", (await openHistory({ view: "nights", now: at("12:00") })).says(), ["Last night somebody was in the snug for 1 hour.", ""]);
}
{
    const amber = Array.from({ length: 14 }, (_, i) => [10 + i * 20, 16 + i * 20]).concat([[295, 296]]);
    const drop = i => ({ startMin: amber[i][0], endMin: amber[i][1], mins: 6, dropped: "Shelf", held: "Door" });
    const p = await openHistory({ view: "nights", nights: nights({ snug: { "2026-12-21": night({ both: { green: [[0, 10]], amber }, dropouts: [drop(0), drop(1), drop(2)] }) } }) });
    check("fourteen dropouts are fourteen, and the three longest are listed (F-167)", /Fourteen times one sensor missed somebody the other could see\. The three longest:/.test(p.text(".n-rooms")) && p.all(".n-rooms .d-when li").length === 3, p.text(".n-rooms").slice(0, 400));
    checkEq("each with both names and its times", p.of(".n-rooms .d-when li")[0], "6:10pm Shelf dropped out until 6:16pm, 6 minutes, while Door still saw somebody");
    const one = await openHistory({ view: "nights", nights: nights({ snug: { "2026-12-21": night({ both: { green: [], amber: [[10, 16]] }, dropouts: [drop(0)] }) } }) });
    check("one is one", /One sensor missed somebody the other could see:/.test(one.text(".n-rooms")) && !/longest:/.test(one.text(".n-rooms")) && !/Neither/.test(one.text(".n-rooms")), one.text(".n-rooms").slice(0, 300));
}
{
    const blank = { hasData: false }, n = sids => night({ stats: { ...night().stats, ...Object.fromEntries(sids.map(x => [x, blank])) } }, { bothPresent: false, reportingCount: 2 - sids.length });
    const says = async sids => (await openHistory({ view: "nights", nights: nights({ snug: { "2026-12-21": n(sids) } }) })).text(".n-rooms").match(/[^.]*(\. )?[^.]*no data for this night yet\./)[0];
    check("a sensor that has sent nothing is named", /One of two sensors reporting\. Door has no data for this night yet\./.test(await says(["b"])), await says(["b"]));
    check("and so are both", /Shelf and Door have no data for this night yet\./.test(await says(["a", "b"])) && !/reporting/.test(await says(["a", "b"])), await says(["a", "b"]));
}
{
    const never = await openHistory({ view: "nights", nights: () => ({ ok: false, error: "presence data not built yet" }) });
    checkEq("before the first run it says what is missing", [never.over(), ...never.says(), later(never), never.one(".t-when").hidden], ["Nights", "There are no nights to show yet.", "The Presence_Watch.py script has not run.", "", true]);
    await never.pass(31000); checkEq("which is an answer, so there is no hurry to ask again", never.asked.length, 1);
    const bad = await openHistory({ view: "nights", nights: () => 500 });
    checkEq("a failure is said in words", [bad.over(), ...bad.says(), later(bad)], ["Nights", "The nights could not be read.", "The Dashboards plugin could not answer.", "d-later"]);
    checkEq("no night in the file", (await openHistory({ view: "nights", nights: nights({}, { dates: [] }) })).says(), ["There are no nights to show yet.", ""]);
}
{
    // A room that emptied while its evening is still being watched: nobody "has been" there.
    const says = async (summary, over = {}) => (await openHistory({ view: "nights", now: at("22:30"), nights: nights({ snug: { "2026-12-22": night({ live: true, nowMin: 270, ...over }, { occMin: 161, pctSoFar: true, ...summary }) } }) })).says()[0];
    checkEq("a room left since is told with the time it was", [await says({ openAtEnd: false, lastClearMin: 227 }), await says({ openAtEnd: true })],
            ["Tonight somebody was in the snug for 2 hours 41 minutes, until 9:47pm.", "Tonight somebody has been in the snug for 2 hours 41 minutes so far."]);
    const p = await openHistory({ view: "nights", now: at("22:30"), nights: nights({ snug: { "2026-12-22": night({ live: true, nowMin: 270 }, { openAtEnd: true }), "2026-12-21": night(), "2026-12-20": night() } }) });
    checkEq("in the seven rows what has not come yet is not drawn as nobody", p.all(".n-night .mini").map(m => m.querySelectorAll(".future").length), [1, 0, 0]);
    checkEq("the key stands under the first bars, once, and speaks of what is in them", [p.all(".d-legend").length, p.of(".n-seven .d-legend span")], [1, ["Somebody seen", "Not by every sensor", "Nobody seen"]]);
    const one = await openHistory({ view: "nights", nights: nights({ snug: { "2026-12-21": night() } }, { dates: ["2026-12-21"] }) });
    check("and where there are no seven rows, under the rooms", one.has(".n-seven .n-night") ? one.has(".n-seven .d-legend") : one.has(".n-rooms .d-legend"));
    const odd = await openHistory({ view: "nights", nights: { ...nights({ snug: { "2026-12-21": night() } }), rooms: { snug: { ...nights({ snug: { "2026-12-21": night() } }).rooms.snug, title: "Snug <i>&</i> Den" } } } });
    check("a room's name with a bracket in it is a name", odd.text(".n-rooms").includes("Snug <i>&</i> Den") && !odd.has(".n-rooms h2 i") && odd.says()[0].includes("<i>&</i>"), odd.says()[0]);
}
check("the page's line is amber when what stands here is old", /#ans-line\.t-old,#ans-line \.t-old\{color:var\(--warn\)\}/.test(css));
check("movement is drawn in a colour of its own, at full strength", /\.abar\{[^}]*background:var\(--c-rest\)/.test(css) && !/\.abar\{[^}]*opacity/.test(css));

{
    // Words twice as large, as a reader can set them, need twice the room, and so do the names beside the bars.
    const p = await openHistory({ view: "nights", width: 700, nights: nights({ bedroom: { "2026-12-21": slept() } }) }), usual = p.of(".n-rooms .t-marks span").length;
    p.win.getComputedStyle = () => ({ fontSize: "24px", width: "256px", getPropertyValue: () => "" });
    await p.pass(2 * MIN);          // read again: drawn again
    // Each word by its own length: "midnight" is twice "8pm". The first begins at its hour, the last ends there, and the others stand in the middle of theirs.
    const ends = p.all(".n-rooms .t-marks span").map(m => { const at = parseFloat(/left:([\d.]+)/.exec(m.getAttribute("style"))[1]), long = ({ 3: 2.1, 4: 2.7 }[m.textContent.length] || 4.1) * 24, from = at * (700 - 42 - 256) / 100 - long * (at < 3 ? 0 : at > 97 ? 1 : .5); return [from, from + long]; });
    const gaps = ends.slice(1).map((e, i) => e[0] - ends[i][1]);
    check("the hours of a night stand as far apart as their words are long", ends.length < usual && ends.length > 1 && gaps.every(g => g >= .59 * 24), [usual, ends.length, gaps.map(Math.round)].join());
    checkEq("which of the Day's hours are named goes by the size of the words too, not by pixels", css.match(/@container \(max-width:[\d.]+\w+\)\{\.t-marks/g).map(m => /[\d.]+(\w+)\)/.exec(m)[1]), ["em", "em", "em"]);
    check("no time breaks in two, and the names' column grows with the text", /\.d-when>li>:first-child,#now-time\{white-space:nowrap\}/.test(css) && /minmax\(4\.75rem,max-content\)/.test(css) && /--lab:max\(128px,8rem\)/.test(css) && /--lab:max\(88px,5\.5rem\)/.test(css));
}

console.log("\nChart");
{
    const p = await openHistory({ view: "chart", search: "device=7" });
    checkEq("the reading is the first thing said", p.says(), ["Hall Radiator is 17.5\u00b0.", "Between 16.0\u00b0 and 18.0\u00b0 in the last 24 hours. Recorded 1 hour ago."]);
    checkEq("the readings by plain names, those people chart first, and none that is words", p.of("#c-state option"), ["Temperature", "Battery", "Set to", "Hvac operation mode"]);
    check("the chart has a name for a screen reader (F-206)", /Hall Radiator, temperature, the last 24 hours/.test(p.one(".d-ch-svg").getAttribute("aria-label") + p.one(".c-chart").outerHTML.slice(0, 1200)));
    const words = await openHistory({ view: "chart", search: "device=7&state=weekday" });
    checkEq("a link to one that is words draws nothing", [...words.says(), words.reads.length, words.charts().length], ["That is recorded as words, so it cannot be drawn.", "Choose another reading.", 2, 0]);
    const last = await openHistory({ view: "chart", stored: { dashboards_charted: p.win.localStorage.getItem("dashboards_charted") } });
    checkEq("with nothing chosen it offers what was charted last on this device", [...last.says(), last.of(".c-last a", "href")], ["Choose something to chart.", "Anything the SQL Logger records, up to 30 days back.", ["timeline.html?view=chart&device=7&state=temperatureinput1"]]);
    checkEq("and at first nothing", (await openHistory({ view: "chart" })).has(".c-last section"), false);
}
{
    const says = async (lo, hi, state = "energykwhtoday") => (await openHistory({ view: "chart", search: "device=5", devices: [{ id: 5, name: "Kettle Plug", states: {} }], kept: () => ({ ok: true, states: [state], types: { [state]: "float" } }),
        history: (now, id, s, hours) => ({ ok: true, type: "float", now: now / 1000, hours, bucketSeconds: hours * 15, before: { t: now / 1000 - 90000, v: lo }, points: [{ t: now / 1000 - 7200, avg: hi, min: lo, max: hi, last: hi, lastT: now / 1000 - 7100 }] }) })).says()[0];
    checkEq("a figure that changed is never said not to have", [await says(0.01, 0.04), await says(0.001, 0.002), await says(17.01, 17.04, "temperature"), await says(3, 3)],
            ["Kettle Plug\u2019s energy today is 0.04 kWh.", "Kettle Plug\u2019s energy today is 0 kWh, and was about that throughout the last 24 hours.",
             "Kettle Plug is 17.0\u00b0, and was about that throughout the last 24 hours.", "Kettle Plug\u2019s energy today is 3 kWh, and it has not changed in the last 24 hours."]);
}
{
    // On a phone the choices fold once there is a chart, but never while the reader is using them.
    const p = await openHistory({ view: "chart", search: "device=7", width: 390 }), folded = () => p.one("#view").classList.contains("c-folded");
    checkEq("a chart that a link opened has its choices folded", folded(), true);
    await p.press(".c-change"); checkEq("Change opens them", [folded(), p.one(".c-change").getAttribute("aria-expanded")], [false, "true"]);
    await p.press(".c-cmp"); await p.press(".c-add"); await p.pass(50);
    checkEq("the answer to Compare leaves them open, and the new box is where one types", [folded(), p.doc.activeElement.id], [false, "c-xdev0"]);
    await p.set("#c-xdev0", "Hall Lamp"); await p.pass(50);
    checkEq("so does the one to a second reading", folded(), false);
    const typed = await openHistory({ view: "chart", width: 390 });
    typed.one("#c-dev").focus(); await typed.set("#c-dev", "Hall Radiator"); await typed.pass(50);
    checkEq("a device picked by hand folds them as before", typed.one("#view").classList.contains("c-folded"), true);
}
{
    // The two lines of a chart: a held value stands until the next, a reading that stops leaves a gap.
    const p = await openHistory({ view: "chart", search: "device=7&state=setpointheat" }), d = p.charts()[0].marks.at(-1);
    checkEq("what is set is square, and never cut", [d.step, d.gap], [true, Infinity]);
    const T = p.win.TimelineViews._t;
    check("a time with no record is a break", T.chartData([{ t: 0, avg: 1 }, { t: 60, avg: null }, { t: 120, avg: 2 }]).some(x => x.v == null));
    await p.press(".c-add"); await p.set("#c-xdev0", "Hall Lamp");
    checkEq("two units are two charts, over the same hours", [p.charts().length, p.charts()[0].x.from === p.charts()[1].x.from], [2, true]);
}
for (const [zone, now] of [["America/New_York", at("18:47")], ["America/New_York", Date.UTC(2026, 6, 1, 17, 47)], ["Asia/Tokyo", Date.UTC(2026, 6, 1, 17, 47)]]) {
    process.env.TZ = zone;
    const p = await openHistory({ view: "chart", search: "device=7", now, width: 1200 });
    p.one(".c-chart").rect = { left: 0, top: 0, right: 900, bottom: 300, width: 900, height: 300 };
    const marks = p.all(".d-ch-svg text").map(t => t.words).filter(w => /^(\d+(am|pm)|noon|midnight)$/.test(w));
    check(`a reader in ${zone}: the hours along the foot are the house's`, marks.includes("noon") && marks[0] === "7pm" && marks.at(-1) === "6pm", marks.join());
    process.env.TZ = "Europe/London";
}
{
    const gone = await openHistory({ view: "chart", search: "device=99" });
    checkEq("a link to a device that has gone says so", gone.says(), ["That device is not in the list.", "Choose another."]);
    let down = true;
    const p = await openHistory({ view: "chart", search: "device=7", house: { getDevices: async () => { if (down) throw new Error("HTTP 500"); return [{ id: 7, name: "Hall Radiator", states: {} }]; } } });
    checkEq("no list of devices: it says so, and that it is trying again", p.says(), ["The device list could not be read.", "The Dashboards plugin could not answer. Trying again."]);
    down = false; await p.pass(31000);
    check("the list comes: the device that was asked for is drawn", p.charts().length === 1 && p.one("#c-dev").value === "Hall Radiator");
    const lists = () => p.reads.filter(r => r[0] === "getDevices").length, n = lists();
    await p.pass(5 * MIN); checkEq("and the list is not asked for again", lists(), n);
    const empty = await openHistory({ view: "chart", search: "device=7", history: (now, id, s, h) => ({ ok: true, type: "float", now: now / 1000, hours: h, points: [] }) });
    checkEq("nothing recorded in the time", [...empty.says(), empty.charts().length], ["Nothing was recorded in the last 24 hours.", "Try a longer time.", 0]);
}
{
    // Under the shipped client, and in the plugin's own words: a stand-in can throw what the real one never does.
    const server = f => fs.readFileSync(path.join(PAGES, "..", "..", "..", "Server Plugin", f), "utf8");
    const NO_DB = /"(SQL Logger database not found[^"]*)"/.exec(server("history_db.py"))[1];
    const NEVER = /f"(no history recorded for device )\{dev_id\}"/.exec(server("history_mixin.py"))[1];
    const refuses = (status, error, only) => {
        const ctx = { console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, INDIGO_CONFIG: { apiKey: "made-up" }, location: { protocol: "http:", hostname: "house.invalid" }, document: { addEventListener() {} }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} },
            fetch: async (url, o) => { const q = JSON.parse(o.body), bad = !only || q.deviceId === only, now = at("18:47");
                const said = bad ? { ok: false, error } : q.action === "states" ? { ok: true, states: ["temperature"], types: {} } : { ...series(now, 10, "temperature"), ok: true };
                return { ok: !bad, status: bad ? status : 200, headers: { get: () => "application/json" }, clone() { return this; }, json: async () => said }; } };
        ctx.window = ctx; vm.createContext(ctx);
        const api = vm.runInContext(read("dashboard.js") + "\nnew IndigoAPI()", ctx);
        return { getHistoryStates: (...a) => api.getHistoryStates(...a), getHistory: (...a) => api.getHistory(...a) };
    };
    for (const [what, status, error, words] of [
        ["a house with no SQL Logger is told what a chart needs", 400, NO_DB, "Nothing can be shown of the past. Indigo\u2019s SQL Logger is not recording. It comes with Indigo; turn it on in the Plugins menu."],
        ["a device with nothing recorded says that", 400, NEVER + 7, "Nothing is recorded for that device. The SQL Logger may leave it out."],
        ["a fault is not taken for nothing recorded", 500, "database is locked", "The history could not be read. The Dashboards plugin could not answer."],
        ["nor is a database that is somewhere else and does not answer", 400, "psql was not found", "The history could not be read. The Dashboards plugin could not answer."]])
        checkEq(what, (await openHistory({ view: "chart", search: "device=7", house: refuses(status, error) })).says().join(" "), words);
    for (const [status, error, words] of [[400, NEVER + 8, "Nothing recorded"], [500, "database is locked", "No answer"]]) {
        const p = await openHistory({ view: "chart", search: "device=10", house: refuses(status, error, 8) });
        await p.press(".c-add"); await p.set("#c-xdev0", "Hall Lamp"); await p.pass(1);
        checkEq(`a second reading that gets "${error}" says "${words}"`, p.of("#c-xstate0 option"), [words]);
    }
}
{
    const box = (over = {}) => openHistory({ view: "chart", search: "device=5", devices: [{ id: 5, name: "SunBox Inverter", states: {} }], kept: () => ({ ok: true, states: ["batterysoc"], types: { batterysoc: "float" } }),
        history: (now, id, s, hours) => ({ ok: true, type: "float", now: now / 1000, hours, bucketSeconds: hours * 15, before: null, points: (over.points || [[30.6, 30.6, 30.6], [72.4, 72.4, 72.4]]).map(([avg, min, max], i, all) => ({ t: now / 1000 - (all.length - i) * 3600, avg, min, max, last: avg, lastT: now / 1000 - (all.length - i) * 3600 + 100 })) }) });
    const flat = await box(), key = p => p.of(".d-ch-key span");
    check("a maker's name keeps its capitals, and a percentage has no tenths", /^SunBox Inverter\u2019s .+ is 72%\.$/.test(flat.says()[0]) && /^Between 31% and 72% in the last 24 hours\./.test(flat.says()[1]), flat.says().join(" "));
    checkEq("the key does not speak of a band that is no taller than its line", [key(await box({ points: [[30, 29.9, 30.1], [72, 71.9, 72.1]] })).includes("Lowest to highest"), key(await box({ points: [[30, 20, 40], [72, 60, 80]] })).includes("Lowest to highest"), key(await box({ points: Array.from({ length: 12 }, (_, i) => (i === 1 ? [50, 30, 72] : [30, 30, 30.1])) })).includes("Lowest to highest")], [false, true, false]);
    // A battery that charges: each slot's lowest and highest are as far apart as the climb itself, so the band lies along the line and under it.
    const climbs = Array.from({ length: 120 }, (_, i) => { const v = 20 + 80 * i / 119; return [v, v - .34, v + .34]; }), swings = Array.from({ length: 120 }, (_, i) => [50 + 10 * Math.sin(i / 9), 40, 62]);
    checkEq("nor of one that lies under a line as it climbs, but it does of a real spread", [key(await box({ points: climbs })).includes("Lowest to highest"), key(await box({ points: swings })).includes("Lowest to highest")], [false, true]);
    const seen = flat.win.TimelineViews._t.bandSeen, steep = Array.from({ length: 24 }, (_, i) => ({ at: i, v: i * 4, low: i * 4 - 1, high: i * 4 + 1 })), level = steep.map(p => ({ ...p, v: 48, low: 47, high: 49 }));
    checkEq("the same band shows beside a level line and not beside a steep one", [seen(steep, 300, 300), seen([...level.slice(1), { at: 24, v: 48, low: 0, high: 100 }], 300, 300)], [false, true]);
    const door = await openHistory({ view: "chart", search: "device=6", devices: [{ id: 6, name: "Garage Door", deviceTypeId: "garageDoor", states: {} }], kept: () => ({ ok: true, states: ["doorstate", "doorstate_open"], types: { doorstate: "text", doorstate_open: "bool" } }),
        history: (now, id, s, hours) => series(now, 8, "onoffstate", hours) });
    checkEq("a garage door is charted as open or shut", [door.of("#c-state option")[0], /^Garage Door was open once/.test(door.says()[0])], ["Open or shut", true]);
}
{
    // Left open: it is read again every five minutes, and when it is looked at again (it said "Recorded 8 minutes ago" for ever).
    const look = (p, on) => { p.doc.hidden = !on; p.doc.fire(p.doc, "visibilitychange"); };
    let fail = null, asked = 0, slow = null;
    const temps = (now, id, s, h, most, off = 0) => { const r = series(now, id, s, h, most, off), warm = 17.5 - Math.floor((now - at("18:47")) / 3600000);
        r.before = { t: r.now - 90000, v: 12 }; r.points = [{ t: r.now - 7200, avg: 17, min: 12, max: 18, last: warm, lastT: r.now - 480 }]; return r; };
    const open = (over = {}) => { fail = null; asked = 0; slow = null; return openHistory({ view: "chart", search: "device=7", history: async (...a) => { asked += 1; if (slow) await slow; if (fail && fail(...a)) throw fail(...a); return temps(...a); }, ...over }); };
    const p = await open(), reads = () => p.reads.filter(r => r[0] === "getHistory"), drew = () => p.charts()[0].x.to;
    checkEq("a chart when it is opened", [...p.says(), p.live.at(-1)[1].stale], ["Hall Radiator is 17.5\u00b0.", "Between 12.0\u00b0 and 18.0\u00b0 in the last 24 hours. Recorded 8 minutes ago.", false]);
    await p.press('.ranges [data-h="6"]'); await p.pass(50);
    const kept = p.address(), first = reads().length, to = drew();
    await p.pass(3 * 60 * MIN);
    checkEq("three hours on it says the figure of now, and charts up to now", [p.says()[0], drew() - to > 10000, reads().length - first], ["Hall Radiator is 14.5\u00b0.", true, 36]);
    checkEq("over the span that was chosen, of the reading that was chosen, and the address is not touched", [[...new Set(reads().slice(first).map(r => r.slice(1, 4).join()))], p.one('.ranges [aria-pressed="true"]').words, p.address()], [["7,temperatureinput1,6"], "6 hours", kept]);
    look(p, false); const away = reads().length; await p.pass(12 * 60 * MIN);
    checkEq("nobody looks: nothing is asked", reads().length, away);
    look(p, true); await p.pass(50);
    checkEq("looked at again, it is read at once", [reads().length - away, p.says()[0]], [1, "Hall Radiator is 2.5\u00b0."]);
    look(p, false); look(p, true); await p.pass(50);
    checkEq("but not twice in a minute", reads().length - away, 1);

    // A later reading that does not come.
    const q = await open(), chart = q.one(".c-chart"), was = q.charts()[0].marks.at(-1).data;
    fail = () => new Error("HTTP 503"); await q.pass(5 * MIN);
    checkEq("one that fails keeps the chart, and says what it is a chart of", [q.one(".c-chart") === chart, q.charts()[0].marks.at(-1).data === was, ...q.says(), q.one("#ans-line").className],
            [true, true, "Hall Radiator was 17.5\u00b0.", "Read at 6:47pm, and not since. The Dashboards plugin could not answer. Between 12.0\u00b0 and 18.0\u00b0 in the 24 hours to 6:47pm. Recorded at 6:39pm.", "t-old"]);
    checkEq("and the frame says of when it is", [q.live.at(-1)[1].at, q.live.at(-1)[1].stale], [at("18:47"), true]);
    checkEq("the span, the device and the reading are as they were chosen, and there is something to save", [q.one('.ranges [aria-pressed="true"]').words, q.one("#c-dev").value, q.one("#c-state").value, q.one(".c-dl").disabled], ["24 hours", "Hall Radiator", "temperatureinput1", false]);
    const tries = asked; fail = null; await q.pass(31000);
    checkEq("it is asked again in half a minute, and is of now again", [asked - tries, q.says()[0], q.live.at(-1)[1].stale, q.one("#ans-line").className], [1, "Hall Radiator is 17.5\u00b0.", false, ""]);
    const lamp = await open({ search: "device=8", history: async (...a) => { if (fail) throw new Error("HTTP 503"); return series(...a); } });
    fail = () => 1; await lamp.pass(5 * MIN);
    check("a switch is told as past too", /in the 24 hours to 6:47pm\.$/.test(lamp.says()[0]) && / Then off, recorded at 5:47pm\.$/.test(lamp.says()[1]) && !/\bNow\b|\bago\b/.test(lamp.says().join(" ")), lamp.says().join(" "));

    // Two readings and the day before: half of it is no newer chart.
    const two = await open(); await two.press(".c-cmp"); await two.press(".c-add"); await two.set("#c-xdev0", "Loft"); await two.pass(50);
    const lines = () => two.charts().map(c => c.marks.length).join(), had = lines(), figs = two.text(".c-figs");
    fail = (now, id) => id === 10 && new Error("HTTP 503"); await two.pass(5 * MIN);
    checkEq("one of two that fails keeps them both", [lines(), /^Read at 6:47pm, and not since\. Loft\u2019s temperature could not be read\./.test(two.says()[1]), two.one("#c-xdev0").value], [had, true, "Loft"]);
    fail = null; await two.pass(31000);
    checkEq("and when it comes both are there, with their lines", [lines(), two.text(".c-figs").length > 0, figs.length > 0, two.one(".c-cmp").getAttribute("aria-pressed")], [had, true, true, "true"]);

    // What the reader is doing.
    const r = await open({ width: 390 }); await r.press(".c-change"); r.one("#c-dev").focus();
    await r.pass(5 * MIN);
    checkEq("a reading that comes by itself folds nothing, and takes no focus", [r.one("#view").classList.contains("c-folded"), r.doc.activeElement.id], [false, "c-dev"]);
    let go; slow = new Promise(ok => { go = ok; });
    await r.pass(5 * MIN); slow = null;                       // one by itself is on its way
    await r.press('.ranges [data-h="168"]'); await r.pass(50);
    go(); await r.pass(50);
    checkEq("a span chosen meanwhile is not drawn over", [r.one('.ranges [aria-pressed="true"]').words, /last 7 days/.test(r.says()[1])], ["7 days", true]);
    slow = new Promise(ok => { go = ok; }); const before = asked;
    await r.press('.ranges [data-h="720"]'); await r.pass(6 * MIN);
    checkEq("nor does one start while the reader waits for theirs", asked - before, 1);
    slow = null; go(); await r.pass(50);
    check("which is drawn when it comes", /last 30 days/.test(r.says()[1]), r.says()[1]);

    // One of the reader's own that fails is tried again, for what they chose.
    fail = () => new Error("HTTP 503"); await r.press('.ranges [data-h="6"]'); await r.pass(50);
    checkEq("a span that could not be read says so", [r.says()[0], r.charts().length], ["The history could not be read.", 0]);
    fail = null; await r.pass(31000);
    checkEq("and comes by itself, for the span that was chosen", [/last 6 hours/.test(r.says()[1]), r.one('.ranges [aria-pressed="true"]').words], [true, "6 hours"]);
    let states = Object.assign(new Error("HTTP 503"), { status: 503 });
    const s = await open({ search: "device=7&state=setpointheat", kept: () => { if (states) throw states; return { ok: true, states: ["temperatureinput1", "setpointheat"], types: { temperatureinput1: "float", setpointheat: "float" } }; } });
    checkEq("a list of readings that did not come says so", s.says()[0], "The history could not be read.");
    states = null; await s.pass(31000);
    checkEq("and when it comes the reading of the link is drawn", [s.one("#c-state").value, s.charts().length], ["setpointheat", 1]);
    const none = await open({ kept: () => { throw Object.assign(new Error("no history recorded for device 7"), { status: 400 }); } }), n = none.reads.length;
    await none.pass(10 * MIN);
    checkEq("a device with nothing recorded is not asked for over and over", none.reads.length, n);
}
{
    // A key that is refused three times running leads to pairing, as on every other page. One refusal does not.
    const no = () => Object.assign(new Error("HTTP 401"), { status: 401, auth: true });
    for (const [view, of] of [["", "day"], ["nights", "nights"], ["diary", "diary"]]) {
        let bad = 401;
        const make = { day: d => bad || day(d, 1127), nights: () => bad || nights({ snug: { "2026-12-21": night() } }), diary: () => bad || { ok: true, diary: [], diaryFrom: "" } }[of];
        const p = await openHistory({ view, [of]: make });
        const once = p.went; await p.pass(31000); const twice = p.went; await p.pass(31000);
        checkEq(`${of}: the third refusal leads to pairing`, [once, twice, p.went], ["", "", "index.html"]);
        const q = await openHistory({ view, [of]: make });
        await q.pass(31000); bad = 0; await q.pass(31000); bad = 401; await q.pass(of === "day" ? 5 * MIN : 31000);
        checkEq(`${of}: two and then an answer do not`, q.went, "");
        bad = { httpStatus: 403, ok: false, reason: "reflector_blocked" };
        const away = await openHistory({ view, [of]: make }); await away.pass(10 * MIN);
        checkEq(`${of}: that it is shown only at home is no refusal of the key`, [away.went, away.has("#dash-refusal"), /only at home/.test(away.says().join(" "))], ["", false, true]);
    }
    const p = await openHistory({ view: "chart", search: "device=7", history: () => { throw no(); } });
    checkEq("chart: the first refusal says so", [p.went, /refused this device/.test(p.says()[1])], ["", true]);
    await p.pass(31000); await p.pass(31000);
    checkEq("chart: the third leads to pairing", p.went, "index.html");
}
{
    // At New Year a day of the week has no year after it.
    const NY = "2027-01-01", old = await openHistory({ now: at("00:10", NY), day: d => day(d, 10, { historyAgeSeconds: 3 * 86400 }) });
    checkEq("ten minutes into the new year: since Tuesday, and not since Tuesday 2026", old.says()[0], "Nothing has been recorded since Tuesday.");
    const open = await openHistory({ now: at("00:10", NY), day: d => { const x = day(d, 10); x.lanes[2].devices = [thing(32, "Kitchen Window", [[0, 1440]], { onSince: at("09:00", "2026-12-29") / 1000 })]; return x; } });
    check("nor of a window that has been open since then", /has been open since Tuesday\.$/.test(open.says()[1]), open.says().join(" "));
    checkEq("a date has its year", (await openHistory({ now: at("00:10", NY), search: "date=2026-12-30" })).over(), "Wednesday 30 December 2026");
}
{
    const soc = (points, builtMin = 1127) => ({ day: d => day(d, d === TODAY ? builtMin : 1440, { energy: { points: points.map(([m, v]) => ({ m, soc: v, socEnd: v, pv: null })) } }) });
    const battery = async (points, search) => /The battery [^.]*\./.exec((await openHistory({ ...soc(points), search })).says()[1])[0];
    checkEq("a battery that did not move has stood", [await battery([[0, 24], [600, 24.3], [1120, 23.8]]), await battery([[0, 24], [600, 24]], "date=2026-12-20")], ["The battery has stood at 24%.", "The battery stood at 24% all day."]);
    checkEq("and one that went and came back began and stands there again", await battery([[0, 24], [600, 80], [1120, 24]]), "The battery began at 24%, and stands there again.");
}
{
    // A night that is still running is tonight after midnight too, and is last night once it is morning.
    const running = min => nights({ bedroom: { "2026-12-21": slept({ live: true, nowMin: min, sleep: { settledMin: null, upMin: null, upState: "", inBedMin: 20, outMin: 0, wakeups: 0 } }, {}, { pctSoFar: true }), "2026-12-20": slept() } });
    const open = (time, min, over = {}) => openHistory({ view: "nights", now: at(time), nights: { ...running(min), ...over } });
    const first = p => [/^\S+( night)?/.exec(p.says()[0])[0], p.text('.n-seven [data-date="2026-12-21"] .t-lab')];
    checkEq("half past midnight and half past two: tonight, in the sentence and in its row", [first(await open("00:30", 240)), first(await open("02:30", 360))], [["Tonight", "Tonight"], ["Tonight", "Tonight"]]);
    checkEq("half past six: last night", first(await open("06:30", 600)), ["Last night", "Last night"]);
    check("one that the script stopped watching is not tonight", !/^Tonight/.test((await open("00:30", 240, { ageSeconds: 9 * 3600 })).says()[0]));
}
{
    // Left open over midnight, yesterday is no longer yesterday, and nothing is read for that.
    for (const [view, of, what] of [["", "day", "timelineDay"], ["diary", "diary", "activityFeed"]]) {
        const p = await openHistory({ view, search: "date=2026-12-21", now: at("23:50"), diary: () => ({ ok: true, diaryFrom: "", diary: [line("16:42", "Front Lock Events (Lock Plugin): unlocked by hand")] }) });
        const eve = p.says()[0], asked = p.asks(what).length;
        await p.pass(20 * MIN);
        checkEq(`${of}: the date is given once it is two days back`, [/yesterday/.test(eve), /yesterday/.test(p.says()[0]), /on Monday 21 December/.test(p.says()[0]), p.asks(what).length], [true, false, true, asked]);
    }
}
checkEq("how far back is the shared switcher", (await openHistory({ view: "chart" })).all(".ranges button").map(b => [b.words, b.getAttribute("data-h"), b.getAttribute("aria-pressed")]), [["6 hours", "6", "false"], ["24 hours", "24", "true"], ["7 days", "168", "false"], ["30 days", "720", "false"]]);

console.log("\nDiary");
{
    const lines = [line("18:51", "Started plugin \"Room Lamps 2.1.0\"", { src: "Application", cat: "system" }), line("16:42", "Front Lock Events (Lock Plugin) [Node: 44]: unlocked by hand at 4:42pm."),
                   line("16:30", "Front Lock Events (Lock Plugin): unlocked with the keypad at 4:29pm.", { count: 2 }), line("13:00", "The garage door has opened", { src: "Garage Script" }), line("9:00", "Started plugin \"Hall Lamps 1.0.0\"", { src: "Application", cat: "system" })];
    let fail = false, said = { ok: true, diary: lines };
    const p = await openHistory({ view: "diary", diary: () => fail ? 500 : said });
    checkEq("the lock first, then the garage door", [p.over(), ...p.says()], ["Tuesday 22 December", "The front lock was unlocked three times today, last at 4:42pm.", "The garage door was opened once, at 1pm."]);
    checkEq("the time is not said twice when it is the row's own, and nor is the plugin that has the lock", p.of(".d-body>.d-when li"), ["4:42pm Front lock unlocked by hand", "4:30pm Front lock unlocked with the keypad at 4:29pm, twice", "1pm The garage door has opened"]);
    check("no node number (F-145)", !/Node/.test(p.text("#view")));
    checkEq("plugins starting are counted, in a fold of their own", [p.text(".d-body summary"), p.one(".d-body details").open], ["Two plugins were started", false]);
    checkEq("today is asked for without a date", p.asked, [["activityFeed", {}]]);
    await p.pass(31000); checkEq("every half minute", p.asked.length, 2);
    fail = true; await p.pass(30000);
    checkEq("a refresh that fails keeps the lines and says they are old", [p.all(".d-body>.d-when li").length, p.live.at(-1)[1].stale], [3, true]);
    fail = false; said = { ok: true, diary: lines.concat(line("8:00", "Front Lock Events (Lock Plugin): jammed", { level: "error" }), line("7:00", "Leak under the sink", { src: "Leak Script", cat: "safety", level: "error" })), diaryFrom: "06:20" };
    await p.pass(30000);
    checkEq("what is wrong leads", p.says(), ["The front lock jammed at 8am.", "One more line like it below. The front lock has been unlocked three times since 6:20am, last at 4:42pm."]);
    check("and it says how far back it goes (F-165)", /This list goes back to 6:20am\.$/.test(p.text(".d-body")), p.text(".d-body"));
}
{
    const says = async (...rows) => (await openHistory({ view: "diary", diary: () => ({ ok: true, diaryFrom: "", diary: rows }) })).says();
    const safe = (msg, level = "info", src = "Leak Watch") => line("11:41", msg, { cat: "safety", src, level });
    for (const quiet of ["Water Leak Monitor started, watching 1 leak sensor", "Water Leak Monitor stopped", "Alert email: someone@example.com", "Kitchen leak sensor: leak cleared", "Kitchen Sink Leak Sensor", "No leak was detected",
                         "Pushover notification was sent successfully, title: Leak detected, body: The kitchen leak sensor detected water", "sending email 'Leak detected, pump failed' to someone@example.com using a mail server", "Hub restarted after the power cut at 11:02am"])
        checkEq(`"${quiet.slice(0, 48)}" is a line like any other`, await says(safe(quiet)), ["Nothing of note today.", ""]);
    checkEq("nor does a message lead at a higher level, or a leak that cleared", [await says(safe("Alert email: someone@example.com", "error")), await says(safe("Kitchen: leak cleared", "warn"))].map(a => a[0]), ["Nothing of note today.", "Nothing of note today."]);
    for (const [msg, level, head] of [["Kitchen leak sensor: leak detected", "info", "Kitchen leak sensor: leak detected at 11:41am."], ["Smoke alarm in the hall triggered", "info", "Smoke alarm in the hall triggered at 11:41am."], ["Hall sensor detected water", "info", "Hall sensor detected water at 11:41am."],
                                      ["The leak sensor is not answering", "warn", "The leak sensor is not answering at 11:41am."], ["Leak sensor under the sink is not answering (hub down) \u2014 a leak cannot be seen until it is back", "warn", "Leak sensor under the sink is not answering at 11:41am."], ["Leak alarm: the email could not be sent to someone@example.com", "error", "Leak alarm: the email could not be sent at 11:41am."]])
        checkEq(`"${msg.slice(0, 40)}" leads, and never with an address`, (await says(safe(msg, level)))[0], head);
    // What counts is what the plugin says each row is; the page's own rule is for a plugin that does not say it.
    const said = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "lib", "diary_lines.json"), "utf8")), V = (await openHistory({ view: "diary" })).win.TimelineViews._t;
    checkEq("the page's rule and the plugin's say the same of the same lines", said.map(x => [x.msg, V.diaryDone({ cat: "lock", src: x.src, msg: x.msg }) || "none"]), said.map(x => [x.msg, x.done]));
    checkEq("and the plugin's word is taken before the page's", [V.diaryDone({ cat: "lock", msg: "Door unlocked by hand", done: "none" }), V.diaryDone({ cat: "lock", msg: "Something new", done: "unlock" })], ["", "unlock"]);
    const doors = ["Garage door is open", "Garage door has been open for 15 minutes.", "Garage door has been open for 30 minutes."].map(m => line("9:15", "Garage Door: " + m, { src: "Garage Doors" }));
    checkEq("a garage door that was open for a while was opened once", (await says(...doors))[0], "The garage door was opened once today, at 9:15am.");
    const lock = (time, msg, over) => line(time, "Front Door Lock Events (Lock Plugin): " + msg, over), jam = lock("14:12", "jammed", { level: "warn" });
    checkEq("a lock that jammed and has locked since is told so", [(await says(lock("14:20", "locked by hand"), jam))[0], (await says(lock("14:20", "relocked itself"), jam))[0], (await says(lock("14:20", "unlocked by hand"), jam))[0], (await says(jam, lock("14:00", "locked by hand")))[0], (await says(line("14:20", "Back Door Lock Events (Lock Plugin): locked by hand"), jam))[0]],
            ["The front door lock jammed at 2:12pm. It has locked since.", "The front door lock jammed at 2:12pm. It has locked since.", "The front door lock jammed at 2:12pm.", "The front door lock jammed at 2:12pm.", "The front door lock jammed at 2:12pm."]);
    checkEq("what is still wrong goes before what is over", (await says(lock("14:20", "locked by hand"), jam, safe("Kitchen leak sensor: leak detected")))[0], "Kitchen leak sensor: leak detected at 11:41am.");
    checkEq("on a day gone by it is told as past", (await openHistory({ view: "diary", search: "date=2026-12-20", diary: () => ({ ok: true, diaryFrom: "", diary: [lock("14:20", "locked by hand"), jam] }) })).says()[0], "The front door lock jammed at 2:12pm. It locked after that.");
    checkEq("an unlocking has an open padlock", ["unlocked by hand", "locked by hand", "jammed"].map(m => V.diaryIcon(lock("9:00", m))), ["unlock", "lock", "lock"]);
    const starts = async (...names) => (await openHistory({ view: "diary", diary: () => ({ ok: true, diaryFrom: "", diary: names.map((n, i) => line(String(20 - i) + ":00", `Started plugin "${n}"`, { cat: "system" })) }) })).text(".d-body summary");
    checkEq("a plugin started again, or in a new version, is the same plugin", [await starts("Room Lamps 2.1.1", "Hall Lamps 3.0.0", "Room Lamps 2.1.0", "Room Lamps 2.1.0"), await starts("Room Lamps 2.1.1", "Room Lamps 2.1.0"), await starts("Room Lamps 2.1.0")],
            ["Two plugins were started, four times in all", "One plugin was started twice", "One plugin was started"]);
    const note = "this is the first message of its kind seen from this lock. It has not been proven on a real lock, so check that the wording above is right, and " + "x".repeat(60) + " please tell the maker of the plu\u2026";
    const long = await openHistory({ view: "diary", diary: () => ({ ok: true, diaryFrom: "", diary: [lock("14:12", note), line("9:00", "Garage hub (192.0.2.17): power cut asked for at the switch", { cat: "safety", src: "Hub Watch" })] }) });
    checkEq("a long note says its first sentence, and the rest is in a fold", [long.one(".d-when li .t-said>span").firstChild.textContent, long.one(".t-note").open, /of the\u2026$/.test(long.text(".t-note p"))], ["Front Door Lock: this is the first message of its kind seen from this lock.", false, true]);
    check("a fold that was opened stays open", await (async () => { const n = long.one(".t-note"); n.setAttribute("open", ""); n.doc.fire(n, "toggle", { bubbles: false }); await long.pass(31000); return long.one(".t-note").open; })());
    checkEq("one sentence stays whole, however long, and so does a short line of two", [V.noteParts("a".repeat(150) + " (b) c"), V.noteParts("The hub is away. It will be back.")].map(x => x[1]), ["", ""]);
    check("no address of the network", long.text(".d-body").includes("Garage hub: power cut asked for"), long.text(".d-body"));
    const nodes = await openHistory({ view: "diary", diary: () => ({ ok: true, diaryFrom: "", diary: [line("10:41", "Status: Door unlocked manually [Node: 12]"), line("9:00", "Status: Door unlocked by Indigo [Node: 12]"), line("8:00", "Status: Door is unlocked [Node: 12]"), line("7:00", "Code 3 will work while the door is unlocked"), line("6:00", "Latch open, Bolt unlocked, Door open [Node: 12]")] }) });
    checkEq("Status is no door's name, and an answer is no unlocking", [nodes.says()[0], nodes.of(".d-body>.d-when li")[0]], ["A lock was unlocked twice today, last at 10:41am.", "10:41am Door unlocked manually"]);
    checkEq("a jam of a lock with no name", (await says(line("10:41", "Status: Deadbolt jammed on door [Node: 12]")))[0], "A door\u2019s lock jammed at 10:41am.");
}
{
    const p = await openHistory({ view: "diary", search: "date=2026-12-20", diary: () => ({ ok: true, diary: [], diaryFrom: "" }) });
    checkEq("a past day is asked for by its date", [p.asked, p.over(), p.says()[0], p.live.at(-1)[1]], [[["activityFeed", { date: "2026-12-20" }]], "Sunday 20 December", "Nothing of note on Sunday 20 December.", null]);
    await p.pass(5 * MIN); checkEq("and only once", p.asked.length, 1);
    await p.press("#prev"); checkEq("the day before", [p.asked.at(-1)[1], p.address()], [{ date: "2026-12-19" }, "/public/dashboards/timeline.html?view=diary&date=2026-12-19"]);
    const old = await openHistory({ view: "diary", search: "date=2026-01-20", diary: () => ({ httpStatus: 400, ok: false, error: "no log is kept for that day" }) });
    checkEq("a day whose log has gone says so in the plugin's words", [...old.says(), later(old)], ["No log is kept for that day.", "", ""]);
    const none = await openHistory({ view: "diary" }), since = await openHistory({ view: "diary", diary: () => ({ ok: true, diary: [], diaryFrom: "18:21" }) });
    checkEq("nothing to list says over what time", [none.says()[0], since.says()[0]], ["Nothing of note today.", "Nothing of note since 6:21pm."]);
    // How far back is a time of today, or a day and a time: "since Mon 9:10pm, last on Mon at" is nobody's English.
    const from = async (diaryFrom, rows, search = "") => { const q = await openHistory({ view: "diary", search, diary: () => ({ ok: true, diaryFrom, diary: rows }) }); return [q.says()[0], q.of(".d-body p").at(-1)]; };
    const opened = time => line(time, "Front Lock Events (Lock Plugin): unlocked by hand"), other = line("9:00", "The hub is back");
    checkEq("from before midnight, nothing used", await from("Mon 21:10", [other]), ["Nothing has been unlocked or opened since 9:10pm on Monday.", "This list goes back to 9:10pm on Monday."]);
    checkEq("from before midnight, last used then", (await from("Mon 21:10", [opened("Mon 22:05")]))[0], "The front lock has been unlocked once since 9:10pm on Monday, at 10:05pm on Monday.");
    checkEq("a day gone by is told as past", [(await from("14:10", [other], "date=2026-12-20"))[0], (await from("14:10", [opened("16:42")], "date=2026-12-20"))[0]], ["Nothing was unlocked or opened after 2:10pm that day.", "The front lock was unlocked once after 2:10pm that day, at 4:42pm."]);
    const bad = await openHistory({ view: "diary", diary: () => new TypeError("Failed to fetch") });
    checkEq("a first one that fails says why", [...bad.says(), later(bad)], ["The diary could not be read.", "There is no answer from the house.", "d-later"]);
}
{
    // Midnight: a screen left on today's Diary goes on with the new day.
    const p = await openHistory({ view: "diary", now: at("23:59"), diary: (d, page) => ({ ok: true, diaryFrom: "", diary: page.clock.now() < at("00:00", "2026-12-23") ? [line("23:10", "Front Lock Events (Lock Plugin): unlocked by hand")] : [] }) });
    const eve = [p.over(), p.all(".d-body li").length];
    await p.pass(2 * MIN);
    checkEq("at midnight the Diary goes on with the new day", [eve, p.over(), p.says()[0], p.all(".d-body li").length], [["Tuesday 22 December", 1], "Wednesday 23 December", "Nothing of note today.", 0]);
    // An answer that comes after another day was chosen says nothing.
    let go;
    const slow = await openHistory({ view: "diary", diary: d => (d ? { ok: true, diaryFrom: "", diary: [] } : new Promise(ok => { go = ok; })) });
    await slow.press("#prev");
    const said = slow.says()[0];
    go({ ok: true, diaryFrom: "", diary: [line("9:00", "Front Lock Events (Lock Plugin): unlocked by hand")] }); await slow.pass(1);
    checkEq("a late answer does not paint over a day chosen since", [slow.says()[0], slow.all(".d-body li").length], [said, 0]);
}

console.log("\nthe old addresses");
for (const [name, to, words] of [["activity", "timeline.html?view=diary", "History"], ["presence", "timeline.html?view=nights", "History"], ["history", "timeline.html?view=chart", "History"],
                                 ["carbon", "energy.html", "Energy"], ["laundry", "energy.html", "Energy"]]) {
    const old = fs.readFileSync(path.join(PAGES, name + ".html"), "utf8");
    check(`${name}.html goes to ${to}, and says so in the menu's words`, old.includes(`location.replace("${to}"`) && old.includes(`url=${to}">`) && old.includes(`<a href="${to}">${words}</a>.</p>`));
    check(`${name}.html is not a white page in the dark, nor a tiny one on a phone`, /<meta name="color-scheme" content="light dark">/.test(old) && /<meta name="viewport" content="width=device-width/.test(old));
}

done();
