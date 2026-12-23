// Filename:    test_meter_last_logged.mjs
// Description: The Meter page's 24-hour charts, run whole: what the page asks
//              for, and what it draws from the answers. "Last logged" is the
//              last reading, not the average of the minutes it fell in (a plug
//              read 68.9 W there when its last reading was 0.9 W). Each reading
//              is held until the next, and the last one to now when it is one
//              of now: not for a lamp switched off that never sends a nought, a
//              plug that has stopped answering or a voltage last sent weeks
//              ago. A stretch the meter was not reporting for is a gap.
// Author:      CliveS & Claude Opus 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_meter_last_logged.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const src = fs.readFileSync(path.join(PAGES, "meter.html"), "utf8");
function extractFn(name) {
    const start = src.search(new RegExp("function\\s+" + name + "\\s*\\("));
    if (start < 0) throw new Error("not found: " + name);
    let depth = 0;
    for (let j = src.indexOf("{", src.indexOf(")", start)); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && --depth === 0) return src.slice(start, j + 1);
    }
    throw new Error("unbalanced: " + name);
}
const NOW = 1000000, START = NOW - 86400, STEP = 480, HOUR = 3600;
const LEFT = 4, RIGHT = 596, TOP = 4, FOOT = 106;
const X = when => LEFT + (when - START) / 86400 * (RIGHT - LEFT);

// The page's own code from asking for the histories to what it puts on show.
const asked = [];
let replies = {}, waiting = 0, atOnce = 0;
const ctx = vm.createContext({ console, Math, JSON, Promise, Error, num: (v, dp) => Number(v).toFixed(dp), hhmm: t => "t" + t, DEV_ID: 5, esc: String,
    _hist: {}, document: { getElementById: () => null }, DashUI: { houseDate: ms => new Date(ms), esc: String },
    post: async (name, body) => {
        asked.push(name + " " + body.state + " " + body.hours); atOnce = Math.max(atOnce, ++waiting); await null; waiting--;
        if (typeof replies[body.state] === "string") throw new ctx.Error(replies[body.state]);
        return replies[body.state];
    } });
ctx.globalThis = ctx;
for (const f of ["timeline-views.js", "energy-words.js"]) vm.runInContext(fs.readFileSync(path.join(PAGES, f), "utf8"), ctx);
vm.runInContext("Date.now = () => " + NOW * 1000 + ";\nconst agoWords = ms => Math.round(ms / 3600e3) + ' hours';\n"
    + ["has", "heardFrom", "sparkline"].map(extractFn).join("\n") + "\nasync " + extractFn("drawHistory") + "\nglobalThis.draw = drawHistory;", ctx);
const reply = (points, extra) => Object.assign({ now: NOW, hours: 24, bucketSeconds: STEP, points }, extra);
const at = (ago, avg, last) => ({ t: NOW - ago, avg, min: Math.min(avg, last), max: Math.max(avg, last), last, lastT: NOW - ago + 60 });
const every = (from, to, v) => { const out = []; for (let ago = from; ago > to; ago -= STEP) out.push(at(ago, v + (ago / STEP) % 2, v + (ago / STEP) % 2)); return out; };
const MAINS = reply(every(86400, 0, 250), { before: { t: START - 60, v: 250 } });      // a voltage, never still
const PLUG = { state: "live", watts: 5, volts: 250, sources: { watts: "w", volts: "v" } };
const LAMP = { state: "live", watts: 5, volts: null, sources: { watts: "w", volts: null } };
async function show(meter, watts, volts) {
    replies = { w: watts, v: volts }; asked.length = 0; ctx._hist = {};
    await ctx.draw({ meter });
    return { watts: ctx._hist["hist-watts"], volts: ctx._hist["hist-volts"], note: ctx._hist.note, more: ctx._hist.more };
}
// The power chart of a plug that is answering, whose voltage never stops.
const chart = async (points, extra, meter, volts) => (await show(meter || PLUG, reply(points, extra), volts || MAINS)).watts;
// The corners of the line drawn, as [x, y] in the picture's own 600 by 110: one list for each stretch.
const runs = html => /class="line" d="([^"]*)"/.exec(html)[1].split("M").filter(Boolean)
    .map(r => r.split("L").filter(s => s.trim()).map(s => s.trim().split(" ").map(Number)));
