// Filename:    tests/test_plan_page.mjs
// Description: Battery plan, whole, on made-up houses: the same sentence as
//              Now, the picture so far and to come, each step with its own
//              figure (F-052), tonight's charge as a sum that adds up (F-032),
//              sunrise, what the plan leaves out and the manager's own words;
//              the houses with no plan, an old one, a held one, no battery or
//              no mains; and battery-page.js: what it asks for, how often, and
//              when it draws.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { DOWN, MIN, NEVER, open as openAny } from "./lib/battery-house.mjs";
import { read } from "./lib/page.mjs";
import { HOUR } from "./lib/energy-house.mjs";

const NOW = "2026-12-10 09:48", open = (o, more) => openAny("plan.html", { now: NOW, ...o }, more);
const kwh = t => Number(String(t).replace("\u2212", "-").match(/-?[\d.]+/)[0]);
const steps = p => p.all("#steps li"), bold = li => li.querySelector(".d-b:not(.p-now)").words;
const ask = (p, name, ...more) => p.h.E[name](p.h.src, p.clock.now(), ...more);
const isoAt = ms => new Date(ms).toISOString();

console.log("A day with a plan");
{
    const p = await open(), head = ask(p, "head");
    checkEq("the sentence and the line are Now's own", p.says(), [head.say, head.line]);
    checkIs("nothing more to say of a good plan", p.note(), "");
    checkEq("every part is there", ["#ahead", "#next", "#charge", "#dawn", "#left", "#own"].map(p.shown), [true, true, true, true, true, true]);
    checkIs("the picture reaches this time tomorrow", p.text("#ahead-name"), "The battery until this time tomorrow");
    const pic = p.text("#level");
    check("its first line is what the day comes to", pic.startsWith(ask(p, "planTotals")), pic.slice(0, 120));
    check("what was and what is planned have their names", /So far The plan/.test(pic), pic.slice(0, 160));
    checkEq("the cheap and the dear hours by name and price, the reserve, and where it is now", ["Cheap 15p", "Peak 35p", "Kept back 15%", "Now 70%"].filter(w => !p.drawn().includes(w)), []);
    check("the lowest and the highest with their times, the day standing over them", /20% at 2am(?! tomorrow)/.test(p.drawn()) && /80% at 5am(?! tomorrow)/.test(p.drawn()), p.drawn());
    checkIs("and as a sentence for who cannot see it", p.text("#level-says"), ask(p, "level").say);
    checkIs("which the picture points to", p.one("#level [role=slider]").getAttribute("aria-describedby"), "level-says");

    checkEq("the hours under it are those at which the bands begin and end", ["2am", "5am", "4pm", "7pm"].filter(w => !p.drawn().includes(w)).concat(["3am", "6am", "9am", "6pm", "9pm"].filter(w => p.drawn().includes(w))), []);
    checkIs("the title is black on a day like any other", p.one("#ans-title").className, "");

    const list = ask(p, "steps");
    checkEq("a step for each of the plan's", steps(p).map(bold), list.map(s => s.say));
    checkEq("the one that runs is marked", steps(p).map(li => li.getAttribute("aria-current")), ["step", null, null, null, null]);
    checkIs("as now", steps(p)[0].querySelector(".p-when").words.replace(/ \d.*$/, ""), "Now, until");
    checkEq("each with its level", steps(p).map(li => li.querySelector(".p-when .d-dim").words), list.map(s => s.level));
    const sale = steps(p)[1];
    check("F-052: the reason under the sale gives no other amount than the sale", kwh(bold(sale)) === 6 && !/\bkWh\b/.test(sale.querySelector("p.d-dim").words.replace(/p a kWh/g, "")), sale.words);
    check("and does not begin with it over again", /^All that is spare/.test(sale.querySelector("p.d-dim").words), sale.querySelector("p.d-dim").words);
    checkIs("the charge that stands beside as a sum is not worked out twice", steps(p)[3].querySelectorAll("p").length, 1);

    const sum = p.rows("#charge"), v = Object.fromEntries(Object.entries(sum).map(([k, t]) => [k, kwh(t)]));
    checkIs("F-032: the charge is one figure, in the list and in the sum", kwh(bold(steps(p)[3]).replace(/ at .*/, "")), Math.round(v["Bought from the grid"]));
    check("what goes in adds up", Math.abs(v["For the house and what is promised"] + v["To sell at the peak"] + v["Kept back, in case more is used"] - v["Into the battery"]) < 0.001, JSON.stringify(sum));
    check("what is bought adds up", Math.abs(v["Into the battery"] + v["Used by the house meanwhile"] - v["Bought from the grid"]) < 0.001, JSON.stringify(sum));
    check("and what it costs", sum["What it costs"] === "about \u00a3" + (v["Bought from the grid"] * v.Price / 100).toFixed(2), JSON.stringify(sum));
    checkIs("the card's first figure is in bold", p.text("#charge p b"), "13 kWh");
    checkIs("sunrise in one sentence", p.text("#dawn p"), ask(p, "dawn").say);
    checkIs("what is left out, as a list of its own", p.text("#left-text"), "Grid events that have not been announced yet.");
    checkIs("the manager's words are closed", p.one("#own").open, false);
    const own = p.all("#own-text li").map(li => li.words);
    check("its decision, each step's reason as it wrote it, and the plan with when it was made", /^The decision now .*enough until morning/.test(own[0]) && own[2].includes("selling at 30.0p for a 10.0p margin") && /^The plan, made at 9:47am Running the house on its own\. The plan from now\./.test(own.at(-1)), own.join(" | "));
    checkEq("nothing is ordered of the house", p.commands, []);
    checkEq("nothing went wrong on the way", p.warnings, []);
}

