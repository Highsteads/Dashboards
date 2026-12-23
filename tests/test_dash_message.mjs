// Filename:    test_dash_message.mjs
// Description: Contract test for DashUI.message (v3.28.0) — the one way a page
//              calls this plugin. It must refuse while the plugin restarts
//              (the five-minute IWS wedge), send the Bearer key, retry a
//              pending 503, surface the server's own error text, time out, and
//              flag an auth failure.
// Author:      CliveS & Claude Opus 5.5
// Date:        23-09-2026
// Version:     1.0
//
// Run: node tests/test_dash_message.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                                      "Resources", "static", "pages", "dashboards-ui.js"), "utf8");
function page({ gate = "up", key = "k123", replies = [], timer = setTimeout, why } = {}) {
    const calls = [];
    const win = { setTimeout: timer, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise,
                  AbortController, INDIGO_CONFIG: { apiKey: key },
                  DashGate: { check: async () => (Array.isArray(gate) ? (gate.shift() || "ok") : gate),
                              ...(why === undefined ? {} : { reason: () => why }) } };
    win.window = win;
    win.fetch = async (url, opts) => {
        calls.push({ url, opts });
        const r = replies.shift();
        if (r instanceof Error) throw r;
        if (r === "hang") {
            return new Promise((res, rej) => opts.signal.addEventListener("abort",
                () => { const e = new Error("aborted"); e.name = "AbortError"; rej(e); }));
        }
        if (r === "stall-body") {
            // Headers arrive; the body never finishes and ignores the abort.
            return { ok: true, status: 200, json: () => new Promise(() => {}) };
        }
        return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
    };
    vm.createContext(win);
    vm.runInContext(src, win);
    return { M: win.DashUI.message, ui: win.DashUI, calls };
}

