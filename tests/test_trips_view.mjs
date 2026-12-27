// Filename:    test_trips_view.mjs
// Description: The words and the list of the Trips page (trips-view.js,
//              3.111.0) on made-up trips: the sentence for a trip, a day away
//              and a long way with nothing heard; how each was made; a walk; the stops;
//              words that are missing or of the wrong kind; a journey as one row
//              and what it is called; the week; and what a new answer does to
//              what is there.
//              The page itself is test_trips_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        27-12-2026
// Version:     1.2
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

console.log("\nhow the trip was made (3.118.0)");
const how = (said, more = {}) => says("2026-12-24 10.47 to 12.52", { ...COAST, how: said, ...more });
eq("one way of it", ["by road", "on foot", "by train", "by bike", "by boat"].map(x => how(x)), ["by road", "on foot", "by train", "by bike", "by boat"].map(x => "Out for two hours this morning, about 18 miles " + x + "."));
eq("several, as they are said in a sentence", [how("16 by road, 2 on foot"), how("1,040 by road, 14 by boat, 3 on foot", { miles: 1057 })],
   ["Out for two hours this morning, about 18 miles: 16 by road and 2 on foot.", "Out for two hours this morning, about 1,057 miles: 1,040 by road, 14 by boat and 3 on foot."]);
eq("words of the wrong kind, or none, are not said", ["", null, 5, {}, ["by road"], "by", "road", "by road and then some", "by <b>road</b>", "16 by road, ", "16 by road 2 on foot", "by road, on foot", "x".repeat(5000)].map(x => how(x)).filter(x => x !== "Out for two hours this morning, about 18 miles."), []);
eq("and with no miles there is nothing to say it of", how("by road", { miles: 0 }), "Out for two hours this morning.");
eq("miles that do not add up to the trip's are not said either", ["30 by road, 40 on foot", "0 by road, 0 on foot", "16 by road", "1,,,, by road, 2 on foot", "16 by road, 3 on foot"].map(x => how(x)).filter(x => x !== "Out for two hours this morning, about 18 miles."), []);

console.log("\na walk (3.119.0)");
const WALK = { kind: "walk", miles: 0.6, far: "about half a mile", how: "on foot", from: "2:00pm", to: "2:09pm", lines: HOME([], "2:00pm", "2:09pm") };
const walk = (more = {}) => one("2026-12-24 14.00 to 14.09", { ...WALK, ...more }), walked = more => V.headline(walk(more), TODAY);
eq("how far, in its own words", walked(), "Out for 9 minutes this afternoon, a walk of about half a mile.");
eq("each length a walk can have", ["less than a quarter of a mile", "about three quarters of a mile", "about a mile and a half", "about 2 and a half miles", "about 10 miles"].map(far => walked({ far })).filter((x, i, all) => !x.startsWith("Out for 9 minutes this afternoon, a walk of ") || all.indexOf(x) !== i), []);
eq("its stops are said as any others", line(walk({ lines: HOME([["Stopped", "2:03pm to 2:08pm"]], "2:00pm", "2:12pm") })), "Stopped somewhere on the way for 5 minutes.");
eq("and none are", line(walk()), "No stops on the way.");
eq("in the list", V.list([walk(), walk({ far: "about 3 miles", miles: 3.1, title: "Fernley" })], TODAY, false)[0].rows.map(r => [r.times, r.more]), [["2:00pm to 2:09pm", "Walk, about half a mile"], ["2:00pm to 2:09pm", "Walk, about 3 miles, Fernley"]]);
const many = (...miles) => V.weekWords(V.read(miles.map((m, i) => row("2026-12-2" + (4 - i) + " 14.00 to 14.09", { ...WALK, miles: m }))), TODAY).all;
eq("only the week's sum is rounded", [many(0.4, 0.4, 0.4), many(0.6, 0.6, 0.6), many(0.3)], ["3 in the last week, about 1 mile.", "3 in the last week, about 2 miles.", "1 in the last week."]);
eq("and beside a drive", V.weekWords(V.read([row("2026-12-24 10.47 to 12.52", COAST), row("2026-12-23 14.00 to 14.09", { ...WALK, miles: 1.7 })]), TODAY).all, "2 in the last week, about 20 miles.");
eq("one that does not say how far in words is told like a trip", [walked({ far: "", miles: 1.2 }), walked({ far: "" }), walked({ far: "", miles: 0.3 })],
   ["Out for 9 minutes this afternoon, about 1 mile on foot.", "Out for 9 minutes this afternoon, about 1 mile on foot.", "Out for 9 minutes this afternoon."]);
