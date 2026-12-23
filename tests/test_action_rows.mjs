// Filename:    tests/test_action_rows.mjs
// Description: What a press came to, said in a row (dashboards-action.js 1.4).
//              A light switch whose command never left used to flip back and say
//              nothing (F-110), and a tile's own words lie over the tile, which
//              in a row would hide its name and its switch (F-113). A row has a
//              line of its own for them. Held here: where the words stand, that
//              a redraw does not lose them, which are red, what each kind of
//              failure is called, that a screen reader is told once, and that
//              "No confirmation" goes when the device shows it after all.
//              Tiles keep what they had (test_action_watch.mjs).
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import { check, checkIs, done } from "./lib/check.mjs";
import { openPage } from "./lib/page.mjs";

const ROWS = `
  <li class="d-row" data-dsh-act-key="device:7"><span class="d-ico"></span><span class="d-txt"><span class="d-b">Reading lamp</span>
    <span class="d-s d-dim d-state">Off</span><span class="d-s d-note"></span></span><button type="button" class="d-sw" role="switch" aria-checked="false"><i></i></button></li>
  <li class="d-row" data-dsh-act-key="door:9"><span class="d-ico"></span><span class="d-txt"><span class="d-b">Side door</span>
    <span class="d-s d-dim d-state">Closed</span><span class="d-s d-note"></span></span><button type="button" class="d-btn" data-act>Open</button></li>`;
const HTML = `<!doctype html><html><head><title>Rows</title></head><body><ul id="rows">${ROWS}</ul>
  <button id="tile" data-dsh-act-key="scene:3"><span>Film night</span></button>
  <script src="dashboards-ui.js"></script><script src="dashboards-action.js"></script></body></html>`;
const open = () => openPage("rows", { html: HTML });
const lamp = "[data-dsh-act-key=\"device:7\"] ", door = "[data-dsh-act-key=\"door:9\"] ";
const redraw = p => { p.one("#rows").innerHTML = ROWS; p.win.DashAction.repaint(); };
const contact = on => [{ id: 9, onState: on, states: { onState: on } }];
const SPEC = { timeoutSec: 5, holdDone: 0, theme: "door", sendingText: "Opening…", workingText: "Opening…", timeoutText: "No confirmation — check the door",
    rules: [{ when: [{ id: 9, state: "onState", is: true }], phase: "done", text: "Open" }, { when: [], phase: "working", text: "Opening…" }] };

console.log("\na failure stands in the row, under its words");
{
    const p = await open(), A = p.win.DashAction;
    A.note("device:7", "error", "Failed — no answer from the house", { row: "Failed: no answer from the house" });
    checkIs("the row says it, on its own line", p.text(lamp + ".d-note"), "Failed: no answer from the house");
    check("in red", p.one(lamp + ".d-note").classList.contains("d-bad"));
    checkIs("the state is still to be read", p.text(lamp + ".d-state"), "Off");
    check("nothing is laid over the row, and its switch is there to press again (F-113)", !p.has(".dsh-act-veil") && !p.has(".dsh-act") && p.has(lamp + ".d-sw"));
    checkIs("no other row says anything", p.text(door + ".d-note"), "");
    redraw(p);
    checkIs("a redraw does not lose it (F-110)", p.text(lamp + ".d-note"), "Failed: no answer from the house");
    await p.pass(A.HOLD_MS.error + 1000);
    checkIs("and it goes by itself", p.text(lamp + ".d-note"), "");
    A.note("device:7", "timeout", "No confirmation — it is at 40%");
    checkIs("with no words of its own a row takes the tile's, without its dashes", p.text(lamp + ".d-note"), "No confirmation, it is at 40%");
    A.forget("device:7");
    checkIs("a new press clears it at once", p.text(lamp + ".d-note"), "");
}

console.log("\nwhat went wrong, in a sentence");
{
    const p = await open(), A = p.win.DashAction, say = (m, more) => A.inRow(Object.assign(new Error(m), more));
    checkIs("no answer", say("Network error: Failed to fetch"), "Failed: no answer from the house");
    checkIs("a number and no words", say("HTTP 500"), "Failed: the house could not do it");
    checkIs("a refused key", say("Auth failed"), "Failed: the house refused this browser’s key");
    checkIs("a cancelled PIN is not a failure", say("PIN entry cancelled"), "Cancelled");
    checkIs("a wrong one", say("Incorrect PIN"), "Not sent: wrong PIN");
    checkIs("a guest", say("Guest access is read-only", { status: 403 }), "Not sent: a guest can look, not switch");
    checkIs("the plugin's own sentence stands as it is, however long", say("The relay may still be on. Check it at the garage door before you leave the house."),
        "The relay may still be on. Check it at the garage door before you leave the house.");
    checkIs("one that never left says so", say("the Dashboards plugin is restarting", { sent: false }), "Not sent: the Dashboards plugin is restarting");
}

