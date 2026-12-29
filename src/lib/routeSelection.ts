export type Route = [from: string, to: string];

export const stationCodePattern = /^[A-Z0-9]{3,8}$/;

export function validatedRoute(from: unknown, to: unknown): Route | null {
    if (typeof from !== "string" || typeof to !== "string") return null;
    const start = from.trim().toUpperCase();
    const end = to.trim().toUpperCase();
    return stationCodePattern.test(start) && stationCodePattern.test(end) && start !== end ? [start, end] : null;
}

export function routePairKey(route: Route) {
    return [...route].sort().join(":");
}

export function parsePinnedRoutes(value: string) {
    try {
        const entries: unknown = JSON.parse(value);
        if (!Array.isArray(entries)) return [];
        const routes = new Map<string, Route>();
        for (const entry of entries) {
            if (!Array.isArray(entry) || entry.length !== 2) continue;
            const route = validatedRoute(entry[0], entry[1]);
            if (route && !routes.has(routePairKey(route))) routes.set(routePairKey(route), route);
        }
        return [...routes.values()];
    } catch {
        return [];
    }
}

export function routeFromSearch(search: string | null) {
    const query = new URLSearchParams(search ?? "");
    return validatedRoute(query.get("from"), query.get("to"));
}
