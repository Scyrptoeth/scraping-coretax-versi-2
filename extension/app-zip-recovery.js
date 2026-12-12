import {forms,sources} from './app-data.js';
import {rangeIsValid} from './app-spt-plan.js';
import {resultAssignment,validatePreviousSptPackage} from './app-spt-results.js';
import {readPackage} from './archive/package.js';

function selected(values,allowed){
  if(!Array.isArray(values)||!values.length||new Set(values).size!==values.length||values.some(value=>!allowed.includes(value)))
    throw Error('Pilihan sumber atau jenis SPT dalam ZIP tidak dapat digunakan.');
  return allowed.filter(value=>values.includes(value));
}

export async function readZipRecovery(file,expectedWp=''){
  const packageData=await readPackage(file),manifest=packageData.manifest;
  const assignment=resultAssignment(manifest),options=manifest.opsi;
  if(!assignment?.wp||/^0+$/.test(assignment.wp)||!rangeIsValid(options?.periode))
    throw Error('NPWP, masa pajak, atau penugasan dalam ZIP belum lengkap.');
  if(expectedWp&&expectedWp!==assignment.wp)
    throw Error('NPWP dalam ZIP berbeda dari NPWP di formulir.');
  const selectedSources=selected(options.sumber,Object.keys(sources));
  const types=selected(options.jenisSpt,forms.map(([code])=>code));
  if(typeof options.lewatiDuplikat!=='boolean'||('bbBatal' in options&&typeof options.bbBatal!=='boolean'))
    throw Error('Pilihan penyaringan data dalam ZIP belum lengkap.');
  const scope={...assignment,types:types.join('|')};
  const archive=await validatePreviousSptPackage(packageData,scope);
  if(!archive.entries.length)throw Error('ZIP ini belum memuat data yang dapat diperiksa.');
  archive.entries=archive.entries.map(({path,cap,pages})=>({path,cap,pages}));
  const id=crypto.randomUUID();
  const job={id,runId:id,kind:'job',plan:{wp:scope.wp,entries:[]},
    meta:{penugasan:{peran:scope.role,jenis:scope.basis,nomor:scope.letter,tanggal:scope.date},
      penarik:{nama:scope.officer,nip:scope.nip},periode:scope.period,
      opsi:{sumber:selectedSources,jenisSpt:types,periode:options.periode,lewatiDuplikat:options.lewatiDuplikat,
        ...(selectedSources.some(source=>['bb','bbtotal'].includes(source))?{bbBatal:Boolean(options.bbBatal)}:{})}},
    acquisition:{scope,selection:{overrides:{},limit:100,indexLimit:100,reread:false,manual:false},previewLimit:100,
      issues:[],complete:false,fromHome:true,zipRecovery:{archiveId:archive.id,files:archive.entries.length}}};
  return {job,archive};
}
