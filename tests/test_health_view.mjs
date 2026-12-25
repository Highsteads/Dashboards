// Filename:    test_health_view.mjs
// Description: Health in the new look (3.115.0): the words and rows that
//              health-view.js makes of the plugin's replies, and the page that
//              draws them. What turns the head amber or red and what never
//              does; true counts beside lists that are cut; the history told
//              as what it is; a missed answer, a refused key and a plugin that
//              is starting, each in words of its own; and every line that the
//              page of before gave, found again on this one.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_health_view.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { read } from "./lib/navpage.mjs";
import { open, words, failed } from "./lib/syspage.mjs";

const AT = Date.UTC(2026, 11, 24, 12), S = AT / 1000;
const MAC = { hostname: "example.local", macos: "27.0", python: "3.13.9", arch: "arm64", cores: 15, indigo: "2026.1", api: "3.9", load: [1, 1, 1],
    disk: { total_gb: 1995, used_gb: 395, free_gb: 1600, used_pct: 20 }, ram: { total_gb: 64, used_gb: 32, free_gb: 32, used_pct: 50, swap_total_mb: 0, swap_used_mb: 0, pressure: "normal" },
    boot_epoch: Date.UTC(2026, 11, 20, 11, 24) / 1000, uptime_text: "4 days,  0:36" };
const DEV = { total: 218, known: 220, not_used: 1, enabled: 210, disabled: 8, stale_hours: 48, low_batt_pct: 20, low_batt_history: true, stale: [], stale_count: 0, in_error: [], not_answering: [], low_battery: [],
    by_plugin: [{ plugin: "com.example.fans", name: "Fans", count: 200, enabled: 200, running: true, pluginEnabled: true }, { plugin: "com.example.old", name: "Old", count: 18, enabled: 10, running: true, pluginEnabled: true }] };
const OFF = [DEV.by_plugin[0], { ...DEV.by_plugin[1], running: false, pluginEnabled: false }];
const house = (more = {}) => ({ ok: true, now: S, mac: { ...MAC, ...more.mac }, storage: { sql_history_gb: 4.1, history: { backend: "sqlite", gb: 4.1, quiet_days: 0 }, logs_total_gb: 4.3, top_items: [], ...more.storage },
    devices: { ...DEV, ...more.devices }, services: { plugin_version: "1.0.0", go2rtc: true, proxy: true, cameras: 8, ...more.services },
    setup: more.setup || { ok: true, passed: 2, of: 2, checks: [{ label: "Settings", ok: true, optional: false, say: "Kept by the Settings page." }, { label: "Presence_Watch.py", ok: true, optional: true, say: "Not installed, and not needed." }] } });
const FEED = { ok: true, now: S, automation: { counts: { schedules: 30, triggers: 66, schedules_off: 1, triggers_off: 2 }, next: [{ name: "Evening lamp", epoch: S + 660, when: "x", in_min: 11 }],
    disabled: [{ name: "Old rule", kind: "trigger" }], watchers: [{ name: "Radio lost" }], codes: [{ person: "Pat", label: "Spare", slot: 3 }, { person: "Sam", label: "0000", slot: 4 }] } };
const V = (await open("system-health.html", { at: AT })).win.HealthView;
const says = more => { const r = V.read(house(more), AT); return [r.title, r.tone]; };

