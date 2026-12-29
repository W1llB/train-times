import { NextRequest, NextResponse } from "next/server";
import { getRttAccessToken, RttAuthenticationError } from "@/lib/rttAuth";
import { RTT_API_BASE_URL } from "@/lib/rttConfig";
import { isCancelledCall, journeySegment, locations, object, readTime, scheduledDuration, stationCode, text } from "@/lib/rttJourney";
import { RttRateLimitError, rttRequests } from "@/lib/rttRequests";

function formatStop(raw: unknown, useArrival: boolean) {
  const stop = object(raw);
  const temporal = object(stop.temporalData);
  const departure = readTime(temporal.departure);
  const arrival = readTime(temporal.arrival);
  const pass = readTime(temporal.pass);
  const selected = useArrival ? arrival : departure.scheduled || departure.realtime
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
  const from = stationCode(request.nextUrl.searchParams.get("from"));
  const to = stationCode(request.nextUrl.searchParams.get("to"));
  const scheduledDeparture = request.nextUrl.searchParams.get("scheduledDeparture");
  const priority = request.nextUrl.searchParams.get("background") === "1" ? "background" : "interactive";
  if (!uniqueIdentity) return NextResponse.json({ error: "A service identity is required." }, { status: 400 });
  if (!from || !to || from === to) {
    return NextResponse.json({ error: "Valid from and to station codes are required." }, { status: 400 });
  }

  const url = new URL("/rtt/service", RTT_API_BASE_URL);
  url.searchParams.set("uniqueIdentity", uniqueIdentity);

  try {
    const token = await getRttAccessToken();
    const response = await rttRequests.request(url, token, priority, request.signal);
    if (response.retryAfter) throw new RttRateLimitError(response.retryAfter);
    if (!response.ok) {
      const message = response.status === 401
        ? "RTT rejected RTT_ACCESS_TOKEN (401). Check that it is a valid, unexpired access token, not a refresh token. Restart the Next.js server after changing .env."
        : response.status === 403
          ? "RTT denied this request (403). Check the token's namespace access in the RTT API portal."
          : `Could not load service details (${response.status}).`;
      return NextResponse.json({ error: message }, { status: 502 });
    }

    const payload = object(response.payload);
    const service = object(payload.service);
    const segment = journeySegment(locations(service.locations), from, to, scheduledDeparture);
    const arrivalCall = object(segment.at(-1)?.temporalData);
    const departureCall = object(segment[0]?.temporalData);
    const arrival = readTime(arrivalCall.arrival);
    const departure = readTime(departureCall.departure);
    const metadata = object(service.scheduleMetadata);
    return NextResponse.json({
      stops: segment.map((stop, index) => formatStop(stop, index === segment.length - 1)),
      operator: text(object(metadata.operator).name),
      identity: text(metadata.trainReportingIdentity) ?? text(metadata.identity),
      scheduledDeparture: departure.scheduled,
      realtimeDeparture: departure.realtime,
      scheduledArrival: arrival.scheduled,
      realtimeArrival: arrival.realtime,
      arrived: Boolean(text(object(arrivalCall.arrival).realtimeActual)),
      cancelled: isCancelledCall(departureCall, "departure") || isCancelledCall(arrivalCall, "arrival"),
      durationMinutes: scheduledDuration(scheduledDeparture ?? departure.scheduled, arrival.scheduled),
    });
  } catch (error) {
    if (error instanceof RttRateLimitError) {
      return NextResponse.json({ error: error.message }, {
        status: 429,
        headers: { "Retry-After": String(error.retryAfter) },
      });
    }
    if (error instanceof RttAuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json({ error: "Could not connect to the RTT API." }, { status: 502 });
  }
}
