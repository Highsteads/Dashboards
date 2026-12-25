// Filename:    test_weather_view.mjs
// Description: What the weather is, in words (weather-view.js): the sentence at
//              the head of Weather for each kind of day and each thing that can
//              be missing, the four cards, the other sensors, the low battery,
//              the day the station's week begins and the day so far. A silent
//              rain gauge is never "dry", and Home's Weather card and the page
//              say the same of one reading.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_weather_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openControls } from "./lib/controls.mjs";
import { PAGES } from "./lib/page.mjs";
import { HOUR, MIN, NOW, eco, forecast, inverter, stamp, station } from "./lib/weather-air.mjs";

const open = (config = {}) => openControls({ devices: [], draw: () => "", config, scripts: ["energy-calc", "plan-view", "timeline-views", "weather-view", "home-view"] });
const p = await open(), V = p.win.WeatherView;
const read = (devices, sky, o = {}) => V.read(devices, sky, { now: NOW, asOf: NOW, ...o });
const says = (over, sky = null, o) => { const a = read(station(over), sky, o).answer; return [a.title, a.line, a.tone]; };
const card = (r, key) => { const c = r.cards.find(x => x.key === key); return c && [c.fig, c.beside, ...c.rows.map(x => x[0] + ": " + x[1])]; };
const old = (states, ago) => ({ ...states, lastUpdate: stamp(NOW - ago) });

console.log("\nthe answer, by the kind of day");
checkEq("nothing falling and none today", says({}), ["11 degrees and dry.", "", ""]);
checkEq("rain falling comes first", says({ rain: { rainRate: "1.2", rainDaily: "2.4" } }), ["It is raining, and 11 degrees.", "2.4 mm so far today.", ""]);
checkEq("the station settles that, whatever the forecast calls it now", says({}, forecast({ now_conditions: "drizzle" }))[0], "11 degrees and dry.");
checkEq("rain that is over is not called dry, nor said to have stopped", says({ rain: { rainDaily: "2.4" } })[0], "11 degrees. 2.4 mm of rain today.");
checkEq("a cold wind", says({ outdoor: { temperature: "2.1" }, wind: { windSpeed: "8" } })[0], "2 degrees, and feels like minus 4.");
checkEq("frost, in words", says({ outdoor: { temperature: "-3.2" }, wind: { windSpeed: "0" } })[0], "Minus 3 degrees and dry.");
checkEq("one degree is one", says({ outdoor: { temperature: "1.2" }, wind: { windSpeed: "0" } })[0], "1 degree and dry.");
checkEq("a gust of 30 mph is windy", says({ wind: { windGust: "17" } })[0], "11 degrees and windy, with gusts of 38 mph.");
checkEq("a hot damp day has the station's own figure", says({ outdoor: { temperature: "29", feelsLike: "33.1" } })[0], "29 degrees, and feels like 33.");
checkEq("the forecast stands under it, with what is left of the sun", says({}, forecast())[1], "Light rain is forecast today, 11 to 13 degrees. The sun sets at 3:42pm.");
{
    // At sunset the range goes, on Home as here: the station has measured what the day was (24-12-2026).
    const sets = Date.UTC(2026, 11, 22, 15, 42), at = (now, over, sky = {}) => { const r = read(station(over, now), forecast(sky, now), { now, asOf: now }), h = p.win.HomeView.weather(forecast(sky, now), station(over, now), now); return [r.answer.line, h.sky]; };
    checkEq("a minute before sunset the forecast has its range", at(sets - MIN), ["Light rain is forecast today, 11 to 13 degrees. The sun sets at 3:42pm.", "Light rain today, 11\u00b0 to 13\u00b0."]);
    checkEq("from sunset it has not, for the station says how warm it was", at(sets), ["Light rain is forecast today.", "Light rain today."]);
    checkEq("but it has where the station does not measure it", at(sets, { outdoor: null }), ["Light rain is forecast today, 11 to 13 degrees.", "Light rain today, 11\u00b0 to 13\u00b0."]);
    checkEq("  or is silent", at(sets, { outdoor: old({}, -160 * MIN) }), ["It is dry. Light rain is forecast today, 11 to 13 degrees.", "Light rain today, 11\u00b0 to 13\u00b0."]);
    checkEq("a forecast of a range alone says nothing then", at(sets, {}, { today_summary: "" }), ["", ""]);
    checkEq("frost in the range, in words", at(sets - MIN, {}, { today_min: -4.6, today_max: 1.2 })[0].slice(0, 45), "Light rain is forecast today, minus 5 to 1 de");
}
checkEq("several of a kind are forecast", says({}, forecast({ today_summary: "scattered showers" }))[1].slice(0, 27), "Scattered showers are forec");

