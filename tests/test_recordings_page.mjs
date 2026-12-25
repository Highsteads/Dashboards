// Filename:    test_recordings_page.mjs
// Description: The Recordings page: the sentence it opens with, one check for
//              each thing it can have to say, and the page run whole with
//              made-up cameras: what it asks the plugin for, a sighting
//              pressed and Back, an alert's link, a camera the Synology does
//              not record, midnight, a failure and what follows it, a guest,
//              and a browser with no key.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_recordings_page.mjs

import fs from "node:fs";
import vm from "node:vm";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { openPage, read } from "./lib/page.mjs";

const PAGES = new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/", import.meta.url);
const NOW = Date.UTC(2026, 11, 22, 19, 0), D0 = Date.UTC(2026, 11, 22) / 1000, H = 3600;       // a Tuesday, 7pm
const win = { INDIGO_CONFIG: { serverTz: "Europe/London" }, Math, JSON, Intl,
              Date: class extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } } };
win.window = win;
vm.createContext(win);
for (const f of ["dashboards-ui.js", "recordings-view.js"]) vm.runInContext(fs.readFileSync(new URL(f, PAGES), "utf8"), win);
const RV = win.RecordingsView;

const NAMES = { a: "Gate", b: "Yard camera", c: "Alex\u2019s Room" };
const clip = (id, from, to, more) => Object.assign({ id, start: D0 + from * H, stop: D0 + to * H, recording: false, src: "/recording/" + id + "?t=x" }, more);
const seen = (h, kind, host) => ({ at: D0 + h * H, kind, host });
const span = { dayStart: D0, dayEnd: D0 + 24 * H, detectionsFrom: D0 - 9 * H, detectionsLatestFrom: D0 - 9 * H };
const said = (over, dayOver) => {
    const a = RV.answer(Object.assign({ key: true, state: "day", every: true, name: "Gate", names: NAMES, dayYmd: "2026-12-22", todayYmd: "2026-12-22", nowSec: NOW / 1000,
        day: Object.assign({}, span, dayOver) }, over));
    return [a.title, (a.link ? a.link.text + ". " : "") + a.line, a.tone];
};
const every = (dayOver, over) => said(over, Object.assign({ all: true, detections: [] }, dayOver));
const one = (dayOver, over) => said(Object.assign({ every: false }, over), dayOver);
const THREE = [clip(1, 0, 1), clip(2, 1, 2), clip(3, 2, 3)], TWO = [seen(1, "person", "a"), seen(1.01, "person", "a"), seen(2, "vehicle", "a")];