console.log("what turns the head, and what does not");
checkEq("a well house", [...says(), V.read(house(), AT).line], ["Everything is running", "", "Checked: the Mac, 2 plugins and 210 devices."]);
checkEq("one busy minute is nothing", says({ mac: { load: [23, 6, 5] } }), ["Everything is running", ""]);
checkEq("a Mac that is only busy is told at the head and is no fault", [...says({ mac: { load: [23, 22, 21] } }), V.read(house({ mac: { load: [23, 22, 21] } }), AT).needs, V.read(house({ mac: { load: [23, 22, 21] } }), AT).mac.rows[0]], ["Everything is running. The Mac is busy", "", [], ["How busy", "Busy", ""]]);
{
    const both = V.read(house({ mac: { load: [23, 22, 21], disk: { ...MAC.disk, used_pct: 85 } } }), AT);
    checkEq("beside something else it is one of the two", [both.title, both.needs.map(n => n.say), both.mac.rows[0][2]], ["2 things need a look", ["85% full", "Busy for the last 15 minutes"], "later"]);
    const blind = house({ mac: { load: [23, 22, 21] } });
    blind.services = { error: "x" };
    checkEq("and over a check that did not run it does not say Everything is running", V.read(blind, AT).title, "Everything that could be checked is well. The Mac is busy");
}
checkEq("and half as much work again as the Mac has cores is red", says({ mac: { load: [24, 24, 24] } }), ["The Mac has been very busy for 15 minutes", "bad"]);
checkEq("nor does a quiet minute hide it", says({ mac: { load: [1, 24, 24] } })[1], "bad");
checkEq("space: 79, 80, 89 and 90 per cent", [79, 80, 89, 90].map(used_pct => says({ mac: { disk: { ...MAC.disk, used_pct } } })), [["Everything is running", ""], ["The Mac is getting short of space", "later"], ["The Mac is getting short of space", "later"], ["The Mac is nearly out of space", "bad"]]);
checkEq("memory by the Mac's own word", ["normal", "elevated", "high"].map(pressure => says({ mac: { ram: { ...MAC.ram, pressure } } })[1]), ["", "later", "bad"]);
const err = (name, usual = "") => ({ name, plugin: "com.example.fans", error: usual ? "out of contact while someone is away" : "no answer", usual });
checkEq("a device in error is red", says({ devices: { in_error: [err("Fan")] } }), ["1 device is in error", "bad"]);
{
    const out = V.read(house({ devices: { in_error: [err("Car battery", "away")], in_error_count: 1, in_error_usual: 1 } }), AT);
    checkEq("one that is out with somebody is not: it stands with what is expected", [out.title, out.needs.length, out.usual.map(u => [u.name, u.say])], ["Everything is running", 0, [["Car battery", "Out of contact while someone is away"]]]);
}
checkEq("the history not being written is worth a look", says({ storage: { history: { backend: "sqlite", gb: 4, quiet_days: 3 } } }), ["The history is not being written", "later"]);
checkEq("a silent door sensor too, in words of its own", V.read(house({ devices: { not_answering: [{ name: "Side Door", plugin: "x", last: Date.UTC(2026, 11, 22, 15, 10) / 1000, usual: "", silent: true }] } }), AT).needs.map(n => [n.name, n.say, n.tone]), [["Side Door", "Not heard from since Tuesday at 3:10pm", "later"]]);
const bad = { ok: false, passed: 1, of: 2, checks: [{ label: "ffmpeg", ok: false, optional: false, say: "Not installed. Recordings need it." }, { label: "Presence_Watch.py", ok: true, optional: true, say: "Not installed, and not needed." }] };
checkEq("a part of the setup that is missing is amber, and one that is not needed is nothing", [...says({ setup: bad }), V.read(house({ setup: bad }), AT).setup.count], ["One part of the setup needs a look", "later", "1 of 2"]);
{
    const cam = { ok: false, passed: 1, of: 2, checks: [{ label: "Camera video", ok: false, optional: false, say: "Not running." }] };
    checkEq("a camera service that is down is one fault, not two", [...says({ setup: cam, services: { go2rtc: false } }), V.read(house({ setup: cam, services: { go2rtc: false } }), AT).needs.length], ["The cameras' video has stopped", "bad", 1]);
    const still = { ok: false, passed: 1, of: 2, checks: [{ label: "The history", ok: false, optional: false, say: "The file is there, but nothing has been written to it for 3 days." }] };
    const r = V.read(house({ setup: still, storage: { history: { backend: "sqlite", gb: 4, quiet_days: 3 } } }), AT);
    checkEq("nor is a history that has stopped, and the setup check says the same as the head", [r.title, r.needs.length, r.setup.rows.map(x => [x.say, x.tone])], ["The history is not being written", 1, [["The file is there, but nothing has been written to it for 3 days.", "later"]]]);
}
{
    const worst = V.read(house({ mac: { disk: { ...MAC.disk, used_pct: 95 } }, devices: { in_error: [err("Fan")], low_battery: [{ name: "Shed", battery: 9, now: 9 }] } }), AT);
    checkEq("several: the red ones are counted, and stand first", [worst.title, worst.needs.map(n => n.tone)], ["2 things are wrong", ["bad", "bad", "later"]]);
}

