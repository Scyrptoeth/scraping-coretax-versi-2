import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readSubmittedPreview} from '../extension/app-spt-preview.js';
import {sptNavigation,readSptView} from '../extension/app-spt-navigation.js';
import {planSptDetails} from '../extension/app-spt-plan.js';
import {sptReadWaitMs} from '../extension/app-spt-read-wait.js';

const wp='0000000000000001';
const origin='https://coretax.intranet.pajak.go.id';
const tab={id:1,url:origin+'/returnsheets/id-ID/submitted-returnsheets/00000000-0000-4000-8000-000000000001'};
const formUrl=origin+'/form-fiktif';
const period={from:{y:2025,m:1},to:{y:2025,m:12}};
const row={NPWP:wp,ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Normal',
  DocumentReceiptNumber:'BPE-FIKTIF'};
const table={indexSource:'sptdaftar',labels:Object.keys(row),title:'SPT Dilaporkan',tableId:'t'};
const range={first:1,last:1,total:2};
const index={indexScope:'Daftar SPT lintas masa',ownerEvidence:'Panel WP pada SPT Dilaporkan',
  rows:[row],position:{range,pageNumber:1,atStart:true,atEnd:false,filtered:false},canAdvance:true};
const frame=result=>[{documentId:'doc',result}];

test('a silent next-page read reaches the outer deadline and preserves the verified prefix', {timeout:3000}, async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const attempted=Promise.withResolvers(),late=Promise.withResolvers();
  const ext={tabs:{get:async()=>tab},scripting:{executeScript:async({args:[request]})=>{
    if(request?.advance){attempted.resolve(request);return late.promise;}
    return frame(request?index:[table]);
  }}};
  const saved=[];
  const read=readSubmittedPreview(ext,tab,wp,{limit:3,checkpoint:()=>{},workTab:true,onPage:data=>saved.push(data)});
  const request=await attempted.promise;
  assert.equal(request.advanceDeadline,now+sptReadWaitMs);
  now+=sptReadWaitMs+1;
  const report=await read;
  assert.equal(report.timedOut,true);
  assert.equal(report.toLast,false);
  assert.equal(report.pages,1);
  assert.deepEqual(saved.map(page=>page.rows),[[row]]);
  late.resolve(frame({...index,rows:[{...row,DocumentReceiptNumber:'BPE-TERLAMBAT'}]}));
  assert.equal(saved.length,1);
});

test('a silent form inspection is reported as a load timeout after the form opens', {timeout:3000}, async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const attempted=Promise.withResolvers(),late=Promise.withResolvers();
  const list={wp,source:'sptdaftar',page:{Payload:{Data:[row]}}};
  const [doc]=planSptDetails({wp,period,items:[list],strictReceipts:true}).documents;
  assert.ok(doc);
  let url=tab.url;
  const ext={tabs:{get:async()=>({...tab,url})},scripting:{executeScript:async({func,args:[request]})=>{
    if(func===readSptView){attempted.resolve();return late.promise;}
    if(request?.openSpt){url=formUrl;return frame({opened:true,target:formUrl});}
    return frame(request?index:[table]);
  }}};
  const navigation=sptNavigation({ext,wp,period,doc,sameTab:true,allowLinkedReturn:true});
  const opening=navigation.open(tab.id);
  const checked=assert.rejects(opening,{code:'SPT_LOAD_TIMEOUT'});
  await attempted.promise;
  now+=sptReadWaitMs+1;
  await checked;
  late.reject(Error('Respons Chrome datang setelah tarikan berhenti.'));
});
