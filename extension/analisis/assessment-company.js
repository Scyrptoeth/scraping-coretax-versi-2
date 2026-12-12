import {normalizeId} from '../app-data.js';
import {withholdingCoverageVerified} from '../withholding-coverage.js';
import {findingFromWorkRow,findingReview} from './findings.js';
import {checkedCompanyEntry,checkedCompanyTable} from './kkp-company-annexes.js';
import {rowsOf,sptDay} from './model.js';
import {listedReturns,revisionProblem,usesOtherCurrency} from './return-source.js';
import {fiscalComparisons} from './fiscal-comparisons.js';
import {installmentComparison,ledgerPageCountProven} from './temporary-findings-installments.js';
import {displayedWithholding,isDisplayedWithholding} from './incoming-withholding.js';
import {sourceAmount} from './withholding-forms.js';
import {calculateCompanyIncomeTax,supportsCompanyTaxYear} from './company-income-tax.js';

const validMoney=Number.isSafeInteger;
const active=r=>!['Terjelaskan','Tidak relevan'].includes(r);

export function creditArticle(value){
  const article=/^(?:pasal|article)\s*(4|15|19|21|22|23|24|25|26|29)(?:\s*(?:ayat\s*)?\(\d+\))?$/i.exec(String(value??'').trim());
  return article?Number(article[1]):null;
}

export function lastCompanyReturn(pkg,year) {
  const forms=pkg.forms.filter(f=>f.type==='BADAN'&&f.period===year);
  const latest=Math.max(...forms.map(f=>f.version)),matches=forms.filter(f=>f.version===latest);
  if(matches.length!==1)return null;
  const f=matches[0],source=checkedCompanyEntry(pkg,f,'induk');
  if(!source)return null;
  const body=rowsOf(source);
  if(body.length!==1||!body[0].MainFormData)return null;
  const main=body[0].MainFormData,owner=normalizeId(pkg.manifest.wp?.npwp),env=source.pages[0].Payload??source.pages[0];
  if(env.IsFound===false||[main.TIN,body[0].TIN,env.TIN].filter(Boolean).some(v=>normalizeId(v)!==owner)||
    (main.TaxYear!=null&&String(main.TaxYear)!==year))return null;
  if(revisionProblem(listedReturns(pkg,year,'ICT_RCITR').get(year)||[],forms,f))return null;
  return {f,main,source,env,body:body[0]};
}

export function companyEndPeriod(f,main,year) {
  const end=sptDay(main.AccountingPeriodEnd);
  if(end)return end.slice(0,7);
  const codes=[f.parts.get('induk').cap.konteks?.spt?.masa,f.meta?.TaxPeriodCode].filter(Boolean).map(String);
  return codes.length&&codes.every(v=>v==='0112'+year)&&Number(main.AccountingPeriodStart)===1&&Number(main.AccountingPeriodEnd)===12?year+'-12':null;
}

