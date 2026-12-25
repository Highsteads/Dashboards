// Filename:    test_page_first_poll.mjs
// Description: Review 16-12-2026, findings 58 and 60. Wi-Fi and its access
//              point page say when the first poll fails instead of spinning
//              on "Connecting" for ever; Weather, Air and both Wi-Fi pages
//              head a fault drawing the page "This page could not show the
//              reading", keeping "No reading yet" for a poll that failed.
//              Each page is opened whole, with made-up answers.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_page_first_poll.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openAir, openWeather, station } from "./lib/weather-air.mjs";
import { check, done } from "./lib/check.mjs";
import { open as openSystem, failed, words } from "./lib/syspage.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// Both Wi-Fi pages are run whole, as Weather and Air are, since 3.115.0.
const HOUSE = [{ id: 1, name: "Controller", deviceTypeId: "unifiController", enabled: true, errorState: "", states: { status: "Connected", wanStatus: "ok", numWireless: 3 } },
               { id: 5, name: "UniFi AP Shed", deviceTypeId: "unifiAP", enabled: true, errorState: "", onState: true, states: { numClients: 3, uptimeSeconds: 90000 } }];
async function drive(page) {
    const hooks = {}, p = await openSystem(page, { search: "?id=5", api: { onAuthFailure() {}, observeAll(cb, ms, onErr, onOk) { Object.assign(hooks, { cb, onErr, onOk }); } } });
    return { p, hooks, says: () => [words(p.el("ans-title")), words(p.el("ans-line")), words(p.el("ans-note"))].join(" | "), parts: () => (p.el("parts").hidden ? "" : words(p.el("parts"))) };
}
for (const page of ["wifi.html", "wifi-ap.html"]) {
    const t = await drive(page);
    check(page + ": it passes an error handler", typeof t.hooks.onErr === "function");
    t.hooks.onErr(failed("Network error: offline"));
    // 3.109.0: in a person's words, and the plugin's own where it gave some.
    check(page + ": a first poll that fails says so", t.says() === "No reading yet. | The house did not answer. This page asks again every few seconds. | " && !t.parts(), t.says());
    t.hooks.onErr(failed("The Dashboards plugin is restarting"));
    check(page + ": or that the plugin is restarting", /The Dashboards plugin is restarting\. This page asks again/.test(t.says()), t.says());
    t.hooks.onErr(failed("HTTP 401", 401));
    check(page + ": or that the key is refused", /The house refused this device's key\./.test(t.says()), t.says());
    t.hooks.onOk(HOUSE);
    check(page + ": the next good poll draws the page", /working/.test(t.says()) && t.parts().length > 20, t.says());
    const good = t.says() + t.parts();
    t.hooks.onErr(failed("HTTP 500", 500));
    check(page + ": a failed poll after readings keeps them", t.says() + t.parts() === good, t.says());
    t.hooks.onErr(Object.assign(failed("Showing the last known states: the Dashboards plugin is restarting"), { fromCache: true }));
    check(page + ": and so does a list served from what the page has", t.says() + t.parts() === good, t.says());
    // Old: the page's clock is held still here, so the reading is put back a minute.
    t.p.run("_readAt -= 60000");
    t.hooks.onErr(failed("HTTP 500", 500));
    check(page + ": after a while the head says that they are old, and the readings stay", /^The house is not answering\. \| Before that: the .* \| The house has not answered since 6:32pm\. This is what it said then\.$/.test(t.says()) && good.endsWith(t.parts()), t.says());
    t.hooks.onOk(HOUSE);
    check(page + ": and a good poll puts its own words back", t.says() + t.parts() === good, t.says());
    const q = await drive(page);
    q.p.win.WifiView.read = q.p.win.WifiView.point = () => { throw new TypeError("a.map is not a function"); };
    q.hooks.cb(HOUSE);
    check(page + ": a fault drawing the page is headed as one", /^This page could not show the reading\./.test(q.says()) && !/No reading yet|asks again|not a function/.test(q.says()), q.says());
}
// Weather and Air are run whole (24-12-2026).
for (const [page, open, first, view, fault] of [["ecowitt.html", () => openWeather(), p => p.show(station()), "WeatherView", "read"], ["levoit.html", () => openAir(), p => p.beat(), "AirCard", "read"]]) {
    const p = await open();
    await p.noAnswer();
    check(page + ": a first poll that fails says so, with no code", p.says().join(" ") === "Cannot reach the house yet. Trying again.", p.says().join(" "));
    await first(p);
    const shown = p.text("main");
    await p.noAnswer(); await p.pass(1000);
    check(page + ": a failed poll after readings keeps them", shown.length > 200 && p.text("main") === shown);
    const q = await open();
    q.win[view][fault] = () => { throw new TypeError("a.map is not a function"); };
    await first(q);
    check(page + ": a fault drawing the page is headed as one", /This page could not show the reading\./.test(q.says()[0]) && !/Cannot reach|Trying again|not a function/.test(q.text("main")), q.says().join(" "));
}
done();