console.log("\na plugin that is not running cannot answer for its devices (3.115.0)");
{
    const ask = (by_plugin, more) => { const r = V.read(house({ devices: { by_plugin, ...more } }), AT); return [r.title, r.tone, r.census.well.replace(/ Every battery.*/, "")]; };
    const [fans, old] = OFF, died = { ...DEV.by_plugin[1], running: false }, last = "10 devices belong to a plugin that is not running, so nobody can say whether they answer.";
    checkEq("all of them running", ask([fans, DEV.by_plugin[1]]), ["Everything is running", "", "No device reports an error. Every device is answering."]);
    checkEq("one that has stopped", ask([fans, died]), ["1 plugin has stopped", "bad", "No device reports an error. Every device whose plugin is running is answering. " + last]);
    checkEq("one switched off on purpose is no fault, and the head does not say Everything", ask(OFF), ["Nothing needs a look", "", "No device reports an error. Every device whose plugin is running is answering. " + last]);
    checkEq("its devices all switched off too: nothing is missing", ask([fans, { ...old, enabled: 0 }]), ["Everything is running", "", "No device reports an error. Every device is answering."]);
    checkEq("one device of one plugin", ask([fans, { ...old, enabled: 1 }])[2].split("answering. ")[1], "1 device belongs to a plugin that is not running, so nobody can say whether it answers.");
    checkEq("two plugins", ask([fans, old, { ...died, plugin: "com.example.third" }])[2].split("answering. ")[1], "20 devices belong to plugins that are not running, so nobody can say whether they answer.");
    checkEq("a device that does not answer: no claim for the rest", ask(OFF, { not_answering: [{ name: "Lamp", plugin: "x", usual: "" }] })[2], "No device reports an error. " + last);
    const d = house({ devices: { by_plugin: OFF } });
    d.mac = { error: "x" };
    checkEq("with a part that could not be read", V.read(d, AT).title, "Nothing that could be checked needs a look");
}

console.log("\nwhat is expected, and the sentence under it (3.115.0)");
{
    const well = devices => V.read(house({ devices }), AT).census.well.replace(/ Every battery.*/, ""), quiet = (name, usual = "") => ({ name, plugin: "x", last: null, usual });
    checkEq("one that is out with somebody", well({ in_error: [err("Car battery", "away")], in_error_count: 1, in_error_usual: 1 }), "Apart from the 1 expected, no device reports an error and every device is answering.");
    checkEq("two, of both kinds", well({ in_error: [err("Car battery", "away")], in_error_count: 1, in_error_usual: 1, not_answering: [quiet("Washer", "machine")], not_answering_count: 1, not_answering_usual: 1 }), "Apart from the 2 expected, no device reports an error and every device is answering.");
    checkEq("one expected and one in error", well({ in_error: [err("Fan"), err("Car battery", "away")] }), "Apart from the 1 expected, every other device is answering.");
    checkEq("one expected and one silent", well({ not_answering: [quiet("Lamp"), quiet("Washer", "machine")] }), "Apart from the 1 expected, no device reports an error.");
    checkEq("one expected, and a plugin switched off", well({ not_answering: [quiet("Washer", "machine")], by_plugin: OFF }), "Apart from the 1 expected, no device reports an error and every device whose plugin is running is answering. 10 devices belong to a plugin that is not running, so nobody can say whether they answer.");
    checkEq("nothing expected: the words of before", [well({}), well({ in_error: [err("Fan")] })], ["No device reports an error. Every device is answering.", "Every other device is answering."]);
}
checkEq("what makes a battery low, in a sentence that can be read", V.read(house({ devices: { low_battery: [{ name: "Shed", battery: 9, now: 9 }] } }), AT).low, "A battery is called low when it has been at 20% or less in the last two days.");

console.log("\ncounts beside lists that are cut");
{
    const low = Array.from({ length: 50 }, (_, i) => ({ name: "Sensor " + i, plugin: "x", battery: 10, now: 10 }));
    const r = V.read(house({ devices: { low_battery: low, low_battery_count: 60 } }), AT);
    checkEq("sixty low batteries are sixty, not fifty", [r.title, r.more, r.needs.length], ["60 batteries are running low", 10, 50]);
    const e = V.read(house({ devices: { in_error: Array.from({ length: 50 }, (_, i) => err("Fan " + i)), in_error_count: 55, in_error_usual: 3 } }), AT);
    checkEq("and those that are out with somebody come off the count", [e.title, e.more], ["52 devices are in error", 2]);
}

