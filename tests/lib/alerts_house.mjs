// Filename:    tests/lib/alerts_house.mjs
// Description: A made-up house for the tests of the Alerts and Automation
//              pages, and every control of the two, each as a short list of
//              presses. fixtures/alerts_sent.json holds what the pages of
//              3.113.0, before they were built anew, sent for each: the names
//              of the controls below work on both, so the pages of today can
//              be held to the same words. test_alerts_page.mjs and
//              test_automation_page.mjs do that.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
import { open, settle, failed } from "./syspage.mjs";

export { open, settle, failed, words } from "./syspage.mjs";
export const AT = Date.UTC(2026, 11, 22, 18, 33);            // a Tuesday, 6:33pm in the house
export const S = AT / 1000;

export const DEVICES = [
    { id: 5, name: "Shed Door", onState: true, states: { onOffState: true } },
    { id: 6, name: "Greenhouse Sensor", states: { sensorValue: 12.5, temperatureInput1: 12.5, humidityInput1: 60, "temperatureInput1.ui": "12.5" } },
    { id: 8, name: "Side Gate Lock", onState: true, deviceTypeId: "doorLock", states: { onOffState: true, lockState: "locked" } },
    { id: 9, name: "Attic Fan", onState: false, states: { onOffState: false } }];
export const VARIABLES = [{ id: 31, name: "boost_left", value: "15" }, { id: 32, name: "house_mode", value: "home" }];

export const rule = more => Object.assign({ kind: "device", id: 5, cond: "on", name: "Shed Door", enabled: true, channels: ["pushover"], own: false, target: "ok", now: "OFF", targetName: "Shed Door" }, more);
export const SHED = rule({ hold: 7 });                       // 7 minutes: a wait the form has no word for
export const HOT = rule({ id: 6, cond: "above", name: "Greenhouse Sensor", limit: 30, state: "temperatureInput1", hours: { mode: "only", from: "07:00", to: "22:00" }, priority: 1, sound: "siren",
                          email: "shed@example.com", channels: ["pushover", "email", "browser"], now: "12.5", targetName: "Greenhouse Sensor" });
export const BOOST = { kind: "variable", id: 31, cond: "change", name: "boost_left", enabled: true, channels: ["browser"], target: "ok", now: "15", targetName: "boost_left" };
export const FAN = rule({ id: 9, name: "Somebody left the attic fan on", own: true, enabled: false, targetName: "Attic Fan" });
export const RULES = [SHED, HOT, BOOST, FAN];

export const firing = (seq, back, text, more) => Object.assign({ seq, t: S - back, text, name: text.replace(/ turned (on|off)\b.*$/, ""), kind: "device", id: 5, cond: "on", channels: ["pushover"], delivered: ["pushover"], failed: [], pending: false }, more);
export const view = more => Object.assign({ ok: true, rev: 41, max: 100, active: true, defaultEmail: "me@example.com", emailSource: "settings", recordings: true, linkBase: "", linkBaseNow: "http://192.0.2.10:8176",
    channels: { pushover: { ready: true, status: "ready" }, email: { ready: true, status: "ready", source: "settings" } }, defaultChannels: ["pushover", "browser"],
    sounds: ["vibrate", "none", "pushover", "siren"], holdMax: 1440, limitMax: 1e9, seq: 3, now: S, browserWindow: 600,
    rules: RULES, firings: [firing(3, 6660, "Shed Door turned on")] }, more);
export const row = more => Object.assign({ source: "Web Server", message: "client connection failed", level: "error", count: 1, muted: false, recovered: false, explained: false, reason: "", accepted: false,
    first: "2026-12-22 12:30:00", last: "2026-12-22 12:32:00" }, more);
/* What the hourly watch wrote, as many seconds ago as `ago`. The figures are its own: an accepted error is still in them. */
export const log = (rows = [], ago = 600, more) => {
    const n = level => rows.filter(r => (r.level === "error") === (level === "error") && !r.muted && !r.recovered && !r.explained).length;
    const at = new Date((S - ago) * 1000).toISOString();     // winter: the house's clock is Greenwich's
    return Object.assign({ ok: true, now: S, lastRun: at.slice(0, 19).replace("T", " "), feed: { generatedLocal: at.slice(0, 19).replace("T", " "), _writeTs: S - ago, errors: n("error"), warnings: n("warn"), rows } }, more);
};

