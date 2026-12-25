// Filename:    test_system_pages.mjs
// Description: The System pages in the new look (round two of 3.109.0): Every
//              page, Every room and This screen (menu.html), Health, Alerts, the
//              two Wi-Fi pages, Automation, Settings, and the two that pair a
//              device (setup.html, guest.html).
//              Each page is opened whole with made-up answers from the house
//              (lib/syspage.mjs), so a check reads what a person would.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_system_pages.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import fs from "node:fs";
import { read, PAGES } from "./lib/navpage.mjs";
import { open, words, failed, settle } from "./lib/syspage.mjs";

const CAMERAS = { hosts: ["192.0.2.21"] };
const RTC = { RTCPeerConnection: function () {} };
const shown = (p, id) => !!p.el(id) && !p.el(id).hidden;
const pressed = sw => sw.childNodes.filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.textContent);
const GATE = failed("the Dashboards plugin is restarting", 0, { sent: false });

/* What every page of the family keeps to, whatever it has drawn. */
function tidy(p, what) {
    const seen = p.all("*").filter(n => { for (let u = n; u; u = u.parentNode) if (u.hidden) return false; return true; });
    const name = n => (n.getAttribute("aria-label") || (n.getAttribute("aria-labelledby") || "").split(" ").filter(Boolean).map(i => (p.el(i) || {}).textContent || "").join("")
        || (n.id && p.one(`label[for="${n.id}"]`) || {}).textContent || (n.closest("label") || {}).textContent
        || (/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) ? "" : n.textContent) || "").trim();
    const bare = seen.filter(n => /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(n.tagName) && n.getAttribute("type") !== "hidden" && !name(n)).map(n => `${n.tagName}.${n.className}#${n.id}`);
    check(`${what}: every button, link and box has a name`, !bare.length, bare.join(" "));
    const levels = seen.filter(n => /^H[1-6]$/.test(n.tagName)).map(n => Number(n.tagName[1]));
    check(`${what}: one title, and no heading skipped`, levels.filter(l => l === 1).length === 1 && levels.every((l, i) => !i || l <= levels[i - 1] + 1), levels.join(""));
    const text = seen.filter(n => n.tagName !== "OPTION").map(n => n.childNodes.filter(c => c.tagName === "#TEXT").map(c => c._text).join("")).join("\n");
    const odd = text.match(/.*(?:[\u25a0-\u25ff\u2190-\u21ff\u27f3\u2b06\u203a\u00d7\u2713-\u2718]|HTTP \d|\b503\b|undefined|NaN|\[object|\bthe hub\b).*/g);
    check(`${what}: no characters for pictures, no codes, no old names`, !odd, String(odd));
}

