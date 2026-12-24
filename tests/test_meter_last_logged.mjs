// Filename:    test_meter_last_logged.mjs
// Description: A meter's last 24 hours, as its page draws them (MeterView.series
//              and heardFrom, 3.113.0; until then the page's own sparkline).
//              "Last" is the last reading, not the average of the minutes it
//              fell in (a plug read 68.9 W there when its last reading was
//              0.9 W). Each reading is held until the next, and the last one to
//              now when it is one of now: not for a lamp switched off that never
//              sends a nought, a plug that has stopped answering or a voltage
//              last sent weeks ago. A stretch the meter was not reporting for is
//              a gap. What the page asks for, and what it does with a refusal,
//              is in test_meter_page.mjs.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_meter_last_logged.mjs   (exit 0 = pass)

import { checkOk as check, checkEq as eqLabelFirst, done } from "./lib/check.mjs";
import { openPage } from "./lib/page.mjs";

const checkEq = (got, want, label) => eqLabelFirst(label, got, want);
const NOW = 1000000, START = NOW - 86400, STEP = 480, HOUR = 3600;
const V = (await openPage("meter.html", { search: "?id=5", at: NOW * 1000 })).win.MeterView;

const reply = (points, extra) => Object.assign({ now: NOW, hours: 24, bucketSeconds: STEP, points }, extra);
const at = (ago, avg, last) => ({ t: NOW - ago, avg, min: Math.min(avg, last), max: Math.max(avg, last), last, lastT: NOW - ago + 60 });
const every = (from, to, v) => { const out = []; for (let ago = from; ago > to; ago -= STEP) out.push(at(ago, v + (ago / STEP) % 2, v + (ago / STEP) % 2)); return out; };
const MAINS = reply(every(86400, 0, 250), { before: { t: START - 60, v: 250 } });      // a voltage, never still
const PLUG = { volts: true }, LAMP = { volts: false };                                 // one that sends a voltage, and one that does not
const DEAD = { volts: true, dead: true }, PUT_OUT = { volts: false, out: true };       // stopped answering; switched off, sending no nought
/* Both lines, as the page asks for them. Times come back in seconds. */
function show(meter, watts, volts) {
    const heard = V.heardFrom(volts, watts), of = (r, unit, now) => (r ? tidy(V.series(r, unit, { now, ...heard }, NOW)) : null);
    return { watts: of(watts, "W", !meter.dead && !meter.out), volts: meter.volts ? of(volts, "V", !meter.dead) : null, gap: !!(heard.heard && (heard.silent.length || !heard.opens)) };
}
const tidy = s => (s.none ? { none: s.none } : { ...s, line: JSON.parse(JSON.stringify(s.data)).map(p => [p.at / 1000, p.v]), last: s.last, lastAt: s.lastAt && s.lastAt / 1000 });
// The power of a plug that is answering, whose voltage never stops.
const chart = (points, extra, meter, volts) => show(meter || PLUG, reply(points, extra), volts === undefined ? (meter || PLUG).volts ? MAINS : null : volts).watts;
// One list for each stretch, cut where there is no figure.
const runs = s => s.line.reduce((all, p) => { if (p[1] === null) all.push([]); else all[all.length - 1].push(p); return all; }, [[]]).filter(r => r.length);
const corners = s => runs(s).flat();
const close = (a, b, by = 61) => Math.abs(a - b) <= by;                                 // a step is drawn in the last minute before the next reading

