import test from 'node:test';
import assert from 'node:assert/strict';
import {compareCaptures} from '../scripts/compare-captures.mjs';

const wp='0000000000000017',periode={from:{y:2025,m:1},to:{y:2025,m:12}};
const bank=(path,rows)=>({path,cap:{sumber:'bank'},pages:[{Payload:{Data:rows}}]});
const pkg=(...entries)=>({entries,report:{valid:true},manifest:{wp:{npwp:wp},opsi:{periode}}});

test('the comparison pairs files by path and compares rows across page boundaries without losing duplicate, zero or blank values',()=>{
  const x={a:1,b:0},y={b:0,a:1},z={a:1,b:null};
  const ref=pkg(bank('bank/a',[x,z,x]),bank('bank/b',[x]),bank('bank/c',[x,x]),bank('bank/d',[x]),bank('bank/e',[]));
  const paged=bank('bank/a',[z]);paged.pages.push({Payload:{Data:[y,y]}});
  const miss=bank('bank/e',[]);miss.pages[0].IsSuccessful=false;
  const own=pkg(paged,bank('bank/b',[z]),bank('bank/c',[x]),bank('bank/f',[x]),miss);
  assert.deepEqual(compareCaptures(ref,own),{berkasAcuan:5,berkasPembanding:5,periodePilihan:'Sama',perSumber:[
    {sumber:'Rekening bank',hanyaAcuan:1,hanyaPembanding:1,berpasangan:4,kodeSumberBerbeda:0,responsSama:0,barisSama:1,barisBerbeda:2,barisBelumDapatDibandingkan:1}]});
});
test('the comparison identifies scope and integrity limitations and omits private paths, identities and row values',()=>{
  const entry=bank('bank/PRIVATE-DOCUMENT',['PRIVATE-ROW']);
  const ref=pkg(entry),own=pkg(structuredClone(entry));own.entries[0].cap.sumber='PRIVATE-CODE';
  own.manifest.opsi={};
  const out=compareCaptures(ref,own);assert.equal(out.periodePilihan,'Tidak dapat dipastikan');assert.equal(out.perSumber[0].kodeSumberBerbeda,1);
  assert.ok(!JSON.stringify(out).includes('PRIVATE'));assert.ok(!JSON.stringify(out).includes(wp));
  own.manifest.wp.npwp='0000000000000018';assert.throws(()=>compareCaptures(ref,own),/NPWP yang sama/);
  own.report.valid=false;assert.throws(()=>compareCaptures(ref,own),/Integritas/);
});
test('scope lists selected sources with no files, mixed completeness and explicit empty tables without revealing failure details',()=>{
  const complete=bank('bank/PRIVATE-PATH',[]);complete.cap.lengkap=true;complete.cap.total=0;
  const partial=bank('bank/partial',[{id:'PRIVATE-ROW'}]);partial.cap.lengkap=false;
  const uncertain=bank('bank/uncertain',[]);
  const reference=pkg(complete),candidate=pkg(complete,partial,uncertain);
  candidate.manifest.opsi.sumber=['bank','dokumen'];candidate.manifest.opsi.jenisSpt=['VAT_VATR'];
  candidate.manifest.gagal=[{sumber:'dokumen',path:'PRIVATE-FAILURE'}];
  const report=compareCaptures(reference,candidate);
  assert.deepEqual(report.cakupanTarikan.pembanding,{sumberDipilih:2,jenisSptDipilih:1,gagalMenurutManifest:1,perSumber:[
    {sumber:'Daftar dokumen WP',berkas:0,ditandaiLengkap:0,ditandaiSebagian:0,statusTidakTercatat:0,lengkapNolBaris:0,halaman:0},
    {sumber:'Rekening bank',berkas:3,ditandaiLengkap:1,ditandaiSebagian:1,statusTidakTercatat:1,lengkapNolBaris:1,halaman:3}
  ]});
  assert.ok(!JSON.stringify(report).includes('PRIVATE'));
});

test('duration evidence distinguishes a legacy capture, a stopped attempt and an attempt without a recorded end',()=>{
  const candidate=pkg(),selesai='2026-01-01T01:00:01Z';
  candidate.manifest.eksekusi={pembacaanCoretax:[
    {selesai,durasiMs:1500,status:'Dihentikan',tahap:[{kode:'sptisi',selesai,durasiMs:1000}]},
    {selesai,durasiMs:2500,status:'Selesai',tahap:[{kode:'sptisi',selesai,durasiMs:2000}]},
    {status:'Belum tercatat selesai',durasiMs:1500,tahap:[{kode:'cariWp',selesai,durasiMs:500},
      {kode:'sptisi',durasiMs:900}]}
  ],penyiapanHasil:{durasiMs:0}};
  assert.deepEqual(compareCaptures(pkg(),candidate).durasiTercatat,{acuan:null,pembanding:{
    jumlahUpaya:3,upayaDenganDurasi:2,pembacaanCoretaxMs:4000,penyiapanHasilMs:0,
    perTahap:[{kode:'sptisi',durasiMs:3000},{kode:'cariWp',durasiMs:500}]
  }});
  candidate.manifest.eksekusi.pembacaanCoretax.splice(0,2);
  assert.equal(compareCaptures(pkg(),candidate).durasiTercatat.pembanding.pembacaanCoretaxMs,null);
  assert.equal(compareCaptures(pkg(),pkg()).durasiTercatat,undefined);
});

test('submitted SPT rows match across native and visible columns while retaining duplicates and unrecognized types',()=>{
  const entry=rows=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar'},pages:[{Payload:{Data:rows}}]});
  const native={ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Normal',BpsNo:'0001'};
  const visible={'Jenis Surat Pemberitahuan Pajak':'SPT Masa PPN','Masa Pajak':'Januari 2025',
    'Model SPT':'Normal','Nomor Bukti Penerimaan':'0001'};
  const ref=pkg(entry([native,native,{...native,ReturnSheetTypeCode:'OTHER'}]));
  const own=pkg(entry([visible,{...visible,'Model SPT':'Pembetulan 1'},
    {...visible,'Jenis Surat Pemberitahuan Pajak':'Jenis lainnya'}]));
  Object.assign(ref.manifest.opsi,{sumber:['sptdaftar','bank'],jenisSpt:['VAT_VATR']});
  Object.assign(own.manifest.opsi,{sumber:['bank','sptdaftar'],jenisSpt:['VAT_VATR','ICT_WITR']});
  const result=compareCaptures(ref,own),source=result.perSumber[0];
  assert.equal(result.sumberPilihan,'Sama');
  assert.equal(result.jenisSptPilihan,'Berbeda');
  assert.equal(source.barisBerbeda,1);
  assert.deepEqual(source.pencocokanDaftar,{acuan:3,pembanding:3,cocok:1,berbedaAcuan:1,berbedaPembanding:1,
    belumDapatDipasangkanAcuan:1,belumDapatDipasangkanPembanding:1});
  assert.ok(!JSON.stringify(result).includes('0001'));
});

test('different capture ranges report SPT list coverage in the exact shared period',()=>{
  const entry=dates=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar'},pages:[{Payload:{Data:dates.map(TaxPeriodCode=>({
    TaxPeriodCode,ReturnSheetTypeCode:'VAT_VATR',ReturnSheetModel:'Normal'}))}}]});
  const ref=pkg(entry(['01012023','01012024','01012025','02022025','03032025']));
  const own=pkg(entry(['01012021','01012024','01012025','02022025','03032025']));
  ref.manifest.opsi.periode={from:{y:2023,m:1},to:{y:2025,m:2}};
  own.manifest.opsi.periode={from:{y:2024,m:1},to:{y:2025,m:12}};
  const result=compareCaptures(ref,own),source=result.perSumber[0];
  assert.equal(result.periodePilihan,'Berbeda');
  assert.deepEqual(result.periodeBersama,{from:{y:2024,m:1},to:{y:2025,m:2}});
  assert.equal(source.pencocokanDaftar.cocok,4);
  assert.equal(source.pencocokanDaftarPeriodeBersama.cocok,3);
  assert.equal(source.pencocokanDaftarPeriodeBersama.acuan,3);
});