/* One press or one choice. A switch of today was a tick then, and Pause and
   Resume were buttons, so each is found by what it does. */
async function step(p, what) {
    const [op, id, value] = what, el = p.el(id);
    if (op === "type") { el.value = value; await el.fire("input"); }
    else if (op === "pick") { el.value = value; await el.fire("change"); }
    else if (op === "tick") { el.checked = value; await el.fire("change"); }
    else if (op === "press") await el.click();
    else if (op === "master") { if (el.tagName === "INPUT") { el.checked = value; await el.fire("change"); } else await el.click(); }
    else if (op === "way") { const t = p.all(`#rules input[data-ch="${value}"]`)[id]; t.checked = !t.checked; await t.fire("change"); }
    else if (op === "watch") await (p.all("#rules [data-watch]")[id] || p.all("#rules button").filter(b => /^(Pause|Resume) the rule/.test(b.getAttribute("aria-label") || ""))[id]).click();
    else if (op === "delete") await p.all("#rules button").filter(b => /^Delete the rule for/.test(b.getAttribute("aria-label") || ""))[id].click();
    else throw new Error("no such step: " + op);
    await settle();
}

/* Name, presses, and what the house says first where it is not view(). */
export const ALERTS = [
    ["alerts off", [["master", "master", false]]],
    ["alerts on", [["master", "master", true]], { active: false }],
    ["the email address", [["type", "default-email", "  shed@example.com "], ["press", "email-save"]]],
    ["the address for recordings", [["type", "link-base", " https://house.example:8176 "], ["press", "link-save"]]],
    ["this device's address", [["press", "link-here"], ["press", "link-save"]]],
    ["add: turns on, as the form stands", [["pick", "entity", "8"], ["press", "add-btn"]]],
    ["add: turns off for ten minutes", [["pick", "entity", "8"], ["pick", "cond", "off"], ["pick", "hold", "10"], ["press", "add-btn"]]],
    ["add: a device that changes", [["pick", "entity", "8"], ["pick", "cond", "change"], ["tick", "add-email", true], ["press", "add-btn"]]],
    ["add: everything a rule can have", [["pick", "entity", "6"], ["pick", "cond", "below"], ["pick", "state", "humidityInput1"], ["type", "limit", "-3.5"], ["pick", "hold", "240"], ["pick", "hours-mode", "not"], ["type", "hours-from", "23:15"],
        ["type", "hours-to", "06:30"], ["pick", "priority", "-1"], ["pick", "sound", "siren"], ["tick", "add-pushover", false], ["tick", "add-email", true], ["type", "add-to", " shed@example.com "], ["press", "add-btn"]]],
    ["add: a variable that changes", [["pick", "kind", "variable"], ["pick", "entity", "32"], ["press", "add-btn"]]],
    ["add: a variable past a limit", [["pick", "kind", "variable"], ["pick", "entity", "31"], ["pick", "cond", "above"], ["type", "limit", "20"], ["pick", "priority", "1"], ["press", "add-btn"]]],
    ["a way ticked", [["way", 0, "email"]]],
    ["a way unticked", [["way", 1, "email"]]],
    ["pause", [["watch", 0]]],
    ["pause the one with everything", [["watch", 1]]],
    ["resume", [["watch", 3]]],
    ["delete", [["delete", 1]]],
    ["a test", [["tick", "test-pushover", true], ["tick", "test-email", false], ["tick", "test-browser", true], ["press", "test-btn"]]],
    ["refused: no limit", [["pick", "entity", "6"], ["pick", "cond", "above"], ["type", "limit", "warm"], ["press", "add-btn"]]],
    ["refused: no number to watch", [["pick", "entity", "5"], ["pick", "cond", "above"], ["type", "limit", "3"], ["press", "add-btn"]]],
    ["refused: the same two times", [["pick", "entity", "9"], ["pick", "hours-mode", "only"], ["type", "hours-to", "22:00"], ["press", "add-btn"]]],
    ["refused: a rule there is", [["pick", "entity", "9"], ["press", "add-btn"]], { rules: [rule({ id: 9, name: "Attic Fan" })] }],
    ["refused: too many rules", [["pick", "entity", "8"], ["press", "add-btn"]], { max: 4 }],
    ["refused: no way to tell", [["pick", "entity", "8"], ["tick", "add-pushover", false], ["tick", "add-email", false], ["tick", "add-browser", false], ["press", "add-btn"]]],
    ["refused: the last way", [["way", 0, "pushover"]]],
    ["refused: a test by nothing", [["tick", "test-pushover", false], ["tick", "test-email", false], ["tick", "test-browser", false], ["press", "test-btn"]]],
];
/* The rules a browser kept before the plugin did. */
export const LEFT = { rules: [{ kind: "device", id: 5, cond: "on", name: "Shed Door" }, { kind: "variable", id: 31, name: "boost_left", enabled: false }, { kind: "device", id: 6, cond: "sideways" }], active: false };

