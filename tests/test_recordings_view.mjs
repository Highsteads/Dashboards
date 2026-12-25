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
const page = fs.readFileSync(path.join(PAGES, "recordings.html"), "utf8");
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
check(/midnight to 1am(?! an hour)/.test(text) && !/an hour/.test(text), "an hour is how long they all are, and is not said: " + text);
check(/3am to 3:20am 20 minutes/.test(strip(R.listHtml({ clips: [{ id: 5, start: at("2026-12-14T03:00:00Z"), stop: at("2026-12-14T03:20:00Z"), src: "/x" }] }))), "a shorter one says so");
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
// 3.96.0: an alert's link carries the second
check(R.timeOnDay("2026-12-14", "17:15:31") === at("2026-12-14T17:15:31Z"), "a time with seconds, from an alert's link");
check(Number.isNaN(R.timeOnDay("2026-12-14", "17:15:60")), "refuses a 60th second");
// ?at= settles the hour the clocks go back twice (25 Oct 2026: 01:30 BST, then 01:30 GMT)
{
    const firstHalf = at("2026-10-25T00:30:00Z"), secondHalf = at("2026-10-25T01:30:00Z");
    check(R.momentOnDay(String(firstHalf), "2026-10-25") === firstHalf, "an alert's exact moment in the first 1:30am");
    check(R.momentOnDay(String(secondHalf), "2026-10-25") === secondHalf, "and in the second");
    check(R.timeOnDay("2026-10-25", "01:30:00") === secondHalf, "(the clock time alone can only name one of them)");
    check(Number.isNaN(R.momentOnDay(String(at("2026-10-26T00:30:00Z")), "2026-10-25")), "a moment on another day is ignored");
    for (const bad of ["", null, "abc", "1.5e9", "-5", "17:15"]) {
        check(Number.isNaN(R.momentOnDay(bad, "2026-10-25")), "refuses ?at=" + JSON.stringify(bad));
    }
}

// ── caption and failure ──────────────────────────────────────────────────
check(R.caption("Drive", "2026-12-14", "2026-12-14", day.clips[1]) === "Drive, today, 1am to 2am", "caption today");
check(R.caption("Drive", "2026-12-12", "2026-12-14", day.clips[2]) === "Drive, Saturday 12 December, 2:30am to now",
      "caption another day");
check(R.failure({ status: 400, body: { error: "That camera has no recordings on the Synology." } })
      === "That camera has no recordings on the Synology.", "the plugin's own words win");
check(/older than this page/.test(R.failure({ status: 404 })), "an old plugin");
check(/not signed in/.test(R.failure({ status: 401 })), "no key");

