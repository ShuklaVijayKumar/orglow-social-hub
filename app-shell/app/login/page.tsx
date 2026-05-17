import { login } from "@/app/actions/auth";

const ERRORS: Record<string, string> = {
  invalid: "Incorrect email or password.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen bg-[#EDE8DF] flex items-center justify-center px-4">
      <div className="w-full max-w-[340px] rounded-[0.75rem] shadow-xl overflow-hidden border border-[#E2C97E]">

        <header className="bg-[#1A1208] px-6 py-5 text-center">
          <p className="text-[10px] tracking-[0.18em] uppercase text-[#F5EDD6] opacity-60 mb-1">Social Hub</p>
          <h1 className="text-2xl text-[#D4A017]" style={{ fontFamily: "var(--font-display, Georgia, serif)", fontWeight: 600 }}>
            Curated Radiance
          </h1>
        </header>

        <div className="bg-[#FAF7F2] px-6 py-7">
          {params.error && (
            <p className="mb-4 text-center text-[11px] text-red-600 font-medium">
              {ERRORS[params.error] ?? "Something went wrong."}
            </p>
          )}

          <form action={login} className="flex flex-col gap-3">
            <div>
              <label className="block text-[10px] font-medium tracking-widest uppercase text-[#5C4A2A] mb-1.5">Email</label>
              <input type="email" name="email" required autoFocus autoComplete="email"
                className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all"
              />
            </div>
            <div>
              <label className="block text-[10px] font-medium tracking-widest uppercase text-[#5C4A2A] mb-1.5">Password</label>
              <input type="password" name="password" required autoComplete="current-password"
                className="w-full rounded-lg border border-[#E2C97E] bg-white px-4 py-2.5 text-sm text-[#1A1208] outline-none focus:border-[#B8860B] focus:ring-2 focus:ring-[#B8860B]/20 transition-all"
              />
            </div>

            <button type="submit"
              className="w-full py-2.5 rounded-full bg-[#B8860B] text-white text-xs font-semibold tracking-wide hover:bg-[#D4A017] active:scale-95 transition-all mt-1"
            >
              Sign In
            </button>
          </form>

        </div>

      </div>
    </div>
  );
}
