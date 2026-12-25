// Filename:    test_nav.mjs
// Description: The one list of pages and the frame built from it (3.109.0):
//              the list against the files, which place is marked for every page
//              and address, what an install without each optional part leaves
//              out, the four in a phone's bar, the row of a section's pages,
//              and what is said when readings stop. Drives the shipped
//              dashboards-nav.js; More's keyboard is in test_header_menu.mjs.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_nav.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { check, done } from "./lib/check.mjs";
import { frame, read, Node, PAGES } from "./lib/navpage.mjs";

const Nav = createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
const ALL = { sigenAvailable: true, levoitAvailable: true, recordings: true, trips: true, charger: true };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const files = fs.readdirSync(PAGES).filter(f => f.endsWith(".html"));
const redirects = files.filter(f => /http-equiv="refresh"/.test(read(f)));
const NO_FRAME = ["guest.html", "setup.html"];

console.log("the list against the files");
const listed = Nav.pages(ALL);
check("every page in the list is a file",
      listed.every(p => files.includes(p.href.replace(/[?#].*$/, ""))),
      listed.filter(p => !files.includes(p.href.replace(/[?#].*$/, ""))).map(p => p.href).join());
const known = new Set(listed.map(p => p.href.replace(/[?#].*$/, "")).concat(Object.keys(Nav.DETAILS), "menu.html"));
const missing = files.filter(f => !known.has(f) && !NO_FRAME.includes(f) && !redirects.includes(f));
check("and every page file is in the list, or opens from one in it", missing.length === 0, missing.join());
check("no address is listed twice", new Set(listed.map(p => p.href)).size === listed.length);
check("every page says what it is for", listed.every(p => p.purpose && p.name));
check("Alerts is for the reader's own rules as well as for the log", listed.find(p => p.href === "alerts.html").purpose === "Your rules, errors in the log");
check("the sections, in order", same(Nav.sections(ALL).map(s => s.name),
      ["Home", "Rooms", "Energy", "Money", "Heating", "Cameras", "What’s on", "History", "System"]));
check("a section's address is its first page", Nav.sections(ALL).every(s => s.href === s.pages[0].href));
check("the old names are kept with the new ones", same(Nav.pages(ALL).find(p => p.href === "active.html").old, ["Active"])
      && Nav.page("flow.html").name === "Power flow" && Nav.page("menu.html").name === "Every page");

// Each page is titled with its name in the list.
const titled = listed.filter(p => !/[?#]/.test(p.href) && p.href !== "index.html");
const wrong = titled.filter(p => {
    const t = /<title>([^<]*)<\/title>/.exec(read(p.href));
    return !t || t[1] !== `${p.name} · Dashboards`;
}).map(p => p.href);
check("each page is titled with its name from the list", wrong.length === 0, wrong.join());
// A page that opens with its answer (3.110.0) has its name in the small line above it.
const headed = titled.filter(p => !new RegExp(`<h1[^>]*>${p.name}</h1>|<div class="d-answer">\\s*<div class="d-over[^"]*">(?:<span class="d-phone h-live"[^>]*>(?:<span[^>]*></span>)*</span><span[^>]*>)?${p.name}[ <]`).test(read(p.href))).map(p => p.href);
check("and headed with it", headed.length === 0, headed.join());

console.log("\nwhich place is marked");
const want = {
    "": ["home", "index.html"], "index.html": ["home", "index.html"], "nightcheck.html": ["home", "nightcheck.html"],
    "menu.html?g=rooms": ["rooms", "menu.html?g=rooms"], "floorplan.html": ["rooms", "floorplan.html"],
    "room.html?room=Kitchen": ["rooms", "menu.html?g=rooms", true], "meter.html?id=1": ["energy", "plugs.html", true],
    "wifi-ap.html?id=1": ["system", "wifi.html", true], "heating.html": ["heating", "heating.html"],
    "heating.html?zone=4": ["heating", "heating.html", true], "menu.html#screen": ["system", "menu.html#screen"],
    "menu.html": ["", "menu.html"], "menu.html?g=tools": ["", "menu.html"], "energy.html#x": ["energy", "energy.html"],
    // History is four pages in one file (3.114.0). An address it does not know is a day, as the page itself has it.
    "timeline.html": ["history", "timeline.html"], "timeline.html?date=2026-12-20&at=18:42": ["history", "timeline.html"],
    "timeline.html?view=nights": ["history", "timeline.html?view=nights"], "timeline.html?view=diary&date=2026-12-20": ["history", "timeline.html?view=diary"],
    "timeline.html?view=chart&device=1&state=x": ["history", "timeline.html?view=chart"], "timeline.html?view=nonsense": ["history", "timeline.html"], "timeline.html?view=chartist": ["history", "timeline.html"],
};
for (const [address, [section, href, detail]] of Object.entries(want)) {
    const u = new URL("/public/dashboards/" + address, "http://192.0.2.10");
    const got = Nav.current(u.pathname, u.search, u.hash);
    check(`${address || "the folder"}: ${href}`, got.section === section && got.href === href && got.detail === !!detail, JSON.stringify(got));
}
for (const p of listed) {
    const u = new URL("/public/dashboards/" + p.href, "http://192.0.2.10");
    const got = Nav.current(u.pathname, u.search, u.hash);
    if (got.href !== p.href || got.section !== p.section) check(`${p.href} marks itself`, false, JSON.stringify(got));
}

check("a favourite pinned to a page that another has taken in is drawn as the one it opens", Nav.page("mains.html").href === "plugs.html" && Nav.page("mains.html").name === "Plugs");
check("Plugs says that the meters are there, for whoever looks for Mains", /how far to trust its meter/.test(Nav.pages(ALL).find(p => p.href === "plugs.html").purpose));

console.log("\nthe frame as it is drawn");
{
    const p = frame({ url: "/public/dashboards/plugs.html", config: ALL });
    check("the site name leads home", p.one(".dn-site").href === "index.html" && p.one(".dn-site").textContent === "Dashboards");
    check("its own name when the settings give one",
          frame({ config: { siteName: "The Cottage" } }).one(".dn-site").textContent === "The Cottage");
    check("the chosen section is marked", same(p.current(".dn-sec"), ["Energy"]));
    check("its pages are under it", same(p.one(".dn-sub").children.map(a => a.textContent),
          ["Now", "Battery plan", "Battery health", "Solar", "Energy history", "Plugs"]));
    check("with the current one marked", same(p.current(".dn-sub .dn-page"), ["Plugs"]));
    check("only the chosen section is opened out", p.all(".dn-sub").length === 1);
    const row = p.one("[data-dn-row]");
    check("a tablet and a phone have them as a row under the head", row && row.getAttribute("aria-label") === "Pages in Energy"
          && row.children.length === 6 && p.body.childNodes[p.body.childNodes.indexOf(row) - 1].tagName === "HEADER");
    check("with the current one marked there too", same(row.children.filter(a => a.hasAttribute("aria-current")).map(a => a.textContent), ["Plugs"]));
    check("every icon is hidden from VoiceOver", p.all(".dn-ico").every(i => i.getAttribute("aria-hidden") === "true"));
    // A page behind a door (3.112.0) is named here only while it is the one on the screen.
    const flow = frame({ url: "/public/dashboards/flow.html", config: ALL }), names = n => n.children.map(a => a.textContent).join();
    check("a door's page is in the list and the row while it is open, where it stands in the section", [flow.one(".dn-sub"), flow.one("[data-dn-row]")]
          .every(n => names(n) === "Now,Battery plan,Battery health,Solar,Energy history,Power flow,Plugs") && same(flow.current(".dn-sub .dn-page"), ["Power flow"]));
    // Under 1100 px there is no other way from one page of Rooms to the next.
    const roomsPages = Nav.sections(ALL).find(s => s.key === "rooms").pages.map(p => p.href.replace(/[?#].*$/, ""));
    const rowless = roomsPages.filter(f => !/<header class="topbar"/.test(read(f)) && !/<nav data-dn-row><\/nav>\s*<main/.test(read(f)));
    check("every page of Rooms has a place for the row: a head, or a slot above the page", roomsPages.length > 3 && !rowless.length, rowless.join());
    check("and on Every page always", ["Power flow", "Car charger"].every(n => Nav.sections(ALL).find(s => s.key === "energy").pages.some(p => p.alone === n && p.door)));
    const detail = frame({ url: "/public/dashboards/meter.html", config: ALL });
    check("a page opened from another lights it, and says it is not that page",
          detail.one(".dn-sub .dn-page[aria-current]").textContent === "Plugs"
          && detail.one(".dn-sub .dn-page[aria-current]").getAttribute("aria-current") === "true");
    check("a section of one page has no row", !frame({ url: "/public/dashboards/heating.html" }).one("[data-dn-row]"));
    // From 700 px up there is no More, so the list itself has to lead there.
    const every = p.all(".dn-sec").pop();
    check("the list ends with Every page", every.textContent === "Every page" && every.href === "menu.html"
          && every.parentNode === p.one(".dn-list") && !every.hasAttribute("aria-current") && !every.hasAttribute("data-section"));
    check("which a phone has under More instead", every.has("dn-rest") && p.all(".dn-every").length === 1);
    const all = frame({ url: "/public/dashboards/menu.html", config: ALL });
    check("and it is the marked one on that page", same(all.current(".dn-sec"), ["Every page"])
          && all.all(".dn-sec").pop().getAttribute("aria-current") === "page");
    check("but not on Every room or This screen", same(frame({ url: "/public/dashboards/menu.html?g=rooms", config: ALL }).current(".dn-sec"), ["Rooms"])
          && same(frame({ url: "/public/dashboards/menu.html#screen", config: ALL }).current(".dn-sec"), ["System"]));
}

console.log("\na house without each thing");
const names = (cfg, cams) => Nav.sections(cfg, cams).map(s => s.name);
const hrefs = (cfg, cams) => Nav.pages(cfg, cams).map(p => p.href);
check("no inverter: no Money, and Energy keeps Plugs",
      !names({ sigenAvailable: false }).includes("Money")
      && same(Nav.sections({ sigenAvailable: false }).find(s => s.key === "energy").pages.map(p => p.href), ["plugs.html"]));
check("a charger and no inverter: Energy still opens at Plugs, not at the door's page",
      Nav.sections({ sigenAvailable: false, charger: true }).find(s => s.key === "energy").href === "plugs.html" && hrefs({ sigenAvailable: false, charger: true }).includes("charger.html"));
{
    // Now, which has their doors, is not there: a page that only a door leads to would be found by nobody.
    const doors = c => Nav.sections(c).find(s => s.key === "energy").pages.filter(p => p.door).map(p => p.href);
    check("a charger and no inverter: the lists name its page", same(doors({ sigenAvailable: false, charger: true }), []), doors({ sigenAvailable: false, charger: true }));
    check("with an inverter Now has the door", same(doors(ALL), ["flow.html", "charger.html"]), doors(ALL));
}
check("nothing drawn and no scenes: neither page is in the menu, and a plugin that does not say keeps both",
      same(["floorplan.html", "scenes.html"].map(h => [{ floorPlan: false }, { scenes: false }, {}].map(c => hrefs(c).includes(h)).join()), ["false,true,true", "true,false,true"]));
check("no charger: no Car charger", !hrefs({}).includes("charger.html") && hrefs(ALL).includes("charger.html"));
check("nothing paid on top: no such page, and until the plugin says so it is there",
      !hrefs({ ...ALL, paidOnTop: false }).includes("sessions.html") && hrefs({ ...ALL, paidOnTop: true }).includes("sessions.html") && hrefs(ALL).includes("sessions.html")
      && !hrefs({ sigenAvailable: false, paidOnTop: true }).includes("sessions.html"));
check("Paid on top is found by its old name", same(Nav.pages(ALL).find(p => p.href === "sessions.html").old, ["Octopus sessions"]) && Nav.page("sessions.html").name === "Paid on top");
check("no purifier: no Air", !hrefs({ levoitAvailable: false }).includes("levoit.html") && hrefs({}).includes("levoit.html"));
check("no weather station and no forecast: no Weather, and until the plugin says so it is there",
      !hrefs({ weather: false }).includes("ecowitt.html") && hrefs({ weather: true }).includes("ecowitt.html") && hrefs({}).includes("ecowitt.html"));
check("no recorder: no Recordings", !hrefs({}).includes("recordings.html") && hrefs(ALL).includes("recordings.html"));
{
    const history = (cfg, key = "name") => Nav.sections(cfg).find(s => s.key === "history").pages.map(p => p[key]);
    check("History has a page for each of its four views, and the maps of the trips last", same(history(ALL), ["Day", "Nights", "Chart", "Diary", "Trips"]), history(ALL).join());
    check("no folder of trip maps: no Trips", same(history({}), ["Day", "Nights", "Chart", "Diary"]));
    check("no watch of the rooms by night: no Nights, and an older plugin that does not say keeps it",
          same(history({ scripts: { presence: false } }), ["Day", "Chart", "Diary"]) && same(history({ scripts: {} }), ["Day", "Nights", "Chart", "Diary"]));
    const root = frame({ url: "/public/dashboards/timeline.html?view=nights", config: { scripts: { presence: false } } });
    check("and its address, typed in, is marked as the day that the page then shows", same(root.current(".dn-sub .dn-page"), ["Day"]));
    check("by itself each has a name that says what it is", same(history(ALL, "alone"), ["History", "Nights", "Chart a reading", "House diary", "Trips"]));
    check("and is found by the name it had", ["Timeline", "Graphs", "Activity"].every((old, i) => Nav.pages(ALL).find(p => p.old.includes(old)).href === ["timeline.html", "timeline.html?view=chart", "timeline.html?view=diary"][i]));
    check("a guest is offered none of them", !Nav.sections({ ...ALL, guestToken: "g" }).some(s => s.key === "history"));
    check("the three old addresses still open the view they had", ["history.html?view=chart", "presence.html?view=nights", "activity.html?view=diary"]
          .every(a => { const [f, q] = a.split("?"); return read(f).includes("timeline.html") && read(f).includes(q); }));
    const nights = frame({ url: "/public/dashboards/timeline.html?view=nights", config: ALL });
    check("each marks itself, in the list and in the row", [".dn-sub .dn-page", "[data-dn-row] a"].every(w => same(nights.current(w), ["Nights"])));
}
check("no camera in the plugin's own list: no Cameras", !names(ALL, { hosts: [] }).includes("Cameras"));
check("a list it cannot read keeps them", names(ALL, undefined).includes("Cameras") && names(ALL, {}).includes("Cameras")
      && names(ALL, { hosts: ["a"] }).includes("Cameras"));
check("favourites offer what there is, without Home or This screen", (() => {
    const f = Nav.favouritePages({ sigenAvailable: false }).map(p => p.href);
    return f.includes("menu.html") && f.includes("menu.html?g=rooms") && f.includes("nightcheck.html")
        && f.includes("timeline.html?view=chart") && !f.includes("energy.html") && !f.includes("index.html") && !f.includes("menu.html#screen");
})());
check("a favourite pinned to a page not offered keeps its name", Nav.page("plan.html").name === "Battery plan" && Nav.page("cost.html").name === "Money" && Nav.page("timeline.html").name === "History" && Nav.page("gone.html") === null);

console.log("\na guest's device");
{
    // A page that needs the key itself sends a guest back to Home without a word.
    const back = listed.map(p => p.href).filter(h => /\.apiKey\)\s*\{?\s*(?:DashPair\.need\(\)|location\.href)/.test(read(h.replace(/[?#].*$/, ""))));
    const left = hrefs({ ...ALL, guestToken: "g" });
    check("is offered no page that sends it back", back.length >= 10 && !back.some(h => left.includes(h)), back.filter(h => left.includes(h)).join());
    check("nor one that would say only that it has no key", !["flow.html", "plugs.html", "money.html", "bill.html", "alerts.html"].some(h => left.includes(h)));
    // 3.115.0: they name every phone in the house, and the address the world sees it by.
    check("nor the Wi-Fi pages, and one that is typed in says why (test_health_view.mjs opens each)", !["wifi.html", "system-health.html"].some(h => left.includes(h)) && ["wifi.html", "wifi-ap.html", "system-health.html"].every(f => /if \(!_cfg\.apiKey && _cfg\.guestToken\) \{[\s\S]{0,300}\} else if \(!_cfg\.apiKey\) DashPair\.need\(\);/.test(read(f))));
    check("and every page that it may read", ["index.html", "menu.html?g=rooms", "ecowitt.html", "levoit.html", "energy.html", "heating.html", "cameras.html", "active.html", "menu.html#screen"].every(h => left.includes(h)), left.join());
    const drawn = store => frame({ url: "/public/dashboards/index.html", config: ALL, store }).all(".dn-sec").map(a => a.textContent);
    check("the frame knows it from what the browser keeps, before the settings are read", !drawn({ dash_guest: "g" }).includes("Money") && drawn({}).includes("Money"));
    check("a browser with a key of its own is no guest", drawn({ dash_guest: "g", indigo_config: '{"apiKey":"k"}' }).includes("Money"));
    check("a spoilt record hides nothing", drawn({ dash_guest: "g", indigo_config: "{" }).includes("Money"));
}

console.log("\na phone on its side");
{
    // Eleven places of 60 px in a rail 390 px high.
    const tall = Object.getOwnPropertyDescriptors(Node.prototype), at = n => n.parentNode.childNodes.indexOf(n) * 60;
    Object.defineProperties(Node.prototype, { scrollHeight: { configurable: true, get() { return 680; } }, clientHeight: { configurable: true, get() { return 390; } },
        offsetTop: { configurable: true, get() { return at(this); } }, offsetHeight: { configurable: true, get() { return 54; } } });
    const down = url => frame({ url: "/public/dashboards/" + url, config: ALL }).nav.scrollTop;
    check("the rail shows Home without moving", down("index.html") === 0, String(down("index.html")));
    const f = frame({ url: "/public/dashboards/system-health.html", config: ALL }), chosen = f.one(".dn-sec[aria-current]");
    check("and System once it is chosen", f.nav.scrollTop > 0 && chosen.offsetTop + 54 <= f.nav.scrollTop + 390, [f.nav.scrollTop, chosen.offsetTop].join());
    for (const k of ["scrollHeight", "clientHeight", "offsetTop", "offsetHeight"]) { delete Node.prototype[k]; if (tall[k]) Object.defineProperty(Node.prototype, k, tall[k]); }
}

console.log("\nthe bar at the foot");
const bar = (cfg, cams) => Nav.barKeys(Nav.sections(cfg, cams));
check("the first four", same(bar(ALL), ["home", "rooms", "energy", "cameras"]));
check("with no camera the next one moves up", same(bar(ALL, { hosts: [] }), ["home", "rooms", "energy", "heating"]));
{
    const p = frame({ url: "/public/dashboards/room.html", config: ALL, cameras: { hosts: [] } });
    check("the drawn bar holds those four and no more",
          same(p.all(".dn-sec").filter(a => !a.has("dn-rest")).map(a => a.getAttribute("data-section")), ["home", "rooms", "energy", "heating"]));
}

console.log("\nwhen readings stop");
const noon = new Date(2026, 11, 22, 12, 0).getTime();
const at = (h, m, day = 22) => new Date(2026, 11, day, h, m).getTime();
check("a time as a person says it", Nav.clockWords(at(21, 19), noon) === "9:19pm" && Nav.clockWords(at(0, 5), noon) === "12:05am"
      && Nav.clockWords(at(12, 5), noon) === "12:05pm");
check("on the hour with no minutes, and noon and midnight by name, as the pages under it say them",
      same([18, 9, 12, 0].map(h => Nav.clockWords(at(h, 0), noon)), ["6pm", "9am", "noon", "midnight"]));
check("in a column of times the minutes stay, so that they stand under one another",
      same([18, 12, 0].map(h => Nav.clockWords(at(h, 0), noon, true)), ["6:00pm", "12:00pm", "12:00am"]));
check("with the day when it is not today", Nav.clockWords(at(21, 40, 21), noon) === "Monday 9:40pm" && Nav.clockWords(at(18, 0, 21), noon) === "Monday 6pm");
check("and so in the frame's own words", Nav.liveWords([{ at: at(9, 0) }], noon).words === "Live, 9am"
      && Nav.liveWords([{ at: at(9, 0), stale: true }], noon).strip === "Out of date. Last reading 9am.");
check("live, with the newest reading", same(Nav.liveWords([{ at: at(9, 0) }, { at: at(11, 59) }], noon),
      { stale: false, words: "Live, 11:59am", strip: "" }));
check("nothing read yet says nothing", same(Nav.liveWords([], noon), { stale: false, words: "", strip: "" }));
check("one stopped source is enough, and the oldest such reading is named",
      Nav.liveWords([{ at: at(11, 59) }, { at: at(11, 0), stale: true }, { at: at(9, 40), stale: true }], noon).strip === "Out of date. Last reading 9:40am.");
check("the short words say that it was read then: Last Tuesday 9:16pm reads as a week ago",
      same([at(9, 40), at(21, 16, 21)].map(t => Nav.liveWords([{ at: t, stale: true }], noon).words), ["Last read 9:40am", "Last read Monday 9:16pm"]));
check("a house that does not answer", Nav.liveWords([{ at: at(9, 40), stale: true, why: "unreachable" }], noon).strip
      === "Can’t reach the house. Last reading 9:40am.");
check("a young reading from a house that gave no answer just now is the last one, not live (F-001); the strip waits",
      same(Nav.liveWords([{ at: at(11, 59) }], noon, true), { stale: true, words: "Last read 11:59am", strip: "" })
      && Nav.liveWords([], noon, true).words === "" && Nav.liveWords([{ at: at(11, 0), waiting: true }], noon, true).words === "Checking");
check("stopped before any reading", Nav.liveWords([{ at: 0, stale: true }], noon).strip === "Out of date. No reading yet.");
check("shown again after a night, nothing back yet: Checking, not Live (F-002)",
      same(Nav.liveWords([{ at: at(23, 0, 21), waiting: true }], noon), { stale: false, waiting: true, words: "Checking", strip: "" }));
check("one source has answered: Live, by that one", Nav.liveWords([{ at: at(23, 0, 21), waiting: true }, { at: at(11, 59) }], noon).words === "Live, 11:59am");
check("one has stopped: the strip, whatever another waits for", Nav.liveWords([{ at: at(9, 40), stale: true }, { at: at(9, 0), waiting: true }], noon).stale === true);
{
    const p = frame({ url: "/public/dashboards/plugs.html", config: ALL });
    const s = p.doc.getElementById("dash-stale");
    check("the strip is there before it is needed, empty, and is a status", s && s.getAttribute("role") === "status" && s.textContent === "");
    p.DashNav.live("page", { at: Date.now(), stale: false });
    const slots = () => p.all("[data-dn-live]");
    check("live is said at the foot of the list and in the head", slots().length === 2
          && slots().every(e => /^Live, (noon|midnight|\d{1,2}(:\d\d)?[ap]m)$/.test(e.textContent) && !e.has("dn-old") && e.querySelector(".dn-dot")));
    p.DashNav.live("page", { at: Date.now() - 600000, stale: true });
    check("stopped: the strip says so and the dots turn", /^Out of date\. Last reading /.test(s.textContent) && slots().every(e => e.has("dn-old")));
    p.DashNav.live("page", { at: Date.now(), stale: false });
    check("a good reading clears it", s.textContent === "" && slots().every(e => !e.has("dn-old")));
    p.win.DashGate = { reason: () => "unreachable" };
    p.DashNav.live("page", { at: Date.now(), stale: false });
    check("the frame asks the gate itself: no answer, and the dots turn with no strip yet", s.textContent === ""
          && slots().every(e => e.has("dn-old") && /^Last read /.test(e.textContent)));
    delete p.win.DashGate;
    p.DashNav.live("page", null);
    check("a source withdrawn says nothing", slots().every(e => e.textContent === ""));
}

console.log("\nthe press that closes the sheet, with a slider under it");
{
    const p = frame({ url: "/public/dashboards/active.html", config: ALL }), sheet = p.doc.getElementById("dash-more");
    // How many of the page's own listeners stop this part of a press on the page under the sheet.
    const part = type => { let stopped = 0;
        (p.doc.listeners[type] || []).forEach(f => f({ type, target: p.main, preventDefault() { stopped++; }, stopPropagation() {} })); return stopped; };
    check("while the sheet is shut nothing listens for a touch: a page that waits for one is slower to scroll", !(p.doc.listeners.touchstart || []).length);
    p.press(p.one(".dn-more"));
    check("open", !sheet.hidden && (p.doc.listeners.touchstart || []).length === 1);
    part("pointerdown");
    check("a touch beside it shuts it and goes no further: a slider there moved with the finger", sheet.hidden && part("touchstart") === 1);
    check("the next touch is its own", part("pointerdown") + part("touchstart") + part("mousedown") === 0 && p.click(p.main));
    p.press(p.one(".dn-more")); part("pointerdown");
    check("and with a mouse, whose click still follows", sheet.hidden && part("mousedown") === 1 && !p.click(p.main) && p.click(p.main));
    p.press(p.one(".dn-more")); part("pointerdown");
    check("the click that follows opens no link that stands there", part("click") === 1 && part("click") === 0);
}

console.log("\na script or a sheet that did not arrive");
{
    const part = (tag, rel, own) => ({ tagName: tag, rel, sheet: {}, hasAttribute: a => a === "onerror" && !!own });
    const whole = { rel: "stylesheet", sheet: { cssRules: [1] } };
    const open = store => {
        const p = frame({ url: "/public/dashboards/energy.html", config: ALL });
        const w = []; let loads = 0;
        p.win.sessionStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        p.win.setTimeout = (f, ms) => { w.push({ f, ms }); return 0; };
        p.win.location.reload = () => { loads++; };
        const fail = t => p.win.listeners.error.forEach(f => f({ target: t }));
        return { p, w, fail, loaded: links => { p.doc.querySelectorAll = () => links || []; p.win.listeners.load.forEach(f => f()); }, loads: () => loads, said: () => p.main.children.filter(c => c.has("dn-missing")).map(c => c.textContent) };
    };
    const store = {};
    let o = open(store);
    o.fail(part("IMG")); o.fail(part("SCRIPT", "", true)); o.fail({}); o.fail(null);
    check("a picture, and a file whose page has its own words for it, are not that", o.w.length === 0 && o.said().length === 0);
    o.fail(part("SCRIPT")); o.fail(part("LINK", "stylesheet"));
    check("said once, and the page loads itself again in four seconds", same(o.said(), ["Part of this page did not arrive. Trying again."]) && same(o.w.map(x => x.ms), [4000]));
    o.w[0].f(); check("which it does", o.loads() === 1);
    const waits = [];
    for (let i = 0; i < 6; i++) { o = open(store); o.fail(part("SCRIPT")); waits.push(o.w[0].ms / 1000); }
    check("then less and less often, for as long as it takes", same(waits, [10, 30, 60, 120, 120, 120]), waits.join());
    o = open(store); o.loaded([]);
    check("once the whole page has come the count starts again", !("dash_part_tries" in store));
    o = open({}); o.loaded([{ rel: "icon", sheet: null }, whole]);
    check("all there: nothing is said", o.said().length === 0);
    // A sheet that failed before this script was listening, as each browser gives it.
    for (const [who, sheet] of [["Safari: none", null], ["Chrome: one with no rules", { cssRules: [] }], ["Chrome: one that will not show them", { get cssRules() { throw new Error("SecurityError"); } }]]) {
        o = open({}); o.loaded([whole, { rel: "stylesheet", sheet }]);
        check("a sheet that did not arrive is found too. " + who, o.said().length === 1);
    }
    o = open({}); delete o.p.win.DashIcons; o.loaded([whole]);
    check("nor the icons, which every page loads before this script", o.said().length === 1);
    // The line dropped while the page's own lines were on their way: its last is the mark, and it is not there.
    const parsed = q => q.p.doc.listeners.DOMContentLoaded.forEach(f => f());
    o = open({}); parsed(o);
    check("nor the end of the page itself", o.said().length === 1);
    o = open({}); { const mark = o.p.doc.createElement("i"); mark.id = "whole"; o.p.body.appendChild(mark); } parsed(o);
    check("whole, and nothing is said", o.said().length === 0);
    o = open({}); o.p.main.className = "container"; o.p.main.tagName = o.p.main.localName = "div"; o.fail(part("SCRIPT"));
    check("a page with no <main> says it as well", o.said().length === 1);

    // A line that breaks off in the middle of the page: it goes on "loading" for good, and no event says so.
    const coming = (page = {}) => {
        const c = { list: [{ tagName: "MAIN", textContent: "" }, { tagName: "SCRIPT", textContent: "const five = " }], got: [], t: 0, w: [], loads: 0 };
        const p = frame({ url: "/public/dashboards/energy.html", config: ALL, coming: c, ...page });
        c.second = (n, each) => { for (let i = 0; i < n; i++) { c.t += 1000; if (each) each(c.list[c.list.length - 1]); const due = c.w.filter(x => x.at <= c.t); c.w = c.w.filter(x => x.at > c.t); due.forEach(x => x.f()); } };
        c.said = () => p.body.all().filter(n => n.has && n.has("dn-missing")).map(n => n.textContent); c.p = p; return c;
    };
    let c = coming(); c.second(9);
    check("broken off half way: for nine seconds it may still be coming", c.said().length === 0);
    c.second(1); check("then it is said, on a page that is still loading", same(c.said(), ["Part of this page did not arrive. Trying again."]) && c.p.main.children[0].has("dn-missing"));
    c.second(3); const early = c.loads; c.second(1);
    check("and it loads itself again in four seconds, once", early === 0 && c.loads === 1);
    c.second(30); check("and says it once", c.said().length === 1 && c.loads === 1);
    c = coming(); c.second(120, last => { last.textContent += "e"; });
    check("a slow line that goes on, a letter a second, is left alone", c.said().length === 0 && c.loads === 0);
    c = coming(); c.second(60, () => { c.list.push({ tagName: "P", textContent: "" }); });
    check("and so is one that brings a part a second", c.said().length === 0);
    c = coming(); c.list.push({ tagName: "SCRIPT", src: "chart.js", textContent: "" }); c.second(120);
    check("a big script that the page waits for has an end of its own", c.said().length === 0);
    c.got.push("chart.js"); c.second(9); const still = c.said().length; c.second(1);
    check("once it has come, and nothing after it, the ten seconds begin", still === 0 && c.said().length === 1);
    c = coming(); { const line = c.list[1]; c.list.push({ tagName: "DIV", textContent: "put at the end by a script" }); c.second(120, () => { line.textContent += "e"; }); }
    check("nor is it hidden by what a script has put at the end of the page", c.said().length === 0);
    const mark = q => { const m = q.p.doc.createElement("i"); m.id = "whole"; q.p.body.appendChild(m); };
    c = coming(); c.second(12); const told = c.said().length; mark(c); c.second(60);
    check("a line that went on after all: the words go, and nothing is loaded again", told === 1 && c.said().length === 0 && c.loads === 0);
    c = coming(); c.second(5); mark(c); c.second(60);
    check("a page that has come whole is not looked at again", c.said().length === 0 && c.w.length === 0);
    c = coming(); c.p.body.children.splice(c.p.body.children.indexOf(c.p.main), 1); c.second(10);
    check("broken off before the page has a place for it: said at the top of the page", c.said().length === 1 && c.p.body.children[0].has("dn-missing"));
}

console.log("\nthe row on a phone, and paper");
{
    const css = read("dashboards-chrome.css"), paper = (css.split("@media print {")[1] || "").split("\n}")[0];
    // Energy's seven pages stand in two lines on a phone of 375 and more, whichever is chosen: by the letters' width, as Chrome and Safari draw them.
    check("on a phone the places stand closer", /@media \(max-width: 699px\) \{\s*\.dn-row \{ gap: 8px 6px; \}\s*\.dn-row \.dn-page \{ position: relative; min-height: 36px; padding: 0 12px; \}/.test(css));
    // 36 and its edge's own pixel, and 5 beyond that each way from inside the edge: 44. Two lines 8 apart do not lie over one another.
    check("and are lower there, with 44 to touch and no two over one another", /\.dn-row \.dn-page::after \{ content: ''; position: absolute; inset: -5px 0; \}/.test(css));
    check("on paper there is no frame, and no words that are for a keyboard", /\.dash-nav, \.dn-row, \.dn-panel, \.dn-stale, \.a11y-skip \{ display: none !important; \}/.test(paper), paper);
    check("nor the room that the frame has", /body:has\(> \.dash-nav\) \{ min-height: 0; padding: 0;/.test(paper) && /:last-of-type \{ max-width: none; margin: 0; padding: 0; \}/.test(paper) && css.lastIndexOf("@media print") > css.indexOf("body:has(> .dash-nav) {"));
    check("and no card is cut in two, nor a heading left behind", /\.d-card, \.d-tile, \.d-rad \{ break-inside: avoid; \}/.test(paper) && /h1, h2 \{ break-after: avoid; \}/.test(paper));
    // A card of thirty meters was kept whole, so the first sheet had a headline and nothing under it (plugs 21).
    check("but a card with a long list goes on over the edge, between two rows", /\.d-card:has\(:is\(tbody, \.d-list\) > :nth-child\(9\)\), \.d-card\.d-list:has\(> :nth-child\(9\)\) \{ break-inside: auto; \}/.test(paper) && /\.d-page tr, \.d-page \.d-row \{ break-inside: avoid; \}/.test(paper) && /\.d-page thead:has\(button\) \{ display: table-row-group; \}/.test(paper));
    check("the floor plan leaves room on the sheet for the sentence and its key", /\n    \.fp \{ max-height: 1[4-7]\dmm; \}/.test(paper) && read("floorplan.html").indexOf("dashboards-chrome.css") > read("floorplan.html").indexOf("</style>"));
    check("and the heading a list is in order of is still told from the rest", /\[aria-sort\] > button \{ -webkit-print-color-adjust: exact/.test(paper));
    check("and a switch still shows whether it is on", /\n    \.d-sw i \{ -webkit-print-color-adjust: exact; print-color-adjust: exact; \}/.test(paper));
    check("the bars whose colours are the reading keep them", /\n\.d-split,\.d-meter\{-webkit-print-color-adjust:exact;print-color-adjust:exact\}/.test(read("dashboards-blocks.css")) && /:is\(\.d-split, \.d-kv\) i \{[^}]*; print-color-adjust: exact;/.test(read("energy.html")));
}

console.log("\nif the script fails, the way home stays");
{
    const win = { document: null }; win.window = win;
    let threw = false;
    try { vm.runInContext(read("dashboards-nav.js"), vm.createContext(win)); } catch (e) { threw = true; }
    check("no document: the list still loads", !threw && !!win.DashNav);
    const framed = files.filter(f => !NO_FRAME.includes(f) && !redirects.includes(f));
    const stranded = framed.filter(f => !/<nav id="dash-nav"[^>]*><a class="dn-fallback" href="index\.html">Home<\/a><\/nav>/.test(read(f)));
    check("every page carries a plain link home in the frame's place", stranded.length === 0, stranded.join());
}
done();
