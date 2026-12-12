import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launchHomeFixture,home,draft,list,origin,wp,other} from './scraper-home-fixture.mjs';
import {menu,report,url as withholdingReport} from './scraper-home-withholding-fixture.mjs';
import {createPackage,readPackage} from '../extension/archive/package.js';
import {readZip,decodeText} from '../extension/archive/zip.js';
import {appendPackageEntry} from '../extension/app-package-entries.js';
import {finishHomeTable} from '../extension/app-home-coverage.js';
import {forms,reportSource,sources as catalog} from '../extension/app-data.js';
import {reconcileLedgerTotals} from '../extension/analisis/ledger-reconciliation.js';
import {selectLedgerRows} from '../extension/ledger-status.js';
import {ledgerPayments} from '../extension/analisis/temporary-findings-installments.js';

const {ctx,routes,blocked,visited,pendingResources,close}=await launchHomeFixture();
const id=list.split('/').at(-1);
const route=(module,page)=>origin+'/'+module+'/id-ID/'+page+'/'+id;
const profile=route('registration','general-information'),address=route('registration','address');
const place=route('registration','place-of-business-activity'),archive=route('returnsheets','archieved-returnsheets');
const ledger=route('accounting','balancesheet');
const link=(name,url)=>'<li><a href="'+url+'">'+name+'</a></li>';
const grid=(key,value)=>'<div class="grid ct-center-label"><div class="col-4"><span class="ct-label">'+key+'</span></div><div class="col-8 d-flex">: '+value+'</div></div>';
const table=(cols,body,pager='')=>'<div class="p-datatable"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>'+pager+'</div>';
const row=(...values)=>'<tr>'+values.map(s=>'<td>'+s+'</td>').join('')+'</tr>';
const count=(n)=>'<span class="p-paginator-current">Menampilkan 1 sampai '+n+' dari '+n+' baris</span>';
const archivedCols=['Jenis SPT','Masa Pajak','Nomor SPT'];
const ledgerCols=['Tanggal Posting','Jumlah','Nomor Transaksi','Tanggal Transaksi','Masa Pajak'];
const paymentCols=['Jenis Pencatatan','KAP','KJS','Referensi','Dibatalkan','Mata Uang'];
const paymentRow=(...values)=>row(...values,'Pembayaran','411126','100','BPN-'+values[2],'false','IDR');
const ledgerOptions=[['Januari 2025','TX-JAN'],['Januari - Desember 2025','TX-TAHUN'],['Maret - Juli 2025','TX-KHUSUS']];
const picker='<div class="p-dropdown"><input role="combobox" readonly placeholder="Pilih Masa Pajak"><span class="p-dropdown-label">Pilih Masa Pajak</span>'+
  '<button class="p-dropdown-trigger" onclick="const panel=document.querySelector(\'#period-panel\');if(panel.hidden){setTimeout(()=>panel.hidden=false,350)}else{panel.hidden=true}">▾</button></div>';
