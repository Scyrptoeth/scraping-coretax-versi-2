import {forms,normalizeId,reportSource,rowsOf,sources} from './app-data.js';
import {verifyHomeRowOwners} from './app-home-plan.js';
import {isSptList,packagePath,selectSptListRows} from './app-package-entries.js';
import {inPeriod,readSptListRow} from './app-spt-plan.js';
import {directLookup,directSourceRequests} from './app-direct-sources.js';
import {directSptParts} from './app-direct-spt.js';
import {directError,directReader} from './app-direct-session.js';
import {sha256} from './archive/package.js';
import {ledgerTotalProof,ledgerTotalsCoverage} from './ledger-coverage.js';
import {comparisonOffsets,withholdingCheckSize,withholdingPage,withholdingPrimary} from './withholding-coverage.js';
import {businessAddressPanel,registrationPanels} from './registration-panels.js';
import {documentRecordKey} from './document-rows.js';
import {issuedWithholdingCheckSize,issuedWithholdingPages,issuedWithholdingRowMatches,sameIssuedWithholdingRows} from './issued-withholding.js';

const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const formFolders=new Map(forms.map(([type],index)=>[type,['PPN','PPN-PEMUNGUT','PPH2126','UNIFIKASI','BADAN','OP'][index]]));
const stopCodes=new Set(['STOP','SCOPE','HOME_ACCOUNT','DIRECT_SCOPE','DIRECT_AUTH','DIRECT_IDENTITY']);

function gridComparisonSize(request){
  if(request.section)return request.body.Rows===10?25:50;
  if(request.source==='sptisi'&&request.version?.jenis==='VAT_VATR'&&request.part==='b2')return 50;
  return null;
}

function assertOwner(page,wp,taxpayerId,request){
  const rows=rowsOf(page);
  if(request.source==='bpterbit'){
    if(!rows.every(row=>issuedWithholdingRowMatches(row,wp,request.periodCode)))
      throw directError('DIRECT_IDENTITY','NPWP pemotong atau masa pada bukti terbitan berbeda dari yang diminta.');
    return;
  }
  try{verifyHomeRowOwners(rows,{source:request.source,wp});}
  catch{throw directError('DIRECT_IDENTITY','NPWP pada respons Coretax berbeda atau belum dapat dipastikan.');}
  function identity(rows,field,expected){
    return rows.every(row=>row?.[field]==null||row[field]===''||String(row[field]).toLowerCase()===expected.toLowerCase());
  }
  if(!identity(rows,'TaxpayerAggregateIdentifier',taxpayerId)||
    request.source==='info'&&(normalizeId(page.Payload?.GeneralInformation?.UniqueIdentificationNumber)!==wp||
      !identity([page.Payload.GeneralInformation],'AggregateIdentifier',taxpayerId))||
    request.source==='dokumen'&&!identity(rows,'UniqueIdentificationNumber',wp)||
    request.source==='bb'&&!identity(rows,'PeriodCode',request.periodCode)||
    request.source==='alamat'&&rows.some(row=>row?.AggregateIdentifier!==taxpayerId||
      request.section===businessAddressPanel&&!['BUSINESS','MAIN'].includes(row.TypeOfAddress))||
    request.source==='jenispajak'&&rows.some(row=>row?.TaxStatusCode!==request.body.TaxStatusCode)||
    request.version&&(!identity(rows,'ReturnSheetRecordId',request.version.recordId)||
      !identity(rows,'ReturnSheetRecordIdentifier',request.version.recordId)||
      !identity(rows,'PeriodCode',request.version.masa)))
    throw directError('DIRECT_IDENTITY','Identitas, masa, atau versi pada respons Coretax berbeda dari yang diminta.');
}

