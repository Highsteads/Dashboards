// Filename:    test_devices_page.mjs
// Description: The Devices page of 3.120.0: a machine that sleeps is not a
//              fault and one that is meant to be on is; what is not known is
//              never well and never down; what needs a look comes first, once;
//              costs are by the finished day and no plug is counted twice; the
//              page run whole, with names escaped, a guest told and the
//              helper's line asked for only at a press.
// Author:      CliveS & Claude Opus 5.6
// Date:        29-12-2026
// Version:     1.0
//
// Run: node tests/test_devices_page.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { open, settle, failed, words } from "./lib/syspage.mjs";

const AT_HOME = win => { win.location.hostname = "192.168.1.10"; };
const NOW = Date.UTC(2026, 11, 22, 18, 33), S = NOW / 1000, AGO = m => S - m * 60;
const tail = (id, more) => Object.assign({ id, name: id, os: "macOS", online: true, seen: null, expires: null, expired: false, way: "", self: false }, more);
const HOUSE = tail("house", { name: "House Mac mini", self: true });
const report = (id, more) => Object.assign({ id, name: id, at: AGO(1), cpu: 10, mem_total: 16 * 2 ** 30, mem_used: 8 * 2 ** 30, pressure: 1, disk_total: 5e11, disk_free: 3e11, boot: AGO(3000), os: "27.0", power: "mains" }, more);
const said = more => Object.assign({ ok: true, now: S, at: S, mac: { cpu: 12, os: "27.0", ram: { used_pct: 50, total_gb: 64, pressure: "normal" }, disk: { total_gb: 1000, free_gb: 600 }, boot_epoch: AGO(600) },
    tail: { state: "ok", machines: [HOUSE] }, checks: {}, cameras: [], reports: {}, trends: {}, setting: {} }, more);
const dev = (id, name, deviceTypeId, states, more) => Object.assign({ id, name, deviceTypeId, enabled: true, errorState: "", states: states || {} }, more);
const plug = (id, name, w, on = true) => dev(id, name, "relay", { onOffState: on, powerWatts: w });
const COSTS = { ok: true, at: S, days: Array.from({ length: 30 }, (_, i) => `2026-${i < 8 ? 11 : 12}-${String(i < 8 ? 23 + i : i - 7).padStart(2, "0")}`),
    daily: Array.from({ length: 30 }, () => ({ kwh: 1, pence: 10 })), totals: {}, plugs: [{ id: 1, name: "Set plug", kwh: [1, 1, 7, 30], pence: [4, 10, 60, 294] }] };

const p0 = await open("devices.html", { before: AT_HOME, answers: { machines: said(), plugCosts: COSTS }, api: { getDevices: async () => [] } });
const V = p0.win.DevicesView, costs = p0.win.PlugsView.costs(COSTS);
const read = (machines, list = [], c = null) => V.read({ machines, list, costs: c }, NOW);
const card = (r, name) => r.shown.find(c => c.name === name);
const one = (node, more, id = node.id) => { const r = read(said(Object.assign({ tail: { state: "ok", machines: [HOUSE, node] } }, more))); return r.shown.find(c => c.key === "machine:" + id); };
const brief = c => [c.state, c.tone];
const rowOf = (c, name) => (c.rows.find(r => r[0] === name) || [])[1];

