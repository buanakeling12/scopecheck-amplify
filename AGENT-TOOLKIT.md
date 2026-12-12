# AWS Agent Toolkit + Amplify Skill — Riset untuk Hackathon "Amplify Your Ideas"

> Riset web publik 13 Des 2026 (01:41 WIB). Tanpa login akun apa pun, tanpa install.
> Sumber resmi AWS diutamakan. Yang belum terverifikasi ditandai eksplisit di §6.
> Deadline hackathon: **15 Jan 2027** (halaman resmi: "Projects due by January 15").

---

## ⚠️ TEMUAN KRITIS DULU: Indonesia kemungkinan DIKECUALIKAN

- Halaman resmi hackathon hanya bilang: *"Builders 18 or older with a builder.aws.com profile. Some countries and all Amazon and AWS employees can't enter. See Rules for the full list of exclusions."*
- Tab **Rules** di halaman resmi (`?tab=rules`) **tidak ter-ekstrak** lewat fetch teks (konten JS) — daftar negara resminya **belum terverifikasi langsung dari AWS** dalam riset ini.
- Sumber sekunder (AI Contest Radar, mengutip notice resmi) mencantumkan daftar eksklusi yang **termasuk Indonesia**: Afghanistan, Argentina, Australia, Brazil, Brunei, Croatia, Hong Kong, **Indonesia**, Italy, Kuwait, Malta, Philippines, Portugal, Qatar, Thailand, Uruguay, Vietnam, Saudi Arabia, Singapore, Russia, Cuba, Iran, North Korea, Belarus, Crimea, DPR/LPR, UAE. Juga: 1 entry per orang/tim maks 5.
  - Sumber: https://radar.experiencedb.kr/en/contest/manual-reviewed-2c666dcf696422eb0022a29785144b55a14e0291963be4b8017b7866acfc3454--1/
- **Implikasi:** sebelum build apa pun, verifikasi daftar eksklusi di tab Rules halaman resmi (perlu browser live / login Builder Center). Kalau Indonesia memang terlarang, entry dari janusz (residen Indonesia) tidak eligible untuk hadiah — build hanya masuk akal sebagai portofolio/artikel, bukan kompetisi.

---

## 1. Apa itu AWS Agent Toolkit (Agent Toolkit for AWS)

Lapisan AWS-facing untuk AI coding agent yang sudah dipakai developer (Kiro, Claude Code, Cursor, Codex, Devin, Windsurf, Cline, VS Code, GitHub Copilot, agent MCP-compatible lain). **Bukan agent sendiri** — tidak punya chat interface/model; ia memberi agent: tools, pengetahuan docs terkini, dan guardrails IAM untuk build/deploy/manage app di AWS.

Empat komponen (docs resmi):

1. **AWS MCP Server** — server managed/remote via Model Context Protocol. Agent bisa search/read dokumentasi AWS (tanpa kredensial), dan menjalankan AWS CLI/API calls dengan kredensial IAM pengguna. Ada CloudWatch metrics, IAM access control, condition keys `aws:ViaAWSMCPService` / `aws:CalledViaAWSMCP`, CloudTrail logging.
2. **Agent Skills** — paket kurasi berisi instruksi (Markdown), script, dan reference material untuk tugas AWS spesifik. Agent load on-demand (discover/retrieve hanya yang relevan) atau terinstall lokal via plugin. Dikelola tim layanan AWS, open source di GitHub `aws/agent-toolkit-for-aws`.
3. **Plugins** — paket single-install (Claude Code, Codex, Devin; halaman produk juga menyebut Kiro/Cursor) yang membundel konfigurasi AWS MCP Server + set skill kurasi.
4. **Rules files** — file konfigurasi level project: instruksi persisten (pakai MCP Server untuk API call, cari skill sebelum mulai, verifikasi ke docs terkini, prefer IaC).

Harga: **tanpa biaya tambahan**; bayar hanya resource AWS yang diprovision agent.

