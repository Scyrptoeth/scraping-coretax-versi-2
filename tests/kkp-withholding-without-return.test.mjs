import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assessLine,buildIndex,completeIndexBook,indexStatus} from '../extension/analisis/kkp-index.js';
import {findingsFor} from '../extension/analisis/findings.js';
import {confirmedAbsentPeriods} from '../extension/analisis/indicative-source.js';
import {indexPackage} from '../extension/analisis/model.js';

const year='2025',owner='0000000000000021',aggregate='badan-fiktif';
const filing=(code,period,id)=>({RecordId:id,TaxpayerAggregateIdentifier:aggregate,ReturnSheetTypeCode:code,
  TaxPeriodCode:period,ReturnSheetModel:'Normal',ReturnSheetStatusCode:'SUBMITTED'});
function fixture(extra=[]){
  const annual=filing('ICT_RCITR','01122025','annual');
  const accounts=[['5311','1200'],['5312',300],['5315',90],['5316',40],['5317',70],['5319',0]];
  const body={MainFormData:{TaxYear:2025,AccountingPeriodStart:1,AccountingPeriodEnd:12},
    L1bFormData:{L1bTreeData:accounts.map(([AccountCode,Amount])=>({Data:{AccountCode,Amount}}))}};
  const entry=(path,Payload,cap)=>({path,cap:{lengkap:true,konteks:{npwp:owner},...cap},pages:[{IsSuccessful:true,Payload}]});
  const records=[annual,...extra];
  const directory=entry('spt/daftar.json',{TotalRecords:records.length,Data:records},
    {total:records.length,baris:records.length,payload:{First:0,Filters:[],isArchieved:false,TaxpayerAggregateIdentifier:aggregate}});
  const parent=entry('spt/BADAN/2025/p00_annual/induk.json',{FormData:JSON.stringify(body)});
  const report={valid:true,manifestHash:'fiktif'},manifest={wp:{npwp:owner},gagal:[],opsi:{
    periode:{from:{y:2025,m:1},to:{y:2025,m:12}},jenisSpt:['ICT_RCITR','ICT_WITR','ICT_WTR','VAT_VATR']}};
  return {entries:[directory,parent],report,manifest,directory,body,parent};
}
const refs=['PPH2126/C.2.1','UNIFIKASI/G.2.1','UNIFIKASI/K.2.1'];
const provisional=(pkg)=>buildIndex(indexPackage(pkg),year).groups.filter(g=>refs.includes(g.key)&&g.lines[0].withoutReturn);

test('verified annual absence opens three KKP indices, with independently traceable initial values and review',()=>{
  const p=indexPackage(fixture()),index=buildIndex(p,year);
  const groups=index.groups.filter(g=>refs.includes(g.key)&&g.lines[0].withoutReturn);
  assert.deepEqual(groups.map(g=>[g.key,g.lines[0].period,g.lines[0].amount,g.lines[0].prefill]),
    [[refs[0],year,0,1500],[refs[1],year,0,110],[refs[2],year,0,90]]);
  assert.equal(findingsFor(p,year,[]).length,0);
  const group=groups[0],line=group.lines[0];
  assert.match(line.source,/spt\/daftar\.json[\s\S]*L1bFormData.*5311/);
  assert.deepEqual(line.details.map(r=>[r.Akun,r['Biaya (Rp)']]),[['5311',1200],['5312',300]]);
  assert.equal(indexStatus(group,new Map()).tested,0);
  const reviewed=assessLine(line,{value:1300,document:'Daftar gaji fiktif',officer:'AR',note:'Cakupan gaji telah ditelusuri.',principal:20});
  const book=completeIndexBook(p,year,index,new Map([[line.id,reviewed]]),{});
  const data=book.find(s=>s.name==='SPT Data');
  assert.equal(data.rows[0][9],'Nilai awal pembanding');
  assert.ok(data.rows.some(r=>r[0]==='C.2.1'&&r[5]===0&&r[9]===1500));
  assert.equal(book.find(s=>s.name==='INDUK').rows[1][7],20);
  assert.equal(findingsFor(p,year,[reviewed]).filter(r=>r.source===reviewed.sumber).length,1);
});

const rewrite=(p)=>{p.parent.pages[0].Payload.FormData=JSON.stringify(p.body);};
const find=(p,key)=>buildIndex(indexPackage(p),year).groups.find(g=>g.key===key);

