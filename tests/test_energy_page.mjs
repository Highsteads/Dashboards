// Filename:    tests/test_energy_page.mjs
// Description: Energy's first page, Now, whole, on made-up houses: what stands
//              on it at the hours that matter and in the states that go wrong,
//              what is left out where a house has not got it, what it asks for
//              and when, that an old reading is never called live, and the
//              picture of the power (power-picture.js). The sentences and the
//              sums are energy-view.js's and have their own tests: here it is
//              only that the page shows them, once, in the right card.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { car, charging, zappi } from "./lib/charger.mjs";
import { HOUR, house, load, stamp } from "./lib/energy-house.mjs";
import { openPage, read } from "./lib/page.mjs";

const NOON = "2026-12-10 12:10", FIVE = "2026-12-10 17:05", MIN = 60000;
const iso = ms => new Date(ms).toISOString();
const NOBODY = { httpStatus: 502, error: "Sigenergy data API unavailable" };

/* The page on a made-up house. `asks` is what it asked of SigenEnergyManager;
   `box` changes what the house answers while the page is open. */
async function open(options = {}, { box = {}, guest = false, wait = 2000, read: reads = true, ...page } = {}) {
    const h = house({ now: NOON, ...options }), s = h.src, asks = [];
    // The inverter goes on: its readings are 20 seconds old, unless the test has it silent.
    const goes = s.device.lastChanged === stamp(h.now - 20000, h.o.zone).replace("T", " ");
    const on = () => { if (!goes) return; s.device.lastChanged = stamp(p.clock.now() - 20000, h.o.zone).replace("T", " "); s.status.timestamp = stamp(p.clock.now() - 5000, h.o.zone).slice(11); };
    let p = null;
    const answer = (what, body) => {
        if (what === "rooms.json") return { rooms: {}, order: [] };
        if (what === "weather.json") return s.forecast;
        if (what === "solarStringHours") return box.sun || 404;
        if (/^charger/.test(what)) return { httpStatus: 202, ok: true };
        if (what !== "sigenApi") return 404;
        const key = body.part || (body.path === "history" ? "slots" : body.path);
        asks.push(key);
        if (p) on();
        if (key in box) return typeof box[key] === "function" ? box[key](body) : box[key];
        const all = { live: s.status, plan: s.plan, slots: { hours: s.slotHours, slots: s.slots } }[key];
        return all === undefined ? 404 : body.part ? { stamp: "", whole: true, data: all } : all;
    };
    p = await openPage("energy.html", { at: h.now, answer, width: 1200, config: { serverTz: h.o.zone, sigenDeviceId: 900, sigenAvailable: true, contactSilent: { hours: 24 }, ...(guest ? { guestToken: "made-up" } : {}) }, ...page });
    Object.assign(p, { h, s, asks, box,
        shown: id => p.has("#" + id) && !p.one("#" + id).hidden,
        cards: () => ["s-power", "s-plan", "s-solar", "s-coming", "s-money", "s-source", "s-charger", "s-doors"].filter(p.shown).map(id => id.slice(2)),
        beat: () => { on(); return p.readings(s.devices); },
        // the clock goes on, and the devices with it unless told otherwise
        async wait(ms, still) { for (let t = 0; t < ms; t += 5000) { await p.pass(Math.min(5000, ms - t)); if (!still) await p.beat(); } },
        mark: k => p.has(`[data-mark="${k}"]`) ? p.text(`[data-mark="${k}"]`) : null });
    if (reads) await p.beat();
    if (wait) await p.pass(wait);
    return p;
}
const count = (text, bit) => text.split(bit).length - 1;
// What the page gave the chart in a box to draw.
const chartOf = (p, id) => p.one("#" + id)._chart.spec;
const WHOLE = ["power", "plan", "solar", "coming", "money", "source", "doors"];

