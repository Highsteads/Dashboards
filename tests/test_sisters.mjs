// Filename:    test_sisters.mjs
// Description: The pages rebuilt in 3.115.0, opened side by side in the same
//              trouble: a key that is refused, a plugin that is restarting, a
//              house that does not answer, words the plugin gave, a guest. The
//              same thing is said in the same words and the same order: the
//              sentence at the top ends in a full stop, the line under it says
//              why and then when it is asked again, or where to sign in.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_sisters.mjs   (exit 0 = pass)

import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { open, failed, words, settle } from "./lib/syspage.mjs";
import { PAGES, read } from "./lib/page.mjs";

const ASKS = ["alerts.html", "automation.html", "system-health.html", "settings.html", "wifi.html", "wifi-ap.html"];
const LISTS = ["wifi.html", "wifi-ap.html"];                       // these read Indigo's own list of devices
/* The page as it stands when every question it asks ends in `e`. */
async function inTrouble(file, e) {
    let bad = null;
    const p = await open(file, { search: LISTS.includes(file) ? "?id=5" : "", answers: new Proxy({}, { get: () => e }), api: { observeAll(draw, ms, no) { bad = no; } } });
    if (bad) bad(e);
    await p.poll(); await settle();
    return { p, title: words(p.el("ans-title")), line: words(p.el("ans-line")), link: p.one("#ans-line a") };
}

console.log("a key that is refused: one sentence, and where to sign in");
for (const file of ASKS) {
    const { title, line, link } = await inTrouble(file, failed("HTTP 401", 401));
    checkEq(file, [title, line, link && link.getAttribute("href")], ["The house refused this device's key.", "Open This screen to sign this device in again.", "menu.html#screen"]);
}

console.log("\nno answer: what is missing, why, and when it is asked again");
const NONE = { "alerts.html": "The rules could not be read.", "automation.html": "The lists could not be read.", "settings.html": "The settings could not be read.", "system-health.html": "No reading yet.", "wifi.html": "No reading yet.", "wifi-ap.html": "No reading yet." };
for (const [why, e] of [["The house did not answer.", failed("HTTP 500", 500)], ["The house did not answer.", failed("network error: Load failed")], ["The Dashboards plugin is restarting.", failed("HTTP 503", 503)],
    ["The Dashboards plugin is restarting.", failed("the Dashboards plugin is restarting", 0, { sent: false })], ["The disk is full.", failed("The disk is full.", 500)]])
    for (const file of ASKS) {
        const { p, title, line } = await inTrouble(file, e), again = file === "settings.html" ? "" : line.slice(why.length);
        checkEq(file + ", " + e.message, [title, line.slice(0, why.length)], [NONE[file], why]);
        check(file + " asks again, or gives a button that does", file === "settings.html" ? words(p.el("again-btn")) === "Try again" : /^ This page asks again every (?:few|\d+) seconds\.$/.test(again), line);
    }

console.log("\na page that has an answer keeps it, and says of when it is");
{
    const AT = Date.UTC(2026, 11, 22, 16, 56), said = (e, bare) => { const w = OLD.p.run("window"); return w.DashUI.oldWords(e, AT, AT + 60000, bare); };
    const OLD = await inTrouble("alerts.html", failed("HTTP 500", 500));
    checkEq("the words", [said(failed("HTTP 500", 500)), said(failed("HTTP 503", 503)), said(failed("HTTP 503", 503), true)],
            ["The house has not answered since 4:56pm. This is what it said then.", "The Dashboards plugin is restarting. This is what it said at 4:56pm.", "This is what it said at 4:56pm."]);
    checkEq("every page that keeps one asks for them there", ["alerts.html", "automation.html", "health-view.js", "wifi-view.js"].filter(f => !/oldWords\(/.test(read(f))), []);
    checkEq("and none has a sentence of its own for it", [...ASKS, "alerts-view.js", "automation-view.js", "health-view.js", "wifi-view.js"].filter(f => /has not answered since|This is what it said|last read failed|be read again/.test(read(f))), []);
}

console.log("\nthe sentence at the top is a sentence");
for (const file of [...ASKS, "setup.html", "guest.html"]) {
    const src = read(file), said = [...src.matchAll(/<h1[^>]*>([^<$]+)<\/h1>/g)].map(m => m[1]);
    checkEq(file + ": as it stands in the page", said.filter(s => !/[.?!]$/.test(s)), []);
}
checkEq("none of them says why in words of its own", ASKS.filter(f => /HTTP \$\{|function (?:why|sayWhy|noAnswer|whyNot)\b/.test(read(f))), []);
checkEq("nor the time: DashNav.clockWords is the one clock", [...ASKS, "alerts-view.js", "health-view.js", "wifi-view.js"].filter(f => /toLocaleTimeString|getHours\(\) *(?:%|<|>|\+ *["'`])/.test(read(f))), []);
checkEq("a fault in the drawing is said alike", LISTS.concat("system-health.html").filter(f => !read(f).includes('"This page could not show the reading."') || !read(f).includes('"Loading it again may help."')), []);

done();
