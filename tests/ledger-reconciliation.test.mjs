import assert from 'node:assert/strict';
import test from 'node:test';
import {reconcileLedgerTotals} from '../extension/analisis/ledger-reconciliation.js';
import {ledgerTotalProof,ledgerTotalsCoverage,ledgerTotalsVerified} from '../extension/ledger-coverage.js';
import {ledgerPaymentEvidence} from '../extension/analisis/temporary-findings-installments.js';

const wp='0000000000000088';
const filter={PropertyName:'PeriodCode',MatchMode:'equals',Value:'01012025'};
function fixture(){
  const cap=()=>({lengkap:true,konteks:{npwp:wp,masa:1,tahun:2025},payload:{Filters:[filter]}});
  const detail={path:'bukubesar/2025-01.json',cap:cap(),pages:[{Payload:{TotalRecords:2,Data:[
    {RecordId:'a',Amount:50,IsCancelled:false},{RecordId:'b',Amount:-30,IsCancelled:true}]}}]};
  const total={path:'bukubesar-total/2025-01.json',cap:cap(),pages:[{Payload:[{Key:'Total',Balance:901},{Key:'Filtered',Balance:20}]}]};
  const pkg={manifest:{wp:{npwp:wp}},entries:[total,detail]};
  return {detail,total,pkg,run:()=>reconcileLedgerTotals(pkg)[0]};
}
test('compare the signed balance to the filtered total for the same period and leave underlying movements intact',()=>{
  const f=fixture();assert.equal(f.run().Hasil,'Saldo cocok');assert.equal(f.run()['Baris total'],'Filtered');
  f.total.pages[0].Payload[1].Balance=0;assert.equal(f.run()['Selisih (Rp)'],20);
  f.detail.pages[0].Payload.Data=[];assert.equal(f.run()['Jumlah rincian (Rp)'],0);
  f.detail.cap.lengkap=false;assert.match(f.run().Cakupan,/baris tersimpan/);
  f.total.pages[0].Payload.splice(1);assert.equal(f.run()['Saldo pembanding (Rp)'],901);
});
test('a query limit repeated as a total cannot certify a complete population from observed balances',()=>{
  const f=fixture();
  f.detail.cap.total=null;Object.assign(f.detail.cap.payload,{First:0,Rows:10000});
  f.detail.pages[0].Payload.TotalRecords=10000;
  assert.equal(f.run().Hasil,'Saldo cuplikan cocok');
  assert.equal(f.run()['Selisih (Rp)'],0);
});
test('displayed book amounts and filtered balances support a snapshot comparison',()=>{
  const f=fixture();
  const row=amount=>({'Nomor Transaksi':'FIKTIF','Jenis Pencatatan':'Pembayaran','Masa Pajak':'Januari 2025',
    Jumlah:amount,'Mata Uang':'IDR'});
  f.detail.pages[0].Payload.Data=[row('50.125'),row('-30.025')];
  f.detail.cap.lengkap=false;
  f.total.pages[0].Payload[1]={Key:'Filtered',Saldo:'20.100'};
  assert.equal(f.run()['Saldo pembanding (Rp)'],20100);
  assert.equal(f.run()['Selisih (Rp)'],0);
  assert.equal(f.run().Hasil,'Saldo cuplikan cocok');
  f.total.pages[0].Payload[1].Saldo='20.100,25';
  assert.equal(f.run()['Selisih (Rp)'],null);
});
test('missing ownership, period, currency, ID uniqueness, matching filters or an unambiguous source total withholds the difference',()=>{
  for(const change of [f=>f.total.cap.konteks.npwp='0000000000000099',f=>f.total.cap.konteks.masa=2,
    f=>f.pkg.manifest.gagal=[{path:'data/'+f.detail.path}],f=>f.detail.pages[0].Payload.Data[1].RecordId='a',
    f=>f.detail.cap.payload.Filters=[filter,{PropertyName:'IsCancelled',MatchMode:'equals',Value:'0'}],
    f=>f.detail.pages[0].Payload.Data[1].CurrencyCode='USD',f=>f.total.pages[0].Payload.push({Key:'Filtered',Balance:20})]){
    const f=fixture();change(f);assert.equal(f.run()['Selisih (Rp)'],null);
  }
});
test('captured detail may exclude cancellations while the total still includes them',()=>{
  const f=fixture();
  for(const [entry,jenis] of [[f.detail,'rincian'],[f.total,'total']]){
    delete entry.cap.payload;entry.cap.halamanSumber=[{pemilihanBukuBesar:{jenis,ikutkanBatal:false,
      filterPembatalanSumber:'tanpa-filter-pembatalan',filterLainPadaSumber:false,konflikStatus:0,tidakDiketahui:0}}];
  }
  f.detail.pages[0].Payload.Data.pop();assert.equal(f.run()['Selisih (Rp)'],null);
  f.total.cap.halamanSumber[0].pemilihanBukuBesar.filterPembatalanSumber='aktif';assert.equal(f.run()['Selisih (Rp)'],30);
});

