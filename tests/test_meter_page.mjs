// Filename:    test_meter_page.mjs
// Description: The page of one meter, run whole on a made-up plug (3.113.0):
//              what it asks for and in what order, the head of the page in each
//              state, what it costs, how far to trust it, which one it is, and
//              what stays when a reply is refused. How the day's line is drawn
//              is in test_meter_last_logged.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_meter_page.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { house, NOON } from "./lib/plugs.mjs";

const MIN = 60000, S = NOON / 1000, words = t => t.replace(/\u00a0/g, " ").replace(/\u200b/g, "");
const state = (name, value, display) => ({ name, value, display });
const METER = { state: "live", why: "", watts: 73.5, volts: 241.2, amps: 0.31, pf: 0.98, pfSource: "derived", onState: true, lastKnownWatts: null, voltsImplausible: false, voltsNote: null, ago: "12 seconds", todayOf: null, totalMonthOf: null,
    sources: { watts: "curWatts", volts: "voltage", amps: "current", today: "energyToday", total: "energyMonth" } };
const reply = (meter = {}, more = {}) => ({ ok: true, meter: meter === null ? null : { ...METER, ...meter },
    identity: { id: 5, name: "Desk <Lamp> Plug", folder: "Study", enabled: true, model: "Plug Two", subModel: "ui=Smart", address: "AA-1", deviceTypeId: "relay", pluginName: "Plug Driver", pluginVersion: "1.2.3", pluginRunning: true, errorState: "",
        lastSuccessfulComm: "2026-12-22 11:59:48", lastChanged: "2026-12-22T11:59:48", ...more.identity },
    states: more.states || [state("curWatts", 73.5, "73.5 W"), state("energyToday", 1.85, "1.850 kWh"), state("energyMonth", 9, "9.000 kWh"), state("deviceTempC", 31, "31 C"), state("wifiRssi", -61, ""), state("wifiSsid", "shed", ""), state("uptime", 93784, "")],
    props: more.props || { ip_address: "192.0.2.55", token: "(hidden)", listOfParts: "one,two,three" }, offset: { mean: 1.31, min: 0.8, max: 1.9 }, offsetDays: 7, offsetBuilding: false, ...more.top });
const points = v => Array.from({ length: 180 }, (_, i) => ({ t: S - 86400 + i * 480, avg: v + i % 3, min: v, max: v + 2, last: v + i % 3, lastT: S - 86400 + i * 480 + 60 }));
const history = v => ({ ok: true, now: S, hours: 24, bucketSeconds: 480, points: points(v), before: { t: S - 86460, v } });
const COSTS = house([{ id: 5, name: "Desk <Lamp> Plug", each: [1, 2, 1.5, 1, 0.5], w: 73 }]);

async function open(d = reply(), { fails = {}, costs = COSTS, config, search = "?id=5", ...at } = {}) {
    const say = { d, fails, costs, asks: [], busy: 0, most: 0 };
    const p = await openPage("meter.html", { at: NOON, width: 1100, search, config, ...at, answer: async (what, body) => {
        if (say.fails[what] !== undefined) return say.fails[what];
        if (what === "mainsMeter") return say.d;
        if (what === "plugCosts") return say.old ? say.costs.costs({}) : say.costs.costs(body);
        if (what === "historyQuery") {
            say.most = Math.max(say.most, ++say.busy); await null; say.busy--;
            return say.fails[body.state] || history(body.state === "voltage" ? 240 : 70);
        }
        return 404;
    } });
    await p.pass(200);
    return Object.assign(p, { say, count: (what, st) => p.asked.filter(a => a[0] === what && (!st || a[1].state === st)).length, head: () => [words(p.text("#ans-title")), words(p.text("#ans-line"))] });
}

