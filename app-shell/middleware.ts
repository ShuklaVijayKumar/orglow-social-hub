import { NextRequest, NextResponse } from "next/server";

// /api/auth/login is the extension's JSON login endpoint — must be public
const PUBLIC = new Set(["/login", "/api/auth/login"]);

/* ── JWT verification using Web Crypto API (Edge Runtime compatible) ── */
async function verifySession(token: string): Promise<boolean> {
  try {
    const secret = process.env.JWT_SECRET!;
    const [header, body, signature] = token.split(".");
    if (!header || !body || !signature) return false;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigBytes = Uint8Array.from(
      atob(signature.replace(/-/g, "+").replace(/_/g, "/")),
      (c) => c.charCodeAt(0)
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      encoder.encode(`${header}.${body}`)
    );
    if (!valid) return false;

    const payload = JSON.parse(
      atob(body.replace(/-/g, "+").replace(/_/g, "/"))
    );
    return payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public pages — allow through; bounce to home if already signed in
  if (PUBLIC.has(pathname)) {
    const token = req.cookies.get("cr_session")?.value;
    if (token && (await verifySession(token))) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  // API routes — return 401 JSON
  if (pathname.startsWith("/api/")) {
    const token = req.cookies.get("cr_session")?.value;
    if (!token || !(await verifySession(token))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Everything else — redirect to login if no valid session
  const token = req.cookies.get("cr_session")?.value;
  if (!token || !(await verifySession(token))) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
