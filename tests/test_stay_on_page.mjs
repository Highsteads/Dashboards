// Filename:    test_stay_on_page.mjs
// Description: The Settings card "Must stay on" (3.110.0): what it ticks when
//              nobody has said anything, what a save then sends, and that a
//              device the user has unticked stays unticked. The whole page is
//              opened, with made-up answers from the house. What the server
//              does with it is in test_stay_on.py.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_stay_on_page.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { open, words, settle } from "./lib/syspage.mjs";

const PLUGS = [
    { id: 90, name: "Fridge Plug", itself: true }, { id: 11, name: "Kettle Plug", itself: false },
    { id: 17, name: "Chest <Freezer>", itself: true }, { id: 12, name: "Oxygen Plug", itself: false },
];
const page = async (said, plugs = PLUGS, more, hash = "") => {
    const config = Object.assign({ ownKey: 1 }, said === undefined ? {} : { mustStayOn: said });
    return open("settings.html", { hash, config: { baseURL: "http://192.0.2.10:8176" }, answers: {
        getDashboardsConfig: Object.assign({ ok: true, source: "store", rev: "17.5", config, thermostats: [], folders: [], actionGroups: [],
            devices: [{ id: 5, name: "Tank Heater", folder: "" }] }, plugs === null ? {} : { stayOnDevices: plugs }, more),
        saveDashboardsConfig: { ok: true, refreshed: true } } });
};
const list = (p, id) => (p.el(id) ? p.el(id).querySelectorAll("label") : []).map(l => (l.querySelector("input").checked ? "[x] " : "[ ] ") + words(l));
const box = (p, id) => p.all("#stay-on .so-item").find(b => b.dataset.id === String(id));
const tick = async (p, id, on) => { const b = box(p, id); b.checked = on; await b.fire("change"); };
const save = async p => { await p.el("save-btn").click(); await settle(); return p.sent.filter(m => m[0] === "saveDashboardsConfig").pop()[1].config; };
const leaves = p => { let asks = false; for (const f of p.win.listeners.beforeunload) f({ preventDefault() { asks = true; } }); return !asks; };

console.log("nobody has said anything: the plugin's own answer is ticked");
{
    const p = await page();
    checkEq("the ones that say so themselves come first, ticked", list(p, "stay-on-first"), ["[x] Fridge Plug", "[x] Chest <Freezer>"]);
    checkEq("every other plug is one press away, unticked", list(p, "stay-on-rest"), ["[ ] Kettle Plug", "[ ] Oxygen Plug"]);
    check("in a fold that starts shut", p.el("stay-on-rest").closest("details") && !p.el("stay-on-rest").closest("details").open);
    check("the card has a heading of its own", words(p.el("stay-on")).startsWith("Must stay on"));
    check("and nothing is there to lose", leaves(p));
    checkEq("a save sends no choice, because none was made", (await save(p)).mustStayOn, {});
}

console.log("a link that names the card opens at it");
{
    const p = await page(undefined, PLUGS, undefined, "#stay-on");
    checkEq("once the cards are there", p.el("stay-on").scrolled, 1);
    const was = p.el("stay-on");
    await p.el("raw-from").click();
    await p.el("raw-apply").click();
    check("the page has been drawn again", p.el("stay-on") && p.el("stay-on") !== was);
    checkEq("and a later drawing moves nothing", p.el("stay-on").scrolled, undefined);
    checkEq("a link to no card, or to none, does nothing", [(await page(undefined, PLUGS, undefined, "#no-such")).el("stay-on").scrolled, (await page()).el("stay-on").scrolled], [undefined, undefined]);
}

console.log("a tick and an untick");
{
    const p = await page();
    await tick(p, 12, true);
    await tick(p, 90, false);
    check("the page knows there is something to lose", !leaves(p));
    checkEq("only what the user has said is sent", (await save(p)).mustStayOn, { 12: true, 90: false });
}
{
    const p = await page({ 12: true, 90: false });
    checkEq("both are there again, one ticked and one not", list(p, "stay-on-first"), ["[ ] Fridge Plug", "[x] Chest <Freezer>", "[x] Oxygen Plug"]);
    checkEq("a save of something else leaves them as they are", (await save(p)).mustStayOn, { 12: true, 90: false });
    await tick(p, 12, false);
    await tick(p, 90, true);
    checkEq("taking both back leaves nothing said", (await save(p)).mustStayOn, {});
}

console.log("a choice outlives a change of name");
{
    const plugs = [{ id: 12, name: "Fridge Plug", itself: true }, { id: 90, name: "Lamp Plug", itself: false }];
    const p = await page({ 12: true, 90: false }, plugs);
    checkEq("said before the device said so itself: kept", (await save(p)).mustStayOn, { 12: true, 90: false });
}

console.log("a device that is no plug, or has gone");
{
    const p = await page({ 5: true, 8: true, 9: false });
    checkEq("ticked ones are still drawn, by name where there is one", list(p, "stay-on-first").slice(2), ["[x] Tank Heater", "[x] Device 8 (no longer in Indigo)"]);
    await tick(p, 8, false);
    checkEq("unticking one drops it, and an unticked one not listed is kept", (await save(p)).mustStayOn, { 5: true, 9: false });
}

console.log("a house with none, and a plugin that does not say");
{
    const p = await page(undefined, []);
    check("words, not an empty card", /Nothing so far\./.test(words(p.el("stay-on"))) && !p.el("stay-on").querySelector("details"));
    check("a save says nothing of it", !("mustStayOn" in await save(p)));
    const q = await page({ 12: true }, null);
    checkEq("what is stored rides through a list that did not come", (await save(q)).mustStayOn, { 12: true });
    for (const junk of ["7", [7], null]) {
        const r = await page(junk);
        checkEq(`a stored ${JSON.stringify(junk)} is read as nothing said`, list(r, "stay-on-first"), ["[x] Fridge Plug", "[x] Chest <Freezer>"]);
    }
}
done("must stay on, Settings");
