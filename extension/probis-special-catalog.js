import {lookupKbliCorrespondence} from './kbli-correspondence.js';
import {primaryProfiles} from './probis-special-primary.js';
import {secondaryProfiles} from './probis-special-secondary.js';
import {serviceProfiles} from './probis-special-services.js';
import {personalProfiles} from './probis-special-personal.js';

function compileProfile(subject,[referenceId,slug,title,codeHints,stages,checks]){
  const documentChecks=new Map();
  const documents=[];
  for(const [key,,step,names] of checks){
    for(const [index,name] of names.entries()){
      const id=key+'-'+(index+1);
      documents.push([id,name]);
      documentChecks.set(id,step);
    }
  }
  const id=subject+':'+slug;
  const guide={
    code:'PB-'+(subject==='op'?'OP':'KH')+'-'+slug.toUpperCase(),
    title,flow:stages.join(' '),check:checks.map(([, ,step])=>step).join('\n'),
    coretaxSources:[],documents,documentChecks
  };
  const details={
    stages,
    leads:checks.map(([,title,,names])=>({
      title,tax:'Lintas jenis',status:'Hipotesis',evidence:'Dokumen untuk ditelaah · '+names.join(' · ')
    })),
    tests:checks.map(([,title,step])=>[title,step]),
    sourceNote:'Panduan Versi 2 untuk penelusuran. Periksa kegiatan aktual dan dokumen WP sebelum menilai setiap hipotesis.'
  };
  return {id,referenceId,subject,title,codeHints,guide,details};
}

export const specialProbisProfiles=[
  ...[...primaryProfiles,...secondaryProfiles,...serviceProfiles].map(row=>compileProfile('usaha',row)),
  ...personalProfiles.map(row=>compileProfile('op',row))
];
const profilesById=new Map(specialProbisProfiles.map(profile=>[profile.id,profile]));
const guidesByCode=new Map(specialProbisProfiles.map(({guide})=>[guide.code,guide]));

export const getSpecialProbisProfile=id=>profilesById.get(id);
export const getSpecialProbisProcedure=procedure=>guidesByCode.get(procedure);

export function specialProbisCodeHint(profile,code,edition){
  if(!profile.codeHints.length)return false;
  const matches=code=>profile.codeHints.some(prefix=>code.startsWith(prefix));
  if(edition==='2025')return matches(code);
  if(edition==='2020')return lookupKbliCorrespondence('2020',code).matches.some(row=>matches(row.code));
  return false;
}
