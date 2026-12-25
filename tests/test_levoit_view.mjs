// Filename:    test_levoit_view.mjs
// Description: Node contract test for LevoitView (levoit-view.js), the Air
//              page's decisions (3.63.0), and Air in the list of pages. The device
//              fixture is shaped exactly as the Levoit Purifier plugin 1.0.0
//              writes its states (levoit_logic.decode), as the v2 API returns
//              a relay device.
//              From 3.77.0 also each purifier's own modes, speeds and
//              automatic settings, from tests/fixtures/levoit_lists.json.
// Author:      CliveS & Claude Opus 5.5
// Date:        07-12-2026; 1.2 the drawn card, none, constructor
// Version:     1.2
//
// Run: node tests/test_levoit_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COST, NOW as NOON, openAir, plug, purifier as purifierOf } from "./lib/weather-air.mjs";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "levoit-view.js"), "utf8"), ctx);
const V = ctx.window.LevoitView;

function purifier(states = {}, top = {}) {
    return Object.assign({
        id: 4100, name: "Bedroom Purifier", enabled: true, errorState: "", onState: true,
        pluginId: "com.clives.indigoplugin.levoit", deviceTypeId: "levoitPurifier",
        states: Object.assign({
            onOffState: true, mode: "auto", fanLevel: 2, pm25: 4, airQuality: 1,
            airQualityText: "excellent", filterLife: 87, childLock: false, displayOn: true,
            autoPreference: "efficient", deviceOnline: true, lastUpdate: "2026-10-24 13:30:05",
        }, states),
    }, top);
}
const lamp = { id: 7, name: "Lamp", states: { onOffState: true, brightnessLevel: 50 } };
const NOW = new Date(2026, 9, 24, 13, 32, 10).getTime();

// ── finding purifiers ──
checkEq("finds a purifier by its states, not its id", V.purifiers([lamp, purifier()]).map(d => d.id), [4100]);
checkEq("none on an install without one", V.purifiers([lamp]).length, 0);
checkEq("copes with nothing", V.purifiers(undefined).length, 0);
checkEq("several are sorted by name",
        V.purifiers([purifier({}, { id: 2, name: "Study" }), purifier({}, { id: 1, name: "Bedroom" })]).map(d => d.name),
        ["Bedroom", "Study"]);

// ── reading one ──
const v = V.view(purifier(), NOW);
checkEq("PM2.5", v.pm25, 4);
checkEq("band from the purifier's own verdict", [v.band, v.bandWords], ["good", "Excellent"]);
checkEq("moderate", V.view(purifier({ airQuality: 3 }), NOW).band, "moderate");
checkEq("poor", [V.view(purifier({ airQuality: 4 }), NOW).band, V.view(purifier({ airQuality: 4 }), NOW).bandWords], ["poor", "Poor"]);
checkEq("unknown verdict", [V.view(purifier({ airQuality: 0 }), NOW).band, V.view(purifier({ airQuality: 0 }), NOW).bandWords],
        ["unknown", "Not known yet"]);
checkEq("offline is grey whatever the last verdict", V.view(purifier({ deviceOnline: false }), NOW).band, "unknown");
check("an error state is offline too", !V.view(purifier({}, { errorState: "offline" }), NOW).online);
checkEq("on comes from the relay's onState", V.view(purifier({}, { onState: false }), NOW).on, false);
checkEq("filter low under 10%", [V.view(purifier({ filterLife: 9 }), NOW).filterLow, V.view(purifier({ filterLife: 10 }), NOW).filterLow],
        [true, false]);
checkEq("filter clamped", V.view(purifier({ filterLife: 140 }), NOW).filter, 100);
checkEq("string booleans are read too", [V.view(purifier({ childLock: "True" }), NOW).childLock,
                                         V.view(purifier({ displayOn: "False" }), NOW).display], [true, false]);
checkEq("a missing PM2.5 is null, not 0", V.view(purifier({ pm25: "" }), NOW).pm25, null);

