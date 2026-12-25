// Filename:    test_scenes_page.mjs
// Description: The Scenes page (scenes.html, 3.114.0), run whole with a made-up
//              house: what a press sends, to the letter, and what its row says
//              of it; a door's row and the fold under it; what the page asks
//              before it sends, which is only of a door it cannot answer for;
//              and what it says when there is nothing, or no answer.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_scenes_page.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const NOW = Date.UTC(2026, 11, 22, 19, 42, 0);
const s = (id, name, about = "") => ({ id, name, about });
const LIST = { ok: true, hidden: 4, folders: [
    { name: "Garage", folder: true, scenes: [s(1, "Garage Force Open"), s(2, "Garage Force Close")] },
    { name: "Hall", folder: true, scenes: [s(3, "Unlatch")] },
    { name: "Sun Room", folder: true, scenes: [s(11, "Sun Room Fan 33%"), s(12, "Sun Room Fan Off"), s(13, "Sun Room Fan On", "Full speed."), s(14, "Film night", "Dim, and the blinds down.")] },
    { name: "", folder: false, scenes: [s(21, "Loose")] }] };
const ROOMS = { rooms: { "Sun Room": {}, Hall: {}, Garage: { doors: [{ deviceId: 40, openAction: 1, closeAction: 2, label: "Garage door" }] } } };
const FRONT = { type: "door", id: 41, lockId: 42, openAction: 3, label: "Front door" };
const thing = (id, name, states, o) => Object.assign({ id, name, enabled: true, errorState: "", deviceTypeId: "x", class: "indigo.Device", onState: null, states, lastChanged: "2026-12-22 19:00:00" }, o);
const HOUSE = ({ garage = "closed", contact = "False", lock = "True", fault = "" } = {}) => [thing(40, "Garage", { doorState: garage }, { errorState: fault }), thing(41, "Front contact", { onOffState: contact }), thing(42, "Front lock", { onOffState: lock })];

async function open(o = {}) {
    const at = { scenes: LIST, rooms: ROOMS, ...o.at };
    const { config, at: _, opened = NOW, ...rest } = o;
    const asks = [];
    const p = await openPage("scenes.html", { at: opened, answer: what => (what === "scenes" ? at.scenes : what === "rooms.json" ? at.rooms : 404), config: { favourites: [FRONT], ...config }, ...rest });
    p.win.confirm = words => { asks.push(words); return p.yes; };
    const row = name => { const r = p.all("#scenes .d-row").find(x => x.querySelector(".d-b").words === name); if (!r) throw new Error("no row " + name); return r; };
    return Object.assign(p, { at_: at, asks, yes: false, row, title: () => p.text("#ans-title"), line: () => p.text("#ans-line"),
        says: name => [row(name).querySelector(".d-state").words, row(name).querySelector(".d-note").words],
        buttons: name => row(name).querySelectorAll("button").map(b => b.words + (b.classList.contains("d-waiting") ? " (red)" : "")),
        press_: (name, word) => p.press(row(name).querySelectorAll("button").find(b => b.words === word)) });
}
const LOST = "No answer from the house, so it may not have been done.";
const part = async (title, fn) => { console.log("\n" + title); try { await fn(); } catch (e) { check("the part ran", false, String(e && e.stack).split("\n").slice(0, 3).join(" ")); } };

