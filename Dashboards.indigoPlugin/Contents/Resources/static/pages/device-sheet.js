/* Filename:    device-sheet.js
 * Description: What Indigo knows of one device, on a sheet over the page: the
 *              small i of a row in a room, and of a sensor on Weather. One
 *              sheet for both. What it says, and in which words, is
 *              room-view.js's (details and readings); the full record is
 *              DashUI.wholeRecord's, and is asked for only when it is opened.
 *
 *                DeviceSheet.bind({ device, name, now, indigo, guest, record, content })
 *                       device(id)  the device as the page has it now, or null
 *                       name(d)     what the page calls it
 *                       now()       when that was read, in ms
 *                       indigo()    the page's IndigoAPI
 *                       guest       says nothing of what a thing costs
 *                       record      false: the full record is not offered
 *                       content     the id of the page, where the keyboard goes back to
 *                       needs       the scripts that only the sheet wants, in their order: fetched
 *                                   when a sheet is first opened, and not with the page
 *                DeviceSheet.open(id)    also openDeviceDetails(id), as a row's i calls it
 *                DeviceSheet.fill()      after each reading, while it is open
 *                DeviceSheet.show(id), closed(), beside(event)
 *                       for another sheet of the page's own, the same way in and out
 *
 *              Needs dashboards-ui.js, dashboards-icons.js, dashboards-action.js and
 *              dashboards-controls.js, and room-view.js with what that needs. Its
 *              look is .r-sheet in dashboards-blocks.css.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0 (moved out of room.html, where it was 3.110.0's)
 */
(function (root) {
    "use strict";

    const doc = root.document, esc = v => root.DashUI.esc(v), box = id => doc.getElementById(id);
    let o = {}, _from = null, _shown = 0, _began = false, _coming = "";         // _coming: "", "asked" or "failed", for the scripts in needs

    const PARTS = ["details-what", "details-about", "details-all"];
    const HTML = `<header><h2 id="details-title"></h2><button type="button" class="d-btn" onclick="document.getElementById('details').close()">Close</button></header>
        <div id="details-now"></div>
        <p id="details-cost" hidden></p>
        <p id="details-past" hidden></p>
        <h3 id="details-what">What it is</h3>
        <div id="details-about"></div>
        <details class="d-fold" id="details-all"><summary><span>All readings</span></summary><div id="details-readings"></div></details>
        <details class="d-fold" id="details-record" ontoggle="DeviceSheet.record()"><summary><span>The full record</span></summary><pre id="details-raw"></pre></details>`;
    function bind(opts) {
        o = opts;
        if (box("details")) return;
        const d = doc.createElement("dialog");
        d.id = "details";
        d.className = "d-page r-sheet";
        [["aria-labelledby", "details-title"], ["onclose", "DeviceSheet.closed()"], ["onpointerdown", "DeviceSheet.beside(event)"], ["onclick", "DeviceSheet.beside(event)"]].forEach(a => d.setAttribute(a[0], a[1]));
        d.innerHTML = HTML;
        doc.body.appendChild(d);
    }

    // The keyboard goes back to where it was, though the row was drawn again.
    function show(id) {
        _from = root.DashUI.placeOf(box(o.content || "content"), doc.activeElement);
        if (!box(id).open) box(id).showModal();
    }
    function closed() {
        const el = _from && _from();
        _from = null;
        if (el) el.focus({ preventScroll: true });
    }
    // A press on the dimmed page beside a sheet shuts it. Its own edge and the gaps between its parts are the sheet,
    // and a press that begins in it is not one beside it: whoever marks words to copy may let go of them out there.
    function beside(e) {
        const sheet = e.currentTarget, b = sheet.getBoundingClientRect(), began = _began;
        _began = e.target === sheet && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom);
        if (e.type === "click" && began && _began) sheet.close();
    }

    function open(id) {
        const d = o.device(id);
        if (!d) return;
        _shown = d.id;
        if (_coming === "failed") _coming = "";
        ["details-all", "details-record"].forEach(f => box(f).removeAttribute("open"));
        box("details-raw").textContent = "";
        box("details-title").textContent = o.name(d);
        box("details-record").hidden = o.record === false;
        write(d);
        show("details");
    }
    /* What words the sheet, where the page did not bring it. One script after
       the other, as each needs the last; one that does not come is asked for
       again when a sheet is next opened. */
    function bring() {
        const one = src => new Promise((yes, no) => {
            const s = doc.createElement("script");
            s.src = src;
            s.onload = yes;
            s.onerror = () => { s.remove(); no(new Error(src)); };
            doc.body.appendChild(s);
        });
        const left = o.needs = (o.needs || []).slice();
        _coming = "asked";
        (async () => { while (left.length) { await one(left[0]); left.shift(); } })()
            .then(fill, () => { _coming = "failed"; instead("The readings could not be fetched. Close this and open it again."); });
    }
    /* In place of the readings, while there are none to show. */
    function instead(text) {
        root.DashUI.draw(box("details-now"), `<p class="d-dim">${esc(text)}</p>`);
        ["details-cost", "details-past"].concat(PARTS).forEach(id => { box(id).hidden = true; });
    }
    // A long name with dots in it breaks at a dot.
    const breaks = v => esc(v).replace(/\.(?=[a-z])/g, ".<wbr>");
    const pairs = list => list.map(p => `<div class="d-kv"><span>${esc(p[0])}</span><span>${breaks(p[1])}</span></div>`).join("");
    function write(d) {
        if (!root.RoomView) {
            if (!_coming) { instead("Fetching the readings"); bring(); }
            return;
        }
        PARTS.forEach(id => { box(id).hidden = false; });
        const U = root.DashUI, V = root.RoomView, says = V.details(d, o.now());
        U.draw(box("details-now"), pairs(says.now));
        // A guest is not offered what things cost.
        box("details-cost").hidden = !!o.guest || root.DashTile.watts(d) == null;
        U.draw(box("details-cost"), `<a class="d-more" href="meter.html?id=${Number(d.id)}">What it uses and costs${root.DashIcons.svg("next", 16)}</a>`);
        // A sensor's readings lead to their history; a radiator's has a page of its own, Heating.
        const past = says.measures ? U.historyHref(d.id) : "";
        box("details-past").hidden = !past;
        U.draw(box("details-past"), `<a class="d-more" href="${esc(past)}">History${root.DashIcons.svg("next", 16)}</a>`);
        U.draw(box("details-about"), pairs(says.about));
        U.draw(box("details-readings"), pairs(V.readings(U.recordText(d))));
    }
    function fill() {
        const d = box("details") && box("details").open && o.device(_shown);
        if (d) write(d);
    }
    function record() {
        const d = o.device(_shown);
        if (d && box("details-record").open) root.DashUI.wholeRecord(box("details-raw"), o.indigo(), d);
    }

    root.DeviceSheet = { bind, open, fill, record, show, closed, beside };
    root.openDeviceDetails = open;
})(typeof window !== "undefined" ? window : globalThis);
