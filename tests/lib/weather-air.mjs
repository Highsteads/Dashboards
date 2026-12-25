// Filename:    tests/lib/weather-air.mjs
// Description: A made-up weather station, forecast and air purifier, for the
//              tests of Weather (ecowitt.html), of Air (levoit.html) and of
//              Home's Weather card. Every name and figure is made up. No press
//              in a test can reach a real purifier: the stand-in house records
//              what was sent and, if asked to, does it a moment later.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage, read } from "./page.mjs";
import { MIN, NOW, stamp } from "./controls.mjs";

export { MIN, NOW, stamp };
export const HOUR = 60 * MIN;

const ECOWITT = "com.clives.indigoplugin.ecowitt";
export const eco = (id, name, states, more = {}, at = NOW) => ({ id, name, pluginId: ECOWITT, class: "indigo.Device", enabled: true, errorState: "", deviceTypeId: "ecowittSensor",
    lastChanged: stamp(at), ...more, states: { deviceOnline: true, lastUpdate: stamp(at - 10000), ...states } });
/* The station, a sensor at a time: station({ rain: { rainRate: "1.2" } }).
   null leaves a sensor out, and `at` is when they were all heard. */
export function station(over = {}, at = NOW) {
    const of = (key, id, name, states) => (over[key] === null ? [] : [eco(id, name, { ...states, ...(over[key] || {}) }, (over[key] || {}).more, at)]);
    return [
        ...of("outdoor", 1, "Garden Outdoor", { temperature: "11.4", temperatureUnit: "degC", humidity: "91", dewPoint: "10.0", vpd: "0.07", feelsLike: "11.4" }),
        ...of("wind", 2, "Garden Wind", { windSpeed: "2", windGust: "4", maxDailyGust: "9", windDirection: "250", windDirectionCardinal: "WSW", windSpeedUnit: "m/s" }),
        ...of("rain", 3, "Garden Rain", { rainDaily: "0", rainEvent: "1.4", rainWeekly: "8", rainMonthly: "33", rainYearly: "666", rainRate: "0", rainUnit: "mm", batteryLow: false }),
        ...of("uv", 4, "Garden Sun", { solarRadiation: "0", uvIndex: "0" }),
        ...of("indoor", 5, "Kitchen Indoor", { temperature: "20.5", temperatureUnit: "degC", humidity: "49", pressureAbsolute: "981", pressureRelative: "981", pressureRelativeUnit: "hPa" }),
        ...of("gateway", 6, "Station", { stationType: "EasyStation_V5", model: "HP0000_Pro_V1", connectionStatus: "Live", frequency: "868M", interval: "8", runtime: "79200" }),
    ];
}
export const inverter = (watts, at = NOW, more = {}) => ({ id: 7, name: "Inverter", enabled: true, errorState: "", lastSuccessfulComm: stamp(at), ...more, states: { pvPowerWatts: String(watts) } });
export const forecast = (more = {}, at = NOW) => ({ _writeTs: at / 1000 - 600, today_summary: "light rain", today_min: 10.6, today_max: 13.2, now_uvi: 1.2,
    sunrise: Date.UTC(2026, 11, 22, 8, 17) / 1000, sunset: Date.UTC(2026, 11, 22, 15, 42) / 1000, ...more });

/* sky  the weather.json there is, or null, or what gives it when asked; records  { state: reply or Error }  */
export async function openWeather({ sky = forecast(), records = {}, config = {}, house = {}, ...rest } = {}) {
    const p = await openPage("ecowitt.html", { at: NOW, config, ...rest, answer: what => (what === "weather.json" ? (typeof sky === "function" ? sky() : sky) || 404 : 404),
        house: { getHistory: (id, state) => { const r = records[state]; if (!r) throw new Error("no record"); if (r instanceof Error) throw r; return structuredClone(r); }, ...house } });
    const card = title => p.all("section").find(s => s.querySelector("header") && s.querySelector("header").querySelector("h2").words === title);
    p.win.DashChart.show = (box, spec) => { p.drawn[spec.id] = spec; };
    Object.assign(p, {
        drawn: {},
        async show(devices) { await p.readings(devices); await p.pass(3100); return p; },
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        card: title => { const s = card(title); return s ? s.querySelector(".d-card").words : null; },
        cards: () => p.all("#cards h2").map(h => h.words),
        // The scripts that a sheet asks for, one after the other as it asks: which they were. fail: the first does not come.
        async fetched({ fail = false } = {}) {
            const got = [];
            for (let s; (s = p.all("script").find(x => x.src && x.onload && !x.came));) {
                s.came = true;
                got.push(s.src);
                if (fail) { s.onerror(); await p.pass(1); break; }
                p.run(read(s.src));
                s.onload();
                await p.pass(1);
            }
            return got;
        },
    });
    return p;
}

