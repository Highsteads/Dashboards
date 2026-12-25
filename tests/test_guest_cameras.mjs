// Filename:    test_guest_cameras.mjs
// Description: A guest's device sees the cameras. It holds no key, so it was
//              told no address of a picture, and with no picture to time the
//              speed test opened no live video either: eight black boxes. The
//              shared helper now asks the plugin's own port, and Home, the
//              rooms and Cameras all go by the shared helper.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_guest_cameras.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

const LIST = { ok: true, cameras: ["cam-1", "cam-2"], imagePattern: "/guest/still/{host}?w=full", thumbPattern: "/guest/still/{host}?w=thumb" };
function load(config, hostname, answer) {
    const asked = [], timers = [];
    const win = { setTimeout, clearTimeout, setInterval: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearInterval() {}, Date, Math, JSON, Promise, URLSearchParams,
                  AbortController, performance, INDIGO_CONFIG: config, location: { protocol: "http:", hostname, origin: "http://" + hostname + ":8176", port: "8176" },
                  RTCPeerConnection: function () {}, fetch: async (url, o = {}) => { asked.push({ url, headers: o.headers || {}, method: o.method || "GET" }); return answer(url, o); } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    return { win, U: win.DashUI, asked };
}
const yes = async () => ({ ok: true, status: 200, json: async () => LIST });

console.log("\na guest's device asks the plugin's own port");
{
    const { U, asked } = load({ apiKey: "", guestToken: "guest mark" }, "192.0.2.5", yes);
    // 192.0.2.x is a made-up public address, which reads as the reflector.
    checkEq("not through the reflector, which does not carry that port", await U.cameraStills(), null);
    checkEq("and nothing is asked there", asked.length, 0);
}
{
    const { U, asked } = load({ apiKey: "", guestToken: "guest mark" }, "10.0.0.5", yes);
    const [a, b] = await Promise.all([U.cameraStills(), U.cameraStills()]);
    check("one ask, shared", asked.length === 1 && a === b);
    checkEq("of the guest's road, with the guest's mark", [asked[0].url, asked[0].headers["X-Guest-Token"], asked[0].method],
            ["http://10.0.0.5:8177/guest/cameraStills", "guest mark", "GET"]);
    checkEq("a small picture", U.stillUrl(a.thumbPattern, "cam-1"), "http://10.0.0.5:8177/guest/still/cam-1?w=thumb&token=guest%20mark");
    checkEq("a full one", U.stillUrl(a.imagePattern, "cam-2"), "http://10.0.0.5:8177/guest/still/cam-2?w=full&token=guest%20mark");
    check("the folder's name is nowhere in it", !JSON.stringify(a).includes("stills-"));
}
{
    let status = 401;
    const { U, asked } = load({ apiKey: "", guestToken: "old" }, "10.0.0.5", async () => ({ ok: status === 200, status, json: async () => (status === 200 ? LIST : { ok: false }) }));
    checkEq("an old mark gives no picture", await U.cameraStills(), null);
    status = 200;
    check("and is asked again next time", !!(await U.cameraStills()) && asked.length === 2);
}

console.log("\nit has a speed to go by, and no need to say what it is watching");
{
    const { win, U, asked } = load({ apiKey: "", guestToken: "g" }, "10.0.0.5", async url => (/cameraStills$/.test(url) ? yes()
        : { ok: true, status: 200, headers: { get: () => null }, blob: async () => ({ size: 100000 }), arrayBuffer: async () => new ArrayBuffer(100000), text: async () => "{}", json: async () => ({}) }));
    vm.runInContext(read("dashboards-webrtc.js"), win);
    const got = await win.DashRTC.measure({ hosts: ["cam-1", "cam-2"], force: true });
    check("the speed test has pictures to time", got && got.mbps > 0, JSON.stringify(got));
    check("it asked for them on the guest's road", asked.some(a => a.url.startsWith("http://10.0.0.5:8177/guest/still/cam-1?w=full&token=g&")), asked.map(a => a.url).join(" "));
    asked.length = 0;
    U.noteStillWanted("cam-1");
    await new Promise(r => setTimeout(r, 900));
    checkEq("no word goes to the plugin about who is watching: the port sees that", asked.length, 0);
}
{
    const { U, asked } = load({ apiKey: "k", guestToken: "g" }, "10.0.0.5", async () => ({ ok: true, status: 200, json: async () => ({ ok: true, imagePattern: "stills-x/cam-{host}.jpg" }) }));
    await U.cameraStills();
    check("a device with the key asks as it always did", /\/message\/.*\/cameraStills\/$/.test(asked[0].url) && asked[0].method === "POST");
}

console.log("\nHome, the rooms and Cameras go by the shared helper");
for (const f of ["index.html", "room.html", "cameras.html"])
    check(f, /DashUI\.cameraStills\(\)/.test(read(f)) && /DashUI\.stillUrl\(/.test(read(f)) && !/:8177\/guest\/still/.test(read(f)));
done();
