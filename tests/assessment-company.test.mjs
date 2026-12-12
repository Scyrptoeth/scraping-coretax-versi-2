import assert from 'node:assert/strict';
import test from 'node:test';
import {companyAssessment,receivedWithholding} from '../extension/analisis/assessment-company.js';
import {directCreditFindings} from '../extension/analisis/direct-finding-credits.js';
import {workpaper} from '../extension/analisis/findings.js';
import {finishHomeTable,homeDigest,homeRowStamp} from '../extension/app-home-coverage.js';
import {ledgerPayments} from '../extension/analisis/temporary-findings-installments.js';
import {calculateCompanyIncomeTax} from '../extension/analisis/company-income-tax.js';
import {assessLine,indexSheets,restoreIndexedRows} from '../extension/analisis/kkp-index.js';

const year='2025',owner='0000000000000010';
test('corporate workpaper uses normal or 31E rates on rounded PKP and distinguishes zero from unavailable inputs',()=>{
  const taxableIncome=610000999;
  const ordinary=calculateCompanyIncomeTax(year,{taxableIncome,regime:'ordinary'});
  assert.equal(ordinary.rounded,610000000);assert.equal(ordinary.tax,134200000);
  const rate=(grossTurnover,pkp=taxableIncome)=>calculateCompanyIncomeTax(year,{taxableIncome:pkp,grossTurnover,regime:'facility'});
  assert.deepEqual([rate(6000000000).preferred,rate(6000000000).regular,rate(6000000000).tax],[488000000,122000000,80520000]);
  assert.equal(rate(4800000000).tax,67100000);assert.equal(rate(50000000000).preferred,58560000);
  assert.equal(rate(4800000000,99).tax,0);
  for(const turnover of [0,50000000001,NaN])assert.throws(()=>rate(turnover),/peredaran bruto/);
  assert.throws(()=>calculateCompanyIncomeTax('2021',{taxableIncome,regime:'ordinary'}),/2022/);
  assert.throws(()=>calculateCompanyIncomeTax(year,{regime:'ordinary'}),/PKP/);
  assert.throws(()=>calculateCompanyIncomeTax(year,{taxableIncome}),/dasar tarif/);
});

test('reviewed calculation keeps the tariff inputs through workfile restore and Excel and never assigns principal automatically',()=>{
  const line={id:'fiktif#MainFormData.IncomeTaxInAYear',ref:'B.11',tax:'PPh Badan',period:year,topic:'PPh terutang',version:1,
    amount:134200000,source:'Induk fiktif',companyTaxCalculator:true};
  const companyTaxInputs={taxableIncome:610000999,regime:'facility',grossTurnover:6000000000};
  const input={value:80520000,document:'Bukti fiktif',officer:'AR',note:'Dasar pengenaan telah diuji.',companyTaxInputs};
  const assessed=assessLine(line,input),index={byId:new Map([[line.id,line]])};
  assert.equal(assessed.principal,null);
  assert.match(assessed.fakta,/Pasal 31E.*6\.000\.000\.000.*488\.000\.000.*80\.520\.000/);
  assert.deepEqual(restoreIndexedRows([assessed],[assessed],index),[assessed]);
  assert.throws(()=>restoreIndexedRows([{...assessed,companyTaxInputs:{...companyTaxInputs,grossTurnover:7000000000}}],[assessed],index),/berbeda dari hasil hitung/);
  assert.throws(()=>assessLine({...line,companyTaxCalculator:false},input),/tidak sesuai dengan indeks/);
  const sheet=indexSheets({ref:line.ref,lines:[line]},new Map([[line.id,assessed]]));
  assert.equal(sheet.rows[6][4],80520000);assert.equal(sheet.rows[6][10],assessed.fakta);
});
function fixture(){
  const main={TaxYear:2025,FiscalNetIncomeAfterTax:1000999,TaxableIncome:1000000,IncomeTaxInAYear:220000,
    TotalIncomeTaxOverseas:200,UnderpaymentIncomeTax:219800,AccountingPeriodStart:1,AccountingPeriodEnd:12};
  const parts=new Map();
  function annex(part,records) {
    const path='spt/BADAN/2025/p00_contoh/'+part+'.json',cap={lengkap:true,total:records.length,konteks:{npwp:owner}};
    parts.set(part,{path,cap,pages:[{Payload:{Data:records,TotalRecords:records.length}}]});
  }
  annex('induk',[{MainFormData:main}]);annex('l3',[]);annex('l11a-2',[]);
  for(const [group,max] of [[1,5],[2,2],[3,5]])for(let k=1;k<=max;k++)annex('l9-'+group+'-'+k,[]);
  annex('l9-1-2',[{FiscalYearValue:500}]);
  const form={id:'contoh',type:'BADAN',period:year,year,version:0,parts,meta:{TaxPeriodCode:'01122025'}};
  const slip={EmployeeTin:owner,WitholderTin:'0000000000000011',TaxArticle:'Pasal 22',TaxPeriodCode:'01012025',
    WithholdingSlipsStatus:'NORMAL',IncomeTax:70,WithholdingSlipsNumber:'FIKTIF-1'};
  const entry={path:'bukti-potong-lawan/2025/BPPU.json',cap:{lengkap:true,total:1,konteks:{npwp:owner,tahun:year,jenis:'BPPU'},
    payload:{First:0,TaxYear:'2025',WithholdingSlipsType:'BPPU',IncomeRecipientTin:owner,Filters:[]}},pages:[{Payload:{Data:[slip],TotalRecords:1}}]};
  const pkg={manifest:{wp:{npwp:owner}},forms:[form],entries:[entry]};
  const path=parts.get('induk').path,balance={id:path+'#balance',source:path+' · MainFormData.UnderpaymentIncomeTax'};
  const support=[{Kode:'A4020',Nilai:51000000000,Satuan:'IDR'},{Kode:'P25',Satuan:'IDR'}];
  const group={key:'BADAN/B.7',ref:'B.7',lines:[{id:'example/account-5314',amount:0},{id:'example/account-5321',amount:500}],
    support:[{Uraian:'Jumlah koreksi positif menurut SPT',Sumber:'contoh · L1 total',Nilai:500},
      {Uraian:'Biaya komersial · 5314',Sumber:'contoh · L1 5314',Nilai:2500},
      {Uraian:'Biaya komersial · 5321',Sumber:'contoh · L1 5321',Nilai:1000}]};
  const index={groups:[{key:'BADAN/B',support,lines:[balance]},group]};
  return {pkg,index,main,form,slip,entry,support,group,balance,run:(work={})=>companyAssessment(pkg,year,work,index)};
}

