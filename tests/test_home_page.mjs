#! /usr/bin/env node
// Filename:    test_home_page.mjs
// Description: The new Home page (3.109.0): the order of its parts at each
//              width, what closes up in a house without each thing, the
//              sentence after a press, nothing redrawn when nothing has
//              changed, the choice of picture, and still pictures on request.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.2 (22-12-2026: favourites head the left column, the picture at every width, the words as drawn)
import { today, NONE } from "./lib/money.mjs";
import { check, checkEq, done } from "./lib/check.mjs";
import { homePage, houseContext, pageSource } from "./lib/home.mjs";

const NOW = Date.UTC(2026, 11, 22, 18, 0, 0);
const html = pageSource();
const css = pageSource("dashboards-blocks.css");
const chrome = pageSource("dashboards-chrome.css");

console.log("\nthe parts come in the drawing's order");
{
    const body = html.slice(html.indexOf('<main'), html.indexOf("</main>"));
    const ids = ["reflector-note", "house-banner", "top3", "peek", "card-battery", "card-money", "favourites",
                 "s-rooms", "s-cams", "s-earlier", "s-plan", "s-coming", "s-power", "charger-row", "s-weather"];
    const at = ids.map(id => body.indexOf(`id="${id}"`));
    check("every part is there", at.every(i => i >= 0), ids.filter((id, i) => at[i] < 0).join());
    checkEq("notice, answer, picture and cards, then the columns, favourites first",
            ids.slice().sort((a, b) => body.indexOf(`id="${a}"`) - body.indexOf(`id="${b}"`)), ids);
    // Phone: answer and picture, favourites, the two cards, then the rest
    // (the order itself: test_glance_row_layout.mjs).
    const phone = css.slice(css.indexOf("@media (max-width:699px){\n  :root{--gap"));
    const own = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
    check("a phone puts favourites above the two cards", /#favourites \{ order: 1; grid-column: 1 \/ -1; /.test(own) && /\.d-top3>a\.d-card\{[^}]*order:2/.test(phone));
    check("a phone leaves Power now out", /body\[data-page=home\] #s-power\{display:none\}/.test(phone));
    const line = (css.match(/\n\s*#s-coming\{order:[^\n]*/) || [""])[0];
    const order = id => Number((line.match(new RegExp(`#${id}\\{order:(\\d+)\\}`)) || [0, 0])[1]);
    checkEq("below 1200: Coming up, Rooms, Cameras, then charger, Weather, Earlier today",
            ["s-coming", "s-rooms", "s-cams", "charger-row", "s-weather", "s-earlier"].map(order), [1, 2, 3, 4, 5, 6]);
    check("the plan's chart is a wall screen's alone",
          /\.d-home>\.d-plan\{display:none\}/.test(css) && /@media \(min-width:1900px\)\{[\s\S]{0,400}\.d-home>\.d-plan\{display:flex/.test(css));
    checkEq("favourites: three across, at every width", (own.match(/\.d-tiles[^{]*\{[^}]*grid-template[^}]*\}/g) || []).length, 1);
    check("three", /#favourites \.d-tiles, #cameras-mosaic \{ grid-template-columns: repeat\(3, /.test(own));
    // With 0.01 ms in place of none, Home measured its tiles at the old size, took the next drawing for a move, and
    // let no press through for half a second, though nothing had moved to the eye.
    check("no motion asked for is none, not a very short one", /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{\s*transition: none !important;/.test(chrome) && !/transition-duration/.test(chrome));
    check("the page's own style is under 4 KB", (html.match(/<style>([\s\S]*?)<\/style>/g) || []).join("").length < 4096);
}

// A house with a class list that can be read back.
function house(config = {}) {
    const h = houseContext(NOW, config);
    const wrap = (id) => {
        const el = h.el(id);
        if (el._wrapped) return el;
        el._wrapped = true;
        const set = new Set();
        el.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c),
                         toggle: (c, on) => (on ? set.add(c) : set.delete(c)) };
        el.writes = 0;
        let text = el.innerHTML;
        Object.defineProperty(el, "innerHTML", { get: () => text, set: v => { text = v; el.writes++; } });
        return el;
    };
    const ids = ["over", "ans-title", "ans-line", "look", "house-banner", "card-battery", "card-money", "top3",
                 "favourites", "s-rooms", "s-cams", "s-earlier", "s-plan", "s-coming", "s-power", "s-weather",
                 "charger-row", "charger-card", "peek", "cameras-mosaic", "cams-all"];
    ids.forEach(wrap);
    h.el("look").querySelector = sel => wrap(sel === "summary" ? "look-s" : "look-u");
    wrap("look-s"); wrap("look-u");
    return { h, ids: ids.concat("look-s", "look-u") };
}

const LOCK = locked => ({ id: 11, name: "Front Door Lock", deviceTypeId: "zwLockType", enabled: true,
                          onState: locked, errorState: "", states: { onOffState: locked } });

console.log("\nthe sentence follows the house, not the press");
{
    const { h } = house({ sigenAvailable: false });
    const title = () => h.el("ans-title").innerHTML;
    const read = locked => { h.ctx.__D = [LOCK(locked)]; h.run("_lastUpdate = Date.now(); _lastDevices = __D; renderAll(__D)"); };
    read(false);
    check("unlocked: the sentence says so", /unlocked/i.test(title()), title());
    // A press paints its own tile and asks for the devices again; the words
    // change only when the lock itself reports locked.
    const asked = [];
    h.ctx.setTimeout = (fn, ms) => { asked.push(ms); fn(); return 1; };
    h.run("loadSummary = async () => { __asked = (typeof __asked === 'number' ? __asked : 0) + 1; }; afterPress()");
    check("a press asks the devices again at once", h.ctx.__asked === 1 && asked.join() === "400", asked.join());
    check("and the sentence has not moved on the press alone", /unlocked/i.test(title()), title());
    read(true);
    check("the device's answer changes it", !/unlocked/i.test(title()) && /locked/i.test(title()), title());
    check("only renderAnswer writes the sentence", (html.match(/put\(document\.getElementById\("ans-title"\)/g) || []).length === 1 && (html.match(/getElementById\("ans-title"\)/g) || []).length === 2);
}

console.log("\nnothing is redrawn when nothing has changed");
{
    const { h, ids } = house({ favourites: [{ type: "device", id: 11, label: "Door" }] });
    h.ctx.__D = [LOCK(true), { id: 900, lastChanged: "", enabled: true,
        states: { pvPowerWatts: "0", homePowerWatts: "400", batterySoc: "50" } }];
    h.run("_lastUpdate = Date.now(); _lastDevices = __D; renderAll(__D)");
    const first = ids.map(id => h.el(id).writes);
    check("the first reading draws the page", first.reduce((a, b) => a + b, 0) > 4, first.join());
    h.run("renderAll(__D)");
    checkEq("the second writes nothing", ids.filter((id, i) => h.el(id).writes !== first[i]), []);
}

console.log("\nHome as the browser starts it");
{
    // Every test here calls the page's own parts one by one, so none could see
    // the start of the page leave one out: favourites that no press reached,
    // cameras that stayed dark after a late address.
    const page = homePage({ config: { favourites: [{ type: "device", id: 3, label: "Lamp" }] }, cameras: { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } } });
    const sent = [];
    page.ctx.IndigoAPI = class { onAuthFailure() {} async turnOn(id) { sent.push(["on", id]); } async turnOff(id) { sent.push(["off", id]); } async getDevice(id) { return { id, onState: true }; } };
    page.ctx.loadRooms = async () => true;
    page.ctx.loadSummary = async () => page.draw([{ id: 3, name: "Lamp", class: "indigo.RelayDevice", deviceTypeId: "", enabled: true, errorState: "", onState: false, states: {} }]);
    page.patterns = null;                       // the plugin is starting: it cannot say where the pictures are
    page.run("bootCommandCentre()");
    await page.advance(10);
    page.el("favourites").listeners.click[0]({ target: page.el("favourites").querySelector(".fav-tile") });
    await page.advance(10);
    checkEq("a press on a favourite reaches the house", sent, [["on", 3]]);
    page.run("renderCamerasOnce()"); await page.advance(10);
    const before = page.asked.length;
    page.patterns = { thumbPattern: "/t/{host}.jpg", imagePattern: "/f/{host}.jpg" };
    await page.advance(page.run("NO_ADDRESS_MS") + 10);
    check("cameras whose address came late are asked for their pictures", page.asked.length > before, [before, page.asked.length].join());
}

console.log("\na house without a thing has no place kept for it");
{
    const { h } = house({ sigenAvailable: false });
    h.ctx.__D = [LOCK(true)];
    h.run("applySigenAvailability(); renderFirstFrame(true); _lastUpdate = Date.now(); renderAll(__D)");
    for (const id of ["card-battery", "card-money", "s-power", "s-plan"]) check(`no battery: ${id} is hidden`, h.el(id).hidden);
    check("no weather and no station: no weather card", h.el("s-weather").hidden);
    check("no rooms list yet: no empty Rooms heading", h.el("s-rooms").hidden);
    check("no charger: no charger row", h.el("charger-row").style.display === "none");
    h.run("window.CAMERA_CONFIG = { mainCameras: [], hosts: [] }; renderCamerasOnce()");
    check("no cameras: no Cameras section", h.el("s-cams").hidden);
    h.run("layoutTop()");
    check("both cards gone: the answer takes the row", h.el("top3").classList.contains("d-one"));
    h.el("card-battery").hidden = false;
    h.run("layoutTop()");
    check("one card left spans the row", h.el("top3").classList.contains("d-solo") && !h.el("top3").classList.contains("d-one"));
}

console.log("\na column with nothing in it gives its room to the other");
{
    const sides = page => [page.doc.querySelector("#home").firstElementChild, page.doc.querySelector("#home").lastElementChild].map(s => !s.hidden);
    const wide = page => page.el("home").classList.contains("h-one");
    // Favourites and a camera, no battery, no weather.
    const cams = { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } };
    const favs = { sigenAvailable: false, favourites: [{ type: "device", id: 11, label: "Door" }] };
    let page = homePage({ config: favs, cameras: cams });
    page.draw([LOCK(true)]); await page.cameras();
    checkEq("something each side: two columns", [sides(page), wide(page)], [[true, true], false]);
    page = homePage({ config: favs });
    page.draw([LOCK(true)]); await page.cameras();
    checkEq("nothing for the right: the left has the page", [sides(page), wide(page)], [[true, false], true]);
    page = homePage({ config: { sigenAvailable: false }, cameras: cams });
    page.draw([LOCK(true)]); await page.cameras();
    checkEq("nothing for the left: the right has it", [sides(page), wide(page)], [[false, true], true]);
    // Before the first reading nothing is known to be missing.
    page = homePage({ cameras: cams });
    page.run("renderPeek()"); await page.advance(0);
    checkEq("before the first reading both columns stand", [sides(page), wide(page)], [[true, true], false]);
}

console.log("\na page shown again after a while, and one that never has a reading");
{
    const title = page => page.el("ans-title").textContent.trim();
    const again = page => page.run("renderAll()");
    let page = homePage();
    page.draw([LOCK(true)]);
    checkEq("with a reading", title(page), "Everything is shut and locked.");
    page.doc.hidden = true; page.doc.say("visibilitychange");
    await page.advance(2 * 3600 * 1000);
    page.doc.hidden = false; page.doc.say("visibilitychange"); again(page);
    checkEq("just shown again: what it said stands while the house is asked", title(page), "Everything is shut and locked.");
    await page.advance(4000); again(page);
    checkEq("and for five seconds", title(page), "Everything is shut and locked.");
    await page.advance(1500); again(page);
    checkEq("then it cannot tell yet", title(page), "Cannot tell yet: asking the house.");
    await page.advance(15000); again(page);
    checkEq("and after twenty that they have stopped", title(page), "Cannot tell: the readings have stopped.");
    page.draw([LOCK(false)]);
    check("the first answer puts it right", /unlocked/i.test(title(page)), title(page));
    // Readings that stop while the page is looked at are said to have stopped at once.
    await page.advance(31000); again(page);
    checkEq("no such wait on a page that stayed in view", title(page), "Cannot tell: the readings have stopped.");

    page = homePage();
    again(page);
    checkEq("opened, nothing read yet: nothing is said", title(page), "");
    await page.advance(19000); again(page);
    checkEq("nor for twenty seconds", title(page), "");
    await page.advance(2000); again(page);
    checkEq("after that it says so", [title(page), page.el("ans-line").textContent.trim()],
            ["Cannot tell: no reading yet.", "The house has not sent its readings since this page was opened. Still asking."]);
    page.draw([LOCK(true)]);
    checkEq("and the first reading takes its place", title(page), "Everything is shut and locked.");
}

console.log("\nback after nine hours: nothing false while the house is asked, and what is old is asked for at once");
{
    const two = n => String(n).padStart(2, "0"), iso = ms => new Date(ms).toISOString();
    const stampOf = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
    // A house whose every reading is a minute old whenever it is asked. It
    // answers after `wait` ms, unless what is asked is in `dead`.
    const devicesAt = now => {
        const at = stampOf(now - 60000), dev = (id, name, o) => ({ id, name, enabled: true, errorState: "", deviceTypeId: "x", onState: null, lastChanged: at, ...o });
        return [LOCK(true), dev(21, "Study Window", { deviceTypeId: "z2mContactSensor", onState: false, states: { contact: true, lastSeen: at } }),
            dev(17, "Study Sensor", { states: { temperature: "18", lastSeen: at } }),
            dev(80, "Outdoor", { states: { temperature: "3.9", temperatureUnit: "degC", humidity: "88", dewPoint: "2", lastUpdate: at } }),
            dev(31, "Charger", { pluginId: "com.clives.indigoplugin.zappi", deviceTypeId: "zappi", states: { online: true, status: "Unplugged, Eco+", lastReport: at, plugState: "unplugged", mode: "ecoPlus", guardState: "watching", sessionKwh: "0" } }),
            dev(900, "Plant", { states: { pvPowerWatts: 0, homePowerWatts: 800, gridPowerWatts: 0, batteryPowerWatts: -800, batterySoc: 54, pvDailyKwh: 4 } })];
    };
    const planAt = now => ({ available: true, stopped: "", madeAt: iso(now - 60000), slots: [{}], ownReservePct: 15, reservePct: 15, runs: [],
        summary: { fullNow: false, fullAt: null, lowestAt: iso(now + 3 * 3600000), lowestPct: 21 } });
    const statusAt = () => ({ battery: { soc_pct: 54 }, solar: { today_kwh: 8 }, grid: {}, home: {},
        money_today: today({ std: 405, bought: 39, sold: 0 }) });
    const open = async (wait = 300) => {
        const page = homePage({ keep: ["loadSummary", "_refreshSigen"], config: { contactSilent: { hours: 6 }, scripts: { laundry: true },
            favourites: [{ type: "device", id: 21 }, { type: "room", room: "Study" }, { type: "page", page: "flow.html" }, { type: "page", page: "savings.html" }] } });
        const house = { asked: [], dead: [], wait };
        const answer = (name, make) => new Promise((ok, no) => { house.asked.push([name, page.now]);
            page.ctx.setTimeout(() => house.dead === "all" || house.dead.includes(name) ? no(new TypeError("Load failed")) : ok(make(page.now)), house.wait); });
        const replies = { plan: planAt, status: statusAt, laundryPlan: () => ({ ok: true }), savingsReport: () => ({ periods: { all: { saved: 1954 } } }), nightCheck: () => ({ setup: null }) };
        page.ctx.DashUI.message = (name, body) => answer(body && body.path || name, replies[body && body.path || name] || (() => null));
        page.ctx.DashUI.measuredClass = async () => "lan";
        page.ctx.IndigoAPI = class { onAuthFailure() {} getDevices() { return answer("devices", devicesAt); } };
        page.ctx.fetch = url => answer(url.split("?")[0], now => ({ ok: /^(rooms|weather)/.test(url), json: async () => /^rooms/.test(url) ? { rooms: { Study: { sensors: [17, 21] } } }
            : { _writeTs: now / 1000 - 60, today_min: 2, today_max: 7, today_summary: "Clear Sky" } }));
        page.run("bootCommandCentre()");
        await page.advance(20000);
        house.since = ms => house.asked.filter(a => a[1] >= ms).map(a => a[0]);
        house.away = async hours => { page.doc.hidden = true; page.doc.say("visibilitychange"); await page.advance(hours * 3600000); page.doc.hidden = false; page.doc.say("visibilitychange"); };
        // Everything that is read from the devices, the battery's plan and the forecast.
        house.says = () => Object.fromEntries(["ans-title", "ans-line", "card-battery", "card-money", "s-power", "favourites", "s-rooms", "s-weather", "s-coming", "charger-card"]
            .map(id => [id, page.el(id).textContent.replace(/\s+/g, " ").trim()]));
        house.red = () => page.doc.querySelectorAll(".d-fault, .d-bad").length;
        return { page, house };
    };
    const SLOW = ["laundryPlan", "plan", "savingsReport", "weather.json"];
    let { page, house } = await open();
    const before = house.says();
    check("before: a page with all its parts", /Everything is shut and locked/.test(before["ans-title"]) && /54%About 21% at 9pm/.test(before["card-battery"]) && /3\.9\u00b0Clear sky today/.test(before["s-weather"])
        && /18\.0\u00b0/.test(before["s-rooms"]) && /Unplugged/.test(before["charger-card"]) && house.red() === 0, JSON.stringify(before));
    let back = page.now + 9 * 3600000;
    await house.away(9);
    await page.advance(200); page.run("renderAll()");
    checkEq("shown again, nothing answered yet: every part as it was", house.says(), before);
    checkEq("and nothing in red", house.red(), 0);
    checkEq("the slow questions are asked at once, each of them once", house.since(back).filter(n => SLOW.includes(n)).sort(), SLOW);
    await page.advance(400);
    let now = house.says();
    check("the answers take their place", /54%About 21% at 6am/.test(now["card-battery"]) && now["ans-title"] === before["ans-title"] && house.red() === 0, JSON.stringify(now));
    const again = page.now;
    page.doc.hidden = true; page.doc.say("visibilitychange"); await page.advance(5000); page.doc.hidden = false; page.doc.say("visibilitychange");
    await page.advance(1000);
    checkEq("looked away for five seconds: they are not asked twice", house.since(again).filter(n => SLOW.includes(n)), []);

    // The plan alone is late: only what is drawn from it waits, and not for ever.
    ({ page, house } = await open());
    house.dead = ["plan"];
    back = page.now + 9 * 3600000;
    await house.away(9);
    await page.advance(1000);
    now = house.says();
    check("the plan alone late: the battery's line waits for it", /^Battery54%About 21% at 9pm/.test(now["card-battery"]), now["card-battery"]);
    await page.advance(4500);
    check("for five seconds, and then says so", /^Battery54%The battery plan is out of date\.$/.test(house.says()["card-battery"]), house.says()["card-battery"]);
    const tries = () => house.asked.filter(a => a[0] === "plan" && a[1] >= back).map(a => Math.round((a[1] - back) / 1000));
    await page.advance(4 * 60000);
    checkEq("no answer: asked again after half a minute, then one and two (F-195)", tries().slice(0, 4), [0, 30, 91, 211]);
    house.dead = [];
    await page.advance(5 * 60000);
    check("and its answer is shown when it comes", /54%About 21% at/.test(house.says()["card-battery"]), house.says()["card-battery"]);

    // The house cannot be reached at all.
    ({ page, house } = await open());
    const lined = house.says();
    house.dead = "all";
    await house.away(9);
    await page.advance(5400);
    now = house.says();
    checkEq("no answer yet: the sentence, with what the last reading was", [now["ans-title"], now["ans-line"]],
            ["Cannot tell yet: asking the house.", "It last read all shut at 6pm yesterday."]);
    checkEq("the energy cards give the time of their figures", [now["card-battery"], now["s-power"].slice(0, 22), now["card-money"].includes("No reading since 6pm yesterday.")], ["Battery at 6pm yesterday54%", "Power at 6pm yesterday", true]);
    check("and so do the rooms, the weather and the charger", ["s-rooms", "s-weather", "charger-card"].every(id => / at 6pm yesterday/.test(now[id].slice(0, 32))), JSON.stringify(now));
    checkEq("the tiles too, the battery's among them", page.el("favourites").querySelectorAll(".fav-state").map(e => e.textContent).sort(),
            ["18.0\u00b0 at 6pm yesterday", "Battery 54% at 6pm yesterday", "Off at 6pm yesterday", "\u00a31,954 better off"]);
    checkEq("no device and no plugin is blamed for it", [house.red(), /not answering|not heard|not live|No recent report/i.test(JSON.stringify(now))], [0, false]);
    check("the page was right before that", lined["ans-title"] === "Everything is shut and locked.");
}

console.log("\na request that never reached the house says nothing about the cameras");
{
    const page = homePage({ keep: ["_refreshCamHealth"], cameras: { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } } });
    let reply = null;
    page.ctx.fetch = async url => { if (!/streams\.json/.test(url) || !reply) throw new TypeError("Load failed"); return reply(); };
    page.run("_heavyStarted = true");
    page.draw([LOCK(true)]);
    const list = () => page.el("look").querySelector("ul").textContent;
    await page.run("_refreshCamHealth()"); page.run("renderAll()");
    check("no answer: not called a fault", !/Camera health/.test(list()), list());
    reply = () => ({ ok: false, status: 404 });
    await page.run("_refreshCamHealth()"); page.run("renderAll()");
    check("no such summary on the server is one", /Camera health is not being updated/.test(list()), list());
    reply = () => ({ ok: true, json: async () => ({ _writeTs: page.now / 1000 - 5, _go2rtcUp: true, _cameraHealth: { "10.0.0.5": { state: "offline" } } }) });
    await page.run("_refreshCamHealth()"); page.run("renderAll()");
    check("a camera the summary calls offline is told", /The Garage camera is not answering/.test(list()) && !/Camera health/.test(list()), list());
    reply = null;
    await page.run("_refreshCamHealth()"); page.run("renderAll()");
    check("and still is when the next request fails", /The Garage camera is not answering/.test(list()), list());
}

console.log("\nreadings that have stopped say when they were read");
{
    const stamp = "2026-12-22 17:59:30";
    const dev = (id, name, o = {}) => ({ id, name, enabled: true, errorState: "", deviceTypeId: "x", onState: null, lastChanged: stamp, ...o, states: { lastSeen: stamp, ...(o.states || {}) } });
    const devices = [LOCK(true), dev(12, "Front Door", { onState: false, states: { onOffState: false } }), dev(13, "Garage Door", { states: { doorState: "closed", direction: "" } }),
        dev(14, "Hall Lamp", { onState: true }), dev(15, "Car Battery", { states: { voltage: "12.6", "voltage.ui": "12.6 V" } }),
        dev(16, "Attic Plug", { enabled: false, onState: true }), dev(17, "Study Sensor", { states: { temperature: "18" } })];
    const favourites = [{ type: "door", id: 12, lockId: 11, label: "Front Door" }, { type: "door", id: 13, label: "Garage" }, { type: "device", id: 14 },
        { type: "group", label: "Lamps", devices: [{ id: 14 }] }, { type: "device", id: 15, state: "voltage" }, { type: "device", id: 16 },
        { type: "device", id: 99, label: "Gone" }, { type: "page", page: "flow.html" }, { type: "room", room: "Study" }];
    const page = homePage({ config: { favourites } });
    page.run(`ROOMS = ${JSON.stringify({ rooms: { Study: { sensors: [17] } } })}`);
    const lines = () => page.el("favourites").querySelectorAll(".fav-tile").map(t => t.querySelector(".fav-state").textContent);
    const heading = () => page.el("s-rooms").querySelector("h2").textContent;
    page.draw(devices);
    checkEq("while they come: as they are", lines(), ["Locked", "Shut", "On", "On", "12.6 V", "Disabled", "Not in Indigo", "Power flow", "18.0\u00b0"]);
    checkEq("and the rooms", heading(), "Rooms");
    const asked = tiles => page.el("favourites").querySelectorAll(".fav-tile").map(t => [t.getAttribute("data-door-intent"), t.getAttribute("data-group-intent"), t.classList.contains("on")]);
    const before = asked();
    await page.advance(31000); page.run("renderAll()");
    checkEq("stopped: each says when, but for what is not a reading",
            lines(), ["Locked at 6pm", "Shut at 6pm", "On at 6pm", "On at 6pm", "12.6 V at 6pm", "Disabled", "Not in Indigo", "Power flow", "18.0\u00b0 at 6pm"]);
    checkEq("and the rooms", heading(), "Rooms at 6pm");
    checkEq("what a press would ask for is the same", asked(), before);
    await page.advance(24 * 3600 * 1000); page.run("renderAll()");
    checkEq("with its day the day after", lines()[0], "Locked at 6pm yesterday");
    page.draw(devices);
    checkEq("the next reading takes the time away", lines()[0], "Locked");
}

console.log("\na browser that is not paired yet");
{
    const page = homePage();
    page.ctx.INDIGO_CONFIG.baseURL = "http://192.0.2.10:8176";
    const saved = [];
    let focused = "";
    page.ctx.IndigoAPI = { saveConfig: c => saved.push(c) };
    page.ctx.location = { origin: "http://192.0.2.10:8176", reload() { saved.push("reload"); } };
    page.run("showConfigForm()");
    const form = page.el("config-form");
    const words = form.textContent.replace(/\s+/g, " ");
    check("says how, in words a person knows", /Choose Generate One-Time Setup Link \(\+QR\) in Indigo's Plugins menu, under Dashboards\./.test(words)
        && !/\u2192|\u2014|inject|credential|URL/.test(words), words);
    checkEq("its heading is the page's title", form.querySelectorAll("h1").map(h => h.textContent), ["Connect this browser to the house."]);
    check("the frame goes, as no other page could open, and the form stands alone", !page.el("dash-nav") && page.el("content").className === "d-page d-alone");
    const once = { dash_key_refused: "1" };
    page.ctx.sessionStorage = { getItem: k => once[k] ?? null, setItem: (k, v) => { once[k] = v; }, removeItem: k => { delete once[k]; } };
    page.run("showConfigForm()");
    check("a key the house refused is said to be refused, and once", /The house refused the key this browser had/.test(page.el("config-form").textContent) && !("dash_key_refused" in once));
    page.run("showConfigForm()");
    check("and not to a browser that never had one", /This browser is not paired yet\./.test(page.el("config-form").textContent));
    const url = page.el("cfg-url"), key = page.el("cfg-key");
    url.value = "http://192.0.2.10:8176/"; key.value = " ";
    url.focus = () => { focused = "address"; }; key.focus = () => { focused = "key"; };
    page.run("connect()");
    checkEq("Connect with no key: nothing is saved, and the field to fill is the one in use", [saved, focused], [[], "key"]);
    url.value = ""; key.value = "k";
    page.run("connect()");
    checkEq("and with no address", [saved, focused], [[], "address"]);
    url.value = "http://192.0.2.10:8176/";
    page.ctx.IndigoAPI = { saveConfig() { throw new Error("SecurityError"); } };
    const why = page.el("config-form").querySelector(".d-answer p");
    let seen = 0;
    why.scrollIntoView = () => { seen++; };
    page.run("connect()");
    checkEq("the reason is brought into sight, as on a phone it is above the button", seen, 1);
    checkEq("a browser that will not keep the key: the reason is said, what was typed stays, and nothing is loaded again", [why.textContent, why.getAttribute("role"), key.value, saved],
            ["This browser would not let the page save the key, so it cannot be paired. Private browsing, or a setting that blocks website data, usually causes this.", "alert", "k", []]);
    page.ctx.IndigoAPI = { saveConfig: c => saved.push(c) };
    page.run("connect()");
    checkEq("both: saved, and the page starts again", saved, [{ baseURL: "http://192.0.2.10:8176", apiKey: "k" }, "reload"]);
}

console.log("\nthe room list is read again, so that a new sensor counts without a reload");
{
    const page = homePage();
    const read = [];
    page.ctx.fetch = async url => { if (/^rooms\.json/.test(url)) read.push(page.now); return { ok: /^rooms\.json/.test(url), json: async () => ({ rooms: { [`Room ${read.length}`]: { sensors: [] } } }) }; };
    for (const f of ["_refreshOwm", "_refreshNightSetup", "_refreshPlan", "_refreshSavingsTile", "_refreshLaundry"]) page.ctx[f] = async () => {};
    const start = page.now, minutes = () => read.map(t => Math.round((t - start) / 60000));
    page.run("bootCommandCentre()");
    await page.advance(9 * 60000);
    checkEq("once as the page opens", minutes(), [0]);
    await page.advance(12 * 60000);
    checkEq("and every ten minutes", minutes(), [0, 10, 20]);
    checkEq("the newest list is the one in use", page.run("Object.keys(ROOMS.rooms)[0]"), "Room 3");
    page.doc.hidden = true; page.doc.say("visibilitychange");
    await page.advance(3 * 3600 * 1000);
    checkEq("not while the page is hidden", minutes().length, 3);
    page.doc.hidden = false; page.doc.say("visibilitychange");
    await page.advance(0);
    checkEq("at once when it is shown again", minutes().slice(3), [201]);
    page.doc.hidden = true; page.doc.say("visibilitychange"); await page.advance(5000);
    page.doc.hidden = false; page.doc.say("visibilitychange"); await page.advance(0);
    checkEq("but not twice in a minute", minutes().length, 4);
}

console.log("\nthe battery plan's chart on a very wide screen");
{
    const page = homePage({ width: 2560 });
    const asked = [];
    page.ctx.PlanView.legend = () => "";
    page.ctx.PlanView.chart = (plan, now, o) => { asked.push([o.width, !page.el("s-plan").hidden, page.el("home").classList.contains("d-has-plan")]); return plan.slots.length ? "<svg></svg>" : ""; };
    page.el("s-plan").clientWidth = 542;
    page.run("PLAN = { slots: [1] }; renderPlan(Date.now())");
    checkEq("drawn at its card's width from the first time, its column already open", asked, [[500, true, true]]);
    page.run("PLAN = { slots: [] }; renderPlan(Date.now())");
    checkEq("a plan with nothing in it keeps no column", [page.el("s-plan").hidden, page.el("home").classList.contains("d-has-plan"), page.el("top3").classList.contains("h-plan")], [true, false, false]);
    page.resize(1440);
    page.run("PLAN = { slots: [1] }; renderPlan(Date.now())");
    checkEq("and below 1900 px none is drawn", [asked.length, page.el("s-plan").hidden], [2, true]);
}

console.log("\nthe words as they are drawn");
{
    const stamp = "2026-12-22 17:59:30";
    const dev = (id, name, o = {}) => ({ id, name, enabled: true, errorState: "", deviceTypeId: "x", onState: null, lastChanged: stamp, ...o, states: { lastSeen: stamp, ...(o.states || {}) } });
    const devices = [dev(1, "Attic Fan", { onState: false }), dev(2, "Heat Blanket", { onState: true }),
        dev(3, "Study Lamp", { onState: true, deviceTypeId: "z2mLight" }), dev(4, "Study Sensor", { states: { temperature: "18" } }),
        dev(5, "Study Plug", { onState: true }), dev(6, "Den Window", { onState: true, deviceTypeId: "z2mContactSensor" }), dev(7, "Den Lamp", { onState: true, deviceTypeId: "z2mLight" }),
        dev(8, "Loft Radiator", { deviceTypeId: "evoZone", states: { temperatureInput1: "14.2", setpointHeat: 12, trvStatus: "ok", trvLastSeen: stamp } }),
        dev(9, "Tower Radiator", { deviceTypeId: "evoZone", states: { temperatureInput1: "16.8", setpointHeat: 12, trvStatus: "ok", trvLastSeen: stamp } })];
    const favourites = [{ type: "device", id: 1 }, { type: "device", id: 2 }, { type: "room", room: "Study" }, { type: "room", room: "Den" }, { type: "room", room: "Old Room" }];
    const page = homePage({ config: { favourites } });
    page.run(`ROOMS = ${JSON.stringify({ rooms: { Study: { lights: [3], sensors: [4], plugs: [5] }, Den: { windows: [6], lights: [7] }, Loft: { radiators: [8] }, Tower: { radiators: [8], plugs: [5] }, Yard: { radiators: [8, 9] } } })}`);
    page.ctx.DashUI.noteOpenSince({ 6: NOW / 1000 - 6600 }, NOW / 1000, NOW);
    page.draw(devices);
    const words = el => (el ? el.textContent.replace(/\s+/g, " ").trim() : null);
    const tile = name => page.el("favourites").querySelectorAll(".fav-tile").find(t => words(t.querySelector(".fav-name")) === name);
    const line = name => words(tile(name).querySelector(".fav-state"));
    checkEq("a favourite that opens a room says something of the room", [line("Study"), line("Den")], ["18.0\u00b0, 1 light on", "Window open"]);
    check("and its last word is not left on a line alone", / 1\u00a0light\u00a0on$/.test(tile("Study").querySelector(".fav-state").textContent));
    check("in red where something there is open or wrong", tile("Den").classList.contains("d-fault") && !tile("Study").classList.contains("d-fault"));
    checkEq("a room no longer in the house has no line, and still opens", [line("Old Room"), tile("Old Room").getAttribute("href")], [null, "room.html?room=Old%20Room"]);
    const icon = name => tile(name).querySelector("svg").getAttribute("data-n");
    checkEq("a fan is a fan and a heat blanket a bed", [icon("Attic Fan"), icon("Heat Blanket")], ["fan", "bed"]);
    const rooms = page.el("s-rooms").querySelectorAll(".d-room");
    checkEq("a room's line reads as one line", rooms.map(r => words(r.querySelectorAll(".d-dim")[0])), ["Window open, 1 light on", "At radiator", "1 light on, 1 plug on", "1 plug on", "14.2\u00b0 and 16.8\u00b0 at radiators"]);
    checkEq("with one mark at its front, and none beside a fault", rooms.map(r => r.querySelectorAll(".d-mark").length), [0, 0, 1, 1, 0]);
    check("each thing said is kept whole where the line turns, the mark with the first",
          rooms[2].innerHTML.includes('<span><i class="d-mark"></i>1\u00a0light\u00a0on,</span> <span>1\u00a0plug\u00a0on</span>')
          && /\.d-room \.d-dim>span\{display:inline-block\}/.test(css), rooms[2].innerHTML);
    checkEq("a figure read at the radiator says so once, to who cannot see that it is grey too, and one read in the room does not",
            rooms.map(r => words(r.querySelector(".d-t"))), [null, "14.2\u00b0", "18.0\u00b0", "14.2\u00b0 at the radiator", null]);
    check("nor is the last word of two radiators' line left alone", rooms[4].innerHTML.includes("16.8\u00b0 at\u00a0radiators"), rooms[4].innerHTML);
    checkEq("what is open, and since when", [words(page.el("ans-title")), words(page.el("ans-line"))],
            ["The den window is open.", "It has been open since 4:10pm. 18.0\u00b0 indoors. No radiators are heating."]);

    // The pill: pale red for what is open or has failed, amber for what can wait.
    const look = () => [words(page.el("look").querySelector("summary")), page.el("look").classList.contains("h-later")];
    page.draw(devices.concat(dev(9, "Hall Plug", { errorState: "no ack" })));
    checkEq("something that has failed", look(), ["1 other thing to look at", false]);
    page.run("LOWBATT = { ok: true, items: [{ name: 'Porch Sensor' }], history: true, threshold: 20 }; _attAt.battery = Date.now()");
    page.draw(devices);
    checkEq("a battery running low can wait", look(), ["1 other thing to look at", true]);
    const own = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
    check("and wears the amber, not the red, as a notice does that is not of a fault",
          /#look\.h-later summary, #house-banner\.h-warn \{[^}]*var\(--warn-tint\)[^}]*var\(--warn\)/.test(own));
    const windows = Array.from({ length: 12 }, (_, i) => dev(50 + i, "Window " + (i + 1), { onState: true, deviceTypeId: "z2mContactSensor" }));
    page.run(`ROOMS = ${JSON.stringify({ rooms: { House: { windows: windows.map(w => w.id) } } })}; NIGHT_SETUP = ${JSON.stringify({ openings: windows.map(w => w.id), locks: [], garages: [] })}`);
    page.draw(windows);
    checkEq("twelve open: three named, and the list has every one",
            [words(page.el("ans-line")), look(), page.el("look").querySelectorAll("li").filter(li => /is open/.test(li.textContent)).length],
            ["The window 1, the window 2, the window 3 and nine more.", ["See all 12, and 1 other thing to look at", false], 12]);
}

console.log("\nwhich doors count is Night check's choice: until it is known nothing is called open");
{
    const door = (id, name, open) => ({ id, name, class: "indigo.SensorDevice", deviceTypeId: "contact", enabled: true, errorState: "", onState: open,
                                        lastChanged: "2026-12-22 17:20:00", states: { onOffState: open } });
    const house = [door(81, "Back Door", false), door(82, "Cupboard Door", true)];
    const config = { siteName: "Our House" };
    const page = homePage({ config, nightRead: null });
    page.run("ROOMS = { rooms: { Hall: { windows: [82], lights: [] } } }");
    const title = () => page.el("ans-title").textContent, line = () => page.el("ans-line").textContent;
    const replies = [];
    page.ctx.DashUI.message = name => new Promise((ok, no) => { replies.push({ name, ok, no }); });
    page.run("_refreshNightSetup()");
    page.draw(house);
    checkEq("not asked the question twice, and no answer yet", replies.map(r => r.name), ["nightCheck"]);
    check("the title waits rather than call a cupboard open", title() === "" && !!page.el("ans-title").querySelector(".d-skel"), title());
    check("and its room is not red", !/d-fault/.test(page.el("s-rooms").innerHTML) && /Inside door open/.test(page.el("s-rooms").textContent), page.el("s-rooms").textContent);
    replies[0].ok({ ok: true, setup: { openings: [81], locks: [], garages: [] } });
    await page.advance(0);
    checkEq("then it is the chosen ones it speaks of", title(), "Everything is shut.");

    // The question is refused, as while the plugin restarts.
    const other = homePage({ config, nightRead: null });
    let refuse = true, asked = 0;
    other.ctx.DashUI.message = async () => { asked++; if (refuse) throw new Error("restarting"); return { ok: true, setup: { openings: [81], locks: [], garages: [] } }; };
    other.run("_refreshNightSetup()");
    await other.advance(0);
    other.draw(house);
    checkEq("a choice that cannot be had: they all count", other.el("ans-title").textContent, "The cupboard door is open.");
    check("and it says why", /Every door and window is counted for now, because the choice made on Night check could not be read\./.test(other.el("ans-line").textContent), other.el("ans-line").textContent);
    refuse = false;
    await other.advance(16000);
    checkEq("asked again within the quarter minute, not after five", [asked, other.el("ans-title").textContent], [2, "Everything is shut."]);
    check("and the reason goes", !/counted for now/.test(other.el("ans-line").textContent));
    refuse = true;
    other.run("_refreshNightSetup()");
    await other.advance(0);
    checkEq("a choice once read stands when a later question is refused", other.el("ans-title").textContent, "Everything is shut.");

    // No answer at all.
    const mute = homePage({ config, nightRead: null });
    mute.ctx.DashUI.message = () => new Promise(() => {});
    mute.run("_refreshNightSetup()");
    mute.draw(house);
    check("no answer: it waits", mute.el("ans-title").textContent === "");
    await mute.advance(4000);
    mute.draw(house);
    checkEq("but for four seconds, not for ever", mute.el("ans-title").textContent, "The cupboard door is open.");

    // A stored choice that cannot be used.
    const bad = homePage({ config, nightRead: null });
    bad.ctx.DashUI.message = async () => ({ ok: true, setup: null, error: "nightCheck must be an object" });
    bad.run("_refreshNightSetup()");
    await bad.advance(0);
    bad.draw(house);
    check("a stored choice that cannot be used is told of too", /counted for now/.test(bad.el("ans-line").textContent));
    const none = homePage({ config, nightRead: null });
    none.ctx.DashUI.message = async () => ({ ok: true, setup: null, rev: 1 });
    none.run("_refreshNightSetup()");
    await none.advance(0);
    none.draw(house);
    check("a house that has never chosen is told nothing of it", none.el("ans-title").textContent === "The cupboard door is open." && !/counted for now/.test(none.el("ans-line").textContent));

    // This browser keeps the last choice it read: opened while the plugin
    // restarts, Home used to call a cupboard open until the first answer.
    const kept = JSON.stringify({ setup: { openings: [81], locks: [], garages: [] } });
    checkEq("the choice read is kept in this browser", other.store.dash_night_choice, kept);
    checkEq("and so is that none has been made", none.store.dash_night_choice, '{"setup":null}');
    check("a choice that could not be used is not", !("dash_night_choice" in bad.store));
    const again = homePage({ config, nightRead: "own", store: { dash_night_choice: kept } });
    let answer = null;
    again.ctx.DashUI.message = async () => { if (!answer) throw new Error("restarting"); return answer; };
    again.draw(house);
    checkEq("a page opened meanwhile speaks at once, and rightly", [again.el("ans-title").textContent, again.el("ans-line").textContent], ["Everything is shut.", ""]);
    again.run("_refreshNightSetup()");
    await again.advance(60000);
    again.draw(house);
    checkEq("and goes on doing so while it is refused", again.el("ans-title").textContent, "Everything is shut.");
    answer = { ok: true, setup: { openings: [81, 82], locks: [], garages: [] } };
    again.run("_refreshNightSetup()");
    await again.advance(0);
    checkEq("until it reads another", again.el("ans-title").textContent, "The cupboard door is open.");
    const spoilt = homePage({ config, nightRead: "own", store: { dash_night_choice: "{not json" } });
    checkEq("a spoilt record is no record", spoilt.run("NIGHT_READ"), null);

    // A paired guest's device is never told the choice, so Home does not judge.
    const guest = homePage({ config: { ...config, guestToken: "g" }, nightRead: "own", store: { dash_night_choice: kept } });
    let put = 0;
    guest.ctx.DashUI.message = async () => { put++; throw new Error("this device has no API key"); };
    guest.run("_heavyStarted = true; _refreshNightSetup()");
    guest.draw(house);
    await guest.advance(3600000);
    guest.draw(house);
    checkEq("a guest is told of the house, not of its doors", [guest.el("ans-title").textContent, /open|shut|Cannot tell/.test(guest.el("ans-line").textContent)], ["Our House", false]);
    checkEq("the question it may not ask is not asked", put, 0);
    // The charger's own page is not a guest's: the tile leads to the card on Now, and where there is no Now nowhere.
    const tile = c => homePage({ config: { ...config, ...c } }).el("charger-card").getAttribute("href");
    checkEq("the charger's tile leads a guest to its card on Now", [tile({ guestToken: "g" }), tile({ guestToken: "g", sigenAvailable: false }), tile({})], ["energy.html#ev-card", null, "charger.html"]);
    guest.el("card-money").hidden = true;               // as the page is sent
    guest.run("applySigenAvailability(); renderFirstFrame(false)");
    check("the waiting card is the battery's alone", !guest.el("card-battery").hidden && guest.el("card-money").hidden);
    guest.draw([{ id: 900, name: "Battery", class: "indigo.Device", enabled: true, errorState: "", lastChanged: "", states: { batterySoc: 41 } }]);
    check("no card waits for the money it is not given", guest.el("card-money").hidden);
    check("and the battery says how full it is, not that the plan is late", !/plan/.test(guest.el("card-battery").textContent), guest.el("card-battery").textContent);
    check("nor is it told that not everything was checked", guest.el("look").hidden, guest.el("look").textContent);

    // One question at a time, however long there is no answer: each five
    // minutes used to add a chain of its own, 15,744 questions in the sixth hour.
    const long = homePage({ config, nightRead: null });
    let n = 0;
    long.ctx.DashUI.message = async () => { n++; throw new Error("restarting"); };
    long.run("_refreshNightSetup(); setInterval(_refreshNightSetup, 300000)");
    await long.advance(3600000);
    const first = n;
    await long.advance(3600000);
    check("no answer for two hours: asked four times a minute in both, not more and more", first <= 256 && n - first <= 256 && n - first >= 230, [first, n - first].join());
}

console.log("\na group tile is red until its lamps show it");
{
    const page = homePage({ config: { favourites: [{ type: "group", label: "Lamps", devices: [{ id: 1, name: "One" }, { id: 2, name: "Two" }] }, { type: "device", id: 3 }] } });
    const lamps = { 1: false, 2: false, 3: false }, sent = [];
    let follow = 500;
    page.ctx.IndigoAPI = class { onAuthFailure() {}
        async set(id, on) { sent.push([id, on]); if (follow != null) page.ctx.setTimeout(() => { lamps[id] = on; }, follow); }
        turnOn(id) { return this.set(id, true); } turnOff(id) { return this.set(id, false); }
        async getDevice(id) { return { id, onState: lamps[id] }; } };
    const list = () => [1, 2, 3].map(id => ({ id, name: "Lamp " + id, class: "indigo.RelayDevice", deviceTypeId: "", enabled: true, errorState: "", onState: lamps[id], states: {} }));
    page.ctx.loadSummary = async () => page.draw(list());
    page.run("setupFavourites()");
    page.draw(list());
    const tile = i => page.el("favourites").querySelectorAll(".fav-tile")[i || 0], red = i => tile(i).classList.contains("busy");
    const press = i => page.el("favourites").listeners.click[0]({ target: tile(i) });
    const said = i => (tile(i).querySelector(".dsh-act-txt") || { textContent: "" }).textContent;
    press(); await page.advance(0);
    checkEq("pressed: every member is sent for, and it is red", [sent, red()], [[[1, true], [2, true]], true]);
    lamps[3] = true; page.draw(list());                       // another tile changes, so all are drawn anew
    check("still red when the tiles are drawn anew", red());
    press(); await page.advance(0);
    checkEq("pressed again meanwhile, nothing more is sent", sent.length, 2);
    await page.advance(1200);
    checkEq("the lamps show it, and the red ends", [red(), tile().classList.contains("on"), said()], [false, true, ""]);
    press(); await page.advance(900); press(); await page.advance(6000);
    checkEq("off and then on again at once: no false word about the first", [sent.slice(2).map(s => s[1]), said(), lamps[1]], [[false, false, true, true], "", true]);
    follow = null; press(); await page.advance(4400);
    checkEq("lamps that ignore it are told of", [said(), red()], ["0 of 2 went off", false]);
    press(3 - 2); await page.advance(400);
    check("a single lamp's tile is red as long", red(1));
    await page.advance(4400);
    checkEq("and says so when nothing comes of it", [red(1), said(1)], [false, "No confirmation — check it"]);
}

{
    // F-016: the list asked for before the press comes after it, and is older than what the lamps were seen to do.
    const page = homePage({ config: { favourites: [{ type: "group", label: "Lamps", devices: [{ id: 1 }, { id: 2 }, { id: 9, openLoop: true }] }, { type: "device", id: 1 }] } });
    const lamps = { 1: false, 2: false, 9: false };
    let refuse = null;
    page.ctx.IndigoAPI = class { onAuthFailure() {}
        async turnOn(id) { if (refuse) throw refuse; lamps[id] = true; } async turnOff(id) { if (refuse) throw refuse; lamps[id] = false; }
        async getDevice(id) { return { id, onState: lamps[id] }; } };
    const as = on => [1, 2, 9].map(id => ({ id, name: "Lamp " + id, class: "indigo.RelayDevice", deviceTypeId: "", enabled: true, errorState: "", onState: on, states: {} }));
    page.ctx.loadSummary = async () => {};
    page.run("setupFavourites()");
    page.draw(as(false));
    const tile = () => page.el("favourites").querySelector(".fav-tile"), words = () => tile().querySelector(".fav-state").textContent;
    const press = () => page.el("favourites").listeners.click[0]({ target: tile() });
    press(); await page.advance(700);
    checkEq("the lamps have come on, the fire with them, and the tile says so before any new list", [tile().classList.contains("busy"), words()], [false, "On"]);
    page.draw(as(false));
    checkEq("a list from before the press does not flick it back", words(), "On");
    await page.advance(3600); page.draw(as(false));
    checkEq("a list that still says so three seconds later is believed", words(), "Off");
    const one = () => page.el("favourites").querySelectorAll(".fav-tile")[1], says = () => one().querySelector(".fav-state").textContent;
    page.el("favourites").listeners.click[0]({ target: one() }); await page.advance(700);
    checkEq("a lamp of its own comes on", [one().classList.contains("busy"), says()], [false, "On"]);
    page.draw(as(false));
    checkEq("nor does an older list flick that back", says(), "On");
    await page.advance(3600); page.draw(as(false));
    checkEq("nor is that held for longer", says(), "Off");
    refuse = Object.assign(new Error("HTTP 500"), { status: 500 });
    press(); await page.advance(700);
    const why = page.ctx.DashAction.why(refuse);
    checkEq("every command refused: the tile says why, as one lamp's does", [tile().querySelector(".dsh-act-txt").textContent, why.length > 5], ["Failed \u2014 " + why, true]);
}

console.log("\na tile that has just moved, and one not read yet");
{
    const page = homePage({ cameras: { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } }, config: { favourites: [{ type: "device", id: 3 }, { type: "group", label: "Lamps", devices: [{ id: 3, name: "One" }] }] } });
    const sent = [], fav = page.el("favourites");
    page.ctx.IndigoAPI = class { onAuthFailure() {} async turnOn(id) { sent.push(id); } async turnOff(id) { sent.push(-id); } async getDevice(id) { return { id, onState: true }; } };
    page.ctx.loadSummary = async () => {};
    let top = 300;
    fav.getBoundingClientRect = () => ({ top, bottom: top + 200 });
    page.run("setupFavourites(); renderFirstFrame(false)");
    const press = (i, by) => fav.listeners.click[0]({ target: fav.querySelectorAll(".fav-tile")[i], detail: by === "key" ? 0 : 1, preventDefault() {} });
    press(0); press(1); await page.advance(700);
    checkEq("before the first reading On or Off is not known, so nothing is sent", sent, []);
    top = 390; page.draw([{ id: 3, name: "One", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: false, states: {} }]);
    press(0); await page.advance(400); press(0);
    checkEq("the tiles dropped a row: a tap meant for what stood there does nothing", sent, []);
    press(0, "key"); await page.advance(0);
    checkEq("a key is not aimed at a place, so it counts", sent, [3]);
    await page.advance(5000); press(0); await page.advance(0);
    checkEq("half a second later the tap counts too", sent.length, 2);
    page.draw([{ id: 3, name: "One", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, states: {} }]);
    await page.advance(5000); sent.length = 0; press(0); await page.advance(0);
    checkEq("drawn again in the same place: at once", sent, [-3]);
    // The camera's own words come after the picture, and a second line of them moves the tiles as well.
    const words = say => page.run(`window.CAMERA_CONFIG.names["10.0.0.5"] = ${JSON.stringify(say)}; (() => { const peek = document.getElementById("peek"); paintPeekWords(peek, peek.querySelector("img")); })()`);
    await page.cameras(); await page.advance(5000); sent.length = 0;
    top = 413; words("Garage and the whole of the drive"); press(0); await page.advance(0);
    checkEq("the camera's words took a second line: a tap meant for what stood there does nothing", sent, []);
    await page.advance(5000); words("Garage"); press(0); await page.advance(0);
    checkEq("and where they moved nothing the tap counts at once", sent.length, 1);
}
{
    const page = homePage({ config: { favourites: [{ type: "device", id: 3 }] } });
    const answer = page.ctx.document.querySelector("#top3 > .d-answer");
    page.ctx.innerWidth = 390;
    answer.offsetHeight = 172;
    page.el("favourites").getBoundingClientRect = () => ({ top: 0, bottom: 0 });
    page.run("renderFirstFrame(false)");
    checkEq("a first visit keeps no room", answer.style.minHeight, "");
    page.draw([]);
    checkEq("how high the answer was is remembered, for this width", [page.store.dash_answer_height, answer.style.minHeight], ["390:172", ""]);
    const next = homePage({ config: { favourites: [{ type: "device", id: 3 }] }, store: page.store }), its = next.ctx.document.querySelector("#top3 > .d-answer");
    next.el("favourites").getBoundingClientRect = () => ({ top: 0, bottom: 0 });
    next.ctx.innerWidth = 390; next.run("renderFirstFrame(false)");
    checkEq("the next visit keeps that much until it has its answer", its.style.minHeight, "172px");
    next.draw([]);
    checkEq("and then lets go", its.style.minHeight, "");
    next.ctx.innerWidth = 844; next.run("_lastUpdate = 0; favPlace()");
    checkEq("turned on its side it was another height", its.style.minHeight, "");
}

console.log("\na house just set up");
{
    const open = config => { const h = homePage({ config: Object.assign({ sigenAvailable: false }, config) }); h.run("ROOMS = { rooms: [] }"); return h; };
    const page = open({ favourites: [] });
    page.run("renderFirstFrame(true)");
    check("not before the house has been read", page.el("s-start").hidden);
    page.draw([]);
    checkEq("nothing chosen yet: it says where to begin", [page.el("s-start").hidden, page.el("s-start").querySelector("a").getAttribute("href")], [false, "settings.html"]);
    const some = open({ favourites: [{ type: "device", id: 3 }] });
    some.draw([]);
    check("with one favourite it does not", some.el("s-start").hidden);
    const guest = open({ favourites: [], guestToken: "t" });
    guest.draw([]);
    check("nor to a guest, who can choose nothing", guest.el("s-start").hidden);
}

console.log("\nwhat is asked first");
{
    const page = homePage({ nightRead: "own", keep: ["loadSummary", "_refreshBatteries", "_refreshSigen", "_refreshInsights", "_refreshLogWatch"],
        config: { favourites: [], scripts: { laundry: true } }, cameras: { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } } });
    const order = [];
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} async getDevices() { await page.ctx.DashGate.check(); order.push("devices"); return []; } };
    page.ctx.DashUI.cameraStills = async () => { await page.ctx.DashGate.check(); order.push("cameraStills"); return page.patterns; };
    page.ctx.DashUI.message = async name => { await page.ctx.DashGate.check(); order.push(name); throw new Error("not now"); };
    page.ctx.DashGate = page.ctx.window.DashGate = { check: () => new Promise(ok => page.ctx.setTimeout(() => ok("ok"), 20)), reason: () => "" };
    page.run("bootCommandCentre()");
    await page.advance(3000);
    checkEq("the devices, which the sentence waits for, then the picture, then the rest", order.slice(0, 2), ["devices", "cameraStills"]);
    check("and the rest is asked too", ["nightCheck", "sigenApi", "lowBatteries", "homeInsights", "logErrors", "laundryPlan"].every(q => order.includes(q)), order.join());
}

