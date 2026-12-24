// Filename:    test_trips_view.mjs
// Description: The words and the list of the Trips page (trips-view.js,
//              3.111.0) on made-up trips: the sentence for a trip, a day away
//              and a long way with nothing heard; the stops; words that are
//              missing or of the wrong kind; a journey as one row and what it is
//              called; the week; and what a new answer does to what is there.
//              The page itself is test_trips_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_trips_view.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq as eq, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read("trips-view.js"), ctx);
const V = ctx.window.TripsView;

const TODAY = "2026-12-24";                            // a Thursday
const H = (text, time) => ({ mark: "H", text, time }), at = (n, text, time) => ({ mark: String(n), text, time }), end = (text, time) => ({ mark: "", text, time });
let minute = 0;
const row = (id, words = {}) => ({ id, when: Date.parse(id.slice(0, 10) + "T12:00:00Z") / 1000 + minute++, big: "/trip/big/x", phone: "", small: "",
    words: words && { version: 1, name: "Alex", kind: "trip", day: "", from: "10:47am", to: "12:52pm", zone: "", miles: 18, ended: "home", title: "", lines: [], ...words } });
const one = (id, words) => V.read([row(id, words)])[0];
const line = t => V.under(t, TODAY).map(p => (p.b ? "*" + p.t + "*" : p.t)).join("");
const says = (id, words, today = TODAY) => V.headline(one(id, words), today);
const HOME = (stops, from = "10:47am", to = "12:52pm") => [H("Left home", from), ...stops.map((s, i) => at(i + 1, ...s)), H("Back home", to)];

console.log("a trip from home and back");
const COAST = { title: "Harbourton and Ashby Cross", lines: HOME([["Harbourton", "11:07am to 12:10pm"], ["Ashby Cross", "12:15pm to 12:35pm"]]) };
eq("how long, when and how far", says("2026-12-24 10.47 to 12.52", COAST), "Out for two hours this morning, about 18 miles.");
eq("yesterday", says("2026-12-23 10.47 to 12.52", COAST), "Out for two hours yesterday morning, about 18 miles.");
eq("this week by its day", says("2026-12-18 14.10 to 16.40", { ...COAST, from: "2:10pm", to: "4:40pm" }), "Out for two and a half hours on Friday afternoon, about 18 miles.");
eq("before that by its date", says("2026-12-17 10.47 to 12.52", COAST), "Out for two hours on Thursday 17 December, about 18 miles.");
eq("another year with its year", says("2025-12-17 10.47 to 12.52", COAST), "Out for two hours on Wednesday 17 December 2025, about 18 miles.");
eq("before 5am is not called the night", says("2026-12-24 04.10 to 04.40", { lines: HOME([]), from: "4:10am", to: "4:40am", miles: 1 }), "Out for 30 minutes early this morning, about 1 mile.");
eq("out all day is not out this morning", says("2026-12-23 08.02 to 18.52", { ...COAST, from: "8:02am", to: "6:52pm" }), "Out for eleven hours yesterday, about 18 miles.");
eq("nor is five hours, to the minute", says("2026-12-23 09.00 to 14.00", { ...COAST, from: "9:00am", to: "2:00pm" }), "Out for five hours yesterday, about 18 miles.");
eq("an end that was not heard: about how long", says("2026-12-24 10.47 to 12.52", { ...COAST, from: "by 10:47am" }), "Out for about two hours this morning, about 18 miles.");
eq("by another clock it is never today", says("2026-12-24 10.47 to 12.52", { ...COAST, zone: "Toronto time" }), "Out for two hours on Thursday 24 December, about 18 miles.");
eq("the length comes from the moments, where a clock was changed on the way", says("2026-12-24 10.47 to 12.52", { ...COAST, left: 1000, back: 1000 + 3 * 3600 }), "Out for three hours this morning, about 18 miles.");
eq("lengths as a person says them", [1, 5, 52, 53, 67, 75, 90, 112, 113, 150, 780].map(V.lasts),
   ["a minute", "5 minutes", "52 minutes", "an hour", "an hour", "an hour and a quarter", "an hour and a half", "an hour and three quarters", "two hours", "two and a half hours", "13 hours"]);

console.log("\nthe stops");
const stops = list => line(one("2026-12-24 10.47 to 12.52", { lines: HOME(list) }));
eq("where and for how long", line(one("2026-12-24 10.47 to 12.52", COAST)), "Stopped in *Harbourton* for an hour and in *Ashby Cross* for 20 minutes.");
eq("minutes are said once", stops([["Fernley", "10:55am to 11:30am"], ["Millbeck", "11:40am to 11:45am"]]), "Stopped in *Fernley* for 35 minutes and in *Millbeck* for 5.");
eq("three, an airport and one with no name", stops([["Elmsworth", "11am"], ["Castleton Airport", "11:07am to 11:27am"], ["Stopped", "11:40am to 11:50am"]]),
   "Stopped in *Elmsworth*, at *Castleton Airport* for 20 minutes and somewhere on the way for 10.");
