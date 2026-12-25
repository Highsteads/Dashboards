// Filename:    test_wifi_view.mjs
// Description: Wi-Fi and an access point in the new look (3.115.0): the words
//              and rows that wifi-view.js makes of UniFi Health's devices, and
//              the two pages that draw them. Each answer at the head by its own
//              made-up house; nothing called working over readings that have
//              stopped; advice never a fault; the scores' two lines at 80 and
//              70; no figure in green and other people's networks in one ink;
//              the pages send nothing; and every line that the pages of before
//              gave, found again on these.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_wifi_view.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { read } from "./lib/navpage.mjs";
import { open, words } from "./lib/syspage.mjs";

const AT = Date.UTC(2026, 11, 24, 21, 19);
const HUB = (states, more) => ({ id: 1, name: "Controller", deviceTypeId: "unifiController", enabled: true, errorState: "", lastChanged: "2026-12-24T21:19:00",
    states: { status: "Connected", numAPs: 2, numClients: 73, numWireless: 51, numWired: 22, numLegacyClients: 2, worstApUtilisation: 55, auditIssues: 2, apsNeedingUpdate: 1, wanStatus: "ok", wanIp: "192.0.2.1", speedtestDown: 512.3, speedtestUp: 110,
        speedtestStatus: "Success", speedtestAgeHours: 15, internetLatencyMs: 10, gatewayCpu: 17, gatewayMem: 70, wifiGenJson: '{"7":1,"6":4,"5":2,"4":40,"legacy":2}', worstClientsJson: '[{"n":"Tablet","sat":61,"sig":-70,"ap":"UniFi AP Shed"}]',
        rfJson: '{"ch24":{"1":25,"6":46,"11":8}}', ...states }, ...more });
const AP = (id, name, states, more) => ({ id, name: "UniFi AP " + name, deviceTypeId: "unifiAP", enabled: true, errorState: "", onState: true, address: "02:00:5e:00:00:01", lastChanged: "2026-12-24T21:19:00", lastSuccessfulComm: "2026-12-24T21:19:00",
    states: { apModel: "Model A", uplinkType: "wire", auditFlags: "", numClients: 15, uptimeSeconds: 9 * 86400 + 5000, rebooted: false, band24Channel: "6", band24Width: 20, band24Utilisation: 26, band24Satisfaction: 97, band24Clients: 14, band24TxPower: "auto", band24MinRssiOn: false,
        band5Channel: "44", band5Width: 160, band5Utilisation: 55, band5Satisfaction: 88, band5Clients: 1, band6Channel: "", firmwareVersion: "6.7.8", firmwareUpgradable: false, cpuPct: 1, memPct: 36, uplinkSpeedMbps: 1000, uplinkMaxMbps: 1000, uplinkUnderspeed: false,
        uplinkDevice: "Shed Switch ", uplinkPort: 5, neighbourCount: 3, loadAvg1: 3, throughputKbps: 24, clientsJson: '[{"n":"Shed Plug","b":"2.4","sat":100,"sig":-44},{"n":"Tablet","b":"5","sat":61,"sig":-70}]', ...states }, ...more });
const V = (await open("wifi.html", { at: AT })).win.WifiView;
const answer = list => { const r = V.read(list, AT); return [r.title, r.tone]; };
const two = [AP(5, "Shed U8-Z"), AP(6, "Barn")];

