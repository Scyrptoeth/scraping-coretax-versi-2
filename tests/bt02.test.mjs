import assert from 'node:assert/strict';
import test from 'node:test';
import {reconcileIssuedPayments} from '../extension/analisis/bt02.js';
import {indexPackage} from '../extension/analisis/model.js';

const owner='0000000000000051',account='411124',year='2025',period='2025-12',periodCode='12122025';
const kinds=['BPPU','BPNR','BPSP','BPCY','BP26'];
function grid(path,rows,cap){
  return {path,cap:{lengkap:true,baris:rows.length,halaman:1,total:rows.length,konteks:{npwp:owner,tahun:2025,masa:12},...cap},
    pages:[{IsSuccessful:true,Payload:{Data:rows,TotalRecords:rows.length}}]};
}
const issue=(number,tax,other)=>({WitholderTin:owner,TaxPeriodCode:periodCode,FiscalYear:year,
  WithholdingSlipsNumber:number,WithholdingSlipsStatus:'NORMAL',EmployeeTin:'0000000000000025',
  TaxObjectCode:'24-104-01',TaxArticle:'PPh Pasal 23',TaxBase:400000,IncomeTax:tax,...other});
const payment=(number,amount,other)=>({RecordId:number,ReferenceNumber:'REF-'+number,TaxpayerTIN:owner,PeriodCode:periodCode,
  AccountingTypeCode:'Payment',AccountingTypeDetailCode:'CASH',TransactionType:'Credit',RevenueCode:account,PaymentCode:'100',
  CurrencyCode:'IDR',Amount:amount,PostingDate:'2026-01-12T00:00:00',IsCancelled:false,...other});

function casePackage({
  bills=[issue('BP-1',11000)],payments=[payment('P1',9000)],issuedKind='BPPU',
  missingKind='',partialKind='',ledgerCap={},withoutLedger=false,extra=[],gagal=[]
}={}){
  const slips=kinds.filter(kind=>kind!==missingKind).map(kind=>grid('bukti-potong-terbit/'+period+'/'+kind+'.json',
    kind===issuedKind?bills:[],{sumber:'bpterbit',lengkap:kind!==partialKind}));
  const ledger=withoutLedger?[]:[grid('bukubesar/'+period+'.json',payments,{sumber:'bb',...ledgerCap})];
  return indexPackage({entries:[...slips,...ledger,...extra],manifest:{wp:{npwp:owner},gagal},report:{valid:true}});
}
const result=opts=>reconcileIssuedPayments(casePackage(opts),year)[0];

test('BT-02 reuses issued status and deduplication rules and uses the ledger fiscal month for next-year postings',()=>{
  const original=issue('BP-1',9000,{IsReportedToTaxReturn:true});
  const amendment=issue('BP-2',3500,{WithholdingSlipsStatus:'AMENDMENT',TaxBase:500000});
  const cash=payment('P1',10000);
  const duplicatePayment={...cash};
  const cancelledPayment=payment('P2',45000,{IsCancelled:true});
  const annual=grid('bukubesar/2025-setahun.json',[cash],{sumber:'bb'});
  const {summary,details}=result({bills:[original,{...original},amendment,
    issue('BP-3',9000,{IsReportedToTaxReturn:false}),
    issue('BP-4',15000,{WithholdingSlipsStatus:'AMENDED'}),issue('BP-5',20000,{WithholdingSlipsStatus:'DELETED'})],
    payments:[cash,duplicatePayment,cancelledPayment],extra:[annual]});
  assert.equal(summary['Bukti aktif'],2);
  assert.equal(summary['PPh bukti terbitan'],12500);
  assert.equal(summary['Setoran buku besar'],10000);
  assert.equal(summary.Selisih,2500);
  assert.equal(summary.Hasil,'Indikasi kurang setor');
  for(const [name,count] of [['Bukti berulang',1],['Rekaman berulang',1],['Dibatalkan',1],['Tidak berlaku',2],['Kembar dengan bukti terlapor',1]]){
    assert.equal(details.filter(row=>row.Perlakuan===name).length,count,name);
  }
  const paid=details.find(row=>row.Perlakuan==='Payment');
  assert.equal(paid['Tanggal pembukuan'],'2026-01-12');
  assert.equal(paid['Berkas sumber'],'bukubesar/2025-12.json');
  assert.equal(paid.Halaman,1);
  assert.equal(paid.Baris,1);
});

