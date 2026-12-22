/* Contract tests for the Cost page's "import not priced" note on period rows.
 *
 * Drives the SHIPPED incompleteNote() and moneyRow() out of cost.html.
 * SigenEnergyManager 5.150.25 marks a period `incomplete` when some days could
 * not be priced: their export income and standing charge are in the totals but
 * their import cost is left out. The page must say so, and must leave every
 * other row exactly as it was (a row with no such fields is pinned to the row without the note).
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import vm from "node:vm";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const REL = "Dashboards.indigoPlugin/Contents/Resources/static/pages/cost.html";
const html = fs.readFileSync(path.join(ROOT, REL), "utf8");

let pass = 0, fail = 0;
const ok = (name, cond) => {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name); }
};

function extract(src, name) {
  const i = src.indexOf(name);
  if (i < 0) throw new Error("not found in cost.html: " + name);
  let d = 0, j = src.indexOf("{", i);
  do { if (src[j] === "{") d++; else if (src[j] === "}") d--; j++; } while (d > 0);
  return src.slice(i, j);
}

function load(src, names) {
  const ctx = {
    console,
    esc: (t) => String(t == null ? "" : t)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;"),
  };
  vm.createContext(ctx);
  for (const n of names) vm.runInContext(extract(src, n), ctx);
  return ctx;
}

const now = load(html, ["function moneyCell", "function incompleteNote", "function creditNote", "function moneyRow"]);
/* The row as it was before the note: the shipped moneyRow with the one call taken out.
   (Built from the page itself, not from git, so the test does not depend on what HEAD is.) */
const CALL = "const note = incompleteNote(p);";
if (html.split(CALL).length !== 2) throw new Error("moneyRow no longer calls incompleteNote exactly once");
const old = load(html.replace(CALL, "const note = '';"), ["function moneyCell", "function creditNote", "function moneyRow"]);

const BASE = {
  days: 7, benefit_total_gbp: 3.5, benefit_avg_gbp: 0.5, no_solar_total_gbp: 10,
  no_solar_avg_gbp: 1.43, elec_whole_house_total_gbp: 6.5, export_total_gbp: 2,
  export_avg_gbp: 0.29, import_total_gbp: 1.2, import_avg_gbp: 0.17,
  net_total_gbp: -0.8, net_avg_gbp: -0.11,
};
const P = (extra) => Object.assign({}, BASE, extra);

console.log("\n== incompleteNote: nothing to say ==");
const none = [
  ["absent fields", P({})],
  ["incomplete false", P({ incomplete: false, import_unknown_days: 2 })],
  ["incomplete string 'true'", P({ incomplete: "true", import_unknown_days: 2 })],
  ["zero days", P({ incomplete: true, import_unknown_days: 0 })],
  ["string days", P({ incomplete: true, import_unknown_days: "3" })],
  ["null days", P({ incomplete: true, import_unknown_days: null })],
  ["negative days", P({ incomplete: true, import_unknown_days: -1 })],
  ["NaN days", P({ incomplete: true, import_unknown_days: NaN })],
];
for (const [name, p] of none) ok("empty for " + name, now.incompleteNote(p) === "");
ok("empty for null period", now.incompleteNote(null) === "");
ok("empty for undefined period", now.incompleteNote(undefined) === "");

console.log("\n== incompleteNote: wording ==");
const one = now.incompleteNote(P({ incomplete: true, import_unknown_days: 1 }));
ok("singular wording",
  one.includes("1 day&#39;s import is not priced, so the bill and net figures leave it out"));
const three = now.incompleteNote(P({ incomplete: true, import_unknown_days: 3 }));
ok("plural wording",
  three.includes("3 days&#39; import is not priced, so the bill and net figures leave it out"));
ok("starts with a line break and a muted small",
  three.startsWith('<br><small class="muted"') && three.endsWith("</small>"));
