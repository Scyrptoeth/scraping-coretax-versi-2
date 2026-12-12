import {normalizeId,visibleTables} from './app-data.js';
import {homeWithholdingGroup,planHomeCapture,verifyHomeRowOwners} from './app-home-plan.js';
import {homeGroupUpdate,readSourcePages} from './app-home-sources.js';
import {reloadCoretaxDocument} from './app-home-navigation.js';
import {appendPackageEntry} from './app-package-entries.js';
import {finishHomeTable,homeDigest} from './app-home-coverage.js';

const origin='https://coretax.intranet.pajak.go.id';
const reportPath='/report-native/id-ID/withholding-slips/withholding-report-008';
export const withholdingReportUrl=origin+reportPath;
const heading='Daftar Bukti Pemotongan atau Pemungutan yang Diterima Wajib Pajak';
const kinds={
  BPPU:'BPPU',BPSP:'Penyetoran Sendiri',BP21:'BP 21 – Bukti Pemotongan Selain Pegawai Tetap',
  BP26:'BP 26 – Bukti Pemotongan Wajib Pajak Luar Negeri',BPA1:'BP A1 – Bukti Pemotongan A1 Masa Pajak Terakhir',
  BPA2:'BP A2 – Bukti Pemotongan A1 Masa Pajak Terakhir',BPCY:'Pemotongan Secara Digunggung',NPMP:'Bukti Pemotongan Bulanan Pegawai Tetap'
};

async function storedReportComplete(items,owner){
  if(items.length!==1||!items[0].page||!items[0].proof?.dariBeranda?.buktiTabel)return false;
  const entry=appendPackageEntry(new Map(),items[0],owner);
  await finishHomeTable(entry);
  return entry.cap.lengkap===true;
}

export function reportMenu({heading,path,expand}) {
  if(location.origin!=='https://coretax.intranet.pajak.go.id'||!/^\/home\/id-ID\/?$/.test(location.pathname))return null;
  const visible=el=>el.getClientRects().length && el.checkVisibility({visibilityProperty:true,opacityProperty:true});
  const buttons=[...document.querySelectorAll('button')].filter(b=>visible(b) && b.innerText.trim()==='Laporan' && !b.disabled);
  const menuState=Symbol.for('coretax-v2.withholding-report-menu');
  const opened=buttons.length===1&&document[menuState]===buttons[0];
  const links=[...document.querySelectorAll('a[href]')].filter(a=>
    (visible(a)||opened&&a.getClientRects().length&&a.checkVisibility({visibilityProperty:true})) && a.innerText.trim()===heading &&
    a.origin===location.origin && a.pathname===path && !a.search && !a.hash && !a.username && !a.password);
  if(links.length===1)return {url:links[0].href};
  if(expand && buttons.length===1){
    if(!opened&&buttons[0].getAttribute('aria-expanded')!=='true'){
      document[menuState]=buttons[0];
      buttons[0].click();
    }
    return {opened:true};
  }
  return null;
}

