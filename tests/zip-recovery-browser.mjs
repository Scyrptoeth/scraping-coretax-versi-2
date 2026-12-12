import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalogue,forms} from '../extension/app-data.js';
import {completeView} from '../extension/app-spt-snapshots.js';
import {createPackage,readPackage} from '../extension/archive/package.js';
import {readZip,utf8,writeZip} from '../extension/archive/zip.js';
import {home,list,other,wp,launchHomeFixture} from './scraper-home-fixture.mjs';

const sourceIds=catalogue.flatMap(([,group])=>group.map(([id])=>id));
const selected=['bank','sptdaftar','sptisi'];
const fullSelection=sourceIds.filter(id=>id!=='sptarsip');
const types=forms.map(([type])=>type);
const jan=new URL('/simulasi-spt/INDEX-JAN',list).href;
const feb=new URL('/simulasi-spt/INDEX-FEB',list).href;
const profile=new URL('/registration/id-ID/general-information/'+list.split('/').at(-1),list).href;
const retainBank='REKENING-FIKTIF-LAMA',retainAnnex='LAMPIRAN-FIKTIF-LAMA',newAnnex='LAMPIRAN-FIKTIF-BARU';
const upload=bytes=>({name:'CoretaxV2_simulasi.zip',mimeType:'application/zip',buffer:bytes});
const resume=page=>page.locator('#pending-jobs').getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
const restore=page=>page.locator('#pending-jobs').getByRole('button',{name:'Muat penugasan tersimpan',exact:true});

function bankPage(value){
  return '<dl><dt>NPWP</dt><dd>'+wp+'</dd></dl>'+
    '<button role="tab" aria-selected="true" aria-controls="bank-panel">Rekening Bank</button>'+
    '<section id="bank-panel" role="tabpanel"><div class="p-datatable"><table><thead>'+
    '<tr><th>Nomor Rekening Bank</th><th>Nama Pemilik Rekening</th></tr></thead>'+
    '<tbody><tr><td>000001</td><td>'+value+'</td></tr></tbody></table>'+
    '<span class="p-paginator-current">Menampilkan 1 sampai 1 dari 1 baris</span></div></section>';
}

function annexPage(base,value){
  return base.replace('</main>','<section aria-label="Lampiran A1"><table><thead><tr><th>Uraian</th></tr></thead>'+
    '<tbody><tr><td>'+value+'</td></tr></tbody></table><span role="status">Menampilkan 1 sampai 1 dari 1 baris</span></section></main>');
}

async function choose(page,group,values){
  for(const summary of await page.locator('#'+group+' details > summary').all()) {
    if(!await summary.evaluate(el=>el.parentElement.open)) await summary.click();
  }
  for(const input of await page.locator('#'+group+' input').all())await input.setChecked(values.includes(await input.inputValue()));
}

async function checkScope(page,sources){
  const options=async id=>page.locator('#'+id+' input:checked').evaluateAll(inputs=>inputs.map(input=>input.value));
  assert.equal(await page.locator('#ids').inputValue(),wp);
  assert.equal(await page.locator('#officer').inputValue(),'Penguji simulasi');
  assert.equal(await page.locator('#role').inputValue(),'ar');
  assert.equal(await page.locator('#basis').inputValue(),'SP2DK');
  assert.equal(await page.locator('#letter').inputValue(),'UJI-PEMULIHAN-01');
  assert.equal(await page.locator('#date').inputValue(),'2026-01-01');
  assert.equal(await page.locator('#year-start').inputValue(),'2023');
  assert.equal(await page.locator('#month-start').inputValue(),'01');
  assert.equal(await page.locator('#year-end').inputValue(),'2025');
  assert.equal(await page.locator('#month-end').inputValue(),'12');
  assert.deepEqual(await options('sources'),sources);
  assert.deepEqual(await options('forms'),types);
}

async function storedJobIds(page){
  return page.evaluate(async()=>{
    const vault=await import('./app-vault.js');
    return (await vault.items()).filter(item=>item.kind==='job').map(item=>item.id);
  });
}

async function downloadResult(page){
  await page.locator('.top-nav [data-page="results"]').click();
  await page.getByRole('table',{name:'Tarikan terakhir per WP',exact:true})
    .getByRole('button',{name:'Unduh paket',exact:true}).click({timeout:90000});
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#package-dialog button[value=ok]').click()]);
  const bytes=await readFile(await download.path());
  const result=await readPackage(bytes);
  assert.ok(result.report.valid,result.report.issues.join('\n'));
  return {bytes,result};
}

