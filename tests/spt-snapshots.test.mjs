import test from 'node:test';
import assert from 'node:assert/strict';
import {completeView,matchesResumedSptPage,queuedSptEvidence,stageSptSource,finishSptSources} from '../extension/app-spt-snapshots.js';

const wp='0000000000000001',canonical='spt/PPN/2025-01/p00_DEMO/a1.json';
const row=(value,extra={})=>({'ID SPT':'DEMO','Masa Pajak':'2025-01',Pembetulan:0,'Bagian SPT':'A1',Nilai:value,...extra});
function input(id,rows,extra={}) {
  const page=extra.page || {Payload:{Data:rows}};
  return {wp,id,name:id+'.json',spt:'VAT_VATR',source:'sptisi',origin:'Ekspor lokal',total:page.Payload.TotalRecords??null,
    rows:rows.length,page,...extra};
}
function pack(items,dedupe=true) {
  const sections=new Map(),groups=new Map(),checks=[];
  for(const item of items)assert.equal(stageSptSource(sections,item,wp),true);
  finishSptSources(sections,groups,checks,dedupe);
  return {groups,checks,primary:groups.get(canonical)};
}
test('a matching total can select a containing export; a reported total never certifies an entire SPT',()=>{
  const a=row(12),b=row(13);
  const explicit=rows=>input('native',rows,{page:{IsSuccessful:true,Payload:{Data:rows,TotalRecords:rows.length}}});
  const selected=pack([input('partial',[a]),explicit([a,b])]);
  assert.equal(selected.primary.cap.asal,'native.json');assert.equal(selected.primary.cap.lengkap,false);
  assert.match(selected.primary.cap.cuplikanSpt.alasan,/mencakup seluruh baris/);
  const conflict=pack([input('ambiguous',[a,a]),explicit([a,b])]);
  assert.equal(conflict.primary.cap.asal,'ambiguous.json');
  assert.match(conflict.primary.cap.cuplikanSpt.alasan,/belum sejalan/);
  const merelyLarger=pack([input('old',[a]),input('large',[a,b])]);
  assert.equal(merelyLarger.primary.cap.asal,'old.json');
  const later=explicit([a,b]);later.page.Payload.Index=1;
  assert.equal(pack([input('old',[a]),later]).primary.cap.asal,'old.json');
});
test('only one verified paginator pass appends pages; independent or interrupted passes are evidence files',()=>{
  const page=(run,number,values,legacy=false)=>input(run+'-'+number,values.map(v=>row(v)),{origin:'Tabel tampak',
    name:'Daftar faktur · halaman pengambilan '+number,proof:{columns:['Nilai'],owner:['NPWP'],period:['Masa Pajak'],
      ...(legacy?{}:{urutan:{id:run,halaman:number}})}});
  for(const legacy of [false,true]) {
    const {primary,groups}=pack([page('one',1,[1],legacy),page('one',2,[2],legacy),page('two',1,[1],legacy),page('two',2,[3],legacy)]);
    assert.equal(groups.size,2);assert.equal(primary.pages.length,2);assert.equal(primary.cap.baris,2);
    const [alternate]=primary.cap.cuplikanSpt.pembanding;
    assert.deepEqual(groups.get(alternate).pages.flatMap(p=>p.Payload.Data.map(r=>r.Nilai)),[1,3]);
  }
  assert.equal(pack([page('one',1,[1]),page('one',3,[2])]).groups.size,2);
});
test('identical rows retain source provenance and different revisions remain separate',()=>{
  const a=row(12),b=row(15,{Pembetulan:1});
  const {groups,primary,checks}=pack([input('one',[a]),input('copy',[a]),input('amended',[b])]);
  assert.equal(groups.size,2);assert.equal(checks.length,0);assert.deepEqual(primary.cap.sumberSalinanIdentik.map(x=>x.asal),['copy.json']);
  assert.equal(groups.get('spt/PPN/2025-01/p01_DEMO/a1.json').pages.length,1);
});

