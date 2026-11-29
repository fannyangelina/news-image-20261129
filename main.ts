// news-image-20261129 v2 — "The World in One Day", results edition.
// Sums up Sunday 29 November 2026 in one 1024x1024 PNG.
// Drawn from scratch in this file: own PNG encoder, own vector stroke
// font, own layout. Node 22 stdlib only, no network, deterministic output.
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- PNG ----
// CRC-32 (IEEE) table, built once at startup.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG(w: number, h: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------ framebuffer --
const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const PAPER = rgb("#f7f1de");
const INK = rgb("#191919");
const RED = rgb("#b01e28");
const NAVY = rgb("#1e3a5f");
const GOLD = rgb("#c8a24a");
const BLUE = rgb("#7fa3c8");
const SKY = rgb("#cfdce9");
const CREAM2 = rgb("#efe7cd");
const GREY = rgb("#6b6558");
const WHITE = rgb("#fdfbf3");
const GREEN = rgb("#1e6b3a");

function setPix(x: number, y: number, c: [number, number, number]): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const o = (yi * W + xi) * 3;
  px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let o = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
      o += 3;
    }
  }
}

// Scanline polygon fill (even-odd).
function fillPoly(pts: [number, number][], c: [number, number, number]): void {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k]));
      const xb = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = xa; x <= xb; x++) setPix(x, y, c);
    }
  }
}

function disc(cx: number, cy: number, r: number, c: [number, number, number]): void {
  const n = 14;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  fillPoly(pts, c);
}

function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: [number, number, number]): void {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const r = w / 2;
  if (len < 0.001) { disc(x1, y1, r, c); return; }
  const nx = (-dy / len) * r, ny = (dx / len) * r;
  fillPoly(
    [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]],
    c,
  );
  disc(x1, y1, r, c);
  disc(x2, y2, r, c);
}

function polyline(pts: [number, number][], w: number, c: [number, number, number]): void {
  for (let i = 0; i + 1 < pts.length; i++) thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c);
  for (const p of pts) disc(p[0], p[1], w / 2, c);
}

function hline(x: number, y: number, w: number, t: number, c: [number, number, number]): void {
  fillRect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, t: number, c: [number, number, number]): void {
  fillRect(x, y, t, h, c);
}

