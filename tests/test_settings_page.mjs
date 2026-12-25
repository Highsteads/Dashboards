// Filename:    test_settings_page.mjs
// Description: The Settings page itself (3.115.0): the sentence at the top, the
//              list of parts and the address of each, the bar that is there
//              only while something is not saved, what a Save sends once and
//              what it says of every answer, a save made elsewhere, Undo, the
//              text of all the settings, the question before leaving, and what
//              a guest, a new house and a house that does not answer see. That
//              what nobody touched goes back as it came is in
//              test_settings_same_bytes.mjs.
//              Made-up devices and values throughout.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_settings_page.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL, EMPTY, GONE, clone, asCame, text, settle, failed, words } from "./lib/settings-house.mjs";

const GATE = failed("the Dashboards plugin is restarting", 0, { sent: false });
/* A tap on a link, as the browser makes one: true when the page let it go. */
const tap = async (p, href, more) => { let kept = false; const a = Object.assign(p.doc.createElement("a"), { href }); if (more && more.target) a.target = more.target; p.body.appendChild(a); await a.fire("click", Object.assign({ preventDefault() { kept = true; } }, more)); return !kept; };
const closes = p => { let asks = false; for (const f of p.win.listeners.beforeunload) f({ preventDefault() { asks = true; } }); return asks; };
const stop = t => t.replace(/ \./g, ".");                 // a full stop after a link stands against it
const line = p => stop(words(p.el("ans-line")));
const current = p => p.all("#parts-list a").filter(a => a.hasAttribute("aria-current")).map(a => a.dataset.key);
const seen = p => p.all("#parts > section").filter(s => !s.hidden).map(s => s.id);
const wide = on => ({ matchMedia: q => ({ matches: on && /min-width:1100px/.test(q), addEventListener() {}, addListener() {} }) });

console.log("the parts");
const KEYS = ["favourites", "picture", "links", "name", "rooms", "scenes", "cameras", "stay-on", "runs-above", "fed-by", "sensors", "money", "device-names-part", "guests", "pin", "experts"];
{
    const p = await settings();
    // Find reads this list for the names of the settings: names and addresses only.
    const parts = p.win.SettingsForm.PARTS;
    checkEq("one list names them, in order", parts.map(x => x.key), KEYS);
    check("each with a name and a group, and nothing of what it holds", parts.every(x => x.name && x.group && Object.keys(x).every(k => ["key", "name", "group"].includes(k))), JSON.stringify(parts[0]));
    checkEq("the page lists every one, each a link to its own address", p.all("#parts-list a").map(a => a.getAttribute("href")), KEYS.map(k => "#" + k));
    checkEq("in groups", p.all("#parts-list h2").map(h => h.textContent), ["Home", "The house", "Things", "Money and people", "For experts"]);
    checkEq("a row says what the part holds", ["favourites", "picture", "links", "name", "rooms", "scenes", "cameras", "stay-on", "runs-above", "fed-by", "sensors", "money", "device-names-part"].map(k => p.holds(k)),
            ["7 tiles", "Drive", "2 links", "The Mill", "3 rooms, 2 with settings of their own", "2 left off", "3 cameras, 2 on Home", "1 has no switch", "2 things", "1 meter", "1 thermostat left out, a sensor is silent after 30 hours", "Filled in", "2 names"]);
    checkEq("everything is in the page, one part at a time", [p.all("#parts > section").map(s => s.id), seen(p)], [KEYS, ["favourites"]]);
    const e = await settings(EMPTY, { reply: { devices: [], actionGroups: [], folders: [], roomFoldersEffective: [], thermostats: [], meterDevices: [], stayOnDevices: [] } });
    checkEq("a house without the things has no row for them, and their address still opens", [e.all("#parts-list a").map(a => a.dataset.key).filter(k => ["stay-on", "runs-above", "fed-by"].includes(k)), await (async () => { await e.at("#fed-by"); return seen(e); })()], [[], ["fed-by"]]);
    const said = words(e.el("parts"));
    check("and every empty list has its sentence", ["There are no device folders in Indigo.", "There are no thermostats in Indigo.", "There are no scenes in Indigo.", "None yet. A camera needs its address and its make.", "None yet. A favourite is a tile at the top of Home"].every(w => said.includes(w)));
    for (const key of ["fed-by", "runs-above"]) { await e.at("#" + key); check(`also ${key}, where nothing measures its power`, words(e.el(key)).includes("Nothing yet. Once Indigo has a plug that measures its power, you can choose it here."), words(e.el(key))); }
    await e.at("#money");
    check("and the years of the quote are asked for in full", words(e.el("money")).includes("Years the quote said it would take to pay for itself"), words(e.el("money")));
}

