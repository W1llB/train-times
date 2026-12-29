import assert from "node:assert/strict";
import { test } from "node:test";
import { journeySegment, readTime, scheduledDuration } from "../src/lib/rttJourney.ts";

function call(code, times, displayAs = "CALL") {
  const temporalData = Object.fromEntries(Object.entries(times).map(([type, time]) => [
    type, { scheduleAdvertised: time },
  ]));
  return { location: { shortCodes: [code] }, temporalData: { ...temporalData, displayAs } };
}

const departure = "2026-12-29T23:55:00Z";
const arrival = "2026-12-30T00:16:00Z";

test("bounds an overnight journey to the selected stations rather than the train's terminus", () => {
  const origin = call("MAC", { departure });
  const destination = call("MAN", { arrival });
  const stops = [call("CRE", {}), origin, destination, call("LDS", { arrival: "2026-12-30T01:05:00Z" })];
  assert.deepEqual(journeySegment(stops, "MAC", "MAN", departure), [origin, destination]);
  assert.equal(scheduledDuration(departure, readTime(destination.temporalData.arrival).scheduled), 21);
});

test("uses the selected origin call and skips earlier and pass-only destination calls", () => {
  const origin = call("MAC", { departure });
  const destination = call("MAN", { arrival });
  const pass = call("MAN", { pass: "2026-12-30T00:05:00Z" }, "PASS");
  const stops = [
    call("MAC", { departure: "2026-12-29T23:00:00Z" }),
    call("MAN", { arrival: "2026-12-29T23:20:00Z" }),
    origin, pass, destination,
  ];
  assert.deepEqual(journeySegment(stops, "MAC", "MAN", departure), [origin, pass, destination]);
  assert.deepEqual(journeySegment(stops, "MAC", "MAN", null), []);
});

test("returns no segment when there is no destination call after the origin", () => {
  const stops = [call("MAN", {}), call("MAC", { departure }), call("MAN", { pass: arrival }, "PASS")];
  assert.deepEqual(journeySegment(stops, "MAC", "MAN", departure), []);
});

test("keeps a verified segment with no arrival estimate, but omits the duration", () => {
  const stops = [call("MAC", { departure }), call("MAN", {})];
  assert.deepEqual(journeySegment(stops, "MAC", "MAN", departure), stops);
  assert.equal(scheduledDuration(departure, readTime(undefined).scheduled), null);
  assert.equal(scheduledDuration(arrival, departure), null);
});