console.log("computers");
{
    checkEq("a laptop out of reach is asleep, not broken", brief(one(tail("macbook", { online: false, seen: AGO(63) }))), ["Asleep or off", ""]);
    checkEq("with when it was last heard", rowOf(one(tail("macbook", { online: false, seen: AGO(63) })), "Last heard"), "5:30pm");
    checkEq("a helper that reports is On, whatever Tailscale says", brief(one(tail("macbook", { online: false, seen: AGO(63) }), { reports: { macbook: report("macbook") } })), ["On", ""]);
    checkEq("a helper gone quiet on a laptop is no fault", brief(one(tail("macbook"), { reports: { macbook: report("macbook", { at: AGO(30), battery: 60 }) } })), ["Asleep, or its helper has stopped", ""]);
    const mute = one(tail("spare-mini"), { reports: { "spare-mini": report("spare-mini", { at: AGO(30) }) } });
    check("on a mini it is worth a look", mute.tone === "later" && /helper has said nothing since 6:03pm/.test(mute.note), mute.note);
    check("and old figures are not shown as new", !mute.bars.length && !mute.trend.length);
    const down = one(tail("spare-mini", { online: false, seen: AGO(63) }));
    checkEq("a mini that does not answer is a fault", brief(down), ["Not answering", "bad"]);
    check("and says since when", /does not answer since 5:30pm/.test(down.note), down.note);
    const nas = { setting: { machines: { nas: { kind: "nas" } } } };
    checkEq("home answers, Tailscale does not", brief(one(tail("nas", { online: false }), { ...nas, checks: { nas: true } })), ["On", "later"]);
    checkEq("Tailscale answers, home does not", brief(one(tail("nas"), { ...nas, checks: { nas: false } })), ["On", "later"]);
    checkEq("neither", brief(one(tail("nas", { online: false }), { ...nas, checks: { nas: false } })), ["Not answering", "bad"]);
    checkEq("Tailscale unread claims nothing of a NAS", brief(one(tail("nas", { online: null }), nas)), ["Not known", ""]);
    checkEq("a phone out of touch is quiet", brief(one(tail("jo-phone", { os: "iOS", name: "localhost", online: false, seen: AGO(60) }))), ["Out of touch", ""]);
    checkEq("a phone that gives no name takes its address's", one(tail("jo-iphone", { os: "iOS", name: "localhost" })).name, "Jo iPhone");
    const ends = one(tail("nas", { expires: S + 5 * 86400 }), nas);
    check("a sign-in that is about to end is told in time", ends.tone === "later" && /ends on|ends at/.test(ends.note), ends.note);
    checkEq("on a laptop it is not", one(tail("macbook", { expires: S + 5 * 86400 })).tone, "");
    checkEq("a full disk", brief(one(tail("macbook"), { reports: { macbook: report("macbook", { disk_free: 2e10 }) } })), ["On", "bad"]);
    checkEq("a low battery on the mains is no matter", ["battery", "mains"].map(power => one(tail("macbook"), { reports: { macbook: report("macbook", { battery: 9, power }) } }).tone), ["later", ""]);
    const bare = one(tail("macbook"), { reports: { macbook: { id: "macbook", at: AGO(1) } } });
    checkEq("a reading that is missing is no bar", bare.bars, []);
    const two = read(said({ tail: { state: "ok", machines: [HOUSE, tail("macbook-m1", { name: "Jo" })] }, reports: { "jos-laptop": report("jos-laptop") }, setting: { machines: { "macbook-m1": { name: "Jo\u2019s laptop", report: "jos-laptop" } } } }));
    checkEq("a Mac under two names is one card", two.shown.filter(c => c.group === "computers").map(c => c.name), ["House Mac mini", "Jo\u2019s laptop"]);
    checkEq("without Tailscale, this Mac and those with a helper", read(said({ tail: { state: "none", machines: [] }, reports: { attic: report("attic") } })).shown.map(c => [c.name, c.state, c.rows.some(r => r[0] === "Tailscale")]), [["This Mac", "On", false], ["Attic", "On", false]].sort((a, b) => 0));
    checkEq("Tailscale off here is worth a look", brief(card(read(said({ tail: { state: "off", machines: [HOUSE, tail("macbook", { online: null })] } })), "House Mac mini")), ["On", "later"]);
    checkEq("off with nothing that goes by it is nobody\u2019s fault", card(read(said({ tail: { state: "off", machines: [] } })), "This Mac").tone, "");
    const kinds = [["dominics-imac", "Dominic's iMac", "macOS"], ["jonas-pc", "JONAS-PC", "windows"], ["thinkpad", "thinkpad", "linux"], ["den-tv", "Den", "tvOS"]];
    checkEq("Dominic, Jonas, a Linux laptop and an Apple TV are not meant to be on", kinds.map(([id, name, os]) => one(tail(id, { name, os, online: false })).tone), ["", "", "", ""]);
    checkEq("a NAS and a server by their names are", ["attic_nas", "media-server", "macmini", "truenas", "mynas", "homeserver", "server2", "Macmini2", "M4mini", "jos-mac-mini2", "homeassistant", "DS920"].filter(name => one(tail("x", { name, os: "linux", online: false })).tone !== "bad"), []);
    checkEq("Gemini and Anna\u2019s are not", ["gemini", "ananas", "annas-imac", "donnas-imac", "ninas-pc"].filter(id => one(tail(id, { name: id, os: "macOS", online: false })).tone), []);
    const late = online => { const r = read(said({ since: S - 30, tail: { state: "ok", machines: [HOUSE, tail("spare-mini", { online }), tail("macbook", { online })] }, reports: { "spare-mini": report("spare-mini", { at: AGO(11) }), macbook: report("macbook", { at: AGO(11) }) } })); return ["machine:spare-mini", "machine:macbook"].map(k => brief(r.shown.find(c => c.key === k))); };
    checkEq("just after a start no helper is said to be silent", [late(true), late(null)], [[["On", ""], ["On", ""]], [["Not known", ""], ["Not known", ""]]]);
    const quiet = { tail: { state: "none", machines: [] }, reports: { "spare-mini": report("spare-mini", { at: AGO(30) }) } };
    checkEq("a helper\u2019s silence alone is not a Mac that is down", brief(card(read(said(quiet)), "Spare Mini")), ["Not heard from", "later"]);
    checkEq("nor when Tailscale could not be asked", brief(one(tail("spare-mini", { online: null }), { reports: quiet.reports })), ["Not heard from", "later"]);
    const twins = [tail("mac-mini", { name: "Mac mini" }), tail("mac-mini-1", { name: "Mac mini", online: false })];
    const pair = r => read(said({ tail: { state: "ok", machines: [HOUSE, ...twins] }, reports: r })).shown.filter(c => /machine:mac-mini/.test(c.key)).map(c => [c.key, c.state, c.bars.length > 0]).sort();
    checkEq("two Macs of one name do not share a report", pair({ "mac-mini": report("mac-mini", { name: "Mac mini" }) }), [["machine:mac-mini", "On", true], ["machine:mac-mini-1", "Not answering", false]]);
    check("and one that could be either\u2019s is neither\u2019s", pair({ other: report("other", { name: "Mac mini" }) }).every(x => !x[2]));
    checkEq("the ways in are the Mac\u2019s own programs", one(tail("macbook")).open.map(o => o.href), ["vnc://macbook", "ssh://macbook"]);
    checkEq("and none for one that is out of reach", one(tail("macbook", { online: false })).open, []);
}

