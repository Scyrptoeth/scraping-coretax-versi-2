import assert from 'node:assert/strict';
import test from 'node:test';
import {collectSptQueue,sptDirectory} from '../extension/app-spt-directory.js';
import {sptNavigation} from '../extension/app-spt-navigation.js';
import {planSptDetails} from '../extension/app-spt-plan.js';
import {captureProgress} from '../extension/app-task-progress.js';

test('an explicit pause does not inflate the estimated time remaining in a capture stage',t=>{
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const estimate={},progress=captureProgress({panel:{},bar:{setAttribute(){},removeAttribute(){}},label:{},estimate});
  progress.start('Membaca daftar');
  clock=2000;
  progress.update(1,4,'halaman');
  assert.match(estimate.textContent,/6 detik/);
  progress.setPaused(true);
  clock=62000;
  progress.setPaused(false);
  clock=64000;
  progress.update(2,4,'halaman');
  assert.match(estimate.textContent,/sisa tahap ini 4 detik$/);
  progress.start('Membaca formulir');
  clock=65000;
  progress.update(1,2,'versi');
  assert.match(estimate.textContent,/sisa tahap ini 1 detik$/);
});

function fixture(failOn,failureCode='IDENTITY'){
  const opened=[],finished=[],deferred=[];
  const candidates=['ready','retry','pending'].map(status=>({doc:{key:status,parts:[{status}]},navigation:{
    open:async()=>{opened.push(status);return {tabId:1};},
    collect:async(view,sink)=>{
      sink.onPage({});
      if(status===failOn)throw Object.assign(Error('Source interrupted'),{code:failureCode});
    }
  }}));
  const options={candidates,indexLimit:10,limit:10,onOpen(){},checkpoint(){},
    directory:{tabId:1,find:async group=>group[0],restore:async()=>{}},
    onDeferred(docs,error){deferred.push([docs.map(doc=>doc.key),error.code||null]);},
    createSink(candidate){
      let pages=0;
      return {onPage(){pages++;},finish(error){
        finished.push([candidate.doc.parts[0].status,pages,error?.code || null]);
        return {pages,issues:error?[error.message]:[]};
      }};
    }};
  return {options,opened,finished,deferred};
}

test('retry and incomplete versions are visited before a selected version already verified complete',async()=>{
  const {options,opened}=fixture();
  const stages=[];
  options.onSearch=()=>stages.push('find');
  options.onOpen=()=>stages.push('open');
  options.onRestore=()=>stages.push('restore');
  options.onSettled=done=>stages.push(done);
  assert.deepEqual(await collectSptQueue(options),{attempted:3,withPages:3,pages:3,problem:null});
  assert.deepEqual(opened,['retry','pending','ready']);
  assert.deepEqual(stages,['find','open','restore',1,'find','open','restore',2,'find','open','restore',3]);
});

test('opening a version without reading a page advances attempts but not versions with pages',async()=>{
  const {options}=fixture();
  options.candidates[1].navigation.open=async()=>{throw Error('Formulir belum dapat dibaca');};
  const progress=[];
  options.onSettled=(attempted,withPages)=>progress.push([attempted,withPages]);
  const result=await collectSptQueue(options);
  assert.deepEqual(progress,[[1,0],[2,1],[3,2]]);
  assert.deepEqual([result.attempted,result.withPages,result.pages],[3,2,2]);
});

test('session loss reports actual attempts separately from pending selections',async()=>{
  for(const code of ['IDENTITY','HOME_ACCOUNT','STOP']){
    const {options,opened,finished,deferred}=fixture('retry',code),result=await collectSptQueue(options);
    assert.equal(result.attempted,1);
    assert.equal(result.pages,1);
    assert.equal(result.problem.code,code);
    assert.deepEqual(opened,['retry']);
    assert.deepEqual(finished,[['retry',1,code]]);
    assert.deepEqual(deferred,[[['ready','pending'],code]]);
  }
});

test('interruption after locating a version leaves it unattempted',async()=>{
  const {options,opened,finished,deferred}=fixture();
  const failure=Object.assign(Error('Source interrupted'),{code:'HOME_ACCOUNT'});
  let moved=false;
  const find=options.directory.find;
  options.directory.find=async group=>{
    moved=true;
    return find(group);
  };
  options.checkpoint=()=>{if(moved)throw failure;};
  const result=await collectSptQueue(options);
  assert.equal(result.attempted,0);
  assert.equal(result.problem,failure);
  assert.deepEqual(opened,[]);
  assert.deepEqual(finished,[]);
  assert.deepEqual(deferred,[[['ready','retry','pending'],'HOME_ACCOUNT']]);
});

