// Filename:    test_camera_live_check.mjs
// Description: When does the Cameras page give up on a live picture? The
//              page's own startWebrtc and fallback, run with the real
//              DashRTC on a clock of the test's. Until 3.119.2 the page had a
//              check of its own that trusted only the video clock, so a
//              healthy stream whose clock stood still (Safari) fell to
//              stills.
// Author:      CliveS & Claude Opus 5.6
// Date:        28-12-2026
// Version:     1.0
//
// Run: node tests/test_camera_live_check.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE  = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const page  = fs.readFileSync(path.join(PAGES, "cameras.html"), "utf8");
const rtc   = fs.readFileSync(path.join(PAGES, "dashboards-webrtc.js"), "utf8");

function fn(name) {
    const start = page.indexOf(`function ${name}(`);
    if (start < 0) return "";                       // absent in the code before 3.119.2
    let depth = 0;
    for (let j = page.indexOf("{", start); j < page.length; j++) {
        if (page[j] === "{") depth++;
        else if (page[j] === "}" && --depth === 0) return page.slice(start, j + 1);
    }
    throw new Error("unterminated: " + name);
}
const consts = ["LIVE_PROBE_MS", "LIVE_RETRY_BASE_MS", "LIVE_RETRY_MAX_MS", "DEGRADED_POLL_MS",
                "WEBRTC_ICE_MS", "WEBRTC_FRAME_MS"]
    .map(n => (new RegExp(`const ${n}\\s*=\\s*\\d+;`).exec(page) || [""])[0]).join("\n");

function tile() {
    let now = 1_000_000, nextId = 1, timers = [];
    const add = (f, ms, every) => { timers.push({ id: nextId, at: now + (ms || 0), f, every }); return nextId++; };
    const clear = id => { timers = timers.filter(t => t.id !== id); };
    const video = {
        currentTime: 0, frames: 0, paused: false, on: {}, srcObject: null,
        addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); },
        getVideoPlaybackQuality() { return { totalVideoFrames: this.frames }; },
        requestVideoFrameCallback(f) { this.paint = f; },
        setAttribute() {}, remove() {}, play() { return Promise.resolve(); },
    };
    const classes = { add() {}, remove() {} };
    const st = { mode: "still", imgEl: { style: {} }, frameEl: { classList: classes, appendChild() {} }, dotEl: { classList: classes } };
    class PC {
        constructor() { this.connectionState = "connected"; this.iceGatheringState = "gathering"; }
        addTransceiver() {} addEventListener() {} close() {}
        createOffer() { return new Promise(() => {}); }
    }
    const win = { RTCPeerConnection: PC, MediaStream: class {}, location: { protocol: "http:", hostname: "x" },
                  document: { createElement: () => video } };
    const ctx = { window: win, document: win.document, AbortController, Promise, Math,
                  console: { info() {}, warn() {}, log() {} },
                  Date: { now: () => now },
                  setTimeout: (f, ms) => add(f, ms), clearTimeout: clear,
                  setInterval: (f, ms) => add(f, ms, ms), clearInterval: clear,
                  camState: { a: st }, hosts: ["a"], cfg: {}, stills: 0, taps: 0 };
    vm.createContext(ctx);
    vm.runInContext(rtc, ctx);
    ctx.DashRTC = win.DashRTC;
    vm.runInContext(`${consts}
        var LIVE_POOL_SIZE = 1, WEBRTC_FOCUS = false, focusedHost = "a", _stallTimer = null;
        function clearTileTimers() {} function releaseFrameUrl() {} function setMode() {} function markRefreshed() {}
        function _liveTapNote() {} function _waitForTap(h) { taps++; startStill(h); } function mayHoldLive() { return true; }
        function startStill(h) { stills++; camState[h].mode = "still"; }
        ${["webrtcUrl", "stopWebrtc", "degradeToStill", "webrtcFallback", "liveMoved", "startWebrtc", "startLive",
           "tryRestoreLive", "startStallWatchdog"].map(fn).join("\n")}
        startStallWatchdog(); startWebrtc("a");`, ctx);
    return {
        st, video, ctx, get now() { return now; },
        frame() { video.currentTime = 0.1; video.on.timeupdate.forEach(f => f()); },
        // `each` runs every 100 ms of the test's time.
        run(ms, each = () => {}) {
            for (const end = now + ms; now < end;) {
                now += 100; each();
                for (const t of [...timers]) {
                    if (t.at > now || !timers.includes(t)) continue;
                    if (t.every) t.at += t.every; else clear(t.id);
                    t.f();
                }
            }
        },
    };
}

