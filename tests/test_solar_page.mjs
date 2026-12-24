// Filename:    tests/test_solar_page.mjs
// Description: The Solar page, whole, on a made-up house: what it asks for and
//              how often, that the day is held against the morning's forecast
//              and not against the one made anew all day (F-036), each set of
//              panels by itself, and what it says when the house is silent,
//              has no panels, no forecast or no SigenEnergyManager.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { house } from "./lib/energy-house.mjs";
import { openPage, read } from "./lib/page.mjs";

const MIN = 60000, SHARE = [0.25, 0.75], NOW = "2026-12-10 13:10";
/* A house with two sets of panels, whose morning's forecast was a half more than the present one. */
function sunny({ now = NOW, sets = 2, morning = 1.5, split = true, edit, ...rest } = {}) {
    const h = house({ now, sets, ...rest, edit: s => {
        const today = s.slots.filter(x => x.t.startsWith("2026-12-10")), site = Array(24).fill(null), hour = Number(now.slice(11, 13));
        for (let i = 0; i <= hour; i++) site[i] = 0;
        today.forEach(x => { const m = Number(x.t.slice(11, 13)) * 60 + Number(x.t.slice(14, 16)) - 15; if (m > 0) site[Math.floor(m / 60)] += x.pv_kwh; });
        s.stringHours = { ok: true, date: "2026-12-10", site, hours: site.map(v => (v && split ? [v * SHARE[0], v * SHARE[1], 0, 0] : null)) };
        (s.status.solar.strings || []).forEach((x, i) => { x.kwp = 2; x.w = Math.round(s.status.solar.power_w * SHARE[i]); });
        if (morning) s.status.first_forecast = { date: "2026-12-10", seen: "00:45", kwh: 7, late: false, hours: Object.fromEntries(Object.entries(s.status.hourly_forecast).map(([k, v]) => [k, Math.round(v * morning * 100) / 100])) };
        if (edit) edit(s);
    } });
    return { ...h, told: () => h.E.solar(h.src, h.now) };
}
async function open(h, { fails = null, older = false, ...rest } = {}) {
    const is = { src: h.src, fails, hours: null, slots: null, weather: h.src.forecast };
    const p = await openPage("solar.html", { at: h.now, config: { sigenDeviceId: 900 }, ...rest, house: { getDevice: () => is.src.device }, answer: (what, body) => {
        if (what === "weather.json") return is.weather || 404;
        if (is.fails) return is.fails;
        if (what === "solarStringHours") return is.hours || is.src.stringHours;
        if (what !== "sigenApi") return 404;
        const data = body.path === "history" ? { hours: 24, slots: is.src.slots.slice(-48) } : is.src.status;
        if (body.path === "history" && is.slots) return is.slots;
        return older ? data : { stamp: "", whole: true, data };
    } });
    const charts = {};
    const spy = p.win.DashChart.show; p.win.DashChart.show = (box, spec) => { charts[spec.id] = spec; return spy(box, spec); };
    return Object.assign(p, { is, charts, says: () => [p.text("#ans-title"), p.text("#ans-line")], asks: path => p.asked.filter(a => (a[1] && a[1].path || a[0]) === path).length,
        named: id => charts[id].marks.map(m => m.name), mark: (id, name) => charts[id].marks.find(m => m.name === name) });
}
const words = s => String(s).replace(/\s+/g, " ").trim(), sum = l => l.reduce((t, x) => t + (x.v || 0), 0);
const show = (p, on) => { p.doc.hidden = !on; p.doc.visibilityState = on ? "visible" : "hidden"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); };

