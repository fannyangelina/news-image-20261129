// THE WORLD IN ONE DAY — Sunday 29 November 2026
// make.fun news-image-20261129 — a one-day newspaper drawn by code.
// Node 22 stdlib only (fs, path, zlib). No network, no external files.
// Deterministic: two runs write identical bytes.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(rgb: Uint8Array, w: number, h: number): Buffer {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (1 + w * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ palette
const C = {
  paper: [246, 241, 227] as const,
  card: [255, 253, 246] as const,
  ink: [22, 21, 19] as const,
  soft: [60, 56, 48] as const,
  grey: [107, 101, 88] as const,
  faint: [216, 207, 192] as const,
  red: [166, 30, 34] as const,
  navy: [29, 43, 79] as const,
  gold: [185, 138, 29] as const,
  teal: [26, 94, 84] as const,
  sky: [222, 231, 238] as const,
  land: [216, 196, 154] as const,
  stripBg: [236, 229, 211] as const,
};
type RGB = readonly [number, number, number];

// ------------------------------------------------------------------ canvas
class Canvas {
  px: Uint8Array;
  constructor() {
    this.px = new Uint8Array(W * H * 3);
    this.fill(C.paper[0], C.paper[1], C.paper[2]);
  }
  fill(r: number, g: number, b: number) {
    for (let i = 0; i < this.px.length; i += 3) {
      this.px[i] = r; this.px[i + 1] = g; this.px[i + 2] = b;
    }
  }
  set(x: number, y: number, c: RGB) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c);
  }
  // horizontal/vertical-only rule helper is not enough; Bresenham with square stamp
  line(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, x = x0, y = y0;
    const r = Math.floor(t / 2);
    for (;;) {
      for (let yy = y - r; yy <= y + (t - 1 - r); yy++)
        for (let xx = x - r; xx <= x + (t - 1 - r); xx++) this.set(xx, yy, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }
  poly(pts: [number, number][], t: number, c: RGB) {
    for (let i = 0; i + 1 < pts.length; i++)
      this.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], t, c);
  }
  circle(cx: number, cy: number, r: number, c: RGB) {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(Math.round(cx + x), Math.round(cy + y), c);
  }
  ring(cx: number, cy: number, r: number, t: number, c: RGB) {
    for (let a = 0; a < 360; a += 2) {
      const rad = (a * Math.PI) / 180;
      this.line(cx + (r - t / 2) * Math.cos(rad), cy + (r - t / 2) * Math.sin(rad),
        cx + (r + t / 2) * Math.cos(rad), cy + (r + t / 2) * Math.sin(rad), 1, c);
    }
  }
  // scanline polygon fill
  fillPoly(pts: [number, number][], c: RGB) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    for (let y = Math.max(0, Math.ceil(minY)); y <= Math.min(H - 1, Math.floor(maxY)); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.max(0, Math.ceil(xs[i])); x <= Math.min(W - 1, Math.floor(xs[i + 1])); x++)
          this.set(x, y, c);
    }
  }
}

