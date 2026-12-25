// Filename:    test_charger_card.mjs
// Description: The car charger's words (charger-card.js), a table over every
//              state a Zappi reports: the sentence, the line under it, what a
//              mode does and whether a sale holds the car back, as they are and
//              as they were. Then its card on Now: there only while there is
//              something to do with it, whole, and without a button on a guest's
//              device. The page of its own, and every press, are in
//              test_charger_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_charger_card.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { car, charging, HOUR, MIN, NOW, stamp, zappi } from "./lib/charger.mjs";
import { openPage } from "./lib/page.mjs";

const FILES = ["dashboards-ui.js", "energy-calc.js", "energy-words.js", "dashboards-controls.js", "dashboards-action.js", "charger-card.js"];
const p = await openPage("charger.html", { at: NOW, html: `<html><head></head><body><section id="box" hidden></section><script src="dashboards-icons.js"></script>${FILES.map(f => `<script src="${f}"></script>`).join("")}</body></html>` });
const C = p.win.ChargerCard, read = d => C.read(d, NOW);
const says = (d, more) => { const a = C.answer([d], { now: NOW, ...more }); return a.title + " / " + a.line; };

console.log("\nWhat it is doing, and what it was doing");
{
    const silent = zappi({ lastReport: stamp(NOW - 11 * MIN) }), TABLE = [
        ["no car", zappi(), "No car is plugged in. / Set to Eco+.", "At 9:12am no car was plugged in. / Set to Eco+."],
        ["no car, and stopped", zappi({ mode: "stopped" }), "No car is plugged in. / Set to Stopped, so a car would not charge.", "At 9:12am no car was plugged in. / Set to Stopped, so a car would not charge."],
        ["charging", charging(), "The car is charging at 7.2 kW. / Set to Eco. 12.5 kWh has gone in so far.", "At 9:12am the car was charging at 7.2 kW. / Set to Eco. 12.5 kWh had gone in."],
        ["just begun, slowly", charging({ chargePowerW: 640, sessionKwh: 0.02 }), "The car is charging at 640 W. / Set to Eco. Nothing has gone in yet.", "At 9:12am the car was charging at 640 W. / Set to Eco. Nothing had gone in yet."],
        ["charging, by a boost", charging({ boostActive: true, boostKwh: 10, chargeState: "boosting" }), "The car is charging at 7.2 kW. / A 10 kWh boost is running. 12.5 kWh has gone in so far.", "At 9:12am the car was charging at 7.2 kW. / A 10 kWh boost is running. 12.5 kWh had gone in."],
        ["waits for sun", car({ sessionKwh: 3.4 }), "The car is plugged in and waits for spare sun. / Set to Eco+. 3.4 kWh has gone in so far.", "At 9:12am the car was plugged in and waiting for spare sun. / Set to Eco+. 3.4 kWh had gone in."],
        ["the car is not ready", car({ plugState: "waiting" }), "The charger is waiting for the car. / Set to Eco+. Nothing has gone in yet.", "At 9:12am the charger was waiting for the car. / Set to Eco+. Nothing had gone in yet."],
        ["plugged in, and no reason given", car({ mode: "eco" }), "The car is plugged in and is not charging. / Set to Eco. Nothing has gone in yet.", "At 9:12am the car was plugged in and was not charging. / Set to Eco. Nothing had gone in yet."],
        ["finished", car({ chargeState: "complete", sessionKwh: 30 }), "The car has finished charging. / Set to Eco+. 30.0 kWh went in.", "At 9:12am the car had finished charging. / Set to Eco+. 30.0 kWh went in."],
        ["stopped", car({ mode: "stopped", sessionKwh: 5 }), "The car is plugged in, and charging is stopped. / 5.0 kWh has gone in so far.", "At 9:12am the car was plugged in, and charging was stopped. / 5.0 kWh had gone in."],
        ["held for a sale", car({ mode: "stopped", guardState: "paused", guardPausedFrom: "eco", sessionKwh: 5 }), "The car waits while the battery sells. / It goes back to Eco a few minutes after the sale ends. 5.0 kWh has gone in so far.", "At 9:12am the car was waiting while the battery sold. / It goes back to Eco a few minutes after the sale ends. 5.0 kWh had gone in."],
        ["a fault", zappi({ plugState: "fault" }), "The charger reports a fault. / The myenergi app has the detail.", "At 9:12am the charger reported a fault. / The myenergi app has the detail."],
        ["a word nobody has met", zappi({ plugState: "sleeping" }), 'The charger says "sleeping". / Set to Eco+.', 'At 9:12am the charger said "sleeping". / Set to Eco+.'],
        ["no word", zappi({ plugState: "unknown" }), "The charger does not say whether a car is plugged in. / Set to Eco+.", "At 9:12am the charger did not say whether a car was plugged in. / Set to Eco+."],
        ["silent", silent, "The charger has not answered since 11:49am. / Its readings are not shown until it answers.", "The charger has not answered since 11:49am. / Its readings are not shown until it answers."],
        ["never heard", zappi({ online: false, lastReport: "" }), "The charger has not answered yet. / It cannot be reached through myenergi. Its readings are not shown until it answers.", "The charger has not answered yet. / It cannot be reached through myenergi. Its readings are not shown until it answers."],
        ["the login refused", zappi({ online: false }, { errorState: "login refused" }), null, null],
    ];
    for (const [name, d, now, was] of TABLE) {
        const is = says(d), had = says(d, { was: "9:12am" });
        if (now) checkEq(name, [is, had], [now, was]);
        check(`${name}: whole sentences, and no "now" in an old one`, [is, had].every(t => /\.$/.test(t) && !/undefined|null|NaN|  /.test(t)) && !/\bnow\b/i.test(had), is);
    }
    check("a login that is refused is said, with what mends it", /myenergi refuses the login: its API key may have been replaced by a newer one\./.test(says(TABLE.at(-1)[1])), says(TABLE.at(-1)[1]));
    checkEq("no charger", C.answer([], { now: NOW }), { title: "No car charger is set up.", line: "A myenergi Zappi shows here once Indigo reads it through the Zappi plugin.", tone: "" });
    const tone = (list, o) => C.answer(list, { now: NOW, ...o }).tone;
    checkEq("a fault is red; a silence, a reading that is old and two chargers that are both silent are amber; the rest has no colour",
        [tone([charging({ plugState: "fault" })]), tone([charging({ lastReport: stamp(NOW - 11 * MIN) })]), tone([charging()], { was: "9:12am" }), tone([zappi({ online: false }), zappi({ online: false }, { id: 502, name: "B" })]), tone([charging()]), tone([zappi()])],
        ["bad", "later", "later", "later", "", ""]);
}

