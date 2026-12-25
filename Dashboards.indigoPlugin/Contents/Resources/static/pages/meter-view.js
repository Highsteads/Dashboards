/* Filename:    meter-view.js
 * Description: The page of one meter, worked out from what the plugin says of
 *              it (mainsMeter), what it has cost (plugCosts with its id) and
 *              its last 24 hours (historyQuery). Every sentence, and what the
 *              charts are drawn from. Nothing here draws or asks: meter.html
 *              does both. Figures are written as Plugs writes them
 *              (plugs-view.js).
 *
 *                MeterView.answer(reply, plug, now, rooms, readAt)   the head of the page
 *                MeterView.cost(reply, id, now)          its four figures and its days
 *                MeterView.series(history, unit, how, now) a line, or why there is none
 *
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const window = root;
    const P = () => window.PlugsView, T = () => window.DashTile, W = () => window.EnergyWords, U = () => window.DashUI;
    const num = v => (v === null || v === undefined || v === "" || typeof v === "boolean" || !isFinite(v) ? null : Number(v));
    const has = v => num(v) !== null;
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const many = (n, one) => n + " " + one + (n === 1 ? "" : "s");
    const full = s => { s = cap(String(s || "").trim()); return !s || /[.!?]$/.test(s) ? s : s + "."; };

    const nameOf = d => { const n = String((d.identity || {}).name || ""); return T().words.plugless(n) || n || "This meter"; };
    // The one's room: what the rooms list says, or its folder in Indigo.
    function roomOf(d, rooms) {
        const id = d.identity || {};
        return window.WhatsOnView.roomOf({ id: id.id, name: id.name }, window.WhatsOnView.roomsOf(rooms)) || id.folder || "";
    }
    // The device as DashTile.quiet asks for one.
    function deviceOf(d) {
        const id = d.identity || {}, states = {};
        (d.states || []).forEach(s => { states[s.name] = s.value; });
        return { enabled: id.enabled !== false, errorState: id.errorState || "", lastChanged: id.lastChanged || null, states };
    }
    // null while it answers; else {words, tone, normal, disabled}, as its row on Plugs has it.
    function silent(d, now) {
        const m = d.meter, id = d.identity || {};
        if (id.enabled === false) return { words: "Disabled in Indigo", tone: "", normal: true, disabled: true };
        if (!m || !m.state || m.state === "live") return null;
        return P().silent({ id: id.id, state: m.state, why: m.why, dev: deviceOf(d) }, now, id.name);
    }

    /* ── the head of the page ──────────────────────────────────────── */
    // Nobody has answered for minutes: what was read is not what it does now.
    const old = (readAt, now) => !!readAt && now - readAt >= P().NOW_MS;
    // plug: what cost() gave, or null; undefined while it is not in. readAt: when d came.
    function answer(d, plug, now, rooms, readAt) {
        const m = d.meter, name = nameOf(d), room = roomOf(d, rooms), q = silent(d, now), line = [];
        if (room) line.push(room + ".");
        let say, tone = "";
        if (!m) {
            say = plug ? name + " counts its energy but sends no watts." : name + " does not measure power.";
            if (!plug) line.push(full(d.why || "this device reports no power"));
        } else if (q) {
            say = q.disabled ? name + " is disabled in Indigo." : q.normal ? name + " is off." : name + " is not answering.";
            tone = q.tone;
            if (!q.disabled) line.push(full(q.words));
            line.push((q.disabled ? "Indigo does not talk to it, so every" : "Every") + " figure below is the last it sent, not one of now.");
        } else {
            const off = m.onState === false && !(Math.abs(m.watts) >= 1), was = old(readAt, now);
            if (was) {
                say = name + (off ? " was switched off when last read." : ": " + P().watts(m.watts) + " when last read.");
                line.push("That was at " + U().asAt(readAt) + ".");
            } else say = off ? name + " is switched off." : name + ": " + P().watts(m.watts) + " now.";
            if (m.watts <= -1) line.push(was ? "It was feeding power in." : "It is feeding power in.");
            if (was) { /* the rest is of now */ }
            else if (off && has(m.lastKnownWatts)) line.push("It last sent " + P().watts(m.lastKnownWatts) + " and does not send a nought, so that is not counted.");
            else if (!off && m.onState === true) line.push("Switched on.");
            // Most meters speak only when something changes, so an old reading of one of those is no fault.
            if (m.ago && !was) line.push(m.sources && m.sources.volts ? "Read " + m.ago + " ago." : "It speaks only when something changes, and last did " + m.ago + " ago.");
        }
        if (plug && plug.priced && plug.pence[0] > 0) line.push("It has cost " + P().money(plug.pence[0]) + " so far today.");
        else if (plug && plug.kwh[0] > 0) line.push("It has used " + P().kwh(plug.kwh[0]) + " so far today.");
        return { say, line: line.join(" "), tone };
    }

    /* ── what it costs ─────────────────────────────────────────────── */
    /* From the reply for one plug, or an older plugin's whole one (id finds it
       there). null: it keeps no count. */
    function cost(reply, id, now) {
        if (!reply) return null;
        const one = reply.plug !== undefined ? reply.plug : (reply.plugs || []).find(p => Number(p.id) === Number(id) && !p.removed);
        if (!one) return null;
        const c = P().asOf(P().costs({ plugs: [one], days: reply.days, daily: one.days || [], totals: one, rate: reply.rate, history: reply.history, at: reply.at }), now), p = c.plugs[0];
        // A frozen count says nothing of today, unless it has moved today (F-098).
        if (!p.answering && !(p.kwh[0] > 0)) p.kwh[0] = p.pence[0] = null;
        const notes = [P().late(c, now)];
        if (p.sinceDay) notes.push("Its records begin on " + P().dayWords(p.sinceDay) + "."); else if (p.since) notes.push("Its records begin on " + p.since + ".");
        if (p.countedIn) notes.push("It is fed through " + p.countedIn + ", whose figures have it in them already, so the total on Plugs has it once.");
        notes.push(P().missing(c));
        const figs = ["Today", "Yesterday", "7 days", "30 days"].map((name, i) => ({ name, figure: c.priced ? P().money(p.pence[i]) : P().kwh(p.kwh[i]), small: c.priced && p.kwh[i] !== null ? P().kwh(p.kwh[i]) : "" }));
        const never = p.kwh.every(k => k === null) && !c.daily.some(x => x.kwh !== null);
        return { figs, notes: notes.filter(Boolean), priced: c.priced, kwh: p.kwh, pence: p.pence, disagrees: P().disagreeWords(p.disagrees), never,
                 days: P().daily(c.days, c.daily, "It", { short: true }) };
    }

    /* ── the last 24 hours ─────────────────────────────────────────── */
    /* What the day's two histories say of the meter itself. Mains voltage is
       never still for long, so a meter that logged one was there for as long as
       either figure went on being logged, and was not reporting in any stretch
       of over an hour when neither was. opens is false when the 24 hours began
       in such a stretch. One that logged no voltage can be quiet for days and
       quite well: nothing is said of it. */
    function heardFrom(volts, watts) {
        const read = r => ((r && r.points) || []).filter(p => has(p.avg));
        if (!read(volts).length) return {};
        const earlier = r => (r && r.before && has(r.before.t) ? Number(r.before.t) : 0);
        const step = Number(volts.bucketSeconds) || 0, quiet = [];
        let to = Math.max(earlier(volts), earlier(watts)), opens = true;
        read(volts).concat(read(watts)).sort((p, q) => p.t - q.t).forEach((p, i) => {
            if (to && p.t - to > 3600) { if (i) quiet.push([to + 1, p.t + 1]); else opens = false; }
            to = p.t + step;
        });
        return { heard: true, silent: quiet, opens };
    }

    /* The points come from History's own rule (chartSeries in
       timeline-views.js): each reading is held until the next one, because the
       logger writes only what changes.

       how says what is known of the meter. now: its last reading is one of now,
       so the line runs on to the right-hand edge. A meter that has stopped, a
       lamp switched off that never sends a nought, or a voltage last sent weeks
       ago is not one, and its line stops at its last reading. The rest comes
       from heardFrom. A meter that logged no voltage may have been switched off
       without a word, so of a day it logged nothing in, or the start of one,
       only a nought is taken as read.

       { none: words }, with { was, ago } of a last reading that is older than
       the 24 hours, or { data: [{at, v}], from, to, low, high, last, lastAt }:
       times in milliseconds, and lastAt only where the line stops short. */
    function series(res, unit, how, nowS) {
        const logged = (res.points || []).some(p => has(p.avg)), stands = v => v === 0 || !!how.heard;
        const before = res.before && has(res.before.v) ? Number(res.before.v) : null, opens = before !== null && how.opens !== false && stands(before);
        const S = window.TimelineViews.chartSeries(Object.assign({}, res, { before: opens ? res.before : null, gaps: how.silent || [] }), nowS);
        const toNow = !!S.latest && !!how.now && (logged || stands(S.latest.v));
        let all = S.pts;
        if (!toNow && S.latest) {
            const last = { t: S.lastAt, avg: S.latest.v, min: S.latest.v, max: S.latest.v };
            all = last.t < S.start ? [] : all.filter(p => p.t < last.t).concat([last]);
        }
        const pts = all.filter(p => has(p.avg)), since = before === null ? 0 : S.end - res.before.t;
        if (pts.length < 2) {
            if (pts.length || before === null) return { none: "There is not enough history yet to draw a line." };
            const was = before.toFixed(1) + " " + unit, ago = (since >= 172800 ? Math.floor(since / 86400) + " days" : U().ago(since * 1000, { words: true })) + " ago";
            return { none: "Nothing was logged in the last 24 hours. The last reading was " + was + ", " + ago + ".", was, ago };
        }
        // The value held from before the 24 hours was the reading when they began.
        const low = Math.min(...pts.map(p => (has(p.min) ? p.min : p.avg)), ...(opens ? [before] : [])), high = Math.max(...pts.map(p => (has(p.max) ? p.max : p.avg)), ...(opens ? [before] : []));
        const data = [];
        // Two of one moment stay in their order: the chart sorts by the time alone.
        const put = (at, v) => data.push({ at: data.length ? Math.max(at, data[data.length - 1].at + 1) : at, v });
        all.forEach((p, i) => {
            const was = all[i - 1], at = p.t * 1000;
            // Held to the last minute before the next reading, and then it steps.
            if (has(p.avg) && was && was.holds && has(was.avg) && p.t - was.t > 60) put(at - 60000, was.avg);
            put(at, has(p.avg) ? p.avg : null);
        });
        return { data, from: S.start * 1000, to: S.end * 1000, low, high, last: S.latest.v, lastAt: toNow ? null : S.lastAt * 1000,
            note: high > Math.max(...data.map(p => p.v || 0)) * 1.1 ? "Each point is the average of a few minutes, so the line does not reach the most it took." : "" };
    }
    // "Between 5 W and 75 W.", and what counts as running if that is set.
    function wattsWords(s, id) {
        const a = P().watts(s.low), b = P().watts(s.high), above = T().runsAbove({ id });
        return (a === b ? cap(a) + " all through." : "Between " + a + " and " + b + ".") + (above ? " It is doing something above about " + above + " W." : "")
            + (s.lastAt ? " Its last reading was at " + clock(s.lastAt) + "." : "");
    }
    const clock = ms => { const n = U().serverNow(ms), day = n.ymd !== U().serverNow().ymd; return W().at(n.min) + (day ? " yesterday" : ""); };
    const GAP = "A gap means the meter was not reporting: its voltage is never still for long, and nothing was logged for over an hour.";

    /* ── volts, amps and power factor ──────────────────────────────── */
    // { title, rows: [{name, value, note, bad}], says }
    function present(d, was) {
        const m = d.meter;
        if (!m) return null;
        const src = m.sources || {}, gone = !!m.state && m.state !== "live" || (d.identity || {}).enabled === false, rows = [], none = [];
        const row = (name, v, dp, unit, note, bad) => rows.push({ name, value: has(v) ? Number(v).toFixed(dp) + unit : "", note: note || "", bad: !!bad });
        const wrong = !!m.voltsImplausible && !m.voltsNote;
        if (src.volts) row("Volts", m.volts, 1, " V", m.voltsNote || (wrong ? "which cannot be right" : has(m.volts) ? "" : "no reading"), wrong); else none.push("volts");
        if (src.amps) row("Current", m.amps, has(m.amps) && Math.abs(m.amps) < 1 ? 3 : 2, " A", has(m.amps) ? "" : "no reading"); else none.push("current");
        if (has(m.pf)) row("Power factor", m.pf, 2, "", m.pfSource === "derived" ? "worked out from the other three" : "");
        else if (/^load/.test(m.pfSource || "")) row("Power factor", null, 2, "", "too little power to judge");
        if (!rows.some(r => r.value)) return null;                           // no reading: no card with nothing but "no reading" in it (3.113.0)
        const says = none.length ? "It does not send its " + none.join(" or its ") + "." : "";
        return { title: gone || was ? "What it last sent" : "Now", rows, says };
    }

    /* ── how far to trust it ───────────────────────────────────────── */
    /* { says: [..], wrong, told } ; wrong opens it. volts: what series() made of
       them, or null; told: when they stopped is in says, and need not follow. */
    function trust(d, c, sigen, volts, now) {
        const m = d.meter, says = [];
        if (!m && !(c && c.disagrees)) return null;
        const wrong = !!(c && c.disagrees) || !!(m && m.voltsImplausible && !m.voltsNote);
        if (c && c.disagrees) says.push(c.disagrees);
        if (!m) return { says, wrong };
        if (m.voltsImplausible && !m.voltsNote && has(m.volts)) says.push(Number(m.volts).toFixed(0) + " V cannot be right" + (!m.state || m.state === "live" ? " while it is working." : "."));
        const o = d.offset, src = m.sources || {}, told = !!(sigen && !d.offsetBuilding && src.volts && !o && volts && volts.ago);
        if (!sigen) { if (!says.length) says.push("There is no inverter here to compare its volts with."); }
        else if (d.offsetBuilding) says.push("Its volts are being compared with the inverter over a week, which takes a moment.");
        else if (!src.volts) says.push("It does not send its volts, so there is nothing to compare with the inverter.");
        else if (told) says.push("It last sent its volts " + volts.ago + " (" + volts.was + "), so they cannot be compared with the inverter.");
        else if (!o) says.push("It has not sent enough volts yet to compare with the inverter.");
        else {
            const days = d.offsetDays || 7, V = W().signed;
            says.push("Over " + (days === 7 ? "seven days" : many(days, "day")) + " its volts were " + (Math.abs(o.mean) < 0.005 ? "level with the inverter" : Math.abs(o.mean).toFixed(2) + " V " + (o.mean > 0 ? "higher" : "lower") + " than the inverter") + " on average, from " + V(o.min, 2) + " to " + V(o.max, 2, "V") + "."
                + (W().oldDay(d.offsetGenerated, now) && " They were compared " + W().oldDay(d.offsetGenerated, now) + "."));
            says.push("Neither is calibrated, so that is the distance between two instruments and not this one\u2019s error. Its volts are shown just as it sent them.");
        }
        return { says, wrong, told };
    }

    /* ── the closed parts ──────────────────────────────────────────── */
    // A row is {name, value, small, bad}.
    function identity(d) {
        const id = d.identity || {}, rows = [], seen = new Set();
        const add = (name, value, small, bad) => { if (value !== null && value !== undefined && String(value) !== "") rows.push({ name, value: String(value), small: small || "", bad: !!bad }); };
        add("Indigo name", id.name);
        add("Description", id.description);
        add("Folder in Indigo", id.folder);
        add("Model", id.model, id.subModel ? String(id.subModel).replace(/^ui=/, "") : "");
        add("Hardware address", id.address);
        // Named, not made from the setting's own name: these are the rows by
        // which somebody works out which plug is in his hand.
        [["ip", "IP address"], ["ip_address", "IP address"], ["hostname", "Network name"], ["friendly_name", "Zigbee name"], ["mac_address", "MAC address"], ["ieee_address", "Zigbee address"],
         ["vendor", "Made by"], ["model", "Model code"], ["boardModel", "Board"], ["esphomeVersion", "ESPHome version"], ["port", "Port"], ["channel_id", "Channel"], ["power_source", "Powered by"]].forEach(([k, label]) => {
            const v = (d.props || {})[k];
            if (v === undefined || v === null || String(v) === "" || seen.has(label)) return;
            seen.add(label);
            add(label, v);
        });
        add("Device id", id.id);
        add("Device type", id.deviceTypeId);
        add("Driven by", (id.pluginName || "") + (id.pluginVersion ? " " + id.pluginVersion : ""), id.pluginRunning === false ? "not running" : "", id.pluginRunning === false);
        add("Last heard from", id.lastSuccessfulComm ? W().stamp(id.lastSuccessfulComm, U().serverNow().ymd) : "never", d.meter && d.meter.ago ? d.meter.ago + " ago" : "");
        add("Error", id.errorState, "", true);
        return rows;
    }
    // The day or the month a plug puts on its own counts, when it is not now's.
    const dated = (iso, form) => { const x = new Date(iso + "T12:00:00"); return isNaN(x) ? iso : x.toLocaleDateString("en-GB", form).replace(",", "") + U().yearTail(x.getFullYear()); };
    const usedLabel = m => (m.todayOf ? "Used on " + dated(m.todayOf, { weekday: "long", day: "numeric", month: "long" }) : "Used today");
    const totalLabel = (m, source) => (!/month/i.test(source) ? "Lifetime total" : m.totalMonthOf ? "Used in " + dated(m.totalMonthOf, { month: "long" }) : "Used this month");
    function lasted(secs) {
        const n = num(secs);
        if (n === null || n < 0) return null;
        const d = Math.floor(n / 86400), h = Math.floor(n % 86400 / 3600), mn = Math.floor(n % 3600 / 60);
        return [d ? many(d, "day") : "", h ? many(h, "hour") : "", !d && mn ? many(mn, "minute") : ""].filter(Boolean).join(", ") || "under a minute";
    }
    function condition(d) {
        const m = d.meter;
        if (!m) return [];
        const st = {}, src = m.sources || {}, rows = [], used = new Set();
        (d.states || []).forEach(r => { st[r.name] = r; });
        // The meter's own words first: they have the unit and the places it means.
        const show = name => { const r = st[name]; if (!r) return null; used.add(name); return r.display !== null && r.display !== undefined && r.display !== "" ? r.display : r.value; };
        const add = (name, value, small) => { if (value !== null && value !== undefined && String(value) !== "") rows.push({ name, value: W().minus(String(value)), small: small || "" }); };
        if (src.today) add(usedLabel(m), show(src.today));
        if (src.total) add(totalLabel(m, src.total), show(src.total));
        add("Since it last restarted", show("totalEnergySinceBoot"));
        if (!used.has("energy")) add("The meter\u2019s own energy counter", show("energy"));
        const up = ["sysUptime", "uptime"].find(n => st[n] !== undefined && !used.has(n));
        if (up) add("Powered up for", st[up].display && isNaN(Number(st[up].display)) ? st[up].display : lasted(st[up].value) || st[up].value);
        add("Its own temperature", String(show("deviceTempC") || show("addonTempC") || "").replace(/(\d) ?C$/, "$1\u00b0C"));
        const rssi = st.wifiRssi || st.wifiSignalDb;
        if (rssi) add("Wi-Fi signal", rssi.display && String(rssi.display).trim() ? rssi.display : rssi.value + " dBm", st.wifiSsid ? "on " + st.wifiSsid.value : "");
        add("Zigbee link quality", show("linkQuality"));
        return rows;
    }
    const readings = d => (d.states || []).map(r => [r.name, r.display !== null && r.display !== undefined && r.display !== "" ? r.display : r.value]);
    const settings = d => Object.keys(d.props || {}).map(k => [k, d.props[k]]);

    root.MeterView = { old, nameOf, roomOf, silent, answer, cost, heardFrom, series, wattsWords, present, trust, identity, condition, readings, settings, GAP };
    if (typeof module !== "undefined" && module.exports) module.exports = root.MeterView;
})(typeof window !== "undefined" ? window : globalThis);
