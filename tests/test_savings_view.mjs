// Filename:    test_savings_view.mjs
// Description: Node contract test for the Savings page's words and drawing
//              (savings-view.js, 3.71.0): money as a person writes it, every
//              step explained with its own figure, a credit called a credit,
//              the payback card without a cost, and the page drawn for every
//              period and step without throwing.
// Author:      CliveS & Claude Opus 5.5
// Date:        21-11-2026
// Version:     1.0
//
// Run: node tests/test_savings_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
// Today is pinned: a date from another year reads with its year (F-199).
const PINNED = Date.UTC(2026, 10, 21, 12);
class PinnedDate extends Date {
  constructor(...a) { super(...(a.length ? a : [PINNED])); }
  static now() { return PINNED; }
}
const ctx = { Date: PinnedDate };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "savings-view.js"), "utf8"), ctx);
const V = ctx.SavingsView;
const T = V._t;

// ── money and words ──────────────────────────────────────────────────────
checkEq(T.gbp(1834.36), "£1,834", "big sums have no pence");
checkEq(T.gbp(-398.18), "£398", "the size only: callers say which way");
checkEq(T.gbp(13.3), "£13.30", "small sums keep their pence");
checkEq(T.gbp(0.42), "42p", "under a pound is pence");
checkEq(T.gbp(null), "—", "nothing to show is a dash");
checkEq(T.pence(-7.6), "7.6p", "pence keep one place");
checkEq(T.pence(27.5), "27.5p", "and do not round 27.5 up to 28");
checkEq(T.tariffName("flux"), "Octopus Flux", "tariff names translated");
checkEq(T.tariffName("weird"), "\"weird\"", "an unknown tariff is quoted, not dropped");
checkEq(T.listWords(["a", "b", "c"]), "a, b and c", "lists join with and");
checkEq(T.plural(1, "day"), "one day", "one day");
checkEq(T.plural(24, "grid event"), "24 grid events", "numbers over ten as figures");
checkEq(T.dateWords("2026-03-27"), "27 March", "dates as a person says them");

// ── a reply shaped like the server's ──────────────────────────────────────
const steps = { nokit: 1436.18, solar: 1321.07, tariff: 13.3, battery: 362.62, extras: 137.36, paid: -398.18 };
const energy = { home: 5220.7, pv: 8318.2, imp: 1299.5, exp: 4245.9, direct: 2556.7, solar_stored: 2726.2,
                 solar_exported: 3035.3, home_solar: 4372.8, home_grid_direct: 256.8, home_grid_battery: 591.2,
                 batt_export: 799.7 };
const period = (over) => Object.assign({
  days: 237, estimatedDays: 41, unpricedDays: 0, missingDays: 3, first: "2026-03-27", last: "2026-11-20",
  saved: 1834.36, steps, events: 114.49, credits: 22.87, energy, selfSufficiencyPct: 83.8,
  solarOnlySelfUsePct: 49.0, pricePaidP: -7.6, priceNoKitP: 27.5, billedDays: 168,
  billCheck: { model: -136.6, octopus: -143.09 },
  eras: [{ name: "tracker", days: 163, first: "2026-03-27", last: "2026-09-07", saved: 1345.09, tariffEffect: 14.64, pv: 7005.2 },
         { name: "flux", days: 65, first: "2026-09-17", last: "2026-11-20", saved: 425.56, tariffEffect: 8.42, pv: 1016.1 }],
  weeks: [{ week: "2026-11-16", days: 5, saved: 20.1, pv: 30.2, estimated: false }],
  best: { date: "2026-04-30", saved: 18.85, pv: 64.0 }, worst: { date: "2026-11-15", saved: 0.5, pv: 4.7 },
  extrasList: [{ date: "2026-11-18", kind: "grid_event", gbp: 4.01, kwh: 4.01, counted: true },
               { date: "2026-03-19", kind: "other", gbp: 25, kwh: null, counted: false, why: "not earned by the kit", label: "Referred Credit" }],
}, over || {});
const reply = {
  ok: true, at: 1763750000, first: "2026-03-27", last: "2026-11-20",
  periods: { "1m": period({ saved: 166.99, steps: Object.assign({}, steps, { tariff: -3.1, paid: 35.02 }) }), all: period() },
  projection: { saved: 2495.82, pv: 9130.2, filledDays: 97, uncoveredDays: 0, from: "autumn" },
  payback: { cost: 26470, savedSoFar: 1834.36, pct: 6.9, yearsTotal: 10.6, paidOffDate: "2036-10-04" },
  quote: { annualSaving: 2352, annualKwh: 9112, paybackYears: 12 },
  installDate: "2026-03-12", daysBeforeRecords: 15, missing: [], rates: {},
};

