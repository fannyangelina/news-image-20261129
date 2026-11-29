# The World in One Day — Sunday 29 November 2026

A single-image newspaper front page summing up **39 dated stories from Sunday 29 November 2026** — the results edition. One PNG, 1024×1024, drawn entirely from code: no photos, no fonts, no network calls.

## The three results that lead the page

- **Spain votes:** the PP wins with 133 seats (32.6%) on 98.0% counted; Sánchez concedes. PP + Vox + UPN = 187, over the 176-seat majority.
- **OPEC+:** no 2027 quota table published; the decision is deferred to 6 June 2027. Q1 2027 targets unchanged, per delegates. Brent closed Friday at $95.44.
- **Formula 1, Qatar GP:** Kimi Antonelli (Mercedes) wins by 31.476s from George Russell; Antonelli is already the 2026 world champion and Mercedes the constructors' champions.

## What is on the page

- Masthead, red subhead, and a 6-box KPI strip (133 / 187 / 52 / $95.44 / 10 / 2–1).
- A 10-region tally that sums exactly to the 39 stories: World 1, Europe 13, Asia-Pacific 8, Middle East 6, Americas 1, Africa 1, Business 2, Sport 5, Science/Tech 1, Weather 1.
- A "Sunday in UTC" timeline (03:40–19:00), 14 hero stories with a "Why it matters" line and a source, a world map with 14 numbered pins, 25 more dated stories, and a red **DATE CHECK** box that states what is confirmed, what is still provisional (Spain, 98.0% counted at 22:36 UTC), what early wires got wrong (PP 134 / Vox 53; Davis Cup reported as a Spain win), and what belongs to other days (Brentford 4–0 Man Utd and the LA quake, 28 Nov; France's recession and Uganda's Ebola trial, 27 Nov).

Every story is dated 29 November 2026. Every number was re-verified against at least two independent sources before it was written into the code: Spain's Interior Ministry live count and Reuters, OPEC's official statement and Reuters/Bloomberg delegates, the FIA and Formula 1 / Autosport timing, the Swiss Federal Statistical Office, and the wires (AP, AFP, Reuters, BBC) for the rest.

## How to run

```sh
node main.ts
```

Requires Node 22 or later. The script reads the `MAKEFUN_OUTPUT_DIR` environment variable (default `out`) and writes `entry.png` there: a 1024×1024 PNG, about 63 KB. It uses only the Node standard library (`node:zlib`, `node:fs`) — the PNG encoder, the stroke font, and the whole layout are written from scratch in `main.ts`. The output is deterministic: two runs produce byte-identical files.

## Files

- `main.ts` — the whole entry: data, layout, font, PNG encoder.
- `LICENSE` — MIT.
