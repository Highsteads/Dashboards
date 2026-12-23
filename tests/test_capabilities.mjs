// Filename:    test_capabilities.mjs
// Description: The catalogue of device kinds (capabilities.js), which a room's
//              page loads where this house has one. The browser keeps the file
//              and asks whether it is still right, rather than fetching 40 KB
//              at every room (F-125); without it, or with a broken one, a
//              device's own class decides.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_capabilities.mjs   (exit 0 = pass)

import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const CATALOG = { _meta: { made: "2026-12-01" }, "com.example.lights": { oddLight: { baseClass: "indigo.RelayDevice", capabilities: { supportsDimmer: true }, states: ["brightnessLevel"], displayStateId: "brightnessLevel" } } };
const LAMP = { pluginId: "com.example.lights", deviceTypeId: "oddLight", class: "indigo.RelayDevice", onState: true, states: {} };

/** The file run by itself, with what the web server answers. */
async function load(answer) {
    const asked = [], warned = [];
    const ctx = vm.createContext({ console: { warn: (...a) => warned.push(a.join(" ")) }, window: {}, Object, Set, Array, JSON, Error,
        fetch: async (url, how) => { asked.push([url, how.cache]); return answer(); } });
    vm.runInContext(read("capabilities.js") + "\n;globalThis.C = Capabilities;", ctx);
    const loaded = await ctx.C.load("catalog.json");
    return { C: ctx.C, asked, warned, loaded };
}

console.log("the catalogue of device kinds");
const good = await load(() => ({ ok: true, status: 200, json: async () => CATALOG }));
checkEq("the browser keeps it, and asks whether it has changed", good.asked, [["catalog.json", "no-cache"]]);
check("it is loaded", good.loaded === true && good.C.loaded === true);
check("and says what a device is beyond its class", good.C.controlFor(LAMP).control === "dimmer" && good.C.controlFor(LAMP).fromCatalog === true);
check("a device it does not name is what its class says", good.C.controlFor({ ...LAMP, deviceTypeId: "other" }).control === "switch");
for (const [what, answer] of [["none is there", () => ({ ok: false, status: 404 })], ["it is broken", () => ({ ok: true, status: 200, json: async () => JSON.parse("{") })], ["nothing answers", () => { throw new Error("down"); }]]) {
    const r = await load(answer);
    check(`${what}: said once in the console, and a device's class decides`, r.loaded === false && r.C.loaded === false && r.warned.length === 1 && r.C.controlFor(LAMP).control === "switch");
}

console.log("\nand the page that loads it");
const opened = async catalog => {
    const p = await openPage("room.html", { search: "?room=Hall", config: { catalog }, answer: what => (what === "rooms.json" ? { rooms: { Hall: { lights: [1] } } } : what === "catalog.json" ? CATALOG : 503) });
    await p.readings([{ id: 1, name: "Hall Odd Lamp", enabled: true, errorState: "", ...LAMP, states: { brightnessLevel: 40 } }]);
    return p;
};
const without = await opened(false), withIt = await opened(true);
checkEq("asked for only where config.js says that there is one", [without, withIt].map(p => p.asked.filter(a => a[0] === "catalog.json").length), [0, 1]);
check("without it the lamp has its switch, and with it its slider too", without.has(".d-sw") && !without.has("#groups .d-dimmer") && withIt.has(".d-sw") && withIt.has("#groups .d-dimmer"));

done();
