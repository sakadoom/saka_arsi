# Aplikasi Manajemen Proyek Gantt Chart

Aplikasi web manajemen proyek berbasis **Gantt Chart**, multi-pengguna. Semua data
disimpan di database SQLite melalui REST API (bukan `localStorage`), sehingga data
tetap ada setelah halaman di-refresh.
<img width="1917" height="1030" alt="image" src="https://github.com/user-attachments/assets/e6550de1-6d1f-45bd-b063-dcb48f6db228" />
<img width="1897" height="1030" alt="image" src="https://github.com/user-attachments/assets/3d7fb4ea-c328-41d6-9e7a-2ba393874b36" />



Antarmuka berbahasa Indonesia.

## Daftar fitur

1. **Manajemen Tugas** - tambah, ubah, hapus tugas; durasi dalam hari kerja; tanggal
   mulai (batas "mulai paling awal"); prioritas Rendah/Sedang/Tinggi; warna indikator;
   sub-tugas (parent-child, maksimal 3 level); progres 0-100%.
2. **Predecessor dan Timeline** - hubungan **Finish-to-Start (FS)** dan
   **Start-to-Start (SS)** dengan lag hari kerja; Gantt Chart SVG dengan bar, panah
   dependensi, geser bar (drag) dan ubah durasi (resize), zoom Hari/Minggu/Bulan,
   garis "hari ini", arsiran akhir pekan dan hari libur, serta mode sorot jalur kritis.
3. **Manajemen Resource** - anggota tim (nama, email, peran, gaji per bulan); alokasi
   anggota ke tugas dengan persentase; biaya per tugas dan per anggota; peringatan
   over-alokasi.
4. **Kalender Proyek** - pengaturan akhir pekan (tujuh hari bisa dicentang) dan hari
   libur khusus; kalender bulanan mini; durasi tugas hanya menghitung hari kerja.
5. **Analisis Proyek** - Critical Path Method (CPM) dengan ES/EF/LS/LF/float, daftar
   jalur kritis, diagram PERT (activity-on-node) yang menampilkan durasi, ES/EF, LS/LF,
   slack, serta estimasi tiga titik `te = (o + 4m + p) / 6` beserta variansi dan
   simpangan bakunya.

Di luar cakupan (sesuai blueprint): kolaborasi real-time, ekspor PDF, notifikasi email,
multi-bahasa, dan deployment cloud.

## Tech stack

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, react-hook-form, zod |
| Backend | Node.js, Express, TypeScript (`tsx` untuk dev), zod, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit |
| Database | SQLite dengan Prisma ORM (`server/prisma/dev.db`) |
| Logika inti | Paket `shared` (TypeScript murni, dipakai server dan client) |
| Gantt dan PERT | Digambar sendiri dengan SVG, tanpa library Gantt eksternal |
| Test | Vitest, Supertest, Testing Library |
| Tooling | npm workspaces, concurrently |

Paket `shared` berisi mesin penjadwalan, kalender, CPM, PERT, biaya, tipe, dan skema zod.
Mesin yang sama dipakai server (sumber kebenaran, hasilnya disimpan ke database) dan
client (pratinjau saat drag), sehingga hasilnya selalu identik.

## Prasyarat

- Node.js 18 atau lebih baru (diuji pada Node 22)
- npm 9 atau lebih baru

## Instalasi

```bash
npm install
```

Perintah tersebut memasang seluruh dependensi workspace. Skrip `postinstall` juga:

1. membuat `server/.env` dari `.env.example` dengan `JWT_SECRET` acak bila belum ada
   (berkas ini diabaikan Git), dan
2. menjalankan `prisma generate`.

Jika ingin membuat berkas lingkungan secara manual:

```bash
cp .env.example server/.env
# lalu isi JWT_SECRET dengan string acak
```

Isi `.env`:

| Variabel | Keterangan |
| --- | --- |
| `DATABASE_URL` | Lokasi berkas SQLite, relatif terhadap `server/prisma/` (default `file:./dev.db`) |
| `JWT_SECRET` | **Wajib.** Server menolak start dengan pesan jelas bila kosong |
| `PORT` | Port server Express (default `3001`) |

Selanjutnya siapkan database dan data contoh:

```bash
npm run db:migrate   # menerapkan migrasi Prisma
npm run db:seed      # mengisi data contoh (idempoten, aman dijalankan ulang)
```

## Menjalankan aplikasi

```bash
npm run dev
```

- Aplikasi (client Vite): <http://localhost:5173>
- REST API (Express): <http://localhost:3001/api>
- Health check: <http://localhost:3001/api/health>

Vite mem-proxy `/api` ke `http://localhost:3001`, jadi cukup membuka alamat client.