// Serialized into the report page by Chrome. Snapshot the current result
// before search so a pre-existing row cannot prove a completed search.
export function withholdingReportScreen({step,url,wp,year,kind,label,heading}) {
  if(location.origin!=='https://coretax.intranet.pajak.go.id'||location.href!==url)return null;
  const visible=el=>el && el.getClientRects().length && el.checkVisibility({visibilityProperty:true,opacityProperty:true});
  const clean=s=>(s||'').replace(/\s+/g,' ').trim();
  const all=(root,selector)=>[...root.querySelectorAll(selector)].filter(visible);
  const one=(root,sel)=>{const els=all(root,sel);return els.length===1?els[0]:null;};
  const exact=(a,b)=>clean(a).replace(/[–—]/g,'-').toLowerCase()===clean(b).replace(/[–—]/g,'-').toLowerCase();
  if(!all(document,'h1,h2,h3,h4,[role=heading],legend,.card-title,.p-panel-title').some(el=>exact(el.innerText,heading)) &&
      !all(document,'span,div,strong').some(el=>!el.childElementCount && exact(el.innerText,heading)))
    return {waiting:'Judul laporan belum dapat ditemukan.'};
  const recipient=one(document,'input#NpwpPenerimaPenghasilan');
  const type=one(document,'[formcontrolname="JenisBuktiPotong"]');
  const yearField=one(document,'input[placeholder="Pilih Tahun Pajak"][readonly]');
  if(!recipient)return {waiting:'Kolom NPWP penerima belum dapat ditemukan.'};
  if(!type)return {waiting:'Pilihan jenis bukti potong belum dapat ditemukan.'};
  if(!yearField)return {waiting:'Isian tahun pajak belum dapat ditemukan.'};
  if(step==='ready')return {ready:true};
  const typeLabel=()=>clean(type.querySelector('.p-dropdown-label,.p-select-label')?.innerText || type.querySelector('select')?.selectedOptions[0]?.text);
  const sameType=()=>[label,kind].some(t=>exact(t,typeLabel()));
  const owner=()=>clean(recipient.value).replace(/[.\s-]/g,'');
  const years=()=>all(document,'.p-yearpicker-year');
  const busySelector='[aria-busy="true"],.p-datatable-loading-overlay,.p-progress-spinner,.p-progressspinner,[role=progressbar]';
  const stateKey='__scv2WithholdingReportState';
  function scopedFilters(){
    const extra=all(document,'input#NpwpPemotong,input#NomorBuktiPotong,input[formcontrolname="NpwpPemotong"],input[formcontrolname="NomorBuktiPotong"]');
    const dropdowns=all(document,'[formcontrolname="MasaPajak"],[formcontrolname="Status"]');
    return owner()===wp && sameType() && clean(yearField.value)===year && extra.every(el=>!clean(el.value)) &&
      dropdowns.every(el=>{
        const control=el.querySelector('.p-dropdown-label,.p-select-label');
        return !control || control.matches('.p-placeholder') || !clean(control.innerText) || /^(?:pilih(?:lah)?\b|semua\b)/i.test(clean(control.innerText));
      });
  }
  const recipientHeader=el=>exact(el.innerText,'NPWP Penerima Penghasilan');
  const resultGrids=()=>all(document,'table').filter(t=>all(t,'thead th').some(recipientHeader) &&
    all(t,'thead th').some(el=>exact(el.innerText,'Nomor Bukti Pemotongan/Pemungutan')));
  const resultHost=grid=>grid.closest('p-table,.p-datatable')||grid;
  const resultBusy=host=>host.matches('[aria-busy=true]')||all(host,busySelector).length>0;
  const dataRows=grid=>all(grid,'tbody tr').filter(tr=>!(tr.cells.length===1&&tr.cells[0].colSpan>1));
  function observeResult(tracker,grid){
    const host=resultHost(grid),state=tracker.state;
    tracker.observer?.disconnect();
    tracker.grid=grid;
    state.before=grid.tBodies[0]?.rows[0];
    state.beforeText=grid.tBodies[0]?.textContent;
    state.busySeen=resultBusy(host);
    state.replaced=false;
    tracker.observer=new MutationObserver(changes=>{
      for(const change of changes){
        if(change.type==='attributes' && change.attributeName==='aria-busy' &&
           (change.oldValue==='true'||change.target.getAttribute('aria-busy')==='true'))state.busySeen=true;
        for(const node of [...change.addedNodes,...change.removedNodes]){
          if(node.nodeType===1 && (node.matches(busySelector)||node.querySelector(busySelector)))state.busySeen=true;
          if(node===state.before || node.nodeType===1 && state.before && node.contains(state.before))state.replaced=true;
        }
      }
    });
    tracker.observer.observe(host,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['aria-busy']});
  }
  if(step==='prepare'){
    if(owner()!==wp){
      if(!['text','tel','search'].includes(recipient.type) || recipient.disabled || recipient.readOnly)
        return {waiting:'Kolom NPWP penerima belum dapat diisi.'};
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(recipient,wp);
      recipient.dispatchEvent(new Event('input',{bubbles:true}));recipient.dispatchEvent(new Event('change',{bubbles:true}));
      return {waiting:'NPWP penerima belum terbaca sesuai penugasan.'};
    }
    if(!sameType()){
      const options=all(document,'[role=option]');
      if(!options.length){
        const trigger=one(type,'.p-dropdown-trigger,.p-select-dropdown');
        if(trigger && type.querySelector('[aria-expanded=true]')==null)trigger.click();
        return {waiting:'Daftar pilihan jenis bukti potong belum terbuka.'};
      }
      const choices=options.filter(o=>[label,kind].some(text=>exact(o.innerText,text)));
      if(choices.length!==1)return {error:'Pilihan jenis ini belum dapat dicocokkan di laporan Coretax.'};
      choices[0].click();return {waiting:'Jenis bukti potong belum terbaca sesuai pilihan.'};
    }
    if(clean(yearField.value)!==year){
      const options=years(),choice=options.filter(o=>clean(o.innerText)===year);
      if(choice.length===1){choice[0].click();return {waiting:'Tahun pajak belum terbaca sesuai pilihan.'};}
      if(!options.length){
        const calendar=yearField.closest('p-calendar,[formcontrolname="TahunPajak"]');
        const open=calendar && one(calendar,'button[aria-label="Open calendar"],button.p-datepicker-trigger');
        if(open)open.click();return {waiting:'Kalender tahun pajak belum terbuka.'};
      }
      const values=options.map(o=>Number(clean(o.innerText))).filter(Number.isInteger);
      const picker=options[0].closest('.p-datepicker,.p-datepicker-panel');
      const move=picker && (Number(year)<Math.min(...values)?one(picker,'button.p-datepicker-prev'):
        Number(year)>Math.max(...values)?one(picker,'button.p-datepicker-next'):null);
      if(move){move.click();return {waiting:'Kalender belum menampilkan tahun pajak pilihan.'};}
      return {error:'Tahun pajak tidak tersedia pada kalender laporan.'};
    }
    if(!scopedFilters())return {error:'Filter penerima, jenis, tahun, atau isian tambahan pada laporan belum cocok.'};
    const search=all(document,'button').filter(b=>exact(b.innerText,'Cari'));
    if(search.length!==1 || search[0].disabled)return {waiting:'Tombol Cari belum tersedia.'};
    const [prior,...otherGrids]=resultGrids();
    if(otherGrids.length)return {error:'Ditemukan beberapa tabel hasil laporan dengan kolom penerima yang sama.'};
    if(prior&&resultBusy(resultHost(prior)))return {waiting:'Tabel laporan masih memuat hasil sebelumnya.'};
    globalThis[stateKey]?.observer?.disconnect();
    const tracker={state:{},observer:null,grid:null};
    globalThis[stateKey]=tracker;
    if(prior)observeResult(tracker,prior);
    search[0].click();
    const grids=resultGrids();
    if(grids.length===1 && grids[0]!==prior){
      observeResult(tracker,grids[0]);
      // A newly mounted table can already contain results. An empty placeholder needs further evidence.
      tracker.state.replaced=dataRows(grids[0]).length>0;
    }
    return {searched:true};
  }
  if(!scopedFilters())return {error:'Filter laporan berubah ketika membaca hasil.'};
  const tracker=globalThis[stateKey];
  if(!tracker)return null;
  const alerts=all(document,'[role=alert],.p-toast-message-error,.p-message-error');
  if(alerts.some(el=>/kesalahan|gagal|tidak diizinkan|ditolak|error|forbidden|unauthorized/i.test(clean(el.innerText))))return {error:'Coretax melaporkan kesalahan saat membuka hasil.'};
  const grids=resultGrids();
  if(grids.length!==1)return null;
  const grid=grids[0],row=grid.tBodies[0]?.rows[0],host=resultHost(grid),records=dataRows(grid);
  if(tracker.grid!==grid){
    observeResult(tracker,grid);
    // A grid may arrive asynchronously. Actual records prove a result exists;
    // an initial empty placeholder still needs a loading or replacement signal.
    tracker.state.replaced=records.length>0;
  }
  if(resultBusy(host)){tracker.state.busySeen=true;return {loading:true};}
  if(!tracker.state.busySeen && !tracker.state.replaced && row===tracker.state.before &&
      grid.tBodies[0]?.textContent===tracker.state.beforeText)return null;
  const headers=all(grid,'thead th'),ownerIndex=headers.findIndex(recipientHeader);
  for(const tr of records){
    const recipient=clean(tr.cells[ownerIndex]?.innerText).replace(/[.\s-]/g,'');
    if(!/^\d{15,16}$/.test(recipient)||recipient.padStart(16,'0')!==wp)return {code:'IDENTITY',error:'Identitas penerima pada hasil berbeda atau tidak tercantum.'};
  }
  return {verified:true};
}