console.log("\nHome from its first line: asked, answered, drawn, and asked again");
{
    const page = homePage({ keep: ["loadSummary", "_refreshSigen"], config: { favourites: [{ type: "device", id: 3 }], sigenDeviceId: 900 } });
    let soc = 54, on = false, asked = [];
    const sigen = () => ({ id: 900, name: "Battery", class: "indigo.Device", enabled: true, errorState: "", lastChanged: "", states: { batterySoc: 41, pvPowerWatts: 2100, homePowerWatts: 640, gridPowerWatts: 0, batteryPowerWatts: 1400, pvDailyKwh: 3 } });
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {}
        async getDevices() { asked.push("devices"); return [sigen(), { id: 3, name: "Desk Lamp", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: on, states: {} }]; } };
    page.ctx.DashUI.message = async (name, q) => {
        asked.push(name);
        if (name !== "sigenApi" || q.path !== "status") throw new Error("not now");
        return { battery: { soc_pct: soc }, solar: { today_kwh: 8 }, grid: {}, home: {},
                 money_today: today({ std: 405, bought: 39, sold: 0 }) };
    };
    const sitting = {};
    page.ctx.sessionStorage = { getItem: k => sitting[k] ?? null, setItem: (k, v) => { sitting[k] = String(v); }, removeItem: k => { delete sitting[k]; } };
    page.run("bootCommandCentre()");
    await page.advance(4000);
    const says = id => page.el(id).textContent.replace(/\s+/g, " ").trim();
    check("the battery's level is the energy plugin's own, not the device's older one", /54%/.test(says("card-battery")) && !/41%/.test(says("card-battery")), says("card-battery"));
    check("the money too", /\u00a33\.05/.test(says("card-money")), says("card-money"));
    check("and what is being used now", !page.el("s-power").hidden && /640 W|0\.64 kW/.test(says("s-power")), says("s-power"));
    check("the lamp stands on its tile", /Desk Lamp/.test(says("favourites")) && /Off/.test(says("favourites")), says("favourites"));
    soc = 53; on = true; asked = [];
    await page.advance(31000);
    check("asked again by itself, and drawn", /53%/.test(says("card-battery")) && /On/.test(says("favourites")) && asked.includes("sigenApi") && asked.includes("devices"), says("card-battery"));
    page.ctx.DashUI.message = async () => { throw new Error("gone"); };
    await page.advance(130000);
    check("no answer for two minutes: the level is the device's, and it says it is not live", /41%/.test(says("card-battery")) && /Not live/.test(says("card-battery")), says("card-battery"));
    page.doc.hidden = true; asked = [];
    await page.advance(120000);
    checkEq("nobody is looking: nothing is asked", asked, []);
}