// ── what the camera saw (3.94.0) ─────────────────────────────────────────
{
    const d0 = at("2026-12-14T00:00:00Z");
    const seen = {
        clips: [
            { id: 1, start: d0 + 3600, stop: d0 + 7200, recording: false, src: "/recording/1?t=a" },
            { id: 2, start: d0 + 7200, stop: d0 + 7300, recording: true, src: "/recording/2?t=b" }
        ],
        detections: [
            { at: d0 + 3700, kind: "person" }, { at: d0 + 3760, kind: "vehicle" },
            { at: d0 + 3790, kind: "person" }, { at: d0 + 3900, kind: "person" },   // 110 s after the last: same visit
            { at: d0 + 4100, kind: "person" },                                      // 200 s: a new one
            { at: d0 + 7202, kind: "doorbell" },                                    // 2 s into the running clip
            { at: d0 + 600, kind: "person" },                                       // before anything was recorded
            { at: d0 + 5000, kind: "smoke" }                                        // a kind the page does not know
        ]
    };
    const g = R.groupDetections(seen.detections);
    check(g.length === 5, "repeats of one kind close together are one visit; an unknown kind is left out");
    const visit = g.find(x => x.at === d0 + 3700);
    check(visit && visit.count === 3 && visit.last === d0 + 3900, "a vehicle in between does not split the visit");
    check(R.againWords(visit) === "three times in 4 minutes" &&
          R.againWords({ at: 0, last: 40, count: 2 }) === "twice in a minute", "repeats said in words");
    check(R.clipSummary(seen.clips[0], g) === "somebody twice and a vehicle", "a clip says what it holds, by visits");
    check(R.clipSummary(seen.clips[1], g, d0 + 7400) === "the doorbell", "the running clip counts up to now");
    check(R.clipSummary({ start: d0 + 3800, stop: d0 + 3850 }, g) === "somebody",
          "a visit running across the start of a clip counts in it");
    check(R.clipSummary({ start: d0, stop: d0 + 10, recording: false }, g) === "", "and nothing when nothing");
    const hit = R.detectionStart(seen.clips, d0 + 3700, d0 + 7400);
    check(hit && hit.clip.id === 1 && hit.offset === 95, "a sighting plays from five seconds before it");
    const edge = R.detectionStart(seen.clips, d0 + 7202, d0 + 7400);
    check(edge && edge.clip.id === 2 && edge.offset === 0,
          "two seconds into a recording: from its start, not the end of the one before");
    check(R.detectionStart(seen.clips, d0 + 600, d0 + 7400) === null, "nothing recorded, nothing to play");
    const html = R.seenHtml(seen, "all", d0 + 7400), text = strip(html);
    check(text.indexOf("Doorbell pressed") < text.indexOf("Somebody"), "newest first");
    check(/1:01am Somebody, three times in 4 minutes/.test(text), "time, kind and repeats");
    check(/data-at="\d+" disabled>[\s\S]*not recorded/.test(html) && (html.match(/disabled/g) || []).length === 1,
          "only the one with no recording is greyed, and says so");
    check(!/smoke/.test(html), "an unknown kind is not shown");
    check(strip(R.seenHtml(seen, "vehicle", d0 + 7400)) === "1:02am Vehicle", "the filter shows one kind");
    check(strip(R.seenHtml({ clips: [], detections: [] }, "all")) === "No people or vehicles were seen that day.",
          "an empty day says so");
    check(/not kept from that far back\. The oldest are from/.test(strip(R.seenHtml(
          { clips: [], detections: [], dayStart: d0, dayEnd: d0 + 86400, detectionsFrom: d0 + 90000 }, "all"))),
          "a day older than the history is not called a quiet day");
    check(/^Sightings that day are kept only from 3am\. No people/.test(strip(R.seenHtml(
          { clips: [], detections: [], dayStart: d0, dayEnd: d0 + 86400, detectionsFrom: d0 + 10800 }, "all"))),
          "a day the history starts part-way through says from when");
    check(!/kept only/.test(R.seenHtml({ clips: [], detections: [], dayStart: d0, dayEnd: d0 + 86400,
          detectionsFrom: d0 - 5 }, "all")), "nothing said when the history covers the day");
    check(strip(R.seenHtml({ clips: [], detections: [{ at: d0, kind: "person" }] }, "vehicle")) === "No vehicles seen that day.",
          "an empty filter says so");
    check(R.seenHtml({ clips: [] }, "all") === "", "no detections at all: nothing, the card stays hidden");
    check(R.seenCount(seen) === "5 seen" && R.seenCount({ detections: [{ at: 1, kind: "person" }] }) === "1 seen",
          "the corner counts visits");
    check(R.seenCount(seen, "vehicle") === "1 seen" && R.seenCount(seen, "all") === "5 seen", "and follows the filter");
    check(/data-kind="all"[^>]*aria-pressed="true"/.test(R.filterHtml(seen, "all")) &&
          /data-kind="doorbell"/.test(R.filterHtml(seen, "all")), "a filter chip for each kind seen");
    check(R.filterHtml({ detections: [{ at: 1, kind: "person" }] }, "all") === "", "no filter for a single kind");
    const listed = strip(R.listHtml(seen, null, d0 + 7400));
    check(/1am to 2am Somebody twice and a vehicle(?! an hour)/.test(listed), "the recordings list carries the summary");
}
check(/seen-row[\s\S]{0,600}RV\.detectionStart\(day\.clips, Number\(b\.dataset\.at\)/.test(page),
      "a tap on a sighting plays from it");
check(/id="seen-card" hidden/.test(page) &&
      /\$\("seen-card"\)\.hidden = !list;/.test(page), "the card shows only when there is something in it to say");
check(/if \(!opts\.quiet\) \{[\s\S]{0,80}day = null; seenKind = "all"/.test(page), "another camera or day starts on All");
check(/RV\.seenCount\(day, seenKind\)/.test(page), "the corner follows the filter");
// The list scrolls with the page since the new look (it had a box of its own):
// put() is run in test_look_recordings.mjs, and a row's name is all its data.
check(/const nameOf = b => JSON\.stringify\(Object\.assign\(\{\}, b\.dataset\)\)/.test(page) &&
      /put\("seen", list\)/.test(page), "a refresh keeps the row the reader was on, camera and all");

// ── every camera's day (3.95.0) ──────────────────────────────────────────
{
    const d0 = at("2026-12-14T00:00:00Z");
    const all = { all: true, dayStart: d0, dayEnd: d0 + 86400, detections: [
        { at: d0 + 3600, kind: "person", host: "192.0.2.1" },
        { at: d0 + 3630, kind: "person", host: "192.0.2.2" },   // another camera, 30 s later: its own line
        { at: d0 + 3660, kind: "person", host: "192.0.2.1" },   // the first camera again: the same visit
        { at: d0 + 7200, kind: "vehicle", host: "192.0.2.9" }    // a camera the page has no name for
    ] };
    const names = { "192.0.2.1": "Drive", "192.0.2.2": "Front <Door>" };
    const g = R.groupDetections(all.detections);
    check(g.length === 3 && g.find(x => x.host === "192.0.2.1").count === 2,
          "visits are each camera's own: two cameras at once are two lines");
    const html = R.seenHtml(all, "all", d0 + 9000, names), text = strip(html);
    check(/2am Vehicle 192\.0\.2\.9/.test(text), "a camera with no name shows its address");
    check(/1am Somebody Front &lt;Door&gt;/.test(text) && !html.includes("<Door>"),
          "each line names its camera, escaped");
    check(/1am Somebody, twice in a minute Drive/.test(text), "with its repeats");
    check(!/disabled/.test(html), "nothing greyed: a camera's recordings are asked for on a tap");
    check((html.match(/data-host="192\.0\.2\.1"/g) || []).length === 1, "each line carries its camera's address");
    // The sentence at the head says that nothing was seen, so the list under it does not: a list with no more to tell is "".
    const day = over => ({ all: true, dayStart: d0, dayEnd: d0 + 86400, detections: [], ...over }), at9 = d0 + 9 * 3600, says = (over, now = at9) => strip(R.seenHtml(day(over), "all", now, names));
    check([says({}), says({ detections: null, detectionsWhy: "unreadable" }), says({ detectionsPartial: true }), says({ detectionsFrom: d0 + 90000 })].join() === ",,,",
          "every camera, and nothing in the list: nothing is said a second time");
    check(says({ detectionsLatestFrom: d0 + 3 * 3600 }) === "Some cameras\u2019 sightings today are kept only from 3am.".replace("\u2019", "'"), "from when they are kept is one thing more, and is said alone");
    check(says({ detectionsLatestFrom: d0 + 3 * 3600 }, d0 + 200000) === "Some cameras' sightings that day are kept only from 3am.", "and of a day gone by as that day");
    const mine = over => strip(R.seenHtml({ clips: [{ id: 1, start: d0, stop: d0 + 3600 }], dayStart: d0, dayEnd: d0 + 86400, detections: [], ...over }, "all", at9));
    check(mine({}) === "", "one camera with recordings and nothing seen: the sentence has it");
    check(mine({ clips: [] }) === "No people or vehicles were seen today.", "with nothing recorded the sentence is of that, and the list says that nobody was seen");
    check(/^The sightings could not be read just now/.test(mine({ detections: null, detectionsWhy: "unreadable" })) && /^Sightings are not kept/.test(mine({ detectionsFrom: d0 + 90000 })) && /^Sightings today are kept only from 3am\. No people or vehicles were seen today\.$/.test(mine({ detectionsFrom: d0 + 3 * 3600 })),
          "one camera's sentence is of its recordings, so what is wrong with the sightings is still said");
    const one = R.seenHtml({ clips: [], detections: [{ at: d0, kind: "person" }] }, "all", d0, names);
    check(!/data-host/.test(one), "one camera's list names no camera");
}
check(/data-host="\$\{ALL\}" aria-pressed="\$\{every\(\)\}">All cameras</.test(page), "an All cameras choice first");
check(/every\(\) \? \{ all: true, date: dayYmd \}/.test(page), "which asks for every camera's day");
check(/every\(\) && !r\.detections && r\.detectionsWhy === "none" && !opts\.quiet\)[\s\S]{0,200}allWorks = false;[\s\S]{0,80}host = cameras\[0\]\.host/.test(page),
      "and goes to a camera where nothing records sightings");
check(/host = b\.dataset\.host;[\s\S]{0,160}loadDay\(\{ seenAt: Number\(b\.dataset\.at\), push: true \}\)/.test(page),
      "a tap opens that camera's day at the sighting");
check(/if \(!host \|\| host === ALL\) host = ALL;/.test(page), "the page opens on every camera's day");
check(/\$\("goto"\)\.hidden = every\(\)/.test(page),
      "Go to a time, which needs one camera, is hidden for every camera");

// ── 3.95.0 review fixes and muted playback ───────────────────────────────
{
    const d0 = at("2026-12-14T00:00:00Z");
    const base = { all: true, dayStart: d0, dayEnd: d0 + 86400, detections: [{ at: d0 + 40000, kind: "person", host: "a" }] };
    check(/^Some cameras' sightings that day are kept only from 3am\./.test(strip(R.seenHtml(
          Object.assign({}, base, { detectionsFrom: d0 - 9, detectionsLatestFrom: d0 + 10800 }), "all", d0 + 86400))),
          "every camera's day says when one camera's sightings start late");
    check(/may be missing some/.test(R.seenHtml(Object.assign({}, base, { detectionsPartial: true }), "all", d0)),
          "and when not every camera could be read in time");
    check(!/seen-from/.test(R.seenHtml(Object.assign({}, base, { detectionsFrom: d0 - 9, detectionsLatestFrom: d0 - 5 }), "all", d0)),
          "and nothing when every camera's history covers the day");
}
check(/<video id="video" controls playsinline muted /.test(page) && /video\.muted = !wantSound;/.test(page) &&
      /addEventListener\("volumechange", \(\) => \{ wantSound = !\$\("video"\)\.muted; \}\)/.test(page),
      "playback starts muted, and the sound once turned on stays on for the visit");
