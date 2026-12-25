// Filename:    tests/test_why_a_radiator.mjs
// Description: What the heating controller says of its own settings (EvoHomeControl
//              1.36.0: evoHomeStatus's reasons, boostFor, summer, morning and
//              floor), and what the pages make of it (23-12-2026). A valve tells
//              what it is set to and never why, so a room held at 12 by its sliding
//              door was "Set to 12", as if somebody had turned it down, a radiator
//              shut off for an open window was "warm enough", and the warm morning
//              of one room was not among the changes to come. Every name and figure
//              is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.1 (the rule behind each setting, and what it makes of the timetable)
//
// Run: node tests/test_why_a_radiator.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { DAY, HOUR, MIN, NOW, openControls, radiator, stamp, week } from "./lib/controls.mjs";

const p = await openControls({ devices: [], draw: () => "", scripts: ["plan-view", "weather-view", "home-view", "heating-view"] });
const V = p.win.HeatingView, T = p.win.DashTile, Z = T.zone, H = p.win.HomeView;
const at = ms => ms / 1000;
// As the controller writes one: the rule behind it is the reason itself, unless that is a window, the room's warmth or a hand.
const LASTS = ["sliding door", "away", "mild", "both out", "summer"];
const REASON = (why, temp, id = 1, more = {}) => ({ id, why, temp, rule: LASTS.includes(why) ? why : "", ...(why === "sliding door" ? { firm: true } : {}), ...more });
const status = (reasons, more = {}) => ({ ok: true, serverNow: at(NOW), boostExpiry: null, boostHours: null, boostRooms: [], handHolds: [], summerExpiry: null,
                                          checkedAt: at(NOW - 2 * MIN), reasons, ...more });
