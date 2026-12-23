// Filename:    test_device_list_page.mjs
// Description: The page's side of the device list (dashboard.js). The replies
//              that the plugin's own module makes are played to the real
//              IndigoAPI, and its list must be the plugin's after each (F-190).
//              The list the tab keeps (F-189): drawn at once and marked, with
//              no reading for a door, a window or a lock; never for another
//              day, key, guest or version; and what a page has to go on when
//              no answer comes. And that a command outlives its page.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0
//
// Run: node tests/test_device_list_page.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { PAGES, read } from "./lib/page.mjs";
import { check, checkEq, checkIs, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STORY = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "device_list_replies.json"), "utf8"));
const SRC = read("dashboard.js");
const ITEM = "dash_list";
const turn = () => new Promise(r => setImmediate(r));
const DAY = Date.UTC(2026, 11, 23, 7, 54, 0);

// A tab's storage. `room` is the most it takes.
function tab(room = 5e6) {
    const held = new Map();
    return { held, writes: 0, getItem: k => held.has(k) ? held.get(k) : null,
             setItem(k, v) { this.writes++; if (v.length > room) throw new Error("QuotaExceededError"); held.set(k, String(v)); },
             removeItem: k => { held.delete(k); } };
}

// One page: the real dashboard.js, a clock the test turns, and a house that
// answers with answer(ask, url). undefined is a house that does not answer.
function open({ clock = { now: DAY }, storage = tab(), page = "room", key = "key-one", guest = "", build = "3.110.0",
                frame = true, unpack = true, gate = null, answer }) {
    const timers = new Set(), asked = [], said = [], on = {};
    const listen = (t, f) => { (on[t] = on[t] || []).push(f); };
    const later = (fn, ms, every) => { const t = { fn, at: clock.now + ms, every }; timers.add(t); return t; };
    class Clock extends Date {
        constructor(...a) { if (a.length) super(...a); else super(clock.now); }
        static now() { return clock.now; }
    }
    const document = { hidden: false, getElementById: id => id === "dash-nav" && frame ? {} : null,
                       addEventListener: listen, removeEventListener: (t, f) => { on[t] = (on[t] || []).filter(x => x !== f); } };
    const local = tab();
    if (guest) local.setItem("dash_guest", guest);
    else local.setItem("indigo_config", JSON.stringify({ apiKey: key, baseURL: "x" }));
    const ctx = {
        window: { DASHBOARDS_BUILD: build, DashGate: gate, addEventListener: listen,
                  DashUI: { serverNow: ms => ({ ymd: new Date(ms).toISOString().slice(0, 10) }), noteOpenSince() {} },
                  DashNav: { live: (id, state) => said.push([id, state]) } },
        document, location: { protocol: "http:", hostname: "192.0.2.1", pathname: `/public/dashboards/${page}.html` },
        localStorage: local, sessionStorage: storage, console: { warn() {} }, Promise, JSON, Date: Clock, AbortController, atob,
        setTimeout: (fn, ms) => later(fn, ms), clearTimeout: t => { timers.delete(t); },
        setInterval: (fn, ms) => later(fn, ms, ms), clearInterval: t => { timers.delete(t); },
        fetch: async (url, opts = {}) => {
            const u = new URL(url, "http://192.0.2.1"), ask = opts.body ? JSON.parse(opts.body) : Object.fromEntries(u.searchParams);
            asked.push({ url: u.pathname, ask, opts });
            await turn();
            const got = answer ? answer(ask, u.pathname) : undefined;
            if (got === undefined) throw new Error("no answer");
            const status = got && got.httpStatus || 200, text = JSON.stringify(got && got.httpStatus ? got.body || null : got);
            const r = { ok: status < 300, status, headers: { get: () => "application/json" }, json: async () => JSON.parse(text) };
            r.clone = () => r;
            return r;
        },
        ...(unpack ? { DecompressionStream, Blob, Response } : {}),
    };
    vm.createContext(ctx);
    vm.runInContext(SRC + "\n;globalThis.__t = { IndigoAPI, store: _INDIGO_STORE };", ctx);
    const { IndigoAPI, store } = ctx.__t;
    const api = new IndigoAPI(guest ? { guestToken: guest, baseURL: "x" } : { apiKey: key, baseURL: "x" });
    const due = end => [...timers].filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
    async function pass(ms) {                   // time goes by, and everything due happens
        const end = clock.now + ms;
        for (;;) {
            for (let i = 0; i < 12; i++) await turn();
            const t = due(end);
            if (!t) break;
            clock.now = Math.max(clock.now, t.at);
            if (t.every) t.at += t.every; else timers.delete(t);
            t.fn();
        }
        clock.now = end;
    }
    async function list(who = api) {            // one getDevices(), with its own short waits
        let over = false;
        const p = who.getDevices().finally(() => { over = true; });
        p.catch(() => {});
        for (let i = 0; !over && i < 4000; i++) {
            await turn();
            const t = i % 10 === 9 && due(clock.now + 500);
            if (t) { clock.now = t.at; timers.delete(t); t.fn(); }
        }
        return p;
    }
    return { api, IndigoAPI, store, asked, said, clock, storage, local, document, pass, list, timers,
             leave: () => (on.pagehide || []).forEach(f => f()),
             listening: () => (on.visibilitychange || []).length,
             hide: () => { document.hidden = true; [...on.visibilitychange || []].forEach(f => f()); },
             show: () => { document.hidden = false; [...on.visibilitychange || []].forEach(f => f()); } };
}