console.log("\nthe answer, when something is missing");
{
    // A house whose only sensor is indoors has no Outside card for the pressure to stand on.
    const only = { outdoor: null, wind: null, rain: null, uv: null }, inside = (over = {}) => read(station({ ...only, ...over }), forecast()).others[0].words;
    check("a house with an indoor sensor alone is told its pressure", /, pressure [^,]*\d{3,4} hPa$/i.test(inside()), inside());
    check("one with an outside sensor has it on that card, and once", !/hPa/.test(read(station({}), forecast()).others[0].words));
    check("a silent one is not quoted", !/hPa/.test(inside({ indoor: old({}, 40 * MIN) })), inside({ indoor: old({}, 40 * MIN) }));
}
checkEq("a silent rain gauge is never dry", says({ rain: old({}, 40 * MIN) })[0], "11 degrees. The rain gauge is not reporting.");
checkEq("nor with rain on it from before", says({ rain: old({ rainRate: "3", rainDaily: "9" }, 40 * MIN) })[0], "11 degrees. The rain gauge is not reporting.");
checkEq("a house with no rain gauge is not called dry", says({ rain: null })[0], "11 degrees.");
checkEq("a silent outside sensor says so, and the gauge is still believed", says({ outdoor: old({}, 40 * MIN) }), ["The outside sensor is not reporting.", "It is dry.", "later"]);
checkEq("a wind that is not live gives no feels like", says({ outdoor: { temperature: "2.1" }, wind: old({ windSpeed: "8" }, 40 * MIN) })[0], "2 degrees and dry.");
{
    const all = station({}, NOW - 14 * HOUR), a = read(all, forecast()).answer;
    checkEq("the whole station silent says when", [a.title, a.line, a.tone], ["The weather station last reported at 9:59pm yesterday.", "The figures below are from then. Light rain is forecast today, 11 to 13 degrees. The sun sets at 3:42pm.", "later"]);
    checkEq("switched off in Indigo is no fault to look for", read(station().map(d => ({ ...d, enabled: false })), null).answer.title, "The weather station is disabled in Indigo.");
}
checkEq("only a forecast", (a => [a.title, a.line, a.tone])(read([], forecast()).answer), ["Light rain today, 11 to 13 degrees.", "From the forecast. This page has found no weather station that it can read. The sun sets at 3:42pm.", ""]);
checkEq("and its cards: what it knows of the sun, and none that is empty", read([], forecast()).cards.map(c => [c.key, c.fig, c.beside]), [["sun", "UV 1", "low, from the forecast"]]);
checkEq("neither: what to do", (r => [r.none, r.answer.title, r.answer.line])(read([], null)), [true, "This page has found no weather station that it can read.", "Install the Ecowitt plugin, or check that its devices are enabled in Indigo."]);
checkEq("a guest is not told to install anything", read([], null, { look: true }).answer.line, "");
checkEq("a forecast over three hours old is left out, without a word", says({}, forecast({ _writeTs: NOW / 1000 - 4 * 3600 }))[1], "");
checkEq("a house that has stopped answering is spoken of in the past", (a => [a.title, a.line, a.tone])(read(station({ rain: { rainRate: "2" } }), null, { was: "at 11:40am" }).answer), ["The house last answered at 11:40am.", "What is below was so then.", "later"]);

