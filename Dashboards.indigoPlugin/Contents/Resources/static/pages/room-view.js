/*
 * Filename:    room-view.js
 * Description: What a room's page says and in what order (room.html). Pure
 *              functions over what the page has already read (rooms.json, the
 *              device list and Night check's choice): no DOM, no fetch, and no
 *              clock of their own (the page passes now). They give plain data
 *              and plain words, never HTML, so the page escapes what it draws.
 *
 *                names, pick     the rooms, in Home's order, and the one asked for
 *                read            one room: its groups, and how each thing stands
 *                answer          the sentence at the top, and the quiet line
 *                lights, sound   what the two buttons for several things send
 *                fold            a long quiet list, and what is said in its place
 *                columns, across which column a group is in, and which has none
 *                pictureWords    when a camera's picture is from, once it is old
 *                details         one device's readings, for its sheet
 *                colourOf, levels  a lamp's colour, into the sheet and out of it
 *
 *              No rule is written twice. A room's temperature and what a sensor
 *              sees are read by floorplan-view.js and DashTile, a purifier by
 *              levoit-view.js. What is silent, and who is red for it, is the
 *              rows' own rule (DashTile.quiet): tests/test_room_view.mjs draws
 *              every row and holds these words to what is red.
 *
 *              Needs, loaded first: dashboards-ui.js, dashboards-action.js,
 *              dashboards-controls.js, nightcheck-view.js, floorplan-view.js
 *              and levoit-view.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        23-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    // The page and the tests put the shared files on it.
    const window = root;

    /* ── small words ───────────────────────────────────────────────── */
    const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const numberWord = n => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const several = (n, one) => numberWord(n) + " " + one + (n === 1 ? "" : "s");
    // "the window", "both windows", "all four windows"
    const every = (n, one) => (n === 1 ? "the " + one : (n === 2 ? "both " : "all " + numberWord(n) + " ") + one + "s");
    const joinAnd = l => window.NightCheckView.joinAnd(l);
    const degrees = t => window.DashTile.temp.say(t);
    const number = v => (v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v)) ? null : Number(v));
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

    /* ── the rooms ─────────────────────────────────────────────────── */
    /* Home's order and Home's choice (home-view.js): the living room first, and
       no folder that has nothing in it a room shows. */
    const SECTIONS = ["lights", "motion", "radiators", "windows", "sensors", "switches", "fire", "doors",
                      "cameras", "plugs", "appliances", "tv"];
    const LISTS = SECTIONS.concat(["extras", "openLoop", "mainLight"]);
    const FIRST_ROOMS = ["living room"];
    const rank = n => { const i = FIRST_ROOMS.indexOf(String(n).toLowerCase()); return i < 0 ? FIRST_ROOMS.length : i; };
    const inOrder = (a, b) => (rank(a) - rank(b)) || a.localeCompare(b);
    const roomsOf = file => (file && file.rooms) || {};

    /* The row at the top. The room that is open is in it whatever it holds. */
    function names(file, open) {
        const all = roomsOf(file);
        return Object.keys(all).filter(n => n === open || SECTIONS.some(k => ((all[n] || {})[k] || []).length)).sort(inOrder);
    }
    /* The room the address asks for, or the first. null when it is not there. */
    function pick(file, wanted) {
        const all = roomsOf(file), name = wanted || names(file)[0] || Object.keys(all).sort(inOrder)[0];
        return name && has(all, name) ? { name, def: all[name] || {} } : null;
    }

    /* A thing's name on its own room's page: without the room in front, and
       without the address and the maker's words that Indigo's names carry. */
    const ADDRESS = / \d{1,3}(\.\d{1,3}){3}$/, A_LAMP = /\b(light|lamp|spot|spotlight|bulb|led|strip|chandelier|sconce)s?\b/i;
    const LEAVE_OUT = {
        thing:    [ADDRESS, / Gen\s*\d+$/i, / Shelly( \d+)?$/i, / Plug$/i],
        plug:     [ADDRESS, / Gen\s*\d+$/i, / Shelly( \d+)?$/i],
        fire:     [ADDRESS, / On\/Off$/i, / Plug$/i],
        // A contact named for one way it can stand, "Garage Door Closed", is the door all the same.
        sensor:   [ADDRESS, / Shelly( UNI| \d+)?$/i, / Contact Sensor$/i, / Sensor$/i, / (open|closed|shut)$/i],
        radiator: [],
    };
    function label(name, room, kind) {
        const full = String(name || "").trim(), front = String(room || "").toLowerCase() + " ";
        let n = front.length > 1 && full.toLowerCase().indexOf(front) === 0 ? full.slice(front.length).trim() : full;
        LEAVE_OUT[kind || "thing"].forEach(re => { n = n.replace(re, ""); });
        // The plug a lamp stands on keeps its last word, as on What's on: it is not the lamp.
        if (kind === "plug" && !A_LAMP.test(n)) n = n.replace(/ Plug$/i, "");
        return n.trim() || full;
    }

    /* ── how each thing stands ─────────────────────────────────────── */
    /* By the rules its row is drawn by. quiet: why it cannot be read, or null;
       on: true, false, or null for cannot say; fault: its row is red, or amber
       where it is only out of reach. */
    function stand(d, now) {
        const T = window.DashTile, quiet = T.quiet(d, now), must = T.mustStayOn(d), on = quiet || d.checking ? null : T.state(d.onState);
        return { quiet, must, on, fault: quiet ? (must ? quiet.why !== "disabled" : quiet.fault) : must && on === false };
    }
    const withMachine = (x, name) => window.DashTile.withMachine(x.quiet, x.must, name);
    const offWords = (q, now) => "Off" + (q.sinceMs ? " since " + window.DashTile.words.since(q.sinceMs, now) : "") + ". Normal when the machine is off.";
    const WINDOW = /\b(window|skylight|velux)s?\b/i;
    /* counted: the windows and doors Night check counts. Another, a bathroom
       door, may stand open; not a freezer's, whatever was chosen. */
    function openingStand(d, now, counted) {
        const s = stand(d, now), checking = !s.quiet && !!d.checking, open = s.on;
        const counts = !counted || counted.has(Number(d.id)) || window.DashTile.keepsCold(d.name);
        return { quiet: s.quiet, what: WINDOW.test(d.name || "") ? "window" : "door", checking, open, says: open ? "is open" : "", counts,
                 fault: s.quiet ? s.quiet.fault || (counts && s.quiet.why !== "disabled") : !checking && (open === null || (open && counts)) };
    }
    /* A lock is no switch, and is wrong whenever it is not locked. */
    function lockStand(d, now) {
        const s = stand(d, now), read = s.quiet || d.checking ? { key: "" } : window.NightCheckView.readLock(d, now);
        const says = read.key === "jammed" ? "lock is jammed" : read.key !== "unlocked" ? "" : read.words === "did not lock fully" ? read.words : "is " + read.words;
        return { quiet: s.quiet, what: "lock", checking: !s.quiet && !!d.checking, open: read.key === "locked" ? false : says ? true : null, says, counts: true,
                 fault: s.quiet ? s.quiet.why !== "disabled" : !!read.key && read.key !== "locked" };
    }
    /* A door that opens from here (rooms.json `doors`): one with a state of its
       own, or a plain relay with a sensor on the door. With no sensor nobody
       can say how it stands, and that is no fault. */
    function doorStand(cfg, byId, now) {
        const T = window.DashTile, d = byId[Number(cfg.deviceId || cfg.statusContactId)] || null;
        const s = { d, what: "door", quiet: null, checking: false, open: null, says: "", counts: true, fault: false };
        if (!d && !cfg.deviceId) return s;
        s.quiet = T.quiet(d, now);
        s.checking = !s.quiet && !!d.checking;
        if (s.quiet || s.checking) { s.fault = !!s.quiet && s.quiet.why !== "disabled"; return s; }
        if (cfg.deviceId) {
            const st = d.states || {}, key = window.DashAction.doorTileRemembered(Number(cfg.deviceId), st[cfg.state || "doorState"], st[cfg.directionState || "direction"]).key;
            s.open = key === "unknown" ? null : key !== "closed";
            s.says = !s.open ? "" : key === "stuck" ? "is stuck part way" : "is " + key;
            s.fault = key === "unknown" || key === "open" || key === "stuck";
        } else {
            const on = T.state(d.onState);
            s.open = on === null ? null : on === !!cfg.openWhenContactOnState;
            s.says = s.open ? "is open" : "";
            s.fault = s.open !== false;
        }
        return s;
    }
    /* A movement, leak or other sensor; or a gauge, which is there for its
       figures and is wrong once they are hours old. */
    function sensorStand(d, now, gauge) {
        const T = window.DashTile, s = stand(d, now), sees = T.sees(d), heard = T.zone.lastSeen(d);
        const silent = heard != null && now - heard > T.zone.TRV_STALE_MS, old = gauge && silent;
        return { quiet: s.quiet, gauge, wet: !gauge && !!sees.bad, moves: !gauge && !!sees.moves, there: !gauge && !!sees.there, silent, on: gauge ? null : s.on,
                 fault: s.quiet ? s.quiet.fault : !d.checking && (gauge ? old : s.on === null || (s.on && !!sees.bad)) };
    }
    /* unmeasured: it answers, and has sent no temperature for hours (Heating's
       and Home's own rule, DashTile.zone.unmeasured). */
    function radiatorStand(d, now) {
        const T = window.DashTile, Z = T.zone, quiet = T.quiet(d, now), dead = !!Z.notLive(d), old = !quiet && !dead && Z.stale(d, now);
        return { quiet, on: null, fault: quiet ? quiet.why !== "disabled" : dead || old,
                 unmeasured: !quiet && Z.unmeasured(d, now) };
    }
    /* A fire is on when its plug was measured on (Broadlink RF's measuredState).
       One known only by what was last sent to it is never called on or off. */
    function fireOn(d, openLoop, now) {
        const said = String((d.states || {}).measuredState || "").trim().toLowerCase();
        if (window.DashTile.quiet(d, now)) return null;
        if (said) return said === "on" ? true : said === "off" ? false : null;
        return openLoop.has(Number(d.id)) ? null : window.DashTile.state(d.onState);
    }
    /* When it was switched from here, for the row's own "since": the last thing
       sent, and when. The row leaves it out where the fire stands otherwise. */
    function fireSince(d, now) {
        const s = d.states || {}, sent = String(s.lastCommand || "").toLowerCase(), at = s.lastSentAt ? window.DashUI.serverTime(s.lastSentAt, now) : NaN;
        const way = /(^|[^a-z])on([^a-z]|$)/.test(sent) ? "on" : /(^|[^a-z])off([^a-z]|$)/.test(sent) ? "off" : "";
        return way && way === String(s.measuredState || "").toLowerCase() && isFinite(at) && at <= now + 60000
            ? { on: way === "on", at: window.DashTile.words.since(at, now) } : null;
    }

    /* The row of a washing machine or a fridge (DashTile.appliance has the rule). */
    const CYCLE = { running: "Running", doorready: "Door open", idle: "Idle" };
    const COMPRESSOR = { running: "Compressor running", resting: "Compressor resting" };
    function appliance(spec, byId, now) {
        const T = window.DashTile, { d, plug, its, name, quiet, plugQuiet, meter, checking, health, trouble, stopped, running, byDesign, fault, later } = T.appliance(spec, byId, now);
        const s = (its || {}).states || {}, live = !quiet && !checking, cycle = live ? String(s.cycleState || "").toLowerCase() : "";
        const w = live && plug && !plugQuiet ? T.watts(plug) : null, plugOn = live && plug ? T.state(plug.onState) : null;
        const words = quiet ? (byDesign ? offWords(quiet, now) : quiet.words) : checking ? "Checking" : stopped && !trouble ? "Off. It must stay on." : health ? String(s.status || health) : cycle ? CYCLE[cycle] || cap(cycle)
                    : plugOn === null ? "No reading" : plugOn ? "On" : "Off";
        const more = [health && !meter && COMPRESSOR[s.runState], w != null && "using " + T.words.watts(w)].filter(Boolean).join(", ");
        return { draw: "line", d, key: d && "line:" + d.id, name, quiet, checking, trouble, must: stopped && !trouble, running, byDesign, known: live && (!!cycle || !!health || plugOn !== null),
                 on: !trouble && (health ? s.runState === "running" : cycle ? running : plugOn === true),
                 words: words + (!more ? "" : health ? ". " + cap(more) : ", " + more),
                 also: [health ? String(s.healthText || "") : "", lastCycle(s)].filter(Boolean).join(" "),
                 icon: T.keepsCold(name) ? "thermo" : /wash|dry|laundry/i.test(name) ? "laundry" : "plug", fault, later };
    }
    /* "Last cycle: 57 min, peak 1,854 W, 0.75 kWh, 11p", also while the plug is
       silent. The cost's own words are made from the unrounded figure, so they
       win where the two agree; a dash there means not known. */
    function lastCycle(s) {
        const min = number(s.lastCycleMinutes), peak = number(s.lastCyclePeakWatts), kwh = number(s.lastCycleEnergyKwh);
        const said = String(s["lastCycleCostGbp.ui"] || "").trim(), pounds = /^\u00a3\d+(\.\d+)?$/.test(said) ? Number(said.slice(1)) : NaN;
        let cost = said === "\u2014" ? NaN : parseFloat(s.lastCycleCostGbp);
        if (Math.abs(pounds - cost) <= 0.0051) cost = pounds;
        const pence = Math.round(cost * 100);
        const parts = [min > 0 && min.toFixed(0) + " min", peak > 0 && "peak " + Math.round(peak).toLocaleString("en-GB") + " W", kwh > 0 && kwh.toFixed(2) + " kWh",
                       pence > 0 && (pence < 100 ? pence + "p" : "\u00a3" + (pence / 100).toFixed(2))].filter(Boolean);
        return parts.length ? "Last cycle: " + parts.join(", ") + "." : "";
    }
    /* An air purifier, read only: its own page has its switches. */
    function purifier(d, room, now) {
        const v = window.LevoitView.view(d, now), quiet = v.online ? null : { why: v.error ? "error" : "not answering", words: v.why || window.LevoitView.offWords(v.error), fault: !v.why };
        const mode = !v.on ? "Off" : v.mode === "manual" && v.fan > 0 ? "On, speed " + v.fan : "On" + (/^(unknown|manual|)$/.test(v.mode) ? "" : ", " + v.mode);
        return { draw: "line", d, key: "line:" + d.id, name: label(d.name, room), icon: "purifier", quiet, on: v.online && v.on, fault: !!quiet && quiet.fault, words: quiet ? quiet.words : mode,
                 also: quiet || v.band === "unknown" ? "" : "The air is " + v.bandWords.toLowerCase() + ".", end: quiet || v.pm25 == null ? "" : "PM2.5 " + v.pm25 };
    }

    /* ── one room ──────────────────────────────────────────────────── */
    /* Everything in it, each thing once, in the group it belongs to. A device
       switched off in Indigo has no row (F-123).
       opts: {now, notRoomTemp, setup}: setup is Night check's choice of windows
       and doors; without one every window and door counts. */
    function read(name, given, devices, opts) {
        const T = window.DashTile, plan = window.FloorPlanView, o = opts || {}, now = o.now || Date.now();
        const byId = {}, taken = new Set(), def = Object.assign({}, given), notRoom = new Set((o.notRoomTemp || []).map(Number));
        (devices || []).forEach(d => { if (d) byId[d.id] = d; });
        LISTS.forEach(k => { if (!Array.isArray(def[k])) def[k] = []; });
        const counted = o.setup ? new Set(window.NightCheckView.pick(devices, o.setup).openings.map(d => Number(d.id))) : null;
        const openLoop = new Set(def.openLoop.map(Number)), main = new Set(def.mainLight.map(Number));
        const there = key => def[key].map(id => byId[Number(id)]).filter(d => d && d.enabled !== false);
        const take = (key, fits) => there(key).filter(d => !taken.has(d.id) && (!fits || fits(d)) && taken.add(d.id));
        const each = (list, draw, kind, more, plugged) => list.map(d => {
            const s = stand(d, now);
            return Object.assign({ draw, d, name: label(d.name, name, kind), byDesign: !!plugged && withMachine(s, d.name) }, s, more && more(d));
        });

        // A lock is a lock, whichever list it is in.
        const locks = each(["lights", "switches", "plugs", "windows", "motion", "sensors"].reduce((l, k) => l.concat(take(k, T.isLock)), []), "lock", "thing", d => lockStand(d, now));
        // A radio fire is among the room's lights: the button for the lights goes to it too, and it is drawn as a fire.
        const forAll = there("lights").filter(d => !T.isLock(d) && !main.has(Number(d.id)));
        const burns = d => T.isFire(d.name) && (String((d.states || {}).measuredState || "").trim() !== "" || openLoop.has(Number(d.id)));
        const fires = each(take("fire").concat(take("lights", burns)), "row", "fire", d => ({ icon: "flame", on: fireOn(d, openLoop, now), since: fireSince(d, now) }));
        // A lamp known only by what was last sent to it decides nothing: no page says that it is on, nor that it does not answer.
        const sent = d => openLoop.has(Number(d.id)) && !/^(on|off)$/i.test(String((d.states || {}).measuredState || "").trim());
        const lamps = each(take("lights"), "lamp", "thing", d => Object.assign({ fan: plan.isFan(d), icon: plan.isFan(d) ? "fan" : "bulb" }, sent(d) ? { on: null, sent: true } : {}));
        const heat = each(take("radiators"), "radiator", "radiator", d => Object.assign(radiatorStand(d, now), { notRoom: notRoom.has(Number(d.id)) }));
        const doors = def.doors.filter(Boolean).map(cfg => {
            [cfg.deviceId, cfg.statusContactId].forEach(id => { if (byId[Number(id)]) taken.add(byId[Number(id)].id); });
            const s = doorStand(cfg, byId, now);
            return Object.assign({ draw: "door", cfg, name: String(cfg.label || (s.d && s.d.name) || "Door") }, s);
        });
        const isOpening = d => plan.sensorKind(d) === "open";
        const openings = each(take("windows").concat(take("motion", isOpening), take("sensors", d => isOpening(d) && !T.forFigures(d))), "opening", "sensor", d => openingStand(d, now, counted));
        // idle: its plug is on, and it is not at work: a TV on standby, a speaker beside one. A plug among the
        // others that is called a TV and says what it draws is the room's TV: its power tells whether anybody is watching.
        const isSet = d => T.isTv(d.name) && T.watts(d) != null, atWork = T.playing(there("tv").concat(there("plugs").filter(isSet)), now);
        const set = d => Object.assign({ idle: !atWork.includes(d) }, T.makesSound(d.name) ? { sound: true } : { sound: false, icon: "film" });
        const tv = each(take("tv"), "row", "thing", set, true).concat(each(take("plugs", isSet), "row", "plug", set, true));
        const machines = def.appliances.filter(a => a && (a.monitorId || a.cycleId)).map(a => appliance(a, byId, now));
        const plugs = each(take("plugs"), "row", "plug", null, true), switches = each(take("switches"), "row", "thing", () => ({ other: true }), true);
        const sensors = each(take("motion"), "sensor", "sensor", d => sensorStand(d, now, T.gauge(d))).concat(each(take("sensors"), "sensor", "sensor", d => sensorStand(d, now, T.forFigures(d))));
        const hosts = new Set(), cameras = def.cameras.filter(c => c && c.host && !hosts.has(c.host) && hosts.add(c.host)).map(c => ({ draw: "camera", name: c.name || "Camera", host: c.host }));
        const air = window.LevoitView ? window.LevoitView.purifiers(there("extras").filter(d => !taken.has(d.id))).map(d => purifier(d, name, now)) : [];

        const ajar = doors.concat(locks, openings), fans = lamps.filter(x => x.fan).length, groups = [];
        const add = (key, title, items) => { if (items.length) groups.push({ key, title, items: apart(items) }); };
        const both = (a, b, one, other) => (a && b ? one + " and " + other.toLowerCase() : a ? one : other);
        add("lights", both(lamps.length > fans, fans, "Lights", fans === 1 ? "Fan" : "Fans"), lamps);
        add("fire", "Fire", fires);
        add("heating", "Heating", heat);
        add("openings", both(ajar.some(x => x.what === "window"), ajar.some(x => x.what !== "window"), "Windows", "Doors"), ajar);
        add("tv", tv.some(x => !x.sound) ? "TV" + (tv.some(x => x.sound) ? " and sound" : "") : "Sound", tv);
        add("appliances", "Appliances", machines);
        add("plugs", both(plugs.length, switches.length, "Plugs", "Switches"), plugs.concat(switches));
        add("sensors", "Sensors", sensors);
        add("cameras", cameras.length === 1 ? "Camera" : "Cameras", cameras);
        add("air", "Air", air);

        const found = plan.airSources(def, byId, { now, notRoomTemp: o.notRoomTemp || [], room: name }), rt = found.rt, one = !!rt && rt.temp != null;
        // A presence sensor that measures the air, and is not among those counted: silent, or its figure hours old.
        const mute = d => /^(true|on|1)$/i.test(String((d.states || {}).tempAndHumiditySampling)) && "temperature" in d.states;
        return { name, now, byId, def, groups, outside: T.outdoor(name), checking: ajar.some(x => x.checking),
                 forAll: { lights: forAll, tv: tv.map(x => x.d), openLoop: def.openLoop, fire: fires.some(x => forAll.indexOf(x.d) >= 0) },
                 temp: one ? rt.temp : null, humidity: one ? rt.humidity : null, from: one ? plan.roomTempSource(rt) : "",
                 measured: one && /^(sensor|presence)$/.test(rt.from),
                 parts: rt && !one && rt.parts ? rt.parts : null, heating: !!(rt && rt.heating), stale: found.staleSensors || 0, unread: !rt && (found.skipped > 0 || there("motion").some(mute)) };
    }
    /* What a device is called on the page, for its sheet. */
    function nameOf(r, d) {
        const x = r && r.groups.reduce((l, g) => l.concat(g.items), []).find(i => i.d && i.d.id === d.id);
        return x ? x.name : label(d.name, r && r.name);
    }
    /* Two things of a group that would read the same have their whole names. */
    function apart(items) {
        const times = {}, key = x => x.name.toLowerCase();
        items.forEach(x => { times[key(x)] = (times[key(x)] || 0) + 1; });
        return items.map(x => (times[key(x)] > 1 && x.d && !x.cfg && x.draw !== "line" ? Object.assign({}, x, { name: String(x.d.name).trim() }) : x));
    }

    /* ── the two buttons for several things (DashTile.bulk) ────────── */
    /* The one for the lights goes to every light but the room's main one, read
       or not, and to a fire among them; what is known only by the last thing
       sent decides nothing (F-112). A fan among them has its own switch, as on
       Night check: "All on" would start it in winter. What its own setting
       keeps on has none. One light has its own switch, and no more. */
    function lights(r) {
        const all = r.forAll.lights.filter(d => !window.FloorPlanView.isFan(d) && !window.DashTile.lockedOn(d));
        return all.length < 2 ? null : { key: "room:lights", send: all.map(d => d.id), look: all, openLoop: r.forAll.openLoop, icon: "bulb",
                                         off: r.forAll.fire ? "All lamps and fire off" : "All lights off" };
    }
    function sound(r) {
        const all = r.forAll.tv.filter(d => !window.DashTile.lockedOn(d));
        return all.length < 2 ? null : { key: "room:tv", send: all.map(d => d.id), look: all, openLoop: r.forAll.openLoop };
    }

    /* ── the answer ────────────────────────────────────────────────── */
    const itemsOf = (r, key) => (r.groups.find(g => g.key === key) || { items: [] }).items;
    const here = r => (r.outside ? "out here" : "in here");
    const the = name => window.DashTile.words.said(name), isAre = name => window.DashTile.words.isAre(name);
    // "The front door" is unlocked: the door, and not its lock.
    const subject = x => the(x.what === "lock" ? String(x.name).replace(/\s+lock$/i, "") || x.name : x.name);

    /* The sentence at the top: how warm it is, then what is wrong, else what is
       on. The quiet line: what else is wrong, then how the room stands. Neither
       says more than is known. */
    const LINE_LONG = 230;       // a line as long as this leaves out what is on, and where the temperature comes from
    /* short: on a phone, where a temperature that the room's own sensors give
       needs no word of which: the first light stands a line higher for it. One
       that is read at a radiator always says so. */
    function answer(r, was, short) {
        // Once the readings have stopped nothing is said of now, as on Night check and Heating.
        if (was) {
            return { title: "Cannot tell: the readings have stopped.",
                     line: (r.temp == null ? "What is below was read " + was : "It was " + degrees(r.temp) + " " + here(r) + " " + was + ". What is below was read then") + "." };
        }
        const warm = r.temp == null ? "" : degrees(r.temp) + " " + here(r) + ". ", used = {}, news = [];
        const open = r.checking ? [] : itemsOf(r, "openings").filter(x => x.open && x.counts);
        const wet = itemsOf(r, "sensors").filter(x => x.wet && x.on);
        if (wet.length) news.push("Water found.", cap(joinAnd(wet.map(x => the(inFull(x))))) + (wet.length > 1 ? " are" : " is") + " wet.");
        if (r.checking) news.push("Checking the doors and windows.");
        const first = open.length > 0 && !news.length;
        if (open.length) news.push(openWords(r, open, first), whichOpen(r, open));
        const faults = wrongs(r), silent = silentWords(r, faults.some(w => / are not answering\.$/.test(w)));
        news.push(...faults, silent);
        const trouble = !!news[0] && news[0] !== silent;
        const what = trouble ? news.shift() : nowOn(r) || allOff(r) || (warm ? "" : news.shift() || thereIs(r, used));
        const stands = standing(r, used), join = list => list.filter(Boolean).join(" ");
        let line = join(news.concat(stands.how));
        const withOn = trouble ? join(news.concat(nowOn(r), stands.how)) : line;
        if (withOn.length <= LINE_LONG) line = withOn;
        const withWhere = join([line].concat(short && r.measured && line ? [] : stands.where));
        if (!line || withWhere.length <= LINE_LONG) line = withWhere;
        return { title: ((first ? "" : warm) + what).trim(), line: line || (trouble ? allOff(r) : "") };
    }

    /* "A window is open in here and it is 12.4 degrees." Windows are counted and
       a door is named; more than two of them are a number. */
    function openWords(r, open, first) {
        const windows = open.filter(x => x.what === "window"), rest = open.filter(x => x.what !== "window"), odd = rest.filter(x => x.says !== "is open");
        const plain = (windows.length ? [windows.length === 1 ? "a window" : several(windows.length, "window")] : []).concat(rest.filter(x => !odd.includes(x)).map(subject));
        const many = (windows.length ? 1 : 0) + rest.length > 2, placed = many || !rest.length;          // "in here" where nothing is named
        const text = many ? several(open.length, "thing") + (odd.length ? " need seeing to" : " are open")
            : joinAnd((plain.length ? [joinAnd(plain) + (plain.length > 1 || windows.length > 1 ? " are open" : " is open")] : []).concat(odd.map(x => subject(x) + " " + x.says)));
        const temp = !first || r.temp == null ? "" : (/ and /.test(text) ? ", and it is " : " and it is ") + degrees(r.temp) + (placed ? "" : " " + here(r));
        return cap(text) + (placed ? " " + here(r) : "") + temp + ".";
    }
    /* Which, and since when, where that sentence has not said it. */
    function whichOpen(r, open) {
        const at = x => { const ms = x.d && window.DashUI.openFor ? window.DashUI.openFor(x.d.id, r.now) : null; return ms == null ? "" : window.DashTile.words.since(r.now - ms, r.now); };
        const windows = open.filter(x => x.what === "window"), named = !windows.length && open.length < 3;
        if (open.length === 1) {
            const it = named || itemsOf(r, "openings").filter(x => x.what === "window").length === 1, since = at(open[0]);
            return since ? (it ? "It" : cap(subject(open[0]))) + " has been open since " + since + "." : it ? "" : "It is " + subject(open[0]) + ".";
        }
        if (open.some(x => x.says !== "is open")) return named ? "" : cap(joinAnd(open.map(x => subject(x) + " " + x.says))) + ".";
        return named && !open.some(at) ? "" : "Open: " + joinAnd(open.map(x => subject(x) + (at(x) ? " since " + at(x) : ""))) + ".";
    }
    /* What is wrong and is not open or wet, a sentence each, the worst first. It
       counts what the rows below show in red or amber. */
    function wrongs(r) {
        const all = r.groups.reduce((l, g) => l.concat(g.items), []).filter(x => x.fault && !x.open && !(x.wet && x.on));
        const off = all.filter(x => x.must && x.on === false), rest = all.filter(x => off.indexOf(x) < 0), out = [];
        if (off.length) out.push((off.length > 1 ? cap(several(off.length, "thing")) + " are" : cap(the(off[0].name)) + " " + isAre(off[0].name)) + " off and must stay on.");
        if (rest.length && rest.every(x => "counts" in x)) out.push(cannotTell(rest));
        else if (rest.length === 1) out.push(notAnswering(rest[0]));
        else if (rest.length && rest.every(x => x.unmeasured)) out.push(cap(several(rest.length, "radiator")) + " have" + OLD_HEAT);
        else if (rest.length) out.push(cap(several(rest.length, "thing")) + (rest.some(x => x.trouble || x.unmeasured) ? " need a look." : " are not answering."));
        return out;
    }
    /* "The left presence sensor", "the door radiator": a name that does not say
       what it is gets the word for it. */
    const SENSES = /\b(sensor|monitor|detector|meter|gauge|probe|thermometer|station|doorbell|bell|button)s?\b/i, HEATS = /radiator|heat|thermostat|floor|rail/i;
    const inFull = x => (x.draw === "sensor" && !SENSES.test(x.name) ? x.name + " sensor" : x.draw === "radiator" && !HEATS.test(x.name) ? x.name + " radiator" : x.name);
    const OLD_HEAT = " sent no temperature for hours.";
    const notAnswering = x => cap(the(inFull(x))) + (x.trouble ? " needs a look." : x.unmeasured ? (isAre(inFull(x)) === "are" ? " have" : " has") + OLD_HEAT
        : " " + isAre(inFull(x)) + " not answering.");
    function cannotTell(list) {
        const same = list.every(x => x.what === list[0].what), locks = same && list[0].what === "lock";
        const who = list.length < 3 ? joinAnd(list.map(subject)) : several(list.length, same ? list[0].what : "door") + (same ? "" : " and windows");
        return "Cannot tell if " + who + (list.length === 1 ? " is " : " are ") + (locks ? "locked" : "shut") + ".";
    }
    /* What is silent and no fault: a lamp switched off at the wall. A window or
       door nobody can read is said as such. more: others that do not answer have
       just been counted, and these are not among them. */
    function silentWords(r, more) {
        const all = r.groups.reduce((l, g) => l.concat(g.items), []).filter(x => x.quiet && !x.fault && !x.byDesign && x.quiet.why !== "disabled");
        const blind = all.filter(x => "counts" in x), rest = all.filter(x => !("counts" in x)), only = key => rest.every(x => itemsOf(r, key).indexOf(x) >= 0);
        return [blind.length ? cannotTell(blind) : "", !rest.length ? "" : rest.length === 1 ? notAnswering(rest[0]).replace(/\.$/, more ? " either." : ".")
            : cap(several(rest.length, (more ? "more " : "") + (only("lights") ? "light" : "thing"))) + " are not answering."].filter(Boolean).join(" ");
    }

    const isTv = x => !x.sound && window.DashTile.isTv(x.name), isBox = x => !x.sound && !isTv(x);
    /* "Three lights, the fire, the TV and sound are on.", "The washing machine
       is running.", or "" with nothing on: "The lights, TV and sound are off." */
    function nowOn(r) {
        const all = itemsOf(r, "lights"), tv = itemsOf(r, "tv").filter(x => !x.idle), on = [], say = (words, many) => on.push({ words, many }), name = n => say(the(n), isAre(n) === "are");
        // "the light", one of several by its name, "two lights"
        const some = (list, one) => {
            const lit = list.filter(x => x.on);
            if (lit.length === 1 && list.length > 1) name(lit[0].name);
            else if (lit.length) say(lit.length > 1 ? several(lit.length, one) : "the " + one, lit.length > 1);
        };
        some(all.filter(x => !x.fan), "light");
        some(all.filter(x => x.fan), "fan");
        some(itemsOf(r, "fire"), "fire");
        some(tv.filter(isTv), "TV");
        tv.filter(x => isBox(x) && x.on).forEach(x => name(x.name));
        if (tv.some(x => x.sound && x.on)) say(tv.some(x => !x.sound && x.on) ? "sound" : "the sound");
        itemsOf(r, "plugs").filter(x => x.other && x.on).forEach(x => name(x.name.replace(/\s+switch$/i, "") || x.name));
        const run = itemsOf(r, "appliances").filter(x => x.running).map(x => the(x.name));
        const list = on.map(x => x.words), shown = list.length > 4 ? list.slice(0, 3).concat(several(list.length - 3, "other thing")) : list;
        const parts = [on.length ? joinAnd(shown) + (on.length > 1 || on[0].many ? " are on" : " is on") : "", run.length ? joinAnd(run) + (run.length > 1 ? " are running" : " is running") : ""].filter(Boolean);
        return parts.length ? cap(parts.join(", and ")) + "." : "";
    }
    function allOff(r) {
        const all = itemsOf(r, "lights"), lamps = all.filter(x => !x.fan && !x.sent), tv = itemsOf(r, "tv"), answer = lamps.filter(x => x.on !== null).length, off = [];
        let many = answer > 1;
        const add = (list, one, more) => {
            if (!list.length || list.some(x => x.on === null)) return;
            off.push(list.length > 1 ? more : one);
            many = many || (list.length > 1 && more !== one);
        };
        if (answer) off.push(answer === lamps.length ? (answer === 1 ? "light" : "lights") : answer === 1 ? "light that answers" : "lights that answer");
        add(all.filter(x => x.fan), "fan", "fans");
        // On at the plug and not at work: a TV is on standby then, and of the sound nothing is said.
        const rests = tv.filter(x => x.on && x.idle), asleep = rests.filter(isTv), one = tv.filter(isTv).length === 1;
        add(tv.filter(x => isTv(x) && !rests.includes(x)), "TV", "TVs");
        if (!rests.some(x => x.sound)) add(tv.filter(x => x.sound), "sound", "sound");
        if (!off.length) add(itemsOf(r, "fire"), "fire", "fires");
        const standby = !asleep.length ? "" : (one ? "the TV" : joinAnd(asleep.map(x => the(x.name)))) + (asleep.length > 1 ? " are" : " is") + " on standby.";
        if (off.length) return "The " + joinAnd(off) + (many || off.length > 1 ? " are off" : " is off") + (standby ? ", and " + standby : ".");
        if (standby) return cap(standby);
        const boxes = tv.filter(isBox);
        if (boxes.length && boxes.every(x => x.on === false)) return cap(joinAnd(boxes.map(x => the(x.name)))) + (boxes.length > 1 ? " are off." : " " + isAre(boxes[0].name) + " off.");
        const machines = itemsOf(r, "appliances");
        return machines.length && machines.every(x => x.known) ? "Nothing is running." : "";
    }
    /* What can say whether somebody is there. One not heard from for hours cannot,
       but for one that says yes: nothing has changed for somebody asleep. */
    const watching = r => itemsOf(r, "sensors").filter(x => x.moves && (!x.silent || x.on));
    /* A room with no thermometer and nothing to switch says what it has. used:
       what the quiet line then leaves out. */
    function thereIs(r, used) {
        const shut = shutThings(r), sees = watching(r), plugs = itemsOf(r, "plugs"), lit = plugs.filter(x => x.on), cameras = itemsOf(r, "cameras").length;
        if (shut.length) { used.shut = true; return cap(joinAnd(shut.map(x => x.who + (x.many ? " are " : " is ") + x.how))) + "."; }
        if (sees.some(x => x.on !== null)) { used.moves = true; return (!byPresence(sees) ? cap(movement(sees)) : sees.some(x => x.on) ? "Somebody is" : "Nobody seen") + " " + here(r) + "."; }
        used.plugs = lit;
        if (lit.length === 1) return cap(the(lit[0].name)) + " " + isAre(lit[0].name) + " on.";
        if (lit.length) return cap(several(lit.length, "plug")) + " are on.";
        if (plugs.length && plugs.every(x => x.on === false)) return plugs.length === 1 ? cap(the(plugs[0].name)) + " " + isAre(plugs[0].name) + " off." : "The plugs are off.";
        if (cameras) return cap(several(cameras, "camera")) + " " + here(r) + ".";
        return "Nothing to report " + here(r) + ".";
    }
    /* A presence sensor says that somebody is there, asleep or not; one that
       sees movement says no more than that. Where a room has both, the one that
       is on speaks, and a presence sensor first. */
    const byPresence = sees => { const up = sees.filter(x => x.on); return (up.length ? up : sees.filter(x => x.on === false)).some(x => x.there); };
    const movement = sees => (sees.some(x => x.on) ? "movement" : sees.some(x => x.on === null) ? "no movement seen" : "no movement");

    /* The windows, doors and locks, where every one that counts is shut and can
       be read: [{who: "both windows", many: true, how: "shut"}]. */
    function shutThings(r) {
        const all = itemsOf(r, "openings"), of = what => all.filter(x => x.what === what && x.open === false), ajar = what => all.some(x => x.what === what && x.open);
        if (r.checking || !all.length || all.some(x => x.counts && x.open !== false && !(x.quiet && x.quiet.why === "disabled") && !(x.cfg && !x.d))) return [];
        const windows = of("window"), doors = of("door"), locks = of("lock"), out = [];
        const kind = (list, one) => (ajar(one) ? "the other " + one + (list.length > 1 ? "s" : "") : list.length === 1 && one === "door" ? subject(list[0]) : every(list.length, one));
        if (windows.length && doors.length && !ajar("window") && !ajar("door")) out.push({ who: "the windows and doors", many: true, how: "shut" });
        else [[windows, "window"], [doors, "door"]].forEach(([list, one]) => { if (list.length) out.push({ who: kind(list, one), many: list.length > 1, how: "shut" }); });
        if (windows.length === 1 && doors.length === 1 && out.length === 1) out[0].who = "the window and door";
        if (locks.length) out.push({ who: locks.length === 1 ? subject(locks[0]) : every(locks.length, "lock"), many: locks.length > 1, how: "locked" });
        return out;
    }
    const withKind = (name, kind) => (new RegExp(kind + "$", "i").test(name) ? name : name + " " + kind);
    /* how: "52% humidity, the heating on, both windows shut and no movement."
       where: "The temperature is the average of three presence sensors." */
    function standing(r, used) {
        const how = [], where = [], bits = [], add = (short, long) => bits.push(r.humidity == null ? long : short), sees = watching(r);
        if (r.humidity != null) bits.push(r.humidity + "% humidity");
        if (r.heating) add("the heating on", "the heating is on");
        if (!used.shut) shutThings(r).forEach(x => add(x.who + " " + x.how, x.who + (x.many ? " are " : " is ") + x.how));
        if (!r.checking) itemsOf(r, "openings").filter(x => x.open && !x.counts).forEach(x => add(subject(x) + " open", subject(x) + " is open"));
        if (sees.some(x => x.on !== null) && !used.moves) {
            const m = movement(sees), on = m === "movement", where = r.outside ? "out here" : "in the room";
            if (byPresence(sees)) add(on ? "somebody " + where : "nobody seen", on ? "somebody is " + where : "nobody is seen");
            else add(on ? "movement now" : m, m === "no movement seen" ? "no movement is seen" : "there is " + m);
        }
        if (bits.length) how.push(cap(joinAnd(bits)) + ".");
        if (r.from) where.push("The temperature is " + r.from + ".");
        if (r.parts) where.push(cap(joinAnd(r.parts.map(p => (p.temp == null ? "no reading" : degrees(p.temp)) + " at " + the(p.valve === false ? withKind(p.name, "thermostat") : withKind(p.name, "radiator"))))) + "." + (r.parts.some(p => p.valve !== false) ? " A valve often reads a degree or so low." : ""));
        // A room with a plug or two and nothing else: what they draw.
        const plugs = how.length ? [] : used.plugs || [], w = plugs.map(x => window.DashTile.watts(x.d));
        if (plugs.length && w.every(x => x != null)) how.push((plugs.length > 1 ? "Together they are using " : "It is using ") + window.DashTile.words.watts(w.reduce((s, x) => s + x, 0)) + ".");
        if (r.unread) how.push("The temperature cannot be read.");
        if (r.stale) how.push(r.stale === 1 ? "A temperature sensor here has not been heard from for over 3 hours, so it is left out."
                                              : "Temperature sensors here have not been heard from for over 3 hours, so they are left out.");
        return { how, where };
    }

    /* ── a long list, and the columns ──────────────────────────────── */
    /* More sensors, windows or doors than this: those that need a look or have
       a button are shown, the rest are one line and folded. Of lights the first
       dozen are shown, by place alone: none may move as it is switched. */
    const FOLD_AT = 6, LIGHTS_AT = 12, FOLDS = { sensors: true, openings: true };
    function fold(g) {
        const whole = { shown: g.items, hidden: [], words: "", of: "" };
        if (g.key === "lights" && g.items.length > LIGHTS_AT + 2) {
            const rest = g.items.slice(LIGHTS_AT), lit = rest.filter(x => x.on), bad = rest.filter(x => x.fault).length, n = numberWord(rest.length);
            return { shown: g.items.slice(0, LIGHTS_AT), hidden: rest, of: n + " more lights",
                     words: cap(n) + " more: " + (lit.length ? numberWord(lit.length) + (lit.length > 1 ? " are on" : " is on") : "none is on") + (bad ? ", and " + numberWord(bad) + (bad > 1 ? " need a look" : " needs a look") : "") + "." };
        }
        if (!FOLDS[g.key] || g.items.length <= FOLD_AT) return whole;
        const low = x => { const b = x.d ? window.DashTile.battery(x.d) : null; return b != null && b <= 20; };
        const shown = g.items.filter(x => x.fault || x.draw === "door" || low(x)), hidden = g.items.filter(x => shown.indexOf(x) < 0), n = hidden.length;
        if (n < 3) return whole;
        const doors = g.key === "openings", up = hidden.filter(x => (doors ? x.open : x.on)), them = shown.length ? "the other " : "";
        const by = up.every(x => x.there) ? "Somebody seen by " : up.some(x => x.there) ? "Somebody or movement seen by " : "Movement at ";
        const seen = up.every(x => x.moves) ? by + numberWord(up.length) + " of " + (them || "the ") + numberWord(n) + ": " : "Set off: ";
        const none = (hidden.some(x => x.there) ? "Nobody seen by " : "No movement at ") + (them || "any of the ");
        return { shown, hidden, of: numberWord(n) + (doors ? " windows and doors" : " sensors"), words: hidden.some(x => x.checking) ? "Checking."
            : up.length ? (doors ? "Open: " : seen) + joinAnd(up.map(x => the(x.name).replace(/^the /, ""))) + "."
            : doors ? cap(them || "all ") + numberWord(n) + " are shut."
            : (hidden.some(x => x.moves) && !hidden.some(x => x.moves && x.silent) ? none : "Nothing to report from " + (them || "these ")) + numberWord(n) + "." };
    }
    /* About how tall a group stands, by what is in it and not by how it is, so
       that nothing changes column while somebody looks. */
    const TALL = { head: 40, gap: 28, row: 60, slider: 44, colours: 56, radiator: 186, camera: 250, folded: 104 };
    function tall(g) {
        if (FOLDS[g.key] && g.items.length > FOLD_AT) return TALL.head + TALL.folded;
        return TALL.head + g.items.reduce((sum, x) => {
            const d = x.d || {}, dims = x.draw === "lamp" && /Dimmer/.test(d["class"] || ""), hues = dims && (d.supportsRGB || d.supportsWhiteTemperature || d.supportsColor);
            return sum + (TALL[x.draw] || TALL.row) + (dims ? TALL.slider : 0) + (hues ? TALL.colours : 0) + (x.draw === "line" ? 20 : 0);
        }, 0);
    }
    /* The group that stands across the page under the columns: two cameras or
       more, whose pictures would be small in a column. "" for none. */
    const across = (groups, n) => (n > 1 && groups.some(g => g.key === "cameras" && g.items.length > 1) ? "cameras" : "");
    /* The others in their order, cut into at most n columns so that the tallest
       is as short as can be: the keys of each column. */
    function columns(all, n) {
        const groups = all.filter(g => g.key !== across(all, n)), high = groups.map(tall), size = (a, b) => high.slice(a, b).reduce((s, x) => s + x, 0) + TALL.gap * Math.max(0, b - a - 1);
        let best = null;
        (function cut(from, left, done) {
            if (left > 1) { for (let to = from; to <= groups.length; to++) cut(to, left - 1, done.concat([[from, to]])); return; }
            const all = done.concat([[from, groups.length]]), sizes = all.map(c => size(c[0], c[1])), top = Math.max(...sizes), spread = sizes.reduce((s, x) => s + x * x, 0);
            if (!best || top < best.top || (top === best.top && spread < best.spread)) best = { top, spread, all };
        })(0, Math.max(1, n), []);
        return best.all.filter(c => c[1] > c[0]).map(c => groups.slice(c[0], c[1]).map(g => g.key));
    }

    /* Under a camera's picture: when it is from, once that is over two minutes
       ago. modified: what the picture's own file says, in ms. */
    function pictureWords(modified, now) {
        return isFinite(modified) && now - modified > 120000 ? "Picture from " + window.DashTile.words.since(modified, now) : "";
    }

    /* ── one device's sheet ────────────────────────────────────────── */
    /* Its plain readings, then what it is: {now: [[name, value]], about, measures}.
       measures: it is a sensor that sends a temperature or a humidity. */
    function details(d, now) {
        const T = window.DashTile, U = window.DashUI, s = d.states || {}, cls = String(d["class"] || "").replace("indigo.", ""), rows = [];
        const add = (name, value) => { if (value != null && value !== "") rows.push([name, String(value)]); };
        const figure = (v, unit) => { const n = number(v); return n == null ? "" : n.toLocaleString("en-GB", { maximumFractionDigits: 3 }) + unit; };
        const warm = v => (U.deg(v) == null ? "" : degrees(v)), quiet = T.quiet(d, now), on = T.state(d.onState), sees = T.sees(d);
        const switched = /Relay|Dimmer/.test(cls), door = s.doorState == null ? null : window.DashAction.doorTile(s.doorState, undefined, s.direction);
        const state = d.checking ? "Checking" : door ? (door.key === "unknown" ? "" : door.label.replace(/\u2026$/, "")) : on === null ? ""
            : T.isLock(d) ? cap(window.NightCheckView.readLock(d, now).words) : !/Sensor/.test(cls) ? (on ? "On" : "Off") : sees.opening ? (on ? "Open" : "Shut") : on ? sees.on : sees.off;
        if (quiet) add("Now", quiet.words);
        add(quiet ? "Last said" : "Now", state);
        if (String(d.errorState || "").trim()) add("Error", d.errorState);
        if (/Dimmer/.test(cls)) {
            const mode = String(s.colorMode || "");
            add("Brightness", figure(d.brightness, "%"));
            add("Shows", /temp|white/i.test(mode) ? "White" : /rgb|xy|hs|colou?r/i.test(mode) ? "A colour" : mode);
            add("Colour temperature", figure(s.colorTemp || s.whiteTemperature || null, " K"));
            if (d.redLevel || d.greenLevel || d.blueLevel) add("Red, green, blue", [d.redLevel, d.greenLevel, d.blueLevel].map(v => Math.round(v || 0) + "%").join(", "));
            add("It can show", cap(joinAnd([d.supportsRGB && "colours", d.supportsWhiteTemperature && "warm to cool white"].filter(Boolean))));
        }
        // A door's sensor starts with 0 degrees, 0% and 0 lux, and never measures any of them.
        const air = /Thermostat/.test(cls) ? { h: s.humidity != null ? s.humidity : s.humidityInput1 } : T.air(d) || { h: s.temperature == null ? s.humidity : null };
        if (/Thermostat/.test(cls)) {
            add("Temperature", warm(T.zone.currentTemp(d)));
            add(T.zone.valve(d) ? "Valve set to" : "Set to", T.zone.cools(d) ? T.temp.whole((T.zone.meant(d) || {}).temp) : T.zone.setpoint(d) == null ? "" : T.temp.whole(T.zone.setpoint(d)));
            add("Valve open", figure(s["valve-position"] != null ? s["valve-position"] : s.valvePosition, "%"));
            add("Asks for heat", number(s.heatDemand) != null ? figure(s.heatDemand, "%") : d.hvacHeaterIsOn == null ? "" : d.hvacHeaterIsOn ? "Yes" : "No");
            add("Mode", String(d.hvacMode || "").replace(/^indigo\.kHvacMode\./, ""));
        } else add("Temperature", warm(air.t));
        add("Humidity", figure(air.h, "%"));
        if (number(s.illuminance) || sees.moves) add("Light level", figure(s.illuminance, " lux"));
        if (switched) {
            add("Using", figure(T.watts(d), " W"));
            add("Used today", figure(s.energyKwhToday, " kWh"));
            add("Used this month", figure(s.energyKwhMonth, " kWh"));
            add("Current", figure(s.currentAmps != null ? s.currentAmps : s.current, " A"));
        }
        // A sensor's battery is sent in thousandths of a volt, with no unit: a door's contact once said "2,800 V".
        const b = T.battery(d), volts = number(s.voltage);
        add("Voltage", s["voltage.ui"] || figure(b != null && volts >= 1000 ? volts / 1000 : volts, " V"));
        add("Inside the plug", warm(s.deviceTempC));
        const heard = T.zone.lastSeen(d), changed = U.serverTime(d.lastChanged, now);
        add("Battery", b == null ? "" : b + "%" + (b <= 20 ? ". Change it soon" : ""));
        add("Signal", number(s.linkQuality) == null ? "" : s.linkQuality + " out of 255");
        add("Last heard from", heard ? cap(T.words.ago(now - heard)) : "");
        add("Last changed", isFinite(changed) ? cap(T.words.ago(now - changed)) : "");
        const about = [["Name in Indigo", d.name], ["Model", d.model], ["Kind", cls.replace(/Device$/, "")], ["Plugin", String(d.pluginId || "").replace(/^com\./, "") || "Indigo itself"], ["Device ID", d.id]];
        return { now: rows, measures: !/Thermostat/.test(cls) && rows.some(r => r[0] === "Temperature" || r[0] === "Humidity"), about: about.filter(x => x[1] != null && x[1] !== "").map(x => [x[0], String(x[1])]) };
    }
    /* Everything it says, by name. record is DashUI.recordText's, so that a
       password among its states is never shown. */
    function readings(record) {
        let s;
        try { s = JSON.parse(record).states || {}; } catch (_) { return []; }
        const title = k => cap(k.replace(/[-_]+/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").trim().split(" ").map(w => (/^[A-Z\d]{2,}$/.test(w) ? w : w.toLowerCase())).join(" "));
        const value = (v, ui) => (v == null || v === "" ? "None" : typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "object" ? JSON.stringify(v) : ui ? String(ui) : String(v));
        return Object.keys(s).filter(k => k.indexOf(".") < 0).map(k => [title(k), value(s[k], s[k + ".ui"])]).sort((a, b) => a[0].localeCompare(b[0]));
    }

    /* ── a lamp's colour ───────────────────────────────────────────── */
    const WARMEST = 2200, COOLEST = 6500, STEP = 100, PARTS = ["redLevel", "greenLevel", "blueLevel"];
    /* What the sheet opens at. Nought is a level: a lamp showing pure blue has
       no red, and the sheet once opened magenta for it. */
    function colourOf(d) {
        const s = d.states || {}, level = k => (number(d[k]) != null ? number(d[k]) : number(s[k]) || 0), hex = v => Math.max(0, Math.min(255, Math.round(v * 2.55))).toString(16).padStart(2, "0");
        // To the slider's own step, so that what stands beside it is what Apply sends.
        const kelvin = Math.round((number(s.colorTemp) || number(s.whiteTemperature) || number(d.whiteTemperature) || 3000) / STEP) * STEP;
        return { mode: /temp|white/i.test(String(s.colorMode || "")) || !d.supportsRGB ? "white" : "colour", kelvin: Math.max(WARMEST, Math.min(COOLEST, kelvin)), hex: "#" + PARTS.map(k => hex(level(k))).join("") };
    }
    /* What the sheet sends, in Indigo's levels of 0 to 100. Never a brightness:
       that stays where it is. */
    function levels(c) {
        if (c.mode === "white") return { whiteTemperature: parseInt(c.kelvin, 10) };
        return Object.fromEntries(PARTS.map((k, i) => [k, Math.round(parseInt(c.hex.slice(1 + i * 2, 3 + i * 2), 16) / 2.55)]));
    }

    const API = { names, pick, label, nameOf, read, answer, lights, sound, fold, columns, across, pictureWords, details, readings, colourOf, levels, WARMEST, COOLEST };
    root.RoomView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