export async function readDirectPages(request,{read,verify,onPage}){
  const pages=[],seen=new Set();
  const issued=request.source==='bpterbit';
  const offsets=gridComparisonSize(request)||issued||['bb','bplawan','dokumen'].includes(request.source)?[]:null;
  const registryIds=request.section?new Set():null;
  let first=0,total=null,note='',inconsistentTotal=false;
  for(let index=0;index<1000;index++){
    let page;
    try{page=await read(request,request.paged?first:undefined);}
    catch(error){
      if(stopCodes.has(error.code)){
        if(pages.length)await onPage({pages:[...pages],rows:first,total,complete:false,note:error.message});
        throw error;
      }
      note=error.message;break;
    }
    verify(page);
    if(!request.paged){
      if(page.Payload==null)return {pages:[],rows:0,total:null,complete:false,note:'Respons tidak memuat nilai sumber.'};
      return {pages:[page],rows:rowsOf(page).length,total:null,complete:true,note:''};
    }
    if(!Array.isArray(page.Payload?.Data)){
      note='Respons tidak memuat daftar baris.';break;
    }
    const {rows,total:reported}=reportSource(page),size=request.body.Rows;
    if(registryIds){
      const ids=page.Payload.Data.map(row=>row?.RecordId);
      if(page.Errors?.length||rows>size||new Set(ids).size!==rows||
        ids.some(id=>typeof id!=='string'||!id.trim()||registryIds.has(id))){
        note='Sebagian baris registrasi tidak memiliki identitas unik yang dapat dikonfirmasi.';break;
      }
      for(const id of ids)registryIds.add(id);
    }
    const credible=reported!==size&&reported!==10000;
    if(reported!==null&&credible&&!inconsistentTotal){
      if(total!==null&&reported!==total||reported<first+rows){
        inconsistentTotal=true;
        total=null;
      }else total=reported;
    }
    if(rows){
      const digest=await sha256(JSON.stringify(page.Payload.Data));
      if(seen.has(digest)){
        note='Coretax mengulangi halaman sebelumnya.';break;
      }
      seen.add(digest);
    }
    pages.push(page);
    offsets?.push(first);
    first+=rows;
    if(!issued&&total!==null&&first===total)return {pages,rows:first,total,complete:true,note:''};
    if(!rows){
      note=inconsistentTotal?'Jumlah baris yang dilaporkan Coretax berubah saat paginasi. Baris yang terbaca tetap disimpan.':
        total===null?'Coretax belum memastikan jumlah seluruh baris.':'Halaman kosong muncul sebelum jumlah baris terpenuhi.';
      break;
    }
  }
  const ended=offsets&&pages.at(-1)?.Payload?.Data?.length===0;
  return {pages,rows:first,total,complete:false,note:note||'Batas jumlah halaman tercapai.',
    ...(ended?(request.source==='bb'?{ledgerOffsets:offsets}:{pageOffsets:offsets}):{})};
}

async function compareWindows(request,read,rows,size,inspect,offsets=comparisonOffsets(rows.length,size)){
  const comparison={...request,body:{...request.body,Rows:size}},proof=[];
  for(const first of offsets){
    const page=await read(comparison,first);
    const part=inspect(page,first,size);
    if(!part||JSON.stringify(page.Payload.Data)!==JSON.stringify(rows.slice(first,first+size)))return null;
    proof.push(part);
  }
  return proof;
}

