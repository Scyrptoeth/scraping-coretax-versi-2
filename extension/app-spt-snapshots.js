import {rowsOf} from './app-data.js';
import {appendPackageEntry,packagePath} from './app-package-entries.js';
import {readVatSnapshotValues} from './analisis/vat-snapshot.js';

function sectionKey(item, path) {
  if (item.source !== 'sptisi') return '';
  if (path.startsWith('spt/')) return path;
  const proof=item.detailProof;
  return proof?.receipt && proof.docKey && proof.part ? JSON.stringify([proof.docKey,proof.receipt,proof.part]) : '';
}
function sequenceOf(item) {
  if (item.origin !== 'Tabel tampak') return null;
  const proof=item.proof;
  if (proof?.urutan && typeof proof.urutan.id === 'string' && Number.isSafeInteger(proof.urutan.halaman)) {
    return {id:proof.urutan.id,page:proof.urutan.halaman};
  }
  // Earlier saved jobs recorded the verified paginator's ordinal in the source name.
  const old=/^(.*) · halaman pengambilan ([1-9]\d*)$/.exec(item.name);
  if (old && Array.isArray(proof?.columns) && Array.isArray(proof.owner) && Array.isArray(proof.period)) {
    return {id:JSON.stringify([old[1],proof.columns]),page:Number(old[2])};
  }
  return null;
}
export function stageSptSource(sections,item,wp) {
  if (item.source !== 'sptisi') return false;
  const path=packagePath(item),key=sectionKey(item,path);
  if (!key) return false;
  if (!sections.has(key)) sections.set(key,[]);
  const samples=sections.get(key), next=sequenceOf(item);
  let sample=samples.at(-1);
  if (!sample || !next || sample.sequence?.id!==next.id || sample.sequence.page+1!==next.page) {
    sample={entries:new Map(),sequence:null};
    samples.push(sample);
  }
  sample.sequence=next;
  appendPackageEntry(sample.entries,item,wp);
  return true;
}
function stableText(value) {
  return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v) ?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}

export function sptResumePrefixes(items){
  const prefixes=new Map();
  for(const [part,records] of Map.groupBy(items,item=>item.detailProof.part)){
    const last=records.at(-1),id=last.proof?.urutan?.id;
    if(!id||last.proof.morePagesAvailable!==true)continue;
    const first=1+records.findLastIndex(item=>item.proof?.urutan?.id!==id);
    const pages=records.slice(first);
    if(pages[0].proof.awalTampilan===true&&pages.every((item,i)=>item.origin==='Tabel tampak'&&
      item.proof.urutan.halaman===i+1&&!item.proof.filterTampilan&&!item.proof.akhirTampilan&&
      !item.proof.hasilSebelumnya&&Array.isArray(item.page?.Payload?.Data)&&item.rows===item.page.Payload.Data.length&&!item.page.Errors?.length&&
      item.page.IsSuccessful!==false))prefixes.set(part,pages);
  }
  return prefixes;
}

