// Filename:    test_review_2026_12_16_pages.mjs
// Description: Regression tests for the review of 16-12-2026 on the Automation
//              page, Night check, Battery plan and Timeline: a next run already
//              past, a press that never left the device, the tabs and list kept
//              under the keyboard; a door sensor of any plugin counted, "no
//              reading" never shut, a moving garage door, a lower-case lock
//              type, the verdict withdrawn when the readings stop, a refused
//              save read again; a missing battery figure never 0%, a plan that
//              could not be refreshed still ages; the CSV's clock named, an
//              axis title from its own series; isContact's name rule. Drives
//              the shipped files. The devices are made up.
// Author:      CliveS & Claude Opus 5.5
// Date:        16-12-2026
// Version:     1.0
//
// Run: node tests/test_review_2026_12_16_pages.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";
import { DOWN, open as openPlan } from "./lib/battery-house.mjs";
import { openPage } from "./lib/page.mjs";
import { openHistory } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// ── Automation page ───────────────────────────────────────────────────────
const A = createRequire(import.meta.url)(path.join(PAGES, "automation-view.js"));
check(A.nextWords("2026-12-16T09:00:00", "2026-12-16", 14 * 60) === "none planned (it was due today at 9am)",
      "81: a next run earlier today is not a coming run");
check(A.nextWords("2026-12-14T09:00:00", "2026-12-16", 600) === "none planned (it was due Monday 14 December at 9am)",
      "81: a date two days back is not a coming run");
check(A.nextWords("2026-12-16T21:00:00", "2026-12-16", 14 * 60) === "today at 9pm", "81: a run later today is still coming");
check(A.nextWords("2026-12-16T14:00:00", "2026-12-16", 14 * 60 + 1) === "today at 2pm", "81: a minute's grace as it runs");
check(A.nextWords("2026-12-16T09:00:00", "2026-12-16") === "today at 9am", "81: with no house minute nothing is judged past today");
check(A.nextWords("0001-01-01T00:00:00", "2026-12-16", 600) === "none planned", "81: the year 1 is still none planned");

check(A.notSent({ status: 0, message: "this device has no API key" }, ""), "32: no API key is not sent");
check(A.notSent({ status: 0, message: "can't reach the house" }, "can't reach the house"), "32: the gate's own words are not sent");
check(A.notSent({ status: 0, message: "x", sent: false }, ""), "32: an error marked sent false is not sent");
check(!A.notSent({ status: 0, message: "no answer from the plugin (timed out)" }, "can't reach the house"),
      "32: a time-out may have been sent");
check(!A.notSent({ status: 500, message: "this device has no API key" }, ""), "32: an HTTP answer was sent");
check(A.minuteWords(0) === "12:00am" && A.minuteWords(22 * 60 + 52) === "10:52pm" && A.minuteWords(12 * 60 + 5) === "12:05pm",
      "83: a press is stamped from the house's minute");

