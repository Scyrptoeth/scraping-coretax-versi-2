import assert from 'node:assert/strict';
import test from 'node:test';
import {homeDigest,homeRowStamp} from '../extension/app-home-coverage.js';
import {appendPackageEntry} from '../extension/app-package-entries.js';
import {seedZipSources} from '../extension/app-zip-source-seed.js';
import {selectLedgerRows} from '../extension/ledger-status.js';

const wp='0000000000000017',period='2025-01 s.d. 2025-02',scope={wp,period};
const date='2025-03-01T00:00:00Z',hash='0'.repeat(64);
const ownerContext=await homeDigest([wp,'/returnsheets/id-ID/submitted-returnsheets/wp-fiktif']);
const options={
  periode:{from:{y:2025,m:1},to:{y:2025,m:2}},jenisSpt:['VAT_VATR'],
  sumber:['alamat','bank','sptarsip','bb','bbtotal','bplawan'],bbBatal:false
};

function record(groups){
  return {meta:{wp:{npwp:wp},periode:period,dibuat:date},manifestHash:hash,entries:[...groups.values()]};
}

async function complete(source,section,rows,{filter=false,context=ownerContext,extra={},zero=false}={}){
  const columns=Object.keys(rows[0]||{Uraian:''});
  const proof={
    columns,morePagesAvailable:false,...(zero?{nolPadaSumber:true}:{}),
    dariBeranda:{bagian:section,jumlahHalaman:1,totalTampilan:rows.length,barisSumber:rows.length,
      rentangUtuh:true,filterAktif:filter,kosongPadaSumber:zero,
      buktiTabel:{versi:1,sumber:source,npwp:wp,konteksWp:context,
        halaman:[{dari:zero?0:1,sampai:rows.length,total:rows.length,filterAktif:filter,sidikBaris:await homeRowStamp(rows,columns)}]},
      ...extra}
  };
  const page={Payload:{Data:rows,...(zero?{TotalRecords:0}:{})}};
  return {id:crypto.randomUUID(),wp,period,source,spt:'',proof,page,rows:rows.length,total:zero?0:null,
    name:section,origin:'Dari beranda Coretax'};
}

function append(groups,item){
  return appendPackageEntry(groups,item,wp);
}

test('ZIP seeds verified profile sections and explicit zero without trusting an overall completeness flag',async()=>{
  const groups=new Map();
  const address=await complete('alamat','Alamat',[{Uraian:'Alamat fiktif'}]);
  const business=await complete('alamat','Tempat Kegiatan Usaha/Sub Unit',[{Uraian:'Lokasi fiktif'}]);
  business.proof.dariBeranda.rentangUtuh=false;
  const zero=await complete('bank','Rekening bank',[],{zero:true});
  append(groups,address);
  append(groups,business).cap.lengkap=true;
  append(groups,zero);
  append(groups,await complete('sptarsip','Daftar SPT diarsipkan',[{Uraian:'Daftar dapat berubah'}]));
  const archive=record(groups);
  const seeded=await seedZipSources(archive,scope,options,ownerContext);
  assert.deepEqual(seeded.map(item=>[item.source,item.rows]),[['alamat',1],['bank',0]]);
  assert.deepEqual(seeded[0].proof.hasilSebelumnya,{berkas:'profil/alamat.json',halaman:1,waktu:date,shaManifest:hash});
  assert.deepEqual(await seedZipSources(archive,scope,options,'1'.repeat(64)),[]);
  assert.deepEqual(await seedZipSources(archive,{...scope,period:'2025-02 s.d. 2025-02'},options,ownerContext),[]);
  assert.deepEqual(await seedZipSources(archive,scope,{...options,sumber:['bb']},ownerContext),[]);
});

test('ZIP does not seed a duplicate section, corrupted page or a mismatched owner',async()=>{
  const groups=new Map();
  append(groups,await complete('alamat','Alamat',[{Uraian:'Alamat pertama'}]));
  append(groups,await complete('alamat','Alamat',[{Uraian:'Alamat kedua'}]));
  append(groups,await complete('bank','Rekening bank',[{Uraian:'Rekening fiktif'}])).pages[0].Payload.Data[0].Uraian='Berubah';
  append(groups,await complete('alamat','Tempat Kegiatan Usaha/Sub Unit',[{NPWP:'0000000000000028'}]));
  const malformed=await complete('klu','Klasifikasi lapangan usaha',[{Uraian:'Usaha fiktif'}]);
  malformed.proof.dariBeranda.buktiTabel.halaman=[null];
  append(groups,malformed);
  append(groups,await complete('pihak','Pihak terkait',[{Uraian:'Pihak fiktif'}]));
  const seeded=await seedZipSources(record(groups),scope,{...options,sumber:[...options.sumber,'klu','pihak']},ownerContext);
  assert.deepEqual(seeded.map(item=>item.source),['pihak']);
});

test('ZIP accepts a matching complete ledger month and withholding report, and leaves other months and filters for a new read',async()=>{
  const groups=new Map();
  const ledgerProof={masa:'2025-01',kodeMasa:'01012025',lingkupMasaTerkonfirmasi:true,filterLain:false,
    barisMasaBelumDikonfirmasi:0,diLuarPeriode:0,masaTidakDikenali:0,transaksiDibatalkan:'No'};
  const detail=await complete('bb','Buku besar per masa',[{PeriodCode:'01012025',Amount:75,IsCancelled:false}],
    {filter:true,extra:ledgerProof});
  const summaryRows=[{Key:'Filtered',Debit:'0',Kredit:'75','Debit Tersisa':'0','Kredit Tersisa':'0',Saldo:'75'}];
  const summary=await complete('bbtotal','Total pembanding buku besar',summaryRows,{filter:true,extra:ledgerProof});
  delete summary.proof.dariBeranda.buktiTabel;
  summary.proof.dariBeranda.buktiRingkasan={versi:1,npwp:wp,konteksWp:ownerContext,sidikBaris:await homeRowStamp(summaryRows,summary.proof.columns)};
  append(groups,selectLedgerRows(detail,false));
  append(groups,selectLedgerRows(summary,false));
  const outside=await complete('bb','Buku besar per masa',[{PeriodCode:'03032025',Amount:12,IsCancelled:false}],
    {filter:true,extra:{...ledgerProof,masa:'2025-03',kodeMasa:'03032025'}});
  append(groups,selectLedgerRows(outside,false));
  const inverted=await complete('bb','Buku besar per masa',[{PeriodCode:'02012025',Amount:13,IsCancelled:false}],
    {filter:true,extra:{...ledgerProof,kodeMasa:'02012025'}});
  append(groups,selectLedgerRows(inverted,false));
  append(groups,await complete('bplawan','Laporan bukti potong yang diterima',[{'NPWP Penerima Penghasilan':wp,'Masa Pajak':'01012025'}],
    {context:await homeDigest([wp,'2025','BPPU']),extra:{buktiPotong:{tahun:'2025',jenis:'BPPU'}}}));
  const archive=record(groups);
  assert.deepEqual((await seedZipSources(archive,scope,options,ownerContext)).map(item=>item.source),['bb','bplawan','bbtotal']);
  assert.deepEqual((await seedZipSources(archive,scope,{...options,bbBatal:true},ownerContext)).map(item=>item.source),['bplawan']);
  groups.get('bukubesar/2025-01.json').cap.sumberSalinanIdentik=[{pemilihanBukuBesar:{ikutkanBatal:true}}];
  assert.deepEqual((await seedZipSources(archive,scope,options,ownerContext)).map(item=>item.source),['bplawan','bbtotal']);
});
