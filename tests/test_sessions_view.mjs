// Filename:    tests/test_sessions_view.mjs
// Description: Octopus's part of the words of Paid on top (sessions-view.js) on
//              made-up sessions: what is booked, joined or not, on now or over,
//              what the house will do in it, what is left and owed, and what
//              the past ones paid. By the house's clock, wherever the reader is.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { at, claim, down, free, HOUR, NOW, octopus, plan, was, words } from "./lib/sessions.mjs";

const V = words(), title = (upcoming, more = {}, now = NOW, opts) => V.answer(octopus({ upcoming, ...more }), now, opts).title;
const line = (upcoming, more = {}, now = NOW, opts) => V.answer(octopus({ upcoming, ...more }), now, opts).line;

// ── the answer ──────────────────────────────────────────────────────────────
checkIs("a free hour that is booked", title([free("2026-12-23 08:00")]), "A free hour is booked for 8am tomorrow.");
checkIs("a second on the same day needs no day", title([free("2026-12-23 08:00"), free("2026-12-23 15:00")]), "A free hour is booked for 8am tomorrow, and another for 3pm.");
checkIs("one on another day has it", title([free("2026-12-22 15:00"), free("2026-12-26 08:30")]), "A free hour is booked for 3pm today, and another for 8:30am on Saturday.");
checkIs("two hours without a gap are one stretch", title([free("2026-12-26 13:00"), free("2026-12-26 14:00")]), "Two free hours are booked for 1pm to 3pm on Saturday.");
checkIs("and a stretch after an hour", title([free("2026-12-26 09:00"), free("2026-12-26 13:00"), free("2026-12-26 14:00")]), "A free hour is booked for 9am on Saturday, and two more for 1pm to 3pm.");
checkIs("more than two are counted", title(["08:00", "11:00", "13:00", "15:00"].map(t => free("2026-12-23 " + t))), "A free hour is booked for 8am tomorrow, another for 11am, and two more after that.");
checkIs("a Saving Session that is joined", title([down("2026-12-22 17:00")]), "A Saving Session is coming at 5pm today.");
checkIs("two kinds", title([down("2026-12-22 17:00"), free("2026-12-23 12:00")]), "A Saving Session is coming at 5pm today, and a free hour is booked for noon tomorrow.");
checkIs("six days away it has its date", title([free("2026-12-28 08:00")]), "A free hour is booked for 8am on 28 December.");
checkIs("and in another year its year", title([free("2026-01-02 08:00".replace("2026", "2027"))], {}, at("2026-12-26 12:00")), "A free hour is booked for 8am on 2 January 2027.");
checkIs("further than eight days away there is nothing", title([free("2027-01-02 08:00")]), "Nothing is booked.");
checkIs("a free hour that is offered and not booked is not told", title([free("2026-12-23 08:00", { joined: false })]), "Nothing is booked.");

{
    const ask = [down("2026-12-23 17:00", { joined: false }), free("2026-12-23 08:00")];
    checkEq("a Saving Session that is not joined comes first, for a person has to act", [title(ask), line(ask)],
        ["A Saving Session at 5pm tomorrow is not joined yet.", "A free hour is booked for 8am tomorrow."]);
    const full = [down("2026-12-23 17:00", { joined: false, capacity: "FULL" })];
    checkIs("unless Octopus has no places left", title(full), "Nothing is booked.");
}
checkIs("one that is on", title([free("2026-12-22 11:30")]), "A free hour is on until 12:30pm.");
checkIs("and what comes after it", title([free("2026-12-22 11:30"), free("2026-12-22 15:00")]), "A free hour is on until 12:30pm, and another is booked for 3pm.");
checkIs("two hours that are on", title([free("2026-12-22 11:30"), free("2026-12-22 12:30"), down("2026-12-22 17:00")]), "Free hours are on until 1:30pm, and a Saving Session is coming at 5pm.");
checkIs("a Saving Session that is on and was not joined", title([down("2026-12-22 11:30", { joined: false })]), "A Saving Session is on until 12:30pm, and the house has not joined it.");
checkIs("to the minute it ends", title([free("2026-12-22 11:00")]), "Nothing is booked.");
checkIs("and from the minute it begins", title([free("2026-12-22 12:00")]), "A free hour is on until 1pm.");
checkIs("a kind Octopus may think of later", title([free("2026-12-23 08:00", { direction: "SOMETHING_NEW" })]), 'A session called "SOMETHING_NEW" is coming at 8am tomorrow.');
checkIs("a Power Up", title([down("2026-12-23 13:00", { direction: "TURN_UP" })]), "A Power Up is coming at 1pm tomorrow.");

