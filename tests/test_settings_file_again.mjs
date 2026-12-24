// Filename:    test_settings_file_again.mjs
// Description: A page whose settings file did not come says so and tries again
//              (config.js, F-196), on every page but Settings. Only Home did:
//              Heating opened without its timed boost and said nothing. The
//              pages' own markup and the shipped dashboards-auth.js, with a
//              made-up house and a clock the test turns.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_settings_file_again.mjs   (exit 0 = pass)
import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read, PAGES } from "./lib/page.mjs";

const COUNT = "dash_config_tries";
const TRYING = "The settings file could not be loaded, so parts of this page may be missing. Trying again.";
const STOPPED = "The settings file could not be loaded, so parts of this page may be missing. Press Reload.";
const never = () => new Promise(() => {});
// The two kinds of page: one with the frame's head, and one of the new look, whose title is in its answer.
const WITH_HEAD = '<body><header class="topbar"><div class="hdr-center"><h1>Plugs</h1></div><div class="hdr-right"></div></header><main class="main"></main></body>';
const NEW_LOOK = '<body><main class="d-page" id="content"><div class="d-wrap d-narrow" id="own"><h1>All shut</h1></div></main></body>';

/* A page as it stands when config.js has failed (or, missing: false, has come).
   `file` is what a later question for it is answered with; `used` is how many
   tries this browser tab has had already. */
async function page(name, { missing = true, file = 503, used, store, config, local, html = read(name) } = {}) {
    const p = await openPage(name, { html: html.replace(/<script[\s\S]*?<\/script>/g, ""), answer: what => (what === "config.js" ? p.file() : 404) });
    p.file = typeof file === "function" ? file : () => file;
    if (store) p.win.sessionStorage = store;
    if (config) p.win.INDIGO_CONFIG = config;
    if (local) p.win.localStorage = local;
    if (used) p.win.sessionStorage.setItem(COUNT, String(used));
    p.win.INDIGO_CONFIG_MISSING = missing || undefined;
    p.run(read("dashboards-auth.js"), "dashboards-auth.js");
    return Object.assign(p, {
        notes: () => p.all("[role=status]").map(n => n.words).filter(t => /settings file/.test(t)),
        times: () => p.asked.filter(a => a[0] === "config.js").length,
        count: () => p.win.sessionStorage.getItem(COUNT),
        does: type => p.doc.fire(p.doc.body, type),
    });
}

console.log("it says so, and asks for the file");
{
    const p = await page("heating.html", { file: { ok: 1 } });
    checkEq("in one line", p.notes(), [TRYING]);
    await p.pass(9000);
    checkEq("nothing is asked for ten seconds", [p.times(), p.went], [0, ""]);
    await p.pass(2000);
    checkEq("then the file is, and the page loads itself again once it is there", [p.times(), p.went, p.count()], [1, "reload", "1"]);
}
{
    const p = await page("heating.html");
    await p.press(p.button("Reload"));
    checkEq("Reload does it at once", p.went, "reload");
}
{
    const p = await page("heating.html");
    await p.pass(12000);
    checkEq("a file that is still not there does not load the page again", [p.times(), p.went, p.notes()], [1, "", [TRYING]]);
    await p.pass(24000);
    checkEq("three tries, and then what to do", [p.times(), p.went, p.notes()], [3, "", [STOPPED]]);
    await p.pass(600000);
    checkEq("and no more", [p.times(), p.went, p.count()], [3, "", "3"]);
}
{
    const p = await page("heating.html", { file: never });
    await p.pass(100000);
    checkEq("a house that never answers is given up on, and asked again", [p.times(), p.went, p.notes()], [3, "", [STOPPED]]);
    let n = 0;
    const q = await page("heating.html", { file: () => (++n < 3 ? new Error("no answer") : { ok: 1 }) });
    await q.pass(40000);
    checkEq("it is loaded again when the third one finds it", [q.times(), q.went], [3, "reload"]);
}

console.log("the tries are counted over the pages of one tab");
checkEq("two used: one left", await (async () => { const p = await page("money.html", { used: 2 }); await p.pass(90000); return [p.times(), p.notes()]; })(), [1, [STOPPED]]);
checkEq("three used: none", await (async () => { const p = await page("money.html", { used: 3 }); const at = p.notes(); await p.pass(90000); return [p.times(), at]; })(), [0, [STOPPED]]);
{
    const p = await page("money.html", { missing: false, used: 3 });
    checkEq("the file came: nothing is said, and the count starts again", [p.notes(), p.count()], [[], null]);
    await p.pass(60000);
    checkEq("and nothing is asked", [p.times(), p.went], [0, ""]);
}
{
    const shut = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
    const p = await page("money.html", { store: shut, file: { ok: 1 } }), at = p.notes();
    await p.pass(60000);
    checkEq("a browser that keeps nothing is not loaded again and again, and says what to do from the start", [p.times(), p.went, at], [0, "", [STOPPED]]);
    const full = { getItem: () => null, setItem() { throw new Error("full"); }, removeItem() {} }, q = await page("money.html", { store: full, file: { ok: 1 } });
    await q.pass(60000);
    checkEq("nor one that cannot write the count", [q.times(), q.went, q.notes()], [0, "", [STOPPED]]);
}

