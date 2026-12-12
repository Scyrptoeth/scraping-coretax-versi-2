import {rowsInColumnOrder,visibleTables} from './app-data.js';
import {sptReadWaitMs,waitForSptRead} from './app-spt-read-wait.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const scopeError=()=>Object.assign(Error('Daftar SPT awal atau WP pada daftar sudah berubah. Periksa kembali tab sumber.'),{code:'SCOPE'});
const loadTimeout=()=>Object.assign(Error('Coretax belum selesai memuat daftar SPT dalam 2 menit. Coba lagi saat sesi Coretax masih aktif.'),{timedOut:true});

// Keep only an index that was verified through the same table adapter used by manual capture.
export async function sptDirectory(ext,tabId,wp,{
  previewIndex=true,expectedUrl,workTab=false,indexLinks=false,checkpoint=()=>{},onLoading=()=>{},reopenWorkTab
}={}) {
  const url=(await ext.tabs.get(tabId)).url;
  if(expectedUrl && url!==expectedUrl)throw scopeError();
  const run=async options=>(await ext.scripting.executeScript({target:{tabId},func:visibleTables,args:[options],injectImmediately:true}))[0];
  const execute=async options=>(await run(options))?.result;
  async function readOnce(){
    if((await ext.tabs.get(tabId)).url!==url)throw scopeError();
    const tables=await execute(null);
    if(!Array.isArray(tables))throw scopeError();
    const indexes=tables.filter(t=>t.indexSource==='sptdaftar');
    if(indexes.length!==1)throw scopeError();
    const options={...indexes[0],url,previewIndex,indexLinks,scope:{wp,source:'sptdaftar',manual:true}};
    const frame=await run(options),data=frame?.result;
    if(data?.loading)return {loading:data.skip};
    if(!data?.indexScope){if(previewIndex && data?.skip)throw Error(data.skip);throw scopeError();}
    return {options,data,documentId:frame.documentId};
  }
  async function read(){
    const deadline=Date.now()+sptReadWaitMs;
    const inspect=()=>waitForSptRead(readOnce(),{deadline,checkpoint,timeout:loadTimeout,onLoading:workTab?onLoading:undefined});
    let index=await inspect();
    if(!index.loading)return index;
    if(!workTab)throw Error(index.loading);
    do {
      onLoading(deadline-Date.now());
      await wait(250);await checkpoint();
      if(Date.now()>=deadline)break;
      index=await inspect();
      if(!index.loading)return index;
    } while(Date.now()<deadline);
    throw loadTimeout();
  }
  await read();
  let advanced=false;
  async function waitForIndex(checkpoint,previousDocument){
    const deadline=Date.now()+(workTab?sptReadWaitMs:3000);
    const initialChecks=workTab?[50,100]:[];
    let loading=false;
    for(let check=0;Date.now()<deadline;check++){
      await wait(initialChecks[check]??150);await checkpoint();
      if(Date.now()>=deadline)break;
      // The old document may still be visible while the tab returns to the list.
      const index=await waitForSptRead(readOnce().catch(()=>null),{deadline,checkpoint,
        timeout:workTab?loadTimeout:scopeError,onLoading:workTab?onLoading:undefined});
      if(index?.loading)loading=true;
      else if(index && (!previousDocument || index.documentId!==previousDocument))return index;
      if(workTab&&loading&&Date.now()<deadline)onLoading(deadline-Date.now());
    }
    if(workTab&&loading)throw loadTimeout();
    throw scopeError();
  }
  async function find(candidates,{checkpoint,limit}){
    let index=await read(),seen=new Set();
    const findMatch=()=>candidates.find(c=>index.data.rows.some(c.navigation.matches));
    const seekTurn=async direction=>{
      for(let attempt=0;attempt<3;attempt++){
        await checkpoint();
        const moved=await turn(index,direction,workTab);
        if(!moved)return null;
        index=moved;
        if(!index.recheck)return null;
        const matched=findMatch();
        if(matched)return matched;
        await wait(160);
      }
      throw Error('Isi halaman daftar belum stabil sebelum berpindah.');
    };
    let selected=findMatch();
    if(selected)return selected;
    selected=candidates.find(c=>c.navigation.savedTarget);
    if(selected)return selected;
    const current=index.data.position;
    if(workTab&&limit===Infinity&&current?.pageNumber&&!current.filtered&&!current.conflict){
      const nearest=candidates.map(candidate=>candidate.navigation.savedPage).filter(page=>page&&page!==current.pageNumber)
        .sort((a,b)=>Math.abs(a-current.pageNumber)-Math.abs(b-current.pageNumber))[0];
      if(nearest){
        try{
          selected=await seekTurn(nearest)||findMatch();
          if(selected)return selected;
          // If the numbered button is outside the pager, use the verified forward path.
          while(index.data.canAdvance && index.data.position.pageNumber && index.data.position.pageNumber<nearest){
            selected=await seekTurn(true)||findMatch();
            if(selected)return selected;
          }
        }catch(error){
          if(error.code)throw error;
          index=await read();
        }
      }
    }
    const position=index.data.position;
    const knownLaterPage=!position?.filtered&&!position?.conflict&&
      (position?.range?.first>1||position?.pageNumber>1);
    if(workTab&&limit===Infinity&&knownLaterPage&&index.data.canFirst&&index.data.canAdvance){
      // The work tab can return to a numbered page after opening a form.
      // A one-page probe avoids walking the whole prefix for an adjacent version.
      try{
        selected=await seekTurn(true)||findMatch();
        if(selected)return selected;
      }catch(error){
        if(error.code)throw error;
        index=await read();
      }
    }
    if(index.data.canFirst){
      selected=await seekTurn('first');
      if(selected)return selected;
      advanced=false;
    }else if(advanced || workTab && !index.data.position?.atStart){
      await checkpoint();
      if(!(await execute({...index.options,restartIndex:true}))?.returning)throw scopeError();
      advanced=false;index=await waitForIndex(checkpoint,index.documentId);
    }
    for(let page=1;;page++){
      await checkpoint();
      selected=findMatch();if(selected)return selected;
      const position=index.data.position;
      const fingerprint=position?.range || position?.pageNumber
        ? JSON.stringify([position.range,position.pageNumber])
        : JSON.stringify(index.data.rows.map(r=>JSON.stringify(r)).sort());
      if(seen.has(fingerprint))throw Error('Halaman daftar berulang sebelum versi ditemukan.');
      seen.add(fingerprint);
      if(!index.data.canAdvance)throw Error('Versi belum ditemukan pada halaman daftar yang dapat dijangkau.');
      if(page>=limit)throw Error('Batas pencarian halaman daftar tercapai.');
      selected=await seekTurn(true);
      if(selected)return selected;
      advanced=true;
    }
  }
  async function restore(candidate,view,checkpoint,failure){
    await checkpoint();
    if(view){
      const recoverUnmatched=['SPT_LOAD_TIMEOUT','SPT_UNVERIFIED'].includes(failure?.code);
      await candidate.navigation.returnToIndex(view,url,tabId,checkpoint,recoverUnmatched);
      if(view.tabId===tabId)advanced=false;
      return waitForIndex(checkpoint);
    }
    const recovered=await candidate.navigation.recoverIndex?.(tabId,url,{allowFreshIndex:Boolean(reopenWorkTab),checkpoint});
    if(recovered===true){
      advanced=false;return waitForIndex(checkpoint);
    }
    if(recovered&&reopenWorkTab){
      const fresh=await reopenWorkTab(recovered,checkpoint);
      if(fresh.url!==url)throw scopeError();
      tabId=fresh.id;advanced=false;
    }
    // User-owned or unrecognised pages need fresh index evidence.
    return read();
  }
  function sameIndex(before,after){
    return after.documentId===before.documentId && JSON.stringify(after.options.labels)===JSON.stringify(before.options.labels) &&
      after.options.tableId===before.options.tableId && after.options.title===before.options.title;
  }
  async function turn(index,advance,allowRefresh=false){
    const expected=JSON.stringify(rowsInColumnOrder(index.data.rows,index.options.labels));
    const deadline=Date.now()+sptReadWaitMs;
    const pending=execute({...index.options,advance,expected,priorPosition:index.data.position,workTab,advanceDeadline:deadline});
    const next=await waitForSptRead(pending,{deadline,checkpoint,timeout:loadTimeout,onLoading:workTab?onLoading:undefined});
    if(next?.loading && workTab)throw loadTimeout();
    if(next?.end && Number.isSafeInteger(advance))return null;
    if(next?.staleBeforeAdvance){
      if(!allowRefresh)throw Error('Isi tabel berubah sejak pengambilan. Pilih ulang tabel.');
      const fresh=await read();
      if(!sameIndex(index,fresh)||JSON.stringify(index.data.position)!==JSON.stringify(fresh.data.position))throw scopeError();
      return {...fresh,recheck:true};
    }
    if(!next?.indexScope)throw Error('Halaman daftar belum berubah atau sumber tidak lagi cocok.');
    const fresh=await read();
    if(!sameIndex(index,fresh) ||
        JSON.stringify(next.position)!==JSON.stringify(fresh.data.position) ||
        JSON.stringify(rowsInColumnOrder(next.rows,index.options.labels))!==JSON.stringify(rowsInColumnOrder(fresh.data.rows,fresh.options.labels)))throw scopeError();
    return fresh;
  }
  return {get tabId(){return tabId;},find,restore,read,turn};
}

