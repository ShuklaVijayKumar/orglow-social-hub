"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hashPassword, verifyPassword, createToken } from "@/app/lib/auth";
import { getUser, createUser, updateUser, userExists, listUsers } from "@/app/lib/users";

const SESSION_COOKIE = "cr_session";
// SameSite=None;Secure is required for the cookie to be sent inside the Chrome
// extension sidepanel iframe (cross-site context).  In dev we use "lax" because
// localhost is not served over HTTPS and browsers reject SameSite=None without Secure.
const IS_PROD = process.env.NODE_ENV === "production";
const COOKIE_OPTS = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: (IS_PROD ? "none" : "lax") as "none" | "lax",
  path: "/",
  maxAge: 60 * 60 * 24 * 30, // 30 days
};

/* ── Login ────────────────────────────────────────────────────────────── */
export async function login(formData: FormData) {
  const email    = ((formData.get("email") as string) ?? "").toLowerCase().trim();
  const password = (formData.get("password") as string) ?? "";

  const user = await getUser(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    redirect("/login?error=invalid");
  }

  const token = createToken({ email: user.email, name: user.name, role: user.role });
  (await cookies()).set(SESSION_COOKIE, token, COOKIE_OPTS);
  redirect("/");
}

/* ── Register ─────────────────────────────────────────────────────────── */
export async function register(formData: FormData) {
  const name     = ((formData.get("name") as string) ?? "").trim();
  const email    = ((formData.get("email") as string) ?? "").toLowerCase().trim();
  const password = (formData.get("password") as string) ?? "";
  const confirm  = (formData.get("confirm") as string) ?? "";

  if (!name)                       redirect("/register?error=no_name");
  if (!email.includes("@"))        redirect("/register?error=bad_email");
  if (password.length < 6)         redirect("/register?error=too_short");
  if (password !== confirm)        redirect("/register?error=mismatch");
  if (await userExists(email))     redirect("/register?error=exists");

  // First user ever becomes admin
  const existing = await listUsers();
  const role = existing.length === 0 ? "admin" : "member";

  await createUser({
    email,
    name,
    passwordHash: hashPassword(password),
    role,
    createdAt: new Date().toISOString(),
  });

  // Auto sign-in after registration
  const token = createToken({ email, name, role });
  (await cookies()).set(SESSION_COOKIE, token, COOKIE_OPTS);
  redirect("/");
}

/* ── Logout ───────────────────────────────────────────────────────────── */
export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/* ── Save member's own Anthropic API key ─────────────────────────────── */
export async function saveApiKey(formData: FormData) {
  const key = ((formData.get("api_key") as string) ?? "").trim();
  const jar = await cookies();

  if (!key) {
    jar.delete("cr_api_key");
    redirect("/settings?success=key_removed");
  }

  jar.set("cr_api_key", key, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: (IS_PROD ? "none" : "lax") as "none" | "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
  redirect("/settings?success=key_saved");
}

/* ── Change own password ──────────────────────────────────────────────── */
export async function changePassword(formData: FormData) {
  const sessionCookie = (await cookies()).get(SESSION_COOKIE)?.value;
  const { verifyToken } = await import("@/app/lib/auth");
  const session = sessionCookie ? verifyToken(sessionCookie) : null;
  if (!session) redirect("/login");

  const current = (formData.get("current") as string) ?? "";
  const next    = (formData.get("next") as string) ?? "";
  const confirm = (formData.get("confirm") as string) ?? "";

  const user = await getUser(session!.email);
  if (!user || !verifyPassword(current, user.passwordHash)) {
    redirect("/settings?error=wrong_current");
  }
  if (next.length < 6)    redirect("/settings?error=too_short");
  if (next !== confirm)   redirect("/settings?error=mismatch");

  await updateUser(session!.email, { passwordHash: hashPassword(next) });
  redirect("/settings?success=1");
}
