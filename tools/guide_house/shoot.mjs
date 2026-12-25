// Filename:    tools/guide_house/shoot.mjs
// Description: Takes the guide's pictures of the made-up house.
//                node tools/guide_house/shoot.mjs --out docs/screenshots [name ...]
//              With no name, all of them; --list names them. A run says of each
//              picture its size, and what went wrong in the page. It starts one
//              Chrome of its own, which can reach nothing but this tool, and
//              ends it. See README.md beside this file.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { atMinute, CAMERAS, stamp } from "./house.mjs";
import { world } from "./replies.mjs";
import { KEY, serve } from "./serve.mjs";
import { SHOTS } from "./shots.mjs";
import { smaller } from "./png.mjs";

const args = process.argv.slice(2), take = n => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1]; };
const out = path.resolve(take("--out") || "docs/screenshots"), words = args.includes("--words") && !!args.splice(args.indexOf("--words"), 1);
if (args.includes("--list")) { console.log(Object.keys(SHOTS).join("\n")); process.exit(0); }
const names = args.length ? args : Object.keys(SHOTS), wrong = names.filter(n => !SHOTS[n]);
if (wrong.length) { console.error("no such picture: " + wrong.join(", ")); process.exit(2); }

const DAY = "2026-04-22", NOW = { day: atMinute(DAY, 14 * 60 + 30) + 20000, evening: atMinute(DAY, 20 * 60 + 30) + 20000 }, worlds = {};
let moment = "day";
const house = await serve(() => (worlds[moment] ??= world(NOW[moment])));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", HOST = "indigo.local:8176";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "guide-")), sleep = ms => new Promise(r => setTimeout(r, ms));
// Every name leads to this tool or to nowhere.
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--mute-audio", "--use-mock-keychain", "--password-store=basic", "--autoplay-policy=no-user-gesture-required", "--force-color-profile=srgb",
    "--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWarn", `--host-resolver-rules=MAP indigo.local:8176 127.0.0.1:${house.port}, MAP indigo.local:8177 127.0.0.1:${house.port}, MAP * ~NOTFOUND`, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore", env: { ...process.env, HOME: process.env.REAL_HOME || process.env.HOME } });
let ended = false;
async function end(code) { if (ended) return; ended = true; const gone = new Promise(r => chrome.once("exit", r)); chrome.kill("SIGTERM"); await Promise.race([gone, sleep(3000)]); if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill("SIGKILL"); await house.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); }
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => end(130));

/* Chrome, by its own protocol. */
async function connect() {
    for (let i = 0; i < 100; i++) { try { const port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0], page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === "page"); if (page) return new WebSocket(page.webSocketDebuggerUrl); } catch { /* not up yet */ } await sleep(150); }
    throw new Error("Chrome did not start");
}
/* Runs in the page before its own scripts: the clock of the made-up day, what this browser keeps, and a camera link that plays a drawing. */
function before(now, key, cameras, look) {
    const Real = Date, ahead = now - Real.now();
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } };
    try {
        localStorage.clear(); sessionStorage.clear();
        localStorage.setItem("indigo_config", JSON.stringify({ baseURL: location.origin, apiKey: key }));
        localStorage.setItem("dash_device", JSON.stringify({ name: "Kitchen tablet" }));
        localStorage.setItem("dash_live_bw", JSON.stringify({ mbps: 94, rttMs: 2, at: Date.now(), origin: location.origin }));
        if (look) localStorage.setItem("dashboards_look", look);
    } catch { /* about:blank keeps nothing */ }
    window.RTCPeerConnection = class extends EventTarget {
        constructor() { super(); this.iceGatheringState = "complete"; this.connectionState = "new"; this.frames = 0; }
        addTransceiver() {} async createOffer() { return { type: "offer", sdp: "made-up" }; } async setLocalDescription(d) { this.localDescription = d; }
        async setRemoteDescription({ sdp }) {
            const canvas = document.createElement("canvas"), picture = new Image(); canvas.width = 960; canvas.height = 540;
            picture.crossOrigin = "anonymous"; picture.src = `/public/dashboards/stills-guide/cam-${sdp.trim()}.jpg`; await picture.decode();
            const draw = () => { canvas.getContext("2d").drawImage(picture, 0, 0, 960, 540); this.frames++; }; draw(); this.timer = setInterval(draw, 66);
            const stream = canvas.captureStream(15); this.connectionState = "connected"; this.dispatchEvent(new Event("connectionstatechange"));
            this.dispatchEvent(Object.assign(new Event("track"), { streams: [stream], track: stream.getTracks()[0] }));
        }
        async getStats() { return new Map([["v", { id: "v", type: "inbound-rtp", kind: "video", bytesReceived: this.frames * 9000, framesDecoded: this.frames, framesPerSecond: 15 }]]); }
        close() { clearInterval(this.timer); this.connectionState = "closed"; }
    };
    void cameras;
}
/* Where the picture ends: at the lowest line, not below `most`, that cuts no words, picture or card and leaves no heading by itself;
   never above the foot of the list on the left, which needs its own room. */