async function reconcileGrid(request,outcome,read,owner,taxpayerId){
  const {pageOffsets,pages}=outcome,size=gridComparisonSize(request);
  if(!pageOffsets||request.body.First!==0||request.body.Filters?.length)return;
  const rows=[];
  for(const [i,page] of pages.entries()){
    const data=page.Payload?.Data;
    if(pageOffsets[i]!==rows.length||page.IsSuccessful!==true||page.Errors?.length||!Array.isArray(data)||
      data.length>request.body.Rows||Boolean(data.length)!==(i<pages.length-1))return;
    rows.push(...data);
  }
  const ids=rows.map(row=>row?.RecordId);
  if(!rows.length||ids.some(id=>typeof id!=='string'||!id.trim())||new Set(ids).size!==rows.length)return;
  const offsets=Array.from({length:Math.ceil(rows.length/size)},(_,i)=>i*size);
  offsets.push(rows.length);
  const proof=await compareWindows(request,read,rows,size,(page,first,limit)=>{
    assertOwner(page,owner,taxpayerId,request);
    const data=page.Payload?.Data;
    if(page.IsSuccessful!==true||page.Errors?.length||!Array.isArray(data)||data.length>limit)return null;
    return {awal:first,baris:data.length,totalIndikasi:page.Payload.TotalRecords??null};
  },offsets);
  if(!proof){
    outcome.note='Kecocokan daftar dengan ukuran halaman pembanding belum terkonfirmasi.';
    return;
  }
  Object.assign(outcome,{complete:true,total:rows.length,note:'',
    gridProof:{versi:1,awalHalaman:pageOffsets,ukuranPembanding:size,pembanding:proof}});
}

async function reconcileWithholding(request,outcome,read,owner,taxpayerId){
  const rows=withholdingPrimary(request.body,outcome.pages,outcome.pageOffsets,owner,String(request.year),request.kind);
  if(!rows)return;
  const proof=await compareWindows(request,read,rows,withholdingCheckSize,(page,first,size)=>{
    assertOwner(page,owner,taxpayerId,request);
    return withholdingPage(page,first,size);
  });
  if(!proof){
    outcome.note='Halaman pembanding dengan ukuran lain belum cocok dengan rincian laporan.';
    return;
  }
  Object.assign(outcome,{complete:true,total:rows.length,note:'',
    withholdingProof:{versi:1,awalHalaman:outcome.pageOffsets,pembanding:proof}});
}

async function reconcileIssuedWithholding(request,outcome,read,owner,taxpayerId){
  const primary=issuedWithholdingPages(outcome,request.body.Rows);
  if(!primary)return;
  const size=issuedWithholdingCheckSize,comparison={...request,body:{...request.body,Rows:size}};
  const result=await readDirectPages(comparison,{read,verify:page=>assertOwner(page,owner,taxpayerId,request),onPage:()=>{}});
  const other=issuedWithholdingPages(result,size);
  if(!other||!sameIssuedWithholdingRows(primary.rows,other.rows)){
    outcome.note='Isi bukti terbitan pada ukuran halaman pembanding belum terkonfirmasi.';
    return;
  }
  Object.assign(outcome,{complete:true,total:primary.rows.length,note:'',issuedWithholdingProof:{
    versi:1,awalHalaman:outcome.pageOffsets,ukuranPembanding:size,pembanding:other.proof
  }});
}