// ── a day ───────────────────────────────────────────────────────────────────
for (const [name, now, title, marks] of [
    ["3am, it charges", "2026-12-11 03:10", /charging at the cheap rate until 5am/, { sun: "Idle", grid: "Buying", battery: "Charging" }],
    ["noon, the sun", NOON, /^The sun is running the house/, { sun: "Giving", grid: "Idle", battery: "Charging" }],
    ["5pm, it sells", FIVE, /selling to the grid until 5:30pm/, { sun: "Idle", grid: "Selling", battery: "Giving" }],
    ["11pm, it runs the house", "2026-12-10 23:05", /^The battery is running the house until 2am/, { sun: "Idle", grid: "Idle", battery: "Giving" }],
]) {
    const p = await open({ now, level: 45 }), all = p.text("#energy"), v = p.h.E;
    checkEq(name + ": every card, no charger", p.cards(), WHOLE);
    check(name + ": the sentence", title.test(p.text("#ans-title")), p.text("#ans-title"));
    checkIs(name + ": which is energy-view.js's own", p.text("#ans-title"), v.head(p.s, p.clock.now()).say);
    for (const k of Object.keys(marks)) check(`${name}: ${k} is ${marks[k]}`, p.mark(k).endsWith(marks[k]), p.mark(k));
    checkIs(name + ": a line for each flow", p.one("#power .pp").getAttribute("aria-label"), v.power(p.s, p.clock.now()).say);
    checkIs(name + ": the battery's level is in the head and nowhere else as a fact", count(all.replace(/plan goes.*?\./g, ""), "The battery is at") + count(all, "It is at"), 1);
    checkEq(name + ": nothing unready stands there", [/undefined|NaN|null|Infinity|\[object/.test(all), p.all(".d-skel").length], [false, 0]);
    checkEq(name + ": nothing went wrong", p.warnings, []);
}
{
    const p = await open(), src = p.s, v = p.h.E, now = p.clock.now(), m = v.money(src, now), s = v.source(src, now);
    check("the money: three figures, the first the larger", p.text("#s-money .d-fig") === m.figure && p.all("#s-money .d-big").map(e => e.words).join() === [m.paidText, m.gridAloneText].join(), p.text("#s-money"));
    check("and what the battery's store counts for", p.text("#s-money").includes(m.battery));
    checkEq("where it came from: the parts with their own figures", p.all("#s-source .d-kv").map(e => e.words), s.parts.map(x => x.name + " " + x.text));
    checkIs("the bar has a piece for each part", p.all("#s-source .d-split i").length, s.parts.filter(x => x.kwh > 0).length);
    const flex = p.all("#s-source .d-split i").map(e => Number(/flex:([\d.]+)/.exec(e.getAttribute("style"))[1]));
    check("in their proportion, and it is full", Math.abs(flex.reduce((a, b) => a + b, 0) - 100) < 0.5, flex);
    check("a share of its own panels, as a sentence", p.text("#s-source").includes(s.own));
    checkEq("the ways on are the pages there are", p.all("#s-doors a").map(a => a.getAttribute("href")), v.doors(src, now).map(d => d.href));
    checkEq("the headings", p.all("h2").filter(e => !e.parentNode.parentNode.hidden).map(e => e.words), ["Power now", "Today and tomorrow", "Solar today", "Coming up", "Money today", "Where the house\u2019s power came from", "More about energy"]);
    checkEq("their links", ["s-plan", "s-solar", "s-money"].map(id => p.one(`#${id} header a`).getAttribute("href")), ["plan.html", "solar.html", "cost.html"]);
    check("both charts can be read as a table", p.all("#level .d-ch-fold").length === 1 && p.all("#solar .d-ch-fold").length === 1);
    check("what the plan does next is read out too, though the head shows it", /The plan goes down to about/.test(p.one("#level-says .sr-only").textContent));
}

// ── what goes wrong in a house ──────────────────────────────────────────────
const set = o => s => { for (const [k, v] of Object.entries(o)) Object.assign(s.status[k], v); };
const CUT = { power_cut: { ongoing: true, events: ["2026-12-10 11:31 UTC \u2014 grid LOST"] }, grid: { status: "Off-grid (auto)", power_w: 0 } };
{
    // The half hours come late: the hour just over is taken from the plugin's own count by the hour, as Solar takes it.
    const hours = Array.from({ length: 24 }, (_, h) => (h === 11 ? [1, 0.5, 0, 0] : null));
    const p = await open({}, { box: { sun: { ok: true, date: "2026-12-10", site: hours.map(v => v && 1.5), hours } } }), q = await open();
    const seen = p.text("#s-solar"), other = q.text("#s-solar");
    check("Now draws the sun's hours as Solar does", /1\.5/.test(p.doc.querySelector("#s-solar").innerHTML) && seen !== other, seen.slice(0, 300));
    check("and without that count the half hours stand in", /So far|expected|kWh/.test(other) && /Made/.test(other), other.slice(0, 200));
}
{
    const p = await open({ edit: set(CUT) });
    check("mains off: it comes first, in the sentence", /^The mains is off\./.test(p.text("#ans-title")), p.text("#ans-title"));
    checkIs("the hours the battery lasts are said once", count(p.text("#energy"), " hours without the sun") + count(p.text("#energy"), "In a power cut"), 1);
    check("and that the plan counts on the mains", /mains is off, and this plan counts on it/.test(p.text("#s-plan")));
}
{
    const p = await open({ edit: s => { s.plan.standingAside = "a storm warning (yellow)"; s.status.storm.level = "yellow"; } }), says = "The plan waits: a storm warning (yellow).";
    checkEq("a plan that waits: why is said once, at the top, and not on its card as well", [count(p.text("#ans-line"), says), count(p.text("#energy"), "The plan waits")], [1, 1]);
}
{
    const held = (s, o) => { set({ power_cut: { lockout_active: true, export_suppressed: true, lockout_soc_floor: 85, events: [] } })(s); if (s.plan) s.plan.noSaleUntil = iso(o.at + 3 * HOUR); };
    const p = await open({ edit: held });
    check("after a cut: until when nothing is sold", /Nothing is sold until 3:10pm/.test(p.text("#ans-line")), p.text("#ans-line"));
}
{
    const p = await open({ edit: s => { set({ flags: { modbus_connected: false } })(s); s.device.lastChanged = "2026-12-10 11:25:00"; } });
    check("the inverter silent: no word of now", !/Power now/.test(p.text("#energy")) && /^Power at 11:25am/.test(p.text("#power-title")), p.text("#power-title"));
    check("its lines do not run", p.one("#power .pp").classList.contains("pp-still"));
    checkIs("nothing is said of a power cut by an old reading", count(p.text("#power-foot"), "In a power cut"), 0);
    const last = p.live[p.live.length - 1];
    checkEq("and the frame does not say Live", [last[0], last[1].stale, last[1].at < p.clock.now() - 40 * MIN], ["power", true, true]);
    check("the day's cards still stand", ["plan", "solar", "money", "source"].every(c => p.cards().includes(c)), p.cards());
}
{
    const all = (s, o) => {
        s.status.octopus_sessions.upcoming = [{ id: 7, start: iso(o.at + 5 * HOUR), end: iso(o.at + 6 * HOUR), points: 320, direction: "TURN_DOWN", joined: false, capacity: "AVAILABLE" }];
        s.status.octopus_sessions.free_hour_credits = [{ date: "2026-12-06", state: "late", owed_p: 620 }];
        set({ storm: { level: "amber", export_suppressed: true } })(s);
    };
    const p = await open({ edit: all });
    checkEq("what needs a person stands under the sentence, each a way to where it is dealt with", p.all("#notices a").map(a => [a.words, a.getAttribute("href")]), p.h.E.notices(p.s, p.clock.now()).map(n => [n.say, n.href]));
    check("three of them", p.all("#notices a").length === 3 && p.shown("notices"));
    p.s.status = structuredClone(p.s.status);
    p.s.status.octopus_sessions.upcoming = []; p.s.status.octopus_sessions.free_hour_credits = []; p.s.status.storm = { level: "none", export_suppressed: false };
    await p.wait(6000);
    checkIs("and they go when it is over", p.shown("notices"), false);
}

{
    const p = await open();
    p.s.status = structuredClone(p.s.status);
    p.s.status.storm = { level: "<img src=x>", export_suppressed: false };
    await p.wait(6000);
    check("a word from outside is text, not a tag", /<img src=x>/.test(p.text("#s-coming") + p.text("#notices")) && !p.has("#energy img"), p.text("#s-coming"));
    p.s.status.battery = { ...p.s.status.battery, soc_pct: null };
    p.s.devices[0].states.batterySoc = p.s.device.states.batterySoc = "";
    await p.wait(6000);
    check("a level nobody knows is never 0%", !/\b0%/.test(p.text("#ans-title") + p.text("#ans-line") + p.text("#s-power")), p.text("#ans-title") + " " + p.text("#ans-line"));
}
{
    const p = await open({}, { read: false });
    checkIs("the doors wait for the list of devices, which says which there are", p.shown("s-doors"), false);
    await p.beat();
    const doors = p.all("#s-doors a").map(a => a.getAttribute("href"));
    await p.wait(9000);
    checkEq("and once there they stay as they are", [doors.length > 5, p.all("#s-doors a").map(a => a.getAttribute("href"))], [true, doors]);
    const q = await open({}, { read: false, wait: 11000 });
    check("a list that never comes does not keep them for ever", q.shown("s-doors"));
}
{
    const p = await open(), was = p.win.EnergyView.money;
    p.win.EnergyView.money = () => { throw new TypeError("not a number"); };
    await p.wait(6000);
    checkEq("a card that cannot be drawn says so, and takes no other with it", [p.text("#s-money"), p.cards()], ["This part of the page could not be drawn.", WHOLE]);
    p.win.EnergyView.money = was;
    await p.wait(6000);
    check("and it comes back by itself", /Money today/.test(p.text("#s-money")) && !/could not/.test(p.text("#energy")));
}

// ── a house without a thing, and a thing that says nothing ──────────────────
{
    const p = await open({ battery: 0 });
    checkEq("no battery: no plan, and the page closes up", [p.cards(), p.mark("battery"), p.one("#power-foot").hidden], [["power", "solar", "coming", "money", "source", "doors"], null, true]);
    check("the house stands alone on its side, in the middle", p.one('[data-mark="house"]').classList.contains("pp-alone") && !p.one('[data-mark="sun"]').classList.contains("pp-alone"));
    check("and no word of a battery", !/battery/i.test(p.text("#content").replace(/Battery (plan|health)/g, "")), p.text("#content"));
}
{
    const p = await open({ sun: 0 });
    checkEq("no panels: no card of the sun", [p.cards().includes("solar"), p.mark("sun")], [false, null]);
}
{
    const p = await open({ tariff: "agile" });
    checkEq("a tariff without a plan: the battery's day, one line and no key", [p.text("#s-plan h2"), p.has("#level .d-ch-key span")], ["The battery today", false]);
    check("and why there is no plan", /There is no plan: the Flux strategy is switched off\./.test(p.text("#s-plan")), p.text("#s-plan"));
}
{
    const p = await open({ tariff: "none" });
    check("no tariff: a sentence and no made-up price", p.text("#ans-title").length > 10 && !/undefined|NaN|\bnull\b/.test(p.text("#energy")), p.text("#energy"));
}
{
    const p = await open({}, { box: { slots: NOBODY } });
    checkEq("no half hours: the plan and the forecast are still drawn", [p.cards().includes("plan"), p.cards().includes("solar"), p.has("#level svg")], [true, true, true]);
    checkIs("the plan's half of the sentence is not said twice to the eye", p.one("#level-says").childNodes.filter(n => n.nodeType === 3 && n.data.trim()).length, 0);
    check("and why the past is missing", /SigenEnergyManager is not answering\./.test(p.text("#s-plan")) && /SigenEnergyManager is not answering\./.test(p.text("#s-solar")));
}

// ── a car ───────────────────────────────────────────────────────────────────
{
    const p = await open({ edit: s => s.devices.push(zappi()) });
    checkEq("no car plugged in: the charger is a way on, not a card", [p.shown("s-charger"), p.all("#s-doors a").some(a => a.getAttribute("href") === "charger.html")], [false, true]);
}
{
    const p = await open({ edit: s => s.devices.push(charging()) });
    check("a car that charges: its card, with its modes", p.shown("s-charger") && p.button("Fast") && /charging at 7\.2 kW/.test(p.text("#s-charger")), p.text("#s-charger"));
    checkIs("and it is not a way on as well", p.all("#s-doors a").filter(a => a.getAttribute("href") === "charger.html").length, 0);
}
{
    // The house goes silent while the car charges: the card says when it was, from when the head does, and nothing else says now.
    const p = await open({ edit: s => s.devices.push(charging({ lastReport: "2026-12-10 12:09:40" })) });
    check("a car that charges is told in the present", /The car is charging at 7\.2 kW/.test(p.text("#s-charger")), p.text("#s-charger"));
    p.box.live = p.box.plan = p.box.slots = NOBODY;
    await p.wait(60000, true);
    check("a list a minute late, while the head still speaks of now: so does the card", /The car is charging at 7\.2 kW/.test(p.text("#s-charger")), p.text("#s-charger"));
    for (const [what, more] of [["two minutes on", 100000], ["a quarter of an hour on, when the charger itself would count as silent", 13 * MIN]]) {
        await p.wait(more, true);
        check(what + ": the head does not speak of now", !/is running the house/.test(p.text("#ans-title")), p.text("#ans-title"));
        check(what + ": nor does the card", /At 12:10pm the car was charging at 7\.2 kW\..*12\.5 kWh had gone in\./.test(p.text("#s-charger")) && !/ is charging/.test(p.text("#s-charger")), p.text("#s-charger"));
        checkIs(what + ": and the charger has not become a door beside its card", p.all("#s-doors a").filter(a => a.getAttribute("href") === "charger.html").length, 0);
    }
    for (const k of ["live", "plan", "slots"]) delete p.box[k];
    p.s.devices.find(d => d.id === 501).states.lastReport = "2026-12-10 12:26:00";
    await p.wait(10000);
    check("it answers again: the present again", /The car is charging at 7\.2 kW/.test(p.text("#s-charger")), p.text("#s-charger"));
}
{
    // Shown again after a minute, with the first answer still on its way: a press turns its button at once, and no second one goes out beside it.
    const p = await open({ edit: s => s.devices.push(car({ mode: "eco", lastReport: "2026-12-10 12:09:40" })) });
    const show = on => { p.doc.hidden = !on; p.doc.visibilityState = on ? "visible" : "hidden"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); };
    const amount = kwh => p.all('[data-charger="boost"]').find(b => b.getAttribute("data-want") === kwh), sent = () => p.asked.filter(a => a[0] === "chargerBoost").map(a => a[1].kwh);
    show(false); await p.pass(MIN); p.box.live = () => new Promise(() => {}); show(true);
    p.s.devices.find(d => d.id === 501).states.lastReport = "2026-12-10 12:10:50"; await p.beat(); await p.pass(500);
    const ten = amount("10");
    await p.press(amount("5")); await p.pass(300);
    checkEq("the press shows at once", p.all("#s-charger .d-waiting").length, 1);
    await p.press(ten); await p.press(amount("10")); await p.pass(300);
    checkEq("and one boost is asked for", sent(), [5]);
}
{
    // A guest's device has the readings and no status: the charger's list grows old by its own clock.
    const p = await open({ edit: s => s.devices.push(charging({ lastReport: "2026-12-10 12:09:40" })) }, { guest: true });
    await p.wait(60000, true);
    check("a guest's card is old when the guest's head is", /was running the house .* at 12:10pm/.test(p.text("#ans-title")) && /At 12:10pm the car was charging/.test(p.text("#s-charger")), p.text("#ans-title") + " " + p.text("#s-charger"));
}
{
    const p = await open({}, { hash: "#ev-card", wait: 0, read: false });
    checkIs("an address kept from before goes to the charger's own page", p.went, "charger.html");
    checkIs("any other address stays", (await open({}, { wait: 0 })).went, "");
    const g = await open({ edit: s => s.devices.push(charging()) }, { hash: "#ev-card", guest: true }), at = g.one("#s-charger");
    checkEq("a guest, who has no such page, stays and is shown the card", [g.went, g.shown("s-charger"), at.scrolled.length], ["", true, 1]);
    await g.wait(10000);
    checkIs("once: the page is the reader's to move after that", at.scrolled.length, 1);
}

