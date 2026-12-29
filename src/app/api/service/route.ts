import { NextRequest, NextResponse } from "next/server";
import { getRttAccessToken, RttAuthenticationError } from "@/lib/rttAuth";
import { RTT_API_BASE_URL } from "@/lib/rttConfig";
type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  return value && typeof value === "object" ? (value as JsonObject) : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function activity(value: unknown) {
  const data = object(value);
  return {
    scheduled: text(data.scheduleAdvertised) ?? text(data.scheduleInternal),
    realtime: text(data.realtimeActual) ?? text(data.realtimeForecast) ?? text(data.realtimeEstimate),
  };
}

function formatStop(raw: unknown) {
  const stop = object(raw);
  const temporal = object(stop.temporalData);
  const departure = activity(temporal.departure);
  const arrival = activity(temporal.arrival);
  const pass = activity(temporal.pass);
  const selected = departure.scheduled || departure.realtime
    ? departure
    : arrival.scheduled || arrival.realtime
      ? arrival
      : pass;
  const platform = object(object(stop.locationMetadata).platform);

  return {
    description: text(object(stop.location).description) ?? "Unknown location",
    displayAs: text(temporal.displayAs),
    scheduledTime: selected.scheduled,
    realtimeTime: selected.realtime,
    platform: text(platform.actual) ?? text(platform.planned),
  };
}

export async function GET(request: NextRequest) {
  const uniqueIdentity = request.nextUrl.searchParams.get("uniqueIdentity");
  const from = request.nextUrl.searchParams.get("from")?.trim().toUpperCase();
  const to = request.nextUrl.searchParams.get("to")?.trim().toUpperCase();
  if (!uniqueIdentity) return NextResponse.json({ error: "A service identity is required." }, { status: 400 });
  if (!from || !to || !/^[A-Z0-9]{3,8}$/.test(from) || !/^[A-Z0-9]{3,8}$/.test(to)) {
    return NextResponse.json({ error: "Valid from and to station codes are required." }, { status: 400 });
  }

  const url = new URL("/rtt/service", RTT_API_BASE_URL);
  url.searchParams.set("uniqueIdentity", uniqueIdentity);

  try {
    const token = await getRttAccessToken();
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) {
      const message = response.status === 401
        ? "RTT rejected RTT_ACCESS_TOKEN (401). Check that it is a valid, unexpired access token, not a refresh token. Restart the Next.js server after changing .env."
        : response.status === 403
          ? "RTT denied this request (403). Check the token's namespace access in the RTT API portal."
          : response.status === 429
            ? "RTT rate limit reached. Please try again shortly."
            : `Could not load service details (${response.status}).`;
      return NextResponse.json({ error: message }, { status: response.status === 429 ? 429 : 502 });
    }

    const payload = object(await response.json());
    const service = object(payload.service);
    const locations = Array.isArray(service.locations) ? service.locations : [];
    const stationIndex = (stationCode: string) => locations.findIndex((raw) => {
      const codes = object(object(raw).location);
      const knownCodes = [...(Array.isArray(codes.shortCodes) ? codes.shortCodes : []), ...(Array.isArray(codes.longCodes) ? codes.longCodes : [])];
      return knownCodes.some((code) => typeof code === "string" && code.toUpperCase() === stationCode);
    });
    const startIndex = stationIndex(from);
    const endIndex = stationIndex(to);
    const routeLocations = startIndex !== -1 && endIndex >= startIndex
      ? locations.slice(startIndex, endIndex + 1)
      : locations;
    return NextResponse.json({ stops: routeLocations.map(formatStop) });
  } catch (error) {
    if (error instanceof RttAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json({ error: "Could not connect to the RTT API." }, { status: 502 });
  }
}