console.log("\nafter midnight");
{
    const night = Date.UTC(2026, 11, 22, 23, 40), at = m => night + m * MIN, sky = forecast({}, night + 10 * MIN), list = m => station({}, at(m));
    const line = m => read(list(m), sky, { now: at(m), asOf: at(m) }).answer.line, head = (m, f = sky) => { const a = read([], f, { now: at(m), asOf: at(m) }).answer; return [a.title, a.line]; };
    checkEq("just before it the forecast is today's, and just after it is not", [line(19).slice(0, 28), line(20)], ["Light rain is forecast today", "The sun rises at 8:17am."]);
    checkEq("but the sun rises a day on from the file's, as Home says it", card(read(list(40), sky, { now: at(40), asOf: at(40) }), "sun").slice(0, 3), ["Sunrise 8:17am", "today", "Sunset: 3:42pm"]);
    checkEq("in a house with only a forecast too", (r => [r.none, r.cards.map(c => [c.key, c.fig, c.beside])])(read([], sky, { now: at(40), asOf: at(40) })), [false, [["sun", "Sunrise 8:17am", "today"]]]);
    checkEq("a file from hours ago has no sun to give", read(list(300), sky, { now: at(300), asOf: at(300) }).answer.line, "");
    checkEq("a house with only a forecast is not told to install a station then", head(40), ["There is no forecast for today just now.", "A new one is asked for every hour."]);
    checkEq("nor when the forecast has not come for hours", read([], forecast({ _writeTs: NOW / 1000 - 4 * 3600 })).answer.title, "There is no forecast for today just now.");
    checkEq("the new one is today's", read(list(40), forecast({ _writeTs: at(30) / 1000 }), { now: at(40), asOf: at(40) }).answer.line.slice(0, 28), "Light rain is forecast today");
    const H = p.win.HomeView, home = m => { const w = H.weather(sky, list(m), at(m)); return [w.sky, w.sunrise]; };
    checkEq("Home's card the same", [home(19), home(20)], [["Light rain today.", "8:17am"], ["", ""]]);
    checkEq("but what asks only when the sun next rises still has the file", H.freshWeather(sky, at(40)), sky);
    // In summer the house's midnight is 11pm by the clock that the file is stamped in.
    const july = Date.UTC(2026, 6, 1, 22, 50), warm = m => read([], forecast({ _writeTs: july / 1000 }), { now: july + m * MIN, asOf: july + m * MIN }).answer.title;
    checkEq("by the house's midnight, in summer too", [warm(9), warm(10)], ["Light rain today, 11 to 13 degrees.", "There is no forecast for today just now."]);
    checkEq("a file with no stamp, from an older plugin, is taken as it is", V.todaysWeather({ today_max: 7 }, NOW).today_max, 7);
}

