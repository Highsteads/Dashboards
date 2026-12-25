// Filename:    test_automation_view.mjs
// Description: The Automation page (3.102.0). Drives the shipped
//              automation-view.js: a search keeps a row only when every word
//              is in it, in the fields that kind shows; folders group in
//              order with "no folder" last; the next run reads today,
//              tomorrow or a dated day, and "none planned" with nothing; an
//              empty or cut value says so; counts read in words. Checks the
//              page asks the read-only message and is on the Menu.
// Author:      CliveS & Claude Opus 5.5
// Date:        15-12-2026
// Version:     1.4 (F-180: a moment stored as a bare number)
//              1.3 (3.103.1: Run now goes at once; the switches still ask)
//              1.2 (3.103.0: the Run now and Switch buttons, asked first, the PIN)
//              1.1 (the review: midnight tonight, the year 1, unread items)
//
// Run: node tests/test_automation_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const V = createRequire(import.meta.url)(path.join(PAGES, "automation-view.js"));
const PAGE = fs.readFileSync(path.join(PAGES, "automation.html"), "utf8");
const MENU = fs.readFileSync(path.join(PAGES, "menu.html"), "utf8");
const HOME = fs.readFileSync(path.join(PAGES, "dashboards-home.js"), "utf8");

// ── search ──
const vars = [
    { name: "Lux_Level", folder: "Server Room", value: "true", description: "" },
    { name: "Nightime", folder: "", value: "false", description: "set at bedtime" },
];
check("empty search keeps all", V.filter(vars, "variables", "  ").length === 2);
check("a name matches, any case", V.filter(vars, "variables", "lux").map(r => r.name).join() === "Lux_Level");
check("a value matches", V.filter(vars, "variables", "false").map(r => r.name).join() === "Nightime");
check("a description matches", V.filter(vars, "variables", "bedtime").length === 1);
check("a folder matches", V.filter(vars, "variables", "server").length === 1);
check("every word must match", V.filter(vars, "variables", "lux false").length === 0);
check("words in any order", V.filter(vars, "variables", "room server").length === 1);
const trig = [{ name: "Hall light", folder: "Hall", when: "When Hall Door turns on.", description: "", value: "secretvalue" }];
check("a trigger's words match", V.filter(trig, "triggers", "turns on").length === 1);
check("a field a kind does not show is not searched", V.filter(trig, "triggers", "secretvalue").length === 0);
check("a word cannot run across two fields", V.filter([{ name: "ab", folder: "cd" }], "triggers", "bc").length === 0);

// ── groups ──
const g = V.groups([{ folder: "" , name: "a" }, { folder: "Hall", name: "b" }, { folder: "", name: "c" }, { folder: "Kitchen", name: "d" }]);
check("folders in order, no folder last", g.map(x => x.folder).join("|") === "Hall|Kitchen|");
check("rows keep their order in a folder", g[2].rows.map(r => r.name).join() === "a,c");

// ── next run ──
check("today", V.nextWords("2026-12-15T23:47:57", "2026-12-15") === "today at 11:47pm");
check("tomorrow", V.nextWords("2026-12-16T00:30:00", "2026-12-15") === "tomorrow at 12:30am");
check("midnight tomorrow is midnight tonight", V.nextWords("2026-12-16T00:00:00", "2026-12-15") === "at midnight tonight");
check("noon", V.nextWords("2026-12-15T12:00:00", "2026-12-15") === "today at noon");
check("a dated midnight says which day begins", V.nextWords("2026-12-21T00:00:00", "2026-12-15") === "at midnight, as Monday 21 December begins");
check("Indigo's unset time is none planned", V.nextWords("0001-01-01T00:00:00", "2026-12-15") === "none planned");
check("a dated day", V.nextWords("2026-12-21T08:00:00", "2026-12-15") === "Monday 21 December at 8am");
check("another year says the year", V.nextWords("2027-01-04T08:00:00", "2026-12-15") === "Monday 4 January 2027 at 8am");
check("across a month end", V.nextWords("2027-01-01T09:05:00", "2026-12-31") === "tomorrow at 9:05am");
check("nothing planned", V.nextWords(null, "2026-12-15") === "none planned" && V.nextWords("rubbish", "2026-12-15") === "none planned");
check("no today: still a date", /December/.test(V.nextWords("2026-12-21T08:00:00", "")));

// ── values and counts ──
check("an empty value says so", V.valueWords({ value: "" }).empty === true && V.valueWords({ value: null }).text === "(empty)");
check("a cut value is marked", V.valueWords({ value: "abc", cut: true }).text === "abc…" && V.valueWords({ value: "abc", cut: true }).cut);
check("a zero is a value", V.valueWords({ value: "0" }).text === "0");
check("counts", V.countWords(82, 82, "variables") === "82 variables" && V.countWords(1, 1, "triggers") === "1 trigger"
      && V.countWords(3, 32, "schedules") === "3 of 32 schedules" && V.countWords(0, 1, "schedules") === "0 of 1 schedule");

// ── a moment stored as a number (F-180) ──
const T0 = Date.UTC(2026, 11, 22, 18, 21), timeOf = (value, name = "light_on_time") => V.storedTime({ name, value }, T0);
check("seconds since 1970 in a variable named for a time", timeOf("1797930000") === 1797930000000 && timeOf("1797930000.5", "x") === 1797930000500);
check("a whole number in any other variable may be an id", timeOf("1797930000", "Lamp_Device") === null);
check("nor is a moment years away, a short number or a word", timeOf("1234567890") === null && timeOf("2147483647") === null && timeOf("34.2") === null && timeOf("false") === null && timeOf(null) === null);
check("said on the house's clock", V.momentWords({ ymd: "2026-12-21", min: 21 * 60 + 5 }, "2026-12-22") === "yesterday at 9:05pm"
      && V.momentWords({ ymd: "2026-12-22", min: 0 }, "2026-12-22") === "today at midnight" && V.momentWords({ ymd: "2025-07-04", min: 605 }, "2026-12-22") === "Friday 4 July 2025 at 10:05am");