### Akun demo

| Email | Password |
| --- | --- |
| `demo@example.com` | `Demo12345` |

Akun demo memiliki proyek **"Pengembangan Aplikasi Mobile Toko Online"** (17 tugas,
13 dependensi, 4 anggota tim, 2 hari libur) yang sudah siap dibuka di halaman Gantt,
Tim, Kalender, dan Analisis.

## Test dan build

```bash
npm run typecheck    # tsc --noEmit di semua workspace
npm test             # Vitest (shared, server, client)
npm run build        # build shared, server, dan client
```

Test server memakai database SQLite terpisah (`server/prisma/test.db`) yang dibuat
otomatis dan tidak mengganggu `dev.db`. Prisma Client dibuat saat `npm install`
(lewat `postinstall`) dan saat migrasi dijalankan, jadi `npm test` tidak perlu
membangunnya ulang - jangan jalankan `prisma generate` saat `npm run dev` masih hidup
(di Windows berkas engine Prisma terkunci oleh proses server).

Setelah mengubah `server/prisma/schema.prisma`, perbarui client dan migrasinya dengan:

```bash
npm run db:migrate:dev -w server   # membuat migrasi baru + prisma generate
npm run prisma:generate -w server  # hanya membangun ulang Prisma Client
```

Menjalankan test satu workspace saja:

```bash
npm test -w shared
npm test -w server
npm test -w client
```

## Skrip lain

| Skrip | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server dan client bersamaan |
| `npm run build` | Build shared, server, dan client |
| `npm run typecheck` | Pemeriksaan tipe di semua workspace |
| `npm test` | Menjalankan seluruh test |
| `npm run db:migrate` | Menerapkan migrasi Prisma (`prisma migrate deploy`) |
| `npm run db:migrate:dev -w server` | Membuat migrasi baru saat skema berubah |
| `npm run db:seed` | Mengisi data contoh (idempoten) |
| `npm run db:reset` | Mengosongkan database lalu mengisi ulang data contoh |

## Ringkasan API

Prefiks `/api`. Semua rute kecuali `/auth/register`, `/auth/login`, dan `/health`
memerlukan header `Authorization: Bearer <token>`. Data proyek hanya bisa diakses
pemiliknya; selain pemilik, responsnya `404`.

Format error:

```json
{ "error": { "code": "STRING", "message": "pesan bahasa Indonesia", "details": {} } }
```

Status: `400`/`422` validasi, `401` belum login, `404` tidak ditemukan, `409` konflik.

Setiap mutasi yang mengubah jadwal (tugas, dependensi, durasi, kalender, hari libur)
mengembalikan `{ "tasks": [...] }` berisi seluruh tugas terbaru.

| Method dan path | Fungsi |
| --- | --- |
| `GET /health` | Cek server hidup |
| `POST /auth/register` | Daftar (name, email, password min 8 karakter) |
| `POST /auth/login` | Masuk, mengembalikan token dan user |
| `GET /auth/me` | Data user saat ini |
| `GET /projects` | Daftar proyek milik pengguna |
| `POST /projects` | Buat proyek |
| `GET /projects/:id` | Snapshot lengkap (proyek, tugas, dependensi, resource, assignment, holiday) |
| `PATCH /projects/:id` | Ubah proyek (nama, deskripsi, tanggal mulai, akhir pekan) |
| `DELETE /projects/:id` | Hapus proyek beserta seluruh turunannya |
| `POST /projects/:id/tasks` | Buat tugas (boleh dengan `parentId`) |
| `PATCH /tasks/:id` | Ubah tugas, jadwal dihitung ulang |
| `DELETE /tasks/:id` | Hapus tugas beserta anak, dependensi, dan assignment |
| `POST /tasks/:id/move` | Ubah induk dan posisi tugas |
| `POST /tasks/:id/dependencies` | Tambah predecessor (predecessorId, type FS/SS, lagDays) |
| `PATCH /dependencies/:id` | Ubah type/lag dependensi |
| `DELETE /dependencies/:id` | Hapus dependensi |
| `GET /projects/:id/resources` | Daftar anggota tim beserta beban dan biaya |
| `POST /projects/:id/resources` | Tambah anggota tim |
| `PATCH /resources/:id` | Ubah anggota tim |
| `DELETE /resources/:id` | Hapus anggota tim beserta alokasinya |
| `POST /tasks/:id/assignments` | Alokasikan resource (resourceId, allocationPercent) |
| `PATCH /assignments/:id` | Ubah persentase alokasi |
| `DELETE /assignments/:id` | Hapus alokasi |
| `PUT /projects/:id/calendar` | Atur akhir pekan, jadwal dihitung ulang |
| `POST /projects/:id/holidays` | Tambah hari libur |
| `DELETE /holidays/:id` | Hapus hari libur |
| `GET /projects/:id/analysis` | CPM, jalur kritis, data PERT, biaya, dan beban resource |

