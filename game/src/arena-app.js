// BotArena UI: five screens (arena, replay, leaderboard, version comparison,
// developer) all driven by the real duel engine. ?shot=arena|replay|leaderboard|compare
// opens a screen at a fixed step for screenshots; ?seed= picks the duel seed.

import { runDuel, START_CAPACITY } from './duel-engine.js';
import { REFERENCE_BOTS, botById } from './reference-bots.js';
import { runLeague, compareVersions } from './league-and-compare.js';
import { exportDuelLog, importDuelLog } from './duel-log-export-import.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function fillBotSelect(select, selectedId) {
  select.innerHTML = REFERENCE_BOTS.map(
    (b) => `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${b.name} v${b.version}</option>`,
  ).join('');
}
fillBotSelect($('botA'), 'taktik');
fillBotSelect($('botB'), 'marge');
fillBotSelect($('replayBotA'), 'taktik');
fillBotSelect($('replayBotB'), 'marge');
fillBotSelect($('cmpX'), 'balanced');
fillBotSelect($('cmpY'), 'balanced-v2');
if (params.get('seed')) {
  $('seedInput').value = params.get('seed');
  $('replaySeed').value = params.get('seed');
}

// ---- shared duel rendering -------------------------------------------------
// A duel is 60 steps: playing 1 orders 1-30, then playing 2 (seats swapped) 1-30.
function stepEntry(duel, step) {
  const playing = step < 30 ? 1 : 2;
  const log = playing === 1 ? duel.playing1.log : duel.playing2.log;
  return { playing, entry: log[step % 30] };
}

function seatBot(duel, playing, seat) {
  const xInA = playing === 1;
  const id = (seat === 'A') === xInA ? duel.botX : duel.botY;
  return botById(id);
}

function bidHtml(bid, valid) {
  if (bid == null) return '<span class="bid pass">pass</span>';
  return `<span class="bid${valid ? '' : ' invalid'}">${bid}${valid ? '' : ' ✗'}</span>`;
}

function renderDuelStep(container, duel, step, label) {
  const { playing, entry } = stepEntry(duel, step);
  const botA = seatBot(duel, playing, 'A');
  const botB = seatBot(duel, playing, 'B');
  const done = step >= 59;
  const rows = [];
  for (let s = 0; s < 60; s++) {
    const { playing: p, entry: e } = stepEntry(duel, s);
    const cls = s === step ? 'current' : s > step ? 'future' : '';
    rows.push(
      `<tr class="${cls}"><td>${p}.${e.index}</td><td>${e.size}</td><td>${e.ceiling}</td><td>${e.cost}</td>` +
        `<td>${e.bidA ?? 'pass'}${e.validA ? '' : ' ✗'}</td><td>${e.bidB ?? 'pass'}${e.validB ? '' : ' ✗'}</td>` +
        `<td>${e.winner ? `seat ${e.winner} +${e.earned}` : 'nobody'}</td>` +
        `<td>${e.capacityA} / ${e.capacityB}</td><td>${e.scoreA} : ${e.scoreB}</td></tr>`,
    );
  }
  container.innerHTML = `
  <div class="card">
    <div class="duelhead">
      <div><div class="muted">${label} · playing ${playing} of 2${playing === 2 ? ' (seats swapped)' : ''} · order ${entry.index} of 30 · tie priority: seat ${playing === 1 ? 'A' : 'B'}</div>
      <div class="bigseed">seed ${duel.seed} · log ${duel.logHash}</div></div>
      <div class="muted" style="text-align:right">duel totals so far<br>
        <span class="score" style="font-size:30px">${duel.totalX} : ${duel.totalY}</span><br>
        ${done ? (duel.winner === 'draw' ? '🤝 draw' : `🏆 ${botById(duel.winner).name} wins the duel`) : 'final totals shown; step through to see how'}</div>
    </div>
    <div class="progress"><div style="width:${((step + 1) / 60) * 100}%"></div></div>
    <div class="vs">
      <div class="botcard${entry.winner === 'A' ? ' winner' : ''}">
        <div class="botname">Seat A · ${botA.name} <span class="muted">v${botA.version}</span></div>
        <div class="botblurb">${botA.blurb}</div>
        <div>bid ${bidHtml(entry.bidA, entry.validA)}</div>
        <div class="score">${entry.scoreA}</div>
        <div class="capbar"><div class="capfill" style="width:${(entry.capacityA / START_CAPACITY) * 100}%"></div></div>
        <div class="muted">capacity left ${entry.capacityA} / ${START_CAPACITY}</div>
      </div>
      <div class="mid">
        <div class="orderbox"><div class="muted">order ${entry.index}</div>
          <div class="n">${entry.size} units</div>
          <div>ceiling <strong>${entry.ceiling}</strong> · cost ${entry.cost}</div></div>
        <div class="muted">sealed bids revealed</div>
      </div>
      <div class="botcard${entry.winner === 'B' ? ' winner' : ''}">
        <div class="botname">Seat B · ${botB.name} <span class="muted">v${botB.version}</span></div>
        <div class="botblurb">${botB.blurb}</div>
        <div>bid ${bidHtml(entry.bidB, entry.validB)}</div>
        <div class="score">${entry.scoreB}</div>
        <div class="capbar"><div class="capfill" style="width:${(entry.capacityB / START_CAPACITY) * 100}%"></div></div>
        <div class="muted">capacity left ${entry.capacityB} / ${START_CAPACITY}</div>
      </div>
    </div>
    <p class="reason">${entry.winner ? `Seat ${entry.winner} (${seatBot(duel, playing, entry.winner).name}) wins order ${entry.index}, earns +${entry.earned}.` : `Order ${entry.index} goes to nobody.`} Why: ${entry.reason}.</p>
    <table><thead><tr><th>order</th><th>size</th><th>ceiling</th><th>cost</th><th>bid A</th><th>bid B</th><th>winner</th><th>capacity A/B</th><th>score A:B</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table>
  </div>`;
  $('seedBadge').textContent = `seed ${duel.seed} · log ${duel.logHash}`;
}