console.log("\nHome from the list that the tab kept, until the house has answered (F-189)");
{
    const page = homePage({ keep: ["loadSummary", "_refreshSigen"], config: { favourites: [{ type: "device", id: 3 }, { type: "door", id: 4, lockId: 5, label: "Front Door" }] } });
    const lamp = { id: 3, name: "Desk Lamp", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, states: {} };
    const door = { id: 4, name: "Porch Contact", class: "indigo.SensorDevice", enabled: true, errorState: "", onState: false, lastChanged: "", states: { onOffState: false } };
    const lock = { id: 5, name: "Porch Lock", class: "indigo.RelayDevice", enabled: true, errorState: "", onState: true, lastChanged: "", states: { onOffState: true } };
    let draw = null, said = [], house = null;
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {}
        firstFromKept(d) { draw = d; return { over() { said.push("over"); }, missed() { said.push("missed"); return true; } }; }
        getDevices() { return new Promise((ok, no) => { house = { ok, no }; }); } };
    page.ctx.DashUI.message = async () => { throw new Error("not now"); };
    page.run("bootCommandCentre()");
    await page.advance(100);
    const says = id => page.el(id).textContent.replace(/\s+/g, " ").trim(), asked = d => ({ ...d, checking: true, onState: null, states: { onOffState: null } });
    draw(Object.assign([lamp, asked(door), asked(lock)], { kept: true, readAt: page.now - 60000 }));
    check("the lamp stands as it was", /Desk Lamp ?On/.test(says("favourites")), says("favourites"));
    check("the door is being checked: not shut, not locked, and not a fault", /Front Door ?Checking/.test(says("favourites")) && !/locked|shut|closed|open/i.test(says("favourites")) && !page.el("favourites").querySelector(".d-fault"), says("favourites"));
    check("the sentence waits for a reading", !/shut|locked/i.test(says("ans-title")), says("ans-title"));
    // A garage door is named in rooms.json itself. Its device is in the kept list, but not its reading.
    page.run(`ROOMS = { rooms: { Shed: { lights: [3], doors: [{ deviceId: 6, label: "Shed Door", openAction: 1, closeAction: 2 }] } } }`);
    draw(Object.assign([lamp, asked(door), asked(lock), asked({ id: 6, name: "Shed Door", class: "indigo.CustomDevice", enabled: true, errorState: "", states: {} })], { kept: true, readAt: page.now - 60000 }));
    checkEq("nor is a room's garage door said to be out of reach before the house has answered", [/Shed ?1.light.on/.test(says("s-rooms")), /not answering/.test(says("s-rooms"))], [true, false]);
    house.no(new TypeError("Load failed"));
    await page.advance(1000);
    checkEq("no answer: what was drawn stands, and the frame is told", [said.includes("missed"), /Desk Lamp ?On/.test(says("favourites"))], [true, true]);
    await page.advance(12000);
    house.ok([{ ...lamp, onState: false }, door, lock]);
    await page.advance(1000);
    check("the house has answered: the tiles are now, and the door is said", said.includes("over") && /Desk Lamp ?Off/.test(says("favourites")) && /Front Door ?Locked/.test(says("favourites")), says("favourites"));
    // The door's own tile is red for what a person must not walk past, and for nothing else.
    const red = l => { page.run("_lastDevices = null"); draw(Object.assign(l, { kept: false })); page.ctx.__l = l; page.run("_lastDevices = __l; renderAll()"); return [says("favourites").replace(/^.*Front Door ?/, ""), !!page.el("favourites").querySelector(".fav-door.d-fault")]; };
    checkEq("shut and locked, unlocked, open", [red([lamp, door, lock]), red([lamp, door, { ...lock, onState: false, states: { onOffState: false } }]), red([lamp, { ...door, onState: true, states: { onOffState: true } }, { ...lock, onState: false, states: { onOffState: false } }])],
        [["Locked", false], ["Unlocked", true], ["Open", true]]);
}

