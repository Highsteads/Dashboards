// Filename:    test_alerts_page.mjs
// Description: The Alerts page of 3.115.0, run whole over a made-up house.
//              Every control sends what the page of 3.113.0 sent, to the
//              letter (fixtures/alerts_sent.json, recorded from that page).
//              The rules stand before any form or paragraph, and a way that
//              cannot send is in the sentence at the top. An open fold, typed
//              text and the keyboard's place outlive a reading and a save that
//              failed. A refused rule says why inside the form. A guest gets a
//              sentence and asks nothing. The log's block for every state.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_alerts_page.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES } from "./lib/home.mjs";
import { ALERTS, LEFT, RULES, SHED, HOT, BOOST, FAN, DEVICES, VARIABLES, S, AT, open, settle, failed, words, rule, firing, view, row, log, sentBy, alertsPage } from "./lib/alerts_house.mjs";

const WAS = JSON.parse(fs.readFileSync(new URL("./fixtures/alerts_sent.json", import.meta.url), "utf8")).alerts;
const SRC = fs.readFileSync(path.join(PAGES, "alerts.html"), "utf8");
const saves = p => p.sent.filter(s => s[0] === "saveAlertRules").map(s => s[1]);
const sw = (p, i = 0) => p.all("#rules [data-watch]")[i];
const text = (p, id) => words(p.el(id));

