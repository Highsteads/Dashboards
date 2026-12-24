// Filename:    test_hub_saving_session_chip.mjs
// Description: Contract test for what Home says about an Octopus Saving
//              Session, a free hour or a Power Up. The hero chip went with the
//              new Home page (3.109.0): one still to come is a row in "Coming
//              up", one running is the notice above the answer. The rules the
//              chip held still hold: nothing when there is nothing, "not opted
//              in" said plainly, an unbooked free hour not shown (CliveS,
//              26-Sep-2026), an unknown kind quoted and escaped.
// Author:      CliveS & Claude Opus 5
// Date:        16-09-2026
// Version:     2.0 (22-12-2026: the new Home page)
//
// Run: node tests/test_hub_saving_session_chip.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { houseContext } from "./lib/home.mjs";

const NOW = Date.parse("2026-09-16T14:00:00Z");           // 3pm in the house
const H = 3600e3, iso = ms => new Date(ms).toISOString();
const sess = (from, to, extra = {}) => ({ upcoming: [{ id: 1, start: iso(NOW + from * H), end: iso(NOW + to * H),
    points: 82, direction: "TURN_DOWN", joined: true, capacity: null, ...extra }] });

function home(sessions, more = {}) {
    const h = houseContext(NOW);
    h.ctx.__SIGEN_DATA = Object.assign({ octopus_sessions: sessions }, more);
    h.ctx.__SIGEN_AT = NOW;
    h.run("renderComing([], Date.now()); renderBanner(Date.now());");
    const coming = h.el("s-coming"), banner = h.el("house-banner");
    return { coming: coming.hidden ? "" : coming.innerHTML, banner: banner.hidden ? "" : banner.innerHTML,
             tone: banner.className, href: banner.getAttribute("href") };
}
const both = x => x.coming + x.banner;

check("no payload says nothing", both(home(null)) === "");
check("an empty list says nothing", both(home({ upcoming: [] })) === "");
check("an ended session says nothing", both(home(sess(-3, -2))) === "");

let x = home(sess(2, 3));
check("one to come is in Coming up, with its end", /A Saving Session tonight until 6pm, and you have joined it\. It pays 10p a kWh extra\./.test(x.coming), x.coming);
check("at the time it starts", /<span class="d-dim">5pm<\/span>/.test(x.coming));
check("and nothing is shouted above the answer", x.banner === "");
x = home(sess(2, 3, { joined: false }));
check("not opted in is said", /You have not joined it\./.test(x.coming), x.coming);

x = home(sess(-0.5, 0.5));
check("a running one is the notice", /A Saving Session is running until 3:30pm\./.test(x.banner), x.banner);
check("as a warning, leading to Octopus sessions", /h-warn/.test(x.tone) && x.href === "sessions.html");
check("and is not repeated in Coming up", !/Saving Session/.test(x.coming));
check("running and not opted in says both", /running until 3:30pm, and you have not joined it/.test(home(sess(-0.5, 0.5, { joined: false })).banner));

x = home(sess(2, 3, { direction: "WEEKEND_HAPPY_HOUR", joined: true }));
check("a booked free hour is listed", /Free electricity tonight until 6pm\./.test(x.coming), x.coming);
check("an unbooked free hour is not (CliveS, 26-Sep-2026)", both(home(sess(2, 3, { direction: "WEEKEND_HAPPY_HOUR", joined: false }))) === "");
x = home({ upcoming: [sess(2, 3, { direction: "WEEKEND_HAPPY_HOUR", joined: true }).upcoming[0],
                      { ...sess(5, 6, { direction: "WEEKEND_HAPPY_HOUR", joined: true }).upcoming[0], id: 2 }] });
check("two free hours in one day are one row that gives both, so the later one is seen", /Free electricity tonight until 6pm and from 8pm to 9pm\./.test(x.coming), x.coming);

x = home(sess(2, 3, { direction: "<b>NEW</b>" }));
check("an unknown kind is quoted, not dropped, and escaped", x.coming.includes("&lt;b&gt;NEW&lt;/b&gt;") && !x.coming.includes("<b>NEW"), x.coming);
x = home(sess(-0.5, 0.5, { direction: "<img src=x>" }));
check("and escaped in the notice too", !x.banner.includes("<img src=x>") && x.banner.includes("&lt;img"), x.banner);

done();
