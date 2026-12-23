// Filename:    tests/test_heating_page.mjs
// Description: The Heating page (heating.html) and a radiator's own page
//              (?zone=, heating-history.js), run whole in a made-up house with
//              a made-up heating controller (lib/heating.mjs): what is drawn
//              and in which order, what a press sends and what the page then
//              says, how often the controller is asked, that a card stays under
//              the finger, that a fold stays as it was left, that a radiator
//              added or moved shows without a reload, and what the page says
//              before the first reading and after the last. The words and the
//              sums have a test of their own (test_heating_view.mjs).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_heating_page.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";
import { DAY, HOUR, MIN, NOW, radiator, stamp, week } from "./lib/controls.mjs";
import { air, history, HOT, HOUSE, openHeating, ROOMS } from "./lib/heating.mjs";

const SEC = 1000;
// A page whose test cannot run is one failure, and the rest still run.
async function part(title, fn) {
    console.log("\n" + title);
    try { await fn(); } catch (e) { check("the part ran", false, e && (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}
const opened = async (...a) => { const p = await openHeating(...a); await p.beat(); await p.pass(50); return p; };
const shows = p => ["first", "boost", "rads", "next", "floor", "more"].filter(id => !p.one("#s-" + id).hidden);

await part("Before there is a reading", async () => {
    const p = await openHeating();
    checkEq("its name, and that it is asking", [p.text(".d-over"), p.text("#ans-line")], ["Heating", "Asking the house"]);
    checkEq("nothing else is there to press or to misread", [shows(p), p.all("button").length], [[], 0]);
    await p.noAnswer();
    checkIs("no answer: it says what is wrong, as the pages beside it do", p.text("#ans-title"), "Cannot reach the house yet.");
    checkIs("and what it does about it, as Home and the rooms say it", p.text("#ans-title") + " " + p.text("#ans-line"), p.win.DashUI.noReadingWords());
    await p.beat();
    checkIs("the first reading is drawn", p.text("#ans-title"), "One radiator is heating, in the Kitchen.");
    await p.noAnswer();
    checkIs("one poll that fails after it takes nothing away", p.text("#ans-title"), "One radiator is heating, in the Kitchen.");
});

await part("The first picture waits for all that it needs", async () => {
    let room;
    const p = await openHeating(HOUSE(), { rooms: new Promise(r => { room = r; }) });
    await p.beat();
    checkEq("the devices are here and the list of rooms is not: nothing yet, so that no card moves", [p.says()[1], p.cards()], ["Asking the house", []]);
    room(ROOMS());
    await p.pass(20);
    check("it is drawn as soon as it is", p.cards().length === 4);
    const q = await openHeating(HOUSE(), { rooms: new Promise(() => {}) });
    await q.beat();
    await q.pass(2600);
    checkEq("and after two seconds and a half without it: every device that measures and can be set", q.cards(), [2, 1, 4, 3]);
    const none = await opened(HOUSE(), { rooms: new TypeError("Failed to fetch") });
    checkEq("the same where it cannot be read at all", none.cards(), [2, 1, 4, 3]);
    const slow = await openHeating(HOUSE(), { controller: { instead: new Promise(() => {}) } });
    await slow.beat();
    checkEq("the heating controller has not answered yet: it waits a little for that too", slow.cards(), []);
    await slow.pass(2600);
    checkEq("then the radiators are there, and what it runs is still being asked", [slow.cards().length, slow.text("#s-boost .d-state"), slow.has('[data-pick="unboost"]')], [4, "Asking if a boost is running.", false]);
});

await part("An ordinary day", async () => {
    const p = await opened();
    checkEq("the answer first: who asks for heat, the house's average and the outside", p.says(), ["One radiator is heating, in the Kitchen.", "The house averages 18.9° and it is 2.6° outside."]);
    checkEq("then what there is to do and to read, and no empty part", shows(p), ["boost", "rads", "next", "floor", "more"]);
    checkEq("in the order in which a phone has them", p.all("#heating div").map(b => b.getAttribute("id")).filter(id => /^s-/.test(id || "")), ["s-first", "s-boost", "s-rads", "s-next", "s-floor", "s-more"]);
    checkEq("the one that heats first, then by name", p.cards(), [2, 1, 4, 3]);
    checkEq("the header says so, and for how long a change holds", p.one("#s-rads").querySelector("header").words, "Radiators Heating first. A change holds for an hour");
    checkIs("a card has the room's own reading, the radiator's and what it is meant to be", p.card(2).words,
        "Kitchen Heating 19.6° In the room 18.8° At radiator , Kitchen 19° Meant to be For an hour 19° Then 21° at 1pm.");
    check("how hard it heats is on its own page, not here", !/60%/.test(p.text("#s-rads")));
    checkEq("the name and the figures open its own page, and the card itself is no link (F-128)", [...new Set(p.card(2).querySelectorAll("a").map(a => a.getAttribute("href")))], ["heating.html?zone=2"]);
    check("the buttons stand outside every link", p.all(".d-rad button").every(b => !b.closest("a")));
    checkEq("what comes in the next twelve hours, a line for each time", p.all("#s-next li").map(l => l.words), ["1pm Kitchen to 21°", "9:30pm Every radiator to 16°"]);
    checkEq("the floor stands by itself", [p.text("#s-floor h2"), p.cards("#s-floor")], ["Floor heating", [5]]);
    check("and is said to be left out of the figures (F-132)", /Floor temperature, not counted in the room figures\./.test(p.card(5).words));
    check("the radiators come before every explanation (F-179)", (h => h.indexOf('id="s-rads"') < h.indexOf('id="s-more"'))(read("heating.html")) && !/beside the pipe/.test(p.text("#s-rads") + p.text("#s-boost")));
    checkEq("the rest is folded, and nothing of it is lost", [p.one("#s-more details").hasAttribute("open"), p.all("#s-more button").map(b => b.words)], [false, ["24 hours", "Write status to the log"]]);
    checkIs("an older controller does not say which rooms a boost warms, and the button does not guess", p.text("#s-boost .d-state"), "The chosen rooms to 22° for");
    check("with what the two readings mean", /In the room is what the room's own sensor reads.*At radiator is what its valve reads/.test(p.text("#s-more")));
    checkEq("no chart is loaded for it (F-051)", p.all("script").filter(s => /chart/.test(s.getAttribute("src") || "")).length, 0);
    check("and the page's name for the frame", /^Heating/.test(p.text(".d-over")) && p.has("[data-live] [data-dn-live]"));
});

await part("A card and the finger on it", async () => {
    const p = await opened(), first = p.card(1);
    await p.beat();
    check("a reading that changes nothing draws nothing", p.card(1) === first);
    p.by[1].states.temperatureInput1 = 17.6;
    p.doc.fire(p.card(1).querySelector("button"), "pointerdown");
    await p.beat();
    check("nor is anything drawn while a button is held down (F-191)", p.card(1) === first);
    p.doc.fire(p.card(1).querySelector("button"), "pointerup");
    await p.pass(2000);
    await p.beat();
    check("let go, the new reading is drawn", /17\.6° At radiator/.test(p.card(1).words));
    p.doc.fire(p.card(1).querySelector("button"), "pointerdown");
    p.doc.fire(p.card(1).querySelector("button"), "pointerup");
    await p.pass(1000);
    Object.assign(p.by[3].states, HOT);
    await p.beat();
    checkEq("one that begins to heat while a finger is at work stays where it is", [p.cards(), /^Study Heating/.test(p.card(3).words)], [[2, 1, 4, 3], true]);
    await p.wait(12000);
    checkEq("and goes to the front when the finger has been away for ten seconds", p.cards(), [2, 3, 1, 4]);
});

await part("What every drawing does", async () => {
    const p = await opened(), did = [], A = p.win.DashAction, U = p.win.DashUI;
    for (const [on, name] of [[A, "tick"], [U, "draw"], [A, "repaint"]]) { const own = on[name]; on[name] = (...a) => { did.push(name); return own(...a); }; }
    await p.beat();
    checkEq("the presses are judged by the new readings first, and one on its way is put back last", [did[0], did.at(-1), did.filter(n => n !== "draw").length, did.includes("draw")], ["tick", "repaint", 2, true]);
    p.hide(true);
    p.by[1].states.temperatureInput1 = 12.3;
    did.length = 0;
    await p.beat();
    await p.pass(20 * SEC);
    checkEq("nothing is drawn while nobody looks", [did, /12\.3°/.test(p.card(1).words)], [[], false]);
    p.hide(false);
    await p.pass(1100);
    check("and within a second of being shown again it is", /12\.3° At radiator/.test(p.card(1).words), p.card(1).words);
});

await part("Minus and plus", async () => {
    // Turned down to 12 for now, while its timetable says 17: plus asks for 18, not for 13 (F-127).
    const low = HOUSE(); Object.assign(low[2].states, { setpointHeat: 12, temperatureInput1: 15.2 });
    const p = await opened(low), plus = p.card(3).querySelectorAll("button")[1];
    checkIs("a card that is turned down for now says so, and shows what it is meant to be", p.card(3).words.replace(/^.*radiator , \S+ /, ""),
        "17° Meant to be For an hour 17° Then 16° at 9:30pm. Turned down to 12° for now.");
    await p.press(plus);
    await p.pass(1500);
    checkEq("one press, one degree from what is meant, sent once", p.sent(), ["setHeatSetpoint 3 18"]);
    // Changed at the radiator itself: only the heating controller knows until when that holds.
    const q = await opened(HOUSE(), { controller: { holds: [{ id: 1, until: (NOW + 45 * MIN) / 1000 }] } });
    checkIs("a change made by hand, and when it ends", q.card(1).words.replace(/^.*radiator , \S+ /, ""), "17° Set by hand For an hour 17° Held until 12:45pm, then 17°.");
    q.controller.holds = [];
    await q.wait(18000);
    checkIs("and when the controller has let it go, the timetable has it again", q.card(1).words.replace(/^.*radiator , \S+ /, ""), "17° Meant to be For an hour 17° Then 16° at 9:30pm.");
});

await part("A Boost", async () => {
    const p = await opened();
    const boost = () => p.one("#s-boost").words;
    checkEq("two lengths to choose from, neither chosen and nothing to cancel (F-135)", [p.all("#s-boost button").map(b => b.words), p.blue()], [["1 hour", "2 hours"], []]);
    check("and what stops one, under them", /1 hour 2 hours Stops only for an open window or outside door, or if you are away\.$/.test(boost()), boost());
    p.controller.rooms = [{ id: 1, room: "Hall", target: 22, requested: 22, held: "" }, { id: 2, room: "Kitchen", target: 22, requested: 22, held: "" }];
    p.house.gateAny = () => new Promise(r => { p.let = r; });
    await p.press(p.button("1 hour"));
    checkEq("on its way it is red, and it alone", [p.red(), p.button("1 hour").getAttribute("aria-busy")], [["1 hour"], "true"]);
    check("the row says so in words", /^Boost Starting/.test(boost()), boost());
    await p.press(p.button("2 hours"));
    await p.press(p.button("1 hour"));
    checkEq("a second press while the first is on its way sends nothing", [p.commands.filter(c => c[0] === "gateAny").length, p.sent()], [1, []]);
    checkEq("the control PIN is asked for every radiator, the floor's too", [p.commands[0][0], [...p.commands[0][1]].sort()], ["gateAny", [1, 2, 3, 4, 5]]);
    p.by[1].states.setpointHeat = 22;
    p.let();
    await p.pass(1000);
    await p.beat();
    checkEq("the controller says that it runs: blue, and no longer red", [p.sent(), p.blue(), p.red()], [["startTimedBoost1h"], ["1 hour"], []]);
    checkEq("until when, and how long that is", p.text("#s-boost .d-state"), "Until 1pm, 1 hour left");
    check("which rooms have it, and which has not taken it yet", /At 22°: Hall\./.test(boost()) && /Kitchen: /.test(boost()), boost());
    checkIs("the page's own answer says it", p.text("#ans-title"), "Boost is on until 1pm.");
    await p.wait(10 * MIN);
    checkEq("the time left moves on by itself", p.text("#s-boost .d-state"), "Until 1pm, 50 minutes left");
    Object.assign(p.controller.rooms[1], { target: 18.8, requested: 18.8 });
    p.by[2].states.setpointHeat = 18.8;
    await p.wait(15 * SEC);
    check("rooms with a figure each: which are on boost, without one", /On boost: Hall and Kitchen\./.test(boost()), boost());
    delete p.house.gateAny;
    await p.press(p.button("Cancel the boost"));
    await p.pass(500);
    await p.beat();
    checkEq("cancelled: nothing is chosen, and there is nothing to cancel", [p.sent().slice(-1), p.blue(), p.all("#s-boost button").map(b => b.words)], [["cancelTimedBoost"], [], ["1 hour", "2 hours"]]);
    checkEq("a press goes though the page is left at once, and the questions after it do not have to (F-129)", p.kept, ["startTimedBoost1h", "cancelTimedBoost"]);
});

await part("Every button of the page's own sends its own action", async () => {
    const p = await opened(), press = async words => { await p.press(p.button(words)); await p.pass(1200); await p.beat(); return [p.sent().at(-1), p.blue()]; };
    checkEq("two hours", await press("2 hours"), ["startTimedBoost2h", ["2 hours"]]);
    checkEq("one hour instead", await press("1 hour"), ["startTimedBoost1h", ["1 hour"]]);
    checkEq("the bypass beside it", await press("24 hours"), ["forceHeatingOn24h", ["24 hours", "1 hour"]]);
    checkEq("each cancelled by itself", [await press("Cancel the boost"), await press("Cancel the bypass")], [["cancelTimedBoost", ["24 hours"]], ["cancelForcedHeating", []]]);
    checkEq("and the log", (await press("Write status to the log"))[0], "showSummerStatus");
});

await part("A Boost asked for while one runs", async () => {
    const p = await opened(HOUSE(), { controller: { hours: 1, ends: NOW + 20 * MIN, obeys: false } });
    checkEq("one hour of it, with twenty minutes left", [p.blue(), p.text("#s-boost .d-state")], [["1 hour"], "Until 12:20pm, 20 minutes left"]);
    await p.press(p.button("1 hour"));
    await p.pass(5000);
    await p.beat();
    checkEq("the one that runs already is not taken for the new one", [p.sent(), p.red()], [["startTimedBoost1h"], ["1 hour"]]);
    Object.assign(p.controller, { ends: p.clock.now() + HOUR });
    await p.pass(1100);
    await p.beat();
    checkEq("red until the controller has begun it anew", [p.red(), p.text("#s-boost .d-state")], [[], "Until 1pm, 1 hour left"]);
});

await part("What a press came to, in the card that was pressed", async () => {
    const note = async (o, words = "1 hour") => { const p = await opened(HOUSE(), o); await p.press(p.button(words)); await p.pass(200); await p.beat(); return [p.text("#s-boost .d-note"), p.red(), p.sent()]; };
    checkEq("the heating controller is not running", await note({ controller: { refuses: 503 } }), ["The heating controller is not running, so nothing was sent.", [], ["startTimedBoost1h"]]);
    checkEq("nor is an answer without a word in it", (await note({ controller: { refuses: { ok: false } } }))[0], "No answer from the house, so it may not have been done.");
    checkEq("no answer is not a refusal", await note({ controller: { refuses: new TypeError("Failed to fetch") } }), ["No answer from the house, so it may not have been done.", [], ["startTimedBoost1h"]]);
    checkEq("a wrong PIN sends nothing", await note({ house: { gateAny: () => { throw new Error("Incorrect PIN"); } } }), ["Not sent: wrong PIN", [], []]);
    const p = await opened(HOUSE(), { controller: { obeys: false } });
    await p.press(p.button("2 hours"));
    const before = p.asks("evoHomeStatus");
    await p.pass(5000);
    checkEq("sent, and the controller does not show it: red until it does, and it is asked each second", [p.red(), p.asks("evoHomeStatus") - before >= 4], [["2 hours"], true]);
    await p.pass(12000);
    await p.beat();
    checkEq("after a quarter of a minute the page says that instead", [p.text("#s-boost .d-note"), p.red(), p.blue()], ["It was sent, but the heating controller does not show it yet.", [], []]);
});

await part("How often the heating controller is asked", async () => {
    const p = await opened();
    checkIs("once when the page opens", p.asks("evoHomeStatus"), 1);
    await p.pass(14 * SEC);
    checkIs("not each three seconds, only for its clock", p.asks("evoHomeStatus"), 1);
    await p.pass(47 * SEC);
    checkIs("each fifteen seconds", p.asks("evoHomeStatus"), 5);
    p.hide(true);
    await p.pass(60 * SEC);
    const away = p.asks("evoHomeStatus");
    check("not while nobody looks", away <= 5, away);
    p.hide(false);
    await p.pass(100);
    check("and at once when the page is shown again", p.asks("evoHomeStatus") === away + 1, p.asks("evoHomeStatus") - away);
    p.controller.instead = 503;
    p.controller.ends = 0;
    await p.wait(30 * SEC);
    checkIs("a missed answer or two change nothing", p.text("#s-boost .d-state"), "The chosen rooms to 22° for");
    await p.wait(30 * SEC);
    checkEq("after forty seconds it cannot tell, and either may be cancelled", [p.text("#s-boost .d-state"), p.all("#s-boost button").map(b => b.words)], ["Cannot tell if a boost is running.", ["1 hour", "2 hours", "Cancel the boost"]]);
});

await part("The summer shut-off", async () => {
    const summer = HOUSE();
    for (const d of summer.slice(0, 4)) Object.assign(d.states, { setpointHeat: 5, hvacHeaterIsOn: false, heatDemand: 0, zoneMode: "temporary_override", zoneOverrideUntil: "2026-12-30 00:00:00" });
    const p = await opened(summer);
    checkIs("it is the answer", p.text("#ans-title"), "The heating is off for the summer.");
    checkEq("its bypass comes first, and is not in the fold as well", [shows(p)[0], p.text("#s-first h2"), p.all('[data-pick="bypass"]').length], ["first", "Summer shut-off", 1]);
    await p.press(p.button("24 hours"));
    await p.pass(300);
    await p.beat();
    checkIs("bypassed: no longer called off, though the valves have not been told yet", p.text("#ans-title"), "No radiators are heating.");
    for (const d of summer.slice(0, 4)) Object.assign(d.states, { setpointHeat: 17, zoneMode: "follow_schedule", zoneOverrideUntil: "" });
    await p.beat();
    checkEq("bypassed: still first, in blue, with its end and a way to cancel it", [p.sent(), p.text("#s-first .d-state"), p.blue(), p.has('#s-first [data-pick="unpass"]')],
        [["forceHeatingOn24h"], "Bypassed until noon tomorrow, 24 hours left", ["24 hours"], true]);
    await p.press(p.button("Cancel the bypass"));
    await p.pass(300);
    await p.beat();
    checkEq("cancelled: back in the fold", [p.sent().slice(-1), p.one("#s-first").hidden, p.has('#s-more [data-pick="bypass"]')], [["cancelForcedHeating"], true, true]);
});

await part("What the controller says of its own settings (EvoHomeControl 1.36.0)", async () => {
    const secs = ms => ms / 1000, house = HOUSE();
    house[0].states.setpointHeat = house[2].states.setpointHeat = 12;           // the Hall, held by its sliding door, and the Study, warm enough
    const says = { checkedAt: secs(NOW - MIN), weatherOffset: -2,
                   reasons: [{ id: 1, why: "sliding door", temp: 12, rule: "sliding door", firm: true }, { id: 2, why: "", temp: 19, rule: "" }, { id: 3, why: "warm", temp: 12, rule: "" }],
                   boostFor: [{ id: 2, room: "Kitchen", temp: 22 }, { id: 3, room: "Study", temp: 22 }],
                   summer: { enabled: true, now: false, first: [6, 1], back: [10, 9] },
                   floor: { id: 5, temp: 14, from: secs(NOW + 18 * HOUR), until: secs(NOW + 22 * HOUR), on: false, waits: false } };
    house.find(d => d.id === 5).hvacMode = "Off";
    const p = await opened(house, { controller: { says } });
    checkEq("the boost names its rooms, to the eye and to the ear", [p.text("#s-boost .d-state"), p.one("#s-boost [role=group]").getAttribute("aria-label")], ["Kitchen and Study to 22° for", "Boost. Kitchen and Study to 22° for"]);
    check("a room held by its door says so, and has no buttons", /Not heating .*12° Held at While the sliding door is shut\. A change by hand would not hold\.$/.test(p.card(1).words) && !p.card(1).querySelectorAll("button").length, p.card(1).words);
    check("the changes to come leave it out, and say whose figures they are", !/Hall/.test(p.text("#s-next ul")) && /The figures are the timetable's\. The heating aims 2° lower while it is mild outside\.$/.test(p.text("#s-next")), p.text("#s-next"));
    check("the floor says when it comes on", /Off .*14° From 6am Comes on at 6am tomorrow, until 10am or until the window opens\. Floor temperature, not counted/.test(p.card(5).words), p.card(5).words);
    checkEq("nothing is shut off, so there is no button to bypass it, and the fold is not named for it", [p.has('[data-pick="bypass"]'), p.text("#s-more summary"), /The heating is not shut off\. The summer shut-off runs from 1 June until 9 October, when the heating comes back on\./.test(p.text("#s-more"))], [false, "Status and more", true]);
    const boostButtons = () => p.all("#s-boost button").length;
    checkIs("and the boost has its buttons", boostButtons(), 2);
    // Its season: every radiator held at 8, which is what the controller says of each of them.
    [1, 2, 3, 4].forEach(id => { p.by[id].states.setpointHeat = 8; });
    p.controller.says = { ...says, morning: null, floor: null, reasons: [1, 2, 3, 4].map(id => ({ id, why: "summer", temp: 8, rule: "summer", firm: true })),
                          summer: { ...says.summer, now: true, on: secs(NOW + 40 * 24 * HOUR) } };
    await p.wait(18000);
    checkEq("in its season the button is back, before everything else", [p.has('#s-first [data-pick="bypass"]'), p.text("#ans-title"), p.text("#s-more summary")], [true, "The heating is off for the summer.", "Status and more"]);
    check("each radiator says why, and none has buttons that would do nothing", [1, 2, 3, 4].every(id => /8° Held at Off for the summer until 31 January 2027\./.test(p.card(id).words) && !p.card(id).querySelectorAll("button").length), p.card(1).words);
    checkEq("nor has the boost, which says what to do first", [boostButtons(), p.text("#s-boost .d-state")], [0, "The heating is off for the summer, so a boost does nothing. Bypass the shut-off first."]);
    check("and no change is announced", !p.text("#s-next"), p.text("#s-next"));
    p.controller.says = { ...says, summer: { ...says.summer, enabled: false } };
    await p.wait(18000);
    check("switched off for good", /The summer shut-off is switched off, so the timetable runs all year\./.test(p.text("#s-more")) && !p.has('[data-pick="bypass"]'), p.text("#s-more"));
    p.controller.says = {};
    await p.wait(18000);
    check("a controller put back to an older version: the page as it was", p.text("#s-boost .d-state") === "The chosen rooms to 22° for" && p.has('[data-pick="bypass"]') && /17° Meant to be/.test(p.card(1).words), p.card(1).words);
});

await part("The status in the log", async () => {
    const p = await opened();
    await p.press(p.button("Write status to the log"));
    await p.pass(200);
    await p.beat();
    checkEq("it is asked for once, and the row says that it is there", [p.sent(), p.one('[data-dsh-act-key="heating:log"]').querySelector(".d-state").words], [["showSummerStatus"], "Written to Indigo's event log."]);
});

await part("A fold stays as it was left", async () => {
    const many = week([[780, 18], [810, 19], [840, 20], [870, 19], [900, 18], [930, 17], [960, 18], [990, 19], [1020, 20], [1050, 19], [1080, 18], [1290, 16]]);
    const devices = HOUSE(); devices[0].states.timetableData = many;
    const p = await opened(devices);
    await p.open("#s-more details");
    checkEq("a long list of changes shows the first eight, the rest one press away", [p.all("#s-next .d-card > ul > li").length, p.text("#s-next summary")], [8, "4 more"]);
    await p.open("#s-next details");
    devices[0].states.temperatureInput1 = 15.1;
    p.about.controller.bypass = NOW + HOUR;
    await p.wait(18000);
    check("open through every new reading", p.one("#s-more details").hasAttribute("open") && p.one("#s-next details").hasAttribute("open"));
    await p.open("#s-more details");
    devices[0].states.temperatureInput1 = 19.9;
    await p.beat();
    check("and shut again when it was shut", !p.one("#s-more details").hasAttribute("open"));
});

await part("A radiator that is added or moved shows without a reload (F-014)", async () => {
    const devices = HOUSE(), p = await opened(devices);
    let mark = "one";
    p.win.DashGate.rooms = () => mark;
    await p.wait(9000);
    checkIs("while the list has not changed it is read once", p.asks("rooms.json"), 1);
    devices.push(radiator(6, "Porch Radiator", 15, 17));
    mark = "two";
    await p.beat();
    checkEq("changed: read again at the next reading, and if the old file is still there, not each three seconds", [p.asks("rooms.json"), p.cards()], [2, [2, 1, 4, 3]]);
    await p.wait(15000);
    checkIs("not yet again", p.asks("rooms.json"), 2);
    const next = ROOMS(); next.sig = "two"; next.rooms.Porch = { radiators: [6] };
    p.about.rooms = next;
    await p.wait(18000);
    checkEq("half a minute later it is, and the new one is drawn", [p.asks("rooms.json"), p.cards()], [3, [2, 1, 4, 6, 3]]);
    await p.wait(60000);
    checkIs("and then it is left alone", p.asks("rooms.json"), 3);
    p.about.rooms = 503;
    mark = "three";
    await p.wait(6000);
    checkEq("a list that cannot be read takes no radiator away", p.cards(), [2, 1, 4, 6, 3]);
});

await part("When the readings stop", async () => {
    const p = await opened();
    await p.wait(3000);
    await p.pass(35 * SEC);
    checkEq("after half a minute the page no longer says how it is", p.says(), ["Cannot tell: the readings have stopped.", "What is below was read at noon."]);
    checkIs("and what it did read stays", p.cards().length, 4);
    await p.beat();
    await p.pass(5000);
    checkIs("the next reading puts it right", p.text("#ans-title"), "One radiator is heating, in the Kitchen.");
    await p.wait(3000);
    p.hide(true);
    await p.pass(10 * MIN);
    p.hide(false);
    await p.pass(5000);
    checkIs("a page that nobody looked at for ten minutes has half a minute to ask first", p.text("#ans-title"), "One radiator is heating, in the Kitchen.");
});

await part("A list kept from before", async () => {
    const p = await openHeating();
    const kept = HOUSE(); kept.kept = true; kept.readAt = NOW - 2 * HOUR;
    for (const d of kept.slice(0, 4)) d.states.temperatureSeenEpoch = (NOW - 4 * HOUR) / 1000;        // two hours old then, four by now
    p._draw(kept);
    await p.pass(50);
    checkEq("its readings are judged as they were when it was read, not called old", [p.says()[0], /Last measured/.test(p.text("#s-rads"))], ["One radiator is heating, in the Kitchen.", false]);
});

await part("Other houses", async () => {
    const one = { ...radiator(1, "Hall Thermostat", 19, 20, { ...HOT }), name: "Hall Thermostat" };
    delete one.states.timetableData;
    const p = await opened([one], { rooms: 404, config: { heatingControls: false, notRoomTemp: [] } });
    checkEq("one thermostat and no controller: one card, and nothing about a boost, a list or an average", [p.says(), shows(p), p.cards()],
        [["The heating is running.", "It is 19.0° at the radiator."], ["rads"], [1]]);
    checkIs("the heading is about one thing", p.text("#s-rads h2"), "Radiator");
    check("no word of an average or of a change for an hour", !/averages|an hour/.test(p.text("#heating")), p.text("#heating"));
    check("it has the width to itself", p.one("#heating").classList.contains("h-one"));
    checkIs("the controller is not asked for", p.asks("evoHomeStatus"), 0);
    const none = await opened([air(11, "Hall Temperature Sensor", 18)], { rooms: { rooms: {} } });
    check("none at all: it says so, and where they are chosen", none.has('#s-first a[href="settings.html"]') && none.cards().length === 0, none.says().join(" | "));
    checkIs("and they are not there for a guest to choose", (await opened([], { rooms: { rooms: {} }, config: { guestToken: "g" } })).has('a[href="settings.html"]'), false);
    const guest = await opened(HOUSE(), { config: { guestToken: "g" } });
    checkEq("a guest sees every card, and no Boost, bypass or log to press", [guest.cards().length, shows(guest), guest.all("[data-pick]").length, guest.asks("evoHomeStatus")], [4, ["rads", "next", "floor", "more"], 0, 0]);
    check("nor a word of a boost that they cannot start", !/boost/i.test(guest.text("#heating")) && /At radiator is/.test(guest.text("#s-more")), guest.text("#s-more"));
    const f = v => Math.round(v * 1.8 + 32), us = HOUSE().slice(0, 4);
    us.forEach(d => { const s = d.states; s.temperatureInput1 = f(s.temperatureInput1); s.setpointHeat = f(s.setpointHeat); s["setpointHeat.ui"] = s.setpointHeat + " °F"; s.timetableData = week(DAY.map(([m, t]) => [m, f(t)])); });
    const q = await opened(us, { rooms: 404 });
    check("a house in Fahrenheit has its own figures, and no unit of ours", /63° Meant to be/.test(q.card(1).words) && !/°C/.test(q.text("#heating")), q.card(1).words);
    await q.press(q.card(1).querySelectorAll("button")[1]);
    await q.pass(1500);
    checkEq("and one press is one of its degrees", q.sent(), ["setHeatSetpoint 1 64"]);
});

// ── a radiator's own page ───────────────────────────────────────────────────
const own = async (id, o = {}) => { const p = await openHeating(o.devices || HOUSE(), { search: "?zone=" + id, history: b => history(b), ...o }); await p.beat(); await p.libraryComes(); await p.beat(); return p; };

await part("A radiator's own page", async () => {
    const p = await own(2);
    checkEq("the answer is about this one", p.says(), ["The Kitchen radiator is heating.", "It is 19.6° in the room, and it is meant to be 19°."]);
    checkIs("and so is the title of the window", p.doc.title, "Kitchen · Heating · Dashboards");
    checkEq("the way back", p.one(".d-over a").getAttribute("href"), "heating.html");
    checkEq("every radiator is one press away, the floor's too, this one marked", p.all("#z-others a").map(a => a.getAttribute("href").slice(-1) + " " + a.words + (a.getAttribute("aria-current") ? " now" : "")),
        ["5 Bathroom Floor", "1 Hall", "2 Kitchen now", "4 Loft", "3 Study"]);
    check("its card, with how hard it heats", /^Kitchen Heating, 60% 19\.6° In the room/.test(p.card(2).words), p.card(2).words);
    checkEq("today's timetable, the step it is in first", p.text("#z-plan"), "Timetable Every day Since 3am 19° 1pm 21° 9:30pm 16°");
    checkEq("what its device last sent", p.text("#z-about"), "Readings Temperature measured 9 minutes ago, at 11:51am Valve set to 19° Valve battery 80%");
    checkEq("the history that is asked for", p.asked.find(a => a[0] === "historyQuery"), ["historyQuery", { action: "heating", deviceId: 2, hours: 24 }]);
    const sentence = "It was between 16.0° and 21.0° at the radiator in the last 24 hours. It was heating for 6 hours of that time. Its valve has been set to 16° since 6am.";
    checkEq("the chart in one sentence, under it and as its name (F-206)", [p.text("#heat-summary"), p.one("#heat-chart").getAttribute("aria-label")], [sentence, sentence]);
    checkEq("the lines that are drawn", p.drawn.at(-1).data.datasets.map(d => d.label), ["At the radiator", "Set to", "Asked for"]);
    checkEq("when it heated, a block for each stretch of it", p.all("#heat-call i").map(i => i.getAttribute("title")),
        ["noon to 6pm on 21 December: not heating", "6pm on 21 December to midnight on 22 December: heating", "midnight to noon on 22 December: not heating"]);
    checkEq("what changed, always there to read", p.all("#heat-events > *").map(e => e.words), ["Today", "6am Set to 16°. Its timetable says 19°."]);
    const asks = p.asks("historyQuery");
    await p.wait(62000);
    checkIs("asked for again each minute", p.asks("historyQuery"), asks + 1);
    checkEq("the main page's own parts are not on it", ["s-boost", "s-rads"].map(id => p.has("#" + id)), [false, false]);
});

await part("How far back, and the outside", async () => {
    const p = await own(2), spoken = () => p.all('[aria-live="polite"], [role="status"]').map(e => e.words).filter(Boolean).join(" ");
    checkEq("a day is chosen when it opens", p.blue(), ["24 hours"]);
    await p.wait(62000);
    checkIs("nothing is read out for a reading of its own", spoken(), "");
    await p.press(p.button("6 hours"));
    checkEq("a press asks for the other span at once", [p.blue(), p.asked.at(-1)[1].hours], [["6 hours"], 6]);
    await p.pass(300);
    check("and what came of it is read out, once", /^It was between .* in the last six hours\./.test(spoken()), spoken());
    await p.press(p.button("Outside temperature"));
    await p.pass(300);
    checkEq("the outside is a line of its own, asked for the same hours", [p.asked.at(-1)[1], p.drawn.at(-1).data.datasets.map(d => d.label).includes("Outside"), p.one("#heat-outside").getAttribute("aria-pressed")],
        [{ action: "heating", deviceId: 20, hours: 6 }, true, "true"]);
    p.about.history = b => b.deviceId === 20 ? 503 : history(b);
    await p.wait(62000);
    check("one that cannot be read is said, and the radiator's own line stays", /The outside temperature cannot be read just now\./.test(p.text("#heat-status")) && !p.drawn.at(-1).data.datasets.some(d => d.label === "Outside"), p.text("#heat-status"));
    await p.press(p.button("Outside temperature"));
    await p.pass(300);
    check("and it can be taken away again", p.one("#heat-outside").getAttribute("aria-pressed") === "false" && !/outside/.test(p.text("#heat-status")));
    const q = await own(2, { devices: HOUSE().filter(d => d.id !== 20) });
    check("a house with nothing outside is not asked about it", q.one("#heat-outside").hidden);
});

await part("A slow answer, and a press before it", async () => {
    const p = await own(2), answers = [];
    p.about.history = b => new Promise(go => answers.push([b, more => go(history(b, more))]));
    await p.press(p.button("Outside temperature"));
    await p.press(p.button("6 hours"));
    checkEq("both are on their way", answers.map(([b]) => [b.deviceId, b.hours]), [[2, 24], [2, 6]]);
    answers[0][1]();
    await p.pass(100);
    checkEq("the day's comes, and is not wanted any more: not drawn, and no more is asked for it", [/24 hours/.test(p.text("#heat-summary")), answers.length, p.text("#heat-status")], [true, 2, "Reading what was recorded…"]);
    answers[1][1]();
    await p.pass(100);
    answers[2][1]();
    await p.pass(100);
    checkEq("the six hours' is, with the outside of the same hours", [answers[2][0], /in the last six hours\./.test(p.text("#heat-summary")), p.drawn.at(-1).data.datasets.some(d => d.label === "Outside")], [{ action: "heating", deviceId: 20, hours: 6 }, true, true]);
    await p.press(p.button("7 days"));
    answers[3][1]();
    await p.pass(100);
    await p.press(p.button("6 hours"));
    answers[5][1]();
    await p.pass(100);
    answers[6][1]();
    await p.pass(100);
    answers[4][1]();
    await p.pass(100);
    checkEq("nor is a week drawn whose outside came too late", [answers.map(([b]) => b.deviceId + " " + b.hours).slice(3), /in the last six hours\./.test(p.text("#heat-summary"))], [["2 168", "20 168", "2 6", "20 6"], true]);
});

await part("Why it changed, beside its timetable", async () => {
    // The controller says "Schedule step" of every change that has no other reason, a hold's end too.
    const end = NOW / 1000, at = h => end - (12 - h) * 3600, step = (t, target, reason) => ({ t, target, reason });
    const items = [step(at(-2.5) + 60, 16, "Schedule step up"), step(at(3) + 60, 19, "Schedule step up"), step(at(4), 14, "Overheat +1.6degC above target"), step(at(5), 19, "Schedule step up"), step(at(7), 18, "Schedule step down")];
    const p = await own(2, { history: b => history(b, { decisions: { items }, series: { setpointheat: [{ t: end - 90000, v: 12 }, ...items.map(e => ({ t: e.t + 30, v: e.target }))] } }) });
    checkEq("a step is one only where the timetable has it, and goes the way it went there", p.all("#heat-events > *").map(e => e.words),
        ["Today", "7am Set to 18°. Its timetable says 19°. 5am Set to 19°. Back to its timetable. 4am Set to 14°. 1.6 degrees over its target. 3:01am Set to 19°. Its timetable went up.",
            "Yesterday", "9:31pm Set to 16°. Its timetable went down."]);
    const early = await openHeating(HOUSE(), { search: "?zone=2", history: b => history(b) });
    await early.pass(100);
    check("before the radiator is known, the controller's word", /Its timetable went down\.$/.test(early.text("#heat-events")), early.text("#heat-events"));
    await early.beat();
    check("and once it is, its timetable's", /Its timetable says 19°\.$/.test(early.text("#heat-events")), early.text("#heat-events"));
});

await part("The house's own clock (F-198)", async () => {
    // Read from London, of a house in New York: 5 hours behind.
    const p = await own(2, { config: { serverTz: "America/New_York" } });
    checkEq("when it changed, and since when its valve has been set to that", p.all("#heat-events > *").map(e => e.words), ["Today", "1am Set to 16°. Back to its timetable."]);
    check("in the sentence too", /set to 16° since 1am\./.test(p.text("#heat-summary")), p.text("#heat-summary"));
    checkIs("and in the line that says which hours these are", p.text("#heat-status"), "From 7am on 21 December to 7am on 22 December.");
    const ticks = o => { const axis = {}; o.options.scales.x.afterBuildTicks(axis); return axis.ticks.map(t => o.options.scales.x.ticks.callback(t.value)); };
    checkEq("the chart's scale stands on its hours, said as everywhere else", ticks(p.drawn.at(-1)), ["noon", "6pm", "midnight", "6am"]);
});

await part("A phone whose clock is a day behind", async () => {
    const p = await own(2, { at: NOW - 86400000 });
    checkEq("what changed is told by the house's days all the same", p.all("#heat-events > *").map(e => e.words), ["Today", "6am Set to 16°. Its timetable says 19°."]);
});

await part("When the history or the chart does not come", async () => {
    const p = await openHeating(HOUSE(), { search: "?zone=1", history: 503 });
    await p.beat();
    checkIs("no history: said, and asked for again", p.text("#heat-status"), "The history cannot be read just now. It is asked for again each minute.");
    checkIs("the card is there all the same", /^Hall Warm enough/.test(p.card(1).words), true);
    p.about.history = b => history(b);
    await p.wait(62000);
    checkEq("then it comes", [/^It was between/.test(p.text("#heat-summary")), p.one("#z-changed").hidden], [true, false]);
    checkIs("the chart library is asked for once at a time", p.library().length, 1);
    await p.libraryComes(false);
    check("it does not come: the sentence and the changes stand without it, and it is said", /The chart itself cannot be drawn just now\./.test(p.text("#heat-status")) && p.text("#heat-summary") !== "", p.text("#heat-status"));
    await p.wait(62000);
    checkIs("and it is asked for again", p.library().length, 2);
    await p.libraryComes();
    check("drawn as soon as it is here", p.drawn.length > 0 && !/cannot be drawn/.test(p.text("#heat-status")));
    p.about.history = 503;
    await p.wait(62000);
    checkIs("a later reading that fails keeps the picture, and says that it is the last", p.text("#heat-status"),
        "The history cannot be read just now. What is drawn is the last that came. It is asked for again each minute.");
});

await part("A history that is not whole, and what the chart says when it is touched", async () => {
    const end = NOW / 1000, own2 = more => own(2, { history: b => history(b, more) });
    let p = await own2({ reasons: false });
    checkEq("no record of reasons: the changes are the thermostat's own", [p.text("#heat-reason-status"), p.all("#heat-events li").map(l => l.words), p.drawn.at(-1).data.datasets.length],
        ["The reasons are not recorded here, so these are the changes the thermostat reports.", ["6am The thermostat reports 16°."], 2]);
    p = await own2({ reasons: false, series: { setpointsource: [{ t: end - 6 * 3600 + 30, v: "manual" }] } });
    checkEq("but who made it may be", p.all("#heat-events li").map(l => l.words), ["6am The thermostat reports 16°. Changed by hand."]);
    p = await own2({ truncated: true, decisions: { ambiguous: true, truncated: true } });
    check("there is more than can be shown: said", p.text("#heat-status").endsWith(" There is more than can be shown, so part of this time is missing."), p.text("#heat-status"));
    checkIs("and why some reasons are not there", p.text("#heat-reason-status"), "Each dot on the chart is a change the heating controller asked for. Some reasons fell in the hour the clocks went back, and cannot be placed on the chart. The record of reasons is not complete.");
    p = await own2({ series: { setpointheat: [{ t: end - 90000, v: 19 }] }, decisions: { items: [] } });
    checkEq("nothing changed", [p.text("#heat-events"), p.one("#heat-reason-status").hidden], ["Nothing changed in this time.", true]);
    p = await own2({ decisions: { items: [{ t: end - 5 * 86400, target: 19 }, { t: end - 86400, target: 18, reason: "Schedule step up" }] } });
    await p.press(p.button("7 days"));
    await p.pass(100);
    checkEq("a week of them, by day, and one without a reason", p.all("#heat-events > *").map(e => e.words),
        ["Yesterday", "noon 18° was asked for. Its timetable says 19°. The thermostat reported no change.", "Sunday 20 December", "6pm The thermostat reports 16°.", "Thursday 17 December", "noon 19° was asked for. The thermostat reported no change."]);
    const o = p.drawn.at(-1).options, tip = o.plugins.tooltip.callbacks, x = o.scales.x, axis = {};
    checkEq("a reading that is touched, and a request", [tip.title([{ parsed: { x: end - 6 * 3600 } }]), tip.title([]), tip.label({ raw: {}, dataset: { label: "At the radiator" }, parsed: { y: 17.44 } }), tip.label({ raw: { reason: "Schedule step down" }, parsed: { x: end - 6 * 3600, y: 16 } })],
        ["6am on 22 December", "", "At the radiator: 17.4°", "16° asked for: Its timetable says 19°"]);
    x.afterBuildTicks(axis);
    checkEq("a week's scale has its days, and degrees have one figure at most", [axis.ticks.map(t => x.ticks.callback(t.value)).slice(0, 2), [17, 17.5, 16.999999].map(o.scales.y.ticks.callback)], [["Wed 16", "Thu 17"], ["17°", "17.5°", "17°"]]);
    const strip = () => [p.one("#heat-call").style.marginLeft, p.one("#heat-call").style.marginRight];
    checkEq("the strip stands under the chart's own time", strip(), ["40px", "10px"]);
    p.one("#heat-call").style.marginLeft = "";
    o.onResize();
    await p.pass(150);
    checkEq("and does so again when the page is turned", strip(), ["40px", "10px"]);
    const wide = await own(2, { width: 1440 }), hoursOf = () => { const a = {}, s = wide.drawn.at(-1).options.scales.x; s.afterBuildTicks(a); return a.ticks.map(t => s.ticks.callback(t.value)).slice(0, 3); }, day = hoursOf();
    await wide.press(wide.button("6 hours"));
    await wide.pass(100);
    checkEq("a wide page has room for more hours", [day, hoursOf()], [["noon", "3pm", "6pm"], ["6am", "7am", "8am"]]);
    let refuse;
    p = await own(2);
    p.about.history = b => b.hours === 168 ? new Promise((_, no) => { refuse = no; }) : history(b);
    await p.wait(54000);
    await p.press(p.button("7 days"));
    const asks = p.asks("historyQuery");
    await p.wait(9000);
    checkIs("the minute's own question waits for the answer that is still to come", p.asks("historyQuery"), asks);
    await p.press(p.button("24 hours"));
    refuse(new TypeError("Failed to fetch"));
    await p.pass(100);
    check("one that fails when it is no longer wanted is not spoken of", /^From noon on 21 December/.test(p.text("#heat-status")), p.text("#heat-status"));
});

await part("A floor that says when it is switched on, and not when it heats", async () => {
    const at = h => NOW / 1000 - 86400 + h * 3600, kept = [{ t: at(0) - 60, v: 0 }, { t: at(18), v: 1 }, { t: at(21.25), v: 0 }];
    const f = await own(5, { history: b => { const h = history(b, { reasons: false }); delete h.series.hvacheaterison; delete h.series.temperatureseenepoch; h.series.setpointheat = [{ t: at(0) - 60, v: 14 }]; h.series.hvacoperationmode = kept; return h; } });
    check("the sentence", /It was switched on from 6am to 9:15am\.$/.test(f.text("#heat-summary")), f.text("#heat-summary"));
    checkEq("the strip and its key", [f.all("#heat-call i").map(i => i.getAttribute("title").replace(/^.*: /, "")), f.all("#heat-key span").map(s => s.words), f.one("#heat-call").getAttribute("aria-label")], [["off", "on", "off"], ["On", "Off"], "When it was switched on"]);
    checkEq("and each switching is a line of what changed", f.all("#heat-events > *").map(e => e.words), ["Today", "9:15am Switched off. 6am Switched on."]);
    check("what the page says of it does not speak of heating asked for", /^It says when it is switched on, not when it is heating\. This device records a reading only when it changes/.test(f.text("#heat-help")), f.text("#heat-help"));
    // A radiator says both, and goes by its heating: it is switched on all winter.
    const both = await own(2, { history: b => { const h = history(b); h.series.hvacoperationmode = [{ t: at(0) - 60, v: 1 }]; return h; } }), alone = await own(2);
    checkEq("a radiator that says both is shown by its heating", [both, alone].map(p => [p.text("#heat-key"), p.one("#heat-call").getAttribute("aria-label"), p.text("#heat-help"), p.text("#heat-events")]).map(String)[0], [alone].map(p => String([p.text("#heat-key"), p.one("#heat-call").getAttribute("aria-label"), p.text("#heat-help"), p.text("#heat-events")]))[0]);
});

await part("A timetable of one figure", async () => {
    const one = HOUSE(); one.find(d => d.id === 1).states.timetableData = week([[0, 16]]);
    checkIs("it is there all day, and not since then", (await own(1, { devices: one })).text("#z-plan"), "Timetable Every day All day 16°");
});

await part("Other radiators", async () => {
    const floor = await own(5, { history: b => { const h = history(b, { reasons: false }); delete h.series.setpointheat; delete h.series.hvacheaterison; delete h.series.temperatureseenepoch; return h; } });
    checkEq("a floor is called that, everywhere", [floor.says()[0], /At the floor/.test(floor.card(5).words), /at the floor in the last 24 hours\. Whether it was heating is not known\./.test(floor.text("#heat-summary")), floor.drawn.at(-1).data.datasets.map(d => d.label)],
        ["The Bathroom Floor reads 21.0°.", true, true, ["At the floor"]]);
    checkIs("where its setting is not recorded, that is said, and not that nothing changed", floor.text("#heat-events"), "What it was set to is not recorded.");
    const two = HOUSE(); two[2].states.timetableData = JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, d > 4 ? [[480, 20], [1320, 16]] : [[180, 19], [1290, 16]]])));
    const p = await own(3, { devices: two });
    checkEq("days that differ are a press away", [p.text("#z-plan h3"), p.text("#z-plan summary"), p.one("#z-plan details").hasAttribute("open")], ["Monday to Friday", "Saturday and Sunday", false]);
    await p.open("#z-plan details");
    two[2].states.temperatureInput1 = 16.6;
    await p.wait(6000);
    check("and stay open", p.one("#z-plan details").hasAttribute("open"));
    const gone = await own(77);
    checkEq("one that is not there any more", [gone.says(), gone.one("#z-main").hidden, gone.one("#z-side").hidden, gone.all("#z-others a").length], [["That radiator is not here now.", "It may have been renamed or taken out."], true, true, 5]);
    const before = gone.asks("historyQuery");
    await gone.wait(125000);
    checkIs("its history is not asked for any more", gone.asks("historyQuery"), before);
    const away = HOUSE(), there = away.splice(3, 1)[0], back = await own(4, { devices: away });
    checkIs("one that is not there when the page opens", back.says()[0], "That radiator is not here now.");
    away.push(there);
    back.by[4] = there;
    const asks = back.asks("historyQuery");
    await back.wait(3000);
    checkEq("and comes back: its page is there again, and so is its history", [back.says()[0], back.one("#z-main").hidden, back.asks("historyQuery") - asks], ["The Loft radiator is not heating: it is warm enough.", false, 1]);
    const lone = await own(1, { devices: HOUSE().slice(0, 1) });
    checkEq("the only one has no row to choose from", [lone.one("#z-others").hidden, lone.says()[0]], [true, "The Hall radiator is not heating: it is warm enough."]);
    const thirty = Array.from({ length: 30 }, (_, i) => radiator(i + 1, "Room " + (i + 1) + " Radiator", 17, 17)), many = await own(7, { devices: thirty, rooms: 404 });
    checkEq("a great many are one row that moves sideways", [many.has("#z-others .z-many"), many.all("#z-others a").length], [true, 30]);
    const stat = HOUSE().slice(0, 1); stat[0].name = "Hall Thermostat"; stat[0].states.timetableRead = "2026-12-22 03:15"; ["trvStatus", "trvBattery", "heatDemand"].forEach(k => delete stat[0].states[k]); delete stat[0].states.timetableData;
    const t = await own(1, { devices: stat });
    check("a thermostat is not called a radiator, nor a valve", !/radiator|valve/i.test(t.text("#heating")) && /at the thermostat in the last 24 hours\. .* It has been set to 16° since 6am\./.test(t.text("#heat-summary")), t.text("#heating"));
    const read_ = HOUSE(); read_[0].states.timetableRead = "2026-12-22 03:15";
    check("when its timetable was last read", (await own(1, { devices: read_ })).text("#z-plan").endsWith("Read from the heating's own controller at 3:15am."));
    // A guest's device has a way of its own to the history, and no other (dashboard.js).
    const host = await opened(), went = [];
    host.win.HeatingHistory.open(host.one("#heating"), { _guest: true, _guestFetch: async u => { went.push(u); return history(); } }, 1);
    await host.pass(50);
    checkEq("a guest's device asks for it by the guest's own way", [went, host.asks("historyQuery")], [["/guest/history?action=heating&deviceId=1&hours=24"], 0]);
    const silent = HOUSE(); Object.assign(silent[3].states, { trvStatus: "silent", temperatureSeenEpoch: (NOW - 7 * HOUR) / 1000 });
    const q = await own(4, { devices: silent });
    check("one that cannot be heard: that is the answer, with when it last was", /Loft/.test(q.says()[0]) && /5am/.test(q.says().join(" ") + q.text("#z-now")), q.says().join(" ") + " | " + q.card(4).words);
});

await part("When the readings stop, on a radiator's own page", async () => {
    const p = await own(2);
    await p.pass(35 * SEC);
    checkIs("the answer is that it cannot tell", p.text("#ans-title"), "Cannot tell: the readings have stopped.");
    await p.beat();
    await p.pass(5000);
    checkIs("until they come again", p.text("#ans-title"), "The Kitchen radiator is heating.");
});

done();
