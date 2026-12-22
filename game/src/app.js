// BotArena app: Arena (live duel), Replay (step a finished duel from its
// seed), Leaderboard (round-robin), Version comparison, and Developer
// (bot interface + JSON export/import). Every screen is driven by the
// real duel engine in duel-engine.js; nothing is hard-coded.

import { duelTimeline, runDuel } from './duel-engine.js';
import { ALL_BOTS, botById } from './reference-bots.js';
import { compareBotVersions, runRoundRobinLeaderboard } from './leaderboard-and-compare.js';
import { downloadDuelLog, exportDuelLogJson, importDuelLogJson } from './duel-log-export-import.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
if (params.has('shot')) document.body.classList.add('shot');

const state = {
  tab: params.get('shot') || 'arena',
  botA: 'taktik-v2',
  botB: 'marge-v2',
  seed: params.get('seed') || '42',
  step: Number(params.get('step') ?? 37),
  playing: false,
  timer: null,
  log: null,
  timeline: [],
  compareX: 'sprint-v1',
  compareY: 'sprint-v2',
  devMessage: '',
  devOk: true,
};

function newDuel() {
  state.log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  state.timeline = duelTimeline(state.log);
  state.step = Math.max(0, Math.min(59, state.step));
}
newDuel();
if (state.tab === 'replay' && !params.has('step')) state.step = 12;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOptions = (selected) => ALL_BOTS.map((b) =>
  `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${esc(b.name)} — ${esc(b.tagline)}</option>`).join('');

function seedHashBanner(log) {
  return `<div class="seed-hash"><span><span class="lab">Seed&nbsp;</span><span class="big">${esc(log.seed)}</span></span>
    <span><span class="lab">Duel-log hash&nbsp;</span><span class="big">${esc(log.hash)}</span></span>
    <span class="lab">${esc(botById(log.botA).name)} vs ${esc(botById(log.botB).name)} · tie → Seat 1</span></div>`;
}

function botCard(log, step, side) {
  const botId = side === 'a' ? log.botA : log.botB;
  const bot = botById(botId);
  const bid = step.bids.find((b) => b.botId === botId);
  const seatIndex = bid.seat - 1;
  const capacity = step.capacityAfter[seatIndex];
  const won = step.winnerBotId === botId;
  return `<section class="bot-card ${side} ${won ? 'winner' : ''}">
    <div class="bot-name">${esc(bot.name)} ${won ? '🏆' : ''}</div>
    <div class="tagline">${esc(bot.tagline)}</div>
    <span class="seat">Seat ${bid.seat}${bid.seat === 1 ? ' · wins ties' : ''}</span>
    <div class="bid">${bid.bid === null ? 'PASS' : bid.bid}<small> ${bid.bid === null ? '' : bid.valid ? 'sealed bid · valid' : 'bid · INVALID'}</small></div>
    <div class="cap-text">Capacity left ${capacity} / 24</div>
    <div class="capbar"><div class="capfill" style="width:${(capacity / 24) * 100}%"></div></div>
    <div class="score-line">Running total ${step.runningTotals[botId]} pts${won ? ` · +${step.profit} this order` : ''}</div>
  </section>`;
}

function orderDots(log, currentStep) {
  let html = '';
  log.legs.forEach((leg, legIndex) => {
    html += `<div class="leg-label">Leg ${legIndex + 1} — Seat 1: ${esc(botById(leg.seatBotIds[0]).name)} · Seat 2: ${esc(botById(leg.seatBotIds[1]).name)} (capacity reset to 24)</div><div class="dots">`;
    leg.rounds.forEach((round) => {
      const globalIndex = legIndex * 30 + round.index;
      const cls = globalIndex > currentStep ? '' : round.winnerBotId === log.botA ? 'a' : round.winnerBotId === log.botB ? 'b' : 'none';
      html += `<span class="dot ${cls} ${globalIndex === currentStep ? 'now' : ''}" title="Order ${round.index + 1}: size ${round.size}, ceiling ${round.ceiling}">${round.index + 1}</span>`;
    });
    html += '</div>';
  });
  return html;
}