console.log("\ntomorrow's sunrise is one time on every page");
{
    // An evening in April at 51 north: up at 5:54:00am, and two minutes sooner tomorrow. The plan here is a minute out, to be told from the sum.
    const rise = Date.UTC(2026, 3, 22, 4, 54), set = Date.UTC(2026, 3, 22, 19, 4), now = Date.UTC(2026, 3, 22, 19, 30), DAY = 24 * HOUR, S = 1000;
    const sky = (r, s, at) => forecast({ _writeTs: at / S, sunrise: r / S, sunset: s / S }), plan = t => ({ decision: { dawn_at: new Date(t).toISOString().slice(0, 19) + "Z" } });
    const weather = (r, s, at, status) => card(read(station({}, at + (r === rise ? HOUR : 0)), sky(r, s, at), { now: at, asOf: at, status }), "sun").slice(0, 2);      // stamp() writes the winter's clock
    const home = (r, s, at, status) => p.win.HomeView.coming({ forecast: sky(r, s, at), status, statusAtMs: at }, at).map(c => [c.when, c.say]).slice(0, 1);
    checkEq("with a plan it is the plan's own, on Weather and in Coming up", [weather(rise, set, now, plan(rise + DAY - 63 * S)), home(rise, set, now, plan(rise + DAY - 63 * S))], [["Sunrise 5:52am", "tomorrow"], [["5:52am", "Sunrise."]]]);
    checkEq("with none it is worked out from today's two times, and not today's again", [weather(rise, set, now), home(rise, set, now)], [["Sunrise 5:51am", "tomorrow"], [["5:51am", "Sunrise."]]]);
    checkEq("a plan that is of this morning, or not of a sunrise at all, is not used", [rise, rise + 5 * HOUR + DAY, NaN].map(t => weather(rise, set, now, isNaN(t) ? { decision: { dawn_at: null } } : plan(t))[0]), Array(3).fill("Sunrise 5:51am"));
    checkEq("before it this morning's is the forecast's own, as the card on Home has it", weather(rise, set, rise - 30 * MIN, plan(rise + 63 * S)), ["Sunrise 5:54am", "today"]);
    // In the week of an equinox the day is as long everywhere, and says nothing of where the house is.
    const flat = [Date.UTC(2026, 2, 21, 6, 8), Date.UTC(2026, 2, 21, 18, 20), Date.UTC(2026, 2, 21, 20, 0)];
    checkEq("where it cannot be worked out it says about", [weather(...flat), home(...flat)], [["Sunrise about 6:08am", "tomorrow"], [["6:08am", "Sunrise, at about this time."]]]);
    checkEq("  but not of a time that the plan gives", weather(...flat, plan(flat[0] + DAY - 130 * S)), ["Sunrise 6:05am", "tomorrow"]);
    const late = flat[2] + 4 * HOUR + 10 * MIN, after = at => read(station({}, at), sky(flat[0], flat[1], at - 20 * MIN), { now: at, asOf: at }).answer.line;
    checkIs("  and the sentence just after midnight says it too", after(late), "The sun rises at about 6:08am.");
    const past = Date.UTC(2026, 3, 22, 23, 10), told = status => read([], sky(rise, set, past - 20 * MIN), { now: past, asOf: past, status }).cards.map(c => [c.fig, c.beside])[0];
    checkEq("  and there too the plan's own time comes first", [told(plan(rise + DAY - 63 * S)), told()], [["Sunrise 5:52am", "today"], ["Sunrise 5:51am", "today"]]);
    checkEq("with no sunset, or by the poles, it is about as well", [{ sunrise: rise / S }, { sunrise: rise / S, sunset: (rise + 23.5 * HOUR) / S }].map(f => V.nextSuns(f, now)).map(n => [n.rise - rise, n.about]), [[DAY, true], [DAY, true]]);
    // The same against real sums of the sun's height, which the battery manager makes: [latitude, sunrise, sunset, the next sunrise], in seconds.
    const KNOWN = [[-34, 1768280552, 1768331671, 1768367009], [-34, 1771393074, 1771440563, 1771479529], [-34, 1776839281, 1776878915, 1776925726], [-34, 1782025514, 1782061106, 1782111926], [-34, 1787207608, 1787247227, 1787293937], [-34, 1792386816, 1792433810, 1792473145], [-34, 1796791303, 1796842990, 1796877711], [28, 1768287164, 1768325090, 1768373561], [28, 1771396509, 1771437183, 1771482856], [28, 1776835695, 1776882551, 1776922038], [28, 1782018253, 1782068366, 1782104667], [28, 1787203959, 1787250825, 1787290390], [28, 1792389759, 1792430812, 1792476196], [28, 1796798387, 1796835889, 1796884828], [51, 1768291098, 1768321168, 1768377454], [51, 1771398427, 1771435293, 1771484708], [51, 1776833460, 1776884827, 1776919739], [51, 1782013523, 1782073096, 1782099938], [51, 1787201677, 1787253069, 1787288170], [51, 1792391389, 1792429156, 1792477890], [51, 1796802652, 1796831617, 1796889117], [60, 1768294235, 1768318038, 1768380548], [60, 1771399797, 1771433937, 1771486030], [60, 1776831796, 1776886528, 1776918025], [60, 1782009346, 1782077274, 1782095760], [60, 1787199969, 1787254739, 1787286514], [60, 1792392546, 1792427982, 1792479096], [60, 1796806154, 1796828111, 1796892645]];
    const out = KNOWN.map(([lat, r, s, next]) => Math.abs(V.nextSuns({ sunrise: r, sunset: s }, (s + 60) * S).rise / S - next));
    check("within forty seconds of the real one, north and south, summer and winter", out.every(x => x < 40), out.map(Math.round).join());
}

