// Filename:    tests/test_sessions_page.mjs
// Description: Paid on top, whole, on made-up sessions: what it
//              asks for and how often, what it shows of them, eight of the past
//              ones and then all, and what it says when the house is silent,
//              has no SigenEnergyManager or refuses the key.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { at, claim, down, free, NOW, octopus, plan, was } from "./lib/sessions.mjs";

const MIN = 60000;
/* oct may be changed as the test goes on; `fails` is what the house answers in its place. */
async function open(oct, { given = plan("2026-12-22 12:00", 30), fails = null, older = false, ...rest } = {}) {
    const h = { oct, plan: given, fails };
    const p = await openPage("sessions.html", { at: NOW, ...rest, answer: (what, body) => {
        if (what !== "sigenApi") return 404;
        if (h.fails) return h.fails;
        if (body.path === "plan") return h.plan || 404;
        return older ? { battery: { soc_pct: 50 }, octopus_sessions: h.oct } : { stamp: "", whole: true, data: h.oct };
    } });
    return Object.assign(p, { h, says: () => [p.text("#ans-title"), p.text("#ans-line")], asks: part => p.asked.filter(a => a[0] === "sigenApi" && (a[1].part || a[1].path) === part).length,
        card: title => { const s = p.all("section").find(x => x.querySelector("header h2").words === title); return s ? s.querySelector(".d-card").words : ""; },
        rows: () => (p.has("#rows") ? p.all("#rows tbody tr").map(r => r.children.map(c => c.words)) : []) });
}
// One a day from 1 to 11 December, a free hour on the 5th.
const eleven = Array.from({ length: 11 }, (_, i) => (i === 4 ? was.free("2026-12-05 09:00") : was.down(`2026-12-${String(i + 1).padStart(2, "0")} 17:00`)));