const lamp = (id, on = false, more = {}) => ({ id, name: `Lamp ${id}`, class: "indigo.RelayDevice", onState: on,
    displayStateValRaw: on, displayStateValUi: on ? "on" : "off", states: { onOffState: on, power: on ? 9 : 0 }, ...more });
const door = (id, open = false) => ({ id, name: `Door ${id}`, class: "indigo.SensorDevice", onState: open, sensorValue: null,
    displayStateValRaw: open, displayStateValUi: open ? "open" : "closed", lastChanged: "2026-12-23T07:00:00",
    states: { onOffState: open, battery: 80 } });

// The plugin's copy, for the pages that keep a list: `of` names it, and `news`
// is what has changed since anybody asked.
function plugin(devices, of = "c0b1") {
    const p = { of, now: 1000, devices, news: {}, doors: devices.filter(d => /Door/.test(d.name)).map(d => d.id) };
    p.answer = ask => {
        p.now += 3;
        const head = { ok: true, v: 2, of: p.of, now: p.now, n: p.devices.length };
        return ask.of === p.of && ask.since > 0 ? { ...head, ...p.news }
             : { ...head, all: true, devices: p.devices, doors: p.doors };
    };
    return p;
}
const by = (list, id) => list.find(d => d.id === id);
const keptAt = storage => JSON.parse(storage.held.get(ITEM)).at;
// A page that had the list and has been left: its tab, and what it asked.
async function left(opts, more) {
    const page = open(opts);
    await page.list();
    if (more) await more(page);
    page.leave();
    return page.storage;
}