{
    const s = chart([at(7200, 1800, 1800), at(960, 68.9, 0.9)]);
    checkEq([s.last, s.lastAt], [0.9, null], "the last is the last reading, not the average of its minutes, and one of now needs no time");
    checkEq([s.low, s.high], [0.9, 1800], "lowest and highest as before");
    const c = corners(s), end = c[c.length - 1];
    checkEq(end, [NOW, 0.9], "the line ends now, at the last reading and not at its minutes' average");
    checkEq(c[c.length - 2][1], 0.9, "having stood at it since");
    checkEq([s.from / 1000, s.to / 1000], [START, NOW], "the last 24 hours are the last 24 hours");
}
{
    // Nothing written for the best part of a day: flat, then a step.
    const c = corners(chart([at(80000, 20, 10), at(1000, 95, 95)]));
    checkEq(c[1][1], c[2][1], "between two readings a day apart the line is flat, as the voltage shows the meter was there");
    check(close(c[2][0], c[3][0]) && c[3][1] === 95, "and then it steps", c);
    checkEq(c[2][1], 10, "flat at the earlier one's last reading");
}
{
    // One point with nothing in it between two that have: 480 s a point.
    const c = corners(chart([at(1440, 20, 10), at(480, 95, 95)]));
    checkEq(c[1][1], c[2][1], "a single point with no reading is held across too");
}
{
    // The value before the window is what the meter read when it opened.
    const c = corners(chart([at(3600, 50, 50)], { before: { t: START - 500000, v: 5 } }));
    checkEq(c[0], [START, 5], "the line opens 24 hours ago, at the value held from before");
    checkEq(c[1][1], 5, "and stays there until the first reading");
    const steady = chart([], { before: { t: START - 500000, v: 5 } });
    checkEq([steady.low, steady.high, steady.last, steady.lastAt], [5, 5, 5, null], "a plug that has drawn the same all day has a flat line and its own figure, not 'not enough history'");
    checkEq([corners(steady)[0][0], corners(steady).pop()[0]], [START, NOW], "from edge to edge");
    checkEq(V.wattsWords(steady, 5), "5 W all through.", "and says so in as many words");
}
{
    const flat = chart([at(7200, 5, 5), at(960, 5, 5)]);
    checkEq([flat.low, flat.high], [5, 5], "a flat line's lowest and highest are its own reading");
}
checkEq(chart([{ t: NOW - 7200, avg: 5 }, { t: NOW - 960, avg: 68.9 }], { bucketSeconds: undefined }).last, 68.9,
      "an older plugin that sends no last reading: its average, as before");
{
    // A slot that peaks for a moment: its highest and lowest, not its average.
    const s = chart([at(7200, 5, 5), { t: NOW - 1440, avg: 60, min: 2, max: 900, last: 5, lastT: NOW - 1000 }, at(480, 5, 5)]);
    checkEq([s.low, s.high], [2, 900], "a moment's peak and dip are the highest and lowest");
    check(/does not reach the most it took/.test(s.note) && !chart([at(7200, 5, 5), at(960, 90, 90)]).note, "and as the line cannot reach that peak, it says why, and only then", s.note);
}
{
    // The first few minutes began before the 24 hours, and their first reading after.
    checkEq(chart([at(86400 + 280, 1800, 1800)], { before: { t: START - 3000, v: 0 } }).low, 0, "what the meter read when the 24 hours began counts towards the lowest");
}

