import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {compareCaptures} from '../scripts/compare-captures.mjs';
import {home,launchHomeFixture,list,origin,search,wp} from './scraper-home-fixture.mjs';

const {ctx,routes,visited,blocked,close}=await launchHomeFixture();
try{
  const owner=list.split('/').at(-1),profileId='00000000-0000-4000-8000-000000000003';
  routes.set(home,`<nav><a href="${search}">SPT per Wajib Pajak</a></nav>
    <button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">
    <span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji fiktif</span></span>
    <span class="tw-profile-imp-chip">Definitif</span></button>`);
  const field=(label,value)=>`<div class="form-group row"><label>${label}</label><input disabled value="${value}"></div>`;
  const vatSummary=[
    ['Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)','Harga Jual (Rupiah)',88],
    ['Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)','DPP',88],
    ['Pajak keluaran yang harus dipungut sendiri','PPN',8],
    ['Pajak masukan yang dapat diperhitungkan (II.G)','PPN',8],
    ['PPN kurang atau (lebih) bayar (III.A - III.B - III.C - III.D)','PPN',0]
  ].map(([label,unit,value])=>`<input readonly aria-label="${label} · ${unit}" value="${value}">`).join('');
  const annex=(part,amount)=>`<section aria-label="Lampiran ${part}">
    <table><thead><tr><th>No.</th><th>DPP</th></tr></thead>
    <tbody><tr><td>1</td><td>${amount}</td></tr></tbody></table>
    <span class="p-paginator-current">Menampilkan 1 sampai 1 dari 1 baris</span></section>`;
  const records=[['INDEX-JAN','01'],['INDEX-FEB','02']];
  let januaryUrl,februaryUrl;
  let index=routes.get(list).replace('<th>ID SPT</th>','');
  for(const [record,month] of records){
    const id=owner.slice(0,-1)+(month==='01'?'4':'5');
    const url=`${origin}/returnsheets/id-ID/value-added-tax-return/${owner}/${id}/VAT_VAT/${profileId}?view=true`;
    const first=month==='01';
    if(first)januaryUrl=url;
    else februaryUrl=url;
    index=index.replace('<td>'+record+'</td>','').replace(`${origin}/simulasi-spt/${record}`,url);
    // The complete list can link the first row to the exact form even without a receipt.
    if(first)index=index.replace('<td>BPE-'+record+'</td>','<td></td>');
    routes.set(url,`<main><h3>SURAT PEMBERITAHUAN MASA PAJAK PERTAMBAHAN NILAI (SPT MASA PPN)</h3>
      ${field('NPWP',wp)}${field('Periode',month+'2025')}${field('Normal/Pembetulan','Normal')}
      <section aria-label="Induk SPT">${vatSummary}</section>
      ${first?'<section aria-label="Lampiran A1" aria-busy="true">Menunggu tabel</section>':annex('A1',122)}
      ${annex('B2',first?777:888)}</main>`);
  }
  routes.set(list,index);
  const source=ctx.pages()[0];await source.goto(home);
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();await app.clock.install();await app.goto(new URL('app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);await app.locator('#officer').fill('Penguji fiktif');
  for(const field of ['year-start','year-end'])await app.locator('#'+field).selectOption('2025');
  await app.locator('#month-start').selectOption('01');await app.locator('#month-end').selectOption('02');
  for(const item of await app.locator('#sources input').all())await item.setChecked(['sptdaftar','sptisi'].includes(await item.inputValue()));
  for(const item of await app.locator('#forms input').all())await item.setChecked((await item.inputValue())==='VAT_VATR');
  await app.locator('#consent').check();
  let newTabs=0;
  ctx.on('page',()=>newTabs++);
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  const waiting=app.locator('#status').getByText(/Menunggu Coretax selesai memuat formulir SPT 2025-01.*Sisa batas tunggu/);
  const retryNotice=app.locator('#log').getByText(/Mencoba ulang sekali sumber yang belum selesai/);
  async function expireFirstAndRetry(){
    const previous=await retryNotice.count();
    await app.clock.fastForward(121000);
    await retryNotice.nth(previous).waitFor({timeout:20000});
    await waiting.waitFor({timeout:20000});
    await app.clock.fastForward(121000);
  }
  await waiting.waitFor({timeout:30000});
  const waitingText=await waiting.textContent();
  await expireFirstAndRetry();
  const download=app.getByRole('button',{name:'Unduh paket',exact:true});
  await app.locator('#status').getByText(/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/).waitFor({timeout:20000});
  await download.click({timeout:20000});
  const [file]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await file.path()));
  assert.ok(pkg.report.valid);
  assert.match(pkg.manifest.cek.find(item=>item.kode==='TARIKAN-SEBAGIAN')?.pesan??'',/Lanjutkan NPWP/);
  const part=(month,name)=>pkg.entries.find(e=>e.path.startsWith(`spt/PPN/2025-${month}/`)&&e.path.endsWith('/'+name+'.json'));
  assert.equal(part('01','a1'),undefined);
  assert.ok(part('01','induk'),JSON.stringify(pkg.entries.map(e=>e.path)));
  assert.equal(part('01','b2')?.pages[0].Payload.Data[0].DPP,'777','a healthy sibling must survive a timed-out panel');
  assert.equal(part('02','b2')?.pages[0].Payload.Data[0].DPP,'888');
  assert.match(waitingText,/lampiran A1/);
  const issue=pkg.manifest.cek.find(item=>item.kode==='SPT-TAMPILAN'&&item.konteksSpt?.halamanTerbaca===2&&
    /Lampiran A1 · Bagian SPT belum selesai dimuat dalam 2 menit/.test(item.pesan));
  assert.deepEqual(issue?.konteksSpt,{jenis:'VAT_VATR',masa:'2025-01',pembetulan:0,
    formulirTerverifikasi:true,bagianTerbaca:2,halamanTerbaca:2});
  const observed=pkg.entries.find(e=>e.cap.sumber==='sptdaftar').cap.bagianSptTeramati;
  const failed=observed.find(item=>item.failed&&item.cap.konteks.bagian==='a1');
  const b2=part('01','b2');
  assert.equal(failed?.cap.konteks.spt.recordId,b2.cap.konteks.spt.recordId);
  const comparison=compareCaptures(pkg,pkg).rincianSptPeriodeBersama;
  const januaryResult=comparison.perVersi.find(row=>row.masa==='2025-01');
  assert.deepEqual(januaryResult.kendalaPembacaan.pembanding.find(note=>note.halamanTerbaca===2),{
    formulirTerverifikasi:true,bagianTerbaca:2,halamanTerbaca:2,nomorCatatan:pkg.manifest.cek.indexOf(issue)+1
  });
  assert.equal(visited.filter(url=>url===januaryUrl).length,2);
  assert.equal(visited.filter(url=>url===februaryUrl).length,1);
  assert.equal(pkg.manifest.eksekusi.pembacaanCoretax[0].tahap.filter(stage=>stage.kode==='ulangSumber').length,1);
  const missing=januaryResult.rincianBagian.find(row=>row.bagian==='a1');
  assert.deepEqual(missing,{bagian:'a1',berpasangan:false,acuan:{
    berkas:0,halaman:0,barisTersimpan:null,kosongTerkonfirmasi:false,status:'Gagal dibaca',
    keterangan:'Bagian SPT belum selesai dimuat dalam 2 menit.',sumberCatatan:'spt/daftar.json'
  },pembanding:missing?.acuan});
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);
  assert.deepEqual(blocked,[]);
  const [viewer]=await Promise.all([ctx.waitForEvent('page'),app.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await viewer.locator('#role').selectOption('AR');
  await viewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await viewer.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  const january=viewer.getByRole('table',{name:'Daftar SPT',exact:true}).getByRole('row').filter({hasText:'Januari 2025'});
  await january.getByRole('button',{name:'Buka',exact:true}).click();
  const form=viewer.getByRole('dialog');
  await form.getByText(/^Cakupan SPT PPN/).click();
  const coverage=form.getByRole('table',{name:'Cakupan delapan bagian PPN'});
  await coverage.waitFor();
  for(const [name,status] of [['A1','Gagal'],['B2','Lengkap']]){
    const row=coverage.getByRole('row').filter({has:viewer.getByRole('cell',{name,exact:true})});
    assert.equal(await row.getByRole('cell',{name:status,exact:true}).count(),1,(await row.innerText()).trim());
  }
  const [sheet]=await Promise.all([viewer.waitForEvent('download'),form.getByRole('button',{name:'Excel cakupan PPN',exact:true}).click()]);
  const workbook=await readZip(await readFile(await sheet.path()));
  const exported=decodeText(workbook.get('xl/worksheets/sheet1.xml').data);
  assert.match(exported,/Bagian SPT belum selesai dimuat dalam 2 menit\. · spt\/daftar\.json/);
  await viewer.close();
  await app.reload();
  const resume=app.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
  await resume.waitFor({timeout:5000});
  await app.getByRole('button',{name:'Muat penugasan tersimpan',exact:true}).click();
  await app.locator('#consent').check();
  const stalled=routes.get(januaryUrl);
  routes.set(januaryUrl,stalled
    .replace('<section aria-label="Lampiran A1" aria-busy="true">Menunggu tabel</section>',annex('A1',555))
    .replace('<td>777</td>','<td>999</td>'));
  const revisionUrl=januaryUrl.replace(owner.slice(0,-1)+'4',owner.slice(0,-1)+'6');
  routes.set(revisionUrl,routes.get(januaryUrl).replace('value="Normal"','value="Pembetulan 1"')
    .replace(annex('A1',555),annex('A1',556)));
  const januaryRow=index.split('<tbody>')[1].match(/^<tr>[\s\S]*?<\/tr>/)[0];
  const amendment=januaryRow.replace(januaryUrl,revisionUrl).replace('<td>Normal</td>','<td>Pembetulan 1</td>');
  routes.set(list,index.replace('</tbody>',amendment+'</tbody>').replace('1 sampai 2 dari 2 baris','1 sampai 3 dari 3 baris'));
  const firstRetryRequest=visited.length;
  newTabs=0;
  await resume.click();
  await app.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:30000});
  const latest=app.getByRole('table',{name:'Tarikan terakhir per WP'}).getByRole('button',{name:'Unduh paket',exact:true});
  await latest.click();
  const [nextFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const recovered=await readPackage(await readFile(await nextFile.path()));
  assert.ok(recovered.report.valid);
  const result=(name,revision='00')=>recovered.entries.find(e=>e.path.startsWith('spt/PPN/2025-01/p'+revision+'_')&&e.path.endsWith('/'+name+'.json'));
  assert.equal(result('a1')?.pages[0].Payload.Data[0].DPP,'555');
  assert.equal(result('b2')?.pages[0].Payload.Data[0].DPP,'777');
  assert.equal(result('a1','01')?.pages[0].Payload.Data[0].DPP,'556');
  const february=recovered.entries.find(e=>e.path===part('02','induk').path);
  assert.deepEqual(february.pages,part('02','induk').pages);
  assert.equal(february.cap.lengkap,false);
  const retried=visited.slice(firstRetryRequest).filter(url=>[januaryUrl,februaryUrl,revisionUrl].includes(url));
  assert.deepEqual([...retried].sort(),[januaryUrl,revisionUrl].sort());
  assert.deepEqual(recovered.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);
  assert.equal(recovered.manifest.cek.some(item=>item.kode==='TARIKAN-SEBAGIAN'),false);
  assert.equal(await resume.count(),0);
  const history=app.getByText(/^Tarikan sebelumnya ·/);
  await history.click();
  await app.getByRole('table',{name:'Riwayat untuk NPWP '+wp}).getByRole('button',{name:'Unduh paket'}).click();
  const [oldFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const old=await readPackage(await readFile(await oldFile.path()));
  assert.ok(old.report.valid);
  assert.equal(old.manifest.hashDaftar,pkg.manifest.hashDaftar);
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);
  assert.deepEqual(blocked,[]);

  routes.set(januaryUrl,stalled);
  routes.set(list,index);
  routes.set(februaryUrl,routes.get(februaryUrl).replace(vatSummary,
    '<table><tr><td>Jumlah penyerahan</td><td></td></tr></table>'));
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await waiting.waitFor({timeout:30000});
  await expireFirstAndRetry();
  const end=app.getByRole('button',{name:'Akhiri antrean',exact:true});
  await end.waitFor({timeout:20000});
  const labelOnlyRetry=visited.length;
  await resume.click();
  await waiting.waitFor({timeout:30000});
  await expireFirstAndRetry();
  await end.waitFor({timeout:20000});
  await app.waitForFunction(()=>!document.querySelector('#start').disabled);
  assert.ok(visited.slice(labelOnlyRetry).includes(februaryUrl),'a main form with labels only must be opened again');
  const dismiss=new Promise((resolve,reject)=>app.once('dialog',dialog=>dialog.dismiss().then(resolve,reject)));
  await Promise.all([dismiss,end.click()]);
  assert.equal(await resume.count(),1);
  const accept=new Promise((resolve,reject)=>app.once('dialog',dialog=>dialog.accept().then(resolve,reject)));
  await Promise.all([accept,end.click()]);
  await app.locator('#status').getByText('Antrean diakhiri. Paket hasil sebagian tetap tersimpan.',{exact:true}).waitFor();
  await resume.waitFor({state:'detached'});
  await latest.click();
  const [savedFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const saved=await readPackage(await readFile(await savedFile.path()));
  assert.ok(saved.report.valid);
  assert.ok(saved.manifest.cek.some(item=>item.kode==='TARIKAN-SEBAGIAN'));
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);

  const numberedAnnex=`<section aria-label="Lampiran A1"><table id="test-a1">
    <thead><tr><th>No.</th><th>DPP</th></tr></thead><tbody><tr><td>1</td><td>555</td></tr></tbody></table>
    <div class="p-paginator"><span class="p-paginator-current">Menampilkan 1 sampai 1 dari 2 baris</span>
    <button id="test-next" type="button" aria-controls="test-a1" onclick="document.querySelector('#test-a1 tbody').innerHTML='<tr><td>2</td><td>556</td></tr>';this.previousElementSibling.textContent='Menampilkan 2 sampai 2 dari 2 baris';this.disabled=true">Berikutnya</button></div></section>`;
  routes.set(januaryUrl,stalled.replace(/<section aria-label="Lampiran A1".*?<\/section>/,numberedAnnex));
  routes.set(februaryUrl,routes.get(februaryUrl).replace('<table><tr><td>Jumlah penyerahan</td><td></td></tr></table>',vatSummary));
  await app.evaluate(()=>{
    const run=chrome.scripting.executeScript.bind(chrome.scripting);
    chrome.scripting.executeScript=async request=>{
      if(request.args?.[0]?.mode==='advance'&&request.args[0].part==='a1'){
        await run({target:request.target,func:()=>document.getElementById('test-next')?.remove()});
      }
      return run(request);
    };
  });
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await app.waitForFunction(()=>!document.querySelector('#start').disabled && document.querySelector('#status').textContent.includes('NPWP'));
  await download.click();
  const [changedFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const changed=await readPackage(await readFile(await changedFile.path()));
  const changedA1=changed.entries.find(e=>e.path.startsWith('spt/PPN/2025-01/')&&e.path.endsWith('/a1.json'));
  assert.deepEqual(changedA1?.pages.map(p=>p.Payload.Data[0].DPP),['555']);
  assert.equal(changedA1.cap.lengkap,false);
  assert.equal(changedA1.cap.halamanSumber[0].pencocokan.morePagesAvailable,true);
  assert.ok(changed.manifest.cek.some(item=>item.kode==='SPT-TAMPILAN'&&item.pesan.includes('tombol berikutnya berubah')));
  await resume.waitFor();
  await app.reload();
  await app.getByRole('button',{name:'Muat penugasan tersimpan',exact:true}).click();
  await app.locator('#consent').check();
  await resume.click();
  await app.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:30000});
  await latest.click();
  const [fixedFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const fixed=await readPackage(await readFile(await fixedFile.path()));
  const fixedA1=fixed.entries.find(e=>e.path===changedA1.path);
  assert.deepEqual(fixedA1?.pages.map(p=>p.Payload.Data[0].DPP),['555','556']);
  assert.deepEqual(fixed.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);
  assert.ok(!fixed.manifest.cek.some(item=>item.kode==='TARIKAN-SEBAGIAN'));
  const compared=compareCaptures(fixed,changed).rincianSptPeriodeBersama.perVersi
    .find(version=>version.masa==='2025-01').rincianBagian.find(part=>part.bagian==='a1');
  assert.equal(compared.acuan.status,'Tampilan utuh');
  assert.equal(compared.acuan.barisTersimpan,2);
  assert.equal(compared.pembanding.status,'Sebagian');
  assert.equal(compared.pembanding.barisTersimpan,1);
  assert.ok(fixed.report.valid);
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);
  routes.set(januaryUrl,stalled);
  const lastAttempt=visited.length;
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await waiting.waitFor({timeout:30000});
  routes.set(januaryUrl,stalled.replace(/<section aria-label="Lampiran A1".*?<\/section>/,annex('A1',557))
    .replace('<td>777</td>','<td>999</td>'));
  await app.clock.fastForward(121000);
  await app.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:30000});
  await resume.waitFor({state:'detached'});
  const attempts=visited.slice(lastAttempt);
  assert.equal(attempts.filter(url=>url===januaryUrl).length,2);
  assert.equal(attempts.filter(url=>url===februaryUrl).length,1);
  await latest.click();
  const [automaticFile]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const automatic=await readPackage(await readFile(await automaticFile.path()));
  const automaticPart=name=>automatic.entries.find(e=>e.path.startsWith('spt/PPN/2025-01/')&&e.path.endsWith('/'+name+'.json'));
  assert.equal(automaticPart('a1')?.pages[0].Payload.Data[0].DPP,'557');
  assert.equal(automaticPart('b2')?.pages[0].Payload.Data[0].DPP,'777');
  assert.ok(automatic.report.valid);
  assert.ok(!automatic.manifest.cek.some(item=>item.kode==='TARIKAN-SEBAGIAN'));
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);
  console.log('PASS: one bounded retry, ready parts reused, partial ZIP and manual resume, recovered ZIP, one Coretax tab.');
}finally{await close();}