test('documents match by the visible letter number, title and case without making blank numbers comparable',()=>{
  const listing=rows=>({path:'profil/dokumen.json',cap:{sumber:'dokumen'},pages:[{Payload:{Data:rows}}]});
  const native={DocumentNumber:'PRIVATE-NATIVE',LetterNumber:'PRIVATE-LETTER',DocumentTitle:'Dokumen uji',CaseNumber:'PRIVATE-CASE'};
  const visible={'NOMOR DOKUMEN':'PRIVATE-LETTER','JUDUL DOKUMEN':'Dokumen uji','NOMOR KASUS':'PRIVATE-CASE'};
  const reference=pkg(listing([native,native,{...native,LetterNumber:null}]));
  const candidate=pkg(listing([visible,{...visible,'NOMOR KASUS':'PRIVATE-OTHER'},{...visible,'NOMOR DOKUMEN':'-'}]));
  const result=compareCaptures(reference,candidate);
  assert.deepEqual(result.perSumber[0].pencocokanDokumen,{acuan:3,pembanding:3,cocok:1,berbedaAcuan:1,berbedaPembanding:1,
    belumDapatDipasangkanAcuan:1,belumDapatDipasangkanPembanding:1});
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});

test('document metadata is counted separately when letter numbers are missing and metadata repeats',()=>{
  const listing=rows=>({path:'profil/dokumen.json',cap:{sumber:'dokumen'},pages:[{Payload:{Data:rows}}]});
  const native={DocumentNumber:'PRIVATE-NATIVE',LetterNumber:null,DocumentTitle:'PRIVATE-TITLE',
    DocumentDate:'2025-01-03T00:00:00+00:00',CreationDate:'2025-02-04',CreationUser:'PRIVATE-CREATOR'};
  const visible={'NOMOR DOKUMEN':'-','JUDUL DOKUMEN':'PRIVATE-TITLE','PENGGUNA PEMBUATAN':'PRIVATE-CREATOR',
    'TANGGAL DOKUMEN':'03/01/2025','TANGGAL PEMBUATAN':'04/02/2025'};
  const reference=pkg(listing([native,native]));
  const candidate=pkg(listing([visible,visible,{...visible,'TANGGAL PEMBUATAN':'02/04/2025'},
    {...visible,'TANGGAL DOKUMEN':'31/04/2025'}]));
  const result=compareCaptures(reference,candidate),documents=result.perSumber[0];
  assert.equal(documents.pencocokanDokumen.cocok,0);
  assert.deepEqual(documents.metadataDokumenTanpaNomorSurat,{acuan:2,pembanding:4,cocok:2,berbedaAcuan:0,
    berbedaPembanding:1,belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:1,kombinasiIsianCocok:1});
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});

test('dashboard payment differences are paired by year criterion and include cross-year payments in both views',()=>{
  const book=(path,rows,complete)=>({path:'bukubesar/'+path+'.json',cap:{sumber:'bb',lengkap:complete},pages:[{Payload:{Data:rows}}]});
  const same={TransactionNumber:'PRIVATE-SAME',Amount:10,PeriodCode:'12122024',PostingDate:'2024-12-02',AccountingTypeCode:'Payment'};
  const cross={...same,TransactionNumber:'PRIVATE-CROSS',Amount:80,PostingDate:'2025-01-02'};
  const unpaired={...same,TransactionNumber:'',Amount:25};
  const ref=pkg(book('2024-12',[same,cross,unpaired],true));
  const own=pkg(book('2024-12',[{'Nomor Transaksi':'PRIVATE-SAME','Jumlah':'10','Masa Pajak':'Desember 2024',
    'Jenis Pencatatan':'Pembayaran','Tanggal Posting':'02-12-2024'}],false));
  for(const p of [ref,own])p.manifest.opsi.periode={from:{y:2024,m:1},to:{y:2025,m:12}};
  const report=compareCaptures(ref,own);
  const [first,second]=report.rincianPembayaranDasbor;
  assert.deepEqual(first.acuan,{baris:3,jumlah:115,dataSebagian:false});
  assert.deepEqual(first.pembanding,{baris:1,jumlah:10,dataSebagian:true});
  assert.deepEqual(first.berdasarkan[0],{dasar:'Masa pajak bulanan',berpasangan:1,hanyaAcuan:{baris:1,jumlah:80},
    hanyaPembanding:{baris:0,jumlah:0},belumDapatDipasangkanAcuan:1,belumDapatDipasangkanPembanding:0});
  assert.equal(second.pembanding.jumlah,null);
  assert.deepEqual(second.berdasarkan[1].hanyaAcuan,{baris:1,jumlah:80});
  assert.ok(!JSON.stringify(report).includes('PRIVATE'));
  own.manifest.opsi.periode.from.m=2;
  assert.deepEqual(compareCaptures(ref,own).rincianPembayaranDasbor.map(year=>year.tahun),[2025]);
});

test('the SPOP list matches the Coretax caption and native form code with and without receipt numbers',()=>{
  const entry=rows=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},pages:[{Payload:{Data:rows}}]});
  const native={ReturnSheetTypeCode:'LBT_LBTR',TaxPeriodCode:'01122025',ReturnSheetModel:'Normal',BpsNo:'SIMULASI'};
  const visible={'Jenis Surat Pemberitahuan Pajak':'Surat Pemberitahuan Objek Pajak Pajak Bumi dan Bangunan',
    'Masa Pajak':'Januari - Desember 2025','Model SPT':'Normal','Nomor Bukti Penerimaan':'SIMULASI'};
  const reference=pkg(entry([native,{...native,BpsNo:null}]));
  const candidate=pkg(entry([visible,{...visible,'Nomor Bukti Penerimaan':'—'}]));
  const source=compareCaptures(reference,candidate).perSumber[0];
  assert.equal(source.pencocokanDaftar.cocok,2);
  assert.equal(source.pencocokanDaftar.belumDapatDipasangkanPembanding,0);
  const details=compareCaptures(reference,candidate).rincianSptPeriodeBersama;
  assert.equal(details.versiPembanding,0);
  assert.equal(details.pemeriksaanDaftar.pembanding.diLuarPilihanJenis,2);
  assert.equal(details.pemeriksaanDaftar.pembanding.jenisBelumDikenali,0);
  const conflicting={...visible,ReturnSheetTypeCode:'VAT_VATR'};
  assert.equal(compareCaptures(reference,pkg(entry([conflicting]))).perSumber[0].pencocokanDaftar.belumDapatDipasangkanPembanding,1);
});

