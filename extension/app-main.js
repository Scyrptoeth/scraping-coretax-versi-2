import {forms,catalogue,sources,readCaptureId,rowsOf,rowsInColumnOrder,checkIdentity,reportSource,taxpayerName,visibleTables,csvCell} from './app-data.js';
import {submittedSourceFile} from './app-spt-data-file.js';
import * as vault from './app-vault.js';
import {putHandoff, removeExpiredHandoffs} from './app-handoff.js';
import {createPackage,sha256} from './archive/package.js';
import {batchCollector} from './app-batch.js';
import {appendPackageEntry,finishOpenTable,isSptList,metaForSelection,packagePath,selectSptListRows} from './app-package-entries.js';
import {checkLedgerScope,ledgerSelectionText,selectLedgerRows} from './ledger-status.js';
import {completeSubmittedDirectory,matchesCompletedSptVersion,matchesInspectedSptVersion,planSptDetails,sptListContext,submittedRowKey} from './app-spt-plan.js';
import {stageSptSource,finishSptSources,sptResumePrefixes,matchesResumedSptPage} from './app-spt-snapshots.js';
import {sptNavigation,validateSptPartLimit} from './app-spt-navigation.js';
import {collectSptQueue,sptDirectory} from './app-spt-directory.js';
import {findSubmittedTab,readSubmittedPreview} from './app-spt-preview.js';
import {wpPreview,renderWpPreview} from './app-wp-preview.js';
import {previewKind,sameScope,wholePreview,coversSubmittedRows,savedPages,removePreview,previewWriter} from './app-spt-progress.js';
import {openSourcePreview,supportedSources} from './app-open-sources.js';
import {openHomeModule,reloadCoretaxDocument,taxpayerSearchUrl,waitForSubmitted} from './app-home-navigation.js';
import {planHomeCapture,verifyHomeRowOwners} from './app-home-plan.js';
import {collectHomeSources} from './app-home-sources.js';
import {isHomeTab,readHomeAccount,watchHomeAccount} from './app-home-session.js';
import {collectHomeWithholding,withholdingReportUrl} from './app-home-withholding.js';
import {finishHomeTable,homeDigest} from './app-home-coverage.js';
import {resultAssignment,sameSptAssignment,verifiedIndexItems,recoverSptResult,recoverSptForResume,remainingSptChecks,readPreviousSptPackage} from './app-spt-results.js';
import {readZipRecovery} from './app-zip-recovery.js';
import {seedZipSources} from './app-zip-source-seed.js';
import {captureProgress,durationLabel} from './app-task-progress.js';
import {hasVatSummaryValues} from './analisis/vat-snapshot.js';
import {collectDirectCapture,formatDirectEntry,mergeDirectRegistration} from './app-direct-capture.js';

const $ = id => document.getElementById(id);
const coretax = 'https://coretax.intranet.pajak.go.id';
const ext = globalThis.chrome?.runtime?.id ? globalThis.chrome : null;
const queue = [], messages = [];
let tables = [], tabUrl = '', stored = [], busy = false, paused = false, stop = false, noticeTimer;
let paging=false,pagingPaused=false,pagingStopped=false,batch,autoSpt=false;
let chosenPreviewTab=null;
let sptSelection=null;
let otherSources;
let suggestedOfficer='';
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const checked = id => [...$(id).querySelectorAll('input:checked')].map(el => el.value);
const val = id => $(id).value.trim();
const formatDate = ts => new Date(ts).toLocaleString('id-ID');
const taskProgress = captureProgress({panel:$('capture-progress'),bar:$('progress'),
  label:$('progress-label'),estimate:$('progress-estimate')});