// ── presses ──
const sent = (command, value, ago = 0) => ({ command, value, sentAt: NOW - ago });
function sent0(command, value) { return sent(command, value); }
check("fan speed confirmed when the state reads it", V.confirmed(V.view(purifier({ fanLevel: 3, mode: "manual" }), NOW), sent("fanSpeed", "3")));
check("  but not while Auto happens to run at it: a speed puts the purifier in manual", !V.confirmed(V.view(purifier({ fanLevel: 3, mode: "auto" }), NOW), sent("fanSpeed", "3")));
check("a press that takes another back is not done by the reading that was there", !V.confirmed(v, { ...sent("mode", "auto"), from: v.lastUpdate }) && V.confirmed(v, { ...sent("mode", "auto"), from: "2026-10-24 13:29:05" }));
check("fan speed not yet", !V.confirmed(v, sent("fanSpeed", "3")));
check("mode", V.confirmed(V.view(purifier({ mode: "sleep" }), NOW), sent("mode", "sleep")));
check("auto setting", V.confirmed(v, sent("autoPreference", "efficient")));
check("child lock on", V.confirmed(V.view(purifier({ childLock: true }), NOW), sent("childLock", "on")));
check("display off", V.confirmed(V.view(purifier({ displayOn: false }), NOW), sent("display", "off")));
check("power off", V.confirmed(V.view(purifier({}, { onState: false }), NOW), sent("power", false)));
checkEq("waiting inside 45 s", V.pressStatus(v, sent("mode", "sleep", 10000), NOW), "waiting");
checkEq("late after 45 s", V.pressStatus(v, sent("mode", "sleep", 46000), NOW), "late");
checkEq("nothing to say once it has taken", V.pressStatus(v, sent("mode", "auto", 46000), NOW), null);
checkEq("nothing to say with no press", V.pressStatus(v, undefined, NOW), null);

// ── "read 2 minutes ago" ──
checkEq("minutes, rounded down", V.updatedWords("2026-10-24 13:30:05", NOW), "2 minutes ago");
checkEq("singular", V.updatedWords("2026-10-24 13:31:05", NOW), "1 minute ago");
checkEq("just now", V.updatedWords("2026-10-24 13:31:50", NOW), "just now");
checkEq("hours", V.updatedWords("2026-10-24 10:30:05", NOW), "3 hours ago");
checkEq("no stamp", V.updatedWords("", NOW), "");

// ── each purifier's own lists (3.77.0) ──
// The same cases test_levoit_control.py runs through dash_common.levoit_lists,
// so the page and the server read the Levoit plugin's lists by one rule.
const LISTS = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "levoit_lists.json"), "utf8"));
for (const c of LISTS.cases) {
    const got = V.lists(c.states);
    const want = c.published ? c : LISTS.fallback;
    checkEq("lists: " + c.name + " (published)", got.published, c.published);
    checkEq("lists: " + c.name + " (modes)", got.modes.map(m => m[0]), want.mode);
    checkEq("lists: " + c.name + " (speeds)", got.fanLevels.map(String), want.fanSpeed);
    checkEq("lists: " + c.name + " (automatic settings)", got.autoPrefs.map(m => m[0]), want.autoPreference);
}
checkEq("the fallback is the page's fixed lists", [V.MODES.map(m => m[0]), V.FAN_LEVELS.map(String), V.AUTO_PREFS.map(m => m[0])],
        [LISTS.fallback.mode, LISTS.fallback.fanSpeed, LISTS.fallback.autoPreference]);
const caseStates = name => LISTS.cases.find(c => c.name.startsWith(name)).states;

// The house's Core 400S: with lists published or not, the page is as before.
for (const st of [{}, caseStates("Core 400S")]) {
    const c4 = V.view(purifier(st), NOW);
    checkEq("Core 400S modes, labelled as before", c4.modes, [["auto", "Auto"], ["manual", "Manual"], ["sleep", "Sleep"]]);
    checkEq("Core 400S speeds", [c4.fanLevels, c4.fanMax], [[1, 2, 3, 4], 4]);
    checkEq("Core 400S automatic settings", c4.autoPrefs, [["default", "Default"], ["efficient", "Efficient"], ["quiet", "Quiet"]]);
}
const vital = V.view(purifier(caseStates("Vital 100S")), NOW);
checkEq("Vital 100S offers pet mode", vital.modes.map(m => m[1]), ["Auto", "Manual", "Sleep", "Pet"]);
const everest = V.view(purifier(Object.assign({ mode: "turbo", fanLevel: 3 }, caseStates("Everest Air"))), NOW);
checkEq("Everest Air offers turbo and three speeds", [everest.modes.map(m => m[1]), everest.fanLevels, everest.fanMax],
        [["Auto", "Manual", "Sleep", "Turbo"], [1, 2, 3], 3]);