// ── Meters that send no voltage, and may be quiet for days and quite well ──
const LONG_AGO = { before: { t: NOW - 31 * HOUR, v: 73.5 } };
{
    const off = chart([], LONG_AGO, PUT_OUT);
    checkEq(off.none, "Nothing was logged in the last 24 hours. The last reading was 73.5 W, 31 hours ago.",
          "a lamp switched off that never sends a nought: no line at 73.5 W, and when that was read");
    check(chart([], LONG_AGO, LAMP).none, "nor when it is on now, since it says nothing of the hours between");
    const on = corners(chart([at(7200, 73.5, 73.5)], LONG_AGO, LAMP));
    check(close(on[0][0], NOW - 7200), "one that spoke two hours ago: the line starts there, not at the left", on);
    checkEq(on[on.length - 1][0], NOW, "and runs on to now, since the page gives that as its reading of now");
    const put = corners(chart([at(7200, 73.5, 73.5)], LONG_AGO, PUT_OUT));
    check(close(put[put.length - 1][0], NOW - 7140), "switched off since: it stops at that reading", put);
    const nought = chart([], { before: { t: NOW - 31 * HOUR, v: 0 } }, LAMP);
    checkEq([nought.last, nought.lastAt, nought.none], [0, null, undefined], "one that has stood at nought all day is drawn at nought");
    checkEq(runs(chart([at(80000, 5, 5), at(1000, 9, 9)], {}, LAMP)).length, 1, "a day's silence is no gap: it speaks only when something changes");
    checkEq(chart([{ t: NOW - 7200, avg: 5, min: 5, max: 5, last: 5, lastT: NOW - 7200 }], {}, PUT_OUT).none, "There is not enough history yet to draw a line.", "a single reading is not a line, and it was logged");
}
{
    // A plug whose voltage stopped four weeks ago and whose power has not.
    const h = show(PLUG, reply([at(80000, 60, 60), at(1000, 64, 64)]), reply([], { before: { t: NOW - 28 * 86400, v: 246.5 } }));
    checkEq(h.volts.none, "Nothing was logged in the last 24 hours. The last reading was 246.5 V, 28 days ago.", "a voltage last sent four weeks ago is not drawn as today's");
    checkEq([runs(h.watts).length, corners(h.watts).pop()[0]], [1, NOW], "and its silence says nothing of the power");
}

// ── A plug that has stopped answering ──
{
    const h = show(DEAD, reply([], { before: { t: NOW - 26 * HOUR, v: 0 } }), reply([], { before: { t: NOW - 26 * HOUR, v: 250 } }));
    check(/250\.0 V, 26 hours ago/.test(h.volts.none), "silent since yesterday: no voltage up to now", h.volts.none);
    check(/0\.0 W, 26 hours ago/.test(h.watts.none), "nor power, though it was at nought", h.watts.none);
    const s = show(DEAD, reply([]), reply(every(86400, 10800, 250).concat([at(10800, 249, 248)]), { before: { t: START - 60, v: 250 } })).volts, c = corners(s), end = c[c.length - 1];
    checkEq(c[0][0], START, "one that stopped three hours ago: the line opens at the left");
    check(close(end[0], NOW - 10740), "and stops at its last reading", end);
    checkEq([s.last, s.lastAt], [248, NOW - 10740], "which is given its time");
    check(/ Its last reading was at \d{1,2}:\d\d[ap]m( yesterday)?\.$/.test(V.wattsWords(s, 5)), "in words", V.wattsWords(s, 5));
    checkEq([s.from / 1000, s.to / 1000], [START, NOW], "on the same 24 hours");
}
checkEq(chart([]).none, "There is not enough history yet to draw a line.", "nothing recorded and nothing before: it says so");

