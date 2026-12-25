// Filename:    test_review_batch8.mjs
// Description: Eighth group from the 25/26-Nov-2026 review (3.73.11):
//                - the Plugs page and the page of savings kept old figures under
//                  "Updated HH:MM" when their updates stopped, with no day;
//                - three lines of wording that were no longer true.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_review_batch8.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

console.log("Money says when it has stopped updating");
// Plugs has the new look since 3.113.0: that it says so is in test_plugs_page.mjs and test_freshness_indicator.mjs.
{
    const s = read("money.html");
    check("its status line is a live one", /data-live><span id="ts"><\/span><span data-dn-live><\/span><\/span>/.test(s));
    check("the figures carry their time once an hour has gone by, and it has a line of its own", /id="ans-late"/.test(s) && /DashUI\.draw\(el\("ans-late"\), esc\(h\.late\)\)/.test(s));
}

console.log("\nwording that had gone out of date");
check("the Energy menu tile no longer promises the removed card", !/when to run it/i.test(read("menu.html")));
check("the Scenes page points at Settings for hidden scenes", /href="settings\.html">Settings<\/a> you can hide a scene/.test(read("scenes.html")) && !/DASHBOARDS_HIDDEN_SCENES/.test(read("scenes.html")));
check("a meter's day does not call its last logged figure 'now'", /Its last reading was at /.test(read("meter-view.js")));

done();