Sumber resmi:
- Docs: https://docs.aws.amazon.com/aws-mcp/latest/userguide/what-is-mcp-server.html
- Produk: https://aws.amazon.com/products/developer-tools/agent-toolkit-for-aws/
- Blog CLI: https://aws.amazon.com/blogs/developer/get-started-with-the-agent-toolkit-for-aws-in-the-aws-cli/

## 2. Apa itu Amplify skill di dalamnya

Skill bernama **`aws-amplify`** di repo `aws/agent-toolkit-for-aws`. Isinya: instruksi teruji/version-specific agar agent tidak menebak perintah Amplify — terutama CLI baru **Amplify Gen 3** (`aws amplifygen3` di AWS CLI) dan Gen 2.

- Trigger: deploy/host website/web app ke AWS; React/Next.js/Nuxt/Astro/SvelteKit/Vue/Vite/static site; database, sign-up, per-user data app — bahkan kalau kata "Amplify" tidak disebut.
- Deteksi generasi dari file project, CLI tidak boleh dicampur:
  - `amplify.jsonc` → **Gen 3** (`aws amplifygen3`)
  - `amplify/backend.ts` / `@aws-amplify/backend` / `amplify_outputs.json` → **Gen 2** (`npx ampx`, `aws amplify`)
  - Gen 1 tidak dicakup.
- Gen 3 (yang relevan hackathon, "new AWS Amplify", free Basic plan): hosting + backend dalam satu CLI — shareable URL, environment `preview`/`production`, Git/PR/GitHub Actions deploy, rollback, gradual rollout, env vars, secrets, logs, custom domain, firewall, VPC, employee-only env (OIDC), integrations (mis. Bedrock, S3). Backend: managed Postgres, sign-in email/password default, Data API dengan row-level security, migrations (SQL), local stack.
- Guardrail skill: verifikasi kredensial dulu (`aws amplifygen3 app list`), build lokal dulu (`npm run build`), **tunggu persetujuan user sebelum deploy production / hapus apa pun**.
- Skill bisa dimuat lokal (terinstall di filesystem agent) atau via AWS MCP `retrieve_skill` (tidak terinstall lokal; reference/script diambil via tool itu).
- Artikel Builder resmi menyebut versi teruji: "AWS Amplify skill v3" (Des 2026, AWS CLI 2.43.3, Kiro).

Catatan: detail isi SKILL.md di atas sebagian dari mirror pihak ketiga atas repo resmi (affpapa/yourai.tools/aitoolsradar mengutip SKILL.md Apache-2.0 dari `aws/agent-toolkit-for-aws`); jalur skill di repo berubah antar versi (pernah `skills/specialized-skills/web-and-mobile-development/aws-amplify/`, belakangan `skills/core-skills/aws-amplify/`) — jangan hardcode path, pakai perintah install resmi.

## 3. Cara install (perintah persis)

### Prasyarat
- Coding agent terinstall (Kiro/Claude Code/Codex/Cursor/dll).
- AWS CLI v2 — blog toolkit: **≥ 2.35.0**; artikel Amplify full-stack: **`aws amplifygen3` butuh ≥ 2.43.0** (cek `aws --version`, update `aws update` bila ≥2.36, verifikasi `aws amplifygen3 help` — `invalid choice` = CLI terlalu tua).
- Node.js: artikel React starter ≥ 22.22 + npm ≥ 10; artikel full-stack Next.js ≥ 22.12.
- Akun AWS + sign-in (`aws login`) untuk deploy; docs search/skill discovery tidak butuh kredensial. Halaman produk juga menyebut `uv` (menjalankan MCP proxy) sebagai prasyarat jalur plugin/MCP, kredensial AWS opsional kecuali API call.