console.log("what it asks, and in what order");
{
    const p = await open();
    checkEq("its reading, then what it costs and the two histories", p.asked.filter(a => a[0] !== "rooms.json").map(a => [a[0], a[1].id || a[1].state]), [["mainsMeter", 5], ["plugCosts", 5], ["historyQuery", "curWatts"], ["historyQuery", "voltage"]]);
    checkEq("the second history when the first is in: the plugin answers on one thread", p.say.most, 1);
    await p.pass(10 * MIN);
    checkEq("the reading every half minute, the costs every five, the histories every ten", [p.count("mainsMeter"), p.count("plugCosts"), p.count("historyQuery", "curWatts")], [21, 3, 2]);
    checkEq("it changes nothing in the house, and the browser complains of nothing", [p.commands, p.warnings], [[], []]);
    const lamp = await open(reply({ volts: null, sources: { watts: "curWatts" } }));
    checkEq("a meter with no voltage: its history is not asked for", lamp.count("historyQuery"), 1);
}

console.log("the head of the page");
{
    const p = await open();
    checkEq("its name, its watts, its room and what it has cost", p.head(), ["Desk <Lamp>: 74 W now.", "Study. Switched on. Read 12 seconds ago. It has cost 7.5p so far today."]);
    check("its name is text, not a tag", !p.has("#meter lamp"));
    checkEq("and in the tab", p.doc.title, "Desk <Lamp> \u00b7 Dashboards");
    checkEq("the way back is Plugs", p.one(".dn-back").getAttribute("href"), "plugs.html");
    const of = async (m, more) => (await open(reply(m, more))).head();
    checkEq("a lamp put out that never sends a nought", await of({ watts: 0, onState: false, lastKnownWatts: 73.5, volts: null, ago: "2 hours", sources: { watts: "curWatts" } }),
        ["Desk <Lamp> is switched off.", "Study. It last sent 74 W and does not send a nought, so that is not counted. It speaks only when something changes, and last did 2 hours ago. It has cost 7.5p so far today."]);
    check("a panel that feeds in says so", /It is feeding power in\./.test((await of({ watts: -200 }))[1]));
    const gone = await of({ state: "dead", why: "the device is not answering", ago: "3 hours" }, { identity: { errorState: "no answer" } });
    check("one that does not answer: said, with no figure as one of now", gone[0] === "Desk <Lamp> is not answering." && /Every figure below is the last it sent, not one of now\./.test(gone[1]) && !/W now/.test(gone.join()), gone.join(" "));
    const dead = await open(reply({ state: "dead", why: "the device is not answering" }, { identity: { errorState: "no answer" } }));
    check("in red, and its card is of what it last sent", dead.one("#ans-title").className === "d-bad" && dead.text("#o-now h2") === "What it last sent", dead.one("#ans-title").className);
    const off = await open(reply({ state: "dead", why: "the device is disabled in Indigo" }, { identity: { enabled: false } }));
    checkEq("disabled in Indigo is no fault", [off.head()[0], off.one("#ans-title").className], ["Desk <Lamp> is disabled in Indigo.", ""]);
    checkEq("a thing that is no meter", (await open(reply(null, { top: { why: "this device reports no power" } }), { costs: house([{ id: 7, name: "Other", each: [1], w: 1 }]) })).head(), ["Desk <Lamp> does not measure power.", "Study. This device reports no power."]);
}

