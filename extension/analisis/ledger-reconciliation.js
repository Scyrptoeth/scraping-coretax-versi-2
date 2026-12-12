import {normalizeId} from '../app-data.js';
import {ledgerTotalsVerified} from '../ledger-coverage.js';
import {displayedLedgerAmount,ledgerAnalysisRow} from './ledger-table.js';
import {rowsOf} from './model.js';
import {usesOtherCurrency} from './return-source.js';
import {sourceAmount} from './withholding-forms.js';
import {ledgerPageCountProven} from './temporary-findings-installments.js';

const pathPattern=/^(bukubesar|bukubesar-total)\/((?:19|20)\d{2}-(?:0[1-9]|1[0-2]|setahun))\.json$/;
const present=v=>v!==null&&v!==undefined&&v!=='';
const amount=value=>{const n=sourceAmount(value);return Number.isSafeInteger(n)?n:null;};
const components=[
  ['Debit','Debit','Selisih debit (Rp)'],
  ['Credit','Kredit','Selisih kredit (Rp)'],
  ['DebitLeft','Debit Tersisa','Selisih sisa debit (Rp)'],
  ['CreditLeft','Kredit Tersisa','Selisih sisa kredit (Rp)']
];
const difference=(actual,expected)=>actual===null||expected===null?null:amount(actual-expected);

function requestScope(entry){
  const query=entry.cap.payload;
  if(!Array.isArray(query?.Filters))return null;
  if(query.Filters.some(f=>!f||typeof f.PropertyName!=='string'||typeof f.MatchMode!=='string'||typeof f.Value==='object'))return null;
  return JSON.stringify(query.Filters.map(f=>JSON.stringify([f.PropertyName,f.MatchMode,String(f.Value),f.CaseSensitive??null,f.AsString??null])).sort());
}

function selection(entry){
  const pages=entry.cap.halamanSumber;
  if(!pages?.length)return null;
  const scopes=[...pages,...(entry.cap.sumberSalinanIdentik||[])].map(p=>p.pemilihanBukuBesar);
  if(scopes.some(s=>!s||s.filterLainPadaSumber!==false||s.konflikStatus>0||
    (s.jenis==='rincian'&&!s.ikutkanBatal&&s.filterPembatalanSumber==='batal')||
    !['aktif','batal','tanpa-filter-pembatalan'].includes(s.filterPembatalanSumber)))return null;
  // A detail page can be filtered a second time during collection. Totals are preserved as received.
  const values=new Set(scopes.map(s=>s.jenis==='rincian'&&!s.ikutkanBatal&&s.filterPembatalanSumber==='tanpa-filter-pembatalan'?
    (s.tidakDiketahui?'tidak-diketahui':'aktif'):s.filterPembatalanSumber));
  return values.size===1&&!values.has('tidak-diketahui')?[...values][0]:null;
}

function sameScope(detail,total){
  const a=requestScope(detail),b=requestScope(total);
  if(a!==null||b!==null)return a!==null&&a===b;
  const source=selection(detail);
  return source!==null&&source===selection(total);
}

function evidence(entry,period,owner,failed){
  const {cap,path,pages}=entry,ctx=cap.konteks||{};
  const [year,month]=period.split('-'),code=(month==='setahun'?'0112':month+month)+year;
  const filters=cap.payload?.Filters;
  if(present(ctx.masa)&&month!=='setahun'&&Number(ctx.masa)!==Number(month))return false;
  if(Array.isArray(filters)&&!filters.some(f=>f?.PropertyName==='PeriodCode'&&f.MatchMode==='equals'&&String(f.Value)===code))return false;
  return !failed.has(path)&&pages.length>0&&pages.every(p=>p&&p.IsSuccessful!==false&&!p.Errors?.length)&&
    (!present(ctx.tahun)||String(ctx.tahun)===year)&&owner&&normalizeId(ctx.npwp)===owner&&!usesOtherCurrency(cap,ctx);
}

function observed(rows,owner,aggregate,period){
  const values=[0n,0n,0n,0n],seen=new Set();
  let remaining=true;
  const [year,month]=period.split('-');
  for(const raw of rows){
    const r=ledgerAnalysisRow(raw);
    const n=amount(r.Amount??r.Jumlah);
    if(present(r.PeriodCode)){
      const code=String(r.PeriodCode);
      if(!/^(?:0[1-9]|1[0-2])(?:0[1-9]|1[0-2])\d{4}$/.test(code)||code.slice(-4)!==year||month!=='setahun'&&code!==month+month+year)return null;
    }
    if(n===null||usesOtherCurrency(r)||[r.TaxpayerTIN,r.TaxpayerTin,r.TIN,r.NPWP].filter(present).some(v=>normalizeId(v)!==owner)||
      aggregate&&r.TaxpayerAggregateIdentifier&&r.TaxpayerAggregateIdentifier!==aggregate)return null;
    if(r.RecordId){if(seen.has(r.RecordId))return null;seen.add(r.RecordId);}
    values[n<0?0:1]+=BigInt(n);
    const left=amount(r.AmountLeft);
    if(left===null||left!==0&&Math.sign(n)!==Math.sign(left))remaining=false;
    else values[left<0?2:3]+=BigInt(left);
  }
  return {balance:amount(Number(values[0]+values[1])),
    components:values.map((value,i)=>i<2||remaining?amount(Number(value)):null)};
}

function summaryAmounts(row){
  const native=Object.hasOwn(row,'Balance');
  const read=(original,display)=>amount(native?row[original]:displayedLedgerAmount(row[display]));
  return {balance:read('Balance','Saldo'),components:components.map(([original,display])=>read(original,display))};
}