async function reconcileDocuments(request,outcome,read,owner,taxpayerId){
  const {pageOffsets:offsets,pages}=outcome;
  const {body}=request;
  if(!offsets||offsets.length!==pages.length||body.First!==0||body.TaxpayerAggregateIdentifier!==taxpayerId||
    body.IsCaseCompleted!==true||body.IsSkipInvoiceDocument!==true||body.Filters?.length)return;
  function inspect(page,first,size){
    const rows=page?.Payload?.Data;
    if(page?.IsSuccessful!==true||page.Errors?.length||!Array.isArray(rows)||rows.length>size||
      rows.some(row=>row?.TaxpayerAggregateIdentifier!==taxpayerId||!documentRecordKey(row)))return null;
    return {awal:first,baris:rows.length,totalIndikasi:page.Payload.TotalRecords??null};
  }
  function snapshot(pages,offsets,size){
    if(offsets?.length!==pages.length)return null;
    const records=new Map(),rows=[],proof=[];
    for(const [i,page] of pages.entries()){
      const first=rows.length,part=inspect(page,first,size);
      if(offsets[i]!==first||!part||Boolean(part.baris)!==(i<pages.length-1))return null;
      proof.push(part);
      for(const row of page.Payload.Data){
        const contents=JSON.stringify(row),id=documentRecordKey(row);
        if(records.has(id)&&records.get(id)!==contents)return null;
        records.set(id,contents);
        rows.push(row);
      }
    }
    return {rows,records,proof};
  }
  const primary=snapshot(pages,offsets,body.Rows);
  if(!primary?.rows.length)return;
  const {rows,records}=primary,size=50;
  const duplicates=rows.length-records.size;
  let proof;
  if(duplicates){
    const comparison={...request,body:{...body,Rows:size}};
    const result=await readDirectPages(comparison,{read,verify:page=>assertOwner(page,owner,taxpayerId,request),onPage:()=>{}});
    const other=snapshot(result.pages,result.pageOffsets,size);
    if(other?.records.size===records.size&&[...records].every(([id,contents])=>other.records.get(id)===contents)){
      proof=other.proof;
    }
  }else{
    proof=await compareWindows(request,read,rows,size,(page,first,limit)=>{
      assertOwner(page,owner,taxpayerId,request);
      return inspect(page,first,limit);
    });
  }
  if(!proof){
    outcome.note=duplicates?'Daftar dokumen memuat salinan identik. Cakupan rekaman unik belum terkonfirmasi pada ukuran halaman lain.':
      'Halaman pembanding dengan ukuran lain belum cocok dengan daftar dokumen.';
    return;
  }
  Object.assign(outcome,{complete:true,total:rows.length,note:'',
    documentProof:{versi:1,awalHalaman:offsets,ukuranPembanding:size,pembanding:proof,
      ...(duplicates?{rekamanUnik:records.size,salinanIdentik:duplicates}:{})}});
}

function requestsForReturns(directory,plan){
  const byVersion=new Map(),conflicts=new Set();
  for(const row of directory.pages.flatMap(rowsOf)){
    const {type,period,revision,record,receipt,conflict}=readSptListRow(row,plan.wp,false);
    if(!plan.types.includes(type))continue;
    const annual=['ICT_PITR','ICT_RCITR'].includes(type);
    if(!period){conflicts.add('Daftar SPT memuat masa yang belum dikenali.');continue;}
    if(!inPeriod(period,annual,plan.period))continue;
    if(conflict||revision===null||!idPattern.test(record)){
      conflicts.add('Daftar SPT memuat versi tanpa identitas yang dapat dipastikan.');continue;
    }
    const key=[type,period.label,revision].join('/');
    const version={jenis:type,tahun:period.year,pemb:revision,recordId:record,npwp:plan.wp,nomor:receipt,
      masa:String(period.first).padStart(2,'0')+String(period.last).padStart(2,'0')+period.year};
    const previous=byVersion.get(key);
    if(previous&&previous.version.recordId!==record){
      conflicts.add('Daftar SPT memuat lebih dari satu identitas untuk masa dan pembetulan yang sama.');
      byVersion.set(key,{...previous,ambiguous:true});
    }else if(!previous){
      byVersion.set(key,{version,folder:annual?String(period.year):period.label});
    }
  }
  const requests=[];
  for(const {version,folder,ambiguous} of byVersion.values()){
    if(ambiguous)continue;
    for(const part of directSptParts(version.jenis,version.recordId,plan.wp,version.tahun)){
      const path='spt/'+formFolders.get(version.jenis)+'/'+folder+'/p'+version.pemb+'_'+version.recordId+'/'+part.part+'.json';
      requests.push({...part,key:path,source:'sptisi',packagePath:path,version});
    }
  }
  return {requests,conflicts:[...conflicts]};
}

