import {confirmedAbsentPeriods} from './indicative-source.js';
import {documentNumber,issuedWithholdingReport} from './issued-withholding-analysis.js';
import {returnCodes} from './model.js';
import {captureGridRecords} from './reconciliation-source.js';
import {listedReturns,revisionProblem,sourceProblem} from './return-source.js';

export const bt01Title='BT-01 · Rekonsiliasi bukti potong terbitan';
const annexes={
  BPPU:['UNIFIKASI','d1-bpu'],BPNR:['UNIFIKASI','d1-bpnr'],
  BPSP:['UNIFIKASI','d2-sp'],BPCY:['UNIFIKASI','d2-cy'],
  BP21:['PPH2126','l3-bp21'],BP26:['PPH2126','l3-bp26']
};
const annexNumberFields=['WithholdingSlipsNumber','WithholdingSlipNumber','WithholdingNumber','Nomor Bukti Potong','Nomor Bukti Pemotongan/Pemungutan'];

function annexGroup(pkg,period,source){
  const {type,part,list,absent}=source;
  const versions=pkg.forms.filter(form=>form.type===type&&form.period===period);
  if(!versions.length)return {coverage:absent.has(period)?'SPT tidak ada pada daftar lengkap':'Versi SPT belum tersedia',
    directory:list.get(period)?.[0]?.path??(absent.has(period)?'spt/daftar.json':null),numbers:null};
  const form=versions.find(f=>f.latest);
  if(!form||revisionProblem(list.get(period)||[],versions,form))return {coverage:'Versi terakhir SPT belum terverifikasi',
    directory:list.get(period)?.[0]?.path??null,numbers:null};
  const entry=form.parts.get(part);
  const coverage=sourceProblem(pkg,form,part,entry);
  const rows=coverage?null:captureGridRecords(entry);
  const base={form,entry,coverage:coverage||'Isi lampiran belum dapat diperiksa',numbers:null};
  if(!rows)return base;
  const numbers=new Map();
  for(const r of rows){
    const value=annexNumberFields.map(field=>documentNumber(r.row[field])).find(Boolean);
    if(value&&!numbers.has(value))numbers.set(value,r);
  }
  if(rows.length&&!numbers.size)return {...base,coverage:'Nomor bukti pada lampiran belum dapat diperiksa'};
  return {...base,numbers,coverage:rows.length?'Lengkap':'Nol terkonfirmasi',unidentified:rows.length?
    rows.filter(({row})=>!annexNumberFields.some(field=>documentNumber(row[field]))).length:0};
}

function comparisonDetails(issued,annex){
  const eligible=issued.comparable;
  const absent=annex.coverage==='SPT tidak ada pada daftar lengkap';
  const compared=eligible&&Boolean(annex.numbers);
  const activeNumbers=new Set(),details=[];
  for(const record of issued.records){
    const other=annex.numbers?.get(record.number);
    let result;
    if(record.state==='inactive')result='Tidak berlaku';
    else if(record.state==='unknown')result='Status bukti belum dikenali';
    else if(record.state==='duplicate')result='Bukti berulang';
    else if(record.state==='reported-copy')result='Kembar dengan bukti terlapor';
    else if(!record.number)result='Nomor bukti belum tersedia';
    else {
      activeNumbers.add(record.number);
      if(!eligible||(!compared&&!absent))result='Belum dapat dicocokkan';
      else if(other)result='Cocok';
      else if(absent)result='SPT tidak ada pada daftar lengkap';
      else result=annex.unidentified?'Nomor lampiran belum lengkap':'Hanya di bukti terbitan';
    }
    details.push({result,record,other:record.state==='active'&&compared?other:null});
  }
  if(compared&&!issued.records.some(record=>record.state==='active'&&!record.number)){
    for(const [value,other] of annex.numbers)if(!activeNumbers.has(value))details.push({result:'Hanya di lampiran SPT',other,number:value});
  }
  return {details,compared,absent:eligible&&absent};
}

function detailRow(group,item){
  const {record,other}=item;
  return {Masa:group['Masa'],'Jenis bukti':group['Jenis bukti'],Hasil:item.result,
    'Nomor bukti':record?.row.WithholdingSlipsNumber||item.number||null,'Status Coretax':record?.status||null,
    DPP:record?.base??null,PPh:record?.tax??null,
    'Bukti terbitan':record?.path??null,'Halaman bukti':record?.page??null,'Baris bukti':record?.line??null,
    'Pembetulan SPT':group['Pembetulan SPT'],'Lampiran SPT':other?.path??group['Lampiran SPT'],
    'Halaman lampiran':other?.page??null,'Baris lampiran':other?.line??null};
}

export function reconcileIssuedReturns(pkg,year){
  year=String(year);
  const issued=issuedWithholdingReport(pkg,year);
  if(!issued.periods.length)return [];
  const sources=new Map(['UNIFIKASI','PPH2126'].map(type=>[type,{
    list:listedReturns(pkg,year,returnCodes[type]),absent:confirmedAbsentPeriods(pkg,year,type)
  }]));
  const groups=[];
  for(const period of issued.periods)for(const [kind,[type,part]] of Object.entries(annexes)){
    const capture=issued.group(period,kind);
    const annex=annexGroup(pkg,period,{type,part,...sources.get(type)});
    const {details,compared,absent}=comparisonDetails(capture,annex);
    const count=result=>details.filter(item=>item.result===result).length;
    const missing=details.filter(item=>['Hanya di bukti terbitan','SPT tidak ada pada daftar lengkap'].includes(item.result));
    const amount=key=>{
      if(missing.some(item=>item.record[key]===null))return null;
      const total=missing.reduce((sum,item)=>sum+item.record[key],0);
      return Number.isFinite(total)?total:null;
    };
    const unnumbered=count('Nomor bukti belum tersedia');
    const numberCoverage=compared&&!unnumbered&&!annex.unidentified;
    const result=compared?(missing.length||count('Hanya di lampiran SPT')?'Ada selisih':
      !numberCoverage?'Perlu diperiksa':
      capture.coverage==='Nol terkonfirmasi'&&annex.coverage==='Nol terkonfirmasi'?'Nol terkonfirmasi':'Cocok'):
      absent?'SPT tidak ada pada daftar lengkap':'Belum dapat dicocokkan';
    const summary={Masa:period,'Jenis bukti':kind,Hasil:result,'Cakupan bukti terbitan':capture.coverage,'Cakupan SPT':annex.coverage,
      'Pembetulan SPT':annex.form?.version??null,'Cocok':compared?count('Cocok'):null,
      'Hanya di bukti terbitan':numberCoverage?count('Hanya di bukti terbitan'):null,
      'Hanya di lampiran SPT':numberCoverage?count('Hanya di lampiran SPT'):null,
      'Bukti dengan SPT belum ditemukan':absent?missing.length+unnumbered:null,
      'DPP bukti yang belum cocok':numberCoverage||absent&&!unnumbered?amount('base'):null,
      'PPh bukti yang belum cocok':numberCoverage||absent&&!unnumbered?amount('tax'):null,
      'Bukti terbitan':capture.path,'Lampiran SPT':annex.entry?.path??null,'Daftar SPT':annex.directory??null};
    groups.push({summary,details:details.map(item=>detailRow(summary,item))});
  }
  return groups;
}