await part("the page as it is opened", async () => {
    let come;
    const p = await open({ at: { scenes: new Promise(r => { come = r; }) } });
    checkEq("nothing is said before the list has come", [p.title(), p.text("#scenes"), p.has("#ans-title .d-skel")], ["", "", true]);
    come(LIST);
    await p.pass(0);
    checkEq("the sentence; and not that nothing is asked first, for a door that is not read yet does ask", [p.title(), p.line()], ["Press a scene to run it.", "Eight scenes, by room."]);
    checkEq("a card a folder: rooms first, those in no folder last", p.all("#scenes h2").map(h => h.words), ["Garage", "Hall", "Sun Room", "Other scenes"]);
    checkEq("a pair has one row, off first", p.buttons("Fan"), ["Off", "33%", "On"]);
    checkEq("what it does, in Indigo's own words", p.says("Film night"), ["Dim, and the blinds down.", ""]);
    check("each button has its whole name for a screen reader", !!p.button("Run Sun Room Fan 33%"));
    checkIs("the foot says how many are hidden, and where that is chosen", p.text("#foot"), "Four scenes are hidden. In Settings you can hide a scene, or put one on Home under Favourites.");
    check("no scene is drawn as chosen: the page does not know what is on", !/aria-pressed/.test(p.one("#scenes").innerHTML) && !p.has("#scenes .d-on"));
    check("and has no picture, but for a door", p.all("#scenes .d-row").every(r => !r.querySelector(".d-ico") === !/door/i.test(r.querySelector(".d-b").words)));
    checkEq("nothing was sent", p.commands, []);
});

