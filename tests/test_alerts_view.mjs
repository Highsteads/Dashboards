// Filename:    test_alerts_view.mjs
// Description: The words of the Alerts page (alerts-view.js): the sentence at
//              the top for every state of the house, what a rule waits for and
//              how it tells you, what it sees now, what became of an alert,
//              and the list as it goes back to the plugin, with whatever a
//              rule carries that the page has no box for.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_alerts_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES, houseContext } from "./lib/home.mjs";
import { AT, S, view, rule, SHED, HOT, BOOST, FAN, firing, log, row } from "./lib/alerts_house.mjs";

const win = houseContext(AT, { serverTz: "Europe/London" }).ctx;
vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-alerts.js"), "utf8"), win, { filename: "dashboards-alerts.js" });
vm.runInContext(fs.readFileSync(path.join(PAGES, "nightcheck-view.js"), "utf8"), win, { filename: "nightcheck-view.js" });
const V = win.AlertsView || win.window.AlertsView, plain = x => JSON.parse(JSON.stringify(x));
const say = (v, why = "", news = null) => { const a = plain(V.answer(v, why, news, AT)); return [a.h1, a.cls, a.lines.join(" | ")]; };
const paused = r => Object.assign({}, r, { enabled: false }), down = (way, status) => ({ channels: Object.assign(view().channels, { [way]: { ready: false, status } }) });

console.log("the sentence at the top");
checkEq("not read yet", say(null), ["Reading the rules.", "", ""]);
checkEq("no answer, nothing held", say(null, "the house did not answer"), ["The rules could not be read.", "", "The house did not answer. This page asks again every 15 seconds."]);
checkEq("well", say(view({ rules: [SHED, HOT, BOOST] })), ["3 rules are watching.", "", "The last alert was at 4:42pm: Shed Door turned on."]);
checkEq("one of them paused", say(view()), ["3 rules are watching.", "", "1 more is paused. The last alert was at 4:42pm: Shed Door turned on."]);
checkEq("one rule, and no alert yet", say(view({ rules: [SHED], firings: [] })), ["1 rule is watching.", "", "No alert is on record."]);
checkEq("an alert of another day", say(view({ rules: [SHED], firings: [firing(3, 90000, "Shed Door turned on")] }))[2], "The last alert was on Monday at 5:33pm: Shed Door turned on.");
checkEq("one that was never sent is not the last alert", say(view({ rules: [SHED], firings: [firing(4, 60, "x", { held: "not sent: outside the hours set on the rule" }), firing(3, 6660, "Shed Door turned on.")] }))[2], "The last alert was at 4:42pm: Shed Door turned on.");
checkEq("switched off", say(view({ active: false })), ["Alerts are off.", "d-later", "The rules are kept. Nothing is sent until you turn them on."]);
checkEq("off comes before a fault that then harms nobody", say(view(Object.assign({ active: false }, down("pushover", "no user key"))))[0], "Alerts are off.");
checkEq("Pushover down: in the sentence, with how many need it", say(view(down("pushover", "plugin not running"))), ["Pushover cannot send.", "d-bad", "The Pushover plugin is not running. 2 rules use it."]);
checkEq("one rule needs it", say(view(Object.assign(down("email", "no address"), { rules: [SHED, HOT] }))), ["Email cannot send.", "d-bad", "It has no address to send to. 1 rule uses it."]);
checkEq("a way that no running rule uses is no fault", say(view(Object.assign(down("pushover", "no user key"), { rules: [BOOST, FAN] })))[0], "1 rule is watching.");
checkEq("both", say(view({ rules: [HOT], channels: { pushover: { ready: false, status: "no user key" }, email: { ready: false, status: "no address" } } })), ["Pushover and email cannot send.", "d-bad", "Pushover: It has no user key. 1 rule uses it. | Email: It has no address to send to. 1 rule uses it."]);
checkEq("no rules", say(view({ rules: [] })), ["No rules yet.", "", "Add one, and the house tells you when it happens."]);
checkEq("all paused", say(view({ rules: [paused(SHED), paused(HOT), FAN] })), ["All 3 rules are paused.", "d-later", ""]);
checkEq("the only one paused", say(view({ rules: [FAN] }))[0], "The one rule is paused.");
checkEq("a device that is gone", say(view({ rules: [SHED, rule({ id: 7, target: "missing", now: "deleted in Indigo" })] }))[2], "The last alert was at 4:42pm: Shed Door turned on. | 1 rule has nothing to watch: its device is gone.");
checkEq("it does not count as watching", say(view({ rules: [SHED, rule({ id: 7, target: "missing" })] }))[0], "1 rule is watching.");
checkEq("nothing left to watch", say(view({ rules: [rule({ target: "missing" }), rule({ id: 7, target: "missing" })] })).slice(0, 2), ["No rule is watching.", "d-later"]);
checkEq("a device switched off in Indigo", say(view({ rules: [SHED, rule({ id: 7, target: "disabled" })] })).filter((x, i) => i !== 1), ["1 rule is watching.", "The last alert was at 4:42pm: Shed Door turned on. | 1 rule waits: its device is disabled in Indigo."]);
checkEq("the last read failed: the sentence stays", say(view({ rules: [SHED] }), "The house has not answered since 4:50pm. This is what it said then."), ["1 rule is watching.", "", "The last alert was at 4:42pm: Shed Door turned on. | The house has not answered since 4:50pm. This is what it said then."]);
checkEq("new errors in the log are carried up, and settled ones are not", [log([row(), row({ accepted: true })]), log([row({ muted: true })]), { ok: false }].map(d => V.answer(view(), "", V.logNews(d, AT), AT).errors), [1, 0, 0]);