console.log("the answer at the head of Wi-Fi");
checkEq("all is well", [...answer([HUB(), ...two]), V.read([HUB(), ...two], AT).line], ["The internet and the Wi-Fi are working", "", "51 devices on Wi-Fi, 22 by cable, 2 access points."]);
checkEq("a controller that does not send the internet's state: only the Wi-Fi is spoken for", [undefined, "unknown", "warning", ""].map(wanStatus => answer([HUB({ wanStatus }), ...two])[0]), Array(4).fill("The Wi-Fi is working"));
checkEq("the internet down, in each of the router's words", ["error", "offline", "Down"].map(wanStatus => answer([HUB({ wanStatus }), ...two])), Array(3).fill(["The internet is down", "bad"]));
checkEq("one access point down, called by its model where its name has it", [answer([HUB(), AP(5, "Shed U8-Z", {}, { onState: false }), two[1]]), answer([HUB(), two[0], AP(6, "Barn", {}, { onState: false })])], [["The Shed U8-Z is offline", "bad"], ["The Barn access point is offline", "bad"]]);
checkEq("two", answer([HUB(), ...two.map(d => ({ ...d, onState: false }))]), ["2 access points are offline", "bad"]);
checkEq("one that cannot be read", answer([HUB(), two[0], AP(6, "Barn", {}, { errorState: "no reading" })]), ["The Barn access point cannot be read", "later"]);
for (const [what, hub, line] of [["switched off in Indigo", HUB({}, { enabled: false }), "The controller is switched off in Indigo, last read 9:19pm."], ["in error", HUB({}, { errorState: "x" }), "The controller is in error, last read 9:19pm."], ["not answering", HUB({ status: "Sign-in refused" }), "The controller is not answering, last read 9:19pm."]]) {
    const r = V.read([hub, ...two.map(d => ({ ...d, onState: false }))], AT);
    checkEq(`a controller ${what}: said at the head, and its access points are not blamed`, [r.title, r.tone, r.line, r.aps.map(a => a.say + a.tone)], ["The Wi-Fi readings have stopped", "later", line, ["later", "later"]]);
    check("and nothing is called working or offline", !/working|online|offline/i.test(JSON.stringify([r.title, r.line, r.note, r.internet, r.aps])));
}
checkEq("no UniFi Health", [answer([]), V.read([], AT).line], [["No Wi-Fi readings yet", "later"], "They come from the UniFi Health plugin, which has no devices in Indigo."]);
checkEq("access points with no controller, and a controller with none", [V.read(two, AT).title, V.read(two, AT).line, V.read(two, AT).internet, V.read([HUB({ numAPs: 0 })], AT).line, answer([HUB({ numAPs: 0 })])], ["The Wi-Fi is working", "30 devices on Wi-Fi, 2 access points.", null, "51 devices on Wi-Fi, 22 by cable.", ["The internet is working", ""]]);
checkEq("a router's own error is not the internet being down", [answer([HUB({ gatewayCpu: 99, gatewayMem: 99, speedtestStatus: "Error" }), ...two])[0], V.read([HUB({ speedtestStatus: "Error" })], AT).internet.say], ["The internet and the Wi-Fi are working", "The last speed test failed."]);

{
    const off = two.map(d => ({ ...d, enabled: false })), r = V.read([HUB(), ...off], AT);
    checkEq("every access point switched off in Indigo: the Wi-Fi is not spoken for", [r.title, r.tone, r.note], ["The internet is working", "", "No access point is being read, so this page cannot speak for the Wi-Fi."]);
    checkEq("nor the internet, where the router does not say", [answer([HUB({ wanStatus: "" }), ...off]), answer(off)], Array(2).fill(["No access point is being read", "later"]));
    checkEq("one of them still read is enough", answer([HUB(), two[0], off[1]])[0], "The internet and the Wi-Fi are working");
    const second = more => HUB({ status: "Connected", ...more.states }, { id: 2, name: "Barn Controller", ...more });
    checkEq("a second controller that is not answering, or in error, is named at the head", [answer([HUB(), second({ states: { status: "Sign-in refused" } }), ...two]), answer([HUB(), second({ errorState: "x" }), ...two])], [["Barn Controller is not answering", "later"], ["Barn Controller is in error", "later"]]);
    checkEq("a second one that answers, or is switched off, is not", [answer([HUB(), second({}), ...two])[0], answer([HUB(), second({ enabled: false }), ...two])[0]], Array(2).fill("The internet and the Wi-Fi are working"));
    checkEq("an access point that is down comes before it", answer([HUB(), second({ errorState: "x" }), two[0], { ...two[1], onState: false }])[0], "The Barn access point is offline");
}

