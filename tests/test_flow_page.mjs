// Filename:    test_flow_page.mjs
// Description: Power flow (flow.html), run whole with a stand-in for its
//              picture. The page opens on its first reading and waits for
//              nothing else (F-051); what comes later goes into the picture
//              that is there; an old reading has its time on it, in the
//              sentence, on the picture and in a window; no reading at all says
//              why; the taps go where they should; and nothing is asked while
//              the page is out of sight. What the picture itself does is in
//              test_flow_card.mjs; the sentence at the head is Energy's own
//              (test_energy_view.mjs), what the windows say is in
//              test_flow_popups.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_flow_page.mjs   (exit 0 = pass)

import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

// Tuesday 22 December 2026, midday at the house. A made-up house, round figures.
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0), MIN = 60000;
const status = (more = {}) => ({
    timestamp: "12:00:00", battery: { soc_pct: 60, power_w: -500, capacity_kwh: 30, soh_pct: 98 }, solar: { power_w: 1000, strings: [{ n: 1, label: "West", w: 400 }, { n: 2, label: "East", w: 600 }] },
    grid: { power_w: 0 }, home: { load_w: 1500 }, decision: { action: "self_consumption" }, tariff: { import_side: { now_p: 25 } }, today_summary: {}, ...more });
const lamp = { id: 7, name: "Test Lamp Plug", enabled: true, errorState: "", pluginId: "x", states: { powerWatts: 100 } };
const zappi = { id: 8, name: "Test Charger", enabled: true, errorState: "", pluginId: "com.clives.indigoplugin.zappi", deviceTypeId: "zappi",
                states: { online: true, lastReport: "2026-12-22T11:59:40", plugState: "charging", chargeState: "charging", chargePowerW: 900 } };
const PLUGIN_AWAY = 503, NEVER = new Promise(() => {});

/* What the browser does to <sigenergy-flow-card> once it knows what one is:
   here a stand-in that writes down what it is told. `told` is its log. */
const FRAME = `<script>
    window.customElements = { made: null, wait: [], get() { return this.made || undefined; }, whenDefined() { return this.made ? Promise.resolve() : new Promise(go => this.wait.push(go)); } };
    window.cards = []; window.dressed = [];
    Object.getPrototypeOf(document.body).replaceWith = function (n) { this.parentNode.insertBefore(n, this); this.remove(); };
    FlowLook.dress = root => { dressed.push(root); };
</script>`;
const PICTURE = `
    const upgrade = el => {
        const told = [];
        el.told = told;
        el.setConfig = c => {
            told.push("config " + c.pv_strings.join("+") + (c.home_entities.length ? " with " + c.home_entities.length : ""));
            el.config = c;
            const box = document.createElement("div");
            box.innerHTML = '<div class="node"><strong id="battery"></strong><small>Battery <button id="socButton"><span id="soc">60%</span></button></small></div><div class="node"><strong id="grid"></strong><small>Grid</small></div><div class="node" id="acNode"><strong id="ac"></strong><small>Charger</small></div><div class="node"><strong id="home"></strong></div>';
            box.getElementById = id => box.querySelector("#" + id);
            el.shadowRoot = box;
        };
        el._fitScene = () => { told.push("fitted"); };
        el.setLoads = l => { if (l.join() !== el.config.home_entities.join()) { el.config.home_entities = l; told.push("loads " + l.length); } };
        el.setAsOf = t => { if (t !== (el.asOf || "")) told.push(t ? "old, " + t : "live"); el.asOf = t; };
        Object.defineProperty(el, "hass", { set(h) { el.fed = h; told.push("fed"); } });
        cards.push(el);
        return el;
    };
    const plain = document.createElement;
    document.createElement = t => (t === "sigenergy-flow-card" ? upgrade(plain(t)) : plain(t));
    upgrade(document.getElementById("card"));
    customElements.made = upgrade;
    customElements.wait.forEach(go => go());`;

const HTML = read("flow.html").replace('<script src="flow-look.js"></script>', m => m + FRAME);
const page = (picture = `<script>(() => {${PICTURE}})();</script>`, before = "") => HTML.replace('<script src="sigenergy-flow-card.js"></script>', () => picture).replace(FRAME, FRAME + before);

/* A made-up plugin. `r` may be changed as a test goes on: live, plan, strings
   and history are what it answers, weather the file; a number is an HTTP
   status, a promise that never ends is no answer yet. With no plan (404) the
   sentence is what is happening, and needs no waiting for. */