const corners = html => runs(html).flat();
const drawn = html => /class="spark"/.test(html);

{
    const html = await chart([at(7200, 1800, 1800), at(960, 68.9, 0.9)]);
    check(/last logged <b>0\.9<\/b>/.test(html), "last logged is the last reading, not the average of its minutes");
    check(/low <b>0\.9<\/b> &middot; high <b>1800\.0<\/b>/.test(html), "lowest and highest as before");
    const c = corners(html), end = c[c.length - 1];
    checkEq(end.join(), RIGHT + "," + FOOT, "the line ends now, at the last reading and not at its minutes' average");
    checkEq(c[c.length - 2][1], FOOT, "having stood at it since");
    checkEq(html.match(/<span>t\d+<\/span>/g).join(""), `<span>t${START}</span><span>t${NOW}</span>`, "the last 24 hours are the last 24 hours");
    checkEq(asked.join(), "historyQuery w 24,historyQuery v 24", "it asks for each history once");
    checkEq(atOnce, 1, "and for the second when the first is in: the plugin answers on one thread");
}
{
    // Nothing written for the best part of a day: flat, then a step.
    const c = corners(await chart([at(80000, 20, 10), at(1000, 95, 95)]));
    checkEq(c[1][1], c[2][1], "between two readings a day apart the line is flat, as the voltage shows the meter was there");
    checkEq(c[2][0], c[3][0], "and then it steps");
    checkEq(c[2][1], FOOT, "flat at the earlier one's last reading");
}
{
    // One point with nothing in it between two that have: 480 s a point.
    const c = corners(await chart([at(1440, 20, 10), at(480, 95, 95)]));
    checkEq(c[1][1], c[2][1], "a single point with no reading is held across too");
}
{
    // The value before the window is what the meter read when it opened.
    const c = corners(await chart([at(3600, 50, 50)], { before: { t: START - 500000, v: 5 } }));
    checkEq(c[0].join(), LEFT + "," + FOOT, "the line opens 24 hours ago, at the value held from before");
    checkEq(c[1][1], FOOT, "and stays there until the first reading");
    const steady = await chart([], { before: { t: START - 500000, v: 5 } });
    check(/low <b>5\.0<\/b> &middot; high <b>5\.0<\/b>/.test(steady) && /last logged <b>5\.0<\/b><\/span>/.test(steady),
          "a plug that has drawn the same all day has a flat line and its own figure, not 'not enough history'", steady.slice(0, 200));
    checkEq([corners(steady)[0][0], corners(steady).pop()[0]].join(), LEFT + "," + RIGHT, "from edge to edge");
    check(corners(steady).every(([, y]) => y > TOP && y < FOOT), "drawn in the middle of the picture", corners(steady));
}
check(/low <b>5\.0<\/b> &middot; high <b>5\.0<\/b>/.test(await chart([at(7200, 5, 5), at(960, 5, 5)])), "a flat line's lowest and highest are its own reading");
check(/last logged <b>68\.9<\/b>/.test(await chart([{ t: NOW - 7200, avg: 5 }, { t: NOW - 960, avg: 68.9 }], { bucketSeconds: undefined })),
      "an older plugin that sends no last reading: its average, as before");
{
    // A slot that peaks for a moment: its highest and lowest, not its average.
    const html = await chart([at(7200, 5, 5), { t: NOW - 1440, avg: 60, min: 2, max: 900, last: 5, lastT: NOW - 1000 }, at(480, 5, 5)]);
    check(/low <b>2\.0<\/b> &middot; high <b>900\.0<\/b>/.test(html), "a moment's peak and dip are the highest and lowest");
}
{
    // The first few minutes began before the 24 hours, and their first reading after.
    const html = await chart([at(86400 + 280, 1800, 1800)], { before: { t: START - 3000, v: 0 } });
    check(/low <b>0\.0<\/b>/.test(html), "what the meter read when the 24 hours began counts towards the lowest");
}

