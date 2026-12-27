/* Filename:    plugs-view.js
 * Description: The Plugs page, worked out from the plugin's two replies: what
 *              every meter reads now (mainsMeters) and what each has cost
 *              (plugCosts). The rows, their order, the totals and every
 *              sentence. Nothing here draws, and nothing here asks the house
 *              anything: plugs.html does both. The page of one meter uses the
 *              same words (meter-view.js).
 *
 *                const costs = PlugsView.costs(reply), meters = PlugsView.meters(reply);
 *                const rows = PlugsView.rows(costs, meters, now, rooms);
 *                const list = PlugsView.list(rows, costs, meters, "month", held);
 *
 *              A reply can outlive its day: asOf() takes the figures that are no
 *              longer today's or yesterday's out of it, and late() says when the
 *              rest are from.
 *
 *              Both replies may be the short ones or the whole ones of an older
 *              plugin, and either may be missing (null). A thing that is in one
 *              of them only has a row all the same.
 *
 *              A thing that does not answer is worded by DashTile.quiet and
 *              withMachine, as What's on words it (F-110).
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const window = root;
    const SPANS = ["today", "yesterday", "week", "month"];
    const BUSY_W = 10;                    // Home's and Energy's own figure for a plug that is in use
    const LONG = 14, FIRST = 12;          // a longer list shows its first twelve, as What's on does
    const FEW = 5;                        // and by watts never fewer than this
    const DAYS_MIN = 3;                   // finished days that a chart needs
    const VOLTS_FIRST = 8;
    const MIN = 60000, OLD_MS = 12 * MIN, NOW_MS = 3 * MIN;     // when costs are given their time, and when watts are no longer "now"

    const T = () => window.DashTile, U = () => window.DashUI;
    const num = v => (v === null || v === undefined || v === "" || typeof v === "boolean" || !isFinite(v) ? null : Number(v));
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const many = (n, one, more) => n + " " + (n === 1 ? one : more || one + "s");
    function listWords(names) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]; }
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

    /* ── figures, as this page writes them ─────────────────────────── */
    const commas = t => t.replace(/^\d+/, w => w.replace(/\B(?=(\d{3})+$)/g, ","));
    // 0p, 4.6p, 46p, £1.00 (never 100p), £1,024.00
    function money(p) {
        const v = num(p);
        if (v === null) return "\u2013";
        if (v === 0) return "0p";
        if (Number(v.toFixed(1)) < 10) return v < 0.05 ? "under 0.1p" : v.toFixed(1) + "p";
        return Math.round(v) < 100 ? Math.round(v) + "p" : "\u00a3" + commas((v / 100).toFixed(2));
    }
    // "0.20", "9.4", "443.5": a small one has the figure that tells it from another
    const units = v => (v > 0 && v < 0.005 ? "under 0.01" : v < 1 ? v.toFixed(2) : commas(v.toFixed(1)));
    const kwh = v => (num(v) === null ? "\u2013" : v === 0 ? "0 kWh" : units(Number(v)) + " kWh");
    function watts(w) {
        const n = num(w);
        if (n === null) return "\u2013";
        return Math.abs(n) < 0.05 ? "0 W" : Math.abs(n) < 1 ? "under 1 W" : cap(T().words.watts(n));
    }

    /* ── dates ─────────────────────────────────────────────────────── */
    const NOON = "T12:00:00", dated = (iso, form) => new Date(iso + NOON).toLocaleDateString("en-GB", form).replace(",", "") + U().yearTail(Number(iso.slice(0, 4)));
    // "28 November", with its year when that is not this one (F-199)
    const dayWords = iso => dated(iso, { day: "numeric", month: "long" });
    const longDay = iso => dated(iso, { weekday: "long", day: "numeric", month: "long" });

    /* ── the two replies, short or whole ───────────────────────────── */
    function costs(reply) {
        if (!reply || !Array.isArray(reply.plugs)) return null;
        const four = (o, k) => (o ? SPANS.map(s => num(o[s] && o[s][k])) : [null, null, null, null]);
        const plugs = reply.plugs.map(p => ({
            id: Number(p.id), name: String(p.name || ""), room: p.room || "", removed: !!p.removed, names: p.names || [],
            countedIn: p.countedIn || "", disagrees: p.meterDisagrees || null, answering: p.answering !== false,
            sinceDay: p.sinceDay || "", since: p.sinceDay ? "" : p.since || "",
            kwh: Array.isArray(p.kwh) ? p.kwh.map(num) : four(p, "kwh"), pence: Array.isArray(p.pence) ? p.pence.map(num) : four(p, "pence") }));
        const days = reply.days || [], daily = (reply.daily || []).map(d => ({ kwh: num(d && d.kwh), pence: num(d && d.pence) }));
        const first = daily.findIndex(d => d.kwh !== null);
        const total = { kwh: four(reply.totals, "kwh"), pence: four(reply.totals, "pence") };
        return { plugs, days, daily, total, at: num(reply.at), history: reply.history !== false,
                 rate: reply.rate || null, priced: total.pence.some(p => p !== null && p > 0) || (!!reply.rate && !total.pence.every(p => p === null)),
                 // How many days there are, today among them, and how many of a span's have no record.
                 recorded: first < 0 ? 0 : daily.length - first, lost: n => (first < 0 ? 0 : daily.slice(Math.max(first, daily.length - n)).filter(d => d.kwh === null).length) };
    }
    /* The costs as they stand at `now`. When their last day is no longer today,
       after midnight or with the plugin stopped, what they call today and
       yesterday is neither (3.113.0): those have no figure, and `past` is that day. */
    function asOf(c, now) {
        const last = c && c.days[c.days.length - 1];
        if (!last || last === U().serverNow(now).ymd) return c;
        const cut = o => ({ ...o, kwh: [null, null, ...o.kwh.slice(2)], pence: [null, null, ...o.pence.slice(2)] });
        return { ...c, plugs: c.plugs.map(cut), total: cut(c.total), past: last };
    }
    const late = (c, now) => (c && c.at && (c.past || now - c.at * 1000 > OLD_MS) ? "Figures as at " + U().asAt(c.at * 1000) + "." : "");
    function meters(reply) {
        if (!reply || !Array.isArray(reply.meters)) return null;
        const ref = reply.reference || null, reads = reply.meters.some(m => m.enabled !== false && (!m.state || m.state === "live") && num(m.watts) !== null);
        return {
            // Nothing sends its watts now, as in a house of counters alone (3.113.0): then there is no sum of them, and nought is none.
            reads,
            list: reply.meters.map(m => ({ id: Number(m.id), name: String(m.name || ""), watts: num(m.watts), on: m.on !== undefined ? m.on : m.onState === undefined ? null : m.onState,
                live: !m.state || m.state === "live", state: m.state || "live", why: m.why || "", enabled: m.enabled !== false, countedIn: m.countedIn || "", dev: m.dev || null })),
            measured: reads ? num(reply.meteredWatts) : null, house: ref ? num(ref.houseWatts) : null, unmeasured: num(reply.unmeteredWatts), whyNot: reply.unmeteredWhy || "",
            // No SigenEnergyManager, no reference; an older plugin does not say whether there is a battery.
            // What the inverter uses to do its work, where it is measured (3.118.1): it is in the house's figure.
            inverter: ref && num(ref.inverterWatts) >= 1 ? num(ref.inverterWatts) : null,
            hasHouse: !!ref, battery: !!ref && ref.battery !== false,
        };
    }

    /* ── one thing ─────────────────────────────────────────────────── */
    /* Why it cannot be read: {words, tone, normal}. dev is what DashTile.quiet
       asks of a device; without it, an older plugin's own words stand. */
    function silent(m, now, name) {
        const must = T().mustStayOn({ id: m.id }), q = m.dev ? T().quiet({ id: m.id, name, ...m.dev }, now) : null;
        if (q && T().withMachine(q, must, name)) return { words: T().machineWords(q, now), tone: "", normal: true };
        const said = q ? q.words : cap(String(m.why || "not answering").replace(/^the device is /, "").replace(/\.$/, ""));
        const wait = q ? q.later && !must && !T().keepsCold(name) : m.state === "stale";
        return { words: said, tone: wait ? "later" : "bad", normal: false };
    }
    function disagreeWords(d) {
        // Finished days: the figure under "7 days" has today in it, and is another.
        return d ? "Its two readings disagree: its counter says " + units(d.kwh) + " kWh for the last " + many(d.days, "full day") + ", and its watts add up to about " + units(d.wattsKwh)
            + ". The cost goes by the counter, so it may be too high." : "";
    }
    // "Delta 3 Power Plug" is said "Delta 3 Power", unless that is another thing's name.
    function shorten(rows) {
        const low = s => s.toLowerCase(), taken = rows.map(r => low(r.name)), names = rows.map(r => T().words.plugless(r.name));
        rows.forEach((r, i) => { const s = names[i]; r.short = !s || taken.includes(low(s)) || names.filter(n => low(n) === low(s)).length > 1 ? r.name : s; });
    }

    /* Every thing that has a row, in no order. rooms: rooms.json, or null. */
    function rows(c, m, now, rooms) {
        const R = window.WhatsOnView.roomsOf(rooms), by = new Map();
        ((m && m.list) || []).forEach(x => { if (x.enabled) by.set(x.id, { id: x.id, name: x.name, meter: x }); });
        ((c && c.plugs) || []).forEach(p => {
            if (p.removed) by.set("removed", { id: 0, name: p.name, cost: p });
            else by.set(p.id, Object.assign(by.get(p.id) || { id: p.id }, { name: p.name, cost: p }));
        });
        const out = [...by.values()].map(({ id, name, meter, cost }) => {
            const r = { id, name, removed: !!(cost && cost.removed), names: (cost && cost.names) || [], cost: cost || null, counted: !(cost && cost.countedIn), countsNow: !(meter && meter.countedIn),
                        room: (cost && cost.room) || window.WhatsOnView.roomOf({ id, name }, R), href: cost && cost.removed ? "" : "meter.html?id=" + id,
                        countedIn: (cost && cost.countedIn) || (meter && meter.countedIn) || "", warn: disagreeWords(cost && cost.disagrees), note: "", tone: "", normal: false,
                        kwh: cost ? cost.kwh.slice() : [null, null, null, null], pence: cost ? cost.pence.slice() : [null, null, null, null],
                        watts: null, silent: false, off: false, measuresW: !!meter,
                        since: cost && cost.sinceDay ? "Records from " + dayWords(cost.sinceDay) : cost && cost.since ? "Records from " + cost.since : "" };
            if (meter && meter.live) { r.watts = meter.watts; r.off = meter.on === false && !(Math.abs(meter.watts) >= 1); }
            else if (meter || (cost && !cost.removed && !cost.answering)) {
                const q = silent(meter || { id, state: "dead", why: "" }, now, name);
                r.silent = true; r.note = q.words; r.tone = q.tone; r.normal = q.normal;
            }
            // Its count is frozen, or it is gone: nought today is no reading, and more than nought was used (F-098).
            if ((r.silent || r.removed) && !(r.kwh[0] > 0)) r.kwh[0] = r.pence[0] = null;
            return r;
        });
        shorten(out);
        return out;
    }
    const bad = r => r.silent && r.tone === "bad";
    const nowWords = r => (r.watts === null ? "\u2013" : r.off ? "Off" : watts(r.watts));

    /* ── the list ──────────────────────────────────────────────────── */
    /* by: "now" or one of SPANS. held: what this gave as `held` when Now was
       chosen or last drawn, so that the rows stand still and only their figures
       move. What starts behind the button comes out after those that are shown,
       and so does what is in fault, whatever is chosen.
       { all, first, rest, whole, more, priced }: more is the button's words, and
       what it names with the rows that are shown comes to what stands in `all`.
       whole: first and rest in the order they had, for a list that is open. */
    function list(rows, c, m, by, held) {
        const at = SPANS.indexOf(by), priced = !!(c && c.priced), used = r => r.kwh[3] > 0;
        const money0 = r => (r.pence[at] || 0), kwh0 = r => (r.kwh[at] || 0), size = r => (r.watts === null ? -1 : Math.max(0, r.watts));
        const byWatts = by === "now" || !c;
        const has = rows.filter(r => !r.removed && (by === "now" ? r.measuresW || r.silent || !m : used(r) || !c || bad(r)));
        const cmp = byWatts ? (a, b) => size(b) - size(a) || byName(a, b)
            : (a, b) => (priced && money0(b) - money0(a)) || kwh0(b) - kwh0(a) || byName(a, b);
        has.sort(cmp);
        const kept = by === "now" && held && held.ids.length ? held : null;
        if (kept) {
            const place = new Map(kept.ids.map((id, i) => [id, i])), n = r => (place.has(r.id) ? place.get(r.id) : kept.ids.length);
            has.sort((a, b) => n(a) - n(b));                    // sort keeps the order of equals
        }
        const gone = rows.filter(r => r.removed && by !== "now");
        const whole = has.concat(gone);
        const busy = r => byWatts && size(r) >= BUSY_W;
        let n = kept ? kept.n : byWatts && m ? Math.max(FEW, has.filter(busy).length) : FIRST;
        if (whole.length <= Math.max(LONG, n)) n = whole.length;
        const out = whole.slice(n).filter(r => busy(r) || bad(r)), first = whole.slice(0, n).concat(out), rest = whole.slice(n).filter(r => !out.includes(r));
        return { all: all(c, m), first, rest, whole, priced, more: rest.length ? restWords(first, rest, c, m, by, at, priced) : "", held: { ids: first.concat(rest).map(r => r.id), n: first.length } };
    }
    /* What the list is in order of: "" for Now, and while there are no costs, when it goes by watts. */
    function orderWords(by, c) {
        const days = { today: "today", yesterday: "yesterday", week: "in 7 days", month: "in 30 days" }[by];
        return c && days ? (c.priced ? "The dearest " : "The most used ") + days + " first" : "";
    }
    /* What the hidden ones come to is the total less what is shown, so that the
       list adds up to its first row. A cost that is counted in another's may be
       so for some of its days only, and nothing says how many: then no sum. */
    function restWords(first, rest, c, m, by, at, priced) {
        const w = by === "now" || !c, shown = pick => first.filter(r => !w || r.countsNow).reduce((a, r) => a + Math.max(0, pick(r) || 0), 0);
        const all = !w && first.concat(rest).some(r => !r.counted) ? null : w ? m && m.measured : priced ? c.total.pence[at] : c.total.kwh[at];
        const left = all === null || all === undefined ? 0 : all - shown(r => (w ? r.watts : priced ? r.pence[at] : r.kwh[at]));
        const say = w ? watts(left) : priced ? money(left) : kwh(left);
        return (rest.length === 1 ? "Show the other one" : "Show the other " + rest.length) + (left >= (w ? 1 : 0.05) ? ", " + say + (rest.length > 1 ? " between them" : "") : "");
    }
    // The first row: what all of them come to, and what is wanting in it.
    function all(c, m) {
        const notes = [null, null, 7, 30].map(n => {
            if (!n || !c) return "";
            const lost = c.lost(n), short = c.recorded > 0 && c.recorded < Math.min(n, c.daily.length);
            return short ? "from " + many(c.recorded, "day") : lost ? many(lost, "day") + " not recorded" : "";
        });
        return { watts: m ? m.measured : null, kwh: c ? c.total.kwh : [null, null, null, null], pence: c ? c.total.pence : [null, null, null, null], notes };
    }

    /* ── the answer ────────────────────────────────────────────────── */
    // What the list has, whether or not each of them counts what it uses: the answer and the chart under it say the same.
    const live1 = rows => rows.filter(r => !r.removed).length === 1, name = rows => (live1(rows) ? "The plug" : "The plugs");
    // 1 plug "has", 2 "have"
    function answer(rows, c, m, err) {
        const live = rows.filter(r => !r.removed), one = live1(rows), it = name(rows) + (one ? " has" : " have");
        if (!c && !m) return err ? { say: "Nothing to show yet.", line: window.EnergyWords.whySentence(err), later: true } : null;
        if (!live.length && c && m) return { say: "Nothing here measures its own energy.", line: "A plug, switch or dimmer that sends kWh to Indigo appears by itself.", none: true };
        const top = live.filter(r => r.watts >= BUSY_W).sort((a, b) => b.watts - a.watts)[0];
        // One that sends kWh and no watts is quite well, and what it takes now is not known: nothing is said of it.
        const reads = live.some(r => r.watts !== null), mute = !reads && live.length > 0 && live.every(r => r.silent);
        const takes = !m || !reads && !mute ? "" : mute ? (one ? "It is not answering." : "None of them is answering.")
            : one ? "It takes " + (live[0].watts >= 1 ? watts(live[0].watts) : "nothing") + " now."
            : top ? cap(T().words.said(top.short)) + " " + (T().words.isAre(top.short) === "are" ? "take" : "takes") + " the most now, " + watts(top.watts) + "." : "None takes more than " + BUSY_W + " W now.";
        const using = !m || !reads && !mute ? "" : mute ? (one ? "The plug is not answering." : "None of the plugs is answering.") : name(rows) + (one ? " is" : " are") + " using " + (m.measured >= 1 ? watts(m.measured) : "nothing") + ".";
        if (!c) {
            if (!using) return err ? { say: "Nothing to show yet.", line: window.EnergyWords.whySentence(err), later: true } : null;
            return { say: using,
                     line: err ? "What they cost is not in. " + window.EnergyWords.whySentence(err) : "The costs are being worked out." };
        }
        if (c.past) {
            const p = c.priced, month = p ? c.total.pence[3] : c.total.kwh[3], line = using ? ["What " + (one ? "it has " : "they have ") + (p ? "cost" : "used") + " today is not in yet."] : [];
            if (takes && reads && !(one && live[0].watts !== null)) line.push(takes);
            if (month > 0) line.push("The last " + (c.recorded > 1 ? Math.min(c.recorded, 30) + " days, to " : "day, ") + dayWords(c.past) + ", came to " + (p ? money(month) : kwh(month)) + ".");
            if (err) line.push(window.EnergyWords.whySentence(err));
            return using ? { say: using, line: line.join(" ") } : { say: "Today\u2019s figures are not in yet.", line: line.join(" "), later: true };
        }
        const [kt, ky] = c.total.kwh, [pt, py] = c.total.pence, p = c.priced, line = [], before = p ? c.total.pence[3] : c.total.kwh[3];
        let say;
        if (kt === null) say = "What the plug" + (one ? " has" : "s have") + " used today is not on record.";
        else if (!(kt > 0)) say = it + " used nothing yet today." + (ky > 0 ? p && py > 0 ? " Yesterday " + (one ? "it" : "they") + " cost " + money(py) + "." : " Yesterday it was " + kwh(ky) + "." : "");
        else if (p && pt > 0) { say = it + " cost " + money(pt) + " so far today."; line.push("That is " + kwh(kt) + "."); }
        else say = it + " used " + kwh(kt) + " so far today.";
        if (takes) line.push(takes);
        if (before > 0 && c.recorded > 1) line.push("The last " + Math.min(c.recorded, 30) + " days, with today, came to " + (p ? money(before) : kwh(before)) + ".");
        return { say, line: line.join(" ") };
    }

    /* ── where it goes now ─────────────────────────────────────────── */
    // null: no whole-house figure to set the plugs against, ever.
    function where(m) {
        if (!m || !m.hasHouse || !m.reads) return null;
        const old = { say: "The house\u2019s own figure is not in, so what is not measured cannot be told.", part: null };
        if (m.house === null || m.measured === null) return old;
        const of = "The house is using " + watts(m.house) + ". ";
        if (m.unmeasured === null) return { say: of + "The plugs add up to " + watts(m.measured) + (m.inverter ? ", and the inverter itself uses " + watts(m.inverter) : "") + ". The meters differ by more than what is left, so what is not measured cannot be told.", part: null };
        const part = m.house > 0 ? Math.min(100, Math.max(0, m.measured / m.house * 100)) : 0;
        if (m.inverter) {
            const it = "the inverter itself uses " + watts(m.inverter);
            return { say: of + (m.measured >= 1 ? "The plugs measure " + watts(m.measured) + " of it, and " + it + ". " : "The plugs measure none of it, and " + it + ". ")
                + (m.unmeasured < 1 ? "That is all of it." : "The other " + watts(m.unmeasured) + " goes to things with no meter."), part };
        }
        if (m.unmeasured < 1) return { say: of + "The plugs measure all of it.", part: 100 };
        return { say: of + (m.measured >= 1 ? "The plugs measure " + watts(m.measured) + " of it. The other " + watts(m.unmeasured) : "The plugs measure none of it. All of it") + " goes to things with no meter"
            + (m.battery ? ", or is lost as the battery fills and empties." : "."), part };
    }

    /* ── each day ──────────────────────────────────────────────────── */
    /* days: ISO dates, the last one today; list: [{kwh, pence}]. name begins the
       sentence: "The plugs", "The plug" or "It".
       { say, note, unit, days, data } or { say } alone while there is too little. */
    function daily(days, list, name, opts) {
        const o = opts || {}, n = days.length, done = list.slice(0, Math.max(0, n - 1));
        const first = list.findIndex(d => num(d && d.kwh) !== null), from = first < 0 ? n : first;
        const kept = done.map((d, i) => ({ day: days[i], kwh: num(d && d.kwh), pence: num(d && d.pence) })).slice(from);
        const priced = kept.some(d => d.pence !== null && d.pence > 0), pick = d => (priced ? d.pence : d.kwh);
        const has = kept.filter(d => pick(d) !== null);
        if (has.length < DAYS_MIN) return { say: "The chart starts when there are three finished days.", data: null };
        const fmt = priced ? money : kwh, sum = has.reduce((a, d) => a + pick(d), 0), top = has.reduce((a, d) => (pick(d) > pick(a) ? d : a)), low = has.reduce((a, d) => (pick(d) < pick(a) ? d : a));
        const even = fmt(pick(top)) === fmt(pick(low)), does = (priced ? " cost" : " use") + (name === "The plugs" ? "" : "s");
        const say = name + does + " about " + fmt(sum / has.length) + " a day" + (even ? "." : o.short ? ", from " + fmt(pick(low)) + " to " + fmt(pick(top)) + "."
            : (priced ? ". The dearest day was " : ". The most was on ") + longDay(top.day) + ", " + fmt(pick(top)) + ", and the " + (priced ? "cheapest " : "least on ") + longDay(low.day) + ", " + fmt(pick(low)) + ".");
        const lost = kept.filter(d => d.kwh === null).length, bare = priced ? kept.filter(d => d.kwh !== null && d.pence === null).length : 0;
        const note = [lost ? (lost === 1 ? "1 of these days was" : lost + " of these days were") + " not recorded." : "",
                      bare ? (bare === 1 ? "1 day has no price, so it has no bar." : bare + " days have no price, so they have no bar.") : ""].filter(Boolean).join(" ");
        const shown = days.slice(from), scale = priced ? 100 : 1;
        return { say, note, unit: priced ? "\u00a3" : "kWh", days: shown,
                 data: shown.map((day, i) => { const d = list[from + i] || {}, v = num(priced ? d.pence : d.kwh); return { at: day, v: v === null ? null : v / scale, open: from + i === n - 1 }; }) };
    }

    /* ── the closed parts ──────────────────────────────────────────── */
    function idle(rows, c) {
        const mine = rows.filter(r => !r.removed && r.cost && !bad(r)), nil = mine.filter(r => r.kwh[3] === 0 || (r.kwh[3] === null && r.kwh.slice(1).some(k => k === 0))), none = mine.filter(r => r.kwh[3] === null && !nil.includes(r));
        const bare = rows.filter(r => !r.removed && !r.cost && c && !bad(r));
        const say = l => listWords(l.slice().sort(byName).map(r => r.name)) + ".", says = [];
        if (nil.length) says.push("Used nothing in the last 30 days: " + say(nil));
        if (none.length) says.push((none.length === 1 ? "This has never sent an energy figure, so there is nothing to add up: " : "These have never sent an energy figure, so there is nothing to add up: ") + say(none));
        if (bare.length) says.push((bare.length === 1 ? "This measures its power but keeps no count, so there is no cost: " : "These measure their power but keep no count, so there is no cost: ") + say(bare));
        const n = nil.length + none.length + bare.length;
        return n ? { title: "Used nothing, or no record", count: many(n, "thing"), says } : null;
    }
    function disabled(m) {
        const off = ((m && m.list) || []).filter(x => !x.enabled).sort(byName);
        return off.length ? { title: "Disabled in Indigo", count: String(off.length), says: ["Indigo does not talk to " + (off.length === 1 ? "this one" : "these") + ", so what " + (off.length === 1 ? "it last sent is" : "they last sent is") + " not counted: " + listWords(off.map(x => x.name)) + "."] } : null;
    }

    /* "Check the meters", from the whole reply: every meter's volts against the
       inverter's. { head, says, rows: [{ id, name, volts, words, tone }], first } */
    function volts(reply, now) {
        if (!reply || !Array.isArray(reply.meters)) return null;
        const off = (reply.offsets && reply.offsets.meters) || {}, ref = reply.reference, V = window.EnergyWords;
        const out = reply.meters.filter(m => m.enabled !== false && (num(m.volts) !== null || off[m.id])).map(m => {
            const live = !m.state || m.state === "live", v = num(m.volts), bad = !!m.voltsImplausible && v !== null, mean = off[m.id] && num(off[m.id].mean);
            return { id: Number(m.id), name: String(m.name), volts: live && v !== null ? v.toFixed(1) + " V" : "\u2013", bad, off: mean === undefined ? null : mean, tone: bad ? "later" : "",
                     words: bad ? v.toFixed(0) + " V, which cannot be right" + (live ? " while it is working" : "") : mean === null || mean === undefined ? "" : apart(mean) };
        });
        out.sort((a, b) => b.bad - a.bad || Math.abs(b.off || 0) - Math.abs(a.off || 0) || byName(a, b));
        const s = reply.offsets && reply.offsets.spread, days = (reply.offsets && reply.offsets.days) || 7, building = !!(reply.offsets && reply.offsets.building);
        // The plugin hands back the comparison it has while it makes a new one: one that is old says when it was made (F-009).
        const made = Number(reply.offsets && reply.offsets.generated) || 0, on = V.oldDay(made, now);
        const says = ["Every meter here is on the same mains, so they should all read the same volts."];
        if (!ref) says.push("There is no inverter to compare them with, so only each meter\u2019s own volts are shown.");
        else if (s) {
            says[0] += " Over " + (days === 7 ? "seven days " : many(days, "day") + " ") + s.meters + " of them, compared with the inverter" + (on && " " + on) + ", sat from " + apart(s.low) + " to " + apart(s.high) + ".";
            says.push("None is corrected: the inverter is only the best instrument here, not the truth.");
        } else says.push(building ? "They are being compared with the inverter over a week, which takes a moment." : "There are not enough readings yet to compare them with the inverter.");
        return { head: s ? "The voltages they read are " + V.signed(s.spread, 1, "V").replace("+", "") + " apart" : "", says, rows: out, first: out.length > VOLTS_FIRST + 2 ? VOLTS_FIRST : out.length, building, old: made > 0 && now - made * 1000 > 6 * 3600000 };
    }
    const apart = v => (Math.abs(v) < 0.005 ? "level" : Math.abs(v).toFixed(2) + " V " + (v > 0 ? "high" : "low"));

    /* How the cost is worked out. */
    function how(c, m) {
        if (!c) return null;
        const says = ["Every plug, switch and dimmer that measures its own energy is here. The 7 days and the 30 days are counted with today."], r = c.rate, battery = !!(m && m.battery), now = r ? r.words || money(r.pence) + " a unit" : "";
        if (!r && !c.priced) says.push("No price is known, so this is in kWh.");
        else if (!r) says.push("Each day is priced at that day\u2019s cheapest rate. No price is known for today.");
        else if (r.kind === "one") says.push("Each day is priced at that day\u2019s own rate, now " + r.pence.toFixed(1) + "p a unit.");
        else if (r.kind === "halfhour") says.push("Priced at the cheapest half hour of each day, so the true cost is higher.");
        else if (battery) says.push("Each day is priced at that day\u2019s cheap rate, now " + now + ", because the battery the house runs from is filled then. Anything bought at another time costs more.");
        else says.push("Each day is priced at that day\u2019s cheapest rate, now " + now + ", so the true cost is higher.");
        const odd = c.plugs.filter(p => p.disagrees && !p.countedIn && !p.removed).map(p => p.name);
        if (odd.length) says.push("The totals include " + listWords(odd) + ", whose " + (odd.length === 1 ? "counter and watts" : "counters and watts") + " disagree.");
        says.push("\u201cCounted in\u201d is a plug that is fed through another: both measure it, and it is added up once.");
        return { title: "How the cost is worked out", says };
    }
    /* What stands in sight under the figures: the price they go by, and what is
       not in them. A day without a price is wanting only if something was used on it. */
    function missing(c) {
        if (!c) return "";
        const says = c.history ? [] : [c.recorded > 1 ? "The house\u2019s history cannot be read just now, so the newest days may be missing." : "The house\u2019s history cannot be read, so there is only today."];
        if (!c.priced) return says.concat(c.total.kwh[3] > 0 ? "No price is known, so this is in kWh." : []).join(" ");
        const r = c.rate, bare = c.daily.map(d => d.kwh > 0 && d.pence === null), today = !c.past && bare.pop(), n = bare.filter(Boolean).length;
        says.push(!r ? "Priced at each day\u2019s cheapest rate." : r.kind === "one" ? "Priced at each day\u2019s own rate, now " + r.pence.toFixed(1) + "p a unit."
            : r.kind === "halfhour" ? "Priced at the cheapest half hour of each day, so the true cost is higher."
            : "Priced at each day\u2019s cheap rate, now " + (r.words || money(r.pence) + " a unit") + ". Anything bought at another time costs more.");
        if (n) says.push(n === 1 ? "One day has no price on record, so what was used on it is not in the money." : n + " days have no price on record, so what was used on them is not in the money.");
        if (today) says.push("No price is known for today, so what is used today is not in the money.");
        return says.join(" ");
    }

    root.PlugsView = { SPANS, NOW_MS, costs, asOf, late, meters, rows, list, orderWords, all, answer, name, where, daily, idle, disabled, volts, how, missing, nowWords, silent, disagreeWords,
                       money, kwh, watts, units, dayWords, longDay, apart };
    if (typeof module !== "undefined" && module.exports) module.exports = root.PlugsView;
})(typeof window !== "undefined" ? window : globalThis);
