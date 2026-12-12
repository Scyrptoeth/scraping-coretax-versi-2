# Scraping Coretax Versi 2

**Prarilis 0.18.38 · Clarity dan Insight untuk desktop.** Clarity menarik data dari sesi beranda Coretax. Insight membuka paket secara luring di komputer Anda. Periksa mutu data, bandingkan angka per masa jika data induk SPT tersedia, lalu telusuri sumbernya. Gunakan BT-01 dan BT-02 untuk merekonsiliasi bukti potong terbitan dengan SPT Masa dan setoran. [Panduan penarik](docs/SCRAPING.md#mengambil-sumber) · [Panduan analisis](docs/ANALISIS.md) · [Hasil uji](docs/KESETARAAN.md)

[Unduh melalui GitHub Pages](https://scyrptoeth.github.io/scraping-coretax-versi-2/) · [Unduh melalui Vercel](https://scraping-coretax-versi-2.vercel.app/) · [Prarilis 0.18.38 di GitHub](https://github.com/Scyrptoeth/scraping-coretax-versi-2/releases/tag/v0.18.38)

Kedua situs menyediakan ZIP ekstensi dan panduan pemasangan. Setelah memasang ekstensi, pilih **Buka Analisis → Coba paket latihan** untuk mencoba Insight dengan data fiktif.

## Mencoba ekstensi

1. Unduh dan ekstrak ZIP. Buka `chrome://extensions`, aktifkan Mode developer, klik **Muat yang belum dipaketkan**, lalu pilih folder yang memuat `manifest.json`.
2. Buka beranda Coretax dan login di profil Chrome yang sama. Di **Penugasan**, periksa nama penarik dan isi satu NPWP. Pilih periode, jenis SPT, serta sumber di **Cakupan data**. Periksa **Cara menarik**, lalu centang pernyataan kerahasiaan di **Konfirmasi**.
3. Pilih **Mulai tarik** untuk membaca data tanpa berpindah halaman. Untuk membaca formulir, sertakan **Induk dan lampiran SPT**. Pilih **Pratinjau WP** jika perlu memeriksa identitas dan versi SPT melalui tampilan Coretax terlebih dahulu. Periksa catatan sumber yang belum terbaca.
4. Pilih **Unduh paket** untuk menyimpan hasil atau **Buka di Analisis** untuk memeriksanya. Jika Anda sudah memiliki paket, pilih **Buka Analisis**, lalu **Pilih berkas paket**.
5. Periksa integritas, identitas dan cakupan sebelum membaca angka. Simpan isian kerja yang diperlukan sebelum menutup pemutar.

## Memperbarui ekstensi

Selesaikan penarikan aktif, lalu unduh paket dan berkas kerja yang ingin disimpan. Catat jumlah hasil dan antrean. Ekstrak ZIP baru ke folder ekstensi yang sama agar lokasi `manifest.json` tetap. Di `chrome://extensions`, klik **Muat ulang** pada kartu Scraping Coretax Versi 2 dan periksa nomor versinya. Buka kembali ekstensi, lalu cocokkan jumlah hasil dan antrean.

## Cakupan dan bukti

Proyek ini dikembangkan secara mandiri. Matriks mencatat pengujian terhadap VERITAX 1.78.0 dan menyimpan hasil pembandingan historis dengan 1.32.0. Bukti kesetaraan berlaku untuk sumber, skenario, dan keluaran yang tercatat dalam pengujian. [Matriks kesetaraan](docs/KESETARAAN.md)

Pemutar mencocokkan saldo buku besar dengan baris sumber per periode. Di **Kertas Kerja → KKA**, Anda dapat menelusuri angka potensi per jenis pajak sampai ke butir dan bukti yang mendasarinya. Tautan di Word membuka rekap dan lampiran pendamping di Excel. [Hasil dan batas pengujian](docs/KESETARAAN.md#hasil-luring-01818)

- [Matriks kesetaraan dan sumber bukti](docs/KESETARAAN.md)
- [Penggunaan penarik, paginasi dan simpanan lokal](docs/SCRAPING.md)
- [Pemutar, profil WP, SPT dan kertas kerja](docs/ANALISIS.md)
- [Format ZIP, integritas serta enkripsi](docs/FORMAT.md)
- [Konsep dokumen dan berita acara](docs/KONSEP.md)
- [Sumber KLU, KBLI dan peraturan](docs/KATALOG.md)
- [Riwayat dan rekomendasi](docs/RIWAYAT.md)

## Menjalankan pemeriksaan

Jalankan `node --test tests/*.test.mjs` dari akar repo. Bangun paket dengan `python3 scripts/build-release.py`. Situs statis, ZIP, dan SHA-256 akan tersedia di `dist/site/`. Dengan Node 22+, Playwright dan Chrome for Testing, jalankan `node tests/release-browser.mjs` untuk memeriksa pemasangan ZIP di profil sementara. Gunakan `PLAYWRIGHT_MODULE` dan `CHROMIUM_PATH` jika instalasi alat berada di lokasi khusus. Pengujian dengan arsip referensi memerlukan empat paket contoh yang disimpan terpisah oleh pemiliknya.
