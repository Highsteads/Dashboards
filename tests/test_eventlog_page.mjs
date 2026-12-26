// Filename:    test_eventlog_page.mjs
// Description: The Event log page of 3.117.0, run whole over a made-up log: the
//              sentence at the top, lines by the minute, only what is new asked
//              for, Pause, hidden sources kept on this screen, a search that
//              the plugin answers in pieces, an answer to an older choice
//              dropped, midnight, and a failed question that is never read as
//              "there is nothing". A guest gets a sentence and asks nothing.
// Author:      CliveS & Claude Opus 5.6
// Date:        26-12-2026
// Version:     1.0
//
// Run: node tests/test_eventlog_page.mjs   (exit 0 = pass)

import path from "node:path";
import { createRequire } from "node:module";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES } from "./lib/home.mjs";
import { open, settle, failed, words } from "./lib/syspage.mjs";

const V = createRequire(import.meta.url)(path.join(PAGES, "eventlog-view.js"));
const row = (at, time, source, text, level = "") => ({ at, time, source, level, text });
const ROWS = [row(300, "21:11:19", "Purifier", "It has dropped off.", "warning"), row(200, "21:11:02", "Script", "Lamp <b>off</b>"), row(150, "21:11:01", "Script", "Plug off"), row(100, "09:05:00", "Z-Wave", "sent on")];
const reply = more => Object.assign({ ok: true, day: "2026-12-22", fresh: true, rows: ROWS, end: 400, oldest: 100, more: false, lines: 1662, errors: 1, warnings: 26, whole: true,
    sources: { Script: 900, "Z-Wave": 700, Purifier: 62 }, last: { time: "21:11:19", source: "Purifier", level: "warning" } }, more);
const none = more => reply(Object.assign({ fresh: false, rows: [], oldest: 400 }, more));
const page = async (answer, o) => { const p = await open("eventlog.html", Object.assign({ answers: { eventLog: answer } }, o)); await p.poll(); return p; };
const text = (p, id) => words(p.el(id)), top = p => [text(p, "ans-title"), text(p, "ans-line")], asked = p => p.sent.map(x => x[1]);

console.log("words");
{
    const a = r => { const x = V.answer(r); return [x.h1, x.line]; };
    checkEq("before the first reply", a(null), ["Reading the log.", ""]);
    checkEq("both", a(reply()), ["One error and 26 warnings today.", "The last was at 9:11pm, from Purifier. 1,662 lines since midnight."]);
    checkEq("one", a(reply({ errors: 0, warnings: 1 })), ["One warning today.", "It came at 9:11pm, from Purifier. 1,662 lines since midnight."]);
    checkEq("none", a(reply({ errors: 0, warnings: 0, last: null, lines: 1 })), ["No errors or warnings today.", "One line since midnight."]);
    checkEq("a flooded log still being counted claims nothing", a(reply({ whole: false }))[0], "Counting today\u2019s lines.");
    checkEq("just after midnight", a(reply({ lines: 0 })), ["Nothing has been logged today yet.", ""]);
    checkEq("the clock", ["00:05:00", "12:00:00", "23:59:59", "09:05:00"].map(V.clock), ["12:05am", "12:00pm", "11:59pm", "9:05am"]);
    checkEq("by the minute, and by who", V.minutes(ROWS).map(m => [m.time, m.parts.map(p => [p.source, p.lines.length])]), [["9:11pm", [["Purifier", 1], ["Script", 2]]], ["9:05am", [["Z-Wave", 1]]]]);
    checkEq("no switch moves when the counts do", V.sources({ a: 1, b: 9, c: 5 }, ["gone"], ["a", "b"]).map(s => s.name), ["a", "b", "c", "gone"]);
    const many = Array.from({ length: V.KEPT_MOST }, (_, i) => row(9000 - i, "10:00:00", "S", "x")), kept = V.added({ rows: many, oldest: 5, more: false }, none({ rows: ROWS }));
    checkEq("the oldest go, and can be asked for again", [kept.rows.length, kept.more, kept.oldest === kept.rows.at(-1).at], [V.KEPT_MOST, true, true]);
}

