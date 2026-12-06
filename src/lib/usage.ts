
export const services = [
  "auth-api", "ledger", "media-resize", "notifications",
  "payments-api", "reports", "search", "web-gateway",
] as const;

export type Service = (typeof services)[number];
export type DateRange = { from: string; to: string };
export type UsageRow = {
  date: string;
  service: Service;
  region: string;
  requests: number;
  errors: number;
  p95Ms: number | null;
  costUsd: number | null;
};
export type Issue = {
  kind: "duplicate" | "conflict" | "invalid-row" | "missing-latency" | "unusable-cost" | "missing-day";
  date: string | null;
  service: string | null;
};
export type Snapshot = {
  bounds: DateRange;
  services: readonly Service[];
  inputCount: number;
  rows: UsageRow[];
  issues: Issue[];
};

export function isService(value: unknown): value is Service {
  return typeof value === "string" && (services as readonly string[]).includes(value);
}

export function isDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

export function shiftDate(date: string, days: number): string {
  const utc = new Date(date);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function datesIn(range: DateRange): string[] {
  const days: string[] = [];
  for (let day = range.from; day <= range.to; day = shiftDate(day, 1)) days.push(day);
  return days;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isMeasurement(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function normalizeUsage(input: unknown): Snapshot {
  if (!Array.isArray(input)) throw new Error("Usage snapshot must contain an array.");
  const issues: Issue[] = [];
  const candidates = new Map<string, UsageRow>();
  const conflicts = new Set<string>();
  const dates = new Set<string>();

  for (const item of input) {
    const raw = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const date = isDate(raw.date) ? raw.date : null;
    const service = typeof raw.service === "string" ? raw.service : null;
    if (date) dates.add(date);

    if (!date || !isService(service) || typeof raw.region !== "string" || !raw.region.trim()
      || !isCount(raw.requests) || !isCount(raw.errors) || raw.errors > raw.requests) {
      issues.push({ kind: "invalid-row", date, service });
      continue;
    }

    const row: UsageRow = {
      date, service, region: raw.region, requests: raw.requests, errors: raw.errors,
      p95Ms: isMeasurement(raw.p95_ms) ? raw.p95_ms : null,
      costUsd: isMeasurement(raw.cost_usd) ? raw.cost_usd : null,
    };
    const key = date + "/" + service;
    const prior = candidates.get(key);
    if (conflicts.has(key)) continue;
    if (prior) {
      // Conflicting reports cannot be resolved from a daily snapshot.
      if (JSON.stringify(prior) === JSON.stringify(row)) {
        issues.push({ kind: "duplicate", date, service });
      } else {
        candidates.delete(key);
        conflicts.add(key);
        issues.push({ kind: "conflict", date, service });
      }
      continue;
    }
    candidates.set(key, row);
  }

  const orderedDates = [...dates].sort();
  const from = orderedDates[0];
  const to = orderedDates.at(-1);
  if (!from || !to) throw new Error("Usage snapshot has no valid dates.");
  const bounds = { from, to };
  const rows: UsageRow[] = [];

  for (const date of datesIn(bounds)) {
    for (const service of services) {
      const row = candidates.get(date + "/" + service);
      if (!row) {
        issues.push({ kind: "missing-day", date, service });
        continue;
      }
      if (row.p95Ms === null) issues.push({ kind: "missing-latency", date, service });
      if (row.costUsd === null) issues.push({ kind: "unusable-cost", date, service });
      rows.push(row);
    }
  }
  return { bounds, services, inputCount: input.length, rows, issues };
}

export function rowsIn(rows: UsageRow[], range: DateRange, service: Service | "all" = "all") {
  return rows.filter((row) => row.date >= range.from && row.date <= range.to
    && (service === "all" || row.service === service));
}
