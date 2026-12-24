/*
 * Filename:    home-view.js
 * Description: The words and sums of the Home page. Pure functions over what
 *              the page has already read (the device list, the battery
 *              manager's status and plan, the weather file, rooms.json): no
 *              DOM, no fetch, and no clock of their own for anything shown
 *              (the page passes nowMs). They give plain data and plain words,
 *              never HTML, so the page escapes what it draws. One gives HTML,
 *              its words escaped: roomTile, the tile of a room, because Home
 *              and Every room (menu.html?g=rooms) draw the same one.
 *
 *              No rule is written twice. What is open is Night check's rule
 *              (nightcheck-view.js), a room's state the floor plan's
 *              (floorplan-view.js), the battery's steps the plan page's
 *              (plan-view.js), a radiator's heat its card's (DashTile), and
 *              the functions that came from index.html are here as they were.
 *
 *              Needs, loaded first: dashboards-action.js, dashboards-controls.js,
 *              dashboards-ui.js, energy-calc.js, nightcheck-view.js,
 *              floorplan-view.js, plan-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.1 (3.113.0: money() is today against the standard tariff, and
 *              owed() what Octopus still owes for a free hour)
 */
(function (root) {
    "use strict";

    // The moved functions below read window.X, as they did in index.html.
    const window = root;
    const MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
    const FIRST_WAIT_MS = 20000;          // for the first list after a page is opened: two asks
    const LIST_AGE_MS = 30000;            // Night check's STALE_AFTER_MS: six missed polls
    const INSIGHTS_OLD_MS = 20 * MIN_MS;  // F-009: an older reply is not "just checked"
    const SHOWN_AHEAD_MS = DAY_MS;
    const COMING_MAX = 6;                 // lines for the day ahead
    const FAR_MAX = 2;                    // and for events booked beyond it
    const OPEN_NAMED = 3;                 // more open things than this are listed, not all named

    /* ── moved from index.html, unchanged ──────────────────────────── */
    // ── page logic ────────────────────────────────────────────
    // Client-side mirror of plugin_utils.as_bool — v2 API custom states can
    // arrive as real booleans, 0/1, or the STRINGS "true"/"True".
    const asBool = v => v === true || v === 1 || String(v).toLowerCase() === "true";
    const ATT_MAX_AGE_MS = { devices: 30 * 1000, battery: 11 * 60 * 1000, log: 11 * 60 * 1000,
                             insights: 11 * 60 * 1000, cams: 3 * 60 * 1000 };
    const ATT_NAMES = { devices: "devices", battery: "battery levels", log: "the Indigo log",
                        cams: "the cameras", insights: "each device against its usual behaviour" };
    /* Pure: which of the expected sources cannot vouch for the house just
       now. at is {source: ms of its last good answer}; a source that has
       never answered is `never`. With grace set (the page has just come back
       into view and is asking again) an old answer still counts for a few
       seconds, so the chip does not flicker on every unlock. */
    function attentionUnchecked(at, nowMs, expect, grace) {
        return (expect || []).filter(k => {
            const t = Number((at || {})[k]) || 0;
            if (!(t > 0)) return true;
            return !grace && nowMs - t > ATT_MAX_AGE_MS[k];
        }).map(k => ({ key: k, name: ATT_NAMES[k], never: !((Number((at || {})[k]) || 0) > 0) }));
    }
    /* Pure: everything that needs a look, worst first. Each item is
       {level: "bad"|"warn"|"info", title, detail, href}. An "info" item is
       something unusual rather than something wrong: it can wait, so the
       mark is amber for it and never red. Kept free of the DOM so the
       test can feed it every source and read back the words. */
    function attentionItems(src) {
        src = src || {};
        const out = [];
        const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
        const dev = src.devices || {};
        const errors = dev.errors || 0;
        const lowBatt = dev.lowBatt || 0;
        const andJoin = list => list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : (list[0] || "");
        // Name them while the list is short enough to read at a glance.
        const named = (names, k) => (names && names.length === k && k <= 3) ? names : null;
        // A freezer or a router that must stay on (Settings), and is off.
        const stopped = dev.stopped || [];
        if (stopped.length) {
            const one = stopped.length === 1;
            out.push({ level: "bad", href: "active.html", title: one ? `${stopped[0]} is off` : `${stopped.length} things that must stay on are off`,
                detail: one ? "It must stay on." : named(stopped, stopped.length) ? andJoin(stopped) + "." : "What\u2019s on has the list." });
        }
        if (errors) {
            const nm = named(dev.errNames, errors);
            out.push({ level: "bad", href: "system-health.html",
                title: nm && errors === 1 ? `${nm[0]} is reporting an error` : `${n(errors, "device is", "devices are")} reporting an error`,
                detail: nm && errors > 1 ? andJoin(nm) + "." : "System health says what it reported." });
        }
        const feed = src.log || {};
        const logErrs = feed.errors || 0;
        if (logErrs) {
            const worst = (feed.rows || []).filter(x => x.level === "error" && !x.muted)[0];
            out.push({ level: "bad", href: "alerts.html",
                title: `${n(logErrs, "error", "errors")} in the Indigo log`,
                detail: worst ? `${worst.source}: ${cutShort(worst.message, 110)}` : "Alerts has the detail." });
        }
        // The camera service itself first: when go2rtc is down, or the health
        // summary has stopped being written, there is no per-camera answer.
        if (src.camService === "down") {
            out.push({ level: "bad", href: "cameras.html",
                title: "The camera service is not running",
                detail: "No camera can be checked or shown until it is back." });
        } else if (src.camService === "stale" || src.camService === "unknown") {
            out.push({ level: "warn", href: "cameras.html",
                title: "Camera health is not being updated",
                detail: "The last check is too old to trust, so the cameras may or may not be working." });
        }
        const health = src.cams || {};
        const names = src.camNames || {};
        const offline = Object.keys(health).filter(h => health[h] && health[h].state === "offline");
        if (offline.length) {
            const list = offline.map(h => names[h] || h);
            const joined = list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0];
            out.push({ level: "bad", href: "cameras.html",
                title: offline.length === 1 ? `The ${joined} camera is not answering` : `${n(offline.length, "camera", "cameras")} are not answering`,
                detail: offline.length === 1 ? "No picture for the last three tries." : joined + "." });
        }
        // Out of reach is not a failure, and can wait: a monitor in a car says
        // so whenever the car is out. Its own tile says "Not answering" too.
        // Not so a lock, a radiator or a thing that must stay on.
        const away = dev.away || 0;
        if (away) {
            const nm = named(dev.awayNames, away);
            out.push({ level: dev.awayGrave ? "bad" : "warn", href: "system-health.html",
                title: nm && away === 1 ? `${nm[0]} is not answering` : `${away} devices are not answering`,
                detail: nm && away > 1 ? andJoin(nm) + "." : "System health has the detail." });
        }
        if (lowBatt) {
            const nm = named(dev.lowNames, lowBatt);
            out.push({ level: "warn", href: "system-health.html",
                title: nm && lowBatt === 1 ? `The battery in ${nm[0]} is running low` : `${n(lowBatt, "battery is", "batteries are")} running low`,
                detail: lowSaid(nm && dev.lowItems, dev.lowPct || 20)
                    || (nm && lowBatt > 1 ? andJoin(nm) + ". " : "")
                    + `${dev.lowPct || 20}% or under${dev.lowPast === false ? "" : " in the last two days"}, or the device says so itself.` });
        }
        const ins = src.insights;
        if (ins && ins.ok && !ins.building) {
            for (const i of (ins.insights || [])) out.push({
                level: i.level === "warn" ? "warn" : "info", href: "",
                title: String(i.title || ""), detail: String(i.detail || "") });
        }
        return out;
    }
    /* How low, in place of the rule that put them on the list. battery is the
       lowest figure that stood in the last two days, now the present one: both
       may be missing where only the device's own warning is known. "" where no
       figures were given. */
    function lowSaid(items, under) {
        if (!items) return "";
        const pct = v => (finite(v) == null ? null : Math.round(finite(v)));
        const list = items.map(x => ({ name: x.name, low: pct(x.battery), now: pct(x.now) })).map(x => Object.assign(x, { was: x.low != null && x.now > under, at: x.now == null ? x.low : x.now }));
        if (list.length > 1) return joinAnd(list.map(x => x.name + (x.low == null ? " by its own warning" : x.was ? " down to " + x.low + "%" : " " + x.at + "%"))) + ".";
        const x = list[0];
        return (x.low == null ? "The device says so itself." : x.was ? "It was down to " + x.low + "% in the last two days, and reads " + x.now + "% now." : "At " + x.at + "%.") + " Change it soon.";
    }
    const asRead = (readAt, nowMs) => (readAt > 0 ? Math.min(readAt, nowMs) : nowMs);
    const listOld = (readAt, nowMs) => nowMs - asRead(readAt, nowMs) > LIST_AGE_MS;
    const SIGEN_API_STALE_MS = 120000;
    const SIGEN_DEVICE_STALE_MS = 15 * 60000;
    /* The figures come from SigenEnergyManager through the Dashboards plugin.
       When that is the one that has stopped, it is not the other's fault. */
    const silentPlugin = () => (window.DashGate && window.DashGate.reason && window.DashGate.reason() === "stopped"
        ? "the Dashboards plugin" : "SigenEnergyManager") + " is not answering";
    /* readAt: when the device list was read. The device is judged as it was
       then: a list that has stopped coming proves nothing about the device. */
    function energyFreshness(sigen, sigenAt, nowMs, readAt) {
        if (!sigen) return "no Sigen device";
        if (sigen.enabled === false) return "the Sigen device is disabled in Indigo";
        if (String(sigen.errorState || "").trim()) return "the Sigen device is reporting an error";
        if (sigenAt && nowMs - sigenAt > SIGEN_API_STALE_MS) return silentPlugin();
        const lc = DashUI.serverTime(sigen.lastChanged);
        if (isFinite(lc) && (readAt > 0 ? Math.min(readAt, nowMs) : nowMs) - lc > SIGEN_DEVICE_STALE_MS) return "the Sigen readings have stopped changing";
        return "";
    }
    /* In weak light the plant figure reads low. The energy plugin's status
       says when its solar figure came from the arrays instead, and then that
       is shown. The house is worked out from it with the grid and battery on
       this card, not taken from the status, which can be two minutes older:
       the four add up. Grid + is buying, battery + is charging. An older
       plugin, a stale status or a missing reading leaves the device's. */
    function shownPair(pv, home, st, states) {
        const solar = st && st.solar;
        const grid = parseInt(states.gridPowerWatts), batt = parseInt(states.batteryPowerWatts);
        if (!solar || solar.from_arrays !== true || solar.power_w == null || isNaN(grid) || isNaN(batt)) {
            return { pv, home };
        }
        const shown = Math.round(solar.power_w);
        return { pv: shown, home: Math.max(0, shown + grid - batt) };
    }
    const WEATHER_MAX_AGE_S = 3 * 3600;
    function freshWeather(j, nowMs) {
        if (!j || typeof j !== "object") return null;
        const at = Number(j._writeTs);
        if (isFinite(at) && at > 0 && nowMs / 1000 - at > WEATHER_MAX_AGE_S) return null;
        return j;
    }
    // Wind chill (UK Met Office formula): only valid when T < 10°C and wind > 4.8 km/h.
    // Outside that range "feels like" is essentially the actual temp, so we return null
    // to suppress the line rather than print misleading data.
    function windChill(tempC, windMph) {
        if (!isFinite(tempC) || !isFinite(windMph) || tempC >= 10 || windMph < 3) return null;
        const v = windMph * 1.609344;                    // → km/h
        const fl = 13.12 + 0.6215 * tempC - 11.37 * Math.pow(v, 0.16) + 0.3965 * tempC * Math.pow(v, 0.16);
        return fl;
    }
    // Ecowitt sensors found by STATE SIGNATURE, not hardcoded device ids —
    // the ids that used to sit here were this author's house and nobody
    // else's, so the card read "Ecowitt unavailable" on every other install.
    // The signature is the Ecowitt plugin's own state vocabulary.
    function findBySignature(devices, required, preferName) {
        const hits = devices.filter(d => {
            const s = d.states || {};
            return required.every(k => s[k] !== undefined);
        });
        if (hits.length > 1 && preferName) {
            const named = hits.find(d => preferName.test(d.name || ""));
            if (named) return named;
        }
        return hits[0] || null;
    }
    // v3.23.0: a reading whose value is a bare local timestamp
    // ("2026-09-22 13:00:30", the shape Indigo plugins write for "last
    // seen" / "last detection") is said the way a person says it — "1pm
    // today", "4:15pm yesterday", "Monday at 9:30am", "12 September" —
    // matching the house rule for notifications. Worked out at RENDER time
    // against the viewer's clock, so "today" turns into "yesterday" on its
    // own overnight; a string stored that way would go stale. Anything that
    // is not exactly that shape returns null and is shown as it was.
    function spokenWhen(raw, now) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(raw == null ? "" : raw).trim());
        if (!m) return null;
        const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
        if (isNaN(t.getTime()) || t.getMonth() !== +m[2] - 1) return null;
        now = now || ((window.DashUI && DashUI.houseDate) ? DashUI.houseDate(Date.now()) : new Date());
        const h = t.getHours(), mi = t.getMinutes();
        let clock;
        if (h === 0 && mi === 0) clock = "midnight";
        else if (h === 12 && mi === 0) clock = "noon";
        else {
            const h12 = h % 12 === 0 ? 12 : h % 12;
            clock = h12 + (mi ? ":" + String(mi).padStart(2, "0") : "") + (h < 12 ? "am" : "pm");
        }
        const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const days = Math.round((day(now) - day(t)) / 86400000);
        const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                        "August", "September", "October", "November", "December"];
        if (days <= 0) return clock + " today";      // a clock a little ahead still reads as today
        if (days === 1) return clock + " yesterday";
        if (days < 7) return DAYS[t.getDay()] + " at " + clock;
        return t.getDate() + " " + MONTHS[t.getMonth()] +
               (t.getFullYear() !== now.getFullYear() ? " " + t.getFullYear() : "");
    }
    // House pulse (v2.18.0, moved into the hero v2.30.0): a row of chips — who's
    // home (UniFi presence), zones calling for heat (RAMSES hvacHeaterIsOn),
    // low-battery / device-error counts, and the live grid-carbon reading. Each
    // chip deep-links to its page. All device chips come from the 3s poll.
    // Fire-heater chip (v3.22.0). Broadlink RF 1.4.0 reads the plug a fire runs
    // on and sets heavyLoad while the heater draws power. Shown ONLY while a
    // heater runs, like the VPP chip: an always-on "heater off" would be noise
    // most of the year. The rule for "heats" is the one its row has
    // (DashTile.fireHeats). The link goes to the room
    // the device is filed under in rooms.json, or the heating page without one.
    function fireHeaterChip(devices, rooms) {
        const on = devices.filter(d => d.enabled !== false
            && String((d.states || {}).measuredState || "").toLowerCase() === "on"
            && window.DashTile.fireHeats(d) === true);
        if (!on.length) return null;
        const roomOf = id => {
            for (const [name, r] of Object.entries((rooms && rooms.rooms) || {})) {
                for (const v of Object.values(r || {})) {
                    if (Array.isArray(v) && v.indexOf(id) >= 0) return name;
                }
            }
            return null;
        };
        const room = roomOf(on[0].id);
        const href = room ? "room.html?room=" + encodeURIComponent(room) : "heating.html";
        if (on.length > 1) return { href, text: `${on.length} heaters on` };
        const d = on[0];
        const label = /fire/i.test(d.name || "") ? "Fire" : String(d.name || "Heater");
        const w = parseFloat((d.states || {}).measuredWatts);
        const watts = isFinite(w) ? ` · ${Math.round(w).toLocaleString("en-GB")} W` : "";
        return { href, text: `${label} heater on${watts}` };
    }

    /* What one of the cameras' own sensors tells of, by its name: { kind:
       "person", "vehicle" or "", bell: somebody pressed the button, camera }.
       A tripwire at the doorbell is no press, and a bell may have another
       name. The camera goes by the name it has here (config.js, by address);
       a recorder has one address for many, and there each has its sensor's. */
    const SEEN_KIND = /\s*\b(person|human|vehicle)\b.*$/i;
    function sighting(devices, names) {
        const own = d => String(d.name || "").replace(SEEN_KIND, "").trim(), at = {};
        (devices || []).forEach(d => {
            if (d && d.deviceTypeId === "dahuaDetection" && SEEN_KIND.test(d.name || "")) (at[d.address] = at[d.address] || new Set()).add(own(d).toLowerCase());
        });
        return d => {
            const n = String(d.name || ""), k = (SEEN_KIND.exec(n) || [])[1], several = at[d.address] && at[d.address].size > 1;
            return { kind: !k ? "" : /vehicle/i.test(k) ? "vehicle" : "person",
                     bell: !k && (/\bpress(ed)?$/i.test(n.trim()) || (/doorbell/i.test(n) && !/\b(tripwire|intrusion)\b/i.test(n))),
                     camera: ((!several && (names || {})[d.address]) || own(d) || "Camera").replace(/\s+camera$/i, "") };
        };
    }

    /* ── small words ───────────────────────────────────────────────── */
    const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const numberWord = n => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
    /* A long line cut at a word, with a mark that it was cut. */
    function cutShort(text, most) {
        const t = String(text || "").replace(/\s+/g, " ").trim();
        if (t.length <= most) return t;
        const at = t.lastIndexOf(" ", most - 1);
        return t.slice(0, at > most / 2 ? at : most - 1).replace(/[\s,;:.'"(\u2013\u2014-]+$/, "") + "\u2026";
    }
    // A name that begins with a small letter on purpose, "iMac", keeps it.
    const cap = s => { s = String(s || ""); return /^[a-z][A-Z]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1); };
    const joinAnd = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
    const finite = v => (v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v)) ? null : Number(v));
    const deg = (v, places) => window.DashUI.deg(v, places);

    function clockAt(ms) {
        return window.PlanView.clock(window.DashUI.serverNow(ms).min);
    }
    function ymdAt(ms) { return window.DashUI.serverNow(ms).ymd; }

    /* A past time after "since": "4:10pm", "4:10pm yesterday", "Monday at
       4:10pm", "12 December". */
    function sinceWords(ms, nowMs) {
        const at = window.DashUI.serverNow(ms), p2 = n => String(n).padStart(2, "0");
        const said = spokenWhen(at.ymd + " " + p2(Math.floor(at.min / 60)) + ":" + p2(at.min % 60), window.DashUI.houseDate(nowMs));
        return String(said || "").replace(/ today$/, "");
    }
    /* The same after a word of its own: "at 4:10pm", "at 4:10pm yesterday",
       "on Monday at 4:10pm", "on 12 December". */
    function atWords(ms, nowMs) {
        const said = sinceWords(ms, nowMs);
        return !said ? "" : (/^(\d{1,2}(:\d\d)?[ap]m|noon|midnight)\b/.test(said) ? "at " : "on ") + said;
    }
    /* When a window or door was opened, by the plugin's own record; '' when
       it did not see it happen, and for a lock or a garage, which it does not
       time. */
    function openedAt(id, nowMs) {
        const ms = window.DashUI.openFor ? window.DashUI.openFor(id, nowMs) : null;
        return ms == null ? "" : sinceWords(nowMs - ms, nowMs);
    }

    function pounds(v) {
        const p = Math.round(v * 100);
        return Math.abs(p) < 100 ? (p < 0 ? "\u2212" : "") + Math.abs(p) + "p" : window.DashCalc.gbp(p / 100);
    }

    /* A name inside a sentence: "the kitchen window", "Alex's window". Words
       in capitals (TV) and possessives keep their capitals. */
    function inSentence(name) {
        const words = String(name || "").trim().split(/\s+/);
        const owned = /['\u2019]s$/i.test(words[0] || "");
        const text = words.map(w => (/['\u2019]s$/i.test(w) || (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w))) ? w : w.toLowerCase()).join(" ");
        return owned || /^the\s/i.test(text) ? text : "the " + text;
    }

    /* ── the answer ────────────────────────────────────────────────── */
    /* What a row that is not shut says, as "the garage door is open". */
    function openPhrase(kind, row) {
        const words = row.r.words;
        if (kind === "locks") {
            const door = String(row.name).replace(/\s+lock$/i, "") || row.name;
            if (row.r.key === "jammed") return inSentence(door) + " lock is jammed";
            if (words === "did not lock fully") return inSentence(door) + " did not lock fully";
            return inSentence(door) + " is " + words;
        }
        return inSentence(row.name) + " is " + words;
    }
    /* Locks and garage doors before the rest: where only some are named, it
       is those a person must not miss. */
    const OPEN_ORDER = ["locks", "garages", "openings"];
    function openLine(open, shut, rest) {
        const more = open.length - OPEN_NAMED;
        if (open.length === 1) {
            const first = open[0].since ? "It has been open since " + open[0].since + "." : "";
            return [first, rest || (shut ? "Everything else is shut." : "")].filter(Boolean).join(" ");
        }
        let names = open.map(o => (o.since ? o.words.replace(/ is open$/, " has been open since " + o.since) : o.words));
        if (more > 0) {
            names = open.slice(0, OPEN_NAMED).map(o => o.words);
            // "Nine things are open." stands over it.
            if (names.every(w => / is open$/.test(w))) names = names.map(w => w.replace(/ is open$/, ""));
            names.push(numberWord(more) + " more");
        }
        return cap(joinAnd(names)) + "." + (rest ? " " + rest : "");
    }
    function silentName(kind, row) {
        const n = inSentence(row.name);
        return kind === "locks" && !/\block$/i.test(n) ? n + " lock" : n;
    }
    function silentWords(names, gone) {
        const out = [];
        if (names.length) {
            out.push("No answer from " + (names.length > 3 ? numberWord(names.length) + " sensors" : joinAnd(names)) + ".");
        }
        if (gone) {
            out.push(gone === 1 ? "A chosen sensor is no longer in the house."
                                : cap(numberWord(gone)) + " chosen sensors are no longer in the house.");
        }
        return out.join(" ");
    }

    /* The plugin is being restarted and this page has had no list yet: it is
       back in seconds, so the page says that at once (F-192). */
    function restarting(night) { return !!night.restarting && !night.fromCache && !(night.lastGoodMs > 0); }
    /* Has the device list stopped coming (Night check's rule)? */
    function listStopped(night) {
        if (night.fromCache) return true;
        if (night.lastGoodMs > 0) return night.nowMs - night.lastGoodMs > LIST_AGE_MS;
        return !!night.down || neverCame(night);
    }
    /* A page that has been open a while and has had no list at all. */
    function neverCame(night) {
        return !night.fromCache && !night.down && !(night.lastGoodMs > 0) &&
               night.openedMs > 0 && night.nowMs - night.openedMs > FIRST_WAIT_MS;
    }

    /* The sentence about the outside doors and windows. `guest`: a paired
       guest's browser. `asking`: which of them count is not known yet, so nothing is said to be open that may
       not be one of them. `unread`: it could not be had, so they all count.
       `lastVerdict`: what was made of the last reading while it was fresh.
       Judged now, hours later, every sensor in it would have gone silent. */
    const COUNTS_ALL = "Every door and window is counted for now, because the choice made on Night check could not be read.";
    function shutSentence(night, siteName) {
        const NC = window.NightCheckView;
        if (restarting(night)) {
            return { kind: "stopped", title: "The dashboard is restarting.", told: [], note: "This page will fill in by itself." };
        }
        if (neverCame(night)) {
            return { kind: "stopped", title: "Cannot tell: no reading yet.", told: [],
                     note: "The house has not sent its readings since this page was opened. Still asking." };
        }
        if (listStopped(night)) {
            const at = night.lastGoodMs > 0 ? night.lastGoodMs : null;
            const last = night.lastVerdict || (at && night.devices ? NC.check(night.devices, night.setup, at).verdict : null);
            const v = NC.staleVerdict(last, at ? window.DashUI.ago(night.nowMs - at, { words: true }) : "",
                                      at ? clockAt(at) : "", !!night.down);
            const sub = at ? v.sub.replace(" at " + clockAt(at), " " + atWords(at, night.nowMs)) : v.sub;
            // Just shown again, on a slow line: asked, and not answered yet.
            if (at && !night.down && !night.fromCache && night.nowMs - night.openedMs <= FIRST_WAIT_MS) {
                return { kind: "stopped", title: "Cannot tell yet: asking the house.", told: [], verdict: last, note: sub.replace(/^No reading[^.]*\.\s*/, "") };
            }
            return { kind: "stopped", title: v.title + ".", told: [], verdict: last, note: sub };
        }
        if (!night.devices || night.asking) return { kind: "waiting", title: "", note: "", told: [] };
        // A guest's device is not told which of them count, so nothing is said of them.
        if (night.guest) return { kind: "site", title: siteName || "Home", note: "", told: [], verdict: null };
        const res = NC.check(night.devices, night.setup), verdict = res.verdict;
        const rows = res.rows;
        const open = [], silent = [], told = [];
        let shut = 0;
        for (const kind of ["openings", "locks", "garages"]) {
            for (const row of rows[kind]) {
                const k = row.r.key;
                if (k === "unknown") { silent.push(silentName(kind, row)); told.push(row.id); }
                else if (k === "shut" || k === "locked") shut++;
                else {
                    open.push({ id: row.id, kind, words: openPhrase(kind, row),
                                since: row.r.words === "open" ? openedAt(row.id, night.nowMs) : "" });
                    told.push(row.id);
                }
            }
        }
        const gone = res.missing.length;
        if (!shut && !open.length && !silent.length && !gone) {
            return { kind: "site", title: siteName || "Home", note: "", told, verdict };
        }
        const rest = [silentWords(silent, gone), night.unread && (open.length || silent.length) ? COUNTS_ALL : ""].filter(Boolean).join(" ");
        if (open.length) {
            open.sort((a, b) => OPEN_ORDER.indexOf(a.kind) - OPEN_ORDER.indexOf(b.kind));
            const things = open.some(o => o.kind === "locks") ? "open or unlocked" : "open";
            return {
                kind: "open", told, open, verdict,
                title: open.length === 1 ? cap(open[0].words) + "."
                    : cap(numberWord(open.length)) + " things are " + things + ".",
                note: openLine(open, shut, rest),
            };
        }
        if (rest) {
            return { kind: "unknown", title: "Cannot tell if the house is shut.", told, verdict,
                     note: rest + (shut ? " Everything else is shut." : "") };
        }
        return { kind: "shut", note: "", told, verdict,
                 title: rows.locks.length ? "Everything is shut and locked." : "Everything is shut." };
    }

    /* The radiators, as the Heating page picks them: those rooms.json files as
       radiators, or anything with a zone's readings when it names none. */
    function heatingZones(devices, roomsJson) {
        const ids = new Set();
        for (const r of Object.values((roomsJson && roomsJson.rooms) || {})) (r.radiators || []).forEach(id => ids.add(id));
        return (devices || []).filter(d => {
            if (ids.size) return ids.has(d.id);
            const s = d.states || {};
            return s.temperatureInput1 !== undefined && (s.setpointHeat !== undefined || d.setpointHeat != null);
        }).filter(d => d.enabled !== false);
    }

    /* "Two radiators are heating.", counted as the Heating page counts them. A
       radiator that cannot be read is never counted as not heating without
       saying so. A floor's own thermostat (notRoomTemp) is no radiator, unless
       that is all there is, and is told of by its name while it is on. '' where
       there is no zoned heating. */
    function heatingWords(devices, roomsJson, nowMs, notRoomTemp) {
        const floors = new Set((notRoomTemp || []).map(Number)), all = heatingZones(devices, roomsJson);
        const rads = all.filter(d => !floors.has(Number(d.id))), zones = rads.length ? rads : all;
        if (!zones.length) return { text: "", calling: null };
        const Z = window.DashTile.zone;
        const live = zones.filter(d => !Z.notLive(d) && !Z.stale(d, nowMs)), n = live.filter(d => Z.heating(d, nowMs)).length, cold = live.some(d => Z.cooling(d));
        const old = zones.filter(d => Z.unmeasured(d, nowMs)).length, gone = zones.length - live.length - old;
        // A house with thermostats on its walls and no valves is told of those.
        const valves = zones.some(d => Z.valve(d)), what = valves ? " radiator" : " thermostat";
        const tell = (k, one, more) => (k ? " " + cap(numberWord(k)) + what + (k === 1 ? " " + one : "s " + more) : "");
        let text = !live.length ? (valves ? "Cannot tell if any radiator is heating." : "Cannot tell if the heating is running.")
            : !valves ? (n ? "The heating is running." : cold ? "" : "The heating is not running.") : n ? tell(n, "is heating.", "are heating.").trim() : "No radiators are heating.";
        if (cold) text = (text + " The cooling is running.").trim();
        if (live.length) text += tell(gone, "is not answering.", "are not answering.") + tell(old, "has sent no temperature for hours.", "have sent no temperature for hours.");
        const on = all.filter(d => !zones.includes(d) && Z.heating(d, nowMs)).map(d => Z.named(d));
        if (on.length) text += " " + cap(joinAnd(on)) + (on.length > 1 ? " are on." : " is on.");
        return { text, calling: live.length ? n : null };
    }

    /* A room in a sentence: "in the Kitchen", "in Bedroom 2", "on the Drive",
       "upstairs". */
    function inRoom(name) {
        const n = String(name || "").trim();
        if (/^(up|down)stairs$|^(out|in)(side|doors)$/i.test(n)) return n.toLowerCase();
        const bare = /\d$/.test(n) || /['\u2019]s?\s/.test(n) || /^the\s/i.test(n);
        const on = /\b(drive(way)?|patio|landing|terrace|balcony|deck(ing)?|lawn|roof)$/i.test(n);
        return (on ? "on " : "in ") + (bare ? "" : "the ") + n;
    }
    /* The sentence and the line under it. night: {devices, setup, asking, unread,
       lastGoodMs, fromCache, down, nowMs}; parts: {siteName, rooms, weather, devices,
       roomsJson}. */
    function answer(night, parts) {
        parts = parts || {};
        const s = shutSentence(night, parts.siteName);
        const line = [];
        const out = { kind: s.kind, title: s.title, line, told: s.told, open: s.open || [], verdict: s.verdict || null, indoorRooms: [], indoor: null,
                      calling: null, href: "nightcheck.html" };
        const say = (t, b) => line.push(b ? { t, b: true } : { t });
        const gap = () => { if (line.length) say(" "); };
        // Readings that have stopped make the rest of the line old as well.
        if (s.kind === "stopped" || s.kind === "waiting") { if (s.note) say(s.note); return out; }
        if (s.note) say(s.note);

        const counted = (parts.rooms || []).filter(r => r.temp != null && !r.marked && !r.outside && !r.unheated);
        if (counted.length) {
            out.indoorRooms = counted.map(r => r.name);
            out.indoor = counted.reduce((a, r) => a + r.temp, 0) / counted.length;
        }
        const w = parts.weather;
        const outside = w && w.temp != null ? w.tempText : "";
        if (out.indoor != null || outside) {
            gap();
            if (out.indoor != null) {
                say(deg(out.indoor) + "\u00b0", true);
                say(counted.length > 1 ? " indoors on average" : " indoors");
                if (outside) say(" and ");
            }
            if (outside) {
                say(outside, true);
                say(w.source === "forecast" ? " outside, by the forecast" : " outside");
            }
            say(".");
        }
        const heat = heatingWords(night.devices, parts.roomsJson, night.nowMs, (window.INDIGO_CONFIG || {}).notRoomTemp);
        out.calling = heat.calling;
        if (heat.text) { gap(); say(heat.text); }
        const fire = fireHeaterChip(night.devices, parts.roomsJson);
        if (fire) { gap(); say(fire.text.replace(" \u00b7 ", ", using ") + "."); }
        return waterFirst(out, (parts.rooms || []).filter(r => r.wet));
    }
    /* Water on a floor is said before every door: "Everything is shut and
       locked." over a wet floor reads as all is well. plain: the same answer
       without it, for a page that says it in words of its own. */
    function waterFirst(a, wet) {
        if (!wet.length) return a;
        const doors = a.kind === "site" ? [] : [{ t: a.title }].concat(a.line.length ? [{ t: " " }] : []);
        return Object.assign({}, a, { plain: a, title: "Water was found " + joinAnd(wet.map(r => inRoom(r.name))) + ".", line: doors.concat(a.line),
                                      href: wet.length === 1 ? wet[0].href : "menu.html?g=rooms" });
    }

    /* ── the line over the sentence ────────────────────────────────── */
    /* The presence devices, named as today's chips name them. Somebody whose
       device cannot say is in neither list. */
    function peopleAt(devices) {
        const home = [], away = [];
        (devices || []).filter(d => d.deviceTypeId === "unifiClient" && d.enabled !== false).forEach(d => {
            const name = String(d.name || "").replace(/^Presence\s*[-\u2013]\s*/, "")
                .replace(/\s+iPhone.*$/i, "").trim() || String(d.name || "");
            const where = String((d.states || {}).presence || "").toLowerCase();
            if (String(d.errorState || "").trim()) return;
            if (where === "home") home.push(name);
            else if (where === "away") away.push(name);
        });
        const az = (a, b) => a.localeCompare(b);
        return { home: home.sort(az), away: away.sort(az) };
    }
    function peopleWords(devices) {
        const p = peopleAt(devices);
        const at = p.home.length ? joinAnd(p.home) + (p.home.length > 1 ? " are at home" : " is at home") : "";
        if (!p.away.length) return at ? at + "." : "";
        const many = p.away.length > 1;
        if (!at) return joinAnd(p.away) + (many ? " are out." : " is out.");
        return at + ", " + joinAnd(p.away) + (many ? " are out." : " is out.");
    }
    function over(nowMs, devices) {
        const h = Math.floor(window.DashUI.serverNow(nowMs).min / 60);
        const greeting = (h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + ".";
        const date = window.DashUI.houseDate(nowMs).toLocaleDateString("en-GB",
            { weekday: "long", day: "numeric", month: "long" }).replace(",", "") + ".";
        return { greeting, date, text: greeting + " " + date, people: peopleWords(devices), clock: clockAt(nowMs) };
    }

    /* ── what needs a look ─────────────────────────────────────────── */
    /* F-008: the usual-behaviour check says how much it covered. */
    function insightsName(reply) {
        const c = reply && reply.checked;
        if (!c) return ATT_NAMES.insights;
        const n = (k, one, many) => (k > 0 ? k + " " + (k === 1 ? one : many) : "");
        const bits = [n(c.devices, "device", "devices"), n(c.sensors, "sensor", "sensors"),
                      n(c.batteries, "battery", "batteries"),
                      c.rooms > 0 ? "the temperature in " + c.rooms + (c.rooms === 1 ? " room" : " rooms") : ""].filter(Boolean);
        return bits.length ? "the usual behaviour of " + joinAnd(bits) : ATT_NAMES.insights;
    }

    /* sources: see the page's own refreshers (devices, lowBatteries,
       logErrors, homeInsights, streams.json) with the time of each last good
       answer. told: the ids the sentence already names. open: what is open;
       more than the line can name are all listed here, first. tone is "bad"
       when the list holds something open, unlocked or failed, "warn" when
       there is only something to see to one day. */
    function things(sources, told, open) {
        const src = sources || {};
        const nowMs = src.nowMs;
        const named = new Set((told || []).map(Number));
        const devices = src.devices || null;
        const low = (src.battery && src.battery.items) || [];
        let counts = null, listed = new Set();
        if (devices) {
            const T = window.DashTile, grave = d => T.mustStayOn(d) || T.isLock(d) || /Thermostat/.test(String(d.class || ""));
            const why = d => T.unknownReason(d, src.devicesAt), inRed = new Set((src.quiet || []).filter(d => d.red).map(d => Number(d.id)));
            // One that must not be missed counts whether or not its plugin calls it an error, and so
            // does a door, a window or a fridge that has gone quiet: its room is red for it.
            const lost = d => inRed.has(Number(d.id)) && !!why(d);
            const bad = devices.filter(d => d.enabled !== false && !named.has(Number(d.id)) && (String(d.errorState || "") !== ""
                || lost(d) || (grave(d) && why(d) === "not answering")));
            const away = bad.filter(d => lost(d) || why(d) === "not answering");
            const failed = bad.filter(d => !away.includes(d));
            const stopped = devices.filter(d => d.enabled !== false && !d.checking && T.mustStayOn(d) && !why(d) && T.state(d.onState) === false);
            listed = new Set(bad.map(d => Number(d.id)));
            counts = { stopped: stopped.map(d => String(d.name || "")), errors: failed.length, errNames: failed.map(d => String(d.name || "")), errIds: failed.map(d => d.id),
                       away: away.length, awayNames: away.map(d => String(d.name || "")), awayGrave: away.some(d => lost(d) || grave(d)),
                       lowBatt: low.length, lowPct: src.battery && src.battery.threshold,
                       lowPast: !(src.battery && src.battery.history === false),
                       lowNames: low.map(x => String(x.name || "")),
                       lowItems: low.every(x => "battery" in x) ? low.map(x => ({ name: String(x.name || ""), battery: x.battery, now: x.now })) : null };
        }
        // F-009: an insights reply worked out long ago is neither listed nor
        // called checked; the page asks again.
        const ins = src.insights;
        const madeMs = ins && finite(ins.generated) != null ? ins.generated * 1000 : null;
        const insightsOld = madeMs != null && nowMs - madeMs > INSIGHTS_OLD_MS;
        const askAgain = [];
        if (insightsOld || (ins && ins.building)) askAgain.push("insights");
        const useIns = ins && !insightsOld ? ins : null;

        const items = attentionItems({
            devices: counts, log: src.log, cams: src.cams, camService: src.camService,
            camNames: src.camNames || {},
            insights: useIns && { ...useIns, insights: (useIns.insights || [])
                .filter(i => !(named.has(Number(i.deviceId)) && i.kind !== "battery")) },
        }).map(i => ({ say: i.title, detail: i.detail, href: i.href, level: i.level,
                       kind: kindOf(i) }));

        const expect = ["devices", "battery"];
        if (src.heavyStarted !== false) {
            expect.push("log");
            if (!(ins && ins.ok === false)) expect.push("insights");
            if (src.hasCameras && !["down", "stale", "unknown"].includes(src.camService)) expect.push("cams");
        }
        const at = { devices: src.devicesAt, battery: src.batteryAt, log: src.logAt,
                     insights: insightsOld ? 0 : src.insightsAt, cams: src.camsAt };
        const unchecked = attentionUnchecked(at, nowMs, expect, src.grace);
        const stale = {};
        unchecked.forEach(u => { stale[u.key] = true; });
        const checked = [];
        if (devices && !stale.devices) checked.push(ATT_NAMES.devices);
        if (src.battery && !stale.battery) checked.push(ATT_NAMES.battery);
        if (src.log && !stale.log) checked.push(ATT_NAMES.log);
        if (src.cams && !stale.cams && !Object.values(src.cams).some(x => !x || x.state === "unknown")) checked.push(ATT_NAMES.cams);
        if (useIns && useIns.ok && !useIns.building && !stale.insights) checked.push(insightsName(useIns));
        const notes = [];
        if (checked.length) notes.push((items.length ? "Checked " : "Nothing out of the ordinary in ") + joinAnd(checked) + ".");
        if (unchecked.length) notes.push("Not checked just now: " + joinAnd(unchecked.map(u => u.name)) + ".");
        const quiet = quietWords((src.quiet || []).filter(d => !d.byDesign && !named.has(Number(d.id)) && !listed.has(Number(d.id))));
        if (quiet) notes.push(quiet);
        const n = items.length;
        const others = !n ? "" : n + (named.size ? " other" : "") + (n === 1 ? " thing" : " things") + " to look at";
        const all = (open || []).length > OPEN_NAMED ? open : [];
        const pill = all.length ? "See all " + all.length + (n ? ", and " + others : "") : others;
        const tone = all.length || items.some(i => i.level === "bad") ? "bad" : n ? "warn" : "";
        const rows = all.map(o => ({ say: cap(o.words), detail: o.since ? "Since " + o.since + "." : "",
                                     href: "nightcheck.html", level: "bad", kind: "open" }));
        return { items: rows.concat(items), count: n, pill, tone, notes, unchecked: unchecked.map(u => u.key), askAgain };
    }
    /* A device that does not answer, though its plugin raises no error (told to
       say nothing when it is unplugged, say): not counted as a thing to look at,
       but the list owns up to it. battery: the usual reason does not hold for
       one that no switch on a wall can turn off. */
    function quietWords(quiet) {
        if (!quiet.length) return "";
        const names = quiet.slice(0, OPEN_NAMED).map(d => inSentence(d.name)), many = quiet.length > 1 || window.DashTile.words.isAre(quiet[0].name) === "are";
        if (quiet.length > OPEN_NAMED) names.push(numberWord(quiet.length - OPEN_NAMED) + " more");
        return cap(joinAnd(names)) + (many ? " are" : " is") + " not answering."
            + (quiet.some(d => d.battery) ? "" : (many ? " They" : " It") + " may be switched off at the wall.");
    }
    function kindOf(i) {
        const byPage = { "system-health.html": /battery|batteries/i.test(i.title) ? "battery" : "error",
                         "alerts.html": "log", "cameras.html": "camera", "active.html": "off" };
        return byPage[i.href] || "unusual";
    }

    /* ── the battery card ──────────────────────────────────────────── */
    const fresh = (status, at, nowMs) => (status && !(at > 0 && nowMs - at > SIGEN_API_STALE_MS) ? status : null);

    // The step that is on. One that begins within five minutes counts only where no other is on: a new plan may start a little ahead.
    function runAt(plan, nowMs) {
        const on = early => (plan.runs || []).find(r => Date.parse(r.start) <= nowMs + early && Date.parse(r.end) > nowMs);
        return on(0) || on(5 * MIN_MS) || null;
    }
    function aboutPct(v) { const n = finite(v); return n == null ? "" : Math.round(n) + "%"; }

    // `status`: the manager's own while it is fresh, else null.
    function planLine(plan, status, pct, nowMs) {
        const PV = window.PlanView;
        if (!plan) return "The battery plan has not arrived.";
        const v = PV.verdict(plan, nowMs);
        if (v.state === "none") return "There is no battery plan at the moment.";
        if (v.state === "old") return "The battery plan is out of date.";
        const waits = PV.waits(plan, status, nowMs), now = runAt(plan, nowMs);
        if (waits.sale && !waits.cheap) return waits.say;
        const later = (plan.runs || []).filter(r => r !== now && Date.parse(r.start) > nowMs);
        const at = iso => clockAt(Date.parse(iso));
        const horizon = Date.parse((plan.summary || {}).to);
        const cut = r => isFinite(horizon) && Date.parse(r.end) >= horizon;
        if (now && now.action === "charge") return "Charging at the cheap rate until " + at(now.end) + ".";
        if (now && now.action === "sell") {
            return "Selling until " + at(now.end) + (aboutPct(now.socEndPct) ? ", then about " + aboutPct(now.socEndPct) : "") + ".";
        }
        if (now && now.action === "hold") return "Holding its charge until " + at(now.end) + ".";
        const next = later.find(r => r.action === "charge" || r.action === "sell");
        if (next && next.action === "charge" && aboutPct(next.socStartPct)) {
            return "About " + aboutPct(next.socStartPct) + " at " + at(next.start) + ", then it charges.";
        }
        if (next && next.action === "sell") return "Selling from " + at(next.start) + (cut(next) ? "" : " to " + at(next.end)) + ".";
        const s = plan.summary || {};
        if (s.fullNow && pct != null && pct >= 99) return "Full.";
        if (s.fullAt && Date.parse(s.fullAt) > nowMs) return "About full by " + at(s.fullAt) + ".";
        if (s.lowestAt && finite(s.lowestPct) != null && Date.parse(s.lowestAt) > nowMs) {
            return "About " + aboutPct(s.lowestPct) + " at " + at(s.lowestAt) + ".";
        }
        return "Running the house.";
    }

    function statesOf(device) {
        if (!device || !device.states) return null;
        return window.DashCalc.dailyStates ? window.DashCalc.dailyStates(device.states) : device.states;
    }
    /* "Not live: SigenEnergyManager is not answering. Last change at 4:10pm.";
       '' while the readings are live. Once the whole list has stopped coming
       the page gives its time instead, and neither the battery nor the energy
       plugin is blamed for it. */
    function notLive(device, st, nowMs, opts) {
        const old = listOld(opts.readAtMs, nowMs);
        const why = device ? energyFreshness(device, old ? 0 : opts.statusAtMs, nowMs, opts.readAtMs)
            : st || old ? "" : silentPlugin();
        const at = why && device && device.lastChanged ? window.DashUI.serverTime(device.lastChanged) : NaN;
        return !why ? "" : "Not live: " + why + "." + (isFinite(at) ? " Last change " + atWords(at, nowMs) + "." : "");
    }

    /* opts: {statusAtMs, readAtMs, device, available}. `old`: as it was when
       the readings stopped. `known`: a figure that can be named elsewhere. */
    function battery(status, plan, nowMs, opts) {
        opts = opts || {};
        if (opts.available === false) return null;
        const st = fresh(status, opts.statusAtMs, nowMs);
        const device = opts.device || null;
        const why = notLive(device, st, nowMs, opts), old = !st && listOld(opts.readAtMs, nowMs);
        const s = statesOf(device) || {};
        let pct = st && st.battery ? finite(st.battery.soc_pct) : null;
        if (pct == null) pct = finite(s.batterySoc);
        const reserve = plan ? finite(plan.ownReservePct) : null;
        const line = why || (pct == null ? "No reading from the battery." : old || opts.guest ? "" : planLine(plan, st, pct, nowMs));
        return { pct, pctText: pct == null ? "\u2014" : Math.round(pct) + "%", reservePct: reserve,
                 low: pct != null && reserve != null && !why && !old && pct <= reserve + 3,
                 line, old, known: pct != null && !why, stale: !!why || old || pct == null, href: "energy.html" };
    }

    /* ── what Octopus still owes for a free hour ───────────────────── */
    const NUMBERS = ["no", "a", "two", "three", "four", "five", "six"];
    /* The figure of a day with a free hour looks bad until Octopus pays it back,
       a day or a week later, so the page says what is still to come. One
       sentence, for Home, Energy and Money. days: {from, to}, "YYYY-MM-DD", both
       today unless given. {pence, hours, say}, or null when nothing is owed;
       pence null while it is not worked out, an hour still running included. */
    function owed(status, nowMs, days) {
        const oct = (status || {}).octopus_sessions || {};
        const from = (days && days.from) || ymdAt(nowMs), to = (days && days.to) || from;
        const inside = ymd => ymd >= from && ymd <= to;
        const claims = (Array.isArray(oct.free_hour_credits) ? oct.free_hour_credits : []).filter(c => c && inside(String(c.date)));
        let hours = 0, pence = 0, known = true;
        claims.forEach(c => {
            if (c.state === "paid" || c.state === "nothing_due") return;
            hours += finite(c.hours) || 1;
            const p = finite(c.owed_p) != null ? finite(c.owed_p) : finite(c.expected_p);
            if (p == null || c.state === "measuring") known = false; else pence += p;
        });
        // A claim is made once the hour is over. From its first minute until then it is told by the booking.
        const booked = {};
        (oct.upcoming || oct.windows || []).forEach(w => {
            const start = Date.parse(w && w.start), end = Date.parse(w && w.end);
            if (w && w.direction === "WEEKEND_HAPPY_HOUR" && (w.joined || !oct.upcoming) && start <= nowMs && end > start && inside(ymdAt(start))) {
                booked[ymdAt(start)] = (booked[ymdAt(start)] || 0) + (end - start) / HOUR_MS;
            }
        });
        Object.keys(booked).forEach(ymd => {
            const told = claims.filter(c => c.date === ymd).reduce((n, c) => n + (finite(c.hours) || 1), 0);
            if (booked[ymd] - told > 0.1) { hours += booked[ymd] - told; known = false; }
        });
        hours = Math.max(1, Math.round(hours)) * (hours > 0);
        if (!hours || (known && pence < 0.5)) return null;
        const many = (NUMBERS[hours] || hours) + " free hour" + (hours === 1 ? "" : "s");
        return { pence: known ? Math.round(pence) : null, hours,
                 say: known ? "Not in this yet: about " + pounds(pence / 100) + " that Octopus owes for " + many + "."
                     : "Not in this yet: what Octopus owes for " + many + "." };
    }

    /* ── today's money ─────────────────────────────────────────────── */
    const NO_SAVING = {
        adding: "Adding it up.",
        failed: "Today\u2019s saving could not be worked out.",
        no_region: "There is no standard price to compare it with.",
        no_prices: "There is no standard price to compare it with.",
    };
    /* Today against Octopus's standard tariff with no panels and no battery, from
       money_today, the plugin's own block in the status (savings_model.py): whole
       pence, and nothing is worked out here. Energy, Money and the favourite tile
       take their figure from the same sum.
       opts: {statusAtMs, readAtMs, available}.
         figure, title  better or worse off; with no standard price, the cost
         costText, costLabel, standardText   the two that it is the difference of,
                        the standing charge in both
         heldText, held what the battery holds more or less than at midnight,
                        which is the rest of the difference
         owed           what the figure leaves out and somebody will still pay:
                        owed()'s sentence, and Axle's for a grid event of today
                        (money_today.event); or empty
         line           the two in one sentence, for a phone and a screen reader
         why            what the bars leave unsaid, or why there is no figure
         bars           {cost, held, standard}, per cent of the longest. The held
                        part is the end of the cost's bar where the battery holds
                        more, and is added to it where it holds less */
    function money(status, nowMs, opts) {
        opts = opts || {};
        if (opts.available === false) return null;
        const st = fresh(status, opts.statusAtMs, nowMs);
        const out = { title: "Better off today", value: null, figure: "\u2014", good: false, state: "", cost: null, costText: "", costLabel: "Cost so far",
                      standardText: "", held: "", heldText: "", owed: "", line: "", why: "", bars: null, href: "money.html" };
        if (!st) {
            out.why = listOld(opts.readAtMs, nowMs) ? "No reading since " + sinceWords(opts.readAtMs, nowMs) + "." : cap(silentPlugin()) + ".";
            return out;
        }
        // Not there: a plugin before 3.113.0. Null: one that met a fault.
        const t = st.money_today || { state: st.money_today === null ? "failed" : "adding" }, gbp = p => (finite(p) == null ? null : p / 100);
        out.state = t.state;
        const cost = gbp(t.cost), standard = gbp(t.std), held = gbp(t.held), better = gbp(t.better);
        if (cost != null) {
            out.cost = cost;
            out.costText = pounds(Math.abs(cost));
            if (cost < 0) out.costLabel = "Paid you so far";
        }
        if (standard != null) out.standardText = pounds(standard);
        if (held != null && held !== 0) {
            out.heldText = pounds(Math.abs(held));
            out.held = (held > 0 ? "Held in" : "Taken from") + " the battery, worth " + out.heldText + ".";
        }
        if (t.state !== "adding") {
            const due = owed(st, nowMs), axle = "what Axle pays for today\u2019s grid event.";
            out.owed = !t.event ? (due ? due.say : "") : due ? due.say.replace(/\.$/, ", and ") + axle : "Not in this yet: " + axle;
        }
        const costs = cost == null ? "" : cost < 0 ? "Paid you " + out.costText + " so far" : "Cost " + out.costText + " so far";
        const against = standard == null ? "" : cost < 0 ? ", where the standard tariff would have cost " + out.standardText : ", against " + out.standardText + " on the standard tariff";
        if (better != null) {
            out.value = better;
            out.title = better < 0 ? "Worse off today" : "Better off today";
            out.figure = pounds(Math.abs(better));
            out.good = better > 0;
            out.why = [out.held, out.owed].filter(Boolean).join(" ");
        } else {
            const none = NO_SAVING[t.state] || (cost == null ? "Today\u2019s figures are not ready yet." : (t.missing || []).join() === "battery" ? "What the battery holds is not known, so there is no saving to give yet."
                : (t.missing || []).length ? "A reading is missing, so there is no saving to give yet." : "Only part of today was counted, so there is no saving to give.");
            if ((t.state === "no_region" || t.state === "no_prices") && cost != null) {
                out.title = cost < 0 ? "Electricity paid you today" : "Electricity today";
                out.figure = out.costText;
            }
            out.why = [none, out.owed].filter(Boolean).join(" ");
        }
        out.line = !costs ? "" : costs + against + ".";
        if (cost != null && standard != null && (better != null || held == null)) {
            const kept = held || 0, whole = Math.max(cost + Math.max(-kept, 0), 0), most = Math.max(whole, standard, 0.01);
            const pale = Math.min(Math.abs(kept), whole), share = v => Math.max(0, Math.round(v / most * 100));
            out.bars = { cost: share(whole) - share(pale), held: share(pale), standard: share(standard) };
        }
        return out;
    }

    // The day's sun by the house's clock: made, still to come, and the whole (DashCalc.sunToday).
    const sunAt = (status, nowMs) => window.DashCalc.sunToday(status, window.DashUI.serverNow(nowMs).min);

    /* ── power now ─────────────────────────────────────────────────── */
    /* opts: {statusAtMs, readAtMs, available}. */
    function power(status, device, nowMs, opts) {
        opts = opts || {};
        if (opts.available === false) return null;
        const st = fresh(status, opts.statusAtMs, nowMs);
        const s = statesOf(device);
        const why = notLive(device, st, nowMs, opts), old = listOld(opts.readAtMs, nowMs);
        let pv = null, home = null, grid = null, batt = null, soc = null, todayKwh = null;
        if (s) {
            pv = finite(s.pvPowerWatts); home = finite(s.homePowerWatts);
            grid = finite(s.gridPowerWatts); batt = finite(s.batteryPowerWatts);
            soc = finite(s.batterySoc); todayKwh = finite(s.pvDailyKwh);
            if (pv != null && home != null) ({ pv, home } = shownPair(pv, home, st, s));
        } else if (st) {
            pv = finite((st.solar || {}).power_w); home = finite((st.home || {}).load_w);
            grid = finite((st.grid || {}).power_w); batt = finite((st.battery || {}).power_w);
            soc = finite((st.battery || {}).soc_pct); todayKwh = finite((st.solar || {}).actual_today_kwh);
        }
        const kw = w => (w == null ? "\u2014" : window.DashCalc.fmtKw(Math.abs(w)));
        const word = (w, plus, minus) => (w == null ? "" : Math.abs(w) < 50 ? "Not used" : w > 0 ? plus : minus);
        // A battery that empties runs what of the house the sun does not, and
        // sells what is over: at the 4pm peak most of it.
        const need = Math.max(0, (home || 0) - (pv || 0)), named = window.DashCalc.NAMED_W;             // as the sentence on Now has it
        const sells = home != null && grid != null && grid <= -named && -batt - need >= named;
        const empties = !sells ? (home != null && need <= 50 ? "Giving" : "Running the house") : need >= named ? "Running the house and selling" : "Selling";
        const sun = sunAt(st, nowMs), forecast = !st || !st.solar ? null : sun.left > 0 && sun.total != null ? sun.total : finite(st.solar.today_kwh);
        return {
            live: !why && !old, old, note: why,
            house: { w: home, text: kw(home) },
            battery: { w: batt, text: kw(batt), pct: soc, word: word(batt, "Charging", empties) },
            grid: { w: grid, text: kw(grid), word: word(grid, "Buying", "Selling") },
            solar: { w: pv, text: kw(pv) },
            today: { kwh: todayKwh, text: todayKwh == null ? "\u2014" : todayKwh.toFixed(1) + " kWh",
                     forecast, forecastText: forecast == null ? "" : window.DashCalc.fcKwh(forecast) + " kWh forecast",
                     share: forecast > 0 && todayKwh != null ? Math.max(0, Math.min(100, Math.round(todayKwh / forecast * 100))) : null },
        };
    }

    /* ── weather ───────────────────────────────────────────────────── */
    function station(devices) {
        const list = devices || [];
        const indoor = findBySignature(list, ["temperature", "pressureRelative"], /indoor/i);
        return {
            outdoor: findBySignature(list.filter(d => d !== indoor), ["temperature", "humidity", "dewPoint"], /outdoor/i),
            wind: findBySignature(list, ["windSpeed", "windGust"]),
            rain: findBySignature(list, ["rainDaily"]),
            uv: findBySignature(list, ["uvIndex"]),
        };
    }
    /* readAt: when the device list was read; the station is judged as it was then. */
    function weather(forecast, devices, nowMs, readAt) {
        const fc = freshWeather(forecast, nowMs);
        const st = station(devices);
        if (!fc && !st.outdoor) return null;
        const WX = window.DashUI.wx, read = asRead(readAt, nowMs);
        const out = { temp: null, tempText: "", unit: "\u00b0C", source: "forecast", sourceNote: "", sky: "", wind: "",
                      rain: "", feels: "", humidity: "", uv: "", uvNote: "", sunrise: "", sunset: "", stale: "" };
        if (st.outdoor) {
            const live = WX.freshness(st.outdoor, read);
            if (live.stale) out.stale = "The weather station is not live: " + live.words + ".";
            else {
                const o = st.outdoor.states || {};
                const t = finite(o.temperature);
                out.source = "station";
                out.unit = WX.tempUnit(o);
                if (t != null) { out.temp = t; out.tempText = deg(t) + "\u00b0"; }
                const hum = finite(o.humidity);
                if (hum != null) out.humidity = Math.round(hum) + "%";
                const w = (st.wind || {}).states;
                if (w && !WX.freshness(st.wind, read).stale) {
                    const mph = WX.windMph(finite(w.windSpeed), w.windSpeedUnit);
                    const dir = w.windDirectionCardinal || w.windCardinal || "";
                    if (mph != null) out.wind = Math.round(mph) === 0 ? "Calm" : Math.round(mph) + " mph" + (dir ? " " + dir : "");
                    const chill = windChill(WX.tempC(t, o), mph);
                    if (chill != null && t != null) {
                        const shown = out.unit === "\u00b0F" ? chill * 1.8 + 32 : chill;
                        if (Math.abs(shown - t) >= 1) out.feels = deg(shown) + "\u00b0";
                    }
                }
                const r = (st.rain || {}).states;
                if (r && !WX.freshness(st.rain, read).stale) {
                    const mm = WX.rainMm(finite(r.rainDaily), r.rainUnit);
                    if (mm != null) out.rain = mm > 0 ? mm.toFixed(1) + " mm" : "Dry";
                }
                const uv = st.uv && !WX.freshness(st.uv, read).stale ? finite((st.uv.states || {}).uvIndex) : null;
                if (uv != null) out.uv = String(Math.round(uv));
            }
        }
        if (fc) {
            if (out.source === "forecast") {
                // The forecast file carries no temperature for now, so none
                // is shown: today's range is in the sky line.
                out.sourceNote = "From the forecast";
            }
            if (!out.uv && finite(fc.now_uvi) != null) { out.uv = String(Math.round(fc.now_uvi)); out.uvNote = "forecast"; }
            const words = String(fc.today_summary || fc.now_conditions || "");
            const hi = finite(fc.today_max), lo = finite(fc.today_min);
            const range = hi != null && lo != null ? deg(lo, 0) + "\u00b0 to " + deg(hi, 0) + "\u00b0" : "";
            const sky = words ? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase() + " today" : "";
            out.sky = sky && range ? sky + ", " + range + "." : sky ? sky + "." : range ? "Today " + range + "." : "";
            if (finite(fc.sunrise)) out.sunrise = clockAt(fc.sunrise * 1000);
            if (finite(fc.sunset)) out.sunset = clockAt(fc.sunset * 1000);
        } else {
            out.source = "station";
        }
        return out;
    }

    /* ── rooms ─────────────────────────────────────────────────────── */
    const outdoor = name => window.DashTile.outdoor(name);
    const UNHEATED = /\b(garage|shed|loft|attic|workshop|greenhouse|cellar|outbuilding|car ?port)\b/i;
    const SECTIONS = ["lights", "motion", "radiators", "windows", "sensors", "switches", "fire", "doors",
                      "cameras", "plugs", "appliances", "tv"];
    const ROOM_READS = ["lights", "fire", "switches", "windows", "motion", "plugs"];
    const FIRST_ROOMS = ["living room"];
    const roomRank = n => { const i = FIRST_ROOMS.indexOf(String(n).toLowerCase()); return i < 0 ? FIRST_ROOMS.length : i; };
    const roomOrder = (a, b) => (roomRank(a) - roomRank(b)) || a.localeCompare(b);

    const A_LAMP = /\b(light|lamp|lantern|bulb|spot|spotlight|floodlight|chandelier|strip|led)s?\b/i;
    function lightNames(def, byId, roomName) {
        const openLoop = new Set(def.openLoop || []);
        return (def.lights || []).filter(id => !openLoop.has(id)).map(id => byId[id])
            .filter(d => d && !window.FloorPlanView.isFan(d) && !window.DashTile.unknownReason(d) && window.DashTile.state(d.onState) === true)
            .map(d => {
                let n = String(d.name || "");
                if (n.toLowerCase().startsWith(roomName.toLowerCase() + " ")) n = n.slice(roomName.length + 1);
                return n.replace(/\s*\blights?$/i, "").trim().toLowerCase();
            }).filter(Boolean);
    }
    function lightsText(s, def, byId, name, outside) {
        const n = s.lightsOn;
        if (outside) {
            // "Porch and drive lights on", but "Lamp on": a name that says what it is needs no word for it.
            const names = lightNames(def, byId, name), told = names.filter(x => A_LAMP.test(x)).length;
            if (names.length === n && n <= 2) return cap(joinAnd(told && told < n ? names.map(x => (A_LAMP.test(x) ? x : x + " light")) : names)) + (told ? " on" : n === 1 ? " light on" : " lights on");
        }
        return n + (n === 1 ? " light on" : " lights on");
    }
    /* inside: none of them counts in "everything is shut", so a door says
       which kind it is. */
    function openText(names, inside) {
        const w = window.FloorPlanView.openWords(names, inside);
        return cap(w.indexOf(" and ") < 0 ? w.replace(/^an? /, "") : w);
    }

    /* "Hall Router Plug" on the Hall's own card. */
    function bare(device, room) {
        const n = String(device || "").trim(), own = n.toLowerCase().startsWith(room.toLowerCase() + " ") ? n.slice(room.length + 1) : n;
        return cap(own.replace(/\s+plug$/i, "").trim() || own);
    }
    /* The same in a line of words: "dehumidifier", "Samsung TV", "Alex's lamp". */
    const inWords = (thing, room) => window.DashTile.words.said(bare(thing, room)).replace(/^the\s+/i, "");
    /* A plug that is on is news only while its machine is at work. Most stand on
       all day: a socket with nothing in it, a microwave showing its clock, a
       freezer, a TV on standby. A lit lamp may take 4 watts, so a plug named for
       one counts from a single watt. One that measures nothing can only say that
       it is on, and one that its own setting holds on does not even say that
       much. One that Settings has a figure for goes by that (DashTile.runs). A minus figure is a plug that feeds power in: that is at work too. */
    const PLUG_BUSY_W = 10, LAMP_LIT_W = 1;
    function plugBusy(d, nowMs) {
        const T = window.DashTile, w = T.watts(d);
        if (T.isLock(d) || T.mustStayOn(d) || T.keepsCold(d.name)) return false;
        return w == null ? !T.lockedOn(d) : T.runs(d, A_LAMP.test(d.name || "") ? LAMP_LIT_W : PLUG_BUSY_W) && T.playing([d], nowMs).length > 0;
    }
    /* "dehumidifier on", "2 plugs in use". Counted too where the name says only
       that it is a plug, which one, or whose; where it stands is no name either:
       "front left plug on", never "window on". */
    const NO_NAME = /^((smart|multi|power|extension|plug|socket|no|number|[a-z]|\d+)s?([ -]|$))+$/i;
    const WHERE = /^((left|right|front|back|rear|side|hand|middle|centre|top|bottom|upper|lower|main|spare|other|corner|wall|floor|window|door|desk|table|sofa|bed|bedside|shelf|worktop|counter|cupboard|wardrobe|loft|shed|garage|garden|patio|porch|drive|outside|outdoor)([ -]|$))+$|['\u2019]s$/i;
    function plugsSaid(busy, room) {
        const w = busy.map(d => window.DashTile.watts(d)), n = busy.length, uses = w.some(x => x != null) && !w.some(x => x < 0), name = inWords(busy[0].name, room);
        if (n > 1) return n + (uses ? " plugs in use" : " plugs on");
        if (!uses || NO_NAME.test(name)) return "1 plug on";
        return name + (WHERE.test(name) ? " plug on" : " on");
    }
    /* The plugs of what the card says is on already, a fire or a lamp: it would
       read "Fire on, fire on". Known by the thing's own settings (config.js
       poweredBy), or by its name with "plug" after it. Of one known only by
       what was last sent to it (openLoop) the card says nothing, and then its
       plug is what tells that it is on. */
    function saidAlready(def, byId, nowMs) {
        const T = window.DashTile, by = (window.INDIGO_CONFIG || {}).poweredBy || {}, ids = new Set(), names = new Set(), sent = new Set((def.openLoop || []).map(Number));
        (def.lights || []).concat(def.fire || []).map(id => byId[id]).forEach(d => {
            if (!d || T.unknownReason(d, nowMs)) return;
            const measured = String((d.states || {}).measuredState || "").toLowerCase();
            if (measured ? measured !== "on" : sent.has(Number(d.id)) || T.state(d.onState) !== true) return;
            if (by[d.id]) ids.add(Number(by[d.id]));
            names.add(String(d.name || "").trim().toLowerCase());
        });
        return d => ids.has(Number(d.id)) || names.has(String(T.words.plugless(d.name) || "").toLowerCase());
    }
    function roomOne(name, def, byId, opts) {
        const FP = window.FloorPlanView, T = window.DashTile;
        const o = { room: name, notRoomTemp: opts.notRoomTemp || [], now: opts.nowMs };
        const s = FP.summarise(def, byId, o);
        const airs = FP.airSources(def, byId, o), rt = airs.rt;
        const outside = outdoor(name);
        const radiators = (def.radiators || []).length > 0;
        const plugs = (def.plugs || []).map(id => byId[id]).filter(d => d && d.enabled !== false);
        const now = opts.nowMs, runs = d => !T.unknownReason(d, now) && T.state(d.onState) === true;
        const already = saidAlready(def, byId, now), plugsBusy = plugs.filter(d => runs(d) && plugBusy(d, now) && !already(d));
        const fansOn = (def.lights || []).concat(def.switches || []).map(id => byId[id]).filter(d => d && d.enabled !== false && FP.isFan(d) && runs(d)).length;
        // What cannot be read. A plug that is off with its machine is as it is
        // meant to be: the room's own page says so, and it is no news here.
        const deadPlugs = plugs.filter(d => T.unknownReason(d, now) && !T.isLock(d) && !T.withMachine(T.quiet(d, now), T.mustStayOn(d), d.name) && !s.mute.some(x => x.d === d));
        // One that answers and has sent no figure yet is not one of them.
        const blank = s.mute.filter(x => !x.sure && x.blank && !T.quiet(x.d, now));
        const mute = s.mute.filter(x => !blank.includes(x)).concat(deadPlugs.map(d => ({ d })));
        // Those their own plugin does not count as a fault: the list of things
        // to look at says so of each, and the room is not red for them. Nor for
        // what is only out of reach, which is amber there, unless it is a lock, a
        // thing that must stay on, or a window or door that counts.
        // A freezer's door counts always, as it does on the room's own page.
        const among = (key, d) => (def[key] || []).map(Number).includes(Number(d.id));
        const inside = id => !!opts.outside && !opts.outside.has(Number(id)) && !T.keepsCold((byId[id] || {}).name);
        const opens = d => among("windows", d) || ((among("motion", d) || among("sensors", d)) && FP.sensorKind(d) === "open");
        const grave = d => T.mustStayOn(d) || T.isLock(d) || (opens(d) && !inside(d.id));
        const quiet = [...new Set(ROOM_READS.flatMap(k => def[k] || []).map(id => byId[id]).concat(s.mute.map(x => x.d)))]
            .filter(d => d && d.enabled !== false && T.unknownReason(d, now) && !String(d.errorState || "").trim());
        const canWait = x => { const q = x.sure ? null : T.quiet(x.d, now); return !!q && !grave(x.d) && (!q.fault || q.later); };
        const loud = mute.some(x => !canWait(x));
        const silentText = mute.length === 1 ? (deadPlugs.length ? "A plug is not answering" : "A device is not answering")
            : mute.length + " devices not answering";
        // Only what the sentence at the top counts is a fault when open: a
        // bathroom or cupboard door is said in plain words, further on, and
        // not at all beside one ("a door open, door open").
        const doorOf = id => (def.doors || []).some(x => x && Number(x.deviceId || x.statusContactId) === Number(id));
        const counts = s.open.map((n, i) => doorOf(s.openIds[i]) || !inside(s.openIds[i]));
        const within = s.open.filter((n, i) => !counts[i]), outward = s.open.filter((n, i) => counts[i]);
        const states = [];
        // low: the same further on in a line, where a name keeps the capital it has.
        const add = (text, tone, low) => states.push({ text, tone: tone || "", low: low || lower(text) });
        if (s.wet) add("Water found", "bad");
        if (outward.length) add(openText(outward), "bad");
        if (s.unlocked.length) add(s.unlocked.length === 1 ? "Door unlocked" : s.unlocked.length + " doors unlocked", "bad");
        if (s.jammed.length) add(s.jammed.length === 1 ? "Lock jammed" : s.jammed.length + " locks jammed", "bad");
        if (s.stopped.length) add(s.stopped.length === 1 ? bare(s.stopped[0].name, name) + (T.words.isAre(bare(s.stopped[0].name, name)) === "are" ? " are off" : " is off") : s.stopped.length + " things off that must stay on", "bad");
        if (loud) add(silentText, "bad");
        if (s.needsLook.length) add(s.needsLook.length === 1 ? cap(s.needsLook[0]) + (T.words.isAre(s.needsLook[0]) === "are" ? " need a look" : " needs a look") : s.needsLook.length + " appliances need a look", "bad");
        // One of several radiators that cannot be read is as red as an only one.
        const parts = s.parts ? s.parts.map(p => ({ name: p.name, temp: p.temp, text: p.temp == null ? "not reading" : deg(p.temp) + "\u00b0" })) : null;
        const partsText = !parts ? "" : s.parts.some(p => p.valve === false) ? joinAnd(s.parts.map((p, i) => parts[i].text + (p.valve === false ? " at thermostat" : " at radiator")))
            : joinAnd(parts.map(p => p.text)) + " at radiators";
        const partDead = !!parts && s.parts.some(p => p.temp == null && !p.blank);
        if (partDead) add(cap(partsText), "bad");
        // Beside a temperature "fire on" reads as warmth: where the fire says whether its heater runs, so does the card.
        if (s.fire) add(!/fire/i.test(s.fire) ? s.fire + " on" : s.fireHeats == null ? "Fire on" : s.fireHeats ? "Fire heater on" : "Flames on", "on");
        if (s.lightsOn) add(lightsText(s, def, byId, name, outside), "on");
        if (fansOn) add(fansOn === 1 ? "Fan on" : fansOn + " fans on", "on");
        if (mute.length && !loud) add(silentText);
        if (blank.length && !mute.length && !rt) add("No temperature reading");
        if (s.heating) add("Heating");
        if (s.cooling) add("Cooling");
        if (s.moving) add(s.present ? "Occupied" : "Movement");
        if (within.length && !outward.length) add(openText(within, true));
        if (plugsBusy.length) { const said = plugsSaid(plugsBusy, name); add(cap(said), "on", said); }
        if (parts && !partDead) add(partsText);
        const sensed = (def.motion || []).length || (def.sensors || []).length || (def.windows || []).length;
        // Nothing else to say: what the grey of the figure beside it means, or
        // what else is on. Only then that nothing is, and never "all off" over a
        // plug that is on and does nothing.
        const from = s.temp != null && rt ? rt.from : "";
        const saysRadiator = !states.length && from === "radiator";
        const tv = s.playing.find(d => !T.makesSound(d.name));
        const going = tv ? inWords(tv.name, name) + " on" : s.playing.length ? "sound on" : s.running.length ? inWords(s.running[0], "") + " running"
            : s.switchesOn.length > 1 ? s.switchesOn.length + " switches on" : s.switchesOn.length ? s.switchesOn[0] + " on" : "";
        if (saysRadiator) add("At radiator");
        else if (!states.length && going) add(cap(going), "on", going);
        else if (!states.length) add((sensed && !outside) || plugs.some(runs) ? "Quiet" : "All off");
        // The first two, what is on before what is not, so that the mark at the
        // front of the line stands beside the thing it means.
        const rank = x => (x.tone === "bad" ? 0 : x.tone === "on" ? 1 : 2);
        const shown = states.slice(0, 2).sort((a, b) => rank(a) - rank(b));
        return {
            name, href: "room.html?room=" + encodeURIComponent(name),
            temp: s.temp, tempText: s.temp == null ? "" : deg(s.temp) + "\u00b0", tempFrom: from,
            marked: from === "radiator", saysRadiator, atRadiators: parts, outside,
            unheated: UNHEATED.test(name) && !radiators, wet: !!s.wet,
            states: shown.map((x, i) => ({ text: i ? x.low : x.text, tone: x.tone, low: x.low })), fault: states.some(x => x.tone === "bad"),
            // Something is on, marked once at the front of the line; a fault
            // is the first thing said, in its own colour, and takes no mark.
            on: shown.some(x => x.tone === "on") && shown[0].tone !== "bad",
            say: shown.map((x, i) => (i ? x.low : x.text)).join(", "),
            // byDesign: a plug that is off with its machine, which is no news anywhere. Never a freezer's.
            quiet: quiet.map(d => ({ id: d.id, name: d.name, red: mute.some(x => x.d === d && !canWait(x)), battery: T.isContact(d) || ["battery", "trvBattery", "batteryLevel", "batteryLow"].some(k => (d.states || {})[k] != null),
                                     byDesign: plugs.includes(d) && T.withMachine(T.quiet(d, now), T.mustStayOn(d), d.name) })),
        };
    }
    const lower = s => (/^[A-Z][a-z]/.test(s) || /^A /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

    /* The line on a favourite that opens a room: how warm it is, then the
       first thing its own card says that is worth a word beside that. A count
       of plugs, or that nothing is on, is said only where there is no
       temperature to give. */
    function roomLine(r) {
        if (!r) return { text: "", bad: false };
        if (r.saysRadiator) return { text: r.tempText + " at radiator", bad: false };
        const news = r.states.find(x => !/^(quiet|all off|\d+ plugs? on|\d+ plugs in use)$/i.test(x.text));
        const said = news || (r.tempText ? null : r.states[0]);
        const words = !said ? "" : r.tempText ? said.low || lower(said.text) : cap(said.text);
        return { text: [r.tempText, words].filter(Boolean).join(", "), bad: !!(news && news.tone === "bad") };
    }

    /* What may be drawn before the house has answered, from the list the last
       page in this tab left: the devices but for its doors, windows and locks,
       whose reading is not given on, and rooms.json without the garage doors it
       names among them, or each would be a device that does not answer. */
    function unopened(kept, roomsJson) {
        const devices = kept.filter(d => !d.checking), has = new Set(devices.map(d => Number(d.id))), rooms = {};
        const waits = new Set(kept.filter(d => d.checking).map(d => Number(d.id)));       // a washing machine says how its door is
        Object.entries((roomsJson && roomsJson.rooms) || {}).forEach(([name, def]) => {
            rooms[name] = Object.assign({}, def, { doors: (def.doors || []).filter(e => e && has.has(Number(e.deviceId || e.statusContactId))),
                                                   appliances: (def.appliances || []).filter(a => a && !waits.has(Number(a.monitorId)) && !waits.has(Number(a.cycleId))) });
        });
        return { devices, roomsJson: { rooms } };
    }

    /* The tile of a room, as Home and Every room draw it: one entry of rooms()
       in, one link out. `also` is a quiet line under the rest, which only
       Every room has a place for. */
    // "Front door and garage lights on", "18° and 19° at radiators": the last word is not left on a line alone.
    const keepOn = text => text.replace(/\b(\d+) (?=[a-z]+ (on|in use)$)/, "$1\u00a0").replace(/ in use$/, "\u00a0in\u00a0use").replace(/ (on|radiators)$/, "\u00a0$1");
    function roomTile(r, also) {
        const esc = window.DashUI.esc;
        // Each thing said is kept whole where the line turns, the dot with the first.
        const words = r.states.map((s, i) => `<span>${r.on && !i ? `<i class="d-mark"></i>` : ""}`
            + (s.tone === "bad" ? `<span class="d-bad">${esc(s.text)}</span>` : esc(keepOn(s.text)))
            + `${i < r.states.length - 1 ? "," : ""}</span>`).join(" ");
        return `<a class="d-card d-room${r.fault ? " d-fault" : ""}" href="${esc(r.href)}"><span><span class="d-b d-s">${esc(r.name)}</span>`
            + (words ? `<span class="d-s d-dim">${words}</span>` : "") + `</span>`
            // Grey: read at the radiator, not in the room. Said for who cannot see grey, where the words do not say it.
            + (r.tempText ? `<span class="d-t d-big${r.marked ? ` d-dim" title="Read at the radiator, not in the room` : ""}">${esc(r.tempText)}${r.marked && !r.saysRadiator ? `<span class="sr-only"> at the radiator</span>` : ""}</span>` : "")
            + (also ? `<span class="d-s d-dim d-also">${esc(also)}</span>` : "") + `</a>`;
    }

    /* One entry per room folder (rooms.json holds only those Settings keeps),
       Living Room first. A folder with nothing a room shows is left out.
       opts: {nowMs, notRoomTemp, setup}: setup is Night check's, whose windows
       and doors are the only ones that are a fault when open. */
    function rooms(devices, roomsJson, opts) {
        opts = Object.assign({}, opts);
        if (!devices) return [];
        if (opts.setup !== undefined) {
            opts.outside = new Set(window.NightCheckView.check(devices, opts.setup).rows.openings.map(r => Number(r.id)));
        }
        const byId = {};
        devices.forEach(d => { byId[d.id] = d; });
        const all = (roomsJson && roomsJson.rooms) || {};
        return Object.keys(all)
            .filter(n => SECTIONS.some(k => ((all[n] || {})[k] || []).length))
            .sort(roomOrder)
            .map(n => roomOne(n, all[n], byId, opts));
    }

    /* ── coming up ─────────────────────────────────────────────────── */
    /* The unit price in force at a time, from the tariff's bands. */
    function priceAt(status, side, ms) {
        const tiers = (((status || {}).tariff || {})[side] || {}).tiers || [];
        const min = window.DashUI.serverNow(ms).min;
        const at = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
        for (const t of tiers) {
            for (const w of t.windows || []) {
                const a = at(w.start), b = at(w.end);
                if (a == null || b == null) continue;
                if ((a < b ? min >= a && min < b : min >= a || min < b) && finite(t.p) != null) {
                    return (Math.round(t.p * 10) / 10) + "p";
                }
            }
        }
        return "";
    }

    function planLines(plan, status, nowMs, add) {
        if (!plan || window.PlanView.verdict(plan, nowMs).state !== "ok") return;
        const waits = window.PlanView.waits(plan, status, nowMs), warned = !!waits.sale, s = plan.summary || {};
        if (waits.charge) return;
        // Under a warning the level is sure only as far as the charge that is on.
        const step = runAt(plan, nowMs), on = step && step.action === "charge" ? step : null;
        const sure = !warned ? Infinity : on ? Date.parse(on.end) : 0;
        const horizon = Date.parse(s.to);
        // Full is the plan's own word, at the plan's own time, whether the
        // charge or the sun fills it.
        const full = s.fullNow ? nowMs : Date.parse(s.fullAt);
        if (full <= sure && full > nowMs + 5 * MIN_MS) add(full, "The battery is about full.", { href: "plan.html" });
        for (const r of plan.runs || []) {
            const a = Date.parse(r.start), b = Date.parse(r.end);
            // A run cut off where the plan stops has not ended there, so no
            // end is given for it.
            const cut = isFinite(horizon) && b >= horizon;
            if (r.action === "charge") {
                const p = priceAt(status, "import_side", a);
                if (a > nowMs) add(a, "The battery charges at the cheap rate" + (p ? ", " + p : "") + ".", { href: "plan.html" });
                const end = finite(r.socEndPct);
                if (b <= sure && end != null && !cut && !(full <= b)) add(b, "Charging ends at about " + Math.round(end) + "%.", { href: "plan.html" });
            } else if (!warned && r.action === "sell" && a > nowMs) {
                const p = priceAt(status, "export_side", a);
                add(a, "The battery sells at the peak price" + (p ? ", " + p : "") + (cut ? "" : ", until " + clockAt(b)) + ".", { href: "plan.html" });
            }
        }
    }

    function roomOfDevice(roomsJson, id) {
        for (const [name, r] of Object.entries((roomsJson && roomsJson.rooms) || {})) {
            if ((r.radiators || []).indexOf(id) >= 0) return name;
        }
        return "";
    }
    /* One line for the next round of changes: those within four hours of the
       first, so a morning's warm-up reads as one thing. Which they are is the
       Heating page's own list (DashTile.zone.changes). Home had a rule of its
       own until 3.110.0, which passed over every change before a radiator's
       override ends, and a list of its own until 3.110.1. A room can change
       twice within the four hours, at 7pm and at 10pm, so every change counts
       and not only each room's first. */
    function heatingLine(devices, roomsJson, nowMs, add) {
        const Z = window.DashTile.zone;
        const changes = [], zones = heatingZones(devices, roomsJson);
        let off = 0;
        for (const d of zones) {
            const name = String(d.name || "").replace(/\s+(Radiator|Thermostat)$/i, ""), room = roomOfDevice(roomsJson, d.id) || name;
            for (const c of Z.changes(d, nowMs, nowMs + 2 * DAY_MS)) {
                if (c.off) off = c.atMs; else changes.push({ atMs: c.atMs, temp: c.temp, name, room });
            }
        }
        if (off) add(off, "The heating goes off for the summer.", { href: "heating.html" });
        if (!changes.length) return;
        changes.sort((a, b) => a.atMs - b.atMs || a.name.localeCompare(b.name));
        const first = changes[0].atMs;
        const group = changes.filter(c => c.atMs - first <= 4 * HOUR_MS);
        const byTime = new Map();
        group.forEach(c => { if (!byTime.has(c.atMs)) byTime.set(c.atMs, []); byTime.get(c.atMs).push(c); });
        const detail = [...byTime].map(([at, list]) => ({
            when: clockAt(at), text: joinAnd(list.map(c => c.name + " " + deg(c.temp, Number.isInteger(c.temp) ? 0 : 1) + "\u00b0")) }));
        const names = new Set(group.map(c => c.room));
        const last = group[group.length - 1].atMs;
        // On a mild day it goes for a degree or two less than its timetable says.
        const note = Z.weatherNote(zones, nowMs, last);
        if (note) detail.push({ when: "", text: note });
        const where = names.size === 1 ? "the " + [...names][0] : names.size + " rooms";
        add(first, "Heating changes in " + where + (last === first ? "" : " by " + clockAt(last)) + ".",
            { detail, href: "heating.html" });
    }

    function sunLine(forecast, status, nowMs, add) {
        const fc = freshWeather(forecast, nowMs);
        if (!fc) return;
        const next = v => {
            let t = finite(v) ? v * 1000 : null;
            if (t != null && t <= nowMs) t += DAY_MS;
            return t != null && t > nowMs ? t : null;
        };
        const rise = next(fc.sunrise), set = next(fc.sunset);
        const solar = (status && status.solar) || {};
        if (rise != null && (set == null || rise < set)) {
            const today = ymdAt(rise) === ymdAt(nowMs);
            const whole = today ? sunAt(status, nowMs).total : null, kwh = whole != null ? whole : finite(today ? solar.today_kwh : solar.tomorrow_kwh);
            add(rise, "Sunrise." + (kwh == null ? "" : " " + window.DashCalc.fcKwh(kwh) + " kWh of sun forecast."), { href: kwh == null ? "energy.html" : "solar.html" });
        } else if (set != null) {
            const kwh = sunAt(status, nowMs).toCome;
            add(set, "Sunset." + (kwh == null || kwh < 0.05 ? "" : " About " + window.DashCalc.fcKwh(kwh) + " kWh of sun still to come."), { href: kwh == null ? "energy.html" : "solar.html" });
        }
    }

    /* " tonight", " today" or " tomorrow" for a time in the day ahead; ''
       beyond it, where the time beside the line carries the day. */
    function dayWord(ms, nowMs) {
        const day = t => Date.parse(ymdAt(t) + "T00:00:00Z") / DAY_MS;
        const ahead = day(ms) - day(nowMs), min = window.DashUI.serverNow(ms).min;
        if (ms - nowMs > SHOWN_AHEAD_MS) return "";
        if (ahead === 0) return min >= 17 * 60 ? " tonight" : " today";
        // The small hours of the night that is coming.
        return min < 5 * 60 && ms - nowMs < 12 * HOUR_MS ? " tonight" : " tomorrow";
    }
    /* The grid event's start and end, from its parts (they carry the zone);
       a missing one is NaN. */
    function gridEvent(vpp, statusAtMs, nowMs) {
        const e = vpp.next_event || {}, base = statusAtMs > 0 ? statusAtMs : nowMs;
        const time = (iso, secs) => (isFinite(Date.parse(iso)) ? Date.parse(iso) : finite(secs) == null ? NaN : base + secs * 1000);
        return { start: time(e.start_utc, e.seconds_until_start), end: time(e.end_utc, e.seconds_until_end) };
    }
    const untilWords = ms => (isFinite(ms) ? " until " + clockAt(ms) : "");
    // A session's points as money: pence a kWh, extra, as the Energy page has it.
    const perKwh = p => (p > 0 ? " It pays " + (p >= 1 ? p.toFixed(0) : p.toFixed(1)) + "p a kWh extra." : "");
    function eventLines(status, statusAtMs, nowMs, add) {
        if (!status) return;
        const vpp = status.vpp || {};
        const say = (atMs, words) => add(atMs, words, { href: "sessions.html", event: true });
        const grid = gridEvent(vpp, statusAtMs, nowMs);
        if ((vpp.state === "announced" || vpp.state === "pre_charging") && !vpp.active && grid.start > nowMs) {
            say(grid.start, "A grid event" + dayWord(grid.start, nowMs) + untilWords(grid.end) + ".");
        }
        const list = window.DashCalc.savingSessions(status.octopus_sessions || null, nowMs);
        let free = null;                   // one line for a day's free hours, however many stretches
        for (const r of list) {
            if (r.live) continue;
            const when = dayWord(r.startMs, nowMs) + untilWords(r.endMs);
            if (r.isHappyHour) {
                if (free && ymdAt(free.at) === ymdAt(r.startMs)) {
                    free.words.push("from " + clockAt(r.startMs) + " to " + clockAt(r.endMs));
                } else {
                    if (free) say(free.at, "Free electricity" + joinAnd(free.words) + ".");
                    free = { at: r.startMs, words: [when] };
                }
            } else if (r.isTurnDown) {
                say(r.startMs, "A Saving Session" + when + (r.joined ? ", and you have joined it." : ". You have not joined it.") + perKwh(r.pence));
            } else {
                say(r.startMs, (r.direction === "TURN_UP" ? "A Power Up" : "A session, \"" + String(r.direction) + "\",") + when + ".");
            }
        }
        if (free) say(free.at, "Free electricity" + joinAnd(free.words) + ".");
    }

    /* The best time Appliance_Scheduler.py has worked out, as the Energy
       page once showed it. */
    function laundryLines(reply, nowMs, add) {
        if (!reply || reply.ok === false) return;
        const made = Date.parse(reply.generated);
        if (isFinite(made) && nowMs - made > 2 * HOUR_MS) return;
        for (const a of reply.appliances || []) {
            if (a.state !== "planned") continue;
            const start = Date.parse(a.start), finish = Date.parse(a.finish);
            if (!isFinite(start) || start < nowMs - 30 * MIN_MS) continue;
            const what = String(a.label || "the appliance");
            add(Math.max(start, nowMs), "Best time to start " + what + (isFinite(finish) ? ", done about " + clockAt(finish) : "") + ".",
                { href: "energy.html", now: start <= nowMs + 10 * MIN_MS });
        }
    }

    /* sources: {plan, status, statusAtMs, forecast, devices, roomsJson,
       laundry}. Each may be missing: its lines are then left out. */
    function coming(sources, nowMs) {
        const src = sources || {};
        const out = [];
        // A day ahead, but for a booked event, which is told as soon as it is
        // known, with its day.
        let kind = "";                     // what a line is about: the Energy pages send it to a page of their own
        const add = (atMs, say, o) => {
            o = o || {};
            const far = atMs > nowMs + SHOWN_AHEAD_MS;
            if (!isFinite(atMs) || atMs < nowMs || (far && !o.event)) return;
            out.push({ atMs, when: o.now ? "Now" : (far ? dayName(atMs, nowMs) + " " : "") + clockAt(atMs), say,
                       detail: o.detail || null, href: o.href || "", event: !!o.event, far, kind });
        };
        const status = fresh(src.status, src.statusAtMs, nowMs);
        kind = "plan"; planLines(src.plan, status, nowMs, add);
        kind = "heating"; if (src.devices) heatingLine(src.devices, src.roomsJson, nowMs, add);
        kind = "sun"; sunLine(src.forecast, status, nowMs, add);
        kind = "event"; eventLines(status, src.statusAtMs, nowMs, add);
        kind = "laundry"; laundryLines(src.laundry, nowMs, add);
        // Where the day ahead has too many, its furthest ordinary line goes
        // first; an event further off takes nobody's place.
        const inOrder = l => l.sort((a, b) => a.atMs - b.atMs);
        const soon = inOrder(out.filter(x => !x.far)), events = soon.filter(x => x.event).slice(0, COMING_MAX);
        return inOrder(soon.filter(x => !x.event).slice(0, COMING_MAX - events.length).concat(events))
            .concat(inOrder(out.filter(x => x.far)).slice(0, FAR_MAX));
    }
    // "Fri", or "1 Jan" from a week ahead, when "Fri" would be this one.
    function dayName(ms, nowMs) {
        const d = window.DashUI.houseDate(ms);
        return d.toLocaleDateString("en-GB", ms - nowMs < 6 * DAY_MS ? { weekday: "short" } : { day: "numeric", month: "short" });
    }

    /* ── something running now, for the top of the page ────────────── */
    /* opts: {statusAtMs}. */
    function event(status, nowMs, opts) {
        const st = fresh(status, (opts || {}).statusAtMs, nowMs);
        if (!st) return null;
        const pc = st.power_cut || {}, storm = st.storm || {}, vpp = st.vpp || {};
        const out = (kind, tone, say) => ({ kind, tone, say, href: kind === "session" || kind === "grid" ? "sessions.html" : "battery.html" });
        if (pc.ongoing) return out("cut", "bad", "Power cut. The house is running on the battery.");
        if (pc.export_suppressed) return out("hold", "warn", "There was a power cut, so the battery is being kept back and nothing is being sold.");
        if (pc.lockout_active) return out("hold", "warn", "There was a power cut, so the battery is keeping more in reserve.");
        if (storm.export_suppressed) return out("storm", "warn", "Storm watch. The battery is being kept charged and nothing is being sold.");
        if (vpp.active) {
            const end = gridEvent(vpp, (opts || {}).statusAtMs, nowMs).end;
            return out("grid", "warn", "A grid event is running" + (end > nowMs ? untilWords(end) : vpp.event_str ? ": " + vpp.event_str : "") + ".");
        }
        const r = window.DashCalc.savingSessions(st.octopus_sessions || null, nowMs).find(x => x.live);
        if (!r) return null;
        const until = clockAt(r.endMs);
        if (r.isHappyHour) return out("session", "good", "Electricity is free until " + until + ".");
        if (r.isTurnDown) {
            return out("session", "warn", "A Saving Session is running until " + until + (r.joined ? "." : ", and you have not joined it."));
        }
        const name = r.direction === "TURN_UP" ? "A Power Up" : "A session, \"" + String(r.direction) + "\",";
        return out("session", "good", name + " is running until " + until + ".");
    }

    const API = {
        answer, waterFirst, over, things, battery, money, owed, coming, rooms, roomLine, power, weather, event,
        inRoom, roomOrder, roomTile, keepOn, unopened, outdoor, sighting,
        heatingZones, peopleAt, sinceWords, atWords,
        // moved from index.html
        attentionItems, attentionUnchecked, ATT_MAX_AGE_MS, ATT_NAMES, SIGEN_API_STALE_MS, SIGEN_DEVICE_STALE_MS,
        energyFreshness, shownPair, fireHeaterChip, asBool,
        freshWeather, WEATHER_MAX_AGE_S, windChill, findBySignature, spokenWhen,
        _windChill: windChill, _findBySignature: findBySignature,
        // for energy-view.js, so that a rule or a word of Home's is not written twice
        tools: { finite, cap, joinAnd, clockAt, ymdAt, pounds, fresh, listOld, silentPlugin, notLive, statesOf, gridEvent },
    };
    root.HomeView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