### Jalur A — Setup toolkit penuh via AWS CLI (resmi, blog AWS)
```bash
aws configure agent-toolkit          # wizard interaktif: deteksi agent, install skill default + konfigurasi MCP Server
aws configure agent-toolkit --yes    # non-interaktif (CI/devcontainer), terima default
```

### Jalur B — Install Amplify skill saja via AWS CLI (resmi, artikel Builder)
```bash
aws agent-toolkit add-skill --skill-name aws-amplify
```
Lalu **restart agent** agar skill termuat. Manajemen skill lain:
```bash
aws agent-toolkit list-installed-skills
aws agent-toolkit search-skills --search-query <kata>
aws agent-toolkit update-skill <nama>
aws agent-toolkit remove-skill <nama>
```
(`add-skill` install ke tiap agent terdeteksi; `--agent` untuk target spesifik.)

### Jalur C — Prompt dari AWS Console (resmi, artikel Builder React)
1. Sign in AWS Management Console → banner **"Connect your AI coding agent to AWS"** di Console Home.
2. **Copy agent prompt** (sudah berisi Region project).
3. Paste ke coding agent di folder kosong, ikuti prosesnya: agent install AWS CLI bila belum ada, `aws login` (browser terbuka sekali), setup AWS MCP Server + core AWS skills + AWS rules. Sign-in tersimpan sebagai **profile**; nama profile harus sama di terminal dan `AWS_MCP_PROXY_PROFILES` di konfigurasi MCP agent.

### Jalur D — npx skills (resmi di artikel Builder; varian pihak ketiga beda tipis)
Artikel Builder resmi (persis):
```bash
npx skills add aws/agent-toolkit-for-aws/skills --skill aws-amplify
```
Varian yang muncul di listing pihak ketiga (jangan campur tanpa cek): `npx skills add aws/agent-toolkit-for-aws --skill aws-amplify` (opsional `-a claude-code`).

### Jalur E — Plugin per agent (halaman produk resmi, ringkas)
- Claude Code: `/plugin install aws-core@claude-plugins-official` lalu `/reload-plugins`
- Codex: `codex plugin marketplace add aws/agent-toolkit-for-aws`
- Devin: prompt `Install the Agent Toolkit for AWS plugin`
- Kiro: tambah konfigurasi MCP server ke `~/.kiro/settings/mcp.json`; skill via `npx skills add aws/agent-toolkit-for-aws/skills`

**Rekomendasi untuk hackathon:** Jalur B (`aws agent-toolkit add-skill --skill-name aws-amplify`) — ini perintah yang ditampilkan artikel resmi Amplify dan paling langsung membuktikan "Amplify skill installed in the AWS Agent Toolkit". Simpan output terminalnya sebagai bukti (lihat §5).

## 4. Bagaimana skill dipakai membangun app Amplify

Pola kerja: buka agent di folder app, minta outcome dalam bahasa natural; skill membuat agent menjalankan perintah `aws amplifygen3` yang benar + cek prasyarat, bukan tebakan. Contoh prompt resmi: *"Deploy this app to AWS Amplify and give me the preview URL. Build it locally with npm run build first. Don't deploy to production unless I say yes."* / *"Add a page where people sign up with email and password, add notes, and see only their own notes. Create the table with a migration."*

Alur perintah Gen 3 (artikel resmi Builder):

```bash
# 1. Inisialisasi lokal (hanya file lokal, belum ada resource AWS)
aws amplifygen3 local init                 # static/frontend; deteksi framework, tulis amplify.jsonc
aws amplifygen3 local init --type fullstack # + backend: amplify.jsonc, folder migrations/, client library

# 2. (Full-stack) jalan lokal: backend + tabel + dev server
aws amplifygen3 local run
aws amplifygen3 local stop                 # stop backend, data lokal tetap

# 3. Sign-in lalu deploy preview (deploy pertama membuat app+backend di akun)
aws login
aws amplifygen3 app list                   # verifikasi kredensial/region; akun baru: "No apps found..."
aws amplifygen3 deploy                     # → preview URL https://preview-<id>--<app>.amplify.app

# 4. Production setelah preview oke (agent wajib minta izin dulu)
aws amplifygen3 deploy --env production    # → https://<app>.amplify.app (stabil antar deploy)

# 5. Opsional: deploy otomatis dari GitHub (push main → production, branch/PR → preview)
aws amplifygen3 app edit --git . --git-branch main

# Lainnya
aws amplifygen3 rollback --env production
aws amplifygen3 backend resume             # Basic plan: backend pause bila 7 hari tak dipakai; data tetap
```