console.log("\nUniFi Health itself has stopped (3.115.0)");
{
    // It asks every minute as it comes, and every hour at the longest.
    const old = (min, list) => { const t = new Date(AT - min * 60000).toISOString().slice(0, 19); return list.map(d => ({ ...d, lastChanged: t, lastSuccessfulComm: t })); };
    const house = [HUB(), ...two], ask = list => { const r = V.read(list, AT); return [r.title, r.tone, r.line]; };
    checkEq("two hours is within what it may be set to", ask(old(120, house))[0], "The internet and the Wi-Fi are working");
    checkEq("three hours is not", ask(old(180, house)), ["The Wi-Fi readings have stopped", "later", "UniFi Health has sent nothing new, last read 6:19pm."]);
    const r = V.read(old(180, house), AT);
    check("and nothing on the page is called working", !/working|online/i.test(JSON.stringify([r.title, r.line, r.note, r.internet, r.aps])) && r.aps.every(a => a.state === "stopped") && r.internet.figs.every(f => f[2] === "later"), JSON.stringify(r.aps));
    checkEq("one device of its that is new is enough, whichever it is", [ask([...old(180, house), { id: 9, name: "Switch", deviceTypeId: "unifiSwitch", enabled: true, states: {}, lastChanged: "2026-12-24T21:18:00" }])[0], ask([...old(180, [HUB()]), ...two])[0]], Array(2).fill("The internet and the Wi-Fi are working"));
    checkEq("another plugin's device is not one of its", ask([...old(180, house), { id: 9, name: "Lamp", deviceTypeId: "lamp", enabled: true, states: {}, lastChanged: "2026-12-24T21:18:00" }])[0], "The Wi-Fi readings have stopped");
    checkEq("a reading that came and changed nothing is a reading", ask(old(180, house).map(d => ({ ...d, lastSuccessfulComm: "2026-12-24T21:18:00" })))[0], "The internet and the Wi-Fi are working");
    checkEq("access points without a controller", ask(old(180, two)), ["The Wi-Fi readings have stopped", "later", "UniFi Health has sent nothing new, last read 6:19pm."]);
    checkEq("no time at all is not an old one", ask(house.map(d => ({ ...d, lastChanged: "", lastSuccessfulComm: "" })))[0], "The internet and the Wi-Fi are working");
    // A list that this browser kept from the morning was new when it was read.
    checkEq("a list kept from before is judged by when it was read", ask(Object.assign(old(180, house), { readAt: AT - 179 * 60000 }))[0], "The internet and the Wi-Fi are working");
    const one = V.point(5, old(180, house), AT);
    checkEq("the page of one says the same", [one.title, one.tone, one.line], ["Its readings have stopped", "later", "UniFi Health has sent nothing new, last read 6:19pm."]);
}

console.log("\nscores, and what is only advice");
checkEq("69, 70, 79 and 80", [69, 70, 79, 80].map(V.tools.scoreTone), ["bad", "later", "later", ""]);
{
    const old = AP(5, "Shed", { auditFlags: "2.4GHz width 40MHz (use 20), 2.4GHz TX power High, 2.4GHz min-RSSI off, 2.4GHz ch6 shared by 3 APs, 2.4GHz util 75%", band24Utilisation: 80, band5Utilisation: 72, uplinkMaxMbps: 2500, uplinkUnderspeed: true, firmwareUpgradable: true, memPct: 91, neighbourCount: 32, rebooted: true });
    const r = V.read([HUB(), old], AT);
    checkEq("everything worth a look one day, in whole words, and none of it at the head", [r.title, r.tone, r.look[0].say], ["The internet and the Wi-Fi are working", "", ["It has just restarted", "2.4 GHz width 40 MHz, and 20 is better", "2.4 GHz transmit power high", "2.4 GHz does not turn weak signals away",
        "2.4 GHz channel 6 shared by 3 access points", "2.4 GHz channel is 75% busy", "5 GHz channel is 72% busy", "Its cable link runs at 1000 Mbps and it can do 2500", "A firmware update is ready", "Memory 91% full", "32 neighbours on its 2.4 GHz channel"]]);
    const one = V.point(5, [HUB(), old], AT);
    checkEq("a slower cable is a note on its own page", [one.title, one.tone, one.note], ["The Shed access point is working", "", "It has just restarted. Its cable link runs at 1000 Mbps and it can do 2500."]);
    checkEq("nothing to look at", V.read([HUB({ apsNeedingUpdate: 0 }), ...two], AT).look, []);
    checkEq("the controller's own count of updates, where no access point says it is the one", V.read([HUB(), ...two], AT).look, [{ name: "Firmware", say: ["1 access point has an update ready"] }]);
}

