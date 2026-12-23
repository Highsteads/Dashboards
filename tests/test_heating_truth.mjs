// Filename:    test_heating_truth.mjs
// Description: The radiators' cards and the summary say only what is measured
//              (3.73.5, review 26-11-2026):
//                - a valve's temperature is judged by when the TEMPERATURE
//                  was last reported (temperatureSeenEpoch), not lastSeen,
//                  which setpoint and mode reports keep moving, so a dead
//                  sensor's frozen reading looked fresh;
//                - a zone never measured (RAMSES seeds 0.0) has no reading;
//                - a thermostat with no call-for-heat state is not told
//                  "Not heating";
//                - a card's note ("Confirmed at 21 degrees") goes after a
//                  couple of minutes instead of contradicting the card;
//                - the summary counts live zones by the card's rule;
//                - a radiator's own flag or heat demand is believed, however
//                  warm the room reads, on the card, the floor plan, the room
//                  pages and Home, and the card shows the demand;
//                - a boost line with a reason and no figure does not stop
//                  the page drawing.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.2 (the words are read off the card the pages draw, dashboards-controls.js; the tile has gone)
//
// Run: node tests/test_heating_truth.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { HOUR, MIN, openControls } from "./lib/controls.mjs";
import { houseContext } from "./lib/home.mjs";
import { openHeating } from "./lib/heating.mjs";

let NOW = Date.UTC(2026, 10, 25, 23, 0, 0);
const page = await openControls({ devices: [], draw: () => "", at: NOW }), T = page.T, Z = T.zone;
/* A radiator's card, drawn by itself: what it says beside the name, its
   figures (~ before a faint one), the lines under them, and whether it is
   drawn as one that heats: a darker line round it, and the flame. */
const card = d => {
    T.reading({ now: page.clock.now() });
    page.one("#box").innerHTML = T.radiator(d);
    const c = page.one("#box .d-rad"), of = sel => c.querySelectorAll(sel);
    return { says: of(".d-h > .d-s").map(e => e.words).join(), figs: of(".d-figs > span").map(e => (e.querySelector(".d-big.d-dim, .d-none.d-dim") ? "~" : "") + e.words).join(" | "),
             note: of(".d-then")[0].words, foot: of(".d-foot").map(e => e.words).join(" "), lit: c.classList.contains("d-heat") && !!c.querySelector(".d-flame"), buttons: of(".d-ctl button") };
};
const secs = ms => Math.floor(ms / 1000);
const ramses = (st = {}, extra = {}) => Object.assign({ id: 7, name: "En Suite Radiator", enabled: true, errorState: "", hvacMode: "Heat",
    setpointHeat: 18, states: Object.assign({ temperatureInput1: 17.8, setpointHeat: 18, hvacHeaterIsOn: false, online: "true",
        gatewayStatus: "online", trvStatus: "answering", lastSeen: "2026-11-25 22:59:00",
        temperatureSeenEpoch: secs(NOW) - 60 }, st) }, extra);

console.log("a valve's temperature is as old as its last temperature report");
checkEq("a live valve's figure stands by itself", [card(ramses()).figs, card(ramses()).foot], ["17.8\u00b0 At radiator | 18\u00b0 Set to", ""]);
const dead = ramses({ temperatureSeenEpoch: secs(NOW) - 4 * 3600 });       // lastSeen is still a minute old
check("one whose sensor stopped four hours ago is stale, though it was heard a minute ago", Z.stale(dead) === true);
checkEq("and its card says so: the figure is faint, and when it was measured", [card(dead).figs, card(dead).foot], ["~17.8\u00b0 At radiator | 18\u00b0 Set to", "Last measured at 7pm."]);
check("a valve the heating plugin calls silent is stale whatever its times", Z.stale(ramses({ trvStatus: "silent" })) === true);
check("a live one is not", Z.stale(ramses()) === false);
const old = { id: 8, name: "Old", states: { temperatureInput1: 19, lastSeen: "2026-11-25 19:00:00" } };
check("a zone with only lastSeen is judged by that", Z.stale(old) === true && card(old).foot === "Last measured at 7pm.", card(old).foot);
check("a zone that reports neither is never called stale", Z.stale({ id: 9, states: { temperatureInput1: 19 } }) === false && card({ id: 9, states: { temperatureInput1: 19 } }).foot === "");