console.log("\nreading");
{
    const p = await page(reply());
    checkEq("the first question", p.sent, [["eventLog", { words: "", hide: [], bad: false }]]);
    checkEq("the answer", top(p)[0], "One error and 26 warnings today.");
    check("a line is words, never a page", !p.el("list").innerHTML.includes("<b>off") && text(p, "list").includes("Lamp <b>off</b>"), p.el("list").innerHTML);
    check("a warning is marked and named", /l-warning[^]*Purifier[^]*Warning/.test(p.el("list").innerHTML));
    p.answers.eventLog = none();
    await p.poll();
    checkEq("then only what is new", asked(p).at(-1), { words: "", hide: [], bad: false, day: "2026-12-22", from: 400 });
    p.answers.eventLog = none({ rows: [row(400, "21:12:00", "Script", "Brand new")], end: 450 });
    await p.poll();
    checkEq("a new line goes on top, once", [p.all("#list p").length, words(p.all("#list p")[0])], [5, "Brand new"]);
    p.answers.eventLog = failed("HTTP 500", 500);
    await p.poll();
    check("a question that fails keeps the list and says so", p.all("#list p").length === 5 && /has not answered since/.test(top(p)[1]), top(p)[1]);
    p.answers.eventLog = none({ end: 450 });
    await p.poll();
    check("and it is over when the house answers", !/not answered/.test(top(p)[1]) && asked(p).at(-1).from === 450);
    p.answers.eventLog = reply({ day: "2026-12-23", rows: [row(0, "00:00:01", "Script", "A new day")], lines: 1 });
    await p.poll();
    checkEq("midnight: the new day's list takes the place of the old", p.all("#list p").map(words), ["A new day"]);
}

console.log("\nstanding still");
{
    const p = await page(reply());
    await p.el("pause").click();
    p.answers.eventLog = none({ rows: [row(400, "21:12:00", "Script", "One")], end: 450 });
    await p.poll();
    p.answers.eventLog = none({ rows: [row(460, "21:13:00", "Script", "Three"), row(450, "21:13:00", "Script", "Two")], end: 500 });
    await p.poll();
    checkEq("paused: they wait, counted", [p.all("#list p").length, p.el("new-box").hidden, text(p, "new"), text(p, "pause"), asked(p).at(-1).from], [4, false, "3 new lines", "Paused", 450]);
    await p.el("pause").click();
    checkEq("let in, in order", [p.all("#list p").slice(0, 3).map(words), p.el("new-box").hidden], [["Three", "Two", "One"], true]);
}
{
    const p = await page(reply()), list = p.el("list");
    list.getBoundingClientRect = () => ({ top: -500 });
    p.answers.eventLog = none({ rows: [row(400, "21:12:00", "Script", "One")], end: 450 });
    await p.poll();
    checkEq("somebody reading further down is not moved", [p.all("#list p").length, text(p, "new")], [4, "1 new line"]);
    await p.el("new").click();
    checkEq("the button shows them", [words(p.all("#list p")[0]), p.el("new-box").hidden, p.el("bar").scrolled], ["One", true, 1]);
}

{
    const p = await page(reply({ more: true }));
    await p.el("pause").click();
    p.answers.eventLog = reply({ day: "2026-12-23", rows: [row(0, "00:00:01", "Script", "A new day")], lines: 1, errors: 0, warnings: 0, end: 60 });
    await p.poll();
    checkEq("past midnight a list that stands still keeps its own day's sentence", [top(p)[0], p.all("#list p").length, text(p, "new")], ["One error and 26 warnings today.", 4, "New lines"]);
    const n = p.sent.length;
    await p.one('[data-id="earlier"]').click();
    await settle();
    checkEq("and no line of the new day is put under it", [p.all("#list p").map(words), p.sent.length, top(p)[0]], [["A new day"], n, "No errors or warnings today."]);
}
{
    const p = await page(reply()), list = p.el("list");
    let held = true;
    p.win.getSelection = () => ({ isCollapsed: !held, anchorNode: list.childNodes[0], removeAllRanges() { held = false; } });
    p.answers.eventLog = none({ rows: [row(400, "21:12:00", "Script", "One")], end: 450 });
    await p.poll();
    checkEq("words being selected are left alone by a new line", [p.all("#list p").length, held], [4, true]);
    p.answers.eventLog = reply({ rows: ROWS.slice(0, 1) });
    await p.one('#which button[data-which="bad"]').click();
    await settle();
    checkEq("but a press is obeyed", [p.all("#list p").length, held], [1, false]);
}

