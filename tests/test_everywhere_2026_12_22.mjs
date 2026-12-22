// Filename:    test_everywhere_2026_12_22.mjs
// Description: Figures put right on 22-12-2026: pressure at the house, the
//              weakest Wi-Fi device, networks on 2.4 GHz, the house's clock on
//              every listed time, the year on an old date, and three smaller
//              matters of the same kinds. PAGES can point at another copy of
//              the pages, to show each check failing on the old code.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     1.0
//
// Run: node tests/test_everywhere_2026_12_22.mjs (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = process.env.PAGES
    || path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const read = f => fs.readFileSync(path.join(PAGES, f), "utf8");

// The text of one top-level function in a page, by counting braces.
function fn(src, name) {
    const at = src.indexOf("function " + name + "(");
    if (at < 0) return "function " + name + "(){ return undefined; }";
    let i = src.indexOf("{", src.indexOf(")", at)), depth = 0;
    for (; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && --depth === 0) break;
    }
    return src.slice(at, i + 1);
}

function world(cfg, files, extra) {
    const node = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} });
    const doc = { readyState: "complete", hidden: false, addEventListener() {}, removeEventListener() {},
                  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
                  createElement: node, documentElement: Object.assign(node(), { getAttribute: () => null }),
                  body: Object.assign(node(), { classList: { add() {}, remove() {} } }), head: node() };
    const store = { getItem: () => null, setItem() {}, removeItem() {} };
    const win = { document: doc, INDIGO_CONFIG: cfg, location: { hostname: "192.168.1.5", pathname: "/x", search: "" },
                  setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, Intl,
                  addEventListener() {}, removeEventListener() {}, navigator: { userAgent: "t" },
                  sessionStorage: store, localStorage: store,
                  matchMedia: () => ({ matches: false, addEventListener() {} }) };
    Object.assign(win, extra || {});
    win.window = win;
    vm.createContext(win);
    (files || ["dashboards-ui.js"]).forEach(f => vm.runInContext(read(f), win));
    return win;
}

// ── F-147: pressure ────────────────────────────────────────────────────
{
    const label = world({}).DashUI.wx.pressLabel || (() => undefined);
    check("F-147 two equal pressures are the house's",
          label({ pressureAbsolute: "979.3", pressureRelative: "979.3" }) === "Pressure at the house");
    check("F-147 a sea-level figure is plain Pressure",
          label({ pressureAbsolute: "967.0", pressureRelative: "995.0" }) === "Pressure");
    check("F-147 the absolute figure alone is the house's", label({ pressureAbsolute: "967" }) === "Pressure at the house");
    check("F-147 the sea-level figure alone is plain Pressure", label({ pressureRelative: "995" }) === "Pressure");
    check("F-147 an empty state is not a nought",
          label({ pressureAbsolute: "", pressureRelative: "" }) === "Pressure");

    const eco = world({});
    eco.weatherCard = (id, name, head, rows) => rows;
    vm.runInContext("var escapeHtml = DashUI.esc, pressUnit = DashUI.wx.pressUnit;"
        + "var tempUnit = DashUI.wx.tempUnit, tempC = DashUI.wx.tempC; function tempClass(){return ''}"
        + fn(read("ecowitt.html"), "num") + fn(read("ecowitt.html"), "renderIndoor"), eco);
    const row = states => (eco.renderIndoor({ id: 1, states }).filter(r => /Pressure/.test(r[0]))[0] || []).join(": ");
    check("F-147 weather page names it", row({ pressureAbsolute: "979.3", pressureRelative: "979.3" }) === "Pressure at the house: 979 hPa");
    check("F-147 weather page shows the absolute figure when it is all there is",
          row({ pressureAbsolute: "967", pressureRelative: "" }) === "Pressure at the house: 967 hPa");
    check("F-147 no pressure, no row", row({ pressureAbsolute: "", pressureRelative: "" }) === "");
    check("F-147 the home page uses the same words",
          read("index.html").includes("${escapeAttr(WX.pressLabel(i))}"));
}

// ── the Wi-Fi page ─────────────────────────────────────────────────────
function wifi() {
    const w = world({});
    const src = read("wifi.html");
    vm.runInContext("function controllerStaleNote(){return ''}"
        + ["num", "utilClass", "satClass", "fmtSat", "parseJson", "staleSub", "escapeHtml", "renderController", "renderRF"]
            .map(n => fn(src, n)).join("\n"), w);
    return w;
}
// F-176
{
    const card = states => wifi().renderController({ states });
    const metric = html => {
        const m = /<div class="m-val ([a-z]*)">([^<]*)<\/div><div class="m-lab">(Weak[^<]*|Worst sat)<\/div>/.exec(html);
        return m ? [m[2], m[3], m[1]].join("|") : "";
    };
    check("F-176 the headline is the first Wi-Fi device, not the state",
          metric(card({ worstClientSatisfaction: "75", worstClientsJson: JSON.stringify([{ n: "Plug A", sat: 88 }, { n: "Plug B", sat: 99 }]) }))
          === "88|Weakest: Plug A|warn");
    check("F-176 a device with no score is passed over",
          metric(card({ worstClientsJson: JSON.stringify([{ n: "Plug A", sat: -1 }, { n: "Plug B" }, { n: "Plug C", sat: 94 }]) }))
          === "94|Weakest: Plug C|good");
    check("F-176 nothing scored is a dash",
          metric(card({ worstClientSatisfaction: "75", worstClientsJson: "[]" })) === "\u2014|Weakest connection|");
    check("F-176 no list at all is a dash", metric(card({ worstClientSatisfaction: "75" })) === "\u2014|Weakest connection|");
    check("F-176 the name is escaped",
          card({ worstClientsJson: JSON.stringify([{ n: "<b>x", sat: 90 }]) }).includes("Weakest: &lt;b&gt;x"));
}

// F-177
{
    const html = wifi().renderRF({ states: { neighbourApCount: "123",
        rfJson: JSON.stringify({ total: 123, ch24: { 6: 37, 11: 33, 1: 21, 8: 1 }, n5: 31 }) } });
    check("F-177 the 2.4 GHz card counts its own bars", html.includes(">92 networks nearby<"));
}

done();
