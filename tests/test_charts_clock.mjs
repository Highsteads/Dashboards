// Filename:    test_charts_clock.mjs
// Description: The charts' axis goes by the HOUSE's clock (F-198): on the days
//              of 23 and 25 hours, and with the page open on the other side of
//              the world. The house's own times come as "2026-10-25 01:30"
//              with no zone, and one of them happens twice in October.
//              Every part is run with the browser in London, in Asia/Kolkata
//              and in New York, and must come out the same.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_charts_clock.mjs   (exit 0 = pass)

import process from "node:process";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";
import { chartPage, clash, part, HOUR } from "./lib/charts.mjs";

const p2 = n => String(n).padStart(2, "0");
// every hour, or half hour, of a day in true time, with the house's own way of writing it
const halves = (from, n, offsets) => Array.from({ length: n }, (_, i) => { const t = from + i * HOUR / 2, d = new Date(t + offsets(t) * HOUR); return { t, at: `${d.toISOString().slice(0, 10)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` }; });
const LONDON = t => (t >= Date.UTC(2026, 2, 29, 1) && t < Date.UTC(2026, 9, 25, 1) ? 1 : 0), NEWYORK = t => (t >= Date.UTC(2026, 2, 8, 7) && t < Date.UTC(2026, 10, 1, 6) ? -4 : -5);
const bars = data => [{ kind: "bars", name: "Bought", colour: "--e-buy", data }];
const said = async p => { const out = []; await p.key(p.plot(), "Home"); for (let i = 0; i < Number(p.plot().getAttribute("aria-valuemax")); i++) { out.push(p.said().split(":").slice(0, -1).join(":")); await p.key(p.plot(), "ArrowRight"); } return out; };