test('unlocated versions are grouped, then the remaining eligible versions are attempted',async()=>{
  const {options,opened,finished,deferred}=fixture();
  options.directory.find=async group=>{
    if(group.length===2)throw Error('Source not found');
    return group[0];
  };
  const result=await collectSptQueue(options);
  assert.equal(result.attempted,1);
  assert.deepEqual(opened,['ready']);
  assert.deepEqual(finished,[['ready',1,null]]);
  assert.deepEqual(deferred,[[['retry','pending'],null]]);
});

test('a form that failed to load leaves its checked pages and the remaining versions are attempted',async()=>{
  const {options,opened,finished}=fixture('retry','SPT_LOAD_TIMEOUT');
  const restored=[];
  options.directory.restore=async(candidate,view,checkpoint,failure)=>restored.push(failure?.code??null);
  const result=await collectSptQueue(options);
  assert.equal(result.attempted,3);
  assert.deepEqual(opened,['retry','pending','ready']);
  assert.deepEqual(restored,['SPT_LOAD_TIMEOUT',null,null]);
  assert.deepEqual(finished,[['retry',1,'SPT_LOAD_TIMEOUT'],['pending',1,null],['ready',1,null]]);
});

test('work-tab version search rechecks the same page when its cells settle before the next click',async()=>{
  const selector={index:0,indexSource:'sptdaftar',labels:['Model SPT'],tableId:'spt',title:'SPT Dilaporkan'};
  const wp='0000000000000017',url='https://coretax.intranet.pajak.go.id/returnsheets/id-ID/submitted-returnsheets/example';
  let content='Memuat',attempts=0;
  const ext={tabs:{get:async()=>({url})},scripting:{async executeScript({args:[options]}){
    let result;
    if(!options)result=[selector];
    else if(options.advance){
      attempts++;
      content='Pembetulan 1';
      result={staleBeforeAdvance:true};
    }else result={indexScope:'Daftar SPT lintas masa',rows:[{'Model SPT':content}],position:{pageNumber:1,atStart:true},
      canFirst:false,canAdvance:true};
    return [{result,documentId:'simulasi'}];
  }}};
  const directory=await sptDirectory(ext,1,wp,{workTab:true});
  const candidate={navigation:{matches:row=>row['Model SPT']==='Pembetulan 1'}};
  assert.equal(await directory.find([candidate],{checkpoint(){},limit:2}),candidate);
  assert.equal(attempts,1);
});

test('automatic searches use the next numbered page before restarting a large submitted list',async()=>{
  const url='https://coretax.intranet.pajak.go.id/returnsheets/id-ID/submitted-returnsheets/example';
  const selector={index:0,indexSource:'sptdaftar',labels:['Versi'],tableId:'spt',title:'SPT Dilaporkan'};
  const moves=[];
  let page=63,blockNext=false,blockJump=false;
  const ext={tabs:{get:async()=>({url})},scripting:{async executeScript({args:[options]}){
    if(!options)return [{result:[selector]}];
    if(options.advance){
      assert.equal(options.priorPosition.pageNumber,page);
      moves.push(options.advance);
      if(blockNext&&options.advance===true&&page===63)return [{result:{end:true}}];
      if(blockJump&&Number.isInteger(options.advance))return [{result:{end:true}}];
      page=options.advance==='first'?1:Number.isInteger(options.advance)?options.advance:page+1;
    }
    const result={indexScope:'Daftar SPT lintas masa',rows:[{Versi:String(page)}],
      position:{pageNumber:page,atStart:page===1},canFirst:page>1,canAdvance:page<81};
    return [{result,documentId:'simulasi'}];
  }}};
  const directory=await sptDirectory(ext,1,'0000000000000017',{workTab:true});
  const search=(target,limit=Infinity,savedPage)=>{
    const candidate={navigation:{savedPage,matches:row=>row.Versi===target}};
    return directory.find([candidate],{checkpoint(){},limit});
  };
  await search('64');
  assert.deepEqual(moves,[true]);
  moves.length=0;
  await search('2');
  assert.deepEqual(moves,[true,'first',true]);
  moves.length=0;page=63;
  await search('2',2);
  assert.deepEqual(moves,['first',true]);
  moves.length=0;page=63;blockNext=true;
  await search('2');
  assert.deepEqual(moves,[true,'first',true]);
  moves.length=0;page=63;blockNext=false;
  await search('68');
  assert.equal(moves.length,69);
  moves.length=0;page=63;
  await search('68',Infinity,68);
  assert.deepEqual(moves,[68]);
  moves.length=0;page=63;blockJump=true;
  await search('66',Infinity,66);
  assert.deepEqual(moves,[66,true,true,true]);
  moves.length=0;page=63;blockJump=false;
  await search('2',2,2);
  assert.deepEqual(moves,['first',true]);
  moves.length=0;page=63;
  await search('65',Infinity,68);
  assert.equal(moves[0],68);
  assert.equal(page,65);
});