eq("twice in one place is one place", stops([["London", "10:00am to 11:00am"], ["London", "11:30am to 1:00pm"]]), "Stopped in *London* for two and a half hours.");
eq("over midnight", stops([["Saltby", "11:30pm to 12:10am"]]), "Stopped in *Saltby* for 40 minutes.");
const TWELVE = Array.from({ length: 12 }, (_, i) => ["Town " + (i + 1), i === 7 ? "1:00pm to 1:45pm" : "2:00pm to 2:10pm"]);
eq("twelve are counted, and the longest named", stops(TWELVE), "Twelve stops, the longest in *Town 8* for 45 minutes.");
eq("four that nobody could name", [stops([1, 2, 3, 4].map(n => ["Stopped", n + ":00pm to " + n + ":20pm"])), stops([1, 2, 3, 4].map(n => ["Stopped", n + "pm"]))], ["Four stops, the longest for 20 minutes.", "Four stops."]);
eq("two or three are said once", [stops([["Stopped", "9:40am to 11:20am"], ["Stopped", "11:50am to 12:10pm"]]), stops([["Stopped", "9:40am to 9:50am"], ["Stopped", "10:00am to 10:20am"], ["Stopped", "11:50am to 12:10pm"]]), stops([["Stopped", "9:40am"], ["Stopped", "11:50am to 12:10pm"]])],
   ["Stopped twice on the way, for an hour and three quarters and for 20 minutes.", "Stopped three times on the way, for 10 minutes, for 20 minutes and for 20 minutes.", "Stopped twice on the way."]);
eq("none", stops([]), "No stops on the way.");
check("a phone has them in its list under the map", V.under(one("2026-12-24 10.47 to 12.52", COAST), TODAY).every(p => p.wide));

console.log("\naway from home");
eq("a day away has its title and its date", says("2027-04-30 10.06 to 12.54", { zone: "Toronto time", miles: 26, title: "High Park and Oakville", lines: [end("Set off from Mimico", "by 10:06am"), at(1, "High Park", "10:21am to 11:18am")] }, "2027-05-01"),
   "High Park and Oakville on Friday 30 April, about 26 miles.");
const FLIGHT = { kind: "jump", zone: "local times", miles: 3410, from: "9:05pm", to: "9:20am", title: "Toronto Airport to Castleton Airport", lines: [end("Toronto Airport, last heard", "9:05pm"), end("Castleton Airport, next heard", "9:20am, Saturday")] };
eq("a long way with nothing heard", says("2027-05-07 21.05 to 09.20", FLIGHT, "2027-05-20"), "Toronto Airport to Castleton Airport, about 3,410 miles.");
eq("and when it was heard at each end", V.under(one("2027-05-07 21.05 to 09.20", FLIGHT), "2027-05-20").map(p => p.t).join(""), "Friday 7 May. Last heard at 9:05pm, next heard at 9:20am on Saturday, local times.");
check("on a phone the date alone is above the map, the ends below it", JSON.stringify(V.under(one("2027-05-07 21.05 to 09.20", FLIGHT), "2027-05-20").map(p => !!p.wide)) === "[false,true]");
eq("home by then, and not heard leaving", line(one("2026-12-24 15.57 to 23.01", { ...FLIGHT, title: "Calais to home", zone: "", lines: [H("Home", ""), end("Calais, last heard", "3:57pm"), H("Back home", "by 11:01pm")] })),
   "Thursday 24 December. Last heard at 3:57pm, back home by 11:01pm.");
const NOBODY = { ...FLIGHT, title: "", zone: "", from: "10:58am", to: "1:24pm", lines: [end("Last heard", "10:58am"), end("Next heard", "1:24pm")] };
eq("two ends that nobody could name: what it was, and its day once", ["2026-12-24 10.58 to 13.24", "2026-12-14 10.58 to 13.24"].map(id => says(id, NOBODY) + " " + line(one(id, NOBODY))),
   ["A long journey this morning, about 3,410 miles. Last heard at 10:58am, next heard at 1:24pm.", "A long journey on Monday 14 December, about 3,410 miles. Last heard at 10:58am, next heard at 1:24pm."]);