const AP = read("automation.html");
check(/V\.notSent\(err, down\)/.test(AP) && /Not sent: /.test(AP), "32: the page uses notSent and says Not sent");
check(/V\.minuteWords\(now\(\)\.min\)/.test(AP) && !/V\.clockWords\(new Date\(\)\)/.test(AP), "83: the stamp is the house's clock");
check(/V\.dueWords\(r, day\.ymd, day\.min, day\.ms\)/.test(AP) && A.dueWords({ enabled: true, next: "2026-12-16T09:00:00" }, "2026-12-16", 14 * 60) === "No time planned: it was due today at 9am.", "81: the page passes the house's minute, and the moment");
check(/V\.leftOut\(LISTS\)/.test(AP) && /^2 items are set not to show/.test(A.leftOut({ hidden: 2 })), "82: the hidden count is said");
check((AP.match(/<button type="button" data-kind="/g) || []).length === 3 && !/\$\("tabs"\)\.innerHTML/.test(AP),
      "36: the tab buttons are made once");
check(/sel\.isCollapsed/.test(AP) && /DashUI\.draw\(content, html\)/.test(AP), "36: a selection is kept and a row button gets its focus back");

// ── isContact (shared, dashboards-controls.js) ────────────────────────────
const ctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London", contactSilent: { hours: 24 } } }, console, Date, Math, JSON, Intl, setTimeout, clearTimeout };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ["dashboards-ui.js", "dashboards-action.js", "dashboards-controls.js", "nightcheck-view.js"]) {
    vm.runInContext(read(f), ctx);
}
const DC = ctx.window.DashTile, N = ctx.window.NightCheckView;
check(!!(DC && DC.isContact && N), "the readers load");
const z2m = (name, o) => Object.assign({ id: 1, name, enabled: true, deviceTypeId: "z2mSensor", onState: false, states: { contact: true } }, o);
check(DC.isContact(z2m("Kitchen_Window")), "101: an underscore name is a window");
check(DC.isContact(z2m("Front Door")) && DC.isContact(z2m("Kitchen Window")), "101: the house's two z2mSensor contacts still count");
check(!DC.isContact(z2m("Back Door Leak")), "101: a leak sensor named door is not a contact");
check(!DC.isContact(z2m("Front Door Motion")) && !DC.isContact(z2m("Hall Door", { deviceTypeId: "z2mOccupancySensor" })),
      "101: a motion or occupancy sensor is not a contact");
check(!DC.isContact(z2m("Doorbell")) && !DC.isContact(z2m("Windowsill Temp")), "101: door and window only as words");
check(DC.isContact({ id: 2, name: "Back Door Leak", deviceTypeId: "z2mContactSensor", states: {} }), "101: a contact TYPE still wins");

// ── Night check ───────────────────────────────────────────────────────────
const sensor = (id, name, onState, o) => Object.assign({ id, name, enabled: true, errorState: "", class: "indigo.SensorDevice",
                                                       deviceTypeId: "zwOnOffSensorType", onState, states: { onOffState: onState } }, o);
const zwDoor = sensor(50, "Back Door", true);
const devs = [
    zwDoor,
    sensor(51, "Front Door Person", false, { deviceTypeId: "dahuaDetection" }),
    sensor(52, "Doorbell Pressed", false, { deviceTypeId: "dahuaDetection" }),
    sensor(53, "Hall Motion", false),
    sensor(54, "Garage Door Opener", false, { class: "indigo.RelayDevice", deviceTypeId: "shellyRelay" }),
    sensor(55, "Hall Door Remote", false, { deviceTypeId: "z2mButton" }),
    sensor(56, "Utility Window", false, { deviceTypeId: "esphomeBinarySensor" }),
];
const c = N.candidates(devs);
check(c.openings.map(d => d.id).join() === "50,56", "10: a Z-Wave and an ESPHome door or window sensor are counted, nothing else");
check(c.others.map(d => d.id).join() === "52,51,53", "10: other on/off sensors are offered in the chooser, not counted");
let r = N.check(devs, null);
check(r.verdict.level === "bad" && /Back Door is open/.test(r.verdict.title), "10: an open Z-Wave back door is never All shut");

for (const odd of [null, undefined, "banana"]) {
    const d = { id: 60, name: "Side Door", enabled: true, errorState: "", deviceTypeId: "z2mContactSensor", onState: odd, states: {} };
    const rd = N.readOpening(d);
    check(rd.key === "unknown" && rd.words === "no reading", `66: onState ${String(odd)} reads no reading`);
    const v = N.check([d], { openings: [60], locks: [], garages: [] }).verdict;
    check(v.level === "warn" && v.title !== "All shut", `66: onState ${String(odd)} never gives All shut`);
}

const gar = s => ({ id: 70, name: "Garage Door", enabled: true, errorState: "", deviceTypeId: "garageDoor", states: { doorState: s } });
const gm = N.readGarage(gar("moving"));
check(gm.key === "open" && gm.words === "moving", "92: a moving garage door says moving, still not shut");
check(N.check([gar("moving")], { openings: [], locks: [], garages: [70] }).verdict.title === "Garage Door is moving",
      "92: the verdict says moving");

const lk = (typ, st) => ({ id: 80, name: "Front Lock", enabled: true, errorState: "", deviceTypeId: typ, onState: null, states: st });
check(N.candidates([lk("doorlock", { lockState: "locked" })]).locks.length === 1, "93: a lower-case doorlock with a lockState is a lock");
check(N.candidates([lk("smartlock", { jammed: false })]).locks.length === 1, "93: smartlock with jammed is a lock");
check(N.candidates([lk("clock", { lockState: "locked" })]).locks.length === 0 &&
      N.candidates([lk("doorlock", {})]).locks.length === 0, "93: still never clock, and not a doorlock with no lock state");

const good = N.check([sensor(90, "Back Door", false)], null).verdict;
check(good.level === "good" && good.title === "All shut", "the fixture reads All shut while live");
const sv = N.staleVerdict(good, "5 minutes", "10:52pm", false);
check(sv.level === "warn" && sv.title === "Cannot tell: the readings have stopped" &&
      sv.sub === "No reading has come for 5 minutes. It last read all shut at 10:52pm.", "46: a stopped page withdraws All shut");
check(N.staleVerdict(good, "", "", true).sub === "The house cannot be reached. It last read all shut.", "46: out of reach says so");
check(!/;/.test(sv.sub), "46: no semicolons in the words");

// The page itself, run whole. It was drawn anew in 3.110.0, with Home's sentence in place of the verdict's card.
{
    const doors = [sensor(90, "Back Door", false), sensor(91, "Larder Door", true), sensor(92, "Freezer Alarm", false)];
    const night = async choice => {
        const at = { choice, save: 409 };
        const p = await openPage("nightcheck.html", { answer: what => (what === "nightCheck" ? at.choice : what === "saveNightCheck" ? at.save : 404) });
        await p.pass(3100);                  // the list of rooms does not come here, and is not waited for
        await p.readings(doors);
        return Object.assign(p, { at, title: () => p.text("#ans-title"), asks: () => p.asked.filter(a => a[0] === "nightCheck").length,
                                  sent: () => p.asked.filter(a => a[0] === "saveNightCheck").map(a => a[1].rev) });
    };
    const saved = rev => ({ ok: true, setup: { openings: [90], locks: [], garages: [] }, rev });
    let p = await night(saved(3));
    check(p.title() === "Everything is shut.", "46: the page says all is shut while live", p.title());
    await p.noAnswer(Object.assign(new Error("the last known states"), { fromCache: true }));
    check(p.title() === "Cannot tell: the readings have stopped.", "46: a cached list withdraws it at once", p.title());
    await p.readings(doors);
    await p.pass(36000);
    check(p.title() === "Cannot tell: the readings have stopped.", "46, 67: and so do readings that stop, by the page's own timer", p.title());
    await p.readings(doors);
    p.at.choice = saved(4);
    const before = p.asks();
    await p.press("#choose-open");
    check(p.asks() === before + 1, "49: the chooser reads the choice afresh", p.asks() - before);
    p.at.choice = saved(5);
    await p.press("#choose-save");
    check(p.asks() === before + 2 && /another screen changed the choice/.test(p.text("#choose-msg")), "49: a refusal reads the choice again", p.text("#choose-msg"));
    await p.press("#choose-cancel");
    await p.press("#choose-open");
    await p.press("#choose-save");
    check(p.sent().join() === "4,5", "49: so opening the list again works at once", p.sent());

    p = await night(503);
    await p.press("#choose-open");
    await p.press("#choose-save");
    check(!p.sent().length && /the saved choice has not been read yet/.test(p.text("#choose-msg")), "49: a save with no revision says the choice is not read yet", p.text("#choose-msg"));
    p = await night({ ok: true, setup: null, rev: 3, error: "nightCheck.openings must be a list" });
    check(p.text("#n-choice p") === "The saved choice could not be used (nightCheck.openings must be a list), so everything is counted for now. Choose again to put it right.",
          "96: a bad stored choice says everything is counted", p.text("#n-choice p"));
    p = await night({ ok: true, setup: null, rev: 3 });
    check(/this page recognises is counted/.test(p.text("#n-choice p")), "10: the note no longer claims every sensor", p.text("#n-choice p"));
    await p.press("#choose-open");
    check(p.text("#chooser summary") === "Other on/off sensors (1)", "10: and the others can be ticked", p.text("#chooser summary"));
}

// ── Battery plan ──────────────────────────────────────────────────────────
const pctx = { window: { INDIGO_CONFIG: { serverTz: "Europe/London" } }, console, Date, Math, JSON, Intl };
vm.createContext(pctx);
vm.runInContext(read("dashboards-ui.js"), pctx);
vm.runInContext(read("plan-view.js"), pctx);
const P = pctx.window.PlanView;
const LIVE = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "forward_plan_live.json"), "utf8"));
const MADE = Date.parse(LIVE.madeAt);
const nullNow = JSON.parse(JSON.stringify(LIVE));
nullNow.slots[0].socStartPct = null;
check(/aria-label="The battery level through the plan: — now/.test(P.chart(nullNow, MADE)), "94: a missing battery level is a dash, never 0%");
const gap = JSON.parse(JSON.stringify(LIVE));
gap.slots[2].socEndPct = null;
const svg = P.chart(gap, MADE, {});
check((svg.match(/<polyline class="soc"/g) || []).length === 2, "94: a missing level leaves a gap in the line");
check(!/lowest 0%/.test(svg), "94: the gap is never the lowest point");
const later = MADE + 3 * 3600000;
check(/may have stopped planning/.test(P.verdict(LIVE, later).text), "48: a plan drawn again after a failure ages");

// 47, 48 and 67 on the page itself, run whole since its new look.
{
    const p = await openPlan("plan.html", { now: "2026-12-10 09:48" }, { fails: { plan: DOWN } });
    await p.pass(1500);
    check(/SigenEnergyManager is not answering/.test(p.note()), "47: a plan that cannot be had says why");
    p.h.fails = {}; await p.pass(35000);
    check(p.note() === "" && p.all("#steps li").length === 5, "47: and the words go when it comes");
    p.h.fails = { live: DOWN, plan: DOWN }; await p.pass(20 * 60000);
    check(/made 21 minutes ago/.test(p.note()) && /could not be asked for again/.test(p.note()), "48: the last plan is drawn again against the clock");
    check(p.live.filter(l => l[1] && l[1].at).pop()[1].stale === true, "67: and the frame is told that the page is out of date");
}

// ── Timeline ──────────────────────────────────────────────────────────────
// 91's file is read in test_timeline_compare.mjs: every file heads its first column with whose clock it is.
{
    const p = await openHistory({ view: "chart", search: "device=7&state=setpointheat" });
    await p.press(".c-add"); await p.set("#c-xdev0", "Hall Lamp"); await p.press(".c-add");
    await p.set("#c-xdev1", "Loft");
    check(p.charts().length === 2 && p.charts()[0].marks.map(m => m.name).join() === "Hall Radiator, set to,Loft, temperature" && p.charts()[1].y.say(1) === "on",
          "95: each scale is that of its own readings, whichever place they were added in");
}

done();