function cardsEnd(most, last, under) {
    const rect = e => { const r = e.getBoundingClientRect(); return r.height > 1 && r.width > 1 && getComputedStyle(e).visibility !== "hidden" ? { top: r.top + scrollY, bottom: r.bottom + scrollY, head: /^H[1-6]$/.test(e.tagName) } : null; };
    const main = document.querySelector("main") || document.body, all = [...main.querySelectorAll("*")].filter(e => e.checkVisibility() && !(e.closest("details:not([open])") && !e.closest("summary")));
    const solid = all.filter(e => e.matches("svg, img, video, canvas, button, input, .d-card, .d-tile") || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())).filter(e => !e.parentElement.closest("svg")).map(rect).filter(Boolean);
    const list = [...document.querySelectorAll("#dash-nav a, #dash-nav button")].map(rect).filter(r => r && r.bottom < 2000), need = innerWidth < 700 ? 0 : Math.max(0, ...list.filter(r => r.bottom).map(r => r.bottom)) + 70;
    if (last) return Math.max(Math.ceil(Math.max(...[...document.querySelectorAll(last)].map(rect).filter(Boolean).map(r => r.bottom))) + under, 0);
    const end = Math.max(...solid.map(r => r.bottom)), clear = f => !solid.some(r => r.top < f + 10 && r.bottom > f + 1), bare = f => solid.some(r => r.head && r.bottom <= f + 1 && r.bottom > f - 34);
    const feet = [...new Set(solid.map(r => r.bottom))].filter(f => f >= need - 24 && clear(f) && !bare(f)).sort((a, b) => a - b);
    const foot = end <= most ? end : feet.filter(f => f <= most).pop() || feet[0] || most;
    const next = Math.min(...solid.filter(r => r.top > foot + 1).map(r => r.top)); return Math.ceil(Math.max(foot + Math.min(under, Math.max(6, next - foot - 6)), need));
}

let bad = 0;
try {
    const ws = await connect(); await new Promise(r => { ws.onopen = r; });
    let id = 0; const waits = {}, errors = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waits[m.id]) { waits[m.id](m); delete waits[m.id]; } else if (m.method === "Runtime.exceptionThrown") errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description || "").join(" ").slice(0, 200)); };
    const send = (method, params = {}) => new Promise(r => { waits[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const run = async (f, ...a) => { const r = await send("Runtime.evaluate", { expression: typeof f === "string" ? f : `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception || {}).description || "the page threw"); return r.result.result.value; };
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Network.setBypassServiceWorker", { bypass: true }); await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" }); await send("Emulation.setLocaleOverride", { locale: "en-GB" });
    fs.mkdirSync(out, { recursive: true });
    let script = null;
    for (const name of names) {
        const s = { width: 1280, height: 860, most: 1240, under: 24, scale: 2, wait: 2500, ...SHOTS[name] }, began = Date.now();
        moment = s.evening ? "evening" : "day"; house.again(); house.held.length = house.unknown.length = errors.length = 0;
        const size = height => send("Emulation.setDeviceMetricsOverride", { width: s.width, height, deviceScaleFactor: s.scale, mobile: !!s.phone });
        await send("Page.navigate", { url: "about:blank" }); await size(s.height); await send("Emulation.setTouchEmulationEnabled", { enabled: !!s.phone, maxTouchPoints: 5 });
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: s.dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
        if (script) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: script });
        script = (await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${before})(${NOW[moment]}, ${JSON.stringify(KEY)}, ${JSON.stringify(CAMERAS)}, ${JSON.stringify(s.look || "")});` })).result.identifier;
        await send("Page.navigate", { url: `http://${HOST}/public/dashboards/${s.page}` });
        await sleep(s.wait);
        for (let i = 0; i < 24 && await run(() => !!document.querySelector("main .d-skel:not([hidden])") || document.readyState !== "complete"); i++) await sleep(250);
        if (s.act) { await run(s.act); await sleep(s.after || 900); }
        const height = s.exact || await run(cardsEnd, s.most, s.last || "", s.under); await size(height); await sleep(s.settle || 900);
        if (s.then) { await run(s.then); await sleep(400); }
        if (words) console.log(await run(() => (document.querySelector("dialog[open]") || document.querySelector("main") || document.body).innerText.replace(/\n+/g, " | ")));
        const wide = await run(() => document.documentElement.scrollWidth - innerWidth), raw = Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"), png = smaller(raw, 380 * 1024);
        const faults = [...errors, ...house.unknown.map(u => "not answered: " + u), ...house.held.map(h => "held back: " + h[0]), ...(wide > 0 ? [`${wide} px too wide`] : []), ...(png.length > 409600 ? ["over 400 KB"] : []), ...(/undefined|NaN|\[object/.test(await run("document.body.innerText")) ? ["undefined or NaN in its words"] : [])];
        fs.writeFileSync(path.join(out, name + ".png"), png); bad += faults.length ? 1 : 0;
        console.log(`${name.padEnd(18)} ${s.width}x${height} at ${s.scale}  ${Math.round(png.length / 1024)} KB  ${stamp(NOW[moment]).slice(11, 16)}  ${Date.now() - began} ms`); [...new Set(faults)].forEach(f => console.log("    " + f));
    }
} catch (e) { console.error(e); bad = -1; }
await end(bad < 0 ? 1 : 0);
