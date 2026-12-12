# ScopeCheck — STATUS (13 Des 2026)

## Selesai
- App Vite+React+TS statis, logika scope matching client-side, 40/40 unit test hijau, build sukses.
- Repo publik: https://github.com/buanakeling12/scopecheck-amplify (main)
- Artikel 883 kata: ARTICLE.md
- Demo video 1:48 (9,4 MB, 1080p): demo-video.mp4 (workspace, belum upload)
- Riset Agent Toolkit: AGENT-TOOLKIT.md

## ⚠️ KRITIS — eligibility
Sumber sekunder menyebut Indonesia dikecualikan dari hackathon; halaman resmi hanya
"some countries can't enter, see Rules" dan tab Rules belum terverifikasi langsung.
WAJIB cek tab Rules di browser live sebelum submit. Kalau Indonesia excluded:
jangan submit sebagai residen Indonesia; app tetap berguna + portofolio.

## Sisa (supri/janusz, butuh akun AWS janusz)
1. Cek Rules eligibility Indonesia di Builder Center (browser live).
2. Install Amplify skill + simpan bukti: `aws agent-toolkit add-skill --skill-name aws-amplify`
   (AWS CLI ≥2.43 untuk amplifygen3) — screenshot/log install + list-installed-skills +
   transkrip sesi + output deploy.
3. Deploy Amplify free tier: console Amplify → Host web app → GitHub
   buanakeling12/scopecheck-amplify (main) → amplify.yml terdeteksi otomatis →
   live URL publik, jaga tetap hidup selama judging.
4. Upload demo video (YouTube unlisted) + submit Builder Center: live URL, repo,
   video, artikel, 1 category tag (Workplace Efficiency), bukti skill.
Deadline: 15 Jan 2027.
