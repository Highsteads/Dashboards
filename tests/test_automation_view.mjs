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
// Version:     1.1 (the review: midnight tonight, the year 1, unread items)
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

// ── the page ──
check("the page says when items could not be read", /LISTS\.unread/.test(PAGE));
check("the page asks the read-only message", /DashUI\.message\("automationLists", \{\}\)/.test(PAGE));
check("and sends nothing that changes the house", !/saveAutomation|executeAction|updateValue|DashUI\.message\("(?!automationLists)/.test(PAGE));
check("names and words go through esc", /esc\(r\.name\)/.test(PAGE) && /esc\(r\.when\)/.test(PAGE) && /esc\(v\.text\)/.test(PAGE) && /esc\(r\.description\)/.test(PAGE));
check("it is on the Menu", /\["automation\.html", "Automation"/.test(MENU));
check("and can be a screen's own page", /'automation\.html'/.test(HOME));

done();