// ── the page ──
check("the page says when items could not be read, and what is not shown", /V\.leftOut\(LISTS\)/.test(PAGE) && V.leftOut({ hidden: 1, unread: 2 }) === "1 item is set not to show in remote clients and left out. 2 items could not be read and are left out."
      && V.leftOut({ unread: 1 }) === "1 item could not be read and is left out." && V.leftOut({ hidden: 0, unread: 0 }) === "");
check("the page asks the lists message", /DashUI\.message\("automationLists", \{\}\)/.test(PAGE));
check("and only the control message besides", !/saveAutomation|executeAction|updateValue|DashUI\.message\("(?!automationLists|automationControl)/.test(PAGE));

// ── the buttons (3.103.0) ──
const ask = V.askWords;
check("run a schedule asks and says conditions apply", ask("schedules", "run", "Morning") === "Run the schedule \u201cMorning\u201d now? Its conditions still apply.");
check("run a trigger says as if its event happened", /as if its event had happened\? Its conditions still apply\.$/.test(ask("triggers", "run", "Door")));
check("switch off says it will do nothing", ask("schedules", "off", "Morning") === "Switch off the schedule \u201cMorning\u201d? It will do nothing until it is switched on again.");
check("switch on", ask("triggers", "on", "Door") === "Switch on the trigger \u201cDoor\u201d?");
check("a self-deleting schedule says so", /set to delete itself after it runs\.$/.test(ask("schedules", "run", "Once", true)) && !/delete/.test(ask("schedules", "run", "Daily", false)));
check("no answer in time never reads as failed or done", /may still have happened/.test(V.doneWords("run", { ok: false, unsure: true }, "1pm").text));
check("the page treats a dropped answer as unsure and reads the lists again", /err\.status === 0 \? \{ ok: false, unsure: true \}/.test(PAGE) && /reply\.ok \|\| reply\.unsure\)\) load\(\)/.test(PAGE));
check("a result line is forgotten after a minute", /SAID_FOR_MS = 60000/.test(PAGE) && /STATUS\.delete\(k\)/.test(PAGE));
check("a PIN wait does not forget the PIN", !/pinBusy\) PIN = null/.test(PAGE));
const dw = V.doneWords;
check("a run never claims the actions ran", dw("run", { ok: true }, "10:52am").text === "Sent at 10:52am. Its conditions decide whether its actions ran.");
check("switched", dw("off", { ok: true, enabled: false }, "9:05pm").text === "Switched off at 9:05pm." && !dw("on", { ok: true }, "").bad);
check("already so", dw("on", { ok: true, unchanged: true }, "1pm").text === "It was already on.");
check("a refusal shows the plugin's words", dw("run", { ok: false, error: "That PIN is not right." }, "1pm").text === "That PIN is not right." && dw("run", { ok: false }, "").bad);
check("no answer is not success", dw("run", null, "").bad === true && dw("run", undefined, "").text === "No answer from the house.");
const at = (h, m) => V.clockWords(new Date(2026, 11, 16, h, m));
check("clock words", at(0, 5) === "12:05am" && at(12, 0) === "12:00pm" && at(21, 7) === "9:07pm" && at(9, 30) === "9:30am");
check("the switches ask first; Run now only for a self-deleting schedule (3.103.1)",
      /if \(\(op !== "run" \|\| row\.autoDelete\) && !confirm\(V\.askWords\(kind, op, row\.name, row\.autoDelete\)\)\) return;/.test(PAGE)
      && PAGE.indexOf("confirm(V.askWords") < PAGE.indexOf('DashUI.message("automationControl"'));
check("a second tap while one is sending is ignored", /if \(\(STATUS\.get\(key\) \|\| \{\}\)\.busy\) return;/.test(PAGE)
      && PAGE.indexOf("STATUS.get(key) || {}).busy) return;") < PAGE.indexOf("confirm(V.askWords"));
check("the PIN is asked only when one is set, and forgotten when wrong", /if \(LISTS\.pin && PIN == null\)/.test(PAGE) && /reply\.pinWrong\) PIN = null/.test(PAGE));
check("variables get no buttons", !/btn|data-op/.test(/function variableHtml[^]*?\n}/.exec(PAGE)[0]) && /kind === "variables"\) return;/.test(PAGE));
check("what the plugin says goes through esc", /esc\(st\.text\)/.test(PAGE));
check("the plugin checks the PIN, the page only passes it", /pin: PIN \|\| ""/.test(PAGE) && !/verifyPin/.test(PAGE));
check("names and words go through esc", /esc\(r\.name\)/.test(PAGE) && /esc\(r\.when\)/.test(PAGE) && /esc\(v\.text\)/.test(PAGE) && /esc\(face\)/.test(PAGE) && (PAGE.match(/esc\(more\)/g) || []).length === 3 && !/\$\{(?:r\.(?!id|enabled|readOnly)|more\}|face\})/.test(PAGE));
check("it is in the list of pages, which Every page is built from",
      /href: 'automation\.html', key: true, name: 'Automation'/.test(fs.readFileSync(path.join(PAGES, "dashboards-nav.js"), "utf8")) && /DashNav\.sections\(\)/.test(MENU));
check("and can be a screen's own page", /'automation\.html'/.test(HOME));

done();