console.log("\nOther hours");
for (const [name, o, first, now] of [["at 3am, as it charges", { now: "2026-12-10 03:10", level: 40 }, "Now, until 5am", /^Buying about/], ["at 5pm, as it sells", { now: "2026-12-10 17:05", level: 70 }, "Now, until 5:30pm", /^Buys about/],
    ["at 11pm", { now: "2026-12-10 23:00", level: 40 }, "Now, until 2am tomorrow", /^Buys about/]]) {
    const p = await open(o);
    check(name + ": what runs now, and the charge", steps(p)[0].words.startsWith(first) && now.test(p.text("#charge .d-card")), steps(p)[0].words + " | " + p.text("#charge .d-card").slice(0, 60));
    checkEq(name + ": Now's own words", p.says(), [ask(p, "head").say, ask(p, "head").line]);
}
{
    const q = await open({ now: "2026-12-10 05:10", level: 80, levelNow: 80 }), pic = q.drawn();
    check("a highest that is only what it holds now stands as Now, and not as a turn of the plan as well", /Now 80%/.test(pic) && ask(q, "level").high.v === 80 && !pic.includes(ask(q, "level").high.word.replace(" tomorrow", "")) && /20% at 2am/.test(pic), pic);
}

{
    const p = await open({ edit: s => { s.plan.ownReservePct = 18; } }), q = await open();
    checkEq("a plan that comes within three points of what is kept back is in amber, and another is not", [p, q].map(x => [ask(x, "head").near, /later/.test(x.one("#ans-line").className), /--warn/.test(x.one("#level").innerHTML)]), [[true, true, true], [false, false, false]]);
}

