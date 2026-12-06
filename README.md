# Jepret Booth

Photobooth online: pilih frame lucu, foto langsung dari kamera, otomatis masuk frame, lalu unduh PNG.

- 16 frame orisinal: 11 lucu & unik (Pink Pop, Retro Film, Y2K Chrome, Pixel Mint, Cherry Gingham, Sunny Daisy, Midnight Stars, Cream Polaroid, Sakura Dream, Space Cadet, Summer Beach) dan 5 tema spesial (Ramadan Nuansa, Kelas XII, Blok Squad, Birthday Party, New Year Sparkle), dengan filter kategori
- 4 layout: strip 4 foto, strip 3 foto, grid 2x2, 1 foto besar
- Timer 3/5/10 detik, hitung mundur, 6 filter, kamera depan/belakang
- Bisa pakai foto dari galeri, ganti frame setelah foto, edit tulisan dan tanggal
- Semua diproses di browser, foto tidak dikirim ke server

## Jalankan
Buka lewat GitHub Pages (HTTPS, wajib untuk kamera): Settings > Pages > Deploy from a branch > main / root.

## Tambah frame
Tambahkan objek baru di array `FRAMES` pada `app.js` (fungsi `back` untuk latar, `front` untuk stiker di atas foto).