{
    const p = await open(null, { fails: new Promise(() => {}) });
    checkEq("before the house has answered, nothing is claimed", [p.has("#ans-title .d-skel"), p.text("#ans-line"), p.one("#parts").hidden], [true, "Asking the house", true]);
}
{
    const p = await open(octopus({ upcoming: [free("2026-12-23 08:00"), down("2026-12-22 17:00", { joined: false })], history: eleven }));
    await p.pass(200);
    checkEq("the answer", p.says(), ["A Saving Session at 5pm today is not joined yet.", "A free hour is booked for 8am tomorrow."]);
    checkEq("what is not joined yet is amber", p.all("#o-coming .s-ask").map(e => e.words), ["not joined"]);
    check("what is coming", /^5pm Today Saving Session until 6pm, not joined It pays nothing unless you join it in the Octopus app\. Each kWh less than usual would pay 40p\. 8am Tomorrow Free hour until 9am, booked In a free hour /.test(p.card("Coming up")), p.card("Coming up"));
    check("what there is", /^OctoPoints 4,000 .* Owed for free hours Nothing Every free hour is settled\. Free hours left to book 2 .*\.$/.test(p.card("To collect")), p.card("To collect"));
    checkIs("the way on", p.one("#o-coming a").getAttribute("href"), "plan.html");
    checkEq("the latest eight", [p.rows().length, p.rows()[0], p.rows()[6]], [8, ["Fri 11 Dec, 5pm to 6pm", "Saving Session", "2.0 kWh", "80p", "Won, scored 14 Dec"], ["Sat 5 Dec, 9am to 10am", "Free hour", "10.0 kWh", "£2.50", "Used"]]);
    check("and what all of them came to", p.card("What was paid").startsWith("Since 1 December they were worth £10.50: £8.00 in OctoPoints and £2.50 of free electricity."), p.card("What was paid"));
    checkEq("each figure knows its column, for a phone and for a screen reader", [p.one("#rows").getAttribute("role"), p.one("#rows tbody td[data-l=\"Energy\"]").words, p.one("#rows tbody td").getAttribute("role")], ["table", "2.0 kWh", "cell"]);
    checkEq("and its row, by when it was", [...new Set(p.all("#rows tbody tr").map(r => { const h = r.children[0]; return [h.localName, h.getAttribute("scope"), h.getAttribute("role"), r.querySelectorAll("th").length].join(); }))], ["th,row,rowheader,1"]);
    const button = () => p.one("#all");
    checkEq("the rest can be opened", [button().words, button().getAttribute("aria-expanded"), button().getAttribute("aria-controls")], ["Show all 11", "false", "rows"]);
    await p.press(button());
    checkEq("all of them", [p.rows().length, button().words, button().getAttribute("aria-expanded")], [11, "Show the latest eight", "true"]);
    p.one("details").setAttribute("open", ""); p.doc.fire(p.one("details"), "toggle");
    p.h.oct = octopus({ history: [...eleven, was.down("2026-12-22 10:00")] });
    await p.pass(MIN + 100);
    checkEq("a new answer leaves open what the reader has opened", [p.rows().length, p.one("details").open, p.says()[0]], [12, true, "Nothing is booked."]);
    checkEq("with nothing booked that part is not there", [p.one("#o-coming").hidden, p.one("#o-coming").words, p.one("#o-have").hidden], [true, "", false]);
    await p.press(button());
    checkIs("and it closes again", p.rows().length, 8);
    checkEq("nothing is ordered of the house", p.commands, []);
}
{
    const p = await open(octopus({ upcoming: [free("2026-12-23 08:00")], history: eleven.slice(0, 8) }), { given: plan("2026-12-22 12:00", 30, t => (t[1] === "8" && t[0] === "0" ? { importKwh: 5, socStartPct: 40, socEndPct: 60 } : {})) });
    await p.pass(200);
    check("what the plan does in a free hour", /About 10 kWh should come in for nothing, and take the battery from 40% to 60%\./.test(p.card("Coming up")), p.card("Coming up"));
    checkIs("eight need no button", p.has("#all"), false);
    checkEq("one question for the sessions, one for the plan", [p.asks("octopus_sessions"), p.asks("plan")], [1, 1]);
    await p.pass(4 * MIN);
    checkEq("the sessions once a minute, the plan every five", [p.asks("octopus_sessions"), p.asks("plan")], [5, 1]);
    await p.pass(2 * MIN);
    checkEq("so", [p.asks("octopus_sessions"), p.asks("plan")], [7, 2]);
    p.h.plan = null;
    await p.pass(5 * MIN);
    check("a plan that cannot be had takes nothing away", p.says()[0] === "A free hour is booked for 8am tomorrow." && /Free hour until 9am, booked/.test(p.card("Coming up")));
    p.doc.hidden = true; p.doc.visibilityState = "hidden"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false });
    const before = p.asks("octopus_sessions");
    await p.pass(10 * MIN);
    checkIs("nothing is asked for while nobody can see it", p.asks("octopus_sessions"), before);
    checkIs("and the page is left as it is", p.says()[0], "A free hour is booked for 8am tomorrow.");
    p.doc.hidden = false; p.doc.visibilityState = "visible"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false });
    await p.pass(100);
    checkEq("shown again it asks at once, and does not call its reading old meanwhile", [p.asks("octopus_sessions"), p.says()[0]], [before + 1, "A free hour is booked for 8am tomorrow."]);
}
{
    const p = await open(octopus({ upcoming: [free("2026-12-22 12:05")] }));
    await p.pass(200);
    checkEq("nothing past, no table; no plan asked for what is not coming", [p.card("What was paid"), p.asks("plan")], ["", 1]);
    await p.pass(5 * MIN);
    checkEq("a session begins by the clock", [p.says()[0], /^Now Free hour until 1:05pm/.test(p.card("Coming up"))], ["A free hour is on until 1:05pm.", true]);
    p.h.fails = new Error("network error");
    await p.pass(5 * MIN);
    checkEq("the house is silent: the time of the reading, and nothing that says now", [p.says(), /Now/.test(p.text("#content"))],
        [["At 12:05pm a free hour was booked for 12:05pm today.", "Nothing has come from the house since. This page keeps asking."], false]);
    p.h.fails = null;
    await p.pass(MIN);
    checkIs("and heard again", p.says()[0], "A free hour is on until 1:05pm.");
}