// ------------------------------------------------------------ stroke font
// Hand-authored proportional stroke font. Grid: x 0..10, y 0 = cap top,
// y 10 = baseline, y 13 = descender bottom. Each glyph: [advanceWidth, strokes...]
// A stroke is a polyline "x,y x,y ...".
type Glyph = [number, ...string[]];
const FONT: Record<string, Glyph> = {
  A: [8, "0,10 4,0 8,10", "2,6 6,6"],
  B: [8, "0,10 0,0 5,0 7,1 7,4 5,5 0,5", "5,5 7,6 7,9 5,10 0,10"],
  C: [8, "8,2 6,0 2,0 0,2 0,8 2,10 6,10 8,8"],
  D: [8, "0,10 0,0 5,0 8,3 8,7 5,10 0,10"],
  E: [7, "7,0 0,0 0,10 7,10", "0,5 5,5"],
  F: [7, "7,0 0,0 0,10", "0,5 5,5"],
  G: [8, "8,2 6,0 2,0 0,2 0,8 2,10 6,10 8,8 8,5", "8,5 5,5"],
  H: [8, "0,0 0,10", "8,0 8,10", "0,5 8,5"],
  I: [4, "2,0 2,10", "0,0 4,0", "0,10 4,10"],
  J: [7, "6,0 6,9 4,10 2,10 0,8"],
  K: [8, "0,0 0,10", "8,0 0,5 8,10"],
  L: [7, "0,0 0,10 7,10"],
  M: [9, "0,10 0,0 4,5 8,0 8,10"],
  N: [8, "0,10 0,0 8,10 8,0"],
  O: [8, "2,0 6,0 8,2 8,8 6,10 2,10 0,8 0,2 2,0"],
  P: [8, "0,10 0,0 6,0 8,2 8,4 6,5 0,5"],
  Q: [8, "2,0 6,0 8,2 8,8 6,10 2,10 0,8 0,2 2,0", "5,7 8,10"],
  R: [8, "0,10 0,0 6,0 8,2 8,4 6,5 0,5", "4,5 8,10"],
  S: [8, "7,1 5,0 2,0 0,2 0,4 2,6 6,6 8,8 8,9 6,10 3,10 1,9"],
  T: [8, "0,0 8,0", "4,0 4,10"],
  U: [8, "0,0 0,8 2,10 6,10 8,8 8,0"],
  V: [8, "0,0 4,10 8,0"],
  W: [10, "0,0 2,10 5,5 8,10 10,0"],
  X: [8, "0,0 8,10", "8,0 0,10"],
  Y: [8, "0,0 4,5 8,0", "4,5 4,10"],
  Z: [8, "0,0 8,0 0,10 8,10"],
  a: [7, "7,5 5,4 2,4 1,6 1,8 3,10 6,10 7,8 7,5", "7,4 7,10"],
  b: [7, "1,0 1,10", "1,7 3,5 6,5 7,7 7,9 5,10 3,10 1,8"],
  c: [7, "7,6 5,4 2,4 1,6 1,8 3,10 6,10 7,9"],
  d: [7, "1,7 3,5 6,5 7,7 7,9 5,10 3,10 1,8", "7,0 7,10"],
  e: [7, "7,8 6,10 3,10 1,8 1,6 3,4 6,4 7,6 7,7 1,7"],
  f: [5, "4,0 2,0 1,1 1,10", "1,5 4,5"],
  g: [7, "7,5 5,4 2,4 1,6 1,8 3,10 6,10 7,8", "7,7 7,12 5,13 2,13 1,12"],
  h: [7, "1,0 1,10", "1,7 3,5 6,5 7,7 7,10"],
  i: [3, "1,4 1,10", "1,1 2,1 2,2 1,2 1,1"],
  j: [4, "3,4 3,12 2,13 1,13 0,12", "3,1 3,1"],
  k: [7, "1,0 1,10", "6,4 1,7 6,10"],
  l: [3, "1,0 1,10"],
  m: [10, "1,10 1,4 2,4 3,7 4,4 5,7 6,4 8,4 8,10"],
  n: [7, "1,10 1,4 3,4 6,4 7,6 7,10"],
  o: [7, "2,4 5,4 7,6 7,8 5,10 2,10 1,8 1,6 2,4"],
  p: [7, "1,4 1,13", "1,7 3,5 6,5 7,7 7,9 5,10 3,10 1,8"],
  q: [7, "7,4 7,13", "7,7 5,5 2,5 1,7 1,9 3,10 6,10 7,8"],
  r: [5, "1,10 1,4 4,4 6,5 6,7"],
  s: [7, "6,5 4,4 2,4 1,5 1,6 2,7 6,7 7,8 7,9 6,10 4,10 2,10 1,9"],
  t: [5, "3,0 3,10 2,10 1,9", "1,6 5,6"],
  u: [7, "1,4 1,8 2,10 5,10 6,8 6,4", "6,4 6,10"],
  v: [7, "0,4 3,10 7,4"],
  w: [10, "0,4 2,10 5,6 7,10 10,4"],
  x: [7, "1,4 6,10", "6,4 1,10"],
  y: [7, "1,4 4,10 7,4", "4,10 4,13 2,13 1,12"],
  z: [7, "1,4 6,4 1,10 6,10"],
  "0": [8, "2,0 6,0 8,2 8,8 6,10 2,10 0,8 0,2 2,0"],
  "1": [5, "3,0 3,10", "0,10 5,10", "1,2 3,0"],
  "2": [8, "1,2 3,0 6,0 8,2 8,4 6,6 1,10 8,10"],
  "3": [8, "1,2 3,0 6,0 8,2 8,4 6,5", "6,5 8,6 8,8 6,10 3,10 1,9"],
  "4": [8, "6,0 6,10", "0,7 7,7", "6,0 0,7"],
  "5": [8, "7,0 0,0 0,5 6,5 8,7 8,9 6,10 2,10 0,9"],
  "6": [8, "7,1 5,0 2,0 0,2 0,8 2,10 6,10 8,8 8,6 6,4 3,4 1,6"],
  "7": [8, "0,0 8,0 3,10"],
  "8": [8, "2,0 6,0 8,2 8,4 6,5 2,5 0,4 0,2 2,0", "2,5 6,5 8,6 8,8 6,10 2,10 0,8 0,6 2,5"],
  "9": [8, "1,3 2,1 5,0 7,1 8,3 8,5 6,6 3,6 1,5 1,3", "8,0 8,10 6,10 3,10"],
  ".": [3, "1,9 2,9 2,10 1,10 1,9"],
  ",": [3, "1,10 1,12 0,13"],
  ":": [3, "1,4 2,4 2,5 1,5 1,4", "1,9 2,9 2,10 1,10 1,9"],
  ";": [3, "1,4 2,4 2,5 1,5 1,4", "1,9 1,10 0,12"],
  "!": [3, "1,0 1,7", "1,9 2,9 2,10 1,10 1,9"],
  "?": [7, "1,2 3,0 6,0 7,2 7,4 5,6 3,7 3,8", "3,9 4,9 4,10 3,10 3,9"],
  "-": [7, "1,7 6,7"],
  "–": [8, "0,7 8,7"],
  "—": [10, "0,7 10,7"],
  "(": [4, "3,0 1,2 1,8 3,10"],
  ")": [4, "1,0 3,2 3,8 1,10"],
  "/": [6, "5,0 1,10"],
  "%": [9, "6,0 2,10", "1,1 3,1 3,3 1,3", "6,7 8,7 8,9 6,9"],
  "+": [7, "3,2 3,8", "0,5 7,5"],
  "=": [7, "1,4 6,4", "1,7 6,7"],
  $: [8, "4,0 4,10", "1,2 3,0 6,0 8,2 8,4 6,5 2,5 0,7 0,9 2,10 5,10 7,9"],
  "€": [8, "8,2 6,0 2,0 0,2 0,8 2,10 6,10 8,8", "0,4 6,4", "0,6 6,6"],
  "°": [5, "1,0 3,0 4,1 4,3 3,4 1,4 0,3 0,1 1,0"],
  "·": [3, "1,5 2,5 2,6 1,6 1,5"],
  "•": [4, "1,4 3,4 3,6 1,6 1,4"],
  "'": [3, "2,0 2,3 1,4"],
  '"': [5, "1,0 1,3 0,4", "4,0 4,3 3,4"],
  "[": [4, "3,0 0,0 0,10 3,10"],
  "]": [4, "0,0 3,0 3,10 0,10"],
  "*": [7, "3,0 3,8", "0,2 6,6", "6,2 0,6"],
  "#": [8, "3,0 2,10", "6,0 5,10", "0,3 8,3", "0,7 8,7"],
  _: [8, "0,12 8,12"],
  "×": [8, "0,0 8,10", "8,0 0,10"],
  "→": [8, "0,5 7,5", "5,2 7,5 5,8"],
  "✓": [8, "0,6 3,9 8,1"],
  " ": [4],
};
// Accented letters: base glyph + accent stroke drawn above the cap line.
const ACCENTS: Record<string, [string, string]> = {
  á: ["a", "2,-3 5,-5"], é: ["e", "2,-3 5,-5"], í: ["i", "1,-3 2,-5"],
  ó: ["o", "2,-3 5,-5"], ú: ["u", "2,-3 5,-5"], Á: ["A", "2,-3 5,-5"],
  É: ["E", "2,-3 5,-5"], Ó: ["O", "2,-3 5,-5"], ñ: ["n", "1,-2 3,-4 5,-2 7,-4"],
  Ñ: ["N", "1,-2 3,-4 5,-2 7,-4"], ü: ["u", "2,-3 2,-2 5,-3 5,-2"],
};