console.log("what each control sends is what it sent before");
for (const c of ALERTS) {
    const { sent, asked } = await sentBy(c);
    check(c[0], JSON.stringify(sent) === JSON.stringify(WAS[c[0]].sent) && JSON.stringify(asked) === JSON.stringify(WAS[c[0]].asked), JSON.stringify(sent));
}
{
    const p = await alertsPage({ rules: [] }, { page: { store: { dash_alerts: JSON.stringify(LEFT) } } });
    await p.poll();
    const from = p.sent.length;
    await p.el("migrate-btn").click(); await settle();
    checkEq("old rules moved, and cleared here only then", [p.sent.slice(from), Object.keys(p.store)], [WAS["old rules moved"].sent, WAS["old rules moved"].kept]);
    checkEq("and it says so by the rules", text(p, "rules-msg"), WAS["old rules moved"].said[0]);
    let watch;
    const q = await alertsPage({}, { page: { before: w => { w.DashAlerts.watch = o => { watch = o; return { stop() {}, poll() {} }; }; } } });
    await q.poll();
    checkEq("what is read", q.sent, WAS["what is read"]);
    check("the watcher asks whatever the other tabs do", watch.alwaysPoll === true);
    const asks = q.sent.length;
    watch.onFirings({ seq: 3 }); watch.onFirings({ seq: 4 }); await settle();
    checkEq("only a new alert reads the list again", q.sent.slice(asks), [["alertRules", {}]]);
}
{
    const cam = { pushCameras: [{ host: "192.0.2.5", name: "Drive" }], defaultChannels: ["pushover", "browser"] };
    const p = await alertsPage(cam); await p.poll();
    checkEq("the camera choice shows at once, whichever answer came first", p.el("push-camera-field").hidden, false);
    check("with a camera and no recordings the address for its links can be set", !(await (async () => { const n = await alertsPage(Object.assign({ recordings: false }, cam)); await n.poll(); return n; })()).el("link-block").hidden);
    const a = await alertsPage(cam); await a.poll();
    for (const [id, v] of [["entity", "8"], ["push-camera", "192.0.2.5"]]) { a.el(id).value = v; await a.el(id).fire("change"); }
    await a.el("add-btn").click(); await settle();
    checkEq("a rule is added with its camera", saves(a).at(-1).rules.at(-1).pushCamera, "192.0.2.5");
    // Pushover unticked on a rule with a camera: 3.121.0 sent what the plugin refused.
    const r = Object.assign({}, RULES[0], { kind: "device", cond: "on", channels: ["pushover", "browser"], pushCamera: "192.0.2.5" });
    const q = await alertsPage(Object.assign({}, cam, { rules: [r] })); await q.poll();
    const tick = q.all('#rules input[data-ch="pushover"]')[0];
    tick.checked = false; await tick.fire("change"); await settle();
    const sent = saves(q).at(-1);
    checkEq("Pushover comes off and the camera is kept", sent && [sent.rules[0].channels, sent.rules[0].pushCamera], [["browser"], "192.0.2.5"]);
}
console.log("\na rule's camera is changed where the rule is");
{
    const CAMS = { pushCameras: [{ host: "192.0.2.5", name: "Drive" }, { host: "192.0.2.6", name: "Garden" }] };
    const GATE = rule({ name: "Gate Person", targetName: "Gate Person", channels: ["pushover", "browser"], priority: 1, pushCamera: "192.0.2.5" });
    const pick = (p, i = 0) => p.all("#rules select[data-camera]")[i], offered = s => s.options.map(o => [o.value, o.textContent]);
    const choose = async (p, v, i = 0) => { const s = pick(p, i); s.value = v; await s.fire("change"); await settle(); };
    const p = await alertsPage(Object.assign({ rules: [GATE, BOOST] }, CAMS)); await p.poll();
    checkEq("it stands at the camera the rule has, with the others and None", [pick(p).value, offered(pick(p))], ["192.0.2.5", [["", "None"], ["192.0.2.5", "Drive"], ["192.0.2.6", "Garden"]]]);
    checkEq("under the words the form has, and named for its rule", [words(pick(p).parentNode.children[0]), pick(p).getAttribute("aria-label")], ["Snapshot and live link in Pushover", "Snapshot and live link in Pushover, for Gate Person"]);
    await choose(p, "192.0.2.6");
    const bare = r => { const o = Object.assign({}, r); ["target", "now", "targetName"].forEach(k => delete o[k]); return o; };
    checkEq("another camera: that alone is changed, by its rule", [saves(p).length, saves(p)[0].rev, saves(p)[0].rules], [1, 41, [Object.assign(bare(GATE), { pushCamera: "192.0.2.6" }), bare(BOOST)]]);
    await choose(p, "");
    checkEq("None takes it off", [saves(p).length, "pushCamera" in saves(p)[1].rules[0], saves(p)[1].rules[0].channels], [2, false, ["pushover", "browser"]]);
    const plain = await alertsPage(Object.assign({ rules: [Object.assign({}, GATE, { pushCamera: undefined })] }, CAMS)); await plain.poll();
    checkEq("a rule without one stands at None", pick(plain).value, "");
    await choose(plain, "192.0.2.5");
    checkEq("and is given one with no need to delete it", saves(plain)[0].rules[0].pushCamera, "192.0.2.5");

    const no = async (why, r, more) => { const q = await alertsPage(Object.assign({ rules: [r] }, CAMS, more)); await q.poll(); check("no camera to choose " + why, !pick(q)); };
    await no("on a rule for turns off", Object.assign({}, GATE, { cond: "off", pushCamera: undefined }));
    await no("on one that waits", Object.assign({}, GATE, { hold: 5, pushCamera: undefined }));
    await no("on one with hours", Object.assign({}, GATE, { hours: { mode: "only", from: "07:00", to: "22:00" }, pushCamera: undefined }));
    await no("on a variable", BOOST);
    await no("while Pushover is unticked", Object.assign({}, GATE, { channels: ["browser"] }));
    await no("in a house with no cameras", Object.assign({}, GATE, { pushCamera: undefined }), { pushCameras: [] });
    await no("from a plugin that names none", Object.assign({}, GATE, { pushCamera: undefined }), { pushCameras: undefined });
    const old = await alertsPage(Object.assign({}, CAMS, { rules: [Object.assign({}, GATE, { pushCamera: "192.0.2.99" })] })); await old.poll();
    checkEq("a camera since taken out of Dashboards is said to be, and is still the choice", [pick(old).value, offered(pick(old)).at(-1)], ["192.0.2.99", ["192.0.2.99", "A camera no longer in Dashboards"]]);
    const evil = await alertsPage({ pushCameras: [{ host: "192.0.2.5", name: "<b>Drive</b>" }], rules: [GATE] }); await evil.poll();
    check("a camera's name is never markup", !evil.one("#rules b"));
}
{
    const CAMS = { pushCameras: [{ host: "192.0.2.5", name: "Drive" }, { host: "192.0.2.6", name: "Garden" }, { host: "192.0.2.7", name: "Yard" }] };
    const at = host => Object.assign({}, CAMS, { rules: [rule({ name: "Gate Person", targetName: "Gate Person", pushCamera: host }), FAN] });
    const out = []; let p = await alertsPage(at("192.0.2.5")); await p.poll();
    const real = p.win.DashUI.message, pick = () => p.all("#rules select[data-camera]")[0];
    p.win.DashUI.message = (name, q) => (name === "saveAlertRules" ? (p.sent.push([name, q]), new Promise((yes, no) => out.push({ yes, no }))) : real(name, q));
    const choose = async v => { pick().focus(); pick().value = v; await pick().fire("change"); await settle(); };
    await choose("192.0.2.6");
    checkEq("red, and standing at what was chosen, until the plugin answers", [pick().has("d-waiting"), pick().value, p.all(".d-waiting").length], [true, "192.0.2.6", 1]);
    await p.poll();
    checkEq("also over a reading that still has the old one", [pick().has("d-waiting"), pick().value], [true, "192.0.2.6"]);
    await choose("192.0.2.7");
    out[0].yes(view(Object.assign({ rev: 42 }, at("192.0.2.6")))); await settle();
    checkEq("a second choice made meanwhile keeps its place when the first lands", [out.length, pick().value, pick().has("d-waiting"), saves(p).at(-1).rev, saves(p).at(-1).rules[0].pushCamera], [2, "192.0.2.7", true, 42, "192.0.2.7"]);
    out[1].yes(view(Object.assign({ rev: 43 }, at("192.0.2.7")))); await settle();
    checkEq("landed: no longer red, with the keyboard still on it", [pick().has("d-waiting"), pick().value, p.doc.activeElement === pick()], [false, "192.0.2.7", true]);
    await choose("192.0.2.5"); out[2].no(failed("HTTP 503", 503)); await settle();
    checkEq("refused: back at the camera the rule has, with the reason under it", [pick().has("d-waiting"), pick().value, words(p.all("#rules .a-said")[0])], [false, "192.0.2.7", "Not saved: the Dashboards plugin is restarting."]);

    // the list of choices stands open: the reading every 15 seconds must not take it away
    let now = AT;
    class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
    p = await alertsPage(at("192.0.2.5"), { page: { extra: { Date: Clock } } }); await p.poll();
    const was = pick();
    was.focus(); await was.fire("pointerdown"); await was.fire("mousedown"); await was.fire("pointerup");
    p.answers.alertRules = view(Object.assign(at("192.0.2.5"), { rules: [rule({ name: "Gate Person", targetName: "Gate Person", pushCamera: "192.0.2.5", now: "ON" }), FAN] }));
    now += 20000; await p.poll();
    check("it is not drawn again under an open list of cameras", pick() === was);
    await was.fire("focusout"); await p.poll();
    check("and is once the choice is left", pick() !== was && /Now open|Now on|Somebody there now/.test(text(p, "rules")), text(p, "rules"));
    const left = pick();
    await left.fire("keydown", { key: "ArrowDown" }); now += 15000; p.answers.alertRules = view(at("192.0.2.5")); await p.poll();
    check("the same for a list opened by a key", pick() === left);
    now += 50000; await p.poll();
    check("but one left standing open holds the rules up for no more than a minute", pick() !== left);
    const two = more => Object.assign({}, CAMS, { rules: [rule({ name: "Gate Person", pushCamera: "192.0.2.5" }), rule({ id: 9, name: "Yard Person", pushCamera: "192.0.2.7" }), rule({ id: 8, name: "Door Person", pushCamera: "192.0.2.6" })].slice(more) });
    const q = await alertsPage(two(0)); await q.poll();
    q.all("#rules select[data-camera]")[1].focus(); q.answers.alertRules = view(two(1)); await q.poll();
    checkEq("with a rule above it gone, the keyboard is still on the same rule's camera", (q.doc.activeElement.getAttribute("aria-label") || "").split(", for ")[1], "Yard Person");
    // on a Mac the open list keeps the button's going up to itself
    p.answers.saveAlertRules = failed("HTTP 503", 503);
    await pick().fire("pointerdown"); await pick().fire("mousedown"); now += 2000; await choose("192.0.2.6");
    checkEq("a refusal shows at once there as well", [pick().value, words(p.all("#rules .a-said")[0])], ["192.0.2.5", "Not saved: the Dashboards plugin is restarting."]);
}
{
    // A letter typed on a shut list changes it at once, and the next letter must find the same list, or the browser starts the name again.
    const CAMS = { pushCameras: [{ host: "192.0.2.5", name: "Garage" }, { host: "192.0.2.6", name: "Front Door" }, { host: "192.0.2.7", name: "Rear Garage" }] };
    const at = (host, more) => Object.assign({}, CAMS, { rules: [rule(Object.assign({ name: "Gate Person", targetName: "Gate Person", pushCamera: host }, more)), FAN] });
    let now = AT, timers = [];
    class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
    const later = (fn, ms, ...a) => { const one = { fn, at: now + (ms || 0), a }; timers.push(one); return one; }, drop = one => { timers = timers.filter(x => x !== one); };
    const pass = async ms => { now += ms; const due = timers.filter(x => x.at <= now); timers = timers.filter(x => x.at > now); due.forEach(x => x.fn(...x.a)); await settle(); };
    const make = async (more = {}) => { const p = await alertsPage(at("192.0.2.5"), Object.assign({ page: { extra: { Date: Clock, setTimeout: later, clearTimeout: drop } } }, more)); await p.poll(); return p; };
    const pick = p => p.all("#rules select[data-camera]")[0], type = async (p, key, v) => { await pick(p).fire("keydown", { key }); if (v != null) { pick(p).value = v; await pick(p).fire("change"); } await settle(); };
    let p = await make(); p.answers.saveAlertRules = view(at("192.0.2.6"));
    const was = pick(p); was.focus();
    await type(p, "f", "192.0.2.6");
    check("the same list stands there, red, and nothing has gone yet", pick(p) === was && was.has("d-waiting") && !saves(p).length);
    p.answers.alertRules = view(at("192.0.2.5", { now: "ON" })); await pass(400); await p.poll();
    check("also over a reading", pick(p) === was && was.value === "192.0.2.6");
    await type(p, "r"); await pass(500);
    await type(p, "ArrowDown", "192.0.2.7"); await type(p, "ArrowUp", "192.0.2.6"); await pass(999);
    checkEq("steps on the way send nothing", saves(p).length, 0);
    await pass(1);
    checkEq("the last is sent, once, a second after it", saves(p).map(x => x.rules[0].pushCamera), ["192.0.2.6"]);
    checkEq("and lands", [pick(p).has("d-waiting"), pick(p).value], [false, "192.0.2.6"]);

    // "front door" at an ordinary pace: the f has found it, and the rest of the name changes nothing
    p = await make(); p.answers.saveAlertRules = view(at("192.0.2.6")); pick(p).focus(); const same = pick(p);
    await type(p, "f", "192.0.2.6");
    for (const key of "ront door") { await pass(250); await type(p, key); }
    await pass(900);
    checkEq("a long name is not sent before it is all typed", [pick(p) === same, saves(p).length], [true, 0]);
    await pass(100);
    checkEq("and then once", saves(p).map(x => x.rules[0].pushCamera), ["192.0.2.6"]);

    // the list opened again while the choice is on its way
    p = await make(); p.answers.saveAlertRules = view(at("192.0.2.6")); pick(p).focus();
    await type(p, "f", "192.0.2.6"); const open = pick(p);
    now += 1000; const due = timers.filter(x => x.at <= now); timers = timers.filter(x => x.at > now);
    due.forEach(x => x.fn(...x.a)); now += 50; open.fire("keydown", { key: "ArrowDown" }); await settle();
    checkEq("a list opened after the choice was sent is not shut by the answer", [saves(p).length, pick(p) === open], [1, true]);
    await open.fire("focusout"); await settle(); await p.poll();
    check("and its rule is drawn once it is left", pick(p) !== open && !pick(p).has("d-waiting"));

    p = await make(); p.answers.saveAlertRules = view(at("192.0.2.6")); pick(p).focus();
    await type(p, "f", "192.0.2.6"); pick(p).fire("focusout"); pick(p).fire("focusout"); await settle();
    checkEq("leaving the list sends it at once", saves(p).map(x => x.rules[0].pushCamera), ["192.0.2.6"]);
    await pass(5000);
    checkEq("and only once", saves(p).length, 1);

    p = await make({ answers: { saveAlertRules: failed("HTTP 503", 503) } }); pick(p).focus();
    await type(p, "ArrowDown", "192.0.2.6"); await type(p, "ArrowDown"); await pass(1000);
    checkEq("a key that changed nothing does not hide a refusal", [pick(p).has("d-waiting"), pick(p).value, words(p.all("#rules .a-said")[0])], [false, "192.0.2.5", "Not saved: the Dashboards plugin is restarting."]);

    // a finger that lands on the list and scrolls the page opens nothing
    p = await make(); let old = pick(p);
    await old.fire("pointerdown"); await old.fire("pointercancel"); await pass(1000);
    p.answers.alertRules = view(at("192.0.2.5", { now: "ON" })); await p.poll();
    check("a scroll that starts on the list does not hold the rules up", pick(p) !== old);
    // Safari may not give a list the keyboard for a click, so nothing says that it lost it
    for (const [name, go] of [["the mouse moves over the page", () => p.body.fire("pointermove", { movementX: 3, movementY: 0 })], ["something else is pressed", () => p.el("add-fold").fire("mousedown")]]) {
        p = await make(); old = pick(p);
        await old.fire("pointerdown"); await old.fire("mousedown"); await old.fire("pointerup"); await pass(1000);
        p.answers.alertRules = view(at("192.0.2.5", { now: "ON" })); await p.body.fire("pointermove", { movementX: 0, movementY: 0 }); await p.poll();
        check("a list that was opened holds the rules, until " + name, pick(p) === old);
        await go(); await p.poll();
        check("  and then no more", pick(p) !== old);
    }
}
console.log("\nand the refusals are worded as they were, by what was pressed");
for (const c of ALERTS.filter(c => /^refused/.test(c[0]))) {
    const { p } = await sentBy(c), where = /the last way/.test(c[0]) ? words(p.one("#rules .a-said")) : /a test/.test(c[0]) ? text(p, "test-result") : text(p, "add-msg");
    checkEq(c[0], where, WAS[c[0]].said[0]);
}
{
    const { p } = await sentBy(ALERTS.find(c => c[0] === "refused: no limit"));
    check("a refusal is inside the form, in red, just above its button", p.one("#add-fold #add-msg") && p.el("add-msg").has("d-bad") && p.el("add-msg").nextElementSibling === p.el("add-btn"));
    const { p: q } = await sentBy(ALERTS[5]);
    checkEq("so is Added.", [text(q, "add-msg"), q.el("add-msg").has("d-bad"), text(q, "rules-msg")], ["Added.", false, ""]);
    for (const [name, id] of [["the email address", "email-msg"], ["the address for recordings", "link-msg"]]) checkEq(name + ": Saved. stands by its own button", text((await sentBy(ALERTS.find(c => c[0] === name))).p, id), "Saved.");
}

