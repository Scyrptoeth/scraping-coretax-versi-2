import {regulationCatalog} from '../regulation-corpus.js';
import {prepareRegulations,regulationKey,regulationTypes,regulationUrl} from '../regulation-filters.js';
import {isoCalendarDay} from './model.js';
import {box,button,card,dataTable,download,el,field} from './ui.js';

const storageKey='scv2-regulation-catalog-v1';
const format='CORETAX-KATALOG-PERATURAN';
const knownTypes=new Set(regulationTypes([]).map(([type])=>regulationKey(type,'0')));
const baseByKey=new Map(regulationCatalog.map(record=>[record.key,record]));

function checkedText(value,label,limit,required=false){
  const text=typeof value==='string'?value.trim():'';
  if((value!=null&&typeof value!=='string')||text.length>limit||required&&!text)throw Error('Periksa isian '+label+'.');
  return text;
}
function checkedDate(value,label,required=false){
  const date=checkedText(value,label,10,required);
  if(date&&isoCalendarDay(date)!==date)throw Error('Periksa tanggal '+label+'.');
  return date;
}

export function readRegulationCatalogUpdate(raw){
  if(raw?.format!==format||raw.versi!==1)throw Error('Pilih berkas pembaruan katalog peraturan versi 1.');
  const sumber=checkedText(raw.sumber,'sumber pembaruan',180,true);
  const tanggal=checkedDate(raw.tanggal,'pembaruan',true);
  if(!Array.isArray(raw.peraturan)||!raw.peraturan.length||raw.peraturan.length>500)throw Error('Isi daftar pembaruan dengan 1 sampai 500 peraturan.');
  const seen=new Set();
  const peraturan=raw.peraturan.map((row,index)=>{
    if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Periksa isian entri '+(index+1)+'.');
    const jenis=checkedText(row.jenis,'jenis peraturan',80,true),nomor=checkedText(row.nomor,'nomor peraturan',120,true);
    const key=regulationKey(jenis,nomor);
    if(!knownTypes.has(regulationKey(jenis,'0'))||!/\d/.test(nomor))throw Error('Periksa jenis dan nomor pada entri '+(index+1)+'.');
    if(seen.has(key))throw Error('Nomor dan jenis peraturan tercantum lebih dari sekali dalam berkas.');
    seen.add(key);
    const naskah=regulationUrl(checkedText(row.naskah,'tautan naskah',500,true));
    if(!naskah)throw Error('Gunakan tautan HTTPS situs pemerintah Indonesia untuk naskah peraturan.');
    const ditetapkan=checkedDate(row.ditetapkan,'penetapan');
    const berlakuMulai=checkedDate(row.berlakuMulai,'mulai berlaku'),berlakuSampai=checkedDate(row.berlakuSampai,'akhir berlaku');
    if(berlakuMulai&&berlakuSampai&&berlakuMulai>berlakuSampai)throw Error('Tanggal akhir berlaku mendahului tanggal mulai.');
    const suppliedTopics=row.topik??[];
    if(!Array.isArray(suppliedTopics)||suppliedTopics.length>20)throw Error('Periksa daftar topik pada entri '+(index+1)+'.');
    const topik=[...new Set(suppliedTopics.map(value=>checkedText(value,'topik',90,true)))];
    return {jenis,nomor,judul:checkedText(row.judul,'judul peraturan',600,true),ditetapkan,berlakuMulai,berlakuSampai,naskah,topik,
      status:checkedText(row.status,'status peraturan',120),ringkasan:checkedText(row.ringkasan,'ringkasan peraturan',2400)};
  });
  return {format,versi:1,sumber,tanggal,peraturan};
}

export function savedRegulationCatalogUpdate(storage=globalThis.localStorage){
  const value=storage?.getItem(storageKey);
  return value?readRegulationCatalogUpdate(JSON.parse(value)):null;
}
export function saveRegulationCatalogUpdate(raw,storage=globalThis.localStorage){
  storage.setItem(storageKey,JSON.stringify(readRegulationCatalogUpdate(raw)));
}
export function clearRegulationCatalogUpdate(storage=globalThis.localStorage){
  storage.removeItem(storageKey);
}