function duelView(isReplay) {
  const log = state.log;
  const step = state.timeline[state.step];
  const finished = state.step === 59;
  const winnerText = log.winnerBotId === null
    ? `Draw ${log.totals[log.botA]}–${log.totals[log.botB]}`
    : `${botById(log.winnerBotId).name} wins the duel ${log.totals[log.botA]}–${log.totals[log.botB]}`;
  return `
  <div class="controls">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>${isReplay ? 'Replay from seed' : 'Seed'} <input id="seed" type="text" value="${esc(state.seed)}" size="8"></label>
    <button class="btn primary" id="newDuel">${isReplay ? 'Open replay' : 'New duel'}</button>
    <button class="btn" id="randomSeed">Random seed</button>
    ${isReplay ? '<button class="btn" id="exportLog">⬇ Export duel log JSON</button>' : ''}
  </div>
  ${seedHashBanner(log)}
  <div class="versus">
    ${botCard(log, step, 'a')}
    <section class="order-card">
      <h2>Leg ${step.leg} · Order ${step.index + 1} of 30</h2>
      <div class="boxes">${'📦'.repeat(step.size)}</div>
      <div class="order-size">${step.size} unit${step.size > 1 ? 's' : ''}</div>
      <div class="order-facts">Price ceiling ${step.ceiling} pts<br>Cost ${step.cost} pts (3 × ${step.size})<br>${step.cost + 1 <= step.ceiling ? `Valid bid: ${step.cost + 1}–${step.ceiling}` : 'No valid bid possible: cost ≥ ceiling'}</div>
    </section>
    ${botCard(log, step, 'b')}
  </div>
  <div class="verdict">${step.winnerBotId ? `🏆 ${esc(botById(step.winnerBotId).name)} wins this order (+${step.profit} pts). ` : 'No winner on this order. '}${esc(step.reason)}${finished ? `<br>Final: ${esc(winnerText)} (both legs, seats swapped).` : ''}</div>
  <div class="transport">
    <button class="btn" id="toStart">⏮ Start</button>
    <button class="btn" id="stepBack">◀ Step back</button>
    <button class="btn primary" id="playPause">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="stepFwd">Step forward ▶</button>
    <button class="btn" id="toEnd">End ⏭</button>
    <input type="range" id="scrub" min="0" max="59" value="${state.step}">
    <span class="step-label">Step ${state.step + 1} / 60</span>
  </div>
  ${orderDots(log, state.step)}`;
}

function bindDuelControls() {
  const rerun = () => {
    state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = document.getElementById('seed').value.trim() || '42';
    stopPlaying();
    newDuel();
    render();
  };
  document.getElementById('newDuel').onclick = rerun;
  document.getElementById('randomSeed').onclick = () => {
    document.getElementById('seed').value = String(Math.floor(Math.random() * 100000));
    rerun();
  };
  const go = (step) => { state.step = Math.max(0, Math.min(59, step)); render(); };
  document.getElementById('toStart').onclick = () => go(0);
  document.getElementById('toEnd').onclick = () => go(59);
  document.getElementById('stepBack').onclick = () => go(state.step - 1);
  document.getElementById('stepFwd').onclick = () => go(state.step + 1);
  document.getElementById('scrub').oninput = (e) => go(Number(e.target.value));
  document.getElementById('playPause').onclick = () => (state.playing ? stopPlaying() : startPlaying());
  const exportBtn = document.getElementById('exportLog');
  if (exportBtn) exportBtn.onclick = () => downloadDuelLog(state.log);
}

function startPlaying() {
  if (state.step >= 59) state.step = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= 59) { stopPlaying(); render(); return; }
    state.step += 1;
    render();
  }, 900);
  render();
}
function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function leaderboardView() {
  const { rows, duels, baseSeed } = runRoundRobinLeaderboard(ALL_BOTS);
  const body = rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}"><td>${i + 1}</td><td><b>${esc(r.name)}</b></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`).join('');
  return `<h1 class="page">🏆 Leaderboard — round-robin of all ${ALL_BOTS.length} built-in bots</h1>
  <p class="sub">Every pair plays both seat orders (${duels.length} duels, base seed ${baseSeed}; each duel is 30 orders played twice with seats swapped).
  League points: 3 per win, 1 per draw. Recomputed live by the duel engine — same seeds, same table, every time.</p>
  <div class="panel"><table><thead><tr><th>#</th><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League pts</th><th>Avg score / duel</th></tr></thead>
  <tbody>${body}</tbody></table></div>
  <p class="sub" style="margin-top:12px">Bots: ${ALL_BOTS.map((b) => `<b>${esc(b.name)}</b> (${esc(b.tagline)})`).join(' · ')}</p>`;
}

