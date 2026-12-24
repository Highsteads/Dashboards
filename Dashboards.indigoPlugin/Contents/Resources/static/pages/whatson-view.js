/* Filename:    whatson-view.js
 * Description: What's on, worked out from the device list and the rooms: which
 *              group each thing stands in, what it is called, what is measured,
 *              and every sentence of the page. Nothing here draws, and nothing
 *              here asks the house anything; active.html does both.
 *
 *              A thing stands in one group only, so whatever is counted is
 *              counted once:
 *                down    must stay on (Settings) and is off
 *                lights  a light that is on
 *                outside a light outside that is on: many of them burn all night
 *                        on purpose, so they are not among the lights left on
 *                silent  does not answer, or gives no reading
 *                using   on, and drawing a watt or more, or as much as
 *                        Settings says that it takes when it runs
 *                always  must stay on, and is on
 *                idle    on, and drawing nothing or less than that, or not measured
 *                off     off
 *                locks   in none of the lists: one line, which leads to Home
 *              Which row stands where can be held (place), so that nothing
 *              moves under a finger. What a row says is never held.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.1
 */
(function (root) {
    "use strict";

    const window = root;
    const GROUPS = ["down", "lights", "outside", "silent", "using", "always", "idle", "off", "locks"];
    const USING_W = 1;                    // less than this is nothing, or almost nothing
    const HOUSE_STALE_MS = 15 * 60000;    // Home's rule for the energy device (home-view.js)
    const NAMED = 4;                      // more lights than this are counted, not named
    const SHORT = 3;                      // a list as short as this is not folded
    const LONG = 14, FIRST = 12;          // a longer one shows its first twelve

    /* ── words ─────────────────────────────────────────────────────── */
    const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const count = n => (n >= 0 && n < NUMBERS.length ? NUMBERS[n] : String(n));
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const many = (n, one, more) => count(n) + " " + (n === 1 ? one : more || one + "s");
    const joinAnd = list => window.NightCheckView.joinAnd(list);
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });   // Lamp 2 before Lamp 10

    /* A name inside a sentence, as every page says it (DashTile.words): "the
       hall lamp", "Alex's lamp". plain: without its "the". */
    const said = name => window.DashTile.words.said(name), isAre = name => window.DashTile.words.isAre(name);
    const plain = name => (/^the\s/i.test(String(name || "").trim()) ? said(name) : said(name).replace(/^the /, ""));

    /* ── the rooms ─────────────────────────────────────────────────── */
    /* Every list of a room that holds devices by their ids (rooms.json). */
    const LISTS = ["lights", "plugs", "tv", "fire", "switches", "extras"];
    const lower = s => String(s || "").toLowerCase();
    const roomOrder = (a, b) => (lower(b) === "living room") - (lower(a) === "living room") || a.localeCompare(b);   // as Home has them

    function roomsOf(json) {
        const all = (json && json.rooms) || {}, order = Object.keys(all).sort(roomOrder);
        const lights = new Set(), inside = new Set(), blind = new Set(), doors = new Set(), of = new Map();
        order.forEach(name => {
            const def = all[name] || {};
            LISTS.forEach(k => (def[k] || []).forEach(id => { if (!of.has(Number(id))) of.set(Number(id), name); }));
            (def.lights || []).forEach(id => lights.add(Number(id)));
            // One that a place outside and a room both list is a light indoors, on every page.
            if (!window.DashTile.outdoor(name)) (def.lights || []).forEach(id => inside.add(Number(id)));
            // A thing whose state is only what was last sent to it is no light that is on.
            (def.openLoop || []).forEach(id => blind.add(Number(id)));
            // A door that a relay works has a button of its own, and one timed press (F-116).
            (def.doors || []).forEach(d => [].concat((d && d.relayIds) || [], (d && d.pulseRelay) || []).forEach(id => doors.add(Number(id))));
        });
        return { order, lights, inside, blind, doors, of };
    }
    /* Its room: the one that lists it, or the one its name begins with. */
    function roomOf(d, R) {
        const n = lower(d.name);
        return R.of.get(Number(d.id)) || R.order.filter(r => n.startsWith(lower(r) + " ")).sort((a, b) => b.length - a.length)[0] || "";
    }

    /* A light is what the rooms call one, as Home counts them. In no room, or
       with no rooms, the plugin's own rule for a room's lights stands
       (_classify_device), and a plug is a plug, whatever it feeds. */
    const LIGHT = /(^|[^a-z])(lights?|lamps?|spots?|spotlights?|bulbs?|led|strips?|chandelier|sconce)([^a-z]|$)/i;
    const PLUG = /(^|[^a-z])(plug|socket)([^a-z]|$)/i;
    /* A fan among a room's lights is not one; a fan's light is (FloorPlanView.isFan,
       which this page does not load: a test holds the two to the same answers). */
    const isFan = n => /\bfans?\b/i.test(n) && !/\b(light|lamp)s?\b/i.test(n);
    function isLight(d, R) {
        const id = Number(d.id), name = String(d.name || "");
        if (isFan(name) || R.blind.has(id)) return false;
        if (R.lights.has(id)) return true;
        if (R.of.has(id) || PLUG.test(name)) return false;
        return /Dimmer/.test(d.class || "") || LIGHT.test(name);
    }

    /* ── what each thing is ────────────────────────────────────────── */
    /* Everything that can be switched (a light, a plug, a fan with speeds), on or
       off, and whatever must stay on.
       Left out: what is disabled in Indigo (it cannot be commanded), what has no
       on and off of its own (asked of the device, never of its name), a door's
       relay, a virtual switch that opens a door or a gate, which looks like
       any plug here and would open it unasked, and a geofence: that is somebody
       at home, and a press would tell the house they had gone out. now: when
       the list was read. */
    const OPENER = /\b(door|gate|garage)\b.*\bopener\b/i;
    function read(devices, roomsJson, now) {
        const T = window.DashTile, R = roomsOf(roomsJson), out = [];
        (devices || []).forEach(d => {
            if (!d || d.enabled === false || d.deviceTypeId === "geofenceSwitch" || R.doors.has(Number(d.id)) || OPENER.test(d.name || "")) return;
            const must = T.mustStayOn(d), switches = /Dimmer|Relay|SpeedControl/.test(d.class || "") && d.supportsOnState !== false;
            const lock = switches && T.isLock(d);
            if (!(switches || must) || (d.checking && !lock)) return;
            // The fire's plug is measured, and says whether it is on.
            const s = d.states || {}, seen = lower(s.measuredState), fire = seen === "on" || seen === "off";
            const heat = fire ? parseFloat(s.measuredWatts) : NaN, w = T.watts(d), room = roomOf(d, R), light = !lock && isLight(d, R);
            out.push({ d, id: Number(d.id), name: String(d.name || ""), room, lock, must, locked: T.lockedOn(d), switches, fire,
                       light, outside: light && T.outdoor(room) && !R.inside.has(Number(d.id)), quiet: T.quiet(d, now), on: fire ? seen === "on" : T.state(d.onState),
                       watts: w, size: isFinite(heat) ? heat : w || 0, above: T.runsAbove(d) });
        });
        const all = joined(out);
        shorten(all, R);
        return all;
    }
    /* A thing that names the plug it is on (config.js poweredBy: an air
       purifier's own settings) is one thing with it, not two: its row, its
       switch, and the plug's watts. Only while both are on and the plug says
       what it draws. Otherwise each has a row of its own, as has a plug that
       must stay on, or one that feeds more than one thing; so have two that
       are both lights, which every page counts as two, and a fire whose own
       figure is not its plug's: one of the two is old. */
    const AGREE_W = 5;
    const agree = (t, plug) => { const w = parseFloat((t.d.states || {}).measuredWatts); return !isFinite(w) || Math.abs(w - plug.watts) <= Math.max(AGREE_W, plug.watts / 20); };
    function joined(things) {
        const by = (window.INDIGO_CONFIG || {}).poweredBy || {}, plugs = Object.keys(by).map(id => Number(by[id])), gone = new Set();
        const get = id => things.find(t => t.id === Number(id) && !t.quiet && t.on === true);
        Object.keys(by).forEach(id => {
            const t = get(id), plug = get(by[id]);
            if (!t || !plug || t === plug || plug.must || plug.watts == null || plugs.filter(x => x === plug.id).length > 1 || (t.light && plug.light) || !agree(t, plug)) return;
            t.watts = t.size = plug.watts;
            t.above = t.above || plug.above;
            gone.add(plug);
        });
        return things.filter(t => !gone.has(t));
    }

    /* "Kettle Plug" is said "Kettle". A plug keeps its name where the short one
       is a room's, or another thing's, or would call a plug a lamp, or the
       fire's own plug the fire. The fire is not called by its switch. */
    function shorten(things, R) {
        const taken = new Set(things.map(t => lower(t.name)).concat(R.order.map(lower))), fire = things.some(t => t.fire);
        things.forEach(t => {
            const s = t.fire ? t.name.replace(/\s+On\/Off$/i, "").trim() : window.DashTile.words.plugless(t.name);
            t.short = !s || s === t.name || taken.has(lower(s)) || (!t.light && LIGHT.test(s)) || (fire && !t.fire && /\bfire$/i.test(s)) ? t.name : s;
        });
        const names = things.map(t => lower(t.short));      // two that would read the same keep their whole names
        things.forEach((t, i) => { if (names.indexOf(names[i]) !== names.lastIndexOf(names[i])) t.short = t.name; });
    }
    /* What draws nothing is called by its whole name: the fire's plug is on, and the fire is not. */
    const runs = t => t.size >= (t.above || USING_W);        // DashTile.runs, on the row's own figure
    const called = t => (t.size >= USING_W ? t.short : t.name);
    /* Under its room's own heading: "Ceiling Light", not "Hall Ceiling Light". */
    function inRoom(t) {
        const r = t.room;
        return r && lower(t.short).startsWith(lower(r) + " ") ? cap(t.short.slice(r.length + 1).trim()) || t.short : t.short;
    }

    /* ── where each thing stands ───────────────────────────────────── */
    function groupOf(t) {
        if (t.lock) return "locks";
        if (t.must && !t.quiet && t.on === false) return "down";
        if (t.quiet || (t.on === null && t.switches)) return "silent";
        if (t.must || (t.locked && !t.light && t.size < USING_W)) return "always";
        if (!t.on) return "off";
        return t.light ? (t.outside ? "outside" : "lights") : runs(t) ? "using" : "idle";
    }
    const byDesign = t => !t.light && window.DashTile.withMachine(t.quiet, t.must, t.name);
    const isFault = t => (t.quiet ? t.quiet.fault || t.must : t.on === null && t.switches);
    // The worst first; what is only out of reach can wait.
    const rank = t => (isFault(t) ? (t.quiet && t.quiet.later && !t.must ? 1 : 0) : byDesign(t) ? 3 : 2);

    /* was: what place() gave last time. With hold, whatever stood somewhere
       stands there still, and only what is new finds its place: a row that was
       pressed does not move while somebody is at the page. */
    function place(things, was, hold) {
        const at = (was && was.at) || new Map(), groups = {}, next = new Map();
        GROUPS.forEach(g => { groups[g] = []; });
        things.forEach(t => { const old = hold && at.get(t.id); groups[old ? old.g : groupOf(t)].push(t); });
        // Two that show the same figure keep their order: a tenth of a watt moves nothing.
        const before = (a, b) => { const x = at.get(a.id), y = at.get(b.id); return x && y && x.g === y.g ? x.i - y.i : 0; };
        const bySize = (a, b) => Math.round(b.size) - Math.round(a.size) || before(a, b) || byName(a, b);
        const order = { using: bySize, always: bySize, silent: (a, b) => rank(a) - rank(b) || byName(a, b) };
        GROUPS.forEach(g => {
            const fresh = order[g] || byName;
            groups[g].sort((a, b) => {
                const x = hold && at.get(a.id), y = hold && at.get(b.id);
                return x && y ? x.i - y.i : x ? -1 : y ? 1 : fresh(a, b);
            });
            groups[g].forEach((t, i) => next.set(t.id, { g, i }));
        });
        return Object.assign(groups, { at: next });
    }

    /* Off, by room, in Home's order; whatever is in no room comes last. One
       plain list where there are few, or only one room to name. In order of the
       names as they are shown, which no reading changes. */
    function byRoom(list) {
        const rooms = [...new Set(list.map(t => t.room))].sort((a, b) => !a - !b || roomOrder(a, b));
        const named = (its, name) => its.map(t => ({ t, name: name(t) })).sort(byName);
        if (list.length <= SHORT || rooms.length < 2) return [{ room: "", rows: named(list, t => t.short) }];
        return rooms.map(room => ({ room: room || "Elsewhere", rows: named(list.filter(t => t.room === room), inRoom) }));
    }
    const folds = list => list.length > SHORT;
    /* A list that is long by any measure shows its first twelve. */
    const split = list => (list.length > LONG ? { first: list.slice(0, FIRST), rest: list.slice(FIRST) } : { first: list, rest: [] });

    /* ── what is measured ──────────────────────────────────────────── */
    /* Everything that is on and answers, whichever group it stands in. */
    const isOn = t => !t.lock && !t.quiet && (t.on === true || (t.must && !t.switches && t.on === null));
    const measured = things => things.filter(t => isOn(t) && t.watts != null);
    const sum = list => list.reduce((a, t) => a + (t.watts || 0), 0);
    /* The house's own total, from the energy plugin's device, or null where
       there is none or it cannot be believed (HomeView.energyFreshness; a test
       holds the two to the same answers). */
    function house(devices, id, now) {
        const d = id ? (devices || []).find(x => x && Number(x.id) === Number(id)) : null;
        const w = d ? parseFloat((d.states || {}).homePowerWatts) : NaN;
        if (!isFinite(w) || w < 0 || d.enabled === false || String(d.errorState || "").trim()) return null;
        const at = window.DashUI.serverTime(d.lastChanged);
        return isFinite(at) && now - at > HOUSE_STALE_MS ? null : w;
    }
    const watts = w => window.DashTile.words.watts(w);
    /* What the house uses beyond what is measured here, or null where its own
       figure cannot be believed. A plug tells within seconds that a heater went
       off, and the house's figure still has it in, so for as long as that figure
       is the older one the most that was measured since is taken. The page asks
       at each drawing, with the devices as they were read. */
    function beyond() {
        let seen = [];
        return (things, devices, id, now) => {
            const w = house(devices, id, now), at = w == null ? NaN : window.DashUI.serverTime(devices.find(x => x && Number(x.id) === Number(id)).lastChanged);
            seen = seen.filter(x => x.at >= at).concat({ at: now, w: sum(measured(things)) });
            return w == null ? null : w - Math.max(...seen.map(x => x.w));
        };
    }
    /* A sum that is not exact has two figures at most: "2.4 kW", "600 W". */
    const roughly = w => { const n = Number(w.toPrecision(2)); return n < 1000 ? n + " W" : n / 1000 + " kW"; };
    /* "561 W on the 24 that measure it", "of the house's 1.18 kW" (F-143). The
       two are never set side by side when the part is more than the whole. */
    function drawn(things, houseW) {
        const list = measured(things), w = sum(list), n = list.length;
        if (!n) return null;
        return { w, n, words: (w < USING_W ? "Nothing" : watts(w)) + " on the " + (n === 1 ? "one that measures" : n + " that measure") + " it",
                 house: houseW != null && houseW >= w && w >= USING_W ? "of the house\u2019s " + watts(houseW) : "" };
    }
    /* Said under the list, which holds only some of what was counted. */
    function alsoCounts(groups) {
        const has = [["the lights", groups.lights.concat(groups.outside)], ["what must stay on", groups.always], ["what is on but not running", groups.idle]].filter(x => measured(x[1]).some(t => t.watts >= USING_W));
        return has.length ? "The total also counts " + joinAnd(has.map(x => x[0])) + "." : "";
    }

    /* ── the answer ────────────────────────────────────────────────── */
    // "the hall lamp and porch", but "the night light": there the word is part of the name.
    const NIGHT_LIGHT = /\b(night|fairy|rope|reading|security|flood|emergency)\s+light$/i;
    const lightName = t => plain(NIGHT_LIGHT.test(t.short) ? t.short : t.short.replace(/\s+light$/i, "")) || plain(t.short);
    /* "the hall lamp is", "the hall lights are", and for old readings "was" and "were". */
    const be = (name, at) => (isAre(name) === "are" ? (at ? "were" : "are") : at ? "was" : "is");
    /* title, and line: the quiet line's parts, { t: words, b: in bold }. It is
       worked out from what each thing says now, held or not. at: "at 8:45am"
       once the house has stopped answering, when nothing here is known to be so
       any more; "" while it answers. The lights it counts and names are those
       indoors: the ones outside are said apart. rest: beyond(). */
    function answer(things, at, rest) {
        const all = things.filter(t => !t.lock), lamps = all.filter(t => t.light), lit = lamps.filter(isOn).sort(byName);
        const on = lit.filter(t => !t.outside), out = lit.length - on.length;
        const mute = lamps.filter(t => t.quiet || t.on === null).sort(byName), line = [];
        const are = at ? "were" : "are", is = at ? "was" : "is", then = at ? " " + at : "";
        const silent = mute.length === 1 ? said(mute[0].short) + " " + be(mute[0].short, at) + " not answering" : "";
        if (!all.length) {
            return { title: "There are no lights or switches to show.", line: [{ t: "Whatever Indigo can switch on and off is listed here." }] };
        }
        let title;
        if (!lamps.length) {
            const others = all.filter(isOn);
            title = !others.length ? "Nothing " + is + " on" + then + "."
                : others.length === 1 ? cap(said(called(others[0]))) + " " + be(called(others[0]), at) + " on" + then + "."
                : cap(count(others.length)) + " things " + are + " on" + then + ".";
        } else if (on.length > NAMED) title = cap(count(on.length)) + " lights " + are + " on" + then + ".";
        else if (on.length > 1) title = cap(count(on.length)) + " lights " + are + " on" + then + ": " + joinAnd(on.map(lightName)) + ".";
        else if (on.length) title = cap(said(on[0].short)) + " " + be(on[0].short, at) + " on" + then + ".";
        // "Only" is said when every other light can be read as off.
        else if (out) title = (mute.length ? "" : "Only ") + (out > 1 ? "the outside lights " + are : "an outside light " + is) + " on" + then + ".";
        else if (!mute.length) title = "No lights " + are + " on" + then + ".";
        else if (mute.length === lamps.length) title = (silent ? cap(silent) : window.NightCheckView.noneOf(mute.length, "lights") + " " + is + " answering") + then + ".";
        else title = "No lights " + are + " on" + then + ", but " + (silent || count(mute.length) + " " + are + " not answering") + ".";
        title = cap(title);
        if (at) return { title, line: [{ t: "The house has not answered since. Everything here is as it was then." }] };
        if (on.length && out) line.push({ t: cap(count(out)) + " more " + (out > 1 ? "are" : "is") + " on outside. " });
        if (lit.length && mute.length) line.push({ t: (silent ? cap(silent) : cap(many(mute.length, "other light")) + " are not answering") + ". " });
        return { title, line: line.concat(biggest(all, lamps.length > 0, rest)) };
    }
    /* The biggest of what is measured, which the kettle or the oven may not be:
       when more than that goes to things without a meter, it says how much. */
    function biggest(all, hasLights, rest) {
        const list = measured(all), top = list.slice().sort((a, b) => b.watts - a.watts || byName(a, b))[0], uses = top && top.watts >= USING_W;
        const more = rest >= USING_W && !(uses && rest <= top.watts) ? [{ t: " About " }, { b: roughly(rest) }, { t: " is going to things that do not measure it." }] : [];
        if (uses) return [{ t: "The biggest that is measured is " + said(top.short) + ", at " }, { b: watts(top.watts) }, { t: "." }].concat(more);
        if (all.some(t => t.watts != null)) return [{ t: "Nothing that measures its power is using any." }].concat(more);
        const others = all.filter(t => isOn(t) && !t.light).length;
        if (!hasLights) return [];
        return [{ t: others ? cap(many(others, "other thing")) + (others === 1 ? " is on." : " are on.") : "Nothing else is switched on." }];
    }

    /* ── the words of each group ───────────────────────────────────── */
    function alwaysWords(list) {
        const its = measured(list), m = its.length, n = list.length;
        return cap(many(n, "thing")) + (m ? ", using " + watts(sum(its)) + " now." : n === 1 ? ". It does not measure its power." : ". None of them measures its power.")
            + (m && m < n ? " " + cap(count(m)) + " of them " + (m === 1 ? "measures" : "measure") + " it." : "");
    }
    const usesWords = t => (t.quiet ? "Not answering" : t.on === false ? "Off" : t.watts == null ? "Not measured" : t.watts <= 0 ? "Nothing now" : cap(watts(t.watts)));
    /* As Settings says it; the page puts the way there under it, where one of
       them was chosen there. The others are held on by their own setting. */
    function alwaysNote(list) {
        const n = list.length, own = list.filter(t => !t.must).length;
        if (own === n) return n === 1 ? "It has no switch here: its own setting keeps it on." : "None of them has a switch here: their own settings keep them on.";
        return (n === 1 ? "It has no switch here, so that a stray tap cannot turn it off." : "None of them has a switch here, so that a stray tap cannot turn one off.")
            + (own ? " " + cap(count(own)) + " of them " + (own === 1 ? "is kept on by its own setting." : "are kept on by their own settings.") : "");
    }
    /* The rows as they now stand: one put out a moment ago is not counted. */
    function idleWords(list) {
        const on = list.filter(isOn), flat = on.filter(t => t.watts != null && t.watts < USING_W), blind = on.filter(t => t.watts == null);
        const rests = on.filter(t => t.watts >= USING_W && !runs(t)), r = rests.length;      // below the figure that Settings has for it
        const what = flat.every(t => PLUG.test(t.name)) ? "plug" : "thing", none = flat.some(t => t.watts > 0) ? "nothing, or almost nothing" : "nothing";
        const more = blind.length ? cap(flat.length ? count(blind.length) + " more " : many(blind.length, "thing") + " ")
            + (blind.length === 1 ? "is on and does not measure its power." : "are on and do not measure their power.") : "";
        const head = flat.length ? cap(many(flat.length, what)) + (flat.length === 1 ? " is" : " are") + " switched on and drawing " + none + "." : "";
        const low = r ? cap(many(r, "thing")) + (r === 1 ? " is" : " are") + " on and not running, using " + watts(sum(rests)) + (r === 1 ? "." : " between them.") : "";
        const now = !on.length ? "None of these is on now." : on.length === 1 ? "This one is using power now." : "These are using power now.";
        return { title: list.some(t => t.watts != null) ? "On, not running" : "Also on", words: [low, head, more].filter(Boolean).join(" ") || now };
    }
    function offWords(list) {
        const off = list.filter(t => t.on === false), l = off.filter(t => t.light).length, o = off.length - l;
        if (!off.length) return "None of these is off now.";
        const parts = (l ? [many(l, "light")] : []).concat(o ? [l ? count(o) + " other " + (o === 1 ? "thing" : "things") : many(o, "thing")] : []);
        return cap(joinAnd(parts)) + (off.length === 1 ? " is off." : " are off.");
    }
    function restWords(list) {
        const on = list.filter(isOn), n = on.length;
        return !n ? "The rest are off now." : "The other " + (n === 1 ? "one uses " : count(n) + " use ") + watts(sum(on)) + (n === 1 ? "." : " between them.");
    }

    /* The locks (F-141), for one quiet line at the foot, which leads to Home:
       wrong is said first and in red. Night check's own words. at: as above. */
    const UNREAD = { "not answering": ["is not answering", "was not answering"], "no reading": ["gives no reading", "gave no reading"],
                     error: ["reports an error", "reported an error"], "not heard from": ["has not been heard from", "had not been heard from"] };
    function locks(list, now, at) {
        const right = [], wait = [], wrong = [], is = at ? " was " : " is ", then = (at ? " " + at : "") + ".";
        list.forEach(t => {
            const door = said(t.name.replace(/\s*\block\s*$/i, "") || t.name), its = said(t.name);
            if (t.d.checking) { wait.push(door); return; }
            const r = window.NightCheckView.readLock(t.d, now), un = UNREAD[r.words];
            if (r.key === "locked") right.push(door);
            else if (r.key === "jammed") wrong.push(cap(its) + is + "jammed" + then);
            else if (r.key === "unlocked") wrong.push(cap(door) + (/^did /.test(r.words) ? " " : is) + r.words + then);
            else wrong.push(cap(its) + " " + (un ? un[at ? 1 : 0] : r.words) + then);
        });
        return { wrong, right: (right.length ? [cap(joinAnd(right)) + (right.length > 1 ? (at ? " were" : " are") : at ? " was" : " is") + " locked" + then] : [])
            .concat(wait.length ? ["Checking " + joinAnd(wait) + "."] : []) };
    }

    const API = { read, place, byRoom, folds, split, house, beyond, drawn, alsoCounts, answer, alwaysWords, idleWords, offWords, restWords, locks,
                  roomsOf, roomOf, usesWords, alwaysNote, byDesign, isFault, isOn, sum, groupOf, plain, said, GROUPS, USING_W };
    root.WhatsOnView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