function startTiming() {
  const start=performance.now();
  const record={mulai:new Date().toISOString(),selesai:null,durasiMs:null};
  let active=null,offset=0;
  const stamp=()=>({waktu:new Date().toISOString(),ms:Math.round(performance.now()-start)});
  function closeStage({waktu,ms}){
    if(!active)return;
    active.selesai=waktu;
    active.durasiMs=ms-offset;
    active=null;
  }
  return {record,
    stage(kode){
      if(active?.kode===kode)return;
      const mark=stamp();
      closeStage(mark);
      offset=mark.ms;
      active={kode,mulai:mark.waktu,selesai:null,durasiMs:null};
      (record.tahap ||= []).push(active);
    },
    finish(){
      const mark=stamp();
      closeStage(mark);
      record.selesai=mark.waktu;
      record.durasiMs=mark.ms;
      return record;
    }
  };
}
function showCaptureStatus(status,text) {
  if(paused&&status===$('status'))return;
  if(status.textContent!==text)status.textContent=text;
}
function showSptLoading(status, ms, part='daftar SPT') {
  showCaptureStatus(status,'Menunggu Coretax selesai memuat '+part+'… Sisa batas tunggu '+durationLabel(ms/1000)+'.');
}
function indexProgress(items, scope, route, limit) {
  const prior=items.find(item=>wholePreview(item.proof?.daftarPratinjau) &&
    sameScope(item.sptAssignment,scope) && (!item.previewBinding || item.previewBinding.route===route));
  const expectedPages=prior?.proof.daftarPratinjau.pages;
  let firstPageSize;
  taskProgress.start('Membaca daftar SPT dilaporkan');
  return report=>{
    firstPageSize ??= report.rows;
    if(Number.isSafeInteger(report.total)&&report.total>0&&report.fromFirst)
      taskProgress.update(report.rows,Math.min(report.total,limit*firstPageSize),'baris daftar');
    else if(expectedPages && expectedPages<=limit && report.fromFirst && !report.filtered)
      taskProgress.update(report.pages,expectedPages,'halaman daftar',true);
    else taskProgress.update(report.pages,null,'halaman daftar');
  };
}
function message(text,problem = false) {
  messages.push({text,problem,when:new Date().toLocaleTimeString('id-ID')});
  renderLog();
  if (problem) {
    $('notice').textContent = text; clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { $('notice').textContent = ''; },12000);
  }
}
function renderLog() {
  $('log').replaceChildren();
  for (const entry of messages.filter(m => !$('problems').checked || m.problem).slice(-150)) {
    const li = document.createElement('li');
    li.textContent = entry.when + ' · ' + entry.text;
    if (entry.problem) li.className = 'issue';
    $('log').append(li);
  }
}
function action(id,fn,event='click') {
  $(id).addEventListener(event,e => { Promise.resolve().then(() => fn(e)).catch(err => message(err.message,true)); });
}
function checkbox(parent,value,text,on) {
  const label = document.createElement('label'), input = document.createElement('input');
  label.className = 'check'; input.type = 'checkbox'; input.value = value; input.checked = on;
  label.append(input,document.createTextNode(text)); parent.append(label);
}
function button(label,handler) {
  const b = document.createElement('button'); b.textContent = label;
  b.onclick = () => Promise.resolve().then(handler).catch(e => message(e.message,true));
  return b;
}
function line(parent,text,buttons = []) {
  const row = document.createElement('div'), caption = document.createElement('span'), actions = document.createElement('div');
  row.className = 'item'; actions.className = 'actions'; caption.textContent = text;
  actions.append(...buttons); row.append(caption,actions); parent.append(row); return row;
}
function captureTable(parent,title,columns) {
  const region=document.createElement('div'),table=document.createElement('table');
  region.className='capture-table';region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label',title);
  table.createCaption().textContent=title;
  const head=table.createTHead().insertRow();
  for(const label of columns){const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);}
  const body=table.createTBody();
  region.append(table);parent.append(region);return body;
}
function captureRow(body,values) {
  const row=body.insertRow();
  values.forEach((value,index)=>{
    const cell=document.createElement(index===0?'th':'td');
    if(index===0)cell.scope='row';
    if(value instanceof Node)cell.append(value);else cell.textContent=value ?? 'Belum tercantum';
    row.append(cell);
  });
}
function disclosure(title) {
  const panel=document.createElement('details'),label=document.createElement('summary');
  label.textContent=title;panel.append(label);return panel;
}
function choices(select,values) {
  const before = select.value;
  select.replaceChildren(...values.map(([value,label]) => new Option(label,value)));
  if (values.some(([value]) => String(value) === before)) select.value = before;
}
function period() {
  const from = val('year-start')+'-'+val('month-start'), to = val('year-end')+'-'+val('month-end');
  if (from > to) throw new Error('Masa awal harus mendahului atau sama dengan masa akhir.');
  return from+' s.d. '+to;
}
function idsChanged() {
  const field = $('ids');
  field.setCustomValidity('');
  try {
    const wp = readCaptureId(val('ids'));
    $('id-status').textContent = wp ? 'NPWP untuk tarikan ini · '+wp : 'Satu NPWP untuk setiap tarikan. NPWP 15 digit memperoleh awalan nol.';
  } catch (e) { field.setCustomValidity(e.message); $('id-status').textContent = e.message; }
  $('scope-ok').checked = false; scopeChanged();
}
function captureOwner() {
  const wp = readCaptureId(val('ids'));
  if (!wp) throw Error('Isi NPWP yang ditarik pada bagian Penugasan.');
  return wp;
}
function sourceChanged() {
  const allowed = checked('sources');
  $('ledger-options').hidden=!allowed.some(id=>id==='bb' || id==='bbtotal');
  choices($('source'),Object.entries(sources).filter(([id]) => id!=='bpterbit'&&allowed.includes(id)));
  choices($('spt'),forms.filter(([id]) => checked('forms').includes(id)));
  $('spt-field').hidden = val('source')!=='sptisi';
  $('list-types-hint').hidden=!isSptList(val('source'));
  $('preview-index-options').hidden=!allowed.includes('sptdaftar') || !ext;
  $('undated-field').hidden = val('source')!=='tabelumum';
  $('undated-general').checked=false;
  $('scope-ok').checked = false; scopeChanged();
}
function scopeChanged() {
  otherSources?.invalidate();
  try { $('period-info').textContent = val('source')==='tabelumum' && $('undated-general').checked ?
    'Tabel umum yang ditambahkan akan disimpan tanpa masa pajak.' : 'Periode terpilih · '+period(); }
  catch(e) { $('period-info').textContent = e.message; }
  $('preview-box').replaceChildren();
  if(!autoSpt)$('preview-read-status').textContent='';
  renderPreviewRecovery();
  renderQueue();
  jobButtons();
}
function requireSourceConfirmation() {
  const checkbox=$('scope-ok');
  if(checkbox.checked)return;
  $('scope-help').hidden=false;
  checkbox.setAttribute('aria-invalid','true');
  checkbox.focus();
  throw Error('Cocokkan dan centang pernyataan WP serta periode pada sumber.');
}
function scope() {
  if(otherSources?.active)throw Error('Tunggu sampai sumber pada pratinjau selesai ditambahkan.');
  const wp = captureOwner(), source = val('source');
  if (!source) throw new Error('Pilih sumber data terlebih dahulu.');
  const spt = source==='sptisi' ? val('spt') : '';
  if (source==='sptisi' && !spt) throw new Error('Pilih jenis SPT untuk induk atau lampiran.');
  if (isSptList(source) && !checked('forms').length) throw Error('Pilih sedikitnya satu jenis SPT pada bagian Data yang ditarik.');
  requireSourceConfirmation();
  const undated=source==='tabelumum' && $('undated-general').checked;
  return {wp,source,spt,period:undated?null:period()};
}
function addEntry(info,page,name,origin) {
  if(busy) throw Error('Selesaikan tarikan aktif sebelum menambahkan sumber.');
  appendCapture(queue,captureOwner(),info,page,name,origin);
}
function appendCapture(items,owner,info,page,name,origin) {
  if (info.wp !== owner || items.some(entry => entry.wp !== info.wp)) throw Error('NPWP berubah saat membaca sumber. Periksa kembali WP dan ulangi pembacaan.');
  const rows = rowsOf(page);
  if(!rows.length && !((info.detailProof || info.source==='sptdaftar' && (info.proof?.daftarPratinjau || info.proof?.daftarEkspor) || info.proof?.dariBeranda?.kosongPadaSumber) && info.proof?.nolPadaSumber && page.Payload?.TotalRecords===0))
    throw Error('Tabel kosong. Belum ada baris yang dapat ditambahkan.');
  if(info.proof?.dariBeranda)verifyHomeRowOwners(rows,{source:info.source,wp:info.wp});
  else checkIdentity(rows,info.wp);
  checkLedgerScope(info,page);
  if(info.period===null && rows.some(row=>row && typeof row==='object' && Object.entries(row).some(([key,value])=>
    ['masapajak','periodepajak','taxperiod','taxperiodcode','tahunpajak','taxyear'].includes(key.toLowerCase().replace(/[^a-z]/g,'')) && value!=null && String(value).trim()!==''))) {
    throw Error('Sumber ini memuat masa atau tahun pajak. Lepaskan pilihan tanpa masa dan cocokkan periode.');
  }
  const counts=reportSource(page);
  if(info.detailProof && info.proof?.rentangTampilan)counts.total=info.proof.rentangTampilan.total;
  items.push({...info,...(info.detailProof?{sptAssignment:info.sptAssignment||previewScope()}:{}),page,name,origin,...counts,id:crypto.randomUUID()});
}
function renderQueue() {
  $('ids').readOnly = queue.length>0 || busy;
  $('id-file').disabled = queue.length>0 || busy;
  $('pack-queue').hidden = !queue.length;
  const box = $('queue'); box.replaceChildren();
  const included=new Set(checked('sources'));
  queue.forEach(entry => {
    const selection=included.has(entry.source)?selectLedgerRows(entry,$('ledger-cancel').checked).ledgerSelection:null;
    line(box,entry.wp+' · '+sources[entry.source]+' · '+entry.name+' · '+entry.rows+' baris'+(entry.period===null?' · Masa tidak tercantum':'')+
      (selection?' · '+ledgerSelectionText(selection):''),[
    button('Keluarkan',() => {
      if(busy || autoSpt || paging || batch.active || otherSources?.active)throw Error('Selesaikan pembacaan yang sedang berjalan.');
      queue.splice(queue.indexOf(entry),1);
      const prior=entry.proof?.daftarPratinjau;
      if(prior){
        const remaining=queue.filter(e=>e.proof?.daftarPratinjau?.id===prior.id);
        const report={...prior,pages:remaining.length,rows:remaining.reduce((sum,e)=>sum+e.rows,0),
          fromFirst:false,toLast:false,note:'Satu atau beberapa halaman daftar telah dikeluarkan dari antrean.'};
        for(const item of remaining)item.proof.daftarPratinjau=report;
      }
      scopeChanged();
    })
    ]);
  });
  if(queue.length) {
    const hint=document.createElement('small');hint.textContent='Untuk mengganti NPWP, selesaikan tarikan atau keluarkan semua sumber dari antrean.';box.append(hint);
  }
}
async function checkTabs() {
  $('table-pick').hidden = true; tables = [];
  const tabs = ext ? await ext.tabs.query({url:coretax+'/*'}) : [];
  choices($('tab'),tabs.map((t,i) => [String(t.id),'Tab '+(i+1)+' · '+(t.title || 'Coretax')]));
  const home=tabs.some(isHomeTab);
  $('manual-sources').open=!home;
  $('connection').textContent = home ? 'Beranda Coretax terbuka' : tabs.length ? tabs.length+' tab Coretax tersedia' : 'Tab Coretax belum ditemukan';
  if(home){
    const account=await readHomeAccount(ext,(await findHomeTab())?.id);
    if(!val('officer')||val('officer')===suggestedOfficer){
      suggestedOfficer=account?.name||'';$('officer').value=suggestedOfficer;
    }
    if(account?.name)$('connection').textContent='Terhubung ke Coretax';
    else $('connection').textContent='Beranda terbuka · isi nama penarik';
  }
  $('list-tables').disabled = !tabs.length; $('open-coretax').hidden = !!tabs.length || !ext;
}
async function findHomeTab(coretaxTabs){
  if(!ext)return null;
  const homes=(coretaxTabs??await ext.tabs.query({url:coretax+'/home/id-ID*'})).filter(isHomeTab);
  return homes.find(tab=>tab.id===Number(val('tab'))) || homes.find(tab=>tab.active) || homes[0] || null;
}
async function verifiedHomeDirectory(home,wp,checkpoint,onSearch){
  const result=await openHomeModule({ext,homeTab:home,wp,checkpoint,onSearch,reuseTab:true});
  return {id:result.tabId,url:result.url,draftUrl:result.draftUrl};
}
async function moveCoretaxTab(tabId,url,from,check){
  await check();
  const tab=await ext.tabs.get(tabId);
  if(!from.includes(tab.url) || tab.pendingUrl && !from.includes(tab.pendingUrl) && tab.pendingUrl!==url)
    throw Object.assign(Error('Tab Coretax berpindah saat pembacaan.'),{code:'SCOPE'});
  if(tab.url!==url || tab.pendingUrl && tab.pendingUrl!==url)await ext.tabs.update(tabId,{url});
}
async function returnCoretaxHome(home,from,check){
  await moveCoretaxTab(home.id,home.url,from,check);
  const deadline=Date.now()+15000;
  do{
    await check();
    if((await ext.tabs.get(home.id)).url===home.url){await check(true);return;}
    await sleep(160);
  }while(Date.now()<deadline);
  throw Object.assign(Error('Beranda Coretax belum terbuka kembali. Periksa sesi akun sebelum melanjutkan.'),{code:'HOME_ACCOUNT'});
}
async function tabNow() {
  if (!ext || !val('tab')) throw new Error('Pilih tab Coretax terlebih dahulu.');
  const tab = await ext.tabs.get(Number(val('tab')));
  if (!tab.url || new URL(tab.url).origin !== coretax) throw new Error('Tab berpindah alamat. Periksa ulang.');
  return tab;
}
async function tableList() {
  const tab = await tabNow();
  const [frame] = await ext.scripting.executeScript({target:{tabId:tab.id},func:visibleTables,args:[null]});
  tables = frame?.result || []; tabUrl = tab.url;
  choices($('table'),tables.map(t => [String(t.index),t.title+' · '+t.rows+' baris · '+t.labels.slice(0,3).join(', ')]));
  $('table-pick').hidden = !tables.length;
  pageOptions();
  if (!tables.length) throw new Error('Tidak ditemukan tabel yang terlihat pada halaman ini.');
}
function pageOptions() {
  const entry=tables.find(t=>String(t.index)===val('table'));
  $('pagination-options').hidden=!entry?.canAdvance;
}
async function addTable() {
  if (busy || paging || autoSpt || batch.active) throw new Error('Selesaikan tarikan aktif terlebih dahulu.');
  const info = scope(), tab = await tabNow(), entry = tables.find(x => String(x.index) === val('table'));
  if (!entry) throw new Error('Pilih tabel terlebih dahulu.');
  if (!entry.rows) throw new Error('Tabel kosong. Belum ada baris yang dapat ditambahkan.');
  const [frame] = await ext.scripting.executeScript({target:{tabId:tab.id},func:visibleTables,
    args:[{...entry,url:tabUrl,scope:{wp:info.wp,source:info.source,manual:true}}]});
  const result=frame?.result;
  if (!Array.isArray(result?.rows)) throw new Error(result?.skip || 'Tabel tidak dapat dibaca. Periksa ulang halaman.');
  const proof={columns:entry.labels,morePagesAvailable:result.canAdvance};
  if(result.indexScope)Object.assign(proof,{indexScope:result.indexScope,ownerEvidence:result.ownerEvidence});
  addEntry({...info,proof},{Payload:{Data:rowsInColumnOrder(result.rows,entry.labels)}},entry.title,'Tabel tampak');
  $('scope-ok').checked = false; scopeChanged(); message('Tabel ditambahkan ke antrean.');
}
async function collectPages() {
  if (busy || paging || autoSpt || batch.active) throw new Error('Selesaikan tarikan aktif terlebih dahulu.');
  const limit=Number(val('page-limit'));
  if(!Number.isInteger(limit) || limit<1 || limit>100) throw new Error('Pilih batas antara 1 dan 100 halaman.');
  const info=scope(),tab=await tabNow(),entry=tables.find(t=>String(t.index)===val('table'));
  if (!entry || !entry.canAdvance) throw new Error('Pilih tabel dengan kontrol halaman berikut yang dapat dikenali.');
  const selector={...entry,url:tabUrl,scope:{wp:info.wp,source:info.source,
    from:val('year-start')+'-'+val('month-start'),to:val('year-end')+'-'+val('month-end'),
    periodRequired:info.source.startsWith('spt') || ['bb','bbtotal','bplawan'].includes(info.source)}},seen=new Set();
  async function read(options) {
    const [result]=await ext.scripting.executeScript({target:{tabId:tab.id},func:visibleTables,args:[options]});
    if(!result || result.result==null) throw new Error('Tabel tidak dapat dibaca. Periksa kembali tab dan posisi halaman.');
    return result.result;
  }
  paging=true;pagingPaused=false;pagingStopped=false;
  for(const id of ['list-tables','add-table','collect-pages','tab','table','start']) $(id).disabled=true;
  $('pause-pages').hidden=false;$('pause-pages').textContent='Jeda pembacaan';$('stop-pages').hidden=false;
  const captureId=crypto.randomUUID();
  let added=0;
  try {
    let result=await read(selector),previousProof;
    while(added<limit && !pagingStopped) {
      if(JSON.stringify(scope())!==JSON.stringify(info))throw Error('Cakupan penugasan berubah. Pilih ulang tabel.');
      if(!result.rows?.length)throw new Error(result.skip || 'Tabel kosong atau halaman tidak tersedia.');
      const page=rowsInColumnOrder(result.rows,entry.labels);
      const serialized=JSON.stringify(page),hash=await vault.digest(serialized);
      if(seen.has(hash)) throw new Error('Halaman berulang. Periksa paginator Coretax sebelum melanjutkan.');
      seen.add(hash);
      const proof={columns:entry.labels,owner:result.ownerColumns,period:result.periodColumns,morePagesAvailable:result.canAdvance};
      if(info.source==='sptisi')proof.urutan={id:captureId,halaman:added+1};
      if(result.indexScope)Object.assign(proof,{indexScope:result.indexScope,ownerEvidence:result.ownerEvidence});
      addEntry({...info,proof},{Payload:{Data:page}},entry.title+' · halaman pengambilan '+(added+1),'Tabel tampak');
      if(previousProof)delete previousProof.morePagesAvailable;
      previousProof=proof;
      added++;renderQueue();$('page-status').textContent=added+' halaman masuk antrean.';
      if(added>=limit || !result.canAdvance) break;
      await sleep(150);
      while(pagingPaused && !pagingStopped) await sleep(100);
      if(pagingStopped) break;
      const next=await read({...selector,rows:page.length,advance:true,owner:info.wp,expected:serialized});
      if(next.end) break;
      if(next.skip)throw new Error(next.skip.startsWith('Identitas WP')?'NPWP tampilan berubah. Halaman berikut tidak ditambahkan.':next.skip);
      result=next;
    }
    message(added+' halaman ditambahkan ke antrean.');
  } finally {
    paging=false;pagingPaused=false;$('scope-ok').checked=false;
    for(const id of ['list-tables','add-table','collect-pages','tab','table']) $(id).disabled=false;
    $('pause-pages').hidden=true;$('stop-pages').hidden=true;
    $('page-status').textContent=added+' halaman masuk antrean. Periksa ulang tabel untuk pengambilan berikut.';
    tables=[];scopeChanged();$('table-pick').hidden=true;
  }
}
async function importFiles() {
  const files = [...$('source-files').files]; $('source-files').value = '';
  if (!files.length) return;
  if (busy || paging || autoSpt || batch.active) throw new Error('Selesaikan tarikan aktif terlebih dahulu.');
  const info = scope();
  for (const file of files) {
    try {
      const pages=submittedSourceFile(file.name,await file.text(),info);
      if (busy || paging || autoSpt || batch.active || otherSources.active || JSON.stringify(info)!==JSON.stringify(scope())) {
        throw Error('Penugasan atau sumber berubah. Periksa pilihan sebelum menambahkan berkas kembali.');
      }
      const added=[];
      for (const {page,proof} of pages) appendCapture(added,info.wp,{...info,...(proof?{proof}:{})},page,file.name,'Ekspor lokal');
      queue.push(...added);
    }
    catch(e) { message(file.name+' · '+e.message,true); }
  }
  $('scope-ok').checked = false; scopeChanged();
}
function prepare({preview=false,allowEmpty=false}={}) {
  const wp = captureOwner(), allowed = checked('sources'), types = checked('forms');
  if (!val('officer')) throw new Error('Isi nama penarik pada bagian Penugasan.');
  if (val('letter') && val('basis') !== 'RUTIN' && (val('letter').length < 6 || !/\d/.test(val('letter')))) throw new Error('Nomor dasar penugasan harus memuat angka dan sedikitnya 6 karakter.');
  if (!$('consent').checked) throw new Error('Centang pernyataan kerahasiaan terlebih dahulu.');
  if (queue.some(e => e.wp !== wp)) throw new Error('Antrean berisi sumber untuk WP lain. Keluarkan sumber itu sebelum menarik data.');
  const matching = queue.filter(e => allowed.includes(e.source) && (!e.spt || types.includes(e.spt)));
  const range=matching.some(e=>e.period!==null)?period():null;
  const inPeriod=matching.filter(e=>e.period===range || (e.source==='tabelumum' && e.period===null));
  if(inPeriod.some(e=>e.previewBinding && !sameScope(e.previewBinding.scope,previewScope())))
    throw Error('Penugasan atau pilihan SPT berbeda dari pratinjau tersimpan yang ada di antrean. Pulihkan pilihan semula atau keluarkan daftar itu.');
  if(inPeriod.some(e=>e.sptAssignment && !sameSptAssignment(e.sptAssignment,previewScope())))
    throw Error('Penugasan untuk bagian SPT di antrean berbeda. Pulihkan penugasan semula atau keluarkan sumber terkait.');
  const byType=inPeriod.map(e=>selectSptListRows(e,types)).filter(Boolean);
  const includeCancelled=$('ledger-cancel').checked;
  const relevant=byType.map(e=>selectLedgerRows(e,includeCancelled));
  if (!allowEmpty && !relevant.length && !(preview && inPeriod.some(item=>isSptList(item.source)))) {
    if(inPeriod.length) throw Error('Tidak ada baris untuk jenis SPT terpilih. Pilih semua jenis untuk menyertakan baris yang belum dikenali.');
    throw new Error('Tambahkan tabel atau berkas yang sesuai dengan WP, periode, dan sumber terpilih.');
  }
  const meta = {penugasan:{peran:val('role'),jenis:val('basis'),nomor:val('letter'),tanggal:val('date')},penarik:{nama:val('officer'),nip:val('nip')},periode:range,
    opsi:{metode:'Tabel yang terlihat atau ekspor lokal',jenisSpt:types,sumber:allowed,lewatiDuplikat:$('dedupe').checked,
      ...(allowed.some(id=>id==='bb' || id==='bbtotal')?{bbBatal:includeCancelled}:{}),
      periode:{from:{y:Number(val('year-start')),m:Number(val('month-start'))},to:{y:Number(val('year-end')),m:Number(val('month-end'))}}}};
  const omittedRows=inPeriod.reduce((sum,e)=>sum+e.rows,0)-byType.reduce((sum,e)=>sum+e.rows,0);
  return {plan:{wp,entries:relevant},meta:metaForSelection(meta,relevant),inPeriod,excluded:queue.length-relevant.length,omittedRows};
}
function showPreview(profileItems=[],fromHome=false) {
  const {plan,meta,inPeriod,excluded,omittedRows}=prepare({preview:true,allowEmpty:true}), box=$('preview-box');
  box.replaceChildren();
  const scope=previewScope();
  const previous=stored.filter(r=>r.kind==='result'&&sameSptAssignment(resultAssignment(r.meta),scope)&&
    r.entries?.some(e=>['info','klu','cari2'].includes(e.cap?.sumber))).sort((a,b)=>b.when-a.when)[0];
  const available=queue.filter(e=>e.wp===plan.wp&&e.period===scope.period&&
    (!e.previewBinding||sameScope(e.previewBinding.scope,scope))&&(!e.sptAssignment||sameSptAssignment(e.sptAssignment,scope)));
  const range=meta.opsi.periode||{from:{y:Number(val('year-start')),m:Number(val('month-start'))},to:{y:Number(val('year-end')),m:Number(val('month-end'))}};
  const summaryWp=wpPreview({wp:plan.wp,period:range,types:meta.opsi.jenisSpt,items:available.concat(profileItems),previous});
  const {profile,spt}=summaryWp;
  const rows=plan.entries.reduce((sum,entry)=>sum+entry.rows,0);
  const body=captureTable(box,'Pratinjau penarikan',['NPWP','Nama WP','Jenis WP','Status WP','KLU utama','SPT dalam periode','Periode','Sumber dalam antrean','Baris terpilih']);
  captureRow(body,[plan.wp,profile.name,profile.type,profile.status,profile.klu,spt.total===null?'Belum diketahui':
    spt.complete?spt.total:spt.total+' teridentifikasi',meta.periode||scope.period,plan.entries.length,rows]);
  renderWpPreview(box,summaryWp,captureTable,captureRow);
  if(!inPeriod.length){
    $('status').textContent=ext?'Klik Mulai tarik untuk mencari WP di Coretax dan membaca sumber pilihan.':
      'Tambahkan ekspor untuk WP dan periode pilihan.';
    return;
  }
  const details=disclosure('Rincian sumber terpilih');
  const sourceBody=captureTable(details,'Sumber yang akan dirakit',['Sumber','Tabel atau berkas','Cara pengambilan','Baris']);
  for(const entry of plan.entries)captureRow(sourceBody,[sources[entry.source],entry.name,entry.origin,entry.rows]);
  if(meta.opsi.lewatiDuplikat){
    const hint=document.createElement('p');hint.className='hint';hint.textContent='Jumlah pada pratinjau dihitung sebelum salinan identik dilewati.';details.append(hint);
  }
  box.append(details);
  if(inPeriod.some(item=>isSptList(item.source))) {
    const planned=planSptDetails({wp:plan.wp,period:meta.opsi.periode,types:meta.opsi.jenisSpt,items:inPeriod});
    if(planned.documents.length)showPreviousSpt(box,inPeriod);
    showSptPlan(box,planned,fromHome);
  }
  const auto=inPeriod.find(e=>e.proof?.daftarPratinjau)?.proof.daftarPratinjau;
  if(auto){
    const note=document.createElement('p');note.textContent=describeSubmitted(auto);box.append(note);
    box.append(button('Baca ulang daftar dari tab Coretax',()=>previewFromTab(true)));
  }
  const summary=excluded ? excluded+' sumber di luar pilihan.' : 'Semua sumber dalam antrean masuk dalam tarikan.';
  $('status').textContent=summary+(omittedRows?' '+omittedRows+' baris di luar pilihan jenis SPT.':'');
}
function describeSubmitted(report){
  return report.pages+' halaman daftar dan '+report.rows+' baris sumber terbaca.'+(report.total===null?'':' Total pada tampilan sumber '+report.total+' baris.')+
    (report.filtered?' Filter pada tabel sumber aktif.':'')+(report.note?' Cakupan sebagian. '+report.note:
      report.filtered?' Yang terbaca hanya hasil filter, dari halaman awal sampai akhir.':' Awal dan akhir tampilan terkonfirmasi.');
}
function previewScope(){
  return {wp:captureOwner(),period:period(),types:checked('forms').join('|'),role:val('role'),basis:val('basis'),letter:val('letter'),date:val('date'),
    officer:val('officer'),nip:val('nip')};
}
function captureSelection(){
  const key=JSON.stringify([previewScope(),checked('sources')]);
  if(sptSelection?.key!==key)sptSelection={key,overrides:{},limit:100,indexLimit:100,reread:false,manual:false};
  return sptSelection;
}
const chosenDocument=(selection,doc)=>selection.overrides[doc.key]??doc.parts.some(p=>p.status!=='ready');
function showPreviousSpt(box,items){
  if(!ext || !checked('sources').includes('sptisi') || !verifiedIndexItems(items).length)return;
  const scope=previewScope();
  const records=stored.filter(r=>r.kind==='result' && sameSptAssignment(resultAssignment(r.meta),scope) &&
    r.entries?.some(e=>e.cap?.sumber==='sptisi' || e.cap?.bagianSptTeramati?.length)).sort((a,b)=>b.when-a.when);
  if(items.some(e=>e.sptResultId)){
    const note=document.createElement('p');note.textContent='Bagian dari hasil tersimpan sudah dicocokkan dengan daftar untuk penugasan ini.'+
      (items.some(e=>e.sptLegacyNotes)?' Ada catatan lama tanpa identitas bagian. Periksa catatan pada hasil sebelumnya dan pilih versi yang perlu dibaca kembali.':'');
    box.append(note);return;
  }
  const note=document.createElement('p');note.textContent='Gunakan hasil penugasan ini untuk melanjutkan pembacaan. Penarik mencocokkan versi dengan daftar Coretax yang terbuka, lalu memeriksa cakupan setiap bagian.';
  async function loadPrevious(restore,pick,load){
    const selected=pick(),status=$('preview-read-status'),actions=$('preview-read-actions');
    restore.disabled=true;autoSpt=true;jobButtons();
    function check(){
      if(!restore.isConnected || !sameScope(scope,previewScope()) || !$('consent').checked || !checked('sources').includes('sptisi') ||
          pick()!==selected || busy || paging || batch.active || otherSources.active)throw Error('Pilihan atau penugasan berubah. Buka kembali Pratinjau WP.');
    }
    const checkpoint=sptPlayback(actions,status,check);
    try{
      await checkpoint();const record=await load(selected);await checkpoint();
      if(!record || !sameSptAssignment(resultAssignment(record.meta),scope))throw Error('Hasil yang dipilih sudah tidak tersedia untuk penugasan ini.');
      const tab=await findSubmittedTab(ext,scope.wp,chosenPreviewTab,checkpoint);
      if(!tab)throw Error('Buka daftar SPT Dilaporkan untuk WP yang dipilih.');
      const limit=Number(val('preview-index-limit'));if(!Number.isInteger(limit) || limit<1 || limit>100)throw Error('Pilih batas 1–100 halaman untuk pratinjau daftar.');
      const live=[];
      const report=await readSubmittedPreview(ext,tab,scope.wp,{checkpoint,limit,onPage(data){
        live.push({source:'sptdaftar',wp:scope.wp,page:{Payload:{Data:data.rows}}});
        status.textContent=live.length+' halaman daftar diperiksa untuk mencocokkan bagian SPT sebelumnya.';
      }});
      await checkpoint();await sptDirectory(ext,tab.id,scope.wp,{previewIndex:true,expectedUrl:tab.url});await checkpoint();
      const {inPeriod,meta}=prepare({preview:true});
      if(inPeriod.some(e=>e.sptResultId))throw Error('Bagian hasil sebelumnya sudah ditambahkan pada antrean.');
      const index=verifiedIndexItems(inPeriod)[0];
      if(!index)throw Error('Tambahkan kembali daftar SPT Dilaporkan yang telah dicocokkan dengan WP.');
      const {pages,observed,legacyNotes,skippedFiles}=recoverSptResult(record,scope,meta.opsi,inPeriod,live);
      if(!pages.length && !observed.length)throw Error('Belum ada bagian dari hasil tersebut yang dapat dicocokkan dengan versi pada daftar yang terbaca.');
      index.sptResultId=record.id;index.sptAssignment=scope;index.sptLegacyNotes=legacyNotes;
      (index.sptObservedParts ||= []).push(...observed);
      for(const page of pages)queue.push(page);
      renderQueue();showPreview();
      status.textContent=pages.length+' halaman dari hasil sebelumnya masuk antrean. '+report.pages+' halaman daftar diperiksa.'+
        (skippedFiles?' '+skippedFiles+' berkas rincian dari hasil lama tidak digunakan.':'')+
        (report.note?' '+report.note:'')+' Buka rincian versi untuk mengambil bagian yang masih diperlukan.';
    }catch(e){status.textContent=e.message;throw e;}
    finally{restore.disabled=false;actions.replaceChildren();autoSpt=false;jobButtons();}
  }
  function control(text,pick,load){
    const restore=button(text,()=>withPreviewLock(()=>loadPrevious(restore,pick,load)));
    return restore;
  }
  if(records.length){
    const select=document.createElement('select'),label=document.createElement('label');label.append('Hasil tarikan sebelumnya',select);
    choices(select,records.map(r=>[r.id,formatDate(r.when)+' · '+r.entries.length+' berkas']));
    box.append(note,label,control('Gunakan bagian SPT dari hasil tersimpan',()=>select.value,async id=>(await vault.items()).find(r=>r.id===id && r.kind==='result')));
  }
  const panel=disclosure('Gunakan paket SPT dari berkas');
  const choose=document.createElement('input');choose.type='file';choose.accept='.zip,.sedotax';
  const fileLabel=document.createElement('label');fileLabel.append('Paket Versi 2 untuk penugasan ini',choose);
  const secret=document.createElement('input');secret.type='password';secret.autocomplete='off';
  const secretLabel=document.createElement('label');secretLabel.append('Kata sandi paket',secret);secretLabel.hidden=true;
  choose.onchange=()=>{secret.value='';secretLabel.hidden=!choose.files[0]?.name.toLowerCase().endsWith('.sedotax');};
  const use=control('Gunakan bagian SPT dari berkas',()=>choose.files[0],async file=>{
    if(!file)throw Error('Pilih berkas paket terlebih dahulu.');
    try{return await readPreviousSptPackage(file,secret.value,scope);}
    catch(e){if(e.code==='PASSWORD_REQUIRED' || e.code==='DECRYPT_FAILED'){secretLabel.hidden=false;secret.focus();}throw e;}
    finally{secret.value='';}
  });
  if(!records.length)panel.append(note);
  panel.append(fileLabel,secretLabel,use);box.append(panel);
}
function renderPreviewRecovery(){
  const box=$('preview-recovery');box.replaceChildren();
  const drafts=stored.filter(r=>r.kind===previewKind);
  if(!drafts.length || !ext || !checked('sources').includes('sptdaftar'))return;
  if(!$('consent').checked || !val('ids') || !val('officer')){
    box.textContent='Ada pratinjau tersimpan di perangkat. Isi penugasan dan NPWP, pilih periode serta jenis SPT, lalu centang pernyataan kerahasiaan untuk memeriksanya.';return;
  }
  let scope;try{scope=previewScope();}catch{return;}
  const draft=drafts.find(r=>sameScope(r.scope,scope));
  if(!draft)return;
  const use=button('Gunakan halaman tersimpan',()=>restorePreview(draft.id));
  const resume=button('Lanjutkan dari tab Coretax',()=>previewFromTab(true,draft.id));
  const drop=button('Hapus pratinjau tersimpan',()=>withPreviewLock(async()=>{
    if(!sameScope(previewScope(),scope)||!$('consent').checked)throw Error('Periksa kembali penugasan dan WP.');
    if(!confirm('Hapus kemajuan pratinjau tersimpan untuk penugasan ini?'))return;
    const records=await vault.items(),saved=records.find(r=>r.id===draft.id && r.kind===previewKind && sameScope(r.scope,scope));
    if(saved)await vault.save(removePreview(saved,records),'Hapus pratinjau SPT',{npwp:scope.wp});
    $('preview-save').checked=false;
    await refresh();
  }));
  const row=line(box,'Pratinjau tersimpan · '+describeSubmitted(draft.report),[use,resume,drop]);
  row.querySelectorAll('button').forEach(b=>b.disabled=busy||autoSpt);
}
async function withPreviewLock(fn){
  if(busy || autoSpt || paging || batch.active || otherSources.active)throw Error('Selesaikan pembacaan yang sedang berjalan.');
  return navigator.locks.request('scv2-spt-navigation',{ifAvailable:true},lock=>{
    if(!lock)throw Error('Pembacaan SPT sedang berjalan di tab lain.');return fn();
  });
}
function stagePreview(wp,range,fresh,report,old,binding=null,items=queue,append=addEntry,replaceVerified=false){
  if(old.length && !(replaceVerified&&wholePreview(report)) && (binding || report.note || report.filtered) &&
      (old.some(e=>{const prior=e.proof.daftarPratinjau;return wholePreview(prior)&&!wholePreview(report) ||
        prior.fromFirst&&!report.fromFirst || !prior.filtered&&report.filtered;}) ||
       !coversSubmittedRows(old.map(e=>rowsOf(e.page)),fresh.map(d=>d.rows))))return false;
  const batchId=crypto.randomUUID();
  for(const [i,data] of fresh.entries()){
    const zero=data.range?.total===0 && !data.rows.length;
    const hasMore=data.canAdvance || data.range?.last<data.range?.total;
    const proof={daftarPratinjau:{...report,id:batchId},indexScope:data.indexScope,ownerEvidence:data.ownerEvidence,columns:data.columns,
      halamanDaftar:i+1,...(data.range?{rentangDaftar:data.range}:{}),...(data.pageNumber?{nomorHalamanSumber:data.pageNumber}:{}),
      ...(zero?{nolPadaSumber:true}:{}),
      ...(i===fresh.length-1 && hasMore?{morePagesAvailable:true}:{})};
    append({wp,source:'sptdaftar',spt:'',period:range,proof,sptAssignment:binding?.scope||previewScope(),...(binding?{previewBinding:binding}:{}),
      ...(data.viewLinks?.some(Boolean)?{sptViewLinks:data.viewLinks}:{})},{Payload:{Data:data.rows,...(zero?{TotalRecords:0}:{})}},'Daftar SPT Dilaporkan · halaman pratinjau '+(i+1),'Tabel tampak');
  }
  const first=items[items.length-fresh.length];
  for(const prior of old){
    if(prior.sptObservedParts)(first.sptObservedParts ||= []).push(...prior.sptObservedParts);
    if(prior.sptAutoChecks)(first.sptAutoChecks ||= []).push(...prior.sptAutoChecks);
    if(prior.sptResultId)first.sptResultId=prior.sptResultId;
    if(prior.sptLegacyNotes)first.sptLegacyNotes=prior.sptLegacyNotes;
    if(prior.sptAssignment)first.sptAssignment=prior.sptAssignment;
    items.splice(items.indexOf(prior),1);
  }
  return true;
}
async function restorePreview(id){
  await withPreviewLock(async()=>{
    prepare({preview:true,allowEmpty:true});
    const records=await vault.items(),scope=previewScope(),draft=records.find(r=>r.kind===previewKind && r.id===id && sameScope(r.scope,scope));
    if(!draft || !$('consent').checked || !checked('sources').includes('sptdaftar'))throw Error('Pratinjau tersimpan tidak cocok dengan penugasan dan sumber yang dipilih.');
    const pages=savedPages(records,draft),old=queue.filter(e=>e.period===scope.period && e.wp===scope.wp && e.proof?.daftarPratinjau);
    const used=stagePreview(scope.wp,scope.period,pages,draft.report,old,{scope,route:draft.route});
    renderQueue();showPreview();$('preview-read-status').textContent=used?
      'Halaman tersimpan dimuat ke antrean. Periksa cakupannya sebelum memilih Tarik lewat halaman Coretax.':'Daftar di antrean tetap digunakan karena cakupannya lebih lengkap.';
  });
}
async function previewFromTab(force=false,resumeId=null,home=null){
  if(busy || autoSpt || paging || batch.active || otherSources.active)throw Error('Selesaikan pembacaan yang sedang berjalan.');
  const {plan}=prepare({preview:true,allowEmpty:true});
  home ||= await findHomeTab();
  if(!ext || !home && !checked('sources').includes('sptdaftar'))return showPreview();
  const wp=plan.wp,range=period(),types=checked('forms').join('|');
  const previewIndex=checked('sources').some(s=>s==='sptdaftar'||s==='sptisi');
  if(!types && previewIndex)throw Error('Pilih sedikitnya satu jenis SPT pada bagian Data yang ditarik.');
  const matching=queue.filter(e=>e.wp===wp && e.period===range && e.source==='sptdaftar');
  const saveProgress=$('preview-save').checked;
  if(!home && matching.length && !force && !(saveProgress && matching.some(e=>e.proof?.daftarPratinjau && !e.previewBinding)))return showPreview();
  const limit=Number(val('preview-index-limit'));
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Pilih batas 1–100 halaman untuk pratinjau daftar.');
  const status=$('preview-read-status'),actions=$('preview-read-actions'),selectedAtStart=val('tab');
  const scope=previewScope(),sourceSelection=checked('sources').join('|');
  const check=()=>{
    if(!sameScope(scope,previewScope()) || !$('consent').checked || sourceSelection!==checked('sources').join('|') || saveProgress&&!$('preview-save').checked)
      throw Error('WP, pernyataan kerahasiaan atau pilihan data berubah. Buka kembali pratinjau.');
  };
  const preview=()=>navigator.locks.request('scv2-spt-navigation',{ifAvailable:true},async lock=>{
    if(!lock || autoSpt)throw Error('Tunggu sampai pembacaan SPT yang sedang berjalan selesai.');
    check();autoSpt=true;jobButtons();renderPreviewRecovery();
    const playback=sptPlayback(actions,status,check),fresh=[],profileItems=[];
    let tab,session,searchStarted=false;
    const checkpoint=async()=>{await playback();await session?.checkpoint();};
    const restore=async force=>{await playback(true);await session.checkpoint(force);};
    let writer=null,storageError='',keptSaved=false;
    try{
      taskProgress.start('Mencari Wajib Pajak');
      status.textContent='Mencari daftar SPT Dilaporkan untuk WP yang dipilih…';
      if(home)session=await watchHomeAccount({ext,homeTabId:home.id,singleTab:true});
      tab=home?await verifiedHomeDirectory(home,wp,checkpoint,()=>{searchStarted=true;}):await findSubmittedTab(ext,wp,chosenPreviewTab,checkpoint);
      if(!tab){status.textContent='';if(force)throw Error('Tab daftar SPT Dilaporkan belum ditemukan.');return showPreview();}
      if(home){
        await collectHomeSources({ext,origin:coretax,tabId:tab.id,wp,period:range,sources:['info','klu'],types:checked('forms'),items:profileItems,checkpoint,
          stopCheckpoint:restore,reuseTab:true,enqueue:(info,page,name,origin)=>appendCapture(profileItems,wp,info,page,name,origin)});
        if(!previewIndex){showPreview(profileItems);status.textContent='NPWP ditemukan. Klik Mulai tarik untuk membaca sumber pilihan.';return;}
      }
      const route=new URL(tab.url).pathname;
      if(matching.some(e=>e.previewBinding && e.previewBinding.route!==route))throw Error('Alamat daftar berbeda dari sumber pratinjau tersimpan di antrean.');
      if(resumeId || saveProgress){
        const records=await vault.items();check();
        if(resumeId){
          const draft=records.find(r=>r.id===resumeId && r.kind===previewKind && sameScope(r.scope,scope) && r.route===route);
          if(!draft)throw Error('Pratinjau tersimpan berbeda dari WP, penugasan atau alamat daftar yang dipilih.');
          stagePreview(wp,range,savedPages(records,draft),draft.report,matching.filter(e=>e.proof?.daftarPratinjau),{scope,route});
          renderQueue();showPreview();
        }
        if(saveProgress)writer=previewWriter(records,scope,route,vault.save);
      }
      const showIndex=indexProgress(matching,scope,route,limit);
      const report=await readSubmittedPreview(ext,tab,wp,{limit,checkpoint,workTab:Boolean(home),
        onLoading:ms=>showSptLoading(status,ms),async onPage(data,progress){
        fresh.push(data);let persisted=false;
        if(writer && !storageError){try{check();persisted=await writer.page(data,progress);}catch(error){storageError=error.message;}}
        showIndex(progress);
        status.textContent=progress.pages+' halaman dan '+progress.rows+' baris daftar sudah dibaca.'+(persisted?' Kemajuan tersimpan di perangkat.':'');
      }});
      check();if(val('tab')!==selectedAtStart)throw Error('Tab yang dipilih berubah. Buka kembali pratinjau.');
      if(writer && !storageError){try{keptSaved=!await writer.finish(report);}catch(error){storageError=error.message;}}
      const old=queue.filter(e=>e.wp===wp && e.period===range && e.proof?.daftarPratinjau);
      const bound=resumeId || writer || old.some(e=>e.previewBinding);
      if(!stagePreview(wp,range,fresh,report,old,bound?{scope,route}:null)){
        showPreview();status.textContent=describeSubmitted(report)+' Daftar sebelumnya tetap digunakan karena cakupannya lebih lengkap.';return;
      }
      if(!home){
        if(![...$('tab').options].some(o=>o.value===String(tab.id)))$('tab').add(new Option('Tab daftar SPT Dilaporkan',String(tab.id)));
        $('tab').value=String(tab.id);tables=[];$('table-pick').hidden=true;
      }
      renderQueue();showPreview(profileItems,Boolean(home));
      status.textContent=keptSaved?'Cakupan simpanan sebelumnya lebih lengkap atau berbeda. Simpanan itu tetap tersedia.':
        report.note?'Pembacaan terhenti atau hanya mencakup sebagian daftar. Buka kembali daftar WP yang sama untuk membaca ulang.':'';
    }catch(error){
      status.textContent=error.message;
      if(error.code==='MULTIPLE'){
        const choose=button('Gunakan tab yang sedang dipilih untuk pratinjau',()=>{chosenPreviewTab=Number(val('tab'));return previewFromTab(true,resumeId);});
        if(plan.entries.length)showPreview();else $('preview-box').replaceChildren();
        $('preview-box').append(choose);return;
      }
      if(plan.entries.length){showPreview();message(error.message,true);}else throw error;
    }finally{
      if(searchStarted){
        try{await returnCoretaxHome(home,[home.url,taxpayerSearchUrl,tab?.url,tab?.draftUrl].filter(Boolean),restore);}
        catch(error){
          const note=error.code==='HOME_ACCOUNT'?error.message:'Periksa tab Coretax dan buka beranda sebelum mengulang pratinjau.';
          status.textContent=[status.textContent,note].filter(Boolean).join(' ');
        }
      }
      taskProgress.hide();
      actions.replaceChildren();autoSpt=false;jobButtons();
      if(writer){try{await refresh();}catch(error){storageError=error.message;}}
      renderPreviewRecovery();
      if(storageError){status.textContent='Kemajuan terakhir belum tersimpan di perangkat. '+storageError;message(status.textContent,true);}
    }
  });
  return navigator.locks.request('scv2-capture-job',{ifAvailable:true},lock=>{
    if(!lock)throw Error('Tarikan sedang berjalan pada tab penarik lainnya.');
    return preview();
  });
}
async function previewSelectedSources(){
  if(busy || autoSpt || paging || batch.active || otherSources.active)throw Error('Selesaikan pembacaan yang sedang berjalan.');
  const {inPeriod}=prepare({preview:true,allowEmpty:true});
  Object.assign(captureSelection(),{limit:100,indexLimit:100,reread:false});
  const home=await findHomeTab();
  if(home){otherSources.invalidate();return previewFromTab(false,null,home);}
  const shown=await otherSources.scan();
  if(shown && !inPeriod.length && !checked('sources').includes('sptdaftar'))return;
  try{await previewFromTab();}
  catch(error){
    if(!shown || inPeriod.length || !error.message.startsWith('Tambahkan tabel atau berkas'))throw error;
  }
}
function showSptPlan(box,{counts,documents},fromHome=false) {
  const summary=captureTable(box,'SPT dalam periode terpilih',['Jenis dan masa berbeda','Versi SPT','Bagian tersedia','Bagian perlu diambil','Bagian perlu diulang']);
  captureRow(summary,[counts.periods,counts.versions,counts.readyParts,counts.pendingParts,counts.retryParts]);
  const notes=[
    [counts.outside,'baris di luar periode'],[counts.excludedType,'baris di luar pilihan jenis'],
    [counts.unknown,'baris dengan jenis belum dikenali'],[counts.conflicts,'konflik identitas atau versi'],
    [counts.duplicateRows,'baris daftar berulang'],[counts.missing,'baris dengan keterangan belum lengkap'],
    [counts.drafts,'baris pada daftar SPT belum dilaporkan'],[counts.failedIndexPages,'halaman daftar gagal dibaca'],
    [counts.unmatchedParts,'bagian tanpa pasangan pada daftar']
  ].filter(([count])=>count>0);
  if(notes.length) {
    const note=document.createElement('p');
    note.textContent=notes.map(([count,label])=>count+' '+label).join(' · ');
    box.append(note);
  }
  if(!documents.length)return;
  const panel=disclosure('Rincian versi SPT dan bagian yang tersedia');
  box.append(panel);
  panel.addEventListener('toggle',()=>{
    if(!panel.open || panel.querySelector('table'))return;
    const hint=document.createElement('p');
    hint.textContent='Setiap versi memerlukan induk. Lampiran ikut dihitung jika namanya tersedia di sumber yang ditambahkan.';
    panel.append(hint);
    const navigate=Boolean(ext && checked('sources').includes('sptisi')),selection=captureSelection();
    const pageLimit=document.createElement('input'),reread=document.createElement('input');
    if(navigate){
      pageLimit.type='number';pageLimit.min='1';pageLimit.step='1';pageLimit.value=selection.limit;
      if(fromHome&&!selection.customPartLimit){pageLimit.value='';pageLimit.placeholder='Semua halaman';}
      pageLimit.oninput=()=>{selection.customPartLimit=Boolean(pageLimit.value);selection.limit=pageLimit.value?Number(pageLimit.value):100;};
      const label=document.createElement('label');label.append('Halaman maksimal per bagian SPT'+(fromHome?' (opsional)':''),pageLimit);panel.append(label);
      const pagingHint=document.createElement('p');
      pagingHint.textContent='Pembacaan dimulai dari halaman yang tampil. Penarik dapat memakai kembali cuplikan yang mencakup awal hingga akhir tampilan atau ekspor dengan jumlah baris terverifikasi.';
      reread.type='checkbox';reread.checked=selection.reread;
      const fullLabel=document.createElement('label');fullLabel.append(reread,' Ambil ulang semua bagian versi yang dipilih');
      panel.append(pagingHint,fullLabel);
    }
    if(ext && !navigate){
      const instructions=document.createElement('p');
      instructions.textContent='Untuk mencari induk atau lampiran di Coretax, centang Induk dan lampiran SPT lalu buka kembali pratinjau.';
      panel.append(instructions);
    }
    const labels=new Map(forms),selected=new Map(),controls=new Map();
    function updateSelected(){
      selected.clear();
      for(const d of documents){
        const on=chosenDocument(selection,d);
        if(on)selected.set(d.key,d);
        if(controls.has(d.key))controls.get(d.key).checked=on;
      }
    }
    updateSelected();
    const picked=document.createElement('span');
    const updatePicked=()=>{picked.textContent=selected.size+' dari '+documents.length+' versi dipilih. '+cursor+' versi ditampilkan.';};
    if(navigate){
      const directoryLimit=document.createElement('input');
      directoryLimit.type='number';directoryLimit.min='1';directoryLimit.max='100';directoryLimit.value=selection.indexLimit;
      directoryLimit.oninput=()=>{selection.indexLimit=Number(directoryLimit.value);};
      reread.onchange=()=>{selection.reread=reread.checked;selection.manual=false;updateSelected();updatePicked();};
      const label=document.createElement('label');label.append('Halaman maksimal untuk mencari versi di daftar',directoryLimit);
      const hint=document.createElement('p');
      hint.textContent='Pilihan mencakup seluruh daftar dalam periode ini. Hapus centang pada versi yang ingin dilewati.';
      if(!fromHome)panel.append(label);
      panel.append(hint,picked);
      if(!fromHome)panel.append(batchSptControls(selected,pageLimit,directoryLimit,reread));
    }
    const body=captureTable(panel,'Versi SPT yang ditemukan',['Jenis SPT','Masa atau tahun','Pembetulan','Bagian tersedia','Perlu diambil','Perlu diulang',...(navigate?fromHome?['Pilih']:['Pilih','Tampilan Coretax']:[])]);
    let cursor=0;
    const more=button('Tampilkan versi berikutnya',appendRows);
    function appendRows() {
      const end=Math.min(cursor+100,documents.length);
      for(;cursor<end;cursor++) {
        const doc=documents[cursor];
        const parts=status=>doc.parts.filter(part=>part.status===status).map(part=>part.name).join(', ') || '—';
        const nav=navigate&&!fromHome?sptViewControls(doc,pageLimit,reread):null;
        let choice;
        if(navigate){
          choice=document.createElement('input');choice.type='checkbox';
          choice.setAttribute('aria-label','Pilih '+(labels.get(doc.type)||doc.type)+' · '+doc.period+' · pembetulan '+doc.revision);
          choice.checked=selected.has(doc.key);controls.set(doc.key,choice);
          choice.onchange=()=>{selection.overrides[doc.key]=choice.checked;selection.manual=false;
            if(choice.checked)selected.set(doc.key,doc);else selected.delete(doc.key);updatePicked();};
        }
        captureRow(body,[labels.get(doc.type) || doc.type,doc.period,doc.revision,parts('ready'),parts('pending'),parts('retry'),
          ...(navigate?nav?[choice,nav]:[choice]:[])]);
      }
      updatePicked();
      more.hidden=cursor===documents.length;
    }
    panel.append(more);
    appendRows();
  });
}
function sptErrorText(error) {
  return /chrome|tab id|https?:\/\/|frame/i.test(error.message)?
    'Tab Coretax berubah. Pilih ulang tab dan periksa tampilan SPT.':error.message;
}
function sptProof(doc,result){
  return {recordId:result.recordId,receipt:result.receipt,period:doc.period,revision:doc.revision,
    part:result.part,label:result.label,docKey:doc.key,...(result.localId?{localId:result.localId}:{}),
    ...(doc.linkedRow && (result.linkedFormIdentity || result.recordId && result.linkedRecordId===result.recordId)?{dariTautanDaftar:true}:{}),
    ...(result.identityBasis?{dasarIdentitas:result.identityBasis}:{})};
}
function sptPlayback(actions,status,check){
  let paused=false,stopped=false;
  const startTab=val('tab');
  const pause=button('Jeda pembacaan SPT',()=>{paused=!paused;pause.textContent=paused?'Lanjutkan pembacaan SPT':'Jeda pembacaan SPT';
    status.textContent=paused?'Pembacaan dijeda pada batas langkah.':'Pembacaan dilanjutkan.';});
  const halt=button('Hentikan pembacaan SPT',()=>{stopped=true;halt.disabled=true;});
  actions.replaceChildren(pause,halt);
  return async(restoring=false)=>{
    do{
      check();
      if(val('tab')!==startTab)throw Object.assign(Error('Tab sumber yang dipilih berubah.'),{code:'SCOPE'});
      if(stopped&&!restoring)throw Object.assign(Error('Pembacaan dihentikan.'),{code:'STOP'});
      if(paused&&!restoring)await sleep(100);
    }while(paused&&!restoring);
  };
}
function sptPageSink(doc,wp,range,status,{items=queue,append=addEntry,assignment=previewScope(),reusePrefix=false,reuseVatSummary=false,touch=()=>{}}={}){
  let pages=0,previous=null,first=null,reused=0,matchedPages=0;
  let vatSummaryRead=false,formVerified=false;
  let currentPass,priorPass,prefix,matched=[],wholePass=false;
  let recordId=doc.recordId||'',receipt=doc.receipt||'';
  const prefixes=reusePrefix?sptResumePrefixes(items.filter(e=>e.source==='sptisi'&&e.wp===wp&&e.period===range&&e.spt===doc.type&&
    e.detailProof?.docKey===doc.key&&e.sptAssignment&&sameSptAssignment(e.sptAssignment,assignment))):new Map();
  const observed=new Set(),discovered=new Set(),covered=new Set(),issues=[];
  const index=items.find(e=>e.source==='sptdaftar' && e.wp===wp && e.period===range);
  function remember(part,error){
    if(!index || !part)return;
    touch(index);
    index.sptAssignment=assignment;
    const notes=index.sptObservedParts ||= [];
    const spt={recordId:recordId||null,nomor:receipt||null,jenis:doc.type,masa:doc.period,pemb:doc.revision};
    const existing=notes.find(n=>n.docKey===doc.key && n.cap.konteks.spt.recordId===spt.recordId && n.cap.konteks.spt.nomor===spt.nomor && n.cap.konteks.bagian===part);
    const failure=error?{failed:true,keterangan:sptErrorText(error)}:{};
    if(existing){delete existing.recoveryResultId;Object.assign(existing,failure);return;}
    notes.push({docKey:doc.key,failed:false,...failure,cap:{konteks:{npwp:wp,bagian:part,spt}}});
  }
  function savePage({info,page,label}){
    append(info,page,label,'Tabel tampak');
    const entry=items.at(-1);first ||= entry;
    if(previous?.proof.urutan.id===info.proof.urutan.id && Object.hasOwn(previous.proof,'morePagesAvailable')){
      delete previous.proof.morePagesAvailable;touch(previous);
    }
    previous=entry;
  }
  return {
    onSections(sections,identity){
      formVerified ||= Boolean(identity);
      recordId ||= identity?.recordId||'';
      receipt ||= identity?.receipt||'';
      for(const s of sections){discovered.add(s.part);remember(s.part);}
    },
    onReuse(section){
      reused++;
      if(section.part==='induk'&&reuseVatSummary)vatSummaryRead=true;
      else covered.add(section.part);
    },
    onCovered(pass){
      if(currentPass===pass&&previous?.proof.urutan.id===(priorPass||pass)){
        previous.proof.akhirTampilan=true;touch(previous);
        if(wholePass)covered.add(previous.detailProof.part);
      }
    },
    onPage(result){
      const proof={urutan:{id:result.pass,halaman:result.page},columns:result.columns,
        morePagesAvailable:result.paging==='next',...(result.zero?{nolPadaSumber:true}:{}),...(result.page===1 && result.atStart?{awalTampilan:true}:{}),
        ...(result.recheckedStatus?{statusBuktiDiperiksaUlang:true}:{}),
        ...(result.range?{rentangTampilan:result.range}:{}),
        ...(result.filtered?{filterTampilan:true}:{})};
      const info={wp,source:'sptisi',spt:doc.type,period:range,sptAssignment:assignment,detailProof:sptProof(doc,result),proof};
      const page={Payload:result.vatFooter?result.rows[0]:{Data:result.rows,...(result.zero?{TotalRecords:0}:{})}};
      const item={info,page,label:result.label+' · halaman pengambilan '+result.page};
      if(currentPass!==result.pass){
        currentPass=result.pass;priorPass=null;matched=[];prefix=prefixes.get(result.part);
        wholePass=result.page===1&&result.atStart;
      }
      if(result.filtered)wholePass=false;
      recordId ||= result.recordId||'';receipt ||= result.receipt||'';
      pages++;observed.add(result.part);
      if(doc.type==='VAT_VATR'&&result.part==='induk'&&hasVatSummaryValues(result.rows))vatSummaryRead=true;
      if(prefix){
        const saved=prefix[result.page-1];
        if(saved&&matched.length===result.page-1&&matchesResumedSptPage(saved,info,page)){
          matched.push(item);
          return {text:result.label+' · halaman '+result.page+' cocok dengan simpanan.',needsPersist:false};
        }
        if(result.page===prefix.length+1&&matched.length===prefix.length&&!proof.filterTampilan){
          for(const [index,saved] of prefix.entries()){
            const observedProof=matched[index].info.proof,range=observedProof.rentangTampilan;
            if(range&&!saved.proof.rentangTampilan){
              saved.proof.rentangTampilan=range;
              saved.total=range.total;
              touch(saved);
            }
            if(observedProof.statusBuktiDiperiksaUlang&&!saved.proof.statusBuktiDiperiksaUlang){
              saved.proof.statusBuktiDiperiksaUlang=true;
              touch(saved);
            }
          }
          previous=prefix.at(-1);priorPass=previous.proof.urutan.id;matchedPages+=matched.length;
          proof.halamanLamaCocok=matched.length;
        }else{
          for(const buffered of matched)savePage(buffered);
        }
        prefix=null;matched=[];
      }
      if(priorPass)proof.urutan.id=priorPass;
      savePage(item);
      const saved=result.label+' · halaman '+result.page+' tersimpan.';
      if(items===queue){renderQueue();status.textContent=saved;}
      return {text:saved,needsPersist:true};
    },
    onIssue(section,error){remember(section.part,error);issues.push(section.label+' · '+sptErrorText(error));},
    finish(error){
      if(error)issues.push(sptErrorText(error));
      const note=[observed.size+' bagian dan '+pages+' halaman terbaca.',...(reused?[reused+' bagian dari antrean dipakai kembali.']:[]),
        ...(matchedPages?[matchedPages+' halaman lama cocok dan dipakai kembali.']:[]),...issues].join(' ');
      if(issues.length){
        const source=first || index;
        const label=forms.find(([type])=>type===doc.type)?.[1]||doc.type;
        const text=label+' · '+doc.period+' · pembetulan '+doc.revision+' · '+note;
        if(source){
          const konteksSpt={jenis:doc.type,masa:doc.period,pembetulan:doc.revision,
            formulirTerverifikasi:formVerified,bagianTerbaca:observed.size,halamanTerbaca:pages};
          (source.sptAutoChecks ||= []).push({type:doc.type,pesan:text,konteksSpt});touch(source);
        }
        message(text,true);
      }
      const inspected=!issues.length && (recordId||receipt) && discovered.has('induk') &&
        (covered.has('induk')||vatSummaryRead) && [...discovered].every(part=>part==='induk'||covered.has(part)) &&
        doc.parts.every(part=>discovered.has(part.name));
      const proof=inspected?{recordId,receipt,parts:[...discovered].sort()}:null;
      return {note,pages,issues,reused,covered,...(proof?(covered.has('induk')?{completion:proof}:{inspection:proof}):{})};
    }
  };
}
function currentSptParts(docs,reread){
  const {plan,meta,inPeriod}=prepare({preview:true});
  const current=planSptDetails({wp:plan.wp,period:meta.opsi.periode,types:meta.opsi.jenisSpt,items:inPeriod});
  return new Map(docs.map(doc=>{
    const match=current.documents.find(d=>d.key===doc.key && d.recordId===doc.recordId && d.receipt===doc.receipt);
    if(!match)throw Error('Versi atau identitas pada daftar berubah. Buka kembali pratinjau.');
    return [doc.key,new Set(reread?[]:match.parts.filter(p=>p.status==='ready').map(p=>p.name))];
  }));
}
function groupSptIndexRows(wp,viewRows){
  const groups=new Map();
  for(const viewRow of viewRows){
    const {type,period,revision}=sptListContext(viewRow.row);
    const key=JSON.stringify([wp,type,period?.label,revision]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(viewRow);
  }
  return groups;
}
async function collectVersions({tab,wp,bounds,docs,parts,limit,indexLimit,checkpoint,stopCheckpoint,createSink,onComplete,onDeferred,status,allowLinkedReturn=false,sameTab=false,viewRowsByVersion=new Map(),showProgress=false,reopenWorkTab}){
  let pagesChecked=0;
  let versionsWithPages=null;
  const linked=docs.filter(doc=>doc.linkedRow && !doc.recordId && !doc.receipt).length;
  const describeProgress=()=>taskProgress.describe([
    linked>0?'Antrean memuat '+linked+' versi untuk dicocokkan lewat formulir':'',
    versionsWithPages!==null?versionsWithPages+' versi menghasilkan halaman':'',
    pagesChecked>0?pagesChecked+' halaman SPT diperiksa':''
  ].filter(Boolean).join(' · '));
  if(showProgress){
    taskProgress.start('Mengambil induk dan lampiran SPT');
    taskProgress.update(0,docs.length,'versi SPT');
    describeProgress();
  }
  const recordDeferred=(versions,error)=>{
    const pesan=versions.length+' versi SPT belum dicoba dibuka. '+sptErrorText(error);
    message(pesan,true);
    onDeferred?.({pesan,versiSpt:versions.map(doc=>({jenis:doc.type,masa:doc.period,pembetulan:doc.revision}))});
  };
  let directory;
  try{
    directory=await sptDirectory(ext,tab.id,wp,{expectedUrl:tab.url,workTab:allowLinkedReturn,checkpoint,reopenWorkTab,
      onLoading:ms=>showSptLoading(status,ms)});
  }catch(error){
    if(docs.length)recordDeferred(docs,error);
    throw error;
  }
  const candidates=docs.map(doc=>({doc,navigation:sptNavigation({ext,wp,period:bounds,doc,allowLinkedReturn,sameTab,
    viewRows:viewRowsByVersion.get(doc.key),onLoading:(ms,part)=>{
      const label=part==='induk'?' · induk':part?' · lampiran '+part.toUpperCase():'';
      showSptLoading(status,ms,'formulir SPT '+doc.period+' · pembetulan '+doc.revision+label);
    }})}));
  return collectSptQueue({directory,candidates,limit,indexLimit,checkpoint,stopCheckpoint,onComplete,onDeferred:recordDeferred,
    createSink:c=>{
      const sink=createSink(c.doc);
      return {...sink,skipParts:parts.get(c.doc.key),async onPage(data){
        await sink.onPage(data);
        if(showProgress){pagesChecked++;describeProgress();}
      }};
    },
    onSearch:()=>showCaptureStatus(status,'Mencari versi berikutnya pada daftar SPT…'),
    onOpen:c=>showCaptureStatus(status,'Membuka SPT '+c.doc.period+' · pembetulan '+c.doc.revision+'…'),
    onRestore:()=>showCaptureStatus(status,'Kembali ke daftar SPT…'),
    onSettled:showProgress?(done,withPages)=>{
      versionsWithPages=withPages;
      taskProgress.update(done,docs.length,'versi SPT');
      describeProgress();
    }:undefined});
}
function batchSptControls(selected,pageLimit,directoryLimit,reread){
  const block=document.createElement('div'),actions=document.createElement('div'),status=document.createElement('span');
  status.setAttribute('role','status');status.setAttribute('aria-label','Proses versi SPT terpilih');
  const run=button('Ambil versi SPT terpilih',async()=>{
    const docs=[...selected.values()],wp=captureOwner(),range=period();
    const limit=Number(pageLimit.value),indexLimit=Number(directoryLimit.value);
    if(!docs.length)throw Error('Pilih sedikitnya satu versi SPT pada daftar.');
    validateSptPartLimit(limit);
    if(!Number.isInteger(indexLimit)||indexLimit<1||indexLimit>100)throw Error('Pilih batas 1–100 halaman untuk mencari versi pada daftar SPT.');
    const bounds={from:{y:Number(val('year-start')),m:Number(val('month-start'))},to:{y:Number(val('year-end')),m:Number(val('month-end'))}};
    function check(){
      if(!block.isConnected || busy || paging || batch.active || wp!==captureOwner() || range!==period() ||
          !checked('sources').includes('sptisi') || !$('consent').checked || selected.size!==docs.length ||
          docs.some(d=>!selected.has(d.key) || !checked('forms').includes(d.type)))
        throw Object.assign(Error('Pilihan WP, periode atau versi berubah. Buka kembali pratinjau.'),{code:'SCOPE'});
    }
    await navigator.locks.request('scv2-spt-navigation',{ifAvailable:true},async lock=>{
      if(!lock || autoSpt)throw Error('Tunggu sampai pembacaan SPT yang sedang berjalan selesai.');
      check();const parts=currentSptParts(docs,reread.checked);autoSpt=true;run.disabled=reread.disabled=true;jobButtons();
      const checkpoint=sptPlayback(actions,status,check);
      try{
        captureSelection().manual=true;
        const tab=await tabNow();
        const result=await collectVersions({tab,wp,bounds,docs,parts,limit,indexLimit,checkpoint,status,sameTab:true,
          createSink:doc=>sptPageSink(doc,wp,range,status)});
        status.textContent=result.attempted+' dari '+docs.length+' versi diproses. '+result.withPages+' versi menghasilkan '+result.pages+' halaman.'+
          (result.reused?' '+result.reused+' bagian dari antrean dipakai kembali.':'')+
          (result.problem?' '+sptErrorText(result.problem):'');
      }catch(error){
        status.textContent='0 dari '+docs.length+' versi diproses. '+sptErrorText(error);
      }finally{
        actions.replaceChildren();autoSpt=false;run.disabled=reread.disabled=false;jobButtons();
      }
    });
  });
  block.append(run,status,actions);return block;
}
function sptViewControls(doc,pageLimit,reread) {
  const block=document.createElement('div'),actions=document.createElement('div'),status=document.createElement('span');
  status.setAttribute('role','status');
  const wp=captureOwner(),range=period(),periodStart={y:Number(val('year-start')),m:Number(val('month-start'))},
    periodEnd={y:Number(val('year-end')),m:Number(val('month-end'))};
  const navigation=sptNavigation({ext,wp,period:{from:periodStart,to:periodEnd},doc,sameTab:true});
  const errorText=sptErrorText;
  function check() {
    if (!block.isConnected || busy || paging || batch.active || otherSources.active || wp!==captureOwner() || range!==period() ||
        !checked('forms').includes(doc.type) || !checked('sources').includes('sptisi') || !$('consent').checked)
      throw Object.assign(Error('Cakupan berubah. Buka kembali pratinjau WP.'),{code:'SCOPE'});
  }
  const withSptLock=run=>navigator.locks.request('scv2-spt-navigation',{ifAvailable:true},lock=>{
    if(!lock)throw Error('Tunggu sampai pembacaan SPT yang sedang berjalan selesai.');
    check();return run();
  });
  const open=button('Cari tampilan SPT',async()=>{
    if(autoSpt)throw Error('Tunggu sampai pembacaan SPT selesai.');
    check();open.disabled=true;actions.replaceChildren();status.textContent='Mencocokkan daftar dan tampilan SPT…';
    try {
      const view=await withSptLock(async()=>{
        const tab=await tabNow();
        return await navigation.inspect(tab.id) || await navigation.open(tab.id);
      });
      check();
      if(!view.sections.length){status.textContent='Identitas SPT cocok. Nama induk atau lampiran belum terbaca pada tampilan ini.';return;}
      status.textContent='Identitas SPT cocok. Pilih bagian yang ingin disimpan dari halaman ini.';
      const select=document.createElement('select');select.setAttribute('aria-label','Bagian SPT pada sumber');
      choices(select,view.sections.map(s=>[s.part,s.label]));
      const save=button('Tambahkan bagian tampak',async()=>{
        if(autoSpt)throw Error('Tunggu sampai pembacaan SPT selesai.');
        check(); save.disabled=true;status.textContent='Membaca bagian SPT…';
        try {
          const result=await withSptLock(()=>navigation.capture(view,select.value));
          check();
          captureSelection().manual=true;
          const proof=sptProof(doc,result);
          const page={Payload:{Data:result.rows,...(result.zero?{TotalRecords:0}:{})}};
          const existing=queue.filter(e=>e.detailProof?.docKey===doc.key && e.detailProof.part===result.part &&
            (e.detailProof.recordId && proof.recordId ? e.detailProof.recordId===proof.recordId : e.detailProof.receipt && e.detailProof.receipt===proof.receipt));
          if(existing.some(e=>JSON.stringify(e.page)===JSON.stringify(page))) {
            status.textContent='Cuplikan yang sama sudah ada dalam antrean.';return;
          }
          addEntry({wp,source:'sptisi',spt:doc.type,period:range,detailProof:proof,...(result.zero?{proof:{nolPadaSumber:true}}:{})},page,result.label,'Satu halaman tampilan SPT');
          renderQueue();status.textContent=existing.length?'Isi bagian berubah. Cuplikan baru dan cuplikan sebelumnya disimpan terpisah untuk dibandingkan.':
            result.rows.length+' baris ditambahkan sebagai cuplikan satu halaman.';
        } catch(error){status.textContent=errorText(error);} finally {save.disabled=false;}
      });
      actions.append(select,save);
    } catch(error) {
      status.textContent=errorText(error);
    } finally {open.disabled=false;}
  });
  const auto=button('Ambil induk dan lampiran',async()=>{
    check();
    const limit=Number(pageLimit.value);
    validateSptPartLimit(limit);
    if(autoSpt)throw Error('Pembacaan SPT masih berjalan.');
    await withSptLock(async()=>{
      const skipParts=currentSptParts([doc],reread.checked).get(doc.key);captureSelection().manual=true;
      autoSpt=true;auto.disabled=open.disabled=reread.disabled=true;jobButtons();actions.replaceChildren();
      const checkpoint=sptPlayback(actions,status,check),sink=sptPageSink(doc,wp,range,status);
      let failure;
      try {
        status.textContent='Mencocokkan WP dan versi SPT…';
        const tab=await tabNow(),view=await navigation.inspect(tab.id) || await navigation.open(tab.id);
        await navigation.collect(view,{limit,checkpoint,skipParts,...sink});
      } catch(error){failure=error;}
      finally {
        status.textContent=sink.finish(failure).note;
        actions.replaceChildren();autoSpt=false;auto.disabled=open.disabled=reread.disabled=false;jobButtons();
      }
    });
  });
  block.append(open,auto,status,actions);
  return block;
}
function jobButtons() {
  const disabled=busy || autoSpt || !$('consent').checked || !val('ids') || !$('ids').validity.valid;
  const issued=checked('sources').includes('bpterbit');
  $('start').disabled = disabled||issued; $('preview').disabled = disabled;
  $('issued-read-hint').hidden=!issued;
  $('start-direct').disabled = disabled;
  $('pack-queue').disabled = disabled || paging || batch.active || otherSources?.active;
  $('pause').hidden = !busy; $('pause').textContent = paused ? 'Lanjutkan' : 'Jeda';
  $('stop').hidden = !busy;
  for (const b of $('pending-jobs').querySelectorAll('button')) b.disabled=busy;
}
// Earlier versions kept one plan per WP and advanced a cursor after saving each result.
function pendingPlans(record) {
  return record.plan ? [record.plan] : record.plans.slice(record.cursor);
}
function hasPendingSptRetry(job){
  return Object.keys(job.acquisition?.sptRetry||{}).length>0;
}
function hasPendingCaptureRetry(job){
  return job.acquisition?.retryIndex===true || job.acquisition?.retryOther===true ||
    Boolean(job.acquisition?.sptDeferred?.length) || hasPendingSptRetry(job);
}
function liveSettings(){
  return JSON.stringify([val('ids'),val('tab'),val('officer'),val('nip'),val('letter'),val('date'),val('basis'),val('role'),
    val('year-start'),val('year-end'),val('month-start'),val('month-end'),checked('sources'),checked('forms'),
    $('dedupe').checked,$('ledger-cancel').checked,sptSelection]);
}
function checkJobAssignment(job){
  if(!job.acquisition)return;
  if(!$('consent').checked)throw Error('Periksa penugasan dan centang pernyataan kerahasiaan sebelum melanjutkan.');
  const opts=job.meta.opsi;
  if(!val('ids') || !sameScope(previewScope(),job.acquisition.scope) ||
      JSON.stringify(checked('sources'))!==JSON.stringify(opts.sumber) ||
      opts.sumber.some(s=>s==='bb'||s==='bbtotal') && $('ledger-cancel').checked!==Boolean(opts.bbBatal) ||
      $('dedupe').checked!==opts.lewatiDuplikat)
    throw Error('Penugasan atau pilihan data berbeda dari tarikan tersimpan. Gunakan Muat penugasan tersimpan dan periksa kembali pilihan sebelum melanjutkan.');
}
function recoveryIndexError(){
  return Object.assign(Error('Daftar SPT terkini belum terbaca lengkap. Antrean tetap tersimpan untuk diperiksa kembali.'),{code:'RECOVERY_INDEX'});
}
async function acquireJob(job,{persist,touch,recordStage},resuming){
  const state=job.acquisition,{scope,selection}=state,{wp,entries}=job.plan;
  const {sumber,jenisSpt,periode}=job.meta.opsi,status=$('status');
  const recovery=state.zipRecovery,archive=recovery&&await vault.readJobArchive(job.id);
  if(recovery&&(archive?.id!==recovery.archiveId||!sameSptAssignment(resultAssignment(archive.meta),scope)))
    throw Error('ZIP pemulihan tidak cocok dengan penugasan yang tersimpan.');
  const initial=liveSettings();
  let session;
  const checkpoint=async(force=false,restoring=false)=>{
    do{
      if(initial!==liveSettings()||!$('consent').checked)throw Object.assign(Error('Penugasan atau pilihan sumber berubah. Buka kembali tarikan yang tersimpan.'),{code:'SCOPE'});
      if(stop&&!restoring)throw Object.assign(Error('Pembacaan dihentikan.'),{code:'STOP'});
      if(paused&&!restoring)await sleep(100);
    }while(paused&&!restoring);
    if(session){
      await session.checkpoint(force===true);
      if(session.fingerprint)state.homeAccountFingerprint=session.fingerprint;
    }
  };
  const stopCheckpoint=force=>checkpoint(force,true);
  const showAccountWait=ms=>{
    showCaptureStatus(status,'Memeriksa akun awal di beranda Coretax… Sisa batas tunggu '+durationLabel(ms/1000)+'.');
  };
  const append=(info,page,name,origin)=>appendCapture(entries,wp,info,page,name,origin);
  const savePage=async(info,page,name,origin,check=checkpoint)=>{await check();append(info,page,name,origin);await persist();};
  const replacePages=async(previous,info,page,name,origin,check=checkpoint)=>{
    await check();
    if(!previous.length||previous.some(item=>!entries.includes(item)))throw Error('Kemajuan tersimpan berubah ketika membaca ulang sumber.');
    const replacement=[];
    appendCapture(replacement,wp,info,page,name,origin);
    const before=entries.slice(),next=entries.flatMap(item=>item===previous[0]?replacement:previous.includes(item)?[]:[item]);
    entries.splice(0,entries.length,...next);
    try{await persist();}catch(error){entries.splice(0,entries.length,...before);throw error;}
  };
  recordStage('cariWp');
  await checkpoint();
  if(!ext)return;
  const coretaxTabs=await ext.tabs.query({url:coretax+'/*'});
  if(!state.route&&entries.length&&entries.every(e=>e.origin==='Ekspor lokal')&&!coretaxTabs.length)return;
  const home=await findHomeTab(coretaxTabs);
  if(state.direct){
    if(!home)throw Error('Buka beranda Coretax dan login dengan akun penugasan sebelum menarik tanpa berpindah halaman.');
    const plan=planHomeCapture({wp,period:periode,sources:sumber,types:jenisSpt});
    session=await watchHomeAccount({ext,homeTabId:home.id,expectedFingerprint:state.homeAccountFingerprint,
      onWaiting:showAccountWait,singleTab:true});
    if(!session.fingerprint)throw Error('Akun Coretax pada beranda belum dapat diperiksa.');
    state.fromHome=true;
    state.retryOther=true;
    job.meta.opsi.metode='Baca dari beranda Coretax tanpa membuka halaman sumber';
    status.textContent='Mencocokkan WP penugasan dari beranda Coretax…';
    await checkpoint(true);
    const result=await collectDirectCapture({ext,home,checkpoint,plan,period:scope.period,
      includeCancelled:job.meta.opsi.bbBatal,entries,persist,onProgress:request=>{
        const label=request?sources[request.source]:'Mencoba ulang sekali sumber tertunda';
        recordStage(request?.source??'ulangSumber');
        taskProgress.start(label);
        const version=request?.version;
        showCaptureStatus(status,label+(version?' · '+version.tahun+' · Pembetulan '+version.pemb+' · '+request.part:
          request?.periodCode?' · '+request.periodCode+(request.kind?' · '+request.kind:''):
            request?.kind?' · '+request.year+' · '+request.kind:''));
      }});
    state.retryOther=result.pending;
    state.issues=result.issues;
    state.unavailableSources=result.unavailable;
    job.liveChecks=result.issues.map(pesan=>({tingkat:'SEDANG',kode:'SUMBER-TARIKAN',pesan}));
    await checkpoint(true);
    return home;
  }
  if(!home&&!coretaxTabs.length&&!entries.length&&!state.fromHome)
    throw Error('Buka beranda Coretax dan login dengan akun penugasan, lalu pilih Mulai tarik kembali.');
  let homeDirectory=null;
  if(home || state.fromHome){
    if(!home)throw Error('Untuk melanjutkan, buka beranda Coretax dan login kembali dengan akun penugasan.');
    const plan=planHomeCapture({wp,period:periode,sources:sumber,types:jenisSpt});
    session=await watchHomeAccount({ext,homeTabId:home.id,expectedFingerprint:state.homeAccountFingerprint,onWaiting:showAccountWait,singleTab:true});
    state.fromHome=true;
    job.meta.opsi.metode='Penarikan dari beranda Coretax';
    status.textContent='Mencari NPWP penugasan di Coretax…';
    homeDirectory=await verifiedHomeDirectory(home,plan.wp,checkpoint);
    await checkpoint();
    if(archive){
      const context=await homeDigest([wp,new URL(homeDirectory.url).pathname]);
      if(recovery.ownerContext&&recovery.ownerContext!==context)
        throw Error('Tampilan WP di Coretax berbeda dari yang digunakan saat memulihkan antrean.');
      if(!recovery.ownerContext){
        const seeded=await seedZipSources(archive,scope,job.meta.opsi,context);
        await checkpoint();
        entries.push(...seeded);recovery.ownerContext=context;await persist();
        if(seeded.length)message(seeded.length+' bagian sumber dari ZIP cocok dengan WP dan siap dipakai kembali.');
      }
    }
  }
  async function toDirectory(from,check=checkpoint){
    await moveCoretaxTab(home.id,homeDirectory.url,from,check);
    await waitForSubmitted(ext,home.id,homeDirectory.url,wp,check);
    return homeDirectory;
  }
  async function toHome(check=checkpoint){
    const from=[home.url,homeDirectory.url,...(check===stopCheckpoint&&sumber.includes('bplawan')?[withholdingReportUrl]:[])];
    await returnCoretaxHome(home,from,check);
  }
  const pendingOther=!state.otherDone || Boolean(homeDirectory && state.retryOther);
  const preferSpt=Boolean(homeDirectory && state.otherDone && state.indexDone && !selection.manual && sumber.includes('sptisi'));
  async function readOtherSources(selected=sumber,reuse=resuming){
    recordStage('sumberPendukung');
    status.textContent=homeDirectory?'Membaca sumber pilihan untuk WP yang ditemukan…':'Mencocokkan sumber terpilih dengan tab Coretax yang terbuka…';
    let activeSourceLabel;
    const other=homeDirectory
      ? await collectHomeSources({ext,origin:coretax,tabId:homeDirectory.id,draftUrl:homeDirectory.draftUrl,wp,period:scope.period,
        sources:selected.filter(s=>s!=='bplawan'),types:jenisSpt,items:entries,checkpoint,stopCheckpoint,enqueue:savePage,
        replace:replacePages,includeCancelled:job.meta.opsi.bbBatal,reuseTab:true,reuseComplete:reuse,onSource:recordStage,
        onProgress:({label,pages,rows,total,waitingFor,remainingMs})=>{
          if(label!==activeSourceLabel){activeSourceLabel=label;taskProgress.start(label);}
          if(pages&&!waitingFor)taskProgress.update(rows,total,'baris sumber');
          const count=pages?pages+' halaman dan '+rows+' baris terbaca. ':'';
          const page=waitingFor==='next'?'halaman berikutnya':waitingFor==='first'?'halaman pertama':'tabel';
          const message=waitingFor?'Menunggu '+page+' di Coretax. Sisa batas tunggu '+durationLabel(remainingMs/1000)+'.':'';
          const text=label+' · '+((count+message).trimEnd()||'Membuka sumber di Coretax…');
          showCaptureStatus(status,text);
        }})
      : await otherSources.collectSelected({scope:{wp,period:scope.period,sources:sumber,
        assignment:[scope.role,scope.basis,scope.letter,scope.date,scope.officer,scope.nip]},items:entries,checkpoint,enqueue:savePage});
    state.issues=state.issues.filter(issue=>selected===sumber
      ? issue.startsWith('SPT · ')
      : !selected.some(id=>issue.startsWith(sources[id]+' · ')));
    state.issues.push(...(other.issues||[]));
    const pending=other.retrySources||[];
    if(other.reused?.length)message(other.reused.length+' sumber lengkap dari tarikan tersimpan dipakai kembali.');
    if(other.reusedSections?.length)message(other.reusedSections.length+' bagian registrasi lengkap dari tarikan tersimpan dipakai kembali.');
    if(other.reusedLedger?.length)message(other.reusedLedger.length+' hasil buku besar dengan bukti masa dan filter yang lengkap dipakai kembali.');
    if(homeDirectory && selected.includes('bplawan')){
      recordStage('bplawan');
      taskProgress.start('Membaca bukti potong dari lawan transaksi');
      status.textContent='Membaca laporan bukti potong yang diterima WP…';
      await toHome();
      const slips=await collectHomeWithholding({ext,homeTab:home,wp,period:scope.period,items:entries,checkpoint,stopCheckpoint,reuseTab:true,
        enqueue:savePage,replace:replacePages,onProgress:({kind,year,stage,pages,rows,remainingMs})=>{
          const count=pages?pages+' halaman dan '+rows+' baris terbaca. ':'';
          const timing=remainingMs==null?'…':'. Sisa batas tunggu '+durationLabel(remainingMs/1000)+'.';
          const text='Bukti potong '+kind+' '+year+' · '+count+stage+timing;
          showCaptureStatus(status,text);
        }});
      state.issues.push(...slips.issues);
      if(slips.retryNeeded)pending.push('bplawan');
      await toDirectory([home.url,withholdingReportUrl]);
    }
    state.otherDone=true;state.retryOther=pending.length>0;
    otherSources.invalidate();
    return pending;
  }
  async function readSubmittedSources(retry){
    if(selection.manual||!ext||!sumber.includes('sptdaftar')&&!(homeDirectory&&sumber.includes('sptisi')))return;
    if(retry&&!retry.index&&!retry.versions.size)return;
    const reread=selection.reread&&!retry;
    const rematchArchive=archive&&(!retry||retry.index);
    const reuse=resuming||Boolean(retry);
    recordStage('sptdaftar');
    await navigator.locks.request('scv2-spt-navigation',{ifAvailable:true},async lock=>{
      if(!lock)throw Error('Pembacaan SPT sedang berjalan di tab lain.');
      await checkpoint();status.textContent='Mencari daftar SPT Dilaporkan untuk WP penugasan…';
      let tab;
      try{tab=homeDirectory||await findSubmittedTab(ext,wp,chosenPreviewTab,checkpoint);}
      catch(error){
        if(error.code||state.route||!entries.length||entries.some(e=>e.origin!=='Ekspor lokal'))throw error;
        state.issues.push('Daftar SPT pada tab terbuka belum cocok dengan WP penugasan. Berkas ekspor yang sudah ditambahkan tetap digunakan.');
        return;
      }
      if(!tab){
        if(state.route)throw Error('Buka kembali daftar SPT Dilaporkan untuk melanjutkan pembacaan yang tersimpan.');
        return;
      }
      const route=new URL(tab.url).pathname;
      const old=()=>entries.filter(e=>e.source==='sptdaftar'&&e.proof?.daftarPratinjau);
      if(state.route && state.route!==route || old().some(e=>e.previewBinding&&e.previewBinding.route!==route))
        throw Error('Alamat daftar berbeda dari sumber pada tarikan ini.');
      state.route=route;
      const stage=(pages,report)=>stagePreview(wp,scope.period,pages,report,old(),{scope,route},entries,append,Boolean(archive));
      const previousParts=new Map();
      const archivedPageKey=item=>JSON.stringify([item.detailProof?.docKey,item.proof?.hasilSebelumnya?.berkas,item.proof?.hasilSebelumnya?.halaman]);
      if(entries.some(e=>e.source==='sptdaftar'&&!e.proof?.daftarPratinjau))state.indexDone=true;
      if(state.indexProgress?.pages.length){stage(state.indexProgress.pages,state.indexProgress.report);delete state.indexProgress;}
      const refreshIndex=Boolean((resuming&&!retry||retry?.index)&&homeDirectory&&state.indexDone&&completeSubmittedDirectory(old(),wp).size);
      let freshIndex=false;
      if(!state.indexDone||refreshIndex||state.retryIndex){
        if(homeDirectory)state.retryIndex=true;
        const pages=[];
        const limit=homeDirectory?Infinity:state.previewLimit;
        const showIndex=indexProgress(old(),scope,route,limit);
        const onLoading=ms=>showSptLoading(status,ms);
        const retainedIndex='SPT · Daftar terkini belum dapat dicocokkan seluruhnya. Daftar tersimpan tetap digunakan dan pembetulan baru mungkin belum tercakup.';
        state.issues=state.issues.filter(issue=>issue!==retainedIndex&&issue!==state.indexRetryNote);
        delete state.indexRetryNote;
        if(retry?.index)await reloadCoretaxDocument(ext,tab.id,tab.url,checkpoint);
        const report=await readSubmittedPreview(ext,tab,wp,{limit,checkpoint,indexLinks:Boolean(homeDirectory),
          workTab:Boolean(homeDirectory),onLoading,onPage:async(data,progress,stopped)=>{
          await (stopped?stopCheckpoint():checkpoint());pages.push(data);
          if(!refreshIndex){
            state.indexProgress={pages,report:{...progress,toLast:false,note:'Pembacaan daftar sedang berjalan.'}};
            await persist();
          }
          showIndex(progress);showCaptureStatus(status,progress.pages+' halaman daftar SPT telah dibaca.');
        }});
        const whole=wholePreview(report);
        const saved=pages.length>0 && (!refreshIndex||whole) && stage(pages,report);
        freshIndex=whole&&saved;
        if(pages.length&&!refreshIndex)delete state.indexProgress;
        if((saved||!refreshIndex&&pages.length)&&!(rematchArchive&&freshIndex&&sumber.includes('sptisi')))await persist();
        if(!saved&&old().length){
          state.indexRetryNote=retainedIndex;
          state.issues.push(retainedIndex);
        }
        await checkpoint();
        if(homeDirectory&&report.timedOut){
          state.indexDone=refreshIndex;
          if(rematchArchive&&sumber.includes('sptisi'))throw recoveryIndexError();
          return;
        }
        // Reconfirm ownership after partial pagination, before accepting the snapshot.
        await sptDirectory(ext,tab.id,wp,{expectedUrl:tab.url,previewIndex:true,workTab:Boolean(homeDirectory),checkpoint,onLoading});
        // The stored list can still identify versions when its refresh is incomplete.
        state.indexDone=refreshIndex || !homeDirectory || freshIndex;
        state.retryIndex=Boolean(homeDirectory&&!freshIndex);
      }
      if(!sumber.includes('sptisi'))return;
      if(rematchArchive){
        const directory=old();
        const reused=freshIndex&&recoverSptForResume(archive,scope,job.meta.opsi,directory,entries);
        if(!reused){state.retryIndex=true;throw recoveryIndexError();}
        for(const item of entries.filter(item=>item.source==='sptisi'&&item.sptResultId===archive.id)){
          previousParts.set(archivedPageKey(item),item);entries.splice(entries.indexOf(item),1);
        }
        for(const item of directory){
          if(item.sptObservedParts?.some(note=>note.recoveryResultId===archive.id)){
            item.sptObservedParts=item.sptObservedParts.filter(note=>note.recoveryResultId!==archive.id);touch(item);
          }
        }
        (directory[0].sptObservedParts||=[]).push(...reused.observed);touch(directory[0]);
        for(const page of reused.pages)entries.push(previousParts.get(archivedPageKey(page))||page);
        await persist();
        message(reused.pages.length+' halaman SPT dari ZIP cocok dengan daftar Coretax. Bagian yang masih kurang akan dibaca.');
      }
      recordStage('sptisi');
      const {documents}=planSptDetails({wp,period:periode,types:jenisSpt,items:entries,strictReceipts:true,
        allowLinkedRows:Boolean(homeDirectory)&&state.indexDone});
      const chosen=documents.filter(doc=>{
        if(retry?.versions.has(doc.key))return true;
        return (!retry||retry.index)&&(archive||chosenDocument(selection,doc));
      });
      const viewRows=homeDirectory&&state.indexDone?[...completeSubmittedDirectory(old(),wp)].filter(entry=>
        entry.previewBinding.route===route&&sameScope(entry.previewBinding.scope,scope)).flatMap(entry=>
        rowsOf(entry.page).map((row,i)=>({row,url:entry.sptViewLinks?.[i],pageNumber:entry.proof.nomorHalamanSumber}))):[];
      const viewRowsByVersion=groupSptIndexRows(wp,viewRows),rowHashes=new Map();
      if((freshIndex||retry&&viewRows.length)&&!reread){
        await Promise.all(chosen.map(async doc=>{
          const matches=viewRowsByVersion.get(doc.key);
          if(matches?.length!==1)return;
          const [{row,url}]=matches;
          rowHashes.set(doc.key,await sha256(JSON.stringify([submittedRowKey(row),url??''])));
        }));
      }
      const retryOnly=hasPendingSptRetry(job);
      const savedMainForms=new Set(retryOnly?entries.filter(entry=>entry.source==='sptisi'&&entry.spt==='VAT_VATR'&&
        entry.detailProof?.part==='induk'&&hasVatSummaryValues(rowsOf(entry.page)))
        .map(entry=>entry.detailProof.docKey):[]);
      let completeReused=0,inspectedReused=0;
      const docs=chosen.filter(doc=>{
        if(!reuse||reread||state.sptRetry?.[doc.key]?.length)return true;
        if(matchesCompletedSptVersion(doc,state.completedSpt?.[doc.key])){completeReused++;return false;}
        if(savedMainForms.has(doc.key)&&matchesInspectedSptVersion(doc,state.inspectedSpt?.[doc.key],rowHashes.get(doc.key))){
          inspectedReused++;return false;
        }
        return true;
      });
      state.sptDeferred=[];
      if(completeReused)message(completeReused+' versi SPT memakai hasil lengkap dari tarikan tersimpan.');
      if(inspectedReused)message(inspectedReused+' versi SPT memakai lampiran lengkap dan cuplikan induk dari tarikan tersimpan.');
      if(!docs.length)return;
      const reuseVatSummary=doc=>Boolean(retry&&savedMainForms.has(doc.key)&&
        doc.parts.find(part=>part.name==='induk')?.status!=='ready'&&!state.sptRetry?.[doc.key]?.includes('induk'));
      const parts=new Map(docs.map(doc=>[doc.key,new Set(reread?[]:doc.parts.filter(part=>
        part.status==='ready'||part.name==='induk'&&reuseVatSummary(doc)
      ).filter(part=>!state.sptRetry?.[doc.key]?.includes(part.name)).map(part=>part.name))]));
      const reopenWorkTab=homeDirectory?async({tabId,expectedUrl},check)=>{
        if(tabId!==home.id)
          throw Object.assign(Error('Tab kerja SPT berubah sebelum daftar dapat dibuka kembali.'),{code:'SCOPE'});
        status.textContent='Membuka kembali daftar SPT untuk melanjutkan versi berikutnya…';
        return toDirectory([expectedUrl],check);
      }:undefined;
      const retries=homeDirectory?(state.sptRetry??={}):null;
      const result=await collectVersions({tab,wp,bounds:periode,docs,parts,limit:homeDirectory&&!selection.customPartLimit?Infinity:selection.limit,indexLimit:homeDirectory?Infinity:selection.indexLimit,checkpoint,stopCheckpoint:homeDirectory?stopCheckpoint:undefined,status,allowLinkedReturn:Boolean(homeDirectory),sameTab:true,viewRowsByVersion,showProgress:true,
        onDeferred:note=>state.sptDeferred.push(note),
        reopenWorkTab,onComplete:reread?undefined:async(doc,proof)=>{
          (state.completedSpt ||= {})[doc.key]=proof;
          await persist();
        },createSink:doc=>{
          const sink=sptPageSink(doc,wp,scope.period,status,{items:entries,append,assignment:scope,
            reusePrefix:reuse&&!reread,reuseVatSummary:reuseVatSummary(doc),touch});
          const retry=new Set(retries?.[doc.key]||[]);
          function saveRetry(){
            if(!retries)return;
            if(retry.size)retries[doc.key]=[...retry];
            else delete retries[doc.key];
          }
          return {...sink,onSections(sections,identity){
            // An empty part marks a form that still needs to be opened and verified.
            if(identity)retry.delete('');
            sink.onSections(sections,identity);
          },onIssue(section,error){
            if(section.part&&['SPT_PART_TIMEOUT','SPT_PAGE_TIMEOUT','SPT_PAGE_UNAVAILABLE'].includes(error.code)){
              retry.add(section.part);
              saveRetry();
            }
            sink.onIssue(section,error);
          },finish(error){
            const output=sink.finish(error);
            if(['SPT_LOAD_TIMEOUT','SPT_UNVERIFIED','SPT_ACTION_UNAVAILABLE'].includes(error?.code))retry.add('');
            for(const part of output.covered)retry.delete(part);
            saveRetry();
            const rowHash=rowHashes.get(doc.key);
            if(rowHash&&output.inspection&&!retry.size)(state.inspectedSpt??={})[doc.key]={...output.inspection,rowHash};
            else if(state.inspectedSpt)delete state.inspectedSpt[doc.key];
            return output;
          },onPage:async data=>{
            await checkpoint();
            const label=doc.period+' · pembetulan '+doc.revision+' · ';
            status.textContent=label+data.label+' · menyimpan halaman '+data.page+'…';
            const saved=sink.onPage(data);
            if(saved.needsPersist)await persist();
            const range=data.range;
            const visible=range?' · baris '+range.first+(range.first===range.last?'':'–'+range.last)+' dari '+range.total:'';
            showCaptureStatus(status,label+saved.text+visible);
          }};
        }});
      if(result.problem?.code==='IDENTITY' && homeDirectory)await checkpoint(true);
      if(result.problem&&['IDENTITY','STOP','SCOPE','HOME_ACCOUNT'].includes(result.problem.code))throw result.problem;
      await checkpoint();
    }).catch(error=>{
      if(!homeDirectory||error.code||state.indexProgress?.pages?.length)throw error;
      if(rematchArchive&&state.retryIndex)throw recoveryIndexError();
      const note='SPT · '+sptErrorText(error);
      if(state.retryIndex)state.indexRetryNote=note;
      state.issues.push(note);
    });
  }
  try{
    let other=[];
    if(pendingOther && !preferSpt)other=await readOtherSources();
    try{await readSubmittedSources();}
    catch(error){if(error.code!=='RECOVERY_INDEX')throw error;}
    if(pendingOther && preferSpt)other=await readOtherSources();
    if(homeDirectory&&hasPendingCaptureRetry(job)){
      const versions=new Set(Object.keys(state.sptRetry||{}));
      for(const note of state.sptDeferred||[])for(const version of note.versiSpt||[])
        versions.add(JSON.stringify([wp,version.jenis,version.masa,version.pembetulan]));
      await checkpoint();
      recordStage('ulangSumber');
      message('Mencoba ulang sekali sumber yang belum selesai.');
      await persist();
      if(other.length)await readOtherSources(other,true);
      await readSubmittedSources({index:state.retryIndex===true,versions});
    }
    if(homeDirectory){recordStage('kembali');await toHome();}
    else await checkpoint(true);
  }catch(error){
    if(error.code==='STOP'&&homeDirectory){
      recordStage('kembali');
      try{await toHome(stopCheckpoint);}
      catch{error.resumeHomeNeeded=true;}
    }
    throw error;
  }
  for(const id of sumber){
    if(supportedSources.includes(id)||entries.some(e=>e.source===id))continue;
    state.issues.push(sources[id]+' belum tersedia dalam hasil pembacaan untuk WP dan periode ini.');
  }
  job.liveChecks=[...new Set(state.issues)].map(pesan=>({tingkat:'SEDANG',kode:'SUMBER-TARIKAN',pesan}));
  if(state.fromHome&&!state.homeAccountFingerprint)job.liveChecks.push({tingkat:'INFO',kode:'AKUN',pesan:'Nama penarik diisi pada penugasan. Identitas akun pada beranda belum dapat dibaca.'});
  return homeDirectory?home:null;
}
async function run(resume,{queueOnly=false,savedOnly=false,direct=false}={}) {
  if (busy || paging || autoSpt || batch.active || otherSources.active) return;
  await navigator.locks.request('scv2-capture-job',{ifAvailable:true},async lock => {
    if (!lock) throw new Error('Tarikan sedang berjalan pada tab penarik lainnya.');
    if (busy || paging || autoSpt || batch.active || otherSources.active) return;
    busy = true; paused = false; stop = false;
    taskProgress.start('Menyiapkan tarikan');
    try {
      renderQueue();
      await refresh();
      let job,plan;
      if (resume) {
        job=stored.find(r=>r.kind==='job' && r.id===resume.id && r.runId===resume.runId);
        plan=job && pendingPlans(job).find(p=>p.wp===resume.wp);
        if(!plan) throw Error('Tarikan ini sudah diselesaikan atau dihapus pada tab lain.');
      } else {
        const prepared=prepare({allowEmpty:!queueOnly}),scope=previewScope(),selection=structuredClone(captureSelection());
        if(!checked('sources').length)throw Error('Pilih sedikitnya satu sumber data.');
        if(direct&&prepared.inPeriod.some(entry=>entry.source!=='tabelumum'))
          throw Error('Ada sumber pilihan di antrean manual. Pilih Kemas isi antrean untuk menyimpan cuplikannya atau Tarik lewat halaman Coretax untuk meneruskan pembacaan.');
        const previewLimit=Number(val('preview-index-limit'));
        if(!queueOnly){
          validateSptPartLimit(selection.limit);
          if([selection.indexLimit,previewLimit].some(n=>!Number.isInteger(n)||n<1||n>100))
            throw Error('Pilih batas 1–100 halaman untuk daftar SPT.');
        }
        plan={wp:scope.wp,entries:structuredClone(prepared.inPeriod)};
        if(stored.some(r=>r.kind==='job' && pendingPlans(r).some(p=>p.wp===plan.wp))) throw Error('Ada tarikan tersimpan untuk NPWP ini. Pilih Lanjutkan pada tarikan tersebut.');
        const id=crypto.randomUUID();
        job={id,runId:id,kind:'job',plan,meta:{...prepared.meta,periode:scope.period,opsi:{...prepared.meta.opsi,
          periode:{from:{y:Number(val('year-start')),m:Number(val('month-start'))},to:{y:Number(val('year-end')),m:Number(val('month-end'))}}}},
          acquisition:{scope,selection,previewLimit,issues:[],complete:queueOnly,...(direct?{direct:true}:{})}};
      }
      const checkpoint=vault.jobCheckpoint(job,{saved:Boolean(resume),details:{jumlahWP:1,penarik:job.meta.penarik.nama,
        dasar:job.meta.penugasan.nomor,npwp:plan.wp}});
      const persist=async()=>{
        if(!plan.entries.length&&!job.acquisition?.indexProgress?.pages.length)return;
        await checkpoint.persist();
      };
      let packagingSession=null;
      let acquisitionHome=null;
      if(job.acquisition){
        checkJobAssignment(job);
        if(!savedOnly&&(!job.acquisition.complete||hasPendingCaptureRetry(job))){
          const timing=startTiming();
          timing.record.status='Belum tercatat selesai';
          (job.acquisition.pembacaanCoretax ||= []).push(timing.record);
          try{
            acquisitionHome=await acquireJob(job,{persist,touch:checkpoint.touch,recordStage:timing.stage},Boolean(resume));
            timing.finish().status=hasPendingCaptureRetry(job)?'Sebagian':'Selesai';
          }catch(error){
            timing.finish().status=error.code==='STOP'?'Dihentikan':'Gagal';
            await persist();
            if(error.code==='STOP'){
              $('status').textContent=checkpoint.saved?'Pembacaan dihentikan. Kemajuan tersimpan dan dapat dilanjutkan.':'Pembacaan dihentikan sebelum ada sumber yang tersimpan.';
              if(error.resumeHomeNeeded&&checkpoint.saved)$('status').textContent+=' Buka kembali beranda Coretax dengan akun penugasan.';
              return;
            }
            $('status').textContent=sptErrorText(error);
            throw error;
          }
        }
        const selected=plan.entries.filter(e=>job.meta.opsi.sumber.includes(e.source));
        if(!selected.length){
          $('status').textContent='Tarikan berhenti sebelum ada berkas yang tersimpan.';
          throw Error(job.acquisition.fromHome?
            (job.acquisition.issues.join(' ')||'Sumber pilihan belum menghasilkan data yang dapat diverifikasi di Coretax.'):
            'Tambahkan tabel atau berkas yang sesuai dengan WP, periode, dan sumber terpilih.');
        }
        if(!selected.some(e=>e.directKey||selectSptListRows(e,job.meta.opsi.jenisSpt)))throw Error('Tidak ada baris untuk jenis SPT terpilih.');
        if(!savedOnly){job.acquisition.complete=!hasPendingCaptureRetry(job);await persist();}
        if(!savedOnly && job.acquisition.fromHome && job.acquisition.homeAccountFingerprint){
          const home=acquisitionHome||await findHomeTab();
          if(!home)throw Error('Buka beranda Coretax dengan akun penugasan untuk melanjutkan tarikan.');
          packagingSession=await watchHomeAccount({ext,homeTabId:home.id,expectedFingerprint:job.acquisition.homeAccountFingerprint});
        }
      }
      const retryPending=!savedOnly&&hasPendingCaptureRetry(job);
      const penyiapanHasil=startTiming();
      jobButtons();
      const seen = new Set(), ledgerCopies=new Map(), ledgerNotes=new Map(), grouped = new Map(), sections=new Map(), checks=[...(job.liveChecks||[])],indexReports=new Set();
      const directRegistration=new Map();
      for(const note of new Set(job.acquisition?.sptDeferred||[])){
        const deferred=typeof note==='string'?{pesan:note}:note;
        checks.push({tingkat:'SEDANG',kode:'ANTREAN-SPT',...deferred});
      }
      if(savedOnly){
        checks.push({tingkat:'TINGGI',kode:'TARIKAN-SEBAGIAN',pesan:'Tarikan belum selesai. Paket ini hanya berisi data yang sudah terbaca dan diperiksa. Lanjutkan dari tarikan tersimpan untuk mengambil sumber yang masih kurang.'});
        for(const pesan of new Set(job.acquisition.issues||[]))checks.push({tingkat:'SEDANG',kode:'SUMBER-TARIKAN',pesan});
      }
      if(retryPending)checks.push({tingkat:'TINGGI',kode:'TARIKAN-SEBAGIAN',
        pesan:'Sebagian sumber masih perlu dilengkapi. Pilih Lanjutkan NPWP pada tarikan tersimpan.'});
      const selectedEntries=plan.entries.filter(queued=>!job.meta.opsi.sumber || job.meta.opsi.sumber.includes(queued.source));
      taskProgress.start('Menyiapkan paket');
      taskProgress.update(0,selectedEntries.length,'bagian antrean');
      $('status').textContent='Memeriksa data sebelum menyimpan paket…';
      let nextProgress=performance.now()+32;
      for (const [index,queued] of selectedEntries.entries()) {
        if(performance.now()>=nextProgress){
          taskProgress.update(index,selectedEntries.length,'bagian antrean');
          await sleep(0);
          nextProgress=performance.now()+32;
        }
        while (paused && !stop) {checkJobAssignment(job);await sleep(100);}
        if(stop) break;
        checkJobAssignment(job);
        if(queued.wp!==plan.wp) throw Error('Antrean tersimpan memuat sumber untuk WP yang berbeda.');
        if(queued.directKey){
          if(queued.directRequest.section){
            if(!directRegistration.has(queued.source))directRegistration.set(queued.source,[]);
            directRegistration.get(queued.source).push(queued);
            continue;
          }
          const entry=formatDirectEntry(queued,job.meta.opsi.jenisSpt);
          if(entry)grouped.set(entry.path,entry);
          continue;
        }
        if(queued.source==='bb' || queued.source==='bbtotal'){
          checkIdentity(rowsOf(queued.page),plan.wp);checkLedgerScope(queued,queued.page);
        }
        const source=selectLedgerRows(selectSptListRows(queued,queued.spt?[queued.spt]:job.meta.opsi.jenisSpt || forms.map(([code])=>code)),job.meta.opsi.bbBatal);
        const indexReport=queued.proof?.daftarPratinjau;
        if(indexReport && !indexReports.has(indexReport.id)){
          checks.push({tingkat:indexReport.note || indexReport.filtered?'SEDANG':'INFO',kode:'DAFTAR-SPT-PRATINJAU',pesan:describeSubmitted(indexReport)});
          indexReports.add(indexReport.id);
        }
        for(const note of queued.sptAutoChecks || [])if(job.meta.opsi.jenisSpt?.includes(note.type))
          checks.push({tingkat:'SEDANG',kode:'SPT-TAMPILAN',pesan:note.pesan,...(note.konteksSpt?{konteksSpt:note.konteksSpt}:{})});
        if(!source) continue;
        if(source.proof?.dariBeranda)verifyHomeRowOwners(rowsOf(source.page),{source:source.source,wp:plan.wp});
        else checkIdentity(rowsOf(source.page),plan.wp);
        const sptTracked=stageSptSource(sections,source,plan.wp);
        let ledgerKey;
        if(source.ledgerSelection){
          const selection=source.ledgerSelection;
          const insufficient=selection.cakupanOpsi!=='sesuai' && (selection.jenis==='total' || selection.ikutkanBatal || selection.filterPembatalanSumber==='batal');
          if(selection.tidakDiketahui || selection.konflikStatus || insufficient || selection.filterLainPadaSumber){
            const note=selection.jenis==='total'?'Periksa filter sumber total pembanding buku besar.':
              'Periksa status pembatalan dan filter pada rincian sumber buku besar.';
            ledgerNotes.set(note,{tingkat:'SEDANG',kode:'BUKU-BESAR-FILTER',pesan:note});
          }
          if(job.meta.opsi.lewatiDuplikat){
            const contents=rowsOf(source.page).map(r=>Object.entries(r||{}).sort(([a],[b])=>a<b?-1:a>b?1:0));
            ledgerKey=await vault.digest(JSON.stringify([packagePath(source),contents,source.page.IsSuccessful ?? null,source.page.Errors ?? null]));
          }
        }else if(!sptTracked) {
          const observed=source.proof?.dariBeranda;
          const key=await vault.digest(JSON.stringify([source.source,source.spt,source.detailProof?.docKey,source.detailProof?.part,
            ...(observed?[packagePath(source),observed.bagian]:[]),
            ...(source.proof?.daftarPratinjau?[source.proof.rentangDaftar??source.proof.nomorHalamanSumber??null]:[]),source.page]));
          if(seen.has(key) && job.meta.opsi.lewatiDuplikat) continue;
          seen.add(key);
        }
        const reported=source.ledgerSelection?.totalDilaporkanSumber ?? source.sptSelection?.totalDilaporkanSumber ?? source.total;
        const received=source.ledgerSelection?.barisSumber ?? source.sptSelection?.barisSumber ?? source.rows;
        if(reported!=null && reported!==received) {
          const issue={tingkat:'TINGGI',pesan:sources[source.source]+' melaporkan '+reported+' baris. Yang diterima '+received+'.'};
          checks.push(issue); message(plan.wp+' · '+issue.pesan,true);
        }
        if(!sptTracked){
          const previous=ledgerCopies.get(ledgerKey);
          if(previous){
            (previous.entry.cap.sumberSalinanIdentik ||= []).push({halamanAsal:previous.page,asal:source.name,metode:source.origin,pemilihanBukuBesar:source.ledgerSelection});
            continue;
          }
          const entry=appendPackageEntry(grouped,source,plan.wp);
          if(ledgerKey)ledgerCopies.set(ledgerKey,{entry,page:entry.pages.length});
          if(source.source==='sptdaftar' && source.sptObservedParts?.length){
            const observations=source.sptObservedParts.filter(n=>job.meta.opsi.jenisSpt.includes(n.cap.konteks.spt.jenis));
            if(observations.length)(entry.cap.bagianSptTeramati ||= []).push(...observations);
          }
        }
      }
      if(stop) {
        await vault.save([],'Tarikan dihentikan',{npwp:plan.wp});
        $('status').textContent='Antrean NPWP '+plan.wp+' tersimpan dan dapat dilanjutkan.'; return;
      }
      checkJobAssignment(job);
      taskProgress.update(selectedEntries.length,selectedEntries.length,'bagian antrean');
      $('status').textContent='Menyimpan hasil tarikan…';
      checks.push(...ledgerNotes.values());
      for(const parts of directRegistration.values()){
        const entry=mergeDirectRegistration(parts,job.meta.opsi.jenisSpt);
        if(entry)grouped.set(entry.path,entry);
      }
      finishSptSources(sections,grouped,checks,job.meta.opsi.lewatiDuplikat);
      if(!job.acquisition?.direct)checks.push(...remainingSptChecks(plan.entries,plan.wp,job.meta.opsi));
      if(plan.entries.some(e=>e.sptLegacyNotes))checks.push({tingkat:'INFO',kode:'SPT-CATATAN-LAMA',
        pesan:'Hasil sebelumnya memuat catatan pengambilan SPT tanpa identitas bagian terstruktur. Periksa catatan pada hasil semula.'});
      if(!grouped.size)throw Error('Antrean ini tidak memuat baris untuk jenis SPT yang dipilih. Ambil kembali daftar dengan pilihan jenis yang sesuai.');
      const entries=[...grouped.values()], name=job.acquisition?.direct?
        (plan.entries.find(entry=>entry.directKey&&entry.name)?.name||''):taxpayerName(plan.entries);
      for(const entry of entries){
        finishOpenTable(entry);
        if(entry.cap.sumber!=='bbtotal')await finishHomeTable(entry);
      }
      for(const entry of entries.filter(entry=>entry.cap.sumber==='bbtotal'))
        await finishHomeTable(entry,grouped.get(entry.cap.konteks.totalOf));
      const remaining=pendingPlans(job).filter(p=>p!==plan);
      const pendingUpdate=remaining.length ? {id:job.id,value:{...job,plans:remaining,cursor:0}} : {id:job.id,remove:true};
      await packagingSession?.checkpoint(true);
      const timing=job.acquisition?.pembacaanCoretax;
      const eksekusi=job.acquisition?.fromHome&&timing?.length?
        {pembacaanCoretax:timing,penyiapanHasil:penyiapanHasil.finish()}:null;
      const chosenMeta=metaForSelection(job.meta,plan.entries),unavailable=job.acquisition?.unavailableSources??[];
      const meta={...chosenMeta,wp:{npwp:plan.wp,...(name?{nama:name}:{})},
        dibuat:new Date().toISOString(),cek:checks,...(eksekusi?{eksekusi}:{}),
        ...(unavailable.length?{gagal:[...(chosenMeta.gagal??[]),...unavailable]}:{})};
      const writes=[{id:crypto.randomUUID(),value:{kind:'result',meta,entries,...(retryPending?{retryOf:job.id}:{})}}];
      if(!savedOnly&&!retryPending)writes.push(pendingUpdate);
      const audit=savedOnly?'Simpan hasil sementara':retryPending?'Tarikan WP sebagian':'Tarikan WP';
      await vault.save(writes,audit,{npwp:plan.wp,berkas:entries.length,dasar:meta.penugasan.nomor,penarik:meta.penarik.nama});
      if(savedOnly){
        $('status').textContent=entries.length+' berkas sementara disimpan. Tarikan tersimpan bisa dilanjutkan.';
        message($('status').textContent);
        return;
      }
      const completed=new Set(plan.entries.filter(e=>e.directKey||selectSptListRows(e,job.meta.opsi.jenisSpt||forms.map(([code])=>code))).map(e=>e.id));
      for(let index=queue.length-1;index>=0;index--) {
        if(completed.has(queue[index].id)) queue.splice(index,1);
      }
      $('preview-box').replaceChildren();
      sptSelection=null;
      const {missing}=captureSourceFiles(job.meta.opsi,entries);
      $('status').textContent=(retryPending||unavailable.length?'Hasil sebagian tersimpan untuk NPWP ':'Tarikan selesai untuk NPWP ')+plan.wp+' · '+entries.length+' berkas tersimpan.'+
        (retryPending?' Pilih Lanjutkan NPWP untuk melengkapi sumber yang masih tertunda.':'')+
        (unavailable.length?' '+unavailable.length+' laporan belum dapat diperiksa. Lihat catatan hasil.':'')+
        (missing.length?' Sumber yang belum menghasilkan berkas: '+missing.join(', ')+'.':'');
      for(const issue of job.liveChecks||[])if(issue.tingkat!=='INFO')message(issue.pesan,true);
      message($('status').textContent);
    } finally { taskProgress.hide(); busy = false; renderQueue(); await refresh(); }
  });
}
function download(blob,name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}
async function exportResult(rec,pass) {
  const blob = await createPackage({...rec,password:pass});
  const hash = await sha256(blob);
  download(blob,'CoretaxV2_'+rec.meta.wp.npwp+'_'+rec.meta.dibuat.slice(0,10)+(pass ? '.sedotax' : '.zip'));
  await vault.save([],'Unduh paket',{npwp:rec.meta.wp.npwp,sha256:hash});
  message('SHA-256 paket · '+hash);
}
function chooseExport(rec) {
  $('package-pass').value = ''; $('package-repeat').value = ''; $('package-error').textContent = '';
  const dialog = $('package-dialog');
  dialog.querySelector('form').onsubmit = e => {
    if (e.submitter?.value !== 'ok') return;
    const pass = $('package-pass').value;
    if ((pass && pass.length < 10) || pass !== $('package-repeat').value) {
      e.preventDefault(); $('package-error').textContent = 'Gunakan minimal 10 karakter dan ulangi kata sandi yang sama.'; return;
    }
    $('package-pass').value = ''; $('package-repeat').value = '';
    exportResult(rec,pass).catch(err => message(err.message,true));
  };
  dialog.showModal();
}
async function openAnalysis(rec) {
  const id = crypto.randomUUID(), target = 'analisis/index.html?paket='+id;
  await putHandoff(id,await createPackage(rec));
  try {
    if (ext) { await ext.alarms.create('scv2-handoff-'+id,{delayInMinutes:11}); await ext.tabs.create({url:ext.runtime.getURL(target)}); }
    else location.assign(target);
  } catch (e) { await putHandoff(id,null); throw e; }
}
const resultColumns=['NPWP','Nama WP','Periode','Waktu simpan','Berkas data','Baris tersimpan','Catatan pemeriksaan','Tindakan'];
function captureSourceFiles(options,entries){
  const requested=new Set(Array.isArray(options?.sumber)?options.sumber.filter(id=>typeof id==='string'&&id):[]);
  const present=new Set(entries.map(entry=>entry.cap?.sumber));
  const missing=[...requested].filter(id=>!present.has(id)).map(id=>Object.hasOwn(sources,id)?sources[id]:id);
  return {requested:requested.size,missing};
}
function resultRow(body,rec,remove) {
  const controls=document.createElement('div');controls.className='result-actions';
  const open=button('Buka di Analisis',()=>openAnalysis(rec));open.classList.add('primary');
  controls.append(open,button('Unduh paket',()=>chooseExport(rec)));
  if(remove)controls.append(remove);
  const actions=document.createElement('div');
  if(rec.retryOf){
    const status=document.createElement('p');status.className='result-status';status.textContent='Hasil sebagian';
    actions.append(status);
  }
  actions.append(controls);
  let notes=Array.isArray(rec.meta.cek)?'Tidak ada catatan':'Belum tercatat';
  if(rec.meta.cek?.length){
    notes=disclosure(rec.meta.cek.length+' catatan');
    const list=document.createElement('ul');
    for(const check of rec.meta.cek){
      const item=document.createElement('li');item.textContent=[check.tingkat,check.pesan].filter(Boolean).join(' · ');list.append(item);
    }
    notes.append(list);
  }
  const coverage=captureSourceFiles(rec.meta.opsi,rec.entries);
  if(coverage.missing.length){
    const panel=disclosure(coverage.missing.length+' dari '+coverage.requested+' sumber tanpa berkas');
    const list=document.createElement('ul');
    for(const label of coverage.missing){
      const item=document.createElement('li');item.textContent=label;list.append(item);
    }
    panel.append(list);
    const cell=document.createElement('div');cell.append(panel);
    if(rec.meta.cek?.length)cell.append(notes);
    notes=cell;
  }
  const count=rec.entries.every(e=>Number.isSafeInteger(e.cap?.baris) && e.cap.baris>=0)
    ? rec.entries.reduce((sum,e)=>sum+e.cap.baris,0) : null;
  captureRow(body,[rec.meta.wp.npwp,rec.meta.wp.nama || null,rec.meta.periode,formatDate(rec.when),rec.entries.length,count,notes,actions]);
}
function restoreAssignment(record){
  if(busy||paging||autoSpt||batch.active||otherSources.active)throw Error('Tunggu pembacaan yang sedang berjalan.');
  const {scope}=record.acquisition,opts=record.meta.opsi;
  if(queue.some(e=>e.wp!==scope.wp||e.previewBinding&&!sameScope(e.previewBinding.scope,scope)||e.sptAssignment&&!sameSptAssignment(e.sptAssignment,scope)))
    throw Error('Antrean aktif berbeda dari penugasan tersimpan. Selesaikan atau keluarkan sumber di antrean dahulu.');
  for(const key of ['role','basis','officer','nip','letter','date'])$(key).value=scope[key];
  $('ids').value=scope.wp;
  for(const [field,k] of [['start','from'],['end','to']]){
    $('year-'+field).value=String(opts.periode[k].y);$('month-'+field).value=String(opts.periode[k].m).padStart(2,'0');
  }
  for(const [id,allowed] of [['sources',opts.sumber],['forms',opts.jenisSpt]]){
    for(const input of $(id).querySelectorAll('input'))input.checked=allowed.includes(input.value);
  }
  $('dedupe').checked=opts.lewatiDuplikat;$('ledger-cancel').checked=Boolean(opts.bbBatal);
  $('consent').checked=false;$('preview-save').checked=false;sptSelection=null;
  idsChanged();sourceChanged();
  $('status').textContent='Penugasan dan pilihan tarikan tersimpan sudah dimuat. Periksa kembali dan centang pernyataan kerahasiaan sebelum melanjutkan.';
}
let recoveryCandidate;
async function inspectRecoveryZip(){
  const file=$('recovery-package').files[0],status=$('recovery-status'),save=$('recovery-save');
  recoveryCandidate=null;save.disabled=true;
  if(!file){status.textContent='';return;}
  status.textContent='Memeriksa ZIP dan penugasannya…';
  try{
    const candidate=await readZipRecovery(file,readCaptureId(val('ids')));
    const {job}=candidate,{scope}=job.acquisition,opts=job.meta.opsi;
    if(file!==$('recovery-package').files[0])return;
    const allowed=(id,value)=>[...$(id).options].some(option=>option.value===String(value));
    if(!allowed('role',scope.role)||!allowed('basis',scope.basis)||
       !allowed('year-start',opts.periode.from.y)||!allowed('year-end',opts.periode.to.y))
      throw Error('Peran, dasar penugasan, atau tahun di ZIP tidak tersedia pada formulir ini.');
    recoveryCandidate={...candidate,file};save.disabled=false;
    status.textContent='NPWP '+scope.wp+' · '+scope.period+' · '+opts.sumber.length+' sumber · '+opts.jenisSpt.length+
      ' jenis SPT. Simpan antrean untuk melanjutkan setelah login di Coretax.';
  }catch(error){
    if(file===$('recovery-package').files[0])status.textContent=error.message;
  }
}
async function saveRecoveryZip(){
  const candidate=recoveryCandidate,status=$('recovery-status'),picker=$('recovery-package'),save=$('recovery-save');
  if(!candidate||picker.files[0]!==candidate.file)return;
  picker.disabled=save.disabled=true;
  try{
    await navigator.locks.request('scv2-capture-job',{ifAvailable:true},async lock=>{
      if(!lock||busy||paging||autoSpt||batch.active||otherSources.active)
        throw Error('Tunggu pembacaan yang sedang berjalan sebelum menyimpan antrean pemulihan.');
      const {job,archive}=candidate,{wp}=job.plan,current=readCaptureId(val('ids'));
      if(current&&current!==wp)throw Error('NPWP dalam ZIP berbeda dari NPWP di formulir.');
      const records=await vault.items();
      if(records.some(record=>record.kind==='job'&&pendingPlans(record).some(plan=>plan.wp===wp)))
        throw Error('Sudah ada antrean tersimpan untuk NPWP ini. Periksa antrean tersebut.');
      await vault.jobCheckpoint(job,{archive,event:'Pulihkan antrean dari ZIP',
        details:{npwp:wp,periode:job.meta.periode,sumber:job.meta.opsi.sumber.length,jenisSpt:job.meta.opsi.jenisSpt.length}}).persist();
      recoveryCandidate=null;picker.value='';
      status.textContent='Antrean pemulihan tersimpan. Gunakan Muat penugasan tersimpan untuk memeriksa pilihan sebelum melanjutkan.';
      await refresh();
    });
  }catch(error){
    status.textContent=error.message;
  }finally{
    picker.disabled=false;save.disabled=!recoveryCandidate;
  }
}
async function refresh() {
  stored = await vault.items();
  renderPreviewRecovery();
  const pending=$('pending-jobs');
  const savedPartialJobs=new Set(stored.filter(r=>r.kind==='result'&&r.retryOf).map(r=>r.retryOf));
  pending.replaceChildren();
  for(const record of stored.filter(r=>r.kind==='job')) {
    for(const plan of pendingPlans(record)) {
      const reference={id:record.id,runId:record.runId,wp:plan.wp};
      const scope=record.acquisition?.zipRecovery
        ? 'Pemulihan ZIP · '+record.meta.periode+' · '+record.meta.opsi.sumber.length+' sumber · '+record.meta.opsi.jenisSpt.length+' jenis SPT'
        : plan.entries.length+' sumber';
      line(pending,'Tarikan tersimpan · NPWP '+plan.wp+' · '+scope,[
        ...(record.acquisition?[button('Muat penugasan tersimpan',()=>restoreAssignment(record))]:[]),
        ...(record.acquisition&&(!record.acquisition.complete||hasPendingCaptureRetry(record))&&plan.entries.length
          ?[button('Simpan hasil sementara',()=>run(reference,{savedOnly:true}))]:[]),
        button('Lanjutkan NPWP '+plan.wp,()=>run(reference)),
        ...(hasPendingCaptureRetry(record)&&savedPartialJobs.has(record.id)?[button('Akhiri antrean',()=>endRetry(reference))]:[])
      ]);
    }
  }
  const results = stored.filter(x => x.kind === 'result').sort((a,b) => b.when-a.when);
  const box = $('results'); box.replaceChildren();
  if (!results.length) {box.textContent='Belum ada hasil penarikan.';jobButtons();return;}
  const groups=new Map();
  for(const record of results) {
    const id=record.meta.wp.npwp;
    if(!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(record);
  }
  const latest=captureTable(box,'Tarikan terakhir per WP',resultColumns);
  for (const [wp,group] of groups) {
    const [rec,...history]=group;
    resultRow(latest,rec,button(history.length?'Hapus riwayat WP':'Hapus',async()=>{
      await withPreviewLock(async()=>{
        if(!confirm('Hapus seluruh '+group.length+' tarikan dan pratinjau tersimpan untuk '+wp+'?'))return;
        const records=await vault.items(),drafts=records.filter(r=>r.kind===previewKind && r.scope.wp===wp);
        await vault.save([...group.map(r=>({id:r.id,remove:true})),...drafts.flatMap(d=>removePreview(d,records))],'Hapus WP',{npwp:wp,jumlah:group.length});await refresh();
      });
    }));
    if(history.length) {
      const detail=disclosure('Tarikan sebelumnya · '+wp+' ('+history.length+')');box.append(detail);
      const prior=captureTable(detail,'Riwayat untuk NPWP '+wp,resultColumns);
      for(const old of history)resultRow(prior,old);
    }
  }
  jobButtons();
}
async function endRetry(reference){
  await navigator.locks.request('scv2-capture-job',{ifAvailable:true},async lock=>{
    if(!lock)throw Error('Tarikan sedang berjalan di tab penarik lainnya.');
    const records=await vault.items(),job=records.find(r=>r.kind==='job'&&r.id===reference.id&&r.runId===reference.runId);
    if(job?.plan?.wp!==reference.wp||!hasPendingCaptureRetry(job)||!records.some(r=>r.kind==='result'&&r.retryOf===job.id))
      throw Error('Antrean atau hasil sebagian sudah berubah. Periksa hasil tersimpan.');
    if(!confirm('Akhiri antrean NPWP '+reference.wp+'? Paket hasil sebagian tetap tersedia untuk diunduh.'))return;
    await vault.save([{id:job.id,remove:true}],'Akhiri antrean sebagian',{npwp:reference.wp});
    $('status').textContent='Antrean diakhiri. Paket hasil sebagian tetap tersimpan.';
    await refresh();
  });
}
async function secureState(unlocked=false) {
  const config = await vault.settings();
  $('encryption').hidden = !!config.salt; $('lock').hidden = !config.salt;
  $('security').textContent = config.salt ? 'Enkripsi AES-256 aktif. Kata sandi diperlukan setiap kali halaman dibuka.' : 'Simpanan lokal menggunakan penyimpanan browser. Aktifkan enkripsi untuk menguncinya dengan kata sandi.';
  $('preview-save-hint').textContent=config.salt?'Halaman tersimpan mengikuti enkripsi dan masa retensi simpanan lokal.':
    'Halaman yang disetujui tersimpan di Chrome tanpa enkripsi tambahan. Enkripsi dan masa retensi tersedia di Keamanan simpanan.';
  $('retention').value = config.retention;
  const locked = !!config.salt && !unlocked;
  $('unlock-panel').hidden = !locked; $('workspace').hidden = locked;
  if (!locked) await refresh();
}
function init() {
  const y = new Date().getFullYear(), earliest=2021, latest=y+1;
  const years = Array.from({length:Math.max(1,latest-earliest+1)},(_,i) => [String(latest-i),String(latest-i)]);
  const months = Array.from({length:12},(_,i) => [String(i+1).padStart(2,'0'),new Intl.DateTimeFormat('id-ID',{month:'long'}).format(new Date(2000,i,1))]);
  for (const end of ['start','end']) { choices($('month-'+end),months); choices($('year-'+end),years); $('year-'+end).value=String(y-1); }
  $('month-end').value='12';
  forms.forEach(([id,label]) => checkbox($('forms'),id,label,true));
  for (const [group,entries] of catalogue) {
    const div = document.createElement('div'), title = document.createElement('strong');
    div.className='group'; title.textContent=group; div.append(title);
    entries.forEach(([id,label,on=true]) => checkbox(div,id,label,on)); $('sources').append(div);
  }
  const preferenceKey='scv2.capture.preferences';
  const preferenceFields=['role','basis','month-start','month-end','year-start','year-end'];
  let preferences;
  try {preferences=JSON.parse(localStorage.getItem(preferenceKey)||'{}');} catch {preferences={};}
  for(const id of preferenceFields) {
    if([...$(id).options].some(o=>o.value===preferences[id])) $(id).value=preferences[id];
  }
  for(const id of ['sources','forms']) if(Array.isArray(preferences[id])) {
    for(const input of $(id).querySelectorAll('input')) input.checked=preferences[id].includes(input.value);
  }
  if(typeof preferences.dedupe==='boolean') $('dedupe').checked=preferences.dedupe;
  $('ledger-cancel').checked=preferences.bbBatal===true;
  function savePreferences() {
    const prefs=Object.fromEntries(preferenceFields.map(id=>[id,val(id)]));
    localStorage.setItem(preferenceKey,JSON.stringify({...prefs,sources:checked('sources'),forms:checked('forms'),dedupe:$('dedupe').checked,bbBatal:$('ledger-cancel').checked}));
  }
  for(const id of [...preferenceFields,'sources','forms','dedupe','ledger-cancel']) action(id,savePreferences,'change');
  for(const id of ['ids','id-file','role','basis','letter','date','officer','nip','sources','forms','month-start','month-end','year-start','year-end']){
    const event=['ids','letter','date','officer','nip'].includes(id)?'input':'change';
    $(id).addEventListener(event,()=>{
      $('preview-save').checked=false;
      if(['officer','nip','letter','date','role','basis'].includes(id)){$('preview-box').replaceChildren();otherSources?.invalidate();}
      renderPreviewRecovery();
    });
  }
  $('consent').addEventListener('change',()=>{if(!$('consent').checked)$('preview-save').checked=false;});
  action('ids',idsChanged,'input');
  action('recovery-package',inspectRecoveryZip,'change');
  action('recovery-save',saveRecoveryZip);
  action('id-file',async () => {
    const [file]=$('id-file').files; $('id-file').value='';
    if(!file) return;
    const text=await file.text();
    if(queue.length || busy) throw Error('Selesaikan tarikan atau keluarkan semua sumber untuk mengganti NPWP.');
    try {
      const id=readCaptureId(text);
      if(!id) throw Error('Berkas belum memuat NPWP.');
      $('ids').value=id; idsChanged();
    } catch(error) {
      $('ids').value=''; idsChanged(); $('id-status').textContent=error.message; throw error;
    }
  },'change');
  for (const id of ['sources','forms','source']) action(id,sourceChanged,'change');
  for (const id of ['spt','month-start','month-end','year-start','year-end']) action(id,() => {$('scope-ok').checked=false; scopeChanged();},'change');
  action('undated-general',()=>{$('scope-ok').checked=false;scopeChanged();},'change');
  for (const id of ['consent','dedupe','ledger-cancel']) action(id,scopeChanged,'change');
  action('tab',() => {chosenPreviewTab=Number(val('tab'));tables=[]; $('table-pick').hidden=true; $('scope-ok').checked=false;},'change');
  action('recheck',checkTabs); action('open-coretax',() => ext.tabs.create({url:coretax+'/home/id-ID/'}));
  action('list-tables',tableList); action('add-table',addTable); action('source-files',importFiles,'change');
  $('scope-ok').addEventListener('change',()=>{
    $('scope-help').hidden=true;
    $('scope-ok').removeAttribute('aria-invalid');
  });
  $('source-files').addEventListener('click',event=>{
    try{requireSourceConfirmation();}
    catch(error){event.preventDefault();message(error.message,true);}
  });
  batch=batchCollector({ext,origin:coretax,isBusy:()=>Boolean(busy || paging || autoSpt || otherSources?.active),enqueue:addEntry,refresh:scopeChanged,log:message,context:()=>{
    const wp=captureOwner(), range=period();
    requireSourceConfirmation();
    const [from,to]=range.split(' s.d. ');
    return {wp,period:range,from,to,allowed:checked('sources'),types:checked('forms')};
  }});
  action('table',pageOptions,'change'); action('collect-pages',collectPages);
  action('pause-pages',()=>{pagingPaused=!pagingPaused;$('pause-pages').textContent=pagingPaused?'Lanjutkan pembacaan':'Jeda pembacaan';});
  action('stop-pages',()=>{pagingStopped=true;pagingPaused=false;});
  otherSources=openSourcePreview({ext,origin:coretax,box:$('other-preview'),queued:queue,enqueue:addEntry,notice:message,
    context:()=>{
      if(!$('consent').checked || !val('officer') || busy || autoSpt || paging || batch.active)throw Error('Periksa penugasan dan tunggu pembacaan yang sedang berjalan.');
      return {wp:captureOwner(),period:period(),sources:checked('sources'),assignment:['role','basis','letter','date','officer','nip'].map(val)};
    },render:()=>{renderQueue();showPreview();}});
  action('preview',previewSelectedSources); action('start',() => run()); action('start-direct',()=>run(null,{direct:true}));
  action('pack-queue',()=>run(null,{queueOnly:true}));
  action('pause',() => {
    paused=!paused;
    taskProgress.setPaused(paused);
    jobButtons();
    $('status').textContent=paused?'Tarikan dijeda pada batas langkah. Coretax dapat menyelesaikan permintaan yang sudah dikirim.':'Tarikan dilanjutkan.';
  });
  action('stop',() => {stop=true;paused=false;taskProgress.setPaused(false);}); action('problems',renderLog,'change');
  action('encrypt',async () => {
    if (busy) throw new Error('Tunggu tarikan selesai.');
    const pass=$('new-pass').value;
    if(pass !== $('repeat-pass').value) throw new Error('Kata sandi belum sama.');
    await vault.enableEncryption(pass); $('new-pass').value=''; $('repeat-pass').value=''; await secureState(true);
  });
  action('lock',() => {if(busy) throw new Error('Jeda dan hentikan tarikan dahulu.'); vault.lock(); location.reload();});
  $('unlock-form').addEventListener('submit',e => {e.preventDefault(); const pass=$('unlock-pass').value; $('unlock-pass').value=''; vault.unlock(pass).then(() => secureState(true)).catch(err => message(err.message,true));});
  action('save-retention',async () => {await vault.setRetention(Number(val('retention'))); await vault.prune(); await refresh(); message('Masa retensi disimpan.');});
  action('wipe',()=>withPreviewLock(async () => {
    if(!confirm('Hapus semua hasil WP, antrean dan pratinjau tersimpan? Log penarikan akan dipertahankan.')) return;
    const rows=await vault.items(); await vault.save(rows.map(r => ({id:r.id,remove:true})),'Hapus semua WP',{jumlah:rows.length});
    queue.length=0; renderQueue(); await refresh();
  }));
  action('audit',async () => {
    const log=await vault.auditRows();
    const lines=[['Urutan','Waktu','Kegiatan','Rincian','SHA-256','Rantai'],...log.map(r => [r.id,r.when,r.event,JSON.stringify(r.details),r.hash,r.intact?'Utuh':'Putus'])];
    download(new Blob(['\uFEFF'+lines.map(row => row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'Log-penarikan.csv');
  });
  idsChanged(); sourceChanged();
}
init();
Promise.all([checkTabs(),vault.prune().then(() => secureState()),removeExpiredHandoffs()]).catch(err => message(err.message,true));
