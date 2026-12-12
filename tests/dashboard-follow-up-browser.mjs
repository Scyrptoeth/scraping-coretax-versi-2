import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {sourceLabel} from '../extension/analisis/display-fields.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const extension=resolve(process.env.EXTENSION_DIR||'extension'),wp='0000000000000017';
const sample=await createPackage({meta:{wp:{nama:'Badan fiktif',npwp:wp},opsi:{periode:{from:{y:2025,m:1},to:{y:2026,m:12}}}},
  entries:[{path:'profil/informasi-umum.json',cap:{sumber:'info',lengkap:true,baris:1,konteks:{npwp:wp}},pages:[{Payload:{
    GeneralInformation:{UniqueIdentificationNumber:wp},MainEconomicCode:{TradeClassificationCode:'01262',ActivityDescription:'Kegiatan uji',
      IsMainEconomicCode:true,ValidFrom:'2025-01-01',ValidTo:'2025-12-31'}}}]},
  {path:'bukubesar/2025-12.json',cap:{sumber:'bb',lengkap:false,baris:1,konteks:{npwp:wp}},pages:[{Payload:{Data:[
    {RecordId:'FIKTIF',AccountingTypeCode:'Payment',PeriodCode:'12122025',PostingDate:'2026-01-02',Amount:90,IsCancelled:false}
  ]}}]}]});
const profile=await mkdtemp(join(tmpdir(),'scv2-dashboard-'));
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const sw=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker'),p=await browser.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('analisis/index.html',sw.url()).href);
  await p.locator('#role').selectOption('AR');
  await p.locator('#filePkg').setInputFiles({name:'fiktif.zip',mimeType:'application/zip',buffer:Buffer.from(await sample.arrayBuffer())});
  await p.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
  const button=name=>p.getByRole('button',{name,exact:true}),nav=p.getByRole('navigation',{name:'Bagian aplikasi'});
  const dashboard=async()=>{await nav.getByRole('button',{name:'Dasbor',exact:true}).click();await p.getByRole('heading',{name:'Tindak lanjut',exact:true}).waitFor();};
  await dashboard();
  await p.getByText('KLU utama untuk tahun ini belum dapat dipastikan dari paket.').waitFor();
  async function checkPaymentBasis(criterion){
    await p.getByText('Perhitungan dan sumber indikator',{exact:true}).click();
    const pay=p.getByRole('table',{name:'Sumber indikator dasbor'}).getByRole('row').filter({hasText:'Pembayaran (buku besar)'});
    await pay.getByText('Data sebagian',{exact:true}).waitFor();
    await pay.getByText(sourceLabel('bukubesar/2025-12.json'),{exact:true}).waitFor();
    assert.doesNotMatch(await pay.innerText(),/bukubesar\/2025-12\.json/);
    await pay.getByText(criterion).waitFor();
    assert.equal(await pay.getByRole('button').count(),0);
  }
  await checkPaymentBasis('0 pembayaran masuk menurut masa pajak bulanan dan 1 menurut tanggal.');
  await p.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
  await checkPaymentBasis('1 pembayaran masuk menurut masa pajak bulanan dan 0 menurut tanggal.');
  const evidence=p.locator('.table-panel').filter({has:p.getByRole('table',{name:'Sumber indikator dasbor'})});
  const [file]=await Promise.all([p.waitForEvent('download'),evidence.getByRole('button',{name:'Excel bagian ini',exact:true}).click()]);
  const sheet=decodeText((await readZip(await readFile(await file.path()))).get('xl/worksheets/sheet1.xml').data);
  assert.match(sheet,/1 pembayaran masuk menurut masa pajak bulanan dan 0 menurut tanggal/);
  assert.match(sheet,/bukubesar\/2025-12\.json/);
  await button('Lihat sumber Pembayaran (buku besar)').click();
  const sourceDialog=p.getByRole('dialog',{name:'Pembayaran (buku besar)',exact:true});
  await sourceDialog.getByText('90 rupiah · Data sebagian',{exact:true}).waitFor();
  await sourceDialog.getByText('1 pembayaran masuk menurut masa pajak bulanan dan 0 menurut tanggal.').waitFor();
  await sourceDialog.getByRole('button',{name:'Buku besar · 2025-12',exact:true}).click();
  await p.waitForURL(url=>url.hash==='#/tabel');
  await p.getByRole('heading',{name:'Buku besar · 2025-12',exact:true}).waitFor();
  assert.equal(await p.locator('select[aria-label="Pilih tabel"]').inputValue(),'bukubesar/2025-12.json');
  await dashboard();
  await p.getByRole('heading',{name:'Kegiatan uji',exact:true}).waitFor();
  await button('Telusuri KLU di Probis').click();await p.waitForURL(url=>url.hash==='#/probis/klu');await button('01262').first().waitFor();
  for(const [label,destination,ready] of [
    ['Buka laporan temuan langsung','kerja/tl','#direct-findings-title'],
    ['Buka laporan temuan indikatif','kerja/ti','#indicative-findings-title'],
    ['Periksa pelaporan SPT','profil/lapor','.profile-mobile'],
    ['Periksa mutu data','mutu','h2:text-is("Cakupan sumber penarikan")'],
    ['Buka simulasi sanksi','kerja/sim','h2:text-is("Penghitungan per masa")'],
  ]){
    await dashboard();await button(label).click();await p.waitForURL(url=>url.hash==='#/'+destination);
    await p.locator(ready).first().waitFor({state:'attached'});
  }
  await p.setViewportSize({width:390,height:844});await dashboard();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await button('Lihat sumber Pembayaran (buku besar)').click();
  await sourceDialog.waitFor();
  await p.keyboard.press('Escape');
  await sourceDialog.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);console.log('Dasbor membuka berkas sumber yang tepat dan keenam tujuan tindak lanjut. Dialog dapat digunakan pada layar ponsel.');
}finally{await browser?.close();await rm(profile,{recursive:true,force:true});}
