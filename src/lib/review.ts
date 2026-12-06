
import { datesIn, rowsIn, shiftDate } from "./usage.ts";
import type { DateRange, Service, Snapshot, UsageRow } from "./usage.ts";

export const investigationThreshold = 0.25;

export function errorRate(rows: UsageRow[]) {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  return requests ? 100 * errors / requests : null;
}

export function medianLatency(rows: UsageRow[]) {
  const values = rows.flatMap((row) => row.p95Ms === null ? [] : [row.p95Ms]).sort((a, b) => a - b);
  if (!values.length) return null;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

export function unitCost(rows: UsageRow[]) {
  let cents = 0;
  let requests = 0;
  for (const row of rows) {
    if (row.costUsd === null) continue;
    cents += Math.round(row.costUsd * 100);
    requests += row.requests;
  }
  return requests ? 10 * cents / requests : null;
}

const difference = (current: number | null, previous: number | null) =>
  current === null || previous === null ? null : current - previous;

function enoughDays(rows: UsageRow[], usable: (row: UsageRow) => boolean) {
  return new Set(rows.filter(usable).map((row) => row.date)).size >= 5;
}

export function getReview(snapshot: Snapshot, range: DateRange, service: Service | "all") {
  const weekStart = shiftDate(range.to, -6);
  const current = { from: weekStart < range.from ? range.from : weekStart, to: range.to };
  const previous = { from: shiftDate(range.to, -13), to: shiftDate(range.to, -7) };
  const canCompare = previous.from >= range.from;
  const selected = service === "all" ? snapshot.services : [service];
  const currentRows = rowsIn(snapshot.rows, current, service);
  const previousRows = canCompare ? rowsIn(snapshot.rows, previous, service) : [];

  const byService = selected.map((name) => {
    const latest = currentRows.filter((row) => row.service === name);
    const prior = previousRows.filter((row) => row.service === name);
    // Pair the same weekday so a missing observation cannot skew one window alone.
    const comparableDays = latest.filter((row) => row.requests > 0
      && prior.some((before) => before.date === shiftDate(row.date, -7) && before.requests > 0));
    const matchedPrior = prior.filter((row) => comparableDays.some((after) => after.date === shiftDate(row.date, 7)));
    const currentMatchedRate = errorRate(comparableDays);
    const previousMatchedRate = errorRate(matchedPrior);
    return {
      name,
      region: latest[0]?.region ?? snapshot.rows.find((row) => row.service === name)?.region ?? "—",
      rate: errorRate(latest),
      latency: medianLatency(latest),
      previousLatency: enoughDays(latest, (row) => row.p95Ms !== null)
        && enoughDays(prior, (row) => row.p95Ms !== null) ? medianLatency(prior) : null,
      cost: unitCost(latest),
      coverage: latest.length,
      currentMatchedRate,
      previousMatchedRate,
      change: comparableDays.length >= 5 ? difference(currentMatchedRate, previousMatchedRate) : null,
    };
  });

  byService.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity)
    || (b.rate ?? -Infinity) - (a.rate ?? -Infinity) || a.name.localeCompare(b.name));

  const candidate = byService[0];
  const investigation = candidate && candidate.change !== null && candidate.change >= investigationThreshold
    ? candidate : null;
  const latencyLeader = byService.reduce<(typeof byService)[number] | null>((leader, item) =>
    item.latency !== null && (leader?.latency == null || item.latency > leader.latency) ? item : leader, null);
  const currentRate = errorRate(currentRows);
  const currentCost = unitCost(currentRows);
  const countable = (row: UsageRow) => row.requests > 0;
  const priced = (row: UsageRow) => row.costUsd !== null && row.requests > 0;
  const beforeRate = enoughDays(currentRows, countable) && enoughDays(previousRows, countable)
    ? errorRate(previousRows) : null;
  const beforeCost = enoughDays(currentRows, priced) && enoughDays(previousRows, priced)
    ? unitCost(previousRows) : null;

  return {
    current,
    previous,
    canCompare,
    byService,
    investigation,
    currentRate,
    rateChange: service === "all" ? difference(currentRate, beforeRate) : byService[0].change,
    latencyLeader,
    latencyChange: difference(latencyLeader?.latency ?? null, latencyLeader?.previousLatency ?? null),
    currentCost,
    costChange: difference(currentCost, beforeCost),
    observed: currentRows.length,
    expected: datesIn(current).length * selected.length,
  };
}
