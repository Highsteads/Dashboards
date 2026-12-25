// Filename:    test_hub_attention.mjs
// Description: The hub's "needs a look" chip (v3.35.0). Devices in error, low
//              batteries, log errors, offline cameras and Home Insights used to
//              be two chips and two cards spread down the page; they are one
//              chip in the hero now, opening a list in place. This drives the
//              REAL attentionItems() and renderAttention() from index.html,
//              and the shared DashUI.swapImage() that cross-fades the camera
//              strip, which replaced its live streams.
// Author:      CliveS & Claude Opus 5.5
// Date:        23-09-2026
// Version:     1.0

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { houseContext, homeView } from "./lib/home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "index.html"), "utf8");

function extractFn(s, name) {
    const start = s.indexOf("function " + name + "(");
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = s.indexOf("{", start); j < s.length; j++) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") { depth--; if (!depth) return s.slice(start, j + 1); }
    }
    throw new Error("unterminated: " + name);
}

// The rules moved to home-view.js with the new Home page (3.109.0).
const items = homeView().attentionItems;

console.log("\nnothing wrong");
checkEq("no sources, nothing listed", items({}).length, 0);
checkEq("zero counts list nothing", items({ devices: { errors: 0, lowBatt: 0 }, log: { errors: 0 }, cams: { a: { state: "ok" } } }).length, 0);

console.log("\nthe camera service itself (24-09-2026)");
{
    // A health summary that has stopped being written, or was written while
    // go2rtc was down, used to leave the chip silent through a full outage.
    const down = items({ camService: "down" });
    checkEq("go2rtc down is one red item", [down.length, down[0] && down[0].level], [1, "bad"]);
    check("and says the camera service is not running", /camera service is not running/.test(down[0].title));
    const stale = items({ camService: "stale" });
    checkEq("a frozen summary is amber, not all well", [stale.length, stale[0] && stale[0].level], [1, "warn"]);
    checkEq("so is no summary at all", items({ camService: "unknown" }).length, 1);
    checkEq("a live service adds nothing", items({ camService: null, cams: { a: { state: "ok" } } }).length, 0);
}