// ── before there is an answer, and when there is none ───────────────────────
{
    const never = () => new Promise(() => {});
    const p = await open({}, { box: { live: never, plan: never, slots: never }, read: false, wait: 0 });
    checkEq("before anything is read: the title waits, and no figure is claimed", [p.has("#ans-title .d-skel"), /\d/.test(p.text("#s-power")), p.shown("notices")], [true, false, false]);
    checkEq("the cards stand there empty, at their size", p.all(".n-wait").length, 5);
    check("the picture says that it is being read", /being read/.test(p.one("#power .pp").getAttribute("aria-label")));
    await p.beat(); await p.pass(1600);
    check("the device alone gives a sentence and the power", /^The sun is running the house/.test(p.text("#ans-title")) && /1\.20 kW/.test(p.mark("sun")), p.text("#ans-title"));
    checkIs("and the rest still waits", p.all(".n-wait").length, 5);
}
{
    const p = await open({}, { box: { live: NOBODY, plan: NOBODY, slots: NOBODY } });
    checkEq("the manager silent: what the devices say, and no card that would hold nothing but that", p.cards(), ["power", "coming", "doors"]);
    checkIs("said once, with what the page does about it", count(p.text("#energy"), "is not answering. This page keeps asking."), 1);
    checkIs("and not again in a card", count(p.text("#energy"), "not answering"), 1);
    const before = p.asks.filter(a => a === "plan").length;
    Object.keys(p.box).forEach(k => delete p.box[k]);
    await p.wait(10000);
    check("it answers again: ten seconds on nothing still says that it does not, for the plan and the records are asked for at once", count(p.text("#energy"), "not answering") === 0 && p.asks.filter(a => a === "plan").length > before);
    await p.wait(5 * MIN + 5000);
    checkEq("it answers again: every card is back, and the words are gone", [p.cards(), count(p.text("#energy"), "not answering")], [WHOLE, 0]);
    check("the plan was asked for again", p.asks.filter(a => a === "plan").length > before);
}
{
    const p = await open();
    checkIs("live to begin with", p.live[p.live.length - 1][1], null);
    p.box.live = NOBODY;
    await p.wait(12 * MIN, true);
    const last = p.live[p.live.length - 1][1];
    check("nothing answers for twelve minutes: the frame has the time of the last reading", last && last.stale === true && p.clock.now() - last.at > 11 * MIN, last);
    check("no heading says now", !/Power now/.test(p.text("#s-power")) && /^Power at 12:10pm/.test(p.text("#power-title")), p.text("#power-title"));
    check("and the dots stand still", p.one("#power .pp").classList.contains("pp-still"));
    delete p.box.live;
    await p.wait(10000);
    checkEq("it answers: live again, and the dots run", [p.live[p.live.length - 1][1], p.text("#power-title"), p.one("#power .pp").classList.contains("pp-still")], [null, "Power now", false]);
}
{
    // what an older plugin sends: whole replies, with no word of parts, of missing hours or of the first forecast
    const p = await open({}, { box: {} });
    p.box.live = () => p.s.status; p.box.slots = () => ({ hours: 168, slots: p.s.slots });
    const q = await open({}, { box: { live: () => p.s.status, slots: () => ({ hours: 168, slots: p.s.slots }), plan: () => p.s.plan } });
    checkEq("an older plugin: the same page", [q.cards(), q.text("#s-money"), q.text("#s-source"), q.text("#s-solar")], [p.cards(), p.text("#s-money"), p.text("#s-source"), p.text("#s-solar")]);
}