export function matchesResumedSptPage(saved,info,page){
  return info.proof.morePagesAvailable===true&&!info.proof.filterTampilan&&
    (info.proof.urutan.halaman!==1||info.proof.awalTampilan===true)&&
    stableText(saved.detailProof)===stableText(info.detailProof)&&
    (!saved.proof.rentangTampilan||stableText(saved.proof.rentangTampilan)===stableText(info.proof.rentangTampilan))&&
    stableText(saved.proof.columns)===stableText(info.proof.columns)&&stableText(saved.page)===stableText(page);
}
export function filteredSptSource(block){
  return Object.entries(block||{}).some(([key,value])=>/^(?:\$?filters?|columnfilters|globalfilter|search|searchtext|searchterm)$/i.test(key) &&
    value!=null && (typeof value==='object'?Object.keys(value).length:String(value).trim().length));
}
function verifiedCount(entry) {
  if (entry.pages.length!==1) return false;
  const [page]=entry.pages, p=page.Payload;
  const meta=[page,p,entry.cap.payload,page.Request,p?.Request,page.Query,p?.Query];
  if(meta.some(filteredSptSource))return false;
  if(meta.some(block=>Object.entries(block||{}).some(([key,value])=>(/^(?:first|offset|startindex)$/i.test(key) && value!=null && Number(value)!==0) ||
    (/^(?:hasmore|morepagesavailable)$/i.test(key) && (value===true || value==='true')))))return false;
  return page.IsSuccessful===true && !page.Errors?.length && Array.isArray(p?.Data) && (p.Index==null || p.Index===0) && Number.isSafeInteger(p.TotalRecords) &&
    p.TotalRecords===p.Data.length && entry.cap.total===p.TotalRecords && entry.cap.baris===p.TotalRecords &&
    entry.cap.halamanSumber[0]?.metode==='Ekspor lokal';
}
export function completeView(entry) {
  const pages=entry.cap.halamanSumber || [];
  if(!entry.cap.konteks?.cuplikanTampilan || !pages.length || pages.length!==entry.pages.length)return false;
  const first=pages[0].pencocokan,last=pages.at(-1).pencocokan;
  const whole=first?.awalTampilan===true && last?.akhirTampilan===true && last.morePagesAvailable!==true && Boolean(first.urutan?.id) &&
    pages.every((page,i)=>page.metode==='Tabel tampak' && page.pencocokan?.urutan?.id===first.urutan.id &&
      page.pencocokan.urutan.halaman===i+1 && !page.pencocokan.filterTampilan && !entry.pages[i]?.Errors?.length && entry.pages[i]?.IsSuccessful!==false);
  if(!whole)return false;
  const ranges=pages.map(page=>page.pencocokan.rentangTampilan);
  if(!ranges.some(Boolean))return true;
  const total=ranges[0]?.total;
  if(!Number.isSafeInteger(total)||total<1||entry.cap.total!=null&&entry.cap.total!==total)return false;
  let lastRow=0;
  for(const [i,range] of ranges.entries()){
    const payload=entry.pages[i]?.Payload,rows=payload?.Data,reported=pages[i].total;
    if(!range||range.total!==total||range.first!==lastRow+1||!Array.isArray(rows)||!rows.length||
      range.last!==lastRow+rows.length||range.last>total||reported!=null&&reported!==total||
      payload.TotalRecords!=null&&payload.TotalRecords!==total)return false;
    lastRow=range.last;
  }
  return lastRow===total;
}
function rowCounts(entry) {
  const counts=new Map();
  for (const page of entry.pages) for (const row of rowsOf(page)) {
    const str=stableText(row);counts.set(str,(counts.get(str)||0)+1);
  }
  return counts;
}
const coversRows=(counts,i)=>counts.every(other=>[...other].every(([key,n])=>(counts[i].get(key)||0)>=n));
function withholdingStatusColumn(type,part,columns){
  return type==='ICT_WITR'&&['l1a','l1b-a1','l2-a1'].includes(part)&&Array.isArray(columns)?columns.find(column=>/^status$/i.test(column)):undefined;
}
const blankStatus=value=>/^[\s\-–—]*$/.test(String(value??''));
export function missingWithholdingStatus(type,part,columns,rows){
  const column=withholdingStatusColumn(type,part,columns);
  return Boolean(column&&Array.isArray(rows)&&rows.some(row=>blankStatus(row?.[column])));
}
function savedWithholdingStatusColumn(entry){
  const context=entry.cap.konteks,first=entry.cap.halamanSumber?.[0]?.pencocokan;
  return withholdingStatusColumn(context?.spt?.jenis,context?.bagian,first?.columns);
}
function needsWithholdingStatusRecheck(entry){
  const {konteks,halamanSumber}=entry.cap;
  return entry.pages.some((page,index)=>{
    const proof=halamanSumber?.[index]?.pencocokan;
    return proof?.statusBuktiDiperiksaUlang!==true&&
      missingWithholdingStatus(konteks?.spt?.jenis,konteks?.bagian,proof?.columns,page?.Payload?.Data);
  });
}
function improvedWithholdingStatus(entries){
  if(entries.length<2||!entries.some(needsWithholdingStatusRecheck)||!entries.every(completeView))return null;
  return entries.find(candidate=>{
    const column=savedWithholdingStatusColumn(candidate);
    if(!column||needsWithholdingStatusRecheck(candidate))return false;
    let filled=false;
    const withoutStatus=row=>{const copy={...row};delete copy[column];return stableText(copy);};
    const agrees=entries.every(previous=>candidate.path===previous.path&&
      candidate.cap.konteks.npwp===previous.cap.konteks.npwp&&savedWithholdingStatusColumn(previous)===column&&
      candidate.pages.length===previous.pages.length&&candidate.pages.every((page,i)=>{
        const rows=rowsOf(page),before=rowsOf(previous.pages[i]);
        return rows.length===before.length&&rows.every((row,j)=>{
          if(!row||!before[j])return false;
          const old=before[j][column],current=row[column];
          if(withoutStatus(row)!==withoutStatus(before[j])||!blankStatus(old)&&old!==current)return false;
          if(blankStatus(old)&&!blankStatus(current))filled=true;
          return true;
        });
      }));
    return agrees&&filled;
  })??null;
}
function vatSnapshotCount(entry){
  const {cap,pages}=entry,context=cap.konteks,[page]=pages;
  if(context?.bagian!=='induk'||context.spt?.jenis!=='VAT_VATR'||!context.cuplikanTampilan||pages.length!==1||
    !page||page.IsSuccessful===false||page.Errors?.length||cap.halamanSumber?.[0]?.metode!=='Tabel tampak'||
    cap.halamanSumber[0].pencocokan?.filterTampilan)return 0;
  return readVatSnapshotValues(page.Payload?.Data).length;
}
function sourceChoice(entries) {
  if (!entries.some(e=>verifiedCount(e) || completeView(e))) {
    const nominal=entries.map(vatSnapshotCount);
    if(nominal.some(Boolean)){
      const counts=entries.map(rowCounts);
      const richer=nominal.findIndex((n,i)=>nominal.some(other=>other<n)&&coversRows(counts,i));
      if(richer>=0)return {primary:entries[richer],reason:'Cuplikan memuat nominal yang berlabel dan mempertahankan semua baris cuplikan lain.'};
    }
    return {primary:entries[0],reason:'Cuplikan pertama dipakai pada formulir. Kelengkapan bagian belum dapat dipastikan.'};
  }
  const counts=entries.map(rowCounts);
  const covers=i=>coversRows(counts,i);
  let index=entries.findIndex((e,i)=>verifiedCount(e) && covers(i));
  if(index<0)index=entries.findIndex((e,i)=>completeView(e)&&!needsWithholdingStatusRecheck(e)&&covers(i));
  if(index<0){
    const enriched=improvedWithholdingStatus(entries);
    if(enriched)return {primary:enriched,reusable:true,reason:'Pembacaan ulang mengisi status yang sebelumnya kosong. Baris lain dan isian yang sudah ada cocok.'};
  }
  if(index<0)index=entries.findIndex((e,i)=>completeView(e) && covers(i));
  if (index<0) return {primary:entries[0],reason:'Isi sumber belum sejalan. Formulir menampilkan cuplikan pertama untuk ditelusuri.'};
  const reusable=!needsWithholdingStatusRecheck(entries[index])&&
    entries.every(e=>(!verifiedCount(e) && !completeView(e)) || e.cap.baris===entries[index].cap.baris);
  return {primary:entries[index],reusable,reason:verifiedCount(entries[index])?'Jumlah baris ekspor cocok dengan total pada respons dan mencakup seluruh baris cuplikan lain.':
    'Cuplikan mencakup awal hingga akhir tampilan dan memuat baris dari cuplikan lain.'};
}
export function queuedSptEvidence(samples){
  const entries=samples.flatMap(sample=>[...sample.entries.values()]);
  return sourceChoice(entries);
}
export function finishSptSources(sections,groups,checks,dedupe) {
  for (const samples of sections.values()) {
    const entries=samples.flatMap(sample=>[...sample.entries.values()]);
    const distinct=[],seen=new Map();
    for (const entry of entries) {
      const fingerprint=dedupe && entries.length>1 ? stableText(entry.pages) : null;
      const same=fingerprint && seen.get(fingerprint);
      if (same) {
        if((completeView(entry) || verifiedCount(entry)) && !completeView(same) && !verifiedCount(same) ||
          completeView(entry)&&needsWithholdingStatusRecheck(same)&&!needsWithholdingStatusRecheck(entry)){
          entry.cap.sumberSalinanIdentik=[...(same.cap.sumberSalinanIdentik||[]),...same.cap.halamanSumber];
          distinct[distinct.indexOf(same)]=entry;seen.set(fingerprint,entry);
        }else (same.cap.sumberSalinanIdentik ||= []).push(...entry.cap.halamanSumber);
        continue;
      }
      if (fingerprint) seen.set(fingerprint,entry);
      distinct.push(entry);
    }
    if (distinct.length===1) { groups.set(distinct[0].path,distinct[0]); continue; }
    const {primary,reason}=sourceChoice(distinct);
    const mainPath=primary.path;
    const alternatives=distinct.filter(e=>e!==primary);
    for (const [index,e] of alternatives.entries()) {
      const relative=mainPath.replace(/^spt(?:isi)?\//,'');
      e.path='sptisi/pembanding/'+(index+1)+'/'+relative;
      e.cap.label='Cuplikan pembanding '+(index+1)+' · '+e.cap.asal;
      e.cap.cuplikanSpt={utama:mainPath};
      groups.set(e.path,e);
    }
    primary.cap.cuplikanSpt={utama:mainPath,alasan:reason,pembanding:alternatives.map(e=>e.path)};
    groups.set(mainPath,primary);
    checks.push({tingkat:'SEDANG',kode:'CUPLIKAN-SPT',pesan:distinct.length+' cuplikan mandiri untuk '+mainPath+
      '. '+reason+' Buka Data mentah untuk memeriksa sumber pembanding.'});
  }
}