const {ctx,routes,blocked,visited,close}=await launchHomeFixture();
try {
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const url=new URL('/app.html',worker.url()).href;
  const openApp=async()=>{const page=await ctx.newPage();await page.goto(url);return page;};
  const openHome=async()=>{const page=await ctx.newPage();await page.goto(home);return page;};
  routes.set(home,routes.get(home)+'<button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">'+
    '<span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji simulasi</span></span>'+
    '<span class="tw-profile-imp-chip">Definitif</span></button>');
  const bothMonths=routes.get(list).replace('</ul>','<li><a href="'+profile+'">Informasi Umum Wajib Pajak</a></li></ul>');
  const febRow=bothMonths.match(/<tr>(?:(?!<\/tr>).)*BPE-INDEX-FEB<\/td><\/tr>/s)[0];
  routes.set(list,bothMonths.replace(febRow,'').replace('1 sampai 2 dari 2 baris','1 sampai 1 dari 1 baris'));
  const janMarkup=routes.get(jan);
  routes.set(jan,annexPage(janMarkup,retainAnnex));
  routes.set(profile,bankPage(retainBank));

  let source=await openHome();
  let app=await openApp();
  await app.locator('#ids').fill(wp);
  await app.locator('#officer').fill('Penguji simulasi');
  await app.locator('#role').selectOption('ar');
  await app.locator('#basis').selectOption('SP2DK');
  await app.locator('#more').click();
  await app.locator('#letter').fill('UJI-PEMULIHAN-01');
  await app.locator('#date').fill('2026-01-01');
  await app.locator('#next').click();
  await app.locator('#year-start').selectOption('2023');
  await app.locator('#month-start').selectOption('01');
  await app.locator('#year-end').selectOption('2025');
  await app.locator('#month-end').selectOption('12');
  await choose(app,'sources',selected);
  await choose(app,'forms',types);
  await app.locator('[data-step="3"]').click();
  await app.locator('#consent').check();
  await app.locator('#start').click();
  const {bytes,result:original}=await downloadResult(app);
  assert.equal(original.entries.find(entry=>entry.cap.sumber==='bank')?.cap.lengkap,true);
  const oldAnnex=original.entries.find(entry=>entry.cap.sumber==='sptisi'&&entry.cap.konteks.bagian==='a1');
  assert.ok(oldAnnex&&completeView(oldAnnex)&&JSON.stringify(oldAnnex.pages).includes(retainAnnex));
  assert.deepEqual(await storedJobIds(app),[],'The original run did not finish cleanly.');
  await source.close();
  await app.close();

  app=await openApp();
  const beforeRestore=visited.length;
  assert.equal(await app.locator('#consent').isChecked(),false);
  await app.locator('#recovery-panel summary').click();
  const changed=await readZip(bytes);
  changed.get('data/'+oldAnnex.path).data=utf8.encode(JSON.stringify({cap:oldAnnex.cap,pages:[]}));
  const changedZip=await writeZip([...changed].map(([name,{data}])=>({name,data})));
  await app.locator('#recovery-package').setInputFiles(upload(Buffer.from(await changedZip.arrayBuffer())));
  await app.locator('#recovery-status').getByText(/integritas paket gagal/i).waitFor();
  assert.ok(await app.locator('#recovery-save').isDisabled());
  await app.locator('#ids').fill(other);
  await app.locator('#recovery-package').setInputFiles(upload(bytes));
  await app.locator('#recovery-status').getByText(/NPWP.*berbeda/).waitFor();
  assert.ok(await app.locator('#recovery-save').isDisabled());
  assert.deepEqual(await storedJobIds(app),[]);

  await app.locator('#ids').fill('');
  await app.locator('#recovery-package').setInputFiles(upload(bytes));
  await app.locator('#recovery-save').click();
  await resume(app).waitFor();
  const stored=await storedJobIds(app);
  assert.equal(stored.length,1);
  assert.equal(visited.length,beforeRestore,'Uploading and saving the queue contacted the Coretax fixture.');
  await app.close();

  app=await openApp();
  await restore(app).click();
  await checkScope(app,selected);
  assert.equal(await app.locator('#consent').isChecked(),false);
  await resume(app).click();
  await app.locator('#notice').getByText(/centang pernyataan kerahasiaan/).waitFor();
  await app.locator('[data-step="3"]').click();
  await app.locator('#consent').check();
  await resume(app).click();
  await app.locator('#notice').getByText(/buka beranda Coretax.*login/i).waitFor();
  assert.deepEqual(await storedJobIds(app),stored);
  assert.equal(visited.length,beforeRestore,'A restore attempt without a signed-in tab contacted the fixture.');

  const duplicate=await openApp();
  await resume(duplicate).waitFor();
  await duplicate.locator('#recovery-panel summary').click();
  await duplicate.locator('#recovery-package').setInputFiles(upload(bytes));
  await duplicate.locator('#recovery-save').click();
  await duplicate.locator('#recovery-status').getByText(/sudah ada antrean tersimpan/i).waitFor();
  assert.deepEqual(await storedJobIds(duplicate),stored,'A repeated import changed the saved queue.');
  await duplicate.close();
  const audit=await app.evaluate(async()=>(await (await import('./app-vault.js')).auditRows()).map(row=>row.event));
  assert.equal(audit.filter(event=>event==='Mulai tarik').length,1,'Saving or rejecting a recovery incorrectly recorded a new capture.');
  assert.equal(audit.filter(event=>event==='Pulihkan antrean dari ZIP').length,1);

  routes.set(list,bothMonths);
  routes.set(jan,annexPage(janMarkup,'JANGAN-TIMPA-LAMPIRAN'));
  routes.set(feb,annexPage(janMarkup.replaceAll('INDEX-JAN','INDEX-FEB').replaceAll('Januari','Februari'),newAnnex));
  routes.set(profile,bankPage('JANGAN-TIMPA-REKENING'));
  source=await openHome();
  const afterLogin=visited.length;
  const extraTabs=[];
  const observe=page=>extraTabs.push(page);
  ctx.on('page',observe);
  await resume(app).click();
  await resume(app).waitFor({state:'detached',timeout:90000}).catch(async error=>{
    throw Error('Resume did not finish: '+await app.locator('#status').innerText()+' '+await app.locator('#log').innerText(),{cause:error});
  });
  ctx.off('page',observe);
  const resumedRequests=visited.slice(afterLogin);
  assert.equal(source.url(),home);
  assert.equal(extraTabs.length,0,'The recovered queue opened an additional tab.');
  assert.ok(resumedRequests.includes(list),'The current submission directory was not checked.');
  assert.ok(resumedRequests.includes(feb),'The new submission was not read.');
  assert.ok(!resumedRequests.includes(profile),'A source with valid complete evidence was read again.');
  const {result:resumed}=await downloadResult(app);
  assert.equal(resumed.entries.find(entry=>entry.cap.sumber==='sptdaftar')?.cap.baris,2);
  const bank=resumed.entries.find(entry=>entry.cap.sumber==='bank');
  assert.equal(bank?.cap.lengkap,true);
  assert.ok(JSON.stringify(bank.pages).includes(retainBank));
  const retained=resumed.entries.find(entry=>entry.path===oldAnnex.path);
  assert.deepEqual(retained?.pages,oldAnnex.pages,'The valid archived attachment was lost. '+await app.locator('#log').innerText());
  assert.equal(retained.cap.halamanSumber[0].pencocokan.hasilSebelumnya.shaManifest,original.report.manifestHash);
  assert.ok(resumed.entries.some(entry=>entry.cap.konteks.bagian==='a1'&&JSON.stringify(entry.pages).includes(newAnnex)),
    'The new attachment was not included.');
  assert.ok(!resumed.entries.some(entry=>JSON.stringify(entry.pages).includes('JANGAN-TIMPA-LAMPIRAN')),
    'The valid archived attachment was replaced.');
  await assert.rejects(app.evaluate(async id=>(await import('./app-vault.js')).readJobArchive(id),stored[0]),
    /sudah tidak tersedia/,'Finishing recovery left an orphaned archive.');
  assert.deepEqual(blocked,[]);

  await source.close();
  await app.close();
  app=await openApp();
  const scopedZip=await createPackage({meta:{...original.manifest,opsi:{...original.manifest.opsi,sumber:fullSelection}},entries:original.entries});
  const beforeFullRestore=visited.length;
  await app.locator('#recovery-panel summary').click();
  await app.locator('#recovery-package').setInputFiles(upload(Buffer.from(await scopedZip.arrayBuffer())));
  await app.locator('#recovery-save').click();
  await restore(app).click();
  assert.equal(fullSelection.length,21);
  assert.ok(fullSelection.includes('bpterbit'));
  assert.equal(types.length,6);
  await checkScope(app,fullSelection);
  assert.equal(visited.length,beforeFullRestore);
  console.log('ZIP recovery preserves assignments offline and reuses valid evidence after the synthetic login.');
} finally {await close();}
