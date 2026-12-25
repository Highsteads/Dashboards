// Filename:    test_camera_frame_age.mjs
// Description: Contract test for the per-tile frame-age readout and the
//              honest Updated clock.
//
//              WHY THIS EXISTS
//              Every latency conversation about the cameras page ran on
//              guesses: the page-wide "Updated" clock was stamped by ANY
//              tile's load (including synthetic ones), and nothing reported
//              the age of the frame being looked at. The readout closes
//              that. Design note: the skew-free source (server Date header −
//              Last-Modified) is IMPOSSIBLE here — measured 30-Jul-2026, IWS
//              sends no Date header on static responses — so age is client
//              clock vs Last-Modified, with a rolling-minimum age-at-receipt
//              as the clock-skew tell (a frame cannot arrive before it was
//              written). These tests pin the formula, the 304 rule, the tell,
//              and exactly who may stamp the Updated clock.
// Author:      CliveS & Claude Fable 5
// Date:        30-07-2026
// Version:     1.0
//
// Run: node tests/test_camera_frame_age.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                      "Resources", "static", "pages", "cameras.html");
const src = fs.readFileSync(SRC, "utf8");

// Strip comments so a rule can never be satisfied by prose that describes it.
const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

function fn(name) {
    const start = code.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`could not find function ${name} in cameras.html`);
    let depth = 0;
    for (let j = code.indexOf("{", start); j < code.length; j++) {
        if (code[j] === "{") depth++;
        else if (code[j] === "}") { depth--; if (depth === 0) return code.slice(start, j + 1); }
    }
    throw new Error(`unbalanced braces in ${name}`);
}
const countMatches = (hay, re) => (hay.match(re) || []).length;

// ── Execute the real age functions ─────────────────────────────
const ctx = { Math, Date, localStorage: { getItem: () => null } };
vm.createContext(ctx);
vm.runInContext(fn("frameAgeMs") + "\n" + fn("fmtAge") + "\n" + fn("noteAgeAtReceipt")
                + "\nlet _minAgeAtReceipt = null;"
                + "\nglobalThis.frameAgeMs = frameAgeMs; globalThis.fmtAge = fmtAge;", ctx);

console.log("\nframeAgeMs, executed for real");
{
    const NOW = 1_800_000_000_000;
    check(ctx.frameAgeMs(null, NOW) === null, "null tile state -> null");
    check(ctx.frameAgeMs({}, NOW) === null, "no dated frame yet -> null",
          "an undated frame must show a bound, not a number");
    check(ctx.frameAgeMs({ frameModMs: NOW - 2300 }, NOW) === 2300,
          "age is now minus the frame's own Last-Modified");
    check(ctx.frameAgeMs({ frameModMs: NOW + 900 }, NOW) === 0,
          "clock skew cannot show a negative age",
          "sub-second NTP disagreement is real; a negative age readout is not");
    check(ctx.fmtAge(2340) === "2.3s" && ctx.fmtAge(-50) === "0.0s",
          "fmtAge renders tenths and clamps below zero");
}

console.log("\nthe 304 rule: nothing new means the picture keeps aging");
{
    const still = fn("startStill");
    const s304 = still.indexOf("status === 304");
    // 3.73.12: the date is adopted with the frame, once it is on screen.
    const promote = still.indexOf("st.frameModMs = modMs");
    check(s304 >= 0 && promote > s304,
          "frameModMs is only promoted in the delivered-frame path, after the 304 return");
    const dateSites = countMatches(code, /st\.frameModMs\s*=(?!=)/g);
    check(dateSites === 1,
          "exactly one place may date a frame",
          `found ${dateSites} — a 304 or error re-dating the on-screen frame lies about freshness`);
    check(/if \(modMs != null && !isNaN\(modMs\)\) st\.frameModMs = modMs;/.test(still),
          "an unparseable Last-Modified never becomes a date");
}

console.log("\nthe skew tell");
{
    check(/if \(modMs != null && !isNaN\(modMs\)\) noteAgeAtReceipt\(st\.lastFrameAt - modMs\);/.test(fn("startStill")),
          "every delivered frame feeds the rolling minimum");
    check(/Math\.min\(_minAgeAtReceipt,/.test(fn("noteAgeAtReceipt")),
          "the tell is a MINIMUM, not a latest",
          "the minimum is what bounds the skew; the latest is just one sample");
    const ages = fn("tickAges");
    check(/_minAgeAtReceipt\s*<\s*-1500/.test(ages),
          "the clock? flag asserts the comparison, not just the variable name");
}

console.log("\nwho may stamp the Updated clock");
{
    // Exactly two stampers, each a REAL frame arriving: the still blob path
    // and the webrtc first-frame callback. (A third, the MJPEG <img> onload,
    // went with MJPEG in v3.36.0.) Count the call sites — a "appears somewhere"
    // assert survives a stripped site.
    const sites = countMatches(code, /(?<!function )markRefreshed\(\)/g);
    check(sites === 2, "exactly two markRefreshed call sites",
          `found ${sites}`);
    const still = fn("startStill");
    check(/markRefreshed\(\)/.test(still),
          "one is the still blob path");
    const loadHandler = code.slice(code.indexOf("onFrameLoad = () => {"),
                                   code.indexOf("onFrameError = () => {"));
    check(!/markRefreshed/.test(loadHandler),
          "the <img> onload never stamps",
          "it fires for objectURL swaps of frames the blob path already stamped");
    const rtc = fn("startWebrtc");
    const ffStart = rtc.indexOf("const firstFrame");
    check(ffStart >= 0 && rtc.indexOf("markRefreshed()", ffStart) > ffStart,
          "the other is the webrtc FIRST-FRAME callback, nowhere earlier",
          `startWebrtc must not stamp before a frame renders`);
    check(rtc.indexOf("markRefreshed()") >= ffStart,
          "…and startWebrtc has no stamp outside that callback");
    check(!/markRefreshed/.test(fn("startLive")),
          "starting a stream is not a frame — startLive no longer stamps");
}

console.log("\nrendering");
{
    check(/<span class="age"><\/span>/.test(src),
          "the tile template carries the age chip");
    check(/ageEl\s*=\s*wrap\.querySelector\(["']\.age["']\)/.test(code),
          "and buildGrid wires it to tile state");
    const ages = fn("tickAges");
    check(!/host\s*!==\s*focusedHost/.test(ages), "every tile shows freshness without debug");
    check(/st\.lastChangeAt/.test(ages) && /Video stopped/.test(ages), "live freshness follows visible frame progress");
    check(/pictureWords\(now - st\.lastFrameAt, st\.lastFrameAt, true\)/.test(ages) && !/Received /.test(ages), "undated pictures say when received, not an invented capture age");
    check(/tickRefreshStatus\(\);\s*tickAges\(\);/.test(code),
          "the age ticker runs on the same 1 s beat as the clock");
    check(/dash_cam_debug/.test(code) && /policyLine\.addEventListener\(["']click["']/.test(code),
          "tapping the footer policy line toggles the debug view");
}

console.log("\na live pool tile that fails joins the retry ladder");
{
    const fb = fn("webrtcFallback");
    check(/LIVE_POOL_SIZE\s*>\s*0\s*&&\s*mayHoldLive\(host\)/.test(fb) && /degradeToStill\(host,/.test(fb),
          "a pool tile falls back through degradeToStill",
          "a bare startStill left autoDegraded unset and the tile was never retried");
    check(/live:\s*"live"|webrtc:\s*"live"/.test(fn("setMode")), "and it is still called live");
}

done();
