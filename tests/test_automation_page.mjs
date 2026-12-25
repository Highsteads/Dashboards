// Filename:    test_automation_page.mjs
// Description: The Automation page of 3.115.0, run whole over a made-up house.
//              Run now, Switch off and Switch on send what the page of 3.113.0
//              sent, to the letter (fixtures/alerts_sent.json, recorded from
//              it). The answer at the top names the schedule that runs next,
//              also across midnight and on the days the clocks change, and
//              never one that is off. A stored time is a time, with the number
//              behind a press. An open row outlives a reading. A guest gets a
//              sentence and asks nothing.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_automation_page.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES } from "./lib/home.mjs";
import { AT, S, LISTS, PRESSES, pressed, open, settle, failed, words } from "./lib/alerts_house.mjs";

const V = createRequire(import.meta.url)(path.join(PAGES, "automation-view.js"));
const WAS = JSON.parse(fs.readFileSync(new URL("./fixtures/alerts_sent.json", import.meta.url), "utf8")).automation;
const SRC = fs.readFileSync(path.join(PAGES, "automation.html"), "utf8");
const text = (p, id) => words(p.el(id)), top = p => [text(p, "ans-title"), text(p, "ans-line")];
const at = async (kind, lists = LISTS(), more) => { const p = await open("automation.html", Object.assign({ at: AT, search: kind ? "?show=" + kind : "", answers: { automationLists: lists, automationControl: { ok: true } } }, more)); await p.poll(); return p; };
const off = LISTS().schedules.map(s => Object.assign({}, s, { enabled: false }));

console.log("what each press sends is what it sent before");
for (const what of PRESSES) {
    const { sent, asked } = await pressed(what), was = WAS[what.join(" ")];
    check(what.join(" "), JSON.stringify([sent, asked]) === JSON.stringify([was.sent, was.asked]), JSON.stringify([sent, asked]));
}