async function open(r = {}, { html = page(), ...rest } = {}) {
    const says = Object.assign({ live: status(), plan: 404, strings: { hours: [] }, weather: NEVER }, r);
    const p = await openPage("flow.html", { html, at: NOW, ...rest,
        answer: (what, body) => {
            if (what === "weather.json") return says.weather;
            if (what === "solarStringHours") return says.strings;
            if (what !== "sigenApi") return 404;
            if (body.part === "live") return typeof says.live === "function" ? says.live() : says.live;
            return body.path === "plan" ? says.plan : 404;
        } });
    return Object.assign(p, { says,
        cards: () => p.win.cards, told: (n = 0) => (p.win.cards[n] || { told: [] }).told.join(", "),
        title: () => p.text("#ans-title"), line: () => p.text("#ans-line"), note: () => (p.one("#note").hidden ? "" : p.text("#note")),
        sees: () => ["shape", "card", "credit"].filter(id => !p.one("#" + id).hidden).join(),
        lives: () => p.asked.filter(a => a[0] === "sigenApi" && a[1].part === "live").length,
        async tap(id, how = "click") { const card = p.one("#card"), root = card.shadowRoot, path = []; for (let n = root.querySelector("#" + id); n; n = n.parentNode) path.push(n);
            p.doc.fire(card, how, { composedPath: () => [...path, card], ...(how === "keydown" ? { key: "Enter" } : {}) }); await p.pass(0); },
        window: () => (p.one("#pop").open ? [p.text("#pop-title"), p.text("#pop-sub"), ...p.all("#pop-lines li").map(l => l.words)] : null) });
}
const DOES = "Running the house on its own, and the solar is charging it at", GIVES = "Running the house on its own, supplying 500 W.";
const SAYS = "The sun and the battery are running the house.", SAID = "The sun and the battery were running the house at noon.";     // Energy's sentence, and the same of an old reading

console.log("\nIt opens on its first reading (F-051)");
{
    const p = await open();
    checkEq("the answer is there with the first reading", [p.title(), p.line()], [SAYS, "The battery is at 60%."]);
    checkEq("the picture waits a moment for the weather and the devices, in a place as large as it", [p.sees(), p.told()], ["shape", ""]);
    await p.pass(599);
    checkEq("and no longer than that", p.sees(), "shape");
    await p.pass(1);
    checkEq("the list of devices and the weather are still not here", [p.sees(), p.told()], ["card,credit", "config West+East, fed, fitted"]);
    checkEq("with what was read", ["sensor.sigen_plant_battery_power"].map(id => (p.cards()[0].fed.states[Object.keys(p.cards()[0].fed.states).find(k => /batter/.test(k) && /power/.test(k))] || {}).state), ["-500"]);
    await p.readings([lamp]);
    checkEq("the devices go into the picture that is there", p.told(), "config West+East, fed, fitted, fed, loads 1");
    await p.pass(5000);
    checkEq("and the next reading too", p.told().split(", ").slice(5).join(), "fed");
    checkEq("one picture, dressed once", [p.cards().length, p.win.dressed.length], [1, 1]);

    const q = await open({ weather: { now_icon: "01d", sunrise: NOW / 1000 - 9000, sunset: NOW / 1000 + 9000 } });
    checkEq("the weather alone is not all of it", q.sees(), "shape");
    await q.readings([lamp]);
    checkEq("with both it is drawn at once, and with what draws power in it", [q.sees(), q.told()], ["card,credit", "config West+East with 1, fed, fitted"]);
    const n = await open({ weather: 404 });
    await n.readings([]);
    checkEq("a house that keeps no weather waits for none", n.sees(), "card,credit");
}

console.log("\nIts own large file comes last");
{
    const p = await open({}, { html: page("") });
    checkEq("the questions are out before it", [...new Set(p.asked.map(a => a[0]))].sort(), ["sigenApi", "solarStringHours", "weather.json"]);
    await p.pass(8000);
    checkEq("the answer does not wait for it", [p.title(), p.sees()], [SAYS, "shape"]);
    p.run(`(() => {${PICTURE}})()`);
    await p.pass(0);
    checkEq("and the picture is there as soon as it is", [p.sees(), p.told()], ["card,credit", "config West+East, fed, fitted"]);
}

