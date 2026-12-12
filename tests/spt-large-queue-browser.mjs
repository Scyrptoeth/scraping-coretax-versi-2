import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {compareCaptures} from '../scripts/compare-captures.mjs';
import {home,launchHomeFixture,list,origin,search,wp} from './scraper-home-fixture.mjs';

const {ctx,routes,blocked,visited,pendingResources,close}=await launchHomeFixture();
try{
  const months='Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
  const owner=list.split('/').at(-1),profileId='00000000-0000-4000-8000-000000000002';
  const heading='SURAT PEMBERITAHUAN MASA PAJAK PERTAMBAHAN NILAI (SPT MASA PPN)';
  const parts=['induk','a1'];
  const pending=origin+'/simulasi-antrean/aset-tertahan.png';
  pendingResources.add(pending);
  routes.set(home,`<nav><a href="${search}">SPT per Wajib Pajak</a></nav>
    <button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">
    <span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji simulasi</span></span>
    <span class="tw-profile-imp-chip">Definitif</span></button>`);
  const field=(name,value)=>`<div class="form-group row"><label>${name}</label><input disabled value="${value}"></div>`;
  const versions=Array.from({length:135},(_,index)=>{
    const year=2023+Math.floor(index/48),month=Math.floor(index%48/4)+1,revision=index%4;
    const monthCode=String(month).padStart(2,'0'),periodCode=monthCode+monthCode+year,label=`${months[month-1]} ${year}`;
    const model=revision?`Pembetulan ${revision}`:'Normal';
    const id=`00000000-0000-4000-8000-${String(index+100).padStart(12,'0')}`;
    const numbered=index>=74,receipt=numbered?`BPE-SIM-${index+1}`:'';
    const href=`${origin}/returnsheets/id-ID/value-added-tax-return/${owner}/${id}/VAT_VAT/${profileId}?view=true`;
    const identity=numbered?'<dl>'+Object.entries({'NPWP Wajib Pajak':wp,'Jenis SPT':'SPT Masa PPN','Masa Pajak':label,
      'Model SPT':model,'ID SPT':id,'Nomor Bukti Penerimaan':receipt}).map(([name,value])=>`<dt>${name}</dt><dd>${value}</dd>`).join('')+'</dl>':
      field('NPWP',wp)+field('Periode',monthCode+year)+field('Normal/Pembetulan',model);
    const summary=numbered?`<dl><dt>Uraian</dt><dd>Induk simulasi ${index+1}</dd></dl>`:
      `<table><tbody><tr><td>Jumlah penyerahan</td><td><input disabled value="${index+1}"></td></tr></tbody></table>`;
    routes.set(href,`<main><h3>${heading}</h3>${identity}
      <section aria-label="Induk SPT">${summary}</section>
      <section aria-label="Lampiran A1"><table><thead><tr><th>No.</th><th>DPP</th></tr></thead>
      <tbody><tr><td>1</td><td>${index+1}</td></tr></tbody></table></section></main>`+
      (index===4?`<img src="${pending}">`:''));
    const action=index%2===0?`<a href="${href}" target="_blank">Lihat SPT</a>`:
      `<button id="ViewButton" type="button" onclick="location.href='${href}'">Lihat SPT</button>`;
    return {href,id,periodCode,revision,
      cells:[action,'PPN','SPT Masa PPN',label,model,'Dilaporkan',numbered?id:'',receipt]};
  });

  const count=805,versionPositions=new Map(versions.map((version,index)=>[Math.floor(index*(count-1)/(versions.length-1)),version]));
  const tr=cells=>'<tr>'+cells.map(cell=>`<td>${cell}</td>`).join('')+'</tr>';
  const rows=Array.from({length:count},(_,index)=>tr(versionPositions.get(index)?.cells??
    ['','PPN','SPT Masa PPN','Desember 2022','Normal','Dilaporkan',`HISTORI-${index+1}`,`BPE-HISTORI-${index+1}`]));
  const pages=Array.from({length:Math.ceil(count/10)},(_,i)=>rows.slice(i*10,i*10+10).join(''));
  const indexMarkup=routes.get(list).split('<tbody>')[0];
  routes.set(list,indexMarkup+`<tbody></tbody></table><div class="p-paginator">
    <button type="button" id="startPage" aria-label="Halaman pertama" onclick="go(1)">«</button>
    ${pages.map((_,i)=>`<button type="button" class="p-paginator-page" aria-label="Halaman ${i+1}"
      data-number="${i+1}" onclick="go(${i+1})">${i+1}</button>`).join('')}
    <span class="p-paginator-current" id="range"></span>
    <button type="button" id="nextPage" aria-label="Halaman berikutnya" onclick="go(page+1)">›</button>
    </div></div><script>
    const pages=${JSON.stringify(pages).replaceAll('<','\\u003c')};
    let page=Number(sessionStorage.getItem('simulatedPage')||1);
    function paint(){
      startPage.disabled=page===1;nextPage.disabled=page===pages.length;
      for(const control of document.querySelectorAll('[data-number]'))
        control.setAttribute('aria-current',Number(control.dataset.number)===page?'page':'false');
      range.textContent='Menampilkan '+(page*10-9)+' sampai '+Math.min(page*10,${count})+' dari ${count} baris';
      document.querySelector('tbody').innerHTML=pages[page-1];
    }
    function go(next){page=next;sessionStorage.setItem('simulatedPage',String(page));paint();}
    paint();</script>`);

  const source=ctx.pages()[0];
  await source.goto(home);
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();
  await app.goto(new URL('app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);
  await app.locator('#officer').fill('Penguji simulasi');
  await app.locator('#year-start').selectOption('2023');
  await app.locator('#year-end').selectOption('2025');
  await app.locator('#month-start').selectOption('01');
  await app.locator('#month-end').selectOption('12');
  for(const box of await app.locator('#sources input').all())
    await box.setChecked(['sptdaftar','sptisi'].includes(await box.inputValue()));
  for(const box of await app.locator('#forms input').all())await box.check();
  await app.locator('#consent').check();

  const urls=new Set(versions.map(version=>version.href));
  let opened=0,addedTabs=0;
  await source.route(url=>urls.has(url.href),async route=>{
    if(route.request().isNavigationRequest()&&++opened===14)await new Promise(resolve=>setTimeout(resolve,5200));
    await route.continue();
  });
  ctx.on('page',()=>addedTabs++);
  await app.locator('#start').click();
  const estimate=app.locator('#progress-estimate'),status=app.locator('#status');
  await estimate.getByText(/13 dari 135 versi SPT diproses.*Perkiraan sisa tahap ini/).waitFor({timeout:180000});
  await status.getByText(/Menunggu Coretax selesai memuat formulir SPT.*Sisa batas tunggu/).waitFor({timeout:4500});
  const download=app.getByRole('button',{name:'Unduh paket',exact:true});
  await download.waitFor({timeout:360000}).catch(async error=>{
    throw Error(await app.locator('#status,#log').allTextContents(),{cause:error});
  });
  assert.equal(addedTabs,0);
  assert.equal(opened,versions.length);
  assert.ok(visited.includes(pending));
  assert.equal(source.url(),home);
  assert.deepEqual(blocked,[]);
  await download.click();
  const [handle]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await handle.path()));
  assert.equal(pkg.report.valid,true);
  assert.equal(pkg.manifest.wp.npwp,wp);
  const index=pkg.entries.find(entry=>entry.cap.sumber==='sptdaftar');
  assert.equal(index.pages.length,81);
  assert.equal(index.pages.reduce((n,page)=>n+page.Payload.Data.length,0),count);
  const actual=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi').map(entry=>{
    const {spt,bagian}=entry.cap.konteks;
    return `${spt.masa}:${spt.pemb}:${spt.recordId}:${bagian}`;
  }).sort();
  const expected=versions.flatMap(({periodCode,revision,id})=>parts.map(part=>`${periodCode}:${revision}:${id}:${part}`)).sort();
  const actualKeys=new Set(actual),expectedKeys=new Set(expected);
  const missing=expected.filter(key=>!actualKeys.has(key)),extra=actual.filter(key=>!expectedKeys.has(key));
  assert.ok(!missing.length&&!extra.length,JSON.stringify({jumlahTersimpan:actual.length,hilang:missing.slice(0,4),tambahan:extra.slice(0,4)}));
  assert.equal(actual.length,expected.length);
  const timing=pkg.manifest.eksekusi.pembacaanCoretax[0];
  assert.equal(timing.status,'Selesai');
  assert.ok(timing.tahap.find(stage=>stage.kode==='sptisi').durasiMs>=5200);
  const legacy={...pkg,manifest:{...pkg.manifest,eksekusi:null}};
  const {durasiTercatat}=compareCaptures(legacy,pkg);
  assert.equal(durasiTercatat.acuan,null);
  assert.equal(durasiTercatat.pembanding.pembacaanCoretaxMs,timing.durasiMs);
  assert.equal(durasiTercatat.pembanding.penyiapanHasilMs,pkg.manifest.eksekusi.penyiapanHasil.durasiMs);
  const slowest=durasiTercatat.pembanding.perTahap[0];
  console.log(`Antrean fiktif: ${count} baris, ${index.pages.length} halaman, ${opened} versi, ${actual.length} bagian, ${addedTabs} tab tambahan.`);
  console.log(`Durasi pembacaan Coretax simulasi ${timing.durasiMs} ms, penyiapan hasil ${durasiTercatat.pembanding.penyiapanHasilMs} ms, tahap terlama ${slowest.kode} ${slowest.durasiMs} ms.`);
}finally{await close();}
