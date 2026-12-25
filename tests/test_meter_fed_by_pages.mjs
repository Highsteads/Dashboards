// Filename:    test_meter_fed_by_pages.mjs
// Description: The page half of "one plug fed by another" (meterFedBy):
//              Settings keeps the pairs through a save. Runs the shipped
//              functions out of the page. That a row of Plugs says which meter
//              it is counted in is in test_plugs_page.mjs since 3.113.0, and
//              the words of a meter's own page in test_meter_page.mjs.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        24-12-2026
// Version:     1.1
//
// Run: node tests/test_meter_fed_by_pages.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL } from "./lib/settings-house.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

console.log("Settings keeps the pairs through a save");
{
    const base = Object.assign({}, FULL, { meterFedBy: { 105: 104, 110: 105, 109: 104 } });
    const page = set => settings(Object.assign({}, base, set === undefined ? {} : { meterFedBy: set }));
    const rows = p => p.all("#fedby-list .fedby-row"), set = async (p, r, child, parent) => { await p.type(r.querySelector(".fedby-child"), child); await p.type(r.querySelector(".fedby-parent"), parent); };
    const p = await page();
    checkEq("the stored pairs are drawn", rows(p).map(r => [r.querySelector(".fedby-child").value, r.querySelector(".fedby-parent").value]), [["105", "104"], ["109", "104"], ["110", "105"]]);
    check("a stored device that is no meter now is still offered, and chosen", rows(p)[1].querySelector(".fedby-child").selectedOptions[0].textContent === "Freezer, not a meter now");
    await p.press("#fedby-add");
    check("Add puts a blank row there", rows(p).length === 4);
    checkEq("which is no change by itself", p.win.SettingsForm.changed(), []);
    await set(p, rows(p)[3], "104", "110");
    await p.save();
    check("a circle is named in plain words", p.saves().length === 0 && /(Boiler plug|Kettle|Television) is fed round in a circle/.test(p.bar()), p.bar());
    check("with no key's name or number", !/meterFedBy|\b\d+\b/.test(p.bar()), p.bar());
    await p.press(rows(p)[3].querySelector(".s-gone"));
    checkEq("Remove takes the row off", [rows(p).length, p.win.SettingsForm.changed()], [3, []]);
    await p.press(rows(p)[0].querySelector(".s-gone"));
    await p.save();
    checkEq("and its pair", p.last().meterFedBy, { 109: 104, 110: 105 });

    const bad = async (label, child, parent, words, stored = {}) => {
        const q = await page(stored);
        await q.press("#fedby-add");
        await set(q, rows(q).at(-1), child, parent);
        await q.save();
        check(label, q.bar().includes(words) && !q.saves().length, q.bar());
    };
    await bad("half a row is refused, not dropped", "105", "", "Choose both meters in each row");
    await bad("so is the other half", "", "104", "Choose both meters in each row");
    await bad("a meter fed by itself is named", "105", "105", "Kettle cannot be fed by itself");
    await bad("one meter, two feeders, is refused", "105", "110", "Kettle cannot be fed by two others", { 105: 104 });
}

done();
