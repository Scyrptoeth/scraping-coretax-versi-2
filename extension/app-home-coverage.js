import {normalizeId,rowsOf,sources} from './app-data.js';
import {packagePath} from './app-package-entries.js';
import {homeWithholdingGroup} from './app-home-plan.js';
import {ledgerComponentsMatch,reconcileLedgerTotals,sameLedgerSummaryAmounts} from './analisis/ledger-reconciliation.js';
import {registrationPanels} from './registration-panels.js';

const summaryComplete='Saldo pembanding terkonfirmasi untuk masa dan filter yang dipilih.';
const duplicateSummary='Baris Filtered sama dengan baris Total. Rincian utuh yang cocok diperlukan untuk mengonfirmasi saldo masa ini.';

export const taxRegistrationGroups=registrationPanels('jenispajak');
const singleTable=new Set(['pihak','bank','klu','nomorlain','sertel','dokumen','flag','pbb','sptarsip','sptbelum']);

export function homeTableSections(source){
  return singleTable.has(source)?[sources[source]]:registrationPanels(source);
}

export async function homeDigest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export function homeRowStamp(rows,columns){
  return homeDigest(rows.map(row=>columns.map(k=>row[k])));
}

async function checkTable(page,observation,source,owner){
  const proof=observation.pencocokan,home=proof?.dariBeranda,table=home?.buktiTabel,rows=rowsOf(page);
  const filtered=source==='bb'?home?.filterAktif:false;
  if(!table||table.versi!==1||table.sumber!==source||table.npwp!==owner||!/^[a-f0-9]{64}$/.test(table.konteksWp)||
    observation.metode!=='Dari beranda Coretax'||!Array.isArray(table.halaman)||!table.halaman.length||table.halaman.length!==home.jumlahHalaman||
    home.rentangUtuh!==true||typeof filtered!=='boolean'||home.filterAktif!==filtered||proof.morePagesAvailable!==false||
    !Array.isArray(proof.columns)||!proof.columns.length||new Set(proof.columns).size!==proof.columns.length||
    page.IsSuccessful===false||page.Errors?.length||!Number.isSafeInteger(home.totalTampilan)||home.totalTampilan<0||
    home.totalTampilan!==rows.length||home.barisSumber!==rows.length||observation.baris!==rows.length)return null;
  if(!rows.every(row=>row&&typeof row==='object'&&proof.columns.every(col=>Object.hasOwn(row,col))))return null;
  if(source==='jenispajak'&&!rows.every(row=>row['Kelompok pendaftaran']===home.bagian))return null;
  if(!rows.length){
    if(!home.kosongPadaSumber||!proof.nolPadaSumber||page.Payload?.TotalRecords!==0||table.halaman.length!==1)return null;
  }else if(home.kosongPadaSumber||proof.nolPadaSumber)return null;
  const priorRows=new Set();
  let last=0;
  for(const part of table.halaman){
    const from=rows.length?last+1:0;
    if(part.dari!==from||!Number.isSafeInteger(part.sampai)||part.sampai<from||part.sampai>rows.length||
      part.total!==home.totalTampilan||part.filterAktif!==filtered)return null;
    const slice=rows.slice(last,part.sampai);
    if(await homeRowStamp(slice,proof.columns)!==part.sidikBaris)return null;
    const keys=slice.map(row=>JSON.stringify(proof.columns.map(col=>row[col])));
    if(keys.some(k=>priorRows.has(k)))return null;
    for(const key of keys)priorRows.add(key);
    last=part.sampai;
  }
  return last===rows.length?{rows:last,section:home.bagian,context:table.konteksWp}:null;
}

export async function verifiedHomeTableSection(item,owner,ownerContext){
  const home=item.proof?.dariBeranda;
  if(home?.buktiTabel?.konteksWp!==ownerContext||!homeTableSections(item.source).includes(home?.bagian))return false;
  const observation={pencocokan:item.proof,metode:item.origin,baris:item.rows};
  return Boolean(await checkTable(item.page,observation,item.source,owner));
}

