/* Filename:    devices-view.js
 * Description: The words and figures of Devices (devices.html). Pure: what the
 *              plugin says of the computers (the machines message), Indigo's
 *              devices and the costs of the plugs go in, with the time, and
 *              cards come out. No document, no fetch, no clock of its own, and
 *              never HTML: the page escapes what it draws.
 *
 *                DevicesView.read({ list, machines, costs }, now)
 *                    { trouble: [card], groups: [{ key, name, cards }], count, missed }
 *                DevicesView.answer(read, { err, waiting })   the head of the page
 *
 *              A card: { key, name, kind, group, tone, state, note, rows, bars,
 *                        trend, watts, perDay, href, open }
 *              tone is "bad" (something is wrong), "later" (worth a look) or "".
 *
 *              A computer that sleeps is not a fault: a laptop, a desktop, a
 *              phone or a tablet that is out of reach is quiet, with the time
 *              it was last heard. A mini, a server or a NAS is meant to be on.
 *              What is not known is said to be not known: never well, and never
 *              down. Media that does not answer is quiet too, because such
 *              things are switched off at the wall.
 *              Needs, loaded first: dashboards-nav.js, dashboards-ui.js,
 *              dashboards-controls.js (DashTile).
 * Author:      CliveS & Claude Opus 5.6
 * Date:        29-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const DISK_LOW = 80, DISK_BAD = 90;            // per cent full, as Health has it
    const ROUTER_HOT = 95, BATTERY_LOW = 15;       // degrees in the processor; per cent
    const REPORT_OLD_S = 200;                      // three of a helper's reports missed
    const SIGN_IN_S = 14 * 86400;
    const STILL_W = 5;                             // a set in standby draws less
    const EARLY_S = 1200;               // a kept report this young, just after a start, is only late
    const ALWAYS_ON = ["mini", "nas", "server"];
    const GROUPS = [["computers", "Computers"], ["network", "Network"], ["home", "Home"], ["media", "Media"]];
    const MEDIA = /\b(tv|television|sonos|home ?pods?|humax|echo|apple ?tv|roku|chromecast|fire ?tv|soundbar|speakers?|hi-?fi|projector|playstation|xbox)\b/i;
    const PLACES = { mini: 1, laptop: 1, desktop: 1, nas: 1, server: 1 };

    const T = () => root.DashTile, U = () => root.DashUI;
    const cap = t => { t = String(t || "").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
    const num = v => { const n = v === null || v === undefined || v === "" || typeof v === "boolean" ? NaN : Number(v); return isFinite(n) ? n : null; };
    const yes = v => v === true || v === "true" || v === "True";
    const no = v => v === false || v === "false" || v === "False";
    const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + "s"}`;
    const flat = t => String(t || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
    const parse = s => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const pct = (part, whole) => (part === null || !whole ? null : Math.round(part / whole * 100));
    const clock = (s, now) => root.DashNav.clockWords(s * 1000, now);
    const at = (s, now) => { const c = clock(s, now); return c ? (/^(\d|noon|midnight)/.test(c) ? "at " : "on ") + c : ""; };
    const since = (s, now) => (s ? " since " + clock(s, now) : "");

    function size(bytes) {
        const gb = bytes / 1e9;
        return gb >= 999.5 ? String(+(gb / 1000).toFixed(1)) + " TB" : Math.round(gb) + " GB";
    }
    function forWords(sec) {
        const min = Math.max(1, Math.floor(sec / 60));
        return min < 60 ? many(min, "minute") : min < 2880 ? many(Math.floor(min / 60), "hour") : many(Math.floor(min / 1440), "day");
    }
    const fullTone = p => (p >= DISK_BAD ? "bad" : p >= DISK_LOW ? "later" : "");
    const worse = (a, b) => (a === "bad" || b === "bad" ? "bad" : a || b || "");

    /* A card, begun. A fault is told by raise(), which keeps the worst and its words. */
    function begin(key, group, kind, name) {
        const c = { key, group, kind, name: cap(name), tone: "", state: "", note: "", rows: [], bars: [], trend: [], watts: null, perDay: null, href: "", open: [] };
        c.raise = (tone, note) => { if (tone && worse(c.tone, tone) !== c.tone) { c.tone = tone; c.note = note; } else if (tone && !c.note) c.note = note; return c; };
        c.row = (label, words, tone) => { if (words !== "" && words !== null && words !== undefined) c.rows.push([label, String(words), tone || ""]); return c; };
        c.bar = (label, p, words, tone) => { if (p !== null) c.bars.push([label, Math.max(0, Math.min(100, Math.round(p))), words, tone || ""]); return c; };
        return c;
    }

    // ── what the devices say of Wi-Fi ─────────────────────────────────────
    function clientsOf(list) {
        const out = [];
        list.filter(d => d.deviceTypeId === "unifiAP" && d.enabled !== false).forEach(d => {
            if (U().unifiStale(d, list.find(x => x.deviceTypeId === "unifiController"))) return;
            parse((d.states || {}).clientsJson).forEach(c => { if (c && c.n) out.push({ name: String(c.n), signal: num(c.sig), at: apName(d) }); });
        });
        return out;
    }
    const bare = d => String(d.name || "").replace(/^UniFi (AP|Switch|Gateway) /, "").trim();
    const apName = d => bare(d).replace(/\s+(Unifi )?(U\d|UAP|USW|US-)\S*.*$/i, "") || bare(d);
    const signalWords = s => (s === null ? "" : s >= -60 ? "strong" : s >= -72 ? "fair" : "weak");
    function wifiRow(card, client) {
        if (client) card.row("Wi-Fi", client.at + (signalWords(client.signal) ? ", " + signalWords(client.signal) : ""));
        return card;
    }

    // ── computers ─────────────────────────────────────────────────────────
    function kindOf(node, report) {
        // The end of a word, or "Dominic" is a mini. Gemini is none either, and "annas-imac" is no NAS.
        const os = flat(node && node.os), name = flat((report && report.name) || (node && (node.name + " " + node.id))).replace(/[^a-z0-9]+/g, " ");
        if (os === "tvos") return "box";
        if (/ios|ipados/.test(os)) return /ipad/.test(name) ? "tablet" : "phone";
        if (os === "android") return "phone";
        if (report && report.battery !== undefined || /book/.test(name)) return "laptop";
        if (/(^|[^e])mini\d*\b/.test(name)) return "mini";
        if (/\b(|true|my|home|media)nas\d*\b|synology|diskstation|\bds\d{3,4}/.test(name)) return "nas";
        return /server|home ?assistant/.test(name) ? "server" : "desktop";     // Linux alone may be a laptop
    }
    const NAMELESS = /^(localhost|)$/i;
    const idWords = id => id.split("-").map(w => (/^(nas|tv)$/.test(w) ? w.toUpperCase() : /^m\d+$/.test(w) ? w.toUpperCase() : w === "iphone" ? "iPhone" : w === "ipad" ? "iPad" : w === "macbook" ? "MacBook" : cap(w))).join(" ");

    function load(card, r, now) {
        if (r.cpu !== undefined && r.cpu !== null) card.bar("Processor", r.cpu, Math.round(r.cpu) + "%");
        if (r.memPct !== null) card.bar("Memory", r.memPct, r.memWords, r.pressed ? "later" : "");
        if (r.diskPct !== null) card.bar("Disk", r.diskPct, r.free + " free", fullTone(r.diskPct));
        if (fullTone(r.diskPct)) card.raise(fullTone(r.diskPct), `Its disk is ${r.diskPct}% full.`);
        if (r.pressed) card.raise("later", "It is short of memory.");
        if (r.battery !== null) {
            const low = r.battery <= BATTERY_LOW && !r.mains;
            card.bar("Battery", r.battery, r.battery + "%" + (r.mains ? ", on the mains" : ""), low ? "later" : "");
            if (low) card.raise("later", "Its battery is low.");
        }
        card.row("macOS", r.os);
        if (r.boot) card.row("Running for", forWords(now / 1000 - r.boot));
    }
    /* A helper's report, and this Mac's own vitals, in one shape. */
    function fromReport(r) {
        const mem = pct(num(r.mem_used), num(r.mem_total)), total = num(r.disk_total), free = num(r.disk_free);
        return { cpu: num(r.cpu), memPct: mem, memWords: mem === null ? "" : `${mem}% of ${Math.round(r.mem_total / 2 ** 30)} GB`, pressed: num(r.pressure) === 4,
                 diskPct: total && free !== null ? pct(total - free, total) : null, free: free === null ? "" : size(free),
                 battery: num(r.battery), mains: r.power === "mains", os: r.os || "", boot: num(r.boot) };
    }
    function fromMac(m) {
        const ram = m.ram || {}, disk = m.disk || {}, mem = num(ram.used_pct);
        return { cpu: num(m.cpu), memPct: mem === null ? null : Math.round(mem), memWords: mem === null ? "" : `${Math.round(mem)}% of ${Math.round(ram.total_gb)} GB`,
                 pressed: ram.pressure === "high",
                 diskPct: num(disk.total_gb) ? pct(disk.total_gb - disk.free_gb, disk.total_gb) : null, free: num(disk.free_gb) === null ? "" : size(disk.free_gb * 1e9),
                 battery: null, mains: true, os: m.os || "", boot: num(m.boot_epoch) };
    }

    function computers(m, ctx) {
        const nowS = m.now || ctx.now / 1000, tail = m.tail || { state: "none", machines: [] }, said = (m.setting || {}).machines || {};
        const reports = m.reports || {}, used = new Set(), cards = [];
        const nodes = tail.machines.slice();
        if (!nodes.some(n => n.self)) nodes.unshift({ id: "", name: "", os: "macOS", self: true, online: null });
        // A helper's Mac that Tailscale does not know, and one that only Settings names, have a card as well.
        const take = r => { if (r) used.add(r.id); return r || null; };
        const pairs = nodes.map(n => [n, take(reports[(said[n.id] || {}).report || ""] || reports[n.id])]);
        // By the computer's name only where it can be one machine alone: two called "Mac mini" would share a report.
        const same = n => pairs.filter(([x, r]) => !r && !x.self && flat(x.name) === flat(n.name)).length;
        pairs.filter(([n, r]) => !r && !n.self && n.name && !NAMELESS.test(n.name) && same(n) === 1).forEach(p => {
            const its = Object.values(reports).filter(x => !used.has(x.id) && flat(x.name) === flat(p[0].name));
            if (its.length === 1) p[1] = take(its[0]);
        });
        Object.values(reports).filter(r => !used.has(r.id)).forEach(r => pairs.push([{ id: r.id, name: r.name || "", os: "macOS", online: null, only: true }, r]));
        Object.keys(said).filter(id => !pairs.some(([n]) => n.id === id)).forEach(id => pairs.push([{ id, name: "", os: "", online: null, only: true }, null]));

        pairs.forEach(([n, r]) => {
            const set = said[n.id] || {}, kind = set.kind || (n.self ? (/book/i.test(n.name) ? "laptop" : "mini") : kindOf(n, r));
            const name = set.name || [r && r.name, n.name].find(x => x && !NAMELESS.test(x) && x !== n.id) || (n.id ? idWords(n.id) : "This Mac");
            const c = begin("machine:" + (n.id || "this"), "computers", kind, name);
            // Just after a start the helpers have had no time to be heard: their silence says nothing yet.
            const early = !!r && nowS - (m.since || 0) < REPORT_OLD_S && nowS - r.at < EARLY_S;
            const fresh = !!r && nowS - r.at < REPORT_OLD_S, answers = (m.checks || {})[n.id], always = ALWAYS_ON.includes(kind);
            const seen = Math.max(r ? r.at : 0, n.online === false && n.seen ? n.seen : 0);
            if (n.self) {
                c.state = "On";
                load(c, fromMac(m.mac || {}), ctx.now);
                c.href = "system-health.html";
                // Off on purpose, with nothing here that goes by it, is nobody's fault.
                if ((tail.state === "off" || n.online === false) && (nodes.length > 1 || Object.keys(said).length)) c.raise("later", "Tailscale is not connected on this Mac.");
                else if (tail.state === "failed") c.raise("later", "Tailscale did not answer, so the others\u2019 state is not known.");
            } else {
                // On, by anything that shows it. Off is only what every way of asking says.
                const up = fresh || answers === true || n.online === true;
                const known = fresh || answers !== undefined || typeof n.online === "boolean";
                if (fresh || answers === true) c.state = "On";
                else if (r && !early && n.online === true && !always) c.state = "Asleep, or its helper has stopped";
                else if (n.online === true) c.state = PLACES[kind] ? "On" : "In touch";
                else if (!known) c.state = r && !early ? (always ? "Not heard from" : "Asleep or off") : "Not known";     // a helper's silence alone proves nothing
                else if (always) c.state = "Not answering";
                else c.state = PLACES[kind] ? "Asleep or off" : "Out of touch";
                if (!fresh && seen && c.state !== "On" && c.state !== "In touch") c.row("Last heard", clock(seen, ctx.now));
                if (always && known && !up) c.raise("bad", "It is meant to be on, and does not answer" + since(seen, ctx.now) + ".");
                else if (answers === false && n.online === true) c.raise("later", "Tailscale reaches it, but it does not answer from this Mac.");
                else if (always && n.online === false) c.raise("later", "It answers at home, but Tailscale cannot reach it" + since(n.seen, ctx.now) + ".");
                if (always && !known && r && !early) c.raise("later", "Its helper has said nothing since " + clock(r.at, ctx.now) + ". It may be off, or nobody is logged in on it.");
                if (fresh) load(c, fromReport(r), ctx.now);
                else if (r && !early && c.state === "On") c.raise("later", "It is on, but its helper has said nothing since " + clock(r.at, ctx.now) + ".");
            }
            if (!n.only && tail.state !== "none") {
                const words = n.expired ? "Signed out" : n.online === null ? "Not known" : n.online ? "Connected" + (n.way === "relay" ? ", by way of a relay" : n.way === "direct" ? ", directly" : "") : "Not connected";
                c.row("Tailscale", words);
                const left = n.expires ? n.expires - nowS : null;
                if (always && n.expired) c.raise("later", "Its Tailscale sign-in has ended.");
                else if (always && left !== null && left > 0 && left < SIGN_IN_S) c.raise("later", "Its Tailscale sign-in ends " + at(n.expires, ctx.now) + ".");
            }
            wifiRow(c, ctx.client(set.wifi || (r && r.name) || name));
            if (set.note) c.row("", set.note);
            const trend = (m.trends || {})[n.self ? "" : r ? r.id : n.id] || [];
            c.trend = fresh || n.self ? trend.map(p => num(p[1])).filter(v => v !== null) : [];
            // A Mac's own programs, which ask for their own sign-in.
            if (n.id && !n.only && /mac/i.test(n.os) && n.online !== false) c.open = [{ words: "Screen", href: "vnc://" + n.id }, { words: "Terminal", href: "ssh://" + n.id }];
            cost(c, set.plug, ctx);
            cards.push(c);
        });
        const order = ["mini", "desktop", "server", "nas", "laptop", "tablet", "phone", "box"];
        return cards.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
    }

    // ── what it costs ─────────────────────────────────────────────────────
    /* Pence a day over the finished days of the last month, for these meters. */
    function perDay(ids, costs) {
        if (!costs) return null;
        let sum = 0, any = false;
        for (const id of ids) {
            const p = costs.plugs.find(x => x.id === id && !x.removed);
            if (!p || p.pence[3] === null) continue;
            let days = Math.min(costs.recorded, 30) - 1 - costs.lost(30);
            if (p.sinceDay) days = Math.min(days, costs.days.filter(d => d >= p.sinceDay).length - 1);
            if (days < 1) continue;
            sum += Math.max(0, p.pence[3] - (p.pence[0] || 0)) / days;
            any = true;
        }
        return any ? sum : null;
    }
    function cost(c, plugs, ctx) {
        const ids = [].concat(plugs || []).filter(id => id && !ctx.counted.has(id));
        ids.forEach(id => ctx.counted.add(id));
        const devs = ids.map(id => ctx.byId.get(id)).filter(d => d && !silent(d));
        const watts = devs.map(d => T().watts(d)).filter(w => w !== null);
        if (watts.length) c.watts = watts.reduce((a, b) => a + b, 0);
        c.perDay = perDay(ids, ctx.costs);
        if (!c.href && ids.length) c.href = ids.length === 1 && ctx.byId.has(ids[0]) ? "meter.html?id=" + ids[0] : "plugs.html";
        return c;
    }

    // ── Indigo's devices ──────────────────────────────────────────────────
    function silent(d) {
        const s = d.states || {};
        return !!String(d.errorState || "").trim() || no(s.deviceOnline) || no(s.online) || no(s.connected) || /^(offline|disconnected)$/i.test(String(s.status || ""));
    }
    const roomHref = (d, ctx) => { const r = ctx.roomOf(d); return r ? "room.html?room=" + encodeURIComponent(r) + "#d-" + d.id : ""; };
    /* The card of one device: whether it answers, and what its kind has to say. */
    function card(d, group, kind, name, href) {
        const c = begin("device:" + d.id, group, kind, name);
        c.href = href || "";
        c.mute = silent(d);
        if (c.mute) { c.state = "Not answering"; if (group !== "media") c.raise("later", "Indigo cannot reach it."); }
        return c;
    }

    function network(ctx) {
        const { list, now } = ctx, out = [], controller = list.find(d => d.deviceTypeId === "unifiController");
        const gate = list.find(d => d.deviceTypeId === "unifiGateway");
        list.forEach(d => {
            const s = d.states || {}, type = d.deviceTypeId;
            if (["unifiGateway", "unifiAP", "unifiSwitch"].includes(type)) {
                if (type === "unifiAP" && gate && flat(bare(d)) === flat(bare(gate))) return;      // the router's own access point is on the router's card
                const router = type === "unifiGateway", ap = type === "unifiAP";
                const c = begin("device:" + d.id, "network", router ? "router" : ap ? "ap" : "switch", bare(d));
                c.href = ap ? "wifi-ap.html?id=" + d.id : "wifi.html";
                out.push(c);
                if (U().unifiStale(d, controller)) { c.state = "Not known"; c.note = "The UniFi controller\u2019s readings have stopped."; return; }
                const word = String(s.gwState || s.apState || s.swState || "");
                if (yes(s.deviceDisabled)) { c.state = "Switched off in UniFi"; return; }
                if (no(s.onOffState) || (word && word !== "Connected")) { c.state = cap(word === "Connected" ? "Not answering" : word || "Not answering"); c.raise("bad", "The controller cannot reach it."); return; }
                c.state = "On";
                if (num(s.cpuPct) !== null) c.bar("Processor", num(s.cpuPct), Math.round(s.cpuPct) + "%");
                if (num(s.memPct) !== null) c.bar("Memory", num(s.memPct), Math.round(s.memPct) + "%");
                if (router) {
                    const heat = num(s.cpuTempC);
                    if (heat) { c.row("Processor heat", Math.round(heat) + "\u00b0C", heat >= ROUTER_HOT ? "later" : ""); if (heat >= ROUTER_HOT) c.raise("later", "It is running hot."); }
                    // A port that gives no link state keeps the "false" it was made with: only its words tell that from down.
                    const ports = [1, 2].filter(n => yes(s[`wan${n}Present`])), net = ports.some(n => yes(s[`wan${n}Up`]));
                    const isDown = n => /is down/.test(String(s[`wan${n}Summary`] || "")), using = ports.find(n => String(s.activeWan) === "WAN " + n);
                    // The port in use speaks for the line. With none named, only all of them do.
                    const told = using ? isDown(using) : ports.length > 0 && ports.every(isDown), maybe = !using && ports.some(isDown), spare = yes(s.cellularPresent) && /^connected|^active/i.test(String(s.cellularState || ""));
                    if (net) c.row("Internet", "Connected" + (num(s.wanUptimeSeconds) ? " for " + forWords(num(s.wanUptimeSeconds)) : ""));
                    else if (told) { c.row("Internet", spare ? "Cable down" : "Down", spare ? "later" : "bad"); c.raise(spare ? "later" : "bad", spare ? "The line to the internet is down, and there is only the mobile backup." : "The internet is down."); }
                    else if (ports.length) { c.row("Internet", "Not known"); if (maybe) c.raise("later", "The internet may be down: one line is, and the other does not say."); }
                } else if (ap) c.row("Joined to it", many(num(s.numClients) || 0, "device"));
                else {
                    if (num(s.numPorts)) c.row("Ports in use", `${num(s.portsUp) || 0} of ${num(s.numPorts)}`);
                    if (num(s.poeWatts)) c.row("Power it gives out", Math.round(s.poeWatts) + " W" + (num(s.poeBudgetWatts) ? " of " + Math.round(s.poeBudgetWatts) + " W" : ""), num(s.poeLoadPct) >= 90 ? "later" : "");
                    if (yes(s.hasTemperature) && num(s.temperatureC)) c.row("Heat", Math.round(s.temperatureC) + "\u00b0C");
                    if (yes(s.overheating)) c.raise("bad", "It is overheating.");
                }
                if (num(s.uptimeSeconds)) c.row("Running for", forWords(num(s.uptimeSeconds)));
            } else if (type === "z2mCoordinator") {
                const which = (String(d.name).match(/\((?:zigbee2mqtt)?_?(.*)\)/) || [])[1];
                const c = card(d, "network", "hub", /^Z2M Bridge/.test(d.name) ? "Zigbee hub" + (which ? ", " + which.replace(/_/g, " ") : "") : d.name, "system-health.html");
                out.push(c);
                if (c.mute || (s.status && s.status !== "online")) { c.state = "Not answering"; c.tone = ""; c.raise("bad", "Zigbee devices on it cannot be reached."); return; }
                c.state = "On";
                if (num(s.healthOsMemoryPercent)) c.bar("Memory", num(s.healthOsMemoryPercent), Math.round(s.healthOsMemoryPercent) + "%");
                if (num(s.deviceCount) !== null) c.row("Devices", num(s.deviceCount));
                if (num(s.offlineDevices)) c.row("Out of reach", num(s.offlineDevices), "later");
                c.row("Zigbee2MQTT", s.version);
            } else if (type === "zwaveController") {
                const c = card(d, "network", "hub", d.name, "system-health.html");
                out.push(c);
                if (c.mute) return;
                c.state = "On";
                c.row("Model", s.controllerModel).row("Devices", num(s.nodeCount));
                if (yes(s.actionRequired)) c.raise("later", "Its backup needs a look.");
            }
        });
        return out;
    }

    function home(ctx, cameras) {
        const { list, now } = ctx, out = [], W = () => T().words;
        const push = (d, kind, name, href) => { const c = card(d, "home", kind, name, href); out.push(c); return c; };
        list.forEach(d => {
            const s = d.states || {};
            switch (d.deviceTypeId) {
            case "sigenergyInverter": {
                const c = push(d, "battery", "Battery and solar", "energy.html");
                if (c.mute || no(s.modbusConnected)) { c.state = "Not answering"; if (!c.tone) c.raise("later", "Its readings have stopped."); return; }
                const p = num(s.batteryPowerWatts), sun = num(s.pvPowerWatts !== undefined ? s.pvPowerWatts : s.solarPowerWatts);
                c.state = p === null ? "On" : p > 50 ? "Charging at " + W().watts(p) : p < -50 ? "Giving " + W().watts(-p) : "Resting";
                if (num(s.batterySoc) !== null) c.bar("Charge", num(s.batterySoc), Math.round(s.batterySoc) + "%");
                if (sun !== null) c.row("Solar", sun < 1 ? "Nothing now" : W().watts(sun));
                if (num(s.batteryTempC) !== null) c.row("Battery heat", Math.round(s.batteryTempC) + "\u00b0C");
                if (num(s.batterySoh)) c.row("Battery health", Math.round(s.batterySoh) + "%");
                if (s.inverterAlarm && s.inverterAlarm !== "clear") c.raise("bad", cap(s.alarmNames || "The inverter reports an alarm") + ".");
                if (num(s.gridOnline) === 0) c.raise("bad", "The mains is off.");
                return;
            }
            case "zappi": {
                const c = push(d, "charger", d.name, "charger.html");
                if (c.mute) return;
                const w = num(s.chargePowerW);
                c.state = w > 50 ? "Charging at " + W().watts(w) : cap(s.plugState || "On");
                if (num(s.sessionKwh)) c.row("This charge", num(s.sessionKwh).toFixed(1) + " kWh");
                return;
            }
            case "ramsesBoilerRelay": {
                const c = push(d, "heating", "Heating", "heating.html"), zones = list.filter(x => x.deviceTypeId === "ramsesZoneThermostat" && x.enabled !== false);
                if (c.mute) return;
                c.state = yes(s.onOffState) ? "The boiler is on" : "The boiler is off";
                const calling = zones.filter(z => num((z.states || {}).heatDemand) > 0).length;
                if (zones.length) c.row("Radiators calling", `${calling} of ${zones.length}`);
                return;
            }
            case "zwLockType": {
                const c = push(d, "lock", d.name, roomHref(d, ctx)), b = num(d.batteryLevel != null ? d.batteryLevel : s.batteryLevel);
                if (c.mute) return;
                c.state = s.onOffState === undefined ? "Not known" : yes(s.onOffState) ? "Locked" : "Unlocked";
                if (b !== null) { c.bar("Battery", b, b + "%", b <= BATTERY_LOW ? "later" : ""); if (b <= BATTERY_LOW) c.raise("later", "Its battery is low."); }
                return;
            }
            case "garageDoor": {
                const c = push(d, "garage", d.name, roomHref(d, ctx));
                if (c.mute) return;
                c.state = cap(s.doorState || "Not known");
                if (s.doorState === "stuck") c.raise("bad", "It has stopped part way.");
                if (no(s.sensorsHealthy)) c.raise("later", "One of its sensors does not agree.");
                return;
            }
            case "ecowittMain": {
                const c = push(d, "weather", "Weather station", "ecowitt.html"), o = list.find(x => x.deviceTypeId === "ecowittOutdoor" && !silent(x));
                if (c.mute || (s.connectionStatus && s.connectionStatus !== "Live")) { c.state = "Not answering"; if (!c.tone) c.raise("later", "Its readings have stopped."); return; }
                c.state = "On";
                const t = o && num((o.states || {}).temperature);
                if (o && t !== null) c.row("Outside", t.toFixed(1) + "\u00b0" + (/f$/i.test(String(o.states.temperatureUnit || "")) ? "F" : "C")).row("Humidity", num(o.states.humidity) === null ? "" : Math.round(o.states.humidity) + "%");
                return;
            }
            case "levoitPurifier": {
                const c = push(d, "air", d.name, "levoit.html"), life = num(s.filterLife);
                if (c.mute) return;
                c.state = yes(s.onOffState) ? "On, " + String(s.mode || "running") : "Off";
                if (num(s.pm25) !== null) c.row("Fine dust", num(s.pm25) + " \u00b5g/m\u00b3");
                if (life !== null) { c.bar("Filter left", life, life + "%", life <= 10 ? "later" : ""); if (life <= 10) c.raise("later", "Its filter needs changing."); }
                return;
            }
            case "applianceMonitor": {
                const c = push(d, "washer", String(d.name).replace(/ Appliance Monitoring$/i, ""), roomHref(d, ctx)), w = num(s.currentWatts);
                if (c.mute) return;
                c.state = /^(running|finishing)$/.test(String(s.cycleState)) ? "Running" : "Not running";
                if (w && c.state === "Running") c.watts = w;
                if (num(s.cycleFinishedAt)) c.row("Last finished", clock(num(s.cycleFinishedAt), now));
                if (num(s.lastCycleCostGbp) > 0) c.row("Last wash cost", Math.round(num(s.lastCycleCostGbp) * 100) + "p");
                return;
            }
            case "coolingMonitor": {
                const c = push(d, "fridge", String(d.name).replace(/ Health$/i, ""), roomHref(d, ctx));
                if (c.mute) return;
                const well = !s.health || s.health === "ok" || /learn/i.test(String(s.health));
                c.state = s.runState === "running" ? "Cooling" : s.runState === "resting" ? "Resting" : "On";
                if (num(s.onPercentLast24h) !== null) c.row("Ran in the last day", Math.round(s.onPercentLast24h) + "% of the time");
                if (!well) c.raise("bad", cap(s.healthText || "It is not cooling as it usually does."));
                return;
            }
            }
        });
        (cameras || []).forEach((x, i) => {
            const c = begin("camera:" + i + ":" + x.name, "home", "camera", x.name + (/camera|doorbell/i.test(x.name) ? "" : " camera"));
            c.href = "cameras.html";
            c.state = { ok: "On", offline: "Not answering", retrying: "Asking again" }[x.state] || "Not looked at lately";
            if (x.at) c.row("Last picture", clock(x.at, now));
            if (x.state === "offline") c.raise("bad", "No picture has come from it" + since(x.at, now) + ".");
            out.push(c);
        });
        const order = ["battery", "charger", "heating", "lock", "garage", "camera", "weather", "air", "washer", "fridge"];
        return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
    }

    /* A thing that is known by its plug, or by the Wi-Fi: a television, a speaker, a freezer. */
    function thing(t, ctx) {
        const ids = (t.devices || []).length ? t.devices : t.plug ? [t.plug] : [], devs = ids.map(id => ctx.byId.get(id)).filter(Boolean), c = begin("thing:" + t.name, t.group, t.kind || "box", t.name);
        c.href = t.page || "";
        // What feeds it: whatever measures, or the plug, or else a relay. A door contact or a thermometer in the list says nothing of the power.
        const plug = ctx.byId.get(t.plug), meters = devs.filter(d => T().watts(d) !== null);
        const feeds = meters.length ? meters : plug ? [plug] : devs.filter(d => !/Sensor/.test(String(d.class || "")) && (d.states || {}).onOffState !== undefined);
        cost(c, feeds.map(d => d.id), ctx);
        const live = devs.filter(d => !silent(d)), fed = feeds.filter(d => !silent(d)), client = ctx.client(t.wifi || t.name), above = Math.max(STILL_W, ...fed.map(d => T().runsAbove(d)));
        const relays = live.filter(d => !/Sensor/.test(String(d.class || "")) && (d.states || {}).onOffState !== undefined);
        const isOff = d => no((d.states || {}).onOffState), off = (relays.length > 0 && relays.every(isOff)) || !!(plug && !silent(plug) && isOff(plug));
        if (off) { c.state = "Off at its plug"; c.watts = null; if (t.kind === "fridge") c.raise("bad", "It is switched off at its plug."); }
        else if (client && !live.length) c.state = "On the Wi-Fi";
        else if (ids.length && !devs.length) { c.state = "Not known"; c.note = "Indigo has no device with that number."; }
        else if (devs.length && !live.length) { c.state = "Not answering"; if (t.group !== "media") c.raise("later", "Indigo cannot reach it."); }
        else if (c.watts !== null) c.state = t.kind === "fridge" ? (c.watts >= above ? "Cooling" : "Resting") : c.watts >= above ? "On" : "Standing by";
        else if (client) c.state = "On the Wi-Fi";
        else c.state = devs.length ? "On" : "Not on the Wi-Fi";
        return wifiRow(c, client);
    }
    const MEDIA_KIND = n => (/\btv\b|television|projector/i.test(n) && !/apple|fire/i.test(n) ? "tv" : /sonos|pod|echo|speaker|sound|hi-?fi/i.test(n) ? "speaker" : "box");
    function things(ctx, setting) {
        const said = setting.things || [], taken = new Set(said.flatMap(t => t.devices || [])), out = said.map(t => thing(t, ctx));
        const names = new Set(said.flatMap(t => [flat(t.name), flat(t.wifi || t.name)]));
        const add = t => { if (!names.has(flat(t.name))) { names.add(flat(t.name)); out.push(thing({ group: "media", kind: MEDIA_KIND(t.name), ...t }, ctx)); } };
        ctx.list.filter(d => d.enabled !== false && !taken.has(d.id) && MEDIA.test(d.name) && (d.states || {}).onOffState !== undefined && T().watts(d) !== null)
            .forEach(d => add({ name: String(d.name).replace(/\s+(smart )?(plug|socket)$/i, ""), devices: [d.id] }));
        ctx.clients.filter(c => MEDIA.test(c.name) && !/\b(plug|socket)\b/i.test(c.name)).forEach(c => add({ name: c.name, wifi: c.name }));
        return out;
    }

    // ── the whole ─────────────────────────────────────────────────────────
    function read(got, now) {
        const list = got.list || [], m = got.machines, setting = (m && m.setting) || {};
        const clients = clientsOf(list), rooms = got.roomOf || (() => "");
        const ctx = { list: list.filter(d => d.enabled !== false), now, costs: got.costs || null, byId: new Map(list.map(d => [d.id, d])), clients, counted: new Set(), roomOf: rooms,
                      client: name => (name ? clients.find(c => flat(c.name) === flat(name)) || null : null) };
        const hide = new Set((setting.hide || []).map(flat));
        const all = [].concat(m ? computers(m, ctx) : [], got.list ? network(ctx) : [], got.list ? home(ctx, m && m.cameras) : [], got.list ? things(ctx, setting) : [])
            .filter(c => !hide.has(flat(c.name)));
        const rank = { bad: 0, later: 1 }, trouble = all.filter(c => c.tone).sort((a, b) => rank[a.tone] - rank[b.tone]);
        const groups = GROUPS.map(([key, name]) => ({ key, name, cards: all.filter(c => c.group === key && !c.tone), all: all.filter(c => c.group === key).length })).filter(g => g.cards.length);
        const missed = [m ? "" : "the computers", got.list ? "" : "Indigo\u2019s devices"].filter(Boolean);
        return { trouble, groups, count: all.length, missed, shown: all };
    }

    function answer(r, o) {
        o = o || {};
        if (!r || (!r.count && r.missed.length)) return o.err ? { title: "The devices could not be read.", line: cap(U().whyWords(o.err)) + ". This page asks again by itself.", tone: "" } : null;
        const bad = r.trouble.filter(c => c.tone === "bad").length, n = r.trouble.length, blank = r.shown.filter(c => c.state === "Not known").length;
        const title = !r.count ? "There is nothing to show yet."
            : bad ? (bad === 1 ? r.trouble[0].name + " needs attention." : many(bad, "device") + " need attention.")
            : n ? (n === 1 ? r.trouble[0].name + " is worth a look." : many(n, "device") + " are worth a look.")
            : r.missed.length || blank ? "Nothing wrong in what could be read." : "Every device is well.";
        const counts = GROUPS.map(([key, name]) => [r.shown.filter(c => c.group === key).length, name.toLowerCase()]).filter(x => x[0])
            .map(([k, name]) => ({ computers: many(k, "computer"), network: many(k, "network device"), home: many(k, "thing", "things") + " about the house", media: many(k, "media player") }[name]));
        const line = counts.length > 1 ? cap(counts.slice(0, -1).join(", ") + " and " + counts[counts.length - 1]) + "." : counts.length ? cap(counts[0]) + "." : "";
        const gap = r.missed.length ? cap(r.missed.join(" and ")) + (o.err ? " could not be read." : " are still being read.") : blank ? many(blank, "device") + (blank === 1 ? " is" : " are") + " not known just now." : "";
        return { title, line: [line, gap].filter(Boolean).join(" "), tone: bad ? "bad" : n ? "later" : "" };
    }

    /* "12 W now, about 7p a day": what is known of it. */
    function costWords(c) {
        const w = c.watts === null ? "" : (c.watts < 0.5 ? "0 W" : cap(T().words.watts(c.watts))) + " now";
        const p = c.perDay === null ? "" : c.perDay < 0.5 ? "under 1p a day" : "about " + (c.perDay < 99.5 ? Math.round(c.perDay) + "p" : "\u00a3" + (c.perDay / 100).toFixed(2)) + " a day";
        return cap([w, p].filter(Boolean).join(", "));
    }

    root.DevicesView = { read, answer, costWords, perDay, REPORT_OLD_S };
    if (typeof module !== "undefined" && module.exports) module.exports = root.DevicesView;
})(typeof window !== "undefined" ? window : globalThis);
