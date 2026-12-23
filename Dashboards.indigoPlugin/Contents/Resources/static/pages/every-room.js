/* Filename:    every-room.js
 * Description: Every room (menu.html?g=rooms, 3.110.0): one tile for each room,
 *              Home's own (HomeView.roomTile), with a line for when somebody
 *              last moved there, under a sentence that says what stands out.
 *              Loaded by menu.html for that view alone, after the scripts it
 *              uses. What is asked and how old it is: doors-page.js. The words:
 *              doors-view.js. Nothing here can be pressed but the way to a room.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        23-12-2026
 * Version:     1.0
 */
(function () {
    "use strict";
    // A browser that the house does not know gets its form on Home. A guest is known.
    if (!IndigoAPI.isConfigured()) { location.href = "index.html"; return; }
    const V = window.DoorsView, esc = s => DashUI.esc(s), box = document.getElementById("n-rooms");
    const SOON_MS = 3000;       // the house has mostly answered by then
    let tiles = [];

    const house = DoorsPage.open({ name: "_rooms", draw: render,
        // Yesterday is asked for only where today's record leaves a room without a time.
        wantsYesterday: () => tiles.some(t => t.untimed) });

    function fill(html) {
        box.hidden = !html;
        DashUI.draw(box, html);
    }
    // The sentence is the heading, until the readings have stopped: then the tiles say when they were read.
    const tilesOf = (list, then) => fill(`<h2${then ? "" : ` class="sr-only"`}>Rooms${esc(then)}</h2><div class="d-rooms d-all">`
        + list.map(t => HomeView.roomTile(t.room, t.also)).join("") + `</div>`);
    const plain = (title, line) => house.say({ kind: "", title, line: line ? [{ t: line }] : [] });

    function render() {
        const list = house.devices || house.kept;
        if (!house.rooms) {
            // The house first: without it nothing arrives, this list least of all.
            if (list && house.roomsMissed) plain("Could not read the room list.", "Trying again.");
            else house.say(null);
            return false;
        }
        const all = house.rooms.rooms || {};
        if (!Object.keys(all).length) {
            plain("No rooms yet.", house.guest ? "" : "Choose the folders that are rooms in Settings, under Rooms.");
            fill(house.guest ? "" : `<p><a class="d-btn" href="settings.html">Open Settings</a></p>`);
            return false;
        }
        if (!list) {
            house.say(null);
            // No answer yet: the rooms by name, so that each still leads to its page.
            if (house.missed || Date.now() - house.bootAt > SOON_MS) tilesOf(V.tiles([], house.rooms, {}, house.when, house.bootAt), "");
            return false;
        }
        const rooms = house.roomList(), byId = house.byId, at = house.judgedAt();
        const a = house.devices ? house.answer(rooms) : null;
        tiles = V.tiles(rooms, house.rooms, byId, house.when, at);
        house.say(a && a.kind !== "waiting" ? V.roomsAnswer(a, V.house(rooms, house.rooms, byId, house.when, at), rooms) : null);
        const then = a ? house.then(a) : "";
        tilesOf(tiles, then);
        return !!house.devices;
    }
    house.start();
})();