console.log("\nan address of its own for each");
for (const [hash, key] of [["#cameras", "cameras"], ["#stay-on", "stay-on"], ["#runs-above", "runs-above"], ["#fed-by", "fed-by"]]) {
    const p = await settings(FULL, { hash });
    checkEq(`settings.html${hash} opens on it`, [p.el("settings").className, seen(p), current(p)], ["d-wrap at-part", [key], [key]]);
}
{
    const p = await settings(FULL, { hash: "#nothing", extra: wide(false) });
    checkEq("an address nobody knows is the list", [p.el("settings").className, current(p)], ["d-wrap at-list", []]);
    checkEq("and nothing takes the keyboard while the page is opening", p.doc.activeElement === p.body || p.doc.activeElement == null, true);
    await p.at("#rooms");
    checkEq("a row leads to the part, and its title has the keyboard", [seen(p), p.doc.activeElement.id, p.doc.activeElement.getAttribute("aria-level")], [["rooms"], "t-rooms", "1"]);
    checkEq("with the way back above it", [p.el("to-list").getAttribute("href"), words(p.el("to-list"))], ["#", "Settings"]);
    await p.at("");
    checkEq("Back leads to the list, and to the row you came from", [p.el("settings").className, p.doc.activeElement.dataset.key], ["d-wrap at-list", "rooms"]);
    const m = await settings(FULL, { extra: wide(true) });
    checkEq("on a Mac the first part is open beside the list, under the page's own title", [seen(m), current(m), m.el("t-favourites").hasAttribute("aria-level")], [["favourites"], ["favourites"], false]);
    checkEq("moving about asks the house for nothing but the settings, once", [p, m].map(x => x.sent.map(s => s[0])), [["getDashboardsConfig"], ["getDashboardsConfig"]]);
}

