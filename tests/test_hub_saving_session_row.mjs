// Filename:    test_hub_saving_session_row.mjs
// Description: The Energy card's "Saving Session" row left Home with the card
//              (3.109.0). What it said is now Coming up's and the notice's
//              (test_hub_saving_session_chip.mjs); this holds the rest: Home
//              still reads sessions through the one shared rule
//              (DashCalc.savingSessions), loads it, and the points price the
//              row quoted is on Octopus sessions.
// Author:      CliveS & Claude Opus 5
// Date:        16-09-2026
// Version:     2.0 (22-12-2026: the new Home page)
//
// Run: node tests/test_hub_saving_session_row.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { pageSource } from "./lib/home.mjs";

const page = pageSource(), view = pageSource("home-view.js");
const tag = f => page.indexOf(`<script src="${f}"></script>`);

check("Home loads the shared rules before HomeView", tag("energy-calc.js") > 0 && tag("energy-calc.js") < tag("home-view.js"));
check("HomeView reads sessions through them", /DashCalc\.savingSessions\(status\.octopus_sessions/.test(view));
check("Home has no rule of its own for a session",
      !/happy_hour|TURN_DOWN|octopus_sessions\.upcoming/i.test(page));
check("Octopus sessions gives the points and the price of a session",
      /points/i.test(pageSource("sessions-view.js")) && /savingSessions/.test(pageSource("sessions-view.js")));

done();
