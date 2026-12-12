import {checkIdentity,normalizeId} from '../app-data.js';
import {submittedRowKey,wholePreview} from '../app-spt-progress.js';

export function submittedDirectoryProof(entry,expectedOwner){
  if(entry?.path!=='spt/daftar.json')return null;
  const {cap,pages}=entry,owner=normalizeId(expectedOwner);
  if(!owner||/^0+$/.test(owner)||!cap||cap.sumber!=null&&cap.sumber!=='sptdaftar'||cap.payload||
     normalizeId(cap.konteks?.npwp)!==owner||!Array.isArray(pages)||!pages.length||
     cap.halaman!=null&&cap.halaman!==pages.length)return null;
  const observations=cap.halamanSumber,count=cap.baris;
  if(!Number.isSafeInteger(count)||count<0||cap.total!=null&&cap.total!==count||
     !Array.isArray(observations)||observations.length!==pages.length)return null;
  const first=observations[0]?.pencocokan,report=first?.daftarPratinjau;
  if(!wholePreview(report)||!report.id||report.pages!==pages.length||report.rows!==count||
     report.total!=null&&report.total!==count)return null;
  const byRange=Boolean(first.rentangDaftar),seen=new Set(),reportKey=JSON.stringify(report);
  let last=0;
  for(const [i,page] of pages.entries()){
    const observation=observations[i],proof=observation?.pencocokan,data=page?.Payload?.Data;
    if(observation?.metode!=='Tabel tampak'||!Array.isArray(data)||page.IsSuccessful===false||page.Errors?.length||
       observation.baris!==data.length||observation.klasifikasiSpt?.barisSumber!==data.length||
       observation.klasifikasiSpt.barisDilewati!==0||
       proof?.ownerEvidence!=='Panel WP pada SPT Dilaporkan'||proof.indexScope!=='Daftar SPT lintas masa'||
       proof.halamanDaftar!==i+1||JSON.stringify(proof.daftarPratinjau)!==reportKey||
       proof.morePagesAvailable||Boolean(proof.rentangDaftar)!==byRange)return null;
    if(data.some(row=>!row||typeof row!=='object'||Array.isArray(row)))return null;
    try{checkIdentity(data,owner);}catch{return null;}
    if(!data.length&&!(pages.length===1&&proof.nolPadaSumber===true&&page.Payload.TotalRecords===0))return null;
    if(byRange){
      const range=proof.rentangDaftar;
      if(range.first!==(count?last+1:0)||range.last!==last+data.length||range.total!==count)return null;
    }else if(proof.nomorHalamanSumber!==i+1)return null;
    const stamp=JSON.stringify(data.map(submittedRowKey));
    if(seen.has(stamp))return null;
    seen.add(stamp);last+=data.length;
  }
  return last===count?{rows:count,pages:pages.length,total:report.total??null}:null;
}
