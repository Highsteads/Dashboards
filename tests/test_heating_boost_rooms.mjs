// The Heating page says, room by room, what a running boost asked for, whether
// the radiator has confirmed it, or why the room was given less (3.70.0).
// 23-12-2026: the page is run whole. Rooms of which the same is true stand in
// one line (3.110.0), and "set to" is still said only when the radiator says
// so itself.
import {check, checkEq, done} from "./lib/check.mjs";
import {HOUR, MIN, NOW, radiator} from "./lib/controls.mjs";
import {openHeating} from "./lib/heating.mjs";

const HOLD_END = (NOW + 25 * MIN) / 1000;
const rooms = [
  {id: 11, room: "Living Room Front", target: 22, requested: 22, held: ""},
  {id: 10, room: "Living Room Door", target: 22, requested: 22, held: ""},
  {id: 9, room: "Dining Room", target: 22, requested: 12, held: "a window is open"},
  {id: 2, room: "Conservatory", target: 22, requested: 20, held: "it was set by hand", byHand: true, until: HOLD_END},
  {id: 5, room: "Snug", target: 22, requested: 19, held: "it was set by hand", byHand: true, until: null},
  {id: 3, room: "Hall <Kitchen>", target: 22, requested: null, held: ""},
];
// What each radiator says it is set to: the Dining Room has taken its 12, the Living Room Door not its 22.
const devices = [[11, "Living Room Front", 22], [10, "Living Room Door", 14], [9, "Dining Room", 12], [2, "Conservatory", 21], [5, "Snug", 19], [3, "Hall <Kitchen>", 17], [12, "Study", 22]]
  .map(([id, name, set]) => radiator(id, name + " Radiator", 17, set));
const p = await openHeating(devices, {rooms: 404, controller: {hours: 1, ends: NOW + HOUR, rooms}});
await p.beat(); await p.pass(50);
const lines = () => p.all("#s-boost p.d-s:not(.d-dim)").map(l => l.words), html = p.one("#s-boost").innerHTML;
checkEq("until when, with the time that is left", p.text("#s-boost .d-state"), "Until 1pm, 1 hour left");
checkEq("a line for what is true of each room, while boosting", lines(), [
  "At 22°: Living Room Front.",                                                                    // the radiator reports the setting
  "Living Room Door: 22° was sent, not confirmed yet.",                                            // it has not
  "Dining Room: not boosted, because a window is open. It is set to 12°.",                         // the boost cannot reach it, and why
  "Conservatory: set by hand to 21° until 12:25pm, so the boost leaves it alone.",                 // the radiator's own setting, not the last request
  "Snug: set by hand to 19° until it is changed, so the boost leaves it alone.",                   // a hold with no end
  "Hall <Kitchen>: waits for the next heating check."]);                                           // not reached yet
check("a room's name is words, never markup", html.includes("Hall &lt;Kitchen&gt;") && !html.includes("<Kitchen>"));
check("the page's answer does not say that every room has it", !/every/i.test(p.says().join(" ")), p.says().join(" "));
check("no value dumps", !/[|=]\s*\d/.test(lines().join(" ")));

p.controller.rooms = [{id: 11, room: "Living Room Front", target: 22, requested: 22, held: ""}, {id: 12, room: "Study", target: 22, requested: 22, held: ""}];
await p.pass(16000); await p.beat();
checkEq("one line when every room has its boost", lines(), ["At 22°: Living Room Front and Study."]);

p.controller.instead = {ok: false, error: "x"};
await p.wait(60000);
checkEq("gone when the status goes stale: nothing is said of any room", [lines(), p.text("#s-boost .d-state")], [[], "Cannot tell if a boost is running."]);
p.controller.instead = null;
await p.wait(18000);
checkEq("back when it answers", lines().length, 1);
p.controller.ends = 0;
await p.wait(18000);
checkEq("gone once the boost has ended", [lines(), p.text("#s-boost .d-state")], [[], "The chosen rooms to 22° for"]);
p.controller.instead = 503;
const q = await openHeating(devices, {rooms: 404, controller: {instead: 503}});
await q.beat(); await q.pass(50);
checkEq("never shown when the status was never known", q.all("#s-boost p.d-s:not(.d-dim)").length, 0);
done();