test('archived SPT lists compare native and visible rows within the shared assignment even when the assignment dates match',()=>{
  const entry=(rows)=>({path:'spt/daftar-arsip.json',cap:{sumber:'sptarsip',konteks:{npwp:wp}},pages:[{Payload:{Data:rows}}]});
  const native={ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Normal',BpsNo:'PRIVATE-RECEIPT',
    ReturnSheetStatusCode:'SUBMITTED',ExpectedReturnDate:'2025-03-01T00:00:00+07:00',ReturnDate:'2025-02-27',ReceiptDate:'2025-02-26'};
  const visible={'Jenis SPT':'Masa PPN','Masa Pajak':'Januari 2025','Model SPT':'Normal','Nomor Bukti Penerimaan':'PRIVATE-RECEIPT',
    'Status SPT':'Dilaporkan','Tanggal Jatuh Tempo':'01-03-2025','Tanggal Penerimaan':'26-02-2025'};
  const reference=pkg(entry([native,native,{...native,TaxPeriodCode:'01012024'}]));
  const candidate=pkg(entry([visible,{...visible,'Model SPT':'Pembetulan 1'},
    {...visible,'Masa Pajak':'Januari 2024','Tanggal Penerimaan':'—'}]));
  const result=compareCaptures(reference,candidate),source=result.perSumber[0];
  assert.equal(source.sumber,'Daftar SPT diarsipkan');
  assert.equal(source.barisBerbeda,1);
  assert.deepEqual(source.pencocokanDaftar,{acuan:3,pembanding:3,cocok:2,berbedaAcuan:1,berbedaPembanding:1,
    belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:0});
  assert.deepEqual(source.pencocokanDaftarPeriodeBersama,{acuan:2,pembanding:2,cocok:1,berbedaAcuan:1,berbedaPembanding:1,
    belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:0});
  assert.deepEqual(source.pencocokanIsianDaftar,{pasangan:1,kelompokAmbigu:1,isian:[
    {nama:'Status SPT',cocok:1,berbeda:0,hanyaAcuan:0,hanyaPembanding:0,keduanyaBelumTersedia:0},
    {nama:'Batas sumber',cocok:1,berbeda:0,hanyaAcuan:0,hanyaPembanding:0,keduanyaBelumTersedia:0},
    {nama:'Tanggal penerimaan',cocok:0,berbeda:0,hanyaAcuan:1,hanyaPembanding:0,keduanyaBelumTersedia:0},
    {nama:'Tanggal lapor di pemutar',cocok:0,berbeda:0,hanyaAcuan:1,hanyaPembanding:0,keduanyaBelumTersedia:0}
  ]});
  assert.equal(source.pencocokanIsianDaftarPeriodeBersama.pasangan,0);
  assert.equal(source.pencocokanIsianDaftarPeriodeBersama.kelompokAmbigu,1);
  assert.equal(result.rincianSptPeriodeBersama,undefined,'a matched archive is separate from the submitted directory');
  assert.ok(!JSON.stringify(result).includes('PRIVATE-RECEIPT'));
  const matching=compareCaptures(pkg(entry([native])),pkg(entry([visible]))).perSumber[0];
  assert.deepEqual(matching.pencocokanIsianDaftarPeriodeBersama.isian.at(-1),
    {nama:'Tanggal lapor di pemutar',cocok:0,berbeda:1,hanyaAcuan:0,hanyaPembanding:0,keduanyaBelumTersedia:0});
  assert.ok(!JSON.stringify(matching).includes('2025-02-27'));
});

test('SPT parts pair by the verified version and section across differing paths and form versus receipt numbers',()=>{
  const listing=(row)=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},pages:[{Payload:{Data:[row]}}]});
  const part=(source,section,nomor,recordId,value)=>({path:'spt/PPN/2025-01/'+source+'/'+section+'.json',
    cap:{sumber:'sptisi',konteks:{npwp:wp,bagian:section,spt:{jenis:'VAT_VATR',masa:'01012025',pemb:0,npwp:wp,nomor,recordId}}},
    pages:[{Payload:{Data:[{Nilai:value}]}}]});
  const reference=pkg(listing({ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Normal',
    RecordId:'PRIVATE-ID',ReturnSheetNumber:'PRIVATE-FORM',BpsNo:'PRIVATE-BPS',DocumentReceiptNumber:'PRIVATE-DOCUMENT-RECEIPT'}),
    part('p0_PRIVATE-ID','induk','PRIVATE-FORM','PRIVATE-ID',10),
    part('p0_PRIVATE-ID','a1','PRIVATE-FORM','PRIVATE-ID',0));
  const candidate=pkg(listing({'Jenis SPT':'Masa PPN','Masa Pajak':'Januari 2025','Model SPT':'Normal','Nomor Bukti Penerimaan':'PRIVATE-BPS'}),
    part('p0_cuplikan','induk','PRIVATE-BPS','',10),
    part('p0_cuplikan','a1','PRIVATE-BPS','',1),
    part('p0_tidak-cocok','a2','PRIVATE-OTHER','',5));
  const result=compareCaptures(reference,candidate).rincianSptPeriodeBersama;
  assert.equal(result.versiCocok,1);
  assert.deepEqual(result.bagian.induk,{acuan:1,pembanding:1,berpasangan:1,barisSama:1,barisBerbeda:0,
    barisBelumDapatDibandingkan:0,tanpaIdentitasAcuan:0,tanpaIdentitasPembanding:0});
  assert.deepEqual(result.bagian.lampiran,{acuan:1,pembanding:2,berpasangan:1,barisSama:0,barisBerbeda:1,
    barisBelumDapatDibandingkan:0,tanpaIdentitasAcuan:0,tanpaIdentitasPembanding:1});
  const [{rincianBagian,...version}]=result.perVersi;
  assert.equal(result.perVersi.length,1);
  assert.deepEqual(version,{jenis:'VAT_VATR',masa:'2025-01',pembetulan:0,tercatatAcuan:true,tercatatPembanding:true,
    identitasCocok:true,indukAcuan:1,indukPembanding:1,indukBerpasangan:1,lampiranAcuan:1,lampiranPembanding:1,lampiranBerpasangan:1,
    bagianBarisSama:1,bagianBarisBerbeda:1,bagianBelumDapatDibandingkan:0});
  assert.deepEqual(rincianBagian.map(item=>[item.bagian,item.berpasangan]),[['induk',true],['a1',true]]);
  const incomplete=structuredClone(candidate);
  incomplete.entries[0].pages[0].Payload.Data.push({'Jenis SPT':'Masa PPN','Masa Pajak':'Februari 2025','Model SPT':'Normal'});
  const context=compareCaptures(reference,incomplete).rincianSptPeriodeBersama;
  assert.equal(context.versiPembanding,1);
  assert.equal(context.pemeriksaanDaftar.pembanding.konteksBelumLengkap,1);
  assert.equal(context.pemeriksaanDaftar.acuan.konteksBelumLengkap,0);
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});

