const types=[
  ['UU','Undang-Undang'],['PP','Peraturan Pemerintah'],['PMK','Peraturan Menteri Keuangan'],['KMK','Keputusan Menteri Keuangan'],
  ['PER','Peraturan Dirjen Pajak'],['SE','Surat Edaran Dirjen Pajak'],['KEP','Keputusan Dirjen Pajak'],['ND','Nota Dinas Direktur Jenderal Pajak'],['SDSN','SDSN']
];
const collator=new Intl.Collator('id',{numeric:true,sensitivity:'base'});
const clean=value=>String(value??'').trim().toLowerCase();
const compact=value=>clean(value).replace(/\b(tahun|nomor)\b/g,'').replace(/[^a-z0-9]/g,'');
const typeNames=new Map(types.map(([short,name],i)=>[compact(name),{type:name,short,typeIndex:i}]));
for(const [short,name] of types)typeNames.set(clean(short),typeNames.get(compact(name)));
for(const [alias,short] of [
  ['Peraturan Direktur Jenderal Pajak','PER'],['Keputusan Direktur Jenderal Pajak','KEP'],
  ['Surat Edaran Direktur Jenderal Pajak','SE'],['Undang-Undang Republik Indonesia','UU']
])typeNames.set(compact(alias),typeNames.get(clean(short)));

function kind(value){
  return typeNames.get(compact(value))||{type:value,short:value,typeIndex:types.length};
}
function serialNumber(short,number){
  const value=String(number).trim().replace(/\bnomor\s+/i,'');
  if(['PMK','PP','UU'].includes(short)){
    const m=/^(?:(?:PMK|PP|UU)\s+)?0*(\d+)(?:\s+tahun\s+|\s*\/(?:\s*PMK\.\d+\s*\/)?\s*)(\d{4})$/i.exec(value);
    if(m)return {serial:m[1],year:m[2],key:m[1]+'/'+m[2]};
  }
  if(['PER','SE','KEP'].includes(short)){
    const m=/^(?:(?:PER|SE|KEP)[\s-]*)?0*(\d+)\s*\/\s*PJ\s*\/\s*(\d{4})(?:\s*\/\s*(LAMP\d*))?$/i.exec(value);
    if(m)return {serial:m[1],year:m[2],key:m[1]+'/'+m[2]+(m[3]?'/'+m[3].toUpperCase():'')};
  }
  return {key:compact(value)};
}
export function regulationKey(type,number){
  const {short}=kind(type);
  return short+'|'+serialNumber(short,number).key;
}
export function regulationUrl(value){
  try{
    const url=new URL(value);
    if(url.protocol==='https:'&&url.hostname.endsWith('.go.id')&&!url.username&&!url.password)return url.href;
  }catch{}
  return '';
}
export const regulationColumns=['Nomor','Judul','Jenis','Tanggal peraturan','Status pada sumber','Isi pokok','Topik','Peraturan terkait','Naskah resmi'];
export const emptyFilters={keyword:'',number:'',type:'',status:'',start:'',end:'',sort:'newest'};

export function prepareRegulations(base,focus=[]) {
  const index=new Map();
  for(const record of [...base.map(cells=>({cells})),...focus]){
    const [number,title,kindName,date,status,source]=record.cells;
    const type=kind(kindName),key=regulationKey(kindName,number),old=index.get(key);
    const url=regulationUrl(source),availability=record.availability||(url?'official':'unverified');
    const keepOld=old?.url&&(!url||old.availability==='official'&&availability!=='official');
    const fallback=old||{};
    const related=new Map((fallback.related||[]).map(ref=>[ref.label+'|'+ref.url,ref]));
    for(const ref of record.related||[]){
      const link=regulationUrl(ref.url);
      if(link&&ref.label)related.set(ref.label+'|'+link,{label:ref.label,url:link});
    }
    const aliases=[number,type.short+' '+number,...(record.aliases||[]),...(fallback.aliases||[])];
    const id=serialNumber(type.short,number);
    if(id.serial)aliases.push(id.key,type.short+' '+id.key,type.short+' '+id.serial+'/'+id.year);
    index.set(key,{...type,key,number:fallback.number||number,title:keepOld?old.title:title||fallback.title||'',
      date:keepOld?old.date:date||fallback.date||'',status:keepOld?old.status:status||fallback.status||'',
      url:keepOld||old?.availability==='official'&&availability==='official'?old.url:url,
      availability:keepOld?old.availability:availability,
      sourceUrls:[...new Set([...(fallback.sourceUrls||[]),url].filter(Boolean))],
      summary:fallback.summary||record.summary||'',topics:[...new Set([...(fallback.topics||[]),...(record.topics||[])])],
      related:[...related.values()],aliases:[...new Set(aliases)]});
  }
  return [...index.values()].map(row=>{
    const status=row.status.trim();
    const category=/sudah dicabut|tidak aktif|tidak berlaku|berakhir|diganti/i.test(status)?'ended':
      /dicabut sebagian|diubah/i.test(status)?'changed':/^dicabut$/i.test(status)?'ended':/^(aktif|berlaku)$/i.test(status)?'active':'other';
    return {...row,category,numberKeys:row.aliases.map(compact),
      search:clean([...row.aliases,row.title,row.type,row.short,row.summary,row.status,row.date,...row.topics,...row.related.map(r=>r.label)].join(' '))};
  });
}
export function regulationTypes(records) {
  const groups=new Map(types.map(([short,name])=>[name,{short,name,count:0}]));
  for(const {type:name,short} of records) {
    if(!groups.has(name))groups.set(name,{short,name,count:0});
    groups.get(name).count++;
  }
  return [...groups.values()].map(({name,short,count})=>[name,(name===short?short:short+' · '+name)+' ('+count+')']);
}
export function filterRegulations(records,filters) {
  const f={...emptyFilters,...filters},terms=clean(f.keyword).split(/\s+/).filter(Boolean),number=compact(f.number);
  const rows=records.filter(row=>(!f.type||row.type===kind(f.type).type)&&(!f.status||row.category===f.status)
    &&(!f.start&&!f.end||row.date&&(!f.start||row.date>=f.start)&&(!f.end||row.date<=f.end))
    &&terms.every(t=>row.search.includes(t))&&(!number||row.numberKeys.some(k=>k.includes(number))));
  const byNumber=(a,b)=>collator.compare(a.number,b.number);
  return rows.sort((a,b)=>(f.sort==='type'?a.typeIndex-b.typeIndex||collator.compare(a.type,b.type):0)||
    Number(!a.date)-Number(!b.date)||(f.sort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date))||byNumber(a,b));
}
export const regulationCells=r=>[r.number,r.title,r.type,r.date,r.status,r.summary,r.topics.join(' · '),r.related.map(x=>x.label+' '+x.url).join('\n'),r.url];
