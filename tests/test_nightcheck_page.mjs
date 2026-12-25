// Filename:    test_nightcheck_page.mjs
// Description: Night check (nightcheck.html 2.0, 3.110.0), run whole in a
//              made-up house: that it says word for word what Home says of the
//              same readings, what stands under "Do this first" and what each
//              press sends, the windows and doors with their times and their
//              fold, the lights, the second column, the list of what is counted
//              from opening it to a refused save, and what the page says before
//              the first reading and after the last. The words have tests of
//              their own (test_nightcheck_view.mjs, test_doors_view.mjs).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_nightcheck_page.mjs   (exit 0 = pass)

import { check, checkEq as eq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";
import { homePage } from "./lib/home.mjs";
import { relay, sensor, lamp, radiator, stamp, week, MIN, HOUR } from "./lib/controls.mjs";

const NOW = Date.UTC(2026, 11, 22, 21, 0, 0);          // 9pm on a Tuesday
const PHONE = q => /max-width: 699px/.test(q);
const contact = (id, name, open, more = {}) => sensor(id, name, open, { contact: !open, lastSeen: stamp(NOW - 21 * MIN), ...more.states }, { deviceTypeId: "z2mContactSensor", ...more, states: { contact: !open, lastSeen: stamp(NOW - 21 * MIN), ...more.states } });
const lock = (id, name, state, more = {}) => relay(id, name, state === "locked", { lockState: state }, { deviceTypeId: "zwLockType", ...more });
const garage = (id, name, doorState, states = {}) => ({ id, name, class: "indigo.Device", enabled: true, errorState: "", onState: null, deviceTypeId: "garageDoor", states: { doorState, isOpen: doorState !== "closed", ...states } });
const person = (id, name, presence) => ({ id, name: "Presence - " + name + " iPhone", class: "indigo.Device", enabled: true, errorState: "", onState: null, deviceTypeId: "unifiClient", states: { presence } });
const saw = (id, name, at) => ({ id, name, class: "indigo.SensorDevice", enabled: true, errorState: "", onState: false, deviceTypeId: "dahuaDetection", address: "192.0.2.7", states: { lastDetection: "2026-12-22 " + at } });

const ROOMS = { sig: "one", rooms: {
    Hall: { lights: [31], windows: [2] }, Kitchen: { lights: [32, 33], windows: [3, 4], openLoop: [33] }, Study: { lights: [34], windows: [5], radiators: [60] },
    Outside: { doors: [{ label: "Garage", deviceId: 20, openAction: 501, closeAction: 502 }] } } };
const SETUP = { openings: [2, 3, 4, 5], locks: [10], garages: [20] };
const HOUSE = (o = {}) => [
    contact(2, "Front Door Contact Sensor", false), contact(3, "Kitchen Window Contact Sensor", !!o.window), contact(4, "Kitchen Door Contact Sensor", false), contact(5, "Study Window Contact Sensor", false),
    contact(6, "Cupboard Door Contact Sensor", true), sensor(7, "Freezer Alarm", false),
    lock(10, "Front Door Lock", o.lock || "locked"), garage(20, "Garage Door", o.garage || "closed", { lastOpened: stamp(NOW - 80 * MIN), lastClosed: stamp(NOW - (o.garage ? 9 : 1) * HOUR) }),
    lamp(31, "Hall Light", o.lit ? 60 : 0), lamp(32, "Kitchen Light", o.lit ? 80 : 0), relay(33, "Kitchen Fire", true), relay(34, "Study Lamp", !!o.lit),
    person(40, "Sam", "home"), person(41, "Alex", "away"), saw(50, "Drive Person", "18:22:10"), saw(51, "Drive Vehicle", "20:01:05")];
// The day's record: the kitchen window was open from 2:30pm to 3:11pm, the study window yesterday only.
const DAYS = { "2026-12-22": { 2: [[1200, 1201]], 3: [[870, 871], [900, 911]], 4: [[600, 602]] }, "2026-12-21": { 5: [[700, 740]] } };
const record = date => ({ ok: true, date, historyAgeSeconds: 0, builtAt: NOW / 1000 + 5, builtMin: 1260, lanes: [{ key: "openings", devices: Object.entries(DAYS[date] || {}).map(([id, spans]) => ({ id: Number(id), name: "x", spans })) }] });

async function open({ devices = HOUSE(), rooms = ROOMS, night = { ok: true, setup: SETUP, rev: 7 }, save = null, config = {}, more = {}, house = {}, ...rest } = {}) {
    const at = { rooms, night, save, more }, by = Object.fromEntries(devices.map(d => [d.id, d]));
    const does = (id, what) => { p.clock.setTimeout(() => Object.assign(by[id], what), 200); return { success: true }; };
    const p = await openPage("nightcheck.html", { at: NOW, width: 1440, config: { sigenAvailable: false, favourites: [{ type: "door", id: 11, lockId: 10, openAction: 503 }], ...config },
        answer: (what, body) => /rooms\.json$/.test(what) ? at.rooms : what === "nightCheck" ? (typeof at.night === "function" ? at.night() : at.night) : what === "timelineDay" ? record(body.date)
            : what === "saveNightCheck" && at.save ? at.save(body) : what in at.more ? (typeof at.more[what] === "function" ? at.more[what](body) : at.more[what]) : 404,
        house: { getDevice: id => structuredClone(by[id]), getDevices: () => structuredClone(devices), turnOn: id => does(id, { onState: true }), turnOff: id => does(id, { onState: false, brightness: 0 }), ...house }, ...rest });
    return Object.assign(p, { at, by, devices,
        async beat(list = devices) { await p.readings(list); await p.pass(0); return p; },
        async wait(ms) { for (let t = 0; t < ms; t += 3000) { await p.pass(Math.min(3000, ms - t)); await p.beat(); } return p; },
        count: what => p.asked.filter(a => new RegExp(what).test(a[0])).length,
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        shown: () => p.all("#night section:not([hidden])").map(s => s.id.slice(2)),
        heads: () => p.all("#night section:not([hidden]) h2").map(h => h.words),
        rows: id => p.all(`#n-${id} .d-row`).map(r => r.words),
        sent: () => p.commands.filter(c => c[0] !== "gateAny").map(c => c.join(" ")),
        saved: () => p.asked.filter(a => a[0] === "saveNightCheck").map(a => a[1]),
        ticks: () => p.all("#chooser input:checked").map(i => i.dataset.kind + " " + i.value) });
}
const ready = async o => (await open(o)).beat();

/* ── the same words as Home, whatever the house is like ──────────── */
{
    const now = NOW, long = stamp(NOW - 80 * HOUR);
    const quiet = d => { const x = HOUSE(d); Object.assign(x[3].states, { lastSeen: long }); return x; };
    const cases = {
        "all shut": [HOUSE()], "one window open": [HOUSE({ window: true, lit: true })], "a window, the lock and the garage": [HOUSE({ window: true, lock: "unlocked", garage: "open" })],
        "a garage door that is stuck": [HOUSE({ garage: "stuck" })], "a garage door that does not know": [HOUSE({ garage: "unknown" })], "a window not heard from": [quiet()],
        "one not heard from and one open": [quiet({ window: true })], "a chosen window that is gone": [HOUSE().filter(d => d.id !== 5)], "nothing chosen": [HOUSE(), null], "a lock that has jammed": [HOUSE({ lock: "jammed" })] };
    const differ = [];
    for (const [name, [devices, setup = SETUP]] of Object.entries(cases)) {
        const p = await ready({ devices, night: { ok: true, setup, rev: 7 } });
        const home = homePage({ now, config: { sigenAvailable: false } });
        home.ctx.__R = ROOMS; home.ctx.__S = setup;
        home.run("ROOMS = __R; NIGHT_SETUP = __S; NIGHT_READ = true");
        home.draw(structuredClone(devices));
        const its = [home.el("ans-title").textContent, home.el("ans-line").textContent].map(s => s.replace(/\s+/g, " ").trim());
        if (JSON.stringify(its) !== JSON.stringify(p.says())) differ.push([name, its, p.says()]);
        if (!its[0]) differ.push([name, "Home said nothing"]);
    }
    eq("ten houses: the sentence and its line are Home's, word for word", differ, []);
}

/* ── an ordinary evening ─────────────────────────────────────────── */
{
    const p = await open({ devices: HOUSE({ lit: true }) });
    eq("before anything has come: the page's name, and nothing that is not so", [p.text(".d-over"), p.says(), p.shown()], ["Night check", ["", ""], []]);
    await p.pass(2200);
    eq("after two seconds it says what it is doing", p.says(), ["", "Asking the house"]);
    await p.beat();
    eq("all shut", p.says(), ["Everything is shut and locked.", ""]);
    eq("nothing needs doing, so nothing is said to", [p.shown(), p.heads()], [["shut", "lights", "people", "seen", "choice"], ["Windows and doors", "Lights on", "Who is at home", "Last seen by the cameras"]]);
    eq("how many, beside the heading", p.text("#n-shut header .d-dim"), "All 6 shut and locked");
    eq("the lock and the garage first, then every window and door with since when, and when it was heard from", p.rows("shut"),
        ["Front Door Lock Locked", "Garage Door Shut since 8pm", "Front Door Shut since 8:01pm. Heard 21 minutes ago", "Kitchen Window Shut since 3:11pm. Heard 21 minutes ago",
         "Kitchen Door Shut since 10:02am. Heard 21 minutes ago", "Study Window Shut since 12:20pm yesterday. Heard 21 minutes ago"]);
    check("its two sentences are two lines where they have no room side by side, so that a time that comes later moves nothing",
        p.one("#n-shut .d-list").children[2].querySelector(".d-state").textContent === "Shut since 8:01pm.\nHeard\u00a021\u00a0minutes\u00a0ago"
        && /@media \(min-width: 700px\) and \(max-width: 1399px\) \{ #n-shut \.d-state \{ white-space: pre-line; \} \}/.test(read("nightcheck.html")), p.one("#n-shut .d-list").children[2].querySelector(".d-state").textContent);
    // The second sentence is kept whole, so a line that turns does it between the two; a larger text turns at a space, never inside a word.
    check("the line turns between the two, and the first can still turn at its spaces", /\n#n-shut \.d-state \{ text-wrap: wrap; \}\n/.test(read("nightcheck.html"))
        && p.all("#n-shut .d-state").every(x => !/^[^.]*\u00a0/.test(x.textContent)), p.all("#n-shut .d-state").map(x => x.textContent));
    eq("yesterday is asked for once, for the window today says nothing about", p.asked.filter(a => a[0] === "timelineDay").map(a => a[1].date), ["2026-12-22", "2026-12-21"]);
    check("a cupboard that is not counted is nowhere", !p.text("#night").includes("Cupboard"));
    const worn = HOUSE({ lit: true });
    worn[1].states.battery = 9; worn[3].states.battery = 80; worn[6].states.battery = 12;
    await p.beat(worn);
    eq("a battery that is nearly empty is said beside its door, and a good one is not", p.rows("shut").map(r => (/Battery \d+%/.exec(r) || [""])[0]), ["Battery 12%", "", "", "Battery 9%", "", ""]);
    eq("not one of them is a link, a switch or a button", p.all("#n-shut .d-list a, #n-shut .d-list button").length, 0);
    eq("the lights, without the fire, which cannot say whether it is on", p.rows("lights"), ["Hall Light On at 60%", "Kitchen Light On at 80%", "Study Lamp On"]);
    eq("who is at home, in Home's words", p.text("#n-people p"), "Sam is at home, Alex is out.");
    eq("the cameras, newest first, each to its recording", p.all("#n-seen a").map(a => [a.words, a.getAttribute("href")]),
        [["8:01pm Drive: a vehicle", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=20:01:05"], ["6:22pm Drive: somebody", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=18:22:10"]]);
    eq("nothing is sent to the house, and nothing warns", [p.sent(), p.warnings], [[], []]);
}
{
    const p = await ready({ media: PHONE, width: 390 });
    eq("on a phone what is shut is folded away", [p.text("#n-shut .d-card > p"), p.one("#n-shut details").getAttribute("open"), p.text("#n-shut summary")], ["All 6 shut and locked.", null, "Show them"]);
    const d = p.one("#n-shut details");
    d.setAttribute("open", "");
    p.doc.fire(d, "toggle");
    eq("opened, it offers the way back", p.text("#n-shut summary"), "Hide them");
    p.by[3].onState = true; p.by[3].states.contact = false;
    await p.beat();
    eq("and stays open when the page draws itself again", [p.one("#n-shut details").getAttribute("open"), p.text("#n-shut summary"), p.text("#n-shut .d-card > p")], ["", "Hide them", "The other 5 are shut and locked."]);
    const few = await ready({ media: PHONE, width: 390, devices: HOUSE().slice(0, 3), night: { ok: true, setup: { openings: [2, 3, 4], locks: [], garages: [] }, rev: 1 } });
    eq("three are shown, not folded", [few.has("#n-shut details"), few.rows("shut").length], [false, 3]);
    const many = Array.from({ length: 40 }, (_, i) => contact(100 + i, "Attic Window " + i, false));
    const big = await ready({ devices: many, night: { ok: true, setup: null, rev: 1 } });
    eq("forty are folded on a Mac too, and stand two by two when opened, as sixteen do", [big.text("#n-shut .d-card > p"), big.all("#n-shut details .n-two > .d-list > .d-row").length], ["All 40 shut.", 40]);
}

/* ── do this first ───────────────────────────────────────────────── */
{
    const devices = HOUSE({ window: true, lock: "unlocked", garage: "open" });
    Object.assign(devices[3], { errorState: "offline" });
    const p = await ready({ devices });
    p.win.DashUI.noteOpenSince({ 3: (NOW - 3 * HOUR) / 1000 }, NOW / 1000);
    await p.beat();
    eq("what is open or unlocked, then what cannot be read", p.rows("first"), ["Front Door Lock Unlocked Door button", "Garage Door Open Opened at 7:40pm Close", "Kitchen Window Open since 6pm Heard 21 minutes ago", "Study Window The device reports an error"]);
    check("every one of them is pale red", p.all("#n-first .d-row").every(r => r.classList.contains("d-fault")));
    eq("it stands above everything else, and nothing in it stands again below", [p.shown()[0], p.heads()[0], p.rows("shut").length], ["first", "Do this first", 2]);
    eq("a lock is never a switch: its way is Home's own button", [p.has("#n-first .d-sw"), p.one("#n-first a").getAttribute("href").replace(/#.*/, "")], [false, "index.html"]);
    await p.press(p.button("Close"));
    eq("Close runs the door's own action, once", p.sent(), ["executeActionGroup 502"]);
    p.by[20].states.doorState = "closed"; p.by[20].states.isOpen = false; p.by[20].states.lastClosed = stamp(NOW);
    await p.wait(9000);
    check("shut again, it goes to the others", !p.rows("first").some(r => /Garage/.test(r)) && p.rows("shut").some(r => /^Garage Door Shut since 9pm$/.test(r)), p.rows("shut"));
}
{
    const actionWatch = { 502: { timeoutSec: 30, sendingText: "Closing", workingText: "Closing", rules: [{ when: [{ id: 20, state: "doorState", is: "closed" }], phase: "done", text: "Shut" }] } };
    const p = await ready({ devices: HOUSE({ garage: "open" }), config: { actionWatch } });
    await p.press(p.button("Close"));
    await p.wait(9000);
    await p.press(p.one("#n-first .d-btn"));
    eq("while the door moves its row says so, by the list the page reads: no second one is asked for, and a second press sends nothing",
        [p.rows("first")[0], p.one("#n-first .d-btn").getAttribute("aria-busy"), p.reads, p.sent()], ["Garage Door Closing Opened at 7:40pm Close", "true", [], ["executeActionGroup 502"]]);
    p.by[20].states.doorState = "closed"; p.by[20].states.isOpen = false;
    await p.beat();
    check("and it is shut as soon as the door says so", !p.shown().includes("first") && p.says()[0] === "Everything is shut and locked.", p.says());
}
{
    const p = await ready({ devices: HOUSE({ garage: "open" }), rooms: { sig: "x", rooms: { Hall: { lights: [31] } } } });
    eq("a garage door with no opener says so, and has no button", [p.rows("first"), p.all("#n-first button").length], [["Garage Door Open Opened at 7:40pm. It cannot be closed from here: no opener is set up."], 0]);
    const f = await ready({ devices: HOUSE({ garage: "open" }), rooms: { sig: "x", rooms: { Hall: { lights: [31] } } }, config: { favourites: [{ type: "door", id: 20, openAction: 601, closeAction: 602 }] } });
    await f.press(f.button("Close"));
    eq("one that Home can close is closed the same way here", f.sent(), ["executeActionGroup 602"]);
}
{
    const p = await ready({ devices: HOUSE().filter(d => d.id !== 5) });
    eq("a chosen sensor that is gone, with the way to the list beside it", [p.rows("first"), p.one("#n-first button").getAttribute("aria-label")], [["A chosen sensor is gone Perhaps swapped for a new one Choose"], "Choose what is counted"]);
    p.one("#choose-again").focus();
    await p.press("#choose-again");
    check("it opens the list, with the gone one kept in it", p.one("#chooser").hidden === false && p.text("#chooser").includes("Device 5 (no longer in the house)") && p.ticks().includes("openings 5"));
    await p.press("#choose-cancel");
    eq("Cancel puts the keyboard back on the button that opened it", p.doc.activeElement.id, "choose-again");
}

/* ── the lights ──────────────────────────────────────────────────── */
{
    // A lamp that its own setting holds on cannot be turned off by anybody (3.110.1).
    const devices = HOUSE({ lit: true });
    devices.find(d => d.id === 34).states = { meteringOnlyMode: true };
    const p = await ready({ devices });
    eq("nor is a light that its own setting holds on: it says that it stays on", [p.text("#n-lights header button"), p.all("#n-lights .d-sw").length, p.all("#n-lights .d-end").map(e => e.words)], ["Turn these 2 off", 2, ["Stays on"]]);
}
{
    const p = await ready({ devices: HOUSE({ lit: true }), config: { mustStayOn: [34] } });
    eq("what must stay on is not in the button's count, and has no switch", [p.text("#n-lights header button"), p.all("#n-lights .d-sw").length], ["Turn these 2 off", 2]);
    const told = () => [p.rows("lights")[0], p.all("#n-lights .d-sw")[0].getAttribute("aria-busy")];
    await p.press(p.all("#n-lights .d-sw")[0]);
    const pressed = told(), meanwhile = HOUSE({ lit: true });
    meanwhile.find(d => d.id === 32).brightness = 70;
    await p.readings(meanwhile);
    eq("a pressed light says that it is on its way, and goes on saying so when its group is drawn again", [pressed, told()], [["Hall Light Turning off", "true"], ["Hall Light Turning off", "true"]]);
    await p.wait(3000);
    eq("and when the light has answered, that it is off", told(), ["Hall Light Off", null]);
    eq("a switch turns its light off", p.sent(), ["turnOff 31"]);
    eq("and the row stays where it was under the finger", p.rows("lights").length, 3);
    eq("the button is for the one that is left", p.all("#n-lights header button").map(b => b.words), ["Turn this one off"]);
    await p.wait(12000);
    eq("then it goes, and the button for more than one with it", [p.rows("lights"), p.has("#n-lights header button")], [["Kitchen Light On at 80%", "Study Lamp Must stay on."], false]);
}
{
    const p = await ready({ devices: HOUSE({ lit: true }), house: { turnOff: () => { throw new Error("Network error: Failed to fetch"); } } });
    await p.press(p.all("#n-lights .d-sw")[0]);
    const words = p.rows("lights")[0], still = p.all("#n-lights .d-sw")[0].getAttribute("aria-checked");
    check("a switch that did not reach its light says so, and still shows that it is on (F-110)", /^Hall Light On at 60% \S/.test(words) && still === "true", words);
    await p.wait(3000);
    eq("and goes on saying it when the page draws itself again", p.rows("lights")[0], words);
}
{
    const p = await ready({ devices: HOUSE({ lit: true }) });
    await p.press(p.button("Turn these 3 off"));
    await p.wait(3000);
    eq("the button turns off the three, and not the fire", p.sent().sort(), ["turnOff 31", "turnOff 32", "turnOff 34"]);
    await p.wait(15000);
    eq("and the list goes with the last of them: none is on, and it says so", [p.shown().includes("lights"), p.text("#n-lights")], [true, "Lights No lights are on."]);
}
{
    const p = await ready({ devices: HOUSE({ lit: true }), house: { turnOff: id => { if (id === 32) throw new Error("Network error: Failed to fetch"); p.clock.setTimeout(() => Object.assign(p.by[id], { onState: false, brightness: 0 }), 200); return { success: true }; } } });
    await p.press(p.button("Turn these 3 off"));
    await p.wait(3000);
    eq("one of the three did not go: that is said, and goes on being said when the page draws itself again", [p.all("#n-lights header .d-note, #n-lights header button").map(x => x.words), p.rows("lights")],
        [["1 of 3 failed", "Turn this one off"], ["Hall Light Off", "Kitchen Light On at 80%", "Study Lamp Off"]]);
    await p.wait(12000);
    eq("then the one that is on is left, with its own switch", [p.rows("lights"), p.all("#n-lights .d-sw").length, p.has("#n-lights header button")], [["Kitchen Light On at 80%"], 1, false]);
}

/* ── the lights outside (3.110.1) ────────────────────────────────── */
{
    // Most of them burn all night on purpose, and the button put them out with the others.
    const rooms = { sig: "one", rooms: { ...ROOMS.rooms, Drive: { lights: [35, 36] }, Garden: { lights: [37] } } };
    const devices = HOUSE({ lit: true }).concat(lamp(35, "Front Door Light", 100), relay(36, "Gate Light", true), lamp(37, "Back Door Light", 30));
    const p = await ready({ devices, rooms });
    eq("the lights to put out are those indoors, and those outside have a short list of their own", [p.shown().slice(0, 3), p.rows("lights").length, p.text("#n-lights header button"), p.text("#n-outside h2"), p.rows("outside")],
        [["shut", "lights", "outside"], 3, "Turn these 3 off", "Outside", ["Front Door Light On at 100%", "Gate Light On", "Back Door Light On at 30%"]]);
    eq("each with its own switch, and with no button for all of them", [p.all("#n-outside .d-sw").length, p.has("#n-outside header button")], [3, false]);
    await p.press(p.button("Turn these 3 off"));
    await p.wait(3000);
    eq("the button reaches none of them", p.sent().sort(), ["turnOff 31", "turnOff 32", "turnOff 34"]);
    await p.wait(15000);
    eq("with none on indoors the page says so plainly, and lists the others still", [p.text("#n-lights"), p.rows("outside").length], ["Lights No lights are on indoors.", 3]);
    await p.press(p.all("#n-outside .d-sw")[1]);
    eq("one of them goes out by its own switch", p.sent().slice(3), ["turnOff 36"]);
    await p.pass(36000);
    eq("old readings are said of the past", [p.text("#n-lights"), p.text("#n-outside h2")], ["Lights at 9pm No lights were on indoors.", "Outside at 9pm"]);
}

/* ── the second column ───────────────────────────────────────────── */
{
    const devices = HOUSE().concat(radiator(60, "Study Radiator", 18, 19, { timetableData: week([[360, 20], [1320, 16]]), temperatureSeenEpoch: (NOW - 5 * MIN) / 1000 }));
    let give = null;
    const p = await open({ devices, config: { heatingControls: true }, more: { evoHomeStatus: () => new Promise(r => { give = r; }), "weather.json": 404 } });
    await p.beat();
    eq("the second column waits for what it asked, so that nothing in it moves", p.shown(), ["shut", "lights"]);
    await p.pass(4200);
    eq("but not for ever", p.shown(), ["shut", "lights", "people", "tonight", "seen", "choice"]);
    eq("tonight: what Home has as coming up, until 7am", [p.heads()[3], p.all("#n-tonight li").map(l => l.words)], ["Tonight", ["10pm Heating changes in the Study. Show all Hide 10pm Study 16\u00b0"]]);
    check("and the plan's link only where there is a plan", !p.has("#n-tonight a"));
    p.one("#n-tonight details").setAttribute("open", "");
    p.doc.fire(p.one("#n-tonight details"), "toggle");
    devices.find(d => d.id === 60).states.timetableData = week([[360, 20], [1320, 15]]);
    await p.beat();
    eq("its detail stays open when the group is drawn again", [p.one("#n-tonight details").getAttribute("open"), /Study 15/.test(p.text("#n-tonight li"))], ["", true]);
    give({ ok: true, zones: [] });
    await p.pass(100);
}
{
    const day = Date.UTC(2026, 11, 22, 12, 0, 0);
    const p = await open({ at: day, devices: HOUSE().concat(radiator(60, "Study Radiator", 18, 19, { timetableData: week([[360, 20], [1320, 16]]), temperatureSeenEpoch: (day - 5 * MIN) / 1000 })) });
    await p.beat();
    await p.pass(100);
    eq("at noon it does not call it tonight", p.heads().find(h => /7am|Tonight/.test(h)), "Until 7am tomorrow");
}

{
    // At 3am the group was empty, or gone, though somebody had been on the drive at 11:48pm (3.110.1).
    const three = Date.UTC(2026, 11, 23, 3, 0, 0), at = t => Object.assign(saw(50, "Drive Person", ""), { states: { lastDetection: t } });
    const p = await open({ at: three, devices: HOUSE().filter(d => d.id < 50).concat(at("2026-12-22 23:48:56")) });
    await p.beat();
    await p.pass(100);
    eq("after midnight the evening before is there still", p.all("#n-seen a").map(a => [a.words, a.getAttribute("href")]), [["11:48pm Drive: somebody", "recordings.html?camera=192.0.2.7&date=2026-12-22&seen=23:48:56"]]);
    p.at.none = HOUSE().filter(d => d.id < 50).concat(at("2026-12-20 10:00:00"));
    await p.beat(p.at.none);
    // Not that they have seen nobody: a camera plugin that stopped days ago leaves the very same readings behind.
    eq("none for twelve hours: the part is left out", [p.text("#n-seen"), p.shown().includes("seen")], ["", false]);
    await p.pass(36000);
    check("but not of readings that have stopped", !p.shown().includes("seen"), p.shown());
}
{
    // Nobody has a door, a lock or a light that is on: only who is in, and what the cameras saw.
    const p = await open({ devices: HOUSE().filter(d => d.id >= 40), night: { ok: true, setup: null, rev: 1 }, more: { "weather.json": () => new Promise(() => {}) } });
    const gone = () => p.all("#night > .d-stack").map(s => !!s.hidden);
    await p.beat();
    const first = gone();
    await p.wait(4500);
    eq("a column with nothing in it gives its place to the other", [first, gone(), p.shown()], [[true, true], [true, false], ["people", "seen", "choice"]]);
}
{
    const p = await open({ devices: HOUSE({ lit: true }), rooms: new Promise(() => {}) });
    await p.beat();
    eq("the first drawing waits for the list of rooms, which has the lights", [p.says(), p.shown()], [["", ""], []]);
    await p.pass(3100);
    eq("three seconds at most", [p.says()[0], p.shown().includes("shut"), p.shown().includes("lights")], ["Everything is shut and locked.", true, false]);
}

/* ── choosing what is counted ────────────────────────────────────── */
{
    const p = await ready({ save: body => ({ ok: true, setup: body.setup, rev: 9 }) });
    eq("nothing to explain: the button alone", p.text("#n-choice"), "Change what is counted");
    await p.press("#choose-open");
    check("no reload under somebody's ticks (F-182)", p.one("#chooser").hasAttribute("data-editing"));
    eq("ticked as chosen, by their kinds", p.ticks(), ["openings 2", "openings 4", "openings 3", "openings 5", "locks 10", "garages 20"]);
    check("everything else that could be a door is offered, folded", /Other on\/off sensors \(3\)/.test(p.text("#chooser details")) && p.text("#chooser details").includes("Freezer Alarm"));
    eq("the list has the keyboard, and comes into view", [p.doc.activeElement.id, p.one("#chooser").scrolled], ["chooser", [{ behavior: "smooth", block: "start" }]]);
    const box = p.all("#chooser input").find(i => i.value === "6");
    await p.press(box);
    // the choice is read again meanwhile, with a newer mark: the open list keeps its own
    p.at.night = { ok: true, setup: SETUP, rev: 8 };
    await p.wait(61000);
    check("a redraw touches no tick", p.ticks().includes("openings 6"));
    await p.press("#choose-save");
    eq("saved with every tick, against the choice the list was made from", p.saved(), [{ setup: { openings: [6, 2, 4, 3, 5], locks: [10], garages: [20] }, rev: 7 }]);
    check("and once it is put away the page may load itself again", !p.one("#chooser").hasAttribute("data-editing"));
    eq("the list closes, the keyboard is back on its button, and the cupboard counts at once", [p.one("#chooser").hidden, p.doc.activeElement.id, p.says()[0]], [true, "choose-open", "The cupboard door is open."]);
}
{
    let give = null;
    const p = await ready();
    p.at.night = () => new Promise(r => { give = r; });
    await p.press("#choose-open");
    const at = [p.one("#chooser").hidden];
    await p.pass(600);
    eq("the choice is read afresh, and where that takes a while the page says so", [at, p.text("#chooser")], [[true], "What is counted Reading the saved choice\u2026"]);
    give({ ok: true, setup: SETUP, rev: 7 });
    await p.pass(10);
    eq("then the list", p.ticks().length, 6);
}
{
    const still = await ready({ media: q => /reduced-motion/.test(q) });
    await still.press("#choose-open");
    eq("with Reduce Motion it jumps to the list (F-208)", still.one("#chooser").scrolled, [{ behavior: "auto", block: "start" }]);
}
{
    const p = await ready({ save: () => 409 });
    await p.press("#choose-open");
    p.at.night = { ok: true, setup: { openings: [2], locks: [], garages: [] }, rev: 12 };
    await p.press("#choose-save");
    eq("the other screen's choice counts from now on", p.rows("shut"), ["Front Door Shut since 8:01pm. Heard 21 minutes ago"]);
    eq("another screen was first: said, and the buttons work again", [p.text("#choose-msg"), p.button("Save").disabled], ["Not saved: another screen changed the choice since this list was opened. Press Cancel, then open the list again.", false]);
    p.at.save = body => ({ ok: true, setup: body.setup, rev: 13 });
    await p.press("#choose-cancel");
    await p.press("#choose-open");
    eq("opened again it has the other screen's choice", p.ticks(), ["openings 2"]);
    await p.press("#choose-save");
    eq("and saves against that", p.saved().map(s => s.rev), [7, 12]);
    await p.press("#choose-open");
    await p.press("#choose-reset");
    eq("Count everything again saves no choice at all", p.saved()[2].setup, null);
    check("and then all of it counts, and the page says why", p.says()[0] === "The cupboard door is open." && /because none have been chosen/.test(p.text("#n-choice")) && p.text("#choose-open") === "Choose what is counted");
}
for (const [what, answer, words] of [["the house does not answer", new Error("Network error: Failed to fetch"), "no answer from the house."], ["the key is refused", 401, "the house refused this device's key."]]) {
    const p = await ready({ save: () => answer });
    await p.press("#choose-open");
    await p.press("#choose-save");
    eq("a save that failed: " + what, p.text("#choose-msg"), "Not saved: " + words);
    check("the list stays, with its ticks", p.ticks().length === 6 && p.one("#chooser").hidden === false);
}
{
    const p = await ready({ night: () => new Promise(() => {}) });
    eq("until the choice has come no door is called open that may not count", [p.says(), p.shown()], [["", ""], []]);
    await p.wait(4500);
    const both = [["The cupboard door is open.", "Every door and window is counted for now, because the choice made on Night check could not be read."], "The saved choice could not be read, so everything is counted for now."];
    eq("after four seconds they all count, and both places say so", [p.says(), p.text("#n-choice p")], both);
    const no = await ready({ night: 503 });
    eq("refused: at once", [no.says(), no.text("#n-choice p")], both);
    await no.press("#choose-open");
    await no.press("#choose-save");
    eq("and a save against nothing is not tried", [no.saved(), no.text("#choose-msg")], [[], "Not saved: the saved choice has not been read yet. Try again in a moment."]);
    no.at.night = { ok: true, setup: SETUP, rev: 7 };
    no.at.save = body => ({ ok: true, setup: body.setup, rev: 8 });
    await no.press("#choose-save");
    eq("read only now, it is not written over with a list that was made without it", [no.saved(), no.text("#choose-msg")], [[], "Not saved: this list was opened before the saved choice was read. Press Cancel, then open the list again."]);
    await no.press("#choose-cancel");
    await no.press("#choose-open");
    eq("opened again it has the choice", no.ticks(), ["openings 2", "openings 4", "openings 3", "openings 5", "locks 10", "garages 20"]);
    await no.press("#choose-save");
    eq("and is saved against it", no.saved().map(s => s.rev), [7]);
}
{
    const p = await ready({ night: { ok: true, setup: null, rev: 1, error: "nightCheck.openings must be a list" } });
    check("a choice that cannot be used is named, and all of it counts", p.text("#n-choice p") === "The saved choice could not be used (nightCheck.openings must be a list), so everything is counted for now. Choose again to put it right.", p.text("#n-choice"));
}

/* ── names as people type them ───────────────────────────────────── */
{
    const odd = `<img src=x onerror=1> & "Q's"`, name = list => list
        .map(d => (d.deviceTypeId === "unifiClient" ? { ...d, name: "Presence - " + odd + " iPhone" } : { ...d, name: odd + " " + d.name })), named = name(HOUSE({ window: true, lock: "unlocked", garage: "open", lit: true }));
    const setup = { openings: [2, 3, 4, 77], locks: [10], garages: [20] };
    const p = await ready({ devices: named, night: { ok: true, setup, rev: 7 }, rooms: { ...ROOMS, rooms: { ...ROOMS.rooms, Outside: { doors: [{ label: odd, deviceId: 20, openAction: 501, closeAction: 502 }] } } } });
    const left = where => p.one(where).textContent.split(odd).length - 1;
    await p.wait(6000);
    p.one("#choose-open").click();
    await p.pass(600);
    eq("a name with markup in it stands as it was typed, and makes nothing of its own", [p.all("img").length, ["#n-first", "#n-shut", "#n-lights", "#n-people", "#n-seen", "#chooser"].filter(w => !left(w))], [0, []]);
    const one = await ready({ devices: name(HOUSE({ window: true })) });
    eq("nor in the sentence", [one.all("img").length, one.says()[0]], [0, `The ${odd.replace("Q", "q")} kitchen window is open.`]);
}

/* ── nothing comes, or it stops ──────────────────────────────────── */
{
    // The study lamp stands in for a freezer here: it is off, and must stay on.
    const cold = HOUSE({ window: true, garage: "open", lit: true }); cold.find(d => d.id === 34).onState = false;
    const p = await open({ devices: cold, config: { mustStayOn: [34] } });
    await p.noAnswer();
    eq("the house does not answer: the shared words", p.says(), ["Cannot reach the house yet.", "Trying again."]);
    p.win.DashGate.reason = () => "stopped";
    await p.noAnswer();
    eq("while the plugin starts again: its own", p.says(), ["The dashboard is restarting.", "This page will fill in by itself."]);
    p.win.DashGate.reason = () => "";
    await p.beat();
    eq("and it fills in by itself", [p.says()[0], /^The study lamp is off, and must stay on\./.test(p.says()[1]), p.shown()[0]], ["Two things are open.", true, "first"]);
    await p.pass(36000);
    eq("half a minute without a reading: no verdict, in Home's words, and nothing said of what must stay on", [p.says()[0], /must stay on/.test(p.says()[1])], ["Cannot tell: the readings have stopped.", false]);
    eq("what was read stands, with when that was", p.heads(), ["What needed doing at 9pm", "Windows and doors at 9pm", "Lights on at 9pm", "Last seen by the cameras"]);
    eq("an old reading closes no door, and no age counts from the wrong moment", [p.all("#n-first button").length, p.rows("first"), p.rows("shut").some(r => /Heard/.test(r))], [0, ["Garage Door Open since 7:40pm", "Kitchen Window Open"], false]);
    await p.beat();
    eq("and all of it comes back", [p.says()[0], p.heads()[0], p.shown().includes("people"), p.button("Close").disabled], ["Two things are open.", "Do this first", true, false]);
}
{
    const p = await ready(), before = p.rows("shut");
    p.clock.sleep(80 * HOUR);
    await p.pass(6000);
    eq("a computer that slept for days: what was read is judged as it was read, and no window is called silent", [p.says()[0], p.shown().includes("first"), p.rows("shut")],
        ["Cannot tell: the readings have stopped.", false, before.map(r => r.replace(/\. Heard .*$/, ""))]);
}
{
    const p = await ready();
    await p.noAnswer(Object.assign(new Error("Showing the last known states"), { fromCache: true }));
    eq("a list from a stopped plugin: no verdict from it, at once", p.says()[0], "Cannot tell: the readings have stopped.");
}
{
    // The question is still on its way, and a cupboard stands open.
    const never = () => new Promise(() => {}), p = await ready({ night: never }), kept = await ready({ night: never, stored: { dash_night_choice: JSON.stringify({ setup: SETUP }) } });
    eq("until the choice is there no door is judged, but the one this browser read last will do", [p.says()[0], kept.says()[0], kept.text("#n-shut header .d-dim")], ["", "Everything is shut and locked.", "All 6 shut and locked"]);
}
{
    let give = null;
    const p = await open({ night: () => new Promise(r => { give = r; }) });
    p.win.DashGate.reason = () => "stopped";
    give(503);
    await p.wait(9000);
    check("while the plugin restarts and the choice is not there, a cupboard is not called open", !/open/i.test(p.says()[0]) && !p.shown().includes("first"), p.says());
}
{
    const p = await open({ rooms: 503 });
    await p.beat();
    await p.pass(3500);
    eq("without the list of rooms the doors are still said", [p.says()[0], p.shown().includes("shut")], ["Everything is shut and locked.", true]);
}
{
    const p = await openPage("nightcheck.html", { at: NOW, config: { apiKey: "" } });
    eq("a browser with no key goes to Home, and asks nothing on the way", [p.went, p.asked], ["index.html", []]);
}
done();
