// Each group uses the same place to start its checks. The required sources are listed per check.
const groups=[
  {stage:'Regulasi',place:'Peraturan',route:['peraturan'],checks:[
    ['REG-MASA','Tentukan ketentuan untuk masa transaksi','Catat masa pajak dan tanggal peristiwa. Buka naskah resmi serta perubahan atau ketentuan peralihannya sebelum memilih dasar pengujian.','Tanggal transaksi, masa pajak dan naskah resmi'],
    ['REG-FORMAL','Periksa dasar pembanding tenggat','Bandingkan tanggal yang tercantum pada sumber dengan ketentuan dan relaksasi yang sesuai untuk jenis pajak serta masa tersebut.','Daftar SPT, tanggal pembanding, kalender dan rujukan resmi'],
    ['REG-SANKSI','Verifikasi keputusan tarif bunga','Cocokkan bulan awal penghitungan dan nomor keputusan tarif dengan naskah resmi. Catat sumber tarif yang dipakai di hasil simulasi.','Tanggal awal penghitungan, keputusan tarif bulanan dan simulasi'],
    ['REG-RUJUKAN','Telusuri peraturan perubahan','Buka hubungan antarperaturan. Cocokkan pasal atau lampiran yang dirujuk dengan naskah utama dan catat bagian yang berubah.','Naskah utama dan dokumen perubahan']
  ]},
  {stage:'Inventaris',place:'Muat paket → Rincian mutu data',route:['muat','mutu'],checks:[
    ['INV-LINGKUP','Cocokkan periode dan identitas paket','Periksa WP aktif, periode serta jenis SPT pada paket terhadap ruang lingkup penugasan. Catat tahun atau jenis yang belum diambil.','Paket Coretax dan ruang lingkup penugasan'],
    ['INV-CAKUPAN','Daftar sumber tanpa berkas','Buka sumber yang dipilih tetapi belum menghasilkan berkas. Pisahkan sumber kosong terverifikasi, sumber belum terbaca dan bagian yang hanya tersimpan sebagian.','Pilihan sumber dan cakupan paket',true],
    ['INV-LAMPIRAN','Periksa ketersediaan lampiran per versi','Mulai dari daftar SPT dilaporkan, pilih jenis dan masa, lalu cocokkan induk dan lampiran yang ada untuk versi yang sama.','Daftar SPT, induk dan lampiran pada paket',true],
    ['INV-MIGRASI','Kenali SPT yang hanya memiliki ringkasan','Cari masa yang memiliki rekaman pada daftar tetapi hanya ringkasan atau cuplikan induk pada paket. Tandai bagian yang masih perlu diperoleh.','Daftar SPT dan keterangan bagian yang tersedia',true]
  ]},
  {stage:'Rekonsiliasi',place:'Dasbor → PPN dan lawan transaksi',route:['ringkas','ppn'],checks:[
    ['REK-OMZET','Bandingkan peredaran Badan dengan penyerahan PPN','Samakan tahun dan cakupan bulannya. Pisahkan perbedaan karena jenis penyerahan, masa, atau bulan yang belum tersedia sebelum menilai selisih.','SPT Badan dan SPT PPN versi terakhir',true,'B.1 dan kelompok N','PPh Badan dan PPN'],
    ['REK-GAJI','Cocokkan biaya pegawai dengan bruto PPh 21','Bandingkan biaya pegawai dalam pembukuan dengan bruto yang dilaporkan. Pisahkan masa, penggantian biaya dan komponen yang memerlukan penjelasan.','Buku besar beban pegawai, daftar penggajian dan SPT PPh 21/26',false,'B.3 dan kelompok C','PPh Badan dan PPh 21/26'],
    ['REK-OBJEK','Rekonsiliasi biaya jasa dengan bukti potong','Pasangkan transaksi jasa menurut lawan transaksi, tanggal dan tagihan. Bedakan biaya yang telah dipotong, beda masa dan bukti yang belum tersedia.','Buku besar biaya jasa, tagihan dan bukti potong',false,'Kelompok G dan K','PPh pemotongan'],
    ['REK-RETUR','Rekonsiliasi retur terhadap penjualan','Pasangkan retur atau pembatalan dengan transaksi awal. Cocokkan masa pencatatan penjualan serta pengurangannya pada SPT.','Penjualan, retur, faktur awal dan SPT PPN',false,'Kelompok N','PPN'],
    ['REK-KAS','Cocokkan setoran dengan kewajiban SPT','Telusuri kode setoran, masa, referensi dan nominal dari buku besar. Pisahkan setoran yang sudah berpasangan dari pembayaran dengan rujukan tidak lengkap.','Buku besar Coretax dan SPT masa',true,'Kepatuhan Formal']
  ]},
  {stage:'Analitis',place:'Dasbor → Keuangan',route:['ringkas','keuangan'],checks:[
    ['ANA-TREN','Telusuri perubahan penjualan antarmasa','Susun urutan masa dengan versi terakhir. Bandingkan penjualan dan catat bulan yang berubah tajam atau belum dapat dihitung.','SPT PPN dan daftar masa dalam paket',true,'Kelompok N','PPN'],
    ['ANA-MARGIN','Periksa perubahan margin kotor','Bandingkan peredaran, harga pokok dan laba kotor pada dua tahun setara. Catat apakah perubahan muncul dari penjualan atau harga pokok.','SPT Badan dan rincian peredaran serta HPP',true,'B.1 dan B.2','PPh Badan'],
    ['ANA-RASIO','Tinjau pembanding rasio usaha','Samakan definisi pembilang, penyebut, kelompok kegiatan dan tahun. Catat rujukan pembanding serta perbedaan yang perlu ditelusuri.','Rasio WP dan acuan pembanding yang terdokumentasi'],
    ['ANA-MITRA','Telusuri konsentrasi lawan transaksi','Urutkan pembeli, pemasok dan pemotong menurut nilai yang tersedia. Periksa cakupan masa dan kemungkinan identitas berulang sebelum menilai konsentrasi.','Data faktur dan bukti potong dari lawan transaksi',true,'L-12 KKA'],
    ['ANA-CAKUPAN','Bandingkan jumlah masa yang terbaca','Cocokkan jumlah masa yang mendasari subtotal pada tiap tahun. Gunakan bulan yang sebanding bila sumber untuk satu tahun masih sebagian.','Ringkasan SPT dan cakupan lampiran',true,'L-5 KKA']
  ]},
  {stage:'Pengujian PPh',tax:'PPh Badan',place:'Kertas Kerja → KKP',route:['kerja','kkp'],checks:[
    ['BADAN-OMZET','Telusuri peredaran usaha ke pembukuan','Cocokkan akun peredaran dalam lampiran dengan rekap penjualan. Telusuri retur, diskon dan pemisahan pendapatan luar usaha dari sampel yang berbeda.','SPT Badan, buku besar penjualan dan daftar retur',false,'B.1'],
    ['BADAN-HPP','Rekonsiliasi harga pokok penjualan','Bandingkan persediaan awal, penambahan, pemakaian dan persediaan akhir. Telusuri perbedaan kuantitas serta nilai ke kartu persediaan.','Lampiran SPT, buku besar HPP dan kartu persediaan',false,'B.2'],
    ['BADAN-BEBAN','Uji biaya usaha yang berubah tajam','Pilih akun biaya dengan perubahan utama, cocokkan sampel transaksi ke dokumen dan catat periode serta tujuan pengeluaran.','Buku besar biaya usaha dan bukti transaksi',false,'B.3'],
    ['BADAN-NONUSAHA','Pisahkan penghasilan luar usaha','Telusuri nilai yang dicatat sebagai penghasilan luar usaha ke rincian asal dan jenis penghasilannya. Periksa apakah nilai yang sama masuk peredaran usaha.','Lampiran SPT, buku besar dan bukti penerimaan',false,'B.4'],
    ['BADAN-FISKAL','Periksa akun yang perlu penyesuaian fiskal','Bandingkan nilai menurut laporan komersial dan fiskal. Catat dokumen, masa serta dasar yang mendukung penyesuaian pada setiap akun terpilih.','SPT, rekonsiliasi fiskal dan dokumen akun',false,'B.7'],
    ['BADAN-RUGI','Telusuri saldo kompensasi rugi','Susun rugi awal, bagian yang digunakan dan sisa per tahun. Cocokkan angka dengan daftar versi SPT sumber serta dokumen koreksi bila ada.','SPT Badan beberapa tahun dan dokumen koreksi yang relevan',false,'B.10'],
    ['BADAN-KREDIT','Uji kredit pajak atas bukti pendukung','Pisahkan kredit menurut jenis dan sumber. Pasangkan dengan bukti atau setoran yang mendukung, lalu telusuri kredit yang sama yang mungkin masuk dua rekap.','Induk dan lampiran SPT, bukti potong serta bukti setor',false,'KKP PPh Badan'],
    ['BADAN-ANGSURAN','Cocokkan angsuran menurut induk dan setoran','Bandingkan angsuran yang disebut pada SPT dengan pembayaran yang dapat ditelusuri per bulan. Catat masa atau referensi yang belum dapat dipasangkan.','Induk SPT dan buku besar Coretax',true,'B.13']
  ]},
  {stage:'Pengujian PPh',tax:'PPh Orang Pribadi',place:'Kertas Kerja → KKP',route:['kerja','kkp'],checks:[
    ['OP-PEKERJAAN','Uji penghasilan dari lebih dari satu pemberi kerja','Pasangkan bukti potong tahunan menurut pemberi kerja dan masa. Cocokkan bruto, neto dan pemotongan dengan penghasilan dari pekerjaan pada SPT.','SPT OP dan bukti potong dari setiap pemberi kerja',false,'B-7 dan B-17'],
    ['OP-USAHA','Cocokkan penerimaan usaha atau pekerjaan bebas','Rekonsiliasi rekap penerimaan dengan tagihan dan pembayaran. Pisahkan dana titipan, pergantian biaya dan penerimaan usaha yang sebenarnya.','SPT OP, rekap penerimaan, tagihan dan mutasi rekening',false,'B-8'],
    ['OP-HARTA','Telusuri perubahan harta dan sumber dana','Bandingkan daftar harta dan utang antarakhir tahun. Pilih pembelian atau pelepasan yang material dan telusuri pembayaran serta sumber dananya.','Daftar harta dan utang, dokumen transaksi serta pembayaran'],
    ['OP-PENGHASILAN','Periksa pemisahan jenis penghasilan OP','Cocokkan penghasilan final, nonfinal atau bukan objek dengan jenis transaksi dan catat dasar pengelompokan serta bukti asalnya.','SPT OP, bukti penerimaan dan rujukan resmi',false,'B-10 dan B-11']
  ]},
  {stage:'Pengujian PPN',tax:'PPN',place:'SPT → Cakupan dan lampiran PPN',route:['spt','daftar'],checks:[
    ['PPN-MASA','Periksa kesesuaian masa lampiran faktur','Cocokkan masa yang tercantum pada induk dan lampiran. Telusuri faktur lintas masa menggunakan tanggal dokumen dan daftar pembetulan.','Induk dan lampiran PPN serta daftar versi paket',true,'Kelompok N'],
    ['PPN-STATUS','Periksa faktur pengganti dan batal','Kelompokkan nomor faktur yang berkaitan. Periksa status dan nilai yang tercantum pada versi terakhir, lalu pisahkan baris yang perlu penjelasan.','Daftar faktur dan status pada lampiran PPN',true,'Kelompok N'],
    ['PPN-MASUKAN','Telusuri pajak masukan domestik','Cocokkan baris pajak masukan dengan dokumen pembelian dari sampel yang dipilih. Pisahkan nilai faktur, retur dan dokumen yang belum diterima.','Lampiran B2, invoice pembelian, dan bukti penerimaan',false,'N.10'],
    ['PPN-IMPOR','Telusuri pajak masukan impor','Pasangkan dokumen impor dan pembayaran dengan baris lampiran. Cocokkan identitas, tanggal, dasar pengenaan dan mata uang jika tercantum.','Lampiran B1, dokumen impor dan bukti pembayaran',false,'N.8.1'],
    ['PPN-FASILITAS','Periksa penyerahan dengan fasilitas PPN','Saring faktur menurut kode transaksi dan masa. Periksa dokumen yang mendukung fasilitas pada sampel yang dipilih.','Lampiran faktur, dokumen fasilitas dan rujukan resmi',false,'N.4 hingga N.7'],
    ['PPN-EKSPOR','Cocokkan nilai antar dokumen ekspor','Pasangkan faktur dengan dokumen pengapalan dan pembayaran. Periksa komponen harga, kurs yang dipakai serta beda tanggal pengakuan.','Lampiran A1, dokumen ekspor, kontrak dan pelunasan'],
    ['PPN-KOMPENSASI','Telusuri asal dan penerima kompensasi PPN','Catat masa asal, versi SPT serta masa penerima yang disebut. Cocokkan nilai pada rangkaian induk dan tandai bagian yang belum dapat ditelusuri.','Induk SPT PPN masa asal, masa antara dan masa penerima',true,'Kelompok N']
  ]},
  {stage:'Pengujian pemotongan',tax:'PPh pemotongan',place:'SPT → Ringkasan SPT',route:['spt','ringkasan'],checks:[
    ['POT-GAJI','Cocokkan bruto pegawai tetap dan tidak tetap','Bandingkan bruto menurut daftar gaji dengan lampiran yang sesuai. Pisahkan pegawai tetap, tidak tetap dan penghasilan yang dibayar pada masa berbeda.','Daftar gaji dan lampiran PPh 21/26',false,'Kelompok C','PPh 21/26'],
    ['POT-INDUK','Telusuri perbedaan cuplikan dan rekap PPh 21/26','Buka masa dan pembetulan asal. Cocokkan komponen PPh 21 dan PPh 26 yang terbaca, serta catat bagian yang belum lengkap.','Rekap dan cuplikan induk PPh 21/26',true,'C.2.2','PPh 21/26'],
    ['POT-22','Periksa bukti pungut PPh 22 yang berulang','Pasangkan nomor bukti dan pihak terkait. Pisahkan status aktif, dibatalkan atau pengganti sebelum menghitung pembanding.','Bukti pungut dan lampiran SPT Unifikasi',true,'E.2.1','PPh Pasal 22'],
    ['POT-23','Uji dasar pemotongan atas jasa','Telusuri tagihan jasa dari kontrak hingga pembayaran dan bukti potong. Catat komponen tagihan yang perlu pengujian tersendiri.','Kontrak jasa, tagihan, pembayaran dan bukti potong',false,'G.2.1','PPh Pasal 23'],
    ['POT-FINAL','Uji pemotongan final dari kontrak dan bukti','Kelompokkan penghasilan menurut pokok pekerjaan. Cocokkan pembayaran, masa dan kode bukti potong dengan rincian kontrak.','Kontrak, pembayaran serta bukti potong',false,'K.2.1','PPh Pasal 4 ayat (2)'],
    ['POT-LAWAN','Cocokkan identitas dan nilai bukti dari lawan transaksi','Periksa pemotong, penerima, nomor bukti dan masa. Catat baris ganda atau nilai yang belum terkonfirmasi sebelum memakai subtotal.','Bukti potong dari lawan transaksi di paket',true,'L-12 KKA']
  ]},
  {stage:'Arus uang',place:'Data mentah → Buku besar gabungan',route:['tabel'],checks:[
    ['ARUS-BUKU','Periksa transaksi buku besar yang sama','Pasangkan nomor pencatatan serta sumber bulanan dan setahun. Periksa apakah baris sama, salinan, atau pencatatan dengan nilai berbeda.','Buku besar Coretax bulanan dan setahun',true],
    ['ARUS-REFERENSI','Telusuri transaksi dengan pembukuan ulang','Ikuti nomor rujukan ke transaksi asal dan pencatatan berikutnya. Periksa jumlah, tanggal dan status pembatalan dalam urutan waktu.','Buku besar Coretax dan rujukan transaksi',true],
    ['ARUS-PBK','Pasangkan pemindahbukuan dengan kewajiban','Periksa bukti pembayaran atau pemindahbukuan, referensi, tanggal dan nominal kewajiban yang digunakan. Catat pasangan yang belum terbukti.','Buku besar, BPN atau bukti pemindahbukuan'],
    ['ARUS-BANK','Telusuri pembayaran pelanggan yang material','Pasangkan mutasi rekening dengan tagihan dan pelunasan. Pisahkan transfer antar-rekening sendiri, dana titipan dan penerimaan pelanggan.','Rekening koran, buku bank dan rincian tagihan'],
    ['ARUS-SALDO','Rekonsiliasi saldo dan sisa jumlah menurut sumber','Bandingkan saldo pembanding dengan debit, kredit dan sisa tiap transaksi. Pisahkan perbedaan akibat cakupan data atau status transaksi sebelum menilai saldo.','Buku besar gabungan dan saldo pembanding Coretax',true]
  ]},
  {stage:'Afiliasi',place:'Profil WP → Pihak terkait',route:['profil'],checks:[
    ['HUB-IDENTITAS','Cocokkan pemegang saham, pengurus dan penyertaan','Bandingkan identitas dan tanggal pada registrasi serta lampiran tahun pajak. Catat perubahan jabatan atau kepemilikan yang tampak.','Profil WP dan lampiran SPT kepemilikan',true,'L-2 KKA'],
    ['HUB-TRANSAKSI','Uji transaksi dengan pihak yang terhubung','Cocokkan pihak pada lampiran dan pembukuan dengan perjanjian serta bukti pelaksanaan. Catat hubungan dan periode saat transaksi berjalan.','Lampiran pihak terkait, buku besar, dan kontrak'],
    ['HUB-PINJAMAN','Telusuri pokok dan bunga pinjaman afiliasi','Cocokkan perjanjian, saldo pokok, arus pembayaran serta pencatatan bunga. Catat periode dan dasar pembanding yang digunakan.','Kontrak pinjaman, mutasi rekening, buku besar dan pembanding'],
    ['HUB-JASA','Periksa bukti pelaksanaan jasa antarpihak','Pasangkan biaya jasa dengan pembagian pekerjaan, bukti layanan serta dasar alokasi. Catat transaksi yang masih perlu bukti atau penjelasan.','Perjanjian jasa, bukti pelaksanaan dan lembar alokasi']
  ]},
  {stage:'Temuan',place:'Kertas Kerja → Keluaran',route:['kerja','ti'],checks:[
    ['TEM-BUKTI','Telusuri dasar angka temuan','Cocokkan nilai menurut SPT, nilai pembanding, selisih dan lokasi bukti. Catat versi dan masa yang membentuk nilai.','Temuan, paket Coretax dan dokumen pendukung'],
    ['TEM-INDIKASI','Telaah indikasi sebelum masuk rekap','Buka cara hitung dan daftar bukti yang dibutuhkan. Simpan alasan ketika hasil pengujian menjelaskan selisih atau membuat topik tidak relevan.','Butir indikasi, rujukan sumber dan hasil klarifikasi'],
    ['TEM-GANDA','Cegah penghitungan ulang temuan yang sama','Cocokkan masa, jenis pajak dan kejadian sebelum menambahkan butir ke rekap. Periksa baris yang muncul di beberapa indeks atau keluaran.','Indeks KKP, daftar temuan dan rekap per jenis'],
    ['TEM-SEBAGIAN','Catat batas temuan dengan data sebagian','Tandai komponen yang sudah diketahui dan yang masih memerlukan bukti. Simpan nilai teramati dengan lingkup masanya.','Sumber yang berhasil digunakan dan daftar kekurangan bukti']
  ]},
  {stage:'Pembahasan dan telaah',place:'Kertas Kerja → KKP',route:['kerja','kkp'],checks:[
    ['TEL-DOKUMEN','Prioritaskan dokumen yang menutup kekurangan bukti','Hubungkan permintaan dokumen atau penjelasan dengan butir temuan. Catat batas waktu, status pemenuhan dan bagian yang belum diperoleh untuk membedakan temuan yang didukung bukti dari indikasi.','Daftar temuan, permintaan dokumen dan bukti penerimaan'],
    ['TEL-TANGGAPAN','Cocokkan tanggapan dengan butir yang dibahas','Pasangkan tanggapan dengan masa dan nilai pada butir awal. Catat bukti yang menjawab, hal yang belum jelas serta tindak lanjut.','Butir pembahasan, tanggapan dan bukti tambahan'],
    ['TEL-REVIEW','Periksa keterlacakan keputusan penelaah','Periksa indeks, nama penelaah, alasan revisi dan rujukan bukti. Cocokkan hasil akhir dengan catatan dan jejak audit.','Berkas kerja dan Review Sheet'],
    ['TEL-GABUNG','Tinjau konflik dari dua berkas kerja','Periksa dua isian pada paket dan tahun yang sama. Pilih versi yang dapat ditelusuri untuk tiap konflik, kemudian periksa keluaran setelah digabung.','Dua berkas kerja untuk satu paket dan tahun']
  ]},
  {stage:'Penghitungan',place:'Kertas Kerja → Simulasi sanksi',route:['kerja','sim'],checks:[
    ['HIT-POKOK','Cocokkan pokok dengan hasil pengujian','Salin nilai pokok menurut masa dan jenis pajak dari baris yang telah diuji. Pisahkan nilai yang dipakai sebagai asumsi simulasi.','KKP dan tabel simulasi'],
    ['HIT-BUNGA','Uji kembali parameter simulasi bunga','Cocokkan pokok, akhir masa atau tahun, tanggal awal dan tanggal rencana. Periksa keputusan tarif untuk bulan awal serta batas lama penghitungan menurut naskah yang berlaku.','Hasil uji, tanggal yang didukung bukti dan naskah tarif'],
    ['HIT-KOMPENSASI','Uji skenario pemakaian kompensasi','Catat masa penerima dan jumlah yang benar-benar digunakan menurut bukti. Cocokkan dengan rangkaian SPT dan pisahkan yang masih berupa asumsi.','Sumber masa asal dan penerima, bukti pemakaian dan simulasi',false,'Kelompok N','PPN'],
    ['HIT-REKAP','Rekonsiliasi hasil simulasi dan KKA','Pasangkan tiap baris simulasi dengan pokok hasil uji. Periksa penyajian pokok, sanksi dan skenario sesuai kolom pada keluaran.','Excel simulasi, KKP dan KKA']
  ]},
  {stage:'Mutu dan dokumentasi',place:'Muat paket → Rincian mutu data',route:['muat','mutu'],checks:[
    ['MUT-INTEGRITAS','Periksa hasil pemeriksaan integritas','Buka hasil pemeriksaan jumlah berkas dan sidik jari. Catat ketidaksesuaian pada paket serta sumber yang masih perlu dicek ulang.','Daftar isi dan hasil pemeriksaan paket',true],
    ['MUT-NOL','Bedakan angka nol, kosong dan belum lengkap','Buka isian asal untuk angka penting. Catat nol yang dinyatakan sumber, bagian kosong yang terverifikasi dan bagian yang belum diperoleh.','Isian sumber, lampiran dan catatan cakupan perpajakan',true],
    ['MUT-MATA-UANG','Periksa satuan sebelum membaca subtotal','Pisahkan nilai menurut mata uang dan satuan yang tertera. Bandingkan subtotal hanya ketika cakupan, ukuran dan mata uangnya sepadan.','Kolom angka dan satuan pada paket',true],
    ['MUT-EKSPOR','Cocokkan keluaran dengan cakupan saringan','Periksa tahun, versi, pencarian dan jumlah baris sebelum mengarsipkan Excel. Cocokkan beberapa angka ke tabel serta simpan berkas sumber bersama rujukan.','Tampilan pemutar dan hasil ekspor'],
    ['MUT-JEJAK','Periksa ulang jejak angka dari laporan ke sumber','Ambil beberapa nilai pada laporan. Buka rujukan sampai masa, versi, lampiran atau dokumen, lalu catat angka yang belum dapat dilacak.','Laporan, KKP, paket dan dokumen kerja']
  ]}
];

export function compileProgramGroups(input){
  return input.flatMap(({stage,tax='Lintas jenis',place,route,checks})=>checks.map(
    ([code,title,check,data,coretaxOnly=false,index='',taxOverride=tax,comparisonCodes=[]])=>
      ({code,title,tax:taxOverride,stage,check,data,place,route,coretaxOnly,index,comparisonCodes})
  ));
}

export const workflowPrograms=compileProgramGroups(groups);
