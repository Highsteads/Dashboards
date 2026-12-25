// Filename:    test_review_batch11.mjs
// Description: Eleventh group from the 25/26-Nov-2026 review (3.73.13), the
//              Timeline page:
//                - "today" and "now" came from the reader's device, so a
//                  phone in another time zone saw a day the house had not
//                  reached, headed Today;
//                - the Chart view's time axis was one equal step per point,
//                  its on-percentage counted points, not time, and a state
//                  that had not changed read "Nothing recorded";
//                - a device that stopped being recorded while on was drawn
//                  on all day, every day, with nothing to say since when;
//                - the Nights view showed a file the watch stopped writing
//                  days ago as "Tonight".
// Author:      CliveS & Claude Fable 5.2
// Date:        26-11-2026
// Version:     1.1
//
// Run: node tests/test_review_batch11.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, checkEq, done } from "./lib/check.mjs";
import { at as clockAt, day, night, nights, openHistory } from "./lib/history.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

console.log("the house's clock");
{
    const mk = cfg => { const win = { setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Promise, AbortController, Intl, INDIGO_CONFIG: cfg };
        win.window = win; vm.createContext(win); vm.runInContext(read("dashboards-ui.js"), win); return win.DashUI.serverNow; };
    const at = Date.UTC(2026, 11, 3, 13, 30, 0);            // 1.30pm in the UK on 3 December
    checkEq("the house is in London", mk({ serverTz: "Europe/London" })(at), { ymd: "2026-12-03", min: 13 * 60 + 30, known: true });
    checkEq("in summer it is an hour on", mk({ serverTz: "Europe/London" })(Date.UTC(2026, 6, 1, 23, 30, 0)),
            { ymd: "2026-07-02", min: 30, known: true });
    checkEq("an offset alone will do", mk({ serverUtcOffsetMin: 60 })(Date.UTC(2026, 6, 1, 23, 30, 0)).ymd, "2026-07-02");
    checkEq("with nothing known, this device's clock is used and it says so", mk({})(at).known, false);
}

console.log("\nDay view: today is the house's today");
{
    const zone = process.env.TZ;
    for (const [tz, where] of [["Australia/Sydney", "Sydney"], ["Pacific/Honolulu", "Honolulu"]]) {
        process.env.TZ = tz;
        const p = await openHistory({ now: clockAt("13:30") });
        checkEq(`a phone in ${where} still opens on the house's day, at the house's minute`, [p.asks("timelineDay")[0].date, p.over(), p.text("#now-time"), p.one("#date").value], ["2026-12-22", "Tuesday 22 December, up to 1:30pm", "1:30pm", "2026-12-22"]);
    }
    process.env.TZ = zone || "Europe/London";
}

console.log("\nDay view: a span the day opened with");
{
    const p = await openHistory(), C = p.win.TimelineViews.day.carriedSince, start = Date.UTC(2026, 10, 26) / 1000;
    const since = d => Date.UTC(2026, 10, d, 21) / 1000, dev = (d, ...spans) => ({ onSince: d && since(d), spans });
    checkEq("on since last night: said, not doubted", [C(dev(25, [0, 600]), start).when, C(dev(25, [0, 600]), start).old], ["25 Nov", false]);
    checkEq("on since a fortnight ago", [C(dev(12, [0, 1440]), start).when, C(dev(12, [0, 1440]), start).old], ["12 Nov", true]);
    checkEq("a span that began during the day says nothing", C(dev(12, [300, 600]), start).when, "");
    checkEq("a device with no carried state says nothing", C({ spans: [[0, 600]] }, start).when, "");
    const old = await openHistory({ day: (date) => { const d = day(date, 1000); d.lanes[1].devices[1].onSince -= 14 * 86400; return d; } });
    checkEq("such a bar is hatched, in the lane and on its own, and it says nothing was recorded since", [old.all(".seg.old").length, old.of(".t-dev .d-s").filter(w => /nothing recorded/.test(w))], [2, ["All day so far, since 7 Dec, with nothing recorded since"]]);
    const H = p.win.historyStaleWords;
    checkEq("a history file written today: no warning", H(3600), "");
    const late = await openHistory({ day: date => day(date, 1000, { historyAgeSeconds: 3 * 86400 + 5 }) });
    check("one last written three days ago is said, in the page's own line", /last written to 3 days ago/.test(late.says()[1]) && late.one("#ans-line").className === "t-old", late.says()[1]);
}

