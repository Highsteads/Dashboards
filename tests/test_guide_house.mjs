// Filename:    test_guide_house.mjs
// Description: The made-up house of the guide's pictures (tools/guide_house).
//              It listens on this Mac alone and does nothing that it is asked
//              to do: every action that switches, saves or sends is refused and
//              kept. One moment is told the same way by every reply: the
//              devices, the energy, the plugs, the chart, the nights, the PIN
//              and the money agree, by day and in the evening, and the words
//              under two of the pictures count what is in them. No address
//              in it could be a real one.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0
//
// Run: node tests/test_guide_house.mjs   (exit 0 = pass)

import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { atMinute, config, isOn, PLUGS, spans, wattsOf } from "../tools/guide_house/house.mjs";
import { COMMANDS, world } from "../tools/guide_house/replies.mjs";
import { serve } from "../tools/guide_house/serve.mjs";
import { SHOTS } from "../tools/guide_house/shots.mjs";

const HERE = new URL(".", import.meta.url), TOOL = new URL("../tools/guide_house/", HERE), DAY = "2026-04-22";
const at = (h, m) => world(atMinute(DAY, h * 60 + m) + 20000), day = at(14, 30), evening = at(20, 30);
const near = (label, a, b, by) => check(label, Math.abs(a - b) <= by, `${a} and ${b}`);

