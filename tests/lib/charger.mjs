// Filename:    tests/lib/charger.mjs
// Description: The Car charger page (charger.html), run whole in a made-up
//              house with a made-up myenergi Zappi. The charger does as it is
//              told a few seconds later and says so in its next report, as the
//              real one does: a test presses a button and reads what the page
//              then says. It can also do nothing of what it is told, refuse, or
//              give no answer, whether or not it did as it was asked. No press
//              in a test can reach a real charger.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";
import { MIN, NOW, stamp } from "./controls.mjs";

export { MIN, NOW, stamp };
export const HOUR = 60 * MIN;

/* A charger as the Zappi plugin writes it, at rest: no car, Eco+, no boost. */
export const zappi = (states = {}, more = {}) => ({
    id: 501, name: "Garage Charger", pluginId: "com.clives.indigoplugin.zappi", deviceTypeId: "zappi", class: "indigo.Device", enabled: true, errorState: "", ...more,
    states: { online: true, lastReport: stamp(NOW - 20000), plugState: "unplugged", chargeState: "paused", chargePowerW: 0, sessionKwh: 0, mode: "ecoPlus", minGreenLevel: 100,
              guardState: "watching", guardPausedFrom: "", boostActive: false, boostKwh: 0, boostTimers: "None", ...states } });
/* The same with a car on it. */
export const car = (states = {}, more = {}) => zappi({ plugState: "connected", ...states }, more);
export const charging = (states = {}, more = {}) => car({ plugState: "charging", chargeState: "charging", chargePowerW: 7210, sessionKwh: 12.5, mode: "eco", ...states }, more);

/* What was recorded of the energy that went in: nothing until `sinceMin`
   minutes before the end, then a steady rise to `kwh`. Every five minutes, as
   the plugin answers. */
export function record(kwh, sinceMin, { hours = 36, now = NOW, before = 0 } = {}) {
    const end = Math.floor(now / 1000), n = hours * 12, from = n - Math.round(sinceMin / 5), points = [];
    for (let i = 0; i < n; i++) {
        const of = k => (i < from ? before : kwh * Math.min(1, (i - from + k) / (n - from)));
        points.push({ t: end - (n - i) * 300, min: of(0), max: of(1), avg: of(0.5), n: 5 });
    }
    return { ok: true, hours, bucketSeconds: 300, points };
}

/* devices  the house's devices, which the charger's obedience changes
   box      what the charger makes of a press, and may be changed as the test
            goes on: obeys, slowMs, answer (null: it says "accepted"; else the
            reply, a number or an Error)
   history  what is recorded of the energy that went in: a list, or an Error  */
export async function openCharger(devices = [zappi()], { box = {}, history = new Error("no record"), house = {}, config = {}, page = "charger.html", ...rest } = {}) {
    let p = null;
    const by = () => Object.fromEntries(devices.map(d => [d.id, d]));
    const b = { obeys: true, slowMs: 6000, answer: null, ...box };
    const does = (what, m) => {
        const st = by()[m.deviceId].states;
        const change = what === "chargerMode" ? { mode: m.mode } : m.action === "stop" ? { boostActive: false, boostKwh: 0 } : { boostActive: true, boostKwh: m.kwh };
        if (b.obeys) p.clock.setTimeout(() => Object.assign(st, change), b.slowMs);
        return b.answer ?? { httpStatus: 202, ok: true, deviceId: m.deviceId };
    };
    p = await openPage(page, { config: { sigenDeviceId: 9, ...config }, at: NOW, ...rest,
        house: { getHistory: () => { if (history instanceof Error) throw history; return structuredClone(history); }, ...house },
        answer: (what, body, me) => { p = me; return /^charger(Mode|Boost)$/.test(what) ? does(what, body) : 404; } });
    const kept = [], fetch = p.win.fetch;
    p.win.fetch = (url, o) => { if (o && o.keepalive) kept.push(url); return fetch(url, o); };
    return Object.assign(p, {
        box: b, kept,
        // One poll that is answered. The charger has reported a moment ago, unless it is not answering.
        async beat() { const at = p.clock.now(); devices.forEach(d => { if (d.states.online === true && !d.quiet) d.states.lastReport = stamp(at - 5000); }); await p.readings(devices); return p; },
        async wait(ms) { for (let t = 0; t < ms; t += 3000) { await p.beat(); await p.pass(Math.min(3000, ms - t)); } await p.beat(); return p; },
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        part: (what, id = 501) => p.text(`[data-part="${id}:${what}"]`),
        card: title => { const h = p.all("section").find(s => s.querySelector("header") && s.querySelector("header").words === title); return h ? h.querySelector(".d-card").words : ""; },
        // What was asked of the charger, as it was asked.
        sent: () => p.asked.filter(a => /^charger/.test(a[0])).map(a => [a[0], a[1]]),
        looked: () => p.reads.filter(r => r[0] === "getHistory").map(r => r.slice(1)),
        gated: () => p.commands.filter(c => c[0] === "gateAny").map(c => c[1]),
        red: () => p.all(".d-waiting").map(e => e.words),
        blue: () => p.all('button[aria-pressed="true"]').map(e => e.words),
        off: () => p.all('button[aria-disabled="true"]').map(e => e.words),
        told: () => (p.has(".dsh-act-told") ? p.one(".dsh-act-told").textContent : ""),
        hide(on) { p.doc.hidden = on; p.doc.visibilityState = on ? "hidden" : "visible"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); },
    });
}
