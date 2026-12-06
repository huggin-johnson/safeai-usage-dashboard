
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { changeLabel, dayLabel, dollars, interval, milliseconds, percent, tone } from "../lib/format";
import type { MetricUnit } from "../lib/format";
import { getReview } from "../lib/review";
import { datesIn, isDate, isService, rowsIn } from "../lib/usage";
import type { Issue, Service, Snapshot } from "../lib/usage";
import { Trend } from "./trend";

const issueLabels: Record<Issue["kind"], string> = {
  duplicate: "Duplicate observation removed",
  conflict: "Conflicting observations excluded",
  "invalid-row": "Unrecognized or invalid observation excluded",
  "missing-latency": "Daily p95 unavailable",
  "unusable-cost": "Cost excluded from spend and unit cost",
  "missing-day": "No service observation",
};

function Delta({ value, unit }: { value: number | null; unit: MetricUnit }) {
  return value === null
    ? <span className="muted">—<span className="sr-only"> Comparison unavailable</span></span>
    : <span className={"delta " + tone(value)}>{changeLabel(value, unit)}</span>;
}

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg className="icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    {diagonal
      ? <path d="M5 15 15 5M7 5h8v8" />
      : <path d="M4 10h11m-4-4 4 4-4 4" />}
  </svg>;
}

