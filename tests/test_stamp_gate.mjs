// Filename:    test_stamp_gate.mjs
// Description: Node contract test for dashboards-gate.js (v2.70.0) — the
//              liveness gate that keeps every /message/ poller away from a
//              stopping plugin host (a request in flight there at host-stop
//              wedges the whole IWS event loop for ~298 s). Pins: verdicts
//              for run/stopping/404/unreachable, the memoised fetch window,
//              the SKEW-IMMUNE 12 s staleness edge (both sides), the
//              exponential backoff to its 60 s cap and its reset, and the
//              one-shot boot-change flag.
// Author:      CliveS & Claude Fable 5
// Date:        31-07-2026
// Version:     1.0
//
// Run: node tests/test_stamp_gate.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                      "Resources", "static", "pages", "dashboards-gate.js");

let NOW = 1_000_000;
let FETCHES = 0;
let RESPONDER = null;   // async () => Response-like; set per test

function mkResp(status, obj) {
    return { status, ok: status >= 200 && status < 300, json: async () => obj };
}

let DOC = { hidden: false };
let WINDOW_EVENTS = {};

function loadGate() {
    const win = { addEventListener: (n, f) => { WINDOW_EVENTS[n] = f; } };
    WINDOW_EVENTS = {};
    const ctx = {
        window: win,
        document: DOC,
        Date: { now: () => NOW },
        fetch: async (...a) => { FETCHES++; return RESPONDER(...a); },
        AbortController: class { constructor() { this.signal = {}; } abort() {} },
        setTimeout: () => 0,
        clearTimeout: () => {},
        console,
    };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(SRC, "utf8"), ctx);
    return win.DashGate;
}

// Fresh gate per test — module state is deliberately sticky in production.
function fresh() {
    FETCHES = 0;
    DOC.hidden = false;
    RESPONDER = async () => { throw new Error("no responder set"); };
    return loadGate();
}

const C = loadGate()._constants;   // FETCH_MS, STALE_MS, BACKOFF_BASE_MS, BACKOFF_MAX_MS

