import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePinnedRoutes, routeFromSearch, routePairKey } from "../src/lib/routeSelection.ts";
import { isCancelledCall, platformInfo } from "../src/lib/rttJourney.ts";
import { journeyLink, journeyReference } from "../src/lib/journeyLink.ts";

test("journey links round-trip a specific service and departure without exposing credentials", () => {
    const reference = { uniqueIdentity: "gb-nr:A 12+3", scheduledDeparture: "2026-12-29T23:55:00Z" };
    const url = new URL(journeyLink("https://trains.example", ["MAC", "MAN"], reference));
    assert.equal(url.pathname, "/journey");
    assert.deepEqual(routeFromSearch(url.search), ["MAC", "MAN"]);
    assert.deepEqual(journeyReference(url.searchParams.get("service"), url.searchParams.get("departure")), reference);
    assert.equal(journeyReference(["one", "two"], undefined), null);
    assert.equal(journeyReference("service", "not a date"), null);
});

test("shared links preserve direction and reject missing or identical stations", () => {
    assert.deepEqual(routeFromSearch("?from=man&to=mac"), ["MAN", "MAC"]);
    assert.equal(routeFromSearch("?from=MAC"), null);
    assert.equal(routeFromSearch("?from=mac&to=MAC"), null);
    assert.equal(routeFromSearch("?from=MAC&to=%26"), null);
});

test("pins preserve the saved direction but treat the reverse as the same pair", () => {
    assert.equal(routePairKey(["MAC", "MAN"]), routePairKey(["MAN", "MAC"]));
    assert.deepEqual(parsePinnedRoutes('[["MAN","MAC"],["MAC","MAN"],["CRE","CRE"],["LDS","YRK"]]'),
        [["MAN", "MAC"], ["LDS", "YRK"]]);
    assert.deepEqual(parsePinnedRoutes("not json"), []);
});

test("disruption badges require an explicit cancellation or known platform change", () => {
    assert.equal(isCancelledCall({ displayAs: "CANCELLED" }, "departure"), true);
    assert.equal(isCancelledCall({ arrival: { isCancelled: true } }, "arrival"), true);
    assert.equal(isCancelledCall({ arrival: { isCancelled: true } }, "departure"), false);
    assert.deepEqual(platformInfo({ planned: "1", actual: "2" }), { platform: "2", previousPlatform: "1" });
    assert.deepEqual(platformInfo({ planned: "1" }), { platform: "1", previousPlatform: null });
    assert.deepEqual(platformInfo({ planned: "1A", actual: " 1a " }), { platform: "1a", previousPlatform: null });
});
