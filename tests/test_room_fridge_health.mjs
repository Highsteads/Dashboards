// Filename:    test_room_fridge_health.mjs
// Description: Contract test for an appliance's row on a room's page. A fridge
//              or freezer (3.105.0): Appliance Monitor 1.15.0's Fridge or
//              Freezer Monitor has a health in place of a cycle, and the row
//              shows its words (red for a problem), the plug's watts from
//              either powerWatts or power, whether the compressor is running,
//              and the health sentence. A washing machine: its cycle, and what
//              the last one took. 3.110.0: read off the page that is drawn.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_room_fridge_health.mjs   (exit 0 = pass)

import { checkOk as check, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { NOW, MIN, relay, stamp } from "./lib/controls.mjs";

const roomWith = label => openRoom({ appliances: [{ label, monitorId: 1, cycleId: 2 }] }, [relay(1, "Fridge Plug", true), relay(2, "Fridge Monitor", true)]);
let p = await roomWith("Fridge-Freezer");
/** The appliance's row with these states of its plug and of Appliance Monitor's own device. */
async function card(plugStates, itsStates, its = {}, plug = {}) {
    await p.pass(16000);
    await p.readings([relay(1, "Fridge Plug", true, plugStates, plug), relay(2, "Fridge Monitor", true, itsStates, { deviceTypeId: "applianceMonitor", ...its })]);
    const row = p.one("#g-appliances .d-row");
    return { words: row.words, red: row.classList.contains("d-fault"), lit: row.classList.contains("d-on"), html: row.innerHTML, answer: p.text("#ans-title") };
}

console.log("a room's page: a fridge or freezer");

const ok = await card({ power: 69.6 }, { health: "ok", status: "OK", runState: "running",
    healthText: "Over the last day the fridge-freezer ran 31% of the time, in 27 runs, against its usual 30% in about 27 runs." });
check(/\bOK\b/.test(ok.words) && !ok.red, "a healthy fridge reads OK, and is not red: " + ok.words);
check(ok.words.includes("70 W"), "watts come from a Zigbee plug's power state: " + ok.words);
check(ok.words.includes("Compressor running"), "it says the compressor is running");
check(ok.words.includes("ran 31% of the time"), "the health sentence is shown");

const learning = await card({ power: 0.4 }, { health: "learning", status: "Learning (2 of 5 days)", runState: "resting",
    healthText: "Still learning how the fridge-freezer usually runs: 2 of the 5 whole days it needs." });
check(learning.words.includes("Learning (2 of 5 days)") && !learning.red, "learning is not a problem");
check(learning.words.includes("Compressor resting") && !learning.lit, "a resting compressor says so");

const bad = await card({ power: 75 }, { health: "runningLong", status: "Running for too long", runState: "running",
    healthText: "The fridge-freezer has been running without a break for 1 hour and 25 minutes." });
check(bad.red && bad.words.includes("Running for too long"), "a problem is red with its words");
check(bad.words.includes("1 hour and 25 minutes"), "and its sentence says why");
check(/fridge-freezer/i.test(bad.answer), "and the answer names it: " + bad.answer);

const off = await card({ power: 0 }, { health: "plugOff", status: "Plug switched off", runState: "resting" });
check(off.red && off.words.includes("Plug switched off"), "a plug switched off is a problem");

const gone = await card({ power: 69 }, { health: "ok", status: "OK", healthText: "x" }, { enabled: false });
check(!/\bOK\b/.test(gone.words) && gone.words.includes("isabled in Indigo") && !gone.words.includes("69 W"),
      "a disabled health device shows no old verdict or watts: " + gone.words);

const escaped = await card({ power: 1 }, { health: "ok", status: "<b>OK</b>", healthText: "<i>x</i>" });
check(escaped.words.includes("<b>OK</b>") && escaped.words.includes("<i>x</i>"), "its words are words, never markup: " + escaped.words);

// review 16-12-2026 (38): a meter fault puts the health device in error, and its
// verdict must still show, red, with its sentence.
const fault = await card({ power: 69 }, { health: "meterFault", status: "Cannot read the meter", runState: "running",
    healthText: "The fridge-freezer's plug has not reported for 2 hours." }, { errorState: "meter silent" }, { errorState: "unreachable" });
check(fault.red && fault.words.includes("Cannot read the meter"), "a meter fault shows its verdict in red, not a bare error: " + fault.words);
check(fault.words.includes("has not reported for 2 hours") && !fault.words.includes("69 W") && !fault.words.includes("Compressor"),
      "with its sentence, and no frozen watts or compressor state");
const shut = await card({ power: 69 }, { health: "meterFault", status: "Cannot read the meter" }, { errorState: "meter silent", enabled: false });
check(shut.words.includes("isabled in Indigo") && !shut.words.includes("Cannot read"), "a health device switched off still reads disabled: " + shut.words);
const other = await card({ power: 69 }, { health: "ok", status: "OK" }, { errorState: "something else" });
check(other.words.includes("The device reports an error") && !/\bOK\b/.test(other.words), "an error that is not a meter fault still hides the verdict: " + other.words);

// One that keeps food cold is never off because its machine is: nobody can tell.
const unheard = { availability: "offline" }, since = { lastChanged: stamp(NOW - 90 * MIN) };
const quiet = await card({ power: 69, ...unheard }, { health: "ok", status: "OK", runState: "resting" }, {}, since);
check(quiet.red && /No answer since /.test(quiet.words) && !/Normal when/.test(quiet.words), "a fridge whose plug is silent is a fault: " + quiet.words);
check(/fridge-freezer is not answering/i.test(quiet.answer), "and the answer says so: " + quiet.answer);

console.log("\na washing machine");
p = await roomWith("Washing Machine");

const washer = await card({ powerWatts: "450" }, { cycleState: "running", lastCycleMinutes: 63 });
check(/^Washing Machine Running, using 450 W/.test(washer.words) && washer.words.includes("Last cycle: 63 min.") && washer.lit, "its cycle, its watts and the last one: " + washer.words);
const door = await card({ powerWatts: "0.4" }, { cycleState: "doorready" });
check(door.words.includes("Door open") && !door.lit, "done, and its door open: " + door.words);

// The last cycle's price: whole pence under a pound, from the text the server
// makes from the unrounded cost (the number is already rounded to half a penny).
const costOf = async states => (await card({ powerWatts: "1" }, { cycleState: "idle", lastCycleMinutes: 58, ...states })).words;
const price = (number, ui) => costOf({ lastCycleCostGbp: number, "lastCycleCostGbp.ui": ui });
check((await price(0.115, "\u00a30.11")).includes("58 min, 11p"), "11p, not 12p");
check((await price(1.234, "\u00a31.23")).includes("\u00a31.23"), "a pound or more reads in pounds");
check((await price(1.234, "1.234 GBP")).includes("\u00a31.23"), "other words from the server: the number is used");
check((await price(0.42, "\u00a30.11")).includes("42p"), "words that are not this number's: the number is used");
check((await costOf({ lastCycleCostGbp: 0.14 })).includes("14p"), "no words at all: the number");
for (const [n, ui, why] of [[0.115, "\u2014", "unknown"], [0, "\u00a30.00", "nought"], [undefined, undefined, "no cost"]]) {
    const words = await price(n, ui);
    check(!/[0-9]p(?![a-z])|\u00a3/.test(words.split("Last cycle")[1] || ""), "no price shown when it is " + why);
}
// A plug that says nothing is off with its machine, which is how it is meant to be.
const silent = await card({ powerWatts: "0", ...unheard }, { cycleState: "idle", lastCycleMinutes: 58 }, {}, since);
check(!silent.red && /Off since .+\. Normal when the machine is off\./.test(silent.words) && silent.words.includes("Last cycle: 58 min"), "a silent plug is no fault, and the last cycle is still told: " + silent.words);

done();