console.log("\nthe history as what it is");
const kept = storage => { const t = V.read(house({ storage }), AT).technical; return t.files.map(f => f.join(": ")).join(", ") + (t.unread || ""); };
checkEq("SQLite, PostgreSQL, and none", [kept({}), kept({ sql_history_gb: 0, history: { backend: "postgresql", gb: null, quiet_days: 0 } }), kept({ sql_history_gb: 0, history: { backend: "none", gb: null, quiet_days: 0 } })],
    ["The history, kept by SQL Logger: 4.1 GB, The Logs folder in all: 4.3 GB", "The history, kept by SQL Logger: In PostgreSQL, The Logs folder in all: 4.3 GB", "The history, kept by SQL Logger: None is kept, The Logs folder in all: 4.3 GB"]);
checkEq("a house with either is well", [says({ storage: { sql_history_gb: 0, history: { backend: "postgresql", gb: null, quiet_days: 0 } } })[0], says({ storage: { sql_history_gb: 0, history: { backend: "none", gb: null, quiet_days: 0 } } })[0]], ["Everything is running", "Everything is running"]);
check("its own file is not named a second time", !/indigo_history/.test(kept({ top_items: [{ name: "indigo_history.sqlite", gb: 4.1 }, { name: "Old logs", gb: 0.2 }] })) && /Old logs: 200 MB/.test(kept({ top_items: [{ name: "Old logs", gb: 0.2 }] })));

console.log("\na part that could not be read");
for (const part of ["mac", "devices", "services", "setup"]) {
    const d = house(); d[part] = { error: "boom" };
    const r = V.read(d, AT);
    check(part + ": the head does not say that all is running, and names it", r.title === "Everything that could be checked is well" && r.missed.length === 1 && !/boom/.test(JSON.stringify(r)), JSON.stringify([r.title, r.missed]));
}
check("an older plugin, which sends no setup, is not a fault", (() => { const d = house(); delete d.setup; return V.read(d, AT).title; })() === "Everything is running");

console.log("\nthe schedules");
checkEq("a list that did not come is not nought of anything", [null, {}, { ok: true, automation: {} }, { ok: true, automation: { error: "x" } }].map(d => V.automation(d, AT)), [null, null, null, null]);
checkEq("a code is never shown for a name", V.automation(FEED, AT).codes.map(c => c.name), ["Pat, Spare", "Sam"]);

{
    const F = (next, now = S) => ({ ok: true, now, automation: { counts: { schedules: 3, triggers: 1 }, next } }), run = (name, epoch) => ({ name, epoch, when: "x", in_min: 0 });
    const ins = (feed, now, heardAt) => V.automation(feed, now, heardAt).next.map(n => [n.name, n.in]);
    checkEq("one whose time has gone by is not coming up", ins(F([run("Holiday", S - 3 * 86400), run("An hour ago", S - 3600), run("Now", S - 60), run("Soon", S + 660)]), AT, AT), [["Now", "now"], ["Soon", "in 11 minutes"]]);
    const kept = F([run("Lamp", S + 60), run("Fan", S + 1260)]);
    checkEq("nor is one that has run since the list came", ins(kept, AT + 600000, AT), [["Fan", "in 11 minutes"]]);
    checkEq("and when all of them have, that is what it says", [V.automation(kept, AT + 7200000, AT).none, V.automation(F([]), AT, AT).none], ["All that were listed have had their time. The list is asked for again every minute.", "No schedule has a time to run."]);
    const HALF = 20 * 60000;
    checkEq("a device whose clock is twenty minutes out counts by the house's", [HALF, -HALF].map(out => ins(F([run("Lamp", S + 660)]), AT + out + 60000, AT + out)), [[["Lamp", "in 10 minutes"]], [["Lamp", "in 10 minutes"]]]);
    checkEq("and the time beside it is the same", [HALF, -HALF].map(out => V.automation(F([run("Lamp", S + 660)]), AT + out, AT + out).next[0].when), ["12:11pm", "12:11pm"]);
    const p = await open("system-health.html", { at: AT + HALF, answers: { systemHealth: house(), activityFeed: FEED } });
    await p.poll();
    check("the page hands over when the list came", /Evening lamp 12:11pm in 11 minutes/.test(words(p.el("next"))), words(p.el("next")));
}

