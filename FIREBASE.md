# Akses internal KC Unaaha

Halaman publik tersedia di `/`. Login email dan kata sandi di `/login` mengarah ke `/dashboard`. Tanpa konfigurasi Firebase, peta publik tetap berjalan dan login internal dinonaktifkan. Gunakan server Express untuk aplikasi dan API.

## Pengujian terisolasi

Gunakan Node 22.18+ atau Node 24, Java 21, Firebase CLI dan dependensi dari `bun install --frozen-lockfile`. Jalankan tiga perintah berikut di terminal terpisah dari direktori proyek. Tunggu sampai kedua emulator siap sebelum memulai server.

```sh
firebase emulators:start --project demo-unaaha --config firebase.test.json --only auth,firestore
node --env-file=tests/local.env --import tsx server.ts
node --env-file=tests/local.env tests/access.mjs
```

Pengujian mengatur ulang penugasan pada emulator lokal dan membuat akun uji. Buka http://127.0.0.1:3199/login pada komputer yang menjalankan emulator. Gunakan admin@unaaha.test, maklon@unaaha.test, gudang@unaaha.test atau pimpinan@unaaha.test dengan kata sandi uji `uji-unaaha-2026`. Jangan gunakan kredensial pengujian pada proyek lain. Tombol simpan koordinat admin tetap menulis berkas lokal peta.

## Konfigurasi lingkungan staging

1. Gunakan proyek Firebase pengujian terpisah. Aktifkan Authentication Email/Password dan Firestore. Isi empat variabel VITE_FIREBASE di .env sesuai konfigurasi aplikasi web sebelum build. Jangan set variabel emulator.
2. Sediakan kredensial layanan untuk Express melalui secret teks `FIREBASE_SERVICE_ACCOUNT_JSON` (JSON lengkap satu baris), atau Application Default Credentials melalui identitas layanan / `GOOGLE_APPLICATION_CREDENTIALS`. Jangan memasukkan kunci privat ke variabel VITE atau repo. Gunakan project ID yang sama untuk server dan build web.
3. Batasi seluruh akses klien langsung ke koleksi map-staff, map-assignments, dan map-audit melalui Firestore Rules. Hanya backend Admin SDK yang membacanya. Pastikan tidak ada aturan wildcard yang memberikan akses. Berkas tests/firestore.rules khusus emulator dan tidak boleh menggantikan aturan aplikasi lama.
4. Admin lama di koleksi `users/{uid}` dengan role `admin` dapat masuk memakai akun Firebase Authentication yang sama. Alternatifnya, buat dokumen `map-staff/{uid}` dengan name, role `admin`, dan active `true`. Akun OS baru harus dibuat lewat panel admin dan tidak mengambil izin dari role lama.
5. Jalankan npm run dev untuk pengembangan. Login sebagai admin dan pilih Penugasan untuk membuat akun dan mengatur lokasi. Gunakan tombol Lokasi saya pada akun OS. Penugasan dimuat saat masuk dan ketika jendela kembali aktif. Lokasi publik tetap dapat dilihat semua pengguna.
6. Jalankan npm run lint dan npm run build sebelum rilis. Untuk produksi gunakan Express dengan NODE_ENV=production, HTTPS, dan penyimpanan persisten untuk berkas koordinat.

ID lokasi di src/data/sites.json bersifat tetap. Pengaitan nama mitra lama disimpan di src/data/legacyMitra.json. Arsip dari `data-po`, `input-gkp`, `input-dryer`, `input-hgl`, dan `input-mutasi-hgl` dibaca melalui Express sesuai penugasan lokasi dan tidak diubah. Nama `SRI RAHAYU` masih ambigu sehingga belum dipasangkan. Laporan baru berada di koleksi `map-*`; data lama tidak otomatis menjadi transaksi baru. Batasi aturan Firestore aplikasi lama sebelum mengaktifkan akun OS baru karena aturan lama mungkin memberi akses baca langsung kepada setiap pengguna yang masuk.

## Uji alur maklon

Setelah tests/access.mjs selesai, jalankan `node --env-file=tests/local.env tests/maklon.mjs` pada emulator yang sama. Skenario ini membuat PO uji, mengatur tujuan dan kuota, mencatat produksi, tolakan, pengembalian dan penerimaan, lalu menguji penguncian PO. Buka `/dashboard/maklon` untuk melihat hasilnya. Tekan Muat ulang setelah petugas lain menyimpan.

Data baru terpisah dari koleksi lama. Batasi akses langsung ke map-orders, map-entries, map-destinations dan map-quota seperti koleksi internal lainnya. Jangan menyalin dokumen lama langsung ke koleksi baru. Kuantum pada API masukan dan formulir memakai kg, sedangkan penyimpanan baru memakai gram bulat dan jumlah sak memakai bilangan bulat. Nomor PO unik lintas mitra. Kuota memakai tanggal keberangkatan WITA.

Pengembalian dalam versi ini mengonfirmasi seluruh sak tolakan satu pengiriman sekaligus setelah dikoreksi ke berat standar. Pengiriman ulang dicatat sebagai transaksi baru. Belum ada rekonsiliasi berat aktual per sak, bukti foto atau koreksi penerimaan oleh admin. Uji dan cocokkan laporan dengan dokumen kantor sebelum migrasi.