export function sameLedgerSummaryAmounts(a,b){
  if(!a||!b||usesOtherCurrency(a,b))return false;
  const first=summaryAmounts(a),second=summaryAmounts(b);
  return first.balance!==null&&first.balance===second.balance&&
    first.components.every((value,i)=>value!==null&&value===second.components[i]);
}

export function ledgerComponentsMatch(row){
  return components.every(([, ,column])=>row[column]===0);
}

export function reconcileLedgerTotals(pkg){
  const grouped=new Map(),owner=normalizeId(pkg.manifest.wp?.npwp);
  const failed=new Set((pkg.manifest.gagal||[]).map(f=>String(f?.path??f).replace(/^data\//,'')));
  for(const entry of pkg.entries){
    const match=pathPattern.exec(entry.path);if(!match)continue;
    const [,kind,period]=match;
    if(!grouped.has(period))grouped.set(period,{'bukubesar':[],'bukubesar-total':[]});
    grouped.get(period)[kind].push(entry);
  }
  const output=[];
  for(const [period,files] of [...grouped].sort(([a],[b])=>a.localeCompare(b))){
    const [detail]=files.bukubesar,[total]=files['bukubesar-total'];
    const row={'Masa atau tahun':period,'Baris rincian':null,'Jumlah rincian (Rp)':null,'Saldo pembanding (Rp)':null,
      'Selisih (Rp)':null,...Object.fromEntries(components.map(([, ,column])=>[column,null])),
      'Baris total':null,Hasil:'Belum dapat dicocokkan',Cakupan:null,'Catatan saldo sumber':null,
      'Berkas sumber':[detail?.path,total?.path].filter(Boolean).join(' · ')};
    output.push(row);
    if(files.bukubesar.length!==1||files['bukubesar-total'].length!==1){row.Cakupan='Perlu satu berkas rincian dan satu berkas total untuk periode ini.';continue;}
    const a=detail.cap,b=total.cap,detailId=a.payload?.TaxpayerAggregateIdentifier,totalId=b.payload?.TaxpayerAggregateIdentifier;
    if(pkg.report?.valid===false||!evidence(detail,period,owner,failed)||!evidence(total,period,owner,failed)||
      (b.konteks?.totalOf&&b.konteks.totalOf!==detail.path)||(detailId&&totalId&&detailId!==totalId)){
      row.Cakupan='Periksa WP, periode, berkas yang dirujuk, serta keutuhan pasangan sumber.';continue;
    }
    const records=rowsOf(detail),totals=rowsOf(total);
    const filtered=totals.filter(r=>String(r.Key||'').toLowerCase()==='filtered');
    const overall=totals.filter(r=>String(r.Key||'').toLowerCase()==='total');
    const chosen=filtered.length?filtered:overall;
    row['Baris rincian']=records.length;
    const tabular=detail.pages.every(p=>{const v=p.Payload??p;return Array.isArray(v)||Array.isArray(v.Data)||Array.isArray(v.rows);});
    const recorded=tabular?observed(records,owner,detailId,period):null;
    row['Jumlah rincian (Rp)']=recorded?.balance??null;
    if(chosen.length!==1||usesOtherCurrency(chosen[0])){row.Cakupan='Saldo sumber untuk lingkup ini belum dapat dipilih.';continue;}
    const expected=summaryAmounts(chosen[0]),[debit,credit]=expected.components;
    row['Baris total']=chosen[0].Key;row['Saldo pembanding (Rp)']=expected.balance;
    if([debit,credit,expected.balance].every(v=>v!==null)&&BigInt(debit)+BigInt(credit)!==BigInt(expected.balance))
      row['Catatan saldo sumber']='Saldo pembanding berbeda dari jumlah debit dan kredit pada baris sumber.';
    if(!sameScope(detail,total)){row.Cakupan='Filter rincian dan filter total belum dapat dipasangkan.';continue;}
    if(recorded?.balance==null||expected.balance===null){row.Cakupan='Rincian atau saldo sumber belum memiliki angka rupiah utuh yang dapat dijumlahkan sekali per transaksi.';continue;}
    const delta=difference(recorded.balance,expected.balance);
    if(delta===null){row.Cakupan='Selisih melampaui ketelitian angka yang didukung.';continue;}
    const deltas=components.map(([, ,column],i)=>row[column]=difference(recorded.components[i],expected.components[i]));
    const mismatched=deltas.some(n=>n!==null&&n!==0);
    if((delta!==0||mismatched)&&filtered.length===1&&overall.length===1&&sameLedgerSummaryAmounts(filtered[0],overall[0]))
      row['Catatan saldo sumber']=[row['Catatan saldo sumber'],
        'Kelima nilai pada baris Filtered sama dengan baris Total. Periksa masa yang aktif di sumber.'].filter(Boolean).join(' ');
    row['Selisih (Rp)']=delta;
    const byTotals=ledgerTotalsVerified(pkg,detail);
    const complete=byTotals||ledgerPageCountProven(detail,records.length)&&b.lengkap===true&&(!present(b.halaman)||b.halaman===total.pages.length);
    row.Hasil=delta!==0?'Saldo berbeda':mismatched?'Komponen saldo berbeda':complete?'Saldo cocok':'Saldo cuplikan cocok';
    row.Cakupan=byTotals?'Akhir paginasi terverifikasi. Rincian cocok dengan total terfilter Coretax.':
      complete?'Rincian dan total ditandai lengkap oleh sumber.':'Pembandingan hanya mencakup baris tersimpan. Periksa kelengkapan sumber.';
  }
  return output;
}