console.log("\nHome opened while the plugin is being restarted");
{
    const page = homePage({ keep: ["loadSummary"], nightRead: "own" });
    let reason = "stopped", choice = { openings: [4], locks: [], garages: [] }, asked = 0;
    page.ctx.DashGate = { check: async () => (reason ? "down" : "up"), reason: () => reason };
    const door = (id, name, open) => ({ id, name, class: "indigo.SensorDevice", deviceTypeId: "z2mContactSensor", enabled: true, errorState: "", onState: open, lastChanged: "2026-12-22 17:59:00", states: { contact: !open, lastSeen: "2026-12-22 17:59:30" } });
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} async getDevices() { return [door(4, "Porch Door", false), door(5, "Cupboard Door", true)]; } };
    page.ctx.DashUI.message = async name => { if (name === "nightCheck") asked++; if (reason || name !== "nightCheck") throw new Error("the Dashboards plugin is restarting"); return { ok: true, setup: choice }; };
    page.run("bootCommandCentre()");
    const title = () => page.el("ans-title").textContent + " " + page.el("ans-line").textContent;
    const seen = [];
    for (let s = 0; s < 12; s++) { await page.advance(1000); seen.push(title()); }
    check("no door is called open while the choice of doors is only late", seen.every(t => !/open|counted/i.test(t)), seen.find(t => /open|counted/i.test(t)));
    reason = "";
    await page.advance(4000);
    check("back again: the choice is asked for and the house is judged by it", /Everything is shut/.test(title()) && asked > 2, title());
}
{
    const page = homePage({ keep: ["loadSummary"], nightRead: "own" });
    page.ctx.DashGate = { check: async () => "down", reason: () => "stopped" };
    const open = { id: 5, name: "Cupboard Door", class: "indigo.SensorDevice", deviceTypeId: "z2mContactSensor", enabled: true, errorState: "", onState: true, lastChanged: "", states: { contact: false } };
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} async getDevices() { return [{ ...open, states: { contact: false, lastSeen: "2026-12-22 18:0" + Math.min(9, Math.floor((page.now - Date.UTC(2026, 11, 22, 18)) / 60000)) + ":00" } }]; } };
    page.ctx.DashUI.message = async () => { throw new Error("the Dashboards plugin is restarting"); };
    page.run("bootCommandCentre(); setInterval(loadSummary, 3000)");
    await page.advance(75000);
    check("a plugin that stays away does not hide an open door for longer than a minute", /open/i.test(page.el("ans-title").textContent), page.el("ans-title").textContent);
}