function compareView() {
  const preferred = ['zufall-fix', 'taktik-v2', 'sparsam', 'marge-v2', 'sprint-v2', 'marge-v1', 'taktik-v1', 'sprint-v1'];
  const opponents = preferred.map(botById).filter((b) => b.id !== state.compareX && b.id !== state.compareY).slice(0, 3);
  const result = compareBotVersions(botById(state.compareX), botById(state.compareY), opponents);
  const rows = result.perOpponent.map((r) => `<tr><td><b>${esc(r.opponent)}</b></td><td>${r.scoreX} (${r.winsX}W)</td>
    <td>${r.scoreY} (${r.winsY}W)</td><td class="${r.diff >= 0 ? 'diff-pos' : 'diff-neg'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('');
  const changed = result.changedOrders.slice(0, 14).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td>
    <td>Leg ${c.leg} #${c.index + 1}</td><td>${c.size}u / ceil ${c.ceiling}</td><td>${esc(c.xResult)}</td><td>${esc(c.yResult)}</td></tr>`).join('');
  return `<h1 class="page">🔬 Version comparison — same opponents, same seeds</h1>
  <div class="controls">
    <label>Version X <select id="compareX">${botOptions(state.compareX)}</select></label>
    <label>Version Y <select id="compareY">${botOptions(state.compareY)}</select></label>
    <button class="btn primary" id="runCompare">Run comparison</button>
    <span class="step-label">Seeds ${result.seeds.join(', ')} · 3 opponents · ${result.changedOrders.length} orders changed</span>
  </div>
  <div class="verdict">${esc(result.versionY)} vs ${esc(result.versionX)}: total ${result.totalY} vs ${result.totalX}
    (<span class="${result.totalDiff >= 0 ? 'diff-pos' : 'diff-neg'}">${result.totalDiff >= 0 ? '+' : ''}${result.totalDiff}</span> for Y)
    against ${opponents.map((o) => esc(o.name)).join(', ')} on identical tasks.</div>
  <div class="grid2">
    <div class="panel"><table><thead><tr><th>Opponent</th><th>${esc(result.versionX)}</th><th>${esc(result.versionY)}</th><th>Diff (Y−X)</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="panel scroll"><table><thead><tr><th>Changed order vs</th><th>Seed</th><th>Order</th><th>Size/ceil</th><th>X result</th><th>Y result</th></tr></thead><tbody>${changed}</tbody></table></div>
  </div>
  <div class="panel" style="margin-top:14px"><b>Developer:</b> a bot is <code>createBot(seed, seat) → { bid(visibleState) → integer | null }</code>
  (visible: size, ceiling, cost, own capacity, seat, leg, orders left). Full interface + JSON export/import on the Developer tab.</div>`;
}

function developerView() {
  return `<h1 class="page">🛠 Developer — bot interface &amp; duel-log JSON</h1>
  <p class="sub">Add a bot by adding one object to <code>game/src/reference-bots.js</code> and listing it in <code>ALL_BOTS</code>.
  It then appears in the Arena, Replay, Leaderboard and Version comparison automatically.</p>
  <div class="grid2">
    <div class="panel"><pre class="code">// A bot: createBot(seed, seat) returns { bid(state) }.
// state = { size, ceiling, cost, myCapacity,
//           seat, leg, orderIndex, ordersLeft }
// Return an integer bid, or null to pass.
// Valid: cost &lt; bid &lt;= ceiling, capacity &gt;= size.
export const myBot = {
  id: 'my-bot', name: 'MyBot', tagline: 'Mine',
  createBot(seed, seat) {
    return {
      bid(state) {
        if (state.myCapacity &lt; state.size) return null;
        return Math.min(state.ceiling, state.cost + 2);
      },
    };
  },
};</pre></div>
    <div class="panel">
      <div class="controls">
        <button class="btn primary" id="devExport">⬇ Export current duel log JSON</button>
        <button class="btn" id="devFill">Show JSON below</button>
      </div>
      <label style="font-weight:800">Import a duel log (hash is verified, then it opens in Replay)
      <textarea id="devImport" placeholder='Paste exported BotArena duel-log JSON here…'></textarea></label>
      <div class="controls" style="margin-top:10px"><button class="btn primary" id="devImportBtn">Import &amp; open in Replay</button></div>
      <div class="msg ${state.devOk ? 'ok' : 'err'}">${esc(state.devMessage)}</div>
      <p class="sub">Current duel: seed <b>${esc(state.log.seed)}</b> · hash <b>${esc(state.log.hash)}</b> ·
      ${esc(botById(state.log.botA).name)} ${state.log.totals[state.log.botA]}–${state.log.totals[state.log.botB]} ${esc(botById(state.log.botB).name)}</p>
    </div>
  </div>`;
}

function bindCompare() {
  document.getElementById('runCompare').onclick = () => {
    state.compareX = document.getElementById('compareX').value;
    state.compareY = document.getElementById('compareY').value;
    render();
  };
}

function bindDeveloper() {
  document.getElementById('devExport').onclick = () => downloadDuelLog(state.log);
  document.getElementById('devFill').onclick = () => {
    document.getElementById('devImport').value = exportDuelLogJson(state.log);
  };
  document.getElementById('devImportBtn').onclick = () => {
    try {
      const log = importDuelLogJson(document.getElementById('devImport').value);
      state.log = log;
      state.timeline = duelTimeline(log);
      state.botA = log.botA; state.botB = log.botB; state.seed = log.seed; state.step = 0;
      state.devMessage = `Imported seed ${log.seed}, hash ${log.hash} verified.`;
      state.devOk = true;
      state.tab = 'replay';
    } catch (err) {
      state.devMessage = err.message;
      state.devOk = false;
    }
    render();
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('active', b.dataset.tab === state.tab));
  if (state.tab === 'arena') { app.innerHTML = duelView(false); bindDuelControls(); }
  else if (state.tab === 'replay') { app.innerHTML = duelView(true); bindDuelControls(); }
  else if (state.tab === 'leaderboard') app.innerHTML = leaderboardView();
  else if (state.tab === 'compare') { app.innerHTML = compareView(); bindCompare(); }
  else { app.innerHTML = developerView(); bindDeveloper(); }
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { stopPlaying(); state.tab = b.dataset.tab; render(); };
});
render();