test('numbered view evidence certifies only continuous ranges with one consistent row count',()=>{
  const sample={cap:{konteks:{cuplikanTampilan:true},halamanSumber:[1,2].map((number,i)=>({metode:'Tabel tampak',total:2,
    pencocokan:{awalTampilan:i===0,akhirTampilan:i===1,urutan:{id:'uji',halaman:number},rentangTampilan:{first:number,last:number,total:2}}}))},
    pages:[{Payload:{Data:[row(1)]}},{Payload:{Data:[row(2)]}}]};
  assert.equal(completeView(sample),true);
  for(const patch of [
    e=>e.cap.halamanSumber[1].pencocokan.rentangTampilan.first=1,
    e=>e.cap.halamanSumber[1].pencocokan.rentangTampilan.total=3,
    e=>delete e.cap.halamanSumber[1].pencocokan.rentangTampilan,
    e=>e.cap.halamanSumber[1].total=1,
    e=>e.pages[1].Payload.Data.push(row(3))
  ]){
    const modified=structuredClone(sample);patch(modified);
    assert.equal(completeView(modified),false);
  }
  for(const observation of sample.cap.halamanSumber)delete observation.pencocokan.rentangTampilan;
  assert.equal(completeView(sample),true);
});

test('resume matches legacy rows but rejects a changed displayed range even if its visible rows are identical',()=>{
  const page={Payload:{Data:[row(7)]}},detailProof={recordId:'DEMO',part:'a1'};
  const proof={urutan:{id:'uji',halaman:1},awalTampilan:true,morePagesAvailable:true,columns:['Nilai']};
  const fresh={detailProof,proof:{...proof,rentangTampilan:{first:1,last:1,total:3}}};
  assert.equal(matchesResumedSptPage({detailProof,proof,page},fresh,page),true);
  assert.equal(matchesResumedSptPage({detailProof,proof:{...proof,rentangTampilan:{first:1,last:1,total:4}},page},fresh,page),false);
});

test('a richer VAT main-form snapshot can replace labels alone while conflicting evidence stays separate',()=>{
  const caption='Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)';
  const label={Tabel:1,Baris:1,Kolom:2,'Isian pada formulir':caption};
  const nominal=(value,measure='Harga Jual (Rupiah)')=>({Tabel:'Isian berlabel',Baris:2,Kolom:caption+' · '+measure,'Isian pada formulir':value});
  const detailProof={recordId:'DEMO',receipt:'BPE-FIKTIF',period:'2025-01',revision:0,part:'induk',label:'Induk'};
  const visible=(name,rows)=>input(name,rows,{origin:'Tabel tampak',detailProof});
  const path='spt/PPN/2025-01/p00_DEMO/induk.json';
  const old=visible('label',[label]),enriched=visible('berisi-nominal',[label,nominal('100.000')]);
  const {groups}=pack([old,enriched]);
  assert.equal(groups.get(path).cap.asal,'berisi-nominal.json');
  assert.equal(groups.get(path).cap.lengkap,false);
  assert.match(groups.get(path).cap.cuplikanSpt.alasan,/nominal yang berlabel/);
  const [alternate]=groups.get(path).cap.cuplikanSpt.pembanding;
  assert.deepEqual(groups.get(alternate).pages[0].Payload.Data,[label]);
  const unsupported=visible('tidak-cocok',[label,nominal('100.000','PPnBM')]);
  assert.equal(pack([old,unsupported]).groups.get(path).cap.asal,'label.json');
  const disagree=visible('berbeda',[label,nominal('200.000'),{...nominal('0','DPP'),Baris:3}]);
  assert.equal(pack([enriched,disagree]).groups.get(path).cap.asal,'berisi-nominal.json');
});

