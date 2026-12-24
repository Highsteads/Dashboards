// Filename:    tests/test_battery_page.mjs
// Description: Battery health, whole, on made-up houses: how it is and how full,
//              or what needs a person in its place; the last 24 hours; its
//              health, the inverter and the mains, each figure with a word
//              (F-034); the power cuts, five and then all; and the engineer's
//              figures in their closed part. How both battery pages ask the
//              house is in test_plan_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { DOWN, MIN, NEVER, open as openAny } from "./lib/battery-house.mjs";
import { read } from "./lib/page.mjs";

const NOW = "2026-12-10 09:48", open = (o, more) => openAny("battery.html", { now: NOW, ...o }, more);
const status = o => ({ edit: s => { for (const [k, v] of Object.entries(o)) Object.assign(s.status[k], v); } });
const words = p => p.h.E.battery(p.h.src, p.clock.now());
const row = (p, card, name) => p.all(`${card} .d-kv`).find(r => r.querySelector("span").words === name);
const tone = (p, card, name) => row(p, card, name).querySelectorAll("span")[1].className;
const cut = (day, long) => [`2026-${day} UTC - grid LOST (Off-grid (auto))`, `2026-${day} UTC - grid RESTORED (duration ${long})`];
const seven = [1, 2, 3, 4, 5, 6, 7].flatMap(m => cut(`0${m}-05 10:1${m}`, "41s"));

