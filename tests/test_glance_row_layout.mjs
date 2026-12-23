// Filename:    test_glance_row_layout.mjs
// Description: How Home's cards sit on each width. It held the three-card
//              glance row (Energy, Solar, Weather; v3.3.0), which the new
//              Home page (3.109.0) replaced: the answer with Battery and
//              Better off today beside it, favourites, then two columns that
//              become one list on a phone. Sections that hide themselves must
//              leave no hole, so none is pinned to a grid row. The page's own
//              style holds the order (2.1): each column closes up by itself.
// Author:      CliveS & Claude Opus 5
// Date:        04-09-2026
// Version:     2.1 (22-12-2026: the picture at every width, favourites in the left column)
//
// Run: node tests/test_glance_row_layout.mjs   (exit 0 = pass)

import { check, done } from "./lib/check.mjs";
import { pageSource } from "./lib/home.mjs";

const html = pageSource();
const css = pageSource("dashboards-blocks.css").replace(/\/\*[\s\S]*?\*\//g, "");
const own = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1].replace(/\/\*[\s\S]*?\*\//g, "");
const body = html.slice(html.indexOf("<body"), html.indexOf("</main>"));
const at = id => body.indexOf(`id="${id}"`);
const inOrder = ids => ids.every((id, i) => at(id) > 0 && (!i || at(id) > at(ids[i - 1])));

check("the answer, the picture, the two cards, then the columns",
      inOrder(["reflector-note", "house-banner", "top3", "ans-title", "look", "peek", "card-battery", "card-money", "home", "favourites"]));
check("the left column: favourites, Rooms, Cameras, Earlier today", inOrder(["home", "favourites", "s-rooms", "s-cams", "s-earlier", "s-plan"]));
check("the right column: Coming up, Power now, the car charger, Weather",
      inOrder(["s-plan", "s-coming", "s-power", "charger-row", "s-weather"]));

// The media block for phones is the one that hides Power now.
const phone = css.slice(css.lastIndexOf("@media", css.indexOf("body[data-page=home] #s-power")), css.indexOf("body[data-page=home] #s-power") + 80);
check("there is a phone layout", /max-width:\s*699px/.test(phone));
const at699 = own.slice(own.indexOf("@media (max-width: 699px) {\n            #home"), own.indexOf("@media (min-width: 560px)"));
const place = id => Number((new RegExp(`#${id} \\{ order: (\\d) \\}`.replace("(\\d) ", "(\\d); ")).exec(at699) || [])[1]);
check("on a phone the favourites come before the two cards",
      place("favourites") === 1 && /\.d-top3>a\.d-card\{[^}]*order:2/.test(phone) && /#home, #home > \.d-stack \{ display: contents; \}/.test(at699), at699);
check("the picture is shown at every width", /#peek \{ display: block;/.test(own) && !/#peek[^{]*\{[^}]*display: none/.test(own));
check("Power now is not on a phone", /body\[data-page=home\] #s-power\{display:none\}/.test(phone));

const order = ["s-coming", "s-rooms", "s-cams", "s-power", "s-weather", "s-earlier"]
    .map(id => Number((new RegExp(`(?:^|[}\\n])\\s*#${id}\\{order:(\\d)\\}`).exec(css) || [])[1]));
check("in one column: Coming up, Rooms, Cameras, then Weather",
      order.join(",") === "1,2,3,4,5,6", order.join(","));
const onPhone = ["s-coming", "s-rooms", "s-cams", "charger-row", "s-weather", "s-earlier"].map(place);
check("and the same on a phone, after the favourites and the two cards", onPhone.join(",") === "3,4,5,6,7,8", onPhone.join(","));
check("a column with nothing in it gives its room to the other", /#home\.h-one > \.d-stack \{ grid-column: 1 \/ -1; \}/.test(own));
check("two cards side by side under the answer on a tablet",
      /\.d-top3>a\.d-card\{grid-column:span 6\}/.test(css));
check("a lone card takes the whole row", /\.d-top3\.d-two>a\.d-card\{grid-column:1\/-1\}/.test(css));
check("no section is pinned to a grid row, so a hidden one leaves no hole",
      !/#s-[a-z]+\s*\{[^}]*grid-row:/.test(css + html));

done();
