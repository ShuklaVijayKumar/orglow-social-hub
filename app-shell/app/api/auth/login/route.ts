import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/app/lib/users";
import { verifyPassword, createToken } from "@/app/lib/auth";

// JSON login endpoint for the Chrome extension.
// The extension can't rely on Set-Cookie from an iframe (third-party context),
// so it calls this endpoint, receives the JWT, then sets the cookie itself
// via chrome.cookies.set() which bypasses browser third-party cookie restrictions.
export const runtime = "nodejs";

// CORS headers — required so Chrome extension pages can fetch this endpoint
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    const normalised = (String(email ?? "")).toLowerCase().trim();
    const user = await getUser(normalised);
    if (!user || !verifyPassword(String(password ?? ""), user.passwordHash)) {
      return NextResponse.json({ error: "invalid" }, { status: 401, headers: CORS });
    }
    const token = createToken({ email: user.email, name: user.name, role: user.role });
    return NextResponse.json({ token }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: CORS });
  }
}
