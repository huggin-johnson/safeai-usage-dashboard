
import { datesIn, rowsIn, shiftDate } from "./usage.ts";
import type { DateRange, Service, Snapshot, UsageRow } from "./usage.ts";

export const investigationThreshold = 0.25;
const minimumComparisonDays = 5;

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

function enoughDays(rows: UsageRow[]) {
  return new Set(rows.map((row) => row.date)).size >= minimumComparisonDays;
}

type UsagePair = { current: UsageRow; previous: UsageRow };

function pairedDelta(pairs: UsagePair[], metric: (rows: UsageRow[]) => number | null) {
  const current = pairs.map((pair) => pair.current);
  return enoughDays(current) ? difference(metric(current), metric(pairs.map((pair) => pair.previous))) : null;
}

export function getReview(snapshot: Snapshot, range: DateRange, service: Service | "all") {
  const weekStart = shiftDate(range.to, -6);
  const current = { from: weekStart < range.from ? range.from : weekStart, to: range.to };
  const previous = { from: shiftDate(range.to, -13), to: shiftDate(range.to, -7) };
  const canCompare = previous.from >= range.from;
  const selected = service === "all" ? snapshot.services : [service];
  const currentRows = rowsIn(snapshot.rows, current, service);
  const previousRows = canCompare ? rowsIn(snapshot.rows, previous, service) : [];

  // Match service and weekday so missing telemetry cannot change the service mix on just one side.
  const previousByServiceDay = new Map(previousRows.map((row) => [row.service + "/" + row.date, row]));
  const matchedTraffic = currentRows.flatMap<UsagePair>((row) => {
    const prior = previousByServiceDay.get(row.service + "/" + shiftDate(row.date, -7));
    return prior && row.requests > 0 && prior.requests > 0 ? [{ current: row, previous: prior }] : [];
  });
  const matchedCosts = matchedTraffic.filter((pair) => pair.current.costUsd !== null && pair.previous.costUsd !== null);

  const byService = selected.map((name) => {
    const latest = currentRows.filter((row) => row.service === name);
    const prior = previousRows.filter((row) => row.service === name);
    const comparableDays = matchedTraffic.filter((pair) => pair.current.service === name);
    const currentMatchedRate = errorRate(comparableDays.map((pair) => pair.current));
    const previousMatchedRate = errorRate(comparableDays.map((pair) => pair.previous));
    return {
      name,
      region: latest[0]?.region ?? snapshot.rows.find((row) => row.service === name)?.region ?? "—",
      rate: errorRate(latest),
      latency: medianLatency(latest),
      previousLatency: enoughDays(latest.filter((row) => row.p95Ms !== null))
        && enoughDays(prior.filter((row) => row.p95Ms !== null)) ? medianLatency(prior) : null,
      cost: unitCost(latest),
      coverage: latest.length,
      currentMatchedRate,
      previousMatchedRate,
      change: comparableDays.length >= minimumComparisonDays ? difference(currentMatchedRate, previousMatchedRate) : null,
    };
  });

  byService.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity)
    || (b.rate ?? -Infinity) - (a.rate ?? -Infinity) || a.name.localeCompare(b.name));

  const candidate = byService[0];
  const investigation = candidate && candidate.change !== null && candidate.change >= investigationThreshold
    ? candidate : null;
  const latencyLeader = byService.reduce<(typeof byService)[number] | null>((leader, item) =>
    item.latency !== null && (leader?.latency == null || item.latency > leader.latency) ? item : leader, null);

  return {
    current,
    previous,
    canCompare,
    byService,
    investigation,
    currentRate: errorRate(currentRows),
    rateChange: service === "all" ? pairedDelta(matchedTraffic, errorRate) : byService[0].change,
    latencyLeader,
    latencyChange: difference(latencyLeader?.latency ?? null, latencyLeader?.previousLatency ?? null),
    currentCost: unitCost(currentRows),
    costChange: pairedDelta(matchedCosts, unitCost),
    observed: currentRows.length,
    expected: datesIn(current).length * selected.length,
  };
}
