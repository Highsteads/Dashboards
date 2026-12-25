// Filename:    test_cameras_view.mjs
// Description: What the Cameras page says (cameras-view.js): the sentence for
//              every state, in the order that matters when two are true at
//              once, and the line on how the pictures come. Made-up cameras,
//              a house in London, summer and winter.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_cameras_view.mjs

import fs from "node:fs";
import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/", import.meta.url);
const win = { setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise, Intl, AbortController, INDIGO_CONFIG: { apiKey: "k", serverTz: "Europe/London" } };
win.window = win;
vm.createContext(win);
for (const f of ["dashboards-ui.js", "cameras-view.js"]) vm.runInContext(fs.readFileSync(new URL(f, PAGES), "utf8"), win);
const V = win.CamerasView;

const NOW = Date.UTC(2026, 11, 22, 22, 0), HOUR = 3600000;          // a Tuesday, 10pm
const HOSTS = ["cam-1", "cam-2", "cam-3", "cam-4"], NAMES = { "cam-1": "Gate", "cam-2": "Yard", "cam-3": "Shed", "cam-4": "Porch camera" };
const ok = { state: "ok" }, off = ms => ({ state: "offline", lastOkTs: ms == null ? null : ms / 1000 }), late = { state: "retrying" }, not = { state: "unknown" };
const health = (rows, hosts = HOSTS) => ({ state: "ok", health: Object.fromEntries(hosts.map((h, i) => [h, rows[i] || ok])) });
const ask = (over, now = NOW) => { const a = V.answer(Object.assign({ hosts: HOSTS, names: NAMES, key: true, guest: false, reason: "", health: health([]) }, over), now); return [a.title, (a.link ? a.link.text + ". " : "") + a.line, a.tone]; };

console.log("\nbefore anything can be said of the cameras");
checkEq("no settings", ask({ missing: true, hosts: [] }), ["The list of cameras did not arrive.", "The house did not send its settings.", "bad"]);
checkEq("no cameras", ask({ hosts: [] }), ["No cameras yet.", "Add them in Settings. Their user name and password go in the plugin\u2019s own Configure window in Indigo. Then restart the plugin.", ""]);
checkEq("none, to a guest, who cannot add any", ask({ hosts: [], key: false, guest: true }), ["No cameras yet.", "None has been set up.", ""]);
checkEq("not paired", ask({ key: false }), ["This device is not paired.", "Pair it on Home to see the cameras. ", ""]);
checkEq("a guest link that has been replaced", ask({ key: false, guest: true, refused: true }), ["This guest link no longer works.", "Ask for a new one.", "bad"]);
checkEq("a key that has been replaced", ask({ refused: true }), ["The house refused this device\u2019s key.", "Pair it again on Home. ", "bad"]);
checkEq("not read yet", [ask({ health: null })[0], ask({ health: { state: "checking" } })[1], ask({ health: null, hosts: ["cam-1"] })[1]], [null, "Checking the cameras", "Checking the camera"]);

console.log("\nthe house, the plugin and the service");
checkEq("no answer", ask({ reason: "unreachable" }), ["The cameras cannot be reached.", "The house is not answering. Each picture says how old it is.", "bad"]);
checkEq("it goes before what was read last", ask({ reason: "unreachable", health: health([off(NOW)]) })[0], "The cameras cannot be reached.");
checkEq("the service", ask({ health: { state: "down" } }), ["The camera service has stopped.", "No camera can be shown until it is back. The plugin is starting it again.", "bad"]);
checkEq("the plugin stopped: never 'all are answering'", ask({ reason: "stopped" }), ["The cameras are not being checked.", "The Dashboards plugin is restarting. Each picture says how old it is.", "later"]);
checkEq("an old reading", ask({ health: { state: "stale" } }), ["The cameras have not been checked lately.", "Each picture says how old it is.", "later"]);
checkEq("one camera", ["unreachable", "stopped"].map(reason => ask({ reason, hosts: ["cam-1"] })[0]).concat(ask({ health: { state: "stale" }, hosts: ["cam-1"] })[0]),
        ["The camera cannot be reached.", "The camera is not being checked.", "The camera has not been checked lately."]);

