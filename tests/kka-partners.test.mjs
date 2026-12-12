import assert from 'node:assert/strict';
import {test} from 'node:test';
import {kkaPartnersTable} from '../extension/analisis/kka-partners.js';
import {indexPackage} from '../extension/analisis/model.js';

const owner='0000000000000021',first='0000000000000045',second='0000000000000055';
function packageWith(entries,options={}){
  return indexPackage({manifest:{wp:{npwp:owner},opsi:options},report:{valid:true},entries});
}

function vat(part,month,revision,rows){
  return {path:'spt/PPN/2025-'+month+'/p0'+revision+'_fiktif-'+month+'-'+revision+'/'+part+'.json',
    cap:{sumber:'sptisi',lengkap:true,total:rows.length,konteks:{npwp:owner,bagian:part}},
    pages:[{IsSuccessful:true,Payload:{Data:rows,TotalRecords:rows.length}}]};
}

function slip(kind,rows,reported=rows.length){
  return {path:'bukti-potong-lawan/2025/'+kind+'.json',
    cap:{sumber:'bplawan',lengkap:true,konteks:{npwp:owner,tahun:2025,jenis:kind},
      payload:{First:0,Rows:10000,Filters:[],IncomeRecipientTin:owner,TaxYear:'2025-01-01',WithholdingSlipsType:kind}},
    pages:[{IsSuccessful:true,Payload:{Data:rows,TotalRecords:reported}}]};
}

const invoice=(id,name,number,base,extra={})=>({TIN:id,Name:name,DocumentNumber:number,TaxBase:base,...extra});
const ranking=(out,prefix)=>out.workbook.rows.filter(r=>r[0].startsWith(prefix)&&Number.isInteger(r[1]));
const summary=(out,prefix)=>out.rows.find(r=>r[0].startsWith(prefix));

test('latest VAT forms rank exact NPWP and preserve observed DPP for documents with placeholder NPWP',()=>{
  const revisedRows=[
    invoice(first,'PT Fiktif 1','FIK-001',120),
    invoice(second,'PT Fiktif 2','FIK-002',45),
    invoice(first,'PT Fiktif 1','FIK-003',30),
    invoice('0000000000000000','Pembeli A','FIK-004',30),
    invoice('0000000000000000','Pembeli B','FIK-005',25),
    invoice(first,'PT Fiktif 1','FIK-006',400,{InvoiceStatus:'CANCELLED'}),
    invoice(first,'PT Fiktif 1','FIK-007',null),
    invoice(second,'PT Fiktif 2','FIK-002',45)
  ];
  const pkg=packageWith([
    vat('a2','01',0,[invoice(first,'PT Fiktif 1','FIK-NORMAL',999)]),
    vat('a2','01',1,revisedRows),
    vat('b2','01',1,[]),
  ]);
  const out=kkaPartnersTable(pkg,'2025');
  assert.deepEqual(summary(out,'Pembeli').slice(1,4),[2,5,250]);
  const [[,rank,,id,count,base,share,status,path],runnerUp]=ranking(out,'Pembeli');
  assert.deepEqual([rank,id,count,base,share],[1,first,2,150,60]);
  assert.deepEqual(runnerUp.slice(3,7),[second,1,45,18]);
  assert.match(path,/p01_/);
  assert.match(status,/Sebagian.*1\/12.*2 dokumen tanpa NPWP.*1 baris/);
  assert.deepEqual(out.workbook.rows.find(r=>r[2]==='NPWP belum terkonfirmasi').slice(4,7),[2,55,22]);
  assert.equal(summary(out,'Pemasok')[2],null);
});

