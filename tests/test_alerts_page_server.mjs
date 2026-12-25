// Filename:    test_alerts_page_server.mjs
// Description: alerts.html edits the rules in the PLUGIN (3.47.0), not in
//              this browser. Runs the shipped page over a stand-in for the
//              plugin that keeps what it is sent: the rules, channel states and
//              recent firings come from alertRules; adding, pausing and the
//              alerts-active switch go to saveAlertRules with the rev it was
//              handed; a page that is out of date reloads; a browser still
//              holding pre-3.47.0 rules is OFFERED the move (never done
//              silently), and its localStorage is cleared only after the
//              plugin took them; the test button reports each channel. The
//              pickers ask Indigo for the chosen device again, and typing not
//              saved yet outlives a reading. 2.0: the same checks over the page
//              of the new look, whose words are in test_alerts_page.mjs.
// Author:      CliveS & Claude; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_alerts_page_server.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES } from "./lib/home.mjs";
import { AT, S, open, settle, failed, words } from "./lib/alerts_house.mjs";

const HTML = fs.readFileSync(path.join(PAGES, "alerts.html"), "utf8");
const HALL = { id: 5, name: "Hall", states: {} }, SHED = { id: 6, name: "Shed", states: { temperature: -5 } };

function view(over) {
    return Object.assign({
        ok: true, rev: 2, max: 100, active: true, defaultEmail: "", emailSource: "none",
        channels: { pushover: { ready: false, status: "plugin not running" },
                    email: { ready: true, status: "ready", source: "settings" } },
        defaultChannels: ["email", "browser"], rules: [], firings: [], seq: 5, now: S,
    }, over || {});
}
/* The page over `server(name, body)`, which answers or throws. */
async function page({ server, store = {}, extra = {}, api = {} }) {
    const said = name => q => { try { return server(name, q); } catch (e) { return e; } };
    const p = await open("alerts.html", { at: AT, store, extra, api: Object.assign({ getDevices: async () => [HALL, SHED], getVariables: async () => [{ id: 9, name: "Mode" }] }, api),
        answers: { alertRules: said("alertRules"), saveAlertRules: said("saveAlertRules"), sendTestAlert: said("sendTestAlert"), logErrors: failed("HTTP 503", 503) } });
    await p.poll();
    const press = async id => { await p.el(id).click(); await settle(); }, pick = async (id, v) => { p.el(id).value = v; await p.el(id).fire("change"); await settle(); };
    return Object.assign(p, { press, pick, rows: () => p.all("#rules [data-rule]"), at: id => words(p.el(id)) });
}

// ── the plugin's view is painted ──
{
    const v = view({ rules: [
        { kind: "device", id: 5, cond: "on", name: "Hall", enabled: true, channels: ["email", "browser"], target: "ok", now: "on" },
        { kind: "device", id: 77, cond: "off", name: "Gone", enabled: true, channels: ["email"], target: "missing", now: "deleted in Indigo" }],
        firings: [{ seq: 5, t: S, text: "Hall turned on", channels: ["email", "browser"], delivered: ["email"], failed: [], pending: false }] });
    const p = await page({ server: name => (name === "alertRules" ? v : null) });
    check("it asks the plugin for everything", p.sent.some(([n, b]) => n === "alertRules" && !("firingsSince" in b)));
    checkEq("Pushover's state is shown, and email's too", [p.at("pushover-state"), p.at("email-state")], ["The Pushover plugin is not running.", "Ready."]);
    check("a rule row per rule", p.rows().length === 2);
    check("a deleted target says so", /deleted in Indigo.*Nothing to watch/.test(words(p.rows()[1])));
    checkEq("each rule has a tick per channel", p.rows()[0].querySelectorAll("input").map(i => [i.dataset.ch, i.checked]), [["pushover", false], ["email", true], ["browser", true]]);
    checkEq("the recent firings are the plugin's", p.all("#log li").map(li => words(li)), ["6:33pm Hall turned on Sent by email."]);
    checkEq("the Add form starts with the plugin's default channels", ["pushover", "email", "browser"].map(c => !!p.el("add-" + c).checked), [false, true, true]);
    check("nothing to move: the offer is hidden", p.el("migrate-card").hidden === true);
    check("nothing is written to this browser's storage for the rules", !("dash_alerts" in p.store));
}

