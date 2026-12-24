// Filename:    test_hub_vpp_rows.mjs
// Description: The Energy card's two grid-event rows left Home with the card
//              (3.109.0). A running event is now the notice above the answer,
//              an announced one a row in Coming up, and what has been earned
//              is on Paid on top. Kept from the old rules: nothing is
//              claimed on a quiet day or when the API cannot be reached, and
//              the window's words are escaped wherever they are drawn.
// Author:      CliveS & Claude Opus 5
// Date:        22-09-2026
// Version:     2.0 (22-12-2026: the new Home page)
//
// Run: node tests/test_hub_vpp_rows.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { houseContext, pageSource } from "./lib/home.mjs";

const NOW = Date.parse("2026-09-16T14:00:00Z");

function home(vpp, age = 0) {
    const h = houseContext(NOW);
    h.ctx.__SIGEN_DATA = vpp === null ? {} : { vpp };
    h.ctx.__SIGEN_AT = NOW - age;
    h.run("renderComing([], Date.now()); renderBanner(Date.now());");
    const c = h.el("s-coming"), b = h.el("house-banner");
    return { coming: c.hidden ? "" : c.innerHTML, banner: b.hidden ? "" : b.innerHTML, tone: b.className, href: b.getAttribute ? b.getAttribute("href") : b.href };
}
const both = x => x.coming + x.banner;
// Five hours ahead, at 8pm in the house, as SigenEnergyManager reports it.
const soon = (event_str, hours = 1) => ({ state: "announced", active: false, event_str, next_event: Object.assign(
    { start_utc: "2026-09-16T19:00:00+00:00", seconds_until_start: 5 * 3600 },
    hours ? { end_utc: `2026-09-16T${19 + hours}:00:00+00:00`, seconds_until_end: (5 + hours) * 3600 } : {}) });

check("a quiet day says nothing about grid events", both(home({ state: "idle", active: false, event_str: "", api_status: "OK" })) === "");
check("an unreachable API is not reported as nothing scheduled", !/none announced/i.test(both(home({ state: "idle", api_status: "error: timeout" }))));
check("no VPP block says nothing", both(home(null)) === "");

let x = home({ state: "active", active: true, event_str: "20:00-21:00" });
check("a running window is the notice, with its times", /A grid event is running: 20:00-21:00\./.test(x.banner), x.banner);
check("which leads to Paid on top, that says what it is", x.banner.includes("sessions.html") || x.href === "sessions.html", x.banner + x.href);
check("and it is a warning", /h-warn/.test(x.tone));
x = home(soon("20:00-21:00"));
check("an announced one is in Coming up with its window",
      /<span class="d-dim">8pm<\/span><div>A grid event tonight until 9pm\./.test(x.coming), x.coming);
check("an announced one raises no notice", x.banner === "");
check("with no end known it stops there", /A grid event tonight\.</.test(home(soon("", 0)).coming), home(soon("", 0)).coming);

check("the running window is escaped", !home({ active: true, event_str: "<img src=x>" }).banner.includes("<img src=x>"));
check("the announced window is escaped", !home(soon("<img src=x>")).coming.includes("<img src=x>"));
check("an old status raises no notice", home({ active: true, event_str: "" }, 121000).banner === "");

check("earnings are on Paid on top, not Home", /lifetime_gbp/.test(pageSource("sessions-view.js")) && !/lifetime_gbp/.test(pageSource() + pageSource("home-view.js")));

done();