console.log("\nthe order of the page");
{
    const p = await alertsPage();
    checkEq("before the first answer", [text(p, "ans-title"), p.el("a-rules").hidden, p.el("a-recent").hidden, p.el("a-told").hidden, p.told.length], ["Reading the rules.", true, true, true, 0]);
    await p.poll();
    const t = words(p.one("main")), at = w => t.indexOf(w);
    checkEq("the answer", [text(p, "ans-title"), text(p, "ans-line")], ["3 rules are watching.", "1 more is paused. The last alert was at 4:42pm: Shed Door opened."]);
    check("rules, alerts, the log, how you are told, how it works", at("Your rules") < at("Shed Door When") && at("Shed Door When") < at("Add a rule") && at("Add a rule") < at("Recent alerts") && at("Recent alerts") < at("Errors in the log")
          && at("Errors in the log") < at("How you are told") && at("How you are told") < at("How it works"), t.slice(0, 500));
    const all = p.one("main").all(), first = all.indexOf(p.one("#rules [data-rule]"));
    check("the first rule stands before every box, button of a form and paragraph of help", ["#kind", "#default-email", "#test-btn", "#how", "#logwatch-rows", "#add-btn"].every(s => all.indexOf(p.one(s)) > first));
    checkEq("the folds are shut", p.all("details").filter(d => d.open).length, 0);
    checkEq("a rule in words", words(p.all("#rules .d-txt")[0]), "Shed Door When it opens, for 7 minutes. By Pushover. Now shut.");
    checkEq("a paused one says so in a word too", [words(p.all("#rules .d-txt")[3]), sw(p, 3).getAttribute("aria-checked")], ["Somebody left the attic fan on When Attic Fan turns on. By Pushover. Paused. Now off.", "false"]);
    checkEq("each switch says which rule it is", p.all("#rules [data-watch]").map(b => [b.getAttribute("role"), b.getAttribute("aria-label")]).slice(0, 2), [["switch", "Watch Shed Door"], ["switch", "Watch Greenhouse Sensor"]]);
    checkEq("an address of its own is in its fold", p.all("#rules details").map(d => /shed@example\.com/.test(words(d))), [false, true, false, false]);
    checkEq("on a Mac the log is under the rules and the alerts at the side", [p.one("#a-rules").has("d-col7"), p.el("a-recent").has("d-side"), p.el("a-recent").nextElementSibling === p.el("logwatch-card"), /#parts>\.d-side:not\(\[hidden\]\)\+section\{grid-column:span 7\}/.test(fs.readFileSync(path.join(PAGES, "dashboards-blocks.css"), "utf8"))], [true, true, true, true]);
    checkEq("a well-kept house: the frame is told when it was read", [p.told.length > 0, p.told[0].stale], [true, false]);
}
{
    const p = await alertsPage({ channels: { pushover: { ready: false, status: "plugin not running" }, email: { ready: true, status: "ready" } } });
    await p.poll();
    checkEq("a way that cannot send is the sentence at the top", [text(p, "ans-title"), p.el("ans-title").className, text(p, "ans-line")], ["Pushover cannot send.", "d-bad", "The Pushover plugin is not running. 2 rules use it."]);
    checkEq("and How you are told is open, and says it", [p.el("told").open, text(p, "pushover-state"), text(p, "email-state")], [true, "The Pushover plugin is not running.", "Ready."]);
    p.el("told").open = false;
    await p.poll();
    check("once it is shut it stays shut", !p.el("told").open);
    const q = await alertsPage({ rules: [] });
    await q.poll();
    checkEq("no rules: the form is open from the start", [text(q, "ans-title"), q.el("add-fold").open, q.one("#rules [data-rule]")], ["No rules yet.", true, null]);
    const gone = await alertsPage({ rules: [rule({ target: "missing", now: "deleted in Indigo" }), FAN] });
    await gone.poll();
    checkEq("a rule with nothing to watch has no switch", [gone.all("#rules [data-watch]").length, words(gone.one("#rules [data-rule]")).includes("Its device was deleted in Indigo. Nothing to watch")], [1, true]);
    check("and can still be deleted", !!gone.one("#rules [data-delete]"));
    const bell = await alertsPage({ rules: [rule({ id: 71, name: "Porch Person", targetName: "Porch Person" }), rule({ id: 72, name: "Doorbell", targetName: "Doorbell" })] }, { page: { api: { getDevices: async () => [...DEVICES, { id: 71, name: "Porch Person", states: {} }, { id: 72, name: "Doorbell", states: {} }], getVariables: async () => VARIABLES } } });
    await bell.poll();
    checkEq("a sensor for people says who is there, and a doorbell at rest nothing", bell.all("#rules .d-txt").map(n => [words(n), n.children.length]), [["Porch Person When it turns on. By Pushover. Nobody there now.", 3], ["Doorbell When it turns on. By Pushover.", 2]]);
    const lock = await alertsPage({ rules: [rule({ id: 8, name: "Side Gate Lock", cond: "off", now: "ON", targetName: "Side Gate Lock" })] });
    await lock.poll();
    checkEq("a lock is locked or unlocked, never on or off", words(lock.one("#rules .d-txt")), "Side Gate Lock When it is unlocked. By Pushover. Now locked.");
    lock.el("entity").value = "8"; await lock.el("entity").fire("change");
    checkEq("in the form as well", lock.el("cond").options.slice(0, 2).map(o => o.textContent), ["is locked", "is unlocked"]);
    lock.el("entity").value = "5"; await lock.el("entity").fire("change");
    checkEq("a door opens or shuts there", lock.el("cond").options.slice(0, 2).map(o => o.textContent), ["opens", "shuts"]);
    lock.el("cond").value = "change"; await lock.el("cond").fire("change");
    checkEq("  also in the line under the form", words(lock.el("add-hint")), "It tells you every time the device opens or shuts, or shows something else.");
    lock.el("entity").value = "9"; await lock.el("entity").fire("change");
    const roller = await alertsPage({ rules: [rule({ id: 73, name: "Garage Door", cond: "change", now: "closed", targetName: "Garage Door" })] }, { page: { api: { getDevices: async () => [{ id: 73, name: "Garage Door", deviceTypeId: "garageDoor", states: { doorState: "closed" } }, ...DEVICES], getVariables: async () => VARIABLES } } });
    await roller.poll();
    roller.el("entity").value = "73"; await roller.el("entity").fire("change");
    checkEq("a garage door is shut, and one with no on or off says which rule would come", [words(roller.one("#rules .d-txt")), roller.el("cond").options[0].textContent, words(roller.el("add-hint"))], ["Garage Door When it changes. By Pushover. Now shut.", "opens", "This door has no on or off in Indigo, so this rule would never tell you. Choose \u201cchanges at all\u201d."]);
    checkEq("and anything else turns on or off", [lock.el("cond").options.slice(0, 2).map(o => o.textContent), words(lock.el("add-hint"))], [["turns on", "turns off"], "It tells you every time the device turns on or off, or shows something else."]);
    lock.el("cond").value = "on"; lock.el("entity").value = "5"; await lock.el("entity").fire("change"); await lock.el("add-btn").click(); await settle();
    const saved = lock.sent.filter(x => x[0] === "saveAlertRules").pop()[1].rules.pop();
    checkEq("what is sent for a door is on, as before", [saved.id, saved.cond, saved.name, saved.own], [5, "on", "Shed Door", false]);
}

console.log("\na press on its way");
{
    let answer, ask = 0;
    const p = await alertsPage({}, { answers: { saveAlertRules: () => view() } });
    await p.poll();
    const real = p.win.DashUI.message;
    p.win.DashUI.message = (name, q) => (name === "saveAlertRules" ? (p.sent.push([name, q]), new Promise((yes, no) => { answer = { yes, no }; ask++; })) : real(name, q));
    sw(p).focus();
    sw(p).click(); await settle();
    checkEq("the switch is red until the plugin answers, and still stands as it was", [sw(p).has("d-waiting"), sw(p).getAttribute("aria-checked"), p.all(".d-waiting").length], [true, "true", 1]);
    check("the keyboard stays on it", p.doc.activeElement === sw(p));
    await sw(p).click(); await settle();
    checkEq("a second press sends nothing", ask, 1);
    sw(p, 1).click(); await settle();
    checkEq("another rule waits its turn", [ask, sw(p, 1).has("d-waiting")], [1, true]);
    answer.yes(view({ rev: 42, rules: [Object.assign({}, SHED, { enabled: false }), HOT, BOOST, FAN] })); await settle();
    checkEq("then goes, with the new number and the first one's change", [ask, saves(p)[1].rev, saves(p)[1].rules.map(r => r.enabled)], [2, 42, [false, false, true, false]]);
    checkEq("the first has landed", [sw(p).has("d-waiting"), sw(p).getAttribute("aria-checked")], [false, "false"]);
    answer.no(failed("HTTP 503", 503)); await settle();
    checkEq("one that failed goes back, and says why under its own row", [sw(p, 1).has("d-waiting"), sw(p, 1).getAttribute("aria-checked"), words(p.all("#rules .a-said")[1]), words(p.all("#rules .a-said")[0])], [false, "true", "Not saved: the Dashboards plugin is restarting.", ""]);
    // the list read again while a save was out is older than the save
    let list;
    p.win.DashUI.message = (name, q) => (name === "alertRules" ? new Promise(r => { list = r; }) : (p.sent.push([name, q]), Promise.resolve(view({ rev: 43, active: false }))));
    p.polls[0](); await settle();
    p.el("master").click(); await settle();
    list(view()); await settle();
    checkEq("an answer asked for before a save does not put it back", [text(p, "ans-title"), p.el("master").getAttribute("aria-checked")], ["Alerts are off.", "false"]);
}
{
    let answer, ask = 0;
    const p = await alertsPage(), del = i => p.all("#rules [data-delete]")[i], btn = p.el("add-btn");
    await p.poll();
    const real = p.win.DashUI.message;
    p.win.DashUI.message = (name, q) => (name === "saveAlertRules" ? (p.sent.push([name, q]), new Promise((yes, no) => { answer = { yes, no }; ask++; })) : real(name, q));
    del(3).focus(); del(3).click(); await settle();
    checkEq("Delete is red until the plugin answers, with the keyboard, and is not switched off", [del(3).has("d-waiting"), del(3).getAttribute("aria-disabled"), !!del(3).disabled, p.doc.activeElement === del(3), p.all(".d-waiting").length], [true, "true", false, true, 1]);
    await del(3).click(); await sw(p, 3).click(); await settle();
    checkEq("a second press of it asks nothing and sends nothing", [p.asked.length, ask], [1, 1]);
    answer.yes(view({ rev: 42, rules: [SHED, HOT, BOOST] })); await settle();
    checkEq("one question, and Removed.", [p.asked.length, ask, text(p, "rules-msg"), p.all("#rules [data-rule]").length], [1, 1, "Removed.", 3]);
    del(0).click(); await settle(); answer.no(failed("HTTP 503", 503)); await settle();
    checkEq("one that failed can be pressed again", [del(0).has("d-waiting"), words(p.one("#rules .a-said"))], [false, "Not saved: the Dashboards plugin is restarting."]);

    p.el("entity").value = "9"; await p.el("entity").fire("change");
    btn.focus(); btn.click(); await settle();
    checkEq("Add the rule keeps the keyboard while it waits, and is red", [p.doc.activeElement === btn, !!btn.disabled, btn.has("d-waiting"), btn.getAttribute("aria-disabled"), ask], [true, false, true, "true", 3]);
    await btn.click(); await settle();
    checkEq("a second press in the wait sends nothing", ask, 3);
    answer.no(failed("HTTP 503", 503)); await settle();
    checkEq("refused: it can be pressed again, with the keyboard still on it", [btn.has("d-waiting"), btn.hasAttribute("aria-disabled"), p.doc.activeElement === btn, text(p, "add-msg")], [false, false, true, "Not saved: the Dashboards plugin is restarting."]);
    btn.click(); await settle(); answer.yes(view({ rev: 43 })); await settle();
    checkEq("and then it goes", [ask, text(p, "add-msg")], [4, "Added."]);
}
{
    const p = await alertsPage({}, { answers: { saveAlertRules: failed("the rules were changed somewhere else; this page has been brought up to date", 409, { body: { reason: "stale" } }) } });
    await p.poll();
    p.answers.alertRules = view({ rev: 50, rules: [SHED, BOOST] });
    await sw(p).click(); await settle();
    checkEq("changed somewhere else: the list is read again, and the plugin's own words stand by the rule", [p.all("#rules [data-rule]").length, words(p.one("#rules .a-said"))], [2, "the rules were changed somewhere else; this page has been brought up to date"]);
}

console.log("\nnothing is taken from under somebody");
{
    const p = await alertsPage({}, { answers: { saveAlertRules: failed("HTTP 503", 503) } });
    await p.poll();
    const fold = i => p.all("#rules details")[i];
    fold(1).open = true; await fold(1).fire("toggle");
    p.el("add-fold").open = true; p.el("add-more").open = true;
    p.el("limit").value = "21"; p.el("add-to").value = "half@exam"; p.el("hours-from").value = "21:30";
    const ticks = p.all('#rules input[data-ch="email"]');
    ticks[1].focus(); ticks[1].checked = false; await ticks[1].fire("change"); await settle();
    checkEq("a save that failed: the tick is back, and the reason under its rule", [p.all('#rules input[data-ch="email"]')[1].checked, words(p.all("#rules .a-said")[1])], [true, "Not saved: the Dashboards plugin is restarting."]);
    p.answers.alertRules = view({ rev: 42, rules: [SHED, Object.assign({}, HOT, { now: "31" }), BOOST, FAN] });
    await p.poll();
    check("the list was drawn again", /Now 31\./.test(text(p, "rules")));
    checkEq("it is drawn open, not opened afterwards", (p.el("rules").innerHTML.match(/<details[^>]* open>/g) || []).length, 1);
    checkEq("the fold that was open is open, and no other", p.all("#rules details").map(d => !!d.open), [false, true, false, false]);
    check("the keyboard is on the same tick", p.doc.activeElement === p.all('#rules input[data-ch="email"]')[1]);
    checkEq("the form is as it was left", [p.el("add-fold").open, p.el("add-more").open, p.el("limit").value, p.el("add-to").value, p.el("hours-from").value], [true, true, "21", "half@exam", "21:30"]);
    p.answers.alertRules = failed("network error");
    await p.poll();
    checkEq("a reading that failed keeps the list and says so at the top", [text(p, "ans-title"), /The house has not answered since \d+:\d\d[ap]m\. This is what it said then\./.test(text(p, "ans-line")), p.all("#rules [data-rule]").length], ["3 rules are watching.", true, 4]);
    p.answers.alertRules = view();
    await p.poll();
    check("and one that works clears it", !/could not be read/.test(text(p, "ans-line")));
}
{
    const p = await alertsPage({}, { page: { api: { getDevices: async () => { throw new Error("no answer"); }, getVariables: async () => VARIABLES } } });
    await p.poll();
    checkEq("no list of devices: it says so, with a way to ask again", [p.el("lists-msg").hidden, text(p, "lists-msg")], [false, "The list of devices did not arrive. Try again"]);
    p.win.IndigoAPI.prototype.getDevices = async () => DEVICES;
    await p.el("lists-again").click(); await settle();
    checkEq("and then it is there", [p.el("lists-msg").hidden, p.el("entity").options.length], [true, 4]);
}

console.log("\nrecent alerts");
{
    const many = Array.from({ length: 11 }, (_, i) => firing(20 - i, i * 60, "Shed Door turned on " + i));
    const p = await alertsPage({ firings: many });
    await p.poll();
    checkEq("a door opened, and did not turn on", words(p.all("#log li")[0].children[0]), "6:33pm Shed Door opened 0");
    const seen = await alertsPage({ firings: [firing(3, 60, "Shed Door turned on", { link: "https://house.example:8176/public/dashboards/recordings.html?c=1" }), firing(2, 90, "Attic Fan turned on", { id: 9 })] });
    await seen.poll();
    checkEq("  the same words for who hears the link, and a fan still turns on", [seen.one("#log a").getAttribute("aria-label"), words(seen.all("#log li")[1].children[0])], ["Watch the recording: Shed Door opened, 6:32pm", "6:31pm Attic Fan turned on"]);
    checkEq("eight, and a way to the rest", [p.all("#log li").length, text(p, "log-all")], [9, "Show all 11"]);
    await p.el("log-all").click(); await settle();
    checkEq("all of them", [p.all("#log li").length, p.el("log-all")], [11, null]);
    p.answers.alertRules = view({ firings: [firing(3, 90000, "Gate opened", { link: "https://house.example:8176/public/dashboards/recordings.html?c=1" }), firing(2, 400 * 86400, "Long ago", { channels: ["browser"], delivered: [] })] });
    await p.poll();
    checkEq("another day has its day, another year its date", words(p.el("log")), "Monday 5:33pm Gate opened Sent by Pushover. Watch Monday 17 November 2025 6:33pm Long ago Shown on any dashboard that was open.");
    checkEq("two lines for each: when and what, then how it went, with the way to the recording", p.all("#log li").map(li => li.children.map(n => words(n))), [["Monday 5:33pm Gate opened", "Sent by Pushover. Watch"], ["Monday 17 November 2025 6:33pm Long ago", "Shown on any dashboard that was open."]]);
    checkEq("the recording's link opens here and says which alert it is", [p.one("#log a").getAttribute("href"), p.one("#log a").getAttribute("aria-label")], ["/public/dashboards/recordings.html?c=1", "Watch the recording: Gate opened, Monday 5:33pm"]);
    p.answers.alertRules = view({ firings: [] });
    await p.poll();
    checkEq("none", text(p, "log"), "Nothing yet.");
}

console.log("\nthe event log");
{
    const at = async (reply, ...more) => { const p = await alertsPage({}, { answers: { logErrors: reply } }); await p.poll(); for (const r of more) { p.answers.logErrors = r; await p.poll(); } return p; };
    const p = await at(log([row({ count: 14 }), row({ accepted: true, message: "known" }), row({ explained: true, reason: "<b>a restart</b>", message: "gone" })]));
    checkEq("new ones, the settled ones folded away with their word", [text(p, "logwatch-meta"), words(p.el("logwatch-rows")), text(p, "logwatch-n"), words(p.el("logwatch-settled"))],
            ["1 error.", "client connection failed Error. Web Server, 14 times, last at 12:32pm.", "2 already dealt with", "known Error, accepted. Web Server, at 12:32pm. gone Error, explained: <b>a restart</b>. Web Server, at 12:32pm."]);
    checkEq("carried up to the answer as a link down to the block", [words(p.one("#ans-line a")), p.one("#ans-line a").getAttribute("href")], ["1 new error in the log.", "#logwatch-card"]);
    const clean = await at(log());
    checkEq("nothing new", [text(clean, "logwatch-meta"), text(clean, "logwatch-more"), clean.el("logwatch-old").hidden, clean.one("#ans-line a")], ["Nothing new in the log.", "Checked at 6:23pm.", true, null]);
    const dead = await at({ ok: false, now: S, feed: null, error: "feed unavailable" });
    checkEq("a file that could not be read is never called clean", [text(dead, "logwatch-meta"), dead.el("logwatch-meta").className, /Nothing new/.test(text(dead, "logwatch-card"))], ["The log could not be checked: the hourly check left nothing that could be read.", "d-bad", false]);
    const later = await at(log([row()]), failed("HTTP 503", 503));
    checkEq("a later failure keeps the lines and says so", [text(later, "logwatch-meta"), text(later, "logwatch-more"), later.all("#logwatch-rows li").length], ["The log could not be checked: the Dashboards plugin is restarting.", "Below is what it last said, at 6:23pm. 1 error.", 1]);
    const old = await at(log([], 7860));
    checkEq("a check that has stopped", [text(old, "logwatch-meta"), old.el("logwatch-meta").className], ["The log has not been checked since 4:22pm, so this may be out of date.", "d-later"]);
    const never = await at({ ok: true, now: S, feed: {}, note: "log error watch has not run yet" });
    checkEq("a house without the check, and nothing more", [words(never.el("logwatch-card")), text(never, "ans-title")], ["Errors in the log The hourly check of the log has not run in this house. already dealt with".replace(" already", " 0 already"), "3 rules are watching."]);
    check("the fold for nought of them is not shown", never.el("logwatch-old").hidden);
}

console.log("\nthis browser");
{
    const at = async extra => { const p = await alertsPage({}, { page: { extra } }); await p.poll(); return [text(p, "perm-state"), p.el("perm-btn").hidden, p.el("perm-why").hidden]; };
    const N = permission => ({ isSecureContext: true, Notification: { permission, requestPermission: async () => "granted" } });
    checkEq("a plain address: why, a way to a secure one, and no button that can do nothing", await at({}), ["Not possible at this address: a browser allows it only on a secure one, starting https://", true, false]);
    checkEq("not asked yet: the button", await at(N("default")), ["Off.", false, true]);
    checkEq("on", await at(N("granted")), ["On.", true, true]);
    checkEq("blocked", await at(N("denied")), ["Blocked in this browser\u2019s settings.", true, true]);
    checkEq("a browser with none", await at({ isSecureContext: true }), ["This browser cannot show them.", true, true]);
    const p = await alertsPage({ recordings: false });
    await p.poll();
    check("no recordings: no address for them", p.el("link-block").hidden);
}

console.log("\nwho else opens it");
{
    const g = await open("alerts.html", { at: AT, config: { apiKey: "" }, store: { dash_guest: "made-up" }, answers: { alertRules: view(), logErrors: log() } });
    await g.poll();
    checkEq("a guest: a sentence, no form, and nothing asked", [text(g, "ans-title"), text(g, "ans-line"), g.el("parts").hidden, g.sent, g.polls.length, g.went], ["This page needs the house\u2019s own key.", "A guest\u2019s device cannot see it.", true, [], 0, []]);
    const nav = fs.readFileSync(path.join(PAGES, "dashboards-nav.js"), "utf8");
    check("and is not offered it", /\{ href: 'alerts\.html', key: true,/.test(nav));
}

console.log("\nhow it works");
{
    const how = words((await alertsPage()).el("how"));
    check("a house without the check of the log is not told that it runs", /If this house has the hourly check, it runs whether or not you have rules,/.test(how) && !/It runs every hour/.test(how));
    check("the choice for quiet hours stands in quotation marks", /For quiet hours, choose \u201cnot between\u201d\./.test(how));
}

console.log("\na name with markup in it is words");
{
    const odd = "<img src=x onerror=1> Door";
    const p = await alertsPage({ rules: [rule({ name: odd, email: odd, channels: ["email"], sound: odd, targetName: odd, now: odd })], defaultEmail: odd, sounds: ["pushover", odd], linkBase: odd, linkBaseNow: odd,
        firings: [firing(3, 60, odd, { failed: ["pushover"] })] }, { page: { api: { getDevices: async () => [{ ...DEVICES[0], name: odd }, ...DEVICES.slice(1)] } } });
    await p.poll(); await settle();
    checkEq("a rule's name, its own address and an alert are shown as they were written", [words(p.one("#rules .d-b")), words(p.one("#rules details")).includes("Its email goes to " + odd + "."), words(p.el("a-recent")).includes(odd)], [odd, true, true]);
    checkEq("and none of them made a picture of it", p.all("img").length, 0);
}

console.log("\nthe page's source");
check("Change is 44 px to a finger: the row above it does not lie over it", /\.a-change > summary \{ position: relative; \}/.test(SRC));
check("it stands on the shared parts alone", !/dashboards-bridge|class="(?:card|badge|hint|topbar)\b|bridge-stack|dn-narrow/.test(SRC));
check("no rule is kept in this browser", !/localStorage/.test(SRC));
check("no engineer's words on the page", !/IndigoSecrets|\u00b7 now|Local storage/i.test(SRC.replace(/<!--[\s\S]*?-->/g, "")));
check("every control has words of its own", RULES.length === 4 && !/<(?:input|select)(?![^>]*id=)/.test(SRC.split("<script src=\"dashboards-auth")[0]));
done();