// ── Meters that send no voltage, and may be quiet for days and quite well ──
const LONG_AGO = { before: { t: NOW - 31 * HOUR, v: 73.5 } };
{
    const off = await chart([], LONG_AGO, { ...LAMP, watts: 0, lastKnownWatts: 73.5 });
    check(!drawn(off) && /Nothing was logged in the last 24 hours\. The last reading was 73\.5, 31 hours ago\./.test(off),
          "a lamp switched off that never sends a nought: no line at 73.5 W, and when that was read", off);
    checkEq(asked.join(), "historyQuery w 24", "with no voltage to ask for");
    check(!drawn(await chart([], LONG_AGO, LAMP)), "nor when it is on now, since it says nothing of the hours between");
    const on = corners(await chart([at(7200, 73.5, 73.5)], LONG_AGO, LAMP));
    check(Math.abs(on[0][0] - X(NOW - 7200)) < .2, "one that spoke two hours ago: the line starts there, not at the left", on);
    checkEq(on[on.length - 1][0], RIGHT, "and runs on to now, since the page gives that as its reading of now");
    const put = corners(await chart([at(7200, 73.5, 73.5)], LONG_AGO, { ...LAMP, watts: 0, lastKnownWatts: 73.5 }));
    check(Math.abs(put[put.length - 1][0] - X(NOW - 7140)) < .2, "switched off since: it stops at that reading", put);
    const nought = await chart([], { before: { t: NOW - 31 * HOUR, v: 0 } }, LAMP);
    check(drawn(nought) && /last logged <b>0\.0<\/b><\/span>/.test(nought), "one that has stood at nought all day is drawn at nought", nought);
    checkEq(runs(await chart([at(80000, 5, 5), at(1000, 9, 9)], {}, LAMP)).length, 1, "a day's silence is no gap: it speaks only when something changes");
    const one = await chart([{ t: NOW - 7200, avg: 5, min: 5, max: 5, last: 5, lastT: NOW - 7200 }], {}, { ...LAMP, watts: 0, lastKnownWatts: 5 });
    check(/Not enough history yet/.test(one), "a single reading is not a line, and it was logged", one);
}
{
    // A plug whose voltage stopped four weeks ago and whose power has not.
    const h = await show({ ...PLUG, volts: null }, reply([at(80000, 60, 60), at(1000, 64, 64)]), reply([], { before: { t: NOW - 28 * 86400, v: 246.5 } }));
    check(!drawn(h.volts) && /The last reading was 246\.5, 28 days ago/.test(h.volts), "a voltage last sent four weeks ago is not drawn as today's", h.volts);
    checkEq([runs(h.watts).length, corners(h.watts).pop()[0]].join(), "1," + RIGHT, "and its silence says nothing of the power");
    // The plugin does not know it is old until its second look.
    const first = await show(PLUG, reply([at(80000, 60, 60), at(1000, 64, 64)]), reply([], { before: { t: NOW - 28 * 86400, v: 246.5 } }));
    check(!drawn(first.volts) && /246\.5, 28 days ago/.test(first.volts), "nor on the page's first look", first.volts);
}

// ── A plug that has stopped answering ──
const DEAD = { ...PLUG, state: "dead" };
{
    const h = await show(DEAD, reply([], { before: { t: NOW - 26 * HOUR, v: 0 } }), reply([], { before: { t: NOW - 26 * HOUR, v: 250 } }));
    check(!drawn(h.volts) && /250\.0, 26 hours ago/.test(h.volts), "silent since yesterday: no voltage up to now");
    check(!drawn(h.watts) && /0\.0, 26 hours ago/.test(h.watts), "nor power, though it was at nought");
    const three = { before: { t: START - 60, v: 250 } };
    const html = (await show(DEAD, reply([]), reply(every(86400, 10800, 250).concat([at(10800, 249, 248)]), three))).volts, c = corners(html), end = c[c.length - 1];
    checkEq(c[0][0], LEFT, "one that stopped three hours ago: the line opens at the left");
    check(Math.abs(end[0] - X(NOW - 10740)) < .2, "and stops at its last reading", end);
    checkEq(c.filter(([x]) => x > end[0]).length, 0, "with nothing drawn after it");
    check(/last logged <b>248\.0<\/b>, t989260<\/span>/.test(html), "which is given its time", html.slice(0, 260));
    checkEq(html.match(/<span>t\d+<\/span>/g).join(""), `<span>t${START}</span><span>t${NOW}</span>`, "on the same 24 hours");
}
check(/last logged <b>5\.0<\/b><\/span>/.test(await chart([at(7200, 5, 5)])), "a reading of now needs no time");
check(/Not enough history yet/.test(await chart([])), "nothing recorded and nothing before: it says so");