// ── every step has its own figure, and the waterfall carries each bar ──────
for (const s of ["nokit", "solar", "tariff", "battery", "extras", "paid"]) {
  const w = T.stepWords(s, Object.assign({ _key: "all" }, reply.periods.all));
  check(w.head && w.fig && w.text, `step ${s} has a heading, a figure and words`);
  check(!/undefined|NaN/.test(w.text + w.fig), `step ${s} has no undefined or NaN`);
}
checkEq(T.stepWords("paid", Object.assign({ _key: "all" }, reply.periods.all)).fig, "£398 in credit", "a negative bill is a credit");
checkEq(T.stepWords("tariff", Object.assign({ _key: "1m" }, reply.periods["1m"])).fig, "£3.10 more", "a dearer tariff says more");
const svg = T.waterfall(reply.periods.all, "battery");
checkEq((svg.match(/data-step="/g) || []).length, 6, "six bars");
check(svg.includes('aria-pressed="true"'), "the chosen bar is marked pressed");
check(svg.includes("−£1,321"), "the solar bar shows what it took off");
check(/>Credit</.test(svg) && !svg.includes("credit</text>"), "a negative bill is labelled Credit under the bar");
// Drawn at the card's own width, so 13 px is 13 px on a phone and on a Mac.
const steps326 = T.waterfall(reply.periods.all, "nokit", 326);
check(steps326.includes('viewBox="0 0 326 ') && steps326.includes('font-size="13"'), "the steps are drawn at the width they are given");
check(T.waterfall(reply.periods.all, "nokit", 256).includes('font-size="12"'), "and never below 12 px");
// Two figures never meet: each is as wide as its words at 13 px, about 7.4 px a letter.
const labels = [...steps326.matchAll(/class="wf-val" x="([\d.]+)" y="([\d.]+)" text-anchor="middle">([^<]*)</g)]
  .map(m => ({ x: +m[1], y: +m[2], w: m[3].length * 7.4, s: m[3] }));
const meet = labels.flatMap((a, i) => labels.slice(i + 1).filter(b => Math.abs(a.y - b.y) < 13 && Math.abs(a.x - b.x) < (a.w + b.w) / 2).map(b => a.s + " and " + b.s));
checkEq(meet.join("; "), "", "no two of the steps' figures meet");
checkEq((steps326.match(/class="wf-hit"[^>]*width="54\.3" height="270"/g) || []).length, 6, "each bar can be pressed from top to foot, 54 px wide");
check(!/opacity|--accent\)/.test(steps326), "nothing is dimmed, and no bar is in the colour of a chosen button");

// ── the whole page, every period and step ──────────────────────────────────
for (const key of ["1m", "all"]) {
  for (const s of ["nokit", "solar", "tariff", "battery", "extras", "paid", "nonsense"]) {
    const html = V.page(reply, key, s, false);
    check(!/undefined|NaN/.test(html), `page ${key}/${s} has no undefined or NaN`);
  }
}
const html = V.page(reply, "all", "paid", true);
check(html.includes("On course for"), "the quote is compared");
check(/>£2,496<span class="avg good">ahead</.test(html), "the figure is in the text colour, with a word for which way it went");
checkEq((html.match(/data-period="/g) || []).length, 2, "the periods are one chooser");
check(html.includes('data-period="all" aria-pressed="true">All<'), "and it says which one is chosen");
check(!/class="card-title"/.test(html) && (html.match(/<h2>/g) || []).length >= 6, "the cards' titles are headings");
check(html.includes("not counted, not earned by the kit"), "a referral is listed but not counted");
check(html.includes("Gas is not counted") || html.includes("gas is not counted"), "the notes say gas is left out");
check(html.includes("Battery wear is not counted"), "the notes say battery wear is left out");
check(/15 days before that/.test(html), "days before the records are disclosed");

// ── the yearly figure says how it was filled ──────────────────────────────
const note = (over) => T.yearNote(Object.assign({ saved: 1, pv: 1, filledDays: 0, uncoveredDays: 0, from: null }, over));
const autumn = note({ filledDays: 94, from: "autumn" });
check(autumn.includes("About 13 weeks with no record are taken from the matching autumn weeks"), "how much was filled, and from where");
check(autumn.includes("the same distance the other side of 21 December"), "and by what rule");
check(autumn.includes("at that day's prices, with any money paid on top"), "and how those days are priced");
check(autumn.includes("The weeks after 21 December are usually sunnier than the ones that mirror them, so treat this as a cautious figure."), "after 21 December taken from before it is cautious");
const spring = note({ filledDays: 90, from: "spring" });
check(spring.includes("matching spring weeks") && spring.includes("may be on the high side"), "autumn taken from spring is not called cautious");
check(!spring.includes("cautious"), "nothing cautious about it");
const mixed = note({ filledDays: 30, from: "mixed" });
check(mixed.includes("matching weeks") && mixed.includes("rough figure") && !mixed.includes("cautious"), "a mix is called rough");
checkEq(note({}), "\"On course for\" is the last 365 days, as recorded.", "a full year needs no more words");
const few = note({ filledDays: 3, from: "mixed" });
check(few.includes("Three days with no record are taken from the matching days") && !/cautious|rough/.test(few), "a few gaps are named in days");
check(note({ filledDays: 1, from: "autumn" }).includes("One day with no record is taken from the matching day, "), "one day reads as one");
const older = note({ filledDays: 30, yearEarlierDays: 80, from: "mixed" });
check(older.includes("About 11 weeks with no record, and none for the matching day either, are taken from the same date a year earlier."), "days taken from a year earlier are said");
check(older.includes("About four weeks with no record are taken from the matching weeks"), "beside the mirrored ones");
const onlyOld = note({ yearEarlierDays: 1 });
check(onlyOld.includes("One day with no record, and none for the matching day either, is taken from the same date a year earlier. It counts"), "one day from a year earlier alone");
check(!onlyOld.includes("last 365 days") && !onlyOld.includes("21 December"), "not called all recorded, and no mirrored fill claimed");
// 13 days are counted in days, 14 in weeks and only then given a season.
const thirteen = note({ filledDays: 13, from: "autumn" });
check(thirteen.includes("13 days with no record are taken from the matching days, ") && !/week|autumn|cautious/.test(thirteen), "13 days stay days, with no season");
const fourteen = note({ filledDays: 14, from: "autumn" });
check(fourteen.includes("About two weeks with no record are taken from the matching autumn weeks, ") && fourteen.includes("cautious figure"), "14 days are two weeks");
const alone = note({ filledDays: 1, from: "autumn" });
check(alone.includes(" It counts the solar and the saving") && !alone.includes("Each day"), "one day alone counts as it");
check(note({ filledDays: 2, from: "autumn" }).includes(" Each day counts the solar"), "two days count each");
const none = note({ saved: null, pv: null, uncoveredDays: 85 });
check(none.includes("There is no yearly figure yet") && none.includes("and for about 12 weeks of the year there is no record of either day."), "why there is no figure");
check(note({ saved: null, pv: null, uncoveredDays: 1 }).includes("for one day of the year there is no record of either day."), "one day without");
const card = T.payback(reply);
check(card.includes("matching autumn weeks") && !/best case/.test(card), "the card carries the note, never a best case");
const noYear = T.payback(Object.assign({}, reply, {
  projection: { saved: null, pv: null, filledDays: 40, uncoveredDays: 85, from: "autumn" },
  payback: { cost: 26470, savedSoFar: 800, pct: 3 } }));
check(noYear.includes("There is no yearly figure yet"), "the card says there is none");
check(!noYear.includes("<table") && !noYear.includes("At this pace") && !/null|undefined|NaN/.test(noYear), "and shows no table, date or blank");

// ── no cost set: the payback card points at Settings ──────────────────────
const bare = Object.assign({}, reply, { payback: null, quote: null });
check(T.payback(bare).includes("settings.html"), "without a cost, the card says where to put it");

// ── names in the data are escaped ──────────────────────────────────────────
const evil = Object.assign({}, reply, { periods: { all: period({ eras: [{ name: "<img>", days: 1, first: "2026-01-01", last: "2026-01-01", saved: 1, pv: 1 }] }) } });
for (const s of ["nokit", "tariff", "paid"]) {
  check(!V.page(evil, "all", s, false).includes("<img>"), `a tariff name cannot inject markup (${s})`);
}

// ── the notes read as sentences and name products, not codes ──────────────
const notes = T.notesCard(Object.assign({}, reply, { rates: { fetched: 1763750000, products: { standard: "VAR-22-11-01", export: "OUTGOING-VAR-24-10-26", region: "F" } } }),
                          Object.assign({}, reply.periods.all, { missingDays: 3 }));
check(!/VAR-22-11-01|OUTGOING-VAR/.test(notes), "the notes name Octopus's products, not their codes");
check(/>Three days had records/.test(notes), "a note that starts with a number word starts with a capital");

// ── the battery system's losses are said, and never guessed ──────────────
const lossy = (lossKwh) => Object.assign({ _key: "all" }, period({ lossKwh }));
const nk = T.stepWords("nokit", lossy(306)).text;
check(nk.includes("the electricity the house used, about 5,221 kWh. That leaves out about 306 kWh lost in turning power round for the battery, which you would not have without it."), "the loss is said with its size");
check(nk.includes("measured from your own half-hourly records"), "and that it is measured");
const unk = T.stepWords("nokit", lossy(null)).text;
check(unk.includes("The house's figure includes what the battery system loses, so the saving may be a little high.") && !unk.includes("leaves out"), "a loss not measured is said to be in the figure");
const zero = T.stepWords("nokit", lossy(0)).text;
check(!zero.includes("leaves out") && !zero.includes("may be a little high"), "nothing lost, nothing said");
check(T.stepWords("nokit", lossy(1)).text.includes("That leaves out about 1 kWh lost"), "a small loss is still said");
check(!T.stepWords("nokit", lossy(0.4)).text.includes("leaves out"), "under half a kWh is not");
const n2 = T.notesCard(reply, lossy(306));
check(n2.includes("The loss is measured from your own half-hourly records.") && !/Energy page/.test(n2), "the notes say how it is measured, and send nobody to a figure that no page shows");
check(V.page(Object.assign({}, reply, { periods: { all: period({ lossKwh: 306 }) } }), "all", "nokit", false).includes("about 306 kWh lost in turning power round"), "the card under the sources says it too");

const gap = (n) => T.notesCard(reply, Object.assign({}, period(), { noRecordDays: n }));
check(gap(10).includes("Ten days in this period have no record at all, so they are not counted."), "days with no record are said");
check(gap(1).includes("One day in this period has no record at all, so it is not counted."), "and one reads as one");
check(!gap(0).includes("no record at all"), "none, nothing said");

// ── best and poorest are before grid payments ────────────────────────────
const wk = V.page(reply, "all", "nokit", false);
check(wk.includes("The best day was 30 April, £18.85 saved before any grid payments, with 64 kWh of solar."), "the best day says what it leaves out");
check(wk.includes("The poorest was 15 November, 50p before grid payments, with 5 kWh."), "and so does the poorest");
const lostDay = V.page(Object.assign({}, reply, { periods: { all: period({ worst: { date: "2026-11-15", saved: -1.2, pv: 4.7 } }) } }), "all", "nokit", false);
check(lostDay.includes("cost £1.20 more before grid payments"), "a day that cost more says so");
const paidLater = V.page(Object.assign({}, reply, { periods: { all: period({ extrasList: [
  { date: "2026-12-13", paid: "2026-12-16", kind: "free_hour", gbp: 2.93, kwh: null, counted: true },
  { date: "2026-12-02", paid: "2026-12-02", kind: "free_hour", gbp: 2.23, kwh: null, counted: true }] }) } }), "all", "extras", false);
check(paidLater.includes("Octopus free hour, paid 16 December"), "a credit paid later says when");
check(!paidLater.includes("paid 2 December"), "one paid on the day does not");

// ── an export limit is said, and the figure is then about ────────────────
const lim = V.page(Object.assign({}, reply, { exportLimitKw: 4 }), "all", "solar", false);
check(lim.includes("(Outgoing Octopus), no faster than your 4 kW limit."), "the solar step names the limit");
check(lim.includes("about £1,321 off"), "and its figure is about");
const free = V.page(reply, "all", "solar", false);
check(!free.includes("kW limit") && !free.includes("about £1,321"), "no limit, nothing said");

// ── where the solar went adds up to what was made ───────────────────────
const parts = V.page(Object.assign({}, reply, { periods: { all: period({ lossKwh: 306,
  energy: Object.assign({}, energy, { solar_direct: 2579.7 }) }) } }), "all", "nokit", false);
check(parts.includes("Used straight away <b class=\"num\">2,580 kWh"), "the solar used straight away is as the meters had it");
check(parts.includes("Solar, as it was made <b class=\"num\">2,557 kWh"), "the house's own copy keeps the loss off");
check(parts.includes("so the solar used straight away is a little more there than in the house's figures."), "and the page says why they differ");
const older2 = V.page(reply, "all", "nokit", false);
check(older2.includes("Used straight away <b class=\"num\">2,557 kWh") && !older2.includes("a little more there"), "an older server's reply still draws");

// ── a free hour's refund inside the best or poorest day is said ─────────
const refunded = V.page(Object.assign({}, reply, { periods: { all: period({
  best: { date: "2026-12-13", saved: 7.39, pv: 3.8, ownCredit: 6.14 },
  worst: { date: "2026-12-20", saved: 1.13, pv: 2.0, ownCredit: 0.5 } }) } }), "all", "nokit", false);
check(refunded.includes("The best day was 13 December, £7.39 saved, including £6.14 back for its free hour and before any other grid payments, with 4 kWh of solar."), "the best day says its refund");
check(refunded.includes("The poorest was 20 December, £1.13, including 50p back for its free hour and before other grid payments, with 2 kWh."), "and so does the poorest");

const twoHours = V.page(Object.assign({}, reply, { periods: { all: period({
  best: { date: "2026-12-13", saved: 7.39, pv: 3.8, ownCredit: 6.14 },
  extrasList: ["2026-12-13", "2026-12-13", "2026-12-18"].map(date => ({ date, paid: "2026-12-16", kind: "free_hour", gbp: 3.07, kwh: null, counted: true })) }) } }), "all", "nokit", false);
check(twoHours.includes("including £6.14 back for its free hours and before any other grid payments"), "a day with two free hours says free hours");

// ── nothing paid on top, as on the first days of a year ─────────────────
const newYear = Object.assign({}, reply, { periods: { all: period({ events: 0, credits: 0, extrasList: [],
  steps: { nokit: 2.1, solar: 0, tariff: 0, battery: 0.62, extras: 0, paid: 1.48 } }) } });
const said = step => V.page(newYear, "all", step, false).replace(/<[^>]+>/g, "|");
check(!/[−+]0p|\b0p off|\b0p more/.test(["nokit", "solar", "tariff", "battery", "extras"].map(said).join("")) && /\|0p\|/.test(said("nokit")), "a step that came to nothing has no sign in the drawing");
check(/£2\.10/.test(T.waterfall(newYear.periods.all, "nokit", 300)) && !/£[\d,]+\.\d\d</.test(T.waterfall(period({}), "nokit", 300)), "a few pounds keep their pence on a phone, and thousands do not");
check(said("extras").includes("nothing off") && /Nothing has been paid on top .*\. This step is for money paid for helping the grid/.test(said("extras")) && !said("extras").includes("0p from Axle"), "nothing paid on top is said in words");
check(said("tariff").includes("That on its own made no difference.") && said("battery").includes("The battery took 62p off."), "and so is a tariff that made no difference");

// ── what was paid on top, each part named (F-093) ───────────────────────
const top = (list, events, credits) => T.extraWords({ _key: "all", first: "2026-03-27", last: "2026-11-20", events, credits,
  extrasList: list.map(x => Object.assign({ counted: true, kwh: null }, x)) });
const ev = { kind: "grid_event", gbp: 4, kwh: 4 };
checkEq(top([ev, ev, Object.assign({}, ev, { gbp: 0, kwh: 0 }), { kind: "grid_event", gbp: 1 }, { kind: "top_up", gbp: 20 }, { kind: "top_up", gbp: 6.5 },
  { kind: "free_hour", gbp: 3 }], 35.5, 3),
  "£35.50 from Axle (two paid grid events, £26.50 of monthly top-ups and a credit) and £3.00 back for Octopus free hours, since 27 March.",
  "an event that paid nothing is not a paid one, and the top-ups are named");
checkEq(top([{ kind: "free_hour", gbp: 3 }], 0, 3), "£3.00 back for Octopus free hours, since 27 March.", "a house with no Axle is not told of it");
checkEq(top([], 0, 0), "Nothing paid on top, since 27 March.", "and nothing paid says so");

// ── a week that lost money (F-094) ──────────────────────────────────────
function weekChart(weeks) {
  let made = null;
  const css = { "--text-2": "#555", "--e-solar": "#d80", "--line": "#eee" };
  ctx.DashUI = { chartRender: (_c, config) => { made = config; } };
  ctx.document = { documentElement: {} };
  ctx.getComputedStyle = () => ({ getPropertyValue: n => css[n] || "" });
  V.drawWeeks({}, { weeks });
  return made;
}
const lost = weekChart([{ week: "2026-11-09", days: 7, saved: 20, pv: 40 }, { week: "2026-11-16", days: 7, saved: -4, pv: 10 }]);
const ax = lost.options.scales;
check(ax.y.min < -4 && ax.y2.min < 0, "the axis goes below nought for it");
check(Math.abs(ax.y.min / ax.y.max - ax.y2.min / ax.y2.max) < 1e-9, "and the two noughts stay on one line");
const tip = i => lost.options.plugins.tooltip.callbacks.label({ dataIndex: i, dataset: { label: "Saved" } });
checkEq([tip(0), tip(1)].join("; "), "£20.00 saved; £4.00 more spent", "and its own figure says which way it went");
check(weekChart([{ week: "2026-11-16", days: 7, saved: 4, pv: 10 }]).options.scales.y.min === 0, "a year with no such week starts at nought");
checkEq([40, 0, -5, 0.5].map(T.axisMoney).join(" "), "£40 £0 −£5 50p", "the axis goes in round sums");

// ── why a day is estimated ──────────────────────────────────────────────
const est = (n) => T.notesCard(reply, period({ estimatedDays: n }));
check(est(36).includes("36 days in this period have less than 20 hours of half hours, so") && !est(36).includes("daily totals, so how"), "estimated days are those with too few half hours");
check(est(1).includes("One day in this period has less than 20 hours of half hours, so how much solar the house used as it was made is estimated for it"), "and one reads as one");

// F-083: the settled days are SigenEnergyManager's own sum, not a bill from Octopus.
const settled = T.notesCard(reply, period({}));
check(settled.includes("On the 168 days Octopus has settled, SigenEnergyManager's sum for the settled day is used. It is not Octopus's own statement."), "the settled days say whose sum they are");
check(settled.includes("those days come to £137 in credit against £143 in credit, £6.49 apart") && T.notesCard(reply, period({ billedDays: 1 })).includes("that day comes to"), "with both sums, and one day read as one");
check(!/its own bill|has billed|not billed/.test(fs.readFileSync(path.join(PAGES, "savings-view.js"), "utf8").replace(/^\s*\/\/.*$/gm, "")), "nothing says Octopus's own bill was used");

const np = T.notesCard(reply, period({ unpricedDays: 2 }));
check(np.includes("could not be priced, because no price was on record for them, and are left out of the figures above."), "unpriced days are left out, not counted as nothing");

// ── a step of nothing has no sign, and a note names only what is drawn ──
const fiveSteps = (extra) => Object.assign({ nokit: 10, solar: 4, tariff: 1, battery: 2, extras: 0, paid: 3 }, extra);
const barWords = (s, k, narrow) => new RegExp('data-step="' + k + '"[^>]*aria-label="([^"]*)"').exec(T.waterfall(period({ steps: s }), null, narrow))[1];
for (const narrow of [false, true]) {
  const nought = barWords(fiveSteps(), "extras", narrow);
  check(!/[−+]/.test(nought) && /0p$/.test(nought), "nothing paid on top is 0p with no sign: " + nought);
  check(barWords(fiveSteps({ extras: 0.004, paid: 2.996 }), "extras", narrow) === nought, "and so is less than half a penny");
  check(/−/.test(barWords(fiveSteps({ extras: 0.5, paid: 2.5 }), "extras", narrow)), "a real step keeps its minus");
  check(/\+/.test(barWords(fiveSteps({ tariff: -1, paid: 5 }), "tariff", narrow)), "and a step that costs keeps its plus");
}
const erasHtml = T.erasCard(period({ eras: [{ name: "flux", days: 4, first: "2026-11-01", last: "2026-11-04", saved: 8, pv: 12 }] }));
check(erasHtml.includes('<td data-l="Solar a day">3 kWh</td>') && erasHtml.includes("the solar a day says"),
  "the note names the solar a day, and a phone's rows have it too, under its own name");

done();
