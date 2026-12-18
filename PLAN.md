# Qirtas — Local-First Free-Only Roadmap

Qirtas is a free-only Digital Islamic Planner & Companion (`2026–2027` dated + undated edition, 105-page hyperlinked PDF). No payments, no checkout, no promo codes, and no fabricated counts or reviews.

## Checkpoints

- **Phase 0–2.1 (Complete):** Next.js 15.5 + Tailwind 3.4 scaffold, Postgres migrations + deny-by-default RLS, `consume_download_token` & `claim_retry_deliveries` (with 5-min stale `'sending'` lease recovery), Resend webhook verification + replay recovery, download token privacy headers, and R2 pre-consume checks.
- **Part A / Phase 2.2 (Current):** Local-first driver architecture (`ALLOW_LOCAL_DRIVERS`, `STORAGE_DRIVER`, `EMAIL_DRIVER`, `RATE_LIMIT_DRIVER`, `TURNSTILE_MODE`, `META_TRACKING_MODE`) protected by the triple-lock guard (`lib/local-mode.ts`), signed local PDF serving (`/api/download/file`), file-backed `.local-mail/` inbox, `scripts/scan-secrets.ps1`, and terminal `attempts = max_attempts` update on superseded/inactive retry skips.
- **Part B / Phase 3 (Current):** Spatial frosted-glass dark bento dashboard (`components/qirtas/`), client-side `localStorage` worship/goal tracker (`lib/progress-store.ts`), mobile bottom pill nav, Resend drawer, legal pages (`/privacy`, `/terms`), and matching `/d/[token]` confirmation screen.
- **Phase 4 (Planned):** Real `/api/calendar/ics` generator, `/api/og/ramadan` dynamic OG image, and programmatic PDF build pipeline replacing the seeded dummy PDF.
- **Phase 5 (Planned):** Full local QA pass, Playwright/Axe accessibility review, bundle-size audit, and performance tuning.
- **Phase 6 (Planned — Cloud Go-Live):**
  - Swap env drivers strictly to live values: `ALLOW_LOCAL_DRIVERS=false` (or unset), `STORAGE_DRIVER=r2`, `EMAIL_DRIVER=resend`, `RATE_LIMIT_DRIVER=upstash`, `TURNSTILE_MODE=verify`, `META_TRACKING_MODE=live` (verified by `scripts/check-prod-env.ts`).
  - Switch admin PDF uploads from Next.js `multipart/form-data` route bodies to direct browser presigned R2 `PUT` URLs (serverless ~4.5 MB request body limit) and serve `pdfjs-dist` range reads directly from R2 CDN/signed URLs.
  - Switch `extractClientIp()` in `lib/rate-limit.ts` to read the trusted platform proxy header (e.g., `cf-connecting-ip` / Vercel `x-real-ip` or validated rightmost `x-forwarded-for`) to prevent client IP spoofing.
  - Scope Resend webhook subscriptions to required `email.*` delivery/bounce/complaint events and verify `webhook_events` cleanup retention policy.