console.log("\nthe four cards");
{
    const r = read(station({ outdoor: { temperature: "2.1" }, wind: { windSpeed: "8" } }), forecast(), { panels: V.panels([inverter(3500)], NOW), weekFrom: "Sunday" });
    checkEq("Outside", card(r, "outside"), ["2.1\u00b0", "", "Feels like: \u22123.6\u00b0", "Humidity: 91%", "Dew point: 10.0\u00b0", "Pressure at the house: 981 hPa"].map(x => x.replace("\u2212", p.win.DashUI.deg(-1).slice(0, 1))));
    checkEq("Wind, in whole miles an hour and in words", card(r, "wind"), ["18 mph", "from the west-south-west", "Gust now: 9 mph", "Strongest today: 20 mph"]);
    checkEq("Rain", card(r, "rain"), ["0.0 mm", "today", "Last shower: 1.4 mm", "Since Sunday: 8.0 mm", "This month: 33.0 mm", "This year: 666 mm"]);
    checkEq("Sun", card(r, "sun"), ["UV 0", "low", "Sunrise: 8:17am", "Sunset: 3:42pm", "Solar panels now: 3.5 kW"]);
    // The sun is up from 8:17am to 3:42pm. In the dark there is no strength of it to tell, so the card leads with when it is back.
    const at = (h, m, over = {}, sky = {}) => { const now = Date.UTC(2026, 11, 22, h, m); return card(read(station(over, now), forecast(sky, now), { now, asOf: now, panels: { w: 0, why: "" } }), "sun"); };
    checkEq("after sunset the sun is back tomorrow", at(15, 42), ["Sunrise 8:17am", "tomorrow", "Sunset: 3:42pm", "UV: 0, low", "Solar panels now: 0 W"]);
    checkEq("before sunrise, today", at(8, 16), ["Sunrise 8:17am", "today", "Sunset: 3:42pm", "UV: 0, low", "Solar panels now: 0 W"]);
    checkEq("from sunrise to sunset it leads with the UV index", [at(8, 17)[0], at(15, 41)[0]], ["UV 0", "UV 0"]);
    checkEq("a sun sensor that still reads some leads with that", at(16, 0, { uv: { uvIndex: "1" } })[0], "UV 1");
    checkEq("one that is silent keeps its own card, with why", at(16, 0, { uv: old({}, 0) }).slice(0, 2), ["UV 0", "low"]);
    checkEq("a forecast that does not know the sunrise says nothing of it", at(16, 0, {}, { sunrise: null })[0], "UV 0");
    // stamp() writes the winter's clock, and the house is still on the summer's: an hour on.
    const night = Date.UTC(2026, 9, 24, 20), back = read(station({}, night + HOUR), forecast({ sunrise: Date.UTC(2026, 9, 24, 6, 50) / 1000, sunset: Date.UTC(2026, 9, 24, 16, 50) / 1000 }, night), { now: night, asOf: night });
    checkEq("over the night the clocks go back it is by tomorrow's clock", card(back, "sun").slice(0, 3), ["Sunrise 6:52am", "tomorrow", "Sunset: 5:50pm"]);
    const row = o => read(station(), null, { panels: { w: 10, why: "" }, ...o }).cards.find(c => c.key === "sun").rows.find(x => /panels/.test(x[0]));
    checkEq("the panels lead to their own page, and a guest, who has not got it, is not told of them", [row({})[2], row({ look: true })], ["solar.html", undefined]);
}
checkEq("a calm has no direction", card(read(station({ wind: { windSpeed: "0" } }), null), "wind").slice(0, 2), ["Calm", ""]);
checkEq("while it rains the shower is this one, and what falls comes first", card(read(station({ rain: { rainRate: "1.25", rainDaily: "2" } }), null), "rain").slice(0, 4), ["2.0 mm", "today", "Falling now: 1.3 mm an hour", "This shower: 1.4 mm"]);
checkEq("a station that measures no shower has no row of one", card(read(station({ rain: { rainEvent: "0" } }), null), "rain")[2], "This week, by the station: 8.0 mm");
checkEq("words for the sun's strength", [0, 2.9, 3, 6, 8, 11].map(V.uvWord), ["low", "low", "moderate", "high", "very high", "extreme"]);
checkEq("the points of the compass", ["N", "NE", "NNE", "SSW"].map(c => V.fromWords(c)).concat(V.fromWords("", 266), V.fromWords("", "")), ["from the north", "from the north-east", "from the north-north-east", "from the south-south-west", "from the west", ""]);
{
    const r = read(station({ outdoor: old({}, 40 * MIN), wind: { more: { enabled: false } }, rain: { more: { errorState: "no signal" } }, uv: { deviceOnline: false, lastUpdate: "" } }), null);
    const deaf = card(read(station({ indoor: old({}, 40 * MIN) }), null), "outside");
    check("the pressure is not taken from an inside sensor that is silent", !deaf.some(x => /Pressure/.test(x)) && deaf.some(x => /Humidity/.test(x)), deaf);
    checkEq("each silent card says why", r.cards.map(c => c.old), ["Last report 40 minutes ago", "Disabled in Indigo", "Reporting an error", "Offline"]);
}

