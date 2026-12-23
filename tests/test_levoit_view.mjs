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
const v = V.view(purifier());
checkEq("PM2.5", v.pm25, 4);
checkEq("band from the purifier's own verdict", [v.band, v.bandWords], ["good", "Excellent"]);
checkEq("moderate", V.view(purifier({ airQuality: 3 })).band, "moderate");
checkEq("poor", [V.view(purifier({ airQuality: 4 })).band, V.view(purifier({ airQuality: 4 })).bandWords], ["poor", "Poor"]);
checkEq("unknown verdict", [V.view(purifier({ airQuality: 0 })).band, V.view(purifier({ airQuality: 0 })).bandWords],
        ["unknown", "Not known yet"]);
checkEq("offline is grey whatever the last verdict", V.view(purifier({ deviceOnline: false })).band, "unknown");
check("an error state is offline too", !V.view(purifier({}, { errorState: "offline" })).online);
checkEq("on comes from the relay's onState", V.view(purifier({}, { onState: false })).on, false);
checkEq("filter low under 10%", [V.view(purifier({ filterLife: 9 })).filterLow, V.view(purifier({ filterLife: 10 })).filterLow],
        [true, false]);
checkEq("filter clamped", V.view(purifier({ filterLife: 140 })).filter, 100);
checkEq("string booleans are read too", [V.view(purifier({ childLock: "True" })).childLock,
                                         V.view(purifier({ displayOn: "False" })).display], [true, false]);
checkEq("a missing PM2.5 is null, not 0", V.view(purifier({ pm25: "" })).pm25, null);

// ── presses ──
const sent = (command, value, ago = 0) => ({ command, value, sentAt: NOW - ago });
function sent0(command, value) { return sent(command, value); }
check("fan speed confirmed when the state reads it", V.confirmed(V.view(purifier({ fanLevel: 3 })), sent("fanSpeed", "3")));
check("fan speed not yet", !V.confirmed(v, sent("fanSpeed", "3")));
check("mode", V.confirmed(V.view(purifier({ mode: "sleep" })), sent("mode", "sleep")));
check("auto setting", V.confirmed(v, sent("autoPreference", "efficient")));
check("child lock on", V.confirmed(V.view(purifier({ childLock: true })), sent("childLock", "on")));
check("display off", V.confirmed(V.view(purifier({ displayOn: false })), sent("display", "off")));
check("power off", V.confirmed(V.view(purifier({}, { onState: false })), sent("power", false)));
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
    const c4 = V.view(purifier(st));
    checkEq("Core 400S modes, labelled as before", c4.modes, [["auto", "Auto"], ["manual", "Manual"], ["sleep", "Sleep"]]);
    checkEq("Core 400S speeds", [c4.fanLevels, c4.fanMax], [[1, 2, 3, 4], 4]);
    checkEq("Core 400S automatic settings", c4.autoPrefs, [["default", "Default"], ["efficient", "Efficient"], ["quiet", "Quiet"]]);
}
const vital = V.view(purifier(caseStates("Vital 100S")));
checkEq("Vital 100S offers pet mode", vital.modes.map(m => m[1]), ["Auto", "Manual", "Sleep", "Pet"]);
const everest = V.view(purifier(Object.assign({ mode: "turbo", fanLevel: 3 }, caseStates("Everest Air"))));
checkEq("Everest Air offers turbo and three speeds", [everest.modes.map(m => m[1]), everest.fanLevels, everest.fanMax],
        [["Auto", "Manual", "Sleep", "Turbo"], [1, 2, 3], 3]);
check("turbo is confirmed when the state reads it", V.confirmed(everest, sent0("mode", "turbo")));
check("pet is confirmed when the state reads it", V.confirmed(V.view(purifier(Object.assign({ mode: "pet" }, caseStates("Vital 100S")))), sent0("mode", "pet")));
checkEq("Core 200S has no automatic mode", V.view(purifier(caseStates("Core 200S"))).modes.map(m => m[0]), ["manual", "sleep"]);
checkEq("LV-PUR131S has no automatic settings to offer", V.view(purifier(caseStates("LV-PUR131S"))).autoPrefs, []);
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
      && V.view(purifier({ supportedModes: "None", supportedFanLevels: "None" })).modes.map(m => m[0]).join() === "auto,manual,sleep");
check("each list is the purifier's own, not shared", V.view(purifier(caseStates("Vital 100S"))).modes !== V.MODES
      && V.view(purifier()).modes !== V.MODES);

