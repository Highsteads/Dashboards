#! /usr/bin/env node
// Filename:    test_home_camera.mjs
// Description: The camera at the top of Home (3.109.0), driven by the shipped
//              page and script: on every width in its place, whole but for a
//              phone's, live by the strip's own rules with one stream, one
//              press anywhere on it to the Cameras page at that camera, and
//              never silently missing when the camera does not answer.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_home_camera.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { homePage, pageSource } from "./lib/home.mjs";

const A = "10.0.0.5", B = "10.0.0.6", C = "10.0.0.7", D = "10.0.0.8";
const NAMES = { [A]: "Garage", [B]: "Drive", [C]: "Side gate", [D]: "Porch camera" };
const MIN = 60000;
const HOUSE = { mainCameras: [A, B, C], hosts: [A, B, C, D], names: NAMES };
// A Home with its cameras started. `old`: how long ago each picture was taken.
async function home(opts = {}, { old = 0, seen = true } = {}) {
    const page = homePage(Object.assign({ cameras: HOUSE }, opts));
    for (const h of [A, B, C, D]) page.pictures[h] = { at: page.now - old };
    page.draw([]);
    await page.cameras();
    if (seen) { page.see("peek", true); page.see("cameras-mosaic", true); await page.advance(0); }
    return page;
}
const words = page => page.el("peek").querySelector("span").children.map(e => e.textContent);
const frame = page => page.el("peek").querySelector(".home-cam-frame");

console.log("\nin its place on every width");
{
    const at = {};
    for (const width of [320, 390, 440, 700, 820, 959, 960, 1024, 1100, 1440, 2560]) {
        const page = await home({ width });
        const peek = page.el("peek"), before = peek.previousElementSibling;
        at[width] = peek.hidden ? "missing" : peek.parentNode.id === "top3" && before.className === "d-answer" ? "under the answer"
            : !before && peek.parentNode === page.doc.querySelector("#home").lastElementChild ? "head of the right column" : "elsewhere";
    }
    checkEq("a phone and a narrow tablet: under the answer; from 960 px: at the head of the right-hand column", at,
        { 320: "under the answer", 390: "under the answer", 440: "under the answer", 700: "under the answer", 820: "under the answer", 959: "under the answer",
          960: "head of the right column", 1024: "head of the right column", 1100: "head of the right column", 1440: "head of the right column", 2560: "head of the right column" });

    // Turning a tablet moves the picture, and does not start it again.
    const page = await home({ width: 1024 });
    const img = page.el("peek").querySelector("img"), asked = page.asked.length, streams = page.streams.length;
    page.resize(768);
    check("turned upright, it goes under the answer", page.el("peek").previousElementSibling.className === "d-answer");
    page.resize(1024);
    check("and back", page.el("peek").parentNode.className === "d-stack");
    check("the same picture and the same stream, not new ones",
          page.el("peek").querySelector("img") === img && page.asked.length === asked && page.streams.length === streams);
    // A phone wider than that on its side, or a low window: the head of the column would be under the fold.
    page.resize(1024, 420);
    check("on its side and low, it is beside the answer at that width too", page.el("peek").previousElementSibling.className === "d-answer");
    page.resize(1440, 500);
    check("at any width", page.el("peek").previousElementSibling.className === "d-answer");
    page.resize(1024, 600);
    check("a small window, where the two figures would push it down, is low sooner", page.el("peek").previousElementSibling.className === "d-answer");
    page.resize(1440, 600);
    check("a wide one is not", page.el("peek").parentNode.className === "d-stack");
    page.resize(1024, 660);
    check("and a tablet on its side keeps it at the head of the column, still the same picture",
          page.el("peek").parentNode.className === "d-stack" && page.el("peek").querySelector("img") === img && page.asked.length === asked && page.streams.length === streams);
    // What follows it in the column.
    const column = page.el("peek").parentNode.children.map(e => e.id);
    checkEq("then Coming up, then Power now", column.slice(0, 3), ["peek", "s-coming", "s-power"]);
}