console.log("\nIndigo\u2019s devices");
{
    const ctl = dev(9, "Controller", "unifiController", { status: "Connected" });
    const ap = more => dev(10, "UniFi AP Hall U7-Pro", "unifiAP", Object.assign({ onOffState: true, apState: "Connected", cpuPct: 4, memPct: 40, numClients: 1, clientsJson: '[{"n":"Kitchen Echo","sig":-50}]' }, more));
    const only = (list, name) => card(read(said(), list), name);
    checkEq("an access point", [...brief(only([ctl, ap()], "Hall U7-Pro")), rowOf(only([ctl, ap()], "Hall U7-Pro"), "Joined to it")], ["On", "", "1 device"]);
    checkEq("one that is down", brief(only([ctl, ap({ onOffState: false, apState: "Disconnected" })], "Hall U7-Pro")), ["Disconnected", "bad"]);
    const lost = [{ ...ctl, states: { status: "Error" } }, ap({ onOffState: false })];
    checkEq("with the controller gone it is not known, and not blamed", brief(only(lost, "Hall U7-Pro")), ["Not known", ""]);
    check("and nothing is taken from its old list of who is joined", !only(lost, "Kitchen Echo"));
    checkEq("a speaker on the Wi-Fi", [only([ctl, ap()], "Kitchen Echo").state, rowOf(only([ctl, ap()], "Kitchen Echo"), "Wi-Fi")], ["On the Wi-Fi", "Hall, strong"]);
    const net = more => { const c = only([ctl, dev(14, "UniFi Gateway Router", "unifiGateway", { onOffState: true, gwState: "Connected", wan1Present: true, wan1Up: false, wan2Present: false, wan2Up: false, ...more })], "Router"); return [rowOf(c, "Internet"), c.tone]; };
    checkEq("the internet: up, down, on the mobile backup, no link state, no port", [{ wan1Up: true, wan1Summary: "WAN 1 is up" }, { wan1Summary: "WAN 1 is down" }, { wan1Summary: "WAN 1 is down", cellularPresent: true, cellularState: "CONNECTED" }, { wan1Summary: "WAN 1 is down", cellularPresent: true, cellularState: "disconnected" }, { wan1Summary: "WAN 1 is down", activeWan: "WAN 1", wan2Present: true, wan2Summary: "WAN 2 gives no link state" }, { wan1Summary: "WAN 1 gives no link state", activeWan: "WAN 1", wan2Present: true, wan2Summary: "WAN 2 is down" }, { wan1Summary: "WAN 1 is down", activeWan: "unknown", wan2Present: true, wan2Summary: "WAN 2 gives no link state" }, { wan1Summary: "WAN 1 gives no link state" }, { wan1Present: false }].map(net),
        [["Connected", ""], ["Down", "bad"], ["Cable down", "later"], ["Down", "bad"], ["Down", "bad"], ["Not known", ""], ["Not known", "later"], ["Not known", ""], [undefined, ""]]);
    const hub = more => dev(11, "Z2M Bridge (zigbee2mqtt_garage)", "z2mCoordinator", Object.assign({ status: "online", deviceCount: 6 }, more));
    checkEq("a Zigbee hub", brief(only([hub()], "Zigbee hub, garage")), ["On", ""]);
    checkEq("one that is offline", brief(only([hub({ status: "offline" })], "Zigbee hub, garage")), ["Not answering", "bad"]);
    checkEq("a lock with no reading is not Unlocked", only([dev(12, "Front Door", "zwLockType", {})], "Front Door").state, "Not known");
    checkEq("a disabled device has no card", only([dev(12, "Front Door", "zwLockType", { onOffState: true }, { enabled: false })], "Front Door"), undefined);
    checkEq("a battery whose link is down says no figure", [only([dev(13, "x", "sigenergyInverter", { modbusConnected: false, batterySoc: 50, batteryPowerWatts: 900 })], "Battery and solar")].map(c => [c.state, c.tone, c.bars.length])[0], ["Not answering", "later", 0]);
    checkEq("which way the battery goes", [900, -900, 10].map(w => only([dev(13, "x", "sigenergyInverter", { modbusConnected: true, batteryPowerWatts: w })], "Battery and solar").state), ["Charging at 900 W", "Giving 900 W", "Resting"]);
    const cams = said({ cameras: [{ name: "Drive", state: "ok", at: S }, { name: "Patio", state: "offline", at: AGO(63) }, { name: "Side", state: "unknown", at: null }] });
    checkEq("cameras", ["Drive camera", "Patio camera", "Side camera"].map(n => brief(card(read(cams), n))), [["On", ""], ["Not answering", "bad"], ["Not looked at lately", ""]]);
}