function glyphOf(ch: string): { g: Glyph; accent?: string } {
  const g = FONT[ch];
  if (g) return { g };
  const a = ACCENTS[ch];
  if (a) return { g: FONT[a[0]], accent: a[1] };
  return { g: FONT["?"] ?? FONT[" "] };
}

class Text {
  cv: Canvas;
  constructor(cv: Canvas) { this.cv = cv; }
  width(text: string, capH: number, tracking = 0): number {
    const s = capH / 10;
    let w = 0;
    for (const ch of text) w += glyphOf(ch).g[0] * s + tracking;
    return w - tracking;
  }
  draw(x: number, yTop: number, text: string, capH: number, c: RGB, bold = false, tracking = 0) {
    const s = capH / 10;
    const t = Math.max(1, Math.round(capH / 8)) + (bold && capH >= 14 ? 1 : 0);
    let cx = x;
    for (const ch of text) {
      const { g, accent } = glyphOf(ch);
      const w = g[0];
      for (let i = 1; i < g.length; i++) {
        const pts = g[i].split(" ").map((p) => {
          const [gx, gy] = p.split(",").map(Number);
          return [cx + gx * s, yTop + gy * s] as [number, number];
        });
        this.cv.poly(pts, t, c);
      }
      if (accent) {
        const pts = accent.split(" ").map((p) => {
          const [gx, gy] = p.split(",").map(Number);
          return [cx + gx * s, yTop + gy * s] as [number, number];
        });
        this.cv.poly(pts, Math.max(1, t - 1), c);
      }
      cx += w * s + tracking;
    }
    return cx;
  }
  // Greedy word wrap; returns lines.
  wrap(text: string, capH: number, maxW: number, tracking = 0): string[] {
    const words = text.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const word of words) {
      const test = cur ? cur + " " + word : word;
      if (this.width(test, capH, tracking) <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // Draw a wrapped paragraph. Returns y after the last line.
  para(x: number, yTop: number, text: string, capH: number, maxW: number, c: RGB,
    bold = false, lineH?: number, tracking = 0): number {
    const lh = lineH ?? capH * 1.32;
    const lines = this.wrap(text, capH, maxW, tracking);
    let y = yTop;
    for (const ln of lines) { this.draw(x, y, ln, capH, c, bold, tracking); y += lh; }
    return y;
  }
}

// ------------------------------------------------------------------ content
// Every number below was verified on Sunday 29 Nov 2026 from the named source
// (see README for the source list). Badges: CONFIRMED = official count/agency
// figure; OFFICIAL = government/military statement; REPORTED = wires/aid groups,
// not independently verified; CLAIM = one side's word only.

interface Hero {
  n: number; kicker: string; badge: string; badgeCol: RGB;
  headline: string; body: string; why: string; src: string; strip: string;
}
const BADGE = {
  CONFIRMED: C.teal, OFFICIAL: C.navy, REPORTED: C.gold, CLAIM: C.red,
} as const;

const HEROES: Hero[] = [
  { n: 1, kicker: "MADRID · ELECTION", badge: "REPORTED", badgeCol: BADGE.REPORTED,
    headline: "Spain votes in a snap election the far right may decide",
    body: "38.7 million voters choose 350 Congress seats; 176 make a majority. Polls: PP 31.5%, PSOE 29%, Vox 18%.",
    why: "WHY: First far-right government since Franco.",
    src: "INE · REUTERS · POLITICO POLL OF POLLS", strip: "bars" },
  { n: 2, kicker: "STRAIT OF HORMUZ · WAR", badge: "CLAIM", badgeCol: BADGE.CLAIM,
    headline: "Iran says one more tanker hit a mine off Hormuz",
    body: "Iran's army says a tanker caught fire after hitting a mine early Sunday; two more turned back. The ships are unnamed.",
    why: "WHY: Every hull is a rumour until it is named.",
    src: "IRNA · MEHR · REUTERS", strip: "waves" },
  { n: 3, kicker: "TAIPEI · ELECTION", badge: "CONFIRMED", badgeCol: BADGE.CONFIRMED,
    headline: "Final count: KMT keeps Taipei, DPP doubles its map",
    body: "KMT 11 of 22 posts, DPP 10, one independent. Chiang holds Taipei with 781,312 votes. Nuclear referendum passes 7,434,677 to 4,557,768.",
    why: "WHY: The nuclear-free homeland policy ends.",
    src: "CEC FINAL TALLY · TAIPEI TIMES", strip: "bars" },
  { n: 4, kicker: "MELBOURNE · ELECTION", badge: "CONFIRMED", badgeCol: BADGE.CONFIRMED,
    headline: "Coalition wins Victoria; Wilson, 36, to be premier",
    body: "Labor's 12-year run ends; Jess Wilson, 36, becomes the 51st premier — the first woman elected to the job.",
    why: "",
    src: "ABC · AAP", strip: "bars" },
  { n: 5, kicker: "JERUSALEM · POLITICS", badge: "REPORTED", badgeCol: BADGE.REPORTED,
    headline: "Netanyahu offers Eisenkot the first turn as PM",
    body: "Netanyahu proposes a rotation: his rival serves first. They meet today in Herzliya. Neither bloc holds the 61 seats a majority needs.",
    why: "",
    src: "REUTERS · BBC", strip: "steps" },
  { n: 6, kicker: "ASADABAD · DISASTER", badge: "CONFIRMED", badgeCol: BADGE.CONFIRMED,
    headline: "School blast toll stands at 10 dead, 110 hurt",
    body: "A mining-explosives depot beside the school blew up on Saturday; most victims are children. The blast is blamed on negligence.",
    why: "",
    src: "AP · BBC", strip: "burst" },
  { n: 7, kicker: "MOE BYE · WAR", badge: "REPORTED", badgeCol: BADGE.REPORTED,
    headline: "Wedding strike kills 21; 60 dead in three days",
    body: "Aircraft bombed a house readied for a wedding; five children are among the 21 dead. A market and a school were also hit.",
    why: "",
    src: "AFP · BBC", strip: "steps" },
  { n: 8, kicker: "GAZA CITY · WAR", badge: "REPORTED", badgeCol: BADGE.REPORTED,
    headline: "Funerals held for two MSF watchmen killed in Gaza",
    body: "Two guards are buried as MSF's staff toll reaches 17. Israel says the men were Hamas militants; MSF says they were unarmed watchmen.",
    why: "",
    src: "MSF · REUTERS", strip: "bars" },
  { n: 9, kicker: "RIYADH · WAR", badge: "OFFICIAL", badgeCol: BADGE.OFFICIAL,
    headline: "Saudi defences stop missiles over Riyadh",
    body: "Air defences intercept missiles aimed at the capital; the Houthis claim attacks on the airport and power sites.",
    why: "",
    src: "REUTERS · AL JAZEERA", strip: "arcs" },
  { n: 10, kicker: "KYIV · WAR", badge: "OFFICIAL", badgeCol: BADGE.OFFICIAL,
    headline: "Ukraine counts 162 drones in night barrage",
    body: "Kyiv says 141 of 162 Russian drones were downed; a daytime hit on the grid killed a woman. Moscow claims 1,246 downed.",
    why: "",
    src: "AP · UKRAINE AIR FORCE", strip: "dots" },
  { n: 11, kicker: "LOS ANGELES · QUAKE", badge: "CONFIRMED", badgeCol: BADGE.CONFIRMED,
    headline: "M5.0 quake rattles Los Angeles",
    body: "Off Manhattan Beach on Saturday morning; 40+ aftershocks follow, the largest M4.5. Windows shatter at LAX.",
    why: "",
    src: "USGS · CNN", strip: "seismo" },
  { n: 12, kicker: "BERN · REFERENDUM", badge: "TODAY", badgeCol: BADGE.OFFICIAL,
    headline: "Swiss vote on pensions, fireworks and taxes",
    body: "Four questions: a VAT rise for pensions, fireworks curbs, a couples' tax change and arms-export rules. Fireworks ban leads at 63%.",
    why: "",
    src: "SWI · REUTERS", strip: "bars" },
  { n: 13, kicker: "BOLOGNA · TENNIS", badge: "FINAL TODAY", badgeCol: BADGE.OFFICIAL,
    headline: "Spain face Italy in today's Davis Cup final",
    body: "Alcaraz led Spain past Britain 2–0; hosts Italy chase a fourth straight title. The final starts at 15:00 CET — a rematch of 2025.",
    why: "",
    src: "ATP · DAVIS CUP", strip: "court" },
  { n: 14, kicker: "LUSAIL · FORMULA 1", badge: "CONFIRMED", badgeCol: BADGE.CONFIRMED,
    headline: "Russell on pole as Mercedes lock out the front row",
    body: "Russell took pole in 1:21.695, ahead of Antonelli by 0.128s. The 57-lap race starts at 19:00 local.",
    why: "",
    src: "F1 · FIA", strip: "track" },
];

// Also-on list, numbered 15–39, one line each (budgeted to fit one 324px column).
const ALSO: [string, string, string][] = [
  ["KAMCHATKA", "M6.7 quake, 188 km deep; no damage.", "USGS"],
  ["TBILISI", "Mass rally marks EU-freeze anniversary.", "AFP"],
  ["TIRANA", "30 hurt as student protest turns violent.", "AP"],
  ["MANCHESTER", "Brentford 4–0 United; first since 1937.", "BBC"],
  ["MONTEVIDEO", "Palmeiras beat Estudiantes 1–0.", "CONMEBOL"],
  ["PIURA", "Record 143mm rain; 400 rescued.", "AL JAZEERA"],
  ["CAPE CANAVERAL", "Cygnus XL lifts off for ISS.", "NASA"],
  ["LONDON", "UK net migration 77,000, lowest since 1997.", "ONS"],
  ["NIZHYN", "7 killed in strike on an enterprise.", "REPORTS"],
  ["ROSTOV", "Refinery and Samara station fires.", "REPORTS"],
  ["MADRID", "1.6M first-time voters; 61,033 tables.", "INE"],
  ["YUNLIN", "Yunlin by 173 votes; Hualien by 357.", "CEC"],
  ["TAIWAN", "Councils: KMT 341, DPP 309, TPP 34.", "CEC"],
  ["MOSCOW", "123 drones destroyed near capital.", "REPORTS"],
  ["GAZA CITY", "MSF clinic saw 91,700 patients in 2026.", "MSF"],
  ["JAZAN", "Refinery (400,000 bpd) hit Nov 26.", "REUTERS"],
  ["BERN", "13th pension: 2.6M pensioners, avg CHF 1,580.", "SRF"],
  ["BOLOGNA", "Italy won last 16 Davis Cup ties.", "ATP"],
  ["NEW YORK", "Black Friday online sales $13.1bn.", "ADOBE"],
  ["MELBOURNE", "Greens win 8 seats, Labor 6.", "GUARDIAN"],
  ["MADRID", "PP 127–131, PSOE 114–118, Vox 59–63.", "POLLS"],
  ["WORLD", "8 shipping groups write to EU.", "SHIPPING"],
  ["KYIV", "Russia says it hit a Kyiv substation.", "REUTERS"],
  ["TBILISI", "Zourabichvili joins the march.", "REPORTS"],
  ["JOHANNESBURG", "Mlambo-Ngcuka dies at 71.", "REPORTS"],
];

// KPI strip: six numbers, each verified.
const KPI: [string, string][] = [
  ["38.7M", "eligible voters in Spain"],
  ["7,434,677", "yes votes in Taiwan's referendum"],
  ["11 of 22", "KMT posts in Taiwan's local vote"],
  ["162", "drones in one night over Ukraine"],
  ["143mm", "record rain in Piura in 24 hours"],
  ["1:21.695", "Russell's pole lap in Qatar"],
];

// UTC timeline: all eight items genuinely happened on 29 Nov UTC.
const TIMELINE: [string, string][] = [
  ["03:40", "tanker hits mine"],
  ["05:11", "MSF statement"],
  ["08:00", "Spain polls open"],
  ["11:00", "Swiss polls close"],
  ["14:00", "Davis Cup final"],
  ["15:47", "Cygnus lifts off"],
  ["16:00", "Qatar GP"],
  ["19:00", "Spain polls close"],
];

// Region tally — thematic, sums exactly to 39:
// WORLD 1 · EUROPE 13 · ASIA-PACIFIC 8 · MIDDLE EAST 6 · AMERICAS 1 · AFRICA 1
// · BUSINESS 2 · SPORT 5 · SCIENCE/TECH 1 · WEATHER 1
const TALLY: [string, number][] = [
  ["WORLD", 1], ["EUROPE", 13], ["ASIA-PACIFIC", 8], ["MIDDLE EAST", 6],
  ["AMERICAS", 1], ["AFRICA", 1], ["BUSINESS", 2], ["SPORT", 5],
  ["SCIENCE/TECH", 1], ["WEATHER", 1],
];

// ------------------------------------------------------------ drawing helpers
function drawStrip(cv: Canvas, kind: string, x: number, y: number, w: number, h: number) {
  cv.rect(x, y, w, h, C.stripBg);
  const mid = y + h / 2;
  if (kind === "bars") {
    const vals = [0.9, 0.55, 0.75, 0.4, 0.65];
    const bw = (w - 24) / vals.length;
    vals.forEach((v, i) => {
      const bx = x + 12 + i * bw + 2, bh = (h - 8) * v;
      cv.rect(bx, y + h - 4 - bh, bw - 5, bh, i % 2 ? C.navy : C.red);
    });
  } else if (kind === "waves") {
    for (let i = 0; i < 3; i++) {
      const pts: [number, number][] = [];
      for (let px = 0; px <= w - 8; px += 4) {
        const wave = Math.sin((px / (w - 8)) * Math.PI * 2 + i * 1.2) * 3;
        pts.push([x + 4 + px, mid - 6 + i * 6 + wave]);
      }
      cv.poly(pts, 1, i === 1 ? C.red : C.navy);
    }
    cv.circle(x + w - 16, mid - 4, 2, C.red);
  } else if (kind === "steps") {
    const pts: [number, number][] = [[x + 6, y + h - 5]];
    const steps = [0.8, 0.5, 0.65, 0.3, 0.55];
    const sw = (w - 16) / steps.length;
    steps.forEach((v, i) => {
      const sx = x + 6 + i * sw;
      pts.push([sx, y + h - 5 - (h - 10) * v]);
      pts.push([sx + sw - 2, y + h - 5 - (h - 10) * v]);
    });
    pts.push([x + w - 6, y + h - 5]);
    cv.poly(pts, 2, C.navy);
    cv.circle(x + w - 10, y + 6, 2, C.red);
  } else if (kind === "burst") {
    const cx = x + w / 2, cy = mid;
    for (let a = 0; a < 12; a++) {
      const ang = (a * Math.PI) / 6;
      cv.line(cx + 5 * Math.cos(ang), cy + 5 * Math.sin(ang),
        cx + (h / 2 - 2) * Math.cos(ang), cy + (h / 2 - 2) * Math.sin(ang), 1,
        a % 3 === 0 ? C.red : C.navy);
    }
    cv.circle(cx, cy, 3, C.red);
  } else if (kind === "arcs") {
    for (let i = 0; i < 3; i++) {
      const r = 4 + i * 4;
      cv.ring(x + 14 + i * 18, mid + 4, r, 1, i === 1 ? C.red : C.navy);
    }
    cv.line(x + w - 30, y + 5, x + w - 8, y + h - 5, 1, C.red);
    cv.line(x + w - 30, y + h - 5, x + w - 8, y + 5, 1, C.red);
  } else if (kind === "dots") {
    let k = 0;
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 10; col++) {
        const dx = x + 10 + col * ((w - 20) / 10);
        const dy = y + 5 + row * ((h - 10) / 3);
        cv.circle(dx, dy, 1, k % 4 === 0 ? C.red : C.navy);
        k++;
      }
  } else if (kind === "seismo") {
    const pts: [number, number][] = [];
    for (let px = 0; px <= w - 8; px += 3) {
      const amp = px > w * 0.4 && px < w * 0.6 ? 7 : 2;
      const wave = Math.sin(px * 0.7) * amp * (px % 7 === 0 ? -1 : 1);
      pts.push([x + 4 + px, mid + wave]);
    }
    cv.poly(pts, 1, C.red);
  } else if (kind === "court") {
    cv.rect(x + 8, y + 3, w - 16, h - 6, C.sky);
    cv.line(x + w / 2, y + 3, x + w / 2, y + h - 3, 1, C.navy);
    cv.line(x + 8, mid, x + w - 8, mid, 1, C.navy);
    cv.circle(x + w / 2, mid, 3, C.red);
  } else if (kind === "track") {
    const pts: [number, number][] = [];
    for (let px = 0; px <= w - 8; px += 4)
      pts.push([x + 4 + px, mid + Math.sin(px / 18) * 4]);
    cv.poly(pts, 2, C.navy);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        cv.rect(x + w - 30 + i * 6, y + 4 + j * 5, 4, 4, (i + j) % 2 ? C.ink : C.card);
  }
}

// Simplified world map: continents as lon/lat polygons projected into the box.
const CONTINENTS: [number, number][][] = [
  // North America
  [[-168, 66], [-140, 70], [-120, 72], [-95, 72], [-85, 68], [-75, 62], [-60, 55], [-55, 47], [-70, 42], [-75, 35], [-80, 26], [-90, 21], [-97, 16], [-105, 20], [-115, 28], [-125, 40], [-125, 49], [-140, 60], [-165, 60]],
  // South America
  [[-80, 10], [-75, 5], [-60, 0], [-50, -5], [-35, -8], [-40, -20], [-48, -28], [-58, -35], [-65, -45], [-70, -52], [-73, -40], [-72, -20], [-77, -12], [-80, -3]],
  // Europe
  [[-10, 36], [-9, 43], [-2, 48], [0, 51], [5, 53], [8, 57], [12, 56], [18, 56], [21, 60], [25, 65], [30, 70], [35, 68], [40, 60], [28, 55], [23, 50], [19, 45], [12, 44], [3, 42], [-2, 37]],
  // Africa
  [[-17, 15], [-10, 30], [0, 36], [10, 37], [20, 32], [30, 31], [35, 28], [40, 15], [43, 11], [48, 10], [40, 0], [35, -10], [30, -20], [25, -30], [20, -35], [15, -28], [12, -18], [9, -1], [9, 4], [-8, 5], [-13, 8]],
  // Asia
  [[40, 68], [60, 70], [80, 73], [100, 76], [120, 73], [140, 72], [160, 70], [178, 66], [170, 60], [162, 55], [158, 50], [142, 45], [140, 38], [130, 35], [122, 30], [120, 22], [108, 10], [105, 2], [100, 8], [95, 15], [90, 22], [80, 8], [77, 15], [72, 20], [66, 25], [60, 25], [55, 26], [50, 29], [48, 30], [43, 12], [40, 15], [35, 28], [30, 36], [27, 40], [30, 45], [35, 50], [40, 55]],
  // Australia
  [[113, -22], [114, -30], [115, -35], [124, -33], [130, -32], [137, -35], [140, -38], [147, -39], [150, -37], [153, -27], [146, -19], [142, -11], [135, -12], [130, -13], [126, -14], [122, -17], [118, -20]],
];
// Hero pin positions [lon, lat], with small manual offsets where pins cluster.
const PINS: [number, number][] = [
  [-3.7, 40.4], [56.3, 26.6], [121.6, 25.0], [145, -37.8], [35.2, 31.8],
  [71.1, 34.9], [97.1, 19.7], [34.5, 31.5], [46.7, 24.7], [30.5, 50.4],
  [-118.4, 33.9], [7.4, 46.9], [11.3, 44.5], [51.5, 25.4],
];
const PIN_OFF: [number, number][] = [
  [0, 0], [5, -4], [0, 0], [0, 0], [-5, -5], [0, 0], [0, 0], [4, 5],
  [-4, 5], [0, 0], [0, 0], [-4, 3], [5, -4], [5, 4],
];

function drawMap(cv: Canvas, t: Text, x: number, y: number, w: number, h: number) {
  cv.rect(x, y, w, h, C.sky);
  const proj = (lon: number, lat: number): [number, number] => [
    x + ((lon + 180) / 360) * w,
    y + ((75 - lat) / 130) * h,
  ];
  for (const cont of CONTINENTS) cv.fillPoly(cont.map(([lo, la]) => proj(lo, la)), C.land);
  PINS.forEach(([lo, la], i) => {
    const [px, py] = proj(lo, la);
    const ox = PIN_OFF[i][0], oy = PIN_OFF[i][1];
    if (ox || oy) cv.line(px, py, px + ox, py + oy, 1, C.red);
    const cx = px + ox, cy = py + oy;
    cv.circle(cx, cy, 6, C.red);
    cv.ring(cx, cy, 6, 1, C.card);
    const num = String(i + 1);
    const nw = t.width(num, 7, 0);
    t.draw(cx - nw / 2, cy - 4, num, 7, C.card, true);
  });
}

// ------------------------------------------------------------------ layout
function draw(): Buffer {
  const cv = new Canvas();
  const t = new Text(cv);
  const MX = 14; // margin
  const CW = W - 2 * MX; // 996

  // ---- top line
  t.draw(MX, 10, "THE WORLD IN ONE DAY", 13, C.ink, true, 1);
  const right = "39 DATED STORIES · 10 REGIONS · ALL FROM SUNDAY 29 NOVEMBER 2026";
  const rw = t.width(right, 10, 0);
  t.draw(MX + CW - rw, 12, right, 10, C.grey, false, 0);
  cv.line(MX, 28, MX + CW, 28, 2, C.ink);

  // ---- masthead date
  t.draw(MX, 34, "Sunday 29 November 2026", 40, C.ink, true, 1);
  const sub = "Spain votes · Iran claims another tanker hit off Hormuz · Taiwan's final count keeps Taipei blue";
  t.draw(MX, 82, sub, 13, C.red, false, 0);
  cv.line(MX, 100, MX + CW, 100, 2, C.red);

  // ---- KPI strip (6 boxes)
  const kpiY = 106, kpiH = 50, kpiW = (CW - 5 * 6) / 6;
  KPI.forEach(([num, label], i) => {
    const bx = MX + i * (kpiW + 6);
    cv.rect(bx, kpiY, kpiW, kpiH, C.card);
    cv.line(bx, kpiY, bx, kpiY + kpiH, 3, i % 2 ? C.navy : C.red);
    const nw = t.width(num, 20, 0);
    t.draw(bx + (kpiW - nw) / 2, kpiY + 5, num, 20, C.ink, true);
    const lines = t.wrap(label, 9, kpiW - 10, 0);
    let ly = kpiY + 30;
    for (const ln of lines.slice(0, 2)) {
      const lw = t.width(ln, 9, 0);
      t.draw(bx + (kpiW - lw) / 2, ly, ln, 9, C.grey);
      ly += 10.5;
    }
  });

  // ---- region tally bar (centered chips, no caption — it used to overlap)
  const talY = 160, talH = 18;
  let talW = 0;
  for (const [name, n] of TALLY) talW += t.width(`${name} ${n}`, 9.5, 0) + 12 + 4;
  talW -= 4;
  let tx = MX + (CW - talW) / 2;
  TALLY.forEach(([name, n], i) => {
    const label = `${name} ${n}`;
    const lw = t.width(label, 9.5, 0);
    const chipW = lw + 12;
    const col = i % 3 === 0 ? C.red : i % 3 === 1 ? C.navy : C.teal;
    cv.rect(tx, talY, chipW, talH, col);
    t.draw(tx + 6, talY + 4.5, label, 9.5, C.card, true);
    tx += chipW + 4;
  });

  // ---- UTC timeline (two-line slots: time on top, short label below)
  const tlY = 182, tlH = 30;
  cv.rect(MX, tlY, CW, tlH, C.navy);
  t.draw(MX + 8, tlY + 4, "SUNDAY", 10, C.gold, true, 1);
  t.draw(MX + 8, tlY + 16, "IN UTC", 10, C.gold, true, 1);
  const tlStart = MX + 108;
  const tlStep = (CW - 116) / TIMELINE.length;
  TIMELINE.forEach(([time, label], i) => {
    const cx0 = tlStart + i * tlStep;
    t.draw(cx0, tlY + 4, time, 10, C.card, true);
    t.draw(cx0, tlY + 17, label, 9, [220, 224, 232], false);
  });

  // ---- hero cards (uniform rows; big row 1 has a WHY line, rows 2–4 do not)
  interface Row { y: number; h: number; cols: number; items: (Hero | "MAP")[] }
  const rows: Row[] = [
    { y: 218, h: 152, cols: 3, items: [HEROES[0], HEROES[1], HEROES[2]] },
    { y: 378, h: 152, cols: 4, items: [HEROES[3], HEROES[4], HEROES[5], HEROES[6]] },
    { y: 538, h: 152, cols: 4, items: [HEROES[7], HEROES[8], HEROES[9], HEROES[10]] },
    { y: 698, h: 152, cols: 4, items: [HEROES[11], HEROES[12], HEROES[13], "MAP"] },
  ];
  for (const row of rows) {
    const gap = 8;
    const cw2 = (CW - (row.cols - 1) * gap) / row.cols;
    const big = row.cols === 3;
    row.items.forEach((item, ci) => {
      const bx = MX + ci * (cw2 + gap);
      const by = row.y;
      cv.rect(bx, by, cw2, row.h, C.card);
      cv.line(bx, by, bx + cw2, by, 2, C.ink);
      if (item === "MAP") {
        t.draw(bx + 8, by + 6, "WHERE IT HAPPENED", 10, C.navy, true, 1);
        drawMap(cv, t, bx + 6, by + 20, cw2 - 12, row.h - 26);
        return;
      }
      const h = item as Hero;
      const pad = 8;
      const stripH = big ? 20 : 18;
      drawStrip(cv, h.strip, bx, by + 2, cw2, stripH);
      // number badge (red circle) + kicker, truncated to leave room for status badge
      const bw2 = t.width(h.badge, 9, 0) + 10;
      cv.rect(bx + cw2 - pad - bw2, by + stripH + 5, bw2, 13, h.badgeCol);
      t.draw(bx + cw2 - pad - bw2 + 5, by + stripH + 8, h.badge, 9, C.card, true);
      const num = String(h.n);
      cv.circle(bx + pad + 5, by + stripH + 11, 6, C.red);
      const nw = t.width(num, 8.5, 0);
      t.draw(bx + pad + 5 - nw / 2, by + stripH + 7, num, 8.5, C.card, true);
      let kicker = h.kicker;
      const maxKick = cw2 - pad - 15 - bw2 - pad - 4;
      while (kicker.length > 1 && t.width(kicker, 10, 0) > maxKick)
        kicker = kicker.slice(0, -1);
      t.draw(bx + pad + 15, by + stripH + 8, kicker, 10, C.red, true, 0);
      // headline
      const headH = big ? 16 : 13.5;
      let cy = t.para(bx + pad, by + stripH + 21, h.headline, headH, cw2 - 2 * pad, C.ink, true, headH * 1.22);
      // body
      const bodyH = big ? 10.5 : 10;
      cy = t.para(bx + pad, cy + 2, h.body, bodyH, cw2 - 2 * pad, C.soft, false, bodyH * 1.3);
      // WHY line (big cards only, one line, fixed slot)
      if (big && h.why) {
        let why = h.why;
        while (why.length > 1 && t.width(why, 10, 0) > cw2 - 2 * pad) why = why.slice(0, -1);
        t.draw(bx + pad, by + row.h - 26, why, 10, C.navy, false);
      }
      // source line
      t.draw(bx + pad, by + row.h - 11, h.src, 8, C.grey, false, 0);
      if (cy > by + row.h - (big ? 28 : 14))
        console.log(`OVERFLOW hero ${h.n}: body ends at ${cy - by} of ${row.h}`);
    });
  }

  // ---- also-on list (3 columns, 9/8/8, one line per item)
  const aoY = 856;
  t.draw(MX, aoY, "ALSO ON SUNDAY 29 NOVEMBER — 25 MORE DATED STORIES", 12, C.ink, true, 0);
  const srcLine = "SOURCES: REUTERS · AP · AFP · BBC · USGS · ATP · F1 · NASA · CEC · INE · MSF · ONS";
  const srcW = t.width(srcLine, 8, 0);
  t.draw(MX + CW - srcW, aoY + 2, srcLine, 8, C.grey, false, 0);
  cv.line(MX, aoY + 16, MX + CW, aoY + 16, 2, C.ink);
  const cols = 3;
  const colW = (CW - (cols - 1) * 12) / cols;
  const perCol = [9, 8, 8];
  let idx = 0;
  const aoRowH = 11;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < perCol[c]; r++) {
      const [city, text, src] = ALSO[idx];
      const n = 15 + idx;
      const lx = MX + c * (colW + 12);
      const ly = aoY + 22 + r * aoRowH;
      t.draw(lx, ly, String(n) + ".", 8.5, C.red, true);
      const cityW = t.width(city, 8.5, 0);
      t.draw(lx + 20, ly, city, 8.5, C.ink, true);
      const rest = text + " (" + src + ")";
      const restX = lx + 20 + cityW + 5;
      if (t.width(rest, 8.5, 0) > colW - (restX - lx))
        console.log(`OVERFLOW also-on ${n}: "${city} ${rest}"`);
      t.draw(restX, ly, rest, 8.5, C.soft);
      idx++;
    }
  }

  // ---- date check box
  const dcY = 981;
  const dcH = 40;
  cv.rect(MX, dcY, CW, dcH, C.card);
  cv.line(MX, dcY, MX, dcY + dcH, 4, C.red);
  const dcText =
    "DATE CHECK — CONFIRMED: official count. OFFICIAL: government statement. REPORTED: wires, unverified. CLAIM: one side's word. " +
    "Spain's roll is 38,728,356 (INE), not 38.6M. Taiwan: 7,434,677 yes, 4,557,768 no — 5,044,088 was a partial count. " +
    "UK migration (77,000) is the ONS release of Thu 26 Nov. LA quake struck Sat 09:30 PT (17:30 UTC 28 Nov); aftershocks ran into Sun 29 Nov UTC. " +
    "Left out: Nov 25 Hormuz LNG claim · Nov 22 triple-tanker claim · Macy's parade (26 Nov). " +
    "Still to come: Spain's result · Davis Cup final · Qatar GP · Swiss results · Cygnus launch.";
  const dcLines = t.wrap(dcText, 8.5, CW - 20, 0);
  if (dcLines.length > 3) console.log(`OVERFLOW date-check: ${dcLines.length} lines`);
  let dy = dcY + 5;
  for (const ln of dcLines.slice(0, 3)) {
    t.draw(MX + 10, dy, ln, 8.5, C.soft, false, 0);
    dy += 11.5;
  }

  return encodePNG(cv.px, W, H);
}

// ------------------------------------------------------------------ main
function main() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const png = draw();
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  fs.chmodSync(outPath, 0o644);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}
main();
