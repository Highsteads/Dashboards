// Filename:    test_look_cameras.mjs
// Description: The Cameras page in the new look (22-12-2026). One check for
//              each fault mended in that round that a machine can see: drawn
//              icons for the characters it used, words a person would say for
//              "HTTP 404", "@2s" and "5s old", the frame told when pictures
//              stop, a device's own choice of stills, and nothing pinned over
//              the pictures. Every address and name here is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_look_cameras.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..",
                        "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "cameras.html"), "utf8");
const css = src.slice(src.indexOf("<style>"), src.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const head = src.slice(src.indexOf('<header class="topbar">'), src.indexOf("</header>"));
function fn(name) {
    const start = src.search(new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = src.indexOf("{", start); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && !--depth) return src.slice(start, j + 1);
    }
    throw new Error("unbalanced: " + name);
}
const classes = () => { const c = new Set(); return { add: x => c.add(x), remove: x => c.delete(x), contains: x => c.has(x) }; };

console.log("\nthe top of the page");
check("the layout switch is the shared one, beside the title",
      /<div class="view-controls d-choice" id="view-controls" role="group" aria-label="Camera layout">/.test(head));
checkEq("and says which is chosen", (head.match(/aria-pressed="(true|false)"/g) || []), ['aria-pressed="true"', 'aria-pressed="false"']);
check("nothing but the live words stands under the title", /<span class="topbar-status" data-live><\/span>/.test(head));

console.log("\nno character stands in for an icon");
{
    const text = src.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, "");
    for (const c of ["⛶", "⤓", "⏪", "×", "↻", "←"]) check("no " + c, !text.includes(c));
    const c = { window: { DashIcons: {} }, DashIcons: { svg: (n, s) => `<svg ${n} ${s}>` } };
    vm.createContext(c);
    vm.runInContext(src.slice(src.indexOf("const CAM_ICONS"), src.indexOf("};", src.indexOf("const CAM_ICONS")) + 2)
                    + fn("camIcon") + "\nglobalThis.I = camIcon;", c);
    check("full screen and save are drawn here", /^<svg [^>]*aria-hidden="true"><path d="M/.test(c.I("full")) && /<path d="M/.test(c.I("snap")));
    checkEq("the rest come from the set", c.I("film"), "<svg film 18>");
    const grid = fn("buildGrid");
    for (const [action, icon] of [["full", "full"], ["snap", "snap"], ["rec", "film"]])
        check(`${action} has its icon and a name`,
              new RegExp(`data-action="${action}"[^\\n]*aria-label="[^"]+"[^\\n]*>\\$\\{camIcon\\("${icon}"\\)\\}<`).test(grid));
}

console.log("\nhow old a picture is, as a person says it");
{
    const c = { Math, Date, window: { DashNav: {} }, DashNav: { clockWords: ms => "clock " + ms } };
    vm.createContext(c);
    vm.runInContext(fn("clockWords") + fn("pictureWords") + fn("countsAsNew") + "\nglobalThis.W = pictureWords; globalThis.N = countsAsNew;", c);
    checkEq("this very second", c.W(900, 0), "Picture just taken");
    checkEq("one second", c.W(1900, 0), "Picture 1 second old");
    checkEq("a few", c.W(12000, 0), "Picture 12 seconds old");
    checkEq("a minute or more is given as its time", c.W(60000, 777), "Picture from clock 777");
    checkEq("the first picture counts if it is recent", c.N(0, 59000), true);
    checkEq("a camera that stopped an hour ago does not make the page live", c.N(0, 3600000), false);
    checkEq("one that replaces another always counts", c.N(1, 3600000), true);
    checkEq("so does one with no date", [c.N(0, null), c.N(0, NaN)], [true, true]);
}

console.log("\nthe frame is told while pictures come, and not when they stop");
{
    const c = { hosts: ["cam1", "cam2"], marks: 0,
                camState: { cam1: { mode: "still" }, cam2: { mode: "webrtc", webrtcGotFrame: true, lastChangeAt: 0 } } };
    vm.createContext(c);
    vm.runInContext("let _live = { mark: () => { marks++; } }, _liveAt = 0, _liveTold = 0;" + fn("tickLive")
                    + "\nglobalThis.tick = tickLive; globalThis.at = v => { _liveAt = v; };", c);
    c.tick();               checkEq("nothing yet", c.marks, 0);
    c.at(1000); c.tick();   checkEq("a new still", c.marks, 1);
    c.tick(); c.tick();     checkEq("the same one is not told twice", c.marks, 1);
    c.camState.cam2.lastChangeAt = 2000; c.tick();
    checkEq("a live picture that moved", c.marks, 2);
    c.camState.cam2.paused = true; c.camState.cam2.lastChangeAt = 3000; c.tick();
    checkEq("a paused tile says nothing", c.marks, 2);
    check("every tick asks", /setInterval\(\(\) => \{ tickRefreshStatus\(\); tickAges\(\); tickLive\(\); \}, 1000\);/.test(src));
}

