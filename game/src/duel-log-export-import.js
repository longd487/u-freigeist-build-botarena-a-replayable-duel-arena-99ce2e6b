// Duel log export and import: a full duel as JSON, so a loss can be shared and
// replayed move by move anywhere. Import re-runs the duel from its seed and bots and
// verifies the log hash, so a tampered or stale log is caught instead of trusted.

import { runDuel, duelLogHash } from './duel-engine.js';
import { botById } from './reference-bots.js';

export function exportDuelLog(duel) {
  return JSON.stringify(
    {
      format: 'botarena-duel-log/v1',
      seed: duel.seed,
      botX: duel.botX,
      botY: duel.botY,
      totalX: duel.totalX,
      totalY: duel.totalY,
      winner: duel.winner,
      logHash: duel.logHash,
      playing1: duel.playing1.log,
      playing2: duel.playing2.log,
    },
    null,
    2,
  );
}

export function importDuelLog(jsonText) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Not valid JSON.' };
  }
  if (data.format !== 'botarena-duel-log/v1') {
    return { ok: false, error: 'Unknown format: expected botarena-duel-log/v1.' };
  }
  if (!Number.isInteger(data.seed) || !data.botX || !data.botY) {
    return { ok: false, error: 'Log is missing seed, botX or botY.' };
  }
  const duel = runDuel(botById(data.botX), botById(data.botY), data.seed);
  if (duel.logHash !== data.logHash) {
    return {
      ok: false,
      error: `Hash mismatch: log says ${data.logHash}, replay of seed ${data.seed} gives ${duel.logHash}.`,
      duel,
    };
  }
  return { ok: true, duel };
}

export { duelLogHash };

// One-line summary of an exported log, for status messages.
export function summarizeDuelLog(duel) {
  return `seed ${duel.seed} · ${duel.botX} ${duel.totalX} : ${duel.totalY} ${duel.botY} · log ${duel.logHash}`;
}
