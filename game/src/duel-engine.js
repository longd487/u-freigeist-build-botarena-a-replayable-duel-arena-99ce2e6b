// BotArena duel engine: sealed-bid delivery orders, exactly as the brief lays out.
// A duel is 30 orders (size 1-5 capacity units, price ceiling 8-28 points), played twice
// with the seats swapped. Each bot starts each playing with 24 capacity units. A bid is
// valid only above cost (3 points per unit), at or below the ceiling, with capacity to
// cover the order. Lowest valid bid wins; equal bids go to the fixed seat priority
// (seat A in playing 1, seat B in playing 2, so neither bot keeps the tie-break).
// Winner spends the capacity and earns bid - cost. No valid bid: nobody gets the order.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: small deterministic PRNG, same stream in every browser and in Node.
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders a seed deals: size 1-5, ceiling 8-28, both from the seeded stream.
export function ordersForSeed(seed) {
  const next = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(next() * 5),
      ceiling: 8 + Math.floor(next() * 21),
    });
  }
  return orders;
}

export function bidIsValid(bid, order, capacityLeft) {
  return (
    Number.isInteger(bid) &&
    bid > COST_PER_UNIT * order.size &&
    bid <= order.ceiling &&
    capacityLeft >= order.size
  );
}

function visibleState(order, seat, capacityLeft, score, ordersLeft, history) {
  return {
    order: { index: order.index, size: order.size, ceiling: order.ceiling },
    seat,
    capacityLeft,
    score,
    ordersLeft,
    costPerUnit: COST_PER_UNIT,
    history: history.map((h) => ({ ...h })),
  };
}

// One playing of the sequence: botInSeatA / botInSeatB are bid functions (see
// reference-bots.js for the interface). tieSeat ('A' or 'B') wins equal bids.
export function playSequence(orders, botInSeatA, botInSeatB, tieSeat, seed) {
  const seats = {
    A: { bid: botInSeatA, capacity: START_CAPACITY, score: 0 },
    B: { bid: botInSeatB, capacity: START_CAPACITY, score: 0 },
  };
  const log = [];
  for (const order of orders) {
    const bids = {};
    for (const seat of ['A', 'B']) {
      const s = seats[seat];
      const raw = s.bid(
        visibleState(order, seat, s.capacity, s.score, ORDERS_PER_DUEL - order.index, log),
        seededRandom(seed * 1000 + order.index * 2 + (seat === 'A' ? 0 : 1)),
      );
      bids[seat] = raw === 'pass' || raw == null ? null : raw;
    }
    const validA = bidIsValid(bids.A, order, seats.A.capacity);
    const validB = bidIsValid(bids.B, order, seats.B.capacity);
    let winner = null;
    let reason;
    if (validA && validB) {
      if (bids.A === bids.B) {
        winner = tieSeat;
        reason = `equal bids ${bids.A}: fixed seat priority gives it to seat ${tieSeat}`;
      } else {
        winner = bids.A < bids.B ? 'A' : 'B';
        reason = `lowest valid bid wins (${Math.min(bids.A, bids.B)} < ${Math.max(bids.A, bids.B)})`;
      }
    } else if (validA || validB) {
      winner = validA ? 'A' : 'B';
      const loser = winner === 'A' ? 'B' : 'A';
      reason =
        bids[loser] == null
          ? `seat ${loser} passed; seat ${winner}'s bid stands alone`
          : `seat ${loser}'s bid ${bids[loser]} is invalid (must be > cost ${COST_PER_UNIT * order.size}, <= ceiling ${order.ceiling}, capacity permitting)`;
    } else {
      reason = 'no valid bid: the order goes to nobody';
    }
    let earned = 0;
    if (winner) {
      earned = bids[winner] - COST_PER_UNIT * order.size;
      seats[winner].capacity -= order.size;
      seats[winner].score += earned;
    }
    log.push({
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bidA: bids.A,
      bidB: bids.B,
      validA,
      validB,
      winner,
      earned,
      reason,
      capacityA: seats.A.capacity,
      capacityB: seats.B.capacity,
      scoreA: seats.A.score,
      scoreB: seats.B.score,
    });
  }
  return { log, scoreA: seats.A.score, scoreB: seats.B.score };
}

// A full duel: same order sequence twice, seats swapped, tie priority follows the seat
// that held it in playing 1 swapped too, so each bot gets it once. Totals decide.
export function runDuel(botX, botY, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, botX.bid, botY.bid, 'A', seed);
  const second = playSequence(orders, botY.bid, botX.bid, 'B', seed);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const duel = {
    seed,
    botX: botX.id,
    botY: botY.id,
    orders,
    playing1: first,
    playing2: second,
    totalX,
    totalY,
    winner: totalX === totalY ? 'draw' : totalX > totalY ? botX.id : botY.id,
  };
  duel.logHash = duelLogHash(duel);
  return duel;
}

// Convenience for screens/tests: the flat 60-entry step list of a duel.
export function duelSteps(duel) {
  return [
    ...duel.playing1.log.map((entry) => ({ playing: 1, entry })),
    ...duel.playing2.log.map((entry) => ({ playing: 2, entry })),
  ];
}

// FNV-1a over the canonical log text: short, stable, shown on arena and replay screens.
export function duelLogHash(duel) {
  const parts = [`seed=${duel.seed}`, `${duel.botX} vs ${duel.botY}`];
  for (const playing of [duel.playing1, duel.playing2]) {
    for (const e of playing.log) {
      parts.push(
        [e.index, e.size, e.ceiling, e.bidA ?? 'pass', e.bidB ?? 'pass', e.winner ?? '-', e.scoreA, e.scoreB].join(':'),
      );
    }
  }
  parts.push(`totals=${duel.totalX}-${duel.totalY}`);
  let hash = 0x811c9dc5;
  const text = parts.join('|');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
