import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {helpExamples} from '../extension/analisis/help-demo.js';
import {helpTopics} from '../extension/analisis/help-topics.js';
import {findTestingPrograms,testingPrograms} from '../extension/analisis/testing-programs.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const profile=await mkdtemp(join(tmpdir(),'scv2-help-'));
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,executablePath:process.env.CHROMIUM_PATH,
    viewport:{width:1280,height:850},args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker'),page=await browser.newPage();
  const errors=[],external=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(new URL(request.url()).origin);});
  await page.goto(new URL('analisis/index.html',worker.url()).href);
  const tabs=page.getByRole('navigation',{name:'Bagian aplikasi'}),directory=page.getByRole('navigation',{name:'Topik Bantuan'});
  const help=()=>tabs.getByRole('button',{name:'Bantuan',exact:true}).click();
  const choose=async title=>{
    const link=directory.getByRole('link',{name:title,exact:true});
    await link.click();
    await directory.locator('[aria-current="page"]').filter({hasText:title}).waitFor();
  };
  await help();
  await directory.waitFor();
  assert.equal(await directory.getByRole('link').count(),22);
  for(const topic of helpTopics){
    await choose(topic.title);
    await page.waitForURL(url=>url.hash===(topic.id==='mulai'?'#/bantuan':'#/bantuan/'+topic.id));
    await page.locator('#help-topic-title').waitFor();
    assert.equal(await directory.locator('[aria-current="page"]').innerText(),topic.title);
  }
  await page.getByRole('heading',{name:'Tentang pemutar',exact:true}).waitFor();
  assert.ok(await directory.evaluate(node=>node.scrollTop>0),'The last topic must be reachable by scrolling the list');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const search=page.getByRole('searchbox',{name:'Cari topik bantuan'});
  await search.fill('sidik jari');
  assert.ok(await directory.getByRole('link',{name:'Membaca isi paket',exact:true}).isVisible());
  await search.fill('topik-tidak-terdaftar');
  await page.getByText('Tidak ada topik yang cocok.',{exact:true}).waitFor();
  assert.equal(await directory.getByRole('link').count(),0);
  await search.fill('');
  await choose('Masalah umum');
  await page.getByText('Antrean penarikan tidak muncul',{exact:true}).click();
  await page.getByText(/pilih Pulihkan antrean dari ZIP dan periksa/).waitFor();
  await choose('Paket latihan fiktif');
  assert.equal(await page.locator('.help-example').count(),4);
  const [zip]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Unduh contoh Badan',exact:true}).click()]);
  const packageBytes=await readFile(await zip.path()),downloaded=await readPackage(packageBytes);
  assert.equal(downloaded.report.valid,true);
  assert.match(downloaded.manifest.wp.nama,/Contoh Fiktif/);
  for(const example of helpExamples){
    await page.getByRole('button',{name:'Buka contoh '+example.title,exact:true}).click();
    await page.waitForURL(url=>url.hash==='#/muat');
    await page.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
    assert.ok((await page.locator('#taxpayer option:checked').innerText()).includes(example.title));
    await help();await choose('Paket latihan fiktif');
  }
  await choose('Regulasi dan tarif bunga');
  assert.equal(await page.getByRole('table',{name:'Rujukan peraturan',exact:true}).locator('tbody tr').count(),207);
  assert.equal(await page.getByRole('table',{name:'Tarif bunga bulanan',exact:true}).locator('tbody tr').count(),47);
  await choose('Program pengujian');
  const table=page.getByRole('table',{name:'Program pengujian',exact:true}),region=page.getByRole('region',{name:'Area gulir program pengujian'});
  assert.equal(await table.locator('tbody tr').count(),testingPrograms.length);
  async function checkExport(expected){
    const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Unduh hasil ke Excel'}).click()]);
    const members=await readZip(await readFile(await file.path()));
    const sheet=decodeText(members.get('xl/worksheets/sheet1.xml').data);
    assert.equal((sheet.match(/<row\b/g)||[]).length,expected.length+1);
    for(const program of expected)assert.ok(sheet.includes('>'+program.code+'<'),program.code);
  }
  await checkExport(testingPrograms);
  await region.evaluate(node=>{node.scrollLeft=node.scrollWidth;});
  assert.ok(await region.evaluate(node=>node.scrollLeft>0&&document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('combobox',{name:'Tahap pengujian'}).selectOption({label:'Modus'});
  assert.equal(await table.locator('tbody tr').count(),findTestingPrograms({stage:'Modus'}).length);
  await page.getByRole('combobox',{name:'Tahap pengujian'}).selectOption({label:'Inventaris'});
  await page.getByRole('searchbox',{name:'Cari prosedur'}).fill('INV-PINDAI');
  assert.equal(await table.locator('tbody tr').count(),1);
  await table.getByRole('cell',{name:'INV-PINDAI',exact:true}).waitFor();
  await checkExport(findTestingPrograms({query:'INV-PINDAI',stage:'Inventaris'}));
  await page.getByRole('checkbox',{name:'Dapat dilakukan dengan data Coretax saja'}).check();
  await page.getByText('Tidak ada prosedur yang cocok. Ubah kata kunci atau saringan.',{exact:true}).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').getByRole('searchbox',{name:'Kata kunci pencarian cepat'}).fill('Tentang pemutar');
  await page.getByRole('dialog').getByRole('button',{name:'Bantuan · Tentang pemutar',exact:true}).click();
  await page.getByRole('heading',{name:'Tentang pemutar',exact:true}).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Bantuan luring: 22 topik sampai bagian terakhir, pencarian, FAQ, empat paket fiktif, regulasi, tarif, dan program pengujian lulus.');
}finally{await browser?.close();await rm(profile,{recursive:true,force:true});}
