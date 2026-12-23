// Filename:    test_fire_heater_line.mjs
// Description: Contract test for what a room says of its fire (v3.21.0).
//              Broadlink RF 1.4.0 reads the fire's plug and publishes
//              measuredState / measuredWatts / heavyLoad / feedbackStatus; the
//              row turns those into one line a person can read at a glance,
//              and says it when the heater runs. 3.110.0: read off the row
//              that a room's page draws, which is the shared one.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_fire_heater_line.mjs   (exit 0 = pass)

import { checkEq as check, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { NOW, HOUR, relay, stamp } from "./lib/controls.mjs";

const p = await openRoom({ lights: [13], openLoop: [13] }, [relay(13, "Hall Fire On/Off", false)]);
const row = () => p.one('[data-dsh-act-key="device:13"]');
/** The line, and whether the row is drawn as on. */
async function line(states, onState = false) {
    await p.pass(16000);                                  // nobody is at the page: every reading is drawn
    await p.readings([relay(13, "Hall Fire On/Off", onState, states)]);
    return [row().querySelector(".d-state").words, row().classList.contains("d-on")];
}

console.log("The fire's line");

check("an older plugin with no reading keeps the ordinary words of a relay", await line({ onOffState: true }, true), ["On", true]);
check("heater running is said, with the watts",
      await line({ measuredState: "on", measuredWatts: 1512.4, heavyLoad: true, feedbackStatus: "On (measured)" }, true), ["Heater on, using 1,512 W", true]);
check("the v2 API's string \"True\" counts as the heater running",
      await line({ measuredState: "on", measuredWatts: 1512, heavyLoad: "True" }, true), ["Heater on, using 1,512 W", true]);
check("the string \"False\" is NOT the heater running (it is truthy)",
      await line({ measuredState: "on", measuredWatts: 38, heavyLoad: "False" }, true), ["Flame only, using 38 W", true]);
check("flame without heater", await line({ measuredState: "on", measuredWatts: 37.6, heavyLoad: false }, true), ["Flame only, using 38 W", true]);
check("one that does not say whether its heater runs is only said to be on", await line({ measuredState: "on", measuredWatts: 38 }, true), ["On, using 38 W", true]);
check("but what draws more than flames can is the heater, though nobody has said in Broadlink RF where it begins", await line({ measuredState: "on", measuredWatts: 1480, heavyLoad: false }, true), ["Heater on, using 1,480 W", true]);
check("off is just off, with no standby watts", await line({ measuredState: "off", measuredWatts: 0.4, heavyLoad: false }), ["Off", false]);
check("waiting for the plug to confirm an on", (await line({ measuredState: "off", feedbackStatus: "Waiting for on" }, true))[0], "Turning on");
check("waiting for the plug to confirm an off", (await line({ measuredState: "on", feedbackStatus: "Waiting for off", heavyLoad: true }))[0], "Turning off");
check("an ignored off says so", (await line({ measuredState: "on", feedbackStatus: "Did not turn off", heavyLoad: true }, true))[0], "Did not respond, still on");
check("no reading says the state is not confirmed", (await line({ measuredState: "unknown", feedbackStatus: "No reading" }, true))[0], "On, not confirmed");
check("in both directions", (await line({ measuredState: "unknown" }, false))[0], "Off, not confirmed");

// Since when, where it was switched from here and stands as it was asked to.
const at = stamp(NOW - 3 * HOUR);
check("off since it was put out from here", (await line({ measuredState: "off", feedbackStatus: "Off (measured)", lastCommand: "fire_off", lastSentAt: at }))[0], "Off since 9am");
check("not when the handset has lit it since", (await line({ measuredState: "on", measuredWatts: 38, heavyLoad: false, lastCommand: "fire_off", lastSentAt: at }, true))[0], "Flame only, using 38 W");

// The fire may be among a room's lights, as it is where nobody has listed it as
// one: a lamp that publishes no reading keeps its own words.
const under = () => p.all("#groups h2").map(h => h.words);
check("a fire that is among the lights stands by itself", under(), ["Fire"]);
{
    const q = await openRoom({ lights: [13] }, [relay(13, "Hall Fire", true, { measuredState: "on", measuredWatts: 38, heavyLoad: false })]), of = x => [x.all("#groups h2").map(h => h.words), x.text("#ans-title")];
    await q.pass(300);
    const lamp = async states => { const r = await openRoom({ lights: [13], openLoop: [13] }, [relay(13, "Hall Shelf Lamp", true, states)]); await r.pass(300); return of(r); };
    check("also one that is measured and that nobody has said is worked by radio", of(q), [["Fire"], "The fire is on."]);
    check("a radio lamp counts as on where its plug has measured it, not by what was last sent", [await lamp({ measuredState: "on", measuredWatts: 9 }), await lamp({}), await lamp({ measuredState: "unknown" })], [[["Lights"], "The light is on."], [["Lights"], "Nothing to report in here."], [["Lights"], "Nothing to report in here."]]);
    const fan = await openRoom({ lights: [13], openLoop: [13] }, [relay(13, "Hall Extractor Fan", false)]);
    await fan.pass(300);
    check("nor is a radio fan said to be off", of(fan), [["Fan"], "Nothing to report in here."]);
    const beside = async on => { const r = await openRoom({ lights: [13, 14], openLoop: [13] }, [relay(13, "Hall Shelf Lamp", on), relay(14, "Hall Lamp", false)]); await r.pass(300); return r.text("#ans-title"); };
    check("nor does the light beside it seem the only one that answers", [await beside(true), await beside(false)], ["The light is off.", "The light is off."]);
}
await p.readings([relay(13, "Hall Shelf Lamp", true, { onOffState: true, brightnessLevel: 40 })]);
check("a lamp publishing no reading keeps its own words", row().querySelector(".d-state").words, "On");
check("and stands with the lights", under(), ["Lights"]);

done();
