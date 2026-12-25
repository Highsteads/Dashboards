// Filename:    test_air_card.mjs
// Description: The Air page's words and presses (air-card.js, levoit-view.js),
//              on the page itself in a made-up house. What each control sends
//              is what it sent before the new look, to the letter and once a
//              press; a press is red until the purifier shows it, is given up
//              in amber after 45 seconds, and goes back at once when it is
//              refused. A reading over half an hour old is never "excellent",
//              here or in a room. A guest can press nothing and is told nothing
//              of money; a purifier that must stay on has no switch. Then the
//              dust: a record made only when the figure changes is one line, a
//              stretch switched off is a gap, and times are the house's.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_air_card.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openControls } from "./lib/controls.mjs";
import { read } from "./lib/page.mjs";
import { COST, HOUR, MIN, NOW, eco, openAir, plug, purifier, stamp } from "./lib/weather-air.mjs";

const ID = 4300, LATE = "The purifier has not shown that change yet. VeSync may be slow; it will show when it lands.";
const switchOf = (p, name) => p.all('button[role="switch"]').find(b => b.getAttribute("aria-label") === name);
const button = (p, command, want) => p.one(`[data-air="${command}"][data-want="${want}"]`);
const start = async (states, more, o) => { const p = await openAir([purifier(states, more), plug()], o); await p.beat(); return p; };

console.log("\nwhat each control sends");
for (const [what, states, more, press, sent, gate] of [
    ["the switch, off", {}, {}, p => switchOf(p, "Landing Purifier"), ["turnOff", ID], []],
    ["the switch, on", {}, { onState: false }, p => switchOf(p, "Landing Purifier"), ["turnOn", ID], []],
    ["a mode", {}, {}, p => button(p, "mode", "sleep"), ["levoitControl", { deviceId: ID, command: "mode", value: "sleep" }], [[ID]]],
    ["a mode of its own", { supportedModes: "auto,manual,sleep,pet,turbo", supportedFanLevels: "1,2,3" }, {}, p => button(p, "mode", "turbo"), ["levoitControl", { deviceId: ID, command: "mode", value: "turbo" }], [[ID]]],
    ["a fan speed, as text", {}, {}, p => button(p, "fanSpeed", "3"), ["levoitControl", { deviceId: ID, command: "fanSpeed", value: "3" }], [[ID]]],
    ["how it runs in Auto", {}, {}, p => button(p, "autoPreference", "quiet"), ["levoitControl", { deviceId: ID, command: "autoPreference", value: "quiet" }], [[ID]]],
    ["the child lock, on", {}, {}, p => switchOf(p, "Child lock"), ["levoitControl", { deviceId: ID, command: "childLock", value: "on" }], [[ID]]],
    ["the display light, off", {}, {}, p => switchOf(p, "Display light"), ["levoitControl", { deviceId: ID, command: "display", value: "off" }], [[ID]]],
]) {
    const p = await start(states, more);
    await p.press(press(p));
    checkEq(what, [p.sent(), p.gated()], [[sent], gate]);
    await p.press(press(p));
    checkEq("  the same press again while it waits is the same press", p.sent().length, 1);
    check("  it is red until the purifier shows it", p.red().length === 1 && press(p).getAttribute("aria-busy") === "true" && /Sent, waiting/.test(p.text("#set-4300")), p.red().join());
    await p.wait(9000);
    check("  and then it is not", !p.red().length && !/Sent, waiting/.test(p.text("#set-4300")), p.text("#set-4300"));
}