for (const browser of ["Europe/London", "Asia/Kolkata", "America/New_York"]) {
    process.env.TZ = browser;
    checkIs(`\nthe browser really is in ${browser}`, new Date(Date.UTC(2026, 6, 1)).getTimezoneOffset(), { "Europe/London": -60, "Asia/Kolkata": -330, "America/New_York": 240 }[browser]);

    await part(`An ordinary day, with the browser in ${browser}`, async () => {
        const p = await chartPage({ width: 960 });
        p.show({ id: "c", name: "Today", x: { from: "2026-12-22 00:00", to: "2026-12-23 00:00" }, y: { unit: "kWh" }, marks: bars(halves(Date.UTC(2026, 11, 22), 48, LONDON).map(h => ({ at: h.at, v: 1 }))) });
        checkEq("the hours are the house's", p.along().filter(w => /midnight|noon|6/.test(w)), ["midnight", "6am", "noon", "6pm", "midnight"]);
        checkEq("and so is what is read", (await said(p)).filter((_, i) => i % 16 === 0), ["Midnight to 12:30am", "8am to 8:30am", "4pm to 4:30pm"]);
        p.show({ id: "d", name: "Two days", x: { from: Date.UTC(2026, 11, 21, 12), to: Date.UTC(2026, 11, 22, 14) }, marks: [{ kind: "line", name: "Level", data: [0, 6, 12, 18, 24].map(h => ({ at: Date.UTC(2026, 11, 21, 13 + h), v: h })) }] });
        checkEq("the days turn at the house's midnight", [p.words().filter(w => /day$/.test(w.word)).map(w => w.word), await said(p)], [["Yesterday", "Today"], ["Yesterday, 1pm", "Yesterday, 7pm", "Today, 1am", "Today, 7am", "Today, 1pm"]]);
    });

    await part(`The day of 25 hours, with the browser in ${browser}`, async () => {
        const p = await chartPage({ at: Date.UTC(2026, 9, 26, 12), width: 1200 }), all = halves(Date.UTC(2026, 9, 24, 23), 50, LONDON);
        checkEq("the house writes the same half hour twice", all.slice(2, 6).map(h => h.at.slice(11)), ["01:00", "01:30", "01:00", "01:30"]);
        const DC = p.win.DashChart.parts;
        checkEq("their order tells the two apart", DC.moments(all.map(h => h.at)), all.map(h => h.t));
        checkEq("also as ends, and with one left out between", DC.moments(["2026-10-25 01:30", "2026-10-25 01:00", null, "2026-10-25 02:00"]), [Date.UTC(2026, 9, 25, 0, 30), Date.UTC(2026, 9, 25, 1), null, Date.UTC(2026, 9, 25, 2)]);
        p.show({ id: "c", name: "The long day", x: { from: "2026-10-25 00:00", to: "2026-10-26 00:00" }, y: { unit: "kWh" }, marks: bars(all.map((h, i) => ({ at: h.at, v: 1 + i / 100 }))) });
        const b = p.bars(), step = b[1].l - b[0].l;
        check("fifty bars, each as wide as the next, none over another", b.length === 50 && b.every((x, i) => !i || Math.abs(x.l - b[i - 1].l - step) < .3), `${b.length} bars`);
        check("in the order they came", b.every((x, i) => !i || x.t <= b[i - 1].t + .11));
        checkEq("the second hour says that it is the second", (await said(p)).slice(1, 8), ["12:30am to 1am", "1am to 1:30am", "1:30am to 1am, when the clocks went back", "1am to 1:30am, when the clocks went back", "1:30am to 2am, when the clocks went back", "2am to 2:30am", "2:30am to 3am"]);
        checkEq("the words along it are the house's, midnight to midnight", [p.along()[0], p.along().includes("noon"), p.along().at(-1), clash(p.words(), 1200)], ["midnight", true, "midnight", null]);
        const noon = p.words().find(w => w.word === "noon"), wide = b.at(-1).r - b[0].l;
        check("noon stands at the thirteenth hour of twenty-five", Math.abs((noon.l + noon.r) / 2 - b[0].l - wide * 13 / 25) < 3);
        p.show({ id: "e", name: "Bands", x: { from: "2026-10-25 00:00", to: "2026-10-26 00:00" }, bands: [{ from: "2026-10-25 02:00", to: "2026-10-25 05:00", word: "Cheap" }], marks: [{ kind: "line", name: "Level", data: all.map(h => ({ at: h.at, v: 5 })) }] });
        const band = /M([\d.]+) [\d.]+H([\d.]+)/.exec(p.parts("band")[0].getAttribute("d")), left = p.lines()[0][0][0], hour = (p.lines()[0].at(-1)[0] - left) / 24.5;
        check("a band from 2am to 5am is three hours, and starts after the extra one", Math.abs(band[1] - left - hour * 3) < 1 && Math.abs(band[2] - left - hour * 6) < 1, `${band[1]} ${band[2]} ${hour}`);
        checkIs("with no gap where the clocks went back", p.lines().length, 1);
    });

    await part(`The day of 23 hours, with the browser in ${browser}`, async () => {
        const p = await chartPage({ at: Date.UTC(2026, 2, 30, 12), width: 1200 }), all = halves(Date.UTC(2026, 2, 29), 46, LONDON);
        p.show({ id: "c", name: "The short day", x: { from: "2026-03-29 00:00", to: "2026-03-30 00:00" }, y: { unit: "kWh" }, marks: bars(all.map(h => ({ at: h.at, v: 1 }))) });
        const b = p.bars(), step = b[1].l - b[0].l, end = b.at(-1).r + (step - (b[0].r - b[0].l)) / 2;
        check("forty-six bars that fill the axis", b.length === 46 && b.every((x, i) => !i || Math.abs(x.l - b[i - 1].l - step) < .3) && Math.abs(end - 1194) < 1, `${b.length} bars, to ${end}`);
        checkEq("1am is followed by 2am", (await said(p)).slice(1, 4), ["12:30am to 2am", "2am to 2:30am", "2:30am to 3am"]);
        check("and has no word on the axis", !p.along().includes("1am") && p.along().at(-1) === "midnight", p.along().join(" "));
        p.show({ id: "w", name: "A week of it", x: { from: "2026-03-26 00:00", to: "2026-04-02 00:00" }, marks: [{ kind: "line", name: "Level", data: Array.from({ length: 167 }, (_, i) => ({ at: Date.UTC(2026, 2, 26) + i * HOUR, v: i })) }] });
        const lines = p.parts("grid").map(e => /^M([\d.]+) [\d.]+V/.exec(e.getAttribute("d"))).filter(Boolean).map(m => Number(m[1])), wide = lines.slice(1).map((x, i) => x - lines[i]);
        check("in a week its own day is the narrow one", wide.length === 5 && wide[2] < wide[1] - 4 && Math.abs(wide[1] - wide[3]) < 1.6, wide.join(" "));
        checkEq("and every day has its name", p.along().map(w => w.slice(0, 3)), ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"]);
    });

    await part(`A house in New York, with the browser in ${browser}`, async () => {
        const p = await chartPage({ zone: "America/New_York", at: Date.UTC(2026, 10, 1, 18), width: 1200 }), all = halves(Date.UTC(2026, 10, 1, 4), 28, NEWYORK);
        p.show({ id: "c", name: "Today", x: { from: "2026-11-01 00:00", to: "2026-11-02 00:00" }, y: { unit: "kWh" }, now: { at: Date.now ? p.clock.now() : 0, word: "Now" }, marks: bars(all.map(h => ({ at: h.at, v: 1 }))) });
        checkEq("west of Greenwich too the order tells the two apart", p.win.DashChart.parts.moments(all.map(h => h.at)), all.map(h => h.t));
        checkEq("its own long day is right as well", (await said(p)).slice(2, 6), ["1am to 1:30am", "1:30am to 1am, when the clocks went back", "1am to 1:30am, when the clocks went back", "1:30am to 2am, when the clocks went back"]);
        const now = Number(/M([\d.]+)/.exec(p.parts("now")[0].getAttribute("d"))[1]), one = p.words().find(w => w.word === "1pm" || w.word === "noon");
        check("and now, 1pm there, is not at 6pm", Math.abs(now - (one.l + one.r) / 2) < (one.word === "noon" ? 60 : 4), `now at ${now}, ${one.word} at ${(one.l + one.r) / 2}`);
        checkIs("what is still to come is not missing", p.parts("lost").length, 0);
    });
}

await part("The hour that comes twice, before it has come and while it is here", async () => {
    process.env.TZ = "Asia/Kolkata";
    for (const [zone, start, offsets, back] of [["Europe/London", Date.UTC(2026, 9, 24, 23), LONDON, Date.UTC(2026, 9, 25, 1)], ["America/New_York", Date.UTC(2026, 10, 1, 4), NEWYORK, Date.UTC(2026, 10, 1, 6)]]) {
        const all = halves(start, 12, offsets), strings = all.map(h => h.at), moments = async now => (await chartPage({ zone, at: now })).win.DashChart.parts.moments;
        checkEq(`${zone}: in a plan made the evening before`, (await moments(back - 8 * HOUR))(strings), all.map(h => h.t));
        const here = all.filter(h => h.t <= back - HOUR / 2);
        checkEq("what was read in the first of the two hours, read in that hour", (await moments(back - HOUR / 4))(here.map(h => h.at)), here.map(h => h.t));
        const then = all.filter(h => h.t <= back + HOUR / 2);
        checkEq("and what was read in both, in the second", (await moments(back + HOUR * .75))(then.map(h => h.at)), then.map(h => h.t));
    }
});

await part("A house whose zone is not known", async () => {
    process.env.TZ = "Europe/London";
    const p = await chartPage({ zone: "" });
    p.show({ id: "c", name: "Today", x: { from: "2026-12-22 00:00", to: "2026-12-22 14:00" }, marks: [{ kind: "line", name: "Level", data: [{ at: "2026-12-22 06:00", v: 1 }, { at: "2026-12-22 08:00", v: 2 }] }] });
    checkIs("the browser's own clock is used, as on every page", p.said(), "8am: Level 2.00");
    p.win.INDIGO_CONFIG.serverUtcOffsetMin = 120;
    p.show({ id: "d", name: "Today", x: { from: Date.UTC(2026, 11, 22), to: Date.UTC(2026, 11, 22, 14) }, marks: [{ kind: "line", name: "Level", data: [{ at: Date.UTC(2026, 11, 22, 6), v: 1 }, { at: Date.UTC(2026, 11, 22, 8), v: 2 }] }] });
    checkIs("and what was not known then is not remembered", p.said(), "10am: Level 2.00");
});

done();
