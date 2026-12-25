// Filename:    test_page_first_poll.mjs
// Description: Review 16-12-2026, findings 58 and 60. Wi-Fi and its access
//              point page say when the first poll fails instead of spinning
//              on "Connecting" for ever; Weather, Air and both Wi-Fi pages
//              head a fault drawing the page "This page could not show the
//              reading", keeping "No reading yet" for a poll that failed.
//              Drives each page's shipped start() with a stub IndigoAPI.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_page_first_poll.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { openAir, openWeather, station } from "./lib/weather-air.mjs";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

function fn(src, head) {
    const at = src.indexOf(head);
    if (at < 0) throw new Error("not found: " + head);
    let depth = 0, i = src.indexOf("{", at);
    for (; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && --depth === 0) break;
    }
    return src.slice(at, i + 1);
}

class IndigoAPIError extends Error {}

function drive(page, escName) {
    const src = read(page);
    const content = { innerHTML: "<p>Connecting</p>" };
    const hooks = {};
    let rendered = 0;
    const ctx = vm.createContext({
        IndigoAPIError, console: { warn() {}, error() {} }, String,
        document: { getElementById: id => (id === "content" ? content : null) },
        DashUI: { authStrikes: () => ({ fail() {}, ok() {} }) },
        IndigoAPI: class { onAuthFailure() {} observeAll(cb, ms, onErr, onOk) { Object.assign(hooks, { cb, onErr, onOk }); } },
        POLL_INTERVAL_MS: 3000, markRefreshed() { ctx._lastUpdate = 1; }, setInterval() {}, window: {},
        render() { rendered++; },
        [escName]: s => String(s).replace(/</g, "&lt;"),
    });
    const why = src.includes("function whyNot(") ? fn(src, "function whyNot(") : "";
    vm.runInContext("var _lastUpdate = 0, indigo = null, _ids = '';\n" + why + fn(src, "function start()") + "\nstart();", ctx);
    return { hooks, content, ctx, rendered: () => rendered };
}

for (const [page, esc] of [["wifi.html", "escapeHtml"], ["wifi-ap.html", "escapeHtml"]]) {
    const t = drive(page, esc);
    check(page + ": it passes an error handler", typeof t.hooks.onErr === "function");
    t.hooks.onErr(new IndigoAPIError("Network error: offline"));
    // 3.109.0: in a person's words, and the plugin's own where it gave some.
    check(page + ": a first poll that fails says so", /No reading yet\. The house did not answer\. This page asks again/.test(t.content.innerHTML)
          && !/Network error|Connecting/.test(t.content.innerHTML), t.content.innerHTML);
    t.hooks.onErr(new IndigoAPIError("The Dashboards plugin is restarting"));
    check(page + ": or that the plugin is restarting", /The Dashboards plugin is restarting\. This page asks again/.test(t.content.innerHTML), t.content.innerHTML);
    t.hooks.onOk({});
    check(page + ": the next good poll draws the page", t.rendered() === 1);
}
for (const [page, esc] of [["wifi.html", "escapeHtml"], ["wifi-ap.html", "escapeHtml"]]) {
    const t = drive(page, esc);
    t.ctx._lastUpdate = 1;
    t.content.innerHTML = "readings";
    t.hooks.onErr(new IndigoAPIError("HTTP 500"));
    check(page + ": a failed poll after readings keeps them", t.content.innerHTML === "readings");
    t.hooks.onErr(new TypeError("a.map is not a function"));
    check(page + ": a fault drawing the page is headed as one", /This page could not show the reading\./.test(t.content.innerHTML)
          && !/No reading yet/.test(t.content.innerHTML) && !/asks again/.test(t.content.innerHTML));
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