console.log("\na press on its way");
{
    const p = await start();
    checkEq("what is chosen is blue", p.blue(), ["Auto", "Default"]);
    await p.press(button(p, "mode", "sleep"));
    checkEq("the button pressed is red, and what it was is no longer blue", [p.red(), p.blue()], [["Sleep"], ["Default"]]);
    await p.press(button(p, "mode", "manual"));
    checkEq("a change of mind can still be pressed, and is sent", p.sent().map(s => s[1].value), ["sleep", "manual"]);
    await p.press(switchOf(p, "Child lock"));
    checkEq("each control waits for itself", p.red(), ["Manual", "Child lock"]);
    checkEq("and a switch shows where it was put", p.on("Child lock"), true);
}
{
    const p = await start({}, {}, { box: { obeys: false } });
    await p.press(button(p, "fanSpeed", "4"));
    await p.wait(44000);
    check("red for 45 seconds", p.red().join() === "4" && !p.text("#set-4300").includes(LATE));
    await p.wait(6000);
    check("then no longer red, and it says so in amber", !p.red().length && p.part("fanSpeed").includes(LATE) && p.all(".a-late").length === 1);
    checkEq("told once to a screen reader", p.one(".dsh-act-told").textContent, LATE);
    await p.press(button(p, "fanSpeed", "4"));
    checkEq("it can be pressed again", p.sent().length, 2);
    Object.assign(p.devices[0].states, { fanLevel: 4, mode: "manual" });
    await p.wait(3000);
    check("and all that goes when the change lands", !p.red().length && !p.text("#set-4300").includes(LATE) && p.blue().join() === "Manual,4", p.blue().join());
}
{
    const p = await start({ mode: "auto" }, { onState: false }, { box: { obeys: false } });
    check("a purifier that is off can be set, and says what that does", /Choosing one switches it on\./.test(p.part("mode")) && !p.all('[data-air="mode"][aria-disabled="true"]').length);
    await p.press(button(p, "mode", "auto"));
    await p.wait(6000);
    checkEq("the mode it was last in is not taken for done while it is still off", p.red(), ["Auto"]);
}

{
    // Auto runs at speed 2 already, and the house never obeys.
    const p = await start({ mode: "auto", fanLevel: 2 }, {}, { box: { obeys: false } });
    await p.press(button(p, "fanSpeed", "2"));
    check("the speed that Auto happens to run at is not taken for done", p.red().join() === "2" && p.one(".dsh-act-told").textContent !== "The purifier has shown it.", p.red().join());
    await p.press(button(p, "fanSpeed", "2"));
    checkEq("  and is sent once", p.sent().length, 1);
    await p.wait(50000);
    check("  and the page says when it does not come", p.part("fanSpeed").includes(LATE), p.part("fanSpeed"));
}
for (const [what, name, of, was, one, two] of [
    ["a switch", "Child lock", "childLock", {}, ["levoitControl", { deviceId: ID, command: "childLock", value: "on" }], ["levoitControl", { deviceId: ID, command: "childLock", value: "off" }]],
    ["the power", "Landing Purifier", "power", {}, ["turnOff", ID], ["turnOn", ID]],
]) {
    const p = await start(was), stood = p.on(name), told = () => p.one(".dsh-act-told").textContent;
    await p.press(switchOf(p, name)); await p.pass(900); await p.press(switchOf(p, name));
    checkEq(what + " tapped twice is pressed once", p.sent(), [one]);
    await p.pass(200); await p.press(switchOf(p, name));
    checkEq("  a second later it is put back", [p.sent(), p.on(name)], [[one, two], stood]);
    check("  and that is not done by the reading that was there before either", p.red().join() === name && !/has shown it/.test(told()), p.red().join() + told());
    await p.wait(9000);
    check("  but by the one after both", !p.red().length && p.on(name) === stood && /has shown it/.test(told()) && !p.part(of).includes("Sent"), p.red().join());
}
{
    const p = await start();
    await p.press(button(p, "fanSpeed", "4")); await p.pass(2000); await p.press(button(p, "mode", "auto"));
    checkEq("a mode pressed after a speed is the one waited for", [p.sent().map(s => s[1].value), p.red()], [["4", "auto"], ["Auto"]]);
    await p.wait(60000);
    check("  and nothing is said of a speed that never showed", !p.red().length && !p.text("#set-4300").includes(LATE) && p.blue().includes("Auto"), p.text("#set-4300"));
}