ok("no title without kWh", !three.includes("title="));
ok("no title for zero kWh",
  !now.incompleteNote(P({ incomplete: true, import_unknown_days: 3, import_unknown_kwh: 0 })).includes("title="));
ok("no title for string kWh",
  !now.incompleteNote(P({ incomplete: true, import_unknown_days: 3, import_unknown_kwh: "12.3" })).includes("title="));
ok("no title for null kWh",
  !now.incompleteNote(P({ incomplete: true, import_unknown_days: 3, import_unknown_kwh: null })).includes("title="));
const withKwh = now.incompleteNote(P({ incomplete: true, import_unknown_days: 3, import_unknown_kwh: 12.34 }));
ok("title carries one-decimal kWh",
  withKwh.includes('title="about 12.3 kWh of import has no price yet"'));

console.log("\n== moneyRow ==");
const full = P({ incomplete: true, import_unknown_days: 2, import_unknown_kwh: 5 });
const row = now.moneyRow("Week", full);
ok("row carries the note in the first cell",
  row.startsWith("<tr><td>Week<br><small") && row.includes("</small></td><td class=\"tdays\">7</td>"));
const plain = [P({}), P({ incomplete: false, import_unknown_days: 2, import_unknown_kwh: 4 }),
  P({ incomplete: true, import_unknown_days: 0 }), P({ incomplete: true, import_unknown_days: null }),
  { days: 0 }, {}];
plain.forEach((p, i) =>
  ok("row " + i + " byte-identical to the row without the note", now.moneyRow("Week", p) === old.moneyRow("Week", p)));
ok("pinned exact row for a period with no such fields",
  now.moneyRow("Week", P({})) ===
  '<tr><td>Week</td><td class="tdays">7</td>'
  + '<td class="period-pos">£3.50<span class="avg">£0.50/day</span></td>'
  + '<td class="">£10.00<span class="avg">£1.43/day</span></td>'
  + '<td class="">£6.50<span class="avg">£0.93/day</span></td>'
  + '<td class="">£2.00<span class="avg">£0.29/day</span></td>'
  + '<td class="">£1.20<span class="avg">£0.17/day</span></td>'
  + '<td class="period-neg">−£0.80<span class="avg">−£0.11/day</span></td></tr>');

console.log("\n== F-058: a free hours credit in the net is named on its row ==");
const paid = now.moneyRow("Week", P({ free_total_gbp: 6.14 }));
ok("the row says how much", paid.startsWith('<tr><td>Week<br><small class="muted">includes £6.14 free hours credit</small></td>'));
ok("and nothing else on it changes",
  paid.replace('<br><small class="muted">includes £6.14 free hours credit</small>', "") === now.moneyRow("Week", P({})));
ok("beside the note on unpriced days",
  now.moneyRow("Week", P({ free_total_gbp: 6.14, incomplete: true, import_unknown_days: 1 })).includes("leave it out</small><br><small"));
for (const none of [null, undefined, 0, "", "x"])
  ok("no credit (" + String(none) + "), no words", now.moneyRow("Week", P({ free_total_gbp: none })) === now.moneyRow("Week", P({})));

console.log("\n== review 16-12-2026: a period with no priced days ==");
const unpriced = { days: 0, incomplete: true, import_unknown_days: 3, export_total_gbp: 1.25 };
const r0 = now.moneyRow("March", unpriced);
ok("keeps its note", r0.includes("3 days&#39; import is not priced"));
ok("shows the export it earned", r0.includes("£1.25") && r0.includes("no priced days"));
ok("still eight columns", (r0.match(/<td/g) || []).length === 5
   && r0.includes('colspan="3"') && r0.includes('colspan="2"'));
{
  const at = html.indexOf("function renderCalendarMonths");
  const body = extract(html, "function renderCalendarMonths");
  ok("the calendar sends such a month to moneyRow", /if \(!m\.days && !incompleteNote\(m\)\) return/.test(body));
  ok("and the year total is marked incomplete by it", /if \(m\.incomplete === true\) incomplete = true;/.test(body) && at > 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
