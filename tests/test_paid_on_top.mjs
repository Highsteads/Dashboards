// Filename:    tests/test_paid_on_top.mjs
// Description: Axle's part of the page Paid on top, its totals and its one list
//              of payments, on made-up money: an event that is not settled is
//              never £0.00, a credit is never an event, money taken out may
//              have either sign, the parts of a sentence add up, and an old
//              free hour keeps the day it was paid. Then the page itself.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.1

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { at, claim, down, free, ledger, nextEvent, NOW, octopus, payment, report, settled, was, words } from "./lib/sessions.mjs";

const V = words(), NONE = { windows: [], upcoming: [], history: [], token_balance: null, points_balance: null, free_hour_credits: [] };
const ok = (more = {}) => ({ state: "idle", active: false, api_status: "OK", next_event: null, ...more });
const say = r => [r.when, r.kind, r.energy, r.worth, [r.result, r.note].filter(Boolean).join(", ")].join(" | ");
const hours = (start, more) => ({ start: settled(start, 1).start, end: settled(start, 1).end, ...more });

/* What was paid: £60 + £14 of Axle's that count, £20 and £6 of it that do not, and £8.50 of free hours. */
const EXTRAS = [
    payment("other", "2026-03-20", 20, { counted: false, why: "not earned by the kit", label: "Referred Credit" }),
    payment("grid_event", "2026-03-25", 6, { counted: false, why: "no record that day", ...hours("2026-03-25 18:00") }),
    payment("grid_event", "2026-04-10", 60, hours("2026-04-10 18:00")),
    payment("top_up", "2026-11-30", 9, { start: "2026-11-01T00:00:00+00:00", end: "2026-11-30T23:59:59+00:00" }),
    payment("free_hour", "2026-11-08", 6, { paid: "2026-11-12", start: null, end: null }),
    payment("grid_event", "2026-12-02", 4, hours("2026-12-02 18:00")),
    payment("free_hour", "2026-12-05", 2.5, { paid: "2026-12-09", start: null, end: null }),
    payment("grid_event", "2026-12-10", 1, { kwh: null, start: "2026-12-10T10:49:28+00:00", end: null }),
];
/* What /api/vpp says of a ledger file that cannot be read. */
const UNREAD = { lifetime_gbp: null, available_gbp: null, withdraw_threshold_gbp: null, can_withdraw: null, by_kind: { events_gbp: 0, top_ups_gbp: 0, other_gbp: 0, withdrawals_gbp: 0 }, balance_behind_gbp: null, events_pending: 0, month_to_date_gbp: null, events: [],
    axle_age_days: null, load_error: "JSONDecodeError: line 1", next_event: null, state: "idle", active: false, rate_per_kwh: 1 };
/* Money taken out of Axle, as the plugin's list has it: `gbp` with either sign, for nobody has seen one. */
const took = gbp => payment("other", "2026-12-21", gbp, { counted: false, why: "not earned by the kit", label: "withdrawal", start: "2026-12-21T10:00:00+00:00", end: null });
const paid = report(EXTRAS), before = report(EXTRAS, { old: true });

