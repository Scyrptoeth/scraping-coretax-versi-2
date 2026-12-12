import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {launchHomeFixture,home,list,origin,wp,other} from './scraper-home-fixture.mjs';

const fixture=await launchHomeFixture();
try{
  const {ctx,routes}=fixture;
  const root=origin+'/returnsheets/id-ID/simulasi-badan/';
  const first=root+'tahun-a?view=true',second=root+'tahun-b?view=true';
  const record='00000000-0000-4000-8000-000000000027',receipt='BPE-TAHUNAN-UJI';
  const type='SPT PPh Badan Rupiah';
  const rows=[[first,'2023','Normal'],[second,'2024','Pembetulan 1']].map(([url,year,model])=>
    '<tr><td><a href="'+url+'">Lihat SPT</a></td>'+['PPh Badan',type,'Januari - Desember '+year,model,'Dilaporkan','-']
      .map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('');
  routes.set(list,routes.get(list).replace('<th>ID SPT</th>','').replace(/<tbody>.*?<\/tbody>/s,'<tbody>'+rows+'</tbody>'));
  const labels=fields=>'<dl>'+Object.entries(fields).map(([key,value])=>'<dt>'+key+'</dt><dd>'+value+'</dd>').join('')+'</dl>';
  const detail=(year,model,identifier,extra={})=>'<main>'+labels({
    'NPWP Wajib Pajak':wp,'Jenis SPT':type,'Masa Pajak':'Januari - Desember '+year,'Tahun Pajak':year,
    'Model SPT':model,...identifier,...extra
  })+'<section aria-label="Induk SPT">'+labels({'Penghasilan neto fiskal':'1000000'})+'</section>'+
    '<section aria-label="Lampiran 3">'+labels({'Data uji lampiran':'5000'})+'</section></main>';
  const normal=detail('2023','Normal',{'ID SPT':record});
  routes.set(first,'<main id="waiting" aria-busy="true">Memuat SPT</main><div id="ready" hidden>'+normal+'</div>'+
    '<script>setTimeout(()=>{document.getElementById("waiting").remove();document.getElementById("ready").hidden=false},5200)</script>');
  routes.set(second,detail('2024','Pembetulan 1',{'Nomor BPE':receipt}));
  routes.set(home,routes.get(home)+'<button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">'+
    '<span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji fiktif</span></span>'+
    '<span class="tw-profile-imp-chip">Definitif</span></button>');
  const page=ctx.pages()[0];
  await page.goto(home);
  const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const ui=await ctx.newPage();
  await ui.goto(new URL('/app.html',worker.url()).href);
  await ui.locator('#ids').fill(wp);
  await ui.locator('#officer').fill('Penguji fiktif');
  await ui.locator('#year-start').selectOption('2023');
  await ui.locator('#year-end').selectOption('2024');
  for(const input of await ui.locator('#sources input').all())await input.setChecked(['sptdaftar','sptisi'].includes(await input.inputValue()));
  for(const input of await ui.locator('#forms input').all())await input.setChecked((await input.inputValue())==='ICT_RCITR');
  await ui.locator('#consent').check();
  let newTabs=0;
  const observe=()=>newTabs++;
  ctx.on('page',observe);
  await ui.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await ui.locator('#status').getByText(/Menunggu Coretax selesai memuat formulir SPT 2023 · pembetulan 0/).waitFor();
  await ui.getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [archive]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
  ctx.off('page',observe);
  assert.equal(newTabs,0);
  const pkg=await readPackage(await readFile(await archive.path()));
  assert.equal(pkg.report.valid,true);
  assert.equal(pkg.manifest.wp.npwp,wp);
  assert.ok(pkg.manifest.eksekusi.pembacaanCoretax[0].tahap.find(stage=>stage.kode==='sptisi').durasiMs>=5200);
  const parts=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi');
  assert.equal(parts.length,4,JSON.stringify(pkg.manifest.cek));
  for(const entry of parts){
    const {spt,bagian}=entry.cap.konteks;
    assert.equal(spt.dariTautanDaftar,true);
    assert.equal(spt.npwp,wp);
    assert.match(bagian,/^(induk|l3)$/);
    if(spt.masa==='2023'){
      assert.equal(spt.pemb,0);
      assert.equal(spt.recordId,record);
      assert.match(entry.path,new RegExp('/p00_'+record+'/'));
    }else{
      assert.equal(spt.masa,'2024');
      assert.equal(spt.pemb,1);
      assert.equal(spt.recordId,'');
      assert.equal(spt.nomor,receipt);
      assert.match(entry.path,/\/p01_cuplikan-[a-f0-9]{64}\//);
    }
  }
  assert.equal(new Set(parts.map(e=>[e.cap.konteks.spt.masa,e.cap.konteks.bagian].join('/'))).size,4);
  const [analysis]=await Promise.all([ctx.waitForEvent('page'),ui.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await analysis.locator('#role').selectOption('AR');
  await analysis.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await analysis.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  const overview=analysis.getByRole('table',{name:'Daftar SPT',exact:true});
  for(const year of ['2023','2024']){
    await overview.getByRole('row').filter({hasText:year}).getByRole('button',{name:'Buka',exact:true}).click();
    const dialog=analysis.getByRole('dialog');
    await dialog.getByRole('combobox',{name:'Induk / lampiran'}).selectOption('l3');
    await dialog.getByRole('cell',{name:'5000',exact:true}).waitFor();
    await analysis.keyboard.press('Escape');
  }
  await page.goto(list);
  await ui.evaluate(async ({list,wp})=>{
    const {readSubmittedPreview}=await import('./app-spt-preview.js');
    const {planSptDetails}=await import('./app-spt-plan.js');
    const [tab]=await chrome.tabs.query({url:list}),pages=[];
    const report=await readSubmittedPreview(chrome,tab,wp,{limit:Infinity,workTab:true,checkpoint:()=>{},onPage:page=>pages.push(page)});
    const items=pages.map(({rows,ownerEvidence,indexScope},i)=>({source:'sptdaftar',wp,
      page:{Payload:{Data:rows}},previewBinding:{scope:{wp},route:new URL(list).pathname},
      proof:{ownerEvidence,indexScope,halamanDaftar:i+1,daftarPratinjau:{...report,id:'simulasi'}}}));
    const period={from:{y:2023,m:1},to:{y:2024,m:12}};
    const {documents:[doc]}=planSptDetails({wp,period,types:['ICT_RCITR'],items,strictReceipts:true,allowLinkedRows:true});
    if(!doc?.linkedRow || doc.recordId || doc.receipt)throw Error('Missing the unnumbered corporate return in the verified index.');
    self.annualFixture={wp,doc,period,tabId:tab.id,list};
  },{wp,list});
  const inspect=()=>ui.evaluate(async()=>{
    const {sptNavigation}=await import('./app-spt-navigation.js');
    const {tabId,list,...options}=self.annualFixture;
    return Boolean(await sptNavigation({ext:chrome,...options,allowLinkedReturn:true}).inspect(tabId,list));
  });
  routes.set(first,normal);
  await page.goto(first);
  assert.equal(await inspect(),true);
  const mismatches=[{'NPWP Wajib Pajak':other},{'Jenis SPT':'SPT Masa PPN'},{'Tahun Pajak':'2024'},
    {'Model SPT':'Pembetulan 1'},{'ID SPT':'-'},{'Nomor BPE':'BPE-UJI','Nomor Bukti Penerimaan':'BERBEDA'}];
  for(const mismatch of mismatches){
    routes.set(first,detail('2023','Normal',{'ID SPT':record},mismatch));
    await page.reload();
    assert.equal(await inspect(),false,JSON.stringify(mismatch));
  }
  routes.set(first,normal.replace('</main>','<input aria-label="Isian uji" value="awal"></main>'));
  await page.reload();
  await page.getByRole('textbox',{name:'Isian uji'}).fill('berubah');
  assert.equal(await inspect(),false);
  const edit=first.replace('?view=true','');
  routes.set(edit,normal);
  await page.goto(edit);
  assert.equal(await inspect(),false);
  console.log('The assigned corporate return identity, both archive IDs, AR review, and identity mismatches passed.');

  const personal='SPT Tahunan PPh Wajib Pajak Orang Pribadi',periodLabel='Januari 2025 - Desember 2025';
  const personalUrl=model=>origin+'/returnsheets/id-ID/simulasi-op/'+model+'?view=true';
  const personalForms=[['normal','Normal',{'ID SPT':'00000000-0000-4000-8000-000000000101'}],
    ['pembetulan','Pembetulan 1',{'Nomor Bukti Penerimaan':'BPE-OP-UJI'}]];
  const personalRows=personalForms.map(([key,model])=>'<tr><td><a target="_blank" href="'+personalUrl(key)+'">Lihat SPT</a></td>'+
    ['PPh Orang Pribadi',personal,periodLabel,model,'Dilaporkan','-'].map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('');
  routes.set(list,routes.get(list).replace('Badan simulasi','Orang pribadi simulasi').replace(/<tbody>.*?<\/tbody>/s,'<tbody>'+personalRows+'</tbody>'));
  for(const [key,model,id] of personalForms){
    routes.set(personalUrl(key),'<main>'+labels({'NPWP Wajib Pajak':wp,'Jenis SPT':personal,'Masa Pajak':periodLabel,
      'Tahun Pajak':'2025','Model SPT':model,...id})+
      '<button type="button" role="tab" aria-controls="main-op" aria-selected="true">Induk</button>'+
      '<button type="button" role="tab" aria-controls="l1-op" aria-selected="false" onclick="this.setAttribute(\'aria-selected\',\'true\');'+
      'document.getElementById(\'l1-op\').hidden=false">L-1</button>'+
      '<section id="main-op" role="tabpanel" aria-label="Induk SPT">'+labels({'Penghasilan neto':'4300'})+'</section>'+
      '<section id="l1-op" role="tabpanel" hidden><table><thead><tr><th>Uraian</th><th>Nilai</th></tr></thead>'+
      '<tbody><tr><td>Harta fiktif</td><td>5000</td></tr></tbody></table></section></main>');
  }
  await page.goto(home);
  await ui.locator('#year-start').selectOption('2025');
  await ui.locator('#year-end').selectOption('2025');
  for(const input of await ui.locator('#forms input').all())await input.setChecked((await input.inputValue())==='ICT_PITR');
  newTabs=0;
  ctx.on('page',observe);
  await ui.locator('#start').click();
  await ui.locator('#capture-progress').waitFor({state:'visible'});
  await ui.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor();
  await ui.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [personalZip]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
  ctx.off('page',observe);
  assert.equal(newTabs,0);
  const saved=await readPackage(await readFile(await personalZip.path()));
  assert.ok(saved.report.valid);
  assert.deepEqual(saved.manifest.opsi.jenisSpt,['ICT_PITR']);
  const personalParts=saved.entries.filter(entry=>entry.cap.sumber==='sptisi');
  assert.deepEqual(personalParts.map(entry=>{
    const {spt,bagian}=entry.cap.konteks;
    return [spt.jenis,spt.masa,spt.pemb,bagian];
  }).sort(),[[0,'induk'],[0,'l1'],[1,'induk'],[1,'l1']].map(([revision,part])=>['ICT_PITR','2025',revision,part]),JSON.stringify(saved.manifest.cek));
  for(const {path,cap:{konteks:{spt}}} of personalParts){
    assert.equal(spt.npwp,wp);
    assert.equal(spt.dariTautanDaftar,true);
    if(spt.pemb===0)assert.equal(spt.recordId,personalForms[0][2]['ID SPT']);
    else{
      assert.equal(spt.recordId,'');
      assert.equal(spt.nomor,personalForms[1][2]['Nomor Bukti Penerimaan']);
      assert.match(path,/\/p01_cuplikan-[a-f0-9]{64}\//);
    }
  }
  const personalViewer=await ctx.newPage();
  await personalViewer.goto(new URL('analisis/index.html',worker.url()).href);
  await personalViewer.locator('#role').selectOption('AR');
  await personalViewer.locator('#filePkg').setInputFiles(await personalZip.path());
  await personalViewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await personalViewer.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  await personalViewer.getByRole('table',{name:'Daftar SPT',exact:true}).getByRole('button',{name:'Buka',exact:true}).last().click();
  const personalDialog=personalViewer.getByRole('dialog');
  await personalDialog.getByRole('combobox',{name:'Induk / lampiran'}).selectOption('l1');
  await personalDialog.getByRole('cell',{name:'5000',exact:true}).waitFor();
  assert.equal(page.url(),home);
  console.log('SPT Tahunan OP normal dan pembetulan masuk ZIP dan dibuka sebagai AR. Penarikan memakai satu tab Coretax.');
} finally {await fixture.close();}
