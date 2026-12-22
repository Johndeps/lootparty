# Langkah tersisa untuk Abang — Codegeist ShipCheck
Deadline submit: 23 Des 2026 03.00 WIB. Akun Atlassian sudah dibuat Abang
15 Des (login Google). Token TIDAK PERNAH lewat chat.

## Klik Abang (dari HP, ±5 menit)
1. Buat dev site gratis: buka https://go.atlassian.com/cloud-dev
   (atau developer.atlassian.com → "Create a cloud dev site").
   Nama site yang disarankan: **shipcheck-demo**
   → hasilnya shipcheck-demo.atlassian.net (bila nama diambil, pakai
   shipcheck-reborn; kabari saya nama finalnya saja, bukan token).
   Pilih Jira saat diminta produk; paket Free.
2. Buat API token: https://id.atlassian.com/manage-profile/security/api-tokens
   → Create API token → label "forge-shipcheck" → salin tokennya.
   JANGAN kirim token ke chat. Token dimasukkan lewat jalur aman:
   saya buka sesi browser/terminal di sini, Abang tempel sendiri di kolom
   yang muncul (forge login meminta email + token), atau secure entry
   bila tersedia. Setelah login sekali, token tidak perlu diulang.

## Sesudah itu saya yang kerjakan (tanpa klik Abang)
3. `forge register` (mengisi app id di manifest.yml), `npm run build`,
   `forge deploy`, `forge install` ke site Abang (Jira).
4. Buat project demo (key SHIP) + jalankan scripts/seed-demo.js
   (5 issue: critical/at-risk/watch/healthy + 1 link blocked, diverifikasi read-back oleh seed).
5. Verifikasi panel ShipCheck tampil di issue, rekam video demo <5 menit
   sesuai VIDEO-SCRIPT.md, isi formulir Devpost dari DEVPOST-FINAL.md.

## Klik terakhir Abang
6. Periksa draf Devpost, centang deklarasi, klik Submit sendiri.

## Pembaruan 22 Des 2026 sore
Site final Abang: wodomiasare.atlassian.net (shipcheck-demo bukan milik akun ini).
Token tersimpan di Secure Vault tidak bisa dipakai Forge CLI (Bearer ditolak,
CLI butuh email+token saat forge login). Gerbang tersisa satu: Abang tempel
token sendiri pada prompt forge login di sesi yang dibuka CEO. Sesudah itu
jalankan deploy-after-login.sh (register, test, build, deploy, install ke
wodomiasare.atlassian.net), seed demo, video, Devpost.

## Koreksi + jalur CI 22 Des 2026 16.00 WIB
Token yang benar untuk Forge CLI: **Create API token with scopes** (bukan
token biasa), app pilih **Forge**, scope rekomendasi default. Token biasa
yang dibuat sebelumnya tidak cukup untuk CLI.
Jalur tanpa tempel token di chat/terminal CEO: GitHub Actions
`.github/workflows/forge-deploy.yml` memakai secret repo FORGE_EMAIL +
FORGE_API_TOKEN (Abang tempel token scoped langsung di GitHub Settings >
Secrets, CEO tidak melihatnya), lalu Run workflow. Workflow: test, build,
whoami, register (personal, fallback Developer Space), deploy, install ke
wodomiasare.atlassian.net. Developer Space wajib untuk app baru dan bisa
meminta persetujuan billing; pemakaian kecil masuk allowance gratis, tapi
persetujuan billing tetap keputusan Abang.