console.log("\na zone never measured shows no reading");
const seed = ramses({ temperatureInput1: 0.0, setpointHeat: 0.0, temperatureSeenEpoch: 0 }, { setpointHeat: 0 });
checkEq("its temperature is unknown, not 0.0", Z.currentTemp(seed), null);
checkEq("its setpoint is unknown, not 0.0", Z.setpoint(seed), null);
checkEq("its card has no reading, no setting, no age, and nothing to press", [card(seed).figs, card(seed).foot, card(seed).says, card(seed).buttons.length], ["~No reading At radiator | ~No reading Set to", "", "", 0]);
checkEq("a real 0.5 degrees on a zone that has been measured still shows", Z.currentTemp(ramses({ temperatureInput1: 0.5 })), 0.5);
checkEq("a Z-Wave thermostat at 8.0 is untouched", Z.currentTemp({ states: { temperatureInput1: 8.0 } }), 8);

console.log("\na thermostat that cannot say whether it is heating is not told that it is not");
const floor = { id: 20, name: "En Suite Floor Heating Thermostat", enabled: true, hvacMode: "Heat", setpointHeat: 14,
                states: { temperatureInput1: 12.0, setpointHeat: 14.0 } };
checkEq("no 'Not heating', though it is below its setting", card(floor).says, "");
checkEq("Off is still said", card(Object.assign({}, floor, { hvacMode: "Off" })).says, "Off");
checkEq("a valve that does report still says, cold or warm", [card(ramses({ temperatureInput1: 14 })).says, card(ramses()).says], ["Not heating", "Warm enough"]);

console.log("\na card's note does not outstay what it describes");
const refused = ramses({ gatewayStatus: "offline" });
await page.press(card(refused).buttons[1]);
check("a refused press is explained", /^Not sent\./.test(page.one("#box .d-then").words) && /^Not sent\./.test(Z._notices[7] || ""));
check("and still is on the card as it is drawn next", /^Not sent\./.test(card(refused).note), card(refused).note);
await page.pass(3 * MIN);
NOW += 3 * MIN;
checkEq("three minutes on it has gone", [card(ramses({ temperatureSeenEpoch: secs(NOW) - 60 })).note, !!Z._notices[7]], ["", false]);

console.log("\nthe Heating page's summary");
{
    const z = (id, name, st, extra) => Object.assign(ramses(Object.assign({ temperatureSeenEpoch: secs(NOW) - 60 }, st), extra), { id, name });
    const zones = [z(1, "Hall", { temperatureInput1: 17.0, setpointHeat: 20, hvacHeaterIsOn: true }, { setpointHeat: 20 }),
                   z(2, "Kitchen", { temperatureInput1: 21.0 }),
                   z(3, "Garage", { temperatureInput1: 5.0, setpointHeat: 20, hvacHeaterIsOn: true }, { setpointHeat: 20, enabled: false }),
                   z(4, "Loft", { temperatureInput1: 9.0, temperatureSeenEpoch: secs(NOW) - 5 * 3600 }),
                   z(5, "Study", { temperatureInput1: 22.0, setpointHeat: 18, hvacHeaterIsOn: true })];   // calling, though already warm
    const p = await openHeating(zones, { at: NOW, rooms: 404, config: { heatingControls: false, notRoomTemp: [] } });
    await p.beat(); await p.pass(50);
    const [title, line] = p.says();
    checkEq("every live zone that is calling is counted, the warm one too, and the disabled one is not", title, "Two radiators are heating: Hall and Study.");
    check("the average leaves out the disabled and the stale", /averages 20\.0\u00b0 at its radiators/.test(line), line);
    check("a zone stale by its temperature is named", /Loft/.test(line), line);
    check("and its card says how old that reading is", /Last measured at 6:03pm\.$/.test(p.card(4).words), p.card(4).words);
    check("the disabled one says that it is", /Disabled in Indigo/.test(p.card(3).words), p.card(3).words);

    // The lines of a running boost, room by room.
    const V = p.win.HeatingView;
    const B = (zone, r) => { const l = V.boostRooms({ boostRooms: [r] }, zone ? V.zones([zone], null, []) : [], NOW); return l.lines.length ? l.lines[0].name + ": " + l.lines[0].words + "." : "At its figure: " + l.on.join(", "); };
    checkEq("a blocked room with no figure still gets its line", B(null, { id: 9, room: "Hall", held: "a window is open", requested: null }), "Hall: not boosted, because a window is open.");
    // 3.73.13: "set to" only when the radiator says so itself. Zone 9 is not
    // one this page knows, so the figure is what was sent.
    checkEq("with a figure it says the figure", B(null, { id: 9, room: "Hall", held: "a window is open", requested: 12 }),
            "Hall: not boosted, because a window is open. 12\u00b0 was sent, not confirmed yet.");
    const rad = (sp, extra, st) => z(9, "Hall", Object.assign({ setpointHeat: sp }, st), Object.assign({ setpointHeat: sp }, extra));
    checkEq("the radiator agrees: set to 12", B(rad(12), { id: 9, room: "Hall", held: "a window is open", requested: 12 }),
            "Hall: not boosted, because a window is open. It is set to 12\u00b0.");
    checkEq("the 12 has not reached the radiator, which still says 20", B(rad(20), { id: 9, room: "Hall", held: "a window is open", requested: 12 }),
            "Hall: not boosted, because a window is open. 12\u00b0 was sent, not confirmed yet.");
    checkEq("a boosted radiator that agrees is confirmed", B(rad(22), { id: 9, room: "Hall", held: "", requested: 22 }), "At its figure: Hall");
    checkEq("a disabled radiator's last setting confirms nothing", B(rad(22, { enabled: false }), { id: 9, room: "Hall", held: "", requested: 22 }),
            "Hall: 22\u00b0 was sent, but it does not answer.");
    checkEq("nor one behind a gateway that has gone", B(rad(22, {}, { gatewayStatus: "offline" }), { id: 9, room: "Hall", held: "", requested: 22 }),
            "Hall: 22\u00b0 was sent, but it does not answer.");
    checkEq("a by-hand hold that has ended is not quoted as still running",
            B(rad(19), { id: 9, room: "Hall", byHand: true, holdEnded: true, until: null, requested: 19, held: "it was set by hand" }),
            "Hall: set by hand to 19\u00b0. That is over, so the next heating check takes it back.");
    const seen = list => V.boostRooms({ boostRooms: list.map((r, i) => Object.assign({ id: i + 1, room: "R" + i, requested: 22, held: "" }, r)) }, [], NOW).checked, nowS = secs(NOW);
    checkEq("lines from a check five minutes ago carry no date", seen([{ at: nowS - 300 }, { at: nowS - 290 }]), "");
    checkEq("lines from a check forty minutes ago say so", seen([{ at: nowS - 2400 }]), "The heating was last checked at 10:23pm, so this may have changed.");
    checkEq("an older heating plugin gives no time, and nothing is claimed", seen([{ at: null }, {}]), "");
    check("a missing or impossible figure throws nothing", ["x", "", undefined, NaN].every(v => typeof B(rad(20), { id: 9, room: "Hall", held: "", requested: v }) === "string"));
}

