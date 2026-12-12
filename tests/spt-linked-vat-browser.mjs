import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launchHomeFixture,home,list,origin,wp,other} from './scraper-home-fixture.mjs';
import {readZip,decodeText} from '../extension/archive/zip.js';
import {readPackage} from '../extension/archive/package.js';

const fixture=await launchHomeFixture();
try {
  const {ctx,routes}=fixture;
  const ownerId=list.split('/').at(-1);
  const detail=origin+'/returnsheets/id-ID/value-added-tax-return/'+ownerId+'/00000000-0000-4000-8000-000000000002/VAT_VAT/00000000-0000-4000-8000-000000000003';
  const button='<button type="button" id="ViewButton" onclick="location.href=\''+detail+'\'"><span class="pi pi-eye"></span></button>';
  const otherButtons=['SendEmailButton','ViewReceiptButton','RequestDownloadPdfButton'].map(id=>
    '<button type="button" id="'+id+'" onclick="location.href=\'/incorrect\'"></button>').join('');
  routes.set(list,routes.get(list).replace('<th>ID SPT</th>','').replace(/<td>INDEX-(?:JAN|FEB)<\/td>/g,'')
    .replace(/<a href="[^"]*simulasi-spt\/[^"]*">Lihat SPT<\/a>/g,button+otherButtons));
  const field=(label,value)=>'<div class="form-group row"><label>'+label+'</label><input disabled value="'+value+'"></div>';
  const revision='<div class="form-group row"><label>Normal/Pembetulan</label><input disabled value=""><span class="p-dropdown-label">Normal</span></div>';
  const monetary='<section><span id="deliveries">Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)</span>'+
    '<span id="price">Harga Jual / Penggantian / Nilai Ekspor (Rupiah)</span><input readonly aria-labelledby="deliveries price" value="12.345">'+
    '<input readonly aria-label="Jumlah seluruh penyerahan barang dan jasa (I.A + I.B) · DPP" value="10.000">'+
    '<span id="underpaid">PPN kurang atau (lebih) bayar (III.A - III.B - III.C - III.D)</span>'+
    '<span id="vat">PPN (Rp)</span><input disabled type="number" aria-labelledby="underpaid vat" value="0">'+
    '<input readonly hidden aria-labelledby="underpaid vat" value="999"></section>'+
    '<table><thead><tr><th scope="col">Uraian</th><th scope="col">PPN</th></tr></thead>'+
    '<tbody><tr><th scope="row">Pajak Keluaran yang harus dipungut sendiri</th>'+
    '<td><input readonly value="3.500,50"></td></tr></tbody></table>'+
    '<table><thead><tr><th>Pos</th><th>Uraian</th><th>PPN (Rupiah)</th></tr></thead>'+
    '<tbody><tr><td>C.</td><td>Pajak Masukan yang dapat diperhitungkan (II.G)</td>'+
    '<td><input disabled value="2.345"></td></tr></tbody></table>'+
    '<table><thead><tr><th>Uraian</th><th>PPnBM (Rupiah)</th></tr></thead>'+
    '<tbody><tr><td>Pajak Masukan yang dapat diperhitungkan (II.G)</td>'+
    '<td><input disabled value="999"></td></tr></tbody></table>';
  routes.set(detail,'<main><ul class="p-tabview-nav"><li><a role="tab" aria-controls="main" aria-selected="true">INDUK</a></li>'+
    '<li><a id="a-tab" role="tab" aria-controls="appendix" aria-selected="false" onclick="showAnnex()">A-1</a></li></ul>'+
    '<div role="tabpanel" id="main"><h3>SURAT PEMBERITAHUAN MASA PAJAK PERTAMBAHAN NILAI (SPT MASA PPN)</h3>'+
    field('NPWP*',wp)+'<div class="form-group row"><label>Periode *</label>'+
    '<input disabled formcontrolname="Period" value="012025"><input disabled formcontrolname="BookkeepingPeriod" value="01-12"></div>'+revision+
    '<table><tbody><tr><td>Jumlah penyerahan</td><td><input value="12.345" disabled></td></tr></tbody></table>'+monetary+'</div>'+
    '<div role="tabpanel" id="appendix" hidden>'+field('MASA','012025')+field('Nomor Identitas WP',wp)+revision+
    '<table><thead><tr><th>No.</th><th>DPP</th></tr></thead><tbody><tr><td colspan="2">Tidak ada data yang ditemukan.</td></tr></tbody></table></div>'+
    '<script>function showAnnex(){document.querySelector("[aria-selected=true]").setAttribute("aria-selected","false");document.querySelector("#a-tab").setAttribute("aria-selected","true");document.querySelector("#main").hidden=true;document.querySelector("#appendix").hidden=false}</script></main>');
  const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page=await ctx.newPage();await page.goto(list);
  const ui=await ctx.newPage();
  await ui.goto(new URL('app.html',worker.url()).href);
  async function configureHomeCapture(type){
    await ui.locator('#ids').fill(wp);await ui.locator('#officer').fill('Penguji fiktif');
    for(const id of ['year-start','year-end'])await ui.locator('#'+id).selectOption('2025');
    for(const id of ['month-start','month-end'])await ui.locator('#'+id).selectOption('01');
    for(const input of await ui.locator('#sources input').all())await input.setChecked(['sptdaftar','sptisi'].includes(await input.inputValue()));
    for(const input of await ui.locator('#forms input').all())await input.setChecked((await input.inputValue())===type);
    await ui.locator('#consent').check();
  }
  await page.goto(detail);
  const month=await ui.evaluate(async ({list,detail})=>{
    const {readSptView}=await import('./app-spt-navigation.js');
    const [tab]=await chrome.tabs.query({url:detail});
    const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readSptView,
      args:[{expectedUrl:detail,linkedIndex:list,linkedType:'VAT_VATR'}]});
    return result?.meta?.['masa pajak']??null;
  },{list,detail});
  assert.equal(month,'2025-01');
  await page.goto(list);
  const result=await ui.evaluate(async ({wp,list})=>{
    const {planSptDetails}=await import('./app-spt-plan.js'), {sptNavigation}=await import('./app-spt-navigation.js');
    const period={from:{y:2025,m:1},to:{y:2025,m:1}};
    const listed={'Jenis Surat Pemberitahuan Pajak':'SPT Masa PPN','Masa Pajak':'Januari 2025','Model SPT':'Normal','Nomor Bukti Penerimaan':'BPE-INDEX-JAN'};
    const {documents:[doc]}=planSptDetails({wp,period,items:[{source:'sptdaftar',wp,page:{Payload:{Data:[listed]}}}]});
    const tab=(await chrome.tabs.query({url:list}))[0];
    let waiting=0;
    const nav=sptNavigation({ext:chrome,wp,period,doc,allowLinkedReturn:true,onLoading:()=>waiting++});
    const view=await nav.open(tab.id);
    const main=await nav.capture(view,'induk');
    const annex=await nav.capture(view,'a1');
    const {appendPackageEntry}=await import('./app-package-entries.js');
    const {reportSource}=await import('./app-data.js');
    const {createPackage}=await import('./archive/package.js');
    const source={Payload:{Data:main.rows}};
    const entry=appendPackageEntry(new Map(),{wp,source:'sptisi',spt:doc.type,page:source,...reportSource(source),
      detailProof:{part:'induk',recordId:main.recordId,receipt:main.receipt,localId:main.localId,
        period:doc.period,revision:doc.revision,label:main.label}},wp);
    const zip=await createPackage({meta:{wp:{npwp:wp,nama:'Badan uji'},opsi:{periode:period}},entries:[entry]});
    self.vatRun={nav,view,loadingCount:()=>waiting};
    return {record:main.recordId,number:main.receipt,basis:main.identityBasis,
      values:main.rows.filter(r=>r.Tabel===1).map(r=>r['Isian pada formulir']),
      monetary:main.rows.filter(r=>r.Tabel==='Isian berlabel').map(r=>r['Isian pada formulir']),
      package:Array.from(new Uint8Array(await zip.arrayBuffer())),empty:annex.zero,coverage:main.atEnd};
  },{wp,list});
  assert.equal(result.record,null);
  assert.equal(result.number,'BPE-INDEX-JAN');
  assert.match(result.basis,/baris daftar/);
  assert.deepEqual(result.values,['Jumlah penyerahan','12.345']);
  assert.deepEqual(result.monetary,['12.345','10.000',0,'3.500,50','2.345']);
  assert.equal(result.empty,true);
  assert.equal(result.coverage,false);
  const viewer=await ctx.newPage();
  await viewer.goto(new URL('analisis/index.html',worker.url()).href);
  await viewer.locator('#role').selectOption('AR');
  await viewer.locator('#filePkg').setInputFiles({name:'ppn-simulasi.zip',mimeType:'application/zip',buffer:Buffer.from(result.package)});
  await viewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await viewer.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  await viewer.getByRole('button',{name:'Buka',exact:true}).click();
  const form=viewer.getByRole('dialog'),fiscal=form.getByRole('table',{name:'Angka pada cuplikan induk PPN'});
  await fiscal.getByRole('cell',{name:'12.345',exact:true}).waitFor();
  await fiscal.getByRole('cell',{name:'10.000',exact:true}).waitFor();
  await fiscal.getByRole('cell',{name:'0',exact:true}).waitFor();
  await fiscal.getByRole('cell',{name:'3.500,5',exact:true}).waitFor();
  await fiscal.getByRole('cell',{name:'2.345',exact:true}).waitFor();
  const [excel]=await Promise.all([viewer.waitForEvent('download'),form.getByRole('button',{name:'Excel formulir',exact:true}).click()]);
  const worksheet=decodeText((await readZip(await readFile(await excel.path()))).get('xl/worksheets/sheet1.xml').data);
  assert.match(worksheet,/Angka pada cuplikan induk PPN/);
  assert.match(worksheet,/Isian berlabel.*Harga Jual/);
  await viewer.evaluate(()=>{window.print=()=>{self.printedVat=document.querySelector('.print-catalog')?.innerText}});
  await form.getByRole('button',{name:'Cetak / PDF',exact:true}).click();
  assert.match(await viewer.evaluate(()=>self.printedVat),/Angka pada cuplikan induk PPN/);
  await form.getByRole('button',{name:'Tutup',exact:true}).click();
  await viewer.getByRole('navigation').getByRole('button',{name:'Dasbor',exact:true}).click();
  await viewer.getByText('Perhitungan dan sumber indikator',{exact:true}).click();
  const dashboard=viewer.getByRole('table',{name:'Sumber indikator dasbor'});
  for(const [label,value] of [['Penyerahan PPN','12.345'],['PPN kurang bayar menurut SPT','0']]){
    const row=dashboard.getByRole('row').filter({has:viewer.getByRole('cell',{name:label,exact:true})});
    await row.getByRole('cell',{name:value,exact:true}).waitFor();
    await row.getByRole('cell',{name:'Data sebagian',exact:true}).waitFor();
  }
  await viewer.close();
  await page.locator('#appendix input').nth(1).evaluate((el,owner)=>el.value=owner,other);
  assert.equal(await ui.evaluate(async ()=>{
    try { await self.vatRun.nav.capture(self.vatRun.view,'a1'); } catch(e) { return e.code; }
  }),'IDENTITY');
  async function retryVisibleInduk({delay,busy,preserveFirst=false}){
    await page.goto(detail);
    await page.locator('#main').evaluate((root,{delay,busy,preserveFirst})=>{
      const fields=[...root.querySelectorAll('section input:not([hidden]),table thead + tbody input')];
      const original=fields.map(field=>field.value);
      fields.forEach((field,index)=>{if(!preserveFirst||index!==0)field.value='';});
      if(busy)root.setAttribute('aria-busy','true');
      if(delay!=null)setTimeout(()=>{
        fields.forEach((field,index)=>field.value=original[index]);
        root.removeAttribute('aria-busy');
      },delay);
    },{delay,busy,preserveFirst});
    return ui.evaluate(async()=>{
      const {nav,view,loadingCount}=self.vatRun,previous=loadingCount();
      let checkpoints=0;
      const result=await nav.capture(view,'induk',()=>checkpoints++);
      return {numbers:result.rows.filter(row=>row.Tabel==='Isian berlabel').map(row=>row['Isian pada formulir']),
        waitedWithStatus:loadingCount()>previous,checkpoints};
    });
  }
  const slow=await retryVisibleInduk({delay:2200,busy:true});
  assert.deepEqual(slow.numbers,['12.345','10.000',0,'3.500,50','2.345']);
  assert.equal(slow.waitedWithStatus,true);
  const blankAndThenReady=await retryVisibleInduk({delay:400,busy:false});
  assert.deepEqual(blankAndThenReady.numbers,slow.numbers);
  assert.ok(blankAndThenReady.checkpoints>1);
  const partialAndThenReady=await retryVisibleInduk({delay:450,busy:false,preserveFirst:true});
  assert.deepEqual(partialAndThenReady.numbers,slow.numbers);
  assert.equal(partialAndThenReady.waitedWithStatus,false);
  const genuinelyBlank=await retryVisibleInduk({delay:null,busy:false});
  assert.deepEqual(genuinelyBlank.numbers,[]);
  assert.equal(genuinelyBlank.waitedWithStatus,false);
  await page.goto(detail);
  await page.locator('#main').evaluate(root=>{
    root.querySelector('section').remove();
    const table=document.createElement('table');
    table.innerHTML='<thead><tr><th>Uraian</th><th>Harga Jual (Rupiah)</th><th>DPP</th><th>PPnBM</th></tr></thead>'+
      '<tbody><tr><td>Jumlah seluruh penyerahan barang dan jasa (I.A + I.B)</td><td></td><td>0</td><td>321</td></tr></tbody>';
    root.append(table);
    setTimeout(()=>table.tBodies[0].rows[0].cells[1].textContent='25.000',450);
  });
  const displayed=await ui.evaluate(async()=>{
    const {nav,view}=self.vatRun;
    const {readVatSnapshotValues}=await import('./analisis/vat-snapshot.js');
    const result=await nav.capture(view,'induk');
    return readVatSnapshotValues(result.rows).map(({key,value})=>[key,value]);
  });
  assert.deepEqual(displayed.slice(0,2),[['TotalDeliveryOfGoodsAndServices.SellingPrice',25000],['I.C.DPP',0]]);
  assert.equal(displayed.some(([,amount])=>amount===321),false);
  await page.goto(detail);
  await page.locator('#main .form-group').first().evaluate(group=>{
    group.hidden=true;
    setTimeout(()=>group.hidden=false,450);
  });
  const restoredIdentity=await ui.evaluate(async()=>{
    const {nav,view,loadingCount}=self.vatRun,prior=loadingCount();
    const result=await nav.capture(view,'induk');
    return {hasRows:result.rows.length>0,showedLoading:loadingCount()>prior};
  });
  assert.deepEqual(restoredIdentity,{hasRows:true,showedLoading:false});
  await page.locator('main').evaluate(root=>root.textContent='Tampilan selesai, bentuk formulir tidak dikenali');
  const unrecognized=await ui.evaluate(async()=>{
    const {nav,view,loadingCount}=self.vatRun,prior=loadingCount(),deadline=Date.now()+6500;
    try{
      await nav.capture(view,'induk',()=>{if(Date.now()>deadline)throw Object.assign(Error('Test exceeded brief wait'),{code:'TEST_TIMEOUT'});});
    }catch(error){return {code:error.code,showedLoading:loadingCount()>prior};}
    return null;
  });
  assert.deepEqual(unrecognized,{code:'SPT_UNVERIFIED',showedLoading:false});
  await ui.evaluate(async indexUrl=>{
    const {nav,view}=self.vatRun;
    await nav.returnToIndex(view,indexUrl,view.tabId,()=>{},true);
  },list);
  await page.waitForURL(list);
  const readUnnumbered=()=>ui.evaluate(async ({list,wp})=>{
    const {readSubmittedPreview}=await import('./app-spt-preview.js');
    const {planSptDetails}=await import('./app-spt-plan.js');
    const {sptNavigation}=await import('./app-spt-navigation.js');
    const [tab]=await chrome.tabs.query({url:list}), pages=[];
    const checkpoint=()=>{};
    const report=await readSubmittedPreview(chrome,tab,wp,{checkpoint,limit:Infinity,workTab:true,onPage:page=>pages.push(page)});
    const items=pages.map(({rows,ownerEvidence,indexScope},i)=>({source:'sptdaftar',wp,
      page:{Payload:{Data:rows}},previewBinding:{scope:{wp},route:new URL(list).pathname},
      proof:{ownerEvidence,indexScope,halamanDaftar:i+1,daftarPratinjau:{...report,id:'complete-index'}}}));
    const period={from:{y:2025,m:1},to:{y:2025,m:1}};
    const {documents:[doc]}=planSptDetails({wp,period,items,strictReceipts:true,allowLinkedRows:true});
    if(!doc?.linkedRow || doc.receipt || doc.recordId)throw Error('The verified directory did not supply exactly this unnumbered version.');
    const nav=sptNavigation({ext:chrome,wp,period,doc,allowLinkedReturn:true});
    const view=await nav.open(tab.id), main=await nav.capture(view,'induk');
    self.unnumberedRun={nav,view};
    return {linked:main.linkedRecordId,record:main.recordId,receipt:main.receipt};
  },{list,wp});
  const originalVatList=routes.get(list);
  const readVatRoute=detail+'?view=true';
  routes.set(readVatRoute,routes.get(detail).replaceAll('>Normal<','>Silakan pilih<'));
  routes.set(list,originalVatList.replaceAll(detail,readVatRoute).replace(/>BPE-INDEX-(?:JAN|FEB)</g,'>-<'));
  try {
    await page.goto(list);
    const record=new URL(readVatRoute).pathname.split('/').at(-3);
    assert.deepEqual(await readUnnumbered(),{linked:record,record,receipt:null});
    const annex=await ui.evaluate(async()=>{
      const {nav,view}=self.unnumberedRun;
      return await nav.capture(view,'a1');
    });
    assert.equal(annex.linkedRecordId,record);
    await page.locator('#appendix .p-dropdown-label').evaluate(el=>el.textContent='Pembetulan 2');
    const conflict=await ui.evaluate(async()=>{
      const {nav,view}=self.unnumberedRun;
      try {await nav.capture(view,'a1');}catch(error){return error.code;}
      return null;
    });
    assert.equal(conflict,'IDENTITY');
    await page.locator('#appendix .p-dropdown-label').evaluate(el=>el.textContent='Silakan pilih');
    await page.locator('#appendix').evaluate(el=>{
      const input=document.createElement('input');
      input.id='unsaved-edit';
      input.value='changed';
      el.append(input);
    });
    const restoreTimedOut=()=>ui.evaluate(async list=>{
      const {nav,view}=self.unnumberedRun;
      try {await nav.returnToIndex(view,list,view.tabId,()=>{},true);}catch(error){return error.code;}
      return null;
    },list);
    assert.equal(await restoreTimedOut(),'SCOPE');
    await page.locator('#unsaved-edit').evaluate(el=>el.remove());
    await page.locator('main').evaluate(el=>el.hidden=true);
    assert.equal(await restoreTimedOut(),null);
    await page.waitForURL(list);

    const englishReturn=routes.get(detail)
      .replace('>INDUK<','>MAIN FORM<')
      .replace('SURAT PEMBERITAHUAN MASA PAJAK PERTAMBAHAN NILAI (SPT MASA PPN)','PERIODIC VALUE ADD TAX RETURN (VAT RETURN)')
      .replace('>NPWP*<','>TIN<').replace('>Periode *<','>PERIOD<')
      .replace('>Nomor Identitas WP<','>TIN<').replace('>MASA<','>PERIOD<')
      .replaceAll('>Normal/Pembetulan<','>MODEL<')
      .replace('Tidak ada data yang ditemukan.','No data found.')
      .replace('</table></div><script>function showAnnex','</table><span class="p-paginator-current">Showing 0 to 0 of 0 entries</span></div><script>function showAnnex');
    routes.set(readVatRoute,englishReturn);
    assert.deepEqual(await readUnnumbered(),{linked:record,record,receipt:null});
    assert.equal(await ui.evaluate(async()=>{
      const {nav,view}=self.unnumberedRun;
      return (await nav.capture(view,'a1')).zero;
    }),true);
    await page.locator('#appendix .form-group input').nth(1).evaluate((el,value)=>el.value=value,other);
    assert.equal(await ui.evaluate(async()=>{
      const {nav,view}=self.unnumberedRun;
      try{await nav.capture(view,'a1');}catch(error){return error.code;}
      return null;
    }),'IDENTITY');

    const appendixC='<table><thead><tr><th></th><th>Action</th><th>SELLER TIN</th><th>Selling Price / Tax Base (Rp.)</th>'+
      '<th>Other Tax Base (Rp.)</th><th>VAT (Rp.)</th><th>STLG (Rp.)</th></tr>'+
      '<tr><th><input type="checkbox"></th><th></th><th><input aria-label="Filter seller"></th><th></th><th></th><th></th><th></th></tr></thead>'+
      '<tbody><tr><td colspan="7">No data found.</td></tr></tbody><tfoot><tr><td colspan="3">TOTAL</td>'+
      '<td>0,00</td><td>0,00</td><td>0,00</td><td>0,00</td></tr></tfoot></table>';
    routes.set(readVatRoute,englishReturn.replace('>A-1<','>C<')
      .replace(/<table><thead><tr><th>No\.<\/th><th>DPP<\/th><\/tr><\/thead>.*?<\/table>/,appendixC));
    await page.goto(list);
    assert.deepEqual(await readUnnumbered(),{linked:record,record,receipt:null});
    const captureC=part=>ui.evaluate(async part=>{
      const {nav,view}=self.unnumberedRun;
      const {rows,zero,atStart,atEnd}=await nav.capture(view,part);
      return {rows,zero,atStart,atEnd};
    },part);
    assert.deepEqual(await captureC('c'),{rows:[],zero:true,atStart:true,atEnd:true});
    assert.deepEqual(await captureC('c-total'),{rows:[{TaxBase:0,OtherTaxBase:0,VAT:0,STLG:0}],zero:false,atStart:true,atEnd:true});
    await page.locator('#appendix').evaluate(panel=>{
      panel.querySelector('tbody').innerHTML='<tr><td><span role="checkbox"></span></td><td><button type="button">Action</button></td>'+
        '<td>SIMULASI</td><td>1.000,00</td><td>800,00</td><td>80,00</td><td>0,00</td></tr>';
      panel.querySelector('.p-paginator-current').textContent='Showing 1 to 1 of 1 entries';
      Array.from(panel.querySelector('tfoot tr').cells).slice(1).forEach((cell,i)=>cell.textContent=['1.000,00','800,00','80,00','0,00'][i]);
    });
    assert.deepEqual((await captureC('c')).rows,[{'SELLER TIN':'SIMULASI','Selling Price / Tax Base (Rp.)':'1.000,00',
      'Other Tax Base (Rp.)':'800,00','VAT (Rp.)':'80,00','STLG (Rp.)':'0,00'}]);
    assert.deepEqual((await captureC('c-total')).rows,[{TaxBase:1000,OtherTaxBase:800,VAT:80,STLG:0}]);
    await page.locator('#appendix input[aria-label="Filter seller"]').fill('SIMULASI');
    await assert.rejects(captureC('c-total'),/Bagian belum terbaca/);

    const b2Number='0100000000000001',supplier='Pemasok simulasi B2';
    const b2Table='<table><thead><tr><th>Tax Invoice / Special Documents / Return Note / Cancellation Note - Number</th>'+
      '<th>Seller TIN</th><th>Seller Name</th><th>Selling Price / Tax Base (Rupiah)</th><th>VAT (Rupiah)</th><th>STLG (Rupiah)</th></tr></thead>'+
      '<tbody><tr><td>'+b2Number+'</td><td>'+other+'</td><td>'+supplier+'</td><td>1.234,50</td><td>122,25</td><td>999,00</td></tr></tbody></table>'+
      '<span class="p-paginator-current">Showing 1 to 1 of 1 entries</span>';
    routes.set(readVatRoute,routes.get(readVatRoute).replace('</li></ul>','</li><li><a id="b2-tab" role="tab" aria-controls="b2-panel" aria-selected="false" '+
      'onclick="document.querySelector(\'[aria-selected=true]\').setAttribute(\'aria-selected\',\'false\'); this.setAttribute(\'aria-selected\',\'true\'); '+
      'document.querySelectorAll(\'[role=tabpanel]\').forEach(el=>el.hidden=el.id!==\'b2-panel\');">B-2</a></li></ul>')
      .replace('</main>','<div role="tabpanel" id="b2-panel" hidden>'+field('PERIOD','012025')+field('TIN',wp)+field('MODEL','Normal')+b2Table+'</div></main>'));

    routes.set(home,routes.get(home)+'<button class="tw-profilebtn-wide" title="Profil"><span class="tw-profile-text">'+
      '<span class="tw-profile-npwp">AKUN-UJI</span><span class="tw-profile-name">Penguji fiktif</span></span>'+
      '<span class="tw-profile-imp-chip">Definitif</span></button>');
    await page.goto(home);
    await configureHomeCapture('VAT_VATR');
    await ui.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
    await ui.getByRole('button',{name:'Unduh paket',exact:true}).click();
    const [capture]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
    const cPackage=await readPackage(await readFile(await capture.path()));
    assert.ok(cPackage.report.valid);
    const sourcePart=part=>cPackage.entries.find(entry=>entry.cap.konteks.bagian===part);
    assert.deepEqual(sourcePart('c')?.pages[0].Payload,{Data:[],TotalRecords:0});
    assert.deepEqual(sourcePart('c-total')?.pages[0].Payload,{TaxBase:0,OtherTaxBase:0,VAT:0,STLG:0});
    assert.equal(sourcePart('b2')?.pages[0].Payload.Data[0]['VAT (Rupiah)'],'122,25');
    assert.equal(sourcePart('b2').cap.total,1);
    assert.deepEqual(sourcePart('b2').cap.halamanSumber[0].pencocokan.rentangTampilan,{first:1,last:1,total:1});
    for(const part of ['c','c-total']){
      const proof=sourcePart(part).cap.halamanSumber[0].pencocokan;
      assert.ok(proof.awalTampilan && proof.akhirTampilan);
    }
    const [cViewer]=await Promise.all([ctx.waitForEvent('page'),ui.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
    await cViewer.locator('#role').selectOption('AR');
    await cViewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
    await cViewer.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
    await cViewer.getByRole('table',{name:'Daftar SPT',exact:true}).getByRole('button',{name:'Buka',exact:true}).click();
    const cForm=cViewer.getByRole('dialog');
    await cForm.getByText(/^Cakupan SPT PPN/).click();
    const quality=cForm.getByRole('table',{name:'Cakupan delapan bagian PPN',exact:true});
    for(const [name,status] of [['B2','Lengkap'],['C','Kosong terverifikasi'],['Total C','Lengkap']]){
      await quality.getByRole('row').filter({has:cViewer.getByRole('cell',{name,exact:true})}).getByRole('cell',{name:status,exact:true}).waitFor();
    }
    await cForm.getByRole('button',{name:'Tutup',exact:true}).click();
    await cViewer.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
    await cViewer.getByRole('button',{name:'KKP',exact:true}).click();
    await cViewer.getByLabel('Pilih indeks KKP').selectOption('PPN/N.10');
    const kkp=cViewer.getByRole('table',{name:'Pengujian per indeks'});
    await kkp.getByText('PPN · '+b2Number,{exact:true}).waitFor();
    await kkp.getByRole('cell',{name:'122,25',exact:true}).waitFor();
    const [xlsx]=await Promise.all([cViewer.waitForEvent('download'),cViewer.getByRole('button',{name:'Excel KKP ini',exact:true}).click()]);
    const book=await readZip(await readFile(await xlsx.path()));
    const n10=decodeText(book.get('xl/worksheets/sheet1.xml').data);
    assert.match(n10,/<v>122\.25<\/v>/);
    assert.match(n10,/b2\.json.*VAT \(Rupiah\)/);
    await cViewer.getByRole('navigation').getByRole('button',{name:'Muat paket',exact:true}).click();
    await cViewer.getByRole('button',{name:'Mode pengembang',exact:true}).click();
    await cViewer.getByRole('button',{name:'Impor appportal',exact:true}).click();
    await cViewer.getByLabel('Pilih berkas appportal').setInputFiles({name:'PM-simulasi.csv',mimeType:'text/csv',
      buffer:Buffer.from('Nomor Faktur;Masa;Tahun;NPWP Pembeli;DPP;PPN\n'+[b2Number,'01','2025',wp,'1.234,50','122,25'].join(';'))});
    const portal=cViewer.getByRole('heading',{name:'PM-simulasi.csv',exact:true}).locator('..');
    await portal.getByText('1 baris appportal dalam cakupan · 1 baris lampiran SPT · B2 + B3',{exact:true}).waitFor();
    const [reconciliation]=await Promise.all([cViewer.waitForEvent('download'),portal.getByRole('button',{name:'Excel rekonsiliasi',exact:true}).click()]);
    const portalBook=await cViewer.evaluate(async bytes=>{
      const {readXlsx}=await import('../archive/read-table.js');return readXlsx(Uint8Array.from(bytes));
    },Array.from(await readFile(await reconciliation.path())));
    const [header,detailRow]=portalBook.find(sheet=>sheet.name==='Rincian PM').rows;
    const compared=Object.fromEntries(header.map((key,i)=>[key,detailRow[i]]));
    assert.deepEqual([compared.Status,compared['Nomor SPT'],compared['DPP SPT'],compared['PPN SPT']],['Cocok',b2Number,1234.5,122.25]);
    assert.match(compared['Sumber SPT'],/b2\.json$/);
    await cViewer.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
    await cViewer.getByRole('button',{name:'KKA',exact:true}).click();
    const [kkaExcel]=await Promise.all([cViewer.waitForEvent('download'),cViewer.getByRole('button',{name:'Excel kertas kerja',exact:true}).click()]);
    const [kkaWord]=await Promise.all([cViewer.waitForEvent('download'),cViewer.getByRole('button',{name:'Word',exact:true}).click()]);
    const excel=await readZip(await readFile(await kkaExcel.path())),word=await readZip(await readFile(await kkaWord.path()));
    const l12=[...excel].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name)).map(([,m])=>decodeText(m.data))
      .find(text=>text.includes(supplier));
    assert.match(l12,/Pemasok simulasi B2[^]*?<v>1234\.5<\/v>[^]*?b2\.json · baris 1 · Selling Price \/ Tax Base \(Rupiah\), Seller TIN/);
    const wordRows=decodeText(word.get('word/document.xml').data).match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g);
    const summary=wordRows.find(row=>row.includes('Pemasok · Lampiran B2 PPN'));
    assert.match(summary,/>1234\.5<\/w:t>/);
    assert.match(summary,/Sebagian[^]*Cuplikan tabel 2025-01[^]*1 baris tanpa status tercantum/);
    assert.match(decodeText(word.get('word/_rels/document.xml.rels').data),/#KKA_L12_1/);
    assert.match(decodeText(excel.get('xl/workbook.xml').data).replaceAll('&apos;',"'"),/name="KKA_L12_1">'L-12 Mitra transaksi utama'!\$A\$1/);
    await cViewer.close();
  } finally {routes.set(list,originalVatList);}
  for (const [type,form,route,heading] of [
    ['ICT_WITR','Masa PPh 21/26',detail.replace('value-added-tax-return','article-21-26-tax-return').replace('VAT_VAT','ICT_WIT')+'?view=true','PEMOTONGAN PPH PASAL 21 DAN/ATAU PASAL 26'],
    ['ICT_WTR','Masa PPh Unifikasi',detail.replace('value-added-tax-return','withholding-tax-return').replace('VAT_VAT','01012025'),'SPT MASA PPH UNIFIKASI']
  ]) {
    const positive=type==='ICT_WITR';
    const labels=positive?['Induk','L-IA','L-IB','L-II','L-III']:['INDUK','DAFTAR-I','DAFTAR-II','LAMPIRAN-I'];
    const annexTable=(value,status)=>'<table><thead><tr><th>No.</th><th>DPP</th><th>STATUS</th></tr><tr><th></th><th><input type="search" aria-label="Cari"></th><th></th></tr></thead>'+
      '<tbody><tr><td>1</td><td>'+value+'</td><td'+(status?' data-status="'+status+'"':'')+'></td></tr></tbody></table>';
    const annexHeader=field('Nomor Identitas WP',wp)+'<div class="form-group row"><label>MASA PAJAK (MM-YYYY)</label><input type="text" class="annex-period"></div>';
    const withholdingPanel=i=>i===0?annexHeader+annexTable('85','Normal'):i===1?annexHeader+
      ['BPA2','BPA1'].map((title,index)=>'<p-panel><span class="p-panel-title">'+title+'</span>'+annexTable(index===0?'150':'100')+'</p-panel>').join(''):
      i===2?annexHeader+'<p-panel id="l2-bpa1"><span class="p-panel-title">BPA1</span>'+annexTable('200','Normal').replace(' data-status="Normal"></td>','>Normal</td>')+
      '<div class="p-paginator"><span class="p-paginator-current">Showing 1 to 1 of 3 entries</span>'+
      '<button type="button" aria-label="Next page" onclick="fillBpa1(this)">Next</button></div></p-panel>':'';
    const markup=(positive?'<main hidden>':'<main>')+'<h2>'+heading+'</h2><ul class="p-tabview-nav">'+labels.map((label,i)=>
      '<li><a role="tab" aria-controls="section'+i+'" aria-selected="'+(i===0)+'" onclick="selectPart(this)">'+label+'</a></li>').join('')+'</ul>'+
      '<div role="tabpanel" id="section0">'+field('1. NPWP',wp)+field('Masa Pajak','1')+field('Tahun Pajak','2025')+
      (positive?'<div class="form-group row"><label>Status SPT</label><input disabled value=""><span class="p-dropdown-label">Pembetulan</span></div>'
        :field('NPWP',other)+field('Status Penyampaian','-'))+
      '<table><tr><td>Jumlah pajak</td><td><input disabled value="500"></td></tr></table></div>'+
      labels.slice(1).map((_,i)=>'<div role="tabpanel" hidden id="section'+(i+1)+'">'+(positive?withholdingPanel(i):'')+'</div>').join('')+
      '<script>function selectPart(tab){const prior=document.querySelector("[aria-selected=true]");'+
      'document.getElementById(prior.getAttribute("aria-controls")).hidden=true;prior.setAttribute("aria-selected","false");'+
      'tab.setAttribute("aria-selected","true");const active=document.getElementById(tab.getAttribute("aria-controls"));active.hidden=false;'+
      'const period=active.querySelector(".annex-period");if(period)period.value="01-2025";'+
      'setTimeout(()=>active.querySelectorAll("[data-status]").forEach(cell=>cell.textContent=cell.dataset.status),450)}'+
      'function fillBpa1(button){const panel=button.closest("p-panel");button.disabled=true;'+
      'panel.querySelector(".p-paginator-current").textContent="Showing 2 to 3 of 3 entries";'+
      'panel.querySelector("tbody").innerHTML="<tr><td>2</td><td>300</td><td>Normal</td></tr><tr><td>3</td><td>400</td><td></td></tr>";'+
      'setTimeout(()=>panel.querySelector("tbody").rows[1].cells[2].textContent="Pembetulan",450)}'+
      (positive?'setTimeout(()=>document.querySelector("main").hidden=false,4600);':'')+'</script></main>';
    const oldList=routes.get(list);
    const listMarkup=oldList.replaceAll('SPT Masa PPN',form).replaceAll(detail,route);
    routes.set(route,markup);routes.set(list,positive?listMarkup.replaceAll('>Normal<','>Pembetulan 1<'):listMarkup);await page.goto(list);
    try {
      const value=await ui.evaluate(async ({wp,list,type,form})=>{
        const {planSptDetails}=await import('./app-spt-plan.js'), {sptNavigation}=await import('./app-spt-navigation.js');
        const period={from:{y:2025,m:1},to:{y:2025,m:1}};
        const listed={'Jenis SPT':form,'Masa Pajak':'Januari 2025','Model SPT':type==='ICT_WITR'?'Pembetulan 1':'Normal',
          'Nomor Bukti Penerimaan':'BPE-INDEX-JAN'};
        const {documents:[doc]}=planSptDetails({wp,period,items:[{source:'sptdaftar',wp,page:{Payload:{Data:[listed]}}}]});
        const tab=(await chrome.tabs.query({url:list}))[0];
        let waiting=0;
        const nav=sptNavigation({ext:chrome,wp,period,doc,allowLinkedReturn:true,onLoading:()=>waiting++});
        if(type==='ICT_WTR'){
          try {await nav.open(tab.id);} catch {return {restored:await nav.recoverIndex(tab.id,list)};}
          throw Error('The unverified signing identity was accepted');
        }
        const view=await nav.open(tab.id), capture=await nav.capture(view,'induk');
        const {readSptView}=await import('./app-spt-navigation.js');
        const [{result:unlinked}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readSptView,
          args:[{linkedIndex:list,linkedType:type,expectedUrl:(await chrome.tabs.get(tab.id)).url}]});
        const started=performance.now();
        const a1=await nav.capture(view,'l1b-a1'),blankWaitMs=performance.now()-started;
        const a2=await nav.capture(view,'l1b-a2');
        const annex=await nav.capture(view,'l1a');
        self.withholdingCheck={nav,view};
        return {parts:view.sections.map(s=>s.part),unresolved:view.unresolved,receipt:capture.receipt,basis:capture.identityBasis,unlinked,waiting,
          annex:[annex,a1,a2].map(part=>part.rows.map(row=>row.DPP)),status:[annex,a1].map(part=>part.rows[0].STATUS),blankWaitMs,
          values:capture.rows.filter(r=>r.Tabel===1).map(r=>r['Isian pada formulir'])};
      },{wp,list,type,form});
      if(positive){
        assert.deepEqual(value.parts,['induk','l1a','l1b-a1','l1b-a2','l2-a1','l2-a2','l3-bp21','l3-bp26']);
        assert.equal(value.unresolved,0);
        assert.ok(value.waiting>0);
        assert.equal(value.receipt,'BPE-INDEX-JAN');
        assert.deepEqual(value.values,['Jumlah pajak','500']);
        assert.match(value.basis,/pembetulan pada baris/);
        assert.equal(value.unlinked.meta['model spt'],'pembetulan');
        assert.deepEqual(value.annex,[['85'],['100'],['150']]);
        assert.deepEqual(value.status,['Normal','']);
        assert.ok(value.blankWaitMs>=1000&&value.blankWaitMs<4000);
        await page.locator('#section1 .annex-period').fill('02-2025');
        const changed=await ui.evaluate(async()=>{
          const {nav,view}=self.withholdingCheck;
          try {await nav.capture(view,'l1a');}catch(error){return error.code;}
          return '';
        });
        assert.equal(changed,'IDENTITY');
        await page.locator('#section1 .annex-period').fill('01-2025');
        await ui.evaluate(async list=>{
          const {nav,view}=self.withholdingCheck;
          await nav.returnToIndex(view,list,view.tabId);
        },list);
        await page.waitForURL(list);
        const editRoute=route.replace('?view=true','?view=false');
        routes.set(editRoute,markup);
        await page.goto(editRoute);
        await page.locator('main').waitFor();
        const readEdit=await ui.evaluate(async ({list,type,editRoute})=>{
          const {readSptView}=await import('./app-spt-navigation.js');
          const [tab]=await chrome.tabs.query({url:editRoute});
          const [{result}]=await chrome.scripting.executeScript({
            target:{tabId:tab.id},func:readSptView,args:[{linkedIndex:list,linkedType:type,linkedRevision:0,expectedUrl:editRoute}]
          });
          return result;
        },{list,type,editRoute});
        assert.equal(readEdit,null);
        routes.set(list,listMarkup.replaceAll('>Normal<','>Pembetulan 1<').replace(/>BPE-INDEX-(?:JAN|FEB)</g,'>-<'));
        await page.goto(list);
        const linkedId=new URL(route).pathname.split('/').at(-3);
        assert.deepEqual(await readUnnumbered(),{linked:linkedId,record:linkedId,receipt:null});
        const l2=await ui.evaluate(async()=>{
          const {nav,view}=self.unnumberedRun,pages=[];
          const skipParts=new Set(view.sections.map(section=>section.part).filter(part=>part!=='l2-a1'));
          await nav.collect(view,{limit:3,checkpoint:()=>{},skipParts,
            onPage(entry){
              if(entry.part==='l2-a1')pages.push({page:entry.page,status:entry.rows.map(row=>row.STATUS),checked:!!entry.recheckedStatus});
            },onIssue(){}});
          return pages;
        });
        assert.deepEqual(l2,[
          {page:1,status:['Normal'],checked:false},
          {page:2,status:['Normal','Pembetulan'],checked:true}
        ]);
      } else {assert.equal(value.restored,true);await page.waitForURL(list);}
    } finally {routes.set(list,oldList);}
  }
  const unificationRoute=detail.replace('value-added-tax-return','withholding-tax-return').replace('VAT_VAT','01012025')+'?view=true';
  const unificationHtml=()=>{
    const tabs=['INDUK','DAFTAR-I','DAFTAR-II','LAMPIRAN-I'];
    const table=value=>'<table><thead><tr><th>No.</th><th>Jumlah</th></tr></thead><tbody><tr><td>1</td><td>'+value+'</td></tr></tbody></table>';
    const identity=field('Masa Pajak','Januari 2025')+field('NPWP',wp);
    const panel=(index,contents)=>'<div role="tabpanel" id="unif'+index+'"'+(index?' hidden':'')+'>'+contents+'</div>';
    const tablePanel=(title,value)=>'<p-panel><span class="p-panel-title">'+title+'</span>'+table(value)+'</p-panel>';
    return '<main><style>p-panel{display:block}</style><h2>SPT MASA PPH UNIFIKASI</h2>'+
      '<ul class="p-tabview-nav">'+tabs.map((tab,i)=>'<li><a role="tab" aria-selected="'+(i===0)+'" aria-controls="unif'+i+'" onclick="selectTab(this)">'+tab+'</a></li>').join('')+'</ul>'+
      panel(0,'<section><h3>A. IDENTITAS PEMOTONG</h3>'+identity+field('Status Penyampaian','-')+'</section>'+
        table('75')+'<section><h3>C. PERNYATAAN DAN TANDA TANGAN</h3>'+field('NPWP',other)+'</section>')+
      panel(1,identity+tablePanel('TABEL I. BPPU','100')+tablePanel('TABEL II. BPNR','200'))+
      panel(2,identity+tablePanel('Tabel I. PPh yang Disetor Sendiri','300')+tablePanel('Tabel II. PPh yang Disetor secara Digunggung','400'))+
      panel(3,identity+table('500'))+
      '<script>function selectTab(tab){const old=document.querySelector("[aria-selected=true]");'+
      'document.getElementById(old.getAttribute("aria-controls")).hidden=true;old.setAttribute("aria-selected","false");'+
      'document.getElementById(tab.getAttribute("aria-controls")).hidden=false;tab.setAttribute("aria-selected","true");}</script></main>';
  };
  const unificationList=routes.get(list);
  routes.set(list,unificationList.replaceAll('SPT Masa PPN','SPT Masa PPh Unifikasi').replaceAll(detail,unificationRoute)
    .replaceAll('>Normal<','>Pembetulan 1<').replace(/>BPE-INDEX-(?:JAN|FEB)</g,'>-<'));
  routes.set(unificationRoute,unificationHtml());
  await page.goto(list);
  const unificationRecord=new URL(unificationRoute).pathname.split('/').at(-3);
  assert.deepEqual(await readUnnumbered(),{linked:unificationRecord,record:unificationRecord,receipt:null});
  const unification=await ui.evaluate(async()=>{
    const {nav,view}=self.unnumberedRun;
    const parts={},issues=[];
    await nav.collect(view,{limit:10,checkpoint:()=>{},
      onPage:entry=>{parts[entry.part]=entry.part==='induk'?null:entry.rows[0].Jumlah;},
      onIssue:(section,error)=>issues.push([section.part,error.message])});
    return {parts,issues};
  });
  assert.deepEqual(unification.issues,[]);
  assert.deepEqual(unification.parts,{induk:null,'d1-bpu':'100','d1-bpnr':'200','d2-sp':'300','d2-cy':'400',lamp1:'500'});
  await page.locator('#unif3 .form-group:nth-of-type(2) input').evaluate((input,value)=>input.value=value,other);
  assert.equal(await ui.evaluate(async()=>{
    const {nav,view}=self.unnumberedRun;
    try{await nav.capture(view,'lamp1');return null;}catch(error){return error.code;}
  }),'IDENTITY');
  const expectRejection=()=>ui.evaluate(async()=>{
    const {nav,view}=self.unnumberedRun;
    try{await nav.capture(view,'induk');return null;}catch(error){return error.code;}
  });
  for(const [selector,value] of [['#unif0 section:first-child input:nth-of-type(1)','Februari 2025'],['#unif0 section:first-child .form-group:nth-of-type(2) input',other],
    ['#unif0 section:first-child .form-group:nth-of-type(3) input','Normal']]){
    await page.goto(unificationRoute);
    await page.locator(selector).first().evaluate((input,value)=>input.value=value,value);
    assert.equal(await expectRejection(),'IDENTITY');
  }
  await page.goto(unificationRoute);
  await page.locator('#unif0 h3').first().evaluate(el=>el.textContent='C. PERNYATAAN DAN TANDA TANGAN');
  assert.equal(await expectRejection(),'IDENTITY');
  const amendedUnificationList=routes.get(list);
  routes.set(list,amendedUnificationList.replaceAll('>Pembetulan 1<','>Normal<'));
  await page.goto(list);
  assert.deepEqual(await readUnnumbered(),{linked:unificationRecord,record:unificationRecord,receipt:null});
  assert.equal(await ui.evaluate(()=>self.unnumberedRun.view.meta['model spt']),'normal');
  routes.set(list,amendedUnificationList.replaceAll("location.href='"+unificationRoute+"'","window.open('"+unificationRoute+"','_blank')"));
  routes.set(unificationRoute,'<main id="waiting" aria-busy="true">Memuat identitas</main><div id="ready" hidden>'+unificationHtml()+'</div>'+
    '<script>const switchTab=selectTab;selectTab=function(tab){switchTab(tab);if(tab.getAttribute("aria-controls")!=="unif1")return;'+
    'const panel=document.getElementById("unif1");panel.setAttribute("aria-busy","true");'+
    'setTimeout(()=>panel.removeAttribute("aria-busy"),2200)};'+
    'setTimeout(()=>{document.getElementById("waiting").remove();document.getElementById("ready").hidden=false},5200)</script>');
  await page.goto(home);
  await configureHomeCapture('ICT_WTR');
  const openedTabs=[];
  const observe=page=>openedTabs.push(page);
  ctx.on('page',observe);
  await ui.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await ui.locator('#status').getByText(/Menunggu Coretax selesai memuat formulir SPT 2025-01 · pembetulan 1.*Sisa batas tunggu/).waitFor();
  assert.match(await ui.locator('#progress-estimate').innerText(),/0 dari 1 versi SPT diproses.*Antrean memuat 1 versi untuk dicocokkan lewat formulir/);
  await ui.getByText(/^Tarikan sebelumnya · /).waitFor();
  const latest=ui.getByRole('table',{name:'Tarikan terakhir per WP',exact:true});
  await latest.getByRole('button',{name:'Unduh paket',exact:true}).click();
  ctx.off('page',observe);
  assert.equal(openedTabs.length,0);
  const [archive]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await archive.path()));
  assert.equal(pkg.report.valid,true);
  assert.equal(pkg.manifest.wp.npwp,wp);
  assert.ok(pkg.manifest.eksekusi.pembacaanCoretax[0].tahap.find(stage=>stage.kode==='sptisi').durasiMs>=7400);
  const captured=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi');
  assert.deepEqual(captured.map(entry=>entry.cap.konteks.bagian).sort(),Object.keys(unification.parts).sort(),
    JSON.stringify(pkg.manifest.cek));
  assert.ok(captured.every(entry=>entry.cap.konteks.spt.dariTautanDaftar&&entry.cap.konteks.spt.pemb===1&&
    entry.cap.konteks.spt.npwp===wp&&entry.cap.konteks.spt.recordId===unificationRecord));
  const [analysis]=await Promise.all([ctx.waitForEvent('page'),latest.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await analysis.locator('#role').selectOption('AR');
  await analysis.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await analysis.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  await analysis.getByRole('table',{name:'Daftar SPT',exact:true}).getByRole('button',{name:'Buka',exact:true}).click();
  const returnDialog=analysis.getByRole('dialog');
  await returnDialog.getByRole('combobox',{name:'Induk / lampiran'}).selectOption('d1-bpu');
  await returnDialog.getByRole('cell',{name:'100',exact:true}).waitFor();
  routes.set(list,unificationList);
  assert.equal(fixture.visited.some(address=>address.endsWith('/incorrect')),false);
  console.log('The receipt selected in the index, the read-only form, the active appendix and the owner change matched their expected results.');
} finally { await fixture.close(); }
