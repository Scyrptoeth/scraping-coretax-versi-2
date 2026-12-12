import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {supplementaryPrograms,testingPrograms} from '../extension/analisis/testing-programs.js';

const phases=new Map([
  ['0','Regulasi'],['0B','Sektor'],['1','Inventaris'],['2','Rekonsiliasi'],['3','Analitis'],['4A','Pengujian PPh'],
  ['4B','Pengujian PPN'],['4C','Pengujian pemotongan'],['5A','Arus uang'],['5B','Afiliasi'],['5C','Modus'],['6','Temuan'],
  ['7','Pembahasan dan telaah'],['8','Penghitungan'],['9','Mutu dan dokumentasi']
]);
const {values}=parseArgs({options:{reference:{type:'string'},details:{type:'boolean'}}});
const fixture=values.reference||new URL('../01-VERITAX_v1.32.0/ekstensi-veritax/analisis/regulasi-data.js',import.meta.url);
const artifact=await readFile(fixture,'utf8');
const json=/^\s*PROGRAM:\s*(\[.*\]),?\s*$/m.exec(artifact)?.[1];
if(!json)throw Error('Daftar prosedur tidak ditemukan pada berkas acuan.');
const rows=JSON.parse(json);
const byCode=new Map(rows.map(row=>[row.kode,row]));
if(byCode.size!==rows.length||rows.some(row=>typeof row.kode!=='string'||!phases.has(row.tahap)))throw Error('Periksa kode dan tahap prosedur pada berkas acuan.');

const additions=new Set(supplementaryPrograms.map(program=>program.code));
const references=new Map();
for(const program of testingPrograms){
  for(const code of program.comparisonCodes){
    if(!references.has(code))references.set(code,[]);
    references.get(code).push({code:program.code,title:program.title,new:additions.has(program.code)});
  }
}
const pairs=rows.map(row=>({reference:row.kode,phase:phases.get(row.tahap),title:row.nama,programs:references.get(row.kode)||[]}));
const uncovered=pairs.filter(pair=>!pair.programs.length).map(pair=>pair.reference);
const duplicated=pairs.filter(pair=>pair.programs.length>1).map(pair=>pair.reference);
const unknown=[...references.keys()].filter(code=>!byCode.has(code));
const stages=[...phases].map(([id,phase])=>{
  const records=pairs.filter(pair=>byCode.get(pair.reference).tahap===id);
  return {tahap:phase,acuan:records.length,
    sudahAda:records.filter(pair=>pair.programs.length===1&&!pair.programs[0].new).length,
    dilengkapi:records.filter(pair=>pair.programs.length===1&&pair.programs[0].new).length};
});
const summary={reference:rows.length,base:testingPrograms.length-additions.size,added:additions.size,
  current:testingPrograms.length,coretax:testingPrograms.filter(row=>row.coretaxOnly).length,
  covered:rows.length-uncovered.length,uncovered,duplicated,unknown,stages};
if(values.details)console.log(JSON.stringify({...summary,pairs},null,2));
else{
  console.table(stages);
  console.log('Pemetaan acuan '+summary.covered+' dari '+summary.reference+'. Versi 2 '+summary.current+' prosedur, termasuk '+summary.added+' tambahan.');
  if(uncovered.length||duplicated.length||unknown.length)console.error({uncovered,duplicated,unknown});
}
if(uncovered.length||duplicated.length||unknown.length)process.exitCode=1;