// ── a guest ─────────────────────────────────────────────────────────────────
{
    const p = await open({}, { guest: true });
    checkEq("a guest: the sentence and the power, and nothing of the money", [p.cards(), p.asks, p.asked.length], [["power"], [], 0]);
    check("with no word of blame, and no way to a page that is not theirs", !/SigenEnergyManager|not answering|keeps asking/.test(p.text("#energy")) && p.all("#energy a").length === 0, p.text("#energy"));
}
for (const [what, car, says] of [["a car that charges", charging(), /The car is charging at 7\.2 kW\./], ["no car, and no other page to say it", zappi(), /No car is plugged in\./]]) {
    const p = await open({ edit: s => s.devices.push(car) }, { guest: true });
    checkEq("a guest, " + what + ": the charger's card, with nothing to press and no way to a page that is not theirs", [p.cards(), says.test(p.text("#s-charger")), p.all("#energy a, #s-charger button").length], [["power", "charger"], true, 0]);
}

// ── what the lines and the charts are held against ──────────────────────────
{
    const p = await open({ edit: s => { s.status.first_forecast = { date: "2026-12-10", seen: "00:45", hours: Object.fromEntries(Object.keys(s.status.hourly_forecast).map(k => [k, 0.4])) }; } });
    const t = p.h.E.solar(p.s, p.clock.now()), v = (chartOf(p, "solar").marks.find(m => m.name === "Forecast") || { data: [] }).data.map(x => x.v), past = t.hours.filter(h => h.state === "past");
    check("the made-up morning differs from the latest forecast", past.length > 1 && past.some(h => h.morning !== h.forecast), JSON.stringify(t.hours));
    checkEq("the forecast's dashes are the morning's for the hours that are over, as on Solar", v, t.hours.map(h => (h.state === "past" ? h.morning : h.forecast)));
}
{
    const p = await open(), level = chartOf(p, "level"), s = p.h.E.source(p.s, p.clock.now());
    checkEq("the battery's chart names the hours where the tariff's bands begin and end, and the level kept back goes to its key", [level.x.hours, level.bands.length > 2, level.levels.map(l => [l.word, l.key])], ["bands", true, [["Kept back 15%", true]]]);
    check("where a figure is worked out and not metered, the card says how", !!s.how && p.text("#s-source").includes(s.how), p.text("#s-source"));
    checkEq("what is coming up is told and leads nowhere, as on Home", [p.all("#s-coming li").length > 2, p.all("#s-coming a").length], [true, 0]);
}
{
    const say = n => `Heat ${n} rooms`, p = await open(), was = p.win.EnergyView.coming;
    let n = 3;
    p.win.EnergyView.coming = (...a) => was(...a).concat({ kind: "warm", when: "6pm", say: say(n), detail: [{ when: "6pm", text: "Hall 20\u00b0" }] });
    await p.wait(6000);
    const fold = () => p.all("[data-fold]").find(e => e.getAttribute("data-fold").startsWith("warm"));
    fold().setAttribute("open", ""); p.doc.fire(fold(), "toggle");
    n = 2;
    await p.wait(6000);
    checkEq("a list that was opened stays open when its words count one room fewer", [fold().open, fold().words.startsWith(say(2)), /Show/.test(p.text("#s-coming"))], [true, true, true]);
}