console.log("\nthe cameras");
checkEq("all well", ask({}), ["All 4 cameras are answering.", "", ""]);
checkEq("one camera, and it is well", ask({ hosts: ["cam-1"] })[0], "The Gate camera is answering.");
checkEq("one that calls itself a camera is not called one twice", ask({ hosts: ["cam-4"] })[0], "The Porch camera is answering.");
checkEq("one away", ask({ health: health([off(NOW - HOUR / 3)]) }), ["The Gate camera is not answering.", "No picture since 9:40pm.", "bad"]);
checkEq("one away since the plugin started", ask({ health: health([off(null)]) })[1], "No picture since the plugin last started.");
checkEq("two", ask({ health: health([off(NOW - 2 * HOUR), ok, ok, off(NOW - HOUR / 3)]) }).slice(0, 2), ["The Gate and Porch cameras are not answering.", "No picture since 9:40pm."]);
checkEq("three are named under it", ask({ health: health([off(1), off(1), ok, off(1)]) }).slice(0, 2), ["3 cameras are not answering.", "Gate, Yard and Porch camera."]);
checkEq("none at all", ask({ health: health([1, 2, 3, 4].map(() => off(NOW - HOUR / 3))) }).slice(0, 2), ["None of the 4 cameras is answering.", "The last picture came at 9:40pm."]);
checkEq("the only one", ask({ hosts: ["cam-1"], health: health([off(NOW - HOUR / 3)], ["cam-1"]) }).slice(0, 2), ["The Gate camera is not answering.", "No picture since 9:40pm."]);
checkEq("one that missed a picture", ask({ health: health([ok, late]) }), ["The Yard camera has missed a picture.", "It is being asked again.", "later"]);
checkEq("two that did", ask({ health: health([ok, late, late]) }).slice(0, 2), ["The Yard and Shed cameras have missed a picture.", "They are being asked again."]);
checkEq("one away goes before one late", ask({ health: health([off(NOW - HOUR / 3), late]) })[0], "The Gate camera is not answering.");
checkEq("some not checked are not called well", ask({ health: health([not]) }), ["3 of the 4 cameras are answering.", "The other has not been checked.", ""]);
checkEq("two not checked", ask({ health: health([not, not]) })[1], "The other 2 have not been checked.");
checkEq("a camera the file does not know has not been checked", ask({ health: { state: "ok", health: { "cam-1": ok } } })[0], "1 of the 4 cameras is answering.");
checkEq("none checked", ask({ health: health([not, not, not, not]) })[0], "None of the 4 cameras has been checked.");
checkEq("one taken out of the list does not count", ask({ hosts: ["cam-1", "cam-2"], health: health([ok, ok, off(1)]) })[0], "Both cameras are answering.");
checkEq("neither of two", ask({ hosts: ["cam-1", "cam-2"], health: health([off(1), off(1)]) })[0], "Neither camera is answering.");
checkEq("a possessive name has no 'the'", V.called(["Alex\u2019s Room"]), "Alex\u2019s Room camera");
checkEq("nor one that has its own", V.called(["The Den"]), "The Den camera");
checkEq("how the pictures come is said while some can be shown, checked lately or not, and not when none can", [{}, { health: { state: "stale" } }, { reason: "unreachable" }, { health: { state: "down" } }, { refused: true }, { reason: "stopped" }, { missing: true }].map(o => V.answer(Object.assign({ hosts: HOSTS, names: NAMES, key: true, reason: "", health: health([]) }, o), NOW).pictures), [true, true, false, false, false, false, false]);