console.log("\n1. a stream that is moving stays live");
{
    const t = tile(); t.frame();
    t.run(60000, () => { t.video.frames += 2; });
    checkEq("the clock stands still but frames arrive (Safari)", t.st.mode, "webrtc");
    check("and the tile knows it moved", t.now - t.st.lastChangeAt <= 1500, String(t.now - t.st.lastChangeAt));
}
{
    const t = tile(); t.frame();
    t.run(60000, () => { t.video.currentTime += 0.1; });
    checkEq("the clock moves but nothing counts the frames", t.st.mode, "webrtc");
}

console.log("\n2. a stream that has stopped falls to stills, once");
{
    const t = tile(); t.frame();
    t.run(3000, () => { t.video.frames += 2; t.video.currentTime += 0.1; });
    t.run(1500);
    checkEq("not on one look", t.st.mode, "webrtc");
    t.run(3000);
    checkEq("but on two", t.st.mode, "still");
    checkEq("and it says why", t.st.degradeWhy, "WebRTC video stalled");
    checkEq("stills started once", t.ctx.stills, 1);
}

console.log("\n3. a slow picture that moves stays live, however long");
{
    const t = tile(); t.frame();
    let n = 0;
    t.run(3000, () => { t.video.frames += 2; t.video.currentTime += 0.1; });
    t.run(600000, () => { t.video.currentTime += 0.1; if (++n % 10 === 0) t.video.frames++; });   // one frame a second
    checkEq("ten minutes at one frame a second", [t.st.mode, t.ctx.stills], ["webrtc", 0]);
}

console.log("\n4. after a good run the backoff is forgiven");
{
    const t = tile();
    Object.assign(t.st, { autoDegraded: true, degradeCount: 3 });
    t.frame();
    const go = () => { t.video.frames += 2; };
    t.run(60000, go);
    checkEq("not after a minute", t.st.degradeCount, 3);
    t.run(600000, go);
    checkEq("but after a long one", [t.st.degradeCount, t.st.recoveredAt], [0, null]);
}

console.log("\n5. a video the browser pauses and will not start again");
{
    const refuse = t => { t.video.paused = true; t.video.play = () => Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" })); };
    const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
    const t = tile(); t.frame();
    t.run(3000, () => { t.video.currentTime += 0.1; });
    refuse(t);
    t.run(1500); await settle();
    checkEq("after playing: stills, and the page tries again by itself", [t.st.mode, t.st.autoDegraded, t.ctx.taps], ["still", true, 0]);
    const u = tile(); refuse(u);
    u.video.on.canplay.forEach(f => f());
    u.run(3000); await settle();
    checkEq("before it ever played: it waits for a tap", [u.ctx.taps, !!u.st.autoDegraded], [1, false]);
    const w = tile(); refuse(w);
    w.video.on.canplay.forEach(f => f());
    w.video.paint();                                   // a paused video can still paint its first frame
    checkEq("a first frame painted while paused", w.st.webrtcGotFrame, true);
    for (let i = 0; i < 30; i++) { w.run(100); await settle(); }
    checkEq("is not playing either: it waits for a tap", [w.ctx.taps, !!w.st.autoDegraded], [1, false]);
}

done();