// ── the head has its colour ─────────────────────────────────────────────────
for (const [what, options, more, tone] of [["a day like any other", {}, {}, ""], ["the mains off", { edit: set(CUT) }, {}, "d-bad"],
    ["the inverter silent since ten to twelve", { edit: s => { set({ flags: { modbus_connected: false } })(s); s.device.lastChanged = "2026-12-10 11:50:00"; } }, {}, null]]) {
    const p = await open(options, more), h = p.h.E.head(p.s, p.clock.now());
    checkIs(what + ": the title's colour", p.one("#ans-title").className, tone ?? { bad: "d-bad", later: "d-later" }[h.tone]);
}

// ── what it asks, and when ──────────────────────────────────────────────────
{
    const p = await open({}, { wait: 0 });
    checkEq("one ask of each at the start", [...p.asks].sort(), ["live", "plan", "slots"]);
    await p.wait(60000);
    const live = p.asks.filter(a => a === "live").length;
    check("the live figures every five seconds, the plan and the half hours seldom", live >= 11 && live <= 14 && p.asks.length === live + 2, p.asks.join());
    p.doc.hidden = true; p.doc.fire(p.doc.body, "visibilitychange");
    const seen = p.asks.length;
    check("the dots stand while nobody can see them", p.one("#power .pp").classList.contains("pp-still"));
    await p.pass(10 * MIN);
    checkIs("a page that nobody sees asks for nothing", p.asks.length, seen);
    p.doc.hidden = false; p.doc.fire(p.doc.body, "visibilitychange");
    await p.pass(200);
    check("seen again: it asks at once", p.asks.length > seen);
    p.doc.hidden = true; p.doc.fire(p.doc.body, "visibilitychange"); await p.pass(10 * MIN);
    p.box.live = () => new Promise(() => {});
    p.doc.hidden = false; p.doc.fire(p.doc.body, "visibilitychange");
    await p.beat(); await p.pass(300);
    const early = p.text("#ans-title"), title = p.text("#power-title"), told = p.live.length;
    await p.pass(3000);
    checkEq("while the answer is on its way nothing is called old", [title, p.text("#power-title"), p.text("#ans-title") === early, p.live.slice(told).filter(l => l[1]).length], ["Power now", "Power now", true, 0]);
    delete p.box.live;
    await p.wait(40000);
    checkIs("the dots run again", p.one("#power .pp").classList.contains("pp-still"), false);
    checkIs("one listener for the picture, however often it is drawn", p.doc.listeners.visibilitychange.length, (await open({}, { wait: 0 })).doc.listeners.visibilitychange.length);
}
{
    const p = await open(), was = p.one("#s-money .d-fig"), svg = p.one("#level svg");
    await p.wait(15000);
    checkEq("drawn again with nothing new, the page keeps its own parts", [p.one("#s-money .d-fig") === was, p.one("#level svg") === svg], [true, true]);
}
{
    const p = await open({ edit: s => { s.status.tariff.name = '<img src=x onerror="1">'; } });
    checkEq("a name from outside is text", [p.all("#energy img").length, p.text("#ans-over").includes("<img")], [0, true]);
}

