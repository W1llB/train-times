import { NextRequest, NextResponse } from "next/server";
import { getRttAccessToken, RttAuthenticationError } from "@/lib/rttAuth";
import { RTT_API_BASE_URL } from "@/lib/rttConfig";
import { isCancelledCall, locations, matchesStation, minutesBetween, object, platformInfo, readTime, scheduledDuration, stationCode, text } from "@/lib/rttJourney";
import { RttRateLimitError, rttRequests } from "@/lib/rttRequests";

export async function GET(request: NextRequest) {
  const from = stationCode(request.nextUrl.searchParams.get("from"));
  const to = stationCode(request.nextUrl.searchParams.get("to"));
  if (!from || !to) {
    return NextResponse.json({ error: "Enter valid station CRS codes." }, { status: 400 });
  }

  const url = new URL("/rtt/location", RTT_API_BASE_URL);
  url.searchParams.set("code", `gb-nr:${from}`);
  url.searchParams.set("filterTo", `gb-nr:${to}`);
  url.searchParams.set("timeWindow", "60");

  try {
    const token = await getRttAccessToken();
    const response = await rttRequests.request(url, token, "board", request.signal);
    if (response.retryAfter) throw new RttRateLimitError(response.retryAfter);

    if (response.status === 204) return NextResponse.json({ services: [] });
    if (!response.ok) {
      const message = response.status === 401
        ? "RTT rejected RTT_ACCESS_TOKEN (401). Check that it is a valid, unexpired access token, not a refresh token. Restart the Next.js server after changing .env."
        : response.status === 403
          ? "RTT denied this request (403). Check the token's namespace access in the RTT API portal."
          : `RTT service search failed (${response.status}).`;
      return NextResponse.json({ error: message }, { status: 502 });
    }

    const payload = object(response.payload);
    const services = Array.isArray(payload.services) ? payload.services : [];
    const mapped = services.map((raw) => {
      const service = object(raw);
      const metadata = object(service.scheduleMetadata);
      const uniqueIdentity = text(metadata.uniqueIdentity);
      if (!uniqueIdentity) return null;
      const temporal = object(service.temporalData);
      const departureData = object(temporal.departure);
      const departure = readTime(departureData);
      const origin = locations(service.origin)[0];
      const destinations = locations(service.destination);
      const destination = destinations[0];
      // A train's terminus is not necessarily the passenger's destination.
      const selectedDestination = destinations.find((stop) => matchesStation(stop, to));
      const arrivalData = object(selectedDestination?.temporalData);
      const arrival = readTime(arrivalData.arrival ?? arrivalData);
      const operator = object(metadata.operator);
      const cancelled = isCancelledCall(temporal, "departure") || isCancelledCall(arrivalData, "arrival");
      const lateness = typeof departureData.realtimeAdvertisedLateness === "number"
        ? departureData.realtimeAdvertisedLateness
        : minutesBetween(departure.scheduled, departure.realtime);

      return {
        uniqueIdentity,
        identity: text(metadata.trainReportingIdentity) ?? text(metadata.identity) ?? "",
        operator: text(operator.name) ?? "",
        origin: text(object(origin?.location).description) || from,
        destination: text(object(destination?.location).description) || to,
        scheduledDeparture: departure.scheduled,
        realtimeDeparture: departure.realtime,
        scheduledArrival: arrival.scheduled,
        realtimeArrival: arrival.realtime,
        durationMinutes: scheduledDuration(departure.scheduled, arrival.scheduled),
        ...platformInfo(object(service.locationMetadata).platform),
        cancelled,
        lateness,
      };
    }).filter((service) => service !== null);

    return NextResponse.json({ services: mapped });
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
    const detail = error instanceof Error ? error.message : "unknown request error";
    return NextResponse.json({ error: `RTT request failed: ${detail}` }, { status: 502 });
  }
}