console.log("\nWhat a mode does");
{
    const does = (st, make = car) => C.meaning(read(make(st)));
    checkEq("each of them", ["fast", "eco", "ecoPlus", "stopped", "unknown"].map(mode => does({ mode })), ["Charges at full power, wherever it comes from.", "Charges all the time: on spare sun, topped up from the grid when there is too little.",
        "Charges on spare sun only, and waits when there is none.", "Does not charge until another mode is chosen.", ""]);
    checkEq("Eco+ by the charger's own level", [80, 1, 100].map(minGreenLevel => does({ minGreenLevel })), ["Charges when at least 80% of its power is spare sun, and waits when there is less.", "Charges when at least 1% of its power is spare sun, and waits when there is less.",
        "Charges on spare sun only, and waits when there is none."]);
    checkEq("a boost comes first", does({ mode: "eco", boostActive: true, boostKwh: 5 }), "After the boost it charges all the time: on spare sun, topped up from the grid when there is too little.");
    checkEq("held for a sale", does({ mode: "stopped", guardState: "paused" }), "Stopped while the battery sells. Choose a mode to charge now all the same.");
    checkEq("and one that is silent", does({ lastReport: stamp(NOW - 11 * MIN) }), "The buttons work again when the charger answers.");
}

console.log("\nWhy the car is held back, or is not");
{
    const why = (guardState, st = {}, make = car) => C.guard(read(make({ guardState, ...st })));
    checkEq("nothing is sold", why("watching"), "It is not selling to the grid, so the car need not wait for it.");
    checkEq("a sale begins", why("arming"), "It has begun to sell to the grid. The car is about to be held back.");
    checkEq("held", why("paused"), "It is selling to the grid, so the car is held back until the sale ends.");
    checkEq("a sale, and the car charges all the same", [why("exporting", { mode: "fast" }), why("exporting", { mode: "eco", boostActive: true, boostKwh: 5 }), why("exporting", { mode: "stopped" }), why("exporting", { mode: "eco" })],
            ["Fast never is", "a boost never is", "it is stopped already", "its mode was chosen during the sale"].map(t => `It is selling to the grid. The car is not held back, because ${t}.`));
    checkEq("a sale and no car", why("exporting", {}, zappi), "It is selling to the grid. There is no car to hold back.");
    checkEq("no reading, and switched off", [why("unknown"), why("off")], ["There is no reading of it, so a sale would not hold the car back.", "A sale does not hold the car back: that is off, or not set up, in the Zappi plugin."]);
    checkEq("a word nobody has met, and none", [why("resting"), why(undefined)], ['The Zappi plugin says "resting".', ""]);
}

