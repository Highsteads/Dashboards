#!/usr/bin/env node
// Filename:    test_contact_silence_agrees.mjs
// Description: Which door and window sensors have gone silent, by the pages' own rule
//              (dashboards-controls.js silentHours, which Home and Night check draw from),
//              on the cases that tests/test_health_sends.py puts to the plugin.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const TABLE = JSON.parse(fs.readFileSync(path.join(HERE, "lib", "contact_silence_cases.json"), "utf8"));
const NOW = Date.UTC(2026, 2, 20, 12, 0, 0), HOUR = 3600000;

const win = { setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise, AbortController, Intl,
    INDIGO_CONFIG: { serverUtcOffsetMin: 0, contactSilent: TABLE.limits },
    document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, body: {} } };
win.window = win;
vm.createContext(win);
for (const f of ["dashboards-ui.js", "dashboards-controls.js"]) vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), win);

const device = (c, seen) => ({ id: c.id, name: c.name, enabled: true, errorState: "", deviceTypeId: c.type,
    states: Object.assign({}, c.contact ? { contact: true } : {}, "said" in c ? { lastSeen: c.said } : c.ago == null ? {} : { lastSeen: seen(NOW - c.ago * HOUR) }) });
const local = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
check("the table is read", TABLE.cases.length > 15);
for (const c of TABLE.cases) checkEq(c.why, win.DashTile.silentHours(device(c, local), NOW) > 0, c.silent);
// A time with its zone, and one in milliseconds, are the same time.
const late = TABLE.cases[1];
for (const [as, seen] of [["with its zone", ms => new Date(ms).toISOString()], ["in milliseconds", ms => ms]])
    checkEq("the time " + as, win.DashTile.silentHours(device(late, seen), NOW) > 0, true);
done("contact silence");