const HOLD = { zoneMode: "temporary override", zoneOverrideUntil: stamp(NOW + 100 * MIN) };
// Noon, and the timetable has 17 from 9am until 9:30pm.
const hall = (reads, set, more) => radiator(1, "Hall Radiator", reads, set, { ...HOLD, ...more });
const plain = html => html.replace(/<span class="sr-only">.*?<\/span>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
function card(reply, d, o = {}) {
    Z.setStatus(reply);
    const html = T.radiator(d, { now: NOW, ...o }), head = /<div class="d-h">(.*?)<\/div>/.exec(html)[1];
    return { says: plain((/<span class="d-s d-(?:dim|flame|bad)">(.*)<\/span>$/.exec(head) || ["", ""])[1]), all: plain(html), steps: /class="d-ctl/.test(html),
             foot: [...html.matchAll(/<p class="d-s d-\w+ d-foot">(.*?)<\/p>/g)].map(m => plain(m[1])).join(" | ") };
}
const MORNING = (from, until, more = {}) => ({ id: 1, temp: 22, from: at(from), until: at(until), on: false, waits: false, ...more });

console.log("\na rule that sets the figure itself");
{
    const c = card(status([REASON("sliding door", 12)]), hall(14, 12));
    checkEq("the sliding door: held, why, and no minus and plus that would not hold", [c.says, c.steps, /12° Held at While the sliding door is shut\. A change by hand would not hold\./.test(c.all)], ["Not heating", false, true]);
    checkIs("away", card(status([REASON("away", 14)]), hall(15, 14)).all, "Hall Radiator Not heating 15.0° At radiator 14° Held at For an hour 14° While you are away.");
    checkIs("a drying run", /22° Warmed to .*To dry the room\./.test(card(status([REASON("drying", 22)]), hall(20, 22)).all), true);
    checkIs("a cancelled boost holds until its own end, by which the timetable has moved on", /12° Held at .*Since the boost was cancelled, until 9:30pm, then 16°\./.test(card(status([REASON("boost cancelled", 12, 1, { until: at(NOW + 9.5 * HOUR) })]), hall(17.8, 12)).all), true);
    checkIs("and with no end known", /Since the boost was cancelled\./.test(card(status([REASON("boost cancelled", 12)]), hall(17.8, 12)).all), true);
    checkIs("the Boost variable has no end to give", /22° Boosted to .*Until the boost is switched off\./.test(card(status([REASON("boost", 22)]), hall(20, 22)).all), true);
    const m = card(status([REASON("morning", 22)], { morning: MORNING(NOW - 6 * HOUR, NOW + 2 * HOUR, { on: true }) }), hall(20, 22));
    checkIs("a warm morning: until when, and what then", /22° Warmed to .*For the morning, until 2pm, then 17°\. An open window ends it sooner\./.test(m.all), true);
    checkIs("and with no end known", /For the morning\./.test(card(status([REASON("morning", 22)]), hall(20, 22)).all), true);
}

console.log("\na rule that keeps the valve from its timetable");
{
    const c = card(status([REASON("window", 8)]), hall(15, 8));
    checkEq("a window: off, not warm enough, and no minus and plus", [c.says, c.foot, c.steps, / 17° Meant to be /.test(c.all)], ["Not heating", "Off while a window is open.", false, true]);
    checkIs("one that is only turned down says to what", card(status([REASON("conservatory window", 16)]), hall(15, 16)).foot, "Turned down to 16° while a conservatory window is open.");
    checkEq("the others", ["door", "window and door", "conservatory door"].map(w => card(status([REASON(w, 8)]), hall(15, 8)).foot),
        ["Off while an outside door is open.", "Off while a window and an outside door are open.", "Off while the conservatory's outside door is open."]);
    const mild = card(status([REASON("mild", 8)]), hall(17.5, 8));
    checkEq("a mild day: the room is warm, but that is not why; a change by hand holds, so the buttons stay", [mild.says, mild.foot, mild.steps], ["Not heating", "Off while it is this mild outside.", true]);
    check("and no change is promised while it lasts", !/Then /.test(mild.all), mild.all);
    checkIs("everybody out", card(status([REASON("both out", 13)]), hall(15, 13)).foot, "Turned down to 13° while everybody is out.");
}

console.log("\nthe timetable at work");
{
    checkEq("warm, and turned down for it: the weather's reason stands", (() => { const c = card(status([REASON("warm", 12)], { weatherOffset: -2 }), hall(15.2, 12)); return [c.says, c.foot]; })(), ["Warm enough", "Aiming for 15° while it is mild outside."]);
    const aim = (reasons, d, more) => { Z.setStatus(status(reasons, more)); return Z.meant(d, NOW).aim; };
    checkIs("a valve following its plan is set to what the heating goes for, whatever took a degree off", aim([REASON("", 16)], hall(15.2, 16)), 16);
    checkIs("and with no reason in the weather none is made up", card(status([REASON("", 15)]), hall(14.2, 15)).foot, "Aiming for 15° for now.");
    checkIs("a room at its own highest figure", aim([REASON("limit", 16)], hall(15.2, 16)), 16);
    checkIs("a timetable that has moved on since the last check: its own figure, not the last one", aim([REASON("", 19)], hall(15.2, 19), { checkedAt: at(NOW - 3 * HOUR - 5 * MIN) }), 17);
    checkIs("a reason for a setting it no longer has is no reason", card(status([REASON("window", 8)]), hall(15, 12)).foot, "Turned down to 12° for now.");
    checkIs("nor is one of another radiator", card(status([REASON("window", 8, 2)]), hall(15, 8)).foot, "Turned down to 8° for now.");
    checkEq("a change by hand and a Boost come first", (() => {
        const hand = card(status([REASON("window", 19)], { handHolds: [{ id: 1, room: "Hall", until: at(NOW + HOUR) }] }), hall(15, 19)).all;
        const boost = card(status([REASON("", 22)], { boostExpiry: at(NOW + HOUR), boostHours: 1, boostRooms: [{ id: 1, room: "Hall", target: 22, requested: 22, held: "", at: at(NOW - MIN) }] }), hall(15, 22)).all;
        return [/19° Set by hand/.test(hand), /22° Boosted to/.test(boost)]; })(), [true, true]);
    checkIs("with an older controller it is as it was", card({ ok: true, boostRooms: [], handHolds: [] }, hall(15.2, 12)).foot, "Turned down to 12° for now.");
    checkIs("and with no answer at all", card(null, hall(15.2, 12)).foot, "Turned down to 12° for now.");
}

console.log("\nwhich thermometer the heating goes by");
{
    const c = (air, reads, set = 12, more = {}, by = {}) => card(status([REASON("warm", set)], by), hall(reads, set, more), { inRoom: air });
    checkEq("a cold room whose radiator is warm: why nothing comes", [c(15.4, 17.4).says, c(15.4, 17.4).foot], ["Not heating", "The heating goes by the radiator, which is at 17.4°, so it has stopped for now."]);
    checkIs("a mild day as well: both, in one line", c(14.1, 16.1, 12, {}, { weatherOffset: -2 }).foot, "Aiming for 15° while it is mild outside, by the figure at the radiator.");
    checkIs("a room warm enough needs none of it", c(16.8, 17.4).foot, "");
    checkEq("one that has cooled by more than a degree since the controller let it rest: it comes on again, and no bare figure", [c(15.4, 15.2).foot, c(13.4, 13.6, 12, {}, { weatherOffset: -2 }).foot], Array(2).fill("It is raised at the next check."));
    checkEq("a room and its radiator that read much the same: how near, and not by whose figure", [c(16.2, 16.4).foot, c(16.2, 17.4).foot], ["Nearly warm enough, so it has stopped for now.", "The heating goes by the radiator, which is at 17.4°, so it has stopped for now."]);
    checkIs("nearly there on a mild day: what for, and how near", c(14.2, 14.3, 12, {}, { weatherOffset: -2 }).foot, "Aiming for 15° while it is mild outside, and nearly there.");
    checkIs("nor one that heats", c(15.4, 17.4, 17, { hvacHeaterIsOn: true, heatDemand: 30 }).foot, "");
    checkIs("within a degree of it by its own thermometer, it has stopped early", card(status([REASON("warm", 12)]), hall(16.2, 12)).foot, "Nearly warm enough, so it has stopped for now.");
}

console.log("\nthe floor's own hours");
{
    const floor = (mode, set, more = {}) => ({ ...radiator(5, "Hall Floor Heating", 19.4, set, { timetableData: undefined }), hvacMode: mode, ...more });
    const F = (from, until, more = {}) => status([], { floor: { id: 5, temp: 14, from: at(from), until: at(until), on: false, waits: false, ...more } });
    const off = card(F(NOW + 18 * HOUR, NOW + 22 * HOUR), floor("Off", 5));
    checkEq("off, with when it comes on and to what, and no minus and plus for a floor that is off", [off.says, off.steps, /14° From 6am Comes on/.test(off.all), /Comes on at 6am tomorrow, until 10am or until the window opens\./.test(off.all)], ["Off", false, true, true]);
    checkIs("what it is set to while it is off warms nothing, and is not shown", / 5° /.test(off.all), false);
    checkIs("its hour has come and the window is open", /Comes on once the window is shut, until 2pm\./.test(card(F(NOW - HOUR, NOW + 2 * HOUR, { waits: true }), floor("Off", 5)).all), true);
    const on = card(F(NOW - HOUR, NOW + 2 * HOUR, { on: true }), floor("Heat", 14));
    checkEq("on: until when", [/14° Set to/.test(on.all), /Until 2pm or until the window opens\./.test(on.all), on.steps], [true, true, false]);
    checkIs("switched on by hand outside its hours, it is a thermostat like any other", card(F(NOW + 18 * HOUR, NOW + 22 * HOUR), floor("Heat", 20)).steps, true);
    checkIs("another floor is left as it was", / 5° /.test(card(F(NOW + HOUR, NOW + 2 * HOUR), { ...floor("Off", 5), id: 6 }).all), true);
    const one = (reply, d) => { Z.setStatus(reply); const a = V.oneAnswer(V.zones([d], { rooms: { Hall: { radiators: [5] } } }, [5])[0], NOW); return a.title + " " + a.line.map(x => x.t).join(""); };
    checkIs("its own page", one(F(NOW + 18 * HOUR, NOW + 22 * HOUR), floor("Off", 5)), "The Hall Floor Heating is off. The floor is 19.4°. It comes on at 6am tomorrow, until 10am or until the window opens.");
}

console.log("\nwhat is to come");
const HOUSE = { rooms: { Hall: { radiators: [1] }, Loft: { radiators: [2] } } };
{
    const loft = more => radiator(2, "Loft Radiator", 16, 17, { ...HOLD, ...more });
    const says = (reply, list, now = NOW) => { Z.setStatus(reply); return V.ahead(V.zones(list, HOUSE), now, null).map(r => r.time + " " + r.says.join(", ")); };
    const early = [[180, 19], [540, 17], [1290, 16]];                               // 3am 19, 9am 17, 9:30pm 16
    const night = NOW + 10 * HOUR, six = NOW + 18 * HOUR, ten = NOW + 22 * HOUR;       // 10pm, 6am, 10am
    checkEq("the warm morning is one of them, and the timetable's steps under it are not", says(status([], { morning: MORNING(six, ten) }), [hall(16, 16, { timetableData: week(early) })], night), ["3am Hall to 19°", "6am Hall to 22°"]);
    checkEq("and its end, to what the timetable has by then", says(status([REASON("morning", 22)], { morning: MORNING(six, ten, { on: true }) }), [hall(20, 22, { timetableData: week(early) })], six + MIN), ["10am Hall to 17°"]);
    checkEq("one that waits for its window: as its card has it, until 2pm", says(status([REASON("window", 8)], { morning: MORNING(NOW - HOUR, NOW + 2 * HOUR, { waits: true }) }), [hall(16, 8)]), ["2pm Hall to 17°", "9:30pm Hall to 16°"]);
    checkEq("a room held by its door or by Away does not follow its timetable, so none of its changes come", ["sliding door", "away"].map(w => says(status([REASON(w, 12)]), [hall(14, 12), loft()])), [["9:30pm Loft to 16°"], ["9:30pm Loft to 16°"]]);
    checkEq("one under a mild day has none either", says(status([REASON("mild", 8), REASON("mild", 8, 2)]), [hall(17, 8), loft({ setpointHeat: 8 })]), []);
    const note = (reply, list, now = NOW) => { Z.setStatus(reply); return V.weatherNote(V.zones(list, HOUSE), now); };
    checkIs("the figures are the timetable's, and what the weather does to them", note(status([REASON("warm", 12)], { weatherOffset: -2 }), [hall(15.2, 12)]), "The figures are the timetable's. The heating aims 2° lower while it is mild outside.");
    checkIs("but not to the warm morning", note(status([REASON("warm", 12)], { weatherOffset: -2, morning: MORNING(six, ten) }), [hall(15.2, 12)], night), "The figures are the timetable's. The heating aims 2° lower while it is mild outside, except for the Hall radiator at 6am.");
    checkIs("a morning after the page's own list is not named", note(status([REASON("warm", 12)], { weatherOffset: -2, morning: MORNING(NOW + 13 * HOUR, NOW + 17 * HOUR) }), [hall(15.2, 12)]), "The figures are the timetable's. The heating aims 2° lower while it is mild outside.");
    checkIs("snow", note(status([], { weatherOffset: 1 }), [hall(17.2, 18)]) && note(status([REASON("", 18)], { weatherOffset: 1 }), [hall(17.2, 18)]), "The figures are the timetable's. The heating aims 1° higher while snow is forecast.");
    checkIs("so mild that all is off", note(status([REASON("mild", 8)]), [hall(17, 8)]), "The rest of the heating is off while it is this mild outside.");
    checkIs("an ordinary day needs no note", note(status([REASON("", 17)]), [hall(17, 17)]), "");
    const home = (reply, list, now = NOW) => { Z.setStatus(reply); return H.coming({ devices: list, roomsJson: HOUSE }, now).filter(c => /Heating/.test(c.say)).map(c => c.say + " " + c.detail.map(d => (d.when + " " + d.text).trim()).join("; ")); };
    checkEq("Home's line has the same note", home(status([REASON("warm", 12)], { weatherOffset: -2 }), [hall(15.2, 12)]), ["Heating changes in the Hall. 9:30pm Hall 16°; The figures are the timetable's. The heating aims 2° lower while it is mild outside."]);
    checkEq("and no word of a morning that is not on that line", home(status([REASON("warm", 12)], { weatherOffset: -2, morning: MORNING(six, ten) }), [hall(15.2, 12)]), ["Heating changes in the Hall. 9:30pm Hall 16°; The figures are the timetable's. The heating aims 2° lower while it is mild outside."]);
}

console.log("\nto the minute, and what is no longer said");
{
    const tt = [[180, 19], [360, 18], [540, 17], [600, 20], [1290, 16]];                   // 3am 19, 6am 18, 9am 17, 10am 20, 9:30pm 16
    const six = NOW + 18 * HOUR, ten = NOW + 22 * HOUR, day = { morning: MORNING(six, ten) };
    const next = (now, o = {}) => { Z.setStatus(status(o.reasons || [], o.day || day)); const m = Z.meant(hall(16, o.set || 16, { timetableData: week(tt), ...o.more }), now); return m.next && [(m.next.atMs - NOW) / HOUR, m.next.temp]; };
    checkEq("the timetable's own change at the morning's first minute is not the one that comes", next(six - HOUR), [18, 22]);
    checkEq("at its first minute it is the morning, and at its last it is over", [next(six), next(ten - MIN), next(ten)], [[22, 20], [22, 20], [33.5, 16]]);
    checkEq("one that waits for its window has the morning's end to come, as one that runs has", next(NOW, { day: { morning: MORNING(NOW - HOUR, NOW + 2 * HOUR, { waits: true }) } }), [2, 20]);
    checkEq("a change by hand that ends in the morning goes to the morning's figure", next(six - MIN, { set: 15, reasons: [], day: { ...day, handHolds: [{ id: 1, room: "Hall", until: at(six + HOUR) }] } }), [19, 22]);

    const aim = (reasons, set, more, now = NOW) => { Z.setStatus(status(reasons, more)); return Z.meant(hall(15, set), now).aim; };
    checkIs("half a degree from the setting that a reason goes with is another setting", card(status([REASON("window", 8.5)]), hall(15, 8)).foot, "Turned down to 8° for now.");
    checkIs("when the last check was is not known: the timetable's figure, not the valve's", aim([REASON("", 15)], 15, { checkedAt: null }, NOW + 10 * HOUR), 16);
    checkIs("a valve set above what the weather would have is after its timetable", aim([], 17, { weatherOffset: -2 }), 17);
    checkEq("an outside door that is open: no minus and plus that would not hold", ["door", "window and door", "conservatory door"].map(w => card(status([REASON(w, 8)]), hall(15, 8)).steps), [false, false, false]);

    // The controller stops answering: what it said of the morning, the floor and its last check goes with it.
    const said = { ...day, floor: { id: 5, temp: 14, from: at(six), until: at(ten), on: false, waits: false } }, floor = more => ({ ...radiator(5, "Hall Floor Heating", 9, 5, { timetableData: undefined, ...more }), hvacMode: "Off" });
    Z.setStatus(status([REASON("", 15)], said)); Z.setStatus({ ok: false });
    checkEq("no answer: no morning, no hours for the floor", [Z.meant(hall(16, 16, { timetableData: week(tt) }), six - HOUR).next.temp, /Comes on|From 6am/.test(plain(T.radiator(floor(), { now: NOW })))], [18, false]);
    checkIs("and no last check to go by", Z.meant(hall(15, 15), NOW, { reason: { why: "", temp: 15 } }).aim, 17);
    checkIs("a floor that waits for its window gives no figure to come", /14°/.test(card(status([], { floor: { ...said.floor, from: at(NOW - HOUR), until: at(NOW + HOUR), waits: true } }), floor()).all), false);
    checkIs("one that does not answer keeps no hours", /Comes on|From 6am/.test(card(status([], said), { ...floor(), errorState: "timeout" }).all), false);
    checkIs("a radiator whose temperature is old does not say that it has stopped by it", card(status([REASON("warm", 12)]), hall(17.4, 12, { temperatureSeenEpoch: at(NOW - 5 * HOUR) }), { inRoom: 15.4 }).foot, "Last measured at 7am. | Turned down to 12° for now.");
    checkIs("nor that it is nearly warm enough", card(status([REASON("warm", 12)]), hall(16.2, 12, { temperatureSeenEpoch: at(NOW - 5 * HOUR) })).foot, "Last measured at 7am. | Turned down to 12° for now.");
}

console.log("\nwhat the weather does, and what it does not");
{
    const six = NOW + 18 * HOUR, ten = NOW + 22 * HOUR, by = (reasons, more, list, now = NOW) => { Z.setStatus(status(reasons, more)); return Z.byWeather(list, now); };
    checkIs("one kept from its timetable by a rule says nothing of the weather", by([REASON("window", 8)], { weatherOffset: -2 }, [hall(15, 8)]), 0);
    const note = (more, until, now = NOW) => { Z.setStatus(status([REASON("warm", 12)], { weatherOffset: -2, ...more })); return Z.weatherNote([hall(15.2, 12)], now, until).includes("except for"); };
    checkEq("the note names a warm morning that is in its list, not one after it, nor one that has begun", [note({ morning: MORNING(six, ten) }, six), note({ morning: MORNING(six, ten) }, six - MIN), note({ morning: MORNING(NOW - HOUR, ten) }, ten)], [true, false, false]);
    Z.setStatus(status([REASON("warm", 12, 2)], { weatherOffset: -2, morning: MORNING(NOW - HOUR, ten, { on: true }) }));
    checkIs("nor where the weather lowers another room", Z.weatherNote([hall(20, 22), radiator(2, "Loft Radiator", 15.2, 12, HOLD)], NOW, ten), "The figures are the timetable's. The heating aims 2° lower while it is mild outside.");
    const l = V.zones([hall(17.2, 18), radiator(2, "Loft Radiator", 17, 18)], HOUSE);
    const top = (reasons, more) => { const r = status(reasons, more); const t = V.timers(r, NOW, NOW); Z.setStatus(r); return V.answer({ list: l, now: NOW, status: t, boosted: null, summer: null, outside: "2.1°", rooms: [{ name: "Hall", temp: 17 }, { name: "Loft", temp: 18 }] }).line.map(x => x.t).join(""); };
    checkIs("snow is not mild", top([REASON("", 18), REASON("", 18, 2)], { weatherOffset: 1 }), "The house averages 17.5° and it is 2.1° outside. Snow is forecast, so the heating aims 1° above the timetable.");
    const S = { summer: { enabled: true, now: false, first: [6, 1], back: [10, 9] } };
    checkIs("while Force Heating On runs the shut-off has a button, in any season", V.outOfSeason(V.timers(status([], { ...S, summerExpiry: at(NOW + HOUR) }), NOW, NOW)), "");
    checkIs("a Boost of one room the page has and one it has not is no list to print", V.boostNames([{ id: 1, temp: 22 }, { id: 9, temp: 22 }], l), "The chosen rooms to 22°");
    checkEq("a day that starts at noon at one figure starts at noon", V.timetable(hall(17, 17, { timetableData: week([[720, 17]]) }), NOW)[0].times.map(x => [x.at, x.temp]), [["noon", "17°"]]);
}

console.log("\nthe rule that stands behind a setting decides what comes next");
{
    // [the controller's reason, its rule, what else, the valve's setting, more of the reply] : head, figure, what it says under it, foot
    const wide = (r, d) => { const c = card(r, d); return [c.says, (/ (\d+°) (Meant to be|Held at|Set to|Set by hand|Warmed to|Boosted to) /.exec(c.all) || []).slice(1).join(" "), (/(?:Meant to be|Held at|Set to|Set by hand|Warmed to|Boosted to) (?:For an hour \d+° )?(.*)$/.exec(c.all) || [])[1], c.steps]; };
    const says = (why, rule, set, more = {}, reply = {}, reads = 17.8) => wide(status([{ ...REASON(why, set), rule, ...more }], reply), hall(reads, set));
    const MILD = "Off while it is this mild outside.", SHUT = "While the sliding door is shut. A change by hand would not hold.", NEXT = "Then 16° at 9:30pm.";
    checkEq("over its plan, and then the door: the door", says("warm", "sliding door", 12), ["Not heating", "12° Held at", SHUT, false]);
    checkEq("a window just shut, and the door: the same", says("", "sliding door", 12), ["Not heating", "12° Held at", SHUT, false]);
    checkEq("a boost cancelled, and the door: the same", says("boost cancelled", "sliding door", 12, { until: at(NOW + 2 * HOUR) }), ["Not heating", "12° Held at", SHUT, false]);
    checkEq("over its plan while you are away", says("warm", "away", 14), ["Not heating", "14° Held at", "While you are away.", true]);
    checkEq("over its plan on a day this mild: off for the day, not for now", says("warm", "mild", 12), ["Not heating", "17° Meant to be", "Turned down to 12° while it is this mild outside.", true]);
    checkEq("a window on a mild day: neither the timetable's figure nor its change", says("window", "mild", 8), ["Not heating", "8° Set to", "Off while a window is open.", false]);
    checkEq("a window while you are away, and with the door shut", [says("window", "away", 8), says("window", "sliding door", 8)], Array(2).fill(["Not heating", "8° Set to", "Off while a window is open.", false]));
    checkEq("a window on an ordinary day: both", says("window", "", 8), ["Not heating", "17° Meant to be", NEXT + " Off while a window is open.", false]);
    checkEq("a window while everybody is out: the timetable goes on, some degrees lower", says("window", "both out", 8), ["Not heating", "17° Meant to be", NEXT + " Off while a window is open.", false]);
    checkEq("everybody out, and warm", says("warm", "both out", 12), ["Not heating", "17° Meant to be", NEXT + " Turned down to 12° while everybody is out.", true]);
    checkEq("the conservatory's window and door", says("conservatory window and door", "", 16)[2], NEXT + " Turned down to 16° while a conservatory window and its outside door are open.");
    checkEq("a cancelled boost on a mild day has an end, and nothing to go back to", says("boost cancelled", "mild", 12, { until: at(NOW + 2 * HOUR) })[2], "Since the boost was cancelled, until 2pm.");
    checkEq("nor with everybody out, whose figure is some degrees lower", says("boost cancelled", "both out", 12, { until: at(NOW + 2 * HOUR) })[2], "Since the boost was cancelled, until 2pm.");

    const HAND = { handHolds: [{ id: 1, room: "Hall", until: at(NOW + HOUR) }] };
    checkEq("a change by hand: back to the timetable when its hour is over", says("hand", "", 20, {}, HAND), ["Not heating", "20° Set by hand", "Held until 1pm, then 17°.", true]);
    checkEq("and to no figure where a rule has it then", ["mild", "away", "both out", "summer"].map(r => says("hand", r, 20, {}, HAND)[2]), Array(4).fill("Held until 1pm."));
    checkEq("nor with a guest", says("hand", "", 20, { guest: 19 }, HAND)[2], "Held until 1pm.");
    const BOOST = { boostExpiry: at(NOW + 3 * HOUR), boostHours: 3, boostFor: [{ id: 1, room: "Hall", temp: 22 }] };
    checkEq("to the boost, where one runs for this room", says("hand", "", 20, {}, { ...HAND, ...BOOST })[2], "Held until 1pm, then 22°.");
    checkEq("a boost beats a mild day and an empty house, and not the sliding door or Away", ["mild", "both out", "sliding door", "away"].map(r => says("hand", r, 20, {}, { ...HAND, ...BOOST })[2]), ["Held until 1pm, then 22°.", "Held until 1pm, then 22°.", "Held until 1pm.", "Held until 1pm."]);
    const mine = held => ({ ...BOOST, boostRooms: [{ id: 1, room: "Hall", target: 22, requested: held ? null : 22, held: held || "", at: at(NOW - MIN) }] });
    checkEq("on boost: its timetable after it, or no figure", [says("boost", "", 22, {}, mine()), says("boost", "mild", 22, {}, mine())], [["Not heating", "22° Boosted to", "Until 3pm, then 17°.", true], ["Not heating", "22° Boosted to", "Until 3pm.", true]].map((x, i) => [says("boost", "", 22, {}, mine())[0], ...x.slice(1)]));
    checkEq("kept from the boost by its window: what the window does, and no buttons", says("window", "", 8, {}, mine("a window is open")), ["Not heating", "17° Meant to be", NEXT + " Off while a window is open.", false]);
    checkEq("by its door", says("sliding door", "sliding door", 12, {}, mine("the sliding door is shut")), ["Not heating", "12° Held at", SHUT, false]);
    checkEq("with an older controller, by the boost's own word", wide({ ok: true, handHolds: [], ...mine("a window is open") }, hall(17.8, 8)).slice(1, 3), ["8° Set to", "Not boosted because a window is open."]);

    checkIs("a window on a mild day before the warm morning: that is what comes, as in the list", says("window", "mild", 8, {}, { morning: MORNING(NOW + 18 * HOUR, NOW + 22 * HOUR) })[2], "Then 22° at 6am tomorrow. Off while a window is open.");
    const bare = (why, set, more = {}) => { const d = hall(17.8, set, { timetableData: undefined }), c = card(status([REASON(why, set)], more), d); return [/ (\d+° [A-Z][a-z]+ to) /.exec(c.all)[1], c.foot, /Held until|Then /.test(c.all)]; };
    checkEq("a radiator without a timetable: its window all the same, and the controller's own two hours are no hold", [bare("window", 8), bare("", 17)], [["8° Set to", "Off while a window is open.", false], ["17° Set to", "", false]]);

    checkEq("a guest's plan: its own figure, and no change that is the timetable's", [says("", "", 19, { guest: 19 }), says("window", "", 8, { guest: 19 })], [["", "19° Meant to be", "By the guest timetable.", true], ["Not heating", "19° Meant to be", "By the guest timetable. Off while a window is open.", false]].map((x, i) => [i ? x[0] : says("", "", 19, { guest: 19 })[0], ...x.slice(1)]));
    checkEq("in mild weather it aims lower, like the timetable", says("", "", 17, { guest: 19 }, { weatherOffset: -2 }, 16.8)[2], "By the guest timetable. Aiming for 17° while it is mild outside.");

    checkEq("a setting that was not taken: nothing made up, and the fault said", says("refused", "", 8, {}, {}, 15), ["Not heating", "17° Meant to be", NEXT + " It has not taken the last setting it was sent.", true]);
    const late = (set, checked, reads = 15.2) => { const c = card(status([REASON("", set)], { checkedAt: at(checked) }), { ...hall(reads, set), states: { ...hall(reads, set).states, timetableData: week([[540, 15], [719, 19], [1290, 16]]) } }); return c.foot; };
    checkEq("a timetable that has gone up since the last check says when it is taken up", [late(15, NOW - 2 * MIN), late(19, NOW - 30000), late(15, NOW - 30000)], ["It is raised at the next check.", "", "Aiming for 15° for now."]);
    checkIs("one that has gone down says nothing", (() => { const d = { ...hall(17.2, 19), states: { ...hall(17.2, 19).states, timetableData: week([[540, 19], [719, 15], [1290, 16]]) } }; return card(status([REASON("", 19)], { checkedAt: at(NOW - 2 * MIN) }), d).foot; })(), "");
    checkIs("a radiator that heats is not said to have stopped", card(status([REASON("warm", 12)]), hall(16.2, 12, { hvacHeaterIsOn: true, heatDemand: 20 })).foot, "Nearly warm enough, so it has been turned down.");

    // Every line above against the list of changes to come: a card that names no change has none in it.
    const list = (why, rule, set, more = {}, reply = {}) => { const d = hall(17.8, set); Z.setStatus(status([{ ...REASON(why, set), rule, ...more }], reply)); const m = Z.meant(d, NOW);
        return { card: m.next && !m.next.off && m.next.temp != null ? [m.next.atMs, m.next.temp] : null, list: Z.changes(d, NOW, NOW + 12 * HOUR).map(c => [c.atMs, c.temp]) }; };
    let wrong = [];
    for (const why of ["", "warm", "limit", "window", "door", "window and door", "both out", "mild", "away", "sliding door", "drying", "boost cancelled", "hand", "refused"]) for (const rule of ["", "mild", "away", "sliding door", "both out"]) for (const guest of [undefined, 19]) {
        const reply = why === "hand" ? HAND : {}, more = { ...(guest ? { guest } : {}), ...(why === "boost cancelled" ? { until: at(NOW + 2 * HOUR) } : {}) };
        const r = list(why, rule, 12, more, reply);
        if (r.card ? r.list[0]?.join() !== r.card.join() : r.list.length && !(rule === "both out" && !guest && /hand|cancelled/.test(why))) wrong.push([why, rule, guest, r]);
        if ((LASTS.includes(rule) && rule !== "both out") && r.list.length) wrong.push(["a rule that lasts", why, rule, r]);
        if (guest && r.list.length) wrong.push(["a guest", why, rule, r]);
    }
    checkEq("no card and list disagree, whatever the reason and the rule behind it", wrong, []);
}

console.log("\nwhile a radiator has yet to answer");
{
    // As it was on 23-12-2026: 21 until 9pm and 20 after it, two degrees less in mild weather. The check of
    // 9pm sent 18, and the radiator showed 19 for half a minute more.
    const NINE = NOW + 9 * HOUR, S = 1000, plan = week([[540, 17], [1140, 21], [1260, 20], [1320, 16]]);
    const lounge = (set, changed, more) => hall(19, set, { timetableData: plan, temperatureSeenEpoch: at(NINE - 4 * MIN), zoneOverrideUntil: stamp(NINE + 100 * MIN), setpointChangedAtEpoch: changed && at(changed), hvacHeaterIsOn: set > 12, heatDemand: set > 12 ? 15 : 0, ...more });
    const page = (now, checked, reason, d, o = {}, reply = {}) => { Z.setStatus(status(reason ? [reason] : [], { checkedAt: at(checked), serverNow: at(now), weatherOffset: -2, ...reply })); const html = T.radiator(d, { now, inRoom: 18.5, ...o });
        return [/\d+° (?:Meant to be|Held at|Set to|Boosted to)/.exec(plain(html))[0], [...html.matchAll(/<p class="d-s d-\w+ d-foot">(.*?)<\/p>/g)].map(m => plain(m[1])).join(" | ")]; };
    const OLD = NINE - 2 * HOUR, FIVE_TO = NINE - 5 * MIN, CHECK = NINE + 43 * S, ANSWER = NINE + 74 * S, ASKED = { asked: at(CHECK) };
    const steps = [
        page(NINE - 40 * S, FIVE_TO, REASON("", 19), lounge(19, OLD)),
        page(NINE + 20 * S, FIVE_TO, REASON("", 19), lounge(19, OLD)),
        page(NINE + 45 * S, CHECK, REASON("", 18, 1, ASKED), lounge(19, OLD)),
        page(NINE + 80 * S, CHECK, REASON("", 18, 1, ASKED), lounge(18, ANSWER)),
        page(NINE + 4 * MIN, CHECK, REASON("", 18, 1, ASKED), lounge(18, ANSWER)) ];
    checkEq("a step of the timetable, from a minute before it to the radiator's answer: never turned down, never to be raised", steps,
        [["21° Meant to be", "Aiming for 19° while it is mild outside."], ...Array(4).fill(["20° Meant to be", "Aiming for 18° while it is mild outside."])]);
    checkIs("the radiator answers before the page has read the check", page(NINE + 62 * S, FIVE_TO, REASON("", 19), lounge(18, NINE + 50 * S))[1], "Aiming for 18° while it is mild outside.");

    const late = (reason, set, more) => page(CHECK + 121 * S, CHECK, reason, lounge(set, OLD), {}, more)[1], soon = (reason, set, more) => page(CHECK + 119 * S, CHECK, reason, lounge(set, OLD), {}, more);
    checkEq("no answer: after two minutes that is said", [soon(REASON("", 18, 1, ASKED), 19)[1], late(REASON("", 18, 1, ASKED), 19)], ["Aiming for 18° while it is mild outside.", "It has not taken the last setting it was sent."]);
    checkEq("a window that has just been opened: why, at once, and not that it is off once it has not taken it", [soon(REASON("window", 8, 1, ASKED), 18), late(REASON("window", 8, 1, ASKED), 18)],
        [["20° Meant to be", "Off while a window is open."], "It has not taken the last setting it was sent."]);
    checkEq("a sliding door that has just been shut: held at what it was sent", [soon(REASON("sliding door", 12, 1, ASKED), 18)[0], late(REASON("sliding door", 12, 1, ASKED), 18)], ["12° Held at", "It has not taken the last setting it was sent."]);

    // What the radiator shows of its own accord goes before it: a hand on it, and a Boost, which is not on until it is.
    checkEq("turned by hand after it was asked: that is its setting", [90, 144, 146].map(s => page(NINE + s * S, CHECK, REASON("", 18, 1, ASKED), lounge(15, NINE + 70 * S, { temperatureInput1: 16 }), { inRoom: 16 })[1]), ["", "", "Turned down to 15° for now."]);
    const BOOST = { boostExpiry: at(NINE + HOUR), boostHours: 1, boostRooms: [{ id: 1, room: "Hall", target: 22, requested: 22, held: "", at: at(CHECK) }] };
    checkEq("a boost is on when the radiator has it, and not before", [lounge(18, OLD), lounge(22, ANSWER)].map(d => page(NINE + 80 * S, CHECK, REASON("boost", 22, 1, ASKED), d, {}, BOOST)[0]), ["18° Set to", "22° Boosted to"]);

    // The radiator has it, and the page has not asked why yet: a window, and not a room that is nearly warm.
    const opened = (s, reads, inRoom) => page(NINE + s * S, CHECK, REASON("", 18), lounge(8, NINE + 100 * S, { temperatureInput1: reads }), { inRoom })[1];
    checkEq("a new setting with no reason yet: nothing made up for the time it takes to ask", [opened(105, 19, 16), opened(174, 19, 16), opened(105, 15, 15), opened(174, 15, 15)], ["", "", "", ""]);
    checkEq("and when none has come by then, what can be seen", [opened(177, 19, 16), opened(177, 15, 15)], ["Aiming for 18° while it is mild outside, by the figure at the radiator.", "Turned down to 8° for now."]);
    checkEq("a controller that does not say what it waits for: as before", page(NINE + 45 * S, CHECK, REASON("", 18), lounge(19, OLD, { temperatureInput1: 18.96 }))[1], "Turned down to 19° for now.");
    checkIs("nor is anything waited for that the check already knew of", page(NINE + 45 * S, CHECK, REASON("", 18), lounge(15, NINE + 10 * S, { temperatureInput1: 16 }), { inRoom: 16 })[1], "Turned down to 15° for now.");
    checkIs("a room that the check left out: no reason will come, so there is none to wait for", page(NINE + 65 * S, CHECK, null, lounge(8, NINE + 60 * S, { temperatureInput1: 15 }), { inRoom: 15 })[1], "Turned down to 8° for now.");
    checkIs("one turned down because it is nearly warm says so as soon as it has answered", page(NINE + 80 * S, CHECK, REASON("warm", 12, 1, ASKED), lounge(12, ANSWER, { temperatureInput1: 17.2 }), { inRoom: 17 })[1], "Aiming for 18° while it is mild outside, and nearly there.");
    const bare = s => { const d = lounge(18, OLD, { timetableData: undefined }); Z.setStatus(status([REASON("window", 8, 1, ASKED)], { checkedAt: at(CHECK) })); return [...T.radiator(d, { now: CHECK + s * S }).matchAll(/<p class="d-s d-\w+ d-foot">(.*?)<\/p>/g)].map(m => plain(m[1])).join(" | "); };
    checkEq("a radiator without a timetable too", [bare(119), bare(121)], ["Off while a window is open.", "It has not taken the last setting it was sent."]);
    // Between a step of the timetable and the check that follows it.
    const step = (reads, set, from, to) => { const d = hall(reads, set, { timetableData: week([[540, from], [719, to], [1290, 16]]), hvacHeaterIsOn: false }); Z.setStatus(status([REASON(set === 12 ? "warm" : "", set)], { checkedAt: at(NOW - 2 * MIN) })); return /It is raised at the next check\./.test(T.radiator(d, { now: NOW })); };
    checkEq("after a step it is to be raised where it is cold, and not where the room is warm enough, up or down", [step(15.2, 15, 15, 19), step(18.4, 12, 18, 19), step(18.4, 12, 19, 18), step(16, 12, 19, 18), step(17, 19, 19, 18)], [true, false, false, true, false]);
    checkEq("a radiator that has no time for its last change is waited for all the same", [page(NINE + 45 * S, CHECK, REASON("", 18, 1, ASKED), lounge(19, 0))[1], page(NINE + 80 * S, CHECK, REASON("", 18, 1, ASKED), lounge(18, 0))[1]], Array(2).fill("Aiming for 18° while it is mild outside."));
}

console.log("\nthe warm morning, by the hour");
{
    const day = [[180, 19], [540, 17], [600, 18], [1290, 16]], six = NOW - 6 * HOUR, ten = NOW - 2 * HOUR;           // this morning, 6am to 10am; the timetable has 18 from 10am
    const M = more => ({ morning: { id: 1, temp: 22, from: at(six), until: at(ten), on: false, waits: false, ...more } });
    const one = (now, reason, set, m, reads = 17) => { const r = status([reason], { checkedAt: at(now - 2 * MIN), ...M(m) }); Z.setStatus(r); const d = hall(reads, set, { timetableData: week(day), temperatureSeenEpoch: at(now - 5 * MIN), zoneOverrideUntil: stamp(now + 100 * MIN) });
        const x = Z.meant(d, now), html = plain(T.radiator(d, { now })); return [x.temp, x.next && [new Date(x.next.atMs).getUTCHours(), x.next.temp], /(Off|Turned down|Then|For the|It is) .*$/.exec(html)?.[0]]; };
    checkEq("an hour before it", one(six - HOUR, REASON("", 19), 19), [19, [6, 22], "Then 22° at 6am."]);
    checkEq("its hour has come, and the last check was before it", one(six + MIN, REASON("", 19), 19), [22, [10, 18], "Then 18° at 10am. It is raised at the next check."]);
    checkIs("on a mild day it aims for its own figure, and not for two degrees less", (() => { Z.setStatus(status([REASON("", 17)], { checkedAt: at(six - MIN), weatherOffset: -2, ...M() })); return Z.meant(hall(17, 17, { timetableData: week(day) }), six + MIN).aim; })(), 22);
    checkEq("it runs", one(six + HOUR, REASON("morning", 22), 22, { on: true }), [22, [10, 18], "For the morning, until 10am, then 18°. An open window ends it sooner."]);
    checkEq("its window is open: what it goes to when that is shut, not the timetable's 19", one(six + HOUR, REASON("window", 8), 8, { waits: true }), [22, [10, 18], "Then 18° at 10am. Off while a window is open."]);
    checkEq("on a mild day it is the one thing that comes, and it goes off again after it", (() => { const r = [one(six - HOUR, REASON("mild", 8), 8), one(six + HOUR, REASON("morning", 22, 1, { rule: "mild" }), 22, { on: true })]; return r; })(),
        [[19, [6, 22], "Then 22° at 6am. Off while it is this mild outside."], [22, null, "For the morning, until 10am. An open window ends it sooner."]]);
    const plainOne = radiator(1, "Hall Radiator", 17, 22, { timetableData: undefined });
    Z.setStatus(status([REASON("morning", 22)], { checkedAt: at(six + 58 * MIN), ...M({ on: true }) }));
    checkIs("a radiator without a timetable has it too, and no figure after it", plain(T.radiator({ ...plainOne, states: { ...plainOne.states, temperatureSeenEpoch: at(six + 50 * MIN) } }, { now: six + HOUR })).endsWith("For the morning, until 10am. An open window ends it sooner."), true);
}

console.log("\nthe summer shut-off");
{
    const JUNE = Date.UTC(2027, 4, 31, 23), OCT = Date.UTC(2027, 9, 8, 23);          // midnight by the house's clock, in summer time
    const summer = (now, more = {}) => ({ summer: { enabled: true, first: [6, 1], back: [10, 9], now, off: now ? null : at(JUNE), on: now ? at(OCT) : null, ...more } });
    const d = (set, now, more) => hall(21, set, { temperatureSeenEpoch: at(now - 5 * MIN), zoneOverrideUntil: stamp(now + 3 * HOUR), ...more });
    const all = (now, set, reasons, more) => { Z.setStatus(status(reasons, { checkedAt: at(now - MIN), ...more })); return plain(T.radiator(d(set, now), { now })); };
    const july = Date.UTC(2027, 6, 5, 11), OFF = [REASON("summer", 8)];
    check("in July: off for the summer, until when, and nothing promised", /Not heating .*8° Held at For an hour 8° Off for the summer until 9 October\.$/.test(all(july, 8, OFF, summer(true))), all(july, 8, OFF, summer(true)));
    checkIs("on its last evening: what comes at midnight", /Off for the summer until midnight, then 16°\.$/.test(all(OCT - 2 * HOUR, 8, OFF, summer(true))), true);
    checkIs("months before it, a room with one figure all year has no change to speak of", (() => { Z.setStatus(status([REASON("", 16)], summer(false))); return plain(T.radiator(hall(15, 16, { timetableData: week([[0, 16]]) }), { now: NOW })).endsWith("No change planned."); })(), true);
    checkIs("with its sliding door shut on the last evening, no figure for the morning: the door holds it then", /Off for the summer until midnight\.$/.test(all(OCT - 2 * HOUR, 8, [REASON("summer", 8, 1, { firm: true })], summer(true))), true);
    checkIs("three days before the end: the day, not a date", /until Saturday\.$/.test(all(OCT - 60 * HOUR, 8, OFF, summer(true))), true);
    checkIs("with no end given", /Off for the summer\.$/.test(all(july, 8, OFF, summer(true, { on: null }))), true);
    checkIs("the night before it begins: the change that comes is that", /Then off for the summer, from midnight\.$/.test(all(JUNE - 2 * HOUR, 16, [REASON("", 16)], summer(false))), true);
    checkIs("a day and a half before it, the timetable's own change comes first", /Then 19° at 3am tomorrow\.$/.test(all(JUNE - 36 * HOUR, 17, [REASON("", 17)], summer(false))) || /Then 16° at 9:30pm\.$/.test(all(JUNE - 36 * HOUR, 17, [REASON("", 17)], summer(false))), true);
    checkIs("a change by hand that ends in it: back to being off, with no figure", /Held until [\d:apm]+\.$/.test(all(july, 20, [REASON("hand", 20, 1, { rule: "summer" })], { ...summer(true), handHolds: [{ id: 1, room: "Hall", until: at(july + HOUR) }] })), true);

    const two = now => [d(8, now), { ...radiator(2, "Loft Radiator", 21, 8, { zoneOverrideUntil: stamp(now + 3 * HOUR), temperatureSeenEpoch: at(now - 5 * MIN) }) }];
    const ahead = (now, reasons, more, list = two(now)) => { Z.setStatus(status(reasons, { checkedAt: at(now - MIN), ...more })); return V.ahead(V.zones(list, HOUSE), now, null).map(r => r.time + " " + r.says.join(", ")); };
    checkEq("nothing comes in July", ahead(july, [REASON("summer", 8), REASON("summer", 8, 2)], summer(true)), []);
    checkEq("the night it goes off, that is the last of the list", ahead(JUNE - 3 * HOUR, [REASON("", 17), REASON("", 17, 2)], summer(false), two(JUNE - 3 * HOUR).map(x => ({ ...x, states: { ...x.states, setpointHeat: 17 } }))), ["9:30pm Hall and Loft to 16°", "midnight The heating goes off for the summer"]);
    checkEq("the night it comes back: at midnight, and the timetable from then", ahead(OCT - 3 * HOUR, [REASON("summer", 8), REASON("summer", 8, 2)], summer(true)), ["midnight Hall and Loft to 16°", "3am Hall and Loft to 19°"]);

    const page = (now, reasons, more, list = two(now)) => { const r = status(reasons, { checkedAt: at(now - MIN), serverNow: at(now), ...more }); Z.setStatus(r); const zones = V.zones(list, HOUSE), t = V.timers(r, now, now), s = V.summer(zones, now, true, t.summer);
        if (!s) return s; const a = V.answer({ list: zones, now, status: t, boosted: null, summer: s, outside: "", rooms: [] }); return (a.title + " " + a.line.map(x => x.t).join("")).replace(" The house averages 21.0° at its radiators.", ""); };
    const both = [REASON("summer", 8), REASON("summer", 8, 2)];
    checkIs("the page says it, however little time is left", page(OCT - HOUR, both, summer(true)), "The heating is off for the summer. Every radiator is held at 8° until tomorrow.");
    checkIs("and which rooms are not", page(july, [REASON("drying", 22, 1, { rule: "summer" }), REASON("summer", 8, 2)], summer(true), [{ ...two(july)[0], states: { ...two(july)[0].states, setpointHeat: 22 } }, two(july)[1]]), "The heating is off for the summer. The radiators are held at 8° until 9 October, all but the Hall.");
    checkEq("with none held by it: the day it is back", [july, OCT - 60 * HOUR, OCT - HOUR].map(now => page(now, [], summer(true))), ["9 October", "Saturday", "tomorrow"].map(x => "The heating is off for the summer. It is back " + (x === "tomorrow" ? x : "on " + x) + "."));
    checkIs("while the controller says that it is not on, settings that look like it are not", page(july, [REASON("away", 8), REASON("away", 8, 2)], summer(false)), null);
}

console.log("\neverybody out");
{
    const OUT = { bothOut: -4 }, l = [hall(15, 13), radiator(2, "Loft Radiator", 15, 13, HOLD)], R = [REASON("both out", 13), REASON("both out", 13, 2)];
    const note = more => { Z.setStatus(status(R, { ...OUT, ...more })); return Z.weatherNote(l, NOW, NOW + 12 * HOUR); };
    checkEq("the note under the changes", [note(), note({ weatherOffset: -2 }), note({ weatherOffset: 1 })], ["The heating aims 4° lower while everybody is out.", "The heating aims 4° lower while everybody is out, and 2° lower again while it is mild outside.", "The heating aims 4° lower while everybody is out, and 1° higher while snow is forecast."].map(x => "The figures are the timetable's. " + x));
    checkIs("the warm morning is lower too, so it is no exception", note({ weatherOffset: -2, morning: MORNING(NOW + 2 * HOUR, NOW + 6 * HOUR) }).includes("except"), false);
    const top = more => { const r = status(R, { ...OUT, ...more }); const t = V.timers(r, NOW, NOW); Z.setStatus(r); return V.answer({ list: V.zones(l, HOUSE), now: NOW, status: t, boosted: null, summer: null, outside: "9.1°", rooms: [{ name: "Hall", temp: 15 }] }).line.map(x => x.t).join(""); };
    checkEq("the page's own words", [top(), top({ weatherOffset: -2 }), top({ weatherOffset: 1 })], ["Everybody is out, so the heating aims 4° below the timetable.", "Everybody is out and it is mild outside, so the heating aims 6° below the timetable.", "Everybody is out and snow is forecast, so the heating aims 3° below the timetable."].map(x => "It is 15.0° in the Hall and 9.1° outside. " + x));
    checkIs("a house with somebody in it says none of it", (() => { Z.setStatus(status([REASON("", 17)], { bothOut: -4 })); return Z.whileOut([hall(16, 17)]); })(), 0);
}

console.log("\nwhile you are away");
{
    const l = (a, b) => [hall(15, a), radiator(2, "Loft Radiator", 15, b, HOLD)];
    const top = (list, reasons, more = {}) => { const r = status(reasons, more), t = V.timers(r, NOW, NOW); Z.setStatus(r); return V.answer({ list: V.zones(list, HOUSE), now: NOW, status: t, boosted: null, summer: null, outside: "9.1°", rooms: [{ name: "Hall", temp: 15 }] }).line.map(x => x.t).join("").replace("It is 15.0° in the Hall and 9.1° outside.", "").trim(); };
    checkEq("the page's own words", [top(l(14, 14), [REASON("away", 14), REASON("away", 14, 2)]), top(l(14, 16), [REASON("away", 14), REASON("away", 16, 2)])], ["You are away, so the radiators are held at 14°.", "You are away, so the radiators are held at 14° to 16°."]);
    checkIs("one that does not answer has no say in it", top([l(14, 16)[0], { ...l(14, 16)[1], errorState: "timeout" }], [REASON("away", 14), REASON("away", 16, 2)]).includes("held at 14°."), true);
    checkIs("one with its window open is held by that", top(l(8, 14), [REASON("window", 8, 1, { rule: "away" }), REASON("away", 14, 2)]), "You are away, so the radiators are held at 14°.");
}

console.log("\nBoost, and what comes after it");
{
    const B = (rooms, more = {}) => ({ boostExpiry: at(NOW + 2 * HOUR), boostHours: 2, boostFor: [1, 2].map(id => ({ id, room: "x", temp: 22 })), boostRooms: rooms, ...more });
    const on = id => ({ id, room: "x", target: 22, requested: 22, held: "", at: at(NOW - MIN) });
    const ahead = (reasons, more, list) => { const r = status(reasons, more); Z.setStatus(r); return V.ahead(V.zones(list, HOUSE), NOW, V.timers(r, NOW, NOW).boost).map(x => x.time + " " + x.says.join(", ")); };
    const loft = set => radiator(2, "Loft Radiator", 16, set, HOLD), BACK = "2pm The boost ends, and its rooms go back to their timetable";
    checkEq("its end is one line for all its rooms", ahead([REASON("boost", 22), REASON("boost", 22, 2)], B([on(1), on(2)]), [hall(20, 22), loft(22)]), [BACK, "9:30pm Hall and Loft to 16°"]);
    checkEq("one that has not taken it yet goes on with its timetable after it", ahead([REASON("", 17), REASON("boost", 22, 2)], B([on(1), on(2)]), [hall(17, 17), loft(22)]), [BACK, "9:30pm Hall and Loft to 16°"]);
    checkEq("and so does one that an older controller kept from it", ahead([], B([{ ...on(1), requested: 17, held: "a window is open" }, on(2)]), [hall(17, 17), loft(22)]), [BACK, "9:30pm Hall and Loft to 16°"]);
    checkEq("one held by its sliding door has nothing to come, and is no part of it", ahead([REASON("sliding door", 12), REASON("boost", 22, 2)], B([{ ...on(1), requested: null, held: "the sliding door is shut" }, on(2)]), [hall(14, 12), loft(22)]), [BACK, "9:30pm Loft to 16°"]);
    checkEq("on a mild day its rooms go off, not back", ahead([REASON("boost", 22, 1, { rule: "mild" }), REASON("boost", 22, 2, { rule: "mild" })], B([on(1), on(2)]), [hall(20, 22), loft(22)]), ["2pm The boost ends"]);
    checkEq("a room set by hand goes to the boost when its hour is over", ahead([REASON("hand", 19), REASON("boost", 22, 2)], { ...B([{ ...on(1), byHand: true }, on(2)]), handHolds: [{ id: 1, room: "Hall", until: at(NOW + HOUR) }] }, [hall(18, 19), loft(22)]), ["1pm Hall to 22°", BACK, "9:30pm Hall and Loft to 16°"]);
    checkEq("Home has the same changes, each with its room", (() => { Z.setStatus(status([REASON("hand", 19), REASON("boost", 22, 2)], { ...B([{ ...on(1), byHand: true }, on(2)]), handHolds: [{ id: 1, room: "Hall", until: at(NOW + HOUR) }] }));
        return H.coming({ devices: [hall(18, 19), loft(22)], roomsJson: HOUSE }, NOW).filter(c => /eating/.test(c.say)).map(c => c.say + " " + c.detail.map(x => x.when + " " + x.text).join("; ")); })(), ["Heating changes in 2 rooms by 2pm. 1pm Hall 22°; 2pm Hall 17° and Loft 17°"]);
}

console.log("\nthe line at the top says one thing");
{
    const l = [hall(20, 22), radiator(2, "Loft Radiator", 15, 13, HOLD)], B = { boostExpiry: at(NOW + 2 * HOUR), boostHours: 2, boostRooms: [{ id: 1, room: "x", target: 22, requested: 22, held: "", at: at(NOW - MIN) }] };
    const top = (reasons, more, summer = null) => { const r = status(reasons, more), t = V.timers(r, NOW, NOW), z = V.zones(l, HOUSE); Z.setStatus(r); const a = V.answer({ list: z, now: NOW, status: t, boosted: t.boost && V.boostRooms(r, z, NOW), summer, outside: "", rooms: [] }); return a.title + " " + a.line.map(x => x.t).join(""); };
    const out = [REASON("boost", 22, 1, { rule: "both out" }), REASON("both out", 13, 2)], gone = [REASON("boost", 22, 1, { rule: "away" }), REASON("away", 13, 2)], S = { untilMs: null, temp: 8, others: [] };
    checkEq("a boost comes before an empty house and before Away", [top(out, { ...B, bothOut: -4 }), top(gone, B)].map(x => /boost/.test(x) && !/Everybody|You are away/.test(x)), [true, true]);
    checkEq("so does the summer", [top(out, { bothOut: -4 }, S), top(gone, {}, S)].map(x => /summer/.test(x) && !/Everybody|You are away/.test(x)), [true, true]);
}

console.log("\none answer that does not come");
{
    const real = Date.now, hold = [REASON("sliding door", 12)], now = () => /Held at/.test(plain(T.radiator(hall(14, 12), { now: NOW })));
    const D = p.win.Date, was = D.now;
    let clock = was();
    D.now = () => clock;
    try {
        const after = (ms, every) => { Z.setStatus(status(hold), every); clock += ms; Z.setStatus(null, every); return now(); };
        checkEq("on a page that asks every quarter of a minute: kept for 40 seconds", [after(15000, 15000), after(39000, 15000), after(41000, 15000)], [true, true, false]);
        checkEq("every minute: for two rounds", [after(61000, 60000), after(131000, 60000), after(133000, 60000)], [true, true, false]);
        checkIs("a page that keeps its own count is believed at once", after(1000), false);
        checkIs("a refusal is no answer either", (() => { Z.setStatus(status(hold), 15000); clock += 15000; Z.setStatus({ ok: false }, 15000); return now(); })(), true);
    } finally { D.now = was; }
}

console.log("\nmidnight, and days to come");
{
    const W = T.words, tue = NOW, day = n => Date.UTC(2026, 11, 22 + n);
    checkEq("midnight is the end of the evening before it", [1, 2, 3, 7].map(n => W.until(day(n), tue)), ["midnight", "midnight tomorrow", "midnight on Thursday", "midnight on Monday"]);
    checkIs("a week off it is a date", W.until(day(9), tue), "31 December");
    checkIs("at midnight itself it is now", W.until(day(1), day(1)), "midnight");
    checkEq("any other minute by its own day", [W.until(day(1) + MIN, tue), W.until(day(1) - MIN, tue), W.until(day(3) + 3 * HOUR, tue)], ["12:01am tomorrow", "11:59pm", "3am on Friday"]);
    checkEq("the day that a midnight begins", [1, 2, 6, 7, 12].map(n => W.day(day(n), tue)), ["tomorrow", "Thursday", "Monday", "29 December", "3 January 2027"]);
}

console.log("\na floor that the controller switches on and off");
{
    const floor = (mode, more = {}) => ({ ...radiator(5, "Hall Floor Heating", 19.4, 5, { timetableData: undefined }), hvacMode: mode, ...more });
    const F = (from, until, more = {}, reply = {}) => status([], { floorId: 5, floor: { id: 5, temp: 14, from: at(from), until: at(until), on: false, waits: false, ...more }, ...reply });
    const none = card(status([], { floorId: 5 }), floor("Off"));
    checkEq("off, and no run of it to come: no figure, and no minus and plus for it", [none.says, none.steps, / 5° /.test(none.all)], ["Off", false, false]);
    checkEq("a floor of another kind keeps its own", (() => { const c = card(status([], { floorId: 6 }), floor("Off")); return [c.steps, / 5° /.test(c.all)]; })(), [true, true]);
    checkEq("in its hours", [["unknown", true], ["open", false], ["shut", false], [undefined, true]].map(([window, waits]) => /(Off until|Comes on) .*?\./.exec(card(F(NOW - HOUR, NOW + 2 * HOUR, { window, waits }), floor("Off")).all)[0]),
        ["Off until its window sensor answers.", "Comes on once the window is shut, until 2pm.", "Comes on at the next check, until 2pm or until the window opens.", "Comes on once the window is shut, until 2pm."]);
    checkIs("on in its hours, whatever the last check found: no minus and plus", card(F(NOW - HOUR, NOW + 2 * HOUR), floor("Heat")).steps, false);
    const one = reply => { Z.setStatus(reply); const a = V.oneAnswer(V.zones([floor("Off")], { rooms: { Hall: { radiators: [5] } } }, [5])[0], NOW); return a.title + " " + a.line.map(x => x.t).join(""); };
    checkIs("its own page", one(F(NOW - HOUR, NOW + 2 * HOUR, { window: "unknown", waits: true })), "The Hall Floor Heating is off. The floor is 19.4°. It stays off until its window sensor answers.");
}

console.log("\nthe answer at the top");
{
    const l = (...d) => V.zones(d, HOUSE);
    const says = (reply, list) => { const t = V.timers(reply, NOW, NOW); Z.setStatus(reply); const a = V.answer({ list, now: NOW, status: t, boosted: null, summer: null, outside: "15.2°", rooms: [{ name: "Hall", temp: 17 }, { name: "Loft", temp: 18 }] }); return a.title + " " + a.line.map(x => x.t).join(""); };
    check("so mild that the heating is off", /The house averages 17\.5° and it is 15\.2° outside, so the heating is off for now\.$/.test(says(status([REASON("mild", 8)]), l(hall(17, 8)))), says(status([REASON("mild", 8)]), l(hall(17, 8))));
    const one = (reply, d, air) => { Z.setStatus(reply); const a = V.oneAnswer(l(d)[0], NOW, air); return a.title + " " + a.line.map(x => x.t).join(""); };
    checkIs("a radiator's own page: the sliding door", one(status([REASON("sliding door", 12)]), hall(14, 12)), "The Hall radiator is not heating. It is 14.0° at the radiator, and it is held at 12° while the sliding door is shut.");
    checkIs("a window", one(status([REASON("window", 8)]), hall(15, 8), 15.2), "The Hall radiator is off while a window is open. It is 15.2° in the room, and it is meant to be 17°.");
    checkIs("only turned down", one(status([REASON("both out", 13)]), hall(15, 13)), "The Hall radiator is turned down while everybody is out. It is 15.0° at the radiator, and it is meant to be 17°.");
    checkIs("the morning", one(status([REASON("morning", 22)]), hall(20, 22, { hvacHeaterIsOn: true, heatDemand: 40 })), "The Hall radiator is heating. It is 20.0° at the radiator, and it is warmed to 22° for the morning.");
}

console.log("\nwhich rooms a Boost warms, and when the summer shut-off runs");
{
    const l = V.zones([hall(17, 17), radiator(2, "Loft Radiator", 16, 17)], HOUSE), t = more => V.timers(status([], more), NOW, NOW);
    checkEq("the controller says which rooms", [V.boostNames(t({ boostFor: [{ id: 1, room: "x", temp: 22 }, { id: 2, room: "y", temp: 22 }] }).boostFor, l), V.boostNames(t({ boostFor: [{ id: 2, room: "y", temp: 21 }] }).boostFor, l)], ["Hall and Loft to 22°", "Loft to 21°"]);
    checkEq("an older one does not, and one it cannot place is no list to print", [V.boostNames(t({}).boostFor, l), V.boostNames(t({ boostFor: [{ id: 9, room: "z", temp: 22 }] }).boostFor, l), V.boostNames(t({ boostFor: [{ id: 1, temp: 22 }, { id: 2, temp: 21 }] }).boostFor, l)], Array(3).fill("The chosen rooms to 22°"));
    const S = more => ({ summer: { enabled: true, now: false, first: [6, 1], back: [10, 9], ...more } });
    checkIs("out of season nothing is shut off, so nothing can be bypassed", V.outOfSeason(t(S())), "The heating is not shut off. The summer shut-off runs from 1 June until 9 October, when the heating comes back on.");
    checkIs("switched off for good", V.outOfSeason(t(S({ enabled: false }))), "The summer shut-off is switched off, so the timetable runs all year.");
    checkEq("in season, not known, or an older controller: the button stays", [V.outOfSeason(t(S({ now: true }))), V.outOfSeason(t({ summer: { enabled: true, first: [6, 1], back: [10, 9] } })), V.outOfSeason(t({}))], ["", "", ""]);
}

console.log("\na timetable's own page");
{
    const times = data => V.timetable(hall(17, 17, { timetableData: week(data) }), NOW)[0].times.map(x => [x.at, x.temp, x.now]);
    checkEq("an entry that changes nothing is none", times([[0, 16], [540, 17], [720, 17], [1290, 16], [1430, 16]]), [["midnight", "16°", false], ["9am", "17°", true], ["9:30pm", "16°", false]]);
    checkEq("one figure all day", times([[0, 16], [720, 16]]), [["All day", "16°", true]]);
    checkEq("an ordinary day as before", times(DAY), [["3am", "19°", false], ["9am", "17°", true], ["9:30pm", "16°", false]]);
}

await done("the heating's own reasons, on every page that shows a radiator");
