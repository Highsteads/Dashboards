/* Filename:    scenes-view.js
 * Description: What the Scenes page says and in which order (3.114.0). The
 *              plugin's list of action groups goes in, and out come the cards,
 *              their rows and the sentence. Scenes whose names differ only in
 *              their last word share a row; a scene that opens or closes a door
 *              stands on that door's own row (DashTile.door). Pure functions:
 *              the page draws and sends (scenes.html).
 *              One rule above the rest: every scene in the list has a button,
 *              whatever it is called (tests/test_scenes_view.mjs).
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const window = root;
    /* The last words that make two scenes a pair, and where each stands: what
       stops first, then the figures as they rise, then what starts. */
    const LAST = { off: 0, close: 0, stop: 0, down: 0, on: 1000, open: 1000, start: 1000, up: 1000 };
    const PER_CENT = /^(\d{1,3})\s?%$/;
    const rankOf = word => {
        const p = PER_CENT.exec(word);
        return p ? 1 + Number(p[1]) : Object.prototype.hasOwnProperty.call(LAST, word.toLowerCase()) ? LAST[word.toLowerCase()] : null;
    };

    // A name with a capital of its own further on, "iMac", keeps its small letter.
    const cap = s => (/^[a-z]+[A-Z]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1));
    // An underscore stands for a space in a name that was made for a script.
    const plain = s => String(s == null ? "" : s).replace(/_+/g, " ").replace(/\s+/g, " ").trim();
    const byName = (a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
    const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const count = (n, word) => cap(WORDS[n] || String(n)) + " " + word + (n === 1 ? "" : "s");

    /* "Fan 33 %" is { base: "Fan", word: "33%", rank: 34 }, "Film" has no last word. */
    function split(name) {
        const m = /^(.*\S)\s+(\S+|\d{1,3}\s%)$/.exec(name), word = m && m[2].replace(/\s/g, "");
        const rank = m ? rankOf(word) : null;
        return rank === null ? null : { base: m[1], word: cap(word.toLowerCase()), rank };
    }
    /* A name without the folder's name in front of it, for the heading over it
       says that. The whole name where nothing would be left, or only On. */
    function without(name, folder) {
        if (!folder || !name.toLowerCase().startsWith(folder.toLowerCase() + " ")) return cap(name);
        const rest = name.slice(folder.length + 1).trim();
        return !rest || rankOf(rest) !== null ? cap(name) : cap(rest);
    }

    /* What the scenes of a row do, in Indigo's own words. Of a pair that says
       two things, each with its button's name. */
    function aboutOf(list, onHome) {
        const told = list.filter(s => s.about), same = told.every(s => s.about === told[0].about);
        const text = !told.length ? "" : same && (told.length === list.length || list.length === 1) ? told[0].about
            : told.map(s => s.label + ": " + s.about.replace(/\.$/, "")).join(". ");
        const home = list.some(s => onHome.has(s.id)) ? "On Home" : "";
        return text && home ? text.replace(/\.$/, "") + ". " + home : text || home;
    }

    /* The rows of one folder. */
    function rowsOf(scenes, folder, onHome) {
        const rows = [], pairs = new Map();
        scenes.forEach(s => {
            const name = plain(s.name) || "Scene " + s.id, cut = split(name);
            const one = { id: Number(s.id), about: plain(s.about), say: "Run " + name, name, label: "Run", rank: 0 };
            const key = cut && cut.base.toLowerCase();
            const row = cut && (pairs.get(key) || { base: cut.base, list: [] });
            // Two alike to the last word cannot share a row: nobody could tell their buttons apart.
            if (!row || row.list.some(o => o.label === cut.word)) { rows.push({ base: name, list: [one] }); return; }
            if (!pairs.has(key)) { pairs.set(key, row); rows.push(row); }
            row.list.push(Object.assign(one, { label: cut.word, rank: cut.rank }));
        });
        return rows.map(r => {
            // On its own a last word says nothing on a button: the name keeps it.
            if (r.list.length === 1) { r.base = r.list[0].name; r.list[0].label = "Run"; }
            r.list.sort((a, b) => a.rank - b.rank || byName(a.label, b.label));
            return { key: "scene:" + r.list[0].id, name: without(r.base, folder), about: aboutOf(r.list, onHome),
                     buttons: r.list.map(o => ({ id: o.id, label: o.label, say: o.say })) };
        }).sort((a, b) => byName(a.name, b.name) || a.buttons[0].id - b.buttons[0].id);
    }

    /* The doors that a scene opens or closes: a room's own (rooms.json), then
       the favourites of Home, each door once. */
    function doorsOf(roomsJson, favourites) {
        const all = (roomsJson && roomsJson.rooms) || {}, seen = new Set(), out = [];
        const own = Object.keys(all).flatMap(room => ((all[room] || {}).doors || []).map(cfg => ({ cfg, room })));
        const fav = (favourites || []).filter(f => f && f.type === "door").map(cfg => ({ cfg, room: "" }));
        own.concat(fav).forEach(d => {
            const c = d.cfg || {}, key = Number(c.deviceId || c.id) || 0;
            if (!key || seen.has(key) || !(Number(c.openAction) || Number(c.closeAction))) return;
            seen.add(key);
            out.push(Object.assign(d, { id: key, open: Number(c.openAction) || 0, close: Number(c.closeAction) || 0,
                                        cfg: c.deviceId || c.lockId ? c : Object.assign({ deviceId: c.id }, c) }));
        });
        return out;
    }

    /* The page: { total, hidden, byRoom, cards: [{ name, room, doors: [{ cfg,
       room, id, others }], rows }] }. A folder with the name of a room comes
       first, in the order of Every room, then the rest by name, and those in no
       folder last. */
    function page(data, roomsJson, favourites) {
        const rooms = new Map(Object.keys((roomsJson && roomsJson.rooms) || {}).map(n => [n.toLowerCase(), n]));
        const onHome = new Set((favourites || []).filter(f => f && f.type === "scene").map(f => Number(f.id)));
        const doors = doorsOf(roomsJson, favourites);
        const cards = ((data && data.folders) || []).filter(f => f && (f.scenes || []).length).map(f => {
            const name = f.folder === false ? "" : plain(f.name), ids = new Map(f.scenes.map(s => [Number(s.id), s]));
            // Where the door's opening scene is kept, or its closing one.
            const here = doors.filter(d => !d.placed && (ids.has(d.open) || (ids.has(d.close) && !holds(data, d.open))));
            here.forEach(d => { d.placed = true; });
            return { f, name, here, room: rooms.get(name.toLowerCase()) || "" };
        });
        const taken = new Set(doors.filter(d => d.placed).flatMap(d => [d.open, d.close]).filter(Boolean));
        const find = id => { for (const f of data.folders) { const s = f.scenes.find(x => Number(x.id) === id); if (s) return s; } return null; };
        const out = cards.map(c => ({
            name: c.name || "Other scenes", room: c.room, last: !c.name,
            // One hidden in Settings is not in the list, and then the door's own row does not offer it either.
            doors: c.here.map(d => ({ cfg: Object.assign({}, d.cfg, { openAction: find(d.open) ? d.open : 0, closeAction: find(d.close) ? d.close : 0 }), room: d.room, id: d.id,
                scenes: ["close", "open"].map(way => ({ way, s: d[way] && find(d[way]) })).filter(x => x.s)
                    .map(x => ({ way: x.way, id: Number(x.s.id), key: "scene:" + d.id + ":" + Number(x.s.id), name: plain(x.s.name), about: plain(x.s.about) })) })),
            rows: rowsOf(c.f.scenes.filter(s => !taken.has(Number(s.id))), c.name, onHome),
        })).filter(c => c.doors.length || c.rows.length);
        const order = window.HomeView.roomOrder;
        out.sort((a, b) => a.last - b.last || !a.room - !b.room || (a.room ? order(a.room, b.room) : byName(a.name, b.name)));
        return { total: cards.reduce((n, c) => n + c.f.scenes.length, 0), hidden: Number(data && data.hidden) || 0,
                 byRoom: out.some(c => c.room), cards: out };
    }
    const holds = (data, id) => !!id && data.folders.some(f => (f.scenes || []).some(s => Number(s.id) === id));

    /* The sentence: a door that stands open first, for it is the one thing here
       with a state. doors: [{ name, reads }], each as DashTile.doorReads has it,
       none while there is no reading. */
    const isStuck = reads => /^Stuck/.test((reads && reads.words) || "");
    // How a door stands, in the word of the scene that brings it there: "open", "close", or "" where nobody knows.
    const stands = reads => (!reads.sure ? "" : /^(Open|Unlocked)$/.test(reads.words) ? "open" : "close");
    function answer(model, doors) {
        const said = window.DashTile.words.said;
        const many = count(model.total, "scene") + (model.byRoom ? ", by room" : model.cards.length > 1 ? ", by folder" : "") + ".";
        const names = l => cap(window.HomeView.tools.joinAnd(l.map(d => said(d.name)))), are = l => (l.length > 1 ? " are " : " is ");
        const known = (doors || []).filter(d => d.reads.sure), is = w => known.filter(d => d.reads.words === w);
        const open = is("Open"), loose = is("Unlocked"), stuck = (doors || []).filter(d => isStuck(d.reads)), lost = (doors || []).filter(d => d.reads.bad && !d.reads.sure);
        const title = open.length ? names(open) + are(open) + "open." : stuck.length ? names(stuck) + are(stuck) + "stuck part way." : loose.length ? names(loose) + are(loose) + "unlocked."
            : lost.length ? "Cannot tell if " + window.HomeView.tools.joinAnd(lost.map(d => said(d.name))) + are(lost) + "shut." : "";
        // Otherwise what the page is for: how many there are is a line's worth, not the answer.
        // What a press does is said once: under the title that says it, only that nothing is asked first. A door the page cannot answer for does ask.
        const one = model.total === 1, sure = model.cards.reduce((n, c) => n + c.doors.length, 0) <= known.length;
        return { title: title || (one ? "Press the scene to run it." : "Press a scene to run it."),
                 line: many + (!sure ? "" : title ? (one ? " It runs" : " Each runs") + " as soon as you press it." : " You are not asked first.") };
    }

    /* The fold under a door's row, by what it holds: ["close"], ["close", "open"]. */
    const foldWords = ways => (ways.length > 1 ? "Open or close it anyway" : ways[0] === "open" ? "Open it anyway" : "Close it anyway");

    /* The cards in their order, cut into at most n columns so that the tallest
       is as short as can be. By what is in a card and never by how a door
       stands, so that no button changes column under a finger. */
    const TALL = { head: 72, row: 64, fold: 44 };
    function columns(cards, n) {
        const high = cards.map(c => TALL.head + TALL.row * (c.rows.length + c.doors.length) + TALL.fold * c.doors.length);
        // best[k][i]: the first i cards in k + 1 columns, as [the tallest, how uneven, where the last begins].
        const best = [high.reduce((all, h) => { const sum = all[all.length - 1][0] + h; return all.concat([[sum, sum * sum, 0]]); }, [[0, 0, 0]])];
        for (let k = 1; k < n; k++) best.push(best[0].map((_, i) => {
            let won = [Infinity, 0, 0];
            for (let from = 0; from <= i; from++) {
                const last = best[0][i][0] - best[0][from][0], top = Math.max(best[k - 1][from][0], last), spread = best[k - 1][from][1] + last * last;
                if (top < won[0] || (top === won[0] && spread <= won[1])) won = [top, spread, from];
            }
            return won;
        }));
        const out = [];
        for (let k = Math.max(1, n) - 1, to = cards.length; k >= 0; k--) { const from = k ? best[k][to][2] : 0; out.unshift(cards.slice(from, to)); to = from; }
        return out.filter(c => c.length);
    }

    /* Nothing to press: why, and what to do about it. */
    function none(model) {
        return model.hidden
            ? { title: model.hidden === 1 ? "The only scene is hidden." : "All " + (WORDS[model.hidden] || model.hidden) + " scenes are hidden.", line: "", settings: true }
            : { title: "There are no scenes yet.", line: "A scene is an action group in Indigo. Make one there and it is here within a minute." };
    }
    const hiddenWords = n => (!n ? "" : count(n, "scene") + (n === 1 ? " is" : " are") + " hidden.");

    /* What is asked before a press that the page cannot answer for. */
    function ask(way, name, reads) {
        return (way === "open" ? "Open " : "Close ") + window.DashTile.words.said(name) + "? "
            + (reads && reads.moving ? "It is moving now." : isStuck(reads) ? "It is stuck part way." : "The page cannot tell whether it is open now.");
    }

    /* What to say when the house answers that it will not give the list, as a
       sentence: its own words where it has some. "" when it was anything else. */
    function refused(e) {
        if (!e || (e.status !== 401 && e.status !== 403)) return "";
        const own = e.status === 403 && e.body && plain(e.body.error);
        return own ? cap(own).replace(/\.$/, "") + "." : "The house refused this device's key.";
    }

    const API = { page, answer, none, columns, foldWords, ask, stands, refused, hiddenWords, plain, split, without };
    root.ScenesView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