console.log("\nChart view: to scale, from the left edge to now");
{
    const ctx = { console, Date, Promise, Object, JSON, Math, String, Number, isFinite, parseFloat,
        document: { documentElement: {} }, getComputedStyle: () => ({ getPropertyValue: () => "" }),
        DashUI: { esc: s => String(s) } };
    ctx.window = ctx; vm.createContext(ctx);
    vm.runInContext(read("timeline-views.js"), ctx);
    const T = ctx.TimelineViews._t;
    const now = 1_800_000_000, H = 3600;
    const lamp = T.chartSeries({ now, hours: 24, points: [], before: { t: now - 5 * 86400, v: 1 } }, now);
    checkEq("a lamp left on for five days is a line across the whole day, not 'Nothing recorded'",
            Array.from(lamp.pts, p => [p.t - now, p.avg]), [[-24 * H, 1], [0, 1]]);
    checkEq("and it knows when that was recorded", lamp.lastAt, now - 5 * 86400);
    checkEq("it was on for all of it", T.onShare(lamp.pts), 1);
    checkEq("no rows and nothing before: nothing to draw", T.chartSeries({ now, hours: 24, points: [] }, now).pts.length, 0);
    // On from the start, off for one minute five times, then on: 6 changes in 24 h.
    const flick = [];
    for (let i = 0; i < 5; i++) { flick.push({ t: now - 12 * H + i * 120, avg: 0, min: 0, max: 0 }); flick.push({ t: now - 12 * H + i * 120 + 60, avg: 1, min: 1, max: 1 }); }
    const busy = T.chartSeries({ now, hours: 24, points: flick, before: { t: now - 30 * H, v: 1 } }, now);
    const share = T.onShare(busy.pts);
    check("five one-minute offs in a day is on for nearly all of it, weighed by time", share > 0.99 && share < 1, String(share));
    checkEq("the line starts at the left edge and runs to now", [busy.pts[0].t, busy.pts[busy.pts.length - 1].t], [now - 24 * H, now]);
    const temp = T.chartSeries({ now, hours: 6, bucketSeconds: 60, points: [{ t: now - 6 * H - 30, avg: 19, min: 19, max: 19 }, { t: now - H, avg: 21, min: 20, max: 22 }] }, now);
    checkEq("a bucket that starts just before the range is drawn at the edge", temp.pts[0].t, now - 6 * H);
    checkEq("the last reading is carried to now", [temp.pts[temp.pts.length - 1].t, temp.pts[temp.pts.length - 1].avg], [now, 21]);
    checkEq("and its age is known", temp.lastAt, now - H);
    const p = await openHistory({ view: "chart", search: "device=10" });
    const x = p.charts()[0].x;
    checkEq("the chart runs from the left edge to now, whatever was recorded in it", [x.from, x.to], [clockAt("18:47", "2026-12-21"), clockAt("18:47")]);
    check("the last figure says when it was recorded", / in the last 24 hours\. Recorded 1 hour ago\./.test(p.says()[1]), p.says()[1]);
}

console.log("\nNights view: a file the watch has stopped writing");
{
    const A = (await openHistory()).win.TimelineViews._t.presenceAge;
    checkEq("built half a minute ago: live", A({ ageSeconds: 27, generatedLocal: "2026-11-26 07:49:50" }).old, false);
    const old = A({ ageSeconds: 3 * 86400, generatedLocal: "2026-11-22 21:40:10" });
    check("built on Sunday evening: says so, with the day", old.old && /^Last built Sunday 22 November at 9:40pm; the presence watch has stopped$/.test(old.words), old.words);
    checkEq("a reply with no age (an older plugin) is taken as live", A({ generatedLocal: "2026-11-22 21:40:10" }).old, false);
    const n = night({ live: true, nowMin: 60 }), page = over => openHistory({ view: "nights", now: clockAt("12:00"), nights: nights({ snug: { "2026-12-19": n, "2026-12-18": night() } }, { dates: ["2026-12-19", "2026-12-18"], labels: { "2026-12-19": "Tonight", "2026-12-18": "Last night" }, ...over }) });
    const fresh = await page({ ageSeconds: 20 }), p = await page({ ageSeconds: 3 * 86400, generatedLocal: "2026-12-19 18:47:00" });
    checkEq("a now-line is drawn over a live file, and none over an old one", [fresh.has(".nowline"), p.has(".nowline")], [true, false]);
    check("the night is named by its date, not 'Tonight'", !/Tonight|Last night/.test(p.text("main")) && /^On Saturday 19 December /.test(p.says()[0]), p.says()[0]);
    check("and the page says when it was built", /^Last built Saturday 19 December at 6:47pm; the presence watch has stopped\./.test(p.says()[1]) && p.one("#ans-line").className === "t-old", p.says()[1]);
}

done();