test('positive fiscal projections and observed domestic withholding stay separate from the aggregate credit on the return and assessed principal',()=>{
  const f=fixture(),r=f.run();
  assert.equal(r.mode,'indikasi');assert.equal(r.principal,null);assert.equal(r.period,'2025-12');
  assert.deepEqual(r.components,{baseCorrection:500,projectedCorrection:3000,declaredTax:220000,projectedTax:220660,
    observedWithholding:70,overseasField:200});
  assert.match(r.notes.join(' '),/Lampiran 3 yang terbaca memuat 0 baris/);
  const changed=f.run({rows:[{kkpLine:f.group.lines[1].id,menurutWp:500,menurutPetugas:500,evidence:'none',review:'Dalam pengujian'}]});
  assert.equal(changed.components.projectedTax,220440);assert.equal(changed.principal,null);
  assert.equal(f.run({rows:[{kkpLine:f.balance.id}]}),null);
});

test('issued slips do not add to KKA domestic credits even when the slip number matches',()=>{
  const f=fixture(),before=directCreditFindings(f.pkg,year);
  f.pkg.entries.push({path:'bukti-potong-terbit/2025-01/BPPU.json',cap:{sumber:'bpterbit',lengkap:true,total:1,
    konteks:{npwp:owner,tahun:2025,masa:1,jenis:'BPPU'}},pages:[{Payload:{Data:[{...f.slip,
      EmployeeTin:'0000000000000011',WitholderTin:owner,IncomeTax:7000}],TotalRecords:1}}]});
  assert.equal(receivedWithholding(f.pkg,year)?.amount,70);
  assert.deepEqual(directCreditFindings(f.pkg,year),before);
});

test('simulation presents reviewed gross tax separately from derived projections and assessed principal',()=>{
  const f=fixture(),source=f.form.parts.get('induk').path;
  const line={id:source+'#MainFormData.IncomeTaxInAYear',amount:220000,companyTaxCalculator:true};
  f.index.groups.push({key:'BADAN/B.11',lines:[line]});
  const row={kkpLine:line.id,menurutWp:line.amount,menurutPetugas:242000,review:'Dalam pengujian'};
  const result=f.run({rows:[row]});
  assert.equal(result.components.reviewedTax,242000);
  assert.equal(result.components.projectedTax,220660);
  assert.equal(result.principal,null);
  assert.equal(f.run({rows:[{...row,review:'Terjelaskan'}]}).components.reviewedTax,undefined);
});