console.log("\neach source speaks in words");
{
    const got = items({ devices: { errors: 1, lowBatt: 3 } });
    checkEq("one error and the batteries", got.length, 2);
    checkEq("an error is listed first and red", got[0].level, "bad");
    checkEq("singular", got[0].title, "1 device is reporting an error");
    checkEq("plural batteries", got[1].title, "3 batteries are running low");
    checkEq("low batteries are amber", got[1].level, "warn");
    checkEq("they open System health", got[0].href, "system-health.html");
    const named = items({ devices: { errors: 1, lowBatt: 2, errNames: ["Hall Lamp"], lowNames: ["Porch PIR", "Loft PIR"] } });
    checkEq("one device in error is named", named[0].title, "Hall Lamp is reporting an error");
    checkEq("two low batteries are listed by name", named[1].detail, "Porch PIR and Loft PIR. 20% or under in the last two days, or the device says so itself.");
    checkEq("two days are not claimed when they could not be read",
            items({ devices: { lowBatt: 2, lowNames: ["Porch PIR", "Loft PIR"], lowPast: false } })[0].detail,
            "Porch PIR and Loft PIR. 20% or under, or the device says so itself.");
    const one = items({ devices: { lowBatt: 1, lowNames: ["Porch PIR"] } });
    checkEq("one low battery is named", one[0].title, "The battery in Porch PIR is running low");
    // With its figures it says how low, not the rule that put it on the list. battery: the lowest that stood in two days.
    const low = (...list) => { const l = list.map(([name, battery, now]) => ({ name, battery, now })), [x] = items({ devices: { lowBatt: l.length, lowNames: l.map(i => i.name), lowItems: l } }); return x.detail; };
    checkEq("how low it is", low(["Porch PIR", 20, 20]), "At 20%. Change it soon.");
    checkEq("a little back up in the warm is still low", low(["Porch PIR", 14, 18]), "At 18%. Change it soon.");
    checkEq("one that reads well now was low", low(["Porch PIR", 20, 35]), "It was down to 20% in the last two days, and reads 35% now. Change it soon.");
    checkEq("no figure, only its own warning", low(["Porch PIR", null, null]), "The device says so itself. Change it soon.");
    checkEq("nor is a good figure given for one that says it is low", low(["Porch PIR", null, 80]), "The device says so itself. Change it soon.");
    checkEq("each with its own", low(["Porch PIR", 18, 18], ["Loft PIR", 20, 41], ["Shed PIR", null, null]), "Porch PIR 18%, Loft PIR down to 20% and Shed PIR by its own warning.");
    checkEq("four are not listed", low(["a", 1, 1], ["b", 2, 2], ["c", 3, 3], ["d", 4, 4]), "20% or under in the last two days, or the device says so itself.");
    const many = items({ devices: { errors: 4, errNames: ["a", "b", "c", "d"] } });
    checkEq("four are counted, not listed", many[0].title, "4 devices are reporting an error");
    checkEq("names that do not match the count are not trusted",
            items({ devices: { errors: 2, errNames: ["a"] } })[0].title, "2 devices are reporting an error");
}
{
    // 3.115.0: the rows are counted, by the rule that Alerts has (logNews, test_log_news.mjs).
    const settled = k => ({ level: "error", [k]: true, source: "Settled", message: "ignore me" });
    const got = items({ log: { errors: 3, rows: [...["muted", "recovered", "explained", "accepted"].map(settled),
        { level: "error", muted: false, source: "Z-Wave", message: "timeout" }, { level: "error", source: "Web Server", message: "gone" }] } });
    checkEq("log errors counted, without what is settled", got[0].title, "2 errors in the Indigo log");
    checkEq("the worst row that is news is quoted", got[0].detail, "Z-Wave: timeout");
    checkEq("nothing but settled ones is nothing to look at", items({ log: { errors: 1, rows: [settled("accepted")] } }).length, 0);
    checkEq("a log that was not read lists nothing: the checks say so", items({ log: null }).length, 0);
    checkEq("they open Alerts", got[0].href, "alerts.html");
}
{
    const one = items({ cams: { "cam1": { state: "offline" }, "cam2": { state: "retrying" } }, camNames: { cam1: "Drive" } });
    checkEq("only offline counts, never retrying", one.length, 1);
    checkEq("one camera is named", one[0].title, "The Drive camera is not answering");
    const two = items({ cams: { a: { state: "offline" }, b: { state: "offline" }, c: { state: "offline" } },
                        camNames: { a: "Drive", b: "Garden", c: "Patio" } });
    checkEq("several are counted", two[0].title, "3 cameras are not answering");
    checkEq("and joined with and", two[0].detail, "Drive, Garden and Patio.");
    checkEq("an unnamed camera shows its host", items({ cams: { h9: { state: "offline" } } })[0].title,
            "The h9 camera is not answering");
}
{
    const ins = { ok: true, insights: [{ level: "warn", title: "Hall battery falling", detail: "fast" },
                                       { level: "info", title: "Lounge warm", detail: "2 degrees up" }] };
    const got = items({ insights: ins });
    checkEq("insights listed", got.length, 2);
    checkEq("a warning insight is amber", got[0].level, "warn");
    checkEq("an unusual-but-fine insight is info", got[1].level, "info");
    checkEq("still building lists nothing", items({ insights: { ok: true, building: true, insights: [{ title: "x" }] } }).length, 0);
}
{
    const got = items({ devices: { errors: 1, lowBatt: 1 }, log: { errors: 1, rows: [{ level: "error", source: "Web Server", message: "gone" }] }, cams: { a: { state: "offline" } },
                        insights: { ok: true, insights: [{ level: "info", title: "i", detail: "" }] } });
    checkEq("worst first: every red before any amber",
            got.map(i => i.level).join(","), "bad,bad,bad,warn,info");
}