console.log("\na rule");
const saysOf = [
    ["for some minutes", SHED, "When it turns on, for 7 minutes. By Pushover."],
    ["everything", HOT, "When its temperature goes above 30, only between 7am and 10pm. By Pushover (high priority, siren sound), email and a browser notification."],
    ["a variable", BOOST, "When it changes. By a browser notification."],
    ["a name of its own: what it watches is named", FAN, "When Attic Fan turns on. By Pushover."],
    ["a name of its own and a reading", rule({ name: "Too hot", cond: "above", limit: 30, state: "temperatureInput1", targetName: "Greenhouse Sensor" }), "When Greenhouse Sensor\u2019s temperature goes above 30. By Pushover."],
    ["the device's own reading has no name", rule({ cond: "below", limit: -3.5, state: "sensorValue" }), "When it goes below -3.5. By Pushover."],
    ["a variable past a limit", { kind: "variable", id: 31, cond: "below", name: "boost_left", targetName: "boost_left", limit: 20, hold: 90, channels: ["email"] }, "When it goes below 20, for 1 hour and 30 minutes. By email."],
    ["quiet, and no sound", rule({ priority: -1, sound: "none" }), "When it turns on. By Pushover (quiet, no sound)."],
];
for (const [name, r, want] of saysOf) checkEq(name, V.ruleWords(r), want);
checkEq("a lock is locked, it does not turn on", [V.ruleWords(rule({ cond: "off" }), "lock"), V.ruleWords(rule(), "lock")], ["When it is unlocked. By Pushover.", "When it is locked. By Pushover."]);
check("no dot between the words, no raw name of a reading", saysOf.every(([, r]) => !/\u00b7|Input1|Device|IndigoSecrets/.test(V.ruleWords(r))));
const now = (more, kind) => V.nowWords(rule(more), kind);
checkEq("now", [now({ now: "OFF" }), now({ now: "12.5" }), now({ now: "OFF" }, "lock"), now({ now: "" }), now({ now: "ON", enabled: false })], ["Now off.", "Now 12.5.", "Now unlocked.", "Nothing to read just now.", "Paused. Now on."]);
checkEq("why there is no reading", [now({ now: "not answering, last ON" }), now({ now: "has no on/off state" }), now({ now: "'warm' is not a number" }), now({ target: "disabled", now: "disabled" }), now({ target: "missing" }), V.nowWords({ kind: "variable", target: "missing" })],
        ["Not answering, last on.", "It has no on/off state.", "Now 'warm', which is not a number.", "Its device is disabled in Indigo.", "Its device was deleted in Indigo.", "Its variable was deleted in Indigo."]);
{
    // A window, a door and a garage door open and shut (25-12-2026). What is stored and sent still says on and off.
    const door = V.opens, garage = (onState, doorState) => door({ id: 1, name: "Garage Door", deviceTypeId: "garageDoor", onState, states: { doorState } });
    checkEq("a contact sensor is one, and so is any sensor named a door", [door({ id: 1, name: "Back", deviceTypeId: "z2mContact", onState: false, states: {} }), door({ id: 1, name: "Shed Door", onState: true, states: {} })], [true, true]);
    checkEq("a person at the door, a bell, a lamp, a lock and nothing at all are not", [{ name: "Front Door Person", onState: true }, { name: "Doorbell", onState: false }, { name: "Door Lamp", class: "indigo.RelayDevice", onState: true }, { name: "Door Lock", onState: true }, null].map(d => door(d && Object.assign({ id: 1, states: {} }, d))), Array(5).fill(false));
    checkEq("a garage door that is on when it is open", [garage(true, "open"), garage(false, "closed")], [true, true]);
    checkEq("  one that is on when it is shut keeps the plain on and off, and so does one part way or not known", [garage(true, "closed"), garage(false, "open"), garage(true, "opening"), garage(false, "")], Array(4).fill(false));
    checkEq("  and one that has no on and off at all is still a door", [garage(undefined, "closed"), garage(null, "opening")], [true, true]);
    const heard = (onState, states, text) => V.nowWords(rule({ now: text }), "opening", "", { id: 1, name: "Hall Window", onState, states });
    checkEq("one that has sent nothing yet is not told as shut, for the plugin's OFF stands for that as well", [heard(null, {}, "OFF"), heard(undefined, undefined, "OFF"), heard(null, { doorState: "" }, "OFF"), heard(false, {}, "OFF"), heard(null, { doorState: "closed" }, "OFF"), heard(null, {}, "closed"), heard(null, {}, "ON")],
            ["Nothing to read just now.", "Nothing to read just now.", "Nothing to read just now.", "Now shut.", "Now shut.", "Now shut.", "Now open."]);
    checkEq("its rule", ["on", "off", "change"].map(cond => V.ruleWords(rule({ cond }), "opening")), ["When it opens. By Pushover.", "When it shuts. By Pushover.", "When it changes. By Pushover."]);
    checkEq("and how it is now, whichever word its plugin has", ["ON", "off", "Open", "Closed", "not answering, last OFF", "opening"].map(n => now({ now: n }, "opening")), ["Now open.", "Now shut.", "Now open.", "Now shut.", "Not answering, last shut.", "Now opening."]);
    const told = (text, more) => V.firedText(firing(1, 60, text, more), "opening");
    checkEq("an alert, as the plugin words each", ["turned on", "turned off", "has been on for 1 hour", "has been off for 10 minutes", "turned on (since 9:40pm)"].map(t => told("Shed Door " + t, { name: "Shed Door" })),
        ["Shed Door opened", "Shed Door shut", "Shed Door has been open for 1 hour", "Shed Door has been shut for 10 minutes", "Shed Door opened (since 9:40pm)"]);
    checkEq("  and of one that changes", ["ON", "OFF", "Closed", "42"].map(t => told("Shed Door: " + t, { name: "Shed Door", cond: "change" })), ["Shed Door: open", "Shed Door: shut", "Shed Door: shut", "Shed Door: 42"]);
    checkEq("a rule with a name of its own is told as it was written", told("The lamp turned on", { name: "The lamp turned on" }), "The lamp turned on");
    checkEq("anything else is told as it was sent", [V.firedText(firing(1, 60, "Attic Fan turned on", { name: "Attic Fan" }), ""), V.firedText(firing(1, 60, "Side Gate turned on", { name: "Side Gate" }), "lock")], ["Attic Fan turned on", "Side Gate turned on"]);
    checkEq("the sentence at the top says it as the list does", plain(V.answer(view({ rules: [SHED] }), "", null, AT, () => "Shed Door opened")).lines[0], "The last alert was at 4:42pm: Shed Door opened.");
}
checkEq("what it has seen", now({ now: "ON", hold: 10, episode: { on: true, since: S - 120, done: false } }), "Now on. True since 6:31pm, sends at 6:41pm if it holds.");

