import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {searchTaxpayer,submittedLink} from '../extension/app-home-navigation.js';
import {readPackage} from '../extension/archive/package.js';
import {compareCaptures} from '../scripts/compare-captures.mjs';
import {home,search,list,draft,wp,other,otherId,launchHomeFixture} from './scraper-home-fixture.mjs';

async function configure(app,identifier) {
  await app.locator('#ids').fill(identifier);
  await app.locator('#officer').fill('Penguji simulasi');
  for (const field of ['year-start','year-end']) await app.locator('#'+field).selectOption('2025');
  for (const field of ['month-start','month-end']) await app.locator('#'+field).selectOption('01');
  for (const input of await app.locator('#sources input').all()) await input.setChecked(['sptdaftar','sptisi'].includes(await input.inputValue()));
  for (const input of await app.locator('#forms input').all()) await input.setChecked((await input.inputValue())==='VAT_VATR');
  await app.locator('#consent').check();
}

const {ctx,routes,blocked,visited,pendingResources,close} = await launchHomeFixture();
try {
  // The search page is available even when the home dropdown stays collapsed in a background tab.
  routes.set(home,'<button type="button" aria-expanded="false" aria-haspopup="true" onclick="if(event.isTrusted)document.querySelector(\'nav\').hidden=false">SPT</button>'+
    '<nav hidden><a href="'+search+'">SPT per Wajib Pajak</a></nav>'+
    '<button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">'+
    '<span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji simulasi</span></span>'+
    '<span class="tw-profile-imp-chip">Definitif</span></button>');
  const callback=new URL('auth-callback',search).href;
  // Selecting a WP starts its list at page 1. Returning from a form retains the current page.
  const searchPage=routes.get(search).replace('location.href=\''+draft+'\'','sessionStorage.removeItem(\'listPage\');location.href=\''+draft+'\'');
  routes.set(search,'<script>if(!sessionStorage.getItem("ready"))location.replace('+JSON.stringify(callback)+');else document.write('+
    JSON.stringify(searchPage).replaceAll('<','\\u003c')+');</script>');
  routes.set(callback,'<p>Memeriksa sesi</p><script>sessionStorage.setItem("ready","1");location.replace('+JSON.stringify(search)+');</script>');
  const listed=routes.get(list).replace('<th>ID SPT</th>','').replace(/<td>INDEX-(?:JAN|FEB)<\/td>/g,'');
  const firstRows=listed.split('<tbody>')[1].split('</tbody>')[0].replaceAll('<a href=','<a target="_blank" href=');
  const historicalRow='<tr><td></td><td>PPN</td><td>SPT Masa PPN</td><td>Desember 2024</td><td>Normal</td><td>Dilaporkan</td><td></td></tr>';
  const history=historicalRow.repeat(2);
  routes.set(list,listed.split('<tbody>')[0].replace('class="p-datatable"','class="p-datatable" aria-busy="true"')+
    '<tbody></tbody></table><div class="p-paginator">'+
    '<button class="p-paginator-page" aria-current="page" id="currentPage">1</button>'+
    '<button aria-label="Halaman berikutnya" aria-controls="spt" id="next">Berikutnya</button></div></div><script>'+
    'const rows='+JSON.stringify([firstRows,history,history]).replaceAll('<','\\u003c')+';let page=Number(sessionStorage.getItem("listPage")||0);const body=document.querySelector("tbody");'+
    'function render(){body.innerHTML=rows[page];next.disabled=page===rows.length-1}'+
    'next.onclick=()=>{page++;sessionStorage.setItem("listPage",page);currentPage.textContent=page+1;setTimeout(render,450)};'+
    'setTimeout(()=>{render();currentPage.textContent=page+1;document.querySelector(".p-datatable").setAttribute("aria-busy","false")},1000);</script>');
  const jan=new URL('/simulasi-spt/INDEX-JAN',list).href;
  const pending=new URL('/simulasi-sumber-yang-macet.png',list).href;
  pendingResources.add(pending);
  routes.set(jan,routes.get(jan).replace('<dt>ID SPT</dt><dd>INDEX-JAN</dd>','').replace('</main>',
    '<section aria-label="Lampiran A1"><table><thead><tr><th>No.</th><th>DPP</th></tr></thead>'+
    '<tbody><tr><td>1</td><td>777</td></tr></tbody></table></section></main><img src="'+pending+'">'));
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const source = await ctx.newPage();
  await source.goto(home);
  const app = await ctx.newPage();
  await app.goto(new URL('/app.html',worker.url()).href);
  const success = await app.evaluate(async({home,wp})=>{
    const {openHomeModule} = await import('./app-home-navigation.js');
    const [homeTab] = await chrome.tabs.query({url:home});
    const managed = [];
    try {
      const result = await openHomeModule({ext:chrome,homeTab,wp,module:'spt',onTab:id=>managed.push(id)});
      return {url:result.url,managed:managed.length===1 && result.tabId===managed[0] && homeTab.id!==result.tabId};
    } finally { for (const id of managed) await chrome.tabs.remove(id); }
  },{home,wp});
  assert.deepEqual(success,{url:list,managed:true});
  assert.ok(visited.includes(callback));
  assert.equal(source.url(),home);
  assert.equal(await source.locator('nav').isHidden(),true);
  await source.goto(search);
  await source.locator('#ObjectPermitNumber').waitFor();
  await source.evaluate(searchTaxpayer,{step:'enter',wp});
  await source.evaluate(()=>document.querySelector('tbody').append(document.querySelector('#match').cloneNode(true)));
  assert.match((await source.evaluate(searchTaxpayer,{step:'select',wp})).error,/beberapa baris/);
  await source.locator('#ObjectPermitNumber').fill(other);
  assert.equal(await source.evaluate(searchTaxpayer,{step:'select',wp}),null);
  assert.equal(await source.locator('#siteSearch').inputValue(),'');
  await source.goto(draft);
  await source.locator('a').evaluate((a,id)=>a.href=a.href.replace(/[^/]+$/,id),otherId);
  assert.equal(await source.evaluate(submittedLink),null);
  await source.goto(home);
  const downloadButton=app.getByRole('button',{name:'Unduh paket',exact:true});
  await configure(app,other);
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await app.locator('#log,#status,#notice').filter({hasText:/belum menampilkan satu hasil/}).first().waitFor({timeout:40000});
  assert.equal(await downloadButton.count(),0);
  assert.equal(await app.locator('#queue .item').count(),0);
  assert.equal(source.url(),search);
  assert.deepEqual(await app.evaluate(async()=> (await chrome.tabs.query({url:'https://coretax.intranet.pajak.go.id/*'})).map(t=>t.url)),[search]);
  await source.goto(home);
  await configure(app,wp);
  const profile=new URL('/registration/id-ID/general-information/'+list.split('/').at(-1),list).href;
  const tablePage=routes.get(list);
  routes.set(list,tablePage.replace('</ul>','<li><a href="'+profile+'">Informasi Umum Wajib Pajak</a></li></ul>'));
  routes.set(profile,'<dl><dt>NPWP</dt><dd>'+wp+'</dd><dt>Nama Wajib Pajak</dt><dd>Badan profil simulasi</dd></dl>');
  const spawned=[];
  const onPage=page=>spawned.push(page);
  ctx.on('page',onPage);
  await app.getByRole('button',{name:'Pratinjau WP',exact:true}).click();
  await app.locator('#preview-box').getByText(/3 halaman daftar dan 6 baris sumber terbaca.*Awal dan akhir/).waitFor();
  await app.locator('#preview-box').getByRole('cell',{name:'Badan profil simulasi',exact:true}).waitFor();
  await app.waitForFunction(()=>!document.querySelector('#preview').disabled);
  assert.equal(spawned.length,0,'Preview must use the original Coretax tab.');
  assert.equal(source.url(),home,'Preview must return the original Coretax tab to its signed-in home.');
  routes.set(list,tablePage);
  // Delay the main response as well as the image that remains pending afterward.
  await source.route(jan,async route=>{
    await new Promise(resolve=>setTimeout(resolve,5200));
    await route.continue();
  },{times:1});
  const started=performance.now();
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await app.locator('#status').getByText(/Menunggu Coretax selesai memuat daftar SPT… Sisa batas tunggu 2 menit/).waitFor();
  const listProgress=app.getByRole('progressbar',{name:'Membaca daftar SPT dilaporkan',exact:true});
  assert.equal(await listProgress.getAttribute('value'),null);
  await app.locator('#progress-estimate').getByText(/1 dari 3 halaman daftar diproses.*Perkiraan sisa tahap ini/).waitFor();
  assert.equal(await listProgress.getAttribute('max'),'3');
  await app.getByRole('progressbar',{name:'Mengambil induk dan lampiran SPT',exact:true}).waitFor();
  await app.locator('#status').getByText(/Menunggu Coretax selesai memuat formulir SPT 2025-01 · pembetulan 0… Sisa batas tunggu/).waitFor({timeout:8000});
  await downloadButton.waitFor({timeout:40000}).catch(async error=>{
    throw Error(await app.locator('#log').innerText(),{cause:error});
  });
  const elapsed=Math.round(performance.now()-started);
  ctx.off('page',onPage);
  assert.equal(spawned.length,0,'The automatic pull must use the original Coretax tab, even for a new-tab link.');
  assert.ok(visited.includes(pending),'The fixture must request a resource that never finishes.');
  assert.equal(await app.locator('#capture-progress').isHidden(),true);
  await downloadButton.click();
  const [download]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await download.path()));
  assert.equal(pkg.report.valid,true);
  const execution=pkg.manifest.eksekusi;
  assert.ok(execution,'The package should report acquisition and preparation separately.');
  assert.equal(execution.pembacaanCoretax.length,1);
  assert.equal(execution.pembacaanCoretax[0].status,'Selesai');
  assert.ok(execution.pembacaanCoretax[0].durasiMs>=5200);
  const stages=execution.pembacaanCoretax[0].tahap;
  assert.deepEqual(stages.map(stage=>stage.kode),['cariWp','sumberPendukung','sptdaftar','sptisi','kembali']);
  assert.ok(stages.find(stage=>stage.kode==='sptisi').durasiMs>=5200);
  assert.equal(stages.at(-1).selesai,execution.pembacaanCoretax[0].selesai);
  assert.ok(stages.every((stage,i)=>Number.isSafeInteger(stage.durasiMs)&&stage.durasiMs>=0&&
    (i===0||stage.mulai===stages[i-1].selesai)));
  assert.ok(Date.parse(execution.pembacaanCoretax[0].selesai)<=Date.parse(execution.penyiapanHasil.mulai));
  assert.ok(Number.isSafeInteger(execution.penyiapanHasil.durasiMs));
  assert.match(pkg.minutes,/Durasi pembacaan Coretax tercatat: .*detik/);
  assert.match(pkg.minutes,/Durasi penyiapan hasil: .*detik/);
  assert.match(pkg.minutes,/Durasi per tahap yang tercatat[\s\S]*Induk dan lampiran SPT: .*detik/);
  assert.equal(pkg.manifest.wp.npwp,wp);
  assert.ok(!pkg.manifest.cek.some(note=>note.kode==='AKUN'));
  const entry=pkg.entries.find(e=>e.cap.sumber==='sptdaftar');
  assert.deepEqual(entry.pages.flatMap(p=>p.Payload.Data.map(row=>row['Nomor Bukti Penerimaan'])),
    ['BPE-INDEX-JAN','BPE-INDEX-FEB','','','',''],JSON.stringify(pkg.manifest.cek));
  assert.deepEqual(entry.cap.halamanSumber.map(p=>p.pencocokan.nomorHalamanSumber),[1,2,3]);
  assert.ok(visited.filter(url=>url===list).length>=3,'The verified detail can be read after scanning the complete list with no First button.');
  assert.ok(visited.some(url=>url.endsWith('/simulasi-spt/INDEX-JAN')));
  assert.ok(!visited.some(url=>url.endsWith('/simulasi-spt/INDEX-FEB')));
  const details=pkg.entries.filter(e=>e.cap.sumber==='sptisi');
  assert.deepEqual(details.map(e=>e.path.split('/').at(-1)).sort(),['a1.json','induk.json']);
  assert.equal(new Set(details.map(e=>e.path.split('/').slice(0,-1).join('/'))).size,1);
  assert.ok(details.every(e=>/\/p00_cuplikan-[a-f0-9]{64}\//.test(e.path) && !e.cap.konteks.spt.recordId));
  assert.match(JSON.stringify(details),/Induk INDEX-JAN/);
  assert.equal(details.find(e=>e.path.endsWith('/a1.json')).pages[0].Payload.Data[0].DPP,'777');
  assert.doesNotMatch(JSON.stringify(details),/INDEX-FEB/);
  const [viewer]=await Promise.all([ctx.waitForEvent('page'),app.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await viewer.waitForFunction(owner=>document.querySelector('#taxpayer option:checked')?.textContent.includes(owner),wp);
  await viewer.locator('#navigation').getByRole('button',{name:'SPT',exact:true}).click();
  await viewer.locator('summary').getByText('Tabel SPT hasil tarikan',{exact:true}).click();
  await viewer.locator('summary').getByText('Daftar SPT dilaporkan',{exact:true}).click();
  const index=viewer.getByRole('table',{name:'Daftar SPT dilaporkan',exact:true});
  await index.getByRole('cell',{name:'BPE-INDEX-JAN',exact:true}).waitFor();
  assert.equal(await index.locator('tbody tr').count(),6);
  await index.getByRole('cell',{name:'BPE-INDEX-FEB',exact:true}).waitFor();
  const forms=viewer.getByRole('table',{name:'Daftar SPT',exact:true});
  await forms.getByRole('row').filter({hasText:/Januari 2025|2025-01/}).getByRole('button',{name:'Buka',exact:true}).click();
  const form=viewer.getByRole('dialog');
  await form.getByText('Induk INDEX-JAN',{exact:true}).waitFor();
  await form.getByText('BPE-INDEX-JAN',{exact:true}).waitFor();
  await form.getByRole('combobox',{name:'Induk / lampiran'}).selectOption('a1');
  await form.getByRole('cell',{name:'777',exact:true}).waitFor();
  assert.equal(source.url(),home);
  const preview=await ctx.newPage();
  await preview.goto(app.url());
  await configure(preview,wp);
  await preview.getByRole('button',{name:'Pratinjau WP',exact:true}).click();
  const plan=preview.getByRole('table',{name:'SPT dalam periode terpilih',exact:true});
  await plan.waitFor();
  assert.deepEqual((await plan.locator('tbody tr > *').allInnerTexts()).slice(0,2),['1','1']);
  await preview.locator('#preview-box').getByText(/5 baris di luar periode/).waitFor();
  await preview.waitForFunction(async url=>(await chrome.tabs.query({url:'https://coretax.intranet.pajak.go.id/*'})).every(tab=>tab.url===url),home);
  assert.equal(source.url(),home);
  const feb=new URL('/simulasi-spt/INDEX-FEB',list).href;
  const knownVatRoute=new URL('/returnsheets/id-ID/value-added-tax-return/'+list.split('/').at(-1)+
    '/00000000-0000-4000-8000-000000000020/VAT_VAT/00000000-0000-4000-8000-000000000021?view=true',list).href;
  const retryList=listed.replace('Februari 2025','Januari 2025')
    .replace('<td>Normal</td><td>Dilaporkan</td><td>BPE-INDEX-FEB','<td>Pembetulan 1</td><td>Dilaporkan</td><td>BPE-INDEX-FEB');
  routes.set(list,retryList.replace(jan,knownVatRoute));
  routes.set(feb,routes.get(jan).replaceAll('INDEX-JAN','INDEX-FEB').replace('>Normal<','>Pembetulan 1<'));
  routes.set(knownVatRoute,'<main><h1>Formulir dengan tampilan belum dikenali</h1><p>Bagian ini belum dapat diperiksa.</p></main>');
  const retry=await ctx.newPage();
  await retry.goto(app.url());
  await configure(retry,wp);
  await retry.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await retry.locator('#results summary').getByText(/Tarikan sebelumnya/).waitFor({timeout:25000}).catch(async error=>{
    throw Error(await retry.locator('#log').innerText(),{cause:error});
  });
  assert.match(await retry.locator('#status').innerText(),/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/);
  await retry.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [recoveredFile]=await Promise.all([retry.waitForEvent('download'),retry.locator('#package-dialog button[value=ok]').click()]);
  const recovered=await readPackage(await readFile(await recoveredFile.path()));
  assert.equal(recovered.report.valid,true);
  const savedParts=recovered.entries.filter(e=>e.cap.sumber==='sptisi');
  assert.deepEqual(savedParts.map(e=>e.cap.konteks.spt.pemb),[1,1]);
  const rejected=recovered.manifest.cek.find(note=>note.kode==='SPT-TAMPILAN'&&/Tampilan sudah dibuka/.test(note.pesan));
  assert.deepEqual(rejected?.konteksSpt,{jenis:'VAT_VATR',masa:'2025-01',pembetulan:0,
    formulirTerverifikasi:false,bagianTerbaca:0,halamanTerbaca:0});
  assert.equal(source.url(),home);
  routes.set(knownVatRoute,routes.get(jan));
  const retryStart=visited.length,retryVersion=retry.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
  await retryVersion.click();
  await retry.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:20000});
  await retryVersion.waitFor({state:'detached'});
  assert.ok(visited.slice(retryStart).includes(knownVatRoute));
  await retry.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [repairedFile]=await Promise.all([retry.waitForEvent('download'),retry.locator('#package-dialog button[value=ok]').click()]);
  const repaired=await readPackage(await readFile(await repairedFile.path()));
  assert.equal(repaired.report.valid,true);
  assert.deepEqual(repaired.entries.filter(e=>e.cap.sumber==='sptisi').map(e=>e.cap.konteks.spt.pemb).sort(),[0,0,1,1]);
  assert.deepEqual(repaired.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);

  const temporarilyMissing=new URL('/simulasi-spt/INDEX-DEFERRED',list).href;
  const amendmentRow=retryList.match(/<tr>(?:(?!<\/tr>).)*BPE-INDEX-FEB<\/td><\/tr>/s)[0];
  const deferredRow=amendmentRow.replace('<tr>','<tr id="deferred">').replaceAll('INDEX-FEB','INDEX-DEFERRED')
    .replace('Pembetulan 1','Pembetulan 2').replace(/<a [^>]*>Lihat SPT<\/a>/,
      '<button type="button" onclick="location.href=\''+temporarilyMissing+'\'">Lihat SPT</button>');
  const indexWithBoth=retryList.replace('</tbody>',deferredRow+'</tbody>')
    .replace('1 sampai 2 dari 2 baris','1 sampai 3 dari 3 baris');
  const absentAction=amendmentRow.replace(/<a [^>]*>Lihat SPT<\/a>/,'');
  const normalForm=routes.get(jan),amendedForm=routes.get(feb);
  routes.set(temporarilyMissing,amendedForm.replaceAll('INDEX-FEB','INDEX-DEFERRED').replace('Pembetulan 1','Pembetulan 2'));
  routes.set(jan,normalForm+'<script>sessionStorage.unavailableAmendment="1";</script>');
  routes.set(list,indexWithBoth.replace(amendmentRow,absentAction)+
    '<script>function removeLateRow(){if(sessionStorage.unavailableAmendment){document.getElementById("deferred")?.remove();'+
    'document.querySelector(".p-paginator-current").textContent="Menampilkan 1 sampai 2 dari 2 baris";}}removeLateRow();'+
    'addEventListener("pageshow",removeLateRow);</script>');
  const stalled=await ctx.newPage();await stalled.goto(app.url());await configure(stalled,wp);
  const stalledTabs=[];
  const observeStalledTabs=tab=>stalledTabs.push(tab);
  ctx.on('page',observeStalledTabs);
  await stalled.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  const stalledStatus=stalled.locator('#status');
  await stalledStatus.getByText(/(?:Hasil sebagian tersimpan|Tarikan selesai) untuk NPWP/).waitFor();
  assert.match(await stalledStatus.innerText(),/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/);
  const stalledDownload=async()=>{
    await stalled.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
    const [file]=await Promise.all([stalled.waitForEvent('download'),stalled.locator('#package-dialog button[value=ok]').click()]);
    return readPackage(await readFile(await file.path()));
  };
  const stalledPackage=await stalledDownload();
  assert.equal(stalledPackage.report.valid,true);
  assert.deepEqual(stalledPackage.entries.filter(e=>e.cap.sumber==='sptisi').map(e=>e.cap.konteks.spt.pemb),[0,0]);
  const missingAction=stalledPackage.manifest.cek.find(note=>note.kode==='SPT-TAMPILAN'&&/tombol lihat/.test(note.pesan));
  assert.equal(missingAction?.konteksSpt.pembetulan,1);
  const deferred=stalledPackage.manifest.cek.find(note=>note.kode==='ANTREAN-SPT');
  assert.deepEqual(deferred?.versiSpt,[{jenis:'VAT_VATR',masa:'2025-01',pembetulan:2}]);
  routes.set(jan,normalForm);routes.set(list,indexWithBoth);
  await stalled.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true}).click();
  await stalled.locator('#stop').waitFor();
  await stalled.waitForFunction(()=>document.querySelector('#stop').hidden);
  assert.match(await stalledStatus.innerText(),/Tarikan selesai untuk NPWP/,await stalled.locator('#log').innerText());
  const resolved=await stalledDownload();
  assert.equal(resolved.report.valid,true);
  assert.deepEqual(resolved.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);
  assert.deepEqual(resolved.entries.filter(e=>e.cap.sumber==='sptisi').map(e=>e.cap.konteks.spt.pemb).sort(),[0,0,1,1,2,2]);
  assert.ok(!resolved.manifest.cek.some(note=>note.kode==='ANTREAN-SPT'));
  const versions=compareCaptures(resolved,stalledPackage).rincianSptPeriodeBersama.perVersi;
  assert.deepEqual(versions.find(version=>version.pembetulan===2).antreanTertunda,
    {acuan:[],pembanding:[stalledPackage.manifest.cek.indexOf(deferred)+1]});
  assert.ok(!versions.find(version=>version.pembetulan===1).antreanTertunda);
  assert.equal(stalledTabs.length,0);
  ctx.off('page',observeStalledTabs);
  await stalled.close();
  routes.set(list,retryList);
  const knownFeb=routes.get(feb);
  const third=new URL('/simulasi-spt/INDEX-THIRD',list).href;
  const secondRow=routes.get(list).match(/<tr>(?:(?!<\/tr>).)*BPE-INDEX-FEB<\/td><\/tr>/s)[0];
  const thirdRow=secondRow.replaceAll('INDEX-FEB','INDEX-THIRD').replace('Pembetulan 1','Pembetulan 2');
  routes.set(list,routes.get(list).replace('</ul>','<li><a href="'+profile+'">Informasi Umum Wajib Pajak</a></li></ul>')
    .replace('</tbody>',thirdRow+'</tbody>').replace('1 sampai 2 dari 2 baris','1 sampai 3 dari 3 baris'));
  routes.set(third,knownFeb.replaceAll('INDEX-FEB','INDEX-THIRD').replace('>Pembetulan 1<','>Pembetulan 2<'));
  routes.set(profile,'<dl><dt>NPWP</dt><dd>'+wp+'</dd></dl>'+
    '<button type="button" role="tab" aria-selected="true" aria-controls="bank-panel">Rekening Bank</button>'+
    '<section id="bank-panel" role="tabpanel"><div class="p-datatable"><table><thead>'+
    '<tr><th>Nomor Rekening Bank</th><th>Nama Pemilik Rekening</th></tr></thead>'+
    '<tbody><tr><td>000001</td><td>Badan fiktif</td></tr></tbody></table>'+
    '<span class="p-paginator-current">Menampilkan 1 sampai 1 dari 1 baris</span></div></section>');
  routes.set(jan,knownFeb.replaceAll('INDEX-FEB','INDEX-JAN').replace('>Pembetulan 1<','>Normal<')
    .replace('</table></section>','</table><span role="status">Menampilkan 1 sampai 1 dari 1 baris</span></section>'));
  routes.set(feb,'<main><h1>Menunggu halaman pembetulan</h1></main>');
  const interrupted=await ctx.newPage();
  await interrupted.goto(app.url());
  await configure(interrupted,wp);
  await interrupted.locator('#sources input[value=bank]').check();
  await interrupted.locator('#sources input[value=sptarsip]').check();
  const profilePage=routes.get(profile);
  routes.set(profile,'<p>Menunggu profil WP</p>');
  const interruptionTabs=[];
  const observeTabs=tab=>interruptionTabs.push(tab);
  ctx.on('page',observeTabs);
  await interrupted.getByRole('button',{name:'Pratinjau WP',exact:true}).click();
  await source.waitForURL(profile);
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await app.locator('#notice').filter({hasText:'Tarikan sedang berjalan pada tab penarik lainnya.'}).waitFor();
  await interrupted.getByRole('button',{name:'Hentikan pembacaan SPT',exact:true}).click();
  await interrupted.locator('#preview-read-status').getByText('Pembacaan dihentikan.',{exact:true}).waitFor();
  await interrupted.waitForFunction(()=>!document.querySelector('#preview').disabled);
  assert.equal(source.url(),home,'An interrupted profile preview should restore the original tab.');
  assert.equal(interruptionTabs.length,0);
  routes.set(profile,profilePage);
  await interrupted.getByRole('button',{name:'Pratinjau WP',exact:true}).click();
  await interrupted.getByText('Rincian versi SPT dan bagian yang tersedia',{exact:true}).click();
  await interrupted.locator('#capture-progress').waitFor({state:'hidden'});
  const normalChoice=interrupted.getByRole('checkbox',{name:/Pilih Masa PPN · 2025-01 · pembetulan 0/});
  await normalChoice.uncheck();await normalChoice.check();
  await interrupted.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await source.waitForURL(feb);
  await interrupted.getByRole('button',{name:'Hentikan',exact:true}).click();
  const resume=interrupted.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
  await resume.waitFor();
  assert.equal(visited.includes(third),false);
  assert.equal(source.url(),home,'The verified single tab should be returned to the signed-in home after a stop.');
  const storedPages=await interrupted.evaluate(async()=>{
    const {items}=await import('./app-vault.js');
    const job=(await items()).find(item=>item.kind==='job');
    return {revisions:job?.plan.entries.filter(entry=>entry.source==='sptisi').map(entry=>entry.detailProof.revision),
      completed:Object.values(job?.acquisition.completedSpt||{})};
  });
  assert.deepEqual(storedPages,{revisions:[0,0],completed:[{recordId:'',receipt:'BPE-INDEX-JAN',parts:['a1','induk']}]});
  await interrupted.getByRole('button',{name:'Simpan hasil sementara',exact:true}).click();
  await interrupted.locator('#status').getByText(/berkas sementara disimpan/).waitFor();
  await interrupted.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [partialFile]=await Promise.all([interrupted.waitForEvent('download'),interrupted.locator('#package-dialog button[value=ok]').click()]);
  const partial=await readPackage(await readFile(await partialFile.path()));
  assert.ok(partial.report.valid);
  assert.deepEqual(partial.manifest.cek.filter(note=>note.kode==='ANTREAN-SPT').map(note=>note.pesan),
    ['1 versi SPT belum dicoba dibuka. Pembacaan dihentikan.']);
  assert.ok(!partial.manifest.cek.some(note=>note.kode==='SPT-TAMPILAN'&&note.pesan.includes('pembetulan 2')));
  routes.set(feb,knownFeb);
  const fourth=new URL('/simulasi-spt/INDEX-FOURTH',list).href;
  const fourthRow=secondRow.replaceAll('INDEX-FEB','INDEX-FOURTH').replace('Pembetulan 1','Pembetulan 3');
  const beforeNewAmendment=routes.get(list);
  routes.set(fourth,knownFeb.replaceAll('INDEX-FEB','INDEX-FOURTH').replace('>Pembetulan 1<','>Pembetulan 3<'));
  routes.set(list,beforeNewAmendment.replace('<tbody>','<tbody>'+fourthRow)
    .replace('1 sampai 3 dari 3 baris','1 sampai 4 dari 4 baris'));
  const beforeResume=visited.length;
  await resume.click();
  await interrupted.locator('#status').getByText(/Hasil sebagian tersimpan.*Daftar SPT diarsipkan/).waitFor();
  await resume.waitFor();
  ctx.off('page',observeTabs);
  assert.equal(interruptionTabs.length,0);
  assert.equal(source.url(),home);
  assert.equal(visited.slice(beforeResume).includes(jan),false,'A version with a verified complete pass must be reused without reopening the form.');
  assert.equal(visited.slice(beforeResume).includes(profile),false,'A complete bank source must be reused even when another chosen source is missing.');
  assert.ok(visited.slice(beforeResume).includes(feb));
  assert.ok(visited.slice(beforeResume).includes(third));
  assert.ok(visited.slice(beforeResume).includes(fourth),'Resume must discover a newly filed amendment within the assignment.');
  assert.match(await interrupted.locator('#log').innerText(),/1 versi SPT memakai hasil lengkap dari tarikan tersimpan/);
  assert.match(await interrupted.locator('#log').innerText(),/1 sumber lengkap dari tarikan tersimpan dipakai kembali/);
  const completed=interrupted.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true});
  await completed.click();
  const [continuedFile]=await Promise.all([interrupted.waitForEvent('download'),interrupted.locator('#package-dialog button[value=ok]').click()]);
  const continued=await readPackage(await readFile(await continuedFile.path()));
  assert.ok(continued.report.valid);
  assert.equal(continued.entries.find(e=>e.cap.sumber==='sptdaftar')?.cap.baris,4);
  const bank=continued.entries.find(e=>e.cap.sumber==='bank');
  assert.equal(bank?.cap.lengkap,true);
  assert.equal(bank.cap.baris,1);
  assert.ok(continued.manifest.cek.some(note=>note.pesan?.includes('Daftar SPT diarsipkan · Tautan')));
  assert.ok(!continued.manifest.cek.some(note=>note.kode==='ANTREAN-SPT'));
  const attempts=continued.manifest.eksekusi.pembacaanCoretax;
  assert.deepEqual(attempts.map(item=>item.status),['Dihentikan','Sebagian']);
  assert.ok(attempts.every(item=>item.tahap.find(stage=>stage.kode==='sptisi')?.selesai));
  assert.equal(partial.manifest.eksekusi.pembacaanCoretax[0].tahap.at(-1).kode,'kembali');
  assert.ok(Date.parse(attempts[0].selesai)<=Date.parse(attempts[1].mulai));
  assert.ok(attempts.every(item=>Number.isSafeInteger(item.durasiMs)&&item.durasiMs>0));
  assert.deepEqual(continued.entries.filter(e=>e.cap.sumber==='sptisi').map(e=>[e.cap.konteks.spt.pemb,e.cap.konteks.bagian]).sort(),
    [[0,'a1'],[0,'induk'],[1,'a1'],[1,'induk'],[2,'a1'],[2,'induk'],[3,'a1'],[3,'induk']]);
  interrupted.once('dialog',dialog=>dialog.accept());
  await interrupted.getByRole('button',{name:'Akhiri antrean',exact:true}).click();
  await resume.waitFor({state:'detached'});
  await completed.waitFor();

  routes.set(list,beforeNewAmendment);
  const beforeWithholding={list:routes.get(list),jan:routes.get(jan),feb:routes.get(feb)};
  const withholdingType='SPT Masa PPh 21/26';
  const withholdingIndex=beforeWithholding.list.replaceAll('SPT Masa PPN',withholdingType).replace(thirdRow.replaceAll('SPT Masa PPN',withholdingType),'')
    .replace('1 sampai 3 dari 3 baris','1 sampai 2 dari 2 baris');
  const withholdingForm=(markup,status)=>markup.replaceAll('SPT Masa PPN',withholdingType)
    .replace(/<section aria-label="Lampiran A1">[\s\S]*?<\/section>/,
      '<section aria-label="Lampiran 1A"><table><thead><tr><th>Nomor Bukti Potong</th><th>STATUS</th><th>DPP</th></tr></thead>'+
      '<tbody><tr><td>BUKTI-UJI</td><td>'+status+'</td><td>100</td></tr></tbody></table>'+
      '<span role="status">Menampilkan 1 sampai 1 dari 1 baris</span></section>');
  routes.set(list,withholdingIndex);
  routes.set(jan,withholdingForm(beforeWithholding.jan,''));
  routes.set(feb,'<main>Menunggu halaman pembetulan</main>');
  const payroll=await ctx.newPage();
  try{
    await payroll.goto(app.url());
    await configure(payroll,wp);
    await payroll.locator('#forms input[value=VAT_VATR]').uncheck();
    await payroll.locator('#forms input[value=ICT_WITR]').check();
    await payroll.locator('#start').click();
    await source.waitForURL(feb);
    await payroll.locator('#stop').click();
    const continuePayroll=payroll.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
    await continuePayroll.waitFor();
    const legacy=await payroll.evaluate(async()=>{
      const {items,jobCheckpoint}=await import('./app-vault.js');
      const job=(await items()).find(item=>item.kind==='job');
      const entry=job.plan.entries.find(item=>item.detailProof?.part==='l1a');
      const checkpoint=jobCheckpoint(job,{saved:true});
      const checked=entry.proof.statusBuktiDiperiksaUlang;
      delete entry.proof.statusBuktiDiperiksaUlang;
      checkpoint.touch(entry);
      await checkpoint.persist();
      return {checked,complete:Object.values(job.acquisition.completedSpt).some(proof=>proof.parts.includes('l1a'))};
    });
    assert.deepEqual(legacy,{checked:true,complete:true});
    routes.set(jan,withholdingForm(beforeWithholding.jan,'Pembetulan'));
    routes.set(feb,withholdingForm(knownFeb,'Normal'));
    const before=visited.length;
    ctx.on('page',observeTabs);
    await continuePayroll.click();
    const latest=payroll.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true});
    await payroll.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor();
    ctx.off('page',observeTabs);
    assert.ok(visited.slice(before).includes(jan));
    assert.equal(interruptionTabs.length,0);
    assert.equal(source.url(),home);
    await latest.click();
    const [file]=await Promise.all([payroll.waitForEvent('download'),payroll.locator('#package-dialog button[value=ok]').click()]);
    const pkg=await readPackage(await readFile(await file.path()));
    assert.ok(pkg.report.valid);
    const primary=pkg.entries.find(e=>e.path.startsWith('spt/PPH2126/2025-01/p00_')&&e.path.endsWith('/l1a.json'));
    assert.equal(primary.pages[0].Payload.Data[0].STATUS,'Pembetulan');
    assert.equal(pkg.entries.find(e=>e.path===primary.cap.cuplikanSpt.pembanding[0]).pages[0].Payload.Data[0].STATUS,'');
  }finally{
    for(const [url,markup] of [[list,beforeWithholding.list],[jan,beforeWithholding.jan],[feb,beforeWithholding.feb]])routes.set(url,markup);
    await payroll.close();
  }

  routes.set(feb,'<main><h1>Menunggu halaman pembetulan</h1><input aria-label="Isian uji" value="awal"></main>');
  await interrupted.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await source.waitForURL(feb);
  const modified=source.getByRole('textbox',{name:'Isian uji'});
  await modified.fill('diubah');
  await interrupted.getByRole('button',{name:'Hentikan',exact:true}).click();
  await resume.waitFor();
  assert.equal(source.url(),feb);
  assert.equal(await modified.inputValue(),'diubah');
  await interrupted.locator('#status').getByText(/Buka kembali beranda Coretax dengan akun penugasan/).waitFor();
  await source.goto('about:blank');
  const disconnected=await ctx.newPage();
  await disconnected.goto(app.url());
  await configure(disconnected,other);
  await disconnected.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await disconnected.locator('#log').getByText(/Buka beranda Coretax dan login dengan akun penugasan/).waitFor();
  await disconnected.waitForFunction(async()=>!(await chrome.tabs.query({url:'https://coretax.intranet.pajak.go.id/*'})).length);
  assert.deepEqual(blocked,[]);
  console.log('Mulai tarik memakai satu tab dalam '+elapsed+' ms dengan satu aset tertahan. Pemulihan dan Lanjutkan dari beranda berjalan tanpa membuka tab tambahan.');
} finally {
  await close();
}