export async function collectHomeWithholding({ext,homeTab,wp,period,checkpoint=()=>{},stopCheckpoint,enqueue,replace,items=[],onTab,onProgress=()=>{},pageLimit=Infinity,reuseTab=false}){
  const plan=planHomeCapture({wp,period,sources:['bplawan']});
  const result={added:[],issues:[],retryNeeded:false},years=[...new Set(plan.months.map(m=>m.slice(0,4)))];
  const range=typeof period==='string'?period:plan.months[0]+' s.d. '+plan.months.at(-1);
  const home=homeTab && new URL(homeTab.url);
  if(!home || home.origin!==origin || !/^\/home\/id-ID\/?$/.test(home.pathname) || normalizeId(wp)!==plan.wp)
    throw Error('Buka beranda Coretax untuk menggunakan laporan bukti potong.');
  function issue(year,kind,reason,retry=true){
    result.retryNeeded ||= retry;
    result.issues.push('Bukti potong dari lawan transaksi · '+kind+' '+year+' · '+reason);
  }
  function deferred(count,reason){
    result.retryNeeded=true;
    result.issues.push('Bukti potong dari lawan transaksi · '+count+' pilihan jenis dan tahun belum dibaca. '+reason);
  }
  const pending=[];
  for(const year of years)for(const [kind,label] of Object.entries(kinds)){
    await checkpoint();
    const previous=items.filter(e=>e.source==='bplawan' && e.wp===plan.wp && e.period===range &&
      String(e.proof?.dariBeranda?.buktiPotong?.tahun)===year && e.proof.dariBeranda.buktiPotong.jenis===kind);
    if(await storedReportComplete(previous,plan.wp))continue;
    if(kind==='NPMP'){issue(year,kind,'Coretax mensyaratkan NPWP pemotong untuk bukti potong bulanan pegawai tetap.',false);continue;}
    pending.push({year,kind,label,previous});
  }
  if(!pending.length)return result;
  await checkpoint();
  const tab=reuseTab?homeTab:await ext.tabs.create({url:origin+'/home/id-ID/',active:false,...(Number.isInteger(homeTab.windowId)?{windowId:homeTab.windowId}:{})});
  if(!reuseTab)await onTab?.(tab.id);
  const run=async(id,func,arg)=>(await ext.scripting.executeScript({target:{tabId:id},func,args:[arg],injectImmediately:true}))[0]?.result;
  const wait=async(fn,message,onLoading)=>{
    const start=Date.now(),end=start+15000,loadingEnd=start+120000;
    let waiting='',loading=false;
    do{
      await checkpoint();
      let value;
      try{value=await fn();}
      catch(error){if(!/frame.*(?:removed|navigat)|cannot access|no frame with id/i.test(error.message))throw error;}
      if(value?.error)throw Error(value.error);
      loading=Boolean(onLoading&&value?.loading);
      if(loading)onLoading(Math.max(0,loadingEnd-Date.now()));
      else if(value?.waiting)waiting=value.waiting;
      else if(value)return value;
      await new Promise(resolve=>setTimeout(resolve,180));
    }while(Date.now()<(loading?loadingEnd:end));
    const detail=loading?'Tabel hasil masih memuat setelah batas tunggu dua menit.':waiting;
    throw Object.assign(Error([message,detail].filter(Boolean).join(' ')),{timedOut:true});
  };
  async function waitForCommonControls(args,progress){
    const observe=()=>wait(()=>run(tab.id,withholdingReportScreen,{...args,step:'ready'}),'Formulir laporan belum siap.');
    try{await observe();return '';}
    catch(error){if(!error.timedOut)throw error;}
    progress('Memuat ulang laporan');
    try{await reloadCoretaxDocument(ext,tab.id,args.url,checkpoint);}
    catch(error){if(error.code)throw error;return error.message;}
    try{await observe();return '';}
    catch(error){if(!error.timedOut)throw error;return error.message;}
  }
  let reportUrl;
  try{
    const args={heading,path:reportPath};
    const menu=await wait(()=>run(tab.id,reportMenu,{...args,expand:true}),'Menu Laporan belum tersedia di beranda Coretax.');
    const link=menu.url?menu:await wait(()=>run(tab.id,reportMenu,{...args,expand:false}),'Tautan laporan bukti potong yang diterima WP belum tersedia di menu Laporan.');
    reportUrl=link.url;
  }catch(error){
    if(error.code)throw error;
    deferred(pending.length,error.message);
    return result;
  }
  if(reportUrl!==withholdingReportUrl)throw Error('Alamat laporan bukti potong belum dapat dipastikan.');
  let reloadReport=false;
  for(const [index,{year,kind,label,previous}] of pending.entries()){
    await checkpoint();
    const args={url:reportUrl,wp:plan.wp,year,kind,label,heading};
    const progress=(stage,detail)=>onProgress({kind,year,stage,...detail});
    const check=async(allowLoading=false)=>{
      const state=await run(tab.id,withholdingReportScreen,{...args,step:'check'});
      if(state?.error)throw Object.assign(Error(state.error),{code:state.code});
      return allowLoading&&state?.loading?state:state?.verified===true;
    };
    try{
      const current=await ext.tabs.get(tab.id);
      if(current.pendingUrl && current.pendingUrl!==current.url && current.pendingUrl!==reportUrl)
        throw Object.assign(Error('Tab Coretax berpindah saat membuka laporan bukti potong.'),{code:'SCOPE'});
      if(current.url===reportUrl){
        progress(reloadReport?'Memuat ulang laporan':'Menyiapkan laporan');
        if(reloadReport)await reloadCoretaxDocument(ext,tab.id,reportUrl,checkpoint);
      }else{
        if(!isReportStart(current,home.href))throw Object.assign(Error('Tab Coretax berpindah saat membuka laporan bukti potong.'),{code:'SCOPE'});
        progress('Membuka laporan');
        await ext.tabs.update(tab.id,{url:reportUrl});
      }
      const unavailable=await waitForCommonControls(args,progress);
      if(unavailable){
        deferred(pending.length-index,unavailable);
        return result;
      }
      // Reuse only after the result settled and the report filters were rechecked.
      reloadReport=true;
      progress('Mengisi filter');
      await wait(()=>run(tab.id,withholdingReportScreen,{...args,step:'prepare'}),'Filter laporan belum dapat diterapkan.');
      progress('Menunggu hasil');
      await wait(()=>check(true),'Coretax belum menunjukkan bahwa hasil pencarian telah diperbarui.',
        remainingMs=>progress('Menunggu hasil',{remainingMs}));
      const list=await run(tab.id,visibleTables,null);
      const grids=list?.filter(t=>t.labels.includes('NPWP Penerima Penghasilan')&&t.labels.includes('Nomor Bukti Pemotongan/Pemungutan'))||[];
      if(grids.length!==1)throw Error('Tabel laporan untuk penerima belum dapat dicocokkan.');
      progress('Membaca hasil');
      const read=await readSourcePages({run,id:tab.id,table:grids[0],url:reportUrl,screen:()=>check(true),checkpoint,pageLimit,certify:true,
        keepPartialOnStop:Boolean(reuseTab&&stopCheckpoint),onProgress:({pages,rows,waitingFor,remainingMs})=>{
          if(!waitingFor)return;
          const page=waitingFor==='next'?'halaman berikutnya':waitingFor==='first'?'halaman pertama':'tabel';
          progress('Menunggu '+page+' di Coretax',{pages,rows,remainingMs});
        }});
      for(const note of read.notes)issue(year,kind,note,read.morePagesAvailable);
      verifyHomeRowOwners(read.rows,{source:'bplawan',wp:plan.wp});
      if(read.rows.some(row=>String(homeWithholdingGroup(row,kind)?.tahun)!==year)){
        if(read.complete&&!read.filtered&&!read.interruption&&await check())reloadReport=false;
        throw Error('Masa, tahun, atau jenis bukti pada hasil belum cocok dengan filter laporan.');
      }
      const zero=read.complete && read.total===0 && !read.filtered && !read.rows.length;
      if(!read.rows.length && !zero){
        if(read.interruption)throw read.interruption;
        issue(year,kind,'Belum ada hasil yang dapat dipastikan.');continue;
      }
      const group={tahun:year,jenis:kind};
      const proof={columns:grids[0].labels,morePagesAvailable:read.morePagesAvailable,...(zero?{nolPadaSumber:true}:{}),
        dariBeranda:{bagian:'Laporan bukti potong yang diterima',kelompok:JSON.stringify(['','',group]),buktiPotong:group,
          buktiTabel:{versi:1,npwp:plan.wp,konteksWp:await homeDigest([plan.wp,year,kind]),sumber:'bplawan',halaman:read.evidence},
          ...(read.interruption?{pembacaanDihentikan:true}:{}),
          jumlahHalaman:read.pages,barisSumber:read.rows.length,totalTampilan:read.total??null,rentangUtuh:read.complete,
          filterAktif:read.filtered,kosongPadaSumber:zero,cakupanTahun:year}};
      const checkSave=read.interruption?()=>stopCheckpoint(true):checkpoint;
      await checkSave();
      if(!read.interruption&&!await check())throw Error('Filter laporan berubah sebelum hasil disimpan.');
      reloadReport=false;
      const action=homeGroupUpdate(previous,read.rows,proof);
      if(action==='conflict')issue(year,kind,'Isi halaman sebelumnya berubah. Hasil tersimpan perlu diperiksa.');
      else if(action==='replace'&&!replace)issue(year,kind,'Antrean sebelumnya belum dapat diperbarui.');
      else if(action!=='keep'){
        const capture=[{wp:plan.wp,period:range,source:'bplawan',spt:'',proof},{Payload:{Data:read.rows,...(zero?{TotalRecords:0}:{})}},
          'Bukti potong '+kind+' '+year,'Dari beranda Coretax',checkSave];
        if(action==='replace')await replace(previous,...capture);
        else await enqueue(...capture);
        result.added.push({source:'bplawan',tahun:year,jenis:kind,rows:read.rows.length});
      }
      if(read.interruption)throw read.interruption;
    }catch(error){if(error.code)throw error;issue(year,kind,error.message);}
  }
  return result;
}

function isReportStart(tab,homeUrl){
  return tab.url===homeUrl || tab.pendingUrl===homeUrl || /^https:\/\/coretax\.intranet\.pajak\.go\.id\/home\/id-ID\/?$/.test(tab.url);
}
