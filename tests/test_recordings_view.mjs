// Filename:    test_recordings_view.mjs
// Description: Node contract test for RecordingsView (recordings-view.js), the
//              Recordings page (3.93.0): the house's clock, the day words, the
//              clip list and its gaps, Go to a time, and the proxy address. The
//              answers are in the shape the plugin's recordings action gives.
// Author:      CliveS & Claude Opus 5.5
// Date:        14-12-2026
// Version:     1.0
//
// Run: node tests/test_recordings_view.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");

function load(serverTz) {
    const ctx = { window: { INDIGO_CONFIG: serverTz ? { serverTz } : {} }, console, Date, Math, JSON, Intl };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8"), ctx);
    vm.runInContext(fs.readFileSync(path.join(PAGES, "recordings-view.js"), "utf8"), ctx);
    return ctx.window.RecordingsView;
}
const R = load("Europe/London");
const strip = html => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const at = s => Math.floor(Date.parse(s) / 1000);        // a UTC time, in epoch seconds

// ── the house's clock ────────────────────────────────────────────────────
check(R.clockAt(at("2026-12-14T13:00:54Z")) === "1pm", "13:00 in December is 1pm");
check(R.clockAt(at("2026-07-14T13:30:00Z")) === "2:30pm", "13:30 UTC in July is 2:30pm in the house");
check(R.clockSecs(at("2026-12-14T16:05:12Z")) === "4:05:12pm", "the player's time keeps its seconds");
check(R.clockAt(at("2026-12-14T00:00:00Z")) === "midnight" && R.clockAt(at("2026-12-14T12:00:00Z")) === "noon",
      "midnight and noon in words");
const Sydney = load("Australia/Sydney");
check(Sydney.clockAt(at("2026-12-14T13:00:00Z")) === "midnight", "a house in Sydney reads its own clock");

// ── days ─────────────────────────────────────────────────────────────────
check(R.dayWords("2026-12-14", "2026-12-14") === "Today", "today");
check(R.dayWords("2026-12-13", "2026-12-14") === "Yesterday", "yesterday");
check(R.dayWords("2026-12-12", "2026-12-14") === "Saturday 12 December", "a day further back by name");
check(R.shiftDay("2026-12-01", -1) === "2026-11-30" && R.shiftDay("2026-12-31", 1) === "2027-01-01",
      "moving a day crosses months and years");
check(R.shiftDay("2026-10-25", 1) === "2026-10-26", "the clock-change day is one day, not 25 hours' worth");

// ── lengths ──────────────────────────────────────────────────────────────
check(R.lengthWords(3600) === "an hour", "an hour");
check(R.lengthWords(3599) === "an hour", "an hour less a second is still an hour");
check(R.lengthWords(2700) === "45 minutes", "45 minutes");
check(R.lengthWords(7800) === "2 hours 10 minutes", "two hours ten");
check(R.lengthWords(61) === "1 minute" && R.lengthWords(10) === "under a minute", "short ones");

// ── the list ─────────────────────────────────────────────────────────────
const s = at("2026-12-14T00:00:00Z");
const day = {
    clips: [
        { id: 11, start: s + 1, stop: s + 3600, recording: false, src: "/recording/11?t=a" },
        { id: 12, start: s + 3600, stop: s + 7200, recording: false, src: "/recording/12?t=b" },
        { id: 14, start: s + 9000, stop: s + 9600, recording: true, src: "/recording/14?t=c" },
    ],
    gaps: [{ from: s + 7200, to: s + 9000 }],
};
const html = R.listHtml(day, 12);
const text = strip(html);
check(text.indexOf("2:30am to now") < text.indexOf("Nothing recorded") &&
      text.indexOf("Nothing recorded") < text.indexOf("1am to 2am"), "newest first, the gap in its place: " + text);
check(/2:30am to now still recording/.test(text), "the running recording says so");
check(/Nothing recorded from 2am to 2:30am \(30 minutes\)/.test(text), "the gap is said with its length");
check(/midnight to 1am an hour/.test(text), "a finished hour says its length");
check((html.match(/aria-current="true"/g) || []).length === 1 && /data-clip="12"[^>]*aria-current/.test(html),
      "the one playing is marked, and only it");
check(strip(R.listHtml({ clips: [], gaps: [] })) === "Nothing was recorded on this camera that day.", "an empty day");
check(!/<script/.test(R.listHtml({ clips: [{ id: "<script>", start: s, stop: s + 60, recording: false }], gaps: [] })),
      "an id is escaped");