// ── edits go to the plugin with the rev ──
{
    let current = view({ rules: [{ kind: "device", id: 5, cond: "on", name: "Hall", enabled: true, channels: ["email"], target: "ok", now: "off" }] });
    const saves = [];
    const p = await page({ server: (name, body) => {
        if (name === "alertRules") return current;
        saves.push(body);
        if (body.rev !== current.rev) throw failed("the rules were changed somewhere else", 409, { body: { reason: "stale" } });
        return (current = view(Object.assign({}, current, { rev: current.rev + 1, rules: (body.rules || current.rules).map(r => Object.assign({ target: "ok", now: "off" }, r)),
            active: body.active === undefined ? current.active : body.active })));
    } });
    await p.pick("entity", "6"); await p.pick("cond", "off");
    p.el("add-to").value = "shed@example.com";
    await p.press("add-btn");
    const add = saves[0];
    check("Add sends the whole list with the rev it was given", add && add.rev === 2 && add.rules.length === 2);
    checkEq("the new rule carries its channels, address and own: false", add && add.rules[1],
            { kind: "device", id: 6, cond: "off", name: "Shed", enabled: true, channels: ["email", "browser"], email: "shed@example.com", own: false });
    checkEq("the page shows the saved list, and the address box is empty for the next", [p.rows().length, p.el("add-to").value], [2, ""]);
    await p.press("master");
    check("the alerts-active switch is saved in the plugin", saves[1] && saves[1].active === false && saves[1].rev === 3);
    // Another tab saved meanwhile: this page's rev is old.
    current = view(Object.assign({}, current, { rev: 9 }));
    const asks = () => p.sent.filter(([n, b]) => n === "alertRules" && !("firingsSince" in b)).length, had = asks();
    await p.press("master");
    check("a save from an out-of-date page is refused and the page reads the list again", /changed somewhere else/.test(p.at("rules-msg")) && asks() === had + 1);
    await p.press("master");
    checkEq("so that the next one is taken", saves[saves.length - 1].rev, 9);
}

// ── moving a browser's old rules: offered, then cleared only on success ──
{
    const store = { dash_alerts: JSON.stringify({ active: true, rules: [
        { kind: "device", id: 5, name: "Hall", cond: "on", enabled: true }, { kind: "variable", id: 9, name: "Mode", cond: "change", enabled: true }] }) };
    let fail = true;
    const posted = [];
    const p = await page({ store, server: (name, body) => {
        if (name === "alertRules") return view();
        posted.push(body);
        if (fail) throw failed("the plugin already has 1 rule, so nothing was moved", 409, { body: { reason: "not_empty" } });
        return view({ rev: 3, rules: body.rules.map(r => Object.assign({ channels: ["email", "browser"], target: "ok", now: "" }, r)) });
    } });
    check("the move is offered, not done", p.el("migrate-card").hidden === false && posted.length === 0);
    checkEq("the offer counts the rules", p.el("migrate-btn").textContent, "Move these 2 rules to the plugin");
    await p.press("migrate-btn");
    check("the move is sent as a migration with no channels (the plugin picks)", posted[0] && posted[0].migrate === true && posted[0].rules.length === 2 && posted[0].rules.every(r => !r.channels));
    check("a refused move leaves this browser's rules alone", "dash_alerts" in p.store);
    checkEq("and says why", p.at("migrate-msg"), "Nothing was moved: the plugin already has 1 rule, so nothing was moved.");
    fail = false;
    await p.press("migrate-btn");
    check("a successful move clears them from this browser", !("dash_alerts" in p.store));
    check("and the page now shows the plugin's copy", p.rows().length === 2 && p.el("migrate-card").hidden);
}

