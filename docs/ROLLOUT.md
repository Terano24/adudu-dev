# Rollout SenaFlow ke production

Panduan memindahkan SenaFlow dari pengembangan ke pemakaian tim Antasena di Vercel.
Centang setiap langkah sebelum mengumumkan platform ke tim.

## 1. Environment production (Vercel → Settings → Environment Variables)

- [ ] `DATABASE_URL`: connection string **pooled** Neon, mis.
      `postgres://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`
- [ ] `SESSION_SECRET`: minimal 32 karakter acak. Tanpa variabel ini, API production menolak semua request.
      Buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
- [ ] `SEED_DEMO`: **jangan diisi**. Jika diisi, `npm run db:seed` membuat akun demo `admin/admin`.
- [ ] `ENABLE_DEV_TOOLS`: **jangan diisi**. Reset data dan ganti peran sudah otomatis mati di build production.
- [ ] Opsional, untuk mode Live telemetri: `VITE_MQTT_WS_URL` (broker `wss://`), serta `VITE_MQTT_USERNAME` dan
      `VITE_MQTT_PASSWORD` untuk akun yang **hanya boleh subscribe**. Nilai `VITE_*` terlihat di browser.
- [ ] Redeploy setelah mengubah variabel `VITE_*`, karena nilainya ditanam saat build.

## 2. Migrasi database

Jalankan dari komputer dengan `DATABASE_URL` diarahkan ke Neon production:

```bash
DATABASE_URL="postgres://…neon.tech/neondb?sslmode=require" npm run db:seed
```

- [ ] `db:seed` menjalankan semua migrasi lalu mengisi data dasar: epic, sprint, backlog, dan template DoD.
      Akun dan data demo tidak ikut tanpa `SEED_DEMO=true`.
- [ ] Untuk pembaruan berikutnya cukup jalankan `npm run db:migrate`. Migrasi hanya maju, jadi **backup dulu** (langkah 5).
- [ ] Data lama di localStorage browser tidak berpindah otomatis. Masukkan ulang card yang masih dipakai.

## 3. Akun pengguna

- [ ] Buat akun tiap anggota (ulangi per orang):

```bash
DATABASE_URL="…" npm run user:create -- --username agung --name "I Nyoman Agung" --role "Admin/PO"
DATABASE_URL="…" npm run user:create -- --username dimas --name "Dimas" --role "Anggota Tim" --assignee "Dimas"
DATABASE_URL="…" npm run user:create -- --username reza --name "Ir. Ahmad Reza" --role "Alumni Reviewer"
```

- [ ] Password sementara dicetak sekali di terminal. Kirim lewat pesan pribadi, jangan di grup.
- [ ] `--assignee` harus sama persis dengan nama di kolom assignee card agar notifikasi "di-assign" sampai.
- [ ] Reset password: tambahkan `--reset-password` pada perintah yang sama.

## 4. Hapus data contoh dan alat dev

- [ ] Jika pernah menjalankan `npm run seed:vault -- --force` di production: buka Vault sebagai Admin/PO lalu klik
      **Hapus semua contoh**.
- [ ] Pastikan halaman login tidak menampilkan tombol akun pengujian, dan menu profil tidak punya "Ganti peran cepat".
      Keduanya otomatis hilang di build production.
- [ ] Hapus run telemetri contoh jika ada: `delete from telemetry_runs where source = 'simulation';` (opsional).

## 5. Backup

- [ ] Aktifkan **point-in-time restore** di Neon (cek masa simpannya sesuai paket).
- [ ] Sebelum setiap migrasi, buat branch cadangan di Neon (Console → Branches → Create branch) atau jalankan:
      `pg_dump "$DATABASE_URL" --format=custom --file=senaflow-$(date +%F).dump`
- [ ] Simpan file dump di lokasi yang hanya bisa diakses pengurus. File berisi hash password dan PDF Vault.

## 6. Rencana rollback

1. **Masalah tampilan atau kode:** Vercel → Deployments → pilih deployment sebelumnya → **Instant Rollback**.
2. **Masalah data akibat migrasi:** pulihkan dari branch cadangan Neon atau
   `pg_restore --clean --dbname="$DATABASE_URL" senaflow-YYYY-MM-DD.dump`, lalu rollback deployment ke versi yang
   cocok dengan skema tersebut.
3. Umumkan ke tim jika ada data yang hilang sejak backup terakhir.

## 7. Uji setelah deploy

- [ ] Login dengan tiga peran (buat satu akun uji per peran, hapus setelah selesai).
- [ ] Alumni tidak bisa membuat, memindahkan, atau menghapus card.
- [ ] Card tidak bisa Done sebelum DoD lengkap dan disetujui.
- [ ] Unggah dan unduh PDF di Vault.
- [ ] Notifikasi muncul saat rekan berkomentar.
- [ ] Telemetri menampilkan "Replay"; "Live" hanya muncul saat simulator mengirim data.

## Menjalankan simulator telemetri

Detail lengkap ada di [simulator/README.md](../simulator/README.md).

```bash
docker compose up -d mqtt                    # broker lokal: TCP 1883, WebSocket 9001
cd simulator && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python sim.py --broker localhost --vehicle FALCON-211 --run RUN-2026-004 --rate 2 --laps 5
```

- Mode Live di dashboard: isi `VITE_MQTT_WS_URL=ws://localhost:9001` di `.env`, lalu jalankan `npm run dev`.
- Menyimpan run untuk Replay:
  `python sim.py --offline --laps 8 --run RUN-2026-004 --output RUN-2026-004.json`, lalu
  `npm run telemetry:import -- simulator/RUN-2026-004.json`.
- Production: arahkan simulator ke broker publik (`--broker`, `--port`, `--username`, `--password`) yang juga punya
  listener WebSocket TLS untuk dashboard.
