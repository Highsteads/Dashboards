// Filename:    test_energy_feed_page.mjs
// Description: energy-feed.js, the pages' side of the energy replies (F-045):
//              it asks with the stamp it holds, puts what has changed over its
//              copy, and takes the whole reply of a plugin without parts.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const Feed = createRequire(import.meta.url)(path.join(HERE, "../Dashboards.indigoPlugin/Contents/Resources/static/pages/energy-feed.js"));
let n = 0, bad = 0;
const check = (what, ok, more) => { n++; if (!ok) { bad++; console.log("  FAIL " + what + (more ? "  — " + more : "")); } };
const says = v => JSON.stringify(v);

// A plugin that answers from a list, and what it was asked.
function house(...answers) {
  const asked = [];
  return { asked, feed: Feed.open({ message: async (name, body, how) => {
    asked.push({ name, body, how });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return typeof a === "function" ? a(body) : a;
  } }) };
}

let h = house({ stamp: "r.live.1", whole: true, data: { battery: { soc_pct: 60 }, solar: { power_w: 500 }, storm: { level: "none" } } },
              { stamp: "r.live.2", data: { battery: { soc_pct: 61 } }, gone: ["storm"] },
              { stamp: "r.live.3", same: true });
let a = await h.feed.live({ pendingMs: 4000 }), b = await h.feed.live(), c = await h.feed.live();
check("the first ask holds no stamp and names its part", h.asked[0].name === "sigenApi" && h.asked[0].body.have === "" && h.asked[0].body.part === "live"
      && h.asked[0].body.path === "status" && h.asked[0].how.pendingMs === 4000, says(h.asked[0]));
check("the whole answer is the copy", a.data.battery.soc_pct === 60 && a.same === false && a.at > 0);
check("the next ask holds its stamp", h.asked[1].body.have === "r.live.1" && h.asked[2].body.have === "r.live.2");
check("what changed goes over it, what went is gone", b.data.battery.soc_pct === 61 && !("storm" in b.data) && b.data.solar.power_w === 500, says(b.data));
check("a block that did not change is the same object, and the old copy is left as it was", b.data.solar === a.data.solar && b.data !== a.data && a.data.storm.level === "none");
check("nothing changed: said so, with the same figures and a new time", c.same === true && c.data === b.data && c.at >= b.at);
check("the last answer can be read without asking", h.feed.last("live") === c && h.feed.last("economics") === null && h.asked.length === 3);

h = house({ stamp: "r.economics.4", whole: true, data: { today: { net_today_gbp: -1 } } }, { stamp: "r.octopus_sessions.4", whole: true, data: { token_balance: 3 } });
check("the money and the sessions are parts of their own", (await h.feed.economics()).data.today.net_today_gbp === -1
      && (await h.feed.sessions()).data.token_balance === 3 && h.asked[1].body.part === "octopus_sessions" && h.asked[1].body.have === "");

// The minute after an update: the plugin that still runs knows no parts and sends SigenEnergyManager's reply as it is.
const whole = { battery: { soc_pct: 70 }, economics: { today: { net_today_gbp: -2 } }, octopus_sessions: { token_balance: 5 } };
h = house(whole, whole, whole, { hours: 24, slots: [] }, { days: 30, records: [{ date: "2026-03-01" }] });
a = await h.feed.live();
check("an older plugin's whole status is the live part", a.data.battery.soc_pct === 70 && a.stamp === "" && a.older === true);
check("and its blocks are the other parts", (await h.feed.economics()).data.today.net_today_gbp === -2 && (await h.feed.sessions()).data.token_balance === 5);
a = await h.feed.history(24, ["pv_kwh"]);
check("its half hours come without word of what is missing", a.data.hours === 24 && a.missing === undefined && says(h.asked[3].body.query) === '{"hours":24}');
a = await h.feed.daily(["pv_kwh"], [[0, 6], [364, 370]]);
check("its days go by query.days, as far back as is asked for", h.asked[4].body.query.days === 371 && a.data.records.length === 1);

h = house({ stamp: "x1", whole: true, data: { hours: 24, slots: [1, 2] }, missing: [{ at: 1, minutes: 40 }] }, { stamp: "x1", same: true },
          { stamp: "x2", whole: true, data: { hours: 24, slots: [1, 2, 3] }, missing: [] });
a = await h.feed.history(24, ["pv_kwh", "home_kwh"]); b = await h.feed.history(24, ["pv_kwh", "home_kwh"]); c = await h.feed.history(24, ["pv_kwh", "home_kwh"]);
check("what stands beside the figures is kept with them", a.missing[0].minutes === 40 && b.missing[0].minutes === 40 && b.same && c.missing.length === 0 && !c.same && c.data.slots.length === 3);

// Another run of the plugin, or an answer that does not add up.
h = house({ stamp: "r.live.9", data: { battery: {} } }, { stamp: "r.live.9", whole: true, data: { battery: { soc_pct: 40 } } });
a = await h.feed.live();
check("changes to a copy it does not hold: the whole is asked for", a.data.battery.soc_pct === 40 && h.asked.length === 2 && h.asked[1].body.have === "");
h = house({ stamp: "q", same: true }, { stamp: "q", same: true });
let said = await h.feed.live().then(() => "", e => e.message);
check("and only once", /did not add up/.test(said) && h.asked.length === 2, said);

h = house({ stamp: "r.live.1", whole: true, data: { battery: { soc_pct: 50 } } }, new Error("no answer from the plugin (timed out)"), { stamp: "r.live.3", same: true });
await h.feed.live(); said = await h.feed.live().then(() => "", e => e.message);
check("a failed ask says why and costs nothing", /timed out/.test(said) && h.feed.last("live").data.battery.soc_pct === 50);
check("the next goes on from the same stamp", (await h.feed.live()).data.battery.soc_pct === 50 && h.asked[2].body.have === "r.live.1");
said = await house(null).feed.live().then(() => "", e => e.message);
check("no answer at all is a failure in words", /no figures/.test(said), said);

const z = gzipSync(JSON.stringify({ data: { battery: { soc_pct: 33 } } })).toString("base64");
h = house({ stamp: "r.live.1", whole: true, z });
check("a long answer comes packed", (await h.feed.live()).data.battery.soc_pct === 33 && h.asked[0].body.pack === true);
h = house({ stamp: "r.live.1", whole: true, z: "AAAA" }, { stamp: "r.live.1", whole: true, data: { battery: { soc_pct: 34 } } });
said = await h.feed.live().then(() => "", e => "failed");
check("one that cannot be unpacked is a failure, and the next ask is for the whole", said === "failed" && (await h.feed.live()).data.battery.soc_pct === 34 && h.asked[1].body.have === "");

h = house(() => new Promise(r => setTimeout(() => r({ stamp: "s", whole: true, data: { a: 1 } }), 20)));
[a, b] = await Promise.all([h.feed.live(), h.feed.live()]);
check("two who ask at once share one question", h.asked.length === 1 && a === b);

console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} passed`);
process.exit(bad ? 1 : 0);