// ── A stretch it was not reporting for: neither figure for over an hour ──
{
    // Off the network from 23.7 hours ago until 12 minutes ago.
    const h = await show(PLUG, reply([at(85440, 0, 0), at(480, 0, 0)], { before: { t: START - 900, v: 0 } }),
                         reply([at(85440, 240, 251.8), at(960, 248, 249), at(480, 249, 249)], { before: { t: START - 600, v: 252 } }));
    for (const [what, back] of [["volts", 960], ["watts", 480]]) {
        const r = runs(h[what]);
        checkEq(r.length, 2, `${what}: two stretches, not one line across a day of silence`);
        check(r[0][0][0] === LEFT && r[0][r[0].length - 1][0] < X(NOW - 84900), `${what}: the first ends where it stopped`, r[0]);
        checkEq(r[1][r[1].length - 1][0], RIGHT, `${what}: the second runs to now`);
        check(r[1][0][0] >= X(NOW - 960) - .2 && r[1][0][0] <= X(NOW - back) + .2, `${what}: from when it came back`, r[1][0]);
        const fill = h[what].match(/class="area" d="([^"]*)"/)[1].split("Z").map(s => s.trim()).filter(Boolean);
        checkEq(fill.length, 2, `${what}: each filled on its own`);
        fill.forEach((f, i) => checkEq(f.split("L").slice(-2).map(s => s.trim()).join(), `${r[i][r[i].length - 1][0].toFixed(1)} ${FOOT},${r[i][0][0].toFixed(1)} ${FOOT}`,
                                       `${what}: down to the foot below its own ends`));
    }
    check(/^ A gap means the meter was not reporting/.test(h.more), "and the note says what a gap means", h.more);
    checkEq((await show(PLUG, reply([at(7200, 5, 5)]), MAINS)).more, "", "which it leaves out when there is none");
    checkEq((await show(LAMP, reply([at(80000, 5, 5), at(960, 5, 5)]), null)).more, "", "or no voltage to tell by");
    const Y = v => TOP + (1 - (v - 240) / 12) * (FOOT - TOP), v = runs(h.volts);
    check(/low <b>240\.0<\/b> &middot; high <b>252\.0<\/b>/.test(h.volts), "its lowest and highest are of what was read");
    check(Math.abs(v[0][v[0].length - 1][1] - Y(251.8)) < .2, "the first stretch ends on its last reading, not its minutes' average", v[0]);
    check(Math.abs(v[1][0][1] - Y(248)) < .2, "and the second starts on its own first, not on what was read before", v[1]);
}
{
    const quiet = every(86400, 40000, 250).concat(every(30000, 0, 250));           // no voltage for nearly three hours
    const r = runs((await show(PLUG, reply([at(80000, 5, 5), at(39000, 60, 60), at(36000, 70, 70), at(33000, 5, 5)]), reply(quiet))).volts);
    checkEq(r.length, 1, "a voltage that stood still while the power moved: the meter was there, and there is no gap");
    checkEq(runs((await show(PLUG, reply([at(80000, 5, 5)]), reply(quiet))).watts).length, 2, "with the power still as well, there is one");
    const near = every(86400, 40000, 250);
    const back = wait => every(NOW - (near[near.length - 1].t + STEP + wait), 0, 250);
    checkEq(runs((await show(PLUG, reply([]), reply(near.concat(back(3600))))).volts).length, 1, "an hour of silence is held across");
    checkEq(runs((await show(PLUG, reply([]), reply(near.concat(back(3601))))).volts).length, 2, "a second more is a gap");
}
{
    // The power was logged a minute before the 24 hours began, the voltage three hours before.
    const h = await show(PLUG, reply([], { before: { t: START - 60, v: 7 } }), reply(every(85000, 0, 250), { before: { t: START - 3 * HOUR, v: 230 } }));
    checkEq([corners(h.watts)[0][0], corners(h.volts)[0][0]].join(), LEFT + "," + LEFT, "either figure shows it was there as the day began");
}
{
    // Back after six hours, drawing nothing as before, and not used until six hours later.
    const volts = reply(every(86400, 64800, 250).concat(every(43200, 0, 250)), { before: { t: START - 60, v: 250 } });
    const r = runs((await show(PLUG, reply([at(82800, 0, 0), at(21600, 1800, 1800), at(20880, 0, 0)]), volts)).watts);
    checkEq(r.length, 2, "a plug that comes back drawing what it drew before: still two stretches");
    const level = r[1].filter(([x]) => x < X(NOW - 21600) - .2);
    check(level.length && level.every(([, y]) => y === FOOT), "level at what it read, not a slope up to the next reading", r[1]);
    const step = r[1].findIndex(([, y]) => y === TOP);
    checkEq([r[1][step - 1][0] === r[1][step][0], r[1][step - 1][1]].join(), "true," + FOOT, "until the moment that reading came");
}
{
    // Silent as the 24 hours began.
    const late = { before: { t: START - 3 * HOUR, v: 230 } }, html = (await show(PLUG, reply([]), reply(every(80000, 0, 250), late))).volts;
    check(Math.abs(corners(html)[0][0] - X(NOW - 80000)) < .2, "silent as the day began: the line starts with its first reading", corners(html)[0]);
    check(/low <b>25\d\.\d<\/b>/.test(html), "and what it read before is not the day's lowest", html.slice(0, 120));
    check(/^ A gap/.test(ctx._hist.more), "a day that begins in a gap has one");
}