console.log("\nthe sentence at the top");
{
    let give; const late = new Promise(r => { give = r; });
    const p = await settings(FULL, { before: win => { const ask = win.DashUI.message; win.DashUI.message = async (n, q) => { await late; return ask(n, q); }; } });
    checkEq("waiting: words for a screen reader, no bar, and nothing to save", [line(p), p.bar(), p.el("save-bar").hidden], ["Waiting for the settings.", "", true]);
    await p.save();
    checkEq("a Save now would write nothing over what has not been read", p.saves().length, 0);
    give(); await settle();
    checkEq("then", [p.title(), line(p), p.el("save-bar").hidden], ["Everything here is saved.", "What the pages show, for every screen in the house. This screen\u2019s own look is under This screen.", true]);
    await p.type("#site-name-in", "Another");
    checkEq("one part changed", [p.title(), line(p), p.holds("name"), p.bar(), p.buttons()], ["One part changed, not saved yet.", "Name of the house. The pages use what was saved last until you press Save.", "Changed, not saved", "One part changed", ["Undo changes", "Save"]]);
    await p.type("#silent-hours", "9"); await p.type("#home-picture", "none");
    checkEq("three", [p.title(), line(p), p.bar()], ["3 parts changed, not saved yet.", "Picture at the top, Name of the house and Heating and sensors. The pages use what was saved last until you press Save.", "3 parts changed"]);
}
checkEq("a store nobody has saved", await (async () => { const p = await settings(EMPTY, { reply: { rev: "" } }); return [p.title(), p.holds("rooms"), p.one("#rooms details").open]; })(), ["Nothing has been saved here yet.", "3 rooms", true]);
{
    const p = await settings(FULL, { answers: { getDashboardsConfig: failed("HTTP 503", 503) } });
    checkEq("the house does not answer: why, one thing to press, and no empty form", [p.title(), line(p), words(p.el("ans-more")), p.el("save-bar").hidden, p.el("both").hidden, p.el("parts").innerHTML],
            ["The settings could not be read.", "The Dashboards plugin is restarting.", "Try again", true, true, ""]);
    p.answers.getDashboardsConfig = GATE;
    await p.press("#again-btn");
    checkEq("the gate's own words where it has some", line(p), "The Dashboards plugin is restarting.");
    check("nothing is there to lose", await tap(p, "index.html") && !p.asked.length && !closes(p));
    p.answers.getDashboardsConfig = { ok: true, source: "store", rev: "1", config: clone(FULL), devices: [] };
    await p.press("#again-btn");
    checkEq("and when it answers the form is there", [p.title(), p.el("both").hidden, p.all("#parts-list a").length > 9], ["Everything here is saved.", false, true]);
}
{
    const p = await settings(FULL, { config: { baseURL: "", apiKey: "" }, store: { dash_guest: "made-up" } });
    checkEq("a guest is told, asks for nothing and is not sent away", [p.title(), line(p), words(p.el("ans-more")), p.el("both").hidden, p.el("save-bar").hidden, p.sent.length, p.went], ["This page needs the house\u2019s own key.", "A guest\u2019s device cannot see it.", "Home", true, true, 0, []]);
    const n = await settings(FULL, { config: { baseURL: "", apiKey: "" } });
    checkEq("a browser with no key goes to be paired, and Settings is the page it comes back to", [n.went, n.sent.length], [["index.html"], 0]);
}