{
    // "Now off." under a doorbell, beside a rule that is on, said nothing.
    const kind = (name, more) => V.watchesFor(Object.assign({ name }, more)), sees = (name, more) => V.nowWords(rule(more), "", kind(name));
    checkEq("what a camera's sensor watches for, by its name", ["Porch Camera Person", "Drive Vehicle", "Front Doorbell", "Doorbell Pressed", "Doorbell Person"].map(n => kind(n)), ["person", "vehicle", "bell", "bell", "person"]);
    checkEq("nothing else is one", [kind("Shed Door"), kind("Doorbell Tripwire"), kind("Person Lamp", { class: "indigo.DimmerDevice" }), kind("Doorbell", { class: "indigo.RelayDevice" }), V.watchesFor(null)], ["", "", "", "", ""]);
    checkEq("on and off as it means them", ["OFF", "ON"].map(now => ["A Person", "A Vehicle", "Doorbell"].map(n => sees(n, { now }))), [["Nobody there now.", "No vehicle there now.", ""], ["Somebody there now.", "A vehicle there now.", "Pressed now."]]);
    checkEq("paused, and with something seen", [sees("Doorbell", { now: "OFF", enabled: false }), sees("A Person", { now: "ON", hold: 10, episode: { on: true, since: S - 120, done: false } })], ["Paused.", "Somebody there now. True since 6:31pm, sends at 6:41pm if it holds."]);
    checkEq("any other reading is said as it comes", [sees("A Person", { now: "3" }), sees("Doorbell", { now: "" }), sees("Doorbell", { now: "not answering, last OFF" }), sees("Doorbell", { target: "disabled", now: "disabled" })], ["Now 3.", "Nothing to read just now.", "Not answering, last off.", "Its device is disabled in Indigo."]);
}
checkEq("a moment", [AT - 6660000, AT - 86400000 * 400, AT - 23580000, AT - 66780000 - 86400000].map(t => V.atWords(t, AT)), ["at 4:42pm", "on Monday 17 November 2025 at 6:33pm", "at noon", "on Monday at midnight"]);

