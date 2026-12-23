// Filename:    test_energy_alert_bar.mjs
// Description: Node contract test for energy.html's alert bar. Extracts the
//              real updateAlerts() out of the shipped page and drives it
//              against a stub DOM, so this locks what ships rather than a copy.
//
//              THE BUG THIS PINS (found live 30-Jul-2026, screenshot from
//              CliveS's phone): the bar was written with `textContent`, while
//              the icons it prefixes come from DashIcons.svg() as MARKUP.
//              textContent escapes markup, so the page printed
//              `<svg class="dsh-icon" viewBox="0 0 24 24" ...>` across the
//              top in red instead of drawing a bolt.
//
//              It survived the v2.51.0 icon sweep — which explicitly audited
//              insertion points for this exact mistake — because EVERY branch
//              in this function is an exception state that had not occurred
//              since: no storm has hit, Modbus has not dropped, and the VPP
//              branch could not fire at all while the Axle feed was dead.
//              A latent render bug in an alert path is invisible precisely
//              when things are going well, which is why it wants a test and
//              not another read-through.
//
//              Three things are pinned, and the third is the one a naive fix
//              would break:
//                1. the icon arrives as a real <svg> element, not as text;
//                2. an unstyled/absent icon still renders its message;
//                3. API-supplied text (the event window, the storm level) is
//                   ESCAPED — switching to innerHTML without splitting icon
//                   from text would trade a cosmetic bug for an injection.
// Author:      CliveS & Claude Fable 5
// Date:        30-07-2026
// Version:     1.0
//
// Run: node tests/test_energy_alert_bar.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC  = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                       "Resources", "static", "pages", "energy.html");
const src  = fs.readFileSync(SRC, "utf8");

function grab(name) {
    const start = src.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`could not find function ${name} in energy.html`);
    let depth = 0, end = -1;
    for (let j = src.indexOf("{", start); j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}") { depth--; if (depth === 0) { end = j + 1; break; } }
    }
    return src.slice(start, end);
}

// ── stub DOM ───────────────────────────────────────────────────────────────
const bar = {
    id: "alert-bar", textContent: "", innerHTML: "", className: "",
    style: {},
};
globalThis.document = { getElementById: () => bar };
globalThis.window = globalThis;

// Stand-in for DashIcons: returns markup, exactly as the real one does.
const ICON = (n) => `<svg class="dsh-icon" data-n="${n}"><path d="M0 0"/></svg>`;
globalThis.DashIcons = { svg: ICON };

// savingSessionAlerts delegates the decision to DashCalc, so the REAL shared
// module is loaded here. A stub would let the page and the shared rule drift.
const require_ = createRequire(import.meta.url);
require_(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                   "Resources", "static", "pages", "energy-calc.js"));
// The page says its times through EnergyWords, so the real one is loaded.
require_(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                   "Resources", "static", "pages", "energy-words.js"));
// The page's esc() delegates to DashUI.esc (v3.25.0), so the real shared
// module is loaded too, for the same reason.
require_(path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents",
                   "Resources", "static", "pages", "dashboards-ui.js"));

// ── load the real functions ────────────────────────────────────────────────
// updateAlerts calls savingSessionAlerts, so that and its helpers have to come
// with it — a stub would let the two drift apart and this file would then be
// asserting against a banner the page does not have.
const code = [
    grab("esc"),
    grab("savingSessionAlerts"),
    grab("updateAlerts"),
    "const I = (n) => (window.DashIcons ? DashIcons.svg(n) : '');",
    "globalThis.updateAlerts = updateAlerts;",
].join("\n");
new Function(code)();

// ── assertions ─────────────────────────────────────────────────────────────
function reset() { bar.textContent = ""; bar.innerHTML = ""; bar.className = ""; bar.style = {}; }

const HEALTHY = { flags: { modbus_connected: true, import_active: false } };