console.log("\nSave");
{
    const p = await settings(FULL, { hash: "#name" });
    let answer;
    const message = p.win.DashUI.message;
    p.win.DashUI.message = (n, q) => n === "saveDashboardsConfig" ? (p.sent.push([n, clone(q)]), new Promise((yes, no) => { answer = { yes, no }; })) : message(n, q);
    const btn = p.el("save-btn");
    await p.type("#site-name-in", "Another");
    btn.focus();
    let going = btn.click(); await settle();
    checkEq("red and saying so until the house answers, with the keyboard still on it", [btn.has("d-waiting"), btn.textContent, p.doc.activeElement === btn, p.buttons(), p.el("parts").inert], [true, "Saving", true, ["Saving"], true]);
    btn.click(); await settle();
    checkEq("a second press on its way sends nothing", p.saves().length, 1);
    checkEq("it sends the whole of the settings, with the mark they came with", [Object.keys(p.saves()[0]), p.saves()[0].rev, text(p.saves()[0].config) === text(Object.assign(asCame(FULL), { siteName: "Another" }))], [["config", "rev"], "17.5", true]);
    p.kept.config.siteName = "Another"; p.kept.rev = "18.5";
    answer.yes({ ok: true, refreshed: true }); await going; await settle();
    checkEq("then it is quiet again and says what happened", [btn.has("d-waiting"), btn.textContent, p.bar(), p.buttons(), p.title(), p.el("site-name-in").value, seen(p)], [false, "Save", "Saved. The pages use it now.", [], "Everything here is saved.", "Another", ["name"]]);
    checkEq("the settings are read again, for the plugin tidies what it is given", p.sent.map(s => s[0]), ["getDashboardsConfig", "saveDashboardsConfig", "getDashboardsConfig"]);
    let n = 0;
    const press = async end => {
        await p.type("#site-name-in", "Name " + (++n));
        going = btn.click(); await settle();
        if (!(end instanceof Error)) p.kept.config = clone(p.last());
        answer[end instanceof Error ? "no" : "yes"](end); await going; await settle();
        return p.bar();
    };
    checkEq("and the next Save has the new mark", [await press({ ok: true, refreshed: true }), p.saves().at(-1).rev], ["Saved. The pages use it now.", "18.5"]);
    checkEq("a camera that was changed", await press({ ok: true, refreshed: true, cameraRestartNeeded: true }), "Saved. The change to the cameras needs the Dashboards plugin restarted.");
    checkEq("a camera that waits for the login", await press({ ok: true, refreshed: true, cameraLoginWithheld: ["192.0.2.30"] }), "Saved. The pages use it now. 192.0.2.30 will be asked for pictures without the camera login until you press Save under Plugins, Dashboards, Configure on the Mac, then restart the plugin.");
    checkEq("what the plugin left out is named", await press({ ok: true, refreshed: true, dropped: ["link: Router"] }), "Saved. The pages use it now. Left out, as the pages could not use it: link: Router.");
    checkEq("the pages could not be rebuilt", await press({ ok: true, refreshed: false, refreshError: "config.js: disk full" }), "Saved, but the pages could not be updated (config.js: disk full). Restart the Dashboards plugin.");
    for (const lost of [failed("HTTP 503", 503), failed("no answer from the plugin (timed out)"), failed("network error: Load failed")])
        checkEq(`no answer (${lost.message}): it may or may not be saved, and Save can be pressed again`, [await press(lost), p.buttons(), p.el("save-no").getAttribute("role")], [(lost.status === 503 ? "The Dashboards plugin is restarting" : "The house did not answer") + ", so this may not be saved. Press Save again.", ["Undo changes", "Save"], "alert"]);
    checkEq("the gate's own words", await press(GATE), "Not saved: the Dashboards plugin is restarting.");
    checkEq("a key that is refused", await press(failed("HTTP 401", 401)), "Not saved: the house refused this device's key.");
    checkEq("the plugin's own words", await press(Object.assign(failed("vendor of Porch is not one of the makes", 400), { sent: true })), "Not saved: vendor of Porch is not one of the makes.");
    checkEq("nothing typed was lost by any of them", p.el("site-name-in").value, "Name " + n);
}
{
    const p = await settings(FULL, { hash: "#name" });
    await p.type("#runs-above .runs-watts", "0");
    await p.save();
    checkEq("a box that cannot be used: the page goes to it, says so, and sends nothing", [p.saves().length, p.bar(), p.win.location.hash.replace("#", ""), seen(p), p.doc.activeElement === p.one("#runs-above .runs-watts"), p.doc.activeElement.getAttribute("aria-invalid")],
            [0, "Not saved. Give Boiler plug whole watts from 1 to 3000.", "runs-above", ["runs-above"], true, "true"]);
    await p.type("#runs-above .runs-watts", "25");
    checkEq("put right, the words go", [p.bar(), p.doc.activeElement.hasAttribute("aria-invalid")], ["One part changed", false]);
    await p.type("#fed-by .fedby-parent", "");
    await p.save();
    checkEq("half a pair", p.bar(), "Not saved. Choose both meters in each row under Meters fed by other meters, or remove the row.");
    await p.type("#fed-by .fedby-parent", "105"); await p.save();
    checkEq("a meter fed by itself", p.bar(), "Not saved. Kettle cannot be fed by itself.");
}
{
    const p = await settings(FULL);
    await p.type("#pin .s-find", "Twin");
    await p.save();
    checkEq("a name that two devices have is refused in words, and never dropped", [p.saves().length, p.bar()], [0, "Not saved. 2 devices are called \u201cTwin\u201d. Choose one from the list."]);
    await p.type("#pin .s-find", "A thing nobody has"); await p.save();
    checkEq("nor one that nobody has", [p.saves().length, p.bar()], [0, "Not saved. No device is called \u201cA thing nobody has\u201d."]);
    await p.type("#pin .s-find", "Twin, Loft"); await p.save();
    checkEq("with its folder it is found", p.last().pinRequired, [107, 102, 111]);
}