console.log("Every page, Every room, This screen");
{
    const p = await open("menu.html", { cameras: CAMERAS, extra: RTC });
    tidy(p, "every page");
    checkEq("every page: its title, and the other view put away", [p.el("menu-title").textContent, shown(p, "grid"), shown(p, "screen-view")], ["Every page", true, false]);
    const secs = [...p.html("grid").matchAll(/<section class="menu-sec n(\d)" aria-labelledby="sec-(\w+)">([\s\S]*?)<\/section>/g)];
    check("a section is as wide as its doors", secs.length > 5 && secs.every(m => Number(m[1]) === Math.min(5, (m[3].match(/<a /g) || []).length)));
    check("This screen is one of System's doors", /sec-system[\s\S]*menu\.html#screen/.test(p.html("grid")));
    p.win.location.hash = "#screen";
    for (const fn of p.win.listeners.hashchange) fn();
    checkEq("the address moves to This screen without a new page", [p.el("menu-title").textContent, p.doc.title, shown(p, "grid"), shown(p, "screen-view")],
            ["This screen", "This screen \u00b7 Dashboards", false, true]);
    check("and a screen reader is taken to its title", p.doc.activeElement === p.el("menu-title"));
}
{
    const p = await open("menu.html", { hash: "#screen", cameras: CAMERAS, extra: RTC });
    check("nothing on the page is named as the address is, so Safari does not scroll past the title", !p.doc.getElementById("screen") && shown(p, "screen-view"));
    const row = p.el("stills-row"), sw = row.querySelector(".d-choice");
    tidy(p, "this screen");
    checkEq("still pictures: offered where there are cameras, off to begin with", [shown(p, "stills-row"), pressed(sw)], [true, ["Off"]]);
    await sw.childNodes[1].click();
    checkEq("on is kept where Home looks for it", [p.store.dash_cam_stills, pressed(sw)], ["1", ["On"]]);
    await sw.childNodes[0].click();
    checkEq("off leaves nothing behind", ["dash_cam_stills" in p.store, pressed(sw)], [false, ["Off"]]);
    check("Home and This screen use one name for it", read("index.html").includes('"dash_cam_stills"') && read("menu.html").includes('"dash_cam_stills"'));
    check("it says which pages follow it", /On Home and Cameras\. Still pictures use far less data\./.test(words(p.el("stills-row"))), words(p.el("stills-row")));
    checkEq("a choice already made is shown", pressed((await open("menu.html", { hash: "#screen", cameras: CAMERAS, extra: RTC, store: { dash_cam_stills: "1" } }))
        .el("stills-row").querySelector(".d-choice")), ["On"]);
    check("a house with no cameras is not offered it", !shown(await open("menu.html", { hash: "#screen", cameras: { hosts: [] }, extra: RTC }), "stills-row"));
    check("nor is a browser that could not play them live", !shown(await open("menu.html", { hash: "#screen", cameras: CAMERAS }), "stills-row"));
}
{
    const held = { indigo_config: "a key", dash_night_choice: "a choice", dash_look: "glass" };
    const ask = async says => { const p = await open("menu.html", { hash: "#screen", says, store: held }); await p.el("reset-connection").click(); return [p.asked, p.went, Object.keys(p.store).sort()]; };
    checkEq("Reset connection asks first", await ask(false), [["Forget Indigo server credentials?"], [], ["dash_careful", "dash_look", "dash_night_choice", "indigo_config"]]);
    checkEq("and then forgets the key and what was read with it, and starts again", await ask(true), [["Forget Indigo server credentials?"], ["reload"], ["dash_look"]]);
}
{
    // What Every room says and draws is held by test_every_room.mjs. Here: that it is one page with the other two.
    const p = await open("menu.html", { search: "?g=rooms" });
    tidy(p, "every room");
    checkEq("every room: its own part alone, under its own name", [p.doc.title, shown(p, "rooms-view"), shown(p, "grid"), shown(p, "screen-view")], ["Every room \u00b7 Dashboards", true, false, false]);
    checkEq("the other two are without it", [shown(await open("menu.html", { cameras: CAMERAS, extra: RTC }), "rooms-view"), shown(await open("menu.html", { hash: "#screen", cameras: CAMERAS, extra: RTC }), "rooms-view")], [false, false]);
}

{
    // "Open this device on" was set to a page that has moved since (3.113.0).
    const set = async kept => { const p = await open("menu.html", { hash: "#screen", store: { dashboards_home: kept } }), sel = p.el("home-choice");
        return [sel.value, /shows ([^.]*)\./.exec(p.el("home-note").textContent)[1], p.store.dashboards_home]; };
    checkEq("the choice has the name of the page that opens, and is kept as it was", [await set("cost.html"), await set("savings.html"), await set("mains.html"), await set("presence.html"), await set("cameras.html")],
            [["money.html", "Money", "cost.html"], ["money.html", "Money", "savings.html"], ["plugs.html", "Plugs", "mains.html"], ["timeline.html?view=nights", "Nights", "presence.html"], ["cameras.html", "Cameras", "cameras.html"]]);
}
for (const f of ["menu.html", "alerts.html", "settings.html"]) {
    const css = read(f).match(/<style>[\s\S]*?<\/style>/)[0].replace(/\s+/g, "");
    check(f + ": a list has a height of its own, 44 px for a finger (Safari takes no min-height on one)", /select\{height:36px[;}]/.test(css) && /@media\(max-width:699px\),\(pointer:coarse\)\{(?:[^{}]*\{[^{}]*\})*?[^{}]*select\{height:44px[;}]/.test(css));
    // and on a tablet too: under 16 px an iPhone or iPad zooms in on the list that is opened
    const touch = (css.match(/@media\(max-width:699px\),\(pointer:coarse\)\{(?:[^{}]*\{[^{}]*\})*/g) || []).join("");
    check(f + ": a list's words are 17 px on a touch screen", /select[^{}]*\{[^{}]*font-size:var\(--t-title\)/.test(touch));
}
{
    // Indigo lists the pages under these names, in its own apps.
    const pages = fs.readdirSync(PAGES).filter(f => f.endsWith(".html")).map(f => [f, read(f)]).filter(([, t]) => /name="indigo-page-name"/.test(t));
    const wrong = pages.filter(([, t]) => (/name="indigo-page-name" content="([^"]*)"/.exec(t) || [])[1] !== (/<title>(.*?)<\/title>/.exec(t) || [])[1].replace(" \u00b7 Dashboards", ""));
    checkEq("Indigo's own list has each page under its title (F-185)", [pages.length > 20, wrong.map(([f]) => f)], [true, []]);
    checkEq("and none of them is called a hub", pages.filter(([, t]) => /\bhub\b/i.test((/name="indigo-page-description" content="([^"]*)"/.exec(t) || [])[1] || "hub")).map(([f]) => f), []);
}
check("menu.html: Choose is drawn as Reset connection under it", /#device-row \.nav-btn \{ border-color: var\(--edge\); color: var\(--text\); \}/.test(read("menu.html")));

check("settings.html: a date box is laid out so that Safari puts its text in the middle", /input\[type=date\]\{display:grid;align-items:center\}/.test(read("settings.html")));

console.log("\nHealth");
const EPOCH = Date.UTC(2026, 11, 22, 18, 33) / 1000;
const HEALTH = {
    ok: true, now: EPOCH,
    mac: { hostname: "example.local", macos: "27.0", python: "3.13.9", arch: "arm64", cores: 10, indigo: "2026.1", api: "3.9", load: [1.5, 2, 2.5],
           disk: { total_gb: 1000, used_gb: 200, free_gb: 800, used_pct: 20 },
           ram: { total_gb: 32, used_gb: 16, free_gb: 16, used_pct: 50, swap_total_mb: 0, swap_used_mb: 0, pressure: "normal" },
           uptime_text: "2 days,  7:09", boot_epoch: Date.UTC(2026, 11, 20, 11, 24) / 1000 },
    storage: { sql_history_gb: 4, logs_total_gb: 4.1, top_items: [] },
    devices: { total: 12, known: 12, enabled: 11, disabled: 1, stale_hours: 48, low_batt_pct: 20, low_batt_history: true, stale: [], stale_count: 0,
               in_error: [{ name: "Loft Fan", plugin: "com.example.fans", error: "no answer" }], low_battery: [{ name: "Shed", plugin: "com.example.none", battery: null, now: null, alarm: true }],
               by_plugin: [{ plugin: "com.example.fans", name: "Fans", count: 8, enabled: 8, running: false, pluginEnabled: true },
                           { plugin: "com.example.old", name: "Old", count: 4, enabled: 3, running: false, pluginEnabled: false }] },
    services: { plugin_version: "1.0.0", go2rtc: true, proxy: true, cameras: 2 },
};
const FEED = { ok: true, automation: { counts: { schedules: 3, triggers: 4, schedules_off: 1, triggers_off: 0 }, disabled: [], watchers: [], codes: [],
    next: [{ name: "Evening lamp", epoch: EPOCH + 11 * 60, when: "Tue 18:44", in_min: 11 }, { name: "Morning", epoch: Date.UTC(2027, 5, 1, 1, 0) / 1000, when: "Tue 02:00", in_min: 900 }] } };
{
    const p = await open("system-health.html", { answers: { systemHealth: HEALTH, activityFeed: FEED } });
    check("before the first reading: words where the first card will be, and no spinner", /Waiting for the first reading/.test(words(read("system-health.html"))) && !/spinner/.test(read("system-health.html")));
    await p.poll();
    const t = words(p.html("content")), a = words(p.html("automation"));
    tidy(p, "health");
    check("the Mac's own words are a person's", /up 2 days, 7h 9m/.test(t) && /Up since Sun,? 20 Dec, 11:24am \u00b7 2 days, 7h 9m/.test(t), t.slice(0, 400));
    check("F-172 no swap and a small file are said, not given as nought", /Swap: none in use\./.test(t) && /no swap in use/.test(t) && /less than 1% of the 800\.0 GB free/.test(t) && !/0\.00 GB of|equivalent to 0%/.test(t));
    check("memory's word has its capital", /Memory Normal 16\.0 of 32\.0 GB/.test(t), t.slice(0, 500));
    check("a device's plugin is named, by its id only where the house has no name for it", /Loft Fan Fans no answer/.test(t) && /Shed com\.example\.none low/.test(t));
    check("nothing shouts", !/\b(NOT RUNNING|STOPPED|LOW)\b/.test(t));
    const row = n => p.html("content").match(new RegExp(`<tr><td><span class="dot ([a-z]*)"></span>${n}</td>.*?<td>(\\w+)</td></tr>`)).slice(1);
    checkEq("a crash is red and a choice is not", [row("Fans"), row("Old")], [["off", "stopped"], ["", "disabled"]]);
    check("coming up, in a person's times", /Coming up Evening lamp 6:44pm \u00b7 in 11 min Morning Tuesday 2:00am/.test(a), a);
}
{   // F-173, F-174: the same day's silences as What's on tells them, and the devices marked not used
    const says = async devices => {
        const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { devices: Object.assign({}, HEALTH.devices, { in_error: [], low_battery: [], by_plugin: [] }, devices) }), activityFeed: FEED } });
        await p.poll();
        return { p, t: words(p.html("content")), html: p.html("content") };
    };
    const at = (d, h, m) => Date.UTC(2026, 11, d, h, m) / 1000;
    const list = [{ name: "Loft Lamp", plugin: "com.example.none", last: at(22, 6, 51) }, { name: "Porch Fan", plugin: "com.example.none", last: at(21, 16, 57) },
                  { name: "Shed Plug", plugin: "com.example.none", last: null }, { name: "Washer Plug", plugin: "com.example.none", last: at(18, 9, 0), usual: "machine" },
                  { name: "Car Sensor", plugin: "com.example.none", last: at(22, 8, 0), usual: "away" }, { name: "Shed Blind", plugin: "com.example.none", last: at(22, 8, 0), usual: "told" }];
    const { p, t, html } = await says({ not_answering: list });
    check("each that does not answer says since when", /Not answering 6 Loft Lamp com\.example\.none No answer since 6:51am Porch Fan com\.example\.none No answer since 4:57pm yesterday Shed Plug com\.example\.none Not answering/.test(t), t.slice(600, 1500));
    check("one that is off with its machine is said to be as usual, in no colour", /Washer Plug com\.example\.none Off since Friday at 9am\. Normal when the machine is off\./.test(t) && /<span class="d-dim">Off since Friday/.test(html));
    check("so is one that is out with somebody", /<span class="d-dim">Out of contact while someone is away<\/span>/.test(html));
    check("and one whose plugin was told that it may be offline", /<span class="d-dim">No answer since 8am\. Its offline alerts are switched off\.<\/span>/.test(html), html.slice(html.indexOf("Shed Blind"), html.indexOf("Shed Blind") + 300));
    check("the top counts the three that are not", /3 devices not answering/.test(t) && !/Devices OK/.test(t));
    // The words for What's on: the shared row of a plug whose machine is off.
    const T = p.win.DashTile, plug = { id: 1, name: "Washer Plug", class: "indigo.RelayDevice", enabled: true, errorState: "", states: { deviceOnline: false }, lastChanged: "2026-12-18T09:00:00" };
    const shared = words(T.row(plug, { byDesign: true })), bare = words(T.row(Object.assign({}, plug, { lastChanged: "2026-12-21T16:57:00" })));
    check("the words are What's on's own", /Off since Friday at 9am\. Normal when the machine is off\./.test(shared) && /No answer since 4:57pm yesterday/.test(bare), shared + " | " + bare);
    tidy(p, "health, not answering");

    const well = await says({ not_answering: [], known: 12 });
    check("none: said as the other lists say it", /Not answering 0 Every device is answering\./.test(well.t) && /Devices OK/.test(well.t), well.t.slice(0, 300));
    const usual = await says({ not_answering: list.slice(3) });
    check("nothing but the usual is no mark against the house", /All systems healthy/.test(usual.t) && /Not answering 3/.test(usual.t) && !/badge warn/.test(usual.html));
    const many = await says({ not_answering: Array.from({ length: 53 }, (_, i) => ({ name: "Lamp " + i, plugin: "x", last: null })) });
    check("a long list ends in how many more there are", /53 devices not answering/.test(many.t) && /\u2026and 3 more\./.test(many.t) && /Lamp 49/.test(many.t) && !/Lamp 50/.test(many.t));

    const pill = async d => (await says(d)).t.match(/Device health (.*?) In error/)[1];
    checkEq("the devices marked not used are counted as that, and only what is left over is unconfigured",
        [await pill({ total: 219, not_used: 7, known: 226, enabled: 214, disabled: 5 }), await pill({ total: 10, not_used: 1, known: 13, enabled: 10, disabled: 0 }), await pill({ total: 10, not_used: 0, known: null, enabled: 10, disabled: 0 })],
        ["219 in use, 7 marked not used \u00b7 214 enabled \u00b7 5 off", "10 in use, 1 marked not used, 2 unconfigured \u00b7 10 enabled", "10 in use \u00b7 10 enabled"]);
}
{
    let red = "";
    const say = async services => {
        const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { services: Object.assign({}, HEALTH.services, services) }), activityFeed: FEED } });
        await p.poll();
        red = [...p.html("content").matchAll(/<b class="bad">([^<]*)<\/b>/g)].map(m => m[1]).join();
        return words(p.html("content"));
    };
    const well = await say({}), up = await say({ go2rtc_failing: true }), down = await say({ go2rtc: false, go2rtc_failing: true }), once = await say({ go2rtc: false });
    check("F-136 a camera service that keeps stopping is said, up at this moment or not", [up, down].every(t => /Camera video keeps stopping/.test(t)
        && /go2rtc \(camera video\) keeps stopping It has not stayed up for ten minutes/.test(t) && !/Camera service down/.test(t)), up);
    check("one that is only down says that, and one that is well says nothing", /Camera service down/.test(once) && /go2rtc \(camera video\) not running/.test(once)
        && /go2rtc \(camera video\) running/.test(well) && !/keeps stopping/.test(once + well));
    await say({ proxy: false });
    check("a service that is down is in red words: the rows' own colour used to win", red === "down" && !/\.kv b\{[^}]*color|\.kv\{[^}]*[;{]color/.test(read("system-health.html")), red);
}
{
    const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { mac: { error: "x" }, devices: { error: "x" }, services: { error: "x" }, storage: { error: "x" } }), activityFeed: FEED } });
    await p.poll();
    const t = words(p.html("content"));
    check("a check that failed is not nought of anything", /The devices could not be checked\./.test(t) && !/No devices reporting|0 in use|In error|Not answering|Every device|Every battery/.test(t), t);
    check("nor are the services idle because they could not be asked", /The dashboard services could not be checked\./.test(t) && !/No cameras/.test(t));
    check("and nothing is a row of dashes", /Its figures could not be read\./.test(t) && /The sizes could not be read\./.test(t) && !/\u2014 \/|\u2014%|\u2014 free/.test(t), t);
}
{
    const p = await open("system-health.html");
    await p.poll();
    const t = words(p.html("content")) + " | " + words(p.html("automation"));
    check("refused: plain words, and when it asks again", /^The house did not answer\. This page asks again every 30 seconds\. \|/.test(t) && /Automation The house did not answer\./.test(t) && !/HTTP|503/.test(t), t);
    tidy(p, "health refused");
    const g = await open("system-health.html", { answers: { systemHealth: GATE, activityFeed: GATE } });
    await g.poll();
    check("a plugin that is restarting is not a house that is away", /^The Dashboards plugin is restarting\./.test(words(g.html("content"))));
}