{
    const over = [was.down("2026-12-21 18:00"), was.free("2026-12-13 11:00")], last = (r, more) => line([], { history: [r], ...more });
    checkIs("nothing to come: the last one", last(over[0]), "The last was a Saving Session yesterday, which paid 80p.");
    check("which is still being scored", last(was.down("2026-12-20 16:00", { results: "CALCULATING", points: null, pence: null })).startsWith("The last was a Saving Session on Sunday, which Octopus is still scoring."));
    check("which was missed", last(was.down("2026-12-14 16:00", { results: "FAIL", points: 0, pence: 0 })).startsWith("The last was a Saving Session on 14 December, which was missed."));
    check("a free hour", last(over[1]).startsWith("The last was a free hour on 13 December, worth £2.50."));
    checkEq("the hours and the points left are in To collect, and not here as well", [line([], { token_balance: 3 }), line([free("2026-12-23 08:00")])], ["", ""]);
    const late = V.answer(octopus({ history: over, free_hour_credits: [claim("2026-12-06 13:00", "late"), claim("2026-12-13 11:00", "short", { paid_p: 100, owed_p: 150 }), claim("2026-12-20 13:00", "awaiting")] }), NOW);
    checkEq("a credit that is late or short is said first, and what is merely waited for is not", [late.late, late.line],
        ["Octopus still owes £4.00 for free hours.", "The last was a Saving Session yesterday, which paid 80p."]);
}
{
    const none = V.answer(octopus({ token_balance: null, points_balance: null }), NOW);
    checkEq("a manager that has none", [none.title, /needs version 5\.116 or later/.test(none.line), V.known(null), V.known({}), V.known(octopus())], ["Nothing is paid on top here.", true, false, false, true]);
    checkIs("an older manager has only the windows it joined", V.answer({ windows: [{ ...down("2026-12-22 17:00") }] }, NOW).title, "A Saving Session is coming at 5pm today.");
}
{
    const old = { was: "9:12am" }, on = [free("2026-12-22 11:30"), free("2026-12-22 15:00")];
    checkEq("an old reading: its time, and nothing is said to be on", [title(on, {}, NOW, old), line(on, {}, NOW, old)],
        ["At 9:12am a free hour was booked for 11:30am today, and another for 3pm.", "Nothing has come from the house since. This page keeps asking."]);
    checkIs("one that was not joined", title([down("2026-12-22 17:00", { joined: false })], {}, NOW, old), "At 9:12am a Saving Session at 5pm today was not joined yet.");
    checkIs("and nothing", title([], {}, NOW, old), "At 9:12am nothing more was booked.");
    checkEq("nor in the list", V.coming(octopus({ upcoming: on }), null, NOW, old).map(x => [x.time, x.day, x.live]), [["11:30am", "Today", false], ["3pm", "Today", false]]);
    checkIs("a claim with nothing left to pay is not owed", V.answer(octopus({ free_hour_credits: [claim("2026-12-06 13:00", "late", { owed_p: 0 })] }), NOW).late, "");
    checkIs("a late credit waits for a new reading", V.answer(octopus({ free_hour_credits: [claim("2026-12-06 13:00", "late")] }), NOW, old).late, "");
}

// ── what is coming up ───────────────────────────────────────────────────────
const rows = (upcoming, p, now = NOW) => V.coming(octopus({ upcoming }), p, now).map(x => [x.time, x.day, x.name, x.until, x.state, x.say, x.tone].join(" | "));
const night = plan("2026-12-22 12:00", 24, t => (t === "08:00" ? { socStartPct: 40, socEndPct: 60, importKwh: 6 } : t === "08:30" ? { socStartPct: 60, socEndPct: 80, importKwh: 6 }
    : t === "17:00" || t === "17:30" ? { importKwh: 0, exportKwh: 2 } : {}));
