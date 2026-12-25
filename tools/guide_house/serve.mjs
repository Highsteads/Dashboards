// Filename:    tools/guide_house/serve.mjs
// Description: The dashboards' own pages, as they stand in the bundle, with
//              the made-up house behind them (replies.mjs). It listens on this
//              Mac alone, asks nothing of any other machine, and refuses every
//              request that would switch, save or send something: those are
//              kept in `held`, and a question it does not know in `unknown`.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMMANDS } from "./replies.mjs";
import { CAMERAS, ROOMS, cameraConfig, config } from "./house.mjs";
import { map, view } from "./drawings.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../Dashboards.indigoPlugin/Contents/Resources/static/pages");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8" };
const VERSION = fs.readFileSync(path.join(PAGES, "../../../Info.plist"), "utf8").match(/<key>PluginVersion<\/key>\s*<string>([^<]+)/)[1];
export const KEY = "made-up-key";

const configJs = now => `window.INDIGO_CONFIG = ${JSON.stringify({ ...config(now), apiKey: KEY })};
window.INDIGO_CONFIG_SOURCE = "server"; window.CAMERA_CONFIG = ${JSON.stringify(cameraConfig())};
window.DASHBOARDS_BUILD = "${VERSION}"; window.DASHBOARDS_CAMS = "guide"; window.DASHBOARDS_KEPT = "guide";`;

/* serve(() => the world there is now) gives { port, held, unknown, again, close };
   again() puts the made-up clock back to the moment's own time. */
export async function serve(world) {
    const held = [], unknown = [], began = new Map();                  // the made-up clock goes on from when a moment was first asked for
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, "http://made-up"), name = decodeURIComponent(url.pathname), w = world(), now = w.now + (began.get(w) ? Date.now() - began.get(w) : (began.set(w, Date.now()), 0)), at = new Date(now).toUTCString();
        if (process.env.GUIDE_LOG) console.error(req.method, req.url);
        const send = (status, type, body, more) => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", Date: at, ...more }); res.end(body); };
        const json = (body, status = 200) => send(status, "application/json", JSON.stringify(body)), no = () => { unknown.push(req.method + " " + req.url.replace(/([?&](?:t|bw)=)[^&]*/g, "$1")); json({ ok: false, error: "not in the made-up house" }, 404); };
        try {
            if (req.method === "OPTIONS") return send(204, "text/plain", "");
            let text = ""; for await (const part of req) text += part;
            const body = (() => { try { return JSON.parse(text || "{}"); } catch { return {}; } })();
            const message = name.match(/^\/message\/[\w.]+\/(\w+)\/?$/);
            if (name.startsWith("/v2/api/command") || (message && COMMANDS.has(message[1]))) { held.push([message ? message[1] : "command", body]); return json({ ok: false, error: "The made-up house does as nobody tells it." }, 403); }
            if (message) { const reply = w.answer(message[1], body); return reply === undefined ? no() : json(reply); }
            if (name === "/v2/api/indigo.devices") return json(w.list);
            const device = name.match(/^\/v2\/api\/indigo\.devices\/(\d+)$/);
            if (device) return w.by[device[1]] ? json(w.by[device[1]]) : no();
            if (name === "/v2/api/indigo.variables") return json(w.answer("automationLists").variables);
            const still = name.match(/stills-guide\/cam-([\d.]+?)(-thumb)?\.jpg$/), camera = still && CAMERAS.find(c => c.host === still[1]);
            if (camera) return send(200, TYPES[".svg"], view(camera.key, { evening: w.evening }), { "Last-Modified": new Date(now - 1000).toUTCString() });
            const live = name.match(/^\/webrtc\/([\d.]+)$/);
            if (live) return send(200, "application/sdp", live[1]);
            const trip = name.match(/^\/trip\/(big|phone|small)\/(near|far|round)\/\d+$/);
            if (trip) return send(200, TYPES[".svg"], map(trip[1], trip[2]));
            if (name === "/favicon.ico") return send(204, "image/png", "");
            if (!name.startsWith("/public/dashboards/")) return no();
            const file = name.slice("/public/dashboards/".length) || "index.html", made = { "config.js": () => send(200, TYPES[".js"], configJs(w.now)), "rooms.json": () => json(ROOMS), "weather.json": () => json(w.weather), "streams.json": () => json(w.streams(now)), "changed.stamp": () => json({ ts: now / 1000, boot: 1, state: "running", build: VERSION, cams: "guide", kept: "guide", rooms: "guide" }) }[file];
            if (made) return made();
            const full = path.join(PAGES, file);
            if (!full.startsWith(PAGES) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return no();
            send(200, TYPES[path.extname(full)] || "application/octet-stream", fs.readFileSync(full));
        } catch (e) { unknown.push(req.url + ": " + (e && e.stack || e)); if (!res.headersSent) json({ ok: false, error: "the tool failed" }, 500); }
    });
    await new Promise(r => server.listen(0, "127.0.0.1", r));
    return { port: server.address().port, held, unknown, again: () => began.clear(), close: () => new Promise(r => { server.closeAllConnections(); server.close(r); }) };
}
