/* Filename:    sessions-view.js
 * Description: The words of the Octopus sessions page: Saving Sessions and free
 *              hours, what is booked, what is left, and what they paid. Pure:
 *              the reply goes in, with the time, and plain words come out. No
 *              document, no fetch, no clock of its own, and never HTML: the
 *              page escapes what it draws.
 *
 *                SessionsView.answer(oct, now, { was })   { title, late, line }
 *                SessionsView.coming(oct, plan, now, { was })   what is booked or on, soonest first
 *                SessionsView.have(oct, now)              what is left to spend, and what is owed
 *                SessionsView.past(oct, now)              the sessions that are over, newest first
 *                SessionsView.worth(oct, now)             what those came to
 *
 *              `oct` is SigenEnergyManager's octopus_sessions, `plan` its plan
 *              for the battery (or null), `now` in ms, and `was` "9:12am" when
 *              the reading is old: then nothing is said as if it were so now.
 *
 *              What a session means, its result and what Octopus owes are
 *              DashCalc's (savingSessions, sessionHistoryRows, octopusSummary,
 *              freeHourCreditLines). Every time is by the house's clock.
 *              Needs, loaded first: dashboards-ui.js, energy-calc.js,
 *              energy-words.js, plan-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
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

    /* ── what is coming, and what is on ────────────────────────────── */
    /* DashCalc's list. `full`: a Saving Session that nobody has joined and that has
       no places left. Of an old reading nothing is said to be on. */
    const sessions = (oct, now, was) => calc().savingSessions(oct, now, AHEAD_MS)
        .map(x => Object.assign({}, x, { live: x.live && !was, full: x.needsAttention && !x.live && !x.canJoin }));
    const kind = x => (x.isHappyHour ? "free" : x.isTurnDown ? "down" : String(x.direction));
    function noun(x) {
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

    function known(oct) {
        const o = oct || {}, any = l => !!(l && l.length);
        return any(o.windows) || any(o.upcoming) || any(o.history) || any(o.free_hour_credits)
            || num(o.token_balance) != null || num(o.points_balance) != null;
    }

    function answer(oct, now, opts) {
        const was = (opts || {}).was || "", say = s => (was ? `At ${was} ${s}.` : cap(s) + ".");
        const silent = was ? "Nothing has come from the house since. This page keeps asking." : "";
        if (!known(oct)) {
            return { title: "No sessions to show.",
                     line: silent || "Octopus has reported none to SigenEnergyManager, which needs version 5.116 or later and an account that has joined Saving Sessions." };
        }
        const list = sessions(oct, now, was), sum = calc().octopusSummary(oct), told = [];
        const on = list.find(x => x.live), ask = list.find(x => x.canJoin), rest = list.filter(x => x !== ask && !x.full && !x.live);
        if (on) {
            const lots = on.hours > 1;
            told.push(`${lots ? "free hours" : noun(on)} ${lots ? "are" : "is"} on until ${clock(on.endMs)}`
                + (on.needsAttention ? ", and the house has not joined it" : !ask && rest.length ? ", and " + clause(rest[0], now, "", on, true) : ""));
        }
        if (ask) told.push(unjoined(ask, now, was));
        if (rest.length && (ask || !on)) told.push(booked(rest, now, was));
        if (!told.length) told.push(was ? "nothing more was booked" : "nothing is booked");
        const late = lateWords(oct), facts = [...told.slice(1).map(s => cap(s) + "."), list.length ? "" : lastWords(oct, now),
            sum.hoursLeft == null ? "" : `${cap(count(sum.hoursLeft))} free ${sum.hoursLeft === 1 ? "hour" : "hours"} left to book.`,
            sum.points == null ? "" : `${sum.points.toLocaleString("en-GB")} OctoPoints, worth ${sum.pointsText}.`].filter(Boolean);
        return { title: say(told[0]), late: silent ? "" : late, line: silent || facts.slice(0, late ? 2 : 3).join(" ") };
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
    function coming(oct, plan, now, opts) {
        return sessions(oct, now, (opts || {}).was).map(x => {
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

    /* ── what there is ─────────────────────────────────────────────── */
    /* [{ name, value, say, tone }], and under what is owed `claims`: a day's
       free hours each, in DashCalc's own sentences, [{ head, text, others, tone }]. */
    function have(oct, now) {
        const sum = calc().octopusSummary(oct), out = [];
        const claims = calc().freeHourCreditLines((oct || {}).free_hour_credits, now)
            .map(c => ({ head: words().times(c.head), text: c.text, others: c.others, tone: c.cls === "warn" ? "warn" : "" }));
        if (sum.hoursLeft != null) {
            out.push({ name: "Free hours left to book", value: String(sum.hoursLeft), tone: "",
                       say: `From ${many(sum.tokens, "token")}: two buy an hour, and each Saving Session won earns one.` });
        }
        if (sum.points != null) {
            out.push({ name: "OctoPoints", value: sum.points.toLocaleString("en-GB"), tone: "",
                       say: `Worth ${sum.pointsText}, once you redeem them in the Octopus app.` });
        }
        if (claims.length || sum.hoursLeft != null) {
            const owed = calc().owedWords(sum);
            out.push({ name: "Owed for free hours", value: owed[0], say: cap(owed[1]) + ".", claims,
                       tone: claims.some(c => c.tone) ? "warn" : "" });
        }
        return out;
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
    function lastWords(oct, now) {
        const r = past(oct, now)[0];
        if (!r) return "";
        const what = r.free ? (r.worth ? `, worth ${r.worth}` : "") : r.result === "Being scored" ? ", which Octopus is still scoring"
            : r.result === "Missed" ? ", which was missed" : r.worth ? `, which paid ${r.worth}` : "";
        const name = r.kind === "Free hour" ? "a free hour" : /^(Power|Saving S)/.test(r.kind) ? "a " + r.kind : "a " + r.kind.charAt(0).toLowerCase() + r.kind.slice(1);
        return `The last was ${name} ${day(r.startMs, now)}${what}.`;
    }
    /* What they came to, in three parts so that the page can set the figure in
       bold: "Since 1 December they were worth", "£10.50", ": £8.00 in OctoPoints
       and £2.50 of free electricity." null where none has been scored. */
    function worth(oct, now) {
        const list = past(oct, now), sum = free => list.filter(r => r.free === free).reduce((t, r) => t + (r.pence || 0), 0);
        const points = sum(false), hours = sum(true), say = v => calc().penceWords(v);
        if (!(points + hours > 0)) return null;
        const parts = [points > 0 ? say(points) + " in OctoPoints" : "", hours > 0 ? say(hours) + " of free electricity" : ""].filter(Boolean);
        return { lead: `Since ${date(list[list.length - 1].startMs, now, { day: "numeric", month: "long" })} they were worth`,
                 figure: say(points + hours), rest: parts.length > 1 ? `: ${parts.join(" and ")}.` : `, ${/Octo/.test(parts[0]) ? "all in OctoPoints" : "all of it free electricity"}.` };
    }

    const API = { answer, coming, have, past, worth, known };
    root.SessionsView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
