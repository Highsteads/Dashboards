// Filename:    tests/test_charger_page.mjs
// Description: The Car charger page, whole, on a made-up charger: what it says
//              of a car, what a press sends and through which gate, red until
//              the charger itself shows it, and what is said when it does not,
//              is refused or gives no answer.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { car, charging, HOUR, MIN, NOW, openCharger, record, stamp, zappi } from "./lib/charger.mjs";

const WAIT = "Asking the charger for Fast", LATE = "The charger has not confirmed Fast. It may not have heard; try again.";

// ── what it says ────────────────────────────────────────────────────────────
{
    const p = await openCharger([zappi({ minGreenLevel: 50, boostTimers: "2am for 3 hours every day" })]);
    checkEq("before the house has answered, nothing is claimed", [p.has("#ans-title .d-skel"), p.text("#ans-line"), p.one("#parts").hidden], [true, "Asking the house", true]);
    await p.beat();
    checkEq("no car", p.says(), ["No car is plugged in.", "Set to Eco+."]);
    checkEq("the modes, the chosen one blue", [p.all('[data-part="501:mode"] button').map(b => b.words), p.blue()], [["Fast", "Eco", "Eco+", "Stopped"], ["Eco+"]]);
    check("what the mode does, with the charger's own level", /at least 50% of its power is spare sun/.test(p.part("mode")), p.part("mode"));
    checkEq("the boosts can be pressed though no car is there, as before", [p.all('[data-part="501:boost"] button').map(b => b.words), p.off()], [["5 kWh", "10 kWh", "20 kWh"], []]);
    check("the charger's own timer", /by its own timer: 2am for 3 hours every day\./.test(p.part("boost")));
    checkEq("without a car there is no charge to speak of", p.card("This time"), "");
    check("the battery holds nothing back", /^It is not selling to the grid, so the car need not wait for it\. A car in Eco/.test(p.card("The house battery")));
    checkEq("no record is asked for without a car", p.looked(), []);
}
{
    const p = await openCharger([charging()], { history: record(12.5, 130) });
    await p.beat(); await p.pass(100);
    checkEq("a car that charges", p.says(), ["The car is charging at 7.2 kW.", "Set to Eco. 12.5 kWh has gone in so far."]);
    checkEq("how much, and since when", p.card("This time"), "Into the car 12.5 kWh Began 9:50am, 2 hours 10 minutes ago");
    checkEq("by the record of what went in, five minutes at a time", p.looked(), [[501, "sessionkwh", 36, 432]]);
    await p.wait(4 * MIN);
    checkIs("which is not asked for again for five minutes", p.looked().length, 1);
    await p.wait(2 * MIN);
    checkIs("and then is", p.looked().length, 2);
}

