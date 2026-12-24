/* Filename:    sessions-view.js
 * Description: The words of Paid on top (sessions.html): Octopus's Saving
 *              Sessions and free hours, and Axle's grid events. What is booked
 *              or coming, what there is to collect, and every payment there has
 *              been. Pure: the replies go in, with the time, and plain words
 *              come out. No document, no fetch, no clock of its own, and never
 *              HTML: the page escapes what it draws.
 *
 *                SessionsView.answer(oct, now, more)        { title, late, line, total }; total: the line has what it all came to
 *                SessionsView.coming(oct, plan, now, more)  what is booked or on, soonest first
 *                SessionsView.quiet(oct, now, more)         what is said when no grid event is among them
 *                SessionsView.have(oct, now, more)          what there is to collect, and what is owed
 *                SessionsView.list(oct, now, more)          every payment and session that is over, newest first
 *                SessionsView.sum(oct, now, more, kind)     what those came to, in all or of one kind; with more.told, what the total is made of
 *                SessionsView.adds(now, more)               why Axle's own total is another figure
 *                SessionsView.known(oct, more)              whether this house has any of it
 *                SessionsView.past, .worth                  Octopus's part of the list and what it came to
 *
 *              `oct` is SigenEnergyManager's octopus_sessions, `plan` its plan
 *              for the battery (or null), `now` in ms. `more`, each part of it
 *              left out where it is not known:
 *                was      "9:12am" when the reading is old: then nothing is said as if it were so now
 *                ledger   SigenEnergyManager's /api/vpp: what Axle has settled, and its balance
 *                vpp      the status's own vpp: the next grid event, and whether its feed answers
 *                told     the line at the top has the total, so that it is not said again
 *                paid     the plugin's savingsReport, which has every payment and counts them.
 *                         `extras` of it, or before 3.113.0 periods.all.extrasList, without the hours
 *                unheard  true when the last request for Axle's part failed
 *
 *              A payment that is not known is never nothing: Axle settles an
 *              event some days after it, and until then it has no figure. Nor is
 *              a reply that did not come, or a ledger that could not be read.
 *
 *              What a session means, its result and what Octopus owes are
 *              DashCalc's (savingSessions, sessionHistoryRows, octopusSummary,
 *              freeHourCreditLines). Every time is by the house's clock.
 *              Needs, loaded first: dashboards-ui.js, energy-calc.js,
 *              energy-words.js, plan-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.2
 */
