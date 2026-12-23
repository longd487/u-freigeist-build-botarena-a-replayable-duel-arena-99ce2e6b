// Leaderboard (round-robin, both seat orders via runDuel's swapped playings) and
// version comparison (X vs Y against the same opponents on the same seeds).

import { runDuel } from './duel-engine.js';
import { REFERENCE_BOTS } from './reference-bots.js';

export const LEAGUE_SEEDS = [11, 42, 137];
export const COMPARE_SEEDS = [7, 42, 99];
export const COMPARE_OPPONENT_IDS = ['sprint', 'marge', 'taktik'];

export function runLeague(bots = REFERENCE_BOTS, seeds = LEAGUE_SEEDS) {
  const table = new Map(
    bots.map((b) => [b.id, { bot: b, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, duels: 0 }]),
  );
  const matches = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const duel = runDuel(bots[i], bots[j], seed);
        matches.push(duel);
        const rowX = table.get(bots[i].id);
        const rowY = table.get(bots[j].id);
        rowX.duels++;
        rowY.duels++;
        rowX.scoreSum += duel.totalX;
        rowY.scoreSum += duel.totalY;
        if (duel.winner === 'draw') {
          rowX.draws++;
          rowY.draws++;
          rowX.points += 1;
          rowY.points += 1;
        } else if (duel.winner === bots[i].id) {
          rowX.wins++;
          rowY.losses++;
          rowX.points += 3;
        } else {
          rowY.wins++;
          rowX.losses++;
          rowY.points += 3;
        }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, averageScore: r.duels ? r.scoreSum / r.duels : 0 }))
    .sort((a, b) => b.points - a.points || b.averageScore - a.averageScore);
  return { rows, matches };
}

// Version X and Y against the same three opponents on the same seeds; lists every
// order whose winner or earned points changed between the two versions.
export function compareVersions(botX, botY, opponents, seeds = [7, 42, 99]) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  for (const opponent of opponents) {
    let sumX = 0;
    let sumY = 0;
    for (const seed of seeds) {
      const duelX = runDuel(botX, opponent, seed);
      const duelY = runDuel(botY, opponent, seed);
      sumX += duelX.totalX;
      sumY += duelY.totalX;
      for (const playing of [1, 2]) {
        const logX = playing === 1 ? duelX.playing1.log : duelX.playing2.log;
        const logY = playing === 1 ? duelY.playing1.log : duelY.playing2.log;
        for (let k = 0; k < logX.length; k++) {
          const a = logX[k];
          const b = logY[k];
          // In playing 2 the compared bot sits in seat B.
          const seat = playing === 1 ? 'A' : 'B';
          const wonX = a.winner === seat;
          const wonY = b.winner === seat;
          if (wonX !== wonY || (wonX && a.earned !== b.earned)) {
            changedOrders.push({
              opponent: opponent.id,
              seed,
              playing,
              order: a.index,
              size: a.size,
              ceiling: a.ceiling,
              bidX: seat === 'A' ? a.bidA : a.bidB,
              bidY: seat === 'A' ? b.bidA : b.bidB,
              outcomeX: wonX ? `won +${a.earned}` : 'lost/passed',
              outcomeY: wonY ? `won +${b.earned}` : 'lost/passed',
            });
          }
        }
      }
    }
    perOpponent.push({ opponent, scoreX: sumX, scoreY: sumY, diff: sumY - sumX });
    totalX += sumX;
    totalY += sumY;
  }
  return { botX, botY, opponents, seeds, perOpponent, totalX, totalY, diff: totalY - totalX, changedOrders };
}