console.log("\na press that is refused");
for (const [what, o, says] of [
    ["by the house", { answer: 503 }, "Not sent: the house could not take it. Press again in a moment."],
    ["at the gate, with no PIN", { gate: new Error("PIN entry cancelled") }, "Not sent: the control PIN is needed."],
    ["at the gate, with the wrong one", { gate: new Error("Incorrect PIN") }, "Incorrect PIN, nothing was sent."],
]) {
    const p = await start({}, {}, { box: o });
    await p.press(button(p, "mode", "sleep"));
    await p.pass(400);
    check(what + ": the button goes back at once, and the reason is in red beside it", !p.red().length && p.part("mode").endsWith(says) && p.one('[data-dsh-act-key="air:4300:mode"] .d-note').classList.contains("d-bad"), p.part("mode"));
    if (o.gate) checkEq("  and nothing was sent", p.sent(), []);
    await p.wait(2 * MIN);
    check("  two minutes on the reason still stands", p.part("mode").endsWith(says), p.part("mode"));
    p.box.answer = p.box.gate = null;
    await p.press(button(p, "fanSpeed", "3"));
    check("  until the next press", !p.text("#set-4300").includes(says), p.text("#set-4300"));
}

console.log("\nthe answer");
const words = await openControls({ devices: [], draw: () => "", scripts: ["energy-words", "timeline-views", "whatson-view", "plugs-view", "levoit-view", "air-card", "plan-view", "weather-view", "home-view", "room-view"] });
const A = words.win.AirCard, heard = at => ({ lastUpdate: stamp(at) });
const answer = (list, o) => { const a = A.answer(A.read(list, NOW), { now: NOW, ...o }); return [a.title, a.line.replace(/\u00a0/g, " "), a.tone]; };
checkEq("excellent", answer([purifier()]), ["The air is excellent.", "Fine dust is 4. The purifier is on Auto, at speed 2.", ""]);
checkEq("moderate, and it is being seen to", answer([purifier({ airQuality: 3, pm25: 40, mode: "manual", fanLevel: 4 })]).slice(0, 2), ["The air is moderate, and the purifier is clearing it.", "Fine dust is 40. The purifier is running at speed 4."]);
checkEq("poor can wait, and is amber", answer([purifier({ airQuality: 4, pm25: 90 })])[2], "later");
checkEq("the word is the purifier's own, whatever the figure", answer([purifier({ airQuality: 1, pm25: 90 })])[0], "The air is excellent.");
checkEq("off: the reading is spoken of in the past", answer([purifier({}, { onState: false })]), ["The purifier is off.", "The last reading before it stopped was excellent.", ""]);
checkEq("off, in air that was poor", answer([purifier({ airQuality: 4 }, { onState: false })]).filter((x, i) => i !== 1), ["The purifier is off, and the air was poor.", "later"]);
checkEq("not answering", answer([purifier({ deviceOnline: false, ...heard(NOW - 2 * HOUR) }, { errorState: "offline" })]), ["The purifier is not answering.", "Offline. It was last heard at 10am.", "later"]);
checkEq("a refused sign-in says where to look", answer([purifier({ deviceOnline: false, lastUpdate: "" }, { errorState: "login refused" })])[1], "VeSync refused the sign-in. Check the VeSync sign-in in the Levoit plugin\u2019s settings.");
check("  but not to a guest", !/Check/.test(answer([purifier({ deviceOnline: false }, { errorState: "login refused" })], { look: true })[1]));
checkEq("never read", answer([purifier({ pm25: 0, filterLife: 0, airQuality: 0, lastUpdate: "" })])[0], "Waiting for the purifier\u2019s first reading.");
checkEq("disabled in Indigo", answer([purifier({}, { enabled: false })]), ["The purifier is disabled in Indigo.", "", ""]);
checkEq("a worn filter", answer([purifier({ filterLife: 6 })])[1], "Fine dust is 4. The purifier is on Auto, at speed 2. The filter has 6% left, so it is time to order a new one.");
checkEq("  which is told while it is off too", answer([purifier({ filterLife: 6 }, { onState: false })])[1], "The last reading before it stopped was excellent. The filter has 6% left, so it is time to order a new one.");
checkEq("neither its mode nor its speed is known: nothing is made up", answer([purifier({ mode: "unknown", fanLevel: 0 })])[1], "Fine dust is 4.");
checkEq("no figure for the dust, and Sleep with no speed", answer([purifier({ pm25: "", mode: "sleep", fanLevel: 0 })])[1], "The purifier is on Sleep.");
checkEq("no purifier", answer([])[0], "No air purifier found.");
{
    const three = (a, b, c) => [purifier(a), purifier(b.s, { id: 2, name: "Bedroom Air Purifier", ...b.m }), purifier(c.s, { id: 3, name: "Levoit 2", ...c.m })];
    checkEq("several: the worst first", answer(three({ airQuality: 3 }, { s: { airQuality: 2 } }, { s: { airQuality: 2 } })).slice(0, 2), ["The air in the landing is moderate. The other two are good.", ""]);
    checkEq("one that cannot be placed goes by its name", answer(three({}, { s: {} }, { s: { airQuality: 4 } }))[0], "The air by Levoit 2 is poor. The other two are excellent.");
    for (const [name, says] of [["LV-PUR131S", "by LV-PUR131S"], ["Vital 100S", "by Vital 100S"], ["Bedroom Core 400S", "in the bedroom"], ["Everest Air", "by Everest Air"], ["Upstairs Purifier", "by Upstairs Purifier"],
        ["Core300S Kitchen", "in the kitchen"], ["Bedroom 2 Purifier", "in Bedroom 2"], ["Jo\u2019s Room", "in Jo\u2019s room"], ["2nd Floor Landing", "in the 2nd floor landing"]])
        checkEq("  named " + name, A.place({ name }), says);
    checkEq("all alike", answer(three({}, { s: {} }, { s: {} }))[0], "The air is excellent at all three purifiers.");
    checkEq("one that is off, and one not answering, have a line", answer(three({}, { m: { onState: false } }, { s: { deviceOnline: false } })), ["The air in the landing is excellent.", "The purifier in the bedroom is off. Levoit 2 is not answering.", "later"]);
    checkEq("all of them off", answer(three({}, { m: { onState: false } }, { m: { onState: false } }).map(d => ({ ...d, onState: false })))[0], "The purifiers are off.");
}