(function (root) {
    "use strict";

    const calc = () => root.DashCalc, words = () => root.EnergyWords, ui = () => root.DashUI;
    const MIN = 60000, DAY = 86400000;
    const AHEAD_MS = 8 * DAY;                   // as far as SigenEnergyManager lists them
    const LEAST_KWH = 0.1;                      // less than this is not said to be bought or sold
    const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];

    const num = v => calc().num(v);
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const count = n => COUNT[n] || String(n);
    const many = (n, thing) => `${n} ${thing}${n === 1 ? "" : "s"}`;
    const joined = list => list.filter(Boolean).join(" ");
    /* About so much: one figure after the point under 10, none from there up. */
    const about = v => (v < 9.95 ? calc().kwhWords(v) : Math.round(v) + " kWh");
    const pays = p => (p >= 1 ? p.toFixed(0) : p.toFixed(1)) + "p";
    /* Pence as money, with a true minus: "£3.81", "4p", "\u2212£1.20". */
    const money = p => (Math.round(p) < 0 ? "\u2212" : "") + calc().penceWords(Math.abs(p));
    const toPence = gbp => Math.round(num(gbp) * 100);
    const and = list => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);

    /* ── days and times ────────────────────────────────────────────── */
    const clock = ms => words().at(ui().serverNow(ms).min);
    const ymd = ms => ui().serverNow(ms).ymd;
    const daysTo = (ms, now) => Math.round((Date.parse(ymd(ms)) - Date.parse(ymd(now))) / DAY);
    const date = (ms, now, how) => ui().houseDate(ms).toLocaleDateString("en-GB", how) + ui().yearTail(Number(ymd(ms).slice(0, 4)), now);
    /* "today", "tomorrow", "on Saturday", and from six days away "on 3 January". */
    function day(ms, now) {
        const n = daysTo(ms, now);
        if (Math.abs(n) < 2) return ["yesterday", "today", "tomorrow"][n + 1];
        return "on " + (Math.abs(n) < 6 ? ui().houseDate(ms).toLocaleDateString("en-GB", { weekday: "long" })
                                        : date(ms, now, { day: "numeric", month: "long" }));
    }
    /* The same beside a time, where a column is narrow: "Tomorrow", "Saturday", "Fri 1 Jan". */
    const dayShort = (ms, now) => cap(Math.abs(daysTo(ms, now)) < 6 ? day(ms, now).replace(/^on /, "")
                                                                   : date(ms, now, { weekday: "short", day: "numeric", month: "short" }).replace(",", ""));
    /* "Sat 5 Dec, 7:30pm to 8:30pm"; without an end, or with no hours at all, the day. */
    const when = (start, end, now) => date(start, now, { weekday: "short", day: "numeric", month: "short" }).replace(",", "") + (isFinite(end) ? `, ${clock(start)} to ${clock(end)}` : "");
    const noon = iso => ui().serverTime(iso + " 12:00");
    const longDay = (iso, now) => date(noon(iso), now, { day: "numeric", month: "long" });

    /* ── what is coming, and what is on ────────────────────────────── */
    /* DashCalc's list. `full`: a Saving Session that nobody has joined and that has
       no places left. Of an old reading nothing is said to be on. */
    const sessions = (oct, now, more) => calc().savingSessions(oct, now, AHEAD_MS)
        .map(x => Object.assign({}, x, { live: x.live && !more.was, full: x.needsAttention && !x.live && !x.canJoin }))
        .concat(gridEvent(more, now)).sort((a, b) => a.startMs - b.startMs);
    /* Axle's next grid event, as one of the list: [] when none is announced, or it is over. */
    function gridEvent(more, now) {
        const e = (more.vpp ? more.vpp.next_event : (more.ledger || {}).next_event) || {}, start = Date.parse(e.start_utc), end = Date.parse(e.end_utc);
        return isFinite(start) && end > now ? [{ isGrid: true, startMs: start, endMs: end, hours: 1, live: start <= now && !more.was, takes: /^import/i.test(e.import_export || "") }] : [];
    }
    /* Axle's figures: the ledger's, or while that has none the few that the status has. */
    function figures(more) {
        const l = (more || {}).ledger || {}, e = ((more || {}).vpp || {}).earnings || {};
        return num(l.lifetime_gbp) != null || num(l.available_gbp) != null || l.load_error ? l : Object.assign({}, l, e, { axle_age_days: e.age_days });
    }
    /* Whether there is an Axle account: one that has paid or said nothing yet has no figure at all.
       One request that failed, or a ledger that cannot be read, does not take it away. */
    function hasAxle(more) {
        more = more || {};
        const l = more.ledger || {};
        return num(l.lifetime_gbp) != null || !!(l.events || []).length || !!l.load_error || calc().paidFrom(null, more.vpp).axle || !!gridEvent(more, 0).length || fromAxle(more).length > 0;
    }
    /* A feed that was not read has no event to show either, and that is no answer. */
    const deaf = more => !!(more.vpp && more.vpp.api_status && more.vpp.api_status !== "OK");
    const kind = x => (x.isGrid ? "grid" : x.isHappyHour ? "free" : x.isTurnDown ? "down" : String(x.direction));
    function noun(x) {
        if (x.isGrid) return "a grid event";
        if (x.isHappyHour) return x.hours > 1 ? count(x.hours) + " free hours" : "a free hour";
        return x.isTurnDown ? "a Saving Session" : x.direction === "TURN_UP" ? "a Power Up" : x.direction ? `a session called "${x.direction}"` : "a session";
    }
    /* "8am tomorrow", "1pm to 3pm on Sunday"; no day where the one before it is on the same. */
    function at(x, now, before) {
        const same = before && ymd(before.startMs) === ymd(x.startMs);
        return clock(x.startMs) + (x.hours > 1 ? " to " + clock(x.endMs) : "") + (same ? "" : " " + day(x.startMs, now));
    }
    /* "a free hour is booked for 8am tomorrow", and after one of its own kind
       "another for 3pm", or with `whole` "another is booked for 3pm". */
    function clause(x, now, was, before, whole) {
        const lots = x.hours > 1, again = before && kind(before) === kind(x);
        return joined([again ? (lots ? count(x.hours) + " more" : "another") : noun(x),
                       again && !whole ? "" : `${was ? (lots ? "were" : "was") : lots ? "are" : "is"} ${x.isHappyHour ? "booked" : "coming"}`,
                       x.isHappyHour ? "for" : "at", at(x, now, before)]);
    }
    /* The first two by name, and how many come after them. */
    function booked(list, now, was) {
        const more = list.length - 2, two = list.slice(0, 2).map((x, i, l) => clause(x, now, was, l[i - 1]));
        return more > 0 ? `${two.join(", ")}, and ${count(more)} more after that` : two.join(", and ");
    }
    /* "a Saving Session at 5pm tomorrow is not joined yet" */
    const unjoined = (x, now, was) => `a Saving Session at ${at(x, now)} ${was ? "was" : "is"} not joined yet`;

    const hasOctopus = oct => calc().paidFrom(oct).octopus;
    const known = (oct, more) => hasOctopus(oct) || hasAxle(more);

    /* Said of a house where nothing at all is to come. */
    function nothing(oct, more) {
        const axle = hasAxle(more), told = axle && more.vpp && !deaf(more);
        if (!hasOctopus(oct)) return told ? `no grid event ${more.was ? "was" : "is"} announced` : `whether a grid event ${more.was ? "was" : "is"} coming is not known`;
        if (more.was) return "nothing more was booked";
        return "nothing is booked" + (told ? ", and no grid event is announced" : "");
    }

    function answer(oct, now, more) {
        more = more || {};
        const was = more.was || "", say = s => (was ? `At ${was} ${s}.` : cap(s) + ".");
        const silent = was ? "Nothing has come from the house since. This page keeps asking." : "";
        if (!known(oct, more) && more.unheard) {
            return { title: "Whether anything is paid on top here is not known at the moment.", late: "",
                     line: silent || "SigenEnergyManager did not say what there is from Axle. This page keeps asking." };
        }
        if (!known(oct, more)) {
            return { title: "Nothing is paid on top here.", late: "",
                     line: silent || "Octopus has reported no sessions to SigenEnergyManager and Axle no grid events. It needs version 5.116 or later, and an account that has joined one of the two." };
        }
        const list = sessions(oct, now, more), told = [];
        const onNow = list.filter(x => x.live), on = onNow[0], ask = list.find(x => x.canJoin), rest = list.filter(x => x !== ask && !x.full && !x.live);
        let next = rest.length > 0;                                           // what comes after is still to be said
        if (onNow.length > 1) {
            told.push(together(onNow));
        } else if (on) {
            const lots = on.hours > 1;
            told.push(`${lots ? "free hours" : noun(on)} ${lots ? "are" : "is"} on until ${clock(on.endMs)}`
                + (on.needsAttention ? ", and the house has not joined it" : !ask && next ? ", and " + clause(rest[0], now, "", on, true) : ""));
            if (!on.needsAttention && !ask) next = false;
        }
        if (ask) told.push(unjoined(ask, now, was));
        if (next) told.push(booked(rest, now, was));
        if (!told.length) told.push(nothing(oct, more));
        const late = [lateWords(oct), hasAxle(more) && deaf(more) ? words().FEED_UNREAD : ""].filter(Boolean).join(" "), all = total(more, now);
        const came = all ? `${money(all.pence)} paid on top since ${all.since}${all.month > 0 ? `, ${money(all.month)} of it this month` : ""}${lacking(more) ? ", without what Axle has paid" : ""}.` : "";
        // The hours left to book and the points are in To collect, one card down, and are not said here as well.
        const facts = [...told.slice(1).map(s => cap(s) + "."), list.length ? "" : lastWords(oct, now, more), came].filter(Boolean).slice(0, late ? 2 : 3);
        return { title: say(told[0]), late: silent ? "" : late, line: silent || facts.join(" "), total: !silent && !!came && facts.includes(came) };
    }

    /* Two or more that are on at once: "a Saving Session and a grid event are on until 6pm",
       or each with its own end. */
    function together(list) {
        const name = x => (x.hours > 1 ? "free hours" : noun(x)) + (x.needsAttention ? " that is not joined" : ""), verb = x => (x.hours > 1 ? "are" : "is");
        if (list.every(x => x.endMs === list[0].endMs)) return `${and(list.map(name))} are on until ${clock(list[0].endMs)}`;
        return `${name(list[0])} ${verb(list[0])} on until ${clock(list[0].endMs)}, and ` + and(list.slice(1).map(x => `${name(x)} until ${clock(x.endMs)}`));
    }

    /* ── what the house will do ────────────────────────────────────── */
    /* What the plan for the battery has between two times, or null where it
       does not reach that far, is out of date, or there is none. */
    function planned(plan, from, to, now) {
        if (!plan || root.PlanView.verdict(plan, now).state !== "ok") return null;
        const out = { bought: 0, sold: 0, first: null, last: null };
        let covered = 0;
        (plan.slots || []).forEach(s => {
            const a = Date.parse(s.start), b = Date.parse(s.end), over = Math.min(b, to) - Math.max(a, from);
            if (!(over > 0)) return;
            const lo = num(s.socStartPct), hi = num(s.socEndPct), level = t => (lo == null || hi == null ? null : lo + (hi - lo) * (t - a) / (b - a));
            out.bought += (num(s.importKwh) || 0) * over / (b - a);
            out.sold += (num(s.exportKwh) || 0) * over / (b - a);
            if (out.first == null) out.first = level(Math.max(a, from));
            out.last = level(Math.min(b, to));
            covered += over;
        });
        return covered >= to - from - MIN ? out : null;
    }
    function freeWords(p, live) {
        if (!p || p.bought < LEAST_KWH) return "";
        const fills = p.first != null && p.last - p.first >= 1;
        return `About ${about(p.bought)}${live ? " more" : ""} should come in for nothing`
            + (fills ? `, and take the battery from ${Math.round(p.first)}% to ${Math.round(p.last)}%.` : ".");
    }
    function downWords(p) {
        if (!p) return "";
        if (p.bought >= LEAST_KWH) return `The house should buy about ${about(p.bought)} in it.`;
        return p.sold >= LEAST_KWH ? `The house should buy nothing, and sell about ${about(p.sold)}.` : "The house should buy nothing in it.";
    }

    /* [{ time, day, name, until, state, say, tone, live, free }]. `say` is what
       the house will do in it, or what a person has to do; tone "warn" is a
       Saving Session that can still be joined. */
    function coming(oct, plan, now, more) {
        more = more || {};
        return sessions(oct, now, more).map(x => {
            if (x.isGrid) return { time: x.live ? "Now" : clock(x.startMs), day: x.live ? "" : dayShort(x.startMs, now), name: "Grid event", until: "until " + clock(x.endMs), state: "",
                                   say: gridWords(x, num((more.ledger || {}).rate_per_kwh)), tone: "", live: x.live, free: false, grid: true };
            const p = planned(plan, Math.max(x.startMs, now), x.endMs, now);
            const each = x.pence > 0 ? `Each kWh less than usual ${x.joined ? "pays" : "would pay"} ${pays(x.pence)}.` : "";
            const out = { time: x.live ? "Now" : clock(x.startMs), day: x.live ? "" : dayShort(x.startMs, now), name: cap(noun(x).replace(/^a /, "")), until: "until " + clock(x.endMs),
                          state: !x.isTurnDown && !x.isHappyHour ? "" : x.isTurnDown ? (x.joined ? "joined" : "not joined") : x.live ? "" : "booked", say: "", tone: x.canJoin ? "warn" : "", live: x.live, free: x.isHappyHour };
            if (x.isHappyHour) {
                out.say = freeWords(p, x.live);
            } else if (x.isTurnDown && x.joined) {
                out.say = joined([downWords(p), each]);
            } else if (x.isTurnDown) {
                out.say = x.live ? "It pays nothing, because the house has not joined it."
                    : x.full ? "Octopus has no places left in it at the moment."
                    : joined(["It pays nothing unless you join it in the Octopus app.", each]);
            } else {
                out.say = x.direction === "TURN_UP" ? "It asks for more to be used, so the battery is left alone." : "The battery is left alone.";
            }
            return out;
        });
    }

    function gridWords(x, rate) {
        const each = rate > 0 ? ` Axle pays ${money(rate * 100)} for each kWh more than it reckons the house would have ${x.takes ? "bought" : "sold"} anyway.` : "";
        return (x.takes ? "The battery is filled from the grid in it." : "The battery sells to the grid in it.") + each;
    }
    /* Beside what is coming when no grid event is: that there is none, or that nobody can tell. */
    function quiet(oct, now, more) {
        more = more || {};
        if (more.was || !hasAxle(more) || !more.vpp || gridEvent(more, now).length) return "";
        return deaf(more) ? "" : "No grid event is announced.";
    }

    /* ── what there is ─────────────────────────────────────────────── */
    /* What Octopus paid last for free hours, and when: said when nothing more is owed. "" where that is not known. */
    function lastPaid(oct, now) {
        const last = c => (c.credits || []).map(k => k.posted).filter(p => isFinite(noon(p))).sort().pop() || "";
        const c = ((oct || {}).free_hour_credits || []).filter(x => x.state === "paid" && num(x.paid_p) > 0 && last(x)).sort((a, b) => (last(a) < last(b) ? 1 : -1))[0];
        return c ? `Octopus paid the last ${calc().penceWords(num(c.paid_p))} ${c.credits.every(k => k.posted === last(c)) ? "on" : "by"} ${longDay(last(c), now)}.` : "";
    }
    /* [{ name, value, say, tone }], and under what is owed `claims`: a day's
       free hours each, in DashCalc's own sentences, [{ head, text, others, tone }].
       Only the days that are still open: one that is over has its line in the list. */
    function have(oct, now, more) {
        const sum = calc().octopusSummary(oct), out = hasAxle(more) ? [atAxle(more)] : [];
        const claims = calc().freeHourCreditLines((oct || {}).free_hour_credits, now).filter(c => c.state !== "paid" && c.state !== "nothing_due")
            .map(c => ({ head: words().times(c.head), text: c.text, others: c.others, tone: c.cls === "warn" ? "warn" : "" }));
        if (sum.points != null) {
            out.push({ name: "OctoPoints", value: sum.points.toLocaleString("en-GB"), tone: "",
                       say: `Worth ${sum.pointsText}, once you redeem them in the Octopus app.` });
        }
        if (((oct || {}).free_hour_credits || []).length || sum.hoursLeft != null) {
            const owed = calc().owedWords(sum);
            out.push({ name: "Owed for free hours", value: owed[0], say: (!sum.openClaims && lastPaid(oct, now)) || cap(owed[1]) + ".", claims,
                       tone: claims.some(c => c.tone) ? "warn" : "" });
        }
        if (sum.hoursLeft != null) {
            out.push({ name: "Free hours left to book", value: String(sum.hoursLeft), tone: "",
                       say: `From ${many(sum.tokens, "token")}: two buy an hour, and each Saving Session won earns one.` });
        }
        return out;
    }
    /* What Axle holds for the house. Its balance and its payments are two
       replies of Axle's, so the one can be older than the other. */
    function atAxle(more) {
        const l = figures(more), row = { name: "At Axle", value: "Not known", tone: "" };
        if (num(l.available_gbp) == null && l.load_error) return Object.assign(row, { say: UNREAD, tone: "warn" });
        if (num(l.available_gbp) == null && !more.ledger) return Object.assign(row, { say: "SigenEnergyManager has not said what is there." });
        // Once money was taken out, SigenEnergyManager no longer compares the two itself.
        const own = num(l.lifetime_gbp) == null ? 0 : fromAxle(more).filter(x => !isTaken(x)).reduce((t, x) => t + toPence(x.gbp), 0) / 100 - toPence(l.lifetime_gbp) / 100;
        const there = num(l.available_gbp), taken = Math.abs(num((l.by_kind || {}).withdrawals_gbp) || 0), least = num(l.withdraw_threshold_gbp), age = num(l.axle_age_days), behind = num(l.balance_behind_gbp) == null ? own : num(l.balance_behind_gbp);
        const say = there == null ? "Axle has not given a balance."
            : joined([l.can_withdraw ? "Ready to withdraw." : least > 0 ? `You can withdraw it from ${money(toPence(least))}.` : "",
                      taken >= 0.01 ? `${money(toPence(taken))} taken out so far.` : there > 0 && Math.abs(num(l.lifetime_gbp) - there) < 0.01 ? "Nothing has been taken out yet." : "",
                      behind >= 0.01 ? `Its payments come to ${money(toPence(behind))} more, so this balance is older than they are.` : ""]);
        return Object.assign(row, { value: there == null ? row.value : money(toPence(there)),
                 say: joined([say, age >= 7 ? `Axle's figures were last read ${many(Math.round(age), "day")} ago, so a payment since then may be missing.` : ""]) });
    }
    /* A credit that is late or short needs a person, so it is said at the top too. */
    function lateWords(oct) {
        const late = ((oct || {}).free_hour_credits || []).filter(c => (c.state === "late" || c.state === "short") && num(c.owed_p) > 0);
        return late.length ? `Octopus still owes ${calc().penceWords(late.reduce((t, c) => t + num(c.owed_p), 0))} for free hours.` : "";
    }

    /* ── the sessions that are over ────────────────────────────────── */
    const one = v => (Math.round(v * 10) / 10).toFixed(1) + " kWh";          // in a table every figure has one after the point
    /* Octopus counts what goes out as less than nothing coming in. */
    function net(v) {
        const n = num(v);
        return n == null ? "" : Math.abs(n) < 0.05 ? "none" : one(Math.abs(n)) + (n < 0 ? " sold" : " bought");
    }
    /* What has become of a free hour's credit: [words, tone]. A claim that has
       been paid is dropped after two weeks, so an older hour is only "Used". */
    function credit(r, start, claims, now) {
        const c = claims.find(x => (x.windows && x.windows.length ? x.windows : [x]).some(w => Date.parse(w.start) === start));
        const on = posted => { const t = ui().serverTime(posted + " 12:00"); return isFinite(t) ? " " + words().day(posted, now) : ""; };
        if (!c) return ["Used", ""];
        const own = (c.credits || []).find(k => k.hour != null && String(k.hour) === String(r.id));
        if (own) return ["Credited" + on(own.posted), ""];
        if (c.state === "paid") return ["Credited" + on(((c.credits || []).slice(-1)[0] || {}).posted), ""];
        if (c.state === "late") return [`Owed, ${many(num(c.days_waiting) || 0, "day")}`, "warn"];
        return { short: ["Paid in part", "warn"], measuring: ["Being measured", ""], nothing_due: ["Nothing due", ""] }[c.state] || ["Owed", ""];
    }
    const pence = r => (num(r.pence) > 0 ? num(r.pence) : num(r.points) == null ? null : num(r.points) / calc().OCTOPOINTS_PER_PENNY);
    /* [{ when, kind, usual, actual, counted, worth, result, note, tone, free, pence, startMs }] */
    function past(oct, now) {
        const claims = (oct || {}).free_hour_credits || [];
        return ((oct || {}).history || []).filter(r => Date.parse(r.end) <= now && isFinite(Date.parse(r.start)))
            .sort((a, b) => Date.parse(b.start) - Date.parse(a.start)).map(r => {
                const h = calc().sessionHistoryRows([r], now)[0], start = Date.parse(r.start), free = r.direction === "WEEKEND_HAPPY_HOUR", p = pence(r);
                const out = { when: words().times(h.when.replace(/ (?=\d\d:\d\d)/, ", ")), kind: h.kind, usual: "", actual: "", counted: "", worth: p == null || (free && !p) ? "" : calc().penceWords(p),
                              result: h.result, note: h.scored, tone: "", free, pence: p, startMs: start };
                if (free) {
                    [out.result, out.tone] = credit(r, start, claims, now);
                    out.note = "";
                    if (num(r.energy_used_kwh) != null) out.actual = net(r.energy_used_kwh);
                } else {
                    out.usual = net(r.baseline_kwh);
                    out.actual = net(r.consumption_kwh);
                    if (num(r.energy_delta_kwh) != null) out.counted = one(num(r.energy_delta_kwh));
                }
                return out;
            });
    }
    /* The last one, in a sentence: said when there is none to come. */
    function lastWords(oct, now, more) {
        const r = list(oct, now, more).find(x => !x.extra);
        if (!r) return "";
        const what = r.group === "free" ? (r.worth ? `, worth ${r.worth}` : "") : r.result === "Being scored" ? ", which Octopus is still scoring" : r.result === UNSETTLED ? ", which Axle has not settled yet"
            : r.result === "Missed" ? ", which was missed" : r.pence ? `, which paid ${r.worth}` : "";
        const name = r.kind === "Free hour" ? "a free hour" : /^(Power|Saving S)/.test(r.kind) ? "a " + r.kind : "a " + r.kind.charAt(0).toLowerCase() + r.kind.slice(1);
        return `The last was ${name} ${day(r.startMs, now)}${what}.`;
    }
    /* What they came to, in three parts so that the page can set the figure in
       bold: "Since 1 December they were worth", "£10.50", ": £8.00 in OctoPoints
       and £2.50 of free electricity." null where none has been scored. */
    function worth(oct, now, only) {
        const list = past(oct, now).filter(r => !only || r.free === (only === "free")), sum = free => list.filter(r => r.free === free).reduce((t, r) => t + (r.pence || 0), 0);
        const points = sum(false), hours = sum(true), say = v => calc().penceWords(v);
        if (!(points + hours > 0)) return null;
        const parts = [points > 0 ? say(points) + " in OctoPoints" : "", hours > 0 ? say(hours) + " of free electricity" : ""].filter(Boolean);
        return { lead: `Since ${date(list[list.length - 1].startMs, now, { day: "numeric", month: "long" })} they were worth`,
                 figure: say(points + hours), rest: parts.length > 1 ? `: ${parts.join(" and ")}.` : `, ${/Octo/.test(parts[0]) ? "all in OctoPoints" : "all of it free electricity"}.` };
    }

    /* ── every payment ─────────────────────────────────────────────── */
    const UNSETTLED = "Not settled yet", UNREAD = "SigenEnergyManager could not read its record of Axle's payments.";
    /* The plugin's list of all that was paid on top, or null before it has come. */
    function payments(more) {
        const p = (more || {}).paid;
        return p ? p.extras || ((p.periods || {}).all || {}).extrasList || null : null;
    }
    const fromAxle = more => (payments(more) || []).filter(x => x.kind !== "free_hour");
    /* Money that was taken out of Axle is one of its transactions, and no payment. */
    const isTaken = x => x.kind === "other" && /withdr/i.test(x.label || "");
    /* The ledger could not be read, and the plugin's list, which comes from the same file, has nothing of it. */
    const lacking = more => !!((more || {}).ledger || {}).load_error && !fromAxle(more).length;
    const LACKING = " What Axle has paid is not in it: SigenEnergyManager could not read its record.";
    const firstDay = more => ((more.paid || {}).money || {}).first || (more.paid || {}).first || "";
    const lastDay = more => ((more.paid || {}).money || {}).last || (more.paid || {}).last || "";
    /* Why a payment is in no total. */
    function why(x, more) {
        if (/not earned/.test(x.why || "")) return "the solar and battery did not earn it";
        if (/no record/.test(x.why || "")) return x.date < firstDay(more) ? "it is from before these records" : x.date > lastDay(more) ? "its day is not added up yet" : "there is no record of its day";
        return /no price/.test(x.why || "") ? "there is no price for its day" : x.why || "";
    }
    const isEvent = x => x.kind === "grid_event" && num(x.kwh) != null;           // a payment with no kWh is a credit

    /* Axle's part: each payment of the plugin's list, with its hours from there
       or from Axle's latest twelve, and the events of those that it has not got,
       which are the ones not settled. */
    function axleRows(more, now) {
        const left = (((more || {}).ledger || {}).events || []).map(e => ({ e, start: Date.parse(e.start), end: Date.parse(e.end) })).filter(x => isFinite(x.start) && x.start <= now);
        const take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
        const row = o => Object.assign({ group: "grid", kind: "Grid event", usual: "", actual: "", counted: "", energy: "", worth: "", result: "", note: "", tone: "", pence: null }, o);
        const energy = v => (num(v) == null ? "" : one(Math.abs(num(v))));
        const out = fromAxle(more).map(x => {
            if (isTaken(x)) return row({ kind: "Taken out of Axle", extra: true, startMs: isFinite(Date.parse(x.start)) ? Date.parse(x.start) : noon(x.date), when: when(noon(x.date), NaN, now), pence: Math.abs(toPence(x.gbp)), worth: money(Math.abs(toPence(x.gbp))), result: "Taken out" });
            const p = toPence(x.gbp), own = Date.parse(x.start), out_ = x.counted ? "" : ", not counted: " + why(x, more);
            const base = { pence: p, worth: money(p), result: (p ? "Paid" : "Paid nothing") + out_, extra: !isEvent(x) };
            if (x.kind === "top_up") return row(Object.assign(base, { kind: "Axle top-up", startMs: noon(x.date) + DAY / 2 - 1, when: date(noon(x.date), now, { month: "long" }) }));
            if (x.kind !== "grid_event") return row(Object.assign(base, { kind: /refer/i.test(x.label || "") ? "Referral credit" : x.label || "Axle credit", startMs: isFinite(own) ? own : noon(x.date), when: when(noon(x.date), NaN, now) }));
            const e = take(l => l.e.settled && (isFinite(own) ? Math.abs(l.start - own) < MIN : ymd(l.start) === x.date && toPence(l.e.paid_gbp) === p)), start = isFinite(own) ? own : e ? e.start : noon(x.date);
            if (!isEvent(x)) return row(Object.assign(base, { kind: "Axle credit", startMs: start, when: when(noon(x.date), NaN, now) }));
            return row(Object.assign(base, { startMs: start, when: isFinite(own) || e ? when(start, isFinite(own) ? Date.parse(x.end) : e.end, now) : when(start, NaN, now), counted: energy(x.kwh), energy: energy(x.kwh) }));
        });
        return out.concat(left.filter(x => isFinite(x.end) ? x.end <= now : x.e.settled).map(x => {
            const p = x.e.settled ? toPence(x.e.paid_gbp) : null, credit = !isFinite(x.end) && num(x.e.paid_kwh) == null;
            return row({ kind: credit ? "Axle credit" : "Grid event", extra: credit, startMs: x.start, when: credit ? when(x.start, NaN, now) : when(x.start, x.end, now), counted: energy(x.e.paid_kwh), energy: energy(x.e.paid_kwh),
                         pence: p, worth: p == null ? "" : money(p), result: p == null ? (x.e.opted_out ? "Opted out" : UNSETTLED) : p ? "Paid" : "Paid nothing" });
        }));
    }

    /* Octopus's part. A claim is dropped two weeks after it is paid, and the
       list of sessions reaches back some weeks: the credits themselves are in
       the plugin's list for good, so an old free hour still has the day it was
       paid, and one that has left the list has a line. The credit of an hour
       whose own day has no record has only the day it was paid (`loose`): it is
       the hour's that its claim gives it to, or else that of the same amount in
       the two weeks before. */
    function octopusRows(oct, now, more) {
        const claims = (oct || {}).free_hour_credits || [], credits = {}, isLoose = x => !!x.paid && x.paid === x.date, all = (payments(more) || []).filter(x => x.kind === "free_hour");
        const mine = (c, x) => (c.credits || []).some(k => k.posted === x.paid && Math.abs(num(k.amount_p) - toPence(x.gbp)) <= 1);
        all.filter(x => !isLoose(x)).forEach(x => { (credits[x.date] = credits[x.date] || []).push(x); });
        const rows = past(oct, now).map(r => Object.assign(r, { group: r.free ? "free" : "session", energy: r.free ? r.actual.replace(/ bought$/, "") : r.counted }));
        const hours = rows.filter(r => r.free), told = new Set(), done = new Set();
        hours.forEach(r => {
            const d = ymd(r.startMs), of = credits[d] || [], same = of.findIndex(x => Math.abs(toPence(x.gbp) - r.pence) <= 1);
            const c = same >= 0 ? of.splice(same, 1)[0] : of[0];
            if (!c) return;
            done.add(r);
            if (same < 0) told.add(d);                                        // another amount than was reckoned, or one credit for both hours of a day
            // While the claim for the day is there, that says what has become of each hour.
            if (claims.some(x => x.date === d)) return;
            if (same < 0 && of.length === 1 && hours.filter(x => ymd(x.startMs) === d).length === 1) { r.pence = toPence(c.gbp); r.worth = money(r.pence); }
            r.result = credited(c, now); r.tone = "";
        });
        told.forEach(d => { delete credits[d]; });
        all.filter(isLoose).forEach(x => {
            if (claims.some(c => mine(c, x) && hours.some(r => ymd(r.startMs) === c.date))) return;
            const r = hours.find(h => { const back = Math.round((noon(x.paid) - noon(ymd(h.startMs))) / DAY); return !done.has(h) && back >= 0 && back <= 14 && Math.abs(toPence(x.gbp) - h.pence) <= 1 && !claims.some(c => c.date === ymd(h.startMs)); });
            if (!r) { (credits[x.date] = credits[x.date] || []).push(x); return; }
            done.add(r);
            r.result = "Credited " + words().day(x.paid, now); r.tone = "";
        });
        Object.keys(credits).forEach(d => credits[d].forEach(x => rows.push({ group: "free", kind: "Free hour", free: true, when: when(noon(d), NaN, now), startMs: noon(d), usual: "", actual: "", counted: "", energy: "",
            worth: money(toPence(x.gbp)), pence: toPence(x.gbp), result: credited(x, now), note: "", tone: "" })));
        return rows;
    }
    // One whose hour is not known stands on the day it was paid.
    const credited = (x, now) => "Credited" + (x.paid && x.paid !== x.date ? " " + words().day(x.paid, now) : "");

    /* [{ group: "free" | "session" | "grid", kind, when, usual, actual, counted, energy, worth, result, note, tone, pence, startMs }],
       newest first. `energy` is what was paid for: what Octopus counted of a
       Saving Session, what came in for nothing, what Axle counted. */
    function list(oct, now, more) {
        return octopusRows(oct, now, more || {}).concat(axleRows(more, now)).sort((a, b) => b.startMs - a.startMs);
    }

    /* ── what it came to ───────────────────────────────────────────── */
    /* Every payment that is counted, in pence, or null before the list has come. */
    function total(more, now) {
        const rows = (payments(more || {}) || []).filter(x => x.counted), add = f => rows.filter(f).reduce((t, x) => t + toPence(x.gbp), 0), month = ymd(now).slice(0, 7);
        if (!rows.length) return null;
        const free = add(x => x.kind === "free_hour"), all = add(() => true);
        return all > 0 ? { pence: all, free, axle: all - free, month: add(x => x.date.slice(0, 7) === month), since: longDay(firstDay(more) || rows[0].date, now) } : null;
    }
    /* What Axle's counted payments were for: ": £64.00 for 2 grid events and £9.00 in monthly top-ups.",
       "." where they are of one kind, and "" where there are none. */
    function axleParts(more) {
        const rows = fromAxle(more).filter(x => x.counted), add = f => rows.filter(f).reduce((t, x) => t + toPence(x.gbp), 0);
        const events = rows.filter(x => isEvent(x) && toPence(x.gbp) > 0), ups = add(x => x.kind === "top_up"), rest = rows.filter(x => x.kind !== "top_up" && !isEvent(x));
        const parts = [events.length ? `${money(add(isEvent))} for ${many(events.length, "grid event")}` : "", ups ? money(ups) + " in monthly top-ups" : "",
                       rest.length ? (rest.length > 1 ? count(rest.length) + " credits" : "a credit") + " of " + money(add(x => rest.includes(x))) : ""].filter(Boolean);
        return !rows.length ? "" : parts.length > 1 ? `: ${and(parts)}.` : ".";
    }
    /* What the list came to, in three parts as worth() has them, and `then`, a second figure with its words,
       where there are two. `only`: one kind of it, "free", "session" or "grid". */
    function sum(oct, now, more, only) {
        more = more || {};
        const all = total(more, now), l = figures(more), lack = lacking(more) ? LACKING : "";
        if (only === "session") return worth(oct, now, "session");
        const hours = all ? payments(more).filter(x => x.kind === "free_hour" && x.counted) : [];
        if (only === "free" && all) {
            const rows = hours;
            return rows.length ? { lead: "", figure: money(all.free), rest: ` back for ${many(rows.length, "free hour")} since ${longDay(rows[0].date, now)}.` } : null;
        }
        if (only === "grid" && all) {
            const parts = axleParts(more);
            return parts ? { lead: "", figure: money(all.axle), rest: ` from Axle since ${all.since}${parts}` } : null;
        }
        // The line at the top has the total, its day and this month's part: here is what it is made of (3.113.0).
        if (all && !only && more.told) {
            const back = ` back for ${many(hours.length, "free hour")}.`, parts = axleParts(more);
            if (all.axle && all.free) return { lead: "", figure: money(all.axle), rest: ` from Axle${parts}`, then: { figure: money(all.free), rest: back } };
            if (all.axle) return { lead: "", figure: "", rest: `All of it is from Axle${parts}` };
            return lack || num(l.lifetime_gbp) > 0 ? { lead: "", figure: money(all.free), rest: back + lack } : { lead: "", figure: "", rest: "All of it came" + back };
        }
        if (all && !only) {
            const month = all.month > 0 ? money(all.month) + " of it this month." : "None of it is from this month.";
            // "All of it" is only said where nothing of Axle's is left out.
            if (!all.axle && (lack || num(l.lifetime_gbp) > 0)) return { lead: "", figure: money(all.pence), rest: ` back for free hours since ${all.since}. ${month}${lack}` };
            const of = all.axle > 0 && all.free > 0 ? `: ${money(all.axle)} from Axle and ${money(all.free)} back for free hours.` : all.axle > 0 ? ", all of it from Axle." : ", all of it back for free hours.";
            return { lead: "", figure: money(all.pence), rest: ` paid on top since ${all.since}${of} ${month}` };
        }
        if (only === "free") return worth(oct, now, "free");
        if (num(l.lifetime_gbp) == null) {
            const w = only ? null : worth(oct, now);
            return w && Object.assign(w, { rest: w.rest + lack });
        }
        return { lead: "Axle has paid", figure: money(toPence(l.lifetime_gbp)), rest: " in all" + (num(l.month_to_date_gbp) > 0 ? `, ${money(toPence(l.month_to_date_gbp))} of it this month.` : ".") };
    }
    /* Axle's own total is a larger figure than the one counted here, and why.
       Where that total is older than the payments, theirs is taken. */
    function adds(now, more) {
        const all = total(more, now), life = num(figures(more).lifetime_gbp);
        if (!all || life == null) return "";
        const out = fromAxle(more).filter(x => !x.counted && !isTaken(x) && toPence(x.gbp)), gone = out.reduce((t, x) => t + toPence(x.gbp), 0), listed = all.axle + gone, rest = toPence(life) - listed;
        if (!out.length && rest <= 0) return "";
        const parts = out.map(x => `${money(toPence(x.gbp))} was ` + (x.kind === "other" ? (/refer/i.test(x.label || "") ? "a referral credit" : `"${x.label || "a credit"}"`) + ", which the solar and battery did not earn"
            : `for ${longDay(x.date, now)}, ${/no price/.test(x.why || "") ? "a day with no price on record" : x.date < firstDay(more) ? "before these records begin" : x.date > lastDay(more) ? "a day that is not added up yet" : "a day with no record"}`));
        return joined([`Axle has paid ${money(Math.max(toPence(life), listed))} in all, and ${all.axle ? money(all.axle) : "none"} of it is counted here.`, parts.map(p => cap(p) + ".").join(" "), rest > 0 ? `The other ${money(rest)} is not in these records yet.` : ""]);
    }

    const API = { answer, coming, quiet, have, list, sum, adds, past, worth, known, hasAxle };
    root.SessionsView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
