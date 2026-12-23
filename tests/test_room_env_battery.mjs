// Filename:    test_room_env_battery.mjs
// Description: Contract test for the battery figure of a sensor on a room's
//              page (3.73.1), in its row and in its sheet.
//
//              THE RULE: a battery state of 0 is not a reading. Zigbee2MQTT
//              Bridge seeds the state to 0 until the sensor first reports, so
//              a newly paired sensor once read "0%" in its row and "Battery 0%"
//              in its details. A figure shows only once one has been sent, and
//              a real one that is low says what to do.
//
//              3.110.0: read off the page that is drawn, row and sheet alike.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     2.0
//
// Run: node tests/test_room_env_battery.mjs   (exit 0 = pass)

import { check, checkEq, done } from "./lib/check.mjs";
import { openRoom } from "./lib/room_house.mjs";
import { sensor } from "./lib/controls.mjs";

const p = await openRoom({ sensors: [1] }, []);
/** The row of a temperature sensor with these states, and what its sheet says of the battery. */
async function shown(states) {
    await p.pass(16000);
    await p.readings([sensor(1, "Hall Temperature And Humidity Sensor", null, states, { supportsOnState: false })]);
    const row = p.one('[data-dsh-act-key="device:1"]');
    await p.press(row.querySelector(".d-i"));
    const kv = p.all("#details-now .d-kv").map(k => k.querySelectorAll("span").map(x => x.words)).filter(k => k[0] === "Battery");
    await p.press(p.one("#details").querySelector("button"));
    return { row: row.words, red: row.querySelectorAll(".d-bad").map(e => e.words).join(), sheet: kv.length ? kv[0][1] : "" };
}

console.log("the battery figure of a sensor");

const fresh = await shown({ temperature: 20.0, humidity: 52.0, battery: 0, "battery.ui": "Mains" });
check("the temperature and the humidity are shown", /20\.0\u00b0/.test(fresh.row) && /52%/.test(fresh.row), fresh.row);
check("a sensor that has never reported its battery shows no figure for it", !/battery/i.test(fresh.row) && !/\b0%/.test(fresh.row), fresh.row);
checkEq("nor does its sheet", fresh.sheet, "");
for (const [what, states] of [["the string 0", { battery: "0" }], ["no battery state", {}], ["text", { battery: "abc" }]]) {
    const s = await shown({ temperature: 20, humidity: 52, ...states });
    check(`${what} is not a reading either`, !/battery/i.test(s.row) && s.sheet === "", s.row + " / " + s.sheet);
}
const full = await shown({ temperature: 19.5, humidity: 60, battery: 100 });
check("a real one is shown, quietly", /Battery 100%/.test(full.row) && full.red === "", full.row);
checkEq("in the sheet too", full.sheet, "100%");
checkEq("a percentage sent as text is read", (await shown({ temperature: 19.5, humidity: 60, battery: "87" })).sheet, "87%");
const low = await shown({ temperature: 19.5, humidity: 60, battery: 14 });
check("a low one is in red, with what to do", /Battery 14%\. Change it soon\./.test(low.red), low.red);
checkEq("in the sheet too", low.sheet, "14%. Change it soon");
check("1% is a reading", /1%/.test((await shown({ temperature: 19.5, humidity: 60, battery: 1 })).red));

done();