console.log("What is coming");
const answer = (more, oct = octopus(), now = NOW) => V.answer(oct, now, { ledger: ledger(), ...more });
checkIs("a grid event that is announced", answer({ vpp: ok({ next_event: nextEvent("2026-12-22 17:00") }) }).title, "A grid event is coming at 5pm today.");
checkIs("among Octopus's own, in their order", answer({ vpp: ok({ next_event: nextEvent("2026-12-22 17:00") }) }, octopus({ upcoming: [free("2026-12-22 15:00")] })).title, "A free hour is booked for 3pm today, and a grid event is coming at 5pm.");
checkIs("one that is on", answer({ vpp: ok({ next_event: nextEvent("2026-12-22 11:30") }) }).title, "A grid event is on until 12:30pm.");
checkIs("over at the minute it ends", answer({ vpp: ok({ next_event: nextEvent("2026-12-22 11:00") }) }).title, "Nothing is booked, and no grid event is announced.");
checkIs("Axle's feed is not heard yet: nothing is said of it", answer({}).title, "Nothing is booked.");
checkEq("a feed that was not read is no quiet day, and one miss is not called a failing feed", [answer({ vpp: ok({ api_status: "Timed out after 15s" }) })].map(a => [a.title, a.late]), [["Nothing is booked.", "Axle's feed of grid events could not be read when it was last tried, so a new event could come without a word here."]]);
checkIs("a house with Axle alone", answer({ vpp: ok() }, NONE).title, "No grid event is announced.");
checkIs("and its feed failing", answer({ vpp: ok({ api_status: "timeout" }) }, NONE).title, "Whether a grid event is coming is not known.");
checkIs("an old reading of one", V.answer(octopus(), NOW, { was: "9:12am", ledger: ledger(), vpp: ok({ next_event: nextEvent("2026-12-22 11:30") }) }).title, "At 9:12am a grid event was coming at 11:30am today.");
{
    const row = (e, more = {}) => V.coming(octopus(), null, NOW, { ledger: ledger(more), vpp: ok({ next_event: e }) }).map(x => [x.time, x.day, x.name, x.until, x.state, x.say, x.live].join(" | "))[0];
    checkIs("its row, with what it pays", row(nextEvent("2026-12-22 17:00")), "5pm | Today | Grid event | until 6pm |  | The battery sells to the grid in it. Axle pays £1.00 for each kWh more than it reckons the house would have sold anyway. | false");
    checkIs("one that fills the battery, with no price told", row(nextEvent("2026-12-22 11:30", { import_export: "import" }), { rate_per_kwh: null }), "Now |  | Grid event | until 12:30pm |  | The battery is filled from the grid in it. | true");
    const quiet = (more, oct = octopus()) => V.quiet(oct, NOW, { ledger: ledger(), ...more });
    checkEq("beside a free hour it is said that there is none, only where there is Axle and it was heard", [quiet({ vpp: ok() }), quiet({}), quiet({ vpp: ok({ api_status: "x" }) }), quiet({ vpp: ok({ next_event: nextEvent("2026-12-22 17:00") }) }), quiet({ vpp: ok(), ledger: {} }), quiet({ vpp: ok(), was: "9am" })],
        ["No grid event is announced.", "", "", "", "", ""]);
}

{
    const both = (oct, start = "2026-12-22 11:30", more = {}) => answer({ vpp: ok({ next_event: nextEvent(start) }) }, octopus(oct), more.now);
    checkIs("a grid event and a Saving Session that are on at once are both named", both({ upcoming: [down("2026-12-22 11:30")] }).title, "A Saving Session and a grid event are on until 12:30pm.");
    checkIs("each with its own end", both({ upcoming: [down("2026-12-22 11:15")] }).title, "A Saving Session is on until 12:15pm, and a grid event until 12:30pm.");
    checkIs("one that nobody has joined", both({ upcoming: [down("2026-12-22 11:30", { joined: false })] }).title, "A Saving Session that is not joined and a grid event are on until 12:30pm.");
    checkIs("free hours beside it", both({ upcoming: [free("2026-12-22 11:30"), free("2026-12-22 12:30")] }).title, "Free hours are on until 1:30pm, and a grid event until 12:30pm.");
    const next = both({ upcoming: [down("2026-12-22 11:30"), free("2026-12-22 15:00")] });
    checkEq("and what comes after them", [next.title, next.line.startsWith("A free hour is booked for 3pm today.")], ["A Saving Session and a grid event are on until 12:30pm.", true]);
    checkIs("also after one that the house has not joined", answer({}, octopus({ upcoming: [down("2026-12-22 11:30", { joined: false }), free("2026-12-22 15:00")] })).line.startsWith("A free hour is booked for 3pm today."), true);
}