console.log("\nwhat is asked first, and what only some houses are asked");
{
    // F-022: the twelve pictures that time the line wait for the first tiles.
    const page = homePage({ keep: ["loadSummary"] });
    let come = null, strip = 0;
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} getDevices() { return new Promise(ok => { come = come || ok; }); } };
    page.ctx.DashUI.message = async () => { throw new Error("not now"); };
    page.ctx.DashUI.measuredClass = async () => "vpn";
    page.ctx.renderCamerasOnce = async () => { strip++; };
    page.run("bootCommandCentre()");
    await page.advance(3000);
    checkEq("no list yet: the strip waits", strip, 0);
    come([]); await page.advance(100);
    checkEq("the list is in: the strip starts", strip, 1);
    const slow = homePage({ keep: ["loadSummary"] });
    slow.ctx.IndigoAPI = page.ctx.IndigoAPI; slow.ctx.DashUI.message = page.ctx.DashUI.message; slow.ctx.DashUI.measuredClass = page.ctx.DashUI.measuredClass;
    slow.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} getDevices() { return new Promise(() => {}); } };
    let late = 0; slow.ctx.renderCamerasOnce = async () => { late++; };
    slow.run("bootCommandCentre()");
    await slow.advance(7900); const before = late; await slow.advance(300);
    checkEq("a list that never comes holds it up for eight seconds at most", [before, late], [0, 1]);
}
for (const [what, config, want] of [["a house with a heating controller: its holds and Boosts, each minute", { heatingControls: true }, 3], ["none: not asked", {}, 0], ["a guest: not asked", { heatingControls: true, guestToken: "made-up" }, 0]]) {
    const page = homePage({ config }), asked = [], got = [];
    page.ctx.IndigoAPI = class { static isConfigured() { return true; } onAuthFailure() {} async getDevices() { return []; } };
    page.ctx.DashUI.message = async name => { asked.push(name); if (name === "evoHomeStatus") return { ok: true, handHolds: [] }; throw new Error("not now"); };
    page.ctx.DashTile.zone.setStatus = r => got.push(r && r.ok);
    page.run("bootCommandCentre()");
    await page.advance(125000);
    checkEq(what, [asked.filter(n => n === "evoHomeStatus").length, got.length], [want, want]);
}