export function receivedWithholdingEvidence(pkg,year) {
  const path='bukti-potong-lawan/'+year+'/BPPU.json',files=pkg.entries.filter(e=>e.path===path);
  if(files.length!==1||pkg.report?.valid===false)return null;
  const entry=files[0],cap=entry.cap||{},q=cap.payload,owner=normalizeId(pkg.manifest.wp?.npwp);
  if(!owner||normalizeId(cap.konteks?.npwp)!==owner||String(cap.konteks?.tahun)!==year||
    cap.konteks?.jenis&&cap.konteks.jenis!=='BPPU'||usesOtherCurrency(cap,cap.konteks,q)||!entry.pages?.length||
    entry.pages.some(p=>!p||p.IsSuccessful===false||p.Errors?.length||!Array.isArray((p.Payload??p).Data))||
    pkg.manifest.gagal?.some(f=>[path,'data/'+path].includes(typeof f==='string'?f:f?.path)))return null;
  const rows=rowsOf(entry);
  if(cap.baris!=null&&cap.baris!==rows.length||cap.halaman!=null&&cap.halaman!==entry.pages.length)return null;
  let home;
  if(q){
    if(normalizeId(q.IncomeRecipientTin)!==owner||String(q.TaxYear||'').slice(0,4)!==year||q.WithholdingSlipsType!=='BPPU'||
      q.First!==0||q.Filters?.length||[q.TaxPeriod,q.WithholderTin,q.WithholdingSlipsNumber,q.WithholdingSlipsStatus].some(v=>v!=null&&v!==''))return null;
  }else{
    const [observation]=cap.halamanSumber??[];
    home=observation?.pencocokan?.dariBeranda;
    const report=home?.buktiPotong,table=home?.buktiTabel;
    if(cap.sumber!=='bplawan'||entry.pages.length!==1||cap.halamanSumber?.length!==1||observation?.metode!=='Dari beranda Coretax'||
      report?.tahun!==year||report.jenis!=='BPPU'||home.filterAktif!==false||home.barisSumber!==rows.length||
      table?.versi!==1||table.sumber!=='bplawan'||table.npwp!==owner||!Array.isArray(table.halaman)||
      !table.halaman.length||table.halaman.length!==home.jumlahHalaman)return null;
    let covered=0;
    for(const page of table.halaman){
      if(!page||page.filterAktif!==false||page.dari!==(rows.length?covered+1:0)||!Number.isSafeInteger(page.sampai)||
        page.sampai<page.dari||page.sampai>rows.length||page.total!==home.totalTampilan||!/^[a-f\d]{64}$/.test(page.sidikBaris))return null;
      covered=page.sampai;
    }
    if(covered!==rows.length)return null;
  }
  let amount=0,count=0;const seen=new Set();
  for(const r of rows) {
    if(!r||typeof r!=='object'||usesOtherCurrency(r))return null;
    const displayed=home&&isDisplayedWithholding(r)?displayedWithholding(r,entry,owner):null;
    if(home&&!displayed)return null;
    const article=creditArticle(r.TaxArticle??(home?r['Pasal Pajak']:null));
    if(article===null)return null;
    if(article!==22&&article!==23)continue;
    const status=String(r.WithholdingSlipsStatus??(home?r.Status:'')??'').trim().toUpperCase(),code=String(r.TaxPeriodCode||'');
    const party=displayed?.id??normalizeId(r.WitholderTin||r.WithholderTin),number=displayed?.number??r.WithholdingSlipsNumber;
    const id=number&&party&&JSON.stringify([party,number]);
    if(!id||seen.has(id)||!displayed&&(normalizeId(r.EmployeeTin||r.IncomeRecipientTin)!==owner||
      !/^(0[1-9]|1[0-2])\1\d{4}$/.test(code)||code.slice(4)!==year||
      [r.FiscalYear,r.__Y].filter(v=>v!=null&&v!=='').some(v=>String(v)!==year)))return null;
    seen.add(id);
    if(['CANCELLED','DIBATALKAN'].includes(status)||r.IsCancelled===true)continue;
    const tax=displayed?displayed.tax:r.IncomeTax;
    if(status!=='NORMAL'||!validMoney(tax)||tax<0)return null;
    amount+=tax;count++;
  }
  const complete=cap.buktiCakupanBuktiPotong?withholdingCoverageVerified(entry,owner):
    (!home||home.rentangUtuh===true&&home.totalTampilan===rows.length)&&ledgerPageCountProven(entry,rows.length);
  return validMoney(amount)?{amount:complete||count?amount:null,count,path,complete}:null;
}

export function receivedWithholding(pkg,year){
  const evidence=receivedWithholdingEvidence(pkg,year);
  if(!evidence?.complete)return null;
  const {amount,count,path}=evidence;
  return {amount,count,path};
}

function fiscalProjection(pkg,year,work,index,annual,main) {
  const tax=sourceAmount(main.IncomeTaxInAYear),income=sourceAmount(main.FiscalNetIncomeAfterTax),taxable=sourceAmount(main.TaxableIncome);
  const turnover=annual.support?.find(r=>r.Kode==='A4020')?.Nilai;
  // Restrict this comparison to returns that already reconcile to an unreduced rate
  // and round positive taxable income to thousands. Other tax treatments need their own source.
  if(!supportsCompanyTaxYear(year)||![tax,income,taxable,turnover].every(validMoney)||turnover<=50000000000||taxable<=0||
    Math.floor(income/1000)*1000!==taxable||BigInt(tax)*100n!==BigInt(taxable)*22n)return null;
  const group=index.groups.find(g=>g.key==='BADAN/B.7');
  const declared=group?.support?.find(s=>s.Uraian==='Jumlah koreksi positif menurut SPT');
  if(!validMoney(declared?.Nilai))return null;
  const changes=fiscalComparisons(pkg,year,index),rows=work.rows??[];
  let delta=0;
  for(const code of ['5314','5321']) {
    const line=group.lines.find(l=>l.id.endsWith('/account-'+code));
    if(!line||line.partial||!validMoney(line.amount))return null;
    const reviews=rows.filter(r=>r.kkpLine===line.id),review=reviews[0];
    if(reviews.length>1)return null;
    const finding=review&&findingFromWorkRow(review,year);
    if(review&&(review.menurutWp!==line.amount||!validMoney(review.menurutPetugas)||!active(review.review)||
      finding&&!active(findingReview(work,finding,year))))return null;
    const value=review?review.menurutPetugas:changes.get(line.id)?.value;
    if(!validMoney(value))return null;
    delta+=value-line.amount;
  }
  if(!validMoney(delta)||!validMoney(income+delta)||income+delta<0)return null;
  const projected=calculateCompanyIncomeTax(year,{taxableIncome:income+delta,regime:'ordinary'}).tax;
  if(!validMoney(projected)||!validMoney(declared.Nilai+delta))return null;
  return {baseCorrection:declared.Nilai,projectedCorrection:declared.Nilai+delta,declaredTax:tax,projectedTax:projected};
}