console.log("what it costs");
{
    const p = await open();
    checkEq("the four figures that its row on Plugs has", p.all(".m-figs > div").map(d => words(d.words)), ["Today 7.5p 0.50 kWh", "Yesterday 15p 1.0 kWh", "7 days 90p 6.0 kWh", "30 days 90p 6.0 kWh"]);
    checkEq("and a day of it", words(p.text("#say-days")), "It costs about 21p a day, from 15p to 30p.");
    const none = await open(reply(), { costs: house([{ id: 7, name: "Other", each: [1], w: 1 }]) });
    checkEq("one that keeps no count", words(none.text("#o-cost .d-card")), "It measures its power but keeps no count, so there is no cost.");
    const never = await open(reply(), { costs: house([{ id: 5, name: "Desk Plug", each: [null, null], w: 1 }]) });
    check("one that has never sent any", /^It has never sent an energy figure/.test(never.text("#o-cost .d-card")), never.text("#o-cost"));
    const fed = await open(reply(), { costs: house([{ id: 5, name: "Desk Plug", each: [1, 1], w: 1, in: 6 }, { id: 6, name: "Strip Plug", each: [2, 2], w: 5 }]) });
    check("one fed through another: that it is counted there", /It is fed through Strip Plug, whose figures have it in them already/.test(fed.text("#o-cost")), fed.text("#o-cost"));
    // The page of one that is disabled: its past days are in "Plugs since removed" (plugs 10).
    const shut = await open(reply({ state: "dead", why: "the device is disabled in Indigo" }, { identity: { enabled: false } }), { costs: house([{ id: 7, name: "Other", each: [1], w: 1 }]) });
    checkEq("one that is disabled in Indigo is not one that keeps no count", words(shut.text("#o-cost .d-card")), "It is disabled in Indigo, so nothing is added up for it now.");
    const p2 = await open(reply(), { fails: { plugCosts: 503 } });
    check("refused: why, and the rest of the page stands", !/\d+p|£/.test(p2.text("#o-cost")) && p2.has("#ch-watts"), p2.text("#o-cost"));
    p2.say.fails = {}; p2.say.old = true;
    await p2.pass(MIN);
    checkEq("asked again soon; and a plugin from before, that sends them all, does as well", p2.all(".m-figs > div").length && words(p2.all(".m-figs > div")[0].words), "Today 7.5p 0.50 kWh");
    const kwh = await open(reply(), { costs: house([{ id: 5, name: "Desk Plug", each: [1, 1, 1, 1], w: 1 }], { rate: null }) });
    const PRICE = "Priced at each day\u2019s cheap rate, now 15p a unit, the 2am to 5am rate. Anything bought at another time costs more.";
    checkEq("the price it goes by, in sight (plugs 1)", words(p.text("#o-cost .m-quiet")), PRICE);
    const some = house([{ id: 5, name: "Desk Plug", each: [1, 1, 0, 1, 1], w: 1 }], { days: 5 }), one = some.costs;
    some.costs = body => { const r = one(body); r.unpricedDays = 2; r.plug.days = r.plug.days.map((d, i) => (i === 1 || i === 2 ? { ...d, pence: null } : d)); return r; };
    check("and the days without one on which it used something (plugs 7)", words((await open(reply(), { costs: some })).text("#o-cost .d-card")).endsWith(PRICE + " One day has no price on record, so what was used on it is not in the money."));
    checkEq("no price: energy, under its own heading", [kwh.text("#o-cost h2"), words(kwh.all(".m-figs > div")[0].words)], ["What it uses", "Today 1.0 kWh"]);
}

console.log("yesterday's figures, and an old reading (plugs 2)");
{
    const eve = Date.UTC(2026, 11, 22, 23, 50), h = house([{ id: 5, name: "Desk Plug", each: [1, 2, 1.5, 1, 0.5], w: 73 }], { at: eve }), p = await open(reply(), { at: eve, costs: h });
    check("before midnight it is so far today", /It has cost 7\.5p so far today\./.test(p.head()[1]) && p.text("#o-now h2") === "Now", p.head().join(" "));
    p.say.fails = { mainsMeter: 503, plugCosts: 503, historyQuery: 503 };
    await p.pass(15 * MIN);
    checkEq("after it, with no answer since", p.head(), ["Desk <Lamp>: 74 W when last read.", "Study. That was at Tue 22 Dec 11:50pm."]);
    checkEq("no figure for today, nor the day before's for yesterday", p.all(".m-figs > div").map(d => words(d.words)), ["Today \u2013", "Yesterday \u2013", "7 days 90p 6.0 kWh", "30 days 90p 6.0 kWh"]);
    check("and what time the rest are from", words(p.text("#o-cost .m-quiet")).startsWith("Figures as at Tue 22 Dec 11:49pm."), p.text("#o-cost .m-quiet"));
    checkEq("nor are its volts of now", p.text("#o-now h2"), "What it last sent");
    const off = await open(reply({ watts: 0, onState: false }), { at: eve, costs: h });
    off.say.fails = { mainsMeter: 503 };
    await off.pass(5 * MIN);
    checkEq("one that was off", off.head()[0], "Desk <Lamp> was switched off when last read.");
    p.say.fails = {}; p.say.costs = house([{ id: 5, name: "Desk Plug", each: [1, 2, 1.5, 1, 0.5], w: 73 }], { at: Date.UTC(2026, 11, 23, 0, 5) });
    await p.pass(6 * MIN);
    checkEq("and then it is as ever", p.head(), ["Desk <Lamp>: 74 W now.", "Study. Switched on. Read 12 seconds ago. It has cost 7.5p so far today."]);
}