async function finishHomeLedger(entry,observations,detail){
  const {path,cap,pages}=entry,summary=cap.sumber==='bbtotal';
  cap.lengkap=false;cap.total=null;
  if(summary)cap.catatan=(cap.catatan||[]).filter(note=>note!==summaryComplete&&note!==duplicateSummary);
  const [page]=pages,[observation]=observations,proof=observation?.pencocokan,home=proof?.dariBeranda,selection=observation?.pemilihanBukuBesar;
  const owner=normalizeId(cap.konteks?.npwp),rows=rowsOf(page),n=rows.length;
  if(!owner||/^0+$/.test(owner)||pages.length!==1||observations.length!==1||observation?.metode!=='Dari beranda Coretax'||
    !/^\d{8}$/.test(home?.kodeMasa??'')||path!==packagePath({source:cap.sumber,proof})||
    home.lingkupMasaTerkonfirmasi!==true||home.filterLain!==false||home.barisMasaBelumDikonfirmasi!==0||
    home.masaTidakDikenali!==0||home.diLuarPeriode!==0||home.barisSumber!==n||cap.baris!==n||observation.baris!==n||
    proof.morePagesAvailable!==false||page.IsSuccessful===false||page.Errors?.length||
    typeof selection?.ikutkanBatal!=='boolean'||home.transaksiDibatalkan!==(selection.ikutkanBatal?'Yes':'No')||
    selection.jenis!==(summary?'total':'rincian')||selection.cakupanOpsi!=='sesuai'||selection.filterLainPadaSumber!==false||
    selection.filterPembatalanSumber!==(selection.ikutkanBatal?'tanpa-filter-pembatalan':'aktif')||
    selection.barisSumber!==n||selection.barisTersimpan!==n||selection.konflikStatus!==0||selection.batalDilewati!==0)return;
  if(cap.sumberSalinanIdentik?.some(copy=>{
    const other=copy.pemilihanBukuBesar;
    return !other||['jenis','ikutkanBatal','filterPembatalanSumber','filterLainPadaSumber','cakupanOpsi','konflikStatus','batalDilewati']
      .some(field=>other[field]!==selection[field]);
  }))return;
  if(summary){
    const marker=home.buktiRingkasan,columns=['Key','Debit','Kredit','Debit Tersisa','Kredit Tersisa','Saldo'];
    if(marker?.versi!==1||marker.npwp!==owner||!/^[a-f0-9]{64}$/.test(marker.konteksWp)||
      !Array.isArray(proof.columns)||proof.columns.length!==columns.length||!columns.every(c=>proof.columns.includes(c))||
      rows.filter(r=>r.Key==='Filtered').length!==1||rows.filter(r=>r.Key==='Total').length>1||
      !rows.every(r=>['Filtered','Total'].includes(r.Key)&&columns.every(c=>Object.hasOwn(r,c)))||
      marker.sidikBaris!==await homeRowStamp(rows,proof.columns))return;
    if(sameLedgerSummaryAmounts(rows.find(row=>row.Key==='Filtered'),rows.find(row=>row.Key==='Total'))){
      const proposed={...entry,cap:{...cap,lengkap:true}};
      const check=detail&&detail.path===cap.konteks.totalOf?
        reconcileLedgerTotals({manifest:{wp:{npwp:owner}},entries:[detail,proposed]})[0]:null;
      if(check?.Hasil!=='Saldo cocok'||!ledgerComponentsMatch(check)){
        cap.catatan.push(duplicateSummary);return;
      }
    }
  }else if(selection.tidakDiketahui!==0||!await checkTable(page,observation,cap.sumber,owner))return;
  cap.lengkap=true;cap.total=n;
  const note=summary?summaryComplete:
    n?'Seluruh '+n+' baris cocok dengan rentang tabel Coretax pada masa dan filter yang dipilih.':
      'Coretax menampilkan nol baris untuk masa dan filter yang dipilih.';
  if(!cap.catatan.includes(note))cap.catatan.push(note);
}

async function finishHomeWithholding(entry,observations){
  const {path,cap,pages}=entry,[page]=pages,[observation]=observations;
  cap.lengkap=false;cap.total=null;
  const proof=observation?.pencocokan,report=proof?.dariBeranda?.buktiPotong;
  const owner=normalizeId(cap.konteks?.npwp),year=String(cap.konteks?.tahun??''),kind=cap.konteks?.jenis;
  if(!owner||/^0+$/.test(owner)||pages.length!==1||observations.length!==1||
    report?.tahun!==year||report.jenis!==kind||path!==packagePath({source:'bplawan',proof}))return;
  const checked=await checkTable(page,observation,'bplawan',owner);
  if(!checked||checked.rows!==cap.baris||checked.context!==await homeDigest([owner,year,kind]))return;
  if(!rowsOf(page).every(row=>normalizeId(row['NPWP Penerima Penghasilan'])===owner&&
    String(homeWithholdingGroup(row,kind)?.tahun)===year))return;
  cap.lengkap=true;cap.total=checked.rows;
  cap.catatan.push(checked.rows?'Seluruh '+checked.rows+' baris cocok dengan rentang laporan untuk WP, tahun, dan jenis bukti yang dipilih.':
    'Coretax menampilkan nol baris untuk WP, tahun, dan jenis bukti yang dipilih.');
}

export async function finishHomeTable(entry,detail){
  const {cap,pages}=entry;
  const wanted=homeTableSections(cap.sumber),evidence=cap.halamanSumber||[];
  if(['bb','bbtotal'].includes(cap.sumber)&&evidence.some(h=>h.pencocokan?.dariBeranda))return finishHomeLedger(entry,evidence,detail);
  if(cap.sumber==='bplawan'&&evidence.some(h=>h.pencocokan?.dariBeranda))return finishHomeWithholding(entry,evidence);
  if(!wanted.length||!evidence.some(h=>h.pencocokan?.dariBeranda))return;
  const owner=normalizeId(cap.konteks?.npwp);
  let total=0,context;
  const seen=new Set();
  if(owner&&pages.length===evidence.length){
    for(const [i,page] of pages.entries()){
      const checked=await checkTable(page,evidence[i],cap.sumber,owner);
      if(!checked||!wanted.includes(checked.section)||seen.has(checked.section)||context&&context!==checked.context){
        cap.lengkap=false;cap.total=null;return;
      }
      context=checked.context;seen.add(checked.section);total+=checked.rows;
    }
  }
  if(wanted.length!==seen.size||total!==cap.baris){
    cap.lengkap=false;cap.total=null;
    const missing=wanted.filter(section=>!seen.has(section));
    if(missing.length)cap.catatan.push('Kelengkapan bagian '+missing.join(', ')+' masih perlu diperiksa.');
    return;
  }
  cap.lengkap=true;cap.total=total;
  const msg=total?'Seluruh '+total+' baris pada '+wanted.length+' bagian cocok dengan tabel Coretax tanpa filter.':
    'Coretax menampilkan nol baris untuk seluruh bagian yang diperiksa tanpa filter.';
  if(!cap.catatan.includes(msg))cap.catatan.push(msg);
}