test('a changing work-tab appendix accepts only the next verified position and does not click twice',async()=>{
  const wp='0000000000000017',period={from:{y:2025,m:1},to:{y:2025,m:1}};
  const meta={'jenis spt':'ICT_WITR','masa pajak':'2025-01','model spt':'normal','npwp wajib pajak':wp};
  const page={Payload:{Data:[{...meta,'Nomor Bukti Penerimaan':'BPE-SIMULASI'}]}};
  const {documents:[doc]}=planSptDetails({wp,period,items:[{wp,source:'sptdaftar',page}]});
  const view={tabId:1,meta,identityBasis:'Formulir uji',sections:[{part:'l1a',label:'L-IA',visible:true}]};
  let attempts=0,moves=0,behind=0;
  const ext={scripting:{async executeScript({args:[options]}){
    if(options.mode==='advance'){
      assert.equal(options.position[1],1);
      if(++attempts===1)return [{result:{changed:true}}];
      assert.equal(options.before,JSON.stringify([['11']]));
      moves++;
      return [{result:{advanced:true}}];
    }
    if(!options.part)return [{result:view}];
    const pageNumber=moves && ++behind>1?2:1;
    return [{result:{...view,part:'l1a',label:'L-IA',pageNumber,range:null,filtered:false,
      rows:[{DPP:pageNumber===1&&!moves?(attempts?'11':'10'):'20'}],columns:['DPP'],paging:pageNumber===1?'next':'end',atEnd:pageNumber===2}}];
  }}};
  const nav=sptNavigation({ext,wp,period,doc,allowLinkedReturn:true}),values=[],issues=[];
  await nav.collect(view,{limit:10,skipParts:new Set(['induk']),checkpoint(){},onPage:result=>values.push([result.pageNumber,result.rows[0].DPP]),
    onIssue:(section,error)=>issues.push(error.message)});
  assert.deepEqual(values,[[1,'11'],[2,'20']]);
  assert.deepEqual(issues,[]);
  assert.equal(attempts,2);
  assert.equal(moves,1);
});

test('a verified work-tab form waits for its header to redraw and still rejects a different taxpayer',async()=>{
  const wp='0000000000000017',period={from:{y:2025,m:1},to:{y:2025,m:1}};
  const meta={'jenis spt':'ICT_WITR','masa pajak':'2025-01','model spt':'normal','npwp wajib pajak':wp};
  const page={Payload:{Data:[{...meta,'Nomor Bukti Penerimaan':'BPE-SIMULASI'}]}};
  const {documents:[doc]}=planSptDetails({wp,period,items:[{wp,source:'sptdaftar',page}]});
  const view={tabId:1,meta,identityBasis:'Formulir uji',sections:[{part:'induk',label:'Induk',visible:true}]};
  let reads=0,changesTaxpayer=false;
  const ext={scripting:{async executeScript({args:[options]}){
    if(!options.part && ++reads===1)return [{result:{loading:true}}];
    const result=changesTaxpayer?{identityChanged:true}:options.part?{...view,part:'induk',label:'Induk',
      rows:[{DPP:'10'}],columns:['DPP'],paging:'none'}:view;
    return [{result}];
  }}};
  const nav=sptNavigation({ext,wp,period,doc,allowLinkedReturn:true});
  assert.deepEqual((await nav.capture(view,'induk')).rows,[{DPP:'10'}]);
  changesTaxpayer=true;
  await assert.rejects(nav.capture(view,'induk'),{code:'IDENTITY'});
});