console.log("the last 24 hours");
{
    const p = await open();
    checkEq("between what and what", words(p.text("#say-watts")), "Between 70 W and 72 W.");
    check("with the way to say what counts as running", p.one("#o-day a").getAttribute("href") === "settings.html#runs-above" && p.text("#o-day a") === "Set the watts that count as running" && p.one("#o-day a").classList.contains("d-more"));
    const set = await open(reply(), { config: { runsAbove: { 5: 12 } } });
    check("which it names once it is set", /above about 12 W/.test(words(set.text("#say-watts"))) && /Counts as running above 12 W/.test(words(set.text("#o-day a"))), set.text("#o-day"));
    // Asked again and refused (F-107).
    p.say.fails = { curWatts: { ok: false, error: "The logger is not answering" } };
    const before = p.count("historyQuery", "curWatts");
    await p.pass(10 * MIN + 1000);
    check("a refusal leaves what was drawn", p.has("#ch-watts") && /Between 70 W/.test(words(p.text("#say-watts"))), p.text("#o-day"));
    await p.pass(MIN);
    check("and it is asked again before another ten minutes are gone", p.count("historyQuery", "curWatts") >= before + 2, p.count("historyQuery", "curWatts") - before);
    const none = await open(reply(), { fails: { curWatts: { ok: false, error: "The logger is not answering" } } });
    check("refused at the first: the card says why, and the voltage is drawn", !none.has("#ch-watts") && none.has("#ch-volts") && none.text("#o-day p").length > 10, none.text("#o-day"));
}

console.log("volts, amps and power factor");
{
    const rows = async (m, more) => (await open(reply(m, more))).all("#o-now .d-kv").map(k => words(k.words));
    checkEq("as it sent them, and what was worked out", await rows(), ["Volts 241.2 V", "Current 0.310 A", "Power factor 0.98 worked out from the other three"]);
    checkEq("a power factor the meter sent", (await rows({ pfSource: "reported" }))[2], "Power factor 0.98");
    checkEq("no power factor on a tiny load says why", (await rows({ pf: null, pfSource: "load too small to judge" }))[2], "Power factor too little power to judge");
    checkEq("nothing but figures that have not come: no card at all, and one figure brings it back (30)", [(await open(reply({ volts: null, voltsNote: "none for over a week", amps: null, pf: null }))).one("#o-now").hidden, (await rows({ volts: null, pf: null })).length], [true, 2]);
    checkEq("volts that have not been sent for a week are missing, and it says so", (await rows({ volts: null, voltsNote: "none for over a week" }))[0], "Volts none for over a week");
    const few = async m => { const p = await open(reply({ pf: null, pfSource: "", ...m })); return [p.one("#o-now").hidden ? "" : words(p.text("#o-now .d-card")), words(p.text("#trust p"))]; };
    checkEq("one that measures neither has no card, and the part below says it of the volts (30)", await few({ volts: null, amps: null, sources: { watts: "curWatts" } }), ["", "It does not send its volts, so there is nothing to compare with the inverter."]);
    checkEq("one that measures the current alone says so beside it", (await few({ volts: null, sources: { watts: "curWatts", amps: "current" } }))[0], "Current 0.310 A It does not send its volts.");
    const bad = await open(reply({ volts: 12, voltsImplausible: true }));
    check("volts that cannot be right: said there, and the part on trust is open", /12\.0 V which cannot be right/.test(words(bad.text("#o-now"))) && bad.one("#trust").hasAttribute("open") && /12 V cannot be right while it is working\./.test(words(bad.text("#trust"))), bad.text("#o-now"));
}

