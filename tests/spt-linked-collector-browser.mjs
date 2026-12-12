import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {completeView} from '../extension/app-spt-snapshots.js';
import {compareCaptures} from '../scripts/compare-captures.mjs';
import {home,list,origin,wp,other,launchHomeFixture} from './scraper-home-fixture.mjs';

const {ctx,routes,blocked,close}=await launchHomeFixture();
try{
  const type='VAT_VATTRNTEVATC',label='Masa PPN non-PKP / pemungut';
  const record='00000000-0000-4000-8000-000000000057',numberedId='00000000-0000-4000-8000-000000000058',receipt='BPE-UJI-PEMUNGUT';
  const url=name=>origin+'/returnsheets/id-ID/simulasi-pemungut/'+name+'?view=true';
  const forms=[['normal','Januari','Normal'],['revisi','Januari','Pembetulan 1'],
    ['wp-lain','Februari','Normal'],['jenis-lain','Maret','Normal'],['bernomor','April','Normal']];
  const directoryRows=forms.map(([name,month,model])=>
    '<tr><td><a target="_blank" href="'+url(name)+'">Lihat SPT</a></td>'+
    ['PPN',label,month+' 2025',model,'Dilaporkan',name==='bernomor'?numberedId:'',''].map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('');
  routes.set(list,routes.get(list).replace(/<tbody>.*?<\/tbody>/s,'<tbody>'+directoryRows+'</tbody>')
    .replace('1 sampai 2 dari 2 baris','1 sampai 5 dari 5 baris'));
  const fields=values=>'<dl>'+Object.entries(values).map(([name,value])=>'<dt>'+name+'</dt><dd>'+value+'</dd>').join('')+'</dl>';
  const table=body=>'<table><thead><tr><th>Nomor</th><th>DPP</th></tr></thead><tbody>'+body+'</tbody></table>';
  function detail(name,month,model,identity){
    const revision=name==='revisi';
    const amount=revision?15400:12000;
    return '<main>'+fields({'NPWP Wajib Pajak':name==='wp-lain'?other:wp,'Jenis SPT':name==='jenis-lain'?'VAT_VATR':label,
      'Masa Pajak':month+' 2025','Tahun Pajak':'2025','Model SPT':model,...identity})+
      '<section aria-label="Induk SPT">'+fields({Keterangan:name==='wp-lain'?'MILIK-WP-LAIN':name==='jenis-lain'?'JENIS-PAJAK-LAIN':'Contoh pemungut'})+'</section>'+
      '<section aria-label="Lampiran 1">'+table('<tr><td>0007</td><td>'+amount+'</td></tr>')+
      '<span role="status">Menampilkan 1 sampai 1 dari 1 baris</span></section>'+
      '<section aria-label="Lampiran 2">'+table('<tr><td colspan="2">Tidak ada data</td></tr>')+
      '<span role="status">Menampilkan 0 sampai 0 dari 0 baris</span></section>'+
      '<section aria-label="Lampiran 2: Jumlah">'+fields({DPP:0,PPN:0})+'</section></main>';
  }
  const normal=detail(...forms[0],{'ID SPT':record,'Nomor BPE':'BPE-UJI-NORMAL'});
  routes.set(url('normal'),'<main id="waiting" aria-busy="true">Memuat SPT</main><div id="ready" hidden>'+normal+'</div>'+
    '<script>setTimeout(()=>{document.getElementById("waiting").remove();document.getElementById("ready").hidden=false},5200);</script>');
  routes.set(url('revisi'),detail(...forms[1],{'Nomor BPE':receipt}));
  routes.set(url('wp-lain'),detail(...forms[2],{'Nomor BPE':'BPE-WP-LAIN'}));
  routes.set(url('jenis-lain'),detail(...forms[3],{'Nomor BPE':'BPE-JENIS-LAIN'}));
  routes.set(url('bernomor'),detail(...forms[4],{'ID SPT':numberedId}));
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const source=await ctx.newPage();await source.goto(home);
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);
  await app.locator('#officer').fill('Penguji fiktif');
  for(const id of ['year-start','year-end'])await app.locator('#'+id).selectOption('2025');
  await app.locator('#month-start').selectOption('01');
  await app.locator('#month-end').selectOption('04');
  for(const input of await app.locator('#sources input').all())await input.setChecked(['sptdaftar','sptisi'].includes(await input.inputValue()));
  for(const input of await app.locator('#forms input').all())await input.setChecked(await input.inputValue()===type);
  await app.locator('#consent').check();
  let newTabs=0;const observe=()=>newTabs++;
  ctx.on('page',observe);
  await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).click();
  await app.getByRole('button',{name:'Unduh paket',exact:true}).click({timeout:30000});
  const [download]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await download.path()));
  ctx.off('page',observe);
  assert.equal(newTabs,0);
  assert.equal(source.url(),home);
  assert.equal(pkg.report.valid,true);
  const captures=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi');
  const numbered=captures.filter(entry=>entry.cap.konteks.spt.recordId===numberedId);
  assert.deepEqual(numbered.map(entry=>entry.cap.konteks.bagian).sort(),['induk','l1','l2','l2-total']);
  assert.ok(numbered.every(entry=>entry.cap.konteks.spt.masa==='04042025'&&!entry.cap.konteks.spt.dariTautanDaftar));
  const details=captures.filter(entry=>entry.cap.konteks.spt.recordId!==numberedId);
  assert.equal(details.length,8,JSON.stringify(pkg.manifest.cek));
  assert.ok(details.every(entry=>entry.path.startsWith('spt/PPN-PEMUNGUT/2025-01/')&&
    entry.cap.konteks.spt.npwp===wp&&entry.cap.konteks.spt.dariTautanDaftar===true));
  assert.deepEqual([...new Set(details.map(entry=>entry.cap.konteks.bagian))].sort(),['induk','l1','l2','l2-total']);
  assert.ok(details.filter(entry=>entry.cap.konteks.spt.pemb===0).every(entry=>entry.cap.konteks.spt.recordId===record));
  assert.ok(details.filter(entry=>entry.cap.konteks.spt.pemb===1).every(entry=>
    entry.cap.konteks.spt.nomor===receipt&&/\/p01_cuplikan-[a-f0-9]{64}\//.test(entry.path)));
  assert.ok(details.filter(entry=>entry.cap.konteks.bagian==='l2').every(entry=>
    entry.pages[0].Payload.TotalRecords===0&&completeView(entry)));
  assert.doesNotMatch(JSON.stringify(pkg.entries),/MILIK-WP-LAIN|JENIS-PAJAK-LAIN/);
  assert.equal(pkg.manifest.eksekusi.pembacaanCoretax[0].status,'Sebagian');
  assert.ok(pkg.manifest.eksekusi.pembacaanCoretax[0].tahap.find(stage=>stage.kode==='sptisi').durasiMs>=5200);
  const compared=compareCaptures(pkg,pkg).rincianSptPeriodeBersama;
  assert.deepEqual([compared.versiCocok,compared.bagian.induk.berpasangan,compared.bagian.lampiran.berpasangan],[3,3,9]);

  const [viewer]=await Promise.all([ctx.waitForEvent('page'),app.getByRole('button',{name:'Buka di Analisis',exact:true}).click()]);
  await viewer.locator('#role').selectOption('AR');
  await viewer.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  await viewer.getByRole('navigation').getByRole('button',{name:'SPT',exact:true}).click();
  await viewer.getByRole('table',{name:'Daftar SPT',exact:true}).getByRole('row').filter({hasText:/Januari 2025|2025-01/})
    .getByRole('button',{name:'Buka',exact:true}).click();
  const dialog=viewer.getByRole('dialog');
  const revisionIndex=await dialog.getByRole('combobox',{name:'Versi',exact:true}).locator('option').evaluateAll(options=>
    options.findIndex(option=>/Pembetulan 1/i.test(option.text)));
  assert.ok(revisionIndex>=0);
  await dialog.getByRole('combobox',{name:'Versi',exact:true}).selectOption({index:revisionIndex});
  await dialog.getByRole('combobox',{name:'Induk / lampiran',exact:true}).selectOption('l1');
  await dialog.getByRole('cell',{name:'0007',exact:true}).waitFor();
  await dialog.getByRole('cell',{name:/^15[.]?400$/}).waitFor();
  const [excel]=await Promise.all([viewer.waitForEvent('download'),dialog.getByRole('button',{name:'Excel formulir',exact:true}).click()]);
  const book=await readZip(await readFile(await excel.path()));
  const sheets=[...book].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name)).map(([,file])=>decodeText(file.data));
  assert.ok(sheets.some(xml=>xml.includes('0007')&&/15400|15\.400/.test(xml)));
  assert.ok(sheets.some(xml=>xml.includes('Lampiran 2: Jumlah')));
  assert.deepEqual(blocked,[]);
  console.log('PPN Pemungut: dua versi tanpa nomor pada daftar, satu versi bernomor, empat bagian per versi, nol terkonfirmasi, pembanding dan Excel AR lulus.');
}finally{await close();}
