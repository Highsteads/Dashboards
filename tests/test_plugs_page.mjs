// Filename:    test_plugs_page.mjs
// Description: The Plugs page must not say "used nothing" where nothing was
//              measured (3.73.4). A plug with no energy on record at all was
//              listed under "Used nothing in the last 30 days", and a plug that
//              is not answering read "0p, nothing used" for today.
//              Runs the shipped plugs.html helpers.
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.0
//
// Run: node tests/test_plugs_page.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources",
                                      "static", "pages", "plugs.html"), "utf8");
function extractFn(s, name) {
    const start = s.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unbalanced: " + name);
}
const ctx = vm.createContext({ console, money: p => p + "p", kwh: k => (k === null || k === undefined) ? "not recorded" : k ? k + " kWh" : "nothing used" });
vm.runInContext(extractFn(src, "splitPlugs") + "\n" + extractFn(src, "cellWords"), ctx);

console.log("plugs page: nothing measured is not nothing used");
ctx.plugs = [{ name: "Kettle", month: { kwh: 2.5 } }, { name: "Printer", month: { kwh: 0 } },
             { name: "New Plug", month: { kwh: null } }, { name: "Bare" }];
const names = l => Array.from(l, p => p.name);
const s = vm.runInContext("splitPlugs(plugs)", ctx);
checkEq("a plug that used energy", names(s.used), ["Kettle"]);
ctx.withGone = [...ctx.plugs, { name: "Plugs since removed", removed: true, month: { kwh: 0 } }];
checkEq("the line for plugs since removed is not a plug that used nothing",
        names(vm.runInContext("splitPlugs(withGone)", ctx).idle), ["Printer"]);
checkEq("a plug that measured none", names(s.idle), ["Printer"]);
checkEq("a plug with nothing on record", names(s.blank), ["New Plug", "Bare"]);
check("the page says so in its own words", /No energy on record for/.test(src) && /blank\.length/.test(src));

ctx.p = { answering: false, today: { kwh: 0, pence: 0 }, week: { kwh: 3.1, pence: 48 } };
checkEq("a plug that is not answering has no today", vm.runInContext('cellWords(p, "today")', ctx), { val: "—", sub: "not answering" });
checkEq("its finished days still show", vm.runInContext('cellWords(p, "week")', ctx), { val: "48p", sub: "3.1 kWh" });
ctx.p = { answering: true, today: { kwh: 0, pence: 0 } };
checkEq("a plug that answers and used nothing says so", vm.runInContext('cellWords(p, "today")', ctx), { val: "0p", sub: "nothing used" });
ctx.p = { answering: true, today: { kwh: 1, pence: null } };
checkEq("energy with no price shows a dash for the money", vm.runInContext('cellWords(p, "today")', ctx), { val: "—", sub: "1 kWh" });

console.log("plugs page: a meter that disagrees with its watts");
vm.runInContext(extractFn(src, "disagreeWords") + "\n" + extractFn(src, "disagreeNote") + "\n" + extractFn(src, "listWords"), ctx);
ctx.p = { meterDisagrees: { days: 7, kwh: 12.3, wattsKwh: 6 } };
checkEq("the row says both figures", vm.runInContext("disagreeWords(p)", ctx),
    "Its meter and its watts disagree: 12.3 kWh on the meter, about 6.0 kWh by its watts, over 7 days");
checkEq("an agreeing plug says nothing", vm.runInContext("disagreeWords({})", ctx), "");
ctx.plugs = [{ name: "Boiler", meterDisagrees: { days: 7, kwh: 2, wattsKwh: 1 } }, { name: "Kettle" },
             { name: "Lamp", meterDisagrees: { days: 7, kwh: 2, wattsKwh: 1 } }];
checkEq("the totals card names them", vm.runInContext("disagreeNote(plugs)", ctx),
    "The totals include Boiler and Lamp, whose meters and watts disagree.");
checkEq("and one of them", vm.runInContext("disagreeNote(plugs.slice(0, 2))", ctx),
    "The totals include Boiler, whose meter and watts disagree.");
checkEq("or says nothing", vm.runInContext("disagreeNote([{name:'Kettle'}])", ctx), "");
checkEq("a plug counted in another is not in the totals to be named",
    vm.runInContext("disagreeNote([{name:'Boiler', meterDisagrees:{}}, {name:'Lamp', meterDisagrees:{}, countedIn:'Strip'}])", ctx),
    "The totals include Boiler, whose meter and watts disagree.");
