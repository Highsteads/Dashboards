// Filename:    test_energy_first_reading.mjs
// Description: What the pages about energy and money show while a first reading
//              has not come: the shape of an answer with nothing claimed in it,
//              and the rest of the page out of sight, not a sheet of dashes and
//              empty charts. And how long a first reading is waited for. What
//              each says when none comes is held where the page is run whole:
//              test_money_page.mjs, test_energy_page.mjs, test_sessions_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0 (24-12-2026: Money and The whole bill in place of Cost)
//
// Run: node tests/test_energy_first_reading.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

console.log("before a first reading");
for (const page of ["money.html", "bill.html"]) {
    const p = await openPage(page, { answer: () => new Promise(() => {}) }), src = read(page);
    await p.pass(3000);
    checkEq(`${page}: the shape of an answer, one line that says it is asking, and nothing else`,
            [p.has("#ans-title .d-skel"), p.one("#parts").hidden, /\u00a3|\u2014|\bNaN\b/.test(p.text("#content"))], [true, true, false]);
    check(`${page}: no word in it says it is loading, and no box stands in for a figure`, !/Loading&#8230;|Loading the|Waiting for today|\bskel\b/.test(src.replace(/d-skel|h-skel-title/g, "")));
}

console.log("\nhow long a reading is waited for");
{
    // 3.109.3: a slow first answer left the page empty until its next poll.
    const asks = page => [...read(page).matchAll(/(live|economics|get)\((?:"bills", \{\}, )?\{ pendingMs: (\d+) \}\)/g)].map(m => [m[1], Number(m[2])]);
    checkEq("Money and The whole bill wait for theirs", [asks("money.html"), asks("bill.html")], [[["live", 15000], ["get", 15000]], [["economics", 60000], ["get", 15000]]]);
    check("and for the record, which takes some seconds after a restart", ["money.html", "bill.html"].every(f => /message\("savingsReport", \{\}, \{ pendingMs: 180000 \}\)/.test(read(f))));
}
// Battery plan asks through energy-feed.js, which asks through DashUI.message: how long it waits is battery-page.js's.
check("the plan is waited for too, by the one shared asker", /patient = \{ pendingMs: PENDING_MS \}/.test(read("battery-page.js")) && /feed\.get\('plan', null, patient\)/.test(read("battery-page.js")) && !/sigen_pending/.test(read("plan.html")));

done();