export function regulationsWithCatalogUpdate(update){
  if(!update)return regulationCatalog;
  const merged=new Map(baseByKey);
  for(const row of update.peraturan){
    const key=regulationKey(row.jenis,row.nomor),base=baseByKey.get(key);
    const [item]=prepareRegulations([],[{
      cells:[base?.number||row.nomor,row.judul,row.jenis,row.ditetapkan||base?.date||'',row.status||base?.status||'',row.naskah],
      aliases:[row.nomor,...(base?.aliases??[])],topics:[...(base?.topics??[]),...row.topik],related:base?.related,
      summary:row.ringkasan||base?.summary,availability:'local'
    }]);
    merged.set(key,{...item,sourceUrls:[...new Set([...item.sourceUrls,...(base?.sourceUrls??[])])],
      localUpdate:{source:update.sumber,date:update.tanggal,start:row.berlakuMulai,end:row.berlakuSampai},
      base});
  }
  return [...merged.values()];
}
export function availableRegulationCatalog(){
  try{return regulationsWithCatalogUpdate(savedRegulationCatalogUpdate());}
  catch{return regulationCatalog;}
}

export function renderRegulationCatalogUpdate(root,repaint){
  const panel=card('Pembaruan katalog peraturan'),results=box('stack'),input=el('input');
  input.type='file';input.accept='.json,application/json';
  const feedback=el('p',null,'hint');
  feedback.setAttribute('role','status');
  let saved;
  let unreadable=false;
  try{saved=savedRegulationCatalogUpdate();}
  catch{unreadable=true;}
  const state=saved?updateLabel(saved):unreadable?'Pembaruan tersimpan belum dapat dibaca. Katalog bawaan sedang digunakan.':'Katalog bawaan sedang digunakan.';
  const actions=box('toolbar',button('Unduh templat katalog',()=>{
    const template={format,versi:1,tanggal:new Date().toISOString().slice(0,10),sumber:'',peraturan:[
      {jenis:'PMK',nomor:'',judul:'',ditetapkan:'',status:'',ringkasan:'',topik:[],naskah:'',berlakuMulai:'',berlakuSampai:''}
    ]};
    download(new Blob([JSON.stringify(template,null,2)],{type:'application/json'}),'Templat-katalog-peraturan.json');
  }));
  if(saved||unreadable)actions.append(button('Kembali ke katalog bawaan',()=>{
    try{clearRegulationCatalogUpdate();repaint();}
    catch{feedback.textContent='Pembaruan belum dapat dilepas dari penyimpanan.';
    }
  }));
  let revision=0;
  input.onchange=async()=>{
    const selected=input.files[0];
    if(!selected)return;
    const current=++revision;
    input.value='';results.replaceChildren();feedback.textContent='Memeriksa berkas pembaruan…';
    try{
      if(selected.size>2_000_000)throw Error('Ukuran berkas pembaruan melebihi 2 MB.');
      let raw;
      try{raw=JSON.parse(await selected.text());}
      catch{throw Error('Berkas belum dapat dibaca. Gunakan templat katalog yang tersedia.');}
      if(current!==revision)return;
      const update=readRegulationCatalogUpdate(raw);
      const rows=update.peraturan.map(row=>({
        Nomor:row.nomor,Judul:row.judul,Perubahan:baseByKey.has(regulationKey(row.jenis,row.nomor))?'Perbarui entri':'Tambah entri',
        'Ditetapkan':row.ditetapkan||null,'Status pada berkas':row.status||null,'Tautan pada berkas':row.naskah
      }));
      feedback.textContent=updateLabel(update);
      results.append(el('h3','Pratinjau pembaruan katalog'),dataTable(rows,{name:'Pratinjau pembaruan katalog',incremental:true}),
        button('Terapkan pembaruan katalog',()=>{
          try{saveRegulationCatalogUpdate(update);repaint();}
          catch{feedback.textContent='Pembaruan belum dapat disimpan. Periksa ruang penyimpanan peramban.';}
        }));
    }catch(error){if(current===revision)feedback.textContent=error.message;}
  };
  panel.append(el('p',state),el('p','Tambahkan atau perbarui rujukan dari berkas lokal. Setiap entri harus menyertakan tautan naskah pada situs pemerintah. Pembaruan yang diterapkan menggantikan berkas pembaruan sebelumnya.'),
    field('Buka berkas pembaruan katalog',input),actions,feedback,results);
  root.append(panel);
}

function updateLabel(update){
  const date=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(update.tanggal+'T00:00:00Z'));
  return 'Pembaruan katalog lokal · '+update.sumber+' · '+date+' · '+update.peraturan.length+' entri';
}