console.log("\nfavourites before the first reading, and one that has gone");
{
    const page = homePage({ config: { favourites: [{ type: "device", id: 71 }, { type: "device", id: 72, state: "voltage" }, { type: "device", id: 73, label: "Lamp" },
                                                   { type: "page", page: "flow.html" }, { type: "page", page: "energy.html" }] } });
    const tiles = () => page.el("favourites").querySelectorAll(".fav-tile").map(t => [t.querySelector(".fav-name").textContent, (t.querySelector(".fav-state") || {}).textContent, !!t.querySelector(".d-skel")]);
    page.run("renderFirstFrame(false)");
    checkEq("before a reading: no number for a name, only its place", tiles().slice(0, 3), [["", "\u2014", true], ["", "\u2014", true], ["Lamp", "\u2014", false]]);
    checkEq("a page's tile has its usual line, or none", tiles().slice(3), [["Flow", "Power flow", false], ["Energy", undefined, false]]);
    const plant = { id: 900, name: "Plant", enabled: true, errorState: "", lastChanged: "2026-12-22 17:59:30", states: { batterySoc: "62", lastSeen: "2026-12-22 17:59:30" } };
    page.run("window.__SIGEN_AT = Date.now(); window.__SIGEN_DATA = { battery: { soc_pct: 62, power_w: 0 } }");
    page.draw([plant, { id: 73, name: "Hall Lamp", enabled: true, errorState: "", onState: true, states: {} }]);
    checkEq("one no longer in the house says so, with the number Settings lists it by", tiles().slice(0, 3), [["#71", "Not in Indigo", false], ["#72", "Not in Indigo", false], ["Lamp", "On", false]]);
    checkEq("and the Flow tile says how full the battery is", tiles()[3], ["Flow", "Battery 62%", false]);
    page.run("window.__SIGEN_AT = Date.now() - 10 * 60000");
    page.draw([]);
    checkEq("while that is known", tiles()[3][1], "Power flow");
}