// ------------------------------------------------------------- stroke font --
// One-stroke vector font, drawn by me on a 5-wide x 9-tall grid.
// x: 0..4, y: 0 cap-top, 2 x-height top, 6 baseline, 8 descender.
// Advance is 6 units for every glyph (monospace, newspaper feel).
// Encoding: strokes separated by "|", points "x,y" separated by spaces.
const FONT: Record<string, string> = {
  "A": "0,6 2,0 4,6|1,4 3,4",
  "B": "0,6 0,0 2.5,0 3.5,1 2.5,2 0,2|2.5,2 3.5,3 3.5,5 2.5,6 0,6",
  "C": "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5",
  "D": "0,6 0,0 3,0 4,2 4,4 3,6 0,6",
  "E": "4,0 0,0 0,6 4,6|0,3 3,3",
  "F": "0,6 0,0 4,0|0,3 3,3",
  "G": "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3",
  "H": "0,0 0,6|4,0 4,6|0,3 4,3",
  "I": "0,0 4,0|2,0 2,6|0,6 4,6",
  "J": "3,0 3,5 2,6 1,6 0,5",
  "K": "0,0 0,6|4,0 0,3 4,6",
  "L": "0,0 0,6 4,6",
  "M": "0,6 0,0 2,3 4,0 4,6",
  "N": "0,6 0,0 4,6 4,0",
  "O": "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0",
  "P": "0,6 0,0 3,0 4,1 4,2 3,3 0,3",
  "Q": "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|2.5,4 4,6",
  "R": "0,6 0,0 3,0 4,1 4,2 3,3 0,3|2,3 4,6",
  "S": "4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5",
  "T": "0,0 4,0|2,0 2,6",
  "U": "0,0 0,5 1,6 3,6 4,5 4,0",
  "V": "0,0 2,6 4,0",
  "W": "0,0 1,6 2,3 3,6 4,0",
  "X": "0,0 4,6|4,0 0,6",
  "Y": "0,0 2,3 4,0|2,3 2,6",
  "Z": "0,0 4,0 0,6 4,6",
  "a": "1,2 3,2 4,3 4,5 3,6 1,6 0,5 0,3 1,2|4,2 4,6",
  "b": "0,0 0,6|0,3 1,3 3,3 4,4 4,5 3,6 1,6 0,5",
  "c": "4,3 3,2 1,2 0,3 0,5 1,6 3,6 4,5",
  "d": "1,3 3,3 4,4 4,5 3,6 1,6 0,5 0,4 1,3|4,0 4,6",
  "e": "4,4 3,3 1,2 0,3 0,5 1,6 3,6 4,5|0,4 3,4",
  "f": "2,6 2,0 3,0 4,1|1,2 3,2",
  "g": "1,2 3,2 4,3 4,5 3,6 1,6 0,5 0,3 1,2|4,5 4,7 3,8 1,8 0,7",
  "h": "0,0 0,6|0,3 1,2 3,2 4,3 4,6",
  "i": "2,2 2,6|2,0 2,0",
  "j": "3,2 3,7 2,8 1,8 0,7|3,0 3,0",
  "k": "0,0 0,6|4,2 1,4 4,6",
  "l": "2,0 2,6",
  "m": "0,2 0,6|0,2 1,2 2,3 2,6|2,3 3,2 4,3 4,6",
  "n": "0,2 0,6|0,2 1,2 3,2 4,3 4,6",
  "o": "1,2 3,2 4,3 4,5 3,6 1,6 0,5 0,3 1,2",
  "p": "0,2 0,8|0,4 1,3 3,3 4,4 4,5 3,6 1,6 0,5",
  "q": "1,3 3,3 4,4 4,5 3,6 1,6 0,5 0,4 1,3|4,3 4,8",
  "r": "0,2 0,6|0,3 2,2 3,2 4,3",
  "s": "4,3 3,2 1,2 0,3 0,4 1,5 3,5 4,6 3,6 1,6 0,5",
  "t": "2,1 2,6 3,6|1,3 3,3",
  "u": "0,2 0,5 1,6 3,6 4,5 4,2",
  "v": "0,2 2,6 4,2",
  "w": "0,2 1,6 2,4 3,6 4,2",
  "x": "0,2 4,6|4,2 0,6",
  "y": "0,2 2,5 4,2|2,5 2,8 1,8 0,7",
  "z": "0,2 4,2 0,6 4,6",
  "0": "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0",
  "1": "1,1 2,0 2,6|0,6 4,6",
  "2": "0,1 1,0 3,0 4,1 4,2 0,6 4,6",
  "3": "0,1 1,0 3,0 4,1 4,2 2,3|2,3 4,3 4,5 3,6 1,6 0,5",
  "4": "3,0 3,6|0,4 4,4|0,4 3,0",
  "5": "4,0 0,0 0,3 2,3 4,3 4,5 3,6 1,6 0,5",
  "6": "4,0 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 3,3 1,3 0,4",
  "7": "0,0 4,0 2,6",
  "8": "1,0 3,0 4,1 4,2 3,3 1,3 0,2 0,1 1,0|1,3 3,3 4,4 4,5 3,6 1,6 0,5 0,4 1,3",
  "9": "0,5 1,6 3,6 4,5 4,1 3,0 1,0 0,1 0,3 1,3 3,3 4,4",
  ".": "2,6 2,6",
  ",": "2,6 2,7 1,8",
  ":": "2,2 2,2|2,5 2,5",
  ";": "2,2 2,2|2,5 2,6 1,7",
  "'": "2,0 2,2",
  '"': "1,0 1,2|3,0 3,2",
  "-": "0,4 4,4",
  "–": "0,4 4,4",
  "—": "0,4 4,4",
  "(": "3,0 2,1 2,5 3,6",
  ")": "1,0 2,1 2,5 1,6",
  "/": "4,6 0,0",
  "%": "0,0 4,6|1,1 1,1|3,5 3,5",
  "+": "2,1 2,5|0,3 4,3",
  "=": "0,2 4,2|0,4 4,4",
  "!": "2,0 2,4|2,6 2,6",
  "?": "1,1 2,0 3,0 4,1 4,2 3,3 2,3 2,4|2,6 2,6",
  "$": "2,0 2,6|4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5",
  "·": "2,3 2,3",
  "•": "2,2 3,3 2,4 1,3 2,2",
  "*": "2,0 2,4|0,1 4,3|4,1 0,3",
  "_": "0,6 4,6",
  ">": "0,0 4,3 0,6",
  "<": "4,0 0,3 4,6",
  "|": "2,0 2,6",
  "\\": "0,0 4,6",
  "^": "0,3 2,0 4,3",
  "`": "1,0 3,2",
  " ": "",
};

const GLYPHS = new Map<string, [number, number][][]>();
for (const [ch, enc] of Object.entries(FONT)) {
  const strokes: [number, number][][] = [];
  if (enc) {
    for (const s of enc.split("|")) {
      const pts: [number, number][] = [];
      for (const p of s.trim().split(/\s+/)) {
        const [a, b] = p.split(",");
        pts.push([parseFloat(a), parseFloat(b)]);
      }
      strokes.push(pts);
    }
  }
  GLYPHS.set(ch, strokes);
}

const ADV = 6; // advance width in font units