console.log("\nother units");
{
    const f = station({ outdoor: { temperature: "52.5", temperatureUnit: "degF", dewPoint: "50" }, wind: { windSpeed: "10", windGust: "12", windSpeedUnit: "km/h" }, rain: { rainDaily: "0.1", rainUnit: "in" } });
    const r = read(f, forecast());
    checkEq("a Fahrenheit house has its forecast in Fahrenheit", [r.answer.title, r.answer.line.slice(0, 47)], ["53 degrees. 2.5 mm of rain today.", "Light rain is forecast today, 51 to 56 degrees."]);
    checkEq("and wind and rain as the others", [card(r, "outside")[0], card(r, "wind")[0], card(r, "rain")[0]], ["52.5\u00b0", "6 mph", "2.5 mm"]);
    checkEq("Home's range too, which was in Celsius there", p.win.HomeView.weather(forecast(), f, NOW).sky, "Light rain today, 51\u00b0 to 56\u00b0.");
}

console.log("\nHome's Weather card and the page say the same");
for (const [what, over] of [["a mild day", {}], ["a cold wind", { outdoor: { temperature: "2.1" }, wind: { windSpeed: "8" } }], ["a calm", { wind: { windSpeed: "0.1" } }], ["rain", { rain: { rainDaily: "4.2" } }],
    ["a hot day", { outdoor: { temperature: "30", feelsLike: "34" } }], ["Fahrenheit", { outdoor: { temperature: "36", temperatureUnit: "degF" }, wind: { windSpeed: "8" } }]]) {
    const h = p.win.HomeView.weather(null, station(over), NOW), r = read(station(over), null), o = card(r, "outside"), w = card(r, "wind"), rain = card(r, "rain");
    const feels = (o.find(x => /^Feels/.test(x)) || "").replace(/^Feels like: /, "");
    checkEq(what, [h.tempText, h.feels, h.wind.replace(/ [A-Z]+$/, ""), h.rain], [o[0], feels, w[0], rain[0] === "0.0 mm" ? "Dry" : rain[0]]);
}