console.log("\nWhat changes while it is open");
{
    const p = await open();
    await p.readings([lamp, zappi]);
    await p.pass(600);
    p.says.live = status({ solar: { power_w: 1000, strings: [{ label: "West" }, { label: "East" }, { label: "South" }] } });
    await p.pass(5000);
    checkEq("another set of panels is another picture", [p.cards().length, p.told(1)], [2, "config West+East+South with 1, fed, fitted"]);
    checkEq("dressed too, in the place of the first", [p.win.dressed.length, p.all("sigenergy-flow-card").length, p.one("#card") === p.cards()[1]], [2, 1, true]);
    await p.tap("acNode");
    checkEq("and its taps work", p.went, "charger.html");
    checkEq("each reading that carries a tap has a name, a stop for the keyboard and a chevron",
            ["battery", "grid", "acNode"].map(id => { const n = id === "acNode" ? p.cards()[1].shadowRoot.querySelector("#acNode") : p.cards()[1].shadowRoot.querySelector("#" + id).closest(".node");
                return [n.getAttribute("role"), n.getAttribute("tabindex"), n.getAttribute("aria-label"), n.querySelectorAll(".go").length].join(); }),
            ["button,0,Battery: what it is doing and why,1", "button,0,Grid: prices now and today,1", "link,0,Car charger: open its page,1"]);
}

console.log("\nThe taps, and the two windows");
{
    const p = await open();
    await p.pass(600);
    checkEq("nothing is open", p.window(), null);
    await p.tap("battery");
    checkEq("the battery's", p.window().slice(0, 3), ["Battery 60%", "18.0 of 30.0 kWh stored", GIVES]);
    checkEq("with its ways on", p.all("#pop-links a").map(a => a.getAttribute("href") + " " + a.words), ["plan.html Battery plan", "battery.html Battery health"]);
    checkEq("and when it was read", p.text("#pop-age"), "SigenEnergyManager's reading at noon.");
    p.says.live = status({ battery: { soc_pct: 61, power_w: 2000, capacity_kwh: 30 } });
    await p.pass(5000);
    checkEq("it stays live while it is open", p.window().slice(0, 3), ["Battery 61%", "18.3 of 30.0 kWh stored", DOES + " 2 kW."]);
    await p.press(p.button("Close"));
    checkEq("the cross closes it", p.window(), null);
    await p.pass(5000);
    checkEq("and it stays closed", p.window(), null);
    await p.tap("grid", "keydown");
    checkEq("the grid's, by the keyboard", p.window().slice(0, 3), ["Barely using the grid", "", "A unit costs 25p to buy now."]);
    p.doc.fire(p.one("#pop"), "click", { clientX: 500, clientY: 500 });
    checkEq("a tap beside it closes it", p.window(), null);
    checkEq("the level beside the battery is words, and no button inside a button", [p.cards()[0].shadowRoot.querySelector("#battery").closest(".node").words, p.cards()[0].shadowRoot.querySelectorAll("button").length], ["Battery 60%", 0]);
    await p.tap("soc");
    checkEq("a tap on it is a tap on the battery", (p.window() || [])[0], "Battery 61%");
    await p.press(p.button("Close"));
    await p.tap("home");
    checkEq("so is the house", p.window(), null);
    p.doc.fire(p.one("#card"), "hass-more-info", { detail: { entityId: p.run("SigenFlowBridge.E.weather") } });
    checkEq("the weather is on its own page", p.went, "ecowitt.html");
    await p.tap("acNode", "keydown");
    checkEq("and so is the charger", p.went, "charger.html");
}

{
    // After a power cut the head has the hour at which selling may begin again, from the plan, and so has the window.
    const p = await open({ live: status({ power_cut: { lockout_active: true, export_suppressed: true, lockout_soc_floor: 85 } }), plan: { noSaleUntil: "2026-12-22T15:10:00Z" } });
    await p.pass(600); await p.tap("battery");
    checkEq("the battery's window gives the end of the hold on selling that the plan gives", p.window().filter(l => /sold|selling/.test(l)), ["Nothing is sold until 3:10pm, after the power cut."]);
}

