// JSON export and import of a full duel log. Export is the exact log the
// engine produced (seed, bots, orders, both legs, totals, hash). Import
// validates the shape and re-checks the hash, so a tampered or truncated
// log is rejected instead of replayed.

import { duelLogHash } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error('Not valid JSON.');
  }
  if (!log || log.game !== 'BotArena') throw new Error('Not a BotArena duel log (missing game: "BotArena").');
  if (typeof log.seed !== 'string' || !log.botA || !log.botB) throw new Error('Duel log is missing seed, botA or botB.');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('Duel log must contain exactly 30 orders.');
  if (!Array.isArray(log.legs) || log.legs.length !== 2
    || log.legs.some((leg) => !Array.isArray(leg.rounds) || leg.rounds.length !== 30)) {
    throw new Error('Duel log must contain 2 legs of 30 rounds each.');
  }
  if (!log.totals || typeof log.hash !== 'string') throw new Error('Duel log is missing totals or hash.');
  if (duelLogHash(log) !== log.hash) throw new Error('Hash mismatch: this log was changed after export.');
  return log;
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
