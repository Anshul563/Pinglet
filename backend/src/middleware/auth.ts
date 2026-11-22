import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

type AccessTokenPayload = {
  _id?: unknown;
  exp?: unknown;
};

/**
 * Verifies the HS256 access token minted by the auth service.
 * Web Crypto keeps this Worker-compatible without the `nodejs_compat` flag.
 */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const header = c.req.header("Authorization");
  const token = header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return ApiResponse.unauthorized(c, "Missing access token");
  }

  const payload = await verifyAccessToken(token, c.env.JWT_ACCESS_SECRET);

  if (!payload || typeof payload._id !== "string" || payload._id.length === 0) {
    return ApiResponse.unauthorized(c, "Invalid or expired access token");
  }

  c.set("userId", payload._id);
  await next();
};

async function verifyAccessToken(
  token: string,
  secret: string | undefined
): Promise<AccessTokenPayload | null> {
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decodeText(parts[0])) as { alg?: unknown };
    if (header.alg !== "HS256") return null;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );

    if (!valid) return null;

    const payload = JSON.parse(decodeText(parts[1])) as AccessTokenPayload;
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function decodeText(value: string): string {
  return new TextDecoder().decode(decodeBytes(value));
}

function decodeBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