export function formatDirectEntry(item,types){
  const {directRequest:request,directOutcome:outcome,period,wp}=item;
  const {source,periodCode,year,kind,section,version,part,readPath,payload}=request;
  const proof={dariBeranda:{...(periodCode?{kodeMasa:periodCode}:{}),...(kind?{buktiPotong:{tahun:String(year),jenis:kind}}:{})}};
  const path=request.packagePath??packagePath({source,proof});
  const konteks={npwp:wp,periode:period};
  if(periodCode){
    konteks.tahun=year;
    const first=Number(periodCode.slice(0,2)),last=Number(periodCode.slice(2,4));
    if(first===last)konteks.masa=first;
    else if(first!==1||last!==12)konteks.kodeMasa=periodCode;
    if(source==='bbtotal')konteks.totalOf=path.replace('bukubesar-total/','bukubesar/');
  }
  if(kind)Object.assign(konteks,{tahun:year,jenis:kind});
  if(version)Object.assign(konteks,{spt:version,bagian:part,labelBagian:part.toUpperCase(),
    jenisBagian:part==='induk'?'induk':part.endsWith('-total')?'footer':request.paged?'grid':'rincian'});
  const chosen=isSptList(source)&&types.length!==forms.length;
  const original=outcome.pages;
  const pages=chosen?original.map(page=>selectSptListRows({source,page,proof:{nolPadaSumber:outcome.complete&&outcome.rows===0,
    daftarEkspor:true}},types)?.page).filter(Boolean):original;
  if(!pages.length)return null;
  const rows=pages.reduce((total,page)=>total+rowsOf(page).length,0);
  const complete=outcome.complete&&!section&&!chosen;
  return {path,pages,cap:{sumber:source,label:sources[source],path:readPath,payload,konteks,baris:rows,halaman:pages.length,
    total:chosen?null:outcome.total,lengkap:complete,waktu:new Date().toISOString(),
    metode:'Baca dari beranda Coretax',catatan:[outcome.note,chosen?'Daftar disaring menurut jenis SPT terpilih.':null].filter(Boolean),
    ...(outcome.ledgerProof?{buktiCakupanBukuBesar:outcome.ledgerProof}:{}),
    ...(outcome.withholdingProof?{buktiCakupanBuktiPotong:outcome.withholdingProof}:{}),
    ...(outcome.issuedWithholdingProof?{buktiCakupanBuktiPotongTerbit:outcome.issuedWithholdingProof}:{}),
    ...(outcome.documentProof?{buktiCakupanDokumen:outcome.documentProof}:{}),
    ...(outcome.gridProof?{buktiCakupanHalaman:outcome.gridProof}:{})}};
}

export function mergeDirectRegistration(items,types){
  const source=items[0].source;
  const sections=registrationPanels(source);
  const bySection=new Map(items.map(item=>[item.directRequest.section,item]));
  if(bySection.has('Registered')&&!bySection.has(sections[1]))bySection.set(sections[1],bySection.get('Registered'));
  const available=sections.flatMap(section=>{
    const item=bySection.get(section),entry=item&&formatDirectEntry(item,types);
    return entry?[{section,item,entry}]:[];
  });
  if(!available.length)return null;
  const base=available.find(({item})=>item.directKey===source)??available[0];
  const {path,cap}=base.entry,pages=[],halamanSumber=[],catatan=[];
  const verified=new Set();
  for(const {section,item,entry} of available){
    const {complete,total,note,gridProof}=item.directOutcome;
    const confirmed=complete&&total===entry.cap.baris;
    if(confirmed)verified.add(section);
    if(note)catatan.push(section+' · '+note);
    let first=0;
    for(const page of entry.pages){
      const rows=rowsOf(page).length;
      halamanSumber.push({metode:entry.cap.metode,path:entry.cap.path,payload:{...entry.cap.payload,First:first},
        baris:rows,pencocokan:{bacaLangsung:{bagian:section,lengkap:confirmed,total:confirmed?total:null,
          ...(gridProof&&first===0?{buktiCakupanHalaman:gridProof}:{})}}});
      pages.push(page);
      first+=rows;
    }
  }
  const rows=halamanSumber.reduce((sum,page)=>sum+page.baris,0),complete=verified.size===sections.length;
  for(const section of sections)if(!verified.has(section))catatan.push('Cakupan '+section+' belum terkonfirmasi.');
  return {path,pages,cap:{...cap,baris:rows,halaman:pages.length,
    total:complete?rows:null,lengkap:complete,catatan,halamanSumber}};
}