console.log("\nthe answer");
{
    const p = await open("automation.html", { at: AT, answers: { automationLists: failed("HTTP 503", 503) } });
    checkEq("before the first reply", [top(p), p.el("note-fold").hidden, p.told.length], [["Reading the lists.", ""], true, 0]);
    await p.poll();
    checkEq("none came", top(p), ["The lists could not be read.", "The Dashboards plugin is restarting. This page asks again every 30 seconds."]);
    p.answers.automationLists = LISTS();
    await p.poll();
    checkEq("it opens on Schedules", [top(p)[0], p.one('#tabs button[aria-pressed="true"]').dataset.kind], ["Next, at 7am tomorrow: Morning lights.", "schedules"]);
    await p.one('#tabs button[data-kind="variables"]').click();
    checkEq("Variables", top(p), ["2 variables.", "They can be read here, not changed."]);
    p.answers.automationLists = failed("HTTP 500", 500);
    await p.poll();
    checkEq("a read that fails later keeps the list and says so", [top(p), p.all("#content li").length], [["2 variables.", "They can be read here, not changed. The house has not answered since 6:33pm. This is what it said then."], 2]);
    checkEq("Schedules", top(await at("schedules")), ["Next, at 7am tomorrow: Morning lights.", "3 schedules, 1 switched off."]);
    checkEq("Triggers", top(await at("triggers")), ["2 triggers, 1 switched off.", ""]);
    checkEq("nothing is on", top(await at("schedules", LISTS({ schedules: off }))), ["Nothing is due to run.", "All 3 schedules are switched off."]);
    checkEq("a house with none", [top(await at("triggers", LISTS({ triggers: [] }))), text(await at("triggers", LISTS({ triggers: [] })), "content")], [["There are no triggers.", ""], "There are no triggers."]);
}
{
    const chosen = p => p.one('#tabs button[aria-pressed="true"]').dataset.kind, opened = async more => { const p = await at("", LISTS(), more); return [chosen(p), p]; };
    const [first, p] = await opened({});
    await p.one('#tabs button[data-kind="triggers"]').click();
    checkEq("the list last chosen is the one this browser opens on", [first, (await opened({ store: p.store }))[0]], ["schedules", "triggers"]);
    checkEq("an address that names one comes first, and one it does not know is no list", [(await opened({ store: p.store, search: "?show=variables" }))[0], (await opened({ search: "?show=rooms" }))[0], (await opened({ store: { [Object.keys(p.store).find(k => p.store[k] === "triggers")]: "rooms" } }))[0]], ["variables", "schedules", "schedules"]);
    const shy = { extra: { localStorage: { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() {} } } }, [none, q] = await opened(shy);
    await q.one('#tabs button[data-kind="triggers"]').click();
    checkEq("a browser that keeps nothing still changes lists", [none, chosen(q)], ["schedules", "triggers"]);
}
{
    const s = (name, next, enabled = true) => ({ name, next, enabled }), next = (rows, ymd, min) => V.answer("schedules", { schedules: rows }, "", { ymd, min }).h1;
    checkEq("the earliest of those to come", next([s("Late", "2026-12-22T22:00:00"), s("Soon", "2026-12-22T19:05:00"), s("Gone", "2026-12-22T09:00:00")], "2026-12-22", 1113), "Next, at 7:05pm today: Soon.");
    checkEq("one that is off is never next", next([s("Off", "2026-12-22T19:00:00", false), s("On", "2026-12-23T07:00:00")], "2026-12-22", 1113), "Next, at 7am tomorrow: On.");
    checkEq("just before midnight", next([s("Small hours", "2026-12-23T00:10:00"), s("Bins", "2026-12-23T00:00:00")], "2026-12-22", 1439), "Next, at midnight tonight: Bins.");
    checkEq("and just after", next([s("Small hours", "2026-12-23T00:10:00"), s("Bins", "2026-12-24T00:00:00")], "2026-12-23", 2), "Next, at 12:10am today: Small hours.");
    checkEq("the year's end", next([s("New year", "2027-01-01T08:00:00")], "2026-12-31", 600), "Next, at 8am tomorrow: New year.");
    checkEq("another day", next([s("Filter", "2027-01-04T08:00:00")], "2026-12-22", 600), "Next, at 8am on Monday 4 January 2027: Filter.");
    // The night the clocks go forward (28 March 2027) and back (31 October 2027).
    checkEq("the night the clocks go forward", next([s("Seven", "2027-03-28T07:00:00"), s("Three", "2027-03-28T03:00:00")], "2027-03-27", 1430), "Next, at 3am tomorrow: Three.");
    checkEq("the morning after", next([s("Seven", "2027-03-28T07:00:00"), s("Three", "2027-03-28T03:00:00")], "2027-03-28", 190), "Next, at 7am today: Seven.");
    checkEq("the night they go back", next([s("Seven", "2027-10-31T07:00:00"), s("Half one", "2027-10-31T01:30:00")], "2027-10-30", 1430), "Next, at 1:30am tomorrow: Half one.");
    checkEq("Indigo's unset time and no time are not next", next([s("A", "0001-01-01T00:00:00"), s("B", null)], "2026-12-22", 600), "Nothing is due to run.");
    checkEq("a name with a digit and an at in it", next([s("Look at 9", "2026-12-22T19:00:00")], "2026-12-22", 600), "Next, at 7pm today: Look at 9.");
    checkEq("how many are on", [V.onWords([s("a")], "schedules"), V.onWords([s("a"), s("b")], "triggers"), V.onWords([s("a", 0, false)], "triggers")], ["1 schedule, and it is on", "All 2 triggers are on", "1 trigger, switched off"]);
}