// 1. VPP announced — the live case from the screenshot.
reset();
updateAlerts({ ...HEALTHY, vpp: { state: "announced", event_str: "19:00-20:00" } });
check("VPP announced renders an <svg> ELEMENT", bar.innerHTML.includes("<svg"), bar.innerHTML.slice(0, 80));
{
    const announced = bar.innerHTML;
    updateAlerts({ ...HEALTHY, vpp: { state: "pre_charging", event_str: "19:00-20:00" } });
    check("the half hour before it starts keeps the same line", bar.innerHTML === announced, bar.innerHTML.slice(0, 120));
    updateAlerts({ ...HEALTHY, vpp: { state: "announced", event_str: "19:00-20:00" } });
}
check("VPP announced does NOT escape the icon", !bar.innerHTML.includes("&lt;svg"), bar.innerHTML.slice(0, 80));
check("VPP announced says a grid event is coming", bar.innerHTML.includes("Grid event coming"));
check("VPP announced shows the window as a person says it", bar.innerHTML.includes("7pm to 8pm") && !/\d\d:\d\d/.test(bar.innerHTML));
check("bar is not written via textContent", bar.textContent === "", `textContent=${JSON.stringify(bar.textContent)}`);
check("VPP alone is not styled as a warning", bar.className === "");

// 2. VPP active.
reset();
updateAlerts({ ...HEALTHY, vpp: { active: true, state: "active", event_str: "19:00-20:00" } });
check("VPP active renders an <svg> ELEMENT", bar.innerHTML.includes("<svg"));
check("VPP active says the event is on now", bar.innerHTML.includes("Grid event on now"));
check("VPP active alone is amber, line and bar", bar.innerHTML.includes("ab-warn") && bar.className === "warn");

// 3. Storm + Modbus still drive the warn class.
reset();
updateAlerts({ ...HEALTHY, storm: { level: "yellow" } });
check("storm sets the warn class", bar.className === "warn");
check("storm renders an <svg> ELEMENT", bar.innerHTML.includes("<svg"));
reset();
updateAlerts({ flags: { modbus_connected: false } });
check("modbus loss tints the bar as a fault", bar.className === "bad");
check("modbus loss line is red", bar.innerHTML.includes('class="ab-msg ab-bad"'));

// 4. A line in the calm tone, with its icon.
reset();
updateAlerts({ flags: { modbus_connected: true, import_active: true } });
check("charging from the grid is said, calmly", bar.innerHTML.includes("Charging from the grid") && bar.className === "");

// 5. INJECTION: API text must be escaped. event_str comes straight off the
//    Axle payload, so it is not ours to trust.
reset();
updateAlerts({ ...HEALTHY, vpp: { state: "announced", event_str: '<img src=x onerror="alert(1)">' } });
check("API text is escaped, not executed", !bar.innerHTML.includes("<img"), bar.innerHTML.slice(0, 120));
check("API text is still readable when escaped", bar.innerHTML.includes("&lt;img"));

// 6. Nothing wrong → bar hidden AND cleared (a stale alert must not linger).
reset();
bar.innerHTML = "stale";
updateAlerts(HEALTHY);
check("healthy system hides the bar", bar.style.display === "none");
check("healthy system clears the bar", bar.innerHTML === "", JSON.stringify(bar.innerHTML));

// 7. 3.79.0: a booked free hour is good news, never the fault red.
reset();
updateAlerts({ ...HEALTHY, octopus_sessions: { upcoming: [{ id: 1, points: 72, direction: "WEEKEND_HAPPY_HOUR", joined: true, capacity: null,
    start: new Date(Date.now() + 3600e3).toISOString(), end: new Date(Date.now() + 7200e3).toISOString() }] } });
check("free hour line reads booked", /Free hour booked/.test(bar.innerHTML), bar.innerHTML.slice(0, 160));
check("free hour line is green", bar.innerHTML.includes("ab-good"));
check("free hour is not a fault", !bar.innerHTML.includes("ab-bad") && bar.className !== "bad");

done();
