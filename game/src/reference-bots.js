// The bot interface and the built-in reference bots.
//
// A bot is a plain JavaScript function: bid(visibleState, random) -> integer bid | 'pass'.
// visibleState = { order: {index, size, ceiling}, seat: 'A'|'B', capacityLeft, score,
//                  ordersLeft, costPerUnit, history: [past log entries of this playing] }
// random is a seeded () => [0,1) stream, identical on every replay of the same seed.
// A bid counts only if cost < bid <= ceiling and capacityLeft covers the order size;
// anything else (or 'pass') simply cannot win that order. Bots must be deterministic:
// same visible state and same random stream, same bid. To add a bot, write such a
// function and append { id, name, version, blurb, bid } to REFERENCE_BOTS below.

function clampBid(want, state) {
  const { order, capacityLeft, costPerUnit } = state;
  if (capacityLeft < order.size) return 'pass';
  const floor = costPerUnit * order.size + 1;
  if (floor > order.ceiling) return 'pass';
  return Math.max(floor, Math.min(order.ceiling, Math.round(want)));
}

// Sprint v1.1 (tuned 2026-12-23): still the volume bot, but cost+1 earned exactly
// 1 point per won order while burning scarce capacity (league average ~18, last
// place, 0 wins). It now asks 40% of the available margin (28% on rich orders,
// where shading wins more often), and passes on orders whose margin per capacity
// unit is under 2.2 while capacity is still needed for later orders. Tuned on a
// 60-seed round-robin sweep: average score ~87, up from ~18, still bidding below
// Balanced so the arena keeps a distinct low-price strategy.
export function sprintBid(state) {
  const { order, capacityLeft, ordersLeft, costPerUnit } = state;
  const cost = costPerUnit * order.size;
  const marginPerUnit = (order.ceiling - cost) / order.size;
  const capacityPerOrderLeft = capacityLeft / Math.max(1, ordersLeft + 1);
  if (marginPerUnit < 2.2 && capacityPerOrderLeft < 2.2) return 'pass';
  const share = marginPerUnit >= 3 ? 0.28 : 0.4;
  return clampBid(cost + (order.ceiling - cost) * share, state);
}

// Marge: bids for margin, asking most of the ceiling and skipping thin orders.
export function margeBid(state) {
  const { order, costPerUnit } = state;
  const marginAtCeiling = order.ceiling - costPerUnit * order.size;
  if (marginAtCeiling < 6) return 'pass';
  return clampBid(order.ceiling - 1, state);
}

// Taktik: adapts to remaining capacity and orders left; spends capacity where the
// margin per unit is best and shades bids down as capacity gets scarce.
export function taktikBid(state) {
  const { order, capacityLeft, ordersLeft, costPerUnit } = state;
  const cost = costPerUnit * order.size;
  const marginPerUnit = (order.ceiling - cost) / order.size;
  const capacityPerOrderLeft = capacityLeft / Math.max(1, ordersLeft + 1);
  if (marginPerUnit < 1.2 && capacityPerOrderLeft < 1.6) return 'pass';
  const scarcity = capacityLeft <= 6 ? 0.35 : capacityLeft <= 12 ? 0.55 : 0.75;
  const share = marginPerUnit >= 3 ? scarcity : Math.min(0.9, scarcity + 0.25);
  return clampBid(cost + (order.ceiling - cost) * share, state);
}

// Zufall-fix: seeded pseudo-random bids between cost+1 and the ceiling.
export function zufallFixBid(state, random) {
  const { order, costPerUnit } = state;
  const floor = costPerUnit * order.size + 1;
  if (floor > order.ceiling || state.capacityLeft < order.size) return 'pass';
  if (random() < 0.12) return 'pass';
  return floor + Math.floor(random() * (order.ceiling - floor + 1));
}

// Balanced: middle-of-the-road margin target, the version-comparison baseline.
export function balancedBid(state) {
  const { order, costPerUnit } = state;
  const cost = costPerUnit * order.size;
  return clampBid(cost + (order.ceiling - cost) * 0.55, state);
}

// Balanced v2: same bot after tuning — shades harder on small orders, protects
// capacity late, so version comparison shows real changed orders.
export function balancedV2Bid(state) {
  const { order, capacityLeft, ordersLeft, costPerUnit } = state;
  const cost = costPerUnit * order.size;
  if (ordersLeft < 6 && capacityLeft < order.size * 2 && order.ceiling - cost < 8) return 'pass';
  const share = order.size <= 2 ? 0.38 : 0.62;
  return clampBid(cost + (order.ceiling - cost) * share, state);
}

export const REFERENCE_BOTS = [
  { id: 'sprint', name: 'Sprint', version: '1.1', blurb: 'Low-price volume bot: 40% margin share, skips thin orders.', bid: sprintBid },
  { id: 'marge', name: 'Marge', version: '1.0', blurb: 'Bids near the ceiling, skips thin orders.', bid: margeBid },
  { id: 'taktik', name: 'Taktik', version: '1.0', blurb: 'Adapts to capacity and orders left.', bid: taktikBid },
  { id: 'zufall-fix', name: 'Zufall-fix', version: '1.0', blurb: 'Seeded pseudo-random bids.', bid: zufallFixBid },
  { id: 'balanced', name: 'Balanced', version: '1.0', blurb: 'Mid-margin baseline bot.', bid: balancedBid },
  { id: 'balanced-v2', name: 'Balanced', version: '2.0', blurb: 'Tuned: shades small orders, guards capacity.', bid: balancedV2Bid },
];

// Human-readable label used across screens: "Taktik v1.0".
export function botLabel(bot) {
  return `${bot.name} v${bot.version}`;
}

export function botById(id) {
  return REFERENCE_BOTS.find((b) => b.id === id) ?? REFERENCE_BOTS[0];
}
