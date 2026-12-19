# Qirtas — True ₹0 Free Launch Deploy Guide

Yeh step-by-step Hinglish guide Qirtas ko **₹0 cost** par live karne ke liye hai — bina credit card, bina Cloudflare R2, bina custom domain, aur bina Resend email ke.

## 1. Free Stack Overview

- **Code & Keep-Alive:** GitHub (public or private repo + GitHub Actions)
- **Hosting:** Vercel Hobby (`https://<your-app>.vercel.app`)
- **Database + Auth + File Storage:** Supabase Cloud Free tier (`qirtas-posts` private Storage bucket, 35 MB file limit)
- **Optional Free Abuse Protection:** Upstash Redis Free (rate limiting) + Cloudflare Turnstile Free (bot check on comments & feedback)

## 2. Supabase Cloud Setup

1. [supabase.com](https://supabase.com) par account banayein aur ek naya Free project create karein (India users ke liye **Mumbai / ap-south-1** region best hai).
2. **Authentication → Providers → Email:** `Confirm email` enable rakhein aur **Public Signups OFF (`Allow new users to sign up` = OFF)** karein (admin-only auth).
3. **Authentication → MFA:** TOTP Authenticator App enable karein.
4. Local terminal se repo link karke sabhi SQL migrations push karein:

```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>
supabase db push
```

5. **Zaroori — Cloud Storage Bucket Create Karein:**
   `supabase/config.jsonc` sirf local Docker ke liye hota hai — **`supabase db push` Cloud par Storage bucket create nahi karta!** Isliye temporary cloud env vars set karke yeh script run karein (ya Supabase Dashboard → Storage → New Bucket se `qirtas-posts`, Private, 35 MB limit, allowed MIMEs manually create karein):

```bash
node scripts/ensure-supabase-bucket.mjs
```

6. First Admin user create karein:
   - Supabase Dashboard → Authentication → Users → **Add user** (apni email aur strong password daalein).
   - SQL Editor mein us user ka UUID `public.admin_users` mein insert karein:

```sql
insert into public.admin_users (user_id, role)
values ('<AUTH_USER_UUID>', 'admin');
```

- First login par `/admin/login` aapko automatically TOTP Authenticator QR setup aur 6-digit verify step par le jayega (`aal2`).

## 3. Environment Variables Checklist (Vercel Hobby)

Naye random secrets generate karne ke liye:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Vercel Project Settings → Environment Variables (Production):

| Variable                        | Value                                             |
| ------------------------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | `https://<your-project>.vercel.app`               |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase Project URL                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Anon / Publishable key                   |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase Service Role key (**server only!**)      |
| `STORAGE_DRIVER`                | `supabase`                                        |
| `SUPABASE_STORAGE_BUCKET`       | `qirtas-posts`                                    |
| `EMAIL_DRIVER`                  | `off`                                             |
| `LEAD_SESSION_SECRET`           | Fresh 32-byte hex                                 |
| `CRON_SECRET`                   | Fresh 32-byte hex                                 |
| `ALLOW_LOCAL_DRIVERS`           | **UNSET (ya `false`) — kabhi `true` mat rakhna!** |

Free-tier live abuse protection (**comments, likes, aur feedback routes live fail-closed hote hain agar yeh unset hon**):

- `RATE_LIMIT_DRIVER=upstash` + `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (Upstash Free Redis)
- `TURNSTILE_MODE=verify` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (Cloudflare Turnstile Free)

Deploy se pehle apni production env config check karein:

```bash
node --experimental-strip-types scripts/check-prod-env.ts --free-launch
```

## 4. Deploy & Upload Verified PDFs

1. Apna verified repo GitHub par push karein aur Vercel Hobby par import karein (framework: Next.js, build command: `pnpm build`).
2. `https://<your-project>.vercel.app/api/health` open karke confirm karein response `{"ok":true,"db":"ok"}` aa raha hai.
3. `https://<your-project>.vercel.app/admin/login` open karein, TOTP MFA enroll karein.
4. Jab `node scripts/content-status.mjs --require-verified` pass ho jaaye aur `node scripts/generate-pdfs.mjs` se fresh PDFs ban jaayein, to `/admin` par jakar dono clickable PDFs (`Qirtas_Ramadan_Planner_2026-2027.pdf` aur `Qirtas_Tahajjud_Planner.pdf`) + unke cover PNGs upload karke publish karein.
   - Vercel Hobby par `STORAGE_DRIVER=supabase` direct browser signed upload URL use karta hai, isliye **35 MB tak ki PDFs** bina Vercel 4.5 MB limit se takraye upload ho jaati hain.
   - Note: Word/Excel/PPT files upload nahi hongi — unhe **Export → PDF** (ya table ke liye **CSV**) karke upload karein.

## 5. Supabase Free-Tier Keep-Alive (GitHub Actions)

Free Supabase projects 7 din inactivity par pause ho sakte hain. Repo mein `.github/workflows/keepalive.yml` ready hai jo har 3 din `/api/health` ko ping karta hai:

1. GitHub Repo → Settings → Secrets and variables → Actions → **Variables** tab.
2. Naya variable banayein:
   - Name: `APP_HEALTH_URL`
   - Value: `https://<your-project>.vercel.app/api/health`
3. Actions tab se ek baar manually **Run workflow** karke green verify kar lein.
4. **Dhyan rahe:** GitHub Actions ~60 din tak koi commit na hone par scheduled workflows ko auto-disable kar sakta hai. Mahine mein ek baar Actions tab check karein, ya backup ke taur par free external cron ping (jaise `cron-job.org`) se `/api/health` ko har 3 din ping karwa dein.

## 6. Future Upgrade Path (Jab Users Ya Budget Badhe)

- **Custom Domain + Email Delivery:** Domain add karke Resend verify karein aur Vercel envs update karein: `EMAIL_DRIVER=resend`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_WEBHOOK_SECRET`. Landing page par optional email-save form automatically wapas aa jayega.
- **Cloudflare R2 Storage:** High download bandwidth par `STORAGE_DRIVER=r2` + `R2_*` credentials set kar dein (code already ready hai!).