await part("a press, to the letter", async () => {
    // The real client in place of the stand-in, with the network recorded.
    const wire = [], ctx = { window: { INDIGO_CONFIG: null }, location: { protocol: "http:", hostname: "192.0.2.1" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        fetch: async (url, o) => { wire.push([o.method, url.replace(/^\w+:\/\/[^/]+/, ""), o.body, o.keepalive, o.headers["Content-Type"]]); return { status: 200, ok: true, json: async () => ({ success: true }), headers: { get: () => "application/json" } }; },
        AbortController, setTimeout, clearTimeout, console, Date, Promise };
    vm.createContext(ctx);
    vm.runInContext(read("dashboard.js") + "\n;globalThis.__A = IndigoAPI;", ctx);
    const real = new ctx.__A({ apiKey: "k", baseURL: "http://192.0.2.1:8176" });
    const p = await open({ house: { executeActionGroup: id => real.executeActionGroup(id) } });
    await p.readings(HOUSE());
    await p.press_("Film night", "Run");
    await p.press_("Fan", "33%");
    await p.press_("Garage door", "Open");
    await p.pass(100);
    const to = id => ["POST", "/v2/api/command", `{"message":"indigo.actionGroup.execute","objectId":${id}}`, true, "application/json"];
    checkEq("a scene, one of a row, and a door send the same command, each with its own number", wire, [to(14), to(11), to(1)]);
    checkEq("and none of them asks first", p.asks, []);
});

await part("what the row says of a press", async () => {
    let over = [], fail = false;
    const p = await open({ house: { executeActionGroup: () => new Promise((yes, no) => over.push(() => (fail ? no(Object.assign(new Error("Network error: x"), { status: 0 })) : yes({})))) } });
    const b = p.button("Run Sun Room Fan 33%");
    b.focus();
    p.press(b);
    await p.pass(0);
    checkEq("the button pressed is red, and no other", p.buttons("Fan"), ["Off", "33% (red)", "On"]);
    checkIs("the row says that it is on its way", p.says("Fan")[0], "Sending");
    p.press(b);
    p.press(p.button("Run Sun Room Fan 33%"));
    await p.pass(0);
    checkEq("the same button again while it is on its way sends nothing", p.commands, [["executeActionGroup", 11]]);
    over.pop()();
    await p.pass(0);
    checkIs("told once to a screen reader, with the name of the scene", p.one(".dsh-act-told").textContent, "Sun Room Fan 33%. Sent.");
    checkEq("then when it was sent, and no red", [p.says("Fan"), p.buttons("Fan")], [["Sent at 7:42pm", ""], ["Off", "33%", "On"]]);
    check("the keyboard is where it was", p.doc.activeElement === p.button("Run Sun Room Fan 33%"));
    await p.pass(130000);
    checkIs("and that stands while the page is open", p.says("Fan")[0], "Sent at 7:42pm");
    fail = true;
    p.press(p.button("Run Sun Room Fan On"));
    await p.pass(0);
    checkEq("the next press clears it, and its own button is red", [p.says("Fan")[0], p.buttons("Fan")], ["Sending", ["Off", "33%", "On (red)"]]);
    over.pop()();
    await p.pass(0);
    const failed = p.says("Fan");
    checkIs("one with no answer says that it may have been done", failed[1], LOST);
    await p.pass(130000);
    checkEq("and goes on saying it", p.says("Fan"), failed);
    checkIs("the others say nothing of it", p.says("Film night")[1], "");
    fail = false;
    p.press(p.button("Run Sun Room Fan On"));
    await p.pass(0);
    checkIs("until the row is pressed again", p.says("Fan")[1], "");
    checkEq("none of it asked first", p.asks, []);
});

await part("another button of the row while the first is on its way", async () => {
    const over = [], p = await open({ house: { executeActionGroup: id => new Promise((yes, no) => over.push([id, yes, no])) } });
    const press = word => p.press(p.button("Run Sun Room Fan " + word));
    await press("On");
    await press("Off");
    checkEq("On and then Off, before any answer: both are sent, in that order", p.commands.map(c => c[1]), [13, 12]);
    checkEq("the row speaks of the last", [p.says("Fan")[0], p.buttons("Fan")], ["Sending", ["Off (red)", "33%", "On"]]);
    over[0][2](Object.assign(new Error("HTTP 500"), { status: 500 }));
    await p.pass(0);
    checkEq("and not of what became of the first", [p.says("Fan"), p.buttons("Fan")], [["Sending", ""], ["Off (red)", "33%", "On"]]);
    over[1][1]({});
    await p.pass(0);
    checkEq("but of its own answer", [p.says("Fan"), p.buttons("Fan")], [["Sent at 7:42pm", ""], ["Off", "33%", "On"]]);
    await press("On");
    await press("Off");
    await press("On");
    checkEq("changed back again: the last word is the last press", [p.commands.slice(2).map(c => c[1]), p.buttons("Fan")], [[13, 12, 13], ["Off", "33%", "On (red)"]]);
    await press("On");
    checkIs("which is not sent twice", p.commands.length, 5);

    // A scene that is watched is on its way for up to a minute.
    const watch = { 13: { timeoutSec: 60, workingText: "Starting\u2026", rules: [{ when: [{ id: 60, state: "onState", is: true }], phase: "done", text: "On" }] } };
    const q = await open({ config: { actionWatch: watch }, house: { getDevices: async () => [] } });
    await q.press(q.button("Run Sun Room Fan On"));
    await q.pass(3000);
    check("watched, it says how far it is", /^Starting/.test(q.says("Fan")[0]) && q.buttons("Fan")[2] === "On (red)", q.says("Fan").join());
    await q.press(q.button("Run Sun Room Fan Off"));
    await q.pass(100);
    checkEq("and Off is sent all the same", [q.commands.map(c => c[1]), q.says("Fan")[0]], [[13, 12], "Sent at 7:42pm"]);
    await q.pass(70000);
    checkEq("with no word from the watch that was given up", q.says("Fan"), ["Sent at 7:42pm", ""]);
});

await part("the day of a press", async () => {
    const p = await open({ opened: NOW + 4 * 3600000 + 8 * 60000 });         // 11:50pm
    await p.press_("Film night", "Run");
    await p.pass(100);
    checkIs("this evening", p.says("Film night")[0], "Sent at 11:50pm");
    await p.pass(9.5 * 3600000);
    checkIs("and the next morning", p.says("Film night")[0], "Sent at 11:50pm yesterday");
});

await part("a door", async () => {
    const p = await open(), fold = () => p.all(".s-fold summary").map(x => x.words), inFold = () => p.all(".s-fold .d-row").map(r => r.querySelector(".d-b").words);
    checkEq("before a reading: no press beside it, and both under it", [p.says("Garage door")[0], p.buttons("Garage door"), inFold()], ["Checking", [], ["Garage Force Close", "Garage Force Open", "Unlatch"]]);
    await p.readings(HOUSE());
    checkEq("shut: it opens, and closing stays within reach", [p.buttons("Garage door"), fold(), inFold()], [["Open"], ["Close it anyway: Garage door"], ["Garage Force Close"]]);
    checkEq("a front door locked: it opens, and there is nothing else to offer", [p.says("Front door")[0], p.buttons("Front door")], ["Locked", ["Open"]]);
    checkEq("all shut is not news, and what a press does is said once", [p.title(), p.line()], ["Press a scene to run it.", "Eight scenes, by room. You are not asked first."]);
    await p.press_("Garage Force Close", "Run");
    checkEq("known to be shut, the other way goes without a question", [p.commands, p.asks], [[["executeActionGroup", 2]], []]);

    await p.readings(HOUSE({ garage: "open", lock: "False" }));
    checkEq("open: it closes, and that is the sentence", [p.buttons("Garage door"), inFold(), p.title(), p.line()],
        [["Close"], ["Garage Force Open", "Unlatch"], "The garage door is open.", "Eight scenes, by room. Each runs as soon as you press it."]);
    checkEq("a front door unlocked offers no press beside it", [p.says("Front door")[0], p.buttons("Front door")], ["Unlocked", []]);

    await p.readings(HOUSE({ garage: "opening" }));
    checkEq("on its way: nothing that can be pressed, and both ways under it", [p.row("Garage door").querySelectorAll("button").every(b => b.disabled), inFold()], [true, ["Garage Force Close", "Garage Force Open"]]);

    const n = p.commands.length;
    await p.readings(HOUSE({ fault: "no answer" }));
    checkEq("not to be read: why, no press beside it, and it is the sentence", [/error|answer/i.test(p.says("Garage door")[0]), p.buttons("Garage door"), fold(), p.title()], [true, [], ["Open or close it anyway: Garage door"], "Cannot tell if the garage door is shut."]);
    checkIs("and the line does not promise that nothing is asked", p.line(), "Eight scenes, by room.");
    await p.press_("Garage Force Open", "Run");
    checkEq("it asks, and a no sends nothing", [p.asks, p.commands.length - n], [["Open the garage door? The page cannot tell whether it is open now."], 0]);
    p.yes = true;
    await p.press_("Garage Force Open", "Run");
    checkEq("a yes sends it, once", [p.asks.length, p.commands.slice(n)], [2, [["executeActionGroup", 1]]]);
    await p.press_("Film night", "Run");
    checkIs("nothing else asks", p.asks.length, 2);

    await p.readings(HOUSE());
    await p.pass(45000);
    await p.readings(HOUSE({ garage: "opening" }));
    p.yes = false;
    const asked = p.asks.length;
    await p.press_("Garage Force Close", "Run");
    checkEq("one that is moving asks as well", p.asks.slice(asked), ["Close the garage door? It is moving now."]);
    await p.readings(HOUSE({ garage: "stuck" }));
    checkEq("one that is stuck is not one that nobody can tell of", [p.title(), p.says("Garage door")[0], p.buttons("Garage door")], ["The garage door is stuck part way.", "Stuck part way. Check it.", ["Close"]]);
    checkIs("nor of that one that a press runs at once", p.line(), "Eight scenes, by room.");
    await p.press_("Garage Force Open", "Run");
    checkIs("and the question says so", p.asks[asked + 1], "Open the garage door? It is stuck part way.");
    p.asks.length = 2;
    await p.readings(HOUSE({ garage: "unknown", lock: "False" }));
    checkEq("nor while another door has the sentence", [p.title(), p.line()], ["The front door is unlocked.", "Eight scenes, by room."]);

    await p.readings(HOUSE());
    await p.pass(45000);
    checkEq("a reading that has stopped: the row says since when, with no press, and the rest are as they were", [p.says("Garage door")[0], p.buttons("Garage door"), p.buttons("Film night")], ["No reading since 7:42pm", [], ["Run"]]);
    p.press_("Garage Force Close", "Run");
    checkIs("and it asks again", p.asks.length, 3);
});

await part("a door's scene with no answer", async () => {
    const p = await open({ house: { executeActionGroup: async () => { throw Object.assign(new Error("Network error: Failed to fetch"), { status: 0 }); } } });
    await p.readings(HOUSE({ fault: "no answer" }));
    p.yes = true;
    await p.press_("Garage Force Open", "Run");
    await p.pass(100);
    checkIs("it may have been done", p.says("Garage Force Open")[1], LOST);
    await p.readings(HOUSE());
    checkIs("which stands while the door is shut", p.says("Garage Force Close")[1] + p.buttons("Garage door"), "Open");
    await p.readings(HOUSE({ garage: "open" }));
    checkEq("seen open, nothing says that it failed", [p.title(), p.says("Garage Force Open")], ["The garage door is open.", ["", ""]]);
    await p.press_("Garage Force Open", "Run");
    await p.pass(100);
    await p.readings(HOUSE({ garage: "open" }));
    checkIs("a door that stood open already proves nothing", p.says("Garage Force Open")[1], LOST);
    const no = await open({ house: { executeActionGroup: async () => { throw Object.assign(new Error("HTTP 500"), { status: 500 }); } } });
    await no.readings(HOUSE({ fault: "no answer" }));
    no.yes = true;
    await no.press_("Garage Force Open", "Run");
    await no.pass(100);
    await no.readings(HOUSE({ garage: "open" }));
    checkIs("nor does somebody else's opening take back a plain no", no.says("Garage Force Open")[1], "Failed: the house could not do it");
});

await part("a door's scene that is hidden in Settings", async () => {
    const only = (...ids) => ({ ...LIST, folders: LIST.folders.map(f => ({ ...f, scenes: f.scenes.filter(x => ids.includes(x.id)) })) });
    const p = await open({ at: { scenes: only(2, 14) } }), inFold = () => p.all(".s-fold .d-row").map(r => r.querySelector(".d-b").words);
    await p.readings(HOUSE());
    checkEq("its opener hidden: shut, the row offers nothing, and the fold only the other", [p.says("Garage door")[0], p.buttons("Garage door"), inFold()], ["Shut", [], ["Garage Force Close"]]);
    await p.readings(HOUSE({ garage: "open" }));
    checkEq("open, it closes", [p.buttons("Garage door"), inFold()], [["Close"], []]);
    const q = await open({ at: { scenes: only(1, 14) } });
    await q.readings(HOUSE({ garage: "open" }));
    checkEq("its closer hidden, the other way about", [q.buttons("Garage door"), q.all(".s-fold .d-row").length], [[], 1]);
    await q.readings(HOUSE());
    await q.press_("Garage door", "Open");
    checkEq("and the one that is left still opens", q.commands, [["executeActionGroup", 1]]);
});

await part("shown again after a while", async () => {
    const p = await open(), look = hidden => { p.doc.hidden = hidden; p.doc.fire(p.doc.body, "visibilitychange"); };
    await p.readings(HOUSE({ garage: "open" }));
    look(true);
    p.clock.sleep(6 * 3600000);
    look(false);
    await p.pass(4000);
    checkEq("what was read then stands while the house is asked", [p.says("Garage door")[0], p.title()], ["Open", "The garage door is open."]);
    await p.press_("Garage Force Open", "Run");
    checkIs("but a press from the fold asks, for nobody knows", p.asks[0], "Open the garage door? The page cannot tell whether it is open now.");
    await p.pass(1500);
    checkIs("and after five seconds it says so", p.says("Garage door")[0], "No reading since 7:42pm yesterday");
    const q = await open(), wake = hidden => { q.doc.hidden = hidden; q.doc.fire(q.doc.body, "visibilitychange"); };
    await q.readings(HOUSE({ garage: "open" }));
    wake(true);
    q.clock.sleep(6 * 3600000);
    wake(false);
    await q.pass(1000);
    await q.readings(HOUSE());
    checkEq("answered, it is as it is now", [q.says("Garage door")[0], q.title()], ["Shut", "Press a scene to run it."]);
});

await part("the fold stays as it was left", async () => {
    const p = await open();
    await p.readings(HOUSE());
    const d = p.one(".s-fold details");
    d.setAttribute("open", "");
    p.doc.fire(d, "toggle");
    await p.readings(HOUSE({ garage: "open" }));
    check("open when the row is drawn anew", p.one(".s-fold details").hasAttribute("open"));
});

await part("the cards stand under one another", async () => {
    let wide = 1440;
    const p = await open({ media: q => Number((/min-width: (\d+)px/.exec(q) || [0, Infinity])[1]) <= wide });
    const columns = () => p.all("#scenes .d-cols > .d-stack").map(c => c.querySelectorAll("h2").map(h => h.words).join(", ")), turn = w => { wide = w; p.doc.fire(p.doc.body, "resize"); };
    await p.readings(HOUSE());
    const three = columns();
    check("three columns on a wide window, read down one and then the next", three.length === 3 && three.join(", ") === "Garage, Hall, Sun Room, Other scenes", JSON.stringify(three));
    checkEq("every heading is its own card's", p.all("#scenes section").map(x => x.getAttribute("aria-labelledby")), p.all("#scenes h2").map(h => h.getAttribute("id")));
    check("and no two have one name", new Set(p.all("#scenes h2").map(h => h.getAttribute("id"))).size === 4);
    p.one(".s-fold details").setAttribute("open", "");
    p.doc.fire(p.one(".s-fold details"), "toggle");
    await p.readings(HOUSE({ garage: "open", lock: "False" }));
    checkEq("nothing changes column as a door opens or a fold is opened", columns(), three);
    turn(1000);
    checkEq("two on a tablet, as soon as it is turned", [columns().length, columns().join(", ")], [2, three.join(", ")]);
    turn(390);
    checkEq("and one on a phone", columns(), [three.join(", ")]);
});

await part("a house with no door here", async () => {
    const p = await open({ config: { favourites: [] }, at: { rooms: { rooms: { Hall: {} } } } });
    check("asks for no devices", !p._draw);
    checkEq("and its scenes that would open one are scenes", p.buttons("Force"), ["Close", "Open"]);
});

await part("a house that refuses", async () => {
    let p = await open({ at: { scenes: 401 } });
    await p.pass(0);
    checkEq("it has answered, and that is said", [p.title(), p.line(), p.went], ["The house refused this device's key.", "", ""]);
    await p.pass(10500);
    p.at_.scenes = LIST;
    await p.pass(10500);
    checkEq("once or twice is a hiccup", [p.title(), p.line(), p.went], ["Press a scene to run it.", "Eight scenes, by room.", ""]);
    p.at_.scenes = 401;
    await p.pass(40000);
    checkEq("with a list, the list stays and the line says it", [p.title(), p.line(), p.has("#scenes .d-row"), p.went], ["Press a scene to run it.", "The house refused this device's key.", true, ""]);
    await p.pass(21000);
    checkIs("three in a row lead to pairing", p.went, "index.html");
    p = await open({ at: { scenes: 401 } });
    for (let i = 0; i < 4; i++) {
        await p.pass(i ? 50500 : 10500);                     // refused twice
        p.at_.scenes = LIST;
        await p.pass(10500);                                 // and answered
        p.at_.scenes = 401;
    }
    checkIs("a good answer between them begins the count again", p.went, "");
    p = await open();
    await p.readings(HOUSE());
    p.at_.scenes = 401;
    for (let i = 0; i < 12; i++) { await p.pass(10000); await p.readings(HOUSE()); }
    checkEq("and so do readings that come by the same key", [p.went, p.asked.filter(a => a[0] === "scenes").length > 4], ["", true]);

    p = await open({ at: { scenes: { httpStatus: 403, ok: false, error: "the dashboards are not served over the Indigo reflector", reason: "reflector_blocked", lanURL: "http://192.0.2.10:8176/x" } } });
    await p.pass(100);
    checkIs("the reflector refused: the plugin's own sentence", p.title(), "The dashboards are not served over the Indigo reflector.");
    check("with the way in that works", p.one("#dash-refusal a").getAttribute("href") === "http://192.0.2.10:8176/x");
    await p.pass(300000);
    checkEq("which is no fault of the key, and is asked no more than once a minute", [p.went, p.asked.filter(a => a[0] === "scenes").length], ["", 6]);
});

await part("a house that is slow", async () => {
    const p = await open({ at: { scenes: new Promise(() => {}) } });
    await p.pass(1500);
    checkIs("not at once", p.line(), "");
    await p.pass(1000);
    checkEq("after two seconds it says that it is asking", [p.line(), p.has("#ans-title .d-skel")], ["Asking the house", true]);
});

await part("when all is not well", async () => {
    let p = await open({ at: { scenes: new TypeError("Failed to fetch") } });
    await p.pass(0);
    checkEq("nothing yet", [p.title(), p.line()], ["Cannot reach the house yet.", "Trying again."]);
    p.at_.scenes = LIST;
    await p.pass(10500);
    checkIs("asked again after ten seconds", p.title(), "Press a scene to run it.");
    const b = p.button("Run Loose");
    b.focus();
    p.at_.scenes = 503;
    await p.pass(60500);
    checkEq("a later miss leaves the list, and says so", [p.line(), p.button("Run Loose") === b, p.doc.activeElement === b], ["Cannot reach the house. Trying again.", true, true]);
    await p.press(b);
    checkEq("its buttons still send", p.commands, [["executeActionGroup", 21]]);
    p.at_.scenes = LIST;
    await p.pass(10500);
    checkIs("and it is over when it is over", p.line(), "Eight scenes, by room.");

    p = await open({ at: { rooms: 404 } });
    check("without the list of rooms the folders stand by name", p.all("#scenes h2").map(h => h.words).join() === "Garage,Hall,Sun Room,Other scenes" && p.line() === "Eight scenes, by folder.", p.line());
    p = await open({ at: { scenes: { ok: true, hidden: 0, folders: [] } } });
    checkEq("a house with none", [p.title(), p.line(), p.has("#scenes a")], ["There are no scenes yet.", "A scene is an action group in Indigo. Make one there and it is here within a minute.", false]);
    p = await open({ at: { scenes: { ok: true, hidden: 12, folders: [] } } });
    checkEq("all of them hidden", [p.title(), p.text("#scenes"), p.one("#scenes a").getAttribute("href")], ["All twelve scenes are hidden.", "Open Settings", "settings.html"]);
    p = await open({ config: { guestToken: "g", apiKey: "" } });
    checkEq("a guest is told, and nothing is asked", [p.title(), p.one("#scenes a").getAttribute("href"), p.asked, p.went], ["A guest cannot run scenes.", "index.html", [], ""]);
    p = await open({ at: { scenes: { ok: true, hidden: 0, folders: [{ name: "<b>x</b>", folder: true, scenes: [s(7, '"><script>x()</script>', "<i>y</i>")] }] } } });
    check("a name is words and never markup", !/<script>x|<b>x<|<i>y</.test(p.one("#scenes").innerHTML));
});

done("test_scenes_page");
