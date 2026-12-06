
import { dayLabel, dollars, interval, milliseconds, number, percent } from "../lib/format";
import { errorRate } from "../lib/review";
import { datesIn, rowsIn } from "../lib/usage";
import type { DateRange, Service, UsageRow } from "../lib/usage";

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
  const columnWidth = 100 / days.length;
  const maximum = Math.max(0, ...days.map((day) => day.rate ?? 0));
  const step = maximum <= 1 ? 0.25 : maximum <= 2 ? 0.5 : 1;
  const top = Math.ceil(Math.max(step * 4, maximum) / (step * 4)) * step * 4;
  const tickValues = [top, top * 0.75, top * 0.5, top * 0.25, 0];
  const weekIndex = days.findIndex((day) => day.date === week.from);
  const labels = days.filter((_, index) => days.length <= 5 || index === 0 || index === days.length - 1
    || index === Math.floor(days.length / 2));
  const point = (index: number, rate: number) =>
    [(index + 0.5) * columnWidth * 8, 200 - 200 * rate / top] as const;
  const path = days.map((day, index) => {
    if (day.rate === null) return "";
    const [x, y] = point(index, day.rate);
    return (index === 0 || days[index - 1].rate === null ? "M" : "L") + x + " " + y;
  }).join(" ");

  return (
    <div>
      <div className="chart-label">
        <span>Error rate (%)</span>
        <span className="chart-key"><span aria-hidden="true" />Latest window · {interval(week)}</span>
      </div>
      <div className="chart-body">
        <div className="chart-ticks" aria-hidden="true">
          {tickValues.map((tick) => <span key={tick}>{tick.toLocaleString("en-US", { maximumFractionDigits: 2 })}%</span>)}
        </div>
        <svg className="plot" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
          <rect x={weekIndex * columnWidth * 8} y="0" width={(days.length - weekIndex) * columnWidth * 8} height="200" className="plot-window" />
          {[0, 50, 100, 150, 200].map((y) => <line key={y} x1="0" x2="800" y1={y} y2={y} className="plot-grid" />)}
          {days.map((day, index) => day.rate === null && (
            <line key={day.date} x1={(index + 0.5) * columnWidth * 8} x2={(index + 0.5) * columnWidth * 8} y1="0" y2="200" className="plot-gap" />
          ))}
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
          {labels.map(({ date }) => <time key={date} dateTime={date}>{dayLabel(date)}</time>)}
        </div>
      </div>
      <details className="daily-details">
        <summary>View daily values for {service}</summary>
        <div className="table-scroll" role="region" aria-label="Daily usage values" tabIndex={0}>
          <table className="data-table daily-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Requests</th><th scope="col">Errors</th><th scope="col">Error rate</th><th scope="col">Daily p95</th><th scope="col">Spend</th></tr></thead>
            <tbody>
              {days.map(({ date, row, rate }) => (
                <tr key={date}>
                  <th scope="row"><time dateTime={date}>{dayLabel(date)}</time></th>
                  {row ? <><td>{number(row.requests)}</td><td>{number(row.errors)}</td><td>{percent(rate)}</td><td>{milliseconds(row.p95Ms)}</td><td>{dollars(row.costUsd)}</td></>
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