console.log("A battery that is well");
{
    const p = await open(), b = words(p);
    checkEq("the answer first, then what is stored", p.says(), [b.say, b.line]);
    check("in good health, and how full", /^The battery is in good health and 70% full\.$/.test(p.says()[0]), p.says()[0]);
    checkEq("every part is there", ["#day", "#health", "#inverter", "#mains", "#cuts", "#technical"].map(p.shown), [true, true, true, true, true, true]);
    const says = p.text("#level .d-ch-says");
    check("the last day: its lowest and highest with their times, and what went in and out", /^Between 20%, at 2am, and 80%, at 5am\. Took in 12\.0 kWh today and gave out 2\.6\.$/.test(says), says);
    check("the picture names both, and has nothing of tomorrow", /20%/.test(p.drawn()) && /80%/.test(p.drawn()) && /YesterdayToday/.test(p.drawn()) && !/Tomorrow|Peak/.test(p.drawn()), p.drawn());
    checkEq("a card for its health, each figure with a word", p.rows("#health"), Object.fromEntries(b.health.map(r => [r.name, r.text])));
    check("so", /good|new/.test(p.rows("#health").Condition) && /normal/.test(p.rows("#health").Temperature) && /evenly/.test(p.rows("#health").Modules), JSON.stringify(p.rows("#health")));
    checkEq("the mains is not called by its card's name again", Object.keys(p.rows("#mains")), ["Supply", "Voltage", "Frequency", "Selling"]);
    checkIs("nor is the title", p.one("#ans-title").className, "");
    checkEq("nothing is coloured", ["#health", "#inverter", "#mains", "#cuts", "#technical"].flatMap(c => p.all(`${c} .d-bad`).concat(p.all(`${c} .later`))).length, 0);
    check("F-034: the engineer's figures are closed, and only there", !p.one("#technical").open && /Cell voltage 3\.300 V/.test(p.text("#technical")) && /Panel insulation 1\.50/.test(p.text("#technical")) && !/Cell voltage|insulation/i.test(p.text("#health") + p.text("#inverter")));
    checkIs("each with what it is", p.all("#technical-text > div").filter(d => !d.querySelector("p")).length, 0);
    check("no cuts: said once", /None on record\./.test(p.text("#cuts")) && !p.has("#cut-list") && !p.has("#all"), p.text("#cuts"));
    checkIs("how long it would last, the hours in bold", p.text("#cuts p b"), "26 hours");
    checkIs("no event, no storm", p.all("#cuts p").at(-1).words, b.events);
    // On anything narrower the two columns dissolve, and what stands in one list goes by its order and then by its place.
    const turn = id => Number((new RegExp(`#${id}(?:, #\\w+)? \\{ order: (\\d)|, #${id} \\{ order: (\\d)`).exec(read("battery.html")) || []).filter(Boolean)[1] || 0), all = p.all("#parts > .d-stack").map(c => c.children.map(s => s.id));
    checkEq("two columns that end near one another on a Mac, and one list on anything narrower, in the order it had", [all, all.flat().concat("technical").sort((a, b) => turn(a) - turn(b))],
        [[["health", "mains"], ["inverter", "cuts"]], ["health", "inverter", "mains", "cuts", "technical"]]);
    checkIs("the hours under the day: every third", p.one("#level")._chart.spec.x.hours, 3);
    check("the date of a cut can give way where the letters are very large", /#cut-list > li > :first-child \{ flex: none; min-width: min\(100%, 11\.5rem\); \}/.test(read("battery.html")));
    checkEq("nothing is ordered of the house, and nothing went wrong", [p.commands, p.warnings], [[], []]);
}

console.log("\nWhat needs a person is the answer");
for (const [name, o, says, card, fact, colour] of [
    ["an alarm", status({ inverter_health: { alarm: "raised", alarm_names: ["Fan fault"] } }), /alarm: Fan fault/, "#inverter", "Alarms", "d-bad"],
    ["a worn battery", status({ battery: { soh_pct: 78 } }), /holds 78%/, "#health", "Condition", "later"],
    ["one warm module", status({ battery: { pack_balance: { spread_c: 7, middle_c: 18, hot_gap_c: 6.4, cold_gap_c: 0.5, verdict: "one_hot", packs: 2 } } }), /One module is 6\.4\u00b0 warmer/, "#health", "Modules", "later"],
    ["the mains far over the limit", status({ grid_quality: { voltage_v: 257.2 } }), /257 V/, "#mains", "Voltage", "d-bad"],
    ["the mains a little over it", status({ grid_quality: { voltage_v: 254.5 } }), /good health/, "#mains", "Voltage", "later"],
]) {
    const p = await open(o);
    checkIs(`${name}: the title has the colour of what it says`, p.one("#ans-title").className, { bad: "d-bad", later: "d-later" }[words(p).tone] || "");
    check(`${name}: in the answer, and marked in its row`, says.test(p.says()[0]) && tone(p, card, fact) === colour, p.says()[0] + " | " + tone(p, card, fact));
}
{
    const p = await open(status({ power_cut: { ongoing: true, events: ["2026-12-10 09:20 UTC - grid LOST (Off-grid (auto))"] } }));
    checkIs("the mains off is red in the title", p.one("#ans-title").className, "d-bad");
    check("the mains is off", /^The mains is off\./.test(p.says()[0]) && tone(p, "#mains", "Supply") === "d-bad" && p.rows("#mains").Supply === "Off since 9:20am", JSON.stringify(p.rows("#mains")));
    checkEq("the cut that lasts is in red, with no sum of how long the battery would last above it", [p.text("#cut-list .d-bad"), p.one("#cut-list").parentNode.children[0].id], ["Still off", "cut-list"]);
    const hush = await open({ edit: s => { s.status.flags.modbus_connected = false; s.device.errorState = "No answer"; s.device.lastChanged = "2026-12-10 09:12:00"; } });
    checkEq("a silent inverter: since when, and of when the rest is", [hush.says()[0], hush.note(), tone(hush, "#inverter", "Answering")], ["The inverter has not answered since 9:12am.", "The readings below are from 9:12am.", "d-bad"]);
    const held = await open({ edit: (s, o) => { Object.assign(s.status.power_cut, { export_suppressed: true, lockout_soc_floor: 50, events: cut("12-10 08:32", "67s") }); s.plan.noSaleUntil = new Date(o.at + 3 * 3600000).toISOString(); } });
    check("selling held back: until when, and why", /until 12:48pm/.test(held.rows("#mains").Selling) && held.text("#mains").includes(words(held).mains.find(r => r.key === "selling").note) && tone(held, "#mains", "Selling") === "later", held.text("#mains"));
    const storm = await open(status({ storm: { level: "amber", export_suppressed: true } }));
    check("a storm that is watched is said", /Storm watch, amber/.test(storm.text("#cuts")), storm.text("#cuts"));
}

console.log("\nPower cuts");
{
    const p = await open(status({ power_cut: { events: seven } })), list = () => p.all("#cut-list li").map(l => l.words);
    checkEq("the latest five, newest first, each a line", [list().length, list()[0]], [5, "Sun 5 Jul, 11:17am Back after about a minute"]);
    const b = () => p.one("#all");
    checkEq("the rest by a button", [b().words, b().getAttribute("aria-expanded"), b().getAttribute("aria-controls")], ["Show all 7", "false", "cut-list"]);
    await p.press(b());
    checkEq("all of them", [list().length, b().words, b().getAttribute("aria-expanded")], [7, "Show the latest five", "true"]);
    p.one("#technical").setAttribute("open", "");
    await p.turn({ levelNow: 50 }); await p.pass(6000);
    checkEq("a new reading leaves open what was opened", [/50% full/.test(p.says()[0]), list().length, p.one("#technical").open], [true, 7, true]);
    await p.press(b());
    checkEq("and closed again it is back in sight", [list().length, b().scrolled.length], [5, 1]);
    checkIs("five need no button", (await open(status({ power_cut: { events: seven.slice(4) } }))).has("#all"), false);
}

console.log("\nHouses that are not like this one");
{
    const flat = await open({ battery: 0 });
    checkEq("no battery: the inverter and the mains still have their cards", [flat.says()[0], ...["#day", "#health", "#inverter", "#mains"].map(flat.shown)], [words(flat).say, false, false, true, true]);
    const slow = await open({}, { fails: { history: NEVER }, wait: 1700 });
    checkEq("half hours still to come keep their place", [slow.shown("#day"), slow.one("#level").className], [true, "wait"]);
    const lost = await open({}, { fails: { history: DOWN } });
    check("half hours that cannot be had: why, and what the day took in", lost.shown("#day") && /could not be read\. SigenEnergyManager is not answering\. Took in 12\.0 kWh/.test(lost.text("#level")), lost.text("#level"));
    lost.h.fails = {}; await lost.pass(35000);
    check("and drawn when they come", /80%/.test(lost.drawn()) && !/could not/.test(lost.text("#level")), lost.text("#level"));
    checkIs("a new house has no day to show", (await open({ hours: 0 })).shown("#day"), false);
    const gap = await open({ drop: [["2026-12-09 20:00", "2026-12-10 02:00"]] });
    check("F-039: time with no record is said", /^Nothing was recorded for 6 hours/.test(gap.text("#missing")), gap.text("#missing"));
    const old = await open({}, { older: true });
    checkEq("a plugin that knows no parts", old.says(), [words(old).say, words(old).line]);
    const dead = await open({}, { fails: { live: DOWN, plan: DOWN, history: DOWN }, list: false }); await dead.noAnswer(); await dead.pass(1600);
    checkEq("nothing at all: it says so", [dead.says()[0], dead.one("#parts").hidden], ["Nothing to show yet.", true]);
    const bad = '<img src=x onerror="alert(1)">', p = await open({ edit: s => { s.status.inverter_health = { alarm: "raised", alarm_names: [bad] }; s.status.power_cut.events = [bad]; s.status.vpp = { state: bad, event_str: bad, api_status: "OK" }; } });
    check("what the manager writes is words, never markup", !p.all("img").length && p.text("#cuts").includes("<img"), p.text("#cuts"));
    checkIs("no key: to Home", (await open({}, { config: { apiKey: "" } })).went, "index.html");
}
{
    const p = await open(), was = p.says();
    await p.hide(true); await p.pass(60 * MIN); p.h.fails = { live: NEVER }; await p.hide(false); await p.pass(2000);
    checkEq("looked at again after an hour, it asks before it speaks", p.says(), was);
}

console.log("\nWhat the frame says of the readings, on both battery pages");
for (const name of ["battery.html", "plan.html"]) {
    const p = await openAny(name, { now: NOW, edit: s => { s.status.flags.modbus_connected = false; s.device.lastChanged = "2026-12-10 09:12:00"; } });
    const frame = () => { const at = {}; p.live.forEach(([k, v]) => { at[k] = v; }); return at; }, marks = () => Object.entries(frame()).filter(([k, v]) => k !== "power" && v).map(([, v]) => v);
    for (let t = 0; t < 3 * MIN; t += 10000) { await p.readings([p.h.src.device]); await p.pass(10000); }
    checkEq(`${name}: SigenEnergyManager goes on answering for a silent inverter, and that is not live`, [frame().power, marks().filter(m => m.at)], [{ at: Date.UTC(2026, 11, 10, 9, 12), stale: true }, []]);
    await p.turn(); p.h.src.status.flags.modbus_connected = true; p.h.src.device.lastChanged = "2026-12-10 09:51:00";
    await p.readings([p.h.src.device]); await p.pass(6000);
    checkEq(`${name}: it answers again: live, with the time of now`, [frame().power, marks().map(m => [m.stale, p.clock.now() - m.at < 6000])], [null, [[false, true]]]);
    // No word from SigenEnergyManager since the page was opened: the battery's own device has one, and the sentence goes by it, as on Now.
    const q = await openAny(name, { now: NOW }, { fails: { live: DOWN } });
    for (let t = 0; t < 3 * MIN; t += 10000) { q.h.src.device.lastChanged = new Date(q.clock.now() - 5000).toISOString().slice(0, 19).replace("T", " "); await q.readings([q.h.src.device]); await q.pass(10000); }
    const kept = q.live.filter(([, v]) => v).at(-1)[1];
    checkEq(`${name}: the battery's own device alone is a reading too`, [/^The battery is|^The sun/.test(q.says()[0]), kept.stale, q.clock.now() - kept.at < 15000], [true, false, true]);
}

done();
