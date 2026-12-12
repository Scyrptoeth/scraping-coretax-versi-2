import assert from 'node:assert/strict';
import test from 'node:test';
import {kbli} from '../extension/catalog-data.js';
import {probisDocumentSource,publicGuide,validatedProbisSource} from '../extension/probis-guide.js';
import {getSpecialProbisProcedure,specialProbisCodeHint,specialProbisProfiles} from '../extension/probis-special-catalog.js';
import {validateBusiness} from '../extension/analisis/business-work.js';

test('all 167 topics provide distinct stage, hypothesis, check and document material',()=>{
  assert.equal(specialProbisProfiles.length,167);
  assert.equal(specialProbisProfiles.filter(profile=>profile.subject==='op').length,20);
  for(const field of ['id','referenceId','title'])assert.equal(new Set(specialProbisProfiles.map(profile=>profile[field])).size,167,field);
  const procedures=new Set();
  for(const {guide,id,details,codeHints} of specialProbisProfiles){
    assert.match(id,/^(op|usaha):[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(details.stages.length>=3,id);
    assert.equal(new Set(details.stages).size,details.stages.length,id);
    assert.ok(details.leads.length>=2,id);
    assert.equal(details.leads.length,details.tests.length,id);
    assert.ok(details.leads.every(lead=>lead.status==='Hipotesis'),id);
    assert.ok(details.tests.every(([name,step])=>name.trim()&&step.trim()&&step.length<=500),id);
    assert.ok(details.stages.every(stage=>typeof stage==='string'&&stage.trim()),id);
    assert.equal(new Set(codeHints).size,codeHints.length,id);
    for(const code of codeHints)assert.ok(/^\d{2,5}$/.test(code)&&Object.hasOwn(kbli['2025'],code),id+' '+code);
    assert.equal(guide.documents.length,details.tests.length*2,id);
    assert.equal(new Set(guide.documents.map(([key])=>key)).size,guide.documents.length,id);
    assert.ok(!procedures.has(guide.code),guide.code);
    procedures.add(guide.code);
    const reference=validateBusiness({reference:{code:'01111',edition:'2025',profile:id}}).reference;
    assert.equal(publicGuide(reference.code,reference.profile),guide);
    assert.equal(getSpecialProbisProcedure(guide.code),guide);
    for(const [document,label] of guide.documents){
      assert.ok(label.trim(),id);
      const source=probisDocumentSource(reference,'2025',guide,document);
      assert.equal(source.check,guide.documentChecks.get(document));
      assert.deepEqual(validatedProbisSource(source,2025),source);
    }
  }
});

test('special profile hints use the appropriate edition and KKP retains specific document provenance',()=>{
  const profile=specialProbisProfiles.find(profile=>profile.referenceId==='K-SAWIT');
  assert.ok(specialProbisCodeHint(profile,'01262','2020'));
  assert.ok(specialProbisCodeHint(profile,'01262','2025'));
  assert.ok(!specialProbisCodeHint(profile,'01111','2025'));
  const reference={code:'01262',edition:'2025',profile:profile.id};
  const first=profile.guide.documents[0][0],last=profile.guide.documents.at(-1)[0];
  const a=probisDocumentSource(reference,'2024',profile.guide,first);
  const b=probisDocumentSource(reference,'2024',profile.guide,last);
  assert.notEqual(a.check,b.check);
  assert.throws(()=>validatedProbisSource({...a,edition:'Profil Coretax'},2024));
  assert.throws(()=>validatedProbisSource({...a,document:'unlisted'},2024));
  assert.throws(()=>validatedProbisSource(a,2025));
  assert.throws(()=>validateBusiness({reference:{...reference,profile:'op:unlisted'}}));
  const prior=probisDocumentSource(reference,'2024',publicGuide(reference.code),'panen');
  assert.deepEqual(validatedProbisSource(prior,2024),prior);
});