console.log("\ninside and the others");
{
    const more = [
        eco(20, "Border", { moisture: "34" }), eco(21, "Storm Sensor", { strikeCount: "3", distance: "8", distanceUnit: "miles" }), eco(22, "Boiler Cupboard", { leakDetected: true }),
        eco(23, "Loft", { temperature: "9.5", temperatureUnit: "degC", humidity: "70" }), eco(24, "Something New", { flux: "4" }), eco(25, "Air Outside", { pm25: "7.4", co2: "0" }), eco(26, "Butt", { waterLevelPct: "61" }, { errorState: "no signal" }),
        { ...eco(27, "Fern", { moisture: "12" }), pluginId: "org.example.other" },
    ];
    const r = read(station().concat(more), null);
    checkEq("what wants somebody first, then inside, then the rest by name", r.others.map(o => [o.name, o.words, o.fault, o.later]), [
        ["Boiler Cupboard", "Water found", true, false], ["Inside", "20.5\u00b0, 49%", false, false], ["Border", "Moist 34%", false, false], ["Butt", "Reporting an error", false, true],
        ["Loft", "9.5\u00b0, 70%", false, false], ["Something New", "Heard just now", false, false], ["Storm Sensor", "3 strikes today, the last 8 miles away", false, false]]);
    checkEq("the air is on Air, with no verdict", V.airSensors(station().concat(more), NOW).map(a => [a.name, a.words]), [["Air Outside", "Fine dust 7.4"]]);
}

console.log("\nabout the station");
{
    const r = read(station({ uv: { solarRadiation: "700" } }), null, { arrayKwp: 10, panels: { w: 3500, why: "" } });
    checkEq("the instruments' own figures", r.about.rows, [["Name", "EasyStation_V5"], ["Model", "HP0000_Pro_V1"], ["Radio", "868 MHz"], ["Running for", "22 hours"], ["Sends every", "8 seconds"],
        ["Sunlight", "700 W on each square metre"], ["Of what this sun could give", "50%"], ["Wind direction", "250\u00b0"], ["Air dryness (VPD), for a greenhouse", "0.07 kPa"]]);
    const share = (sun, w) => read(station({ uv: { solarRadiation: sun } }), null, { arrayKwp: 10, panels: { w, why: "" } }).about.rows.some(x => /could give/.test(x[0]));
    checkEq("no share in low sun, nor over 130%", [share("40", 300), share("100", 3500), share("700", 3500)], [false, false, true]);
    checkEq("each sensor, its battery and its age", r.about.sensors.find(s => s.id === 3), { id: 3, name: "Garden Rain", words: "Battery OK. Heard just now", low: false });
    checkEq("a low battery comes out to the head of the page", read(station({ rain: { batteryLow: true } }), null).low, "The rain gauge\u2019s battery is low.");
    checkEq("two of them", read(station({ rain: { batteryLow: true }, wind: { batteryLow: "true" } }), null).low, "The batteries of the rain gauge and the wind sensor are low.");
    checkEq("none", r.low, "");
    checkEq("nor of a sensor that is disabled in Indigo: nobody has to see to it", read(station({ rain: { batteryLow: true, more: { enabled: false } } }), null).low, "");
}

console.log("\nthe day the station's week begins");
{
    const at = (d, h, m) => Date.UTC(2026, 11, d, h, m) / 1000, pt = (t, v) => ({ t, last: v, lastT: t, avg: v, min: v, max: v });
    const sunday = { before: { v: 12 }, points: [pt(at(18, 9, 0), 14), pt(at(20, 0, 1), 0), pt(at(21, 9, 0), 8)] };
    checkEq("seen in its records", V.resetDay(sunday), "Sunday");
    checkEq("another station's Monday", V.resetDay({ before: { v: 5 }, points: [pt(at(21, 0, 2), 0)] }), "Monday");
    checkEq("a fall at noon is a new gauge, not a week", V.resetDay({ before: { v: 5 }, points: [pt(at(20, 12, 0), 0)] }), "");
    checkEq("no records, no claim", [V.resetDay(null), V.resetDay({ points: [] })], ["", ""]);
    checkEq("on the day itself it is not a week ago", card(read(station(), null, { weekFrom: "Tuesday" }), "rain")[3], "This week, since midnight: 8.0 mm");
}

