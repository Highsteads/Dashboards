/* Filename:    charger-card.js
 * Description: The car charger, on a page: what it and the car are doing in one
 *              sentence, its modes, a boost, what has gone in this time and
 *              whether a sale by the house battery holds the car back. One
 *              drawing for two pages: the whole of it on Car charger, and one
 *              card on Now while there is something to do with it.
 *
 *                ChargerCard.answer(devices, opts)     { title, line, tone }: "bad" for a fault, "later" for a silence or an old reading
 *                ChargerCard.draw(box, devices, opts)  true when there is something to show;
 *                                                      else `box` is emptied and hidden
 *                ChargerCard.busy(devices, now)        a car plugged in, or a boost set
 *
 *              opts: now     when the readings were last known to be good (ms)
 *                    was     "9:12am" when they are old: then nothing is said as if it were so now
 *                    whole   every part, for the page of its own
 *                    look    a guest: it is shown, with or without a car, and nothing can be pressed;
 *                            there is no way on to the page of its own, which a guest has not got
 *                    indigo  the page's IndigoAPI, whose gate (guest, PIN) a press goes through
 *                    then    called after a press, to draw again
 *                    began   { id: ms } when this charge began, where that is known
 *                    battery whether the house has a battery that sells
 *                    open    whether the notes are open
 *
 *              What a reading means is DashCalc's (chargerView and the two
 *              functions for the buttons); how a press that failed is said is
 *              dashboards-action.js. A press is red until the charger itself
 *              reports what was asked of it.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const calc = () => root.DashCalc, words = () => root.EnergyWords, act = () => root.DashAction;
    const esc = s => root.DashUI.esc(s);
    const PLUGGED = ["connected", "waiting", "ready", "charging"];
    const COUNT = ["no", "one", "two", "three", "four", "five", "six"];
    const KEPT_MS = 5 * 60000;        // how long "has not confirmed" stands, if nobody presses again

    /* ── words ─────────────────────────────────────────────────────── */
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const count = n => COUNT[n] || String(n);
    const modeName = m => (m === undefined || m === null || m === "" || m === "unknown" ? "" : new Map(calc().CHARGER_MODES).get(m) || `"${m}"`);
    const kw = w => (Math.round(w) < 1000 ? Math.round(w) + " W" : (Math.round(w / 100) / 10).toFixed(1) + " kW");
    const joined = parts => parts.filter(Boolean).join(" ");
    /* A time by the house's clock: "6:05pm", or "6:05pm on 21 Dec" on another day. */
    function clock(ms, now) {
        const a = root.DashUI.serverNow(ms), b = root.DashUI.serverNow(now);
        return words().at(a.min) + (a.ymd === b.ymd ? "" : " on " + words().day(a.ymd, now));
    }

    /* ── one charger and its car ───────────────────────────────────── */
    /* kind: silent, fault, none (no car), odd (a word this page does not know),
       charging, held (for a sale), done, stopped, car (it waits for the car),
       sun (it waits for spare sun), idle. */
    function read(dev, now) {
        const v = calc().chargerView(dev, now), st = (dev && dev.states) || {}, num = calc().num;
        const plug = st.plugState, watts = num(st.chargePowerW), into = num(st.sessionKwh);
        const drawing = (st.chargeState === "charging" || st.chargeState === "boosting") && watts !== 0;
        const kind = !v.live ? "silent" : plug === "fault" ? "fault" : plug === "unplugged" ? "none"
            : !PLUGGED.includes(plug) ? "odd" : drawing ? "charging" : st.guardState === "paused" ? "held"
            : st.chargeState === "complete" ? "done" : v.mode === "stopped" ? "stopped"
            : plug === "waiting" ? "car" : v.mode === "ecoPlus" ? "sun" : "idle";
        return { v, id: v.id, name: v.name, kind, plug, watts, into, plugged: v.live && v.plugged,
                 guard: st.guardState, from: modeName(st.guardPausedFrom), level: num(st.minGreenLevel),
                 timer: v.live && /\d/.test(st.boostTimers || "") ? String(st.boostTimers) : "",
                 heard: String(st.lastReport || ""), refused: (dev || {}).errorState === "login refused",
                 reached: !(dev || {}).errorState && String(st.online).toLowerCase() === "true" };
    }

    /* [as it is, as it was] */
    function sentence(c, now) {
        const rate = c.watts ? " at " + kw(c.watts) : "";
        switch (c.kind) {
            case "none":     return ["No car is plugged in.", "no car was plugged in."];
            case "charging": return [`The car is charging${rate}.`, `the car was charging${rate}.`];
            case "held":     return ["The car waits while the battery sells.", "the car was waiting while the battery sold."];
            case "done":     return ["The car has finished charging.", "the car had finished charging."];
            case "stopped":  return ["The car is plugged in, and charging is stopped.", "the car was plugged in, and charging was stopped."];
            case "car":      return ["The charger is waiting for the car.", "the charger was waiting for the car."];
            case "sun":      return ["The car is plugged in and waits for spare sun.", "the car was plugged in and waiting for spare sun."];
            case "idle":     return ["The car is plugged in and is not charging.", "the car was plugged in and was not charging."];
            case "fault":    return ["The charger reports a fault.", "the charger reported a fault."];
            case "silent":   return [silence(c, now)];
            default:         return !c.plug || c.plug === "unknown"
                ? ["The charger does not say whether a car is plugged in.", "the charger did not say whether a car was plugged in."]
                : [`The charger says "${c.plug}".`, `the charger said "${c.plug}".`];
        }
    }
    /* What a person has to see to is red, and a silence, which most often ends by itself, amber. */
    const toneOf = c => (c.kind === "fault" ? "bad" : c.kind === "silent" ? "later" : "");
    const TONES = { bad: "d-bad", later: "d-later" };
    const silence = (c, now) => (c.heard ? "The charger has not answered since " + since(c, now) + "." : "The charger has not answered yet.");
    const since = (c, now) => words().stamp(c.heard, root.DashUI.serverNow(now).ymd, now);
    const why = c => (c.refused ? "myenergi refuses the login: its API key may have been replaced by a newer one."
        : c.reached ? "" : "It cannot be reached through myenergi.");

    const intoWords = (c, was) => (c.into === null ? "" : c.into < 0.05 ? `Nothing ${was ? "had" : "has"} gone in yet.`
        : `${calc().fmtKwh(c.into)} ${c.kind === "done" ? "went in" : was ? "had gone in" : "has gone in so far"}.`);
    /* Which mode it is set to, and what has gone in. */
    function quiet(c, was) {
        const set = modeName(c.v.mode), boost = c.v.boost;
        if (c.kind === "silent") return joined([why(c), "Its readings are not shown until it answers."]);
        if (c.kind === "fault") return "The myenergi app has the detail.";
        if (c.kind === "none") return c.v.mode === "stopped" ? "Set to Stopped, so a car would not charge." : set ? `Set to ${set}.` : "";
        const first = c.kind === "held" ? `It goes ${c.from ? "back to " + c.from : "on"} a few minutes after the sale ends.`
            : c.kind === "stopped" ? "" : c.kind === "charging" && boost.active ? `A ${boost.kwh ? boost.kwh + " kWh " : ""}boost is running.`
            : set ? `Set to ${set}.` : "";
        return joined([first, c.kind === "odd" && !(c.into >= 0.05) ? "" : intoWords(c, was)]);
    }

    /* The page's own sentence, for one charger or for several. */
    function answer(devices, opts) {
        const o = opts || {}, now = o.now || Date.now();
        const all = calc().chargerDevices(devices).map(d => read(d, now));
        if (!all.length) return { title: "No car charger is set up.", line: "A myenergi Zappi shows here once Indigo reads it through the Zappi plugin.", tone: "" };
        const say = pair => (o.was && pair[1] ? `At ${o.was} ${pair[1]}` : pair[0]), late = o.was ? "later" : "";
        if (all.length === 1) return { title: say(sentence(all[0], now)), line: quiet(all[0], o.was), tone: toneOf(all[0]) || late };
        const at = all.filter(c => c.kind === "charging"), cars = all.filter(c => c.plugged && c.kind !== "fault"), heard = all.filter(c => c.kind !== "silent");
        const total = kw(at.reduce((sum, c) => sum + (c.watts || 0), 0)), n = count(at.length), some = count(cars.length);
        const pair = !heard.length ? ["The chargers do not answer.", "the chargers did not answer."]
            : at.length > 1 ? [`${cap(n)} cars are charging, at ${total} together.`, `${n} cars were charging, at ${total} together.`]
            : at.length ? [`One car is charging at ${total}.`, `one car was charging at ${total}.`]
            : cars.length > 1 ? [`${cap(some)} cars are plugged in, and none is charging.`, `${some} cars were plugged in, and none was charging.`]
            : cars.length ? ["One car is plugged in and is not charging.", "one car was plugged in and was not charging."] : ["No car is plugged in.", "no car was plugged in."];
        const others = all.map(c => (c.kind === "silent" ? `${c.name} has not answered${c.heard ? " since " + since(c, now) : " yet"}.` : c.kind === "fault" ? `${c.name} reports a fault.` : ""));
        return { title: say(pair), line: joined(others), tone: heard.length ? late : "later" };
    }

    const isBusy = c => c.plugged || (c.v.live && c.v.boost.active);
    const busy = (devices, now) => calc().chargerDevices(devices).some(d => isBusy(read(d, now || Date.now())));

    /* ── what stands in the cards ──────────────────────────────────── */
    /* What the chosen mode does. In Eco+ the charger has a level of its own:
       how much of the power must be spare sun before it starts. */
    function meaning(c) {
        if (!c.v.live) return "The buttons work again when the charger answers.";
        if (c.kind === "held") return "Stopped while the battery sells. Choose a mode to charge now all the same.";
        const does = says => (c.v.boost.active ? "After the boost it charges " : "Charges ") + says;
        switch (c.v.mode) {
            case "fast":    return does("at full power, wherever it comes from.");
            case "eco":     return does("all the time: on spare sun, topped up from the grid when there is too little.");
            case "ecoPlus": return does(c.level === null || c.level >= 100 ? "on spare sun only, and waits when there is none."
                : `when at least ${Math.round(c.level)}% of its power is spare sun, and waits when there is less.`);
            case "stopped": return "Does not charge until another mode is chosen.";
            default:        return "";
        }
    }

    /* Whether a sale by the house battery holds the car back, and why. */
    function guard(c) {
        const mode = c.v.mode, sells = "It is selling to the grid";
        switch (c.guard) {
            case "watching":  return "It is not selling to the grid, so the car need not wait for it.";
            case "arming":    return "It has begun to sell to the grid. The car is about to be held back.";
            case "paused":    return sells + ", so the car is held back until the sale ends.";
            case "exporting": return !c.plugged ? sells + ". There is no car to hold back."
                : `${sells}. The car is not held back, because ${mode === "fast" ? "Fast never is" : c.v.boost.active ? "a boost never is"
                    : mode === "stopped" ? "it is stopped already" : "its mode was chosen during the sale"}.`;
            case "unknown":   return "There is no reading of it, so a sale would not hold the car back.";
            case "off":       return "A sale does not hold the car back: that is off, or not set up, in the Zappi plugin.";
            default:          return c.guard ? `The Zappi plugin says "${c.guard}".` : "";
        }
    }
    const RULE = "A car in Eco or Eco+ waits while the battery sells to the grid, so that it never takes energy the tariff is paying for, and goes on when the sale ends.";

    /* When this charge began, from the record of what has gone in: it starts
       again from nothing at each car. points: [{ t (s), min, max }], oldest
       first. null when the record does not reach back that far. */
    function began(points) {
        const list = (points || []).filter(p => p && isFinite(p.t) && isFinite(p.max));
        for (let i = list.length - 1; i > 0; i--) {
            const p = list[i], before = list[i - 1];
            if (!(p.max > 0)) return null;
            if (!(before.max > 0)) return p.t * 1000;
            if (before.max > p.max + 0.05) return (before.min < p.min - 0.05 ? before : p).t * 1000;    // it fell back in the one before, or at its end
            if (p.min < before.max - 0.05) return p.t * 1000;           // it fell back within this stretch
        }
        return null;
    }
    function lasted(ms) {
        const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60), n = (v, unit) => `${v} ${unit}${v === 1 ? "" : "s"}`;
        return !h ? n(m, "minute") : n(h, "hour") + (m % 60 ? " " + n(m % 60, "minute") : "");
    }

    /* ── presses ───────────────────────────────────────────────────── */
    /* What was asked of a charger and not yet shown by it. DashCalc says from
       this which button is red, for how long, and what stands under them. */
    const asked = new Map();                    // "501:mode" -> { mode | action, kwh, sentAt, lost, told }; sentAt is Infinity until the gate has let it through
    const keyOf = (id, what) => id + ":" + what;
    const pageKey = key => "charger:" + key;
    const pending = (id, what) => { const a = asked.get(keyOf(id, what)); return a && !a.lost ? a : null; };

    /* A new reading: what it shows as done is over, and is told once. */
    function heed(c, at) {
        const over = (key, says) => { asked.delete(key); act().forget(pageKey(key)); act().aloud(says); };
        const m = asked.get(keyOf(c.id, "mode")), b = asked.get(keyOf(c.id, "boost")), v = c.v;
        if (m && v.live && v.mode === m.mode) over(keyOf(c.id, "mode"), `Set to ${modeName(m.mode)}.`);
        if (b && v.live && v.boost.known && (b.action === "stop" ? !v.boost.active : v.boost.active && v.boost.kwh === b.kwh)) {
            over(keyOf(c.id, "boost"), b.action === "stop" ? "The boost is stopped." : `A ${b.kwh} kWh boost is set.`);
        }
        ["mode", "boost"].forEach(what => {
            const a = asked.get(keyOf(c.id, what));
            if (a && isFinite(a.sentAt) && Math.abs(at - a.sentAt) > KEPT_MS) asked.delete(keyOf(c.id, what));
        });
    }

    async function press(o, id, what, want) {
        const key = keyOf(id, what), boost = what === "boost";
        const mine = Object.assign({ sentAt: Infinity }, boost ? (want === "stop" ? { action: "stop" } : { action: "start", kwh: Number(want) }) : { mode: want });
        act().forget(pageKey(key));
        asked.set(key, mine);
        const again = () => { if (typeof o.then === "function") o.then(); };
        again();
        try {
            await o.indigo.gateAny([id]);
            mine.sentAt = Date.now();
            const body = boost ? Object.assign({ deviceId: id, action: mine.action }, mine.kwh ? { kwh: mine.kwh } : null) : { deviceId: id, mode: want };
            await root.DashUI.message(boost ? "chargerBoost" : "chargerMode", body, { keepalive: true });
        } catch (e) {
            const answered = e.status || e.sent === false || /PIN|guest/i.test(e.message);
            if (asked.get(key) === mine) {
                if (answered) asked.delete(key); else mine.lost = true;     // no answer came, so it may have been done
                act().note(pageKey(key), "error", act().why(e), { row: e.status === 503 && /not running/.test(e.message)
                    ? "The Zappi plugin is not running, so nothing was sent."
                    : answered ? act().inRow(e) : "No answer from the house, so it may not have been done." });
            }
        }
        again();
    }
    function onClick(e) {
        const b = e.target.closest && e.target.closest("[data-charger]"), o = this._charger;
        if (!b || !o || b.getAttribute("aria-disabled") === "true" || b.getAttribute("aria-pressed") === "true") return;
        // The buttons may have been drawn before the last press: while one waits for the charger, no other goes out.
        const id = Number(b.dataset.of), waits = pending(id, b.dataset.charger);
        if (waits && Date.now() - waits.sentAt < calc().CHARGER_CONFIRM_MS) return;
        press(o, id, b.dataset.charger, b.dataset.want);
    }

    /* ── drawing ───────────────────────────────────────────────────── */
    const p = (cls, text) => (text ? `<p${cls ? ` class="${cls}"` : ""}>${esc(text)}</p>` : "");
    const noDots = t => t.replace(/\u2026$/, "");
    function button(c, what, want, label, cls, b) {
        const off = b.disabled && !b.current && !b.busy;
        return `<button type="button"${cls || b.busy ? ` class="${joined([cls, b.busy && "d-waiting"])}"` : ""} data-charger="${what}" data-of="${esc(c.id)}" data-want="${want}" data-id="${esc(c.id)}:${want}" data-words="${esc(label)}"`
            + (b.current === undefined ? "" : ` aria-pressed="${b.current}"`) + (b.busy ? ' aria-busy="true"' : "") + (off || b.busy ? ' aria-disabled="true"' : "") + `>${esc(label)}</button>`;
    }

    /* The modes, and one line under them: what the chosen one does, or that
       another has been asked for. */
    function modes(c, o, at) {
        const b = calc().chargerModeButtons(c.v, pending(c.id, "mode"), at), late = !b.waiting && b.note;
        if (late) tellOnce(c.id, "mode", late);
        if (o.look) return p("", c.v.live ? meaning(c) : "");       // which mode it is stands over this
        const each = b.buttons.map(x => button(c, "mode", x.mode, x.label, "", Object.assign({}, x, { current: x.current && c.v.live })));
        return `<div class="d-choice c-modes" role="group" aria-label="Mode"><span>${each.slice(0, 2).join("")}</span><span>${each.slice(2).join("")}</span></div>`
            + (b.waiting ? p("d-wait-word", noDots(b.note)) : p("", meaning(c))) + p("d-s d-bad", late) + '<span class="d-s d-note"></span>';
    }
    /* The boost: what is running, the amounts, or the way to stop it. */
    function boost(c, o, at, said) {
        const b = calc().chargerBoostView(c.v, pending(c.id, "boost"), at), failed = /^The charger has not confirmed/.test(b.note) && b.note;
        const timer = c.timer ? p("d-s d-dim", `The charger also boosts by its own timer: ${c.timer}.`) : "";
        if (failed) tellOnce(c.id, "boost", failed);
        const rests = c.v.live && b.note && !failed && !b.waiting ? b.note : "Puts a set amount in at full power, whatever the sun is doing.";
        if (o.look) return b.active ? p("", rests) + timer : "";
        const buttons = b.stop.show ? button(c, "boost", "stop", "Stop the boost", "d-btn", b.stop)
            : b.chips.map(x => button(c, "boost", String(x.kwh), x.label, "d-btn", x)).join("");
        return (b.waiting ? p("d-wait-word", noDots(b.note)) : said && b.active ? "" : p("", rests)) + `<div class="c-amounts" role="group" aria-label="Boost">${buttons}</div>`
            + p("d-s d-bad", failed) + '<span class="d-s d-note"></span>' + timer;
    }
    function tellOnce(id, what, text) {
        const a = asked.get(keyOf(id, what));
        if (a && !a.told) { a.told = true; act().aloud(text); }
    }

    /* What this car has had: only where there is more to say than the sentence has. */
    function thisTime(c, o, now) {
        const from = (o.began || {})[c.id];
        if (!c.plugged || !(c.into >= 0.05)) return "";
        const row = (name, says) => `<div class="d-kv"><span>${name}</span><span>${esc(says)}</span></div>`;
        return `<div class="c-kvs">${row("Into the car", calc().fmtKwh(c.into))}${from ? row("Began", clock(from, now) + (o.was ? "" : `, ${lasted(now - from)} ago`)) : ""}</div>`;
    }
    function battery(c, o, first) {
        const says = guard(c);
        if (!c.v.live || !says || (c.guard === "off" && !o.battery)) return "";
        return p("", o.was ? "" : says) + (c.guard === "off" || !first ? "" : p("d-s d-dim", RULE));
    }
    function notes(list, o) {
        const it = list.length > 1 ? "The chargers are myenergi Zappis. Indigo's Zappi plugin asks myenergi about them" : "The charger is a myenergi Zappi. Indigo's Zappi plugin asks myenergi about it";
        return `<div class="d-card"><details class="d-fold" data-fold="charger"${o.open ? " open" : ""}><summary class="d-pad">About the charger ${root.DashIcons.svg("next", 16)}</summary><div class="d-pad c-pad">`
            + p("", it + " once a minute, and more often while a car is plugged in.")
            + p("", "A button is red until the charger itself shows what was asked of it, which takes a few seconds. After 45 seconds without that, the page says so.")
            + p("", "When the charger has not reported for ten minutes its readings are not shown: an old one is worse than none.") + "</div></details></div>";
    }

    const section = (c, what, title, inner, level) => (inner ? `<section${what ? ` data-dsh-act-key="${pageKey(keyOf(c.id, what))}" data-part="${esc(c.id)}:${what}"` : ""}>`
        + `<header><h${level} class="d-b">${title}</h${level}></header><div class="d-card d-pad c-pad">${inner}</div></section>` : "");

    function whole(list, o, now, at) {
        const several = list.length > 1, level = several ? 3 : 2;
        const each = c => section(c, "mode", "How it charges", modes(c, o, at), level) + section(c, "boost", "Boost", boost(c, o, at), level)
            + section(c, "", "This time", thisTime(c, o, now), level) + section(c, "", "The house battery", battery(c, o, c === list[0] || !list[0].v.live), level);
        return list.map(c => (several ? `<div class="c-one"><h2>${esc(c.name)}</h2>${p(TONES[toneOf(c)], titleOf(c, o, now))}${p("d-dim", quiet(c, o.was))}</div>` : "") + `<div class="c-parts${c.kind === "none" ? " c-quiet" : ""}">${each(c)}</div>`).join("")
            + notes(list, o);
    }
    const titleOf = (c, o, now) => { const s = sentence(c, now); return o.was && s[1] ? `At ${o.was} ${s[1]}` : s[0]; };

    /* Now: each charger with something to do, whole, in one card. */
    function card(c, o, now, at, several) {
        const part = (what, inner) => (inner ? `<div class="c-pad" data-dsh-act-key="${pageKey(keyOf(c.id, what))}" data-part="${esc(c.id)}:${what}">${inner}</div>` : "");
        return `<div class="d-card d-pad c-pad"><div>${several ? p("d-s d-dim", c.name) : ""}${p(joined(["d-b", TONES[toneOf(c)]]), titleOf(c, o, now))}${p("d-dim", quiet(c, o.was))}</div>`
            + part("mode", modes(c, o, at)) + part("boost", boost(c, o, at, true)) + "</div>";
    }

    function draw(box, devices, opts) {
        const o = opts || {}, now = o.now || Date.now(), at = Date.now();
        const all = calc().chargerDevices(devices).map(d => read(d, now)), list = o.whole || o.look ? all : all.filter(isBusy);
        if (!box._charger) box.addEventListener("click", onClick);
        box._charger = o;
        all.forEach(c => heed(c, at));
        const el = root.document.activeElement, spot = el && box.contains(el) && el.closest("[data-part]"), part = spot && spot.getAttribute("data-part");
        const html = !list.length ? "" : o.whole ? whole(list, o, now, at)
            : `<header><h2>Car charger</h2>${o.look ? "" : `<a class="d-more" href="charger.html">More${root.DashIcons.svg("next", 16)}</a>`}</header>` + list.map(c => card(c, o, now, at, list.length > 1)).join("");
        if (root.DashUI.draw(box, html)) box.hidden = !html;
        // The amounts gave way to "Stop the boost", or it to them: the keyboard goes to what stands there now.
        if (part && !box.contains(root.document.activeElement)) {
            const next = box.querySelector(`[data-part="${part}"] button`);
            if (next) next.focus({ preventScroll: true });
        }
        act().repaint();
        return !!list.length;
    }

    root.ChargerCard = { draw, answer, busy, read, meaning, guard, began, lasted, clock };
})(typeof window !== "undefined" ? window : globalThis);