// ── houses that lack something ──────────────────────────────────────────────
const why = async (fails, more = {}) => { const p = await open(null, { fails, ...more }); await p.pass(200); return [p.says(), p.one("#parts").hidden, p.has("#ans-title .d-skel")]; };
checkEq("no SigenEnergyManager", await why({ httpStatus: 503, ok: false, reason: "sem_absent", error: "SigenEnergyManager is not installed" }), [["Nothing to show yet.", "SigenEnergyManager is not installed. This page keeps asking."], true, false]);
checkEq("one that does not answer", await why({ httpStatus: 502, ok: false, error: "bad gateway" }), [["Nothing to show yet.", "SigenEnergyManager is not answering. This page keeps asking."], true, false]);
checkEq("no house at all", await why(new Error("Failed to fetch")), [["Nothing to show yet.", "The house is not answering. This page keeps asking."], true, false]);
{
    const p = await open(octopus({ upcoming: [down("2026-12-22 17:00")] }), { older: true });
    await p.pass(200);
    checkIs("a plugin that sends whole replies is read too", p.says()[0], "A Saving Session is coming at 5pm today.");
}
{
    const p = await open({ windows: [], next_start: null, upcoming: [], history: [], token_balance: null, points_balance: null, free_hour_credits: [] });
    await p.pass(200);
    checkEq("a manager without sessions: said, and no empty cards", [p.says()[0], /needs version 5\.116 or later/.test(p.says()[1]), p.one("#parts").hidden, p.asks("plan")], ["Nothing is paid on top here.", true, true, 0]);
}
{
    const p = await open(octopus({ token_balance: null, points_balance: null, upcoming: [free("2026-12-23 08:00")] }));
    await p.pass(200);
    checkEq("nothing known of tokens or points: the part closes up", [p.card("To collect"), p.one("#o-have").hidden, p.card("Coming up") !== ""], ["", true, true]);
}
{
    const p = await open(octopus({ history: [was.free("2026-12-13 11:00")], free_hour_credits: [claim("2026-12-06 13:00", "late", { days_waiting: 16 })] }));
    await p.pass(200);
    checkEq("a late credit stands at the top, in amber", [p.one("#ans-line .s-ask").words, p.all("#o-have .s-ask").map(e => e.words)], ["Octopus still owes £2.50 for free hours.", ["£2.50", "Sunday 6 December, 1pm to 2pm."]]);
}
{
    const p = await open(octopus({ upcoming: [free("2026-12-23 08:00", { direction: "<img src=x>" })], free_hour_credits: [claim("2026-12-06 13:00", "late", { other_credits: [{ posted: "2026-12-10", amount_p: 5, title: "<b id=\"x\">" }] })] }));
    await p.pass(200);
    checkEq("what Octopus writes is text", [p.all("img").length, p.has("#x"), /<img src=x>/.test(p.text("#o-coming")), /<b id="x">/.test(p.text("#o-have"))], [0, false, true, true]);
}
{
    const p = await open(octopus(), { fails: 401 });
    await p.pass(200);
    const first = [p.says()[1], p.went];
    await p.pass(MIN);
    checkEq("a refused key is said, and after three refusals it is asked for again", [first, p.went], [["The house refused this device's key. This page keeps asking.", ""], "index.html"]);
}
{
    const p = await open(octopus(), { config: { apiKey: "" } });
    await p.pass(200);
    checkEq("a device without a key goes Home and asks nothing", [p.went, p.asked.length], ["index.html", 0]);
}
{
    const p = await open(octopus(), { html: read("sessions.html").replace('<script src="dashboards-ui.js"></script>', m => m + `<script>window.DashFeatures = { sigenAbsent: name => { window.leaves = name; return true; } };</script>`) });
    await p.pass(MIN);
    checkEq("a house without SigenEnergyManager is told which page it was, and asks for nothing", [p.win.leaves, p.asked.length], ["Paid on top", 0]);
}
checkIs("(the clock of these tests)", at("2026-12-22 12:00"), NOW);

done();
