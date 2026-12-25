/* Filename:    money-view.js
 * Description: The words and rows of Money (money.html): what electricity cost
 *              and how much better off the house is than on Octopus's standard
 *              tariff with no solar and no battery. Pure: the replies go in,
 *              with the time, and plain words come out. No document, no fetch,
 *              no clock of its own, and never HTML: the page escapes what it
 *              draws, and *a word between stars* is bold there.
 *
 *                MoneyView.head(src, now)      { state, title, line, late }
 *                MoneyView.today(src, now)     { say, rows, foot }
 *                MoneyView.steps(src, now, key) the choice, the rows and what each means
 *                MoneyView.since(src, now)     { title, fig, say, pct, rows, foot, link }
 *                MoneyView.prices(src, now)    { lists: [{ name, rows }], foot, link }
 *                MoneyView.months(src, now)    { rows, foot }
 *                MoneyView.days(src, now)      the 30 days: a chart, its sentence and its table
 *                MoneyView.weeks, .table, .tariffs, .source, .notes(src, now)   the closed parts
 *                MoneyView.doors(src, now)     the ways on
 *
 *              src = { status, statusAtMs, statusErr, report, reportAt, reportErr, bills }
 *              `status` is SigenEnergyManager's live status with the plugin's
 *              money_today, `report` the plugin's savingsReport. Its `money` is
 *              in whole pence and every total in it is the sum of its days
 *              (savings_model.py), so nothing is added up again here.
 *              `periods` beside it, in pounds, has the energy and the weeks.
 *
 *              A figure that is not known is never nought: it is said, or its
 *              row is left out. With no standard price there is no "better off"
 *              anywhere, and the page says what electricity cost.
 *              Needs, loaded first: dashboards-ui.js, energy-calc.js,
 *              energy-words.js, home-view.js, energy-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const DAY = 86400000, HOUR = 3600000;
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const TARIFFS = { tracker: "Octopus Tracker", agile: "Agile Octopus", flux: "Octopus Flux", go: "Octopus Go", flexible: "Flexible Octopus", cosy: "Cosy Octopus" };
    const SHORT = { tracker: "Tracker", agile: "Agile", flux: "Flux", go: "Go", flexible: "Flexible", cosy: "Cosy" };
    const PERIODS = [["1m", "30 days"], ["3m", "3 months"], ["ytd", "This year"], ["12m", "12 months"], ["all", "All"]];
    const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
    const WAIT = "Adding it up";
    const NONE = "There is no standard price to compare it with.";

    const ui = () => root.DashUI, words = () => root.EnergyWords, home = () => root.HomeView;
    const num = v => (v === null || v === undefined || v === "" || typeof v === "boolean" || !isFinite(v) ? null : Number(v));
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const joined = list => list.filter(Boolean).join(" ");
    const and = list => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);

    /* ── figures ───────────────────────────────────────────────────── */
    const commas = t => String(t).replace(/^\d+/, w => w.replace(/\B(?=(\d{3})+$)/g, ","));
    /* Pence in a column of sums: always pounds with two places, so that the
       pennies line up. "£1,234.56", "−£0.87". `size`: without its sign. */
    const size = p => "\u00a3" + commas((Math.abs(Math.round(p)) / 100).toFixed(2));
    const money = p => (Math.round(p) < 0 ? "\u2212" : "") + size(p);
    /* In a sentence of its own: whole pounds from £50 up, and "nothing" is left to the caller. */
    const big = p => (Math.abs(p) >= 5000 ? "\u00a3" + commas(Math.round(Math.abs(p) / 100)) : size(p));
    /* A finished sentence: a sum under a pound is said in pence, "42p" and not "\u00a30.42". In a column it keeps its pounds. */
    const prose = text => String(text).replace(/\u00a30\.(\d\d)(?!\d)/g, (all, n) => (Number(n) ? Number(n) + "p" : all));
    const price = p => (p < 0 ? "\u2212" : "") + String(Math.round(Math.abs(p) * 10) / 10) + "p";
    // Rounded first, as Now does (energy-view.js): 2.15.toFixed(1) is "2.1", and the two pages would differ.
    const one = v => (Math.round(v * 10) / 10).toFixed(1);
    const kwh = v => { const a = Math.abs(v); return (a < 99.95 ? one(a) : commas(Math.round(a))) + " kWh"; };
    const whole = v => commas(Math.round(Math.abs(v))) + " kWh";
    const many = (n, one, more) => commas(n) + " " + (n === 1 ? one : more || one + "s");
    /* The same where a sentence begins: "One day is ...", "Three days are ...", "13 days are ...". */
    const lead = (n, one, more) => (COUNT[n] ? cap(COUNT[n]) : commas(n)) + " " + (n === 1 ? one : more || one + "s");
    /* "£93.16 better off", "£4.20 worse off", and nothing is "no better or worse off". */
    const off = (p, say) => (Math.round(p) === 0 ? "no better or worse off" : (say || size)(p) + (p < 0 ? " worse off" : " better off"));
    const costs = p => (p < 0 ? "Paid you " : "Cost ") + size(p);

    /* ── days ──────────────────────────────────────────────────────── */
    const ymdOf = now => ui().serverNow(now).ymd;
    const plus = (ymd, n) => new Date(Date.parse(ymd) + n * DAY).toISOString().slice(0, 10);
    // "23 December", with its year when that is not the house's own.
    const day = (ymd, now) => Number(ymd.slice(8, 10)) + " " + MONTHS[Number(ymd.slice(5, 7)) - 1] + ui().yearTail(Number(ymd.slice(0, 4)), now);
    // "15 June to 19 September", and one date where the two are the same day.
    const dates = (a, b, now) => (a === b ? day(a, now) : `${day(a, now)} to ${day(b, now)}`);
    const monthYear = ymd => MONTHS[Number(ymd.slice(5, 7)) - 1] + " " + ymd.slice(0, 4);
    const clock = min => words().at(min);
    /* The day that a status tells of. A page asks only now and then, so after
       midnight, or while the manager is silent, that is not the day it is. */
    function readDay(src, now) {
        const before = (((src.status || {}).economics || {}).whole_house || {}).yesterday_date;
        return before ? plus(before, 1) : ymdOf(src.statusAtMs > 0 ? src.statusAtMs : now);
    }

    /* ── the reply ─────────────────────────────────────────────────── */
    // A plugin from before 3.113.0 sends no `money`: the page meets it in the minute after an update, and waits.
    const reply = src => (src.report && src.report.money && src.report.money.state !== "failed" ? src.report : null);
    const all = rep => rep.money.periods.all || null;
    const old = (rep, key) => (rep.periods || {})[key] || null;
    const onTop = t => (t ? (t.axle || 0) + (t.free || 0) : 0);
    // What this house has, by the energy on its whole record. Not by its steps: settled pence leave a few of
    // them in the step of a battery that is not there. `sells`: it is paid for what it sends out.
    function has(rep) {
        const t = all(rep), e = (old(rep, "all") || {}).energy;
        return { solar: !!t && ((t.kwh || {}).solar || 0) > 0.5,
                 battery: !!e && ((e.solar_stored || 0) + (e.home_grid_battery || 0) + (e.batt_export || 0)) > 0.5,
                 sells: !!t && t.sold > 0 };
    }
    const without = h => (h.solar && h.battery ? "with no solar or battery" : h.solar ? "with no solar" : h.battery ? "with no battery" : "");
    const kit = h => (h.solar && h.battery ? "the panels and battery" : h.battery ? "the battery" : "the panels");
    function tariffName(key, short) {
        const k = String(key || "").toLowerCase();
        return (short ? SHORT : TARIFFS)[k] || (key ? cap(String(key)) : "Your tariff");
    }
    const tariffsIn = p => ((p && p.eras) || []).map(e => e.name).filter((n, i, l) => l.indexOf(n) === i);

    /* ── the head ──────────────────────────────────────────────────── */
    const WHY_NONE = { no_region: "The battery manager does not say which Octopus region this is, so there is no standard price to compare it with.",
                       no_prices: "Octopus\u2019s price list could not be read, so there is no standard price to compare it with." };
    const pending = e => !!e && ((e.body || {}).pending === true || (e.body || {}).reason === "sigen_pending" || /still adding/i.test(String(e.message || "")));
    // The plugin adds up once an hour, and sends the last sum that came off while a new one fails: an old one is old with no refusal too.
    const late = (src, now) => (src.reportAt && !pending(src.reportErr) && now - src.reportAt > (src.reportErr ? HOUR : 1.5 * HOUR)
        ? "These figures are from " + home().sinceWords(src.reportAt, now) + "." + ((src.report || {}).behind === "empty" ? " The energy manager has sent no records since." : "") : "");
    /* state: waiting, failed, none (no whole day on record yet) or ok. */
    function head(src, now) {
        const rep = reply(src), out = { state: "ok", title: "", line: "", late: "" };
        if (!rep) {
            const own = (src.reportErr || {}).body || {};         // the plugin's own answer that its sum failed, and not silence
            if ((src.report && src.report.money) || own.state === "failed") return { ...out, state: "failed", title: "The figures could not be worked out.", line: "The plugin\u2019s log says why. This page keeps asking." };
            if (!src.reportErr || pending(src.reportErr)) return { ...out, state: "waiting", title: WAIT + "\u2026" };
            return { ...out, state: "failed", title: "Money is not answering.", line: words().whySentence(src.reportErr) + " This page keeps asking." };
        }
        const m = rep.money, t = m.periods["1m"], h = has(rep);
        out.late = late(src, now);
        if (!t) {
            const lost = (m.leftOut || []).length;
            return { ...out, state: "none", title: lost ? "Nothing can be added up yet." : "Nothing to add up until midnight.",
                     line: lost ? "No day on record has figures that add up." : "The first whole day is counted when it is over." };
        }
        const n = t.days === 1 ? "one day" : t.days + " days", cost = t.cost < 0 ? "electricity paid you " + big(t.cost) : "electricity cost " + big(t.cost);
        const unbroken = !t.from || Math.round((Date.parse(t.to) - Date.parse(t.from)) / DAY) + 1 === t.days;           // no day between them was left out
        const until = (t.days === 1 ? `This is ${day(t.to, now)} alone.` : `These are the ${t.days} days ${unbroken ? "" : "on record "}to ${day(t.to, now)}.`) + (t.to < plus(ymdOf(now), -2) ? " No newer day is on record." : "");
        const top = onTop(t), paid = top > 0 ? `You were also paid *${size(top)}*, ${and([t.free ? "for free hours" : "", t.axle ? "for helping the grid" : ""].filter(Boolean))}.` : "";
        if (t.better === null || t.better === undefined) {
            out.title = `${cap(cost)} in ${n}.`;
            out.line = joined([WHY_NONE[m.why] || NONE, paid, until]);
        } else if (!without(h)) {
            out.title = `${cap(cost)} in ${n}, ${t.better ? `${big(t.better)} ${t.better < 0 ? "more" : "less"} than` : "the same as on"} the standard tariff.`;
            out.line = joined([`On Octopus\u2019s standard tariff it would have cost *${size(t.std)}*.`, paid, until]);
        } else {
            out.title = `${cap(off(t.better, big))} in ${n}: ${cost}.`;
            out.line = joined([`On Octopus\u2019s standard tariff, ${without(h)}, it would have cost *${size(t.std)}*.`, paid, until]);
        }
        return out;
    }

    /* ── today ─────────────────────────────────────────────────────── */
    const FAILED = "Today\u2019s saving could not be worked out.";
    /* The figure and its reasons are HomeView.money's, through EnergyView.money:
       Home, Now and this page have one. Only the rows are written here, and they
       come to it: what it cost, less what the battery holds, set against the
       standard tariff, is the first line again. */
    function today(src, now) {
        const m = root.EnergyView.money(src, now), st = home().tools.fresh(src.status, src.statusAtMs, now), t = (st && st.money_today) || null;
        // Where neither has come, the head has said so.
        if (!m || (!src.status && (!src.statusErr || (!reply(src) && src.reportErr && !pending(src.reportErr))))) return null;
        const p = k => (t ? num(t[k]) : null), cost = p("cost"), better = p("better"), rows = [], foot = [];
        const add = (key, name, text, more) => rows.push({ key, name, text, ...more });
        if (!st) return { say: m.why || words().whySentence(src.statusErr), rows, foot };
        const say = better !== null ? (better === 0 ? "No better or worse off so far." : `*${size(better)}* ${better < 0 ? "worse" : "better"} off so far.`)
            : t && t.state === "failed" ? FAILED : m.why.replace(m.owed, "").trim() || WAIT + ".";
        const got = m.bought || {}, gave = m.sold || {}, side = (st.tariff || {}).export_side;
        // The price is the manager's own, as on Now. Whole pence over a tenth of a kWh would come to one that no tariff has.
        const paid = (st.economics || {}).today || {}, each = (pence, k, rate) => (num(rate) !== null && pence ? root.DashCalc.fmtPence(num(rate)) + "p" : k >= 1 ? price(pence / k) : "");
        const at = (pence, k, rate) => (k >= 0.05 && pence !== null ? ` ${kwh(k)}${each(pence, k, rate) ? " at " + each(pence, k, rate) : ""}` : "");
        // While the plugin still adds up its prices, what was bought and sold is known all the same.
        const bought = p("bought") !== null ? p("bought") : got.gbp == null ? null : Math.round(got.gbp * 100), sold = p("sold") !== null ? p("sold") : gave.gbp == null ? null : Math.round(gave.gbp * 100);
        const unpaid = !sold && (gave.kwh || 0) >= 0.05;
        if (bought !== null) add("bought", bought || (got.kwh || 0) >= 0.05 ? "Bought" + at(bought, got.kwh, paid.import_rate_p) : "Nothing bought", money(bought), { colour: "--e-buy" });
        if (p("standing") !== null) add("standing", "Standing charge", money(p("standing")));
        if (sold) add("sold", "Sold" + at(sold, gave.kwh, paid.export_rate_p), money(-sold), { colour: "--e-sell" });
        else if (sold === 0 && side && !unpaid) add("sold", "Nothing sold", money(0), { colour: "--e-sell" });
        if (cost !== null) add("cost", m.costLabel, size(cost), { sum: true });
        const held = p("held"), more = p("heldKwh"), level = held !== null && Math.abs(held) < 1, after = cost - (held || 0);
        if (held !== null && !level) add("held", held > 0 ? "Held in the battery, worth" : "Taken from the battery since midnight", (held > 0 ? "\u2212" : "+") + size(held), { colour: "--e-battery" });
        if (better !== null && held && !level) add("after", after < 0 ? "After that, it paid you" : "After that", size(after), { sum: true });
        if (p("std") !== null) add("std", "On the standard tariff", money(p("std")));
        if (better !== null && p("std") !== null) add("better", ends(better) + " so far", size(better), { sum: true });

        const battery = num((st.battery || {}).soc_pct) !== null || num((st.battery || {}).capacity_kwh) > 0;
        if (battery && level && more !== null) foot.push("The battery holds about what it did at midnight.");
        else if (battery && held !== null && more !== null && Math.abs(more) >= 0.05) foot.push(`The battery holds ${kwh(more)} ${more > 0 ? "more" : "less"} than at midnight.`);
        if (unpaid) foot.push(`${kwh(gave.kwh)} went to the grid and nothing is paid for it.`);
        if (m.partial) foot.push(m.partial);
        if (m.owed) foot.push(m.owed);
        const rep = reply(src), last = rep && rep.money.days[rep.money.days.length - 1];
        if (last && last.date === plus(ymdOf(now), -1)) {
            foot.push(`Yesterday ${last.cost < 0 ? "paid you" : "cost"} ${size(last.cost)}` + (last.better === null ? "." : `, and you were ${off(last.better)}.`));
            const due = home().owed(st, now, { from: last.date, to: last.date });
            if (due) foot.push(due.say.replace("Not in this yet", "Not in yesterday\u2019s yet"));
        }
        const gas = gasThisMonth(src, now);
        if (gas) foot.push(`Gas is not in this. It has come to about *${size(gas.pence)}* so far this month, with its standing charge.`);
        return { say, rows, foot, link: hasGas(((st.economics || {}).whole_house) || {}) ? { href: "bill.html", text: "The whole bill" } : null };
    }
    /* The name of the last row, whose figure is the answer. */
    const ends = better => (better < 0 ? "Worse off" : better > 0 ? "Better off" : "No difference");
    /* What gas has come to this month: the house's bill for it less the
       electricity of the same days, by the days' own rows. The bill holds settled
       days alone and the record yesterday too, so until yesterday is settled the
       open days are taken off. Null where the two do not hold the same days, and
       in a house with no gas. */
    function gasThisMonth(src, now) {
        const wh = ((src.status || {}).economics || {}).whole_house || {}, m = wh.month, rep = reply(src);
        if (!m || !(m.days > 0) || !rep || !hasGas(wh)) return null;
        const mine = rep.money.months[rep.money.months.length - 1], bill = num(m.bill_gbp);
        if (!mine || bill === null || mine.month !== readDay(src, now).slice(0, 7)) return null;
        const open = rep.money.days.filter(d => !d.settled && d.date.slice(0, 7) === mine.month);
        const power = mine.days === m.days ? mine.bill : mine.days - open.length === m.days ? open.reduce((t, d) => t - d.bill, mine.bill) : null;
        if (power === null) return null;
        const pence = Math.round(bill * 100) - power;
        return pence > 0 ? { pence, days: m.days, month: mine.month } : null;
    }
    const hasGas = wh => num((wh.month || {}).gas_kwh) > 0 || ["today", "yesterday", "day_before"].some(k => wh[k] && (num(wh[k].gas_gbp) > 0 || num(wh[k].gas_kwh) > 0));

    /* ── how it adds up ────────────────────────────────────────────── */
    const FULL = { "3m": [89, "in three months"], "12m": [360, "in twelve months"] };      // with fewer days on record it is said by the days
    const span = (key, t, now) => (key === "ytd" ? "so far this year" : key === "all" ? "since " + day(t.from, now) : FULL[key] && t.days >= FULL[key][0] ? FULL[key][1] : `in ${t.days === 1 ? "one day" : t.days + " days"}`);
    // A choice that holds the very days of All is not one.
    function choices(src) {
        const rep = reply(src), p = rep && rep.money.periods;
        return rep ? PERIODS.filter(([k]) => p[k] && (k === "all" || !p.all || p[k].days !== p.all.days)).map(p => ({ key: p[0], name: p[1] })) : [];
    }
    const loss = (p, lead) => (p && p.lossKwh > 0.5 ? `${lead || "That leaves out"} about ${whole(p.lossKwh)} lost as the battery fills and empties, which you would not lose without a battery.` : "");
    /* rows: { key, name, text, sum, words }. A row with words opens to them. */
    function steps(src, now, key) {
        const rep = reply(src);
        if (!rep) return null;
        const list = choices(src), k = list.some(c => c.key === key) ? key : rep.money.periods[key] ? "all" : (list[0] || {}).key, t = rep.money.periods[k];
        if (!t) return null;
        const p = old(rep, k), h = has(rep), rows = [], s = t.steps, top = onTop(t), after = t.cost - top;
        const add = (id, name, text, more) => rows.push({ key: id, name, text, ...more });
        const less = v => (v > 0 ? "\u2212" : v < 0 ? "+" : "") + size(v), when = span(k, t, now);
        const cost = t.cost < 0 ? ["Electricity paid you", size(t.cost)] : ["Electricity cost", money(t.cost)];
        if (t.std === null || t.std === undefined) {
            add("bought", "Bought" + (t.kwh ? " " + whole(t.kwh.bought) : ""), money(t.bill - t.standing));
            add("standing", "Standing charge", money(t.standing));
            if (h.sells) add("sold", "Sold" + (t.kwh ? " " + whole(t.kwh.sold) : ""), money(-t.sold));
        } else {
            add("std", "On the standard tariff", money(t.std), { words: stdWords(t, p, h, when) });
            if (s) {
                const eras = tariffsIn(p), named = eras.length === 1 ? tariffName(eras[0], true) + " prices" : eras.length ? "Your tariffs\u2019 prices" : "Your tariff\u2019s prices";
                if (h.solar) add("solar", "Solar", less(s.solar), { words: solarWords(rep, p, h) });
                const own = s.tariff + (h.solar ? 0 : s.solar) + (h.battery ? 0 : s.battery);       // the odd pence of a step that is not shown
                add("tariff", named, less(own), { words: tariffWords(eras, own) });
                if (h.battery) add("battery", "Battery", less(s.battery), { words: batteryWords(p, s.battery) });
            } else if (without(h)) add("kit", cap(kit(h).replace(/^the /, "")) + " and your tariff", less(t.std - t.cost));
        }
        add("cost", ...cost, { sum: true });
        if (top) {
            add("top", "Paid on top", less(top), { words: topWords(t) });
            add("after", after < 0 ? "After that, it paid you" : "After that", size(after), { sum: true });
        }
        let foot = "";
        if (t.better !== null && t.better !== undefined) {
            add("better", ends(t.better), size(t.better), { sum: true });
            foot = rep.money.stepsWhy === "no_half_hours" ? "The energy manager needs an update to show how the saving is made." : "Press a line to see what it means.";
        }                                   // why there is nothing to compare with stands in the head
        const due = home().owed(src.status, now, { from: t.from, to: t.to });
        return { key: k, choices: list, rows, foot, owed: due ? due.say : "" };
    }
    function stdWords(t, p, h, when) {
        const used = (t.kwh && t.kwh.used) || (p && p.energy && p.energy.home), out = loss(p);
        return joined([`The electricity the house used ${when}, ${out ? "about " : ""}${whole(used || 0)}, every kWh bought at Octopus\u2019s standard price, Flexible Octopus, with its daily standing charge.`,
            out && out + " The loss is measured from your own half hours.", p && p.lossKwh === null && h.battery ? "The house\u2019s figure includes what the battery system loses, so this may be a little high." : ""]);
    }
    function solarWords(rep, p, h) {
        const limit = num(rep.exportLimitKw);
        return joined([`The panels with no battery. Each half hour the house uses what they are making, buys any shortfall at the standard price and ${h.sells ? `sells what is left at the standard export price, Outgoing Octopus${limit === null ? "" : `, no faster than your ${limit} kW limit`}` : "sends out what is left, for which nothing is paid"}.`,
            p && num(p.solarOnlySelfUsePct) !== null ? `On its own that would have covered ${Math.round(p.solarOnlySelfUsePct)}% of what the house used.` : ""]);
    }
    const tariffWords = (eras, v) => `The same energy at the prices you were really on${eras.length ? " (" + and(eras.map(n => tariffName(n))) + ")" : ""} and not the standard ones, standing charges included. ` +
        (v === 0 ? "On its own that made no difference." : v > 0 ? `On its own that was ${size(v)} cheaper.` : `On its own that cost ${size(v)} more.`);
    const batteryWords = (p, v) => joined(["What the meters recorded. The battery keeps daytime sun for the evening and, where prices change through the day, fills up when power is cheap and sells when it is dear.",
        p && p.billedDays ? "A day that Octopus has settled uses the settled figures." : "", v === 0 ? "The battery made no difference." : v > 0 ? `It took ${size(v)} off.` : `It added ${size(v)}.`]);
    const topWords = t => `Money for helping the grid, and what comes back for a free hour. It is not on the tariff: ${and([t.axle ? size(t.axle) + " from Axle" : "", t.free ? size(t.free) + " back from Octopus for free hours" : ""].filter(Boolean))}. Paid on top has every payment.`;

    /* ── since the first day on record ─────────────────────────────── */
    const SETTINGS = { href: "settings.html", text: "Settings" };
    function since(src, now) {
        const rep = reply(src), t = rep && all(rep);
        if (!t || t.better === null || t.better === undefined) return null;
        const m = rep.money, h = has(rep), pb = m.payback, y = m.year || {}, q = rep.quote || {}, rows = [], quoted = num(q.annualSaving) !== null ? Math.round(q.annualSaving * 100) : null;
        const known = num(y.better) !== null && !y.uncoveredDays, add = (key, name, text) => rows.push({ key, name, text });
        const out = { title: "Since " + day(m.first, now), fig: cap(off(t.better, big)), say: "", pct: null, rows, foot: "", link: null };
        if (!without(h)) return { ...out, say: !t.better ? "Your tariff has cost the same as the standard one." : t.better < 0 ? "That is what your tariff has cost over the standard one." : "That is what your tariff has saved against the standard one." };
        const two = /and|panels/.test(kit(h)), itself = two ? "themselves" : "itself";
        if (pb && pb.done) { out.say = `${cap(kit(h))} ${two ? "have" : "has"} paid for ${itself}: ${big(pb.back)} back on ${big(pb.cost)}.`; out.pct = 100; }
        else if (pb) {
            const share = pb.pct < 1 ? "less than 1%" : Math.floor(pb.pct + 1e-9) + "%", cost = `the ${big(pb.cost)} ${kit(h)} cost`;
            out.pct = Math.max(0, Math.min(100, pb.pct));
            out.say = joined([pb.pct < 0 ? `None of ${cost} has come back yet.` : `That is ${share} of ${cost}.`, pb.date ? `At this pace ${two ? "they" : "it"} will have paid for ${itself} around ${monthYear(pb.date)}.` : ""]);
        } else { out.say = "Put what the system cost in Settings, and this says how far it has paid for itself."; out.link = SETTINGS; }
        if (known) add("year", cap(kit(h).replace(/^the /, "")) + ", a year", big(y.better) + (y.better < 0 ? " worse off" : ""));
        if (quoted !== null) add("quote", known ? "The quote promised" : "The quote promised, a year", big(quoted));
        const top = known ? (y.axle || 0) + (y.free || 0) : 0;
        if (top > 0) add("top", "Paid on top, a year", big(top));
        if (known && h.solar && num(y.pv) !== null) add("pv", "Solar a year" + (num(q.annualKwh) !== null ? ", promised " + commas(Math.round(q.annualKwh)) : ""), whole(y.pv));
        if (!known) out.foot = "A year\u2019s figure needs more days.";
        else if (quoted !== null) {
            const by = y.better - quoted;
            out.foot = (Math.abs(by) < 100 ? "Just what the quote promised" : `${big(by)} a year ${by < 0 ? "short of" : "more than"} the quote`) + (top > 0 ? ", before what is paid on top." : ".");
        }
        return out;
    }

    /* ── prices ────────────────────────────────────────────────────── */
    const BAND = { "Off-peak": "Cheap", Standard: "Standard" };
    const minutes = t => { const m = /^(\d{1,2}):(\d\d)/.exec(String(t || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
    /* The stretches of one side's day in the order they come from now, the one in force first. */
    function bands(side, min) {
        const list = [];
        ((side && side.tiers) || []).forEach(t => (t.windows || []).forEach(w => {
            const a = minutes(w.start), b = minutes(w.end), p = num(t.p);
            if (a !== null && b !== null && p !== null) list.push({ a: a % 1440, b: b % 1440, p, name: BAND[t.label] || cap(String(t.label || "")) });
        }));
        const on = w => (w.a < w.b ? min >= w.a && min < w.b : min >= w.a || min < w.b), wait = w => (w.a - min + 1440) % 1440;
        return list.map(w => ({ ...w, on: on(w) })).sort((x, y) => (y.on - x.on) || wait(x) - wait(y));
    }
    const hours = w => (w.on ? `now until ${clock(w.b)}` : `${clock(w.a)} to ${clock(w.b)}`), flat = list => list.length < 2 || list.every(w => w.p === list[0].p);
    function prices(src, now) {
        const st = src.status, live = home().tools.fresh(st, src.statusAtMs, now), tar = st && st.tariff;
        if (!tar) return null;
        const min = ui().serverNow(now).min, buy = bands(tar.import_side, min), sell = bands(tar.export_side, min), lists = [], foot = [];
        const kind = String(tar.product_code || "") + " " + String(tar.name || ""), said = n => (n && !/^unknown$/i.test(n) ? String(n) : "");
        const name = said(tar.name) || String((tar.import_side || {}).name || "").replace(/\s+import\b.*$/i, "");
        // A price that holds for the day is still right an hour after the last reading. One of the moment is not.
        const today = num(tar.today_p), after = num(tar.tomorrow_p), pays = num((tar.export_side || {}).now_p) !== null ? num(tar.export_side.now_p) : live ? num((live.solar || {}).export_rate_p) : null;
        let link = null;
        const same = buy.length === sell.length && buy.every((w, i) => w.a === sell[i].a && w.b === sell[i].b);
        const row = (w, text) => ({ name: `${w.name}, ${hours(w)}`, text, now: w.on });
        if (!flat(buy) && !flat(sell) && same) lists.push({ name: "", rows: buy.map((w, i) => row(w, `${price(w.p)} buy, ${price(sell[i].p)} sell`)) });
        else {
            if (!flat(buy)) lists.push({ name: "Buying", rows: buy.map(w => row(w, price(w.p))) });
            else if (/tracker|silver/i.test(kind) && today !== null) {
                const by = after === null ? 0 : Math.round((after - today) * 10) / 10;
                lists.push({ name: "Buying", rows: [{ name: "Today", text: price(today), now: true }].concat(after === null ? [] : [{ name: "Tomorrow", text: price(after) + (by ? `, ${price(Math.abs(by))} ${by > 0 ? "more" : "less"}` : ", the same") }]) });
                if (after === null) foot.push(min < 17 * 60 ? "Tomorrow\u2019s price comes out this afternoon." : "Tomorrow\u2019s price is not out yet.");
            } else if (/agile/i.test(kind)) {
                if (live && today !== null) lists.push({ name: "Buying", rows: [{ name: "Now", text: price(today), now: true }] });
                foot.push("The price changes every half hour.");
                link = { href: "plan.html", text: "Battery plan" };
            } else if (buy.length || today !== null) lists.push({ name: "", rows: [{ name: "Buying, any time", text: price(buy.length ? buy[0].p : today) }] });
            if (!flat(sell)) lists.push({ name: "Selling", rows: sell.map(w => row(w, price(w.p))) });
            else if (pays > 0 || (sell.length && sell[0].p > 0)) {
                const r = { name: /agile/i.test(String((tar.export_side || {}).name || "")) ? "Selling, now" : "Selling, any time", text: price(sell.length ? sell[0].p : pays) }, last = lists[lists.length - 1];
                if (last && !last.name) last.rows.push(r); else lists.push({ name: "", rows: [r] });
            }
        }
        if (!lists.length && !foot.length) return null;
        const wh = (st.economics || {}).whole_house || {}, standing = num((st.money_today || {}).standing) !== null ? num(st.money_today.standing) : num((wh.today || {}).electric_standing_gbp) !== null ? wh.today.electric_standing_gbp * 100 : null;
        const s = ((src.report || {}).money || {}).standard;
        foot.unshift(joined([name || standing ? (name || "The tariff") + (standing ? `, with a standing charge of ${price(standing)} a day.` : ".") : "", s ? `The standard tariff is ${price(s.unitP)}.` : "", s ? standardMoves(s, now) : ""]));
        return { lists, foot: joined(foot), link };
    }
    /* The standard price moves on the first of a quarter, and with it every
       saving, so for a month the page says so. Of the saving it says nothing
       until a settled day is priced by the new one. */
    function standardMoves(s, now) {
        const today = ymdOf(now), way = (a, b) => (b > a ? "up" : "down");
        if (s.next && s.next.from > today && s.next.from <= plus(today, 21) && price(s.next.unitP) !== price(s.unitP)) return `On ${day(s.next.from, now)} it goes ${way(s.unitP, s.next.unitP)} to ${price(s.next.unitP)}.`;
        if (!s.since || num(s.beforeP) === null || s.since > today || s.since < plus(today, -30) || price(s.beforeP) === price(s.unitP)) return "";
        const to = way(s.beforeP, s.unitP);
        return `It went ${to} on ${day(s.since, now)}, from ${price(s.beforeP)}` + (s.settledSince ? `, so the standard bill is ${to === "up" ? "higher" : "lower"}.` : ".");
    }

    /* ── months ────────────────────────────────────────────────────── */
    const FEW = 4, LIST = 12;
    function months(src, now) {
        const rep = reply(src);
        if (!rep || !rep.money.months.length) return null;
        const m = rep.money, list = m.months.slice().reverse(), shown = list.slice(0, LIST), years = new Set(shown.map(x => x.month.slice(0, 4))).size > 1 || shown[0].month.slice(0, 4) !== ymdOf(now).slice(0, 4);
        const rows = shown.map(x => ({ key: x.month, name: MONTHS[Number(x.month.slice(5, 7)) - 1] + (years ? " " + x.month.slice(0, 4) : ""), part: x.whole ? "" : many(x.days, "day"),
                                       figure: x.better === null || x.better === undefined ? costs(x.cost) : cap(off(x.better)), under: x.better === null || x.better === undefined ? "" : costs(x.cost) }));
        const t = all(rep), foot = [];
        if (list.length > 1 && t) {
            const what = t.better === null || t.better === undefined ? (t.cost < 0 ? "paid you " : "cost ") + size(t.cost) : null;
            const sum = what || (t.better ? "add up to " + size(t.better) + (t.better < 0 ? " worse off" : "") : "come to no difference");
            foot.push(`${list.length > LIST ? `All ${list.length} months` : what ? "Together they" : "The months"} ${sum} since ${day(m.first, now)}.`);
        }
        foot.push(leftOut(rep, now));
        return { rows, few: FEW, foot: joined(foot), more: list.length > LIST };
    }
    /* "26 March and 5 April are left out: their solar was not recorded." */
    function leftOut(rep, now) {
        const lost = rep.missing || [], out = rep.money.leftOut || [], unpriced = out.filter(d => !lost.includes(d));
        const say = (list, why) => (!list.length ? "" : (list.length > 3 ? lead(list.length, "day") : and(list.map(d => day(d, now)))) + (list.length > 1 ? " are" : " is") + " left out: " + why(list.length > 1) + ".");
        return joined([say(out.filter(d => lost.includes(d)), more => (more ? "their" : "its") + " solar was not recorded"), say(unpriced, more => "there is no price for " + (more ? "them" : "it"))]);
    }

    /* ── the thirty days ───────────────────────────────────────────── */
    function days(src, now) {
        const rep = reply(src);
        if (!rep || !rep.money.days.length) return null;
        const m = rep.money, list = m.days, a = m.seven, b = m.sevenBefore, say = [], notes = [], compared = list.some(d => d.std !== null && d.std !== undefined);
        const by = list.reduce((map, d) => { map[d.date] = d; return map; }, {}), first = list[0].date, x = [];
        for (let d = first; d <= list[list.length - 1].date && x.length < 40; d = plus(d, 1)) x.push(d);        // a day that was left out keeps its place, empty
        if (a && a.days === 7) {
            const paid = a.cost < 0, week = `The last 7 days ${paid ? "paid you" : "cost"} *${size(a.cost)}*`;
            say.push(!b || b.days !== 7 ? week + "." : paid !== b.cost < 0 ? `${week}, and the 7 before ${b.cost < 0 ? "paid you" : "cost"} ${size(b.cost)}.`
                : a.cost === b.cost ? week + ", the same as the 7 before." : `${week}, ${size(a.cost - b.cost)} ${Math.abs(a.cost) > Math.abs(b.cost) ? "more" : "less"} than the 7 before.`);
        }
        // In the first week there is none to compare it with. The chart takes its description from here, so it is never empty.
        else if (a) {
            const whole = (all(rep) || {}).days === a.days, n = a.days === 1 ? "day" : a.days + " days";
            say.push(`The ${whole ? "first " + n : n + " on record of the last 7"} ${a.cost < 0 ? "paid you" : "cost"} *${size(a.cost)}*.`);
        }
        // The whole bill takes what came back for free hours off the same days. Here it is paid on top, so that the two do not seem to differ it is said.
        const back = (a && a.free) || 0, then = (a && a.days === 7 && b && b.days === 7 && b.free) || 0;
        if (back && then) say.push(`That leaves out what came back for free hours: ${size(back)} in the last 7 and ${size(then)} in the 7 before.`);
        else if (back || then) say.push(`That leaves out ${size(back || then)} that came back for free hours${then ? " in the 7 before" : a.days === 7 && b && b.days === 7 ? " in the last 7" : ""}.`);
        const top = list.reduce((w, d) => (d.cost > w.cost ? d : w), list[0]);
        if (list.length > 7) say.push(top.cost <= 0 ? `None of the ${list.length} days cost anything.` : `Of the ${list.length} days, the dearest was ${day(top.date, now)}, ${size(top.cost)}` +
            (top.free > 0 ? `, and ${size(top.free)} of that came back for free hours.` : top.waiting ? ", and Octopus still owes for its free hours." : top.axle > 0 ? `, and ${size(top.axle)} was paid on top for helping the grid.` : "."));
        const open = list.filter(d => !d.settled), sold = has(rep);
        if (open.length && open.length < list.length) notes.push(open.length > 3 ? `${lead(open.length, "day")} are not settled yet and may move a little.` : `${and(open.map(d => day(d.date, now)))} ${open.length > 1 ? "are" : "is"} not settled yet and may move a little.`);
        if (sold.battery && list.some((d, i) => i && plus(list[i - 1].date, 1) === d.date && Math.abs(d.cost - list[i - 1].cost) > 150)) notes.push("A day that ends with a fuller battery looks dearer, and the next one cheaper.");
        const val = (d, k) => (by[d] && num(by[d][k]) !== null ? by[d][k] / 100 : null), topped = list.some(d => onTop(d));
        return { say: say.join(" "), note: notes.join(" "), days: x, name: "Each day",
                 cost: x.map(d => val(d, "cost")), std: compared ? x.map(d => val(d, "std")) : null,
                 heads: ["Day"].concat(compared ? ["Standard"] : [], ["Cost"], topped ? ["Paid on top"] : [], compared ? ["Better off"] : []),
                 rows: list.slice().reverse().map(d => [day(d.date, now) + (d.settled ? "" : ", not settled")].concat(compared ? [money(d.std)] : [], [money(d.cost)], topped ? [onTop(d) ? money(-onTop(d)) : d.waiting ? "Not paid yet" : ""] : [], compared ? [money(d.better)] : [])) };
    }

    /* ── the closed parts ──────────────────────────────────────────── */
    /* Pounds from `periods`, whose days are not in whole pence. */
    const fromGbp = v => Math.round(v * 100);
    function ranked(p, d, plain) {
        const n = (p.extrasList || []).filter(x => x.kind === "free_hour" && x.date === d.date).length;
        return d.ownCredit > 0 ? `, ${size(fromGbp(d.ownCredit))} of it back for its free hour${n > 1 ? "s" : ""}` : plain;
    }
    function weeks(src, now) {
        const rep = reply(src), p = rep && old(rep, "all"), list = (p && p.weeks) || [], h = rep && has(rep);
        if (list.filter(w => w.days === 7).length < 1 || list.length < 2) return null;
        const best = p.best, worst = p.worst, figure = d => { const p = fromGbp(d.saved); return p ? off(p) : "the same as on the standard tariff"; }, sun = d => (h.solar ? `, with ${kwh(d.pv)} of solar` : "");
        const two = best && worst && best.date !== worst.date && fromGbp(best.saved) !== fromGbp(worst.saved);       // days that are all alike have no best
        const say = two ? `The best day was ${day(best.date, now)}, *${figure(best)}*${ranked(p, best, "")}${sun(best)}. The poorest was ${day(worst.date, now)}, *${figure(worst)}*${ranked(p, worst, "")}${sun(worst)}. Money for grid events is not in these two.` : "";
        const part = list.filter(w => w.days < 7).map(w => `the week of ${day(w.week, now)} has ${many(w.days, "day")}`);
        return { short: two ? `Best day ${day(best.date, now)}, poorest ${day(worst.date, now)}` : "What each week came to",
                 say, days: list.map(w => w.week), better: list.map(w => w.saved), solar: h.solar ? list.map(w => w.pv) : null,
                 note: joined(["Each bar is a week from its Monday.", h.solar ? "The second picture shows whether the sky was to blame for a poor one." : "", part.length && part.length < 4 ? cap(and(part)) + "." : part.length ? `${lead(part.length, "week")} have fewer than seven days.` : ""]) };
    }
    /* Every month as columns. `year`: which one, where there are more. */
    function table(src, now, year) {
        const rep = reply(src);
        if (!rep || !rep.money.months.length) return null;
        const list = rep.money.months, years = list.map(m => m.month.slice(0, 4)).filter((y, i, l) => l.indexOf(y) === i), at = years.includes(String(year)) ? String(year) : years[years.length - 1];
        const mine = list.filter(m => m.month.startsWith(at)), compared = rep.money.compared, h = has(rep), topped = mine.some(m => onTop(m));
        const sum = mine.reduce((t, m) => { ["days", "std", "bill", "standing", "sold", "cost", "axle", "free", "better"].forEach(k => { t[k] = (t[k] || 0) + (m[k] || 0); }); return t; }, {});
        const row = (name, m) => [name, String(m.days)].concat(compared ? [money(m.std)] : [], [money(m.bill - m.standing), money(m.standing)], h.sells ? [money(-m.sold)] : [], [money(m.cost)],
            topped ? [onTop(m) ? money(-onTop(m)) : money(0)] : [], compared ? [money(m.better), money(Math.round(m.better / m.days))] : [money(Math.round(m.cost / m.days))]);
        return { years: years.length > 1 ? years.slice().reverse() : [], year: at, short: "Bought, " + (h.sells ? "sold" : "cost") + " and standing charges",
                 heads: ["Month", "Days"].concat(compared ? ["Standard"] : [], ["Bought", "Standing"], h.sells ? ["Sold"] : [], ["Cost"], topped ? ["On top"] : [], compared ? ["Better off", "A day"] : ["A day"]),
                 rows: mine.slice().reverse().map(m => row(MONTHS[Number(m.month.slice(5, 7)) - 1], m)).concat(mine.length > 1 ? [row(at, sum)] : []), total: mine.length > 1 };
    }
    function tariffs(src, now) {
        const rep = reply(src), p = rep && old(rep, "all"), list = (p && p.eras) || [];
        if (!list.length) return null;
        const h = has(rep), each = list.map(e => ({ p: fromGbp(e.saved / e.days), on: " on " + tariffName(e.name, true) })), way = [1, -1].find(w => each.every(x => x.p * w > 0));
        // Pounds beside a tariff's name read as what it cost: which way they go is said.
        const closed = way ? `${ends(way)} by ` + each.map((x, i) => size(x.p) + (i ? "" : " a day") + x.on).join(", ") : cap(each.map((x, i) => (x.p && !i ? `${size(x.p)} a day ${x.p < 0 ? "worse" : "better"} off` : off(x.p)) + x.on).join(", "));
        return { short: list.length > 1 && list.length < 4 ? closed : list.length > 1 ? "How each one did" : tariffName(list[0].name) + " all along",
                 heads: ["Tariff", "Days", "Better off", "A day"].concat(h.solar ? ["Solar a day"] : []),
                 rows: list.map(e => [`${tariffName(e.name)}, ${dates(e.first, e.last, now)}`, commas(e.days), money(fromGbp(e.saved)), money(fromGbp(e.saved / e.days))].concat(h.solar ? [kwh(e.pv / e.days)] : [])),
                 note: h.solar && list.length > 1 ? "A summer tariff and a winter one cannot be compared by the pound alone: the solar a day says how much sun each one had to work with." : "" };
    }
    function source(src, now, key) {
        const rep = reply(src), p = rep && (old(rep, key || "all") || old(rep, "all")), e = p && p.energy, h = rep && has(rep);
        // From day totals alone nobody knows what the sun went to, and every part of it would be nought.
        if (!e || !(e.home > 0) || !h.solar || rep.money.stepsWhy === "no_half_hours") return null;
        const own = Math.round(num(p.selfSufficiencyPct) || 0), stored = Math.max(0, e.home_solar - e.direct), went = e.solar_direct === undefined ? e.direct : e.solar_direct;
        const part = (name, v, colour) => ({ name, text: whole(v), v, colour }), when = "since " + day(rep.money.first, now);
        // Each part rounded by itself may come to one kWh more or less than the total beside it. So all are rounded
        // down, and what is then missing goes to those that lost most by it. A real gap is left to be seen.
        const real = (list, sum) => {
            const l = list.filter(x => x.v >= 0.5), odd = Math.round(sum) - l.reduce((t, x) => t + Math.floor(x.v), 0);
            const up = l.slice().sort((x, y) => y.v % 1 - x.v % 1).slice(0, odd);
            return odd < 0 || odd > l.length ? l : l.map(x => ({ ...x, text: whole(Math.floor(x.v) + (up.includes(x) ? 1 : 0)) }));
        };
        return { short: `${own}% from the panels ${when}`, say: `*${own}%* of the electricity the house used ${when} came from its own panels, straight away${h.battery ? " or through the battery" : ""}.` +
                     (h.battery && num(p.solarOnlySelfUsePct) !== null ? ` With no battery it would have been about ${Math.round(p.solarOnlySelfUsePct)}%.` : ""),
                 bars: [{ name: "Where the house\u2019s electricity came from", total: whole(e.home) + " used", parts: real([part("Solar, as it was made", e.direct, "--e-solar"), part("Solar, through the battery", stored, "--e-battery"),
                             part("Grid, through the battery", e.home_grid_battery, "--bat-in"), part("Grid, as it was used", e.home_grid_direct, "--e-buy")], e.home) },
                        { name: "Where the solar went", total: whole(e.pv) + " made", parts: real([part("Used straight away", went, "--e-home"), part("Stored in the battery", e.solar_stored, "--e-battery"), part(h.sells ? "Sold" : "Sent to the grid", e.solar_exported, "--e-sell")], e.pv) }],
                 note: joined([e.batt_export > 1 ? `The battery also ${h.sells ? "sold" : "sent out"} ${whole(e.batt_export)} that it had stored.` : "", loss(p, "The house\u2019s figure leaves out"),
                     loss(p) && went - e.direct >= 0.5 ? "Where the solar went is as the meters had it, so the solar used straight away is a little more there than in the house\u2019s figures." : ""]) };
    }

    /* How the year is made up, by the fill that was used. */
    function yearNote(y) {
        const n = v => (v < 14 ? (COUNT[v] || v) + (v === 1 ? " day" : " days") : "about " + many(Math.round(v / 7), "week")), mirror = "the same distance the other side of 21 December";
        if (!y || (y.better === undefined && !y.uncoveredDays)) return "";
        if (y.uncoveredDays) return `There is no yearly figure yet. A day with no record is filled from the day ${mirror}, and for ${n(y.uncoveredDays)} of the year there is no record of either day.`;
        const filled = y.filledDays || 0, earlier = y.yearEarlierDays || 0;
        if (!filled && !earlier) return "A year\u2019s figure is the last 365 days, as recorded.";
        const season = filled >= 14 && /^(autumn|spring)$/.test(y.from) ? y.from + " " : "";
        return joined(["A year\u2019s figure is a full year, day by day.",
            filled ? `${cap(n(filled))} with no record ${filled === 1 ? "is" : "are"} taken from the matching ${season}${filled < 14 ? (filled === 1 ? "day" : "days") : "weeks"}, ${mirror}, when the sun is as high.` : "",
            earlier ? `${cap(n(earlier))} with no record, and none for the matching day either, ${earlier === 1 ? "is" : "are"} taken from the same date a year earlier.` : "",
            `${filled + earlier === 1 ? "It counts" : "Each counts"} the solar and the saving of the day it comes from, at that day\u2019s prices.`,
            filled < 14 ? "" : y.from === "autumn" ? "The weeks after 21 December are usually sunnier than the ones that mirror them, so this is a cautious figure." :
                y.from === "spring" ? "Spring is usually sunnier than autumn, so this figure may be on the high side." : "This is a rough figure."]);
    }
    /* How far this page's own sums are from Octopus's last bills, by the bills
       themselves. Only bills that are whole, with every line on both sides. */
    function billGap(src) {
        const list = (((src.bills || {}).bills) || []).filter(b => b.whole === true && b.lines && ["bought", "sold"].some(k => b.lines[k])), part = b => ["bought", "sold"].map(k => b.lines[k]).filter(Boolean);
        const fit = list.filter(b => part(b).every(l => num(l.gbp) !== null && num((l.ours || {}).gbp) !== null));
        if (!fit.length) return null;
        const net = f => fit.reduce((t, b) => t + (b.lines.bought ? Math.round(f(b.lines.bought) * 100) : 0) - (b.lines.sold ? Math.round(f(b.lines.sold) * 100) : 0), 0);
        const real = net(l => l.gbp);
        return { bills: fit.length, pence: net(l => l.ours.gbp) - real, paid: real < 0 };
    }
    function notes(src, now) {
        const rep = reply(src);
        if (!rep) return null;
        const m = rep.money, t = all(rep), p = old(rep, "all"), h = has(rep), q = rep.quote || {}, out = [], add = s => { if (s) out.push(s); }, halves = m.stepsWhy !== "no_half_hours";
        if (!t) return null;
        if (m.compared) add(`The standard tariff is Flexible Octopus, the price Octopus puts a house on when it has chosen no other. Everything here is compared with what the house would have paid on it${without(h) ? ", " + without(h) : ""}, its standing charge included.`);
        const paid = p && num(p.pricePaidP), alone = p && num(p.priceNoKitP);
        if (paid !== null && paid !== undefined && alone) add(paid < 0 ? `Since ${day(m.first, now)} each kWh the house used has earned ${price(-paid)}, where the standard tariff would have charged ${price(alone)}.` : `Since ${day(m.first, now)} each kWh the house used has cost ${price(paid)}, against ${price(alone)} on the standard tariff.`);
        add((m.first === m.last ? `There is one day on record, ${day(m.first, now)}.` : `Records run from ${dates(m.first, m.last, now)}.`) + (rep.daysBeforeRecords ? ` The system started ${many(rep.daysBeforeRecords, "day")} before that, which ${rep.daysBeforeRecords === 1 ? "is" : "are"} not counted.` : ""));
        add(leftOut(rep, now));
        if (t.gaps > (m.leftOut || []).length) { const n = t.gaps - m.leftOut.length; add(`${lead(n, "day")} ${n === 1 ? "has" : "have"} no record at all, so ${n === 1 ? "it is" : "they are"} not counted.`); }
        if (!halves) add("The energy manager sends no half hours, so each day is reckoned from its own totals, and what the panels and the battery did apart is not known.");
        else if (t.estimated) add(`${lead(t.estimated, "day")} ${t.estimated === 1 ? "has" : "have"} less than 20 hours of half hours, so how much of the sun the house used as it was made is estimated for ${t.estimated === 1 ? "it" : "them"} from the nearest month that has enough.`);
        add(yearNote(m.year));
        const pb = m.payback, quoted = num(q.paybackYears);
        if (pb && !pb.done && num(pb.years) !== null) add(quoted !== null ? `The quote said ${quoted} years to pay for itself, and this pace makes it ${pb.years}. Money paid on top is not in that pace.` : `At this pace it takes ${pb.years} years to pay for itself. Money paid on top is not in that pace.`);
        if (t.unsettled < t.days) {
            const c = halves && p && p.billCheck, net = v => (v < 0 ? size(v * 100) + " in credit" : size(v * 100));
            add("A day that Octopus has settled uses the settled figures" + (!t.unsettled ? "." : `. ${lead(t.unsettled, "day")} here ${t.unsettled === 1 ? "has" : "have"} none, and ${t.unsettled === 1 ? "that one is" : "those are"} priced from the house\u2019s own meter.`) +
                (c ? ` By that meter the settled days come to ${net(c.model)} and not ${net(c.octopus)}, ${size((c.model - c.octopus) * 100)} apart: that is how far to trust the others.` : ""));
            if (h.sells) add("What was sold is counted by the house\u2019s own meter, at Octopus\u2019s price. Where that meter reads a little more than Octopus\u2019s own, electricity comes out a little cheaper here than it was.");
        }
        const gap = billGap(src);
        const over = gap && `Over Octopus\u2019s last ${gap.bills === 1 ? "bill" : many(gap.bills, "bill")} this page `;
        if (gap && gap.paid && gap.pence) add(`${over}had electricity paying you ${size(gap.pence)} ${gap.pence < 0 ? "more" : "less"} than Octopus did.`);
        else if (gap) add(`${over}came to ${gap.pence ? size(gap.pence) + (gap.pence < 0 ? " less" : " more") + " than Octopus charged for electricity." : "what Octopus charged for electricity, to the penny."}`);
        if (halves) add("Each day\u2019s half hours are scaled to that day\u2019s own totals, so a gap in them loses nothing.");
        if (h.battery && p) add(p.lossKwh === null ? "The house\u2019s figure includes what the battery system loses, so the saving may be a little high." : loss(p) && loss(p, "The house\u2019s use leaves out") + " The loss is measured from your own half hours.");
        add("Gas, battery wear and OctoPoints are not counted.");
        const r = rep.rates || {};
        if (r.fetched) {
            const at = ymdOf(r.fetched * 1000);
            add(`Standard prices are the ones Octopus publishes for Flexible Octopus and Outgoing Octopus${(r.products || {}).region ? " in region " + r.products.region : ""}, read on ${day(at, now)}${r.stale ? ". That is the last copy, because Octopus could not be reached since" : ""}.`);
        }
        return { short: "What is measured and what is estimated", lines: out };
    }

    /* ── the ways on ───────────────────────────────────────────────── */
    function doors(src, now) {
        const st = src.status, wh = ((st || {}).economics || {}).whole_house || {}, m = wh.month, rep = reply(src), out = [], gas = hasGas(wh);
        const net = m && m.days > 0 && num(m.net_gbp) !== null ? -Math.round(m.net_gbp * 100) : null, mon = MONTHS[Number(readDay(src, now).slice(5, 7)) - 1];
        out.push({ href: "bill.html", name: gas ? "The whole bill" : "The bill", say: net === null ? "What Octopus charges" + (gas ? ", gas included" : "") : `${mon} ${net < 0 ? "has paid you" : "has come to"} ${size(net)}${gas ? ", gas included" : ""}` });
        const t = rep && all(rep), top = t ? onTop(t) : 0, oct = (st || {}).octopus_sessions, told = root.EnergyView.doors(src, now).find(d => d.key === "sessions");
        if (top > 0 || told) out.push({ href: "sessions.html", name: "Paid on top", tone: told && told.tone, say: told && told.tone ? told.say : top > 0 ? `${big(top)} since ${day(rep.money.first, now)}.${booked(oct, now)}` : told.say });
        out.push({ href: "plugs.html", name: "Plugs", say: "What each one costs to run" });
        return out.map(d => ({ tone: "", ...d, say: d.say.replace(/\.$/, "") }));
    }
    /* What of it is booked and still to come: " Two free hours tomorrow". */
    function booked(oct, now) {
        const list = root.DashCalc.savingSessions(oct || null, now, 8 * DAY).filter(s => s.joined && !s.live), first = list[0];
        if (!first) return "";
        const at = ymdOf(first.startMs), mine = list.filter(s => s.isHappyHour === first.isHappyHour && ymdOf(s.startMs) === at), hours = Math.max(1, Math.round(mine.reduce((t, s) => t + s.endMs - s.startMs, 0) / HOUR));
        const n = Math.round((Date.parse(at) - Date.parse(ymdOf(now))) / DAY), when = ["today", "tomorrow"][n] || "on " + (n < 7 ? new Date(at).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }) : day(at, now));
        return " " + (first.isHappyHour ? (hours === 1 ? "A free hour" : cap(COUNT[hours] || String(hours)) + " free hours") : "A Saving Session") + " " + when;
    }

    const API = { head, today, choices, steps, since, prices, months, days, weeks, table, tariffs, source, notes, doors, gasThisMonth, hasGas, reply, pending,
                  tools: { num, cap, joined, and, size, money, big, prose, price, kwh, whole, many, lead, day, dates, plus, ymdOf, readDay, MONTHS, DAY, HOUR } };
    root.MoneyView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
