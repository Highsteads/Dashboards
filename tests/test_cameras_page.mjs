// Filename:    test_cameras_page.mjs
// Description: The Cameras page, run whole with made-up cameras: what it says
//              on opening, a guest, a browser with no key, the camera chosen
//              and the address that keeps it, full screen and what it puts
//              aside, the buttons on a picture, the list of phones, and what
//              it asks the house for. The live video is a stand-in that plays
//              at once.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_cameras_page.mjs

import { check, checkEq, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const HOSTS = ["cam-1", "cam-2", "cam-3"], NAMES = { "cam-1": "Gate", "cam-2": "Yard", "cam-3": "Shed" };
const NOW = Date.UTC(2026, 11, 22, 22, 0);
const PHONES = [{ id: 71, name: "A phone", states: { presence: "home" } }, { id: 72, name: "Another <phone>", states: { presence: "away" } }, { id: 9, name: "Lamp", states: {} }, { id: 10, name: "Hall motion sensor", states: { presence: true } }, { id: 11, name: "Landing sensor", states: { presence: "False" } }];
const LIST = { ok: true, cameras: HOSTS, imagePattern: "/guest/still/{host}?w=full", thumbPattern: "/guest/still/{host}?w=thumb" };

async function open(o = {}) {
    const hosts = o.hosts || HOSTS, link = o.link || "10.0.0.5";
    const before = `<script>
        window.CAMERA_CONFIG = ${JSON.stringify({ hosts, names: NAMES, pollSeconds: 2, livePoolSize: o.pool ?? 2, webrtcPath: "/webrtc/{host}", proxyPort: 8177 })};
        ${o.missing ? "window.INDIGO_CONFIG_MISSING = true; delete window.CAMERA_CONFIG;" : ""}
        window.RTCPeerConnection = function () {};
        location.hostname = "${link}"; location.host = "${link}:8176"; location.origin = "http://${link}:8176";
        window.addresses = []; history.replaceState = (a, b, to) => addresses.push(to);
        window.started = []; window.stopped = [];
    </script>`;
    // The live video: a stand-in for DashRTC's own two ways in.
    const rtc = `<script>
        DashRTC.start = (host, video, o) => { started.push(host); const t = setTimeout(() => o.onLive(), 300);
            return { pc: { getStats: async () => new Map() }, stop() { clearTimeout(t); stopped.push(host); } }; };
        DashRTC.makeVideo = () => { const v = document.createElement("video"); v.currentTime = 0; setInterval(() => { v.currentTime += 0.5; }, 500); v.load = v.pause = () => {}; return v; };
        ${o.mbps === undefined ? "" : `DashRTC.measure = async () => (${JSON.stringify(o.mbps === null ? null : { mbps: o.mbps, rttMs: 5 })});`}
    </script>`;
    const html = read("cameras.html").replace('<script src="config.js"', before + '<script src="config.js"')
        .replace('<a class="dn-fallback" href="index.html">Home</a>', '<a class="dn-fallback" href="index.html">Home</a><a href="recordings.html">Recordings</a>')
        .replace('<script src="dashboards-auth.js"></script>', rtc);
    let n = 0;
    const p = await openPage("cameras.html", { html, search: o.search || "", at: NOW, stored: o.stored || {},
        config: Object.assign({ recordings: true }, o.config),
        answer: (what, body) => {
            if (o.answer) { const r = o.answer(what, body); if (r !== undefined) return r; }
            if (what === "/public/dashboards/streams.json") return { _writeTs: (NOW / 1000) + n++, _go2rtcUp: true, _cameraHealth: Object.fromEntries(hosts.map(h => [h, { state: "ok" }])) };
            if (what === "cameraStills") return { ok: true, imagePattern: "stills-x/cam-{host}.jpg", thumbPattern: "stills-x/cam-{host}-thumb.jpg" };
            if (/\/guest\/cameraStills$/.test(what)) return LIST;
            if (what === "/v2/api/indigo.devices") return PHONES;
            return 304;
        } });
    await p.pass(3000);
    return p;
}
const says = p => [p.text("#ans-title"), p.has("#ans-line[hidden]") ? "" : p.text("#ans-line"), p.text("#ans-pictures")];
const tile = (p, h) => p.one(`.cam[data-host="${h}"]`);
const large = p => p.all(".cam.focused").map(c => c.dataset.host).join();

console.log("\nwhat it says");
{
    const p = await open({ mbps: 90 });
    checkEq("all is well, and how the pictures come", says(p), ["All 3 cameras are answering.", "", "2 live, and 1 as a picture every 2 seconds."]);
    check("the page's name is small, over it", p.text(".d-over").startsWith("Cameras"));
    checkEq("the first two are live", [...new Set(p.win.started)], ["cam-1", "cam-2"]);
    const drawn = [];
    for (let i = 0; i < 20; i++) { drawn.push(p.one(".d-answer").innerHTML); await p.pass(1000); }
    checkEq("and it does not change by itself", new Set(drawn).size, 1);
    checkEq("nothing is sent to the house but the two questions about the pictures", [...new Set(p.asked.filter(a => a.length > 1).map(a => a[0]))], ["cameraStills", "watchCameras"]);
    checkEq("and no command", p.commands, []);
    const q = await open({ mbps: 1.9 });
    checkEq("a slow connection: why there is no live video", says(q)[2], "Still pictures: live video needs 2.8 Mbit/s and this connection carries 1.9.");
    checkEq("nothing was opened", q.win.started.length, 0);
    checkEq("one that could not be timed", says(await open({ mbps: null }))[2], "Still pictures: the speed of this connection could not be measured.");
}
{
    const p = await open({ mbps: 90, stored: { dash_cam_stills: "1" } });
    checkEq("pictures by choice", says(p)[2], "Still pictures, as chosen on this device. Play live video");
    p.one("#play-live").focus();
    await p.press("#play-live"); await p.pass(1500);
    check("the button has gone, and the keyboard stands where it was", !p.has("#play-live") && p.doc.activeElement === p.one("#ans-pictures"));
    checkEq("the way back to live video, in one press", [p.win.localStorage.getItem("dash_cam_stills"), says(p)[2]], [null, "2 live, and 1 as a picture every 2 seconds."]);
}
{
    let away = false, up = true, last = 0;
    const p = await open({ mbps: 90, answer: what => (what !== "/public/dashboards/streams.json" ? undefined : away ? new Error("Failed to fetch")
        : { _writeTs: ++last, _go2rtcUp: up, _cameraHealth: { "cam-1": { state: "offline", lastOkTs: (NOW - 1200000) / 1000 }, "cam-2": { state: "ok" }, "cam-3": { state: "ok" } } }) });
    await p.pass(35000);
    checkEq("one camera away, and how the rest come", says(p), ["The Gate camera is not answering.", "No picture since 9:40pm.", "2 live, and 1 as a picture every 2 seconds."]);
    check("in red", p.one("#ans-title").classList.contains("d-bad"));
    up = false; await p.pass(31000);
    checkEq("the service has stopped, and no word of pictures under 'no camera can be shown'", says(p), ["The camera service has stopped.", "No camera can be shown until it is back. The plugin is starting it again.", ""]);
    up = true; await p.pass(31000);
    checkEq("back again: so is the line", says(p)[2], "2 live, and 1 as a picture every 2 seconds.");
    away = true; p.win.DashGate.reason = () => "unreachable"; await p.pass(31000);
    checkEq("the house does not answer", says(p), ["The cameras cannot be reached.", "The house is not answering. Each picture says how old it is.", ""]);
    const r = await open({ link: "192.0.2.10" });
    r.win.DashGate.reason = () => "unreachable"; await r.pass(2000);
    checkEq("nothing of pictures over the reflector either", says(r)[2], "");
    await r.pass(11 * 60000);
    checkEq("but a page that waits for a touch says so, whatever else is wrong", says(r)[2], "Paused, as nobody has touched the page for ten minutes. Tap to carry on.");
}

console.log("\na guest's device");
{
    const guest = { config: { apiKey: "", guestToken: "g" }, mbps: 90 };
    const p = await open(guest);
    checkEq("it has the cameras, live and as pictures", says(p), ["All 3 cameras are answering.", "", "2 live, and 1 as a picture every 2 seconds."]);
    check("each picture is asked of the plugin's own port", p.asked.some(a => a[0] === "http://10.0.0.5:8177/guest/still/cam-3"), JSON.stringify(p.asked.slice(0, 6)));
    check("and nothing that wants a key is asked", !p.asked.some(a => a.length > 1 || /v2\/api/.test(a[0])));
    checkEq("no way to Recordings on a picture, no camera's address, no phone to choose", [p.all('[data-action="rec"]').length, p.all(".cam-meta .host").length, p.one("#pair-row").hidden], [0, 0, true]);
    check("no address is written on the page", !/cam-[123]/.test(p.one("#content").words));
    const old = await open(Object.assign({}, guest, { answer: what => (/cameraStills$/.test(what) ? 401 : undefined) }));
    checkEq("a link that has been replaced", says(old), ["This guest link no longer works.", "Ask for a new one.", ""]);
    // Replaced while the page stands open: the pictures are refused, and the page finds out why.
    for (const [list, title, words] of [[401, "This guest link no longer works.", "said so once the link is replaced under an open page"], [undefined, "All 3 cameras are answering.", "a picture refused by a link that is good says nothing of the link"]]) {
        let gone = false;
        const open_ = await open(Object.assign({}, guest, { mbps: null, answer: what => (!gone ? undefined : /cameraStills$/.test(what) ? list : /\/guest\/still\//.test(what) ? 401 : undefined) }));
        await open_.pass(10000);
        const asks = () => open_.asked.filter(a => /cameraStills$/.test(a[0])).length, before = [says(open_)[0], asks()];
        gone = true;
        await open_.pass(6000);
        checkEq(words, [before, says(open_)[0], asks()], [["All 3 cameras are answering.", 1], title, 2]);
        await open_.pass(114000);
        check("and the list is asked for once a minute, not with every picture", asks() >= 3 && asks() <= 4, asks());
        gone = false;
        await open_.pass(70000);
        checkEq("a link that is good again is good", says(open_)[0], "All 3 cameras are answering.");
    }
}

console.log("\nno key, no cameras, no settings");
{
    const p = await open({ config: { apiKey: "" } });
    checkEq("it says to pair", says(p), ["This device is not paired.", "Pair it on Home to see the cameras.", ""]);
    checkEq("the way there", p.one("#ans-line a").getAttribute("href"), "index.html");
    checkEq("and Home comes back here once it is paired, which a paired browser and a guest\u2019s do not ask for", [p.asksBack, (await open()).asksBack, (await open({ config: { apiKey: "", guestToken: "g" } })).asksBack], [true, undefined, undefined]);
    checkEq("no black boxes, no choice, nothing folded", [p.all(".cam").length, p.one("#view-controls").hidden, p.one("#camera-details").hidden], [0, true, true]);
    check("no word of live video on it", !/live video/i.test(p.one("#content").words));
    checkEq("no page it was not asked for", p.went, "");
    checkEq("a house with none", says(await open({ hosts: [] }))[0], "No cameras yet.");
    checkEq("and one whose settings did not come", says(await open({ missing: true }))[0], "The list of cameras did not arrive.");
    const one = await open({ hosts: ["cam-2"], mbps: 90 });
    checkEq("one camera has nothing to choose between", [one.one("#view-controls").hidden, one.one("#grid").dataset.n, says(one)[0]], [true, "1", "The Yard camera is answering."]);
}

console.log("\nthe camera chosen");
{
    const p = await open({ mbps: 90 });
    const rec = () => p.all("#dash-nav a").map(a => a.getAttribute("href")).join(" ");
    checkEq("nobody has chosen: the address and the way to Recordings are as they were", [p.win.addresses, rec()], [[], "index.html recordings.html"]);
    checkEq("a screen reader hears which it is", p.all(".cam-pick").map(b => b.getAttribute("aria-pressed")), ["true", "false", "false"]);
    await p.press(tile(p, "cam-3").querySelector(".cam-pick"));
    checkEq("large at one press", [large(p), p.all(".cam-pick").map(b => b.getAttribute("aria-pressed")).join()], ["cam-3", "false,false,true"]);
    checkEq("kept in the address", p.win.addresses, ["/public/dashboards/cameras.html?camera=cam-3"]);
    checkEq("and Recordings opens at it", rec(), "index.html recordings.html?camera=cam-3");
    await p.pass(1000);
    checkEq("the live slot moved with it", p.win.started.at(-1), "cam-3");
    const q = await open({ mbps: 90, search: "?camera=cam-2" });
    checkEq("one that Home's picture named is chosen from the first, and kept", [large(q), q.win.addresses.at(-1), q.all("#dash-nav a")[1].getAttribute("href")],
            ["cam-2", "/public/dashboards/cameras.html?camera=cam-2", "recordings.html?camera=cam-2"]);
    checkEq("a room's way in is read too", large(await open({ search: "?focus=cam-3" })), "cam-3");
}

console.log("\nfull screen");
{
    const p = await open({ mbps: 90 });
    const full = h => tile(p, h).querySelector('[data-action="full"]');
    const aside = () => [p.one("#dash-nav"), p.one(".c-head"), p.one("#camera-details"), tile(p, "cam-1"), tile(p, "cam-3")].map(e => !!e.inert);
    await p.press("#view-all");
    const now = p.win.started.length;
    full("cam-2").focus();
    await p.press(full("cam-2"));
    checkEq("everything but the picture is put aside: the list, the head, the fold, the other cameras", aside(), Array(5).fill(true));
    let up = tile(p, "cam-2"), free = true; for (; up && up.nodeType === 1; up = up.parentNode) free = free && !up.inert;
    check("and the picture itself is not", free && tile(p, "cam-2").classList.contains("camera-expanded"));
    await p.key(p.doc.body, "Escape");
    checkEq("all let go of", aside(), Array(5).fill(false));
    checkEq("back to All cameras, where it was opened", [p.one("#grid").classList.contains("all-cameras"), p.one("#view-all").getAttribute("aria-pressed"), p.doc.activeElement === full("cam-2")], [true, "true", true]);
    checkEq("the camera it was is marked, and no live video was begun again", [large(p), p.win.started.slice(now)], ["cam-2", []]);
    await p.press(full("cam-2")); await p.press(full("cam-2"));
    checkEq("closed by its own button: the same", [aside().some(Boolean), p.one("#grid").classList.contains("all-cameras")], [false, true]);
    await p.press(full("cam-2")); p.doc.fire(p.doc.body, "fullscreenchange");
    checkEq("closed by the browser: the same", [aside().some(Boolean), p.one("#grid").classList.contains("all-cameras")], [false, true]);
    await p.press("#view-focus"); await p.press(full("cam-2")); await p.key(p.doc.body, "Escape");
    checkEq("opened from the selected camera, it goes back to that", p.one("#grid").classList.contains("has-focus"), true);
}

console.log("\nhow the pictures come, folded away");
{
    const p = await open({ mbps: 90 });
    const fold = p.one("#camera-details");
    fold.setAttribute("open", ""); p.doc.fire(fold, "toggle", { bubbles: false });
    check("open, each picture says how it comes", p.doc.body.classList.contains("camera-details"));
    check("the connection", /^Home network/.test(p.text("#link-policy")) && /90 Mbit\/s$/.test(p.text("#link-policy").replace(/\u00a0/g, " ")), p.text("#link-policy"));
    checkEq("no device is chosen", p.text("#pair-device"), "not set");
    await p.press("#pair-device");
    checkEq("the phones, on the page, and nothing that is not one", p.all("#pair-list button").map(b => [b.words, b.getAttribute("aria-pressed")]), [["A phone", "false"], ["Another <phone>", "false"], ["None of these", "true"]]);
    p.all("#pair-list button")[1].focus();
    await p.press(p.all("#pair-list button")[1]);
    check("the keyboard stays at the phone it chose", p.doc.activeElement === p.all("#pair-list button")[1]);
    checkEq("chosen", [p.text("#pair-device"), p.all("#pair-list button").map(b => b.getAttribute("aria-pressed")).join(), JSON.parse(p.win.localStorage.getItem("dash_presence_device"))],
            ["Another <phone>", "false,true,false", { id: 72, name: "Another <phone>" }]);
    await p.press(p.all("#pair-list button")[2]);
    check("and at None of these", p.doc.activeElement === p.all("#pair-list button")[2]);
    checkEq("and forgotten", [p.text("#pair-device"), p.win.localStorage.getItem("dash_presence_device")], ["not set", null]);
    await p.press("#pair-device");
    checkEq("a second press puts the list away", [p.text("#pair-list"), p.one("#pair-device").getAttribute("aria-expanded")], ["", "false"]);
    p.answer = () => 500; await p.press("#pair-device");
    checkEq("a list that did not come", p.text("#pair-list"), "The list could not be read. Try again in a minute.");
    p.answer = () => []; await p.press("#pair-device");
    checkEq("no phones", p.text("#pair-list"), "No phones were found. The UniFi Health plugin makes one for each phone it follows.");
    check("the browser's own boxes are not used", !/\b(alert|prompt|confirm)\(/.test(read("cameras.html").replace(/\/\/.*$/gm, "")));
}

console.log("\nno dark line at the edge of a picture");
{
    // A tile is seldom a whole number of pixels wide: the ground showed as a dark line at its right edge.
    const page = read("cameras.html"), small = /\.cam-frame :is\(img, video\) \{([^}]*)\}/.exec(page), full = /\.cam:is\(:fullscreen, \.camera-expanded\) :is\(img, video\) \{([^}]*)\}/.exec(page);
    check("a picture goes a pixel past its tile, which cuts it off", !!small && /margin: -1px; width: calc\(100% \+ 2px\); height: calc\(100% \+ 2px\)/.test(small[1]) && /\.cam-frame \{[^}]*overflow: hidden/.test(page));
    check("one that fills the screen is shown whole", !!full && /margin: 0; width: 100%; height: 100%; object-fit: contain/.test(full[1]));
}

console.log("\nthe fold at the foot");
{
    const page = read("cameras.html"), sheet = read("dashboards-blocks.css");
    check("it is as wide as what stands over it: the large picture, three small ones, or the only camera", !/\.c-how \{ max-width: \d+px/.test(page)
        && /@media \(min-width:1280px\)\{\.c-how\{max-width:calc\(200%\/3 - 5px\)\}\.all-cameras\+\.c-how\{max-width:calc\(75% - var\(--gap\)\/4\)\}\}/.test(sheet)
        && /\.grid\[data-n="1"\], \[data-n="1"\] \+ \.c-how \{ max-width: calc\(70vh \* 16 \/ 9\); \}/.test(page) && /id="grid"><\/div>\s*<details class="[^"]*c-how/.test(page));
}
done();