console.log("the plugin's own replies, put into the page's list");
for (const packed of [false, true]) {
    const how = packed ? ", packed" : "";
    let told = STORY[0], n = 0;
    const page = open({ answer: () => {
        const { ok, v, of, now, n: many, all, ...body } = told.reply;
        const head = { ok, v, of, now, n: many, ...(all ? { all } : {}) };
        return packed ? { ...head, z: zlib.gzipSync(JSON.stringify(body)).toString("base64") } : told.reply;
    } });
    const same = [], asks = [], gens = [];
    let before = null, wasLamp = "";
    for (told of STORY) {
        const got = await page.list();
        same.push(JSON.stringify(got, null, 0) === JSON.stringify(told.list) || JSON.stringify(sorted(got)) === JSON.stringify(sorted(told.list)));
        const { since, v, of } = page.asked[n++].ask;
        asks.push(v === 2 && since === told.ask.since && of === told.ask.of);
        gens.push(page.store.gen);
        if (told === STORY[0]) { before = got; wasLamp = JSON.stringify(got[0]); }
    }
    checkEq(`after each reply the page has the plugin's list${how}`, STORY.filter((_, i) => !same[i]).map(t => t.what), []);
    checkEq(`and it asked with the time and the copy it had${how}`, STORY.filter((_, i) => !asks[i]).map(t => t.what), []);
    checkIs(`one request each time, for any number of devices${how}`, page.asked.length, STORY.length);
    checkIs(`a device that a page has already drawn is not changed under it${how}`, JSON.stringify(before[0]), wasLamp);
    const quiet = STORY.map(t => !["devices", "patch", "whole", "deleted"].some(k => k in t.reply));
    check(`the pages draw again when there is news, and only then${how}`,
          gens.every((g, i) => i === 0 || (g > gens[i - 1]) === !quiet[i]), JSON.stringify(gens));
}
function sorted(x) {
    if (Array.isArray(x)) return x.map(sorted);
    if (!x || typeof x !== "object") return x;
    return Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])]));
}

console.log("\nwhen something does not add up");
{
    const p = plugin([lamp(1), lamp(2)]);
    const page = open({ answer: p.answer });
    await page.list();
    p.devices = [lamp(1), lamp(2), lamp(3, true)];           // and nobody was told of the third
    checkEq("a list that is one short is asked for whole, at once", (await page.list()).map(d => d.id), [1, 2, 3]);
    checkEq("with the time put back", page.asked.map(a => [a.ask.since, a.ask.of]), [[0, ""], [1003, "c0b1"], [0, ""]]);
    p.news = { patch: [{ id: 77, top: { onState: true } }] };
    checkEq("so is one with a change to a device it has not got", (await page.list()).length, 3);
    checkIs("again with the time put back", page.asked.at(-1).ask.since, 0);

    let asks = 0;
    const slow = open({ answer: ask => ++asks < 4 ? { ok: true, cold: true, full: true, now: 5 } : p.answer(ask) });
    const t0 = slow.clock.now;
    checkIs("the plugin has just begun to read the list: the page waits a moment", (await slow.list().catch(() => [])).length, 3);
    checkEq("and has it without reading it for itself", [slow.asked.every(a => /changedSince/.test(a.url)), slow.clock.now - t0], [true, 600]);

    const never = open({ answer: (ask, url) => /changedSince/.test(url) ? { ok: true, cold: true, full: true, now: 5 } : [lamp(1)] });
    checkIs("but not for ever: then it reads the list itself", (await never.list()).length, 1);
    check("after some seconds", never.clock.now - DAY <= 5000, String(never.clock.now - DAY));

    let n = 0;
    const eager = open({ answer: ask => {
        const r = plugin([lamp(1, n > 1)]);
        n++;
        return n === 1 ? r.answer({}) : { ok: true, v: 2, of: "c0b1", now: 1000 + n, n: 1,
            ...(n === 2 ? { soon: true } : { patch: [{ id: 1, top: { onState: true } }] }) };
    } });
    await eager.list();
    checkIs("a change that is being read at this moment is asked for again", (await eager.list())[0].onState, true);
    checkIs("once", eager.asked.length, 3);
    let more = 0;
    const always = open({ answer: ask => ({ ...plugin([lamp(1)]).answer(ask), soon: ++more > 0 }) });
    checkEq("a house where something is always changing keeps nobody waiting", [(await always.list()).length, always.asked.length], [1, 3]);
}