// ── a press ─────────────────────────────────────────────────────────────────
{
    const p = await openCharger();
    await p.beat();
    await p.press(p.button("Fast"));
    checkEq("a press goes through the gate, for this charger", p.gated(), [[501]]);
    checkEq("and sends what it always sent", p.sent(), [["chargerMode", { deviceId: 501, mode: "fast" }]]);
    checkIs("even if the page is left at once", p.kept.length, 1);
    checkEq("red at once, with the old mode still blue", [p.red(), p.blue()], [["Fast"], ["Eco+"]]);
    check("what it waits for", p.part("mode").includes(WAIT) && !/spare sun/.test(p.part("mode")), p.part("mode"));
    checkEq("the others cannot be pressed meanwhile", p.off(), ["Fast", "Eco", "Stopped"]);
    await p.press(p.button("Eco")); await p.press(p.button("Fast"));
    checkIs("a second press sends nothing", p.sent().length, 1);
    await p.wait(3000);
    checkEq("still red while the charger shows the old mode", p.red(), ["Fast"]);
    await p.wait(6000);
    checkEq("blue when the charger shows it, and nothing red", [p.red(), p.blue(), p.off()], [[], ["Fast"], ["5 kWh", "10 kWh", "20 kWh"]]);
    checkEq("the sentence and the meaning follow", [p.says()[1], /Charges at full power, wherever it comes from\./.test(p.part("mode"))], ["Set to Fast.", true]);
    checkIs("told once to a screen reader", p.told(), "Set to Fast.");
    await p.press(p.button("Fast"));
    checkIs("the chosen mode is not asked for again", p.sent().length, 1);
    // changed elsewhere an hour later: nothing of the old press is left to say
    p.box.obeys = true; await p.wait(9000);
    const dev = zappi({ mode: "eco" }); await p.readings([{ ...dev, states: { ...dev.states, lastReport: stamp(p.clock.now()) } }]);
    checkEq("a mode changed elsewhere is only shown", [p.red(), p.blue(), /confirmed/.test(p.part("mode"))], [[], ["Eco"], false]);
}
{
    const p = await openCharger([zappi()], { box: { obeys: false } });
    await p.beat(); await p.press(p.button("Fast"));
    await p.wait(42000);
    checkEq("nothing shown for 42 seconds: still asking", [p.red(), p.part("mode").includes(LATE)], [["Fast"], false]);
    await p.wait(6000);
    checkEq("after 45 it is said, and it can be pressed again", [p.red(), p.part("mode").includes(LATE), p.off()], [[], true, []]);
    check("the mode it has still says what it does", /spare sun/.test(p.part("mode")));
    checkIs("and a screen reader is told", p.told(), LATE);
    await p.press(p.button("Eco"));
    checkEq("another press puts the words away", [p.part("mode").includes(LATE), p.red()], [false, ["Eco"]]);
    await p.wait(48000);
    check("the later press is the one spoken of", p.part("mode").includes("not confirmed Eco."));
    await p.wait(5 * MIN);
    checkEq("and does not stand for the rest of the day", p.part("mode").includes("confirmed"), false);
}
{
    const p = await openCharger([zappi()], { box: { obeys: false } });
    await p.beat(); await p.press(p.button("Fast")); await p.wait(48000);
    p.box.obeys = true; await p.readings([zappi({ mode: "fast", lastReport: stamp(p.clock.now()) })]);
    checkEq("shown after all: the words have come untrue, and go", [p.part("mode").includes("confirmed"), p.blue()], [false, ["Fast"]]);
}

// ── it was not done ─────────────────────────────────────────────────────────
for (const [name, answer, house, words, sent] of [
    ["refused by the plugin", { httpStatus: 409, ok: false, error: "a boost only works in Eco or Eco+, and the charger is in Fast" }, {}, "Failed: a boost only works in Eco or Eco+, and the charger is in Fast", 1],
    ["the Zappi plugin is stopped", { httpStatus: 503, ok: false, error: "Zappi is not running — the command would be swallowed" }, {}, "The Zappi plugin is not running, so nothing was sent.", 1],
    ["a wrong PIN", null, { gateAny() { throw Object.assign(new Error("Incorrect PIN"), { status: 0 }); } }, "Not sent: wrong PIN", 0],
    ["a PIN not given", null, { gateAny() { throw Object.assign(new Error("PIN entry cancelled"), { status: 0 }); } }, "Cancelled", 0],
]) {
    const p = await openCharger([zappi()], { box: { answer, obeys: false }, house });
    await p.beat(); await p.press(p.button("10 kWh"));
    checkIs(name + ": asked of the house", p.sent().length, sent);
    check(name + ": said, under its buttons", p.part("boost").includes(words), p.part("boost"));
    checkEq(name + ": nothing stays red, and it can be tried again", [p.red(), p.off()], [[], []]);
    check(name + ": told to a screen reader, by name", p.told().startsWith("Boost. " + words), p.told());
    await p.wait(12000);
    check(name + ": the words go again", !p.part("boost").includes(words));
}
{
    const p = await openCharger([zappi()], { box: { answer: new Error("Failed to fetch"), obeys: true, slowMs: 5000 } });
    await p.beat(); await p.press(p.button("Fast"));
    const LOST = "No answer from the house, so it may not have been done.";
    checkEq("no answer is not called a failure", [p.part("mode").includes(LOST), p.red()], [true, []]);
    await p.wait(6000);
    checkEq("and when the charger did it after all, the words go", [p.part("mode").includes(LOST), p.blue()], [false, ["Fast"]]);
}

