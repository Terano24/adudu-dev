# SenaFlow

Platform manajemen proyek Agile untuk Antasena Team ITS: papan Kanban dengan DoD gatekeeper, Product Backlog,
dashboard telemetri kendaraan, Knowledge Vault, onboarding, dan arsip evaluasi.

- Frontend: React 18 + Vite 5 + React Router 6
- Backend: Vercel Function (`api/index.js`) dengan router di `server/`, database Postgres (Neon di production)
- Telemetri: simulator Python + MQTT (Mosquitto dengan WebSocket)

## Struktur

```
api/            Satu Vercel Function untuk semua endpoint /api
server/         Router, autentikasi, RBAC, dan endpoint (server/routes)
db/             Migrasi SQL (db/migrations) dan seed (db/seed)
src/            Aplikasi React (pages, features, components, styles)
simulator/      Simulator telemetri MQTT (Python) dan konfigurasi Mosquitto
scripts/        Perintah database, impor telemetri, seed Vault, buat akun
tests/unit/     Tes API dan aturan bisnis (node:test, butuh Postgres)
e2e/            Tes end-to-end Playwright (desktop dan mobile)
docs/           Product backlog, catatan sprint, ROLLOUT.md
```

## Setup lokal

Kebutuhan: Node.js 22+, Postgres 14+ (lokal atau `docker compose up -d db`), Python 3.9+ (untuk simulator dan tesnya).

```bash
npm install
cp .env.example .env               # sesuaikan DATABASE_URL
createdb senaflow_dev              # atau pakai Postgres dari docker compose
npm run db:seed                    # migrasi + data awal + akun demo (SEED_DEMO=true)
npm run dev                        # http://localhost:5173 (API ikut berjalan di /api)
```

Akun demo lokal (password = username): `admin` (Admin/PO), `anggota` (Anggota Tim), `alumni` (Alumni Reviewer).
Akun demo hanya ada jika `SEED_DEMO=true`, dan tombolnya tidak tampil di build production.

## Variabel environment

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | Koneksi Postgres. Production: connection string pooled Neon. |
| `SESSION_SECRET` | Penanda tangan cookie sesi, minimal 32 karakter. Wajib di production. |
| `SEED_DEMO` | `true` agar `db:seed` membuat akun dan data demo. Jangan diisi di production. |
| `ENABLE_DEV_TOOLS` | `true` untuk endpoint reset data saat development. Selalu mati di production. |
| `VITE_MQTT_WS_URL` | Opsional. URL broker MQTT WebSocket untuk mode Live telemetri. |
| `VITE_MQTT_USERNAME`, `VITE_MQTT_PASSWORD` | Opsional. Akun broker khusus subscribe (terlihat di browser). |
| `DATABASE_URL_TEST`, `DATABASE_URL_E2E` | Database untuk tes. Default `senaflow_test` dan `senaflow_e2e` di localhost. |

## Perintah penting

| Perintah | Keterangan |
|---|---|
| `npm run dev` | Server pengembangan dengan API |
| `npm run build` / `npm run preview` | Build production dan pratinjaunya (dengan API) |
| `npm run lint` / `npm run typecheck` | ESLint dan pemeriksaan tipe (TypeScript checkJs) |
| `npm test` | Tes simulator, tes API (database `senaflow_test`), dan skrip verifikasi. Jalankan `npm run build` dulu. |
| `npm run test:e2e` | Playwright di build production, desktop dan mobile (database `senaflow_e2e`) |
| `npm run db:migrate` | Jalankan migrasi yang belum ada |
| `npm run db:seed` | Migrasi + data awal (hanya jika database masih kosong) |
| `npm run db:reset` | Hapus semua tabel lalu seed ulang (khusus lokal) |
| `npm run seed:vault` | Isi Vault dengan 18 dokumen contoh fiktif + PDF (menolak production tanpa `--force`) |
| `npm run telemetry:import -- <file>` | Impor hasil simulator (.json/.csv) sebagai run Replay |
| `npm run user:create -- …` | Buat atau perbarui akun pengguna (lihat docs/ROLLOUT.md) |
| `npm run test:sim` | Tes simulator saja |

Persiapan tes pertama kali: `createdb senaflow_test && createdb senaflow_e2e && npx playwright install chromium`.

## Simulator telemetri

Lihat [simulator/README.md](simulator/README.md). Singkatnya: `docker compose up -d mqtt`, lalu
`python simulator/sim.py --laps 5`. Dashboard menampilkan label "Live" selama data masuk.

## Rollout

Checklist production (env, migrasi, akun, data contoh, backup, rollback) ada di [docs/ROLLOUT.md](docs/ROLLOUT.md).
CI (`.github/workflows/ci.yml`) menjalankan lint, typecheck, build, unit test, dan E2E di setiap pull request.
