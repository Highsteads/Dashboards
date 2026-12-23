/*
  Filename:    timeline-views.js
  Description: The three views Timeline gained in v3.33.0, when it became the
               one page for the house's recorded history:
                 Nights — per-night presence-sensor tracks (was presence.html)
                 Chart  — graph any recorded state (was history.html, "Graphs")
                 Diary  — locks, doors, leaks and restarts (was Activity's diary)
               Each view is mounted once, the first time its tab is opened,
               and polls only while it is on screen. timeline.html owns the
               switch between them, the Day view and the status line.
  Author:      CliveS & Claude Opus 5.5
  Date:        23-09-2026
  Version:     1.2 (22-12-2026: Chart gives an on/off state by time on and how
               often, and the last reading as Latest, with a door's scale in
               open and closed; Nights says when the room is still occupied,
               what is so far, the time spent out of the room, and clock-change
               nights right)
               1.1 (3.104.0: Chart compares with the period before, takes up to
               two more readings, and downloads what is drawn as a spreadsheet)
*/
(function (root) {
    "use strict";

    const I = (n) => (root.DashIcons ? root.DashIcons.svg(n) : "");
    const esc = (s) => root.DashUI.esc(s);
    const pad = (n) => String(n).padStart(2, "0");

    /* Pure: a time as a person says it: "6:48pm", "4pm", "noon", "midnight". */
    function clockWords(h, m) {
        if (!m && h % 12 === 0) return h ? "noon" : "midnight";
        return ((h % 12) || 12) + (m ? ":" + pad(m) : "") + (h < 12 ? "am" : "pm");
    }
    /* Pure: the same for a time the server wrote, its day kept: "Mon 14:01" is "Mon 2:01pm". */
    function timeWords(s) {
        return String(s == null ? "" : s).replace(/(\d{1,2}):(\d\d)/, (all, h, m) => clockWords(+h, +m));
    }
    /* Pure: why a question went unanswered, for the end of a sentence. */
    function why(e) {
        const m = String((e && e.message) || "");
        if (e && (e.status === 401 || e.status === 403)) return "the house refused this device's key";
        if (/timed out|abort/i.test(m)) return "the Dashboards plugin did not answer in time";
        if (/^network error/i.test(m)) return "there is no answer from the house";
        if (!m || /^HTTP \d+$/.test(m)) return "the Dashboards plugin could not answer";
        return m.replace(/\.$/, "");
    }

    /* Pure: the plugin's own reason for refusing a history, or "". */
    function refusal(e) { return String((e && e.body && e.body.error) || ""); }
    /* Pure: the history could not be read, as against nothing having been recorded for the device. */
    function unread(e) { return !!e && e.status !== undefined && !/^no history recorded/.test(refusal(e)); }

    function joinLabels(names) {
        if (names.length <= 1) return names[0] || "";
        if (names.length === 2) return `${names[0]} and ${names[1]}`;
        return names.slice(0, -1).join(", ") + ` and ${names[names.length - 1]}`;
    }

    // ── Nights ─────────────────────────────────────────────────────────
    // Presence_Watch.py builds these from the SQL Logger history: one card
    // per room it watches, with a track per sensor, a combined track that
    // turns amber wherever the sensors disagree, a movement strip and a
    // seven-night strip to jump between nights.
    /* Pure: is the presence file old? Presence_Watch.py writes it every five
       minutes; three missed runs and it has stopped. {old, words}. */
    const PRESENCE_OLD_S = 15 * 60;
    function presenceAge(data) {
        const age = Number(data && data.ageSeconds);
        if (!(age > PRESENCE_OLD_S)) return { old: false, words: "" };
        const g = String((data && data.generatedLocal) || "");
        const d = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(g) ? new Date(g.slice(0, 16).replace(" ", "T")) : null;
        const when = d && !isNaN(d) ? d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
            + (typeof DashUI !== "undefined" && DashUI.yearTail ? DashUI.yearTail(d.getFullYear()) : "") + " at " + timeWords(g.slice(11, 16)) : "";
        return { old: true, words: "Last built " + (when || "some time ago") + "; the presence watch has stopped" };
    }
    /* When the file was written, in seconds; 0 when it does not say. */
    function writtenAt(data) {
        if (data.ageSeconds != null && Number(data.ageSeconds) >= 0) return Date.now() / 1000 - Number(data.ageSeconds);
        return (root.DashUI.serverTime && root.DashUI.serverTime(data.generatedLocal) / 1000) || 0;
    }

    function Nights(el, setStatus) {
        let STALE = false;
        let DATA = null, READ = null, selDate = null, poller = null;
        el.innerHTML = `
            <section class="card n-wait"><div class="loading"><div class="spinner"></div><p>Reading the nights&hellip;</p></div></section>
            <section class="card n-top" hidden>
                <div class="daynav">
                    <button type="button" class="nav-btn step n-prev" aria-label="The night before">${I("back")}</button>
                    <button type="button" class="nav-btn step after n-next" aria-label="The night after">${I("back")}</button>
                    <span class="day" aria-live="polite"><span class="n-dlabel"></span><small class="n-dsub"></small></span>
                </div>
                <div class="legend">
                    <span><i class="sw" style="background:var(--c-2)"></i>Somebody seen</span>
                    <span><i class="sw" style="background:var(--warn)"></i>Not by every sensor</span>
                    <span><i class="sw" style="background:var(--trough)"></i>Nobody seen</span>
                    <span><i class="sw" style="background:var(--c-rest)"></i>Movement</span>
                </div>
            </section>
            <div class="n-rooms"></div>
            <section class="card empty n-empty" hidden></section>`;
        const $ = (sel) => el.querySelector(sel);

        const clock = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return clockWords(Math.floor(m / 60), m % 60); };
        // The file counts real minutes from the start of the window. On the
        // two nights the clocks change it says where, and by how much.
        const minToClock = (room, m, night) => {
            const c = night && night.clock;
            return clock(room.window.startMinOfDay + m + (c && m >= c.changeMin ? c.shiftMin : 0));
        };
        const nightSpan = (room, night) => (night && night.spanMin) || room.window.spanMin;
        // Up and In bed for the bedroom. A file from before 1.7 of the script
        // has no upState, and is shown as it always was.
        function upWords(room, night, sl) {
            if (!sl.upState || sl.upState === "up") return minToClock(room, sl.upMin, night);
            if (sl.upState === "noon") return "after noon";
            if (STALE) return "&mdash;";
            return sl.upState === "there" ? "still there" : "too soon to say";
        }
        function inBedWords(sl) {
            if (!sl.upState || sl.upState === "up") return dur(sl.inBedMin);
            if (sl.upState === "noon" || STALE) return "at least " + dur(sl.inBedMin);
            return dur(sl.inBedMin) + " so far";
        }
        // The time out of the room is inside In bed: worth saying from ten minutes.
        const outWords = (sl) => (sl.outMin >= 10 ? dur(sl.outMin) + " of it out of the room" : "");
        // "Last clear" has no time while the room is still occupied at the
        // end of what was watched.
        function lastClearWords(room, night) {
            const s = night.summary;
            if (s.openAtEnd) {
                if (!night.live) return "after " + esc(timeWords(room.window.end));
                return STALE ? "&mdash;" : "still there";
            }
            return s.lastClearMin != null ? minToClock(room, s.lastClearMin, night) : "&mdash;";
        }
        const dur = (m) => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? h + "h " + mm + "m" : h + "h") : mm + "m"; };
        const pct = (v, span) => 100 * v / span;
        const seg = (l, w, colour, z) => `<span class="seg" style="left:${l.toFixed(2)}%;width:${Math.max(w, 0.3).toFixed(2)}%;background:${colour}${z ? ";z-index:2" : ""}"></span>`;
        const segHtml = (segs, span, colour) => segs.map(s => seg(pct(s[0], span), pct(s[1] - s[0], span), colour)).join("");
        const bothHtml = (both, span) => segHtml(both.green || [], span, "var(--c-2)") +
            (both.amber || []).map(s => seg(pct(s[0], span), pct(s[1] - s[0], span), "var(--warn)", true)).join("");
        function activityHtml(act, span) {
            if (!act || !act.points || !act.points.length) return "";
            const bw = pct(act.bucketMin, span);
            return act.points.map(p => `<span class="abar" style="left:${pct(p.t, span).toFixed(2)}%;width:${Math.max(bw - 0.3, 0.6).toFixed(2)}%;height:${Math.max(12, Math.round(100 * p.c / act.max))}%"></span>`).join("");
        }
        function axisHtml(room, night) {
            const span = nightSpan(room, night), step = span <= 320 ? 60 : 120, ticks = [];
            // Each mark stands at its own time. One too near the end would
            // run into the end label on a phone, so it is left out.
            for (let o = 0; o <= span - step; o += step) ticks.push(o);
            ticks.push(span);
            const words = ticks.map(o => minToClock(room, o, night));
            // On a phone a mark close to the end goes, and every other one
            // where the words are long ("10:30pm") and would touch.
            const long = words.some(w => w.length > 4);
            return `<div class="axis">` + ticks.map((o, i) => {
                const last = i === ticks.length - 1;
                const shift = i === 0 ? "0" : last ? "-100%" : "-50%";
                const x = !last && (o > span * 0.75 || (long && i % 2)) ? ' class="x"' : "";
                return `<span${x} style="left:${pct(o, span).toFixed(2)}%;transform:translateX(${shift})">${words[i]}</span>`;
            }).join("") + `</div>`;
        }
        function nowFutureHtml(night, span) {
            if (STALE) return "";                 // an old file's "now" is not now
            if (!night.live || night.nowMin == null) return "";
            const l = Math.min(100, pct(night.nowMin, span));
            return `<span class="future" style="left:${l.toFixed(2)}%"></span><span class="nowline" style="left:${l.toFixed(2)}%"></span>`;
        }
        const trackRow = (label, segs, night, span, bold, big) =>
            `<div class="trow"><span class="rlab ${bold ? "bold" : ""}">${label}</span><div class="trk ${big ? "big" : ""}">${segs}${nowFutureHtml(night, span)}</div></div>`;
        const mc = (label, val, sub) => `<div class="mc"><div class="l">${label}</div><div class="v">${val}</div>` +
            (sub ? `<div class="s">${sub}</div>` : "") + `</div>`;
        // The script's own word for a night ("Tonight", "Sun 20 Dec"). Once it
        // has stopped, "Tonight" is wrong, so every night is named by its date.
        const nightName = (d) => STALE
            ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
            : DATA.labels[d] || d;
        function stripHtml(room) {
            const dates = DATA.dates.filter(d => room.byDate[d]).slice(0, 7);
            if (dates.length < 2) return "";
            return `<h3 class="striplab">Last ${dates.length} nights</h3>` + dates.map(d =>
                `<button type="button" class="srow" aria-pressed="${d === selDate}" data-date="${esc(d)}"><span class="rlab">${esc(nightName(d))}</span>` +
                `<span class="mini">${bothHtml(room.byDate[d].both, nightSpan(room, room.byDate[d]))}</span></button>`).join("");
        }
        function renderRoom(room) {
            const night = room.byDate[selDate];
            const span = nightSpan(room, night), watched = timeWords(room.window.start) + " to " + timeWords(room.window.end);
            let html = `<section class="card"><div class="roomhead"><h2>${esc(room.title)}</h2>` +
                       `<span class="win">${esc(watched)}</span></div>`;
            if (!night) {
                return html + `<p class="empty">Nothing yet for this night. This room is watched from ${esc(watched)}.</p>` +
                       stripHtml(room) + `</section>`;
            }
            const order = room.sensorOrder, labels = room.sensorLabels, status = room.sensorStatus || {};
            order.forEach(sid => {
                const st = night.stats[sid] || {};
                const wrong = status[sid] && status[sid] !== "ok" ? ` (${esc(status[sid])})` : "";
                html += trackRow(esc(labels[sid]) + wrong, st.hasData ? segHtml(night.tracks[sid] || [], span, "var(--c-2)") : "", night, span);
            });
            html += trackRow(order.length > 2 ? `All ${order.length}` : "Both", bothHtml(night.both, span), night, span, true, true);
            if (night.activity) html += `<div class="trow"><span class="rlab">Movement</span><div class="actstrip">${activityHtml(night.activity, span)}</div></div>`;
            html += axisHtml(room, night);
            const s = night.summary;
            const soFar = s.pctSoFar ? " so far" : "";
            html += `<div class="mgrid">` +
                mc("First seen", s.firstSeenMin != null ? minToClock(room, s.firstSeenMin, night) : "&mdash;") +
                mc("Last clear", lastClearWords(room, night)) +
                mc("Occupied", s.occMin ? dur(s.occMin) + " &middot; " + s.occPct + "%" + soFar : "&mdash;") +
                mc(s.bothPresent ? "Disagreed" : "Sensors",
                   s.bothPresent ? (s.disagreeMin ? dur(s.disagreeMin) : "0m") : `${s.reportingCount ?? 1} of ${s.sensorCount ?? order.length}`) +
                `</div><div class="sens">`;
            order.forEach(sid => {
                const st = night.stats[sid] || {};
                html += st.hasData
                    ? `<div><b>${esc(labels[sid])}</b> &middot; ${dur(st.occMin)} (${st.occPct}%${soFar}) &middot; ${st.transitions} change${st.transitions === 1 ? "" : "s"} &middot; <span class="nb">longest ${dur(st.longestHold)}</span></div>`
                    : `<div><b>${esc(labels[sid])}</b> &middot; no data yet</div>`;
            });
            html += `</div>`;
            if (night.sleep) {
                const sl = night.sleep;
                html += `<div class="mgrid">` + mc("Settled", minToClock(room, sl.settledMin, night)) + mc("Up", upWords(room, night, sl)) +
                        mc("In bed", inBedWords(sl), outWords(sl)) + mc("Wakeups", "" + sl.wakeups) + `</div>`;
                if (sl.upState) {
                    html += `<div class="hint">Settled is the start of the first stay of half an hour or more. Up is when the room ` +
                            `was left for the day. A short trip out and back does not end the night.</div>`;
                }
            }
            // The script lists a dropout from two minutes, and only the three
            // longest, so the words say no more than that (F-167).
            const drops = night.dropouts || [];
            drops.forEach(d => {
                html += `<p class="note warn">${I("warn")}<b>${esc(d.dropped)}</b> dropped out from ${minToClock(room, d.startMin, night)} ` +
                        `to ${minToClock(room, d.endMin, night)} (${d.mins}m) while <b>${esc(d.held)}</b> still saw somebody.</p>`;
            });
            if (drops.length > 2) html += `<p class="note">Only the three longest dropouts of a night are listed.</p>`;
            const missing = order.filter(sid => !(night.stats[sid] || {}).hasData);
            if (s.bothPresent && !drops.length) {
                html += `<p class="note ok">${I("check")}${order.length > 2 ? `None of the ${order.length} sensors` : "Neither sensor"} dropped out for two minutes or more${night.live && !STALE ? " so far" : ""}.</p>`;
            }
            if (missing.length) {
                html += `<p class="note">${order.length - missing.length} of ${order.length} sensors reporting: ` +
                        `<b>${esc(joinLabels(missing.map(sid => labels[sid])))}</b> ${missing.length === 1 ? "has" : "have"} no data for this night yet.</p>`;
            }
            return html + stripHtml(room) + `</section>`;
        }
        /* One of three stands on the page: the wait, a sentence, or the nights. */
        function say(words) {
            $(".n-wait").hidden = true;
            $(".n-top").hidden = !!words;
            const empty = $(".n-empty");
            empty.hidden = !words;
            empty.textContent = words;
        }
        const rows = () => Array.from(el.querySelectorAll(".srow"));
        function render() {
            if (!DATA || !DATA.dates || !DATA.dates.length) return say("There are no nights to show yet.");
            say("");
            if (!selDate || DATA.dates.indexOf(selDate) < 0) selDate = DATA.dates[0];
            const idx = DATA.dates.indexOf(selDate);
            // The labels ("Tonight", "Last night") are written by the script
            // when it runs. Once it has stopped they are wrong, so the night
            // is named by its date (3.73.13).
            const age = presenceAge(DATA);
            STALE = age.old;
            // "Sun 20 Dec" over "Sunday 20 December" says it twice: the short one is for Tonight and Last night.
            $(".n-dlabel").hidden = !/night$/i.test(nightName(selDate));
            $(".n-dlabel").textContent = STALE
                ? new Date(selDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + (typeof DashUI !== "undefined" && DashUI.yearTail ? DashUI.yearTail(selDate.slice(0, 4)) : "")
                : (DATA.labels[selDate] || selDate);
            $(".n-dsub").textContent = new Date(selDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
                + (typeof DashUI !== "undefined" && DashUI.yearTail ? DashUI.yearTail(selDate.slice(0, 4)) : "");
            $(".n-next").disabled = idx <= 0;
            $(".n-prev").disabled = idx >= DATA.dates.length - 1;
            // Every room the script watches, in the order it wrote them. The
            // old page named two rooms of one house and drew nothing else.
            const held = rows().indexOf(document.activeElement);       // a redraw keeps the keyboard's place
            $(".n-rooms").innerHTML = Object.keys(DATA.rooms || {}).map(k => renderRoom(DATA.rooms[k])).join("");
            rows().forEach(r => r.addEventListener("click", () => { selDate = r.dataset.date; render(); }));
            if (held >= 0 && rows()[held]) rows()[held].focus({ preventScroll: true });
            setStatus(STALE ? age.words : "", STALE ? null : READ);
        }
        $(".n-prev").addEventListener("click", () => { const i = DATA.dates.indexOf(selDate); if (i < DATA.dates.length - 1) { selDate = DATA.dates[i + 1]; render(); } });
        $(".n-next").addEventListener("click", () => { const i = DATA.dates.indexOf(selDate); if (i > 0) { selDate = DATA.dates[i - 1]; render(); } });
        async function load() {
            try {
                const d = await root.DashUI.message("presenceData");
                if (!d || d.ok === false) throw new Error((d && d.error) || "");
                DATA = d;
                READ = { builtAt: writtenAt(d) };
                render();
            } catch (e) {
                const none = /not built/.test(e.message);
                // Nights already drawn stay, and the page says they are out of date.
                if (DATA) setStatus(STALE ? presenceAge(DATA).words : "", STALE ? null : READ, true);
                else say(none ? "There are no nights to show yet: the Presence_Watch.py script has not run."
                    : "The nights could not be read: " + why(e) + ".");
                return none;            // false is asked again in half a minute
            }
        }
        return {
            show() { if (!poller) poller = root.DashUI.poll(load, 120000); else if (DATA) render(); },
            hide() { if (poller) { poller.stop(); poller = null; } },
        };
    }

    // ── Chart ──────────────────────────────────────────────────────────
    // Anything the SQL Logger records, over 6 hours to 30 days. The Day view
    // and the Nights view link here with a device already chosen.
    /* Pure: the points to draw, on a real time axis from the start of the
       range to now (3.73.13). The SQL Logger records a value only when it
       changes, so the server also sends the last value from BEFORE the
       range: it opens the line at the left edge. Each slot's LAST value is
       what holds after it, to the next record or the right edge, because a
       value that has not changed is still that value. An on/off slot is drawn
       at the share of it spent on, not at the average of its records. A
       stretch with no record at all (res.gaps) is a break in the line.
       latest is the newest reading {v, t}, and lastAt its time. A reply from
       an older plugin has no last values and is drawn from its averages.
       holds marks a value nothing was written after until the next point: the
       Meter page draws it flat to there. */
    function chartSeries(res, nowS) {
        const end = Number(res && res.now) > 0 ? Number(res.now) : nowS;
        const start = end - (Number(res && res.hours) || 24) * 3600;
        // A point is put at the START of its bucket, which can fall just before
        // the range, and the server's clock may run a little ahead of this
        // one: both are kept and drawn at the edge.
        const step = Number(res && res.bucketSeconds) || 0;
        const slack = step + 300;
        const share = !!res && res.type === "bool";
        const slots = ((res && res.points) || []).filter(p => p && p.t > start - slack && p.t <= end + 300);
        let pts = [];
        slots.forEach((p, i) => {
            const t = Math.min(end, Math.max(start, p.t));
            pts.push({ t, avg: share && p.on != null ? p.on : p.avg, min: p.min, max: p.max });
            const after = p.t + step, next = slots[i + 1];
            if (p.last != null && step && after > start && after < end && (!next || next.t > after)) {
                pts.push({ t: after, avg: p.last, min: p.last, max: p.last, holds: true });
            }
        });
        const b = res && res.before;
        const carried = b && b.v != null && isFinite(b.v);
        const z = slots[slots.length - 1];
        let latest = null;
        if (z && z.last != null) latest = { v: z.last, t: Number(z.lastT) || null };
        else if (z) latest = { v: z.avg, t: pts[pts.length - 1].t };
        else if (carried) latest = { v: b.v, t: Number(b.t) || null };
        if (carried && (!pts.length || pts[0].t > start)) {
            pts.unshift({ t: start, avg: b.v, min: b.v, max: b.v, holds: true });
        }
        if (pts.length && latest && latest.v != null && pts[pts.length - 1].t < end) {
            pts.push({ t: end, avg: latest.v, min: latest.v, max: latest.v });
        }
        ((res && res.gaps) || []).forEach(g => { pts = breakLine(pts, Math.max(start, g[0]), Math.min(end, g[1]), end); });
        return { pts, start, end, latest, lastAt: latest ? latest.t : null };
    }
    /* Pure: no line from a to b. The value held before stops at a; anything
       drawn inside (a slot that began there) starts at b. */
    function breakLine(pts, a, b, end) {
        if (!(b > a)) return pts;
        const out = pts.filter(p => p.t < a);
        const held = out.length ? out[out.length - 1].avg : null;
        if (held != null) out.push({ t: a, avg: held, min: held, max: held });
        out.push({ t: a, avg: null, min: null, max: null });
        if (b >= end) return out;
        const inside = pts.filter(p => p.t >= a && p.t < b);
        if (inside.length) inside.forEach(p => out.push({ t: b, avg: p.avg, min: p.min, max: p.max }));
        else if (held != null) out.push({ t: b, avg: held, min: held, max: held, holds: true });
        return out.concat(pts.filter(p => p.t >= b));
    }
    /* Pure: a length of time as a person says it. */
    function spanWords(sec) {
        const some = (n, w) => n + " " + w + (n === 1 ? "" : "s");
        if (sec < 60) return "under a minute";
        const m = Math.round(sec / 60);
        if (m < 60) return some(m, "minute");
        if (m < 2880) return some(Math.floor(m / 60), "hour") + (m % 60 ? " " + some(m % 60, "minute") : "");
        const h = Math.round(m / 60);
        return some(Math.floor(h / 24), "day") + (h % 24 ? " " + some(h % 24, "hour") : "");
    }
    /* Is this state a door or window being open? Night check's rule, so the
       Chart and that page agree on what counts (nightcheck-view.js, loaded by
       timeline.html). A contact sensor's onOffState is on while it is open. */
    function isOpening(dev, state) {
        return state === "onoffstate" && !!(root.NightCheckView && root.NightCheckView.isOpening(dev));
    }
    /* Pure: how high to draw an on/off slot's share. A door open for a minute
       in a three-hour slot would be a line too low to see, so any time on is
       drawn at least this high. The figures and the download are not. */
    const drawnShare = (v) => (v > 0 && v < 0.08 ? 0.08 : v);
    /* Pure: what an on/off state's two levels are called, [low, high]: closed
       and open for a door or window, off and on for the rest. Every word for a
       level on the Chart, its scale included, comes from here. */
    const levelWords = (opening) => (opening ? ["shut", "open"] : ["off", "on"]);
    const stateWord = (v, opening) => levelWords(opening)[v > 0.5 ? 1 : 0];
    /* Pure: what the tooltip says of an on/off slot. */
    const slotWord = (v, opening) => (v > 0 && v < 1 ? levelWords(opening)[1] + " for part of this time" : stateWord(v, opening));
    /* Pure: what one on/off scale calls its ends and itself. openings holds,
       for each series on it, whether that is a door or window: a door and a
       lamp on one scale need both pairs of words. */
    function scaleWords(openings) {
        const kinds = [false, true].filter(k => openings.some(o => !!o === k)).map(levelWords);
        return { off: kinds.map(w => w[0]).join(" or "), on: kinds.map(w => w[1]).join(" or "),
                 title: kinds.map(w => w[1] + "/" + w[0]).join(", ") };
    }
    /* Pure: what an on/off state did over the range, from the server's
       totals ({times, onSeconds, knownSeconds, spanSeconds}), as HTML. Time
       with no record is left out of the total, and said when it is more than
       a quarter of an hour. */
    function onWords(total, opening) {
        const word = levelWords(opening)[1];
        const known = Number(total.knownSeconds) || 0, on = Number(total.onSeconds) || 0;
        const missing = (Number(total.spanSeconds) || 0) - known;
        if (!(known > 0)) return "no record for this time";
        let text;
        if (!total.times) text = `not ${word} at all`;
        else if (total.times === 1 && on >= known - 1) text = `${word} <b>the whole time</b>`;
        else {
            const share = 100 * on / known;
            text = `${word} <b>${total.times === 1 ? "once" : total.times + " times"}</b>, <b>${spanWords(on)}</b> in all` +
                   (share < 1 ? "" : share > 99 ? " (over 99% of the time)" : ` (${Math.round(share)}% of the time)`);
        }
        return missing >= 900 ? `${text}. No record for ${spanWords(missing)} of this time` : text;
    }
    /* Pure: the share of the known time a switch spent on, 0 to 1, or null.
       Each value holds until the next, so it is weighed by how long it held;
       counting points said a lamp switched on once for six hours and off
       five times in a minute was on for a sixth of the day. */
    function onShare(pts) {
        let on = 0, known = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            const dur = pts[i + 1].t - pts[i].t;
            if (pts[i].avg == null || !isFinite(pts[i].avg) || !(dur > 0)) continue;
            known += dur;
            if (pts[i].avg > 0.5) on += dur;
        }
        return known ? on / known : null;
    }
    /* Pure: a moment on the chart, in this device's clock: "6pm", "19 Dec". */
    const clock = (d) => clockWords(d.getHours(), d.getMinutes());
    const dayOf = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    /* Pure: tick positions (ms) on round clock times for a range. */
    function timeTicks(startMs, endMs) {
        const span = (endMs - startMs) / 3600000, out = [];
        if (!(span > 0)) return out;
        if (span <= 48) {
            const stepH = span <= 6 ? 1 : span <= 12 ? 2 : span <= 24 ? 3 : 6;
            const d = new Date(startMs); d.setMinutes(0, 0, 0);
            if (d.getTime() < startMs) d.setHours(d.getHours() + 1);
            while (d.getHours() % stepH) d.setHours(d.getHours() + 1);
            for (; d.getTime() <= endMs; d.setHours(d.getHours() + stepH)) out.push(d.getTime());
        } else {
            const stepD = span <= 240 ? 1 : 5;
            const d = new Date(startMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1);
            for (; d.getTime() <= endMs; d.setDate(d.getDate() + stepD)) out.push(d.getTime());
        }
        return out;
    }

    /* Pure (3.104.0): the words for the period a compare looks back over. */
    function compareLabel(hours) {
        const h = Number(hours) || 24;
        if (h === 24) return "the day before";
        if (h === 168) return "the week before";
        if (h % 24 === 0) return "the " + (h / 24) + " days before";
        return "the " + h + " hours before";
    }
    /* Pure (3.104.0): how far to move the period before onto this one's
       axis: exactly the offset it was asked with. Not the gap between the two
       replies' clocks, which are read a second or more apart (one may come
       from the cache) and put every value a bucket late. */
    function compareShift(reply, hours) {
        const off = Number(reply && reply.offsetHours);
        return (off > 0 ? off : (Number(hours) || 24)) * 3600;
    }
    /* Pure (3.104.0): the moments every series is drawn at when there is
       more than one, so the tooltip can show them side by side: the start,
       each bucket boundary, and the end. */
    function gridTimes(start, end, step) {
        const out = [];
        if (!(step > 0) || !(end > start)) return out;
        out.push(start);
        for (let t = Math.ceil(start / step) * step; t < end; t += step) if (t > start) out.push(t);
        out.push(end);
        return out;
    }
    /* Pure (3.104.0): a series' value at each of those moments: the last
       value known by then, as a value holds until it changes (the SQL Logger
       writes a row only on a change). shift moves an earlier period onto
       this one's axis. null before the first value, and where there is no
       record. */
    function onGrid(pts, times, shift) {
        const src = (pts || []).map(p => ({ t: p.t + (shift || 0), v: p.avg }))
            .filter(p => p.v === null || isFinite(p.v)).sort((a, b) => a.t - b.t);
        let i = 0, cur = null;
        return (times || []).map(t => {
            while (i < src.length && src[i].t <= t + 1e-6) cur = src[i++].v;
            return { t, v: cur };
        });
    }
    /* Pure (3.104.0): the average over the time a series is known, each
       value weighed by how long it held. For an on/off state it is the share
       of the time it was on. null when nothing is known. */
    function timeMean(grid) {
        let sum = 0, known = 0;
        for (let i = 0; i < (grid || []).length - 1; i++) {
            const dur = grid[i + 1].t - grid[i].t, v = grid[i].v;
            if (v == null || !isFinite(v) || !(dur > 0)) continue;
            sum += v * dur; known += dur;
        }
        return known ? sum / known : null;
    }
    /* Pure (3.104.0): which y axis each series uses. The first reading's
       state has the left axis; another reading of the same state shares it;
       every on/off state shares one on/off axis; anything else gets its own
       on the right. */
    function axisIds(series) {
        const ids = {}, out = [];
        let n = 0;
        (series || []).forEach((s, i) => {
            const k = s.bool ? "\u0000onoff" : "state:" + String(s.state || "");
            if (!ids[k]) ids[k] = i === 0 ? "y" : "y" + (++n);
            out.push(ids[k]);
        });
        return out;
    }
    /* Pure (3.104.0): a spreadsheet (CSV) from a header row and data rows.
       A cell a spreadsheet could take for a formula (=, +, -, @) is quoted
       with a leading apostrophe; numbers are written as numbers. */
    function csvCell(v) {
        if (v == null) return "";
        if (typeof v === "number") return isFinite(v) ? String(Math.round(v * 1000) / 1000) : "";
        let s = String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    function csvText(head, rows) {
        return [head].concat(rows || []).map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
    }
    /* The CSV's first column is in this device's clock, as the chart's axis
       is, and its heading says so (review 16-12-2026): a file downloaded
       abroad is not in house time. The UTC column beside it is exact. */
    const TIME_HEAD = "Time (this device)";
    /* Pure (3.104.0): "2026-12-16 09:05" in this device's time. */
    function localStamp(sec) {
        const d = new Date(sec * 1000);
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }
    /* Pure (3.104.0): "2026-12-16T09:05:00Z", so the two 1:30s on the night
       the clocks go back stay apart in the spreadsheet. */
    function utcStamp(sec) {
        return new Date(Math.round(sec) * 1000).toISOString().slice(0, 19) + "Z";
    }
    /* Pure (3.104.0): a file name from a label: letters, digits and dashes. */
    function fileName(label, sec) {
        const base = String(label || "chart").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "chart";
        return "timeline-" + base + "-" + localStamp(sec).slice(0, 10) + ".csv";
    }

    /* Pure: is this recorded state a temperature? The history names states in
       lower case. A sensorValue is one only when the device shows it in
       degrees. A colour temperature is a colour, in kelvin. */
    const TEMP_STATE = /^(?!.*(colou?r|white)).*temp(eraturec?|_?c)$|^(temperatureinput|probetemperature)\d+$|^setpoint(heat|cool)$|^(dewpoint|feelslike|heatindex|windchill)$/;
    function isTemperature(dev, state) {
        if (state !== "sensorvalue") return TEMP_STATE.test(String(state || ""));
        const d = dev || {};
        const shown = (d.states && d.states["sensorValue.ui"]) || (d.displayStateId === "sensorValue" ? d.displayStateValUi : "");
        return /(°|\bdeg ?)[CF]\b/.test(String(shown || ""));
    }
    /* Pure: the states worth offering. The logger keeps a text copy of some
       ("batterysoc_ui") beside the figure, and a copy draws nothing (F-145).
       One a link asked for is offered all the same. */
    const offered = (states, asked) => (states || []).filter(s => s === asked || !(/_ui$/.test(s) && states.includes(s.slice(0, -3))));
    /* Pure: a reading as the Chart writes it. A temperature is rounded as on
       every other page (DashUI.deg), anything else to one place. */
    function figure(v, temp) {
        if (v == null || !isFinite(v)) return "&mdash;";
        return temp ? root.DashUI.deg(v) : v.toFixed(1);
    }

    function Chart_(el) {
        el.innerHTML = `
            <section class="card">
                <div class="pickers">
                    <div><label for="c-dev">Device</label>
                        <input type="text" id="c-dev" list="c-devlist" placeholder="Start typing a device name&hellip;">
                        <datalist id="c-devlist"></datalist></div>
                    <div><label for="c-state">Recorded state</label>
                        <select id="c-state" disabled><option>&mdash;</option></select></div>
                </div>
                <div class="ranges d-choice" role="group" aria-label="How far back">
                    <button type="button" data-h="6" aria-pressed="false">6 hours</button>
                    <button type="button" data-h="24" aria-pressed="true">24 hours</button>
                    <button type="button" data-h="168" aria-pressed="false">7 days</button>
                    <button type="button" data-h="720" aria-pressed="false">30 days</button>
                </div>
                <div class="c-extras"></div>
                <div class="c-tools">
                    <button type="button" class="range-chip c-cmp" aria-pressed="false">Compare with the day before</button>
                    <button type="button" class="range-chip c-add">Add a reading</button>
                    <button type="button" class="range-chip c-dl" disabled>Download</button>
                </div>
            </section>
            <section class="card">
                <div class="chart-wrap" hidden><canvas role="img" aria-label="Readings of the chosen devices over the chosen time"></canvas></div>
                <div class="stats" aria-live="polite" hidden></div>
                <p class="empty c-empty">Choose a device above. Anything the SQL&nbsp;Logger records can be charted, going back months.</p>
            </section>`;
        const $ = (sel) => el.querySelector(sel);
        // dashboard.js declares IndigoAPI as a top-level class, which is shared
        // between classic scripts but never becomes a property of window.
        // eslint-disable-next-line no-undef
        const api = new (typeof IndigoAPI !== "undefined" ? IndigoAPI : root.IndigoAPI)();
        let DEVICES = [], byName = {}, chart = null, ready = null, wantState = null;
        const current = { id: 0, state: "", hours: 24, types: {} };
        // 3.104.0: the compare, up to two more readings, and what Download saves.
        const MAX_EXTRAS = 2;
        let compareOn = false, chartMode = "", lastExport = null;
        const extras = [];               // {id, state, types, states}
        // Request order. Replies render in the order they FINISH, and a
        // 30-day series takes 5-6 s against well under a second for 24 h, so an
        // older, slower reply used to land last and draw 30 days under a lit
        // 24 h chip, or one device's states under another device's name.
        // Every request takes a ticket; only the newest may paint.
        let drawSeq = 0, pickSeq = 0;
        const READING = "Reading the history\u2026";

        const prettyState = (s) => prettyFor(current.id, s);
        async function loadDevices() {
            DEVICES = (await api.getDevices()).slice().sort((a, b) => a.name.localeCompare(b.name));
            byName = {};
            $("#c-devlist").innerHTML = DEVICES.map(d => { byName[d.name] = d.id; return `<option value="${esc(d.name)}">`; }).join("");
        }
        /* The second card holds a chart with its figures, or one sentence. */
        function drawing(on) {
            $(".chart-wrap").hidden = $(".stats").hidden = !on;
            $(".c-empty").hidden = on;
        }
        function noChart(msg) {
            $(".c-empty").textContent = msg;
            drawing(false);
            if (chart) { chart.destroy(); chart = null; }
            chartMode = "";
            $(".stats").innerHTML = "";
            setExport(null);
        }
        /* While an answer is awaited: under the chart already drawn, else in its place. */
        function waiting() {
            if (chart) $(".stats").textContent = READING;
            else noChart(READING);
        }
        /* The figures under the chart, and the same in words for a screen reader (F-206). */
        function setFigures(hours, parts) {
            $(".stats").innerHTML = parts.join("");
            const said = Array.from($(".stats").children || []).map(s => s.textContent);
            $("canvas").ariaLabel = `${devName(current.id)}, the last ${hours <= 48 ? hours + " hours" : hours / 24 + " days"}. ${said.join(". ")}.`;
        }
        function setExport(x) {
            lastExport = x;
            $(".c-dl").disabled = !x;
        }
        function isTemp(id, state) { return isTemperature(DEVICES.find(d => d.id === id), state); }
        function devName(id) { return (DEVICES.find(d => d.id === id) || {}).name || ""; }
        function readingLabel(id, state, types) {
            const dev = DEVICES.find(d => d.id === id);
            const m = dev && dev.states && Object.keys(dev.states).find(k => k.toLowerCase().replace(/[^a-z0-9_]/g, "") === state);
            return (devName(id) || "Device " + id) + " " + (m || state);
        }
        async function pickDevice(id) {
            // Its own ticket (3.104.0): a draw started by the compare or an
            // extra reading must not strand this pick on "Loading". ++drawSeq
            // still stops any draw in flight from painting the old device, and
            // with no state chosen draw() does nothing until this pick ends.
            const seq = ++pickSeq;
            ++drawSeq;
            current.id = id;
            current.state = "";
            const sel = $("#c-state");
            sel.disabled = true;
            sel.innerHTML = "<option>Reading&hellip;</option>";
            waiting();
            try {
                const res = await api.getHistoryStates(id);
                if (seq !== pickSeq) return;            // a later pick owns the picker
                const states = offered(res.states, wantState);
                current.types = res.types || {};
                if (!states.length) throw new Error("nothing recorded");
                sel.innerHTML = states.map(s => `<option value="${esc(s)}">${esc(prettyState(s))}</option>`).join("");
                sel.disabled = false;
                const fav = (wantState && states.includes(wantState)) ? wantState
                          : states.find(s => /onoffstate|temperature|batterysoc|power|humidity|lux/.test(s));
                wantState = null;
                sel.value = fav || states[0];
                current.state = sel.value;
                draw();
            } catch (e) {
                if (seq !== pickSeq) return;
                sel.innerHTML = "<option>&mdash;</option>";
                noChart(/SQL Logger/.test(refusal(e)) ? "Charts need Indigo's SQL Logger plugin (it ships with Indigo; enable it from the Plugins menu). Everything else works without it."
                             // Nothing is known about the device until its history has been read.
                             : unread(e) ? `The history could not be read: ${why(e)}.`
                             : "Nothing recorded for that device: the SQL Logger may exclude it.");
            }
        }
        async function draw() {
            if (!current.id || !current.state) return;
            const seq = ++drawSeq;
            // What THIS request asked for, so the axis labels describe what is
            // drawn, not whatever the chips say by the time it paints.
            const hours = current.hours;
            waiting();
            // 3.104.0: the compare and any other readings come in alongside;
            // one of them failing never costs the main chart.
            const want = wanted();
            let res, more = [];
            try {
                const all = await Promise.all([api.getHistory(current.id, current.state, hours)].concat(
                    want.map(w => (w.kind === "cmp"
                        ? api.getHistory(current.id, current.state, hours, undefined, hours)
                        : api.getHistory(w.x.id, w.x.state, hours))
                        .catch(e => ({ __err: (e && e.message) || "no answer" })))));
                res = all[0]; more = all.slice(1);
            }
            catch (e) {
                if (seq !== drawSeq) return;
                noChart(`The history could not be read: ${why(e)}.`);
                return;
            }
            if (seq !== drawSeq) return;
            // To scale, and from the left edge to now (3.73.13). See chartSeries.
            const S = chartSeries(res, Date.now() / 1000);
            const pts = S.pts;
            if (!pts.length && !want.some(w => w.kind === "x")) {
                noChart("Nothing recorded in this range. Try a longer one.");
                return;
            }
            drawing(true);                              // on show before it is drawn: a hidden chart has no size
            if (want.length && (pts.length || want.some(w => w.kind === "x"))) { drawMulti(res, S, want, more, hours); return; }
            if (chart && chartMode !== "single") { chart.destroy(); chart = null; }
            chartMode = "single";
            const xy = k => pts.map(p => ({ x: p.t * 1000, y: p[k] }));
            const avg = pts.map(p => p.avg), mins = pts.map(p => p.min), maxs = pts.map(p => p.max);
            const tickAt = timeTicks(S.start * 1000, S.end * 1000);
            const css = getComputedStyle(document.documentElement);
            const accent = css.getPropertyValue("--accent").trim();
            const muted = css.getPropertyValue("--text-secondary");
            const grid = css.getPropertyValue("--border");
            // An on/off state has nothing between its two levels, so it is a
            // step with no min/max band.
            const isBool = (res.type || current.types[current.state]) === "bool";
            const opening = isBool && isOpening(DEVICES.find(d => d.id === current.id), current.state);
            const temp = isTemp(current.id, current.state);
            // A setting (res.held) holds until it is changed: a square step.
            const series = res.held
                ? [{ label: prettyState(current.state), data: xy("avg"), borderColor: accent, borderWidth: 2, pointRadius: 0,
                     stepped: "before", tension: 0, fill: false }]
                : isBool
                ? [{ label: prettyState(current.state), data: xy("avg").map(q => ({ x: q.x, y: drawnShare(q.y) })),
                     borderColor: accent, borderWidth: 2, pointRadius: 0,
                     stepped: "before", fill: true, backgroundColor: accent + "22" }]
                : [{ label: "max", data: xy("max"), borderWidth: 0, pointRadius: 0, fill: "+1", backgroundColor: accent + "22" },
                   { label: "min", data: xy("min"), borderWidth: 0, pointRadius: 0, fill: false },
                   { label: prettyState(current.state), data: xy("avg"), borderColor: accent, borderWidth: 2, pointRadius: 0,
                     tension: 0.25, fill: false }];
            chart = root.DashUI.chartRender($("canvas"), {
                type: "line",
                data: { datasets: series },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: "index", intersect: false },
                    plugins: { legend: { display: false },
                               tooltip: { callbacks: Object.assign({ title: items => {
                                   const d = new Date(items[0].parsed.x);
                                   return (hours <= 48 ? "" : dayOf(d) + " ") + clock(d); } },
                                   isBool ? { label: ctx => (ctx.parsed.y == null ? "no record"
                                       : ctx.dataset.label + ": " + slotWord(ctx.parsed.y, opening)) }
                                       : temp ? { label: ctx => (ctx.parsed.y == null ? "no reading"
                                           : ctx.dataset.label + ": " + root.DashUI.deg(ctx.parsed.y)) } : {}) } },
                    scales: {
                        // A real time axis: every hour the same width. It was
                        // one equal step per recorded point, so a quiet six
                        // hours and a busy six minutes took the same room.
                        x: { type: "linear", min: S.start * 1000, max: S.end * 1000,
                             grid: { display: false },
                             afterBuildTicks: axis => { axis.ticks = tickAt.map(v => ({ value: v })); },
                             ticks: { color: muted, autoSkip: true, autoSkipPadding: 12, maxRotation: 0,
                                      callback: v => { const d = new Date(v); return hours <= 48 ? clock(d) : dayOf(d); } } },
                        y: isBool ? { min: 0, max: 1, ticks: { stepSize: 1, color: muted, callback: v => scaleWords([opening])[v ? "on" : "off"] }, grid: { color: grid } }
                                  : { ticks: { color: muted }, grid: { color: grid } },
                    },
                },
            });
            const known = (a) => a.filter(v => v != null && isFinite(v));
            const lo = known(mins).length ? Math.min(...known(mins)) : null;
            const hi = known(maxs).length ? Math.max(...known(maxs)) : null;
            const last = S.latest ? S.latest.v : null;
            // The last figure is the last one RECORDED; say how long ago.
            const sinceTxt = (S.lastAt && root.DashUI.ago) ? `, recorded ${esc(root.DashUI.ago(Math.max(0, (S.end - S.lastAt) * 1000)))}` : "";
            if (isBool) {
                let did;
                if (res.onoff) {
                    did = onWords(res.onoff, opening);
                    did = did.charAt(0).toUpperCase() + did.slice(1);
                } else {                                  // an older plugin sends no totals
                    const share = onShare(pts);
                    const word = levelWords(opening)[1];
                    did = `${word.charAt(0).toUpperCase() + word.slice(1)} for <b>${share == null ? "&mdash;" : Math.round(share * 100) + "%"}</b> of the range`;
                }
                setFigures(hours, [`<span>Last <b>${last == null ? "&mdash;" : stateWord(last, opening)}</b>${sinceTxt}</span>`,
                    `<span>${did}</span>`]);
            } else {
                const f = v => figure(v, temp);
                setFigures(hours, [`<span>Latest <b>${f(last)}</b>${sinceTxt}</span>`, `<span>Lowest <b>${f(lo)}</b></span>`, `<span>Highest <b>${f(hi)}</b></span>`]);
            }
            // Download (3.104.0): what is drawn, the carried-in start and the
            // carried-on end included (a lamp on all week has no row today).
            const label = readingLabel(current.id, current.state);
            setExport({
                name: fileName(label, S.end),
                text: isBool
                    ? csvText([TIME_HEAD, "Time (UTC)", label + " (share of the time on, 0 to 1)"],
                              pts.map(p => [localStamp(p.t), utcStamp(p.t), p.avg]))
                    : csvText([TIME_HEAD, "Time (UTC)", label + " average", "Lowest", "Highest"],
                              pts.map(p => [localStamp(p.t), utcStamp(p.t), p.avg, p.min, p.max])),
            });
        }
        function wanted() {
            const w = [];
            if (compareOn) w.push({ kind: "cmp" });
            extras.forEach(x => { if (x.id && x.state) w.push({ kind: "x", x }); });
            return w;
        }
        // More than one series (3.104.0): every series on one time grid, so
        // the tooltip can line them up; each different state gets its own
        // axis, and the compare is the main reading's colour, dashed.
        function drawMulti(res, S, want, more, hours) {
            const css = getComputedStyle(document.documentElement);
            const cv = k => css.getPropertyValue(k).trim();
            const palette = [cv("--accent"), cv("--c-3"), cv("--c-4")];
            const muted = css.getPropertyValue("--text-secondary");
            const gridC = css.getPropertyValue("--border");
            const step = Number(res.bucketSeconds) || Math.max(60, Math.round(hours * 3600 / 240));
            // A setting's changes are drawn where they happened, so each is a
            // moment of its own: a short boost must not fall between two.
            const read = more.map(r => (!r || r.__err || r.ok === false ? null : chartSeries(r, Date.now() / 1000)));
            const moments = new Set(gridTimes(S.start, S.end, step));
            const addHeld = (reply, pts, shift) => {
                if (reply && reply.held) pts.forEach(p => { const t = p.t + shift; if (t > S.start && t < S.end) moments.add(t); });
            };
            addHeld(res, S.pts, 0);
            want.forEach((w, i) => { if (read[i]) addHeld(more[i], read[i].pts, w.kind === "cmp" ? compareShift(more[i], hours) : 0); });
            const times = [...moments].sort((a, b) => a - b);
            const mainBool = (res.type || current.types[current.state]) === "bool";
            const mainLabel = readingLabel(current.id, current.state);
            // Each series carries its own device id (review 16-12-2026): a
            // failed reading drops out of series but not of want, so the
            // axis titles were looked up by the wrong index.
            const opens = (id, state) => isOpening(DEVICES.find(d => d.id === id), state);
            const series = [{ id: current.id, label: mainLabel, state: current.state, bool: mainBool,
                              grid: onGrid(S.pts, times, 0), colour: palette[0], cmp: false,
                              held: !!res.held, total: res.onoff, latest: S.latest, opening: opens(current.id, current.state) }];
            const failed = [];
            let xi = 0;
            want.forEach((w, i) => {
                const r = more[i];
                const label = w.kind === "cmp" ? mainLabel + ", " + compareLabel(hours) : readingLabel(w.x.id, w.x.state);
                if (!r || r.__err || r.ok === false) {
                    failed.push(label + (r && r.__err ? " (" + why({ message: r.__err }) + ")" : ""));
                    return;
                }
                const S2 = read[i];
                if (w.kind === "cmp") {
                    series.push({ id: current.id, label, state: current.state, bool: mainBool,
                                  grid: onGrid(S2.pts, times, compareShift(r, hours)), colour: palette[0], cmp: true,
                                  held: !!r.held, total: r.onoff, opening: opens(current.id, current.state) });
                } else {
                    xi += 1;
                    series.push({ id: w.x.id, label, state: w.x.state, bool: (r.type || w.x.types[w.x.state]) === "bool",
                                  grid: onGrid(S2.pts, times, 0), colour: palette[xi] || palette[0], cmp: false,
                                  held: !!r.held, total: r.onoff, latest: S2.latest, opening: opens(w.x.id, w.x.state) });
                }
            });
            const axes = axisIds(series);
            const datasets = series.map((s, i) => ({
                label: s.label, data: s.grid.map(g => ({ x: g.t * 1000, y: s.bool && g.v != null ? drawnShare(g.v) : g.v })),
                borderColor: s.cmp ? s.colour + "dd" : s.colour, backgroundColor: s.colour,
                borderWidth: 2, borderDash: s.cmp ? [6, 4] : [], pointRadius: 0, fill: false,
                stepped: s.bool || s.held ? "before" : false, tension: s.bool || s.held ? 0 : 0.25, spanGaps: false,
                yAxisID: axes[i],
            }));
            const scales = {
                x: { type: "linear", min: S.start * 1000, max: S.end * 1000, grid: { display: false },
                     afterBuildTicks: axis => { axis.ticks = timeTicks(S.start * 1000, S.end * 1000).map(v => ({ value: v })); },
                     ticks: { color: muted, autoSkip: true, autoSkipPadding: 12, maxRotation: 0,
                              callback: v => { const d = new Date(v); return hours <= 48 ? clock(d) : dayOf(d); } } },
            };
            axes.forEach((id, i) => {
                if (scales[id]) return;
                const first = id === "y";
                // Each scale says whose it is, in that reading's colour (review).
                const tc = first ? muted : series[i].colour;
                const words = series[i].bool ? scaleWords(series.filter((s, j) => axes[j] === id).map(s => s.opening)) : null;
                const title = { display: true, text: words ? words.title : prettyFor(series[i].id, series[i].state), color: tc };
                scales[id] = series[i].bool
                    ? { position: first ? "left" : "right", min: 0, max: 1, title,
                        ticks: { stepSize: 1, color: tc, callback: v => words[v ? "on" : "off"] },
                        grid: first ? { color: gridC } : { drawOnChartArea: false } }
                    : { position: first ? "left" : "right", title, ticks: { color: tc },
                        grid: first ? { color: gridC } : { drawOnChartArea: false } };
            });
            if (chart && chartMode !== "multi") { chart.destroy(); chart = null; }
            chartMode = "multi";
            chart = root.DashUI.chartRender($("canvas"), {
                type: "line",
                data: { datasets },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: "index", intersect: false },
                    plugins: {
                        legend: { display: true, position: "bottom", labels: { color: muted, boxWidth: 18, boxHeight: 2 } },
                        tooltip: { callbacks: {
                            title: items => { const d = new Date(items[0].parsed.x); return (hours <= 48 ? "" : dayOf(d) + " ") + clock(d); },
                            label: ctx => {
                                const s = series[ctx.datasetIndex], v = ctx.parsed.y;
                                return s.label + ": " + (v == null ? "no reading" : s.bool ? slotWord(v, s.opening)
                                    : figure(v, isTemp(s.id, s.state)));
                            } } },
                    },
                    scales,
                },
            });
            const parts = series.map(s => {
                const m = timeMean(s.grid);
                const f = v => figure(v, isTemp(s.id, s.state));
                const last = s.latest ? s.latest.v : null;
                const what = !s.bool ? `averaged <b>${f(m)}</b>`
                    : s.total ? onWords(s.total, s.opening)
                    : `${levelWords(s.opening)[1]} for <b>${m == null ? "&mdash;" : Math.round(m * 100) + "%"}</b> of the time`;
                const now = s.cmp ? "" : s.bool ? `, now <b>${last == null ? "&mdash;" : stateWord(last, s.opening)}</b>`
                                               : `, latest <b>${f(last)}</b>`;
                return `<span>${esc(s.label)}: ${what}${now}</span>`;
            });
            if (failed.length) parts.push(`<span class="bad">Could not read ${esc(joinLabels(failed))}</span>`);
            setFigures(hours, parts);
            setExport({
                name: fileName(mainLabel, S.end),
                text: csvText([TIME_HEAD, "Time (UTC)"].concat(series.map(s => s.label + (s.bool ? " (share of the time on, 0 to 1)" : ""))),
                              times.map((t, j) => [localStamp(t), utcStamp(t)].concat(series.map(s => s.grid[j].v)))),
            });
        }
        function prettyFor(id, s) {
            const dev = DEVICES.find(d => d.id === id);
            const m = dev && dev.states && Object.keys(dev.states).find(k => k.toLowerCase().replace(/[^a-z0-9_]/g, "") === s);
            return (m || s).replace(/_/g, " ");
        }
        function paintExtras() {
            // A redraw keeps what is being typed and where (review): the
            // text lives in x.typed, and focus and caret are put back.
            const act = document.activeElement;
            const keep = act && act.id && $(".c-extras").contains(act)
                ? { id: act.id, a: act.selectionStart, b: act.selectionEnd } : null;
            $(".c-extras").innerHTML = extras.map((x, i) => `
                <div class="pickers c-extra" data-i="${i}">
                    <div><label for="c-xdev${i}">Another reading</label>
                        <input type="text" class="c-xdev" id="c-xdev${i}" list="c-devlist" placeholder="Start typing a device name&hellip;" value="${esc(x.typed != null ? x.typed : x.id ? devName(x.id) : "")}"></div>
                    <div><label for="c-xstate${i}">Recorded state</label>
                        <select class="c-xstate" id="c-xstate${i}"${x.states.length ? "" : " disabled"}>${x.states.length
                            ? x.states.map(s => `<option value="${esc(s)}"${s === x.state ? " selected" : ""}>${esc(prettyFor(x.id, s))}</option>`).join("")
                            : `<option>${x.loading ? "Reading&hellip;" : x.note ? esc(x.note) : "&mdash;"}</option>`}</select></div>
                    <div class="c-rm-wrap"><button type="button" class="range-chip c-rm" aria-label="Remove this reading">Remove</button></div>
                </div>`).join("");
            $(".c-add").disabled = extras.length >= MAX_EXTRAS;
            const back = keep && document.getElementById(keep.id);
            if (back) { back.focus(); try { if (keep.a != null) back.setSelectionRange(keep.a, keep.b); } catch (e) { /* a select has no caret */ } }
        }
        async function pickExtra(x, id) {
            x.typed = devName(id);
            x.id = id; x.states = []; x.state = ""; x.types = {}; x.note = ""; x.loading = true;
            paintExtras();
            let res = null, note = "Nothing recorded";
            try { res = await api.getHistoryStates(id); }
            catch (e) { if (unread(e)) note = "No answer"; }
            if (!extras.includes(x) || x.id !== id) return;      // removed or changed while it loaded
            x.loading = false;
            const states = offered(res && res.states);
            if (!states.length) { x.note = note; paintExtras(); draw(); return; }
            x.states = states; x.types = res.types || {};
            x.state = states.includes(current.state) ? current.state
                    : states.find(s => /onoffstate|temperature|batterysoc|power|humidity|lux/.test(s)) || states[0];
            paintExtras();
            draw();
        }
        function download(x) {
            // The byte-order mark makes a spreadsheet read the names as UTF-8.
            const blob = new Blob(["\ufeff" + x.text], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = x.name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
        }
        $("#c-dev").addEventListener("change", () => { const id = byName[$("#c-dev").value]; if (id) pickDevice(id); });
        $("#c-state").addEventListener("change", () => { current.state = $("#c-state").value; draw(); });
        el.querySelector(".ranges").addEventListener("click", e => {
            const chip = e.target.closest("button");
            if (!chip) return;
            el.querySelectorAll(".ranges button").forEach(c => c.setAttribute("aria-pressed", String(c === chip)));
            current.hours = parseFloat(chip.dataset.h);
            $(".c-cmp").textContent = "Compare with " + compareLabel(current.hours);
            draw();
        });
        $(".c-cmp").addEventListener("click", () => {
            compareOn = !compareOn;
            $(".c-cmp").setAttribute("aria-pressed", String(compareOn));
            draw();
        });
        $(".c-add").addEventListener("click", () => {
            if (extras.length >= MAX_EXTRAS) return;
            extras.push({ id: 0, state: "", types: {}, states: [] });
            paintExtras();
            const inp = $("#c-xdev" + (extras.length - 1));
            if (inp) inp.focus();
        });
        $(".c-dl").addEventListener("click", () => { if (lastExport) download(lastExport); });
        $(".c-extras").addEventListener("change", e => {
            const row = e.target.closest(".c-extra");
            if (!row) return;
            const x = extras[Number(row.dataset.i)];
            if (!x) return;
            if (e.target.classList.contains("c-xdev")) {
                const id = byName[e.target.value];
                x.typed = e.target.value;
                if (id) pickExtra(x, id);
            } else if (e.target.classList.contains("c-xstate")) {
                x.state = e.target.value;
                draw();
            }
        });
        $(".c-extras").addEventListener("input", e => {
            const row = e.target.closest(".c-extra");
            if (row && e.target.classList.contains("c-xdev") && extras[Number(row.dataset.i)]) extras[Number(row.dataset.i)].typed = e.target.value;
        });
        $(".c-extras").addEventListener("click", e => {
            const b = e.target.closest(".c-rm");
            if (!b) return;
            const i = Number(b.closest(".c-extra").dataset.i);
            const had = extras[i] && extras[i].id && extras[i].state;
            extras.splice(i, 1);
            paintExtras();
            $(".c-add").focus();                 // the row and its button are gone (review)
            if (had) draw();
        });
        const FIRST = $(".c-empty").textContent;
        let again = null, linked = null, lost = false;         // asking again, for which device, and whether the list has failed
        const enough = () => { if (again) again.stop(); again = null; };
        return {
            /* A list that did not come is asked for again while the chart is
               open: it used to stay lost until the reader left and came back. */
            show() {
                if (ready) return;
                ready = loadDevices().then(() => { if (lost) { lost = false; enough(); noChart(FIRST); } }, e => {
                    ready = null; lost = true;
                    noChart(`The device list could not be read: ${why(e)}. Trying again.`);
                    if (!again) again = root.DashUI.poll(() => (linked ? this.open(...linked) : this.show()), 30000, { immediate: false });
                });
            },
            hide() { enough(); },
            /** Open with a device (and optionally a state) already chosen. */
            async open(deviceId, state) {
                linked = [deviceId, state];
                this.show();
                await ready;
                const d = DEVICES.find(x => x.id === deviceId);
                if (!d) { if (DEVICES.length) noChart("That device is not in the list. Choose another above."); return; }
                linked = null;
                wantState = String(state || "").toLowerCase().replace(/[^a-z0-9_]/g, "") || null;
                $("#c-dev").value = d.name;
                pickDevice(deviceId);
            },
        };
    }

    // ── Diary ──────────────────────────────────────────────────────────
    // The notable lines from the event log: locks and door codes, doors,
    // leaks, plugin restarts. Errors live on the System page, not here.
    /* Pure: a log line without the node number only Z-Wave needs (F-145). */
    const diaryWords = (msg) => String(msg == null ? "" : msg).replace(/\s*\[Node:? \d+\]/gi, "");
    /* Pure: the picture for a line's kind. */
    function diaryIcon(e) {
        const m = String(e.msg || "");
        if (e.cat === "lock") return /garage door/i.test(m) ? "garage" : "lock";
        if (e.cat === "safety") return /leak|flood|water/i.test(m) ? "drop" : /power ?cut/i.test(m) ? "bolt" : "alert";
        return e.cat === "system" ? "gear" : "clock";
    }
    function Diary(el, setStatus) {
        let poller = null, read = null;
        el.innerHTML = `<section class="card">
            <h2>House diary<small>Locks, the garage door, leaks and alarms, and plugin restarts. Newest first.</small></h2>
            <div class="d-body"><div class="loading"><div class="spinner"></div><p>Reading the diary&hellip;</p></div></div></section>`;
        const body = el.querySelector(".d-body");
        const times = (n) => (n > 2 ? `, ${n} times` : n === 2 ? ", twice" : "");
        async function load() {
            try {
                const d = await root.DashUI.message("activityFeed");
                const diary = (d && d.diary) || [], from = esc(timeWords((d && d.diaryFrom) || ""));      // "" is exactly the whole day (F-165)
                body.innerHTML = diary.length ? diary.map(e => `<div class="row"><span class="rt">${esc(timeWords(e.time))}</span>${I(diaryIcon(e))}
                        <div class="bd">${esc(diaryWords(e.msg))}<div class="s">${esc(e.src === "Application" ? "Indigo" : e.src)}${times(e.count)}</div></div></div>`).join("") + (from && `<p class="empty">Goes back to ${from}.</p>`)
                    : `<p class="empty">Nothing ${from ? "since " + from : "today"}. A lock, the garage door, a leak, an alarm or a plugin restart shows here.</p>`;
                read = { builtAt: Date.now() / 1000 };
                setStatus("", read);
            } catch (e) {
                // Lines already read stay, and the page says they are out of date.
                if (read) return setStatus("", read, true);
                body.innerHTML = `<p class="empty">The diary could not be read: ${esc(why(e))}.</p>`;
            }
        }
        return {
            show() { if (read) setStatus("", read); if (!poller) poller = root.DashUI.poll(load, 30000); },
            hide() { if (poller) { poller.stop(); poller = null; } },
        };
    }

    // chartSeries is shared with the Meter page: one rule for what a reading holds.
    root.TimelineViews = { nights: Nights, chart: Chart_, diary: Diary, chartSeries, why,
                           _t: { presenceAge, isTemperature, chartSeries, onShare, timeTicks, compareLabel, compareShift, gridTimes,
                                 onGrid, timeMean, axisIds, csvCell, csvText, localStamp, utcStamp, fileName,
                                 spanWords, isOpening, onWords, scaleWords,
                                 clockWords, timeWords, offered, diaryWords, diaryIcon } };
})(typeof window !== "undefined" ? window : globalThis);