console.log("\nthe older way is still there");
{
    const whole = [lamp(1), lamp(2), lamp(3, false, { name: "Spare NOT USED" })];
    const old = (ask, url) => /changedSince/.test(url) ? (ask.since > 0 ? { ok: true, now: 60, changed: [2], deleted: [] } : { ok: true, now: 50, full: true })
        : /devices\/2/.test(url) ? lamp(2, true) : whole;
    const page = open({ unpack: false, answer: old });
    checkEq("a browser that cannot unpack a reply reads the devices itself", (await page.list()).map(d => d.id), [1, 2]);
    checkEq("and asks as it always did", page.asked[0].ask, { since: 0 });
    checkIs("then what has changed", by(await page.list(), 2).onState, true);
    page.leave();
    checkIs("and keeps nothing: that list has every setting in it", page.storage.held.has(ITEM), false);

    const told = open({ answer: old });
    checkEq("so does any page when the plugin cannot vouch for its copy", (await told.list()).map(d => d.id), [1, 2]);
    told.leave();
    checkIs("and keeps nothing either", told.storage.held.has(ITEM), false);

    const p = plugin([lamp(1), lamp(2)]);
    const torn = open({ answer: (ask, url) => ask.v ? { ...p.answer(ask), devices: undefined, z: "bm90IGd6aXA=" } : old(ask, url) });
    checkEq("a packed reply that will not open: the older way, from the beginning", (await torn.list().catch(() => [])).map(d => d.id), [1, 2]);
    checkEq("and it is not tried again on this page", torn.asked.filter(a => a.ask.v).length, 1);
    await torn.list().catch(() => {});
    checkEq("nor at the next poll", torn.asked.filter(a => a.ask.v).length, 1);

    const back = plugin([lamp(1), lamp(2)]);
    let well = true;
    const page3 = open({ answer: (ask, url) => well ? back.answer(ask) : old(ask, url) });
    await page3.list();
    well = false;
    await page3.list();
    checkIs("a list from the plugin's copy is not carried on the older way: it is read again", page3.asked.at(-1).url, "/v2/api/indigo.devices");
    well = true;
    await page3.list();
    checkIs("nor the other way about", page3.asked.at(-1).ask.of, "");
}

console.log("\nthe whole list now and then");
{
    const p = plugin([lamp(1)]);
    const page = open({ answer: p.answer });
    await page.list();
    await page.pass(14 * 60000);
    await page.list();
    check("not after 14 minutes", page.asked.at(-1).ask.since > 0);
    await page.pass(2 * 60000);
    await page.list();
    checkEq("after 15 whatever is said", [page.asked.at(-1).ask.since, page.asked.at(-1).ask.of], [0, ""]);
    await page.list();
    check("and then not again", page.asked.at(-1).ask.since > 0);
    const booted = open({ answer: p.answer, gate: { check: async () => "ok", bootChanged: () => booted.asked.length === 1, reason: () => "" } });
    await booted.list();
    await booted.list();
    checkIs("a plugin that has started again is asked from the beginning", booted.asked.at(-1).ask.since, 0);
}

console.log("\na guest");
{
    const p = plugin([lamp(1), door(2)]);
    const page = open({ guest: "guest-pass", answer: p.answer });
    checkIs("has the same list from its own address", (await page.list()).length, 2);
    await page.list();
    checkEq("and asks the same way", page.asked.map(a => [a.url, a.ask.v, a.ask.of]), [["/guest/changedSince", "2", ""], ["/guest/changedSince", "2", "c0b1"]]);
    check("with its pass and no key", page.asked.every(a => a.opts.headers["X-Guest-Token"] === "guest-pass" && !a.opts.headers.Authorization));
}