function textWidth(s: string, scale: number): number {
  return s.length * ADV * scale;
}

// Draw one glyph at (x, y) = top-left of the em box (y is cap top).
// Glyphs are narrowed to 82% of the advance so letters keep air between them.
function drawGlyph(ch: string, x: number, y: number, scale: number, w: number, c: [number, number, number]): void {
  const strokes = GLYPHS.get(ch);
  if (!strokes) return;
  for (const st of strokes) {
    const pts: [number, number][] = st.map(([gx, gy]) => [x + gx * scale * 0.82, y + gy * scale]);
    if (pts.length === 1) disc(pts[0][0], pts[0][1], w / 2, c);
    else polyline(pts, w, c);
  }
}

function drawText(s: string, x: number, y: number, scale: number, c: [number, number, number], weight: number): void {
  const w = Math.max(1, scale * weight);
  let cx = x;
  for (const ch of s) {
    drawGlyph(ch, cx, y, scale, w, c);
    cx += ADV * scale;
  }
}

// Greedy word wrap into at most two lines with different widths.
function wrap2(s: string, n1: number, n2: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  let max = n1;
  for (const word of words) {
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= max) cur += " " + word;
    else {
      lines.push(cur);
      if (lines.length === 1) { max = n2; cur = word; }
      else { cur = word; }
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}
function wrapText(s: string, maxChars: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    if (!cur) {
      if (word.length <= maxChars) cur = word;
      else {
        // hard-split a long word
        let rest = word;
        while (rest.length > maxChars) { lines.push(rest.slice(0, maxChars)); rest = rest.slice(maxChars); }
        cur = rest;
      }
    } else if (cur.length + 1 + word.length <= maxChars) {
      cur += " " + word;
    } else {
      lines.push(cur);
      if (word.length <= maxChars) cur = word;
      else {
        let rest = word;
        while (rest.length > maxChars) { lines.push(rest.slice(0, maxChars)); rest = rest.slice(maxChars); }
        cur = rest;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------- content --
// Every number below was verified against 2+ primary sources on 29-30 Nov
// 2026 (Reuters, AP, AFP, BBC, FIA, Formula 1, ATP, OPEC, BFS, Interior
// Ministry of Spain via sptimes.es live count, CEC Taiwan, INE, USGS).
// Spain figures are the PROVISIONAL count at 98.0% counted, 22:36 UTC.

interface Hero {
  pin: number; kicker: string; chip: string; badge: string;
  headline: string; body: string; why: string; source: string;
  strip: string; // abstract strip style
}

const HEROES: Hero[] = [
  {
    pin: 1, kicker: "MADRID · ELECTION", chip: "133 SEATS · PP WINS", badge: "OFFICIAL",
    headline: "PP wins Spain; Sanchez concedes",
    body: "PP takes 133 of 350 seats on 98% counted; PSOE 115, Vox 52. Bloc holds 187.",
    why: "WHY IT MATTERS: A far-right-backed government is in reach.",
    source: "INTERIOR MINISTRY · REUTERS · EFE", strip: "bars",
  },
  {
    pin: 2, kicker: "VIENNA · OIL", chip: "NO 2027 QUOTAS", badge: "OFFICIAL",
    headline: "OPEC+ defers 2027 quotas to June",
    body: "No 2027 quota table; Q1 targets stay put. The Iraq capacity row runs to March.",
    why: "WHY IT MATTERS: The 2027 surplus must clear on price alone.",
    source: "OPEC · REUTERS · BLOOMBERG", strip: "drop",
  },
  {
    pin: 3, kicker: "LUSAIL · FORMULA 1", chip: "10TH WIN OF 2026", badge: "CONFIRMED",
    headline: "Antonelli wins Qatar by 31.5s",
    body: "Champion beats Russell, hurt by debris; Piastri third. Verstappen seals title P2.",
    why: "WHY IT MATTERS: Mercedes' most dominant night of the season.",
    source: "FIA · FORMULA 1", strip: "flag",
  },
  {
    pin: 4, kicker: "BOLOGNA · TENNIS", chip: "4TH STRAIGHT TITLE", badge: "CONFIRMED",
    headline: "Italy beats Spain 2-1 in Davis Cup",
    body: "Musetti and Vavassori take the decider 6-2, 7-5. Alcaraz had levelled the tie at 1-1.",
    why: "WHY IT MATTERS: The first four-peat since the USA in 1968-72.",
    source: "ATP · DAVIS CUP", strip: "court",
  },
  {
    pin: 5, kicker: "BERN · REFERENDUM", chip: "2 YES · 2 NO", badge: "OFFICIAL",
    headline: "Swiss back fireworks ban",
    body: "Fireworks pass 59.8%; arms easing 54.3%. VAT rise fails; couples tax fails too.",
    why: "WHY IT MATTERS: A neutral state eases arms rules, quiets skies.",
    source: "FEDERAL STATISTICAL OFFICE", strip: "ballot",
  },
  {
    pin: 6, kicker: "KYIV · DIPLOMACY", chip: "FRONT-LINE FREEZE", badge: "REPORTED",
    headline: "Zelenskyy offers front-line truce",
    body: "Kyiv will halt fighting where armies stand, he tells Al Jazeera.",
    why: "WHY IT MATTERS: Kyiv's clearest offer yet to freeze the war.",
    source: "AL JAZEERA · REUTERS", strip: "dove",
  },
  {
    pin: 7, kicker: "STRAIT OF HORMUZ · WAR", chip: "TWO TANKERS — CLAIM", badge: "CLAIM",
    headline: "Iran says two more tankers hit mines",
    body: "The Guard says two tankers hit mines near Khasab; ships unnamed, claim unverified.",
    why: "WHY IT MATTERS: Every hull is a rumour until it is named.",
    source: "IRGC · REUTERS", strip: "sea",
  },
  {
    pin: 8, kicker: "TAIPEI · ELECTION", chip: "KMT 11 · DPP 10", badge: "CONFIRMED",
    headline: "Final count: KMT keeps Taipei",
    body: "KMT 11 of 22, DPP 10, one independent. Nuclear vote 7.43M-4.56M.",
    why: "WHY IT MATTERS: The DPP's best local night in a decade.",
    source: "CEC FINAL TALLY · TAIPEI TIMES", strip: "bars",
  },
  {
    pin: 9, kicker: "MELBOURNE · ELECTION", chip: "LABOR OUT", badge: "CONFIRMED",
    headline: "Coalition wins Victoria",
    body: "Labor's 12-year run ends; Jess Wilson, 36, is the first woman premier.",
    why: "WHY IT MATTERS: Generational change in Australia's second state.",
    source: "ABC · AAP", strip: "bars",
  },
  {
    pin: 10, kicker: "JERUSALEM · POLITICS", chip: "TALKS END", badge: "REPORTED",
    headline: "Unity talks end with no deal",
    body: "Eisenkot ends two hours of talks citing 'significant gaps'.",
    why: "WHY IT MATTERS: The unity bid fails; caretaker limbo stays.",
    source: "FRANCE 24 · REUTERS", strip: "table",
  },
  {
    pin: 11, kicker: "ASADABAD · DISASTER", chip: "10 DEAD · 110 HURT", badge: "CONFIRMED",
    headline: "School blast toll: 10 dead, 110 hurt",
    body: "A depot beside the school blew up on Saturday; most victims are children.",
    why: "WHY IT MATTERS: The year's deadliest school blast in Afghanistan.",
    source: "AP · BBC", strip: "skyline",
  },
  {
    pin: 12, kicker: "MOE BYE · WAR", chip: "21 KILLED", badge: "REPORTED",
    headline: "Strikes kill 21 at a wedding",
    body: "Aircraft bombed a wedding house; five children among the 21 dead.",
    why: "WHY IT MATTERS: The week's worst single strike in Myanmar.",
    source: "AFP · BBC", strip: "skyline",
  },
  {
    pin: 13, kicker: "GAZA CITY · WAR", chip: "MSF TOLL 17", badge: "REPORTED",
    headline: "Funerals for two MSF watchmen killed",
    body: "Two guards buried; MSF toll reaches 17. Israel blames Hamas; MSF: unarmed.",
    why: "WHY IT MATTERS: Aid staff buried faster than replaced.",
    source: "MSF · REUTERS", strip: "sea",
  },
  {
    pin: 14, kicker: "RIYADH · WAR", chip: "5 STRIKES CLAIMED", badge: "CLAIM",
    headline: "Houthis claim Jeddah port hit",
    body: "Houthis claim five strikes incl. Jeddah port; none confirmed. Coalition hit 24.",
    why: "WHY IT MATTERS: The war moves to the ports of the Red Sea.",
    source: "REUTERS · AFP", strip: "sea",
  },
];

const KPIS: [string, string][] = [
  ["133", "PP seats, wins Spain"],
  ["187", "PP+Vox+UPN over 176"],
  ["52", "Vox +19 seats, 2023"],
  ["$95.44", "Brent close Fri 27 Nov"],
  ["10", "Antonelli wins, 2026"],
  ["2-1", "Italy 2-1 Spain"],
];

// Region tally — sums exactly to 39 (14 heroes + 25 also-on).
const TALLY: [string, number, string][] = [
  ["WORLD", 1, "#8a7a4a"], ["EUROPE", 13, "#b01e28"], ["ASIA-PACIFIC", 8, "#c85a1e"],
  ["MIDDLE EAST", 6, "#1e6b3a"], ["AMERICAS", 1, "#1e3a5f"], ["AFRICA", 1, "#6b4a1e"],
  ["BUSINESS", 2, "#3a6b8a"], ["SPORT", 5, "#5a3a8a"], ["SCIENCE/TECH", 1, "#4a7a6b"],
  ["WEATHER", 1, "#7a6b1e"],
];

const TIMELINE: [string, string][] = [
  ["03:40", "Tanker hits mine"],
  ["05:11", "MSF statement"],
  ["08:00", "Spain polls open"],
  ["11:00", "Swiss polls close"],
  ["13:00", "OPEC+ meets"],
  ["15:47", "Cygnus lifts off"],
  ["16:00", "Qatar GP starts"],
  ["19:00", "Spain polls close"],
];

const ALSO: string[] = [
  "15. KAMCHATKA M6.7 quake, 188 km deep; no damage. (USGS)",
  "16. TBILISI Mass rally marks EU-freeze anniversary. (AFP)",
  "17. TIRANA 30 hurt as student protest turns violent. (AP)",
  "18. LONDON Hull beat Palace 3-2; Palace 6th straight defeat. (SKY)",
  "19. MONTEVIDEO Palmeiras beat Estudiantes 1-0. (CONMEBOL)",
  "20. PIURA Record 143mm rain in 24h; 400 rescued. (AL JAZEERA)",
  "21. CAPE CANAVERAL Cygnus XL lifts off for ISS. (NASA)",
  "22. LONDON UK net migration 77,000, lowest since 1997. (ONS)",
  "23. NIZHYN 7 killed in strike on an enterprise. (REPORTS)",
  "24. ROSTOV Refinery and Samara station fires. (REPORTS)",
  "25. MADRID 1.6M first-time voters; 61,000 tables. (INE)",
  "26. YUNLIN Yunlin by 173 votes; Hualien by 357. (CEC)",
  "27. TAIWAN Councils: KMT 341, DPP 309, TPP 34. (CEC)",
  "28. MOSCOW 123 drones destroyed near the capital. (REPORTS)",
  "29. GAZA CITY MSF clinic saw 91,700 patients in 2026. (MSF)",
  "30. JAZAN Refinery (400,000 bpd) hit Nov 26. (REUTERS)",
  "31. BERN 13th pension: 2.8M pensioners, avg CHF 1,580. (SRF)",
  "32. LONDON Arsenal 2-2 Man City; Bournemouth 2-1 Fulham. (TNT)",
  "33. NEW YORK Black Friday online sales $13.1bn. (ADOBE)",
  "34. MELBOURNE Greens win 8 seats, Labor 6. (GUARDIAN)",
  "35. ISLAMABAD Pakistan sends troops to Saudi Arabia. (REUTERS)",
  "36. WORLD 8 shipping groups write to EU over Hormuz. (SHIPPING)",
  "37. KYIV Russia says it hit a Kyiv substation. (REUTERS)",
  "38. TBILISI Ex-president Zourabichvili joins the march. (REPORTS)",
  "39. JOHANNESBURG Maribe-Ngouka dies at 71. (REPORTS)",
];

const DATECHECK =
  "CONFIRMED: official count. OFFICIAL: government statement. REPORTED: wires, unverified. " +
  "CLAIM: one side's word. Spain is PROVISIONAL: 98.0% counted at 22:36 UTC; seats can still " +
  "change. Early wires said PP 134, Vox 53; the count now has PP 133, Vox 52. " +
  "OPEC+ published NO 2027 quota table: Q1 unchanged is the delegates' account; the decision waits until " +
  "6 June 2027. Davis Cup: Italy won 2-1, not Spain. Left out as " +
  "other days' news: Brentford 4-0 and the LA quake (28 Nov); France's recession, Uganda's Ebola trial (27 Nov). Still to come: Spain's final count; OPEC+ capacity review by March 2027.";

// ----------------------------------------------------------------- layout --

const M = 14; // side margin
const CW = 996; // content width

function drawStrip(x: number, y: number, w: number, kind: string, chip: string): void {
  fillRect(x, y, w, 15, SKY);
  const accent = NAVY;
  if (kind === "bars") {
    const hs = [6, 12, 9, 14, 7, 11, 5];
    for (let i = 0; i < hs.length; i++) {
      fillRect(x + 8 + i * 9, y + 15 - hs[i], 6, hs[i], i % 2 ? RED : accent);
    }
  } else if (kind === "drop") {
    disc(x + 20, y + 9, 4, BLUE);
    fillPoly([[x + 20, y + 1], [x + 25, y + 9], [x + 15, y + 9]], BLUE);
  } else if (kind === "flag") {
    for (let i = 0; i < 10; i++) {
      fillRect(x + 8 + i * 8, y + 2, 8, 5, i % 2 ? INK : WHITE);
      fillRect(x + 8 + i * 8, y + 8, 8, 5, i % 2 ? WHITE : INK);
    }
  } else if (kind === "court") {
    fillRect(x + 8, y + 3, 60, 9, rgb("#3a7a4a"));
    hline(x + 8, y + 7, 60, 1, WHITE);
    vline(x + 38, y + 3, 9, 1, WHITE);
  } else if (kind === "ballot") {
    for (let i = 0; i < 4; i++) {
      fillRect(x + 8 + i * 14, y + 3, 9, 9, WHITE);
      polyline([[x + 9 + i * 14, y + 8], [x + 11 + i * 14, y + 10], [x + 15 + i * 14, y + 4]], 1.6, i % 2 ? GREEN : RED);
    }
  } else if (kind === "sea") {
    for (let r = 0; r < 3; r++) {
      const yy = y + 3 + r * 4;
      for (let i = 0; i < 8; i++) {
        thickLine(x + 8 + i * 9, yy, x + 13 + i * 9, yy + 2, 1.4, BLUE);
      }
    }
  } else if (kind === "skyline") {
    const hs = [8, 13, 6, 11, 14, 7, 10];
    for (let i = 0; i < hs.length; i++) {
      fillRect(x + 8 + i * 10, y + 15 - hs[i], 8, hs[i], i % 2 ? GOLD : accent);
    }
  } else if (kind === "table") {
    fillRect(x + 8, y + 4, 26, 7, NAVY);
    fillRect(x + 38, y + 4, 26, 7, RED);
    hline(x + 8, y + 7, 56, 1, WHITE);
  } else if (kind === "line") {
    polyline(
      [[x + 8, y + 11], [x + 20, y + 4], [x + 32, y + 12], [x + 44, y + 3], [x + 56, y + 10], [x + 68, y + 5]],
      1.8, RED,
    );
  }
  // chip, right-aligned inside the strip
  const cs = 1.05;
  const cw = textWidth(chip, cs) + 10;
  fillRect(x + w - cw - 4, y + 2, cw, 11, INK);
  drawText(chip, x + w - cw + 1, y + 3.5, cs, WHITE, 0.6);
}

function badgeColor(badge: string): [number, number, number] {
  if (badge === "CONFIRMED") return GREEN;
  if (badge === "OFFICIAL") return NAVY;
  if (badge === "CLAIM") return RED;
  return rgb("#9a7a10"); // REPORTED
}

function drawCard(h: Hero, x: number, y: number, w: number, ht: number): void {
  fillRect(x, y, w, ht, WHITE);
  // thin border
  hline(x, y, w, 1, INK); hline(x, y + ht - 1, w, 1, INK);
  vline(x, y, ht, 1, INK); vline(x + w - 1, y, ht, 1, INK);
  drawStrip(x + 1, y + 1, w - 2, h.strip, h.chip);
  // pin number
  disc(x + 12, y + 26, 8.5, RED);
  const pinS = String(h.pin).length > 1 ? 1.3 : 1.5;
  drawText(String(h.pin), x + 12 - (textWidth(String(h.pin), pinS) / 2), y + 20.5, pinS, WHITE, 0.7);
  // kicker + badge
  drawText(h.kicker, x + 24, y + 20, 1.25, RED, 0.75);
  const bs = 1.05;
  const bw = textWidth(h.badge, bs) + 8;
  fillRect(x + w - bw - 5, y + 19, bw, 11, badgeColor(h.badge));
  drawText(h.badge, x + w - bw - 1, y + 20.5, bs, WHITE, 0.6);
  // headline, 2 lines
  const hl = wrapText(h.headline, 19);
  let cy = y + 31;
  for (const line of hl.slice(0, 2)) {
    drawText(line, x + 6, cy, 1.9, INK, 0.65);
    cy += 16;
  }
  // body, up to 3 lines
  const bl = wrapText(h.body, 29);
  cy = y + 62;
  for (const line of bl.slice(0, 3)) {
    drawText(line, x + 6, cy, 1.28, INK, 0.45);
    cy += 12;
  }
  // why: red prefix + content wrapped 20 chars on line 1, 36 on line 2
  const whyContent = h.why.replace(/^WHY IT MATTERS:\s*/, "");
  const wl = wrap2(whyContent, 20, 36);
  drawText("WHY IT MATTERS:", x + 6, y + 96, 1.05, RED, 0.7);
  if (wl[0]) drawText(wl[0], x + 6 + textWidth("WHY IT MATTERS:", 1.05), y + 96, 1.05, INK, 0.45);
  if (wl[1]) drawText(wl[1], x + 6, y + 106, 1.05, INK, 0.45);
  // source
  drawText(h.source, x + 6, y + ht - 8, 1.12, GREY, 0.55);
}

// Rough continent outlines (lon, lat) — simplified, recognisable.
const CONTINENTS: [number, number][][] = [
  [[-168, 66], [-140, 70], [-125, 72], [-110, 73], [-95, 80], [-85, 70], [-75, 62], [-60, 60], [-55, 47], [-70, 42], [-75, 35], [-80, 26], [-85, 30], [-90, 21], [-97, 16], [-105, 20], [-115, 28], [-125, 40], [-125, 48], [-135, 58], [-155, 60], [-168, 66]],
  [[-80, 10], [-75, 5], [-70, 0], [-60, -5], [-50, -5], [-40, -10], [-35, -20], [-40, -30], [-50, -35], [-60, -40], [-70, -50], [-75, -40], [-70, -20], [-80, -5]],
  [[-10, 36], [-10, 43], [-2, 48], [0, 50], [5, 58], [10, 58], [18, 56], [21, 55], [28, 60], [30, 70], [40, 68], [45, 60], [40, 55], [30, 50], [28, 45], [22, 40], [15, 38], [10, 37], [3, 36], [-2, 36]],
  [[-17, 15], [-10, 30], [0, 36], [10, 37], [20, 32], [30, 31], [35, 28], [43, 12], [51, 10], [48, 0], [40, -10], [35, -20], [30, -30], [20, -35], [15, -30], [12, -18], [13, -5], [9, 4], [-8, 5], [-17, 15]],
  [[30, 70], [45, 68], [60, 70], [70, 72], [90, 75], [110, 76], [130, 72], [150, 70], [170, 66], [180, 65], [170, 60], [160, 55], [150, 45], [140, 40], [130, 35], [127, 35], [122, 30], [115, 22], [108, 12], [105, 5], [100, 8], [95, 15], [90, 22], [85, 20], [80, 10], [75, 8], [70, 20], [65, 25], [60, 25], [55, 26], [50, 29], [48, 30], [45, 35], [42, 40], [40, 45], [35, 50], [30, 60], [30, 70]],
  [[113, -22], [114, -30], [115, -35], [120, -34], [130, -32], [137, -35], [140, -38], [145, -38], [150, -37], [153, -32], [153, -27], [150, -22], [146, -19], [142, -15], [142, -11], [137, -12], [135, -15], [132, -12], [130, -13], [126, -14], [122, -17], [118, -20], [113, -22]],
];

// hero pin positions [lon, lat]
const PINS: [number, number][] = [
  [-3.7, 40.4], [16.4, 48.2], [51.5, 25.4], [11.3, 44.5], [7.4, 46.9],
  [30.5, 50.4], [56.5, 26.5], [121.6, 25.0], [145.0, -37.8], [35.2, 31.8],
  [71.1, 34.9], [96.6, 19.6], [34.5, 31.5], [46.7, 24.7],
];

function drawMap(x: number, y: number, w: number, ht: number): void {
  fillRect(x, y, w, ht, WHITE);
  hline(x, y, w, 1, INK); hline(x, y + ht - 1, w, 1, INK);
  vline(x, y, ht, 1, INK); vline(x + w - 1, y, ht, 1, INK);
  drawText("WHERE IT HAPPENED", x + 6, y + 5, 1.35, INK, 0.8);
  const mx = x + 4, my = y + 20, mw = w - 8, mh = ht - 38;
  fillRect(mx, my, mw, mh, rgb("#dfe9f2"));
  const px2 = (lon: number) => mx + ((lon + 180) / 360) * mw;
  const py2 = (lat: number) => my + ((75 - lat) / 135) * mh;
  for (const cont of CONTINENTS) {
    fillPoly(cont.map(([lo, la]) => [px2(lo), py2(la)] as [number, number]), rgb("#e3d3a8"));
  }
  for (let i = 0; i < PINS.length; i++) {
    const [lo, la] = PINS[i];
    disc(px2(lo), py2(la), 7, RED);
    const num = String(i + 1);
    const ms = num.length > 1 ? 1.15 : 1.35;
    drawText(num, px2(lo) - (textWidth(num, ms) / 2), py2(la) - 4.5, ms, WHITE, 0.7);
  }
  drawText("pins = pictured stories 1-14", x + 6, y + ht - 11, 1.12, GREY, 0.55);
}

// ------------------------------------------------------------------- main --
function main(): void {
  fillRect(0, 0, W, H, PAPER);

  // Top strip
  drawText("THE WORLD IN ONE DAY", M, 7, 2.0, INK, 0.85);
  const right = "39 DATED STORIES · 10 REGIONS · ALL FROM SUNDAY 29 NOVEMBER 2026";
  drawText(right, M + CW - textWidth(right, 1.35), 9, 1.35, GREY, 0.6);
  hline(M, 24, CW, 2, INK);

  // Masthead
  drawText("Sunday 29 November 2026", M, 28, 6.0, INK, 0.8);
  drawText("PP wins Spain · OPEC+ defers 2027 quotas · Antonelli takes Qatar", M, 70, 2.3, RED, 0.65);
  hline(M, 90, CW, 3, INK);

  // KPI strip
  const kw = CW / 6;
  for (let i = 0; i < KPIS.length; i++) {
    const bx = M + i * kw;
    if (i > 0) vline(bx, 96, 50, 1, GREY);
    drawText(KPIS[i][0], bx + 8, 98, 4.0, RED, 0.85);
    drawText(KPIS[i][1], bx + 8, 128, 1.2, INK, 0.55);
  }
  hline(M, 148, CW, 1, INK);

  // Region tally: proportional bar + labelled legend
  let total = 0;
  for (const t of TALLY) total += t[1];
  let tx = M;
  for (const [name, n, col] of TALLY) {
    const seg = (n / total) * CW;
    fillRect(tx, 154, seg, 12, rgb(col));
    tx += seg;
  }
  let lx = M;
  for (const [name, n, col] of TALLY) {
    const label = name + " " + n;
    fillRect(lx, 172, 8, 8, rgb(col));
    drawText(label, lx + 11, 171, 1.15, INK, 0.7);
    lx += 11 + textWidth(label, 1.15) + 10;
  }

  // UTC timeline
  fillRect(M, 186, CW, 26, NAVY);
  drawText("SUNDAY IN UTC", M + 6, 193, 1.3, GOLD, 0.8);
  const tw = (CW - 120) / TIMELINE.length;
  for (let i = 0; i < TIMELINE.length; i++) {
    const ex = M + 120 + i * tw;
    drawText(TIMELINE[i][0], ex, 190, 1.4, GOLD, 0.75);
    const lab = wrapText(TIMELINE[i][1], 17);
    drawText(lab[0] || "", ex, 201, 1.0, WHITE, 0.55);
  }

  // Hero grid: 4 x 4; row 4 holds heroes 13-14 and the map spans cols 3-4.
  const colW = 243, rowH = 126, gap = 6;
  const gy = 218;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const cx = M + c * (colW + gap);
      const cy = gy + r * (rowH + gap);
      const idx = r * 4 + c;
      if (r === 3 && c === 2) drawMap(cx, cy, colW * 2 + gap, rowH);
      else if (r === 3 && c === 3) { /* map spans this cell */ }
      else drawCard(HEROES[idx], cx, cy, colW, rowH);
    }
  }

  // Also-on section
  const ay = gy + 4 * rowH + 3 * gap + 6; // 746
  drawText("ALSO ON SUNDAY 29 NOVEMBER — 25 MORE DATED STORIES", M, ay, 1.9, INK, 0.85);
  const srcs = "SOURCES: REUTERS · AP · AFP · BBC · USGS · ATP · FIA · NASA · CEC · INE · MSF · ONS";
  drawText(srcs, M + CW - textWidth(srcs, 1.1), ay + 3, 1.1, GREY, 0.55);
  hline(M, ay + 16, CW, 2, INK);
  const colW3 = 324, colGap = 12;
  for (let i = 0; i < ALSO.length; i++) {
    const col = Math.floor(i / 9);
    const row = i % 9;
    const ax = M + col * (colW3 + colGap);
    const ayy = ay + 22 + row * 19;
    const lines = wrapText(ALSO[i], 43);
    drawText(String(i + 15) + ".", ax, ayy, 1.15, RED, 0.75);
    const numW = textWidth(String(i + 15) + ". ", 1.15);
    drawText(lines[0].replace(/^\d+\.\s*/, ""), ax + numW, ayy, 1.15, INK, 0.5);
    if (lines[1]) drawText(lines[1], ax + numW, ayy + 9, 1.15, INK, 0.5);
  }

  // DATE CHECK
  const dy = ay + 22 + 9 * 19 + 8; // 945
  fillRect(M, dy, 92, 74, RED);
  drawText("DATE", M + 10, dy + 8, 2.6, WHITE, 0.85);
  drawText("CHECK", M + 10, dy + 26, 2.6, WHITE, 0.85);
  drawText("—", M + 10, dy + 48, 2.6, WHITE, 0.85);
  const dcLines = wrapText(DATECHECK, 108);
  let dcy = dy + 2;
  for (const line of dcLines.slice(0, 7)) {
    drawText(line, M + 102, dcy, 1.35, INK, 0.55);
    dcy += 10.5;
  }

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG(W, H, px);
  writeFileSync(outDir + "/entry.png", png);
  chmodSync(outDir + "/entry.png", 0o644);
  console.log("wrote " + outDir + "/entry.png " + png.length + " bytes " + W + "x" + H);
}

main();
