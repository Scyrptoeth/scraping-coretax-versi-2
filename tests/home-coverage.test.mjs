import assert from 'node:assert/strict';
import test from 'node:test';
import {finishHomeTable,homeDigest,homeRowStamp,homeTableSections} from '../extension/app-home-coverage.js';
import {homeGroupUpdate,linkedSource,readSourcePages} from '../extension/app-home-sources.js';

const owner='0000000000000017',columns=['Uraian'];
const context=await homeDigest([owner,'daftar simulasi']);

test('a previously observed draft page is usable only for the same taxpayer and source',()=>{
  const base='https://coretax.intranet.pajak.go.id/returnsheets/id-ID/';
  const id='00000000-0000-4000-8000-000000000017';
  const submitted=base+'submitted-returnsheets/'+id,draft=base+'not-submitted-returnsheets/'+id;
  assert.equal(linkedSource('sptbelum',[],submitted,draft),draft);
  assert.equal(linkedSource('sptarsip',[],submitted,draft),null);
  for(const invalid of [draft.slice(0,-1)+'8',draft+'?filter=1',submitted,draft.replace('https://','http://')])
    assert.equal(linkedSource('sptbelum',[],submitted,invalid),null);
});

test('automatic source pagination rereads a changed page before advancing and retaining it',async()=>{
  const table={index:0,tableId:'simulasi',title:'Dokumen',labels:columns};
  let page=1,caption='Memuat',moves=0,updates=0;
  const progress=[];
  const run=async(id,fn,request)=>{
    if(request===null)return [table];
    if(request.homeRead.move&&caption==='Memuat'){
      caption='Dokumen pertama';
      return {stalePage:true};
    }
    if(request.homeRead.move){
      page=2;caption='Dokumen kedua';moves++;
      return {moved:true};
    }
    if(page===2&&updates++===0)return {rows:[{Uraian:'Memuat ulang'}],pageNumber:null,range:null,
      filterHash:'tanpa-filter',stamp:'paginasi sedang diperbarui'};
    return {rows:[{Uraian:caption}],pageNumber:page,atStart:page===1,atEnd:page===2,canAdvance:page===1,
      range:{first:page,last:page,total:2},filterHash:'tanpa-filter',stamp:caption};
  };
  const source=await readSourcePages({run,id:1,table,url:'sumber simulasi',screen:()=>true,onProgress:event=>progress.push(event)});
  assert.deepEqual(source.rows,[{Uraian:'Dokumen pertama'},{Uraian:'Dokumen kedua'}]);
  assert.equal(source.complete,true);
  assert.equal(moves,1);
  assert.deepEqual(progress.filter(event=>!event.waitingFor),[{pages:1,rows:1,total:2},{pages:2,rows:2,total:2}]);
  const waiting=progress.find(event=>event.waitingFor==='next');
  assert.equal(waiting?.pages,1);
  assert.equal(waiting.rows,1);
  assert.ok(waiting.remainingMs>0&&waiting.remainingMs<=120000);
});
async function packageEntry(source,sections){
  const pages=[],evidence=[];
  for(const [name,blocks] of sections){
    const rows=blocks.flat().map(Uraian=>source==='jenispajak'?{Uraian,'Kelompok pendaftaran':name}:{Uraian});
    const trace=[];
    let offset=0;
    for(const block of blocks){
      const next=offset+block.length;
      trace.push({dari:rows.length?offset+1:0,sampai:next,total:rows.length,filterAktif:false,sidikBaris:await homeRowStamp(rows.slice(offset,next),columns)});
      offset=next;
    }
    pages.push({Payload:{Data:rows,...(!rows.length?{TotalRecords:0}:{})}});
    evidence.push({metode:'Dari beranda Coretax',baris:rows.length,pencocokan:{columns,morePagesAvailable:false,nolPadaSumber:!rows.length,
      dariBeranda:{bagian:name,barisSumber:rows.length,jumlahHalaman:blocks.length,rentangUtuh:true,filterAktif:false,totalTampilan:rows.length,
        kosongPadaSumber:!rows.length,buktiTabel:{versi:1,sumber:source,npwp:owner,konteksWp:context,halaman:trace}}}});
  }
  return {cap:{sumber:source,konteks:{npwp:owner},catatan:[],lengkap:false,baris:pages.reduce((n,p)=>n+p.Payload.Data.length,0),halamanSumber:evidence},pages};
}
test('hanya satu WP dan setiap bagian Alamat/TKU yang utuh dapat digabung sebagai data lengkap',async()=>{
  const sets=[['Alamat',[['A'],['B']]],['Tempat Kegiatan Usaha/Sub Unit',[['Z']]]];
  const entry=await packageEntry('alamat',sets);
  await finishHomeTable(entry);
  assert.equal(entry.cap.lengkap,true);assert.equal(entry.cap.total,3);
  for(const invalidate of [
    e=>{e.cap.halamanSumber[1].pencocokan.dariBeranda.buktiTabel.npwp='0000000000000021';},
    e=>{e.cap.halamanSumber[1].pencocokan.dariBeranda.buktiTabel.konteksWp='0'.repeat(64);},
    e=>{e.cap.halamanSumber.pop();e.pages.pop();e.cap.baris=2;},
    e=>{e.cap.halamanSumber[0].pencocokan.dariBeranda.filterAktif=true;},
    e=>{e.cap.halamanSumber[0].pencocokan.dariBeranda.buktiTabel.halaman[1].dari=3;},
    e=>{e.pages[0].Payload.Data[0].Uraian='data berbeda';},
    e=>{e.cap.halamanSumber[1].pencocokan.dariBeranda.bagian='Alamat';},
    e=>{e.cap.halamanSumber[0].pencocokan.morePagesAvailable=true;}
  ]){
    const changed=structuredClone(entry);invalidate(changed);await finishHomeTable(changed);
    assert.equal(changed.cap.lengkap,false);assert.equal(changed.cap.total,null);
  }
});
test('nol eksplisit dan kelima kelompok pendaftaran diverifikasi secara terpisah',async()=>{
  const empty=await packageEntry('pbb',[[homeTableSections('pbb')[0],[[]]]]);
  await finishHomeTable(empty);assert.equal(empty.cap.lengkap,true);assert.equal(empty.cap.total,0);
  delete empty.pages[0].Payload.TotalRecords;await finishHomeTable(empty);assert.equal(empty.cap.lengkap,false);
  const status=homeTableSections('jenispajak');
  const all=await packageEntry('jenispajak',status.map((label,i)=>[label,i===1?[['A']]:[[]]]));
  await finishHomeTable(all);assert.equal(all.cap.lengkap,true);assert.equal(all.cap.total,1);
  all.pages[1].Payload.Data[0]['Kelompok pendaftaran']='Status berbeda';await finishHomeTable(all);assert.equal(all.cap.lengkap,false);
  const one=await packageEntry('jenispajak',[[status[1],[['A']]]]);await finishHomeTable(one);assert.equal(one.cap.lengkap,false);
});
test('formulir, subtotal, dan potongan yang mengulang baris pada halaman berikutnya tidak disahkan sebagai tabel lengkap',async()=>{
  const repeated=await packageEntry('klu',[[homeTableSections('klu')[0],[['A','B'],['B','C']]]]);
  await finishHomeTable(repeated);assert.equal(repeated.cap.lengkap,false);
  for(const source of ['info','bbtotal','bbsaldo','login']){
    const form=await packageEntry(source,[[source,[['A']]]]);await finishHomeTable(form);assert.equal(form.cap.lengkap,false);
  }
});

