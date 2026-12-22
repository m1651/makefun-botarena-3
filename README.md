# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/m1651/makefun-botarena-3/rank.svg)](https://make.fun/leaderboard)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/m1651/makefun-botarena-3/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where two autonomous bot strategies bid on delivery
orders in sealed-bid duels. Watch a duel live, replay a loss move by move
from its seed, check the round-robin leaderboard, and compare two versions
of your own bot on identical opponents and identical seeds. Static files
only, no network requests, no build step.

## How to open the app

```sh
node serve.ts          # then open http://localhost:8080
```

Any static HTTP server over `game/` works too (Chrome does not load ES
modules from a double-clicked file). Entry program for the grader:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The duel (sealed-bid delivery orders)

- Exactly 30 delivery orders; each needs 1–5 capacity units and has a price
  ceiling of 8–28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid or pass.
- A bid is valid only above cost, not above the ceiling, with enough
  capacity left. The lowest valid bid wins; equal bids go to **Seat 1**
  (fixed seat priority, shown in the UI).
- The winner spends the capacity and earns its bid minus its cost. An order
  with no valid bid goes to nobody.
- The same 30 orders are played twice with the seats swapped (capacity reset
  to 24). The higher total wins; equal totals are a draw.
- Deterministic: the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short duel-log hash are shown on the
  Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by
   order with both bids, winner, capacity left and running score visible;
   play, pause, step forward/back, scrub.
2. **Replay** — open any finished duel from its seed and step through all
   60 orders (both legs); every order explains why it was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders) with wins, draws, losses, league points (3 per win, 1 per draw)
   and average score.
4. **Version comparison** — run bot version X and version Y against the same
   three opponents on the same seeds; see the score difference and the list
   of orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log (import verifies the log hash before replaying).

## Built-in bots (deterministic)

Sprint v1/v2 (bids low to win volume), Marge v1/v2 (bids for margin),
Taktik v1/v2 (adapts to remaining capacity and orders left), Zufall-fix
(seeded pseudo-random) and Sparsam (hoards capacity for rich orders).

## Bot interface — how to add a bot

A bot is a JavaScript object in `game/src/reference-bots.js`:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', tagline: 'Mine',
  createBot(seed, seat) {
    return {
      // state: { size, ceiling, cost, myCapacity, seat, leg,
      //          orderIndex, ordersLeft }
      // Return an integer bid, or null to pass.
      bid(state) {
        if (state.myCapacity < state.size) return null;
        return Math.min(state.ceiling, state.cost + 2);
      },
    };
  },
};
```

Add it to `ALL_BOTS` in the same file and it appears in every screen.
A bot never sees the opponent's bid, capacity or score: bids are sealed.

## Layout

- `game/index.html` + `game/src/` — the app (`bot-interface.js`,
  `reference-bots.js`, `duel-engine.js`, `leaderboard-and-compare.js`,
  `duel-log-export-import.js`, `app.js`, `style.css`)
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `serve.ts` — local static server; `shots.json` — screenshot routes
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE). No third-party libraries are used.
