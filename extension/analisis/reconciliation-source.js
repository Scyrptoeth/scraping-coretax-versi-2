import {rowsOf} from './model.js';

export function failedSourcePaths(pkg){
  const failures=Array.isArray(pkg.manifest.gagal)?pkg.manifest.gagal:[];
  return new Set(failures.map(item=>String(typeof item==='string'?item:item?.path??'').replace(/^data\//,'')));
}

export function captureGridRecords(entry){
  if(!entry?.pages?.length)return null;
  const rows=[];
  for(const [pageIndex,page] of entry.pages.entries()){
    if(page?.IsSuccessful===false||page?.Errors?.length||
      ![page,page?.Data,page?.Payload,page?.Payload?.Data,page?.Payload?.rows].some(Array.isArray))return null;
    for(const [index,row] of rowsOf({...entry,pages:[page]}).entries()){
      rows.push({row,path:entry.path,page:pageIndex+1,line:index+1});
    }
  }
  const {baris,halaman}=entry.cap||{};
  if(baris!=null&&baris!==rows.length||halaman!=null&&halaman!==entry.pages.length)return null;
  return rows;
}
