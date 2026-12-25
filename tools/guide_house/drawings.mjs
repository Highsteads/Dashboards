// Filename:    tools/guide_house/drawings.mjs
// Description: What the made-up house's cameras "see", and the map of a
//              made-up trip: plain shapes drawn here, as SVG. No photograph is
//              used and nothing is fetched. Each view has a day and an evening.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

const W = 1280, H = 720;
const rect = (x, y, w, h, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const poly = (points, fill, more = "") => `<polygon points="${points}" fill="${fill}" ${more}/>`;
const disc = (x, y, r, fill, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const blob = (x, y, rx, ry, fill, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const line = (d, colour, w, more = "") => `<path d="${d}" stroke="${colour}" stroke-width="${w}" fill="none" stroke-linecap="round" ${more}/>`;
const tree = (x, y, s, leaf = "#6d9a5b") => rect(x - 9 * s, y, 18 * s, 90 * s, "#7d6450") + blob(x, y - 40 * s, 82 * s, 78 * s, leaf) + blob(x - 48 * s, y - 4 * s, 52 * s, 46 * s, leaf) + blob(x + 50 * s, y - 8 * s, 56 * s, 48 * s, "#7ba868");
const bush = (x, y, s, leaf = "#5f8d52") => blob(x, y, 62 * s, 40 * s, leaf) + blob(x + 46 * s, y + 6 * s, 46 * s, 32 * s, "#70a05f");
const sky = (to = 330) => rect(0, 0, W, to, "url(#sky)") + blob(260, 90, 120, 26, "#fff", 'opacity=".75"') + blob(340, 74, 80, 30, "#fff", 'opacity=".75"') + blob(960, 130, 140, 24, "#fff", 'opacity=".6"');
const fence = (x, y, n, h, colour = "#b08d6a") => Array.from({ length: n }, (_, i) => rect(x + i * 34, y, 30, h, i % 2 ? colour : "#a7835f")).join("");
const car = (x, y, s, body = "#4d7f9e") => `<g transform="translate(${x} ${y}) scale(${s})">${blob(150, 128, 170, 16, "#000", 'opacity=".18"')}${poly("52,62 92,14 206,14 252,62", "#2f4653")}${poly("66,60 98,22 146,22 146,60", "#b9d3df")}${poly("154,60 154,22 200,22 236,60", "#b9d3df")}<rect x="6" y="56" width="288" height="56" rx="20" fill="${body}"/>${rect(20, 82, 260, 5, "#3d6780")}${disc(70, 112, 27, "#26292c")}${disc(70, 112, 13, "#b8bdc1")}${disc(232, 112, 27, "#26292c")}${disc(232, 112, 13, "#b8bdc1")}<rect x="276" y="68" width="16" height="13" rx="5" fill="#fff3c4"/></g>`;

const VIEWS = {
    drive: { day: sky(330) + blob(1100, 330, 420, 90, "#93b981") + blob(180, 330, 380, 70, "#86ae74") + blob(600, 326, 300, 34, "#7fa56a") + rect(0, 320, W, 400, "#86ab70") + poly("430,320 760,320 1120,720 90,720", "#c3bdb2") + line("M595 320 L600 720", "#b1aa9e", 5) + tree(130, 330, 1.25) + tree(1090, 300, 1.4) +
            fence(0, 292, 13, 62) + fence(762, 292, 16, 62) + bush(950, 390, 1.2) + bush(1160, 470, 1.6) + bush(120, 500, 1.4) + rect(424, 238, 26, 96, "#8f7a68") + rect(742, 238, 26, 96, "#8f7a68") + disc(437, 232, 15, "#efe6cf") + disc(755, 232, 15, "#efe6cf"),
        lamps: [[437, 232, 150], [755, 232, 150], [600, 640, 380]] },
    porch: { day: rect(0, 0, W, H, "#c9b59c") + Array.from({ length: 12 }, (_, i) => line(`M0 ${i * 62 + 20} H1280`, "#bba68b", 3)).join("") + rect(700, 60, 360, 600, "#efeae0") + rect(730, 90, 300, 570, "#3f6b62") + rect(770, 130, 95, 190, "#a9c9cf") + rect(895, 130, 95, 190, "#a9c9cf") + rect(770, 360, 95, 230, "#38625a") + rect(895, 360, 95, 230, "#38625a") + disc(1008, 372, 11, "#d8b86a") + rect(838, 336, 84, 14, "#d8b86a") +
            rect(0, 660, W, 60, "#9b958a") + rect(640, 640, 480, 30, "#b7b1a5") + `<rect x="1110" y="250" width="70" height="98" rx="12" fill="#3a3d40"/>` + disc(1145, 290, 17, "#8fb6c9") + `<rect x="150" y="300" width="330" height="240" rx="6" fill="#efeae0"/>` + rect(172, 322, 286, 196, "#b8d3da") + line("M315 322 V518 M172 420 H458", "#efeae0", 9) +
            poly("560,560 640,560 625,660 575,660", "#b4694b") + bush(596, 520, 1.05) + poly("1120,570 1210,570 1194,660 1136,660", "#b4694b") + bush(1160, 528, 1.1, "#6d9a5b") + poly("620,20 1140,20 1180,64 580,64", "#7a4b3c"),
        lamps: [[1145, 200, 260], [880, 110, 320]] },
    garage: { day: rect(0, 0, W, H, "#dcd8cf") + poly("0,0 1280,0 1080,150 200,150", "#c9c4b9") + rect(200, 150, 880, 330, "#e8e4db") + poly("200,480 1080,480 1280,720 0,720", "#a9a59c") + rect(330, 175, 620, 305, "#f4f2ec") + Array.from({ length: 5 }, (_, i) => line(`M330 ${225 + i * 51} H950`, "#d5d1c6", 5)).join("") + line("M640 175 V480", "#e3dfd5", 3) +
            poly("0,130 160,210 160,480 0,560", "#cbb99a") + poly("0,250 160,300 160,312 0,266", "#8e7452") + poly("0,390 160,400 160,412 0,406", "#8e7452") + rect(20, 196, 46, 62, "#b4694b") + rect(80, 226, 40, 66, "#5d8aa8") + rect(26, 326, 60, 70, "#7e9b6a") + rect(1118, 250, 118, 330, "#f7f7f5", 'rx="8"') + line("M1118 370 H1236", "#d2d2cd", 5) + rect(1132, 330, 8, 30, "#a7a7a2") + rect(1132, 390, 8, 50, "#a7a7a2") +
            rect(1000, 300, 44, 74, "#3c4246", 'rx="10"') + disc(1022, 326, 11, "#63c48b") + line("M1022 374 C1012 450 970 490 890 504", "#3c4246", 8) + car(420, 362, 1.55),
        lamps: [[1022, 326, 80]] },
    garden: { day: sky(280) + blob(300, 300, 460, 80, "#8cb57a") + rect(0, 300, W, 420, "#8fbb72") + Array.from({ length: 6 }, (_, i) => poly(`${i * 230 - 60},300 ${i * 230 + 55},300 ${i * 260 - 10},720 ${i * 260 - 150},720`, "#98c47b", 'opacity=".7"')).join("") + fence(0, 226, 38, 92) + tree(240, 300, 1.55) + tree(1130, 300, 1.2, "#e3b7c4") +
            rect(820, 210, 190, 160, "#9b7a5c") + poly("800,214 915,140 1030,214", "#6d5a4a") + rect(890, 268, 56, 102, "#6f553f") + rect(836, 244, 38, 38, "#b8d3da") + poly("0,560 560,600 520,720 0,720", "#cfc8bb") + rect(170, 560, 210, 14, "#8b6b4e") + line("M196 574 V650 M354 574 V650", "#8b6b4e", 12) + rect(130, 612, 120, 12, "#8b6b4e") + rect(310, 612, 120, 12, "#8b6b4e") +
            [[640, 372], [688, 384], [736, 370], [600, 388]].map(([x, y], i) => bush(x, y, 0.6) + disc(x - 10, y - 12, 8, ["#e2809a", "#f1c75b", "#fff", "#c79be0"][i]) + disc(x + 24, y - 4, 7, ["#f1c75b", "#fff", "#e2809a", "#f1c75b"][i])).join(""),
        lamps: [[640, 372, 200], [915, 236, 210], [270, 540, 260]] },
    side: { day: sky(260) + rect(0, 0, 420, H, "#c39a7c") + Array.from({ length: 14 }, (_, i) => line(`M0 ${i * 52 + 26} H420`, "#b48b6d", 3)).join("") + poly("420,0 470,0 470,430 420,520", "#a98264") + rect(420, 260, 860, 460, "#8fb27c") + poly("420,520 560,430 830,430 1000,720 180,720", "#cbc4b7") + fence(830, 210, 14, 300) + rect(552, 206, 288, 232, "#8f6f52") + Array.from({ length: 7 }, (_, i) => rect(558 + i * 40, 212, 34, 220, i % 2 ? "#a07d5e" : "#997657")).join("") +
            line("M562 420 L832 226", "#7e6046", 12) + disc(816, 330, 10, "#3a3d40") + rect(538, 190, 20, 260, "#7e6046") + rect(836, 190, 20, 260, "#7e6046") + rect(250, 470, 120, 170, "#4e7f63", 'rx="8"') + rect(244, 456, 132, 22, "#416b53", 'rx="6"') + rect(110, 486, 120, 170, "#55636e", 'rx="8"') + rect(104, 472, 132, 22, "#47535c", 'rx="6"') + bush(1080, 560, 1.6) + bush(960, 640, 1.3),
        lamps: [[430, 120, 420]] } };

/* A camera's picture at a moment. */
export function view(key, { evening = false, small = false } = {}) {
    const v = VIEWS[key], id = key + (evening ? "e" : "d");
    const dark = evening ? rect(0, 0, W, H, "#0d1830", 'opacity=".66"') + v.lamps.map(([x, y, r], i) => `<radialGradient id="g${id}${i}"><stop offset="0" stop-color="#ffd98a" stop-opacity=".62"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>${disc(x, y, r, `url(#g${id}${i})`)}`).join("") : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${small ? 480 : W}" height="${small ? 270 : H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fc9e6"/><stop offset="1" stop-color="#e3f0f6"/></linearGradient></defs>${v.day}${dark}</svg>`;
}

/* ── a trip ──────────────────────────────────────────────────────────────── */
const place = (x, y, name, dy = -24) => `<text x="${x}" y="${y + dy}" font-size="27" fill="#4c5a4c" text-anchor="middle" font-family="-apple-system,Helvetica,sans-serif">${name}</text>`;
/* No such coast and no such villages: a line that wanders between made-up names. way: to the nearest and back
   ("near"), to the coast and home by another road ("far"), or that with the third village on the way home ("round"). */
export function map(kind = "big", way = "far") {
    const size = kind === "small" ? [320, 240] : kind === "phone" ? [780, 780] : [1200, 900], w = 1200, h = kind === "phone" ? 1200 : 900, up = kind === "phone" ? 150 : 0;
    const mark = (x, y, t, c) => disc(x, y, 25, "#fff") + disc(x, y, 21, c) + `<text x="${x}" y="${y + 10}" font-size="27" font-weight="600" fill="#fff" text-anchor="middle" font-family="-apple-system,Helvetica,sans-serif">${t}</text>`;
    const road = "M250 640 C330 600 380 560 430 500 S560 430 640 420 S770 340 850 300 S960 250 975 215", back = "M975 215 C930 330 900 420 830 480 S640 580 560 610 S360 680 250 640", part = "M250 640 C330 600 380 560 430 500 S560 430 640 420", side = "M560 610 C606 570 604 480 640 420", inland = "M975 215 C930 330 900 420 830 480 S640 580 560 610";
    const went = { near: [part], far: [road, back], round: [road, inland, side] }[way], stops = { near: [[640, 420]], far: [[975, 215], [560, 610]], round: [[975, 215], [560, 610], [640, 420]] }[way];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}" viewBox="0 0 ${w} ${h}">${rect(0, 0, w, h, "#e9eddf")}<g transform="translate(0 ${up})">${poly("760,-200 1200,-200 1200,520 1110,430 1060,300 1010,190 930,120 840,60", "#b9d9e6")}${blob(300, 270, 190, 110, "#cfe0bd")}${blob(720, 690, 230, 110, "#cfe0bd")}${blob(110, 520, 120, 80, "#d8e5c8")}` +
        line("M-20 380 C160 420 300 470 430 500 S700 660 820 920", "#fff", 16) + line("M640 420 C620 300 560 160 580 -40", "#fff", 12) + line(road, "#fff", 22) + line(back, "#fff", 18) + line(side, "#fff", 12) + line("M0 760 C240 730 380 760 470 800 S760 850 1200 700", "#b9d9e6", 12) +
        went.map((d, i) => line(d, "#2f78c4", 9, i ? 'opacity=".75"' : "")).join("") + place(250, 640, "Home", 58) + place(640, 420, "Longmere", -36) + place(948, 215, "Harbourton", -40) + place(560, 610, "Ashby Cross", 58) + place(300, 262, "Quillow Wood", 0) + place(1100, 120, "The Reach", 0) +
        mark(250, 640, "H", "#4c7a5a") + stops.map(([x, y], i) => mark(x, y, i + 1, "#2f78c4")).join("") + "</g></svg>";
}