console.log("\nchoosing");
{
    const p = await page(reply());
    await p.one('#which button[data-which="bad"]').click();
    await settle();
    checkEq("Warnings asks afresh", asked(p).at(-1), { words: "", hide: [], bad: true });
    await p.one('#src-side button[data-id="Z-Wave"]').click();
    await settle();
    checkEq("a source switched off is left out and kept by this browser", [asked(p).at(-1).hide, JSON.parse(p.store.dash_log_hidden), text(p, "src-words"), p.one('#src-phone button[data-id="Z-Wave"]').getAttribute("aria-checked")],
        [["Z-Wave"], ["Z-Wave"], "Z-Wave is hidden", "false"]);
    const again = await page(reply({ sources: { Script: 3 } }), { store: p.store });
    checkEq("it is still off next time, and can be switched on on a day it is silent", [asked(again)[0].hide, !!again.one('#src-side button[data-id="Z-Wave"]')], [["Z-Wave"], true]);
    for (const bad of ["{", '"x"', "[1,null]"]) checkEq("a broken note of it is no note: " + bad, asked(await page(reply(), { store: { dash_log_hidden: bad } }))[0].hide, []);
    checkEq("an address can ask for the warnings", asked(await page(reply(), { search: "?show=warnings" }))[0].bad, true);
}
{
    const p = await page(reply({ rows: [], oldest: 300, more: true })), n = p.sent.length;
    checkEq("nothing found yet is not nothing: it goes on looking", n > 1 && asked(p)[1].before, 300);
}
{
    let turn = 0;
    const p = await page(() => (turn++ ? none({ rows: [row(50, "08:00:00", "Script", "Found")], oldest: 0, more: false }) : reply({ rows: [], oldest: 300, more: true })));
    checkEq("and shows what the later piece holds", p.all("#list p").map(words), ["Found"]);
}
{
    const p = await page(reply({ more: true }));
    p.answers.eventLog = none({ rows: [row(50, "08:00:00", "Script", "Older")], oldest: 0, more: false });
    await p.one('[data-id="earlier"]').click();
    await settle();
    checkEq("Show earlier adds below", [asked(p).at(-1).before, words(p.all("#list p").at(-1)), !!p.one('[data-id="earlier"]')], [100, "Older", false]);
}
{
    const p = await page(reply());
    p.answers.eventLog = failed("HTTP 500", 500);
    await p.one('#which button[data-which="bad"]').click();
    await settle();
    check("a choice that could not be asked never says that there is none", !/There are no/.test(text(p, "list")) && /not answered/.test(top(p)[1]), text(p, "list"));
    p.answers.eventLog = reply({ rows: ROWS.slice(0, 1) });
    await p.poll();
    checkEq("it is asked again at the next round", [asked(p).at(-1).bad, "from" in asked(p).at(-1), p.all("#list p").length], [true, false, 1]);
}
{
    const p = await page(reply());
    const slow = []; p.win.DashUI.message = (name, body) => new Promise(r => slow.push([body, r]));
    p.one('#which button[data-which="bad"]').click(); await settle();
    p.one('#which button[data-which="all"]').click(); await settle();
    slow[1][1](reply()); await settle();
    slow[0][1](reply({ rows: ROWS.slice(0, 1) })); await settle();
    checkEq("an answer to an older choice is dropped", p.all("#list p").length, 4);
}

console.log("\nwho may");
{
    const p = await page(failed("HTTP 401", 401));
    check("a key that is refused: how to sign in", /key/.test(top(p)[0]) && /sign this device in/.test(top(p)[1]), top(p).join(" | "));
    const g = await page(reply(), { config: { apiKey: "" }, store: { dash_guest: "made-up" } });
    checkEq("a guest asks nothing", [g.sent.length, top(g)[0], g.el("bar").hidden], [0, "This page needs the house\u2019s own key.", true]);
}
done();
