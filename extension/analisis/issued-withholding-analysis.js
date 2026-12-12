import {normalizeId} from '../app-data.js';
import {issuedWithholdingRowMatches} from '../issued-withholding.js';
import {issuedWithholdingFile} from './display-fields.js';
import {captureGridRecords,failedSourcePaths} from './reconciliation-source.js';
import {sourceAmount} from './withholding-forms.js';

const activeStatus=/^(NORMAL|AMENDMENT|PEMBETULAN|REPLACEMENT)$/;
const inactiveStatus=/AMENDED|DIGANTI|REPLACED|BATAL|CANCEL|DELET|HAPUS|VOID|SAVED|DRAFT|INVALID|KONSEP/;
const key=(period,kind)=>period+'/'+kind;
const sourcePath=(period,kind)=>'bukti-potong-terbit/'+key(period,kind)+'.json';
export const documentNumber=value=>String(value??'').replace(/\s+/g,'').toUpperCase().replace(/^[-–—]+$/,'');
const flag=value=>[1,'1',true,'true'].includes(value)?true:[0,'0',false,'false'].includes(value)?false:null;

function readGroup(entry,owner,{period,kind},failed){
  const cap=entry.cap||{},ctx=cap.konteks||{},body=cap.payload||{};
  const month=period.slice(-2),year=period.slice(0,4),periodCode=month+month+year;
  const observed=captureGridRecords(entry);
  if(!owner||/^0+$/.test(owner)||!observed||[ctx.npwp,body.WithholderTin].some(v=>v&&normalizeId(v)!==owner)||
    ctx.tahun!=null&&Number(ctx.tahun)!==Number(year)||ctx.masa!=null&&Number(ctx.masa)!==Number(month)||
    [ctx.jenis,body.WithholdingSlipsType].some(v=>v&&String(v).toUpperCase()!==kind)||
    body.TaxPeriod&&body.TaxPeriod!==periodCode||Number(body.First)>0||body.Filters?.length||
    observed.some(({row})=>!issuedWithholdingRowMatches(row,owner,periodCode))){
    return {path:entry.path,coverage:'Sumber belum dapat diverifikasi',complete:false,comparable:false,records:[]};
  }
  const records=observed.map(record=>{
    const {row}=record,status=String(row.WithholdingSlipsStatus??'').trim().toUpperCase();
    return {...record,period,kind,number:documentNumber(row.WithholdingSlipsNumber),status,
      base:sourceAmount(row.TaxBase),tax:sourceAmount(row.IncomeTax),reported:flag(row.IsReportedToTaxReturn),
      state:activeStatus.test(status)?'active':inactiveStatus.test(status)?'inactive':'unknown'};
  });
  const complete=cap.lengkap===true&&!cap.tidakTersedia&&!failed;
  const coverage=complete?(records.length?'Lengkap':'Nol terkonfirmasi'):'Sebagian';
  return {path:entry.path,coverage,complete,comparable:complete&&!records.some(r=>r.state==='unknown'),records};
}

function identifyCopies(records){
  const seen=new Set(),reported=new Map();
  for(const r of records){
    if(r.state!=='active')continue;
    const recipient=documentNumber(r.row.EmployeeTin);
    const identity=JSON.stringify([r.period,r.kind,r.number,recipient,r.base,r.tax]);
    if(r.number&&seen.has(identity)){r.state='duplicate';continue;}
    if(r.number)seen.add(identity);
    const object=String(r.row.TaxObjectCode??'').trim();
    if(!r.number||!recipient||!object||r.base===null||r.tax===null)continue;
    r.comparable=JSON.stringify([r.period,recipient,r.base,r.tax,object]);
    if(r.reported===true)reported.set(r.comparable,(reported.get(r.comparable)||0)+1);
  }
  for(const r of records){
    if(r.state!=='active'||r.status!=='NORMAL'||r.reported!==false||!reported.get(r.comparable))continue;
    reported.set(r.comparable,reported.get(r.comparable)-1);
    r.state='reported-copy';
  }
}

export function issuedWithholdingReport(pkg,year){
  const groups=new Map(),months=new Set();
  const failures=failedSourcePaths(pkg),owner=normalizeId(pkg.manifest.wp?.npwp);
  if(pkg.report?.valid!==false&&/^\d{4}$/.test(year)){
    for(const entry of pkg.entries){
      if(entry.cap.sumber!=='bpterbit')continue;
      const scope=issuedWithholdingFile(entry.path);
      if(scope?.period.startsWith(year)){
        const {period,kind}=scope;
        months.add(period);
        groups.set(key(period,kind),readGroup(entry,owner,scope,failures.has(entry.path)));
      }
    }
    for(const path of failures){
      const scope=issuedWithholdingFile(path);
      if(scope?.period.startsWith(year))months.add(scope.period);
    }
    identifyCopies([...groups.values()].filter(group=>group.complete).flatMap(group=>group.records));
  }
  return {periods:[...months].sort(),group(period,kind){
    return groups.get(key(period,kind))??{path:null,complete:false,comparable:false,records:[],
      coverage:failures.has(sourcePath(period,kind))?'Gagal ditarik':'Belum tersedia'};
  }};
}
