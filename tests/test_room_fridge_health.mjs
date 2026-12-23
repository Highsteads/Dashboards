// Filename:    test_room_fridge_health.mjs
// Description: Contract test for the ROOM page's fridge or freezer card
//              (3.105.0). Appliance Monitor 1.15.0's Fridge or Freezer
//              Monitor has a health in place of a cycle: the card shows its
//              status words (red for a problem), the plug's watts from either
//              powerWatts or power, whether the compressor is running, and
//              the health sentence. A washing machine's card is unchanged.
//              Extracts renderAppliance from the SHIPPED room.html into a vm.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_room_fridge_health.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                       "Resources", "static", "pages", "room.html");

function extractFn(src, name) {
    const start = src.indexOf("function " + name + "(");
    if (start < 0) throw new Error("function not found: " + name);
    let i = src.indexOf("{", start), depth = 0;
    for (let j = i; j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}") { depth--; if (depth === 0) return src.slice(start, j + 1); }
    }
    throw new Error("unbalanced braces in " + name);
}

const page = fs.readFileSync(PAGE, "utf8");
const ctx = vm.createContext({ console });
vm.runInContext("var escapeHtml = s => String(s == null ? '' : s).replace(/</g, '&lt;');" +
                "var DashTile = { unknownReason: d => d && d.enabled === false ? 'disabled' : null," +
                " isOn: v => v === true || v === 'true' };", ctx);
vm.runInContext(extractFn(page, "whyWords") + "\n" + extractFn(page, "renderAppliance"), ctx);

function card(plugStates, healthStates, extra = {}) {
    ctx.__spec = { label: "Fridge-Freezer", monitorId: 1, cycleId: 2 };
    ctx.__devs = [{ id: 1, enabled: true, onState: true, states: plugStates },
                  Object.assign({ id: 2, enabled: true, states: healthStates }, extra)];
    return vm.runInContext("renderAppliance(__spec, __devs)", ctx);
}

console.log("room page: fridge or freezer card");

const ok = card({ power: 69.6 }, { health: "ok", status: "OK", runState: "running",
    healthText: "Over the last day the fridge-freezer ran 31% of the time, in 27 runs, against its usual 30% in about 27 runs." });