check("turbo is confirmed when the state reads it", V.confirmed(everest, sent0("mode", "turbo")));
check("pet is confirmed when the state reads it", V.confirmed(V.view(purifier(Object.assign({ mode: "pet" }, caseStates("Vital 100S"))), NOW), sent0("mode", "pet")));
checkEq("Core 200S has no automatic mode", V.view(purifier(caseStates("Core 200S")), NOW).modes.map(m => m[0]), ["manual", "sleep"]);
checkEq("LV-PUR131S has no automatic settings to offer", V.view(purifier(caseStates("LV-PUR131S")), NOW).autoPrefs, []);
checkEq("a mode the page has no word for shows its own name", V.lists({ supportedModes: "auto,fresh_air", supportedFanLevels: "1" }).modes,
        [["auto", "Auto"], ["fresh_air", "Fresh air"]]);
checkEq("a mode named after an Object property gets its own label, not the prototype's",
        V.lists({ supportedModes: "auto,constructor", supportedFanLevels: "1" }).modes,
        [["auto", "Auto"], ["constructor", "Constructor"]]);
checkEq("an automatic setting named constructor is labelled as a word",
        V.lists({ supportedModes: "auto", supportedFanLevels: "1", supportedAutoPreferences: "constructor" }).autoPrefs,
        [["constructor", "Constructor"]]);
check("states reading None fall back to the fixed lists",
      V.lists({ supportedModes: "None", supportedFanLevels: "None" }).published === false
      && V.view(purifier({ supportedModes: "None", supportedFanLevels: "None" }), NOW).modes.map(m => m[0]).join() === "auto,manual,sleep");
check("each list is the purifier's own, not shared", V.view(purifier(caseStates("Vital 100S")), NOW).modes !== V.MODES
      && V.view(purifier(), NOW).modes !== V.MODES);

// ── the page sends only what the server allows ──
// What each control sends is seen on the page run whole, in test_air_card.mjs.
const html = fs.readFileSync(path.join(PAGES, "levoit.html"), "utf8"), cards = fs.readFileSync(path.join(PAGES, "air-card.js"), "utf8");
check("page loads its view, the cards and the shared chart, and no library", ["levoit-view.js", "air-card.js", "dashboards-charts.js"].every(f => html.includes('<script src="' + f + '">')) && !html.includes("chart.umd.min.js"));
check("power goes through turnOn / turnOff", /indigo\.turnOn\(id\)/.test(cards) && /indigo\.turnOff\(id\)/.test(cards));
check("every other control goes through levoitControl", cards.includes('DashUI.message("levoitControl"'));
check("controls pass the PIN / guest gate first", cards.indexOf("indigo.gateAny([id])") > 0 && cards.indexOf("indigo.gateAny([id])") < cards.indexOf('DashUI.message("levoitControl"'));
check("no device id is hard-coded", !/deviceId:\s*\d/.test(html + cards));

// ── the list of pages ──
const DashNav = (await import("node:module")).createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
const listed = cfg => DashNav.pages(cfg).map(p => p.href);
check("the list of pages has Air", DashNav.page("levoit.html").name === "Air");
check("and leaves it out without the Levoit plugin",
      listed({}).includes("levoit.html") && !listed({ levoitAvailable: false }).includes("levoit.html"));