{
    const p = await open(sunny(), { fails: new Promise(() => {}) });
    checkEq("before the house has answered, nothing is claimed", [p.has("#ans-title .d-skel"), p.one("#parts").hidden, /kWh|no solar/i.test(p.text("#content"))], [true, true, false]);
}
{
    const h = sunny(), t = h.told(), p = await open(h);
    await p.pass(6000);
    checkEq("the answer is the shared one", p.says(), [t.say, t.line]);
    check("with the figures of the day", /3\.\d kWh so far/.test(p.says()[0]), p.says()[0]);
    checkEq("every part is there", ["o-hours", "o-against", "o-sets", "o-next", "o-since", "o-how"].map(i => p.one("#" + i).hidden), Array(6).fill(false));
    checkIs("the day against the morning's forecast, by name", p.text("#o-against h2"), "Today against this morning\u2019s forecast");
    check("and it is behind that one, though level with the present one", h.src.status.solar.actual_today_kwh > 2.9 && t.against.state === "behind" && p.text("#say-against").startsWith(t.against.say), p.text("#say-against"));
    checkIs("how good the forecast has been stands under its band, once", p.text("#content").split(t.accuracy).length, 2);
    // Each hour that is over against the morning, each one to come by the latest (F-036).
    const line = p.mark("solar", "Forecast").data, hour = n => line.find(x => new Date(x.at).getUTCHours() === n).v;
    checkEq("the dashes: the morning's for what is over, the latest for what is to come", [hour(10), hour(12), hour(13), hour(14)], [0.9, 1.8, 1, 0.6]);
    check("and the page says which is which", /dashes are this morning.s forecast for the hours that are over, and the latest one for those to come/.test(p.text("#o-hours")));
    checkEq("the hour that runs is not a finished one", p.mark("solar", "Made").data.filter(x => x.open).map(x => new Date(x.at).getUTCHours()), [13]);
    checkEq("the running total, inside what is likely", [p.named("against"), p.mark("against", "Likely").data.length > 3], [["Likely", "Forecast", "Made"], true]);
    checkEq("a row for each set", p.all(".p-sets li").map(l => l.querySelector(".d-kv").words), t.sets.map(x => words(`${x.name} ${x.size} ${x.text}`)));
    checkEq("with a bar of its size, in the sun's colour, as the chart above it", p.all(".p-sets .d-meter i").map(i => i.getAttribute("style")), t.sets.map(x => `width:${x.share}%;--k:var(--e-solar)`));
    checkIs("the title is black on a day like any other", p.one("#ans-title").className, "");
    checkEq("both charts name every third hour, and no more", [p.charts.solar.x.hours, p.charts.against.x.hours], [3, 3]);
    check("and what it made today", p.all(".p-sets li").every((l, i) => l.words.includes(t.sets[i].kwhText)));
    checkIs("tomorrow", p.text("#o-next .d-card"), words(`${t.tomorrow.say} ${t.tomorrow.likely}`));
    check("nothing is spare to sell, so nothing is said of it", !t.tomorrow.spare && !/spare/.test(p.text("#content")));
    checkIs("since it was put in, with the air it saved", p.text("#o-since .d-card"), words(`${t.since.say} ${t.since.air} ${t.since.miles}`));
    check("how the forecast is made is closed, and says when the morning's was read", !p.one("#how").open && t.made.every(m => p.text("#how").includes(m)) && /first of the day, read at 12:45am/.test(p.text("#how")));
    checkEq("nothing is ordered of the house, nor its inverter asked while it answers", [p.commands, p.reads], [[], []]);
}
{
    const h = sunny(), t = h.told(), p = await open(h);
    let address = ""; p.win.history.replaceState = (a, b, u) => { address = u; };
    await p.pass(6000);
    checkEq("the panels are shown together at first", [p.button("All together").getAttribute("aria-pressed"), p.named("solar")], ["true", ["Made", "Forecast"]]);
    await p.press(p.button("Each set"));
    checkEq("and each bar beside takes the shade that its set has in the chart", p.all(".p-sets .d-meter i").map(i => /--k:var\(([\w-]+)\)/.exec(i.getAttribute("style"))[1]), ["--roof-west", "--roof-east"]);
    checkEq("each set by itself", [p.button("Each set").getAttribute("aria-pressed"), p.named("solar"), address], ["true", ["Back", "Front", "Forecast"], "/public/dashboards/solar.html?sets=each"]);
    checkEq("with what each made in the day", t.sets.map(x => Math.abs(sum(p.mark("solar", x.name).data) - x.kwh) < 0.1 && p.mark("solar", x.name).total), t.sets.map(x => x.kwhText.replace(" today", "")));
    checkEq("nothing is marked as missing before the first sun", p.mark("solar", "Front").data.filter(x => x.v == null && x.to <= h.now).length, 0);
    p.one("#how").setAttribute("open", ""); p.doc.fire(p.one("#how"), "toggle");
    p.is.src = sunny({ now: "2026-12-10 13:20", edit: s => { s.status.solar.bias_factor = 0.5; } }).src;
    await p.pass(MIN);
    checkEq("what the reader chose and opened stays through a new reading", [p.button("Each set").getAttribute("aria-pressed"), p.one("#how").open, /50%/.test(p.text("#how"))], ["true", true, true]);
    await p.press(p.button("All together"));
    checkIs("and back, with a clean address", address, "/public/dashboards/solar.html");
    const q = await open(sunny(), { search: "?sets=each" });
    await q.pass(6000);
    checkEq("a link opens the same", q.named("solar"), ["Back", "Front", "Forecast"]);
}
{
    const p = await open(sunny());
    await p.pass(5 * MIN - 1000);
    checkEq("the live figures every five seconds, the hours every five minutes", [p.asks("status"), p.asks("solarStringHours"), p.asks("history"), p.asks("weather.json")], [60, 1, 1, 1]);
    await p.pass(2000);
    checkEq("so", [p.asks("status"), p.asks("solarStringHours"), p.asks("history"), p.asks("weather.json")], [61, 2, 2, 1]);
    check("and only what the page shows", p.asked.filter(a => a[1] && a[1].path === "status").every(a => a[1].part === "live") && p.asked.filter(a => a[1] && a[1].path === "history").every(a => a[1].query.hours === 24 && a[1].fields.length === 4));
    await p.pass(2000);
    show(p, false);
    const before = p.asked.length;
    await p.pass(30 * MIN);
    checkIs("nothing is asked for while nobody can see it", p.asked.length, before);
    const said = p.says();
    p.is.fails = new Promise(() => {});
    show(p, true);
    await p.pass(3900);
    checkEq("shown again it asks at once, and does not call its reading old before there is time for an answer", [p.asked.length > before, p.says()], [true, said]);
}