console.log("nothing is taken from under somebody");
for (const what of ["pointerdown", "keydown"]) {
    const p = await page("room.html", { file: { ok: 1 } });
    await p.pass(8000); p.does(what); await p.pass(8000);
    checkEq(`a ${what} puts it off`, [p.times(), p.went], [0, ""]);
    await p.pass(4000);
    checkEq("for ten seconds, no longer", [p.times(), p.went], [1, "reload"]);
}
{
    const p = await page("alerts.html", { file: { ok: 1 } });
    await p.set("#add-to", "somebody@example.com");
    await p.pass(120000);
    checkEq("a rule that is half typed is left alone", [p.times(), p.went, p.notes()], [0, "", [STOPPED]]);
    const q = await page("alerts.html", { file: { ok: 1 } });
    await q.press("#add-email");
    await q.pass(120000);
    checkEq("so is one with a box ticked", [q.times(), q.went, q.notes()], [0, "", [STOPPED]]);
}
{
    const p = await page("room.html", { file: { ok: 1 } });
    p.doc.hidden = true;
    await p.pass(120000);
    checkEq("a page nobody can see waits", [p.times(), p.went], [0, ""]);
    p.doc.hidden = false;
    await p.pass(2000);
    checkEq("until it is shown", [p.times(), p.went], [1, "reload"]);
}

console.log("where, and where not");
{
    const old = await page("plugs.html", { html: WITH_HEAD }), last = old.one("header.topbar").children.at(-1);
    checkEq("under the title, after all that the head has", [last.className, last.words], ["d-page", TRYING + " Reload"]);
    const p = await page("heating.html", { html: NEW_LOOK }), [line, own] = p.one("main").children;
    checkEq("above the answer where a page has no head, and as wide as that", [line.className, line.words, own.id], ["d-wrap d-narrow", TRYING + " Reload", "own"]);
    own.innerHTML = "<h1>One window is open</h1>";
    checkEq("the page's next reading does not take it away", p.notes(), [TRYING]);
}
{
    const p = await page("settings.html", { file: { ok: 1 } });
    await p.pass(60000);
    checkEq("not on Settings, which may hold something not saved", [p.notes(), p.times(), p.went], [[], 0, ""]);
    // Home has its own words and place, and asks for this itself: never both at once.
    const h = await page("index.html", { file: 503 });
    await h.pass(60000);
    checkEq("not by itself on Home", [h.notes(), h.times(), h.went], [[], 0, ""]);
    const told = [];
    h.win.DashSettingsFile.again(trying => told.push(trying));
    checkEq("Home is told that it is being tried", told, [true]);
    await h.pass(40000);
    checkEq("and when it is not any more", [h.times(), told.at(-1)], [3, false]);
}
{
    const having = fs.readdirSync(PAGES).filter(f => f.endsWith(".html") && read(f).includes('src="config.js"')), without = [];
    for (const f of having) if (!(await page(f)).notes().length) without.push(f);
    checkEq("every page that has the file says it, but those two", [without, having.length > 20], [["index.html", "settings.html"], true]);
}

console.log("what asks for the PIN, and what must stay on, are not forgotten meanwhile");
{
    const store = {}, kept = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const lists = p => [p.win.INDIGO_CONFIG.pinRequired, p.win.INDIGO_CONFIG.mustStayOn];
    const shown = async (config, missing) => { const p = await page("room.html", { missing, config, local: kept }); return lists(p); };
    checkEq("nothing kept yet: none that is known", await shown({}, true), [[], undefined]);
    checkEq("the file came", await shown({ pinRequired: [11, 12], mustStayOn: [40] }, false), [[11, 12], [40]]);
    checkEq("the next page has no file: as the last one said", await shown({}, true), [[11, 12], [40]]);
    checkEq("a file with neither takes them away", [await shown({}, false), await shown({}, true)], [[[], undefined], [[], []]]);
    for (const odd of ["{", "null", "7", '{"0":"x"}', '["x"]']) { store.dash_careful = odd; checkEq("what is not a list is left: " + odd, await shown({}, true), [[], undefined]); }
    const shut = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
    checkEq("a browser that keeps nothing goes on", lists(await page("room.html", { missing: false, config: { pinRequired: [5] }, local: shut })), [[5], undefined]);
}

done("the settings file did not come");