console.log("\nWhat there is to collect");
{
    const axle = more => { const r = V.have(NONE, NOW, { ledger: ledger(more) })[0]; return [r.name, r.value, r.say].join(" | "); };
    checkIs("ready", axle(), "At Axle | £100.00 | Ready to withdraw. Nothing has been taken out yet.");
    checkIs("not enough yet", axle({ lifetime_gbp: 6.2, available_gbp: 6.2, can_withdraw: false }), "At Axle | £6.20 | You can withdraw it from £10.00. Nothing has been taken out yet.");
    const taken = v => axle({ available_gbp: 40, by_kind: { withdrawals_gbp: v } });
    checkEq("money that was taken out, whichever sign it has", [taken(-60), taken(60)], Array(2).fill("At Axle | £40.00 | Ready to withdraw. £60.00 taken out so far."));
    checkIs("less than was ever paid, and nobody has said why: nothing is claimed", axle({ available_gbp: 40 }), "At Axle | £40.00 | Ready to withdraw.");
    checkIs("payments that are newer than the balance", axle({ balance_behind_gbp: 3.87 }), "At Axle | £100.00 | Ready to withdraw. Nothing has been taken out yet. Its payments come to £3.87 more, so this balance is older than they are.");
    checkEq("figures not read for a week", [axle({ axle_age_days: 6.9 }), axle({ axle_age_days: 9.2 })].map(t => /Axle's figures were last read 9 days ago/.test(t)), [false, true]);
    checkIs("no balance is not nothing", axle({ available_gbp: null }), "At Axle | Not known | Axle has not given a balance.");
    checkIs("Axle stands before Octopus's", V.have(octopus(), NOW, { ledger: ledger() }).map(r => r.name).join(), "At Axle,OctoPoints,Owed for free hours,Free hours left to book");
    checkIs("a balance that is older than the payments, after money was taken out: SigenEnergyManager does not compare then", (() => { const r = V.have(NONE, NOW, { ledger: ledger({ lifetime_gbp: 98, available_gbp: 38, by_kind: { withdrawals_gbp: 60 } }), paid })[0]; return r.say; })(),
        "Ready to withdraw. £60.00 taken out so far. Its payments come to £2.00 more, so this balance is older than they are.");
    const brief = (e, more = {}) => V.have(NONE, NOW, { ledger: null, vpp: ok({ earnings: { lifetime_gbp: 100, available_gbp: 100, can_withdraw: true, events_pending: 0, age_days: 0, ...e } }), ...more }).map(r => [r.name, r.value, r.say, r.tone].join(" | "));
    checkEq("Axle's ledger could not be asked for: the status has the balance", brief(), ["At Axle | £100.00 | Ready to withdraw. Nothing has been taken out yet. | "]);
    checkEq("nor the balance, but there is an event to be settled", brief({ lifetime_gbp: null, available_gbp: null, events_pending: 1 }), ["At Axle | Not known | SigenEnergyManager has not said what is there. | "]);
    checkEq("a ledger that SigenEnergyManager cannot read is said, and is something for a person", V.have(NONE, NOW, { ledger: UNREAD, vpp: ok() }).map(r => [r.name, r.value, r.say, r.tone]), [["At Axle", "Not known", "SigenEnergyManager could not read its record of Axle's payments.", "warn"]]);
    checkEq("one that is damaged elsewhere still has its balance", V.have(NONE, NOW, { ledger: ledger({ load_error: "its 'local' entry is not a list" }) }).map(r => [r.value, r.tone]), [["£100.00", ""]]);
    checkEq("no Axle, no row", [V.have(NONE, NOW, {}).length, V.have(NONE, NOW, { ledger: { lifetime_gbp: null, events: [] } }).length], [0, 0]);
}

console.log("\nEvery payment");
{
    const events = [settled("2026-12-19 18:00", null), settled("2026-12-02 18:00", 4), { ...settled("2026-12-10 10:49", 1), end: null, paid_kwh: null }], history = [was.free("2026-12-05 09:00"), was.down("2026-12-08 17:00")];
    const all = V.list(octopus({ history }), NOW, { ledger: ledger({ events }), paid }).map(say);
    checkEq("newest first, each one once, with its hours, and why one is not counted", all, [
        "Sat 19 Dec, 6pm to 7pm | Grid event |  |  | Not settled yet",
        "Thu 10 Dec | Axle credit |  | £1.00 | Paid",
        "Tue 8 Dec, 5pm to 6pm | Saving Session | 2.0 kWh | 80p | Won, scored 11 Dec",
        "Sat 5 Dec, 9am to 10am | Free hour | 10.0 kWh | £2.50 | Credited 9 Dec",
        "Wed 2 Dec, 6pm to 7pm | Grid event | 4.0 kWh | £4.00 | Paid",
        "November | Axle top-up |  | £9.00 | Paid",
        "Sun 8 Nov | Free hour |  | £6.00 | Credited 12 Nov",
        "Fri 10 Apr, 7pm to 8pm | Grid event | 60.0 kWh | £60.00 | Paid",
        "Wed 25 Mar, 6pm to 7pm | Grid event | 6.0 kWh | £6.00 | Paid, not counted: it is from before these records",
        "Fri 20 Mar | Referral credit |  | £20.00 | Paid, not counted: the solar and battery did not earn it"]);
    const older = V.list(octopus({ history }), NOW, { ledger: ledger({ events }), paid: before }).map(say);
    checkEq("a plugin that sends no hours: from Axle's latest events, and else the day", [older[1], older[4], older[7]], ["Thu 10 Dec | Axle credit |  | £1.00 | Paid", all[4], "Fri 10 Apr | Grid event | 60.0 kWh | £60.00 | Paid"]);
    checkEq("and no more rows than that", [older.length, older.filter((r, i) => r !== all[i]).length], [10, 2]);
    checkEq("money taken out is no payment, whichever sign it has", [50, -50].map(v => V.list(NONE, NOW, { ledger: ledger(), paid: report([...EXTRAS, took(v)]) }).map(say)[0]), Array(2).fill("Mon 21 Dec | Taken out of Axle |  | £50.00 | Taken out"));
    checkIs("and is not the last thing that was paid", /The last was a grid event on 2 December/.test(V.answer(NONE, NOW, { ledger: ledger(), vpp: ok(), paid: report([EXTRAS[5], took(50)]) }).line), true);
    const one = (e, more = {}) => V.list(NONE, NOW, { ledger: ledger({ events: [e] }), ...more }).map(say)[0];
    check("an event that is not settled has no figure at all", !/£|0p/.test(one(settled("2026-12-19 18:00", null))) && !all.some(r => /£0\.00/.test(r)), one(settled("2026-12-19 18:00", null)));
    checkIs("one that was settled at nothing says so", one(settled("2026-12-19 18:00", 0)), "Sat 19 Dec, 6pm to 7pm | Grid event | 0.0 kWh | 0p | Paid nothing");
    checkIs("one the house stayed out of", one(settled("2026-12-19 18:00", null, { opted_out: true })), "Sat 19 Dec, 6pm to 7pm | Grid event |  |  | Opted out");
    checkEq("one that is on or to come is not over", [one(settled("2026-12-22 11:30", null)), one(settled("2026-12-22 17:00", null))], [undefined, undefined]);
    checkIs("a credit whose list has not come is no event either", one({ ...settled("2026-12-10 10:49", 1), end: null, paid_kwh: null }), "Thu 10 Dec | Axle credit |  | £1.00 | Paid");
    checkIs("a price that is missing", V.list(NONE, NOW, { paid: report([payment("grid_event", "2026-12-02", 4, { counted: false, why: "no price for that day" })]) }).map(say)[0], "Wed 2 Dec | Grid event | 4.0 kWh | £4.00 | Paid, not counted: there is no price for its day");
    checkIs("yesterday's, before the day is added up", V.list(NONE, NOW, { paid: report([payment("grid_event", "2026-12-22", 4, { counted: false, why: "no record that day" })]) }).map(say)[0], "Tue 22 Dec | Grid event | 4.0 kWh | £4.00 | Paid, not counted: its day is not added up yet");
}
{
    const day = (credits, more = {}, rows = [was.free("2026-12-05 14:00", { pence: 260 }), was.free("2026-12-05 09:00", { pence: 240 })]) => V.list(octopus({ history: rows, ...more }), NOW, { paid: report(credits.map(g => payment("free_hour", "2026-12-05", g, { paid: "2026-12-09" }))) }).map(r => r.worth + " " + r.result);
    checkEq("two hours of one day, a credit each: by the amount", day([2.4, 2.6]), ["£2.60 Credited 9 Dec", "£2.40 Credited 9 Dec"]);
    checkEq("one credit for the two: both were paid, and it is not told twice", day([5]), ["£2.60 Credited 9 Dec", "£2.40 Credited 9 Dec"]);
    checkEq("an amount that is not what was reckoned: what was paid", day([2.45], {}, [was.free("2026-12-05 09:00")]), ["£2.45 Credited 9 Dec"]);
    checkEq("while Octopus's claim is there, that says it", day([2.5], { free_hour_credits: [claim("2026-12-05 09:00", "short", { paid_p: 100, owed_p: 150 })] }, [was.free("2026-12-05 09:00")]), ["£2.50 Paid in part"]);
    // The credit of an hour whose own day has no record is dated by the plugin on the day it was paid.
    const loose = (credits, rows, more = {}) => V.list(octopus({ history: rows, ...more }), NOW, { paid: report(credits.map(([d, g]) => payment("free_hour", d, g, { paid: d }))) }).map(r => [r.when, r.worth, r.result].join(" | "));
    checkEq("a credit that has only the day it was paid belongs to the hour of that amount before it: one row", loose([["2026-12-09", 2.5]], [was.free("2026-12-05 09:00")]), ["Sat 5 Dec, 9am to 10am | £2.50 | Credited 9 Dec"]);
    checkEq("two of them", loose([["2026-12-09", 2.5], ["2026-12-09", 2.5]], [was.free("2026-12-05 09:00"), was.free("2026-12-06 09:00")]), ["Sun 6 Dec, 9am to 10am | £2.50 | Credited 9 Dec", "Sat 5 Dec, 9am to 10am | £2.50 | Credited 9 Dec"]);
    checkEq("not of another amount, nor of an hour after it, nor of one that is weeks older", [loose([["2026-12-09", 2.3]], [was.free("2026-12-05 09:00")]).length, loose([["2026-12-04", 2.5]], [was.free("2026-12-05 09:00")]).length, loose([["2026-12-20", 2.5]], [was.free("2026-12-05 09:00")]).length], [2, 2, 2]);
    checkEq("nor of one that has its own credit", V.list(octopus({ history: [was.free("2026-12-05 09:00")] }), NOW, { paid: report([payment("free_hour", "2026-12-05", 2.5, { paid: "2026-12-08" }), payment("free_hour", "2026-12-09", 2.5, { paid: "2026-12-09" })]) }).map(r => r.result), ["Credited", "Credited 8 Dec"]);
    const held = (state, more) => ({ free_hour_credits: [claim("2026-12-05 09:00", state, more)] });
    checkEq("while its claim is there, the claim's own credit says so", loose([["2026-12-09", 1]], [was.free("2026-12-05 09:00")], held("short", { paid_p: 100, owed_p: 150, credits: [{ id: "c", posted: "2026-12-09", amount_p: 100 }] })), ["Sat 5 Dec, 9am to 10am | £2.50 | Paid in part"]);
    checkEq("one that the claim does not know of is not hidden by it", loose([["2026-12-09", 2.5]], [was.free("2026-12-05 09:00")], held("awaiting")).length, 2);
    checkEq("without the list an old hour is only used", V.list(octopus({ history: [was.free("2026-12-05 09:00")] }), NOW, {}).map(r => r.result), ["Used"]);
}

console.log("\nWhat it came to");
{
    const text = s => s && [s.lead, s.figure + s.rest].filter(Boolean).join(" "), more = { ledger: ledger({ lifetime_gbp: 100 }), paid }, oct = octopus({ history: [was.down("2026-12-08 17:00"), was.free("2026-12-05 09:00")] });
    const pounds = t => [...t.matchAll(/£(\d+\.\d\d)/g)].map(m => Math.round(m[1] * 100)), all = text(V.sum(oct, NOW, more, ""));
    checkIs("all of it", all, "£82.50 paid on top since 1 April: £74.00 from Axle and £8.50 back for free hours. £7.50 of it this month.");
    checkIs("its parts are its whole", pounds(all)[1] + pounds(all)[2], pounds(all)[0]);
    checkIs("in the line at the top too", V.answer(oct, NOW, more).line.includes("£82.50 paid on top since 1 April, £7.50 of it this month."), true);
    // The line at the top has it: the list begins with what it is made of (paid 8 and 29 of 24 December).
    const split = m => { const s = V.sum(oct, NOW, { ...m, told: true }, ""); return text(s) + (s.then ? " " + text({ lead: "", ...s.then }) : ""); };
    checkIs("told already, it is split, with Axle's part by kind", split(more), "£74.00 from Axle: £64.00 for 2 grid events, £9.00 in monthly top-ups and a credit of £1.00. £8.50 back for 2 free hours.");
    checkEq("Axle's kinds come to its part, and the two parts to the total", (([axle, a, b, c, free]) => [a + b + c, axle + free])(pounds(split(more))), [7400, 8250]);
    checkEq("of one source: no figure is said again", [split({ paid: report([EXTRAS[2]]) }), split({ paid: report([EXTRAS[6]]) })], ["All of it is from Axle.", "All of it came back for 1 free hour."]);
    checkIs("and with Axle's record unread nobody says that it is all", split({ ledger: { load_error: "x" }, paid: report([EXTRAS[6]]) }), "£2.50 back for 1 free hour. What Axle has paid is not in it: SigenEnergyManager could not read its record.");
    checkEq("the line at the top says whether it has the total: not when it is old", [V.answer(oct, NOW, more).total, V.answer(oct, NOW, { ...more, was: "9:12am" }).total, V.answer(oct, NOW, { ledger: ledger() }).total], [true, false, false]);
    checkEq("of one kind", ["grid", "free", "session"].map(k => text(V.sum(oct, NOW, more, k))), ["£74.00 from Axle since 1 April: £64.00 for 2 grid events, £9.00 in monthly top-ups and a credit of £1.00.", "£8.50 back for 2 free hours since 8 November.",
        "Since 8 December they were worth 80p, all in OctoPoints."]);
    checkIs("the events and the rest are all of Axle's", pounds(text(V.sum(oct, NOW, more, "grid"))).slice(1).reduce((a, b) => a + b), 7400);
    checkIs("Axle's own total is explained, to the penny", V.adds(NOW, more), "Axle has paid £100.00 in all, and £74.00 of it is counted here. £20.00 was a referral credit, which the solar and battery did not earn. £6.00 was for 25 March, before these records begin.");
    check("what is not in the list yet is said", /The other £3\.00 is not in these records yet\.$/.test(V.adds(NOW, { ledger: ledger({ lifetime_gbp: 103 }), paid })), V.adds(NOW, { ledger: ledger({ lifetime_gbp: 103 }), paid }));
    const LAG = { ...payment("grid_event", "2026-12-20", 5, hours("2026-12-20 18:00")) }, late = V.adds(NOW, { ledger: ledger({ lifetime_gbp: 100 }), paid: report([...EXTRAS, LAG]) });
    checkIs("a balance that is older than the payments: the payments' own sum", late, "Axle has paid £105.00 in all, and £79.00 of it is counted here. £20.00 was a referral credit, which the solar and battery did not earn. £6.00 was for 25 March, before these records begin.");
    checkIs("whose parts are its whole", pounds(late).slice(1).reduce((a, b) => a + b), pounds(late)[0]);
    checkIs("and with every payment counted there is nothing to explain", V.adds(NOW, { ledger: ledger({ lifetime_gbp: 4 }), paid: report([EXTRAS[5], LAG]) }), "");
    checkEq("money taken out is no part of what was paid", [50, -50].map(v => V.adds(NOW, { ledger: ledger({ lifetime_gbp: 100 }), paid: report([...EXTRAS, took(v)]) }) === V.adds(NOW, more)), [true, true]);
    checkEq("nor of any total", ["", "grid", "free"].map(k => text(V.sum(oct, NOW, { ...more, paid: report([...EXTRAS, took(50)]) }, k)) === text(V.sum(oct, NOW, more, k))), [true, true, true]);
    checkIs("a payment that was taken back is in the sum too", V.adds(NOW, { ledger: ledger({ lifetime_gbp: 2 }), paid: report([EXTRAS[5], payment("other", "2026-12-04", -2, { counted: false, why: "not earned by the kit", label: "Correction" })]) }), "Axle has paid £2.00 in all, and £4.00 of it is counted here. \u2212£2.00 was \"Correction\", which the solar and battery did not earn.");
    const lone = { ledger: UNREAD, vpp: ok(), paid: report([EXTRAS[4], EXTRAS[6]]) };
    checkIs("Axle's record cannot be read: its part is missing, and nobody says that all was free hours", text(V.sum(oct, NOW, lone, "")), "£8.50 back for free hours since 1 April. £2.50 of it this month. What Axle has paid is not in it: SigenEnergyManager could not read its record.");
    check("at the top too", /£8\.50 paid on top since 1 April, £2\.50 of it this month, without what Axle has paid\./.test(V.answer(oct, NOW, lone).line), V.answer(oct, NOW, lone).line);
    checkIs("and before the list has come", text(V.sum(oct, NOW, { ledger: UNREAD }, "")), "Since 5 December they were worth £3.30: 80p in OctoPoints and £2.50 of free electricity. What Axle has paid is not in it: SigenEnergyManager could not read its record.");
    checkIs("where the list has Axle's payments all the same, nothing is missing", text(V.sum(oct, NOW, { ...more, ledger: UNREAD }, "")), all);
    checkEq("Axle has paid and the list has none of it", [text(V.sum(oct, NOW, { ...lone, ledger: ledger() }, "")), V.adds(NOW, { ...lone, ledger: ledger() })], ["£8.50 back for free hours since 1 April. £2.50 of it this month.", "Axle has paid £100.00 in all, and none of it is counted here. The other £100.00 is not in these records yet."]);
    checkEq("nothing to explain, or nothing to do it with", [V.adds(NOW, { ledger: ledger({ lifetime_gbp: 4 }), paid: report([EXTRAS[5]]) }), V.adds(NOW, { paid }), V.adds(NOW, { ledger: ledger() })], ["", "", ""]);
    checkIs("before the list has come: Axle's own total", text(V.sum(oct, NOW, { ledger: ledger() }, "")), "Axle has paid £100.00 in all, £4.00 of it this month.");
    checkIs("a month with nothing", text(V.sum(oct, NOW, { paid: report([EXTRAS[2]]) }, "")), "£60.00 paid on top since 1 April, all of it from Axle. None of it is from this month.");
    checkIs("no Axle: free hours alone", text(V.sum(oct, NOW, { paid: report([EXTRAS[6]]) }, "")), "£2.50 paid on top since 1 April, all of it back for free hours. £2.50 of it this month.");
    checkEq("the month is the house's, on the night it changes", ["2026-11-30T23:59:00Z", "2026-12-01T00:01:00Z"].map(t => /this month/.exec(text(V.sum(octopus(), Date.parse(t), { paid: report([EXTRAS[3]]) }, "")).replace("None of it is from this month", "")) !== null), [true, false]);
    checkEq("known: of either, not of neither", [V.known(NONE, { ledger: ledger() }), V.known(octopus(), {}), V.known(NONE, {}), V.known(NONE, { ledger: { lifetime_gbp: null, events: [] } })], [true, true, false, false]);
    checkEq("known by the status alone, by an event to be settled, by the list, and by a record that cannot be read", [{ vpp: ok({ earnings: { lifetime_gbp: 0 } }) }, { vpp: ok({ earnings: { lifetime_gbp: null, events_pending: 1 } }) }, { paid }, { ledger: UNREAD }, { paid: report([EXTRAS[6]]) },
        { vpp: ok({ earnings: { lifetime_gbp: null, events_pending: 0 } }) }].map(m => V.known(NONE, m)), [true, true, true, true, false, false]);
    const home = process.env.TZ, words2 = () => { const v = words(), m = { ...more, vpp: ok({ next_event: nextEvent("2026-12-23 00:00") }) }; return JSON.stringify([v.answer(oct, NOW, m), v.coming(oct, null, NOW, m), v.list(oct, NOW, m), v.sum(oct, NOW, m, ""), v.adds(NOW, m)]); }, here = words2(), there = [];
    for (const zone of ["Asia/Kolkata", "America/New_York", "Pacific/Kiritimati"]) { process.env.TZ = zone; there.push(words2() === here); }
    if (home === undefined) delete process.env.TZ; else process.env.TZ = home;
    checkEq("the same on a computer in another time zone", there, [true, true, true]);
}

console.log("\nThe page");
const MIN = 60000;
async function open(oct, { ledger: l = ledger(), vpp = ok(), list = paid, ...rest } = {}) {
    const h = { l, vpp, list };
    const p = await openPage("sessions.html", { at: NOW, ...rest, answer: (what, body) => {
        if (what === "savingsReport") return h.list;
        if (what !== "sigenApi") return 404;
        if (body.path === "vpp") return h.l;
        if (body.path === "plan") return 404;
        if (body.part === "live" && h.vpp && h.vpp.httpStatus) return h.vpp;
        return { stamp: "", whole: true, data: body.part === "live" ? { vpp: h.vpp } : oct };
    } });
    await p.pass(200);
    return Object.assign(p, { h, title: () => p.text("#ans-title"), rows: () => (p.has("#rows") ? p.all("#rows tbody tr").map(r => r.querySelectorAll("td").map(c => c.words)) : []),
        heads: () => p.all("#rows th").map(t => t.words), kinds: () => p.all("#kinds button").map(b => b.words + (b.getAttribute("aria-pressed") === "true" ? "*" : "")), asks: name => p.asked.filter(a => a[0] === name || (a[1] && a[1].path === name)).length });
}
const many = report(Array.from({ length: 12 }, (_, i) => payment("grid_event", `2026-11-${String(i + 1).padStart(2, "0")}`, 1 + i, hours(`2026-11-${String(i + 1).padStart(2, "0")} 18:00`))).concat(EXTRAS));
{
    const p = await open(octopus({ history: [was.down("2026-12-08 17:00"), was.free("2026-12-05 09:00")] }), { list: many });
    checkEq("the choice, and eight of all", [p.kinds(), p.rows().length, p.heads()], [["All*", "Free hours", "Saving Sessions", "Grid events"], 8, ["When", "What", "Energy", "Worth", "Result"]]);
    check("what is not in the total is said under the list", /£20\.00 was a referral credit.* What the Saving Sessions paid is in OctoPoints, and is in no total here\./.test(p.text("#o-past .s-note")), p.text("#o-past .s-note"));
    checkEq("the line at the top has the total, and the list begins with what it is made of, both parts (29)", [/£\d+\.\d\d paid on top since 1 April/.test(p.text("#ans-line")), /^(What was paid)?\s*£\d+\.\d\d from Axle: .* £\d+\.\d\d back for \w+ free hours?\./.test(p.text("#o-past").replace(/\s+/g, " ").trim()), /paid on top/.test(p.text("#o-past"))], [true, true, false]);
    await p.press(p.one("#all"));
    checkIs("all of them", p.rows().length, 12 + 8 + 1);
    p.one("#k-grid").focus();
    await p.press(p.one("#k-grid"));
    checkEq("Axle's alone, eight again, the keyboard still on it", [p.kinds()[3], p.rows().length, p.one("#all").words, p.rows().every(r => /Grid event|Axle|Referral/.test(r[1])), p.doc.activeElement.id], ["Grid events*", 8, "Show all 18", true, "k-grid"]);
    await p.press(p.one("#k-free"));
    checkEq("the free hours", [p.rows().map(r => r[4]), p.has("#all")], [["Credited 9 Dec", "Credited 12 Nov"], false]);
    await p.press(p.one("#k-session"));
    checkEq("a Saving Session has more to tell", [p.heads(), p.rows()], [["When", "What", "Usually", "This time", "Counted", "Worth", "Result"], [["Tue 8 Dec, 5pm to 6pm", "Saving Session", "4.0 kWh sold", "6.0 kWh sold", "2.0 kWh", "80p", "Won, scored 11 Dec"]]]);
    await p.pass(6 * MIN);
    checkEq("the choice stays through new answers; Axle is asked every five minutes, the payments every fifteen", [p.kinds()[2], p.asks("vpp"), p.asks("savingsReport")], ["Saving Sessions*", 2, 1]);
    await p.pass(10 * MIN);
    checkIs("so", p.asks("savingsReport"), 2);
    checkEq("nothing is ordered of the house", p.commands, []);
}
{
    const p = await open(NONE);
    checkEq("a house with Axle and no Octopus has the page", [p.title(), p.one("#parts").hidden, p.one("#o-past").hidden], ["No grid event is announced.", false, false]);
    const q = await open(null);
    checkEq("also where the manager sends no sessions at all", [q.title(), q.one("#parts").hidden], ["No grid event is announced.", false]);
}
{
    const p = await open(NONE, { ledger: 404, list: 404 });
    checkEq("a house with none of the three", [p.title(), p.one("#parts").hidden], ["Nothing is paid on top here.", true]);
    const refused = { httpStatus: 503, error: "SigenEnergyManager did not answer in time" };
    const alone = await open(NONE, { ledger: refused, list: 404, vpp: ok({ earnings: { lifetime_gbp: 100, available_gbp: 100, can_withdraw: true, events_pending: 0 } }) });
    checkEq("Axle alone, and its ledger refused: the page stands on the status", [alone.title(), alone.one("#parts").hidden, /AtAxle£100\.00/.test(alone.text("#o-have").replace(/\s+/g, ""))], ["No grid event is announced.", false, true]);
    const dumb = await open(NONE, { ledger: refused, list: 404 });
    checkEq("a request that fails is never nothing", [dumb.title(), dumb.text("#ans-line"), dumb.one("#parts").hidden], ["Whether anything is paid on top here is not known at the moment.", "SigenEnergyManager did not say what there is from Axle. This page keeps asking.", true]);
    dumb.h.l = ledger();
    await dumb.pass(MIN);
    checkEq("and it is asked again within the minute", [dumb.title(), dumb.one("#parts").hidden], ["No grid event is announced.", false]);
    const half = await open(NONE, { ledger: 404, list: 404, vpp: refused });
    checkIs("nor is it nothing where only the status could not be had", half.title(), "Whether anything is paid on top here is not known at the moment.");
    const older = await open(NONE, { ledger: { httpStatus: 503, error: "This version of SigenEnergyManager does not have this.", reason: "sem_older" }, list: 404 });
    checkIs("a manager that has no such ledger has answered", older.title(), "Nothing is paid on top here.");
    const q = await open(NONE, { ledger: new Promise(() => {}) });
    checkIs("which is not said before Axle has answered", q.has("#ans-title .d-skel"), true);
}
{
    const p = await open(octopus({ history: [was.free("2026-12-05 09:00")] }), { ledger: 404, vpp: null, list: 404 });
    checkEq("Octopus alone: no word of Axle in what is true now, and no choice of one", [p.title(), /Axle|grid event/i.test(p.text("#o-have") + p.text("#o-past")), p.has("#kinds"), p.rows().length], ["Nothing is booked.", false, false, 1]);
    check("the payments could not be read: said, and the rest stands", /The older payments could not be read just now\. This page keeps asking\./.test(p.text("#o-past")), p.text("#o-past"));
    p.h.list = paid;
    await p.pass(16 * MIN);
    check("and read later", /Credited 9 Dec/.test(p.text("#o-past")) && !/could not be read/.test(p.text("#o-past")), p.text("#o-past"));
}
{
    const p = await open(octopus({ upcoming: [down("2026-12-22 17:00")] }), { list: { httpStatus: 503, pending: true } });
    check("while they are being added up the page stands", p.title() === "A Saving Session is coming at 5pm today." && /£100\.00/.test(p.text("#o-have")), p.text("#content"));
    p.h.vpp = ok({ next_event: nextEvent("2026-12-22 18:00") });
    await p.pass(5 * MIN);
    checkIs("an event that is announced meanwhile", p.title(), "A Saving Session is coming at 5pm today, and a grid event is coming at 6pm.");
}
{
    const p = await open(NONE, { list: report([payment("other", "2026-12-02", 4, { counted: false, why: "<img src=x>", label: "<b id=\"x\">" })]) });
    checkEq("what Axle writes is text", [p.all("img").length, p.has("#x"), /<b id="x">/.test(p.text("#rows"))], [0, false, true]);
}
check("the page never draws under twelve pixels", !/font-size:\s*(?:[0-9]|1[01])px/.test(read("sessions.html")));
checkIs("(the clock of these tests)", at("2026-12-22 12:00"), NOW);

done();