console.log("\na reading that has grown old");
{
    const gone = { ...heard(NOW - 31 * MIN) };           // the plugin has stopped, and nothing cleared "online"
    checkEq("after 31 minutes nothing is said of the air", answer([purifier(gone)]), ["The purifier has not reported since 11:29am.", "The figures below are from then.", "later"]);
    checkEq("29 minutes is still a reading", answer([purifier(heard(NOW - 29 * MIN))])[0], "The air is excellent.");
    const d = purifier(gone); d.quiet = true;
    const p = await openAir([d]);
    await p.beat();
    check("the figure is grey, and nothing is blue", p.one(".d-fig").classList.contains("d-dim") && !p.blue().length && p.all('[role="switch"]').every(b => b.classList.contains("a-was")) && p.all('[role="switch"]').length === 3);
    check("  a switch of an old reading is drawn grey", /\.d-sw\.a-was\[aria-checked\] i\{background:var\(--trough\)/.test(read("dashboards-blocks.css")));
    // Its plugin may look only once an hour, and it answers a press for itself.
    checkEq("but it can still be pressed", [p.all('[data-air][aria-disabled="true"]').length, p.all("[data-air]").length > 9], [0, true]);
    await p.press(button(p, "mode", "auto"));
    checkEq("  and is sent", p.sent().map(s => s[1].value), ["auto"]);
    checkEq("  and is not done by the old reading, which said the same", [p.red(), p.one(".dsh-act-told").textContent], [["Auto"], "Sent, waiting for the purifier to show it."]);
    d.states.lastUpdate = stamp(p.clock.now());
    await p.beat();
    checkEq("  but by the new one", [p.red(), p.blue()], [[], ["Auto", "Default"]]);
    // Its plugin took the press and could not read the purifier back: the setting moves, the time of the reading does not.
    const still = purifier(gone); still.quiet = true;
    const r = await openAir([still]);
    await r.beat();
    await r.press(button(r, "mode", "sleep"));
    checkEq("a change that is seen to come is done, though the time of the reading stood still", [r.red(), (await r.wait(9000)).red(), still.states.mode], [["Sleep"], [], "sleep"]);
    const gone4 = purifier({ deviceOnline: false, ...gone }, { errorState: "offline" }), q = await openAir([gone4]);
    await q.beat();
    await q.press(button(q, "mode", "sleep")); await q.press(switchOf(q, "Landing Purifier"));
    checkEq("one that VeSync cannot reach takes no press", [q.sent(), q.all("[data-air]").every(b => b.getAttribute("aria-disabled") === "true")], [[], true]);
    const R = words.win.RoomView, row = R.read("Landing", { extras: [ID] }, [purifier(gone)], { now: NOW }), fresh = R.read("Landing", { extras: [ID] }, [purifier()], { now: NOW });
    check("a room does not call that air excellent either", !/excellent/i.test(JSON.stringify(row)) && /Last heard 31 minutes ago/.test(JSON.stringify(row)) && /excellent/i.test(JSON.stringify(fresh)));
}

console.log("\na guest, and what must stay on");
{
    const p = await start({}, {}, { config: { guestToken: "made-up" } });
    checkEq("a guest has nothing to press but the chart's two choices", p.all("#pur button").filter(b => !b.getAttribute("data-days")).length, 0);
    checkEq("every setting is shown", p.all("#set-4300 .d-kv").map(k => k.words), ["Mode Auto", "Fan speed 2 of 4", "How it runs in Auto Default", "Child lock Off", "Display light On"]);
    check("and once that it can be looked at only", p.text("main").split("You can look, but not change it.").length === 2);
    check("nothing of money, nor a way to the plug", !/kWh|\u00a3|\dp\b|cost/i.test(p.text("main")) && !p.all("a").some(a => /meter/.test(a.getAttribute("href"))) && !p.asked.some(a => a[0] === "levoitEnergy"), p.text("main"));
    check("nor would it be if the cost came all the same", !/kWh|\dp\b/.test(p.win.AirCard.running(p.win.AirCard.read([purifier()], NOW)[0], { now: NOW, look: true, cost: COST, plug: plug() }))
        && /1\.3p, 0\.08/.test(p.win.AirCard.running(p.win.AirCard.read([purifier()], NOW)[0], { now: NOW, look: false, cost: COST, plug: plug() }).replace(/\u00a0/g, " ")));
    const q = await start({}, {}, { config: { mustStayOn: [ID] } });
    check("one that must stay on has no switch, and says so", !switchOf(q, "Landing Purifier") && /On\. It must stay on\. Read just now/.test(q.part("power")) && !!switchOf(q, "Child lock"), q.part("power"));
}

console.log("\nthe fine dust");
{
    const end = NOW / 1000, begin = end - 86400, pt = (ago, v, more = {}) => ({ t: end - ago, last: v, lastT: end - ago, avg: v, min: v, max: v, ...more });
    const res = points => ({ ok: true, hours: 24, bucketSeconds: 360, now: end, before: { v: 1, t: begin - 9000 }, points });
    const quiet = A.dust(res([pt(70000, 3), pt(40000, 1), pt(9000, 2)]), null, NOW);
    checkEq("a record made only when the figure changes is one line to now", [quiet.data.length, quiet.data.every(x => x.v !== null), quiet.from, quiet.to, quiet.data[47].v], [48, true, begin * 1000, NOW, 2]);
    checkEq("said in a sentence", quiet.says, "Between 1 and 3 in the last day.");
    checkEq("a figure that does not change", A.dust(res([]), null, NOW).says, "1 for all of the last day.");
    const spell = hours => ({ before: { v: true }, points: [{ t: end - hours * 3600, last: false, lastT: end - hours * 3600, on: 0 }] });
    checkEq("  but it was off for 22 of the 24 hours", A.dust(res([]), spell(22), NOW).says, "1 for all of the time it was measuring in the last day.");
    checkEq("  off for one hour is not worth a word", A.dust(res([]), spell(1), NOW).says, "1 for all of the last day.");
    checkEq("a peak is told apart, with its time", A.dust(res([pt(70000, 3), pt(5.33 * 3600, 12), pt(5 * 3600, 2)]), null, NOW).says, "Mostly between 1 and 3 in the last day. The most was 12, at 6:40am.");
    // Twice above the usual within the day: the sentence owns to more than the one peak, and names the highest (24-12-2026).
    const twice = A.dust(res([pt(70000, 3), pt(5.33 * 3600, 12), pt(5 * 3600, 2), pt(2 * 3600, 9), pt(1.8 * 3600, 2)]), null, NOW);
    check("  and with two of them it is not said that the figure was within the range but for one", /^Mostly between 1 and 3 in the last day\. The most was 12, at 6:40am\.$/.test(twice.says) && twice.data.some(x => x.high === 9), twice.says);
    const off = A.dust(res([pt(70000, 3)]), { before: { v: true }, points: [{ t: end - 7200, last: false, lastT: end - 7200, on: 0 }, { t: end - 3600, last: true, lastT: end - 3600, on: 1 }] }, NOW);
    checkEq("a stretch switched off is a gap", off.data.map((x, i) => (x.v === null ? i : -1)).filter(i => i >= 0), [44, 45]);
    checkEq("nothing recorded, no chart", A.dust({ ok: true, hours: 24, points: [] }, null, NOW), null);
    const peak = quiet.data.length && A.dust(res([pt(70000, 3), pt(20000, 2, { max: 26 })]), null, NOW);
    check("a slot keeps its highest", peak.data.some(x => x.high === 26));
    const was = process.env.TZ;
    process.env.TZ = "Australia/Perth";
    const far = await openControls({ devices: [], draw: () => "", scripts: ["timeline-views", "levoit-view", "air-card"] }), jul = Date.UTC(2026, 6, 1, 11) / 1000;
    checkEq("on a phone in Perth the times are the house's", far.win.AirCard.dust(res([pt(70000, 3), pt(5.33 * 3600, 12), pt(5 * 3600, 2)]), null, NOW).says, "Mostly between 1 and 3 in the last day. The most was 12, at 6:40am.");
    checkEq("in summer too", far.win.AirCard.dust({ hours: 24, bucketSeconds: 360, now: jul, before: { v: 1 }, points: [[5.33, 12], [5, 2]].map(([h, v]) => ({ t: jul - h * 3600, last: v, lastT: jul - h * 3600, avg: v, min: v, max: v })) }, null, jul * 1000).says, "Mostly between 1 and 2 in the last day. The most was 12, at 6:40am.");
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
}

console.log("\nother air sensors");
{
    const p = await openAir([purifier(), eco(25, "Air Outside", { pm25: "7.4" }), eco(26, "Loft Air", { co2: "640" })]);
    await p.beat();
    checkEq("a figure and its unit, with no verdict", p.all("#others li").map(l => l.words), ["Air Outside Fine dust 7.4", "Loft Air Carbon dioxide 640 ppm"]);
}

done();