console.log("\nsaved elsewhere since this page was opened");
{
    const stale = Object.assign(failed("the settings have changed since this page was opened", 409), { body: { ok: false, stale: true } });
    const p = await settings(FULL, { hash: "#name", says: () => true, save: (q, kept) => { if (q.rev !== kept.rev) throw stale; return { ok: true, refreshed: true }; } });
    await p.type("#site-name-in", "Mine");
    p.kept.rev = "19.0"; p.kept.config.siteName = "Theirs"; p.kept.config.runsAbove = {};
    await p.save();
    checkEq("nothing typed is lost, and there are two ways on", [p.bar(), p.buttons(), p.el("site-name-in").value], ["The settings were changed elsewhere since this page was opened. Yours are still here.", ["Take the new ones", "Look at both"], "Mine"]);
    await p.press("#both-btn");
    checkEq("Look at both: where the two differ, in words", stop(words(p.el("differ").querySelector("ul"))), "Name of the house. Here: Mine. Saved elsewhere: Theirs. What counts as running. Here: 2 things. Saved elsewhere: None yet.");
    checkEq("over the text of yours", [seen(p), JSON.parse(p.el("raw-json").value).siteName], [["experts"], "Mine"]);
    await p.press("#new-btn");
    checkEq("Take the new ones asks, and then the page is theirs", [p.asked.at(-1), p.el("site-name-in").value, p.title(), p.bar()], ["Take the settings as they are now, and lose what you changed here?", "Theirs", "Everything here is saved.", ""]);
    await p.type("#site-name-in", "Mine again"); await p.save();
    checkEq("and the next Save goes", [p.last().siteName, p.saves().at(-1).rev, p.bar()], ["Mine again", "19.0", "Saved. The pages use it now."]);
}
{
    // The answer to the last Save was lost on the way: the store has what this page sent.
    const stale = Object.assign(failed("changed", 409), { body: { stale: true } });
    const p = await settings(FULL, { save: () => { throw stale; } });
    await p.type("#site-name-in", "Mine");
    p.kept.rev = "19.0"; p.kept.config.siteName = "Mine";
    await p.save();
    checkEq("what is stored is what was sent, so it is saved, and nobody is asked", [p.bar(), p.title()], ["Saved. The pages use it now.", "Everything here is saved."]);
}
{
    // The same with a PIN typed: what is stored never says whether a PIN went in, so nobody is told that it is saved.
    const stale = Object.assign(failed("changed", 409), { body: { stale: true } });
    const p = await settings(FULL, { save: () => { throw stale; } });
    await p.type("#site-name-in", "Mine"); await p.type("#sec-pin", "made-up-7391");
    p.kept.rev = "19.0"; p.kept.config.siteName = "Mine";
    await p.save();
    checkEq("with a PIN typed it is never called saved, and what cannot be told is said", [/^Saved/.test(p.bar()), p.bar().includes("This page cannot tell whether the PIN is")], [false, true]);
}

console.log("\nUndo");
{
    let says = false;
    const p = await settings(FULL, { says: () => says });
    await p.type("#site-name-in", "Another"); await p.press(p.all("#rooms .s-row summary")[0]); await p.press(p.all("#favourites .s-row summary")[0]); await p.press(p.rows("favourites")[0].querySelector(".s-del"));
    await p.press("#undo-btn");
    checkEq("asked, with the parts named, and no is no", [p.asked, p.el("site-name-in").value], [["Undo what you changed in Favourites and Name of the house?"], "Another"]);
    says = true;
    await p.press("#undo-btn");
    checkEq("yes: as it was", [p.el("site-name-in").value, p.rows("favourites").length, p.title(), p.el("save-bar").hidden, p.sent.map(s => s[0])], ["The Mill", 7, "Everything here is saved.", true, ["getDashboardsConfig"]]);
    check("a row that was open is open still, and the keyboard is not lost", p.all("#rooms .s-row details")[0].open && p.doc.activeElement.id === "ans-title", p.doc.activeElement && p.doc.activeElement.id);
}