console.log("\nReadings that stop");
{
    const p = await open();
    await p.pass(600);
    p.says.live = PLUGIN_AWAY;
    await p.pass(29000);
    checkEq("half a minute is no news", [p.title(), p.note(), p.told().includes("old")], [SAYS, "", false]);
    await p.pass(10000);
    const why = p.note().replace("The picture is from noon. ", "");
    check("then the picture has its time on it", p.told().endsWith("old, at noon") && p.note().startsWith("The picture is from noon. "), p.told() + " / " + p.note());
    check("and why, in a sentence", /^[A-Z][^0-9]*\.$/.test(why), why);
    await p.pass(90000);
    checkIs("a sentence of old readings is amber", p.one("#ans-title").className, "d-later");
    checkEq("after two minutes the sentence says so itself, and nothing says it twice", [p.title(), p.line(), p.note()],
            [SAID, "The battery was at 60%. " + why + " This page keeps asking.", ""]);
    await p.tap("battery");
    checkEq("a window begins with it", p.window()[2], "No new reading has come since noon. This is how it stood then.");
    // While the list of devices still comes it is not the house that is silent, and the line under the picture may not say so either.
    const q = await open(), heard = async ms => { for (let t = 0; t < ms; t += 10000) { await q.readings([lamp]); await q.pass(10000); } };
    await heard(10000);
    q.says.live = PLUGIN_AWAY;
    await heard(40000);
    const note = q.note();
    for (let t = 0; t < 90000; t += 10000) { q._good(); await q.pass(10000); }           // the same list again: nothing in it to draw
    checkEq("and both name the one that is silent", [note, q.line()], ["The picture is from noon. SigenEnergyManager is not answering.", "The battery was at 60%. SigenEnergyManager is not answering. This page keeps asking."]);
    checkEq("and has no second time", p.text("#pop-age"), "");
    p.says.live = status();
    await p.pass(5000);
    checkEq("and all of it goes when they are back", [p.title(), p.note(), p.told().endsWith("fed, live"), p.window()[2], p.text("#pop-age")], [SAYS, "", true, GIVES, "SigenEnergyManager's reading at noon."]);

    // SigenEnergyManager goes on answering for an inverter that does not, with what it read last.
    const at = m => "2026-12-22 " + m, silent = { id: 9, name: "Test Battery", enabled: true, errorState: "", lastChanged: at("11:15:00"), states: { batterySoc: 60, batteryPowerWatts: -500, homePowerWatts: 1500, pvPowerWatts: 1000, gridPowerWatts: 0 } };
    const frame = p => { const at = {}; p.live.forEach(([k, v]) => { at[k] = v; }); return at; };
    const s = await open({ live: status({ flags: { modbus_connected: false } }) }, { config: { sigenDeviceId: 9 } });
    for (let t = 0; t < 60000; t += 10000) { await s.readings([silent]); await s.pass(10000); }
    const marks = Object.keys(frame(s)).filter(k => k !== "power").map(k => (frame(s)[k] || {}).at || 0);
    checkEq("a silent inverter is not live, however often its last reading comes", [frame(s).power, Math.max(0, ...marks)], [{ at: Date.UTC(2026, 11, 22, 11, 15), stale: true }, 0]);
    s.says.live = status(); silent.lastChanged = at("12:01:00");
    await s.readings([silent]); await s.pass(5000);
    checkEq("it answers again: live", [frame(s).power, Object.values(frame(s)).filter(Boolean).map(v => v.stale)], [null, [false]]);
    // And a house with no answer at all: the list that the tab had kept has its own time.
    const k = await open({ live: new Error("Failed to fetch") }, { config: { sigenDeviceId: 9 } });
    k._draw(Object.assign([{ ...silent, lastChanged: at("11:34:00") }], { kept: true, readAt: NOW - 25 * MIN }));
    await k.pass(5000);
    checkEq("a list that the tab had kept is as old as it is, and the cause is the right one", [k.title(), k.line()], ["The sun and the battery were running the house at 11:35am.", "The battery was at 60%. Nothing has come from the house since. This page keeps asking."]);

    // A question that hangs fails after a while and answers nothing till then: the clock says how old the reading is.
    const h = await open();
    await h.pass(600);
    h.says.live = NEVER;
    await h.pass(36000);
    check("a question that hangs does not hide it", h.told().endsWith("old, at noon"), h.told());
}