// ── the page sends only what the server allows ──
const html = fs.readFileSync(path.join(PAGES, "levoit.html"), "utf8");
check("page loads its view and the chart", html.includes('<script src="levoit-view.js">') && html.includes('<script src="chart.umd.min.js">'));
check("power goes through turnOn / turnOff", /indigo\.turnOn\(id\)/.test(html) && /indigo\.turnOff\(id\)/.test(html));
check("every other control goes through levoitControl", html.includes('DashUI.message("levoitControl"'));
check("controls pass the PIN / guest gate first", /indigo\.gateAny\(\[id\]\)/.test(html));
check("device names are escaped", html.includes("esc(v.name)") && html.includes("esc(d.name)"));
check("no device id is hard-coded", !/deviceId:\s*\d/.test(html));

// ── the list of pages ──
const DashNav = (await import("node:module")).createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
const listed = cfg => DashNav.pages(cfg).map(p => p.href);
check("the list of pages has Air", DashNav.page("levoit.html").name === "Air");
check("and leaves it out without the Levoit plugin",
      listed({}).includes("levoit.html") && !listed({ levoitAvailable: false }).includes("levoit.html"));
const icons = fs.readFileSync(path.join(PAGES, "dashboards-icons.js"), "utf8");
check("the purifier icon exists", /\n\s*purifier:\s*'M/.test(icons));

// ── press feedback (CliveS, 24-10-2026: red and blue, no dotted outline) ──
// The colours are the shared button's since the new look (22-12-2026); what
// each button is given is checked on the drawn card, below.
const blocks = fs.readFileSync(path.join(PAGES, "dashboards-blocks.css"), "utf8");
check("the selected setting is solid blue", /\.d-btn\[aria-pressed=true\]\{background:var\(--accent\)/.test(blocks));
check("a pressed button is solid red", /\.d-btn\.d-waiting\{background:var\(--waiting\)/.test(blocks));
check("a flicked switch is red while it waits", /\.toggle\.waiting \.slider/.test(html));
check("no dotted or dashed outline", !/dashed|dotted/.test(html));
check("a repeat of the press on its way is ignored", /const busy = \(_press\[id\] \|\| \{\}\)\[command\];/.test(html) && /busy && String\(busy\.value\) === String\(value\)/.test(html));
check("each control keeps its own press, so two quick presses both stay red", /\(_press\[id\] = _press\[id\] \|\| \{\}\)\[command\] =/.test(html));

// ── the page draws each purifier's own lists (3.77.0) ──
check("modes, speeds and automatic settings come from the purifier's view",
      html.includes("v.modes.map(") && html.includes("v.fanLevels.map(") && html.includes("v.autoPrefs.map("));
check("never from the fixed lists", !/V\.(MODES|FAN_LEVELS|AUTO_PREFS)\.map\(/.test(html));
check("the speed note counts the purifier's own speeds", html.includes("of ${v.fanMax}") && !html.includes(" of 4. "));
check("no automatic-settings row for a purifier without any", /v\.autoPrefs\.length/.test(html));

// ── the card itself, drawn by the page's own mainCard ──
function pageFunction(name) {
    const i = html.indexOf(`    function ${name}(`);
    return html.slice(i, html.indexOf("\n    }\n", i) + 7);
}
const cardCtx = { V };
vm.createContext(cardCtx);
vm.runInContext("const _said = {}; function esc(s) { return String(s); }\n" + pageFunction("mainCard")
                + "\nthis.mainCard = mainCard;", cardCtx);
const card = states => cardCtx.mainCard(V.view(purifier(Object.assign({ mode: "auto" }, states))), {});
const noSpeeds = card({ supportedModes: "auto,manual", supportedFanLevels: "", supportedAutoPreferences: "" });
check("published lists with no speeds draw no speed row", !noSpeeds.includes("Fan speed") && !noSpeeds.includes(" of 0"));
check("and still draw the modes", noSpeeds.includes('data-val="manual"'));
const noModes = card({ supportedModes: "", supportedFanLevels: "1,2,3", supportedAutoPreferences: "" });
check("published lists with no modes draw no mode row", !noModes.includes(">Mode<") && noModes.includes("Fan speed"));
const core400 = card(caseStates("Core 400S"));
check("a Core 400S card has both rows and counts to 4",
      core400.includes(">Mode<") && core400.includes("Fan speed") && core400.includes("speed 2 of 4."));

const drawnButtons = (states, pending) => Object.fromEntries([...cardCtx.mainCard(V.view(purifier(Object.assign({ mode: "auto" }, states))), pending || {})
    .matchAll(/<button class="([^"]*)" data-cmd="mode" data-val="(\w+)"[^>]*aria-pressed="(\w+)"/g)].map(m => [m[2], (m[1].includes("d-waiting") ? "red" : "") + (m[3] === "true" ? "blue" : "")]));
checkEq("the setting it is on is the blue one", drawnButtons({}), { auto: "blue", manual: "", sleep: "" });
checkEq("a press on its way is red, and nothing in its row is blue", drawnButtons({}, { mode: { command: "mode", value: "manual", sentAt: 0 } }),
        { auto: "", manual: "red", sleep: "" });

// A week with a day at no known price has only part of a price: show the energy.
vm.runInContext("const _energy = {}; var window = {}; function esc(s) { return String(s); }\n" + pageFunction("money") + "\n" + pageFunction("kwh")
    + "\n" + pageFunction("energyBlock"), ctx);
const reply = unpriced => ({ plug: { id: 5, name: "Plug" }, today: null, rate: null,
    week: { kwh: 2.5, pence: 30, since: null, unpriced } });
vm.runInContext("_energy[1] = " + JSON.stringify(reply(true)), ctx);
const part = vm.runInContext("energyBlock({ id: 1 })", ctx);
check("an unpriced week shows its energy", part.includes(">2.5 kWh<") && !part.includes("30p"), part);
vm.runInContext("_energy[1] = " + JSON.stringify(reply(false)), ctx);
const whole = vm.runInContext("energyBlock({ id: 1 })", ctx);
check("a priced week shows the money and the energy", whole.includes(">30p<") && whole.includes("2.5 kWh"), whole);
check("a whole week says nothing about missing days", !whole.includes("not recorded"), whole);
const gapped = n => { const r = reply(false); r.week.missing = n;
    vm.runInContext("_energy[1] = " + JSON.stringify(r), ctx); return vm.runInContext("energyBlock({ id: 1 })", ctx); };
check("one unrecorded day is said", gapped(1).includes("2.5 kWh, 1 day not recorded<"), gapped(1));
check("and two", gapped(2).includes("2.5 kWh, 2 days not recorded<"), gapped(2));

// Each PM2.5 point stands at the middle of its own slot on a time axis; the
// points used to be spread evenly, so a gap moved every later one.
async function chart(res, hours) {
    let config = null;
    const el = { hidden: false, textContent: "" };
    const chartCtx = vm.createContext({ console, Date, Math, V,
        indigo: { getHistory: async () => res }, document: { getElementById: () => el, documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#000" }), DashUI: { chartRender: (_c, cfg) => { config = cfg; } } });
    vm.runInContext("const _histAt = {}, _histReq = {}, _hours = { 1: " + hours + " }; \n"
        + html.slice(html.indexOf("    async function loadHistory("), html.indexOf("\n    </script>", html.indexOf("async function loadHistory("))), chartCtx);
    await vm.runInContext("loadHistory(1)", chartCtx);
    return config;
}
const now = 1000000;
const series = { now, bucketSeconds: 360, points: [{ t: 0, avg: 3, min: 2, max: 4 }, { t: 3600, avg: 5, min: 4, max: 6 },
                                                   { t: now - 100, avg: 1, min: 1, max: 1 }] };
const drawn = await chart(series, 24);
const xs = drawn.data.datasets[2].data.map(p => p.x);
check("points stand at the middle of their slots", JSON.stringify(xs.slice(0, 2)) === "[180000,3780000]", JSON.stringify(xs));
check("and never past now", xs[2] === now * 1000, xs[2]);
check("all three lines share the times", drawn.data.datasets.every(d => d.data.map(p => p.x).join() === xs.join()));
check("with their own values", drawn.data.datasets[0].data[1].y === 6 && drawn.data.datasets[1].data[1].y === 4
      && drawn.data.datasets[2].data[1].y === 5);
const axis = drawn.options.scales.x;
check("on a time axis over the range asked for", axis.type === "linear" && !drawn.data.labels
      && axis.min === (now - 24 * 3600) * 1000 && axis.max === now * 1000);
const at = new Date(2026, 11, 21, 14, 5).getTime();
check("a day's ticks are times", axis.ticks.callback(at) === "2:05pm", axis.ticks.callback(at));
const marks = span => { const scale = { min: at - span * 3600e3, max: at, ticks: [] };
    return { scale, build: c => { c.options.scales.x.afterBuildTicks(scale); return scale.ticks.map(t => new Date(t.value)); } }; };
const hourly = marks(24).build(drawn);
check("ticks stand on whole fourth hours", hourly.length === 6 && hourly.every(d => d.getMinutes() === 0 && d.getHours() % 4 === 0),
      hourly.join());
const daily = marks(168).build(await chart(series, 168));
check("and on midnights over a week", daily.length === 7 && daily.every(d => d.getHours() === 0 && d.getMinutes() === 0), daily.join());
check("the tooltip says when", drawn.options.plugins.tooltip.callbacks.title([{ parsed: { x: at } }]) === "Mon 21 Dec, 2:05pm");
check("a week's ticks are dates", (await chart(series, 168)).options.scales.x.ticks.callback(at) === "21 Dec");

done("levoit view");