test('monthly ledger coverage uses the confirmed month, filter, pagination and stored rows',async()=>{
  const e=await packageEntry('bb',[['Buku besar per masa',[['A'],['B']]]]);
  e.path='bukubesar/2025-01.json';
  Object.assign(e.cap.konteks,{tahun:2025,masa:1});
  const h=e.cap.halamanSumber[0],home=h.pencocokan.dariBeranda;
  Object.assign(home,{masa:'2025-01',kodeMasa:'01012025',transaksiDibatalkan:'No',filterLain:false,lingkupMasaTerkonfirmasi:true,
    barisMasaBelumDikonfirmasi:0,masaTidakDikenali:0,diLuarPeriode:0,filterAktif:true});
  for(const p of home.buktiTabel.halaman)p.filterAktif=true;
  h.pemilihanBukuBesar={jenis:'rincian',ikutkanBatal:false,filterPembatalanSumber:'aktif',filterLainPadaSumber:false,
    cakupanOpsi:'sesuai',barisSumber:2,barisTersimpan:2,tidakDiketahui:0,konflikStatus:0,batalDilewati:0};
  await finishHomeTable(e);
  assert.equal(e.cap.lengkap,true);
  assert.equal(e.cap.total,2);
  for(const mutate of [
    (input,scope)=>{scope.filterLain=true;},
    (input,scope)=>{scope.barisMasaBelumDikonfirmasi=1;},
    input=>{input.path='bukubesar/2025-02.json';},
    input=>{input.pages[0].Payload.Data[0].Uraian='Berubah';},
    input=>{input.cap.halamanSumber[0].pemilihanBukuBesar.konflikStatus=1;},
    input=>{input.cap.sumberSalinanIdentik=[{pemilihanBukuBesar:{ikutkanBatal:true}}];},
    (input,scope)=>{scope.buktiTabel.halaman[1].dari=3;}
  ]){
    const incomplete=structuredClone(e);
    mutate(incomplete,incomplete.cap.halamanSumber[0].pencocokan.dariBeranda);
    await finishHomeTable(incomplete);
    assert.equal(incomplete.cap.lengkap,false);
    assert.equal(incomplete.cap.total,null);
  }
});

