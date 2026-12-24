// Filename:    tests/lib/battery-house.mjs
// Description: Battery plan and Battery health, run whole on a made-up house
//              (energy-house.mjs). open(page, house's options, more) gives the
//              stand-in page with
//                h        the house: h.src is what it answers, h.fails[what]
//                         ("live", "plan", "history") an answer in its place,
//                         h.asks(what) how often it was asked
//                turn(o)  the house as it is now, with other options
//                drawn()  the words on the picture
//                rows(s)  the facts of a card, by name
//              `list: false` keeps the devices to itself, `older` answers as a
//              plugin does that knows no parts.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0

import { openPage, read } from "./page.mjs";
import { house } from "./energy-house.mjs";

export const MIN = 60000;
export const NEVER = new Promise(() => {});
export const DOWN = { httpStatus: 502, error: "Sigenergy data API unavailable", detail: "<urlopen error [Errno 61] Connection refused>" };
/* The frame's word on what this house has, which the stand-in page leaves out. */
const FEATURES = `<script>window.DashFeatures = { sigenAbsent: name => { window.leaves = name; return !!window.INDIGO_CONFIG.absent; } };</script>`;
const what = b => (b.path === "status" ? "live" : b.path);

export async function open(page, options = {}, { fails = {}, list = true, older = false, config = {}, wait = 200, ...rest } = {}) {
    const h = { ...house(options), fails, asked: [] };
    const p = await openPage(page, { html: read(page).replace('<script src="dashboards-ui.js"></script>', m => m + FEATURES), at: h.now, ...rest,
        config: { sigenDeviceId: 900, serverTz: h.o.zone, ...config }, answer: (name, body) => {
            if (name !== "sigenApi") return 404;
            const q = what(body), s = h.src;
            h.asked.push([q, body]);
            if (h.fails[q]) return h.fails[q];
            if (q === "live") return older ? s.status : { stamp: "", whole: true, data: s.status };
            if (q === "plan") return s.plan || 404;
            return q === "history" ? { hours: body.query.hours, slots: s.slots } : 404;
        } });
    h.asks = q => h.asked.filter(a => a[0] === q).length;
    Object.assign(p, { h,
        async turn(o = {}) { Object.assign(h, house({ ...options, ...o, now: p.clock.now() })); if (list) await p.readings([h.src.device]); },
        says: () => [p.text("#ans-title"), p.text("#ans-line")], note: () => (p.one("#ans-note").hidden ? "" : p.text("#ans-note")),
        drawn: () => p.all("#level svg").map(x => x.textContent).join(" "),          // the words on the picture itself
        rows: s => Object.fromEntries(p.all(`${s} .d-kv`).map(r => r.querySelectorAll("span").map(x => x.words))),
        shown: s => p.has(s) && !p.one(s).hidden && !p.one("#parts").hidden,
        async hide(on) { p.doc.hidden = on; p.doc.visibilityState = on ? "hidden" : "visible"; p.doc.fire(p.doc, "visibilitychange", { bubbles: false }); await p.pass(1); } });
    if (list && p._draw) await p.readings([h.src.device]);
    if (wait) await p.pass(wait);
    return p;
}
