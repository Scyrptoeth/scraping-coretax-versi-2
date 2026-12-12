import {normalizeId} from './app-data.js';

const summaryFields=['Debit','Credit','DebitLeft','CreditLeft','Balance'];

function scope(query){
  if(typeof query?.TaxpayerAggregateIdentifier!=='string'||!query.TaxpayerAggregateIdentifier||
    !Array.isArray(query.Filters)||![2,3].includes(query.Filters.length))return null;
  const filters=new Map(query.Filters.map(filter=>[filter?.PropertyName,filter]));
  const period=filters.get('PeriodCode'),amount=filters.get('Amount'),cancelled=filters.get('IsCancelled');
  if(filters.size!==query.Filters.length||period?.MatchMode!=='equals'||!/^\d{8}$/.test(String(period.Value))||
    amount?.MatchMode!=='notEquals'||amount.Value!==0||query.Filters.length===3&&
    (cancelled?.MatchMode!=='equals'||cancelled.Value!=='0'))return null;
  return {period:String(period.Value),aggregate:query.TaxpayerAggregateIdentifier,cancelled:Boolean(cancelled),
    filters:JSON.stringify(query.Filters.map(filter=>JSON.stringify(Object.entries(filter).sort())).sort())};
}

const successful=page=>page?.IsSuccessful===true&&!page.Errors?.length;

export function ledgerTotalsCoverage(detail,summary,offsets,owner){
  const basis=scope(detail?.cap?.payload),control=scope(summary?.cap?.payload);
  const pages=detail?.pages;
  if(!owner||!basis||!control||detail.cap.payload.First!==0||basis.aggregate!==control.aggregate||
    basis.filters!==control.filters||!Array.isArray(offsets)||!pages?.length||offsets.length!==pages.length||
    summary.pages?.length!==1||!successful(summary.pages[0]))return null;
  const totals=summary.pages[0].Payload;
  const filtered=Array.isArray(totals)?totals.filter(row=>row?.Key==='Filtered'):[];
  if(filtered.length!==1||!summaryFields.every(field=>Number.isSafeInteger(filtered[0][field]))||
    !Array.isArray(pages.at(-1)?.Payload?.Data)||pages.at(-1).Payload.Data.length!==0)return null;

  let count=0;
  const seen=new Set(),amounts=[0n,0n,0n,0n];
  for(const [index,page] of pages.entries()){
    const rows=page?.Payload?.Data;
    if(!successful(page)||!Array.isArray(rows)||offsets[index]!==count||!rows.length&&index<pages.length-1)return null;
    for(const row of rows){
      const {RecordId,TaxpayerTIN,TaxpayerAggregateIdentifier,PeriodCode,CurrencyCode,Amount,AmountLeft,IsCancelled}=row||{};
      if(typeof RecordId!=='string'||!RecordId||seen.has(RecordId)||normalizeId(TaxpayerTIN)!==owner||
        TaxpayerAggregateIdentifier!==basis.aggregate||PeriodCode!==basis.period||CurrencyCode!=='IDR'||
        !Number.isSafeInteger(Amount)||Amount===0||!Number.isSafeInteger(AmountLeft)||
        AmountLeft!==0&&Math.sign(AmountLeft)!==Math.sign(Amount)||
        typeof IsCancelled!=='boolean'||basis.cancelled&&IsCancelled)return null;
      seen.add(RecordId);
      amounts[Amount<0?0:1]+=BigInt(Amount);
      amounts[AmountLeft<0?2:3]+=BigInt(AmountLeft);
      count++;
    }
  }
  amounts.push(amounts[0]+amounts[1]);
  if(summaryFields.slice(0,4).some((field,index)=>BigInt(filtered[0][field])!==amounts[index]))return 'komponen-berbeda';
  return BigInt(filtered[0].Balance)===amounts[4]?'cocok':'saldo-berbeda';
}

export function ledgerTotalProof(summaryPath,offsets){
  return {metode:'Total terfilter Coretax',berkasTotal:summaryPath,awalHalaman:offsets};
}

export function ledgerTotalsVerified(pkg,detail){
  const proof=detail?.cap?.buktiCakupanBukuBesar,owner=normalizeId(pkg.manifest?.wp?.npwp);
  if(proof?.metode!=='Total terfilter Coretax'||!owner||pkg.report?.valid===false||detail.cap.lengkap!==true||
    detail.cap.sumber!=='bb'||!detail.path.startsWith('bukubesar/')||normalizeId(detail.cap.konteks?.npwp)!==owner)return false;
  const summaryPath=detail.path.replace('bukubesar/','bukubesar-total/');
  if(proof.berkasTotal!==summaryPath||(pkg.manifest.gagal||[]).some(f=>[detail.path,summaryPath].includes(String(f?.path??f).replace(/^data\//,''))))return false;
  const summaries=pkg.entries.filter(entry=>entry.path===summaryPath),[summary]=summaries;
  return summaries.length===1&&summary.cap.sumber==='bbtotal'&&summary.cap.lengkap===true&&
    summary.cap.konteks?.totalOf===detail.path&&normalizeId(summary.cap.konteks?.npwp)===owner&&
    ledgerTotalsCoverage(detail,summary,proof.awalHalaman,owner)==='cocok';
}