console.log("\nrows that move");
{
    const p = await settings(FULL), names = () => p.rows("favourites").map(r => r.querySelector(".s-name").textContent);
    const row = async n => (await p.openRow(p.rows("favourites")[n]));
    const one = (await row(0)).querySelector(".s-down");
    checkEq("every button says what it acts on", ["s-up", "s-down", "s-del"].map(c => p.rows("favourites")[0].querySelector("." + c).getAttribute("aria-label")), ["Move Lamp up", "Move Lamp down", "Remove Lamp"]);
    await p.press(one);
    checkEq("down moves it down one, and the keyboard goes with it", [names().slice(0, 3), p.doc.activeElement === one], [["Mains", "Lamp", "All off"], true]);
    await p.press(p.rows("favourites")[1].querySelector(".s-up")); await p.press(p.rows("favourites")[0].querySelector(".s-up"));
    checkEq("up moves it up, and the first stays where it is", names().slice(0, 3), ["Lamp", "Mains", "All off"]);
    await p.press(p.rows("favourites")[0].querySelector(".s-del"));
    checkEq("Remove leaves the keyboard on the next row", [names().slice(0, 2), p.doc.activeElement === p.rows("favourites")[0].querySelector("summary")], [["Mains", "All off"], true]);
    await p.type((await row(0)).querySelector(".fav-label"), "Volts");
    checkEq("a new label is the row's name at once", [names()[0], p.rows("favourites")[0].querySelector(".s-del").getAttribute("aria-label")], ["Volts", "Remove Volts"]);
}
{
    const p = await settings(FULL, { files: {} }), asks = [], ask = p.win.fetch;
    p.win.fetch = (u, q) => { asks.push(u); return ask(u, q); };
    await p.at("#rooms"); await p.at("#favourites");
    const none = asks.length, li = await p.openRow(p.rows("favourites")[1]), at = c => li.querySelector(".fav-" + c);
    checkEq("a reading whose list never came is the one shown, with its two limits", [at("reading").value, at("warnbelow").value, at("warnbelow").closest("label").hidden], ["voltage", "210", false]);
    await p.type(at("reading"), "");
    check("a plain switch has no limits to set", at("warnbelow").closest("label").hidden);
    checkEq("the house is asked for a device's readings only when its row is opened", [none, asks], [0, ["/v2/api/indigo.devices/104"]]);
}
{
    const p = await settings(FULL), before = p.sent.length;
    await p.openAll();
    await p.type("#scene-find", "film"); await p.type("#scene-find", "");
    checkEq("opening, folding and finding send nothing and change nothing", [p.sent.length, p.win.SettingsForm.changed(), p.el("save-bar").hidden], [before, [], true]);
    await p.type("#scene-find", "film");
    checkEq("Find a scene leaves the folders that hold it, open", p.all("#scenes .s-folder").filter(d => !d.hidden).map(d => [d.dataset.folder, d.open]), [["Hall", true], ["Loft", true]]);
}

console.log("\nleaving with changes that are not saved");
{
    let says = false;
    const p = await settings(FULL, { says: () => says });
    check("nothing changed: no question from the page or the browser", await tap(p, "index.html") && !p.asked.length && !closes(p));
    await p.type("#site-name-in", "Another name");
    check("a change, and the answer is no: the page stays", !await tap(p, "index.html") && p.asked.length === 1);
    checkEq("in these words", p.asked[0], "You have changes that are not saved. Leave this page and lose them?");
    check("another part of the page, a tab of its own and one opened beside it ask nothing", await tap(p, "#cameras") && await tap(p, "http://192.0.2.1/", { target: "_blank" }) && await tap(p, "index.html", { metaKey: true }) && p.asked.length === 1);
    check("closing or going back: the browser asks", closes(p));
    says = true;
    check("the answer is yes: it goes, and the browser does not ask again", await tap(p, "index.html") && !closes(p) && p.asked.length === 2);
    for (const f of p.win.listeners.pageshow) f();
    check("coming back to it with the change still there: asked again", closes(p));
    await p.type("#site-name-in", FULL.siteName);
    check("put back as it was: nothing to lose", !closes(p));
}
for (const [what, change] of [["a favourite moved", async p => p.press((await p.openRow(p.rows("favourites")[0])).querySelector(".s-down"))], ["a tick", p => p.type(p.all("#scenes .s-item")[0], !p.all("#scenes .s-item")[0].checked)],
                              ["half a row", p => p.type("#fed-by .fedby-parent", "")], ["words in the text that are not in the form", p => { p.el("raw-json").value += " "; return p.el("raw-json").fire("input"); }]]) {
    const p = await settings(FULL);
    await change(p);
    check(`${what} counts as a change`, closes(p) && !p.el("save-bar").hidden);
}