Detail penting:
- `amplify.jsonc` = konfigurasi build (`name`, `env.production/preview`, `deploy.install/build/output_directory`, `spa_fallback`). `local init` menulisnya otomatis — tidak ditulis manual.
- `deploy` meng-upload file folder lokal (bukan GitHub; perubahan uncommitted ikut, `.gitignore` dilewati), build di AWS, serve via CDN, output berisi URL `Visit:` + konfirmasi HTTP 200. Klaim artikel: deploy < 8 detik (starter statis); deploy full-stack pertama bisa beberapa menit (pembuatan database).
- Preview & production: environment terpisah — database, user, env vars/secrets sendiri-sendiri; tidak ada yang tercopy antar environment. Keduanya public URL; production URL yang dibagikan/disubmit.
- Free Basic plan: hosting + backend + firewall, allowance bulanan, 2 environment/app. Integrasi layanan lain (Bedrock/S3) **di luar** plan — ditagih tarif masing-masing.
- Session sign-in bisa expire: `aws login --profile <nama>`, lalu restart MCP server di agent. Error `explicit deny in a service control policy` = region profile salah; set region project / tambah `--region`.

Sumber resmi:
- Full-stack: https://builder.aws.com/content/3NAOwCCvWFVv6OBDblSEhXcaFDk
- React/static: https://builder.aws.com/content/3NCbA1bLrcOv1cp3BniCYvBTe1v/how-to-deploy-a-react-app-for-free-with-aws-amplify

## 5. Bukti/submission yang diminta hackathon

Halaman resmi: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas
Launch 7 Des 2026, **projects due 15 Jan 2027**. Hadiah: $100.000 cash pool + AWS Promotional Credits + swag; 5 Category Champion × ($15.000 + $5.000 credits), 5 Runner-up × ($5.000 + $5.000 credits), showcase + demo re:Invent 2027 + swag bundle + sertifikat.

Setiap submission **wajib** berisi 8 hal (persis halaman resmi):

1. **Agent Toolkit:** *Proof that the Amplify skill was installed in the AWS Agent Toolkit, and used to build your app.*
2. **Amplify deployment:** web app terdeploy di AWS Amplify, dibangun di **free tier**.
3. **Live app:** app berfungsi, bisa diakses siapa pun di **public URL selama judging** — tidak live = tidak lanjut ke judging.
4. **GitHub repo:** link repo berisi kode app + README.
5. **Demo video:** < 3 menit, menunjukkan app beraksi (detail di Rules).
6. **Artikel 500+ kata:** overview build, kenapa penting/problem yang diselesaikan, momen "aha", tip/resource komunitas yang membantu, pelajaran & yang akan dilakukan berbeda, **biaya menjalankan app**.
7. **Category tag** satu di project Builder Center: `#workplace-efficiency` / `#daily-life-enhancement` / `#commercial-potential` / `#social-good` / `#personal-expression`.
8. **Original work:** app belum pernah dipublikasikan sebelumnya.

Kategori: Workplace efficiency (mis. meeting notes summarizer), Daily life enhancement (meal planner + grocery list), Commercial potential (booking site layanan lokal), Social good (pendidikan/kesehatan/climate resilience untuk komunitas underserved), Personal expression (portfolio builder).