console.log("\nmedia, plugs and what they cost");
{
    const sets = [plug(1, "Den TV Plug", 80), plug(2, "Sonos Plug", 2), plug(3, "HomePod Plug", 0, false), plug(4, "Freezer Plug", 90), dev(5, "Hall Speaker Plug", "relay", { onOffState: true, powerWatts: 3, deviceOnline: false })];
    const r = read(said(), sets, costs), at = n => card(r, n);
    checkEq("found by name, and by a plug that measures", r.shown.filter(c => c.group === "media").map(c => [c.name, c.state]), [["Den TV", "On"], ["Sonos", "Standing by"], ["HomePod", "Off at its plug"], ["Hall Speaker", "Not answering"]]);
    checkEq("a set that is off at the wall is no fault", at("Hall Speaker").tone, "");
    checkEq("no watts are claimed for a plug that is off", at("HomePod").watts, null);
    checkEq("by the finished day: 294p less today\u2019s 4p, over 29 days", [at("Den TV").perDay, V.costWords(at("Den TV"))], [10, "80 W now, about 10p a day"]);
    checkEq("no cost is not nought", [at("Sonos").perDay, V.costWords(at("Sonos"))], [null, "2 W now"]);
    const mine = said({ setting: { hide: ["homepod"], things: [{ name: "Den", group: "media", kind: "tv", devices: [1, 2] }, { name: "Freezer", group: "home", kind: "fridge", devices: [4] }, { name: "Again", group: "media", devices: [1] }] } });
    const m = read(mine, sets, costs);
    checkEq("Settings names, joins and hides", m.shown.filter(c => c.group !== "computers").map(c => [c.name, c.watts]), [["Den", 82], ["Freezer", 90], ["Again", null], ["Hall Speaker", null]]);
    checkEq("and no meter is paid for twice", [card(m, "Den").perDay, card(m, "Again").perDay], [10, null]);
    const gone = read(mine, [plug(1, "Den TV Plug", 80)].concat(dev(4, "Freezer Plug", "relay", { onOffState: true, powerWatts: 90, deviceOnline: false })));
    checkEq("a freezer that cannot be reached is worth a look", brief(card(gone, "Freezer")), ["Not answering", "later"]);
    const cold = t => card(read(said({ setting: { things: [{ name: "Freezer", group: "home", kind: "fridge", ...t }] } }), [plug(4, "Freezer Plug", 0, false)]), "Freezer");
    checkEq("a freezer switched off at its plug is a fault, however it is named", [{ devices: [4] }, { plug: 4 }].map(t => brief(cold(t))), [["Off at its plug", "bad"], ["Off at its plug", "bad"]]);
    const mixed = (t, on, more) => brief(card(read(said({ setting: { things: [{ name: "Freezer", group: "home", kind: "fridge", ...t }] } }), [plug(4, "Freezer Plug", on ? 90 : 0, on), dev(6, "Freezer Door", "contact", { onOffState: false }, { class: "indigo.SensorDevice" }), dev(7, "Freezer Temperature", "t", { temperature: -18 }, { class: "indigo.SensorDevice" })]), "Freezer"));
    checkEq("a shut door is not a plug that is off", mixed({ devices: [6], plug: 4 }, true), ["Cooling", ""]);
    checkEq("nor does a thermometer hide one that is", [{ devices: [7], plug: 4 }, { devices: [7, 4] }].map(t => mixed(t, false)), [["Off at its plug", "bad"], ["Off at its plug", "bad"]]);
    const split = card(read(said({ setting: { things: [{ name: "Freezer", group: "home", kind: "fridge", devices: [30, 31] }] } }), [dev(30, "Relay", "r", { onOffState: false }), dev(31, "Meter", "m", { powerWatts: 0 })]), "Freezer");
    checkEq("a relay that is off, with a meter of its own", brief(split), ["Off at its plug", "bad"]);
    const tv = t => card(read(said({ setting: { things: [{ name: "Den", group: "media", kind: "tv", wifi: "Den TV", ...t }] } }), [dev(9, "Controller", "unifiController", { status: "Connected" }), dev(10, "UniFi AP Hall U7", "unifiAP", { onOffState: true, apState: "Connected", clientsJson: '[{"n":"Den TV","sig":-50}]' }), plug(20, "Relay", 90), plug(21, "Meter", 90)]), "Den");
    checkEq("on the Wi-Fi though its plug is gone, and never paid for twice", [tv({ plug: 99 }).state, tv({ devices: [20], plug: 21 }).watts], ["On the Wi-Fi", 90]);
    checkEq("a number that Indigo does not know is not well", cold({ devices: [99] }).state, "Not known");
    checkEq("a new plug is judged by its own days", V.perDay([1], { ...costs, plugs: [{ ...costs.plugs[0], sinceDay: "2026-12-20" }] }), 145);
}