checkEq("a free hour, and what the plan does in it", rows([free("2026-12-23 08:00")], night), ["8am | Tomorrow | Free hour | until 9am | booked | About 12 kWh should come in for nothing, and take the battery from 40% to 80%. | "]);
checkEq("without a plan nothing is said of it", rows([free("2026-12-23 08:00")], null), ["8am | Tomorrow | Free hour | until 9am | booked |  | "]);
checkEq("nor where the plan covers half of it", rows([free("2026-12-23 11:30")], plan("2026-12-22 12:00", 24, t => (t === "11:30" ? { importKwh: 6 } : {}))), ["11:30am | Tomorrow | Free hour | until 12:30pm | booked |  | "]);
checkEq("nor from a plan that is out of date", rows([free("2026-12-23 08:00")], { ...night, madeAt: "2026-12-22T06:00:00+00:00" }), ["8am | Tomorrow | Free hour | until 9am | booked |  | "]);
checkEq("in a free hour that is half gone, what is left of it", rows([free("2026-12-23 08:00")], { ...night, madeAt: "2026-12-23T08:29:00+00:00" }, at("2026-12-23 08:30")),
    ["Now |  | Free hour | until 9am |  | About 6 kWh more should come in for nothing, and take the battery from 60% to 80%. | "]);
checkEq("a Saving Session that is joined", rows([down("2026-12-22 17:00")], night), ["5pm | Today | Saving Session | until 6pm | joined | The house should buy nothing, and sell about 4 kWh. Each kWh less than usual pays 40p. | "]);
checkEq("one the plan buys in", rows([down("2026-12-22 17:00")], plan("2026-12-22 12:00", 12, () => ({ importKwh: 0.5 }))), ["5pm | Today | Saving Session | until 6pm | joined | The house should buy about 1 kWh in it. Each kWh less than usual pays 40p. | "]);
checkEq("one that is not joined is amber, with what to do", rows([down("2026-12-22 17:00", { joined: false })], night),
    ["5pm | Today | Saving Session | until 6pm | not joined | It pays nothing unless you join it in the Octopus app. Each kWh less than usual would pay 40p. | warn"]);
checkEq("one that cannot be joined any more is not", rows([down("2026-12-22 17:00", { joined: false, capacity: "FULL" }), down("2026-12-22 11:30", { joined: false })], night),
    ["Now |  | Saving Session | until 12:30pm | not joined | It pays nothing, because the house has not joined it. | ", "5pm | Today | Saving Session | until 6pm | not joined | Octopus has no places left in it at the moment. | "]);
checkEq("less than ten points a kWh", rows([down("2026-12-22 17:00", { points: 4 })], null), ["5pm | Today | Saving Session | until 6pm | joined | Each kWh less than usual pays 0.5p. | "]);
checkEq("a Power Up, and a kind not heard of", rows([down("2026-12-24 13:00", { direction: "TURN_UP" }), down("2026-12-29 09:00", { direction: "NEW" })], night),
    ["1pm | Thursday | Power Up | until 2pm |  | It asks for more to be used, so the battery is left alone. | ", '9am | Tue 29 Dec | Session called "NEW" | until 10am |  | The battery is left alone. | ']);