Penilaian: Gate 1 AI+human → 100 semi-finalis; Gate 2 human (AWS experts) → 50 finalis; finalis dapat feedback + 1 minggu revisi; Gate 3 human → 10 pemenang (2/kategori). Skor 25% × 4: technical innovation & originality, craft & execution, usefulness & impact, creativity & storytelling. Timeline: Gate 1 minggu 18 Jan, Gate 2 minggu 25 Jan, revisi minggu 1 Feb, Gate 3 minggu 8 Feb, pengumuman minggu 22 Feb.

### Soal bentuk "proof" skill — yang diketahui & yang tidak
- Halaman resmi **tidak merinci format bukti** (screenshot? log? deskripsi?) di teks yang ter-ekstrak; rincian kemungkinan di tab Rules / form submission (butuh login) — **belum terverifikasi**.
- Praktik yang masuk akal & disebut sumber sekunder: log sesi agent yang menunjukkan skill ter-load di awal (mis. Claude Code memuat `aws-amplify` sebagai langkah pertama — "that call sits at the top of its log, which is the kind of proof the entry asks for", news.sulat.com), screenshot/output `aws agent-toolkit add-skill --skill-name aws-amplify` + `aws agent-toolkit list-installed-skills`, dan penjelasan pemakaian skill di artikel 500 kata.
- **Rekomendasi aman:** sejak awal simpan (a) screenshot+log install skill, (b) output `list-installed-skills`, (c) transkrip/log sesi agent saat build+deploy (termasuk pemuatan skill dan perintah `amplifygen3`), (d) screenshot deploy output berisi production URL. Dengan itu format apa pun yang diminta form (upload gambar/teks/link) bisa dipenuhi. Ini rekomendasi, bukan kutipan aturan.

## 6. Belum terverifikasi / perlu cek lanjutan

1. **Daftar negara terlarang resmi** (termasuk status Indonesia) — tab Rules tidak ter-ekstrak via fetch; baru dari sumber sekunder. **Wajib verifikasi di browser live sebelum investasi build.**
2. **Format persis bukti Amplify skill** dan field form submission — kemungkinan di Rules/form login; belum terlihat.
3. **Jam & timezone deadline 15 Jan 2027** — halaman resmi hanya "January 15"; sumber sekunder menyebut 11:59 PM PST 15 Jan (= 16 Jan ~14:59 WIB) dan satu sumber mencatat inkonsistensi teks rules (30 Jan) vs header/timeline (15 Jan) — pakai 15 Jan sebagai batas aman, verifikasi jamnya di Rules.
4. Detail demo video (hosting, format) — halaman resmi merujuk ke Rules.
5. Apakah akun AWS free plan janusz yang ada memenuhi syarat "Amplify free tier/Basic plan" dan region yang didukung Amplify Gen 3 — belum dicek (riset ini tanpa login, sesuai instruksi).
6. Isi SKILL.md versi terkini persisnya — dikutip via mirror pihak ketiga atas repo resmi; path folder skill di repo berubah antar versi.

## Sumber

Resmi AWS:
- Hackathon: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas
- Docs Agent Toolkit: https://docs.aws.amazon.com/aws-mcp/latest/userguide/what-is-mcp-server.html
- Produk Agent Toolkit: https://aws.amazon.com/products/developer-tools/agent-toolkit-for-aws/
- Blog install via CLI: https://aws.amazon.com/blogs/developer/get-started-with-the-agent-toolkit-for-aws-in-the-aws-cli/
- Builder full-stack Amplify: https://builder.aws.com/content/3NAOwCCvWFVv6OBDblSEhXcaFDk
- Builder React Amplify: https://builder.aws.com/content/3NCbA1bLrcOv1cp3BniCYvBTe1v/how-to-deploy-a-react-app-for-free-with-aws-amplify

Sekunder (ditandai di teks): radar.experiencedb.kr (daftar eksklusi), news.sulat.com (praktik bukti log), listing skill pihak ketiga (isi SKILL.md).
