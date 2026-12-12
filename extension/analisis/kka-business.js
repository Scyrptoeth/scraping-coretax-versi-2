import {publicGuide,validatedProbisSource} from '../probis-guide.js';
import {businessSheets,validateBusiness} from './business-work.js';
import {businessSource} from './business-source.js';

export function kkaBusinessAppendices(pkg,year,work={}){
  year=String(year);
  const source=businessSource(pkg,year);
  if(!source)return [null,null];
  const {registry,historyStatus,complete,snapshot,profileBasis,codes,historyCode,guide:registered}=source;
  const wordKlu=[
    ['Isian','Nilai','Sumber atau keterangan'],['Tahun pajak',year,''],
    ['Baris riwayat KLU terbaca',complete||registry.length?registry.length:null,historyStatus],
    ['KLU utama pada tahun pilihan',historyCode?.KLU??null,historyCode?historyCode.Uraian+' · '+historyCode['Berkas sumber']:
      codes.size>1?'Lebih dari satu kode utama tercatat dalam tahun ini.':'KLU utama pada riwayat tahun ini belum dapat dipastikan.'],
    ['KLU utama pada profil paket',snapshot?.TradeClassificationCode??null,snapshot?
      [snapshot.ActivityDescription,profileBasis,snapshot['Berkas sumber']].filter(Boolean).join(' · '):'Profil belum memuat KLU utama yang bisa diperiksa.']
  ];
  const business=validateBusiness(work.business),reference=business.reference;
  if(reference)wordKlu.push(['Acuan petugas',reference.code,'Edisi '+reference.edition]);
  if(business.activity)wordKlu.push(['Uji kegiatan tersimpan',String(Number(year)-1),business.activity.evidence]);
  const requests=(work.indexDocuments||[]).filter(d=>{
    if(!d.probis)return false;
    try{validatedProbisSource(d.probis,year);return true;}catch{return false;}
  });
  const [guideSheet,testSheet]=businessSheets(pkg,year,{business,indexDocuments:requests},source);
  const selected=reference?[reference.code,'Pilihan petugas · '+reference.edition]:registered?[registered.code,registered.basis]:null;
  const guide=selected?publicGuide(selected[0],reference?.profile):null;
  const wordProbis=[['Isian','Rincian'],['Tahun pajak',year]];
  if(guide)wordProbis.push(['KLU acuan',selected[0]],['Dasar pemilihan',selected[1]],['Prosedur',guide.code+' · '+guide.title],
    ['Alur kegiatan',guide.flow],['Langkah pengujian',guide.check]);
  else wordProbis.push(['Acuan belum tersedia','Pilih acuan kegiatan dari Probis untuk WP dan tahun ini.']);
  if(guide?.coretaxSources.length)wordProbis.push(['Sumber yang diperiksa',guide.coretaxSources.join(', ')]);
  if(guide||requests.length)wordProbis.push(['Permintaan dokumen tersimpan',requests.length]);
  for(const d of requests)wordProbis.push(['DOK.'+d.number,[d.index,d.probis.klu,d.probis.procedure,d.name,d.status,d.reference].filter(Boolean).join(' · ')]);
  const klu='L-3a KLU',probis='L-3b Probis dan Uji Data';
  const caveat='Panduan ini memuat langkah uji. Kegiatan aktual dan dokumen pendukung masih perlu dikonfirmasi.';
  const snapshotRows=snapshot?[[],['Rincian KLU pada profil paket'],
    ['Kode','Uraian Coretax','Berlaku sejak','Berlaku sampai','Berkas sumber'],
    [snapshot.TradeClassificationCode,snapshot.ActivityDescription,snapshot.ValidFrom,snapshot.ValidTo,snapshot['Berkas sumber']]]:[];
  return [
    {title:klu,rows:wordKlu,workbook:{name:klu,rows:[[klu],...wordKlu,...snapshotRows,[],...testSheet.rows]}},
    {title:probis,rows:[...wordProbis,['Keterangan',caveat]],workbook:{name:probis,rows:[[probis],[caveat],[],...guideSheet.rows]}}
  ];
}