## Struktur repository

```
gantt-project-app/
├─ package.json          (npm workspaces: shared, server, client)
├─ tsconfig.base.json
├─ .gitignore  .env.example  README.md  PROGRESS.md
├─ shared/src/     dates calendar scheduler cpm pert cost schemas types index (+ *.test.ts)
├─ server/
│   ├─ prisma/     schema.prisma  seed.ts  migrations/
│   └─ src/        index app config db env
│       middleware/  auth error validate
│       routes/      auth projects tasks dependencies resources assignments calendar analysis
│       services/    recompute snapshot
│       tests/       auth tasks dependencies calendar resources analysis ownership (+ helpers)
└─ client/
    ├─ index.html  vite.config.ts  (proxy /api ke server)
    └─ src/  main.tsx App.tsx
        api/  hooks/  lib/  styles/
        pages/       Login Register Projects Gantt Team Calendar Analysis
        components/  gantt/ pert/ tasks/ team/ calendar/ ui/ layout/
```

## Asumsi

1. **Lokasi `.env`.** Berkas lingkungan untuk server diletakkan di `server/.env` karena
   Prisma CLI membaca `.env` dari direktori kerjanya (workspace server). `.env.example`
   tetap di root repository. Skrip `postinstall` membuat `server/.env` otomatis dari
   `.env.example` dengan `JWT_SECRET` acak, sehingga `npm install` saja sudah cukup.
2. **Tanggal UTC murni.** Semua tanggal diproses sebagai tanggal UTC (tanpa zona waktu
   lokal) agar tidak ada pergeseran satu hari, dan disimpan sebagai string `YYYY-MM-DD`.
3. **Durasi tugas induk.** Sesuai aturan 6.5, `durationDays` tugas induk dihitung dengan
   `workingDaysBetween` atas rentang min/max anaknya, sehingga durasi induk adalah jumlah
   hari kerja dalam rentangnya (bukan selisih hari kalender).
4. **Snap saat drag.** Tanggal hasil geser/resize yang jatuh pada hari non-kerja digeser
   maju ke hari kerja berikutnya. Bila hasil geser lebih awal daripada batas predecessor,
   bar dikembalikan ke batas tersebut dan muncul toast informasi; nilai `startDate` yang
   tersimpan tetap tanggal yang diminta, sedangkan jadwal bar mengikuti batas predecessor.
5. **Variansi PERT.** Total variansi, simpangan baku, dan total `te` dihitung sepanjang
   jalur kritis terpanjang dari tugas daun yang memiliki estimasi optimistis dan pesimistis.
6. **Rate limit.** Endpoint `POST /auth/login` dan `POST /auth/register` dibatasi
   30 permintaan per 15 menit per alamat IP. Batas ini dilonggarkan saat `NODE_ENV=test`
   agar test integrasi tidak saling memblokir.
7. **Database pengujian.** Test server memakai berkas SQLite terpisah
   (`server/prisma/test.db`) yang dibuat ulang setiap kali `npm test -w server` dijalankan.
8. **Kedalaman tugas.** Kedalaman maksimal 3 level; menambah level keempat ditolak
   dengan status `422` dan pesan yang jelas.
9. **Port.** Server memakai `3001` dan client `5173` dengan `strictPort`.
10. **Penyesuaian struktur folder.** Struktur mengikuti blueprint, dengan satu folder
    tambahan `client/src/components/layout/` untuk `AppLayout` (bingkai halaman) dan
    `ProjectLayout` (navigasi tab proyek). Komponen halaman lain ditempatkan tepat pada
    folder yang disebutkan dokumen (`gantt/`, `pert/`, `tasks/`, `team/`, `calendar/`, `ui/`).
11. **Respons daftar anggota tim.** `GET /projects/:id/resources` mengembalikan data
    anggota beserta ringkasan tugas yang dialokasikan, total biaya, dan puncak alokasi,
    karena halaman Tim memerlukan informasi tersebut. Data dasarnya tetap dari model
    `Resource`.
12. **Tidak ada fitur tambahan.** Implementasi mengikuti dokumen blueprint; hal-hal yang
    ambigu diselesaikan dengan opsi paling sederhana dan dicatat di bagian ini.

## Catatan keamanan

- `passwordHash` tidak pernah dikirim ke client.
- Password di-hash dengan bcryptjs (10 rounds).
- Server memakai `helmet` dan `cors`.
- Berkas `.env`, database `*.db`, `node_modules`, dan `dist` diabaikan Git.
