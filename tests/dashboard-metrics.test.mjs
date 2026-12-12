import assert from 'node:assert/strict';
import test from 'node:test';
import {dashboardMetrics} from '../extension/analisis/dashboard-metrics.js';
import {monthlySeries} from '../extension/analisis/design.js';
import {indexPackage} from '../extension/analisis/model.js';

const entry=(path,body,complete=true)=>({path,cap:{lengkap:complete},pages:[{IsSuccessful:true,Payload:body}]});
const result=(entries,year='2025')=>Object.fromEntries(dashboardMetrics(indexPackage({manifest:{},entries}),year).map(item=>[item.id,item]));
const vat=(period,revision,sales,balance)=>entry('spt/PPN/'+period+'/p'+revision+'_demo/induk.json',{
  TotalDeliveryOfGoodsAndServices:{SellingPrice:sales}, VATUnderOrOverPaid:{VAT:balance}
});
const annual=(revision,sales,tax)=>entry('spt/BADAN/2025/p'+revision+'_demo/induk.json',{
  L1cFormData:{L1cTreeData:[{Data:{AccountCode:'4020',Amount:sales}}]},
  MainFormData:{IncomeTaxInAYear:tax}
});
test('Insight keeps the latest monthly figures, a measured zero and gaps distinct across years',()=>{
  const pkg=indexPackage({manifest:{},entries:[
    vat('2025-03','00',900,0),vat('2025-03','01',0,0),vat('2025-01','00',15,0),
    vat('2024-12','00',730,0),vat('2025-02','00',null,null),
    entry('spt/PPH2126/2025-04/p00_demo/induk.json',{Form1A:{GrossIncome:120},A21IncomeTaxWithheld:0}),
    entry('spt/UNIFIKASI/2025-12/p00_demo/induk.json',{TotalIncomeTaxPaid:30})
  ]});
  const chart=Object.fromEntries(monthlySeries(pkg,'2025').map(({title,values})=>[title,values]));
  const points=values=>Array.from({length:12},(_,index)=>values[index+1]);
  assert.deepEqual(chart,{
    'Penyerahan PPN':points({1:15,2:null,3:0}),
    'Bruto PPh 21/26':points({4:120}),
    'PPh 21 dipotong':points({4:0}),
    'PPh Unifikasi disetor':points({12:30})
  });
  assert.deepEqual(monthlySeries(pkg,'2024'),[{title:'Penyerahan PPN',values:points({12:730})}]);
  assert.deepEqual(monthlySeries(pkg,'2026'),[]);
  assert.deepEqual(monthlySeries(pkg,''),[]);
});

test('corporate and VAT cards take latest filings, keep zero and link the contributing main forms',()=>{
  const a=annual('01',1000,0),jan=vat('2025-01','01',260,30),feb=vat('2025-02','00',300,-20);
  const m=result([annual('00',800,70),a,vat('2025-01','00',200,50),jan,feb,vat('2024-12','00',2000,500)]);
  assert.equal(m.sales.value,1000);assert.equal(m.tax.value,0);assert.deepEqual(m.sales.sources,[a.path]);
  assert.match(m.sales.detail,/akun 4020 di lampiran L1C/);
  assert.doesNotMatch(m.sales.detail,/FormData|TreeData|Amount/);
  assert.equal(m.supplies.value,560);assert.equal(m.vatDue.value,30);
  assert.deepEqual(m.vatDue.sources.slice().sort(),[jan.path,feb.path].sort());
  const missing=result([jan,vat('2025-02','00',null,null)]);
  assert.equal(missing.sales.value,null);assert.equal(missing.tax.value,null);
  assert.equal(missing.supplies.value,null);assert.equal(missing.vatDue.value,null);
  assert.equal(missing.supplies.observedValue,260);assert.equal(missing.vatDue.observedValue,30);
  assert.equal(missing.supplies.incomplete,true);
  assert.equal(result([feb]).vatDue.value,0);
});

