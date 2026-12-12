export function documentRecordKey(row){
  const id=row?.RecordId;
  return typeof id==='string'&&id.trim()?id:null;
}

export function distinctDocumentRows(rows){
  const seen=new Set();
  return rows.filter(row=>{
    if(!documentRecordKey(row))return true;
    const contents=JSON.stringify(row);
    if(seen.has(contents))return false;
    seen.add(contents);
    return true;
  });
}