test('equal net balances with offsetting movements remain distinct from matching components',()=>{
  const f=fixture(),[credit,debit]=f.detail.pages[0].Payload.Data;
  credit.AmountLeft=2;debit.AmountLeft=-3;
  Object.assign(f.total.pages[0].Payload[1],{Debit:-40,Credit:60,DebitLeft:-3,CreditLeft:7});
  const r=f.run();
  assert.equal(r['Selisih (Rp)'],0);
  assert.equal(r.Hasil,'Komponen saldo berbeda');
  assert.equal(r['Selisih debit (Rp)'],10);
  assert.equal(r['Selisih kredit (Rp)'],-10);
  assert.equal(r['Selisih sisa debit (Rp)'],0);
  assert.equal(r['Selisih sisa kredit (Rp)'],-5);
  delete credit.AmountLeft;
  assert.equal(f.run()['Selisih sisa debit (Rp)'],null);
  assert.equal(f.run()['Selisih sisa kredit (Rp)'],null);
});

test('source notes expose inconsistencies inside the totals and repeated overall values',()=>{
  const f=fixture(),total={Balance:20,Debit:-40,Credit:80,DebitLeft:0,CreditLeft:0};
  f.total.pages[0].Payload=[{Key:'Total',...total},{Key:'Filtered',...total}];
  const r=f.run();
  assert.match(r['Catatan saldo sumber'],/debit dan kredit/);
  assert.match(r['Catatan saldo sumber'],/Kelima nilai .*Filtered.*Total/);
});

function directFixture(){
  const {detail,total,pkg}=fixture();
  const aggregate='00000000-0000-4000-8000-000000000001';
  const filters=[filter,{PropertyName:'Amount',MatchMode:'notEquals',Value:0},
    {PropertyName:'IsCancelled',MatchMode:'equals',Value:'0'}];
  Object.assign(detail.cap,{sumber:'bb',payload:{First:0,Rows:100,TaxpayerAggregateIdentifier:aggregate,Filters:filters},
    baris:2,halaman:3,total:null});
  Object.assign(total.cap,{sumber:'bbtotal',payload:{TaxpayerAggregateIdentifier:aggregate,Filters:[...filters].reverse()}});
  total.cap.konteks.totalOf=detail.path;
  const rows=detail.pages[0].Payload.Data;
  for(const row of rows)Object.assign(row,{TaxpayerTIN:wp,TaxpayerAggregateIdentifier:aggregate,PeriodCode:filter.Value,CurrencyCode:'IDR',
    IsCancelled:false,AmountLeft:0,RevenueCode:'411126',PaymentCode:'100',
    AccountingTypeCode:row.Amount>0?'Payment':'OtherTaxReturn'});
  detail.pages=[[rows[0]],[rows[1]],[]].map(Data=>({IsSuccessful:true,Payload:{Data,TotalRecords:100}}));
  total.pages=[{IsSuccessful:true,Payload:[{Key:'Filtered',Debit:-30,Credit:50,DebitLeft:0,CreditLeft:0,Balance:20}]}];
  detail.cap.buktiCakupanBukuBesar=ledgerTotalProof(total.path,[0,1,2]);
  return {detail,total,pkg};
}

test('a contiguous native ledger and an independent matching scope certify a month without trusting the grid count',()=>{
  const {detail,total,pkg}=directFixture();
  assert.equal(ledgerTotalsVerified(pkg,detail),true);
  assert.match(reconcileLedgerTotals(pkg)[0].Cakupan,/Akhir paginasi terverifikasi/);
  let payments=ledgerPaymentEvidence(pkg,'2025','411126');
  assert.equal(payments.value,50);
  assert.equal(payments.completeMonths,1);
  total.pages[0].Payload[0].Balance=19;
  assert.equal(ledgerTotalsCoverage(detail,total,[0,1,2],wp),'saldo-berbeda');
  payments=ledgerPaymentEvidence(pkg,'2025','411126');
  assert.equal(payments.value,50);
  assert.equal(payments.completeMonths,0);
});

test('missing terminal pages, gaps, duplicates, wrong scope and offsetting movements cannot confirm a ledger',()=>{
  for(const change of [
    ({detail})=>detail.pages.pop(),
    ({detail})=>detail.cap.buktiCakupanBukuBesar.awalHalaman[1]=2,
    ({detail})=>detail.pages[1].Payload.Data[0].RecordId='a',
    ({total})=>total.cap.payload.Filters.pop(),
    ({detail})=>detail.pages[0].Payload.Data[0].IsCancelled=true,
    ({total})=>Object.assign(total.pages[0].Payload[0],{Debit:-40,Credit:60}),
    ({total})=>total.pages[0].Payload[0].Key='Total',
    ({total})=>total.cap.konteks.npwp='0000000000000009'
  ]){
    const fixture=directFixture();
    change(fixture);
    assert.equal(ledgerTotalsVerified(fixture.pkg,fixture.detail),false);
  }
});
