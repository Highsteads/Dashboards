/* Filename:    doors-view.js
 * Description: The words and sums of Night check and Every room (3.110.0):
 *              when each door last shut and somebody last moved in each room,
 *              the sentence over the rooms, what a room's tile says of
 *              movement, what needs doing first at bedtime and what is as it
 *              should be. Pure functions over the device list, rooms.json and
 *              the replies the pages hold, so the pages only draw.
 *              Nothing here judges a door or a window: that is done in one
 *              place (NightCheckView.check) and said in one (HomeView.answer).
 * Author:      CliveS & Claude Opus 5.6
 * Date:        23-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const window = root;
    const MIN_MS = 60000, DAY_MS = 86400000;
    const RECORD_OLD_S = 30 * 60;         // the house has stopped writing its record of the day
    const GAP_MS = 60000;                 // longer than this between two lists: changes may have been missed
    const SEVEN = 7 * 60;                 // the night is over at 7am
    const FOLD_FROM = 4;                  // this many that are as they should be are folded away on a phone
    const FOLD_WIDE = 31;                 // and this many on a wider screen, where they stand two by two

    const p2 = n => String(n).padStart(2, "0");
    const lower = s => String(s).charAt(0).toLowerCase() + String(s).slice(1);
    const known = v => typeof v === "number" && v > 0;
    /* A fan that a room lists among its lights is not one. */
    const isFan = d => window.FloorPlanView.isFan(d);

    /* The moment of a wall time in the house: its date and a minute of the day. */
    function momentOf(ymd, min, nowMs) {
        const s = Math.round(min * 60);
        return window.DashUI.serverTime(`${ymd} ${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`, nowMs);
    }
    const dayAfter = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
    /* The house's date `n` days before now, for the record of that day. */
    const dayBefore = (nowMs, n) => dayAfter(window.DashUI.serverNow(nowMs).ymd, -n);

    /* ── when a thing last shut, went off or went quiet ────────────── */
    /* From two places: the house's record of a day (timelineDay), and what this
       page has itself seen change while it was open. A time that neither of
       them has is not said: lastChanged is no help, because it moves with a
       battery's or a thermometer's report as well. */
    function times() {
        let mine = {}, record = {}, was = null, wasAt = 0;
        return {
            /* Each list as it comes, and when it was read. False when so long
               has passed since the last one that changes may have been missed:
               what was known is dropped, and the record is wanted again. */
            look(devices, atMs) {
                const gap = !!was && atMs - wasAt > GAP_MS;
                if (gap) { mine = {}; record = {}; was = null; }
                const now = {};
                (devices || []).forEach(d => {
                    const v = d.checking || window.DashTile.unknownReason(d, atMs) ? null : window.DashTile.state(d.onState);
                    now[d.id] = v;
                    if (!was || v === null || was[d.id] === undefined) return;
                    if (was[d.id] === null) { delete mine[d.id]; delete record[d.id]; }     // it was silent: who knows since when
                    else if (was[d.id] === true && v === false) mine[d.id] = atMs;
                });
                was = now;
                wasAt = atMs;
                return !gap;
            },
            /* The record, today's first. Without today's an earlier day says
               nothing, and one that the house has stopped writing tells of a
               time long gone: neither is used. */
            days(replies, nowMs) {
                const good = day => !!(day && day.lanes) && !(Number(day.historyAgeSeconds) > RECORD_OLD_S);
                record = {};
                if (!replies || !good(replies[0])) return;
                replies.filter(good).forEach((day, i) => {
                    day.lanes.forEach(lane => (lane.devices || []).forEach(d => {
                        const spans = d.spans || [], end = spans.length ? Number(spans[spans.length - 1][1]) : NaN;
                        // The newest day that has it speaks for it, also when it can give no time.
                        if (d.id in record || !isFinite(end)) return;
                        // Still on when today's was drawn up, and off in the list since: it went off just before that list.
                        const at = end < 1440 ? momentOf(day.date, end, nowMs) : i ? NaN : wasAt || nowMs;
                        record[d.id] = isFinite(at) && at <= nowMs + MIN_MS ? at : null;
                    }));
                });
            },
            at: id => mine[id] || record[id] || null,
        };
    }

    /* "Shut since 3:11pm", or as much of it as is known, and when the sensor
       was heard from. */
    const since = (word, ms, nowMs) => word + (known(ms) && ms <= nowMs + MIN_MS ? " since " + window.DashTile.words.since(ms, nowMs) : "");
    const heard = (ms, nowMs) => (known(ms) ? "Heard " + window.DashTile.words.ago(Math.max(0, nowMs - ms)) : "");

    /* ── movement in a room ────────────────────────────────────────── */
    const movers = (def, byId) => (def.motion || []).map(id => byId[id])
        .filter(d => d && d.enabled !== false && !/^(wet|open)$/.test(window.FloorPlanView.sensorKind(d)));
    /* { now: true }, or { quiet: true, atMs } with atMs null where no time is
       known. Null where nothing can be said: no sensor for it, or one that
       cannot be read while none of the others sees anybody. */
    function movement(def, byId, when, nowMs) {
        const T = window.DashTile, list = movers(def || {}, byId);
        if (!list.length) return null;
        // Not heard for hours: its room's page says when it was, and no more.
        const lost = d => { const t = T.zone.lastSeen(d); return t != null && nowMs - t > T.zone.TRV_STALE_MS; };
        const read = list.map(d => (d.checking || T.unknownReason(d, nowMs) || (lost(d) && T.state(d.onState) !== true) ? null : T.state(d.onState)));
        if (read.includes(true)) return { now: true };
        if (read.includes(null)) return null;
        const last = Math.max(0, ...list.map(d => when.at(d.id) || 0));
        return { quiet: true, atMs: last || null };
    }

    /* ── Every room ────────────────────────────────────────────────── */
    // What a person goes to a room's page to look at. A folder with none of these comes last.
    const LOOKED_AT = ["lights", "motion", "sensors", "windows", "doors", "radiators", "fire", "cameras"];
    const holds = (def, keys) => keys.some(k => ((def || {})[k] || []).length > 0);

    /* The rooms as they are drawn: Home's own entries, each with the quiet line
       its tile has under them here (untimed: no time is known for it), then the
       folders Home leaves out. With no entries at all, while the house does not
       answer, that is every room by its name, in Home's order: the way to its
       page is there all the same. */
    function tiles(rooms, roomsJson, byId, when, nowMs) {
        const all = (roomsJson && roomsJson.rooms) || {};
        const drawn = rooms.map(r => {
            const m = movement(all[r.name], byId, when, nowMs);
            if (!m) return { room: r, also: "" };
            if (m.now) return { room: r, also: r.states.some(s => /^movement$/i.test(s.text)) ? "" : "Movement" };
            // The one word "Quiet" gives way to the same with its time.
            const states = r.states.filter(s => s.text !== "Quiet");
            return { room: Object.assign({}, r, { states }), untimed: !m.atMs,
                     also: "Quiet" + (m.atMs ? " since " + window.DashTile.words.since(m.atMs, nowMs) : "") };
        });
        const has = new Set(rooms.map(r => r.name));
        const rest = Object.keys(all).filter(n => !has.has(n)).sort((a, b) => holds(all[b], LOOKED_AT) - holds(all[a], LOOKED_AT) || window.HomeView.roomOrder(a, b)).map(name => {
            const n = ((all[name] || {}).extras || []).length;
            // A room with a garage door and nothing else, before the house has answered.
            const text = holds(all[name], LOOKED_AT) ? "Checking" : n ? n + (n === 1 ? " device" : " devices") : "Nothing in it yet";
            return { also: "", room: { name, href: "room.html?room=" + encodeURIComponent(name), tempText: "", fault: false, on: false,
                                       states: [{ text, tone: "" }] } };
        });
        return drawn.filter(t => holds(all[t.room.name], LOOKED_AT)).concat(drawn.filter(t => !holds(all[t.room.name], LOOKED_AT)), rest);
    }

    /* What is on and who is moving, room by room, for the sentence. */
    function house(rooms, roomsJson, byId, when, nowMs) {
        const T = window.DashTile, all = (roomsJson && roomsJson.rooms) || {};
        const out = { rooms: rooms.length, lit: [], wet: [], moving: [], lights: 0, dark: 0, movers: 0, still: 0 };
        rooms.forEach(r => {
            const def = all[r.name] || {}, s = window.FloorPlanView.summarise(def, byId, { room: r.name, now: nowMs });
            if (s.wet) out.wet.push(r.name);
            if (s.lightsOn) out.lit.push({ name: r.name, n: s.lightsOn });
            const sent = new Set((def.openLoop || []).map(Number));         // only the last command sent: neither on nor off
            const lights = (def.lights || []).filter(id => !sent.has(Number(id))).map(id => byId[id]).filter(d => d && d.enabled !== false && !isFan(d));
            out.lights += lights.length;
            out.dark += lights.filter(d => !T.unknownReason(d, nowMs) && T.state(d.onState) === false).length;
            const m = movers(def, byId).length ? movement(def, byId, when, nowMs) : undefined;
            if (m !== undefined) { out.movers++; if (m && m.now) out.moving.push(r.name); else if (m) out.still++; }
        });
        return out;
    }

    const inRoom = name => window.HomeView.inRoom(name);
    function lightsWords(h) {
        const NC = window.NightCheckView, lit = h.lit;
        if (lit.length > 1) return NC.count(lit.length) + " rooms have lights on";
        if (lit.length === 1) {
            const r = lit[0], where = inRoom(r.name);
            if (r.n > 1) return NC.count(r.n) + " lights are on " + where;
            return /^(in|on) the /.test(where) || /\d$/.test(r.name) ? "the " + r.name + " light is on" : "a light is on " + where;
        }
        // Off is said of all of them only when every one of them can be read.
        return h.lights && h.dark === h.lights ? "no lights are on" : "";
    }
    function movementWords(h) {
        const NC = window.NightCheckView;
        if (h.moving.length > 1) return "there is movement in " + NC.count(h.moving.length) + " rooms";
        if (h.moving.length) return "there is movement " + inRoom(h.moving[0]);
        return h.movers && h.still === h.movers ? "every room is quiet" : "";
    }
    /* ", from 13.7° in the Utility Room to 22.1° in the Dining Room", after the
       average, of the rooms the average is made of. */
    function rangeWords(rooms, names) {
        const list = rooms.filter(r => names.includes(r.name));
        if (list.length < 2) return [];
        const low = list.reduce((a, r) => (r.temp < a.temp ? r : a)), high = list.reduce((a, r) => (r.temp > a.temp ? r : a));
        if (low.tempText === high.tempText) return [];
        return [{ t: ", from " }, { t: low.tempText, b: true }, { t: " " + inRoom(low.name) + " to " }, { t: high.tempText, b: true }, { t: " " + inRoom(high.name) }];
    }
    /* The sentence over the rooms, and the line under it. a: Home's own answer
       for the same readings, without the weather, so that the two never differ
       on a door, a count or the warmth indoors. What is wrong is said first. */
    function roomsAnswer(a, h, rooms) {
        if (a.kind === "stopped" || a.kind === "waiting") return { kind: a.kind, title: a.title, line: a.line };
        a = a.plain || a;           // it says the water itself
        const NC = window.NightCheckView, doors = a.title.replace(/\.$/, ""), lights = lightsWords(h);
        const line = a.line.slice(), i = line.findIndex(s => s.t === " indoors on average");
        if (i > 0) line.splice(i + 1, 0, ...rangeWords(rooms, a.indoorRooms));
        let says;
        if (h.wet.length) {
            says = ["water was found " + NC.joinAnd(h.wet.map(inRoom))];
            if (a.kind === "open") line.unshift({ t: a.title + " " });
        } else if (a.kind === "open") says = [doors, lights];
        else if (a.kind === "shut") says = h.lit.length ? [lights, lower(doors)] : [doors, lights];
        else says = [lights || movementWords(h) || (a.kind === "unknown" ? doors : "")];
        const title = says.filter(Boolean).join(", and ") || NC.count(h.rooms) + (h.rooms === 1 ? " room" : " rooms");
        return { kind: a.kind, title: NC.cap(title) + ".", line };
    }

    /* ── Night check ───────────────────────────────────────────────── */
    /* A house with nothing to count: Home greets by its name there, and this
       page says what is the matter. */
    function nightAnswer(a) {
        if (a.kind !== "site") return a;
        const p = a.plain || a, why = p.verdict && p.verdict.sub, rest = p.line.length ? [{ t: " " }].concat(p.line) : [];
        const title = "There is nothing to check yet.", line = why ? [{ t: why }].concat(rest) : p.line;
        return Object.assign({}, a, a.plain ? { line: [{ t: title + " " }].concat(line) } : { title, line });
    }

    /* The opener of a garage door: its entry on a room's page, or else the
       favourite on Home. */
    function openerOf(id, roomsJson, favourites) {
        const all = (roomsJson && roomsJson.rooms) || {};
        for (const room of Object.keys(all)) {
            const entry = ((all[room] || {}).doors || []).find(e => e && Number(e.deviceId) === Number(id));
            if (entry) return { entry, room };
        }
        const f = (favourites || []).find(x => x && x.type === "door" && !x.lockId && Number(x.id) === Number(id) && (x.openAction || x.closeAction));
        return f ? { entry: { deviceId: f.id, openAction: f.openAction, closeAction: f.closeAction, label: f.label }, room: "" } : null;
    }
    const readAs = (v, nowMs) => { const at = v ? window.DashUI.serverTime(v, nowMs) : NaN; return isFinite(at) && at <= nowMs + MIN_MS ? at : null; };
    /* Since when a lock or a garage door stands as it does, by the device's own
       word. Only where the last thing it did is what it reads now. */
    function deviceSince(d, kind, key, nowMs) {
        const s = (d && d.states) || {};
        if (kind === "locks") {
            const did = String(s.lastAction || "").trim().toLowerCase();
            return key && did.startsWith(key) ? readAs(s.lastActionAt, nowMs) : null;
        }
        const shut = readAs(s.lastClosed, nowMs), open = readAs(s.lastOpened, nowMs);
        if (key === "shut") return shut && !(open > shut) ? shut : null;
        return open && !(shut > open) ? open : null;
    }
    const heardAt = (d, nowMs) => window.DashTile.zone.lastSeen(d) || readAs(((d && d.states) || {}).lastHeardAt, nowMs);

    /* The rows of Night check, from its own check(). first: what is open,
       unlocked, jammed, or cannot be read, the last of these at the end; rest:
       what is as it should be. Locks and garage doors before the windows, as
       the sentence names them. Each says its state in `words`, and in `heard`
       when the sensor last spoke; not once the readings have stopped (`live`
       false), since "21 minutes ago" would then count from the wrong moment. */
    function nightRows(res, devices, when, nowMs, live) {
        const T = window.DashTile, NC = window.NightCheckView, byId = {};
        (devices || []).forEach(d => { byId[d.id] = d; });
        const open = [], silent = [], rest = [];
        ["locks", "garages", "openings"].forEach(kind => res.rows[kind].forEach(row => {
            const d = byId[row.id], key = row.r.key, said = NC.cap(row.r.words);
            const x = { kind, id: row.id, name: row.name, key, d, words: said, heard: live === false ? "" : heard(heardAt(d, nowMs), nowMs) };
            if (key === "unknown") {
                const q = T.quiet(d, nowMs);
                if (q) { x.words = q.words; x.heard = ""; }          // "Not heard from since Monday" says both
                silent.push(x);
                return;
            }
            const well = key === "shut" || key === "locked", sensor = kind === "openings";
            // Since when is known of a door that is shut or open, not of one on its way.
            if (well) x.sinceMs = sensor ? when.at(row.id) : deviceSince(d, kind, key, nowMs);
            else if (/^(open|unlocked)$/.test(row.r.words)) {
                const ms = sensor ? window.DashUI.openFor(row.id, nowMs) : null;
                x.sinceMs = !sensor ? deviceSince(d, kind, key, nowMs) : ms == null ? null : nowMs - ms;
            }
            x.words = since(said, x.sinceMs, nowMs);
            (well ? rest : open).push(x);
        }));
        return { first: open.concat(silent), rest, gone: res.missing.length };
    }
    /* What the list is called, by what is in it. */
    function listTitle(rows) {
        const has = k => rows.first.concat(rows.rest).some(x => x.kind === k);
        return has("openings") ? "Windows and doors" : has("locks") && has("garages") ? "Locks and garage" : has("locks") ? "Locks" : "Garage";
    }
    /* "All 16 shut and locked", "The other 13 are shut". '' for one alone. */
    function restWords(rows) {
        const n = rows.rest.length, locks = rows.rest.some(x => x.kind === "locks"), shut = rows.rest.some(x => x.kind !== "locks");
        const as = shut && locks ? "shut and locked" : locks ? "locked" : "shut";
        const others = rows.first.length + rows.gone > 0;
        if (!n || (n === 1 && !others)) return "";
        if (others) return n === 1 ? "The other one is " + as : "The other " + n + " are " + as;
        return (n === 2 ? "Both " : "All " + n + " ") + as;
    }

    /* The lights that are on, room by room, as Home counts them, but for a fan
       that a room lists among them: the button must not stop that for the night.
       stays(id): one that went off a moment ago keeps its place, so that nothing
       moves under a finger. */
    function lightsOn(devices, roomsJson, order, nowMs, stays) {
        const T = window.DashTile, all = (roomsJson && roomsJson.rooms) || {}, byId = {}, out = [], seen = new Set();
        const lower = s => String(s || "").trim().toLowerCase(), taken = new Set(Object.keys(all).map(lower));
        (devices || []).forEach(d => { byId[d.id] = d; taken.add(lower(d.name)); });
        (order || Object.keys(all)).forEach(name => {
            const def = all[name] || {}, sent = new Set((def.openLoop || []).map(Number));
            (def.lights || []).forEach(id => {
                const d = byId[id];
                if (!d || isFan(d) || sent.has(Number(id)) || seen.has(d.id) || T.unknownReason(d, nowMs)) return;
                const on = T.state(d.onState) === true;
                if (!on && !(stays && stays(d.id))) return;
                seen.add(d.id);
                const short = T.words.plugless(d.name);
                out.push({ d, on, name: short && !taken.has(lower(short)) ? short : d.name });      // as What's on calls it
            });
        });
        const names = out.map(t => lower(t.name));          // two that would read the same keep their whole names
        out.forEach((t, i) => { if (names.indexOf(names[i]) !== names.lastIndexOf(names[i])) t.name = t.d.name; });
        return out;
    }

    /* What the house will do until 7am, of the lines Home has as Coming up. In
       the daytime it says until when. */
    function tonight(lines, nowMs) {
        const at = window.DashUI.serverNow(nowMs), late = at.min < SEVEN;
        const until = momentOf(late ? at.ymd : dayAfter(at.ymd, 1), SEVEN, nowMs + 2 * DAY_MS);
        return { title: late || at.min >= 17 * 60 ? "Tonight" : "Until 7am tomorrow", lines: (lines || []).filter(l => l.atMs <= until) };
    }

    /* What the cameras last saw today by the house's clock, newest first, each
       a way to its recording: "Drive: a vehicle". A detection is named after
       its camera and the kind of thing; a name that has no kind is said as it
       is. names: the cameras' own, by address (config.js), as Home has them. */
    const SEEN_MOST = 6, KIND = /\s*\b(person|human|vehicle)\b.*$/i;
    function sawWords(d, names) {
        const kind = (KIND.exec(d.name || "") || [])[1], bell = /doorbell/i.test(d.name || "");
        if (!kind) return bell ? d.name + ": pressed" : d.name;
        const camera = (names || {})[d.address] || String(d.name).replace(KIND, "") || "Camera";
        return camera.replace(/\s+camera$/i, "") + (/vehicle/i.test(kind) ? ": a vehicle" : ": someone");
    }
    function seenToday(devices, nowMs, names) {
        const today = window.DashUI.serverNow(nowMs).ymd, out = [];
        (devices || []).forEach(d => {
            if (!d || d.enabled === false || d.deviceTypeId !== "dahuaDetection") return;
            const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String((d.states || {}).lastDetection || ""));
            if (!m || m[1] !== today) return;
            out.push({ name: sawWords(d, names), sort: m[2] + m[3] + m[4], when: window.PlanView.clock(Number(m[2]) * 60 + Number(m[3])),
                       href: "recordings.html?" + (d.address ? "camera=" + encodeURIComponent(d.address) + "&" : "") + "date=" + m[1] + "&seen=" + m[2] + ":" + m[3] + ":" + m[4] });
        });
        return out.sort((a, b) => b.sort.localeCompare(a.sort)).slice(0, SEEN_MOST);
    }

    const API = { times, since, heard, movement, tiles, house, inRoom, roomsAnswer, nightAnswer, openerOf, nightRows, listTitle, restWords,
                  lightsOn, tonight, seenToday, dayBefore, FOLD_FROM, FOLD_WIDE };
    root.DoorsView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