eq("words of the wrong kind are not said", [null, 5, {}, ["about half a mile"], "about", "half a mile", "about <b>half</b> a mile", "about half a mile. Then home", "about " + "x".repeat(5000)].map(far => walked({ far, miles: 0 })).filter(x => x !== "Out for 9 minutes this afternoon."), []);
const UNSEEN = { ended: "unseen", from: "2:00pm", to: "2:12pm", left: 1798639200, back: 1798639920,
                 lines: [{ mark: "H", text: "Left home", time: "2:00pm" }, { mark: "", text: "Last heard here", time: "2:12pm" }] };
eq("with nobody to tell when it ended, how long it took is not said", walked(UNSEEN), "Out this afternoon, a walk of about half a mile.");
eq("nor is it taken for the end of it", [V.times(walk(UNSEEN)), V.list([walk(UNSEEN)], TODAY, false)[0].rows[0].times], ["from 2:00pm, last heard 2:12pm", "From 2:00pm, last heard 2:12pm"]);
eq("heard once", V.times(walk({ ...UNSEEN, to: "2:00pm" })), "from 2:00pm");
eq("not heard as he left", V.times(walk({ ...UNSEEN, from: "by 2:00pm" })), "from 2:00pm, last heard 2:12pm");
eq("a long one was not all in the morning", walked({ ...UNSEEN, from: "9:30am", to: "3:30pm", far: "about 9 miles", left: 1798623000, back: 1798644600 }), "Out today, a walk of about 9 miles.");
eq("that it had no stops nobody can say", [line(walk(UNSEEN)), line(walk({ ...UNSEEN, lines: [UNSEEN.lines[0], { mark: "1", text: "Stopped", time: "2:03pm to 2:08pm" }, UNSEEN.lines[1]] }))], ["", "Stopped somewhere on the way for 5 minutes."]);
eq("only a walk ends so", V.times(one("2026-12-24 14.00 to 14.12", { ...COAST, ...UNSEEN })), "2:00pm to 2:12pm");
eq("a trip and a long way have no such words", [says("2026-12-24 10.47 to 12.52", { ...COAST, far: "about half a mile" }), V.list(V.read([row("2026-12-24 10.47 to 12.52", { ...COAST, far: "about half a mile" })]), TODAY, false)[0].rows[0].more],
   ["Out for two hours this morning, about 18 miles.", "18 miles, Harbourton and Ashby Cross"]);

console.log("\nthe stops");
const stops = list => line(one("2026-12-24 10.47 to 12.52", { lines: HOME(list) }));
eq("where and for how long", line(one("2026-12-24 10.47 to 12.52", COAST)), "Stopped in *Harbourton* for an hour and in *Ashby Cross* for 20 minutes.");
eq("minutes are said once", stops([["Fernley", "10:55am to 11:30am"], ["Millbeck", "11:40am to 11:45am"]]), "Stopped in *Fernley* for 35 minutes and in *Millbeck* for 5.");
eq("three, an airport and one with no name", stops([["Elmsworth", "11am"], ["Castleton Airport", "11:07am to 11:27am"], ["Stopped", "11:40am to 11:50am"]]),
   "Stopped in *Elmsworth*, at *Castleton Airport* for 20 minutes and somewhere on the way for 10.");
eq("twice in one place is one place", stops([["London", "10:00am to 11:00am"], ["London", "11:30am to 1:00pm"]]), "Stopped in *London* for two and a half hours.");
eq("a sea and a bay have their word, as they have in a title", [["Aegean Sea"], ["Bay of Biscay"], ["North Atlantic Ocean"], ["English Channel"], ["Gulf of Finland"], ["Skagerrak"], ["Menai Strait"], ["Sound of Mull"], ["The Solent"], ["Newbiggin by the Sea"], ["Seaham"], ["Bayford"], ["Channelwick"]].map(([x]) => stops([[x, "10:00am to 11:00am"]]).slice(11, -13)),
   ["the *Aegean Sea*", "the *Bay of Biscay*", "the *North Atlantic Ocean*", "the *English Channel*", "the *Gulf of Finland*", "the *Skagerrak*", "the *Menai Strait*", "the *Sound of Mull*", "*The Solent*", "*Newbiggin by the Sea*", "*Seaham*", "*Bayford*", "*Channelwick*"]);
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
eq("how it went, when the words say so", [says("2027-05-07 21.05 to 09.20", { ...FLIGHT, how: "by air" }, "2027-05-20"), says("2027-05-10 19.01 to 08.00", { ...FLIGHT, title: "Vigo to Lisbon", miles: 290, how: "by ship" }, "2027-05-20")],
   ["Toronto Airport to Castleton Airport, about 3,410 miles by air.", "Vigo to Lisbon, about 290 miles by ship."]);
