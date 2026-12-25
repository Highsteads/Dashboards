// Filename:    tools/real_house/shoot.mjs
// Description: Takes the guide's pictures of the real house, from the live server.
//                node tools/real_house/shoot.mjs --host 192.168.1.10 --out docs/screenshots [name ...]
//              With no name, all of them. The browser reaches the server only
//              through proxy.py, which refuses whatever would switch or save
//              and hides network addresses first. See README.md beside this.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { smaller } from "../guide_house/png.mjs";
import { SHOTS } from "./shots.mjs";

const args = process.argv.slice(2), take = n => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1]; };
const out = path.resolve(take("--out") || "docs/screenshots"), server = take("--host");
if (!server) { console.error("--host is needed"); process.exit(2); }
const names = args.length ? args : Object.keys(SHOTS), wrong = names.filter(n => !SHOTS[n]);
if (wrong.length) { console.error("no such picture: " + wrong.join(", ")); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms)), said = [];
const proxy = spawn("python3", [path.join(path.dirname(fileURLToPath(import.meta.url)), "proxy.py"), "--host", server], { stdio: ["pipe", "pipe", "inherit"] });
const ports = await new Promise((done, fail) => {
    let text = "";
    proxy.once("exit", () => fail(new Error("the proxy ended")));
    proxy.stdout.on("data", d => { text += d; const lines = text.split("\n"); text = lines.pop(); for (const l of lines) l.startsWith("PORTS ") ? done(JSON.parse(l.slice(6))) : said.push(l); });
});
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", HOST = "indigo.local:8176";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "real-"));
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--mute-audio", "--use-mock-keychain", "--password-store=basic", "--autoplay-policy=no-user-gesture-required", "--force-color-profile=srgb",
    "--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWarn", `--host-resolver-rules=MAP indigo.local:8176 127.0.0.1:${ports[0]}, MAP indigo.local:8177 127.0.0.1:${ports[1]}`, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
let ended = false;
async function end(code) { if (ended) return; ended = true; const gone = new Promise(r => chrome.once("exit", r)); chrome.kill("SIGTERM"); await Promise.race([gone, sleep(3000)]); if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill("SIGKILL"); proxy.kill(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); }
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => end(130));

async function connect() {
    for (let i = 0; i < 100; i++) { try { const port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0], page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === "page"); if (page) return new WebSocket(page.webSocketDebuggerUrl); } catch { /* not up yet */ } await sleep(150); }
    throw new Error("Chrome did not start");
}
/* The key is asked for here and kept in this Chrome's own passing profile: it is never printed or drawn. */
const KEY = (await (await fetch(`http://127.0.0.1:${ports[1]}/bootstrap`)).json()).apiKey;
function before(key, look) {
    try {
        if (localStorage.getItem("indigo_config")) return;
        localStorage.setItem("indigo_config", JSON.stringify({ baseURL: location.origin, apiKey: key }));
        localStorage.setItem("dash_device", JSON.stringify({ name: "" }));
        if (look) localStorage.setItem("dashboards_look", look);
    } catch { /* about:blank keeps nothing */ }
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
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waits[m.id]) { waits[m.id](m); delete waits[m.id]; } else if (m.method === "Runtime.exceptionThrown") errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); };
    const send = (method, params = {}) => new Promise(r => { waits[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const run = async (f, ...a) => { const r = await send("Runtime.evaluate", { expression: typeof f === "string" ? f : `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception || {}).description || "the page threw"); return r.result.result.value; };
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Network.setBypassServiceWorker", { bypass: true });
    await send("Emulation.setTimezoneOverride", { timezoneId: "Europe/London" }); await send("Emulation.setLocaleOverride", { locale: "en-GB" });
    fs.mkdirSync(out, { recursive: true });
    let script = null;
    for (const name of names) {
        const s = { width: 1280, height: 860, most: 1240, under: 24, scale: 2, wait: 9000, ...SHOTS[name] };
        errors.length = said.length = 0;
        const size = height => send("Emulation.setDeviceMetricsOverride", { width: s.width, height, deviceScaleFactor: s.scale, mobile: !!s.phone });
        await send("Page.navigate", { url: "about:blank" }); await send("Storage.clearDataForOrigin", { origin: `http://${HOST}`, storageTypes: "local_storage" });
        await size(s.height); await send("Emulation.setTouchEmulationEnabled", { enabled: !!s.phone, maxTouchPoints: 5 });
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: s.dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
        if (script) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: script });
        script = (await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${before})(${JSON.stringify(KEY)}, ${JSON.stringify(s.look || "")});` })).result.identifier;
        await send("Page.navigate", { url: `http://${HOST}/public/dashboards/${s.page}` });
        await sleep(s.wait);
        for (let i = 0; i < 80 && await run(() => !!document.querySelector("main .d-skel:not([hidden])") || document.readyState !== "complete"); i++) await sleep(250);
        if (s.act) { await run(s.act); await sleep(s.after || 900); }
        const height = s.exact || await run(cardsEnd, s.most, s.last || "", s.under); await size(height); await sleep(s.settle || 1500);
        if (s.then) { await run(s.then); await sleep(600); }
        const at = await run("location.pathname.split('/').pop()"), words = await run("document.body.innerText");
        const raw = Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"), png = s.photo ? raw : smaller(raw, 380 * 1024);   // 256 colours are too few for a camera
        const faults = [...errors, ...said, ...(at !== s.page.split(/[?#]/)[0] ? ["went to " + at] : []), ...(/undefined|NaN|\[object/.test(words) ? ["undefined or NaN in its words"] : [])];
        fs.writeFileSync(path.join(out, name + ".png"), png); bad += faults.length ? 1 : 0;
        if (process.env.WORDS) fs.writeFileSync(path.join(process.env.WORDS, name + ".txt"), words);
        console.log(`${name.padEnd(18)} ${s.width}x${height}  ${Math.round(png.length / 1024)} KB`); [...new Set(faults)].forEach(f => console.log("    " + f));
    }
} catch (e) { console.error(e); bad = -1; }
await end(bad < 0 ? 1 : 0);
