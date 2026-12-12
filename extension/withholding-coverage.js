import {normalizeId} from './app-data.js';
import {homeWithholdingGroup} from './app-home-plan.js';

export const withholdingPageSize=50;
export const withholdingCheckSize=25;
const reportPath='/report/api/returnsheet/tinwithholdingslipsreport-list';
const supported=new Set(['BP21','BP26','BPA1','BPA2','BPCY','BPPU','BPSP']);

function matchesScope(query,owner,year,kind){
  return Boolean(owner)&&normalizeId(query?.IncomeRecipientTin)===owner&&supported.has(kind)&&
    query.WithholdingSlipsType===kind&&query.TaxYear===year+'-01-01T00:00:00+07:00'&&
    query.First===0&&query.Rows===withholdingPageSize&&Array.isArray(query.Filters)&&!query.Filters.length&&
    ![query.TaxPeriod,query.WithholderTin,query.WithholdingSlipsNumber,query.WithholdingSlipsStatus,query.SortField].some(Boolean);
}

export function withholdingPage(page,first,size){
  const rows=page?.Payload?.Data,total=page?.Payload?.TotalRecords;
  // The report uses the page boundary as its provisional total.
  // A full page may advertise another row, while a short page uses the boundary itself.
  if(page?.IsSuccessful!==true||page.Errors?.length||!Array.isArray(rows)||rows.length>size||
    total!==first+size+(rows.length===size?1:0))return null;
  return {awal:first,baris:rows.length,totalIndikasi:total};
}

export function withholdingPrimary(query,pages,offsets,owner,year,kind){
  if(!matchesScope(query,owner,year,kind)||!Array.isArray(offsets)||!pages?.length||offsets.length!==pages.length)return null;
  const rows=[],seen=new Set();
  for(const [index,page] of pages.entries()){
    const first=rows.length,observed=withholdingPage(page,first,query.Rows);
    if(offsets[index]!==first||!observed||Boolean(observed.baris)!==(index<pages.length-1))return null;
    for(const row of page.Payload.Data){
      const issuedBy=normalizeId(row?.WitholderTin??row?.WithholderTin);
      const number=String(row?.WithholdingSlipsNumber??'').trim();
      const statedOwners=[row?.EmployeeTin,row?.IncomeRecipientTin].filter(Boolean);
      const key=JSON.stringify([issuedBy,number,row?.TaxPeriodCode]);
      if(!issuedBy||/^0+$/.test(issuedBy)||!number||/^[-–—]+$/.test(number)||seen.has(key)||
        String(homeWithholdingGroup(row,kind)?.tahun)!==year||
        !statedOwners.length||statedOwners.some(id=>normalizeId(id)!==owner))return null;
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}

export function comparisonOffsets(count,size){
  return count?[...new Set([0,Math.floor((count-1)/size)*size,count])]:[0];
}

export function withholdingCoverageVerified(entry,owner){
  const proof=entry?.cap?.buktiCakupanBuktiPotong,cap=entry?.cap;
  const {tahun,jenis,npwp}=cap?.konteks??{},year=String(tahun);
  if(proof?.versi!==1||cap.lengkap!==true||cap.sumber!=='bplawan'||cap.path!==reportPath||
    normalizeId(npwp)!==owner||entry.path!=='bukti-potong-lawan/'+year+'/'+jenis+'.json'||
    cap.halaman!==entry.pages.length)return false;
  const rows=withholdingPrimary(cap.payload,entry.pages,proof.awalHalaman,owner,year,jenis);
  if(!rows||rows.length!==cap.baris||cap.total!==rows.length)return false;
  const checks=comparisonOffsets(rows.length,withholdingCheckSize);
  return Array.isArray(proof.pembanding)&&proof.pembanding.length===checks.length&&checks.every((awal,i)=>{
    const baris=Math.min(withholdingCheckSize,rows.length-awal),observed=proof.pembanding[i];
    return observed?.awal===awal&&observed.baris===baris&&
      observed.totalIndikasi===awal+withholdingCheckSize+(baris===withholdingCheckSize?1:0);
  });
}
