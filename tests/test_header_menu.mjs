// Filename:    test_header_menu.mjs
// Description: More, the way to everything a phone's bar has no room for. It
//              took the place of the header's Menu button (3.76.0) in 3.109.0:
//              the panel opens and shuts on More, shuts on a choice, on Escape
//              (focus back to More) and on a press outside it. Drives the
//              shipped dashboards-nav.js against a small fake page. And the
//              sheet: the panel and the button exist only under 700 px.
// Author:      CliveS & Claude Sonnet 5.6
// Date:        22-12-2026
// Version:     2.0
//
// Run: node tests/test_header_menu.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { frame, read } from "./lib/navpage.mjs";

const CHROME = read("dashboards-chrome.css");
const EVERYTHING = { recordings: true, trips: true };

const p = frame({ url: "/public/dashboards/room.html", config: EVERYTHING });
const more = p.one(".dn-more"), panel = p.doc.getElementById("dash-more");
const isOpen = () => panel.hidden === false && more.getAttribute("aria-expanded") === "true";
check("More is a real button that names its panel",
      more.tagName === "BUTTON" && more.getAttribute("aria-controls") === "dash-more" && more.textContent === "More");
check("shut at first", !isOpen() && panel.hidden === true);
p.press(more); check("More opens it", isOpen());
p.press(more); check("More again shuts it", !isOpen());
const words = panel.children.map(a => a.textContent);
check("it holds Find, the sections the bar has not, then Every page and This screen",
      words.join() === "Find a page, a room or a thing,Money,Heating,What’s on,History,System,Every page,This screen", words.join());
check("each with an icon", panel.children.every(a => a.querySelector(".dn-ico")));
p.press(more); p.press(panel.children[0]);
check("a choice shuts it", !isOpen());
p.press(more); p.press(panel.children[0].querySelector(".dn-name"));
check("and so does a press on the words of one", !isOpen());
p.press(more); p.press(panel);
check("a press on the panel itself leaves it open", isOpen());
p.press(p.main);
check("a press outside shuts it", !isOpen() && p.doc.activeElement !== more);
// 22-12-2026: the tap that shut the sheet also pressed what lay under it, and
// on a phone's Home that is the garage door and the front door's lock.
{
    const door = p.doc.createElement("button"); let opened = 0;
    door.addEventListener("click", () => { opened++; });
    p.main.appendChild(door);
    p.press(more); p.press(door);
    check("the press that shuts it does nothing else, whatever is under it", !isOpen() && opened === 0, opened);
    p.press(door);
    check("and the next one works as ever", opened === 1);
    p.press(more); p.say("pointerdown", p.main); p.say("pointercancel", p.main);
    check("a finger that scrolls the page instead leaves no press waiting to be lost", p.click(door) && opened === 2);
    p.press(more); p.say("pointerdown", p.main); p.key("Tab");
    check("nor does a press let go elsewhere, once a key is used", p.click(door) && opened === 3);
    p.press(more);
    check("the bar's own links still work under one press", p.press(p.all(".dn-list > a")[1]) && !isOpen());
}
p.press(more); p.key("Escape");
check("Escape shuts it and hands focus to More", !isOpen() && p.doc.activeElement === more);
p.doc.activeElement = null; p.key("Escape");
check("Escape on a shut panel takes no focus", p.doc.activeElement === null);
p.press(more); p.DashNav.close();
check("the wall panel's way home can shut it", !isOpen());

// Which of the bar's five is the chosen one.
check("on a page the bar holds, More is not chosen", !p.one(".dn-more").hasAttribute("data-current"));
for (const url of ["money.html", "heating.html", "settings.html", "menu.html", "menu.html#screen"]) {
    const q = frame({ url: "/public/dashboards/" + url, config: EVERYTHING });
    check(`${url}: More is chosen`, q.one(".dn-more").getAttribute("data-current") === "true");
}

// No page without the frame's own place gets one.
const bare = frame({ header: false, url: "/public/dashboards/room.html" });
check("a page with no head gets no row of section pages", !bare.one("[data-dn-row]"));

// The sheet: the button and the panel belong to the bar.
const wide = CHROME.replace(/@media \(max-width: 699px\)[\s\S]*?\n\}\n/g, "");
check("from 700 px there is no More", /\.dn-more \{ display: none; \}/.test(wide)
      && /@media \(min-width: 700px\) \{ \.dn-panel \{ display: none; \} \}/.test(CHROME));
check("the sections the bar has no room for are left out of it",
      /\.dn-list > \.dn-rest \{ display: none; \}/.test(CHROME));
check("More is blue when it is the chosen one", /\.dn-more\[data-current\] \{ background: var\(--accent\)/.test(CHROME));
done();