test('BT-02 applies the Studio tolerance boundary and confirms zero only with enough source evidence',()=>{
  for(const [amount,resultName,delta] of [
    [11000,'Cocok',0],[10000,'Selisih dalam toleransi',1000],
    [9999,'Indikasi kurang setor',1001],[12000,'Setoran tercatat melebihi PPh',-1000]
  ]){
    const {summary}=result({payments:[payment('P1',amount)]});
    assert.equal(summary.Hasil,resultName);
    assert.equal(summary.Selisih,delta);
  }
  const zero=result({payments:[]}).summary;
  assert.equal(zero['Cakupan buku besar'],'Nol terkonfirmasi');
  assert.equal(zero['Setoran buku besar'],0);
  const missing=result({withoutLedger:true}).summary;
  assert.equal(missing['Cakupan buku besar'],'Belum tersedia');
  assert.equal(missing['Setoran buku besar'],null);
  assert.equal(missing.Selisih,null);
  assert.equal(result({ledgerCap:{lengkap:false}}).summary.Selisih,null);
  assert.equal(result({ledgerCap:{buktiCakupanBukuBesar:{metode:'Total terfilter Coretax'}}}).summary.Selisih,null);
});

test('BT-02 withholds a discrepancy when issues, ledger identity, currency, or repeated transactions are uncertain',()=>{
  for(const trial of [
    {missingKind:'BP26'},
    {partialKind:'BPNR'},
    {gagal:[{path:'bukti-potong-terbit/'+period+'/BPCY.json'}]},
    {bills:[issue('BP-1',11000,{WithholdingSlipsStatus:'OTHER'})]},
    {bills:[issue('BP-1',11000,{CurrencyCode:'USD'})]},
    {payments:[payment('P1',9000,{TaxpayerTIN:'0000000000000099'})]},
    {payments:[payment('P1',9000,{PeriodCode:'11112025'})]},
    {payments:[payment('P1',9000,{CurrencyCode:'USD'})]},
    {payments:[payment('P1',9000,{IsCancelled:null})]},
    {payments:[payment('P1',9000,{RevenueCode:null})]},
    {payments:[payment('P1',9000),payment('P1',11100)]}
  ]){
    const {summary}=result(trial);
    assert.equal(summary.Selisih,null);
    assert.notEqual(summary.Hasil,'Indikasi kurang setor');
  }
  const unassigned=result({bills:[issue('BP-1',11000,{TaxArticle:'',TaxObjectCode:'99-1'})]}).summary;
  assert.equal(unassigned.KAP,'Belum terpetakan');
  assert.equal(unassigned['Setoran buku besar'],null);
});

test('BT-02 compares debit Payment like Studio with an explicit note and includes adjustments and compensation as context',()=>{
  const foreignAccount='411127';
  const form=grid('spt/PPH2126/'+period+'/p00_fiktif/induk.json',[{MainFormData:{A26CarryForward:6000}}],{
    sumber:'sptisi',konteks:{npwp:owner,bagian:'induk',spt:{recordId:'fiktif',npwp:owner,tahun:2025,pemb:0,masa:periodCode,jenis:'ICT_WITR'}}});
  const {summary,details}=result({issuedKind:'BP26',bills:[issue('BP26-1',11000,{TaxArticle:'PPh Pasal 26',TaxObjectCode:'27-101-01'})],
    payments:[payment('P1',6500,{RevenueCode:foreignAccount,AccountingTypeDetailCode:'BT'}),
      payment('P2',-500,{RevenueCode:foreignAccount,TransactionType:'Debit'}),
      payment('P3',5000,{RevenueCode:foreignAccount,AccountingTypeCode:'Adjustment',AccountingTypeDetailCode:'CF'})],extra:[form]});
  assert.equal(summary.KAP,foreignAccount);
  assert.equal(summary['Setoran buku besar'],7000);
  assert.equal(summary.Selisih,4000);
  assert.match(summary.Catatan,/debit/);
  assert.match(summary.Catatan,/kompensasi/);
  assert.equal(summary['SPT PPh 21/26'],form.path);
  assert.equal(details.find(row=>row.Perlakuan==='Payment sisi debit')['Nilai dalam uji'],500);
  assert.equal(details.find(row=>row.Perlakuan==='Catatan penyesuaian')['Nilai dalam uji'],null);
  assert.equal(details.find(row=>row.Perlakuan==='Catatan kompensasi').Halaman,1);
});
