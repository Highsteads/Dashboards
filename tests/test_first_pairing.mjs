// Filename:    test_first_pairing.mjs
// Description: A browser that holds no key asks the house for one. The question
//              counts as asked once it has been answered: most pages send such
//              a browser on to Home at once, which cuts the question off, and
//              Home used to take it as asked and show the form (3.109.0).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGES, "dashboards-auth.js"), "utf8");
const settle = () => new Promise(r => setImmediate(r));
const box = m => ({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } });

/* One page opened in one tab: `tab` and `kept` outlive it, as the browser's do. */
function open(tab, kept, answer) {
    const page = { asked: 0, reloads: 0, timers: [] };
    const ctx = {
        console, JSON, Object, String, Number, Date, Promise, Error, isFinite,
        location: { protocol: "http:", origin: "http://192.0.2.10:8176", hostname: "192.0.2.10", pathname: "/public/dashboards/active.html", reload: () => { page.reloads++; } },
        document: { title: "Dashboards", readyState: "complete", querySelector: () => null, addEventListener() {} },
        localStorage: box(kept), sessionStorage: box(tab), INDIGO_CONFIG: { baseURL: "http://192.0.2.10:8176" },
        setTimeout: (fn, ms) => { page.timers.push([fn, ms]); return page.timers.length; }, clearTimeout() {},
        fetch: () => { page.asked++; return answer; },
    };
    ctx.window = ctx;
    vm.runInContext(SRC, vm.createContext(ctx));
    return page;
}
const reply = o => Promise.resolve({ ok: true, json: async () => o });

{
    const tab = {}, kept = {};
    const left = open(tab, kept, new Promise(() => {}));           // sent on to Home before the answer came
    await settle();
    checkEq("asked, and not yet counted as asked", [left.asked, "dash_bootstrap_tried" in tab], [1, false]);
    const home = open(tab, kept, reply({ apiKey: "made-up" }));
    await settle(); await settle();
    checkEq("Home asks again, keeps the key and loads itself once", [home.asked, JSON.parse(kept.indigo_config).apiKey, home.reloads], [1, "made-up", 1]);
    checkEq("and with a key nobody asks", open(tab, kept, reply({})).asked, 0);
}
{
    const tab = {}, kept = {};
    const p = open(tab, kept, Promise.resolve({ ok: false, status: 403 }));
    await settle(); await settle();
    p.timers.filter(t => t[1] === 1500).forEach(t => t[0]());
    check("a house that says no is asked once in a tab", tab.dash_bootstrap_tried === "1" && !p.reloads);
    checkEq("not on the next page either", open(tab, kept, reply({ apiKey: "x" })).asked, 0);
}

done("first pairing");
