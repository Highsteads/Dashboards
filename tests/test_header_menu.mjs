// Filename:    test_header_menu.mjs
// Description: The header's Menu (3.76.0). Drives the shipped dashboards-ui.js
//              against a small fake page: the page's own right-hand buttons
//              are MOVED into the panel (same node, so its id and handler
//              still work), a Menu button takes their place, the quick links
//              leave out the page you are on (Rooms on the Rooms list, Every
//              page on the Menu), the panel opens and shuts on Menu, shuts on
//              a link or a page button, on Escape (focus back to Menu) and on
//              a tap outside the bar, and stays open for the Look switch; a
//              page with no top bar gets no menu; it is built once. And the
//              sheet: on a wide screen the button is hidden and the page's
//              buttons stay in the bar.
// Author:      CliveS & Claude Opus 5.5
// Date:        03-12-2026
// Version:     1.0
//
// Run: node tests/test_header_menu.mjs   (exit 0 = pass)

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const SRC = fs.readFileSync(path.join(PAGES, "dashboards-ui.js"), "utf8");
const CHROME = fs.readFileSync(path.join(PAGES, "dashboards-chrome.css"), "utf8");

class Node {
    constructor(tag) {
        this.tagName = tag.toUpperCase(); this.attrs = {}; this.childNodes = []; this.parentNode = null;
        this.listeners = {}; this.textContent = "";
        const self = this;
        this.classList = {
            contains: (c) => (self.attrs.class || "").split(/\s+/).includes(c),
            toggle: (c, on) => {
                const set = new Set((self.attrs.class || "").split(/\s+/).filter(Boolean));
                on ? set.add(c) : set.delete(c); self.attrs.class = [...set].join(" ");
            },
        };
    }
    get firstChild() { return this.childNodes[0] || null; }
    get children() { return this.childNodes.filter((n) => n.tagName); }
    set className(v) { this.attrs.class = v; } get className() { return this.attrs.class || ""; }
    set id(v) { this.attrs.id = v; } get id() { return this.attrs.id; }
    set href(v) { this.attrs.href = v; } get href() { return this.attrs.href; }
    set type(v) { this.attrs.type = v; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    appendChild(c) {
        if (c.parentNode) c.parentNode.childNodes = c.parentNode.childNodes.filter((x) => x !== c);
        c.parentNode = this; this.childNodes.push(c); return c;
    }
    contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    dispatch(ev) {
        ev.target ||= this;
        for (let n = this; n; n = n.parentNode || (n === page.body ? page.doc : null)) {
            (n.listeners[ev.type] || []).forEach((f) => f(ev));
            if (n === page.doc) break;
        }
    }
    click() { this.dispatch({ type: "click" }); }
    focus() { page.doc.activeElement = this; }
    all() { const out = []; const walk = (n) => { out.push(n); n.childNodes.forEach(walk); }; walk(this); return out; }
    querySelector(sel) {
        const cls = sel.startsWith(".") ? sel.slice(1) : null;
        return this.all().find((n) => n !== this && n.tagName && cls && n.classList.contains(cls)) || null;
    }
}

let page;
function makePage({ topbar = true, rightButtons = ["Top"] } = {}) {
    const body = new Node("body");
    const html = new Node("html");
    const doc = {
        readyState: "complete", documentElement: html, body, listeners: {}, activeElement: null,
        createElement: (t) => new Node(t),
        createTextNode: (t) => Object.assign(new Node("#text"), { tagName: undefined, textContent: t }),
        getElementById: (id) => body.all().find((n) => n.id === id) || null,
        querySelector: (sel) => (sel === "body > header.topbar"
            ? body.childNodes.find((n) => n.tagName === "HEADER") || null : null),
        addEventListener(t, f) { (this.listeners[t] ||= []).push(f); },
        removeEventListener() {},
    };
    let header = null; const pageButtons = [];
    if (topbar) {
        header = new Node("header"); header.className = "topbar";
        const left = new Node("div"); left.className = "hdr-left";
        const centre = new Node("div"); centre.className = "hdr-center";
        const right = new Node("div"); right.className = "hdr-right";
        for (const word of rightButtons) {
            const b = new Node("a"); b.className = "nav-btn"; b.id = `btn-${word}`; b.textContent = word;
            b.clicks = 0; b.addEventListener("click", () => { b.clicks += 1; });
            right.appendChild(b); pageButtons.push(b);
        }
        header.appendChild(left); header.appendChild(centre); header.appendChild(right);
        body.appendChild(header);
    }
    const main = new Node("main"); body.appendChild(main);
    page = { doc, body, header, main, pageButtons };
    return page;
}
function load(p, where = "/public/dashboards/room.html", search = "") {
    const win = { document: p.doc, localStorage: null, location: { pathname: where, search },
                  addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
                  navigator: { userAgent: "test" } };
    win.window = win;
    vm.runInContext(SRC, vm.createContext(win));
    return win.DashUI;
}
const linkWords = (menu) => menu.querySelector(".dash-menu-go").children.map((a) => a.textContent);

// The page's buttons move into the panel; Menu takes their place.
let p = makePage({ rightButtons: ["Top"] });
const ui = load(p);
const right = p.header.querySelector(".hdr-right");
const panel = p.doc.getElementById("dash-menu");
const btn = right.querySelector(".dash-menu-btn");
check("the Menu button is in the bar", !!btn && btn.getAttribute("aria-controls") === "dash-menu");
check("the page's button moved into the panel, the same node",
      panel.querySelector(".dash-menu-own").children[0] === p.pageButtons[0]
      && p.doc.getElementById("btn-Top") === p.pageButtons[0]);
check("the bar keeps only Menu and its panel", right.children.length === 2);
check("the room page's links leave nothing out but itself",
      linkWords(panel).join() === "Home,Rooms,Energy,Heating,Cameras,Every page");
check("the panel carries the Look switch", !!panel.querySelector(".look-switch"));
check("the menu is built once", ui.buildHeaderMenu() === null
      && p.body.all().filter((n) => n.id === "dash-menu").length === 1);

// Open and shut.
const isOpen = () => panel.getAttribute("data-open") === "true" && btn.getAttribute("aria-expanded") === "true";
check("shut at first", !isOpen());
btn.click(); check("Menu opens it", isOpen());
btn.click(); check("Menu again shuts it", !isOpen());
btn.click(); p.pageButtons[0].click();
check("a page button shuts it, and still does its own job", !isOpen() && p.pageButtons[0].clicks === 1);
btn.click(); panel.querySelector(".dash-menu-go").children[0].click();
check("a link shuts it", !isOpen());
btn.click(); panel.querySelector(".look-switch").children[1].click();
check("the Look switch leaves it open", isOpen());
const second = ui.lookSwitch();
ui.setLook("current");
check("every Look switch on the page shows the look chosen anywhere",
      second.children[0].classList.contains("selected")
      && panel.querySelector(".look-switch").children[0].classList.contains("selected"));
(p.doc.listeners.keydown || []).forEach((f) => f({ key: "Escape" }));
check("Escape shuts it and hands focus to Menu", !isOpen() && p.doc.activeElement === btn);
btn.click(); p.main.click();
check("a tap outside the bar shuts it", !isOpen());

// Pages.
check("the hub leaves out Home", load(makePage()).goLinksFor("/public/dashboards/", "")
      .map((g) => g.label).join() === "Rooms,Energy,Heating,Cameras,Every page");
check("the Rooms list leaves out Rooms", ui.goLinksFor("/x/menu.html", "?g=rooms")
      .map((g) => g.label).join() === "Home,Energy,Heating,Cameras,Every page");
check("the Menu leaves out Every page", ui.goLinksFor("/x/menu.html", "")
      .map((g) => g.label).join() === "Home,Rooms,Energy,Heating,Cameras");
p = makePage({ rightButtons: [] }); load(p, "/x/settings.html");
check("a page with an empty right side still gets Menu", !!p.doc.getElementById("dash-menu"));
p = makePage({ topbar: false }); load(p, "/x/guest.html");
check("a page with no top bar gets no menu", !p.doc.getElementById("dash-menu"));

// The sheet: wide screens keep the bar as it was.
const wide = CHROME.split("@media (max-width: 600px)")[0];
check("on a wide screen the Menu button is hidden", /\.dash-menu-btn \{ display: none; \}/.test(wide));
check("on a wide screen the page's buttons stay in the bar",
      /\.dash-menu, \.dash-menu-own \{ display: contents; \}/.test(wide));
check("the open menu button is blue", /\.dash-menu-btn\[aria-expanded="true"\] \{\s*background: var\(--accent\)/.test(CHROME));
const GLASS = fs.readFileSync(path.join(PAGES, "dashboards-glass.css"), "utf8");
check("and blue in glass, which recolours every bar button",
      /:root\[data-look="glass"\] \.dash-menu-btn\[aria-expanded="true"\] \{\s*background: var\(--accent\)/.test(GLASS));

done();