// ── Go to a time ─────────────────────────────────────────────────────────
const t = R.timeOnDay("2026-12-14", "01:30");
check(t === s + 5400, "01:30 on a winter day");
const hit = R.clipAt(day.clips, t);
check(hit && hit.clip.id === 12 && hit.offset === 1800, "01:30 is half an hour into the 1am recording");
check(R.clipAt(day.clips, s + 8000) === null, "a time in a gap finds nothing");
check(R.clipAt(day.clips, s + 3600).clip.id === 12, "a time on the join belongs to the later one");
check(R.clipAt(day.clips, s + 9900) === null, "past the running one's last known stop, without now: nothing");
check(R.clipAt(day.clips, s + 9900, s + 10000).clip.id === 14,
      "with now, the recording still being made reaches it (the list is a minute old)");
check(R.clipAt(day.clips, s + 3000, s + 99999).clip.id === 11, "now does not stretch a finished one");
check(R.timeOnDay("2026-07-14", "14:30") === at("2026-07-14T13:30:00Z"), "a summer time lands on the right hour");
check(R.timeOnDay("2026-10-25", "03:00") === at("2026-10-25T03:00:00Z"), "after the clocks go back, on GMT");
for (const bad of ["", "24:00", "7", "12:60", "ab:cd"]) {
    check(Number.isNaN(R.timeOnDay("2026-12-14", bad)), "refuses " + JSON.stringify(bad));
}
check(Number.isNaN(R.timeOnDay("nonsense", "12:00")), "refuses a bad day");

// ── caption and failure ──────────────────────────────────────────────────
check(R.caption("Drive", "2026-12-14", "2026-12-14", day.clips[1]) === "Drive, today, 1am to 2am", "caption today");
check(R.caption("Drive", "2026-12-12", "2026-12-14", day.clips[2]) === "Drive, Saturday 12 December, 2:30am to now",
      "caption another day");
check(R.failure({ status: 400, body: { error: "That camera has no recordings on the Synology." } })
      === "That camera has no recordings on the Synology.", "the plugin's own words win");
check(/older than this page/.test(R.failure({ status: 404 })), "an old plugin");
check(/not signed in/.test(R.failure({ status: 401 })), "no key");

// ── the proxy address ────────────────────────────────────────────────────
check(R.streamUrl("/recording/5?t=x", { protocol: "http:", hostname: "192.0.2.1" }, { proxyPort: 8177 })
      === "http://192.0.2.1:8177/recording/5?t=x", "the page's host, the proxy's port");
check(R.streamUrl("/recording/5?t=x", { protocol: "https:", hostname: "house.example" }, {})
      === "https://house.example:8177/recording/5?t=x", "8177 when config.js does not say");

// ── the page uses the module, the links are there ────────────────────────
const page = fs.readFileSync(path.join(PAGES, "recordings.html"), "utf8");
check(/DashUI\.message\("recordings"/.test(page), "the page asks the plugin's recordings action");
check(/<video id="video" controls playsinline/.test(page), "the player plays inline on a phone");
check(!/SYNOLOGY_SS_PASSWORD\s*=|passwd|_sid/.test(page), "the page holds no Synology login");
const cams = fs.readFileSync(path.join(PAGES, "cameras.html"), "utf8");
check(/data-action="rec" href="recordings\.html\?camera=\$\{encodeURIComponent\(host\)\}"/.test(cams),
      "each camera links to its own recordings");
check(/RECORDINGS \?/.test(cams), "only when recordings are set up");
check(/retried !== id[\s\S]{0,200}loadDay\(\{ quiet: true \}\)[\s\S]{0,200}play\(fresh, at, true\)/.test(page),
      "a failed clip asks for fresh tickets and tries once more from where it was");
check(/function setTs\(\)[\s\S]{0,200}RV\.houseAt\(now\)/.test(page), "Updated is on the house's clock");
check(/dayYmd === today\(\) \|\| running/.test(page), "the list is looked at again past midnight while one is still recording");
check(/RV\.clipAt\(day\.clips, sec, Math\.floor\(Date\.now\(\) \/ 1000\)\)/.test(page), "Go to a time passes now");
const menu = fs.readFileSync(path.join(PAGES, "menu.html"), "utf8");
check(/\["recordings\.html", "Recordings",[^\]]*"recordings"\]/.test(menu), "the Menu tile needs recordings");
check(/need === "recordings" && cfgM\.recordings !== true/.test(menu), "and is hidden without them");

done();
