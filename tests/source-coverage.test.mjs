import assert from 'node:assert/strict';
import test from 'node:test';
import {createPackage,readPackage} from '../extension/archive/package.js';
import {sourceCoverage} from '../extension/archive/source-coverage.js';
import {qualityNotes} from '../extension/analisis/quality.js';
import {finishOpenTable} from '../extension/app-package-entries.js';
import {compareCaptures} from '../scripts/compare-captures.mjs';

const entry=(path,sumber,lengkap)=>({path,cap:{sumber,lengkap,baris:0},pages:[{Payload:{Data:[],TotalRecords:0}}]});
const wp={nama:'Contoh fiktif',npwp:'0000000000000001'};

test('the normal ZIP and its minutes distinguish a selected missing source from an empty captured source',async()=>{
  const entries=[entry('profil/bank.json','bank',true),entry('buku/masa.json','bb',false)];
  const pkg=await readPackage(await createPackage({meta:{wp,opsi:{sumber:['bank','bb','sptisi','sptisi']}},entries}));
  assert.equal(pkg.report.valid,true);
  const rows=sourceCoverage(pkg.manifest,pkg.entries);
  assert.deepEqual(rows.map(r=>[r['Pilihan penarik'],r['Berkas di manifest'],r['Berkas terbaca'],r['Berkas ditandai lengkap']]),
    [['Dipilih',1,1,1],['Dipilih',1,1,0],['Dipilih',0,0,0]]);
  assert.match(pkg.minutes,/Induk dan lampiran SPT: Belum ada berkas dalam paket \(0 berkas\)/);
  assert.match(pkg.minutes,/Rekening bank: Semua berkas yang tercantum terbaca \(1 berkas\)/);
});
test('older archives preserve unknown selections, declared missing files and conflicting source labels',()=>{
  const entries=[entry('source/a.json','bank',true),entry('source/b.json','info',false)];
  const manifest={files:[{path:'source/a.json'},{path:'source/b.json',sumber:'bb'},{path:'source/c.json',sumber:'sptdaftar'}]};
  const rows=sourceCoverage(manifest,entries);
  assert.ok(rows.every(r=>r['Pilihan penarik']==='Tidak tercatat'));
  assert.equal(rows[0].Sumber,'Rekening bank');
  assert.match(rows[1].Hasil,/berbeda dari manifest/);
  assert.match(rows[2].Hasil,/tidak terbaca/);
});

function visibleDirectory(data){
  const report={id:'contoh',pages:1,rows:data.length,total:data.length,fromFirst:true,toLast:true,filtered:false,note:''};
  const cap={sumber:'sptdaftar',lengkap:false,baris:data.length,total:null,konteks:{npwp:wp.npwp},catatan:[],
    halamanSumber:[{metode:'Tabel tampak',baris:data.length,klasifikasiSpt:{barisSumber:data.length,barisDilewati:0},
      pencocokan:{ownerEvidence:'Panel WP pada SPT Dilaporkan',indexScope:'Daftar SPT lintas masa',halamanDaftar:1,
        rentangDaftar:{first:data.length?1:0,last:data.length,total:data.length},daftarPratinjau:report,
        ...(!data.length?{nolPadaSumber:true}:{})}}]};
  return {path:'spt/daftar.json',cap,pages:[{Payload:{Data:data,...(!data.length?{TotalRecords:0}:{})}}]};
}
const packageDirectory=async item=>readPackage(await createPackage({meta:{wp,opsi:{sumber:['sptdaftar']}},entries:[item]}));

test('full directory evidence repairs the source summary for old ZIPs and certifies newly captured tables',async()=>{
  const full=visibleDirectory([{'ID SPT':'UJI-1'}]);
  const previous=await packageDirectory(full);
  assert.equal(previous.entries[0].cap.lengkap,false);
  assert.match(previous.minutes,/Berkas ditandai belum lengkap: 1/);
  assert.equal(sourceCoverage(previous.manifest,previous.entries,previous.report.valid)[0].Hasil,'Tampilan utuh · 1 halaman, 1 baris');
  assert.match(previous.minutes,/Daftar SPT dilaporkan: Tampilan utuh · 1 halaman, 1 baris/);
  assert.equal(qualityNotes(previous).some(row=>row.Sumber===full.path&&row.Tingkat==='Peringatan'),false);
  assert.equal(compareCaptures(previous,previous).cakupanTarikan.pembanding.perSumber[0].tampilanUtuh,1);
  assert.equal(sourceCoverage(previous.manifest,previous.entries)[0].Hasil,'Berkas tersedia, periksa kelengkapan');
  for(const [item,status] of [[full,'Tampilan utuh · 1 halaman, 1 baris'],[visibleDirectory([]),'Nol baris terkonfirmasi']]){
    finishOpenTable(item);
    const next=await packageDirectory(item);
    assert.equal(next.report.valid,true);
    assert.equal(next.entries[0].cap.lengkap,true);
    assert.equal(next.entries[0].cap.total,item.cap.baris);
    assert.equal(next.manifest.files[0].lengkap,true);
    assert.equal(next.manifest.ringkas.tidakLengkap,0);
    assert.equal(sourceCoverage(next.manifest,next.entries,next.report.valid)[0].Hasil,status);
    assert.ok(next.minutes.includes(status));
  }
});

test('a source filter, omitted rows and missing empty-table evidence withhold directory certification',async()=>{
  const mutations=[
    item=>{item.cap.halamanSumber[0].pencocokan.daftarPratinjau.filtered=true;},
    item=>{item.cap.halamanSumber[0].klasifikasiSpt.barisDilewati=1;},
    item=>{delete item.cap.halamanSumber[0].pencocokan.nolPadaSumber;},
    item=>{item.cap.halamanSumber[0].pencocokan.morePagesAvailable=true;}
  ];
  for(const mutate of mutations){
    const item=visibleDirectory([]);
    mutate(item);finishOpenTable(item);
    const pkg=await packageDirectory(item);
    assert.equal(pkg.entries[0].cap.lengkap,false);
    assert.equal(sourceCoverage(pkg.manifest,pkg.entries,pkg.report.valid)[0].Hasil,'Berkas tersedia, periksa kelengkapan');
    assert.ok(qualityNotes(pkg).some(row=>row.Pemeriksaan==='Cakupan sumber'&&row.Tingkat==='Peringatan'));
    assert.equal(compareCaptures(pkg,pkg).cakupanTarikan.pembanding.perSumber[0].tampilanUtuh,0);
  }
});