test('SPT coverage names each section and distinguishes missing, empty, partial, failed and ambiguous sources',()=>{
  const jenis='VAT_VATR',masa='01012025',nomor='PRIVATE-BPS';
  const listing={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},
    pages:[{Payload:{Data:[{ReturnSheetTypeCode:jenis,TaxPeriodCode:masa,ReturnSheetModel:'Normal',BpsNo:nomor}]}}]};
  const part=(bagian,rows,cap={},page={},suffix='')=>({path:'spt/PPN/2025-01/p00_PRIVATE/'+bagian+suffix+'.json',
    cap:{sumber:'sptisi',konteks:{npwp:wp,bagian,spt:{jenis,masa,pemb:0,npwp:wp,nomor}},...cap},
    pages:[{Payload:{Data:rows},...page}]});
  const visible=part('A1',[],{lengkap:false,halamanSumber:[{metode:'Tabel tampak',
    pencocokan:{awalTampilan:true,akhirTampilan:true,urutan:{id:'PRIVATE-ORDINAL',halaman:1}}}]});
  visible.cap.konteks.cuplikanTampilan=true;
  const reference=pkg(listing,...['a1','a2','b1','b2','b3','c'].map(bagian=>part(bagian,[],{lengkap:true})));
  const candidate=pkg(listing,visible,
    part('a2',[],{lengkap:false,halamanSumber:[{pencocokan:{morePagesAvailable:true}}]}),
    part('b2',[],{lengkap:true},{IsSuccessful:false}),part('b3',[],{lengkap:false}),
    part('c',[],{lengkap:true}),part('c',[],{lengkap:true},{},'-2'),
    part('induk',[{nilai:'PRIVATE-VALUE'}],{lengkap:true}));
  const result=compareCaptures(reference,candidate).rincianSptPeriodeBersama.perVersi[0];
  const byPart=new Map(result.rincianBagian.map(item=>[item.bagian,item]));
  assert.deepEqual([...byPart.keys()],['induk','a1','a2','b1','b2','b3','c']);
  const evidence=(status,barisTersimpan,kosongTerkonfirmasi,halaman=1,berkas=1)=>
    ({status,barisTersimpan,kosongTerkonfirmasi,halaman,berkas});
  assert.deepEqual(byPart.get('a1'),{bagian:'a1',berpasangan:true,
    acuan:evidence('Lengkap menurut paket',0,true),pembanding:evidence('Tampilan utuh',0,true),
    nilaiDokumenA1B1:{acuan:0,pembanding:0,cocok:0,berbedaAcuan:0,berbedaPembanding:0,belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:0}});
  assert.deepEqual(byPart.get('a2').pembanding,evidence('Sebagian',0,false));
  assert.deepEqual(byPart.get('b1').pembanding,evidence('Berkas yang cocok belum tersedia',null,false,0,0));
  assert.deepEqual(byPart.get('b2').pembanding,evidence('Isi belum dapat dibaca',null,false));
  assert.deepEqual(byPart.get('b3').pembanding,evidence('Kelengkapan belum terkonfirmasi',0,false));
  assert.deepEqual(byPart.get('c').pembanding,evidence('Beberapa berkas',null,false,2,2));
  assert.equal(byPart.get('c').berpasangan,false);
  assert.equal(byPart.get('induk').berpasangan,false);
  assert.ok(!JSON.stringify(result).includes('PRIVATE-'));
});

test('VAT annex comparison checks number, base and tax across a native response and a visible table',()=>{
  const jenis='VAT_VATR',masa='01012025',recordId='PRIVATE-RECORD';
  const listing={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},
    pages:[{Payload:{Data:[{ReturnSheetTypeCode:jenis,TaxPeriodCode:masa,ReturnSheetModel:'Normal',RecordId:recordId}]}}]};
  const entry=(rows,cuplikanTampilan,bagian='a2')=>({path:'spt/PPN/2025-01/p00_'+recordId+'/'+bagian+'.json',
    cap:{sumber:'sptisi',lengkap:!cuplikanTampilan,konteks:{npwp:wp,bagian,cuplikanTampilan,spt:{jenis,masa,pemb:0,npwp:wp,recordId}}},
    pages:[{Payload:{Data:rows}}]});
  const native=n=>({DocumentNumber:'PRIVATE-FAKTUR'+n,TaxBase:1234.5,VAT:0});
  const visible=(n,vat)=>({'Tax Invoice / Special Documents / Return Note / Cancellation Note - Number':'PRIVATE-FAKTUR'+n,
    'Selling Price / Tax Base (Rupiah)':'1.234,50','Other Tax Base (Rupiah)':'700,00','VAT (Rupiah)':vat});
  const reference=pkg(listing,entry([native(1),native(2),native(3)],false));
  const candidate=pkg(listing,entry([visible(1,'0,00'),visible(2,'11,00'),visible(3,'—')],true));
  candidate.entries[1].cap.halamanSumber=[{pencocokan:{rentangTampilan:{first:1,last:3,total:4}}}];
  const result=compareCaptures(reference,candidate).rincianSptPeriodeBersama;
  assert.equal(result.versiCocok,1);
  const counts={acuan:3,pembanding:3,cocok:1,berbedaAcuan:2,berbedaPembanding:1,
    belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:1};
  const detail=result.perVersi[0].rincianBagian.find(item=>item.bagian==='a2');
  assert.deepEqual(detail.nilaiFaktur,counts);
  assert.equal(detail.pembanding.totalMenurutTampilan,4);
  assert.equal(detail.pembanding.status,'Sebagian');
  assert.deepEqual(result.bagian.lampiran.pencocokanFakturPPN,{berkas:1,...counts});
  assert.ok(!JSON.stringify(result).includes('PRIVATE-'));
  const special={'Special Document - Number':'PRIVATE-FAKTUR1','Tax Base (Rupiah)':'1.234,50'};
  const customs=compareCaptures(pkg(listing,...['a1','b1'].map(part=>entry([native(1)],false,part))),
    pkg(listing,...['a1','b1'].map(part=>entry([special],true,part)))).rincianSptPeriodeBersama;
  const byPart=new Map(customs.perVersi[0].rincianBagian.map(row=>[row.bagian,row.nilaiDokumenA1B1]));
  assert.equal(byPart.get('a1').cocok,1);
  assert.equal(byPart.get('b1').belumDapatDipasangkanPembanding,1);
  assert.deepEqual(customs.bagian.lampiran.pencocokanDokumenA1B1,{berkas:2,acuan:2,pembanding:2,cocok:1,berbedaAcuan:1,
    berbedaPembanding:0,belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:1});
});