{
    const { M, calls } = page({ replies: [{ status: 200, body: { ok: true, v: 1 } }] });
    const d = await M("carbonAdvisor", { a: 1 });
    check("resolves to the parsed reply", d.v === 1);
    check("posts to the plugin's endpoint", calls[0].url === "/message/com.clives.indigoplugin.dashboards/carbonAdvisor/");
    check("sends the Bearer key", calls[0].opts.headers.Authorization === "Bearer k123");
    check("sends the body as JSON", calls[0].opts.body === '{"a":1}' && calls[0].opts.method === "POST");
}
{
    const { M, calls } = page({ replies: [{ status: 200, body: {} }, { status: 200, body: {} }] });
    await M("pulseRelay", { deviceId: 1 }, { keepalive: true });
    await M("sigenApi", {});
    check("a press may ask to go though the page is left; nothing else does", calls[0].opts.keepalive === true && calls[1].opts.keepalive === false);
}
{
    // F-192: a page opened while the plugin restarts says that, not that the house is out of reach.
    const say = why => { const { ui } = page({ why }); return ui.noReadingWords(); };
    check("restarting: it says so, and that the page fills in by itself", say("stopped") === "The dashboard is restarting. This page will fill in by itself.");
    check("no route to the house, or no reason known: out of reach, and still trying", ["unreachable", "", undefined].every(w => say(w) === "Cannot reach the house yet. Trying again."));
}
{
    const { M, calls } = page({ gate: "down", replies: [{ status: 200, body: {} }] });
    let err = null; try { await M("x"); } catch (e) { err = e; }
    check("refuses while the plugin restarts, without a request", err && /restarting/.test(err.message) && calls.length === 0);
}
{
    // 3.98.0: the gate's own words reach the caller, so a phone with no
    // signal is told the house is not answering, not that the plugin restarts.
    const win = { setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise,
                  AbortController, INDIGO_CONFIG: { apiKey: "k" },
                  DashGate: { check: async () => "down",
                              downWords: () => "the house is not answering: this device may have lost its connection, or the server may be down" } };
    win.window = win;
    win.fetch = async () => { throw new Error("must not fetch"); };
    vm.createContext(win);
    vm.runInContext(src, win);
    let err = null;
    try { await win.DashUI.message("x"); } catch (e) { err = e; }
    check("an unreachable house says so, not 'restarting'",
          err && /not answering/.test(err.message) && !/restarting/.test(err.message), err && err.message);
}
{
    const { M, calls } = page({ key: "" });
    let err = null; try { await M("x"); } catch (e) { err = e; }
    check("no key, no request", err && calls.length === 0);
}
{
    let waited = 0;
    const { M, calls } = page({ replies: [
        { status: 503, body: { ok: false, pending: true, error: "building" } },
        { status: 503, body: { ok: false, pending: true, error: "building" } },
        { status: 200, body: { ok: true, done: 1 } }] });
    const d = await M("timelineDay", {}, { everyMs: 5, onWait: () => waited++ });
    check("retries a pending 503 until the answer lands", d.done === 1 && calls.length === 3);
    check("calls onWait once", waited === 1);
}
{
    const { M } = page({ replies: Array(50).fill({ status: 503, body: { pending: true, error: "still building" } }) });
    let err = null; try { await M("x", {}, { everyMs: 5, pendingMs: 40 }); } catch (e) { err = e; }
    check("gives up on pending after pendingMs", err && err.status === 503 && /still building/.test(err.message));
}
{
    // 3.109.3: two quick asks, for an answer that was nearly ready, then one a second.
    const gaps = [];
    const fast = (fn, ms) => { if (ms < 12000) { gaps.push(ms); ms = 0; } return setTimeout(fn, ms); };
    const busy = Array(5).fill({ status: 503, body: { pending: true } });
    const { M } = page({ replies: [...busy, { status: 200, body: { done: 1 } }], timer: fast });
    const d = await M("x");
    check("asks again after 0.4 s twice, then each second", d.done === 1 && String(gaps) === "400,400,1000,1000,1000", String(gaps));
    gaps.length = 0;
    const own = page({ replies: [...busy, { status: 200, body: {} }], timer: fast });
    await own.M("x", {}, { everyMs: 7 });
    check("a page that names its own pause keeps it", String(gaps) === "7,7,7,7,7", String(gaps));
}
{
    const { M } = page({ replies: [{ status: 503, body: { error: "SigenEnergyManager is not installed" } }] });
    let err = null; try { await M("sigenApi"); } catch (e) { err = e; }
    check("a 503 that is not pending is an error, not a retry", err && err.status === 503 && /not installed/.test(err.message));
}
{
    const { M } = page({ replies: [{ status: 400, body: { ok: false, error: "date must be YYYY-MM-DD" } }] });
    let err = null; try { await M("timelineDay", { date: "x" }); } catch (e) { err = e; }
    check("the server's own error text reaches the page", err && err.message === "date must be YYYY-MM-DD" && err.status === 400);
    check("and the body comes with it", err && err.body && err.body.ok === false);
}
{
    const { M } = page({ replies: [{ status: 401, body: null }] });
    let err = null; try { await M("x"); } catch (e) { err = e; }
    check("401 is flagged as an auth failure", err && err.auth === true && err.status === 401);
}
{
    const { M } = page({ replies: ["hang"] });
    let err = null; const t0 = Date.now();
    try { await M("x", {}, { timeoutMs: 50 }); } catch (e) { err = e; }
    check("times out rather than hanging", err && /timed out/.test(err.message) && Date.now() - t0 < 1000);
}
{
    const { M } = page({ replies: [new TypeError("Failed to fetch")] });
    let err = null; try { await M("x"); } catch (e) { err = e; }
    check("a network failure says so", err && /network error/.test(err.message));
}
{
    // Review 02-10-2026: the gate was asked once, then pending retries went on
    // posting while the plugin stopped.
    const { M, calls } = page({ gate: ["ok", "down"],
                                replies: [{ status: 503, body: { pending: true } }, { status: 200, body: {} }] });
    let err = null;
    try { await M("x", {}, { everyMs: 5 }); } catch (e) { err = e; }
    check("asks the gate again before a retry, and stops when it says down",
          err && /restarting/.test(err.message) && calls.length === 1);
}
{
    // A body that stalls after the headers must still time out.
    const { M } = page({ replies: ["stall-body"] });
    let err = null; const t0 = Date.now();
    try { await M("x", {}, { timeoutMs: 50 }); } catch (e) { err = e; }
    check("a reply that stalls part-way through its body times out",
          err && /stopped part-way/.test(err.message) && Date.now() - t0 < 1000);
}
done();
