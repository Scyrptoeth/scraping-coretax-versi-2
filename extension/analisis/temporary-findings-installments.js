import {normalizeId} from '../app-data.js';
import {verifyHomeRowOwners} from '../app-home-plan.js';
import {ledgerCancellation} from '../ledger-status.js';
import {ledgerTotalsVerified} from '../ledger-coverage.js';
import {checkedCompanyEntry} from './kkp-company-annexes.js';
import {displayedLedgerId,ledgerAnalysisRow} from './ledger-table.js';
import {rowsOf} from './model.js';
import {usesOtherCurrency} from './return-source.js';
import {sourceAmount} from './withholding-forms.js';

export function ledgerRowsEvidence(pkg,entry,owner,year,month,period) {
  const cap=entry?.cap,ctx=cap?.konteks,query=cap?.payload||{};
  if(normalizeId(ctx?.npwp)!==owner||!entry?.pages?.length||
    ctx.tahun!=null&&String(ctx.tahun)!==year||ctx.masa!=null&&Number(ctx.masa)!==Number(month)||
    query.First!=null&&query.First!==0||cap.halaman!=null&&cap.halaman!==entry.pages.length||
    pkg.manifest.gagal?.some(f=>[entry.path,'data/'+entry.path].includes(typeof f==='string'?f:f?.path)))return null;
  const allowed=f=>f&&(f.PropertyName==='PeriodCode'&&f.MatchMode==='equals'&&String(f.Value)===period||
    f.PropertyName==='Amount'&&f.MatchMode==='notEquals'&&[0,'0'].includes(f.Value)||
    f.PropertyName==='IsCancelled'&&f.MatchMode==='equals'&&[false,'false',0,'0'].includes(f.Value));
  if(query.Filters!=null&&(!Array.isArray(query.Filters)||!query.Filters.every(allowed)))return null;
  const pages=entry.pages.map(p=>p?.Payload??p);
  if(entry.pages.some(p=>!p||p.IsSuccessful===false||p.Errors?.length)||!pages.every(p=>Array.isArray(p?.Data)))return null;
  const size=pages.reduce((n,p)=>n+p.Data.length,0);
  return cap.baris==null||cap.baris===size?{pages,size}:null;
}

// Used by the original installment and STP comparisons, which expect a matching record count.
export function monthIsComplete(pkg,entry,owner,year,month,period) {
  const cap=entry?.cap;
  if(cap?.lengkap!==true||cap.halamanSumber?.some(h=>h?.pencocokan?.morePagesAvailable))return false;
  const evidence=ledgerRowsEvidence(pkg,entry,owner,year,month,period);
  if(!evidence)return false;
  const {pages,size}=evidence;
  const totals=[cap.total,...pages.map(p=>p.TotalRecords)].filter(n=>n!=null);
  return totals.length>0&&totals.every(n=>Number.isSafeInteger(n)&&n===size);
}

export function ledgerPageCountProven(entry,count){
  const {cap,pages}=entry,query=cap.payload||{};
  if(cap.lengkap!==true||!pages.length||cap.halaman!=null&&cap.halaman!==pages.length||
    cap.baris!=null&&cap.baris!==count||query.First!=null&&query.First!==0||
    cap.halamanSumber?.some(h=>h?.pencocokan?.morePagesAvailable))return false;
  const envelopes=pages.map(p=>p?.Payload??p);
  const lists=envelopes.map(p=>Array.isArray(p)?p:p?.Data??p?.rows);
  if(pages.some(p=>!p||p.IsSuccessful===false||p.Errors?.length)||!lists.every(Array.isArray)||
    lists.reduce((n,r)=>n+r.length,0)!==count)return false;
  const limit=query.Rows,reported=envelopes.map(p=>p.TotalRecords);
  const isLimit=n=>Number.isSafeInteger(limit)&&limit>0&&n===limit;
  const ordinaryCount=n=>n!=null&&Number.isSafeInteger(n)&&n===count&&!isLimit(n);
  // A repeated page size can be a server cap. A short page can precede another short page.
  if(cap.total!=null&&cap.total!==count||reported.some(n=>n!=null&&n!==count&&!isLimit(n)))return false;
  const more=(p,i)=>[p.HasMore,p.morePagesAvailable,pages[i].HasMore,pages[i].morePagesAvailable].filter(v=>v!=null);
  if(more(envelopes.at(-1),pages.length-1).some(v=>v!==false))return false;
  if(ordinaryCount(cap.total)||reported.every(ordinaryCount))return true;
  let offset=0;
  return envelopes.every((p,i)=>{
    const first=p.First??pages[i].First??(i===0?query.First:undefined);
    const flags=more(p,i),last=i===pages.length-1;
    if(first!==offset||!flags.length||!flags.every(v=>v===!last)||!last&&!lists[i].length)return false;
    offset+=lists[i].length;
    return true;
  })&&offset===count;
}