console.log("\nan access point");
const point = (states, more, hub = HUB()) => V.point(5, [hub, AP(5, "Loft U9-X", states, more)], AT);
checkEq("working", [point().title, point().line, point().note], ["The Loft U9-X is working", "15 devices, up 9 days.", ""]);
{
    const off = point({}, { onState: false, lastChanged: "2026-12-24T18:19:00" });
    checkEq("offline: since when, and nobody on it", [off.title, off.tone, off.line, off.clients], ["The Loft U9-X is offline", "bad", "It stopped answering 3 hours ago.", null]);
    const gone = point({}, {}, HUB({ status: "gone" }));
    checkEq("the controller away: it is not blamed on the access point", [gone.title, gone.line, /error/i.test(gone.note)], ["Its readings have stopped", "The controller is not answering, last read 9:19pm.", false]);
    checkEq("its own error, and its own switch", [point({}, { errorState: "no reading" }).line, point({}, { errorState: "no reading" }).note, point({}, { enabled: false }).line],
        ["UniFi Health cannot read it, last read 9:19pm.", "The figures below are from then. It reports an error: no reading.", "It is switched off in Indigo, last read 9:19pm."]);
    checkEq("no such device, one that is something else, and one that has gone", [V.point(9, two, AT).line, V.point(1, [HUB()], AT).line, V.point(9, two, AT, true).line],
        ["It may have been removed. See all of them on Wi-Fi.", "The device at this address is not a UniFi access point.", "The controller no longer reports this access point."]);
}
checkEq("a band that nobody is on has no score, whatever it kept", point({ band5Clients: 0 }).bands.map(b => [b.name, b.devices, b.score]), [["2.4 GHz", "14 devices", 97], ["5 GHz", "No devices", null]]);
checkEq("an access point with nothing to change", [point().settings, V.point(5, [AP(5, "Shed")], AT).title], [[], "The Shed access point is working"]);

{
    const dark = { band5TxPower: "disabled", band5Clients: 0, band5Utilisation: 80 }, b = point(dark).bands;
    checkEq("a band whose radio is switched off says so, and nothing else", b[1], { name: "5 GHz", busy: null, busyWords: "Switched off", tone: "", channel: "", devices: "", score: null, scoreTone: "", more: [] });
    checkEq("in capitals, or without a channel, too", [point({ band5TxPower: "DISABLED" }).bands[1].busyWords, point({ ...dark, band5Channel: "" }).bands[1].busyWords], ["Switched off", "Switched off"]);
    check("and its channel is not called busy", !/5 GHz/.test(JSON.stringify(V.read([HUB(), AP(5, "Shed", dark)], AT).look)) && /5 GHz channel is 80% busy/.test(JSON.stringify(V.read([HUB(), AP(5, "Shed", { ...dark, band5TxPower: "auto" })], AT).look)));
}

