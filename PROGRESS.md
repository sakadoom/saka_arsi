# PROGRESS - Aplikasi Manajemen Proyek Gantt

Checklist fase dan acceptance. Jika sesi terputus, baca berkas ini lalu lanjutkan
dari item pertama yang belum dicentang.

## Fase 0 - Fondasi

- [x] Monorepo npm workspaces (`shared`, `server`, `client`)
- [x] `tsconfig.base.json` + tsconfig tiap workspace
- [x] Vite + React 18 + TypeScript + Tailwind CSS
- [x] Express kosong dengan `GET /api/health`
- [x] Skrip root: `dev`, `build`, `typecheck`, `test`, `db:migrate`, `db:seed`, `db:reset`
- [x] `.gitignore`, `.env.example`, `PROGRESS.md`
- [x] Gate: `npm install` sukses (426 paket)
- [x] Gate: `npm run typecheck` sukses

## Fase 1 - Mesin inti (`shared`)

- [x] 6.1 Tanggal UTC murni
- [x] 6.2 Kalender (weekend, holiday, nextWorkingDay, shiftWorkingDays, workingDaysBetween)
- [x] 6.3 Durasi hari kerja
- [x] 6.4 Dependensi FS/SS + lag
- [x] 6.5 Tugas induk (summary)
- [x] 6.6 Recompute (topological + roll-up)
- [x] 6.7 Aturan drag Gantt
- [x] 6.8 CPM / Critical Path
- [x] 6.9 PERT
- [x] 6.10 Biaya dan beban kerja
- [x] Skema zod + tipe
- [x] Unit test termasuk semua vektor uji 6.11 (96 test)
- [x] Gate: `npm test -w shared` lolos

## Fase 2 - Backend

- [x] Skema Prisma + migrasi (`server/prisma/migrations/20261014060018_init`)
- [x] Auth (register, login, me) + bcryptjs + jsonwebtoken
- [x] Middleware auth, error, validate
- [x] Rute projects, tasks, move, dependencies
- [x] Rute resources, assignments, calendar, holidays
- [x] Rute analysis
- [x] Service `recompute` dan `snapshot`
- [x] Cek kepemilikan (404 untuk bukan pemilik)
- [x] Seed idempoten (Bagian 9)
- [x] Test integrasi Supertest (auth, CRUD tugas, parent-child, FS/SS lag, siklus, kalender, assignment, analisis, akses lintas pengguna) - 64 test
- [x] Gate: typecheck + test server lolos
- [x] Gate: `npm run db:seed` berhasil

## Fase 3 - Frontend

- [x] Halaman Login, Register
- [x] Halaman Projects (daftar, buat, hapus)
- [x] Halaman Gantt (tabel WBS + timeline SVG, panah FS/SS, drag/resize, zoom, sorot jalur kritis)
- [x] Dialog tugas (semua field, predecessor, assignment, kolom otomatis read-only untuk induk)
- [x] Halaman Tim (CRUD, biaya, over-alokasi)
- [x] Halaman Kalender (weekend, libur, kalender mini)
- [x] Halaman Analisis (ringkasan, tabel CPM, jalur kritis, PERT)
- [x] Test komponen (bar Gantt, panah dependensi, validasi form tugas, node kritis PERT) - 16 test
- [x] Gate: typecheck, test, dan build client lolos

## Fase 4 - Integrasi dan verifikasi

- [x] `npm install` lolos
- [x] `npm run typecheck` lolos
- [x] `npm test` lolos (96 shared + 64 server + 16 client = 176 test)
- [x] `npm run build` lolos
- [x] `npm run dev`: `http://localhost:3001/api/health` dan `http://localhost:5173` merespons
- [x] Acceptance checklist Bagian 12 tercentang (33 pemeriksaan API + smoke test peramban)

## Fase 5 - Rapikan sebelum push

- [x] `.gitignore` mengecualikan `node_modules`, `dist`, `.env`, `*.db`, `*.db-journal`, `coverage`
- [x] `README.md` lengkap (fitur, stack, prasyarat, install, run, test, build, akun demo, API, Asumsi)
- [x] Tidak ada rahasia / `.env` / database yang ter-track (dipindai dengan `git check-ignore` dan grep pola token)
- [x] Gate: `git status` bersih dari berkas yang seharusnya diabaikan

## Fase 6 - Push ke GitHub

- [x] URL repository ditanyakan ke manusia (manusia memilih melakukan push sendiri)
- [x] `git init`, commit awal dibuat di branch `main` (`4205c68`, 101 berkas)
- [ ] `git remote add origin <URL>` dan `git push -u origin main` - dijalankan manusia
- [ ] Gate: `git log` ada commit dan `git push` sukses

Perintah yang perlu dijalankan manusia:

```bash
git remote add origin https://github.com/USERNAME/gantt-project-app.git
git push -u origin main
```

## Acceptance checklist (Bagian 12)

Cara verifikasi: 33 pemeriksaan melalui API hidup (`curl`/`fetch`) untuk setiap item,
ditambah smoke test peramban headless (Chrome) untuk halaman Gantt, Tim, Kalender, dan
Analisis, serta 176 test otomatis.

### Tugas
- [x] Tambah, ubah, dan hapus tugas berhasil
- [x] Durasi, tanggal mulai, prioritas, dan warna tersimpan
- [x] Sub-tugas (parent-child) bisa dibuat, dan induk menghitung rentang serta progres otomatis

### Dependensi dan Gantt
- [x] Predecessor FS dan SS dengan lag mengubah posisi bar sesuai 6.4 dan vektor uji 6.11
- [x] Bar Gantt tampil, ada panah dependensi (FS dan SS), dan bar bisa di-drag serta di-resize
- [x] Dependensi yang membentuk siklus ditolak dengan pesan jelas (`CYCLE_DETECTED`)

### Resource
- [x] Tambah anggota tim (nama, email, peran, gaji) dan alokasikan ke tugas
- [x] Biaya dan peringatan over-alokasi muncul benar

### Kalender
- [x] Ubah akhir pekan dan tambah hari libur, lalu jadwal bergeser otomatis
- [x] Durasi tidak menghitung akhir pekan dan hari libur

### Analisis
- [x] Halaman Analisis menampilkan Critical Path dan diagram PERT, node kritis berwarna merah

### Persistensi dan akun
- [x] Data tidak hilang saat halaman di-refresh (data berasal dari database)
- [x] Register, login, dan logout berfungsi, dan pengguna A tidak bisa melihat data pengguna B

### Repository
- [x] Ada folder `src` di tiap workspace, `package.json`, dan `README.md`
- [x] `node_modules`, `.env`, dan file database tidak ikut ter-commit
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lolos tanpa error
