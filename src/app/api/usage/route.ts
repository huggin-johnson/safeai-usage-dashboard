
import type { NextRequest } from "next/server";
import { snapshot } from "../../../lib/snapshot";
import { isDate, isService, rowsIn } from "../../../lib/usage";

export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const service = params.get("service") ?? "all";
  const from = params.get("from") ?? snapshot.bounds.from;
  const to = params.get("to") ?? snapshot.bounds.to;

  if (service !== "all" && !isService(service)) {
    return Response.json({ error: "Choose a service listed in the dataset." }, { status: 400 });
  }
  if (!isDate(from) || !isDate(to) || from > to
    || from < snapshot.bounds.from || to > snapshot.bounds.to) {
    return Response.json({ error: "Choose an ordered YYYY-MM-DD range within the dataset." }, { status: 400 });
  }

  return Response.json({
    bounds: snapshot.bounds,
    filters: { service, from, to },
    services: snapshot.services,
    inputCount: snapshot.inputCount,
    rows: rowsIn(snapshot.rows, { from, to }, service),
    issues: snapshot.issues,
  });
}
