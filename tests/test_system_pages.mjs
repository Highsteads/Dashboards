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
    const said = words(p.el("menu-sub")), rows = p.all("#this-screen .d-row");
    checkEq("what is chosen here is for this device alone: said once, at the top", [said, (words(p.el("screen-view")).match(/on this device/g) || []).length], ["Kept by this browser, on this device only. Each phone, tablet and computer has its own.", 0]);
    checkEq("the rows are short", rows.map(r => words(r.querySelector("label") || r.querySelector(".d-txt span") || r.querySelector(".d-txt"))).slice(0, 5), ["Look", "Text size", "Wall panel", "Open this device on", "Pictures instead of live video"]);
    check("on a phone an explanation has a line of its own, under the switch", /\n@media \(max-width:699px\)\{\n(?:(?!\}\n\}\n)[\s\S])*\n\.d-row>\.d-under\{display:contents\}\n\.d-under>:first-child\{flex:1 1 130px\}\n\.d-under>\.d-dim\{order:1;flex:1 1 100%\}\n\}\n/.test(read("dashboards-blocks.css"))
        && ["stills-row", "sign-row"].every(id => p.el(id).querySelector(".d-under > .d-dim")));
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
    const line = async more => words((await open("menu.html", { hash: "#screen", ...more })).el("sign-note"));
    checkEq("it says first what it will do, to a guest as well", [await line({}), await line({ config: { apiKey: "" }, store: { dash_guest: "made-up" } })],
        ["Signs this browser out. To get back in it may need a new setup link, or the key.", "Forgets this device\u2019s guest pass. To see the house again it needs the guest link."]);
    checkEq("the usual Home page is not told twice", words((await open("menu.html", { hash: "#screen", files: { "rooms.json": { rooms: {} } } })).el("home-note")), "");
    checkEq("and rooms that could not be read stand alone", words((await open("menu.html", { hash: "#screen" })).el("home-note")), "The rooms could not be read just now.");
    const ask = async says => { const p = await open("menu.html", { hash: "#screen", says, store: held }); await p.el("reset-connection").click(); return [p.asked, p.went, Object.keys(p.store).sort()]; };
    checkEq("Reset connection asks first", await ask(false), [["Forget this browser\u2019s key? It may need pairing again before it can show anything."], [], ["dash_careful", "dash_look", "dash_night_choice", "indigo_config"]]);
    checkEq("and then forgets the key and what was read with it, and starts again", await ask(true), [["Forget this browser\u2019s key? It may need pairing again before it can show anything."], ["reload"], ["dash_look"]]);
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
// Alerts and Settings have the shared boxes (.d-field), whose heights test_ground.mjs holds.
for (const f of ["menu.html"]) {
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
check("menu.html: Choose is drawn as Reset connection under it, both the shared button", /b\.className = 'd-btn';/.test(read("dashboards-ui.js")) && /class="d-btn" id="reset-connection"/.test(read("menu.html"))
    && ![...fs.readdirSync(PAGES)].some(f => /\.(html|js|css)$/.test(f) && read(f).includes("nav-btn")));

check("a page that stands alone has no margin of the browser's own round it, so it does not scroll for nothing", /body:has\(>\.d-alone\)\{margin:0\}/.test(read("dashboards-blocks.css")) && ["setup.html", "guest.html"].every(f => /<body>\s*<[a-z]+[^>]*class="[^"]*d-alone/.test(read(f))));
check("a date box is laid out so that Safari puts its text in the middle", /\.d-field>:where\(input\[type="date"\]\)\{display:grid;align-items:center\}/.test(read("dashboards-blocks.css")));
check("every box of Settings is the shared one, 44 px for a finger, with words an iPhone does not zoom in on", !/(?:input|select|textarea)[^{}]*\{[^{}]*(?:height|font-size)/.test(read("settings.html").match(/<style>[\s\S]*?<\/style>/)[0]) && /\.d-field>:where\([^{]*\{min-height:44px\}/.test(read("dashboards-blocks.css")));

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
    check("before the first reading: words where the answer will be, no part of the page, and no spinner", words(p.el("ans-line")) === "Waiting for the first reading." && !shown(p, "parts") && !/spinner/.test(read("system-health.html")));
    await p.poll();
    const t = words(p.el("content"));
    tidy(p, "health");
    checkEq("the answer first, and what was looked at", [p.el("ans-title").textContent, p.el("ans-title").className, p.el("ans-line").textContent], ["2 things are wrong.", "d-bad", "Checked: the Mac, 2 plugins and 11 devices."]);
    check("the Mac's own words are a person's", /Up since Sunday 20 December, 11:24am, 2 days/.test(t), t.slice(0, 500));
    check("F-172 no swap is said, not given as nought, and no size is", /Swap None in use/.test(t) && !/0\.00 GB|equivalent to|less than 1%/.test(t));
    check("memory's word has its capital", /Memory Normal, 16 of 32 GB/.test(t), t.slice(0, 500));
    check("a device's plugin is named, by its id only where the house has no name for it", /Loft Fan No answer Fans/.test(t) && /Shed Battery low com\.example\.none/.test(t), t.slice(0, 400));
    check("nothing shouts", !/\b(NOT RUNNING|STOPPED|LOW)\b/.test(t));
    const row = n => p.all("#census tbody tr").filter(r => words(r.children[0]) === n).map(r => [words(r.children[2]), r.children[2].className])[0];
    checkEq("a crash is red and a choice is not", [row("Fans"), row("Old")], [["Stopped", "h-bad"], ["Off", ""]]);
    // a run months away says its date since 3.115.0, so that it is not taken for this week (DashNav.clockWords)
    check("coming up, in a person's times", /^Evening lamp 6:44pm in 11 minutes Morning Tuesday 1 June 2027 2:00am/.test(words(p.el("next"))), words(p.el("next")));
    checkEq("the page asks two questions and sends nothing else", [...new Set(p.sent.map(x => JSON.stringify(x)))], ['["systemHealth",{}]', '["activityFeed",{"only":"automation"}]']);
}
{   // F-173, F-174: the same day's silences as What's on tells them, and the devices marked not used
    const says = async devices => {
        const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { devices: Object.assign({}, HEALTH.devices, { in_error: [], low_battery: [], by_plugin: [] }, devices) }), activityFeed: FEED } });
        await p.poll();
        return { p, t: words(p.el("content")), title: p.el("ans-title").textContent, needs: shown(p, "needs") ? words(p.el("needs")) : "", usual: words(p.el("sh-usual")) };
    };
    const at = (d, h, m) => Date.UTC(2026, 11, d, h, m) / 1000;
    const list = [{ name: "Loft Lamp", plugin: "com.example.none", last: at(22, 6, 51) }, { name: "Porch Fan", plugin: "com.example.none", last: at(21, 16, 57) },
                  { name: "Shed Plug", plugin: "com.example.none", last: null }, { name: "Washer Plug", plugin: "com.example.none", last: at(18, 9, 0), usual: "machine" },
                  { name: "Car Sensor", plugin: "com.example.none", last: at(22, 8, 0), usual: "away" }, { name: "Shed Blind", plugin: "com.example.none", last: at(22, 8, 0), usual: "told" }];
    const { p, t, title, needs, usual } = await says({ not_answering: list });
    check("each that does not answer says since when", /Loft Lamp No answer since 6:51am com\.example\.none Porch Fan No answer since 4:57pm yesterday com\.example\.none Shed Plug Not answering com\.example\.none$/.test(needs), needs);
    check("one that is off with its machine is said to be as usual", /^Quiet, and expected 3 Washer Plug Off since Friday at 9am\. Normal when the machine is off\. com\.example\.none/.test(usual), usual);
    check("so is one that is out with somebody", /Car Sensor Out of contact while someone is away/.test(usual));
    check("and one whose plugin was told that it may be offline", /Shed Blind No answer since 8am\. Its offline alerts are switched off\./.test(usual), usual);
    check("in no colour, and in a part that is closed", !p.all("#sh-usual .d-later, #sh-usual .d-fault, #sh-usual .d-state").length && !p.el("sh-usual").open);
    checkEq("the top counts the three that are not", title, "3 devices are not answering.");
    // The words for What's on: the shared row of a plug whose machine is off.
    const T = p.win.DashTile, plug = { id: 1, name: "Washer Plug", class: "indigo.RelayDevice", enabled: true, errorState: "", states: { deviceOnline: false }, lastChanged: "2026-12-18T09:00:00" };
    const shared = words(T.row(plug, { byDesign: true })), bare = words(T.row(Object.assign({}, plug, { lastChanged: "2026-12-21T16:57:00" })));
    check("the words are What's on's own", /Off since Friday at 9am\. Normal when the machine is off\./.test(shared) && /No answer since 4:57pm yesterday/.test(bare), shared + " | " + bare);
    tidy(p, "health, not answering");

    const well = await says({ not_answering: [], known: 12 });
    check("none: the answer is that all is well, and the list says it too", well.title === "Everything is running." && !well.needs && /Every device is answering\./.test(well.t), well.t.slice(0, 300));
    const quiet = await says({ not_answering: list.slice(3) });
    checkEq("nothing but the usual is no mark against the house", [quiet.title, quiet.needs, quiet.p.el("ans-title").className, /^Quiet, and expected 3/.test(quiet.usual)], ["Everything is running.", "", "", true]);
    const many = await says({ not_answering: Array.from({ length: 50 }, (_, i) => ({ name: "Lamp " + i, plugin: "x", last: null })), not_answering_count: 53, not_answering_usual: 0 });
    checkEq("a long list says how many there are, shows the first of them, and names what is not listed", [many.title, many.p.all("#needs-list li").length, /Show all 50 And 3 more, not listed here\.$/.test(many.needs)], ["53 devices are not answering.", 8, true]);
    await many.p.el("all-needs").click();
    checkEq("and the rest are a press away", [many.p.all("#needs-list li").length, many.p.el("all-needs").textContent, many.p.el("all-needs").getAttribute("aria-expanded")], [50, "Show the first 8", "true"]);

    const census = async d => /^Every plugin and its devices (.*?\.)(?= (?:Every|No |Apart|\d+ devices? belong|Plugin Devices))/.exec(words((await says({ not_answering: [], by_plugin: HEALTH.devices.by_plugin, ...d })).p.el("sh-census")).replace(/ 1 stopped, 1 switched off/, ""))[1];
    checkEq("the devices marked not used are counted as that, and only what is left over is not set up",
        [await census({ total: 219, not_used: 7, known: 226, enabled: 214, disabled: 5 }), await census({ total: 10, not_used: 1, known: 13, enabled: 10, disabled: 0 }), await census({ total: 10, not_used: 0, known: null, enabled: 10, disabled: 0 })],
        ["219 devices are set up, and 5 of them are switched off. 7 more are marked not used.", "10 devices are set up. 1 more is marked not used. 2 more are not set up yet.", "10 devices are set up."]);
    checkEq("and one is spoken of as one", [await census({ total: 1, not_used: 0, known: 1, enabled: 0, disabled: 1 }), await census({ total: 9, not_used: 0, known: 9, enabled: 8, disabled: 1 })],
        ["1 device is set up, and it is switched off.", "9 devices are set up, and 1 of them is switched off."]);
}
{
    let red = "";
    const say = async services => {
        const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { devices: Object.assign({}, HEALTH.devices, { in_error: [], low_battery: [], by_plugin: [] }), services: Object.assign({}, HEALTH.services, services) }), activityFeed: FEED } });
        await p.poll();
        red = p.all("#runs-rows .h-bad").map(n => n.textContent).join();
        return p.el("ans-title").textContent + " | " + words(p.el("runs-rows"));
    };
    const well = await say({}), up = await say({ go2rtc_failing: true }), down = await say({ go2rtc: false, go2rtc_failing: true }), once = await say({ go2rtc: false });
    check("F-136 a camera service that keeps stopping is said, up at this moment or not", [up, down].every(t => /^The cameras' video keeps stopping\. \| /.test(t)
        && /Camera video Keeps stopping Cameras 2 It has not stayed up for ten minutes/.test(t) && !/Not running/.test(t)), up);
    check("one that is only down says that, and one that is well says nothing", /^The cameras' video has stopped\. \| /.test(once) && /Camera video Not running/.test(once)
        && /^Everything is running\. \| Dashboards 1\.0\.0 Camera video Running/.test(well) && !/keeps stopping/i.test(once + well), well);
    await say({ proxy: false });
    check("a service that is down is in red words", red === "Not running", red);
    check("a house with no cameras has no fault for it", /^Everything is running\. \| Dashboards 1\.0\.0 Cameras None are set up$/.test(await say({ cameras: 0, go2rtc: false, proxy: false })), await say({ cameras: 0, go2rtc: false, proxy: false }));
}
{
    const p = await open("system-health.html", { answers: { systemHealth: Object.assign({}, HEALTH, { mac: { error: "x" }, devices: { error: "x" }, services: { error: "x" }, storage: { error: "x" } }), activityFeed: FEED } });
    await p.poll();
    const t = words(p.el("content")), note = p.el("ans-note").textContent;
    check("a check that failed is not nought of anything", /The devices could not be read\./.test(note) && !/No device reports|0 devices|in error|not answering|Every device|Every battery/.test(t), t);
    check("nor are the services idle because they could not be asked", /What runs these pages could not be checked\./.test(note) && /What runs these pages It could not be checked\./.test(t) && !/None are set up/.test(t), t);
    check("and nothing is a row of dashes", /The Mac Its figures could not be read\./.test(t) && /The sizes of the server's files could not be read\./.test(t) && !/\u2014/.test(t), t);
    checkEq("the answer does not say that all is well", p.el("ans-title").textContent, "Everything that could be checked is well.");
}
{
    const p = await open("system-health.html");
    await p.poll();
    const t = words(p.el("ans-line")) + " | " + words(p.el("next"));
    check("no answer: plain words, and when it asks again", /^The Dashboards plugin is restarting\. This page asks again every 30 seconds\. \| The schedules could not be read\. Asked again every minute\.$/.test(t), t);
    tidy(p, "health refused");
    const g = await open("system-health.html", { answers: { systemHealth: GATE, activityFeed: GATE } });
    await g.poll();
    check("a plugin that is restarting is not a house that is away", /^The Dashboards plugin is restarting\./.test(words(g.el("ans-line"))), words(g.el("ans-line")));
    const no = await open("system-health.html", { answers: { systemHealth: failed("network error: Failed to fetch"), activityFeed: failed("network error: Failed to fetch") } });
    await no.poll();
    check("nor the other way about", /^The house did not answer\. This page asks again/.test(words(no.el("ans-line"))) && !/HTTP|fetch/.test(words(no.el("content"))), words(no.el("ans-line")));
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
    // What it sends, and every state of it: test_alerts_page.mjs. Here, what it shares with the family.
    const p = await open("alerts.html", { answers: { alertRules: RULES, logErrors: LOG }, api: { getDevices: async () => [{ id: 5, name: "Shed Door", states: { onOffState: true } }] } });
    check("nothing is live before the plugin has answered", !p.told.length && words(p.el("ans-title")) === "Reading the rules." && p.el("a-rules").hidden);
    await p.poll();
    tidy(p, "alerts");
    check("then the page says when it was read", p.told.length > 0 && p.told[0].at > 0 && !p.told[0].stale);
    check("every button is one of the shared kinds, and the page colours none itself", p.all("main button").every(b => ["d-btn", "d-sw", "d-link"].some(k => b.has(k))) && !/(?:button|\.d-btn)[^{}]*\{[^}]*background/.test(read("alerts.html").match(/<style>[\s\S]*?<\/style>/)[0]));
    check("the limit is asked for only when a rule has one", p.el("limit-row").hidden);
    const rules = words(p.el("rules"));
    check("a rule says how it stands in a word", /By Pushover\. Now off\./.test(rules) && /deleted in Indigo\. Nothing to watch/.test(rules) && /Paused\. Nothing to read just now\./.test(rules), rules);
    checkEq("the log's lines give their kind and count in words", ["logwatch-rows", "logwatch-settled"].map(i => words(p.el(i))),
            ["no answer Error. Shed Lights, 14 times, last on Tuesday 1 December at 12:32pm. slow Warning. Weather, on Tuesday 1 December at 7:05am.",
             "gone Error, explained: a restart. Web Server, 2 times, last on Tuesday 1 December at 7:05am."]);
    const watch = p.one("#log a");
    check("a recording's link says which alert it is", /^Watch the recording: Shed Door turned on, \d/.test(watch.getAttribute("aria-label")) && watch.href === "/public/dashboards/recordings.html?c=1", watch.getAttribute("aria-label"));
    // F-203: the keyboard keeps its place
    const first = p.one("#rules button");
    first.focus();
    await p.poll();
    check("F-203 the same rules are not drawn again", p.one("#rules button") === first && p.one("#log a") === watch && p.doc.activeElement === first);
    p.answers.alertRules = Object.assign({}, RULES, { rules: [Object.assign({}, RULE, { now: "on" }), RULES.rules[1], RULES.rules[2]] });
    await p.poll();
    check("F-203 and a changed list gives the same button the keyboard back", p.one("#rules button") !== first && p.doc.activeElement === p.one("#rules button"));
}
{
    const p = await open("alerts.html");
    await p.poll();
    tidy(p, "alerts refused");
    const t = words(p.one("main"));
    check("refused: nothing is said to be empty that was never read", /The rules could not be read\. The Dashboards plugin is restarting\./.test(t) && ["a-rules", "a-recent", "a-told"].every(i => p.el(i).hidden), t.slice(0, 600));
    check("the log watch too", /The log could not be checked: the Dashboards plugin is restarting\./.test(t) && !p.told.some(x => x.at));
    const g = await open("alerts.html", { answers: { alertRules: GATE, logErrors: GATE } });
    await g.poll();
    check("a plugin that is restarting says so", /The rules could not be read\. The Dashboards plugin is restarting\./.test(words(g.one("main"))) && /The log could not be checked: the Dashboards plugin is restarting\./.test(words(g.one("main"))));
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
    lastChanged: "2026-12-22T18:30:00", lastSuccessfulComm: "2026-12-22T18:30:00",
    states: Object.assign({ apModel: "Model A", uplinkType: "wire", auditFlags: "", numClients: 7, uptimeSeconds: 572946, band24Channel: "6", band24Width: 20, band24Utilisation: 26, band24Satisfaction: -1, band24Clients: 7,
        band24TxPower: "auto", band24MinRssiOn: true, band5Channel: "44", band5Width: 160, band5Utilisation: 55, band5Satisfaction: 88, band5Clients: 1, band6Channel: "", band6Clients: 0,
        firmwareVersion: "6.7.8", cpuPct: 1, memPct: 36, uplinkSpeedMbps: 1000, uplinkMaxMbps: 2500, uplinkUnderspeed: true, uplinkDevice: "Shed Switch ", uplinkPort: 5, neighbourCount: 41, loadAvg1: 3, throughputKbps: 24,
        clientsJson: JSON.stringify([{ n: "Shed Plug", b: "2.4", sat: 100, sig: -44 }, { n: "Tablet", b: "5", sat: 61, sig: -70 }]) }, states) }, more);
