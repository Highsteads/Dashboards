// Filename:    test_alerts_settled_rows.mjs
// Description: What the Alerts page draws for a line of the event log, over
//              the shipped page run whole (test_alerts_page.mjs has the rest).
//
//              WHY IT EXISTS (18-09-2026): until today Log_Error_Watch MUTED
//              every "internal server error" IWS raised, because a plugin
//              restart 500s whatever a browser asks for while the loop is down.
//              That mute was path-blind, and measuring September showed only 26
//              of 112 such errors were anywhere near a restart — 84 of them
//              were one file the Dashboards plugin rewrites every few seconds.
//              So the mute went, replaced by a rule that has to find the
//              restart it blames, and the watch now marks those occurrences
//              `explained` rather than `muted`.
//
//              This card only ever knew about `muted`. Left alone it would
//              have painted every cascade row bright red with no marker — the
//              exact noise the rule exists to remove, arriving by a different
//              door. Three things are pinned:
//                1. a settled row (muted, answered, explained or, from 3.115.0,
//                   accepted) is under a fold and says WHICH of them it is;
//                2. an ordinary error is still red and says none of them;
//                3. the reason text is ESCAPED — it reaches the page from a
//                   rule label through innerHTML.
// Author:      CliveS & Claude Opus 5; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_alerts_settled_rows.mjs   (exit 0 = pass)

import { checkEq, check, done } from "./lib/check.mjs";
import { alertsPage, log, row, words } from "./lib/alerts_house.mjs";

/* The block of the page over one row, as the hourly check writes it. */
async function paint(more) {
    const p = await alertsPage({}, { answers: { logErrors: log([row(Object.assign({ message: "internal server error for request /x", count: 3 }, more))]) } });
    await p.poll();
    const place = id => ({ n: p.all(`#${id} li`).length, says: words(p.el(id)), red: p.all(`#${id} .d-bad`).length, html: p.html(id) });
    return { fresh: place("logwatch-rows"), settled: place("logwatch-settled"), fold: p.el("logwatch-old").hidden, says: words(p.el("logwatch-meta")) };
}

console.log("alerts.html: settled rows are folded away, not red, and say which they are");

// 1. each settled kind names itself, and is not among the new ones
for (const [flag, word] of [["muted", "muted"], ["recovered", "answered"], ["explained", "explained"], ["accepted", "accepted"]]) {
    const r = await paint({ [flag]: true });
    checkEq(`${flag}: under the fold, not among the new`, [r.fresh.n, r.settled.n, r.fold], [0, 1, false]);
    check(`${flag}: says "${word}"`, new RegExp(`Error, ${word}\\.`).test(r.settled.says), r.settled.says);
    checkEq(`${flag}: nothing red, and nothing new`, [r.settled.red, r.says], [0, "Nothing new in the log."]);
}

// 2. an ordinary error is red and says none of them
{
    const r = await paint({});
    check("plain error is red, and says so in a word", r.fresh.red === 1 && /Error\. Web Server, 3 times/.test(r.fresh.says), r.fresh.says);
    checkEq("plain error is not under the fold, which is not there", [r.settled.n, r.fold], [0, true]);
    check("and says none of the four", !/muted|answered|explained|accepted/.test(r.fresh.says));
}

// 3. the explained reason is shown, and escaped
{
    check("reason is shown", /explained: a wedge after a plugin restart\./.test((await paint({ explained: true, reason: "a wedge after a plugin restart" })).settled.says));
    const bad = await paint({ explained: true, reason: '<img src=x onerror="alert(1)">' });
    check("reason is escaped", !bad.settled.html.includes("<img") && bad.settled.html.includes("&lt;img"), bad.settled.html);
}

// 4. no reason leaves no stray mark behind
check("no reason, no dangling colon", /Error, explained\. Web Server/.test((await paint({ explained: true, reason: "" })).settled.says));

done();