console.log("\na guest's device");
for (const f of ["system-health.html", "wifi.html", "wifi-ap.html"]) {
    const g = await open(f, { config: { apiKey: "" }, store: { dash_guest: "made-up" } }), a = g.one("#ans-line a");
    checkEq(f + ": told why, with a way to Home, and nothing is asked", [words(g.el("ans-title")), words(g.el("ans-line")), a && a.getAttribute("href"), g.el("parts").hidden, g.went, g.sent.length + g.polls.length],
        ["This page needs the house\u2019s own key.", "A guest\u2019s device cannot see it. Go to Home", "index.html", true, [], 0]);
    const none = await open(f, { config: { apiKey: "" } });
    checkEq(f + ": a browser with neither is still sent to Home to be paired", none.went, ["index.html"]);
}

console.log("\nthe page when an answer is missed");
{
    const p = await open("system-health.html", { at: AT, answers: { systemHealth: house(), activityFeed: FEED } });
    await p.poll();
    const head = () => ["ans-title", "ans-line", "ans-note"].map(i => words(p.el(i))).join(" | "), mac = words(p.el("mac"));
    checkEq("well", head(), "Everything is running. | Checked: the Mac, 2 plugins and 210 devices. | ");
    p.answers.systemHealth = failed("network error: Failed to fetch");
    await p.poll();
    check("one missed answer takes nothing away, and the note gives the time", words(p.el("mac")) === mac && /^Everything is running\. \| .* \| The house has not answered since noon\. This is what it said then\.$/.test(head()), head());
    p.run("_heardAt -= 120000");
    await p.poll();
    check("after a while the head says it", /^The house is not answering\. \| Before that: everything is running\./.test(head()) && words(p.el("mac")) === mac, head());
    p.answers.systemHealth = failed("HTTP 401", 401);
    await p.poll();
    check("a key that is refused does not look like it: nothing old is shown", /^The house refused this device's key\. \| Open This screen to sign this device in again\. \| $/.test(head()) && p.el("parts").hidden && p.one('#ans-line a').getAttribute("href") === "menu.html#screen", head());
    p.answers.systemHealth = failed("HTTP 503", 503);
    await p.poll();
    check("a plugin that is not up yet says so", /The Dashboards plugin is restarting\./.test(head()), head());
    p.answers.systemHealth = house(); p.answers.activityFeed = { ok: true, automation: { error: "x" } };
    await p.poll();
    check("schedules that cannot be read keep the list there was, and it says so", /^The schedules could not be read\. Asked again every minute\. Evening lamp/.test(words(p.el("next"))) && !/\b0 schedules/.test(words(p.el("content"))), words(p.el("next")));
}
{
    const p = await open("system-health.html", { at: AT, answers: { systemHealth: house(), activityFeed: { ok: true, automation: {} } } });
    await p.poll();
    check("and with no list before, never nought", words(p.el("next")) === "The schedules could not be read. Asked again every minute." && p.el("automation").hidden, words(p.el("content")));
}

console.log("\nevery line that the page of before gave");
{
    const p = await open("system-health.html", { at: AT, answers: { activityFeed: FEED, systemHealth: house({ mac: { ram: { ...MAC.ram, swap_total_mb: 2048, swap_used_mb: 1024 } },
        storage: { top_items: [{ name: "Old logs", gb: 0.3, dir: true }] },
        devices: { by_plugin: OFF, in_error: [err("Fan")], low_battery: [{ name: "Shed", plugin: "com.example.fans", battery: 12, now: 30 }], stale: [{ name: "Loft sensor", plugin: "com.example.old", age_hours: 72, battery: 15 }], stale_count: 4,
            not_answering: [{ name: "Washer", plugin: "com.example.fans", last: S - 90000, usual: "machine" }] } }) } });
    await p.poll();
    const t = words(p.el("content"));
    const LINES = { "the verdict": /2 devices|1 device is in error/, "the disk": /Space 1\.6 TB free of 2 TB/, "the memory": /Memory Normal, 32 of 64 GB/, "the swap": /Swap 1 GB of 2 GB in use/, "the load": /Load over 1, 5 and 15 minutes 1\.00, 1\.00, 1\.00 on 15 cores/,
        "how long it has been up": /Up since Sunday 20 December, 11:24am, 4 days/, "the Mac's name": /example\.local/, "macOS": /macOS 27\.0, arm64/, "Python": /Python 3\.13\.9/, "Indigo": /Indigo 2026\.1, API 3\.9/,
        "the history's size": /The history, kept by SQL Logger 4\.1 GB/, "the Logs folder": /The Logs folder in all 4\.3 GB/, "what is large in it": /Old logs 300 MB/, "a device in error": /Fan No answer Fans/, "what is expected": /Washer Off since/,
        "a low battery, and what it reads now": /Shed Battery 12%, reads 30% now/, "a quiet battery device": /Loft sensor Old 3 days ago Battery 15%/, "and how many more": /And 3 more\./, "the devices in use": /218 devices are set up, and 8 of them are switched off\. 1 more is marked not used\. 1 more is not set up yet\./,
        "each plugin": /Plugin Devices State Fans 200 Running Old 10 of 18 on Off/, "this plugin": /Dashboards 1\.0\.0/, "the camera service": /go2rtc, the camera video Running/, "the way to it": /port 8177 Listening/, "how many cameras": /Cameras 8/, "how many schedules": /30 schedules and 66 triggers, 3 of them switched off\./,
        "what comes next": /Evening lamp 12:11pm in 11 minutes/, "what watches for problems": /Radio lost/, "what is switched off": /Old rule Trigger/, "who has a code": /Pat, Spare Keypad code Slot 3/, "the setup check": /Is it set up right\? 2 of 2 Settings Kept by the Settings page\./ };
    for (const [what, line] of Object.entries(LINES)) check("still there: " + what, line.test(t), t);
    check("and no code where a name should be", !/0000/.test(p.el("content").all().map(n => n._text || "").join(" ")));
    checkEq("the pages of System are of one width", ["system-health", "wifi", "wifi-ap", "alerts", "automation", "settings"].map(f => /<body[^>]*dn-narrow/.test(read(f + ".html"))), Array(6).fill(false));
    check("a part that is left out draws no line over the next", /\.h-folds > details:not\(\[hidden\]\) ~ details \{ border-top: 1px solid var\(--line\); \}/.test(read("system-health.html"))
          && !/\.h-folds > details \+ details/.test(read("system-health.html")));
    const small = read("system-health.html");
    check("nothing of the old look", !/dashboards-bridge|class="(?:[^"]* )?(?:card|hero|gauge|chip|badge|kv|metric|pill)[ "]/.test(small));
}
console.log("\na name with markup in it is words");
{
    const odd = "<img src=x onerror=1> Fan", p = await open("system-health.html", { at: AT, answers: { activityFeed: { ...FEED, automation: { ...FEED.automation, next: [{ name: odd, epoch: S + 660, when: "x", in_min: 11 }], disabled: [{ name: odd, kind: "trigger" }], watchers: [{ name: odd }], codes: [{ person: odd, label: odd, slot: 3 }] } },
        systemHealth: house({ mac: { hostname: odd, macos: odd }, storage: { top_items: [{ name: odd, gb: 1, dir: true }] }, setup: { ok: false, passed: 0, of: 1, checks: [{ label: odd, ok: false, optional: false, say: odd }] },
            devices: { by_plugin: [{ ...DEV.by_plugin[0], name: odd }], in_error: [{ name: odd, plugin: "com.example.fans", error: odd, usual: "" }], low_battery: [{ name: odd, plugin: "com.example.fans", battery: 9, now: 9 }],
                stale: [{ name: odd, plugin: "com.example.fans", age_hours: 72, battery: 15 }], stale_count: 1, not_answering: [{ name: odd, plugin: "com.example.fans", last: S - 90000, usual: "machine" }] } }) } });
    await p.poll();
    const said = ["needs", "sh-usual", "sh-quiet", "sh-census", "next", "sh-watchers", "sh-switched-off", "sh-codes", "setup-rows", "technical"];
    checkEq("each place it is said shows it as it was written", said.filter(i => !words(p.el(i)).includes(odd)), []);
    checkEq("and none of them made a picture of it", p.all("img").length, 0);
}
done("health view");