/* ── the purifier ───────────────────────────────────────────────────────── */
export const purifier = (states = {}, more = {}) => ({ id: 4300, name: "Landing Purifier", class: "indigo.RelayDevice", onState: true, errorState: "", enabled: true, ...more,
    states: { pm25: 4, airQuality: 1, filterLife: 60, fanLevel: 2, mode: "auto", autoPreference: "default", childLock: false, displayOn: true, deviceOnline: true, lastUpdate: stamp(NOW - 5000), ...states } });
export const plug = (states = {}, more = {}) => ({ id: 8, name: "Landing Plug", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, lastChanged: stamp(NOW), ...more, states: { powerWatts: "3.9", deviceOnline: true, ...states } });
export const COST = { ok: true, plug: { id: 8, name: "Landing Plug" }, today: { kwh: 0.08, pence: 1.3 }, week: { kwh: 0.66, pence: 10, since: "", unpriced: false }, rate: { pence: 15, words: "15p a unit" } };

/* box      what the purifier makes of a press: obeys, slowMs, answer (null: it
            says "accepted"; else the reply, a number or an Error), gate (an
            Error: the PIN was not given)
   records  { pm25, onOffState }: a reply, an Error, or (hours) => either      */
export async function openAir(devices = [purifier()], { box = {}, cost = COST, records = {}, config = {}, house = {}, ...rest } = {}) {
    let p = null;
    const b = { obeys: true, slowMs: 6000, answer: null, gate: null, cost, ...box }, by = id => devices.find(d => d.id === id);
    const will = (id, change) => { if (b.obeys) p.clock.setTimeout(() => { const d = by(id), c = change(d); Object.assign(d.states, c.states || {}); if ("onState" in c) d.onState = c.onState; }, b.slowMs); };
    const does = m => {
        will(m.deviceId, () => ({ mode: { onState: true, states: { mode: m.value } }, fanSpeed: { onState: true, states: { mode: "manual", fanLevel: Number(m.value) } }, autoPreference: { states: { autoPreference: m.value } },
            childLock: { states: { childLock: m.value === "on" } }, display: { states: { displayOn: m.value === "on" } } }[m.command]));
        return b.answer ?? { httpStatus: 202, ok: true };
    };
    const turn = (id, on) => { if (b.answer instanceof Error) throw b.answer; will(id, () => ({ onState: on })); return { success: true }; };
    p = await openPage("levoit.html", { at: NOW, config: { serverTz: "Europe/London", ...config }, ...rest,
        house: { turnOn: id => turn(id, true), turnOff: id => turn(id, false), gateAny: () => { if (b.gate) throw b.gate; },
            getHistory: (id, state, hours) => { const r = typeof records[state] === "function" ? records[state](hours, id) : records[state]; if (!r) throw new Error("no record"); if (r instanceof Error) throw r; return r; }, ...house },
        answer: (what, body, me) => { p = me; return what === "levoitControl" ? does(body) : what === "levoitEnergy" ? b.cost || 503 : 404; } });
    p.win.DashChart.show = (box, spec) => { p.drawn[spec.id] = spec; };
    return Object.assign(p, {
        box: b, devices, drawn: {},
        // One poll that is answered; a purifier that is there was read a moment ago.
        async beat() { const at = p.clock.now(); devices.forEach(d => { if (d.states.deviceOnline === true && !d.quiet && d.states.lastUpdate) d.states.lastUpdate = stamp(at - 5000); }); await p.readings(devices); return p; },
        async wait(ms) { for (let t = 0; t < ms; t += 3000) { await p.beat(); await p.pass(Math.min(3000, ms - t)); } await p.beat(); return p; },
        says: () => [p.text("#ans-title"), p.text("#ans-line")],
        part: (command, id = 4300) => p.text(`[data-dsh-act-key="air:${id}:${command}"]`),
        // What reached the house, in order: a command to a device, or a message to the plugin.
        sent: () => p.commands.filter(c => /^turn/.test(c[0])).map(c => c.slice()).concat(p.asked.filter(a => a[0] === "levoitControl").map(a => a.slice())),
        gated: () => p.commands.filter(c => c[0] === "gateAny").map(c => c[1]),
        red: () => p.all(".d-waiting").map(e => e.words || e.getAttribute("aria-label")),
        blue: () => p.all('button[aria-pressed="true"]').filter(e => e.getAttribute("data-air")).map(e => e.words),
        on: name => p.button(name).getAttribute("aria-checked") === "true",
    });
}