test('unpaired SPT versions report observed rows and the reasons they cannot establish identity',()=>{
  const native=(month,revision,id)=>({ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:month+month+'2025',
    ReturnSheetModel:revision,RecordId:id,BpsNo:'PRIVATE-BPS-'+id});
  const shown=(month,number)=>({'Jenis SPT':'Masa PPN','Masa Pajak':'2025-'+month,'Model SPT':'Normal',
    'Nomor Bukti Penerimaan':number});
  const list=(rows,pageNumber)=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp},
    ...(pageNumber?{halamanSumber:[{pencocokan:{indexScope:'Daftar SPT lintas masa',ownerEvidence:'Panel WP pada SPT Dilaporkan',
      nomorHalamanSumber:pageNumber}}]}:{})},pages:[{Payload:{Data:rows}}]});
  const reference=pkg(list(['01','02','03','04'].map(month=>native(month,'Normal','PRIVATE-'+month))));
  const candidate=pkg(list([shown('01','-'),shown('02','-'),shown('02','—'),shown('04','PRIVATE-UNRELATED')],17));
  const attempt={jenis:'VAT_VATR',masa:'2025-01',pembetulan:0,formulirTerverifikasi:false,bagianTerbaca:0,halamanTerbaca:0};
  candidate.manifest.cek=[
    {kode:'SPT-TAMPILAN',pesan:'PRIVATE-CATATAN-LAMA'},
    {kode:'SPT-TAMPILAN',pesan:'PRIVATE-CATATAN-BARU',konteksSpt:attempt},
    {kode:'SPT-TAMPILAN',pesan:'PRIVATE-JENIS-LAIN',konteksSpt:{...attempt,jenis:'ICT_WTR'}},
    {kode:'SPT-TAMPILAN',pesan:'PRIVATE-KONTEKS-RUSAK',konteksSpt:{...attempt,halamanTerbaca:1}},
    {kode:'ANTREAN-SPT',pesan:'PRIVATE-CATATAN-ANTREAN',versiSpt:[
      {jenis:'VAT_VATR',masa:'2025-02',pembetulan:0},{jenis:'ICT_WTR',masa:'2025-01',pembetulan:0}
    ]}
  ];
  const report=compareCaptures(reference,candidate).rincianSptPeriodeBersama;
  assert.equal(report.versiCocok,0);
  assert.deepEqual(report.perVersi.map(row=>[row.masa,row.identitasDaftar.pembanding]),[
    ['2025-01',{status:'Baris ditemukan, nomor dokumen belum tersedia',baris:1,halaman:[17]}],
    ['2025-02',{status:'Beberapa baris untuk jenis, masa, dan pembetulan ini',baris:2,halaman:[17]}],
    ['2025-03',{status:'Baris belum ditemukan pada daftar yang terbaca',baris:0}],
    ['2025-04',{status:'Identitas dokumen belum cocok antarpaket',baris:1,halaman:[17]}]
  ]);
  assert.ok(report.perVersi.every(row=>!row.identitasCocok));
  assert.deepEqual(report.perVersi[0].kendalaPembacaan.pembanding,[{
    formulirTerverifikasi:false,bagianTerbaca:0,halamanTerbaca:0,nomorCatatan:2
  }]);
  assert.ok(report.perVersi.slice(1).every(row=>!row.kendalaPembacaan));
  assert.deepEqual(report.perVersi[1].antreanTertunda,{acuan:[],pembanding:[5]});
  assert.ok(report.perVersi.filter(row=>row.masa!=='2025-02').every(row=>!row.antreanTertunda));
  assert.equal(report.pemeriksaanDaftar.pembanding.catatanTanpaKonteksSpt,2);
  assert.ok(!JSON.stringify(report).includes('PRIVATE'));
});

test('PPN snapshot comparison tests only named values from the same verified return version',()=>{
  const listing=row=>({path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},pages:[{Payload:{Data:[row]}}]});
  const spt={jenis:'VAT_VATR',masa:'01012025',pemb:1,npwp:wp};
  const reference=pkg(listing({ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',
    ReturnSheetModel:'Amendment 1',RecordId:'PRIVATE-ID',BpsNo:'PRIVATE-RECEIPT'}),
    {path:'spt/PPN/2025-01/p01_PRIVATE-ID/induk.json',
      cap:{sumber:'sptisi',lengkap:true,konteks:{npwp:wp,bagian:'induk',spt:{...spt,recordId:'PRIVATE-ID'}}},
      pages:[{Payload:{FormData:JSON.stringify({TotalDeliveryOfGoodsAndServices:{SellingPrice:17000,OtherTaxBase:16000},
        VATUnderOrOverPaid:{VAT:0}})}}]});
  const observed=[
    ['Jumlah seluruh penyerahan barang dan jasa (I.A + I.B) · Harga Jual','17.000'],
    ['Jumlah seluruh penyerahan barang dan jasa (I.A + I.B) · DPP','16.000'],
    ['PPN kurang atau (lebih) bayar · PPN','-50']
  ].map(([Kolom,value],i)=>({Tabel:'Isian berlabel',Baris:i+1,Kolom,'Isian pada formulir':value}));
  const candidate=pkg(listing({'Jenis SPT':'Masa PPN','Masa Pajak':'Januari 2025',
    'Model SPT':'Pembetulan 1','Nomor Bukti Penerimaan':'PRIVATE-RECEIPT'}),
    {path:'spt/PPN/2025-01/p01_cuplikan-'+'0'.repeat(64)+'/induk.json',
      cap:{sumber:'sptisi',lengkap:false,konteks:{npwp:wp,bagian:'induk',cuplikanTampilan:true,spt:{...spt,nomor:'PRIVATE-RECEIPT'}}},
      pages:[{Payload:{Data:observed}}]});
  const comparison=()=>compareCaptures(reference,candidate).rincianSptPeriodeBersama;
  const result=comparison();
  assert.deepEqual(result.bagian.induk.pencocokanAngkaCuplikanPPN,{berkas:1,berkasTanpaAngka:0,isian:3,cocok:1,berbeda:1,padananBelumTersedia:1});
  assert.deepEqual(result.perVersi[0].angkaCuplikanPPN.rincian.map(item=>item.hasil),['Cocok','Padanan angka belum tersedia','Berbeda']);
  assert.equal(compareCaptures(candidate,reference).rincianSptPeriodeBersama.perVersi[0].angkaCuplikanPPN.cuplikanPada,'Acuan');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE-|17000|16000/);
  candidate.entries[1].cap.konteks.spt.pemb=0;
  assert.equal(comparison().bagian.induk.pencocokanAngkaCuplikanPPN,undefined);
  candidate.entries[1].cap.konteks.spt.pemb=1;
  reference.entries[1].cap.lengkap=false;
  assert.equal(comparison().bagian.induk.pencocokanAngkaCuplikanPPN.padananBelumTersedia,3);
  candidate.entries[1].pages[0].Payload.Data=[];
  assert.equal(comparison().bagian.induk.pencocokanAngkaCuplikanPPN.berkasTanpaAngka,1);
});

