/* Filename:    air-card.js
 * Description: The Air page's words and its cards: what the air is like in one
 *              sentence, each purifier with its switch and settings, its
 *              filter and what it costs, and the fine dust over a day or a
 *              week.
 *
 *                AirCard.read(devices, now)      each purifier (LevoitView.view), by name
 *                AirCard.answer(list, opts)      { title, line, tone }; "later" for what can wait
 *                AirCard.controls(box, v, opts)  the switch and the settings, and their presses
 *                AirCard.running(v, opts)        the filter, the watts and the money, as HTML
 *                AirCard.dust(pm, power, now)    the chart: { data, from, to, says }, or null
 *
 *              opts: now     when the readings were last known to be good (ms)
 *                    was     "at 2:10pm" when the house has stopped answering
 *                    look    a guest: every setting is shown and none can be
 *                            pressed, and nothing is said of money
 *                    device  the purifier as Indigo has it (controls)
 *                    cost, plug, open   levoitEnergy's reply, or "working" while
 *                            it is added up; the plug as Indigo has it; whether
 *                            the notes are open (running)
 *                    indigo  the page's IndigoAPI, whose gate (guest, PIN) a press goes through
 *                    then    called after a press, to draw again
 *
 *              What a reading means, how old is too old and when a press is
 *              done are levoit-view.js's. A press is red until the purifier
 *              itself shows it, and after 45 seconds the page says that it has
 *              not. Until then a switch can be put back: a second press on it a
 *              second or more after the first sends the other way, and one
 *              sooner than that is the same press. The switch goes that way too, and not through
 *              DashTile.flip: that gives a device four seconds, and VeSync may
 *              take thirty.
 *
 *              The word for the air is the purifier's own, never one worked out
 *              from the figure, and it is never said of a reading that is old
 *              or of a purifier that is off.
 *
 *              Needs dashboards-ui.js, -icons.js, -action.js, -controls.js,
 *              plugs-view.js, levoit-view.js and timeline-views.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const V = () => root.LevoitView, T = () => root.DashTile, act = () => root.DashAction, words = () => root.DashTile.words;
    const esc = s => root.DashUI.esc(s);
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const joined = parts => parts.filter(Boolean).join(" ");
    const COUNT = ["no", "one", "two", "three", "four", "five", "six"], count = n => COUNT[n] || String(n);
    const listed = (l, last) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " " + last + " " + l[l.length - 1]);
    const LATE = "The purifier has not shown that change yet. VeSync may be slow; it will show when it lands.";
    const KEPT_MS = 5 * 60000;                       // how long that stands, or why a press was refused, if nobody presses again
    const TWICE_MS = 1000;                           // two presses on a switch closer than this are one
    // Each of these settles whether it is on and in which mode, so the newest of them is the one to wait for.
    const RIVALS = ["power", "mode", "fanSpeed"];

    const read = (devices, now) => V().purifiers(devices).map(d => V().view(d, now));

    /* ── the answer ────────────────────────────────────────────────── */
    const known = v => v.band !== "unknown", lives = v => v.online && v.on && known(v);
    const RANK = { Excellent: 1, Good: 2, Moderate: 3, Poor: 4 };
    const modeName = v => (v.modes.find(m => m[0] === v.mode) || ["", cap(v.mode.replace(/_/g, " "))])[1];
    /* Where one of several stands, by its name: "in the landing", or "by Levoit 2".
       Most purifiers are named after their model, and "in the Vital 100S" is no
       place: so only a name that ends in a word for a room is taken for one. */
    const MAKE = /\b(levoit|vesync|core|vital|everest|sprout|air|purifier|cleaner|(?!\d+(?:st|nd|rd|th)\b)[a-z-]*\d+[a-z]+|[a-z]+-?[a-z]*\d\w*)\b/gi;
    const ROOM = /\b(\w*room|kitchen|landing|hall|hallway|lounge|office|study|nursery|suite|attic|loft|garage|cellar|basement|conservatory|library|den|gym|studio|workshop|porch|corridor|snug|parlour|pantry|lobby|annexe?|cabin|flat)( \d+)?$/i;
    function roomOf(v) {
        const left = v.name.replace(MAKE, " ").replace(/\s+/g, " ").trim(), room = ROOM.exec(left);
        return !room ? "" : "in " + (room[2] ? left : words().said(left));
    }
    const place = v => roomOf(v) || "by " + v.name;
    // Its own card says what is left of it. Here it is told once there is something to do.
    const filterWords = v => (v.filterLow ? "The filter has " + v.filter + "% left, so it is time to order a new one." : "");
    function one(v, o) {
        const signIn = v.error === "login refused", F = filterWords(v);
        if (v.disabled) return { title: "The purifier is disabled in Indigo.", line: "", tone: "" };
        if (v.old) return { title: "The purifier has not reported since " + words().since(v.heard, o.now) + ".", line: "The figures below are from then.", tone: "later" };
        if (!v.online) {
            return { title: "The purifier is not answering.", tone: "later",
                     line: joined([V().offWords(v.error) + ".", v.heard ? "It was last heard " + words().at(v.heard, o.now) + "." : "", signIn && !o.look ? "Check the VeSync sign-in in the Levoit plugin\u2019s settings." : ""]) };
        }
        if (v.heard === null) return { title: "Waiting for the purifier\u2019s first reading.", line: "", tone: "" };
        if (!v.on) {
            const poor = known(v) && RANK[v.bandWords] > 3;
            return { title: poor ? "The purifier is off, and the air was poor." : "The purifier is off.", tone: poor ? "later" : "",
                     line: joined([known(v) ? "The last reading before it stopped was " + v.bandWords.toLowerCase() + "." : "", F]) };
        }
        const line = joined([v.pm25 === null ? "" : "Fine dust is " + v.pm25 + ".", running(v), F]);
        if (!known(v)) return { title: "The purifier is on.", line, tone: "" };
        const bad = RANK[v.bandWords] > 2;
        return { title: "The air is " + v.bandWords.toLowerCase() + (bad ? ", and the purifier is clearing it." : "."), line, tone: RANK[v.bandWords] > 3 ? "later" : "" };
    }
    /* "The purifier is on Auto, at speed 2." or "The purifier is running at speed 4.", or "" when neither is known. */
    function running(v) {
        const speed = v.fan > 0 ? "at speed\u00a0" + v.fan : "", mode = /^(unknown|manual|)$/.test(v.mode) ? "" : "on " + modeName(v);
        return !mode && !speed ? "" : "The purifier is " + (mode ? mode + (speed && ", " + speed) : "running " + speed) + ".";
    }
    function answer(list, o) {
        if (!list.length) return { title: "No air purifier found.", tone: "", line: o.look ? "" : "This page shows purifiers added with the Levoit Purifier plugin. Install that plugin, give it your VeSync sign-in, then add a Levoit Air Purifier device in Indigo." };
        if (o.was) return { title: "The house last answered " + o.was + ".", line: "What is below was so then.", tone: "later" };
        if (list.length === 1) return one(list[0], o);
        const live = list.filter(lives).sort((a, b) => RANK[b.bandWords] - RANK[a.bandWords]), rest = list.filter(v => !lives(v)), word = v => v.bandWords.toLowerCase();
        const says = v => (roomOf(v) ? "The purifier " + roomOf(v) : v.name) + (v.disabled ? " is disabled in Indigo." : v.old ? " has not reported since " + words().since(v.heard, o.now) + "." : !v.online ? " is not answering." : !v.on ? " is off." : " has not said how the air is yet.");
        const out = rest.filter(v => !v.disabled && !v.online);
        if (!live.length) {
            const off = rest.every(v => v.online && !v.on);
            return { title: off ? "The purifiers are off." : out.length === list.length ? "The purifiers are not answering." : "No purifier is running.", line: off ? "" : rest.map(says).join(" "), tone: out.length ? "later" : "" };
        }
        const worst = live[0], same = live.filter(v => word(v) === word(worst)), others = live.slice(1);
        const title = live.length > 1 && same.length === live.length ? "The air is " + word(worst) + " at " + (live.length === 2 ? "both" : "all " + count(live.length)) + " purifiers."
            : "The air " + place(worst) + " is " + word(worst) + "." + (!others.length ? "" : " The other " + (others.length === 1 ? "is " : count(others.length) + " are ") + listed([...new Set(others.map(word))], "or") + ".");
        return { title, line: joined(rest.map(says)), tone: RANK[worst.bandWords] > 3 || out.length ? "later" : "" };
    }

    /* ── presses ───────────────────────────────────────────────────── */
    const asked = new Map();                 // "4300:mode" -> { command, value, sentAt }; sentAt is Infinity until the gate has let it through
    const keyOf = (id, command) => id + ":" + command, pageKey = key => "air:" + key;
    /* What a control has to show of a press: red while it is on its way, a line once it is late. */
    const pressOf = (v, command, at) => { const p = asked.get(keyOf(v.id, command)); return { p, how: V().pressStatus(v, p, at) }; };
    const red = (v, command, at) => { const x = pressOf(v, command, at); return x.how === "waiting" ? x.p : null; };

    function heed(v, at) {
        ["power", "mode", "fanSpeed", "autoPreference", "childLock", "display"].forEach(command => {
            const key = keyOf(v.id, command), { p, how } = pressOf(v, command, at);
            if (!p) return;
            if (!V().shows(v, p)) p.from = undefined;            // seen to stand otherwise, so what it shows next is new
            if (how === null) { asked.delete(key); act().forget(pageKey(key)); act().aloud("The purifier has shown it."); }
            else if (how === "late" && !p.told) { p.told = true; act().aloud(LATE); }
            else if (at - p.sentAt > KEPT_MS) asked.delete(key);
        });
    }
    function refused(e) {
        const m = String((e && e.message) || e || "");
        return /cancelled/i.test(m) ? "Not sent: the control PIN is needed." : /Incorrect PIN/.test(m) ? "Incorrect PIN, nothing was sent."
            : /read-only/.test(m) ? "This device has read-only guest access." : V().whyNot(e);
    }
    const onItsWay = p => !!p && Date.now() - p.sentAt < V().CONFIRM_MS;
    async function send(o, id, command, value) {
        const key = keyOf(id, command), busy = asked.get(key), power = command === "power", again = () => { if (o.then) o.then(); };
        // The same press again while the first is still on its way changes nothing: the red button says it is being done.
        if (onItsWay(busy) && String(busy.value) === String(value)) return;
        const mine = { command, value, sentAt: power ? Date.now() : Infinity }, others = (RIVALS.includes(command) ? RIVALS : [command]).map(c => keyOf(id, c));
        // What it reads now may be from before the press that this one takes back, or be old: then a newer reading is waited for.
        if (o.v && (o.v.old || others.some(k => onItsWay(asked.get(k))))) mine.from = o.v.lastUpdate;
        others.forEach(k => { asked.delete(k); act().forget(pageKey(k)); });
        asked.set(key, mine);
        act().aloud("Sent, waiting for the purifier to show it.");
        again();
        try {
            if (power) await (value ? o.indigo.turnOn(id) : o.indigo.turnOff(id));
            else {
                await o.indigo.gateAny([id]);
                mine.sentAt = Date.now();
                await root.DashUI.message("levoitControl", { deviceId: id, command, value: String(value) });
            }
        } catch (e) {
            if (asked.get(key) === mine) asked.delete(key);
            act().note(pageKey(key), "error", refused(e), { row: refused(e), ms: KEPT_MS });
        }
        again();
    }
    function onClick(e) {
        const b = e.target.closest && e.target.closest("[data-air]"), o = this._air;
        if (!b || !o || b.getAttribute("aria-disabled") === "true") return;
        const command = b.dataset.air, id = Number(b.dataset.of);
        if (b.getAttribute("role") !== "switch") return void send(o, id, command, b.dataset.want);
        // A switch goes the other way from where it stands, which is where it was last put. A double tap is one press.
        const p = asked.get(keyOf(id, command)), on = b.getAttribute("aria-checked") !== "true";
        if (onItsWay(p) && Date.now() - p.sentAt < TWICE_MS) return;
        send(o, id, command, command === "power" ? on : on ? "on" : "off");
    }

    /* ── the purifier ──────────────────────────────────────────────── */
    const p = (cls, text) => (text ? `<p${cls ? ` class="${cls}"` : ""}>${esc(text)}</p>` : "");
    const NOTE = '<span class="d-s d-note"></span>', WAIT = "Sent, waiting";
    const part = (v, command, inner) => `<div class="a-part" data-dsh-act-key="${pageKey(keyOf(v.id, command))}">${inner}</div>`;
    const late = (v, command, at) => (pressOf(v, command, at).how === "late" ? p("d-s a-late", LATE) : "");
    function flick(v, command, name, on, at) {
        const x = red(v, command, at);
        return `<button type="button" class="d-sw${x ? " d-waiting" : v.old ? " a-was" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" data-air="${command}" data-of="${v.id}" data-id="${v.id}:${command}"`
            + (x ? ' aria-busy="true"' : "") + (v.reached ? "" : ' aria-disabled="true"') + "><i></i></button>";
    }
    /* One setting of several: the present one is blue, the one asked for is red, and the others can still be pressed. */
    function choice(v, command, name, options, chosen, under, at) {
        if (!options.length) return "";
        const x = red(v, command, at), size = options.length === 4 ? 2 : options.length > 4 ? 3 : 4, groups = [];
        const button = ([key, label]) => {
            const wait = x && String(x.value) === String(key);
            return `<button type="button"${wait ? ' class="d-waiting"' : ""} data-air="${command}" data-of="${v.id}" data-want="${esc(key)}" data-id="${v.id}:${command}:${esc(key)}"`
                + (command === "fanSpeed" ? ` aria-label="Fan speed ${esc(label)}"` : "") + ` aria-pressed="${!x && v.online && String(chosen) === String(key)}"` + (wait ? ' aria-busy="true"' : "")
                + (v.reached ? "" : ' aria-disabled="true"') + `>${esc(label)}</button>`;
        };
        for (let i = 0; i < options.length; i += size) groups.push(`<span>${options.slice(i, i + size).map(button).join("")}</span>`);
        return part(v, command, `<h3 class="d-s d-dim">${name}</h3><div class="d-choice c-modes" role="group" aria-label="${name}">${groups.join("")}</div>`
            + (x ? p("d-s d-wait-word", WAIT) : p("d-s d-dim", under)) + late(v, command, at) + NOTE);
    }
    const setting = (name, says) => (says ? `<div class="d-kv"><span>${name}</span><span>${esc(says)}</span></div>` : "");
    function toggle(v, command, name, on, at) {
        const x = red(v, command, at);
        return part(v, command, `<div class="a-row"><span class="d-txt"><span>${name}</span>${x ? `<span class="d-s d-wait-word">${WAIT}</span>` : ""}</span>${flick(v, command, name, x ? x.value === "on" : on, at)}</div>${late(v, command, at)}${NOTE}`);
    }
    function settings(v, at) {
        const mode = v.modes.length ? choice(v, "mode", "Mode", v.modes, v.on ? v.mode : "", v.on || !v.online ? "" : "Choosing one switches it on.", at) : "";
        const fan = choice(v, "fanSpeed", "Fan speed", v.fanLevels.map(n => [n, String(n)]), v.on && v.mode === "manual" ? v.fan : "",
            v.on && v.online && v.mode !== "manual" ? (v.fan ? `Running at speed ${v.fan} of ${v.fanMax}. ` : "") + "Choosing a speed switches to manual." : "", at);
        const auto = v.on && v.mode === "auto" ? choice(v, "autoPreference", "How it runs in Auto", v.autoPrefs, v.autoPref, "", at) : "";
        return mode + fan + auto + toggle(v, "childLock", "Child lock", v.childLock, at) + toggle(v, "display", "Display light", v.display, at);
    }
    /* A guest sees how it is set. */
    function shown(v) {
        const pref = (v.autoPrefs.find(a => a[0] === v.autoPref) || [])[1];
        return `<div>${setting("Mode", !v.on || v.mode === "unknown" ? "" : modeName(v))}${setting("Fan speed", v.on && v.fan ? `${v.fan} of ${v.fanMax}` : "")}${setting("How it runs in Auto", v.on && v.mode === "auto" ? pref : "")}`
            + setting("Child lock", v.childLock ? "On" : "Off") + setting("Display light", v.display ? "On" : "Off") + "</div>" + p("d-s d-dim", "You can look, but not change it.");
    }
    function stateLine(v, o, stays) {
        const ago = V().updatedWords(v.lastUpdate, Date.now());
        if (v.why && !v.disabled) return v.why;                                // "Last heard 5 hours ago"
        if (!v.online) return (v.why || V().offWords(v.error)) + (ago ? ", last heard " + ago : "");
        return (v.on ? "On" : "Off") + (stays ? (v.on ? ". It must stay on" : ". It must stay on.") : "") + (ago ? (stays && !v.on ? " Read " : ". Read ") + ago : ". Waiting for its first reading");
    }
    function controls(box, v, o) {
        const at = Date.now();
        if (!box._air) box.addEventListener("click", onClick);
        box._air = Object.assign({}, o, { v });
        heed(v, at);
        const x = red(v, "power", at), stays = !!o.device && (T().mustStayOn(o.device) || T().lockedOn(o.device)), now = v.on && v.online;
        const state = x ? `<span class="d-s d-wait-word">${WAIT}</span>` : `<span class="d-s ${v.online && !(stays && !v.on) || v.disabled ? "d-dim" : "a-late"}">${esc(stateLine(v, o, stays))}</span>`;
        // The switch shows where it was put, and the line by it says that it is waiting.
        const head = part(v, "power", `<div class="a-row a-head${now ? " d-on" : ""}"><span class="d-ico">${root.DashIcons.svg("purifier", 20)}</span><span class="d-txt"><span class="d-b">${esc(v.name)}</span>${state}</span>`
            + (o.look || stays ? "" : flick(v, "power", v.name, x ? x.value : v.on, at)) + "</div>" + late(v, "power", at) + NOTE);
        // A reading from before it stopped, or from before it was last heard, is grey.
        const dust = `<div><p class="a-fig"><span class="d-fig${now ? "" : " d-dim"}">${v.pm25 === null ? "No reading" : v.pm25}</span><span class="d-big${now ? "" : " d-dim"}">${esc(v.bandWords)}</span></p>`
            + p("d-s d-dim", "Fine dust (PM2.5), micrograms in a cubic metre") + (v.on || v.pm25 === null ? "" : p("d-s d-dim", "Switched off, so this is the last reading before it stopped.")) + "</div>";
        const drew = root.DashUI.draw(box, head + dust + (o.look ? shown(v) : settings(v, at)));
        act().repaint();
        return drew;
    }

    /* ── the filter, and what it costs ─────────────────────────────── */
    function filter(v) {
        const none = v.filter === null;
        return `<div><div class="d-kv a-first"><span>Filter</span><span>${none ? "Not read yet" : v.filter + "% left"}</span></div>`
            + `<div class="d-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${none ? 0 : v.filter}" aria-label="Filter life"${none ? ' aria-valuetext="not read yet"' : ""} style="--k:var(--${v.filterLow ? "warn" : "text-2"})"><i style="width:${none ? 0 : v.filter}%"></i></div>`
            + (v.filterLow ? p("a-late", "Time to order a new filter.") : "") + "</div>";
    }
    /* Money where there is a price, and the energy beside it. */
    function cost(v, o) {
        const e = o.cost, M = root.PlugsView;
        if (o.look || !e) return "";
        if (e === "working") return p("d-dim", "Working out the cost.");
        if (!e.plug) return "";
        const quiet = !o.plug ? { words: "Not in Indigo" } : T().quiet(o.plug, o.now), w = quiet ? null : T().watts(o.plug), t = e.today || {}, wk = e.week, num = x => x !== null && x !== undefined;
        // A week with a day at no known rate has only part of a price: then the energy stands by itself.
        const worth = (pence, kwh, whole) => joined([num(pence) && whole ? M.money(pence) + (num(kwh) ? "," : "") : "", num(kwh) ? M.kwh(kwh) : ""]) || "Not known";
        const gaps = (wk && wk.missing) || 0, missed = gaps ? gaps + (gaps === 1 ? " day was" : " days were") + " not recorded, so the week is more than this." : "";
        const how = [e.rate ? `Priced at ${e.rate.words}, as the battery it runs from is filled then.` : "No tariff prices are published, so only the energy is shown.",
                     wk && wk.unpriced ? "A day of the week has no known price, so the week has none." : "", missed, `Measured by ${e.plug.name}.`];
        return `<div class="c-kvs">${setting("Using now", quiet ? quiet.words : w === null ? "Not known" : M.watts(w))}${setting("Today", worth(t.pence, t.kwh, true))}${setting(wk && wk.since ? "Since " + esc(wk.since) : "The last 7 days", wk ? worth(wk.pence, wk.kwh, !wk.unpriced) : "Not known")}</div>`
            + `<a class="d-more" href="meter.html?id=${Number(e.plug.id)}">What it uses and costs${root.DashIcons.svg("next", 16)}</a>`
            + `<details class="d-fold" data-fold="${v.id}"${o.open ? " open" : ""}><summary>How this is worked out${root.DashIcons.svg("next", 16)}</summary><div class="c-pad">${how.map(x => p("d-s d-dim", x)).join("")}</div></details>`;
    }
    const runningHtml = (v, o) => filter(v) + cost(v, o);

    /* ── the fine dust over a day or a week ────────────────────────── */
    const truthy = v => v === true || v === 1 || /^(true|on|yes|1)$/i.test(String(v == null ? "" : v).trim());
    /* The stretches in which it was switched off, in seconds, from the record of its switch. */
    function offSpans(res, start, end) {
        const marks = [], out = [];
        if (!res) return out;
        if (res.before && res.before.v != null) marks.push([start, truthy(res.before.v)]);
        (res.points || []).forEach(x => { if (x && x.last != null) marks.push([Math.max(start, Number(x.lastT) || Number(x.t)), truthy(x.last)]); });
        marks.forEach(([t, on], i) => { const to = i + 1 < marks.length ? marks[i + 1][0] : end; if (!on && to > t) out.push([t, to]); });
        return out;
    }
    /* A record is made only when the figure changes, so each value holds until
       the next, and the last one holds to now. */
    function dust(pm, power, now) {
        const end = Number(pm && pm.now) > 0 ? Number(pm.now) : now / 1000, start = end - (Number(pm && pm.hours) || 24) * 3600;
        const S = root.TimelineViews.chartSeries(Object.assign({}, pm, { gaps: ((pm && pm.gaps) || []).concat(offSpans(power, start, end)).sort((a, b) => a[0] - b[0]) }), now / 1000);
        const data = [], put = (at, x) => data.push({ at: data.length ? Math.max(at, data[data.length - 1].at + 1) : at, v: x.avg == null ? null : x.avg, low: x.avg == null ? null : x.min, high: x.avg == null ? null : x.max });
        S.pts.forEach((x, i) => {
            const was = S.pts[i - 1];
            if (x.avg != null && was && was.holds && was.avg != null && x.t - was.t > 60) put(x.t * 1000 - 60000, was);
            put(x.t * 1000, x);
        });
        if (!data.some(x => x.v !== null)) return null;
        return { data: smooth(data, S.start * 1000, S.end * 1000), from: S.start * 1000, to: S.end * 1000, says: dustWords(data, now, S.end - S.start) };
    }
    /* A figure that goes between 1 and 3 all day is a comb when each reading is
       drawn, as alarming as a bad day. So half an hour, or three and a half on
       a week, is one point: its average, its lowest and its highest. */
    const SLOTS = 48;
    function smooth(data, from, to) {
        const size = (to - from) / SLOTS, out = [];
        for (let i = 0; i < SLOTS; i++) {
            const a = from + i * size, b = a + size, x = { at: Math.round(a + size / 2), v: null, low: null, high: null };
            let ms = 0, sum = 0;
            data.forEach((d, k) => {
                const till = Math.min(b, k + 1 < data.length ? data[k + 1].at : to), since = Math.max(a, d.at);
                if (d.v === null || !(till > since)) return;
                ms += till - since; sum += d.v * (till - since);
                x.low = x.low === null ? d.low : Math.min(x.low, d.low); x.high = x.high === null ? d.high : Math.max(x.high, d.high);
            });
            if (ms > 1000) x.v = Math.round(sum / ms * 10) / 10;
            out.push(x.v === null ? { at: x.at, v: null, low: null, high: null } : x);
        }
        return out;
    }
    /* "Mostly between 1 and 3 in the last day. The most was 12, at 6:40pm." A peak
       is told apart when it is far above where the figure is for nineteen parts in
       twenty. The twentieth part may hold other peaks, so it is never said that the
       figure was between those two but for the one.
       It measures nothing while it is off, so a figure that stood for "all of the
       day" stood for the part of it that was measured, and that is said. */
    function dustWords(data, now, seconds) {
        const known = data.map((x, i) => ({ at: x.at, low: x.low, high: x.high, v: x.v, ms: (data[i + 1] || x).at - x.at })).filter(x => x.v !== null && x.high !== null), whole = known.reduce((a, x) => a + x.ms, 0);
        if (!known.length) return "";
        const span = seconds > 2 * 86400 ? "the last week" : "the last day", low = Math.round(Math.min(...known.map(x => x.low))), top = known.reduce((a, x) => (x.high > a.high ? x : a)), high = Math.round(top.high);
        let left = whole * 0.95, usual = high;
        for (const x of known.slice().sort((a, b) => a.high - b.high)) { left -= x.ms; if (left <= 0) { usual = Math.round(x.high); break; } }
        const peak = high >= usual * 2 && high >= usual + 5, to = peak ? usual : high;
        const all = whole < seconds * 900 ? "the time it was measuring in " + span : span;
        return (low === to ? `${low} for ${peak ? "most" : "all"} of ${all}.` : `${peak ? "Mostly between" : "Between"} ${low} and ${to} in ${span}.`) + (peak ? ` The most was ${high}, ${words().at(top.at, now)}.` : "");
    }

    root.AirCard = { read, answer, controls, running: runningHtml, dust, offSpans, place, LATE };
})(typeof window !== "undefined" ? window : globalThis);