try{
  routes.set(list,routes.get(list).replace('</ul>',link('Informasi Umum Wajib Pajak',profile)+link('Archieved Return Sheets',archive)+'</ul>'));
  const taxTypes=route('registration','tax-types');
  const status=['Pendaftaran Tertunda','Terdaftar untuk Jenis Pajak Berikut','Permohonan yang Ditolak untuk Jenis Pajak Berikut','Penarikan selama Proses Permintaan untuk Jenis Pajak Berikut','Tidak Terdaftar untuk Jenis Pajak Berikut'];
  const sections=[
    ['pihak','Pihak Terkait','related-parties',['NIK / NPWP Orang','Nama PJ','Jenis Orang Terkait'],[other,'Fiktif','Pengurus']],
    ['klu','Klasifikasi Lapangan Usaha (KLU)','economic-code',['Kode KLU','Deskripsi TKU','Tanggal Mulai'],['00000','Usaha fiktif','2024-01-01']],
    ['nomorlain','Nomor Identifikasi Eksternal','external-identification-number',['Tipe','Nomor Identifikasi','Tanggal Mulai'],['Lain','ID-UJI','2024-01-01']],
    ['pbb','Objek Pajak PBB P5L','land-and-building-tax-objects',['NOP','Nama Objek Pajak','Sektor','Luas Objek Pajak'],[]],
    ['dokumen','Dokumen','documents',['NOMOR DOKUMEN','TANGGAL DOKUMEN','JUDUL DOKUMEN','JENIS DOKUMEN'],['UJI','2025-01-02','Berkas Contoh','Contoh']]
  ];
  for(const [,,path,cols,values] of sections)routes.set(route('registration',path),table(cols,
    values.length?row(...values):'<tr><td colspan="4">Tidak ada data</td></tr>',values.length?count(1):''));
  routes.set(taxTypes,'<style>reg-tax-type-grid,ui-grid{display:block}</style><reg-tax-type-grid>'+status.map((label,i)=>'<h3>'+label+'</h3><ui-grid>'+
    table(['Jenis Pajak','Tanggal Pendaftaran','Tanggal Permohonan'],row('Contoh '+i,'2024-01-02','2024-01-01'),count(1))+'</ui-grid>').join('')+'</reg-tax-type-grid>');
  routes.set(profile,'<main>'+grid('Nama','Badan Simulasi')+grid('Nomor Pokok Wajib Pajak',wp)+grid('Login Terakhir / Aktif','4 Januari 2025')+'</main><ul>'+
    link('Alamat',address)+link('Tempat Kegiatan Usaha/Sub Unit',place)+link('Jenis Pajak',taxTypes)+
    sections.map(([,label,path])=>link(label,route('registration',path))).join('')+'</ul>'+
    '<button role="tab" aria-selected="false" onclick="this.setAttribute(\'aria-selected\',\'true\');document.getElementById(\'flags\').hidden=false">Penanda Wajib Pajak</button>'+
    '<section id="flags" hidden>'+table(['Jenis Bendera','Jenis Surat Pemberitahuan Pajak','Tanggal Penunjukan','Nomor Penunjukan'],row('Contoh','SPT Masa PPN','2025-01-01','UJI'),count(1))+'</section>');
  const bankRows=Array.from({length:19},(_,index)=>row('Bank fiktif',String(index+1).padStart(8,'0'),'2025-01-02')).join('');
  const certificateColumns=['Jenis Sertifikat','Berlaku dari','Berlaku sampai','Status'];
  const certificateEmpty='<tr><td colspan="4">Tidak ada data</td></tr>';
  const profileTabs=routes.get(profile)+[['bank','Rekening bank',['Nama Bank','Nomor Rekening Bank','Tanggal Mulai'],bankRows,count(19)],
    ['certificates','Sertifikat elektronik',certificateColumns,certificateEmpty,'']].map(([panel,label,columns,rows,pager])=>
    '<button role="tab" aria-controls="'+panel+'" aria-selected="false" onclick="document.querySelectorAll(\'[role=tab][aria-controls]\').forEach(tab=>{'+
    'tab.setAttribute(\'aria-selected\',String(tab===this));document.getElementById(tab.getAttribute(\'aria-controls\')).hidden=tab!==this});">'+
    label+'</button><section id="'+panel+'" role="tabpanel" hidden>'+table(columns,rows,pager)+'</section>').join('');
  routes.set(profile,profileTabs);
  const addressTable=table(['Jenis Alamat','Detail Alamat','Kode Pos'],row('Kantor','Fiktif A','00000'),count(1))
    .replace('<table>','<table aria-label="Alamat">');
  const placeTable=table(['Nama Tempat Kegiatan Usaha','Alamat'],row('Unit B','Fiktif B'),count(1))
    .replace('<table>','<table aria-label="Tempat Kegiatan Usaha/Sub Unit">');
  routes.set(address,placeTable+addressTable);
  routes.set(place,addressTable+placeTable);
  routes.set(archive,table(archivedCols,row('SPT Masa PPN','Januari 2024','A-2024'),
    '<div class="p-paginator"><button class="p-paginator-first" disabled>«</button><button class="p-paginator-page p-highlight">1</button>'+
    '<button aria-label="Halaman berikutnya" class="p-paginator-next" onclick="this.disabled=true;document.querySelector(\'.p-paginator-page\').textContent=2;document.querySelector(\'tbody\').innerHTML=\''+
    row('SPT Masa PPN','Januari 2025','A-2025')+'\'">›</button></div>'));
  const total=(key,debit='7')=>row(key,debit,'700','0','0','700');
  const cancelPicker='<label for="ShowCancelledTransaction">Tampilkan Transaksi yang Dibatalkan</label><div id="ShowCancelledTransaction"><span class="p-dropdown-label">Please Select</span>'+
    '<button class="p-dropdown-trigger" onclick="document.querySelector(\'#cancel-panel\').hidden=false">▾</button></div><div id="cancel-panel" class="p-dropdown-panel" hidden>'+
    ['Yes','No'].map(label=>'<button role="option" aria-label="'+label+'" onclick="document.querySelector(\'#ShowCancelledTransaction span\').textContent=this.innerText;this.parentElement.hidden=true;">'+label+'</button>').join('')+'</div>';
  const dateFilter='<input id="TransactionDate" readonly value="19-10-2026 - 19-11-2026">'+
    '<button type="button" aria-label="Clear date" onclick="document.querySelector(\'#TransactionDate\').value=\'\'"></button>';
  const ledgerPage=(options,withPayments=false)=>{
    const headers=withPayments?ledgerCols.concat(paymentCols):ledgerCols;
    const detailRow=withPayments?paymentRow:row;
    return '<shared-left-menu><p class="ct-title-white">'+wp+'</p></shared-left-menu>'+cancelPicker+
    '<button id="submit" onclick="document.getElementById(\'result\').hidden=false;if(!document.getElementById(\'TransactionDate\').value){window.dateCleared=true;document.querySelector(\'.p-datatable tbody\').replaceChildren();document.querySelector(\'#summary thead tr:last-child\').cells[1].textContent=\'7\';}">Cari</button><div hidden id="result">'+
    '<div class="p-datatable"><table><thead><tr>'+headers.map(c=>'<th>'+c+'</th>').join('')+'</tr><tr><th></th><th></th><th></th><th>'+dateFilter+'</th><th>'+picker+
    '</th>'+'<th></th>'.repeat(headers.length-ledgerCols.length)+'</tr></thead><tbody>'+detailRow('2024-01-04','999','LAMA','2024-01-03','Januari 2024')+'</tbody></table>'+count(1)+'</div>'+
    '<table id="summary"><thead><tr><th></th>'+['Debit','Kredit','Debit Tersisa','Kredit Tersisa','Saldo'].map(h=>'<th>'+h+'</th>').join('')+'</tr>'+total('Total')+total('Filtered','19')+'</thead></table>'+
    '<div style="opacity:0"><div class="p-dropdown-panel"><input class="p-dropdown-filter"></div>'+
    '<div class="p-dropdown-panel" id="period-panel" hidden><input class="p-dropdown-filter">'+options.map(([label,key])=>'<button role="option" aria-label="'+label+
    '" onclick="document.querySelector(\'#period-panel\').hidden=true;document.querySelector(\'.p-dropdown-label:not(#ShowCancelledTransaction span)\').textContent=this.innerText;if(!window.dateCleared)return;sessionStorage.ledgerSelections=(sessionStorage.ledgerSelections||\'\')+this.innerText+\'|\';document.querySelector(\'tbody\').innerHTML=\''+
    detailRow(label.slice(-4)+'-01-04','700',key,label.slice(-4)+'-01-03',label)+'\';document.querySelector(\'#summary thead tr:last-child\').cells[1].textContent=\'0\';">'+label+'</button>').join('')+'</div></div></div>';
  };
  routes.set(ledger,ledgerPage(ledgerOptions));
  const baseSources=new Map(routes);
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const tab=await ctx.newPage();await tab.goto(list);
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  let newTabs=0;
  ctx.on('page',()=>newTabs++);
  const collect=async(sources,includeCancelled=false,pageLimit=null,prior=[],draftUrl,reuseComplete=false)=>app.evaluate(async({sources,wp,list,includeCancelled,pageLimit,prior,draftUrl,reuseComplete})=>{
    const {collectHomeSources}=await import('./app-home-sources.js');
    const {reportSource}=await import('./app-data.js');
    const [source]=await chrome.tabs.query({url:list}),items=[...prior];
    let replacements=0;
    const output=await collectHomeSources({ext:chrome,tabId:source.id,wp,period:'2025-01 s.d. 2025-01',sources,types:['VAT_VATR'],items,includeCancelled,reuseTab:true,draftUrl,
      reuseComplete,...(pageLimit?{pageLimit}:{}),enqueue:async(info,page,name,origin)=>items.push({...info,page,name,origin,...reportSource(page)}),
      replace:async(old,info,page,name,origin)=>{
        items.splice(items.indexOf(old[0]),old.length,{...info,page,name,origin,...reportSource(page)});replacements++;
      }});
    return {items,output,replacements};
  },{sources,wp,list,includeCancelled,pageLimit,prior,draftUrl,reuseComplete});
  const registry=await collect(['bank','sertel']);
  assert.equal(newTabs,0);
  assert.equal(tab.url(),list);
  assert.equal(registry.items.find(item=>item.source==='bank')?.page.Payload.Data.length,19,JSON.stringify(registry.output));
  const certificates=registry.items.find(item=>item.source==='sertel');
  assert.equal(certificates?.page.Payload.TotalRecords,0,JSON.stringify(registry.output));
  for(const item of registry.items){
    const entry=appendPackageEntry(new Map(),{...item,origin:'Dari beranda Coretax',...reportSource(item.page)},wp);
    await finishHomeTable(entry);
    assert.equal(entry.cap.lengkap,true,item.source);
    assert.equal(entry.cap.total,item.source==='sertel'?0:19);
  }
  const beforeReuse=visited.length;
  const reusedRegistry=await collect(['bank','sertel'],false,null,registry.items,undefined,true);
  assert.equal(visited.slice(beforeReuse).filter(url=>url===profile).length,0);
  assert.deepEqual(reusedRegistry.output.reused,['bank','sertel']);
  assert.deepEqual(reusedRegistry.items,registry.items);
  const incompleteRegistry=structuredClone(registry.items);
  incompleteRegistry.find(item=>item.source==='bank').proof.dariBeranda.rentangUtuh=false;
  const beforeRetry=visited.length;
  const recoveredRegistry=await collect(['bank','sertel'],false,null,incompleteRegistry,undefined,true);
  assert.ok(visited.slice(beforeRetry).includes(profile));
  assert.deepEqual(recoveredRegistry.output.reused,['sertel']);
  assert.equal(recoveredRegistry.replacements,1);
  assert.deepEqual(recoveredRegistry.items.find(item=>item.source==='bank').page,registry.items.find(item=>item.source==='bank').page);
  routes.set(profile,profileTabs.replace(certificateEmpty,''));
  const noCertificateResult=await collect(['sertel']);
  assert.equal(noCertificateResult.items.length,0,JSON.stringify(noCertificateResult.output));
  const unrelatedCertificateTable=table([...certificateColumns.slice(0,-1),'Status tabel lain'],certificateEmpty)
    .replace('<table>','<table aria-label="Sertifikat elektronik">');
  routes.set(profile,profileTabs.replace('>Jenis Sertifikat<','>Jenis Lain<')+unrelatedCertificateTable);
  const otherPanel=await collect(['sertel']);
  assert.equal(otherPanel.items.length,0,JSON.stringify({output:otherPanel.output,
    columns:otherPanel.items.map(item=>item.proof?.columns)}));
  routes.set(profile,profileTabs.replace('role="tab" aria-controls="certificates"','role="tab" hidden aria-controls="certificates"')+
    unrelatedCertificateTable);
  const hiddenCertificateTab=await collect(['sertel']);
  assert.equal(hiddenCertificateTab.items.length,0,JSON.stringify(hiddenCertificateTab.output));
  routes.set(profile,profileTabs);
  const documents=route('registration','documents'),documentTable=routes.get(documents);
  const documentColumns=sections.find(([source])=>source==='dokumen')[3];
  const documentCount=683,pageSize=50;
  const documentRows=Array.from({length:documentCount},(_,index)=>row('UJI-'+(index+1),'2025-01-02','Berkas Contoh','Contoh'));
  routes.set(documents,table(documentColumns,'<tr><td colspan="4">Memuat…</td></tr>',
    '<div class="p-datatable-loading-overlay" style="height:1px"></div><div class="p-paginator"><span class="p-paginator-current"></span>'+
    '<button type="button" aria-label="Halaman berikutnya" disabled>Berikutnya</button></div>')+
    `<script>
      const rows=${JSON.stringify(documentRows)},pageSize=${pageSize};
      const next=document.querySelector('button'),caption=document.querySelector('.p-paginator-current'),body=document.querySelector('tbody');
      let offset=0;
      function render() {
        const end=Math.min(offset+pageSize,rows.length);
        caption.textContent='Menampilkan '+(offset+1)+' sampai '+end+' dari '+rows.length+' baris';
        next.disabled=end===rows.length;
        if(next.disabled) setTimeout(()=>body.innerHTML=rows.slice(offset,end).join(''),650);
        else body.innerHTML=rows.slice(offset,end).join('');
      }
      next.onclick=()=>{offset+=pageSize;render()};
      setTimeout(()=>{render();document.querySelector('.p-datatable-loading-overlay').remove()},5500);
    </script>`);
  const documentCapture=await collect(['dokumen']);
  const capturedDocuments=documentCapture.items[0];
  assert.equal(capturedDocuments?.page.Payload.Data.length,documentCount,JSON.stringify(documentCapture.output));
  assert.deepEqual(capturedDocuments?.page.Payload.Data.map(data=>data['NOMOR DOKUMEN']),
    Array.from({length:documentCount},(_,index)=>'UJI-'+(index+1)));
  assert.equal(capturedDocuments.proof.dariBeranda.rentangUtuh,true);
  assert.equal(capturedDocuments.proof.dariBeranda.buktiTabel.halaman.length,Math.ceil(documentCount/pageSize));
  const packagedDocuments=new Map();
  appendPackageEntry(packagedDocuments,{...capturedDocuments,origin:'Dari beranda Coretax',...reportSource(capturedDocuments.page)},wp);
  const documentEntry=packagedDocuments.get('profil/dokumen.json');
  await finishHomeTable(documentEntry);
  assert.equal(documentEntry.cap.lengkap,true);
  assert.equal(documentEntry.cap.total,documentCount);
  routes.set(documents,documentTable);
  const related=route('registration','related-parties'),relatedTable=routes.get(related);
  const relatedColumns=sections.find(([source])=>source==='pihak')[3];
  const relatedRows=Array.from({length:7},(_,index)=>row(other,'Pihak Fiktif '+(index+1),'Pengurus'));
  const relatedDecoy=table(relatedColumns,row(wp,'Tabel lain','Pengurus'),count(1)).replace('<table>','<table id="other-related">');
  const relatedMarkup='<div id="before-related"></div>'+table(relatedColumns,relatedRows.slice(0,5).join(''),
    '<div class="p-paginator"><span class="p-paginator-current">Menampilkan 1 sampai 5 dari 7 baris</span>'+
    '<button type="button" aria-label="Halaman berikutnya">Berikutnya</button></div>').replace('<table>','<table id="related-people">')+
    `<script>
      document.querySelector('button').onclick=event=>{
        document.querySelector('#before-related').innerHTML=${JSON.stringify(relatedDecoy)};
        document.querySelector('#related-people tbody').innerHTML=${JSON.stringify(relatedRows.slice(5).join(''))};
        document.querySelector('#related-people + div .p-paginator-current').textContent='Menampilkan 6 sampai 7 dari 7 baris';
        event.currentTarget.disabled=true;
      };
    </script>`;
  routes.set(related,relatedMarkup);
  const relatedCapture=await collect(['pihak']);
  assert.equal(relatedCapture.items[0]?.page.Payload.Data.length,relatedRows.length,JSON.stringify(relatedCapture.output));
  assert.deepEqual(relatedCapture.items[0].page.Payload.Data.map(data=>data['Nama PJ']),Array.from({length:7},(_,index)=>'Pihak Fiktif '+(index+1)));
  assert.equal(relatedCapture.items[0].proof.dariBeranda.rentangUtuh,true);
  routes.set(related,relatedMarkup.replace('event.currentTarget.disabled=true;',`document.querySelector('#related-people').id='replacement';event.currentTarget.disabled=true;`));
  const replacedRelated=await collect(['pihak']);
  assert.equal(replacedRelated.items[0]?.page.Payload.Data.length,5,JSON.stringify(replacedRelated.output));
  assert.equal(replacedRelated.items[0].proof.dariBeranda.rentangUtuh,false);
  assert.ok(replacedRelated.output.issues.some(issue=>issue.includes('Tabel atau susunan kolom sumber berubah')));
  routes.set(related,relatedTable);
  const locationCapture=await collect(['alamat']);
  assert.deepEqual(locationCapture.items.map(item=>[item.proof.dariBeranda.bagian,item.page.Payload.Data[0]['Detail Alamat']??item.page.Payload.Data[0].Alamat]),[
    ['Alamat','Fiktif A'],['Tempat Kegiatan Usaha/Sub Unit','Fiktif B']
  ]);
  routes.set(address,placeTable);
  const noAddress=await collect(['alamat']);
  assert.deepEqual(noAddress.items.map(item=>item.proof.dariBeranda.bagian),['Tempat Kegiatan Usaha/Sub Unit']);
  assert.ok(noAddress.output.retryNeeded);
  assert.ok(noAddress.output.issues.some(issue=>issue.startsWith('Alamat dan tempat kegiatan usaha · Alamat · ')));
  routes.set(address,placeTable+addressTable);
  const beforeLocationResume=visited.length;
  const completeLocations=await collect(['alamat'],false,null,noAddress.items,undefined,true);
  const locationVisits=visited.slice(beforeLocationResume);
  assert.equal(locationVisits.filter(url=>url===address).length,1);
  assert.equal(locationVisits.filter(url=>url===place).length,0,'the verified TKU table should be reused');
  assert.deepEqual(completeLocations.output.reusedSections,[{source:'alamat',section:'Tempat Kegiatan Usaha/Sub Unit'}]);
  assert.equal(completeLocations.output.retryNeeded,false);
  assert.deepEqual(completeLocations.items[0],noAddress.items[0]);
  assert.equal(completeLocations.items[1]?.proof.dariBeranda.bagian,'Alamat');
  const combinedLocation=new Map();
  for(const item of completeLocations.items)appendPackageEntry(combinedLocation,item,wp);
  const bothLocations=combinedLocation.get('profil/alamat.json');
  await finishHomeTable(bothLocations);
  assert.equal(bothLocations.cap.lengkap,true);
  assert.equal(bothLocations.cap.total,2);
  const legacyLocations=structuredClone(noAddress.items);
  delete legacyLocations[0].proof.dariBeranda.buktiTabel;
  const beforeLegacyLocation=visited.length;
  const recoveredLocations=await collect(['alamat'],false,null,legacyLocations,undefined,true);
  assert.equal(visited.slice(beforeLegacyLocation).filter(url=>url===place).length,1,'a legacy table without proof must be read');
  assert.equal(recoveredLocations.replacements,1);
  const {items,output}=await collect(['info','login','alamat','jenispajak','flag',...sections.map(s=>s[0]),'sptarsip','bb','bbtotal','bbsaldo','sptbelum']);
  const by=s=>items.filter(i=>i.source===s);
  assert.equal(by('info')[0]?.page.Payload.Data[0].Nama,'Badan Simulasi',JSON.stringify(output));
  assert.equal(by('alamat').length,2,JSON.stringify(output));
  assert.equal(by('login')[0]?.page.Payload.Data[0]['Login Terakhir / Aktif'],'4 Januari 2025');
  assert.deepEqual(by('jenispajak').map(i=>i.page.Payload.Data[0]['Kelompok pendaftaran']),status);
  for(const [key] of sections)assert.equal(by(key).length,1,JSON.stringify(output));
  assert.equal(by('pihak')[0].page.Payload.Data[0]['NIK / NPWP Orang'],other);
  assert.equal(by('pbb')[0].proof.dariBeranda.kosongPadaSumber,true);
  assert.equal(by('pbb')[0].page.Payload.TotalRecords,0);
  assert.equal(by('flag')[0]?.page.Payload.Data[0]['Jenis Bendera'],'Contoh',JSON.stringify(output));
  const packaged=new Map();
  for(const item of items)appendPackageEntry(packaged,selectLedgerRows({...item,origin:'Dari beranda Coretax',...reportSource(item.page)},false),wp);
  for(const entry of packaged.values())await finishHomeTable(entry,packaged.get(entry.cap.konteks.totalOf));
  for(const source of ['pihak','klu','dokumen','nomorlain','pbb','alamat','jenispajak','flag']){
    const proof=[...packaged.values()].find(e=>e.cap.sumber===source);
    assert.equal(proof?.cap.lengkap,true,source);
    assert.equal(proof.cap.baris,proof.cap.total);
  }
  for(const path of ['bukubesar/2025-01.json','bukubesar-total/2025-01.json']){
    const entry=packaged.get(path);
    assert.equal(entry?.cap.lengkap,true,path);
    assert.equal(entry.cap.baris,entry.cap.total);
  }
  const savedLedger=items.filter(item=>['bb','bbtotal'].includes(item.source));
  const selections=()=>tab.evaluate(()=>String(sessionStorage.ledgerSelections||'').split('|').filter(Boolean));
  await tab.evaluate(()=>delete sessionStorage.ledgerSelections);
  const keptLedger=await collect(['bb','bbtotal'],false,null,savedLedger,undefined,true);
  assert.deepEqual(await selections(),[]);
  assert.deepEqual(keptLedger.output.reusedLedger,['bb','bbtotal'].flatMap(source=>
    ['2025-01','2025-01-12','2025-03-07'].map(month=>({source,month}))));
  assert.deepEqual(keptLedger.items,savedLedger);
  const incompleteLedger=structuredClone(savedLedger);
  incompleteLedger.find(item=>item.source==='bb'&&item.ledgerPeriod==='2025-01').proof.dariBeranda.rentangUtuh=false;
  const retriedLedger=await collect(['bb','bbtotal'],false,null,incompleteLedger,undefined,true);
  assert.deepEqual(await selections(),['Januari 2025']);
  assert.equal(retriedLedger.replacements,1);
  assert.equal(retriedLedger.output.reusedLedger.length,5);
  const checks=reconcileLedgerTotals({manifest:{wp:{npwp:wp}},entries:[...packaged.values()]});
  assert.equal(checks.find(r=>r['Masa atau tahun']==='2025-01')?.Hasil,'Saldo cocok');
  assert.equal([...packaged.values()].find(e=>e.cap.sumber==='sptarsip').cap.lengkap,false);
  const klu=route('registration','economic-code');
  routes.set(klu,'<input type="search" aria-label="Cari KLU" value="contoh">'+routes.get(klu));
  const withFilter=await collect(['klu']);
  const filtered=withFilter.items[0];
  const checked=appendPackageEntry(new Map(),{...filtered,origin:'Dari beranda Coretax',...reportSource(filtered.page)},wp);
  await finishHomeTable(checked);assert.equal(checked.cap.lengkap,false);
  const pbb=route('registration','land-and-building-tax-objects');
  const pbbColumns=['NOP','Nama Objek Pajak','Sektor','Luas Objek Pajak'],empty='<tr><td colspan="4">Tidak ada data</td></tr>';
  routes.set(pbb,table(pbbColumns,empty,'<div class="p-paginator"><button class="p-paginator-first" aria-label="Halaman pertama" onclick="this.disabled=true;document.querySelector(\'tbody\').innerHTML=\''+
    row('NOP-UJI','Objek contoh','Contoh','20')+'\'">«</button><button class="p-paginator-next" aria-label="Halaman berikutnya" disabled>›</button></div>'));
  const backAtStart=await collect(['pbb']);
  assert.equal(backAtStart.items[0]?.page.Payload.Data[0].NOP,'NOP-UJI',JSON.stringify(backAtStart.output));
  assert.equal(backAtStart.items[0].proof.dariBeranda.kosongPadaSumber,false);
  routes.set(pbb,table(pbbColumns,empty,'<div class="p-paginator"><button class="p-paginator-next" aria-label="Halaman berikutnya" disabled>›</button></div>'));
  const unknownStart=await collect(['pbb']);
  assert.equal(unknownStart.items.length,0);
  assert.ok(unknownStart.output.issues.length);
  assert.deepEqual(by('sptarsip')[0]?.page.Payload.Data.map(r=>r['Nomor SPT']),['A-2024','A-2025'],JSON.stringify(output));
  assert.equal(by('sptarsip')[0].proof.dariBeranda.indeksLintasMasa,true);
  assert.deepEqual(by('bb')[0]?.page.Payload.Data.map(r=>r['Nomor Transaksi']),['TX-JAN'],JSON.stringify(output));
  assert.equal(by('bb')[0].proof.dariBeranda.kodeMasa,'01012025');
  assert.deepEqual(by('bb').map(i=>i.proof.dariBeranda.kodeMasa),['01012025','01122025','03072025'],JSON.stringify(output));
  assert.deepEqual(by('bbtotal').map(i=>i.proof.dariBeranda.kodeMasa),['01012025','01122025','03072025'],JSON.stringify(output));
  assert.deepEqual(by('bbtotal')[0]?.page.Payload.Data.map(r=>r.Key),['Total','Filtered'],JSON.stringify(output));
  assert.deepEqual(by('bbsaldo')[0]?.page.Payload.Data.map(r=>[r.Key,r.Debit]),[['Total','7'],['Filtered','7']],JSON.stringify(output));
  assert.equal(by('bb')[0].proof.dariBeranda.transaksiDibatalkan,'No');
  const withCancelled=await collect(['bbsaldo'],true);
  assert.equal(withCancelled.items[0]?.proof.dariBeranda.transaksiDibatalkan,'Yes',JSON.stringify(withCancelled.output));
  const ledgerMarkup=routes.get(ledger);
  const repeatedTotals=ledgerMarkup.replace(total('Total'),row('Total','0','725','0','0','725'))
    .replace(total('Filtered','19'),row('Filtered','19','725','0','0','725'));
  routes.set(ledger,repeatedTotals);
  const repeatedCapture=await collect(['bb','bbtotal']);
  const repeatedEntries=new Map();
  for(const item of repeatedCapture.items)appendPackageEntry(repeatedEntries,
    selectLedgerRows({...item,origin:'Dari beranda Coretax',...reportSource(item.page)},false),wp);
  for(const entry of repeatedEntries.values())await finishHomeTable(entry,repeatedEntries.get(entry.cap.konteks.totalOf));
  const repeatedDetail=repeatedEntries.get('bukubesar/2025-01.json'),repeatedSummary=repeatedEntries.get('bukubesar-total/2025-01.json');
  assert.equal(repeatedDetail.cap.lengkap,true);
  assert.ok(repeatedSummary.cap.halamanSumber[0].pencocokan.dariBeranda.buktiRingkasan);
  assert.equal(repeatedSummary.cap.lengkap,false);
  assert.ok(repeatedSummary.cap.catatan.some(note=>note.includes('sama dengan baris Total')));
  assert.equal(repeatedSummary.pages[0].Payload.Data.length,2);
  const immediate="document.querySelector('#summary thead tr:last-child').cells[1].textContent='0';";
  const delayedTotals=ledgerMarkup.replaceAll(immediate,"setTimeout(()=>{"+immediate+"},2000);");
  assert.notEqual(delayedTotals,ledgerMarkup);
  routes.set(ledger,delayedTotals);
  const delayedCapture=await collect(['bbtotal']);
  assert.deepEqual(delayedCapture.items.filter(item=>item.source==='bbtotal')
    .map(item=>item.proof.dariBeranda.kodeMasa),['01012025','01122025','03072025']);
  routes.set(ledger,ledgerMarkup.replace('<th>'+dateFilter,'<th><input value="Filter lain">'+dateFilter));
  const filteredBalance=await collect(['bbsaldo']);
  assert.deepEqual(filteredBalance.items[0]?.page.Payload.Data.map(r=>r.Key),['Total']);
  assert.ok(filteredBalance.output.issues.some(text=>/Baris saldo pembanding seluruh periode/.test(text)));
  const stalledLedger=ledgerMarkup.replaceAll("document.querySelector('#period-panel').hidden=true;document.querySelector",
    "document.querySelector('#period-panel').hidden=true;document.querySelector('.p-dropdown:has(input[role=combobox])').classList.add('p-dropdown-open');document.querySelector");
  assert.notEqual(stalledLedger,ledgerMarkup);
  routes.set(ledger,stalledLedger);
  const recoveredLedger=await collect(['bb','bbtotal']);
  for(const source of ['bb','bbtotal']){
    const captured=recoveredLedger.items.filter(entry=>entry.source===source);
    assert.deepEqual(captured.map(entry=>entry.proof.dariBeranda.kodeMasa),['01012025','01122025','03072025'],JSON.stringify(recoveredLedger.output));
  }
  routes.set(ledger,ledgerMarkup);
  const first=await collect(['sptarsip'],false,1);
  assert.equal(first.items[0].page.Payload.Data.length,1);
  assert.equal(first.items[0].proof.morePagesAvailable,true);
  const resumed=await collect(['sptarsip'],false,null,first.items);
  assert.equal(resumed.replacements,1);
  assert.equal(resumed.items.length,1);
  assert.equal(resumed.items[0].page.Payload.Data.length,2);
  assert.equal(resumed.items[0].proof.morePagesAvailable,false);
  const changed=routes.get(archive).replace('A-2024','X-NEW');
  routes.set(archive,changed);
  const conflict=await collect(['sptarsip'],false,null,first.items);
  assert.equal(conflict.replacements,0);
  assert.deepEqual(conflict.items,first.items);
  assert.ok(conflict.output.issues.some(text=>text.includes('Hasil sebelumnya')));
  routes.set(archive,table(archivedCols,row('SPT Masa PPN','Januari 2025','A-1'),
    '<div class="p-paginator"><button class="p-paginator-first" disabled>«</button><button class="p-paginator-page p-highlight">1</button>'+
    '<button aria-label="Halaman berikutnya" class="p-paginator-next" onclick="const p=document.querySelector(\'.p-paginator-page\'),n=Number(p.innerText)+1;'+
    'p.textContent=n;document.querySelector(\'tbody tr\').cells[2].textContent=\'A-\'+n;this.disabled=n===101">›</button></div>'));
  const long=await collect(['sptarsip']);
  assert.equal(long.items[0]?.page.Payload.Data.length,101,JSON.stringify(long.output));
  assert.ok(output.missing.includes('sptbelum'));
  routes.set(profile,grid('Nama','Profil berbeda')+grid('Nomor Pokok Wajib Pajak',other));
  await assert.rejects(collect(['info']),/NPWP pada halaman sumber berbeda/);
  await tab.goto(list);
  const draftPage=routes.get(draft);
  routes.set(draft,draftPage+grid('Nomor Pokok Wajib Pajak',other)+
    table(archivedCols,row('SPT Masa PPN','Januari 2025','WP-LAIN-UJI'),count(1)));
  await assert.rejects(collect(['sptbelum'],false,null,[],draft),/NPWP pada halaman sumber berbeda/);
  await tab.goto(list);
  routes.set(draft,draftPage+grid('Nomor Pokok Wajib Pajak',wp)+
    table(archivedCols,row('SPT Masa PPN','Januari 2025','BELUM-UJI'),count(1)));
  const observedDraft=await collect(['sptbelum'],false,null,[],draft);
  assert.deepEqual(observedDraft.items[0]?.page.Payload.Data.map(row=>row['Nomor SPT']),['BELUM-UJI']);
  assert.deepEqual(blocked,[]);
  console.log('Beranda ke profil, login terakhir, dokumen 14 halaman, dua bagian alamat, lima kelompok jenis pajak, arsip, buku besar bulanan, setahun dan khusus, jumlah pembanding, saldo dan penolakan WP berbeda lulus.');

  for(const [url,markup] of baseSources)routes.set(url,markup);
  routes.set(home,routes.get(home)+menu+'<button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">'+
    '<span class="tw-profile-npwp">AKUN-SIMULASI</span><span class="tw-profile-name">Petugas simulasi</span></span></button>');
  routes.set(withholdingReport,report);
  routes.set(pbb,table(pbbColumns,row('NOP-UJI','Objek contoh','Contoh','20'),count(1)));
  routes.set(draft,routes.get(draft)+grid('Nomor Pokok Wajib Pajak',wp)+
    table(archivedCols,'<tr><td colspan="3">Tidak ada data</td></tr>'));
  const fiscalYears=[2023,2024,2025];
  const calendarMonths=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const monthlyPeriods=fiscalYears.flatMap(year=>calendarMonths.map((name,i)=>[name+' '+year,year+'-'+String(i+1).padStart(2,'0')]));
  const ledgerPeriods=[...monthlyPeriods,...fiscalYears.map(year=>['Januari - Desember '+year,year+'-setahun'])];
  const twoPagePeriod='2023-09',twoPageLabel='September 2023';
  const firstSeptember=paymentRow('2023-01-04','700',twoPagePeriod,'2023-01-03',twoPageLabel);
  const secondSeptember=paymentRow('2023-09-04','0',twoPagePeriod+'-P2','2023-09-03',twoPageLabel);
  const pagedLedger=(mode='ordered')=>ledgerPage(ledgerPeriods,true).replace(count(1),'<div class="p-paginator">'+count(1)+
    '<button type="button" class="p-paginator-next" hidden>Berikutnya</button></div>')+`<script>
    const pager=document.querySelector('.p-paginator'),range=pager.querySelector('.p-paginator-current');
    const next=pager.querySelector('.p-paginator-next');
    document.getElementById('period-panel').addEventListener('click',event=>{
      const option=event.target.closest('[role=option]');
      if(!option)return;
      next.hidden=option.textContent.trim()!==${JSON.stringify(twoPageLabel)};
      next.disabled=false;
      range.textContent=next.hidden?'Menampilkan 1 sampai 1 dari 1 baris':'Menampilkan 1 sampai 1 dari 2 baris';
      if(!next.hidden&&${mode==='reordered'})document.querySelector('.p-datatable tbody').innerHTML=${JSON.stringify(secondSeptember)};
    });
    next.addEventListener('click',()=>{
      if(${mode==='hold'}){document.querySelector('.p-datatable').setAttribute('aria-busy','true');return;}
      setTimeout(()=>{
      document.querySelector('.p-datatable tbody').innerHTML=${JSON.stringify(mode==='reordered'?firstSeptember:secondSeptember)};
      next.disabled=true;
      range.textContent='Menampilkan 2 sampai 2 dari 2 baris';
      },1400);
    });
  </script>`;
  routes.set(ledger,pagedLedger());
  const capturedTypes=forms.filter(([code])=>code!=='ICT_PITR');
  const returns=fiscalYears.flatMap(year=>[
    ...capturedTypes.map(([code],i)=>[code,(code==='ICT_RCITR'?'Januari - Desember ':'Januari ')+year,'Normal',`UJI-${year}-${i}`,year]),
    ['VAT_VATR','Januari '+year,'Pembetulan 1',`UJI-${year}-P1`,year]
  ]);
  const pending=origin+'/simulasi-lampiran-tertahan.png';
  pendingResources.add(pending);
  const indexRows=returns.map(([type,period,model,ref])=>{
    const url=origin+'/returnsheets/id-ID/simulasi/'+ref+'?view=true',receipt='BPE-'+ref;
    const labels={'NPWP Wajib Pajak':wp,'Jenis SPT':type,'Masa Pajak':period,'Model SPT':model,'ID SPT':ref,'Nomor Bukti Penerimaan':receipt};
    const fields=Object.entries(labels).map(([name,value])=>`<dt>${name}</dt><dd>${value}</dd>`).join('');
    routes.set(url,`<main><dl>${fields}</dl><section aria-label="Induk SPT"><dl><dt>Nilai uji</dt><dd>123</dd></dl></section>`+
      '<section aria-label="Lampiran 3"><dl><dt>Nilai lampiran</dt><dd>456</dd></dl></section></main>'+
      (ref==='UJI-2024-P1'?`<img src="${pending}">`:''));
    return row(`<a href="${url}" target="_blank">Lihat SPT</a>`,type,type,period,model,'Dilaporkan',ref,receipt);
  });
  routes.set(list,routes.get(list).replace(/<tbody>.*?<\/tbody>/s,'<tbody>'+indexRows.join('')+'</tbody>')
    .replace('Menampilkan 1 sampai 2 dari 2 baris',`Menampilkan 1 sampai ${indexRows.length} dari ${indexRows.length} baris`));
  await tab.goto(home);
  await app.locator('#ids').fill(wp);
  await app.locator('#officer').fill('Petugas simulasi');
  await app.locator('#year-start').selectOption('2023');
  await app.locator('#year-end').selectOption('2025');
  await app.locator('#month-start').selectOption('01');
  await app.locator('#month-end').selectOption('12');
  const selected=Object.keys(catalog).filter(source=>source!=='tabelumum');
  for(const box of await app.locator('#sources input').all())await box.setChecked(selected.includes(await box.inputValue()));
  for(const box of await app.locator('#forms input').all())await box.check();
  await app.locator('#consent').check();
  await app.locator('#start').click();
  await app.locator('#status').getByText(/Buku besar per masa · September 2023 · 1 halaman dan 1 baris terbaca\. Menunggu halaman berikutnya di Coretax\. Sisa batas tunggu/)
    .waitFor({timeout:95000});
  await app.locator('#progress-estimate').getByText(/1 dari 2 baris sumber diproses.*Perkiraan sisa tahap ini/).waitFor({timeout:1200});
  const download=app.getByRole('button',{name:'Unduh paket',exact:true});
  await download.waitFor({timeout:200000});
  assert.equal(tab.url(),home);
  assert.equal(newTabs,0);
  assert.ok(visited.includes(pending));
  await download.click();
  const [file]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await file.path()));
  assert.ok(pkg.report.valid);
  assert.equal(pkg.manifest.wp.npwp,wp);
  assert.deepEqual(pkg.manifest.opsi.periode,{from:{y:2023,m:1},to:{y:2025,m:12}});
  assert.equal(selected.length,20);
  assert.deepEqual(pkg.manifest.opsi.sumber.slice().sort(),selected.sort());
  const recordedStages=pkg.manifest.eksekusi.pembacaanCoretax[0].tahap;
  assert.ok(['bb','bbtotal','bplawan','sptdaftar','sptisi'].every(code=>
    recordedStages.some(stage=>stage.kode===code&&stage.selesai&&Number.isSafeInteger(stage.durasiMs))));
  assert.deepEqual(pkg.manifest.opsi.jenisSpt.slice().sort(),forms.map(([code])=>code).sort());
  assert.deepEqual([...new Set(pkg.entries.map(entry=>entry.cap.sumber))].sort(),selected,JSON.stringify(pkg.manifest.cek));
  const draftEntry=pkg.entries.find(entry=>entry.cap.sumber==='sptbelum');
  assert.equal(draftEntry.cap.lengkap,true);
  assert.equal(draftEntry.cap.total,0);
  assert.deepEqual(draftEntry.pages.flatMap(page=>page.Payload.Data),[]);
  assert.equal(pkg.entries.find(entry=>entry.cap.sumber==='sertel')?.cap.total,0);
  const entriesByPath=new Map(pkg.entries.map(entry=>[entry.path,entry]));
  for(const source of ['bukubesar','bukubesar-total']){
    assert.deepEqual(pkg.entries.filter(entry=>entry.path.startsWith(source+'/')).map(entry=>entry.path).sort(),
      ledgerPeriods.map(([,period])=>`${source}/${period}.json`).sort());
  }
  for(const [,period] of ledgerPeriods){
    const detail=entriesByPath.get(`bukubesar/${period}.json`),total=entriesByPath.get(`bukubesar-total/${period}.json`);
    assert.equal(detail.cap.lengkap,true,detail.path);
    assert.deepEqual(detail.pages.flatMap(page=>page.Payload.Data.map(record=>record['Nomor Transaksi'])),
      period===twoPagePeriod?[period,period+'-P2']:[period]);
    assert.equal(total.cap.konteks.totalOf,detail.path);
  }
  for(const year of fiscalYears){
    assert.equal(ledgerPayments(pkg,String(year),'411126')?.value,8400);
    const multi=entriesByPath.get(`bukti-potong-lawan/${year}/BPPU.json`),empty=entriesByPath.get(`bukti-potong-lawan/${year}/BPSP.json`);
    assert.ok(multi?.cap.lengkap && empty?.cap.lengkap,`Cakupan bukti potong ${year}`);
    assert.deepEqual(multi.pages.flatMap(page=>page.Payload.Data.map(record=>record['Masa Pajak'])),['Januari '+year,'Februari '+year]);
    assert.equal(empty.cap.total,0);
  }
  const details=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi');
  assert.deepEqual(details.map(entry=>{
    const {spt,bagian}=entry.cap.konteks;
    return [spt.jenis,spt.masa,spt.pemb,bagian];
  }).sort(),returns.flatMap(([code,,model,,year])=>['induk','l3'].map(part=>
    [code,code==='ICT_RCITR'?String(year):`0101${year}`,Number(model!=='Normal'),part])).sort());
  const [viewer]=await Promise.all([ctx.waitForEvent('page'),app.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await viewer.locator('#role').selectOption('AR');
  await viewer.getByRole('button',{name:'Rincian mutu data',exact:true}).click();
  const coverage=viewer.getByRole('table',{name:'Cakupan sumber penarikan',exact:true});
  for(const source of selected)await coverage.getByRole('cell',{name:catalog[source],exact:true}).waitFor();
  await viewer.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
  await viewer.getByRole('button',{name:'KKA',exact:true}).click();
  await viewer.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
  const [exported]=await Promise.all([viewer.waitForEvent('download'),viewer.getByRole('button',{name:'Excel kertas kerja',exact:true}).click()]);
  const book=await readZip(await readFile(await exported.path()));
  const direct=[...book].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .map(([,file])=>decodeText(file.data)).find(xml=>xml.includes('L-8 · Rekonsiliasi kredit dan angsuran PPh Badan'));
  const annualRow=direct?.match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes('Angsuran PPh Pasal 25 yang terbaca'));
  assert.match(annualRow,/<v>8400<\/v>/);
  assert.match(annualRow,/12 dari 12 masa terkonfirmasi lengkap/);
  assert.match(annualRow,/bukubesar\/2025-12\.json/);
  for(const missingJune of [false,true]){
    // Fix the reporting date so the window coincides with the simulated 2025 ledger.
    const entries=missingJune?pkg.entries.filter(e=>e.path!=='bukubesar/2025-06.json'):pkg.entries;
    const example=await createPackage({meta:{...pkg.manifest,dibuat:'2025-12-31T13:00:00Z'},entries});
    await viewer.goto(new URL('/analisis/index.html',viewer.url()).href);
    await viewer.locator('#role').selectOption('AR');
    await viewer.locator('#filePkg').setInputFiles({name:'pembayaran-uji.zip',mimeType:'application/zip',buffer:Buffer.from(await example.arrayBuffer())});
    await viewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
    await viewer.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
    await viewer.getByRole('button',{name:'KKA',exact:true}).click();
    await viewer.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
    async function exportFile(name){
      const [file]=await Promise.all([viewer.waitForEvent('download'),viewer.getByRole('button',{name,exact:true}).click()]);
      return readZip(await readFile(await file.path()));
    }
    const book=await exportFile('Excel kertas kerja'),word=await exportFile('Word');
    const figures=[...book].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name))
      .map(([,file])=>decodeText(file.data)).find(xml=>xml.includes('Pembayaran tercatat dalam 12 bulan sampai tanggal paket')&&xml.includes('Buka rincian L-13'));
    const rows=figures.match(/<row\b[^>]*>[\s\S]*?<\/row>/g),full=rows.find(row=>row.includes('Pembayaran tercatat dalam 12 bulan sampai tanggal paket'));
    const subtotal=rows.find(row=>row.includes('Subtotal pembayaran teramati dalam 12 bulan'));
    const body=decodeText(word.get('word/document.xml').data);
    if(missingJune){
      assert.doesNotMatch(full,/<v>\d+<\/v>/);
      assert.match(subtotal,/<v>8400<\/v>/);
      assert.match(body,/11 dari 12 bulan kalender terkonfirmasi.*2025-06/);
    }else{
      assert.match(full,/<v>9100<\/v>/);
      assert.equal(subtotal,undefined);
      assert.match(body,/12 dari 12 bulan kalender terkonfirmasi/);
      assert.ok(body.includes('>9100<'));
    }
  }
  const tabsBeforeResume=newTabs;
  const endPartial=app.getByRole('button',{name:'Akhiri antrean',exact:true});
  await endPartial.waitFor();
  app.once('dialog',dialog=>dialog.accept());
  await endPartial.click();
  await app.locator('#status').getByText(/Antrean diakhiri.*Paket hasil sebagian tetap tersimpan/).waitFor();
  await download.waitFor();
  routes.set(ledger,pagedLedger('hold'));
  for(const field of ['year-start','year-end'])await app.locator('#'+field).selectOption('2023');
  for(const field of ['month-start','month-end'])await app.locator('#'+field).selectOption('09');
  for(const box of await app.locator('#sources input').all())await box.setChecked(await box.inputValue()==='bb');
  await app.locator('#start').click();
  await app.locator('#status').getByText(/September 2023 · 1 halaman dan 1 baris terbaca\. Menunggu halaman berikutnya/).waitFor({timeout:25000});
  await app.locator('#stop').click();
  const resume=app.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
  await resume.waitFor();
  assert.equal(tab.url(),home);
  const downloadSeptember=async()=>{
    await app.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
    const [file]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
    const result=await readPackage(await readFile(await file.path()));
    assert.equal(result.report.valid,true);
    const entry=result.entries.find(entry=>entry.path==='bukubesar/2023-09.json');
    return {complete:entry.cap.lengkap,rows:entry.pages.flatMap(page=>page.Payload.Data.map(row=>row['Nomor Transaksi']))};
  };
  await app.getByRole('button',{name:'Simpan hasil sementara',exact:true}).click();
  await app.locator('#status').getByText(/berkas sementara disimpan/).waitFor();
  assert.deepEqual(await downloadSeptember(),{complete:false,rows:[twoPagePeriod]});
  routes.set(ledger,pagedLedger('reordered'));
  await resume.click();
  await app.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:25000});
  assert.deepEqual(await downloadSeptember(),{complete:true,rows:[twoPagePeriod+'-P2',twoPagePeriod]});
  assert.equal(newTabs,tabsBeforeResume);
  assert.deepEqual(blocked,[]);
  console.log('Lanjutkan melengkapi buku besar September setelah urutan halaman berubah, tanpa tab tambahan.');
  console.log('Tarikan 2023–2025 dalam satu tab mencakup 20 sumber, enam pilihan jenis SPT, 18 versi SPT, 39 periode buku besar, dan bukti potong lintas tahun. ZIP terbuka sebagai AR.');
}finally{await close();}
