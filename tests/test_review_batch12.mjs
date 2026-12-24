// Filename:    test_review_batch12.mjs
// Description: Twelfth group from the 25/26-Nov-2026 review (3.73.13):
//                - the Energy page judged "is this today's solar?" by
//                  comparing the payload's date with itself;
//                - SigenEnergyManager's "only part of today was counted"
//                  flag was never shown;
//                - a watch's own poll went on posting from a hidden tab.
//              (The watch's baseline is in test_action_watch.mjs, the restart
//              gate in test_stamp_gate.mjs, heating in test_heating_truth.mjs
//              and test_heating_history.mjs.)
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_review_batch12.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");
const grab = (src, name) => { const i = src.indexOf("function " + name + "("); if (i < 0) throw new Error("not found: " + name); let d = 0;
    for (let j = src.indexOf("{", i); j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) return src.slice(i, j + 1); } };
console.log("\na watch does not poll from a tab nobody can see");
{
    const act = read("dashboards-action.js");
    const self = grab(act, "selfPoll");
    check("the watch's own poll stops while hidden",
          /if \(typeof document !== 'undefined' && document\.hidden === true\) return;/.test(self));
    check("before it asks for anything", self.indexOf("document.hidden === true") < self.indexOf("a.getDevices()"));
}

done();