console.log("\nthe pill and its list");
{
    const h = houseContext(Date.now());
    const look = h.el("look"), sum = h.el("look-s"), list = h.el("look-u");
    look.querySelector = sel => (sel === "summary" ? sum : list);
    const cls = new Set();
    look.classList = { toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } };
    const draw = (code = "") => h.run(`${code}; _lastUpdate = Date.now(); renderThings(__D, [], Date.now())`);
    h.ctx.__D = [];
    draw("_bootAt = Date.now()");
    check("with nothing wrong there is no pill, and no All well claimed before the checks answer", look.hidden);
    draw("_heavyStarted = true; _bootAt = Date.now() - 31000");
    check("checks that never answer are said, not passed over", !look.hidden && /Not everything checked/.test(sum.innerHTML)
          && cls.has("h-quiet") && /Not checked just now/.test(list.innerHTML), list.innerHTML);
    h.ctx.__D = [{ id: 1, name: "Hall Lamp", enabled: true, errorState: "no ack", states: {} },
                 { id: 2, name: "Porch Plug", enabled: true, errorState: "no ack", states: {} }];
    draw();
    check("it counts what needs a look", /1 thing to look at/.test(sum.innerHTML) && !cls.has("h-quiet"), sum.innerHTML);
    check("rows link to where the detail is, a fault in red words",
          /<li><a href="system-health\.html"><span class="d-b d-bad">/.test(list.innerHTML), list.innerHTML);
    check("the two are named", /Hall Lamp and Porch Plug\./.test(list.innerHTML));
    h.ctx.__D = [];
    draw("LOWBATT = { ok: true, threshold: 25, items: [{ name: 'Porch PIR' }, { name: 'Loft PIR' }] }; _attAt.battery = Date.now()");
    check("the server's list is shown by name, with its threshold",
          /Porch PIR and Loft PIR\. 25% or under in the last two days/.test(list.innerHTML), list.innerHTML);
    draw("LOWBATT.history = false");
    check("and without its two days when the server could not read them",
          /Porch PIR and Loft PIR\. 25% or under, or the device/.test(list.innerHTML), list.innerHTML);
    h.ctx.__D = [{ id: 3, name: "<img src=x>", enabled: true, errorState: "no ack", states: {} }];
    draw("LOWBATT = null");
    check("a device's name is escaped", !list.innerHTML.includes("<img") && list.innerHTML.includes("&lt;img"));
}

console.log("\nan old low-battery list is shown but not vouched for");
{
    const run = async (reply) => {
        const c = { console, asked: [], renderAttention() {}, document: { hidden: false },
            setTimeout: (f, ms) => { c.asked.push(ms); return 1; } };
        vm.createContext(c);
        vm.runInContext(`let LOWBATT = null, _battRecheck = null; const _attAt = { battery: 5 };
            const LOWBATT_OLD_SEC = ${(src.match(/LOWBATT_OLD_SEC\s*=\s*(\d+)/) || [0, 0])[1]};
            const _msg = async () => (${JSON.stringify(reply)});
            async ${extractFn(src, "_refreshBatteries")}
            globalThis.go = async () => { await _refreshBatteries(); await _refreshBatteries();
                return { at: _attAt.battery, list: LOWBATT }; };`, c);
        const out = await c.go();
        return { ...out, asked: c.asked };
    };
    const old = await run({ ok: true, items: [], ageSec: 601 });
    checkEq("over ten minutes old is not counted as checked", old.at, 0);
    check("it is still shown", !!old.list);
    checkEq("and asked for again in 20 seconds, once", old.asked.join(","), "20000");
    const fresh = await run({ ok: true, items: [], ageSec: 599 });
    check("a list under ten minutes old counts", fresh.at > 5);
    checkEq("with no extra ask", fresh.asked.length, 0);
}