console.log("how far to trust it");
{
    const p = await open(), t = words(p.text("#trust"));
    check("closed while there is nothing wrong", !p.one("#trust").hasAttribute("open"));
    check("how far its volts are from the inverter's", /Over seven days its volts were 1\.31 V higher than the inverter on average, from \+?0\.80 to \+?1\.90 V\. Neither/.test(t), t);
    const old = await open(reply({}, { top: { offsetGenerated: S - 20 * 3600 } }));
    check("and an old comparison says its day (F-009)", /1\.90 V\. They were compared yesterday\./.test(words(old.text("#o-trust"))), words(old.text("#o-trust")));
    check("which is no error of this one's", /Neither is calibrated/.test(t));
    const alone = await open(reply(), { config: { sigenAvailable: false } });
    check("no inverter: said, and nothing else is said of one", /There is no inverter here to compare its volts with\./.test(alone.text("#trust")) && !/inverter|reference/i.test(alone.text("#meter").replace(/There is no inverter here to compare its volts with\./, "")), alone.text("#trust"));
    // Volts that stopped a month ago: told once, and not that there are not enough of them yet (eyes 9 g).
    const oldVolts = { ok: true, now: S, hours: 24, bucketSeconds: 480, points: [], before: { t: S - 29 * 86400 - 60, v: 246.5 } }, gone = more => open(reply({ volts: null, voltsNote: "none for over a week" }, { top: { offset: null } }), { fails: { voltage: oldVolts }, ...more });
    checkEq("volts that stopped long ago: when, how many, and nothing said twice", words((await gone()).text("#trust")).replace("How far to trust it", "").trim(), "It last sent its volts 29 days ago (246.5 V), so they cannot be compared with the inverter.");
    checkEq("with no inverter, when they stopped is all there is", words((await gone({ config: { sigenAvailable: false } })).text("#trust")).replace("How far to trust it", "").trim(), "There is no inverter here to compare its volts with. Its volts: nothing was logged in the last 24 hours. The last reading was 246.5 V, 29 days ago.");
    const fresh = await open(reply({}, { top: { offset: null } }));
    check("one that still sends them has not sent enough yet, and its line is there", /It has not sent enough volts yet to compare with the inverter\./.test(words(fresh.text("#trust"))) && fresh.has("#ch-volts"), fresh.text("#trust"));
    const odd = await open(reply(), { costs: house([{ id: 5, name: "Desk Plug", each: [1, 1, 1, 1], w: 1, disagrees: { days: 7, kwh: 12, wattsKwh: 6 } }]) });
    check("a count that disagrees with its watts opens it", odd.one("#trust").hasAttribute("open") && /its counter says 12\.0 kWh for the last 7 full days, and its watts add up to about 6\.0/.test(words(odd.text("#trust"))), odd.text("#trust"));
    odd.one("#trust").removeAttribute("open");
    odd.doc.fire(odd.one("#trust"), "toggle");
    await odd.pass(31000);
    check("shut by hand, it stays shut", !odd.one("#trust").hasAttribute("open"));
}

console.log("energy and condition, and which one it is");
{
    const cond = async (m, more) => (await open(reply(m, more))).all("#condition .d-kv").map(k => words(k.words));
    checkEq("the meter's own words", await cond(), ["Used today 1.850 kWh", "Used this month 9.000 kWh", "Powered up for 1 day, 2 hours", "Its own temperature 31\u00b0C", "Wi-Fi signal \u221261 dBm on shed"]);
    checkEq("a figure that belongs to another day is not called today's", (await cond({ todayOf: "2026-12-21", totalMonthOf: "2026-11-30" })).slice(0, 2), ["Used on Monday 21 December 1.850 kWh", "Used in November 9.000 kWh"]);
    checkEq("and one of last year says which (F-199)", (await (async () => { const p = await open(reply({ todayOf: "2026-12-20", totalMonthOf: "2026-11-30" }), { at: Date.UTC(2027, 0, 2, 12) }); return p.all("#condition .d-kv").map(k => words(k.words)); })()).slice(0, 2), ["Used on Sunday 20 December 2026 1.850 kWh", "Used in November 2026 9.000 kWh"]);
    const p = await open(reply({}, { identity: { pluginRunning: false } })), which = p.all("#which .d-kv").map(k => words(k.words));
    check("the plugin that drives it, and that it is not running", which.includes("Driven by Plug Driver 1.2.3 not running"), which.join(" | "));
    check("its address by a name a person knows", which.includes("IP address 192.0.2.55"), which.join(" | "));
    check("what is hidden stays so", p.text("#setup").includes("(hidden)"));
    checkEq("every reading it sends is there, and closed", [p.all("#readings tr").length, p.one("#readings").hasAttribute("open")], [7, false]);
}