// ── the picture's lines ─────────────────────────────────────────────────────
{
    const ctx = load(Date.UTC(2026, 11, 10, 12), "Europe/London", {}, ["power-picture.js"]), L = ctx.PowerPicture.lines;
    const AT = { sun: { x: 100, y: 50, r: 28 }, grid: { x: 100, y: 200, r: 28 }, house: { x: 500, y: 50, r: 28 }, battery: { x: 500, y: 200, r: 28 } };
    const ends = l => { const n = l.line.match(/-?[\d.]+/g).map(Number); return { x0: n[0], y0: n[1], x1: n[6], y1: n[7] }; };
    const gap = (l, k, end) => { const e = ends(l), tip = l.tip.match(/-?[\d.]+/g).map(Number); return Math.hypot((end ? tip[0] : e.x0) - AT[k].x, (end ? tip[1] : e.y0) - AT[k].y) - AT[k].r; };
    checkEq("no flow, no line", L([], AT, 300), []);
    const one = L([{ from: "sun", to: "house" }], AT, 300);
    checkEq("one line goes straight across, from the middle of one ring to the other", [one.length, ends(one[0]).y0, ends(one[0]).y1], [1, 50, 50]);
    check("and just clears both rings", gap(one[0], "sun") > 1 && gap(one[0], "sun") < 5 && gap(one[0], "house", true) > 1 && gap(one[0], "house", true) < 5, [gap(one[0], "sun"), gap(one[0], "house", true)]);
    const two = L([{ from: "sun", to: "battery" }, { from: "sun", to: "house" }], AT, 300);
    check("two from one mark leave side by side, the upper to the upper", ends(two[1]).y0 < ends(two[0]).y0 && Math.abs(ends(two[1]).y0 - ends(two[0]).y0) >= 9, two);
    const back = L([{ from: "battery", to: "house" }, { from: "battery", to: "grid" }], AT, 300);
    check("a line to the mark above leaves above the one that goes across", ends(back[0]).y0 < ends(back[1]).y0);
    check("and turns back at the middle", /C300 [\d.]+ 300 /.test(back[0].line), back[0].line);
    const all = L([{ from: "sun", to: "house" }, { from: "sun", to: "battery" }, { from: "sun", to: "grid" }], AT, 300).map(l => ends(l).y0);
    check("three keep their order: across, across and down, down its own side", all[0] < all[1] && all[1] < all[2], all);
    checkEq("a flow to a mark that this house has not got is left out", L([{ from: "sun", to: "battery" }], { sun: AT.sun }, 300), []);
    check("the tip points the way it goes", /l-9 /.test(one[0].tip) && /l9 /.test(L([{ from: "house", to: "sun" }], AT, 300)[0].tip), one[0].tip);
}