test('N.3 uses annual net sales when all months lack a filed VAT return and the Studio comparison trigger is met',()=>{
  const p=fixture(),account={Data:{AccountCode:'4020',Amount:4800000001}};
  p.body.L1bFormData.L1bTreeData.push(account);rewrite(p);
  const n3=find(p,'PPN/N.3');
  assert.deepEqual([n3.lines[0].period,n3.lines[0].amount,n3.lines[0].prefill],[year,0,4800000001]);
  assert.match(n3.lines[0].source,/spt\/daftar\.json[\s\S]*L1bFormData.*4020/);
  assert.match(n3.lines[0].explanation,/uji status PKP/i);
  assert.equal(findingsFor(indexPackage(p),year,[]).length,0);
  for(const amount of [4800000000,null,'4.800.000.001']){
    account.Data.Amount=amount;rewrite(p);assert.equal(find(p,'PPN/N.3'),undefined);
  }
  account.Data.Amount=4800000001;
  const filed=fixture([filing('VAT_VATR','01012025','vat-jan')]);
  filed.body.L1bFormData.L1bTreeData.push(account);rewrite(filed);
  assert.equal(find(filed,'PPN/N.3'),undefined);
});

test('registered rented premises open K.2.1 without a rent amount when the source can relate to the tax year',()=>{
  const p=fixture();p.body.L1bFormData.L1bTreeData.find(r=>r.Data.AccountCode==='5315').Data.Amount=0;rewrite(p);
  const rent={LocationIsRented:'true',RentStartDate:'2024-11-01',RentEndDate:'2025-03-01'};
  const address={path:'profil/alamat.json',cap:{lengkap:true,baris:1,total:1,konteks:{npwp:owner}},
    pages:[{IsSuccessful:true,Payload:{TotalRecords:1,Data:[rent]}}]};
  p.entries.push(address);
  const k21=find(p,'UNIFIKASI/K.2.1');
  assert.deepEqual([k21.lines[0].amount,k21.lines[0].prefill,k21.lines[0].partial],[0,null,true]);
  assert.equal(k21.lines[0].details[0]['Biaya (Rp)'],0);
  assert.match(k21.lines[0].source,/profil\/alamat\.json/);
  assert.equal(k21.support[0]['Akhir sewa'],'2025-03-01');
  rent.RentEndDate='2024-12-31';assert.equal(find(p,'UNIFIKASI/K.2.1'),undefined);
  rent.RentEndDate=null;rent.RentStartDate=null;
  assert.match(find(p,'UNIFIKASI/K.2.1').support[0].Keterangan,/Masa sewa belum terkonfirmasi/);
  address.cap.konteks.npwp='0000000000000022';assert.equal(find(p,'UNIFIKASI/K.2.1'),undefined);
  address.cap.konteks.npwp=owner;p.manifest.gagal.push({sumber:'alamat'});
  assert.equal(find(p,'UNIFIKASI/K.2.1'),undefined);
});

test('filed, filtered, contradictory or incomplete sources cannot establish a zero comparison',()=>{
  assert.deepEqual(provisional(fixture([filing('ICT_WTR','01012025','filed')])).map(g=>g.key),[refs[0]]);
  assert.deepEqual(provisional(fixture([filing('ICT_WTR','01022025','filed')])).map(g=>g.key),[refs[0]]);
  assert.deepEqual(provisional(fixture([filing('ICT_WITR','01012025','filed')])).map(g=>g.key),refs.slice(1));
  for(const mutate of [
    p=>{p.directory.cap.lengkap=false;},p=>{p.directory.cap.payload.Filters=['Fiktif'];},
    p=>{p.directory.cap.halamanSumber=[{pencocokan:{morePagesAvailable:true}}];},
    p=>{p.directory.pages[0].Payload.Data[0].TaxReturnTypeCode='ICT_WITR';},
    p=>{p.directory.pages[0].Payload.Data[0].RecordId='another-annual';},
    p=>{p.manifest.gagal=[{sumber:'sptdaftar'}];},p=>{p.manifest.opsi.periode.from.m=2;},
    p=>{p.report.valid=false;},p=>{p.body.MainFormData.AccountingPeriodStart=4;},
    p=>{p.parent.cap.konteks.npwp='0000000000000089';},p=>{p.body.CurrencyCode='USD';}
  ]){
    const p=fixture();mutate(p);p.parent.pages[0].Payload.FormData=JSON.stringify(p.body);
    assert.equal(provisional(p).length,0);
  }
  const p=fixture();p.body.L1bFormData.L1bTreeData[1].Data.Amount=null;
  p.parent.pages[0].Payload.FormData=JSON.stringify(p.body);
  const [payroll]=provisional(p);
  assert.equal(payroll.lines[0].prefill,null);
  assert.equal(payroll.lines[0].amount,0);
  assert.equal(payroll.lines[0].partial,true);
});