console.log("\nthe list the tab keeps");
{
    const house = plugin([lamp(1, true), door(2, false), lamp(3)]);
    const storage = await left({ answer: house.answer });
    const kept = storage.held.get(ITEM);
    check("a page that is left leaves its list", kept && JSON.parse(kept).devices.length === 3);
    check("without the key in it", !kept.includes("key-one"));

    const clock = { now: DAY + 40 * 60000 }, drawn = [], polls = [];
    let slow = true;
    const page = open({ clock, storage, answer: ask => slow ? undefined : house.answer(ask) });
    const sayings = page.said;
    let held = [];
    page.api._fetch = (inner => (...a) => slow ? new Promise((res, rej) => held.push(() => inner.apply(page.api, a).then(res, rej))) : inner.apply(page.api, a))(page.api._fetch);
    const watch = page.api.observeAll(l => drawn.push(l), 3000, e => polls.push(e), () => polls.push("ok"));
    await page.pass(60);
    checkIs("the next page gives the house a moment", drawn.length, 0);
    await page.pass(40);
    checkIs("and then draws from the list it was left", drawn.length, 1);
    const [first] = drawn;
    checkEq("which says that it is not a reading, and from when it is", [first.kept, first.readAt], [true, DAY]);
    const ears = page.listening();
    checkEq("the frame is told the age of it, and that readings of 40 minutes ago are being checked, not live", sayings, [["kept", { at: DAY, stale: false, waiting: true, why: "" }]]);
    checkEq("a lamp is as it was", [by(first, 1).onState, by(first, 1).states.power, by(first, 1).checking], [true, 9, undefined]);
    const d = by(first, 2);
    checkEq("a door has no reading at all", [d.checking, d.onState, d.sensorValue, d.displayStateValRaw, d.displayStateValUi, d.states],
            [true, null, null, null, null, { onOffState: null, battery: null }]);
    checkEq("but is still the same door", [d.name, d.class, d.lastChanged], ["Door 2", "indigo.SensorDevice", "2026-12-23T07:00:00"]);
    checkEq("it is not taken for a poll", polls, []);
    house.news = { patch: [{ id: 3, top: { onState: true } }] };
    slow = false;
    held.forEach(f => f());
    await page.pass(30);
    checkEq("the house is asked only for what has changed since", page.asked.map(a => [a.ask.since, a.ask.of]), [[1003, "c0b1"]]);
    checkEq("and the page draws again, with every reading", [drawn.length, drawn[1].kept, by(drawn[1], 2).onState, by(drawn[1], 2).checking, by(drawn[1], 3).onState],
            [2, undefined, false, undefined, true]);
    checkEq("the kept list's age is taken off the frame", sayings.at(-1), ["kept", null]);
    checkEq("and nothing goes on watching it", [page.listening(), page.timers.size], [ears - 1, 1]);
    checkEq("and that was a poll", polls, ["ok"]);
    await page.pass(3000);
    checkIs("it is drawn once", drawn.filter(l => l.kept).length, 1);
    watch.stop();

    const quick = open({ clock: { now: clock.now }, storage, answer: house.answer }), shown = [];
    quick.api.observeAll(l => shown.push(l), 3000);
    await quick.pass(200);
    checkEq("a house that answers at once is drawn from once", shown.map(l => l.kept), [undefined]);
    checkEq("and the frame hears nothing of a kept list", quick.said, []);

    // Home asks with a beat of its own.
    const home = open({ clock: { now: clock.now }, storage, answer: house.answer }), put = [];
    const lead = home.api.firstFromKept(l => put.push([l.kept, l.length]));
    await home.pass(100);
    checkEq("a page with a beat of its own may draw from it too", [put, home.said.at(-1)[1].at], [[[true, 3]], keptAt(storage)]);
    checkEq("it is told whether that is still what it shows", [lead.missed(new Error("no answer")), lead.missed(new Error("no answer"))], [true, true]);
    checkIs("and the frame that it is out of date", home.said.at(-1)[1].stale, true);
    lead.over();
    checkEq("until it has an answer", [home.said.at(-1), lead.missed(new Error("no answer"))], [["kept", null], false]);
    await home.list();
    checkIs("then there is no kept list any more", home.api.keptDevices(), null);
    const early = open({ clock: { now: clock.now }, storage, answer: house.answer }), none = [];
    const soon = early.api.firstFromKept(l => none.push(l));
    soon.over();
    await early.pass(200);
    checkEq("nor is it drawn after the answer", [none, early.said], [[], []]);

    const bad = open({ clock: { now: clock.now }, storage }), errs = [];
    bad.api.observeAll(l => { errs.push("drawn"); throw new Error("a page that cannot draw"); }, 3000, e => errs.push(!!e.fromCache));
    await bad.pass(3100);
    checkEq("a page whose drawing fails is still kept going", errs.slice(0, 2).sort(), ["drawn", false].sort());
}

