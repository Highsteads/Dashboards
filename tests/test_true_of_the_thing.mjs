// Filename:    tests/test_true_of_the_thing.mjs
// Description: Lines that were true of a plug or a valve and told the reader
//              something false of the TV or the room (23-12-2026). On a mild day
//              the heating controller goes for a degree or two less than the
//              timetable: half the radiators said "Turned down to 12 for now"
//              with no reason, though their rooms had all that was asked. And a
//              room whose TV was on standby said "the TV and sound are on",
//              because their plugs were. Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_true_of_the_thing.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { HOUR, MIN, NOW, openControls, radiator, relay, stamp, unanswered, week } from "./lib/controls.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { read } from "./lib/page.mjs";

const p = await openControls({ devices: [], draw: () => "", scripts: ["weather-view", "home-view", "heating-view"] });
const V = p.win.HeatingView, T = p.win.DashTile, Z = T.zone;
const status = more => ({ ok: true, serverNow: NOW / 1000, boostExpiry: null, boostHours: null, boostRooms: [], handHolds: [], summerExpiry: null, ...more });
const HOLD = { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 100 * MIN) };
const plain = html => html.replace(/<span class="sr-only">.*?<\/span>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
// A radiator's card in this weather: its word at the top right, and the lines under it. The timetable has 17 at noon.
function card(by, d, o = {}) {
    Z.setStatus(by === null ? null : status(by === undefined ? {} : { weatherOffset: by }));
    const html = T.radiator(d, { now: NOW, ...o });
    const head = /<div class="d-h">(.*?)<\/div>/.exec(html)[1];
    return { says: plain((/<span class="d-s d-(?:dim|flame|bad)">(.*)<\/span>$/.exec(head) || ["", ""])[1]),
             foot: [...html.matchAll(/<p class="d-s d-\w+ d-foot">(.*?)<\/p>/g)].map(m => plain(m[1])).join(" | "), all: plain(html) };
}
const hall = (reads, set, more) => radiator(1, "Hall Radiator", reads, set, { ...HOLD, ...more });

console.log("\nwhat the heating goes for in this weather");
{
    const aim = (by, d) => { Z.setStatus(status({ weatherOffset: by })); const m = Z.meant(d, NOW); return [m.temp, m.aim]; };
    checkEq("the timetable's figure stands, and beside it what is aimed at", [aim(-2, hall(15.2, 12)), aim(-1, hall(15.2, 12)), aim(0, hall(15.2, 12)), aim(1, hall(15.2, 12))], [[17, 15], [17, 16], [17, 17], [17, 18]]);
    checkEq("a valve set above it is under another rule, such as a morning that the weather leaves alone", [aim(-2, hall(15.2, 22)), aim(-2, hall(15.2, 17))], [[17, 17], [17, 17]]);
    checkEq("a figure that cannot be right is no figure", ["-2", null, NaN, 12, undefined, true].map(by => aim(by, hall(15.2, 12))[1]), [17, 17, 17, 17, 17, 17]);
    Z.setStatus(status({ weatherOffset: -2 })); Z.setStatus(null);
    checkIs("and with no answer from the controller there is none", Z.meant(hall(15.2, 12), NOW).aim, 17);
    const hot = radiator(1, "Hall Radiator", 60, 54, { "setpointHeat.ui": "54 °F", timetableData: week([[0, 63]]) });
    checkIs("its degrees are Celsius, so a house in Fahrenheit is left as it was", aim(-2, hot)[1], 63);
    Z.setStatus(status({ weatherOffset: -2, handHolds: [{ id: 1, room: "Hall", until: (NOW + HOUR) / 1000 }] }));
    checkEq("a figure set by hand is not touched by the weather", [Z.meant(hall(15.2, 19), NOW).from, Z.meant(hall(15.2, 19), NOW).aim], ["hold", undefined]);
}

console.log("\na radiator's card on a mild day");
{
    checkEq("the room has all that is asked, though less than the timetable: enough, and why", [card(-2, hall(15.2, 12)).says, card(-2, hall(15.2, 12)).foot], ["Warm enough", "Aiming for 15° while it is mild outside."]);
    checkEq("a degree less", [card(-1, hall(15.7, 12)).says, card(-1, hall(15.7, 12)).foot], ["Warm enough", "Aiming for 16° while it is mild outside."]);
    checkEq("the same room when the weather takes nothing off", [card(0, hall(15.2, 12)).says, card(0, hall(15.2, 12)).foot], ["Not heating", "Turned down to 12° for now."]);
    checkEq("by the room's own sensor where there is one", [card(-2, hall(18, 12), { inRoom: 15.1 }).says, card(-2, hall(18, 12), { inRoom: 15.1 }).foot], ["Warm enough", "Aiming for 15° while it is mild outside."]);
    checkEq("colder than that too, and turned down: that is said, and no aim", [card(-2, hall(13.9, 12)).says, card(-2, hall(13.9, 12)).foot], ["Not heating", "Turned down to 12° for now."]);
    checkEq("colder than that, and set to it: the aim is why it is not set higher", [card(-2, hall(14.2, 15)).says, card(-2, hall(14.2, 15)).foot], ["Not heating", "Aiming for 15° while it is mild outside."]);
    checkEq("a room as warm as its timetable needs no reason", [card(-2, hall(16.8, 12)).says, card(-2, hall(16.8, 12)).foot], ["Warm enough", ""]);
    check("the figure is still the timetable's, and plus and minus go from it", / 17° Meant to be /.test(card(-2, hall(15.2, 12)).all) && Z.meant(hall(15.2, 12), NOW).temp === 17, card(-2, hall(15.2, 12)).all);
    checkIs("a thermometer that has gone old gives no reason", card(-2, hall(15.2, 12, { temperatureSeenEpoch: (NOW - 9 * HOUR) / 1000 })).says, "");
}

console.log("\nwhen snow is forecast");
{
    const on = { heatDemand: 40, hvacHeaterIsOn: true };
    checkEq("a room that is heated past its timetable says why", [card(1, hall(17.1, 18, on)).says, card(1, hall(17.1, 18, on)).foot], ["Heating, 40%", "Aiming for 18° while snow is forecast."]);
    checkIs("one below its timetable needs no reason to be heated", card(1, hall(15.9, 18, on)).foot, "");
    checkEq("the one is not enough where the other was", [card(1, hall(17.2, 18)).says, card(1, hall(17.2, 18)).foot], ["Not heating", ""]);
}

console.log("\nthe Heating page says it once, with the temperature outside");
{
    const l = (...d) => V.zones(d, { rooms: { Hall: { radiators: [1] }, Loft: { radiators: [2] } } });
    const says = (by, o = {}, list = l(hall(15.2, 12), radiator(2, "Loft Radiator", 15.4, 12, HOLD))) => {
        const reply = by === null ? null : status({ weatherOffset: by, ...o.reply }), t = V.timers(reply, NOW, NOW);
        Z.setStatus(reply);
        return V.answer({ list, now: NOW, status: t, boosted: t.boost && V.boostRooms(reply, list, NOW), summer: o.summer || null, outside: o.outside === undefined ? "9.9°" : o.outside,
                          rooms: [{ name: "Hall", temp: 15.2 }, { name: "Loft", temp: 15.4 }] }).line.map(x => x.t).join("");
    };
    checkIs("mild", says(-2), "The house averages 15.3° and it is 9.9° outside, so the heating aims 2° below the timetable.");
    checkIs("less mild", says(-1), "The house averages 15.3° and it is 9.9° outside, so the heating aims 1° below the timetable.");
    checkIs("neither", says(0), "The house averages 15.3° and it is 9.9° outside.");
    checkIs("with no weather sensor", says(-2, { outside: "" }), "The house averages 15.3°. It is mild outside, so the heating aims 2° below the timetable.");
    checkIs("snow", says(1, { outside: "0.4°" }), "The house averages 15.3° and it is 0.4° outside. Snow is forecast, so the heating aims 1° above the timetable.");
    checkIs("not while a boost runs, which the weather does not touch", says(-2, { reply: { boostExpiry: (NOW + HOUR) / 1000, boostHours: 1 } }), "The house averages 15.3° and it is 9.9° outside.");
    checkIs("nor where nobody can say", says(null), "The house averages 15.3° and it is 9.9° outside.");
    checkIs("nor when no radiator goes by a timetable", says(-2, {}, l(hall(15.2, 12, { timetableData: undefined }))), "The house averages 15.3° and it is 9.9° outside.");
    checkIs("one that does not answer is passed over for the next", says(-2, {}, l(hall(15.2, 12, { trvStatus: "silent" }), radiator(2, "Loft Radiator", 15.4, 12, HOLD))).split(". ")[0], "The house averages 15.3° and it is 9.9° outside, so the heating aims 2° below the timetable");
}

console.log("\na radiator's own page");
{
    const one = (by, d, air) => { Z.setStatus(status({ weatherOffset: by })); const a = V.oneAnswer(V.zones([d], { rooms: { Hall: { radiators: [1] } } })[0], NOW, air); return a.title + " " + a.line.map(x => x.t).join(""); };
    checkIs("mild", one(-2, hall(15.2, 12)), "The Hall radiator is not heating: it is warm enough. It is 15.2° at the radiator, and it is meant to be 17°, or 15° while it is mild outside.");
    checkIs("by the room's own sensor", one(-2, hall(18, 12), 14.1), "The Hall radiator is not heating. It is 14.1° in the room, and it is meant to be 17°, or 15° while it is mild outside.");
    checkIs("as it was on any other day", one(0, hall(15.2, 12)), "The Hall radiator is not heating. It is 15.2° at the radiator, and it is meant to be 17°.");
}

const tv = (on, w, more = {}) => relay(1, "Den Wall TV Plug", on, w == null ? {} : { powerWatts: w }, more), bar = (on, w) => relay(2, "Den Soundbar Plug", on, w == null ? {} : { powerWatts: w });
console.log("\na TV on standby is not on");
{
    const at = list => T.playing(list, NOW).map(d => d.id);
    checkEq("by what its plug measures: 14 W is standby, 84 W is on", [at([tv(true, 14)]), at([tv(true, 84)]), at([tv(true, 0)]), at([tv(false, 0)])], [[], [1], [], []]);
    checkEq("20 W is where it begins to count", [at([tv(true, 19.9)]), at([tv(true, 20)])], [[], [1]]);
    checkEq("a plug that measures nothing can only say that it is on", at([tv(true, null)]), [1]);
    checkEq("the speakers with it: at rest when it is, at work when it is", [at([tv(true, 14), bar(true, 5)]), at([tv(true, 84), bar(true, 5)]), at([tv(false, 0), bar(true, 5)])], [[], [1, 2], []]);
    checkEq("a speaker that draws a good deal is playing, TV or no TV", at([tv(true, 14), bar(true, 32)]), [2]);
    checkEq("one with no TV beside it, or no meter, counts as it did", [at([bar(true, 5)]), at([tv(true, 14), bar(true, null)]), at([tv(true, null), bar(true, 5)])], [[2], [2], [1, 2]]);
    checkEq("a TV that does not answer says nothing of the speakers", at([tv(true, 14, { errorState: "no ack" }), bar(true, 5)]), [2]);
    checkEq("a box by its name is no TV", ["Apple TV", "Fire TV", "TV Box", "Den TV Speaker", "Samsung TV", "Television"].map(n => T.isTv(n)), [false, false, false, false, true, true]);
    checkEq("its row says so, with what it draws", [tv(true, 14), tv(true, 84), tv(false, 0), bar(true, 5)].map(d => /d-state[^>]*>([^<]*)</.exec(T.row(d, { now: NOW }))[1]), ["On standby, using 14 W", "On, using 84 W", "Off", "On, using 5 W"]);
    check("and its switch is still that of a plug that is on", /aria-checked="true"|aria-pressed="true"/.test(T.row(tv(true, 14), { now: NOW })), T.row(tv(true, 14), { now: NOW }));
}

console.log("\nthe room's page and its card say the same");
{
    const lampOff = relay(3, "Den Lamp", false), lampOn = relay(3, "Den Lamp", true), def = { lights: [3], tv: [1, 2] };
    const page = async things => { const r = await openRoom(def, things, {}); await r.pass(300); return r.text("#ans-title"); };
    const ctx = { INDIGO_CONFIG: { serverTz: "Europe/London" }, console, setTimeout, clearTimeout };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(`Date.now = () => ${NOW};`, ctx);
    ["dashboards-ui", "dashboards-action", "dashboards-controls", "nightcheck-view", "floorplan-view", "plan-view", "weather-view", "home-view"].forEach(f => vm.runInContext(read(f + ".js"), ctx, { filename: f }));
    const card = things => ctx.HomeView.rooms(things, { rooms: { Den: def } }, { nowMs: NOW })[0].say;
    checkEq("everything at rest", [await page([tv(true, 14), bar(true, 5), lampOff]), card([tv(true, 14), bar(true, 5), lampOff])], ["The light is off, and the TV is on standby.", "All off"]);
    checkEq("a lamp is on beside it", [await page([tv(true, 14), bar(true, 5), lampOn]), card([tv(true, 14), bar(true, 5), lampOn])], ["The light is on.", "1 light on"]);
    checkEq("the TV is on", [await page([tv(true, 84), bar(true, 9), lampOff]), card([tv(true, 84), bar(true, 9), lampOff])], ["The TV and sound are on.", "Wall TV on"]);
    checkEq("off at the plug", [await page([tv(false, 0), bar(false, 0), lampOff]), card([tv(false, 0), bar(false, 0), lampOff])], ["The light, TV and sound are off.", "All off"]);
}

await done("true of the thing, not only of its plug or valve");
