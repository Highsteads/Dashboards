// Filename:    test_room_tile.mjs
// Description: The tile of a room is drawn in one place (HomeView.roomTile) and
//              Home and Every room both use it. What it gives is held letter by
//              letter, so that a change made for the one page is seen on the
//              other. Every name and figure is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_room_tile.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { houseContext, pageSource } from "./lib/home.mjs";

const NOW = Date.UTC(2026, 11, 22, 18, 0, 0);
const { ctx } = houseContext(NOW);
const H = ctx.HomeView;
const room = o => Object.assign({ name: "Study", href: "room.html?room=Study", temp: 18, tempText: "18.0\u00b0", marked: false,
    saysRadiator: false, states: [{ text: "Quiet", tone: "" }], fault: false, on: false }, o);

checkEq("a quiet room", H.roomTile(room()),
    '<a class="d-card d-room" href="room.html?room=Study"><span><span class="d-b d-s">Study</span>'
    + '<span class="d-s d-dim"><span>Quiet</span></span></span><span class="d-t d-big">18.0\u00b0</span></a>');
checkEq("something on: one mark, with the first thing, and the last word kept with the one before it",
    H.roomTile(room({ on: true, states: [{ text: "2 lights on", tone: "on" }, { text: "1 plug on", tone: "on" }] })),
    '<a class="d-card d-room" href="room.html?room=Study"><span><span class="d-b d-s">Study</span>'
    + '<span class="d-s d-dim"><span><i class="d-mark"></i>2\u00a0lights\u00a0on,</span> <span>1\u00a0plug\u00a0on</span></span></span>'
    + '<span class="d-t d-big">18.0\u00b0</span></a>');
checkEq("something open: a pale red tile with red words, and no mark",
    H.roomTile(room({ tempText: "", fault: true, states: [{ text: "Window open", tone: "bad" }, { text: "1 light on", tone: "on" }] })),
    '<a class="d-card d-room d-fault" href="room.html?room=Study"><span><span class="d-b d-s">Study</span>'
    + '<span class="d-s d-dim"><span><span class="d-bad">Window open</span>,</span> <span>1\u00a0light\u00a0on</span></span></span></a>');
checkEq("a figure read at the radiator is grey, and says so to whoever cannot see grey",
    H.roomTile(room({ marked: true })).split('class="d-t ')[1],
    'd-big d-dim" title="Read at the radiator, not in the room">18.0\u00b0<span class="sr-only"> at the radiator</span></span></a>');
checkEq("but not twice", H.roomTile(room({ marked: true, saysRadiator: true })).split('class="d-t ')[1],
    'd-big d-dim" title="Read at the radiator, not in the room">18.0\u00b0</span></a>');
checkEq("Every room's own line comes last, under the words and the figure", H.roomTile(room(), "Quiet since 7:12am").split("Quiet</span></span>")[1],
    '</span><span class="d-t d-big">18.0\u00b0</span><span class="d-s d-dim d-also">Quiet since 7:12am</span></a>');
checkEq("and where it is all there is to say, no empty line stands over it", H.roomTile(room({ states: [], tempText: "" }), "Quiet since 7:12am"),
    '<a class="d-card d-room" href="room.html?room=Study"><span><span class="d-b d-s">Study</span></span><span class="d-s d-dim d-also">Quiet since 7:12am</span></a>');