console.log("\na recent alert");
checkEq("each way it can go", [
    firing(1, 0, "x", { channels: ["pushover", "email", "browser"], delivered: ["pushover", "email"] }),
    firing(1, 0, "x", { delivered: ["pushover"], failed: [{ channel: "email", reason: "no address" }] }),
    firing(1, 0, "x", { channels: ["browser"], delivered: [] }),
    firing(1, 0, "x", { channels: ["pushover", "browser"], delivered: [], pending: true }),
    firing(1, 0, "x", { channels: [], delivered: [], held: "kept back: outside the hours set on the rule" })].map(V.firingWords),
    ["Sent by Pushover and email.", "Sent by Pushover. Email failed: no address.", "Shown on any dashboard that was open.", "Sending.", "Kept back: outside the hours set on the rule."]);
checkEq("why a way is not ready", ["no user key", "no address", "plugin not running", "plugin not installed", "plugin unavailable (KeyError)", ""].map(V.statusWords),
        ["It has no user key.", "It has no address to send to.", "The Pushover plugin is not running.", "The Pushover plugin is not installed.", "The Pushover plugin is unavailable (KeyError).", "It is not set up."]);

console.log("\nwhat goes back");
{
    const odd = Object.assign({}, HOT, { colour: "red", escalate: { after: 5 }, hold: 7, hours: { mode: "only", from: "07:00", to: "22:00", days: [1, 2] }, episode: { on: true }, email: "" });
    const [back] = plain(V.forSave([odd]));
    checkEq("a setting this page does not know goes back as it came", [back.colour, back.escalate, back.hold, back.hours.days], ["red", { after: 5 }, 7, [1, 2]]);
    checkEq("what the plugin added for reading does not", ["target", "now", "targetName", "episode", "email"].filter(k => k in back), []);
    check("and the list held is not touched", odd.episode && odd.hours.days.length === 2);
    const cam = Object.assign({}, HOT, { cond: "on", channels: ["browser"], pushCamera: "192.0.2.5" });
    checkEq("a rule keeps its camera while Pushover is unticked, and does not claim to use it",
        [plain(V.forSave([cam]))[0].pushCamera, /snapshot/.test(V.ruleWords(cam, "")), /snapshot/.test(V.ruleWords(Object.assign({}, cam, { channels: ["pushover"] }), ""))], ["192.0.2.5", false, true]);
}
done();