test('credit comparison requires a domestic annex total and twelve ledger months for the same year and taxpayer',()=>{
  const f=fixture();
  f.main.InstallmentOfIncome=60;
  for(let m=1;m<=12;m++){
    const month=String(m).padStart(2,'0');
    f.pkg.entries.push({path:'bukubesar/'+year+'-'+month+'.json',cap:{lengkap:true,konteks:{npwp:owner}},
      pages:[{Payload:{Data:[],TotalRecords:0}}]});
  }
  const run=()=>directCreditFindings(f.pkg,year);
  const empty=run();
  assert.equal(empty.assessment.ready,false);assert.equal(empty.assessment.creditDifference,null);
  assert.equal(empty.scenario.creditChange,-190);assert.equal(empty.scenario.creditComparable,false);
  assert.deepEqual(empty.facts.map(x=>x.ruleId),['company-installments']);
  function attach(part,rows){
    f.form.parts.set(part,{path:'spt/BADAN/2025/p00_contoh/'+part+'.json',cap:{lengkap:true,total:rows.length,konteks:{npwp:owner}},
      pages:[{Payload:{Data:rows,TotalRecords:rows.length}}]});
  }
  const rows=[{RecordId:'A',TaxArticle:'Pasal 22',IncomeTax:25},{RecordId:'B',TaxArticle:'Pasal 24',IncomeTax:175}];
  attach('l3',rows);attach('l3-total',[{IncomeTax:200}]);
  assert.equal(run().assessment.creditDifference,-15);assert.equal(run().assessment.ready,true);
  assert.deepEqual(run().facts.map(x=>x.ruleId),['domestic-credits','company-installments']);
  rows[1].TaxArticle='Tidak terbaca';assert.equal(run().assessment.ready,false);rows[1].TaxArticle='Pasal 24';
  rows[1].RecordId='A';assert.equal(run().assessment.ready,false);rows[1].RecordId='B';
  attach('l3-total',[{IncomeTax:190}]);assert.equal(run().assessment.ready,false);attach('l3-total',[{IncomeTax:200}]);
  const july=f.pkg.entries.find(e=>e.path==='bukubesar/2025-07.json');
  july.pages[0].Payload={TotalRecords:1,Data:[{PeriodCode:'07072025',AccountingTypeCode:'Payment',RevenueCode:'411123',
    PaymentCode:'100',Amount:80,IsCancelled:false,RecordId:'impor-fiktif'}]};
  assert.equal(run().assessment.ready,false);assert.equal(run().scenario,null);
  july.pages[0].Payload.Data[0].PaymentCode='300';assert.equal(run().assessment.ready,true);
  july.cap.lengkap=false;assert.equal(run().scenario,null);assert.equal(run().assessment.ready,false);
});

test('eligibility and monthly anchors are limited to the declared reporting period, currency and evidenced ordinary rate',()=>{
  const f=fixture();
  f.support.forEach(r=>r.Satuan='Belum dinyatakan');
  assert.match(f.run().notes[0],/Jika angka induk dalam rupiah/);
  delete f.main.AccountingPeriodEnd;assert.equal(f.run().period,null);
  const changes=[
    g=>g.main.IncomeTaxInAYear=199999,g=>g.main.TaxableIncome=900000,
    g=>g.support[0].Nilai=50000000000,g=>g.form.parts.get('l9-1-2').cap.lengkap=false,
  ];
  for(const change of changes){const g=fixture();change(g);assert.equal(g.run().components.projectedTax,undefined);assert.equal(g.run().principal,null);}
  const other=fixture();other.main.MataUang='USD';assert.equal(other.run().principal,null);assert.match(other.run().notes.join(' '),/mata uang/i);
});

test('a later listed amendment, an ambiguous filing, and cross-taxpayer sources cannot generate a corporate project',()=>{
  const f=fixture();
  f.pkg.entries.push({path:'spt/daftar.json',cap:{konteks:{npwp:owner}},pages:[{Payload:{Data:[{RecordId:'later',
    ReturnSheetTypeCode:'ICT_RCITR',TaxPeriodCode:'01122025',ReturnSheetModel:'Amendment 1',ReturnSheetStatusCode:'SUBMITTED'}]}}]});
  assert.equal(f.run(),null);f.pkg.entries.pop();f.pkg.forms.push({...f.form,id:'other'});assert.equal(f.run(),null);
  f.pkg.forms.pop();f.main.TIN='0000000000000033';assert.equal(f.run(),null);
});

