/* Filename:    bill-view.js
 * Description: The words and rows of The whole bill (bill.html): what Octopus
 *              charges for electricity and gas together, less what was sold and
 *              what came back for free hours. Pure, as money-view.js is, whose
 *              figures and dates it uses: replies and a time in, plain words
 *              out, never HTML, and *a word between stars* is bold.
 *
 *                BillView.head(src, now)     { state, title, line, late, gas }
 *                BillView.days(src, now)     today, yesterday and the day before, a row for each charge
 *                BillView.month(src, now)    { title, say, rows, foot }
 *                BillView.last30(src, now)   the chart of settled days, and its sentence
 *                BillView.weeks(src, now)    electricity, week against week
 *                BillView.octopus(src, now)  the bills Octopus has closed, beside this page's own sums
 *                BillView.gasNote(src, now)  how sure the gas is
 *
 *              src = { status, statusAtMs, statusErr, report, bills }
 *              `status` holds the whole `economics` part of SigenEnergyManager's
 *              status, `report` is the plugin's savingsReport (the weeks are in
 *              its `money`), and `bills` SigenEnergyManager's /api/bills, null
 *              where the manager is too old to send it.
 *
 *              A total is always the sum of the rows above it, to the penny. A
 *              charge that is not known has no figure, and neither has its total.
 *              Needs, loaded first: what money-view.js needs, and money-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const { num, cap, joined, and, size, money, whole, kwh, many, lead, day, dates, plus, ymdOf, readDay, MONTHS, DAY, HOUR } = root.MoneyView.tools;
    const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const RATE_DAYS = 7;                    // settled days before "at this rate" means anything
    const LOOKED_MS = 3 * DAY, OLD_BILL_DAYS = 50;
    const GAP_PENCE = 200, GAP_PART = 0.02; // a gap between two sums that is worth a word: over £2 and over 2%
    const pence = gbp => { const v = num(gbp); return v === null ? null : Math.round(v * 100); };
    const wholeHouse = src => ((src.status || {}).economics || {}).whole_house || null;
    const hasGas = src => { const wh = wholeHouse(src); return !!wh && root.MoneyView.hasGas(wh); };
    // The month that the figures are of. In the first minutes of a new one, and all night if the manager is silent, that is the last.
    const monthName = (src, now) => MONTHS[Number(readDay(src, now).slice(5, 7)) - 1];
    const lastSettled = wh => { const s = (wh && wh.series30) || []; return s.length ? s[s.length - 1].date : null; };
    // What came off a bill, as one phrase: "selling and free hours".
    const less = (sold, free) => and([sold ? "selling" : "", free ? "free hours" : ""].filter(Boolean));
    const small = p => (Math.abs(p) < 100 ? Math.abs(p) + "p" : size(p));     // in a sentence: "44p", "£6.10"

    /* One sum beside another: { by, word }. Where both paid the house, the one that paid more is "more". */
    const beside = (x, z) => ({ by: Math.abs(x - z), word: (x < 0 && z < 0 ? x > z : x < z) ? "less" : "more" });
    /* In a table, where nothing else says it: more of a sum that both paid is more to you, and no dearer. */
    const toYou = (x, z) => (x < 0 && z < 0 ? " to you" : "");
    /* Whether Octopus settles this house's days, as far as is known: one with another supplier waits for nothing. */
    function settles(src) {
        const wh = wholeHouse(src) || {}, rep = root.MoneyView.reply(src);
        return !!lastSettled(wh) || (wh.month || {}).days > 0 || pence(wh.balance_gbp) !== null || (!!rep && (rep.money.why !== "no_region" || rep.money.days.some(d => d.settled)));
    }
    const SETTLES = "Octopus settles a day about a day later";

    /* ── the head ──────────────────────────────────────────────────── */
    /* state: waiting, failed, none (nothing is settled) or ok. */
    function head(src, now) {
        const wh = wholeHouse(src), out = { state: "ok", title: "", line: "", late: "" }, err = src.statusErr;
        if (!wh) {
            if (!src.status && (!err || root.MoneyView.pending(err))) return { ...out, state: "waiting", title: "Adding up the bills\u2026" };
            if (!src.status) return { ...out, state: "failed", title: "The bills are not answering.", line: root.EnergyWords.whySentence(err) + " This page keeps asking." };
            return { ...out, state: "none", title: "No bill can be shown.", line: "The energy manager sends none. It may need an update." };
        }
        if (err && now - src.statusAtMs > HOUR) out.late = "These figures are from " + root.HomeView.sinceWords(src.statusAtMs, now) + ".";
        const m = wh.month, name = monthName(src, now), gas = hasGas(src), bal = pence(wh.balance_gbp);
        const account = bal === null ? "" : bal === 0 ? "The Octopus account stands at nothing." : bal > 0 ? `The Octopus account is *${size(bal)}* in credit.` : `The Octopus account owes *${size(bal)}*.`;
        const behind = notSettled(src, now);
        if (!m || !(m.days > 0) || pence(m.bill_gbp) === null) {
            const any = lastSettled(wh);
            return { ...out, state: any ? "ok" : "none", title: any ? `${name} has no settled day yet.` : "Nothing is settled yet.", line: joined([behind || (settles(src) ? SETTLES + "." : "This page adds up the days that Octopus has settled, and there are none."), account]) };
        }
        const sold = pence(m.export_gbp) || 0, free = pence(m.free_gbp) || 0, came = pence(m.bill_gbp) - sold - free;
        out.title = came < 0 ? `${name} has paid you ${size(came)} so far${gas ? ", gas included" : ""}.` : `${name} has come to ${size(came)} so far${gas ? ", electricity and gas" : ""}.`;
        const after = and([sold ? `*${size(sold)}* for what was sold` : "", free ? `${sold ? "" : "*"}${size(free)}${sold ? "" : "*"} for free hours` : ""].filter(Boolean));
        out.line = joined([after ? `That is after ${after}, over ${settledDays(m.days)}.` : `That is over ${settledDays(m.days)}.`, account, behind]);
        return out;
    }
    const settledDays = n => (n === 1 ? "one settled day" : n + " settled days");
    /* Octopus settles a day about a day later. When it has been silent for longer
       than that it is said, and which of the two fuels is waited for. */
    function notSettled(src, now) {
        const last = lastSettled(wholeHouse(src));
        if (!last || last >= plus(ymdOf(now), -2)) return "";
        const rep = root.MoneyView.reply(src), power = rep && rep.money.days.filter(d => d.settled).map(d => d.date).pop();
        return hasGas(src) && power && power > last ? `Gas is settled to ${day(last, now)}, so the days since are guessed.` : `Octopus has settled nothing since ${day(last, now)}.`;
    }

    /* ── day by day ────────────────────────────────────────────────── */
    /* A row has one cell for each day, { text, under, as }: the money, the kWh
       it was for, and for gas that is a copy the day it was copied from. A day
       is called by its date, which is today's only while the reading is. */
    function days(src, now) {
        const wh = wholeHouse(src);
        if (!wh) return null;
        const read = readDay(src, now), today = ymdOf(now), ago = date => Math.round((Date.parse(today) - Date.parse(date)) / DAY);
        const named = date => (ago(date) < 1 ? "Today so far" : ago(date) === 1 ? "Yesterday" : ago(date) < 7 ? WEEKDAY[new Date(date).getUTCDay()] : day(date, now));
        const list = [[wh.today, read], [wh.yesterday, wh.yesterday_date || plus(read, -1)], [wh.day_before, wh.day_before_date || plus(read, -2)]].filter(d => d[0]).map(([c, date]) => ({ name: named(date), c, date }));
        if (!list.length) return null;
        const gas = hasGas(src), free = list.some(d => pence(d.c.free_gbp)), sent = list.reduce((t, d) => t + (num(d.c.export_kwh) || 0), 0);
        // Power that goes out for nothing is no row of £0.00: it is said under the table. A sum that is not known is a row, with a dash.
        const sells = list.some(d => pence(d.c.export_gbp) || (pence(d.c.export_gbp) === null && num(d.c.export_kwh) >= 0.05));
        const rows = [], none = { text: "\u2013", under: "" };
        const add = (key, name, cell, more) => rows.push({ key, name, cells: list.map(d => cell(d.c, d) || none), ...more });
        const line = (gbp, amount, sign) => (gbp === null ? null : { text: money((sign || 1) * gbp), under: num(amount) === null ? "" : kwh(num(amount)) });
        const sums = list.map(({ c }) => {
            const parts = [c.electric_unit_gbp, c.electric_standing_gbp].concat(gas ? [c.gas_unit_gbp, c.gas_standing_gbp] : []).map(pence);
            const bill = c.rate_missing || parts.includes(null) ? null : parts.reduce((t, v) => t + v, 0), back = [pence(c.export_gbp), pence(c.free_gbp) || 0];
            return { bill, back: back[0] === null ? null : back[0] + back[1], came: bill === null || back[0] === null ? null : bill - back[0] - back[1] };
        });
        add("bought", "Electricity bought", c => (c.rate_missing ? { text: "No price", under: num(c.import_kwh) === null ? "" : kwh(num(c.import_kwh)) } : line(pence(c.electric_unit_gbp), c.import_kwh)));
        add("standing", gas ? "Electricity standing charge" : "Standing charge", c => line(pence(c.electric_standing_gbp)));
        if (gas) {
            const from = lastSettled(wh), copy = d => (from && ago(from) > ago(d.date) ? "as " + said(named(from)) : "");
            add("gas", "Gas used", (c, d) => { const x = line(pence(c.gas_unit_gbp), c.gas_kwh); return x && c.gas_estimated ? { ...x, as: copy(d) } : x; });
            add("gasStanding", "Gas standing charge", c => line(pence(c.gas_standing_gbp)));
        }
        add("bill", "The bill", (c, d) => line(sums[list.indexOf(d)].bill), { sum: true });
        if (sells) add("sold", "Sold", c => line(pence(c.export_gbp), c.export_kwh, -1));
        if (free) add("free", "Free hours", c => (pence(c.free_gbp) ? line(pence(c.free_gbp), null, -1) : { text: "", under: "" }));
        if (sells || free) add("came", "Came to", (c, d) => line(sums[list.indexOf(d)].came), { sum: true });

        const foot = [], old = read < today && list[0].c === wh.today, blind = list.filter(d => d.c.rate_missing).map(d => said(d.name));
        if (blind.length) foot.push(`There is no price for ${and(blind)} yet, so the bill cannot be added up.`);
        if (old) foot.push(`${list[0].name} is as it stood at ${root.EnergyWords.at(root.DashUI.serverNow(src.statusAtMs).min)}, when the figures were last read.`);
        const covered = sums.map(s => (s.bill > 0 && s.back !== null ? Math.round(Math.min(1, s.back / s.bill) * 100) : null));
        if ((sells || free) && !covered.includes(null) && covered.some(v => v > 0)) foot.push(covered.every(v => v === 100) ? `${cap(less(sells, free))} covered the whole bill on ${covered.length > 1 ? "each day" : "the day"}.` : `${cap(less(sells, free))} covered ${and(covered.map(v => v + "%"))} of the bill${covered.length > 1 ? (covered.length === 2 ? ", in that order" : ", day by day") : ""}.`);
        if (!sells && sent >= 0.5) foot.push(`${kwh(sent)} went to the grid and nothing is paid for it.`);
        const open = list.filter(d => d.c.provisional), guessed = gas && open.some(d => d.c.gas_estimated);
        if (open.length && settles(src)) foot.push(`${SETTLES}, so ${and(open.map(d => said(d.name)))} can still change.` + (guessed ? " Gas has no live meter: until then it is a copy of the latest settled day." : ""));
        return { heads: ["", ...list.map(d => d.name)], rows, foot };
    }
    const said = name => (name === "Today so far" ? "today" : name === "Yesterday" ? "yesterday" : name);

    /* ── the month ─────────────────────────────────────────────────── */
    function month(src, now) {
        const wh = wholeHouse(src), m = wh && wh.month, name = monthName(src, now);
        if (!m || !(m.days > 0) || pence(m.bill_gbp) === null) return null;
        const bill = pence(m.bill_gbp), sold = pence(m.export_gbp) || 0, free = pence(m.free_gbp) || 0, came = bill - sold - free, rows = [], foot = [];
        const add = (key, label, text, more) => rows.push({ key, name: label, text, ...more });
        const today = readDay(src, now), length = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
        const off = less(sold, free);
        add("bill", off ? "Before " + off : "The bill so far", money(bill));         // more than the whole month may come to, so it says what is not off it
        if (sold) add("sold", "Sold", money(-sold));
        if (free) add("free", "Free hours", money(-free));
        if (sold || free) add("came", came < 0 ? "Paid you so far" : "Come to so far", size(came), { sum: true });
        const gas = root.MoneyView.gasThisMonth(src, now), say = [];
        if ((sold || free) && bill > 0) say.push(`${cap(off)} covered ${came <= 0 ? "all" : Math.round((sold + free) / bill * 100) + "%"} of the bill.`);
        if (m.days >= RATE_DAYS && m.days < length) {
            // What came back for free hours is added once: a month does not have them at a daily rate.
            const rate = Math.round(((bill - sold) / m.days * length - free) / 100);
            say.push(rate < 0 ? `At this rate ${name} will pay you about \u00a3${-rate}.` : `At this rate ${name} will come to about \u00a3${rate}${off ? ` with ${free ? "them" : "that"} taken off` : ""}.`);
        }
        const full = num((wh.self_funded || {}).covered_days);
        if (full > 0) foot.push(`On ${full === 1 ? "one day" : full + " days"} of the ${m.days}, ${less(sold, free) || "selling"} covered the whole bill.`);
        if (gas) foot.push(`About *${size(gas.pence)}* of the bill is gas, with its standing charge${num(m.gas_kwh) > 0 ? ": " + whole(num(m.gas_kwh)) : ""}.`);
        if (free) foot.push("Money counts what comes back for free hours as paid on top, so its cost is before them.");
        return { title: name, short: `${m.days} of ${length} days settled`, say: say.join(" "), rows, foot };
    }

    /* ── the last 30 settled days ──────────────────────────────────── */
    function last30(src, now) {
        const list = ((wholeHouse(src) || {}).series30 || []).filter(d => d.date && num(d.bill) !== null);
        if (list.length < 2) return null;
        const first = list[0].date, to = list[list.length - 1].date, by = new Map(list.map(d => [d.date, d])), days = [];
        for (let d = first; d <= to && days.length < 400; d = plus(d, 1)) days.push(d);
        const col = k => days.map(d => (by.has(d) ? num(by.get(d)[k]) || 0 : null)), sum = k => list.reduce((t, d) => t + (pence(d[k]) || 0), 0);
        const bill = sum("bill"), sold = sum("export"), free = sum("free"), came = bill - sold - free, run = days.length === list.length;
        const back = less(sold, free), part = bill > 0 ? Math.round((sold + free) / bill * 100) : null;
        return { name: `The last ${list.length} ${run ? "days" : "settled days"}`,
                 say: `The bills came to *${size(bill)}*` + (!back || part === null ? "." : came < 0 ? `, and ${back} brought in ${size(came)} more than that.` : `. ${cap(back)} covered ${part}% of that, which left ${size(came)}.`),
                 note: `Settled days, ${day(first, now)} to ${day(to, now)}, standing charges included.` + (run ? "" : ` ${lead(days.length - list.length, "day")} between them ${days.length - list.length === 1 ? "is" : "are"} not settled.`),
                 days, bill: col("bill"), sold: sold ? col("export") : null, free: free ? col("free") : null };
    }

    /* ── electricity, week against week ────────────────────────────── */
    /* rows: [name, these 7, the 7 before, the difference, a year ago]. The
       difference in a charge is a share of it, and in the total it is pounds. */
    function weeks(src, now) {
        const rep = root.MoneyView.reply(src), m = rep && rep.money, a = m && m.seven, before = m && m.sevenBefore, y = m && m.sevenYearAgo;
        if (!a) return null;
        // In its first week a house has its first days, and no "last 7".
        const first = (m.periods.all || {}).days === a.days, few = a.days === 1 ? "day" : a.days + " days", some = a.days === 1 ? "one day" : few;
        const b = before && before.days === 7 && a.days === 7 ? before : null;       // fewer days are not "the 7 before"
        const came = t => t.bill - t.sold - t.free, share = (x, z) => { const d = z ? (x - z) / z : null; return d === null ? "" : Math.abs(d) < 0.005 ? "the same" : `${Math.round(Math.abs(d) * 100)}% ${d < 0 ? "less" : "more"}`; };
        const pounds = (x, z) => (x === z ? "the same" : `${size(beside(x, z).by)} ${beside(x, z).word}`), any = k => [a, b, y].some(t => t && t[k]), rows = [];
        const add = (key, name, f, diff, more) => rows.push({ key, name, cells: [f(a)].concat(b ? [f(b), diff] : []).concat(y ? [f(y)] : []), ...more });
        add("bill", "Electricity bill", t => money(t.bill), b && share(a.bill, b.bill));
        if (any("sold")) add("sold", "Sold", t => money(-t.sold), b && share(a.sold, b.sold));
        if (any("free")) add("free", "Free hours", t => money(-t.free), b && (a.free === b.free ? "the same" : pounds(a.free, b.free)));
        add("came", "Came to", t => money(came(t)), b && pounds(came(a), came(b)) + (came(a) === came(b) ? "" : toYou(came(a), came(b))), { sum: true });
        const foot = ["The electricity bill has its standing charge in it."];
        // Once on a page: with a free hour in the month, its card has said it.
        if ((a.free || (b && b.free)) && !pence(((wholeHouse(src) || {}).month || {}).free_gbp)) foot.push("Money counts free hours as paid on top, so its cost for the same days is before them.");
        if (a.unsettled) foot.push(`${lead(a.unsettled, "day")} of the last 7 ${a.unsettled === 1 ? "is" : "are"} not settled yet, and priced from the house\u2019s own meter.`);
        if (y) foot.push("The same week last year is matched by the day of the week.");
        const say = `Electricity ${came(a) < 0 ? "paid you" : "came to"} *${size(came(a))}* ${first && a.days === 1 ? "on" : "in"} ${a.days === 7 ? "the last 7 days" : first ? `the first ${few}` : `the ${some} on record of the last 7`}`;
        return { say: !b ? say + "." : came(a) < 0 !== came(b) < 0 ? `${say}, and the 7 before ${came(b) < 0 ? "paid you" : "cost"} ${size(came(b))}.` : `${say}, ${came(a) === came(b) ? "the same as" : pounds(came(a), came(b)) + " than"} the 7 before.`,
                 heads: ["", a.days === 7 ? "Last 7 days" : first ? "First " + few : `${many(a.days, "day")} of 7`].concat(b ? ["The 7 before", "Difference"] : []).concat(y ? ["A year ago"] : []), rows, foot };
    }

    /* ── what Octopus billed ───────────────────────────────────────── */
    const KINDS = ["bought", "gas", "sold"], NAMES = { bought: "Electricity bought", gas: "Gas", sold: "Electricity sold" };
    const total = (b, f) => KINDS.reduce((t, k) => { const l = b.lines[k], v = l ? pence(f(l)) : 0; return t === null || v === null ? null : t + (k === "sold" ? -v : v); }, 0);
    const theirs = l => l.gbp, ours = l => (l.ours || {}).gbp;
    const ordinal = n => n + (n > 3 && n < 21 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
    const span = (b, now) => dates(b.from, b.to, now);
    const apart = (mine, real) => (mine === real ? "The two are the same, to the penny." :
        `This page ${mine < 0 && real < 0 ? "has it paying you" : "makes it"} ${small(mine - real)} ${beside(mine, real).word} than Octopus did${Math.abs(mine - real) > Math.max(GAP_PENCE, Math.abs(real) * GAP_PART) ? ", a wider gap than usual" : ""}.`);
    /* null where there is nothing to say: an older manager, or one that has never looked. */
    function octopus(src, now) {
        const r = src.bills, foot = [];
        if (!r || !num(r.read_at) || !Array.isArray(r.bills)) return null;
        const looked = ymdOf(r.read_at * 1000), stale = now - r.read_at * 1000 >= LOOKED_MS ? `Bills last looked for on ${day(looked, now)}.` : "";
        const list = r.bills.filter(b => b.lines && KINDS.some(k => b.lines[k])), b = list[0];
        if (!b) return { say: "Octopus has not closed a bill yet.", heads: [], rows: [], foot: [stale].filter(Boolean), earlier: null };
        const billed = KINDS.filter(k => b.lines[k]), waits = b.waiting || [], full = b.whole === true;
        const real = full ? total(b, theirs) : null, mine = full ? total(b, ours) : null, lost = Math.max(...billed.map(k => num((b.lines[k].ours || {}).missing) || 0));
        const both = full && billed.some(k => pence(ours(b.lines[k])) !== null), rows = [];
        const add = (key, name, one, two, more) => rows.push({ key, name, cells: [one].concat(both ? [two] : []), ...more });
        billed.forEach(k => {
            const l = b.lines[k], s = k === "sold" ? -1 : 1, v = pence(ours(l));
            add(k, NAMES[k] + (num(l.kwh) === null ? "" : ", " + whole(num(l.kwh))), money(s * pence(l.gbp)), v === null ? "\u2013" : money(s * v));
        });
        if (real !== null) add("total", real < 0 ? "Paid to you" : "The bill", size(real), mine === null ? "\u2013" : (mine < 0) === (real < 0) ? size(mine) : money(mine), { sum: true });
        const say = `Octopus\u2019s ${full || !waits.length ? "last bill" : "last bill for " + and(billed.filter(k => k !== "sold").map(k => (k === "gas" ? "gas" : "electricity")).filter((n, i, all) => all.indexOf(n) === i))}, *${span(b, now)}*` + (real === null ? "." : real < 0 ? `, paid you ${size(real)}.` : `, was ${size(real)}.`);
        if (!full && waits.length) foot.push(`The ${and(waits.map(k => (k === "gas" ? "gas" : "electricity " + k)))} for those weeks is not billed yet.`);
        else if (!full) foot.push("The house cannot read all of this bill, so it is not added up.");
        if (mine !== null && real !== null) foot.push(apart(mine, real));
        else if (full && lost > 0) foot.push(`${lead(lost, "of its days", "of its days")} ${lost === 1 ? "is" : "are"} not settled here, so the ${both ? "whole is" : "two are"} not compared.`);
        // The kWh beside a sum invite a price for each, and the daily charge is in the sum too.
        const daily = ["bought", "gas"].filter(k => b.lines[k] && num(b.lines[k].standing_gbp) !== 0);
        if (daily.length) foot.push(daily.length > 1 ? "Electricity bought and gas have their standing charges in them." : `${daily[0] === "gas" ? "The gas" : NAMES.bought} has its standing charge in it.`);
        const back = pence(b.credits_gbp);
        if (back > 0) foot.push(`Octopus also paid back ${size(back)} for free hours in those weeks, which is not in the table.`);
        const from = Number(b.from.slice(8, 10)), to = Number(b.to.slice(8, 10));
        if (from !== 1) foot.push(`Octopus bills from the ${ordinal(from)} to the ${ordinal(to)}, so a bill never matches a calendar month here.`);
        if (Date.parse(ymdOf(now)) - Date.parse(b.to) > OLD_BILL_DAYS * DAY) foot.push(`The newest bill the house can find ended on ${day(b.to, now)}.`);
        if (stale) foot.push(stale);
        const before = list.slice(1).map(x => {
            const one = x.whole === true ? total(x, theirs) : null, two = x.whole === true ? total(x, ours) : null;
            return [span(x, now), one === null ? "Not all billed" : money(one), two === null ? "\u2013" : money(two), one === null || two === null ? "" : one === two ? "the same" : `${small(two - one)} ${beside(two, one).word}${toYou(two, one)}`];
        });
        return { say, heads: ["", "Octopus"].concat(both ? ["This page"] : []), rows, foot,
                 earlier: before.length ? { heads: ["Bill", "Octopus", "This page", "Difference"], rows: before } : null };
    }

    /* ── how sure is the gas? ──────────────────────────────────────── */
    function gasNote(src) {
        const wh = wholeHouse(src);
        if (!wh || !hasGas(src)) return null;
        const about = ["today", "yesterday", "day_before"].some(k => wh[k] && wh[k].gas_estimated_factor);
        return { lines: ["Gas has no live meter, so a day that is not settled takes its gas from the latest settled one." + (settles(src) ? ` ${SETTLES}.` : ""),
            about ? "The meter counts cubic metres and Octopus bills kWh. It turns one into the other by a figure that changes a little each month, and the house uses one set figure, so a gas line is close and can be a little out." : "",
            "A settled day does not change again. Its electricity is priced from Octopus\u2019s own half-hour readings, and what was sold from the house\u2019s own meter."].filter(Boolean) };
    }

    const API = { head, days, month, last30, weeks, octopus, gasNote, tools: { ordinal, apart } };
    root.BillView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