console.log("\nno answer from the house");
{
    const house = plugin([lamp(1), door(2)]);
    const storage = await left({ answer: house.answer });
    let there = false, why = "stopped";
    const page = open({ clock: { now: DAY + 60000 }, storage, answer: ask => there ? house.answer(ask) : { httpStatus: 502 },
                        gate: { check: async () => "ok", bootChanged: () => false, reason: () => why } });
    // it fails after the kept list has been drawn
    page.api.getDevices = (inner => async function () { if (!there) await new Promise(r => { const t = { fn: r, at: page.clock.now + 300 }; page.timers.add(t); }); return inner.call(this); })(page.api.getDevices);
    const heard = [];
    page.api.observeAll(l => heard.push(l.kept ? "kept" : "fresh"), 3000, e => heard.push([!!e.fromCache]), () => heard.push("ok"));
    await page.pass(1000);
    checkEq("the kept list stays, and the page is told that is what it shows", heard, ["kept", [true]]);
    checkEq("one miss is not yet out of date", page.said.at(-1), ["kept", { at: DAY, stale: false, waiting: true, why: "" }]);
    why = "unreachable";
    await page.pass(3000);
    checkEq("two are, and the frame knows why", page.said.at(-1), ["kept", { at: DAY, stale: true, waiting: false, why: "unreachable" }]);
    there = true;
    await page.pass(3000);
    checkEq("until the house is back", [heard.slice(-2), page.said.at(-1)], [["ok", "fresh"], ["kept", null]]);
}

{
    const house = plugin([lamp(1), door(2)]);
    const storage = await left({ answer: house.answer });
    const page = open({ clock: { now: DAY + 60000 }, storage, answer: house.answer });
    page.api.getDevices = () => new Promise(() => {});              // the line has gone quiet: neither an answer nor an error
    const watch = page.api.observeAll(() => {}, 3000);
    await page.pass(9000);
    checkIs("an ask that hangs for a few seconds", page.said.at(-1)[1].stale, false);
    await page.pass(6000);
    checkIs("and for more than ten: out of date", page.said.at(-1)[1].stale, true);
    watch.stop();
    checkEq("a page that stops looking takes it off the frame", page.said.at(-1), ["kept", null]);
}
{
    const house = plugin([lamp(1), door(2)]);
    const quiet = async (age = 20000) => {      // a page with a kept list and a house that says nothing
        const page = open({ clock: { now: DAY + age }, storage: await left({ answer: house.answer }) });
        page.api.getDevices = () => new Promise(() => {});
        page.drawn = [];
        return page;
    };
    const how = page => { const s = page.said.at(-1)[1]; return s.stale ? "out of date" : s.waiting ? "checking" : "live"; };
    const page = await quiet();
    page.api.observeAll(l => page.drawn.push(l), 3000);
    await page.pass(2000);
    checkEq("drawn from the kept list, and then put away", [page.drawn.length, how(page)], [1, "live"]);
    for (const [age, says] of [[50000, "live"], [61000, "checking"], [20 * 60000, "checking"]]) {
        const other = await quiet(age);
        other.api.observeAll(() => {}, 3000);
        await other.pass(200);
        checkIs(`a list of ${age / 1000} seconds ago is called`, how(other), says);
    }
    page.hide();
    await page.pass(3600000);
    checkIs("nobody is told anything while nobody looks", page.said.length, 1);
    page.show();
    checkIs("looked at again an hour later: checking, neither live nor at once out of date", how(page), "checking");
    await page.pass(9000);
    checkIs("for ten seconds", how(page), "checking");
    await page.pass(2000);
    checkIs("and then it is", how(page), "out of date");
    page.hide();
    await page.pass(3600000);
    page.show();
    await page.pass(100);
    checkIs("out of date when it was put away: it still is", how(page), "out of date");

    const unseen = await quiet();
    unseen.hide();
    unseen.api.observeAll(l => unseen.drawn.push(l), 3000);
    await unseen.pass(500);
    checkEq("opened where nobody looks: nothing is drawn from the kept list", [unseen.drawn, unseen.said], [[], []]);
}
{
    const house = plugin([lamp(1), door(2)]);
    const storage = await left({ answer: house.answer });
    let refuse = true;
    const page = open({ clock: { now: DAY + 60000 }, storage, answer: ask => refuse ? { httpStatus: 401 } : house.answer(ask) });
    page.api.getDevices = (inner => async function () { await new Promise(r => { page.timers.add({ fn: r, at: page.clock.now + 300 }); }); return inner.call(this); })(page.api.getDevices);
    const heard = [];
    page.api.observeAll(l => heard.push(l.kept ? "kept" : "fresh"), 3000, e => heard.push([!!e.fromCache, e.status]));
    await page.pass(1000);
    checkEq("the key is refused while the kept list is on the screen: that is an error like any other", heard, ["kept", [false, 401]]);
    checkEq("and the frame no longer speaks of the kept list", page.said.at(-1), ["kept", null]);
    refuse = false;
    await page.pass(3500);
    checkIs("taken again, the page has its list", heard.at(-1), "fresh");
    page.leave();
    check("and leaves it for the next one", storage.held.has(ITEM));
}