{
    // The PIN of a house that asks for one: until it is given nothing has been sent, however long that takes.
    let lets = null;
    const p = await openCharger([zappi()], { box: { obeys: false }, house: { gateAny: () => new Promise(go => { lets = go; }) } });
    await p.beat(); await p.press(p.button("Fast")); await p.wait(60000);
    checkEq("a minute at the PIN: nothing sent, red, and the charger is not said to have been silent", [p.sent(), p.red(), p.part("mode").includes("confirmed")], [[], ["Fast"], false]);
    lets(); await p.wait(42000);
    checkEq("the time it has begins when it is sent", [p.sent().length, p.red(), p.part("mode").includes(LATE)], [1, ["Fast"], false]);
    await p.wait(6000);
    check("and ends as ever", p.part("mode").includes(LATE));
}
{
    // The charger does it, but the house's answer is lost on the way. By the time that is known another has been pressed.
    let fails = null;
    const p = await openCharger([zappi()], { box: { slowMs: 3000, answer: new Promise((_, no) => { fails = no; }) } });
    await p.beat(); await p.press(p.button("Fast")); await p.wait(6000);
    checkEq("done is done, whether or not an answer came", [p.blue(), p.red()], [["Fast"], []]);
    Object.assign(p.box, { answer: null, obeys: false });
    await p.press(p.button("Eco"));
    fails(new Error("Failed to fetch")); await p.pass(100);
    checkEq("the failure of an old press takes nothing from the new one", [p.red(), p.part("mode").includes("Asking the charger for Eco"), p.part("mode").includes("No answer")], [["Eco"], true, false]);
}

// ── a boost ─────────────────────────────────────────────────────────────────
{
    const p = await openCharger([car({ sessionKwh: 0.4, mode: "eco" })]);
    await p.beat();
    p.button("10 kWh").focus();
    await p.press(p.button("10 kWh"));
    checkEq("a boost sends its amount", p.sent(), [["chargerBoost", { deviceId: 501, action: "start", kwh: 10 }]]);
    checkEq("red, and only it", [p.red(), p.part("boost").includes("Asking for a 10 kWh boost")], [["10 kWh"], true]);
    checkIs("the keyboard is still on it", p.doc.activeElement.words, "10 kWh");
    await p.wait(9000);
    check("running: it says so", /^Boost Boosting 10 kWh at full power, whatever the sun is doing\./.test(p.part("boost")), p.part("boost"));
    checkEq("and only the way to stop it is left", p.all('[data-part="501:boost"] button').map(b => b.words), ["Stop the boost"]);
    checkIs("where the keyboard now stands", p.doc.activeElement.words, "Stop the boost");
    await p.press(p.button("Stop the boost"));
    checkEq("stopping sends the stop", p.sent().at(-1), ["chargerBoost", { deviceId: 501, action: "stop" }]);
    checkEq("red until it has stopped", [p.red(), p.part("boost").includes("Stopping the boost")], [["Stop the boost"], true]);
    await p.wait(9000);
    checkEq("and then the amounts are back", [p.all('[data-part="501:boost"] button').map(b => b.words), p.red()], [["5 kWh", "10 kWh", "20 kWh"], []]);
    checkIs("with the keyboard on the first of them", p.doc.activeElement.words, "5 kWh");
}
{
    const p = await openCharger([car({ mode: "eco" })], { box: { obeys: false } });
    await p.beat(); await p.press(p.button("10 kWh"));
    await p.readings([car({ mode: "eco", boostActive: true, boostKwh: 5, lastReport: stamp(p.clock.now()) })]);
    checkEq("another amount, set elsewhere, is not the one that was asked for", [p.part("boost").includes("Asking for a 10 kWh boost"), p.off().includes("Stop the boost")], [true, true]);
}
{
    const p = await openCharger([car({ mode: "fast" })]);
    await p.beat();
    check("in Fast it says when a boost works", p.part("boost").includes("A boost works in Eco or Eco+."));
    await p.press(p.button("5 kWh"));
    checkEq("and the amounts send nothing", [p.sent(), p.off()], [[], ["5 kWh", "10 kWh", "20 kWh"]]);
}
{
    const old = car(); delete old.states.boostActive; delete old.states.boostKwh;
    const p = await openCharger([old], { box: { obeys: false } });
    await p.beat(); await p.press(p.button("5 kWh"));
    check("a Zappi plugin that cannot report a boost: it is sent, and not confirmed", p.part("boost").includes("Sent. This Zappi plugin cannot report a boost, so check the charger."), p.part("boost"));
    checkEq("so nothing is red for ever", p.red(), []);
}