console.log("\nAlerts");
const T0 = EPOCH * 1000 / 1000;
const RULE = { kind: "device", id: 5, cond: "on", name: "Shed Door", enabled: true, own: false, channels: ["pushover"], target: "ok", now: "off" };
const RULES = { ok: true, rev: 4, max: 100, active: true, defaultEmail: "me@example.com", emailSource: "none", recordings: true, linkBase: "", linkBaseNow: "http://192.0.2.10:8176",
    channels: { pushover: { ready: true, status: "ready" }, email: { ready: false, status: "no address" } }, defaultChannels: ["pushover"], sounds: ["vibrate", "none"], seq: 3, now: T0,
    rules: [RULE, Object.assign({}, RULE, { id: 6, name: "Old Lamp", target: "missing", now: "" }), Object.assign({}, RULE, { id: 7, name: "Attic Fan", enabled: false, now: "" })],
    firings: [{ seq: 3, t: T0, text: "Shed Door turned on", channels: ["pushover"], delivered: ["pushover"], failed: [], link: "http://192.0.2.10:8176/public/dashboards/recordings.html?c=1" }] };
const LOG = { ok: true, feed: { generatedLocal: "2026-12-01 17:31:00", errors: 1, warnings: 1, rows: [
    { source: "Shed Lights", message: "no answer", level: "error", count: 14, last: "2026-12-01 12:32:00" }, { source: "Weather", message: "slow", level: "warning", count: 1, last: "2026-12-01 07:05:00" },
    { source: "Web Server", message: "gone", level: "error", count: 2, last: "2026-12-01 07:05:00", explained: true, reason: "a restart" }] } };
{
    const p = await open("alerts.html", { answers: { alertRules: RULES, logErrors: LOG }, api: { getDevices: async () => [{ id: 5, name: "Shed Door", states: { onOffState: true } }] } });
    check("nothing is live before the plugin has answered", !p.told.length && /Waiting for the rules\./.test(words(p.el("rules"))) && /Waiting for the list\./.test(words(p.el("log"))));
    await p.poll();
    tidy(p, "alerts");
    check("then the page says when it was read", p.told.length > 0 && p.told[0].at > 0 && !p.told[0].stale);
    check("no button is filled with a colour", p.all("main button").every(b => b.has("d-btn")) && !/background:var\(--(?:accent|green|red|good|bad)\)[^}]*color|button\{[^}]*background/.test(read("alerts.html").match(/<style>[\s\S]*?<\/style>/)[0]));
    check("the limit is asked for only when a rule has one", p.el("limit-row").hidden && /\[hidden\]\{display:none!important\}/.test(read("alerts.html")));
    const rules = words(p.el("rules"));
    check("a rule says how it stands in a word", /now off .* On Pause/.test(rules) && /deleted in Indigo .* Nothing to watch/.test(rules) && /nothing to read just now .* Paused Resume/.test(rules), rules);
    const log = words(p.el("logwatch-rows"));
    checkEq("the log's lines give their kind and count in words", log.split(/(?= no answer| slow| gone)/).map(x => x.trim()),
            ["no answer Shed Lights \u00b7 error \u00b7 14 times \u00b7 last Tue 1 Dec 12:32pm", "slow Weather \u00b7 warning \u00b7 last Tue 1 Dec 7:05am",
             "gone Web Server \u00b7 error \u00b7 2 times \u00b7 explained \u00b7 a restart \u00b7 last Tue 1 Dec 7:05am"]);
    const watch = p.one("#log a");
    check("a recording's link says which alert it is", /^Watch the recording: Shed Door turned on, \d/.test(watch.getAttribute("aria-label")) && watch.href === "/public/dashboards/recordings.html?c=1", watch.getAttribute("aria-label"));
    // F-203: the keyboard keeps its place
    const pause = p.one("#rules button");
    pause.focus();
    await p.poll();
    check("F-203 the same rules are not drawn again", p.one("#rules button") === pause && p.one("#log a") === watch && p.doc.activeElement === pause);
    p.answers.alertRules = Object.assign({}, RULES, { rules: [Object.assign({}, RULE, { now: "on" }), RULES.rules[1], RULES.rules[2]] });
    await p.poll();
    check("F-203 and a changed list gives the same button the keyboard back", p.one("#rules button") !== pause && p.doc.activeElement === p.one("#rules button"));
    p.answers.saveAlertRules = failed("HTTP 503", 503);
    const tick = p.one('#rules input[data-ch="email"]');
    tick.checked = true;
    await tick.fire("change");
    await settle();
    check("a tick that was not saved is put back, and the reason is in words", !p.one('#rules input[data-ch="email"]').checked && p.el("rules-msg").textContent === "Not saved: the house did not answer.", p.el("rules-msg").textContent);
    checkEq("what a tick sends is the whole list, as before", p.sent.filter(s => s[0] === "saveAlertRules").map(s => [s[1].rev, s[1].rules.map(r => r.channels.join("+"))]), [[4, ["pushover+email", "pushover", "pushover"]]]);
    // Delete asks first: a slip beside Pause lost a rule that had to be written again.
    const del = p.all("#rules button").find(b => /^Delete the rule for Shed Door$/.test(b.getAttribute("aria-label") || "")), saves = () => p.sent.filter(s => s[0] === "saveAlertRules").length, had = saves();
    p.win.confirm = q => { p.asked.push(q); return false; };
    await del.fire("click"); await settle();
    checkEq("Delete asks, and No keeps the rule", [p.asked, saves()], [["Delete the rule for Shed Door? It would have to be written again."], had]);
    p.win.confirm = () => true;
    await del.fire("click"); await settle();
    checkEq("Yes sends the list without it", [saves(), p.sent[p.sent.length - 1][1].rules.map(r => r.name)], [had + 1, ["Old Lamp", "Attic Fan"]]);
    p.answers.alertRules = failed("network error: Failed to fetch");
    await p.poll();
    check("the rules stay up when the plugin stops answering, and say so", /The rules could not be read again: the house did not answer\. Below is what the plugin last said\./.test(p.el("rules-msg").textContent) && p.all("#rules .rule").length === 3);
}
{
    const p = await open("alerts.html");
    await p.poll();
    tidy(p, "alerts refused");
    const t = words(p.one("main"));
    check("refused: nothing is said to be empty that was never read", /The house did not answer, so there are no rules to show\./.test(t) && /The list did not arrive\./.test(t) && /Pushover: not known/.test(t) && !/Nothing yet|No rules yet|checking\u2026 Email/.test(t), t.slice(-600));
    check("the log watch too", /The log could not be checked: the house did not answer\./.test(t) && !p.told.some(x => x.at));
    const g = await open("alerts.html", { answers: { alertRules: GATE, logErrors: GATE } });
    await g.poll();
    check("a plugin that is restarting says so", /The Dashboards plugin is restarting, so there are no rules to show\./.test(words(g.one("main"))) && /The log could not be checked: the Dashboards plugin is restarting\./.test(words(g.one("main"))));
}
{
    // rules a browser kept before the plugin did
    const old = async rules => { const p = await open("alerts.html", { store: { dash_alerts: JSON.stringify({ rules }) }, answers: { alertRules: Object.assign({}, RULES, { rules: [] }), logErrors: LOG } }); await p.poll(); return p; };
    const bad = { kind: "device", id: 6, cond: "sideways" }, good = { kind: "device", id: 5, cond: "on", name: "Shed Door" };
    const p = await old([good, bad]);
    tidy(p, "alerts, old rules");
    checkEq("old rules: what can be moved and what cannot", [words(p.el("migrate-text")), p.el("migrate-btn").textContent, p.el("migrate-btn").hidden],
            ["This browser still holds 2 rules from before the plugin kept them, which no longer fire. Move it to the plugin and it fires with no page open. 1 could not be read and will be left behind.", "Move this rule to the plugin", false]);
    const none = await old([bad, bad]);
    checkEq("none that can be moved: no button for nought of them", [words(none.el("migrate-text")), none.el("migrate-btn").hidden],
            ["This browser still holds 2 rules from before the plugin kept them, which no longer fire. They could not be read, so there is nothing to move.", true]);
}