console.log("\na favourite that is on and has nothing at work on it");
{
    const favourites = [{ type: "device", id: 1 }], page = homePage({ config: { favourites } });
    const line = (on, watts, more) => {
        page.draw([{ id: 1, name: "Heat Blanket", class: "indigo.RelayDevice", enabled: true, errorState: "", deviceTypeId: "x", onState: on,
            states: { onOffState: on, ...(watts == null ? {} : { powerWatts: watts }) }, lastChanged: "2026-12-22 17:59:30", ...more }]);
        const tile = page.el("favourites").querySelector(".fav-tile");
        return [tile.querySelector(".fav-state").textContent, tile.classList.contains("on")];
    };
    checkEq("when the page has only just opened, one that changed half a minute ago may have been switched on then", line(true, 0), ["On", true]);
    await page.advance(31000);
    checkEq("it draws nothing, or next to nothing, either way: that is said, and it stays blue as the switch is on", [line(true, 0), line(true, 0.4), line(true, -0.4)], Array(3).fill(["On, idle", true]));
    checkEq("at work, or feeding power in, or with no meter, it is on", [line(true, 95), line(true, 1), line(true, -310), line(true, null)], Array(4).fill(["On", true]));
    checkEq("the meter of a lamp with a brightness answers late, so it is not judged by it", line(true, 0, { brightness: 40 }), ["On", true]);
    checkEq("off is off", line(false, 0), ["Off", false]);
    checkEq("just switched on: its meter has not answered yet", line(true, 0), ["On", true]);
    await page.advance(59000);
    const soon = line(true, 0);
    await page.advance(2000);
    checkEq("and it has a minute to", [soon, line(true, 0)], [["On", true], ["On, idle", true]]);
}