{
    const p = await open({}, { box: { live: { httpStatus: 401, error: "no" } }, wait: 20000 });
    checkEq("a key that is refused three times is asked for again", p.went, "index.html");
    // No answer at all from the house: the list that the tab had kept has its own time.
    const DOWN = new Error("Failed to fetch"), k = await open({}, { box: { live: DOWN, plan: DOWN, slots: DOWN }, read: false, wait: 0 }), was = k.h.now - 25 * MIN;
    k.s.device.lastChanged = stamp(was - 20000, k.h.o.zone).replace("T", " ");
    k._draw(Object.assign([k.s.device], { kept: true, readAt: was }));
    await k.pass(9000);
    checkEq("a list that the tab had kept is as old as it is", [/^At 11:45am|at 11:45am/.test(k.text("#ans-title")), (k.live.filter(l => l[0] === "power" && l[1]).pop() || [])[1]], [true, { at: was, stale: true }]);
}

// ── the page's file ─────────────────────────────────────────────────────────
{
    const html = read("energy.html"), css = read("dashboards-blocks.css");
    check("with Reduce Motion nothing runs", /prefers-reduced-motion:\s*reduce\)\s*\{\s*\.d-run\s*\{\s*animation:\s*none/.test(css) && /pp-dots d-run/.test(read("power-picture.js")));
    check("a figure of money is never cut in two", /#s-money \.d-figs > div \{[^}]*white-space: nowrap/.test(html));
    check("the bar keeps its colours on paper and in a reader's own colours", /:is\(\.d-split, \.d-kv\) i \{ forced-color-adjust: none; [^}]*print-color-adjust: exact/.test(html));
    check("it is as wide as the other pages of Energy, on every screen", !/--page-w/.test(html) && !/min-width: 1900px/.test(html));
    check("a title that is amber has the sheet's own colour for what can wait", /\.d-answer h1\.d-later\{color:var\(--warn\)\}/.test(css) && /\.d-bad\{color:var\(--bad\)\}/.test(css));
    const heavy = ["plan.html", "battery.html", "solar.html", "energy-history.html"].filter(f => /dashboards-(action|controls)\.js/.test(read(f)));
    checkEq("the pages of Energy that nothing is pressed on do not send for the scripts of the controls", heavy, []);
    check("no sum is worked out here: they are energy-view.js's", !/import_kwh|export_kwh.*[+*]|benefit_gbp|self_suff/.test(html.replace(/const COLUMNS[^;]*;/, "")));
}

done("Energy, Now");