check(/const exact = RV\.momentOnDay\(params\.get\("at"\), dayYmd\);/.test(page) &&
      /seen = !isNaN\(exact\) \? exact : \(params\.get\("seen"\) \? RV\.timeOnDay\(dayYmd, params\.get\("seen"\)\) : NaN\);/.test(page) &&
      /return \{ at: isNaN\(at\) \? null : at, seenAt: isNaN\(seen\) \? null : seen \};/.test(page) && /await loadDay\(settle\(named\)\)/.test(page),
      "an alert's link (?at=, else ?seen=) plays from just before that moment, as a tapped sighting does");
check(/if \(!every\(\) && !swapped\) \{/.test(page) && /!every\(\) && !swapped \? RV\.timeOnDay\(dayYmd, params\.get\("time"\)\)/.test(page) &&
      /host = allWorks \? ALL : cameras\[0\]\.host;/.test(page),
      "a camera with no recordings (the doorbell) opens every camera's day, and its moment is not played on another camera");

// ── the proxy address ────────────────────────────────────────────────────
check(R.streamUrl("/recording/5?t=x", { protocol: "http:", hostname: "192.0.2.1" }, { proxyPort: 8177 })
      === "http://192.0.2.1:8177/recording/5?t=x", "the page's host, the proxy's port");
check(R.streamUrl("/recording/5?t=x", { protocol: "https:", hostname: "house.example" }, {})
      === "https://house.example:8177/recording/5?t=x", "8177 when config.js does not say");

// ── the page uses the module, the links are there ────────────────────────
check(/DashUI\.message\("recordings"/.test(page), "the page asks the plugin's recordings action");
check(/<video id="video" controls playsinline/.test(page), "the player plays inline on a phone");
check(!/SYNOLOGY_SS_PASSWORD\s*=|passwd|_sid/.test(page), "the page holds no Synology login");
const cams = fs.readFileSync(path.join(PAGES, "cameras.html"), "utf8");
check(/data-action="rec" href="recordings\.html\?camera=\$\{encodeURIComponent\(host\)\}"/.test(cams),
      "each camera links to its own recordings");
check(/RECORDINGS \?/.test(cams), "only when recordings are set up");
check(/retried !== id[\s\S]{0,200}loadDay\(\{ quiet: true \}\)[\s\S]{0,200}play\(fresh, at, true\)/.test(page),
      "a failed clip asks for fresh tickets and tries once more from where it was");
check(/DashUI\.houseDate|houseDate/.test(fs.readFileSync(path.join(PAGES, "dashboards-nav.js"), "utf8")) && !/getElementById\("ts"\)/.test(page),
      "the frame says when the list was read, on the house's clock");
check(/RV\.clipAt\(day\.clips, sec, nowSec\(\)\)/.test(page), "Go to a time passes now");
const DashNav = (await import("node:module")).createRequire(import.meta.url)(path.join(PAGES, "dashboards-nav.js"));
const listed = cfg => DashNav.pages(cfg).map(p => p.href);
check(listed({ recordings: true }).includes("recordings.html"), "the list has Recordings when they are set up");
check(!listed({}).includes("recordings.html") && !listed({ recordings: false }).includes("recordings.html"), "and leaves it out without them");

// ── review of 16-12-2026 ─────────────────────────────────────────────────
{
    const d0 = at("2026-12-14T00:00:00Z");
    // 23: a day older than the Synology keeps is not "nothing recorded"
    const gone = { clips: [], gaps: [], dayStart: d0, dayEnd: d0 + 86400, oldest: d0 + 5 * 86400 };
    check(R.beforeKept(gone) && !R.beforeKept({ clips: [], dayEnd: d0 + 86400, oldest: d0 - 9 }), "before the oldest kept");
    check(/^The Synology no longer keeps this camera&#39;s recordings from that day\. The oldest it keeps are from /.test(strip(R.listHtml(gone))),
          "the list says the recordings were deleted, not missed: " + strip(R.listHtml(gone)));
    check(/^The Synology no longer keeps Drive's recordings/.test(R.nothingWords(gone, "Drive", true)),
          "and Go to a time or an alert's link says it too");
    check(R.nothingWords({ clips: [], dayEnd: d0 + 86400, oldest: d0 - 9 }, "Drive", true) === "Nothing was recorded at that time on Drive.",
          "a kept day with nothing at that time says so as before");
    check(R.nothingWords({}, "", true) === "Nothing was recorded at that time.", "with no camera named");
    // 80: Today and Yesterday inside a sentence
    check(R.inSentence("Today") === "today" && R.inSentence("Yesterday") === "yesterday" &&
          R.inSentence("Saturday 12 December") === "Saturday 12 December", "day words inside a sentence");
    const nowish = Math.floor(Date.now() / 1000);
    const late = strip(R.seenHtml({ clips: [], detections: [], dayStart: d0, dayEnd: d0 + 86400, detectionsFrom: nowish }, "all"));
    check(/The oldest are from today\./.test(late) && !/from Today/.test(late), "'The oldest are from today.' " + late);
    // 6 and 12: a failed read is said, in one camera's view too
    check(/Not all of the camera's sightings could be read, so this list may be missing some\./.test(strip(R.seenHtml(
          { clips: [], detections: [{ at: d0, kind: "person" }], detectionsPartial: true }, "all", d0))),
          "one camera's partial list says so");
    check(/Not every camera could be read in time, so this list may be missing some\./.test(strip(R.seenHtml(
          { all: true, detections: [{ at: d0, kind: "person" }], detectionsPartial: true }, "all", d0))), "every camera's too, without a semicolon");
    check(/could not be read just now/.test(R.seenHtml({ clips: [], detections: null, detectionsWhy: "unreadable" }, "all")),
          "a sightings read that failed is said, not a hidden card");
    check(R.seenHtml({ clips: [], detections: null, detectionsWhy: "none" }, "all") === "",
          "nothing recording sightings still shows nothing");
    // 24: one camera's history starting after the day
    check(/Some cameras' sightings are not kept from that far back\./.test(strip(R.seenHtml(
          { all: true, dayStart: d0, dayEnd: d0 + 86400, detections: [], detectionsFrom: d0 - 9,
            detectionsLatestFrom: d0 + 3 * 86400 }, "all", d0))),
          "a camera whose sightings start later is not shown as a quiet one");
    // 5: an old answer stops saying "now"
    const running = { clips: [{ id: 3, start: d0, stop: d0 + 600, recording: true }], gaps: [] };
    check(/still recording/.test(R.listHtml(running, null, d0 + 700)) && /to now/.test(strip(R.listHtml(running, null, d0 + 700))),
          "a fresh list says still recording");
    const old = strip(R.listHtml(running, null, d0 + 700, true));
    check(!/still recording|to now/.test(old) && /midnight to 12:10am recording when last heard/.test(old),
          "an old list does not: " + old);
    // 26: the reflector cannot carry a recording
    check(/play only at home or over Tailscale/.test(R.blockedHere("reflector")) &&
          R.blockedHere("home") === "" && R.blockedHere("vpn") === "", "the reflector is named, home and Tailscale play");
}
check(/const blocked = RV\.blockedHere\(window\.DashUI && DashUI\.linkClass \? DashUI\.linkClass\(\) : "home"\);[\s\S]{0,160}\$\("perr"\)\.textContent = blocked;[\s\S]{0,40}return;/.test(page),
      "over the reflector a tap says why instead of loading the video");