console.log("the way back to Plugs");
{
    // Opened from Plugs, with Today chosen: a step back in the browser, which has the choice, the open list and the place.
    const back = async (referrer, { length = 3, leaves = true, key = false } = {}) => {
        const html = read("meter.html").replace("<script>", `<script>document.referrer = ${JSON.stringify(referrer)}; window.stepped = 0; Object.assign(history, { length: ${length}, back() { window.stepped++; } });`);
        const p = await open(reply(), { html }), a = p.one(".dn-back");
        if (key) p.doc.fire(a, "click", { metaKey: true }); else await p.press(a);
        if (leaves) (p.win.listeners.pagehide || []).forEach(f => f({}));
        await p.pass(1000);
        return [a.getAttribute("href") || a.href, p.win.stepped, p.went];
    }, HERE = "http://192.0.2.10:8176/public/dashboards/", TODAY = HERE + "plugs.html?by=today";
    checkEq("from Plugs: the step back, once, and no page of its own", (await back(TODAY)).slice(1), [1, ""]);
    checkEq("a step that goes nowhere: the same address, with the choice", (await back(TODAY, { leaves: false })).slice(1), [1, TODAY]);
    checkEq("in a tab of its own there is no step: the link, with the choice", (await back(TODAY, { length: 1 })).slice(1), [0, TODAY]);
    checkEq("held with a key it is the browser's to open", (await back(TODAY, { key: true })).slice(1), [0, ""]);
    checkEq("from What's on, or from another site: the plain link", [await back(HERE + "active.html"), await back("https://example.com/plugs.html")], [["plugs.html", 0, "plugs.html"], ["plugs.html", 0, "plugs.html"]]);
}

console.log("a key that is refused");
{
    // Three refusals in a row, by the reading or by the costs, and the page goes to ask for the key (code 39).
    const NO = { httpStatus: 401, error: "no" }, SILENT = { httpStatus: 503, error: "x" };
    const by = async fails => { const p = await open(); p.say.fails = fails; await p.pass(20 * MIN); return p.went; };
    checkEq("the reading, the costs, and one that is only silent", [await by({ mainsMeter: NO }), await by({ mainsMeter: SILENT, plugCosts: NO }), await by({ mainsMeter: SILENT, plugCosts: SILENT })], ["index.html", "index.html", ""]);
}

console.log("no meter, and no answer");
{
    const p = await open(reply(), { search: "" });
    checkEq("none chosen: where to choose one, and nothing is asked", [p.head(), p.asked.length], [["No meter is chosen.", "Press one on Plugs to open it here."], 0]);
    const q = await open(reply(), { fails: { mainsMeter: new Error("Failed to fetch") } });
    check("no answer at all: in words", q.head()[0] === "Nothing to show yet." && !/Failed to fetch|undefined/.test(q.head()[1]) && q.one("#parts").hidden, q.head().join(" "));
    q.say.fails = {};
    await q.pass(MIN);
    checkEq("and then it is as ever", q.head()[0], "Desk <Lamp>: 74 W now.");
    const g = await open(reply(), { config: { apiKey: "" } });
    checkEq("a guest is sent Home, and nothing is asked", [g.went, g.asked.length], ["index.html", 0]);
}
done();