console.log("\nthe head of the page");
{
    const a = (m, l, o) => { const x = V.answer(read(m, l), o); return x && x.title; };
    checkEq("nothing yet", V.answer(V.read({}, NOW), {}), null);
    checkEq("all well", a(said()), "Every device is well.");
    checkEq("not when a part is missing", a(said(), null), "Nothing wrong in what could be read.");
    const down = tail("spare-mini", { online: false }), full = { reports: { macbook: report("macbook", { disk_free: 9e10 }) } };
    checkEq("one fault is named", a(said({ tail: { state: "ok", machines: [HOUSE, down] } })), "Spare Mini needs attention.");
    const r = read(said({ tail: { state: "ok", machines: [HOUSE, tail("macbook"), down] }, ...full }));
    checkEq("the worst first, and only there", [r.trouble.map(c => c.name), r.groups.flatMap(g => g.cards.map(c => c.name))], [["Spare Mini", "MacBook"], ["House Mac mini"]]);
    check("a failed first question", /could not be read/.test(V.answer(V.read({}, NOW), { err: failed("HTTP 500", 500) }).title));
}

console.log("\nthe page");
{
    const evil = said({ tail: { state: "ok", machines: [HOUSE, tail("x1", { name: "<img src=x>" })] }, trends: { "": [1, 2, 3, 4, 5, 6].map(i => [i, i * 5, null]) } });
    const p = await open("devices.html", { before: AT_HOME, answers: { machines: evil, plugCosts: COSTS }, api: { getDevices: async () => [plug(1, "Den TV Plug", 80)] } });
    await p.poll(); await settle();
    const html = p.html("parts");
    check("it draws", /House Mac mini/.test(html), html.slice(0, 300));
    check("a name is words, never a page", !html.includes("<img") && html.includes("&lt;img"));
    check("a picture for each, and a small chart", /class="v-pic"/.test(html) && /class="v-line"/.test(html));
    check("no Mac\u2019s programs are offered where there is no Mac", !/vnc:|ssh:/.test(html));
    checkEq("the helper\u2019s line is not asked for until it is wanted", p.sent.filter(x => x[1] && x[1].helper).length, 0);
    p.answers.machines = q => (q.helper ? { ok: true, line: "curl it | sh" } : evil);
    await p.el("show").click(); await settle();
    check("then it is shown, with how to take it off", /curl it \| sh/.test(p.html("helper-in")) && /remove/.test(p.html("helper-in")));
    checkEq("it asks and never sends a command", [...new Set(p.sent.map(x => x[0]))].filter(n => !["machines", "plugCosts"].includes(n)), []);
    const far = await open("devices.html", { before: AT_HOME, answers: { machines: Object.assign(failed("HTTP 403", 403), { body: { reason: "reflector_blocked" } }), plugCosts: COSTS }, api: { getDevices: async () => [plug(1, "Den TV Plug", 80)] } });
    await far.poll(); await settle();
    check("over the Reflector nothing is shown", /not shown over the Indigo Reflector/.test(words(far.el("ans-title"))) && far.el("parts").hidden && far.el("helper").hidden);
    far.answers.machines = failed("HTTP 500", 500); await far.poll(); await settle();
    check("nor after another kind of failure", /not shown over/.test(words(far.el("ans-title"))) && far.el("parts").hidden);
    const out = await open("devices.html", { before: win => { win.location.hostname = "example.indigodomo.net"; }, answers: { machines: said() }, api: { getDevices: async () => [plug(1, "Den TV Plug", 80)] } });
    check("at the Reflector\u2019s own address nothing is even asked", /not shown over/.test(words(out.el("ans-title"))) && !out.sent.length && !out.polls.length);
    const first = await open("devices.html", { before: AT_HOME, answers: {}, api: { getDevices: async () => [plug(1, "Den TV Plug", 80)] } });
    check("and nothing before the plugin has spoken", !/Den TV/.test(first.html("parts") || ""));
    const g = await open("devices.html", { before: AT_HOME, config: { apiKey: "" }, store: { dash_guest: "made-up" }, answers: {} });
    await g.poll();
    checkEq("a guest is told, and nothing is asked", [words(g.el("ans-title")), g.sent.length], ["This page needs the house\u2019s own key.", 0]);
}
done();
