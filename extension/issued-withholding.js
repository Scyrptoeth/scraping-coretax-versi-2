import {normalizeId} from './app-data.js';

export const issuedWithholdingPath='/report/api/returnsheet/taxpayerwithholdingslipsreport-list';
export const issuedWithholdingKinds=['BPPU','BPNR','BPSP','BPCY','BP21','BP26','BPA1','BPA2','NPMP'];
export const issuedWithholdingPageSize=100;
export const issuedWithholdingCheckSize=10;

export function issuedWithholdingRowMatches(row,owner,periodCode){
  const issuers=[row?.WitholderTin,row?.WithholderTin].filter(value=>value!=null&&String(value).trim());
  const year=String(row?.FiscalYear??'');
  return issuers.length>0&&issuers.every(value=>normalizeId(value)===owner)&&
    String(row?.TaxPeriodCode??'')===periodCode&&(!year||year===periodCode.slice(-4));
}

export function issuedWithholdingPages(outcome,size){
  const {pages,pageOffsets}=outcome;
  if(!pageOffsets||!pages.length||pageOffsets.length!==pages.length)return null;
  const rows=[],proof=[];
  for(const [index,page] of pages.entries()){
    const first=rows.length,data=page.Payload?.Data;
    if(pageOffsets[index]!==first||page.IsSuccessful!==true||page.Errors?.length||
      !Array.isArray(data)||data.length>size||Boolean(data.length)!==(index<pages.length-1))return null;
    proof.push({awal:first,baris:data.length,totalIndikasi:page.Payload.TotalRecords??null});
    rows.push(...data);
  }
  return {rows,proof};
}

export function sameIssuedWithholdingRows(first,second){
  if(first.length!==second.length)return false;
  // Issued reports can repeat an aggregate ID or document number across statuses.
  const totals=new Map();
  for(const row of first){
    const key=JSON.stringify(row);
    totals.set(key,(totals.get(key)??0)+1);
  }
  for(const row of second){
    const key=JSON.stringify(row),n=totals.get(key);
    if(!n)return false;
    if(n===1)totals.delete(key);
    else totals.set(key,n-1);
  }
  return totals.size===0;
}