export function homeLedgerCovered(entry,owner,period,count){
  const observations=entry.cap.halamanSumber;
  if(entry.cap.sumber!=='bb'||observations?.length!==1||entry.pages.length!==1)return false;
  const observation=observations[0],home=observation?.pencocokan?.dariBeranda;
  const proof=home?.buktiTabel,selection=observation?.pemilihanBukuBesar;
  if(observation?.metode!=='Dari beranda Coretax'||home?.kodeMasa!==period||home.lingkupMasaTerkonfirmasi!==true||
    home.rentangUtuh!==true||home.filterLain!==false||home.barisMasaBelumDikonfirmasi!==0||
    home.barisSumber!==count||home.totalTampilan!==count||home.kosongPadaSumber!==(count===0)||observation.baris!==count||
    proof?.versi!==1||proof.sumber!=='bb'||proof.npwp!==owner||!/^[a-f\d]{64}$/.test(proof.konteksWp)||
    !Array.isArray(proof.halaman)||!proof.halaman.length||proof.halaman.length!==home.jumlahHalaman||
    selection?.jenis!=='rincian'||typeof selection.ikutkanBatal!=='boolean'||selection.cakupanOpsi!=='sesuai'||
    selection.filterLainPadaSumber!==false||selection.konflikStatus!==0||selection.tidakDiketahui!==0||
    selection.batalDilewati!==0||home.transaksiDibatalkan!==(selection.ikutkanBatal?'Yes':'No')||
    selection.filterPembatalanSumber!==(selection.ikutkanBatal?'tanpa-filter-pembatalan':'aktif'))return false;
  let covered=0;
  for(const range of proof.halaman){
    if(range?.dari!==(count?covered+1:0)||!Number.isSafeInteger(range.sampai)||range.sampai<range.dari||range.sampai>count||
      range.total!==count||range.filterAktif!==home.filterAktif||!/^[a-f\d]{64}$/.test(range.sidikBaris))return false;
    covered=range.sampai;
  }
  return covered===count;
}

function monthlyPayments(rows,owner,period,revenueCode,aggregate){
  const payments=new Map(),references=new Set();
  let displayed=false;
  try{verifyHomeRowOwners(rows,{source:'bb',wp:owner});}catch{return null;}
  for(const raw of rows){
    if(!raw||typeof raw!=='object')return null;
    const row=ledgerAnalysisRow(raw),isDisplayed=row!==raw;
    displayed||=isDisplayed;
    if(String(row.PeriodCode)!==period||isDisplayed&&!row.AccountingTypeCode||
      row.TaxpayerAggregateIdentifier&&aggregate&&row.TaxpayerAggregateIdentifier!==aggregate)return null;
    if(row.AccountingTypeCode!=='Payment')continue;
    if(isDisplayed&&(!row.RevenueCode||!row.PaymentCode))return null;
    if(String(row.RevenueCode)!==revenueCode||String(row.PaymentCode)!=='100')continue;
    const status=ledgerCancellation(raw);
    if(status==='cancelled')continue;
    const amount=sourceAmount(row.Amount),reference=displayedLedgerId(row.ReferenceNumber??row.Referensi);
    const record=displayedLedgerId(row.RecordId),transaction=displayedLedgerId(row['Nomor Transaksi']);
    const key=record?JSON.stringify(['id',record]):isDisplayed&&transaction&&reference?
      JSON.stringify(['tampilan',period,transaction,reference]):null;
    if(status!=='active'||amount===null||amount<0||!Number.isSafeInteger(amount)||!key||payments.has(key)||
      reference&&references.has(reference)||usesOtherCurrency(row)||isDisplayed&&!row.CurrencyCode&&!raw['Mata Uang'])return null;
    if(reference)references.add(reference);
    payments.set(key,amount);
  }
  return {payments,displayed};
}

