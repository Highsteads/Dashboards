// Filename:    test_scenes_view.mjs
// Description: Which scene stands in which row, and what the Scenes page says
//              (scenes-view.js, 3.114.0). First of all: whatever the scenes of
//              a house are called, each has one button that sends its own
//              number, and none is lost in the pairing.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_scenes_view.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";

const win = { console, setTimeout, clearTimeout, INDIGO_CONFIG: { serverTz: "Europe/London" } };
win.window = win;
vm.createContext(win);
["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "floorplan-view.js", "plan-view.js", "home-view.js", "scenes-view.js"].forEach(f => vm.runInContext(read(f), win, { filename: f }));
const V = win.ScenesView;

let id = 100;
const folder = (name, ...names) => ({ name, folder: !!name, scenes: names.map(n => (typeof n === "string" ? { id: ++id, name: n, about: "" } : n)) });
const model = (folders, rooms, favourites, hidden = 0) => V.page({ ok: true, folders, hidden }, rooms && { rooms }, favourites);
const rows = m => m.cards.map(c => [c.name, ...c.rows.map(r => r.name + ": " + r.buttons.map(b => b.label).join(" "))]);
// Every button of the page, by the scene it sends.
const sent = m => m.cards.flatMap(c => [...c.rows.flatMap(r => r.buttons.map(b => b.id)), ...c.doors.flatMap(d => d.scenes.map(s => s.id))]).sort((a, b) => a - b);
const given = folders => folders.flatMap(f => f.scenes.map(s => s.id)).sort((a, b) => a - b);

/* ── nothing is lost ─────────────────────────────────────────────── */
{
    const odd = [folder("Den", "Off", "On", "Den", "Den On", "Den Off", "Fan 5%", "Fan 5 %", "Fan 100%", "Fan On", "fan off", "Fan Off", "Film", "film", "", "  ", "100%", "Up Up", "Up", "Open Close"),
        folder("Study", "Film", "Fan_Off", "Fan_On", "__proto__ On", "constructor", "toString Off", "x".repeat(300), "Lamp On", "Lamp On", "Lamp On"),
        folder("Empty"), folder("", "Loose", "Loose Stop", "Loose Start", "Blind Up", "Blind Down", "Blind 50%"),
        folder("Many", ...Array.from({ length: 200 }, (_, i) => `Thing ${i % 23} ${["On", "Off", i % 101 + "%", "Go"][i % 4]}`))];
    const m = model(odd);
    checkEq("every scene has one button, and it sends its own number", sent(m), given(odd));
    checkIs("and all are counted", m.total, given(odd).length);
    check("no row has two buttons of one name", m.cards.every(c => c.rows.every(r => new Set(r.buttons.map(b => b.label)).size === r.buttons.length)));
    check("no row is without a name, no button without its scene's", m.cards.every(c => c.rows.every(r => r.name && r.buttons.every(b => /^Run \S/.test(b.say)))));
    check("no two rows answer to one key", new Set(m.cards.flatMap(c => c.rows.map(r => r.key))).size === m.cards.flatMap(c => c.rows).length);
    check("an empty folder has no card", !m.cards.some(c => c.name === "Empty"));
}

/* ── pairs ───────────────────────────────────────────────────────── */
checkEq("one row for what differs in the last word: off, the figures as they rise, on", rows(model([folder("Sun Room", "Sun Room Fan 100%", "Sun Room Fan 33%", "Sun Room Fan On", "Sun Room Fan 66%", "Sun Room Fan Off")])),
    [["Sun Room", "Fan: Off 33% 66% 100% On"]]);
checkEq("what stops comes before what starts", rows(model([folder("Yard", "Gate Open", "Gate Close", "Pump Start", "Pump Stop", "Blind Up", "Blind Down")])), [["Yard", "Blind: Down Up", "Gate: Close Open", "Pump: Stop Start"]]);
checkEq("a last word in the middle of a name makes no pair, nor does one with nothing to pair with",
    rows(model([folder("Den", "Light Off-No Test", "Light On-No Test", "Lamp On", "Film", "Film Late", "Film Early")])), [["Den", "Film: Run", "Film Early: Run", "Film Late: Run", "Lamp On: Run", "Light Off-No Test: Run", "Light On-No Test: Run"]]);
checkEq("two that are alike to the last word keep a row each", rows(model([folder("Den", "Lamp On", "Lamp On", "Lamp Off")])), [["Den", "Lamp: Off On", "Lamp On: Run"]]);
checkEq("a pair is by folder", rows(model([folder("Attic", "Lamp On"), folder("Den", "Lamp Off")])), [["Attic", "Lamp On: Run"], ["Den", "Lamp Off: Run"]]);
checkEq("a screen reader has the whole of Indigo's name", model([folder("Den", "Den_Lamp_On", "Den Lamp Off")]).cards[0].rows[0].buttons.map(b => b.say), ["Run Den Lamp Off", "Run Den Lamp On"]);

/* ── names ───────────────────────────────────────────────────────── */
checkEq("the folder's name is not said twice, nor taken away where nothing would be left", ["Den film", "den Lights", "Den", "Den On", "Denmark", "Movie_Night__late", "iMac Sleep"].map(n => V.without(V.plain(n), "Den")),
    ["Film", "Lights", "Den", "Den On", "Denmark", "Movie Night late", "iMac Sleep"]);
checkEq("and a pair that is nothing but the folder keeps it", rows(model([folder("Garden", "Garden On", "Garden Off")])), [["Garden", "Garden: Off On"]]);

/* ── folders ─────────────────────────────────────────────────────── */
{
    const rooms = { "Living Room": {}, Den: {}, Kitchen: {} };
    const m = model([folder("Alarms", "A"), folder("kitchen", "B"), folder("Living Room", "C"), folder("Zoo", "D"), folder("Den", "E"), folder("", "F"), folder("beta", "G")], rooms);
    checkEq("rooms first, in the order of Every room, then by name, and those in no folder last", m.cards.map(c => c.name), ["Living Room", "Den", "kitchen", "Alarms", "beta", "Zoo", "Other scenes"]);
    checkEq("the sentence says what the page is for, and the line under it counts scenes, not rows", V.answer(m, []), { title: "Press a scene to run it.", line: "Seven scenes, by room. You are not asked first." });
    checkIs("no folder is a room", V.answer(model([folder("A", "x"), folder("B", "y")]), []).line, "Two scenes, by folder. You are not asked first.");
    checkEq("one alone", V.answer(model([folder("", "x")]), []), { title: "Press the scene to run it.", line: "One scene. You are not asked first." });
    checkIs("more than twelve are a figure", V.answer(model([folder("", ...Array.from({ length: 34 }, (_, i) => "s" + i))]), []).line, "34 scenes. You are not asked first.");
}

/* ── what a scene does ───────────────────────────────────────────── */
{
    const s = (i, name, about) => ({ id: i, name, about });
    const about = (list, fav) => model([{ name: "Den", folder: true, scenes: list }], null, fav).cards[0].rows.map(r => r.about);
    checkEq("Indigo's own words, and whether it is on Home", about([s(1, "Film", "Dim and quiet."), s(2, "Tea", ""), s(3, "Zzz", "Off.")], [{ type: "scene", id: 1 }, { type: "scene", id: 2 }]), ["Dim and quiet. On Home", "On Home", "Off."]);
    checkEq("of a pair each says its own", about([s(1, "Lamp On", "Half bright."), s(2, "Lamp Off", "Out at once.")]), ["Off: Out at once. On: Half bright"]);
    checkEq("unless both say the same", about([s(1, "Lamp On", "The lamp."), s(2, "Lamp Off", "The lamp.")]), ["The lamp."]);
    checkEq("or one says nothing: then whose words they are is said", about([s(1, "Lamp On", "Half bright."), s(2, "Lamp Off", "")]), ["On: Half bright"]);
}

/* ── doors ───────────────────────────────────────────────────────── */
{
    const garage = { deviceId: 40, openAction: 1, closeAction: 2, label: "Garage door" }, front = { type: "door", id: 41, lockId: 42, openAction: 3, label: "Front door" };
    const rooms = { Garage: { doors: [garage] }, Hall: { doors: [garage] } };
    const list = [{ name: "Garage", folder: true, scenes: [{ id: 1, name: "Garage Force Open" }, { id: 2, name: "Garage Force Close" }, { id: 5, name: "Garage Lamp On" }] }, { name: "Locks", folder: true, scenes: [{ id: 3, name: "Unlatch" }] }];
    let m = model(list, rooms, [front, { type: "door", id: 40, openAction: 1, closeAction: 2 }]);
    checkEq("a door stands once, where its scene is kept, and its scenes have no row of their own", m.cards.map(c => [c.name, c.doors.map(d => d.id + " " + d.scenes.map(s => s.way + s.id)), c.rows.map(r => r.name)]),
        [["Garage", ["40 close2,open1"], ["Lamp On"]], ["Locks", ["41 open3"], []]]);
    checkEq("no scene is lost to a door", sent(m), [1, 2, 3, 5]);
    checkIs("all are still counted", m.total, 4);
    m = model(list, { Garage: { doors: [garage, { deviceId: 50, openAction: 1, closeAction: 2, label: "Second" }] } });
    checkEq("two doors that share their scenes keep a row each", m.cards[0].doors.map(d => d.id), [40, 50]);
    checkEq("and their scenes keys of their own", new Set(m.cards[0].doors.flatMap(d => d.scenes.map(s => s.key))).size, 4);
    m = model([{ name: "Garage", folder: true, scenes: [{ id: 2, name: "Shut it" }] }], rooms);
    checkEq("a door whose opening scene is hidden stands where the closing one is", m.cards[0].doors[0].scenes.map(s => s.way), ["close"]);
    checkEq("and its own row has no action for the hidden one, while the room's entry is as it was", [m.cards[0].doors[0].cfg.openAction, m.cards[0].doors[0].cfg.closeAction, garage.openAction], [0, 2, 1]);
    checkEq("a relay, which has no scene, is no row here", model(list, { Garage: { doors: [{ pulseRelay: 9, statusContactId: 8 }] } }).cards[0].doors, []);
    const says = l => { const a = V.answer(m, l.map(([name, words, sure, bad]) => ({ name, reads: { words, sure, bad } }))); return a.title; };
    checkEq("a door open is said first, then one unlocked, then one that cannot be read; one shut is not news",
        [says([["Garage door", "Open", true, true]]), says([["Garage door", "Open", true, true], ["Back door", "Open", true, true]]), says([["Garage door", "Closed", true], ["Front door", "Unlocked", true, true]]),
         says([["Garage door", "No answer", false, true]]), says([["Garage door", "Closed", true, false]]), says([["Garage door", "", false, false]])],
        ["The garage door is open.", "The garage door and the back door are open.", "The front door is unlocked.", "Cannot tell if the garage door is shut.", "Press the scene to run it.", "Press the scene to run it."]);
    checkEq("one stuck part way is known not to be shut: after one that is open, before one unlocked and one that cannot be read",
        [says([["Garage door", "Stuck part way. Check it.", false, true]]), says([["Side gate", "No answer", false, true], ["Front door", "Unlocked", true, true], ["Garage door", "Stuck part way. Check it.", false, true]]),
         says([["Garage door", "Stuck part way. Check it.", false, true], ["Back door", "Open", true, true]])],
        ["The garage door is stuck part way.", "The garage door is stuck part way.", "The back door is open."]);
    checkEq("how a door stands, in the word of its scene", [["Open", true], ["Unlocked", true], ["Shut", true], ["Locked", true], ["Opening", false], ["", false]].map(([words, sure]) => V.stands({ words, sure })), ["open", "open", "close", "close", "", ""]);
    checkEq("what is asked", [V.ask("open", "Garage door", {}), V.ask("close", "Garage door", { moving: true })],
        ["Open the garage door? The page cannot tell whether it is open now.", "Close the garage door? It is moving now."]);
}

/* ── the columns ─────────────────────────────────────────────────── */
{
    const cards = (...rows) => rows.map((n, i) => ({ name: "c" + i, rows: Array(n).fill({}), doors: [] })), cut = (l, n) => V.columns(l, n).map(c => c.map(x => x.name).join(" "));
    const long = cards(2, 12, 3, 3, 2, 4, 1, 3);
    checkEq("the cards fill the columns from the top, in their order, a long one leaving no hole beside it", cut(long, 3), ["c0 c1", "c2 c3 c4", "c5 c6 c7"]);
    checkEq("one column holds them all, and there are no more columns than cards", [cut(long, 1), cut(cards(3, 1), 3), cut([], 3)], [["c0 c1 c2 c3 c4 c5 c6 c7"], ["c0", "c1"], []]);
    // Against every way of cutting them: nobody can make the tallest column shorter.
    const tall = l => l.reduce((s, c) => s + 72 + 64 * c.rows.length, 0);
    let seed = 7;
    const any = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, wrong = [];
    for (let t = 0; t < 200; t++) {
        const l = cards(...Array.from({ length: 1 + any(9) }, () => 1 + any(12))), mine = V.columns(l, 3);
        let least = Infinity;
        for (let a = 0; a <= l.length; a++) for (let b = a; b <= l.length; b++) least = Math.min(least, Math.max(tall(l.slice(0, a)), tall(l.slice(a, b)), tall(l.slice(b))));
        if (Math.max(...mine.map(tall)) !== least || mine.flat().map(c => c.name).join() !== l.map(c => c.name).join() || mine.length > 3) wrong.push(l.map(c => c.rows.length));
    }
    checkEq("the tallest is as short as can be, and no card is lost or out of its place", wrong, []);
    const door = cards(1, 1, 1, 1);
    door[0].rows = []; door[0].doors = [{}];
    checkEq("a door counts with the fold under it", [cut(cards(1, 1, 1), 2), cut([door[0], door[1], door[2]], 2)], [["c0 c1", "c2"], ["c0", "c1 c2"]]);
    checkEq("the fold says which way it goes, or that it has both", [["close"], ["open"], ["close", "open"]].map(V.foldWords), ["Close it anyway", "Open it anyway", "Open or close it anyway"]);
}

/* ── a list that the house will not give ─────────────────────────── */
checkEq("a refusal is said in the plugin's words where it has some, and anything else is no refusal",
    [{ status: 401, body: { error: "x" } }, { status: 403, body: { error: "not from there." } }, { status: 403, body: null }, { status: 403 }, { status: 500, body: { error: "x" } }, { status: 0 }, null].map(V.refused),
    ["The house refused this device's key.", "Not from there.", "The house refused this device's key.", "The house refused this device's key.", "", "", ""]);

/* ── nothing to press ────────────────────────────────────────────── */
checkEq("none in the house, and all of them hidden, are two things", [V.none(model([])).title, V.none(model([], null, [], 12)).title, V.none(model([], null, [], 1)).title, !!V.none(model([])).settings],
    ["There are no scenes yet.", "All twelve scenes are hidden.", "The only scene is hidden.", false]);
checkEq("how many are hidden", [0, 1, 4].map(V.hiddenWords), ["", "One scene is hidden.", "Four scenes are hidden."]);

done("test_scenes_view");