eq("an end that was heard at the time keeps its own name", line(one("2027-05-10 19.01 to 08.00", { ...FLIGHT, title: "Vigo to Lisbon", lines: [end("Vigo", "7:01pm"), end("Lisbon", "8:00am, Tuesday")] })).replace(/^.*?\. /, ""),
   "Vigo at 7:01pm, Lisbon at 8:00am on Tuesday, local times.");
eq("and one with no name is a plain word", line(one("2027-05-10 19.01 to 08.00", { ...FLIGHT, title: "", zone: "", lines: [end("Start", "7:01pm"), end("End", "8:00am, Tuesday")] })), "Start at 7:01pm, end at 8:00am on Tuesday.");
const ends = (a, b) => line(one("2027-05-10 19.01 to 08.00", { ...FLIGHT, title: "", zone: "", lines: [end(a, "7:01pm"), end(b, "8:00am, Tuesday")] }));
eq("a sea at either end has its word there too", [ends("Bay of Biscay", "The Solent"), ends("Vigo", "North Sea")], ["The Bay of Biscay at 7:01pm, the Solent at 8:00am on Tuesday.", "Vigo at 7:01pm, the North Sea at 8:00am on Tuesday."]);
eq("somebody else's own words for an end have no capital in the middle", [ends("Took off", "Landed"), ends("Set off from Calais", "Arrived in Dover")], ["Took off at 7:01pm, landed at 8:00am on Tuesday.", "Set off from Calais at 7:01pm, arrived in Dover at 8:00am on Tuesday."]);
eq("home is home there", ends("Home", "Back home"), "Home at 7:01pm, back home at 8:00am on Tuesday.");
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
const LEG = { ...FLIGHT, title: "Vigo to Lisbon" }, week = (...hows) => V.weekWords(V.read(hows.map((x, i) => row("2026-12-2" + (i + 1) + " 10.58 to 13.24", { ...LEG, how: x }))), TODAY).all;
eq("what the long ways were, each by its own name", [week("by air"), week("by ship", "by ship"), week("by ship", "by air", "by ship"), week("by ship", ""), week(""), week("by train", "by ship", "by air")],
   ["1 flight in the last week.", "2 sailings in the last week.", "1 flight and 2 sailings in the last week.", "1 sailing and 1 long journey in the last week.", "1 long journey in the last week.", "1 flight, 1 sailing and 1 long journey in the last week."]);
eq("and beside the other trips", V.weekWords(V.read([row("2026-12-24 10.47 to 12.52", COAST), row("2026-12-23 10.58 to 13.24", { ...LEG, how: "by ship" }), row("2026-12-22 10.58 to 13.24", { ...LEG, how: "by air" })]), TODAY).all,
   "1 in the last week, about 18 miles, not counting 1 flight and 1 sailing.");