// ── the hours, when some of them are not known ──────────────────────────────
{
    const h = sunny(), p = await open(h, { search: "?sets=each" });
    p.is.hours = { ...h.src.stringHours, hours: h.src.stringHours.hours.map((v, i) => (i === 10 ? null : v)) };
    await p.pass(5 * MIN + 6000);
    checkEq("an hour whose sets are not known is its total, by name", [p.named("solar"), p.mark("solar", "Not known by set").data.filter(x => x.v != null).map(x => new Date(x.at).getUTCHours())], [["Back", "Front", "Not known by set", "Forecast"], [10]]);
}
{
    const p = await open(sunny({ split: false }), { search: "?sets=each" });
    await p.pass(6000);
    checkEq("where the sets are not kept by the hour, no choice is offered", [p.has("[data-sets]"), p.named("solar"), p.all(".p-sets li").length], [false, ["Made", "Forecast"], 2]);
}
{
    const p = await open(sunny({ sets: 1 }));
    await p.pass(6000);
    checkEq("one set of panels is not told twice", [p.has("[data-sets]"), p.one("#o-sets").hidden, p.one("#o-next").hidden, p.one("#o-side").hidden], [false, true, false, false]);
}
{
    const p = await open(sunny({ edit: s => { s.status.solar.strings[0].w = 0; } }));
    await p.pass(6000);
    checkEq("a set that gives nothing while the other does says so, and only that one", p.all(".p-sets li").map(l => l.querySelectorAll(".p-later").length), [1, 0]);
}

// ── the forecast, when there is none of the morning, or none at all ─────────
for (const [name, more] of [["an older plugin, which answers with whole replies and keeps no morning's forecast", { older: true }], ["no morning's forecast", {}]]) {
    const h = sunny({ morning: 0 }), p = await open(h, more);
    await p.pass(6000);
    checkEq(name + ": held against the present one, and so named", [p.text("#o-against h2"), p.says(), /this morning.s/.test(p.text("#content"))], ["Today against the forecast", [h.told().say, h.told().line], false]);
}
{
    const p = await open(sunny({ morning: 0, edit: s => { s.status.hourly_forecast = {}; Object.assign(s.status.solar, { today_kwh: null, tomorrow_kwh: null, remaining_kwh: null }); } }));
    await p.pass(6000);
    checkEq("no forecast: no line of one, no name of one, and no empty card", [p.named("solar"), p.one("#o-against").hidden, p.one("#o-next").hidden, p.one("#o-hours").hidden], [["Made"], true, true, false]);
}
{
    const h = sunny({ now: "2026-12-10 19:10", edit: s => { Object.assign(s.status.solar, { tomorrow_surplus_kwh: 4, tomorrow_revenue_gbp: 0.6 }); } }), t = h.told(), p = await open(h);
    await p.pass(6000);
    checkEq("after dark the day is told as over, and no hour is still to come", [p.says()[0], / so far/.test(p.says()[0]), p.has("#o-hours .p-quiet"), p.mark("solar", "Made").data.some(x => x.open)], [t.say, false, false, false]);
    check("what is spare to sell tomorrow is said when there is any", t.tomorrow.spare && p.text("#o-next").includes(t.tomorrow.spare), p.text("#o-next"));
}

