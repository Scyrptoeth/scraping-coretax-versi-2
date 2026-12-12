import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const profile=await mkdtemp(join(tmpdir(),'scv2-program-tests-'));

async function fixture(name,npwp){
  const pkg=await createPackage({meta:{wp:{npwp,nama:name},opsi:{periode:{from:{y:2024},to:{y:2025}}}},entries:[
    {path:'spt/PPN/2025-01/p00_fiktif/induk.json',cap:{lengkap:true},pages:[{Payload:{Data:[{VATUnderOrOverPaid:{VAT:0}}]}}]}
  ]});
  return {name:name+'.zip',mimeType:'application/zip',buffer:Buffer.from(await pkg.arrayBuffer())};
}

let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,acceptDownloads:true,
    executablePath:process.env.CHROMIUM_PATH,viewport:{width:1280,height:850},
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker');
  const page=await browser.newPage(),errors=[],external=[];
  page.setDefaultTimeout(7000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(new URL(request.url()).origin);});
  const base=new URL('analisis/index.html',worker.url()).href;
  await page.goto(base);
  const nav=page.getByRole('navigation',{name:'Bagian aplikasi'}),screen=page.locator('#screen');
  const btn=(name,parent=screen)=>parent.getByRole('button',{name,exact:true});
  const modal=page.getByRole('dialog'),heading=year=>page.getByRole('heading',{name:'Daftar uji · '+year,exact:true});
  const code='INV-PINDAI',secondCode='SPT-VERSI';
  const catalogue=screen.getByRole('table',{name:'Program pengujian',exact:true});
  const list=screen.getByRole('table',{name:'Daftar uji KKP',exact:true});
  const row=id=>list.getByRole('row').filter({has:page.getByRole('cell',{name:id,exact:true})});
  const year=screen.getByRole('combobox',{name:'Tahun pajak',exact:true});
  const empty=screen.getByText('Belum ada prosedur yang dipilih untuk WP dan tahun ini.',{exact:true});
  const npwpA='0000000000000051',npwpB='0000000000000052';
  const [pkgA,pkgB]=await Promise.all([fixture('WP A Fiktif',npwpA),fixture('WP B Fiktif',npwpB)]);
  const selectA=()=>page.locator('#taxpayer').selectOption({label:'WP A Fiktif · '+npwpA});
  const selectB=()=>page.locator('#taxpayer').selectOption({label:'WP B Fiktif · '+npwpB});
  const showProgram=async()=>{
    await btn('Bantuan',nav).click();
    await screen.getByRole('link',{name:'Program pengujian',exact:true}).click();
  };
  const chooseCode=async id=>{
    const search=screen.getByRole('searchbox',{name:'Cari prosedur'});
    await search.fill(id);
    await btn('Tambahkan '+id+' ke daftar uji',catalogue).click();
    await catalogue.getByRole('cell',{name:'Ditambahkan',exact:true}).waitFor();
    assert.equal(await search.inputValue(),id);
    assert.equal(await btn('Tambahkan '+id+' ke daftar uji',catalogue).count(),0);
  };
  const download=async name=>{
    const [file]=await Promise.all([page.waitForEvent('download'),btn(name).click()]);
    return readFile(await file.path());
  };
  const importWork=buffer=>screen.locator('input[type=file][accept=".json"]').setInputFiles({
    name:'Berkas-kerja-fiktif.json',mimeType:'application/json',buffer});

  await showProgram();
  await screen.getByText(/Pilih paket WP yang lulus pemeriksaan integritas/).waitFor();
  assert.equal(await btn('Buka daftar uji di KKP').count(),0);
  await btn('Muat paket',nav).click();
  await page.locator('#filePkg').setInputFiles([pkgA,pkgB]);
  await page.locator('#taxpayer option').filter({hasText:'WP A Fiktif'}).waitFor({state:'attached'});
  await selectA();
  await showProgram();
  await screen.getByRole('combobox',{name:'Tahun daftar uji',exact:true}).selectOption('2025');
  await chooseCode(code);
  await chooseCode(secondCode);
  await btn('Buka daftar uji di KKP').click();
  await heading(2025).waitFor();
  await row(code).getByRole('cell',{name:'Belum diuji',exact:true}).waitFor();

  await btn('Buka',row(code)).click();
  const status=modal.getByRole('combobox',{name:'Status uji',exact:true});
  const reason=modal.getByLabel('Alasan atau catatan uji'),proof=modal.getByLabel('Rujukan bukti');
  await status.selectOption('Tidak relevan');
  await btn('Simpan hasil uji',modal).click();
  assert.ok(await reason.evaluate(input=>input.validity.valueMissing));
  await status.selectOption('Selesai');
  await btn('Simpan hasil uji',modal).click();
  assert.ok(await proof.evaluate(input=>input.validity.valueMissing));
  const result={status:'Selesai',reason:'Angka cocok dengan dokumen fiktif.',proof:'DOK.1, Lampiran A halaman 2'};
  await reason.fill(result.reason);
  await proof.fill(result.proof);
  await btn('Simpan hasil uji',modal).click();
  await row(code).getByRole('cell',{name:result.proof,exact:true}).waitFor();

  const work=await download('Unduh berkas kerja'),saved=JSON.parse(work),key=JSON.stringify(['programTests',code]);
  assert.equal(saved.tahun,'2025');
  assert.deepEqual(saved.programTests[code],result);
  assert.equal(saved.programTests[secondCode].status,'Belum diuji');
  assert.ok(Number.isFinite(Date.parse(saved.editTimes[key])));
  const workbook=await readZip(await download('Excel bagian ini'));
  const listed=decodeText(workbook.get('xl/worksheets/sheet1.xml').data);
  for(const value of [code,result.status,result.reason,result.proof])assert.ok(listed.includes('>'+value+'<'),value);

  await year.selectOption('2024');
  await empty.waitFor();
  await importWork(work);
  await page.getByText(/Lembar ini harus berasal dari paket dan tahun yang sama/).waitFor();
  await year.selectOption('2025');
  await row(code).getByRole('cell',{name:result.reason,exact:true}).waitFor();
  await selectB();
  await empty.waitFor();
  await importWork(work);
  await page.getByText(/Lembar ini harus berasal dari paket dan tahun yang sama/).waitFor();
  await selectA();
  await row(code).getByRole('cell',{name:result.proof,exact:true}).waitFor();

  await page.reload();
  await btn('Muat paket',nav).click();
  await page.locator('#filePkg').setInputFiles(pkgA);
  await page.locator('#taxpayer option').filter({hasText:'WP A Fiktif'}).waitFor({state:'attached'});
  await page.goto(base+'#/kerja/daftar-uji');
  await heading(2025).waitFor();
  await empty.waitFor();
  await importWork(work);
  await row(code).getByRole('cell',{name:result.proof,exact:true}).waitFor();

  await btn('Buka',row(code)).click();
  await status.selectOption('Menunggu bukti');
  await reason.fill('Catatan lokal fiktif untuk ditelaah.');
  await proof.fill('');
  await btn('Simpan hasil uji',modal).click();
  await row(code).getByRole('cell',{name:'Menunggu bukti',exact:true}).waitFor();
  await importWork(work);
  await modal.getByRole('heading',{name:'Pratinjau berkas kerja'}).waitFor();
  const merge=btn('Gabungkan isian',modal);
  assert.ok(await merge.isDisabled());
  await modal.locator('summary').filter({hasText:/^(Lokal|Berkas) ·/}).evaluateAll(nodes=>nodes.forEach(node=>node.click()));
  for(const value of ['Catatan lokal fiktif untuk ditelaah.',result.reason,result.proof]){
    await modal.getByText(value,{exact:true}).waitFor();
  }
  await modal.getByRole('combobox',{name:/Versi untuk Daftar uji · INV-PINDAI/}).selectOption('berkas');
  await merge.click();
  await row(code).getByRole('cell',{name:result.proof,exact:true}).waitFor();

  await btn('Buka',row(secondCode)).click();
  await btn('Keluarkan dari daftar',modal).click();
  await btn('Keluarkan prosedur',modal).click();
  await row(secondCode).waitFor({state:'detached'});
  const afterRemoval=JSON.parse(await download('Unduh berkas kerja'));
  assert.equal(afterRemoval.programTests[secondCode],null);
  assert.ok(afterRemoval.auditLog.some(event=>event.action==='removeProgramTest'));
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('Daftar uji KKP lulus: pemilihan, status dan rujukan, isolasi WP/tahun, Excel, buka ulang, gabung berkas, serta keluarkan prosedur.');
}finally{
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