console.log("\nNo reading at all");
{
    const q = await open({ live: NEVER });
    await q.pass(4000);
    checkEq("before the first answer there are only quiet empty lines", [q.title(), q.line(), q.one("#ans-title").querySelectorAll(".d-skel").length, q.sees()], ["", "Asking the house", 1, "shape"]);
    const p = await open({ live: PLUGIN_AWAY });
    await p.pass(20000);
    check("the page says that there is nothing, why, and that it goes on asking", p.title() === "Nothing to show yet." && /^[A-Z][^0-9]*\. This page keeps asking\.$/.test(p.line()), p.title() + " / " + p.line());
    checkEq("no empty picture, and no credit to one", [p.sees(), p.told(), p.note()], ["shape", "", ""]);
    p.says.live = status();
    await p.pass(5000);
    checkEq("and it opens when there is one", [p.title(), p.sees()], [SAYS, "card,credit"]);
}

console.log("\nOut of sight");
{
    const p = await open();
    await p.pass(600);
    const had = p.lives(), sight = on => { p.doc.hidden = !on; p.doc.visibilityState = on ? "visible" : "hidden"; p.doc.fire(p.doc.root, "visibilitychange"); };
    sight(false);
    await p.pass(60 * MIN + 3000);                      // so that its own clock ticks while the first question is out
    checkEq("it asks nothing", p.lives(), had);
    p.says.live = NEVER;
    sight(true);
    await p.pass(3900);
    checkEq("shown again it asks, and does not cry old while it does", [p.lives(), p.told().includes("old"), p.title()], [had + 1, false, SAYS]);
    await p.pass(1500);
    checkEq("but no longer than a moment", [p.told().endsWith("old, at noon"), p.title()], [true, SAID]);
}

console.log("\nThe sentence, which is Energy's own");
{
    const VIEW = `<script>window.asked = []; window.EnergyView = { dawn: () => window.sunrise || null, causeSentence: () => "SigenEnergyManager is not answering.", head: (src, now) => { asked.push(src); return src.status ? { state: "live", say: src.plan ? "The battery is running the house until 2am." : "The battery is running the house.", line: "It is at 60%.", tone: "" } : { state: "waiting", say: "", line: "" }; }, readings: src => ({ at: src.statusAtMs }) };</script>`;
    const html = page(undefined, VIEW), battery = { id: 9, name: "Test Battery", enabled: true, states: { batterySoc: 60 } };
    const p = await open({ plan: NEVER }, { html, config: { sigenDeviceId: 9 } });
    checkEq("the sentence waits for the plan, so that it does not change under the reader", p.title(), "");
    p.says.plan = { ownReservePct: 10 };
    await p.pass(1500);
    checkEq("but not for long", p.title(), "The battery is running the house.");
    await p.readings([lamp, battery]);
    const src = p.win.asked.at(-1);
    checkEq("it is given what the page has read", [src.device.id, src.devices.length, src.readAtMs >= NOW, src.statusAtMs >= NOW], [9, 2, true, true]);
    const q = await open({ plan: { ownReservePct: 10 } }, { html });
    checkEq("a plan that is there is in the first one", [q.title(), q.line()], ["The battery is running the house until 2am.", "It is at 60%."]);
    const f = await open({ plan: PLUGIN_AWAY }, { html });
    checkEq("a plan that fails holds nothing back", f.title(), "The battery is running the house.");
    // While the plan waits, the charge that the figure for sunrise counts on may not come.
    const LIVE = status({ decision: { action: "self_consumption", soc_at_dawn_kwh: 15, dawn_viable: true, soc_at_dawn_basis: "plan" } }), w = await open({ live: LIVE, plan: { ownReservePct: 10 } }, { html });
    await w.pass(600); await w.tap("battery");
    checkEq("the battery's window says how it stands at sunrise", w.window().some(l => /^It should last until the sun comes up/.test(l)), true);
    w.win.sunrise = { lasts: "unknown", say: "Whether the battery lasts until sunrise is not known while the plan waits." };
    await w.pass(6000);
    checkEq("but promises nothing while the plan waits", [w.window().includes(w.win.sunrise.say), w.window().some(l => /should last until the sun/.test(l))], [true, false]);
    // The manager is away and comes back: what failed with it is asked for at once.
    const b = await open({ live: PLUGIN_AWAY, plan: PLUGIN_AWAY }, { html }), plans = () => b.asked.filter(x => x[0] === "sigenApi" && x[1].path === "plan").length;
    await b.pass(12000);
    const were = plans(); b.says.live = status(); b.says.plan = { ownReservePct: 10 };
    await b.pass(6000);
    checkEq("it answers again: the plan is asked for with it", [plans() > were, b.title()], [true, "The battery is running the house until 2am."]);
}

