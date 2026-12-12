import assert from 'node:assert/strict';
import {launchHomeFixture,wp} from './scraper-home-fixture.mjs';

const fixture=await launchHomeFixture();
try{
  const {ctx}=fixture;
  const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page=await ctx.newPage();
  await page.goto(new URL('/app.html',worker.url()).href);
  const summary=await page.evaluate(async wp=>{
    const vault=await import('./app-vault.js');
    const entry=index=>({id:crypto.randomUUID(),wp,source:'sptisi',proof:{ordinal:index},
      page:{Payload:{Data:Array.from({length:10},(_,row)=>({Nomor:`simulasi-${index}-${row}`,
        Uraian:'Baris data sintetis untuk uji penyimpanan halaman',Nilai:1000000+row}))}}});
    const job=(id,entries)=>({id,runId:id,kind:'job',plan:{wp,entries},acquisition:{complete:false}});
    const assert=(value,message)=>{if(!value)throw Error(message);};
    const find=async id=>(await vault.items()).find(value=>value.id===id);
    const open=()=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('scv2-capture-vault');
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    async function rawItems(transform){
      const db=await open();
      try{return await new Promise((resolve,reject)=>{
        const tx=db.transaction('items',transform?'readwrite':'readonly'),store=tx.objectStore('items');
        const query=store.getAll();
        query.onsuccess=()=>{
          if(transform) for(const row of query.result) if(transform(row))store.put(row);
        };
        tx.oncomplete=()=>resolve(query.result);tx.onabort=()=>reject(tx.error);
      });}finally{db.close();}
    }
    const put=IDBObjectStore.prototype.put;
    async function measure(callback){
      let bytes=0,top=0,pages=0;
      IDBObjectStore.prototype.put=function(value,...rest){
        if(this.name==='items'){
          bytes+=new TextEncoder().encode(JSON.stringify(value)).length;
          if(Array.isArray(value.id))pages++;else top++;
        }
        return put.call(this,value,...rest);
      };
      try{await callback();return {bytes,top,pages};} finally{IDBObjectStore.prototype.put=put;}
    }
    const count=4756,legacy=job('legacy',Array.from({length:count},(_,i)=>entry(i)));
    await vault.save([{id:legacy.id,value:legacy}],'Mulai tarik');
    const removed=legacy.plan.entries[1];
    legacy.plan.entries.push(entry(count));
    const oldWrite=await measure(()=>vault.save([{id:legacy.id,value:legacy}],null));
    const restored=await find(legacy.id);
    assert(restored.plan.entries.length===count+1,'Legacy checkpoint was not restored');
    const migrate=vault.jobCheckpoint(restored,{saved:true});
    await migrate.persist();
    const reopened=await find(legacy.id), resumed=vault.jobCheckpoint(reopened,{saved:true});
    const prev=reopened.plan.entries.at(-1);
    prev.proof.akhirTampilan=true;resumed.touch(prev);
    const newEntry=entry(count+1);
    reopened.plan.entries.push(newEntry);
    reopened.plan.entries.splice(1,1);
    const newWrite=await measure(()=>resumed.persist());
    assert(newWrite.top===1&&newWrite.pages===2&&newWrite.bytes*10<oldWrite.bytes,'Checkpoint still rewrites old pages');
    const after=await find(legacy.id);
    assert(after.plan.entries.length===count+1&&after.plan.entries.at(-1).id===newEntry.id&&
      after.plan.entries.at(-2).proof.akhirTampilan===true,'Saved order or final page proof was lost');
    assert(!(await rawItems()).some(({id})=>id[1]===removed.id),'Replaced page remained in storage');
    const uncommitted=entry(count+2);
    reopened.plan.entries.push(uncommitted);
    IDBObjectStore.prototype.put=function(value,...rest){
      if(this.name==='items'&&value.id===legacy.id)throw Error('synthetic transaction failure');
      return put.call(this,value,...rest);
    };
    let rejected=false;
    try{await resumed.persist();}catch(error){rejected=error.message==='synthetic transaction failure';}
    finally{IDBObjectStore.prototype.put=put;}
    assert(rejected,'Storage failure did not reach the caller');
    assert((await find(legacy.id)).plan.entries.length===count+1 &&
      !(await rawItems()).some(({id})=>id[1]===uncommitted.id),'Transaction committed an unreferenced page');
    await resumed.persist();
    assert((await find(legacy.id)).plan.entries.at(-1).id===uncommitted.id,'Retry lost the pending page');
    const oldWhen=Date.now()-91*86400000;
    await rawItems(row=>{if(Array.isArray(row.id)&&row.id[0]===legacy.id){row.when=oldWhen;return true;}});
    await vault.prune();
    assert((await find(legacy.id)).plan.entries.length===count+2,'Retention expired pages of an active job');
    await rawItems(row=>{if(row.id===legacy.id){row.when=oldWhen;return true;}});
    await vault.prune();
    assert(!(await rawItems()).some(({id})=>id===legacy.id||Array.isArray(id)&&id[0]===legacy.id),'Retention left expired job pages');

    const small=job('encrypted',[entry(1)]), writer=vault.jobCheckpoint(small);
    await writer.persist();
    await vault.enableEncryption('kata-sandi-fiktif');
    small.plan.entries.push(entry(2));
    await writer.persist();
    assert((await rawItems()).every(row=>row.content.data instanceof ArrayBuffer && !('plain' in row.content)),
      'Page data was not encrypted before or after enabling encryption');
    vault.lock();
    let locked=false;
    try{await vault.items();}catch{locked=true;}
    assert(locked,'Locked job is readable');
    await vault.unlock('kata-sandi-fiktif');
    assert((await find(small.id)).plan.entries.length===2,'Encrypted pages did not survive unlock');
    await vault.save([{id:small.id,remove:true},{id:'result',value:{kind:'result'}}],'Tarikan WP');
    assert((await rawItems()).map(row=>row.id).join(',')==='result','Finalization did not remove checkpoint pages');
    const audit=await vault.auditRows();
    assert(audit.every(row=>row.intact)&&audit.filter(row=>row.event==='Mulai tarik').length===2,'Audit changes were duplicated or corrupted');
    return {count,oldWrite,newWrite};
  },wp);
  assert.equal(summary.count,4756);
  console.log(JSON.stringify(summary));
} finally {await fixture.close();}
