/* Filename:    settings-form.js
 * Description: The parts of the Settings page: what each one holds, how it is
 *              drawn, and how it is read back for a Save. settings.html does
 *              the rest: the list, one part at a time, the Save bar, and every
 *              question to the house. Nothing here asks the house anything but
 *              the readings of a device, when a favourite's row is opened.
 *
 *                SettingsForm.PARTS            [{key, name, group}], in order
 *                SettingsForm.take(reply)      the house's answer
 *                SettingsForm.draw(home)       every part, as a <section> each
 *                SettingsForm.changed()        the keys of the parts changed
 *                SettingsForm.toSend()         the settings as a Save sends them
 *
 *              WHAT NOBODY TOUCHED GOES BACK AS IT CAME. A part that reads as
 *              it did when it was drawn sends what was stored, word for word,
 *              and so does a row of one that was changed. A row starts from
 *              what was stored, so a key that no box shows is kept. This page
 *              used to rebuild everything from its boxes: a room whose folder
 *              was being renamed, a scene stored by its name and a camera's
 *              own key were lost by a Save that was about something else.
 *              What the plugin then leaves out of it, a detail or a kind of
 *              favourite that this version does not know, the page says.
 *
 *              A row that is half filled in is refused in words (refuse), with
 *              the box it is about; a new row nobody typed in is left out.
 *
 *              The list of parts is read by Find as well (dashboards-find.js):
 *              names and addresses only, never what a part holds.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const window = root;
    const PARTS = [
        { key: "favourites", name: "Favourites", group: "Home" },
        { key: "picture", name: "Picture at the top", group: "Home" },
        { key: "links", name: "Your links", group: "Home" },
        { key: "name", name: "Name of the house", group: "The house" },
        { key: "rooms", name: "Rooms", group: "The house" },
        { key: "scenes", name: "Scenes", group: "The house" },
        { key: "cameras", name: "Cameras", group: "The house" },
        { key: "stay-on", name: "Must stay on", group: "Things" },
        { key: "runs-above", name: "What counts as running", group: "Things" },
        { key: "fed-by", name: "Meters fed by other meters", group: "Things" },
        { key: "sensors", name: "Heating and sensors", group: "Things" },
        { key: "money", name: "What the system cost", group: "Money and people" },
        { key: "device-names-part", name: "Whose device is this?", group: "Money and people" },
        { key: "guests", name: "Guests", group: "Money and people" },
        { key: "pin", name: "PIN", group: "Money and people" },
        { key: "experts", name: "All the settings as text", group: "For experts" },
    ];

    let came = {};                   // the settings as the house last gave them
    let base = {};                   // what the form was drawn from: those, or a set put in as text
    let house = {};                  // the rest of that answer: devices, scenes, folders
    let names = {};                  // device id -> name
    let picked = {};                 // what a device is called in the lists -> its id
    let drawn = {};                  // part key -> {el, marks, one}
    const ROWS = new WeakMap();      // a row's <li> -> its record
    const IDS = new WeakMap();       // a list of devices -> how to read it

    const esc = s => window.DashUI.esc(s);
    const I = n => (window.DashIcons ? window.DashIcons.svg(n) : "");
    const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
    const obj = v => (plain(v) ? v : {});
    const arr = v => (Array.isArray(v) ? v : []);
    const copy = v => JSON.parse(JSON.stringify(v));
    const many = (n, one, more) => n + " " + (n === 1 ? one : more || one + "s");
    function el(html) {
        const t = window.document.createElement("template");
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    }
    const deviceName = id => names[id] || "Device " + id + ", not in Indigo now";
    const scene = id => arr(house.actionGroups).find(g => g.id === Number(id));
    const sceneName = id => (scene(id) || {}).name || "Scene " + id + ", not in Indigo now";
    const meter = id => arr(house.meterDevices).find(m => Number(m.id) === Number(id));

    /* A Save that cannot go: the words, and the box they are about. */
    function refuse(words, box) {
        throw Object.assign(new Error(words), { sent: false, box: box || null });
    }

    // ── what somebody has changed ────────────────────────────────────────
    // Every box under `at` as it reads now, but those of a row that opens
    // (its own record knows) and those that only look for something.
    function marks(at, all) {
        return JSON.stringify([...at.querySelectorAll("input,select,textarea")]
            .filter(b => !b.closest("[data-loose]") && (all || !b.closest("li.s-row")))
            .map(b => (b.type === "checkbox" || b.getAttribute("type") === "checkbox" ? !!b.checked : b.value)));
    }
    const touched = row => row.isNew || (row.drawn && marks(row.body, true) !== row.marks);
    const rowsOf = list => (list ? [...list.children].map(li => ROWS.get(li)).filter(Boolean) : []);
    // A new row nobody has typed in is no change and is not sent.
    const real = row => !row.isNew || (row.drawn && marks(row.body, true) !== row.marks);
    function partMarks(at) {
        return marks(at) + [...at.querySelectorAll("li.s-row")].map(li => ROWS.get(li)).filter(r => r && real(r))
            .map(r => r.n + (touched(r) ? marks(r.body, true) : "")).join("|");
    }
    /* A number or a date that is half typed, "12e" or "31/02": the browser gives "" for it, and says so only here. One put away is not used. */
    const halfTyped = key => [...drawn[key].el.querySelectorAll("input")].find(b => b.validity && b.validity.badInput && !(b.closest("label") || b).hidden);
    const isTouched = key => !!drawn[key] && partMarks(drawn[key].el) !== drawn[key].marks;

    // ── a row that opens ─────────────────────────────────────────────────
    // {was, isNew, name(f), says(f), fill(body, f), read(body, was, lax), acts}
    // Its boxes are made when it is first opened. Until then it is what was
    // stored, so 1,000 devices in 30 lists are not drawn for nobody.
    let count = 0;
    function makeRow(spec) {
        const li = el(`<li class="s-row"><details class="d-fold"><summary class="d-row"><span class="d-txt"><span class="d-b s-name"></span><span class="d-s d-dim s-says"></span></span>${I("next")}</summary>
            <div class="d-fold-in d-pad s-body" role="group"></div></details></li>`);
        const row = Object.assign({ li, n: ++count, drawn: false, marks: "", details: li.querySelector("details"), body: li.querySelector(".s-body") }, spec);
        ROWS.set(li, row);
        row.open = () => { fillRow(row); row.details.open = true; };
        row.now = lax => (!row.drawn || !touched(row) ? row.was : row.read(row.body, row.was, lax));
        row.label = () => { let f = null; try { f = row.now(true); } catch (e) { f = row.was; } return row.name(f || {}) || row.none; };
        row.tell = () => {
            let f = null;
            try { f = row.now(true); } catch (e) { f = row.was; }
            const name = row.name(f || {}) || row.none;
            li.querySelector(".s-name").textContent = name;
            li.querySelector(".s-says").textContent = row.says(f || {}) || "";
            row.body.setAttribute("aria-label", name);
            [["s-up", `Move ${name} up`], ["s-down", `Move ${name} down`], ["s-del", (row.delWords || "Remove") + " " + name]].forEach(([c, words]) => {
                const b = row.body.querySelector("." + c);
                if (b) b.setAttribute("aria-label", words);
            });
        };
        row.details.addEventListener("toggle", () => { if (row.details.open) fillRow(row); });
        ["input", "change"].forEach(t => li.addEventListener(t, () => row.tell()));
        row.tell();
        return row;
    }
    function fillRow(row) {
        if (row.drawn) return;
        row.fill(row.body, copy(row.was || {}), row);
        if (row.moves) {
            const acts = el(`<div class="s-acts"><button type="button" class="d-btn s-up">Up</button><button type="button" class="d-btn s-down">Down</button><button type="button" class="d-btn s-del">Remove</button></div>`);
            // The neighbour moves rather than the row, so the keyboard stays on the button.
            acts.querySelector(".s-up").addEventListener("click", () => {
                const p = row.li.previousElementSibling;
                if (p) row.li.parentNode.insertBefore(p, row.li.nextElementSibling);
                changedAt(row.li);
            });
            acts.querySelector(".s-down").addEventListener("click", () => {
                const n = row.li.nextElementSibling;
                if (n) row.li.parentNode.insertBefore(n, row.li);
                changedAt(row.li);
            });
            acts.querySelector(".s-del").addEventListener("click", () => dropRow(row));
            row.body.appendChild(acts);
        }
        row.drawn = true;
        row.marks = marks(row.body, true);
        row.tell();
    }
    // Take a row away, and leave the keyboard on the next one.
    function dropRow(row) {
        const list = row.li.parentNode, near = row.li.nextElementSibling || row.li.previousElementSibling;
        row.li.remove();
        const to = near && near.querySelector("summary");
        if (to) to.focus();
        changedAt(list);
        if (row.gone) row.gone();
    }
    /* The page hears of a press that is not typing by the same event. */
    function changedAt(at) {
        const E = window.Event;
        if (E && at.dispatchEvent) at.dispatchEvent(new E("change", { bubbles: true }));
        else if (at.fire) at.fire("change");
    }
    const emptyLine = words => `<p class="d-dim s-none">${esc(words)}</p>`;
    /* The sentence a list has while nothing is in it. */
    function listOf(part, rows, add, none) {
        const card = el(`<div class="d-card"><ul class="d-list s-list"></ul>${none ? `<div class="d-pad">${emptyLine(none)}</div>` : ""}</div>`);
        const list = card.querySelector("ul");
        rows.forEach(r => list.appendChild(r.li));
        const seen = () => { list.hidden = !list.children.length; const p = card.querySelector(".s-none"); if (p) p.parentNode.hidden = !!list.children.length; };
        card.addEventListener("change", seen);
        seen();
        part.appendChild(card);
        if (add) {
            const b = el(`<div class="s-acts"><button type="button" class="d-btn s-add">${esc(add.words)}</button></div>`);
            b.querySelector("button").addEventListener("click", () => { add.go(list); seen(); });
            part.appendChild(b);
        }
        return list;
    }
    function addRow(list, row) {
        list.appendChild(row.li);
        row.open();
        const first = row.body.querySelector("select,input");
        if (first) first.focus();
        changedAt(list);
    }

    // ── pieces ───────────────────────────────────────────────────────────
    const box = (label, cls, value, more) => `<label class="d-field"><span>${label}</span><input class="${cls}" value="${esc(value == null ? "" : String(value))}" ${more || 'type="text"'}></label>`;
    const choose = (label, cls, options) => `<label class="d-field"><span>${label}</span><select class="${cls}">${options}</select></label>`;
    const tick = (cls, on, words, more) => `<label class="d-tick"><input type="checkbox" class="${cls}"${on ? " checked" : ""}${more || ""}><span>${words}</span></label>`;
    const option = (v, words, on, more) => `<option value="${esc(String(v))}"${on ? " selected" : ""}${more || ""}>${esc(words)}</option>`;
    const fold = (title, body, count_, open) => `<details class="d-card d-fold"${open ? " open" : ""}><summary class="d-pad"><span>${title}</span>${count_ ? `<span class="d-s d-count">${esc(count_)}</span>` : ""}${I("next")}</summary><div class="d-pad d-fold-in">${body}</div></details>`;
    const inner = (title, body) => `<details class="d-fold"><summary>${title}${I("next")}</summary><div class="s-in">${body || ""}</div></details>`;
    const how = lines => fold("How this works", lines.map(l => `<p>${l}</p>`).join(""));
    const put = (o, key, value, keep) => { if (keep) o[key] = value; else delete o[key]; };
    const num = v => (String(v).trim() === "" ? NaN : parseFloat(v));

    // ── a list of devices ────────────────────────────────────────────────
    // Stored as numbers, shown as names. One box adds a device by its name.
    function nameLists() {
        names = {}; picked = {};
        const same = {};
        arr(house.devices).forEach(d => { names[d.id] = d.name; const k = String(d.name).trim().toLowerCase(); (same[k] = same[k] || []).push(d); });
        return arr(house.devices).map(d => {
            const twins = same[String(d.name).trim().toLowerCase()];
            // Two of one name are told apart by their folder, and in one folder by their number.
            let words = d.name;
            if (twins.length > 1) words += ", " + (d.folder || "no folder") + (twins.filter(t => (t.folder || "") === (d.folder || "")).length > 1 ? ", " + d.id : "");
            picked[words.trim().toLowerCase()] = d.id;
            return words;
        });
    }
    /* What somebody typed: {ids} or {no: words}. A name, a number, or several with commas. */
    function devicesFrom(text) {
        const one = t => {
            const k = t.trim().toLowerCase();
            if (picked[k] !== undefined) return picked[k];
            return /^\d+$/.test(k) && names[k] ? Number(k) : null;
        };
        const whole = one(text);
        if (whole !== null) return { ids: [whole] };
        const ids = [];
        for (const t of String(text).split(",").map(x => x.trim()).filter(Boolean)) {
            const id = one(t);
            if (id === null) {
                const twins = arr(house.devices).filter(d => String(d.name).trim().toLowerCase() === t.toLowerCase());
                return { no: twins.length > 1 ? `${many(twins.length, "device")} are called \u201c${t}\u201d. Choose one from the list.` : `No device is called \u201c${t}\u201d.` };
            }
            ids.push(id);
        }
        return { ids };
    }
    let boxes = 0, looking = false;
    function idBox(label, cls, ids, hint, only) {
        const id = "ids-" + (++boxes), was = arr(ids).map(n => parseInt(n, 10)).filter(n => !isNaN(n));
        const at = el(`<div class="d-field s-ids ${cls}"><label for="${id}">${label}</label><input type="hidden" class="s-held">
            <ul class="s-chips" aria-live="polite"></ul>
            <input type="text" id="${id}" class="s-find" list="devlist" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${only ? "Type a device\u2019s name" : "Add a device"}">
            <span class="d-s d-bad" hidden></span>${hint ? `<span class="d-s d-dim">${hint}</span>` : ""}</div>`);
        const held = at.querySelector(".s-held"), chips = at.querySelector(".s-chips"), find = at.querySelector(".s-find"), bad = at.querySelector(".d-bad");
        let now = was.slice();
        const show = () => {
            held.value = now.join(", ");
            chips.innerHTML = now.map((n, i) => `<li><span>${esc(deviceName(n))}</span><button type="button" class="d-i" data-i="${i}" aria-label="Take out ${esc(deviceName(n))}">${I("cross")}</button></li>`).join("");
            chips.hidden = !now.length;
        };
        const take = () => {
            const text = find.value.trim();
            bad.hidden = true;
            find.removeAttribute("aria-invalid");
            if (!text) return "";
            const got = devicesFrom(text);
            if (got.no) { bad.textContent = got.no; bad.hidden = false; find.setAttribute("aria-invalid", "true"); return got.no; }
            now = only ? got.ids.slice(-1) : now.concat(got.ids.filter(n => !now.includes(n)));
            find.value = "";
            show();
            return "";
        };
        find.addEventListener("change", take);
        // While it is being put right nothing is called wrong.
        find.addEventListener("input", () => { bad.hidden = true; find.removeAttribute("aria-invalid"); });
        find.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); take(); changedAt(at); } });
        // A name chosen from the browser's own list goes in at once.
        find.addEventListener("input", ev => { if ((!ev.inputType || ev.inputType === "insertReplacementText") && picked[find.value.trim().toLowerCase()] !== undefined && ev.isTrusted) { take(); changedAt(at); } });
        chips.addEventListener("click", ev => {
            const b = ev.target.closest && ev.target.closest("button[data-i]");
            if (!b) return;
            now.splice(Number(b.dataset.i), 1);
            show();
            find.focus();
            changedAt(at);
        });
        show();
        IDS.set(at, { was: JSON.stringify(was), read(lax) {
            // Only looked at, as somebody types: "Hall Lamp" on the way to "Hall Lamp Plug" is not taken. It counts as a change.
            if (looking && find.value.trim()) throw new Error("still typing");
            const no = lax ? "" : take();
            if (no) refuse(no, find);
            return now.slice();
        } });
        return at;
    }
    const idsIn = (at, cls, lax) => { const b = IDS.get(at.querySelector("." + cls)); const now = b.read(lax); return { now, same: JSON.stringify(now) === b.was }; };
    /* A list of numbers in a stored object, written only if it was changed. */
    function putIds(at, cls, o, key, lax) { const { now, same } = idsIn(at, cls, lax); if (!same) put(o, key, now, now.length); }
    function putId(at, cls, o, key, lax) { const { now, same } = idsIn(at, cls, lax); if (!same) put(o, key, now[0], now.length); }

    // ── Home: the favourites ─────────────────────────────────────────────
    // What the chooser cannot offer (a room, a group, a page, whatever a newer
    // Home knows) is named, keeps its label box, and goes back whole. The plugin
    // leaves out a kind that it does not know itself, and the row says so.
    const passes = f => !!f && !!f.type && !["device", "scene", "door"].includes(f.type);
    function favOwn(f) {
        if (f.type === "device" || f.type === "door") return deviceName(f.id);
        if (f.type === "scene") return sceneName(f.id);
        if (f.type === "room") return f.room || "A room with no name";
        if (f.type === "page") return (window.DashNav.page(f.page) || {}).name || f.page || "A page with no name";
        if (f.type === "group") return "A group of " + many(arr(f.devices).length, "device");
        return f.type ? "A favourite of a kind this page does not know" : "";
    }
    function favSays(f) {
        if (f.type === "device") return !f.state ? "Switches it" : `Reading: ${f.state}` + (f.warnBelow != null ? `, amber below ${f.warnBelow}` : "") + (f.badBelow != null ? `, red below ${f.badBelow}` : "");
        if (f.type === "door") return "Door, opens" + (f.closeAction != null ? " and closes" : "") + (f.lockId != null ? ", with a lock" : "");
        if (f.type === "group") return "Group of " + many(arr(f.devices).length, "device");
        return { scene: "Scene", room: "Room", page: "Page" }[f.type] || (f.type ? "This version cannot use it, and the next Save leaves it out" : "Nothing chosen yet");
    }
    /* Every device, scene, door and page there is, with the stored one chosen. One that has gone stays chosen, by its number. */
    function favOptions(f) {
        const on = (t, id) => f.type === t && Number(f.id) === id;
        const devices = arr(house.devices), scenes = arr(house.actionGroups);
        const known = f.type === "scene" ? scenes.some(g => on("scene", g.id)) : !f.type || devices.some(d => on(f.type, d.id));
        return option("", "Choose a device, scene or page", !f.type)
            + (known ? "" : option(f.type + ":" + f.id, favOwn(f), true, ' data-missing="1"'))
            + `<optgroup label="Devices">${devices.map(d => option("device:" + d.id, d.name, on("device", d.id))).join("")}</optgroup>`
            + `<optgroup label="Scenes">${scenes.map(g => option("scene:" + g.id, g.name, on("scene", g.id))).join("")}</optgroup>`
            + `<optgroup label="Doors, to open and close">${devices.map(d => option("door:" + d.id, d.name, on("door", d.id))).join("")}</optgroup>`
            + `<optgroup label="Pages">${window.DashNav.favouritePages().map(p => option("page:" + p.href, p.name)).join("")}</optgroup>`;
    }
    function sceneOptions(id) {
        const n = Number(id), some = id != null && id !== "" && isFinite(n);
        return option("", "Choose a scene", !some) + (some && !scene(n) ? option(n, sceneName(n), true) : "")
            + arr(house.actionGroups).map(g => option(g.id, g.name, some && g.id === n)).join("");
    }
    function lockOptions(id) {
        const n = Number(id), some = id != null && id !== "" && isFinite(n);
        return option("", "No lock", !some) + (some && !names[n] ? option(n, deviceName(n), true) : "")
            + arr(house.devices).map(d => option(d.id, d.name, some && d.id === n)).join("");
    }
    async function deviceStates(id) {
        const r = await window.fetch("/v2/api/indigo.devices/" + id, { signal: window.DashUI.giveUp(10000),
            headers: { "Authorization": "Bearer " + (window.INDIGO_CONFIG || {}).apiKey, "Accept": "application/json" } });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return Object.keys((await r.json() || {}).states || {}).filter(k => k.slice(-3) !== ".ui").sort();
    }
    /* The readings of a device. Until its own list comes, and if it never does, the stored one stays chosen. */
    async function fillReadings(sel, id, state) {
        const draw = keys => { const want = sel.dataset.chosen ? sel.value : state; sel.innerHTML = option("", "On or off", !want) + (want && !keys.includes(want) ? [want] : []).concat(keys).map(k => option(k, k, k === want)).join(""); sel.value = want; };
        ["input", "change"].forEach(t => sel.addEventListener(t, () => { sel.dataset.chosen = "1"; }));
        draw([]);
        try { draw(await deviceStates(id)); } catch (e) { /* the stored one stays */ }
    }
    function favFill(body, f) {
        const label = box("Label", "fav-label", f.label, `type="text" maxlength="60" placeholder="${esc(favOwn(f))}"`);
        if (passes(f)) {
            body.innerHTML = `<p>${esc({ room: "A room", page: "A page", group: "A group" }[f.type] || "A kind that this version cannot use, and the next Save leaves it out")}${f.type === "group" ? "" : ": " + esc(f.type === "room" || f.type === "page" ? favOwn(f) : String(f.type))}</p>${label}`;
            return;
        }
        body.innerHTML = `<div class="s-two">${choose("What it is", "fav-pick", favOptions(f))}${label}</div><div class="s-two fav-extra"></div>`;
        const pick = body.querySelector(".fav-pick"), extra = body.querySelector(".fav-extra");
        const more = g => {
            const [, type, id] = /^(\w+):(.*)$/.exec(pick.value) || [];
            body.querySelector(".fav-label").setAttribute("placeholder", pick.value ? pick.selectedOptions[0].text : "");
            if (type === "door") {
                extra.innerHTML = choose("Opens with", "fav-open", sceneOptions(g.openAction)) + choose("Closes with", "fav-close", sceneOptions(g.closeAction)) + choose("Its lock, if it has one", "fav-lock", lockOptions(g.lockId));
            } else if (type === "device") {
                extra.innerHTML = choose("What the tile shows", "fav-reading", "") + box("Amber below", "fav-warnbelow fav-band", g.warnBelow, 'type="number" step="any"') + box("Red below", "fav-badbelow fav-band", g.badBelow, 'type="number" step="any"');
                const sel = extra.querySelector(".fav-reading");
                // The two figures colour a reading and mean nothing to a switch.
                const bands = () => extra.querySelectorAll(".fav-band").forEach(b => { b.closest("label").hidden = !sel.value; });
                ["input", "change"].forEach(t => sel.addEventListener(t, bands));
                fillReadings(sel, id, g.state || "").then(bands);
                bands();
            } else extra.innerHTML = "";
        };
        // A chooser says "input" and then "change": the first of them, or the page reads a row that is half one thing.
        let last = pick.value;
        ["input", "change"].forEach(t => pick.addEventListener(t, () => { if (pick.value !== last) { last = pick.value; more({}); } }));
        more(f);
    }
    function favRead(body, was, lax) {
        const label = body.querySelector(".fav-label").value.trim();
        if (passes(was)) { const kept = copy(was); put(kept, "label", label, label); return kept; }
        const pick = body.querySelector(".fav-pick"), [, type, id] = /^(\w+):(.*)$/.exec(pick.value) || [];
        if (!type) { if (lax) return { label }; refuse("A favourite has nothing chosen. Choose what it is, or remove it.", pick); }
        if (type === "page") return Object.assign({ type, page: id }, label ? { label } : {});
        const n = parseInt(id, 10), same = was && was.type === type && Number(was.id) === n;
        const f = same ? copy(was) : { type, id: n }, opt = pick.selectedOptions[0], name = label || (opt ? opt.text.trim() : "");
        if (type === "door") {
            const at = c => parseInt(body.querySelector(".fav-" + c).value, 10), open = at("open"), shut = at("close"), lock = at("lock");
            // It needs a scene to open it, and one to close it or a lock: a tile with nothing to fire is a trap.
            if (!lax && isNaN(open)) refuse(`The favourite ${name} has no scene to open it.`, body.querySelector(".fav-open"));
            if (!lax && isNaN(shut) && isNaN(lock)) refuse(`The favourite ${name} has no scene to close it.`, body.querySelector(".fav-close"));
            put(f, "openAction", open, !isNaN(open));
            put(f, "closeAction", shut, !isNaN(shut));
            put(f, "lockId", lock, !isNaN(lock));
        }
        // A scene has no name of its own on Home, so it takes the one it has here. A device follows
        // its own name, whatever it becomes. Never the words of one that is not in Indigo now.
        const own = type === "scene" && opt && !opt.dataset.missing ? opt.text.trim() : "";
        put(f, "label", label || own, label || own);
        if (type === "device") {
            const state = body.querySelector(".fav-reading").value, low = num(body.querySelector(".fav-warnbelow").value), bad = num(body.querySelector(".fav-badbelow").value);
            put(f, "state", state, state);
            put(f, "warnBelow", low, state && !isNaN(low));
            put(f, "badBelow", bad, state && !isNaN(bad));
        }
        return f;
    }
    const favRow = (f, isNew) => makeRow({ was: f, isNew, moves: true, none: "New favourite", name: g => g.label || favOwn(g), says: favSays, fill: favFill, read: favRead });
    function drawFavourites(at) {
        const list = listOf(at, arr(base.favourites).map(f => favRow(f)), { words: "Add a favourite", go: l => addRow(l, favRow({}, true)) },
            "None yet. A favourite is a tile at the top of Home: a tap switches a device, runs a scene or opens a page.");
        list.id = "fav-list";
        at.appendChild(el(how(["A tap on a tile switches a device, runs a scene or opens a page. Leave a label blank and the tile uses the device\u2019s or the scene\u2019s own name.",
            "A device can show one of its readings instead, such as a voltage or a temperature. Two figures colour it: amber below the first, red below the second.",
            "A door shows whether it is closed, opening, open or closing, and a tap opens or closes it: give it the two scenes that do that. With a lock chosen as well it says Locked, Unlocked or Open, and a tap unlocks it."])));
        return { keys: ["favourites"], collect: lax => ({ favourites: readRows(list, lax) }) };
    }
    /* Every row of a list as it is to be stored, in the order they stand. */
    const readRows = (list, lax) => rowsOf(list).filter(real).map(r => r.now(lax)).filter(f => f !== null && f !== undefined);

    // ── Home: the user's own links ───────────────────────────────────────
    const goodUrl = u => /^https?:\/\//i.test(u) || /^\/(?![/\\])/.test(u);
    function linkFill(body, l) {
        body.innerHTML = `<div class="s-two">${box("Title", "link-title", l.title, 'type="text" maxlength="40"')}
            <div class="d-field"><label for="url-${++boxes}">Address</label><input type="text" id="url-${boxes}" class="link-url" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="http://192.168.1.50/page" value="${esc(l.url || "")}">
                <span class="d-s d-bad link-bad" hidden>The address needs http:// at the front.</span><button type="button" class="d-btn link-http" hidden>Put it there</button></div>
            ${box("A line about it, if you like", "link-desc", l.desc, 'type="text" maxlength="60"')}</div>`;
        const url = body.querySelector(".link-url"), said = [body.querySelector(".link-bad"), body.querySelector(".link-http")];
        const look = () => { const u = url.value.trim(), no = !!u && !goodUrl(u); said.forEach(n => { n.hidden = !no; }); if (no) url.setAttribute("aria-invalid", "true"); else url.removeAttribute("aria-invalid"); };
        url.addEventListener("change", look);
        // As soon as it can no longer come right, not as the box is left: that is when a button under it is being pressed, and it moved.
        url.addEventListener("input", () => { if (!/^(h|ht|htt|https?:?\/?)$/i.test(url.value.trim())) look(); });
        look();
        said[1].addEventListener("click", () => { url.value = "http://" + url.value.trim().replace(/^[/\\:]+/, ""); look(); url.focus(); changedAt(url); });
    }
    function linkRead(body, was, lax) {
        const at = c => body.querySelector(".link-" + c), title = at("title").value.trim(), url = at("url").value.trim(), desc = at("desc").value.trim();
        if (!lax) {
            if (!title) refuse(`${url ? "The link to " + url : "A link"} has no title. Give it one, or remove it.`, at("title"));
            if (!url) refuse(`The link ${title} has no address. Give it one, or remove it.`, at("url"));
            if (!goodUrl(url)) refuse(`The link ${title}: the address needs http:// at the front.`, at("url"));
        }
        // An icon set in an earlier version is kept, though no page draws one now.
        const l = Object.assign(copy(was || {}), { title, url });
        put(l, "desc", desc, desc);
        return l;
    }
    const linkRow = (l, isNew) => makeRow({ was: l, isNew, moves: true, none: "New link", name: f => f.title, says: f => f.desc || f.url || "Nothing typed yet", fill: linkFill, read: linkRead });
    function drawLinks(at) {
        const list = listOf(at, arr(base.customLinks).map(l => linkRow(l)), { words: "Add a link", go: l => addRow(l, linkRow({}, true)) },
            "None yet. A link opens another page, such as a router\u2019s or a set of graphs.");
        list.id = "link-list";
        at.appendChild(el(`<p class="d-s d-dim">Do not put a password or a code in an address: anyone on your network can read this list.</p>`));
        at.appendChild(el(how(["They are on Every page, under Your links, and each opens in a new tab. The title and the address are needed.",
            "This list can be read without a key by anyone on your network, and by anyone on the internet if you use Indigo\u2019s reflector, so the page a link opens should ask for its own login."])));
        return { keys: ["customLinks"], collect: lax => ({ customLinks: readRows(list, lax) }) };
    }

    // ── the house: its name ──────────────────────────────────────────────
    function drawName(at) {
        at.appendChild(el(`<div class="d-card d-pad"><label class="d-field s-short"><span>Name</span><input type="text" id="site-name-in" maxlength="40" value="${esc(base.siteName || "")}" placeholder="Dashboards"></label></div>`));
        return { keys: ["siteName"], collect: () => ({ siteName: at.querySelector("#site-name-in").value.trim() }) };
    }

    // ── the house: its rooms ─────────────────────────────────────────────
    const LISTS = [["tv", "TV and what goes with it", "f-tv", "Switches that have a TV section of their own on the room\u2019s page."],
        ["plugs", "Plugs and sockets", "f-plugs", "They have a section of their own on the room\u2019s page, and count as sockets, not lights."],
        ["switches", "Other switches", "f-switches", "Things that go on and off but are not lights, such as underfloor heating or a fan. They have a section of their own and never count as lights."],
        ["hideDeviceIds", "Leave off the room\u2019s page", "f-hide"],
        ["include.lights", "Always under Lights", "f-inc-lights"],
        ["include.windows", "Always under Windows and doors", "f-inc-windows"],
        ["include.sensors", "Always under Sensors", "f-inc-sensors", "For a device with a reading to show, such as a battery\u2019s voltage."],
        ["sortOrder.lights", "First in Lights", "f-sort-lights", "These come first, in this order, and the rest follow by the alphabet. A device named here stays under Lights even if its name stops saying it is one."],
        ["sortOrder.windows", "First in Windows and doors", "f-sort-windows"]];
    const under = (o, path) => path.split(".").reduce((v, k) => obj(v)[k], o);
    const NOTHING = "Nothing set", holds = v => (v && typeof v === "object" ? Object.values(v).some(holds) : v !== undefined && v !== null && v !== "" && v !== false);
    /* "2 doors, 1 appliance", or "Nothing set": what a shut room holds. What has no box, such as a sensor always under Motion, is only in the text. */
    function roomHolds(ex) {
        const n = (list, one) => (arr(list).length ? many(arr(list).length, one) : "");
        return [n(ex.doors, "door"), n(ex.appliances, "appliance"), n(LISTS.filter(l => arr(under(ex, l[0])).length), "device list")].filter(Boolean).join(", ") || (holds(ex) ? "Set under All the settings as text" : NOTHING);
    }
    /* Things inside a row: each is one block with its own Remove. */
    function blocks(at, cls, stored, make, words) {
        const wrap = at.querySelector("." + cls), KEEP = new WeakMap();
        const add = (was, isNew) => {
            const b = make(was);
            b.appendChild(el(`<div class="s-acts"><button type="button" class="d-btn s-gone">Remove this ${words}</button></div>`));
            b.querySelector(".s-gone").addEventListener("click", () => { b.remove(); changedAt(wrap); });
            wrap.appendChild(b);
            KEEP.set(b, { was, isNew, marks: marks(b, true) });
            return b;
        };
        arr(stored).forEach(d => add(d, false));
        const more = el(`<div class="s-acts"><button type="button" class="d-btn s-more">Add ${/^[aeiou]/.test(words) ? "an" : "a"} ${words}</button></div>`);
        more.querySelector("button").addEventListener("click", () => { const b = add({}, true), first = b.querySelector("input"); if (first) first.focus(); changedAt(wrap); });
        wrap.parentNode.appendChild(more);
        wrap.readAll = (read, lax) => [...wrap.children].map(b => {
            const k = KEEP.get(b), same = marks(b, true) === k.marks;
            return same ? (k.isNew ? null : k.was) : read(b, k.was, lax);
        }).filter(d => d !== null);
    }
    function doorBlock(door) {
        // A door that follows a door device has no relay or sensor to set here: only its label.
        if (door.deviceId) return el(`<div class="s-set">${box("Label", "d-label", door.label, `type="text" placeholder="${esc(deviceName(door.deviceId))}"`)}
            <p class="d-s d-dim">Follows ${esc(deviceName(door.deviceId))}. Opens with ${esc(door.openAction ? sceneName(door.openAction) : "nothing")} and closes with ${esc(door.closeAction ? sceneName(door.closeAction) : "nothing")}.</p></div>`);
        const b = el(`<div class="s-set">${box("Label", "d-label", door.label)}</div>`);
        b.appendChild(idBox("Relays that work it", "d-relays", door.relayIds));
        b.appendChild(idBox("Sensor that says it is open or shut", "d-contact", door.statusContactId ? [door.statusContactId] : [], "", true));
        b.appendChild(el(box("How long a relay stays on, in seconds", "d-pulse s-short", (Number(door.pulseMs) || PULSE_MS) / 1000, 'type="number" min="0.1" max="300" step="0.1"')));
        b.appendChild(el(tick("d-openon", door.openWhenContactOnState === true, "The door is open when its sensor is on")));
        return b;
    }
    const PULSE_MS = 1500;           // the plugin's own, when a door stores none (doors_mixin.py)
    function doorRead(b, was, lax) {
        const door = copy(was), label = b.querySelector(".d-label").value.trim();
        if (was.deviceId) { put(door, "label", label, label); return door; }
        const { now: relays, same } = idsIn(b, "d-relays", lax);
        if (!label && !relays.length) { if (!lax) refuse("A door has no label and no relay. Fill it in, or remove it.", b.querySelector(".d-label")); return null; }
        door.label = label;
        if (!same || !door.relayIds) door.relayIds = relays;
        putId(b, "d-contact", door, "statusContactId", lax);
        // Both are written only if they were stored, or are changed here: a room reads a missing one as 1.5 seconds and "off means open".
        const pulse = Math.round(num(b.querySelector(".d-pulse").value) * 1000) || PULSE_MS, on = !!b.querySelector(".d-openon").checked;
        if ("pulseMs" in was || pulse !== PULSE_MS) door.pulseMs = pulse;
        if ("openWhenContactOnState" in was || on) door.openWhenContactOnState = on;
        return door;
    }
    function applianceBlock(a) {
        const b = el(`<div class="s-set">${box("Label", "a-label", a.label)}</div>`);
        b.appendChild(idBox("Device that measures its power", "a-monitor", a.monitorId ? [a.monitorId] : [], "", true));
        b.appendChild(idBox("Device that follows its cycle, if there is one", "a-cycle", a.cycleId ? [a.cycleId] : [], "", true));
        return b;
    }
    function applianceRead(b, was, lax) {
        const a = copy(was), label = b.querySelector(".a-label").value.trim(), { now } = idsIn(b, "a-monitor", lax);
        if (!label && !now.length) { if (!lax) refuse("An appliance has no label and no device. Fill it in, or remove it.", b.querySelector(".a-label")); return null; }
        a.label = label;
        putId(b, "a-monitor", a, "monitorId", lax);
        putId(b, "a-cycle", a, "cycleId", lax);
        return a;
    }
    function roomFill(body, ex, row) {
        body.innerHTML = inner("Doors", `<div class="doors s-blocks"></div>`) + inner("Appliances", `<div class="apps s-blocks"></div>`) + inner("Lists of devices", `<div class="lists s-two"></div>`)
            + `<div class="s-acts"><button type="button" class="d-btn s-clear"${row.isStored ? "" : " hidden"}>Remove this room\u2019s settings</button></div>`;
        blocks(body, "doors", ex.doors, doorBlock, "door");
        blocks(body, "apps", ex.appliances, applianceBlock, "appliance");
        const lists = body.querySelector(".lists");
        LISTS.forEach(([path, label, cls, hint]) => lists.appendChild(idBox(label, cls, under(ex, path), hint)));
        body.querySelector(".s-clear").addEventListener("click", () => {
            if (window.confirm(`Remove all the settings for ${row.room}? The room keeps its page, sorted by its devices\u2019 kinds and names.`)) row.clear();
        });
    }
    function roomRead(body, was, lax) {
        const ex = copy(was || {}), of = (cls, read, key) => {
            const now = body.querySelector("." + cls).readAll(read, lax);
            if (JSON.stringify(now) !== JSON.stringify(arr(ex[key]))) put(ex, key, now, now.length);
        };
        of("doors", doorRead, "doors");
        of("apps", applianceRead, "appliances");
        LISTS.forEach(([path, , cls]) => {
            const [a, b] = path.split("."), { now, same } = idsIn(body, cls, lax);
            if (same) return;
            if (!b) { put(ex, a, now, now.length); return; }
            const group = Object.assign({}, obj(ex[a]));
            put(group, b, now, now.length);
            put(ex, a, group, Object.keys(group).length);
        });
        return ex;
    }
    const folderTicks = () => (arr(base.roomFolders).length ? base.roomFolders : arr(house.roomFoldersEffective));
    /* The rooms as the ticks have them now. */
    function roomNames() {
        const at = drawn.rooms && drawn.rooms.el;
        return at ? [...at.querySelectorAll("#room-folders input")].filter(b => b.checked).map(b => b.value) : folderTicks().slice();
    }
    function drawRooms(at) {
        const listed = arr(house.folders), on = folderTicks(), all = listed.concat(on.filter(f => !listed.includes(f)));
        const extras = obj(base.roomExtras), fresh = !!house.fresh;
        const ticks = all.map(f => tick("rf", on.includes(f), esc(f) + (listed.includes(f) ? "" : `<span class="d-s d-dim">Not in Indigo now</span>`), ` value="${esc(f)}"`)).join("");
        const card = el(fold("Folders that are rooms", `<p>Each of Indigo\u2019s device folders ticked here has a room page.</p><div id="room-folders" class="s-ticks">${ticks || emptyLine("There are no device folders in Indigo. Make one for each room and put its devices in it.")}</div>`, "", fresh || !on.length));
        const cnt = el(`<span class="d-s d-count"></span>`), sum = card.querySelector("summary");
        sum.insertBefore(cnt, sum.lastElementChild);
        at.appendChild(card);
        const row = (name, stored) => {
            const r = makeRow({ was: stored ? extras[name] : {}, room: name, isStored: stored, isNew: !stored, none: name, name: () => name, says: roomHolds, fill: roomFill, read: roomRead });
            r.li.dataset.room = name;
            r.li.querySelector("details").classList.add("room");
            r.clear = () => {
                const open = roomNames().includes(name) ? row(name, false) : null;
                if (open) { r.li.parentNode.insertBefore(open.li, r.li); open.li.querySelector("summary").focus(); }
                const list_ = r.li.parentNode;
                r.li.remove();
                changedAt(list_);
            };
            return r;
        };
        const known = [...new Set(on.concat(Object.keys(extras)))].sort((a, b) => a.localeCompare(b));
        const find = name => rowsOf(list).find(r => r.room.trim().toLowerCase() === String(name).trim().toLowerCase());
        at.appendChild(el(`<h3 class="d-b">A room\u2019s own settings</h3>`));
        at.appendChild(el(`<p class="d-dim">For a room whose devices need sorting by hand.</p>`));
        const list = listOf(at, known.map(n => row(n, n in extras)), { words: "Add a room\u2019s settings", go: l => {
            const said = window.prompt("Which room? Type its name exactly as its page has it, such as Living Room.");
            if (!said || !said.trim()) return;
            // One row a room: a second, blank one would win and wipe the lists of the first.
            const have = find(said), r = have || row(said.trim(), false);
            if (!have) l.appendChild(r.li);
            r.open();
            if (r.li.scrollIntoView) r.li.scrollIntoView({ block: "center" });
            r.li.querySelector("summary").focus();
        } }, "None yet. Tick the folders that are rooms, above.");
        list.id = "room-list";
        const counted = () => { cnt.textContent = roomNames().length + " of " + all.length; };
        // A folder ticked now is a room: it has its row at once.
        card.addEventListener("change", ev => {
            counted();
            const b = ev.target, have = b && b.value && find(b.value);
            if (b && b.checked && b.value && !have) list.appendChild(row(b.value, false).li);
            if (have && !b.checked && !have.isStored && !real(have)) have.li.remove();
            changedList(list);
        });
        at.appendChild(el(how(["A room\u2019s devices are sorted into lights, motion, windows and radiators by their kind and their name. Where that goes wrong, the lists of devices put it right.",
            "Start typing a device\u2019s name and choose it from the list. The cross beside a name takes it out. One that is no longer in Indigo is said to be so, and is kept until you take it out."])));
        cnt.textContent = on.length + " of " + all.length;
        return { keys: ["roomFolders", "roomExtras"], collect: lax => {
            const out = {}, now = roomNames(), kept = on.filter(f => now.includes(f)).concat(now.filter(f => !on.includes(f)));
            if (JSON.stringify(kept) !== JSON.stringify(on)) out.roomFolders = kept;
            const rooms = {}, rows = rowsOf(list);
            Object.keys(extras).concat(rows.map(r => r.room)).forEach(name => {
                const r = rows.find(x => x.room === name);
                if (!r || name in rooms) return;
                const ex = r.now(lax);
                if (r.isStored && !touched(r) || Object.keys(ex).length) rooms[name] = ex;
            });
            if (JSON.stringify(rooms) !== JSON.stringify(extras)) out.roomExtras = rooms;
            return out;
        } };
    }
    function changedList(list) { const card = list.closest(".d-card"); if (card) { list.hidden = !list.children.length; const p = card.querySelector(".s-none"); if (p) p.parentNode.hidden = !!list.children.length; } }

    // ── the house: scenes left off the Scenes page ───────────────────────
    // Stored as "folder:Name", a scene's number or its name. Each goes back as
    // it was stored while everything it stands for is still ticked.
    function drawScenes(at) {
        const hidden = arr(base.hiddenScenes).map(String), groups = arr(house.actionGroups), folders = {};
        groups.forEach(g => (folders[g.folder] = folders[g.folder] || []).push(g));
        const names_ = Object.keys(folders).sort((a, b) => a.localeCompare(b));
        const gone = hidden.filter(h => (h.startsWith("folder:") ? !folders[h.slice(7)] : !groups.some(g => String(g.id) === h || g.name === h)));
        const card = el(`<div class="d-card s-scenes"></div>`);
        if (groups.length || gone.length) at.appendChild(el(`<label class="d-field s-short"><span>Find a scene</span><input type="search" id="scene-find" data-loose autocomplete="off"></label>`));
        names_.forEach(f => {
            card.appendChild(el(`<details class="d-fold s-folder" data-folder="${esc(f)}"><summary class="d-row"><span class="d-txt d-b">${esc(f)}</span><span class="d-s d-count"></span>${I("next")}</summary><div class="d-pad d-fold-in">
                ${tick("s-whole", hidden.includes("folder:" + f), "The whole folder", ` data-folder="${esc(f)}"`)}
                <div class="s-ticks">${folders[f].map(g => tick("s-item", hidden.includes(String(g.id)) || hidden.includes(g.name), esc(g.name), ` data-id="${g.id}"`)).join("")}</div></div></details>`));
        });
        if (gone.length) card.appendChild(el(`<details class="d-fold s-folder"><summary class="d-row"><span class="d-txt d-b">Not in Indigo now</span><span class="d-s d-count"></span>${I("next")}</summary><div class="d-pad d-fold-in"><p>Left off when they were there, and kept until you untick them.</p>
            <div class="s-ticks">${gone.map(h => tick("s-gone-item", true, esc(h.startsWith("folder:") ? h.slice(7) + ", a folder" : /^\d+$/.test(h) ? "Scene " + h : h), ` data-was="${esc(h)}"`)).join("")}</div></div></details>`));
        if (!card.children.length) card.appendChild(el(`<div class="d-pad">${emptyLine("There are no scenes in Indigo. Indigo calls them action groups.")}</div>`));
        at.appendChild(card);
        const counts = () => card.querySelectorAll(".s-folder").forEach(d => {
            const c = d.querySelector(".d-count"), n = [...d.querySelectorAll(".s-item,.s-gone-item")].filter(b => b.checked).length, whole = d.querySelector(".s-whole");
            c.textContent = whole && whole.checked ? "All left off" : n ? n + " left off" : "";
        });
        card.addEventListener("change", counts);
        counts();
        const find = at.querySelector("#scene-find");
        if (find) find.addEventListener("input", () => {
            const want = find.value.trim().toLowerCase();
            card.querySelectorAll(".s-folder").forEach(d => {
                let any = false;
                d.querySelectorAll(".s-ticks .d-tick").forEach(l => { const fits = !want || l.textContent.toLowerCase().includes(want); l.hidden = !fits; any = any || fits; });
                const whole = d.querySelector(".s-whole");
                if (whole) whole.closest("label").hidden = !!want;
                d.hidden = !any;
                d.open = !!want && any;
            });
        });
        at.appendChild(el(how(["What is ticked here is left off the Scenes page. Tick the whole folder and whatever is put in it later is left off as well.", "Left off, a scene still runs: from a favourite, from a room, and from Indigo itself."])));
        return { keys: ["hiddenScenes"], collect: () => {
            const items = [...card.querySelectorAll(".s-item")].map(b => ({ on: b.checked, id: String(b.dataset.id) })), out = [];
            const named = h => groups.filter(g => g.name === h || String(g.id) === h).map(g => String(g.id));
            const left = new Set(items.filter(i => i.on).map(i => i.id));
            const covered = new Set();
            hidden.forEach(h => {
                let keep;
                if (h.startsWith("folder:")) { const w = [...card.querySelectorAll(".s-whole,.s-gone-item")].find(b => (b.dataset.was || "folder:" + b.dataset.folder) === h); keep = !!w && w.checked; }
                else { const ids = named(h); keep = ids.length ? ids.every(i => left.has(i)) : [...card.querySelectorAll(".s-gone-item")].some(b => b.dataset.was === h && b.checked); if (keep) ids.forEach(i => covered.add(i)); }
                if (keep) out.push(h);
            });
            card.querySelectorAll(".s-whole").forEach(b => { const h = "folder:" + b.dataset.folder; if (b.checked && !out.includes(h)) out.push(h); });
            items.forEach(i => { if (i.on && !covered.has(i.id)) out.push(i.id); });
            return { hiddenScenes: out };
        } };
    }

    // ── the house: its cameras ───────────────────────────────────────────
    /* The makes and where the video of each usually is, from the plugin. An older plugin sends none: the two it knew. */
    function cameraMakes() {
        const got = house.cameraMakes;
        if (Array.isArray(got) && got.length) return got;
        return [{ id: "dahua", label: "Dahua", main: "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=0", sub: "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=2" },
            { id: "hikvision", label: "Hikvision", main: "rtsp://{host}:554/Streaming/Channels/101", sub: "rtsp://{host}:554/Streaming/Channels/102" }];
    }
    /* A make this page does not know is kept, not swapped for the first. */
    function makeOptions(want) {
        const makes = cameraMakes();
        return makes.map(m => option(m.id, m.label, m.id === want)).join("")
            + (want && want !== "other" && !makes.some(m => m.id === want) ? option(want, want, true) : "")
            + option("other", "Other (type the address)", want === "other");
    }
    function makeAddress(vendor, host, stream) {
        const m = cameraMakes().find(x => x.id === vendor);
        return !m || !host ? "" : (stream === "main" ? m.main : m.sub).split("{host}").join(host);
    }
    /* Cameras the shared login is not sent to: not approved on the Mac, and with no login of their own. */
    function waiting(cams) {
        if (!Array.isArray(house.cameraLoginHosts)) return [];
        return arr(cams).map(c => String((c && c.host) || "").trim()).filter(h => h && !house.cameraLoginHosts.includes(h) && !arr(house.cameraOwnLoginHosts).includes(h));
    }
    const camRooms = c => (Array.isArray(c.room) ? c.room : String(c.room || "").split(",")).map(r => String(r).trim()).filter(Boolean);
    function camFill(body, c, row) {
        const rooms = roomNames().slice().sort((a, b) => a.localeCompare(b)), mine = camRooms(c), rest = mine.filter(r => !rooms.includes(r));
        body.innerHTML = `<div class="s-two">${box("Name", "c-name", c.name)}${box("Address", "c-host", c.host, 'type="text" autocapitalize="off" spellcheck="false" placeholder="192.168.1.50"')}
            ${choose("Make", "c-vendor", makeOptions(c.vendor))}${choose("Picture", "c-stream", option("", "Smaller, loads faster", c.stream !== "main") + option("main", "Full", c.stream === "main"))}</div>
            <div data-main>${tick("c-main", row.onHome, "On Home")}</div>`
            + inner("Rooms and video address", `<div class="c-rooms"><p class="d-dim">Rooms whose pages show it</p><div class="s-ticks">${rooms.map(r => tick("c-room", mine.includes(r), esc(r), ` value="${esc(r)}"`)).join("")}</div></div>
                ${box("Other rooms, with commas", "c-other", rest.join(", "))}${box("Video address, if this camera\u2019s is not the usual one", "c-rtsp", c.rtsp, 'type="text" autocapitalize="off" spellcheck="false"')}`);
        const at = k => body.querySelector(".c-" + k);
        const show = () => {
            const typed = at("rtsp").value.trim(), other = at("vendor").value === "other";
            at("rtsp").setAttribute("placeholder", makeAddress(at("vendor").value, at("host").value.trim(), at("stream").value) || "rtsp://address:554/path");
            // A typed address names its own picture, so the choice does not apply to it.
            at("stream").disabled = other || !!typed;
            if (other && !typed) body.querySelector("details").open = true;
        };
        ["input", "change"].forEach(t => body.addEventListener(t, show));
        show();
    }
    function camRead(body, was, lax) {
        const at = k => body.querySelector(".c-" + k).value.trim(), field = k => body.querySelector(".c-" + k);
        const c = Object.assign(copy(was || {}), { host: at("host"), name: at("name"), vendor: field("vendor").value }), who = c.name || c.host;
        if (!lax) {
            if (!c.name) refuse(who ? `The camera at ${c.host} has no name.` : "A camera has no name and no address. Fill them in, or remove it.", field("name"));
            if (!c.host) refuse(`The camera ${c.name} has no address.`, field("host"));
            if (c.vendor === "other" && !at("rtsp")) refuse(`The camera ${c.name} needs its video address, as its make is not one the plugin knows.`, field("rtsp"));
        }
        const typed = at("rtsp"), full = field("stream").value === "main";
        put(c, "rtsp", typed, typed || c.vendor === "other");
        if (typed || c.vendor === "other") delete c.stream;
        else if (full) c.stream = "main";
        else if (c.stream === "main") delete c.stream;           // the smaller one is what is meant when none is stored
        const ticked = [...body.querySelectorAll(".c-room")].filter(b => b.checked).map(b => b.value), typedRooms = at("other").split(",").map(r => r.trim()).filter(Boolean);
        const now = ticked.concat(typedRooms), old = camRooms(was || {}), rooms = old.filter(r => now.includes(r)).concat(now.filter(r => !old.includes(r)));
        if (JSON.stringify(rooms) !== JSON.stringify(old)) put(c, "room", rooms.length === 1 ? rooms[0] : rooms, rooms.length);
        return c;
    }
    const camOnHome = r => (r.drawn ? !!r.body.querySelector(".c-main").checked : r.onHome);
    const camHost = r => (r.drawn ? r.body.querySelector(".c-host").value.trim() : String((r.was || {}).host || ""));
    /* The cameras as the rows stand now: [{host, name}], those with no address left out. */
    const camerasNow = () => rowsOf(drawn.cameras && drawn.cameras.list).map(r => ({ host: camHost(r), name: r.drawn ? r.body.querySelector(".c-name").value.trim() : (r.was || {}).name, row: r })).filter(c => c.host);
    function drawCameras(at) {
        const stored = arr(base.cameras), main = arr(base.mainCameras), shut = waiting(stored);
        const row = (c, isNew) => {
            const r = makeRow({ was: c, isNew, moves: true, none: "New camera", onHome: main.includes((c || {}).host), name: f => f.name || f.host,
                says(f) { return [f.host && shut.includes(f.host) ? "Waiting for approval" : "", (cameraMakes().find(m => m.id === f.vendor) || {}).label || (f.vendor === "other" ? "Another make" : f.vendor), camOnHome(this) ? "on Home" : "", camRooms(f).length ? "in " + camRooms(f).join(", ") : ""].filter(Boolean).join(", "); },
                fill: camFill, read: camRead, gone: () => cameraLists() });
            return r;
        };
        if (shut.length) at.appendChild(el(`<div class="d-card d-pad" id="cam-login-note"><p><b class="d-b">Not yet approved for the camera login: ${esc(shut.map(h => (stored.find(c => c.host === h) || {}).name || h).join(", "))}.</b></p>
            <p class="d-dim">The shared camera login is only sent to addresses approved on the Indigo Mac, so ${shut.length === 1 ? "this camera is" : "these cameras are"} asked for pictures without it and will show only if ${shut.length === 1 ? "it needs" : "they need"} no login.
            If you added or changed ${shut.length === 1 ? "it" : "them"} yourself, open Plugins, Dashboards, Configure on the Mac, press Save, then restart the plugin.</p></div>`));
        const list = listOf(at, stored.map(c => row(c)), { words: "Add a camera", go: l => { addRow(l, row({ vendor: "dahua" }, true)); } }, "None yet. A camera needs its address and its make.");
        list.id = "cam-list";
        list.addEventListener("input", () => cameraLists());
        list.addEventListener("change", () => cameraLists());
        at.appendChild(el(`<p class="d-s d-dim">A change to a camera needs the Dashboards plugin restarted.</p>`));
        at.appendChild(el(how([
            "The address is the camera\u2019s own on your network, with no port. For the makes in the list the plugin knows where the video usually is, and shows it in grey in the box for the video address: type another there only if your model differs.",
            "For a make that is not in the list choose Other and type the camera\u2019s own video address, such as <code>rtsp://192.168.1.50:554/stream1</code>, which its manual or its maker\u2019s website gives. Leave the user name and password out of it: the shared camera login, or one of its own, is set under Plugins, Dashboards, Configure in Indigo and added for you.",
            "The picture is the full one, or a smaller one that loads faster, which is the usual choice. On Home puts it among the cameras on Home, in the order they have here.",
            "The Cameras page times the connection and shows as many cameras live as it can carry, at home or away, up to six unless <code>livePoolSize</code> under All the settings as text says another number, 0 to 12. The rest are pictures that refresh every second or two. Each live one costs about 1.4 Mbit/s on the network and some work for the device showing it, so an older tablet may be happier with fewer. Through the Indigo reflector none are live.",
            "A camera gets a new picture every two seconds only while a page is showing it. The rest get one every five minutes, so that Home can still say when a camera goes offline: <code>stillsIdleMinutes</code> there says another number, 0 to 60, where 0 takes none while nobody is watching.",
            "Only Dahua and Hikvision have been tried on real cameras. The guide\u2019s Cameras page lists what catches people out with the others."])));
        return { keys: ["cameras", "mainCameras"], list, collect: lax => {
            const rows = rowsOf(list).filter(real), cams = rows.map(r => r.now(lax));
            const out = { cameras: cams }, moved = rows.some((r, i) => i && r.n < rows[i - 1].n), on = rows.filter(r => camOnHome(r) && camHost(r));
            // The order on Home is the stored one while no row was moved: a camera's place there is not its place here.
            const kept = moved ? [] : main.map(h => on.find(r => r.was && r.was.host === h && !r.isNew)).filter(Boolean);
            out.mainCameras = kept.concat(on.filter(r => !kept.includes(r))).map(camHost);
            return out;
        } };
    }
    // The camera chosen for Home's picture, and the unused swap, follow the camera and not its address.
    const chosen = {};
    function cameraLists() {
        const cams = camerasNow(), all = [["picture", "homePicture", "#home-picture"], ["experts", "swapOutHost", "#swap-out"]];
        all.forEach(([part, key, at]) => {
            const sel = drawn[part] && drawn[part].el.querySelector(at);
            if (!sel) return;
            if (!(key in chosen)) {
                const want = String(base[key] || "");
                chosen[key] = want === "none" ? "none" : (cams.find(c => c.host === want) || {}).row || "";
                sel.addEventListener("change", () => { chosen[key] = sel.value === "none" ? "none" : (camerasNow().find(c => c.host === sel.value) || {}).row || ""; });
            }
            const now = chosen[key] === "none" ? "none" : (cams.find(c => c.row === chosen[key]) || {}).host || "";
            sel.innerHTML = (key === "homePicture" ? option("", "The first one on Home", !now) : option("", "The last in the list", !now)) + cams.map(c => option(c.host, c.name || c.host, c.host === now)).join("")
                + (key === "homePicture" ? option("none", "No picture", now === "none") : "");
            sel.value = now;
        });
    }
    function drawPicture(at) {
        at.appendChild(el(`<div class="d-card d-pad"><label class="d-field s-short"><span>Camera</span><select id="home-picture"></select></label></div>`));
        at.appendChild(el(how(["The picture is on Home\u2019s first screen, and a press on it opens Cameras with that camera chosen. The first one on Home is the first camera that is ticked for Home. This choice is used at once, with no restart."])));
        return { keys: ["homePicture"], collect: () => ({ homePicture: at.querySelector("#home-picture").value }) };
    }

    // ── things: what must stay on ────────────────────────────────────────
    // Only what a person has said is stored, {"<id>": true or false}. The rest is
    // judged by the plugin as devices come and go ("itself").
    function drawStayOn(at) {
        const said = obj(base.mustStayOn), rows = arr(house.stayOnDevices).slice();
        Object.keys(said).forEach(id => { if (said[id] === true && !rows.some(d => String(d.id) === id)) rows.push({ id, name: names[id] || deviceName(id), itself: false }); });
        const on = d => (typeof said[d.id] === "boolean" ? said[d.id] : d.itself === true);
        const line = d => tick("so-item", on(d), esc(d.name), ` data-id="${esc(d.id)}" data-itself="${d.itself === true ? 1 : 0}"`);
        const first = rows.filter(d => d.itself === true || on(d)), rest = rows.filter(d => !first.includes(d));
        at.appendChild(el(`<div class="d-card d-pad"><div class="s-ticks" id="stay-on-first">${first.map(line).join("") || emptyLine(rows.length ? "Nothing so far." : "Nothing yet. Once Indigo has a plug or a switch, you can tick it here.")}</div></div>`));
        if (rest.length) at.appendChild(el(fold("Every other plug and switch", `<div class="s-ticks" id="stay-on-rest">${rest.map(line).join("")}</div>`, String(rest.length))));
        at.appendChild(el(how(["The plugin ticks what it can tell by itself: a fridge or freezer, the server, network storage and network gear by their names, and a meter that has no switch. Untick one to give it its switch back, and tick anything else that must not go off, such as medical equipment.",
            "A favourite made of one still switches it."])));
        return { keys: ["mustStayOn"], collect: () => {
            const out = Object.assign({}, said);
            at.querySelectorAll(".so-item").forEach(b => {
                const id = b.dataset.id;
                // A tick that agrees with the plugin is no choice, unless it was one before.
                if (b.checked === (b.dataset.itself === "1") && said[id] !== b.checked) delete out[id];
                else out[id] = b.checked;
            });
            return { mustStayOn: out };
        } };
    }

    // ── things: rows of a thing and something about it ───────────────────
    /* The meters, with the chosen one kept though it is no meter now. */
    function meterOptions(id) {
        const n = Number(id), list = arr(house.meterDevices).map(m => ({ id: Number(m.id), name: m.name }));
        if (id && !list.some(m => m.id === n)) list.push({ id: n, name: names[n] ? names[n] + ", not a meter now" : deviceName(n) });
        return option("", "Choose\u2026", !id) + list.map(m => option(m.id, m.name, !!id && m.id === n)).join("");
    }
    const meterName = id => (meter(id) || {}).name || deviceName(id);
    function pairs(at, id, make, words, none) {
        const card = el(`<div class="d-card d-pad"><div id="${id}" class="s-blocks"></div>${emptyLine(none)}</div>`), list = card.querySelector("#" + id);
        const seen = () => { card.querySelector(".s-none").hidden = !!list.children.length; };
        const add = (a, b) => {
            const r = make(a, b);
            r.appendChild(el(`<button type="button" class="d-btn s-gone">Remove</button>`));
            r.querySelector(".s-gone").addEventListener("click", () => { const near = r.nextElementSibling || r.previousElementSibling; r.remove(); seen(); const to = near && near.querySelector(".s-gone"); if (to) to.focus(); changedAt(list); });
            list.appendChild(r);
            seen();
            return r;
        };
        const more = el(`<div class="s-acts"><button type="button" class="d-btn" id="${id.replace("list", "add")}">${words}</button></div>`);
        more.querySelector("button").addEventListener("click", () => { add("", "").querySelector("select").focus(); changedAt(list); });
        at.appendChild(card);
        at.appendChild(more);
        seen();
        return { list, add };
    }
    function drawFedBy(at) {
        const { list, add } = pairs(at, "fedby-list", (child, parent) => el(`<div class="s-pair fedby-row">${choose("This meter", "fedby-child", meterOptions(child))}${choose("Is fed by", "fedby-parent", meterOptions(parent))}</div>`),
            "Add a fed meter", arr(house.meterDevices).length ? "None yet." : "Nothing yet. Once Indigo has a plug that measures its power, you can choose it here.");
        const kept = obj(base.meterFedBy);
        Object.keys(kept).forEach(c => add(c, kept[c]));
        at.appendChild(el(how(["A plug that gets its power through another plug is measured by both. Say which here, and the totals on the Plugs page count that electricity once. Each still shows its own figures."])));
        return { keys: ["meterFedBy"], collect: lax => {
            const out = {}, row = {};
            [...list.querySelectorAll(".fedby-row")].forEach(r => {
                const c = r.querySelector(".fedby-child"), p = r.querySelector(".fedby-parent");
                if (!c.value && !p.value) return;
                if (lax && (!c.value || !p.value || c.value === p.value)) return;
                if (!c.value || !p.value) refuse("Choose both meters in each row under Meters fed by other meters, or remove the row.", c.value ? p : c);
                if (c.value === p.value) refuse(`${meterName(c.value)} cannot be fed by itself.`, p);
                if (!lax && c.value in out && out[c.value] !== Number(p.value)) refuse(`${meterName(c.value)} cannot be fed by two others.`, p);
                out[c.value] = Number(p.value);
                row[c.value] = p;
            });
            if (!lax) Object.keys(out).forEach(start => {
                const seen = new Set();
                for (let i = start; i in out && !seen.has(i);) {
                    seen.add(i);
                    i = String(out[i]);
                    if (i === start) refuse(`${meterName(start)} is fed round in a circle, back to itself. Change one of those rows.`, row[start]);
                }
            });
            return { meterFedBy: out };
        } };
    }
    // {"<id>": watts}, read by DashTile.runs: a boiler at rest draws a few watts and is no news.
    const RUNS_MAX = 3000;
    function drawRunsAbove(at) {
        const { list, add } = pairs(at, "runs-list", (id, watts) => el(`<div class="s-pair runs-row">${choose("This thing", "runs-id", meterOptions(id))}${box("Counts as running above, in watts", "runs-watts", watts, `type="number" min="1" max="${RUNS_MAX}" step="1" inputmode="numeric"`)}</div>`),
            "Add one", arr(house.meterDevices).length ? "None yet. Everything goes by the figures under How this works." : "Nothing yet. Once Indigo has a plug that measures its power, you can choose it here.");
        const kept = obj(base.runsAbove);
        Object.keys(kept).forEach(id => add(id, kept[id]));
        at.appendChild(el(how(["A plug counts as in use on Home from 10 watts, a television from 20, and on What\u2019s on anything counts from one. Where that is wrong for a thing, a boiler that draws six at rest or a charger that needs only five, say here how much it draws when it is running.",
            "Below that the pages say \u201cOn, not running\u201d. It changes words only: nothing is switched by it. What must stay on, and a fridge or a freezer, are not touched by it."])));
        return { keys: ["runsAbove"], collect: lax => {
            const out = {};
            [...list.querySelectorAll(".runs-row")].forEach(r => {
                const id = r.querySelector(".runs-id"), w = r.querySelector(".runs-watts"), raw = w.value.trim(), n = Number(raw), good = !!raw && Number.isInteger(n) && n >= 1 && n <= RUNS_MAX;
                if (!id.value && !raw || lax && (!id.value || !good)) return;
                if (!id.value) refuse("Choose the thing in each row under What counts as running, or remove the row.", id);
                if (!good) refuse(`Give ${meterName(id.value)} whole watts from 1 to ${RUNS_MAX}.`, w);
                if (!lax && id.value in out) refuse(`${meterName(id.value)} is there twice under What counts as running.`, id);
                out[id.value] = n;
            });
            return { runsAbove: out };
        } };
    }

    // ── things: heating and sensors ──────────────────────────────────────
    function drawSensors(at) {
        const not = arr(base.notRoomTemp).map(Number), silent = obj(base.contactSilent), rows = arr(house.thermostats).slice();
        not.forEach(id => { if (!rows.some(t => Number(t.id) === id)) rows.push({ id, name: names[id] ? names[id] + ", not a thermostat now" : deviceName(id) }); });
        at.appendChild(el(`<div class="d-card d-pad s-blocks"><p>Thermostats that do not measure a room\u2019s air</p><div class="s-ticks" id="notroom-list">${rows.map(t => tick("nr-item", not.includes(Number(t.id)), esc(t.name), ` data-id="${Number(t.id)}"`)).join("") || emptyLine("There are no thermostats in Indigo.")}</div></div>`));
        at.appendChild(el(`<div class="d-card d-pad"><label class="d-field s-short"><span>Hours before a window or door sensor counts as not heard from</span><input type="number" id="silent-hours" min="0" max="720" step="1" inputmode="numeric" placeholder="25" value="${esc(silent.hours == null ? "" : String(silent.hours))}"></label></div>`));
        at.appendChild(el(how(["Tick any thermostat that does not measure a room\u2019s air, such as an underfloor probe. It keeps its card on the Heating page, and is left out of the house\u2019s average, coldest and warmest.",
            "A window or door sensor not heard from for so many hours is shown as \u201cnot heard from\u201d. Blank is 25, and 0 switches the check off. Only sensors that say when they were last heard are checked (Zigbee2MQTT\u2019s do). A sensor that checks in more often can have a shorter limit of its own, under <code>contactSilent.byDevice</code> in All the settings as text."])));
        const hours0 = at.querySelector("#silent-hours").value;
        return { keys: ["notRoomTemp", "contactSilent"], collect: () => {
            const ids = [...at.querySelectorAll(".nr-item")].filter(b => b.checked).map(b => Number(b.dataset.id)), out = {}, raw = at.querySelector("#silent-hours").value.trim();
            const kept = not.filter(i => ids.includes(i)).concat(ids.filter(i => !not.includes(i)));
            if (JSON.stringify(kept) !== JSON.stringify(not)) out.notRoomTemp = kept;
            if (raw !== hours0) { out.contactSilent = Object.assign({}, silent); put(out.contactSilent, "hours", Number(raw), raw !== ""); }
            return out;
        } };
    }

    // ── money and people ─────────────────────────────────────────────────
    const MONEY = [["systemCost", "What it all cost, in pounds with any VAT", 'type="number" min="0" step="1" placeholder="Such as 12000"'], ["installDate", "The day it started working", 'type="date"'],
        ["quoteAnnualSaving", "Saving a year the quote promised, in pounds", 'type="number" min="0" step="1"'], ["quoteAnnualKwh", "Solar a year the quote promised, in kWh", 'type="number" min="0" step="1"'],
        ["quotePaybackYears", "Years the quote said it would take to pay for itself", 'type="number" min="0" step="0.5"'], ["exportLimitKw", "Most you can send to the grid, in kW", 'type="number" min="0" step="0.1" placeholder="Blank if there is no limit"']];
    function drawMoney(at) {
        const s = obj(base.savings), was = {};
        at.appendChild(el(`<div class="d-card d-pad"><div class="s-two">${MONEY.map(([k, label, more]) => box(label, "sav-" + k, s[k], more)).join("")}</div></div>`));
        MONEY.forEach(([k]) => { was[k] = at.querySelector(".sav-" + k).value; });
        at.appendChild(el(how(["With these the Money page can say how far the solar and battery have paid for themselves, and how they compare with what the installer promised. Leave any of them blank to leave that part out."])));
        return { keys: ["savings"], collect: () => {
            const out = Object.assign({}, s);
            MONEY.forEach(([k]) => { const v = at.querySelector(".sav-" + k).value.trim(); if (v !== was[k].trim()) out[k] = v; });
            return { savings: out };
        } };
    }
    function drawDeviceNames(at) {
        at.appendChild(el(`<div class="d-card d-pad"><label class="d-field"><span>Names, one to a line</span><textarea id="device-names" rows="6" spellcheck="false">${esc(arr(base.deviceNames).join("\n"))}</textarea><span class="d-s d-dim">20 at most, 40 letters each.</span></label></div>`));
        at.appendChild(el(how(["List the phones, tablets and computers that use these pages, such as \u201cSam\u2019s iPhone\u201d. Each browser then asks once which it is, and sends that name with every command, and with what it asks the plugin, for a server that keeps a record of who sent what. It is a label, not a login.",
            "Leave it blank and nothing is asked or sent."])));
        return { keys: ["deviceNames"], collect: () => ({ deviceNames: at.querySelector("#device-names").value.split("\n").map(n => n.trim()).filter(Boolean) }) };
    }
    function drawGuests(at) {
        // The pass after the # is what lets a device in (3.116.0): without it the page pairs nobody.
        const here = window.location.origin + "/public/dashboards/guest.html", own = /^https?:\/\/(127\.|localhost)/i.test(here) && window.DashUI && DashUI.lanUrl ? DashUI.lanUrl("guest.html") : "",
            url = (own || here) + "#" + encodeURIComponent(house.guestToken || ""), away = /indigodomo\.net$/i.test(window.location.hostname);
        at.appendChild(el(`<div class="d-card d-pad s-blocks"><div class="s-pair"><label class="d-field"><span>Guest address</span><input type="text" id="guest-url" readonly data-loose value="${esc(url)}"></label><button type="button" class="d-btn" id="guest-copy">Copy</button></div>
            <p class="d-s d-dim" id="guest-said" role="status">${away ? "You are reading this over the reflector: open the guest address on the home network, not this one." : ""}</p>${inner("Show the guest code", `<label class="d-field"><span>Guest code, which the plugin makes and changes itself</span><input type="text" id="guest-token" readonly data-loose value="${esc(house.guestToken || "")}"></label>`)}</div>`));
        const field = at.querySelector("#guest-url"), said = at.querySelector("#guest-said");
        at.querySelector("#guest-copy").addEventListener("click", async () => {
            // A page that is not https has no clipboard to write to: the older way, by the selected words.
            let ok = false;
            try { await window.navigator.clipboard.writeText(field.value); ok = true; }
            catch (e) { field.focus(); field.select(); try { ok = window.document.execCommand("copy"); } catch (_) { ok = false; } }
            said.textContent = ok ? "Copied." : "This browser would not copy it. It is selected: copy it by hand.";
        });
        at.appendChild(el(how(["Open the whole address on the guest\u2019s own device: such as a tablet on the wall. For a visitor, choose Plugins, Dashboards, Show Guest Access Info in Indigo, which makes an address that works once. It works on the home network and over Tailscale only. Anybody there who has the address can look in, so keep it to yourself.",
            "A guest\u2019s device holds no key, so it cannot switch anything, but it can read every device\u2019s name and state and watch the cameras live. Indigo\u2019s variables are hidden from it, except any named under <code>guestVariables</code> in All the settings as text.",
            "To shut out every guest\u2019s device, choose Plugins, Dashboards, Rotate Guest Link and Camera-Stills Folder in Indigo."])));
        return { keys: [], collect: () => ({}) };
    }
    /* The PIN never leaves its own box but to be saved: the text of the settings says only that it is there. */
    function drawPin(at) {
        const set = !!came.controlPinSet;
        at.appendChild(el(`<div class="d-card d-pad s-blocks"><label class="d-field s-short"><span>${set ? "A new PIN" : "PIN"}</span><input type="password" id="sec-pin" inputmode="numeric" value="" autocomplete="new-password" autocapitalize="off" spellcheck="false" placeholder="${set ? "One is set. Leave blank to keep it" : "None set"}"></label>
            ${set ? `<label class="d-tick"><input type="checkbox" id="sec-pin-clear"><span>Remove the PIN</span></label>` : ""}<div id="sec-pin-ids"></div></div>`));
        at.querySelector("#sec-pin-ids").appendChild(idBox("Devices that ask for it", "f-pin-ids", base.pinRequired, "Such as a front door\u2019s lock or a garage door\u2019s relays."));
        at.appendChild(el(how(["The devices listed here ask for this PIN once each time a browser is opened, before they do anything, and so does a scene or a door button that works one of them. A scene that works it from inside a script cannot be told, so it does not ask. It slows down a shared or family device; it is not a lock."])));
        return { keys: ["controlPin", "pinRequired"], collect: lax => {
            const out = {}, clear = at.querySelector("#sec-pin-clear"), typed = at.querySelector("#sec-pin").value.trim(), { now, same } = idsIn(at, "f-pin-ids", lax);
            if (clear && clear.checked) out.controlPin = "clear"; else if (typed) out.controlPin = typed;
            if (!same) out.pinRequired = now;
            return out;
        } };
    }

    // ── for experts ──────────────────────────────────────────────────────
    const TYPED = "(typed above)";
    let written = "";
    const NO_BOX = [["livePoolSize", "how many cameras the Cameras page may show live at once, 0 to 12"], ["stillsIdleMinutes", "minutes between pictures of a camera nobody is watching, 0 to 60"],
        ["guestVariables", "the Indigo variables a guest\u2019s device may read"], ["contactSilent.byDevice", "a limit of its own for one window or door sensor"], ["floorPlan", "the drawing on the Floor plan page"],
        ["arrayKwp", "the rating of your solar panels"], ["actionWatch", "what confirms that a scene has run"], ["mainLight, openLoop, fire, and more of include", "under a room in roomExtras"], ["vehicles", "kept from an earlier version, used by no page now"]];
    function drawExperts(at) {
        at.appendChild(el(`<div class="d-card d-pad s-blocks"><label class="d-field"><span>The settings</span><textarea id="raw-json" rows="14" spellcheck="false" autocapitalize="off" data-loose></textarea></label>
            <p class="d-s d-bad" id="raw-no" role="alert" hidden></p>
            <div class="s-acts"><button type="button" class="d-btn" id="raw-from">Fill from the form</button><button type="button" class="d-btn" id="raw-apply">Put into the form</button></div></div>`));
        at.appendChild(el(fold("Settings that have no box", `<p>These are set here and nowhere else. The guide\u2019s Configuration page says what each may hold.</p><ul class="s-plain">${NO_BOX.map(([k, w]) => `<li><code>${k}</code>: ${w}</li>`).join("")}</ul>`)));
        at.appendChild(el(fold("Kept from an earlier version", `<label class="d-field s-short"><span>Camera that gave up its live picture for another</span><select id="swap-out"></select></label><p>No page uses it now.</p>`)));
        at.appendChild(el(how(["All of the settings as the form holds them, for anything it does not cover. They are kept in <code>dashboards_config.json</code>.", "Fill from the form writes this box again from the form. Put into the form does the reverse. Save writes what the form holds, so after a change here press Put into the form first: Save refuses while this box has changes that are not in the form.",
            "A setting of a name that this version does not know is kept. A detail that this version does not know inside a camera, a favourite, a link, the costs or the hours of silence is left out by the next Save.",
            "A new PIN is never written here. Where one has been typed the text says \u201c(typed above)\u201d."])));
        return { keys: ["swapOutHost"], collect: () => ({ swapOutHost: at.querySelector("#swap-out").value }) };
    }
    const rawBox = () => drawn.experts && drawn.experts.el.querySelector("#raw-json");
    /* True when the text holds something the page did not put there and that is not in the form. */
    const textWaits = () => { const b = rawBox(); return !!b && b.value !== written; };
    /* The settings as text, from the form as it is now. Refuses what a Save would. */
    function fillText(was) {
        const now = was ? without(base) : toSend(), b = rawBox();
        if (now.controlPin && now.controlPin !== "clear") now.controlPin = TYPED;
        b.value = JSON.stringify(now, null, 2);
        written = b.value;
    }
    /* The text into the form. Text that the form cannot show throws, and changes nothing: it is drawn first where nobody sees it. */
    function takeText(home) {
        let typed;
        try { typed = JSON.parse(rawBox().value); }
        catch (e) { throw new Error("That text is not finished: " + e.message + "."); }
        if (!plain(typed)) throw new Error("The settings start with { and end with }.");
        const odd = (key, right) => arr(typed[key]).find(v => !right(v)), look = v => ` Look for one that says ${JSON.stringify(v)}.`;
        let no = odd("cameras", plain);
        if (no !== undefined) throw new Error("Every entry in \u201ccameras\u201d must start with { and end with }." + look(no));
        no = odd("roomFolders", v => typeof v === "string");
        if (no !== undefined) throw new Error("Every name in \u201croomFolders\u201d must be in quotation marks." + look(no));
        const pinBox = drawn.pin.el.querySelector("#sec-pin"), pin = String(typed.controlPin || "").trim(), now = pin === TYPED ? pinBox.value : pin === "clear" ? "" : pin;
        const was = { base, drawn, written, chosen: Object.assign({}, chosen) }, tried = window.document.createElement("div");
        if ("controlPin" in typed) typed.controlPin = "";
        // An old copy of the settings may know nothing of what must stay on, and a freezer's plug would get its switch back. It is only emptied by "mustStayOn": {}.
        const kept = !("mustStayOn" in typed) && Object.keys(obj(came.mustStayOn)).length > 0;
        if (kept) typed.mustStayOn = copy(came.mustStayOn);
        try { base = typed; draw(tried); }
        catch (e) { ({ base, drawn, written } = was); Object.assign(chosen, was.chosen); throw new Error("The form cannot show those settings: " + e.message + "."); }
        home.innerHTML = "";
        [...tried.children].forEach(part => home.appendChild(part));
        drawn.pin.el.querySelector("#sec-pin").value = now;
        const clear = drawn.pin.el.querySelector("#sec-pin-clear");
        if (clear && pin === "clear") clear.checked = true;
        fillText();
        return kept ? "The text said nothing of what must stay on, so that is kept as it was." : "";
    }

    // ── the whole of it ──────────────────────────────────────────────────
    const SAY = {
        favourites: "The tiles at the top of Home, in the order they have here.", picture: "Which camera is on Home\u2019s first screen.", links: "Links to other pages, in the order they have on Every page.",
        name: "Shown above the list of sections, in the browser\u2019s tab and under the icon on a home screen.", rooms: "Which of Indigo\u2019s folders are rooms, and what each room\u2019s page shows.",
        scenes: "Tick what you want to leave off the Scenes page.", cameras: "The cameras these pages show.", "stay-on": "Nothing ticked here has a switch in the lists on these pages, so a stray tap cannot turn it off.",
        "runs-above": "How much power a thing uses when it is really working.", "fed-by": "Plugs that get their power through another plug, so that no electricity is counted twice.",
        sensors: "Which thermostats count towards the house, and how long a sensor may be silent.", money: "What the solar and battery cost, and what the installer\u2019s quote promised.",
        "device-names-part": "The names of your phones, tablets and computers. Each one is asked once which it is.", guests: "Open this address on the guest\u2019s device. It can look, and switch nothing.", pin: "A few devices can ask for a PIN before they do anything.",
        experts: "For anything the other parts do not show. Most houses never need it." };
    const DRAW = { favourites: drawFavourites, picture: drawPicture, links: drawLinks, name: drawName, rooms: drawRooms, scenes: drawScenes, cameras: drawCameras, "stay-on": drawStayOn, "runs-above": drawRunsAbove, "fed-by": drawFedBy,
        sensors: drawSensors, money: drawMoney, "device-names-part": drawDeviceNames, guests: drawGuests, pin: drawPin, experts: drawExperts };
    // The order a Save reads the parts in, so that the first thing wrong is the one said.
    const ORDER = ["rooms", "name", "money", "sensors", "device-names-part", "fed-by", "stay-on", "runs-above", "cameras", "experts", "picture", "favourites", "links", "scenes", "pin"];

    /* The house's answer to getDashboardsConfig. */
    function take(reply) {
        const r = reply || {};
        came = copy(obj(r.config));
        base = copy(came);
        house = Object.assign({}, r, { config: null, fresh: r.source !== "store" || r.rev === "" });
        house.folders = Array.isArray(r.folders) ? r.folders : [...new Set(arr(r.devices).map(d => d.folder).filter(Boolean))].sort();
    }
    /* Every part under `home`, in place of what was there. Returns the words for the list a name is looked for in. */
    function draw(home) {
        const lines = nameLists();
        drawn = {}; delete chosen.homePicture; delete chosen.swapOutHost;
        home.innerHTML = "";
        PARTS.forEach(p => {
            const at = el(`<section class="s-part" id="${p.key}" aria-labelledby="t-${p.key}" hidden><h2 id="t-${p.key}" class="s-title" tabindex="-1">${esc(p.name)}</h2><p class="d-dim">${SAY[p.key]}</p></section>`);
            home.appendChild(at);
            drawn[p.key] = { el: at };
            Object.assign(drawn[p.key], DRAW[p.key](at));
        });
        cameraLists();
        PARTS.forEach(p => { drawn[p.key].marks = partMarks(drawn[p.key].el); });
        fillText(true);
        const list = window.document.getElementById("devlist");
        if (list) list.innerHTML = lines.map(n => `<option value="${esc(n)}"></option>`).join("");
    }
    /* Undo: the form as the house last gave it. */
    function undo(home) { base = copy(came); draw(home); }

    const without = c => { const o = copy(c); delete o.controlPinSet; return o; };
    /* What a Save sends. Throws what refuse() makes. `lax`: whatever is there, for the list's words. */
    function toSend(lax) {
        const out = without(base);
        // Taken out of the text by hand: the plugin keeps what it is not sent, so these go as empty.
        [["runsAbove", {}], ["homePicture", ""]].forEach(([k, none]) => { if (k in came && !(k in base)) out[k] = none; });
        ORDER.forEach(k => {
            const half = !lax && halfTyped(k);
            if (half) refuse(`The ${half.getAttribute("type") === "date" ? "date" : "number"} under \u201c${half.closest("label").querySelector("span").textContent}\u201d is half typed. Put it right, or empty the box.`, half);
            if (!isTouched(k)) return;
            const now = drawn[k].collect(lax);
            if (news(now)) Object.assign(out, now);
        });
        // One the plugin would refuse the whole Save for: a camera on Home that is no longer a camera.
        if (Array.isArray(out.mainCameras) && Array.isArray(out.cameras)) {
            const main = out.mainCameras.filter(h => out.cameras.some(c => c && c.host === h));
            if (main.length !== out.mainCameras.length) out.mainCameras = main;
        }
        return out;
    }
    /* Does what a part gives differ from what was stored? A row added and left blank does not. */
    const blank = v => v === undefined || v === "" || (typeof v === "object" && v !== null && !Object.keys(v).length);
    const news = now => Object.keys(now).some(key => !(blank(now[key]) && blank(base[key])) && JSON.stringify(sorted(now[key])) !== JSON.stringify(sorted(base[key])));
    /* Has anybody changed this part? One that cannot be read yet, a row half filled in, counts. */
    function isNews(k) {
        if (halfTyped(k)) return true;
        if (!isTouched(k)) return false;
        looking = true;
        try { return news(drawn[k].collect()); } catch (e) { return true; } finally { looking = false; }
    }
    const sorted = v => (Array.isArray(v) ? v.map(sorted) : plain(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
    /* The parts in which two sets of settings differ. */
    function differing(a, b) {
        const own = {}, out = [];
        ORDER.forEach(k => (drawn[k] ? drawn[k].keys : []).forEach(key => { own[key] = k; }));
        [...new Set(Object.keys(a).concat(Object.keys(b)))].filter(k => k !== "controlPinSet").forEach(key => {
            if (JSON.stringify(sorted(a[key])) === JSON.stringify(sorted(b[key]))) return;
            const part = own[key] || "experts";
            if (!out.includes(part)) out.push(part);
        });
        return PARTS.map(p => p.key).filter(k => out.includes(k));
    }
    function changed() {
        const moved = differing(came, base);
        return PARTS.map(p => p.key).filter(k => moved.includes(k) || isNews(k) || (k === "experts" && textWaits()));
    }

    /* Two sets of settings that mean the same: what the plugin tidies on the way in is not a difference. Nothing can say
       whether a new PIN went in, only that the house has one: then it is "but the PIN". */
    function same(sent, kept) {
        const pin = sent.controlPin;
        if (pin && (pin === "clear") === !!kept.controlPinSet) return false;
        const tidy = (v, key) => {
            if (Array.isArray(v)) { const l = v.map(x => tidy(x)); return key === "hiddenScenes" || key === "notRoomTemp" ? l.map(String).sort() : l; }
            if (plain(v)) return Object.fromEntries(Object.keys(v).sort().map(k => [k, tidy(v[k], k)]).filter(([k, x]) => k !== "controlPin" && k !== "controlPinSet" && !(k === "stream" && x === "sub2") && x !== "" && x !== null && !(typeof x === "object" && !Object.keys(x).length)));
            return typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : v;
        };
        return JSON.stringify(tidy(sent)) === JSON.stringify(tidy(kept)) && (pin && pin !== "clear" ? "but the PIN" : true);
    }

    /* What each part holds, in a few words, from the settings as the form would send them. */
    function summaries(c) {
        const s = c || toSend(true), n = k => arr(s[k]).length, cams = arr(s.cameras), rooms = arr(s.roomFolders).length ? s.roomFolders : arr(house.roomFoldersEffective);
        const extras = Object.keys(obj(s.roomExtras)).filter(k => roomHolds(obj(s.roomExtras[k])) !== NOTHING).length, some = (k, one, more) => { const m = Object.keys(obj(s[k])).length; return m ? many(m, one, more) : "None yet"; };
        const pic = String(s.homePicture || ""), cam = cams.find(x => x.host === pic), hours = obj(s.contactSilent).hours, not = n("notRoomTemp"), first = n("mainCameras");
        const stay = arr(house.stayOnDevices).filter(d => (typeof obj(s.mustStayOn)[d.id] === "boolean" ? s.mustStayOn[d.id] : d.itself === true)).length
            + Object.keys(obj(s.mustStayOn)).filter(id => s.mustStayOn[id] === true && !arr(house.stayOnDevices).some(d => String(d.id) === id)).length;
        const pinSet = s.controlPin === "clear" ? false : !!(s.controlPin || came.controlPinSet), money = MONEY.filter(([k]) => { const v = obj(s.savings)[k]; return v !== undefined && v !== null && v !== ""; }).length;
        return {
            favourites: n("favourites") ? many(n("favourites"), "tile") : "None yet", links: n("customLinks") ? many(n("customLinks"), "link") : "None yet",
            picture: pic === "none" ? "No picture" : cam ? cam.name || cam.host : cams.length ? "The first camera on Home" : "No cameras yet",
            name: String(s.siteName || "").trim() || "Dashboards",
            rooms: rooms.length ? many(rooms.length, "room") + (extras ? `, ${extras} with settings of ${extras === 1 ? "its" : "their"} own` : "") : house.fresh || arr(house.folders).length ? "None yet. Start here" : "None yet",
            scenes: n("hiddenScenes") ? n("hiddenScenes") + " left off" : arr(house.actionGroups).length ? "All are shown" : "None yet", cameras: cams.length ? many(cams.length, "camera") + (first ? `, ${first} on Home` : "") : "None yet",
            "stay-on": stay ? stay + (stay === 1 ? " has no switch" : " have no switch") : "None yet", "runs-above": some("runsAbove", "thing"), "fed-by": some("meterFedBy", "meter"),
            sensors: (not ? many(not, "thermostat") + " left out, " : "") + (hours === 0 || hours === "0" ? (not ? "s" : "S") + "ilent sensors not checked" : (not ? "a" : "A") + " sensor is silent after " + many(hours == null || hours === "" ? 25 : Number(hours), "hour")),
            money: money === MONEY.length ? "Filled in" : money ? `${money} of ${MONEY.length} filled in` : "Not filled in", "device-names-part": n("deviceNames") ? many(n("deviceNames"), "name") : "Not asked",
            guests: "How to let a guest in", pin: (pinSet ? "Set" : "Not set") + (n("pinRequired") ? ", " + many(n("pinRequired"), "device") : ""), experts: "To read, copy or change by hand" };
    }
    /* Parts with nothing to choose from and nothing stored are left out of the list. Their address still opens them. */
    function offered() {
        const s = base, bare = { "stay-on": !arr(house.stayOnDevices).length && !Object.keys(obj(s.mustStayOn)).length,
            "runs-above": !arr(house.meterDevices).length && !Object.keys(obj(s.runsAbove)).length, "fed-by": !arr(house.meterDevices).length && !Object.keys(obj(s.meterFedBy)).length };
        return PARTS.filter(p => !bare[p.key]);
    }

    root.SettingsForm = { PARTS, take, draw, undo, changed, toSend, same, differing, summaries, offered, fillText, takeText, textWaits, waiting: () => waiting(came.cameras), fresh: () => !!house.fresh,
        el: key => (drawn[key] || {}).el || null, open: li => { const r = ROWS.get(li); if (r) r.open(); }, rows: key => (drawn[key] ? [...drawn[key].el.querySelectorAll("li.s-row")] : []), came: () => came,
        cameraMakes, makeAddress, devicesFrom };
    if (typeof module !== "undefined" && module.exports) module.exports = root.SettingsForm;
})(typeof window !== "undefined" ? window : globalThis);