const tests = {
    async "a live run stamp with an advancing ts is ok"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        assert.equal(await g.check(), "ok");
    },

    async "checks inside the memoise window share one fetch"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        await g.check();
        NOW += C.FETCH_MS - 1;
        assert.equal(await g.check(), "ok");
        assert.equal(FETCHES, 1, "second check must reuse the memoised verdict");
    },

    async "a stopping sentinel is down"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "stopping" });
        assert.equal(await g.check(), "down");
    },

    async "a 404 is nogate — never down"() {
        const g = fresh();
        RESPONDER = async () => mkResp(404, {});
        assert.equal(await g.check(), "nogate");
        assert.equal(g._state.backoffMs, 0, "nogate must not start a backoff");
    },

    async "nogate rechecks lazily — IWS logs a warning per 404"() {
        const g = fresh();
        RESPONDER = async () => mkResp(404, {});
        await g.check();
        NOW += C.NOGATE_RECHECK_MS - 1;
        assert.equal(await g.check(), "nogate");
        assert.equal(FETCHES, 1, "no refetch inside the lazy window");
        NOW += 2;
        await g.check();
        assert.equal(FETCHES, 2, "and it does eventually recheck");
    },

    async "an unreachable stamp is down"() {
        const g = fresh();
        RESPONDER = async () => { throw new Error("net down"); };
        assert.equal(await g.check(), "down");
    },

    // 3.98.0: "down" says why, so a phone with no signal is not told the
    // plugin is restarting.
    async "no answer at all is down because the house is unreachable"() {
        const g = fresh();
        RESPONDER = async () => { throw new TypeError("Failed to fetch"); };
        await g.check();
        assert.equal(g.reason(), "unreachable");
        assert.match(g.downWords(), /not answering/);
        assert.doesNotMatch(g.downWords(), /restarting/);
    },

    async "a stopping plugin is down because it stopped"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "stopping" });
        await g.check();
        assert.equal(g.reason(), "stopped");
        assert.match(g.downWords(), /restarting/);
    },

    async "a 5xx is down because the plugin is unwell, not unreachable"() {
        const g = fresh();
        RESPONDER = async () => mkResp(500, {});
        await g.check();
        assert.equal(g.reason(), "stopped");
    },

    async "the reason clears when the house answers again"() {
        const g = fresh();
        RESPONDER = async () => { throw new TypeError("Failed to fetch"); };
        await g.check();
        NOW += C.BACKOFF_MAX_MS + 1;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        assert.equal(await g.check(), "ok");
        assert.equal(g.reason(), "");
    },

    async "back online, an unreachable gate looks again at once"() {
        const g = fresh();
        RESPONDER = async () => { throw new TypeError("Failed to fetch"); };
        await g.check(); NOW += 1; await g.check(); NOW += 1;
        assert.ok(g._state.backoffUntil > NOW, "it is backing off");
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        WINDOW_EVENTS.online();
        assert.equal(await g.check(), "ok", "the next check asks the house straight away");
    },

    async "back online does not cut short a stopping plugin's back-off"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "stopping" });
        await g.check();
        const before = FETCHES;
        WINDOW_EVENTS.online();
        NOW += 1;
        assert.equal(await g.check(), "down");
        assert.equal(FETCHES, before, "no extra look while the plugin stops");
    },

    async "a second look that is never answered is given up on, as the first is"() {
        // Every request of the page waits for this answer.
        const g = fresh();
        g._setSleep(async () => {});
        NOW = (1e9 + 1000) * 1000;
        const given = [];
        RESPONDER = async (_, o) => { given.push(!!(o && o.signal)); return mkResp(200, { v: 1, boot: 10, ts: 1e9 + 1, state: "run" }); };
        await g.check();
        assert.deepEqual(given, [true, true]);
    },

    async "a second look that gets no answer is unreachable"() {
        const g = fresh();
        g._setSleep(async () => {});
        NOW = (1e9 + 1000) * 1000;
        let n = 0;
        RESPONDER = async () => { n++; if (n === 1) return mkResp(200, { v: 1, boot: 10, ts: 1e9 + 1, state: "run" });
                                  throw new TypeError("Failed to fetch"); };
        assert.equal(await g.check(), "down");
        assert.equal(g.reason(), "unreachable");
    },

    async "a 404 (no gate) has no reason"() {
        const g = fresh();
        RESPONDER = async () => mkResp(404, {});
        await g.check();
        assert.equal(g.reason(), "");
    },

    async "a 5xx is down"() {
        const g = fresh();
        RESPONDER = async () => mkResp(500, {});
        assert.equal(await g.check(), "down");
    },

    async "a ts frozen for exactly STALE_MS is still ok (strict edge)"() {
        const g = fresh();
        // Seed: the value 500 was first seen STALE_MS ago on the client clock.
        g._state.lastTs = 500;
        g._state.lastAdvance = NOW - C.STALE_MS;
        g._state.boot = 10;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        assert.equal(await g.check(), "ok");
    },

    async "a ts frozen for STALE_MS+1 is down"() {
        const g = fresh();
        g._state.lastTs = 500;
        g._state.lastAdvance = NOW - C.STALE_MS - 1;
        g._state.boot = 10;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        assert.equal(await g.check(), "down");
    },

    async "backoff doubles to the cap and answers from memory meanwhile"() {
        const g = fresh();
        RESPONDER = async () => { throw new Error("still down"); };
        const seen = [];
        for (let i = 0; i < 7; i++) {
            NOW += C.BACKOFF_MAX_MS + C.FETCH_MS;   // past any backoff window
            await g.check();
            seen.push(g._state.backoffMs);
        }
        assert.deepEqual(seen, [3000, 6000, 12000, 24000, 48000, 60000, 60000],
            "3 s base, doubling, capped at 60 s");
        // Inside the window: instant "down", zero fetches.
        const before = FETCHES;
        NOW += 1;
        assert.equal(await g.check(), "down");
        assert.equal(FETCHES, before, "no fetch while backing off");
    },

    async "an advancing ts resets the backoff and returns ok"() {
        const g = fresh();
        RESPONDER = async () => { throw new Error("down"); };
        NOW += C.FETCH_MS + 1; await g.check();
        NOW += C.BACKOFF_MAX_MS; await g.check();
        assert.ok(g._state.backoffMs > 0);
        let ts = 900;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: ++ts, state: "run" });
        NOW += C.BACKOFF_MAX_MS;
        assert.equal(await g.check(), "ok");
        assert.equal(g._state.backoffMs, 0, "recovery must clear the backoff");
    },

    async "bootChanged fires once per boot change, never on first sight"() {
        const g = fresh();
        let ts = 100;
        let boot = 111;
        RESPONDER = async () => mkResp(200, { v: 1, boot, ts: ++ts, state: "run" });
        await g.check();
        assert.equal(g.bootChanged(), false, "first sight of a boot is not a change");
        boot = 222;
        NOW += C.FETCH_MS + 1;
        await g.check();
        assert.equal(g.bootChanged(), true, "restart must be reported");
        assert.equal(g.bootChanged(), false, "and reported exactly once");
    },
    async "a hidden page starts no stamp fetch"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        assert.equal(await g.check(), "ok");
        DOC.hidden = true;
        NOW += C.FETCH_MS * 5;
        assert.equal(await g.check(), "ok", "answers from the last verdict");
        assert.equal(FETCHES, 1, "no request is sent for a page nobody can see");
    },

    async "a page that is leaving starts no stamp fetch, and pageshow restores it"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        WINDOW_EVENTS.pagehide();
        NOW += C.FETCH_MS + 1;
        await g.check();
        assert.equal(FETCHES, 0);
        WINDOW_EVENTS.pageshow();
        await g.check();
        assert.equal(FETCHES, 1, "back from the bfcache it fetches again");
    },

    async "a press that waits for a look as its page is left goes by the last verdict"() {
        const g = fresh();
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run" });
        await g.check();
        NOW += C.FETCH_MS + 1;
        let answer = null;
        RESPONDER = () => new Promise(r => { answer = r; });      // a slow line
        let went = "";
        const press = g.check().then(v => { went = v; });
        await new Promise(r => setImmediate(r));
        assert.equal(went, "", "it waits for the look");
        WINDOW_EVENTS.pagehide();
        await press;
        assert.equal(went, "ok", "and goes as the page does, instead of never");
        WINDOW_EVENTS.pageshow();
        answer(mkResp(200, { v: 1, boot: 10, ts: 501, state: "run" }));
        await new Promise(r => setImmediate(r));
        NOW += C.FETCH_MS + 1;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 502, state: "run" });
        assert.equal(await g.check(), "ok", "the late answer upsets nothing");
    },

    async "coming back from hidden is a first sight, not a missed heartbeat"() {
        const g = fresh();
        let ts = 500;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: ++ts, state: "run" });
        await g.check();
        DOC.hidden = true;
        NOW += 600000;                       // ten quiet minutes
        await g.check();
        DOC.hidden = false;
        assert.equal(await g.check(), "ok", "a long silence must not read as down");
        assert.equal(FETCHES, 2);
    },

    async "coming back from hidden still spots a plugin that died while away"() {
        const g = fresh();
        g._state.lastVerdict = "ok";
        DOC.hidden = true;
        await g.check();
        DOC.hidden = false;
        NOW = (1e9 + 1000) * 1000;           // a real-looking epoch clock
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 1e9 + 1000 - 600, state: "run" });
        g._setSleep(async () => {});         // the second look, without the wait
        assert.equal(await g.check(), "down");
        assert.equal(FETCHES, 2, "it looked twice before saying so");
    },

    // 3.73.13 ----------------------------------------------------------
    async "a device whose clock runs fast is not told the plugin is restarting"() {
        const g = fresh();
        NOW = (1e9 + 1000) * 1000;           // this device thinks it is ten minutes later than the server does
        let ts = 1e9 + 1000 - 600;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: (ts += 2), state: "run" });
        g._setSleep(async () => {});
        assert.equal(await g.check(), "ok", "the stamp moved between the two looks, so the writer is alive");
    },

    async "a page that looks every five minutes spots a writer that stopped in between"() {
        const g = fresh();
        NOW = (1e9 + 1000) * 1000;
        let ts = 1e9 + 1000;                 // clocks agree
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts, state: "run" });
        assert.equal(await g.check(), "ok");
        NOW += 300000;                       // five minutes on...
        ts += 60;                            // ...and the stamp is only one minute on: it stopped four minutes ago
        assert.equal(await g.check(), "down");
    },

    async "and is content with one that kept up"() {
        const g = fresh();
        NOW = (1e9 + 1000) * 1000;
        let ts = 1e9 + 1000;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts, state: "run" });
        await g.check();
        NOW += 300000; ts += 299;            // written a second ago
        assert.equal(await g.check(), "ok");
        NOW += 900000; ts += 901;            // fifteen minutes, and a restart in between changes nothing
        assert.equal(await g.check(), "ok");
    },

    async "a server clock stepped back is not read as a stopped writer"() {
        const g = fresh();
        NOW = (1e9 + 1000) * 1000;
        let ts = 1e9 + 1000;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts, state: "run" });
        await g.check();
        NOW += 3000; ts -= 40;               // NTP pulled the server back
        assert.equal(await g.check(), "ok");
    },

    async "the mark of the rooms' list is passed on (F-014)"() {
        const g = fresh();
        assert.equal(g.rooms(), "", "no stamp has been read");
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 500, state: "run", rooms: "a1b2c3" });
        await g.check();
        assert.equal(g.rooms(), "a1b2c3");
        NOW += 3000;
        RESPONDER = async () => { throw new Error("no network"); };
        await g.check();
        assert.equal(g.rooms(), "a1b2c3", "a stamp that does not come says nothing about the rooms");
        NOW += 5000;
        RESPONDER = async () => mkResp(200, { v: 1, boot: 10, ts: 508, state: "run" });
        await g.check();
        assert.equal(g.rooms(), "", "a plugin that gives none");
    },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
    try { await fn(); console.log("  ok  - " + name); }
    catch (e) { failed++; console.error("  FAIL - " + name + "\n        " + e.message); }
}
console.log(`\n${Object.keys(tests).length - failed}/${Object.keys(tests).length} node tests passed`);
process.exit(failed ? 1 : 0);
