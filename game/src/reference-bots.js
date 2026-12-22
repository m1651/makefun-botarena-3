// Reference bots shipped with BotArena. Every bot is deterministic: the
// same seed and the same visible states always produce the same bids.
// Versioned bots (Sprint v1/v2, Taktik v1/v2, Marge v1/v2) exist so the
// version-comparison screen can diff two versions of one bot on identical
// opponents and identical seeds.

import { clampBid, hashString, orderCost, seededRandom } from './bot-interface.js';

function makeBot(id, name, tagline, bidFn) {
  return {
    id,
    name,
    tagline,
    createBot(seed, seat) {
      const random = seededRandom(hashString(`${id}:${seed}:${seat}`) % 4294967296);
      return { bid: (visibleState) => bidFn(visibleState, random) };
    },
  };
}

// Sprint bids as low as allowed to win volume: cost + 1, sometimes + 2.
export const sprintV1 = makeBot('sprint-v1', 'Sprint v1', 'Bids low to win volume', (s) =>
  clampBid(orderCost(s.size) + 1, s));

export const sprintV2 = makeBot('sprint-v2', 'Sprint v2', 'Low, but skips thin big orders', (s) => {
  if (s.size >= 4 && s.ceiling - orderCost(s.size) < 4) return null;
  return clampBid(orderCost(s.size) + 2, s);
});

// Marge bids for margin: keeps most of the headroom above cost.
export const margeV1 = makeBot('marge-v1', 'Marge v1', 'Bids for margin', (s) => {
  const cost = orderCost(s.size);
  return clampBid(cost + Math.ceil((s.ceiling - cost) * 0.65), s);
});

export const margeV2 = makeBot('marge-v2', 'Marge v2', 'Margin, keener on small orders', (s) => {
  const cost = orderCost(s.size);
  const share = s.size <= 2 ? 0.4 : 0.6;
  return clampBid(cost + Math.ceil((s.ceiling - cost) * share), s);
});

// Taktik adapts to remaining capacity and orders left: when capacity is
// scarce relative to the orders left it bids higher (choosier); when
// capacity would otherwise go unused near the end it bids lower.
function taktikBid(s, aggression) {
  const cost = orderCost(s.size);
  const headroom = s.ceiling - cost;
  if (headroom < 1) return null;
  const capacityPerOrder = s.myCapacity / Math.max(1, s.ordersLeft);
  let share;
  if (capacityPerOrder < 0.8) share = 0.62;        // scarce: only good orders
  else if (capacityPerOrder < 1.6) share = 0.42;   // balanced
  else if (s.ordersLeft <= 6) share = 0.08;        // spend it or lose it
  else share = 0.25;                               // plentiful: win volume
  share *= aggression;
  // Big orders tie up capacity, so demand a little more for them.
  if (s.size >= 4) share += 0.08;
  return clampBid(cost + Math.max(1, Math.ceil(headroom * share)), s);
}

export const taktikV1 = makeBot('taktik-v1', 'Taktik v1', 'Adapts to capacity & orders left', (s) =>
  taktikBid(s, 1.15));

export const taktikV2 = makeBot('taktik-v2', 'Taktik v2', 'Adaptive, keener late-game', (s) =>
  taktikBid(s, 0.85));

// Zufall-fix is seeded pseudo-random: wild, but replayable to the bid.
export const zufallFix = makeBot('zufall-fix', 'Zufall-fix', 'Seeded pseudo-random', (s, random) => {
  if (random() < 0.12) return null;
  const cost = orderCost(s.size);
  return clampBid(cost + 1 + Math.floor(random() * Math.max(1, s.ceiling - cost)), s);
});

// Sparsam hoards capacity for high-ceiling orders and passes the rest.
export const sparsam = makeBot('sparsam', 'Sparsam', 'Hoards capacity for rich orders', (s) => {
  const cost = orderCost(s.size);
  if (s.ceiling - cost < 7 && s.ordersLeft > 5) return null;
  return clampBid(cost + Math.ceil((s.ceiling - cost) * 0.35), s);
});

export const REFERENCE_BOTS = [sprintV2, margeV2, taktikV2, zufallFix, sparsam, taktikV1];
export const ALL_BOTS = [sprintV1, sprintV2, margeV1, margeV2, taktikV1, taktikV2, zufallFix, sparsam];

export function botById(id) {
  return ALL_BOTS.find((b) => b.id === id) || taktikV2;
}