export async function collectDirectCapture({ext,home,checkpoint,plan,period,includeCancelled,entries,persist,onProgress}){
  const lookupRequest=directLookup(plan.wp);
  const planned=directSourceRequests(plan,'',includeCancelled);
  const possibleParts=plan.types.flatMap(type=>directSptParts(type,'00000000-0000-0000-0000-000000000000',plan.wp,plan.years[0]));
  const allowedPaths=new Set([lookupRequest,...planned,...possibleParts].map(request=>request.path));
  const read=directReader(ext,home,checkpoint,allowedPaths);
  const lookup=(await read(lookupRequest)).Payload;
  const candidates=Array.isArray(lookup?.Taxpayers)?lookup.Taxpayers:[];
  const matches=candidates.filter(row=>normalizeId(row?.UniqueIdentificationNumber)===plan.wp);
  const [subject]=matches;
  if(lookup?.IsNotTheSameOrganization!==false||lookup.TooManyResults!==false||matches.length!==1||
      subject.IsSelectable!==true||!idPattern.test(subject.AggregateIdentifier))
    throw directError('DIRECT_IDENTITY','Coretax belum mengonfirmasi satu WP yang dapat dipilih untuk penugasan ini.');
  const taxpayerId=subject.AggregateIdentifier;
  if(entries.some(entry=>entry.directSubject&&entry.directSubject!==taxpayerId))
    throw directError('DIRECT_IDENTITY','Identitas WP Coretax berbeda dari antrean yang tersimpan.');
  const pending=new Map(),stored=new Map(entries.filter(entry=>entry.directKey).map(entry=>[entry.directKey,entry]));
  const refreshedLedgerTotals=new Set();
  let directory=null,conflicts=[];

  function reconcileLedger(periodCode){
    const key='bb/'+periodCode,detail=stored.get(key),summary=stored.get('bbtotal/'+periodCode);
    const outcome=detail?.directOutcome;
    if(!outcome?.ledgerOffsets||outcome.complete||!summary?.directOutcome.complete||!refreshedLedgerTotals.has(periodCode))return;
    const total=formatDirectEntry(summary,plan.types);
    const coverage=ledgerTotalsCoverage(formatDirectEntry(detail,plan.types),total,outcome.ledgerOffsets,plan.wp);
    if(coverage==='cocok'){
      Object.assign(outcome,{complete:true,total:null,note:'',ledgerProof:ledgerTotalProof(total.path,outcome.ledgerOffsets)});
      pending.delete(key);
    }else if(coverage==='saldo-berbeda'){
      outcome.note='Debit, kredit, dan sisa cocok. Saldo terfilter Coretax berbeda dari jumlah debit dan kredit.';
    }else if(coverage==='komponen-berbeda'){
      outcome.note='Rincian buku besar belum cocok dengan debit, kredit, atau sisa pada total terfilter Coretax.';
    }
    if(pending.has(key))pending.get(key).note=outcome.note;
  }

  async function save(request,outcome){
    if(!outcome.pages.length)return;
    const previous=stored.get(request.key);
    const {source,periodCode,year,kind,section,version,part,packagePath}=request;
    const entry={id:previous?.id??crypto.randomUUID(),wp:plan.wp,period,source:request.source,directKey:request.key,
      directSubject:taxpayerId,directOutcome:outcome,directRequest:{source,periodCode,year,kind,section,version,part,packagePath,
        paged:request.paged,readPath:request.path,payload:request.body},
      name:subject.Name??subject.TaxpayerName??''};
    if(previous)entries.splice(entries.indexOf(previous),1,entry);
    else entries.push(entry);
    stored.set(request.key,entry);
    if(source==='bb'||source==='bbtotal')reconcileLedger(periodCode);
    await persist();
  }

  async function run(request,force=false){
    await checkpoint();
    onProgress(request);
    const ledgerDetail=request.source==='bbtotal'?stored.get('bb/'+request.periodCode)?.directOutcome:null;
    const refreshLedgerTotal=ledgerDetail?.ledgerOffsets&&!ledgerDetail.complete;
    const previous=stored.get(request.key);
    let outcome=!force&&!refreshLedgerTotal&&previous?.directRequest.section===request.section&&previous?.directOutcome;
    if(!outcome?.complete){
      outcome=await readDirectPages(request,{read,verify:page=>assertOwner(page,plan.wp,taxpayerId,request),
        onPage:result=>save(request,result)});
      const reconcile=gridComparisonSize(request)?reconcileGrid:
        {bplawan:reconcileWithholding,bpterbit:reconcileIssuedWithholding,dokumen:reconcileDocuments}[request.source];
      if(reconcile&&!outcome.complete){
        try{await reconcile(request,outcome,read,plan.wp,taxpayerId);}
        catch(error){
          outcome.note=error.message;
          if(stopCodes.has(error.code)){await save(request,outcome);throw error;}
        }
      }
      if(request.source==='bbtotal'&&outcome.complete)refreshedLedgerTotals.add(request.periodCode);
      await save(request,outcome);
    }
    if(request.source==='sptdaftar')directory=outcome;
    if(outcome.complete)pending.delete(request.key);
    else pending.set(request.key,{request,note:outcome.note});
  }

  const plannedSources=directSourceRequests(plan,taxpayerId,includeCancelled);
  const withholdingNeedsIssuer=request=>request.source==='bplawan'&&request.kind==='NPMP';
  const unavailable=plannedSources.filter(withholdingNeedsIssuer).map(({year})=>({
    path:'bukti-potong-lawan/'+year+'/NPMP.json',sumber:'bplawan',
    pesan:'Coretax mensyaratkan NPWP pemotong untuk laporan NPMP '+year+'.'
  }));
  const sourceRequests=plannedSources.filter(request=>!withholdingNeedsIssuer(request));
  for(const request of sourceRequests)await run(request,request.source==='sptdaftar'&&stored.has(request.key));
  async function readReturns(){
    if(!plan.sources.includes('sptisi')||!directory?.complete)return;
    const forms=requestsForReturns(directory,plan);
    conflicts=forms.conflicts;
    for(const request of forms.requests)if(!stored.get(request.key)?.directOutcome?.complete&&!pending.has(request.key))await run(request);
    return forms.requests;
  }
  let returnRequests=await readReturns();
  if(pending.size){
    onProgress(null);
    for(const {request} of [...pending.values()])await run(request,true);
    returnRequests??=await readReturns();
  }
  const allowed=new Set([...sourceRequests,...(returnRequests||[])].map(request=>request.key));
  for(let index=entries.length-1;index>=0;index--){
    if(entries[index].directKey&&!allowed.has(entries[index].directKey))entries.splice(index,1);
  }
  for(const {request,note} of pending.values()){
    if(request.source==='bpterbit'&&!stored.get(request.key)?.directOutcome?.pages.length)
      unavailable.push({path:request.packagePath,sumber:request.source,pesan:note});
  }
  const issues=[...new Set([...pending.values()].map(({request,note})=>{
    const scope=request.source==='bpterbit'?' · '+request.periodCode+' · '+request.kind:'';
    return (request.section??sources[request.source])+scope+' · '+note;
  }))].concat(conflicts,
    unavailable.map(({sumber,pesan})=>sources[sumber]+' · '+pesan+' Cakupan belum dapat diperiksa.'));
  if(plan.sources.includes('tabelumum'))issues.push('Tabel lain yang terlihat tersedia melalui Tambahkan tabel atau berkas sendiri.');
  if(plan.sources.includes('sptisi')&&!directory?.complete)issues.push('Induk dan lampiran SPT tertunda sampai daftar pelaporan dapat dicocokkan seluruhnya.');
  return {issues,unavailable,pending:pending.size>0||conflicts.length>0};
}