console.log("\nit does nothing that it is asked to do");
const house = await serve(() => day), url = `http://127.0.0.1:${house.port}`, message = "/message/com.clives.indigoplugin.dashboards/";
const ask = async (path, body) => { const r = await fetch(url + path, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }); return [r.status, await r.text()]; };
const actions = [...fs.readFileSync(new URL("../Dashboards.indigoPlugin/Contents/Server Plugin/Actions.xml", HERE), "utf8").matchAll(/<Action id="(\w+)"/g)].map(m => m[1]);
const doers = actions.filter(a => /^(save|send|apply|burn|set)|(Control|Action|Delete|Mode|Boost|Relay|Deadline|Pin)$/.test(a));
check("the plugin's actions were read", actions.length > 30 && doers.length >= 12, `${actions.length}, ${doers.length}`);
checkEq("every action that does something is one the house refuses", doers.filter(a => !COMMANDS.has(a)), []);
checkEq("every command it refuses is an action of the plugin", [...COMMANDS].filter(a => !actions.includes(a)), []);
checkEq("and it has no answer to any of them", [...COMMANDS].filter(a => day.answer(a, {}) !== undefined), []);
for (const a of COMMANDS) checkEq(`${a} is refused`, (await ask(message + a + "/", { deviceId: 1 }))[0], 403);
checkEq("a switch is refused", (await ask("/v2/api/command", { message: "indigo.device.turnOn", objectId: 101 }))[0], 403);
checkEq("each is kept, for the run to tell of", house.held.length, COMMANDS.size + 1);
checkEq("a question it does not know is not made up on the spot", [(await ask(message + "noSuchThing/", {}))[0], (await ask("/no/such/page"))[0], house.unknown.length], [404, 404, 2]);
const [status, home] = await ask("/public/dashboards/index.html");
check("the pages are the bundle's own", status === 200 && home === fs.readFileSync(new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/index.html", HERE), "utf8"));
for (const s of ["../../../Info.plist", "..%2f..%2f..%2fInfo.plist"]) check(`nothing outside the pages: ${s}`, (await ask("/public/dashboards/" + s))[0] === 404);
for (const t of day.answer("trips").trips) {
    const drawn = [...(await ask(t.small))[1].matchAll(/text-anchor="middle"[^>]*>(H|\d)</g)].map(m => m[1]).sort(), told = [...new Set(t.words.lines.map(l => l.mark))].sort();
    checkEq(`the map of ${t.id} has the stops its words have`, drawn, told);
}
await house.close();

for (const [when, w] of [["2:30pm", day], ["8:30pm", evening]]) {
    console.log("\none moment, told once: " + when);
    const s = w.E.src.status, inverter = w.E.src.device.states, t = s.today_summary, listed = w.answer("changedSince", {}).devices;
    const flow = inverter.pvPowerWatts + inverter.gridPowerWatts - inverter.batteryPowerWatts - inverter.homePowerWatts;
    near("the power that comes in goes somewhere", flow, 0, 2);
    checkEq("the inverter and the status have one battery", inverter.batterySoc, s.battery.soc_pct);
    checkEq("the device list has it too", listed.find(d => d.id === w.E.src.device.id).states.batterySoc, s.battery.soc_pct);
    near("the day's energy adds up", t.pv_kwh + t.import_kwh + t.battery_discharge_kwh, t.export_kwh + t.home_kwh + t.battery_charge_kwh, 0.06);
    near("the two roofs make what the panels make", s.solar.strings.reduce((n, r) => n + r.w, 0), s.solar.power_w, 2);
    checkEq("the pages of plugs and of devices read one plug", listed.find(d => d.id === 506).states.curEnergyLevel, w.by[506].states.curEnergyLevel);
    const line = w.answer("historyQuery", { deviceId: 900, state: "batterySoc", hours: 24 }).points;
    near("the battery's line ends where the battery is", (line.at(-1).last ?? line.at(-1).avg), s.battery.soc_pct, 3);
    const bill = s.economics.whole_house.today;
    near("today's bill is its own sum", bill.electric_unit_gbp + bill.electric_standing_gbp + bill.gas_unit_gbp + bill.gas_standing_gbp, bill.bill_gbp, 0.011);
    checkEq("nothing wants somebody", [w.answer("homeInsights").insights, w.answer("lowBatteries").items], [[], []]);
}
check("it is evening when the pictures say so", evening.evening && !day.evening && isOn(102, evening.now) && !isOn(102, day.now));
checkEq("the same moment comes out the same twice", JSON.stringify(at(14, 30).list), JSON.stringify(day.list));

console.log("\nthe plugs use what their watts come to");
const yesterday = atMinute("2026-04-21", 0), costs = day.answer("plugCosts", {}).plugs;
for (const p of PLUGS.filter(p => p.on)) {
    const used = (from, to) => { let wh = 0; for (let t = from + 5000; t < to; t += 10000) wh += wattsOf(p, t) / 360; return wh / 1000; }, told = costs.find(c => c.id === p.id);
    near(`${p.name}: yesterday`, told.yesterday.kwh, used(yesterday, yesterday + 86400000), 0.003);
    near(`${p.name}: today so far`, told.today.kwh, used(yesterday + 86400000, day.now), 0.003);
    checkEq(`${p.name}: its device says the same`, day.by[p.id].states.energyToday, told.today.kwh);
}
for (const [id, plug] of [[520, 503], [521, 504]]) near(`${day.by[id].name}: its last run is what its plug would take`, day.by[id].states.lastCycleEnergyKwh, PLUGS.find(p => p.id === plug).on * day.by[id].states.lastCycleMinutes / 60000, 0.05);
for (const w of [day, evening]) for (const p of PLUGS) {
    const m = w.answer("mainsMeter", { id: p.id }).meter;
    checkEq(`${p.name}: its power factor is that of its own watts, volts and amps`, m.pf, m.volts * m.amps > 5 ? Math.round(1000 * m.watts / (m.volts * m.amps)) / 1000 : null);
}

console.log("\nthe nights keep to what the sensors saw");
for (const [when, w] of [["2:30pm", day], ["8:30pm", evening]]) for (const [key, id] of [["living", 202], ["bedroom", 207]]) {
    const room = w.answer("presenceData").rooms[key];
    for (const [ymd, n] of Object.entries(room.byDate)) {
        const on = (l, m) => l.some(([a, b]) => m >= a && m < b), { a, b } = n.tracks, start = atMinute(ymd, room.window.startMinOfDay), at_ = `${when}, ${room.title}, ${ymd}`;
        const seen = spans(id, start, Math.min(start + n.spanMin * 60000, w.now)).map(s => s.map(t => Math.min(n.spanMin, Math.max(0, (Math.min(t, w.now) - start) / 60000))));
        near(`${at_}: left when the room itself says`, n.summary.lastClearMin, seen.at(-1)[1], 0.051);
        // Walked in tenths of a minute, as the script's own times are.
        const alone = []; let out = 0;
        for (let i = 0; i <= n.spanMin * 10; i++) { const m = i / 10 + 0.05, one = on(a, m) !== on(b, m) && m < n.spanMin; if (one) out++; else if (out) { alone.push([Math.round(i - out) / 10, i / 10, on(a, i / 10 - 0.05)]); out = 0; } }
        const named = alone.filter(s => s[1] - s[0] >= 2).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, 3);
        checkEq(`${at_}: each time that one sensor dropped out is told`, n.dropouts.map(d => [d.startMin, d.endMin, d.mins, d.held, d.dropped]),
            named.map(([x, y, first]) => [x, y, Math.round(y - x), room.sensorLabels[first ? "a" : "b"], room.sensorLabels[first ? "b" : "a"]]));
        near(`${at_}: and the minutes they disagreed`, n.summary.disagreeMin, alone.reduce((t, s) => t + s[1] - s[0], 0), 0.51);
        if (n.sleep) checkEq(`${at_}: the night begins with the first long stay, and has the breaks there were`, [n.sleep.settledMin, n.sleep.wakeups, n.sleep.outMin], [a.find(s => s[1] - s[0] >= 30)[0], a.length - 1, 0]);
    }
}
check("one of last night's is in the picture", day.answer("presenceData").rooms.living.byDate["2026-04-21"].dropouts.length > 0);

console.log("\none PIN, or none, for every page");
{
    const kept = day.answer("getDashboardsConfig").config;
    checkEq("Settings, the pages and Automation have the same", [kept.pinRequired, kept.controlPinSet], [config(day.now).pinRequired, day.answer("automationLists").pin]);
    check("no device asks for a PIN that is not set", kept.controlPinSet || !kept.pinRequired.length);
}

console.log("\nno address in it could be a real one");
for (const f of fs.readdirSync(TOOL)) {
    const text = fs.readFileSync(new URL(f, TOOL), "utf8");
    const addresses = (text.match(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/g) || []).filter(a => !/^(127\.0\.0\.1$|192\.0\.2\.|192\.168\.1\.)/.test(a));
    checkEq(`${f}: addresses kept for examples only, no MAC and no e-mail`, [addresses, text.match(/\b[\da-f]{2}(?::[\da-f]{2}){5}\b/gi), text.match(/[\w.]+@[\w-]+\.\w+/g)], [[], null, null]);
}

console.log("\nthe pictures");
const pages = new Set(fs.readdirSync(new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/", HERE)));
checkEq("each is of a page that there is", Object.entries(SHOTS).filter(([, s]) => !pages.has(s.page.replace(/[?#].*/, ""))).map(([n]) => n), []);
checkEq("the guide holds those and no others", fs.readdirSync(new URL("../docs/screenshots/", HERE)).filter(f => !f.startsWith(".")).sort(), Object.keys(SHOTS).map(n => n + ".png").sort());
const alt = (page, picture) => fs.readFileSync(new URL(`../docs/pages/${page}.md`, HERE), "utf8").match(new RegExp(`!\\[([^\\]]*)\\]\\(\\.\\./screenshots/${picture}\\.png`))[1], WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
{
    const lit = evening.list.filter(d => d.deviceTypeId === "z2mLight" && d.onState), outside = lit.filter(d => /^Garden/.test(d.name)).length, schedules = day.answer("automationLists").schedules, off = schedules.filter(s => !s.enabled).length;
    check("Night check's words count its lights", alt("nightcheck", "nightcheck").includes(`the ${WORDS[lit.length - outside]} lights that are on indoors and the ${WORDS[outside]} outside`), `${lit.length} on, ${outside} outside`);
    check("Automation's words count its schedules", alt("automation", "automation").includes(`${WORDS[schedules.length]} schedules by folder`) && alt("automation", "automation").toLowerCase().includes(`${WORDS[off]} of them is switched off`), `${schedules.length}, ${off} off`);
}
done("the guide's made-up house");