// ── Send a test reports each channel ──
{
    const p = await page({ server: name => (name === "alertRules" ? view() : { ok: true, text: "Test from Dashboards", results: {
        pushover: { ok: false, reason: "Pushover plugin not running" }, email: { ok: true, reason: "sent" }, browser: { ok: true, reason: "raised by the open pages" } } }) });
    checkEq("the test ticks start on the ready channels and the browser", ["pushover", "email", "browser"].map(c => !!p.el("test-" + c).checked), [false, true, true]);
    p.el("test-pushover").checked = true;
    await p.press("test-btn");
    const sent = p.sent.find(s => s[0] === "sendTestAlert")[1];
    check("the test names its channels and a nonce", JSON.stringify(sent.channels) === '["pushover","email","browser"]' && /^[a-z0-9]{8,}$/.test(sent.nonce));
    checkEq("each channel's result is shown, and on plain http the browser line says why it was not", p.at("test-result"),
            "Pushover: failed (Pushover plugin not running). Email: sent. Browser: not shown here (needs an https address).");
    check("the https explanation is still on the page", p.el("perm-why").hidden === false && /starting https:\/\//.test(p.at("perm-state")) && /notifications-and-install-need-https/.test(p.el("perm-why").getAttribute("href")));
}
check("no copy says the rules live in this browser only", !/live in this browser only/.test(HTML));

// ── 3.78.0: a number rule with a wait, hours, priority and sound ──
{
    const freezer = { kind: "device", id: 6, cond: "above", name: "Shed", enabled: true, channels: ["pushover"], state: "temperature", limit: -12, hold: 10, priority: 1, sound: "siren", own: false,
                      hours: { mode: "only", from: "22:00", to: "07:00" }, target: "ok", now: "-5", episode: { on: true, since: 1000, done: false, owed: false } };
    const saves = [];
    let current = view({ rules: [freezer], sounds: ["vibrate", "siren", "none"] });
    const p = await page({ api: { getDevices: async () => [Object.assign({}, HALL, { states: { humidity: 55 } }), SHED] }, server: (name, body) => {
        if (name === "alertRules") return current;
        saves.push(body);
        return (current = view(Object.assign({}, current, { rev: current.rev + 1, rules: body.rules.map(r => Object.assign({ target: "ok", now: "1" }, r)) })));
    } });
    const row = words(p.rows()[0]);
    check("the rule list says what the rule waits for", row.includes("When its temperature goes above -12, for 10 minutes, only between 10pm and 7am. By Pushover (high priority, siren sound)."), row);
    check("and what it has seen", row.includes("True since") && row.includes("if it holds"), row);
    check("the sound choices come from the plugin", p.el("sound").options.some(o => o.value === "siren"));
    check("nothing saved just for painting", saves.length === 0);
    await p.pick("entity", "5"); await p.pick("cond", "below"); await p.pick("state", "humidity");
    for (const [id, v] of [["limit", " 40.5 "], ["hold", "5"], ["hours-from", "23:00"], ["hours-to", "06:30"], ["priority", "-1"], ["sound", "none"]]) p.el(id).value = v;
    await p.pick("hours-mode", "not");
    await p.press("add-btn");
    checkEq("the new number rule carries all its settings", saves[0] && saves[0].rules[1],
            { kind: "device", id: 5, cond: "below", name: "Hall", enabled: true, channels: ["email", "browser"], own: false, state: "humidity", limit: 40.5, hold: 5, priority: -1, sound: "none", hours: { mode: "not", from: "23:00", to: "06:30" } });
    const back = saves[0].rules[0];
    check("the first rule went back with its limit, wait and hours", back.limit === -12 && back.hold === 10 && back.hours.from === "22:00" && back.sound === "siren" && !("episode" in back));
    await p.pick("cond", "above"); p.el("limit").value = "warm";
    await p.press("add-btn");
    check("a limit that is not a number is refused", saves.length === 1 && /as a number/.test(p.at("add-msg")));
    p.el("limit").value = "3"; p.el("hours-from").value = "07:00"; p.el("hours-to").value = "07:00";
    await p.press("add-btn");
    check("hours with the same start and end are refused", saves.length === 1 && /two different times/.test(p.at("add-msg")));
}

// ── the review of 16-12-2026, and where a recording's link opens (3.96.0) ──
{
    let current = view({ recordings: true, linkBase: "", linkBaseNow: "http://192.0.2.20:8176" }), fresh = { sensorValue: 20, humidity: 60, temperature: 21, co2: 400 };
    const saves = [];
    const p = await page({ api: { getDevices: async () => [{ id: 5, name: "Hall", states: { sensorValue: 20, humidity: 55, temperature: 19 } }], getVariables: async () => [],
        getDevice: async id => { if (!fresh) throw new Error("offline"); return { id, states: fresh }; } }, server: (name, body) => {
        if (name === "alertRules") return current;
        saves.push(body);
        return (current = view(Object.assign({}, current, body, { rev: current.rev + 1 })));
    } });
    await p.pick("cond", "above");
    const opts = () => p.el("state").options.map(o => o.textContent);
    checkEq("the picker asks Indigo for the device again: its now is today's, and a reading that has only just started is offered", opts(),
            ["its main reading (now 20)", "co2 (now 400)", "humidity (now 60)", "temperature (now 21)"]);
    p.el("state").value = "temperature";
    await p.pick("hours-mode", "only");
    checkEq("choosing hours keeps the chosen reading", p.el("state").value, "temperature");
    await p.pick("cond", "below");
    checkEq("so does another condition", p.el("state").value, "temperature");
    fresh = null;
    await p.pick("entity", "5");
    check("a device that cannot be read again shows no stale now", !/\(now /.test(opts().join()), opts().join());
    checkEq("and keeps the choice", p.el("state").value, "temperature");

    const type = async (id, v) => { p.el(id).value = v; await p.el(id).fire("input"); };
    await p.press("link-here");
    checkEq("Use this device's address fills in this page's own, and saves nothing", [p.el("link-base").value, saves.length], ["http://192.0.2.10:8176", 0]);
    await type("link-base", "https://house.example:8176");
    await p.press("master");
    checkEq("a reading keeps the typed link address", p.el("link-base").value, "https://house.example:8176");
    await type("default-email", "me@example.com");
    await p.press("master");
    checkEq("and the typed email address", p.el("default-email").value, "me@example.com");
    await p.press("link-save");
    checkEq("Save sends what was typed", saves[saves.length - 1].linkBase, "https://house.example:8176");
    current = view(Object.assign({}, current, { linkBase: "https://other.example" }));
    p.doc.activeElement = null;
    await p.poll();
    checkEq("once saved, the box follows the plugin again", p.el("link-base").value, "https://other.example");
}
{
    // two readings that share a name are told apart
    const p = await page({ api: { getDevices: async () => [{ id: 5, name: "Hall", states: { humidity: 1, humidityInput1: 2 } }], getDevice: async () => ({ states: { humidity: 1, humidityInput1: 2 } }) }, server: () => view() });
    await p.pick("cond", "above");
    checkEq("two readings of one name", p.el("state").options.map(o => o.textContent), ["humidity (now 1)", "humidity, humidityInput1 (now 2)"]);
}
check("the page says what the thirty seconds do", /waits 30 seconds between alerts/.test(HTML) && /tells you when they are over, as long as the number is still past the limit/.test(HTML));

done();