console.log("\nthe parts stand in the page in the order the eye meets them");
{
    // What the sheet draws on a phone and on a tablet (test_home_page.mjs reads its `order`), and the two columns.
    const PHONE  = ["peek", "favourites", "card-battery", "card-money", "s-power", "s-coming", "s-rooms", "s-cams", "charger-row", "s-weather", "s-earlier"];
    const TABLET = ["peek", "card-battery", "card-money", "favourites", "s-power", "s-coming", "s-rooms", "s-cams", "charger-row", "s-weather", "s-earlier"];
    const WIDE   = ["card-battery", "card-money", "favourites", "s-rooms", "s-cams", "s-earlier", "peek", "s-coming", "s-power", "charger-row", "s-weather"];
    const order = page => { const out = []; const walk = el => { for (const c of el.children) { if (WIDE.includes(c.id)) out.push(c.id); else walk(c); } }; walk(page.el("page")); return out; };
    const at = {};
    for (const width of [320, 390, 699, 700, 820, 959, 960, 1440, 2560]) at[width] = order(await home({ width })).join();
    checkEq("a phone's order", [at[320], at[390], at[699]], Array(3).fill(PHONE.join()));
    checkEq("a tablet's, held upright", [at[700], at[820], at[959]], Array(3).fill(TABLET.join()));
    checkEq("two columns, one after the other", [at[960], at[1440], at[2560]], Array(3).fill(WIDE.join()));

    // Turned over and over, each place is found again, and what is in its place is not touched.
    const page = await home({ width: 390 });
    const turned = [1024, 820, 390, 1440, 390, 820, 1024].map(w => { page.resize(w); return order(page).join() === (w < 700 ? PHONE : w < 960 ? TABLET : WIDE).join(); });
    checkEq("turned again and again", turned, Array(7).fill(true));
    let moves = 0;
    const put = page.el("favourites").constructor.prototype.insertBefore;
    page.el("favourites").constructor.prototype.insertBefore = function (...a) { moves++; return put.apply(this, a); };
    page.run("placeParts(); placeParts()"); page.resize(1100); page.run("placeParts()");
    page.el("favourites").constructor.prototype.insertBefore = put;
    checkEq("a part in its place is left alone", moves, 0);
    check("the cameras stay where they are, whatever is moved", (() => { const c = page.el("s-cams"), p = c.parentNode; page.resize(390); const same = c.parentNode === p; page.resize(1024); return same && c.parentNode === p; })());
}