console.log("\nOne reading for the sentence and the picture");
{
    // The list of devices is ten seconds old, and then the peak was still selling: the picture has the newer reading.
    const was = { id: 9, name: "Test Battery", enabled: true, errorState: "", lastChanged: "2026-12-22 11:59:50", states: { batterySoc: 60, batteryPowerWatts: -4000, homePowerWatts: 500, pvPowerWatts: 0, gridPowerWatts: -3500 } };
    const p = await open({ live: status({ battery: { soc_pct: 60, power_w: -500, capacity_kwh: 30 }, solar: { power_w: 0, strings: [] }, grid: { power_w: 2 }, home: { load_w: 500 } }) }, { config: { sigenDeviceId: 9 } });
    await p.readings([was]); await p.pass(5000);
    checkEq("nothing is sold in the picture, nor in the sentence", [Number(p.cards()[0].fed.states[p.run("SigenFlowBridge.E.gridExport")].state), p.title()], [0, "The battery is running the house."]);
    p.says.live = PLUGIN_AWAY;
    for (let t = 0; t < 40000; t += 10000) { was.lastChanged = "2026-12-22 12:00:" + (10 + t / 1000); await p.readings([was]); await p.pass(10000); }
    checkEq("while the status is out the device has the word, and the picture its time", [p.title(), p.note()], ["The battery is running the house and selling to the grid.", "The picture is from noon. SigenEnergyManager is not answering."]);
}

console.log("\nWords that come from the house");
{
    const bad = "<b>x</b>", live = status({ solar: { power_w: 1000, strings: [{ label: bad }] }, decision: { action: bad }, tariff: { name: bad, import_side: { now_p: 25 } }, storm: { level: bad }, vpp: { active: true, event_str: bad } });
    const html = page(undefined, `<script>window.EnergyView = { dawn: () => null, head: () => ({ state: "live", say: "${bad} runs the house", line: "${bad} is full", tone: "" }), readings: src => ({ at: src.statusAtMs }), causeSentence: () => "${bad} is silent." };
        const own = FlowPopups.gridView; FlowPopups.gridView = (...a) => ({ ...own(...a), title: "${bad}", lines: [{ text: "${bad}", tone: '"${bad}' }], links: [{ href: '"${bad}', text: "${bad}" }] });</script>`);
    const p = await open({ live }, { html });
    await p.pass(600);
    const markup = () => ["#ans-title", "#ans-line", "#note", "#pop-title", "#pop-sub", "#pop-lines", "#pop-links", "#pop-age"].flatMap(s => p.one(s).querySelectorAll("b")).length;
    await p.tap("battery");
    checkEq("stand as they are written, never as markup: the sentence and the battery's window", [p.title(), p.line(), p.window().filter(w => w.includes(bad)).length >= 3, markup()], [bad + " runs the house", bad + " is full", true, 0]);
    await p.tap("grid");
    checkEq("the grid's window", [p.window(), p.text("#pop-links"), markup()], [[bad, bad, bad], bad, 0]);
    p.says.live = PLUGIN_AWAY; await p.pass(40000);
    checkEq("and the line under the head", [p.note(), markup()], ["The picture is from noon. " + bad + " is silent.", 0]);
}

console.log("\nWho cannot have it");
{
    const p = await open({}, { config: { apiKey: "" } });
    checkEq("a device without a key: to Home, and nothing asked", [p.went, p.asked.length], ["index.html", 0]);
    const g = await open({}, { config: { apiKey: "", guestToken: "guest" } });
    checkEq("a guest's device, by a favourite kept from before: to Now, which it may see", [g.went, g.asked.length], ["energy.html", 0]);
    const q = await open({}, { html: page(undefined, `<script>window.DashFeatures = { sigenAbsent: name => { window.leaves = name; return true; } };</script>`) });
    checkEq("a house without SigenEnergyManager is told which page it was, and nothing is asked", [q.win.leaves, q.asked.length], ["Power flow", 0]);
    const r = await open({ live: { httpStatus: 401, error: "no" } });
    await r.pass(20000);
    checkEq("a key that is refused three times is asked for again", r.went, "index.html");
}

done("flow page");