// ── what there is ───────────────────────────────────────────────────────────
{
    const said = (more, now = NOW) => V.have(octopus(more), now).map(r => [r.name, r.value, r.say, r.tone].join(" | "));
    checkEq("hours, points and what is owed", said({ token_balance: 5, points_balance: 6000 }), ["OctoPoints | 6,000 | Worth £7.50, once you redeem them in the Octopus app. | ", "Owed for free hours | Nothing | Every free hour is settled. | ",
        "Free hours left to book | 2 | From 5 tokens: two buy an hour, and each Saving Session won earns one. | "]);
    checkEq("one token", said({ token_balance: 1, points_balance: null }).slice(1), ["Free hours left to book | 0 | From 1 token: two buy an hour, and each Saving Session won earns one. | "]);
    checkEq("an account that says nothing of them", said({ token_balance: null, points_balance: null }), []);
    checkEq("no balance and a claim", said({ token_balance: null, points_balance: null, free_hour_credits: [claim("2026-12-20 13:00", "awaiting")] }), ["Owed for free hours | £2.50 | Waiting for Octopus to credit it. | "]);
    checkEq("a late one is amber", said({ free_hour_credits: [claim("2026-12-06 13:00", "late", { days_waiting: 16 }), claim("2026-12-20 13:00", "measuring", { kwh: null, expected_p: null, owed_p: null })] }).slice(1, 2),
        ["Owed for free hours | £2.50 and more being worked out | Waiting for Octopus to credit it. | warn"]);
    const c = V.have(octopus({ free_hour_credits: [claim("2026-12-06 13:00", "late", { days_waiting: 16, other_credits: [{ posted: "2026-12-10", amount_p: 500, title: "Referral" }] }),
        claim("2026-12-13 11:00", "paid", { paid_p: 250, owed_p: 0, credits: [{ id: "c", posted: "2026-12-18", amount_p: 250, title: "", reason: "", hour: "h 2026-12-13 11:00" }] })] }), NOW)[1].claims;
    checkEq("a sentence for each day that is owed, with its times as people say them; one that is paid is in the list below", c.map(x => [x.head, x.tone]), [["Sunday 6 December, 1pm to 2pm", "warn"]]);
    check("and what it says", /used 10 kWh at 25\.0p, so Octopus owes £2\.50\. Still not paid after 16 days\./.test(c[0].text) && /£5\.00 on 10 December \(Referral\)/.test(c[0].others), JSON.stringify(c));
    // Nothing owed: one short line, the last payment, and no list of what is over.
    const paid = (date, posted, more) => claim(date + " 11:00", "paid", { paid_p: 527, owed_p: 0, credits: posted.map((p, i) => ({ id: "c" + i, posted: p, amount_p: 527 / posted.length, title: "", reason: "", hour: null })), ...more });
    const owed = (...claims) => { const r = V.have(octopus({ free_hour_credits: claims }), NOW)[1]; return [r.value, r.say, r.claims.length]; };
    checkEq("nothing owed: what Octopus paid last, and when", owed(paid("2026-12-13", ["2026-12-17"])), ["Nothing", "Octopus paid the last £5.27 on 17 December.", 0]);
    checkEq("the later of two, in whichever order they come, whatever is not due", [owed(paid("2026-12-13", ["2026-12-17"]), paid("2026-12-06", ["2026-12-09"], { paid_p: 250 })), owed(paid("2026-12-06", ["2026-12-09"], { paid_p: 250 }), claim("2026-12-20 13:00", "nothing_due", { owed_p: 0 }), paid("2026-12-13", ["2026-12-17"]))].map(x => x[1]), Array(2).fill("Octopus paid the last £5.27 on 17 December."));
    checkEq("paid on two days, and on a day that is not known", [owed(paid("2026-12-13", ["2026-12-15", "2026-12-17"]))[1], owed(paid("2026-12-13", []))[1]], ["Octopus paid the last £5.27 by 17 December.", "Every free hour is settled."]);
    checkEq("one paid beside one still owed: what is owed", owed(paid("2026-12-13", ["2026-12-17"]), claim("2026-12-20 13:00", "awaiting")).slice(0, 2), ["£2.50", "Waiting for Octopus to credit it."]);
    checkEq("a payment has its line though the tokens are not known", said({ token_balance: null, points_balance: null, free_hour_credits: [paid("2026-12-13", ["2026-12-17"])] }),
        ["Owed for free hours | Nothing | Octopus paid the last £5.27 on 17 December. | "]);
}

