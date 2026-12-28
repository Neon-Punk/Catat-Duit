# CatatDuit (Supabase + Vercel)

## 1. Supabase
1. Buat project baru.
2. SQL Editor → tempel isi `supabase/skema.sql` → Run.
3. Authentication → Users → Add user (email + kata sandi, centang Auto Confirm User).
4. Authentication → Sign In / Providers → matikan "Allow new users to sign up".
5. Project Settings → API: salin Project URL dan publishable (atau anon) key ke `config.js`.

## 2. GitHub
Unggah seluruh isi folder ini (termasuk folder `api` dan `supabase`) ke repo. Repo boleh private.

## 3. Vercel
1. Add New → Project → Import repo. Framework Preset: Other. Tanpa build command.
2. Settings → Environment Variables:
   - `SUPABASE_URL`  : sama dengan di config.js
   - `SUPABASE_KEY`  : sama dengan di config.js
   - `GEMINI_API_KEY`: dari https://aistudio.google.com/apikey
   - `GEMINI_MODEL`  : opsional, bawaan gemini-3.8-flash
3. Deploy (atau Redeploy setelah mengubah variable).

## 4. HP
Buka alamat Vercel → masuk → Instal aplikasi / Tambahkan ke Layar Utama.

## Catatan
- Jangan taruh secret/service_role key atau API key Gemini di file repo.
- Bisa mencatat saat offline; terkirim otomatis saat online.
- Project Supabase gratis bisa dijeda bila lama tidak dipakai; aktifkan lagi dari dashboard.
