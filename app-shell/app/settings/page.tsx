import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/app/lib/auth";
import { changePassword, logout, saveApiKey } from "@/app/actions/auth";
import { ArrowLeft, KeyRound, LogOut } from "lucide-react";

const ERRORS: Record<string, string> = {
  wrong_current: "Current password is incorrect.",
  too_short:     "New password must be at least 6 characters.",
  mismatch:      "New passwords do not match.",
};

const SUCCESS: Record<string, string> = {
  "1":          "Password updated successfully.",
  key_saved:    "API key saved.",
  key_removed:  "API key removed.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const jar = await cookies();
  const sessionCookie = jar.get("cr_session")?.value;
  const session = sessionCookie ? verifyToken(sessionCookie) : null;
  if (!session) redirect("/login");

  const params = await searchParams;
  const hasApiKey = !!jar.get("cr_api_key")?.value;

  return (
    <div className="min-h-screen bg-[#EDE8DF] flex items-center justify-center px-4">
      <div className="w-full max-w-[340px] rounded-[0.75rem] shadow-xl overflow-hidden border border-[#E2C97E]">

        <header className="bg-[#1A1208] px-5 py-4 flex items-center gap-3">
          <Link href="/" className="text-[#B8860B] hover:text-[#D4A017] transition-colors">
            <ArrowLeft size={16} />
          </Link>
          <div className="flex-1">
            <p className="text-[10px] tracking-[0.18em] uppercase text-[#F5EDD6] opacity-60">Account</p>
            <h1 className="text-lg text-[#D4A017]" style={{ fontFamily: "var(--font-display, Georgia, serif)", fontWeight: 600 }}>
              {session.name}
            </h1>
          </div>
          <KeyRound size={15} className="text-[#B8860B] opacity-60" />
        </header>

        <div className="bg-[#FAF7F2] px-6 py-7 flex flex-col gap-6">

          {/* User info */}
          <div className="rounded-lg bg-[#F5EDD6] border border-[#E2C97E] px-4 py-3">
            <p className="text-[10px] font-medium tracking-widest uppercase text-[#5C4A2A] mb-1">Signed in as</p>
            <p className="text-sm font-semibold text-[#1A1208]">{session.email}</p>
            <p className="text-[10px] text-[#5C4A2A]/70 capitalize mt-0.5">{session.role}</p>
          </div>

          {/* Success / error banners */}
          {params.success && (
            <p className="text-[11px] text-emerald-700 font-medium bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-center">
              {SUCCESS[params.success] ?? "Saved."}
            </p>
          )}
          {params.error && (
            <p className="text-[11px] text-red-600 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-center">
              {ERRORS[params.error] ?? "Something went wrong."}
            </p>
          )}

          {/* Anthropic API key — members only */}
          {session.role === "member" && (
            <div>
              <p className="text-[11px] font-semibold tracking-widest uppercase text-[#5C4A2A] mb-1">
                Anthropic API Key
              </p>
              <p className="text-[10px] text-[#5C4A2A]/60 mb-3">
                {hasApiKey
                  ? "A key is saved. Paste a new one to replace it, or clear to remove."
                  : "Required to generate posts. Get yours at console.anthropic.com."}
              </p>
              <form action={saveApiKey} className="flex flex-col gap-3">
                <input
                  type="password"
                  name="api_key"
                  placeholder={hasApiKey ? "sk-ant-… (leave blank to remove)" : "sk-ant-…"}
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all font-mono"
                />
                <button type="submit"
                  className="w-full py-2.5 rounded-full bg-[#B8860B] text-white text-xs font-semibold tracking-wide hover:bg-[#D4A017] active:scale-95 transition-all"
                >
                  {hasApiKey ? "Update API Key" : "Save API Key"}
                </button>
              </form>
            </div>
          )}

          {/* Change password */}
          <div>
            <p className="text-[11px] font-semibold tracking-widest uppercase text-[#5C4A2A] mb-3">
              Change Password
            </p>
            <form action={changePassword} className="flex flex-col gap-3">
              <input type="password" name="current" required placeholder="Current password"
                className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all"
              />
              <input type="password" name="next" required minLength={6} placeholder="New password"
                className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all"
              />
              <input type="password" name="confirm" required placeholder="Confirm new password"
                className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all"
              />
              <button type="submit"
                className="w-full py-2.5 rounded-full bg-[#B8860B] text-white text-xs font-semibold tracking-wide hover:bg-[#D4A017] active:scale-95 transition-all"
              >
                Update Password
              </button>
            </form>
          </div>

          {/* Logout */}
          <form action={logout}>
            <button type="submit"
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full border border-[#E2C97E] bg-white text-[#5C4A2A] text-xs font-semibold tracking-wide hover:border-[#B8860B] hover:text-[#B8860B] active:scale-95 transition-all"
            >
              <LogOut size={12} />
              Sign Out
            </button>
          </form>

        </div>
      </div>
    </div>
  );
}
