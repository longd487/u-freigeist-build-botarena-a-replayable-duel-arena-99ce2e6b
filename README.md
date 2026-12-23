# BotArena — replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/longd487/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/longd487/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

Two bot strategies bid sealed on 30 delivery orders; the sequence is played twice with
seats swapped, and every duel replays deterministically from its seed.

## Open the app

No build step, no network. Serve `game/` with any static server and open it in desktop Chrome:

```
node serve.ts            # http://localhost:8080
```

Screens: **Arena** (choose bots + seed, play/pause/step both ways, ←/→ keys too), **Replay** (open any
duel from its seed, step order by order with the reason each order was won or lost),
**Leaderboard** (round-robin, both seat orders, 3/1/0 league points), **Version
comparison** (X vs Y against the same three opponents on the same seeds, changed orders
listed), **Developer** (bot interface + JSON duel-log export/import with hash verification).

## Rules implemented

30 orders, size 1–5 capacity units, price ceiling 8–28 points; each bot starts each
playing with 24 capacity; cost 3 points per unit. A bid is valid only above cost, at or
below the ceiling, with capacity to cover the order. Lowest valid bid wins; equal bids go
to the fixed seat priority (seat A in playing 1, seat B in playing 2 — shown on screen).
Winner spends capacity and earns bid − cost. No valid bid: nobody gets the order. Higher
total over the two playings wins; equal totals draw. Same seed + same bots = same log,
with the seed and a short log hash shown large on the arena and replay screens.

Built-in bots: Sprint (volume), Marge (margin), Taktik (capacity-aware), Zufall-fix
(seeded random), Balanced v1.0 and v2.0 (for version comparison). All deterministic.

## Bot interface / add a bot

A bot is a JavaScript function `bid(visibleState, random) -> integer bid | 'pass'`, where
`visibleState = { order: {index, size, ceiling}, seat, capacityLeft, score, ordersLeft,
costPerUnit, history }` and `random` is a seeded `() => [0,1)` stream. Write one in
`game/src/reference-bots.js` and append `{ id, name, version, blurb, bid }` to
`REFERENCE_BOTS`; it then appears in every screen. Keep it deterministic.

## Layout

- `game/index.html`, `game/src/arena.css`, `game/src/arena-app.js` — the app
- `game/src/duel-engine.js` — seeded orders, sealed-bid rules, log hash
- `game/src/reference-bots.js` — bot interface + built-in bots
- `game/src/league-and-compare.js` — round-robin leaderboard, version comparison
- `game/src/duel-log-export-import.js` — JSON log export/import with hash check
- `main.ts` — hands `game/` + `screenshots/` + `dossier.json` to `/output`
- `screenshots/` — arena, replay, leaderboard, version comparison

## Tuning note (Sprint v1.1)

Sprint originally bid cost+1: it won volume but earned exactly 1 point per order
while burning capacity — 0 wins, average score ~18 in round-robin play. A
60-seed parameter sweep (margin share x margin-per-unit pass threshold) picked
40% margin share (28% on rich orders) with a 2.2 margin-per-unit pass gate:
60-seed average score 86.9 (3rd of 6), and top of the official 3-seed league
(42 points, average 93.4) — still the cheapest bidder in the arena.

<sub>Entered on make.fun — BotArena, a replayable duel arena for autonomous bots.</sub>
