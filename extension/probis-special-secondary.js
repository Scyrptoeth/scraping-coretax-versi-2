export const secondaryProfiles=[
  ['K-AMDK','air-minum','Air kemasan dan depot isi ulang',['11051','11052'],[
    'Terima air baku, catat sumber dan liter yang masuk ke tempat pengolahan.',
    'Saring air, siapkan wadah, lalu catat liter atau unit yang lolos pengisian.',
    'Serahkan pesanan kepada distributor atau pelanggan depot. Catat galon yang dipinjamkan secara terpisah.'
  ],[
    ['kemasan','Jumlah kemasan terpakai berbeda dari unit yang dibukukan','Rekonsiliasi wadah dan tutup menurut ukuran dengan unit terisi, cacat, stok akhir dan penjualan.',['Kartu stok wadah dan tutup per ukuran','Laporan pengisian dan penjualan per ukuran']],
    ['galon','Uang jaminan galon dan hasil penjualan bercampur','Pasangkan galon keluar dan kembali dengan penerimaan serta pengembalian jaminan, lalu bandingkan dengan akun penjualan.',['Register pinjam dan pengembalian galon','Rincian penerimaan kas per transaksi depot']]
  ]],
  ['K-RPH','pemotongan-hewan','Pemotongan hewan dan penjualan hasilnya',['10111','10112','10113','10119'],[
    'Terima hewan hidup dan catat pemilik jika hewan datang untuk dipotong dengan imbalan jasa.',
    'Catat ekor yang dipotong, berat karkas, produk samping dan hasil yang ditolak.',
    'Serahkan hasil kepada pemilik hewan atau jual karkas dan produk samping yang menjadi milik usaha.'
  ],[
    ['hasil','Karkas atau produk samping keluar tanpa nilai yang dapat ditelusuri','Pasangkan hasil per jenis hewan ke dokumen keluar, penjualan, pengembalian ke pemilik, atau pemusnahan yang tercatat.',['Register pemotongan dan penimbangan karkas','Daftar penyerahan karkas dan produk samping']],
    ['jasa','Tagihan jasa pemotongan tertukar dengan penjualan daging','Pilih pelanggan yang membawa hewan sendiri. Cocokkan jumlah ekor dan kesepakatan jasa dengan tagihan serta barang yang dikembalikan.',['Pesanan jasa pemotongan dan daftar pemilik hewan','Tagihan jasa serta bukti serah terima hasil']]
  ]],
  ['K-TERIGU','tepung-terigu','Penggilingan gandum menjadi tepung',['10616'],[
    'Terima gandum, timbang per kiriman dan tempatkan dalam silo menurut mutu.',
    'Siapkan campuran, giling dan ayak gandum. Catat tepung, hasil samping dan penyusutan.',
    'Kemas tepung atau salurkan secara curah, lalu tagih sesuai mutu dan berat yang diterima pembeli.'
  ],[
    ['neraca-gandum','Selisih berat gandum belum terhubung ke keluaran','Susun mutasi silo dan bandingkan gandum yang masuk penggilingan dengan tepung, dedak, susut dan stok proses pada periode yang sama.',['Mutasi silo per kiriman gandum','Neraca massa penggilingan per periode']],
    ['grade','Pengiriman tepung curah tercatat dengan mutu atau berat berbeda','Bandingkan kode mutu dan berat bersih per muatan antara data timbang, surat jalan dan nilai yang ditagih.',['Tiket timbang dan surat jalan pengiriman tepung','Faktur penjualan tepung per muatan']]
  ]],
  ['K-ALASKAKI-MAKLOON','alas-kaki-kontrak','Produksi alas kaki berdasarkan pesanan ekspor',['15201','15202','15203','15209'],[
    'Terima spesifikasi model dan ukuran dari pemesan. Bedakan bahan titipan dan bahan milik pabrik.',
    'Potong dan rakit komponen sesuai pesanan, kemudian catat pasangan yang lulus uji mutu.',
    'Kemas menurut ukuran, kirim ke tujuan yang disepakati, lalu tagih produk atau jasa yang dikerjakan.'
  ],[
    ['pasangan','Pasangan yang dimuat lebih banyak dari yang ditagih','Cocokkan jumlah pasangan per pesanan dan nomor karton antara pengiriman serta tagihan. Telusuri barang contoh, pengganti dan retur.',['Daftar kemasan ekspor per model dan ukuran','Tagihan pelanggan per pesanan produksi']],
    ['bahan-titipan','Bahan pemesan masuk ke biaya milik pabrik','Lacak komponen per lot dari berita acara titipan ke pemakaian dan pengembalian. Bandingkan dengan komponen yang dibebankan ke pesanan.',['Register bahan titipan per pemesan','Rincian biaya pabrik per pesanan alas kaki']]
  ]],
  ['K-GARMEN-KB','garmen-fasilitas','Tekstil dan garmen dengan persediaan fasilitas kepabeanan',[],[
    'Terima kain dan aksesori. Tandai lot, pemilik barang dan dokumen pemasukan yang menyertainya.',
    'Keluarkan bahan untuk pemotongan, jahit dan selesaikan pesanan. Catat sisa potong serta produk cacat.',
    'Pisahkan catatan pengiriman ekspor dan penjualan lokal, lalu cocokkan kuantitas yang keluar dengan persediaan.'
  ],[
    ['alur-lot','Lot bahan keluar dari register tanpa tujuan yang jelas','Cocokkan pemasukan, pemakaian, sisa dan pengeluaran tiap lot dengan bukti pemindahan. Periksa perpindahan mendekati akhir periode.',['Kartu persediaan fasilitas per lot','Pemberitahuan pabean pemasukan dan pengeluaran barang']],
    ['tujuan','Barang untuk ekspor masuk penjualan lokal dengan pencatatan berbeda','Lacak pesanan dan nomor kemasan sampai dokumen pengangkutan, penerima dan faktur. Bedakan tujuan awal dengan perubahan tujuan yang terdokumentasi.',['Daftar pengiriman dan perubahan tujuan per pesanan','Faktur lokal dan dokumen pengiriman ekspor']]
  ]],
  ['K-BATIK-KONVEKSI-UMKM','batik-dan-jahit','Batik, tenun rumahan dan pesanan jahit',['13122','13133','14111','14120','14301'],[
    'Terima pesanan model dan ukuran. Sepakati uang muka, bahan dari pelanggan dan tenggat.',
    'Buat atau siapkan kain, potong dan jahit. Catat pekerjaan yang diserahkan ke penjahit luar.',
    'Serahkan pesanan di toko atau melalui pengiriman daring, lalu catat pelunasan serta perubahan pesanan.'
  ],[
    ['pesanan-daring','Pesanan selesai muncul di platform tetapi tidak di rekap penjualan','Pasangkan ID pesanan dengan bukti kirim dan pencairan. Pisahkan biaya platform, pesanan batal, serta pengembalian dana.',['Unduhan pesanan dan pencairan toko daring','Rekap penjualan menurut kanal']],
    ['uang-muka','Pelunasan pesanan jahit tidak terhubung ke uang muka','Cocokkan kuitansi uang muka, tahap penyelesaian dan jumlah akhir pesanan. Cari pembayaran terpecah yang belum dibukukan pada pelanggan terkait.',['Buku pesanan jahit dan perubahan ukuran','Kuitansi uang muka dan pelunasan pelanggan']]
  ]],
  ['K-SAWMILL-PANEL','kayu-primer','Penggergajian, venir dan panel kayu',['16101','16102','16105','16211','16212','16213'],[
    'Ukur dan kelompokkan kayu gelondongan berdasarkan jenis serta ukuran saat diterima.',
    'Gergaji atau kupas, keringkan dan susun bahan untuk kayu gergajian, venir atau panel.',
    'Sortir hasil per dimensi dan mutu, kemudian timbang atau ukur kembali sebelum dikirim.'
  ],[
    ['volume','Selisih volume kayu belum terjelaskan oleh pengeringan dan sisa potong','Bandingkan kayu masuk ke mesin dengan keluaran tiap produk, perubahan volume setelah pengeringan dan saldo bahan dalam proses.',['Tally kayu bulat dan pemakaian per giliran','Laporan volume produksi dan sisa potong kayu']],
    ['potongan','Potongan kayu keluar tanpa dicatat sebagai barang samping','Cocokkan catatan potongan dan serbuk kayu yang keluar dengan bukti penerima serta pembayaran, jika ada.',['Register keluar potongan dan serbuk kayu','Bukti serah terima dan tagihan produk samping']]
  ]],
  ['K-PULP-KERTAS','pulp-kertas','Pulp dan kertas dalam satu rantai produksi',['17011','17012','17013','17014','17019'],[
    'Terima serat atau kayu, lalu catat berat, mutu dan pemakaian bahan untuk tiap lini.',
    'Bentuk bubur kertas, pindahkan ke mesin kertas atau simpan sebagai produk antara.',
    'Konversi gulungan ke ukuran jual, timbang dan catat penjualan menurut spesifikasi pelanggan.'
  ],[
    ['transfer','Pulp internal terlihat sebagai penjualan atau tercatat dua kali','Pisahkan transfer di dalam pabrik dari kiriman kepada pelanggan. Cocokkan sumber dan tujuan tiap perpindahan dengan buku produksi serta pembukuan.',['Register perpindahan pulp antarlini','Buku besar penjualan pulp per pelanggan']],
    ['memo','Potongan harga akhir tidak terkait dengan mutu kertas yang dikirim','Bandingkan kelas dan berat gulungan dengan keluhan pelanggan serta memo kredit. Rekonsiliasi tagihan bersih menurut pesanan.',['Hasil uji mutu dan daftar muat gulungan','Memo kredit per tagihan pembeli']]
  ]],
  ['K-FURNITUR-EKSPOR','furnitur-kayu-rotan','Furnitur dan kerajinan kayu atau rotan untuk ekspor',['16291','16293','31011','31012','31029'],[
    'Terima pesanan dan turunannya ke ukuran, jenis kayu atau rotan, dan kebutuhan komponen.',
    'Potong dan rakit komponen, kerjakan pelapisan sendiri atau dengan bengkel mitra.',
    'Cocokkan barang jadi dengan daftar muat, kirim furnitur dan selesaikan tagihan pelanggan.'
  ],[
    ['muatan','Unit furnitur pada daftar muat belum seluruhnya ditemukan di tagihan','Pasangkan nomor kemasan dan unit per model dengan tagihan, penggantian garansi serta dokumen penjualan setelah tanggal muat.',['Daftar kemasan dan muat furnitur','Tagihan dan koreksi tagihan per pesanan']],
    ['pekerjaan-luar','Biaya pengerjaan luar tidak didukung perpindahan komponen','Lacak jumlah rangka atau komponen yang diserahkan, diterima kembali dan diterima mutunya terhadap jumlah pekerjaan yang ditagih.',['Bukti keluar-masuk komponen mitra','Tagihan mitra pelapis dan perakitan']]
  ]],
  ['K-PETROKIMIA','petrokimia','Bahan kimia dasar dan polimer antara',['20111','20116','20131','20132'],[
    'Terima bahan baku ke tangki atau gudang dan verifikasi massa serta spesifikasi per kiriman.',
    'Catat pemakaian bahan dan keluaran menurut kampanye produksi, termasuk produk samping sejenis.',
    'Pindahkan keluaran ke tangki barang jadi, kirim curah dan tagih sesuai bobot serta mutu.'
  ],[
    ['tangki','Mutasi tangki tidak menjelaskan beda antara keluaran dan pengiriman','Untuk satu produk, samakan basis ukur lalu cocokkan saldo tangki, penerimaan hasil proses serta berat keluar per pengiriman.',['Laporan ukur tangki per jenis produk','Ringkasan jumlah keluaran proses dan muatan curah']],
    ['produk-samping','Produk samping dipindahkan dengan nilai tanpa dasar yang dapat ditelusuri','Cocokkan perpindahan produk samping ke unit proses atau pelanggan dengan bukti timbang, penerima, dan pencatatan pendapatan atau biaya.',['Register transfer produk samping','Rincian transaksi produk samping per penerima']]
  ]],
  ['K-PUPUK','pupuk','Pupuk dan bahan penyubur tanaman',['20121','20122','20123','20124','20125'],[
    'Terima bahan baku menurut kadar dan berat yang telah diperiksa.',
    'Racik menurut resep produk, catat keluaran per lot lalu kemas sesuai berat jual.',
    'Distribusikan kepada pelanggan. Catat harga jual, retur, dan tagihan program secara terpisah bila ada.'
  ],[
    ['lot','Kuantitas per lot tidak sejalan dengan jumlah kemasan yang keluar','Rekonsiliasi berat produk curah, kemasan terisi, hasil gagal mutu dan pengeluaran per jenis produk.',['Catatan produksi pupuk per lot','Register kemasan, stok gudang dan pengiriman']],
    ['tagihan-program','Tagihan program tercampur dengan pembayaran dari pembeli','Telusuri pengiriman terpilih ke rekap verifikasi, tagihan pelanggan, dan catatan tagihan pihak penyelenggara. Tandai pelunasan parsial.',['Rekap pengiriman dan verifikasi program','Daftar piutang dan penerimaan menurut pembayar']]
  ]],
  ['K-GASIND','gas-industri','Pengisian dan penyaluran gas industri',['20112'],[
    'Catat gas yang dihasilkan atau diterima, dibedakan menurut jenis dan standar satuan jual.',
    'Isi gas ke tabung atau tangki. Catat uji pengisian, tabung yang ditolak dan persediaan wadah.',
    'Serahkan gas kepada pelanggan, lalu catat penggunaan tabung, pengembalian serta penagihan.'
  ],[
    ['isi','Volume tagihan tidak dapat dikaitkan dengan gas yang diserahkan','Samakan satuan dagang untuk transaksi curah dan tabung. Pasangkan pengisian terverifikasi dan serah terima terhadap tagihan.',['Laporan pengisian tabung dan muatan curah','Bukti serah terima dan faktur gas per jenis']],
    ['pinjaman','Jasa penggunaan tabung dan jaminan tabung bercampur','Cocokkan nomor tabung keluar dan kembali serta kontrak pelanggan dengan akun sewa, jaminan atau kehilangan.',['Daftar tabung per pelanggan dan statusnya','Perjanjian serta mutasi tagihan dan jaminan tabung']]
  ]],
  ['K-KOSMETIK','kosmetik-perawatan','Kosmetik, wewangian dan produk pembersih',['20231','20232','20233','20235'],[
    'Terima pesanan produk sendiri atau pesanan kontrak, lalu pisahkan persediaan bahan menurut pemilik.',
    'Buat batch, isi kemasan dan verifikasi kode lot serta unit yang lolos pemeriksaan.',
    'Kirim ke pemilik merek atau pelanggan. Lacak barang promosi, retur dan biaya produksi kontrak.'
  ],[
    ['unit','Produk kontrak terisi lebih banyak dari yang diserahterimakan','Cocokkan unit lolos pemeriksaan, unit yang tertahan, barang contoh dan unit yang diserahkan per lot. Telusuri beda kuantitas ke penagihan.',['Laporan pengisian dan pelepasan lot produk','Berita acara serah terima dan faktur per lot']],
    ['promosi','Barang promosi dan retur mengurangi penjualan tanpa jejak barang','Lacak unit pada memo kredit atau program promosi terhadap persediaan yang benar-benar kembali atau keluar.',['Bukti serah terima promosi dan penerimaan retur','Memo kredit serta mutasi persediaan produk jadi']]
  ]],
  ['K-FARMASI','manufaktur-farmasi','Produksi obat dan bahan obat',['21011','21012','21021','21022'],[
    'Terima bahan baku dan catat status hasil pemeriksaan sebelum dialokasikan ke batch.',
    'Olah bahan sesuai perintah produksi. Pisahkan jumlah lolos pemeriksaan, karantina dan produk yang ditolak.',
    'Lepas lot yang disetujui, distribusikan dan lacak pengembalian berdasarkan nomor batch.'
  ],[
    ['kekuatan','Keluaran batch berbeda dari pemakaian bahan yang terdokumentasi','Cocokkan pemakaian bahan utama dan kekuatan sediaan menurut batch dengan jumlah kemasan jadi, pengujian, produk ditolak dan sisa.',['Perintah dan laporan produksi batch','Daftar pelepasan dan penolakan batch']],
    ['kedaluwarsa','Potongan atas retur tidak didukung lot yang kembali','Buktikan nomor batch, jumlah dan tanggal retur dengan penerimaan gudang atau berita acara tindak lanjut. Bandingkan nilai memo koreksi.',['Register retur dan tindak lanjut batch','Memo kredit distributor per barang']]
  ]],
  ['K-PLASTIK-KEMASAN','kemasan-plastik','Kemasan plastik dan penggunaan bahan pulihan',['22202','22204'],[
    'Terima resin dan bahan pulihan. Bedakan asal bahan, berat dan persediaan siap pakai.',
    'Bentuk lembaran atau kemasan sesuai pesanan. Catat barang jadi dan potongan yang digiling ulang.',
    'Pisahkan barang jual dan sisa keluar. Kirim produk sesuai ukuran dan kuantitas tagihan.'
  ],[
    ['giling-ulang','Potongan giling ulang tercatat dua kali sebagai pemakaian bahan','Telusuri neraca berat setiap lini. Cocokkan resin baru, sisa yang kembali ke proses, produk jadi dan sisa yang keluar.',['Rekap bahan dan hasil produksi per lini','Register penggilingan ulang dan sisa keluar']],
    ['jumlah','Kuantitas kemasan yang dikirim tidak sama dengan yang ditagih','Bandingkan satuan yang disepakati dengan berat atau unit per muatan. Periksa toleransi ukuran, produk cacat dan kiriman pengganti.',['Daftar kemas dan surat jalan per pesanan','Faktur serta koreksi jumlah pesanan']]
  ]],
  ['K-KARET-REMAH','olahan-karet','Karet remah, lembaran dan olahan karet antara',['22121','22122','22123','22129'],[
    'Timbang bahan olah karet basah dan ukur kadar karet kering per penerimaan.',
    'Sortir dan olah menjadi lembaran atau karet remah. Catat berat dan kelas mutu keluaran.',
    'Susun bal per lot, cocokkan berat muat dan selesaikan tagihan sesuai hasil pemeriksaan mutu.'
  ],[
    ['kering','Berat karet kering hasil olah tidak sejalan dengan mutu bahan masuk','Bandingkan berat kering yang dihitung dari tiap penerimaan dengan berat bal, persediaan dalam proses dan penyusutan yang dicatat.',['Bukti timbang dan hasil ukur kadar karet kering','Daftar berat bal dan laporan proses']],
    ['mutu','Potongan harga karena mutu tidak konsisten dengan bukti pemeriksaan','Pasangkan kelas mutu per lot pada pengiriman dengan laporan pengujian dan nilai yang disetujui pelanggan.',['Sertifikat analisis mutu per lot bal','Faktur serta nota penyesuaian mutu']]
  ]],
  ['K-KACA-KERAMIK','kaca-keramik','Produksi kaca, keramik dan perlengkapan sanitair',['231','23929','23934','23935'],[
    'Timbang campuran bahan sesuai jenis produk lalu siapkan lini pembentukan.',
    'Bentuk, panaskan atau bakar produk dan catat hasil penggolongan mutu setelah pendinginan.',
    'Kemas menurut ukuran dan mutu. Catat pesanan, barang pecah, retur dan penggantian.'
  ],[
    ['grade','Produk turun kelas atau pecah tanpa perlakuan persediaan yang jelas','Cocokkan hasil sortir per batch dengan barang jual, penjualan kelas rendah, perbaikan atau pemusnahan.',['Catatan sortir dan hasil lini pembakaran','Kartu stok barang jadi menurut kelas mutu']],
    ['muatan','Satuan luas, berat atau buah berbeda antara produksi dan tagihan','Pilih beberapa kode barang. Cocokkan konversi satuan pesanan dengan isi kemasan, jumlah muat dan tagihan bersih.',['Daftar konversi dan isi kemasan per kode barang','Surat jalan dan faktur produk kaca atau keramik']]
  ]],
  ['K-GALIANC','galian-batuan','Penggalian pasir, batu dan tanah urug',['08101','08102','08103','08104','08105'],[
    'Catat material yang diambil dari lokasi dan dipindahkan ke tempat sortir atau penimbunan.',
    'Pilah material, catat perubahan stok dan timbang atau ukur setiap kendaraan yang keluar.',
    'Tagih pembeli berdasarkan berat atau volume yang disepakati. Pisahkan biaya angkut bila dicatat terpisah.'
  ],[
    ['ritase','Sebagian kendaraan keluar tidak muncul dalam rekap penjualan','Pasangkan nomor kendaraan, waktu keluar dan berat bersih dengan rekap penyerahan. Periksa pemindahan ke timbunan sendiri dan perjalanan batal.',['Register kendaraan dan tiket timbang lokasi galian','Daftar penyerahan material per pelanggan']],
    ['satuan','Konversi dari volume ke berat berbeda antar dokumen untuk muatan yang sama','Pilih satu jenis material dan telusuri konversi yang digunakan pada pengukuran kendaraan, kontrak dan tagihan. Pertimbangkan perbedaan kadar air.',['Catatan ukur muatan dan kualitas material','Kontrak penjualan dengan satuan dan tagihannya']]
  ]],
  ['K-SCRAP','logam-bekas','Pemulihan dan jual beli logam bekas',['38301','46796'],[
    'Beli atau terima material dari pemasok. Timbang dan catat kelas logam serta potongan berat.',
    'Sortir dan padatkan material, lalu pindahkan ke timbunan berdasarkan jenis dan mutu.',
    'Kirim ke pembeli atau pabrik peleburan. Selesaikan pembayaran setelah hasil timbang dan mutu disepakati.'
  ],[
    ['potongan','Potongan berat di penerimaan berbeda dari berat bersih yang dibayar','Bandingkan timbang awal dan timbang bongkar per nomor kiriman. Telusuri selisih ke potongan kadar kotoran atau catatan perubahan mutu.',['Tiket timbang pembelian logam bekas','Rincian pelunasan material per pemasok']],
    ['kelas','Material berpindah kelas tanpa dokumen perubahan persediaan','Rekonsiliasi mutasi kelas saat sortir dengan timbunan, kuantitas yang dikirim dan kelas yang digunakan pada faktur.',['Kartu stok timbunan menurut kelas logam','Hasil penerimaan pembeli dan faktur per muatan']]
  ]],
  ['K-FABRIKASI-BAJA','fabrikasi-baja','Baja fabrikasi, tangki dan struktur proyek',['25111','25112','25113','25119','25120','25130'],[
    'Terima gambar kerja dan daftar material. Catat apakah kontrak mencakup fabrikasi saja atau juga pemasangan.',
    'Potong dan rakit sesuai nomor komponen, lalu catat hasil pemeriksaan ukuran dan pekerjaan ulang.',
    'Kirim komponen atau pasang di lokasi. Tagih sesuai penerimaan atau kemajuan yang disetujui.'
  ],[
    ['baja','Pemakaian baja tidak sejalan dengan berat struktur dan sisa potong','Bandingkan berat bahan dikeluarkan dengan daftar komponen jadi, sisa proyek dan material yang kembali ke gudang.',['Kartu pemakaian pelat dan profil baja per proyek','Daftar komponen jadi dan retur material']],
    ['revisi','Pekerjaan tambahan terpasang belum terhubung ke tagihan','Cocokkan revisi gambar dan daftar pekerjaan tambahan dengan penerimaan pelanggan serta pengajuan pembayaran proyek.',['Daftar perubahan pekerjaan dan gambar kerja','Berita acara kemajuan dan daftar tagihan proyek']]
  ]],
  ['K-ELEKTRONIK-TKDN','perakitan-elektronik','Perakitan komputer, ponsel dan perangkat tampilan',['26210','26220','26310','26320','26410'],[
    'Terima komponen lokal dan impor dengan identitas pemasok, lot atau nomor seri.',
    'Rakit perangkat menurut versi produk. Catat unit lolos uji, unit dikerjakan ulang dan komponen pengganti.',
    'Kirim unit ke distributor dan pertahankan jejak nomor seri untuk garansi serta pengembalian.'
  ],[
    ['seri','Perangkat hasil produksi keluar tanpa pasangan pada penjualan atau garansi','Cocokkan nomor seri unit jadi dengan surat jalan, tagihan dan daftar unit pengganti. Periksa unit contoh serta pemindahan antargudang.',['Daftar nomor seri perangkat hasil perakitan','Rekap penjualan dan penggantian garansi per seri']],
    ['asal','Klasifikasi asal komponen di rekap produk berbeda dari bukti pemasok','Ambil satu versi perangkat. Telusuri komponen yang benar-benar dipakai per batch ke faktur pemasok dan dokumen masuk.',['Daftar material aktual menurut versi dan batch','Faktur serta dokumen penerimaan komponen']]
  ]],
  ['K-BATERAI-EV','baterai-kendaraan','Sel dan paket baterai kendaraan listrik',['27202','27203'],[
    'Catat bahan aktif, sel atau modul yang diterima sesuai tingkat pengerjaan di pabrik.',
    'Bentuk atau rakit produk, uji kapasitas dan pisahkan unit afkir, pengerjaan ulang serta sisa.',
    'Kirim unit yang lolos uji dan lacak nomor unit untuk klaim garansi atau retur.'
  ],[
    ['kapasitas','Sel terpakai tidak dapat ditelusuri ke paket yang lolos uji atau afkir','Rekonsiliasi jumlah sel keluar dengan daftar isi modul, unit pengganti, kegagalan uji dan pengembalian ke gudang per batch.',['Catatan pemakaian sel per batch','Laporan perakitan dan uji kapasitas paket']],
    ['garansi','Kredit atas klaim garansi tidak terkait unit yang dikembalikan','Telusuri nomor unit sejak penjualan hingga klaim, penerimaan kembali, penggantian atau perbaikan. Bandingkan nilai koreksi dengan garansi yang disepakati.',['Register klaim garansi dan nomor unit baterai','Tagihan awal dan memo kredit baterai']]
  ]],
  ['K-INSTALASI-MESIN','instalasi-mesin','Integrasi, pemasangan dan pembongkaran mesin',['33201','33202'],[
    'Survei lokasi lalu tetapkan ruang lingkup antarmuka mesin, jadwal dan tanggung jawab penyedia.',
    'Pasang atau bongkar mesin. Catat komponen, jam kerja, perubahan dan hasil pengujian.',
    'Serahkan sistem yang siap dipakai atau lokasi hasil pembongkaran, lalu tagih sesuai tahap kontrak.'
  ],[
    ['tahap','Tagihan tahap uji coba belum didukung penerimaan mesin','Cocokkan tahap kontrak dengan hasil uji, catatan masalah yang masih terbuka dan persetujuan pelanggan sebelum membandingkan nilai yang ditagih.',['Protokol uji penerimaan mesin','Tagihan dan berita acara penerimaan per tahap']],
    ['bongkar','Komponen hasil bongkar berpindah tanpa pencatatan pemilik','Bandingkan daftar komponen yang dilepas dengan pengembalian ke pemilik, penjualan atau pemindahan ke gudang.',['Daftar komponen mesin hasil pembongkaran','Bukti serah terima atau penjualan komponen bongkar']]
  ]],
  ['K-GALANGAN','galangan-kapal','Pembangunan kapal dan pekerjaan dok',['30111','30112','30113','30120','33151'],[
    'Terima kontrak pembangunan atau daftar perbaikan, lalu jadwalkan kapasitas galangan dan slot dok.',
    'Kerjakan struktur, mesin atau perawatan sesuai perintah kerja. Catat pemakaian bahan dan jam slot.',
    'Lakukan uji terima dan masukkan pekerjaan tambahan atau penyewaan fasilitas ke tagihan yang sesuai.'
  ],[
    ['slot','Pekerjaan dok dan tambahan layanan tidak seluruhnya tercermin dalam tagihan','Cocokkan hari kapal masuk dan keluar, penggunaan fasilitas, serta pekerjaan tambahan dengan tagihan per kapal.',['Jurnal okupansi dok dan perintah kerja kapal','Rekap tagihan proyek dan pemakaian fasilitas']],
    ['bahan','Pelat atau suku cadang dibebankan ke kapal yang berbeda','Telusuri pengeluaran material, pengembalian sisa dan pembelian langsung ke nomor proyek kapal serta berita acara pekerjaan.',['Bukti pengeluaran dan retur material galangan','Buku biaya proyek per kapal']]
  ]],
  ['K-ALKES','alat-kesehatan','Pembuatan dan penyaluran alat kesehatan',['26601','26602','32501','32502','32503','32509'],[
    'Terima komponen atau perangkat jadi dan catat lot atau nomor seri serta status pemeriksaan.',
    'Rakit, uji atau siapkan pesanan. Pisahkan perangkat yang memerlukan instalasi dan pelatihan pengguna.',
    'Serahkan peralatan kepada fasilitas kesehatan, lakukan pemasangan bila disepakati dan tagih sesuai penerimaan.'
  ],[
    ['pasang','Peralatan telah dikirim tetapi pelunasan tidak mengikuti tahap pemasangan','Cocokkan nomor seri, jumlah alat dan tanggal uji fungsi menurut kontrak. Rekonsiliasi perbedaan nilai peralatan, instalasi dan pelatihan.',['Surat pesanan dan rincian layanan peralatan','Berita acara pemasangan dan buku tagihan per kontrak']],
    ['konsinyasi','Alat titipan tercatat terjual sebelum fasilitas memakai atau menerima barang','Telusuri stok di lokasi pelanggan dan bukti pemakaian per lot ke faktur serta penyesuaian persediaan.',['Daftar alat konsinyasi per fasilitas','Konfirmasi pemakaian dan faktur alat titipan']]
  ]],
  ['K-JASAKONSTRUKSI','layanan-konstruksi','Pelaksanaan, konsultansi dan kontrak terintegrasi',['41','42','43'],[
    'Baca lingkup kontrak untuk membedakan keluaran jasa konsultansi, konstruksi fisik atau pekerjaan terintegrasi.',
    'Kerjakan sesuai paket atau tahap dan catat volume nyata, perubahan pekerjaan dan hasil telaah.',
    'Ajukan pembayaran setelah persetujuan. Pisahkan uang muka, pengurangan dan retensi menurut kontrak.'
  ],[
    ['lingkup','Tagihan menggabungkan pekerjaan yang memiliki dasar kontrak berbeda','Telusuri nilai dan uraian setiap tagihan ke kontrak dan perubahan yang disetujui. Catat dasar pembayaran tiap komponen tanpa menyimpulkan perlakuan pajaknya.',['Kontrak dan adendum per paket konstruksi','Rincian tagihan menurut komponen pekerjaan']],
    ['retensi','Pencairan retensi atau potongan uang muka tercatat sebagai termin baru','Rekonsiliasi sertifikat pembayaran dengan piutang retensi, pengurangan uang muka dan arus kas per kontrak.',['Sertifikat pembayaran yang disetujui','Kartu piutang termin, uang muka dan retensi']]
  ]],
  ['K-KSO-KONSTRUKSI','kerja-sama-proyek','Proyek konstruksi dalam kerja sama operasi',[],[
    'Baca perjanjian bersama untuk mengenali peran anggota, kontribusi, rekening dan alur penagihan kepada pemilik proyek.',
    'Catat pekerjaan, belanja dan penggantian biaya menurut pihak yang mengerjakan atau menalangi.',
    'Tagih pemilik proyek dan rekonsiliasi distribusi penerimaan, penggantian biaya dan hasil antaranggota.'
  ],[
    ['tagihan-ganda','Termin proyek muncul pada pembukuan kerja sama dan anggota untuk penyerahan yang sama','Pasangkan nomor sertifikat pembayaran dan pelanggan ke tagihan serta pencatatan masing-masing pihak. Tandai transaksi internal yang mengacu termin yang sama.',['Daftar sertifikat pembayaran dan penerbit tagihan','Rekap pendapatan proyek kerja sama dan anggota']],
    ['talangan','Pembayaran kepada anggota tidak dapat dibedakan antara kontribusi, penggantian dan imbalan','Cocokkan biaya yang dibayar anggota dengan hak penggantian dan mutasi antaranggota. Uji selisih terhadap kesepakatan pembagian.',['Perjanjian kontribusi dan pembagian proyek','Rincian talangan, penggantian dan mutasi antaranggota']]
  ]],
  ['K-MEP-KAWASAN','utilitas-mep','Instalasi mekanikal, elektrikal dan utilitas',['42204','42209','43211','43213','43221','43222'],[
    'Tetapkan spesifikasi kelistrikan, perpipaan atau sistem mekanis dan tahap penerimaan.',
    'Pesan perangkat, pasang per segmen dan catat hasil pengujian serta perubahan dari desain.',
    'Serahkan sistem yang sudah diuji dan cocokkan jumlah titik instalasi dengan pengajuan pembayaran.'
  ],[
    ['kuantitas','Jumlah titik instalasi yang ditagih berbeda dari hasil yang diterima','Bandingkan daftar kuantitas dan perubahan lapangan dengan gambar akhir, hasil uji dan tagihan per segmen.',['Daftar volume kontrak dan gambar akhir instalasi','Hasil uji terima dan tagihan per segmen']],
    ['perangkat','Perangkat yang dibeli untuk proyek tidak ditemukan di lokasi atau retur gudang','Pasangkan nomor seri atau tipe perangkat dengan dokumen penerimaan, serah terima pekerjaan, retur dan sisa bahan.',['Register perangkat serta pengeluaran gudang proyek','Daftar perangkat terpasang dan sisa material']]
  ]],
  ['K-MARINE-PENGERUKAN','pengerukan-pelabuhan','Pengerukan, bangunan pelabuhan dan pelindung pantai',['42911','42912','42913','42915','42919'],[
    'Ukur kondisi awal lokasi dan sepakati metode pengukuran volume serta lokasi penggunaan hasil pengerukan.',
    'Mobilisasi kapal atau peralatan. Catat pekerjaan dan kemajuan berdasarkan survei lapangan.',
    'Serahkan hasil ukur yang disetujui, lalu tagih volume atau tahapan pekerjaan sesuai kontrak.'
  ],[
    ['survei','Volume yang dimintakan pembayaran berbeda dari pengukuran bersama','Cocokkan penampang survei awal dan akhir dengan berita acara volume. Telaah batas pekerjaan, pekerjaan ulang dan perubahan ruang lingkup.',['Hasil ukur lapangan awal dan akhir','Berita acara pengukuran bersama dan tagihan']],
    ['mobilisasi','Tagihan mobilisasi atau siaga kapal tidak sesuai periode pemakaian','Pasangkan tanggal mobilisasi, operasi, siaga dan demobilisasi dengan syarat kontrak dan rincian penagihan.',['Jurnal operasi dan siaga kapal kerja','Kontrak serta rincian biaya mobilisasi dan siaga']]
  ]],
  ['K-SEWAALAT-OPERATOR','operator-perancah','Alat konstruksi beroperator dan perancah',['43902','43905'],[
    'Tetapkan alat atau perancah, lokasi, tarif berdasarkan waktu atau hasil, serta tanggung jawab atas operator.',
    'Kirim peralatan dan catat waktu operasi, siaga, perpindahan atau pemakaian perancah.',
    'Tarik kembali peralatan dan tagih unit waktu atau volume yang disetujui pelanggan.'
  ],[
    ['waktu','Jam pemakaian dan jam siaga ditagih dengan penggolongan yang berbeda','Bandingkan pembacaan meter atau jurnal harian yang diterima pengguna dengan rincian waktu operasi, siaga dan tarif kontrak.',['Jurnal operator dan meter jam alat','Rincian tagihan sewa per alat dan pelanggan']],
    ['perancah','Komponen perancah belum kembali tetapi sudah dikeluarkan dari daftar sewa','Cocokkan jumlah yang dikirim, terpasang dan dikembalikan dengan masa sewa dan biaya penggantian.',['Register keluar dan kembali komponen perancah','Sertifikat pemasangan serta tagihan perancah']]
  ]],
  ['K-PEMBORONG-OP','pemborong-pribadi','Pekerjaan bangunan oleh pemborong orang pribadi',[],[
    'Terima pesanan pekerjaan dan pisahkan lingkup jasa saja dari pesanan yang termasuk material.',
    'Beli bahan atau terima bahan pemberi kerja, atur upah, lalu catat pekerjaan nyata dan tambahan.',
    'Serahkan bagian yang selesai, terima pembayaran bertahap dan dokumentasikan biaya yang ditanggung pemberi kerja.'
  ],[
    ['bayar','Penerimaan bertahap proyek pribadi tersebar dan belum direkap','Cocokkan pekerjaan yang disetujui dengan bukti transfer dan kuitansi tunai. Telusuri pembayaran yang tertunda dan uang muka.',['Buku pesanan, kemajuan dan tambah-kurang pekerjaan','Kuitansi serta rekap transfer per pemberi kerja']],
    ['bahan','Pembelian material sendiri dan material pemberi kerja tercampur dalam rekap','Pasangkan pesanan bahan dengan pembeli pada nota, alamat kirim dan pihak yang membayar. Bandingkan dengan rincian tagihan borongan.',['Nota material dan bukti pengiriman ke lokasi','Rincian borongan dan penanggung biaya bahan']]
  ]],
  ['K-PBF','distribusi-farmasi','Grosir farmasi dan pemindahan stok antarcabang',['46441','46442'],[
    'Terima produk berdasarkan nomor batch, tanggal kedaluwarsa dan kondisi penerimaan.',
    'Alokasikan persediaan pusat dan cabang. Catat syarat penyimpanan serta perpindahan barang.',
    'Kirim sesuai pesanan pelanggan, lalu lacak retur, koreksi harga dan barang yang ditarik.'
  ],[
    ['cabang','Pemindahan stok antarcabang tercatat sebagai penjualan eksternal atau hilang dari saldo','Cocokkan register keluar pusat dengan penerimaan cabang dan penjualan akhir menurut batch. Pisahkan perpindahan internal dan transaksi pelanggan.',['Daftar transfer dan terima stok antarcabang','Kartu stok dan penjualan per cabang dan batch']],
    ['retur','Retur dari sarana kesehatan belum terhubung dengan batch dan nota kredit','Lacak produk kembali ke penjualan asal, tanggal diterima serta tindak lanjut bagi barang rusak atau kedaluwarsa.',['Berita acara dan register pengembalian pelanggan','Nota kredit dan faktur menurut batch']]
  ]],
  ['K-BBM-NIAGA','grosir-bahan-bakar','Niaga besar bahan bakar dan produk terkait',['46710'],[
    'Jadwalkan pasokan dan catat volume atau berat yang diterima di tangki, terminal atau gudang.',
    'Alokasikan muatan menurut jenis bahan bakar dan pelanggan. Catat perpindahan serta pengukuran sebelum kirim.',
    'Serahkan muatan dan rekonsiliasi jumlah terima, kontrak harga dan penyesuaian tagihan.'
  ],[
    ['muatan','Volume beli, pindah dan serah tidak menghasilkan saldo per produk','Samakan satuan pengukuran. Hitung stok awal ditambah penerimaan dan kurangi penyerahan, perpindahan dan penyesuaian yang terdokumentasi.',['Mutasi tangki atau gudang per produk','Bukti ukur penerimaan dan penyerahan pelanggan']],
    ['harga','Penyesuaian harga atau ongkos angkut tidak mengikuti ketentuan pesanan','Bandingkan nilai tagihan per muatan dengan penawaran, indeks harga yang disepakati, ongkos angkut dan bukti koreksi.',['Kontrak harga dan rekap pengiriman bahan bakar','Faktur, nota penyesuaian dan bukti ongkos angkut']]
  ]],
  ['K-HASILBUMI','niaga-komoditas','Pengumpulan dan perdagangan hasil bumi',['46201','46202','46204','46207','46209','46314','46315'],[
    'Beli dari produsen atau pengepul dan timbang menurut kadar air serta mutu saat diterima.',
    'Sortir, keringkan atau gabungkan lot. Catat asal dan perubahan berat sebelum dijual.',
    'Kirim ke pengolah atau pembeli lain dan selesaikan pembayaran berdasarkan mutu yang diterima.'
  ],[
    ['lot','Susut hasil bumi tidak dapat ditelusuri ke kondisi lot dan proses','Cocokkan bobot beli, hasil sortir atau pengeringan dan bobot jual per lot, dengan kadar air serta stok yang masih disimpan.',['Tiket timbang dan hasil pemeriksaan mutu saat beli','Kartu mutasi lot dan catatan timbang keluar']],
    ['pelunasan','Nilai kiriman dan potongan pembeli tidak tercermin pada penyelesaian tagihan','Pasangkan jumlah serta mutu yang disetujui pembeli dengan harga awal, potongan dan mutasi piutang.',['Bukti terima dan analisis mutu dari pembeli','Faktur serta rincian pelunasan komoditas']]
  ]],
  ['K-BAPOK','grosir-bahan-pokok','Grosir bahan pangan pokok',['46311','46312','46313','46319','46321','46322','46323'],[
    'Terima bahan pangan dan catat harga, satuan serta kondisi, termasuk suhu untuk produk dingin.',
    'Simpan atau kelompokkan bahan menurut kebutuhan pelanggan. Catat kerusakan dan perubahan kemasan.',
    'Kirim pesanan, lalu cocokkan barang terima pelanggan, retur dan nilai yang ditagih menurut jenis.'
  ],[
    ['konversi','Jumlah karton, kilogram dan unit jual tidak dapat direkonsiliasi','Samakan satuan jual untuk beberapa kode barang. Cocokkan penerimaan, pengemasan ulang, pengeluaran dan persediaan akhir.',['Daftar satuan kemasan dan konversi barang','Kartu stok dan rekap penjualan per kode pangan']],
    ['rusak','Pengurangan nilai atas barang rusak tidak didukung bukti fisik','Telusuri barang rusak atau ditolak ke catatan suhu bila relevan, bukti retur, dan nota pengurangan tagihan.',['Register kerusakan atau penolakan kiriman','Nota kredit serta bukti retur atau tindak lanjut']]
  ]],
  ['K-KOMISIONER','perantara-dagang','Perantara perdagangan berbasis komisi',['46100'],[
    'Terima mandat dari pemilik barang. Catat siapa yang memiliki barang, menetapkan harga dan menagih pembeli.',
    'Cari pembeli dan dukung transaksi. Pisahkan dana titipan dari imbalan sendiri bila pembayaran melalui perantara.',
    'Setorkan bagian pemilik barang dan tagih komisi atau imbalan sesuai transaksi yang diterima.'
  ],[
    ['mandat','Penerimaan titipan tercampur dengan pendapatan komisi','Pasangkan pembayaran pembeli dengan barang yang dijual, setoran kepada pemilik, dan imbalan yang menjadi hak perantara.',['Perjanjian mandat dan dasar imbalan','Rekap penerimaan pembeli, setoran dan tagihan komisi']],
    ['hak','Komisi yang ditagih berbeda dari transaksi yang memenuhi kriteria imbalan','Pilih beberapa transaksi yang selesai, batal atau diretur. Cocokkan dasar komisi dan saat imbalan menjadi hak dengan catatan penjualan.',['Daftar transaksi, pembatalan dan retur per pemilik','Rincian perhitungan tagihan komisi']]
  ]],
  ['K-APOTEK','eceran-farmasi','Apotek, toko obat dan perlengkapan kesehatan',['47721','47722','47723','47725','47726','47727'],[
    'Terima obat dan alat kesehatan, periksa batch dan masa simpan lalu catat di persediaan.',
    'Siapkan obat resep atau barang umum. Catat penyerahan dan cara bayar, termasuk klaim pihak penjamin.',
    'Cocokkan kasir, klaim dan pembayaran penjamin. Lacak barang yang ditarik, retur atau kedaluwarsa.'
  ],[
    ['klaim','Penyerahan resep tercatat tetapi pengajuan dan pencairan klaim tidak berpasangan','Telusuri resep terpilih ke penyerahan obat, daftar pengajuan, penolakan atau pembayaran. Bandingkan nilai klaim terhadap penjualan yang diakui.',['Register penyerahan resep dan pengajuan klaim','Rincian pencairan serta penolakan penjamin']],
    ['stok','Persediaan obat berkurang tanpa penjualan, retur atau catatan kedaluwarsa','Bandingkan mutasi batch dengan penjualan kasir, obat kembali ke pemasok dan hasil pemeriksaan fisik.',['Kartu persediaan menurut batch','Rekap penjualan kasir serta retur dan kedaluwarsa']]
  ]],
  ['K-SWALAYAN','ritel-swalayan','Ritel swalayan dan pengelolaan gerai',['47111','47191'],[
    'Terima barang melalui gudang pusat atau langsung di gerai, lalu catat harga dan ketersediaan.',
    'Jual melalui kasir atau kanal daring. Catat promosi, voucher, retur, dan perpindahan antar gerai.',
    'Tutup kasir dan cocokkan penyetoran, pencairan nontunai, stok serta tagihan atas kerja sama gerai.'
  ],[
    ['kasir','Penjualan per gerai tidak cocok dengan penutupan kasir dan pencairan pembayaran','Rekonsiliasi transaksi per kanal dengan kas, mutasi rekening dan laporan penyedia pembayaran. Pisahkan pengembalian atau saldo belum cair.',['Rekap penutupan kasir menurut gerai dan kanal','Laporan pencairan serta mutasi kas gerai']],
    ['promosi','Potongan promosi di kasir belum terkait dengan kompensasi yang disepakati pemasok','Pasangkan periode dan kode barang promosi dengan potongan aktual, klaim kompensasi dan kredit pemasok.',['Perjanjian dan log pelaksanaan promosi','Rincian klaim serta nota kredit pemasok']]
  ]],
  ['K-TOKOBANGUNAN','eceran-material','Toko material, cat dan perkakas',['47521','47522','47523','47524','47525','47526'],[
    'Terima barang toko, termasuk barang curah dan barang dengan satuan panjang atau kemasan.',
    'Siapkan pembelian langsung atau pesanan proyek. Catat pengiriman bertahap dan barang pengganti.',
    'Tagih pesanan, cocokkan bukti terima di lokasi dan selesaikan retur maupun pembayaran.'
  ],[
    ['kredit-proyek','Pesanan proyek diterima bertahap tetapi tagihan tidak mencakup seluruh kiriman','Rekonsiliasi nomor pesanan dengan surat jalan per lokasi, faktur, penggantian, dan piutang yang masih terbuka.',['Pesanan pelanggan dan surat jalan bertanda terima','Daftar faktur serta piutang proyek per pesanan']],
    ['satuan','Penjualan barang pecahan atau potongan tidak sesuai dengan pengurangan barang satuan utuh','Uji konversi dus, meter atau kilogram pada beberapa barang dan cocokkan pengurangan stok, sisa potong serta transaksi kasir.',['Kartu persediaan dan aturan konversi satuan jual','Rekap penjualan dan pemotongan bahan per kode barang']]
  ]],
  ['K-PONSEL','ritel-perangkat','Ritel ponsel, komputer dan isi ulang',['47401','47404'],[
    'Terima perangkat dan catat nomor seri atau identitas unit. Pisahkan stok aksesori dari saldo produk digital.',
    'Layani transaksi tunai, nontunai atau pembiayaan, termasuk paket perangkat dan produk digital.',
    'Serahkan barang, rekonsiliasi pencairan dan komisi, serta lacak retur atau penggantian unit.'
  ],[
    ['seri','Nomor seri perangkat keluar tidak ditemukan pada faktur atau retur','Pasangkan unit yang diterima, dijual, dikembalikan dan masih di gudang. Cocokkan unit cicilan dengan pembayaran perusahaan pembiayaan.',['Register persediaan dan penjualan per nomor seri','Laporan pencairan pembiayaan per transaksi perangkat']],
    ['saldo','Nilai isi ulang tercatat bersama nilai jual perangkat','Rekonsiliasi saldo awal, pengisian saldo, transaksi sukses dan gagal. Pisahkan bagian komisi dari dana untuk produk digital.',['Mutasi saldo dan laporan transaksi isi ulang','Rekap penjualan menurut produk dan kanal']]
  ]],
  ['K-BBM-ECERAN','eceran-bahan-bakar','Eceran bahan bakar dan tabung LPG di luar SPBU',['47302','47771','47772'],[
    'Terima bahan bakar atau tabung. Catat volume, ukuran tabung dan bagian yang kembali kosong.',
    'Simpan dan salurkan ke pembeli, lalu catat penyerahan liter atau pertukaran tabung.',
    'Tutup penjualan harian, hitung isi yang tersisa dan rekonsiliasi setoran atau piutang.'
  ],[
    ['liter','Liter terjual tidak selaras dengan mutasi persediaan dan pencatatan eceran','Hitung perubahan stok per jenis dan cocokkan dengan liter per transaksi. Periksa pindah lokasi, koreksi ukur, dan kejadian susut yang terdokumentasi.',['Catatan pengukuran tangki atau wadah','Daftar penjualan liter dan rekap kas harian']],
    ['tabung','Tabung kosong atau jaminannya tercatat sebagai penjualan gas','Pasangkan tabung isi dan kosong yang bertukar dengan nilai gas, penjualan wadah atau jaminan per transaksi.',['Register pertukaran tabung menurut ukuran','Bukti penjualan serta penerimaan dan pengembalian jaminan']]
  ]],
  ['K-MOBKAS','ritel-kendaraan-bekas','Showroom kendaraan bekas dan titip jual',['47812','47832'],[
    'Terima kendaraan pembelian sendiri atau titipan, catat nomor rangka dan dokumen kepemilikan.',
    'Lakukan pemeriksaan, persiapan, promosi dan kesepakatan harga dengan pembeli.',
    'Serahkan kendaraan lalu rekonsiliasi pembayaran sendiri, pencairan pembiayaan dan setoran titip jual.'
  ],[
    ['pemilik','Kendaraan titipan tercampur dengan stok yang dimiliki showroom','Bandingkan kepemilikan tiap nomor rangka dengan pembukuan persediaan, penerimaan pembeli dan bagian yang disetorkan kepada penitip.',['Register kendaraan beserta status kepemilikan','Perjanjian titip jual dan daftar pelunasan penitip']],
    ['pelunasan','Harga kendaraan yang disepakati tidak cocok dengan pembiayaan dan uang muka','Hitung total uang muka, pencairan pembiayaan, diskon atau tukar tambah untuk transaksi terpilih. Bandingkan dengan faktur dan bukti serah kendaraan.',['Pesanan dan faktur kendaraan per nomor rangka','Laporan uang muka, tukar tambah dan pencairan pembiayaan']]
  ]],
  ['K-PARKIR','operasi-parkir','Pengoperasian parkir jalan dan area khusus',['52214','52215'],[
    'Tentukan area, jam operasi dan dasar imbalan antara operator dengan pemilik lokasi.',
    'Catat kendaraan masuk dan keluar, pembebasan atau langganan, serta pembayaran melalui mesin atau petugas.',
    'Rekonsiliasi penerimaan per shift dan lokasi. Pisahkan bagian pemilik area dan pendapatan operator.'
  ],[
    ['kendaraan','Log kendaraan yang keluar melebihi transaksi berbayar dan pembebasan tercatat','Pasangkan nomor tiket, waktu masuk-keluar dan status pembayaran serta pembebasan. Telaah catatan alat tidak aktif dan koreksi manual.',['Log gerbang atau register tiket per shift','Laporan kas dan daftar pembebasan parkir']],
    ['bagi-hasil','Bagian pemilik area dan imbalan operator bercampur','Uji perhitungan sesuai kontrak berdasarkan penerimaan atau imbalan tetap. Cocokkan setoran pemilik dan nilai yang diakui sebagai pendapatan.',['Perjanjian pengelolaan area parkir','Rekap penerimaan dan setoran per pemilik lokasi']]
  ]],
  ['K-KAWASAN','pengelola-kawasan','Pengelolaan kawasan dan tagihan pengguna',['68121','68122','68123'],[
    'Alokasikan lahan atau unit kepada pengguna dan sepakati sewa, layanan, serta penggunaan utilitas.',
    'Pantau hunian, ukur pemakaian dan catat fasilitas bersama yang digunakan per pengguna.',
    'Tagih sewa dan layanan menurut periode. Catat deposit, penggantian biaya dan penyesuaian tagihan.'
  ],[
    ['pemakaian','Tagihan utilitas tidak dapat dikaitkan dengan pemakaian pengguna kawasan','Pasangkan pembacaan meter pelanggan dan meter utama dengan periode tagihan, kehilangan jaringan yang dicatat dan pemakaian bersama.',['Rekap meter utama dan meter pelanggan','Rincian tagihan utilitas menurut pengguna kawasan']],
    ['kontrak','Komponen sewa, pemeliharaan dan deposit tercampur di rekap penerimaan','Ambil pengguna dengan beberapa jenis biaya. Telusuri jadwal kontrak dan okupansi ke penerimaan serta saldo deposit.',['Perjanjian penggunaan unit kawasan dan lampiran biaya','Buku tagihan serta penerimaan menurut komponen']]
  ]],
  ['K-SEWAHUNIAN','sewa-unit-hunian','Penyewaan kamar, rumah dan apartemen',['68112'],[
    'Tawarkan unit dan catat pemesanan, masa sewa, besaran deposit dan layanan yang disepakati.',
    'Serahkan unit dan catat okupansi, perpanjangan, pergantian penyewa dan pelunasan.',
    'Saat sewa berakhir, selesaikan deposit, biaya tambahan dan saldo tagihan per penyewa.'
  ],[
    ['hunian','Unit berpenghuni tidak ditemukan dalam rekap tagihan','Cocokkan daftar unit dan kalender hunian dengan kontrak, masa bebas sewa, serta transfer penyewa. Periksa perpanjangan informal dengan bukti pembayaran.',['Register okupansi unit dan kontrak penyewa','Daftar tagihan serta penerimaan sewa per unit']],
    ['deposit','Dana deposit, biaya layanan dan sewa periodik tidak dipisahkan','Lacak penerimaan awal dan perpindahan penyewa. Rekonsiliasi saldo deposit, pengembalian dan pemotongan dengan syarat kontrak.',['Perjanjian deposit dan bukti serah-terima unit','Mutasi deposit, tagihan dan penerimaan penyewa']]
  ]],
  ['K-PENGELOLAHUNIAN','kelola-unit-hunian','Jasa pengelolaan perumahan dan apartemen',['68292'],[
    'Terima mandat dari pemilik atau pengurus hunian dan catat unit yang menjadi tanggung jawab pengelola.',
    'Kelola pemeliharaan, keamanan, penagihan iuran dan pemakaian dana bersama per periode.',
    'Laporkan penggunaan dana kepada pemberi mandat dan tagih imbalan pengelolaan secara terpisah.'
  ],[
    ['unit','Iuran fasilitas tidak konsisten dengan unit yang dikelola dan tarif yang disepakati','Cocokkan daftar unit aktif, luas atau dasar pembebanan dan periode pelayanan dengan daftar tagihan. Periksa unit kosong atau pengecualian.',['Register unit dan ketentuan pembebanan iuran','Daftar tagihan fasilitas per unit dan periode']],
    ['mandat','Pengeluaran dari dana bersama dibukukan sebagai biaya pengelola tanpa dasar','Telusuri pembayaran ke vendor terhadap rekening dana bersama dan lingkup mandat. Pisahkan imbalan yang menjadi hak pengelola.',['Perjanjian dan laporan pengelolaan dana bersama','Rincian pembayaran vendor serta tagihan imbalan pengelola']]
  ]],
  ['K-BANK','perbankan','Bank umum dan bank perekonomian rakyat',['64121','64122','64123','64124'],[
    'Terima simpanan dan permohonan kredit atau pembiayaan. Catat identitas produk dan perjanjian kontrak.',
    'Salurkan pembiayaan dan pelihara saldo harian, jadwal pembayaran serta imbalan menurut jenis produk.',
    'Tutup pembukuan per periode dan rekonsiliasi pendapatan, beban simpanan, tunggakan dan mutasi cadangan.'
  ],[
    ['produk','Beban bunga atau bagi hasil tidak cocok dengan saldo dan ketentuan produk simpanan','Cocokkan saldo per produk dan rekening sampel dengan pembayaran atau akrual. Telusuri beda waktu dan penyesuaian tingkat imbalan.',['Rekap saldo dan pembayaran bunga atau bagi hasil','Rincian buku besar beban imbalan simpanan']],
    ['piutang','Perubahan piutang bermasalah atau pemulihan tidak dapat dijelaskan oleh mutasinya','Susun saldo awal dan akhir rekening sampel melalui pencairan, pembayaran pokok, penghapusbukuan dan penerimaan kembali. Cocokkan dengan persetujuan internal.',['Mutasi rekening kredit atau pembiayaan menurut status','Daftar persetujuan hapus buku dan pemulihan piutang']]
  ]],
  ['K-VALAS','penukaran-valas','Layanan penukaran valuta asing',['66125'],[
    'Catat saldo awal uang per mata uang dan tetapkan kuotasi beli serta jual untuk kanal transaksi.',
    'Terima atau serahkan uang sesuai transaksi. Catat denominasi, kurs aktual dan cara pembayaran.',
    'Tutup saldo per loket dan mata uang, lalu pisahkan hasil transaksi dari dampak perubahan kurs pembukuan.'
  ],[
    ['saldo','Saldo fisik valuta tidak sesuai dengan penambahan dan pengeluaran loket','Susun saldo awal ditambah pembelian dan transfer masuk, lalu kurangi penjualan dan transfer keluar per mata uang. Cocokkan hasil dengan hitung fisik penutupan.',['Jurnal transaksi dan perpindahan valuta per loket','Berita acara hitung kas per mata uang']],
    ['kurs','Selisih kurs transaksi tercampur dengan penilaian saldo akhir','Cocokkan kurs pada bukti transaksi dengan kuotasi dan nilai rupiah yang diterima. Pisahkan dampak penilaian saldo yang belum ditukar.',['Bukti transaksi valas dan kuotasi harian','Rincian jurnal hasil transaksi dan penilaian kembali']]
  ]],
  ['K-GADAI','usaha-gadai','Pergadaian dan penyelesaian barang jaminan',['64953','64954'],[
    'Taksir barang jaminan dan catat kondisi, nilai penaksiran serta perjanjian pelanggan.',
    'Cairkan dana dan pantau saldo, pembayaran, perpanjangan serta perpindahan fisik barang.',
    'Kembalikan jaminan saat penebusan atau catat penjualan jaminan dan penyelesaian saldo sesuai dokumen.'
  ],[
    ['perpanjangan','Penerimaan perpanjangan tercampur dengan pengembalian pokok','Pasangkan identitas kontrak dan riwayat perpanjangan dengan rincian pokok, imbalan, biaya dan pembayaran menurut periode.',['Register perjanjian, pencairan dan perpanjangan gadai','Rincian penerimaan kas menurut komponen kontrak']],
    ['jaminan','Hasil penjualan jaminan tidak dapat ditelusuri ke kontrak dan saldo pelanggan','Telusuri identitas barang ke daftar penjualan, kas yang diterima, penyelesaian pokok dan catatan sisa untuk pelanggan.',['Register fisik jaminan dan berita acara penjualan','Daftar penyelesaian kontrak serta sisa hasil penjualan']]
  ]],
];
