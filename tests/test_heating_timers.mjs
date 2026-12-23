// The Boost and the bypass of the summer shut-off, each with its time left, on
// the Heating page (3.62.0). 23-12-2026: the page is run whole. The time left
// stands above the buttons, in minutes, and only the button that was chosen is
// blue (3.110.0).
import {check, checkEq, done} from "./lib/check.mjs";
import {HOUR, MIN, NOW} from "./lib/controls.mjs";
import {HOUSE, openHeating} from "./lib/heating.mjs";

const DAY = 24 * HOUR;
const p = await openHeating(HOUSE(), {controller: {hours: 1, ends: NOW + HOUR, bypass: NOW + DAY}});
await p.beat(); await p.pass(50);
const states = () => [p.text("#s-boost .d-state"), p.has("#s-first .d-state") ? p.text("#s-first .d-state") : ""];
checkEq("one-hour and summer timers can both be active", p.blue().sort(), ["1 hour", "24 hours"]);
check("the other boost is not chosen", p.button("2 hours").getAttribute("aria-pressed") === "false");
checkEq("each says until when and how long that is", states(), ["Until 1pm, 1 hour left", "Bypassed until noon tomorrow, 24 hours left"]);
checkEq("each can be cancelled", ["unboost", "unpass"].map(k => p.has(`[data-pick="${k}"]`)), [true, true]);
await p.wait(MIN);
checkEq("counted down in the page, while the controller is asked each fifteen seconds", states(), ["Until 1pm, 59 minutes left", "Bypassed until noon tomorrow, 23 hours 59 minutes left"]);
check("which is what it was asked", p.asks("evoHomeStatus") <= 6, p.asks("evoHomeStatus"));
Object.assign(p.controller, {hours: 2, ends: p.clock.now() + 2 * HOUR, bypass: 0});
await p.wait(18000);
checkEq("changed for two hours elsewhere, and the bypass cancelled", [p.blue(), p.one("#s-first").hidden], [["2 hours"], true]);
p.controller.ends = p.clock.now() + 20000;
await p.wait(18000);
checkEq("the last seconds are said as that", p.text("#s-boost .d-state").replace(/^Until .*, /, ""), "less than a minute left");
await p.wait(18000);
checkEq("its end clears it", [p.blue(), p.text("#s-boost .d-state"), p.has('[data-pick="unboost"]')], [[], "The chosen rooms to 22° for", false]);
p.controller.instead = new Error("offline");
await p.wait(60000);
checkEq("no answer: it cannot tell, and either may be cancelled as one may be running", [p.text("#s-boost .d-state"), p.text('#s-more [data-dsh-act-key="heating:summer"] .d-state'), ["unboost", "unpass"].map(k => p.has(`[data-pick="${k}"]`))],
  ["Cannot tell if a boost is running.", "Cannot tell if the summer shut-off is bypassed.", [true, true]]);
Object.assign(p.controller, {instead: null, hours: 1, ends: p.clock.now() + HOUR});
await p.wait(18000);
checkEq("back, and running", p.blue(), ["1 hour"]);
p.controller.instead = 503;
await p.wait(60000);
checkEq("a status that is stale loses the claim that one runs", [p.blue(), p.text("#s-boost .d-state")], [[], "Cannot tell if a boost is running."]);
done();