console.log("\nThe plan is not as it should be");
{
    const none = why => s => { s.plan = { version: 1, available: false, slots: [], runs: [], summary: null, standingAside: "", heldBecause: "", stopped: why, headline: "", sentences: [] }; };
    const p = await open({ edit: none("the forecast has not come yet") });
    checkIs("no plan, and why", p.note(), "There is no plan at the moment: the forecast has not come yet.");
    check("said once", !/no battery plan/.test(p.text("#ans-line")), p.text("#ans-line"));
    checkIs("in amber", p.one("#ans-note").className, "later");
    checkEq("what cannot be known is not there", ["#ahead", "#next", "#charge", "#dawn", "#left"].map(p.shown), [true, false, true, true, false]);
    checkIs("the picture is of today", p.text("#ahead-name"), "The battery today");
    check("and says so in words", p.text("#level").startsWith(ask(p, "level").say), p.text("#level").slice(0, 80));
    checkIs("with no sentence beside it for a screen reader alone", p.text("#level-says"), "");
    check("the charge is not known, and the cheap rate is not told twice", /is not known/.test(p.text("#charge")) && !/cheap rate/.test(p.text("#charge")) && /cheap rate starts at 2am/.test(p.text("#ans-line")), p.text("#charge"));

    const off = await open({ tariff: "tracker" });
    checkEq("a house that makes no plans is not at fault", [off.note(), off.one("#ans-note").className, off.shown("#charge")], [ask(off, "planState").note, "", false]);
    const flat = await open({ battery: 0 });
    checkEq("no battery: nothing to plan for, and no picture", [flat.note(), ...["#ahead", "#next", "#charge", "#dawn"].map(flat.shown)], ["There is no battery here to plan for.", false, false, false, false]);

    const held = await open({ edit: s => { s.plan.heldBecause = "the forecast has not come yet"; } });
    check("a plan that is held says why, and stands", /last good plan, made 1 minute ago.*the forecast has not come yet/.test(held.note()) && steps(held).length === 5, held.note());
    const waits = await open({ edit: s => { s.plan.standingAside = "a storm warning (yellow)"; } }), all = waits.says().join(" ") + " " + waits.note();
    checkEq("the manager stands aside: said once, in amber, and no step is called the one that runs", [all.split("The plan waits: a storm warning (yellow).").length - 1, waits.note().includes("storm warning"), waits.one("#ans-note").className, waits.all("[aria-current=step]").length, steps(waits).length, /Now/.test(waits.text("#steps"))],
        [1, true, "later", 0, 5, false]);
    const late = await open({ edit: (s, o) => { s.plan.madeAt = isoAt(o.at - 40 * MIN); } });
    check("after a quarter of an hour it says how old it is", /made 40 minutes ago/.test(late.note()) && steps(late)[0].getAttribute("aria-current") === "step", late.note());
    const old = await open({ edit: (s, o) => { s.plan.madeAt = isoAt(o.at - 3 * HOUR); } });
    checkEq("after an hour no step runs now, and no charge is promised", [old.one("#ans-note").className, old.all("[aria-current=step]").length, /is not known/.test(old.text("#charge"))], ["later", 0, true]);
    check("and with no sum the charge's own reason stands in the list", steps(old)[3].querySelectorAll("p").length === 2);
    const short = await open({ edit: (s, o) => { s.plan.stopped = "no prices have come beyond that"; s.plan.pricesAssumedFrom = isoAt(o.at + 6 * HOUR); } });
    check("why it stops, and whose prices it goes by, under the picture", /beyond 3:48pm yet, so from then on it uses today\u2019s/.test(short.text("#until")) && /It stops at 9:48am tomorrow because no prices/.test(short.text("#until")), short.text("#until"));
    check("what it leaves out is not among them", !/leaves out/.test(short.text("#until")));
    const cut = await open({ edit: (s, o) => { s.plan.slots = s.plan.slots.slice(0, 20); s.plan.runs = s.plan.runs.slice(0, 2); s.plan.summary.to = s.plan.slots[19].end; } });
    checkIs("one that ends tonight is not called a day", cut.text("#ahead-name"), "The battery so far and to come");
}
{
    const off = await open({ edit: s => { s.status.power_cut.ongoing = true; s.status.power_cut.events = ["2026-12-10 09:20 UTC - grid LOST (Off-grid (auto))"]; } });
    checkIs("the mains is off: in red", off.one("#ans-title").className, "d-bad");
    // another tariff, cheap from half past eleven to half past five: its own hours, not Flux's
    const night = await open({ edit: s => { const w = (a, b) => ({ start: a, end: b }), t = s.status.tariff.import_side.tiers; t[0].windows = [w("23:30", "05:30")]; t[1].windows = [w("05:30", "23:30")]; t.length = 2; } });
    checkEq("on another tariff the chart names the hours of that one", [["11:30pm", "5:30am"].filter(w => !night.drawn().includes(w)), ["2am", "4pm", "7pm"].filter(w => new RegExp(`(^|[a-z])${w}`).test(night.drawn()))], [[], []]);
    check("the mains is off: the answer, and the plan counts on it", /^The mains is off\./.test(off.says()[0]) && /this plan counts on it/.test(off.note()), off.note());
    const hush = await open({ edit: s => { s.status.flags.modbus_connected = false; s.device.errorState = "No answer"; s.device.lastChanged = "2026-12-10 09:12:00"; } });
    check("a silent inverter: the sentence has its time, and Now has no figure", / at 9:12am\.$/.test(hush.says()[0]) && /Now(?! \d)/.test(hush.drawn()), hush.drawn());
}
{
    const gap = await open({ drop: [["2026-12-10 05:00", "2026-12-10 07:00"]] });
    checkIs("F-039: time with no record is said under the picture", gap.text("#until"), "Nothing was recorded for 2 hours after 5am. The line is broken there.");
    const bare = await open({}, { fails: { history: DOWN } });
    check("no half hours: the plan is drawn all the same", bare.shown("#ahead") && / The plan/.test(bare.text("#level")) && !/So far/.test(bare.text("#level")));
}

