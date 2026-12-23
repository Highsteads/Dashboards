// Filename:    test_look_air.mjs
// Description: The Air page in the new look (22-12-2026). One check for each
//              fault mended in that round that a machine can see: a figure and
//              a filter bar in a colour that meant nothing, a blank band kept
//              for a line that is mostly empty, "HTTP 503" and "offline" shown
//              to a person, a note that outlived what it was about, a refused
//              press that stayed red, a chart whose buttons and picture had no
//              words, and cards drawn again when nothing on them had changed
//              (F-202, F-203). Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_look_air.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = name => fs.readFileSync(path.join(PAGES, name), "utf8");
const page = read("levoit.html");
const css = page.slice(page.indexOf("<style>"), page.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const script = page.slice(page.indexOf("<script>\n") + 9, page.lastIndexOf("</script>", page.indexOf('<script src="a11y.js">')));
const plain = html => String(html).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const wait = () => new Promise(r => setImmediate(() => setImmediate(r)));

// ── the page's own script, over a stub world ───────────────────────────────
function world() {
    const boxes = {}, hooks = {}, sent = [], drawn = {}, tick = {};
    const reply = { gate: null, message: null, history: { points: [], now: 0 } };
    const control = data => ({ dataset: data, focus() { ctx.document.activeElement = this; } });
    const make = id => boxes[id] || (boxes[id] = { id, textContent: "", className: "", hidden: false, _html: "",
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = v; drawn[id] = (drawn[id] || 0) + 1;
            if (ctx.document.activeElement && this.contains(ctx.document.activeElement)) ctx.document.activeElement = null; },
        contains(e) { return e.card === id; },
        querySelector(sel) { const all = [...sel.matchAll(/\[data-([a-z]+)(?:="([^"]*)")?\]/g)];
            return all.length && all.every(m => this._html.includes(`data-${m[1]}="${m[2] === undefined ? "" : m[2] + '"'}`))
                ? Object.assign(control(Object.fromEntries(all.map(m => [m[1], m[2]]))), { card: id }) : null; },
        addEventListener(kind, fn) { hooks[kind] = fn; } });
    const ctx = {
        console: { log() {}, warn() {}, error() {} }, location: {}, setInterval: fn => { tick.fn = fn; },
        document: { getElementById: make, activeElement: null, documentElement: {} },
        getComputedStyle: () => ({ getPropertyValue: () => "#000000" }),
        IndigoAPIError: class extends Error { constructor(m, status) { super(m); this.status = status; } },
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(read("dashboards-ui.js"), ctx);
    vm.runInContext(read("levoit-view.js"), ctx);
    ctx.DashUI.liveness = () => ({ mark() {} });
    ctx.DashUI.authStrikes = () => ({ fail() {}, ok() {} });
    ctx.DashUI.chartRender = (canvas, spec) => { hooks.chart = { canvas, spec }; };
    ctx.DashUI.message = async (what, body) => {
        if (what === "levoitEnergy") return hooks.energy || {};
        sent.push([what, body.command, body.value]);
        if (reply.message) throw reply.message;
        return { ok: true };
    };
    ctx.IndigoAPI = class {
        static isConfigured() { return true; } onAuthFailure() {}
        observeAll(cb, ms, bad, ok) { Object.assign(hooks, { cb, bad, ok }); }
        async gateAny() { if (reply.gate) throw reply.gate; }
        async turnOn(id) { sent.push(["turnOn", id]); if (reply.message) throw reply.message; }
        async turnOff(id) { sent.push(["turnOff", id]); if (reply.message) throw reply.message; }
        async getHistory() { if (reply.history instanceof Error) throw reply.history; return reply.history; } };
    vm.runInContext(script, ctx);
    return { ctx, hooks, boxes, sent, drawn, reply, tick, control,
             main: () => boxes["pur-7-main"]._html, more: () => boxes["pur-7-more"]._html,
             said: () => boxes["pur-7-said"],
             press: (cmd, val) => { const b = { dataset: { cmd, val }, disabled: false };
                 hooks.click({ target: { closest: s => s === "button[data-cmd]" ? { ...b, closest: () => ({ dataset: { dev: "7" } }) } : null } }); return wait(); },
             flick: (data, checked) => { hooks.change({ target: { dataset: data, checked } }); return wait(); } };
}
const ago = s => new Date(Date.now() - s * 1000).toLocaleString("sv");
const purifier = (states, extra) => [Object.assign({ id: 7, name: "Landing Purifier", onState: true, errorState: "", enabled: true,
    states: Object.assign({ pm25: 4, airQuality: 1, filterLife: 60, fanLevel: 2, mode: "auto", autoPreference: "default", childLock: false,
                            displayOn: true, deviceOnline: true, lastUpdate: ago(5) }, states) }, extra)];
const button = (html, data) => (new RegExp(`<button class="([^"]*)" ${data}[^>]*aria-pressed="(\\w+)"`).exec(html) || []).slice(1);

console.log("\nthe reading");
{
    const w = world();
    w.hooks.cb(purifier()); await wait();
    check("the first card reads as sentences", plain(w.main()) === "Landing Purifier Read just now 4 Fine dust (PM2.5), µg/m³ Excellent Air quality "
          + "Mode Auto Manual Sleep Fan speed 1 2 3 4 Running at speed 2 of 4. Choosing a speed switches to manual. How it runs in Auto Default Efficient Quiet", plain(w.main()));
    check("the figure is not coloured, its verdict is", /<b class="d-fig">4<\/b>/.test(w.main()) && /<b class="d-big good">Excellent</.test(w.main()));
    check("the second card", plain(w.more()) === "Filter life 60% Child lock Display light", plain(w.more()));
    check("the filter bar is grey while all is well: green is the battery's", /style="--k:var\(--text-2\)"/.test(w.more()) && !/caution/.test(w.more()));
    w.hooks.cb(purifier({ filterLife: 6, airQuality: 4, pm25: 180 }));
    check("a worn filter is a caution, in words", /--k:var\(--warn\)/.test(w.more()) && /<p class="d-s caution">Time to order a new filter\.</.test(w.more()));
    check("poor air is said in red words", /<b class="d-big bad">Poor</.test(w.main()));
    w.hooks.cb(purifier({}, { onState: false }));
    check("a reading from before it was switched off stands in grey and says so", /<b class="d-fig d-dim">4<\/b>/.test(w.main()) && /<b class="d-big d-dim">Excellent</.test(w.main())
          && /Switched off, so this is the last reading before it stopped\./.test(w.main()));
    w.hooks.cb(purifier({ pm25: 0, filterLife: 0, airQuality: 0, lastUpdate: "" }));
    check("nothing read yet is said in words, not with a dash", /^Landing Purifier Waiting for its first reading No reading Fine dust/.test(plain(w.main())) && /Filter life Not read yet/.test(plain(w.more()))
          && !/\u2014/.test(plain(w.main()) + plain(w.more())));
}

console.log("\na purifier that cannot be reached");
{
    const w = world(), sub = html => plain(/<p class="d-s bad">([\s\S]*?)<\/p>/.exec(html)[1]);
    const says = error => { w.hooks.cb(purifier({ deviceOnline: false, lastUpdate: ago(5 * 3600) }, { errorState: error })); return sub(w.main()); };
    checkEq("why, as a person would say it", ["offline", "not answering", "login refused", "not listed", ""].map(says),
            ["Offline", "VeSync is not answering", "VeSync refused the sign-in", "VeSync does not list it any more", "Not connected to VeSync"].map(x => x + ", last heard 5 hours ago"));
    checkEq("words not met before are kept", says("filter door open"), "Filter door open, last heard 5 hours ago");
    check("its buttons cannot be pressed", (w.main().match(/ disabled/g) || []).length === 11 && (w.more().match(/ disabled/g) || []).length === 2);
}

console.log("\na press");
{
    const w = world();
    w.hooks.cb(purifier()); await wait();
    checkEq("Auto is blue", button(w.main(), 'data-cmd="mode" data-val="auto"'), ["d-btn", "true"]);
    await w.press("mode", "sleep");
    checkEq("what is sent", w.sent, [["levoitControl", "mode", "sleep"]]);
    checkEq("the button pressed is red, and is not called chosen", button(w.main(), 'data-cmd="mode" data-val="sleep"'), ["d-btn d-waiting", "false"]);
    checkEq("the one it is still on is no longer blue", button(w.main(), 'data-cmd="mode" data-val="auto"'), ["d-btn", "false"]);
    check("it is said beside the control pressed", /<h3>Mode<\/h3><span class="d-s d-wait-word">Sent, waiting<\/span>/.test(w.main()) && w.main().split("Sent, waiting").length === 2);
    check("and heard, without moving the page", w.said().textContent === "Sent, waiting for the purifier to show it." && / quiet$/.test(w.said().className)
          && /\.said\.quiet \{ position: absolute;/.test(css) && /class="d-s said" id="[^"]*" role="status"/.test(page));
    w.hooks.cb(purifier({ mode: "sleep" }));
    checkEq("it goes blue once the purifier shows it", button(w.main(), 'data-cmd="mode" data-val="sleep"'), ["d-btn", "true"]);
    check("then there is nothing to say, and no gap kept for it", w.said().textContent === "" && /\.said:not\(:empty\) \{ margin-top: 12px; \}/.test(css) && !/\.said \{/.test(css));
    await w.flick({ switch: "childLock", dev: "7" }, true);
    check("a switch shows where it was put, in red, with the same words", /<span>Child lock<\/span><span class="d-s d-wait-word">Sent, waiting<\/span>\s*<label class="toggle waiting" aria-label="Child lock"><input type="checkbox" data-switch="childLock" data-dev="7" checked>/.test(w.more()));
    await w.flick({ power: "7" }, false);
    check("so does the power switch", /<h2>Landing Purifier<\/h2><span class="d-s d-wait-word">Sent, waiting<\/span>/.test(w.main()));
    checkEq("and each was sent once", w.sent.slice(1), [["levoitControl", "childLock", "on"], ["turnOff", 7]]);
}

console.log("\na press that does not land");
{
    const w = world(), Err = w.ctx.IndigoAPIError, V = w.ctx.LevoitView;
    checkEq("what is said for each way it can fail", [new Err("HTTP 503"), new Err("Network error: Failed to fetch"), new Error("no answer from the plugin (timed out)"), new Error("The purifier is not connected to VeSync"), null,
                                                               new Err("Auth failed", 401), new Err("Guest access is read-only", 403)].map(V.whyNot),
            ["Not sent: the house could not take it. Press again in a moment.", "Not sent: there is no answer from the house.",
             "No answer came back in time, so the purifier may or may not have been told.", "Could not send that: The purifier is not connected to VeSync",
             "Not sent: the house could not take it. Press again in a moment.",
             "Not sent: the house refused this device's key.", "Could not send that: Guest access is read-only"]);
    w.hooks.cb(purifier()); await wait();
    w.reply.message = new Err("HTTP 503");
    await w.press("fanSpeed", "3");
    check("it is said in red words, and the button goes back", w.said().textContent === "Not sent: the house could not take it. Press again in a moment."
          && w.said().className === "d-s said bad" && !/d-waiting/.test(w.main()));
    w.reply.message = null; w.reply.gate = new Error("PIN cancelled");
    await w.press("mode", "manual");
    check("one refused at the gate goes back at once, not at the next reading", w.said().textContent === "Not sent: the control PIN is needed" && !/d-waiting/.test(w.main()));
    checkEq("and nothing of it is sent", w.sent, [["levoitControl", "fanSpeed", "3"]]);
    w.reply.gate = null;
    await w.press("mode", "manual");
    w.ctx.LevoitView.pressStatus = (v, press) => v.mode === press.value ? null : "late";
    w.hooks.cb(purifier());
    check("one the purifier has not shown is a caution", /has not shown that change yet/.test(w.said().textContent) && w.said().className === "d-s said caution");
    w.hooks.cb(purifier({ mode: "manual" }));
    check("and the caution goes when the change lands", w.said().textContent === "" && !/d-waiting/.test(w.main()));
}

console.log("\nthe chart");
{
    const w = world(), t0 = Date.now() / 1000;
    check("says it is being read, and has no empty picture", /<canvas [^>]*role="img" hidden>/.test(page) && /chartnote">Reading the chart…</.test(page) && /canvas\[hidden\] \{ display: none !important; \}/.test(css));
    check("Day and Week are the shared choice, and say which is chosen", /class="d-choice" role="group" aria-label="How far back"/.test(page) && /aria-pressed="\$\{h === \(_hours\[d\.id\] \|\| 24\)\}"/.test(page) && !/\.chip/.test(css));
    w.reply.history = { now: t0, bucketSeconds: 60, points: [{ t: t0 - 7200, min: 1, max: 9, avg: 3 }, { t: t0 - 3600, min: 2, max: 26, avg: 4 }] };
    w.hooks.cb(purifier()); await wait();
    check("the picture says what it shows", w.hooks.chart.canvas.ariaLabel === "Fine dust (PM2.5) over the last day. Lowest 1, highest 26 micrograms in a cubic metre.", w.hooks.chart.canvas.ariaLabel);
    checkEq("its lines have names a person would use", w.hooks.chart.spec.data.datasets.map(d => d.label), ["Highest", "Lowest", "Average"]);
    checkEq("times in words", [[0, 0], [4, 0], [12, 0], [14, 5], [20, 0]].map(([h, m]) => w.ctx.LevoitView.clock(new Date(2026, 11, 21, h, m))), ["midnight", "4am", "noon", "2:05pm", "8pm"]);
    const w2 = world();
    w2.reply.history = new Error("HTTP 500");
    w2.hooks.cb(purifier()); await wait();
    // Under the shipped client, and in the plugin's own words, for a browser with the key and for a guest.
    const NO_DB = /"(SQL Logger database not found[^"]*)"/.exec(fs.readFileSync(path.join(PAGES, "..", "..", "..", "Server Plugin", "history_db.py"), "utf8"))[1];
    for (const [who, config, route] of [["a paired browser", { apiKey: "made-up" }, /\/message\/[^/]+\/historyQuery\/$/], ["a guest", { guestToken: "made-up" }, /:8177\/guest\/history\?/]]) {
        const asked = [], c = vm.createContext({ window: {}, location: { protocol: "http:", hostname: "house.invalid" }, AbortController, setTimeout, clearTimeout, Error,
            fetch: async url => { asked.push(url); return { ok: false, status: 400, clone() { return this; }, json: async () => ({ ok: false, error: NO_DB }) }; } });
        vm.runInContext(read("dashboard.js") + "\n;globalThis.Client = IndigoAPI;", c);
        const w3 = world();
        w3.reply.history = await new c.Client(config).getHistory(7, "pm25", 24, 240).catch(e => e);
        w3.hooks.cb(purifier()); await wait();
        checkEq(`${who} in a house with no SQL Logger is told what the chart needs`, [w3.boxes["pur-7-chartnote"].textContent, route.test(asked[0])],
                ["The chart needs Indigo's SQL Logger plugin. Everything else works without it.", true]);
    }
    check("one that fails says so plainly, with no code", w2.boxes["pur-7-chartnote"].textContent === "Could not load the chart. It is tried again shortly." && w2.boxes["pur-7-chart"].hidden === true);
}

console.log("\npower and cost");
{
    const w = world();
    w.hooks.energy = { plug: { id: 8, name: "Landing Plug" }, today: { kwh: 0.08, pence: 1.3 }, week: { kwh: 0.66, pence: 10 }, rate: { words: "15p a unit" } };
    const plug = states => ({ id: 8, name: "Landing Plug", enabled: true, errorState: "", states });
    w.hooks.cb(purifier().concat(plug({ powerWatts: "3.9", deviceOnline: true }))); await wait();
    check("three figures and where they come from", /Power and cost 3\.9 W now 1\.3p today, 0\.08 kWh 10p last 7 days, 0\.66 kWh Priced at 15p a unit, as the battery it runs from is filled then\. Measured by Landing Plug\./.test(plain(w.more())), plain(w.more()));
    w.hooks.cb(purifier().concat(plug({ powerWatts: "3.9", deviceOnline: false })));
    check("a plug that is off the network has no watts now, in words", /Power and cost Not known now 1\.3p/.test(plain(w.more())), plain(w.more()));
}

console.log("\na page with nothing to show");
{
    const w = world(), Err = w.ctx.IndigoAPIError;
    w.hooks.bad(new Err("HTTP 503"));
    check("says so with no code", plain(w.boxes.content._html) === "No reading yet. The house could not give one. This page asks again every few seconds.", plain(w.boxes.content._html));
    w.hooks.bad(new Err("Network error: Failed to fetch"));
    check("and why, when nothing answers", /There is no answer from the house\./.test(plain(w.boxes.content._html)));
    w.hooks.ok(purifier());
    check("the next good answer draws the page", /Landing Purifier/.test(w.main()));
    const w2 = world(); w2.hooks.cb([]);
    check("no purifier at all says what to do", /^No air purifier found\. .* Install that plugin, give it your VeSync sign-in/.test(plain(w2.boxes.content._html)), plain(w2.boxes.content._html));
}

console.log("\nthe keyboard's place");
{
    const w = world();
    w.hooks.cb(purifier()); await wait();
    const n = { ...w.drawn };
    w.hooks.cb(purifier().concat({ id: 9, name: "Lamp", states: {} }));
    checkEq("cards that would read the same are not drawn again (F-202)", w.drawn, n);
    w.ctx.document.activeElement = Object.assign(w.control({ cmd: "fanSpeed", val: "3" }), { card: "pur-7-main" });
    w.hooks.cb(purifier({ pm25: 5 }));
    checkEq("one that is drawn again gives the keyboard its place back (F-203)", [w.drawn["pur-7-main"], w.ctx.document.activeElement && w.ctx.document.activeElement.dataset], [n["pur-7-main"] + 1, { cmd: "fanSpeed", val: "3" }]);
    check("and leaves the card beside it alone", w.drawn["pur-7-more"] === n["pur-7-more"]);
    w.ctx.document.activeElement = Object.assign(w.control({ switch: "display" }), { card: "pur-7-more" });
    w.hooks.cb(purifier({ filterLife: 59 }));
    checkEq("a switch too", w.ctx.document.activeElement && w.ctx.document.activeElement.dataset, { switch: "display" });
}

done();
