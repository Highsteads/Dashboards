/*
 * Filename:    heating-view.js
 * Description: The words and sums of the Heating page and of a radiator's own
 *              page. Pure functions over what the page has already read (the
 *              device list, rooms.json, the heating controller's status): no
 *              DOM, no fetch, and no clock of their own (the page passes now).
 *              They give plain data and plain words, never HTML, so the page
 *              escapes what it draws.
 *
 *              No rule is written twice. Whether a radiator heats, whether it
 *              can be believed and what it is meant to be at are the shared
 *              controls' (DashTile.zone), so the list of changes and the cards
 *              can never disagree. The house's average and the outside
 *              temperature are Home's (home-view.js).
 *
 *              Needs, loaded first: dashboards-ui.js, dashboards-action.js,
 *              dashboards-controls.js, floorplan-view.js, home-view.js.
 *              tests/test_heating_view.mjs holds it.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        23-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const MIN_MS = 60000, HOUR_MS = 3600000;
    const AHEAD_MS = 12 * HOUR_MS;        // Changes ahead
    const KNOWN_MS = 40000;               // the controller's status, asked every 15 s: two answers may go missing
    const CHECK_OLD_MS = 12 * MIN_MS;     // it looks at the rooms every five minutes
    const NAMED = 3;                      // more rooms than this in the big sentence are counted, not named
    const LISTED = 9;                     // and more than this in a line of their own

    const zone = () => root.DashTile.zone, temp = () => root.DashTile.temp, say = () => root.DashTile.words;

    /* ── small words ───────────────────────────────────────────────── */
    const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const numberWord = n => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const joinAnd = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
    const unique = l => l.filter((x, i) => l.indexOf(x) === i);
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    const clean = name => String(name || "").replace(/\s+(Radiator|Thermostat)$/i, "");
    /* A room inside a sentence: "the En Suite", but "Bedroom 1", "Upstairs", "Alex's room". */
    const theRoom = n => (/(\d|\b(one|two|three|four|five|six))$|^(the|upstairs|downstairs|outside)\b|^\S+['\u2019]s\b/i.test(n) ? n : "the " + n);
    /* "the En Suite and the Hall", and three or more with one "the": "the Bathroom, Hall and Study". */
    const theRooms = l => (l.length > 2 && l.every(n => theRoom(n) !== n) ? "the " + joinAnd(l) : joinAnd(l.map(theRoom)));
    /* Rooms at the head of a line of their own: "Hall and Study", "43 radiators". */
    const listed = l => (l.length > LISTED ? cap(numberWord(l.length)) + " radiators" : joinAnd(l));
    /* "the En Suite radiator", as Home says it. */
    const thing = z => zone().named(z.d);

    /* ── which radiators there are ─────────────────────────────────── */
    /* The plugin sorts them into rooms (rooms.json). Without that list every
       device with a temperature and a setting of its own counts, as on Home
       (HomeView.heatingZones), which leaves out the ones disabled in Indigo:
       here they have a card that says so. floor: it measures no room's air,
       by the owner's own word (notRoomTemp). */
    function zones(devices, roomsJson, notRoomTemp) {
        const rooms = (roomsJson && roomsJson.rooms) || {}, of = new Map(), notRoom = new Set((notRoomTemp || []).map(Number));
        Object.keys(rooms).forEach(name => ((rooms[name] || {}).radiators || []).forEach(id => {
            if (!of.has(Number(id))) of.set(Number(id), { name, def: rooms[name] });
        }));
        const isZone = d => {
            const s = d.states || {};
            return s.temperatureInput1 !== undefined && (s.setpointHeat !== undefined || d.setpointHeat != null);
        };
        return (devices || []).filter(d => (of.size ? of.has(Number(d.id)) : isZone(d)))
            .map(d => {
                const id = Number(d.id), room = of.get(id) || null;
                return { d, id, name: clean(d.name), room: room && room.name, def: room && room.def, floor: notRoom.has(id) };
            })
            // A room's radiator and its wall thermostat keep their whole names, or two cards would read the same.
            .map((z, i, all) => (all.some(o => o !== z && o.name === z.name) ? Object.assign({}, z, { name: String(z.d.name).trim() }) : z)).sort(byName);
    }

    /* How it stands: "off" (disabled in Indigo), "silent" (it cannot be read,
       or has not been for hours), "heating", "resting", or "mute", which is
       read and never says whether it heats. */
    function standing(d, now) {
        const Z = zone(), why = Z.notLive(d);
        if (why === "disabled") return "off";
        if (why || Z.stale(d, now)) return "silent";
        return Z.heating(d, now) ? "heating" : Z.knowsDemand(d) ? "resting" : "mute";
    }

    const unmeasured = (d, now) => zone().unmeasured(d, now);

    /* The cards' order: those that heat, those that cannot be read, then by
       name. held: the ids as they stand on the screen, given while a finger is
       at work there, so that no card moves away under it. */
    const RANK = { heating: 0, silent: 1, resting: 2, mute: 2, off: 3 };
    function order(list, now, held) {
        const at = z => { const i = held ? held.indexOf(z.id) : -1; return i < 0 ? 1e6 : i; };
        const rank = new Map(list.map(z => [z, RANK[standing(z.d, now)]]));
        return list.slice().sort((a, b) => (at(a) - at(b)) || (rank.get(a) - rank.get(b)) || byName(a, b));
    }

    /* ── the controller's timers ───────────────────────────────────── */
    /* Its reply, which came at atMs by this device's clock. Time left goes by
       the house's own clock, so a phone that is wrong counts right. An answer
       is good for 40 seconds, and a little longer when the page has just been
       shown again and has asked anew. */
    function timers(reply, atMs, nowMs, asking) {
        const none = { known: false, boost: null, bypass: null, holdMin: 60, summer: null, boostFor: [] };
        if (!reply || reply.ok !== true || !Number.isFinite(reply.serverNow)) return none;
        if (nowMs - atMs > KNOWN_MS && !asking) return none;
        const house = reply.serverNow * 1000 + Math.max(0, nowMs - atMs), held = reply.handHoldMinutes;
        const until = s => (Number(s) * 1000 > house ? { endsMs: Number(s) * 1000, leftMs: Number(s) * 1000 - house } : null);
        const boost = until(reply.boostExpiry);
        if (boost) boost.hours = Number(reply.boostHours) || null;
        return { known: true, house, boost, bypass: until(reply.summerExpiry),
                 holdMin: typeof held === "number" && held >= 0 && held <= 1440 ? Math.round(held) : 60,
                 summer: reply.summer && Array.isArray(reply.summer.first) && Array.isArray(reply.summer.back) ? reply.summer : null,
                 boostFor: Array.isArray(reply.boostFor) ? reply.boostFor.filter(Boolean) : [] };
    }
    /* The rooms a Boost warms, and to what: "Dining Room, Hall and Living Room to 22 degrees".
       An older controller does not say which. */
    function boostNames(boostFor, list) {
        const of = new Map(list.map(z => [z.id, z])), who = (boostFor || []).map(b => of.get(Number(b.id))).filter(Boolean);
        const to = unique((boostFor || []).map(b => Number(b.temp)));
        return who.length && who.length === boostFor.length && to.length === 1 ? goes(who, list) + " to " + temp().whole(to[0]) : "The chosen rooms to " + temp().whole(22);
    }
    /* The summer shut-off's dates, while it is not in force: the words that stand
       in place of its button, which would do nothing. "" when it is in force, or
       the controller does not say. summer: { enabled, first: [month, day], back, now }. */
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const dateOf = at => at[1] + " " + MONTHS[at[0] - 1];
    function outOfSeason(t) {
        const s = t.summer;
        if (!t.known || t.bypass || !s) return "";
        if (s.enabled === false) return "The summer shut-off is switched off, so the timetable runs all year.";
        return s.now === false ? "The heating is not shut off. The summer shut-off runs from " + dateOf(s.first) + " until " + dateOf(s.back) + ", when the heating comes back on." : "";
    }
    /* "48 minutes", "1 hour 20 minutes", "less than a minute". */
    function lasts(ms) {
        const min = Math.ceil(ms / MIN_MS), h = Math.floor(min / 60), m = min % 60;
        if (min <= 1) return "less than a minute";
        return [h && h + (h === 1 ? " hour" : " hours"), m && m + (m === 1 ? " minute" : " minutes")].filter(Boolean).join(" ");
    }
    /* How long a change made by hand holds: "A change holds for an hour." The
       owner may have chosen another time, or none, and nothing is promised
       then. The card says the same (forHowLong). */
    function holdWords(min) {
        return !min ? "" : "A change holds for " + (min === 60 ? "an hour" : min % 60 ? min + " minutes" : min / 60 + " hours");
    }

    /* What stops a Boost, by the controller's own rules (EvoHomeControl,
       boost_wins). The last of them is for one room, by name. */
    const boostRule = list => "Stops only for an open window or outside door, or if you are away."
        + (list.some(z => /^conservatory$/i.test(z.name)) ? " The Conservatory is left out while its sliding door is shut." : "");

    /* A Boost that runs, room by room: which show its figure, which do not
       yet, which do not answer, and which it does not touch and why. What is
       on boost is what the radiator itself says, never what the controller
       last asked for. A Boost covers the rooms set up for it in the
       controller, which need not be all of them, and only the reply says
       which. lines: { name, words } to show, rooms of which the same is true in one. */
    function boostRooms(reply, list, now) {
        const of = new Map(list.map(z => [z.id, z])), T = temp(), same = new Map();
        const rooms = (Array.isArray(reply && reply.boostRooms) ? reply.boostRooms : []).filter(Boolean), ids = new Set(rooms.map(r => Number(r.id)));
        const out = { count: rooms.length, all: list.every(z => z.floor || z.d.enabled === false || ids.has(z.id)),
                      on: [], without: [], waiting: 0, silent: 0, target: null, lines: [], checked: "" };
        // words(many): the same words for one room and for several.
        const line = (name, words) => { const k = words(false); if (!same.has(k)) same.set(k, { names: [], words }); same.get(k).names.push(name); };
        rooms.forEach(r => {
            const z = of.get(Number(r.id)), name = (z && z.name) || String(r.room || ""), d = z && z.d;
            // A radiator that cannot be heard keeps its last setting, which is no sign that it took this one.
            const heard = !!d && (!["silent", "off"].includes(standing(d, now)) || unmeasured(d, now)), own = heard ? zone().setpoint(d) : null;
            const asked = r.requested == null ? null : Number(r.requested), shows = own != null && asked != null && Math.abs(own - asked) < 0.26;
            const sent = many => T.whole(asked) + " was sent, " + (d && !heard ? "but " + (many ? "they do" : "it does") + " not answer" : "not confirmed yet");
            if (r.byHand) {
                const set = own != null ? own : asked, how = "set by hand" + (set == null ? "" : " to " + T.whole(set));
                out.without.push(name);
                line(name, many => how + (r.holdEnded ? ". That is over, so the next heating check takes " + (many ? "them" : "it") + " back"
                    : (r.until == null ? " until " + (many ? "they are" : "it is") + " changed" : " until " + say().until(r.until * 1000, now)) + ", so the boost leaves " + (many ? "them" : "it") + " alone"));
            } else if (r.held) {
                out.without.push(name);
                line(name, many => "not boosted, because " + String(r.held).replace(/\.$/, "")
                    + (asked == null ? "" : ". " + (shows ? (many ? "They are" : "It is") + " set to " + T.whole(asked) : sent(many))));
            } else if (shows) out.on.push(name);
            else {
                out[d && !heard ? "silent" : "waiting"]++;
                line(name, asked != null ? sent : many => (d && !heard ? (many ? "they do" : "it does") + " not answer" : (many ? "wait" : "waits") + " for the next heating check"));
            }
        });
        out.lines = [...same.values()].map(l => ({ name: listed(l.names), words: l.words(l.names.length > 1) }));
        const targets = unique(rooms.filter(r => !r.byHand && !r.held && r.requested != null).map(r => Number(r.requested)));
        if (targets.length === 1) out.target = targets[0];
        // The lines are from the controller's last look round. When it has not looked for a while, that is said.
        const seen = rooms.map(r => Number(r.at)).filter(t => isFinite(t) && t > 0), last = seen.length ? Math.max(...seen) * 1000 : 0;
        if (last && now - last > CHECK_OLD_MS) out.checked = "The heating was last checked " + say().at(last, now) + ", so this may have changed.";
        return out;
    }

    /* The summer shut-off, while it is on. said: what the controller says of it
       (timers().summer): whether it is on now, and when the heating is back. An
       older one does not say, and it is read from what that does: every radiator
       at its lowest setting, all of them until the same midnight, hours or
       months from now. Away, its other reason for the lowest setting, lasts two
       hours at a time. One may be out of step (the bathroom drying its towels),
       and any set by hand. */
    function summer(list, now, runs, said) {
        if (!runs) return null;
        const live = list.filter(z => !z.floor && !zone().notLive(z.d)), ends = new Map(), meant = new Map(live.map(z => [z, zone().meant(z.d, now) || {}]));
        if (said && typeof said.now === "boolean") {
            const off = live.filter(z => meant.get(z).from === "summer"), others = live.filter(z => !off.includes(z)).map(z => z.name);
            return said.now ? { untilMs: Number(said.on) * 1000 || null, temp: off.length ? zone().setpoint(off[0].d) : null, others } : null;
        }
        const byHand = live.filter(z => meant.get(z).from === "hold");
        live.forEach(z => {
            const s = z.d.states || {}, set = zone().setpoint(z.d), until = s.zoneOverrideUntil ? root.DashUI.serverTime(s.zoneOverrideUntil, now) : NaN;
            if (!/override/i.test(String(s.zoneMode || "")) || set == null || set > temp().min(z.d) || !(until - now > 3 * HOUR_MS)) return;
            if (root.DashUI.serverNow(until).min !== 0) return;
            ends.set(until, (ends.get(until) || []).concat(z));
        });
        const [until, held] = [...ends].sort((a, b) => b[1].length - a[1].length)[0] || [];
        if (!held || held.length < Math.max(1, live.length - byHand.length - 1) || (live.length > 1 && held.length < 2)) return null;
        return { untilMs: until, temp: zone().setpoint(held[0].d), others: live.filter(z => !held.includes(z)).map(z => z.name) };
    }

    /* ── the answer ────────────────────────────────────────────────── */
    /* The house's average is Home's: the rooms with a sensor of their own.
       Where no room has one it is made from the radiators, and says so. */
    function warmth(list, rooms, now) {
        const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
        const own = (rooms || []).filter(r => r.temp != null && !r.marked && !r.outside && !r.unheated);
        if (own.length) return { temp: mean(own.map(r => r.temp)), rooms: own.length, at: "room", name: own[0].name };
        const valves = list.filter(z => !z.floor && ["heating", "resting", "mute"].includes(standing(z.d, now)));
        const read = valves.map(z => zone().currentTemp(z.d)).filter(t => t != null);
        return read.length ? { temp: mean(read), rooms: read.length, at: valves.some(z => zone().valve(z.d)) ? "radiator" : "thermostat" } : null;
    }
    /* Where they are: the rooms, or the radiators' own names when no room is known. */
    function where(list) {
        if (list.some(z => !z.room)) return list.length > NAMED ? "" : ": " + joinAnd(list.map(z => z.name));
        const rooms = unique(list.map(z => z.room));
        if (rooms.length > NAMED) return "";
        return ", " + (rooms.length === 1 && list.length > 1 ? (list.length === 2 ? "both " : "all ") : "") + "in " + theRooms(rooms);
    }
    /* What the page is about: every zone but a floor's own thermostat, unless that is all there is. */
    const radiators = list => (list.some(z => !z.floor) ? list.filter(z => !z.floor) : list);
    const heading = list => (list.some(z => zone().valve(z.d)) ? "Radiator" : "Thermostat") + (list.length === 1 ? "" : "s");

    /* The readings have stopped coming: nothing is said of now, on either page. */
    const stopped = (lastMs, nowMs) => ({ title: "Cannot tell: the readings have stopped.", line: [{ t: "What is below was read " + say().at(lastMs, nowMs) + "." }] });

    /* What the weather does to the timetable, and the same beside its figures (DashTile.zone). */
    const byWeather = (list, now) => zone().byWeather(list.map(z => z.d), now), weatherNote = (list, now) => zone().weatherNote(list.map(z => z.d), now, now + AHEAD_MS);

    /* o: { list (zones), now, status (timers), boosted (boostRooms), summer,
       rooms (HomeView.rooms), outside: "2.6°", stopped }. Gives { title, line },
       the line in parts, { t, b: a figure }. stopped: the time now, when the
       readings have stopped coming; `now` is then when the last one came. */
    function answer(o) {
        if (o.stopped) return stopped(o.now, o.stopped);
        const list = radiators(o.list), now = o.now, line = [];
        const put = (t, b) => line.push(b ? { t, b: true } : { t }), gap = () => { if (line.length) put(" "); };
        const how = new Map(list.map(z => [z, standing(z.d, now)])), are = k => list.filter(z => how.get(z) === k);
        const hot = are("heating"), silent = are("silent"), mute = are("mute"), known = hot.length + are("resting").length;
        const cold = list.filter(z => !["silent", "off"].includes(how.get(z)) && zone().cooling(z.d));
        const count = list.length - are("off").length, valves = !list.length || list.some(z => zone().valve(z.d));
        const air = warmth(o.list, o.rooms, now), boost = o.status && o.status.boost;
        // What the weather has the heating do with every timetable, said once, here.
        let title = "", said = false, by = boost || o.summer ? 0 : byWeather(list, now);
        const aim = t => "the heating aims " + temp().whole(Math.abs(t)) + (t < 0 ? " below" : " above") + " the timetable";
        const aims = by === "off" ? (hot.length ? "the rest of the heating" : "the heating") + " is off for now" : aim(by);
        const mild = by === "off" || by < 0, out = boost || o.summer || by === "off" ? 0 : zone().whileOut(list.map(z => z.d));

        if (boost) {
            const b = o.boosted || { count: 0, on: [], without: [] }, until = " until " + say().until(boost.endsMs, now), on = b.on.length, out = b.without;
            title = !b.count || b.waiting ? "Boost is on" + until + "."
                : !on ? "Boost is on" + until + (b.silent ? ", but none of its radiators is answering." : ", but no room is boosted.")
                : (on > 1 && on === b.count && b.all ? "Every room is" : on === 1 ? cap(theRoom(b.on[0])) + " is" : cap(numberWord(on)) + " radiators are") + " on boost" + until
                    + (!out.length ? "." : out.length > 2 ? ", and " + numberWord(out.length) + " are not." : ", but not " + out.map(theRoom).join(" or ") + ".");
            if (b.waiting && b.target != null) {
                const of = numberWord(on + b.waiting) + " radiators";
                put(on ? cap(numberWord(on)) + " of " + of + (on === 1 ? " shows " : " show ") + temp().whole(b.target) + " so far."
                    : on + b.waiting === 1 ? "Its radiator does not show " + temp().whole(b.target) + " yet." : "None of " + of + " shows " + temp().whole(b.target) + " yet.");
            }
        } else if (o.summer) {
            title = "The heating is off for the summer.";
            const all = !o.summer.others.length, day = o.summer.untilMs ? say().day(o.summer.untilMs, now) : "";
            if (o.summer.temp != null) {
                put(all ? "Every radiator is held at " : "The radiators are held at ");
                put(temp().whole(o.summer.temp), true);
                put((day && " until " + day) + (all ? "" : ", all but " + theRooms(o.summer.others)) + ".");
            } else if (day) put("It is back " + (day === "tomorrow" ? day : "on " + day) + ".");
        } else if (!count) {
            title = !list.length ? "There is no heating to show." : list.length === 1 ? cap(thing(list[0])) + " is disabled in Indigo." : "Every radiator is disabled in Indigo.";
            if (!list.length) return { title, line: [{ t: "Radiators and thermostats are chosen on the Settings page, under Rooms." }] };
        } else if (known || cold.length) {
            const n = hot.length, running = l => " is running" + (count > 1 ? where(l) || " in " + numberWord(l.length) + " of " + numberWord(count) + " rooms" : "") + ".";
            const only = !n && cold.length > 0 && (count === 1 || !valves);
            if (cold.length && !only) put("The cooling" + running(cold));
            if (count === 1 || !valves) {
                title = n ? "The heating" + running(hot) : cold.length ? "The cooling" + running(cold) : "The heating is not running.";
            } else if (!n) title = "No radiators are heating.";
            else if (n === count && n > 2) title = "Every radiator is heating.";
            else {
                const at = where(hot);
                title = cap(numberWord(n)) + (at ? "" : " of " + numberWord(count)) + (n === 1 ? " radiator is" : " radiators are") + " heating" + at + ".";
            }
        } else if (mute.length && air) {
            // Thermostats that never say whether they heat: how warm it is comes first.
            title = air.rooms > 1 ? "The house averages " + temp().say(air.temp) + "." : "It is " + temp().say(air.temp) + " inside.";
            said = true;
        } else title = valves && count > 1 ? "Cannot tell if any radiator is heating." : "Cannot tell if the heating is running.";

        const inside = !said && air;
        if (inside || o.outside) {
            gap();
            if (inside) {
                put(air.rooms > 1 ? "The house averages " : "It is ");
                put(temp().say(air.temp), true);
                put(air.at === "radiator" ? " at " + (air.rooms > 1 ? "its radiators" : "the radiator") : air.rooms > 1 ? "" : list.length > 1 && air.name ? " in " + theRoom(air.name) : " inside");
            }
            if (o.outside) {
                put(!inside ? "It is " : air.rooms > 1 ? " and it is " : " and ");
                put(o.outside, true);
                put(" outside");
            }
            if (mild && by && o.outside && !out) { put(", so " + aims); by = 0; }
            put(".");
        }
        const away = boost || o.summer ? [] : list.map(z => (zone().notLive(z.d) ? null : zone().meant(z.d, now))).filter(m => m && m.from === "away").map(m => m.temp);
        if (away.length) {
            const low = Math.min(...away), high = Math.max(...away);
            gap(); put("You are away, so the radiators are held at " + temp().whole(low) + (high > low ? " to " + temp().whole(high) : "") + ".");
        } else if (out) { gap(); put("Everybody is out" + (by ? mild ? " and it is mild outside" : " and snow is forecast" : "") + ", so " + aim(out + by) + "."); }
        else if (by) { gap(); put((mild ? "It is mild outside" : "Snow is forecast") + ", so " + aims + "."); }
        const what = valves ? " radiator" : " thermostat", old = silent.filter(z => unmeasured(z.d, now)), gone = silent.filter(z => !old.includes(z));
        const tell = (l, one, many, none) => {
            if (!l.length) return;
            gap();
            put(l.length <= 2 ? cap(joinAnd(l.map(thing))) + (l.length > 1 ? many : one) : l.length === count ? "No" + what + none : cap(numberWord(l.length)) + what + "s" + many);
        };
        tell(gone, " is not answering.", " are not answering.", " is answering.");
        tell(old, " has sent no temperature for hours.", " have sent no temperature for hours.", " has sent a temperature for hours.");
        const floor = o.list.filter(z => !list.includes(z) && standing(z.d, now) === "heating");
        if (floor.length) { gap(); put(cap(joinAnd(floor.map(thing))) + (floor.length > 1 ? " are" : " is") + " on."); }
        return { title, line };
    }

    /* ── changes ahead ─────────────────────────────────────────────── */
    /* What comes to every radiator in the next twelve hours (DashTile.zone.changes).
       Each entry is a minute with its lines: the rooms that go to the same figure
       at that minute are one line. A Boost's end is one line, not one for each of
       its rooms, and so is the day on which the heating goes off for the summer. */
    function ahead(list, now, boost) {
        const at = new Map(), end = now + AHEAD_MS, ends = boost && boost.endsMs > now && boost.endsMs < end;
        // The minute as a clock shows it, so that a card and this list name the same one.
        const row = ms => { const k = Math.floor(ms / MIN_MS) * MIN_MS; if (!at.has(k)) at.set(k, { atMs: k, to: new Map(), says: [] }); return at.get(k); };
        const offAt = new Set();
        let back = false;                     // on a mild day, or while you are away, they do not
        list.forEach(z => zone().changes(z.d, now, end).forEach(c => {
            if (c.off) return offAt.add(c.atMs);
            if (c.boost && ends) return void (back = true);
            const to = row(c.atMs).to;
            to.set(c.temp, (to.get(c.temp) || []).concat(z));
        }));
        if (ends) row(boost.endsMs).says.push("The boost ends" + (back ? ", and its rooms go back to their timetable" : ""));
        offAt.forEach(ms => row(ms).says.push("The heating goes off for the summer"));
        return [...at.values()].sort((a, b) => a.atMs - b.atMs).map(r => ({
            atMs: r.atMs, time: say().clock(r.atMs),
            says: r.says.concat([...r.to].sort((a, b) => b[0] - a[0]).map(([to, who]) => goes(who, list) + " to " + temp().whole(to))),
        }));
    }
    /* "Every radiator", "Bathroom and Hall", and a room whose radiators all change alike by the room's own name. */
    function goes(who, list) {
        const all = list.filter(z => !z.floor && z.d.enabled !== false);
        if (who.length > 2 && who.length === all.length && all.every(z => who.includes(z))) return "Every radiator";
        const names = who.map(z => {
            const same = z.room ? all.filter(x => x.room === z.room) : [];
            return same.length > 1 && same.every(x => who.includes(x)) ? z.room : z.name;
        });
        const at = unique(names);
        return at.length > LISTED ? who.length + " radiators" : joinAnd(at);
    }

    /* The coldest and the warmest, each at its own radiator. */
    function extremes(list, now) {
        const read = list.filter(z => !z.floor && ["heating", "resting", "mute"].includes(standing(z.d, now)))
            .map(z => ({ z, t: zone().currentTemp(z.d) })).filter(x => x.t != null).sort((a, b) => a.t - b.t);
        if (read.length < 2) return "";
        const low = read[0], high = read[read.length - 1], at = x => theRoom(x.z.name) + ", " + temp().say(x.t);
        const kind = read.every(x => zone().valve(x.z.d)) ? "At the radiators" : "At the thermostats";
        return kind + ", the coldest is " + at(low) + ", and the warmest " + at(high) + ".";
    }

    /* ── a radiator's own page ─────────────────────────────────────── */
    /* Its sentence and the line under it. air: what the room's own sensor
       reads, as the card has it (a number, false, null or undefined). */
    function oneAnswer(z, now, air) {
        const how = standing(z.d, now), Z = zone(), T = temp(), m = Z.meant(z.d, now), it = cap(thing(z)), line = [];
        const put = (t, b) => line.push(b ? { t, b: true } : { t });
        const own = how === "off" || Z.notLive(z.d) ? null : Z.currentTemp(z.d), warm = typeof air === "number" ? air : own;
        const off = /off/i.test(z.d.hvacMode || "") && how !== "silent";
        const last = Z.currentTemp(z.d), seen = Z.tempSeen(z.d), old = how === "silent" && seen > 0 && unmeasured(z.d, now);
        const title = how === "off" ? it + " is disabled in Indigo."
            : old ? it + " has sent no temperature since " + say().since(seen, now) + "."
            : how === "silent" ? it + " is not answering."
            : off ? it + " is off."
            : Z.cools(z.d) ? it + (Z.cooling(z.d) ? " is cooling." : " is not cooling.")
            : how === "heating" ? it + " is heating."
            : m && m.why ? it + (m.aim > T.min(z.d) ? " is turned down" : " is off") + " while " + Z.rule(m) + "."
            : how === "resting" ? (warm != null && m && !Z.heldOff(m) && warm >= (m.aim != null ? m.aim : m.temp) - 0.5 ? it + " is not heating: it is warm enough." : it + " is not heating.")
            : warm != null ? it + " reads " + T.say(warm) + "." : it + " gives no reading.";
        if (how !== "off" && how !== "silent" && z.floor && /\bfloor\b/i.test(z.d.name || "")) {
            // The floor's own figure: the room's air is on its card, and is not the floor's.
            const hours = Z.floorNext(z.d, now);
            if (own == null) put("It gives no temperature."); else { put("The floor is "); put(T.say(own), true); put("."); }
            if (hours) put(" " + hours.replace(/^Comes/, "It comes").replace(/^Until/, "It is on until").replace(/^Off/, "It stays off"));
            else if (!off && m && m.temp != null) { put(" It is set to "); put(T.whole(m.temp), true); put("."); }
        } else if (how !== "off" && how !== "silent") {
            if (typeof air === "number") { put("It is "); put(T.say(air), true); put(" in the room"); }
            else if (own != null && how !== "mute") { put("It is "); put(T.say(own), true); put(z.floor ? " at the floor" : Z.valve(z.d) ? " at the radiator" : " at the thermostat"); }
            else if (own == null && how !== "mute") put("It gives no temperature");
            if (m && m.temp != null) {
                put(line.length ? ", and it is " : "It is ");
                const around = Z.around(m);
                put(around[0]);
                put(T.whole(m.temp), true);
                if (around[1]) put(around[1]);
                if (/^(plan|guest)$/.test(m.from) && !m.why && m.aim !== m.temp) { put(", or "); put(T.whole(m.aim), true); put(" " + Z.weatherWords(m)); }
            }
            if (line.length) put(".");
        } else {
            // What is still known: the room by its own sensor, and what the radiator itself last read.
            if (typeof air === "number") { put("It is "); put(T.say(air), true); put(" in the room" + (last == null ? "." : ", and ")); }
            if (last != null) { put(!line.length ? "It last read " : Z.valve(z.d) ? "the radiator last read " : "the thermostat last read "); put(T.say(last), true); put(old || !(seen > 0) ? "." : " " + say().at(seen, now) + "."); }
        }
        return { title, line };
    }

    const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    /* [0,1,2,3,4] is "Monday to Friday", all seven "Every day", [5,6] "Saturday and Sunday". */
    function dayWords(days) {
        if (days.length === 7) return "Every day";
        const runs = [];
        days.forEach(d => { const r = runs[runs.length - 1]; if (r && r[r.length - 1] === d - 1) r.push(d); else runs.push([d]); });
        return joinAnd(runs.flatMap(r => (r.length > 2 ? [DAYS[r[0]] + " to " + DAYS[r[r.length - 1]]] : r.map(d => DAYS[d]))));
    }
    const minuteWords = min => {
        const h = Math.floor(min / 60), m = min % 60;
        return !m && h % 12 === 0 ? (h ? "noon" : "midnight") : (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm");
    };
    /* The week as its days that are alike, today's first: { days, today, times: [{ at, temp, now }] }.
       An entry that goes to the figure it has already is none: "11:50pm 16" after a
       day at 16 had people ask what happens then. One figure all day is "All day". */
    function timetable(d, now) {
        const week = zone().week(d);
        if (!week) return [];
        const at = root.DashUI.serverNow(now), day = (new Date(at.ymd + "T00:00:00Z").getUTCDay() + 6) % 7, groups = new Map();
        week.forEach((list, i) => {
            const key = JSON.stringify(list);
            if (!groups.has(key)) groups.set(key, { list, days: [] });
            groups.get(key).days.push(i);
        });
        return [...groups.values()].map(g => {
            const steps = g.list.filter((p, i) => !i || p[1] !== g.list[i - 1][1]), only = steps.length === 1 && steps[0][0] === 0;
            const today = g.days.includes(day), gone = today ? steps.filter(p => p[0] <= at.min).length - 1 : -1;
            return { days: dayWords(g.days), today,
                     times: steps.map((p, i) => ({ at: only ? "All day" : minuteWords(p[0]), temp: temp().whole(p[1]), now: i === gone })) };
        }).sort((a, b) => Number(b.today) - Number(a.today));
    }
    /* What its timetable has at a time, and what it had a quarter of an hour
       before that; null without one. By the timetable as it is now. */
    function planned(d, ms) {
        const week = zone().week(d), has = t => {
            const at = root.DashUI.serverNow(t), day = (new Date(at.ymd + "T00:00:00Z").getUTCDay() + 6) % 7;
            for (let n = 0; n < 8; n++) {
                const gone = week[(day - n + 7) % 7].filter(p => n || p[0] <= at.min);
                if (gone.length) return gone[gone.length - 1][1];
            }
        };
        return week ? { temp: has(ms), was: has(ms - 15 * MIN_MS) } : null;
    }
    /* When the timetable was last read from the heating's own controller; "" when it does not say. */
    function timetableRead(d, now) {
        const v = ((d && d.states) || {}).timetableRead, ms = v ? root.DashUI.serverTime(v, now) : NaN;
        return isFinite(ms) ? "Read from the heating's own controller " + say().at(ms, now) + "." : "";
    }

    const finite = v => (v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v)) ? null : Number(v));
    /* What else it says of itself: [name, words] each. */
    function about(d, now) {
        const s = d.states || {}, Z = zone(), out = [], put = (name, words) => { if (words) out.push([name, words]); };
        const seen = Z.tempSeen(d), heard = Z.lastSeen(d), when = ms => cap(say().ago(now - ms)) + ", " + say().at(ms, now);
        put("Temperature measured", seen > 0 ? when(seen) : seen === 0 ? "Never" : "");
        if (heard > 0 && !(seen > 0 && Math.abs(seen - heard) < 5 * MIN_MS)) put("Last heard from", when(heard));
        // What the device itself is set to, where its card shows what the room is meant to be at.
        const m = Z.notLive(d) ? null : Z.meant(d, now), set = Z.setpoint(d);
        put(Z.valve(d) ? "Valve set to" : "Set to", m && m.from !== "set" && m.from !== "cool" && set != null ? temp().whole(set) : "");
        const valve = finite(s["valve-position"] != null ? s["valve-position"] : s.valvePosition);
        put("Valve open", valve == null ? "" : Math.round(valve) + "%");
        const wet = finite(s.humidityInput1 != null ? s.humidityInput1 : s.humidity);
        put("Humidity", wet == null ? "" : Math.round(wet) + "%");
        const b = root.DashTile.battery(d);
        put(Z.valve(d) ? "Valve battery" : "Battery", b == null ? "" : b + "%");
        return out;
    }

    /* The outdoor weather sensor, for the chart's other line: the one Home
       reads "outside" from, and only while Home would (home-view.js). */
    function outsideSensor(devices, now) {
        const list = (devices || []).filter(d => !/indoor/i.test(d.name || ""));
        const d = root.HomeView.findBySignature(list, ["temperature", "humidity", "dewPoint"], /outdoor/i);
        return d && !root.DashUI.wx.freshness(d, now).stale ? d : null;
    }

    const API = { zones, standing, unmeasured, order, radiators, heading, timers, lasts, holdWords, boostRule, boostNames, boostRooms, summer, outOfSeason, weatherNote, answer, stopped, ahead, extremes, outsideSensor,
                  oneAnswer, timetable, planned, timetableRead, about, dayWords, theRoom, listed, clean, numberWord, cap, joinAnd, KNOWN_MS };
    root.HeatingView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