check(/appliance-pill ">OK</.test(ok), "a healthy fridge reads OK in a plain pill");
check(ok.includes("70 W"), "watts come from a Zigbee plug's power state");
check(ok.includes("Compressor running"), "it says the compressor is running");
check(ok.includes("ran 31% of the time"), "the health sentence is shown");

const learning = card({ power: 0.4 }, { health: "learning", status: "Learning (2 of 5 days)", runState: "resting",
    healthText: "Still learning how the fridge-freezer usually runs: 2 of the 5 whole days it needs." });
check(learning.includes("Learning (2 of 5 days)") && !learning.includes("problem"), "learning is not a problem");
check(learning.includes("Compressor resting"), "a resting compressor says so");

const bad = card({ power: 75 }, { health: "runningLong", status: "Running for too long", runState: "running",
    healthText: "The fridge-freezer has been running without a break for 1 hour and 25 minutes." });
check(/appliance-pill problem">Running for too long</.test(bad), "a problem is red with its words");
check(bad.includes("1 hour and 25 minutes"), "and its sentence says why");

const off = card({ power: 0 }, { health: "plugOff", status: "Plug switched off", runState: "resting" });
check(/problem">Plug switched off</.test(off), "a plug switched off is a problem");

const gone = card({ power: 69 }, { health: "ok", status: "OK", healthText: "x" }, { enabled: false });
check(!gone.includes("OK") && gone.includes("Disabled in Indigo") && !gone.includes("69 W"),
      "a disabled health device shows no old verdict or watts");

const escaped = card({ power: 1 }, { health: "ok", status: "<b>OK</b>", healthText: "<i>x</i>" });
check(!escaped.includes("<b>") && !escaped.includes("<i>"), "its words are escaped");

// review 16-12-2026 (38): with the real DashTile, a meter fault puts the health
// device in error, and its verdict must still show, red, with its sentence.
{
    const PAGES = path.dirname(PAGE);
    const real = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout };
    real.window.window = real.window;
    vm.createContext(real);
    for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js"]) {
        vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), real);
    }
    vm.runInContext("var DashTile = window.DashTile; var escapeHtml = s => String(s == null ? '' : s).replace(/</g, '&lt;');", real);
    vm.runInContext(extractFn(page, "whyWords") + "\n" + extractFn(page, "renderAppliance"), real);
    const draw = (plug, health, extra) => {
        real.__spec = { label: "Fridge-Freezer", monitorId: 1, cycleId: 2 };
        real.__devs = [Object.assign({ id: 1, enabled: true, onState: true, errorState: "", states: { power: 69 } }, plug),
                       Object.assign({ id: 2, enabled: true, errorState: "", states: health }, extra)];
        return vm.runInContext("renderAppliance(__spec, __devs)", real);
    };
    const fault = draw({ errorState: "unreachable" }, { health: "meterFault", status: "Cannot read the meter", runState: "running",
                        healthText: "The fridge-freezer's plug has not reported for 2 hours." }, { errorState: "meter silent" });
    check(/appliance-pill problem">Cannot read the meter</.test(fault), "a meter fault shows its red verdict, not a grey error: " + fault.replace(/\s+/g, " "));
    check(fault.includes("has not reported for 2 hours") && !fault.includes("69 W") && !fault.includes("Compressor"),
          "with its sentence, and no frozen watts or compressor state");
    const off = draw({}, { health: "meterFault", status: "Cannot read the meter" }, { errorState: "meter silent", enabled: false });
    check(off.includes("Disabled in Indigo") && !off.includes("Cannot read"), "a health device switched off still reads disabled");
    const other = draw({}, { health: "ok", status: "OK" }, { errorState: "something else" });
    check(other.includes("The device reports an error") && !other.includes(">OK<"), "an error that is not a meter fault still hides the verdict");
}

ctx.__spec = { label: "Washer", monitorId: 1, cycleId: 2 };
ctx.__devs = [{ id: 1, enabled: true, onState: true, states: { powerWatts: "450" } },
              { id: 2, enabled: true, states: { cycleState: "running", lastCycleMinutes: 63 } }];
const washer = vm.runInContext("renderAppliance(__spec, __devs)", ctx);
check(/appliance-pill running">Running</.test(washer) && washer.includes("450 W")
      && washer.includes("Last cycle: 63 min") && !washer.includes("appliance-health"),
      "a washing machine's card is unchanged");

// The last cycle's price: whole pence under a pound, from the text the server
// makes from the unrounded cost (the number is already rounded to half a penny).
const costOf = states => {
    ctx.__devs = [{ id: 1, enabled: true, onState: true, states: { powerWatts: "1" } },
                  { id: 2, enabled: true, states: Object.assign({ cycleState: "idle", lastCycleMinutes: 58 }, states) }];
    return vm.runInContext("renderAppliance(__spec, __devs)", ctx);
};
const price = (number, ui) => costOf({ lastCycleCostGbp: number, "lastCycleCostGbp.ui": ui });
check(price(0.115, "£0.11").includes("58 min, 11p") && !price(0.115, "£0.11").includes("£0.12"), "11p, not 12p");
check(price(1.234, "£1.23").includes("£1.23"), "a pound or more reads in pounds");
check(price(1.234, "1.234 GBP").includes("£1.23"), "other words from the server: the number is used");
check(price(0.42, "£0.11").includes("42p"), "words that are not this number's: the number is used");
check(costOf({ lastCycleCostGbp: 0.14 }).includes("14p"), "no words at all: the number");
for (const [n, ui, why] of [[0.115, "—", "unknown"], [0, "£0.00", "nought"], [undefined, undefined, "no cost"]]) {
    const html = price(n, ui);
    check(!/[0-9]p(?![a-z])|£/.test(html.split("Last cycle")[1] || ""), "no price shown when it is " + why);
}

done();