console.log("\na tile without a picture says why, in words");
{
    const words = why => {
        const st = { stillFails: 2, frameEl: { classList: classes(), dataset: {} }, dotEl: { classList: classes() } };
        const c = {}; vm.createContext(c); vm.runInContext(fn("_stillFailed") + "\nglobalThis.F = _stillFailed;", c);
        c.F(st, why);
        return [st.frameEl.dataset.err, st.dotEl.classList.contains("bad")];
    };
    checkEq("the camera has none", words("none"), ["No picture from this camera", true]);
    checkEq("the house refused", words("refused"), ["The house did not send its picture", true]);
    checkEq("too slow", words("late"), ["Its picture is taking too long", true]);
    checkEq("no answer", words("unreachable"), ["Can’t reach the house", true]);
    const still = fn("startStill");
    check("a missing picture is told from a refusal", /_stillFailed\(st, r\.status === 404 \? "none" : "refused"\)/.test(still));
    check("no code reaches the page", !/_stillFailed\(st, "HTTP/.test(src));
}

console.log("\nstill pictures, when this device has chosen them");
{
    const run = chosen => {
        const c = { console, Math, Number, Set, Date, hosts: ["cam1", "cam2", "cam3"], cfg: { webrtcPath: "/x", livePoolSize: 6 },
                    window: { RTCPeerConnection: 1 }, localStorage: { getItem: k => (k === "dash_cam_stills" ? chosen : null) } };
        vm.createContext(c);
        vm.runInContext("let LINK, LAST_RTT, LAST_TILES, WEBRTC_FOCUS, LIVE_POOL_SIZE, DEFAULT_LIVE, DEFAULT_LIVE_SET, LIVE_FOLLOWS_FOCUS;"
                        + fn("stillsOnly") + fn("setPolicy") + "\nglobalThis.go = t => { setPolicy('home', 5, t); return [LIVE_POOL_SIZE, WEBRTC_FOCUS]; };", c);
        return c.go;
    };
    checkEq("a fast link carries three live", run(null)(9), [3, false]);
    checkEq("none on a device that chose stills", run("1")(9), [0, false]);
    checkEq("nor the one large picture", run("1")(1), [0, false]);
    checkEq("a cleared choice is no choice", run("")(1), [0, true]);
    check("and its link is not measured for video", /window\.DashRTC && !\(typeof stillsOnly === "function" && stillsOnly\(\)\)\s*\? DashRTC\.measure/.test(src));
}

console.log("\nthe connection, in Details");
{
    const make = over => {
        const els = { "link-policy": {}, "link-tiles": {}, "page-build": {} };
        const c = Object.assign({ Math, hosts: Array(8).fill("cam"), LINK: "home", POLL_MS: 2000, REFLECTOR_POLL_MS: 10000, REMOTE_POLL_MS: 1000,
            LAST_RTT: 18, LAST_MBPS: 270, RTT_TUNNEL_MS: 150, LIVE_POOL_SIZE: 6, WEBRTC_FOCUS: false, _lastPresence: null, PAGE_BUILD: "9.9.9",
            stillsOnly: () => false, document: { getElementById: id => els[id] || null } }, over);
        vm.createContext(c);
        vm.runInContext(fn("renderPolicy") + "\nrenderPolicy(18.4);", c);
        return Object.values(els).map(e => (e.textContent || "").replace(/\u00a0/g, " "));
    };
    checkEq("at home", make({}), ["Home network, 18 ms away, 270 Mbit/s", "6 live, 2 as stills, every 2 seconds", "9.9.9"]);
    checkEq("over the VPN, one live", make({ LINK: "vpn", LIVE_POOL_SIZE: 0, WEBRTC_FOCUS: true, LAST_MBPS: null }),
            ["VPN, near, 18 ms away", "1 live, 7 as stills, every second", "9.9.9"]);
    checkEq("stills by choice", make({ LIVE_POOL_SIZE: 0, stillsOnly: () => true })[1], "8 as stills, every 2 seconds, no live video, as chosen on this device");
    checkEq("one camera", make({ hosts: ["cam"], LIVE_POOL_SIZE: 0 })[1], "1 as a still, every 2 seconds");
}

console.log("\nnothing is pinned over the pictures");
{
    const fixed = [...css.matchAll(/([^{}]+)\{[^{}]*position:\s*(fixed|sticky)/g)].map(m => m[1].trim());
    checkEq("only a picture shown full screen covers the page", fixed, [".cam.camera-expanded"]);
    check("Details opens in the page, clear of the phone's bar", /\.camera-diagnostics \{[^}]*scroll-margin-bottom: calc\(var\(--foot\) \+ 16px\)/.test(css));
    check("words on a small picture stand clear of its buttons", /\.grid \.cam \.cam-frame::after, \.grid \.cam \.placeholder \{ padding: 40px/.test(css)
          && /\.grid\.has-focus \.focused \.cam-frame::after, \.grid\.has-focus \.focused \.placeholder \{ padding: 12px/.test(css));
    check("with all the cameras shown, the chosen one is set out like the rest", /\.has-focus \.focused \.cam-meta \.name \{ flex: 1 1 auto; \}/.test(css) && !/\.cam\.focused \.cam-meta/.test(css));
    check("the large picture fills its card in Safari too, which narrows a height held to 70vh", /\.cam-frame \{[^}]*width: 100%; aspect-ratio: 16 \/ 9;/.test(css));
    const touch = css.slice(css.indexOf("@media (hover: none), (pointer: coarse), (max-width: 699px)"));
    check("each button on a picture is 44px to a finger", /\.cam-btn \{ width: 44px; height: 44px; \}/.test(touch));
}

console.log("\nReduce Motion (F-208)");
{
    const glide = reduce => {
        let how = null;
        const wrap = { classList: classes(), scrollIntoView: o => { how = o.behavior; } };
        const c = { hosts: ["cam1"], camState: { cam1: { frameEl: { closest: () => wrap } } }, focusedHost: null, allCamerasView: false, LINK: "home", LIVE_FOLLOWS_FOCUS: false,
                    WEBRTC_FOCUS: false, document: { getElementById: () => ({ classList: classes() }) }, setCameraView() {},
                    mayHoldLive: () => false, startStill() {}, startLive() {}, startWebrtc() {}, setMode() {}, matchMedia: () => ({ matches: reduce }) };
        c.camState.cam1.mode = "still";
        vm.createContext(c); vm.runInContext(fn("focusTile") + "\nfocusTile('cam1');", c);
        return how;
    };
    checkEq("glides as before", glide(false), "smooth");
    checkEq("jumps when less motion is asked for", glide(true), "auto");
}

console.log("\na camera named in the address (Home's picture opens this page with one)");
{
    // The page's own start, run as far as the first layout, with a made-up address.
    const from = src.indexOf("        buildGrid();\n        loadStills();"), upTo = src.indexOf("        relayoutAll();", from);
    check("the page's start is where this test looks for it", from > 0 && upTo > from);
    const opened = search => {
        const tiles = {}, camState = {};
        for (const h of ["cam1", "cam2", "cam3"]) { tiles[h] = { classList: classes() }; camState[h] = { frameEl: { closest: () => tiles[h] } }; }
        const grid = { classList: classes() };
        const c = { URLSearchParams, hosts: ["cam1", "cam2", "cam3"], camState, focusedHost: null, buildGrid() {}, loadStills() {}, setCameraView() {},
                    window: { location: { search } }, document: { body: { classList: classes() }, getElementById: id => (id === "grid" ? grid : { addEventListener() {} }) } };
        vm.createContext(c); vm.runInContext(fn("initialCamera") + "\n(function () {\n" + src.slice(from, upTo) + "\n})();", c);
        return [c.focusedHost, Object.keys(tiles).filter(h => tiles[h].classList.contains("focused")).join(), grid.classList.contains("has-focus")];
    };
    checkEq("that camera is the one shown large", opened("?camera=cam3"), ["cam3", "cam3", true]);
    checkEq("the first one is, when none is named", opened(""), ["cam1", "cam1", true]);
    checkEq("and when the one named is not a camera here", opened("?camera=nobody"), ["cam1", "cam1", true]);
    check("the large one takes the first row, whichever it is", /\.grid\.has-focus \.cam\.focused \{ grid-column: 1 \/ -1; grid-row: 1; \}/.test(css));
}

console.log("\na house with no cameras yet");
{
    const boot = src.slice(src.indexOf("    if (!hosts.length) {"), src.indexOf("    } else {\n        buildGrid();"));
    check("no switch and no count of nothing", /"view-controls"\)\.hidden = true;[\s\S]*"cam-foot"\)\.hidden = true;/.test(boot)
          && /\.view-controls\[hidden\], \.cam-foot\[hidden\] \{ display: none; \}/.test(css));
    check("a list that did not arrive is not called an empty one", /INDIGO_CONFIG_MISSING\s*\?[\s\S]*did not arrive[\s\S]*:[\s\S]*No cameras yet/.test(boot));
}

done();
