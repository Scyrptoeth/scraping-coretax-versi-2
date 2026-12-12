import {normalizeId} from '../app-data.js';
import {homeWithholdingGroup,verifyHomeRowOwners} from '../app-home-plan.js';
import {periodOf} from '../app-spt-plan.js';
import {displayedLedgerAmount as displayedAmount} from './ledger-table.js';
import {rowsOf} from './model.js';

const slipNumber='Nomor Bukti Pemotongan/Pemungutan';

export const isDisplayedWithholding=row=>Object.hasOwn(row,slipNumber);

export function displayedWithholding(row,entry,owner){
  const {path}=entry,{npwp,tahun,jenis}=entry.cap?.konteks??{};
  const group=homeWithholdingGroup(row,jenis);
  const id=normalizeId(row['NPWP Pemotong']);
  const number=String(row[slipNumber]??'').trim();
  if(!owner||normalizeId(npwp)!==owner||normalizeId(row['NPWP Penerima Penghasilan'])!==owner||
    !group||String(group.tahun)!==String(tahun)||path!=='bukti-potong-lawan/'+tahun+'/'+group.jenis+'.json'||
    !id||/^0+$/.test(id)||!number||/^[-–—]+$/.test(number))return null;
  try{verifyHomeRowOwners([row],{source:'bplawan',wp:owner});}catch{return null;}
  return {id,name:row['Nama Pemotong'],year:String(tahun),path,number,
    base:displayedAmount(row['Dasar Pengenaan Pajak (Rp)']??row['Dasar Pengenaan Pajak']),
    tax:displayedAmount(row['Pajak Penghasilan (Rp)']??row['Pajak Penghasilan'])};
}

export function incomingWithholdingRows(pkg){
  const owner=normalizeId(pkg.manifest.wp?.npwp);
  return pkg.entries.filter(entry=>entry.cap?.sumber==='bplawan'||entry.path.startsWith('bukti-potong-lawan/'))
    .flatMap(entry=>rowsOf(entry).flatMap(row=>{
      const path=entry.path;
      if(!isDisplayedWithholding(row))return [{
        id:row.WitholderTin??row.WithholderTin,name:row.WitholderName??row.WithholderName,
        year:String(row.__Y||periodOf(row.TaxPeriodCode,true)?.year||''),base:row.TaxBase,tax:row.IncomeTax,path
      }];
      const displayed=displayedWithholding(row,entry,owner);
      return displayed?[displayed]:[];
    }));
}
