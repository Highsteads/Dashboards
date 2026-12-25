/* Filename:    health-view.js
 * Description: The words and rows of Health (system-health.html). Pure: the
 *              plugin's replies go in, with the time, and plain words come out.
 *              No document, no fetch, no clock of its own, and never HTML: the
 *              page escapes what it draws.
 *
 *                HealthView.read(d, now)        everything systemHealth says:
 *                    { title, tone, line, missed, needs, more, low,
 *                      mac, runs, setup, usual, quiet, census, technical }
 *                HealthView.automation(d, now, heardAt)  what activityFeed says of
 *                    the schedules and triggers, or null when it could not be read.
 *                    heardAt is this device's time when d came: with d.now it
 *                    gives the house's own time, whatever this device's clock says
 *                HealthView.answer(read, state) what stands at the head of the
 *                    page: the reading, or why there is none or an old one
 *
 *              tone is "bad" (something is wrong), "later" (worth a look) or "".
 *              A part that could not be read is never nought of anything: it is
 *              named in `missed`, and then the head does not say that all is well.
 *              What is as it should be (out with somebody, off with its machine,
 *              told that it may be offline) is never counted as a fault.
 *              Needs, loaded first: dashboards-nav.js, dashboards-ui.js,
 *              dashboards-controls.js (DashTile.words).
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const DISK_LOW = 80, DISK_BAD = 90;        // per cent full
    const BUSY = 0.7, BUSY_BAD = 1.5;          // work waiting per core over 15 minutes: one busy minute is nothing
    const DAY = 86400000, GONE = 120000;

    const cap = t => { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); };
    const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + "s"}`;
    const known = v => typeof v === "number" && isFinite(v);
    const since = (s, now) => root.DashTile.words.since(s * 1000, now);

    /* "1.6 TB", "512 GB", "4.1 GB", "300 MB". Nought is said by whoever asks. */
    function size(gb) {
        if (gb >= 999.5) return String(+(gb / 1000).toFixed(1)) + " TB";
        if (gb >= 9.95) return Math.round(gb) + " GB";
        return gb >= 0.95 ? String(+gb.toFixed(1)) + " GB" : gb >= 0.0095 ? Math.round(gb * 100) * 10 + " MB" : "less than 10 MB";
    }

    /* "Sunday 20 December, 11:24am" on the house's clock. A year that is not
       this one goes after the date and before the time (F-199). */
    function bootWords(epochS) {
        const ms = epochS * 1000, d = root.DashUI.houseDate(ms);
        return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }).replace(",", "")
            + (root.DashUI.yearTail ? root.DashUI.yearTail(d.getFullYear()) : "") + ", " + root.DashNav.clockWords(ms, ms);
    }
    function forWords(ms) {
        const min = Math.max(1, Math.round(ms / 60000));
        return min < 60 ? many(min, "minute") : min < 48 * 60 ? many(Math.floor(min / 60), "hour") : many(Math.floor(min / 1440), "day");
    }
    /* The Mac's own words, "2 days,  7:09", where it did not say when it started. */
    const upWords = t => String(t || "").replace(/\s+/g, " ").replace(/(\d+):(\d\d)/, (m, h, mm) => `${many(+h, "hour")} ${many(+mm, "minute")}`);

    // ── what may be said of a battery and of a silence ───────────────────
    /* What the low-battery list may claim. Two days are spoken for only when two
       days could be read. */
    function lowBattWords(dev) {
        const pct = dev.low_batt_pct || 20, past = dev.low_batt_history !== false;
        // One battery's history may have been read and another's not: a reading
        // that is listed from earlier is not one of "now".
        const earlier = (dev.low_battery || []).some(b => typeof b.now === "number" && b.now > pct);
        return { span: `${pct}% or less${past ? " in the last two days" : earlier ? "" : " now"}`,
                 none: past ? `Every battery device has stayed above ${pct}% for the last two days.`
                            : `Every battery device is above ${pct}% now. The last two days could not be looked up.` };
    }
    // The list holds the lowest reading of the last two days.
    const battWords = b => (b.battery == null ? "Low" : `${b.battery}%` + (typeof b.now === "number" && b.now !== b.battery ? `, reads ${b.now}% now` : ""));

    /* A device that does not answer, as What's on says it (F-173). usual: why the
       server takes that for no news (health_mixin.py, _usual_silence), or nothing.
       silent: a door or window sensor that is past the owner's limit. */
    function silentWords(d, now) {
        const at = d.last ? " since " + since(d.last, now) : "";
        const none = d.silent ? "Not heard from" + at : at ? "No answer" + at : "Not answering";
        return d.usual === "machine" ? "Off" + at + ". Normal when the machine is off."
             : d.usual === "told"    ? none + ". Its offline alerts are switched off."
             : d.usual === "away"    ? "Out of contact while someone is away" : none;
    }

    // ── the parts ────────────────────────────────────────────────────────
    const missing = part => !part || !!part.error;
    const crashed = p => p.running === false && p.pluginEnabled !== false;
    const disabled = p => p.pluginEnabled === false;
    /* Its devices are on and it is not running: nobody can say whether they answer. */
    const unheard = p => p.running === false && p.enabled > 0;
    /* How busy the Mac has been: the load over 15 minutes for each core. */
    function busyOf(mac) {
        const load = mac.load || [], per = load.length === 3 && mac.cores ? load[2] / mac.cores : null;
        return per === null ? null : { tone: per >= BUSY_BAD ? "bad" : per >= BUSY ? "later" : "",
            say: per >= BUSY_BAD ? "Very busy for the last 15 minutes" : per >= BUSY ? "Busy" : "Not very" };
    }
    const diskTone = pct => (pct >= DISK_BAD ? "bad" : pct >= DISK_LOW ? "later" : "");
    const MEMORY = { normal: ["Normal", ""], elevated: ["Getting short", "later"], high: ["Very short", "bad"] };
    const cameraFault = svc => (!svc.cameras ? "" : svc.go2rtc_failing ? "keeps" : !svc.go2rtc || !svc.proxy ? "down" : "");

    function read(d, now) {
        d = d || {};
        const mac = d.mac || {}, dev = d.devices || {}, svc = d.services || {}, st = d.storage || {};
        const disk = mac.disk || {}, ram = mac.ram || {}, busy = busyOf(mac), memory = MEMORY[ram.pressure];
        const noMac = missing(d.mac), noDev = missing(d.devices) || dev.total == null, noSvc = missing(d.services);
        const plugins = dev.by_plugin || [], owner = id => (plugins.find(p => p.plugin === id) || {}).name || id || "";

        // What could not be read, in sentences.
        const missed = [];
        if (noMac) missed.push("The Mac's own figures could not be read.");
        else {
            if (!known(disk.used_pct)) missed.push("The disk could not be measured.");
            if (!memory) missed.push("The memory could not be measured.");
            if (!busy) missed.push("How busy the Mac is could not be measured.");
        }
        if (noDev) missed.push("The devices could not be read.");
        if (noSvc) missed.push("What runs these pages could not be checked.");
        if (d.setup && d.setup.error) missed.push("The setup could not be checked.");

        // What needs a look, a row for each, worst first. `kind` is for the head of the page.
        const needs = [], add = (kind, tone, name, sub, say, id) => needs.push({ kind, tone, name, sub, say, id: id == null ? kind : kind + "-" + id });
        const errors = dev.in_error || [], silent = dev.not_answering || [], low = dev.low_battery || [];
        if (!noDev) {
            plugins.filter(crashed).forEach(p => add("plugin", "bad", p.name || p.plugin, many(p.count || 0, "device"), "Stopped", p.plugin));
            errors.filter(e => !e.usual).forEach(e => add("error", "bad", e.name, owner(e.plugin), cap(e.error), e.id));
        }
        const camera = noSvc ? "" : cameraFault(svc);
        if (camera) add("camera", "bad", "Camera video", "Dashboards", camera === "keeps" ? "It keeps stopping" : "Not running");
        if (!noMac && known(disk.used_pct) && diskTone(disk.used_pct)) add("disk", diskTone(disk.used_pct), "Space on the Mac", "", `${Math.round(disk.used_pct)}% full`);
        if (!noMac && memory && memory[1]) add("memory", memory[1], "Memory on the Mac", "", memory[0]);
        if (!noDev) {
            silent.filter(s => !s.usual).forEach(s => add("silent", "later", s.name, owner(s.plugin), silentWords(s, now), s.id));
            low.forEach(b => add("battery", "later", b.name, owner(b.plugin), "Battery " + battWords(b).replace(/^Low$/, "low"), b.id));
        }
        // A Mac that is only busy, with nothing else wrong, is told at the head and is no row.
        const mild = !noMac && !!busy && busy.tone === "later";
        if (!noMac && busy && busy.tone) add("busy", busy.tone, "The Mac", "", busy.say === "Busy" ? "Busy for the last 15 minutes" : busy.say);
        const history = missing(d.storage) ? null : st.history;
        if (history && history.quiet_days > 0) add("history", "later", "The history", "SQL Logger", `Nothing has been written for ${many(history.quiet_days, "day")}`);
        const setup = setupOf(d.setup);
        // A camera service that is down is one fault, not two, and so is a history that has stopped.
        const told = needs.map(n => n.name);
        const failed = setup ? setup.rows.filter(r => r.tone && !told.includes(r.name)) : [];
        failed.forEach(r => add("setup", "later", r.name, "The plugin's setup", r.say, r.name));
        const onlyBusy = mild && needs.length === 1;
        if (onlyBusy) needs.pop();
        needs.sort((a, b) => (a.tone === "bad" ? 0 : 1) - (b.tone === "bad" ? 0 : 1));

        // A list is cut at 50 by the server, and its count is not.
        const beyond = (list, total, usual) => (known(total) ? Math.max(0, total - (usual || 0) - list.filter(x => !x.usual).length) : 0);
        const more = noDev ? {} : { error: beyond(errors, dev.in_error_count, dev.in_error_usual), silent: beyond(silent, dev.not_answering_count, dev.not_answering_usual), battery: beyond(low, dev.low_battery_count) };
        const count = kind => needs.filter(n => n.kind === kind).length + (more[kind] || 0);

        const out = { missed, needs, more: Object.values(more).reduce((t, n) => t + n, 0), low: needs.some(n => n.kind === "battery") ? `A battery is called low ${dev.low_batt_history !== false ? "when it has been " : ""}at ${lowBattWords(dev).span}.` : "" };
        Object.assign(out, head(needs, count, missed, plugins.some(unheard)));
        if (onlyBusy) out.title += ". The Mac is busy";
        const parts = [noMac ? "" : "the Mac", noDev ? "" : many(plugins.filter(p => p.running != null).length, "plugin"),
                       noDev ? "" : many(dev.enabled == null ? dev.total : dev.enabled, "device")].filter(Boolean);
        out.line = parts.length ? "Checked: " + parts.join(", ").replace(/, ([^,]*)$/, " and $1") + "." : "";
        out.mac = noMac ? null : macRows(mac, disk, ram, onlyBusy ? { ...busy, tone: "" } : busy, memory, now);
        out.runs = runsRows(svc, noSvc);
        out.setup = setup;
        out.usual = noDev ? [] : errors.filter(e => e.usual).map(e => ({ name: e.name, sub: owner(e.plugin), say: cap(e.error) }))
            .concat(silent.filter(s => s.usual).map(s => ({ name: s.name, sub: owner(s.plugin), say: silentWords(s, now) })));
        out.quiet = noDev ? null : quietOf(dev, owner);
        out.census = noDev ? null : censusOf(dev, plugins, count);
        out.technical = technical(d, mac, ram, svc, st, noMac, noSvc);
        return out;
    }

    /* The answer, in a few words. One kind of fault is named; several are counted.
       part: a plugin with devices was switched off on purpose, so not everything runs. */
    function head(needs, count, missed, part) {
        const SAY = {
            plugin: n => `${many(n, "plugin")} ${n === 1 ? "has" : "have"} stopped`, error: n => `${many(n, "device")} ${n === 1 ? "is" : "are"} in error`,
            camera: () => "The cameras' video " + (needs.some(x => x.say === "It keeps stopping") ? "keeps stopping" : "has stopped"),
            disk: n => (needs.some(x => x.kind === "disk" && x.tone === "bad") ? "The Mac is nearly out of space" : "The Mac is getting short of space"),
            memory: n => (needs.some(x => x.kind === "memory" && x.tone === "bad") ? "The Mac is very short of memory" : "The Mac is getting short of memory"),
            busy: n => (needs.some(x => x.kind === "busy" && x.tone === "bad") ? "The Mac has been very busy for 15 minutes" : "The Mac is busy"),
            silent: n => `${many(n, "device")} ${n === 1 ? "is" : "are"} not answering`,
            battery: n => (n === 1 ? "One battery is running low" : `${n} batteries are running low`),
            history: () => "The history is not being written", setup: n => (n === 1 ? "One part of the setup needs a look" : `${n} parts of the setup need a look`),
        };
        const bad = needs.filter(n => n.tone === "bad"), these = bad.length ? bad : needs;
        if (!these.length && part) return { title: missed.length ? "Nothing that could be checked needs a look" : "Nothing needs a look", tone: "" };
        if (!these.length) return { title: missed.length ? "Everything that could be checked is well" : "Everything is running", tone: "" };
        const kinds = [...new Set(these.map(n => n.kind))], all = kinds.reduce((t, k) => t + count(k), 0);
        return { tone: bad.length ? "bad" : "later", title: kinds.length === 1 ? SAY[kinds[0]](all) : bad.length ? `${all} things are wrong` : `${all} things need a look` };
    }

    function macRows(mac, disk, ram, busy, memory, now) {
        const up = mac.boot_epoch ? `${bootWords(mac.boot_epoch)}, ${forWords(now - mac.boot_epoch * 1000)}` : "";
        return {
            space: known(disk.free_gb) && known(disk.total_gb) ? { say: `${size(disk.free_gb)} free of ${size(disk.total_gb)}`, pct: disk.used_pct, tone: diskTone(disk.used_pct) } : null,
            memory: known(ram.used_gb) && known(ram.total_gb) ? { say: (memory ? memory[0] + ", " : "") + `${Math.round(ram.used_gb)} of ${Math.round(ram.total_gb)} GB`, pct: ram.used_pct, tone: memory ? memory[1] : "" } : null,
            rows: [["How busy", busy ? busy.say : "Not measured", busy ? busy.tone : ""],
                   ram.swap_used_mb ? ["Memory kept on the disk", size(ram.swap_used_mb / 1024), ""] : null,
                   up ? ["Up since", up, ""] : mac.uptime_text ? ["Up for", upWords(mac.uptime_text), ""] : null].filter(Boolean),
        };
    }

    const FAILING = "It has not stayed up for ten minutes in any of its last few starts. The plugin tries again every ten minutes. Its line in Indigo's event log names the file that may say why.";
    function runsRows(svc, unread) {
        if (unread) return { unread: "It could not be checked.", rows: [], note: "" };
        const fault = cameraFault(svc);
        return { unread: "", note: fault === "keeps" ? FAILING : "", rows: [svc.plugin_version ? ["Dashboards", svc.plugin_version, ""] : null]
            .concat(svc.cameras ? [["Camera video", fault === "keeps" ? "Keeps stopping" : fault ? "Not running" : "Running", fault && "bad"], ["Cameras", String(svc.cameras), ""]]
                : [["Cameras", "None are set up", ""]]).filter(Boolean) };
    }

    /* The setup check, a row for each thing. A plugin before 3.115.0 sends none. */
    function setupOf(s) {
        if (!s || s.error || !Array.isArray(s.checks)) return null;
        return { count: `${s.passed} of ${s.of}`, ok: s.passed === s.of,
                 rows: s.checks.map(c => ({ name: c.label, say: c.say, tone: !c.ok && !c.optional ? "later" : "" })) };
    }

    function quietOf(dev, owner) {
        const list = dev.stale || [], total = dev.stale_count || 0, pct = dev.low_batt_pct || 20;
        return { count: total, say: `Nothing heard for ${many(dev.stale_hours || 48, "hour")} or more.`, more: Math.max(0, total - list.length),
            rows: list.map(s => ({ name: s.name, sub: owner(s.plugin), ago: s.age_hours >= 48 ? many(Math.round(s.age_hours / 24), "day") + " ago" : many(Math.round(s.age_hours), "hour") + " ago",
                battery: s.battery != null ? s.battery + "%" : s.alarm ? "Low" : "", tone: s.battery != null ? (s.battery <= pct ? "later" : "") : s.alarm ? "later" : "" })) };
    }

    /* What may be said of the devices that are in no list. Those that are as
       expected are counted out first, and a device whose plugin is not running
       is never said to answer. */
    function answering(dev, plugins, count) {
        const usual = (list, total) => (known(total) ? total : (list || []).filter(x => x.usual).length);
        const expected = usual(dev.in_error, dev.in_error_usual) + usual(dev.not_answering, dev.not_answering_usual);
        const out = plugins.filter(unheard), lost = out.reduce((t, p) => t + p.enabled, 0);
        const claims = [count("error") ? "" : "no device reports an error",
                        count("silent") ? "" : `every ${count("error") ? "other " : ""}device${lost ? " whose plugin is running" : ""} is answering`].filter(Boolean);
        return [!claims.length ? "" : expected ? `Apart from the ${expected} expected, ${claims.join(" and ")}.` : claims.map(c => cap(c) + ".").join(" "),
                !lost ? "" : `${many(lost, "device")} ${lost === 1 ? "belongs" : "belong"} to ${out.length === 1 ? "a plugin that is" : "plugins that are"} not running, so nobody can say whether ${lost === 1 ? "it answers" : "they answer"}.`]
            .filter(Boolean).join(" ");
    }
    function censusOf(dev, plugins, count) {
        // Indigo leaves a device that was never configured out of its list and in
        // its count: what is still missing once those marked not used are counted.
        const unused = dev.not_used || 0, unset = (dev.known || 0) - (dev.total || 0) - unused;
        const well = [answering(dev, plugins, count), count("battery") ? "" : lowBattWords(dev).none];
        const stopped = plugins.filter(crashed).length, off = plugins.filter(disabled).length;
        const all = dev.total || 0, idle = dev.disabled || 0, are = n => (n === 1 ? "is" : "are");
        return { count: plugins.length,
            say: [`${many(all, "device")} ${are(all)} set up` + (!idle ? "." : all === 1 ? ", and it is switched off." : `, and ${idle} of them ${are(idle)} switched off.`),
                unused ? `${unused} more ${are(unused)} marked not used.` : "", unset > 0 ? `${unset} more ${are(unset)} not set up yet.` : ""].filter(Boolean).join(" "),
            well: well.filter(Boolean).join(" "),
            state: [stopped ? `${stopped} stopped` : "", off ? `${off} switched off` : ""].filter(Boolean).join(", "),
            rows: plugins.map(p => ({ name: p.name || p.plugin, devices: (p.enabled || 0) === (p.count || 0) ? String(p.count || 0) : `${p.enabled || 0} of ${p.count} on`, tone: crashed(p) ? "bad" : "",
                state: p.running === true ? "Running" : p.running === false ? (disabled(p) ? "Off" : "Stopped") : "" })) };
    }

    function technical(d, mac, ram, svc, st, noMac, noSvc) {
        const rows = [], put = (name, say) => { if (say) rows.push([name, say]); };
        if (!noMac) {
            put("The Mac's name", mac.hostname);
            put("Load over 1, 5 and 15 minutes", (mac.load || []).length === 3 ? mac.load.map(x => Number(x).toFixed(2)).join(", ") + (mac.cores ? ` on ${many(mac.cores, "core")}` : "") : "");
            if (ram.swap_used_mb != null) put("Swap", ram.swap_used_mb ? `${size(ram.swap_used_mb / 1024)} of ${size((ram.swap_total_mb || 0) / 1024)} in use` : "None in use");
            put("Indigo", mac.indigo ? mac.indigo + (mac.api ? `, API ${mac.api}` : "") : "");
            put("macOS", mac.macos ? mac.macos + (mac.arch ? `, ${mac.arch}` : "") : "");
            put("Python", mac.python);
        }
        if (!noSvc && svc.cameras) {
            put("go2rtc, the camera video", svc.go2rtc_failing ? "Keeps stopping" : svc.go2rtc ? "Running" : "Not running");
            put("The way to it, port 8177", svc.proxy ? "Listening" : "Not listening");
        }
        const files = [], h = st.history;
        if (missing(d.storage)) return { rows, files, unread: "The sizes of the server's files could not be read." };
        const kept = h ? (h.backend === "postgresql" ? "In PostgreSQL" : h.backend === "sqlite" && known(h.gb) ? size(h.gb) : "None is kept") : st.sql_history_gb ? size(st.sql_history_gb) : "";
        if (kept) files.push(["The history, kept by SQL Logger", kept]);
        if (known(st.logs_total_gb)) files.push(["The Logs folder in all", size(st.logs_total_gb)]);
        // The history's own file is the first line already.
        (st.top_items || []).filter(i => !(kept && /^indigo_history\.sqlite$/.test(i.name))).forEach(i => files.push([i.name, size(i.gb)]));
        return { rows, files, unread: "" };
    }

    // ── the schedules and triggers ───────────────────────────────────────
    function inWords(min) {
        if (!known(min)) return "";
        if (min < 1) return "now";
        const h = Math.floor(min / 60), m = min % 60;
        return h >= 48 ? "in " + many(Math.round(min / 1440), "day") : "in " + [h ? many(h, "hour") : "", m && h < 12 ? many(m, "minute") : ""].filter(Boolean).join(" ");
    }
    /* null when the plugin could not read them: that is not "0 schedules". */
    function automation(d, now, heardAt) {
        const au = d && d.automation, c = au && au.counts;
        if (!au || au.error || !c) return null;
        const off = (c.schedules_off || 0) + (c.triggers_off || 0);
        const house = known(d.now) && known(heardAt) ? d.now * 1000 + (now - heardAt) : now, listed = au.next || [];
        // One whose time went by over two minutes ago has run, or will not: it is not coming up.
        const next = listed.filter(s => !s.epoch || s.epoch * 1000 > house - GONE).map(s => ({ name: s.name,
            when: s.epoch ? root.DashNav.clockWords(s.epoch * 1000, house, true) : s.when || "", in: inWords(s.epoch ? Math.round((s.epoch * 1000 - house) / 60000) : s.in_min) }));
        return {
            count: `${many(c.schedules || 0, "schedule")} and ${many(c.triggers || 0, "trigger")}` + (off ? `, ${off} of them switched off` : ""),
            next, none: next.length ? "" : listed.length ? "All that were listed have had their time. The list is asked for again every minute." : "No schedule has a time to run.",
            watchers: (au.watchers || []).map(w => ({ name: w.name, sub: "" })),
            off: (au.disabled || []).map(o => ({ name: o.name, sub: cap(o.kind) })),
            // A label that is all figures may be a code itself: it is never shown.
            codes: (au.codes || []).map(k => ({ name: k.person + (k.label && /[a-z]/i.test(k.label) && k.label !== k.person ? ", " + k.label : ""), sub: "Keypad code", end: "Slot " + k.slot })),
        };
    }

    // ── what stands at the head of the page ──────────────────────────────
    /* state: { now, heardAt, err, every: 30, oldMs }. heardAt is when the house last
       answered, err why the last question failed, or null. */
    function answer(r, state) {
        const err = state.err, ui = root.DashUI, says = err ? cap(ui.whyWords(err)) + "." : "";
        // Nothing old is shown as new beside a key that is no longer good.
        if (ui.keyRefused(err)) return { state: "refused", tone: "later", title: says, line: "", note: "" };
        if (!r) return err ? { state: "none", tone: "later", title: "No reading yet.", line: `${says} This page asks again every ${state.every} seconds.`, note: "" } : { state: "waiting", tone: "", title: "", line: "Waiting for the first reading.", note: "" };
        const missed = r.missed.join(" ");
        if (!err) return { state: "live", tone: r.tone, title: r.title + ".", line: r.line, note: missed };
        const plain = /did not answer\.$/.test(says);
        const late = state.now - state.heardAt > state.oldMs;
        const old = ui.oldWords(err, state.heardAt, state.now, late && !plain);
        return { state: "old", tone: late ? "later" : r.tone, title: late ? (plain ? "The house is not answering." : says) : r.title + ".",
                 line: late ? `Before that: ${r.title.charAt(0).toLowerCase() + r.title.slice(1)}.` : r.line, note: [old, missed].filter(Boolean).join(" ") };
    }

    const API = { read, automation, answer, tools: { size, bootWords, upWords, forWords, inWords, lowBattWords, silentWords, busyOf } };
    root.HealthView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
