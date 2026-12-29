type JsonObject = Record<string, unknown>;

export function object(value: unknown): JsonObject {
  return value && typeof value === "object" ? value as JsonObject : {};
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function locations(value: unknown): JsonObject[] {
  return Array.isArray(value) ? value.map(object) : [];
}

export function stationCode(value: string | null) {
  const code = value?.trim().toUpperCase();
  return code && /^[A-Z0-9]{3,8}$/.test(code) ? code : null;
}

export function matchesStation(stop: JsonObject, code: string) {
  const location = object(stop.location);
  return [location.shortCodes, location.longCodes].some((codes) =>
    Array.isArray(codes) && codes.some((value) => text(value)?.toUpperCase() === code));
}

export function readTime(value: unknown) {
  const data = object(value);
  return {
    scheduled: text(data.scheduleAdvertised) ?? text(data.scheduleInternal),
    realtime: text(data.realtimeActual) ?? text(data.realtimeForecast) ?? text(data.realtimeEstimate),
  };
}

export function isCancelledCall(value: unknown, activity: "arrival" | "departure") {
  const temporal = object(value);
  return text(temporal.displayAs)?.toUpperCase() === "CANCELLED" ||
    temporal.isCancelled === true || object(temporal[activity]).isCancelled === true;
}

export function platformInfo(value: unknown) {
  const data = object(value);
  const planned = text(data.planned)?.trim() || null;
  const actual = text(data.actual)?.trim() || null;
  return {
    platform: actual ?? planned,
    previousPlatform: actual && planned && actual.toUpperCase() !== planned.toUpperCase() ? planned : null,
  };
}

export function minutesBetween(from: string | null, to: string | null) {
  const minutes = (Date.parse(to ?? "") - Date.parse(from ?? "")) / 60_000;
  return Number.isFinite(minutes) ? Math.round(minutes) : null;
}

export function scheduledDuration(departure: string | null, arrival: string | null) {
  if (Date.parse(arrival ?? "") < Date.parse(departure ?? "")) return null;
  return minutesBetween(departure, arrival);
}

function isPass(stop: JsonObject) {
  const temporal = object(stop.temporalData);
  const pass = readTime(temporal.pass);
  return text(temporal.displayAs)?.toUpperCase() === "PASS" ||
    Boolean((pass.scheduled || pass.realtime) && !temporal.arrival && !temporal.departure);
}

export function journeySegment(stops: JsonObject[], from: string, to: string, scheduledDeparture: string | null) {
  const departureMs = Date.parse(scheduledDeparture ?? "");
  const origins = stops.flatMap((stop, index) =>
    matchesStation(stop, from) && !isPass(stop) ? [index] : []);
  const matchedOrigin = origins.find((index) => {
    const departure = object(object(stops[index].temporalData).departure);
    return [departure.scheduleAdvertised, departure.scheduleInternal].some((time) =>
      Date.parse(text(time) ?? "") === departureMs);
  });
  // Without a matching time, only a unique origin call is safe to use.
  const start = matchedOrigin ?? (origins.length === 1 ? origins[0] : undefined);
  if (start === undefined) return [];

  const originDeparture = readTime(object(stops[start].temporalData).departure);
  const earliestArrival = Number.isFinite(departureMs) ? departureMs : Date.parse(originDeparture.scheduled ?? "");
  const end = stops.findIndex((stop, index) => {
    if (index <= start || !matchesStation(stop, to) || isPass(stop)) return false;
    const arrival = readTime(object(stop.temporalData).arrival);
    return !(Date.parse(arrival.scheduled ?? "") < earliestArrival);
  });
  return end === -1 ? [] : stops.slice(start, end + 1);
}