eq("one that says how is no flight for all its airport, and a day by ship is no sailing", [V.weekWords(V.read([row("2026-12-23 10.58 to 13.24", { ...FLIGHT, how: "by train" })]), TODAY).all, V.weekWords(V.read([row("2026-12-23 10.58 to 13.24", { ...COAST, how: "by ship" })]), TODAY).all],
   ["1 long journey in the last week.", "1 in the last week, about 18 miles."]);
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
const from = [H("Left home", "7:00am"), end("Last heard, Southampton", "6:01pm")], back = [end("Set off from Southampton", "by 9:01am"), H("Back home", "11:19am")];
const leg = (id, title) => away(id, title, "local times", 77, { kind: "jump", how: "by ship" });
const CRUISE = [away("2027-05-20 09.01 to 11.19", "Southampton to home", "", 77, { lines: back }), leg("2027-05-18 17.02 to 07.00", "The North Atlantic Ocean to Southampton"),
                leg("2027-05-17 19.01 to 17.02", "Malaga to the North Atlantic Ocean"), away("2027-05-17 11.05 to 19.01", "Malaga", "Madrid time"), away("2027-05-11 10.06 to 18.00", "Lisbon", ""),
                leg("2027-05-10 19.01 to 08.00", "Vigo to Lisbon"), away("2027-05-10 11.04 to 19.01", "Vigo", "Madrid time"), leg("2027-05-08 18.01 to 17.00", "Southampton to the Bay of Biscay"),
                away("2027-05-08 07.00 to 18.01", "Southampton", "", 77, { lines: from })];
eq("three sailings or more are a cruise, called by where it sailed from", journey(CRUISE, false, "2027-12-01")[1], [["Cruise from Southampton", "8 to 20 May", "9 maps", 9]]);
eq("while there may be more of it, it does not say from where", journey(CRUISE.slice(0, 7), true, "2027-12-01")[1], [["Cruise", "To 20 May", "7 maps so far", 7]]);
eq("its small picture is of a day ashore, not of the drive home", small(CRUISE), "/small/3");
// The first hop was too short to have a map of its own, or the port was at sea: then nobody knows from where.
const from1 = (...first) => journey([...CRUISE.slice(0, 7), ...first], false, "2027-12-01")[1][0][0];
eq("a cruise is called by its port only when that is known", [from1(away("2027-05-08 07.00 to 18.01", "Dover and Zeebrugge", "", 77, { miles: 380, how: "300 by road, 80 by boat" })), from1(leg("2027-05-08 07.00 to 18.01", "Home to Vigo")),
    from1(leg("2027-05-08 07.00 to 18.01", "The North Sea to Vigo")), from1(leg("2027-05-08 07.00 to 18.01", "The Hague to Vigo"))], ["Cruise", "Cruise", "Cruise", "Cruise from The Hague"]);
const FERRY = [away("2027-05-20 09.01 to 11.19", "Portsmouth to home", "", 77, { lines: back }), leg("2027-05-19 17.02 to 08.00", "Santander to Portsmouth"), away("2027-05-17 11.05 to 19.01", "Comillas and Llanes", "Madrid time"),
               away("2027-05-16 11.05 to 19.01", "Potes and Comillas", "Madrid time"), leg("2027-05-14 18.01 to 17.00", "Portsmouth to Santander"), away("2027-05-14 07.00 to 18.01", "Portsmouth", "", 77, { lines: from })];
// Three crossings with days on an island between them are a holiday by ferry, and a ship that lies two days in port is not.
const D = 86400, T = 1809500000, at3 = (id, title, a, b) => { const t = leg(id, title); return { ...t, words: { ...t.words, left: T + a * D, back: T + b * D } }; };
const ISLES = (days) => [at3("2027-05-20 17.00 to 07.00", "Lerwick to Aberdeen", 2 * days + 1.2, 2 * days + 1.8), away("2027-05-19 10.00 to 16.00", "Lerwick", ""), at3("2027-05-15 23.00 to 07.00", "Kirkwall to Lerwick", days + .6, days + 1), away("2027-05-14 10.00 to 16.00", "Lerwick and Stromness", ""), at3("2027-05-10 17.00 to 23.00", "Aberdeen to Kirkwall", 0, .4)];
eq("three ferries with days ashore between them are no cruise", [ISLES(3), ISLES(1)].map(x => journey(x, false, "2027-12-01")[1][0][0]), ["Lerwick", "Cruise from Aberdeen"]);
const PART = ISLES(1); delete PART[2].words.back; delete PART[4].words.left;
eq("nor does a time that is missing make a stay of a day in port", journey(PART, false, "2027-12-01")[1][0][0], "Cruise from Aberdeen");
eq("a day spent on the water is no sailing", journey([...FERRY.slice(0, 2), away("2027-05-17 11.05 to 19.01", "Comillas", "Madrid time", 77, { how: "by ship" }), FERRY[4]], false, "2027-12-01")[1][0][0], "Comillas");
const HOPS = ISLES(3); HOPS.splice(1, 1, away("2027-05-19 10.00 to 16.00", "Lerwick", "", 77, { miles: 40, how: "38 by boat, 2 on foot" })); HOPS.splice(3, 1, away("2027-05-14 10.00 to 16.00", "Lerwick", "", 77, { miles: 40, how: "38 by boat, 2 on foot" }));
eq("unless the ship went on from there in short hops", journey(HOPS, false, "2027-12-01")[1][0][0], "Cruise from Aberdeen");
eq("a holiday with a ferry out and a ferry back is none, and is not called after the port at home", journey(FERRY, false, "2027-12-01")[1][0][0], "Comillas");
const LONDON = [away("2027-06-10 18.00 to 18.30", "Castleton to home", ""), { ...leg("2027-06-10 14.00 to 17.10", "London to Castleton") }, away("2027-06-09 10.00 to 16.00", "London", ""), leg("2027-06-08 10.10 to 13.10", "Castleton to London"),
                away("2027-06-08 09.30 to 10.10", "Castleton", "", 77, { lines: from })].map(t => ({ ...t, words: { ...t.words, how: "" } }));
