import {programForCode} from './testing-programs.js';
import {markEdit} from './team-work.js';

export const programTestStatuses=['Belum diuji','Menunggu bukti','Selesai','Tidak relevan'];

function validateRecord(test){
  if(!test||typeof test!=='object'||Array.isArray(test)||!programTestStatuses.includes(test.status)||
      typeof test.reason!=='string'||typeof test.proof!=='string'){
    throw Error('Periksa status, alasan, dan rujukan bukti pada daftar uji.');
  }
  const {status,reason,proof}=test;
  if(status==='Selesai'&&!proof.trim())throw Error('Isi rujukan bukti untuk menandai uji selesai.');
  if(status==='Tidak relevan'&&!reason.trim())throw Error('Isi alasan prosedur ini tidak relevan.');
  return {status,reason,proof};
}

export function readProgramTests(input){
  if(input===undefined)return {};
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Format daftar uji belum dapat dibaca.');
  return Object.fromEntries(Object.entries(input).map(([code,value])=>{
    if(!programForCode(code))throw Error('Ada prosedur dalam berkas kerja yang tidak tersedia di katalog.');
    return [code,value===null?null:validateRecord(value)];
  }));
}

export function saveProgramTest(work,code,value){
  if(!programForCode(code))throw Error('Prosedur tidak tersedia di katalog.');
  const next=value===null?null:validateRecord(value);
  const list=work.programTests??={};
  markEdit(work,'programTests',code,list[code],next);
  list[code]=next;
}

export function addProgramTest(work,code,{reason='',proof=''}={}){
  if(work.programTests?.[code])return false;
  saveProgramTest(work,code,{status:programTestStatuses[0],reason,proof});
  return true;
}
