/* Filename:    wifi-view.js
 * Description: The words and rows of Wi-Fi (wifi.html) and of one access point
 *              (wifi-ap.html), from the UniFi Health plugin's devices. Pure: the
 *              device list goes in, with the time, and plain words come out. No
 *              document, no fetch, no clock of its own, and never HTML: the
 *              pages escape what they draw.
 *
 *                WifiView.read(devices, now)     { state, title, tone, line, note,
 *                    internet, aps, weakest, strong, uses, neighbours, look, technical }
 *                WifiView.point(id, devices, now, seen)  the same for one of them:
 *                    { state, title, tone, line, note, name, clients, bands,
 *                      settings, box, technical, readings, device }
 *                WifiView.answer(r, { now, readAt, err, oldMs })  the head of the
 *                    page: { title, tone, line, note, noteTone }, or null while the
 *                    first answer is on its way
 *
 *              tone is "bad" (something is wrong), "later" (worth a look) or "".
 *              Once the controller, or UniFi Health itself, stops answering, everything UniFi Health has is
 *              a photograph: nothing is then called working, and an access point is
 *              not blamed for the controller's trouble.
 *              A score is amber under 80 and red under 70, as UniFi Health's own
 *              warning has it. Advice (a setting, a slower cable, other people's
 *              networks) is never a fault and never at the head of the page.
 *              Needs, loaded first: dashboards-nav.js, dashboards-ui.js, dashboards-controls.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const SCORE_LOW = 80, SCORE_BAD = 70, DELAY_LOW = 25, DELAY_BAD = 60, CROWDED = 70, MEMORY_FULL = 85, MANY_NEIGHBOURS = 20;
    const SILENT_MS = 135 * 60000;        // two of UniFi Health's longest waits, an hour each, and a margin

    const cap = t => { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); };
    const lower = t => { t = String(t || ""); return t.charAt(0).toLowerCase() + t.slice(1); };
    const num = v => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
    const fig = v => { const n = Number(v); return v === null || v === undefined || v === "" || isNaN(n) ? "\u2014" : String(Math.round(n * 10) / 10); };
    const many = (n, one) => `${n} ${one}${Number(n) === 1 ? "" : "s"}`;
    const parse = (s, other) => { try { const v = JSON.parse(s || ""); return v == null ? other : v; } catch (e) { return other; } };
    const scoreTone = n => (n === null || n < 0 ? "" : n < SCORE_BAD ? "bad" : n < SCORE_LOW ? "later" : "");
    const signal = v => (v === null || v === undefined || v === "" ? "" : String(v).replace("-", "\u2212") + " dBm");
    const isAp = d => d.deviceTypeId === "unifiAP";
    const short = d => String(d.name || "").replace(/^UniFi AP /, "");
    // "The Barn U9-X", and "The Barn access point" where the name does not say what it is.
    const called = d => "The " + short(d) + (/\bU[A-Z]*\d|\bUAP|\bAC[- ]|access point|\bAP\b/i.test(short(d)) ? "" : " access point");

    /* When a device's readings last changed, by the house's clock: "9:19pm". */
    function clock(d, now) {
        const at = root.DashUI.serverTime(d.lastChanged, now);
        return isFinite(at) ? root.DashNav.clockWords(at, now) : "";
    }
    /* "9 days", "9 hours", "12 minutes": an age rounds down, as all of them do. */
    function forWords(sec) {
        const n = num(sec);
        if (n === null) return "";
        return n >= 86400 ? many(Math.floor(n / 86400), "day") : n >= 3600 ? many(Math.floor(n / 3600), "hour") : many(Math.floor(n / 60), "minute");
    }
    function agoWords(d, now) {
        const at = root.DashUI.serverTime(d.lastChanged, now);
        return isFinite(at) ? (now - at < 60000 ? "just now" : forWords((now - at) / 1000) + " ago") : "";
    }

    /* UniFi Health's own words for a setting to look at, without its short forms. */
    function plainFlag(t) {
        return String(t).replace(/(\d)GHz/g, "$1 GHz").replace(/(\d)MHz/g, "$1 MHz").replace(/\bch(\d+)/g, "channel $1").replace(/\bAPs\b/g, "access points")
            .replace(/ \(use (\d+)\)/, ", and $1 is better").replace(/\bmin-RSSI off\b/, "does not turn weak signals away")
            .replace(/\butil (\d+%)/, "channel is $1 busy").replace(/\bTX power (\w+)/, (_, level) => "transmit power " + level.toLowerCase());
    }

    /* The two speed figures, or dashes when the last test gave none. UniFi Health
       0.10.0 publishes the router's own word for the test (speedtestStatus), and
       where there is a word it decides (3.74.1): "Error" is a failed test whatever
       the figures say, and any other word is a test that ran. Only an older UniFi
       Health, which sends no word, is still judged on the figures: both exactly
       nought, which no working line measures. */
    function speedTestWords(s) {
        s = s || {};
        const down = num(s.speedtestDown), up = num(s.speedtestUp);
        const word = String(s.speedtestStatus == null ? "" : s.speedtestStatus).trim();
        const failed = word ? /error|fail/i.test(word) : (down === 0 && up === 0);
        return failed ? { down: "\u2014", up: "\u2014", failed: true }
                      : { down: fig(s.speedtestDown), up: fig(s.speedtestUp), failed: false };
    }

    /* When UniFi Health last sent anything, by the newest of all its devices: 0 where none says. */
    function newest(list, now) {
        return Math.max(0, ...list.filter(d => /^unifi/.test(d.deviceTypeId || "")).flatMap(d => [d.lastChanged, d.lastSuccessfulComm])
            .map(t => root.DashUI.serverTime(t, now)).filter(isFinite));
    }
    const SILENT = "UniFi Health has sent nothing new";
    /* Why the controller's readings, and with them everything here, are old; "" while
       they are live. A disabled one keeps its last word, "Connected" included, and so
       does every device of a plugin that is not running: `list` is judged by its age on
       the day it was read, for a browser keeps a list from before. */
    function stopped(controller, list, now) {
        const own = !controller ? "" : controller.enabled === false ? "The controller is switched off in Indigo"
            : String(controller.errorState || "").trim() ? "The controller is in error"
            : String((controller.states || {}).status || "") !== "Connected" ? "The controller is not answering" : "";
        const last = own || !list ? 0 : newest(list, now);
        return own || (last && Math.min(now, list.readAt || now) - last > SILENT_MS ? SILENT : "");
    }
    const lastRead = (d, now) => (clock(d, now) ? ", last read " + clock(d, now) : "") + ".";
    const offLine = (off, d, list, now) => off + (off === SILENT ? ", last read " + root.DashNav.clockWords(newest(list, now), now) + "." : lastRead(d, now));
    /* "up", "down", or "" when the controller does not say (UniFi Health's own two lists). */
    function internet(s) {
        const word = String((s || {}).wanStatus || "").trim().toLowerCase();
        return /^(ok|online)$/.test(word) ? "up" : /^(error|offline|down)$/.test(word) ? "down" : "";
    }

    // ── what is worth a look one day ─────────────────────────────────────
    const flagsOf = s => String(s.auditFlags || "").split(",").map(x => x.trim()).filter(Boolean);
    const slower = s => { const now = num(s.uplinkSpeedMbps), most = num(s.uplinkMaxMbps); return s.uplinkUnderspeed === true && now && most ? `Its cable link runs at ${now} Mbps and it can do ${most}` : ""; };
    const isOff = (s, key) => /^disabled$/i.test(String(s[key + "TxPower"] || "").trim());        // the radio of that band
    function advice(s, online) {
        const flags = flagsOf(s), out = flags.map(f => cap(plainFlag(f)));
        if (!online) return out;
        if (s.rebooted === true) out.unshift("It has just restarted");
        [["2.4 GHz", "band24", "2.4GHz util"], ["5 GHz", "band5"], ["6 GHz", "band6"]].forEach(([band, key, flag]) => {
            const busy = isOff(s, key) ? null : s[key + "Utilisation"];
            if (num(busy) >= CROWDED && !(flag && flags.some(f => f.startsWith(flag)))) out.push(`${band} channel is ${num(busy)}% busy`);
        });
        if (slower(s)) out.push(slower(s));
        if (s.firmwareUpgradable === true) out.push("A firmware update is ready");
        if (num(s.memPct) >= MEMORY_FULL) out.push(`Memory ${num(s.memPct)}% full`);
        if (num(s.neighbourCount) >= MANY_NEIGHBOURS) out.push(`${num(s.neighbourCount)} neighbours on its 2.4 GHz channel`);
        return out;
    }

    // ── the page of all of them ──────────────────────────────────────────
    const GENS = [["7", "Wi-Fi 7"], ["6", "Wi-Fi 6"], ["5", "Wi-Fi 5"], ["4", "Wi-Fi 4"], ["legacy", "Older (a, b or g)"]];

    function read(devices, now) {
        const list = devices || [], controller = list.find(d => d.deviceTypeId === "unifiController") || null;
        const points = list.filter(isAp).sort((a, b) => a.name.localeCompare(b.name));
        if (!controller && !points.length) {
            return { state: "none", title: "No Wi-Fi readings yet", tone: "later", line: "They come from the UniFi Health plugin, which has no devices in Indigo.", note: "" };
        }
        const s = controller ? controller.states || {} : {}, off = stopped(controller, list, now), wan = off ? "" : internet(s);
        const aps = points.map(d => row(d, controller, off, now));
        const other = off ? null : list.find(d => d.deviceTypeId === "unifiController" && d !== controller && d.enabled !== false && stopped(d));
        const down = aps.filter(a => a.state === "offline"), unread = aps.filter(a => a.state === "error");
        const out = { state: off ? "stopped" : "live", aps, note: "" };
        const say = (title, tone) => { out.title = title; out.tone = tone; };
        if (off) say("The Wi-Fi readings have stopped", "later");
        else if (wan === "down") say("The internet is down", "bad");
        else if (down.length) say(down.length === 1 ? down[0].called + " is offline" : `${down.length} access points are offline`, "bad");
        else if (unread.length) say(unread.length === 1 ? unread[0].called + " cannot be read" : `${unread.length} access points cannot be read`, "later");
        else if (other) say(other.name + stopped(other).replace(/^The controller/, ""), "later");
        else if (!aps.some(a => a.state === "live")) {
            say(wan === "up" ? "The internet is working" : "No access point is being read", wan === "up" ? "" : "later");
            out.note = (wan === "up" ? "No access point is being read, so this" : "This") + " page cannot speak for the Wi-Fi.";
        }
        else say(wan === "up" ? "The internet and the Wi-Fi are working" : "The Wi-Fi is working", "");

        const wireless = num(s.numWireless), wired = num(s.numWired), all = num(s.numClients), count = points.length || num(s.numAPs) || 0;
        const onAps = aps.filter(a => a.state === "live").reduce((n, a) => n + (a.devices || 0), 0);
        const parts = [wireless !== null ? many(wireless, "device") + " on Wi-Fi" : controller ? (all !== null ? many(all, "device") : "") : many(onAps, "device") + " on Wi-Fi",
                       wireless !== null && wired !== null ? wired + " by cable" : "", count ? many(count, "access point") : ""].filter(Boolean);
        out.line = off ? offLine(off, controller, list, now) : parts.length ? parts.join(", ") + "." : "";
        if (off && parts.length) out.note = "What is below is from then.";
        out.internet = controller ? internetOf(s, off, wan) : null;
        out.weakest = controller ? weakestOf(s) : [];
        out.strong = !off && out.weakest.length > 0 && !out.weakest.some(c => c.tone);
        // The controller scores a device after a while: of one that it has not, nobody can say that its connection is strong.
        out.unscored = points.filter((d, i) => aps[i].state === "live").reduce((n, d) => n + clientsOf(d.states || {}).filter(c => !c.score).length, 0);
        // Nor of one that is on the Wi-Fi and in no access point's list, or whose access point cannot be read.
        const listed = points.filter((d, i) => aps[i].state === "live").reduce((n, d) => n + clientsOf(d.states || {}).length, 0);
        out.everyOne = !out.unscored && !unread.length && !(wireless > listed);
        out.uses = controller ? usesOf(s, wireless, wired) : null;
        out.neighbours = controller ? neighboursOf(s) : null;
        out.look = aps.filter(a => a.advice.length).map(a => ({ name: a.name, say: a.advice }));
        const ready = num(s.apsNeedingUpdate) || 0;
        if (ready && !points.some(d => (d.states || {}).firmwareUpgradable === true)) out.look.push({ name: "Firmware", say: [`${many(ready, "access point")} ${ready === 1 ? "has" : "have"} an update ready`] });
        out.lookCount = out.look.reduce((n, l) => n + l.say.length, 0);
        out.technical = !controller ? [] : [["Controller", off ? off.replace(/^The controller is /, "").replace(/^./, c => c.toUpperCase()) : "Connected"], ["Public address", s.wanIp],
            ["Router\u2019s processor", num(s.gatewayCpu) === null ? "" : num(s.gatewayCpu) + "%"], ["Router\u2019s memory", num(s.gatewayMem) === null ? "" : num(s.gatewayMem) + "%"],
            ["Busiest channel", num(s.worstApUtilisation) === null ? "" : num(s.worstApUtilisation) + "%"], ["Settings to check", num(s.auditIssues) === null ? "" : String(num(s.auditIssues))],
            ["Firmware updates ready", s.apsNeedingUpdate === undefined ? "" : String(ready)], ...out.weakest.map(c => ["Signal, " + c.name, c.signal])].filter(r => r[1]);
        return out;
    }

    /* One access point as a row. state: live, offline, error, off (switched off in
       Indigo) or stopped, which is the controller's trouble and not its own. */
    function stateOf(d, controller, off) {
        if (d.enabled === false) return "off";
        if (off) return "stopped";
        if (root.DashUI.unifiStale(d, controller)) return "error";
        return d.onState === true ? "live" : "offline";
    }
    function row(d, controller, off, now) {
        const s = d.states || {}, state = stateOf(d, controller, off), n = num(s.numClients), ago = agoWords(d, now);
        return { id: d.id, name: short(d), called: called(d), state, devices: n, count: state === "offline" || state === "error" || state === "off" || n === null ? "" : many(n, "device"),
            tone: state === "offline" ? "bad" : state === "error" || state === "stopped" ? "later" : "",
            say: state === "offline" ? "Offline" + (ago ? ", stopped answering " + ago : "") : state === "error" ? "In error" + (ago ? ", last read " + ago : "") : state === "off" ? "Switched off in Indigo" : "",
            advice: state === "off" ? [] : advice(s, state === "live" || state === "stopped") };
    }

    function internetOf(s, off, wan) {
        if (s.wanStatus === undefined && s.speedtestDown === undefined) return null;        // UniFi Health before 0.5.0
        const test = speedTestWords(s), age = num(s.speedtestAgeHours), delay = num(s.internetLatencyMs), old = off ? "later" : "";
        const tested = age === null || age < 0 ? "The speed has not been tested yet." : age < 1 ? "Tested less than an hour ago." : age < 48 ? `Tested ${many(age, "hour")} ago.` : `Tested ${many(Math.floor(age / 24), "day")} ago.`;
        return {
            figs: [[test.down, "Mbps down", old], [test.up, "Mbps up", old], [delay === null ? "\u2014" : String(delay), "ms delay", old || (delay >= DELAY_BAD ? "bad" : delay >= DELAY_LOW ? "later" : "")]],
            say: test.failed ? "The last speed test failed." : off ? "The speeds of the last test there was." : tested, tone: test.failed ? "later" : "",
            fault: wan === "down" ? "The router says that the internet is down." : "",
            unknown: !off && !wan ? "The router does not say whether the internet is up." : "",
        };
    }
    /* Wi-Fi devices only, and none without a score: the controller's worst-score
       state can be of a wired one (F-176). */
    function weakestOf(s) {
        const list = parse(s.worstClientsJson, []);
        return (Array.isArray(list) ? list : []).filter(c => c && num(c.sat) !== null && num(c.sat) >= 0).slice(0, 5)
            .map(c => ({ name: c.n || "A device with no name", at: String(c.ap || "").replace(/^UniFi AP /, ""), score: num(c.sat), tone: scoreTone(num(c.sat)), signal: signal(c.sig) }));
    }
    function usesOf(s, wireless, wired) {
        const gen = parse(s.wifiGenJson, {}), parts = GENS.map(([key, name]) => ({ name, n: Number((gen || {})[key]) || 0, key }));
        const total = parts.reduce((t, g) => t + g.n, 0), older = num(s.numLegacyClients);
        if (!total && wireless === null) return null;
        return { parts: parts.filter(g => g.n).map(g => ({ ...g, share: g.n / total * 100 })), older: older ? `${many(older, "older device")} ${older === 1 ? "slows" : "slow"} 2.4 GHz down.` : "" };
    }
    function neighboursOf(s) {
        const ch24 = (parse(s.rfJson, {}) || {}).ch24 || {};
        const rows = Object.keys(ch24).filter(c => num(c) !== null && ch24[c] != null).sort((a, b) => a - b).map(c => ({ name: "Channel " + c, n: Number(ch24[c]) || 0 }));
        if (!rows.length) return null;
        // The sum of the bars drawn: the other counts take in 5 GHz too (F-177).
        const total = rows.reduce((t, r) => t + r.n, 0), most = Math.max(1, ...rows.map(r => r.n));
        return { total: many(total, "network") + " nearby", rows: rows.map(r => ({ ...r, share: r.n / most * 100 })) };
    }

    // ── the page of one ──────────────────────────────────────────────────
    const plainValue = v => (v === true ? "Yes" : v === false ? "No" : v === null || v === undefined || v === "" ? "\u2014" : String(v));

    function point(id, devices, now, seen) {
        const list = devices || [], d = list.find(x => x.id === id), none = (title, line) => ({ state: "none", tone: "later", title, line, note: "" });
        if (!d) return seen ? none("This access point has gone", "The controller no longer reports this access point.") : none("There is no access point here", "It may have been removed. See all of them on Wi-Fi.");
        if (!isAp(d)) return none("There is no access point here", "The device at this address is not a UniFi access point.");
        const s = d.states || {}, controller = list.find(x => x.deviceTypeId === "unifiController") || null, off = stopped(controller, list, now), state = stateOf(d, controller, off);
        const n = num(s.numClients), up = forWords(s.uptimeSeconds), ago = agoWords(d, now), live = state === "live";
        const out = { state, device: d, name: short(d), note: "" };
        if (live) Object.assign(out, { title: called(d) + " is working", tone: "", line: [n === null ? "" : many(n, "device"), up ? "up " + up : ""].filter(Boolean).join(", ") + ".",
            note: [s.rebooted === true ? "It has just restarted." : "", slower(s) ? slower(s) + "." : ""].filter(Boolean).join(" ") });
        // One that has dropped keeps the uptime and band figures it had while it was up, and nothing is connected to it.
        else if (state === "offline") Object.assign(out, { title: called(d) + " is offline", tone: "bad", line: ago ? `It stopped answering ${ago}.` : "It is not answering.", note: "The figures below are the last ones it gave." });
        else Object.assign(out, { title: "Its readings have stopped", tone: "later", note: "The figures below are from then." + (state === "error" ? " It reports an error: " + String(d.errorState).trim().replace(/\.$/, "") + "." : ""),
            line: state === "stopped" ? offLine(off, d, list, now) : (state === "off" ? "It is switched off in Indigo" : "UniFi Health cannot read it") + lastRead(d, now) });
        out.line = out.line === "." ? "" : out.line;
        out.clients = state === "offline" ? null : clientsOf(s);
        out.bands = [bandOf("2.4 GHz", s, "band24"), bandOf("5 GHz", s, "band5"), bandOf("6 GHz", s, "band6")].filter(Boolean);
        out.settings = flagsOf(s).map(f => cap(plainFlag(f)));
        out.box = boxOf(s);
        out.technical = [["Name", d.name], ["Model", s.apModel || d.model], ["MAC", d.address], ["Device ID", d.id], ["Link", { wire: "Wired", wireless: "Wireless" }[s.uplinkType] || s.uplinkType],
            ["Online", live ? "Yes" : state === "offline" ? "No" : "Not known"], ["Restarted", plainValue(s.rebooted)], ["Up for", up], ["Load, last minute", s.loadAvg1],
            ["Last heard", heard(d.lastSuccessfulComm, now)], ["Last changed", clock(d, now)], ["Error", String(d.errorState || "").trim()]].map(([k, v]) => [k, plainValue(v)]).filter(r => r[0] !== "Error" || r[1] !== "\u2014");
        // Who is connected has a card of its own, and is not told twice; nor is a state's own wording.
        out.readings = Object.keys(s).sort().filter(k => k !== "clientsJson" && !(/\.ui$/.test(k) && k.slice(0, -3) in s)).map(k => [k, plainValue(s[k])]);
        return out;
    }
    const heard = (v, now) => { const at = root.DashUI.serverTime(v, now); return isFinite(at) ? root.DashNav.clockWords(at, now) : ""; };
    /* The weakest first, and one with no score last. */
    function clientsOf(s) {
        const list = parse(s.clientsJson, []), of = c => (num(c.sat) === null || num(c.sat) < 0 ? 101 : num(c.sat));
        return (Array.isArray(list) ? list : []).sort((a, b) => of(a) - of(b)).map(c => ({ name: c.n || "A device with no name", band: c.b ? c.b + " GHz" : "", score: num(c.sat) === null || num(c.sat) < 0 ? "" : String(num(c.sat)), tone: scoreTone(num(c.sat)), signal: signal(c.sig) }));
    }
    function bandOf(name, s, key) {
        const channel = s[key + "Channel"], busy = num(s[key + "Utilisation"]), width = num(s[key + "Width"]), n = num(s[key + "Clients"]) || 0, sat = num(s[key + "Satisfaction"]);
        if (isOff(s, key)) return { name, busy: null, busyWords: "Switched off", tone: "", channel: "", devices: "", score: null, scoreTone: "", more: [] };
        if (channel === undefined || channel === null || channel === "") return null;
        const power = String(s[key + "TxPower"] || "").trim(), weak = s[key + "MinRssiOn"];
        return { name, busy, busyWords: busy === null ? "Not measured" : busy + "% busy", tone: busy >= CROWDED ? "later" : "",
            channel: `Channel ${channel}` + (width ? `, ${width} MHz wide` : ""), devices: n ? many(n, "device") : "No devices",
            // A band that nobody is on has no score: the one it keeps is of those who left.
            score: n && sat !== null && sat >= 0 ? sat : null, scoreTone: n ? scoreTone(sat) : "",
            more: [!power ? "" : /^auto$/i.test(power) ? "Sets its own power." : `Its power is set to ${power.toLowerCase()}.`,
                weak === true ? "Turns away devices with a weak signal." : weak === false ? "Does not turn away devices with a weak signal." : ""].filter(Boolean) };
    }
    function boxOf(s) {
        if (s.firmwareVersion === undefined && s.cpuPct === undefined && s.uplinkSpeedMbps === undefined) return [];        // UniFi Health before 0.5.0
        const now = num(s.uplinkSpeedMbps), most = num(s.uplinkMaxMbps), per = v => (num(v) === null ? "" : num(v) + "%"), to = String(s.uplinkDevice || "").trim();
        return [["Model", s.apModel], ["Firmware", s.firmwareVersion ? s.firmwareVersion + (s.firmwareUpgradable === true ? ", an update is ready" : "") : "", s.firmwareUpgradable === true ? "later" : ""],
            ["Processor", per(s.cpuPct)], ["Memory", per(s.memPct), num(s.memPct) >= MEMORY_FULL ? "later" : ""],
            ["Moving now", num(s.throughputKbps) === null ? "" : num(s.throughputKbps) + " kB a second"],
            ["Link speed", now ? now + (most && most !== now ? " of " + most : "") + " Mbps" : ""],
            ["Connected to", to ? to + (num(s.uplinkPort) ? ", port " + num(s.uplinkPort) : "") : ""],
            ["Neighbours on its 2.4 GHz channel", num(s.neighbourCount) === null ? "" : String(num(s.neighbourCount))]].filter(r => r[1]);
    }

    // ── what stands at the head of the page ──────────────────────────────
    /* Why the list did not come, as a sentence: never "HTTP 503". What the list says
       of a plugin that is restarting comes as plain words of its own, and a browser's English is not that. */
    function why(e) {
        const said = String((e && e.message) || ""), words = root.DashUI.whyWords(e);
        const own = words === "the house did not answer" && said && e.status !== undefined && !/^(network error|http |not configured|the device list|guest auth|showing the last)/i.test(said);
        return cap(own ? said : words).replace(/\.$/, "") + ".";
    }
    /* r: what read() or point() made, or null; readAt: when the house gave it; err:
       why the last question failed, or null. One that is missed changes nothing:
       the readings stay, and only when they are old does the head say so. */
    function answer(r, state) {
        const err = state.err;
        if (!r && root.DashUI.keyRefused(err)) return { refused: true, tone: "later", title: why(err), line: "", note: "" };
        if (!r) return err ? { tone: "later", title: "No reading yet.", line: why(err) + " This page asks again every few seconds.", note: "" } : null;
        if (!err || !state.readAt || state.now - state.readAt <= state.oldMs) return { tone: r.tone, title: r.title + ".", line: r.line, note: r.note, noteTone: r.state === "live" ? "" : "later" };
        const words = why(err), plain = /did not answer\.$/.test(words);
        return { old: true, tone: "later", noteTone: "later", title: plain ? "The house is not answering." : words, line: `Before that: ${lower(r.title)}.`,
            note: root.DashUI.oldWords(plain ? null : err, state.readAt, state.now, !plain) };
    }

    const API = { read, point, answer, tools: { plainFlag, speedTestWords, stopped, internet, scoreTone, forWords, why } };
    root.WifiView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