console.log("\nthe rows");
{
    const long = "Lights the porch while the door is open and for a minute after it has shut again, but not by day.", stored = LISTS().variables[0].value;
    const p = await at("variables", LISTS({ variables: [...LISTS().variables, { id: 3, name: "notes", folder: "Hall", value: "x".repeat(400), cut: true, description: "" }, { id: 4, name: "letter", folder: "Hall", value: "This one is longer than that.", description: long }] }));
    const row = n => p.all("#content li").find(li => words(li).startsWith(n)), face = n => words(row(n).querySelector("summary") || row(n));
    checkEq("a stored time is a time", face("light_on_time"), "light_on_time Yesterday at 9:26pm");
    check("no long number on the face of the page", !/\d{9,}/.test(face("light_on_time")));
    checkEq("the row opens to the number", words(row("light_on_time").querySelector("details > div")), `Kept as ${stored}, a computer\u2019s way of writing that moment.`);
    checkEq("a short value stands at the end of the row, and one that cannot be changed says so", [words(row("boost_left").querySelector(".d-end")), words(row("boost_left").querySelector(".d-txt")), row("boost_left").querySelector("details")], ["15", "boost_left Read only Minutes", null]);
    checkEq("a cut one opens and says so", words(row("notes").querySelector("details > div")), "Only the start of a long value is shown.");
    check("a longer one stands under its name", !row("letter").querySelector(".d-end") && row("letter").querySelector(".u-val"));
    check("a long description is all there, cut by its looks alone", face("letter").endsWith(long) && row("letter").querySelector(".u-long"));
    const d = row("light_on_time").querySelector("details");
    d.open = true; await d.fire("toggle");
    d.querySelector("summary").focus();
    p.answers.automationLists = LISTS({ variables: LISTS().variables.map(v => Object.assign({}, v, v.id === 2 ? { value: "14" } : {})) });
    await p.poll();
    check("it is drawn open, not opened afterwards", /<details[^>]* open>/.test(p.el("content").innerHTML));
    check("an open row and the keyboard outlive a reading", / 14/.test(text(p, "content")) && p.one("#content details") !== d && p.one("#content details").open && p.doc.activeElement === p.one("#content summary"));
    checkEq("a folder's name with its count, no folder last", p.all("#content header").map(h => words(h)), ["Hall 1", "No folder 1"]);
}
{
    const p = await at("schedules");
    checkEq("a schedule in words, and one that is off", p.all("#content .d-txt").map(n => words(n)), ["Morning lights Every day at 7am. Next: tomorrow at 7am.", "Shed lamp Off On a repeating timer. It will not run.", "Once only On 24 December at 9am. Next: Thursday 24 December at 9am."]);
    const due = (r, min = 1113) => V.dueWords(Object.assign({ enabled: true, next: null }, r), "2026-12-22", min);
    checkEq("no next run", [due({}), due({ autoDelete: true }), due({ next: "2026-12-22T09:00:00" })], ["No time planned.", "It has no time to run and will delete itself after it does.", "No time planned: it was due today at 9am."]);
    const once = (day, r) => due(Object.assign({ once: day }, r));
    checkEq("a schedule for one date that has gone", [once("2026-06-06T13:00"), once("2026-12-22T18:00"), once("2026-06-06", { autoDelete: true }), once("2026-12-22T18:00", { next: "2026-12-22T18:00:00" })], Array(4).fill("That has passed."));
    checkEq("one to come, one that goes by the sun today, one just due, and one that is off", [once("2026-12-24T09:00", { next: "2026-12-24T09:00:00" }), once("2026-12-22"), once("2026-12-22T18:32"), once("2026-06-06T13:00", { enabled: false })],
            ["Next: Thursday 24 December at 9am.", "No time planned.", "No time planned.", "It will not run."]);
    const which = w => p.one(`#which button[data-which="${w}"]`);
    await which("off").click();
    checkEq("Switched off", [text(p, "count"), p.all("#content li").length, which("off").getAttribute("aria-pressed"), which("all").getAttribute("aria-pressed"), p.win.location.search], ["1 of 3 schedules.", 1, "true", "false", "?show=schedules"]);
    p.el("search").value = "lamp porch"; await p.el("search").fire("input");
    checkEq("with a search", [text(p, "count"), text(p, "content")], ["0 of 3 schedules.", "Nothing matches that search."]);
    p.el("search").value = ""; await p.el("search").fire("input");
    p.answers.automationLists = LISTS({ schedules: LISTS().schedules.slice(0, 1) });
    await p.poll();
    checkEq("none is", text(p, "content"), "None is switched off.");
    await p.all("#tabs button")[0].click();
    checkEq("Variables have no such choice", [p.el("which").hidden, p.all("#content li").length], [true, 2]);
    const q = await at("triggers", LISTS({ hidden: 2, unread: 1 }));
    checkEq("what is left out is said", text(q, "count"), "2 items are set not to show in remote clients and left out. 1 item could not be read and is left out.");
}
{
    const many = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, name: "T" + i, folder: "F" + (i < 5 ? 0 : i), enabled: true, when: "When it does.", description: "" }));
    const p = await at("triggers", LISTS({ triggers: many }));
    const cols = p.all("#content .d-stack").map(c => c.querySelectorAll("h2").map(h => words(h)));
    checkEq("the folders keep their order, down one column and then the other", cols.flat(), ["F0", "F5", "F6", "F7", "F8", "F9", "F10", "F11"]);
    check("of about the same length", cols.length === 2 && cols[0].length >= 2 && cols[0].length <= 4, JSON.stringify(cols));
}