console.log("\na kept list that is not for this page");
{
    const house = plugin([lamp(1), door(2)]);
    const cases = {
        "another day": { clock: { now: DAY + 18 * 3600000 } },
        "another key": { key: "key-two" },
        "a guest": { guest: "guest-pass" },
        "another version of the plugin": { build: "3.110.1" },
        "a clock that has been put back": { clock: { now: DAY - 60000 } },
    };
    for (const [what, opts] of Object.entries(cases)) {
        const storage = await left({ answer: house.answer });
        const page = open({ clock: { now: DAY + 60000 }, storage, answer: house.answer, ...opts });
        checkIs(`${what}: nothing to draw from`, page.api.keptDevices(), null);
        checkIs(`${what}: it is thrown away`, storage.held.has(ITEM), false);
        await page.list();
        checkEq(`${what}: the whole list is asked for`, [page.asked[0].ask.of, Number(page.asked[0].ask.since)], ["", 0]);
        page.leave();
        check(`${what}: and the page's own is kept`, storage.held.has(ITEM));
    }
    const asGuest = await left({ guest: "same-text", answer: house.answer });
    checkIs("a guest's list is not the owner's, whatever the pass", open({ key: "same-text", storage: asGuest }).api.keptDevices(), null);
    const other = await left({ guest: "guest-pass", answer: house.answer });
    checkIs("nor another guest's", open({ guest: "guest-other", storage: other }).api.keptDevices(), null);
    const damaged = tab();
    damaged.held.set(ITEM, '{"v":1,"devices":[');
    const page = open({ storage: damaged, answer: house.answer });
    checkEq("one that is damaged", [page.api.keptDevices(), (await page.list()).length], [null, 2]);
    for (const [what, opts] of Object.entries({ "Night check": { page: "nightcheck" }, "the floor plan": { page: "floorplan" },
                                                "a page without the frame": { frame: false },
                                                "a browser that cannot unpack a reply": { unpack: false } })) {
        const storage = await left({ answer: house.answer });
        checkIs(`${what} has a fresh list or none`, open({ clock: { now: DAY + 60000 }, storage, ...opts }).api.keptDevices(), null);
    }
    const storage = await left({ answer: house.answer });
    const night = open({ clock: { now: DAY + 60000 }, storage, page: "nightcheck", answer: house.answer });
    await night.list();
    check("Night check still asks only for what has changed", night.asked[0].ask.since > 0);
}

