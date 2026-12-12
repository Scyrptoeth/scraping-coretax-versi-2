import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {delimitedRows} from '../extension/app-data.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {readPackage} from '../extension/archive/package.js';
import {rowsOf} from '../extension/analisis/model.js';
import {sourceLabel} from '../extension/analisis/display-fields.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const fixture=resolve(process.env.VERITAX_FIXTURES||'01-VERITAX_v1.32.0','CONTOH-paket-DEMO-FIKTIF.zip');
const profile=await mkdtemp(join(tmpdir(),'scv2-raw-tables-'));
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,executablePath:process.env.CHROMIUM_PATH,
    viewport:{width:1280,height:800},args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker'),page=await browser.newPage();
  const errors=[],network=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(new URL(request.url()).origin);});
  const open=async file=>{
    await page.goto(new URL('analisis/index.html',worker.url()).href);
    await page.locator('#filePkg').setInputFiles(file);
    await page.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
    await page.getByRole('navigation',{name:'Bagian aplikasi'}).getByRole('button',{name:'Data mentah',exact:true}).click();
    await page.getByRole('heading',{name:'Data mentah',exact:true}).waitFor();
  };
  const rail=page.getByRole('group',{name:'Daftar tabel dan berkas'});
  const button=name=>page.getByRole('button',{name,exact:true});
  async function download(name){
    const [file]=await Promise.all([page.waitForEvent('download'),button(name).click()]);
    return readFile(await file.path());
  }
  async function totals(table){
    return table.evaluate(node=>Object.fromEntries([...node.tFoot.rows[1].cells].flatMap((cell,i)=>
      cell.textContent?[[node.tHead.rows[0].cells[i].textContent,cell.textContent]]:[])));
  }
  await open(fixture);
  for(const group of ['PPh Badan','PPh 21/26','PPh Unifikasi','PPN','Buku besar','Profil WP','Bukti potong','Registrasi','Dokumen','Daftar SPT']){
    assert.equal(await rail.getByRole('heading',{name:group,exact:true}).count(),1,group);
  }
  const l9=page.getByRole('table',{name:/L9 Tabel 1/});
  assert.deepEqual(await totals(l9),{'Harga perolehan':'1.200.000.000','Nilai buku awal tahun':'850.000.000','Nilai penyusutan fiskal tahun ini':'150.000.000'});
  await l9.getByRole('cell',{name:'Garis lurus',exact:true}).first().waitFor();

  const listSearch=page.getByRole('searchbox',{name:'Cari bagian atau berkas'});
  await listSearch.fill('Lampiran A2');
  const pick=rail.getByRole('button',{name:/Lampiran A2/});
  assert.match(await pick.innerText(),/683 baris · \d+ kolom/);
  await pick.click();await listSearch.fill('');
  assert.ok(await pick.evaluate(node=>node.querySelector('small').getBoundingClientRect().bottom<=node.getBoundingClientRect().bottom));
  const table=page.getByRole('table',{name:/Lampiran A2/});
  await table.waitFor();
  assert.equal(await table.locator('tbody tr').count(),200);
  assert.equal(await table.locator('tfoot').count(),0);
  await page.getByText(/Pilih satu versi SPT untuk setiap masa/).waitFor();
  const version=page.getByRole('combobox',{name:'Versi SPT'});
  await version.selectOption('latest');
  await table.getByText('Subtotal · 601 baris',{exact:true}).waitFor();
  const expected={'Dasar pengenaan pajak':'163.015.660.548','DPP nilai lain':'149.431.022.191',PPN:'13.793.482.053',PPnBM:'0'};
  assert.deepEqual(await totals(table),expected);
  assert.equal(await table.locator('tbody tr').count(),200);
  const scroll=page.getByRole('region',{name:/Area gulir .*Lampiran A2/});
  await scroll.evaluate(node=>{node.scrollLeft=node.scrollWidth;});
  assert.ok(await scroll.evaluate(node=>node.scrollLeft>0&&document.documentElement.scrollWidth<=innerWidth));
  assert.equal(delimitedRows((await download('CSV')).toString('utf8')).length,602);
  const sheet=(await readZip(await download('Excel bagian ini'))).get('xl/worksheets/sheet1.xml');
  assert.equal((decodeText(sheet.data).match(/<row\b/g)||[]).length,602);
  await button('Tampilkan semua').click();
  await page.getByText('601 dari 601 baris ditampilkan',{exact:true}).waitFor();
  assert.deepEqual(await totals(table),expected);
  const search=page.getByRole('searchbox',{name:/Cari di tabel .*Lampiran A2/});
  await search.fill('Januari 2025');
  await table.locator('tfoot th').filter({hasNotText:'601 baris'}).waitFor();
  const [columns,...january]=delimitedRows((await download('CSV')).toString('utf8'));
  assert.ok(january.length>0&&january.length<601);
  const taxBase=columns.indexOf('Dasar pengenaan pajak');
  const januaryAmount=january.reduce((sum,row)=>sum+Number(row[taxBase]),0);
  assert.equal((await totals(table))['Dasar pengenaan pajak'],januaryAmount.toLocaleString('id-ID'));
  await search.fill('zzz-tidak-ada-di-paket');
  await page.getByText('0 dari 0 baris ditampilkan',{exact:true}).waitFor();
  assert.equal(await table.locator('tfoot').count(),0);
  await search.fill('');await table.getByText('Subtotal · 601 baris',{exact:true}).waitFor();
  await page.getByText('Lihat berkas sumber',{exact:true}).click();
  await page.locator('.data-split details[open] button').first().click();
  await button('Berkas sumber').waitFor();
  assert.equal(await button('Berkas sumber').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.data-table-content tfoot').count(),0);

  await button('Tabel data standar').click();
  await rail.getByRole('button',{name:'Buku besar gabungan',exact:true}).click();
  const ledgerTotals=await totals(page.getByRole('table',{name:'Buku besar gabungan',exact:true}));
  assert.equal(ledgerTotals.Jumlah,'2.596.454.520');
  assert.equal(ledgerTotals['Sisa jumlah'],'-73.545.480');
  await rail.getByRole('button',{name:'Objek pajak (PBB)',exact:true}).click();
  assert.deepEqual(await totals(page.getByRole('table',{name:'Objek pajak (PBB)',exact:true})),{'Luas tanah':'6.200','Luas bangunan':'4.100'});
  await rail.getByRole('button',{name:'Daftar SPT dilaporkan',exact:true}).click();
  await page.getByRole('table',{name:'Daftar SPT dilaporkan',exact:true}).waitFor();

  if(process.env.CORETAX_ORIGINAL_ZIP){
    await open(process.env.CORETAX_ORIGINAL_ZIP);
    const list=rail.getByRole('button',{name:'Daftar SPT dilaporkan',exact:true});
    assert.match(await list.innerText(),/805 baris · \d+ kolom/);
    await list.click();
    const area=page.getByRole('region',{name:'Area gulir Daftar SPT dilaporkan',exact:true});
    await area.evaluate(node=>{node.scrollLeft=node.scrollWidth;});
    assert.ok(await area.evaluate(node=>node.scrollLeft>0&&document.documentElement.scrollWidth<=innerWidth));
    await button('Berkas sumber').click();assert.ok(await rail.getByRole('button').count()>100);
  }
  if(process.env.VERITAX_ISSUED_FIXTURE){
    const issuedPath=process.env.VERITAX_ISSUED_FIXTURE;
    const {entries}=await readPackage(await readFile(issuedPath));
    const source=entries.find(e=>e.cap.sumber==='bpterbit'&&rowsOf(e).some(r=>r.WithholdingSlipsNumber&&r.EmployeeTin));
    const slip=rowsOf(source).find(r=>r.WithholdingSlipsNumber&&r.EmployeeTin);
    const title='Bukti potong yang diterbitkan WP';
    await open(issuedPath);
    await rail.getByRole('button',{name:title,exact:true}).click();
    assert.ok(await rail.getByRole('button',{name:'Bukti potong dari lawan transaksi',exact:true}).isVisible());
    const issuedTable=page.getByRole('table',{name:title,exact:true});
    await issuedTable.getByRole('columnheader',{name:'NPWP penerima penghasilan',exact:true}).waitFor();
    assert.equal(await issuedTable.locator('tfoot').count(),0);
    await page.getByRole('searchbox',{name:'Cari di tabel '+title,exact:true}).fill(slip.WithholdingSlipsNumber);
    const [names,...matching]=delimitedRows((await download('CSV')).toString('utf8'));
    const row=matching.find(r=>r[names.indexOf('Nomor bukti potong')]===slip.WithholdingSlipsNumber);
    assert.ok(row);
    assert.equal(row[names.indexOf('NPWP penerima penghasilan')],slip.EmployeeTin);
    assert.equal(row[names.indexOf('Berkas sumber')],source.path);
    const book=await readZip(await download('Excel bagian ini'));
    const data=decodeText(book.get('xl/worksheets/sheet1.xml').data);
    assert.ok(data.includes(source.path)&&data.includes('NPWP penerima penghasilan'));
    const shownSlip=issuedTable.getByRole('row').filter({has:page.getByRole('cell',{name:slip.WithholdingSlipsNumber,exact:true})});
    await shownSlip.getByRole('button',{name:sourceLabel(source.path),exact:true}).first().click();
    await page.getByRole('table',{name:sourceLabel(source.path),exact:true})
      .getByRole('columnheader',{name:'NPWP penerima penghasilan',exact:true}).waitFor();
    const emptySource=entries.find(e=>e.cap.sumber==='bpterbit'&&e.cap.lengkap===true&&rowsOf(e).length===0);
    await listSearch.fill(sourceLabel(emptySource.path));
    await rail.getByRole('button',{name:sourceLabel(emptySource.path),exact:true}).click();
    await page.getByText('0 baris · 0 kolom · Berkas sumber · Ditandai lengkap',{exact:true}).waitFor();
    await page.getByText('Tidak ada baris pada sumber ini.',{exact:true}).waitFor();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log('Daftar berkelompok, subtotal L9, PPN A2, PBB, saringan versi dan pencarian, gulir kanan, ekspor, serta penelusuran sumber lulus secara luring.');
}finally{await browser?.close();await rm(profile,{recursive:true,force:true});}