test('recipient, slip status, identity, currency, filter and full coverage constrain withholding evidence',()=>{
  for(const change of [f=>f.slip.EmployeeTin='0000000000000022',f=>f.slip.WithholdingSlipsStatus='REVISED',
    f=>f.slip.IncomeTaxCurrencyCode='USD',f=>f.slip.WithholdingSlipsNumber='',f=>f.entry.cap.lengkap=false,
    f=>f.entry.cap.payload.WithholderTin='filter',f=>f.entry.cap.total=12,f=>f.slip.TaxPeriodCode='12122024',
    f=>{const p=f.entry.pages[0].Payload;p.Data.push({...f.slip});p.TotalRecords=f.entry.cap.total=2;}]) {
    const f=fixture();change(f);
    assert.equal(f.run().components.observedWithholding,undefined);assert.equal(f.run().principal,null);
  }
  const f=fixture();f.slip.WithholdingSlipsStatus='CANCELLED';assert.equal(f.run().components.observedWithholding,0);
});

test('KKA L-8 records a partial BPPU subtotal separately from any comparable difference or principal',()=>{
  const f=fixture();
  f.entry.cap.total=null;
  f.entry.cap.payload.Rows=10000;
  f.entry.pages[0].Payload.TotalRecords=10000;
  assert.equal(receivedWithholding(f.pkg,year),null);
  const report=directCreditFindings(f.pkg,year);
  const row=report.table.rows.find(r=>r[1]==='Bukti PPh 22/23 yang terbaca dari laporan BPPU');
  assert.deepEqual(row?.slice(2,7),[null,70,null,null,f.entry.path]);
  assert.equal(report.assessment.ready,false);
  assert.equal(report.scenario,null);
  const out=workpaper(f.pkg,year,{rows:[],scopes:{kka:'verified'}},'kka','AR',f.index);
  const sheet=out.sheets.find(s=>s.name==='L-8 Temuan langsung');
  assert.ok(sheet.rows.some(r=>r.includes(row[1])&&r.includes(70)&&r.includes(f.entry.path)));
  const word=out.tables.find(t=>t.title==='L-8 · Rekonsiliasi kredit dan angsuran PPh Badan');
  assert.ok(word.rows.some(r=>r[1]===70));
  f.entry.pages[0].Payload.Data=[];
  const empty=directCreditFindings(f.pkg,year).table.rows.find(r=>r[1]===row[1]);
  assert.equal(empty[3],null);
});

test('BPPU from a verified report table supplies observed withholding with explicit article, amount and status',async()=>{
  const f=fixture(),row={'NPWP Penerima Penghasilan':owner,'NPWP Pemotong':'0000000000000011',
    'Nomor Bukti Pemotongan/Pemungutan':'BUKTI-UJI','Masa Pajak':'Januari 2025','Pasal Pajak':'Pasal 22',
    'Pajak Penghasilan (Rp)':'1.250,00',Status:'Normal'};
  const entry=f.entry,columns=Object.keys(row),context=await homeDigest([owner,year,'BPPU']);
  async function setRows(rows){
    const total=rows.length;
    entry.pages=[{Payload:{Data:rows,...(total?{}:{TotalRecords:0})}}];
    entry.cap={sumber:'bplawan',baris:total,catatan:[],konteks:{npwp:owner,tahun:year,jenis:'BPPU'},
      halamanSumber:[{metode:'Dari beranda Coretax',baris:total,pencocokan:{columns,morePagesAvailable:false,
        ...(total?{}:{nolPadaSumber:true}),dariBeranda:{buktiPotong:{tahun:year,jenis:'BPPU'},jumlahHalaman:1,barisSumber:total,
          totalTampilan:total,rentangUtuh:true,filterAktif:false,kosongPadaSumber:!total,
          buktiTabel:{versi:1,npwp:owner,konteksWp:context,sumber:'bplawan',halaman:[{dari:total?1:0,sampai:total,total,
            filterAktif:false,sidikBaris:await homeRowStamp(rows,columns)}]}}}}]};
    await finishHomeTable(entry);
    assert.equal(entry.cap.lengkap,true);
  }
  await setRows([row]);
  assert.deepEqual(receivedWithholding(f.pkg,year),{amount:1250,count:1,path:entry.path});
  entry.cap.halamanSumber[0].pencocokan.dariBeranda.buktiTabel.halaman[0].dari=2;
  assert.equal(receivedWithholding(f.pkg,year),null);
  await setRows([{...row,'Pajak Penghasilan (Rp)':'—'}]);
  assert.equal(receivedWithholding(f.pkg,year),null);
  await setRows([{...row,Status:'Pembetulan'}]);
  assert.equal(receivedWithholding(f.pkg,year),null);
  await setRows([]);
  assert.deepEqual(receivedWithholding(f.pkg,year),{amount:0,count:0,path:entry.path});
  entry.cap.halamanSumber[0].pencocokan.morePagesAvailable=true;
  assert.equal(receivedWithholding(f.pkg,year),null);
});