console.log("\nthe hour that comes twice");
{
    // 31 October 2027: 1:30am British Summer Time is 00:30Z, and 1:30am again 01:30Z.
    const day = z => ({ ymd: "2027-10-31", min: 60 + new Date(z).getUTCMinutes(), ms: Date.parse(z) }), s = Date.parse("2027-10-31T01:30:00Z") / 1000;
    const second = { name: "Second", enabled: true, next: "2027-10-31T01:30:00", nextAt: s }, first = { name: "First", enabled: true, next: "2027-10-31T01:40:00", nextAt: s - 3000 };
    const due = (r, z) => { const d = day(z); return V.dueWords(r, d.ymd, d.min, d.ms); };
    checkEq("1:50 the first time: the run at 1:30 the second time is to come", due(second, "2027-10-31T00:50:00Z"), "Next: today at 1:30am.");
    checkEq("1:35 the second time: it has gone", due(second, "2027-10-31T01:35:00Z"), "No time planned: it was due today at 1:30am.");
    checkEq("and the first 1:40 comes before the second 1:30", V.answer("schedules", { schedules: [second, first] }, "", day("2027-10-31T00:35:00Z")).h1, "Next, at 1:40am today: First.");
    const p = await at("schedules", LISTS({ schedules: [Object.assign({ id: 7, folder: "", when: "Every day at 1:30am.", description: "" }, second)] }), { at: Date.parse("2027-10-31T00:50:00Z") });
    checkEq("so on the page", top(p)[0], "Next, at 1:30am today: Second.");
}

console.log("\na long list");
{
    const many = Array.from({ length: 45 }, (_, i) => ({ id: 100 + i, name: "T" + i, folder: ["Attic", "Shed & \"Barn\"", ""][i % 3], enabled: i > 1, when: "When it does.", description: "" }));
    const p = await at("triggers", LISTS({ triggers: many })), folders = () => p.all("#content details.d-folder"), sum = i => folders()[i].querySelector("summary");
    const search = async t => { p.el("search").value = t; await p.el("search").fire("input"); };
    checkEq("more than 40: each folder is shut, with its name and its count", folders().map(d => [words(d.querySelector("summary")), d.open]), [["Attic 15", false], ["Shed & \"Barn\" 15", false], ["No folder 15", false]]);
    const cols = () => p.all("#content .d-stack").map(c => c.querySelectorAll("h2").map(h => words(h))), before = cols();
    await sum(1).click(); await folders()[1].fire("toggle"); sum(1).focus();
    p.answers.automationLists = LISTS({ triggers: many.map(t => Object.assign({}, t, { when: "When it will." })) });
    await p.poll();
    checkEq("one that was opened outlives a reading, with the keyboard, and moves nothing", [folders().map(d => d.open), p.doc.activeElement === sum(1), cols()], [[false, true, false], true, before]);
    await search("t3");
    checkEq("what a search finds is in sight", [folders().length, p.all("#content li").length], [0, 11]);
    await search("t");
    checkEq("also when it finds more than 40", [folders().length, p.all("#content li").length], [0, 45]);
    await search("");
    await p.one('#which button[data-which="off"]').click();
    checkEq("and so are the few that are switched off", [folders().length, p.all("#content li").length], [0, 2]);
    checkEq("40 or fewer are open", (await at("triggers", LISTS({ triggers: many.slice(0, 40) }))).all("#content details.d-folder").length, 0);
    checkEq("and so is one folder alone, of any length", (await at("triggers", LISTS({ triggers: many.map(t => Object.assign({}, t, { folder: "" })) }))).all("#content details.d-folder").length, 0);
}

