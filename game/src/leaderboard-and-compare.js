// Leaderboard (round-robin) and version comparison, both driven by the
// real duel engine on fixed seeds, so they are deterministic too.

import { runDuel } from './duel-engine.js';

// Round-robin: every pair of built-in bots, both seat orders (bot X starts
// in Seat 1 in one duel, bot Y in Seat 1 in the other; each duel itself
// already plays its 30 orders twice with seats swapped).
// League points: 3 per duel win, 1 per draw. Average score is per duel.
export function runRoundRobinLeaderboard(bots, baseSeed = 7000) {
  const table = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0,
  }]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
        const seed = baseSeed + pairIndex * 17 + (first === bots[i] ? 0 : 500);
        const log = runDuel(first, second, seed);
        duels.push({ seed, botA: first.id, botB: second.id, totals: log.totals, winnerBotId: log.winnerBotId, hash: log.hash });
        for (const bot of [first, second]) {
          const row = table.get(bot.id);
          row.played += 1;
          row.totalScore += log.totals[bot.id];
          if (log.winnerBotId === null) { row.draws += 1; row.leaguePoints += 1; }
          else if (log.winnerBotId === bot.id) { row.wins += 1; row.leaguePoints += 3; }
          else row.losses += 1;
        }
      }
      pairIndex += 1;
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, averageScore: r.played ? r.totalScore / r.played : 0 }))
    .sort((a, b) => b.leaguePoints - a.leaguePoints || b.averageScore - a.averageScore || a.name.localeCompare(b.name));
  return { rows, duels, baseSeed };
}

// Version comparison: version X and version Y each face the same three
// opponents on the same seeds. Reports the score difference per opponent
// and every order (leg + index) whose result changed between X and Y.
export function compareBotVersions(versionX, versionY, opponents, seeds = [101, 202, 303]) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  for (const opponent of opponents) {
    let scoreX = 0;
    let scoreY = 0;
    let winsX = 0;
    let winsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      scoreX += logX.totals[versionX.id];
      scoreY += logY.totals[versionY.id];
      if (logX.winnerBotId === versionX.id) winsX += 1;
      if (logY.winnerBotId === versionY.id) winsY += 1;
      for (let leg = 0; leg < 2; leg++) {
        for (let index = 0; index < 30; index++) {
          const rx = logX.legs[leg].rounds[index];
          const ry = logY.legs[leg].rounds[index];
          // Compare from the versioned bot's point of view: did it win the
          // order, and what profit did it make? Bot ids differ (v1 vs v2),
          // so normalise the winner to "version" / "opponent" / "nobody".
          const side = (r, versionId) => (r.winnerBotId === null ? 'nobody' : r.winnerBotId === versionId ? 'version' : 'opponent');
          const profitOf = (r, versionId) => (r.winnerBotId === versionId ? r.profit : 0);
          if (side(rx, versionX.id) !== side(ry, versionY.id) || profitOf(rx, versionX.id) !== profitOf(ry, versionY.id)) {
            changedOrders.push({
              opponent: opponent.name,
              seed,
              leg: leg + 1,
              index,
              size: rx.size,
              ceiling: rx.ceiling,
              xResult: `${side(rx, versionX.id)} +${profitOf(rx, versionX.id)}`,
              yResult: `${side(ry, versionY.id)} +${profitOf(ry, versionY.id)}`,
            });
          }
        }
      }
    }
    totalX += scoreX;
    totalY += scoreY;
    perOpponent.push({
      opponent: opponent.name, scoreX, scoreY, diff: scoreY - scoreX, winsX, winsY, duels: seeds.length,
    });
  }
  return {
    versionX: versionX.name, versionY: versionY.name, seeds,
    perOpponent, totalX, totalY, totalDiff: totalY - totalX, changedOrders,
  };
}
