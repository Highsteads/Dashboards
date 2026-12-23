// Filename:    test_look_weather.mjs
// Description: The Weather page in the new look (22-12-2026). One check for
//              each fault mended in that round that a machine can see: the
//              instrument's own words shown to a person (F-149), figures
//              coloured blue, amber and red when nothing was chosen or wrong
//              (F-148), rows that ran out of their card (F-150), a card of old
//              readings too faint to read (F-118), a details box that left the
//              keyboard behind it (F-119), and a page drawn again when nothing
//              on it had changed (F-202, F-203). Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_look_weather.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const page = fs.readFileSync(path.join(PAGES, "ecowitt.html"), "utf8");
const css = page.slice(page.indexOf("<style>"), page.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const script = page.slice(page.indexOf("<script>\n") + 9, page.lastIndexOf("</script>", page.indexOf('<script src="a11y.js">')));
const code = page.replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*\/\/.*$/gm, "");
const plain = html => String(html).replace(/<wbr>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// ── the page's own script, over a stub world ───────────────────────────────
function world() {
    const made = [], hooks = {}, boxes = {};
    const button = id => ({ dataset: { detailsId: String(id) }, focus() { ctx.document.activeElement = this; } });
    const make = id => boxes[id] || (boxes[id] = { id, textContent: "", hidden: false, _html: "", open: false,
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = v; if (id === "content") { made.push(v); ctx.document.activeElement = null; } },
        showModal() { this.open = true; }, close() { this.open = false; } });
    const ctx = {
        console: { log() {}, warn() {}, error() {} }, location: {}, INDIGO_CONFIG: { arrayKwp: 10 },
        document: { getElementById: make, activeElement: null,
                    querySelector: s => { const m = /data-details-id="(\d+)"/.exec(s);
                        return m && make("content")._html.includes(`data-details-id="${m[1]}"`) ? button(m[1]) : null; } },
        IndigoAPIError: class extends Error {}, DashIcons: { svg: name => `<svg ${name}></svg>` },
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8"), ctx);
    ctx.DashUI.liveness = () => ({ mark() {} });
    ctx.DashUI.authStrikes = () => ({ fail() {}, ok() {} });
    ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} async getDevice() { throw new Error("no answer"); }
        observeAll(cb, ms, bad, ok) { Object.assign(hooks, { cb, bad, ok }); } };
    vm.runInContext(script, ctx);
    return { ctx, hooks, made, boxes, button, html: () => boxes.content._html,
             card: name => { const m = boxes.content._html.split("<section").find(c => c.includes(`>${name}</h2>`)); return m ? plain("<" + m) : ""; } };
}
const now = () => new Date().toLocaleString("sv");
const station = (over = {}) => {
    const dev = (id, name, states, extra) => Object.assign({ id, name, enabled: true, errorState: "", class: "indigo.Device",
        lastChanged: now(), states: Object.assign({ deviceOnline: true, lastUpdate: now() }, states) }, extra);
    return [
        dev(1, "Garden Outdoor", { temperature: "3.8", temperatureUnit: "degC", humidity: "91", dewPoint: "2.4", vpd: "0.07", feelsLike: "3.8" }, over.outdoor),
        dev(2, "Garden Wind", { windSpeed: "2", windGust: "4", maxDailyGust: "9", windDirection: "250", windDirectionCardinal: "WSW", windSpeedUnit: "m/s" }, over.wind),
        dev(3, "Garden Rain", { rainDaily: "0.2", rainEvent: "1.4", rainWeekly: "8", rainMonthly: "33", rainYearly: "666", rainRate: over.rate || "0", rainUnit: "mm" }, over.rain),
        dev(4, "Garden Sun", { solarRadiation: over.sun || "0", uvIndex: "8" }, over.solar),
        dev(5, "Kitchen Indoor", { temperature: "31.5", temperatureUnit: "degC", humidity: "49", pressureAbsolute: "981", pressureRelative: "981", pressureRelativeUnit: "hPa" }, over.indoor),
        dev(6, "Station", { stationType: "EasyStation_V5", model: "HP0000_Pro_V1", connectionStatus: "Live", frequency: "868M", interval: "8", runtime: "79200" }, over.gateway),
        { id: 7, name: "Inverter", enabled: true, errorState: "", lastSuccessfulComm: now(), states: { pvPowerWatts: over.pv || "0" } },
    ];
};