console.log("\nthe text of all the settings");
{
    const p = await settings(FULL, { hash: "#experts" }), raw = () => p.el("raw-json"), first = p.el("parts").children[0];
    await p.type("#site-name-in", "Half typed");
    const apply = async t => { raw().value = t; await p.press("#raw-apply"); return [!p.el("raw-no").hidden, raw().value === t, p.el("site-name-in").value, p.el("parts").children[0] === first]; };
    checkEq("text that is not finished changes nothing on the page, is still there, and says so", [await apply("{ bad"), /^That text is not finished: /.test(p.el("raw-no").textContent)], [[true, true, "Half typed", true], true]);
    checkEq("nor does text that is not a set of settings", [await apply("[]"), await apply("5"), await apply("null")], Array(3).fill([true, true, "Half typed", true]));
    raw().value = JSON.stringify(Object.assign(asCame(FULL), { siteName: "From the text" }));
    await p.press("#raw-apply");
    checkEq("a whole set of settings fills the form, and Save is still to be pressed", [p.el("site-name-in").value, p.bar(), p.saves().length, p.win.SettingsForm.changed()], ["From the text", "It is in the form. Press Save to keep it.", 0, ["name"]]);
    await p.save();
    checkEq("and Save sends it", text(p.last()) === text(Object.assign(asCame(FULL), { siteName: "From the text" })), true);
}

console.log("\nthe PIN");
{
    // Never in clear: not in its box, the text, the list, an address or what the page keeps.
    const p = await settings(FULL, { hash: "#pin" }), PIN = "made-up-7391";
    checkEq("a password box that says one is there and not what it is", [p.el("sec-pin").getAttribute("type"), p.el("sec-pin").value, p.el("sec-pin").getAttribute("placeholder")], ["password", "", "One is set. Leave blank to keep it"]);
    await p.type("#sec-pin", PIN);
    await p.at("#experts"); await p.press("#raw-from");
    const everywhere = () => [p.el("content").textContent, p.el("raw-json").value, JSON.stringify(p.store), p.win.location.hash, p.asked.join(" ")].join(" ");
    checkEq("a new one is in its own box and nowhere else on the page", [everywhere().includes(PIN), JSON.parse(p.el("raw-json").value).controlPin], [false, "(typed above)"]);
    await p.press("#raw-apply");
    checkEq("and is still in its box when the text goes back into the form", p.el("sec-pin").value, PIN);
    await p.save();
    checkEq("Save sends it, once, and the box is empty again", [p.last().controlPin, p.saves().length, p.el("sec-pin").value, everywhere().includes(PIN)], [PIN, 1, "", false]);
    const q = await settings(FULL);
    await q.type("#site-name-in", "X"); await q.save();
    checkEq("not touched, the one there is stays", q.last().controlPin, "");
    await q.type("#sec-pin-clear", true); await q.save();
    checkEq("Remove the PIN", q.last().controlPin, "clear");
}
{
    const p = await settings(GONE);
    checkEq("what is not in Indigo now is said to be so, in every part, and kept", ["favourites", "rooms", "scenes", "stay-on", "runs-above", "fed-by", "sensors", "pin"].filter(k => { return !/not (in Indigo|a meter|a thermostat) now/i.test(p.part(k).textContent); }),
             ["rooms"].filter(() => !/Not in Indigo now/.test(p.part("rooms").textContent)));
}

done("the Settings page");
