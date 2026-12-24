// Filename:    test_trips_page.mjs
// Description: The Trips page run whole (3.111.0) on made-up trips: the newest
//              map and its words, words that hold markup, one picture fetched
//              and which, a picture refused once, refused again and never come,
//              what a new answer leaves alone, answers that come late and
//              cross what was pressed, new addresses for older maps, Earlier and Later over the end
//              of what was sent, a journey that opens, the map alone, Delete
//              and its question, an empty folder and no answer. The words are
//              test_trips_view.mjs; the plugin's side is test_trips.py.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_trips_page.mjs   (exit 0 = pass)

import { check, checkEq as eq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const AT = Date.UTC(2026, 11, 24, 15, 0), DAY = 86400;
const COAST = { from: "10:47am", to: "12:52pm", miles: 18, title: "Harbourton and Ashby Cross", lines: [
    { mark: "H", text: "Left home", time: "10:47am" }, { mark: "1", text: "Harbourton", time: "11:07am to 12:10pm" },
    { mark: "2", text: "Ashby Cross", time: "12:15pm to 12:35pm" }, { mark: "H", text: "Back home", time: "12:52pm" }] };
/* n days ago. The ticket is the plugin's: another one in each of its answers. */
const trip = (n, words = {}) => {
    const id = new Date(AT - n * DAY * 1000).toISOString().slice(0, 10) + " 10.47 to 12.52";
    return { id, when: AT / 1000 - n * DAY, words: words && { version: 1, name: "Alex", kind: "trip", journey: null, zone: "", ...COAST, ...words } };
};
const folder = (rows, extra = {}) => {
    const h = { rows, ticket: 0, deleted: [], ...extra };
    h.answer = (what, body) => {
        if (what === "tripDelete") { const r = h.refuse || { ok: true }; if (r.ok) { h.rows = h.rows.filter(x => x.id !== body.id); h.deleted.push(body.id); } return r; }
        if (what !== "trips") return 404;
        if (h.down) return h.down;
        h.ticket++;
        const from = body.before ? h.rows.findIndex(r => r.id === body.before) + 1 : 0, page = h.rows.slice(from, from + Math.min(body.limit, h.most || 60));
        const pic = (kind, r) => `/trip/${kind}/${encodeURIComponent(r.id)}?t=${h.ticket}`;
        return { ok: true, total: h.rows.length, more: from + page.length < h.rows.length,
                 trips: page.map(r => ({ ...r, big: pic("big", r), phone: h.noPhone ? "" : pic("phone", r), small: h.noSmall ? "" : pic("small", r) })) };
    };
    return h;
};
const open = async (h, o = {}) => { const p = await openPage("trips.html", { at: AT, answer: (...a) => h.answer(...a), media: q => /max-width: 699px/.test(q) && (o.width || 390) < 700, ...o }); p.win.scrollTo = (x, y) => { p.scrolled = [x, y]; }; p.win.history.replaceState = (a, b, to) => { p.address = to; }; return p; };
const src = p => p.one("#picture").getAttribute("src") || p.one("#picture").src || "";
const event = async (p, type, sel = "#picture") => { p.doc.fire(p.one(sel), type, { bubbles: false }); await p.pass(0); };
const said = p => (p.one("#map-says").hidden ? "" : p.text("#map-says"));
const here = p => p.one('#list [aria-current="true"]').dataset.id;
const off = (p, id) => p.one("#" + id).getAttribute("aria-disabled") === "true";
const rowsOf = p => p.all("#list [data-id]").map(b => b.dataset.id);
/* From here on every answer waits for h.let(), which lets them all go. */
const hold = h => { const was = h.answer, held = []; h.answer = (what, body) => { const r = was(what, body); return new Promise(go => held.push(() => go(r))); }; h.let = async p => { held.splice(0).forEach(f => f()); await p.pass(0); }; h.free = () => { h.answer = was; }; };
const css = read("trips.html").match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\s+/g, " ");
const asks = p => p.asked.filter(a => a[0] === "trips").length;