console.log("\nthe six cards");
{
    const w = world();
    w.hooks.cb(station());
    checkEq("one grid, each card with a heading of its own", [...w.html().matchAll(/<h2 id="wx-\d+">([^<]+)</g)].map(m => m[1]),
            ["Outside", "Wind", "Rain", "Sun", "Inside", "About the station"]);
    check("Outside", w.card("Outside") === "Outside 3.8 °C Humidity 91% Dew point 2.4 °C Air dryness (VPD) 0.07 kPa", w.card("Outside"));
    check("Wind says where it comes from", w.card("Wind") === "Wind 4.5 mph from WSW, 250° Gust 8.9 mph Strongest gust today 20.1 mph", w.card("Wind"));
    check("and its arrow is a drawing turned that way", /<svg[^>]*aria-hidden="true" style="transform:rotate\(250deg\)">/.test(w.html()) && !/[\u2190-\u21ff\u24d8\u00d7]|&#9432;/.test(code));
    check("Rain", w.card("Rain") === "Rain 0.2 mm today This shower 1.4 mm This week 8.0 mm This month 33.0 mm This year 666 mm", w.card("Rain"));
    check("Sun", w.card("Sun") === "Sun 0 W/m² UV index 8, very high Solar panels now 0.00 kW", w.card("Sun"));
    check("Inside", w.card("Inside") === "Inside 31.5 °C Humidity 49% Pressure at the house 981 hPa", w.card("Inside"));
    check("the instrument's words are kept for its own card, and are words (F-149)",
          w.card("About the station") === "About the station Station EasyStation_V5 Model HP0000_Pro_V1 Radio 868 MHz Running for 22h 0m Sends every 8 seconds", w.card("About the station"));
    check("each details button says whose they are", /aria-label="Details for Garden Wind" data-details-id="2"/.test(w.html()));
    w.hooks.cb(station({ rate: "1.25", sun: "700", pv: "3500" }));
    check("rain falling now is said first", /today Falling now 1\.25 mm an hour This shower/.test(w.card("Rain")), w.card("Rain"));
    check("the panels against the sun", /Solar panels now 3\.50 kW Of what this sun could give 50%/.test(w.card("Sun")), w.card("Sun"));
    w.hooks.cb(station({ sun: "100", pv: "3500" }));
    check("not when the figure means nothing, in low sun (F-148)", /Solar panels now 3\.50 kW$/.test(w.card("Sun")), w.card("Sun"));
}
check("no figure is coloured: cold is not a choice, and warm is not a fault (F-148)", !/class="(bad|warn|cold|hot)|\.(cold|hot|warm)\b/.test(page));
check("a long value wraps inside its card, with a gap before it (F-150)", /\.d-kv > :last-child \{[^}]*max-width: 72%; overflow-wrap: anywhere;/.test(css) && /\.d-kv > :first-child \{ flex: 1; min-width: 0; \}/.test(css));

check("and breaks after a dot, not inside a word", vm.runInNewContext("escapeHtml = String; " + /function breaks\(t\) \{.*\}/.exec(page)[0] + "; breaks('a.b_c')") === "a.<wbr>b_<wbr>c");

console.log("\na station that has stopped");
{
    const w = world();
    const at = new Date(Date.now() - 5 * 3600e3).toLocaleString("sv");
    const old = station(); old[0].states.lastUpdate = at; old[1].enabled = false; old[2].errorState = "no signal";
    old[4].states.deviceOnline = false; old[4].states.temperature = ""; delete old[4].states.lastUpdate;
    w.hooks.cb(old);
    check("how long ago, in words", /^Outside Last report 5 hours ago 3\.8 °C/.test(w.card("Outside")), w.card("Outside"));
    check("why, otherwise", /^Wind Disabled in Indigo/.test(w.card("Wind")) && /^Rain Reporting an error/.test(w.card("Rain")) && /^Inside Offline No reading/.test(w.card("Inside")));
    check("the others say nothing of it", !/report|Offline|Disabled/.test(w.card("Sun") + w.card("About the station")));
    check("the card is not faded: its words must be read (F-118)", !/opacity/.test(css) && /\.wx-old \{[^}]*color: var\(--warn\)/.test(css));
    const w2 = world(); w2.hooks.cb([]);
    check("no station at all says what to do", /^No weather station found\. Install the Ecowitt plugin/.test(plain(w2.html())), plain(w2.html()));
}

console.log("\na reading that does not come");
{
    const w = world(), Err = w.ctx.IndigoAPIError;
    w.hooks.bad(new Err("HTTP 503"));
    check("is said in words, with no code", plain(w.html()) === "No reading yet. The house could not give one. This page asks again every few seconds.", plain(w.html()));
    w.hooks.bad(new Err("Network error: Failed to fetch"));
    check("and why, when nothing answers", /There is no answer from the house\./.test(plain(w.html())));
    w.hooks.ok(station());
    check("the next good one draws the page", /Outside 3\.8/.test(w.card("Outside")));
    w.hooks.bad(new Err("HTTP 503"));
    check("and one that fails after that leaves it", /Outside 3\.8/.test(w.card("Outside")));
}

console.log("\nthe keyboard's place");
{
    const w = world();
    w.hooks.cb(station());
    const n = w.made.length;
    w.hooks.cb(station().concat({ id: 9, name: "Lamp", states: {} }));
    check("a page that would read the same is not drawn again (F-202)", w.made.length === n);
    w.ctx.document.activeElement = w.button(2);
    const next = station(); next[0].states.temperature = "4.1";
    w.hooks.cb(next);
    check("one that is drawn again gives the keyboard its place back (F-203)", w.made.length === n + 1 && w.ctx.document.activeElement && w.ctx.document.activeElement.dataset.detailsId === "2");
    w.ctx.openDeviceDetails(3);
    const box = w.boxes["details-modal"];
    check("the details are the browser's own dialog, which keeps the keyboard in it (F-119)", box.open && /<dialog id="details-modal"[^>]*aria-labelledby="details-modal-title" onclose="detailsClosed\(\)"/.test(page)
          && w.boxes["details-modal-title"].textContent === "Garden Rain");
    next[0].states.temperature = "4.2"; w.hooks.cb(next);
    w.ctx.closeDeviceDetails(); w.ctx.detailsClosed();
    check("closing it gives the place back to the button it came from", !box.open && w.ctx.document.activeElement.dataset.detailsId === "3");
    w.ctx.document.activeElement = null; w.ctx.detailsClosed();
    check("and only once", w.ctx.document.activeElement === null);
    check("the whole record is a button away, and its words follow", w.boxes["raw-toggle-btn"].textContent === "Show the full record" && w.boxes["details-raw"].hidden === true
          && (w.ctx.toggleRawDetails(), w.boxes["raw-toggle-btn"].textContent === "Hide the full record" && w.boxes["details-raw"].hidden === false));
}

done();