const odd = H.roomTile(room({ name: '<b>"Den"</b>', href: 'x"y', states: [{ text: "<i>", tone: "bad" }, { text: "&", tone: "" }] }), "<u>");
check("every word is escaped", !/<b>|<u>|<i>|x"y/.test(odd) && /&lt;b&gt;&quot;Den&quot;&lt;\/b&gt;/.test(odd), odd);

// One drawing: no page has a copy.
const home = pageSource();
check("Home draws its rooms with it", /rooms\.map\(r => HomeView\.roomTile\(r\)\)/.test(home));
check("and has no copy of its own", !/class="d-card d-room/.test(home) && !/const keepOn/.test(home));
const every = pageSource("every-room.js");
check("Every room draws its rooms with it too", /list\.map\(t => HomeView\.roomTile\(t\.room, t\.also\)\)/.test(every));
check("and has no copy either", !/d-card d-room/.test(every) && !/class="[^"]*d-room/.test(pageSource("menu.html")));
// The sheet both pages load: what is said in a tile is kept whole where the line turns.
const sheet = pageSource("dashboards-blocks.css");
check("a thing said in a tile is not broken in two", sheet.includes(".d-room .d-dim>span{display:inline-block}"));
const phone = sheet.slice(sheet.indexOf("@media (max-width:699px){"), sheet.indexOf("\n}\n", sheet.indexOf("@media (max-width:699px){")));
check("on a phone, and in the list of every room, so do the words: a dot does not stand alone beside a figure",
    /\n {2}\.d-room\{display:grid;grid-template-columns:minmax\(0,1fr\) auto;/.test(phone) && phone.includes(".d-room>span:first-child{display:contents}") && sheet.includes(".d-all>.d-room>span:first-child{display:contents}")
    && sheet.includes(".d-room>.d-t{grid-column:2;grid-row:1}"));
check("a tile's own line runs under the words and the figure", sheet.includes(".d-room>span:first-child>.d-dim,.d-room>.d-also{grid-column:1/-1}") && /\.d-all>\.d-room\{display:grid;grid-template-columns:minmax\(0,1fr\) auto;/.test(sheet));
// How many stand across, worked out as the grid does it: so many as fit, each no narrower than its rule says.
const rule = at => ((sheet.match(at) || [])[1] || "");
const PHONE = rule(/\n  \.d-rooms\{grid-template-columns:([^}]*)\}/), TABLET = rule(/@media \(min-width:700px\)\{\.d-rooms\.d-all\{grid-template-columns:([^}]*)\}/), MAC = rule(/@media \(min-width:1100px\)\{\.d-rooms\.d-all\{grid-template-columns:([^}]*)\}/);
const across = (text, wide, size = 16) => {
    const [, rem, part, less] = (text.match(/^repeat\(auto-fill,minmax\((?:min\(100%,)?max\(([\d.]+)rem,([\d.]+)% - (\d+)px\)\)?,1fr\)\)$/) || []).map(Number);
    return Math.max(1, Math.floor((wide + 8) / (Math.max(rem * size, wide * part / 100 - less) + 8)));
};
checkEq("every room: one across on the smallest phone, two on the others, three on a tablet, four on a Mac",       // the list is as wide as this at 320, 360, 390, 440 and 699; 700, 820 and 1099; 1100 and 1440
    [[288, 328, 358, 408, 667].map(w => across(PHONE, w)), [576, 696, 975].map(w => across(TABLET, w)), [820, 1160].map(w => across(MAC, w))], [[1, 2, 2, 2, 2], [3, 3, 3], [4, 4]]);
checkEq("and fewer when the reader has set a larger text, or a name would be broken in two",
    [across(PHONE, 358, 24), across(PHONE, 408, 32), across(TABLET, 696, 24), across(TABLET, 576, 32), across(MAC, 820, 32)], [1, 1, 2, 1, 2]);
const [, HOME, REM] = (sheet.match(/\n\.d-rooms\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(max\((\d+)px,([\d.]+)rem\),1fr\)\);/) || []).map(Number);
checkEq("Home's own, beside other things on a Mac and across a tablet, at the usual text and at twice that",
    [574, 696].map(wide => [16, 32].map(size => Math.max(1, Math.floor((wide + 8) / (Math.max(HOME, REM * size) + 8))))), [[2, 1], [3, 2]]);
check("its first line is as high without a temperature as with one, so that the second stands in step", /\.d-all>\.d-room\{[^}]*grid-template-rows:minmax\(calc\(var\(--t-title\)\*1\.412\),auto\)/.test(sheet) && /\.d-big\{font-size:var\(--t-title\);line-height:1\.412/.test(sheet));
check("the list says that it is one", /class="d-rooms d-all"/.test(every));

done();