test('listed returns reveal missing latest forms and prevent older values from being shown as current',()=>{
  const directory=entry('spt/daftar.json',{Data:[
    {ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Amendment 1',RecordId:'later'},
    {ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'02022025',ReturnSheetModel:'Normal',RecordId:'demo'},
    {ReturnSheetTypeCode:'ICT_RCITR',TaxPeriodCode:'01122025',ReturnSheetModel:'Amendment 1',RecordId:'company-later'}
  ]});
  const entries=[directory,vat('2025-01','00',600,10),vat('2025-02','00',350,-20),annual('00',1000,50)];
  const m=result(entries);
  const [series]=monthlySeries(indexPackage({manifest:{},entries}),'2025');
  assert.deepEqual(series.values.slice(0,2),[undefined,350]);
  assert.equal(m.sales.value,null);assert.equal(m.tax.value,null);
  assert.equal(m.supplies.value,null);assert.equal(m.supplies.observedValue,350);
  assert.equal(m.vatDue.observedValue,0);assert.match(m.vatDue.detail,/1 dari 2/);
  assert.ok(m.supplies.sources.includes(directory.path));
});

test('VAT dashboard keeps clearly labelled snapshot amounts separate from complete totals',()=>{
  const owner='0000000000000017';
  const total='Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)',balance='PPN kurang atau (lebih) bayar';
  const snapshot=entry('spt/PPN/2025-01/p00_demo/induk.json',{Data:[
    {Tabel:'Isian berlabel',Baris:1,Kolom:total+' · Harga Jual','Isian pada formulir':'3.456'},
    {Tabel:'Isian berlabel',Baris:2,Kolom:balance+' · PPN','Isian pada formulir':'0'}
  ]},false);
  snapshot.cap.konteks={npwp:owner,bagian:'induk',cuplikanTampilan:true,spt:{jenis:'VAT_VATR',masa:'01012025',pemb:0,recordId:'demo'}};
  const measure=()=>Object.fromEntries(dashboardMetrics(indexPackage({manifest:{wp:{npwp:owner}},entries:[snapshot]}),'2025').map(item=>[item.id,item]));
  let m=measure();
  assert.equal(m.supplies.value,null);
  assert.equal(m.supplies.observedValue,3456);
  assert.match(m.supplies.detail,/1 masa menggunakan angka dari cuplikan induk/);
  assert.equal(m.vatDue.observedValue,0);
  const rows=snapshot.pages[0].Payload.Data;
  rows[0].Kolom=total+' · Harga Jual · DPP';
  assert.equal(measure().supplies.observedValue,null);
  rows[0].Kolom=total+' · DPP';
  assert.equal(measure().supplies.observedValue,null);
  rows[0].Kolom=total+' · DPP nilai lain';
  rows[1].Kolom=balance+' pada SPT yang dibetulkan sebelumnya · PPN';
  m=measure();
  assert.equal(m.supplies.observedValue,null);
  assert.equal(m.vatDue.observedValue,null);
  rows[1].Kolom=balance+' · PPN';
  rows.push({...rows[1],Baris:3,'Isian pada formulir':'1'});
  assert.equal(measure().vatDue.observedValue,null);
  rows.pop();
  snapshot.cap.konteks.spt.npwp='0000000000000018';
  assert.equal(measure().vatDue.observedValue,null);
});

test('ledger cards use distinct transactions, document each year criterion, threshold and sign',()=>{
  const pay={RecordId:'payment-1',PeriodCode:'12122025',PostingDate:'2026-01-05',AccountingTypeCode:'Payment',Amount:60,AmountLeft:30};
  const annualOnly={RecordId:'pay-2',PeriodCode:'01122025',PostingDate:'2025-04-15',AccountingTypeCode:'Payment',Amount:-8,AmountLeft:0};
  const debt={RecordId:'d',PeriodCode:'12122025',AccountingTypeCode:'TaxReturn',Amount:-50,AmountLeft:-12};
  const paidDebt={...debt,RecordId:'d2',AmountLeft:1};
  const cancellation={...pay,RecordId:'cancel',Amount:99,IsCancelled:true};
  const ordinary=entry('bukubesar/2025-12.json',{Data:[pay,debt,paidDebt,cancellation]});
  const all=entry('bukubesar/2025-setahun.json',{Data:[pay,annualOnly,debt,paidDebt,cancellation]});
  const m=result([ordinary,all]);
  assert.equal(m.payments.value,68);assert.equal(m.outstanding.value,12);
  assert.deepEqual(m.payments.sources,[ordinary.path,all.path]);
  assert.match(m.payments.detail,/1 pembayaran masuk menurut masa pajak bulanan dan 1 menurut tanggal/);
  assert.match(m.payments.detail,/1 pembayaran memiliki masa dan tanggal pada tahun berbeda/);
  const postingYear=result([ordinary,all],'2026');
  assert.equal(postingYear.payments.value,60);assert.equal(postingYear.outstanding.value,0);
  assert.match(postingYear.payments.detail,/0 pembayaran masuk menurut masa pajak bulanan dan 1 menurut tanggal/);
  const empty=result([]);assert.equal(empty.payments.value,null);assert.equal(empty.outstanding.value,null);
});

test('ledger cards distinguish unknown amount or overlapping unidentified rows from a measured zero',()=>{
  const r={PeriodCode:'01012025',AccountingTypeCode:'Payment',Amount:0,AmountLeft:0};
  const month=entry('bukubesar/2025-01.json',{Data:[r]},false);
  const all=entry('bukubesar/2025-setahun.json',{Data:[r]});
  assert.equal(result([month]).payments.value,0);
  assert.equal(result([month,all]).payments.value,null);
  assert.match(result([month,all]).payments.detail,/Penanda transaksi pada sumber belum cukup/);
  assert.equal(result([entry('bukubesar/2025-01.json',{Data:[{...r,Amount:null}]})]).payments.value,null);
  assert.equal(result([entry('bukubesar/2025-01.json',{Data:[{...r,Amount:-7,AmountLeft:null}]})]).outstanding.value,null);
});

test('ledger cards read verified display columns, including rupiah decimals and transaction dates',()=>{
  const payment={'Nomor Transaksi':'P-1','Jenis Pencatatan':'Pembayaran','Masa Pajak':'Januari 2025',
    'Tanggal Posting':'03-02-2026 10:04:05',Jumlah:'40.000,50','Nilai Sisa':'0',Dibatalkan:'Tidak'};
  const liability={'Nomor Transaksi':'D-1','Jenis Pencatatan':'Surat Pemberitahuan','Masa Pajak':'Januari 2025',
    'Tanggal Transaksi':'02-02-2025',Jumlah:'-25.000,25','Nilai Sisa':'-9.000,25',Dibatalkan:'Tidak'};
  const invalid={...payment,'Nomor Transaksi':'P-2',Jumlah:'70.000',Dibatalkan:'Ya'};
  const month=entry('bukubesar/2025-01.json',{Data:[payment,liability,invalid]},false);
  const metrics=result([month]);
  assert.equal(metrics.payments.value,40000.5);
  assert.equal(metrics.outstanding.value,9000.25);
  assert.equal(metrics.payments.incomplete,true);
  assert.match(metrics.payments.detail,/belum lengkap/);
  assert.equal(result([month],'2026').payments.value,40000.5);
});

test('flagged, inferred and unclassified payments stay distinct when a package carries a cancellation selection',()=>{
  const pay=(id,Amount,flags={})=>({RecordId:id,Amount,PeriodCode:'01012025',AccountingTypeCode:'Payment',...flags});
  const e=entry('bukubesar/2025-01.json',{Data:[pay('confirmed',19,{IsCancelled:'false'}),
    pay('cancelled',40,{Dibatalkan:'Ya'}),pay('unknown',80),pay('odd',90,{IsCancelled:'tergantung'})]});
  e.cap.halamanSumber=[{pemilihanBukuBesar:{jenis:'rincian',filterPembatalanSumber:'tanpa-filter-pembatalan',ikutkanBatal:true}}];
  let report=result([e]);assert.equal(report.payments.value,19);assert.match(report.payments.detail,/2 transaksi dengan status/);
  e.pages[0].Payload.Data.splice(1,1);
  e.cap.halamanSumber[0].pemilihanBukuBesar.filterPembatalanSumber='aktif';
  report=result([e]);assert.equal(report.payments.value,99);assert.match(report.payments.detail,/1 transaksi dengan status/);
  e.cap.sumberSalinanIdentik=[{halamanAsal:1,pemilihanBukuBesar:{filterPembatalanSumber:'batal'}}];
  assert.equal(result([e]).payments.value,null);
  delete e.cap.sumberSalinanIdentik;
  delete e.cap.halamanSumber;report=result([e]);assert.equal(report.payments.value,189);assert.match(report.payments.detail,/Angka sementara/);
});