export function Dashboard({ snapshot }: { snapshot: Snapshot }) {
  const [range, setRange] = useState(snapshot.bounds);
  const [service, setService] = useState<Service | "all">("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState(snapshot.bounds);
  const [dateError, setDateError] = useState("");
  const review = getReview(snapshot, range, service);
  const candidates = review.byService.filter((item) => item.name.includes(search.toLowerCase().trim()));
  const finding = review.investigation;
  const mostErrors = [...review.byService].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1))[0];
  const active = finding ?? mostErrors;
  const activeDays = rowsIn(snapshot.rows, range, active.name).length;
  const totalDays = datesIn(range).length;
  const weekDays = datesIn(review.current).length;
  const comparison = review.canCompare ? "vs " + interval(review.previous) : "Earlier week unavailable";
  const dirty = draft.from !== range.from || draft.to !== range.to;

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDate(draft.from) || !isDate(draft.to) || draft.from > draft.to
      || draft.from < snapshot.bounds.from || draft.to > snapshot.bounds.to) {
      setDateError("Enter a start and end date within " + interval(snapshot.bounds) + ". The start must be on or before the end.");
      return;
    }
    setRange(draft);
    setDateError("");
  }

  function resetRange() {
    setDraft(snapshot.bounds);
    setRange(snapshot.bounds);
    setDateError("");
    document.getElementById("date-from")?.focus();
  }

  function focusService(next: Service) {
    setService(next);
    setSearch("");
    document.getElementById("service-filter")?.focus();
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to dashboard</a>
      <header className="topbar">
        <div className="frame topbar-inner">
          <div className="wordmark"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Operations review</div>
          <a className="api-link" href="/api/usage">Usage API <Arrow /></a>
        </div>
      </header>

      <main className="frame dashboard" id="main" tabIndex={-1}>
        <div className="page-heading">
          <div><h1>Service usage</h1><p>Decide what to investigate across eight services.</p></div>
          <div className="snapshot-date"><span>Dataset snapshot</span><strong>{interval(snapshot.bounds)}, {snapshot.bounds.to.slice(0, 4)}</strong></div>
        </div>

        <section className="filters" aria-label="Dashboard filters">
          <label className="field service-field" htmlFor="service-filter">
            <span>Service</span>
            <select id="service-filter" value={service} onChange={(event) => {
              const selected = event.target.value;
              setService(isService(selected) ? selected : "all");
              setSearch("");
            }}>
              <option value="all">All services</option>
              {snapshot.services.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <form className="range-form" onSubmit={applyRange} noValidate>
            <label className="field" htmlFor="date-from"><span>From</span>
              <input id="date-from" type="date" min={snapshot.bounds.from} max={snapshot.bounds.to} value={draft.from}
                onChange={(event) => { setDraft({ ...draft, from: event.target.value }); setDateError(""); }}
                aria-invalid={!!dateError} aria-describedby={dateError ? "date-error" : undefined} />
            </label>
            <label className="field" htmlFor="date-to"><span>To</span>
              <input id="date-to" type="date" min={snapshot.bounds.from} max={snapshot.bounds.to} value={draft.to}
                onChange={(event) => { setDraft({ ...draft, to: event.target.value }); setDateError(""); }}
                aria-invalid={!!dateError} aria-describedby={dateError ? "date-error" : undefined} />
            </label>
            <button className="button button-outline apply-button" type="submit">Apply</button>
            {(range.from !== snapshot.bounds.from || range.to !== snapshot.bounds.to || dirty) && (
              <button className="button button-text" type="button" onClick={resetRange}>Reset dates</button>
            )}
            {dateError && <p className="form-error" id="date-error" role="alert">{dateError}</p>}
          </form>
        </section>
        <p className="sr-only" role="status">{service === "all" ? "All services" : service}, {interval(range)}.</p>

        {finding ? (
          <section className="investigation" aria-labelledby="investigation-title">
            <div className="signal-icon" aria-hidden="true"><Arrow diagonal /></div>
            <div className="finding-copy">
              <h2 id="investigation-title">Investigate {finding.name}</h2>
              <p>Error rate rose from <strong>{percent(finding.previousMatchedRate)}</strong> to <strong>{percent(finding.currentMatchedRate)}</strong> on matched days. <span className="finding-delta">{changeLabel(finding.change ?? 0, "pp")}</span></p>
            </div>
            {service === "all" && <button type="button" className="button button-investigate" onClick={() => focusService(finding.name)}>Focus {finding.name} <Arrow /></button>}
          </section>
        ) : (
          <div className="no-investigation">
            {review.canCompare ? "No service crossed the 0.25 pp error-rate threshold on comparable days."
              : "Select at least 14 days to compare two seven-day periods."}
          </div>
        )}

        <section className="signals" aria-labelledby="signals-title">
          <div className="section-line"><h2 id="signals-title">{service === "all" ? "Fleet signals" : service + " signals"}</h2>
            <p>{interval(review.current)} <span aria-hidden="true">·</span> {weekDays} {weekDays === 1 ? "day" : "days"}</p></div>
          <dl className="signal-strip">
            <div><dt>Request error rate</dt><dd className="measure">{percent(review.currentRate)}</dd>
              <dd className="signal-change"><Delta value={review.rateChange} unit="pp" /> <span>{review.rateChange !== null ? "Matched days · " : ""}{comparison}</span></dd></div>
            <div><dt>{service === "all" ? "Highest typical daily p95" : "Typical daily p95"}</dt><dd className="measure">{milliseconds(review.latencyLeader?.latency ?? null)}</dd>
              <dd className="signal-change">{service === "all" && review.latencyLeader && <span className="metric-service">{review.latencyLeader.name}</span>}
                <Delta value={review.latencyChange} unit="ms" /> <span>{comparison}</span></dd></div>
            <div><dt>Cost per 1,000 requests</dt><dd className="measure">{dollars(review.currentCost)}</dd>
              <dd className="signal-change"><Delta value={review.costChange} unit="usd" /> <span>{review.costChange !== null ? "Matched days · " : ""}{comparison}</span></dd></div>
          </dl>
        </section>

        <section className="trend-section" aria-labelledby="trend-title">
          <div className="trend-main">
            <div className="section-line trend-heading"><h2 id="trend-title">{active.name} error rate</h2><p>{interval(range)}</p></div>
            <Trend rows={snapshot.rows} range={range} week={review.current} service={active.name} />
          </div>
          <aside className="trend-summary" aria-label="Chart summary">
            <h3>{active.name}</h3>
            <p className="region">{active.region}</p>
            <dl>
              <div><dt>{interval(review.current)}</dt><dd>{percent(active.rate)}</dd></div>
              <div><dt>Matched-week change</dt><dd><Delta value={active.change} unit="pp" /></dd></div>
              <div className="coverage-line"><dt>Observed days</dt><dd>{activeDays} / {totalDays}</dd></div>
            </dl>
          </aside>
        </section>

        <section className="service-section" aria-labelledby="services-title">
          <div className="section-line service-heading">
            <div><h2 id="services-title">Service comparison</h2><p>{interval(review.current)} <span aria-hidden="true">·</span> {comparison}</p></div>
            <label className="field search-field" htmlFor="search-services"><span>Search services</span>
              <input id="search-services" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="e.g. search" /></label>
          </div>
          <p className="sr-only" role="status">{candidates.length} {candidates.length === 1 ? "service" : "services"} shown.</p>
          {candidates.length ? (
            <div className="table-scroll" role="region" aria-label="Service comparison table" tabIndex={0}>
              <table className="data-table service-table">
                <caption className="sr-only">Service comparison for {interval(review.current)}</caption>
                <thead><tr><th scope="col">Service</th><th scope="col">Error rate</th><th scope="col">Change (pp)</th><th scope="col">Typical daily p95</th><th scope="col">Cost per 1,000 requests</th><th scope="col">Days</th></tr></thead>
                <tbody>{candidates.map((item) => (
                  <tr key={item.name} className={item.name === finding?.name ? "flagged" : undefined}>
                    <th scope="row"><button type="button" className="service-button" onClick={() => focusService(item.name)} aria-label={"Focus " + item.name}>{item.name}</button>
                      <span className="table-region">{item.region}</span></th>
                    <td>{percent(item.rate)}</td><td><Delta value={item.change} unit="pp" /></td>
                    <td>{milliseconds(item.latency)}</td><td>{dollars(item.cost)}</td><td>{item.coverage} / {weekDays}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="empty"><p>No services match your search.</p><button type="button" className="button button-outline" onClick={() => { setSearch(""); document.getElementById("search-services")?.focus(); }}>Clear search</button></div>}
        </section>

        <details className="data-notes">
          <summary>Data coverage and methods <span>{review.observed}/{review.expected} observations in the latest window</span></summary>
          <div className="notes-content">
            <p>Error rate is weighted by request volume. Typical daily p95 is the median of reported daily values for a service. Unit cost uses observations with both cost and traffic. Error-rate and unit-cost changes compare matching service-days with usable measurements.</p>
            <ul>{snapshot.issues.map((issue, index) => <li key={index}>
              {issue.date && dayLabel(issue.date)} · {issue.service ?? "Unknown service"} · {issueLabels[issue.kind]}
            </li>)}</ul>
          </div>
        </details>
      </main>
    </>
  );
}