export async function collectSptQueue({directory,candidates,limit,indexLimit,checkpoint,createSink,onOpen,
  stopCheckpoint,onComplete,onSearch=()=>{},onRestore=()=>{},onSettled=()=>{},onDeferred=()=>{}}){
  const remaining=new Set(candidates);
  const result={attempted:0,withPages:0,pages:0,problem:null};
  const fatal=error=>['IDENTITY','STOP','SCOPE','HOME_ACCOUNT'].includes(error?.code);
  try{
    for(const missing of [true,false]){
      const group=candidates.filter(c=>c.doc.parts.some(p=>p.status!=='ready')===missing);
      while(group.length){
        await checkpoint();
        let candidate;
        try{onSearch();candidate=await directory.find(group,{checkpoint,limit:indexLimit});}
        catch(error){
          if(fatal(error))throw error;
          result.problem=error;
          onDeferred(group.map(candidate=>candidate.doc),error);
          for(const c of group)remaining.delete(c);
          break;
        }
        await checkpoint();
        group.splice(group.indexOf(candidate),1);remaining.delete(candidate);
        const {navigation}=candidate,sink=createSink(candidate);
        let view,failure;
        result.attempted++;
        try{
          onOpen(candidate);
          view=await navigation.open(directory.tabId,checkpoint);
          await navigation.collect(view,{limit,checkpoint,...sink});
        }catch(error){failure=error;}
        const interrupted=failure?.code==='STOP'&&stopCheckpoint;
        if(!fatal(failure)||interrupted){
          try{onRestore(candidate);await directory.restore(candidate,view,interrupted||checkpoint,failure);}
          catch(error){
            if(interrupted) sink.onIssue({label:'Kembali ke daftar setelah dihentikan'},error);
            else{
              if(failure)sink.onIssue({label:'Pembukaan SPT'},failure);
              failure=Object.assign(error,{code:error.code || 'SCOPE'});
            }
          }
        }
        const saved=sink.finish(failure);
        if(!failure&&saved.completion)await onComplete?.(candidate.doc,saved.completion);
        if(saved.pages){result.withPages++;result.pages+=saved.pages;}
        if(saved.reused)result.reused=(result.reused||0)+saved.reused;
        if(saved.issues.length)result.problem=new Error(saved.issues.at(-1));
        onSettled(result.attempted,result.withPages);
        if(fatal(failure))throw failure;
      }
    }
  }catch(error){
    result.problem=error;
    if(remaining.size)onDeferred([...remaining].map(candidate=>candidate.doc),error);
  }
  return result;
}
