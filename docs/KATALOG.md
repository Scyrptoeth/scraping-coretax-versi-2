# Katalog kegiatan dan peraturan

Kedua edisi KBLI dapat dicari saat komputer sedang offline. Kode disimpan sebagai teks supaya angka nol di depan tetap terbaca. Kode dan judul diambil dari sumber publik BPS. Seluruh isi katalog dibangun dari sumber ini secara terpisah dari ekstensi acuan.

Pada rincian kelompok, pilih **Padanan KBLI 2025** atau **Padanan KBLI 2020** untuk menelusuri hubungan antaredisi. Satu kode dapat memiliki beberapa padanan, dan kode dengan nomor yang sama dapat berubah arti. Data mencakup 2.560 pasangan. Seluruh pasangan dan halaman cetaknya dicocokkan pada Lampiran 5 dan Lampiran 10 publikasi BPS untuk 1.789 kelompok tahun 2020 dan 1.559 kelompok tahun 2025. Pada profil dan Excel Uji KLU, lihat kolom yang sesuai dengan edisi kode pada registrasi. [Tabel konversi resmi BPS](https://www.bps.go.id/id/publication/2026/04/22/909d503355d2b7664e43dea8/tabel-konversi-kbli-2020---kbli-2025.html)

| Edisi | Kategori | Golongan pokok | Golongan | Subgolongan | Kelompok |
| --- | ---: | ---: | ---: | ---: | ---: |
| KBLI 2020 | 21 | 88 | 245 | 567 | 1.789 |
| KBLI 2025 | 22 | 87 | 257 | 519 | 1.559 |

Sumber angka pembanding dan publikasi tersedia di [Kamus Pembakuan Statistik BPS](https://klasifikasi.web.bps.go.id/app/kbli), [publikasi BPS 2020](https://ppid.bps.go.id/upload/doc/Klasifikasi_Baku_Lapangan_Usaha_Indonesia_2020_1713495028.pdf) dan [Peraturan BPS Nomor 7 Tahun 2025](https://peraturan.go.id/files/peraturan-bps-no-7-tahun-2025.pdf).

Katalog juga memuat 60 kode KLU kategori Z bagi WP orang pribadi. Lampiran bagian A memuat satu kategori, sembilan golongan pokok, 14 golongan, 18 subgolongan dan 18 kelompok. Ketik kode seperti `Z2200` atau nama seperti “pegawai swasta”. Filter **Acuan klasifikasi** dan **Tingkat** dapat membatasi hasil. Rincian menampilkan nama, jenjang serta halaman sumber. [Lampiran PER-12/PJ/2022, bagian A, halaman 1–5](https://www.pajak.go.id/sites/default/files/lampiran/Lampiran%20PER_12_PJ_2022.pdf)

Tampilan **Untuk WP ini** membaca KLU yang tersedia pada bagian registrasi paket. Untuk kode Z yang dikenali, tombol **Lihat di katalog DJP** membuka rujukan dari lampiran. Pengguna dapat memilih acuan lain selama sesi. Panduan penelusuran usaha disusun untuk prarilis ini. Cakupannya masih berbeda dari 254 profil khusus, analisis modus, hubungan dengan putusan dan pencocokan silang profil berbasis transaksi pada acuan.

**Uji KLU utama** menjumlahkan peredaran bruto atau penghasilan tahun pajak sebelumnya menurut kategori, lalu memilih golongan pokok, golongan, subgolongan, dan kelompok di dalam cabang terpilih. Masukkan kode kelompok KBLI 2020 atau KLU Z dan rupiah utuh untuk tiap kegiatan. Nominal besar tetap dihitung secara tepat. Layar menampilkan jumlah dan persentase tiap pilihan. Jika kode belum tersedia, pengguna masih dapat membandingkan nilai kegiatan berdasarkan nama. Penentuan berjenjang memerlukan kode kelompok. Kasus nilai seri, usaha yang belum berjalan, instansi pemerintah dan badan nirlaba mempunyai keterangan tersendiri. [PER-12/PJ/2022, Pasal 4 dan 5](https://www.pajak.go.id/id/peraturan/klasifikasi-lapangan-usaha-wajib-pajak-2)

Untuk golongan pokok 46 dan 47, perhitungan mengikuti cabang perdagangan dalam lampiran. Ambang 50% serta jumlah subgolongan dengan kontribusi sedikitnya 5% dihitung terhadap total golongan pokok terkait. Bila hasil mengarah ke perdagangan nonkhusus tetapi rincian kelompoknya belum tersedia, pengguna dapat melihat sampai tingkat mana data sudah mendukung klasifikasi. [Lampiran bagian B, halaman PDF 11–18](https://www.pajak.go.id/sites/default/files/lampiran/Lampiran%20PER_12_PJ_2022.pdf#page=11)

Uji contoh pertama menghasilkan **28221**. Angka untuk 28210 di tabel awal halaman 6 tertulis 21.000, sedangkan rincian halaman 7 dan 9 memakai 3.000, dalam jutaan rupiah. Uji menggunakan tabel rincian yang menghasilkan total 100.000. Contoh kedua menghasilkan **47420**. Rincian dua kegiatan dalam golongan 474 berjumlah 23.000 atau 23% dari total, meskipun tabel ringkasan pada halaman cetak 17 menuliskan 230.000. [Lampiran bagian B, mulai halaman PDF 6](https://www.pajak.go.id/sites/default/files/lampiran/Lampiran%20PER_12_PJ_2022.pdf#page=6)

## Program pengujian

Di **Bantuan → Program pengujian**, cari menurut kode, jenis pajak, langkah, atau dokumen yang diperlukan. Saring menurut tahap dan gunakan **Dapat dilakukan dengan data Coretax saja** ketika sumber dalam paket mendukung uji. Tautan menu, indeks KKP, dan rujukan tersedia jika sesuai. **Unduh hasil ke Excel** mengikuti saringan.

Setelah paket WP dimuat, pilih **Tahun daftar uji** dan **Tambahkan** pada prosedur yang akan dikerjakan. **Buka daftar uji di KKP** membawa Anda ke daftar untuk WP dan tahun tersebut, tempat status, alasan, dan rujukan bukti dicatat. [Daftar uji KKP](ANALISIS.md#daftar-uji-kkp)

Prarilis 0.18.29 memuat **766 prosedur dalam 15 tahap**, termasuk 338 uji dari profil khusus Probis dan 44 prosedur bertanda Coretax saja. Sebanyak 346 prosedur melengkapi daftar 420 prosedur pada prarilis 0.18.28. Langkah yang membutuhkan rekening, pembukuan, hasil observasi, bukti pihak ketiga, atau naskah resmi mencantumkan kebutuhan datanya. Jalankan prosedur itu dengan bukti yang relevan melalui alur kerja penugasan. [Perbandingan cakupan](KESETARAAN.md#perbandingan-program-pengujian-di-bantuan)

## Dari Probis ke daftar dokumen

Daftar **Profil kegiatan** memuat 147 profil khusus kegiatan usaha dan 20 profil tematik orang pribadi, selain golongan pokok dan rincian KBLI serta KLU khusus orang pribadi. Pilih edisi KBLI atau cari kode dan nama kegiatan, misalnya `01262`. Pencarian juga menjangkau subgolongan dan kelompok lima digit. Profil khusus terkait kode WP dapat dibuka sebagai pratinjau.

Di tab **Probis → Untuk WP ini**, panduan awal mengikuti KLU utama yang dapat ditelusuri untuk tahun pajak terpilih. Versi 2 dapat memakai informasi umum yang mencatat masa berlaku ketika riwayat registrasi kosong atau berkasnya belum tersedia. Keterangan di layar menunjukkan berkas yang dipakai. Untuk memakai acuan lain, buka kelompok kegiatan dari katalog dan pilih **Jadikan acuan WP pada sesi ini**. Pilihan petugas tersimpan untuk WP dan tahun tersebut.

Untuk memakai saran dari profil khusus, buka profil itu, pilih **Pilih KLU untuk profil ini**, lalu konfirmasi kode kegiatan yang sesuai. Profil khusus dan kode disimpan bersama pada acuan WP. Cek alur usaha dan bukti sebelum menindaklanjuti setiap hipotesis.

Pada bagian **Dokumen untuk penelusuran**, pilih tahun pajak dan indeks KKP. Centang dokumen yang relevan, lalu pilih **Tambahkan ke permintaan dokumen**. Setiap baris mendapat nomor DOK dan status awal **Saran**. Memilih dokumen yang sama lagi untuk acuan, tahun, dan indeks yang sama akan menampilkan nomor sebelumnya.

Pilih **Buka indeks tujuan di KKP** untuk memperbarui status atau mencatat lokasi bukti. **Excel daftar dokumen** mencatat kode KLU, edisi katalog atau sumber Coretax, kode prosedur, dan langkah penelusuran. Lampiran L-3b pada Word dan Excel KKA juga mencantumkan nomor DOK serta prosedur asal. **Unduh berkas kerja** menyimpan asal dan tindak lanjut petugas untuk sesi berikutnya.

Setiap profil khusus memiliki rantai usaha, hipotesis, langkah uji dan pasangan dokumen pendukung. Saran yang masuk KKP menyimpan langkah uji yang melandasi dokumen tersebut. [Perbandingan isi profil khusus](KESETARAAN.md#perbandingan-167-profil-khusus-probis)

## Mencari peraturan

Tab **Peraturan** memuat **207 entri unik**, termasuk seluruh **154 identitas** pada acuan yang diperiksa pada 21 November 2026. Dari 207 entri, 189 mengarah ke dokumen atau lampiran resmi dan lima mengarah ke publikasi resmi. Empat rujukan internal dan sembilan rujukan yang naskah resminya belum ditemukan tampil dengan keterangan aksesnya. Sumber resmi menentukan judul, tanggal, status, dan hubungan yang bisa dicantumkan. [Katalog DJP](https://www.pajak.go.id/id/peraturan) · [JDIH Kementerian Keuangan](https://jdih.kemenkeu.go.id/home) · [Database Peraturan BPK](https://peraturan.bpk.go.id/)

Kolom nomor menerima potongan seperti `PER-17` dan penulisan seperti `168/2023`. Gabungkan dengan kata kunci, jenis, status, atau rentang tanggal. Semua hasil tampil dalam satu tabel dengan kepala kolom yang tetap terlihat saat digulir. Pada lebar laptop standar, judul dan isi pokok dapat dibaca bersama tanggal, status, dan tautan naskah. Beri nama saringan yang sering dipakai untuk membukanya lagi di peramban yang sama. Ekspor Excel, Word, dan cetak mencakup seluruh hasil yang cocok. Buka rincian jika ingin mengekspor satu dokumen.

Pilih nomor untuk membaca isi pokok, topik, dan hubungan yang tersedia. Riwayat dapat mencakup perubahan, pencabutan, dan lampiran. Keterangan berlaku atau perubahan mengikuti metadata sumber. Periksa naskah resmi dan perubahannya untuk menilai aturan yang berlaku bagi masa pajak tertentu. [PP 20/2026](https://www.pajak.go.id/id/peraturan/perubahan-atas-peraturan-pemerintah-nomor-55-tahun-2022-tentang-penyesuaian-pengaturan-0) · [PER-12/PJ/2026](https://www.pajak.go.id/id/peraturan/perubahan-atas-peraturan-direktur-jenderal-pajak-nomor-11pj2025-tentang-ketentuan)

Pengembang dapat membangun ulang katalog KBLI dengan `python3 scripts/build-kbli.py <pdf-2020> <pdf-2025>` menggunakan PyMuPDF dan Poppler. Untuk katalog peraturan, jalankan `python3 scripts/build-regulations.py`, `python3 scripts/build-regulation-details.py`, `python3 scripts/build-regulation-jdih.py`, dan `python3 scripts/build-regulation-supplement.py` dengan akses ke sumber publik. Gabungan katalog mencocokkan jenis, nomor dan tahun, termasuk bentuk seperti `168/2023` dan `168 TAHUN 2023`. Lampiran memiliki identitas terpisah. Periksa hasil dengan `node --test tests/catalog.test.mjs`.