console.log("\nno money figure is never a bare dash");
{
    const page = homePage();
    page.run("_bootAt = 0; renderMoneyCard(Date.now())");
    const words = cls => [...page.el("card-money").querySelectorAll(cls)].map(e => e.textContent);
    checkEq("no answer: said on a Mac and on a phone", [words(".d-extra"), words(".d-phone")], [["SigenEnergyManager is not answering."], ["SigenEnergyManager is not answering."]]);
    const drawn = t => { page.run(`window.__SIGEN_AT = Date.now(); window.__SIGEN_DATA = ${JSON.stringify({ battery: { soc_pct: 62 }, money_today: t })}; renderMoneyCard(Date.now())`); return [words(".d-fig"), words(".d-extra")[0], words(".d-phone")]; };
    checkEq("being added up", drawn({ ...NONE, state: "adding" }), [["\u2014"], "Adding it up.", ["Adding it up."]]);
    checkEq("an answer without the day's figures", drawn({ ...NONE, state: "partial", missing: ["import"] })[1], "Today\u2019s figures are not ready yet.");
    checkEq("part of a day: a Mac says what it has cost, as a phone does", drawn({ ...NONE, state: "partial", cost: 251, std: 300, held: 12 }),
        [["\u2014"], "Cost \u00a32.51 so far, against \u00a33.00 on the standard tariff. Only part of today was counted, so there is no saving to give.",
         ["Cost \u00a32.51 so far, against \u00a33.00 on the standard tariff. Only part of today was counted, so there is no saving to give."]]);
    checkEq("the sum could not be done", drawn({ ...NONE, state: "failed", cost: 251 }).slice(0, 2), [["\u2014"], "Cost \u00a32.51 so far. Today\u2019s saving could not be worked out."]);
    // "£1,234 better off" may take two lines at twice the size. It breaks between words and nowhere else.
    const fig = /\.d-fig\{([^}]*)\}/.exec(css)[1];
    check("a figure in a card is never cut in two, and does not run off its card", /overflow-wrap:normal/.test(fig) && !/white-space:nowrap|overflow-wrap:(anywhere|break-word)|word-break/.test(fig), fig);
    check("and very large text puts the two cards one under the other", /#page\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,max\([\d.]+rem,/.test(css));
    checkEq("no standard price: what it cost, and no bars", [drawn({ ...NONE, state: "no_prices", cost: 377 }), page.el("card-money").querySelectorAll(".d-bars").length],
        [[["\u00a33.77"], "There is no standard price to compare it with.", ["Cost \u00a33.77 so far. There is no standard price to compare it with."]], 0]);
}

console.log("\nthe money adds up on a phone too, where there are no bars");
{
    const page = homePage({ width: 390 });
    page.run(`window.__SIGEN_AT = Date.now(); window.__SIGEN_DATA = ${JSON.stringify({ battery: { soc_pct: 50 }, money_today: today({ std: 464, bought: 500, sold: 184, held: 164, heldKwh: 10 }) })}`);
    page.draw([{ id: 900, name: "Plant", enabled: true, errorState: "", states: { batterySoc: "50" }, lastChanged: "2026-12-22 17:59:30" }]);
    const card = page.el("card-money"), said = card.querySelectorAll(".d-phone").map(e => e.textContent);
    checkEq("the line under the figure", said, ["Cost \u00a33.77 so far, against \u00a34.64 on the standard tariff. Held in the battery, worth \u00a31.64."]);
    const bars = () => ({ names: card.querySelectorAll(".d-bars .d-dim").map(e => e.textContent), wide: card.querySelectorAll(".d-bars i").map(e => e.getAttribute("style").replace("width:", "")), key: card.querySelectorAll(".d-key").length });
    checkEq("the bars: the cost with what is held at its end, a key beside the words for it, and the standard tariff", bars(), { names: ["Cost so far", "Standard tariff"], wide: ["46%", "35%", "100%"], key: 1 });
    page.run("window.__SIGEN_DATA.money_today.held = 0; window.__SIGEN_AT = Date.now(); renderMoneyCard(Date.now())");
    checkEq("nothing held: no key", bars().key, 0);
}

console.log("\nHome asks for what has changed, and on while the money is added up");
{
    const page = homePage({ keep: ["_refreshSigen"] }), sent = [];
    let block = { ...NONE, state: "adding" }, n = 0;
    page.ctx.DashUI.message = async (name, body) => { if (body.path !== "status") throw new Error("not now"); sent.push([body.part, body.have]); n++;
        return n === 1 ? { stamp: "s1", whole: true, data: { battery: { soc_pct: 54 }, money_today: block } } : { stamp: "s" + n, data: { money_today: block } }; };
    page.run("_refreshSigen()");
    await page.advance(100);
    checkEq("the live part, with nothing in hand", sent, [["live", ""]]);
    block = today({ std: 464, bought: 500, sold: 184, held: 164 });
    await page.advance(3100);
    checkEq("again after three seconds, naming what it has", sent.slice(1), [["live", "s1"]]);
    checkEq("the blocks are put together", page.run("[window.__SIGEN_DATA.battery.soc_pct, window.__SIGEN_DATA.money_today.better]"), [54, 251]);
    await page.advance(20000);
    checkEq("and then it leaves it to the beat", sent.length, 2);
    block = { ...NONE, state: "adding" };
    page.run("_refreshSigen()");
    await page.advance(10 * 60000);
    check("a plugin that never says does not get asked for ever", sent.length > 15 && sent.length < 30, sent.length);
}

console.log("\nthe picture at the top of Home");
{
    const { h } = house();
    const host = (choice, main = ["10.0.0.5", "10.0.0.6"], hosts = ["10.0.0.5", "10.0.0.6", "10.0.0.7"]) => {
        h.ctx.CAMERA_CONFIG = { mainCameras: main, hosts, homePicture: choice };
        return h.run("pictureHost()");
    };
    checkEq("left alone, the first main camera", host(""), "10.0.0.5");
    checkEq("none means none", host("none"), "");
    checkEq("a chosen camera, main or not", [host("10.0.0.6"), host("10.0.0.7")], ["10.0.0.6", "10.0.0.7"]);
    checkEq("a camera since removed falls back to the first", host("10.0.0.9"), "10.0.0.5");
    checkEq("a house with no cameras has no picture", host("", [], []), "");
    checkEq("a house that marks none as main: none", host("", []), "");
}

console.log("\nstill pictures on this device, or on a mobile signal (F-022)");
{
    const { h } = house();
    const store = {};
    h.ctx.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
    const only = () => h.run("hubStillsOnly()");
    checkEq("off unless wanted", only(), false);
    store.dash_cam_stills = "1";
    checkEq("chosen on this device", only(), true);
    delete store.dash_cam_stills;
    h.ctx.navigator = { connection: { type: "cellular" } };
    checkEq("a browser that says it is on a mobile signal", only(), true);
    h.ctx.navigator = { connection: { saveData: true } };
    checkEq("or saving data", only(), true);
    h.ctx.navigator = { connection: { type: "wifi" } };
    checkEq("not on Wi-Fi", only(), false);
    const verdict = { live: true };
    h.ctx.__o = { link: "home", hidden: false, canRtc: true, hasPath: true, stillsOnly: true };
    h.ctx.__v = verdict;
    checkEq("stills mean no live video whatever was measured", h.run("_hubLiveWanted(__v, __o)"), false);
    h.ctx.__o.stillsOnly = false;
    checkEq("otherwise the measurement decides", h.run("_hubLiveWanted(__v, __o)"), true);
    check("the page asks that of itself", /stillsOnly: hubStillsOnly\(\),/.test(html));
    check("no speed test is spent when the answer cannot matter",
          /if \(hubStillsOnly\(\)\) \{[^}]*return Promise\.resolve\(\); \}/.test(html));
}

console.log("\nthe link timer asks for the small file (F-023)");
{
    const ui = pageSource("dashboards-ui.js");
    const probe = ui.slice(ui.indexOf("function probeRtt()"), ui.indexOf("function measuredClass()"));
    check("the stamp, not the settings file", /var url = 'changed\.stamp';/.test(probe) && !/config\.js/.test(probe));
}

console.log("\nwhat the cameras saw today, each in its own words");
{
    const { h } = house();
    h.ctx.window.CAMERA_CONFIG = { names: { "192.0.2.20": "Side Gate Camera" } };
    const seen = (id, name, address, at) => ({ id, name, address, deviceTypeId: "dahuaDetection", enabled: true, states: { lastDetection: at } });
    h.ctx.__d = [seen(1, "Porch Doorbell", "192.0.2.20", "2026-12-22 12:00:05"), seen(2, "Doorbell Person", "192.0.2.21", "2026-12-22 00:00:10"),
                 seen(3, "Porch Vehicle", "192.0.2.20", "2026-12-22 16:05:00"), seen(4, "Porch Tripwire", "192.0.2.20", "2026-12-22 17:00:00"), seen(5, "Drive Person", "192.0.2.22", "")];
    h.ctx.__now = NOW;
    checkEq("a bell is pressed by nobody's camera, and a doorbell's camera that saw somebody saw somebody",
            h.run("sightings(__d, __now).map(r => r.when + ': ' + r.say)"),
            ["4:05pm: A vehicle was seen by the Side Gate camera.", "noon: The doorbell was pressed.", "midnight: Somebody was seen by the Doorbell camera."]);
    checkEq("the same under the picture, at noon", h.run("lastSeenWords('192.0.2.20', __d.slice(0, 1), __now)"), "Doorbell pressed at noon");
    checkEq("and at midnight", h.run("lastSeenWords('192.0.2.21', __d, __now)"), "Person seen at midnight");
    h.ctx.__d = [seen(6, "Drive Person", "192.0.2.22", ""), seen(7, "Yard Person", "192.0.2.23", "2026-12-21 23:59:00"), seen(8, "Gate Tripwire", "192.0.2.24", "2026-12-22 12:00:05")];
    checkEq("one that has seen nobody yet, or nobody today, or that only tells of a line crossed, says nothing",
            [h.run("['22', '23', '24'].map(n => lastSeenWords('192.0.2.' + n, __d, __now))"), h.run("sightings(__d, __now).length")], [["", "", ""], 0]);
}

done();
