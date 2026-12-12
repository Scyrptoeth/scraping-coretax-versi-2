import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {specialProbisProfiles} from '../extension/probis-special-catalog.js';

const [path,format]=process.argv.slice(2);
if(!path||(format&&format!=='--matrix'))throw Error('Gunakan node scripts/compare-probis-profiles.mjs BERKAS_PROBIS_DATA [--matrix]');
const data=await readFile(path);
const source=data.toString('utf8'),prefix='CAP.probisData = ',suffix='; CAP.probisCatatan = ';
const start=source.indexOf(prefix),end=source.indexOf(suffix,start+prefix.length);
if(start<0||end<0)throw Error('Deklarasi data Probis tidak ditemukan.');
const reference=JSON.parse(source.slice(start+prefix.length,end)).profil.filter(profile=>profile.jenis==='khusus');
const own=new Map(specialProbisProfiles.map(profile=>[profile.referenceId,profile]));
const referenceIds=new Set(reference.map(profile=>profile.id));
if(own.size!==specialProbisProfiles.length||referenceIds.size!==reference.length)
  throw Error('Ada identitas profil ganda.');

const size=entries=>entries?.length||0;
function modusCount(profile){
  const analysis=profile.analisa_umum||{};
  const layers=['modus_bersumber_baru','modus_khas','modus_tambahan','modus_dari_gp_induk','modus_v5','modus_t3'];
  const items=[...profile.modus,...layers.flatMap(layer=>analysis[layer]||[])];
  return new Set(items.filter(item=>item?.uraian)
    .map(item=>item.uraian.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim())).size;
}
const rows=reference.map(profile=>{
  const candidate=own.get(profile.id);
  return {
    id:profile.id,title:candidate?.title||'Belum tersedia',
    reference:{stages:size(profile.analisa_umum?.probis_mendalam?.rantai),leads:modusCount(profile),
      tests:size(profile.uji_data),documents:size(profile.dokumen)},
    candidate:{stages:size(candidate?.details.stages),leads:size(candidate?.details.leads),
      tests:size(candidate?.details.tests),documents:size(candidate?.guide.documents)}
  };
});
const columns=[['stages','Tahap proses'],['leads','Modus'],['tests','Uji data'],['documents','Saran dokumen']];
const summary=Object.fromEntries(columns.map(([key])=>[key,Object.fromEntries(['reference','candidate'].map(side=>[side,{
  profiles:rows.filter(row=>row[side][key]>0).length,
  items:rows.reduce((total,row)=>total+row[side][key],0)
}]))]));
const missing=[...referenceIds].filter(id=>!own.has(id));
const extra=[...own.keys()].filter(id=>!referenceIds.has(id));
const sha256=createHash('sha256').update(data).digest('hex');

if(format==='--matrix'){
  console.log('# Perbandingan profil khusus Probis\n');
  console.log('Setiap sel menunjukkan jumlah butir VERITAX / Versi 2. Modus VERITAX dihitung setelah penggabungan lapisan dan penghapusan duplikat uraian. Pustaka lintas sektor tidak masuk hitungan.');
  console.log('\n## Cakupan\n');
  console.log('| Materi | Profil VERITAX berisi | Profil Versi 2 berisi | Jumlah VERITAX | Jumlah Versi 2 |');
  console.log('|---|---:|---:|---:|---:|');
  for(const [key,title] of columns){
    const {reference:ref,candidate}=summary[key];
    console.log('| '+[title,ref.profiles,candidate.profiles,ref.items,candidate.items].join(' | ')+' |');
  }
  console.log('\n## Per profil\n');
  console.log('| ID acuan | Topik Versi 2 | '+columns.map(([,label])=>label).join(' | ')+' |');
  console.log('|---|---|---:|---:|---:|---:|');
  for(const row of rows)console.log('| '+[row.id,row.title.replaceAll('|','\\|'),
    ...columns.map(([key])=>row.reference[key]+' / '+row.candidate[key])].join(' | ')+' |');
  console.log('\nSidik SHA-256 berkas acuan `'+sha256+'`.');
}else{
  console.log(JSON.stringify({profiles:reference.length,matched:reference.length-missing.length,missing,extra,summary,sha256},null,2));
}
if(missing.length||extra.length)process.exitCode=1;
