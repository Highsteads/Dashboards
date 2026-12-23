// Filename:    test_heating_boost_pin.mjs
// Description: The Heating page's boost and force buttons go through the PIN
//              guard (3.46.0). Every radiator's own + and − asked for the
//              control PIN when it was on the PIN list, but the boost panel
//              called the plugin directly, so a tablet that could not change
//              one radiator could heat the whole house for 24 hours. Presses
//              the page's own buttons, with the shipped IndigoAPI.gateAny
//              behind them.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1 (the page is run whole and its buttons are pressed: its new look has no callEvoAction to pick out)
//
// Run: node tests/test_heating_boost_pin.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { HOUSE, openHeating } from "./lib/heating.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const DASH = fs.readFileSync(path.join(PAGES, "dashboard.js"), "utf8");

function world({ pinIds = [], answer = "1234", guest = false } = {}) {
    const session = new Map();
    const asked = [], alerts = [];
    const ctx = {
        window: { INDIGO_CONFIG: { pinRequired: pinIds } },
        location: { protocol: "http:", hostname: "192.168.1.10" },
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        sessionStorage: { getItem: k => session.get(k) || null, setItem: (k, v) => session.set(k, v) },
        prompt: (q) => { asked.push(q); return answer; },
        alert: (m) => alerts.push(m),
        fetch: async () => { throw new Error("no network"); },
        setTimeout: () => 0, clearTimeout() {},
        document: { getElementById: () => null, querySelectorAll: () => [] },
        console, Date, Promise, JSON, Map,
    };
    vm.createContext(ctx);
    vm.runInContext(DASH + "\n;globalThis.IndigoAPI = IndigoAPI;", ctx);
    const api = new ctx.IndigoAPI(guest ? { guestToken: "g", baseURL: "x" } : { apiKey: "k", baseURL: "x" });
    // verifyPin: 1234 is the PIN.
    api._fetch = async (p, opts) => ({ valid: JSON.parse(opts.body).pin === "1234" });
    ctx.indigo = api;
    return { ctx, asked, alerts, session };
}

// ── the shared guard ──
{
    const w = world({ pinIds: [12] });
    await w.ctx.indigo.gateAny([11, 12]);
    check("gateAny asks when ANY id is on the PIN list", w.asked.length === 1);
    await w.ctx.indigo.gateAny([12]);
    check("and only once per session", w.asked.length === 1);
    const q = world({ pinIds: [99] });
    await q.ctx.indigo.gateAny([11, 12]);
    check("no protected id, no question", q.asked.length === 0);
    const one = world({ pinIds: [5] });
    await one.ctx.indigo._gate(5);
    check("_gate(id) is the same guard for one device", one.asked.length === 1);
}

// ── the boost buttons ──
// The page, with that guard in place of the stand-in's: the radiators are 1 to 5, 5 being the floor's thermostat.
async function press(words, options) {
    const w = world(options), p = await openHeating(HOUSE(), { house: { gateAny: ids => { w.ids = [...ids].sort(); return w.ctx.indigo.gateAny(ids); } } });
    await p.beat(); await p.pass(50);
    await p.press(p.button(words));
    await p.pass(500);
    await p.beat();
    return Object.assign(w, { sent: p.sent(), says: p.all(".d-note").map(n => n.words).filter(Boolean).join(" "), red: p.red() });
}
{
    const w = await press("24 hours", { pinIds: [2] });
    check("the 24-hour bypass with a protected zone asks for the PIN", w.asked.length === 1);
    checkEq("and then sends it", w.sent, ["forceHeatingOn24h"]);
    checkEq("every zone is guarded, the floor among them", w.ids, [1, 2, 3, 4, 5]);

    const wrong = await press("2 hours", { pinIds: [5], answer: "0000" });
    checkEq("a wrong PIN sends NOTHING", wrong.sent, []);
    checkEq("and says so, in the card that was pressed", [wrong.says, wrong.red], ["Not sent: wrong PIN", []]);

    const cancel = await press("1 hour", { pinIds: [3], answer: null });
    checkEq("a cancelled PIN sends nothing", cancel.sent, []);
    checkEq("and says so", cancel.says, "Cancelled");

    const open = await press("1 hour", {});
    checkEq("with no protected zone the boost goes straight through", [open.asked.length, open.sent], [0, ["startTimedBoost1h"]]);

    const log = await press("Write status to the log", { pinIds: [1], answer: "0000" });
    checkEq("the status is asked for behind the same guard", [log.sent, log.says], [[], "Not sent: wrong PIN"]);

    // A guest is offered none of them. Were one pressed all the same, the guard refuses it.
    const guest = await press("1 hour", { guest: true });
    checkEq("a guest device sends nothing", [guest.sent, guest.alerts.length], [[], 1]);
    const p = await openHeating(HOUSE(), { config: { guestToken: "g" } });
    await p.beat(); await p.pass(50);
    checkEq("and is not shown the buttons", p.all("[data-pick]").length, 0);
}

done();
