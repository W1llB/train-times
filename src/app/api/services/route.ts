import { NextRequest, NextResponse } from "next/server";
import { getRttAccessToken, RttAuthenticationError } from "@/lib/rttAuth";
import { RTT_API_BASE_URL } from "@/lib/rttConfig";

type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  return value && typeof value === "object" ? (value as JsonObject) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function firstLocation(value: unknown): JsonObject {
  return object(Array.isArray(value) ? value[0] : undefined);
}

function timeData(value: unknown) {
  const data = object(value);
  const scheduled = text(data.scheduleAdvertised) || text(data.scheduleInternal) || null;
  const realtime = text(data.realtimeActual) || text(data.realtimeForecast) || text(data.realtimeEstimate) || null;
  const scheduledMs = scheduled ? Date.parse(scheduled) : Number.NaN;
  const realtimeMs = realtime ? Date.parse(realtime) : Number.NaN;
  return {
    scheduled,
    realtime,
    lateness: typeof data.realtimeAdvertisedLateness === "number"
      ? data.realtimeAdvertisedLateness
      : Number.isFinite(scheduledMs) && Number.isFinite(realtimeMs)
        ? Math.round((realtimeMs - scheduledMs) / 60_000)
        : null,
  };
}

async function getDestinationArrival(uniqueIdentity: string, destinationCode: string, token: string) {
  const url = new URL("/rtt/service", RTT_API_BASE_URL);
  url.searchParams.set("uniqueIdentity", uniqueIdentity);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const payload = object(await response.json());
    const service = object(payload.service);
    const locations = Array.isArray(service.locations) ? service.locations : [];
    const destination = locations.find((raw) => {
      const location = object(object(raw).location);
      const codes = [...(Array.isArray(location.shortCodes) ? location.shortCodes : []), ...(Array.isArray(location.longCodes) ? location.longCodes : [])];
      return codes.some((code) => typeof code === "string" && code.toUpperCase() === destinationCode);
    });
    if (!destination) return null;

    const temporal = object(object(destination).temporalData);
    const arrival = timeData(temporal.arrival);
    const pass = timeData(temporal.pass);
    return arrival.scheduled || arrival.realtime ? arrival : pass;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from")?.trim().toUpperCase();
  const to = request.nextUrl.searchParams.get("to")?.trim().toUpperCase();
  if (!from || !to || !/^[A-Z0-9]{3,8}$/.test(from) || !/^[A-Z0-9]{3,8}$/.test(to)) {
    return NextResponse.json({ error: "Enter valid station CRS codes." }, { status: 400 });
  }

  const url = new URL("/rtt/location", RTT_API_BASE_URL);
  url.searchParams.set("code", `gb-nr:${from}`);
  url.searchParams.set("filterTo", `gb-nr:${to}`);
  url.searchParams.set("timeWindow", "60");

  try {
    const token = await getRttAccessToken();
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (response.status === 204) return NextResponse.json({ services: [] });
    if (!response.ok) {
      const message = response.status === 401
        ? "RTT rejected RTT_ACCESS_TOKEN (401). Check that it is a valid, unexpired access token, not a refresh token. Restart the Next.js server after changing .env."
        : response.status === 403
          ? "RTT denied this request (403). Check the token's namespace access in the RTT API portal."
          : response.status === 429
            ? "RTT rate limit reached. Please try again shortly."
            : `RTT service search failed (${response.status}).`;
      return NextResponse.json({ error: message }, { status: response.status === 429 ? 429 : 502 });
    }

    const payload = object(await response.json());
    const services = Array.isArray(payload.services) ? payload.services : [];
    const mapped = (await Promise.all(services.map(async (raw) => {
      const service = object(raw);
      const metadata = object(service.scheduleMetadata);
      const temporal = object(service.temporalData);
      const departure = timeData(temporal.departure);
      const origin = firstLocation(service.origin);
      const destination = firstLocation(service.destination);
      const arrival = timeData(object(destination.temporalData));
      const operator = object(metadata.operator);
      const platformData = object(object(service.locationMetadata).platform);
      const departureMs = departure.scheduled ? Date.parse(departure.scheduled) : Number.NaN;
      const arrivalMs = arrival.scheduled ? Date.parse(arrival.scheduled) : Number.NaN;
      const durationMinutes = Number.isFinite(departureMs) && Number.isFinite(arrivalMs) && arrivalMs >= departureMs
        ? Math.round((arrivalMs - departureMs) / 60_000)
        : null;
      const uniqueIdentity = text(metadata.uniqueIdentity);
      const hasDepartureDelay = departure.lateness !== null
        ? departure.lateness !== 0
        : Boolean(departure.scheduled && departure.realtime && departure.scheduled !== departure.realtime);
      const detailedArrival = uniqueIdentity && hasDepartureDelay
        ? await getDestinationArrival(uniqueIdentity, to, token)
        : null;
      const finalScheduledArrival = detailedArrival?.scheduled ?? arrival.scheduled;
      const finalArrivalMs = finalScheduledArrival ? Date.parse(finalScheduledArrival) : Number.NaN;
      const finalDurationMinutes = Number.isFinite(departureMs) && Number.isFinite(finalArrivalMs) && finalArrivalMs >= departureMs
        ? Math.round((finalArrivalMs - departureMs) / 60_000)
        : durationMinutes;

      return {
        uniqueIdentity,
        identity: text(metadata.trainReportingIdentity) || text(metadata.identity),
        operator: text(operator.name),
        origin: text(object(origin.location).description) || from,
        destination: text(object(destination.location).description) || to,
        scheduledDeparture: departure.scheduled,
        realtimeDeparture: departure.realtime,
        scheduledArrival: finalScheduledArrival,
        realtimeArrival: detailedArrival?.realtime ?? arrival.realtime,
        durationMinutes: finalDurationMinutes,
        platform: text(platformData.actual) || text(platformData.planned) || null,
        lateness: departure.lateness,
      };
    }))).filter((service) => service.uniqueIdentity);

    return NextResponse.json({ services: mapped });
  } catch (error) {
    if (error instanceof RttAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const detail = error instanceof Error ? error.message : "unknown request error";
    return NextResponse.json({ error: `RTT request failed: ${detail}` }, { status: 502 });
  }
}