// Plugs, too: test_plugs_page.mjs, which runs it whole.
console.log("\nMoney while the plugin is away");
for (const f of ["money.html"]) {
    const p = await open(f);
    checkEq(f + ": says there was nothing, so it is asked again soon", await p.polls[1](), false);
}

console.log("\nWi-Fi");
const AP = (id, name, states, more) => Object.assign({ id, name: "UniFi AP " + name, deviceTypeId: "unifiAP", enabled: true, errorState: "", onState: true, address: "02:00:5e:00:00:01",
    lastChanged: "2026-12-01T12:00:00", lastSuccessfulComm: "2026-12-01T12:00:00",
    states: Object.assign({ apModel: "Model A", uplinkType: "wire", auditFlags: "", numClients: 7, uptimeSeconds: 572946, band24Channel: "6", band24Width: 20, band24Utilisation: 26, band24Satisfaction: -1, band24Clients: 7,
        band24TxPower: "auto", band24MinRssiOn: true, band5Channel: "44", band5Width: 160, band5Utilisation: 55, band5Satisfaction: 88, band5Clients: 1, band6Channel: "", band6Clients: 0,
        firmwareVersion: "6.7.8", cpuPct: 1, memPct: 36, uplinkSpeedMbps: 1000, uplinkMaxMbps: 2500, uplinkUnderspeed: true, uplinkDevice: "Shed Switch ", uplinkPort: 5, neighbourCount: 41, loadAvg1: 3, throughputKbps: 24,
        clientsJson: JSON.stringify([{ n: "Shed Plug", b: "2.4", sat: 100, sig: -44 }, { n: "Tablet", b: "5", sat: 61, sig: -70 }]) }, states) }, more);
const HUB = states => ({ id: 1, name: "Controller", deviceTypeId: "unifiController", enabled: true, errorState: "", lastChanged: "2026-12-01T12:00:00",
    states: Object.assign({ status: "Connected", numAPs: 2, numClients: 9, worstApUtilisation: 55, auditIssues: 2, apsNeedingUpdate: 0, wanStatus: "ok", speedtestDown: 512, speedtestUp: 110, speedtestAgeHours: 0, internetLatencyMs: 10,
        gatewayCpu: 17, gatewayMem: 70, numWireless: 7, numWired: 2, numLegacyClients: 1, wifiGenJson: '{"6":4,"4":2,"legacy":1}', worstClientsJson: '[{"n":"Tablet","sat":61,"sig":-70,"ap":"Shed"}]', rfJson: '{"ch24":{"1":25,"6":46,"11":8}}' }, states) });
