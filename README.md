# Kelas RPS Co4

Aplikasi manajemen kelas ringan berbasis Node.js, Express, dan SQLite.

## Fitur

- Dashboard jadwal hari ini, deadline tugas, dan status kas.
- Jadwal: tambah, edit, hapus oleh ketua/pendidikan.
- Import jadwal dari PDF ke draft review sebelum simpan.
- Tugas: tambah, edit, hapus oleh ketua/pendidikan, status selesai per user.
- Materi: tambah, edit, hapus oleh ketua.
- Kas: status bayar, pemasukan, pengeluaran, saldo oleh ketua/bendahara.
- Pengumuman dashboard oleh ketua.

## Jalankan

```bash
npm install
copy .env.example .env
npm run init-db
npm start
```

Buka `http://localhost:3000`.

User awal memakai username nomor absen: `01` sampai `13`.
Password semua user: `kelas123`.

Role awal:
- `09` ketua
- `05` dan `08` pendidikan
- `12` bendahara
- lainnya anggota

## PM2

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
```
