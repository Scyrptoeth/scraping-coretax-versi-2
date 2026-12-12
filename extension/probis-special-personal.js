export const personalProfiles=[
  ['K-OP-PEKERJAAN-BEBAS','pekerjaan-bebas','OP · Imbalan pekerjaan bebas',[],[
    'Tentukan pelanggan, ruang lingkup pekerjaan, serta dasar pembayaran tiap penugasan.',
    'Hubungkan hasil pekerjaan yang diterima pelanggan dengan tagihan dan pembayaran bertahap.',
    'Pisahkan honor, biaya yang diganti, dan bukti potong menurut pemberi imbalan.'
  ],[
    ['termin','Honor atas penugasan selesai belum masuk rekap','Pasangkan bukti serah terima, tanggal tagih dan pelunasan per penugasan. Jelaskan selisih waktu antarperiode.',
      ['Daftar penugasan dan berita acara penerimaan','Rekap tagihan dan pelunasan per penugasan']],
    ['reimburse','Penggantian biaya bercampur dengan honor','Lihat siapa yang menanggung biaya menurut perjanjian lalu cocokkan rincian pengeluaran dengan komponen yang ditagih.',
      ['Perjanjian jasa dan rincian biaya pengganti','Bukti biaya pihak ketiga dan tagihan kepada pelanggan']]
  ]],
  ['K-OP-PEGAWAI','pegawai','OP · Penghasilan pegawai dan pensiunan',[],[
    'Identifikasi pemberi kerja atau dana pensiun dan periode penghasilan dari masing-masing pihak.',
    'Rekap gaji, bonus, pembayaran akhir kerja dan manfaat yang tercatat pada dokumen pembayaran.',
    'Pasangkan total dan potongan dengan bukti dari penerbit serta pelaporan tahunan.'
  ],[
    ['pemberi-kerja','Pembayaran dari pemberi kerja sebelumnya terlewat','Bandingkan akhir masa kerja dan awal masa kerja berikutnya dengan bukti potong serta daftar penghasilan per penerbit.',
      ['Ringkasan masa kerja dan perpindahan pemberi kerja','Bukti potong tahunan per pemberi kerja']],
    ['nonrutin','Bonus atau pembayaran akhir kontrak belum direkonsiliasi','Cocokkan slip bulan pembayaran dengan ringkasan tahunan dan bukti transfer. Catat penerbit dan periode yang belum cocok.',
      ['Slip pembayaran tidak rutin','Ringkasan penghasilan tahunan dan mutasi pembayaran']]
  ]],
  ['K-OP-LB-RESTITUSI','lebih-bayar','OP · SPT lebih bayar dari kredit bukti potong',[],[
    'Inventarisasi bukti potong menurut nomor, versi, penerbit dan tahun.',
    'Cocokkan setiap bukti dengan penghasilan yang dipakai di SPT tahunan.',
    'Rekonsiliasi kredit yang dilaporkan terhadap bukti yang masih berlaku dan catat bukti yang sedang dikonfirmasi.'
  ],[
    ['versi','Bukti lama dan pembetulan tercatat bersamaan','Kelompokkan bukti dengan identitas pemotong dan transaksi yang sama. Telusuri versi pengganti sebelum menjumlahkan kredit.',
      ['Daftar bukti potong beserta versi dan status','Salinan bukti potong pengganti atau konfirmasi pemotong']],
    ['identitas','Kredit tidak dapat dipasangkan dengan penghasilan','Cocokkan identitas, tahun, dasar potong dan imbalan bruto per penerbit dengan daftar penghasilan pada SPT.',
      ['Daftar kredit dan penghasilan pada SPT tahunan','Rincian imbalan dan pembayaran dari pemotong']]
  ]],
  ['K-OP-DOKTER','dokter','OP · Praktik dokter dan dokter gigi',['86201','86202','86203'],[
    'Petakan praktik pribadi dan layanan melalui fasilitas kesehatan tanpa membuka rekam medis pasien.',
    'Catat nomor layanan, jasa profesional dan potongan fasilitas pada rekap penerimaan.',
    'Cocokkan penerimaan fasilitas dan praktik sendiri dengan bukti transfer serta bukti potong.'
  ],[
    ['bruto-neto','Jasa dokter tercatat sebesar pencairan bersih','Rekonsiliasi jasa bruto per fasilitas dengan biaya yang dipotong, potongan pajak dan jumlah yang ditransfer.',
      ['Rekap jasa dokter dan potongan fasilitas','Rincian pencairan dan bukti potong']],
    ['praktik','Kunjungan praktik mandiri tidak seluruhnya terhubung ke penerimaan','Cocokkan jumlah layanan dan tarif pada sampel periode dengan rekap kas serta transfer. Gunakan identitas pasien yang disamarkan.',
      ['Rekap layanan tanpa identitas pasien','Rekap penerimaan praktik mandiri']]
  ]],
  ['K-OP-NAKES-LAIN','nakes','OP · Jasa tenaga kesehatan selain dokter',['86991'],[
    'Daftar layanan mandiri, panggilan, sesi di fasilitas, dan penugasan pengganti.',
    'Hubungkan jadwal yang terlaksana dengan invoice, honor fasilitas atau rekap kas.',
    'Rekonsiliasi penerimaan per jenis layanan dengan bukti potong yang tersedia.'
  ],[
    ['layanan','Sesi layanan terlaksana tanpa tagihan atau catatan pembayaran','Pasangkan jadwal yang telah dikonfirmasi dengan rekap honor. Pisahkan sesi batal dan penjadwalan ulang.',
      ['Jadwal dan rekap sesi tanpa identitas pasien','Rekap honor dan penerimaan layanan']],
    ['paket','Komponen jasa dan bahan layanan bercampur','Bandingkan rincian paket pada daftar tarif dengan invoice dan bukti pembelian bahan untuk sampel layanan.',
      ['Daftar harga atau rincian paket layanan','Invoice dan catatan pemakaian bahan']]
  ]],
  ['K-OP-NOTARIS-PPAT','notaris','OP · Jasa notaris dan PPAT',['69104'],[
    'Identifikasi pekerjaan berdasarkan nomor layanan dan ruang lingkup perjanjian.',
    'Catat honor, panjar, pembayaran atas nama klien dan pencairan biaya.',
    'Selesaikan tagihan dan pertanggungjawaban panjar per pekerjaan.'
  ],[
    ['panjar','Saldo panjar klien tidak dapat dirinci','Pasangkan penerimaan, pengeluaran dan sisa panjar per pekerjaan. Periksa siapa penerima akhir biaya.',
      ['Buku panjar per pekerjaan','Bukti pembayaran biaya pihak ketiga']],
    ['akta','Akta selesai belum dipasangkan dengan bukti honor','Ambil sampel nomor akta yang terbit, lalu cocokkan ke kartu pekerjaan, tagihan dan pelunasan.',
      ['Rekap nomor dan tanggal akta dengan identitas dibatasi','Daftar tagihan dan pembayaran per nomor pekerjaan']]
  ]],
  ['K-OP-ADVOKAT','advokat','OP · Jasa advokat dan penyelesaian sengketa',['69101','69102','69103'],[
    'Daftar perkara dan penugasan konsultasi dari surat kuasa atau perjanjian jasa.',
    'Catat retainer, termin, honor berbasis peristiwa, serta biaya yang dititipkan klien.',
    'Cocokkan tagihan dan kas masuk menggunakan nomor perkara atau nomor penugasan.'
  ],[
    ['retainer','Retainer belum dipilah menurut pekerjaan dan masa','Bandingkan periode jasa yang disepakati dengan laporan pekerjaan, tagihan dan pembayaran.',
      ['Perjanjian retainer dan batas periode jasa','Rekap pelaksanaan dan penagihan per klien']],
    ['keberhasilan','Honor bersyarat tidak terhubung dengan peristiwa penagihan','Telusuri peristiwa dalam klausul pembayaran ke catatan penutupan perkara dan bukti pelunasan, dengan materi rahasia dibatasi.',
      ['Klausul honor dalam ringkasan kontrak','Rekap penutupan perkara dan pembayaran honor']]
  ]],
  ['K-OP-AKUNTAN-KONSULTAN','konsultan','OP · Jasa akuntansi, pajak, manajemen dan penilaian',['69201','69202','70209'],[
    'Tentukan jenis penugasan, hasil yang diserahkan, serta siapa yang menagih klien.',
    'Catat pekerjaan selesai, biaya yang ditagih kembali, dan imbalan anggota tim.',
    'Pasangkan invoice, pembayaran dan bukti potong per penugasan.'
  ],[
    ['penerimaan','Penugasan selesai belum tercantum dalam daftar tagihan','Pasangkan serah terima laporan dan tanggal kontrak dengan invoice, uang muka, serta penerimaan per klien.',
      ['Daftar penugasan dan serah terima hasil','Kartu tagihan dan penerimaan per klien']],
    ['tim','Imbalan tim dan penerimaan pribadi tercampur','Telusuri pihak yang menandatangani kontrak, menagih dan membayar anggota tim untuk membedakan arus masing-masing.',
      ['Perjanjian penugasan dan pembagian imbalan','Rekap pembayaran kepada anggota tim']]
  ]],
  ['K-OP-ARSITEK-INSINYUR','arsitek','OP · Arsitektur, rekayasa dan pengawasan proyek',['71101','71102','71109'],[
    'Rinci pekerjaan desain, survei dan pengawasan dalam kontrak dan perubahan lingkup.',
    'Catat penerimaan hasil desain, laporan pengawasan dan keluaran tiap tahap.',
    'Rekonsiliasi uang muka serta termin dengan hasil yang disetujui dan pembayaran.'
  ],[
    ['addendum','Revisi desain menambah pekerjaan di luar fee awal','Bandingkan versi kontrak, daftar revisi dan persetujuan perubahan dengan tagihan tahap berikutnya.',
      ['Kontrak awal serta addendum lingkup','Log revisi desain dan daftar tagihan']],
    ['volume','Termin pengawasan tidak cocok dengan hari pelaksanaan','Cocokkan periode laporan pengawasan dan daftar hadir di lokasi dengan basis tagih dan penerimaan.',
      ['Laporan kunjungan dan pengawasan','Rincian termin berdasarkan aktivitas']]
  ]],
  ['K-OP-SENIMAN-OLAHRAGAWAN','seniman-atlet','OP · Penampil, musisi dan atlet profesional',[],[
    'Pisahkan acara berbayar, kontrak promosi dan penerimaan dari penggunaan karya.',
    'Daftar penampilan yang terlaksana, hadiah dan imbalan menurut pihak pembayar.',
    'Pasangkan honor, biaya agen, royalti serta bukti pembayaran dan potong.'
  ],[
    ['kontrak','Pembayaran penyelenggara bercampur dengan fee agen','Cocokkan nilai perjanjian dan imbalan per acara dengan laporan agen, biaya yang dipotong dan pencairan.',
      ['Kontrak acara atau sponsor','Laporan pembayaran dari agen atau penyelenggara']],
    ['royalti','Penerimaan penggunaan karya berbeda dari laporan distributor','Bandingkan laporan hak pemanfaatan dan rincian distribusi per periode dengan jumlah yang dicairkan.',
      ['Kontrak pemanfaatan karya','Laporan royalti dan pencairan']]
  ]],
  ['K-OP-PENGAJAR-PEMBICARA','pengajar','OP · Pengajar lepas, pelatih dan pembicara',[],[
    'Rinci penugasan, jadwal sesi, dan skema honor tiap penyelenggara.',
    'Pisahkan sesi yang terlaksana, diganti jadwal, atau dibatalkan.',
    'Rekonsiliasi honor, penggantian perjalanan dan bukti penerbit.'
  ],[
    ['sesi','Jumlah sesi yang disetujui berbeda dari dasar pembayaran','Cocokkan jadwal, daftar hadir dan rekap honor. Catat penggantian sesi dan honor paket.',
      ['Surat penugasan dan rekap sesi terlaksana','Rincian honor per sesi atau paket']],
    ['perjalanan','Biaya perjalanan menyatu dengan honor kegiatan','Periksa rincian yang disepakati dan bukti kelengkapan perjalanan lalu bandingkan dengan pembayaran.',
      ['Undangan dengan rincian biaya kegiatan','Bukti perjalanan dan rincian pencairan honor']]
  ]],
  ['K-OP-AGEN-PEMASARAN','komisi','OP · Agen, perantara dan penerima komisi',[],[
    'Tentukan pemberi komisi dan transaksi yang memenuhi syarat menurut perjanjian.',
    'Catat pembatalan penjualan, pengembalian komisi, dan penyesuaian target.',
    'Cocokkan laporan komisi dengan transfer dan bukti potong tiap pemberi imbalan.'
  ],[
    ['dasar','Komisi tidak sesuai transaksi yang menjadi dasarnya','Ambil sampel transaksi dan pembatalan, lalu hitung ulang komisi dengan jadwal imbalan dari perjanjian.',
      ['Perjanjian dan jadwal komisi','Rekap komisi per pemberi imbalan']],
    ['insentif','Bonus dan imbalan nonrutin terlewat dari rekap','Bandingkan laporan pencapaian dan catatan bonus dengan pembayaran akhir periode.',
      ['Daftar bonus dan pencapaian penjualan','Bukti transfer serta potongan imbalan']]
  ]],
  ['K-OP-FREELANCE-DIGITAL','digital','OP · Pekerjaan lepas digital',['62900','74192','74201'],[
    'Daftar proyek yang dipesan pelanggan langsung maupun melalui platform.',
    'Hubungkan hasil yang diterima pelanggan dengan tagihan, mata uang dan biaya platform.',
    'Rekonsiliasi saldo di platform dengan pencairan dan pembayaran langsung.'
  ],[
    ['saldo','Penerimaan proyek terbaca sebesar pencairan bersih','Cocokkan proyek selesai, tagihan bruto dan potongan biaya dengan laporan saldo serta tanggal pencairan.',
      ['Pesanan dan tagihan per proyek','Rincian transaksi dan pencairan platform']],
    ['mata-uang','Penerimaan lintas mata uang dan tanggal pencairan berbeda','Pasangkan nilai pada invoice, mutasi saldo dan konversi penyedia pembayaran. Catat saldo yang belum dicairkan.',
      ['Daftar tagihan menurut mata uang','Rekap konversi dan saldo penyedia pembayaran']]
  ]],
  ['K-OP-MITRA-PLATFORM','platform','OP · Pengemudi, kurir dan mitra platform',['49293','49296','53200'],[
    'Kelompokkan pesanan yang selesai, dibatalkan dan dibayar tunai.',
    'Petakan insentif, biaya platform dan penyesuaian saldo per periode.',
    'Hubungkan saldo yang tersedia dengan transfer pencairan.'
  ],[
    ['tunai','Pembayaran tunai dan pesanan daring dihitung ganda','Rekonsiliasi nomor pesanan, bentuk pembayaran dan debit saldo platform sebelum menghitung penerimaan.',
      ['Laporan pesanan dan insentif','Daftar pesanan yang dibayar tunai']],
    ['saldo','Insentif atau potongan tidak tercatat pada rekap','Cocokkan saldo awal dan akhir dengan transaksi, biaya, koreksi dan pencairan.',
      ['Laporan saldo dan pencairan','Rincian potongan serta koreksi saldo']]
  ]],
  ['K-OP-USAHAWAN-UMKM','final','OP · Usaha dengan pelaporan PPh final',[],[
    'Petakan kegiatan, tempat usaha, dan saluran penerimaan per bulan.',
    'Rekap transaksi penjualan setelah mengidentifikasi retur dan pembatalan.',
    'Cocokkan dasar yang dilaporkan dan pembayaran dengan dokumen tahun terkait.'
  ],[
    ['cabang','Rekap peredaran melewatkan tempat usaha atau kanal penjualan','Bandingkan rekap masing-masing tempat usaha dengan buku penjualan dan catatan penerimaan per bulan.',
      ['Rekap peredaran per bulan dan tempat usaha','Buku penjualan serta rekap platform']],
    ['perlakuan','Dasar yang dilaporkan tidak dapat ditelusuri ke riwayat kegiatan','Susun status pelaporan per masa, periksa bukti yang mendasarinya, dan tandai perubahan perlakuan yang perlu ditelaah.',
      ['Bukti pelaporan dan pembayaran yang tersedia','Riwayat kegiatan serta dasar perlakuan pajak tahun terkait']]
  ]],
  ['K-OP-USAHAWAN-NPPN','nppn','OP · Usaha atau profesi dengan pencatatan NPPN',[],[
    'Kelompokkan penerimaan menurut jenis usaha atau profesi serta tempat kegiatan.',
    'Hubungkan tagihan, bukti penerimaan dan catatan peredaran setahun.',
    'Cocokkan dasar penghitungan yang dipakai dengan isian SPT dan dokumen pendukung.'
  ],[
    ['jenis-usaha','Peredaran beberapa kegiatan digabung tanpa rincian','Petakan penjualan dan honor ke kegiatan yang mendasarinya lalu cocokkan total dengan rincian SPT.',
      ['Catatan penerimaan menurut jenis kegiatan','Rincian perhitungan yang dilampirkan ke SPT']],
    ['dasar','Dasar penghitungan tidak sesuai tahun atau uraian kegiatan','Bandingkan tahun, uraian kegiatan dan dokumen penggunaan norma dengan penghitungan yang dilaporkan.',
      ['Dokumen dasar penghitungan penghasilan neto','Ringkasan kegiatan dan lokasi serta periode usaha']]
  ]],
  ['K-OP-PEDAGANG','dagang','OP · Pedagang toko fisik atau daring',['47112','47192'],[
    'Catat persediaan dan pesanan dari toko, pasar, atau aplikasi penjualan.',
    'Pasangkan catatan penjualan dengan pengiriman, retur dan pembatalan.',
    'Rekonsiliasi kas masuk serta saldo platform dengan penjualan yang selesai.'
  ],[
    ['kanal','Penjualan satu kanal tertinggal atau dihitung dua kali','Cocokkan identitas pesanan, bukti bayar dan pengiriman antar kanal. Pisahkan pesanan yang dibatalkan.',
      ['Rekap transaksi per saluran penjualan','Bukti pengiriman dan pengembalian dana']],
    ['inventaris','Berkurangnya stok belum bisa dijelaskan oleh penjualan','Rekonsiliasi barang masuk, penjualan, retur dan kehilangan pada sampel barang dengan satuan yang sama.',
      ['Kartu stok dan rekonsiliasi persediaan','Daftar barang rusak, hilang atau diretur']]
  ]],
  ['K-OP-SEWA-PROPERTI','sewa','OP · Penyewaan hunian atau tempat usaha',['68112'],[
    'Petakan unit dan periode sewa yang disetujui.',
    'Pisahkan uang muka, sewa, deposit dan biaya tambahan per penyewa.',
    'Cocokkan tagihan dengan pembayaran, kekosongan unit dan pengembalian deposit.'
  ],[
    ['hunian','Unit terisi tidak muncul dalam jadwal penerimaan','Bandingkan masa dihuni, kontrak dan penagihan berkala dengan rekap penerimaan.',
      ['Daftar unit dan kontrak sewa','Daftar tagihan, deposit dan pelunasan']],
    ['deposit','Deposit dan pembayaran sewa tercatat sebagai satu komponen','Telusuri pemakaian atau pengembalian deposit sesuai kontrak dan bukti pembayaran terakhir.',
      ['Buku rincian deposit per penyewa','Bukti pengembalian atau penggunaan deposit']]
  ]],
  ['K-OP-PETANI-PETERNAK','tani','OP · Budidaya tanaman, ternak atau ikan',[],[
    'Catat komoditas, tempat usaha dan musim atau siklus produksi.',
    'Rekap hasil panen, pertambahan atau pengurangan ternak, dan penyerahan kepada pembeli.',
    'Cocokkan pembayaran per komoditas dengan hasil yang dijual.'
  ],[
    ['produksi','Hasil yang dijual belum cocok dengan catatan produksi','Samakan satuan dan periode. Pisahkan stok, hasil untuk pemakaian sendiri, serta barang yang rusak.',
      ['Catatan hasil per komoditas','Bukti timbang dan penjualan per pembeli']],
    ['uang-muka','Uang muka pembeli dan pelunasan belum dipasangkan','Cocokkan uang muka, volume saat serah terima dan sisa pembayaran per transaksi.',
      ['Perjanjian pembelian atau catatan uang muka','Rincian pelunasan saat penyerahan hasil']]
  ]],
  ['K-OP-CAMPURAN','gabungan','OP · Penghasilan kerja dan kegiatan usaha',[],[
    'Daftar pemberi kerja, pelanggan usaha, dan pekerjaan tambahan pada tahun yang sama.',
    'Pisahkan bukti penghasilan dari pekerjaan dengan penjualan atau honor jasa.',
    'Rekonsiliasi penghasilan, biaya dan kredit per sumber sebelum menyusun ringkasan tahunan.'
  ],[
    ['sumber','Penghasilan dari pekerjaan dan kegiatan usaha tercampur','Pasangkan penerimaan dengan pemberi imbalan, kontrak atau invoice. Lanjutkan dengan pencocokan penghasilan pada SPT.',
      ['Bukti potong dari pemberi kerja','Rekap penerimaan usaha atau jasa']],
    ['kredit','Satu bukti potong terpakai untuk lebih dari satu sumber','Cocokkan nomor bukti, penerbit dan dasar pemotongan dengan satu sumber penghasilan yang dapat dijelaskan.',
      ['Daftar kredit bukti potong pada SPT','Rincian penerimaan per pemberi imbalan']]
  ]]
];