console.log("\nthe day so far");
{
    const from = Date.UTC(2026, 11, 22) / 1000, points = [[1, 9.1], [5, 8.6], [9, 10], [11, 12.2]].map(([h, v]) => ({ t: from + h * 3600, last: v, lastT: from + h * 3600, avg: v, min: v, max: v }));
    const d = V.daySoFar({ hours: 24, bucketSeconds: 300, now: NOW / 1000, points, before: { v: 9.4, t: from - 90000 } }, NOW);
    checkEq("said in a sentence", d.says, "Today it has been between 9 and 12 degrees, coldest at 5am.");
    // The clocks go back at 2am: that day has 25 hours, and the day they go forward has 23.
    for (const [what, day, hours, off] of [["the clocks go back", 25, 25, 1], ["the clocks go forward", 29, 23, 0]]) {
        const month = hours === 25 ? 9 : 2, begin = Date.UTC(2026, month, day) - off * HOUR, now = begin + (hours - 0.5) * HOUR;
        const pts = [0.25, 6, 12, hours - 1].map((h, i) => ({ t: (begin + h * HOUR) / 1000, last: 8 + i, lastT: (begin + h * HOUR) / 1000, avg: 8 + i, min: 8 + i, max: 8 + i }));
        const x = V.daySoFar({ hours: 25, bucketSeconds: 300, now: now / 1000, points: pts }, now);
        checkEq("the day " + what + " has " + hours + " hours, and now is in it", [x.from, (x.to - x.from) / HOUR, x.to > now, x.data[0].at], [begin, hours, true, begin + 0.25 * HOUR]);
    }
    // Just after midnight: there has been no day yet, and a tenth of a degree is not a peak.
    const flat = V.daySoFar({ hours: 24, bucketSeconds: 300, now: from + 2700, points: [10.6, 10.7, 10.7].map((v, i) => ({ t: from + 600 * (i + 1), last: v, lastT: from + 600 * (i + 1), avg: v, min: v, max: v })) }, from * 1000 + 45 * MIN);
    checkEq("a day that has hardly moved is said so far", flat.says, "It has been about 11 degrees so far today.");
    checkEq("and its scale is two whole degrees high at the least, with the line in it", flat.scale, { from: 10, to: 12 });
    checkEq("a day that has moved more has the chart's own", d.scale, {});
    check("the chart is given that scale", /y: \{ unit: "\\u00b0", dp: 1, \.\.\.d\.scale \}/.test(fs.readFileSync(path.join(PAGES, "ecowitt.html"), "utf8")));
    checkEq("from the house's midnight to the next", [d.from, d.to], [from * 1000, (from + 86400) * 1000]);
    check("the line opens at midnight and runs to now", d.data[0].at === from * 1000 && d.data[0].v === 9.4 && d.data[d.data.length - 1].at === NOW && d.data.every(x => x.v !== null));
    checkEq("no records, no chart", V.daySoFar({ hours: 24, points: [] }, NOW), null);
}

console.log("\nby the house's clock, wherever the phone is");
{
    const was = process.env.TZ;
    for (const zone of ["America/New_York", "Australia/Perth"]) {
        process.env.TZ = zone;
        const q = await open(), W = q.win.WeatherView, summer = Date.UTC(2026, 6, 1, 11, 0), sky = { sunrise: Date.UTC(2026, 6, 1, 3, 31) / 1000, sunset: Date.UTC(2026, 6, 1, 20, 48) / 1000, _writeTs: summer / 1000 };
        checkEq(zone + ", winter", W.read(station(), forecast(), { now: NOW, asOf: NOW }).cards.pop().rows.slice(0, 2), [["Sunrise", "8:17am"], ["Sunset", "3:42pm"]]);
        checkEq(zone + ", summer", W.read(station({}, summer - 0), sky, { now: summer, asOf: summer }).cards.pop().rows.slice(0, 2), [["Sunrise", "4:31am"], ["Sunset", "9:48pm"]]);
    }
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
}

console.log("\nevery page with Home's rules has these before them");
{
    const src = f => fs.readFileSync(path.join(PAGES, f), "utf8"), named = /["'](?:src=")?home-view\.js["']/;
    const users = fs.readdirSync(PAGES).filter(f => /\.html$/.test(f) && named.test(src(f)));
    check("there are some", users.length > 9, String(users.length));
    checkEq("weather-view.js comes first in each", users.filter(f => !(src(f).indexOf('"weather-view.js"') > 0 && src(f).indexOf('"weather-view.js"') < src(f).search(named))), []);
}

done();
