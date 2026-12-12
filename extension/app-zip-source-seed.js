import {normalizeId,reportSource,rowsOf,sources} from './app-data.js';
import {finishHomeTable,homeTableSections,verifiedHomeTableSection} from './app-home-coverage.js';
import {planHomeCapture,scopeHomeRows,verifyHomeRowOwners} from './app-home-plan.js';
import {appendPackageEntry,isSptList,packagePath} from './app-package-entries.js';
import {periodOf} from './app-spt-plan.js';
import {selectLedgerRows} from './ledger-status.js';

const ledger=new Set(['bb','bbtotal']);

function archivedTablePage(record,entry,index,scope){
  const {cap,pages}=entry,source=cap.sumber;
  const observation=cap.halamanSumber[index],page=pages[index],proof=observation?.pencocokan;
  if(observation?.metode!=='Dari beranda Coretax'||!proof?.dariBeranda||!page||
     page.IsSuccessful===false||page.Errors?.length)return null;
  const tablePages=proof.dariBeranda.buktiTabel?.halaman;
  if(Array.isArray(tablePages)&&tablePages.some(part=>part===null))return null;
  const counts=reportSource(page);
  if(counts.rows!==observation.baris||counts.total!==observation.total)return null;
  try{verifyHomeRowOwners(rowsOf(page),{source,wp:scope.wp});}catch{return null;}
  return {id:crypto.randomUUID(),wp:scope.wp,period:scope.period,source,spt:'',...counts,page,
    name:observation.asal||sources[source],origin:observation.metode,proof:{...proof,
      hasilSebelumnya:{berkas:entry.path,halaman:index+1,waktu:record.meta.dibuat,...(record.manifestHash?{shaManifest:record.manifestHash}:{})}}};
}

async function certifiedTable(item,archived,detail){
  const entry=appendPackageEntry(new Map(),item,item.wp);
  const duplicates=archived.cap.sumberSalinanIdentik;
  if(duplicates!=null){
    if(!Array.isArray(duplicates)||duplicates.some(copy=>copy===null))return null;
    entry.cap.sumberSalinanIdentik=duplicates;
  }
  await finishHomeTable(entry,detail);
  return entry.cap.lengkap===true?entry:null;
}

// Call only after the current Coretax taxpayer directory has been verified.
// Unproved, obsolete or mismatched sources are left for the ordinary reader.
export async function seedZipSources(record,scope,options,ownerContext){
  if(normalizeId(record.meta?.wp?.npwp)!==scope.wp||record.meta.periode!==scope.period||
     !/^[a-f0-9]{64}$/.test(ownerContext))return [];
  const plan=planHomeCapture({wp:scope.wp,period:options.periode,sources:options.sumber,types:options.jenisSpt});
  const months=new Set(plan.months),years=new Set(plan.years.map(String));
  const selected=new Set(plan.sources.filter(source=>!isSptList(source)&&
    (homeTableSections(source).length||ledger.has(source)||source==='bplawan')));
  const candidates=new Map();
  for(const entry of record.entries){
    const {path,cap,pages}=entry,source=cap?.sumber;
    if(!selected.has(source)||normalizeId(cap.konteks?.npwp)!==scope.wp||cap.konteks.periode!==scope.period||
       !Array.isArray(pages)||!Array.isArray(cap.halamanSumber)||cap.halamanSumber.length!==pages.length||
       (ledger.has(source)||source==='bplawan')&&pages.length!==1||
       pages.reduce((total,page)=>total+rowsOf(page).length,0)!==cap.baris)continue;
    for(let index=0;index<pages.length;index++){
      let item=archivedTablePage(record,entry,index,scope);
      if(!item||packagePath(item)!==path)continue;
      const home=item.proof.dariBeranda;
      let group=path;
      if(ledger.has(source)){
        if(!/^(0[1-9]|1[0-2])(0[1-9]|1[0-2])(?:19|20)\d{2}$/.test(home.kodeMasa??''))continue;
        const period=periodOf(home.kodeMasa,false);
        const month=n=>period.year+'-'+String(n).padStart(2,'0');
        const marker=source==='bb'?home.buktiTabel:home.buktiRingkasan;
        if(!period||!months.has(month(period.first))||!months.has(month(period.last))||marker?.konteksWp!==ownerContext)continue;
        if(source==='bbtotal'&&cap.konteks.totalOf!==path.replace('bukubesar-total/','bukubesar/'))continue;
        // Recompute the user's filter on the archived rows, and preserve the original coverage checks.
        if(scopeHomeRows(rowsOf(item.page),{source,wp:scope.wp,period:options.periode,types:options.jenisSpt,
          sourceWp:scope.wp,sourceLedgerCode:home.kodeMasa}).rows.length!==item.rows)continue;
        if(cap.halamanSumber[index].pemilihanBukuBesar?.ikutkanBatal!==Boolean(options.bbBatal))continue;
        item=selectLedgerRows(item,Boolean(options.bbBatal));
        if(item.rows!==cap.baris)continue;
      }else if(source==='bplawan'){
        const year=String(home.buktiPotong?.tahun??'');
        if(!years.has(year)||String(cap.konteks.tahun)!==year||cap.konteks.jenis!==home.buktiPotong?.jenis)continue;
      }else{
        if(!await verifiedHomeTableSection(item,scope.wp,ownerContext))continue;
        group=path+'\n'+home.bagian;
      }
      // A second candidate for the same section is ambiguous and must be read again.
      candidates.set(group,candidates.has(group)?null:{item,archived:entry});
    }
  }
  const retained=[],ledgerDetails=new Map(),summaries=[];
  for(const candidate of candidates.values()){
    if(!candidate)continue;
    const {item,archived}=candidate;
    if(item.source==='bbtotal'){summaries.push(candidate);continue;}
    if(ledger.has(item.source)||item.source==='bplawan'){
      const entry=await certifiedTable(item,archived);
      if(!entry)continue;
      if(item.source==='bb')ledgerDetails.set(entry.path,entry);
    }
    retained.push(item);
  }
  for(const {item,archived} of summaries){
    const detail=ledgerDetails.get(packagePath(item).replace('bukubesar-total/','bukubesar/'));
    if(await certifiedTable(item,archived,detail))retained.push(item);
  }
  return retained;
}