console.log("\nSince when");
{
    const at = (list) => list.map(([min, max], i) => ({ t: NOW / 1000 + (i - list.length) * 300, min, max })), when = list => { const t = C.began(at(list)); return t === null ? null : Math.round((NOW - t) / MIN); };
    checkEq("from the stretch in which it rose from nothing", when([[0, 0], [0, 0], [0, 1], [1, 2], [2, 3]]), 15);
    checkEq("a new car begins again from nothing", when([[4, 5], [5, 6], [0, 1], [1, 2]]), 10);
    checkEq("also where it fell back and rose within one stretch", when([[4, 5], [5, 6], [0, 6], [1, 2]]), 10);
    checkEq("a record that starts in the middle does not know", when([[1, 2], [2, 3]]), null);
    checkEq("nor does one with nothing in it", [when([]), when([[0, 0], [0, 0]]), C.began(undefined), C.began([{ t: 1 }, null])], [null, null, null, null]);
    checkEq("a wobble of the counter is no new car", when([[0, 0], [0, 5], [4.98, 5], [5, 5.2]]), 15);
    checkEq("how long, as a person says it", [20000, MIN, 59 * MIN, HOUR, 61 * MIN, 150 * MIN].map(C.lasted), ["1 minute", "1 minute", "59 minutes", "1 hour", "1 hour 1 minute", "2 hours 30 minutes"]);
    checkEq("a time of another day has its day", [C.clock(NOW - HOUR, NOW), C.clock(NOW - 15 * HOUR, NOW)], ["11am", "9pm on 21 Dec"]);
}

console.log("\nIts card on Now");
{
    const box = p.one("#box"), two = zappi({}, { id: 502, name: "Drive Charger" });
    const draw = (devices, opts) => { const shown = C.draw(box, devices, { now: NOW, ...opts }); return [shown, !box.hidden, box.words]; };
    checkEq("no car and no boost: nothing to do with it, so it is not there", [draw([zappi()]), C.busy([zappi()], NOW)], [[false, false, ""], false]);
    checkEq("nor for a charger that is silent, whatever it said last", [draw([charging({ lastReport: stamp(NOW - 11 * MIN) })])[0], C.busy([charging({ lastReport: stamp(NOW - 11 * MIN) })], NOW)], [false, false]);
    checkEq("nor in a house without one", [draw([])[0], C.busy([], NOW)], [false, false]);
    check("a car plugged in", C.busy([car()], NOW) && draw([car()])[1]);
    check("a boost set without a car", C.busy([zappi({ boostActive: true, boostKwh: 5 })], NOW) && draw([zappi({ boostActive: true, boostKwh: 5 })])[1]);
    const [, , words] = draw([charging(), two]);
    checkEq("one of two: only the one with something to do, and no name where there is no doubt", [(words.match(/The car is charging at 7\.2 kW\./g) || []).length, words.includes("Drive"), words.includes("Garage")], [1, false, false]);
    checkEq("it is called what it is, and leads to its page", [box.querySelector("h2").words, box.querySelector("a").getAttribute("href")], ["Car charger", "charger.html"]);
    checkEq("its modes and its boosts are there to press", [box.querySelectorAll('[data-charger="mode"]').length, box.querySelectorAll('button[aria-pressed="true"]').map(b => b.words), box.querySelectorAll('[data-charger="boost"]').length > 1], [4, ["Eco"], true]);
    draw([charging(), charging({}, { id: 502, name: "Drive Charger" })]);
    check("two at once: each by its name", /Garage Charger/.test(box.words) && /Drive Charger/.test(box.words), box.words.slice(0, 200));
    draw([charging({ boostActive: true, boostKwh: 10, chargeState: "boosting" })]);
    checkEq("a boost that runs is said once", (box.words.match(/boost is running/g) || []).length, 1);
    check("and can be stopped", box.querySelectorAll("button").some(b => b.words === "Stop the boost"));
    const [, , look] = draw([charging()], { look: true });
    checkEq("a guest sees it and has nothing to press", [box.querySelectorAll("button").length, look.includes("The car is charging at 7.2 kW."), look.includes("Charges all the time")], [0, true, true]);
    checkEq("nor a way to the page that is not a guest's, and which mode it is stands there once", [box.querySelectorAll("a").length, (look.match(/Set to Eco\./g) || []).length], [0, 1]);
    checkEq("a guest has no other word of the charger: it is there without a car too", [draw([zappi()], { look: true })[1], /No car is plugged in\./.test(box.words), box.querySelectorAll("a, button").length], [true, true, 0]);
    draw([charging({ plugState: "fault" })]);
    check("a fault is red on the card", box.querySelectorAll("p.d-bad").length === 1, box.words.slice(0, 120));
    const old = draw([car({ sessionKwh: 3.4 })], { was: "9:12am" })[2];
    check("an old reading has its time", /At 9:12am the car was plugged in and waiting for spare sun\./.test(old) && !/\bnow\b/.test(old.replace(/Choose a mode[^.]*\./, "")), old.slice(0, 200));
    const odd = draw([charging({}, { name: 'A <b>"charger"</b>' }), charging({ plugState: "<i>odd</i>" }, { id: 502, name: "B" })]);
    check("a name or a word with marks in it is only text", odd[2].includes('A <b>"charger"</b>') && box.querySelectorAll("b").length === 0 && box.querySelectorAll("i").length === 0, odd[2].slice(0, 160));
    checkEq("nothing was asked of the house", p.commands, []);
}

done("charger card");