const icons = fs.readFileSync(path.join(PAGES, "dashboards-icons.js"), "utf8");
check("the purifier icon exists", /\n\s*purifier:\s*'M/.test(icons));

// ── press feedback (CliveS, 24-10-2026: red and blue, no dotted outline) ──
const blocks = fs.readFileSync(path.join(PAGES, "dashboards-blocks.css"), "utf8");
check("the selected setting is solid blue", /\.d-choice button\[aria-pressed=true\][^{}]*\{[^}]*var\(--accent\)/.test(blocks));
check("a pressed button is solid red", /\.d-choice button\.d-waiting[^{}]*\{[^}]*var\(--waiting\)/.test(blocks));
check("a flicked switch is red while it waits", /\.d-sw\.d-waiting[^{}]*\{[^}]*var\(--waiting\)/.test(blocks));
check("no dotted or dashed outline", !/dashed|dotted/.test(html + cards));

// ── the page draws each purifier's own lists (3.77.0) ──
check("never from the fixed lists", !/\.(MODES|FAN_LEVELS|AUTO_PREFS)\b/.test(html + cards));
const page = await openAir([]);
const drawn = async (states, more) => { page.devices.splice(0, 1, purifierOf(states, more)); await page.beat(); return page; };
const names = command => page.all(`[data-air="${command}"]`).map(b => b.words);
await drawn({ supportedModes: "auto,manual", supportedFanLevels: "", supportedAutoPreferences: "" });
check("published lists with no speeds draw no speed row", !page.text("#set-4300").includes("Fan speed") && !page.text("#set-4300").includes("of 0"));
checkEq("and still draw the modes", names("mode"), ["Auto", "Manual"]);
check("no automatic-settings row for a purifier without any", !page.text("#set-4300").includes("How it runs in Auto"));
await drawn({ supportedModes: "", supportedFanLevels: "1,2,3", supportedAutoPreferences: "" });
check("published lists with no modes draw no mode row", !/ Mode /.test(page.text("#set-4300")) && page.text("#set-4300").includes("Fan speed"));
checkEq("the speeds are the purifier's own, and so is the count of them", [names("fanSpeed"), /speed 2 of 3\./.test(page.text("#set-4300"))], [["1", "2", "3"], true]);
await drawn(caseStates("Core 400S"));
check("a Core 400S card has both rows and counts to 4", / Mode /.test(page.text("#set-4300")) && page.text("#set-4300").includes("speed 2 of 4."));

// ── a week that is not whole ──
const week = async more => (await openAirWith(more)).text("#run-4300");
const openAirWith = async more => { const p = await openAir([purifierOf(), plug()], { cost: { ...COST, week: { kwh: 2.5, pence: 30, since: "", ...more } } }); await p.beat(); await p.pass(100); return p; };
check("an unpriced week shows its energy", /last 7 days 2\.5 kWh /.test(await week({ unpriced: true })));
const whole = await week({ unpriced: false });
check("a priced week shows the money and the energy", /last 7 days 30p, 2\.5 kWh /.test(whole), whole);
check("a whole week says nothing about missing days", !whole.includes("not recorded"), whole);
check("one unrecorded day is said", /1 day was not recorded/.test(await week({ missing: 1 })));
check("and two", /2 days were not recorded/.test(await week({ missing: 2 })));

// ── the chart: a reading stands where it was read, and a week is a week ──
{
    const end = NOON / 1000, pt = (ago, v) => ({ t: end - ago, last: v, lastT: end - ago, avg: v, min: v - 1, max: v + 1 });
    const spec = async (points, search = "") => { const p = await openAir([purifierOf()], { search, records: { pm25: hours => ({ ok: true, hours, bucketSeconds: hours * 15, now: end, points }) } }); await p.beat(); await p.pass(100); return p.drawn["dust-4300"]; };
    const day = await spec([pt(20 * 3600, 3), pt(3600, 9)]), line = day.marks[1].data;
    checkEq("the chart runs from a day ago to now", [day.x.from, day.x.to], [(end - 86400) * 1000, end * 1000]);
    check("nothing is drawn from before the first reading", line.filter(x => x.at < (end - 20.5 * 3600) * 1000).every(x => x.v === null) && line.some(x => x.v !== null));
    check("a change is drawn at its own hour, not spread evenly", line.find(x => x.at > (end - 3000) * 1000).v === 9 && line.filter(x => x.at < (end - 5400) * 1000 && x.v !== null).every(x => x.v === 3));
    checkEq("a week from a week ago", (await spec([pt(20 * 3600, 3)], "?days=7")).x.from, (end - 7 * 86400) * 1000);
}

done("levoit view");
