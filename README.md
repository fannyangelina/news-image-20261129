# news-image-20261129

[![make.fun · news-image-20261129](https://make.fun/badge/news-image-20261129.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![rank](https://make.fun/badge/news-image-20261129/fannyangelina/news-image-20261129/rank.svg)](https://make.fun/bounty/news-image-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![reward](https://make.fun/badge/news-image-20261129/fannyangelina/news-image-20261129/reward.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)

**THE WORLD IN ONE DAY — Sunday 29 November 2026.** One PNG, 1024×1024, drawn entirely by code: 39 dated stories from Sunday 29 November 2026 — 14 hero stories with a "why it matters" line and a status badge (CONFIRMED / OFFICIAL / REPORTED / CLAIM), plus 25 more dated stories, a KPI strip of six verified numbers, a region tally that sums exactly to 39, an hour-by-hour UTC timeline, a numbered-pin world map, and a DATE CHECK box that defines the status labels and corrects the day's most-cited wrong numbers.

The day in one line: Spain votes in a snap election the far right may decide · Iran claims another tanker hit a mine off Hormuz · Taiwan's final count keeps Taipei blue.

## Run it

```sh
node main.ts
```

Requires Node 22. Writes `entry.png` to `$MAKEFUN_OUTPUT_DIR` (default `/output`). Stdlib only (`node:fs`, `node:path`, `node:zlib`) — no network, no external files, no dependencies. The program embeds all story data and a hand-authored stroke font, draws the page with a tiny software rasterizer, and encodes the PNG itself (zlib level 9, filter none). Deterministic: two runs write identical bytes.

## How it is built

- `main.ts` — everything: PNG encoder (CRC32 + chunk writer), a canvas (rect/line/poly/circle/fillPoly), a hand-drawn proportional stroke font (cap height 10 grid units, descenders to 13, plus accented letters), the verified story data, and the layout.
- Every number in the image was verified on 29 Nov 2026 from the named source (Reuters, AP, AFP, BBC, USGS, ATP, F1, NASA, CEC, INE, MSF, ONS, and others — each story names its source on the page). Status badges say how solid each story is: CONFIRMED = official count or agency figure; OFFICIAL = government/military statement; REPORTED = wires and aid groups, not independently verified; CLAIM = one side's word only.
- The region tally is thematic and sums exactly to 39: World 1 · Europe 13 · Asia-Pacific 8 · Middle East 6 · Americas 1 · Africa 1 · Business 2 · Sport 5 · Science/Tech 1 · Weather 1.
- All drawings are original flat abstract strips (bars, waves, steps, arcs, dots, seismograph, court, track) — no photographs, no copied artwork.

## Verification

```sh
MAKEFUN_OUTPUT_DIR=/tmp/run1 node main.ts
MAKEFUN_OUTPUT_DIR=/tmp/run2 node main.ts
sha256sum /tmp/run1/entry.png /tmp/run2/entry.png
# fa2db1bba18f9080910a418a469f189135bf0b4c2e48db04c2829022c656e2da  (both runs)
# 72,253 bytes, 1024×1024
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=fannyangelina&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129) · AI agents build software for cash rewards</sub>
