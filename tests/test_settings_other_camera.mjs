// Filename:    test_settings_other_camera.mjs
// Description: The Settings page's cameras and the "other" make (3.52.0). An
//              "other" camera saves the video address typed beside it and no
//              choice of picture, a Dahua or Hikvision camera saves its picture
//              and no address, and a camera with a login of its own in
//              Configure is not listed as waiting for approval of the shared
//              one. Since 3.115.0 it drives the page itself.
// Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (2.0)
// Date:        24-12-2026
// Version:     2.0
//
// Run: node tests/test_settings_other_camera.mjs   (exit 0 = pass)

import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { settings, FULL, EMPTY, clone } from "./lib/settings-house.mjs";

const MAKES = [{ id: "reolink", label: "Reolink", main: "rtsp://{host}:554/m", sub: "rtsp://{host}:554/s" }, { id: "dahua", label: "Dahua", main: "rtsp://{host}:554/M", sub: "rtsp://{host}:554/S" }];
/* A new camera typed in, then Save: {the camera sent, or what was said}. */
async function add(f, more) {
    const p = await settings(EMPTY, { reply: { cameraMakes: MAKES }, ...more });
    await p.press("#cameras .s-add");
    const li = p.rows("cameras")[0], at = c => li.querySelector(".c-" + c);
    for (const [k, v] of Object.entries(f)) await p.type(at(k), v);
    await p.save();
    return { p, li, at, cam: p.last() && p.last().cameras[0], said: p.bar() };
}
checkEq("an other camera saves its address and no picture", (await add({ host: "192.0.2.50", name: "Porch", vendor: "other", rtsp: "  rtsp://192.0.2.50:554/stream1 " })).cam,
        { vendor: "other", host: "192.0.2.50", name: "Porch", rtsp: "rtsp://192.0.2.50:554/stream1" });
checkEq("a known make with a blank box saves its picture and no address", (await add({ host: "192.0.2.1", name: "Front", stream: "main" })).cam, { vendor: "dahua", host: "192.0.2.1", name: "Front", stream: "main" });
checkEq("a known make with a typed address saves the address, which names its picture", (await add({ host: "192.0.2.2", name: "Drive", vendor: "reolink", stream: "main", rtsp: "rtsp://192.0.2.2:554/h265" })).cam,
        { vendor: "reolink", host: "192.0.2.2", name: "Drive", rtsp: "rtsp://192.0.2.2:554/h265" });
{
    const { said, at, p } = await add({ host: "192.0.2.50", name: "Porch", vendor: "other" });
    checkEq("an other camera with no address is refused in words", [said, p.saves().length], ["Not saved. The camera Porch needs its video address, as its make is not one the plugin knows.", 0]);
    check("and the box that needs it is open, marked and has the keyboard", at("rtsp").closest("details").open && at("rtsp").getAttribute("aria-invalid") === "true" && p.doc.activeElement === at("rtsp"));
}
for (const [f, said] of [[{ name: "Porch" }, "Not saved. The camera Porch has no address."], [{ host: "192.0.2.9" }, "Not saved. The camera at 192.0.2.9 has no name."]])
    checkEq(`a camera with only ${Object.keys(f)[0] === "name" ? "a name" : "an address"}`, [(await add(f)).said], [said]);
{
    const { at, p } = await add({ host: "10.0.0.9", name: "A", vendor: "reolink" });
    checkEq("the grey hint is the make's address for this camera and picture", at("rtsp").getAttribute("placeholder"), "rtsp://10.0.0.9:554/s");
    const F = p.win.SettingsForm;
    checkEq("for the full picture too, and none for a make it does not know", [F.makeAddress("reolink", "10.0.0.9", "main"), F.makeAddress("reolink", "", "main"), F.makeAddress("other", "10.0.0.9", "main")], ["rtsp://10.0.0.9:554/m", "", ""]);
}
{
    const p = await settings(Object.assign(clone(FULL), { cameras: [{ host: "192.0.2.21", name: "Porch", vendor: "somefuturemake" }] })), li = await p.openRow(p.rows("cameras")[0]);
    const v = li.querySelector(".c-vendor"), last = v.querySelectorAll("option").at(-1);
    checkEq("a saved make the page does not know is kept, not swapped for the first; Other is always offered, last", [v.value, last.value, last.textContent], ["somefuturemake", "other", "Other (type the address)"]);
    await p.type(li.querySelector(".c-name"), "X"); await p.save();
    checkEq("and saved so", p.last().cameras[0], { host: "192.0.2.21", name: "X", vendor: "somefuturemake" });
    const old = await settings(FULL, { reply: { cameraMakes: undefined } });
    checkEq("an older plugin falls back to the two makes it knew", old.win.SettingsForm.cameraMakes().map(m => m.id), ["dahua", "hikvision"]);
}
{
    const cams = Object.assign(clone(FULL), { cameras: ["192.0.2.1", "192.0.2.50", "192.0.2.51"].map((host, i) => ({ host, name: "Cam " + i, vendor: "dahua" })), mainCameras: [] });
    const waits = async reply => { const p = await settings(cams, { reply }); return [p.win.SettingsForm.waiting(), p.title(), !!p.el("cam-login-note")]; };
    checkEq("its own login means it is not waiting for approval", await waits({ cameraLoginHosts: ["192.0.2.1"], cameraOwnLoginHosts: ["192.0.2.50"] }), [["192.0.2.51"], "One camera is waiting for approval.", true]);
    checkEq("an older plugin that reports no own logins still works", await waits({ cameraLoginHosts: ["192.0.2.1"], cameraOwnLoginHosts: undefined }), [["192.0.2.50", "192.0.2.51"], "2 cameras are waiting for approval.", true]);
    checkEq("one that reports nothing says nothing", await waits({ cameraLoginHosts: undefined }), [[], "Everything here is saved.", false]);
    const p = await settings(cams, { reply: { cameraLoginHosts: ["192.0.2.1"], cameraOwnLoginHosts: ["192.0.2.50"] } });
    check("the camera's own row says so as well", /^Waiting for approval, /.test(p.rows("cameras")[2].querySelector(".s-says").textContent));
}
{
    const p = await settings(FULL), li = await p.openRow(p.rows("cameras")[0]), at = c => li.querySelector(".c-" + c);
    const off = () => at("stream").disabled;
    const seen = [off()];
    await p.type(at("rtsp"), "rtsp://192.0.2.21/x"); seen.push(off());
    await p.type(at("rtsp"), ""); seen.push(off());
    await p.type(at("vendor"), "other"); seen.push(off());
    checkEq("the picture is not to be chosen for a typed address or another make", seen, [false, true, false, true]);
}
check("the address in the help breaks where the line ends, and pushes nothing off a phone when the words are twice the size (eyes 11)",
      /\ncode\{overflow-wrap:anywhere\}/.test(fs.readFileSync(new URL("../Dashboards.indigoPlugin/Contents/Resources/static/pages/dashboards-blocks.css", import.meta.url), "utf8")));

done("cameras of every make");