test('twelve verified monthly Coretax tables support PPh 25, while missing coverage only supports an observed subtotal',async()=>{
  const f=fixture(),paths=[];
  f.main.InstallmentOfIncome=12000;
  const months='Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
  const context=await homeDigest([owner,'buku-besar-simulasi']);
  for(const [i,name] of months.entries()){
    const month=String(i+1).padStart(2,'0'),code=month+month+year,path='bukubesar/'+year+'-'+month+'.json';
    const row={'Nomor Transaksi':'TX-'+month,Referensi:'BPN-'+month,'Jenis Pencatatan':'Pembayaran','Masa Pajak':name+' '+year,
      Jumlah:'1.234,00',KAP:'411126',KJS:'100',Dibatalkan:'false','Mata Uang':'IDR'};
    const rows=i===11?[]:[row],n=rows.length,columns=Object.keys(row);
    const selection={jenis:'rincian',ikutkanBatal:false,filterPembatalanSumber:'aktif',filterLainPadaSumber:false,
      cakupanOpsi:'sesuai',barisSumber:n,barisTersimpan:n,tidakDiketahui:0,konflikStatus:0,batalDilewati:0};
    const home={kodeMasa:code,lingkupMasaTerkonfirmasi:true,transaksiDibatalkan:'No',filterLain:false,barisMasaBelumDikonfirmasi:0,
      masaTidakDikenali:0,diLuarPeriode:0,jumlahHalaman:1,barisSumber:n,totalTampilan:n,
      rentangUtuh:true,filterAktif:true,kosongPadaSumber:!n,
      buktiTabel:{versi:1,sumber:'bb',npwp:owner,konteksWp:context,halaman:[{dari:n,sampai:n,total:n,
        filterAktif:true,sidikBaris:await homeRowStamp(rows,columns)}]}};
    const source={path,pages:[{Payload:{Data:rows,...(!n?{TotalRecords:0}:{})}}],cap:{sumber:'bb',baris:n,catatan:[],
      konteks:{npwp:owner,tahun:year,masa:i+1},halamanSumber:[{metode:'Dari beranda Coretax',baris:n,pemilihanBukuBesar:selection,
        pencocokan:{columns,morePagesAvailable:false,...(!n?{nolPadaSumber:true}:{}),dariBeranda:home}}]}};
    await finishHomeTable(source);
    assert.equal(source.cap.lengkap,true);
    paths.push(path);f.pkg.entries.push(source);
  }
  assert.deepEqual(ledgerPayments(f.pkg,year,'411126'),{value:13574,count:11,source:paths.join(' · ')});
  assert.equal(ledgerPayments(f.pkg,year,'411123').value,0);
  const march=f.pkg.entries.find(e=>e.path===paths[2]);
  const proof=march.cap.halamanSumber[0].pencocokan;
  proof.dariBeranda.lingkupMasaTerkonfirmasi=false;
  assert.equal(ledgerPayments(f.pkg,year,'411126'),null);
  proof.dariBeranda.lingkupMasaTerkonfirmasi=true;
  march.cap.lengkap=false;
  proof.morePagesAvailable=true;
  assert.equal(ledgerPayments(f.pkg,year,'411126'),null);
  assert.equal(ledgerPayments(f.pkg,year,'411123'),null);
  const credit=directCreditFindings(f.pkg,year),subtotal=credit.table.rows.find(r=>r[1]==='Subtotal angsuran PPh Pasal 25 yang terbaca');
  assert.deepEqual(subtotal?.slice(2,6),[null,13574,null,null]);
  assert.match(subtotal[7],/11 dari 12 masa terkonfirmasi lengkap/);
  assert.deepEqual(credit.facts,[]);
  const row=march.pages[0].Payload.Data[0];
  row.Referensi='—';
  const without=directCreditFindings(f.pkg,year).table.rows.find(r=>r[1]===subtotal[1]);
  assert.equal(without[3],12340);
  assert.ok(!without[6].includes(march.path));
});
