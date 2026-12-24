// Filename:    tests/lib/charts.mjs
// Description: A chart in a stand-in page (lib/page.mjs), and the means to ask
//              what was drawn: the words with the room they take, the lines as
//              the points they go through, the bars as boxes, the read-out.
//              Every figure in these tests is made up.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage } from "./page.mjs";
import { check } from "./check.mjs";

const HTML = '<!DOCTYPE html><html><head></head><body><p id="other">Other</p><div id="card"><div id="box"></div></div><div id="box2"></div>' +
    '<script src="dashboards-ui.js"></script><script src="dashboards-charts.js"></script></body></html>';
const nums = s => (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const plain = el => el.outerHTML.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/* chartPage({ zone, at, width, px }): the house's zone, the time it is, how
   wide the box stands and how big the reader's smallest words are. */
export async function chartPage({ zone = "Europe/London", at = Date.UTC(2026, 11, 22, 14, 38), width = 900, px = 12 } = {}) {
    const p = await openPage("a chart", { html: HTML, config: { serverTz: zone }, at, width }), box = p.one("#box");
    const page = Object.assign(p, {
        px, box, plain,
        show: (spec, into = box) => { p.win.DashChart.show(into, spec); return page; },
        plot: () => p.one("#box .d-ch-plot"),
        svg: () => p.one("#box .d-ch-svg"),
        parts: cls => p.all(`#box .d-ch-svg .${cls}`),
        // every word in the picture: { word, l, r, t, b }
        words: () => p.all("#box .d-ch-svg text").map(e => {
            const word = plain(e), l = Number(e.getAttribute("x")), y = Number(e.getAttribute("y"));
            return { word, l, r: l + word.length * page.px * .56, t: y - page.px * .75, b: y + page.px * .2, y };
        }),
        // the words along the bottom, and those up the side from the foot
        along: () => { const all = page.words(), low = Math.max(...all.map(w => w.y)); return all.filter(w => Math.abs(w.y - low) < 2).sort((a, b) => a.l - b.l).map(w => w.word); },
        up: () => { const lines = [...page.parts("grid"), ...page.parts("base")].map(e => nums(e.getAttribute("d"))).filter(d => d.length === 3), left = Math.min(...lines.map(d => d[0]));
            return page.words().filter(w => w.r <= left && lines.some(d => Math.abs(d[1] - (w.y - page.px * .355)) < 1.2)).sort((a, b) => b.y - a.y).map(w => w.word); },
        // the points a line goes through, one list for each unbroken piece
        lines: () => page.parts("line").map(e => { const n = nums(e.getAttribute("d").replace(/h\.01$/, "")); return n.filter((_, i) => i % 2 === 0).map((x, i) => [x, n[i * 2 + 1]]); }),
        // each bar as a box: { l, r, t, b, colour }
        bars: () => page.parts("fill").flatMap(e => e.getAttribute("d").split("z").filter(Boolean).map(d => {
            let x = 0, y = 0; const xs = [], ys = [];
            for (const [, c, v] of d.matchAll(/([MVHq])([^MVHq]*)/g)) { const n = nums(v);
                if (c === "M") { x = n[0]; y = n[1]; } else if (c === "V") y = n[0]; else if (c === "H") x = n[0]; else { x += n[2]; y += n[3]; }
                xs.push(x); ys.push(y); }
            return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys), colour: /--k:var\((--[\w-]+)\)/.exec(e.getAttribute("style"))[1] };
        })),
        // where a level line stands, by its figure up the side
        // (where the axis says it twice, above and below nought, the one above)
        levelOf: word => Math.min(...page.words().filter(w => w.word === word).map(w => w.y)) - page.px * .355,
        // the read-out, without the room it keeps for the widest value
        reading: () => { if (!p.one("#box .d-ch-top").classList.contains("on")) return null; const el = p.one("#box .d-ch-out"); return el.outerHTML.replace(/<i>[^<]*<\/i>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); },
        said: () => page.plot().getAttribute("aria-valuetext"),
        none: () => { const e = p.one("#box .d-ch-none"); return e.hidden ? null : plain(e); },
        async mouse(x, type = "pointermove") { p.doc.fire(page.plot(), type, { pointerType: "mouse", clientX: x, clientY: 10, button: 0 }); await p.pass(0); return page.reading(); },
        async finger(x, type) { p.doc.fire(page.plot(), type, { pointerType: "touch", clientX: x, clientY: 10, button: 0 }); await p.pass(0); return page.reading(); },
        async rows() { const f = p.one("#box .d-ch-fold"); f.setAttribute("open", ""); p.doc.fire(f, "toggle", { bubbles: false }); return p.all("#box .d-ch-rows tr").map(tr => tr.children.map(plain)); },
    });
    p.win.getComputedStyle = () => ({ fontSize: page.px + "px", getPropertyValue: () => "" });
    return page;
}

/* Two words over each other, or one over an edge of the picture: { word, ... } or null. */
export function clash(words, width) {
    for (const [i, a] of words.entries()) {
        if (a.l < -.6 || a.r > width + .6) return `"${a.word}" goes over the edge`;
        for (const b of words.slice(i + 1)) if (a.l < b.r - .3 && b.l < a.r - .3 && a.t < b.b && b.t < a.b) return `"${a.word}" lies over "${b.word}"`;
    }
    return null;
}

export async function part(title, fn) {
    console.log("\n" + title);
    try { await fn(); } catch (e) { check("the part ran", false, e && (e.stack || "").split("\n").slice(0, 3).join(" ")); }
}
export const HOUR = 3600000;
