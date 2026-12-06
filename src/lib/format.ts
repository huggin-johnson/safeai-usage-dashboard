
import type { DateRange } from "./usage";

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("en-US");
const dollarFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const dayLabel = (date: string) => dayFormat.format(new Date(date));
export const interval = (range: DateRange) =>
  range.from === range.to ? dayLabel(range.from) : dayLabel(range.from) + " – " + dayLabel(range.to);
export const number = (value: number) => numberFormat.format(value);
export const percent = (value: number | null) => value === null ? "—" : value.toFixed(2) + "%";
export const milliseconds = (value: number | null) => value === null ? "—" : number(value) + " ms";
export const dollars = (value: number | null) => value === null ? "—" : dollarFormat.format(value);

export type MetricUnit = "pp" | "ms" | "usd";

export function changeLabel(value: number, unit: MetricUnit) {
  const absolute = Math.abs(value);
  const formatted = unit === "ms" ? milliseconds(absolute)
    : unit === "usd" ? dollars(absolute) : absolute.toFixed(2) + " pp";
  return absolute < 0.005 ? formatted : (value > 0 ? "+" : "−") + formatted;
}

export function tone(value: number | null) {
  return value === null || Math.abs(value) < 0.005 ? "" : value > 0 ? "worse" : "better";
}
