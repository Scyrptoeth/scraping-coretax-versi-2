import {probisPrograms,publicGuide} from '../probis-guide.js';
import {kbli} from '../catalog-data.js';
import {lookupKbliCorrespondence} from '../kbli-correspondence.js';
import {kluZ} from '../klu-z.js';
import {specialProbisCodeHint,specialProbisProfiles} from '../probis-special-catalog.js';

const labels={
  'PB-PANEN':'Kehutanan dan perikanan',
  'PB-ANGKUT':'Pertambangan dan penggalian',
  'PB-PRODUKSI':'Industri pengolahan',
  'PB-TERMIN':'Konstruksi',
  'PB-PENJUALAN':'Perdagangan',
  'PB-LAYANAN':'Angkutan dan pergudangan',
  'PB-RESERVASI':'Akomodasi dan makan minum',
  'PB-JASA':'Jasa keuangan',
  'PB-TRANSAKSI':'Kegiatan lain'
};

const bpsPaddy={
  title:'Luas panen, produktivitas dan produksi padi menurut provinsi · BPS',
  url:'https://www.bps.go.id/id/statistics-table/3/WmpaNk1YbGFjR0pOUjBKYWFIQlBSU3MwVHpOVWR6MDkjMw%3D%3D/luas-panen--produktivitas--dan-produksi-padi-menurut-provinsi--2024.html',
  note:'Pembanding ini khusus padi. Sesuaikan wilayah, satuan dan tahun sebelum membandingkan data.'
};
const agriculturalVat=[
  {title:'PMK 64/PMK.03/2022',url:'https://pajak.go.id/index.php/id/peraturan/pajak-pertambahan-nilai-atas-penyerahan-barang-hasil-pertanian-tertentu',
    use:'Periksa komoditas dalam lampiran, status PKP, dan perlakuan PPN pada tanggal penyerahan.'},
  {title:'PMK 11 Tahun 2025 dan perubahan',url:'https://jdih.kemenkeu.go.id/dok/pmk-11-tahun-2025/files',
    use:'Telusuri ketentuan besaran tertentu yang berlaku untuk transaksi di tahun 2025.'}
];

