// [reference ID, slug, title, KBLI 2025 prefixes, stages, checks]
// A check couples a hypothesis, an evidence comparison and its document requests.
export const primaryProfiles=[
  ['K-SAWIT','sawit','Kebun sawit dan pengolahan tandan buah segar',['01262','10431','10432','10433','10434','10435'],
    ['Panen TBS per blok atau terima TBS pemasok. Catat bobot bersih dan mutu di jembatan timbang.',
      'Ikuti olah per giliran kerja hingga minyak, inti sawit, dan hasil samping masuk tempat penyimpanan.',
      'Ukur produk yang dimuat dan cocokkan serah terima dengan kontrak, tagihan, dan pelunasan.'],
    [
      ['rendemen','Hasil olah berubah tanpa perubahan mutu bahan yang terjelaskan','Bandingkan bobot bersih TBS terolah dengan minyak dan inti sawit per giliran. Periksa perubahan kadar air, buah mentah, dan saldo tangki.',['Tiket timbang masuk menurut pemasok dan blok','Laporan pengolahan harian dan pengukuran stok tangki']],
      ['ekspor','Muatan ekspor dan nilai yang ditagihkan berbeda','Pasangkan lot ekspor dengan bobot saat pemuatan. Rekonsiliasi harga kontrak, koreksi mutu, kurs pada catatan, dan nilai tagihan akhir.',['Daftar muat dan dokumen pengapalan per lot','Kontrak ekspor serta tagihan setelah penyesuaian mutu']],
      ['pasokan','TBS pemasok tercatat ganda atau tercampur dengan panen kebun sendiri','Pasangkan nomor tiket, tanggal, bobot dan asal buah ke penerimaan kebun atau utang pemasok. Cocokkan tagihan serta bukti potong yang tersedia dengan pembayaran pemasok.',['Rekap panen kebun serta identitas asal TBS','Rekap pembelian TBS dan bukti pembayaran pemasok']]
    ]],
  ['K-UNGGAS','unggas-kemitraan','Budidaya unggas melalui kemitraan inti dan peternak',['01461','01462','01468','01622'],
    ['Inti mengirim anak ayam, pakan, dan perlengkapan ke kandang peternak sesuai perjanjian satu siklus.',
      'Peternak mencatat pemakaian pakan, kematian, dan bobot selama pemeliharaan.',
      'Timbang ayam saat panen, hitung nilai jual atau jasa kemitraan, lalu selesaikan potongan sarana produksi.'],
    [
      ['panen','Ayam keluar kandang melebihi hasil yang masuk ke perhitungan kemitraan','Bandingkan populasi masuk dikurangi kematian dengan jumlah panen dan bobot jual. Periksa penjualan, pengalihan, dan stok tersisa per kandang.',['Kartu kandang berisi populasi masuk dan mortalitas','Berita timbang dan serah terima panen']],
      ['imbal-hasil','Potongan pakan dan bonus mengaburkan nilai hak tiap pihak','Susun nilai bruto panen, bonus, biaya sarana produksi, dan pembayaran bersih. Cocokkan tiap komponen dengan perjanjian per kandang.',['Perjanjian inti dan peternak berikut skema bonus','Rincian penyelesaian hasil kemitraan per siklus']]
    ]],
  ['K-IKAN','perikanan-tangkap','Hasil tangkapan dan pungutan pascaproduksi',['03110','03120'],
    ['Siapkan kapal, awak, bahan bakar, dan perbekalan sebelum perjalanan tangkap.',
      'Kelompokkan hasil menurut jenis dan mutu. Timbang hasil yang didaratkan atau diserahkan.',
      'Salurkan ikan melalui lelang, pembeli langsung, atau gudang dingin. Cocokkan pembayaran dan catatan pungutan yang berlaku pada perjalanan.'],
    [
      ['pendaratan','Volume hasil tangkap belum seluruhnya terhubung ke penjualan','Cocokkan log perjalanan dengan berat per jenis pada penimbangan, rekap lelang, penjualan langsung, dan mutasi ke gudang dingin.',['Log perjalanan tangkap dan rekap pendaratan','Daftar hasil lelang serta pengiriman ke pembeli atau gudang']],
      ['pnbp-produksi','Dasar volume atau nilai pada pungutan berbeda dari catatan produksi','Bandingkan jenis ikan, berat, lokasi, dan periode pada bukti pungutan dengan daftar hasil yang didaratkan. Telusuri selisih nilai ke harga dan klasifikasi mutu yang tercatat.',['Rincian perhitungan dan bukti pembayaran PNBP pascaproduksi','Daftar penimbangan hasil per perjalanan dan mutu ikan']]
    ]],
  ['K-BATUBARA','batubara','Rantai produksi dan penjualan batu bara',['05101','05102','05200'],
    ['Catat pengupasan, penggalian, dan batu bara yang masuk ke timbunan menurut pit dan kualitas.',
      'Ukur perpindahan dari timbunan ke pencampuran, pencucian, dan terminal muat.',
      'Tentukan volume dan mutu penyerahan, sesuaikan tagihan, dan selesaikan pembayaran serta pungutan terkait.'],
    [
      ['stok','Tonase yang dimuat tidak terjelaskan oleh produksi dan perpindahan timbunan','Rekonsiliasi stok awal, produksi timbang, pembelian, perpindahan, muatan, dan stok akhir per lokasi. Uji perubahan kadar air dan metode pengukuran.',['Rekap produksi dan survei persediaan per timbunan','Dokumen timbang dan muat per pengiriman']],
      ['mutu','Penyesuaian mutu atau harga belum masuk ke tagihan akhir','Cocokkan kualitas pada sertifikat pengujian dengan formula kontrak. Telusuri debit atau kredit harga serta harga akhir ke pembayaran pembeli.',['Kontrak jual batu bara berikut formula mutu','Sertifikat analisis dan penyelesaian harga per pengiriman']],
      ['dasar-pungutan','Jumlah penjualan pada dokumen pungutan berbeda dari daftar penyerahan','Pasangkan masa, tonase, dan nilai pada dokumen pungutan dengan daftar penjualan. Pisahkan pengiriman yang ditagih pada periode berikutnya.',['Daftar penjualan menurut pengiriman dan masa','Rekap perhitungan pungutan dan bukti setor']]
    ]],
  ['K-MIGAS','migas-kontrak','Lifting migas dan alokasi bagian kontraktor',['06100','06201'],
    ['Catat produksi di lapangan dan perpindahan menuju titik serah.',
      'Tentukan bagian kontraktor dan pihak lain sesuai kontrak serta berita acara lifting.',
      'Rekonsiliasi penjualan per lifting dengan pembayaran dan penyelesaian biaya yang tercatat.'],
    [
      ['lifting','Volume terjual berbeda dari bagian lifting yang tercatat','Pasangkan berita acara lifting, alokasi kontrak, harga, dan tagihan per pengapalan. Periksa koreksi kuantitas dan selisih waktu penjualan.',['Berita acara lifting dan rincian pembagian hasil','Faktur lifting dan kontrak harga pengapalan']],
      ['biaya-kontrak','Biaya lapangan tercampur antarwilayah kerja atau komponen penyelesaian','Uji sampel biaya dari pesanan hingga catatan wilayah kerja. Cocokkan pihak pembayar, tujuan, dan alokasi dengan pembukuan kontrak serta lembar penyelesaian.',['Lembar alokasi biaya menurut wilayah kerja dan kontrak','Pesanan kerja, bukti penerimaan, dan tagihan biaya lapangan']]
    ]],
  ['K-JASATAMBANG','jasa-tambang','Jasa operasi tambang dan penggunaan alat berat',['09100','09900','77395'],
    ['Mobilisasi alat dan tim berdasarkan pesanan atau kontrak per lokasi.',
      'Ukur tanah yang dipindahkan, tonase angkut, atau jam alat menurut kontrak.',
      'Sahkan capaian, pisahkan biaya bahan bakar dan alat bila diperjanjikan, lalu tagihkan pekerjaan.'],
    [
      ['capaian','Volume atau jam yang disahkan belum seluruhnya ditagih','Kalikan volume terukur atau jam disetujui dengan harga per satuan kontrak. Pisahkan jam siaga, pekerjaan ulang, dan koreksi agar pembanding sepadan dengan tagihan.',['Laporan ukur pekerjaan dan catatan jam alat','Kontrak dan berita acara pekerjaan yang dapat ditagih']],
      ['bahan-bakar','Konsumsi bahan bakar tidak sejalan dengan pemakaian alat yang dilaporkan','Cocokkan pengeluaran bahan bakar per unit dengan jam operasi, tipe mesin, dan lokasi. Periksa apakah bahan bakar ditanggung kontraktor atau pemberi kerja.',['Buku pengeluaran bahan bakar per unit','Catatan operasi alat dan ketentuan tanggungan bahan bakar']]
    ]],
  ['K-ROKOK','produk-tembakau','Produksi tembakau olahan dan cairan rokok elektrik',['12001','12002','12003','12004','12005','12009','20298'],
    ['Terima bahan dan kemasan, lalu bedakan produksi menurut jenis produk dan ukuran kemasan.',
      'Selesaikan bets, catat produk gagal, dan hubungkan penggunaan pita cukai dengan produk yang dipasangi.',
      'Kirim produk per merek serta ukuran. Catat penjualan, retur, dan penggantian bila terjadi.'],
    [
      ['pita','Pita terpakai tidak sejalan dengan unit produk yang bisa ditelusuri','Pasangkan seri atau kelompok pita ke bets produk. Cocokkan jumlah terpakai, rusak, kembali, dan sisa dengan hasil produksi per ukuran kemasan.',['Rekap mutasi pita menurut jenis dan ukuran','Laporan hasil produksi dan produk rusak per bets']],
      ['pengiriman','Penyerahan produk melebihi unit yang tercatat di penjualan','Tautkan mutasi gudang ke surat jalan, tagihan, dan retur per merek. Samakan batang, mililiter atau kemasan sebelum menghitung selisih.',['Kartu gudang barang jadi per SKU','Rekap pengiriman, faktur penjualan, dan retur']]
    ]],
  ['K-SEMEN','semen-beton','Pabrik semen dan pemasok beton siap pakai',['23941','23942','23955'],
    ['Rencanakan produksi klinker dan penggilingan semen atau takaran agregat untuk beton siap pakai.',
      'Simpan semen per silo atau muat beton sesuai jadwal pengecoran.',
      'Rekam berat semen atau meter kubik beton yang diterima pelanggan, termasuk sisa muatan dan retur.'],
    [
      ['silo','Perubahan saldo silo tidak sejalan dengan produksi dan pengeluaran','Susun saldo awal, produksi, perpindahan, dan pengiriman semen per silo. Bandingkan hasil hitung dengan pengukuran fisik pada waktu penutupan yang sama.',['Laporan produksi dan pengukuran silo','Kartu perpindahan serta timbang pengeluaran semen']],
      ['beton','Beton yang diterima proyek lebih besar dari kuantitas yang ditagih','Cocokkan tiket pencampuran dengan bukti terima per truk. Pisahkan muatan kembali, penggantian, dan uang muka sebelum membandingkan ke tagihan.',['Tiket pencampuran beton dan bukti terima pengecoran','Tagihan proyek beserta riwayat uang muka dan koreksi']]
    ]],
  ['K-BAJA','baja-dasar','Peleburan, penggilingan, dan pengecoran baja',['24101','24102','24103','24310'],
    ['Terima bijih, besi spons, atau baja bekas dan catat berat serta mutunya.',
      'Ikuti peleburan atau penggilingan per lot hingga billet, pelat, pipa, atau coran selesai.',
      'Timbang barang jadi dan hasil samping yang keluar, lalu hubungkan ke penjualan dan pelunasan.'],
    [
      ['hasil-logam','Selisih hasil baja dan skrap produksi tidak dapat ditelusuri','Bandingkan berat logam masuk, barang jadi, skrap yang kembali ke proses, dan susut per nomor peleburan. Telusuri skrap yang dijual.',['Lembar pemakaian bahan dan hasil peleburan','Daftar mutasi skrap serta bukti penjualan skrap']],
      ['panjang-berat','Volume yang ditagih berbeda dari barang yang diterima pelanggan','Ubah panjang atau jumlah batang ke basis berat dengan spesifikasi produk yang dipakai. Uji terhadap timbang keluar, toleransi kontrak, dan tagihan.',['Daftar spesifikasi dimensi dan berat produk','Dokumen timbang keluar dan faktur penjualan per lot']]
    ]],
  ['K-SMELTER','smelter-nikel','Pengolahan bijih nikel menjadi produk antara',['24202'],
    ['Terima bijih menurut pemasok, timbang dalam keadaan basah, dan ambil sampel kadar.',
      'Hitung bijih kering yang diolah dan catat hasil feronikel atau produk antara per jalur.',
      'Tentukan berat dan kualitas penyerahan untuk tagihan awal maupun koreksi akhir.'],
    [
      ['kadar','Hasil output tidak sejalan dengan kandungan nikel pada bahan masuk','Samakan basis basah dan kering. Bandingkan kandungan nikel pada umpan, produk, serta terak dengan kadar yang diuji pada lot dan periode bersesuaian.',['Rekap timbang dan hasil uji kadar bijih','Lembar operasi, output, dan kadar produk per jalur']],
      ['koreksi-tagihan','Tagihan akhir tidak mengikuti berat atau kadar penyerahan yang disepakati','Cocokkan muatan dengan hasil uji pada titik serah. Rekonstruksi selisih dari tagihan sementara ke pembayaran akhir, termasuk penyesuaian kualitas yang terdokumentasi.',['Berita timbang dan hasil uji mutu di titik serah','Kontrak jual serta tagihan sementara dan akhir']]
    ]],
  ['K-EMAS','emas-perhiasan','Pemurnian, produksi perhiasan, dan perdagangan emas',['24201','32112','32113'],
    ['Terima emas atau perhiasan dan catat berat, kadar, serta kepemilikan barang.',
      'Proses pemurnian atau pembuatan, atau simpan barang untuk dijual, ditukar, dan dititipjualkan.',
      'Pisahkan nilai logam dan ongkos pengerjaan sesuai dokumen. Rekam penerimaan, retur, dan stok akhir.'],
    [
      ['kadar-logam','Mutasi emas murni tidak terjelaskan oleh hasil produksi, penjualan, dan susut','Konversi berat produk ke kandungan emas memakai kadar pada hasil uji. Bandingkan emas masuk, barang jadi, sisa pengerjaan, dan barang dikembalikan.',['Kartu stok berat dan kadar per lot','Hasil uji kadar serta laporan pengerjaan dan sisa emas']],
      ['tukar-tambah','Arus penerimaan bersih mencampur pembayaran dan perolehan emas tukar tambah','Pasangkan nota emas keluar dengan nota penerimaan emas lama. Uji berat, kadar, harga dasar, ongkos, dan pembayaran selisih.',['Nota penjualan dan formulir tukar tambah','Rincian penutupan kas serta pembayaran transaksi tukar tambah']]
    ]],
  ['K-OTOMOTIF','industri-otomotif','Perakitan kendaraan dan distribusi produsen',['29100','29200','29300','30911','30912'],
    ['Susun rencana model dan terima komponen atau kendaraan dari pabrik.',
      'Rakit, uji mutu, dan daftarkan identitas unit sebelum memindahkannya ke gudang atau dealer.',
      'Serahkan unit ke jaringan penjualan dan selesaikan penagihan, insentif dealer, atau biaya garansi.'],
    [
      ['unit','Unit keluar dari gudang belum seluruhnya dapat ditelusuri ke penyerahan','Rekonsiliasi nomor rangka dari daftar keluar ke dealer dengan bukti terima, faktur, unit demo, dan konsinyasi. Pisahkan retur.',['Daftar nomor rangka di gudang dan bukti terima dealer','Register faktur menurut nomor rangka dan status unit']],
      ['insentif','Insentif dealer mengubah nilai akhir tanpa dasar per model yang jelas','Uji kelayakan insentif per unit dengan bukti penjualan, model, periode program, dan nota kredit. Cegah penghitungan ulang unit yang batal.',['Ketentuan program dan daftar unit peserta','Nota kredit serta rekap penjualan dealer per unit']]
    ]],
  ['K-KONTRAKTOR-PEMERINTAH','proyek-pemerintah','Pelaksanaan proyek konstruksi yang dibayar pemberi kerja pemerintah',[],
    ['Mulai pekerjaan berdasarkan kontrak, rincian volume, jadwal termin, dan perubahan yang disahkan.',
      'Ukur progres fisik dan sahkan pekerjaan yang diterima sebelum penagihan.',
      'Catat pencairan, potongan, uang muka, retensi, dan penyelesaian proyek menurut kontrak.'],
    [
      ['termin','Termin yang dicairkan belum lengkap dalam pembukuan proyek','Pasangkan kontrak dan addendum dengan persetujuan progres, tagihan dan pencairan. Uraikan nilai bruto, retensi, angsuran uang muka, dan penyesuaian.',['Kontrak, addendum, dan berita acara kemajuan','Daftar termin dan bukti pencairan dari pemberi kerja']],
      ['subkon','Biaya pekerjaan pihak lain belum tertaut ke keluaran yang diterima','Telusuri sampel pembelian atau subkontrak dari perintah kerja, bukti pelaksanaan, hingga faktur dan dokumen pemotongan yang tersedia.',['Perjanjian subkon dan rincian pekerjaan lapangan','Berita acara subkon, faktur, dan bukti potong']],
      ['waktu','Penyerahan akhir dan pencairan melintasi periode pencatatan','Bandingkan tanggal penyelesaian dan serah terima dengan tanggal tagihan dan pencairan. Uji saldo pekerjaan, piutang, dan retensi akhir periode.',['Berita acara serah terima dan daftar penagihan','Rincian piutang dan retensi proyek akhir periode']]
    ]],
  ['K-PINJAMBENDERA','subkontrak-pelaksanaan','Pihak dalam subkontrak dan bukti pelaksanaan proyek',[],
    ['Petakan pemberi kerja, kontraktor tercantum, dan subkontraktor yang ditunjuk.',
      'Identifikasi tim, alat, bahan, dan pengawas yang benar-benar hadir per bagian pekerjaan.',
      'Cocokkan penerimaan dana dari proyek dengan pembayaran pihak pelaksana dan keluaran yang diserahkan.'],
    [
      ['pelaksana','Entitas dalam tagihan berbeda dari pelaksana yang dapat dibuktikan','Bandingkan pihak di perjanjian dan faktur dengan catatan mobilisasi, daftar pekerja, dan berita acara. Minta penjelasan atas pembagian tanggung jawab yang berbeda.',['Perjanjian subkon dan lampiran tanggung jawab','Log lapangan dan daftar tenaga serta alat per pelaksana']],
      ['arus-dana','Dana proyek sebagian besar diteruskan ke pihak yang tidak tercantum dalam kontrak','Pasangkan penerimaan termin dan pengeluaran setelah pencairan. Telusuri penerima ke bukti jasa atau material, lalu dokumentasikan biaya yang benar-benar ditanggung tiap pihak.',['Bukti pencairan termin serta rincian pembayaran proyek','Konfirmasi tagihan dan bukti serah terima dari penerima pembayaran']]
    ]],
  ['K-DEVELOPER','pengembang','Pengembangan dan penjualan unit properti',['68111','68129'],
    ['Peroleh lahan, bagi proyek menjadi unit, dan dokumentasikan biaya pembangunan per tahap.',
      'Terima pesanan dan uang muka, susun kontrak, serta catat perubahan atau pembatalan per unit.',
      'Serahkan unit kepada pembeli dan tautkan akad, pencairan pembiayaan, tagihan serta pelunasan.'],
    [
      ['unit-terjual','Unit yang telah diserahterimakan belum memiliki jejak penerimaan yang lengkap','Pasangkan nomor unit dalam daftar serah terima dengan kontrak, pencairan bank, kuitansi, dan buku piutang. Uraikan pembatalan atau pengalihan pemesan.',['Daftar unit, pembeli, dan berita acara serah terima','Jadwal tagihan, pencairan pembiayaan, dan kuitansi per unit']],
      ['harga-unit','Harga di pembukuan berbeda dari kesepakatan final per unit','Rekonstruksi harga dari daftar harga, diskon yang disetujui, perubahan spesifikasi, dan biaya tambahan. Bandingkan dengan nilai kontrak final serta tagihan.',['Daftar harga unit dan persetujuan diskon','Perjanjian jual beli serta addendum dan tagihan']],
      ['biaya-unit','Biaya tahap pembangunan dialokasikan ke unit yang tidak terkait','Tautkan biaya pekerjaan dan material ke tahap proyek, lalu uji dasar alokasi ke unit terjual dan unit tersisa dengan luas atau volume yang sama.',['Rekap biaya dan kemajuan menurut tahap proyek','Lembar alokasi biaya pembangunan ke unit terjual dan tersisa']]
    ]],
  ['K-SEWAGEDUNG','sewa-gedung','Penyewaan ruang dan pengelolaan gedung komersial',['68124','68125','68126','68127'],
    ['Petakan luas ruang, tenant, masa pakai, dan komponen biaya tiap perjanjian.',
      'Kelola pengisian ruang, fasilitas, dan utilitas sesuai kewajiban masing-masing pihak.',
      'Tagih sewa, layanan, dan utilitas. Pisahkan deposit serta saldo yang belum diterima.'],
    [
      ['okupansi','Ruang terisi atau masa perpanjangan belum tercermin pada tagihan','Gunakan daftar ruang dan masa pemakaian aktif untuk menghitung nilai pembanding per tenant. Verifikasi masa bebas sewa, perubahan luas, dan diskon kontrak.',['Daftar ruang, luas, dan riwayat okupansi','Kontrak tenant dan buku tagihan sewa']],
      ['komponen','Sewa, layanan dan deposit bercampur dalam satu penerimaan','Cocokkan setiap komponen tagihan ke kontrak, buku pembantu deposit, dan pelunasan. Telusuri pengembalian deposit serta pemakaian deposit untuk tunggakan.',['Rincian tagihan per komponen serta kontrak pengelolaan','Buku pembantu deposit dan pelunasan tenant']]
    ]],
  ['K-KMS','bangun-sendiri','Pembangunan fasilitas dengan biaya yang dihimpun sendiri',[],
    ['Tetapkan lokasi, tujuan pemakaian bangunan, tahap pembangunan, dan pihak penanggung biaya.',
      'Catat pembelian material dan upah langsung, termasuk bagian pekerjaan yang dikerjakan penyedia jasa.',
      'Hubungkan biaya yang dikapitalisasi dengan kemajuan dan tanggal mulai penggunaan bangunan.'],
    [
      ['biaya','Akun bangunan tidak memuat seluruh biaya pembangunan yang tercatat di dokumen pekerjaan','Rekonsiliasi pembelian material, upah dan pembayaran penyedia dengan mutasi aset per tahap. Rinci bahan tersisa dan pekerjaan yang masih berjalan.',['Buku besar aset dan pekerjaan dalam penyelesaian','Rekap pembelian material, upah, dan pembayaran penyedia per tahap']],
      ['pekerjaan','Pekerjaan yang diadakan langsung bercampur dengan paket yang diserahkan kontraktor','Bandingkan lingkup kontrak dan volume yang diterima dengan pemakaian material, pekerja yang dibayar langsung, dan progres keseluruhan.',['Kontrak penyedia dan berita acara pengukuran pekerjaan','Buku pemakaian material dan catatan pekerja langsung']]
    ]],
  ['K-AGENPROPERTI','intermediasi-properti','Perantara, penaksir, dan pengelola properti atas imbalan',['68210','68291','68299'],
    ['Terima mandat menjual, menyewakan, menilai, atau mengelola properti. Catat dasar penghitungan imbalan.',
      'Laksanakan pemasaran atau penilaian dan rekam transaksi penutup atau keluaran yang diterima klien.',
      'Tagih imbalan, hitung bagian rekan perantara, dan pisahkan uang klien yang masih dikelola.'],
    [
      ['komisi','Transaksi yang berhasil mengikat klien belum seluruhnya masuk daftar komisi','Pasangkan transaksi selesai dengan syarat timbulnya hak komisi dan tagihan. Pisahkan komisi tagih, uang muka, dan transaksi yang batal.',['Perjanjian mandat dan daftar transaksi properti selesai','Register tagihan komisi dan bukti pelunasan']],
      ['titipan','Penerimaan milik klien dan bagian komisi bercampur','Pisahkan arus titipan, imbalan, pembagian agen, dan penyaluran ke pemilik untuk setiap transaksi. Cocokkan saldo titipan yang belum disalurkan.',['Buku pembantu dana klien per properti','Rincian pembagian komisi dan pembayaran kepada pemilik']]
    ]],
  ['K-MARKETPLACE','pasar-daring','Pesanan, komisi, dan pencairan di pasar daring',['47901','47909'],
    ['Rekam pesanan dan metode pembayaran sambil mengenali pihak yang menjual barang.',
      'Ikuti pemenuhan barang, retur, voucher, dan ongkos pengiriman per pesanan.',
      'Hitung imbalan platform serta hak merchant dan cocokkan pencairan ke akun masing-masing.'],
    [
      ['nilai-transaksi','Nilai pesanan bruto, pendapatan platform, dan saldo merchant tidak terurai','Jembatani pesanan dibayar ke pencairan merchant melalui pembatalan, subsidi, komisi, ongkir, dan tahan dana. Bandingkan imbalan platform ke catatan pendapatan.',['Laporan pesanan per status dan komponen pembayaran','Laporan pencairan merchant serta buku pendapatan platform']],
      ['waktu-retur','Retur atau pengembalian dana dikaitkan ke masa dan merchant yang berbeda','Telusuri nomor pesanan asal hingga penerimaan barang kembali dan bukti pengembalian dana. Cocokkan pembetulan komisi dan saldo merchant.',['Log barang kembali, pembatalan, dan dana dikembalikan','Daftar koreksi komisi serta penyesuaian saldo merchant']]
    ]],
  ['K-DISTRIBUTOR','program-distribusi','Distribusi barang dengan program promosi dan rabat',[],
    ['Terima barang dari pemasok dan catat skema penjualan, diskon, serta target program per wilayah.',
      'Kirim barang ke pelanggan dan catat barang bonus atau retur melalui mutasi gudang.',
      'Jalankan perhitungan realisasi program hingga nota kredit, potongan tagihan, dan pembayaran.'],
    [
      ['rabat','Rabat akhir periode tidak terkait dengan pelanggan atau target yang dicatat','Hitung ulang dasar rabat menggunakan penjualan pelanggan yang memenuhi syarat kontrak. Uji retur setelah periode dan pastikan nota kredit hanya diterapkan sekali.',['Perjanjian promosi dan target menurut pelanggan','Daftar penjualan yang diperhitungkan serta nota kredit rabat']],
      ['barang-bonus','Barang bonus keluar tanpa jejak pada program atau catatan pelanggan','Rekonsiliasi pengeluaran barang dengan jenis pengiriman dan dokumen promosi. Cocokkan penerima, jumlah, dan masa dengan daftar peserta program.',['Mutasi persediaan barang promosi serta surat jalan','Daftar penyerahan bonus dan persetujuan program']]
    ]],
  ['K-SPBU','penyaluran-spbu','Penjualan bahan bakar melalui stasiun pengisian',['47301'],
    ['Terima bahan bakar per jenis ke tangki dan rekam volume masuk serta hasil ukur.',
      'Salurkan bahan bakar melalui pompa per giliran kerja dan catat pengujian pompa bila ada.',
      'Tutup kas penjualan bahan bakar dan barang lain, lalu cocokkan penerimaan dengan setoran dan pembayaran nontunai.'],
    [
      ['liter','Penurunan stok tangki tidak sejalan dengan meter pompa dan penerimaan kas','Pasangkan saldo tangki awal, penerimaan, penjualan menurut meter pompa, pengujian, dan saldo akhir. Cocokkan volume terjual dengan nilai kas dan nontunai per produk.',['Log pengukuran tangki dan bukti penerimaan bahan bakar','Rekap meter pompa serta tutup kas per giliran']],
      ['kartu','Pembayaran kartu pelanggan tidak seluruhnya tertaut ke transaksi penyaluran','Cocokkan transaksi kartu atau akun pelanggan dengan liter yang disalurkan, potongan yang disepakati, dan tagihan berikut pelunasan.',['Daftar penyaluran atas kartu dan akun pelanggan','Rekap tagihan kontrak dan pencairan pembayaran nontunai']]
    ]],
  ['K-DEALER','dealer-kendaraan','Perdagangan kendaraan melalui dealer',['46611','46612','46631','46632','47811','47812','47831','47832'],
    ['Terima unit dari pemasok atau tukar tambah dan rekam nomor rangka serta kepemilikan setiap kendaraan.',
      'Kelola penawaran, surat pemesanan, dan persetujuan pembiayaan pembeli.',
      'Serahkan unit, selesaikan pembayaran, dan catat diskon, insentif atau imbalan pihak pembiayaan.'],
    [
      ['nomor-rangka','Kendaraan yang telah diserahkan belum tercocokkan dengan faktur dan pembayaran','Jadikan nomor rangka sebagai penghubung antara penerimaan, persediaan, penyerahan dan faktur. Pisahkan unit demo, konsinyasi, dan pesanan batal.',['Kartu stok berdasarkan nomor rangka dan status','Register serah terima kendaraan, faktur, dan pembiayaan']],
      ['pembiayaan','Harga pelanggan, diskon, dan pencairan pembiayaan tidak membentuk nilai transaksi yang sama','Susun harga final unit dari pesanan, diskon, uang muka, tukar tambah dan pencairan. Uji imbalan pembiayaan secara terpisah.',['Surat pemesanan kendaraan serta persetujuan diskon','Lembar pencairan pembiayaan dan rincian kompensasi dealer']]
    ]],
  ['K-UMKM','pemisahan-usaha','Gerai eceran kecil dan penelusuran pengelolaan bersama',[],
    ['Tentukan pihak yang membeli dan memiliki barang, mengelola tiap gerai, dan menanggung biaya.',
      'Salurkan persediaan dari pemasok atau gudang ke gerai fisik dan toko daring.',
      'Terima penjualan melalui kas, rekening dan kanal pembayaran digital. Dokumentasikan perpindahan antarunit.'],
    [
      ['kanal','Penerimaan beberapa gerai disetor ke satu pihak tanpa rincian yang memadai','Pasangkan identitas gerai pada transaksi kasir, akun toko daring, dan rekening pencairan. Pisahkan titipan, penjualan dan pemindahan antarunit sebelum menjumlahkan nilai.',['Daftar gerai serta akun penjualan dan pembayaran','Rekap kasir, pesanan daring, dan pencairan per gerai']],
      ['kendali','Unit yang dibukukan terpisah menggunakan persediaan atau tenaga kerja bersama','Bandingkan pemilik barang, pemesan pembelian, penyetuju harga, serta pihak yang membayar upah dan sewa. Uji pembagian biaya dan mutasi antarunit dari bukti yang tersedia.',['Dokumen pengelola dan perjanjian pembagian biaya tiap gerai','Rekap pembelian bersama, mutasi stok, dan biaya tenaga kerja']]
    ]],
  ['K-BENGKEL','bengkel-kendaraan','Reparasi kendaraan dan penjualan suku cadang bengkel',['95311','95312','95320'],
    ['Terima kendaraan dan keluarkan perintah kerja sesuai keluhan, pemeriksaan awal, dan persetujuan pelanggan.',
      'Catat jam mekanik, suku cadang yang dikeluarkan, serta pengerjaan oleh pihak luar.',
      'Selesaikan tagihan pelanggan, klaim garansi atau pembayaran penanggung jasa, beserta pengembalian komponen.'],
    [
      ['perintah-kerja','Kendaraan selesai diperbaiki tetapi biaya tenaga atau komponen belum tertagih','Hubungkan perintah kerja selesai dengan faktur, kuitansi dan klaim garansi. Bandingkan tarif jasa serta komponen yang dipakai berdasarkan persetujuan.',['Perintah kerja yang selesai dan persetujuan pelanggan','Faktur bengkel dan register klaim garansi']],
      ['suku-cadang','Suku cadang keluar tanpa hubungan ke perintah kerja, penjualan, atau retur','Telusuri nomor komponen yang keluar menurut kendaraan atau pelanggan. Cocokkan ke barang kembali, penjualan eceran, dan pemakaian bengkel.',['Bukti pengeluaran komponen dan kartu stok bengkel','Daftar penjualan suku cadang dan retur per pekerjaan']]
    ]],
  ['K-JPT','pengurusan-logistik','Jasa pengurusan pengiriman dan angkutan multimoda',['52291','52311','52313','52319'],
    ['Terima instruksi kirim dan sepakati tanggung jawab, rute, serta dasar biaya.',
      'Pesan pengangkut dan urus perpindahan, penyimpanan, atau penyerahan kepada penerima.',
      'Tutup berkas pengiriman dan pisahkan jasa sendiri dari biaya yang dibayarkan untuk pelanggan sesuai bukti.'],
    [
      ['biaya-titipan','Biaya angkut pihak ketiga dan imbalan pengurusan tercampur','Cocokkan satu berkas pengiriman dengan kontrak pelanggan serta tagihan pengangkut. Uraikan biaya sendiri, pembayaran untuk pelanggan dan selisih terhadap tagihan.',['Instruksi pengiriman, kontrak jasa, dan tagihan pengangkut','Lembar rincian penutupan berkas dan tagihan pelanggan']],
      ['kiriman','Kiriman yang telah diterima belum ditagih atau ditagih lebih dari sekali','Pasangkan nomor pengiriman dan bukti terima dengan tagihan. Periksa kiriman gabungan, penagihan ulang, dan koreksi biaya penyimpanan.',['Register kiriman dan bukti serah terima','Daftar tagihan dan penyesuaian menurut nomor pengiriman']]
    ]],
  ['K-PELAYARAN','pengangkutan-laut-udara','Pengangkutan laut dan charter udara',['50111','50114','50121','50122','51102','51202'],
    ['Sepakati rute, kapasitas, perjalanan atau masa charter dan tanggung jawab biaya.',
      'Catat penumpang atau kargo yang benar-benar diangkut, waktu penggunaan, dan penyerahan.',
      'Tagih ongkos angkut, biaya tambahan, atau sewa perjalanan sesuai pelaksanaan dan ketentuan kontrak.'],
    [
      ['manifest','Muatan atau perjalanan yang terlaksana tidak terbaca dalam tagihan','Cocokkan manifest penumpang atau kargo dengan catatan perjalanan. Bandingkan jumlah, kelas, berat dan biaya tambahan dengan faktur per pelayaran atau penerbangan.',['Manifest dan catatan perjalanan kapal atau pesawat','Daftar tagihan ongkos angkut dan biaya tambahan']],
      ['charter','Jumlah hari atau jam yang digunakan berbeda dari masa charter tertagih','Bandingkan kontrak dengan waktu mulai dan selesai penggunaan serta catatan jeda. Telusuri biaya tambahan dan bukti pembayaran atau pemotongan yang tersedia.',['Perjanjian charter dan berita acara mulai serta selesai','Rekap tagihan charter, pembayaran, dan bukti potong']]
    ]],
  ['K-HOREKA','akomodasi-makanan','Penerimaan hotel, restoran, dan perantara pemesanan',['55101','55203','55400','56101','56400'],
    ['Terima reservasi kamar atau pesanan makanan dari pelanggan langsung dan pihak perantara.',
      'Serahkan kamar, makanan, dan layanan tambahan sesuai bukti pemakaian.',
      'Tutup tagihan, rekonsiliasi diskon, komisi serta retur dana, dan cocokkan seluruh kanal pencairan.'],
    [
      ['reservasi','Kamar atau pesanan terpenuhi tanpa tagihan yang dapat ditelusuri','Bandingkan malam kamar terpakai atau pesanan yang selesai dengan daftar tagihan dan kasir. Dokumentasikan pemakaian cuma-cuma, pembatalan, atau retur yang menjelaskan selisih.',['Laporan pemakaian kamar dan pesanan selesai','Rekap tagihan kamar serta penutupan kasir restoran']],
      ['pencairan','Setoran perantara disamakan dengan nilai bruto layanan','Susun jembatan dari nilai pesanan ke dana cair agar komisi, voucher yang ditanggung tiap pihak, potongan dan pengembalian dapat diuji terhadap dokumen.',['Rincian pesanan dari perantara dan skema komisi','Laporan pencairan per kanal dan mutasi penerimaan']]
    ]],
  ['K-KREATOR','kreator-konten','Produksi konten, sponsor, dan monetisasi audiens',['90130'],
    ['Sepakati jenis karya, tenggat publikasi, hak penggunaan, dan imbalan dengan sponsor atau pengelola kanal.',
      'Produksi dan publikasikan karya. Catat tinjauan, persetujuan, dan bukti penayangan.',
      'Pisahkan bayaran kampanye, royalti, pendapatan iklan platform, dan barang atau layanan yang diterima.'],
    [
      ['kampanye','Karya yang telah terbit belum dikaitkan dengan seluruh imbalan kampanye','Pasangkan jadwal unggah ke kontrak dan bukti persetujuan. Telusuri tagihan uang, barter atau barang sponsor yang didokumentasikan dan penyesuaiannya.',['Kontrak sponsor dan daftar keluaran publikasi','Bukti imbalan per kampanye termasuk serah terima barang']],
      ['monetisasi','Saldo monetisasi dan kas cair berbeda tanpa penjelasan terukur','Telusuri pendapatan yang ditampilkan platform per kanal ke laporan pencairan, potongan, nilai tukar yang digunakan dan saldo akhir periode.',['Ringkasan pendapatan platform per kanal','Rincian pencairan dan mutasi penerimaan menurut mata uang']]
    ]],
  ['K-PLATFORM','perantara-layanan-digital','Platform pemesanan layanan dan pembayaran mitra',['53301','55400','56400'],
    ['Perantarai pesanan perjalanan, pengantaran, atau akomodasi antara pengguna dan mitra.',
      'Rekam penyelesaian, perubahan tarif, insentif, layanan batal, dan pembayaran pengguna.',
      'Hitung imbalan intermediasi dan hak mitra serta rekonsiliasi dana yang disalurkan.'],
    [
      ['arus-mitra','Biaya layanan platform, penghasilan mitra dan uang pengguna belum dipisahkan','Pasangkan pesanan sukses dengan tarif, potongan, insentif dan saldo mitra. Uraikan nilai layanan bruto hingga komisi yang dicatat.',['Log pesanan berdasarkan jenis layanan dan status','Rincian penyelesaian pesanan serta saldo mitra']],
      ['insentif','Voucher atau subsidi dibebankan ke pihak yang berbeda dari kesepakatan','Uji pembagian beban promo berdasarkan syarat program dan perjanjian mitra. Telusuri perbedaan ke koreksi tagihan atau pembayaran.',['Ketentuan promo dan persetujuan mitra','Laporan pemakaian voucher dan koreksi penyelesaian']]
    ]],
  ['K-SOFTWARE','jasa-perangkat-lunak','Perangkat lunak, langganan, dan pemakaian komputasi',['58290','62191','62199','63102'],
    ['Sepakati lisensi, masa berlangganan, dukungan, atau pemakaian kapasitas per pelanggan.',
      'Aktifkan akun atau serahkan hasil pengembangan. Catat pengguna, kapasitas, dan perubahan paket.',
      'Tagih biaya awal, pemakaian berkala dan penyesuaian kapasitas sesuai masa layanan.'],
    [
      ['langganan','Akun aktif tidak selaras dengan pelanggan dan periode yang ditagih','Bandingkan tanggal aktivasi, jumlah pengguna atau kapasitas dengan kontrak dan tagihan. Uji masa coba, penambahan akun, dan pembatalan.',['Riwayat aktivasi dan pemakaian akun pelanggan','Kontrak, jadwal penagihan, dan daftar koreksi langganan']],
      ['kapasitas','Pembelian cloud atau lisensi belum dapat dialokasikan ke layanan terkait','Tautkan akun vendor dan biaya per satuan ke pemakaian infrastruktur atau lisensi. Pisahkan biaya operasional sendiri dari produk yang diteruskan ke pelanggan.',['Tagihan vendor cloud atau lisensi berdasarkan akun','Laporan pemakaian kapasitas serta alokasi biaya per produk']]
    ]],
  ['K-MENARA','layanan-menara','Pemanfaatan menara dan lokasi jaringan telekomunikasi',['61909'],
    ['Daftarkan lokasi, pemilik lahan dan titik yang tersedia untuk perangkat tenant.',
      'Aktifkan perangkat setelah pemasangan. Pemilik atau pengelola lokasi memberi daya dan pemeliharaan sesuai perjanjian.',
      'Tagih penempatan perangkat, masa pakai, dan penggantian biaya daya atau pekerjaan tambahan.'],
    [
      ['tenant-menara','Penambahan tenant atau perangkat belum tercermin pada tagihan lokasi','Cocokkan inventaris perangkat dan tanggal aktif dengan masa tagih, tarif lokasi, perangkat tambahan, dan perubahan kontrak.',['Daftar lokasi, perangkat tenant dan tanggal aktivasi','Kontrak penempatan dan rekap tagihan per lokasi']],
      ['listrik','Penggantian biaya listrik tidak didukung pemakaian atau dasar pembagian','Bandingkan meter lokasi dan catatan pembagian daya antarperangkat dengan tagihan penyedia listrik dan rincian biaya yang ditagih balik.',['Daftar pembacaan listrik dan metode alokasi antar-tenant','Tagihan penyedia daya dan tagihan penggantian biaya']]
    ]],
  ['K-P2P','pendanaan-platform','Pendanaan daring dari pemberi dana ke peminjam',['66161','66162'],
    ['Cocokkan pemberi dana dengan permohonan peminjam dan arsipkan kesepakatan tiap pinjaman.',
      'Salurkan pokok melalui rekening yang ditentukan dan rekam jadwal pembayaran.',
      'Alokasikan pembayaran ke pokok, imbalan pemberi dana, biaya, dan penyaluran kembali.'],
    [
      ['alokasi','Pelunasan pinjaman bercampur dengan imbalan platform atau pemberi dana','Telusuri sampel pembayaran ke jadwal pinjaman. Rekonsiliasi bagian pokok, imbalan, biaya keterlambatan, dan penyaluran kepada pihak yang berhak.',['Jadwal pinjaman serta rekap pembayaran tiap komponen','Laporan penyaluran dana dan imbalan menurut pemberi dana']],
      ['rekening-perantara','Saldo dana yang belum dialokasikan berbeda antara sistem platform dan rekening penampung','Pada tanggal penutupan yang sama, cocokkan saldo transaksi masuk dan penyaluran yang belum selesai. Uji pembalikan dan pengembalian dana.',['Rekonsiliasi buku pembantu dana penampung','Mutasi rekening penampung dan daftar transaksi tertunda']]
    ]],
  ['K-MULTIFINANCE','pembiayaan-aset','Pembiayaan aset, sewa pembiayaan, dan pengelolaan jaminan',['64910','64930','64953','64954','64959'],
    ['Telaah pemohon dan objek pembiayaan, barang jaminan, atau piutang yang dialihkan.',
      'Cairkan pembiayaan dan catat jadwal angsuran, biaya, serta keberadaan aset atau jaminan.',
      'Terima angsuran atau hasil penyelesaian jaminan dan perbarui saldo kontrak per pelanggan.'],
    [
      ['angsuran','Kas angsuran tidak dipisahkan menurut pokok, imbalan, dan biaya','Rekonstruksi saldo kontrak dari pencairan, pembayaran, pengurangan, serta perubahan jadwal. Cocokkan komponen penerimaan ke buku pembantu dan kas.',['Perjanjian pembiayaan dan jadwal angsuran','Buku pembantu kontrak berikut rincian penerimaan']],
      ['jaminan','Objek pembiayaan atau hasil penyelesaian jaminan belum tertaut ke kontrak','Pasangkan nomor aset atau jaminan dengan riwayat tunggakan serta bukti penarikan, pengembalian, atau penjualan. Cocokkan perlakuan hasilnya pada saldo pelanggan.',['Daftar objek pembiayaan dan riwayat penguasaan jaminan','Dokumen penjualan jaminan serta lembar penutupan kontrak']]
    ]],
  ['K-KOPERASI','keuangan-koperasi','Simpanan dan pinjaman koperasi',['64191','64192'],
    ['Terima simpanan dan dokumentasikan produk, anggota, serta pihak yang menyetor.',
      'Setujui dan cairkan pinjaman, lalu rekam saldo dan jadwal pembayaran per anggota.',
      'Terima angsuran, catat balas jasa simpanan, dan hitung pembagian hasil yang diputuskan.'],
    [
      ['saldo-anggota','Setoran atau angsuran tidak membentuk saldo anggota yang sama dengan pembukuan','Pasangkan transaksi kas ke rekening anggota. Rekonsiliasi saldo awal dan akhir per produk, membedakan angsuran pokok, imbalan dan pemindahan simpanan.',['Buku pembantu simpanan dan pinjaman anggota','Register kas, setoran bank, dan penerimaan angsuran']],
      ['balas-jasa','Balas jasa simpanan dan pembagian hasil tercatat pada penerima yang berbeda','Cocokkan dasar perhitungan per anggota, periode, keputusan pembagian dan pembayaran. Periksa saldo yang belum dibayar serta pembayaran ke pihak selain anggota.',['Perhitungan balas jasa simpanan dan keputusan pembagian hasil','Daftar penerima dan bukti pembayaran kepada anggota']]
    ]],
  ['K-HOLDING','keuangan-holding','Arus dana, investasi, dan layanan dalam grup usaha',['64210','64220','70100'],
    ['Petakan penyertaan, pinjaman, sumber pendanaan dan layanan kantor pusat untuk tiap entitas.',
      'Catat aliran dana, pekerjaan kantor pusat, dan dasar pembebanan antarperusahaan.',
      'Perbarui saldo emiten atau anak usaha, imbalan kontrak, dan piutang atau utang antarpihak.'],
    [
      ['pembiayaan','Dana pinjaman digunakan oleh entitas yang berbeda dari pihak pembayar biaya','Tautkan pencairan dan pembayaran bunga ke rekening serta perjanjian yang berlaku. Uji penyaluran ulang dan saldo dari konfirmasi kedua pihak.',['Perjanjian pinjaman grup dan mutasi dana antarperusahaan','Konfirmasi saldo serta perincian biaya per entitas']],
      ['layanan','Biaya kantor pusat dibagi tanpa hubungan ke layanan yang diterima','Periksa keluaran layanan dan penerima manfaat. Hitung ulang pembagian menggunakan dasar yang didokumentasikan, lalu cocokkan dengan tagihan tiap entitas.',['Perjanjian layanan, hasil pekerjaan dan daftar penerima','Lembar alokasi biaya grup serta tagihan antarperusahaan']]
    ]],
  ['K-ASURANSI','polis-dan-penjaminan','Polis asuransi, reasuransi, dan program pensiun',['65111','65112','65121','65122','65131','65132','65201','65202','65301','65302'],
    ['Terbitkan polis atau daftarkan peserta. Catat premi, iuran, dan hak masing-masing pihak.',
      'Rekam perubahan polis, klaim, komisi perantara, atau bagian yang dialihkan ke reasuradur.',
      'Selesaikan pencairan manfaat atau klaim dan rekonsiliasi data kontrak ke pembukuan.'],
    [
      ['klaim','Pembayaran klaim dan pemulihan dari reasuradur tidak tertaut ke kejadian yang sama','Pasangkan klaim, pembayaran kepada pihak yang berhak dan pengakuan bagian reasuradur menurut kontrak. Uji saldo klaim tertunda pada penutupan.',['Register klaim dan berkas pembayaran manfaat','Bordereau reasuransi dan rincian pemulihan klaim']],
      ['komisi','Komisi yang dibayar tetap tercatat setelah polis batal atau berubah','Bandingkan perubahan status polis dengan skema komisi per agen. Telusuri pembayaran, pembalikan, dan dokumen pemotongan yang tersedia.',['Rekap status polis dan perjanjian komisi agen','Daftar komisi, pembalikan dan bukti pembayaran']]
    ]],
  ['K-KRIPTO','layanan-aset-digital','Perdagangan, perantaraan, dan penitipan aset digital',['66113','66123','66132'],
    ['Terima pesanan dan catat saldo aset atau kas tiap pengguna sesuai peran penyedia layanan.',
      'Jalankan transaksi atau perpindahan aset dan rekam imbalan secara terpisah.',
      'Rekonsiliasi catatan transaksi, aset atau kas pengguna, dan dana yang masih dalam penyelesaian.'],
    [
      ['perdagangan','Volume transaksi tidak membentuk imbalan layanan yang tercatat','Bandingkan catatan perdagangan selesai dengan dasar penghitungan biaya per transaksi. Pisahkan perdagangan batal, transaksi internal, dan pengembalian biaya.',['Register perdagangan dan status penyelesaian','Daftar biaya layanan dan catatan pembukuan imbalan']],
      ['titipan','Saldo aset pengguna dan saldo penitipan berbeda pada tanggal yang sama','Rekonsiliasi saldo awal, setoran, perpindahan, penarikan dan saldo akhir menurut jenis aset. Uji transaksi yang masih dalam penyelesaian dengan konfirmasi penitipan.',['Buku pembantu aset pengguna dan daftar perpindahan','Konfirmasi saldo penampung atau penitipan pada tanggal penutupan']]
    ]],
  ['K-OUTSOURCING','tenaga-alih-daya','Penyediaan tenaga kerja untuk operasi pelanggan',['78200'],
    ['Sepakati lokasi, kompetensi, jumlah orang atau jam, dan komponen biaya yang dapat ditagihkan.',
      'Tempatkan personel, catat kehadiran serta penggantian, dan proses penggajian.',
      'Sahkan layanan bersama pelanggan dan tagih penjagaan, kebersihan, atau pekerjaan lain sesuai kontrak.'],
    [
      ['tenaga','Jumlah petugas dan jam pada tagihan berbeda dari personel yang hadir','Pasangkan lokasi, nama atau identitas roster, jam disetujui, dan penggajian dengan jumlah orang dan periode yang ditagih. Uji lembur serta personel pengganti.',['Daftar penempatan dan kehadiran yang disetujui','Tagihan pelanggan dan rekap penggajian per lokasi']],
      ['komponen','Penggantian biaya tenaga bercampur dengan imbalan antarpekerjaan','Uraikan upah, lembur, perlengkapan, dan imbalan pengelolaan berdasarkan perjanjian. Bandingkan biaya yang diklaim kembali dengan pembayaran sebenarnya.',['Kontrak alih daya dan rincian komponen tagihan','Bukti pembayaran upah, lembur, dan perlengkapan']]
    ]],
  ['K-TRAVEL','biro-perjalanan','Pemesanan paket, jasa biro perjalanan, dan perjalanan ibadah',['79110','79121','79122','79129'],
    ['Terima pesanan, uang muka, dan pilihan paket. Identifikasi pihak yang menjadi penyedia tiket dan akomodasi.',
      'Konfirmasi perjalanan dengan pemasok. Catat peserta, tiket, jadwal, perubahan, dan pembatalan.',
      'Selesaikan biaya pemasok, hitung bagian biro, lalu rekonsiliasi pelunasan atau pengembalian dana.'],
    [
      ['peserta','Peserta berangkat belum seluruhnya dijembatani ke tagihan paket','Pasangkan daftar keberangkatan dengan pesanan, nilai paket, uang muka, pelunasan, dan transaksi yang dibatalkan. Cocokkan biaya per peserta ke pesanan pemasok.',['Daftar peserta dan konfirmasi tiket serta akomodasi','Rekap penjualan paket, uang muka, dan pelunasan']],
      ['komisi','Nilai tiket untuk pemasok dan imbalan agen disajikan tanpa perincian','Cocokkan harga pelanggan dengan kontrak pemasok, biaya layanan atau komisi, serta penyetoran yang sebenarnya. Periksa dana yang masih terutang kepada pemasok.',['Perjanjian perantara dan tagihan pemasok perjalanan','Lembar penyelesaian per pesanan dan bukti penyaluran dana']]
    ]],
  ['K-SEWAALAT','sewa-alat-kendaraan','Sewa armada dan alat berat',['77100','77393','77395'],
    ['Identifikasi aset dan kondisi awal lalu sepakatkan lokasi, tarif, masa sewa dan komponen jasa.',
      'Serahkan aset, ukur hari atau jam pemakaian, dan dokumentasikan perubahan lokasi atau masa sewa.',
      'Tagih pemakaian, operator atau biaya tambahan sesuai bukti. Periksa pengembalian dan kondisi akhir.'],
    [
      ['pemakaian','Aset berada di lokasi pelanggan melampaui periode yang ditagih','Bandingkan tanggal serah terima dan kembali, catatan jam alat, jeda, serta perpanjangan dengan tagihan setiap unit.',['Register aset dan bukti serah terima atau pengembalian','Catatan penggunaan dan rincian tagihan sewa per unit']],
      ['layanan','Biaya operator, mobilisasi, atau bahan bakar tidak tertaut ke kontrak sewa','Rekonsiliasi komponen tagihan tambahan dengan tanggungan menurut kontrak dan biaya yang dikeluarkan. Telusuri koreksi serta persetujuan pelanggan.',['Kontrak sewa berikut pengaturan operator dan biaya tambahan','Bukti pengeluaran dan persetujuan tagihan tambahan']]
    ]],
  ['K-IKLAN','pengelolaan-iklan','Produksi iklan dan pemesanan ruang media',['73100'],
    ['Terima arahan kampanye dan anggaran. Tentukan hasil yang dibuat sendiri dan media yang dipesan.',
      'Jalankan produksi atau penayangan dan simpan bukti tayang, perubahan jadwal, serta pembatalan.',
      'Hitung tagihan, imbalan pengelolaan, biaya media yang dibayarkan, dan pengembalian dari media.'],
    [
      ['tayang','Penayangan yang sudah dikonfirmasi tidak sesuai dengan jumlah yang ditagih','Pasangkan jadwal dan bukti tayang per kanal dengan pesanan perubahan serta tagihan. Uji tayang pengganti, diskon volume, dan penghentian.',['Pesanan penempatan media dan bukti penayangan','Tagihan kampanye serta catatan perubahan penempatan']],
      ['dana-media','Kas untuk membayar media dan imbalan agensi tercampur','Susun jembatan nilai tagihan klien ke pembayaran media dan imbalan agensi. Uji nota kredit media serta pihak yang menanggung selisih menurut kontrak.',['Kontrak kampanye dan ketentuan biaya media','Buku pembantu setoran media, nota kredit, dan pembayaran vendor']]
    ]],
  ['K-RS','layanan-rumah-sakit','Episode layanan rumah sakit, klinik, dan praktik medis',['86101','86103','86105','86109','86201','86202','86203'],
    ['Daftarkan episode layanan dan penanggung bayar, lalu catat tindakan, pemeriksaan, obat, dan jasa tenaga medis.',
      'Tutup episode dan susun tagihan pasien atau ajukan klaim kepada penanggung.',
      'Rekonsiliasi klaim, koreksi, kas, dan pembagian imbalan tenaga medis.'],
    [
      ['episode','Tindakan atau obat yang telah diberikan belum tertaut dengan tagihan episode','Cocokkan nomor episode, tindakan dan mutasi obat dengan register tagihan. Uji item yang termasuk paket, pengembalian obat, dan klaim yang dikoreksi.',['Rekap tindakan serta pemakaian obat per nomor episode tanpa nama pasien','Daftar tagihan, klaim, dan koreksi berdasarkan nomor episode']],
      ['jasa-medis','Imbalan tenaga medis tidak mengikuti layanan atau dasar pembagian yang terdokumentasi','Pasangkan jasa per tenaga medis dengan episode yang selesai, penyesuaian karena klaim, dan formula pembagian. Bandingkan hasil dengan daftar pembayaran dan bukti potong yang tersedia.',['Perjanjian pembagian jasa dan rekap jasa menurut tenaga medis','Daftar pembayaran jasa medis serta bukti potong']]
    ]],
  ['K-YAYASAN','kegiatan-yayasan','Dana program, layanan pendidikan, dan kegiatan yayasan',[],
    ['Identifikasi program, sumber dana, pihak pemberi dana, dan pembatasan penggunaan yang disepakati.',
      'Catat layanan serta biaya per kegiatan, termasuk transaksi unit usaha yang terkait.',
      'Pertanggungjawabkan penerimaan, penggunaan, sisa dana dan perpindahan antarkegiatan.'],
    [
      ['dana-program','Dana terikat tercampur dengan penerimaan layanan atau aktivitas usaha','Pasangkan penerimaan ke maksud pemberian dan program. Rekonsiliasi pengeluaran dan saldo tersisa dengan pembukuan per sumber dana.',['Perjanjian pendanaan program dan bukti penerimaan','Laporan realisasi, buku pembantu, dan saldo per sumber dana']],
      ['layanan','Penerimaan dari layanan belum mencerminkan peserta yang tercatat','Bandingkan daftar peserta, tagihan, pembebasan biaya yang disetujui, serta pelunasan. Uji pendapatan unit usaha dan transaksi internal secara terpisah.',['Daftar peserta kegiatan, harga layanan dan pembebasan biaya','Rekap tagihan dan penerimaan layanan per unit']]
    ]],
  ['K-INSTANSI','belanja-instansi','Belanja pemerintah dan penelusuran pemotongan serta pemungutan',[],
    ['Tetapkan belanja dan arsipkan kontrak, pesanan, serta pihak penyedia barang atau jasa.',
      'Sahkan penerimaan barang atau jasa dan nyatakan nilai bruto, potongan pembayaran, dan nilai dicairkan.',
      'Rekonsiliasi dokumen pencairan, bukti pemotongan atau pemungutan, penyetoran, dan pelaporan.'],
    [
      ['pencairan','Dokumen pencairan tidak tertaut ke bukti potong atau pungut yang dicatat','Bandingkan nilai bruto, identitas penyedia dan tanggal pada register pembayaran dengan bukti yang tersedia. Uraikan potongan, pembatalan, dan pencairan pengganti.',['Register pembayaran dan berkas pencairan per penyedia','Daftar bukti potong dan pungut beserta data pembetulan']],
      ['setoran','Potongan dari pembayaran belum terhubung ke setoran pada periode yang sesuai','Telusuri nilai yang dipotong sejak pembayaran hingga setoran dan laporan. Pisahkan koreksi, pemindahan pembayaran dan setoran gabungan yang punya beberapa transaksi asal.',['Buku pembantu potongan per pencairan dan masa','Bukti setoran serta register pelaporan atau pembetulan bendahara']]
    ]],
  ['K-MIRAS','minuman-beralkohol','Produksi dan distribusi minuman beralkohol',['11010','11020','11030'],
    ['Catat penerimaan bahan dan kemasan menurut produk serta ukuran yang akan dihasilkan.',
      'Timbang atau ukur hasil per bets, catat kehilangan atau produk rusak, dan rekonsiliasi pita yang digunakan.',
      'Keluarkan produk per ukuran, pelanggan dan lot. Dokumentasikan penjualan, retur, serta sisa gudang.'],
    [
      ['liter-kemasan','Jumlah liter yang dikemas tidak sejalan dengan hasil produksi dan persediaan','Konversi kemasan ke liter menggunakan ukuran per produk. Susun arus volume yang diolah, dikemas, rusak, serta disimpan, lalu uji hasil pada bets dan periode yang sama.',['Rekap produksi serta ukuran, lot, dan volume hasil kemasan','Kartu stok curah dan barang jadi per bets']],
      ['pita-keluar','Pemakaian pita tidak cocok dengan produk yang dikirim dan masih ada di gudang','Cocokkan jenis dan ukuran pita yang dipakai atau rusak dengan produk berlabel, muatan keluar, retur dan persediaan akhir.',['Daftar pemakaian serta pembatalan pita per jenis kemasan','Register barang berpita, penyerahan, dan retur per lot']]
    ]],
  ['K-BERAS','giling-padi','Pengeringan, penggilingan, dan penyosohan gabah',['10631'],
    ['Terima gabah, catat berat serta kadar air, dan pisahkan pembelian dari gabah milik pelanggan.',
      'Keringkan dan giling gabah. Rekam beras, menir, dedak atau sekam menurut proses dan lot.',
      'Timbang produk saat diserahkan. Catat barang kembali, hasil samping terjual, dan imbalan jasa giling.'],
    [
      ['rendemen','Gabah yang masuk tidak dapat dijelaskan oleh produk, hasil samping, dan susut','Bandingkan gabah terolah dan hasilnya dengan basis kadar air yang konsisten. Pisahkan jasa giling dan pengolahan milik sendiri sebelum menghitung rendemen.',['Tiket timbang dan uji kadar air gabah','Laporan penggilingan serta mutasi beras dan hasil samping']],
      ['jasa-giling','Gabah pelanggan atau hasil samping dicampur dengan penjualan milik penggilingan','Tautkan lot pelanggan ke bukti serah kembali dan imbalan yang ditagih. Periksa hasil samping yang diserahkan, dipertahankan, atau dijual.',['Perintah penggilingan dan kesepakatan atas hasil samping','Daftar pengembalian hasil serta catatan penjualan hasil samping']]
    ]],
  ['K-GULA','produksi-gula','Pengolahan tebu dan pemurnian gula',['10721'],
    ['Terima tebu dari kebun atau gula mentah untuk pemurnian. Rekam bobot, asal dan mutu.',
      'Ukur gula jadi dan hasil samping dari tiap giliran atau lot. Tentukan hak pihak pemasok bila diperjanjikan.',
      'Catat stok, pembagian hasil dan pengiriman gula atau hasil samping ke pembeli.'],
    [
      ['hasil-tebu','Bagian gula pemasok dan hasil yang dijual tidak sejalan dengan produksi terukur','Tautkan berat tebu dan mutu ke catatan proses, tonase gula jadi, dan daftar pembagian. Bedakan pengambilan bagian oleh pemasok dari penjualan atas namanya.',['Timbang tebu dan catatan produksi per giliran','Perjanjian bagi hasil dan rekap pengeluaran bagian pemasok']],
      ['pemurnian','Volume gula yang dimurnikan dan dijual berbeda dari arus bahan serta produk yang tercatat','Rekonsiliasi saldo gula mentah, penerimaan, bahan yang diproses, hasil jadi, pengiriman dan persediaan akhir. Uji hasil samping serta susut per lot.',['Kartu penerimaan gula mentah dan laporan pemurnian','Kartu stok gula jadi, mutasi hasil samping, dan surat jalan']]
    ]],
  ['K-SUSU','olah-susu','Pengumpulan dan pengolahan susu menjadi produk pangan',['10501','10502','10503','10504','10509'],
    ['Terima susu segar atau bahan susu lain. Ukur kuantitas, mutu, dan kandungan padatan menurut lot.',
      'Kelola pendinginan, pemrosesan, pencampuran dan pengemasan. Catat hasil yang ditolak atau dikerjakan ulang.',
      'Salurkan produk dan kelola retur dingin atau kedaluwarsa. Rekonsiliasi penjualan dan persediaan.'],
    [
      ['neraca-padatan','Hasil produksi dan bahan susu yang dipakai tidak sejalan setelah penyamaan satuan','Bandingkan bahan masuk dan hasil jadi per lot berdasarkan berat atau padatan. Uji penambahan bahan lain, produk turun mutu dan pemrosesan ulang.',['Hasil uji mutu dan rekap penerimaan bahan susu','Laporan formulasi, pengolahan, dan hasil produksi per lot']],
      ['retur','Retur dan pemusnahan produk susu tidak cocok dengan koreksi penjualan atau persediaan','Pasangkan hari dan lot retur dengan bukti penerimaan kembali, keputusan pemusnahan atau pemrosesan ulang, nota kredit, dan mutasi gudang.',['Register retur dan bukti penanganan produk berdasarkan lot','Nota kredit serta mutasi gudang produk dingin']]
    ]],
  ['K-PAKAN','produksi-pakan','Pencampuran ransum dan konsentrat pakan hewan',['10801','10802'],
    ['Terima bahan curah dan aditif sekaligus mencatat hasil uji mutu serta satuan timbang.',
      'Takar formula per bets, campur dan bentuk pakan. Telusuri barang jadi, bahan kembali, dan susut.',
      'Simpan pakan per spesifikasi untuk dijual atau dialihkan ke peternakan sendiri. Cocokkan jumlah yang keluar.'],
    [
      ['formula','Pemakaian bahan jauh berbeda dari formula dan hasil bets yang dibukukan','Bandingkan jumlah bahan aktual dengan formula yang berlaku pada bets tersebut. Uji pergantian bahan, pemrosesan kembali, serta susut yang didokumentasikan.',['Lembar formula dan perubahan komposisi per bets','Bukti penimbangan bahan serta rekap hasil pencampuran dan susut']],
      ['penyaluran','Pakan ke peternakan sendiri tercampur dengan pengiriman pelanggan atau penjualan barang contoh','Tautkan barang keluar ke tujuan dan dokumen yang tepat. Bandingkan catatan pengalihan internal dengan penerimaan kandang serta pengiriman pelanggan dengan tagihan.',['Daftar pengeluaran pakan dan tujuan menurut bets','Bukti terima kandang, faktur penjualan, dan catatan barang contoh']]
    ]],
];