export function companyAssessment(pkg,year,work,index) {
  year=String(year);
  const data=lastCompanyReturn(pkg,year);
  if(!data)return null;
  const {f,source,body,env,main}=data,annual=index.groups.find(g=>g.key==='BADAN/B');
  if(!annual)return null;
  // The assessment's existing reviewed-balance path owns this outcome, including validation.
  const balance=annual.lines.find(l=>l.source===source.path+' · MainFormData.UnderpaymentIncomeTax');
  if(balance&&(work.rows??[]).some(r=>r.kkpLine===balance.id))return null;
  const period=companyEndPeriod(f,main,year);
  const currencies=[f.meta?.CurrencyCode,env.CurrencyCode,body.CurrencyCode,main.CurrencyCode,
    annual.support?.find(r=>r.Kode==='P25')?.Satuan].filter(v=>v&&v!=='Belum dinyatakan');
  if(usesOtherCurrency(f.meta,env,body,main)||currencies.includes('Bertentangan atau tidak dikenali'))return {mode:'indikasi',principal:null,period,notes:['Mata uang sumber belum dapat disamakan dengan rupiah. Periksa induk dan bukti pembayaran.']};
  const notes=[],components={};
  const taxLine=index.groups.find(g=>g.key==='BADAN/B.11')?.lines.find(l=>l.id===source.path+'#MainFormData.IncomeTaxInAYear');
  const reviews=taxLine?(work.rows??[]).filter(r=>r.kkpLine===taxLine.id):[];
  const review=reviews[0],finding=review&&findingFromWorkRow(review,year);
  if(reviews.length===1&&taxLine.companyTaxCalculator&&review.menurutWp===taxLine.amount&&validMoney(review.menurutPetugas)&&
    review.menurutPetugas>=0&&active(review.review)&&(!finding||active(findingReview(work,finding,year)))){
    components.reviewedTax=review.menurutPetugas;
    notes.push('PPh terutang hasil uji pada B.11 tersedia. Cocokkan kredit dan setoran untuk menentukan saldo setelah pengujian.');
  }
  const projection=fiscalProjection(pkg,year,work,index,annual,main);
  if(projection){
    Object.assign(components,projection);
    notes.push((currencies.length?'Proyeksi':'Jika angka induk dalam rupiah, proyeksi')+' PPh terutang '+projection.projectedTax.toLocaleString('id-ID')+' dibandingkan dengan '+projection.declaredTax.toLocaleString('id-ID')+' pada induk. Skenario memakai akun 5314 dan 5321 di B.7, pembulatan PKP ke ribuan, serta tarif 22% yang sesuai dengan angka SPT. Pos lain diasumsikan tetap.');
  }
  const installments=installmentComparison(pkg,year,index);
  if(installments){components.observedInstallments=installments.value;notes.push('Setoran PPh 25 KAP 411126 KJS 100 pada 12 masa buku besar '+installments.value.toLocaleString('id-ID')+'. Cocokkan pemanfaatan setoran pada tahun pajak ini.');}
  const slips=receivedWithholding(pkg,year);
  if(slips){components.observedWithholding=slips.amount;notes.push(slips.count+' bukti PPh 22/23 aktif pada '+slips.path+' memuat potongan '+slips.amount.toLocaleString('id-ID')+'. Periksa sifat pajak dan hak pengkreditan.');}
  const overseas=sourceAmount(main.TotalIncomeTaxOverseas);
  if(validMoney(overseas)){components.overseasField=overseas;notes.push('Jumlah pada isian pengurang di '+source.path+' sebesar '+overseas.toLocaleString('id-ID')+'. Pengurang pada induk dapat mencakup pajak luar negeri dan potongan atau pungutan pihak lain. Periksa bagiannya di Lampiran 3 sebelum membandingkannya dengan bukti potong dalam negeri.');}
  const l3=checkedCompanyTable(pkg,f,'l3');
  if(l3)notes.push('Lampiran 3 yang terbaca memuat '+l3.length+' baris.');
  if(!currencies.length)notes.push('Satuan mata uang pada induk belum dinyatakan. Angka pembanding mengikuti satuan yang tercantum pada masing-masing sumber.');
  notes.push('Pokok tambahan PPh Badan menunggu rekonsiliasi kredit yang sejenis atau hasil uji saldo B dengan bukti.');
  return {mode:'indikasi',principal:null,period,notes,components};
}