const ONE_END = one("2027-06-22 05.30 to 12.04", { ...FLIGHT, title: "Home to Calais", from: "", to: "12:04pm", lines: [H("Home", ""), end("Calais, next heard", "12:04pm")] });
eq("heard at one end: one time, and not as if that were when it was", [line(ONE_END), V.list([ONE_END], TODAY, false)[0].rows[0].times, V.list([{ ...ONE_END, from: "3:57pm", to: "" }], TODAY, false)[0].rows[0].times],
   ["Tuesday 22 June 2027. Next heard at 12:04pm, local time.", "Next heard 12:04pm, local time", "Last heard 3:57pm, local time"]);
eq("whose clock it is, for a phone", ["Toronto time", "local times", ""].map(zone => V.clockWords(one("2027-05-07 21.05 to 09.20", { ...FLIGHT, zone }))), ["Toronto time.", "Local times.", ""]);

console.log("\nwords that are missing, or not words");
const bare = one("2026-12-23 14.10 to 16.42", null);
eq("none: the date and the times in the map's name", [V.headline(bare, TODAY), line(bare)], ["Wednesday 23 December", "2:10pm to 4:42pm."]);
const named = V.read([{ id: "a map drawn by hand", when: 5, words: null, big: "/b" }])[0];
eq("no date in the name: the name", [V.headline(named, TODAY), line(named), V.list([named], TODAY, false)[0].title], ["a map drawn by hand", "", "No date"]);
eq("a date that is none is not one", V.headline(one("2026-02-31 10.00 to 11.00", null), TODAY), "2026-02-31 10.00 to 11.00");
const junk = [{ kind: 7, lines: "no", miles: "9", title: ["x"], zone: null, from: {}, to: 3, left: "x", day: 4, journey: "j" }, { lines: [null, 4, {}, { text: 5 }, { text: "Oakridge", mark: 1, time: null }] }, [], "words", 7];
const broken = [];
for (const w of junk) for (const id of ["2026-12-23 14.10 to 16.42", "x"]) {
    const t = V.read([{ id, when: null, words: w }])[0];
    const all = JSON.stringify([V.headline(t, TODAY), V.under(t, TODAY), V.pictured(t, TODAY), V.list([t], TODAY, true), V.weekWords([t], TODAY)]);
    if (/undefined|null|NaN|\[object|Invalid/.test(all)) broken.push(all);
}
eq("words of the wrong kind say less, and nothing breaks", broken, []);
eq("and no row at all is no trip", [V.read(null).length, V.read([null, 3, {}]).length], [0, 0]);
check("no word says you, he, she or they", ![COAST, FLIGHT].some(w => /\b(you|your|he|she|they|his|her)\b/i.test(says("2026-12-24 10.47 to 12.52", w) + line(one("2026-12-24 10.47 to 12.52", w)))));
eq("the picture in words", V.pictured(one("2026-12-24 10.47 to 12.52", COAST), TODAY),
   "Map, Thursday 24 December: Left home, 10:47am; 1, Harbourton, 11:07am to 12:10pm; 2, Ashby Cross, 12:15pm to 12:35pm; Back home, 12:52pm.");

console.log("\nthe line above");
const some = V.read([row("2026-12-24 10.47 to 12.52", COAST), row("2026-12-20 09.00 to 10.00", { miles: 5 }), row("2026-12-18 09.00 to 10.00", { miles: 7 }), row("2026-12-17 09.00 to 10.00", { miles: 100 })]);
eq("today and the six days before", V.weekWords(some, TODAY), { all: "3 in the last week, about 30 miles.", short: "3 in the last week." });
eq("a flight is not in the miles, and that is said", V.weekWords(V.read([row("2026-12-24 10.47 to 12.52", COAST), row("2026-12-23 10.58 to 13.24", FLIGHT)]), TODAY).all, "1 in the last week, about 18 miles, not counting 1 flight.");
eq("a week of nothing but long ways is not none, and a train is no flight", V.weekWords(V.read([row("2026-12-23 10.58 to 13.24", { ...FLIGHT, title: "Castleton to London" }), row("2026-12-22 10.58 to 13.24", { ...FLIGHT, title: "London to Castleton" })]), TODAY).all,
   "2 long journeys in the last week.");
eq("on the far side of the world it may be tomorrow", V.weekWords(V.read([row("2026-12-25 01.00 to 02.00", COAST), row("2026-12-26 01.00 to 02.00", COAST)]), TODAY).short, "1 in the last week.");
eq("none", V.weekWords(some.slice(3), TODAY).all, "None in the last week.");

console.log("\nthe list");
const old = V.read([row("2026-12-24 10.47 to 12.52", { ...COAST, title: "" }), row("2026-12-15 18.05 to 21.34", { from: "by 6:05pm", to: "9:34pm", title: "Oakridge" }), row("2025-12-02 09.00 to 09.00", { from: "9am", to: "9am", lines: [] })]);
eq("this week, then by month, with the year when it is another", V.list(old, TODAY, false).map(g => g.title), ["This week", "December", "December 2025"]);
eq("a row: its day, its times, how far and where", V.list(old, TODAY, false).map(g => [g.rows[0].day, g.rows[0].times, g.rows[0].more]),
   [["Thursday 24 December", "10:47am to 12:52pm", "18 miles, Harbourton"], ["Tuesday 15 December", "6:05pm to 9:34pm", "18 miles, Oakridge"], ["Tue 2 December 2025", "9am", "18 miles"]]);
eq("only the list is short of a day's name, and only beside a year", [V.headline(old[2], TODAY), V.list(V.read([row("2025-08-14 10.00 to 11.00", null)]), TODAY, false)[0].rows[0].day], ["Out on Tuesday 2 December 2025, about 18 miles.", "Thu 14 August 2025"]);

eq("an end that was not heard", [["10:47am", "by 11:52pm"], ["", "by 11:52pm"], ["by 9am", ""], ["by 3:00pm", "3:00pm"]].map(([from, to]) => V.times({ from, to, zone: "" })), ["10:47am to 11:52pm at the latest", "by 11:52pm", "by 9am", "3:00pm"]);

const away = (id, title, zone, journey = 77, more = {}) => row(id, { title, zone, journey, ...more });
const TORONTO = [away("2027-05-08 09.40 to 10.02", "Castleton Airport to home", ""), away("2027-05-07 21.05 to 09.20", "Toronto Airport to Castleton Airport", "local times", 77, { kind: "jump" }),
                 away("2027-05-07 18.10 to 18.55", "Mimico to Toronto Airport", "Toronto time"), away("2027-04-30 07.11 to 12.37", "Oakville", "Toronto time"),
                 away("2027-04-28 10.06 to 12.54", "High Park and Toronto", "Toronto time"), away("2027-04-26 10.46 to 10.58", "Home to Castleton Airport", "")];
const journey = (rows, more = false, today = "2027-05-09") => { const g = V.list(V.read(rows), today, more); return [g.map(x => x.title), g[0].rows.map(r => [r.name, r.days, r.count, r.maps && r.maps.length])]; };
eq("the maps of one journey are one row, by the city whose clock they keep", journey(TORONTO), [["This week"], [["Toronto", "26 April to 8 May", "6 maps", 6]]]);
eq("while there may be more of it, it does not say when it began", journey(TORONTO, true)[1], [["Toronto", "To 8 May", "6 maps so far", 6]]);
const small = (rows, without = []) => V.list(V.read(rows.map((t, i) => ({ ...t, small: without.includes(i) ? "" : "/small/" + i }))), "2027-05-09", false)[0].rows[0].small;
eq("its small picture is of the place it is called after, not of the drive to its airport, nor of the way home", small(TORONTO), "/small/4");
const HOME_LATE = [away("2027-05-09 08.00 to 09.00", "Millbrook to home", ""), ...TORONTO];
eq("with none of that place, a day by its clock, and not a newer drive at home", [small(TORONTO, [4]), small(HOME_LATE, [5])], ["/small/3", "/small/4"]);
eq("with none of that either, any but a drive to an airport, and then the newest there is", [small([...TORONTO, away("2027-04-26 08.00 to 09.00", "Millbeck", "")], [3, 4]), small(TORONTO, [3, 4]), small(TORONTO, [0, 1, 2, 3, 4, 5])], ["/small/6", "/small/0", ""]);
const SPAIN = [away("2027-07-05 10.01 to 12.50", "Altea", "Madrid time"), away("2027-07-04 11.06 to 14.38", "Benidorm", "Madrid time"), away("2027-07-03 11.36 to 21.38", "Benidorm", "Madrid time")];
eq("a week by Madrid's clock that was never in Madrid is not called that", journey(SPAIN, false, "2027-12-01"), [["July"], [["Benidorm", "3 to 5 July", "3 maps", 3]]]);
const LONG_WEEKEND = [away("2027-07-05 18.00 to 18.30", "Alicante Airport to home", ""), away("2027-07-05 10.01 to 12.50", "Alicante Airport", "Madrid time"), away("2027-07-04 11.06 to 14.38", "Benidorm", "Madrid time"), away("2027-07-03 11.36 to 21.38", "Alicante Airport and Benidorm", "Madrid time")];
eq("a short stay is not called after its airport", journey(LONG_WEEKEND, false, "2027-12-01")[1][0][0], "Benidorm");
eq("unless there is nothing else to call it", journey([LONG_WEEKEND[1], LONG_WEEKEND[0]], false, "2027-12-01")[1][0][0], "Alicante Airport");
eq("nor is one in England called UK", journey([away("2027-06-09 14.28 to 21.03", "London to Castleton", "UK time"), away("2027-06-09 10.17 to 14.28", "London", "UK time")])[1], [["London", "9 June", "2 maps", 2]]);
eq("with no names at all, its dates", journey([away("2028-01-02 10.00 to 11.00", "", ""), away("2027-12-30 10.00 to 11.00", "Home to home", "")], false, "2028-01-03")[1], [["30 December 2027 to 2 January", "", "2 maps", 2]]);
eq("one map alone is a row like any other", V.list(V.read(TORONTO.slice(0, 1)), "2027-05-09", false)[0].rows[0].maps, undefined);

console.log("\na new answer over what is there");
const r = (id, when) => ({ id, when }), ids = x => x.rows.map(y => y.id).join("");
const have = { rows: [r("d", 4), r("c", 3), r("b", 2), r("a", 1)], more: true };
eq("a new one joins, and the older ones stay", [ids(V.merge(have, { trips: [r("e", 5), r("d", 4), r("c", 3)], more: true })), V.merge(have, { trips: [r("e", 5), r("d", 4), r("c", 3)], more: true }).more], ["edcba", true]);
eq("one that was deleted goes", ids(V.merge(have, { trips: [r("d", 4), r("b", 2)], more: true })), "dba");
eq("an answer that is the whole list is the whole list", [ids(V.merge(have, { trips: [r("d", 4)], more: false })), ids(V.merge(have, { trips: [], more: false }))], ["d", ""]);
eq("the oldest is here already: there are no more to ask for", V.merge({ ...have, more: false }, { trips: [r("d", 4), r("c", 3)], more: true }).more, false);
eq("and there are more when it says so and there was nothing older", V.merge({ rows: [], more: false }, { trips: [r("d", 4)], more: true }).more, true);

const kept = {}, ask = (n, now) => { const rows = [{ id: "a", big: "big" + n, phone: "phone" + n, small: "" }]; V.keep(kept, rows, now); return rows[0].big + rows[0].phone; };
eq("an address in use is kept, and changed long before its six hours are up",
   [ask(1, 0), ask(2, 120000), ask(3, V.KEEP_MS - 1), ask(4, V.KEEP_MS + 1), V.KEEP_MS <= 5 * 3600000], ["big1phone1", "big1phone1", "big1phone1", "big4phone4", true]);
const OWN = ["constructor", "toString", "__proto__"];
eq("a map may be called anything", [OWN.map(id => { const rows = [{ id, big: "/b", phone: "", small: "" }]; V.keep(Object.create(null), rows, 1); return rows[0].big; }), ids(V.merge({ rows: [r("d", 4), r("constructor", 1)], more: true }, { trips: [r("d", 4)], more: true }))], [["/b", "/b", "/b"], "dconstructor"]);
eq("a small picture that has come since is taken up", (() => { const rows = [{ id: "a", big: "big9", phone: "phone9", small: "small9" }]; V.keep(kept, rows, V.KEEP_MS + 2); return rows[0].small; })(), "small9");
eq("where a picture is: this host, the plugin's port", [V.pictureUrl("/trip/big/a?t=1", { protocol: "http:", hostname: "192.0.2.10" }, { proxyPort: 9 }), V.pictureUrl("/x", { protocol: "https:", hostname: "h" }), V.pictureUrl("", { hostname: "h" })],
   ["http://192.0.2.10:9/trip/big/a?t=1", "https://h:8177/x", ""]);

console.log("\nwhy nothing came");
const WAIT = "Cannot reach the house yet. Trying again.";
eq("no answer", V.failure(new Error("x"), WAIT), { title: "Cannot reach the house yet.", line: "Trying again." });
eq("the plugin's own words", V.failure({ status: 500, body: { error: "The folder of trip maps could not be read." } }, WAIT), { title: "The trips cannot be shown.", line: "The folder of trip maps could not be read." });
eq("an older plugin, and a refused key", [404, 401].map(status => V.failure({ status, body: null }, WAIT).line), ["The Dashboards plugin is older than this page. Restart it after updating.", "The dashboards are not signed in on this device."]);
check("no look-behind, which older iPhones cannot read", !/\(\?<[=!]/.test(read("trips-view.js") + read("trips.html")));

done();
