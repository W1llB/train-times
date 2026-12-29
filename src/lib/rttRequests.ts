type Priority = "board" | "interactive" | "background";

// Keep room for board loads and token refreshes even while details are loading.
const windows = [
  { milliseconds: 60_000, board: 10, interactive: 9, background: 7 },
  { milliseconds: 3_600_000, board: 100, interactive: 95, background: 80 },
  { milliseconds: 86_400_000, board: 1_000, interactive: 950, background: 800 },
] as const;

interface RttResult {
  status: number;
  ok: boolean;
  payload: unknown;
  retryAfter?: number;
}

export class RttRateLimitError extends Error {
  readonly retryAfter: number;

  constructor(retryAfter: number) {
    super("Realtime Trains request limit reached. Please try again shortly.");
    this.retryAfter = retryAfter;
  }
}

export class RttRequests {
  private timestamps: number[] = [];
  private cooldownUntil = 0;
  private readonly pending = new Map<string, Promise<RttResult>>();

  /** Returns the wait in seconds, or records a request and returns zero. */
  reserve(priority: Priority, now = Date.now()) {
    const cutoff = now - windows[windows.length - 1].milliseconds;
    this.timestamps = this.timestamps.filter((time) => time > cutoff);
    let retryAt = this.cooldownUntil;
    for (const window of windows) {
      const oldestBlocking = this.timestamps[this.timestamps.length - window[priority]];
      if (oldestBlocking !== undefined) {
        retryAt = Math.max(retryAt, oldestBlocking + window.milliseconds);
      }
    }
    if (retryAt > now) return Math.ceil((retryAt - now) / 1_000);
    this.timestamps.push(now);
    return 0;
  }

  async request(url: URL, token: string, priority: Priority, callerSignal?: AbortSignal): Promise<RttResult> {
    callerSignal?.throwIfAborted();
    const key = JSON.stringify([url.href, token]);
    const existing = this.pending.get(key);
    if (existing) return existing;

    const wait = this.reserve(priority);
    if (wait) return { status: 429, ok: false, payload: null, retryAfter: wait };

    // A browser can leave the page without aborting the fetch for other callers.
    const request = this.fetch(url, token);
    this.pending.set(key, request);
    try {
      return await request;
    } finally {
      this.pending.delete(key);
    }
  }

  private async fetch(url: URL, token: string): Promise<RttResult> {
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) {
      const now = Date.now();
      const header = response.headers.get("Retry-After")?.trim() ?? "";
      const delay = /^\d+$/.test(header) ? Number(header) * 1_000 : Date.parse(header) - now;
      this.cooldownUntil = Math.max(this.cooldownUntil, now + (Number.isFinite(delay) ? Math.max(delay, 1_000) : 60_000));
      await response.body?.cancel();
      return { status: 429, ok: false, payload: null, retryAfter: Math.ceil((this.cooldownUntil - now) / 1_000) };
    }
    if (!response.ok) await response.body?.cancel();
    const payload: unknown = response.ok && response.status !== 204 ? await response.json() : null;
    return { status: response.status, ok: response.ok, payload };
  }
}

// Next.js can load route handlers from separate bundles in the same process.
const server = globalThis as typeof globalThis & { billTrainsRttRequests?: RttRequests };
export const rttRequests = server.billTrainsRttRequests ??= new RttRequests();