function wifi(file, search = "") {
    const hooks = {};
    return open(file, { search, api: { onAuthFailure() {}, observeAll(cb, ms, err, ok) { Object.assign(hooks, { cb, err, ok }); } } })
        .then(p => Object.assign(p, { give(list) { hooks.cb(list); hooks.ok(list); }, refuse(e) { hooks.err(e); } }));
}
{
    const p = await wifi("wifi.html");
    checkEq("before the first reading: words where the first card will be, and no spinner", words(p.el("content")), "Waiting for the first reading.");
    const list = [HUB(), AP(5, "Shed", { auditFlags: "2.4GHz ch11 shared by 3 APs, 5GHz TX power High" }), AP(6, "Attic", { numClients: 1, rebooted: true })];
    p.give(list);
    tidy(p, "wifi");
    const t = words(p.el("content")), shed = words(p.one('a[href="wifi-ap.html?id=5"]'));
    check("every figure has its name", /55% Busiest channel .* 2 Settings to check 0 Firmware updates/.test(t) && /512 Mbps down 110 Mbps up 10 ms Delay Under 1h ago Tested 17% Router's processor 70% Router's memory/.test(t), t.slice(0, 400));
    check("a band in words: how busy, what is on it, and its score", /2\.4 GHz 26% busy Channel 6 \u00b7 20 MHz \u00b7 7 devices no score 5 GHz 55% busy Channel 44 \u00b7 160 MHz \u00b7 1 device score 88/.test(shed), shed);
    check("what to look at, in whole words", /2\.4 GHz channel 11 shared by 3 access points 5 GHz transmit power high Link at 1000 of 2500 Mbps 41 neighbours on its 2\.4 GHz channel/.test(shed), shed);
    check("no short forms of an engineer's", !/\b(cl|util|fw|cpu|mem|co-ch|APs?|RF|dB)\b|\d(MHz|GHz|M)\b/.test(t), (t.match(/.{20}(\b(cl|util|fw|cpu|mem|co-ch|APs?|RF|dB)\b|\d(MHz|GHz|M)\b).{10}/) || [])[0]);
    check("up for days and hours", /up 6 days, 15h/.test(shed));
    checkEq("a card's name is what it is and how it stands", p.all("a.ap").map(a => a.getAttribute("aria-label")), ["Attic: online, 1 device", "Shed: online, 7 devices, 2 settings to check"]);
    // F-203: the keyboard keeps its place
    const first = p.one('a[href="wifi-ap.html?id=5"]');
    first.focus();
    p.give(JSON.parse(JSON.stringify(list)));
    check("F-203 the same readings are not drawn again", p.one('a[href="wifi-ap.html?id=5"]') === first);
    list[1].states.band24Utilisation = 80;
    p.give(list);
    const now = p.one('a[href="wifi-ap.html?id=5"]');
    check("F-203 new ones are, and the same card has the keyboard", now !== first && p.doc.activeElement === now && /80% busy/.test(words(now)));
    list[2].onState = false;
    p.give(list);
    const down = words(p.one('a[href="wifi-ap.html?id=6"]'));
    check("one that has dropped: offline, since when, and none of its old figures", /^Attic Offline Model A \u00b7 wired Stopped answering \S+ ago/.test(down) && !/busy|devices?\b|memory/.test(down), down);
    p.give([HUB({ status: "Sign-in refused" }), ...list.slice(1)]);
    const still = words(p.el("content"));
    check("a controller that is not answering: no access point is called online", !/Online/.test(still) && /Shed Not live .* The controller is not answering, last read/.test(still), still.slice(0, 300));
    p.give([]);
    check("no UniFi Health at all is said", /They come from the UniFi Health plugin/.test(words(p.el("content"))));
}
{
    const p = await wifi("wifi-ap.html", "?id=5");
    p.give([HUB(), AP(5, "Shed", { auditFlags: "5GHz TX power High" })]);
    tidy(p, "an access point");
    const t = words(p.el("content"));
    checkEq("its name is the page's", [p.el("ap-title").textContent, p.doc.title], ["Shed", "Shed \u00b7 Dashboards"]);
    check("who is on it, under the names of the columns", /Connected devices 2 Name Band Score Signal Shed Plug 2\.4 GHz 100 \u221244 dBm Tablet 5 GHz 61 \u221270 dBm/.test(t), t.slice(0, 300));
    check("a name beside a long value keeps its words whole", !/\.kv-key\{[^}]*overflow-wrap:anywhere/.test(read("wifi-ap.html")) && /\.kv-val\{[^}]*overflow-wrap:anywhere/.test(read("wifi-ap.html")));
    check("its link in words", /Link speed 1000 of 2500 Mbps Connected to Shed Switch, port 5/.test(t) && /Its link runs at 1000 Mbps and it can do 2500/.test(t));
    const raw = p.el("raw-toggle-btn");
    raw.focus();
    p.run("toggleRaw()");
    p.give([HUB(), AP(5, "Shed", { band24Utilisation: 80 })]);
    await p.poll();
    const again = p.el("raw-toggle-btn");
    check("the raw view stays open, and the keyboard on its button", again !== raw && !p.el("raw-json").hidden && again.getAttribute("aria-expanded") === "true" && p.doc.activeElement === again && /"band24Utilisation": 80/.test(p.el("raw-json").textContent));
    p.give([HUB()]);
    check("one that has gone says so, and the way back is the frame's alone", /The controller no longer reports this access point\./.test(words(p.el("content"))) && !p.all("#content a, #content button").length);
    const n = await wifi("wifi-ap.html");
    checkEq("an address with no access point in it", words(n.el("content")), "This address does not say which access point. Choose one from Wi-Fi.");
}

console.log("\nAutomation");
const STORED = Date.UTC(2026, 11, 21, 21, 21, 48) / 1000, NOW = Date.UTC(2026, 11, 22, 18, 33);
const LIST = more => Object.assign({ ok: true, pin: false, hidden: 0, unread: 0,
    variables: [{ id: 1, name: "light_on_time", folder: "Hall", value: STORED + ".25", description: "" }, { id: 2, name: "Boost", folder: "", value: "", description: "", readOnly: true }],
    schedules: [{ id: 11, name: "Morning", folder: "Hall", enabled: true, when: "Every day at 7am.", next: "2026-12-23T07:00:00", description: "" },
                { id: 12, name: "Once only", folder: "Hall", enabled: false, when: "On a repeating timer.", next: null, description: "", autoDelete: true }],
    triggers: [{ id: 21, name: "Porch", folder: "Porch", enabled: true, when: "When Porch Door turns on.", description: "" }] }, more);
