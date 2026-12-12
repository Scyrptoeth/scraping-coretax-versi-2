import assert from 'node:assert/strict';
import test from 'node:test';
import {specialProbisProfiles} from '../extension/probis-special-catalog.js';
import {findTestingPrograms,packageChecks,supplementaryPrograms,testingPrograms} from '../extension/analisis/testing-programs.js';

test('testing program compiles each special Probis procedure with its exact evidence and a unique identifier',()=>{
  assert.equal(new Set(testingPrograms.map(p=>p.code)).size,testingPrograms.length);
  assert.equal(new Set(testingPrograms.map(p=>p.stage)).size,15);
  assert.ok(testingPrograms.every(p=>p.title&&p.check&&p.data&&p.route.length));
  const special=findTestingPrograms({stage:'Modus'}).filter(p=>p.profile);
  assert.equal(special.length,specialProbisProfiles.reduce((sum,p)=>sum+p.details.tests.length,0));
  const profile=specialProbisProfiles.find(p=>p.referenceId==='K-SAWIT');
  const [{data}]=findTestingPrograms({query:'sawit mutu bahan',stage:'Modus'});
  const [first]=profile.details.leads;
  assert.equal('Dokumen untuk ditelaah · '+data,first.evidence);
});

test('testing program combines topic, stage and Coretax filters without losing original package checks',()=>{
  const filtered=findTestingPrograms({query:'faktur pembetulan',stage:'Rekonsiliasi',coretaxOnly:true});
  assert.ok(filtered.some(p=>p.code==='PPN-FAKTUR'));
  assert.deepEqual(findTestingPrograms({query:'PPN-FAKTUR'}).map(p=>p.code),['PPN-FAKTUR']);
  assert.ok(findTestingPrograms({stage:'Modus',coretaxOnly:true}).every(p=>!p.profile));
  assert.equal(findTestingPrograms({query:'persediaan',stage:'no-stage'}).length,0);
  const coretax=findTestingPrograms({coretaxOnly:true});
  assert.ok(coretax.length>packageChecks.length);
  assert.ok(packageChecks.every(check=>coretax.some(p=>p.code===check.code&&p.check===check.check)));
  const reference=findTestingPrograms({query:'PMK 81',stage:'Regulasi'})[0].reference;
  assert.equal(reference.key,'PMK|81/2024');
  assert.match(new URL(reference.url).hostname,/\.go\.id$/);
});

test('the expanded checklist preserves the original 420 procedures and maps each reference exactly once',()=>{
  const references=testingPrograms.flatMap(program=>program.comparisonCodes);
  const legacyPrograms=testingPrograms.filter(program=>!['BT-01','BT-02'].includes(program.code));
  assert.equal(legacyPrograms.length-supplementaryPrograms.length,420);
  assert.equal(references.length,506);
  assert.equal(new Set(references).size,references.length);
  assert.ok(supplementaryPrograms.every(program=>program.comparisonCodes.length>0));
  const external=findTestingPrograms({query:'INV-PINDAI',stage:'Inventaris'});
  assert.equal(external[0].comparisonCodes[0],'INV3');
  assert.match(external[0].data,/Dokumen pindai/);
  assert.equal(findTestingPrograms({query:'INV-PINDAI',coretaxOnly:true}).length,0);
});

test('BT-01 and BT-02 each have a KKP destination and can be planned from Coretax data',()=>{
  for(const [code,section] of [['BT-01','bt01'],['BT-02','bt02']]){
    const [program]=findTestingPrograms({query:code,stage:'Rekonsiliasi',coretaxOnly:true});
    assert.equal(program.code,code);
    assert.deepEqual(program.route,['kerja',section]);
  }
});