console.log("\nevery camera's day");
checkEq("today", every({ detections: [seen(9, "person", "a"), seen(18.5, "vehicle", "b"), seen(9.01, "person", "a")] }), ["2 sightings today.", "The last was a vehicle at 6:30pm, seen by the Yard camera.", ""]);
checkEq("one", every({ detections: [seen(9, "person", "c")] }).slice(0, 2), ["1 sighting today.", "The last was a person at 9am, seen by Alex\u2019s Room camera."]);
checkEq("the doorbell", every({ detections: [seen(12, "doorbell", "a")] })[1], "The last was a press of the doorbell at noon, on the Gate camera.");
checkEq("yesterday, and a day further back", [every({ detections: TWO }, { dayYmd: "2026-12-21" })[0], every({ detections: TWO }, { dayYmd: "2026-12-15" })[0]], ["2 sightings yesterday.", "2 sightings on Tuesday 15 December."]);
checkEq("none", every({}), ["Nothing seen today.", "No camera saw a person or a vehicle.", ""]);
{
    // The newest stands at the top of the list, by when it was first seen: the sentence speaks of that row and its time.
    const top = d => RV.seenHtml(d, "all", NOW / 1000, NAMES).match(/seen-time">([^<]*)<[\s\S]*?<span>([^<,]*)/).slice(1), line = d => every({ detections: d.detections })[1];
    const long = { all: true, detections: [seen(15 + 58 / 60, "vehicle", "b"), seen(15 + 59 / 60, "vehicle", "b"), seen(16 + 0.5 / 60, "vehicle", "b")] };
    checkEq("one that went on over a minute is said by the time of its row", [top(long), line(long)], [["3:58pm", "Vehicle"], "The last was a vehicle at 3:58pm, seen by the Yard camera."]);
    const over = { all: true, detections: [seen(16, "person", "a"), seen(16 + 1.5 / 60, "person", "a"), seen(16 + 1 / 60, "vehicle", "b"), seen(16 + 3 / 60, "person", "a")] };
    checkEq("and it is the top row's, though an older one went on longer", [top(over), line(over)], [["4:01pm", "Vehicle"], "The last was a vehicle at 4:01pm, seen by the Yard camera."]);
}
const part = [every({ detectionsPartial: true }), every({ detectionsLatestFrom: D0 + 3 * H }), every({ detectionsLatestFrom: D0 + 30 * H }), every({ detectionsFrom: D0 + 30 * H, detectionsLatestFrom: D0 + 40 * H }), every({ detections: null, detectionsWhy: "unreadable" })];
checkEq("a day that is only partly known is never called a quiet one", part.map(a => a[0]),
        ["Not every camera could be read.", "Only part of that day is kept.", "Only part of that day is kept.", "Sightings are not kept from that far back.", "The sightings could not be read."]);
checkEq("from when they are kept", part[3][1], "The oldest are from Wednesday 23 December.");
checkEq("a count that may be short says so", every({ detections: TWO, detectionsPartial: true })[0], "At least 2 sightings today.");
checkEq("the count is the list's own", [every({ detections: TWO })[0], RV.seenCount({ detections: TWO })], ["2 sightings today.", "2 seen"]);

console.log("\none camera's day");
checkEq("seen and recorded", one({ detections: TWO, clips: THREE, gaps: [] }), ["2 sightings by the Gate camera today.", "3 recordings, none missing.", ""]);
checkEq("one gap is told", one({ detections: TWO, clips: THREE, gaps: [{ from: D0 + 3 * H, to: D0 + 4.5 * H }] })[1], "3 recordings. Nothing was recorded from 3am to 4:30am.");
checkEq("more are counted", one({ detections: TWO, clips: THREE, gaps: [{}, {}, {}] })[1], "3 recordings, with 3 gaps.");
checkEq("no sightings are kept here", one({ clips: THREE, gaps: [], detections: null, detectionsWhy: "none" }), ["3 recordings from the Gate camera today.", "None missing.", ""]);
checkEq("nor could they be read", one({ clips: THREE, gaps: [{ from: D0, to: D0 + H }], detections: null, detectionsWhy: "unreadable" }).slice(0, 2), ["3 recordings from the Gate camera today.", "Nothing was recorded from midnight to 1am."]);
const KEPT = [clip(1, 15, 16), clip(2, 16, 17)], from3 = { clips: KEPT, gaps: [], oldest: D0 + 15 * H };
checkEq("a day the Synology keeps in part is never called whole", one(Object.assign({ detections: TWO }, from3))[1], "2 recordings, kept only from 3pm.");
checkEq("with no sightings to count", one(Object.assign({ detections: null, detectionsWhy: "none" }, from3)).slice(0, 2), ["2 recordings from the Gate camera today.", "Kept only from 3pm."]);
checkEq("and with a gap, or two", [[{ from: D0 + 17 * H, to: D0 + 18 * H }], [{}, {}]].map(gaps => one(Object.assign({ detections: TWO }, from3, { gaps }))[1]), ["2 recordings, kept only from 3pm. Nothing was recorded from 5pm to 6pm.", "2 recordings, kept only from 3pm, with 2 gaps."]);
checkEq("one that began a few seconds after midnight is whole", one({ detections: TWO, clips: THREE, gaps: [], oldest: D0 + 20 })[1], "3 recordings, none missing.");
checkEq("one whose oldest is of a day before it too", one({ detections: TWO, clips: THREE, gaps: [], oldest: D0 - 9 * H })[1], "3 recordings, none missing.");
checkEq("at a time before what is kept, it is not said that nothing was recorded", [RV.nothingWords(from3, "Gate", D0 + 9 * H), RV.nothingWords(from3, "Gate", D0 + 18 * H), RV.nothingWords(from3, "Gate", true)],
        ["The Synology no longer keeps Gate's recordings from that time. The oldest it keeps are from 3pm.", "Nothing was recorded at that time on Gate.", "Nothing was recorded at that time on Gate."]);
check("nor is it of a sighting", /<button[^>]* disabled>.*>not kept</.test(RV.seenHtml(Object.assign({}, span, from3, { detections: [seen(9, "person")] }), "all", NOW / 1000)));
checkEq("nothing seen", one({ clips: THREE, gaps: [], detections: [] }).slice(0, 2), ["Nothing seen by the Gate camera today.", "3 recordings, none missing."]);
checkEq("but not where only some of it is known", one({ clips: THREE, gaps: [], detections: [], detectionsPartial: true })[0], "3 recordings from the Gate camera today.");
checkEq("nothing at all", one({ clips: [], detections: [] }, { name: "Yard camera" }), ["Nothing recorded by the Yard camera today.", "", ""]);
checkEq("a day the Synology keeps no longer", one({ clips: [], detections: [], oldest: D0 + 30 * H })[1], "The Synology no longer keeps this camera's recordings from that day. The oldest it keeps are from Wednesday 23 December.");
checkEq("seen, and not recorded", one({ clips: [], gaps: [], detections: TWO })[1], "Nothing was recorded on this camera that day.");

console.log("\neverything else the page may have to say");
checkEq("asking", [said({ state: "asking" }), said({ state: "waiting" }), said({ state: "asking", every: false, dayYmd: "" })],
        [[null, "Reading what the cameras saw.", ""], [null, "Reading what the cameras saw. It can take up to 45 seconds.", ""], [null, "Asking the Synology.", ""]]);
checkEq("the Synology is silent", said({ state: "failed", silent: true, first: true, why: "Could not list the recordings: the Synology did not answer." }),
        ["The Synology is not answering.", "Could not list the recordings: the Synology did not answer. Trying again in half a minute.", "bad"]);
checkEq("the plugin is: the Synology is not blamed", said({ state: "failed", why: "The Dashboards plugin did not answer." }), ["The recordings could not be read.", "The Dashboards plugin did not answer. It will be asked again in a minute.", "bad"]);
checkEq("a list that is old keeps its sentence", every({ detections: TWO }, { stale: true, readAt: D0 + 18 * H }), ["2 sightings today.", "Last read at 6pm.", "later"]);
checkEq("not set up", said({ state: "off" })[0], "Recordings are not set up.");
checkEq("no camera on it", said({ state: "none" }).slice(0, 2), ["The Synology has no recordings from these cameras.", "Its user may not be allowed to see them."]);
checkEq("one it does not record", every({ detections: TWO }, { swapped: "Porch", everyWorks: true })[1], "Porch has no recordings on the Synology, so here is every camera.");
checkEq("where every camera cannot be shown", one({ clips: THREE, gaps: [] }, { swapped: "Porch" })[1], "Porch has no recordings on the Synology, so here is the Gate camera.");
checkEq("a guest", said({ guest: true, key: false }).slice(0, 2), ["Recordings are not shown on a guest\u2019s device.", "It has no key to ask for them."]);
checkEq("not paired", said({ key: false }).slice(0, 2), ["This device is not paired.", "Pair it on Home. "]);
checkEq("a key that is not accepted", said({ state: "failed", refused: true })[0], "The house refused this device\u2019s key.");
checkEq("the reflector turned away: not called a bad key", said({ state: "failed", reflector: true, why: "x", first: true }), ["Recordings are not shown over the Indigo reflector.", "Open this page at home or over Tailscale.", ""]);
checkEq("the plugin's own words begin and end as a sentence does", said({ state: "failed", why: "date must be YYYY-MM-DD" })[1], "Date must be YYYY-MM-DD. It will be asked again in a minute.");
checkEq("over the reflector: said before anybody presses", every({ detections: TWO }, { blocked: true })[1], "The last was a vehicle at 2am, seen by the Gate camera. They play only at home or over Tailscale.");

// ── the page, whole ──────────────────────────────────────────────────────
const CAMERAS = [{ host: "a", name: "Gate" }, { host: "b", name: "Yard" }];
const LAST = D0 + 18.5 * H;                    // the last sighting: 6:30pm, on the Yard camera
async function open(o = {}) {
    const before = `<script>
        window.CAMERA_CONFIG = { hosts: ["a", "b", "z"], names: { a: "Gate", b: "Yard", z: "Porch" }, proxyPort: 8177 };
        location.hostname = "${o.link || "10.0.0.5"}"; location.protocol = "http:";
        window.steps = [location.search];
        const turn = to => { location.search = to.split("?")[1] ? "?" + to.split("?")[1] : ""; };
        history.pushState = (a, b, to) => { turn(to); steps.push(location.search); };
        history.replaceState = (a, b, to) => { turn(to); steps[steps.length - 1] = location.search; };
        window.back = () => { steps.pop(); location.search = steps.at(-1); window.listeners.popstate.forEach(f => f({})); };
    </script>`;
    const html = read("recordings.html").replace('<script src="config.js"', before + '<script src="config.js"')
        .replace('<a class="dn-fallback" href="index.html">Home</a>', '<a class="dn-fallback" href="index.html">Home</a><a href="cameras.html">Live</a>')
        // the player: a stand-in that takes an address and lets go of it
        .replace('<script src="dashboards-auth.js"></script>', `<script>{ const v = document.getElementById("video"), drop = v.removeAttribute.bind(v);
            Object.assign(v, { pause() {}, load() {}, play: async () => {}, removeAttribute(n) { drop(n); if (n === "src") v.src = ""; } }); }</script>`);
    const p = await openPage("recordings.html", { html, search: o.search || "", at: o.at || NOW, config: Object.assign({ recordings: true }, o.config),
        answer: (what, body) => {
            if (what !== "recordings") return {};
            const r = o.answer && o.answer(body);
            if (r !== undefined && r !== null) return r;
            const base = { ok: true, enabled: true, cameras: CAMERAS, now: p0.at / 1000 };
            if (body.all) return Object.assign(base, span, { all: true, detections: [seen(9, "person", "a"), seen(18.5, "vehicle", "b")] });
            if (body.host) return Object.assign(base, span, { clips: [clip(1, 9, 10), clip(2, 18, 18.9, { recording: true })], gaps: [], detections: [{ at: LAST, kind: "vehicle" }] });
            return base;
        } });
    await p.pass(200);
    return p;
}
const p0 = { at: NOW };
const words = p => [p.text("#ans-title"), p.text("#ans-line")];
const plays = p => p.one("#video").src || p.one("#video").getAttribute("src");
const asked = p => p.asked.filter(a => a[0] === "recordings").map(a => a[1]);
const shown = p => ["list-card", "seen-card"].map(i => !p.one("#lists").hidden && !p.one("#" + i).hidden);

console.log("\nthe page");
check("a long date gives way on a phone, and not the word Today beside it", /\.daynav \.d-btn\{flex:none\}/.test(read("recordings.html")));
check("nor is a word of the date or of the kinds cut in two at 320 px", /\.daynav \.day,\.seen-filter\{overflow-wrap:normal\}/.test(read("recordings.html")));
{
    const p = await open();
    const rows = () => p.all("#seen button");
    checkEq("it opens on every camera's day", words(p), ["2 sightings today.", "The last was a vehicle at 6:30pm, seen by the Yard camera."]);
    checkEq("asked for as before: the cameras, then the day", asked(p), [{}, { all: true, date: "2026-12-22" }]);
    checkEq("only what was seen, and no time to go to", [shown(p), p.one("#goto").hidden], [[false, true], true]);
    checkEq("the cameras, every one of them first and chosen", p.all("#cams button").map(b => [b.words, b.getAttribute("aria-pressed")].join(" ")), ["All cameras true", "Gate false", "Yard false"]);
    const none = await open({ answer: b => (b.all ? { ok: true, enabled: true, cameras: CAMERAS, now: NOW / 1000, dayStart: D0, dayEnd: D0 + 24 * H, all: true, detections: [] } : null) });
    checkEq("a day with nothing in it is told once, with no card that says it again", [words(none), shown(none)], [["Nothing seen today.", "No camera saw a person or a vehicle."], [false, false]]);
    await p.press(rows()[0]);
    checkEq("a sighting opens its camera's day", [words(p), shown(p)], [["1 sighting by the Yard camera today.", "2 recordings, none missing."], [true, true]]);
    checkIs("how many recordings is said once, in the sentence", p.text("#count"), "");
    checkEq("asked for as before", asked(p).at(-1), { host: "b", date: "2026-12-22" });
    check("and plays the recording that holds it, from the plugin's own port", /^http:\/\/10\.0\.0\.5:8177\/recording\/2\?t=x$/.test(plays(p)), plays(p));
    checkEq("the row playing is marked", p.all("#clips [aria-current]").map(b => b.dataset.clip), ["2"]);
    checkEq("the way to Live goes to that camera", p.all("#dash-nav a")[1].getAttribute("href"), "cameras.html?camera=b");
    checkEq("it is a step", p.win.steps, ["?camera=all", "?camera=b"]);
    p.win.back(); await p.pass(200);
    checkEq("so Back brings every camera of that day again", [words(p)[0], asked(p).at(-1), shown(p)], ["2 sightings today.", { all: true, date: "2026-12-22" }, [false, true]]);
    check("at the row that was pressed", p.doc.activeElement === rows()[0]);
    check("and nothing plays on", !p.one("#player").classList.contains("on"));
    await p.press("#prev");
    checkEq("the day before is no step", [p.win.steps, asked(p).at(-1)], [["?camera=all&date=2026-12-21"], { all: true, date: "2026-12-21" }]);
    await p.press("#today");
    await p.press(p.all("#cams button")[1]);
    checkEq("nor is a camera chosen", [p.win.steps, words(p)[0]], [["?camera=a"], "1 sighting by the Gate camera today."]);
    checkEq("no command to the house in all of it", p.commands, []);
}
{
    const p = await open({ search: "?camera=b&date=2026-12-22&seen=18:30:00" });
    check("an alert's link plays its moment", /recording\/2/.test(plays(p) || ""));
    const q = await open({ search: `?camera=b&date=2026-12-22&at=${D0 + 9.5 * H}` });
    check("named by the second as well", /recording\/1/.test(plays(q) || ""));
    const z = await open({ search: "?camera=z&date=2026-12-22&seen=18:30:00" });
    checkEq("a camera that is not recorded: every camera, and nothing played", [words(z)[1], z.one("#player").classList.contains("on")], ["Porch has no recordings on the Synology, so here is every camera.", false]);
    await z.press(z.all("#cams button")[1]);
    check("which is said until another is chosen", !/Porch/.test(words(z)[1]));
    const n = await open({ search: "?camera=z", answer: b => (b.all ? { ok: true, enabled: true, now: NOW / 1000, detections: null, detectionsWhy: "none" } : null) });
    checkEq("where nothing keeps sightings: the first camera, named", [words(n)[1], n.all("#cams button").map(b => b.words)], ["Porch has no recordings on the Synology, so here is the Gate camera.", ["Gate", "Yard"]]);
}
{
    // An answer that comes late belongs to the day it was asked for.
    let let_go, held = new Promise(r => { let_go = r; });
    const late = { ok: true, enabled: true, cameras: CAMERAS, now: NOW / 1000, ...span, all: true, detections: [seen(1, "person", "a")] };
    const p = await open({ answer: b => (b.date === "2026-12-21" ? held : null) }), was = [words(p), p.text("#seen")];
    p.press("#prev");
    await p.pass(100);
    checkEq("while it is waited for nothing is said of the day", [p.text("#ans-title"), p.one("#lists").hidden], ["", true]);
    await p.press("#today");
    checkEq("the day chosen since is shown", [words(p), p.text("#seen"), p.text("#day")], [...was, "Today"]);
    let_go(late);
    await p.pass(500);
    checkEq("and the late answer does not paint over it", [words(p), p.text("#seen"), p.text("#day")], [...was, "Today"]);
    held = new Promise((_, no) => { let_go = no; });
    p.press("#prev");
    await p.pass(100);
    await p.press("#today");
    let_go(Object.assign(new Error("gone"), { status: 500 }));
    await p.pass(500);
    checkEq("nor does a failure that comes late", [words(p), p.one("#lists").hidden], [was[0], false]);
}
{
    let fail_ = null;
    const p = await open({ search: "?camera=a", answer: b => (b.host ? fail_ : null) });
    checkEq("the sentence has the count, and the list has it not", [words(p)[1], p.text("#count")], ["2 recordings, none missing.", ""]);
    fail_ = 503;
    await p.pass(11 * 60000);
    checkEq("once the line speaks of something else, it stands over the list", [/^Last read at /.test(words(p)[1]), p.text("#count")], [true, "2 recordings"]);
}
{
    const p = await open({ at: Date.UTC(2026, 11, 22, 23, 58, 30) });
    p0.at = Date.UTC(2026, 11, 23, 0, 1);
    await p.pass(121000);
    checkEq("at midnight the page goes on to the new day", asked(p).at(-1), { all: true, date: "2026-12-23" });
    p0.at = NOW;
}
{
    let bad = null;
    const p = await open({ answer: () => bad });
    bad = 503; await p.pass(61000);
    checkEq("a read that fails keeps the list and its sentence", [words(p)[0], shown(p)[1]], ["2 sightings today.", true]);
    await p.pass(240000);
    checkEq("once it is old, the page says when it was read", words(p)[1], "Last read at 7pm.");
    await p.press(p.all("#cams button")[1]); await p.pass(60000);
    checkEq("another camera, with no answer: said once, and no empty list under it", [words(p), shown(p)],
            [["The recordings could not be read.", "The Dashboards plugin did not answer. It will be asked again in a minute."], [false, false]]);
    bad = null; await p.pass(121000);
    checkEq("and it mends itself", words(p)[0], "1 sighting by the Gate camera today.");
    const silent = { ok: false, enabled: true, error: "Could not read the recordings: the Synology did not answer." };
    bad = silent;
    const q = await open({ answer: () => bad });
    checkEq("the first question", words(q), ["The Synology is not answering.", "Could not read the recordings: the Synology did not answer. Trying again in half a minute."]);
    bad = null; await q.pass(31000);
    checkEq("is asked again in half a minute", words(q)[0], "2 sightings today.");
}
{
    const no = o => { const e = new Error("403"); return Object.assign(e, o); }, refuse = async body => { const p = await open(); p.win.DashUI.message = async () => { throw no({ status: 403, body }); }; await p.press(p.all("#cams button")[1]); return words(p); };
    checkEq("refused by the reflector: the true reason, and no word of the key", await refuse({ error: "the dashboards are not served over the Indigo reflector", reason: "reflector_blocked" }), ["Recordings are not shown over the Indigo reflector.", "Open this page at home or over Tailscale."]);
    checkEq("a 403 of another kind is still the key", (await refuse({ error: "no" }))[0], "The house refused this device\u2019s key.");
}
{
    let list = [];
    const p = await open({ answer: b => (b.all || b.host ? null : { ok: true, enabled: true, now: NOW / 1000, cameras: list }) });
    checkEq("no camera of ours on the Synology", words(p), ["The Synology has no recordings from these cameras.", "Its user may not be allowed to see them. Look again"]);
    list = CAMERAS; p.one("#look-again").focus(); await p.press("#look-again");
    check("the keyboard goes on to the cameras, now that there are some", p.doc.activeElement === p.all("#cams button")[0]);
    checkEq("Look again asks it afresh", [asked(p)[1], words(p)[0]], [{ refresh: true }, "2 sightings today."]);
    checkEq("not set up", words(await open({ answer: () => ({ ok: true, enabled: false }) }))[0], "Recordings are not set up.");
}
for (const [who, config, title] of [["a guest", { apiKey: "", guestToken: "g" }, "Recordings are not shown on a guest\u2019s device."], ["no key", { apiKey: "" }, "This device is not paired."]]) {
    const p = await open({ config });
    checkEq(`${who}: ${who === "no key" ? "Home comes back here" : "nothing is kept of the page"}`, !!p.asksBack, who === "no key");
    checkEq(`${who}: told, not sent away, and nothing is asked`, [words(p)[0], p.went, asked(p), p.one("#pick").hidden, p.one("#lists").hidden, p.one("#notes").hidden], [title, "", [], true, true, true]);
}
{
    const p = await open({ link: "192.0.2.10" });
    check("over the reflector it is said at once", /They play only at home or over Tailscale\.$/.test(words(p)[1]));
    await p.press(p.all("#seen button")[0]);
    checkEq("and a press asks for no recording", [plays(p) || null, p.text("#perr")], [null, "Recordings play only at home or over Tailscale. The Indigo reflector does not carry them."]);
}
done();