console.log("\nwhen it is not kept");
{
    const house = plugin([lamp(1), door(2)]);
    let refuse = null;
    const refused = async (opts, reply) => {
        refuse = null;
        const storage = await left({ answer: house.answer, ...opts });
        refuse = reply;
        const page = open({ clock: { now: DAY + 60000 }, storage, answer: ask => refuse || house.answer(ask), ...opts });
        await page.list().catch(() => {});
        refuse = null;
        return storage.held.has(ITEM);
    };
    checkIs("the key is refused", await refused({}, { httpStatus: 401 }), false);
    checkIs("a guest's pass is refused", await refused({ guest: "guest-pass" }, { httpStatus: 403 }), false);
    checkIs("the way in is refused and not the key: it stays", await refused({}, { httpStatus: 403, body: { reason: "reflector_blocked" } }), true);
    for (const way of ["saveConfig", "clearConfig"]) {
        const storage = await left({ answer: house.answer }, page => page.leave());
        const page = open({ clock: { now: DAY + 60000 }, storage, answer: house.answer });
        await page.list();
        page.IndigoAPI[way]({ apiKey: "key-two" });
        checkIs(`${way}: the last page's is gone at once`, storage.held.has(ITEM), false);
        await page.list();                      // it goes on with the key it had
        page.leave();
        checkIs(`${way}: and this page's own is not kept`, storage.held.has(ITEM), false);
    }
    // What dashboards-auth.js, setup.html and guest.html do, which know nothing of the list.
    for (const [what, act] of Object.entries({
        "Reset connection": l => l.removeItem("indigo_config"),
        "a setup link with another key": l => l.setItem("indigo_config", '{"apiKey":"key-two"}'),
        "made a guest's": l => { l.setItem("dash_guest", "guest-pass"); l.removeItem("indigo_config"); },
        "a guest's pass renewed": l => l.setItem("dash_guest", "guest-new"),
        "a store that cannot be read": l => { l.getItem = () => { throw new Error("SecurityError"); }; },
    })) {
        const page = open({ answer: house.answer, guest: /pass/.test(what) ? "guest-pass" : "" });
        await page.list();
        page.hide();                            // kept once, with the key still there
        const before = page.storage.held.has(ITEM);
        page.show();
        act(page.local);
        page.leave();
        checkEq(`${what}: nothing is left in the tab`, [before, page.storage.held.has(ITEM)], [true, false]);
    }
    const small = await left({ answer: house.answer, storage: tab(200) });
    checkIs("a tab without the room for it", small.held.has(ITEM), false);
    const page = open({ answer: house.answer });
    await page.list();
    page.hide();
    check("a phone put away keeps it, for it may never come back", page.storage.held.has(ITEM));
    page.leave();
    checkIs("and does not write the same one twice", page.storage.writes, 1);
}

console.log("\na command as the page is left (F-129)");
{
    const page = open({ answer: () => ({}) });
    await page.api.setHeatSetpoint(4, 19.5);
    const [sent] = page.asked;
    checkEq("the last change of a radiator goes", [sent.url, sent.ask], ["/v2/api/command",
            { message: "indigo.thermostat.setHeatSetpoint", objectId: 4, parameters: { value: 19.5 } }]);
    checkIs("and is not dropped with the page", sent.opts.keepalive, true);
    await page.api.getDevice(4);
    checkIs("a reading may be", page.asked.at(-1).opts.keepalive, undefined);
}

// Its names are the page's as well. A second const of one name stops the
// page's whole script; a second function of one name quietly takes its place.
console.log("\nno page has a name that dashboard.js uses");
{
    const used = src => new Set([...src.matchAll(/^(?: {4})?(?:async )?function\*?\s+([\w$]+)/gm)].map(m => m[1]));
    const mine = used(SRC), twice = [];
    let pages = 0;
    for (const f of fs.readdirSync(PAGES).filter(n => n.endsWith(".html"))) {
        const html = read(f);
        if (!html.includes('src="dashboard.js"')) continue;
        pages++;
        const own = [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m => m[1]).join("\n;\n");
        used(own).forEach(n => { if (mine.has(n)) twice.push(`${f}: function ${n}`); });
        try { new vm.Script(SRC + "\n;\n" + own); } catch (e) { twice.push(`${f}: ${e.message}`); }
    }
    checkEq("on any of the pages that load it", twice, []);
    check("and they were looked at", pages >= 15 && mine.has("_putIntoList"), String(pages));
}

done();