console.log("\nWhat the manager writes is words, never markup");
{
    const bad = '<img src=x onerror="alert(1)">';
    const p = await open({ edit: s => { s.plan.runs.forEach(r => { r.reason = bad; r.what = bad; }); s.plan.headline = bad; s.plan.sentences = [bad]; s.plan.notInPlan = [bad]; s.plan.heldBecause = bad; s.plan.stopped = bad; s.status.decision.reason = bad; s.status.tariff.name = bad; } });
    checkIs("", p.all("img").length, 0);
    check("though it is there to be read", p.text("#own-text").includes("<img") && p.text("#left-text").includes("<img"));
}

console.log("\nWhat the pages ask for, and when they draw (battery-page.js)");
{
    const p = await open({}, { fails: { live: NEVER, plan: NEVER, history: NEVER }, list: false });
    checkEq("before the house has answered nothing is claimed", [p.has("#ans-title .d-skel"), p.text("#ans-line"), p.one("#parts").hidden], [true, "Asking the house", true]);
    await p.pass(6000);
    checkEq("nor after six seconds of silence", [p.text("#ans-line"), p.one("#parts").hidden], ["Asking the house", true]);
}
{
    const p = await open({}, { fails: { plan: NEVER } });
    checkIs("the sentence waits a moment for the plan, which changes it", p.text("#ans-line"), "Asking the house");
    await p.pass(1500);
    check("but no longer", /^It is at 70%/.test(p.text("#ans-line")) && !p.shown("#next"), p.text("#ans-line"));
}
{
    const p = await open();
    const live = p.h.asked.find(a => a[0] === "live")[1], past = p.h.asked.find(a => a[0] === "history")[1];
    checkEq("only the live part, and only the columns it needs of 25 hours", [live.part, past.query, past.fields], ["live", { hours: 25 }, ["soc_start", "soc_end", "home_kwh", "pv_kwh", "import_kwh", "export_kwh"]]);
    checkEq("all three once", ["live", "plan", "history"].map(p.h.asks), [1, 1, 1]);
    await p.pass(5 * MIN);
    checkEq("the live figures every five seconds, the plan every minute, the half hours every five", ["live", "plan", "history"].map(p.h.asks), [61, 6, 2]);
    const seen = p.h.asked.length;
    await p.hide(true);
    await p.pass(HOUR);
    checkIs("nothing is asked while nobody can see it", p.h.asked.length, seen);
}
{
    const p = await open(), was = p.says()[0];
    await p.hide(true);
    await p.pass(HOUR);
    p.h.fails = { live: NEVER, plan: NEVER, history: NEVER };
    await p.hide(false);
    await p.pass(3000);
    checkIs("looked at again after an hour: a moment to ask before it is called old", p.says()[0], was);
    await p.pass(2000);
    check("and then it is", / at 9:4\dam\.$/.test(p.says()[0]), p.says()[0]);
}
{
    const p = await open({}, { fails: { live: DOWN, plan: DOWN, history: DOWN }, list: false });
    await p.noAnswer(); await p.pass(1600);
    checkEq("nothing at all can be had: it says so, and keeps asking", [p.says(), p.one("#parts").hidden], [["Nothing to show yet.", "SigenEnergyManager is not answering. This page keeps asking."], true]);
    const n = p.h.asks("live");
    p.h.fails = {};
    await p.pass(35000);
    check("and is right by itself when it comes", p.h.asks("live") > n && /^The battery is/.test(p.says()[0]) && steps(p).length === 5, p.says()[0]);
}
{
    const p = await open({}, { fails: { live: NEVER, plan: NEVER, history: NEVER }, list: false });
    p._draw(Object.assign([p.h.src.device], { kept: true, readAt: p.clock.now() - HOUR }));
    await p.pass(3000);
    checkIs("opened on the list this tab kept, it does not at once call that old", p.text("#ans-line"), "Asking the house");
    await p.pass(2000);
    check("but after a moment it does, with its time", / at 8:4\dam\.$/.test(p.says()[0]), p.says()[0]);
}
{
    const p = await open();
    p.h.fails = { plan: DOWN }; await p.pass(MIN);
    check("a plan that cannot be asked for again says so, and stands", /could not be asked for again/.test(p.note()) && steps(p).length === 5, p.note());
    p.h.fails = {}; await p.pass(35000);
    checkIs("until it can", p.note(), "");
}
{
    const p = await open({}, { fails: { live: DOWN, plan: DOWN, history: DOWN } });
    await p.pass(12000);
    check("nothing answers, and it says so", /SigenEnergyManager is not answering/.test(p.note() + p.says().join(" ")), p.note());
    p.h.fails = {}; await p.pass(6000);
    checkEq("when the first answer comes the plan and the half hours are asked for with it, not half a minute later", [p.note(), steps(p).length, /So far/.test(p.text("#level"))], ["", 5, true]);
}
{
    const p = await open({}, { older: true });
    checkEq("a plugin that knows no parts: the same page from its whole reply", [p.says()[0], steps(p).length], [ask(p, "head").say, 5]);
}
{
    const refused = await open({}, { fails: { live: 401, plan: 401, history: 401 } });
    await refused.pass(3 * MIN);
    check("a key that is refused is asked for again", refused.went !== "", refused.went);
    const none = await open({}, { config: { apiKey: "" } });
    checkEq("no key: to Home, and nothing asked", [none.went, none.h.asked.length], ["index.html", 0]);
    const absent = await open({}, { config: { absent: true } });
    checkEq("no SigenEnergyManager: the frame has the word, and nothing is asked", [absent.win.leaves, absent.h.asked.length], ["Battery plan", 0]);
}
{
    const p = await open();
    p.one("#own").setAttribute("open", "");
    await p.turn({ levelNow: 50 }); await p.pass(6000);
    checkEq("a new reading is drawn, and leaves open what was opened", [/^It is at 50%/.test(p.text("#ans-line")), p.one("#own").open], [true, true]);
    await p.pass(9 * MIN);
    check("the step that runs is the clock's", steps(p)[0].getAttribute("aria-current") === "step");
}
{
    const here = await open({ zone: "America/New_York", now: "2026-12-10 09:48" });
    check("a house elsewhere keeps its own clock", /at 4pm|until 4pm/.test(steps(here)[0].words), steps(here)[0].words);
    const html = read("plan.html") + read("battery.html");
    check("on a tablet, with no steps to stand beside, the two cards share the line and give up their six columns", /#next\[hidden\] \+ #tonight > section \{ grid-column: auto; grid-row: auto; \}/.test(read("plan.html")));
    check("neither page has a sum, a colour or a drawing of its own", !/<svg|#[0-9a-f]{6}\b(?![^<]*media)/.test(html.replace(/<meta[^>]*>/g, "")) && !/\.reduce\(/.test(html));
}

done();
