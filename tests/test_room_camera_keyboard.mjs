// Filename:    test_room_camera_keyboard.mjs
// Description: A camera on a room's page works from the keyboard (3.46.0). It
//              was a clickable <div> with no role, no tabindex and no key
//              handler, so Tab went straight past it and a screen reader
//              announced nothing. 3.110.0: it is a link to the Cameras page at
//              that camera, as on Home, so Tab, Return and a screen reader have
//              it with nothing added, and it can be opened in a window of its own.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_room_camera_keyboard.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");

const p = await openRoom({ cameras: [{ host: "192.0.2.7", name: 'Hall "Cam"' }, { host: "cam two&3", name: "Porch" }] }, []);
const cams = p.all("#content a.d-cam");
checkEq("every camera is a link", cams.length, 2);
checkEq("to the Cameras page, at that camera", cams[0].getAttribute("href"), "cameras.html?focus=192.0.2.7");
checkEq("an address with other letters in it is written so that it arrives whole", new URLSearchParams(cams[1].getAttribute("href").split("?")[1]).get("focus"), "cam two&3");
checkEq("it has a name, whatever is in it", cams[0].getAttribute("aria-label"), 'Open Hall "Cam" on the Cameras page');
check("nothing takes it out of Tab's way, and it has no role that would say it is something else",
      cams.every(c => c.getAttribute("tabindex") === null && c.getAttribute("role") === null));
check("and there is nothing to press inside it", cams.every(c => !c.querySelector("button, a, input")));

const css = ["dashboards-theme.css", "dashboards-blocks.css", "dashboards-chrome.css"].map(f => fs.readFileSync(path.join(PAGES, f), "utf8")).join("\n");
check("a ring shows which one the keyboard is on", /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/.test(css));
check("and the page does not take it off", !/outline:\s*(none|0)\b/.test(fs.readFileSync(path.join(PAGES, "room.html"), "utf8")));

done();