// ── a redraw, a hidden page, old readings ───────────────────────────────────
{
    const p = await openCharger([charging()]);
    await p.beat();
    const fold = () => p.one("details"), reads = async kwh => p.readings([charging({ sessionKwh: kwh, lastReport: stamp(p.clock.now()) })]);
    fold().setAttribute("open", ""); p.doc.fire(fold(), "toggle");
    await reads(12.7);
    checkEq("a new reading leaves the notes open", [p.says()[1], fold().open], ["Set to Eco. 12.7 kWh has gone in so far.", true]);
    fold().removeAttribute("open"); p.doc.fire(fold(), "toggle");
    await reads(12.8);
    checkIs("and closed", fold().open, false);
    p.hide(true);
    await p.pass(10 * MIN);
    checkEq("out of sight it is left as it is", p.says(), ["The car is charging at 7.2 kW.", "Set to Eco. 12.8 kWh has gone in so far."]);
}
{
    const p = await openCharger([charging()]);
    await p.beat();
    const b = p.button("Fast");
    p.doc.fire(b, "pointerdown");
    await p.readings([charging({ sessionKwh: 12.9, lastReport: stamp(p.clock.now()) })]);
    check("nothing is drawn under a finger", b.isConnected && p.button("Fast") === b);
    p.doc.fire(b, "pointerup"); await p.press(b);
    checkEq("so the press is not lost", p.sent(), [["chargerMode", { deviceId: 501, mode: "fast" }]]);
}
{
    const p = await openCharger();
    await p.beat(); await p.press(p.button("Fast"));
    p.hide(true); await p.pass(60000);
    p.hide(false);
    check("hidden for a minute, then looked at: it is said that nothing was confirmed", p.part("mode").includes(LATE));
    await p.beat();
    checkEq("and the next reading puts it right", [p.part("mode").includes(LATE), p.blue()], [false, ["Fast"]]);
}
{
    const p = await openCharger([charging()]);
    await p.beat(); await p.pass(12000);
    checkIs("a reading of twelve seconds ago is now", p.says()[0], "The car is charging at 7.2 kW.");
    await p.pass(8 * MIN);
    checkEq("the house has stopped answering: when it was so", p.says(), ["At noon the car was charging at 7.2 kW.", "Set to Eco. 12.5 kWh had gone in."]);
    check("and no word is left that says now", !/\bnow\b|\bis (not )?selling\b| ago\b/.test(p.text("#parts")), p.text("#parts"));
    await p.pass(30 * MIN);
    checkIs("the charger is not blamed for it", p.says()[0], "At noon the car was charging at 7.2 kW.");
    await p.pass(24 * HOUR);
    checkIs("the next day it says which day", p.says()[0], "At noon on 22 Dec the car was charging at 7.2 kW.");
    await p.beat();
    checkIs("and is right again with the first answer", p.says()[0], "The car is charging at 7.2 kW.");
}
{
    const p = await openCharger();
    await p.noAnswer();
    checkEq("nothing has ever come", p.says(), ["Cannot reach the house yet.", "Trying again."]);
    await p.beat();
    checkIs("and then it has", p.says()[0], "No car is plugged in.");
}