console.log("\na press among those that are switched off");
{
    let now = AT;
    const tick = win => { win.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }; };
    const p = await at("schedules", LISTS(), { before: tick }), names = () => p.all("#content li .d-b").map(n => words(n)), press = b => p.one(b).click();
    const on = LISTS().schedules.map(s => Object.assign({}, s, s.id === 12 ? { enabled: true } : {}));
    p.answers.automationControl = q => ({ ok: true, enabled: q.op !== "off" });
    await press('button[data-op="run"][data-id="11"]'); await settle();
    await press('#which button[data-which="off"]');
    checkEq("a row that is on and was run in the other list does not stand here", names(), ["Shed lamp"]);
    p.one('button[data-op="on"][data-id="12"]').focus();
    p.answers.automationLists = LISTS({ schedules: on });
    await press('button[data-op="on"][data-id="12"]'); await settle();
    check("switched on, it stays with its words and the keyboard", names().join() === "Shed lamp" && /Switched on at 6:33pm\./.test(text(p, "content")) && p.doc.activeElement.id === "b-schedules-12-flip", text(p, "content"));
    now += 90000; await p.poll();
    checkEq("after a minute too, while the keyboard is on it", names(), ["Shed lamp"]);
    p.el("search").focus(); await p.poll();
    checkEq("then it goes", [names(), text(p, "content")], [[], "None is switched off."]);
    p.answers.automationLists = LISTS();
    await p.poll();
    p.answers.automationLists = LISTS({ schedules: on });
    await press('button[data-op="on"][data-id="12"]'); await settle();
    await press('#which button[data-which="all"]'); await press('#which button[data-which="off"]');
    checkEq("the other choice lets it go at once", names(), []);
}

console.log("\nwho else opens it");
{
    const g = await open("automation.html", { at: AT, config: { apiKey: "" }, store: { dash_guest: "made-up" }, answers: { automationLists: LISTS() } });
    await g.poll();
    checkEq("a guest: a sentence, no lists, and nothing asked", [top(g), g.el("bar").hidden, g.sent, g.went], [["This page needs the house\u2019s own key.", "A guest\u2019s device cannot see it."], true, [], []]);
}

console.log("\nthe page's source");
check("it stands on the shared parts alone", !/dashboards-bridge|class="(?:card|badge|hint|topbar)\b|bridge-stack|dn-narrow/.test(SRC));
check("the search says what it is, in the box and to a screen reader", /<input id="search"[^>]*aria-label="Search" placeholder="Search"/.test(SRC) && /data-icon="search"/.test(SRC));
check("Stored as has gone", !/Stored as/.test(SRC));
console.log("\nlarge letters on a small phone");
{
    // At 320 px and 130% the three tabs stood side by side by breaking a word, "Schedule / s 30". A tab that has no room goes under the others.
    const phone = SRC.split("@media (max-width:699px)")[1].split("</style>")[0];
    check("the tabs go on to a second line sooner than break a word", /\.u-bar>\.d-choice\{[^}]*flex-wrap:wrap/.test(phone) && /\.u-bar>\.d-choice button\{flex:auto/.test(phone));
}

done();