test('older blank withholding status is rechecked and only matching evidence can improve it',()=>{
  const part='l1a',path='spt/PPH2126/2025-01/p00_DEMO/l1a.json',columns=['NOMOR BUKTI POTONG','STATUS','DPP'];
  const capture=(id,number,status,value,checked=false)=>input(id,[{'NOMOR BUKTI POTONG':'BUKTI-'+number,STATUS:status,DPP:value}],{
    spt:'ICT_WITR',origin:'Tabel tampak',detailProof:{recordId:'DEMO',period:'2025-01',revision:0,part,label:'L-I A'},
    proof:{columns,urutan:{id:id.split('-')[0],halaman:number},awalTampilan:number===1,akhirTampilan:number===2,
      ...(checked?{statusBuktiDiperiksaUlang:true}:{})}
  });
  const evidence=items=>{
    const sections=new Map();
    for(const item of items)assert.equal(stageSptSource(sections,item,wp),true);
    return queuedSptEvidence([...sections.values()][0]);
  };
  const old=[capture('lama-1',1,'',12),capture('lama-2',2,'Normal',13)];
  const fresh=[capture('baru-1',1,'Pembetulan',12,true),capture('baru-2',2,'Normal',13)];
  const stillBlank=[capture('ulang-1',1,'',12,true),capture('ulang-2',2,'Normal',13)];
  assert.equal(evidence(old).reusable,false);
  assert.equal(evidence([...old,...fresh]).reusable,true);
  assert.equal(evidence([...old,...stillBlank]).reusable,true);
  assert.equal(pack([...old,...stillBlank]).groups.get(path).cap.halamanSumber[0].pencocokan.statusBuktiDiperiksaUlang,true);
  const {groups}=pack([...old,...fresh]);
  assert.equal(groups.get(path).cap.asal,'baru-1.json');
  assert.match(groups.get(path).cap.cuplikanSpt.alasan,/status yang sebelumnya kosong/i);
  assert.equal(groups.get(groups.get(path).cap.cuplikanSpt.pembanding[0]).pages[0].Payload.Data[0].STATUS,'');
  for(const changed of [capture('baru-2',2,'Normal',125),capture('baru-2',2,'Pembetulan',13)]){
    const items=[...old,fresh[0],changed];
    assert.ok(!evidence(items).reusable);
    assert.equal(pack(items).groups.get(path).cap.asal,'lama-1.json');
  }
});

test('a mixed later L-II A1 page remains pending until its own blank statuses have been checked',()=>{
  const part='l2-a1',columns=['NOMOR BUKTI POTONG','STATUS','DPP'];
  const capture=(id,page,statuses,checked)=>input(id,statuses.map((STATUS,i)=>({
    'NOMOR BUKTI POTONG':page+'-'+i,STATUS,DPP:10+i
  })),{spt:'ICT_WITR',origin:'Tabel tampak',
    detailProof:{recordId:'FIKTIF',period:'2025-01',revision:0,part,label:'L-II A1'},
    proof:{columns,urutan:{id:id.split('-')[0],halaman:page},awalTampilan:page===1,akhirTampilan:page===2,
      ...(checked?{statusBuktiDiperiksaUlang:true}:{})}});
  const old=[capture('lama-1',1,['Normal'],false),capture('lama-2',2,['Normal',''],false)];
  const fresh=[capture('baru-1',1,['Normal'],false),capture('baru-2',2,['Normal','Pembetulan'],true)];
  const reusable=items=>{
    const sections=new Map();
    for(const item of items)assert.ok(stageSptSource(sections,item,wp));
    return queuedSptEvidence([...sections.values()][0]).reusable;
  };
  assert.equal(reusable(old),false);
  assert.equal(reusable([...old,...fresh]),true);
  const {groups}=pack([...old,...fresh]);
  const latest=groups.get('spt/PPH2126/2025-01/p00_FIKTIF/l2-a1.json');
  assert.equal(latest.pages[1].Payload.Data[1].STATUS,'Pembetulan');
  assert.equal(latest.cap.halamanSumber[0].pencocokan.statusBuktiDiperiksaUlang,undefined);
  assert.equal(latest.cap.halamanSumber[1].pencocokan.statusBuktiDiperiksaUlang,true);
});