test('ledger comparison matches localized amounts, preserves duplicate transactions and checks the two totals independently',()=>{
  const entry=(source,rows)=>({path:(source==='bb'?'bukubesar':'bukubesar-total')+'/2025-01.json',
    cap:{sumber:source},pages:[{Payload:{Data:rows}}]});
  const detail={TransactionNumber:'PRIVATE-TXN',ReferenceNumber:'PRIVATE-REF',Amount:1234};
  const visible={'Nomor Transaksi':'PRIVATE-TXN',Referensi:'PRIVATE-REF',Jumlah:'1.234,00'};
  const totals={Key:'Filtered',Debit:-1234,Credit:0,DebitLeft:0,CreditLeft:0,Balance:-1234};
  const screen={Key:'Filtered',Debit:'-1.234,00',Kredit:'0,00','Debit Tersisa':'0,00','Kredit Tersisa':'0,00',Saldo:'-1.234,00'};
  const balance=rows=>({...entry('bbsaldo',rows),path:'bukubesar-saldo.json'});
  const reference=pkg(entry('bb',[detail,detail,{...detail,Amount:0,Reference:'PRIVATE-ALTERNATE'}]),entry('bbtotal',[totals,{...totals,Key:'Total'}]),
    balance([{...totals,Key:'Total'},totals]));
  const candidate=pkg(entry('bb',[visible,{...visible,Referensi:'PRIVATE-OTHER'},{...visible,Jumlah:'—'},
    {...visible,Jumlah:'0,00',Referensi:'PRIVATE-ALTERNATE'}]),
    entry('bbtotal',[screen,{...screen,Key:'Total',Saldo:'-1.235,00','Debit Tersisa':'—'}]),balance([{...screen,Key:'Total'}]));
  candidate.entries[0].cap.halamanSumber=[{metode:'Dari beranda Coretax',baris:4,pencocokan:{dariBeranda:{
    jumlahHalaman:2,barisSumber:5,masaTidakDikenali:1,rentangUtuh:false}}}];
  const result=compareCaptures(reference,candidate);
  const [month]=result.perSumber.find(group=>group.pencocokanBukuBesar).pencocokanBukuBesar;
  assert.equal(month.nomorDanJumlah.cocok,3);
  assert.equal(month.termasukNomorRujukan.cocok,1);
  assert.equal(month.nomorDanJumlah.belumDapatDipasangkanPembanding,1);
  assert.deepEqual(month.referensiTampilan,{cocokNomorRujukan:0,cocokKolomReferensi:1,berbeda:0,belumDapatDibandingkan:3});
  assert.deepEqual(month.pembacaanTampilanPembanding,{halamanTerbaca:2,barisTerbaca:5,barisTersimpan:4,barisTidakTersimpan:1,
    totalPadaTampilan:null,masaTidakDikenali:1,masaBelumDikonfirmasi:null,rentangUtuh:false});
  const [saldo]=result.perSumber.find(group=>group.sumber==='Total pembanding buku besar').pencocokanSaldo;
  assert.deepEqual(saldo.baris,[{kelompok:'Total',angkaDapatDibandingkan:4,angkaCocok:3},
    {kelompok:'Filtered',angkaDapatDibandingkan:5,angkaCocok:5}]);
  assert.deepEqual(result.perSumber.find(group=>group.sumber==='Saldo seluruh periode').pencocokanSaldo,
    [{masa:'Seluruh periode',baris:[{kelompok:'Total',angkaDapatDibandingkan:5,angkaCocok:5},
      {kelompok:'Filtered',barisAcuan:1,barisPembanding:0,angkaDapatDibandingkan:0,angkaCocok:0}]}]);
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});

test('ledger field comparison pairs duplicate transaction numbers only through mutually unique references',()=>{
  const detail={TransactionNumber:'PRIVATE-TXN',Amount:1000,PostingDate:'2025-01-02T06:00:00Z',TransactionDate:'2025-01-01',
    CollectibleDate:'2025-01-05',AmountLeft:0,CanBeUsed:true,TransactionType:'Credit',PaymentCode:'000'};
  const shown={'Nomor Transaksi':'PRIVATE-TXN',Jumlah:'1.000,00','Jenis Pencatatan':'Pembayaran','Tanggal Posting':'02-01-2025 13:00:00',
    'Tanggal Transaksi':'01-01-2025','Tanggal Utang Pajak Dapat Ditagih':'05-01-2025','Nilai Sisa':'0,00',
    'Dapat Digunakan':'true','Jenis Transaksi':'Kredit',KJS:'000'};
  const source=rows=>({path:'bukubesar/2025-01.json',cap:{sumber:'bb'},pages:[{Payload:{Data:rows}}]});
  const reference=pkg(source([{...detail,ReferenceNumber:'PRIVATE-A'},
    {...detail,ReferenceNumber:'PRIVATE-B',Reference:'PRIVATE-ALIAS',CanBeUsed:false},
    {...detail,TransactionNumber:'PRIVATE-DUP'},{...detail,TransactionNumber:'PRIVATE-DUP'}]));
  const candidate=pkg(source([{...shown,Referensi:'PRIVATE-ALIAS','Dapat Digunakan':'false','Nilai Sisa':'—','Tanggal Transaksi':'03-01-2025'},
    {...shown,Referensi:'PRIVATE-A'},
    {...shown,'Nomor Transaksi':'PRIVATE-DUP'},{...shown,'Nomor Transaksi':'PRIVATE-DUP'}]));
  const report=compareCaptures(reference,candidate);
  const [month]=report.perSumber.find(group=>group.pencocokanBukuBesar).pencocokanBukuBesar;
  assert.equal(month.nomorDanJumlah.cocok,4);
  const {pasangan,pasanganDenganRujukan,pasanganAmbigu,isian}=month.pencocokanIsian;
  assert.deepEqual([pasangan,pasanganDenganRujukan,pasanganAmbigu],[2,2,2]);
  const field=nama=>isian.find(row=>row.nama===nama);
  assert.equal(field('Tanggal pembukuan').cocok,2);
  assert.equal(field('Tanggal dapat ditagih').cocok,2);
  assert.equal(field('Tanggal transaksi').berbeda,1);
  assert.equal(field('Dapat digunakan').cocok,2);
  assert.equal(field('Jenis transaksi').cocok,2);
  assert.equal(field('Kode setoran').cocok,2);
  assert.equal(field('Sisa jumlah').cocok,1);
  assert.equal(field('Sisa jumlah').hanyaAcuan,1);
  assert.equal(field('Tanggal kedaluwarsa').keduanyaBelumTersedia,2);
  assert.ok(!JSON.stringify(report).includes('PRIVATE'));
});

test('paired PPh 21/26 attachments compare the certificate number, tax code, gross income and withholding',()=>{
  const jenis='ICT_WITR',masanya='01012025',nomor='PRIVATE-BPS';
  const listing={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},
    pages:[{Payload:{Data:[{ReturnSheetTypeCode:jenis,TaxPeriodCode:masanya,ReturnSheetModel:'Normal',BpsNo:nomor}]}}]};
  const part=(rows,hasMore)=>({path:'spt/PPH2126/2025-01/p00_simulasi/l1a.json',
    cap:{sumber:'sptisi',lengkap:!hasMore,halamanSumber:[{pencocokan:{morePagesAvailable:hasMore}}],
      konteks:{npwp:wp,bagian:'l1a',spt:{jenis,masa:masanya,pemb:0,npwp:wp,nomor}}},
    pages:[{Payload:{Data:rows}}]});
  const native={WithholdingNumber:'PRIVATE-SLIP',TaxObjectCode:'21-100-01',GrossIncome:1500,IncomeTax:0};
  const visible={'NOMOR BUKTI POTONG':'PRIVATE-SLIP','KODE OBJEK PAJAK':'21-100-01',
    'PENGHASILAN BRUTO (Rp)':'1.500,00','PAJAK PENGHASILAN (Rp)':'0,00'};
  const result=compareCaptures(pkg(listing,part([native,native],false)),
    pkg(listing,part([visible,{...visible,'PAJAK PENGHASILAN (Rp)':'—'}],true))).rincianSptPeriodeBersama;
  assert.deepEqual(result.bagian.lampiran.pencocokanBuktiPotong,{
    berkas:1,acuan:2,pembanding:2,cocok:1,berbedaAcuan:1,berbedaPembanding:0,
    belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:1});
  const [gap]=result.bagian.lampiran.selisihBuktiPotong;
  assert.deepEqual([gap.masa,gap.pembetulan,gap.bagian],['2025-01',0,'l1a']);
  assert.deepEqual(gap.cakupanPembanding,{halaman:1,lengkap:false,tampilanUtuh:false,masihAdaHalaman:true});
  assert.equal(gap.baris.belumDapatDipasangkanPembanding,1);
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  const statuses=[['AMENDMENT','Pembetulan'],['NORMAL','Pembetulan'],['AMENDMENT',''],
    ['', 'Normal'],['—',''],['NORMAL','Normal']];
  const reference=statuses.map(([Status],i)=>({...native,Status,WithholdingNumber:'PRIVATE-'+i}));
  const candidate=statuses.map(([,STATUS],i)=>({...visible,STATUS,'NOMOR BUKTI POTONG':'PRIVATE-'+i}));
  reference.push(reference.at(-1));
  const compared=compareCaptures(pkg(listing,part(reference,false)),pkg(listing,part(candidate,false))).rincianSptPeriodeBersama;
  const status=compared.perVersi[0].rincianBagian[0].nilaiBuktiPotong.statusBuktiPotong;
  assert.deepEqual(status,{pasanganUnik:5,kelompokAmbigu:1,cocok:1,berbeda:1,hanyaAcuan:1,hanyaPembanding:1,keduanyaKosong:1});
  assert.deepEqual(compared.bagian.lampiran.statusBuktiPotong,{berkas:1,...status});
  assert.doesNotMatch(JSON.stringify(compared),/PRIVATE/);
});