// ---- arena screen ----------------------------------------------------------
let arena = { duel: null, step: 0, timer: null };
function newArenaDuel(step = 0) {
  arena.duel = runDuel(botById($('botA').value), botById($('botB').value), Number($('seedInput').value) || 0);
  arena.step = step;
  renderDuelStep($('arenaView'), arena.duel, arena.step, 'Live duel');
}
function arenaGo(step) {
  arena.step = Math.max(0, Math.min(59, step));
  renderDuelStep($('arenaView'), arena.duel, arena.step, 'Live duel');
}
$('newDuelBtn').onclick = () => newArenaDuel(0);
$('stepBtn').onclick = () => arenaGo(arena.step + 1);
$('stepBackBtn').onclick = () => arenaGo(arena.step - 1);
$('playBtn').onclick = () => {
  clearInterval(arena.timer);
  arena.timer = setInterval(() => {
    if (arena.step >= 59) return clearInterval(arena.timer);
    arenaGo(arena.step + 1);
  }, Number($('speedSel').value));
};
$('pauseBtn').onclick = () => clearInterval(arena.timer);

// ---- replay screen ---------------------------------------------------------
let replay = { duel: null, step: 0 };
function loadReplay(step = 0) {
  replay.duel = runDuel(botById($('replayBotA').value), botById($('replayBotB').value), Number($('replaySeed').value) || 0);
  replay.step = step;
  renderDuelStep($('replayView'), replay.duel, replay.step, 'Replay');
}
$('loadReplayBtn').onclick = () => loadReplay(0);
$('replayStepBtn').onclick = () => {
  replay.step = Math.min(59, replay.step + 1);
  renderDuelStep($('replayView'), replay.duel, replay.step, 'Replay');
};
$('replayBackBtn').onclick = () => {
  replay.step = Math.max(0, replay.step - 1);
  renderDuelStep($('replayView'), replay.duel, replay.step, 'Replay');
};