const HUB = states => ({ id: 1, name: "Controller", deviceTypeId: "unifiController", enabled: true, errorState: "", lastChanged: "2026-12-22T18:30:00",
    states: Object.assign({ status: "Connected", numAPs: 2, numClients: 9, worstApUtilisation: 55, auditIssues: 2, apsNeedingUpdate: 0, wanStatus: "ok", speedtestDown: 512, speedtestUp: 110, speedtestAgeHours: 0, internetLatencyMs: 10,
        gatewayCpu: 17, gatewayMem: 70, numWireless: 7, numWired: 2, numLegacyClients: 1, wifiGenJson: '{"6":4,"4":2,"legacy":1}', worstClientsJson: '[{"n":"Tablet","sat":61,"sig":-70,"ap":"Shed"}]', rfJson: '{"ch24":{"1":25,"6":46,"11":8}}' }, states) });
function wifi(file, search = "") {
    const hooks = {};
    return open(file, { search, api: { onAuthFailure() {}, observeAll(cb, ms, err, ok) { Object.assign(hooks, { cb, err, ok }); } } })
        .then(p => Object.assign(p, { give(list) { hooks.cb(list); hooks.ok(list); }, refuse(e) { hooks.err(e); } }));
}
{
    const p = await wifi("wifi.html");
    check("before the first reading: words where the answer will be, no part of the page, and no spinner", words(p.el("ans-line")) === "Waiting for the first reading." && !shown(p, "parts") && !/spinner/.test(read("wifi.html")));
    const list = [HUB(), AP(5, "Shed", { auditFlags: "2.4GHz ch11 shared by 3 APs, 5GHz TX power High" }), AP(6, "Attic", { numClients: 1, rebooted: true })];
    p.give(list);
    tidy(p, "wifi");
    const t = words(p.el("content")), shed = words(p.el("look"));
    checkEq("the answer first", [p.el("ans-title").textContent, words(p.el("ans-line"))], ["The internet and the Wi-Fi are working.", "7 devices on Wi-Fi, 2 by cable, 2 access points."]);
    check("every figure has its name", /Internet 512 Mbps down 110 Mbps up 10 ms delay Tested less than an hour ago\./.test(t) && /Router\u2019s processor 17% Router\u2019s memory 70% Busiest channel 55% Settings to check 2 Firmware updates ready 0/.test(t), t.slice(-200));
    check("what to look at, in whole words", /Shed 2\.4 GHz channel 11 shared by 3 access points 5 GHz transmit power high Its cable link runs at 1000 Mbps and it can do 2500 41 neighbours on its 2\.4 GHz channel/.test(shed), shed);
    check("no short forms of an engineer's", !/\b(cl|util|fw|cpu|mem|co-ch|APs?|RF|dB)\b|\d(MHz|GHz|M)\b/.test(t), (t.match(/.{20}(\b(cl|util|fw|cpu|mem|co-ch|APs?|RF|dB)\b|\d(MHz|GHz|M)\b).{10}/) || [])[0]);
    checkEq("an access point says what it is and how many are on it", p.all("a.w-ap").map(a => [a.getAttribute("href"), words(a)]), [["wifi-ap.html?id=6", "Attic 1 device"], ["wifi-ap.html?id=5", "Shed 7 devices"]]);
    // F-203: the keyboard keeps its place
    const first = p.one('a[href="wifi-ap.html?id=5"]');
    first.focus();
    p.give(JSON.parse(JSON.stringify(list)));
    check("F-203 the same readings are not drawn again", p.one('a[href="wifi-ap.html?id=5"]') === first);
    list[1].states.numClients = 8;
    p.give(list);
    const now = p.one('a[href="wifi-ap.html?id=5"]');
    check("F-203 new ones are, and the same row has the keyboard", now !== first && p.doc.activeElement === now && /8 devices/.test(words(now)), words(now));
    list[2].onState = false;
    p.give(list);
    const down = words(p.one('a[href="wifi-ap.html?id=6"]'));
    check("one that has dropped: offline, since when, and none of its old figures", /^Attic Offline, stopped answering \d+ \w+ ago$/.test(down), down);
    checkEq("and the page is headed with it", [p.el("ans-title").textContent, p.el("ans-title").className], ["The Attic access point is offline.", "d-bad"]);
    p.give([HUB({ status: "Sign-in refused" }), ...list.slice(1)]);
    const still = words(p.el("content"));
    check("a controller that is not answering: nothing is called working", /The Wi-Fi readings have stopped. The controller is not answering, last read .*\. What is below is from then\./.test(still) && !/working|online/i.test(still), still.slice(0, 300));
    p.give([]);
    check("no UniFi Health at all is said", p.el("ans-title").textContent === "No Wi-Fi readings yet." && /They come from the UniFi Health plugin/.test(p.el("ans-line").textContent) && !shown(p, "parts"));
}
{
    const p = await wifi("wifi-ap.html", "?id=5");
    p.give([HUB(), AP(5, "Shed", { auditFlags: "5GHz TX power High" })]);
    tidy(p, "an access point");
    const t = words(p.el("content"));
    checkEq("its name is the page's", [p.el("ans-title").textContent, p.doc.title, words(p.el("ans-line"))], ["The Shed access point is working.", "Shed \u00b7 Dashboards", "7 devices, up 6 days."]);
    check("who is on it, under the names of the columns", /Connected devices Name Band Signal Score Tablet 5 GHz \u221270 dBm 61 Shed Plug 2\.4 GHz \u221244 dBm 100/.test(t), t.slice(0, 300));
    check("a band in words: how busy, what is on it, and its score", /2\.4 GHz 26% busy Channel 6, 20 MHz wide 7 devices Sets its own power\. Turns away devices with a weak signal\. 5 GHz 55% busy Channel 44, 160 MHz wide 1 device, score 88/.test(t), t);
    check("a name beside a long value keeps its words whole", /\.d-kv > span:first-child \{ flex: none/.test(read("wifi-ap.html")) && /\.d-kv > span:last-child \{[^}]*overflow-wrap: anywhere/.test(read("wifi-ap.html")));
    check("its link in words", /Link speed 1000 of 2500 Mbps Connected to Shed Switch, port 5/.test(t) && words(p.el("ans-note")) === "Its cable link runs at 1000 Mbps and it can do 2500.");
    const raw = p.el("raw-toggle-btn");
    raw.focus();
    p.run("toggleRaw()");
    await p.poll();
    p.give([HUB(), AP(5, "Shed", { band24Utilisation: 80 })]);
    await p.poll();
    const again = p.el("raw-toggle-btn");
    check("the raw view stays open as it was read, and the keyboard on its button", again === raw && !p.el("raw-json").hidden && again.getAttribute("aria-expanded") === "true" && p.doc.activeElement === again && /"band24Utilisation": 26/.test(p.el("raw-json").textContent) && /80% busy/.test(words(p.el("bands"))));
    p.run("toggleRaw()"); p.run("toggleRaw()"); await p.poll();
    check("opened again, it is read again", /"band24Utilisation": 80/.test(p.el("raw-json").textContent));
    p.give([HUB()]);
    check("one that has gone says so, and the way back is the frame's alone", /The controller no longer reports this access point\./.test(words(p.el("content"))) && !shown(p, "parts") && p.all("#content a").filter(a => !a.closest("#parts")).length === 1);
    const n = await wifi("wifi-ap.html");
    checkEq("an address with no access point in it", words(n.el("ans-line")), "This address does not say which access point. Choose one from Wi-Fi.");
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
    const top = () => words(p.el("ans-title")) + " " + words(p.el("ans-line"));
    checkEq("before the first answer: words, and no spinner", words(p.el("ans-title")), "Reading the lists.");
    await p.poll();
    tidy(p, "automation, refused");
    checkEq("refused: plain words, and when it asks again", top(), "The lists could not be read. The Dashboards plugin is restarting. This page asks again every 30 seconds.");
    p.answers.automationLists = GATE;
    await p.poll();
    checkEq("the gate's own words where it has some", top(), "The lists could not be read. The Dashboards plugin is restarting. This page asks again every 30 seconds.");
    p.answers.automationLists = LIST();
    await p.poll();
    tidy(p, "automation");
    checkEq("three lists, one chosen, with how many are in each", p.all("#tabs button").map(b => [b.textContent, b.getAttribute("aria-pressed")]),
            [["Variables 2", "false"], ["Schedules 2", "true"], ["Triggers 1", "false"]]);
    await p.one('#tabs button[data-kind="variables"]').click();
    checkEq("a folder's name with its count, a value that is empty, and one that cannot be changed", words(p.el("content")),
            `Hall 1 light_on_time Yesterday at 9:21pm Kept as ${STORED}.25, a computer\u2019s way of writing that moment. No folder 1 Boost Read only (empty)`);
    check("the note is about the list in view", /^Variables can be read here/.test(p.el("note").textContent) && !/Run now/.test(p.el("note").textContent));
    p.answers.automationLists = failed("HTTP 500", 500);
    await p.poll();
    check("a read that fails later leaves the list and says so", /^2 variables\. .* The house has not answered since 6:33pm\. This is what it said then\.$/.test(top()) && /Boost/.test(words(p.el("content"))), top());
}
{
    let give;
    const p = await open("automation.html", { search: "?show=schedules", before: clock, answers: { automationLists: LIST(), automationControl: () => (give ? give() : { ok: true }) } });
    await p.poll();
    tidy(p, "schedules");
    checkEq("a schedule in words, and one that is off", words(p.el("content")),
            "Hall 2 Morning Every day at 7am. Next: tomorrow at 7am. Run now Switch off Once only Off On a repeating timer. It will not run. Run now Switch on");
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
    checkEq("a search that finds nothing", [words(p.el("content")), p.el("count").textContent], ["Nothing matches that search.", "0 of 1 trigger."]);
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
    const NEW = " To make a new link, choose Generate One-Time Setup Link (+QR) in Indigo's Plugins menu, under Dashboards. Or open Home and type the key in by hand.";
    let p = await pair({ apiKey: "made-up" });
    checkEq("a good link: paired, the link used up, and Home opens", [card(p), JSON.parse(p.store.indigo_config).apiKey, posts, p.win.location.href],
            ["This browser is paired. Opening the dashboards.", "made-up", [["com.clives.indigoplugin.dashboards/burnSetupToken/", JSON.stringify({ token: LINK })]], "index.html"]);
    tidy(p, "a paired browser");
    p = await pair(404);
    checkEq("a used or old link says so", card(p), "This setup link did not work. It has already been used, or it is more than 10 minutes old." + NEW);
    tidy(p, "a used link");
    for (const lost of [503, new Error("Failed to fetch")]) {
        p = await pair(lost);
        checkEq(`no answer (${lost.message || lost}) is not called a used link, and can be tried again`, card(p),
                "This browser is not paired yet. The house did not answer. A link works once, for 10 minutes after it was made. Try again" + NEW);
        check("and nothing is kept", !("indigo_config" in p.store));
    }
    checkEq("a link with no code in it", card(await pair({}, { hash: "" })), "This setup link did not work. There is no setup code in this link. Part of it may have been lost when it was copied." + NEW);
}
{
    const quiet = { setTimeout: fn => { setImmediate(fn); return 0; }, console: { error() {}, warn() {}, log() {} } };
    const card = p => words(p.el("card"));
    const guest = (answer, extra, hash = "#i-made-up") => open("guest.html", { hash, files: { "guest-bootstrap": answer }, store: { indigo_config: "{}" }, extra: Object.assign({}, quiet, extra) });
    let p = await guest({ guestToken: "made-up" });
    checkEq("a guest's device keeps the guest pass and no key, and Home opens", [card(p), p.store.dash_guest, "indigo_config" in p.store, p.win.location.href],
            ["Guest access is ready. This device can look, but switch nothing. Opening Home.", "made-up", false, "index.html"]);
    const MORE = " Try again If this device should be able to switch things as well, open Home instead.";
    p = await guest(403);
    checkEq("a device the house does not know is told where guest access works", card(p), "This device was not paired. Guest access works only on the home network or on Tailscale, and this device is on neither." + MORE);
    tidy(p, "a guest refused");
    const ASK = " Ask for a guest address: it is on the Settings page under Guests, or in Indigo choose Plugins, Dashboards, Show Guest Access Info, which makes one that works once and for ten minutes.";
    checkEq("an invitation that is spent", card(await guest(401)), "This device was not paired. This invitation has been used, has run out or was taken back." + ASK + MORE);
    p = await open("guest.html", { hash: "", store: { dash_guest: "kept" }, extra: quiet });
    checkEq("a tablet that is a guest already goes to Home from the old address", [p.store.dash_guest, p.went], ["kept", ["index.html"]]);
    p = await open("guest.html", { hash: "#i-spent", files: { "guest-bootstrap": 401 }, store: { dash_guest: "kept" }, extra: quiet });
    checkEq("and from one whose code is spent", [p.store.dash_guest, p.went], ["kept", ["index.html"]]);
    p = await guest({ guestToken: "made-up" }, {}, "");
    checkEq("the bare address lets nobody in", [card(p), p.store.dash_guest === undefined], ["This device was not paired. This address has no invitation in it." + ASK + MORE, true]);
    checkEq("no answer", card(await guest(503)), "This device was not paired. The house did not answer. Guest access works only on the home network or on Tailscale." + MORE);
    checkEq("a browser that keeps nothing", card(await guest({ guestToken: "made-up" }, { localStorage: { getItem: () => null, setItem() { throw new Error("QuotaExceededError"); }, removeItem() {} } })),
            "This device was not paired. This browser would not let the page keep its guest pass. Private browsing, or a setting that blocks website data, usually causes this." + MORE);
}

console.log("\nThe keyboard's ring");
{
    // One rule draws it, in the frame's sheet. Only a title given the focus when the view changes goes without.
    const PAGES = ["menu", "system-health", "alerts", "wifi", "wifi-ap", "automation", "settings", "setup", "guest"];
    check("the frame draws a ring on whatever has the focus", /(^|\n):focus-visible \{ outline: 2px solid var\(--accent\); outline-offset: 2px; \}/.test(read("dashboards-chrome.css")));
    const off = PAGES.filter(n => /outline(-width|-style)?\s*:\s*(0|none)/.test(read(n + ".html").replace(".menu-page h1:focus { outline: none; }", "").replace(".s-title:focus,#ans-title:focus{outline:none}", "")));
    check("and no page of the family takes it away", !off.length, off.join(" "));
    checkEq("every page has the frame's sheet", PAGES.filter(n => !read(n + ".html").includes('href="dashboards-chrome.css"')), []);
}

done("system pages");
