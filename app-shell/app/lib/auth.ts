import crypto from "crypto";

/* ── Types ───────────────────────────────────────────────────────────── */
export interface User {
  email: string;
  name: string;
  passwordHash: string;
  role: "admin" | "member";
  createdAt: string;
}

export interface SessionPayload {
  email: string;
  name: string;
  role: "admin" | "member";
  iat: number;
  exp: number;
}

/* ── Password hashing (PBKDF2 — no extra deps) ───────────────────────── */
const SALT_LEN = 16;
const ITERATIONS = 100_000;
const KEY_LEN = 32;
const DIGEST = "sha256";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SALT_LEN).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, DIGEST)
    .toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const attempt = crypto
    .pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, DIGEST)
    .toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(attempt, "hex"));
}

/* ── JWT (signed with HMAC-SHA256, no extra deps) ────────────────────── */
function base64url(input: Buffer | string): string {
  const str = typeof input === "string" ? input : input.toString("base64");
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function sign(data: string, secret: string): string {
  return base64url(
    crypto.createHmac("sha256", secret).update(data).digest("base64")
  );
}

export function createToken(payload: Omit<SessionPayload, "iat" | "exp">): string {
  const secret = process.env.JWT_SECRET!;
  const header = base64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = base64url(
    Buffer.from(
      JSON.stringify({
        ...payload,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30, // 30 days
      })
    )
  );
  const signature = sign(`${header}.${body}`, secret);
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const secret = process.env.JWT_SECRET!;
    const [header, body, signature] = token.split(".");
    const expected = sign(`${header}.${body}`, secret);
    if (signature !== expected) return null;
    const payload: SessionPayload = JSON.parse(
      Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()
    );
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}
