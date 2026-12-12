import {checkIdentity,normalizeId} from '../app-data.js';
import {rangeIsValid,sptListContext} from '../app-spt-plan.js';
import {submittedDirectoryProof} from '../archive/submitted-directory.js';
import {rowsOf,sptDay} from './model.js';
import {listedReturns,revisionProblem,sourceProblem,usesOtherCurrency} from './return-source.js';
import {completeWithholdingDisplay,sourceAmount} from './withholding-forms.js';

export const num=value=>{const n=sourceAmount(value);return Number.isSafeInteger(n)&&n>=0?n:null;};
const codes={BADAN:'ICT_RCITR',PPN:'VAT_VATR','PPN-PEMUNGUT':'VAT_VATTRNTEVATC',PPH2126:'ICT_WITR',UNIFIKASI:'ICT_WTR'};
function confirmedYear(pkg,year,type,period,part,listed,allowWithholdingDisplay=false) {
  const forms=pkg.forms.filter(f=>f.type===type&&f.period===period);
  const latest=Math.max(...forms.map(f=>f.version)),pool=forms.filter(f=>f.version===latest);
  if(pool.length!==1)return null;
  const form=pool[0],entry=form.parts.get(part);
  const display=allowWithholdingDisplay&&part!=='induk'&&pkg.report?.valid===true&&completeWithholdingDisplay(form,pkg.manifest.wp,part);
  if(revisionProblem(listed.get(period)||[],forms,form)||sourceProblem(pkg,form,part,entry,{allowPartial:Boolean(display)}))return null;
  const owner=normalizeId(pkg.manifest?.wp?.npwp),annual=type==='BADAN',
    periodCode=annual?'0112'+year:period.slice(5).repeat(2)+year;
  const pages=entry.pages.map(p=>p.Payload??p);
  if(pages.some(p=>p?.IsFound===false||usesOtherCurrency(p)||p?.TIN&&normalizeId(p.TIN)!==owner||
    p?.PeriodCode&&![period,periodCode].includes(String(p.PeriodCode)))||usesOtherCurrency(form.meta))return null;
  if(display)return {rows:display.rows,path:entry.path,form,period,displayed:true};
  const rows=rowsOf(entry);
  if(part==='induk') {
    const r=rows[0],main=r?.MainFormData??{};
    if(rows.length!==1||usesOtherCurrency(r,main)||[r.TIN,main.TIN].filter(Boolean).some(v=>normalizeId(v)!==owner)||
      [r.TaxPeriodYear,main.TaxYear].filter(v=>v!=null).some(v=>String(v)!==year)||
      !annual&&r.TaxPeriodMonth!=null&&Number(r.TaxPeriodMonth)!==Number(period.slice(-2)))return null;
  }else{
    const totals=[entry.cap.total,...pages.map(p=>p?.TotalRecords)].filter(v=>v!=null);
    if(!pages.every(p=>Array.isArray(p?.Data)||Array.isArray(p))||!totals.length||totals.some(n=>n!==rows.length)||
      entry.cap.baris!=null&&entry.cap.baris!==rows.length||entry.cap.halamanSumber?.some(h=>h.pencocokan?.morePagesAvailable))return null;
  }
  return {rows,path:entry.path,form,period};
}
export function months(pkg,year,type,part,{allowWithholdingDisplay=false}={}) {
  const listed=listedReturns(pkg,year,codes[type]);
  return Array.from({length:12},(_,i)=>confirmedYear(pkg,year,type,year+'-'+String(i+1).padStart(2,'0'),part,listed,allowWithholdingDisplay));
}

