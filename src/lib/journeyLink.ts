import type { Route } from "./routeSelection";

export interface JourneyReference {
    uniqueIdentity: string;
    scheduledDeparture: string | null;
}

export function journeyLink(origin: string, route: Route, journey: JourneyReference) {
    const url = new URL("/journey", origin);
    url.searchParams.set("from", route[0]);
    url.searchParams.set("to", route[1]);
    url.searchParams.set("service", journey.uniqueIdentity);
    if (journey.scheduledDeparture) url.searchParams.set("departure", journey.scheduledDeparture);
    return url.href;
}

export function journeyReference(service: unknown, departure: unknown): JourneyReference | null {
    if (typeof service !== "string" || !service.trim() || service.length > 256) return null;
    if (departure === undefined) return { uniqueIdentity: service, scheduledDeparture: null };
    if (typeof departure !== "string" || !Number.isFinite(Date.parse(departure))) return null;
    return { uniqueIdentity: service, scheduledDeparture: departure };
}
