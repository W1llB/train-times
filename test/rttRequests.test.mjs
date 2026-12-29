import assert from "node:assert/strict";
import { test } from "node:test";
import { RttRequests } from "../src/lib/rttRequests.ts";

test("reserves part of the minute budget for departures", () => {
  const limiter = new RttRequests();
  const now = Date.UTC(2026, 0, 1);
  for (let count = 0; count < 7; count++) assert.equal(limiter.reserve("background", now), 0);
  assert.equal(limiter.reserve("background", now), 60);
  for (let count = 0; count < 2; count++) assert.equal(limiter.reserve("interactive", now), 0);
  assert.equal(limiter.reserve("interactive", now), 60);
  assert.equal(limiter.reserve("board", now), 0);
  assert.equal(limiter.reserve("board", now + 59_001), 1);
  assert.equal(limiter.reserve("board", now + 60_000), 0);
});

test("applies rolling hour and day limits even when the minute limit has room", () => {
  const hour = new RttRequests();
  const day = new RttRequests();
  const now = Date.UTC(2026, 0, 1);
  for (let count = 0; count < 100; count++) assert.equal(hour.reserve("board", now + count * 30_000), 0);
  assert.equal(hour.reserve("board", now + 3_000_000), 600);
  assert.equal(hour.reserve("board", now + 3_600_000), 0);
  for (let count = 0; count < 1_000; count++) assert.equal(day.reserve("board", now + count * 60_000), 0);
  assert.equal(day.reserve("board", now + 60_000_000), 26_400);
  assert.equal(day.reserve("board", now + 86_400_000), 0);
});

test("coalesces identical in-flight requests without caching completed responses", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ services: [] }));
  const limiter = new RttRequests();
  const url = new URL("https://fixture.invalid/rtt/location?code=gb-nr:MAC");
  const results = await Promise.all([
    limiter.request(url, "fixture-token", "board"),
    limiter.request(url, "fixture-token", "board"),
  ]);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(results[0], results[1]);
  await limiter.request(url, "fixture-token", "board");
  assert.equal(fetch.mock.callCount(), 2);
});

test("honours an upstream Retry-After across routes and priorities", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response(null, { status: 429, headers: { "Retry-After": "120" } }));
  const limiter = new RttRequests();
  const now = Date.UTC(2026, 0, 1);
  t.mock.method(Date, "now", () => now);
  const rejected = await limiter.request(new URL("https://fixture.invalid/rtt/service"), "fixture-token", "background");
  assert.equal(rejected.retryAfter, 120);
  const board = await limiter.request(new URL("https://fixture.invalid/rtt/location"), "fixture-token", "board");
  assert.equal(board.status, 429);
  assert.equal(board.retryAfter, 120);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(limiter.reserve("board", now + 120_000), 0);
});
