// Filename:    tools/guide_house/png.mjs
// Description: Makes a screenshot smaller: the same picture in at most 256
//              colours, with node's own zlib and no package. The colours are
//              the commonest of the picture and then those that differ most, so
//              text and flat cards stay as they were.
// Author:      CliveS & Claude Opus 5.6
// Date:        25-12-2026
// Version:     1.0

import zlib from "node:zlib";

const TABLE = Int32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const ROUGH = 0.9;      // how far off a point is on average, squared, before the rings show
const crc = b => { let c = -1; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4, "latin1"); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, data.length + 8)), data.length + 8); return b; };

/* An 8-bit RGB or RGBA picture that is not interlaced, as Chrome writes them: { w, h, rgb }. */
export function decode(png) {
    let at = 8, w, h, n; const parts = [];
    while (at < png.length) { const len = png.readUInt32BE(at), type = png.toString("latin1", at + 4, at + 8), data = png.subarray(at + 8, at + 8 + len); if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); n = { 2: 3, 6: 4 }[data[9]]; if (data[8] !== 8 || !n || data[12]) throw new Error("not a picture of Chrome's"); } if (type === "IDAT") parts.push(data); at += len + 12; }
    const raw = zlib.inflateSync(Buffer.concat(parts)), row = w * n, all = Buffer.alloc(row * h), rgb = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
        const kind = raw[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
        for (let x = 0; x < row; x++) {
            const a = x >= n ? all[to + x - n] : 0, b = y ? all[to + x - row] : 0, c = x >= n && y ? all[to + x - row - n] : 0;
            let add = 0; if (kind === 1) add = a; else if (kind === 2) add = b; else if (kind === 3) add = (a + b) >> 1; else if (kind === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
            all[to + x] = raw[from + x] + add;
        }
    }
    for (let i = 0; i < w * h; i++) { rgb[i * 3] = all[i * n]; rgb[i * 3 + 1] = all[i * n + 1]; rgb[i * 3 + 2] = all[i * n + 2]; }
    return { w, h, rgb };
}

/* All its colours, each row told by its difference from the one above or beside it. */
export function full(png, w, h, rgb) {
    const row = w * 3, out = Buffer.alloc((row + 1) * h), tries = [1, 2, 4].map(() => Buffer.alloc(row));
    for (let y = 0; y < h; y++) {
        const sums = [0, 0, 0], at = y * row;
        for (let x = 0; x < row; x++) {
            const v = rgb[at + x], a = x >= 3 ? rgb[at + x - 3] : 0, b = y ? rgb[at + x - row] : 0, c = x >= 3 && y ? rgb[at + x - row - 3] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
            [v - a, v - b, v - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)].forEach((d, k) => { tries[k][x] = d; sums[k] += Math.min(d & 255, 256 - (d & 255)); });
        }
        const best = sums.indexOf(Math.min(...sums)); out[y * (row + 1)] = [1, 2, 4][best]; tries[best].copy(out, y * (row + 1) + 1);
    }
    const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
    return Buffer.concat([png.subarray(0, 8), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(out, { level: 9, memLevel: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/* `most` bytes: a picture whose soft shades 256 colours would turn to rings keeps all of its own, where they fit. */
export function smaller(png, most = 0) {
    const { w, h, rgb } = decode(png), count = new Map();
    for (let i = 0; i < rgb.length; i += 3) { const c = rgb[i] << 16 | rgb[i + 1] << 8 | rgb[i + 2]; count.set(c, (count.get(c) || 0) + 1); }
    const colours = [...count].sort((a, b) => b[1] - a[1]), far = (a, b) => { const r = (a >> 16) - (b >> 16), g = (a >> 8 & 255) - (b >> 8 & 255), l = (a & 255) - (b & 255); return 3 * r * r + 5 * g * g + 2 * l * l; };
    // The 40 commonest, and then again and again the one that is worst served, weighed by how much of the picture it is.
    const palette = colours.slice(0, 40).map(c => c[0]), rest = colours.slice(0, 24000), gap = rest.map(([c]) => Math.min(...palette.map(p => far(c, p))));
    while (palette.length < 256) { let best = -1, most = 0; for (let i = 0; i < rest.length; i++) { const v = gap[i] * Math.sqrt(rest[i][1]); if (v > most) { most = v; best = i; } } if (best < 0) break; const p = rest[best][0]; palette.push(p); for (let i = 0; i < rest.length; i++) { const d = far(rest[i][0], p); if (d < gap[i]) gap[i] = d; } }
    const near = new Map(), index = c => { let i = near.get(c); if (i === undefined) { let d = Infinity; palette.forEach((p, k) => { const v = far(c, p); if (v < d) { d = v; i = k; } }); near.set(c, i); } return i; };
    let off = 0; for (const [c, n] of colours) off += n * far(c, palette[index(c)]);
    if (off / (w * h) > ROUGH && most) { const whole = full(png, w, h, rgb); if (whole.length <= most) return whole; }
    const rough = off / (w * h) > ROUGH;
    // What a point loses to its colour is handed on to those beside and below it, so that a soft shade stays soft. A point that has its own colour hands on nothing: text stays sharp.
    const rows = Buffer.alloc((w + 1) * h); let here = new Float32Array((w + 2) * 3), under = new Float32Array((w + 2) * 3); const held = v => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
    for (let y = 0, i = 0; y < h; y++, [here, under] = [under, here.fill(0)]) for (let x = 0; x < w; x++, i += 3) {
        const k = (x + 1) * 3, own = rgb[i] << 16 | rgb[i + 1] << 8 | rgb[i + 2], exact = !rough || palette[index(own)] === own;
        const got = exact ? [rgb[i], rgb[i + 1], rgb[i + 2]] : [0, 1, 2].map(j => held(rgb[i + j] + here[k + j])), at = index(got[0] << 16 | got[1] << 8 | got[2]), p = palette[at]; rows[y * (w + 1) + 1 + x] = at;
        if (!exact) [p >> 16, p >> 8 & 255, p & 255].forEach((v, j) => { const e = (got[j] - v) / 16; here[k + 3 + j] += e * 7; under[k - 3 + j] += e * 3; under[k + j] += e * 5; under[k + 3 + j] += e; });
    }
    const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
    return Buffer.concat([png.subarray(0, 8), chunk("IHDR", head), chunk("PLTE", Buffer.from(palette.flatMap(p => [p >> 16, p >> 8 & 255, p & 255]))), chunk("IDAT", zlib.deflateSync(rows, { level: 9, memLevel: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
