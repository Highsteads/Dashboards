/*
 * Filename:    alerts-view.js
 * Description: What the Alerts page says and what it sends (3.115.0): the
 *              sentence at the top, a rule and a recent alert in words, the
 *              list as it goes back to the plugin, and the rule that the form
 *              makes. And logNews, the one count of what is new in the event
 *              log, which Home uses as well. System health says nothing of
 *              the log's errors, so it has no count to agree with. Pure functions
 *              over what the page has read: no DOM and no question of their
 *              own, and plain words, never HTML, so the page escapes them.
 *
 *              Needs dashboards-ui.js and dashboards-nav.js for a time, and
 *              dashboards-alerts.js for what a rule means. opens() goes by
 *              nightcheck-view.js. logNews needs none.
 *              Driven by tests/test_alerts_view.mjs and tests/test_log_news.mjs.
 * Author:      CliveS & Claude Opus 5.6; Codex GPT-6 (1.1); Claude Opus 5.6 (1.2, 1.3)
 * Date:        01-01-2027
 * Version:     1.3
 */
(function (root) {
    "use strict";

    const WAYS = ["pushover", "email", "browser"];
    const WAY = { pushover: "Pushover", email: "email", browser: "a browser notification" };
    // Two missed hours and ten minutes, as long as the plugin itself waits (scripts_mixin.py) before it calls the check dead.
    const LOG_OLD_S = 7800;
    // What the plugin adds to a rule for a page to read. It does not go back.
    const TOLD = ["target", "now", "targetName", "episode"];

    const capital = t => { t = String(t == null ? "" : t); return t.charAt(0).toUpperCase() + t.slice(1); };
    const stop = t => (/[.!?]$/.test(t) ? t : t + ".");
    const n = (k, one, many) => `${k} ${k === 1 ? one : many || one + "s"}`;
    const and = list => (list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0] || "");
    /* "at 4:42pm", "on Monday at 9:40pm". */
    function atWords(ms, nowMs) {
        const w = root.DashNav.clockWords(ms, nowMs), far = /^(.+) (\S+)$/.exec(w);
        return !w ? "" : far ? `on ${far[1]} at ${far[2]}` : "at " + w;
    }

    /* ── the event log ─────────────────────────────────────────────────── */
    const SETTLED = [["muted", "muted"], ["recovered", "answered"], ["explained", "explained"], ["accepted", "accepted"]];
    /* What is new in the event log, from a reply to logErrors. The hourly check
       (Log_Error_Watch.py) writes the rows and says of each whether somebody
       muted it, the log itself answered or explained it, or it was looked at
       and accepted. None of those is news. Its own two figures leave out the
       first three only, so the rows are counted here, one for each row and not
       its `count`; the figures stand in where there are no rows at all.
         unread   the reply holds no answer: the file could not be read
         never    the check has not run in this house
         stale    it has not run for two hours and ten minutes, by the reply's
                  own clock, so no time zone and no device's clock comes in
         at       when it last ran, in milliseconds, or null                  */
    function logNews(reply, nowMs) {
        const d = reply || {}, feed = d.feed || {}, all = Array.isArray(feed.rows) ? feed.rows.filter(Boolean) : null;
        const kind = r => (SETTLED.find(([k]) => r[k]) || [])[1] || "";
        const rows = (all || []).filter(r => !kind(r)), settled = (all || []).filter(kind).map(r => ({ row: r, word: kind(r), why: r.explained && r.reason ? String(r.reason) : "" }));
        const isError = r => r.level === "error", errors = all ? rows.filter(isError).length : Number(feed.errors) || 0;
        const wrote = typeof feed._writeTs === "number" ? feed._writeTs : null, now = typeof d.now === "number" ? d.now : nowMs / 1000;
        const never = !!d.note;
        return { rows, settled, errors, warnings: all ? rows.length - errors : Number(feed.warnings) || 0, worst: rows.find(isError) || null,
            never, unread: !never && (d.ok === false || !(all || feed.errors != null)), stale: wrote != null && now - wrote > LOG_OLD_S, at: wrote == null ? null : wrote * 1000 };
    }
    /* The sentence over the log's lines: {say, cls, more}. `why`: the last
       question failed, and this is what it said. */
    function logWords(news, why, nowMs) {
        if (news && news.unread) { news = null; why = why || "the hourly check left nothing that could be read"; }
        if (!news) return why ? { say: `The log could not be checked: ${why}.`, cls: "d-bad", more: "" } : { say: "Reading the log.", cls: "", more: "" };
        if (news.never) return { say: "The hourly check of the log has not run in this house.", cls: "", more: "" };
        const count = and([news.errors ? n(news.errors, "error") : "", news.warnings ? n(news.warnings, "warning") : ""].filter(Boolean));
        const said = count ? count + "." : "Nothing new in the log.";
        const when = news.at == null ? "" : atWords(news.at, nowMs);
        if (why) return { say: `The log could not be checked: ${why}.`, cls: "d-bad", more: `Below is what it last said${when ? ", " + when : ""}. ${said}` };
        if (news.stale) return { say: `The log has not been checked since ${when.replace(/^(at|on) /, "")}, so this may be out of date.`, cls: "d-later", more: count ? said : "" };
        return { say: said, cls: news.errors ? "d-bad" : "", more: when ? `Checked ${when}.` : "" };
    }
    /* "Web Server, 14 times, last at 12:32pm." */
    function logRowWords(r, nowMs) {
        const ms = root.DashUI.serverTime(r.last, nowMs), when = isFinite(ms) ? atWords(ms, nowMs) : String(r.last || "");
        return stop([String(r.source || "The server"), r.count > 1 ? r.count + " times" : "", when && (r.count > 1 ? "last " : "") + when].filter(Boolean).join(", "));
    }

    /* ── a rule ────────────────────────────────────────────────────────── */
    const NOT_HERE = r => r.target === "missing", ON = r => r.enabled !== false;
    const nameKey = t => String(t == null ? "" : t).trim().slice(0, 80).trim().toLowerCase();
    const COND = { on: "turns on", off: "turns off", change: "changes", above: "goes above", below: "goes below" };
    /* A lock is on when it is locked, and a window or a door when it is open. The
       rule and what is sent keep on and off: these are the page's words. */
    const SAID = { lock: { on: "is locked", off: "is unlocked" }, opening: { on: "opens", off: "shuts" } };
    const STANDS = { lock: { on: "locked", off: "unlocked" }, opening: { on: "open", off: "shut", closed: "shut" } };
    const stands = (word, kind) => (STANDS[kind] || {})[word.toLowerCase()] || (kind === "opening" || /^(on|off)$/i.test(word) ? word.toLowerCase() : word);
    /* Whether a device is one that opens and shuts, by Night check's rule. A garage
       door with an on and off is one while its on goes with open: a device whose on
       means shut, or that is part way or not known, keeps the plain on and off. */
    function opens(d) {
        const N = root.NightCheckView;
        if (!d || !N) return false;
        if (!N.isGarage(d) || d.onState == null) return N.isGarage(d) || N.isOpening(d);
        const at = String(d.states.doorState).trim().toLowerCase();
        return (at === "open" && d.onState === true) || (at === "closed" && d.onState === false);
    }
    /* "When it turns on, for 10 minutes, only between 10pm and 7am. By Pushover
       and email." A rule with a name of its own names what it watches. `kind` in all of these:
       "lock", "opening" or "", what the device is. */
    function ruleWords(r, kind) {
        const A = root.DashAlerts, limit = r.cond === "above" || r.cond === "below", reading = limit && r.kind === "device" ? A.readingLabel(r.state) : "";
        const who = r.targetName && nameKey(r.targetName) !== nameKey(r.name) ? r.targetName : "";
        let t = "When " + (who ? who + (reading ? "\u2019s " + reading : "") : reading ? "its " + reading : "it") + " " + ((SAID[kind] || {})[r.cond] || COND[r.cond] || r.cond);
        if (limit) t += " " + r.limit;
        if (r.hold > 0) t += ", for " + A.minutesWords(r.hold);
        if (r.hours) t += ", " + A.hoursWords(r.hours);
        const push = [{ "-1": "quiet", 1: "high priority" }[String(r.priority)], !r.sound || r.sound === "vibrate" ? "" : r.sound === "none" ? "no sound" : r.sound === "pushover" ? "its own sound" : r.sound + " sound"].filter(Boolean);
        if (r.pushCamera) push.push("snapshot and live view");
        const ways = WAYS.filter(c => (r.channels || []).includes(c)).map(c => WAY[c] + (c === "pushover" && push.length ? ` (${push.join(", ")})` : ""));
        return t + ". By " + and(ways) + ".";
    }
    /* What a sensor watches for, by its name: "person", "vehicle", "bell", or ""
       for one that says no more than on or off, and for a thing that is switched. */
    function watchesFor(d) {
        const name = String((d && d.name) || "").trim();
        if (!name || /Relay|Dimmer|Thermostat|SpeedControl|Sprinkler/.test(d.class || "")) return "";
        return /\bvehicle\b/i.test(name) ? "vehicle" : /\b(person|people|human)\b/i.test(name) ? "person" : /\bdoorbell( (press(ed)?|button|ring))?$/i.test(name) ? "bell" : "";
    }
    /* On and off, as such a sensor means them. A bell is not pressed nearly
       always, and beside a rule's switch that is on, "off" said nothing true. */
    const SEEN = { person: { on: "Somebody there now", off: "Nobody there now" }, vehicle: { on: "A vehicle there now", off: "No vehicle there now" }, bell: { on: "Pressed now", off: "" } };
    /* The plugin's OFF stands also for a sensor that has sent nothing yet, and nobody may read that as a door that is shut. */
    const blank = (r, d) => r.now === "OFF" && !!d && d.onState == null && !/^(open|closed)$/i.test(String((d.states || {}).doorState || "").trim());
    /* What it watches, now, and what the rule has seen of it. `sees`: what watchesFor says of its device, `d`. */
    function nowWords(r, kind, sees, d) {
        if (NOT_HERE(r)) return r.kind === "variable" ? "Its variable was deleted in Indigo." : "Its device was deleted in Indigo.";
        const seen = root.DashAlerts.episodeText(r), t = r.now == null || (kind === "opening" && blank(r, d)) ? "" : String(r.now).trim(), low = w => stands(w, kind);
        const odd = /^(.*) is not a number$/.exec(t), last = /^not answering, last (.*)$/.exec(t);
        const plain = r.target !== "disabled" && /^(on|off)$/i.test(t) && SEEN[sees];
        const now = plain ? plain[t.toLowerCase()] : r.target === "disabled" ? "Its device is disabled in Indigo" : !t ? "Nothing to read just now" : /^has no /.test(t) ? "It " + t : odd ? `Now ${odd[1]}, which is not a number` : last ? "Not answering, last " + low(last[1]) : "Now " + low(t);
        return [ON(r) ? "" : "Paused.", now && stop(now), seen && stop(capital(seen))].filter(Boolean).join(" ");
    }

    /* ── the sentence at the top ───────────────────────────────────────── */
    /* A way that a running rule uses and that cannot send: [{way, status, rules}]. */
    function cannot(view) {
        const ch = view.channels || {}, on = (view.rules || []).filter(r => ON(r) && !NOT_HERE(r));
        return ["pushover", "email"].map(way => ({ way, status: (ch[way] || {}).status || "", rules: on.filter(r => (r.channels || []).includes(way)).length })).filter(w => w.rules && ch[w.way] && !ch[w.way].ready);
    }
    const STATUS = { "no user key": "It has no user key", "no address": "It has no address to send to" };
    const statusWords = s => stop(STATUS[s] || (/^plugin /.test(s) ? "The Pushover " + s.replace(/^plugin (not|unavail)/, "plugin is $1") : capital(s || "It is not set up")));
    /* {h1, cls, lines, errors}: `errors` new ones in the log, for the link down
       to them. `textOf` an alert's words, as the list has them. `view` the plugin's last answer, `why` the last failure's words. */
    function answer(view, why, news, nowMs, textOf) {
        const errors = news && !news.unread && !news.never ? news.errors : 0;
        const said = (h1, cls, lines) => ({ h1, cls: cls || "", lines: (lines || []).filter(Boolean), errors });
        if (!view) return why ? said("The rules could not be read.", "", [`${capital(why)}. This page asks again every 15 seconds.`]) : said("Reading the rules.");
        const rules = view.rules || [], on = rules.filter(ON), well = on.filter(r => !NOT_HERE(r) && r.target !== "disabled"), gone = rules.filter(NOT_HERE), off = on.filter(r => r.target === "disabled");
        const more = [
            gone.length === 1 ? `1 rule has nothing to watch: its ${gone[0].kind === "variable" ? "variable" : "device"} is gone.` : gone.length ? `${gone.length} rules have nothing to watch: what they watched is gone.` : "",
            off.length === 1 ? "1 rule waits: its device is disabled in Indigo." : off.length ? `${off.length} rules wait: their devices are disabled in Indigo.` : "",
            why || ""];
        if (view.active === false) return said("Alerts are off.", "d-later", ["The rules are kept. Nothing is sent until you turn them on.", more[2]]);
        const bad = cannot(view);
        if (bad.length) return said(`${capital(and(bad.map(b => WAY[b.way])))} cannot send.`, "d-bad", bad.map(b => `${bad.length > 1 ? capital(WAY[b.way]) + ": " : ""}${statusWords(b.status)} ${b.rules === 1 ? "1 rule uses it." : b.rules + " rules use it."}`).concat(more));
        if (!rules.length) return said("No rules yet.", "", ["Add one, and the house tells you when it happens.", more[2]]);
        if (!on.length) return said(rules.length === 1 ? "The one rule is paused." : `All ${rules.length} rules are paused.`, "d-later", more);
        const last = (view.firings || []).filter(f => f && !f.held)[0], paused = rules.length - on.length;
        return said(well.length ? n(well.length, "rule is", "rules are") + " watching." : "No rule is watching.", well.length ? "" : "d-later",
            [(paused ? n(paused, "more is", "more are") + " paused. " : "") + (last ? `The last alert was ${atWords(last.t * 1000, nowMs)}: ${stop(String(textOf ? textOf(last) : last.text))}` : "No alert is on record.")].concat(more));
    }

    /* ── a recent alert ────────────────────────────────────────────────── */
    /* What happened, as the plugin sent it (alerts_mixin.py, judge_device and
       level_text), but that a window or a door opened or shut. A rule with a
       name of its own was sent as that name, and stays so. */
    function firedText(f, kind) {
        const t = String(f.text == null ? "" : f.text), name = String(f.name == null ? "" : f.name);
        if (kind !== "opening" || !name || !t.startsWith(name)) return t;
        const rest = t.slice(name.length), now = /^: (on|off|open|closed)$/i.exec(rest);
        return name + (now ? ": " + stands(now[1], kind) : rest.replace(/^ turned (on|off)\b/, (_, w) => (w === "on" ? " opened" : " shut")).replace(/^ has been (on|off) for /, (_, w) => ` has been ${stands(w, kind)} for `));
    }
    /* "Sent by Pushover and email." "Email failed: no address." A browser is
       only asked to show one, and nobody can say that it did, so it is named
       only where it was the one way. */
    function firingWords(f) {
        const out = [], sent = (f.delivered || []).map(c => WAY[c] || c), ways = f.channels || [];
        if (f.held) out.push(stop(capital(f.held)));
        if (sent.length) out.push(`Sent by ${and(sent)}.`);
        (f.failed || []).forEach(x => out.push(stop(`${capital(WAY[x.channel] || x.channel)} failed: ${x.reason}`)));
        if (f.pending) out.push("Sending.");
        if (!out.length && ways.length && ways.every(c => c === "browser")) out.push("Shown on any dashboard that was open.");
        return out.join(" ");
    }

    /* ── what is sent ──────────────────────────────────────────────────── */
    /* The list as the plugin takes it. Every setting that a rule carries goes
       back with it, one that this page does not know too, or a pause would
       quietly strip its limit or its hours. */
    function forSave(rules) {
        return rules.map(r => {
            const o = { kind: r.kind, id: r.id, cond: r.cond, name: r.name, enabled: ON(r), channels: (r.channels || []).slice() };
            if (r.email) o.email = r.email;
            if (typeof r.own === "boolean") o.own = r.own;
            ["state", "limit", "hold", "priority", "sound"].forEach(k => { if (r[k] !== undefined) o[k] = r[k]; });
            if (r.hours) o.hours = Object.assign({ mode: r.hours.mode, from: r.hours.from, to: r.hours.to }, r.hours);
            Object.keys(r).forEach(k => { if (!(k in o) && !TOLD.includes(k) && !["email", "own", "hours"].includes(k)) o[k] = r[k]; });
            return o;
        });
    }
    /* A number the way the plugin counts it (alerts_mixin.number_of): a finite
       one, or plain number text. */
    function asNumber(v) {
        if (typeof v === "number") return isFinite(v) ? v : null;
        const t = typeof v === "string" ? v.trim() : "";
        return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t) && isFinite(+t) ? +t : null;
    }
    /* The plugin takes a picture and a live link by Pushover from a rule that tells
       at once when a device turns on (alerts_mixin.validate_rules), and from no other. */
    const takesCamera = r => r.kind === "device" && r.cond === "on" && !(r.hold > 0) && !r.hours && (r.channels || []).includes("pushover");
    /* The cameras that a rule can have, [{host, name}] with None first, or null where
       there is nothing to choose. One that has left Dashboards stays while the rule has it. */
    function cameraChoice(r, cameras) {
        const list = (cameras || []).map(c => ({ host: c.host, name: c.name }));
        if (r.pushCamera && !list.some(c => c.host === r.pushCamera)) list.push({ host: r.pushCamera, name: "A camera no longer in Dashboards" });
        return takesCamera(r) && list.length ? [{ host: "", name: "None" }].concat(list) : null;
    }
    /* The rule that the form makes, or what is wrong: {rule} or {error}. f: kind,
       id, cond, name, limit, state, hold, mode, from and until (the hours), priority,
       sound, channels, and to (another address), each as its box has it. */
    function newRule(f, rules, max) {
        const rule = { kind: f.kind, id: f.id, cond: f.cond, name: String(f.name).slice(0, 80), enabled: true }, device = f.kind === "device";
        if (f.cond === "above" || f.cond === "below") {
            const limit = asNumber(f.limit);
            if (limit === null) return { error: "Type the limit as a number." };
            rule.limit = limit;
            if (device) {
                if (!f.state) return { error: "That device has no number reading to watch." };
                rule.state = f.state;
            }
        }
        const hold = parseInt(f.hold, 10) || 0, priority = parseInt(f.priority, 10) || 0;
        if (hold > 0 && f.cond !== "change") rule.hold = hold;
        if (f.mode) {
            if (!/^\d\d:\d\d$/.test(f.from) || !/^\d\d:\d\d$/.test(f.until) || f.from === f.until) return { error: "Choose two different times for the hours." };
            rule.hours = { mode: f.mode, from: f.from, to: f.until };
        }
        if (priority) rule.priority = priority;
        if (f.sound && f.sound !== "vibrate") rule.sound = f.sound;
        const key = root.DashAlerts.ruleKey;
        if (rules.some(r => key(r) === key(rule))) return { error: "There is already a rule for that." };
        if (rules.length >= (max || root.DashAlerts.RULES_MAX)) return { error: "That is the most rules the plugin keeps; remove one first." };
        if (!f.channels.length) return { error: "Tick at least one way to be told." };
        rule.channels = f.channels;
        if (f.pushCamera && takesCamera(rule)) rule.pushCamera = f.pushCamera;
        // The page names a rule after its device, so it is not a name of its own.
        if (device && f.cond !== "change") rule.own = false;
        if (f.to) rule.email = f.to;
        return { rule };
    }

    const API = { WAYS, WAY, SAID, LOG_OLD_S, logNews, logWords, logRowWords, ruleWords, watchesFor, opens, nowWords, firedText, cannot, statusWords, answer, firingWords, forSave, cameraChoice, asNumber, newRule, atWords, capital };
    root.AlertsView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
