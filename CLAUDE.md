# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Structure

This is a two-part project:

- **`app-shell/`** — Next.js 16 web app, deployed to Vercel. This is the backend and UI.
- **`chrome-extension/`** — Manifest V3 Chrome extension. The sidepanel embeds `app-shell` in an iframe.
- **`scripts/seed-user.js`** — Node.js CLI to create/update users in Vercel Edge Config (the only way to provision users — registration is disabled).
- **`package-extension.js`** — Packages `chrome-extension/` into a ZIP for distribution, optionally baking in a production URL.

## Commands

All commands run from `app-shell/`:

```bash
cd app-shell
npm run dev      # start dev server on localhost:3000
npm run build    # production build
npm run start    # start production server
```

Provision a user (run from repo root):
```bash
node scripts/seed-user.js --name "Name" --email email@example.com --password secret --role admin|member
```

Package the extension (run from repo root):
```bash
node package-extension.js --url https://your-app.vercel.app
```

## Required Environment Variables (`app-shell/.env.local`)

```
ANTHROPIC_API_KEY=      # used for admin role only
JWT_SECRET=             # signs session JWTs
EDGE_CONFIG=            # Vercel Edge Config connection string (ecfg_...)
CR_EC_ID=               # Edge Config store ID (for writes)
CR_VERCEL_TOKEN=        # Vercel API token (for writes)
CR_VERCEL_TEAM_ID=      # Vercel team ID (for writes)
```

## Authentication Architecture

- **Session cookie**: `cr_session` — httpOnly JWT, `SameSite=None; Secure` in production (required for cross-site iframe delivery to the Chrome extension).
- **Middleware** (`middleware.ts`): always runs in **Edge Runtime**. JWT verification uses `crypto.subtle` (Web Crypto API). Never use Node.js `crypto` in middleware — it will silently fail.
- **`app/lib/auth.ts`**: Node.js `crypto` (PBKDF2 hashing + HMAC JWT). Only usable in Server Actions and API routes with `export const runtime = "nodejs"`.
- **`app/lib/users.ts`**: User CRUD via Vercel Edge Config. Reads use `@vercel/edge-config` SDK. Writes use the Vercel REST API directly (requires `CR_*` env vars).
- **User storage**: Each user stored as `user_<normalised_email>` key in Edge Config. An index key `user_index` holds the list of all keys.

## Role-Based API Key

- **admin**: uses `process.env.ANTHROPIC_API_KEY` (server-side).
- **member**: must supply their own key, stored in httpOnly cookie `cr_api_key` (never in the database). Managed from `/settings`.
- `app/api/generate/route.ts` reads the session to determine which key to use; returns `{ error: "no_api_key" }` (403) if a member has no key set.

## Chrome Extension ↔ Web App Communication

- `chrome-extension/config.js` holds `CR_CONFIG.appUrl`. `package-extension.js` patches this before zipping, then restores it.
- The sidepanel (`sidepanel.html` + `sidepanel.js`) loads the app in an iframe.
- The app posts `{ type: "CR_SET_URL", url }` via `postMessage` to pass the active tab URL into the Next.js app (received in `app/page.tsx` via `useEffect`).
- **Third-party cookie issue**: Chrome blocks `Set-Cookie` responses in cross-site iframes even with `SameSite=None`. The extension uses `chrome.cookies` API + a dedicated `/api/auth/login` JSON endpoint to set the session cookie at the browser level, bypassing iframe restrictions.

## Key Architectural Decisions

- **No Tailwind config file** — Tailwind v4 tokens are defined entirely in `app/globals.css` via `@theme`. Brand colours, fonts, etc. live there.
- **AI generation** (`app/api/generate/route.ts`): streams from Anthropic SDK. Client accumulates chunks into `streamText`, then regex-extracts the JSON blob with `accumulated.match(/\{[\s\S]*\}/)`.
- **Product scraping** (`app/actions/scrape.ts`): fetches OG tags via cheerio, then calls the Shopify `<product>.js` endpoint for the full image array.
- **Public registration is disabled**. `/register` redirects to `/login`. Use `scripts/seed-user.js` to manage users.
- **No test suite** is configured in this project.