const agricultureProfile={
  overview:'Pada usaha tanaman, petak dan kalender tanam menjadi titik awal untuk menelusuri hasil sampai terjual. Pada peternakan, gunakan daftar ternak dan catatan pergerakan populasi. Jika WP juga menawarkan jasa, cocokkan pekerjaan per kontrak dengan tagihannya.',
  stages:[
    ['Siapkan produksi','Identifikasi lahan atau kandang, bahan dan tenaga kerja yang digunakan.'],
    ['Catat hasil','Tautkan hasil ke blok panen atau kelompok ternak dan catat satuannya.'],
    ['Simpan atau kirim','Telusuri perpindahan hasil melalui catatan stok, dokumen angkut, dan bukti timbang.'],
    ['Tagih dan terima pembayaran','Cocokkan serah terima dengan tagihan, potongan dan pelunasan.']
  ],
  context:[
    ['Pihak yang terlibat','Pengelola kebun atau ternak, pekerja, penyedia jasa dan pembeli.'],
    ['Arus pembayaran','Uang muka, pembayaran setelah penimbangan dan pelunasan berdasarkan kontrak.'],
    ['Dokumen sepanjang rantai','Daftar petak atau ternak, rekap panen, kartu stok, bukti timbang dan tagihan.'],
    ['Siklus usaha','Bandingkan masa yang mewakili musim tanam atau siklus produksi yang sama.']
  ],
  volume:[
    'Tanaman · luas yang dipanen × hasil per hektare untuk komoditas, lokasi dan masa yang sebanding.',
    'Ternak · populasi yang terjual × berat rata-rata, bila transaksi dihitung berdasarkan berat.',
    'Jasa · satuan pekerjaan yang disetujui × harga sesuai kontrak.'
  ],
  risks:[
    'Selaraskan satuan ketika hasil melewati lebih dari satu titik timbang.',
    'Periksa selisih waktu antara panen, pengiriman dan terbitnya faktur.',
    'Telusuri apakah potongan mutu atau biaya angkut terpisah dari nilai penjualan.'
  ],
  benchmark:bpsPaddy,
  topics:[
    'Cocokkan komoditas dan tanggal penyerahan dengan barang serta perlakuan PPN pada dokumennya.',
    'Periksa pencatatan uang muka, pelunasan dan pemotongan dengan dokumen dari pembeli.',
    'Pisahkan transaksi penjualan barang dan pekerjaan jasa sebelum menelusuri faktur serta bukti potong.'
  ],
  rules:agriculturalVat,
  classificationHint:'Untuk kegiatan pertanian, bedakan budidaya atau peternakan dari jasa dan pengolahan.',
  leads:[
    {title:'Hasil panen keluar tanpa penjualan yang tercatat',tax:'PPh',status:'Hipotesis',
      evidence:'Rekap panen, penyesuaian stok, bukti timbang dan tagihan. Periksa pemakaian sendiri atau susut yang tercatat.'},
    {title:'Faktur menggunakan perlakuan PPN yang perlu diperiksa',tax:'PPN',status:'Rujukan resmi',
      evidence:'Cocokkan komoditas, status PKP, masa pajak dan bukti penyerahan dengan ketentuan pada masa transaksi.',source:agriculturalVat[0]},
    {title:'Jasa kena tagih tercampur dengan penjualan hasil',tax:'PPh dan PPN',status:'Hipotesis',
      evidence:'Bandingkan pekerjaan yang diterima pelanggan, dasar tagih dan faktur dalam kontrak campuran.'},
    {title:'Pelunasan menyisakan selisih dari nilai tagihan',tax:'PPh',status:'Hipotesis',
      evidence:'Susun rincian uang muka, potongan, retur dan sisa piutang berdasarkan dokumen transaksi.'}
  ],
  tests:[
    ['Rekonsiliasi hasil panen','Samakan satuan panen, mutasi stok dan penjualan per komoditas. Telusuri selisih ke susut, pemakaian sendiri atau dokumen penerimaan.'],
    ['Cocokkan timbangan pembeli','Bandingkan nomor kiriman, tanggal dan berat bersih pada catatan kirim dengan catatan pembeli.'],
    ['Lacak perubahan stok','Hitung stok awal ditambah penerimaan dikurangi pengeluaran. Cari dokumen yang menjelaskan selisih dengan stok akhir.'],
    ['Uji hasil per hektare','Bagi volume panen dengan luas yang benar-benar dipanen. Cocokkan musim, satuan dan komoditas sebelum memakai data pembanding.'],
    ['Lacak populasi ternak','Hubungkan saldo awal dan kelahiran atau pembelian dengan penjualan, kematian dan saldo akhir.'],
    ['Cocokkan tagihan dan pembayaran','Catat tagihan, uang muka, bukti potong, retur dan pelunasan per pembeli.'],
    ['Uji penyerahan barang','Ambil sampel penyerahan lalu catat tanggal, komoditas, faktur, dan rujukan aturan yang berlaku saat itu.'],
    ['Uji penyerahan jasa','Bandingkan satuan dan tarif tagihan dengan kontrak, laporan kerja dan berita acara.']
  ],
  cases:[{
    title:'Putusan MA 5413 B/PK/PJK/2024',
    url:'https://putusan3.mahkamahagung.go.id/direktori/putusan/zaf0dc8451a69d6cc020303934323131.html',
    note:'Perkara PPN, diputus 12 Desember 2024. Direktori memuat identitas dan amar. Alasan putusan belum tersedia pada halaman yang dirujuk.'
  }],
  sourceNote:'Profil pertanian memuat sumber statistik, aturan dan metadata putusan.'
};

const sectorDetails={
  '01':agricultureProfile,
  '02':{
    overview:'Pisahkan kegiatan pengelolaan kawasan, pekerjaan pemanenan dan penjualan hasil hutan. Telusuri asal hasil dari blok kerja sampai tempat penimbunan atau pembeli.',
    tests:[['Rekonsiliasi hasil hutan','Samakan jenis dan satuan. Cocokkan catatan hasil per blok, perpindahan persediaan dan dokumen angkut dengan penjualan.']]
  },
  '03':{
    overview:'Tentukan apakah WP melakukan penangkapan, pembesaran, pembenihan, atau jasa pendukung. Hubungkan hasil per perjalanan atau siklus budidaya dengan penyerahan ke pembeli.',
    tests:[['Rekonsiliasi hasil perikanan','Cocokkan hasil yang didaratkan atau dipanen, penyimpanan dingin dan penjualan menurut jenis ikan serta berat bersih.']]
  }
};