export const alertsPage = (more = {}, o = {}) => open("alerts.html", Object.assign({ at: AT, api: { getDevices: async () => DEVICES, getVariables: async () => VARIABLES },
    answers: Object.assign({ alertRules: view(more), saveAlertRules: view(more), sendTestAlert: { ok: true, text: "Test", results: { pushover: { ok: true } } }, logErrors: log() }, o.answers) }, o.page));

/* What one case sends, the test's one-time number apart. */
export async function sentBy([, steps, more], o = {}) {
    const p = await alertsPage(more, o);
    await p.poll();
    const from = p.sent.length;
    for (const s of steps) await step(p, s);
    return { p, sent: p.sent.slice(from).map(([name, body]) => [name, body.nonce ? Object.assign({}, body, { nonce: "once" }) : body]).filter(([name]) => name !== "alertRules"), asked: p.asked.slice() };
}

/* ── Automation ── */
export const LISTS = more => Object.assign({ ok: true, pin: false, hidden: 0, unread: 0,
    variables: [{ id: 1, name: "light_on_time", folder: "Hall", value: String(S - 76000) + ".25", description: "" }, { id: 2, name: "boost_left", folder: "", value: "15", description: "Minutes", readOnly: true }],
    schedules: [{ id: 11, name: "Morning lights", folder: "Hall", enabled: true, when: "Every day at 7am.", next: "2026-12-23T07:00:00", description: "" },
                { id: 12, name: "Shed lamp", folder: "Hall", enabled: false, when: "On a repeating timer.", next: null, description: "" },
                { id: 13, name: "Once only", folder: "", enabled: true, when: "On 24 December at 9am.", next: "2026-12-24T09:00:00", description: "", autoDelete: true }],
    triggers: [{ id: 21, name: "Porch lamp", folder: "Porch", enabled: true, when: "When Porch Door turns on.", description: "" },
               { id: 22, name: "Old bell", folder: "Porch", enabled: false, when: "When Bell turns on.", description: "" }] }, more);
/* Kind, what to press, the row, and whether the house has a control PIN. */
export const PRESSES = [["schedules", "run", 11], ["schedules", "off", 11], ["schedules", "on", 12], ["schedules", "run", 13], ["triggers", "run", 21], ["triggers", "off", 21], ["triggers", "on", 22], ["triggers", "run", 21, true]];
export async function pressed([kind, op, id, pin]) {
    const p = await open("automation.html", { at: AT, search: "?show=" + kind, answers: { automationLists: LISTS({ pin: !!pin }), automationControl: { ok: true, enabled: op !== "off" } }, extra: { prompt: () => "0000" } });
    await p.poll();
    await p.one(`button[data-op="${op}"][data-id="${id}"]`).click();
    await settle();
    return { p, sent: p.sent, asked: p.asked };
}