// ---- leaderboard -----------------------------------------------------------
function renderLeague() {
  const { rows } = runLeague();
  $('leagueView').innerHTML = `<div class="card"><h2>Leaderboard — round-robin</h2>
    <table><thead><tr><th>#</th><th>bot</th><th>W</th><th>D</th><th>L</th><th>league points</th><th>avg score / duel</th></tr></thead>
    <tbody>${rows
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td><td><strong>${r.bot.name}</strong> <span class="muted">v${r.bot.version} — ${r.bot.blurb}</span></td>` +
          `<td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><strong>${r.points}</strong></td><td>${r.averageScore.toFixed(1)}</td></tr>`,
      )
      .join('')}</tbody></table>
    <p class="muted">${rows[0].bot.name} leads on ${rows[0].points} points. Every duel is replayable from its seed in the Replay screen.</p></div>`;
}
$('runLeagueBtn').onclick = renderLeague;

// ---- version comparison ----------------------------------------------------
function renderCompare() {
  const opponents = [botById('sprint'), botById('marge'), botById('taktik')];
  const cmp = compareVersions(botById($('cmpX').value), botById($('cmpY').value), opponents);
  const diffCls = cmp.diff > 0 ? 'diffpos' : cmp.diff < 0 ? 'diffneg' : '';
  $('compareView').innerHTML = `<div class="card">
    <h2>${cmp.botX.name} v${cmp.botX.version} → v${cmp.botY.version}: same opponents, same seeds</h2>
    <p style="font-size:20px">Total score X <strong>${cmp.totalX}</strong> · Y <strong>${cmp.totalY}</strong> ·
    difference <span class="${diffCls}">${cmp.diff > 0 ? '+' : ''}${cmp.diff}</span>
    <span class="muted">(${cmp.changedOrders.length} orders changed outcome)</span></p>
    <table><thead><tr><th>opponent</th><th>X score</th><th>Y score</th><th>diff</th></tr></thead><tbody>
    ${cmp.perOpponent.map((p) => `<tr><td>${p.opponent.name}</td><td>${p.scoreX}</td><td>${p.scoreY}</td><td class="${p.diff > 0 ? 'diffpos' : p.diff < 0 ? 'diffneg' : ''}">${p.diff > 0 ? '+' : ''}${p.diff}</td></tr>`).join('')}
    </tbody></table>
    <h2 style="margin-top:18px">Orders where the result changed</h2>
    <table><thead><tr><th>vs</th><th>seed</th><th>playing.order</th><th>size</th><th>ceiling</th><th>bid X</th><th>bid Y</th><th>X outcome</th><th>Y outcome</th></tr></thead><tbody>
    ${cmp.changedOrders
      .slice(0, 40)
      .map(
        (c) =>
          `<tr><td>${c.opponent}</td><td>${c.seed}</td><td>${c.playing}.${c.order}</td><td>${c.size}</td><td>${c.ceiling}</td>` +
          `<td>${c.bidX ?? 'pass'}</td><td>${c.bidY ?? 'pass'}</td><td>${c.outcomeX}</td><td>${c.outcomeY}</td></tr>`,
      )
      .join('')}
    </tbody></table>${cmp.changedOrders.length > 40 ? `<p class="muted">…and ${cmp.changedOrders.length - 40} more changed orders.</p>` : ''}</div>`;
}
$('runCompareBtn').onclick = renderCompare;

// ---- developer: export / import --------------------------------------------
$('exportBtn').onclick = () => {
  $('logText').value = exportDuelLog(arena.duel);
  $('importStatus').textContent = `Exported seed ${arena.duel.seed}, log ${arena.duel.logHash}.`;
};
$('importBtn').onclick = () => {
  const result = importDuelLog($('logText').value);
  if (!result.ok) {
    $('importStatus').textContent = `✗ ${result.error}`;
    return;
  }
  $('importStatus').textContent = `✓ Verified: seed ${result.duel.seed}, log ${result.duel.logHash} — opened in Replay.`;
  $('replaySeed').value = result.duel.seed;
  $('replayBotA').value = result.duel.botX;
  $('replayBotB').value = result.duel.botY;
  loadReplay(0);
  showScreen('replay');
};

// ---- tabs + screenshot hooks -----------------------------------------------
function showScreen(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
}
$('tabs').addEventListener('click', (e) => {
  if (e.target.dataset.screen) showScreen(e.target.dataset.screen);
});

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === 'ArrowRight') arenaGo(arena.step + 1);
  if (e.key === 'ArrowLeft') arenaGo(arena.step - 1);
});

newArenaDuel(params.get('shot') === 'arena' ? 17 : 0);
loadReplay(params.get('shot') === 'replay' ? 41 : 0);
renderLeague();
renderCompare();
const shot = params.get('shot');
if (shot && ['arena', 'replay', 'leaderboard', 'compare', 'developer'].includes(shot)) showScreen(shot);
