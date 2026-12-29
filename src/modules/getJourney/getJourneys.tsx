// RTT requests are now made by the server-side route handlers. This module is
// intentionally kept as a small client helper so no credential reaches the
// browser bundle.
export interface JourneyStop {
  description: string;
  displayAs: string | null;
  scheduledTime: string | null;
  realtimeTime: string | null;
  platform: string | null;
}

export interface JourneyDetails {
  stops: JourneyStop[];
  operator: string | null;
  identity: string | null;
  scheduledDeparture: string | null;
  realtimeDeparture: string | null;
  scheduledArrival: string | null;
  realtimeArrival: string | null;
  arrived: boolean;
  cancelled: boolean;
  durationMinutes: number | null;
}

export interface JourneySummary {
  uniqueIdentity: string;
  identity: string;
  operator: string;
  origin: string;
  destination: string;
  scheduledDeparture: string | null;
  realtimeDeparture: string | null;
  scheduledArrival: string | null;
  realtimeArrival: string | null;
  durationMinutes: number | null;
  platform: string | null;
  previousPlatform: string | null;
  cancelled: boolean;
  lateness: number | null;
}

export async function getJourneys(from: string, to: string, signal?: AbortSignal): Promise<JourneySummary[]> {
  const params = new URLSearchParams({ from, to });
  const response = await fetch(`/api/services?${params}`, { cache: "no-store", signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Could not load train services.");
  return payload.services as JourneySummary[];
}

export async function getJourneyDetails(journey: Pick<JourneySummary, "uniqueIdentity" | "scheduledDeparture">, from: string, to: string, signal: AbortSignal): Promise<JourneyDetails> {
  const params = new URLSearchParams({ uniqueIdentity: journey.uniqueIdentity, from, to });
  if (journey.scheduledDeparture) params.set("scheduledDeparture", journey.scheduledDeparture);
  const response = await fetch(`/api/service?${params}`, { cache: "no-store", signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Could not load this train's stops.");
  return payload as JourneyDetails;
}