test('withholding comparison verifies unnumbered L-I A rows and separates missing PPh from zero',()=>{
  const jenis='ICT_WITR',masa='01012025',nomor='PRIVATE-RECEIPT';
  const list={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:wp}},
    pages:[{Payload:{Data:[{ReturnSheetTypeCode:jenis,TaxPeriodCode:masa,ReturnSheetModel:'Normal',BpsNo:nomor}]}}]};
  const file=(bagian,rows)=>({path:`spt/PPH2126/2025-01/p00_simulasi/${bagian}.json`,
    cap:{sumber:'sptisi',konteks:{npwp:wp,bagian,spt:{jenis,masa,pemb:0,npwp:wp,nomor}}},pages:[{Payload:{Data:rows}}]});
  const native={TIN:'0000000000000001',TaxObjectCode:'21-100-01',RevenueCode:'411121-100',
    PlaceOfBusinessID:'0000000000000001000001',GrossIncome:1500,IncomeTax:0};
  const visible={'NIK/NPWP':'0000000000000001','KODE OBJEK PAJAK':'21-100-01','KAP-KJS':'411121-100',
    'ID TEMPAT KEGIATAN USAHA':'0000000000000001000001','PENGHASILAN BRUTO (Rp)':'1.500,00','PAJAK PENGHASILAN (Rp)':'0,00'};
  const slip=(id,v)=>({...native,WithholdingNumber:'PRIVATE-'+id,IncomeTax:v});
  const view=(id,v)=>({...visible,'NOMOR BUKTI POTONG':'PRIVATE-'+id,'PAJAK PENGHASILAN (Rp)':v});
  const first=pkg(list,file('l1a',[native,native,{...native,TIN:'0000000000000002'}]),
    file('l1b-a1',[slip('1',null),slip('2',0),slip('3',null),slip('3',1),slip('4',null)]));
  const second=pkg(list,file('l1a',[{...visible,'NIK/NPWP':'0000000000000002'},visible,visible]),
    file('l1b-a1',[view('1',''),view('2','—'),view('3',''),view('4','0,00')]));
  const result=compareCaptures(first,second).rincianSptPeriodeBersama;
  const summary=result.bagian.lampiran;
  assert.equal(summary.pencocokanBuktiPotong.cocok,0);
  assert.deepEqual(summary.l1aTanpaNomorBukti,{berkas:1,acuan:3,pembanding:3,cocok:3,berbedaAcuan:0,berbedaPembanding:0,
    belumDapatDipasangkanAcuan:0,belumDapatDipasangkanPembanding:0,pasanganUnik:1});
  assert.deepEqual(summary.buktiBernomorDenganPphKosong,{berkas:1,pphBelumTerbacaAcuan:3,pphBelumTerbacaPembanding:3,
    pasanganUnik:3,brutoCocok:3,brutoBerbeda:0,brutoBelumTerbaca:0,pphBelumTerbacaKeduaPaket:1});
  assert.deepEqual(result.perVersi[0].rincianBagian.map(row=>[row.bagian,Object.keys(row.nilaiBuktiPotong)]),[
    ['l1a',['l1aTanpaNomorBukti']],['l1b-a1',['buktiBernomorDenganPphKosong']]
  ]);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|0000000000000001/);
});

test('incoming withholding compares whole years, documented zero, and comparable values separately',()=>{
  const payer='0000000000000018',privateNumber='PRIVATE-SLIP';
  const slip=(year,kind,rows)=>({path:`bukti-potong-lawan/${year}/${kind}.json`,
    cap:{sumber:'bplawan',lengkap:true,baris:rows.length,total:rows.length,konteks:{npwp:wp,tahun:year,jenis:kind}},
    pages:[{IsSuccessful:true,Payload:{Data:rows,TotalRecords:rows.length}}]});
  const raw={EmployeeTin:wp,WitholderTin:payer,TaxPeriodCode:'01012025',TaxObjectCode:'23-100-01',
    WithholdingSlipsNumber:privateNumber,TaxBase:250000,IncomeTax:0};
  const visible={'NPWP Penerima Penghasilan':wp,'NPWP Pemotong':payer,'Masa Pajak':'Januari 2025','Kode Objek Pajak':'23-100-01',
    'Nomor Bukti Pemotongan/Pemungutan':privateNumber,'Dasar Pengenaan Pajak (Rp)':'250.000,00','Pajak Penghasilan (Rp)':'0,00'};
  const capped=slip(2025,'BPCY',[]);
  capped.cap.payload={First:0,Rows:10000};capped.cap.total=null;
  capped.pages[0].Payload.TotalRecords=10000;
  const reference=pkg(slip(2025,'BPPU',[raw]),slip(2025,'BPSP',[]),slip(2026,'BPPU',[raw]),capped);
  const bad=slip(2025,'BP26',[{...raw,EmployeeTin:payer}]);
  const candidate=pkg(slip(2025,'BPPU',[visible]),slip(2025,'BP21',[]),bad);
  candidate.entries[1].cap.lengkap=false;
  const result=compareCaptures(reference,candidate).rincianBuktiPotongLawan;
  assert.equal(result.length,8);
  assert.ok(result.every(row=>row.tahun===2025));
  const byKind=new Map(result.map(row=>[row.jenis,row]));
  assert.equal(byKind.get('BPPU').nilaiSejenis.cocok,1);
  assert.deepEqual(byKind.get('BPSP').acuan,{status:'Kosong terkonfirmasi',baris:0});
  assert.deepEqual(byKind.get('BPSP').pembanding,{status:'Belum tersedia',baris:null});
  assert.deepEqual(byKind.get('BP21').pembanding,{status:'Sebagian',baris:0});
  assert.deepEqual(byKind.get('BP26').pembanding,{status:'Identitas sumber belum cocok',baris:null});
  assert.deepEqual(byKind.get('BPCY').acuan,{status:'Kelengkapan belum terkonfirmasi',baris:0});
  for(const secret of [wp,payer,privateNumber])assert.ok(!JSON.stringify(result).includes(secret));
});