// ── houses unlike this one ──────────────────────────────────────────────────
{
    const p = await openCharger([zappi({ lastReport: stamp(NOW - 11 * MIN) }, { quiet: true })]);
    await p.readings([zappi({ lastReport: stamp(NOW - 11 * MIN) })]);
    checkEq("a charger that is silent: no mode is shown as chosen, and nothing can be pressed", [p.blue(), p.off(), p.card("The house battery")], [[], ["Fast", "Eco", "Eco+", "Stopped", "5 kWh", "10 kWh", "20 kWh"], ""]);
    check("and when they can be is said", p.part("mode").includes("The buttons work again when the charger answers."), p.part("mode"));
}
{
    const part = async config => { const p = await openCharger([zappi({ guardState: "off" })], { config }); await p.beat(); return p.card("The house battery"); };
    checkEq("a guard that is off is told where there is a battery, and not where there is none", [await part({}), await part({ sigenDeviceId: "" })],
        ["A sale does not hold the car back: that is off, or not set up, in the Zappi plugin.", ""]);
}
{
    const p = await openCharger([{ id: 1, name: "Lamp", states: {} }]);
    await p.beat();
    checkEq("no charger: what the page is for, and no empty parts", [p.says()[0], p.one("#parts").hidden], ["No car charger is set up.", true]);
}
{
    const p = await openCharger([charging(), zappi({ mode: "fast" }, { id: 502, name: "Drive Charger" })]);
    await p.beat();
    checkIs("two chargers: one sentence for both", p.says()[0], "One car is charging at 7.2 kW.");
    check("and one note about them", p.one("details").words.includes("The chargers are myenergi Zappis. Indigo's Zappi plugin asks myenergi about them once a minute"), p.one("details").words);
    checkEq("each under its own name", p.all("h2").map(h => h.words), ["Drive Charger", "Garage Charger"]);
    await p.press(p.one('[data-part="501:mode"] [data-want="fast"]'));
    checkEq("a press is for its own charger", [p.sent(), p.all('[data-part="502:mode"] .d-waiting').length], [[["chargerMode", { deviceId: 501, mode: "fast" }]], 0]);
    checkIs("the rule about the battery stands once", p.text("#parts").split("never takes energy").length, 2);
}
{
    const p = await openCharger([zappi()], { config: { apiKey: "", guestToken: "guest" } });
    checkIs("a guest's device has the card on Now, and is sent to it", p.went, "energy.html#ev-card");
    checkIs("to Home where there is no Now", (await openCharger([zappi()], { config: { apiKey: "", guestToken: "guest", sigenAvailable: false } })).went, "index.html");
    checkIs("and a browser that is nobody's yet, to be paired", (await openCharger([zappi()], { config: { apiKey: "" } })).went, "index.html");
}
for (const [what, st, tone] of [["a car that charges", {}, ""], ["a fault", { plugState: "fault" }, "d-bad"], ["a charger that is silent", { lastReport: stamp(NOW - 13 * MIN) }, "d-later"]]) {
    const p = await openCharger([charging(st, { quiet: true })]); await p.beat();
    checkIs(what + ": the title's colour", p.one("#ans-title").className, tone);
}
for (const tz of ["Asia/Kolkata", "America/New_York", "Pacific/Auckland"]) {
    const was = process.env.TZ; process.env.TZ = tz;
    const p = await openCharger([zappi({}, { quiet: true })]); await p.beat();
    await p.pass(5 * MIN); await p.readings([zappi({ lastReport: stamp(NOW - 13 * MIN) })]);
    checkIs(tz + ": the times are the house's", p.says()[0], "The charger has not answered since 11:47am.");
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
}

done("test_charger_page");