console.log("\nthe old cards and chips are gone");
check("no insights card", !/id="insights-card"/.test(src));
check("no log card", !/id="logwatch-card"/.test(src));
check("no separate low-battery or in-error chips", !/low battery`\)|in error`\)/.test(src));
check("camera health is polled, once a minute", /setInterval\(_refreshCamHealth, 60 \* 1000\)/.test(src));

console.log("\nDashUI.swapImage cross-fades, and falls back cleanly");
{
    const ui = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
    const mkEl = (tag) => ({ tag, style: {}, children: [], parentNode: null, attrs: {}, listeners: {},
        isConnected: true, className: "",
        setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || (k === "src" ? this.src : null); },
        addEventListener(t, f) { this.listeners[t] = f; },
        appendChild(n) { n.parentNode = this; this.children.push(n); },
        removeChild(n) { this.children = this.children.filter(x => x !== n); n.parentNode = null; } });
    let reduced = false, loadOk = true;
    const raf = [];
    const w = {
        document: { createElement: mkEl, documentElement: {} },
        matchMedia: () => ({ matches: reduced }),
        getComputedStyle: el => ({ position: el.pos || "static", objectFit: "cover" }),
        requestAnimationFrame: f => raf.push(f),
        setTimeout: (f) => 0,
        Image: function () { const self = this; setTimeout(() => (loadOk ? self.onload : self.onerror)(), 0);
                             Object.defineProperty(self, "src", { set(v) { self._s = v; }, get() { return self._s; } }); },
    };
    w.window = w;
    const c = { window: w, self: w, globalThis: w, console, navigator: {}, location: { hostname: "x" } };
    Object.assign(c, w);
    vm.createContext(c);
    vm.runInContext(ui, c);
    const DashUI = c.DashUI || w.DashUI;
    check("exported", typeof DashUI.swapImage === "function");
    const flush = () => { while (raf.length) raf.shift()(); };

    const parent = mkEl("div"); parent.pos = "relative";
    const img = mkEl("img"); img.src = "old.jpg"; img.attrs.src = "old.jpg"; img.parentElement = parent;
    const badge = mkEl("span"); parent.appendChild(badge);            // drawn after the picture
    img.insertAdjacentElement = (where, n) => { n.parentNode = parent; parent.children.unshift(n); };
    const p = DashUI.swapImage(img, "new.jpg");
    await new Promise(r => setTimeout(r, 5));
    checkEq("the next frame is laid over the old one", parent.children.length, 2);
    check("straight after the picture, under the badge", parent.children[1] === badge);
    checkEq("it starts transparent", parent.children[0].style.cssText.includes("opacity:0"), true);
    checkEq("the old frame is still showing", img.src, "old.jpg");
    const second = await DashUI.swapImage(img, "newer.jpg");
    checkEq("a frame arriving mid-fade is skipped, not stacked", second, false);
    flush();                                  // double rAF -> fade in
    checkEq("then fades in", parent.children[0].style.opacity, "1");
    parent.children[0].listeners.transitionend();
    checkEq("the base takes the new frame", img.src, "new.jpg");
    flush();                                  // overlay leaves one frame later
    checkEq("and the overlay goes, one <img> at rest", parent.children.length, 1);
    checkEq("resolves true", await p, true);

    reduced = true;
    const img2 = mkEl("img"); img2.src = "a.jpg"; img2.attrs.src = "a.jpg"; img2.parentElement = parent;
    checkEq("reduced motion swaps straight away", await DashUI.swapImage(img2, "b.jpg"), true);
    checkEq("with no overlay", parent.children.length, 1);
    checkEq("and the new frame showing", img2.src, "b.jpg");

    loadOk = false; reduced = false;
    let rejected = false;
    await DashUI.swapImage(img2, "missing.jpg").catch(() => { rejected = true; });
    check("a frame that will not load rejects, so the caller can fall back", rejected);
    checkEq("and the old frame stays", img2.src, "b.jpg");
}

done();