// ── A stretch it was not reporting for: neither figure for over an hour ──
{
    // Off the network from 23.7 hours ago until 12 minutes ago.
    const h = show(PLUG, reply([at(85440, 0, 0), at(480, 0, 0)], { before: { t: START - 900, v: 0 } }),
                         reply([at(85440, 240, 251.8), at(960, 248, 249), at(480, 249, 249)], { before: { t: START - 600, v: 252 } }));
    for (const [what, back] of [["volts", 960], ["watts", 480]]) {
        const r = runs(h[what]);
        checkEq(r.length, 2, `${what}: two stretches, not one line across a day of silence`);
        check(r[0][0][0] === START && r[0][r[0].length - 1][0] < NOW - 84900, `${what}: the first ends where it stopped`, r[0]);
        checkEq(r[1][r[1].length - 1][0], NOW, `${what}: the second runs to now`);
        check(r[1][0][0] >= NOW - 960 - 61 && r[1][0][0] <= NOW - back + 61, `${what}: from when it came back`, r[1][0]);
    }
    check(h.gap && /^A gap means the meter was not reporting/.test(V.GAP), "and the note says what a gap means");
    check(!show(PLUG, reply([at(7200, 5, 5)]), MAINS).gap, "which it leaves out when there is none");
    check(!show(LAMP, reply([at(80000, 5, 5), at(960, 5, 5)]), null).gap, "or no voltage to tell by");
    const v = runs(h.volts);
    checkEq([h.volts.low, h.volts.high], [240, 252], "its lowest and highest are of what was read");
    checkEq(v[0][v[0].length - 1][1], 251.8, "the first stretch ends on its last reading, not its minutes' average");
    checkEq(v[1][0][1], 248, "and the second starts on its own first, not on what was read before");
}
{
    const quiet = every(86400, 40000, 250).concat(every(30000, 0, 250));           // no voltage for nearly three hours
    const r = runs(show(PLUG, reply([at(80000, 5, 5), at(39000, 60, 60), at(36000, 70, 70), at(33000, 5, 5)]), reply(quiet)).volts);
    checkEq(r.length, 1, "a voltage that stood still while the power moved: the meter was there, and there is no gap");
    checkEq(runs(show(PLUG, reply([at(80000, 5, 5)]), reply(quiet)).watts).length, 2, "with the power still as well, there is one");
    const near = every(86400, 40000, 250);
    const back = wait => every(NOW - (near[near.length - 1].t + STEP + wait), 0, 250);
    checkEq(runs(show(PLUG, reply([]), reply(near.concat(back(3600)))).volts).length, 1, "an hour of silence is held across");
    checkEq(runs(show(PLUG, reply([]), reply(near.concat(back(3601)))).volts).length, 2, "a second more is a gap");
}
{
    // The power was logged a minute before the 24 hours began, the voltage three hours before.
    const h = show(PLUG, reply([], { before: { t: START - 60, v: 7 } }), reply(every(85000, 0, 250), { before: { t: START - 3 * HOUR, v: 230 } }));
    checkEq([corners(h.watts)[0][0], corners(h.volts)[0][0]], [START, START], "either figure shows it was there as the day began");
}
{
    // Back after six hours, drawing nothing as before, and not used until six hours later.
    const volts = reply(every(86400, 64800, 250).concat(every(43200, 0, 250)), { before: { t: START - 60, v: 250 } });
    const r = runs(show(PLUG, reply([at(82800, 0, 0), at(21600, 1800, 1800), at(20880, 0, 0)]), volts).watts);
    checkEq(r.length, 2, "a plug that comes back drawing what it drew before: still two stretches");
    const step = r[1].findIndex(p => p[1] === 1800);
    check(step > 0 && r[1].slice(0, step).every(p => p[1] === 0), "level at what it read, not a slope up to the next reading", r[1]);
    check(close(r[1][step - 1][0], r[1][step][0]), "until the moment that reading came", r[1]);
}
{
    // Silent as the 24 hours began.
    const late = { before: { t: START - 3 * HOUR, v: 230 } }, h = show(PLUG, reply([]), reply(every(80000, 0, 250), late));
    check(close(corners(h.volts)[0][0], NOW - 80000), "silent as the day began: the line starts with its first reading", corners(h.volts)[0]);
    check(h.volts.low >= 250, "and what it read before is not the day's lowest", h.volts.low);
    check(h.gap, "a day that begins in a gap has one");
}
{
    const blank = show(PLUG, reply([]), reply([{ t: NOW - 7200, avg: null }], { before: { t: NOW - 28 * 86400, v: 246.5 } }));
    check(blank.volts.none, "a stretch with no figure in it is not a reading");
    check(corners(show(PLUG, reply([at(7200, 5, 5), at(960, 9, 9)]), MAINS).volts).every((p, i, all) => !i || p[0] > all[i - 1][0]), "no two points of a line have one time, so the chart cannot turn them round");
}
done("meter: last logged");