eq("nor after the station", journey(LONDON, false, "2027-12-01")[1][0][0], "London");
eq("unless there is no other name", journey([LONDON[0], LONDON[4]], false, "2027-12-01")[1][0][0], "Castleton");
const WHITBY = [away("2027-06-12 10.00 to 11.30", "Whitby to home", ""), away("2027-06-11 10.00 to 15.00", "Goathland", ""), away("2027-06-10 10.00 to 15.00", "Filey", ""), away("2027-06-09 10.00 to 11.30", "Home to Whitby", "")];
eq("a stay by car is called after the place he drove to, not after a day out from it", journey(WHITBY, false, "2027-12-01")[1][0][0], "Whitby");
eq("and has a picture of a day there, not of the drive home", [small(WHITBY), small([WHITBY[0], away("2027-06-11 10.00 to 15.00", "Scarborough and Whitby", ""), WHITBY[3]]), small([WHITBY[0], WHITBY[3]])], ["/small/1", "/small/1", "/small/0"]);
const DINAN = [away("2027-05-20 09.01 to 11.19", "Portsmouth to home", ""), leg("2027-05-19 17.02 to 08.00", "Ouistreham to Portsmouth"), away("2027-05-19 09.02 to 17.02", "Ouistreham and Dinan", "Paris time"), away("2027-05-15 09.05 to 19.01", "Ouistreham to Dinan", "Paris time"), leg("2027-05-14 18.01 to 07.00", "Portsmouth to Ouistreham"), away("2027-05-14 07.00 to 18.01", "Home to Portsmouth", "")];
eq("of two names said as often, the port is not the one", journey(DINAN, false, "2027-12-01")[1][0][0], "Dinan");
const AEGEAN = [away("2027-05-20 09.02 to 17.02", "Symi", ""), away("2027-05-19 09.02 to 17.02", "The Aegean Sea to Bodrum", ""), away("2027-05-18 09.02 to 17.02", "Kos to the Aegean Sea", "")];
eq("a sea that began one title and ended another is one name, and a row begins with a capital", journey(AEGEAN, false, "2027-12-01")[1][0][0], "The Aegean Sea");
eq("and either title has its picture", [small(AEGEAN), small(AEGEAN, [1])], ["/small/1", "/small/2"]);
eq("the ports and stations at either end are left out though the lines say nothing of home", journey([away("2027-06-10 18.00 to 18.30", "Castleton to home", ""), { ...leg("2027-06-10 14.00 to 17.10", "London to Castleton") }, { ...leg("2027-06-08 10.10 to 13.10", "Castleton to London") }, away("2027-06-08 09.30 to 10.10", "Home to Castleton", "")], false, "2027-12-01")[1][0][0], "London");
eq("and though only the lines do", journey([away("2027-06-10 18.00 to 18.30", "Castleton and Millbeck", "", 77, { lines: back }), away("2027-06-09 10.00 to 16.00", "London", ""), { ...leg("2027-06-08 10.10 to 13.10", "Castleton to London") }, away("2027-06-08 09.30 to 10.10", "Castleton and Millbeck", "", 77, { lines: from })], false, "2027-12-01")[1][0][0], "London");
eq("the newest picture of the place is the one", small(SPAIN), "/small/1");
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
