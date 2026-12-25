#! /usr/bin/env node
// Filename:    test_text_size.mjs
// Description: The size of the text (3.115.0), and what else a screen has
//              chosen, put on before the first paint. An iPhone's or iPad's
//              own text size counts until a size is chosen, from 100% to 150%
//              and nowhere else; the choice is this browser's own, holds for
//              the page where nothing can be kept, and is told to the page as
//              a change of its window; the glass look is on before anything
//              is drawn; the row on This screen; and Home, where the words
//              above the camera give way and the picture never does.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_text_size.mjs   (exit 0 = pass)
import { check, checkEq, done } from "./lib/check.mjs";
import { frame, read, Node } from "./lib/navpage.mjs";
import { openPage } from "./lib/page.mjs";
import { homePage } from "./lib/home.mjs";

// A phone: its own body text is `px` high. keeps: false is a private window that refuses.
function phone({ px = 17, agent = "iPhone", touch = 5, store = {}, keeps = true, font = true, url } = {}) {
    const p = { px, told: 0, store };
    const html = new Node("html"); html.style = {};
    const root = { listeners: {} };
    const f = frame({ url, win: {
        navigator: { userAgent: agent, maxTouchPoints: touch }, CSS: { supports: (a, b) => font && a === "font" && b === "-apple-system-body" },
        getComputedStyle: () => ({ fontSize: p.px + "px" }), Event: class { constructor(t) { this.type = t; } }, dispatchEvent: e => { if (e.type === "resize") p.told++; },
        localStorage: { getItem: k => { if (!keeps) throw new Error("no"); return k in store ? store[k] : null; }, setItem: (k, v) => { if (!keeps) throw new Error("no"); store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    }, html });
    return Object.assign(p, { f, html, nav: f.DashNav, size: () => html.style.fontSize || "", again: t => (t === "pageshow" ? f.win.listeners.pageshow : f.doc.listeners.visibilitychange).forEach(h => h({})) });
}

console.log("\nan iPhone's own text size, with nothing chosen");
{
    checkEq("at the usual size, and under it, the pages are as they were; above it they follow; never past 150%",
            [14, 17, 19, 23, 53].map(px => phone({ px }).size()), ["", "", "112%", "135%", "150%"]);
    checkEq("a Mac is left alone, whose own font is 13 pixels and has no such setting", phone({ px: 13, agent: "Macintosh", touch: 0 }).size(), "");
    checkEq("so is a browser without Apple's fonts", phone({ px: 23, font: false, agent: "Android" }).size(), "");
    checkEq("an iPad, which says that it is a Mac, is not", [phone({ px: 23, agent: "Macintosh" }).size(), phone({ agent: "Macintosh" }).nav.hand(), phone().nav.hand(), phone({ touch: 0 }).nav.hand()], ["135%", "iPad", "iPhone", ""]);
    const p = phone({ px: 19 });
    checkEq("nothing is left behind in the page by the measuring", p.f.body.all().filter(n => n.tagName === "SPAN" && !n.parentNode).length + p.f.body.children.filter(n => n.tagName === "SPAN").length, 0);
    p.px = 23; p.again();
    checkEq("changed in the phone's settings meanwhile: it follows when the page is seen again, and the page is told", [p.size(), p.told], ["135%", 1]);
    p.again("pageshow");
    checkEq("and is not told of what has not changed", p.told, 1);
    p.px = 0; p.again();
    checkEq("not to be read just then: as it was", p.size(), "135%");
}

console.log("\na size chosen on This screen");
{
    const p = phone({ px: 23 });
    checkEq("the sizes", [...p.nav.textSizes], ["100", "115", "130", "150"]);
    checkEq("it is kept, shown at once, and the page is told", [p.nav.setText("115"), p.size(), p.store.dashboards_text, p.told], [true, "115%", "115", 1]);
    checkEq("the usual size is a choice too, over the phone's own", [p.nav.setText("100"), p.size()], [true, ""]);
    checkEq("a page opened after it has it from the start", phone({ store: { dashboards_text: "130" } }).size(), "130%");
    checkEq("as set by the phone again: nothing is kept", [p.nav.setText(""), p.size(), "dashboards_text" in p.store], [true, "135%", false]);
    checkEq("a size that is not one of them is none", [phone({ store: { dashboards_text: "900" } }).size(), p.nav.setText("900"), p.nav.textChoice()], ["", true, ""]);
    const priv = phone({ keeps: false });
    checkEq("a browser that keeps nothing says so, and holds it for this page", [priv.nav.setText("150"), priv.size(), priv.nav.textChoice()], [false, "150%", "150"]);
}

console.log("\nbefore the first paint");
{
    checkEq("glass is on as the frame is built", phone({ store: { dashboards_look: "glass" } }).html.getAttribute("data-look"), "glass");
    checkEq("the look nobody chose is not", [phone().html.hasAttribute("data-look"), phone({ store: { dashboards_look: "sparkly" } }).html.hasAttribute("data-look")], [false, false]);
    const src = read("dashboards-nav.js"), at = s => src.lastIndexOf(s);
    check("both before the frame, whose script stands straight after <body>", at("dress();") > 0 && at("dress();") < at("{ start(); }"));
    check("and no longer by the script at the foot of the page", !/^\s*applyLook\(storedLook\(\)\);/m.test(read("dashboards-ui.js")));
    const broken = frame({ html: { get style() { throw new Error("no"); } } });
    check("a fault in it does not cost the frame", broken.one(".dn-list") !== null);
}

console.log("\nthe row on This screen");
{
    const open = async (over = {}) => {
        const nav = { textSizes: ["100", "115", "130", "150"], hand: () => "", textChoice: () => nav.now, now: "", setText(v) { nav.now = v; nav.set = v; return nav.keeps !== false; },
                      sections: () => [], EVERY: { href: "menu.html", name: "Every page" }, current: () => ({}), render() {}, findSlot() {}, live() {}, ...over };
        const own = read("menu.html").match(/\/\/ 3\.115\.0: how large the words are[\s\S]*?\n    \}\)\(\);/)[0];
        const p = await openPage("menu.html", { html: '<html><body><ul><li id="text-row" hidden><label for="text-choice">Text size</label></li></ul></body></html>' });
        p.win.DashNav = nav;
        const E = p.doc.body.constructor; if (!Object.getOwnPropertyDescriptor(E.prototype, "selectedIndex")) Object.defineProperty(E.prototype, "selectedIndex", { value: 0 });
        p.run(own.replace(/o\.value = size;/, 'o.value = size; o.setAttribute("value", size);'));
        return Object.assign(p, { nav });
    };
    const p = await open();
    const words = () => p.all("option").map(o => o.textContent);
    checkEq("a choice in words, not in per cent", [p.one("#text-row").hidden, words()], [false, ["As this browser is set", "The usual size", "A little larger", "Larger", "Largest"]]);
    checkEq("on a phone it names the phone", (await open({ hand: () => "iPhone" })).all("option")[0].textContent, "As this iPhone is set");
    await p.set("#text-choice", "130");
    checkEq("chosen: set, and said", [p.nav.set, p.one("#text-note").textContent], ["130", "Every page uses this size."]);
    await p.set("#text-choice", "");
    checkEq("back to its own: no more to say", [p.nav.set, p.one("#text-note").textContent], ["", ""]);
    const q = await open({ keeps: false });
    await q.set("#text-choice", "150");
    checkEq("not kept: said", q.one("#text-note").textContent, "This browser would not keep the choice, so it is for this page only.");
    check("the row is on the page, under Look", /id="look-row"[\s\S]{0,400}id="text-row"/.test(read("menu.html")));
}