console.log("the newest trip");
let h = folder([trip(0), trip(2, { title: "Longmere" }), trip(5, null)]), p = await open(h);
eq("what it says", [p.text("#ans-title"), p.one("#ans-line").textContent], ["Out for two hours this morning, about 18 miles.", "Stopped in Harbourton for an hour and in Ashby Cross for 20 minutes."]);
eq("the line above, long and short", [p.text(".t-long"), p.text(".t-short")], ["3 in the last week, about 36 miles.", "3 in the last week."]);
eq("the stops under the map", p.all("#lines li").map(l => l.words.replace(/\s+/g, " ")).length, 4);
check("the list: one row a map, the shown one marked", p.all("#list [data-id]").length === 3 && here(p) === h.rows[0].id);
check("a map with no words has its date and its times", /Saturday 19 December/.test(p.text("#list")) && /10:47am to 12:52pm/.test(p.all("#list [data-id]")[2].words));
check("the picture says in words what is on it", /^Map, Thursday 24 December: Left home, 10:47am; 1, Harbourton/.test(p.one("#picture").alt));
check("the map's own words stand once the page is known to have them", !p.one("#lines").hidden);

check("Earlier and Later are above the stops, which are more or fewer on each trip", /id="earlier"[\s\S]*id="later"[\s\S]*id="lines"[\s\S]*id="full-screen"[\s\S]*id="delete"/.test(read("trips.html")));
check("the stops in words, and All trips, are for a phone alone", css.includes("@media (min-width: 700px) { :is(#lines, #all-trips) { display: none; } }"));
check("the map is never taller than the window", /\.t-map \{[^}]*max-height: calc\(100dvh - var\(--foot\)/.test(css));
check("the picture is no button, and Full screen is the keyboard's way in", !p.one("#picture").closest("button") && !p.one("#picture").hasAttribute("onclick"));
check("no clock is named when it is the house's own", !p.has(".t-clock"));
check("the small pictures wait until they are in view", p.all("#list img").length === 3 && p.all("#list img").every(i => i.getAttribute("loading") === "lazy"));
p = await open(folder([trip(0, { zone: "Toronto time" })]));
eq("and is said under the stops when it is another", p.text("#lines .t-clock"), "Toronto time.");
p = await open(folder([{ ...trip(0), id: "constructor" }], { noPhone: true, noSmall: true }));
check("a map may be called anything", /trip\/big\/constructor/.test(src(p)));
await p.pass(7 * 3600000); await event(p, "error"); check("with new addresses too", /trip\/big\/constructor\?t=2\d\d/.test(src(p)), src(p));

console.log("\nwhich picture");
p = await open(h);
check("a phone fetches the small sheet, from this host and the plugin's port", src(p).startsWith("http://192.0.2.10:8177/trip/phone/"), src(p));
check("and never the large one as well", !/trip\/big/.test(p.doc.root.innerHTML));
p = await open(folder([trip(0)]), { width: 1024 });
check("a wide screen the large one, and never the phone's", /trip\/big/.test(src(p)) && !/trip\/phone/.test(p.doc.root.innerHTML));
p = await open(folder([trip(0)], { noPhone: true }));
check("a map with no picture for a phone shows the large one", /trip\/big/.test(src(p)));

console.log("\nwords go in as text");
const EVIL = '<img src=x onerror="alert(1)"><b>Oakridge</b>';
p = await open(folder([trip(0, { title: EVIL, zone: "Toronto time", lines: [{ mark: EVIL, text: EVIL, time: EVIL }] }), trip(1, { title: EVIL, journey: 5, zone: EVIL }), trip(2, { title: EVIL, journey: 5 })]));
check("a name with markup in it is shown as it was typed", p.text("#lines").includes(EVIL) && p.text("#ans-title").includes(EVIL) && p.text("#list").includes(EVIL));
check("and makes nothing on the page", !p.all("img").some(i => i.getAttribute("onerror")) && !p.all("b").some(b => b.words === "Oakridge"));

console.log("\nthe picture that will not come");
h = folder([trip(0), trip(1)]); p = await open(h);
await p.pass(500);  eq("nothing is said in the first half second", said(p), "");
await p.pass(200);  eq("then that it is being fetched", said(p), "Fetching the map");
await event(p, "load");
check("it came: no words over it", said(p) === "" && !p.one("#map").classList.contains("t-wait"));
p = await open(h);
const first = src(p);
await event(p, "error");
check("refused once: asked again with a new address, and nothing said of it", src(p) !== first && src(p).split("?")[0] === first.split("?")[0] && !/would not come/.test(said(p)), src(p));
let n = asks(p);
await event(p, "error");
check("refused twice: said, with a way to try again", /^This map would not come\./.test(said(p)) && p.button("Try again") && asks(p) === n);
check("and its words are still there", p.all("#lines li").length === 4);
const second = src(p);
await p.press(p.button("Try again"));
check("Try again asks with a new address", src(p) !== second && said(p) === "Fetching the map");
await event(p, "load");
eq("and it comes", said(p), "");
p = await open(h);
await p.pass(19000); eq("still fetching after 19 seconds", said(p), "Fetching the map");
await p.pass(1500);  check("after 20 it is said", /^This map would not come/.test(said(p)));
await event(p, "load"); eq("one that comes late after all is shown", said(p), "");
n = asks(p);
const lost = p.one("#list [data-id] img");
await event(p, "error", "#list [data-id] img");
check("a small picture that is refused goes, leaves its row and asks once for new addresses", asks(p) === n + 1 && !lost.parentNode && p.all("#list [data-id]").length === 2);
await event(p, "error", "#list [data-id] img");
eq("and not again for the same one", asks(p), n + 1);

check("the keyboard's place is not lost with Try again", await (async () => { const q = await open(h); await event(q, "error"); await event(q, "error"); q.button("Try again").focus(); await q.press(q.button("Try again")); return q.doc.activeElement === q.one("#ans-title"); })());

console.log("\nolder maps, when every address has run out");
h = folder(Array.from({ length: 130 }, (_, i) => trip(i))); p = await open(h);
await p.press(p.button("Show earlier trips"));
await p.press(p.all("#list [data-id]")[70]); await event(p, "load");
await p.pass(7 * 3600000);
await p.press("#earlier");
const old = src(p), stale = Number(old.split("t=")[1]);
await event(p, "error");
check("a map past the first sixty has a new address too", here(p) === h.rows[71].id && Number(src(p).split("t=")[1]) > stale + 100, old + " -> " + src(p));
await event(p, "load");
check("and so has every other one the page has", rowsOf(p).length === 120 && p.all("#list img").every(i => Number(i.getAttribute("src").split("t=")[1]) > stale + 100) && !p.one("#later").disabled && p.button("Show earlier trips"));

console.log("\nanswers that come late");
h = folder(Array.from({ length: 75 }, (_, i) => trip(i))); p = await open(h); hold(h);
const once = asks(p); await p.press(p.button("Show earlier trips")); await p.press(p.button("Show earlier trips"));
eq("a second press waits for the same answer", asks(p), once + 1);
await p.pass(700); eq("the earlier trips are being fetched: said", p.text("#note"), "Fetching the earlier trips");
await h.let(p);
check("whatever is said of a press is on the window and not somewhere on the page, never out of sight, and no press is lost on it", p.one("#note").classList.contains("d-toast") && !p.one("#note").closest(".d-wrap")
    && /#note \{ bottom: clamp\(var\(--foot\) \+ 16px, var\(--over, var\(--foot\) \+ 92px\), 100dvh - 100px\); pointer-events: none;[^}]*white-space: normal/.test(css));
eq("pressed twice, they are there once", [rowsOf(p).length, new Set(rowsOf(p)).size, p.one("#note").hidden], [75, 75, true]);
h.free(); p = await open(h); await p.press(p.all("#list [data-id]")[59]); hold(h);
await p.press("#earlier"); await p.press("#earlier"); await h.let(p);
eq("Earlier twice at the end of what was sent: two trips on", [here(p), rowsOf(p).length], [h.rows[61].id, 75]);
h.free(); p = await open(h); await p.press(p.all("#list [data-id]")[59]); hold(h);
await p.press("#earlier"); await p.press(p.all("#list [data-id]")[4]); await h.let(p);
eq("a map chosen in the list before the answer came is not left for another", [here(p), rowsOf(p).length], [h.rows[4].id, 75]);
h.free(); p = await open(h); p.win.confirm = () => true; h.refuse = 500; hold(h);
await p.press(p.button("Show earlier trips")); const slow = h.let; h.free(); await p.press("#delete"); await slow(p); h.refuse = null;
check("nor does the answer wipe out what has been said since", /^The map was not deleted\./.test(p.text("#note")) && !p.one("#note").hidden && rowsOf(p).length === 75);
h.free(); p = await open(h); await p.press(p.all("#list [data-id]")[59]); hold(h);
await p.pass(125000); const poll = h.let, asked = asks(p);
h.free(); await p.press("#earlier");
check("(the older ones came while the page's own question was out)", here(p) === h.rows[60].id && asks(p) === asked + 1);
await poll(p);
eq("its answer takes neither them nor the map shown away", [here(p), rowsOf(p).length], [h.rows[60].id, 75]);
const many = folder(Array.from({ length: 200 }, (_, i) => trip(i))); p = await open(many); await p.press(p.button("Show earlier trips")); await p.press(p.button("Show earlier trips"));
many.rows.push(...Array.from({ length: 50 }, (_, i) => trip(200 + i))); many.most = 100; hold(many); await p.press(p.button("Show earlier trips")); const next = many.let;
many.free(); await event(p, "error"); await next(p);
eq("nor are they there twice when new addresses brought them first", [rowsOf(p).length, new Set(rowsOf(p)).size], [250, 250]);
h = folder([trip(0), trip(1), trip(2)]); p = await open(h); p.win.confirm = () => true; hold(h);
await p.pass(125000); const late = h.let; h.free();
await p.press("#delete"); await late(p);
eq("an answer from before a map was deleted does not bring it back", rowsOf(p), h.rows.map(x => x.id));
h = folder([trip(0), trip(1), trip(2)]); p = await open(h); p.win.confirm = () => true; hold(h);
await p.press("#delete"); await p.press(p.all("#list [data-id]")[2]); await h.let(p); h.free();
eq("a map chosen while another is being deleted stays the one shown", here(p), h.rows[1].id);

console.log("\na new answer");
h = folder([trip(1), trip(2)]); p = await open(h); await event(p, "load");
const was = src(p), list = p.one("#list").firstElementChild;
await p.pass(125000);
check("asked again after two minutes", asks(p) === 2);
check("nothing new: the picture is not fetched again and the list is not drawn again", src(p) === was && !p.one("#map").classList.contains("t-wait") && p.one("#list").firstElementChild === list);
await p.pass(5 * 3600000);
check("nor when its address has been changed for a fresh one", src(p) === was && !p.one("#map").classList.contains("t-wait"));
check("while the list has the fresh ones", !p.one("#list img").getAttribute("src").endsWith("?t=1"));
h.rows = [trip(0), ...h.rows]; await p.pass(125000);
check("a trip that has just been drawn is the one shown", here(p) === h.rows[0].id && /this morning/.test(p.text("#ans-title")));
await p.press(p.all("#list [data-id]")[1]);
h.rows = [{ ...trip(0), id: "2026-12-24 13.00 to 14.00", when: AT / 1000 + 1 }, ...h.rows]; await p.pass(125000);
eq("chosen on a phone, the page goes up to the map", p.scrolled, [0, 0]);
eq("and the address names it", p.address, "/public/dashboards/trips.html?trip=" + encodeURIComponent(h.rows[2].id));
check("but not in place of one that somebody chose", here(p) === h.rows[2].id && p.all("#list [data-id]").length === 4);
h.down = new Error("Failed to fetch"); await p.pass(125000);
check("no answer: what is there stays", here(p) === h.rows[2].id && /yesterday/.test(p.text("#ans-title")));
h.down = null; h.rows = h.rows.filter((_, i) => i !== 2); for (let s = 0; s < 125 && p.one("#note").hidden; s++) await p.pass(1000);
eq("the map shown was deleted from somewhere else: said, and the newest is shown", [here(p), p.text("#note"), p.address], [h.rows[0].id, "That map has gone. This is the newest.", "/public/dashboards/trips.html"]);

console.log("\nEarlier, Later and the list");
h = folder(Array.from({ length: 7 }, (_, i) => trip(i)), { most: 2 }); p = await open(h);
check("the newest has nothing later, and there is more behind it", off(p, "later") && !off(p, "earlier") && p.all("#list [data-id]").length === 2);
await p.press("#earlier");
check("Earlier", here(p) === h.rows[1].id && !off(p, "later") && !off(p, "earlier"));
await p.press("#earlier");
check("Earlier at the end of what was sent fetches the next ones", here(p) === h.rows[2].id && p.all("#list [data-id]").length === 4);
await p.press("#later");
eq("Later", here(p), h.rows[1].id);
await p.press(p.button("Show earlier trips"));
await p.press(p.button("Show earlier trips"));
check("Show earlier trips, until there are none", p.all("#list [data-id]").length === 7 && !p.all("button").some(b => b.words === "Show earlier trips") && here(p) === h.rows[1].id);
await p.press(p.all("#list [data-id]")[6]);
check("the oldest has nothing earlier", here(p) === h.rows[6].id && off(p, "earlier"));
await p.press("#earlier"); eq("and the press does nothing", here(p), h.rows[6].id);
p = await open(h, { search: "?trip=" + encodeURIComponent(h.rows[4].id) });
eq("an address that names a trip far down the list opens on it", here(p), h.rows[4].id);
p = await open(h, { search: "?trip=gone" });
eq("and one that names a map no longer there, on the newest, and says so", [here(p), p.text("#note")], [h.rows[0].id, "That map has gone. This is the newest."]);
await p.pass(7000); const still = !p.one("#note").hidden; await p.pass(1500);
check("for eight seconds", still && p.one("#note").hidden);
p = await open(folder(Array.from({ length: 40 }, (_, i) => trip(i)), { most: 5 }), { search: "?trip=" + encodeURIComponent("2026-12-20 09.00 to 09.10") });
check("nor is it looked for among maps far older than its day", asks(p) <= 3 && !p.one("#note").hidden, asks(p));
p = await open(h); await p.pass(700);
p.one("#earlier").getBoundingClientRect = () => ({ left: 0, right: 90, width: 90, height: 44, top: here(p) === h.rows[0].id ? 600 : 634, bottom: 700 });
p.win.scrollBy = (x, y) => { p.by = [x, y]; };
Object.defineProperty(p.one("#ans-title").parentNode, "offsetHeight", { value: 96 });
await p.press("#earlier");
eq("the sentence never takes less room than it has had", p.one("#ans-title").parentNode.style.minHeight, "96px");
eq("a sentence of one line more: the button is still under the finger", p.by, [0, 34]);
p = await open(h); await p.press(p.button("Show earlier trips")); await p.press(p.button("Show earlier trips")); p.button("Show earlier trips").focus();
await p.press(p.button("Show earlier trips"));
eq("the button gone, the keyboard goes on from the first of the new ones", [p.doc.activeElement.dataset.id, p.all("button").some(b => b.words === "Show earlier trips")], [h.rows[6].id, false]);
p = await open(h); h.down = new Error("Failed to fetch");
await p.press(p.button("Show earlier trips"));
check("no answer to that is said, and nothing is lost", /^The earlier trips did not come\./.test(p.text("#note")) && !p.one("#note").hidden && p.all("#list [data-id]").length === 2);
h.down = null; await p.pass(6000); hold(h); await p.press(p.button("Show earlier trips")); await p.pass(3000);
eq("and what was said before does not take away what is said now", [p.text("#note"), p.one("#note").hidden], ["Fetching the earlier trips", false]); await h.let(p); h.free();
h.down = new Error("Failed to fetch"); await p.press(p.button("Show earlier trips")); await p.pass(7000); const yet = !p.one("#note").hidden; await p.pass(1500); h.down = null;
check("that one goes after eight seconds too", yet && p.one("#note").hidden);

console.log("\na journey");
h = folder([trip(0), trip(3, { journey: 9, title: "High Park", zone: "Toronto time" }), trip(4, { journey: 9, title: "Toronto", zone: "Toronto time" }), trip(5)]); p = await open(h);
const fold = () => p.one("#list details"), tap = async () => { const was = fold().open; await p.press("#list summary"); was ? fold().removeAttribute("open") : fold().setAttribute("open", ""); };
check("one row, closed", p.all("#list details").length === 1 && !fold().open && /^Toronto\s*20 to 21 December\s*2 maps$/.test(p.text("#list summary")), p.text("#list summary"));
await p.press("#earlier");
check("Earlier into it: it opens, and the map shown is marked in it", here(p) === h.rows[1].id && fold().open);
await p.press("#later"); check("and closes when that is no longer the map shown", !fold().open);
await tap(); await p.press(p.all("#list details [data-id]")[1]);
check("opened by hand, and a map in it chosen: it stays open and is marked", here(p) === h.rows[2].id && fold().open && fold().classList.contains("t-here"));
await p.press("#earlier"); check("opened by hand it stays open", here(p) === h.rows[3].id && fold().open);
await tap(); await p.press("#later"); check("and closed by hand it stays closed", here(p) === h.rows[2].id && !fold().open);
check("on an upright iPad the list has two columns, and an open journey both of them", css.includes("#list :is(.d-stack, .d-list) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }") && css.includes("#list :is(details[open], li:last-child:nth-child(odd)) { grid-column: 1 / -1; }"));
check("and two that stand side by side are as high as each other", css.includes("#list :is(li, details:not([open])) > .t-trip { height: 100%; }") && !/#list [^{}]*\{[^}]*align-items/.test(css));
check("open, the row of the map shown has the tint and not the whole journey", css.includes(".t-here:not([open]) { background: var(--tint); }") && !css.includes(".t-here { background"));

console.log("\nthe map alone");
p = await open(folder([trip(0), trip(1)]));
await p.press("#full-screen"); check("not before there is a map", !p.one("#full").open);
await event(p, "load"); await p.press("#picture");
check("a press on the map opens it too", p.one("#full").open); await p.press(p.button("Close"));
await p.press("#full-screen");
check("the same picture, with Close", p.one("#full").open && p.one("#full-picture").src === p.one("#picture").src && p.one("#full-picture").alt === p.one("#picture").alt);
const under = p.one("#list").innerHTML; p.answer = folder([{ ...trip(0), id: "2026-12-24 14.00 to 14.30", when: AT / 1000 + 9 }, trip(0), trip(1)]).answer;
await p.pass(125000); eq("the page under it is not drawn meanwhile", p.one("#list").innerHTML, under);
await p.press(p.button("Close")); check("and back, with what came in the meantime", !p.one("#full").open && rowsOf(p).length === 3);
p = await open(h = folder([trip(0), trip(1)])); await p.press(p.all("#list [data-id]")[1]); await event(p, "load"); await p.press("#full-screen");
h.rows = h.rows.slice(0, 1); await p.pass(140000); check("a map that goes while it fills the screen stays there", p.one("#full").open && p.one("#note").hidden);
await p.press(p.button("Close")); eq("and why another one is shown is said when it is closed", [here(p), p.text("#note"), p.one("#note").hidden], [h.rows[0].id, "That map has gone. This is the newest.", false]);
await p.pass(8100); await event(p, "load"); await p.press("#full-screen"); const again = p.one("#full").open; await p.press(p.button("Close")); check("once", again && p.one("#note").hidden);

console.log("\nDelete");
h = folder([trip(0), trip(1), trip(2), trip(3)]); p = await open(h);
let question = "", yes = false; p.win.confirm = q => { question = q; return yes; };
await p.press("#delete");
eq("it asks, and names the map", question, "Delete this map for good?\n\nThursday 24 December, 10:47am to 12:52pm");
eq("no is no", [h.deleted.length, p.all("#list [data-id]").length], [0, 4]);
yes = true; h.refuse = 500; await p.press("#delete");
check("not deleted: said, and the map stays", /^The map was not deleted\./.test(p.text("#note")) && p.all("#list [data-id]").length === 4);
await p.pass(7000); const stays = !p.one("#note").hidden; await p.pass(1500); check("for eight seconds as well", stays && p.one("#note").hidden);
const over = async top => { p.one("#delete").getBoundingClientRect = () => ({ left: 0, right: 90, width: 90, height: 44, top, bottom: top + 44 }); await p.press("#delete"); return p.one("#note").style["--over"]; };
eq("just above the button, which is not hidden by it; and with no room there, where it is as a rule", [await over(657), await over(60)], [844 - 657 + 12 + "px", ""]);
h.refuse = 404; await p.press("#delete");
check("a plugin too old to delete has not deleted it", /^The map was not deleted\./.test(p.text("#note")) && p.all("#list [data-id]").length === 4);
h.refuse = null; const [a, b, c, d] = h.rows.map(r => r.id);
await p.press("#delete");
check("yes: that one and no other, and the one before it is shown", h.deleted.join() === a && here(p) === b && p.all("#list [data-id]").length === 3 && p.one("#note").hidden);
await p.press(p.all("#list [data-id]")[1]); h.refuse = { httpStatus: 404, ok: false, error: "That map has already gone." }; h.rows = h.rows.filter(x => x.id !== c); await p.press("#delete");
eq("one that had gone already is gone, and the older one is shown and not the newer", here(p), d);
h.refuse = null;
await p.press("#delete");
eq("the oldest: the one after it", [h.deleted, here(p)], [[a, d], b]);
p.one("#delete").focus();
await p.press("#delete"); check("the keyboard's place is then the sentence", p.doc.activeElement === p.one("#ans-title"));
check("the last one: the page says that there are none", p.text("#ans-title") === "There are no trip maps yet." && p.one("#trips").hidden && p.address === "/public/dashboards/trips.html");

console.log("\nnothing to show");
p = await open(folder([]));
check("an empty folder is one plain sentence", p.text("#ans-title") === "There are no trip maps yet." && p.text("#ans-line") === "" && p.text("#week") === "" && p.one("#trips").hidden);
h = folder([trip(0)], { down: new Error("Failed to fetch") }); p = await open(h);
check("no answer: said, and nothing claimed", /^Cannot reach the house/.test(p.text("#ans-title")) && p.one("#trips").hidden, p.text("#ans-title"));
h.down = null; await p.pass(31000);
check("and asked again soon", !p.one("#trips").hidden && /^Out for/.test(p.text("#ans-title")));
p = await open(folder([], { down: { ok: false, error: "The folder of trip maps could not be read." } }));
eq("the plugin's own reason is given", [p.text("#ans-title"), p.text("#ans-line")], ["The trips cannot be shown.", "The folder of trip maps could not be read."]);
p = await open(folder([], { down: { httpStatus: 403, ok: false, reason: "reflector_blocked", error: "The trip maps are not sent over the Indigo reflector." } }));
eq("over the reflector: the plugin's words", [p.text("#ans-title"), p.text("#ans-line")], ["The trips cannot be shown.", "The trip maps are not sent over the Indigo reflector."]);
check("and no banner that says the same of every page", !p.doc.root.querySelector("#dash-refusal") && p.went === "", p.went);
p = await open(folder([], { down: { ok: true } }));
check("an answer with no list in it is not an empty folder", p.text("#ans-title") !== "There are no trip maps yet." && p.one("#trips").hidden);
p = await openPage("trips.html", { config: { apiKey: "" }, answer: () => 404 });
check("not signed in: to the sign-in page, and nothing asked", p.went === "index.html" && !p.asked.length);

done();
