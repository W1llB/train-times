import { RTT_API_BASE_URL } from "@/lib/rttConfig";

export class RttAuthenticationError extends Error {}

let cachedAccessToken: { value: string; expiresAt: number } | null = null;
let pendingRefresh: Promise<string> | null = null;

/** Uses the portal refresh token to obtain/cache an access token when present. */
export async function getRttAccessToken(): Promise<string> {
  const refreshToken = process.env.RTT_REFRESH_TOKEN;
  if (!refreshToken) {
    const accessToken = process.env.RTT_ACCESS_TOKEN;
    if (accessToken) return accessToken;
    throw new RttAuthenticationError("Set RTT_REFRESH_TOKEN to the token shown in the RTT API portal.");
  }

  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 30_000) {
    return cachedAccessToken.value;
  }
  if (pendingRefresh) return pendingRefresh;

  pendingRefresh = (async () => {
    let response: Response;
    try {
      response = await fetch(new URL("/api/get_access_token", RTT_API_BASE_URL), {
        headers: { Accept: "application/json", Authorization: `Bearer ${refreshToken}` },
        cache: "no-store",
      });
    } catch {
      throw new RttAuthenticationError("Could not connect to RTT to request an access token.");
    }

    if (!response.ok) {
      throw new RttAuthenticationError(`RTT rejected the refresh token (${response.status}). Check that it is current in the RTT API portal.`);
    }

    const payload: unknown = await response.json();
    const data = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    if (typeof data.token !== "string" || !data.token) {
      throw new RttAuthenticationError("RTT did not return an access token.");
    }

    const parsedExpiry = typeof data.validUntil === "string" ? Date.parse(data.validUntil) : Number.NaN;
    cachedAccessToken = {
      value: data.token,
      expiresAt: Number.isFinite(parsedExpiry) ? parsedExpiry : Date.now() + 60_000,
    };
    return data.token;
  })();

  try {
    return await pendingRefresh;
  } finally {
    pendingRefresh = null;
  }
}
