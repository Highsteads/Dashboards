// Filename:    test_solar_card_split.mjs
// Description: Solar and weather keep separate places and separate
//              destinations (v2.98.0: tapping the day's generation opened the
//              WEATHER page). On the new Home page (3.109.0) solar is a line
//              of "Power now", which leads to Energy, and Weather is its own
//              section leading to the weather station. Each draws itself and
//              hides itself, with neither depending on the other.
// Author:      CliveS & Claude Opus 5
// Date:        02-09-2026
// Version:     2.0 (22-12-2026: the new Home page)
//
// Run: node tests/test_solar_card_split.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { houseContext } from "./lib/home.mjs";

const h = houseContext(Date.now());
const power = () => h.el("s-power"), weather = () => h.el("s-weather");
h.ctx.__D = [{ id: 900, lastChanged: "", states: { pvPowerWatts: "1200", homePowerWatts: "400", batterySoc: "50" } }];

h.run("renderPower(__D, Date.now())");
check("solar is on Power now, which leads to Energy",
      /Solar now/.test(power().innerHTML) && /href="energy\.html"/.test(power().innerHTML) && !power().hidden);
check("Power now does not lead to the weather page", !/ecowitt/.test(power().innerHTML));
check("and it drew without the weather being there", weather().innerHTML === "");

h.run("renderWeather({ tempText: '4\\u00b0', sky: '', wind: '', rain: '', sunrise: '', sunset: '', feels: '', humidity: '', uv: '', stale: '', sourceNote: '', source: 'station' })");
check("the weather goes to the weather page", /href="ecowitt\.html"/.test(weather().innerHTML) && !weather().hidden);
check("and holds no solar figure", !/Solar/.test(weather().innerHTML));

h.run("renderPower([], Date.now())");
check("no inverter hides the whole of Power now, not just its contents", power().hidden);
check("and leaves the weather alone", !weather().hidden);
h.run("renderWeather(null)");
check("no weather hides its section", weather().hidden);

done();