const clock = win => { win.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }; };
const button = (p, op, id) => p.one(`button[data-op="${op}"][data-id="${id}"]`);
{
    const p = await open("automation.html", { answers: { automationLists: failed("HTTP 503", 503) }, before: clock });
    checkEq("before the first answer: words, and no spinner", words(p.el("content")), "Waiting for the lists.");
    await p.poll();
    tidy(p, "automation, refused");
    checkEq("refused: plain words, and when it asks again", words(p.el("content")), "The house did not answer, so there are no lists to show. This page asks again every 30 seconds.");
    p.answers.automationLists = GATE;
    await p.poll();
    checkEq("the gate's own words where it has some", words(p.el("content")), "The Dashboards plugin is restarting, so there are no lists to show. This page asks again every 30 seconds.");
    p.answers.automationLists = LIST();
    await p.poll();
    tidy(p, "automation");
    checkEq("three lists, one chosen, with how many are in each", p.all("#tabs button").map(b => [b.textContent, b.getAttribute("aria-pressed")]),
            [["Variables 2", "true"], ["Schedules 2", "false"], ["Triggers 1", "false"]]);
    checkEq("a folder's name with its count, a value that is empty, and one that cannot be changed", words(p.el("content")),
            `Hall 1 light_on_time Yesterday at 9:21pm Stored as ${STORED}.25 No folder 1 Boost Read only (empty)`);
    check("the note is about the list in view", /^Variables can be read here/.test(p.el("note").textContent) && !/Run now/.test(p.el("note").textContent));
    p.answers.automationLists = failed("HTTP 500", 500);
    await p.poll();
    check("a read that fails later leaves the list and says so", /^2 variables\. The last read failed, so this may be out of date: the house did not answer\.$/.test(p.el("count").textContent) && /Boost/.test(words(p.el("content"))), p.el("count").textContent);
}
{
    let give;
    const p = await open("automation.html", { search: "?show=schedules", before: clock, answers: { automationLists: LIST(), automationControl: () => (give ? give() : { ok: true }) } });
    await p.poll();
    tidy(p, "schedules");
    checkEq("a schedule in words, and one that is off", words(p.el("content")),
            "Hall 2 Morning Every day at 7am. Next run: tomorrow at 7am. Run now Switch off Once only Off On a repeating timer. Off, so it will not run. Run now Switch on");
    checkEq("a button says which it is for", p.all("#content button").map(b => b.getAttribute("aria-label")), ["Run now, Morning", "Switch off, Morning", "Run now, Once only", "Switch on, Once only"]);
    check("the note says what the buttons do, and no PIN where none is set", /Run now goes at once/.test(p.el("note").textContent) && !/PIN/.test(p.el("note").textContent));
    // the press: red on its way, the other one still, and the answer under the row
    let answer;
    p.win.DashUI.message = (name, q) => { p.sent.push([name, q]); return name === "automationControl" ? new Promise(r => { answer = r; }) : Promise.resolve(LIST()); };
    button(p, "run", 11).focus();
    const going = button(p, "run", 11).click();
    await settle();
    checkEq("Run now goes at once, as before", [p.sent.filter(m => m[0] === "automationControl"), p.asked], [[["automationControl", { kind: "schedule", id: 11, op: "run", pin: "" }]], []]);
    const run = button(p, "run", 11), off = button(p, "off", 11);
    checkEq("the pressed one is red until it lands, and only that one", [run.has("d-waiting"), off.has("d-waiting"), off.disabled, p.all(".d-waiting").length], [true, false, true, 1]);
    check("the keyboard stays on it", p.doc.activeElement === run);
    checkEq("and it is not switched off, which would take the keyboard from it", [run.disabled, run.getAttribute("aria-disabled")], [false, "true"]);
    await run.click();
    checkEq("a second press while it is on its way sends nothing", p.sent.filter(m => m[0] === "automationControl").length, 1);
    answer({ ok: true }); await going; await settle();
    check("then it says what became of it", !p.all(".d-waiting").length && /Sent at 6:33pm\. Its conditions decide whether its actions ran\./.test(words(p.el("content"))) && p.doc.activeElement === button(p, "run", 11));
    // switching asks first; the keyboard stays with the switch, whose word has changed
    p.win.DashUI.message = async (name, q) => { p.sent.push([name, q]); return name === "automationControl" ? { ok: true, enabled: false } : LIST({ schedules: LIST().schedules.map(s => Object.assign(s, { enabled: false })) }); };
    button(p, "off", 11).focus();
    await button(p, "off", 11).click(); await settle();
    checkEq("Switch off asks the same question as before", p.asked, ["Switch off the schedule \u201cMorning\u201d? It will do nothing until it is switched on again."]);
    check("and the keyboard is on Switch on", p.doc.activeElement === button(p, "on", 11));
    p.win.DashUI.message = async name => { if (name === "automationControl") throw failed("HTTP 500", 500); return LIST(); };
    await button(p, "run", 11).click(); await settle();
    check("a refusal with no words of its own has no code in it", /The house did not answer\./.test(words(p.el("content"))) && !/HTTP|500/.test(words(p.el("content"))));
    p.win.DashUI.message = async name => { if (name === "automationControl") throw failed("That schedule is no longer in the house.", 409); return LIST(); };
    await button(p, "run", 11).click(); await settle();
    check("the plugin's own words are shown as it wrote them", /That schedule is no longer in the house\.(?!\.)/.test(words(p.el("content"))), words(p.el("content")));
}
{
    const asked = [], p = await open("automation.html", { search: "?show=triggers", before: clock, extra: { prompt: q => { asked.push(q); return "0000"; } }, answers: { automationLists: LIST({ pin: true }), automationControl: { ok: true } } });
    await p.poll();
    check("where there is a control PIN the note says so", /Each asks for the control PIN\./.test(p.el("note").textContent));
    await button(p, "run", 21).click(); await settle();
    checkEq("and the press asks for it and sends it", [asked, p.sent.find(m => m[0] === "automationControl")[1]], [["Enter the control PIN:"], { kind: "trigger", id: 21, op: "run", pin: "0000" }]);
    p.el("search").value = "nothing like it"; await p.el("search").fire("input");
    checkEq("a search that finds nothing", [words(p.el("content")), p.el("count").textContent], ["Nothing matches that search.", "0 of 1 trigger"]);
}

console.log("\nSettings");
const FORM = more => Object.assign({ ok: true, source: "store", rev: "17.5", guestToken: "made-up",
    config: { cameras: [{ host: "192.0.2.21", name: "Porch", vendor: "dahua", room: "Hall" }, { host: "192.0.2.22", name: "", vendor: "hikvision" }], mainCameras: ["192.0.2.21"],
              roomExtras: { Hall: { plugs: [101, 999], doors: [{ label: "Gate", relayIds: [102] }, { label: "Garage", deviceId: 103, openAction: 201, closeAction: 202 }] }, Loft: {} },
              hiddenScenes: ["201"], ownKey: { kept: true }, controlPinSet: true, meterFedBy: { 101: 102 },
              favourites: [{ type: "device", id: 101, state: "voltage", warnBelow: 12 }, { type: "scene", id: 201 }, { type: "page", page: "menu.html" }, { type: "room", room: "Hall" }],
              customLinks: [{ title: "Router", url: "http://192.0.2.1/", desc: "The router", icon: "wifi" }, { title: "Graphs", url: "http://192.0.2.9/" }] },
    devices: [{ id: 101, name: "Lamp", folder: "Hall" }, { id: 102, name: "Relay", folder: "Hall" }, { id: 103, name: "Big door", folder: "Garage" }],
    actionGroups: [{ id: 201, name: "All off", folder: "Hall" }, { id: 202, name: "Close up", folder: "Garage" }], folders: ["Hall", "Loft", "Garage"],
    thermostats: [{ id: 301, name: "Hall radiator" }], meterDevices: [{ id: 101, name: "Lamp" }, { id: 102, name: "Relay" }, { id: 103, name: "Big door" }] }, more);
const settings = (more, form) => open("settings.html", Object.assign({ config: { baseURL: "http://192.0.2.10:8176" }, files: { 101: { states: { voltage: 12.6, "voltage.ui": "12.6 V", onOffState: true } } },
    answers: { getDashboardsConfig: FORM(form), saveDashboardsConfig: { ok: true, refreshed: true } } }, more));
