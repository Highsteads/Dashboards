// Filename:    test_hub_vpp_and_version.mjs
// Description: The v2.66.0 hub changes, as the new Home page (3.109.0) keeps
//              them. The VPP chip became the notice and a row in Coming up
//              (test_hub_vpp_rows.mjs); the carbon chip stays gone; who is at
//              home is on the line over the answer; and the version left Home
//              for the Menu's This screen, so Home shows the date alone.
// Author:      CliveS & Claude Opus 5
// Date:        26-08-2026
// Version:     2.0 (22-12-2026: the new Home page)
//
// Run: node tests/test_hub_vpp_and_version.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { houseContext, pageSource } from "./lib/home.mjs";

const NOW = Date.parse("2026-12-22T17:37:00Z");
const h = houseContext(NOW);
h.ctx.DASHBOARDS_BUILD = "9.9.9";
h.ctx.__DEVICES = [{ id: 1, name: "Presence - Alex", deviceTypeId: "unifiClient", enabled: true,
                     states: { presence: "home" }, errorState: "" }];
h.run("renderAnswer(__DEVICES, [], null, Date.now())");
const over = h.el("over").innerHTML;

check("the date is over the answer", /Tuesday 22 December\./.test(over), over);
check("who is at home is beside it, on a Mac or tablet", /<span class="d-wide">[^<]*Alex[^<]*<\/span>/.test(over), over);
check("no version on Home", !/9\.9\.9/.test(over) && !/DASHBOARDS_BUILD/.test(pageSource()));
const src = pageSource() + pageSource("home-view.js");
check("carbon chip removed from the source", !src.includes("g CO\u2082"));
check("carbonAdvisor poll removed from the source", !src.includes("carbonAdvisor"));
check("no chips are left on Home", !/pulse-chip|pulse-row/.test(src));

done();