// ── what they paid ──────────────────────────────────────────────────────────
{
    const history = [was.down("2026-12-21 18:00", { results: "CALCULATING", points: null, pence: null, energy_delta_kwh: null, baseline_kwh: null, consumption_kwh: null, results_set_at: null }),
        was.free("2026-12-13 11:00"), was.down("2026-12-16 18:00"), was.down("2026-12-15 18:00", { results: "PARTIAL_SUCCESS", points: 80, pence: null, energy_delta_kwh: 0.25, baseline_kwh: 1, consumption_kwh: 0.02 }),
        was.down("2026-12-14 18:00", { results: "FAIL", points: 0, pence: 0, energy_delta_kwh: 0 }), down("2026-12-23 17:00", { status: "UPCOMING" })];
    const say = r => [r.when, r.kind, r.usual, r.actual, r.counted, r.worth, [r.result, r.note].filter(Boolean).join(", "), r.tone].join(" | ");
    const list = V.past(octopus({ history }), NOW);
    checkEq("newest first, and only what is over", list.map(say), [
        "Mon 21 Dec, 6pm to 7pm | Saving Session |  |  |  |  | Being scored | ",
        "Wed 16 Dec, 6pm to 7pm | Saving Session | 4.0 kWh sold | 6.0 kWh sold | 2.0 kWh | 80p | Won, scored 19 Dec | ",
        "Tue 15 Dec, 6pm to 7pm | Saving Session | 1.0 kWh bought | none | 0.3 kWh | 10p | Part won, scored 18 Dec | ",
        "Mon 14 Dec, 6pm to 7pm | Saving Session | 4.0 kWh sold | 6.0 kWh sold | 0.0 kWh | 0p | Missed, scored 17 Dec | ",
        "Sun 13 Dec, 11am to noon | Free hour |  | 10.0 kWh bought |  | £2.50 | Used | "]);
    checkEq("what they came to", V.worth(octopus({ history }), NOW), { lead: "Since 13 December they were worth", figure: "£3.40", rest: ": 90p in OctoPoints and £2.50 of free electricity." });
    checkIs("the sum is the sum of the rows", list.reduce((t, r) => t + (r.pence || 0), 0), 340);
    checkEq("of one kind", [V.worth(octopus({ history: history.slice(2, 3) }), NOW).rest, V.worth(octopus({ history: history.slice(1, 2) }), NOW).rest], [", all in OctoPoints.", ", all of it free electricity."]);
    checkEq("none that has been scored", [V.worth(octopus({ history: history.slice(0, 1) }), NOW), V.worth(octopus(), NOW), V.past(null, NOW)], [null, null, []]);
    const credit = (state, more) => { const r = V.past(octopus({ history: [was.free("2026-12-13 11:00")], free_hour_credits: [claim("2026-12-13 11:00", state, more)] }), NOW)[0]; return r.result + (r.tone ? ", " + r.tone : ""); };
    checkEq("what became of a free hour's credit", [credit("paid", { credits: [{ posted: "2026-12-18", hour: null }] }), credit("late", { days_waiting: 16 }), credit("late", { days_waiting: 1 }), credit("short"), credit("awaiting"), credit("measuring"), credit("nothing_due"), credit("a new word")],
        ["Credited 18 Dec", "Owed, 16 days, warn", "Owed, 1 day, warn", "Paid in part, warn", "Owed", "Being measured", "Nothing due", "Owed"]);
    checkIs("its own credit is known by its hour, while another of that day is owed", credit("short", { credits: [{ posted: "2026-12-17", hour: "h 2026-12-13 11:00" }] }), "Credited 17 Dec");
    checkEq("a row without a time is left out", V.past(octopus({ history: [{ ...was.down("2026-12-16 18:00"), start: null }] }), NOW), []);
    checkIs("last year's has its year", V.past(octopus({ history: [was.down("2026-12-31 17:00")] }), at("2027-01-05 12:00"))[0].when, "Thu 31 Dec 2026, 5pm to 6pm");
}

// ── by the house's clock ────────────────────────────────────────────────────
{
    const home = process.env.TZ, all = () => { const v = words(), o = octopus({ upcoming: [free("2026-12-23 00:00"), down("2026-12-23 17:00", { joined: false })], history: [was.down("2026-12-20 23:00"), was.free("2026-12-13 00:00")],
        free_hour_credits: [claim("2026-12-13 00:00", "paid", { credits: [{ posted: "2026-12-18", hour: null }] })] }); return JSON.stringify([v.answer(o, NOW), v.coming(o, night, NOW), v.have(o, NOW), v.past(o, NOW), v.worth(o, NOW)]); };
    const here = all(), there = {};
    for (const zone of ["Asia/Kolkata", "America/New_York", "Pacific/Auckland", "Pacific/Kiritimati"]) { process.env.TZ = zone; there[zone] = all() === here; }
    if (home === undefined) delete process.env.TZ; else process.env.TZ = home;
    checkEq("the same words on a computer in another time zone", there, { "Asia/Kolkata": true, "America/New_York": true, "Pacific/Auckland": true, "Pacific/Kiritimati": true });
    check("which say midnight", /for midnight tomorrow/.test(here) && /Sun 20 Dec, 11pm to midnight/.test(here), here.slice(0, 300));
    checkIs("a house elsewhere has its own", words("America/New_York").answer(octopus({ upcoming: [free("2026-12-23 02:00")] }), NOW).title, "A free hour is booked for 9pm today.");
    // Summer time ends on Sunday 25 October 2026 at 2am: the day has 25 hours.
    const oct = octopus({ upcoming: [free("2026-10-25 08:00")] });
    checkIs("across the change of the clocks", V.answer(oct, Date.parse("2026-10-24T11:00:00Z")).title, "A free hour is booked for 8am tomorrow.");
}
checkIs("an hour is an hour", at("2026-12-22 13:00") - NOW, HOUR);

done();
