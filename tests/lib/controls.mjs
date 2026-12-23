// Filename:    tests/lib/controls.mjs
// Description: The shared controls (dashboards-controls.js) on a page of their
//              own, in a made-up house. A test says which devices there are and
//              what the page draws of them; the house does as it is told, a
//              moment later, unless the test says otherwise. The page draws
//              itself again whole, as every page does, so a press is always
//              tried against a row that has been built anew.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";

export const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);       // a Tuesday, noon by the house's clock
export const HOUR = 3600000, MIN = 60000;

// A time as the house writes it, "2026-12-22 10:05:00".
export const stamp = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

const make = cls => (id, name, onState, states = {}, more = {}) =>
    ({ id, name, class: "indigo." + cls, enabled: true, errorState: "", onState, states, ...more });
export const relay = make("RelayDevice"), sensor = make("SensorDevice"), dimmer = make("DimmerDevice");
export const lamp = (id, name, brightness, more = {}) => dimmer(id, name, brightness > 0, {}, { brightness, ...more });
export const colourLamp = (id, name, brightness, more = {}) =>
    lamp(id, name, brightness, { supportsRGB: true, supportsWhiteTemperature: true, states: { colorMode: "color_temp" }, whiteTemperature: 3400, ...more });

// A week in which every day is alike: [[minutes, degrees], ...].
export const week = day => JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, day])));
export const DAY = [[180, 19], [540, 17], [1290, 16]];     // 19 at 3am, 17 at 9am, 16 at 9:30pm
export const radiator = (id, name, reads, set, states = {}, more = {}) => ({
    id, name, class: "indigo.ThermostatDevice", enabled: true, errorState: "", hvacMode: "Heat", ...more,
    states: { temperatureInput1: reads, setpointHeat: set, "setpointHeat.ui": set + " °C", heatDemand: 0, hvacHeaterIsOn: false,
              trvStatus: "answering", trvBattery: 80, gatewayStatus: "online", temperatureSeenEpoch: (NOW - 9 * MIN) / 1000,
              timetableData: week(DAY), ...states } });

// A door, a window or a lock in the list a tab kept from before: marked, and its readings taken out (dashboard.js).
export const unanswered = d => ({ ...d, checking: true, onState: null, states: Object.fromEntries(Object.keys(d.states).map(k => [k, null])) });

const SCRIPTS = ["dashboards-icons", "dashboards-ui", "dashboards-action", "dashboards-controls", "capabilities", "nightcheck-view", "floorplan-view"];

/* devices  the house's devices, which its answers change
   draw     (T, by, p) => HTML, T being DashTile and by the devices by their id
   slowMs   how long the house takes to do as it is told
   house    what it does otherwise, call by call: { turnOn(id) { ... } }
   scripts  more of the pages' own scripts, by name                          */
export async function openControls({ devices, draw, slowMs = 200, house = {}, config = {}, scripts = [], ...rest }) {
    const by = Object.fromEntries(devices.map(d => [d.id, d]));
    let p = null;
    const does = (id, more) => { p.clock.setTimeout(() => { Object.assign(by[id], more); }, slowMs); return { success: true }; };
    p = await openPage("controls", {
        html: `<!doctype html><html><head><title>Controls</title></head><body><main id="box"></main>${
            [...SCRIPTS, ...scripts].map(s => `<script src="${s}.js"></script>`).join("")}</body></html>`,
        config: { heatingControls: true, ...config },
        house: {
            getDevice: id => structuredClone(by[id]),
            turnOn: id => does(id, { onState: true }), turnOff: id => does(id, { onState: false, brightness: 0 }),
            setBrightness: (id, v) => does(id, { onState: v > 0, brightness: v }),
            setHeatSetpoint: (id, v) => does(id, { states: { ...by[id].states, setpointHeat: v } }),
            // as a lamp does: the colour it was sent, as near as it can make it
            applyColour: (id, c) => does(id, c.preset === "movie" ? { onState: true, brightness: 18, redLevel: 99, greenLevel: 36, blueLevel: 9, states: { ...by[id].states, colorMode: "xy" } }
                : { onState: true, brightness: 100, whiteTemperature: 2710, states: { ...by[id].states, colorMode: "color_temp" } }),
            ...house },
        at: NOW, ...rest });
    const T = p.win.DashTile, list = () => structuredClone(devices);
    T.bind(p.run("new IndigoAPI()"), () => { p.after = (p.after || 0) + 1; });
    return Object.assign(p, {
        T, by, list,
        // One reading of the house, drawn. from: a list that was read earlier.
        draw(from) {
            const devs = from || list();
            T.reading({ now: p.clock.now() });
            p.win.DashUI.draw(p.one("#box"), draw(T, Object.fromEntries(devs.map(d => [d.id, d])), p));
            p.win.DashAction.tick(devs);
            p.win.DashAction.repaint();
            return p;
        },
        row: id => p.one(typeof id === "number" ? `[data-dsh-act-key="device:${id}"]` : `[data-dsh-act-key="${id}"]`),
        in: (id, sel) => { const e = p.row(id).querySelector(sel); if (!e) throw new Error(`the row ${id} has no ${sel}`); return e; },
        // What a row says: its own words, what went wrong, whether its button is red.
        says: id => p.in(id, ".d-state").words,
        wrong: id => p.in(id, ".d-note").words,
        red: id => p.row(id).querySelectorAll(".d-waiting").map(e => e.words || e.getAttribute("aria-label")).join(", "),
        // The commands that went, and not the question whether this browser may send any.
        sent: () => p.commands.filter(c => c[0] !== "gateAny").map(c => c.join(" ")),
    });
}