console.log("\nwhat the pages draw");
async function page(file, list, search = "") {
    let give;
    const asked = [], p = await open(file, { at: AT, search, api: { onAuthFailure() {}, observeAll(cb) { give = cb; }, getDevice: async id => { asked.push(id); return list.find(d => d.id === id); } } });
    give(list);
    return Object.assign(p, { give, asked: asked });
}
const LIST = [HUB(), AP(5, "Shed", { auditFlags: "5GHz TX power High", uplinkMaxMbps: 2500, uplinkUnderspeed: true, firmwareUpgradable: true }), AP(6, "Barn", {}, { onState: false, lastChanged: "2026-12-24T20:19:00" })];
{
    const p = await page("wifi.html", LIST), t = words(p.el("content"));
    const LINES = { "the speeds and the delay": /512\.3 Mbps down 110 Mbps up 10 ms delay Tested 15 hours ago\./, "how many devices, and how": /51 devices on Wi-Fi, 22 by cable, 2 access points\./, "each access point": /Barn Offline, stopped answering 1 hour ago Shed 15 devices/,
        "the weakest, where it is and its signal": /Tablet Shed 61 .*Signal, Tablet \u221270 dBm/, "what the score is": /The score is the controller\u2019s own, out of 100\..*A signal is stronger the nearer it is to nought\./, "the kinds of Wi-Fi": /Wi-Fi 7 1 Wi-Fi 6 4 Wi-Fi 5 2 Wi-Fi 4 40 Older \(a, b or g\) 2/,
        "the older devices": /2 older devices slow 2\.4 GHz down\./, "the neighbours": /Channel 1 25 Channel 6 46 Channel 11 8 79 networks nearby\./, "which channels are best": /Your access points do best on the quietest of 1, 6 and 11\./, "a setting to look at": /5 GHz transmit power high/, "a slower cable": /Its cable link runs at 1000 Mbps and it can do 2500/,
        "firmware": /A firmware update is ready/, "the controller": /Controller Connected/, "the public address": /Public address 192\.0\.2\.1/, "the router": /Router\u2019s processor 17% Router\u2019s memory 70%/, "the busiest channel": /Busiest channel 55%/, "settings to check": /Settings to check 2 Firmware updates ready 1/ };
    for (const [what, line] of Object.entries(LINES)) check("still there: " + what, line.test(t), t);
    checkEq("the access points come straight after the internet", p.all("#parts section").map(s => s.id), ["internet", "points", "weakest", "strong", "uses", "neighbours"]);
    checkEq("other people's networks are in one ink", [...new Set(p.all("#neighbours i").map(i => i.className + (i.style.background || i.style["--k"] || "")))], [""]);
    checkEq("a fold opens closed, and says how much is in it", [p.el("wf-look").open, p.el("look-count").textContent, p.el("wf-technical").open], [false, "3", false]);
    p.el("wf-look").open = true;
    for (let i = 0; i < 3; i++) p.give(JSON.parse(JSON.stringify(LIST)));
    check("one left open stays open through three polls", p.el("wf-look").open);
    checkEq("the page sends nothing", p.sent, []);
    // The weakest of a good lot is no weak one (3.115.0).
    check("the figures of a radio are under Technical alone", !/dBm|nought/.test(words(p.el("weakest"))) && /dBm.*nought/.test(words(p.el("technical"))), words(p.el("weakest")));
    checkEq("one weak connection: the list is open to see", [p.el("weakest").hidden, p.el("strong").hidden], [false, true]);
    const good = s => [HUB({ worstClientsJson: '[{"n":"Tablet","sat":80,"sig":-60,"ap":"Shed"},{"n":"Radio","sat":96,"sig":-50,"ap":"Barn"}]', ...s }), ...LIST.slice(1)];
    p.give([good({ numWireless: 4 })[0], AP(5, "Shed"), AP(6, "Barn")]);
    checkEq("none under 80: it says so, and the list is folded", [p.el("weakest").hidden, p.el("strong").hidden, p.el("wf-strong").open, words(p.el("strong"))], [true, false, false, "Weakest connections Every device has a strong connection. The two weakest Tablet Shed 80 Radio Barn 96 The score is the controller\u2019s own, out of 100."]);
    p.el("wf-strong").open = true;
    p.give(good({ worstClientsJson: '[{"n":"Tablet","sat":81,"sig":-60,"ap":"Shed"}]' }));
    check("one left open stays open when the scores change", p.el("wf-strong").open && /The weakest Tablet Shed 81/.test(words(p.el("strong"))));
    const some = [good()[0], AP(5, "Shed", { clientsJson: '[{"n":"Lamp","b":"5","sat":100,"sig":-44},{"n":"New","b":"5","sat":null,"sig":-50}]' }), AP(6, "Barn", { clientsJson: '[{"n":"Old","b":"5","sat":-1,"sig":-50}]' }, { onState: false })];
    p.give(some);
    check("one that the controller has not scored is not called strong, and is counted", /^Weakest connections Every device that has been measured has a strong connection\. The two weakest .* out of 100\. One device has not been measured yet\.$/.test(words(p.el("strong"))), words(p.el("strong")));
    p.give(good({ numWireless: 7 }));
    check("three that are on the Wi-Fi and in no list: only the measured are spoken for", /^Weakest connections Every device that has been measured has a strong connection\. .* out of 100\.$/.test(words(p.el("strong"))), words(p.el("strong")));
    p.give([...good({ numWireless: 2 }).slice(0, 1), AP(5, "Shed", { clientsJson: "[]" }, { errorState: "no answer" }), AP(6, "Barn")]);
    check("nor for those of an access point that cannot be read", /Every device that has been measured/.test(words(p.el("strong"))), words(p.el("strong")));
    p.give([good()[0], AP(5, "Shed", { clientsJson: '[{"n":"Lamp","b":"5","sat":null,"sig":-44},{"n":"New","b":"5","sat":null,"sig":-50}]' }), AP(6, "Barn")]);
    check("two not measured are told as two", / 2 devices have not been measured yet\.$/.test(words(p.el("strong"))), words(p.el("strong")));
    p.give(good({ status: "Sign-in refused" }));
    checkEq("nothing is called strong once the readings have stopped", [p.el("weakest").hidden, p.el("strong").hidden], [false, true]);
    p.give(good({ worstClientsJson: "[]" }));
    checkEq("a radio whose power somebody has set, and one that says nothing of either", [point({ band24TxPower: "High" }).bands[0].more, point({ band24TxPower: "", band24MinRssiOn: undefined }).bands[0].more], [["Its power is set to high.", "Does not turn away devices with a weak signal."], []]);
    checkEq("nor where nothing has a score", [p.el("weakest").hidden, p.el("strong").hidden], [true, true]);
    checkEq("each thing to look at is a line of a list", p.all("#look li").length, 3);
}
{
    const p = await page("wifi-ap.html", LIST, "?id=5"), t = words(p.el("content"));
    const LINES = { "who is on it": /Name Band Signal Score Tablet 5 GHz \u221270 dBm 61 Shed Plug 2\.4 GHz \u221244 dBm 100/, "each band": /2\.4 GHz 26% busy Channel 6, 20 MHz wide 14 devices, score 97 Sets its own power\. Does not turn away devices with a weak signal\. 5 GHz 55% busy/, "its settings": /Its radio settings 5 GHz transmit power high/,
        "the box": /Model Model A Firmware 6\.7\.8, an update is ready Processor 1% Memory 36% Moving now 24 kB a second Link speed 1000 of 2500 Mbps Connected to Shed Switch, port 5 Neighbours on its 2\.4 GHz channel 3/,
        "its names and numbers": /Name UniFi AP Shed Model Model A MAC 02:00:5e:00:00:01 Device ID 5 Link Wired Online Yes Restarted No Up for 9 days Load, last minute 3 Last heard 9:19pm Last changed 9:19pm/, "every reading by its own name": /band24MinRssiOn No/, "the raw record": /Show it as raw JSON/ };
    for (const [what, line] of Object.entries(LINES)) check("still there: " + what, line.test(t), t);
    check("the names of who is on it are not told twice", !/clientsJson/.test(t));
    check("names, addresses and numbers are in the closed part alone", !p.el("ap-technical").open && !/02:00|band24|Device ID/.test(["clients", "bands", "settings", "box", "ans-line", "ans-note"].map(i => words(p.el(i))).join(" ")));
    checkEq("a weak score is in red, a good one in plain ink", p.all("#clients td .d-b").map(n => [n.textContent, n.className]), [["61", "d-b w-bad"], ["100", "d-b"]]);
    checkEq("the page sends nothing, and reads no device until the raw record is opened", [p.sent, p.asked], [[], []]);
    p.run("toggleRaw()"); await p.poll();
    checkEq("then this one", p.asked, [5]);
}
{
    const on = [90, null, 62, 99, 85, 71, 97].map((sat, i) => ({ n: "Lamp " + (i + 1), b: "5", sat, sig: -50 }));
    const list = n => [HUB(), AP(5, "Shed", { clientsJson: JSON.stringify(on.slice(0, n)) })];
    const p = await page("wifi-ap.html", list(7), "?id=5"), names = () => p.all("#clients tbody tr").map(r => words(r.children[0]).replace("Lamp ", "")).join(), button = () => p.el("all-clients");
    checkEq("the five weakest first, and a way to the rest", [names(), button().textContent, button().getAttribute("aria-expanded")], ["3,6,5,1,7", "Show all 7", "false"]);
    await button().click();
    checkEq("all of them, one with no score last", [names(), button().textContent, button().getAttribute("aria-expanded")], ["3,6,5,1,7,4,2", "Show the first 5", "true"]);
    p.give(list(7).map(d => ({ ...d, states: { ...d.states, numClients: 8 } })));
    checkEq("it stays so when the next reading comes", names(), "3,6,5,1,7,4,2");
    p.give(list(5));
    checkEq("five are all shown, with no button", [names(), button()], ["3,5,1,4,2", null]);
}
{
    const p = await page("wifi-ap.html", [HUB(), AP(5, "Shed", { band5TxPower: "disabled", band5Clients: 0 })], "?id=5");
    check("a radio that is off is one line on its page", / Sets its own power\. Does not turn away devices with a weak signal\. 5 GHz Switched off$/.test(words(p.el("bands"))) && p.all("#bands .a-band")[1].querySelectorAll("p").length === 0, words(p.el("bands")));
}
{
    const odd = "<img src=x onerror=1> Lamp", list = [HUB({ worstClientsJson: JSON.stringify([{ n: odd, sat: 61, sig: -70, ap: odd }]) }, { name: odd }), AP(5, odd, { clientsJson: JSON.stringify([{ n: odd, b: "5", sat: 61, sig: -70 }]), uplinkDevice: odd, auditFlags: odd, uplinkMaxMbps: 2500, uplinkUnderspeed: true, firmwareUpgradable: true }), AP(6, odd, {}, { onState: false })];
    const p = await page("wifi.html", list), q = await page("wifi-ap.html", list, "?id=5");
    checkEq("a name with markup in it is words: an access point's, a device's, a setting's", [["points", "weakest", "look", "technical"].filter(i => !words(p.el(i)).includes(odd)), ["ans-title", "clients", "settings", "box", "technical", "readings"].filter(i => !words(q.el(i)).replace(/\s+/g, " ").includes(i === "settings" ? "img src=x" : odd))], [[], []]);
    checkEq("and makes no picture", [p.all("img").length, q.all("img").length], [0, 0]);
}
for (const f of ["wifi.html", "wifi-ap.html", "wifi-view.js", "system-health.html"]) {
    const s = read(f);
    check(f + ": no green, no typed colour, nothing of the old look", !/--good|--green|d-good|#[0-9a-f]{3,6}\b(?![^<]*<\/title>)(?=[;,)])/i.test(s) && !/dashboards-bridge|class="(?:[^"]* )?(?:card|hero|gauge|chip|badge|kv|ap|metric|pill)[ "]/.test(s));
    check(f + ": it asks for nothing but what it reads", !/turnOn|turnOff|indigo\.toggle|executeActionGroup|\/v2\/api\/command|method:/.test(s));
}
{
    const css = f => read(f).match(/<style>[\s\S]*?<\/style>/)[0].replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.trim()).filter(l => /^\.w-(later|bad|kvs)/.test(l)).join("\n");
    checkEq("what the two pages share is the same on both", css("wifi.html"), css("wifi-ap.html"));
}
done("wifi view");