const generalProfiles=probisPrograms.map(guide=>({id:guide.code,title:labels[guide.code]||guide.title,guide}));
function classifiedProfile(edition,code,title){
  const profile={id:edition+':'+code,code,title,edition,guide:publicGuide(code)};
  for(let length=code.length;length>=2;length--){
    const detailCode=code.slice(0,length);
    const details=sectorDetails[edition+':'+detailCode]||sectorDetails[detailCode];
    if(details)return {...profile,details,detailCode};
  }
  return profile;
}
const editions=['2025','2020'];
const kbliProfiles=Object.fromEntries(editions.map(edition=>[
  edition,Object.entries(kbli[edition]).filter(([code])=>code.length>=2)
    .sort(([a],[b])=>a.localeCompare(b)).map(([code,title])=>classifiedProfile(edition,code,title))
]));
const zProfiles=Object.values(kluZ).filter(record=>record.code.length===5)
  .map(({code,title})=>classifiedProfile('KLU Z',code,title));
const profileIndex=new Map([...Object.values(kbliProfiles).flat(),...zProfiles,...specialProbisProfiles,...generalProfiles]
  .map(profile=>[profile.id,profile]));
const businessSpecialProfiles=specialProbisProfiles.filter(profile=>profile.subject==='usaha');
const personalSpecialProfiles=specialProbisProfiles.filter(profile=>profile.subject==='op');
export const defaultProbisProfile=profileIndex.get('2025:01');
export const relatedProbisProfiles=[defaultProbisProfile,...generalProfiles.filter(profile=>profile.guide.first!==null)];

export function getProbisProfile(id){
  return profileIndex.get(id);
}

export function profileForCode(code,edition,sourceTitle=''){
  if(code.startsWith('Z'))return getProbisProfile('KLU Z:'+code);
  if(editions.includes(edition))return getProbisProfile(edition+':'+code);
  const modern=getProbisProfile('2025:'+code),older=getProbisProfile('2020:'+code);
  if(!modern||!older)return modern||older;
  const sameCode=from=>{
    const {matches}=lookupKbliCorrespondence(from,code);
    return matches.length===1&&matches[0].code===code;
  };
  if(sameCode('2020')&&sameCode('2025'))return modern;
  return {id:'coretax:'+code,code,title:sourceTitle||'Kegiatan sesuai paket Coretax',guide:publicGuide(code)};
}

export function probisProfileLabel(profile){
  return [profile.code,profile.title].filter(Boolean).join(' · ');
}

export function probisProfileGroups({edition,query,matched,selected}){
  const terms=query.toLocaleLowerCase('id').trim().split(/\s+/).filter(Boolean);
  const matches=profile=>terms.every(term=>/^z?\d+$/.test(term)
    ?profile.code?.toLowerCase().startsWith(term)||
      (profile.codeHints&&(edition==='2025'?profile.codeHints.some(code=>code.startsWith(term)||term.startsWith(code)):
        specialProbisCodeHint(profile,term,edition)))
    :probisProfileLabel(profile).toLocaleLowerCase('id').includes(term));
  const seen=new Set();
  const official=kbliProfiles[edition];
  const related=matched?.edition&&matched.code?
    specialProbisProfiles.filter(profile=>specialProbisCodeHint(profile,matched.code,matched.edition)):[];
  const groups=[
    ['Sesuai acuan WP',matched?[matched]:[]],
    ['Profil khusus terkait kode WP',related],
    ['Profil khusus kegiatan usaha',businessSpecialProfiles],
    ['Profil tematik orang pribadi',personalSpecialProfiles],
    ['Golongan pokok KBLI '+edition,official.filter(profile=>profile.code.length===2)],
    ['Rincian KBLI '+edition,official.filter(profile=>profile.code.length>2&&(terms.length||profile.code.length===3))],
    ['KLU khusus orang pribadi',zProfiles]
  ];
  const results=groups.map(([label,profiles])=>[label,profiles.filter(profile=>{
    if(seen.has(profile.id)||!matches(profile))return false;
    seen.add(profile.id);
    return true;
  })]).filter(([,profiles])=>profiles.length);
  if(!terms.length&&selected&&!seen.has(selected.id))results.unshift(['Sedang ditampilkan',[selected]]);
  return results;
}
