#!/usr/bin/env node
// Filename:    test_press_aim.mjs
// Description: A press goes to what stood under the finger when it set out (3.110.0).
//              A drawing that puts another control there, or turns the same one the
//              other way round, takes the press that comes down within half a second
//              of it. And the sentence at the head of a page is never made lower, or
//              every switch below it would move.
// Author:      CliveS & Claude Opus 5.6
// Date:        23-12-2026
// Version:     1.0

import vm from "node:vm";
import { check, checkEq, done } from "./lib/check.mjs";
import { read } from "./lib/page.mjs";

let clock = 1_000_000;
/* A page of buttons that stand where they are put. */
function world() {
    const on = {}, sent = [];
    const el = (tag, attrs, y, h = 44) => ({
        tagName: tag, attrs, y, h, type: attrs.type || "", value: attrs.value,
        getAttribute(n) { return n in this.attrs ? String(this.attrs[n]) : null; },
        hasAttribute(n) { return n in this.attrs; },
        getBoundingClientRect() { return { left: 10, right: 110, top: this.y, bottom: this.y + this.h }; },
        closest(sel) { return /dsh-act-key/.test(sel) ? (this.attrs.key ? { getAttribute: () => this.attrs.key } : null) : sel.split(",").some(s => s.trim().toUpperCase().startsWith(this.tagName)) ? this : null; },
        classList: { add() {}, remove() {}, contains: () => false },
    });
    const document = {
        its: [], head: { appendChild() {} }, body: {}, createElement: () => ({ style: {} }), documentElement: { style: {}, classList: { add() {}, remove() {}, contains: () => false } },
        querySelectorAll() { return this.its; }, querySelector: () => null, getElementById: () => null,
        addEventListener(name, fn, opt) { (on[name] = on[name] || []).push({ fn, capture: opt === true || !!(opt && opt.capture) }); },
    };
    const win = { document, innerWidth: 390, listeners: {}, addEventListener(n, f) { (this.listeners[n] = this.listeners[n] || []).push(f); }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
        matchMedia: () => ({ matches: false, addEventListener() {} }), navigator: {}, location: { pathname: "/x.html", search: "", href: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console,
        Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(read("dashboards-ui.js"), win);
    const fire = (name, ev) => {
        let stopped = false;
        Object.assign(ev, { type: name, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { stopped = true; }, stopPropagation() {} });
        for (const l of on[name] || []) { if (l.capture) l.fn(ev); if (stopped) return false; }
        return true;
    };
    const page0 = () => ({ tagName: "DIV", closest: () => null });
    const under = y => document.its.filter(e => y >= e.y && y <= e.y + e.h).pop();
    return { win, document, el,
        // A finger comes down at y and is lifted at once: did the control there get its click?
        press(y, kind = "touch") {
            const target = under(y), ev = { target, clientX: 50, clientY: y, pointerType: kind, detail: 1 };
            fire("pointerdown", { ...ev }); fire("pointerup", { ...ev });
            return fire("click", { ...ev });
        },
        key(y) { return fire("click", { target: under(y), clientX: 0, clientY: 0, detail: 0 }); },
        down(y) { const target = under(y); fire("pointerdown", { target, clientX: 50, clientY: y, pointerType: "touch" }); return target; },
        up(target) { return fire("click", { target, clientX: 50, clientY: 0, detail: 1 }); },
        // It comes down beside a button, and the browser gives the tap to it.
        beside(y, target) { fire("pointerdown", { target: page0(), clientX: 50, clientY: y, pointerType: "touch" }); return this.up(target); },
        fire, under };
}
const plus = (w, id, y) => w.el("BUTTON", { type: "button", onclick: `DashTile.zone.bump(${id},1)` }, y);
const lamp = (w, id, on, y) => w.el("BUTTON", { type: "button", "data-id": id, "aria-checked": on, onclick: "DashTile.flip(this)" }, y);

console.log("\nthe rows change places as the house answers");
{
    const w = world(), page = w.document;
    page.its = [plus(w, 1, 100), plus(w, 2, 200)];
    check("nothing has been drawn: a press goes", w.press(120));
    clock += 5000;
    w.win.DashUI.drawing(() => { page.its = [plus(w, 2, 100), plus(w, 1, 200)]; });
    clock += 120;
    checkEq("a finger on its way to one room does not change the other", w.press(120), false);
    checkEq("nor with a mouse", w.press(120, "mouse"), false);
    check("a key is not aimed: it goes", w.key(120));
    clock += 300;
    checkEq("still not after 420 ms", w.press(220), false);
    clock += 100;
    check("after half a second the reader has seen it, and it goes", w.press(120));
    w.win.DashUI.drawing(() => { page.its = [plus(w, 1, 100), plus(w, 2, 200)]; });
    clock += 100;
    checkEq("every drawing is watched, not the first alone", w.press(120), false);
    clock -= 3600000;
    check("a clock that is put back in that half second holds nothing up", w.press(120));
    clock += 3600000;
}
console.log("\nHome's own tiles");
{
    // The garage shuts as the reader reaches for its tile, and a fan comes on.
    const w = world(), page = w.document, door = (does, y) => w.el("BUTTON", { type: "button", key: "door:1", "data-door-intent": does }, y);
    const tile = (on, y) => { const e = w.el("BUTTON", { type: "button", key: "device:2" }, y); e.classList = { add() {}, remove() {}, contains: c => c === "on" && on }; return e; };
    page.its = [door("close", 100), tile(false, 200)];
    w.win.DashUI.drawing(() => { page.its = [door("open", 100), tile(true, 200)]; });
    clock += 150;
    checkEq("the press that was to shut the garage does not open it, nor does the other turn the fan off", [w.press(120), w.press(220)], [false, false]);
    clock += 500;
    checkEq("later each does what it says", [w.press(120), w.press(220)], [true, true]);
}
console.log("\nonly what the drawing put there");
{
    const w = world(), page = w.document;
    page.its = [lamp(w, 1, false, 100), lamp(w, 2, false, 200)];
    w.win.DashUI.drawing(() => { page.its = [lamp(w, 1, false, 100), lamp(w, 2, true, 200)]; });
    clock += 100;
    check("a switch that the drawing left alone takes a press at once", w.press(120));
    checkEq("one that it turned over does not: off is now on", w.press(220), false);
    w.win.DashUI.drawing(() => { page.its = [lamp(w, 1, false, 108), lamp(w, 2, true, 208)]; });
    clock += 600;
    w.win.DashUI.drawing(() => { page.its = [lamp(w, 1, false, 116), lamp(w, 2, true, 216)]; });
    clock += 50;
    check("a row that moved a little is still the same row under the finger", w.press(130));
    w.press(130);
    page.its.forEach(e => { e.y -= 80; });           // the reader scrolls, and presses what came with it
    check("nor is it another one because the page was scrolled since", w.press(130 + 100 - 80));
    clock += 600;
    w.win.DashUI.drawing(() => {});
    check("a drawing that changed nothing takes no press", w.press(150));
}
{
    // A sheet that the reader opened is not a drawing.
    const w = world(), page = w.document;
    page.its = [lamp(w, 1, false, 100)];
    w.win.DashUI.drawing(() => { page.its = [lamp(w, 1, false, 100), lamp(w, 2, false, 200)]; });
    page.its = page.its.concat(w.el("BUTTON", { type: "button", onclick: "applyColour()" }, 90, 80));
    clock += 200;
    check("a button of a sheet opened since takes its press", w.press(120));
}
console.log("\nthe group's button turns into its opposite");
{
    const w = world(), page = w.document, all = want => w.el("BUTTON", { type: "button", "data-want": want, key: "room:all", onclick: "DashTile.sendBulk(this)" }, 100);
    page.its = [all(0)];
    w.win.DashUI.drawing(() => { page.its = [all(1)]; });
    clock += 350;
    checkEq("All off is not pressed as All on", w.press(120), false);
    checkEq("nor by a finger that lands beside it, whose tap the browser gives to it", w.beside(152, page.its[0]), false);
    clock += 600;
    check("later it is", w.beside(152, page.its[0]));
    const held = w.down(120);
    w.win.DashUI.drawing(() => { page.its = [all(0)]; });
    check("a finger that was down already does what it saw", w.up(held));
}
console.log("\na slider");
{
    const w = world(), page = w.document, slider = (id, v, y) => w.el("INPUT", { type: "range", "data-id": id, value: v }, y);
    page.its = [slider(1, "20", 100)];
    const other = slider(2, "70", 100);
    w.win.DashUI.drawing(() => { page.its = [other]; });
    clock += 100;
    w.down(120); other.value = "35";
    checkEq("the level a finger meant for another lamp is not taken", [w.fire("input", { target: other }), w.fire("change", { target: other }), other.value], [false, false, "70"]);
    other.value = "50";
    checkEq("and the next one is", [w.fire("input", { target: other }), w.fire("change", { target: other }), other.value], [true, true, "50"]);
}

console.log("\nthe sentence at the head keeps its place");
{
    const w = world(), box = { style: {}, offsetHeight: 99 }, { steady } = w.win.DashUI;
    steady(box); checkEq("as high as it is", box.style.minHeight, "99px");
    box.offsetHeight = 66; steady(box); checkEq("a line less moves nothing", box.style.minHeight, "99px");
    box.offsetHeight = 132; steady(box); checkEq("a line more makes room, once", box.style.minHeight, "132px");
    w.win.innerWidth = 844; w.win.listeners.resize.forEach(f => f());
    checkEq("a phone that is turned starts again", box.style.minHeight, "");
    box.offsetHeight = 40; steady(box, true); checkEq("and nothing is kept before the house has answered", box.style.minHeight, "");
}
done();
