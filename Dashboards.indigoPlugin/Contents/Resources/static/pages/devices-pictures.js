/* Filename:    devices-pictures.js
 * Description: The drawings on the Devices page (devices.html): one for each
 *              kind of thing, on a 48 by 48 grid, in the colour of the words
 *              around them. Drawn for these pages; nobody's product picture.
 *
 *                DevicePictures.svg('laptop')   a string, "" for a kind not drawn
 *
 *              Each is [outline, detail]: the detail is drawn fainter.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        29-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const box = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}z`;
    const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`;
    const dot = (x, y) => `M${x} ${y}h.01`;
    const P = {
        mini: [box(6, 18, 36, 15, 5), dot(36, 26) + "M12 33v2h24v-2M12 26h8"],
        laptop: [box(10, 10, 28, 20, 2.5) + "M4 34h40l-2 4H6z", "M20 34h8"],
        desktop: [box(6, 8, 36, 24, 2.5) + "M20 32l-2 8h12l-2-8", "M14 40h20M6 27h36"],
        nas: [box(9, 7, 30, 34, 3), "M15 13v17M21 13v17M27 13v17M33 13v17M15 35.5h12" + dot(33, 35.5)],
        server: [box(8, 8, 32, 14, 3) + box(8, 26, 32, 14, 3), dot(14, 15) + dot(14, 33) + "M22 15h12M22 33h12"],
        phone: [box(14, 5, 20, 38, 4.5), "M21 9.5h6M20 39h8"],
        tablet: [box(9, 5, 30, 38, 3.5), "M20 39h8"],
        router: [box(15, 7, 18, 34, 8), "M15 30h18M20 14h8" + dot(24, 35.5)],
        ap: [ring(24, 24, 17), ring(24, 24, 7)],
        switch: [box(4, 16, 40, 16, 2.5), "M10 22h4v4h-4zM18 22h4v4h-4zM26 22h4v4h-4zM34 22h4v4h-4z"],
        hub: [box(11, 20, 26, 20, 4) + "M17 20V8M31 20V8", dot(18, 30) + dot(24, 30) + "M29 30h3"],
        battery: [box(12, 8, 24, 34, 3.5) + "M19 8V5h10v3", "M25 15l-5 10h8l-5 10"],
        charger: [box(9, 6, 20, 36, 4) + "M29 22h4a4 4 0 0 1 4 4v7a3 3 0 0 0 6 0V18", "M20 13l-4 8h6l-4 8"],
        heating: ["M8 12v24M16 9v30M24 9v30M32 9v30M40 12v24", "M8 17h32M8 31h32"],
        camera: [box(5, 13, 27, 16, 5) + "M32 18l9-4v14l-9-4M18 29v6a4 4 0 0 0 4 4h8", ring(13, 21, 3)],
        lock: [box(10, 21, 28, 21, 4) + "M16 21v-6a8 8 0 0 1 16 0v6", "M24 29v6"],
        garage: ["M5 20L24 8l19 12v21H5z", "M11 41V24h26v17M11 30h26M11 36h26"],
        weather: ["M24 24v19M17 43h14M10 14a14 8 0 0 0 28 0", ring(24, 15, 3) + "M24 12V6"],
        air: [box(13, 5, 22, 38, 7), "M18 25h12M18 30h12M18 35h12" + ring(24, 14, 4)],
        washer: [box(8, 5, 32, 38, 3) + ring(24, 27, 10), "M8 13h32M13 9h8M16 28c3-3 5 2 8 0s5-3 8-1" + dot(35, 9)],
        fridge: [box(12, 4, 24, 39, 3) + "M12 18h24", "M17 10v4M17 23v7"],
        tv: [box(4, 9, 40, 25, 2.5), "M14 40l3-6M34 40l-3-6"],
        speaker: [box(13, 5, 22, 38, 5) + ring(24, 29, 7), ring(24, 13, 2.5) + dot(24, 29)],
        box: [box(5, 18, 38, 13, 3), dot(11, 24.5) + "M18 24.5h12M37 24.5h.01M11 31v3M37 31v3"]
    };
    function svg(kind) {
        const p = Object.prototype.hasOwnProperty.call(P, kind) && P[kind];
        return p ? `<svg class="v-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="${p[0]}"/><path class="v-faint" d="${p[1]}"/></svg>` : "";
    }
    root.DevicePictures = { svg, kinds: Object.keys(P) };
    if (typeof module !== "undefined" && module.exports) module.exports = root.DevicePictures;
})(typeof window !== "undefined" ? window : globalThis);
