// Duel engine: sealed-bid delivery orders, exactly as the brief states.
// 30 orders (size 1..5, ceiling 8..28), each bot starts a leg with 24
// capacity, cost is 3 points per unit, a valid bid is an integer above
// cost and not above the ceiling with enough capacity left, the lowest
// valid bid wins, equal bids go to Seat 1 (fixed seat priority, shown in
// the UI), the winner spends the capacity and earns bid minus cost, and
// the same 30 orders are played twice with the seats swapped.

import {
  ORDERS_PER_DUEL, START_CAPACITY, hashString, isValidBid, orderCost,
  seededRandom, shortHash,
} from './bot-interface.js';

export const SEAT_PRIORITY = 1; // Seat 1 wins equal bids, in both legs.

export function generateOrders(seed) {
  const random = seededRandom(hashString(`orders:${seed}`) % 4294967296);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(random() * 5);
    const ceiling = 8 + Math.floor(random() * 21); // 8..28
    orders.push({ index: i, size, ceiling, cost: orderCost(size) });
  }
  return orders;
}

function visibleState(order, leg, seat, myCapacity) {
  return {
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    myCapacity,
    seat,
    leg,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index,
  };
}

// Play one leg: seat1Bot sits in Seat 1 (tie priority), seat2Bot in Seat 2.
export function playLeg(orders, seat1Bot, seat2Bot, seed, leg) {
  const players = [
    { bot: seat1Bot, seat: 1, capacity: START_CAPACITY, score: 0, instance: seat1Bot.createBot(seed, 1) },
    { bot: seat2Bot, seat: 2, capacity: START_CAPACITY, score: 0, instance: seat2Bot.createBot(seed, 2) },
  ];
  const rounds = [];
  for (const order of orders) {
    const bids = players.map((p) => {
      const state = visibleState(order, leg, p.seat, p.capacity);
      const raw = p.instance.bid(state);
      return { botId: p.bot.id, botName: p.bot.name, seat: p.seat, bid: raw ?? null, valid: isValidBid(raw, state) };
    });
    const valid = bids.filter((b) => b.valid);
    let winner = null;
    let reason;
    if (valid.length === 0) {
      reason = bids.every((b) => b.bid === null)
        ? 'Both bots passed, so the order goes to nobody.'
        : 'No valid bid (a bid must be above cost, at most the ceiling, with capacity left), so the order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      reason = `Only ${winner.botName} made a valid bid, so it wins unopposed.`;
    } else if (valid[0].bid === valid[1].bid) {
      winner = valid.find((b) => b.seat === SEAT_PRIORITY);
      reason = `Equal bids at ${winner.bid}: fixed seat priority gives the order to Seat ${SEAT_PRIORITY}.`;
    } else {
      winner = valid[0].bid < valid[1].bid ? valid[0] : valid[1];
      const loser = winner === valid[0] ? valid[1] : valid[0];
      reason = `${winner.botName} bid ${winner.bid}, lower than ${loser.bid}, so the lowest valid bid wins.`;
    }
    let profit = 0;
    if (winner) {
      const p = players[winner.seat - 1];
      profit = winner.bid - order.cost;
      p.capacity -= order.size;
      p.score += profit;
    }
    rounds.push({
      leg,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids,
      winnerBotId: winner ? winner.botId : null,
      winnerSeat: winner ? winner.seat : null,
      profit,
      reason,
      capacityAfter: players.map((p) => p.capacity),
      scoreAfter: players.map((p) => p.score),
    });
  }
  return {
    leg,
    seatBotIds: players.map((p) => p.bot.id),
    rounds,
    scores: players.map((p) => p.score),
    capacityLeft: players.map((p) => p.capacity),
  };
}

// A full duel: leg 1 with botA in Seat 1, leg 2 with the seats swapped,
// same orders, capacity reset to 24 for both. Higher total wins.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(orders, botA, botB, seed, 1);
  const leg2 = playLeg(orders, botB, botA, seed, 2);
  const totalA = leg1.scores[0] + leg2.scores[1];
  const totalB = leg1.scores[1] + leg2.scores[0];
  const log = {
    game: 'BotArena',
    version: 1,
    seed: String(seed),
    botA: botA.id,
    botB: botB.id,
    seatPriority: SEAT_PRIORITY,
    orders,
    legs: [leg1, leg2],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winnerBotId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const { hash, ...rest } = log;
  return shortHash(JSON.stringify(rest));
}

// Flatten both legs into one 60-step timeline for arena play and replay.
// Each step carries running totals per bot (not per seat) after the order.
export function duelTimeline(log) {
  const steps = [];
  const running = { [log.botA]: 0, [log.botB]: 0 };
  for (const leg of log.legs) {
    for (const round of leg.rounds) {
      if (round.winnerBotId) running[round.winnerBotId] += round.profit;
      steps.push({ ...round, runningTotals: { ...running } });
    }
  }
  return steps;
}
