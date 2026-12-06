
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getReview, medianLatency, unitCost } from "../src/lib/review.ts";
import { normalizeUsage, rowsIn } from "../src/lib/usage.ts";

const fixture = JSON.parse(readFileSync(new URL("../src/data/service-usage.json", import.meta.url), "utf8"));
const snapshot = normalizeUsage(fixture);

test("keeps reliable measurements and exposes the five source repairs and the missing day", () => {
  assert.equal(snapshot.inputCount, 241);
  assert.equal(snapshot.rows.length, 239);
  assert.equal(snapshot.services.length, 8);
  assert.deepEqual(snapshot.issues.map(({ kind, date, service }) => [kind, date, service]).sort(), [
    ["duplicate", "2026-10-12", "payments-api"],
    ["invalid-row", "2026-10-19", "Payments-API"],
    ["missing-day", "2026-10-19", "web-gateway"],
    ["missing-latency", "2026-10-05", "media-resize"],
    ["missing-latency", "2026-10-15", "auth-api"],
    ["unusable-cost", "2026-10-09", "search"],
  ]);

  const media = rowsIn(snapshot.rows, { from: "2026-10-05", to: "2026-10-05" }, "media-resize");
  assert.equal(media[0].requests, 56_975);
  assert.equal(medianLatency(media), null);

  const search = rowsIn(snapshot.rows, { from: "2026-10-08", to: "2026-10-09" }, "search");
  assert.equal(search[1].costUsd, null);
  assert.equal(unitCost(search), unitCost(search.slice(0, 1)));
});

test("uses consistent matched-week comparisons and withholds short-range deltas", () => {
  const review = getReview(snapshot, snapshot.bounds, "all");
  assert.equal(review.investigation?.name, "search");
  assert.equal(review.investigation?.currentMatchedRate?.toFixed(2), "2.70");
  assert.equal(review.investigation?.previousMatchedRate?.toFixed(2), "0.84");
  assert.equal(review.investigation?.change?.toFixed(2), "1.85");
  assert.equal(review.latencyLeader?.name, "search");

  const gateway = getReview(snapshot, { from: "2026-10-01", to: "2026-10-27" }, "web-gateway");
  assert.equal(gateway.rateChange, gateway.byService[0].change);
  assert.equal(gateway.rateChange?.toFixed(2), "0.01");

  const fleet = getReview(snapshot, { from: "2026-10-01", to: "2026-10-19" }, "all");
  assert.equal(fleet.observed, 55);
  assert.equal(fleet.currentRate?.toFixed(2), "0.30");
  assert.equal(fleet.currentCost?.toFixed(2), "0.39");
  assert.ok(fleet.rateChange !== null && Math.abs(fleet.rateChange) < 0.005);
  assert.ok(fleet.costChange !== null && Math.abs(fleet.costChange) < 0.005);

  const short = getReview(snapshot, { from: "2026-10-29", to: "2026-10-30" }, "search");
  assert.equal(short.investigation, null);
  assert.equal(short.rateChange, null);
  assert.equal(short.latencyChange, null);
  assert.equal(short.costChange, null);
});