test('registry fields are compared on unique identifiers and retain zero separately from missing values',()=>{
  const entry=(source,path,rows)=>({path:'profil/'+path+'.json',cap:{sumber:source},pages:[{Payload:{Data:rows}}]});
  const number='123456789012345678',dup='123456789012345679';
  const native=(code,area)=>({TaxObjectNumber:code,TaxObjectName:'Objek uji',PropertySize:area,RegistrationDate:'2024-04-01'});
  const visible=(code,area)=>({NOP:code,'Nama Objek Pajak':'Objek uji','Luas Objek Pajak':area,'Tanggal Pendaftaran':'1 April 2024'});
  const reference=pkg(entry('info','informasi-umum',[{GeneralInformation:{Name:'NAMA-PRIVAT',RiskProfileCode:'HIGH',TaxpayerType:'TA002'}}]),
    entry('pbb','tanah-bangunan',[native(number,0),native(dup,200),native(dup,200)]),
    entry('nomorlain','nomor-identitas-lain',[{IdentificationNumber:'001234',ValidFrom:'2024-04-01'}]));
  const candidate=pkg(entry('info','informasi-umum',[{Nama:'NAMA-PRIVAT','Profil Risiko Wajib Pajak':'High','Jenis Wajib Pajak':'Badan'}]),
    entry('pbb','tanah-bangunan',[visible(dup,'200,00'),visible(number,'0,00')]),
    entry('nomorlain','nomor-identitas-lain',[{'Nomor Identifikasi':'001234','Tanggal Mulai':'2 April 2024'}]));
  const report=compareCaptures(reference,candidate);
  const registry=title=>report.perSumber.find(x=>x.sumber===title).pencocokanRegistrasi;
  const field=(title,name)=>registry(title).isian.find(row=>row.nama===name);
  assert.equal(field('Informasi umum WP','Profil risiko').cocok,1);
  const land=registry('Objek tanah dan bangunan');
  assert.deepEqual([land.pasangan,land.belumBerpasanganAcuan,land.belumBerpasanganPembanding],[1,2,1]);
  assert.equal(field('Objek tanah dan bangunan','Luas objek').cocok,1);
  assert.equal(field('Nomor identitas lain','Awal berlaku').berbeda,1);
  assert.equal(field('Nomor identitas lain','Akhir berlaku').belumDapatDibandingkan,1);
  assert.ok(!JSON.stringify(report).includes('NAMA-PRIVAT'));
  assert.ok(!JSON.stringify(report).includes(number));
});

test('person and bank registry comparisons keep identifiers private and require unique records',()=>{
  const entry=(source,path,rows)=>({path:'profil/'+path+'.json',cap:{sumber:source},pages:[{Payload:{Data:rows}}]});
  const person='0000000000000017',account='00012345678900',duplicate='00098765432100';
  const reference=pkg(
    entry('pihak','pihak-terkait',[{PersonNIKTIN:person,PersonName:'Pihak Privasi',ValidFrom:'2024-04-01',
      RelatedPersonType:'C_LC_DI',RelatedPersonSubType:'C_LC_DI_MD'}]),
    entry('bank','rekening-bank',[
      {BankAccountNumber:account,BankCode:'UJI-1',Name:'Pemilik Privasi',ValidFrom:'2024-04-01'},
      {BankAccountNumber:duplicate,BankCode:'UJI-2'},{BankAccountNumber:duplicate,BankCode:'UJI-3'}]));
  const candidate=pkg(
    entry('pihak','pihak-terkait',[{'NIK / NPWP Orang':'0000 0000 0000 0017','Nama PJ':'Pihak Privasi','Tanggal Mulai':'1 April 2024',
      'Jenis Orang Terkait':'Direktur','Sub Jenis Orang Terkait':'Direktur Utama'}]),
    entry('bank','rekening-bank',[
      {'Nomor Rekening Bank':account,'Nama Pemilik Rekening':'Pemilik Privasi','Tanggal Mulai':'2 April 2024'},
      {'Nomor Rekening':duplicate},{'Nomor Rekening':Number(account)}]));
  const report=compareCaptures(reference,candidate);
  const registry=title=>report.perSumber.find(entry=>entry.sumber===title).pencocokanRegistrasi;
  const related=registry('Pihak terkait'),bank=registry('Rekening bank');
  assert.equal(related.pasangan,1);
  for(const name of ['Nama pihak terkait','Peran','Jabatan','Awal berlaku'])assert.equal(related.isian.find(field=>field.nama===name).cocok,1);
  assert.deepEqual([bank.pasangan,bank.belumBerpasanganAcuan,bank.belumBerpasanganPembanding],[1,2,2]);
  assert.equal(bank.isian.find(field=>field.nama==='Kode bank').belumDapatDibandingkan,1);
  assert.equal(bank.isian.find(field=>field.nama==='Nama pemilik rekening').cocok,1);
  assert.equal(bank.isian.find(field=>field.nama==='Awal berlaku').berbeda,1);
  for(const value of [person,account,duplicate,'Pihak Privasi','Pemilik Privasi'])assert.ok(!JSON.stringify(report).includes(value));
});

test('registry occurrence counts preserve indistinguishable flags and compare tax dates without assuming code labels',()=>{
  const entry=(source,path,rows)=>({path:'profil/'+path+'.json',cap:{sumber:source},pages:[{Payload:{Data:rows}}]});
  const audit={FlagType:'IS_UNDER_AUDIT',ValidFrom:'2024-04-01',DocumentNumber:'PRIVATE-DOC'};
  const shownAudit={'Jenis Bendera':'Apakah sedang dilakukan pemeriksaan akibat SPT LB?','Berlaku sejak':'01-04-2024','Nomor Dokumen':'PRIVATE-DOC'};
  const ref=pkg(entry('flag','flag-wp',[audit,{...audit,RecordId:'PRIVATE-SECOND'},
    {FlagType:'Djp_Online',ValidFrom:'1982-12-04T00:00:00+07:00'}]),
    entry('jenispajak','jenis-pajak',[{TaxTypeCode:'UNMAPPED',TaxStatusCode:'Registered',RegistrationDate:'2024-04-01',TransactionStartDate:'2024-04-02'}]));
  const own=pkg(entry('flag','flag-wp',[{'Jenis Bendera':'DJP Online User','Berlaku sejak':'04-12-1982'},shownAudit,shownAudit]),
    entry('jenispajak','jenis-pajak',[{'Jenis Pajak':'Jenis tanpa padanan','Kelompok pendaftaran':'Terdaftar untuk Jenis Pajak Berikut',
      'Tanggal Pendaftaran':'01-04-2024','Tanggal Mulai Transaksi':'02-04-2024'}]));
  const report=compareCaptures(ref,own);
  const flags=report.perSumber.find(x=>x.pencocokanTampilanPenanda);
  assert.equal(flags.pencocokanTampilanPenanda.cocok,3);
  assert.equal(flags.pencocokanRegistrasi.pasangan,0);
  const tax=report.perSumber.find(x=>x.pencocokanTanggalJenisPajakTerdaftar);
  assert.equal(tax.pencocokanTanggalJenisPajakTerdaftar.cocok,1);
  assert.equal(tax.pencocokanRegistrasi.pasangan,0);
  assert.ok(!JSON.stringify(report).includes('PRIVATE-'));
});