// ── a house that lacks something, or does not answer ────────────────────────
{
    const p = await open(house({ now: NOW, sun: 0 }));
    await p.pass(6000);
    checkEq("no panels: said, and nothing else", [p.says()[0], p.one("#parts").hidden, p.has("#ans-title .d-skel")], ["There are no solar panels here.", true, false]);
}
{
    const h = sunny(), p = await open(h);
    await p.pass(6000);
    p.is.fails = new Error("Failed to fetch"); await p.pass(6000); p.is.fails = null;       // once unheard is soon forgotten
    p.is.src.status.flags.modbus_connected = false;
    p.is.src.device.errorState = "timeout"; p.is.src.device.lastChanged = "2026-12-10 12:40:00";
    await p.pass(2 * MIN);
    checkEq("a silent inverter: the frame says when it was heard last, and not Live", (l => [l && l.stale, l && new Date(l.at).toISOString()])(p.live.filter(l => l[0] === "power").pop()[1]), [true, "2026-12-10T12:40:00.000Z"]);
    checkIs("a silent inverter: the title is amber or red", p.one("#ans-title").className, { bad: "d-bad", later: "d-later" }[p.win.EnergyView.readings({ ...p.is.src, statusAtMs: p.clock.now() }, p.clock.now()).tone]);
    check("a silent inverter: said, with no \"now\" for its last reading", /inverter is not answering/.test(p.says()[1]) && !/ W now/.test(p.says()[1]), p.says()[1]);
    checkIs("its device is asked for its time, once a minute", p.reads.length, 2);
    p.is.src.status.flags.modbus_connected = true;
    await p.pass(6000);
    checkIs("live again", p.live.filter(l => l[0] === "power").pop()[1], null);
    check("and it is heard again", !/not answering/.test(p.says()[1]) && / now\./.test(p.says()[1]), p.says()[1]);
}
{
    const h = sunny(), p = await open(h);
    await p.pass(6000);
    const marked = () => (p.live.filter(l => /^liveness/.test(l[0])).pop() || [])[1], heard = marked().at;
    p.is.fails = new Error("Failed to fetch");
    await p.pass(MIN);
    check("a minute with no answer: Live has the time of the last one, and does not run on", marked().at - heard < 6000, [marked().at - heard]);
    await p.pass(9 * MIN);
    check("the house is silent: what was read stands, with its time", /1:1\dpm/.test(p.says().join(" ")) && !/ now\./.test(p.says()[1]) && /keeps asking/.test(p.says()[1]) && !p.one("#parts").hidden, p.says().join(" | "));
    p.is.fails = null;
    await p.pass(MIN);
    checkEq("and heard again", [/keeps asking/.test(p.says()[1]), / now\./.test(p.says()[1])], [false, true]);
}
const why = async fails => { const p = await open(sunny(), { fails }); await p.pass(6000); return [p.says()[1], p.one("#parts").hidden, p.has("#ans-title .d-skel")]; };
checkEq("no SigenEnergyManager", await why({ httpStatus: 503, ok: false, reason: "sem_absent", error: "SigenEnergyManager is not installed" }), ["SigenEnergyManager is not installed. This page keeps asking.", true, false]);
checkEq("one that does not answer", await why({ httpStatus: 502, ok: false, error: "bad gateway" }), ["SigenEnergyManager is not answering. This page keeps asking.", true, false]);
checkEq("no house at all", await why(new Error("Failed to fetch")), ["The house is not answering. This page keeps asking.", true, false]);
{
    const p = await open(sunny({ edit: s => { s.status.solar.strings[0].label = "<img src=x>"; } }), { search: "?sets=each" });
    await p.pass(6000);
    checkEq("a set's name is text", [p.all("img").length, p.text("#o-sets").includes("<img src=x>")], [0, true]);
}
{
    const p = await open(sunny(), { fails: 401 });
    await p.pass(MIN);
    checkIs("after three refusals of its key the page asks for it again", p.went, "index.html");
}
{
    const p = await open(sunny(), { config: { apiKey: "" } });
    await p.pass(200);
    checkEq("a device without a key goes Home and asks nothing", [p.went, p.asked.length], ["index.html", 0]);
}
{
    const p = await open(sunny(), { html: read("solar.html").replace('<script src="dashboards-ui.js"></script>', m => m + `<script>window.DashFeatures = { sigenAbsent: name => { window.leaves = name; return true; } };</script>`) });
    await p.pass(MIN);
    checkEq("a house without SigenEnergyManager is told which page it was, and asks for nothing", [p.win.leaves, p.asked.length], ["Solar", 0]);
}

done();
