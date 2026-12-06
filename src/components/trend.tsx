
import { dayLabel, dollars, interval, milliseconds, number, percent } from "../lib/format";
import { errorRate } from "../lib/review";
import { datesIn, rowsIn } from "../lib/usage";
import type { DateRange, Service, UsageRow } from "../lib/usage";

const plotWidth = 800;
const plotHeight = 200;

function MeasurementCell({ value, format }: { value: number | null; format: (value: number) => string }) {
  return (
    <td>
      {value === null ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : format(value)}
    </td>
  );
}

export function Trend({ rows, range, week, service }: {
  rows: UsageRow[];
  range: DateRange;
  week: DateRange;
  service: Service;
}) {
  const observations = new Map(rowsIn(rows, range, service).map((row) => [row.date, row]));
  const days = datesIn(range).map((date) => {
    const row = observations.get(date);
    return { date, row, rate: row ? errorRate([row]) : null };
  });
  const hasRates = days.some(({ rate }) => rate !== null);
  const maximum = Math.max(0, ...days.map((day) => day.rate ?? 0));
  const step = maximum <= 1 ? 0.25 : maximum <= 2 ? 0.5 : 1;
  const top = Math.ceil(Math.max(step * 4, maximum) / (step * 4)) * step * 4;
  const tickValues = [top, top * 0.75, top * 0.5, top * 0.25, 0];
  const weekIndex = days.findIndex((day) => day.date === week.from);
  const weekStartX = weekIndex * plotWidth / days.length;
  const labelIndexes = [...new Set([0, Math.floor(days.length / 2), days.length - 1])];
  // Center tick labels, data points and gaps on the same day scale.
  const dayPosition = (index: number) => (index + 0.5) / days.length;
  const point = (index: number, rate: number) =>
    [dayPosition(index) * plotWidth, plotHeight * (1 - rate / top)] as const;
  const path = days.map((day, index) => {
    if (day.rate === null) return "";
    const [x, y] = point(index, day.rate);
    return (index === 0 || days[index - 1].rate === null ? "M" : "L") + x + " " + y;
  }).join(" ");

  return (
    <div>
      {hasRates ? <>
        <div className="chart-label">
          <span>Error rate (%)</span>
          <span className="chart-key"><span aria-hidden="true" />Latest window · {interval(week)}</span>
        </div>
        <div className="chart-body">
          <div className="chart-ticks" aria-hidden="true">
            {tickValues.map((tick) => <span key={tick}>{tick.toLocaleString("en-US", { maximumFractionDigits: 2 })}%</span>)}
          </div>
          <svg className="plot" viewBox={"0 0 " + plotWidth + " " + plotHeight} preserveAspectRatio="none" aria-hidden="true">
            <rect x={weekStartX} y="0" width={plotWidth - weekStartX} height={plotHeight} className="plot-window" />
            {tickValues.map((_, index) => {
              const y = index * plotHeight / (tickValues.length - 1);
              return <line key={y} x1="0" x2={plotWidth} y1={y} y2={y} className="plot-grid" />;
            })}
            {weekIndex > 0 && <line x1={weekStartX} x2={weekStartX} y1="0" y2={plotHeight} className="plot-window-edge" />}
            {days.map((day, index) => {
              if (day.rate !== null) return null;
              const x = dayPosition(index) * plotWidth;
              return <line key={day.date} x1={x} x2={x} y1="0" y2={plotHeight} className="plot-gap" />;
            })}
            <g className="plot-series" key={service + range.from + range.to}>
              <path className="plot-line" d={path} />
              {days.map((day, index) => {
                if (day.rate === null) return null;
                const [x, y] = point(index, day.rate);
                return <circle key={day.date} cx={x} cy={y} r={days.length <= 7 ? 3.5 : 2.5} className="plot-point" />;
              })}
            </g>
          </svg>
          <div className="chart-dates" aria-hidden="true">
            {labelIndexes.map((index) => {
              const { date } = days[index];
              return <time key={date} dateTime={date} style={{ left: 100 * dayPosition(index) + "%" }}>{dayLabel(date)}</time>;
            })}
          </div>
        </div>
      </> : <p className="chart-empty">Error rate is unavailable in this date range.</p>}
      <details className="daily-details">
        <summary>View daily values for {service}</summary>
        <div className="table-scroll" role="region" aria-label="Daily usage values" tabIndex={0}>
          <table className="data-table daily-table">
            <caption className="sr-only">Daily usage for {service}</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Requests</th><th scope="col">Errors</th><th scope="col">Error rate</th><th scope="col">Daily p95</th><th scope="col">Spend</th></tr></thead>
            <tbody>
              {days.map(({ date, row, rate }) => (
                <tr key={date}>
                  <th scope="row"><time dateTime={date}>{dayLabel(date)}</time></th>
                  {row ? <>
                    <td>{number(row.requests)}</td>
                    <td>{number(row.errors)}</td>
                    <MeasurementCell value={rate} format={percent} />
                    <MeasurementCell value={row.p95Ms} format={milliseconds} />
                    <MeasurementCell value={row.costUsd} format={dollars} />
                  </>
                    : <td colSpan={5}>No observation</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
