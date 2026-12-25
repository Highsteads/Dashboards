// Filename:    test_look_air.mjs
// Description: The Air page (levoit.html) as it is drawn, run whole in a
//              made-up house. First the faults mended on 22-12-2026, held in
//              the page as it is now: a figure and a filter bar in a colour
//              that meant nothing, "HTTP 503" and "offline" shown to a person,
//              a chart with no words, and cards drawn again when nothing on
//              them had changed (F-202, F-203). Then the new look of
//              24-12-2026: the answer first, the filter and the money in the
//              words of the Plugs page (F-153, F-154), Day or Week kept in the
//              address, and the newest question alone drawn. The presses and
//              the sentences are held by test_air_card.mjs. Every name is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_look_air.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { PAGES, read } from "./lib/page.mjs";
import { COST, HOUR, MIN, NOW, openAir, plug, purifier, stamp } from "./lib/weather-air.mjs";

const source = read("levoit.html"), style = /<style>([\s\S]*?)<\/style>/.exec(source)[1].replace(/\/\*[\s\S]*?\*\//g, "");
const start = async (states, more, o, other = plug()) => { const p = await openAir([purifier(states, more), other], o); await p.beat(); await p.pass(100); return p; };
const line = (hours = 24, v = 3) => ({ ok: true, hours, bucketSeconds: 360, now: NOW / 1000, before: { v: 1, t: 1 }, points: [{ t: NOW / 1000 - 7200, last: v, lastT: NOW / 1000 - 7200, avg: v, min: 1, max: v }] });

console.log("\nthe page");
{
    const p = await openAir();
    checkEq("before the first reading it says that it asks", p.says(), ["", "Asking the house"]);
    await p.beat();
    checkEq("it opens with its answer", p.says().map(s => s.replace(/\u00a0/g, " ")), ["The air is excellent.", "Fine dust is 4. The purifier is on Auto, at speed 2."]);
    checkEq("the purifier reads as sentences", p.text("#set-4300"), "Landing Purifier On. Read just now 4 Excellent Fine dust (PM2.5), micrograms in a cubic metre "
        + "Mode Auto Manual Sleep Fan speed 1 2 3 4 Running at speed 2 of 4. Choosing a speed switches to manual. How it runs in Auto Default Efficient Quiet Child lock Display light");
    check("neither the figure nor its word is coloured: green is not a verdict", !/class="[^"]*(d-good|a-late|d-bad)/.test(p.one("#set-4300").innerHTML) && p.one("#ans-title").className === "");
    checkEq("a fan speed is named to those who hear the page", p.all('[data-air="fanSpeed"]').map(b => b.getAttribute("aria-label")), [1, 2, 3, 4].map(n => "Fan speed " + n));
    check("the page has its main part, the room row, no old sheet and no Chart.js", /<main class="d-page"/.test(source) && /<nav data-dn-row>/.test(source) && !/dashboards-(bridge|controls)\.css|dn-narrow|chart\.umd|chartRender/.test(source));
    const css = read("dashboards-blocks.css").replace(/\/\*[\s\S]*?\*\//g, "");
    check("in large text on a small phone Day and Week stay whole, and the way to the cost wraps", /section>header \.d-choice button\{overflow-wrap:normal\}/.test(css) && /:is\(\.r-sheet,\.a-run\) \.d-more\{white-space:normal\}/.test(css));
    // With the reader's own colours the browser takes away grounds and shadows, and a switch is made of nothing else (24-12-2026).
    const own = [...css.matchAll(/@media \(forced-colors:active\)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(m => m[1]).join("\n");
    const rule = sel => { const at = own.indexOf(sel + "{"); return at < 0 ? "" : own.slice(at + sel.length + 1, own.indexOf("}", at)); }, on = ".d-sw:is([aria-checked=true]:not([aria-disabled=true],.a-was),.d-waiting) i";
    check("in the reader's own colours every switch has its outline and its knob", /forced-color-adjust:none/.test(rule(".d-sw i")) && /box-shadow:inset 0 0 0 2px CanvasText!important/.test(rule(".d-sw i")) && /background:CanvasText/.test(rule(".d-sw i::after")), own);
    check("  one that is on is filled, and so is a press on its way", /background:Highlight!important/.test(rule(on)) && /background:HighlightText/.test(rule(on + "::after")), rule(on));
    check("  one that cannot be pressed is grey, and the filter keeps its bar", /GrayText/.test(rule(".d-sw[aria-disabled=true]:not(.d-waiting) i")) && /forced-color-adjust:none/.test(rule(".d-meter")), own);
    check("beside an open table the purifier's card is no longer than what is in it", /\.c-parts > section \{ align-self: start; \}/.test(style));
    check("on a finger every choice is 44 px high", /@media \(pointer: coarse\) \{ #pur \.d-choice button \{ min-height: 44px; \} \}/.test(style));
}
{
    const p = await start({ filterLife: 6 });
    check("the filter bar is amber only when it is low, and says so", /--k:\s*var\(--warn\)/.test(p.one(".d-meter").outerHTML) && /Filter 6% left Time to order a new filter\./.test(p.text("#run-4300")), p.one(".d-meter").outerHTML);
    const q = await start();
    check("else it is grey: green is the battery's", /--k:\s*var\(--text-2\)/.test(q.one(".d-meter").outerHTML));
    const r = await start({}, { onState: false });
    check("a reading from before it was switched off is grey, and says so", r.one(".d-fig").classList.contains("d-dim") && /Switched off, so this is the last reading before it stopped\./.test(r.text("#set-4300")));
    const s = await start({ pm25: 0, filterLife: 0, airQuality: 0, lastUpdate: "" });
    check("nothing read yet is said in words, not with a dash", /Waiting for its first reading No reading/.test(s.text("#set-4300")) && /Filter Not read yet/.test(s.text("#run-4300")) && !/\u2014/.test(s.text("main")), s.text("#set-4300"));
}

console.log("\na purifier that cannot be reached");
{
    const say = async error => { const d = purifier({ deviceOnline: false, lastUpdate: stamp(NOW - 5 * HOUR) }, { errorState: error }), p = await openAir([d]); await p.beat(); return p.part("power").replace(/^Landing Purifier /, ""); };
    const got = [];
    for (const e of ["offline", "not answering", "login refused", "not listed", "", "filter door open"]) got.push(await say(e));
    checkEq("why, as a person would say it, and words not met before are kept", got, ["Offline", "VeSync is not answering", "VeSync refused the sign-in", "VeSync does not list it any more", "Not connected to VeSync", "Filter door open"].map(x => x + ", last heard 5 hours ago"));
}

console.log("\nthe filter and what it costs");
{
    const p = await start();
    checkEq("money and energy as Plugs has them (F-153), and watts now", p.all("#run-4300 .c-kvs .d-kv").map(k => k.words), ["Using now 4 W", "Today 1.3p, 0.08 kWh", "The last 7 days 10p, 0.66 kWh"]);
    checkEq("the way to all of it", p.all("#run-4300 a").map(a => [a.getAttribute("href"), a.words]), [["meter.html?id=8", "What it uses and costs"]]);
    checkEq("how it is worked out is folded away", p.text("#run-4300 details"), "How this is worked out Priced at 15p a unit, as the battery it runs from is filled then. Measured by Landing Plug.");
    const says = async (cost, other) => (await start({}, {}, { cost: { ...COST, ...cost } }, other)).text("#run-4300");
    check("100p is a pound", /Today \u00a31\.00/.test(await says({ today: { kwh: 6, pence: 99.6 } })));
    check("no price: the energy by itself", /Today 0\.08 kWh .*No tariff prices are published/.test(await says({ rate: null, today: { kwh: 0.08, pence: null }, week: { kwh: 0.66, pence: null } })));
    check("a week with days missing, and one not whole", /Since 18 December .*2 days were not recorded/.test(await says({ week: { kwh: 0.3, pence: 5, since: "18 December", missing: 2 } })));
    check("a week with a day of no known price has none", /last 7 days 0\.66 kWh .*A day of the week has no known price/.test(await says({ week: { kwh: 0.66, pence: 8, unpriced: true } })));
    check("a plug that does not answer has no watts now", /Using now (Not answering|No answer since [\w: ]+) Today/.test(await says({}, plug({ deviceOnline: false }))), await says({}, plug({ deviceOnline: false })));
    check("a Zigbee plug, whose watts have another name, has (F-154)", /Using now 6 W/.test(await says({}, { id: 8, name: "Landing Plug", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, lastChanged: stamp(NOW), energyCurLevel: 6, states: { "curEnergyLevel": 6 } })), await says({}, { id: 8, name: "Landing Plug", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, energyCurLevel: 6, states: { curEnergyLevel: 6 } }));
    const none = await start({}, {}, { cost: { ok: true, plug: null } });
    checkEq("no plug: no word of cost", none.text("#run-4300"), "Filter 60% left");
    const wait = await start({}, {}, { cost: null });
    check("while it is added up it says so, and asks again", /Working out the cost\./.test(wait.text("#run-4300")));
    wait.box.cost = COST;
    await wait.pass(3 * MIN);
    check("  and then has it", /Today 1\.3p/.test(wait.text("#run-4300")), wait.text("#run-4300"));
}

console.log("\nthe chart");
{
    const p = await start({}, {}, { records: { pm25: h => line(h), onOffState: h => ({ ok: true, hours: h, points: [], before: { v: true } }) } });
    const c = p.drawn["dust-4300"];
    checkEq("it is told in a sentence", p.text("#say-4300"), "Between 1 and 3 in the last day.");
    checkEq("and drawn as a range and its average, from nought", [c.saysAt, c.marks.map(m => [m.kind, m.name]), c.y.from], ["say-4300", [["range", "Lowest to highest"], ["line", "Average"]], 0]);
    checkEq("what is asked of the records", p.reads.filter(r => r[0] === "getHistory").map(r => r.slice(1)), [[4300, "pm25", 24, 240], [4300, "onOffState", 24, 240]]);
    const to = [];
    p.win.history.replaceState = (a, b, url) => to.push(url);
    await p.press('[data-days="7"]'); await p.pass(100);
    checkEq("Week asks for the week, says which is chosen, and is kept in the address", [p.reads.filter(r => r[0] === "getHistory").slice(2).map(r => r[3]), p.all("[data-days]").map(b => b.getAttribute("aria-pressed")), to], [[168, 168], ["false", "true"], ["/public/dashboards/levoit.html?days=7"]]);
    checkEq("and is told as one", p.text("#say-4300"), "Between 1 and 3 in the last week.");
    const q = await openAir([purifier()], { search: "?days=7", records: { pm25: h => line(h) } });
    await q.beat();
    checkEq("a link to the week opens on it", q.reads.filter(r => r[0] === "getHistory")[0][3], 168);
}
{
    // The day is slow, and the week is pressed meanwhile.
    let slow = null;
    const p = await start({}, {}, { records: { pm25: h => (h === 24 ? new Promise(r => { slow = r; }) : line(168, 9)) } });
    await p.press('[data-days="7"]'); await p.pass(100);
    slow(line(24, 3)); await p.pass(100);
    checkEq("a slower answer for the day does not land under Week", p.text("#say-4300"), "1 for most of the last week. The most was 9, at 10am.");
}
{
    const p = await start({}, {}, { records: { pm25: new Error("HTTP 500") } });
    checkEq("one that fails says so plainly, with no code", [p.text("#say-4300"), p.one("#ch-4300").hidden], ["Could not load the chart. It is tried again shortly.", true]);
    // The first answer came, and none after it does.
    let there = true;
    const s = await start({}, {}, { records: { pm25: h => { if (!there) throw new Error("HTTP 500"); return line(h); } } }), drawn = s.drawn["dust-4300"], asks = () => s.reads.filter(r => r[0] === "getHistory" && r[2] === "pm25").length;
    there = false;
    await s.wait(6 * MIN);
    checkEq("a chart that is there stays when the next one does not come", [asks() > 1, s.text("#say-4300"), s.one("#ch-4300").hidden, !!drawn], [true, "Between 1 and 3 in the last day.", false, true]);
    const q = await start({}, {}, { records: { pm25: { ok: true, hours: 24, points: [] } } });
    checkEq("nothing recorded is another thing", q.text("#say-4300"), "Nothing recorded in this range yet.");
}
// Under the shipped client, and in the plugin's own words, for a browser with the key and for a guest.
const NO_DB = /"(SQL Logger database not found[^"]*)"/.exec(fs.readFileSync(path.join(PAGES, "..", "..", "..", "Server Plugin", "history_db.py"), "utf8"))[1];
for (const [who, config, route] of [["a paired browser", { apiKey: "made-up" }, /\/message\/[^/]+\/historyQuery\/$/], ["a guest", { guestToken: "made-up" }, /:8177\/guest\/history\?/]]) {
    const asked = [], c = vm.createContext({ window: {}, location: { protocol: "http:", hostname: "house.invalid" }, AbortController, setTimeout, clearTimeout, Error,
        fetch: async url => { asked.push(url); return { ok: false, status: 400, clone() { return this; }, json: async () => ({ ok: false, error: NO_DB }) }; } });
    vm.runInContext(read("dashboard.js") + "\n;globalThis.Client = IndigoAPI;", c);
    const e = await new c.Client(config).getHistory(7, "pm25", 24, 240).catch(x => x), p = await start({}, {}, { records: { pm25: () => { throw e; } } });
    checkEq(`${who} in a house with no SQL Logger is told what the chart needs`, [p.text("#say-4300"), route.test(asked[0])], ["The chart needs Indigo\u2019s SQL Logger plugin. Everything else works without it.", true]);
}

console.log("\na page with nothing to show");
{
    const p = await openAir();
    await p.noAnswer();
    checkEq("says so with no code", p.says(), ["Cannot reach the house yet.", "Trying again."]);
    await p.beat();
    checkEq("the next good answer draws the page", p.says()[0], "The air is excellent.");
    await p.noAnswer();
    checkEq("and one that fails after that leaves it", p.says()[0], "The air is excellent.");
    await p.pass(20000);
    checkEq("until it has been silent for a while: then it is told in the past", p.says(), ["The house last answered at noon.", "What is below was so then."]);
    const q = await openAir([]);
    await q.beat();
    checkEq("no purifier at all says what to do", [q.says(), q.one("#pur").hidden], [["No air purifier found.", "This page shows purifiers added with the Levoit Purifier plugin. Install that plugin, give it your VeSync sign-in, then add a Levoit Air Purifier device in Indigo."], true]);
}

console.log("\nseveral, and the keyboard's place");
{
    const p = await openAir([purifier(), purifier({}, { id: 4301, name: "Bedroom Purifier" })]);
    await p.beat();
    checkEq("each has its own heading and its own parts, by name", p.all("#pur h2").map(h => h.words).concat(p.all("#pur h3").filter(h => !h.classList.contains("d-s")).map(h => h.words)), ["Bedroom Purifier", "Landing Purifier", "Filter and cost", "Fine dust", "Filter and cost", "Fine dust"]);
}
{
    const p = await start(), parts = () => ["#set-4300", "#run-4300"].map(s => p.one(s).children[0]), was = parts();
    await p.readings(p.devices.concat({ id: 9, name: "Lamp", states: {} }));
    check("cards that would read the same are not drawn again (F-202)", parts().every((x, i) => x === was[i]));
    p.one('[data-air="fanSpeed"][data-want="3"]').focus();
    p.devices[0].states.pm25 = 5;
    await p.beat();
    checkEq("one that is drawn again gives the keyboard its place back (F-203)", [parts()[0] === was[0], p.doc.activeElement.getAttribute("data-want")], [false, "3"]);
    check("and leaves the card beside it alone", parts()[1] === was[1]);
    p.one('[data-air="display"]').focus();
    p.devices[0].states.pm25 = 6;
    await p.beat();
    checkEq("a switch too", p.doc.activeElement.getAttribute("data-air"), "display");
}

done();