// 4: past midnight the page follows today
check(/if \(followToday && dayYmd !== t\) \{ dayYmd = t; loadDay\(\); return; \}/.test(page) &&
      /if \(!opts\.quiet\) \{\s*followToday = dayYmd === today\(\);/.test(page),
      "a page showing today moves to the new day at midnight");
check(/setInterval\(\(\) => \{\s*if \(document\.hidden \|\| !started\) return;[\s\S]{0,200}drawDay\(\);\s*sayAnswer\(\);\s*if \(!RV\.dueAgain\(lastAsked, Date\.now\(\), cadenceMs\(\)\)\) return;\s*loadDay\(\{ quiet: !!day \}\);/.test(page),
      "and every day shown is looked at again when due (today each minute), its heading redrawn");
// 5: liveness and a retried start
check(/class="d-phone h-live" data-live><span data-dn-live>/.test(page) &&
      /DashUI\.liveness\(\{ staleAfterMs: staleMs \}\)/.test(page) &&
      /function noteAnswer\(r\)[\s\S]{0,200}live\.mark\(\)/.test(page), "the line at the foot of the list of pages turns amber when the list is old");
check(/if \(opts\.quiet && day\) \{ drawList\(\); sayAnswer\(\); return; \}/.test(page), "a failed refresh redraws, so an old list stops saying now");
check(/function failedStart\(e\)[\s\S]{0,200}setTimeout\(\(\) => start\(\), RETRY_MS\)/.test(page) &&
      (page.match(/failedStart\(/g) || []).length >= 3, "a failed first question is asked again");
// 1: waiting for the Synology
check(/DashUI\.message\("recordings", body, \{ pendingMs: 45000, onWait: onWait \}\)/.test(page) &&
      /It can take up to 45 seconds/.test(fs.readFileSync(path.join(PAGES, "recordings-view.js"), "utf8")), "the page waits for a slow Synology and says so");
// 78: the house's clock
check(!/Date\.now\(\) \/ 1000/.test(page) && /skewMs = r\.now \* 1000 - Date\.now\(\)/.test(page),
      "every 'now' on the page is the plugin's, not the phone's");

done();