console.log("\na press that is watched");
{
    const p = await open(), A = p.win.DashAction, run = more => A.run({ key: "door:9", title: "Side door", spec: SPEC, exec: async () => {}, ...more });
    await run();
    checkIs("the row's own line says what is being done", p.text(door + ".d-state"), "Opening");
    check("in red words, beside a red button", p.one(door + ".d-state").classList.contains("d-wait-word") && p.one(door + ".d-btn").classList.contains("d-waiting"));
    checkIs("and the button says it is busy", p.one(door + ".d-btn").getAttribute("aria-busy"), "true");
    redraw(p);
    check("still so after a redraw", p.text(door + ".d-state") === "Opening" && p.one(door + ".d-btn").classList.contains("d-waiting"));
    A.note("door:9", "error", "Failed");
    checkIs("a note does not end a press on its way", p.text(door + ".d-note"), "");
    A.tick(contact(true));
    check("the sensor shows it: the row stands as it was drawn", p.text(door + ".d-state") === "Closed" && !p.one(door + ".d-state").classList.contains("d-wait-word"));
    check("and its button is not red", !p.one(door + ".d-btn").classList.contains("d-waiting") && p.one(door + ".d-btn").getAttribute("aria-busy") === null);

    await run();
    A.note("door:9", "error", "Failed — check the door", { row: "The relay may still be on. Check it.", over: true, ms: 60000 });
    checkIs("one that is known to have failed ends it", p.text(door + ".d-note"), "The relay may still be on. Check it.");
    await p.pass(59000);
    checkIs("and stands as long as it was asked to", p.text(door + ".d-note"), "The relay may still be on. Check it.");
    await p.pass(3000);
    checkIs("no longer", p.text(door + ".d-note"), "");

    await run();
    for (let i = 0; i < 7; i++) { await p.pass(1000); A.tick(contact(false)); }
    checkIs("the sensor never moves: it says so", p.text(door + ".d-note"), "No confirmation, check the door");
    A.tick(contact(false));
    checkIs("and goes on saying it", p.text(door + ".d-note"), "No confirmation, check the door");
    A.tick(contact(true));
    checkIs("until the sensor shows it after all", p.text(door + ".d-note"), "");

    await run({ exec: async () => { throw new Error("PIN entry cancelled"); } });
    check("cancelled at the PIN: said, and not in red", p.text(door + ".d-note") === "Cancelled" && !p.one(door + ".d-note").classList.contains("d-bad"));
    await run({ exec: async () => { throw new Error("Network error: gone"); } });
    check("not sent: red", p.text(door + ".d-note") === "Failed: no answer from the house" && p.one(door + ".d-note").classList.contains("d-bad"));
}

console.log("\ntold once");
{
    const p = await open(), A = p.win.DashAction, told = () => p.text(".dsh-act-told");
    A.repaint();
    check("the place to tell it from is there before it is needed, and is empty", p.one(".dsh-act-told").getAttribute("role") === "status" && told() === "");
    A.note("device:7", "error", "Failed", { row: "Failed: no answer from the house" });
    checkIs("a screen reader is told which one, and what", told(), "Reading lamp. Failed: no answer from the house.");
    p.one(".dsh-act-told").textContent = "read out";
    redraw(p); redraw(p);
    checkIs("not again at each redraw", told(), "read out");
    A.note("device:7", "error", "Failed", { row: "Not sent" });
    checkIs("the next failure is told", told(), "Reading lamp. Not sent.");
    A.aloud("Hall radiator. Not sent.");
    check("a page may tell one of its own, from the same place", told() === "Hall radiator. Not sent." && p.all(".dsh-act-told").length === 1);
}

console.log("\na tile is as it was");
{
    const p = await open(), A = p.win.DashAction;
    A.note("scene:3", "error", "Failed — no answer from the house", { row: "Failed: no answer from the house" });
    check("its words lie over it, as before", p.one("#tile").classList.contains("dsh-act-error") && p.text("#tile .dsh-act-veil") === "Failed — no answer from the house");
}

done();