checkEq("and no note when that is the only one",
    vm.runInContext("disagreeNote([{name:'Lamp', meterDisagrees:{}, countedIn:'Strip'}])", ctx), "");
check("the row and the card use them", /plug-sub warn">\$\{esc\(disagreeWords\(p\)\)/.test(src) && /esc\(disagreeNote\(plugs\)\)/.test(src));

console.log("plugs page: a day with nothing recorded is said");
vm.runInContext(extractFn(src, "missingWords"), ctx);
checkEq("one day", vm.runInContext("missingWords({ kwh: 1, missing: 1 })", ctx), ", 1 day not recorded");
checkEq("two days", vm.runInContext("missingWords({ kwh: 1, missing: 2 })", ctx), ", 2 days not recorded");
checkEq("none", vm.runInContext("missingWords({ kwh: 1, missing: 0 })", ctx), "");
checkEq("the installed server sends no count", vm.runInContext("missingWords({ kwh: 1 })", ctx), "");
checkEq("nothing at all already says so", vm.runInContext("missingWords({ kwh: null, missing: 1 })", ctx), "");
check("the totals cells use it", /esc\(kwh\(s && s\.kwh\) \+ missingWords\(s\)\)/.test(src));

console.log("plugs page: the list as it is drawn");
{
    const content = { innerHTML: "" };
    const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const page = vm.createContext({ console, esc, chosen: null, sortBy: "month", drawChart: () => {}, document: { getElementById: () => content } });
    vm.runInContext("var PERIODS = " + /const PERIODS = (\[.*?\]);/.exec(src)[1], page);
    for (const fn of ["money", "axisMoney", "kwh", "listWords", "splitPlugs", "cellWords", "missingWords", "disagreeWords", "disagreeNote", "sumCell", "render"]) vm.runInContext(extractFn(src, fn), page);
    const span = (kwh, pence) => ({ kwh, pence, unpriced: pence === null });
    const plug = (id, name, today, month, more) => Object.assign({ id, name, room: "Study", answering: true, removed: false, since: null,
        countedIn: "", today, yesterday: span(1, 15), week: span(7, 105), month }, more);
    const draw = plugs => {
        page.data = { plugs, totals: { today: span(1, 15), yesterday: span(1, 15), week: span(7, 105), month: span(30, 450) }, days: [], daily: [], rate: null };
        vm.runInContext("render()", page);
        return content.innerHTML;
    };
    const order = html => [...html.matchAll(/class="plug-name">([^<]*)</g)].map(m => m[1]);
    // Ten units bought dear cost more than twelve bought cheap (F-102).
    const three = [plug(1, "Cheap", span(3, 20), span(12, 180)), plug(2, "Dear", span(1, 9), span(10, 250)), plug(3, "Unpriced", span(2, null), span(99, null))];
    checkEq("dearest first goes by the money, and energy settles the rest", order(draw(three)), ["Dear", "Cheap", "Unpriced"]);
    vm.runInContext('sortBy = "today"', page);
    checkEq("for the days that were chosen", order(draw(three)), ["Cheap", "Dear", "Unpriced"]);
    const html = draw([plug(1, "Kettle", span(1, 15), span(30, 450), { answering: false, since: "Monday 2 March" })]);
    check("only the words that are bad news are red", html.includes('Study · <span class="bad">not answering</span> · records from Monday 2 March</div>'), html);
    checkEq("the four spans of time are one chooser, each word whole", [...html.matchAll(/data-sort="(\w+)" aria-pressed="(\w+)">([^<]*)</g)].map(m => m.slice(1).join(" ")),
        ["today true Today", "yesterday false Yesterday", "week false 7 days", "month false 30 days"]);
    check("and each figure says its own to a screen reader", (html.match(/class="unseen">(Today|Yesterday|7 days|30 days)</g) || []).length === 4);
    check("one plug is not 'all the plug'", html.includes("<h2>The plug</h2>") && draw(three).includes("<h2>All the plugs together</h2>"));
    checkEq("the axis goes in round sums", [0, 20, 100, 150, 300].map(p => vm.runInContext("axisMoney(" + p + ")", page)), ["0p", "20p", "£1", "£1.50", "£3"]);
}
check("a refusal is said in words, not as the browser put it", /EnergyWords\.whySentence\(e\)/.test(src) && !/e\.message/.test(src));
check("the page does not glide for whoever asked for no motion (F-208)", /still \? "auto" : "smooth"/.test(src) && /prefers-reduced-motion: reduce/.test(src));

done();