console.log("\na radiator's own flag or heat demand is believed (F-126)");
{
    const words = d => card(d).says, lit = d => card(d).lit;
    // every room here is at or above its setting: 19.0 wanting 18
    const warm = (st = {}, extra = {}) => ramses(Object.assign({ temperatureInput1: 19.0 }, st), extra);
    check("flag on in a warm room is calling", Z.heating(warm({ hvacHeaterIsOn: true, heatDemand: 67 })) === true && lit(warm({ hvacHeaterIsOn: true, heatDemand: 67 })));
    checkEq("the card says how hard", words(warm({ hvacHeaterIsOn: true, heatDemand: 67 })), "Heating, 67%");
    checkEq("the v2 API's strings read the same", words(warm({ hvacHeaterIsOn: "True", heatDemand: "100" })), "Heating, 100%");
    checkEq("demand above nought counts with the flag off", words(warm({ hvacHeaterIsOn: false, heatDemand: 40 })), "Heating, 40%");
    checkEq("flag on, no demand figure: no figure is shown", words(warm({ hvacHeaterIsOn: true, heatDemand: -1 })), "Heating");
    checkEq("flag on, demand nought: no '0%'", words(warm({ hvacHeaterIsOn: true, heatDemand: 0 })), "Heating");
    checkEq("flag on, an empty demand: no figure", words(warm({ hvacHeaterIsOn: true, heatDemand: "" })), "Heating");
    checkEq("flag off, demand nought, cold room: not calling",
            words(ramses({ temperatureInput1: 12.0, hvacHeaterIsOn: false, heatDemand: 0 })), "Not heating");
    checkEq("flag off, demand unknown: not calling, in a cold room and in a warm one", [words(ramses({ temperatureInput1: 12.0, heatDemand: -1 })), words(warm({ heatDemand: -1 }))], ["Not heating", "Warm enough"]);

    const only = (demand, set = 18) => ({ id: 30, name: "Study", setpointHeat: set, states: { temperatureInput1: 19, heatDemand: demand } });
    check("a radiator that sends a demand and no flag is believed", Z.heating(only(25)) === true);
    checkEq("its card says so", words(only(25)), "Heating, 25%");
    checkEq("and at nought says it is not", [words(only(0)), words(only(0, 25))], ["Warm enough", "Not heating"]);
    check("with no figure and no flag it is not told either way, warm or cold", words(only(-1)) === "" && words(only(-1, 25)) === "" && Z.knowsDemand(only(-1)) === false);
    check("a thermostat that sends neither is never said to be calling, however cold",
          Z.heating({ id: 31, setpointHeat: 25, states: { temperatureInput1: 10, setpointHeat: 25 } }) === false);

    const gone = warm({ gatewayStatus: "offline", hvacHeaterIsOn: false, heatDemand: 80 });
    check("a demand left behind by a gateway that has gone is not believed", Z.heating(gone) === false && !lit(gone));
    checkEq("its card keeps its words", words(gone), "Gateway offline");
    check("nor one marked offline", Z.heating(warm({ online: "false", heatDemand: 80 })) === false);
    checkEq("a radiator that is not answering keeps its words",
            words(warm({ heatDemand: 80, hvacHeaterIsOn: true }, { errorState: "unreachable" })), "Not answering");
    // the smallest demands in the recorded week, and a setting held only in the states
    checkEq("a demand of 9 counts", words(warm({ heatDemand: 9 })), "Heating, 9%");
    checkEq("and of 10", words(warm({ heatDemand: 10 })), "Heating, 10%");
    checkEq("anything above nought counts", words(warm({ heatDemand: 1 })), "Heating, 1%");
    checkEq("the figure is a whole number", words(warm({ heatDemand: 66.6 })), "Heating, 67%");
    const statesOnly = { id: 32, name: "Porch", states: { temperatureInput1: 19, setpointHeat: 18, heatDemand: 25 } };
    check("a setting held only in the states is a radiator's setting", Z.heating(statesOnly) === true && Z.knowsDemand(statesOnly) === true);

    // warm, flagged and old: not calling, and not said either way
    const oldOne = warm({ heatDemand: 100, hvacHeaterIsOn: true, temperatureSeenEpoch: secs(NOW) - 30 * 3600 });
    const silent = warm({ heatDemand: 100, hvacHeaterIsOn: true, trvStatus: "silent" });
    for (const [what, d, when] of [["an old reading", oldOne, "Last measured at 5:03pm yesterday."], ["a silent valve", silent, "Last measured at 11:02pm."]]) {
        check(what + " is not calling", Z.heating(d) === false && !lit(d));
        check("and its card says neither heating nor not heating", words(d) === "", words(d));
        check("and says when it was last measured instead", card(d).foot === when, card(d).foot);
    }
    check("age is judged at the time the floor plan asks about", Z.heating(warm({ heatDemand: 50 }), NOW + 4 * HOUR) === false);
    check("a radiator that is not answering is not calling", Z.heating(warm({ heatDemand: 80 }, { errorState: "unreachable" })) === false);

    // the boiler relay carries a heat demand too, and is not a radiator
    const relay = { id: 40, name: "Boiler Relay", enabled: true, states: { heatDemand: 100, relayStatus: "on", onOffState: true } };
    check("the boiler relay is not a calling radiator", Z.heating(relay) === false && Z.knowsDemand(relay) === false);

    // the floor plan and the room page's temperature card
    const rt = page.win.FloorPlanView.airSources({ radiators: [50] }, { 50: warm({ hvacHeaterIsOn: true, heatDemand: 30 }, { id: 50 }) }, { now: NOW }).rt;
    checkEq("the floor plan and the room page call a warm calling radiator 'heating'", rt && rt.heating, true);

    // Home's line under the answer, counted by the same rule (3.109.0: it
    // says what the hub's chip did)
    const h = houseContext(NOW);
    const ctx = { __p: list => { h.ctx.__D = list; return h.run("HomeView.answer({ devices: __D, setup: null, lastGoodMs: Date.now(), "
        + "fromCache: false, down: false, nowMs: Date.now() }, { devices: __D, rooms: [], roomsJson: null })"); } };
    const id = (n, d) => Object.assign(d, { id: n });
    const said = ctx.__p([
        id(1, warm({ hvacHeaterIsOn: true, heatDemand: 67 })),                       // counts
        id(2, warm({ hvacHeaterIsOn: false, heatDemand: 40 })),                      // counts
        id(3, only(25)),                                                             // counts
        id(4, warm({ hvacHeaterIsOn: false, heatDemand: 0 })),
        id(5, warm({ hvacHeaterIsOn: true, heatDemand: 90 }, { enabled: false })),
        id(6, warm({ hvacHeaterIsOn: true, heatDemand: -1, temperatureSeenEpoch: secs(NOW) - 4 * 3600 })),
        id(7, gone),
        relay,
    ]);
    const line = said.line.map(x => x.t).join("");
    check("Home counts the three that are calling and can be believed, and not the boiler relay",
          said.calling === 3 && /Three radiators are heating\./.test(line), said.calling + " " + line);
}

done();