export function confirmedAbsentPeriods(pkg,year,type) {
  const opts=pkg.manifest?.opsi,range=opts?.periode,owner=normalizeId(pkg.manifest?.wp?.npwp),code=codes[type];
  if(!owner||/^0+$/.test(owner)||!code||pkg.report?.valid===false||!opts?.jenisSpt?.includes(code)||!rangeIsValid(range)||
    12*range.from.y+range.from.m>12*Number(year)+1||12*range.to.y+range.to.m<12*Number(year)+12)return new Set();
  const es=pkg.entries.filter(e=>e.path==='spt/daftar.json');
  const entry=es[0],cap=entry?.cap,q=cap?.payload,records=rowsOf(entry);
  if(es.length!==1||cap?.baris!==records.length||normalizeId(cap.konteks?.npwp)!==owner||
    !entry.pages?.length||entry.pages.some(p=>!p||p.IsSuccessful===false||p.Errors?.length)||
    cap.halamanSumber?.some(h=>h?.pencocokan?.morePagesAvailable)||
    pkg.manifest.gagal?.some(f=>[typeof f==='string'?f:f?.path,f?.sumber].some(key=>key==='sptdaftar'||key?.endsWith('spt/daftar.json'))))return new Set();
  const visible=pkg.report?.valid===true&&submittedDirectoryProof(entry,owner);
  if(!visible){
    if(cap.lengkap!==true||cap.total!==records.length||!q?.TaxpayerAggregateIdentifier||q.First!==0||
      !Array.isArray(q.Filters)||q.Filters.length||q.isArchieved!==false||
      records.some(r=>!r?.RecordId||!r.TaxPeriodCode||r.TaxpayerAggregateIdentifier&&r.TaxpayerAggregateIdentifier!==q.TaxpayerAggregateIdentifier))return new Set();
    try{checkIdentity(records,owner);}catch{return new Set();}
  }
  if(visible&&records.some(r=>!['SUBMITTED','DILAPORKAN'].includes(String(r['Status SPT']??r.ReturnSheetStatusCode??'').trim().toUpperCase())))
    return new Set();
  const filed=records.map(row=>sptListContext(row));
  if(filed.some(r=>!r.type||r.typeConflict||!r.period))return new Set();
  const occupied=filed.filter(r=>r.type===code&&r.period.year===Number(year));
  const listed=listedReturns(pkg,year,code),absent=new Set();
  // A visible row can disprove absence even if it shows no internal record identifier.
  if(pkg.forms.filter(f=>f.type===type&&f.year===year).some(f=>
    !listed.get(f.period)?.some(r=>r.version===f.version&&(r.id===f.id||visible&&!r.id))))return absent;
  for(let i=1;i<=12;i++){
    const period=year+'-'+String(i).padStart(2,'0');
    if(!occupied.some(r=>r.period.first<=i&&r.period.last>=i)&&!pkg.forms.some(f=>f.type===type&&f.period===period))absent.add(period);
  }
  return absent;
}
export function company(pkg,year){
  const parent=confirmedYear(pkg,year,'BADAN',year,'induk',listedReturns(pkg,year,codes.BADAN));
  if(!parent)return null;
  const body=parent.rows[0],main=body.MainFormData;
  const variants=Object.keys(body).filter(k=>/^L1[a-z]FormData$/i.test(k)&&body[k]&&typeof body[k]==='object');
  if(!main||variants.length!==1||!/^L1[abc]FormData$/.test(variants[0]))return null;
  const prefix=variants[0].slice(0,3),l1=body[variants[0]],accounts=new Map(),tree=l1[prefix+'TreeData'];
  if(!Array.isArray(tree)||!tree.length)return null;
  function visit(nodes){
    for(const n of nodes){
      const code=String(n?.Data?.AccountCode??'');
      if(!code||accounts.has(code)||n.Children!=null&&!Array.isArray(n.Children))return false;
      accounts.set(code,n.Data);if(n.Children&&!visit(n.Children))return false;
    }
    return true;
  }
  if(!visit(tree))return null;
  const calendarYear=Number(main.AccountingPeriodStart)===1&&Number(main.AccountingPeriodEnd)===12&&
    String(parent.form.meta?.TaxPeriodCode)==='0112'+year||
    sptDay(main.AccountingPeriodStart)===year+'-01-01'&&sptDay(main.AccountingPeriodEnd)===year+'-12-31';
  const end=sptDay(main.AccountingPeriodEnd)?.slice(0,7)||(calendarYear?year+'-12':null);
  return {...parent,body,main,accounts,end,calendarYear,l1Key:variants[0],assets:l1[prefix+'Assets']||{},
    liabilities:l1[prefix+'LiabilitiesAndEquity']||{}};
}

export function documentState(row){
  const status=String(row.WithholdingSlipsStatus||row.InvoiceStatus||row.DocumentStatus||'').trim().toUpperCase();
  if([true,1,'true','1'].includes(row.IsCancelled)||[true,1,'true','1'].includes(row.IsDraft)||/CANCEL|BATAL|DRAFT|REJECT/.test(status))return 'omit';
  if(status&&!['NORMAL','APPROVED','VALID','POSTED','ACTIVE','ISSUED','SUBMITTED'].includes(status))return 'unknown';
  return 'active';
}