// The page's own rules for the two places, by the width they hold at.
const own = (pageSource().match(/<style>([\s\S]*?)<\/style>/) || [])[1].replace(/\/\*[\s\S]*?\*\//g, "");
const blocks = pageSource("dashboards-blocks.css").replace(/\/\*[\s\S]*?\*\//g, "");
// The declarations that reach `want` (a selector as written) at a window size.
function rules(css, want, width, height = 900) {
    const out = {};
    const read = text => {
        for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            if (!m[1].split(/,(?![^(]*\))/).some(s => s.trim().replace(/\s+/g, " ") === want)) continue;
            for (const d of m[2].split(";")) { const i = d.indexOf(":"); if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }
        }
    };
    const media = /@media([^{]+)\{((?:[^{}]+\{[^{}]*\})*)\s*\}/g;
    let at = 0;
    for (const m of css.matchAll(media)) {
        read(css.slice(at, m.index)); at = m.index + m[0].length;
        const holds = m[1].split(",").some(one => Array.from(one.matchAll(/\(\s*(min|max)-(width|height)\s*:\s*([\d.]+)px\s*\)/g))
            .every(([, end, side, n]) => { const v = side === "width" ? width : height; return end === "min" ? v >= +n : v <= +n; }));
        if (holds) read(m[2]);
    }
    read(css.slice(at));
    return out;
}
console.log("\nwhole, and never in the way of the press");
{
    const kids = "#peek .home-cam-frame > *";
    const sizes = [320, 390, 440, 700, 820, 1024, 1100, 1440, 2560];
    checkEq("a phone's is cut to a strip, every other shows all the camera sees",
            sizes.map(w => rules(own, kids, w)["object-fit"]), ["cover", "cover", "cover", "contain", "contain", "contain", "contain", "contain", "contain"]);
    checkEq("the box: 5 to 2 on a phone, the camera's own 16 to 9 above",
            sizes.map(w => rules(own, "#peek .home-cam-frame", w)["aspect-ratio"] || (/\.home-cam-frame[^{]*\{[^}]*aspect-ratio:16\/9/.test(blocks) ? "16/9" : "none")),
            ["5 / 2", "5 / 2", "5 / 2", "16/9", "16/9", "16/9", "16/9", "16/9", "16/9"]);
    const late = own + pageSource("dashboards-chrome.css").replace(/\/\*[\s\S]*?\*\//g, "");
    checkEq("and 5 to 2 on a small tablet on its side, where the cards stand above it", [[1133, 640], [1024, 660], [1180, 712], [1280, 633]]
            .map(([w, h]) => [rules(late, "#peek .home-cam-frame", w, h)["aspect-ratio"] || "16/9", rules(late, kids, w, h)["object-fit"]].join()),
            ["5 / 2,cover", "5 / 2,cover", "16/9,contain", "16/9,contain"]);
    check("shown at every width", sizes.every(w => rules(own, "#peek", w).display === "block") && !/#peek[^{]*\{[^}]*display:\s*none/.test(own));
    checkEq("nothing in the box takes the press from the link", sizes.map(w => rules(own, kids, w)["pointer-events"]).filter(v => v !== "none"), []);
    check("two equal columns from 960 px", rules(own, "#home > .d-stack", 1024)["grid-column"] === "span 6" && rules(own, "#home > .d-stack", 959)["grid-column"] === undefined);
    checkEq("favourites three across at every width", sizes.map(w => rules(own, "#favourites .d-tiles", w)["grid-template-columns"]).filter(v => v !== "repeat(3, minmax(0, 1fr))"), []);
    checkEq("on a phone the two lists of them are as far apart as their rows", [390, 820].map(w => rules(own, ".d-tiles + .d-tiles", w).margin), ["0", undefined]);
    // The shared sheet hyphenates a tile's words on a phone, for a long name. Safari then wrote "18.7\u00b0, move-ment".
    checkEq("where only a long word of what a tile says may be hyphenated, in either engine",
            [390, 320].map(w => { const r = rules(own, "#page .d-state", w); return [r["hyphenate-limit-chars"], r["-webkit-hyphenate-limit-before"]]; }), [["10", "7"], ["10", "7"]]);
    check("on a touch screen a line that opens is no taller than the others",
          /@media \(pointer: coarse\) \{[^@]*\.d-when details summary \{ padding: 13px 0; margin: -13px 0; \}/.test(own));
    checkEq("a last word is not left on a line alone, where the browser can help it; Safari gave the money card a fifth line for it",
            [rules(own, "body", 390)["text-wrap"], rules(own, "#card-money", 390)["text-wrap"]], ["pretty", "wrap"]);
    const place = (w, h) => rules(late, "#peek", w, h)["grid-column"];
    check("a phone on its side: beside the answer, not under the fold",
          place(844, 390) === "8 / -1" && place(667, 375) === "2 / -1" && place(390, 844) === "1 / -1" && place(820, 1180) === "1 / -1");
    checkEq("so is a wider phone on its side, and a low window: seven columns to the answer and five to the picture",
            [[960, 403], [1200, 450], [1440, 500], [1024, 620]].map(([w, h]) => rules(late, "#top3 > .d-answer", w, h)["grid-column"] + "; " + place(w, h)), Array(4).fill("1 / span 7; 8 / -1"));
    checkEq("the two figures share the row under them, and one alone has it all",
            [[960, 403], [1440, 500]].map(([w, h]) => [rules(late, "#top3 > a.d-card", w, h)["grid-column"], rules(late, "#top3.d-two > a.d-card", w, h)["grid-column"]].join("; ")), ["span 6; 1 / -1", "span 6; 1 / -1"]);
    checkEq("in every window it is no taller than there is room for", [[1800, 640], [900, 560], [1440, 500], [844, 390], [667, 375]].map(([w, h]) => rules(late, "#peek", w, h)["max-width"]),
            ["calc((100vh - 280px) * 16 / 9)", "calc((100vh - 280px) * 16 / 9)", "calc((100vh - 120px) * 16 / 9)", "calc((100vh - 120px) * 16 / 9)", "none"]);
    // The page places it and the sheet lays it out: both must call the same windows low.
    const low = (w, h) => { const p = homePage({ cameras: HOUSE, width: w, height: h }); p.draw([]); p.run("placePeek()"); return p.el("peek").parentNode.id === "top3"; };
    const odd = []; let seen = 0;
    for (const w of [960, 1024, 1199, 1200, 1440, 2560]) for (const h of [360, 500, 501, 560, 620, 621, 700, 701, 900]) { seen++; if (low(w, h) !== (place(w, h) === "8 / -1")) odd.push(w + "x" + h); }
    checkEq("the script and the sheet agree on which windows are low", [seen, odd], [54, []]);
    checkEq("only the small tablet's is cut to a strip", [[960, 403], [1024, 500], [1024, 620], [1024, 621], [1024, 701]].map(([w, h]) => rules(late, kids, w, h)["object-fit"]), ["contain", "contain", "contain", "cover", "contain"]);
}

console.log("\none press anywhere on it opens the Cameras page at that camera");
{
    const page = await home();
    const peek = page.el("peek");
    check("the picture and its words are one link", peek.tagName === "A" && peek.contains(frame(page)) && peek.querySelector("b").closest("a") === peek);
    checkEq("to that camera, in this tab", [peek.getAttribute("href"), peek.getAttribute("target")], ["cameras.html?camera=" + encodeURIComponent(A), null]);
    page.streams.find(s => s.host === A).opts.onLive();
    const video = frame(page).querySelector("video");
    check("live video lies inside the link and has no buttons of its own", video.closest("a") === peek && !video.hasAttribute("controls") && !video.controls);
    check("and nothing on the page stops the link", !/(#peek|"peek"|\.d-peek)[^\n]*preventDefault/.test(pageSource()));
    check("the Cameras page opens at the camera it is given", /focusedHost = initialCamera\(/.test(pageSource("cameras.html")));
    // Before a picture, and with none at all, it is the same link.
    const bare = homePage({ cameras: HOUSE });
    bare.patterns = null;
    bare.draw([]);
    bare.run("renderPeek()");
    check("at once, before anything has been asked", !bare.el("peek").hidden && bare.el("peek").getAttribute("href") === "cameras.html?camera=" + encodeURIComponent(A) && words(bare)[0] === "Garage camera", words(bare).join("|"));
    await bare.advance(0);
    check("its box is kept when nobody says where the pictures are", !!frame(bare) && !bare.el("peek").hidden);
    bare.patterns = { thumbPattern: "/t/{host}.jpg", imagePattern: "/f/{host}.jpg" };
    bare.pictures[A] = { at: bare.now };
    await bare.advance(MIN);
    check("and it is asked again within a minute", bare.asked.includes("/f/" + A + ".jpg"));
}

console.log("\nlive by the strip's own rules, with one stream");
{
    const page = await home();
    checkEq("one stream for each camera on the page", page.live().slice().sort(), [A, B, C]);
    check("the strip leaves out the camera at the top", page.el("cameras-mosaic").querySelectorAll(".home-cam-frame").map(f => f.dataset.host).join() === [B, C].join());
    checkEq("the connection is measured for all of them together", page.decidedFor, [A, B, C]);
    check("the still is there until the video is", !!page.el("peek").querySelector("img")._stillObj && !frame(page).classList.contains("is-live") && words(page)[0] === "Garage camera, 6pm", words(page)[0]);
    page.streams.find(s => s.host === A).opts.onLive();
    await page.advance(1000);
    checkEq("then the words say live", words(page)[0], "Garage camera, live");
    const asked = page.asked.filter(u => u.includes(A)).length;
    await page.advance(10000);
    checkEq("no stills are asked for under a playing video", page.asked.filter(u => u.includes(A)).length, asked);

    // The strip scrolled away: its streams stop, this one plays on.
    page.see("cameras-mosaic", false);
    await page.advance(1000);
    check("a moment off the screen stops nothing", page.live().length === 3);
    await page.advance(1500);
    checkEq("longer stops only what is off the screen", page.live(), [A]);
    page.see("cameras-mosaic", true);
    await page.advance(0);
    checkEq("back in sight, they play again", page.live().slice().sort(), [A, B, C]);
    page.see("peek", false); await page.advance(2500);
    checkEq("and the other way round", page.live().slice().sort(), [B, C]);
    page.see("peek", true); await page.advance(0);

    // Hidden, closed, the connection changed: the strip's own rules.
    page.doc.hidden = true; page.doc.say("visibilitychange");
    checkEq("a hidden page holds no stream", page.live(), []);
    page.doc.hidden = false; page.doc.say("visibilitychange"); await page.advance(0);
    check("shown again, all play", page.live().length === 3);
    page.connectionChanged(); await page.advance(0);
    check("a new network is measured again", page.live().length === 3 && page.decided >= 3);

    // Failure: the still at once, the reason under the strip, another try later.
    const s = page.streams.filter(x => x.host === A && !x.stopped).pop();
    s.opts.onLive();
    const n = page.asked.length;
    s.opts.onFail("video stalled");
    check("a failed stream shows its still again and asks for a new one", !frame(page).classList.contains("is-live") && page.asked.length === n + 1 && page.asked[n].includes(A));
    check("and says so", /^Live video from the Garage camera stopped: it froze\. Still pictures for now, trying again in a minute\.$/.test(page.el("cam-live-note").textContent));
    await page.advance(MIN + 100);
    check("and tries again after a minute", page.live().includes(A));

    // Low power: the browser will not play by itself.
    page.streams.filter(x => x.host === A && !x.stopped).pop().opts.onLive();
    page.streams.filter(x => x.host === A && !x.stopped).pop().opts.onBlocked();
    check("a video the phone paused gives way to its still", !frame(page).classList.contains("is-live") && /Tap anywhere on the page/.test(page.el("cam-live-note").textContent));
}
{
    // The reasons are a program's; the page says them in words.
    const page = await home();
    const fail = why => { page.streams.filter(x => x.host === A && !x.stopped).pop().opts.onFail(why); return page.el("cam-live-note").textContent; };
    checkEq("no answer", fail("Failed to fetch"), "Live video from the Garage camera stopped: no answer from it. Still pictures for now, trying again in a minute.");
    await page.advance(MIN + 100);
    checkEq("too slow, and a longer wait the second time", fail("video too slow"), "Live video from the Garage camera stopped: the connection is too slow. Still pictures for now, trying again in 2 minutes.");
    const note = v => page.run(`_hubVerdictNote(${JSON.stringify(v)})`);
    checkEq("and why there is no live video at all", [note({ live: false, mbps: null, needMbps: 11.2, why: "reflector" }), note({ live: false, mbps: null, needMbps: 11.2, why: "no webrtc" }),
        note({ live: false, mbps: null, needMbps: 11.2, why: "not measured" }), note({ live: false, mbps: 3.1, needMbps: 11.2, why: "too slow" }), note({ live: true })],
        ["Still pictures: live video is not sent through the Indigo reflector.", "Still pictures: this browser cannot play the live video.",
         "Still pictures: the speed of this connection could not be measured.", "Still pictures: live video needs 11.2 Mbit/s and this connection carries 3.1.", ""]);
}
{
    const slow = await home({ verdict: { live: false, mbps: 3, needMbps: 11.2, why: "too slow" } });
    checkEq("a slow connection: stills, no stream", slow.live(), []);
    slow.asked.length = 0;
    await slow.advance(30000);
    check("refreshed every three seconds", slow.asked.filter(u => u.includes(A)).length === 10, String(slow.asked.filter(u => u.includes(A)).length));

    // The page is left open and in sight: the slow reading is not for good.
    const askedOnce = slow.decided;
    slow.verdict = { live: true, mbps: 60, needMbps: 11.2, why: "" };
    await slow.advance(5 * MIN);
    check("asked again after five minutes, and live when it is fast enough", slow.decided > askedOnce && slow.live().includes(A), String([askedOnce, slow.decided, slow.live()]));
    const settled = slow.decided;
    await slow.advance(20 * MIN);
    checkEq("a page that is live asks no more", slow.decided, settled);

    const away = await home({ link: "reflector" });
    checkEq("over the reflector: never live, whatever was measured", away.live(), []);
    away.asked.length = 0;
    await away.advance(60000);
    check("one still every fifteen seconds", away.asked.filter(u => u.includes(A)).length === 4, String(away.asked.filter(u => u.includes(A)).length));
    check("and it pauses when nobody has touched the page for ten minutes", !!away.idle && away.idle.ms === 10 * MIN);
    away.idle.onIdle(); away.asked.length = 0;
    await away.advance(60000);
    check("paused: nothing is asked for, both places say so", !away.asked.length && ["peek", "cameras-mosaic"].every(id => away.el(id).classList.contains("cam-paused")));
    away.idle.onResume(); await away.advance(0);
    check("touched: a picture at once", away.asked.some(u => u.includes(A)) && !away.el("peek").classList.contains("cam-paused"));

    const chosen = homePage({ cameras: HOUSE }); chosen.store.dash_cam_stills = "1"; chosen.pictures[A] = { at: chosen.now };
    chosen.draw([]); await chosen.cameras(); chosen.see("peek", true); await chosen.advance(5000);
    check("still pictures only on this device: no stream, no speed test, a picture", !chosen.streams.length && !chosen.decided && /, 6pm$/.test(words(chosen)[0]), words(chosen)[0]);
}

console.log("\nnever silently missing");
{
    // The plugin looks in on a camera nobody is watching every five minutes.
    const page = await home({ verdict: { live: false, mbps: 3, needMbps: 11.2, why: "" } }, { old: 4 * MIN });
    checkEq("an old first picture gives its own time and is not called a fault", [words(page)[0], page.el("peek").classList.contains("h-old")], ["Garage camera, 5:56pm", false]);
    page.pictures[A] = { at: page.now };
    await page.advance(3000);
    checkEq("the next one is new", words(page)[0], "Garage camera, 6pm");
    // It stops sending.
    await page.advance(90000);
    check("a picture a minute and a half old is still a picture", !page.el("peek").classList.contains("h-old"));
    await page.advance(60000);
    checkEq("after two minutes it says since when", [words(page), page.el("peek").classList.contains("h-old")], [["Garage camera", "No picture since 6pm"], true]);
    page.pictures[A] = { at: page.now };
    await page.advance(3000);
    check("and takes it back when a picture comes", !page.el("peek").classList.contains("h-old") && /, 6:02pm$/.test(words(page)[0]), words(page).join("|"));
}
{
    // Down since yesterday evening.
    const page = await home({ verdict: { live: false, mbps: 3, needMbps: 11.2, why: "" } }, { old: 20 * 60 * MIN });
    checkEq("at first its own time, with its day", words(page)[0], "Garage camera, 10pm yesterday");
    await page.advance(21000);
    checkEq("asked for twenty seconds: said", words(page)[1], "No picture since 10pm yesterday");
}
{
    // Nothing answers.
    const page = homePage({ cameras: HOUSE });
    page.draw([]); await page.cameras(); page.see("peek", true); await page.advance(0);
    checkEq("no answer yet: its name, no fault", [words(page), page.el("peek").classList.contains("h-old")], [["Garage camera", ""], false]);
    await page.advance(4000);
    checkEq("four seconds on: it says that it is waiting", [words(page), page.el("peek").classList.contains("h-old")], [["Garage camera", "Waiting for its picture"], false]);
    await page.advance(17000);
    checkEq("twenty seconds on: No picture, in the box too", [words(page), frame(page).classList.contains("cam-nopic")], [["Garage camera", "No picture"], true]);
    check("the box keeps its place and its link", !page.el("peek").hidden && !!page.el("peek").getAttribute("href"));
    // The plugin's own record of the camera.
    const off = homePage({ cameras: HOUSE });
    off.draw([]); off.run(`CAMHEALTH = { "${A}": { state: "offline", lastOkTs: ${(off.now - 3 * 60 * MIN) / 1000} } }`);
    await off.cameras();
    checkEq("known to be offline: said at once, with when it last answered", words(off), ["Garage camera", "No picture since 3pm"]);
    // One lost request is not a fault.
    const blip = await home({ verdict: { live: false, mbps: 3, needMbps: 11.2, why: "" } });
    delete blip.pictures[A];
    await blip.advance(30000);
    check("a lost request changes nothing while the picture is fresh", !blip.el("peek").classList.contains("h-old") && words(blip)[0] === "Garage camera, 6pm", words(blip).join("|"));
}
{
    // A thumbnail the server cannot make.
    const page = await home({ verdict: { live: false, mbps: 3, needMbps: 11.2, why: "" } }, { seen: false });
    check("the top asks for the full picture, the strip for small ones", page.asked.includes(`/f/${A}.jpg`) && page.asked.includes(`/t/${B}.jpg`) && !page.asked.includes(`/t/${A}.jpg`));
    const none = homePage({ cameras: HOUSE });
    none.ctx.DashUI.refreshStill = async (img, url) => { none.asked.push(url); if (url.startsWith("/t/")) throw Object.assign(new Error(), { status: 404 }); img._stillObj = "x"; return true; };
    none.draw([]); await none.cameras();
    check("no small pictures on the server: the full one at once, on the first painting", none.asked.includes(`/f/${B}.jpg`) && none.asked.includes(`/f/${C}.jpg`), none.asked.join());
    none.asked.length = 0;
    await none.advance(6000);
    check("and from then on", none.asked.length > 0 && none.asked.every(u => u.startsWith("/f/")), none.asked.join());
}

console.log("\nwhich camera, and a house without one");
{
    const top = async cameras => { const page = await home({ cameras }); return page.el("peek").hidden ? "no picture" : words(page)[0].replace(/,.*/, ""); };
    checkEq("the first main camera, unless Settings names another", [await top(HOUSE), await top({ ...HOUSE, homePicture: B }), await top({ ...HOUSE, homePicture: D })],
            ["Garage camera", "Drive camera", "Porch camera"]);
    checkEq("a house that ticks none On Home: no picture, unless Settings names one", [await top({ mainCameras: [], hosts: [C, D], names: NAMES }), await top({ mainCameras: [], hosts: [C, D], names: NAMES, homePicture: D })], ["no picture", "Porch camera"]);
    checkEq("None, and a house with no cameras: no picture", [await top({ ...HOUSE, homePicture: "none" }), await top({ mainCameras: [], hosts: [], names: {} })], ["no picture", "no picture"]);
    const none = await home({ cameras: { mainCameras: [], hosts: [], names: {} } });
    check("then Coming up heads the column", none.el("s-coming").parentNode.children.filter(e => !e.hidden && e.style.display !== "none")[0] === none.el("s-coming") || none.el("s-coming").hidden);
    check("nothing is asked for and no stream is opened", !none.asked.length && !none.streams.length && !none.decided);
    const other = await home({ cameras: { ...HOUSE, homePicture: "none" } });
    checkEq("None: the strip then has them all", other.el("cameras-mosaic").querySelectorAll(".home-cam-frame").map(f => f.dataset.host), [A, B, C]);
    // One camera: it is the picture, and there is no strip of the others.
    const one = await home({ cameras: { mainCameras: [A], hosts: [A], names: NAMES } });
    check("one camera: at the top, live, and no Cameras heading over nothing", one.live().join() === A && one.el("s-cams").hidden);
    const oneOnPhone = await home({ width: 390, touch: true, cameras: { mainCameras: [A], hosts: [A], names: NAMES } });
    check("on a phone the choice of still pictures keeps its place", !oneOnPhone.el("s-cams").hidden && !oneOnPhone.el("cam-stills").hidden);
    oneOnPhone.el("cam-stills").onclick(); await oneOnPhone.advance(0);
    checkEq("and it governs the picture at the top", [oneOnPhone.live(), oneOnPhone.store.dash_cam_stills], [[], "1"]);
    oneOnPhone.el("cam-stills").onclick(); await oneOnPhone.advance(0);
    check("and back to live", oneOnPhone.live().join() === A);
}
{
    // A browser that never says what is on the screen, and one that has no such thing.
    const quiet = await home({}, { seen: false });
    check("nothing is opened until the page is known to be looked at", !quiet.live().length);
    await quiet.advance(3100);
    checkEq("no word in three seconds: taken as on the screen", quiet.live().slice().sort(), [A, B, C]);
    const old = await home({ observes: false }, { seen: false });
    checkEq("a browser that cannot tell: live at once", old.live().slice().sort(), [A, B, C]);
}

done();
