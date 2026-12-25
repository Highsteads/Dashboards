// Filename:    test_system_health_truth.mjs
// Description: The System page must not say that everything is running over a
//              check that failed or could not measure (3.73.5, review
//              26-11-2026). A failed collector arrived as {error: ...} and
//              an unmeasured memory figure as pressure "unknown"; the page
//              read neither, and printed four green "OK" chips.
//              Also the Cost page's two halves of the saving, which were
//              clamped so they did not add up to the headline.
//              A device that does not answer is worth a look, unless it is
//              off with its machine or out with somebody (F-173).
// Author:      CliveS & Claude Fable 5.2; Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.2
//
// Run: node tests/test_system_health_truth.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openWeather, station } from "./lib/weather-air.mjs";
import { check, checkEq, done } from "./lib/check.mjs";
import { open } from "./lib/syspage.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
// The verdict and its words are health-view.js since 3.115.0, asked here as the page asks them.
const page = read("system-health.html"), view = read("health-view.js");
const { win } = await open("system-health.html"), V = win.HealthView, AT = Date.UTC(2026, 11, 24, 12);
const run = d => { const r = V.read(d, AT); return { title: r.title, tone: r.tone, missed: r.missed, needs: r.needs, census: r.census }; };
const GOOD = { mac: { cores: 15, load: [1.2, 1, 1], disk: { used_pct: 13 }, ram: { pressure: "normal", used_pct: 55 } },
               storage: {}, devices: { total: 215, in_error: [], low_battery: [], by_plugin: [] }, services: { cameras: 10, go2rtc: true, proxy: true } };
const missedOne = "Everything that could be checked is well";

console.log("system health: the verdict");
checkEq("everything measured and fine", run(GOOD), { ...run(GOOD), title: "Everything is running", tone: "", missed: [], needs: [] });

const noRam = run({ ...GOOD, mac: { ...GOOD.mac, ram: { pressure: "unknown", total_gb: 64 } } });
checkEq("memory that could not be measured is named, and the page does not say that all is well", [noRam.title, noRam.missed], [missedOne, ["The memory could not be measured."]]);
const macErr = run({ ...GOOD, mac: { error: "timed out" } });
checkEq("nor over a Mac that could not be read", [macErr.title, macErr.missed], [missedOne, ["The Mac's own figures could not be read."]]);
const devErr = run({ ...GOOD, devices: { error: "boom" } });
checkEq("nor over devices that could not", [devErr.title, devErr.missed, devErr.census], [missedOne, ["The devices could not be read."], null]);
const noDisk = run({ ...GOOD, mac: { ...GOOD.mac, disk: {} } });
checkEq("a disk that gave no figure is not 0% full", [noDisk.title, noDisk.missed], [missedOne, ["The disk could not be measured."]]);
const real = run({ ...GOOD, mac: { ...GOOD.mac, ram: { pressure: "high", used_pct: 95 } }, devices: { error: "boom" } });
checkEq("a real fault still outranks a missed check", [real.title, real.tone, real.missed.length], ["The Mac is very short of memory", "bad", 1]);
check("the page draws its answer from this", /HealthView\.read\(_read, now\)/.test(page) && /HealthView\.answer\(r, /.test(page));
check("swap is no longer called the real pressure signal", !/the real pressure signal/.test(page + view));

const silent = (...list) => run({ ...GOOD, devices: { ...GOOD.devices, not_answering: list } });
const lamp = { name: "Lamp", usual: "" }, washer = { name: "Washer", usual: "machine" }, blind = { name: "Blind", usual: "told" }, car = { name: "Car", usual: "away" };
const two = silent(lamp, { ...lamp, name: "Fan" }, washer, blind, car);
checkEq("two that do not answer are worth a look, and the three that are as usual are not among them", [two.title, two.tone, two.needs.map(n => n.name)], ["2 devices are not answering", "later", ["Lamp", "Fan"]]);
checkEq("one is one", silent(lamp).title, "1 device is not answering");
checkEq("a machine off at the wall and a car that is out are no news", [silent(washer, blind, car).title, silent(washer, blind, car).tone], ["Everything is running", ""]);

console.log("\nsystem health: what the low-battery list may claim");
const words = V.tools.lowBattWords;
const seen = { span: "25% or less in the last two days", none: "Every battery device has stayed above 25% for the last two days." };
checkEq("two days read, two days spoken for", words({ low_batt_pct: 25, low_batt_history: true }), seen);
checkEq("an older server that does not say reads as before", words({ low_batt_pct: 25 }), seen);
checkEq("no history, only now", words({ low_batt_history: false }),
        { span: "20% or less now", none: "Every battery device is above 20% now. The last two days could not be looked up." });
checkEq("a battery listed from earlier is not one of now",
        words({ low_batt_history: false, low_battery: [{ battery: 20, now: 50 }] }).span, "20% or less");
checkEq("one that is low now is", words({ low_batt_history: false, low_battery: [{ battery: 15, now: 15 }, { battery: null, now: null, alarm: true }] }).span,
        "20% or less now");
{
    const low = V.read({ ...GOOD, devices: { ...GOOD.devices, low_batt_history: false, low_battery: [{ name: "Shed", battery: 15, now: 15 }] } }, AT).low, none = V.read({ ...GOOD, devices: { ...GOOD.devices, low_batt_history: false } }, AT).census.well;
    check("the page draws both from it", low === "A battery is called low at 20% or less now." && /Every battery device is above 20% now\. The last two days could not be looked up\./.test(none), low + none);
}

console.log("\nweather page");
{
    const p = await openWeather({ sky: null });
    await p.show(station({ indoor: { pressureRelativeUnit: "<b>hPa</b>" } }));
    check("the pressure unit is escaped before it reaches the page", p.one("#cards").innerHTML.includes("981.00 &lt;b&gt;hPa&lt;/b&gt;") && !p.has("#cards b"), p.card("Outside"));
}

done();