console.log("\nSetup and Guest, which have no frame to do it for them");
for (const file of ["setup.html", "guest.html"]) {
    const own = (read(file).match(/<script>\s*(try \{[^\n]*dashboards_text[^\n]*)\s*<\/script>[\s\S]*<body>/) || [])[1] || "";
    const size = (kept, blocked) => { const root = { style: { fontSize: "" } }; new Function("localStorage", "document", own)({ getItem(k) { if (blocked) throw new Error("SecurityError"); return kept[k] ?? null; } }, { documentElement: root }); return root.style.fontSize; };
    check(`${file} has the rule in its head, before anything is drawn`, !!own);
    checkEq("the size chosen on This screen, or the phone's own as last read", [size({ dashboards_text: "150" }), size({ dashboards_text_phone: "124" }), size({ dashboards_text: "115", dashboards_text_phone: "140" })], ["150%", "124%", "115%"]);
    checkEq("the usual size, nothing chosen, nonsense and a browser that keeps nothing: as it is", [size({ dashboards_text: "100", dashboards_text_phone: "140" }), size({}), size({ dashboards_text: "900" }), size({ dashboards_text: "x" }), size({}, true)], ["", "", "", "", ""]);
}

console.log("\nHome: the words give way, never the picture");
{
    // The heights of what stands above it, by how far the words have given way, and of the picture.
    const at = async ({ above, tall = 175, bar = 505, height = 568, open = false }) => {
        const p = homePage({ width: 320, height, cameras: { mainCameras: ["10.0.0.5"], hosts: ["10.0.0.5"], names: { "10.0.0.5": "Garage" } } });
        p.draw([]); await p.cameras();
        const top = p.el("top3"), peek = p.el("peek");
        peek.getBoundingClientRect = () => { const y = above[Number(top.dataset.fit) || 0]; return { left: 16, right: 304, top: y, bottom: y + tall, width: 288, height: tall }; };
        const nav = p.doc.createElement("nav"); nav.id = "dash-nav"; p.doc.body.appendChild(nav);
        p.run("window.innerHeight = " + height);
        nav.getBoundingClientRect = () => ({ top: bar, bottom: height, left: 0, right: 320, width: 320, height: height - bar });
        if (open) { p.el("look").open = true; top.dataset.fit = ""; }
        p.run("_fitFor = ''"); p.run("favPlace()");
        return { p, fit: top.dataset.fit };
    };
    checkEq("room enough: nothing gives way", (await at({ above: [255, 240, 160, 150] })).fit, "0");
    checkEq("a little too long: the heading is smaller", (await at({ above: [410, 323, 200, 180] })).fit, "1");
    checkEq("longer: the sentence goes under the picture", (await at({ above: [560, 400, 243, 200] })).fit, "2");
    checkEq("longer yet: the heading is as small as the text", (await at({ above: [800, 600, 340, 320] })).fit, "3");
    checkEq("with the bar at the side of the screen, the window's own edge counts", [(await at({ above: [300, 200, 100, 90], bar: 0, height: 480 })).fit, (await at({ above: [310, 200, 100, 90], bar: 0, height: 480 })).fit], ["0", "1"]);
    checkEq("a list that the reader has opened may push it down", (await at({ above: [560, 400, 243, 200], open: true })).fit ?? "", "");
    const { p } = await at({ above: [410, 323, 200, 180] });
    let looks = 0; const peek = p.el("peek"), rect = peek.getBoundingClientRect; peek.getBoundingClientRect = () => { looks++; return rect(); };
    p.run("favPlace()"); p.run("favPlace()");
    checkEq("the same words are not measured again", looks, 0);
    p.el("ans-line").textContent = "18\u00b0 indoors on average."; p.run("favPlace()");
    check("other words are", looks > 0);
    looks = 0; p.doc.documentElement.style.fontSize = "150%"; p.say("resize");
    check("and so is another text size, at once", looks > 0);
    looks = 0; p.run("window.CAMERA_CONFIG.names['10.0.0.5'] = 'Garage and the whole of the drive'");
    p.run("paintPeekWords(document.getElementById('peek'), document.getElementById('peek').querySelector('img'))");
    check("so are the picture's own words, which come after it: a second line of them stood behind the bar", looks > 0);
    looks = 0; p.run("paintPeekWords(document.getElementById('peek'), document.getElementById('peek').querySelector('img'))");
    checkEq("and the same ones are not measured again", looks, 0);
    const css = read("dashboards-chrome.css").replace(/\/\*[\s\S]*?\*\//g, "");
    check("what gives way is the words: no rule of a step touches the picture", (css.match(/#top3[^{]*data-fit[^{]*\{/g) || []).length >= 5 && !(css.match(/#top3[^{]*data-fit[^{]*\{/g) || []).some(r => /#peek|home-cam/.test(r)));
    check("a smaller heading, then the sentence after the picture, then smaller again",
          /#top3:is\(\[data-fit="1"\], \[data-fit="2"\]\) h1 \{ font-size: var\(--t-title\); \}/.test(css) && /#top3\[data-fit="3"\] h1 \{ font-size: var\(--t-body\); \}/.test(css) && /#top3:is\(\[data-fit="2"\], \[data-fit="3"\]\) #ans-line \{ order: 1; \}/.test(css));
}

console.log("\nHome: a favourite's words fill its tile and no more");
{
    // Letters half as wide as they are tall, in a tile of `room` px.
    const NAMES = ["Conservatory", "Dishwasher", "Door", "Living Room lamp"], NEAT = "Con\u00adser\u00adva\u00adtory";
    const p = homePage({ width: 320, config: { favourites: NAMES.map((label, i) => ({ type: "device", id: 11 + i, label })) } });
    let room = 90;
    const make = p.doc.createElement;
    p.doc.createElement = tag => tag !== "canvas" ? make(tag) : { getContext: () => ({ font: "", measureText(t) { return { width: t.length * parseFloat(this.font.split(" ")[1]) / 2 }; } }) };
    p.ctx.getComputedStyle = () => ({ fontFamily: "Test", getPropertyValue: () => "" });
    const devices = NAMES.map((name, i) => ({ id: 11 + i, name, onState: true, enabled: true, errorState: "", displayStateValRaw: true, states: {} }));
    const draw = r => {
        room = r;
        const proto = Object.getPrototypeOf(p.el("favourites"));
        proto.getBoundingClientRect = function () { return { left: 0, top: 0, right: room, bottom: 20, width: this.className.includes("d-name") ? room : 0, height: 20 }; };
        p.doc.body.querySelectorAll(".d-tile .d-name").concat(p.doc.body.querySelectorAll(".d-tile .d-state")).forEach(e => { e.style.setProperty = (k, v) => { e.style[k] = v; }; });
        p.run("fitTiles()");
        return p.doc.body.querySelectorAll(".d-tile .d-name").map(e => [e.textContent, e.style["--fit"], e.classList.contains("d-long")]);
    };
    p.draw(devices);
    checkEq("room enough: each may be as large as its longest word lets it", draw(90), [["Conservatory", "15px", false], ["Dishwasher", "18px", false], ["Door", "45px", false], ["Living Room lamp", "30px", false]]);
    checkEq("too wide at 12 px: it breaks between two syllables, and nobody else's does", draw(66), [[NEAT, "11px", true], ["Dishwasher", "13.2px", false], ["Door", "33px", false], ["Living Room lamp", "22px", false]]);
    checkEq("drawn again it is as it was", draw(66)[0], [NEAT, "11px", true]);
    checkEq("and with room again the word is whole", draw(90)[0], ["Conservatory", "15px", false]);
    // The page does it itself, wherever it settles the place of the favourites.
    room = 66; p.run("favPlace()");
    checkEq("the page fits them itself at each drawing", p.doc.body.querySelectorAll(".d-tile .d-name")[0].textContent, NEAT);
    draw(66);
    checkEq("what the tile is called where a scene says what it did has no marks in it", (read("index.html").match(/"\.fav-name"\)\?\.textContent \|\| ""\)\.split\(SOFT\)\.join\(""\)/g) || []).length, 2);
    const cut = w => p.run(`syllables(${JSON.stringify(w)})`).split("\u00ad").join("-");
    checkEq("where a word may break", ["Dishwasher", "Downstairs", "Kitchen", "Bedroom", "Lamp", "occupied"].map(cut), ["Dish-washer", "Down-stairs", "Kit-chen", "Bed-room", "Lamp", "oc-cu-pied"]);
    const css = read("dashboards-blocks.css").replace(/\/\*[\s\S]*?\*\//g, "");
    check("they grow with the text only so far, and are never under 12 px", css.includes(".d-tile :is(.d-name,.d-state){font-size:max(12px,min(var(--t-small),var(--fit,100vw)))}"));
    check("only a word that does not fit has a hyphen", css.includes(".d-tile .d-long{hyphens:auto}") && !/\.d-tile \.d-name\{[^}]*hyphens/.test(css));
    check("and there are three across at every size", /@media \(max-width:699px\)\{(?:(?!@media)[\s\S])*?\.d-tiles\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(css) && (css.match(/\.d-tiles\{grid-template/g) || []).length === 3);
}

done();