test('newer filings in the directory and capture boundaries prevent stale VAT totals',()=>{
  const rows=[invoice(first,'PT Fiktif 1','FIK-001',120)];
  const directory={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:owner}},pages:[
    {Payload:{Data:[{ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Amendment 1',RecordId:'newer'}]}}
  ]};
  const opts={periode:{from:{y:2025,m:1},to:{y:2025,m:1}}};
  const out=kkaPartnersTable(packageWith([vat('a2','01',0,rows),vat('a2','02',0,rows),directory],opts),2025);
  assert.deepEqual(summary(out,'Pembeli').slice(1,4),[null,null,null]);
  assert.match(summary(out,'Pembeli')[4],/0\/12.*2025-01/);
  assert.doesNotMatch(summary(out,'Pembeli')[4],/2025-02/);
});

test('L-12 uses identifiable VAT invoice snapshots while showing partial coverage and unresolved taxpayers',()=>{
  function snapshot(part,rows){
    const entry=vat(part,'01',1,rows),context=entry.cap.konteks;
    entry.cap.lengkap=false;context.cuplikanTampilan=true;
    context.spt={npwp:owner,jenis:'VAT_VATR',masa:'01012025',pemb:1,recordId:'fiktif-01-1'};
    delete entry.pages[0].IsSuccessful;
    return entry;
  }
  const number='Tax Invoice / Special Documents / Return Note / Cancellation Note - Number',base='Selling Price / Tax Base (Rupiah)';
  const buyers=snapshot('a2',[
    {[number]:'FIK-A1',[base]:'1.234,50','Buyer TIN':first,'Buyer Name':'Pembeli uji','Invoice Status':'APPROVED'},
    {[number]:'FIK-A2',[base]:'25,00','TIN / National ID / Passport Number':second,'Buyer Name':'Identitas gabungan'},
    {[number]:'FIK-A3',[base]:'900,00','Buyer TIN':first,'Status Faktur':'Dibatalkan'},
    {[number]:'FIK-A4',[base]:'5,00','DPP (Rp)':'6,00','Buyer TIN':first,'Status Faktur':'Aktif'},
    {[number]:'FIK-A5',[base]:'90,00','Buyer TIN':first,'Status Faktur':'Menunggu Validasi'}
  ]);
  const sellers=snapshot('b2',[{'Nomor Faktur Pajak':'FIK-B1','Dasar Pengenaan Pajak (Rp)':'0,00',
    'DPP Nilai Lain (Rp)':'400,00','NPWP Penjual':second,'Nama Penjual':'Pemasok uji'}]);
  const entries=[vat('a2','01',0,[invoice(first,'Versi lama','FIK-A0',999)]),buyers,sellers];
  const result=kkaPartnersTable(packageWith(entries),2025);
  assert.deepEqual(summary(result,'Pembeli').slice(1,4),[1,2,1259.5]);
  assert.deepEqual(summary(result,'Pemasok').slice(1,4),[1,1,0]);
  assert.match(summary(result,'Pembeli')[4],/Sebagian.*Cuplikan.*2025-01.*1 baris tanpa status.*1 dokumen tanpa NPWP.*2 baris/);
  const [rank]=ranking(result,'Pembeli');
  assert.deepEqual(rank.slice(2,6),['Pembeli uji',first,1,1234.5]);
  assert.match(rank[8],/a2\.json.*baris 1.*Selling Price \/ Tax Base \(Rupiah\).*Buyer TIN/);
  assert.deepEqual(result.workbook.rows.find(r=>r[2]==='NPWP belum terkonfirmasi').slice(4,6),[1,25]);

  const empty=snapshot('b2',[]);
  empty.cap.halamanSumber=[{metode:'Tabel tampak',pencocokan:{awalTampilan:true,akhirTampilan:true,urutan:{id:'simulasi',halaman:1}}}];
  const emptyPeriod=summary(kkaPartnersTable(packageWith([empty]),2025),'Pemasok');
  assert.deepEqual(emptyPeriod.slice(1,4),[null,null,null]);
  assert.match(emptyPeriod[4],/1\/12 masa terverifikasi · 1 lampiran terverifikasi nol baris/);
  empty.pages[0].Payload.TotalRecords=10;
  const incomplete=summary(kkaPartnersTable(packageWith([empty]),2025),'Pemasok');
  assert.match(incomplete[4],/0\/12 masa terverifikasi · Cuplikan tabel 2025-01/);

  sellers.cap.konteks.spt.npwp=first;
  assert.deepEqual(summary(kkaPartnersTable(packageWith(entries),2025),'Pemasok').slice(1,4),[null,null,null]);
  const list={path:'spt/daftar.json',cap:{sumber:'sptdaftar',konteks:{npwp:owner}},pages:[
    {Payload:{Data:[{ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Amendment 2',RecordId:'fiktif-baru'}]}}
  ]};
  assert.deepEqual(summary(kkaPartnersTable(packageWith([...entries,list]),2025),'Pembeli').slice(1,4),[null,null,null]);
});

test('withholding identifies the recipient, excludes NPMP and distinguishes verified empty populations',()=>{
  const row={WitholderTin:first,WitholderName:'Pemotong fiktif',WithholdingSlipsNumber:'BP-FIK-001',
    WithholdingSlipsStatus:'NORMAL',EmployeeTin:owner,TaxPeriodCode:'01012025',TaxBase:70};
  const kinds=['BP21','BP26','BPA1','BPA2','BPCY','BPPU','BPSP'];
  const empty=kinds.map(kind=>slip(kind,[]));
  assert.deepEqual(summary(kkaPartnersTable(packageWith(empty),2025),'Pemotong').slice(1,4),[0,0,0]);
  const legacy=kinds.map(kind=>slip(kind,[],10000));
  assert.deepEqual(summary(kkaPartnersTable(packageWith(legacy),2025),'Pemotong').slice(1,4),[null,null,null]);
  const legacyBpu=slip('BPPU',[row,{...row,EmployeeTin:second,WithholdingSlipsNumber:'BP-LAIN',TaxBase:500}],10000);
  const out=kkaPartnersTable(packageWith([legacyBpu,slip('NPMP',[row]),...legacy.filter(e=>e!==legacy[5])]),2025);
  assert.deepEqual(summary(out,'Pemotong').slice(1,4),[1,1,70]);
  assert.match(summary(out,'Pemotong')[4],/Sebagian.*0\/7.*1 baris/);
  assert.deepEqual(ranking(out,'Pemotong')[0].slice(3,7),[first,1,70,100]);
});

test('KKA ranks readable Coretax withholding and identifies visible documents that still need review',()=>{
  const row={'NPWP Penerima Penghasilan':owner,'Masa Pajak':'Januari 2025',
    'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-1','NPWP Pemotong':first,
    'Nama Pemotong':'Pemotong contoh','Dasar Pengenaan Pajak (Rp)':'1.234,50',Status:'Normal'};
  const entry=slip('BPPU',[
    row,
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-2','NPWP Pemotong':second,'Dasar Pengenaan Pajak (Rp)':'0'},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-3',Status:''},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-4','Dasar Pengenaan Pajak (Rp)':'—'},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-5',Status:'Dibatalkan'},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-6','NPWP Penerima Penghasilan':second},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-7','Masa Pajak':'Januari 2024'},
    {...row,'Nomor Bukti Pemotongan/Pemungutan':'SIMULASI-8','Mata Uang':'USD'}
  ]);
  const out=kkaPartnersTable(packageWith([entry]),2025);
  assert.deepEqual(summary(out,'Pemotong').slice(1,4),[2,2,1234.5]);
  assert.match(summary(out,'Pemotong')[4],/3 baris tabel Coretax memerlukan pemeriksaan status, nilai, atau mata uang/);
  assert.deepEqual(ranking(out,'Pemotong').map(r=>[r[3],r[5],r[8]]),[
    [first,1234.5,entry.path],[second,0,entry.path]
  ]);
  entry.pages[0].Payload={Data:[{...row,Status:''}],TotalRecords:1};
  const unread=kkaPartnersTable(packageWith([entry]),2025);
  assert.deepEqual(summary(unread,'Pemotong').slice(1,4),[null,null,null]);
  assert.match(summary(unread,'Pemotong')[4],/1 baris tabel Coretax memerlukan pemeriksaan/);
  assert.ok(unread.workbook.rows.some(r=>r[8]===entry.path));
});
