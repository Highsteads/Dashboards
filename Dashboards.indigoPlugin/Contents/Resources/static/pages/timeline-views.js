/*
  Filename:    timeline-views.js
  Description: The History section's pages, all in timeline.html: what the Day
               says (its drawing is in the page), and three pages whole:
                 Nights — per-night presence-sensor tracks (was presence.html)
                 Chart  — graph any recorded state (was history.html, "Graphs")
                 Diary  — locks, doors, leaks and restarts (was Activity's diary)
               Each is given its place on the page, live(read, failed) for the
               frame's "Live, 6:48pm", and answer({over, h1, line, wrong}) for the
               sentence at the top. Every time is the house's.
  Author:      CliveS & Claude Opus 5.6
  Date:        24-12-2026
  Version:     2.0 (3.114.0: each page opens with its answer; the Chart is drawn by
               dashboards-charts.js, one for each unit; the Diary goes back)
               1.2 (22-12-2026), 1.1 (3.104.0), 1.0 (3.33.0)
*/
(function (root) {
    "use strict";

    const I = (n) => (root.DashIcons ? root.DashIcons.svg(n) : "");
    const esc = (s) => root.DashUI.esc(s);
    const pad = (n) => String(n).padStart(2, "0");

    // ── words ──────────────────────────────────────────────────────────
    const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
    const numberWord = (n) => WORDS[n] || String(n);
    const timesWord = (n) => (n === 1 ? "once" : n === 2 ? "twice" : numberWord(n) + " times");
    const some = (n, one, more) => numberWord(n) + " " + (n === 1 ? one : more || one + "s");
    const cap = (s) => { s = String(s || ""); return /^[a-z][A-Z]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1); };
    function joinLabels(names) {
        if (names.length <= 1) return names[0] || "";
        if (names.length === 2) return `${names[0]} and ${names[1]}`;
        return names.slice(0, -1).join(", ") + ` and ${names[names.length - 1]}`;
    }
    /* A name inside a sentence, as Home says it: "the kitchen window", "Alex's window". */
    function inSentence(name) {
        const words = String(name || "").trim().split(/\s+/), owned = /['\u2019]s$/i.test(words[0]);
        const text = words.map(w => (/['\u2019]s$/i.test(w) || (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)) ? w : w.toLowerCase())).join(" ");
        return owned || /^the\s|\s\d+$/i.test(text) ? text.replace(/ (?=\d+$)/, "\u00a0") : "the " + text;          // "bedroom 1" has a name, not a "the"
    }
    const whose = (name) => cap(inSentence(name)) + (/s$/i.test(name) ? "\u2019" : "\u2019s");
    /* A device's name without the word for what it is: "Hall Presence Sensor" is Hall. */
    const shortName = (n) => String(n).replace(/\s+(Presence Sensor|Motion Sensor|Contact Sensor|Sensor|Radiator|Light|Lights|Plug)$/i, "").trim() || String(n);

    /* Pure: a time as a person says it: "6:48pm", "4pm", "noon", "midnight". */
    function clockWords(h, m) {
        if (!m && h % 12 === 0) return h ? "noon" : "midnight";
        return ((h % 12) || 12) + (m ? ":" + pad(m) : "") + (h < 12 ? "am" : "pm");
    }
    /* Pure: the same for a time the server wrote, its day kept: "Mon 14:01" is "Mon 2:01pm". */
    function timeWords(s) {
        return String(s == null ? "" : s).replace(/(\d{1,2}):(\d\d)/, (all, h, m) => clockWords(+h, +m));
    }
    /* A minute of the day, cut to the minute as a clock shows it and as the Diary writes it: 12:07 and a half is 12:07pm. */
    function minuteWords(min) {
        const m = Math.floor(Math.max(0, Math.min(1440, min)));
        return clockWords(Math.floor(m / 60) % 24, m % 60);
    }
    /* "3 hours 5 minutes", and "8h 10m" where there is no room for it. */
    const minutesWords = (m) => spanWords(Math.round(m) * 60);
    const short = (m) => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? h + "h " + mm + "m" : h + "h") : mm + "m"; };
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

    // ── days, as "2026-12-24": the house's own, whatever clock the reader's has ─
    const houseDay = () => root.DashUI.serverNow().ymd;
    const dayAfter = (ymd, n) => new Date(Date.parse(ymd) + n * 86400000).toISOString().slice(0, 10);
    const daysAgo = (ymd) => Math.round((Date.parse(houseDay()) - Date.parse(ymd)) / 86400000);
    const yearOf = (ymd) => root.DashUI.yearTail(ymd.slice(0, 4));
    // The year when it is another one, but never after a day of the week alone: "since Tuesday 2026".
    const dateWords = (ymd, form) => new Date(ymd + "T12:00:00Z").toLocaleDateString("en-GB", Object.assign({ timeZone: "UTC" }, form || { weekday: "long", day: "numeric", month: "long" })).replace(",", "") + (form && !form.month ? "" : yearOf(ymd));
    const shortDate = (ymd) => dateWords(ymd, { weekday: "short", day: "numeric", month: "short" });
    const whenDay = (ymd) => ["today", "yesterday"][daysAgo(ymd)] || "on " + dateWords(ymd);
    /* A date from an address, or "" where it is none, or one that has not begun. */
    function dayAsked(s) {
        s = String(s || "");
        const there = /^20\d\d-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;
        return there && s <= houseDay() ? s : "";
    }
    /* Which day: an arrow to each side, a date to pick, and Today on any other. */
    function dayRow(box, pick) {
        box.className = "t-when";
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", "Which day");
        box.innerHTML = `<button type="button" class="d-btn t-step" id="prev" aria-label="The day before">${I("back")}</button>`
            + `<input type="date" class="d-btn" id="date" aria-label="Another day" min="2010-01-01">`
            + `<button type="button" class="d-btn t-step" id="next" aria-label="The day after">${I("next")}</button>`
            + `<button type="button" class="d-btn" id="today" hidden>Today</button>`;
        const [prev, date, next, now] = ["prev", "date", "next", "today"].map(id => box.querySelector("#" + id));
        let on = "";
        function paint(ymd) {
            const today = houseDay();
            on = ymd;
            if (document.activeElement !== date) date.value = ymd;
            date.setAttribute("max", today);
            if (ymd === today && [now, next].includes(document.activeElement)) prev.focus();      // the button goes with the press
            next.disabled = ymd >= today;
            now.hidden = ymd === today;
        }
        prev.addEventListener("click", () => pick(dayAfter(on, -1)));
        next.addEventListener("click", () => { if (on < houseDay()) pick(dayAfter(on, 1)); });
        now.addEventListener("click", () => pick(houseDay()));
        // A year that is half typed is no day yet, and what was typed stays until the box is left.
        date.addEventListener("change", () => { const d = dayAsked(date.value); if (d && d !== on) pick(d); });
        date.addEventListener("blur", () => { date.value = on; });
        return paint;
    }
    /* Kept in the address, so that a link, a reload and Back show the same. */
    function keep(changes) {
        const q = new URLSearchParams(root.location.search);
        Object.keys(changes).forEach(k => { if (changes[k]) q.set(k, changes[k]); else q.delete(k); });
        const text = q.toString().replace(/%3A/g, ":");
        root.history.replaceState(null, "", root.location.pathname + (text ? "?" + text : ""));
    }

    // ── when a question is not answered ────────────────────────────────
    /* One count of refusals for the whole page: three running and the device is
       led to pairing, as on the other pages. That this is shown only at home is
       no refusal of the key, and the sentence says it (trouble). */
    let strikes = null;
    const refusals = () => strikes || (strikes = root.DashUI.authStrikes({ onRefused() { /* said in the sentence */ } }));
    async function ask(name, body, opts) {
        try {
            const got = await root.DashUI.message(name, body, opts);
            refusals().ok();
            return got;
        } catch (e) {
            if (e && (e.status === 401 || e.status === 403)) refusals().fail(e);
            throw e;
        }
    }
    /* Pure: why, for the end of a sentence. */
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
    const NO_LOGGER = { h1: "Nothing can be shown of the past", line: "Indigo\u2019s SQL Logger is not recording. It comes with Indigo; turn it on in the Plugins menu." };
    /* The sentence for the top of the page. what: "The day", "The history". */
    function trouble(e, what) {
        const said = refusal(e), b = (e && e.body) || {};
        if (b.reason === "reflector_blocked") return { h1: "This is shown only at home", line: "Or over Tailscale." };
        if (/^SQL Logger database not found/.test(said || (e && e.message))) return Object.assign({ wrong: true }, NO_LOGGER);
        if (/^(no log is kept for|that day has not started)/.test(said)) return { h1: cap(said).replace(/\.?$/, "."), line: "" };
        return { h1: `${what} could not be read`, line: cap(why(e)) + ".", wrong: true };
    }
    /* Waited for: nothing for two seconds, then what is going on. */
    function patience(answer, words) {
        const t = root.setTimeout(() => answer({ line: words }), 2000);
        return () => root.clearTimeout(t);
    }

    // ── Day: what it says ──────────────────────────────────────────────
    // A day is what the plugin sends: lanes of devices, each with the spans of
    // minutes it was on, open, seen or heating, and the battery's and the sun's
    // figures. limit is how far it was read. A span that begins at midnight was
    // there already, so it is no opening of that day (3.114.0). They come to a
    // tenth of a minute, so a door open for two seconds has the same beginning and
    // end. It was opened all the same: the count, the total, the words and the bars
    // all go by known(), which leaves out only what begins after the day was read.
    const known = (dev, limit) => dev.spans.filter(s => s[0] < limit || s[0] === 0).map(s => [s[0], Math.min(s[1], limit), s[1]]);
    const begun = (dev, limit) => known(dev, limit).filter(s => s[0] > 0).length;
    const DID = { lights: "switched on", doors: "opened", heating: "heated" };
    // Somebody seen and a radiator warm at midnight are part of the day; a lamp that burned is not switched on.
    const counts = (key, dev, limit) => (key === "doors" || key === "lights" ? begun(dev, limit) > 0 : known(dev, limit).length > 0);
    const ALREADY = { doors: "already open", lights: "already on" };
    // A freezer's door that somebody put among a room's windows has its bar here, but it is no door of the house.
    const cold = (dev) => !!(root.DashTile && root.DashTile.keepsCold && root.DashTile.keepsCold(dev.name));
    const houseDoors = (lane) => lane.devices.filter(d => !cold(d));
    // Some sensors see vehicles, and a sentence that counts one of those does not say somebody.
    const sawWhat = (list) => (list.some(d => /\b(vehicle|car)s?\b/i.test(d.name || "")) ? "somebody or a vehicle" : "somebody");
    /* What stands under a lane's name: "5 opened", "1 already open", "4 opened, 1 freezer". */
    function laneCount(lane, limit) {
        const list = lane.key === "doors" ? houseDoors(lane) : lane.devices, some = lane.devices.length - list.length;
        const n = list.filter(d => counts(lane.key, d, limit)).length, was = list.filter(d => known(d, limit).length).length - n;
        if (lane.key === "presence") return n + (n === 1 ? " sensor" : " sensors") + " saw " + sawWhat(list.filter(d => counts("presence", d, limit)));      // twenty sensors are not twenty people
        const kinds = lane.devices.filter(d => !list.includes(d)).every(d => /freezer/i.test(d.name)) ? "freezer" : "fridge or freezer";
        return [n && n + " " + (DID[lane.key] || "used"), was && was + " " + (ALREADY[lane.key] || "already"), some && some + " " + kinds].filter(Boolean).join(", ");
    }
    /* Pure: what a span that was running at midnight has behind it. {when: "25
       Nov", old}. old once the last recorded change is over a week before the
       day shown: then it more likely stopped being recorded while it was on. */
    const CARRY_OLD_DAYS = 7;
    function carriedSince(dev, dayStartS) {
        const since = Number(dev && dev.onSince), first = dev && dev.spans && dev.spans[0];
        if (!(since > 0) || !first || first[0] !== 0 || !(dayStartS > since)) return { when: "", old: false };
        const then = root.DashUI.houseDate(since * 1000);
        return { when: then.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + root.DashUI.yearTail(then.getFullYear()), old: (dayStartS - since) / 86400 > CARRY_OLD_DAYS,
                 ymd: root.DashUI.serverNow(since * 1000).ymd };
    }
    /* A device's day in words: "7:10am to 7:25am, 4:21pm to 4:23pm". A span that
       runs to where the day was read has a beginning alone. */
    function spansWords(dev, limit) {
        return known(dev, limit).map(([a, end, b]) => {
            const from = minuteWords(a), to = minuteWords(end);
            if (a === 0 && b >= limit) return limit < 1440 ? "all day so far" : "all day";
            if (b >= limit) return limit < 1440 ? "from " + from : from + " to midnight";
            return a === 0 ? "until " + to : from === to ? "at " + from : from + " to " + to;
        });
    }
    /* "31 times, 4 hours 10 minutes in all". */
    function spansTotal(dev, limit) {
        const all = known(dev, limit);
        return cap(timesWord(all.length)) + ", " + minutesWords(all.reduce((sum, s) => sum + s[1] - s[0], 0)) + " in all";
    }
    const wattWords = (w) => (w >= 1000 ? (w / 1000).toFixed(1) + " kW" : Math.round(w) + " W");
    const ends = (points, key) => points.filter(p => p[key] != null).map(p => ({ m: p.m, v: p[key + "End"] != null ? p[key + "End"] : p[key], mid: p[key] }));
    /* When the sun gave power. Never how much at most: a point is the average of
       its five minutes, and the Solar page has the highest reading itself. A day
       whose first figure is high was not dark before it: that part was missed. */
    const MORNING_MISSED_W = 250;
    function sunWords(points, limit) {
        const sun = points.filter(p => p.pv != null), lit = sun.filter(p => p.pv > 0 || p.pvEnd > 0), first = lit[0], last = lit[lit.length - 1], GAP = 30;
        if (!sun.length) return "";
        if (!first) return "No solar.";
        const before = sun.filter(p => p.m < first.m).pop(), dark = sun.find(p => p.m > last.m);
        const from = (!before || first.m - before.m > GAP) && first.pv >= MORNING_MISSED_W ? "" : minuteWords(first.m);
        // Where nothing was written down after it, nobody knows when it stopped.
        const over = dark ? (dark.m - last.m > GAP ? null : dark.m) : last.pvEnd === 0 ? Math.min(last.m + 5, limit) : null;
        if (over === null) return from ? `Solar ${limit < 1440 && !dark ? "since" : "from"} ${from}.` : "";
        return from ? `Solar from ${from} to ${minuteWords(over)}.` : `Solar until ${minuteWords(over)}.`;
    }
    /* What the picture under the lanes shows and the sentence at the top has not
       said (F-206): the battery's highest and lowest, and when there was sun. */
    function energyWords(points, limit) {
        const soc = ends(points || [], "soc"), pc = v => Math.round(v) + "%", more = [];
        if (soc.length) {
            const a = soc[0], b = soc[soc.length - 1];
            const top = soc.reduce((x, y) => (y.mid > x.mid ? y : x)), low = soc.reduce((x, y) => (y.mid < x.mid ? y : x));
            if (top.mid - Math.max(a.mid, b.v) >= 1) more.push(`highest ${pc(top.mid)} at ${minuteWords(top.m)}`);
            if (Math.min(a.mid, b.v) - low.mid >= 1) more.push(`lowest ${pc(low.mid)} at ${minuteWords(low.m)}`);
        }
        return [more.length ? `Battery ${more.join(", ")}.` : "", sunWords(points || [], limit)].filter(Boolean).join(" ");
    }
    /* Pure: the day the history was last written to, where the day shown began
       after it and nothing of that day is known; else "". A day of silence is old:
       the SQL Logger writes a line for something every minute or so. */
    function lastWritten(day, ymd) {
        const age = Number(day && day.historyAgeSeconds), at = Number(day && day.builtAt) || Date.now() / 1000;
        if (!(age > 86400)) return "";
        const last = root.DashUI.serverNow((at - age) * 1000).ymd;
        return last < ymd ? last : "";
    }
    const sinceDay = (ymd) => (daysAgo(ymd) === 1 ? "yesterday" : daysAgo(ymd) < 7 ? dateWords(ymd, { weekday: "long" }) : dateWords(ymd, { day: "numeric", month: "long" }));
    /* The day in a sentence, and a line under it. */
    function dayAnswer(day, ymd, limit) {
        const lane = key => { const l = (day.lanes || []).find(x => x.key === key); return l && (l.devices.length || l.has > 0) ? l : null; };
        const when = whenDay(ymd), today = daysAgo(ymd) === 0, points = (day.energy && day.energy.points) || [], out = [], line = [];
        const doors = lane("doors"), lights = lane("lights"), n = (l, k) => (l ? l.devices.filter(d => counts(k, d, limit)).length : 0), stopped = lastWritten(day, ymd);
        if (stopped) return { h1: `Nothing has been recorded since ${sinceDay(stopped)}.`, line: "" };
        const warm = n(lane("heating"), "heating"), seen = n(lane("presence"), "presence");
        if (!(day.lanes || []).some(l => l.devices.length) && !points.length) return { h1: `Nothing ${when === "today" ? "has been recorded yet today" : "was recorded " + when}.`, line: "" };
        if (doors) {
            const opened = houseDoors(doors).filter(d => counts("doors", d, limit)), k = opened.length, one = k === 1 && opened[0];
            out.push(one ? `${cap(inSentence(shortName(one.name)))} was opened ${timesWord(begun(one, limit))} ${when}`
                : k ? `${cap(numberWord(k))} doors and windows were opened ${when}` : `No door or window was opened ${when}`);
        } else if (lights) {
            const k = n(lights, "lights");
            out.push(k ? `${cap(some(k, "light"))} ${k === 1 ? "was" : "were"} switched on ${when}` : `No light was switched on ${when}`);
        } else if (seen) out.push(`${cap(some(seen, "sensor"))} saw ${sawWhat(lane("presence").devices.filter(d => counts("presence", d, limit)))} ${when}`);
        if (warm) out.push(`${out.length ? numberWord(warm) : cap(numberWord(warm))} radiator${warm === 1 ? "" : "s"} heated${out.length ? "" : " " + when}`);
        const soc = ends(points, "soc");
        if (soc.length > 1) {
            const a = Math.round(soc[0].mid), b = Math.round(soc[soc.length - 1].v);
            const all = soc.flatMap(p => [Math.round(p.mid), Math.round(p.v)]), still = Math.min(...all) === Math.max(...all);
            line.push(still ? `The battery ${today ? "has stood" : "stood"} at ${a}%${today ? "" : " all day"}.` : a === b ? `The battery began at ${a}%, and ${today ? "stands there again" : "ended there"}.` : `The battery went from ${a}% to ${b}%.`);
        }
        if (doors) {
            const most = houseDoors(doors).map(d => ({ d, n: begun(d, limit) })).sort((a, b) => b.n - a.n);
            if (most.length > 1 && most[1].n && most[0].n > 1 && most[0].n > most[1].n) line.push(`${cap(inSentence(shortName(most[0].d.name)))} was opened most, ${timesWord(most[0].n)}.`);
            // One that stood open the whole time is told apart. One that has said nothing for over a week may only have stopped saying.
            const start = root.DashUI.serverTime(ymd + " 00:00") / 1000, stood = doors.devices.filter(d => d.spans.length === 1 && d.spans[0][0] === 0 && d.spans[0][1] >= limit && !carriedSince(d, start).old);
            if (stood.length === 1) {
                const since = carriedSince(stood[0], start).ymd, name = cap(inSentence(shortName(stood[0].name)));
                line.push(today && since ? `${name} has been open since ${sinceDay(since)}.` : `${name} ${today ? "has been" : "was"} open all day.`);
            } else if (stood.length) line.push(`${cap(numberWord(stood.length))} ${today ? "have been" : "were"} open all day.`);
        }
        return { h1: out.length ? out.join(", and ") + "." : `Nothing was on or open ${when}.`, line: line.join(" ") };
    }

    // ── Nights ─────────────────────────────────────────────────────────
    // Presence_Watch.py builds these from the SQL Logger history: one card
    // per room it watches, with a track per sensor, a combined track that
    // turns amber wherever the sensors disagree, and a movement strip.
    /* Pure: is the presence file old? Presence_Watch.py writes it every five
       minutes; three missed runs and it has stopped. {old, words}. */
    const PRESENCE_OLD_S = 15 * 60;
    function presenceAge(data) {
        const age = Number(data && data.ageSeconds);
        if (!(age > PRESENCE_OLD_S)) return { old: false, words: "" };
        const g = String((data && data.generatedLocal) || "");
        const when = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(g) ? dateWords(g.slice(0, 10)) + " at " + timeWords(g.slice(11, 16)) : "";
        return { old: true, words: "Last built " + (when || "some time ago") + "; the presence watch has stopped" };
    }
    /* When the file was written, in seconds; 0 when it does not say. */
    function writtenAt(data) {
        if (data.ageSeconds != null && Number(data.ageSeconds) >= 0) return Date.now() / 1000 - Number(data.ageSeconds);
        return root.DashUI.serverTime(data.generatedLocal) / 1000 || 0;
    }
    // The file counts real minutes from the start of the window. On the two
    // nights the clocks change it says where, and by how much. Cut to the
    // minute, as minuteWords does for the Day and as the Diary writes it.
    function nightMinute(room, m, night) {
        const c = night && night.clock;
        return (((Math.floor(room.window.startMinOfDay + m + (c && m >= c.changeMin ? c.shiftMin : 0))) % 1440) + 1440) % 1440;
    }
    const nightClock = (room, m, night) => minuteWords(nightMinute(room, m, night));
    const nightSpan = (room, night) => (night && night.spanMin) || room.window.spanMin;
    /* How many times in a night one sensor lost somebody another still saw. The
       script lists the three longest of two minutes or more, so the rest are
       counted from the bar: every stretch that not all of them saw (F-167). */
    function dropoutCount(night) {
        const listed = (night.dropouts || []).length;
        return listed < 3 ? listed : Math.max(listed, ((night.both || {}).amber || []).filter(s => s[1] - s[0] >= 2).length);
    }
    /* Pure: the whole hours of a night, thinned so that they stand as far apart
       as their words need and always evenly. width: of the bars, and type: how
       large the words are, in pixels ("midnight" is 4.1 of it, "10pm" 2.7, "8pm"
       2.1, and the gap .6). The first and the last word stand inside the bar's ends. */
    const markSide = at => (at < 3 ? 0 : at > 97 ? 1 : .5);
    function hourMarks(room, night, width, type) {
        const span = nightSpan(room, night), all = [];
        for (let o = 0; o <= span; o++) if (nightMinute(room, o, night) % 60 === 0) all.push(o);
        const every = step => {
            // By the clock: 10pm, midnight, 2am.
            const first = Math.max(0, all.slice(0, step).findIndex(o => nightMinute(room, o, night) / 60 % step === 0));
            return all.filter((o, i) => i >= first && (i - first) % step === 0).map(o => ({ at: 100 * o / span, words: nightClock(room, o, night) }));
        };
        const px = type || 12, long = m => ({ 3: 2.1, 4: 2.7 }[m.words.length] || 4.1) * px, left = m => m.at / 100 * width - long(m) * markSide(m.at);
        const clear = list => list.every((m, i) => !i || left(m) - left(list[i - 1]) - long(list[i - 1]) >= .6 * px);
        return every([1, 2, 3, 4, 6].find(k => clear(every(k))) || 12);
    }
    /* A night still being watched is tonight after midnight too, until 5am: from then on people call it last night. */
    const MORNING = 300;
    function isTonight(data, ymd, stale) {
        const ago = daysAgo(ymd), runs = !stale && Object.values(data.rooms || {}).some(r => r.byDate[ymd] && r.byDate[ymd].live);
        return ago === 0 || (ago === 1 && runs && root.DashUI.serverNow().min < MORNING);
    }
    /* The night in a sentence: the room that somebody sleeps in where there is one. Never good or bad: it is a sensor.
       What the script calls settled is the start of the first stay of half an hour or more, and a wakeup is three
       minutes or more with nobody seen. It knows of the room and not of the bed, so neither does the page. */
    const OUT_TOLD = 10;                    // minutes with nobody seen, from which they are worth a sentence
    function nightAnswer(data, ymd, stale) {
        const rooms = Object.keys(data.rooms || {}).map(k => data.rooms[k]), later = isTonight(data, ymd, stale);
        const when = later ? "Tonight" : daysAgo(ymd) === 1 ? "Last night" : "On " + dateWords(ymd);
        const had = rooms.filter(r => r.byDate[ymd]).map(r => ({ r, n: r.byDate[ymd] }));
        // A sensor that has sent nothing has not seen an empty room.
        const sum = (list, of) => list.reduce((n, x) => n + of(x), 0), told = x => x.n.summary.reportingCount ?? 1, there = x => Math.max(told(x), x.n.summary.sensorCount ?? (x.r.sensorOrder || []).length);
        const reported = sum(had, told), sensors = sum(had, there), few = reported && reported < sensors ? `${cap(numberWord(reported))} of ${numberWord(sensors)} sensors reported.` : "";
        // A room that has emptied since is told with the time it did: "has been" would have somebody sitting there now.
        const left = x => x.n.live && !stale && x.n.summary.openAtEnd === false && x.n.summary.lastClearMin != null;
        const stay = x => `omebody ${x.n.live && !stale && !left(x) ? "has been" : "was"} in ${inSentence(x.r.title)} for ${minutesWords(x.n.summary.occMin)}${left(x) ? ", until " + nightClock(x.r, x.n.summary.lastClearMin, x.n) : x.n.live && !stale ? " so far" : ""}`;
        if (!had.length) {
            const begins = rooms.map(r => `${inSentence(r.title)} from ${timeWords(r.window.start)}`);
            return { h1: later ? "Nothing yet for tonight." : `Nothing was recorded ${when === "Last night" ? "last night" : when.replace("On", "on")}.`,
                     line: begins.length ? cap(joinLabels(begins.map((t, i) => (i ? t : t.replace(" from", " is watched from"))))) + "." : "" };
        }
        const now = later && had.some(x => x.n.live) && !stale, then = when.charAt(0).toLowerCase() + when.slice(1);
        if (!reported) return { h1: now ? "No sensor has reported yet tonight." : `No sensor reported ${then}.`, line: "" };
        const bed = had.find(x => x.n.sleep), others = had.filter(x => x !== bed && x.n.summary.occMin).sort((a, b) => b.n.summary.occMin - a.n.summary.occMin);
        if (!bed) {
            if (!others.length) return { h1: now ? "Nobody has been seen yet tonight." : `Nobody was seen ${then}.`, line: few };
            return { h1: `${when} s${stay(others[0])}.`, line: others.slice(1).map(x => "S" + stay(x) + ".").concat(few || []).join(" ") };
        }
        const sl = bed.n.sleep, name = inSentence(bed.r.title), from = nightClock(bed.r, sl.settledMin, bed.n);
        const known = !sl.upState || sl.upState === "up", over = sl.upState === "noon" || stale, still = sl.upState === "there" && !over;
        // While the night runs the script counts to the end of the last long stay: one that has begun since is not in it yet.
        const least = !known && (over || sl.upMin - sl.settledMin - sl.inBedMin > 1);
        const h1 = still ? `${later ? "Tonight s" : "S"}omebody has been in ${name} since ${from}` : `${when} somebody was in ${name} from ${from}`
            + (known ? ` to ${nightClock(bed.r, sl.upMin, bed.n)}` : sl.upState === "noon" ? ", and was still there at noon" : stale ? "" : ", and nobody is seen there now");
        const breaks = sl.wakeups ? `, with ${some(sl.wakeups, "break")}` : sl.outMin > 0 ? "" : ", with no breaks";
        const line = [`That is ${least ? "at least " : ""}${minutesWords(sl.inBedMin)}${known || over ? "" : " so far"}${breaks}.`];
        if (sl.outMin >= OUT_TOLD || (sl.outMin > 0 && !sl.wakeups)) line.push(`Nobody was seen for ${minutesWords(sl.outMin)} of it.`);
        if (!known && !over && !still) line.push("It is too soon to say whether the night is over.");
        return { h1: h1 + ".", line: line.concat(others.map(x => "S" + stay(x) + "."), few || []).join(" ") };
    }

    function Nights(el, live, answer) {
        let STALE = false, DATA = null, READ = null, selDate = null, chosen = false, poller = null, wide = 0, type = 12;
        const openRooms = new Set();
        el.innerHTML = `<div class="t-when" role="group" aria-label="Which night" hidden>`
            + `<button type="button" class="d-btn t-step n-prev" aria-label="The night before">${I("back")}</button>`
            + `<span class="t-day n-day" aria-live="polite"></span>`
            + `<button type="button" class="d-btn t-step n-next" aria-label="The night after">${I("next")}</button></div>`
            + `<i class="t-lane t-marks" hidden></i><div class="n-seven"></div><div class="d-grid n-rooms" id="parts"></div>`;
        const $ = (sel) => el.querySelector(sel);

        // When the night ended and how long it was, for the bedroom. A file from
        // before 1.7 of the script has no upState, and is shown as it always was.
        function endWords(room, night, sl) {
            if (!sl.upState || sl.upState === "up") return nightClock(room, sl.upMin, night);
            if (sl.upState === "noon") return "after noon";
            if (STALE) return "not known";
            return sl.upState === "there" ? "not yet" : "too soon to say";
        }
        function longWords(sl) {
            if (!sl.upState || sl.upState === "up") return short(sl.inBedMin);
            if (sl.upState === "noon" || STALE) return "at least " + short(sl.inBedMin);
            return short(sl.inBedMin) + " so far";
        }
        // "Left the room" has no time while the room is still occupied at the
        // end of what was watched.
        function lastClearWords(room, night) {
            const s = night.summary;
            if (s.reportingCount === 0) return "not known";
            if (s.openAtEnd) return !night.live ? "after " + timeWords(room.window.end) : STALE ? "not known" : "not yet";
            return s.lastClearMin != null ? nightClock(room, s.lastClearMin, night) : "nobody seen";
        }
        const pct = (v, span) => 100 * v / span;
        const seg = (l, w, colour, z) => `<i class="seg" style="left:${l.toFixed(2)}%;width:${Math.max(w, 0.3).toFixed(2)}%;background:${colour}${z ? ";z-index:2" : ""}"></i>`;
        const segHtml = (segs, span, colour) => segs.map(s => seg(pct(s[0], span), pct(s[1] - s[0], span), colour)).join("");
        const bothHtml = (both, span) => segHtml(both.green || [], span, "var(--c-2)") +
            (both.amber || []).map(s => seg(pct(s[0], span), pct(s[1] - s[0], span), "var(--warn)", true)).join("");
        function activityHtml(act, span) {
            const bw = pct(act.bucketMin, span);
            return (act.points || []).map(p => `<i class="abar" style="left:${pct(p.t, span).toFixed(2)}%;width:${Math.max(bw - 0.3, 0.6).toFixed(2)}%;height:${Math.max(12, Math.round(100 * p.c / act.max))}%"></i>`).join("");
        }
        function nowFutureHtml(night, span) {
            if (STALE || !night.live || night.nowMin == null) return "";                 // an old file's "now" is not now
            const l = Math.min(100, pct(night.nowMin, span)).toFixed(2);
            return `<i class="future" style="left:${l}%"></i><i class="nowline" style="left:${l}%"></i>`;
        }
        /* A bar in words: from when to when somebody was seen, and how often not in between. */
        function barWords(room, night, name, segs) {
            if (!segs.length) return `${name}: nobody seen`;
            const from = nightClock(room, segs[0][0], night), to = nightClock(room, segs[segs.length - 1][1], night), gaps = segs.length - 1;
            return `${name}: somebody seen from ${from} to ${to}` + (gaps ? `, with ${some(gaps, "gap")}` : "");
        }
        const trackRow = (label, said, inside, night, span, big, blank) =>
            `<div class="t-lane"><span class="t-lab${big ? " d-b" : ""}">${label}</span><div class="t-track${big ? "" : " thin"}${blank ? " n-blank" : ""}" role="img" aria-label="${esc(said)}">${inside}${nowFutureHtml(night, span)}</div></div>`;
        const kv = (name, value, more) => `<div class="d-kv"><span>${name}</span><span>${esc(value)}${more ? `<span class="d-s d-dim t-under">${esc(more)}</span>` : ""}</span></div>`;
        // The script's own word for a night ("Tonight", "Sun 20 Dec"). Once it
        // has stopped, "Tonight" is wrong, so every night is named by its date.
        const nightName = (d) => (STALE ? shortDate(d) : isTonight(DATA, d, STALE) ? "Tonight" : DATA.labels[d] || shortDate(d));
        const roomList = () => Object.keys(DATA.rooms || {}).map(k => [k, DATA.rooms[k]]);

        /* The last seven nights: one row each, a thin bar for each room. A bad night stands out. */
        function sevenHtml() {
            const rooms = roomList().map(r => r[1]), dates = DATA.dates.filter(d => rooms.some(r => r.byDate[d])).slice(0, 7);
            if (dates.length < 2) return "";
            const mini = (r, d) => { const n = r.byDate[d]; return `<span class="mini${n && n.summary.reportingCount !== 0 ? "" : " n-blank"}">${n ? bothHtml(n.both, nightSpan(r, n)) + nowFutureHtml(n, nightSpan(r, n)) : ""}</span>`; };
            return `<div class="d-card d-pad"><div class="n-heads d-s d-dim" aria-hidden="true"><span class="t-lab">Last ${numberWord(dates.length)} nights</span>${rooms.map(r => `<span>${esc(r.title)}</span>`).join("")}</div>`
                + dates.map(d => `<button type="button" class="n-night" aria-pressed="${d === selDate}" data-date="${esc(d)}"><span class="t-lab">${esc(nightName(d))}</span>${rooms.map(r => mini(r, d)).join("")}</button>`).join("") + legendHtml() + `</div>`;
        }
        /* Under the first bars on the page: the seven nights, or the rooms where there are none. */
        function legendHtml() {
            const key = (colour, words) => `<span><i class="d-key" style="--k:var(${colour})"></i>${words}</span>`;
            return `<p class="d-legend d-s n-after">${key("--c-2", "Somebody seen")}${key("--warn", "Not by every sensor")}${key("--trough", "Nobody seen")}</p>`;
        }
        function dropsHtml(room, night, order) {
            const drops = night.dropouts || [], n = dropoutCount(night), many = order.length > 2;
            if (!drops.length) return night.summary.bothPresent
                ? `<p class="d-dim n-after">${many ? `None of the ${numberWord(order.length)} sensors` : "Neither sensor"} dropped out for two minutes or more${night.live && !STALE ? " so far" : ""}.</p>` : "";
            const lost = `one sensor missed somebody the other${many ? "s" : ""} could see`;
            return `<p class="n-after d-b">${n === 1 ? cap(lost) : cap(timesWord(n)) + " " + lost}${n > drops.length ? `. The ${numberWord(drops.length)} longest:` : ":"}</p><ul class="d-when">` + drops.map(d =>
                `<li><span class="d-dim">${nightClock(room, d.startMin, night)}</span><span>${esc(d.dropped)} dropped out until ${nightClock(room, d.endMin, night)}, ${minutesWords(d.mins)}, while ${esc(d.held)} still saw somebody</span></li>`).join("") + `</ul>`;
        }
        function roomHtml(key, room) {
            const night = room.byDate[selDate], span = nightSpan(room, night), watched = timeWords(room.window.start) + " to " + timeWords(room.window.end);
            const head = `<section class="d-col6"><header><h2>${esc(room.title)}</h2><span class="d-s d-dim">${esc(watched)}</span></header><div class="d-card d-pad">`;
            if (!night) return head + `<p class="d-dim">Nothing yet for this night. This room is watched from ${esc(watched)}.</p></div></section>`;
            const order = room.sensorOrder, labels = room.sensorLabels, status = room.sensorStatus || {}, st = sid => night.stats[sid] || {};
            const s = night.summary, soFar = s.pctSoFar ? " so far" : "", silent = s.reportingCount === 0, all = order.length > 2 ? `All ${numberWord(order.length)}` : "Both";
            let html = head + order.map(sid => {
                const wrong = status[sid] && status[sid] !== "ok" ? ` (${status[sid]})` : "", has = st(sid).hasData;
                return trackRow(esc(labels[sid] + wrong), has ? barWords(room, night, labels[sid], night.tracks[sid] || []) : labels[sid] + ": no data yet", has ? segHtml(night.tracks[sid] || [], span, "var(--c-2)") : "", night, span, false, !has);
            }).join("");
            const g = (night.both.green || []).reduce((sum, x) => sum + x[1] - x[0], 0), a = (night.both.amber || []).reduce((sum, x) => sum + x[1] - x[0], 0);
            html += trackRow(all, silent ? `${all}: no data yet` : `${all}: ${minutesWords(g)} seen by every sensor, ${minutesWords(a)} not by every one`, bothHtml(night.both, span), night, span, true, silent);
            if (night.activity) html += `<div class="t-lane"><span class="t-lab">Movement</span><div class="actstrip" aria-hidden="true">${activityHtml(night.activity, span)}</div></div>`;
            html += `<div class="t-lane t-foot" aria-hidden="true"><span class="t-lab"></span><div class="t-marks">${hourMarks(room, night, wide, type).map(m => `<span${markSide(m.at) === .5 ? "" : ` class="at-${markSide(m.at)}"`} style="left:${m.at.toFixed(2)}%">${m.words}</span>`).join("")}</div></div>`;
            html += `<div class="n-figs">` + kv("First seen", s.firstSeenMin != null ? nightClock(room, s.firstSeenMin, night) : silent ? "not known" : "nobody seen") + (night.sleep && night.sleep.upState !== "wait" ? "" : kv("Left the room", lastClearWords(room, night)))      // beside a time in Night ended it was a second time for leaving
                + kv("Somebody there", s.occMin ? `${short(s.occMin)}, ${s.occPct}%${soFar}` : silent ? "not known" : "not at all")
                + (s.bothPresent ? kv("Sensors disagreed", s.disagreeMin ? short(s.disagreeMin) : "0m") : kv("Sensors", `${s.reportingCount ?? 1} of ${s.sensorCount ?? order.length}`));
            const sl = night.sleep;
            if (sl) html += kv("Night began", nightClock(room, sl.settledMin, night)) + kv("Night ended", endWords(room, night, sl)) + kv("How long", longWords(sl), sl.outMin >= OUT_TOLD ? short(sl.outMin) + " of it with nobody seen" : "") + kv("Breaks", String(sl.wakeups));
            html += `</div>` + dropsHtml(room, night, order);
            const missing = order.filter(sid => !st(sid).hasData);
            if (missing.length) html += `<p class="d-dim n-after">${missing.length === order.length ? "" : `${cap(numberWord(order.length - missing.length))} of ${numberWord(order.length)} sensors reporting. `}${esc(cap(joinLabels(missing.map(sid => labels[sid]))))} ${missing.length === 1 ? "has" : "have"} no data for this night yet.</p>`;
            html += `<details class="d-fold" data-room="${esc(key)}"${openRooms.has(key) ? " open" : ""}><summary>Each sensor${I("next")}</summary><div>`
                + order.map(sid => kv(esc(labels[sid]), st(sid).hasData ? `${short(st(sid).occMin)}, ${st(sid).occPct}%${soFar}` : "no data yet", st(sid).hasData ? `${some(st(sid).transitions, "change")}, longest ${short(st(sid).longestHold)}` : "")).join("")
                + (sl && sl.upState ? `<p class="d-s d-dim n-after">The night begins with the first stay of half an hour or more, and ends when the room is left for the day. A break is three minutes or more with nobody seen, begun before ${esc(timeWords(room.window.end))}, and does not end the night.</p>` : "") + `</div></details>`;
            return html + `</div></section>`;
        }
        /* The newest night with something in it: until a watch begins, tonight has nothing to show. */
        const newest = () => DATA.dates.find(d => roomList().some(([, r]) => r.byDate[d] && r.byDate[d].summary.firstSeenMin != null)) || DATA.dates[0];
        function none(a) { $(".t-when").hidden = true; ["n-seven", "n-rooms"].forEach(c => root.DashUI.draw($("." + c), "")); answer(Object.assign({ over: "Nights" }, a)); }
        function render() {
            if (!DATA || !DATA.dates || !DATA.dates.length) return none({ h1: "There are no nights to show yet", line: "" });
            if (!chosen || DATA.dates.indexOf(selDate) < 0) { selDate = newest(); chosen = false; }
            const idx = DATA.dates.indexOf(selDate), age = presenceAge(DATA);
            // The labels ("Tonight", "Last night") are written by the script when it
            // runs. Once it has stopped they are wrong, so the night is named by its date.
            STALE = age.old;
            // The bars themselves, without the card's sides and their names (--lab), which grow with the reader's text. The menu
            // stands beside the page, so whether two rooms share a row (d-col6) goes by the window, and how wide by the page.
            const win = root.innerWidth || 800, box = el.clientWidth || win, css = root.getComputedStyle ? root.getComputedStyle($("i.t-marks")) : {};
            type = parseFloat(css.fontSize) || 12;
            wide = (win >= 1200 ? (box - 20) / 2 : box) - 42 - 12 - Math.max(...(win < 700 ? [88, 5.5 * type / .75] : [128, 8 * type / .75]));
            $(".t-when").hidden = false;
            $(".n-day").textContent = dateWords(selDate);
            $(".n-next").disabled = idx <= 0;
            $(".n-prev").disabled = idx >= DATA.dates.length - 1;
            const a = nightAnswer(DATA, selDate, STALE);
            answer({ over: "Nights", h1: a.h1, line: [STALE ? age.words + "." : "", a.line].filter(Boolean).join(" "), old: STALE });
            const seven = sevenHtml();
            root.DashUI.draw($(".n-seven"), seven);
            root.DashUI.draw($(".n-rooms"), roomList().map(([k, r]) => roomHtml(k, r)).join("") + (seven ? "" : `<div class="d-col12">${legendHtml()}</div>`));
            live(STALE ? null : READ);
        }
        const go = (d) => { if (!d) return; selDate = d; chosen = true; root.DashUI.drawing(render); };
        $(".n-prev").addEventListener("click", () => go(DATA.dates[DATA.dates.indexOf(selDate) + 1]));
        $(".n-next").addEventListener("click", () => go(DATA.dates[DATA.dates.indexOf(selDate) - 1]));
        $(".n-seven").addEventListener("click", e => { const b = e.target.closest("[data-date]"); if (b) go(b.dataset.date); });
        el.addEventListener("toggle", e => { const k = e.target.dataset && e.target.dataset.room; if (k) openRooms[e.target.open ? "add" : "delete"](k); }, true);
        root.addEventListener("resize", () => { if (DATA) render(); });
        async function load() {
            try {
                const d = await ask("presenceData");
                if (!d || d.ok === false) throw new Error((d && d.error) || "");
                DATA = d;
                READ = { builtAt: writtenAt(d) };
                root.DashUI.drawing(render);
            } catch (e) {
                const never = /not built/.test(e.message);
                // Nights already drawn stay, and the page says they are out of date.
                if (DATA) live(STALE ? null : READ, true);
                else none(never ? { h1: "There are no nights to show yet", line: "The Presence_Watch.py script has not run." } : trouble(e, "The nights"));
                return never;            // false is asked again in half a minute
            }
        }
        return { show() { if (!poller) poller = root.DashUI.poll(load, 120000); } };
    }

    // ── Chart ──────────────────────────────────────────────────────────
    // Anything the SQL Logger records, over 6 hours to 30 days.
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
    /* Is this state a door or window being open? Night check's rule, so the
       Chart and that page agree on what counts (nightcheck-view.js, loaded by
       timeline.html). A contact sensor's onOffState is on while it is open, and
       of a garage door's states one says that it is. */
    function isOpening(dev, state) {
        if (state === "doorstate_open") return /garage/i.test((dev && dev.deviceTypeId) + " " + (dev && dev.name));
        return state === "onoffstate" && !!(root.NightCheckView && root.NightCheckView.isOpening(dev));
    }
    /* Pure: how high to draw an on/off slot's share. A door open for a minute
       in a three-hour slot would be a line too low to see, so any time on is
       drawn at least this high. The figures and the download are not. */
    const drawnShare = (v) => (v > 0 && v < 0.08 ? 0.08 : v);
    /* Pure: what an on/off state's two levels are called, [low, high]. Every
       word for a level on the Chart, its scale included, comes from here. */
    const levelWords = (opening) => (opening ? ["shut", "open"] : ["off", "on"]);
    const stateWord = (v, opening) => levelWords(opening)[v > 0.5 ? 1 : 0];
    const slotWord = (v, opening) => (v > 0 && v < 1 ? levelWords(opening)[1] + " for part of this time" : stateWord(v, opening));
    /* Pure: what an on/off state did over the range, from the server's totals
       ({times, onSeconds, knownSeconds, spanSeconds}): {did, share, missing}.
       Time with no record is left out of the total, and said when it is more
       than a quarter of an hour. */
    function onWords(total, opening) {
        const word = levelWords(opening)[1];
        const known = Number(total.knownSeconds) || 0, on = Number(total.onSeconds) || 0;
        const missing = (Number(total.spanSeconds) || 0) - known;
        if (!(known > 0)) return { did: "", share: "", missing: "" };
        const share = 100 * on / known, whole = total.times === 1 && on >= known - 1;
        return { did: !total.times ? `not ${word} at all` : whole ? word + " the whole time" : `${word} ${timesWord(total.times)}, ${spanWords(on)} in all`,
                 share: !total.times || whole || share < 1 ? "" : share > 99 ? "over 99% of the time" : Math.round(share) + "% of the time",
                 missing: missing >= 900 ? `No record for ${spanWords(missing)} of this time.` : "" };
    }
    /* Pure: the share of the known time a switch spent on, 0 to 1, or null.
       Each value holds until the next, so it is weighed by how long it held;
       counting points said a lamp switched on once for six hours and off
       five times in a minute was on for a sixth of the day. */
    function onShare(pts) {
        return timeMean(pts.map(p => ({ t: p.t, v: p.avg == null ? null : p.avg > 0.5 ? 1 : 0 })));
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
    /* The CSV's first column is in the house's clock, as the chart is, and its
       heading says so. The UTC column beside it is exact, so the two 1:30s on
       the night the clocks go back stay apart. */
    const TIME_HEAD = "Time (the house)";
    /* Pure (3.104.0): "2026-12-16 09:05" at the house. */
    function houseStamp(sec) {
        const at = root.DashUI.serverNow(sec * 1000), m = Math.floor(at.min);
        return at.ymd + " " + pad(Math.floor(m / 60)) + ":" + pad(m % 60);
    }
    /* Pure (3.104.0): "2026-12-16T09:05:00Z". */
    function utcStamp(sec) {
        return new Date(Math.round(sec) * 1000).toISOString().slice(0, 19) + "Z";
    }
    /* Pure (3.104.0): a file name from a label: letters, digits and dashes. */
    function fileName(label, sec) {
        const base = String(label || "chart").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "chart";
        return "timeline-" + base + "-" + houseStamp(sec).slice(0, 10) + ".csv";
    }

    // What the history's readings are called. It names them in lower case; the
    // device has them as its plugin wrote them, some with their unit.
    // [the names, in words, the unit if it is always that one]. The first nine
    // are what people chart, in the order they are offered; the rest go under
    // "More readings". One that is not here is spelt out as it stands.
    const POPULAR = 9;
    const READINGS = [
        [/^temperature(input1?)?$/, "temperature", "\u00b0"], [/^humidity(input1?)?$/, "humidity", "%"], [/^onoffstate$/, "on or off"],
        [/^(curenergylevel|(active)?power(watts)?)$/, "power"], [/^(accumenergytotal|(total)?energy(kwh)?(total)?)$/, "energy"],
        [/^(trv)?battery(level|soc|percent(age)?)?$/, "battery", "%"], [/^brightness(level)?$/, "brightness"], [/^setpointheat$/, "set to", "\u00b0"],
        [/^(illuminance|lux|lightlevel)$/, "light level"],
        [/^energy(kwh)?today$/, "energy today"], [/^setpointcool$/, "cooled to", "\u00b0"], [/^heatdemand$/, "heat asked for"],
        [/^hvacheaterison$/, "heating"], [/^linkquality$/, "signal"], [/^dewpoint$/, "dew point", "\u00b0"], [/^feelslike$/, "feels like", "\u00b0"],
    ];
    const ALWAYS = { curenergylevel: "W", powerwatts: "W", accumenergytotal: "kWh", energykwhtoday: "kWh", energykwh: "kWh", energykwhtotal: "kWh", brightnesslevel: "%" };
    const TEMP_STATE = /^(?!.*(colou?r|white)).*temp(eraturec?|_?c)$|^(temperatureinput|probetemperature)\d+$|^setpoint(heat|cool)$|^(dewpoint|feelslike|heatindex|windchill)$/;
    const spelt = (dev, s) => Object.keys((dev && dev.states) || {}).concat((dev && dev.displayStateId) || []).map(k => k.replace(/\.ui$/, "")).find(k => k.toLowerCase().replace(/[^a-z0-9_]/g, "") === s) || s;
    /* Pure: the unit of a reading: as the device itself shows it, or as its name
       fixes it, else none. Never a guess. A temperature is told from its name;
       a colour temperature is a colour, in kelvin. */
    function unitOf(dev, state) {
        const states = (dev && dev.states) || {}, name = spelt(dev, state);
        const shown = String(states[name + ".ui"] || (dev && dev.displayStateId === name ? dev.displayStateValUi : "") || "").trim();
        if (/^-?[\d.,]+\s*(\u00b0|deg ?)?[CF]$/.test(shown) || /(\u00b0|\bdeg ?)[CF]\b/.test(shown) || TEMP_STATE.test(state)) return "\u00b0";
        const m = /^-?[\d.,]+\s*(%|kWh|Wh|kW|W|lux|lx|mV|V|mA|A|dBm|ppm|hPa|mbar)$/.exec(shown);
        return m ? m[1].replace("lx", "lux") : ALWAYS[state] || (READINGS.find(r => r[0].test(state)) || [])[2] || "";
    }
    /* Pure: is this recorded state a temperature? */
    const isTemperature = (dev, state) => unitOf(dev, String(state || "")) === "\u00b0";
    /* Pure: a reading's plain name, and where it stands among those offered. */
    function reading(dev, state) {
        const unit = unitOf(dev, state), i = READINGS.findIndex(r => r[0].test(state));
        if (isOpening(dev, state)) return { state, name: "open or shut", unit, rank: i < 0 ? 2 : i };
        if (state === "sensorvalue" && (unit === "\u00b0" || unit === "lux")) return { state, name: unit === "lux" ? "light level" : "temperature", unit, rank: unit === "lux" ? 8 : 0 };
        if (i >= 0) return { state, name: READINGS[i][1], unit, rank: i < POPULAR ? i : 99 };
        const words = spelt(dev, state).replace(/_/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2");
        return { state, name: words.split(" ").map(w => (/^[A-Z\d]{2,}$/.test(w) ? w : w.toLowerCase())).join(" "), unit, rank: 99 };
    }
    /* Pure: the readings worth offering, those people chart first. What is
       recorded as words cannot be drawn: it was read as nought (F-145). types:
       what the history says each one is. */
    const isWords = (s, types) => (types && types[s] ? !/^(bool|int|float)$/.test(types[s]) : /_ui$/.test(s));
    function offered(dev, states, types) {
        const all = (states || []).filter(s => !isWords(s, types)).map(s => reading(dev, s));
        all.forEach(r => { if (all.some(o => o !== r && o.name === r.name)) r.twin = true; });
        all.forEach(r => { if (r.twin) r.name += " (" + spelt(dev, r.state) + ")"; });
        return all.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    }
    function optionsHtml(list, chosen) {
        const option = r => `<option value="${esc(r.state)}"${r.state === chosen ? " selected" : ""}>${esc(cap(r.name))}</option>`;
        const first = list.filter(r => r.rank < 99), more = list.filter(r => r.rank === 99);
        return first.map(option).join("") + (first.length && more.length ? `<optgroup label="More readings">${more.map(option).join("")}</optgroup>` : more.map(option).join(""));
    }
    /* Pure: a figure as the Chart writes it. A temperature is rounded as on
       every other page (DashUI.deg), anything else to one place, or to two under one. */
    function figure(v, unit) {
        if (v == null || !isFinite(v)) return "not known";
        if (unit === "\u00b0") return root.DashUI.deg(v) + unit;
        // Two places under one: a meter at 0.04 kWh is not at nothing.
        const dp = Math.abs(v) < 1 ? 2 : 1, n = Math.round(Math.abs(v) * 10 ** dp) / 10 ** dp, text = n.toLocaleString("en-GB", { maximumFractionDigits: dp });
        return (v < 0 && n ? "\u2212" : "") + text + (unit === "%" ? unit : unit && " " + unit);
    }
    const spanName = (h) => (h <= 48 ? h + " hours" : h / 24 + " days");

    /* Pure: what is drawn of one series: { at, v, low, high }, each at later
       than the last. A value nothing was written after stays level until a step
       before the next one, and a time with no record stays a gap. */
    function chartData(pts, stepped, bucket) {
        const out = [];
        let at = -Infinity;
        const put = (t, p) => { at = Math.max(at + 1, Math.round(t * 1000)); out.push({ at, v: p.avg, low: p.min === undefined ? p.avg : p.min, high: p.max === undefined ? p.avg : p.max }); };
        pts.forEach((p, i) => {
            const was = pts[i - 1], next = pts[i + 1];
            if (stepped && was && next && was.avg === p.avg) return;
            put(p.t, p);
            if (!stepped && p.holds && next && next.avg != null && next.avg !== p.avg && next.t - bucket > p.t) put(next.t - bucket, p);
        });
        return out;
    }

    /* Pure: does the band of the lowest and highest show beside its line? It is
       measured on the chart's own scale and across the line: where the line climbs
       steeply, as a battery's does while it charges, the band lies under it. Shown
       at one place in ten or more, or the key does not speak of it. */
    function bandSeen(seen, width, height) {
        const marks = root.DashChart.parts.ladder(Math.min(...seen.map(p => p.low)), Math.max(...seen.map(p => p.high)), 3);
        const up = (height - 40) / (marks[marks.length - 1] - marks[0]), along = (width - 50) / ((seen[seen.length - 1].at - seen[0].at) || 1);
        return seen.filter((p, i) => {
            const a = seen[i - 1] || p, b = seen[i + 1] || p, run = (b.at - a.at) * along, rise = (b.v - a.v) * up;
            return (p.high - p.low) * up * (run ? run / Math.hypot(run, rise) : 1) > 5;
        }).length >= seen.length / 10;
    }

    /* The last few that were charted, on this device alone. */
    const LAST_KEY = "dashboards_charted", LAST_MOST = 5;
    function lastCharted() {
        try { return (JSON.parse(root.localStorage.getItem(LAST_KEY)) || []).filter(x => x && x.id && x.state).slice(0, LAST_MOST); } catch (e) { return []; }
    }
    function charted(id, state) {
        try { root.localStorage.setItem(LAST_KEY, JSON.stringify([{ id, state }].concat(lastCharted().filter(x => x.id !== id || x.state !== state)).slice(0, LAST_MOST))); } catch (e) { /* no room, or none allowed */ }
    }

    function Chart_(el, live, answer) {
        const over = "Chart a reading", NONE = "Choose something to chart";
        el.classList.add("c-none");      // how far back is asked once there is something to look back at
        el.innerHTML = `<section class="d-card d-pad c-pick">
                <p class="c-line" hidden><span class="c-said"></span> <button type="button" class="d-more c-change" aria-expanded="false">Change</button></p>
                <div class="c-fields">
                    <div class="pickers">
                        <div><label for="c-dev">Device</label>
                            <input type="text" id="c-dev" list="c-devlist" placeholder="Start typing a name" autocomplete="off">
                            <datalist id="c-devlist"></datalist></div>
                        <div><label for="c-state">Reading</label>
                            <select id="c-state" disabled><option>&mdash;</option></select></div>
                    </div>
                    <div class="c-extras"></div>
                </div>
                <div class="ranges d-choice" role="group" aria-label="How far back">
                    <button type="button" data-h="6" aria-pressed="false">6 hours</button>
                    <button type="button" data-h="24" aria-pressed="true">24 hours</button>
                    <button type="button" data-h="168" aria-pressed="false">7 days</button>
                    <button type="button" data-h="720" aria-pressed="false">30 days</button>
                </div>
                <div class="c-tools c-fields">
                    <button type="button" class="d-btn c-cmp" aria-pressed="false">Compare with the day before</button>
                    <button type="button" class="d-btn c-add">Add a reading</button>
                    <button type="button" class="d-btn c-dl" disabled>Download</button>
                </div>
            </section>
            <div class="c-charts"></div>
            <div class="c-last"></div>`;
        const $ = (sel) => el.querySelector(sel);
        // dashboard.js declares IndigoAPI as a top-level class, which is shared
        // between classic scripts but never becomes a property of window.
        // eslint-disable-next-line no-undef
        const api = new (typeof IndigoAPI !== "undefined" ? IndigoAPI : root.IndigoAPI)();
        api.onAuthFailure(e => refusals().fail(e));
        let DEVICES = [], byName = {}, ready = null, wantState = null, drawn = 0, calm = null;
        const current = { id: 0, state: "", hours: 24, types: {} };
        // 3.104.0: the compare, up to two more readings, and what Download saves.
        const MAX_EXTRAS = 2, CHART_PX = 300;
        let compareOn = false, lastExport = null, picked = false, opened = false;
        const extras = [];               // {id, state, types, list}
        /* What is drawn, to be told as past once a later reading does not come:
           { main, series, failed, hours, figures }. Its time is `drawn`. */
        let shown = null;
        // The reader's own ask that is on its way, and what to ask again where one was not answered.
        let asking = 0, redo = null, soon = 0;
        const EVERY_MS = 300000, AGAIN_MS = 30000, BACK_MS = 60000;
        // Request order. Replies render in the order they FINISH, and a
        // 30-day series takes 5-6 s against well under a second for 24 h, so an
        // older, slower reply used to land last and draw 30 days under a lit
        // 24 h chip, or one device's states under another device's name.
        // Every request takes a ticket; only the newest may paint.
        let drawSeq = 0, pickSeq = 0;

        const device = (id) => DEVICES.find(d => d.id === id);
        const devName = (id) => (device(id) || {}).name || "";
        async function loadDevices() {
            DEVICES = (await api.getDevices()).slice().sort((a, b) => a.name.localeCompare(b.name));
            byName = {};
            $("#c-devlist").innerHTML = DEVICES.map(d => { byName[d.name] = d.id; return `<option value="${esc(d.name)}">`; }).join("");
        }
        const say = (a) => { if (calm) calm(); calm = null; answer(Object.assign({ over, h1: NONE, line: "" }, a)); };
        /* No chart, and the sentence says why. */
        function noChart(a) {
            drawn = 0;
            shown = null;
            live(null);
            $(".c-charts").innerHTML = "";
            setExport(null);
            fold();
            say(a);
        }
        const NOTHING = { h1: "Nothing is recorded for that device", line: "The SQL Logger may leave it out." };
        /* While an answer is awaited what is drawn stays, and after two seconds the page says so. */
        function waiting() {
            if (calm) calm();
            calm = patience(answer, "Reading the history. Thirty days can take a few seconds.");
            if (!drawn) answer({ over, h1: "", line: "" });
        }
        /* On a phone the choices fold to a line once there is a chart to look at:
           with the first drawing of what was picked. Not once the reader has opened
           them, and not from under a finger that is in another of their boxes. */
        function foldFirst() {
            const at = document.activeElement, busy = !!at && !["c-dev", "c-state"].includes(at.id) && !!at.closest && !!at.closest(".c-fields");
            fold(!picked || opened || busy ? !el.classList.contains("c-folded") : false);
            picked = false;
        }
        function fold(open) {
            const line = $(".c-line"), r = drawn && current.state ? reading(device(current.id), current.state) : null;
            line.hidden = !r;
            if (r) $(".c-said").textContent = `${devName(current.id)}, ${r.name}.`;
            el.classList.toggle("c-folded", !!r && !open);
            $(".c-change").setAttribute("aria-expanded", String(!!open));
        }
        function setExport(x) {
            lastExport = x;
            $(".c-dl").disabled = !x;
        }
        const readingLabel = (id, state) => (devName(id) || "Device " + id) + " " + spelt(device(id), state);
        async function pickDevice(id, again) {
            // Its own ticket (3.104.0): a draw started by the compare or an
            // extra reading must not strand this pick on "Loading". ++drawSeq
            // still stops any draw in flight from painting the old device, and
            // with no state chosen draw() does nothing until this pick ends.
            const seq = ++pickSeq;
            ++drawSeq;
            asking = 0;
            redo = null;
            current.id = id;
            current.state = "";
            picked = true;
            el.classList.remove("c-none");
            const sel = $("#c-state"), want = wantState;
            wantState = null;
            sel.disabled = true;
            if (!again) {
                sel.innerHTML = "<option>Reading&hellip;</option>";
                waiting();
            }
            try {
                const res = await api.getHistoryStates(id);
                refusals().ok();
                if (seq !== pickSeq) return;            // a later pick owns the picker
                const list = offered(device(id), res.states, res.types);
                current.types = res.types || {};
                if (!list.length) throw new Error("nothing recorded");
                const inWords = want && (res.states || []).includes(want) && !list.some(r => r.state === want);
                sel.innerHTML = (inWords ? `<option value="">Choose a reading</option>` : "") + optionsHtml(list, want);
                sel.disabled = false;
                if (inWords) return noChart({ h1: "That is recorded as words, so it cannot be drawn", line: "Choose another reading." });
                current.state = list.some(r => r.state === want) ? want : list[0].state;
                sel.value = current.state;
                draw();
            } catch (e) {
                if (seq !== pickSeq) return;
                sel.innerHTML = "<option>&mdash;</option>";
                // Nothing is known about the device until its history has been read.
                noChart(unread(e) ? trouble(e, "The history") : NOTHING);
                if (unread(e)) return askAgain(e, () => { wantState = want; return pickDevice(id, true); }, again);
            }
        }
        function wanted() {
            const w = [];
            if (compareOn) w.push({ kind: "cmp" });
            extras.forEach(x => { if (x.id && x.state) w.push({ kind: "x", x }); });
            return w;
        }
        const press = (hours, on) => el.querySelectorAll(".ranges button").forEach(c => {
            const mine = parseFloat(c.dataset.h) === hours;
            c.setAttribute("aria-pressed", String(mine && on));
            c.classList.toggle("d-waiting", mine && !on);
        });
        /* What was not answered is asked for again in half a minute, but not what
           the plugin has refused in words. of: the poll asked, which does that itself. */
        function askAgain(e, how, of) {
            root.clearTimeout(soon);
            if (e && e.status === 400) return true;
            redo = how;
            if (!of) soon = root.setTimeout(poller.run, AGAIN_MS);
            return false;
        }
        /* A chart left open is read again every five minutes, and when it is looked
           at again. The reader has pressed nothing: what they chose, opened and are
           reading stays as it is, and an ask of their own is not run over. */
        function refresh() {
            if (redo) return redo();
            if (!current.state || asking || extras.some(x => x.loading)) return;
            return draw(true);
        }
        const poller = root.DashUI.poll(refresh, EVERY_MS, { immediate: false, backAfterMs: BACK_MS });
        /* No later reading came. What is drawn stays, and is told as of its own time. */
        function stood(reason) {
            say(sentence(shown, reason));
            shown.figures(true);
            live({ builtAt: drawn / 1000 }, true);
            return false;
        }
        async function draw(again) {
            if (!current.id || !current.state) return press(current.hours, true);
            const seq = ++drawSeq;
            root.clearTimeout(soon);
            redo = null;
            if (!again) asking = seq;
            // What THIS request asked for, so the axis labels describe what is
            // drawn, not whatever the chips say by the time it paints.
            const hours = current.hours, id = current.id, state = current.state;
            if (!again) {
                waiting();
                press(hours, !drawn);
            }
            // 3.104.0: the compare and any other readings come in alongside;
            // one of them failing never costs the main chart.
            const want = wanted();
            let res, more = [];
            try {
                const all = await Promise.all([api.getHistory(id, state, hours)].concat(
                    want.map(w => (w.kind === "cmp"
                        ? api.getHistory(id, state, hours, undefined, hours)
                        : api.getHistory(w.x.id, w.x.state, hours))
                        .catch(e => ({ __err: e || {} })))));
                res = all[0]; more = all.slice(1);
            }
            catch (e) {
                if (seq !== drawSeq) return;
                asking = 0;
                if (again && shown) return stood(cap(why(e)) + ".");
                press(hours, true);
                noChart(trouble(e, "The history"));
                return askAgain(e, () => draw(true), again);
            }
            refusals().ok();
            if (seq !== drawSeq) return;
            asking = 0;
            const failed = want.map((w, i) => ({ w, r: more[i] })).filter(x => !x.r || x.r.__err || x.r.ok === false)
                .map(({ w, r }) => ({ what: w.kind === "cmp" ? compareLabel(hours) : ownName(w.x.id, w.x.state), why: cap(why(r && r.__err)) + "." }));
            // One that is drawn did not come this time: half a chart is no newer one.
            if (again && shown && failed.some(f => !shown.failed.some(o => o.what === f.what))) return stood(notRead(failed));
            press(hours, true);
            const first = !again || !shown;                     // what the reader asked for, now that it has come
            if (first) keep({ view: "chart", device: id, state });
            // To scale, and from the left edge to now (3.73.13). See chartSeries.
            const S = chartSeries(res, Date.now() / 1000);
            if (!S.pts.length && !want.some(w => w.kind === "x")) {
                noChart({ h1: `Nothing was recorded in the last ${spanName(hours)}`, line: hours < 720 ? "Try a longer time." : "" });
                return;
            }
            if (first) charted(id, state);
            root.DashUI.drawing(() => paint(res, S, want, more, hours, failed));
        }
        /* One series as it is drawn: what it is, whose, and its figures. */
        function seriesOf(id, state, r, S, colour, cmp, types) {
            const dev = device(id), bool = (r.type || (types || {})[state]) === "bool", opening = bool && isOpening(dev, state), as = reading(dev, state);
            return { id, state, bool, opening, as, unit: bool ? "" : as.unit, held: !!r.held, total: r.onoff, latest: S.latest, lastAt: S.lastAt, end: S.end, pts: S.pts, colour, cmp, label: readingLabel(id, state) };
        }
        /* Which chart a series goes on: one for each unit, so no chart has two
           scales. A door and a lamp have words of their own. */
        const chartOf = (s) => (s.bool ? (s.opening ? "open" : "on") : s.unit || "state:" + s.state);
        function paint(res, S, want, more, hours, failed) {
            const step = Number(res.bucketSeconds) || Math.max(60, Math.round(hours * 3600 / 240));
            const main = seriesOf(current.id, current.state, res, S, "--c-1", false, current.types), series = [main];
            const moments = new Set(gridTimes(S.start, S.end, step));
            // A setting's changes are drawn where they happened, so each is a
            // moment of its own: a short boost must not fall between two.
            const addHeld = (s, shift) => { if (s.held) s.pts.forEach(p => { const t = p.t + shift; if (t > S.start && t < S.end) moments.add(t); }); };
            addHeld(main, 0);
            let xi = 0;
            want.forEach((w, i) => {
                const r = more[i], cmp = w.kind === "cmp";
                if (!r || r.__err || r.ok === false) return;
                const S2 = chartSeries(r, Date.now() / 1000);
                const s = cmp ? seriesOf(current.id, current.state, r, S2, "--c-1", true, current.types)
                              : seriesOf(w.x.id, w.x.state, r, S2, ["--c-3", "--c-4"][xi++], false, w.x.types);
                s.shift = cmp ? compareShift(r, hours) : 0;
                if (cmp) s.label = main.label + ", " + compareLabel(hours);
                addHeld(s, s.shift);
                series.push(s);
            });
            const times = [...moments].sort((a, b) => a - b);
            series.forEach(s => { s.grid = onGrid(s.pts, times, s.shift || 0); });
            drawn = Date.now();
            shown = { main, series, failed, hours, figures: drawCharts(series, S, step, hours) };
            say(sentence(shown));
            live({ builtAt: drawn / 1000 });
            foldFirst();
            root.DashUI.draw($(".c-last"), "");
            // Download (3.104.0): what is drawn, the carried-in start and the
            // carried-on end included (a lamp on all week has no row today).
            const share = (s) => (s.bool ? " (share of the time on, 0 to 1)" : "");
            setExport({ name: fileName(main.label, S.end), text: want.length
                ? csvText([TIME_HEAD, "Time (UTC)"].concat(series.map(s => s.label + share(s))), times.map((t, j) => [houseStamp(t), utcStamp(t)].concat(series.map(s => s.grid[j].v))))
                : main.bool ? csvText([TIME_HEAD, "Time (UTC)", main.label + share(main)], S.pts.map(p => [houseStamp(p.t), utcStamp(p.t), p.avg]))
                : csvText([TIME_HEAD, "Time (UTC)", main.label + " average", "Lowest", "Highest"], S.pts.map(p => [houseStamp(p.t), utcStamp(p.t), p.avg, p.min, p.max])) });
        }
        const spoken = (s, sameDevice) => (s.cmp ? "" : sameDevice ? cap(s.as.name) : `${devName(s.id)}, ${s.as.name}`);
        function drawCharts(series, S, step, hours) {
            const groups = [], sameDevice = series.every(s => s.id === series[0].id);
            series.forEach(s => { const g = groups.find(x => x.key === chartOf(s)); if (g) g.list.push(s); else groups.push({ key: chartOf(s), list: [s] }); });
            const box = $(".c-charts");
            if (box.children.length !== groups.length) box.innerHTML = groups.map(() => `<section class="d-card d-pad"><div class="c-chart"></div><div class="c-figs"></div></section>`).join("");
            groups.forEach((g, n) => {
                const high = g.list[0].bool ? 170 : groups.length > 1 ? 210 : CHART_PX, one = g.list.length === 1, first = g.list[0], stepped = s => s.bool || s.held, card = box.children[n];
                const marks = g.list.flatMap(s => {
                    const pts = one ? s.pts : s.grid.map(p => ({ t: p.t, avg: p.v })), data = chartData(s.bool ? pts.map(p => ({ t: p.t, avg: p.avg == null ? null : drawnShare(p.avg) })) : pts, stepped(s), step);
                    const name = s.cmp ? cap(compareLabel(hours)) : one && series.length === 1 ? (stepped(s) ? cap(s.as.name) : "Average") : spoken(s, sameDevice);
                    const line = { kind: s.bool && one ? "area" : "line", name, colour: s.colour, data, gap: Infinity, step: stepped(s), dash: s.cmp, quiet: s.cmp };
                    const seen = one && !stepped(s) ? data.filter(p => p.v != null && isFinite(p.high) && isFinite(p.low)) : [], any = seen.some(p => p.high > p.low);
                    return any ? [{ kind: "range", name: "Lowest to highest", colour: s.colour, data, gap: Infinity, key: bandSeen(seen, card.querySelector(".c-chart").clientWidth || 600, high) }, line] : [line];
                });
                root.DashChart.show(card.querySelector(".c-chart"), {
                    id: "c-chart-" + n, name: g.list.filter(s => !s.cmp).map(s => `${devName(s.id)}, ${s.as.name}`).concat(g.list.some(s => s.cmp) ? compareLabel(hours) : []).join(", ") + ", the last " + spanName(hours),
                    height: high, x: { from: S.start * 1000, to: S.end * 1000 }, marks,
                    y: first.bool ? { from: 0, to: 1, ticks: [0, 1], words: true, say: v => slotWord(v, first.opening) } : { unit: first.unit, say: v => figure(v, first.unit) },
                    empty: "Nothing recorded in this time.",
                });
            });
            // The figures of more than one: each has a line. Of one alone they are the sentence at the top.
            const figures = old => groups.forEach((g, n) => {
                root.DashUI.draw(box.children[n].querySelector(".c-figs"), series.length < 2 ? "" : g.list.map(s => {
                    const m = timeMean(s.grid), last = s.latest ? s.latest.v : null, total = s.bool && s.total && onWords(s.total, s.opening);
                    const what = !s.bool ? `averaged ${figure(m, s.unit)}` : total ? [total.did, total.share, total.missing.replace(/\.$/, "")].filter(Boolean).join(", ") || "no record for this time"
                        : `${levelWords(s.opening)[1]} for ${m == null ? "a time not known" : Math.round(m * 100) + "% of the time"}`;
                    const now = s.cmp ? "" : s.bool ? `, ${old ? "then" : "now"} ${last == null ? "not known" : stateWord(last, s.opening)}` : `, latest ${figure(last, s.unit)}`;
                    return `<div class="d-kv"><span>${esc(s.cmp ? cap(compareLabel(hours)) : spoken(s, sameDevice))}</span><span>${esc(what + now)}</span></div>`;
                }).join(""));
            });
            figures();
            return figures;
        }
        /* Whose reading it is, with the capitals its owner gave it: a maker's name is no common word. */
        const ofIt = (name) => name + (/s$/i.test(name) ? "\u2019" : "\u2019s");
        const ownName = (id, state) => { const d = device(id), as = reading(d, state); return state === "onoffstate" || as.name === "open or shut" ? devName(id) : `${ofIt(devName(id))} ${as.name}`; };
        const notRead = (failed) => (failed.length ? [cap(joinLabels(failed.map(x => x.what))) + " could not be read."].concat([...new Set(failed.map(x => x.why))]).join(" ") : "");
        /* The chart in a sentence: what it is now. What it did is the line under it.
           since: why no later reading came. Then it is told as it was, with its time. */
        function sentence({ main: s, series, failed, hours }, since) {
            const at = ms => root.DashTile.words.at(ms, Date.now()), within = since ? `the ${spanName(hours)} to ${at(drawn).replace(/^(at|on) /, "")}` : `the last ${spanName(hours)}`;
            const name = cap(s.opening ? shortName(devName(s.id)) : devName(s.id)), its = `${ofIt(name)} ${s.as.name}`, last = s.latest ? s.latest.v : null, line = [];
            // The last figure is the last one RECORDED; say how long ago.
            const ago = !s.lastAt ? "" : "recorded " + (since ? at(s.lastAt * 1000) : root.DashUI.ago(Math.max(0, (s.end - s.lastAt) * 1000), { words: true }) + " ago");
            let h1;
            if (!s.pts.length) h1 = `Nothing of ${name} was recorded in ${within}`;
            else if (s.bool) {
                const t = s.total ? onWords(s.total, s.opening) : null, m = t ? null : onShare(s.pts), who = s.as.rank === 99 ? its : name;
                h1 = (t ? (t.did ? `${who} was ${t.did}, in ${within}` : `There is no record of ${name} for ${within}`)
                    : `${who} was ${levelWords(s.opening)[1]} for ${Math.round((m || 0) * 100)}% of ${within}`).replace(/(at all|whole time), in/, "$1 in");
                if (t && t.share) line.push(cap(t.share) + ".");
                if (last != null) line.push(`${since ? "Then" : "Now"} ${stateWord(last, s.opening)}${ago ? ", " + ago : ""}.`);
                if (t && t.missing) line.push(t.missing);
            } else {
                // Of a hundred, whole numbers: the tenths are on the chart.
                const f = v => figure(s.unit === "%" && Math.abs(v) >= 1 ? Math.round(v) : v, s.unit), all = key => s.pts.map(p => p[key]).filter(v => v != null && isFinite(v)), lo = Math.min(...all("min")), hi = Math.max(...all("max"));
                const be = since ? "was" : "is", is = s.as.name === "temperature" ? `${name} ${be} ${f(last)}` : s.as.name === "set to" ? `${name} ${be} set to ${f(last)}` : `${its} ${be} ${f(last)}`;
                // By the figures and not their words: 17.01 and 17.04 are both 17.0.
                h1 = lo === hi ? `${is}, and it ${since ? "had" : "has"} not changed in ${within}` : f(lo) === f(hi) ? `${is}, and was about that throughout ${within}` : is;
                if (f(lo) !== f(hi)) line.push(`Between ${f(lo)} and ${f(hi)} in ${within}.`);
                if (ago) line.push(cap(ago) + ".");
            }
            const cmp = series.find(x => x.cmp), was = cmp && !cmp.bool && [timeMean(series[0].grid), timeMean(cmp.grid)];
            if (was && was[0] != null && was[1] != null) line.push(`It averaged ${figure(was[0], s.unit)}, and ${figure(was[1], s.unit)} ${compareLabel(hours)}.`);
            if (since) return { h1: h1 + ".", line: `Read ${at(drawn)}, and not since. ${since} ${line.join(" ")}`, old: true };
            return { h1: h1 + ".", line: line.join(" "), bad: notRead(failed) };
        }
        function paintExtras() {
            // A redraw keeps what is being typed and where (review): the
            // text lives in x.typed, and focus and caret are put back.
            const act = document.activeElement;
            const kept = act && act.id && $(".c-extras").contains(act)
                ? { id: act.id, a: act.selectionStart, b: act.selectionEnd } : null;
            $(".c-extras").innerHTML = extras.map((x, i) => `
                <div class="pickers c-extra" data-i="${i}">
                    <div><label for="c-xdev${i}">Another reading</label>
                        <input type="text" class="c-xdev" id="c-xdev${i}" list="c-devlist" placeholder="Start typing a name" autocomplete="off" value="${esc(x.typed != null ? x.typed : x.id ? devName(x.id) : "")}"></div>
                    <div><label for="c-xstate${i}">Its reading</label>
                        <select class="c-xstate" id="c-xstate${i}"${x.list.length ? "" : " disabled"}>${x.list.length ? optionsHtml(x.list, x.state)
                            : `<option>${x.loading ? "Reading&hellip;" : x.note ? esc(x.note) : "&mdash;"}</option>`}</select></div>
                    <div class="c-rm-wrap"><button type="button" class="d-btn c-rm" aria-label="Remove this reading">Remove</button></div>
                </div>`).join("");
            $(".c-add").disabled = extras.length >= MAX_EXTRAS;
            const back = kept && document.getElementById(kept.id);
            if (back) { back.focus(); try { if (kept.a != null) back.setSelectionRange(kept.a, kept.b); } catch (e) { /* a select has no caret */ } }
        }
        async function pickExtra(x, id) {
            x.typed = devName(id);
            x.id = id; x.list = []; x.state = ""; x.types = {}; x.note = ""; x.loading = true;
            paintExtras();
            let res = null, note = "Nothing recorded";
            try { res = await api.getHistoryStates(id); }
            catch (e) { if (unread(e)) note = "No answer"; }
            if (!extras.includes(x) || x.id !== id) return;      // removed or changed while it loaded
            x.loading = false;
            const list = offered(device(id), res && res.states, res && res.types);
            if (!list.length) { x.note = note; paintExtras(); draw(); return; }
            x.list = list; x.types = res.types || {};
            x.state = (list.find(r => r.state === current.state) || list[0]).state;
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
        $("#c-state").addEventListener("change", () => { current.state = $("#c-state").value; picked = true; draw(); });
        $(".c-change").addEventListener("click", () => { opened = true; fold(true); $("#c-dev").focus(); });
        $(".ranges").addEventListener("click", e => {
            const chip = e.target.closest("button");
            if (!chip) return;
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
            extras.push({ id: 0, state: "", types: {}, list: [] });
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
        function first() {
            const list = lastCharted().map(x => ({ x, d: device(x.id) })).filter(l => l.d);
            root.DashUI.draw($(".c-last"), list.length ? `<section><header><h2>Charted last on this device</h2></header><ul class="d-card d-list">` + list.map(({ x, d }) =>
                `<li class="d-row"><a class="d-txt" href="${esc(root.DashUI.historyHref(x.id, x.state))}"><span>${esc(d.name)}</span><span class="d-s d-dim">${esc(cap(reading(d, x.state).name))}</span></a>${I("next")}</li>`).join("") + `</ul></section>` : "");
            say({ line: "Anything the SQL Logger records, up to 30 days back." });
        }
        let again = null;
        return {
            /* With a device (and a state) already chosen, or none. A list that
               did not come is asked for again while the page is open. */
            async show(id, state) {
                if (!ready) { if (!again) waiting(); ready = loadDevices(); }
                try { await ready; refusals().ok(); } catch (e) {
                    ready = null;
                    noChart(Object.assign(trouble(e, "The device list"), { line: cap(why(e)) + ". Trying again." }));
                    if (!again) again = root.DashUI.poll(() => this.show(id, state), 30000, { immediate: false });
                    return;
                }
                if (again) { again.stop(); again = null; }
                if (current.id) return;                           // one was chosen meanwhile
                if (!id) return first();
                const d = device(id);
                if (!d) return noChart({ h1: "That device is not in the list", line: "Choose another." });
                wantState = String(state || "").toLowerCase().replace(/[^a-z0-9_]/g, "") || null;
                $("#c-dev").value = d.name;
                return pickDevice(id);
            },
        };
    }

    // ── Diary ──────────────────────────────────────────────────────────
    // The notable lines from the event log: locks and door codes, doors,
    // leaks, plugin restarts. Errors live on the System page, not here.
    /* Pure: a log line without the node number only Z-Wave needs (F-145) or
       a device's address on the network; and whole, without half a word at its end. */
    const diaryWords = (msg) => String(msg == null ? "" : msg).replace(/\s*\[Node:? \d+\]/gi, "").replace(/\s*\(\d{1,3}(?:\.\d{1,3}){3}\)/g, "");
    const CUT_AT = 200;       // the plugin cuts a message at 220 letters, and before 3.114.0 in the middle of a word
    const diaryWhole = (msg) => { const w = diaryWords(msg); return String(msg || "").length > CUT_AT ? w.replace(/[\s,;:]+\S*\u2026$/, "\u2026") : w; };
    /* Pure: a long line as [what it says first, the rest]. Notes that a script
       wrote for its log are longer than a person's row; one that is short, or is one sentence, stays whole. */
    const NOTE_LONG = 110;
    function noteParts(words) {
        const m = words.length > NOTE_LONG && /^(.{25,}?[.!?])\s+(?=[A-Z"'\u2018\u201c(])(.+)$/.exec(words);
        return m ? [m[1], m[2]] : [words, ""];
    }
    /* Pure: the picture for a line's kind. */
    function diaryIcon(e) {
        const m = String(e.msg || "");
        if (e.cat === "lock") return /garage door/i.test(m) ? "garage" : diaryDone(e) === "unlock" ? "unlock" : "lock";
        if (e.cat === "safety") return /leak|flood|water/i.test(m) ? "drop" : /power ?cut/i.test(m) ? "bolt" : "alert";
        return e.cat === "system" ? "gear" : "clock";
    }
    /* Pure: what a line of a lock or a garage door counts for, "" for nothing.
       The plugin says it with each row (house_diary.py, `done`); one from before
       3.114.0 does not, and then the same rule is used here. Never told by a word
       such as "open" alone: "has been open for 15 minutes" is no opening. */
    const DID_WORDS = { unlock: "unlocked", lock: "locked", relock: "locked", jam: "jammed", open: "opened", shut: "shut", stuck: "stuck" };
    const GARAGE = /^(?:[^:,]{1,80}: )?\W?(?:the )?(?:[\w'-]+ ){0,3}?garage door\W{0,2}\s(?:(?:is|was|has been|has) (?:now |still )?(open(?:ed)?|closed|shut|stuck)\b|(opened|closed|shut|stuck)(?=\s*(?:$|[.,;!]|at\b|by\b|from\b|after\b)))/i;
    const STILL = /\b(?:has been|is still) open\b|\bopen\b\W{0,3}(?:for \d|as it was before)/i;
    function diaryDone(e) {
        if (e.done !== undefined) return DID_WORDS[e.done] ? e.done : "";
        const msg = String(e.msg || ""), g = e.cat === "lock" && GARAGE.exec(msg), word = g && (g[1] || g[2]).toLowerCase();
        if (e.cat !== "lock" || (word === "open" && STILL.test(msg))) return "";
        if (g) return /^open/.test(word) ? "open" : word === "stuck" ? "stuck" : "shut";
        if (/\bis (?:un)?locked\b|\bbolt (?:un)?locked\b|\blocked out\b/i.test(msg)) return "";
        if (/\bjam(?:med|s)?\b|\bnot (?:lock|unlock|fully)/i.test(msg)) return "jam";
        if (/\bre-?locked\b|\blocked (?:itself|automatically)\b|\bauto(?:matically)?[ -]locked\b/i.test(msg)) return "relock";
        return /\bunlocked\b/i.test(msg) ? "unlock" : /\blocked\b/i.test(msg) ? "lock" : "";
    }
    /* Pure: does a safety line say that something is wrong? A fault or a warning
       does, and a leak, smoke or an alarm that was detected. That a watch began, a
       leak that cleared and a message that went out do not, whatever they name. */
    const SENT = /^(?:alert )?e-?mail\b|^sending (?:an? )?(?:e-?mail|message|notification)|\b(?:notification|e-?mail|message|pushover)\b.{0,20}\bsent\b/i;
    const FOUND = /\b(?:leak|flood|water|smoke|alarm)\b(?! (?:sensor|detector|monitor)).{0,40}\b(?:detected|found|sounding|raised|triggered|going off|went off)\b|\b(?:detected|found) (?:an? |some )?(?:leak|flood|water|smoke)\b(?! (?:sensor|detector|alarm|monitor))/i;
    function diaryWrong(e) {
        const msg = String(e.msg || ""), grave = e.level === "error" || e.level === "warn";
        if (e.cat !== "safety" || (SENT.test(msg) && !(grave && /\bfail|\bcould not\b|\bnot sent\b/i.test(msg)))) return false;
        if (e.level === "error") return true;
        if (/\bclear(?:ed)?\b/i.test(msg) && !/\bnot clear/i.test(msg)) return false;
        return grave || (FOUND.test(msg) && !/\b(?:no|not|never)\b/i.test(FOUND.exec(msg)[0]) && !/\bno (?:leak|flood|water|smoke|alarm)/i.test(msg));
    }
    /* Pure: a line taken apart. {door, did, words, src}: whose door it was and
       what it did, where the line tells; the words without what is said twice:
       the plugin that has the lock, the time that stands beside them, and who
       wrote the line where that is plain from it. */
    function diaryLine(e) {
        const at = timeWords(e.time).replace(/^\w{3} /, ""), done = diaryDone(e), did = DID_WORDS[done] || "", full = diaryWhole(e.msg).trim();
        // One lock plugin begins its lines with "Status:", which is no door's name.
        let m = (e.cat === "lock" ? full.replace(/^status: /i, "") : full).replace(/\.$/, "");
        const tail = / at (\d{1,2}(?::\d\d)? ?[ap]m|noon|midnight|\d{1,2}:\d\d)$/i.exec(m);
        if (tail && (/m|noon/i.test(tail[1]) ? tail[1].replace(/ (?=[ap]m)/i, "").toLowerCase() : timeWords(tail[1])) === at) m = m.slice(0, tail.index);
        const named = e.cat === "lock" && /^([^:]{1,80}): (.+)$/.exec(m), what = named ? named[2] : m, door = named ? named[1].replace(/\s*\([^)]*\)$/, "").replace(/ (Lock )?Events$/i, (all, lock) => (lock ? " Lock" : "")) : "";
        const door_ = door.replace(/ Lock$/i, ""), whole = /\b(door|gate|window)s?\b/i.test(door_) ? door_ : door;      // "Front Door Lock" is the front door, "Shed Lock" is a lock
        const verb = named && /^(un|re)?locked|^jammed/i.test(what), words = !named ? m : verb ? `${cap(inSentence(whole).replace(/^the /, ""))} ${what}` : /^(the )?garage door/i.test(what) ? what : `${door}: ${what}`;
        return { did, door: /^(open|shut|stuck)$/.test(done) ? "Garage door" : whole, words: cap(words), src: did || e.src === "Application" || e.src === "Indigo Server" || words.toLowerCase().includes(String(e.src).toLowerCase()) ? "" : e.src };
    }
    /* "4:42pm", and of another day than the list's own "4:42pm on Thursday". */
    const DAY_NAMES = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
    function diaryTime(t) {
        const [, day, time] = /^(?:(\w{3}) )?(.*)$/.exec(timeWords(t));
        return time + (day ? " on " + (DAY_NAMES[day] || day) : "");
    }
    /* The day in a sentence. What is wrong comes first; then the door that was
       unlocked most, then the garage door. from: how far back the list goes, or "". */
    function diaryAnswer(rows, ymd, from) {
        const today = daysAgo(ymd) === 0, back = from && diaryTime(from), gone = !!back && today ? "has been" : "was";
        const all = rows.map(e => ({ e, l: diaryLine(e) })), when = !back ? whenDay(ymd) : today ? "since " + back : "after " + back + (/ on /.test(back) ? "" : " that day"), line = [];
        const at_ = x => "at " + diaryTime(x.e.time);
        const wrong = all.filter(x => diaryWrong(x.e) || x.l.did === "jammed" || x.l.did === "stuck"), doors = {};
        all.filter(x => x.l.did === "unlocked" || x.l.did === "opened").forEach(x => { (doors[x.l.door] = doors[x.l.door] || []).push(x); });
        const total = list => list.reduce((n, x) => n + (x.e.count || 1), 0);
        const told = Object.keys(doors).sort((a, b) => (doors[a][0].l.did === "opened") - (doors[b][0].l.did === "opened") || total(doors[b]) - total(doors[a])).map(d => ({ d, n: total(doors[d]), x: doors[d][0], did: doors[d][0].l.did }));
        // Nothing but a node's number may be known of a lock.
        const say = (t, w) => `${t.d ? cap(inSentence(t.d)) : "A lock"} ${w ? gone : "was"} ${t.did} ${timesWord(t.n)}${w}, ${t.n > 1 ? "last " : ""}${at_(t.x)}`;
        if (wrong.length) {
            // A lock that jammed and has locked since is no longer wrong: what still is goes before it.
            const mended = x => { const now = { jammed: "locked", stuck: "shut" }[x.l.did]; return !!now && !!x.l.door && all.slice(0, all.indexOf(x)).some(o => o.l.did === now && o.l.door === x.l.door); };
            const x = wrong.find(w => !mended(w)) || wrong[0], since = !mended(x) ? "" : x.l.did === "stuck" ? "shut" : "locked", words = x.l.did ? `${x.l.door ? cap(inSentence(x.l.door)) : "A door"}${x.l.did === "jammed" ? (/lock$/i.test(x.l.door) ? "" : x.l.door ? " lock" : "\u2019s lock") + " jammed" : " stuck"}` : x.l.words.replace(/(?: (?:to|from|for|at))? ?[^\s@]+@[^\s@]+/g, "").replace(/\s*\([^)]*\)/g, "").split(/[.;] | [\u2013\u2014] /)[0];
            if (wrong.length > 1) line.push(`${cap(some(wrong.length - 1, "more line"))} like it below.`);
            if (told.length) line.push(say(told[0], " " + when) + ".");
            const short = words.length > 90 ? words.slice(0, words.lastIndexOf(" ", 88)) + "\u2026" : words;
            const after = !since ? "" : daysAgo(ymd) === 0 ? ` It has ${since} since.` : ` It ${since} after that.`;
            return { h1: `${short}${/\d[ap]m\b/.test(short) ? ", logged" : ""} ${at_(x)}.${after}`, line: line.join(" ") };
        }
        if (told.length) return { h1: say(told[0], " " + when) + ".", line: told.slice(1).map(t => say(t, "") + ".").join(" ") };
        return { h1: all.some(x => x.e.cat === "lock") ? `Nothing ${gone} unlocked or opened ${when}.` : `Nothing of note ${when}.`, line: "" };
    }
    function Diary(el, live, answer) {
        let read = null, on = dayAsked(new URLSearchParams(root.location.search).get("date")) || houseDay(), follow = on === houseDay(), seq = 0, kept = null, told = "", last = null, calm = null, open = false;
        const openNotes = new Set();
        el.innerHTML = `<div class="d-days"></div><section class="d-card d-pad d-body" hidden></section>`;
        const body = el.querySelector(".d-body"), paint = dayRow(el.querySelector(".d-days"), go);
        const often = (n) => (n > 1 ? ", " + (n === 2 ? "twice" : n + " times") : "");
        const over = () => cap(dateWords(on));
        function row(e) {
            const l = diaryLine(e), bad = e.level === "error" || e.level === "warn", [first, rest] = noteParts(l.words), key = e.time + e.msg;
            const more = rest ? `<details class="d-fold t-note" data-note="${esc(key)}"${openNotes.has(key) ? " open" : ""}><summary>The rest of it${I("next")}</summary><p>${esc(rest)}</p></details>` : "";
            return `<li${bad ? ' class="is-bad"' : ""}><span class="d-dim">${esc(timeWords(e.time))}</span><span class="t-said">${I(diaryIcon(e))}<span>${esc(first)}${often(e.count)}${l.src ? `<span class="d-s d-dim t-under">${esc(l.src)}</span>` : ""}${more}</span></span></li>`;
        }
        /* What a plugin's start says: "Room Lamps 2.1.0". */
        const pluginName = (e) => (/plugin "(.+)"/.exec(e.msg) || [])[1] || diaryWords(e.msg);
        const plugin = (e) => pluginName(e) + often(e.count);
        /* "Two plugins were started, nine times in all". A new version is the same plugin. */
        function startsWords(starts) {
            const n = starts.reduce((sum, e) => sum + (e.count || 1), 0), k = new Set(starts.map(e => pluginName(e).replace(/\s+v?\d[\w.]*$/, ""))).size;
            return cap(some(k, "plugin was", "plugins were")) + " started" + (n === k ? "" : k === 1 ? " " + timesWord(n) : `, ${timesWord(n)} in all`);
        }
        function render(d) {
            told = houseDay();
            last = d;
            const all = d.diary || [], from = d.diaryFrom || "", starts = all.filter(e => e.cat === "system"), rest = all.filter(e => e.cat !== "system");
            answer(Object.assign({ over: over() }, diaryAnswer(rest, on, from)));
            body.hidden = false;
            root.DashUI.draw(body, (rest.length ? `<ul class="d-when">${rest.map(row).join("")}</ul>` : `<p class="d-dim">A lock, the garage door, a leak or an alarm shows here.</p>`)
                + (starts.length ? `<details class="d-fold"${open ? " open" : ""}><summary>${startsWords(starts)}${I("next")}</summary><ul class="d-when">`
                    + starts.map(e => `<li><span class="d-dim">${esc(timeWords(e.time))}</span><span>${esc(plugin(e))}</span></li>`).join("") + `</ul></details>` : "")
                + (from ? `<p class="d-s d-dim n-after">This list goes back to ${esc(diaryTime(from))}.</p>` : ""));
        }
        /* Today's is asked for without a date, every half minute. A day gone by is asked for once. */
        async function load() {
            if (follow) on = houseDay();
            const today = on === houseDay(), token = seq, want = on;
            if (!today && kept === want) {
                // Left open over midnight, what was yesterday is so no longer.
                if (last && told !== houseDay()) { paint(on); root.DashUI.drawing(() => render(last)); }
                return true;
            }
            paint(on);
            if (kept !== want && !calm) calm = patience(answer, "Reading the diary.");
            const settled = () => { if (calm) calm(); calm = null; };
            try {
                const d = await (today ? ask("activityFeed") : ask("activityFeed", { date: want }));
                if (token !== seq) return true;
                settled();
                kept = want;
                read = { builtAt: Date.now() / 1000 };
                root.DashUI.drawing(() => render(d || {}));
                live(today ? read : null);
            } catch (e) {
                if (token !== seq) return true;
                settled();
                // Lines already read stay, and the page says they are out of date.
                if (kept === want) return live(read, true);
                live(null);
                body.hidden = true;
                answer(Object.assign({ over: over() }, trouble(e, "The diary")));
                if (e && e.status === 400) kept = want;              // no log is kept for it: nothing to ask again
            }
            return true;
        }
        function go(ymd) {
            seq++;
            on = ymd; follow = ymd === houseDay(); kept = last = null;
            keep({ date: follow ? "" : ymd });
            paint(on);
            body.hidden = true;
            answer({ over: over(), h1: "", line: "" });
            load();
        }
        el.addEventListener("toggle", e => {
            const note = e.target.dataset && e.target.dataset.note;
            if (note) openNotes[e.target.open ? "add" : "delete"](note);
            else if (e.target.className === "d-fold") open = e.target.open;
        }, true);
        return { show() { root.DashUI.poll(load, 30000); } };
    }

    // chartSeries is shared with the Meter page: one rule for what a reading holds.
    root.TimelineViews = { nights: Nights, chart: Chart_, diary: Diary, chartSeries, why,
                           day: { row: dayRow, asked: dayAsked, after: dayAfter, dateWords, shortDate, daysAgo, answer: dayAnswer, lastWritten, laneCount, carriedSince, known, spansWords, spansTotal, energyWords, wattWords, missed: MORNING_MISSED_W },
                           words: { minute: minuteWords, name: shortName, cap, trouble, patience, keep, ask },
                           _t: { presenceAge, bandSeen, isTemperature, chartSeries, onShare, compareLabel, compareShift, gridTimes,
                                 onGrid, timeMean, csvCell, csvText, houseStamp, utcStamp, fileName,
                                 spanWords, isOpening, onWords, chartData, unitOf, reading, figure, inSentence,
                                 clockWords, timeWords, offered, diaryWords, diaryIcon, diaryLine, diaryDone, diaryWrong, diaryAnswer, noteParts, hourMarks, dropoutCount, nightAnswer } };
})(typeof window !== "undefined" ? window : globalThis);
