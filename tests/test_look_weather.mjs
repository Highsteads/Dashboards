// Filename:    test_look_weather.mjs
// Description: The Weather page (ecowitt.html), run whole in a made-up house.
//              First the faults mended on 22-12-2026, held in the page as it is
//              now: no figure is coloured (F-148), the instrument's words stay
//              out of the way (F-149), a card of old readings can be read
//              (F-118), the details keep the keyboard and give it back (F-119),
//              and a page that would read the same is not drawn again (F-202,
//              F-203). Then what is new on 24-12-2026: it opens with its answer,
//              and says so in each of the ways a house can lack something. It
//              sends no command. The sentences themselves are held by
//              test_weather_view.mjs. Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_look_weather.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";
import { HOUR, MIN, NOW, eco, forecast, inverter, openWeather, stamp, station } from "./lib/weather-air.mjs";

const source = read("ecowitt.html"), style = /<style>([\s\S]*?)<\/style>/.exec(source)[1].replace(/\/\*[\s\S]*?\*\//g, "");
const midnight = Date.UTC(2026, 11, 22) / 1000, pt = (h, v) => ({ t: midnight + h * 3600, last: v, lastT: midnight + h * 3600, avg: v, min: v, max: v });
const DAY = { ok: true, hours: 24, bucketSeconds: 300, now: NOW / 1000, before: { v: 9.4, t: midnight - 100 }, points: [pt(1, 9.1), pt(5, 8.6), pt(9, 10), pt(11, 12.2)] };
const WEEK = { ok: true, hours: 360, before: { v: 12 }, points: [{ t: midnight - 2 * 86400 + 60, last: 0, lastT: midnight - 2 * 86400 + 60, avg: 0, min: 0, max: 0 }] };

console.log("\na house with a station");
{
    const p = await openWeather({ records: { temperature: DAY, rainweekly: WEEK } });
    checkEq("before the first reading it says that it asks", p.says(), ["", "Asking the house"]);
    await p.show(station().concat(inverter(3500)));
    checkEq("it opens with its answer", p.says(), ["11 degrees and dry.", "Light rain is forecast today, 11 to 13 degrees. The sun sets at 3:42pm."]);
    checkEq("four cards, each with its name", p.cards(), ["Outside", "Wind", "Rain", "Sun"]);
    checkEq("Outside", p.card("Outside"), "11.4\u00b0 Humidity 91% Dew point 10.0\u00b0 Pressure at the house 981 hPa");
    // An arrow that points to where the wind comes from is read by half the world as where it goes (24-12-2026).
    checkEq("the wind has its words, and no arrow to be read the wrong way", [/^4 mph from the west-south-west /.test(p.card("Wind")), p.all("#cards .w-fig svg").length], [true, 0]);
    checkEq("what is outside stands together: the day's chart comes before the sensors inside", p.one("#parts").children.map(c => c.id), ["cards", "day", "others", "about"]);
    check("a temperature is written one way in every figure", !/\u00b0\s*[CF]|\d \u00b0/.test(p.text("main")) && /Inside 20\.5\u00b0, 49%/.test(p.text("#others")), p.text("#others"));
    check("the week begins on the day its records show (F-151)", /Since Sunday 8\.0 mm/.test(p.card("Rain")), p.card("Rain"));
    checkEq("the panels lead to Solar", p.all("#cards a").map(a => [a.getAttribute("href"), a.words]), [["solar.html", "Solar panels now 3.5 kW"]]);
    checkEq("the day so far has its sentence", p.text("#say-day"), "Today it has been between 9 and 12 degrees, coldest at 5am.");
    checkEq("and its chart, named by that sentence", [p.drawn.day.saysAt, p.drawn.day.x.from, p.drawn.day.marks.length], ["say-day", midnight * 1000, 1]);
    checkEq("what is asked of the records", p.reads.filter(r => r[0] === "getHistory").map(r => r.slice(1)), [[1, "temperature", 25, 300], [3, "rainweekly", 360, 1000]]);
    check("the instruments' words are in the fold and nowhere before it (F-149)", !/VPD|868|W on each|250\u00b0/.test(p.text("#cards") + p.text("#others") + p.says().join()) && /Radio 868 MHz.*Wind direction 250\u00b0.*VPD/.test(p.text("#about")), p.text("#about"));
    checkEq("a row for each sensor there, with a way to its readings", p.all("#about .d-i").map(b => b.getAttribute("aria-label")), ["Garden Outdoor", "Garden Rain", "Garden Sun", "Garden Wind", "Kitchen Indoor", "Station"].map(n => "Details for " + n));
    checkEq("it sends no command", p.commands, []);
    checkEq("and asks the plugin for one thing, the plan that knows tomorrow's sunrise", p.asked, [["weather.json"], ["sigenApi", { path: "status", query: {} }]]);
    const none = await openWeather({ config: { sigenAvailable: false } });
    await none.show(station());
    checkEq("  and in a house without the battery manager not for that", none.asked, [["weather.json"]]);
}
check("no figure is coloured: cold is not a choice, and warm is not a fault (F-148)", !/--(bad|accent|good)\b/.test(style.replace("var(--accent-text)", "")) && !/opacity/.test(style));
check("the page has its main part, the room row, and no old sheet", /<main class="d-page"/.test(source) && /<nav data-dn-row>/.test(source) && !/dashboards-(bridge|controls)\.css|dn-narrow/.test(source));

// In large text the figure goes under its name, and its unit is not broken in two.
check("a row too long for its line wraps between the name and the figure", /#cards \.d-kv \{ flex-wrap: wrap;/.test(style) && /#cards \.d-kv > :first-child \{ flex: none; max-width: 100%; \}/.test(style) && /#cards \.d-kv > :last-child \{ flex: 1 1 auto; justify-content: flex-end; \}/.test(style));

console.log("\nthe sheet of a sensor");
{
    const css = read("dashboards-blocks.css");
    check("the way to the cost wraps in it too, so that large text does not send the sheet sideways", /:is\(\.r-sheet,\.a-run\) \.d-more\{white-space:normal\}/.test(css));
    check("its rows wrap whole too, and its Close is never cut into letters", /\.r-sheet \.d-kv\{flex-wrap:wrap;/.test(css) && /\.r-sheet \.d-kv>span:first-child\{flex:none;max-width:100%\}/.test(css) && /\.r-sheet>header>\.d-btn\{flex:none\}/.test(css));
    const p = await openWeather({ config: { apiKey: "made-up" } }), shown = () => ["#details-what", "#details-about", "#details-all"].map(s => !p.one(s).hidden);
    await p.show(station());
    check("what only the sheet needs is not fetched with the page", !/src="(nightcheck-view|floorplan-view|room-view)\.js"/.test(source) && !p.win.RoomView);
    await p.press('#about [data-details-id="3"]');
    checkEq("opened, it says at once what it is of", [p.one("#details").open, p.text("#details-title"), p.text("#details-now"), shown()], [true, "Garden Rain", "Fetching the readings", [false, false, false]]);
    checkEq("  and fetches them, each after the last", await p.fetched(), ["nightcheck-view.js", "floorplan-view.js", "room-view.js"]);
    check("  then it has the readings", shown().every(Boolean) && /33/.test(p.text("#details-readings")), p.text("#details"));
    await p.readings(station({ rain: { rainMonthly: "47" } }));
    check("a sheet that is open follows a new reading", /47/.test(p.text("#details-readings")) && !/\b33\b/.test(p.text("#details-readings")), p.text("#details-readings"));
    await p.press("#details header button");
    await p.press('#about [data-details-id="2"]');
    checkEq("the next one has it all, and asks for nothing", [p.text("#details-title"), await p.fetched(), shown()], ["Garden Wind", [], [true, true, true]]);
}
{
    const p = await openWeather({ config: { apiKey: "made-up" } });
    await p.show(station());
    await p.press('#about [data-details-id="3"]');
    await p.fetched({ fail: true });
    checkEq("scripts that do not come are told in words", p.text("#details-now"), "The readings could not be fetched. Close this and open it again.");
    await p.readings(station({ rain: { rainMonthly: "47" } }));
    checkEq("  which stand while the page goes on", [p.text("#details-now"), await p.fetched()], ["The readings could not be fetched. Close this and open it again.", []]);
    await p.press("#details header button");
    await p.press('#about [data-details-id="3"]');
    checkEq("  and opened again it asks again", [(await p.fetched()).length, /47/.test(p.text("#details-readings"))], [3, true]);
}

console.log("\nthe day's chart");
{
    const units = async unit => { const p = await openWeather({ records: { temperature: DAY } }); await p.show(station({ outdoor: { temperatureUnit: unit } })); return p.drawn.day.y.unit; };
    checkEq("is in degrees as every figure is, whichever the station measures in", [await units("degF"), await units("degC")], ["\u00b0", "\u00b0"]);
}

console.log("\nafter midnight");
{
    // The forecast was written at 11:40pm. The page is opened at 11:50pm and stands open.
    const day = Date.UTC(2026, 11, 22, 23, 50), sky = forecast({ _writeTs: (day - 10 * MIN) / 1000 });
    let file = sky, asked = 0;
    const p = await openWeather({ at: day, sky: () => (asked++, structuredClone(file)) });
    await p.show(station({}, day));
    check("until then it is today's", /^Light rain is forecast today/.test(p.says()[1]), p.says()[1]);
    const before = asked;
    await p.pass(45 * MIN);
    await p.readings(station({}, day + 45 * MIN));
    checkEq("then yesterday's is not told as today's, but for its sun, a day on", [p.says(), p.card("Sun")], [["11 degrees and dry.", "The sun rises at 8:17am."], "Sunrise 8:17am today Sunset 3:42pm UV 0, low"]);
    check("  and the new one is looked for sooner than the half hour", asked - before > 10, asked - before);
    file = forecast({ _writeTs: (day + 46 * MIN) / 1000, today_summary: "clear sky" });
    await p.pass(MIN);
    await p.readings(station({}, day + 46 * MIN));
    check("  so that it is told within a minute", /^Clear sky is forecast today/.test(p.says()[1]), p.says()[1]);
    const now = asked;
    await p.pass(10 * MIN);
    checkEq("  and then it is left alone again", asked, now);
}

console.log("\nan old reading");
{
    const p = await openWeather({ sky: null }), list = station({ outdoor: { lastUpdate: stamp(NOW - 40 * MIN) }, rain: { batteryLow: true } });
    await p.show(list);
    check("the card says how old, and its figures go grey", /^Last report 40 minutes ago 11\.4/.test(p.card("Outside")) && p.all("#cards .w-old").length === 1 && /\.w-old \.d-fig[^{]*\{ color: var\(--text-2\)/.test(style), p.card("Outside"));
    check("not so faint that it cannot be read (F-118)", /\.w-warn \{[^}]*color: var\(--warn\)/.test(style));
    checkEq("a low battery is under the answer", [p.text("#ans-low"), p.one("#ans-low").hidden], ["The rain gauge\u2019s battery is low.", false]);
    await p.pass(5 * MIN);
    check("its age goes on though nothing in the house has changed", /Last report 45 minutes ago/.test(p.card("Outside")), p.card("Outside"));
    checkEq("and the house's silence is told in the past", p.says()[0], "The house last answered at noon.");
    check("what was read is still there", p.cards().length === 4);
}

console.log("\na house without");
{
    const p = await openWeather({ sky: forecast() });
    await p.show([]);
    checkEq("a station: the forecast is the answer", p.says(), ["Light rain today, 11 to 13 degrees.", "From the forecast. This page has found no weather station that it can read. The sun sets at 3:42pm."]);
    checkEq("with the one card it can fill", [p.cards(), p.one("#day").hidden, p.one("#about").hidden, p.one("#others").hidden], [["Sun"], true, true, true]);
    const q = await openWeather({ sky: null });
    await q.show([]);
    checkEq("a forecast too: what to do", [...q.says(), q.one("#parts").hidden], ["This page has found no weather station that it can read.", "Install the Ecowitt plugin, or check that its devices are enabled in Indigo.", true]);
    const r = await openWeather({ sky: null, records: { temperature: new Error("no SQL Logger") } });
    await r.show(station());
    checkEq("records: no chart, and no words of it", [r.one("#day").hidden, r.text("#day")], [true, ""]);
    const s = await openWeather({ sky: null, config: { sigenAvailable: false } });
    await s.show(station().concat(inverter(3500)));
    check("Sigenergy Manager: a leftover inverter is not believed", !/panels/.test(s.text("#parts")));
    const t = await openWeather({ sky: null });
    await t.show(station().concat(inverter(3500, NOW - 20 * MIN)));
    check("a live inverter: why there is no figure", /Solar panels now No reading from the inverter lately/.test(t.card("Sun")), t.card("Sun"));
}

console.log("\na guest");
{
    const p = await openWeather({ config: { guestToken: "made-up" } });
    await p.show(station().concat(inverter(3500)));
    checkEq("has the page, but for the panels, whose page they have not got", [p.cards().length, p.all("#cards a").length, /Solar panels/.test(p.text("main"))], [4, 0, false]);
    p.run("openDeviceDetails(3)");
    await p.fetched();
    checkEq("and the readings of a sensor, without its full record", [p.one("#details").open, p.text("#details-title"), p.one("#details-record").hidden], [true, "Garden Rain", true]);
}

console.log("\na reading that does not come");
{
    const p = await openWeather();
    await p.noAnswer();
    checkEq("is said in words, with no code", p.says(), ["Cannot reach the house yet.", "Trying again."]);
    await p.show(station());
    checkEq("the next good one draws the page", p.says()[0], "11 degrees and dry.");
    await p.noAnswer();
    checkEq("and one that fails after that leaves it", p.says()[0], "11 degrees and dry.");
    const q = await openWeather();
    q.win.WeatherView.read = () => { throw new Error("made-up fault"); };
    await q.show(station());
    checkEq("a fault in the drawing is not a page that waits for ever", q.says(), ["This page could not show the reading.", "Loading it again may help."]);
}

console.log("\nthe keyboard's place");
{
    const p = await openWeather();
    await p.show(station());
    const was = ["#cards", "#others", "#about"].map(s => p.one(s).children[0]);
    await p.readings(station().concat({ id: 90, name: "Lamp", states: {} }));
    check("a page that would read the same is not drawn again (F-202)", ["#cards", "#others", "#about"].every((s, i) => p.one(s).children[0] === was[i]));
    p.one('#about [data-details-id="2"]').focus();
    await p.readings(station({ gateway: { model: "HP0001" } }));
    checkEq("one that is drawn again gives the keyboard its place back (F-203)", p.doc.activeElement.getAttribute("data-details-id"), "2");
    p.one('#about [data-details-id="3"]').focus();
    await p.press('#about [data-details-id="3"]');
    await p.fetched();
    checkEq("the details are the browser's own dialog, which keeps the keyboard in it (F-119)", [p.one("#details").localName, p.one("#details").open, p.one("#details").getAttribute("aria-labelledby"), p.text("#details-title")], ["dialog", true, "details-title", "Garden Rain"]);
    check("it says what the sensor reads", /rain/i.test(p.text("#details-readings")), p.text("#details-readings").slice(0, 200));
    await p.press("#details header button");
    checkEq("closing it gives the place back to the button it came from", [p.one("#details").open, p.doc.activeElement.getAttribute("data-details-id")], [false, "3"]);
}

done();