export function ledgerPaymentEvidence(pkg,year,revenueCode) {
  const owner=normalizeId(pkg.manifest?.wp?.npwp);
  if(!owner||/^0+$/.test(owner)||pkg.report?.valid===false)return null;
  const sources=[],payments=new Set(),aggregates=new Set();
  let value=0,completeMonths=0;
  for(let i=1;i<=12;i++) {
    const month=String(i).padStart(2,'0'),period=month+month+year,path='bukubesar/'+year+'-'+month+'.json';
    const candidates=pkg.entries.filter(e=>e.path===path),entry=candidates[0];
    if(candidates.length!==1||!ledgerRowsEvidence(pkg,entry,owner,year,month,period)||usesOtherCurrency(entry.cap,entry.cap.konteks))continue;
    const aggregate=entry.cap.payload?.TaxpayerAggregateIdentifier;
    const rows=rowsOf(entry),observed=monthlyPayments(rows,owner,period,revenueCode,aggregate);
    if(!observed)continue;
    if(aggregate)aggregates.add(aggregate);
    const fromHome=entry.cap.halamanSumber?.some(h=>h?.pencocokan?.dariBeranda);
    if(ledgerTotalsVerified(pkg,entry)||
      ledgerPageCountProven(entry,rows.length)&&(!(fromHome||observed.displayed)||homeLedgerCovered(entry,owner,period,rows.length)))completeMonths++;
    for(const [id,amount] of observed.payments){
      if(payments.has(id))return null;
      payments.add(id);value+=amount;
    }
    sources.push(path);
  }
  if(!sources.length||aggregates.size>1||!Number.isSafeInteger(value))return null;
  return {value:payments.size||completeMonths===12?value:null,count:payments.size,source:sources.join(' · '),
    completeMonths,observedMonths:sources.length};
}

export function ledgerPayments(pkg,year,revenueCode){
  const evidence=ledgerPaymentEvidence(pkg,year,revenueCode);
  if(evidence?.completeMonths!==12)return null;
  const {value,count,source}=evidence;
  return {value,count,source};
}

export function installmentComparison(pkg,year,index) {
  const group=index.groups.find(g=>g.key==='BADAN/B.13');
  const line=group?.lines.find(l=>l.period===year&&l.source.endsWith('MainFormData.InstallmentOfIncome'));
  const currency=index.groups.find(g=>g.key==='BADAN/B')?.support?.find(r=>r.Kode==='P25')?.Satuan;
  if(!line||line.partial||!Number.isFinite(line.amount)||!['IDR','Belum dinyatakan'].includes(currency))return null;
  const forms=pkg.forms.filter(f=>f.type==='BADAN'&&f.period===year);
  const latest=Math.max(...forms.map(f=>f.version)),matches=forms.filter(f=>f.version===latest);
  const parent=matches.length===1&&checkedCompanyEntry(pkg,matches[0],'induk');
  if(!parent||!line.source.startsWith(parent.path+' · '))return null;
  const payments=ledgerPayments(pkg,year,'411126');
  if(!payments||payments.value===line.amount)return null;
  return {id:line.id,value:payments.value,source:payments.source,note:'Jumlah transaksi pembayaran aktif KAP 411126 KJS 100 pada 12 masa buku besar, termasuk pemindahbukuan masuk yang tercatat sebagai pembayaran. Cocokkan pemanfaatan setoran dan satuan dengan SPT sebelum menetapkan kredit.'};
}