test('a complete consecutive Coretax directory can establish absence even with SPOP rows',()=>{
  const native=fixture([{...filing('LBT_LBTR','01122025','spop'),TaxTypeCode:'LBT_LBT'}]);
  assert.deepEqual(provisional(native).map(g=>g.key),refs);

  const p=fixture([filing('LBT_LBTR','01122025','spop')]),e=p.directory;
  const names=['SPT PPh Badan Rupiah','Surat Pemberitahuan Objek Pajak Pajak Bumi dan Bangunan'];
  const rows=names.map((name,i)=>({'Jenis Surat Pemberitahuan Pajak':name,'Masa Pajak':'Januari - Desember 2025',
    'Model SPT':'Normal','Status SPT':'Dilaporkan','Nomor Bukti Penerimaan':i?'':'BPE-UJI-BADAN'}));
  const report={id:'uji-daftar',pages:2,rows:2,total:null,fromFirst:true,toLast:true,filtered:false,note:''};
  Object.assign(p.parent.cap.konteks,{cuplikanTampilan:true,spt:{jenis:'ICT_RCITR',masa:'01122025',pemb:0,nomor:'BPE-UJI-BADAN'}});
  delete e.cap.payload;
  Object.assign(e.cap,{lengkap:false,total:null,halaman:2});
  e.pages=rows.map(row=>({Payload:{Data:[row]}}));
  e.cap.halamanSumber=rows.map((_,i)=>({metode:'Tabel tampak',baris:1,
    klasifikasiSpt:{barisSumber:1,barisDilewati:0},
    pencocokan:{ownerEvidence:'Panel WP pada SPT Dilaporkan',indexScope:'Daftar SPT lintas masa',
      halamanDaftar:i+1,nomorHalamanSumber:i+1,daftarPratinjau:{...report},columns:Object.keys(rows[0])}}));
  assert.deepEqual(provisional(p).map(g=>g.key),refs);
  const differentReceipt=structuredClone(p);
  differentReceipt.parent.cap.konteks.spt.nomor='BPE-LAIN';
  assert.equal(provisional(differentReceipt).length,0);
  const byRange=structuredClone(p);
  byRange.directory.cap.halamanSumber.forEach(({pencocokan:proof},i)=>{
    delete proof.nomorHalamanSumber;
    proof.rentangDaftar={first:i+1,last:i+1,total:2};
    proof.daftarPratinjau.total=2;
  });
  assert.deepEqual(provisional(byRange).map(g=>g.key),refs);
  byRange.directory.cap.halamanSumber[1].pencocokan.rentangDaftar.first=1;
  assert.equal(provisional(byRange).length,0);
  const partlyFiled=structuredClone(p),partlyDirectory=partlyFiled.directory;
  const third={...rows[0],'Jenis Surat Pemberitahuan Pajak':'SPT Masa PPh Unifikasi','Masa Pajak':'Januari 2025',
    'Nomor Bukti Penerimaan':''};
  partlyDirectory.pages.push({Payload:{Data:[third]}});
  partlyDirectory.cap.halamanSumber.push(structuredClone(partlyDirectory.cap.halamanSumber[0]));
  Object.assign(partlyDirectory.cap,{baris:3,halaman:3});
  partlyDirectory.cap.halamanSumber.forEach(({pencocokan:proof},i)=>{
    proof.nomorHalamanSumber=proof.halamanDaftar=i+1;
    Object.assign(proof.daftarPratinjau,{pages:3,rows:3});
  });
  const detail={path:'spt/UNIFIKASI/2025-01/p00_linked/induk.json',
    cap:{lengkap:true,konteks:{npwp:owner,spt:{jenis:'ICT_WTR',masa:'01012025',pemb:0}}},
    pages:[{Payload:{}}]};
  partlyFiled.entries.push(detail);
  const absent=confirmedAbsentPeriods(indexPackage(partlyFiled),year,'UNIFIKASI');
  assert.equal(absent.size,11);
  assert.equal(absent.has('2025-01'),false);
  detail.path='spt/UNIFIKASI/2025-02/p00_linked/induk.json';
  detail.cap.konteks.spt.masa='02022025';
  assert.equal(confirmedAbsentPeriods(indexPackage(partlyFiled),year,'UNIFIKASI').size,0);
  for(const mutate of [
    x=>{x.cap.halamanSumber[0].pencocokan.daftarPratinjau.filtered=true;},
    x=>{x.cap.halamanSumber[1].pencocokan.nomorHalamanSumber=3;},
    x=>{x.cap.halamanSumber[1].pencocokan.morePagesAvailable=true;},
    x=>{x.cap.halamanSumber[0].klasifikasiSpt.barisDilewati=1;},
    x=>{x.pages[1].Payload.Data[0]=x.pages[0].Payload.Data[0];},
    x=>{x.pages[1].Payload.Data[0].NPWP='0000000000000089';},
    x=>{x.pages[1].Payload.Data[0]['Jenis Surat Pemberitahuan Pajak']='Jenis di luar kamus';},
    x=>{x.pages[0].Payload.Data[0]['Status SPT']='Draf';}
  ]){
    const changed=structuredClone(p);mutate(changed.directory);
    assert.equal(provisional(changed).length,0);
  }
});