// ── A history that does not come ──
{
    const h = await show(PLUG, "The logger is not answering", MAINS);
    check(/<div class="muted">The logger is not answering\.<\/div>/.test(h.watts) && drawn(h.volts), "one fails: its card says why, and the other is drawn");
    checkEq(h.note, "from the house's records", "with where that came from");
    const none = await show(PLUG, "No", "No");
    checkEq([drawn(none.watts), drawn(none.volts), none.note].join(), "false,false,no history", "both fail: no history");
    checkEq((await show(LAMP, reply([at(7200, 5, 5)]), null)).volts, "", "a meter with no voltage has no voltage chart");
    const only = await show({ ...PLUG, sources: { watts: null, volts: "v" } }, null, MAINS);
    checkEq([only.watts, drawn(only.volts)].join(), ",true", "and one with no power reading still has its voltage");
    const blank = await show(PLUG, reply([]), reply([{ t: NOW - 7200, avg: null }], { before: { t: NOW - 28 * 86400, v: 246.5 } }));
    check(!drawn(blank.volts), "a stretch with no figure in it is not a reading");
}
// ── Left open, the chart is drawn again (F-107) ────────────────────────────
{
    const good = await show(PLUG, reply([at(7200, 5, 5)]), MAINS), kept = ctx._hist;
    replies = { w: "No answer", v: MAINS };
    checkEq(await ctx.draw({ meter: PLUG }), false, "asked again and refused, it says so");
    checkEq([kept["hist-watts"] === good.watts, kept["hist-volts"] === good.volts, kept.note].join(), "true,true,from the house's records", "and what was drawn stays");
    replies = { w: reply([at(480, 9, 9)]), v: MAINS };
    checkEq(await ctx.draw({ meter: PLUG }), true, "and when it answers");
    check(/last logged <b>9\.0<\/b>/.test(kept["hist-watts"]), "the new one is drawn");

    // The page's own poll, minute by minute, with the clock moved by hand.
    let now = 1e12, drawnAt = [], answers = [true, false, true, true];
    const page = vm.createContext({ console: { error() {} }, Promise, Math, Date: { now: () => now }, DEV_ID: 5, _lastGood: 1, document: { getElementById: () => null },
        post: async () => ({ meter: {} }), render() {}, setTs() {}, paint() {}, drawHistory: async () => { drawnAt.push((now - 1e12) / 60000); return answers.shift(); } });
    vm.runInContext(src.slice(src.indexOf("const CHART_MS"), src.indexOf("DashUI.poll(tick")) + "\nthis.tick = tick;", page);
    for (let m = 0; m <= 31; m++) { now = 1e12 + m * 60000; await page.tick(); await null; await null; }
    checkEq(drawnAt.join(), "0,10,11,21,31", "at once, every ten minutes, and a minute after a refusal");
}
check(src.indexOf('src="timeline-views.js"') > 0 && src.indexOf('src="timeline-views.js"') < src.indexOf("function sparkline"),
      "the page loads the Timeline's rule first");
done("meter: last logged");