test('a proved complete ledger range can recover missing rows before the prior partial capture',()=>{
  const scope={kodeMasa:'01012025',filterAktif:true,transaksiDibatalkan:'No',filterLain:false};
  const row=Uraian=>({Uraian}),retained=[row('B'),row('C')],all=[row('A'),...retained];
  const before=[{page:{Payload:{Data:retained}},proof:{dariBeranda:{...scope,rentangUtuh:false}}}];
  const after={morePagesAvailable:false,dariBeranda:{...scope,rentangUtuh:true,lingkupMasaTerkonfirmasi:true,
    buktiTabel:{sumber:'bb'},barisSumber:3,totalTampilan:3,barisMasaBelumDikonfirmasi:0,masaTidakDikenali:0,diLuarPeriode:0}};
  assert.equal(homeGroupUpdate(before,all,after),'replace');
  assert.equal(homeGroupUpdate(before,[row('A'),row('A'),row('C')],after),'conflict');
  assert.equal(homeGroupUpdate(before,all,{...after,dariBeranda:{...after.dariBeranda,transaksiDibatalkan:'Yes'}}),'conflict');
  const sameRows={...after,dariBeranda:{...after.dariBeranda,barisSumber:2,totalTampilan:2}};
  assert.equal(homeGroupUpdate(before,retained.toReversed(),sameRows),'replace');
  const legacy=structuredClone(before);
  Object.assign(legacy[0].proof.dariBeranda,{rentangUtuh:true,barisSumber:3,filterAktif:false});
  assert.equal(homeGroupUpdate(legacy,all,after),'replace');
  const otherFilter={...after,dariBeranda:{...after.dariBeranda,filterLain:true}};
  assert.equal(homeGroupUpdate(legacy,all,otherFilter),'conflict');
  const partial={...after,dariBeranda:{...after.dariBeranda,masaTidakDikenali:1}};
  assert.equal(homeGroupUpdate(legacy,all,partial),'conflict');
});

test('equal filtered and overall balances require matching complete detail before certification',async()=>{
  const source={Debit:'-30',Kredit:'50','Debit Tersisa':'0','Kredit Tersisa':'0',Saldo:'20'};
  const rows=['Total','Filtered'].map(Key=>({Key,...source})),columns=Object.keys(rows[0]);
  const selection={ikutkanBatal:false,filterLainPadaSumber:false,filterPembatalanSumber:'aktif',cakupanOpsi:'sesuai',
    barisSumber:2,barisTersimpan:2,konflikStatus:0,batalDilewati:0};
  const period={npwp:owner,tahun:2025,masa:1};
  const detail={path:'bukubesar/2025-01.json',cap:{lengkap:true,total:2,baris:2,konteks:period,
    halamanSumber:[{pemilihanBukuBesar:{...selection,jenis:'rincian'}}]},
    pages:[{Payload:{Data:[{Amount:50,AmountLeft:0},{Amount:-30,AmountLeft:0}]}}]};
  const summary={path:'bukubesar-total/2025-01.json',pages:[{Payload:{Data:rows}}],
    cap:{sumber:'bbtotal',baris:2,lengkap:false,catatan:[],konteks:{...period,totalOf:detail.path},
      halamanSumber:[{metode:'Dari beranda Coretax',baris:2,pemilihanBukuBesar:{...selection,jenis:'total'},
        pencocokan:{columns,morePagesAvailable:false,dariBeranda:{kodeMasa:'01012025',lingkupMasaTerkonfirmasi:true,
          transaksiDibatalkan:'No',filterLain:false,barisMasaBelumDikonfirmasi:0,masaTidakDikenali:0,diLuarPeriode:0,barisSumber:2,
          buktiRingkasan:{versi:1,npwp:owner,konteksWp:context,sidikBaris:await homeRowStamp(rows,columns)}}}}]}};
  await finishHomeTable(summary);
  assert.equal(summary.cap.lengkap,false);
  assert.equal(summary.pages[0].Payload.Data.length,2);
  assert.ok(summary.cap.catatan.some(note=>note.includes('sama dengan baris Total')));
  await finishHomeTable(summary,detail);
  assert.equal(summary.cap.lengkap,true);
  assert.equal(summary.cap.total,2);
  detail.pages[0].Payload.Data[0].Amount=40;
  await finishHomeTable(summary,detail);
  assert.equal(summary.cap.lengkap,false);
  assert.equal(summary.cap.total,null);
});