console.log("\nwhen it was, by the house's clock");
checkEq("yesterday", V.when(NOW - 25 * HOUR, NOW), "9pm yesterday");
checkEq("this week", V.when(NOW - 4 * 24 * HOUR, NOW), "10pm on Friday");
checkEq("before it", V.when(NOW - 20 * 24 * HOUR, NOW), "10pm on 2 December");
checkEq("last year", V.when(Date.UTC(2025, 11, 2, 12, 5), NOW), "12:05pm on 2 December 2025");
checkEq("noon and midnight", [V.when(Date.UTC(2026, 11, 22, 12), NOW), V.when(Date.UTC(2026, 11, 22, 0), NOW)], ["noon", "midnight"]);
checkEq("in summer the house is an hour on", V.when(Date.UTC(2026, 6, 1, 20, 40), Date.UTC(2026, 6, 1, 21, 0)), "9:40pm");
checkEq("and just after midnight there it is a new day", V.when(Date.UTC(2026, 6, 1, 22, 50), Date.UTC(2026, 6, 1, 23, 10)), "11:50pm yesterday");

console.log("\nhow the pictures come, and why they are not live");
const how = over => V.pictures(Object.assign({ count: 8, everyMs: 2000, link: "home", canPlay: true, offered: true, entitled: 6, live: 6, starting: 0, mbps: 90, needMbps: 2.8 }, over));
const text = over => how(over).text;
checkEq("six of eight", text({}), "6 live, and 2 as pictures every 2 seconds.");
checkEq("one of two", text({ count: 2, entitled: 1, live: 1, everyMs: 1000 }), "1 live, and 1 as a picture every second.");
checkEq("all", [text({ live: 8, entitled: 8 }), text({ count: 1, live: 1, entitled: 1 })], ["All live.", "Live."]);
checkEq("moving to another camera changes no word", text({ live: 5, starting: 1 }), text({}));
checkEq("two that fell back are not counted as live", text({ live: 4 }), "4 live, and 4 as pictures every 2 seconds.");
checkEq("starting", [text({ live: 0, starting: 6 }), text({ live: 0, entitled: 0, measuring: true, mbps: null })], Array(2).fill("Starting the live video"));
checkEq("it did not start", text({ live: 0 }), "Still pictures: the live video did not start. It is tried again every few minutes.");
checkEq("an iPhone that waits for a touch", text({ live: 0, tap: true }), "Tap anywhere to start the live video.");
checkEq("chosen here, with the way back", how({ chosen: true, entitled: 0, live: 0 }), { text: "Still pictures, as chosen on this device.", live: true });
checkEq("no way back to what cannot be had", [how({ chosen: true, canPlay: false }).live, how({ chosen: true, link: "reflector" }).live], [false, false]);
checkEq("through the reflector", text({ link: "reflector", everyMs: 10000, entitled: 0, live: 0 }), "Still pictures every 10 seconds: live video is not sent through the Indigo reflector.");
checkEq("where a guest gets none", text({ link: "reflector", guest: true }), "Pictures are sent to a guest\u2019s device only at home.");
checkEq("left alone there", text({ link: "reflector", idle: true }), "Paused, as nobody has touched the page for ten minutes. Tap to carry on.");
checkEq("too slow", text({ entitled: 0, live: 0, mbps: 1.9 }), "Still pictures: live video needs 2.8 Mbit/s and this connection carries 1.9.");
checkEq("not measured", text({ entitled: 0, live: 0, mbps: null }), "Still pictures: the speed of this connection could not be measured.");
checkEq("this browser", text({ entitled: 0, live: 0, canPlay: false }), "Still pictures: this browser cannot play the live video.");
checkEq("this house", text({ entitled: 0, live: 0, offered: false }), "Still pictures every 2 seconds, as chosen in Settings.");
checkEq("no pictures either", text({ noStills: true, live: 0, entitled: 0, mbps: null }), "The pictures have not come. They are asked for again every minute.");
checkEq("no cameras, no line", text({ count: 0 }), "");
done();