const said = p => p.el("save-msg").textContent;
const saves = p => p.sent.filter(m => m[0] === "saveDashboardsConfig").map(m => m[1]);
const type = async (n, v) => { if (typeof v === "boolean") n.checked = v; else n.value = v; await n.fire("input"); await n.fire("change"); };
/* A tap on a link, as the browser makes one: true when the page let it go. */
const tap = async (p, href, more) => { let kept = false; const a = Object.assign(p.doc.createElement("a"), { href }); if (more && more.target) a.target = more.target; p.body.appendChild(a); await a.fire("click", Object.assign({ preventDefault() { kept = true; } }, more)); return !kept; };
const closes = p => { let asks = false; for (const f of p.win.listeners.beforeunload) f({ preventDefault() { asks = true; } }); return asks; };
{
    let give; const late = new Promise(r => { give = r; });
    const p = await settings({ before: win => { const ask = win.DashUI.message; win.DashUI.message = async (n, q) => { await late; return ask(n, q); }; } });
    checkEq("before the first answer: words", words(p.el("content")), "Waiting for the settings.");
    await p.el("save-btn").click();
    checkEq("and Save writes nothing over what has not been read", [said(p), saves(p).length], ["Not saved: the settings have not been read. Press Reload first.", 0]);
    give(); await settle();
    tidy(p, "settings");
    checkEq("a store that has been saved needs no first-time card", [p.all("main > .card h2")[0].textContent, /saved here yet/.test(words(p.el("content")))], ["Favourites", false]);
    checkEq("a page is a favourite under the name it has today, a room under its own", p.all(".fav-fixed").map(n => n.textContent), ["Page: Every page", "Room: Hall"]);
    checkEq("every arrow and cross says what it acts on", ["fav-up", "fav-del", "link-down", "link-del", "c-del"].map(c => p.all("." + c).map(b => b.getAttribute("aria-label")).join(" / ")),
            ["Move Lamp up / Move All off up / Move Every page up / Move Hall up", "Remove Lamp / Remove All off / Remove Every page / Remove Hall",
             "Move Router down / Move Graphs down", "Remove Router / Remove Graphs", "Remove Porch camera / Remove 192.0.2.22 camera"]);
    await type(p.one(".c-name"), "Front porch");
    checkEq("and again when its row is given another name", [p.one(".c-del").getAttribute("aria-label"), p.one(".c-host").getAttribute("aria-label")], ["Remove Front porch camera", "Address of Front porch camera"]);
    checkEq("a shut room says what it holds", p.all("details.room summary .meta").map(n => n.textContent), ["2 doors, 1 device list", "Nothing set"]);
    check("a number with no device behind it says so in words", p.all("details.room .names").some(n => n.textContent === "Lamp \u00b7 no device 999"));
    check("a door that follows a device names it and its scenes", p.all("details.room .names").some(n => n.textContent === "Follows Big door. Opens with All off and closes with Close up."));
    check("a setting no page reads any more is not on the first level", p.el("swap-out").closest("details") && !p.el("swap-out").closest("details").open);
}
{
    const p = await settings({}, { source: "secrets" });
    check("nothing saved yet: one card says where it all comes from", /^Nothing has been saved here yet\./.test(words(p.all("main > .card")[0])) && (words(p.body).match(/saved here yet/g) || []).length === 1);
}
{
    const p = await settings({ answers: { getDashboardsConfig: failed("HTTP 503", 503) } });
    tidy(p, "settings, refused");
    checkEq("refused: plain words and what to press", words(p.el("content")), "The settings could not be read: the house did not answer. Press Reload to ask again.");
    p.answers.getDashboardsConfig = GATE;
    await p.el("reload-btn").click(); await settle();
    checkEq("the gate's own words where it has some", words(p.el("content")), "The settings could not be read: the Dashboards plugin is restarting. Press Reload to ask again.");
    check("and nothing is there to lose", await tap(p, "index.html") && !p.asked.length && !closes(p));
    p.answers.getDashboardsConfig = FORM();
    await p.el("reload-btn").click(); await settle();
    checkEq("Reload brings the form", p.all("main > .card").length, 13);
}
{
    // the save: what it sends, how it looks on its way, what it says
    const p = await settings();
    let answer;
    const message = p.win.DashUI.message;
    p.win.DashUI.message = (n, q) => n === "saveDashboardsConfig" ? (p.sent.push([n, JSON.parse(JSON.stringify(q))]), new Promise((yes, no) => { answer = { yes, no }; })) : message(n, q);
    const btn = p.el("save-btn"), reload = p.el("reload-btn");
    btn.focus();
    let going = btn.click(); await settle();
    checkEq("Save is red and says so until the house answers", [btn.has("d-waiting"), btn.textContent, reload.disabled, p.doc.activeElement === btn], [true, "Saving", true, true]);
    btn.click(); await settle();
    checkEq("a second press on its way sends nothing", saves(p).length, 1);
    const { config, rev } = saves(p)[0], was = FORM().config;
    checkEq("it sends the store's own mark, a key the form has never heard of, and a link's icon it does not draw", [rev, config.ownKey, config.customLinks], ["17.5", { kept: true }, was.customLinks]);
    checkEq("and favourites, cameras and rooms as they were", [config.favourites, config.cameras, config.mainCameras, config.roomExtras, config.meterFedBy, config.hiddenScenes],
            [[was.favourites[0], { type: "scene", id: 201, label: "All off" }, was.favourites[2], was.favourites[3]], was.cameras, was.mainCameras, { Hall: was.roomExtras.Hall }, { 101: 102 }, ["201"]]);
    answer.yes({ ok: true, refreshed: true }); await going; await settle();
    checkEq("then it is quiet again and says what happened", [btn.has("d-waiting"), btn.textContent, reload.disabled, said(p), p.el("save-msg").className], [false, "Save", false, "Saved. The pages use it now.", "ok"]);
    const press = async end => { going = btn.click(); await settle(); answer[end instanceof Error ? "no" : "yes"](end); await going; await settle(); return said(p); };
    checkEq("a camera that was changed", await press({ ok: true, cameraRestartNeeded: true }), "Saved. The change to the cameras needs the Dashboards plugin restarted.");
    for (const lost of [failed("HTTP 503", 503), failed("no answer from the plugin (timed out)"), failed("network error: Load failed")])
        checkEq(`no answer (${lost.message}): it may or may not be saved, and Save can be pressed again`, [await press(lost), p.el("save-msg").className], ["The house did not answer, so this may not be saved. Press Save again.", "err"]);
    checkEq("the plugin's own words are kept", await press(failed("the settings have changed since this page was opened", 409)), "Not saved: the settings have changed since this page was opened.");
    checkEq("and the gate's", await press(GATE), "Not saved: the Dashboards plugin is restarting.");
    checkEq("a key that is refused", await press(failed("HTTP 401", 401)), "Not saved: the house refused this device's key.");
    await type(p.all(".fedby-parent")[0], "");
    const before = saves(p).length;
    await btn.click(); await settle();
    checkEq("half a row is said in the page's own words, and nothing goes", [said(p), saves(p).length - before], ["Not saved: under Meters fed by other meters, choose both meters in each row, or remove the row.", 0]);
}
{
    // leaving with changes that are not saved
    let says = false;
    const p = await settings({ says: () => says });
    check("nothing changed: no question from the page or the browser", await tap(p, "index.html") && !p.asked.length && !closes(p));
    await type(p.el("site-name-in"), "Another name");
    check("a change, and the answer is no: the page stays", !await tap(p, "index.html") && p.asked.length === 1);
    checkEq("in these words", p.asked[0], "You have changes that are not saved. Leave this page and lose them?");
    check("a link into this page, one to a tab of its own and one opened beside it ask nothing", await tap(p, "#cameras") && await tap(p, "http://192.0.2.1/", { target: "_blank" }) && await tap(p, "index.html", { metaKey: true }) && p.asked.length === 1);
    check("closing or going back: the browser asks", closes(p));
    says = true;
    check("the answer is yes: it goes, and the browser does not ask again", await tap(p, "index.html") && !closes(p) && p.asked.length === 2);
    for (const f of p.win.listeners.pageshow) f();
    check("coming back to it with the change still there: asked again", closes(p));
    await type(p.el("site-name-in"), "");
    check("put back as it was: nothing to lose", !closes(p));
    await type(p.el("site-name-in"), "Another name");
    await p.el("save-btn").click(); await settle();
    checkEq("after a save there is nothing to lose", [said(p), closes(p)], ["Saved. The pages use it now.", false]);
}
for (const [what, change] of [["a favourite moved", async p => { await p.all(".fav-down")[0].click(); }], ["a row taken away", async p => { await p.all(".link-del")[0].click(); }],
                              ["a tick", async p => { await type(p.all(".s-item")[0], true); }], ["half a row", async p => { await type(p.all(".fedby-parent")[0], ""); }],
                              ["words in the raw box that were not applied", async p => { p.el("raw-json").value += " "; }]]) {
    const p = await settings();
    await change(p);
    check(`${what} counts as a change`, closes(p));
}
{
    // the raw box: what cannot be used stays there to be put right
    const p = await settings(), raw = p.el("raw-json"), before = p.el("content").childNodes[0];
    await type(p.el("site-name-in"), "Half typed");
    const apply = async words_ => { raw.value = words_; await p.el("raw-apply").click(); return [/^Not applied: /.test(said(p)), p.el("raw-json").value === words_, p.el("site-name-in").value, p.el("content").childNodes[0] === before]; };
    checkEq("text that is not finished JSON changes nothing on the page, and is still there", await apply("{ bad"), [true, true, "Half typed", true]);
    checkEq("nor does JSON that is not a set of settings", [await apply("[]"), await apply("5"), await apply("null")], Array(3).fill([true, true, "Half typed", true]));
    p.el("raw-json").value = JSON.stringify(Object.assign(FORM().config, { siteName: "From the box" }));
    await p.el("raw-apply").click();
    checkEq("a whole set of settings fills the form, and Save is still to be pressed", [p.el("site-name-in").value, said(p), saves(p).length], ["From the box", "Applied to the form. Press Save to keep it.", 0]);
}
{
    const p = await settings();
    const order = () => p.all(".fav-row").map(r => r.querySelector(".fav-del").getAttribute("aria-label").slice(7));
    p.all(".fav-down")[0].focus(); await p.all(".fav-down")[0].click();
    checkEq("down moves a favourite down one", order(), ["All off", "Lamp", "Every page", "Hall"]);
    checkEq("and the keyboard goes with it", p.doc.activeElement.getAttribute("aria-label"), "Move Lamp down");
    await p.all(".fav-up")[3].click(); await p.all(".fav-up")[0].click();
    checkEq("up moves one up, and the first stays where it is", order(), ["All off", "Lamp", "Hall", "Every page"]);
    await p.all(".fav-del")[1].click();
    checkEq("a cross leaves the keyboard on the next row's", [order(), p.doc.activeElement.getAttribute("aria-label")], [["All off", "Hall", "Every page"], "Remove Hall"]);
}
{
    // a reading whose list of readings has not arrived, or never does
    const p = await settings({ files: {} });
    checkEq("the saved reading is the one shown, with its two limits", [p.one(".fav-reading").value, p.one(".bands").hidden, p.one(".fav-warnbelow").value], ["voltage", false, "12"]);
    const q = await settings({}, { config: Object.assign(FORM().config, { favourites: [{ type: "device", id: 101 }] }) });
    checkEq("a plain switch has no limits to set", [q.one(".fav-reading").value, q.one(".bands").hidden], ["", true]);
    await type(q.one(".fav-reading"), "voltage");
    check("until a reading is chosen", !q.one(".bands").hidden);
}
{
    const p = await settings({}, { config: {}, devices: [], actionGroups: [], folders: [], thermostats: [], meterDevices: [] });
    tidy(p, "settings of a new house");
    check("a house with nothing in it yet gets the form, with words where a list is empty", /There are no device folders in Indigo\./.test(words(p.el("content"))) && /There are no thermostats in Indigo\./.test(words(p.el("content"))));
}
{
    // a box whose words are under 16 px makes an iPhone zoom in when it is tapped (F-184)
    const css = read("settings.html").match(/<style>([\s\S]*?)<\/style>/)[1];
    const touch = (css.match(/@media \(max-width:699px\),\(pointer:coarse\)\{([\s\S]*?)\n\}/) || [, ""])[1];
    check("on a phone every kind of box has 17 px words and a finger's height", /input:not\(\[type=checkbox\]\),select,textarea,#raw-json,\.fav-more input,\.fav-more select\{min-height:44px;font-size:var\(--t-title\)\}/.test(touch));
    check("the Save bar stands on the bottom of an iPad's screen, and its words clear of the edges", /@media \(min-width:700px\)\{\.savebar\{bottom:0;padding-right:calc\(var\(--pad\) \+ env\(safe-area-inset-right,0px\)\);padding-bottom:calc\(10px \+ env\(safe-area-inset-bottom,0px\)\)\}\}/.test(css));
    check("and every arrow, cross and tick too", /\.d-btn\.x[^{]*\{width:44px\}/.test(touch) && /\.tick,[^{]*\.ticks label\{min-height:44px\}/.test(touch));
}

console.log("\nPairing a browser, and a guest's device");
{
    const LINK = "a".repeat(24), at = "setup-" + LINK + ".json";
    const posts = [];
    const pair = (answer, more) => open("setup.html", Object.assign({ hash: "#" + LINK, extra: { setTimeout: fn => { setImmediate(fn); return 0; }, console: { error() {}, warn() {}, log() {} },
        fetch: async (url, q) => { if (q && q.method === "POST") { posts.push([String(url).replace(/^.*\/message\//, ""), q.body]); return { ok: true, status: 200 }; }
            if (answer instanceof Error) throw answer;
            return { ok: typeof answer === "object", status: typeof answer === "number" ? answer : 200, json: async () => answer }; } } }, more));
    const card = p => words(p.el("card"));
    const NEW = " To make a new link, choose Generate One-Time Setup Link in Indigo's Plugins menu, under Dashboards. Or open Home and type the key in by hand.";
    let p = await pair({ apiKey: "made-up" });
    checkEq("a good link: paired, the link used up, and Home opens", [card(p), JSON.parse(p.store.indigo_config).apiKey, posts, p.win.location.href],
            ["This browser is paired Opening Home.", "made-up", [["com.clives.indigoplugin.dashboards/burnSetupToken/", JSON.stringify({ token: LINK })]], "index.html"]);
    tidy(p, "a paired browser");
    p = await pair(404);
    checkEq("a used or old link says so", card(p), "This setup link did not work It has already been used, or it is more than 10 minutes old." + NEW);
    tidy(p, "a used link");
    for (const lost of [503, new Error("Failed to fetch")]) {
        p = await pair(lost);
        checkEq(`no answer (${lost.message || lost}) is not called a used link, and can be tried again`, card(p),
                "This browser is not paired yet The house did not answer. A link works once, for 10 minutes after it was made. Try again" + NEW);
        check("and nothing is kept", !("indigo_config" in p.store));
    }
    checkEq("a link with no code in it", card(await pair({}, { hash: "" })), "This setup link did not work There is no setup code in this link. Part of it may have been lost when it was copied." + NEW);
}
{
    const quiet = { setTimeout: fn => { setImmediate(fn); return 0; }, console: { error() {}, warn() {}, log() {} } };
    const card = p => words(p.el("card"));
    const guest = (answer, extra) => open("guest.html", { files: { "guest-bootstrap": answer }, store: { indigo_config: "{}" }, extra: Object.assign({}, quiet, extra) });
    let p = await guest({ guestToken: "made-up" });
    checkEq("a guest's device keeps the guest pass and no key, and Home opens", [card(p), p.store.dash_guest, "indigo_config" in p.store, p.win.location.href],
            ["Guest access is ready This device can look, but switch nothing. Opening Home.", "made-up", false, "index.html"]);
    const MORE = " Try again If this device should be able to switch things as well, open Home instead.";
    p = await guest(403);
    checkEq("a device the house does not know is told where guest access works", card(p), "This device was not paired Guest access works only on the home network or on Tailscale, and this device is on neither." + MORE);
    tidy(p, "a guest refused");
    checkEq("no answer", card(await guest(503)), "This device was not paired The house did not answer. Guest access works only on the home network or on Tailscale." + MORE);
    checkEq("a browser that keeps nothing", card(await guest({ guestToken: "made-up" }, { localStorage: { getItem: () => null, setItem() { throw new Error("QuotaExceededError"); }, removeItem() {} } })),
            "This device was not paired This browser would not let the page keep its guest pass. Private browsing, or a setting that blocks website data, usually causes this." + MORE);
}

console.log("\nThe keyboard's ring");
{
    // One rule draws it, in the frame's sheet. Only a title given the focus when the view changes goes without.
    const PAGES = ["menu", "system-health", "alerts", "wifi", "wifi-ap", "automation", "settings", "setup", "guest"];
    check("the frame draws a ring on whatever has the focus", /(^|\n):focus-visible \{ outline: 2px solid var\(--accent\); outline-offset: 2px; \}/.test(read("dashboards-chrome.css")));
    const off = PAGES.filter(n => /outline(-width|-style)?\s*:\s*(0|none)/.test(read(n + ".html").replace(".menu-page h1:focus { outline: none; }", "")));
    check("and no page of the family takes it away", !off.length, off.join(" "));
    checkEq("every page has the frame's sheet", PAGES.filter(n => !read(n + ".html").includes('href="dashboards-chrome.css"')), []);
}

done("system pages");
