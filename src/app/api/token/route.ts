import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import {
  DEFAULT_LIVE_MODEL,
  EPHEMERAL_TOKEN_API_VERSION,
  INKLING_SYSTEM_INSTRUCTION,
  type DemoTokenResponse,
} from "@/lib/inkling-live-config";

const GLOBAL_SESSIONS_KEY = "inkling:demo:global_sessions";
const IP_KEY_PREFIX = "inkling:demo:ip:";
const IP_TTL_SECONDS = 86_400; // 24 hours
const SESSION_LIMIT_SECONDS = 120; // 2:00 client countdown
const TOKEN_CONNECT_TTL_MS = 60_000; // 60s to open WebSocket
const TOKEN_LIFESPAN_MS = 150_000; // 2.5 min hard server-side cutoff

interface UpstashConfig {
  url: string;
  token: string;
}

function getUpstashConfig(): UpstashConfig | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ""
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

async function redisCommand<T = unknown>(
  cfg: UpstashConfig,
  command: (string | number)[]
): Promise<T> {
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis HTTP ${res.status}`);
  }
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(`Upstash Redis error: ${data.error}`);
  }
  return data.result as T;
}

async function safeDecrement(cfg: UpstashConfig, key: string): Promise<void> {
  try {
    await redisCommand(cfg, ["DECR", key]);
  } catch {
    // best-effort rollback
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return fallback;
}

function isOriginAllowed(request: NextRequest): boolean {
  if (process.env.NODE_ENV !== "production") return true;

  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .trim()
    .toLowerCase();

  if (!host) return true;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      return refHost === host;
    } catch {
      return false;
    }
  }

  // Reject bare cross-origin script requests missing both Origin and Referer in production
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "same-origin" || secFetchSite === "same-site") {
    return true;
  }
  return false;
}

function getHashedClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const firstIp = forwarded?.split(",")[0]?.trim();
  const rawIp =
    firstIp ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";

  return createHash("sha256")
    .update(`inkling-ip-v1:${rawIp}`)
    .digest("hex")
    .slice(0, 24);
}

function isQuotaOrBillingError(err: unknown): boolean {
  const msg = (
    err instanceof Error ? err.message : String(err ?? "")
  ).toLowerCase();
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  return (
    status === 402 ||
    status === 429 ||
    msg.includes("402") ||
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("resource_exhausted") ||
    msg.includes("billing") ||
    msg.includes("payment")
  );
}

function jsonNoStore(body: DemoTokenResponse, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

/**
 * Lightweight read-only availability check (never increments counters or exposes secrets).
 */
export async function GET(): Promise<NextResponse> {
  const hasServerKey = Boolean((process.env.GEMINI_API_KEY ?? "").trim());
  const hasRedis = Boolean(getUpstashConfig());
  return NextResponse.json(
    {
      demoConfigured: hasServerKey,
      redisConfigured: hasRedis,
      sessionLimitSeconds: SESSION_LIMIT_SECONDS,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

/**
 * Mints a single-use, short-lived Gemini Live ephemeral token locked to Inkling's
 * model & system instructions, guarded by atomic Upstash Redis global & per-IP caps.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. Server-only key (NEVER read NEXT_PUBLIC_GEMINI_API_KEY here)
  const serverApiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!serverApiKey) {
    return jsonNoStore({
      demoAvailable: false,
      reason: "not_configured",
    });
  }

  // 2. Production origin validation (blocks third-party hotlinking)
  if (!isOriginAllowed(request)) {
    return jsonNoStore(
      {
        demoAvailable: false,
        reason: "forbidden_origin",
        message: "Origin not permitted.",
      },
      403
    );
  }

  const maxGlobalSessions = parsePositiveInt(
    process.env.DEMO_MAX_SESSIONS,
    250
  );
  const maxSessionsPerIp = parsePositiveInt(process.env.DEMO_MAX_PER_IP, 2);

  const upstash = getUpstashConfig();
  const ipKey = `${IP_KEY_PREFIX}${getHashedClientIp(request)}`;

  let incrementedGlobal = false;
  let incrementedIp = false;
  let remainingGlobalSessions: number | null = null;

  // 3. Enforce hard atomic caps in Upstash Redis BEFORE minting a token
  if (upstash) {
    try {
      const globalCount = Number(
        await redisCommand<number>(upstash, ["INCR", GLOBAL_SESSIONS_KEY])
      );
      incrementedGlobal = true;

      if (globalCount > maxGlobalSessions) {
        await safeDecrement(upstash, GLOBAL_SESSIONS_KEY);
        incrementedGlobal = false;
        return jsonNoStore({
          demoAvailable: false,
          reason: "global_cap",
        });
      }

      const ipCount = Number(
        await redisCommand<number>(upstash, ["INCR", ipKey])
      );
      incrementedIp = true;

      if (ipCount === 1) {
        await redisCommand(upstash, ["EXPIRE", ipKey, IP_TTL_SECONDS]);
      }

      if (ipCount > maxSessionsPerIp) {
        await safeDecrement(upstash, ipKey);
        await safeDecrement(upstash, GLOBAL_SESSIONS_KEY);
        incrementedIp = false;
        incrementedGlobal = false;
        return jsonNoStore({
          demoAvailable: false,
          reason: "ip_cap",
        });
      }

      remainingGlobalSessions = Math.max(0, maxGlobalSessions - globalCount);
    } catch (err) {
      if (incrementedIp) await safeDecrement(upstash, ipKey);
      if (incrementedGlobal) await safeDecrement(upstash, GLOBAL_SESSIONS_KEY);
      console.error("[/api/token] Upstash Redis error:", err);
      return jsonNoStore({
        demoAvailable: false,
        reason: "error",
        message: "Demo session counter temporarily unavailable.",
      });
    }
  }

  // 4. Mint single-use ephemeral token via @google/genai (v1alpha)
  try {
    const ai = new GoogleGenAI({
      apiKey: serverApiKey,
      httpOptions: { apiVersion: EPHEMERAL_TOKEN_API_VERSION },
    });

    const now = Date.now();
    const authToken = await ai.authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime: new Date(now + TOKEN_CONNECT_TTL_MS).toISOString(),
        expireTime: new Date(now + TOKEN_LIFESPAN_MS).toISOString(),
        liveConnectConstraints: {
          model: DEFAULT_LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: {
              parts: [{ text: INKLING_SYSTEM_INSTRUCTION }],
            },
          },
        },
        // Lock ONLY model, responseModalities, and systemInstruction so browser
        // tools, speechConfig, and outputAudioTranscription still apply cleanly.
        lockAdditionalFields: [],
      },
    });

    if (!authToken?.name) {
      throw new Error("Google AuthTokens API returned an empty token.");
    }

    return jsonNoStore({
      demoAvailable: true,
      token: authToken.name,
      apiVersion: EPHEMERAL_TOKEN_API_VERSION,
      sessionLimitSeconds: SESSION_LIMIT_SECONDS,
      remainingGlobalSessions,
    });
  } catch (err) {
    // Always roll back Redis counters if minting fails
    if (upstash) {
      if (incrementedIp) await safeDecrement(upstash, ipKey);
      if (incrementedGlobal) await safeDecrement(upstash, GLOBAL_SESSIONS_KEY);
    }

    if (isQuotaOrBillingError(err)) {
      return jsonNoStore({
        demoAvailable: false,
        reason: "quota_exceeded",
      });
    }

    console.error("[/api/token] Failed to mint ephemeral token:", err);
    return jsonNoStore({
      demoAvailable: false,
      reason: "error",
      message: "Could not start free demo session right now.",
    });
  }
}
