// Filename:    test_dash_poll.mjs
// Description: Contract test for DashUI.poll (v3.28.0): one polling loop for
//              every page. It must skip a tick while the tab is hidden, never
//              start a run while the last is still in flight, run at once when
//              the tab comes back, and stop when told.
// Author:      CliveS & Claude Opus 5.5
// Date:        23-09-2026
// Version:     1.0
//
// Run: node tests/test_dash_poll.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const listeners = {};
const doc = { hidden: false, addEventListener: (e, f) => { (listeners[e] = listeners[e] || []).push(f); },
              removeEventListener: (e, f) => { listeners[e] = (listeners[e] || []).filter(x => x !== f); } };
const win = { document: doc, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, Promise };
win.window = win;
vm.createContext(win);
vm.runInContext(src, win);
const poll = win.DashUI.poll;

{
    let n = 0;
    const p = poll(() => { n++; }, 20);
    check("runs at once", n === 1);
    await sleep(70);
    check("and on every tick", n >= 3);
    p.stop();
    const was = n; await sleep(60);
    check("stop means stop", n === was);
}
{
    let n = 0;
    doc.hidden = true;
    const p = poll(() => { n++; }, 15);
    await sleep(60);
    check("a hidden tab does not poll", n === 0);
    doc.hidden = false;
    (listeners.visibilitychange || []).forEach(f => f());
    check("coming back runs at once", n === 1);
    p.stop();
}
{
    // A long answer need not be fetched anew at every glance (3.109.0).
    let n = 0, got;
    const back = () => (listeners.visibilitychange || []).forEach(f => f());
    const p = poll(async () => { n++; return got; }, 60000, { backAfterMs: 60 });
    await sleep(5); back();
    check("coming back soon after an answer asks for nothing", n === 1);
    await sleep(70); got = false; back(); await sleep(5);
    check("coming back later asks", n === 2);
    back(); await sleep(5);
    check("and so does coming back when the last one brought nothing", n === 3);
    p.stop();
}
{
    let started = 0, release;
    const p = poll(() => { started++; return new Promise(r => { release = r; }); }, 10);
    await sleep(60);
    check("a slow run is never overtaken by the next tick", started === 1);
    release(); await sleep(25);
    check("the next tick runs once it has settled", started === 2);
    p.stop(); release();
}
{
    let n = 0;
    const p = poll(() => { n++; throw new Error("boom"); }, 15);
    await sleep(50);
    check("a run that throws does not stop the loop", n >= 2);
    p.stop();
}
{
    // Nothing came: asked again in half a minute, where the next round of a
    // slow page is a quarter of an hour away (3.109.0).
    const waits = [], w = { document: doc, setTimeout: (f, ms) => { waits.push({ f, ms }); return waits.length; }, clearTimeout: i => { if (i) waits[i - 1].gone = true; },
                            setInterval: () => 0, clearInterval() {}, Date, Math, Promise };
    w.window = w;
    vm.createContext(w);
    vm.runInContext(src, w);
    const turn = async () => { for (let i = 0; i < 10; i++) await null; };
    let n = 0, got = false;
    const p = w.DashUI.poll(async () => { n++; return got; }, 900000);
    await turn();
    check("a slow page that got nothing asks again in half a minute", n === 1 && waits.length === 1 && waits[0].ms === 30000);
    waits[0].f(); await turn();
    check("and again while it gets nothing", n === 2 && waits.length === 2);
    got = undefined; waits[1].f(); await turn();
    check("then goes back to its own round", n === 3 && waits.length === 2);
    got = false; p.run(); await turn(); p.stop();
    check("stop means stop here too", waits.length === 3 && waits[2].gone);
    const before = waits.length;
    w.DashUI.poll(async () => false, 15000); await turn();
    check("a page that asks often is left to its own round", waits.length === before);
}
{
    // Pages that poll the plugin go through DashUI.poll, not a bare timer.
    const bare = [];
    for (const f of ["carbon.html", "cost.html", "meter.html", "mains.html", "laundry.html",
                     "presence.html", "scenes.html", "system-health.html", "activity.html"]) {
        const s = fs.readFileSync(path.join(PAGES, f), "utf8");
        if (/setInterval\((load|tick|refreshVpp|refreshWeekCompare)\b/.test(s)) bare.push(f);
    }
    check("no page polls the plugin with a bare setInterval" + (bare.length ? ": " + bare.join(", ") : ""), bare.length === 0);
}
done();
