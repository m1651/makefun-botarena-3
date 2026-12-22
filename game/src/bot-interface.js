// Bot interface: a bot is { id, name, tagline, createBot(seed, seat) }.
// createBot returns { bid(visibleState) } -> integer bid, or null to pass.
// visibleState is exactly what a bot may see on one order: the order size,
// the price ceiling, its cost (3 points per capacity unit), its own
// remaining capacity, its seat (1 or 2), the leg (1 or 2), the order index
// (0..29) and how many orders are left including this one. A bot never sees
// the opponent's bid, capacity or score: bids are sealed.
// A bid is valid only when it is an integer above cost, not above the
// ceiling, and the bot still has enough capacity for the order.

export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;
export const ORDERS_PER_DUEL = 30;

export function orderCost(size) {
  return COST_PER_UNIT * size;
}

export function isValidBid(bid, visibleState) {
  return Number.isInteger(bid)
    && bid > orderCost(visibleState.size)
    && bid <= visibleState.ceiling
    && visibleState.myCapacity >= visibleState.size;
}

// Clamp a bot's wish into the valid range, or pass when no valid bid exists
// (for example a 5-unit order costs 15, so a ceiling of 8 leaves no bid).
export function clampBid(wish, visibleState) {
  const low = orderCost(visibleState.size) + 1;
  if (visibleState.myCapacity < visibleState.size) return null;
  if (low > visibleState.ceiling) return null;
  return Math.max(low, Math.min(visibleState.ceiling, Math.round(wish)));
}

// Deterministic pseudo-random stream for seeded bots (mulberry32).
export function seededRandom(seedNumber) {
  let a = seedNumber >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stable string -> uint32 hash, used for seeds and the duel-log hash.
export function hashString(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
}

export function shortHash(text) {
  const n = hashString(text);
  return n.toString(16).padStart(14, '0').slice(0, 10);
}
