import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const ext=resolve(process.env.EXTENSION_DIR||'extension'),profile=await mkdtemp(join(tmpdir(),'v2-simulasi-'));
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{offline:true,headless:true,channel:'chromium',
    executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker'),p=await browser.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.goto(new URL('analisis/index.html',worker.url()).href);
  await p.locator('#role').selectOption('AR');
  const wp={npwp:'0000000000000017',nama:'Contoh simulasi'};
  const entries=[['01',7000,10000,0,-3000],['02',13000,9000,3000,1000],['03',14000,10000,0,4000],['04',14500,10000,0,4500]].map(([m,pk,pm,carry,net])=>({
    path:'spt/PPN/2025-'+m+'/p00_sample-'+m+'/induk.json',cap:{lengkap:true,konteks:{npwp:wp.npwp}},pages:[{Payload:{FormData:JSON.stringify({
      OutputTaxMustBeSelfCollected:{VAT:pk},InputTaxCanBeCalculated:{VAT:pm+carry},CarryForwardOfInputTax:{VAT:carry},
      VATUnderOrOverPaid:{VAT:net},VATIsDepositedInAdvance:{VAT:0}})}}]}));
  const zip=await createPackage({meta:{wp},entries});
  await p.locator('#filePkg').setInputFiles({name:'contoh.zip',mimeType:'application/zip',buffer:Buffer.from(await zip.arrayBuffer())});
  await p.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
  const button=name=>p.getByRole('button',{name,exact:true}),menu=button('SIM · Simulasi ketetapan');
  await p.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
  await button('KKP').click();await p.getByLabel('Pilih indeks KKP').selectOption('PPN/N.3.1');
  await p.getByRole('row').filter({has:p.getByRole('cell',{name:'2025-01',exact:true})}).getByRole('button',{name:'Buka'}).click();
  const dialog=p.getByRole('dialog');
  await dialog.getByLabel('Nilai setelah pengujian').fill('9000');await dialog.getByLabel('Dokumen atau rujukan bukti').fill('UJI-PPN');
  await dialog.getByLabel('Nama penguji').fill('Penguji fiktif');await dialog.getByLabel('Penjelasan hasil uji').fill('Selisih contoh Januari');
  await dialog.getByRole('button',{name:'Simpan hasil uji'}).click();await menu.click();
  const title=p.getByRole('heading',{name:'Simulasi ketetapan',exact:true});
  assert.ok(await title.evaluate(h=>h===document.activeElement));
  await p.getByLabel('Tanggal rencana ketetapan').fill('2025-04-01');await p.getByLabel('Tanggal rencana ketetapan').press('Tab');
  const sum=p.getByRole('table',{name:'Ringkasan simulasi ketetapan'});
  await sum.getByRole('cell',{name:'3.500',exact:true}).waitFor();
  const [file]=await Promise.all([p.waitForEvent('download'),button('Excel simulasi').click()]);
  const book=await readZip(await readFile(await file.path()));
  assert.match(decodeText(book.get('xl/workbook.xml').data),/name="Kaskade PPN"/);
  assert.match(decodeText(book.get('xl/worksheets/sheet1.xml').data),/<v>3500<\/v>/);
  assert.match(decodeText(book.get('xl/worksheets/sheet2.xml').data),/UJI-PPN/);
  await button('Buka simulasi sanksi manual').click();await p.getByRole('heading',{name:'Simulasi SKPKB'}).waitFor();
  assert.equal(await p.getByLabel('Tanggal rencana ketetapan').inputValue(),'2025-04-01');
  await button('KKP').click();await menu.click();
  await p.setViewportSize({width:375,height:780});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

  await p.setViewportSize({width:1280,height:850});
  const nav=name=>p.getByRole('navigation').getByRole('button',{name,exact:true});
  await button('KKP').click();
  await p.getByLabel('Pilih indeks KKP').selectOption('PPN/N.3.1');
  for(const [period,amount] of [['2025-03','114000'],['2025-04','114500']]){
    await p.getByRole('row').filter({has:p.getByRole('cell',{name:period,exact:true})}).getByRole('button',{name:'Buka'}).click();
    await dialog.getByLabel('Nilai setelah pengujian').fill(amount);
    await dialog.getByLabel('Dokumen atau rujukan bukti').fill('UJI-'+period);
    await dialog.getByLabel('Nama penguji').fill('Penguji fiktif');
    await dialog.getByLabel('Penjelasan hasil uji').fill('Dasar bunga pada masa uji.');
    await dialog.getByRole('button',{name:'Simpan hasil uji'}).click();
  }
  await nav('Bantuan').click();
  const change={format:'SEDOTAX-REGULASI',versi:'1',sumber:'Tarif uji dua bulan',tanggal:'2025-03-20',tarif:{
    '2025-04':{kmk:'UJI-04',p13_2:1.25},'2025-05':{kmk:'UJI-05',p13_2:2.75}}};
  await p.getByLabel('Buka berkas pembaruan tarif').setInputFiles({name:'tarif-uji.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(change))});
  const preview=p.getByRole('table',{name:'Perubahan tarif bulanan'});
  for(const decision of ['UJI-04','UJI-05'])await preview.getByRole('cell',{name:decision,exact:true}).waitFor();
  await button('Terapkan tarif untuk sesi ini').click();
  await nav('Kertas Kerja').click();await button('KKP').click();await menu.click();
  await p.getByLabel('Tanggal rencana ketetapan').fill('2025-05-01');await p.getByLabel('Tanggal rencana ketetapan').press('Tab');
  const downloadBook=async name=>{
    const [handle]=await Promise.all([p.waitForEvent('download'),button(name).click()]);
    return readZip(await readFile(await handle.path()));
  };
  const rateBook=await downloadBook('Excel simulasi');
  const cascade=decodeText(rateBook.get('xl/worksheets/sheet2.xml').data).match(/<row\b[^>]*>[\s\S]*?<\/row>/g);
  const visibleCascade=p.getByRole('table',{name:'Kaskade PPN',exact:true});
  const interestColumn=(await visibleCascade.getByRole('columnheader').allTextContents()).indexOf('Bunga Pasal 13(2)');
  assert.ok(interestColumn>=0);
  for(const [period,interest,decision] of [['2025-03',2500,'UJI-04'],['2025-04',2750,'UJI-05']]){
    const visible=visibleCascade.getByRole('row').filter({has:p.getByRole('cell',{name:period,exact:true})});
    await visible.getByText('Tarif '+decision+' · '+change.sumber+' · '+change.tanggal,{exact:false}).waitFor();
    assert.equal(await visible.getByRole('cell').nth(interestColumn).textContent(),interest.toLocaleString('id-ID'));
    const row=cascade.find(r=>r.includes('>'+period+'<'));
    assert.ok(row.includes('<v>'+interest+'</v>')&&row.includes(decision));
    assert.ok(row.includes(change.sumber)&&row.includes(change.tanggal),'Each simulated rate must carry the source and date of the update.');
  }
  await button('KKP').click();await p.getByLabel('Pilih indeks KKP').selectOption('PPN/N.3.1');
  const kkpRates=await downloadBook('Excel semua KKP');
  await button('KKA').click();
  const kkaRates=await downloadBook('Excel kertas kerja');
  for(const workbook of [kkpRates,kkaRates]){
    const xml=[...workbook].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name)).map(([,entry])=>decodeText(entry.data)).join('\n');
    assert.ok(xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g)
      .some(row=>row.includes('Pilihan tarif bunga sesi')&&row.includes('Tarif uji dua bulan · 2025-03-20')));
  }

  const findReview=async text=>{
    await p.getByRole('searchbox',{name:'Cari di tabel Daftar temuan',exact:true}).fill(text);
    return p.getByRole('table',{name:'Daftar temuan',exact:true}).locator('tbody tr');
  };
  await (await findReview('Selisih contoh Januari')).getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByLabel('Hasil penelaahan').selectOption('Terjelaskan');
  await button('KKP').click();await p.getByLabel('Pilih indeks KKP').selectOption('PPN/N.3.1');
  await p.getByRole('table',{name:'Pengujian per indeks'}).getByRole('row')
    .filter({has:p.getByRole('cell',{name:'2025-01',exact:true})}).getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByLabel('Nilai setelah pengujian').fill('9500');
  await dialog.getByLabel('Dokumen atau rujukan bukti').fill('UJI-PPN-REVISI');
  await dialog.getByLabel('Penjelasan hasil uji').fill('Penyesuaian hasil uji Januari');
  await dialog.getByLabel('Pokok berdasarkan pengujian (Rp, opsional)').fill('2500');
  await dialog.getByLabel('Klasifikasi hasil yang berbeda').selectOption('verified');
  await dialog.getByRole('button',{name:'Simpan hasil uji',exact:true}).click();
  await menu.click();
  const pkHeader=visibleCascade.getByRole('columnheader',{name:'PK setelah uji',exact:true});
  await pkHeader.waitFor();
  const testedPk=await pkHeader.evaluate(cell=>cell.cellIndex);
  const january=visibleCascade.getByRole('row').filter({has:p.getByRole('cell',{name:'2025-01',exact:true})});
  assert.equal(await january.getByRole('cell').nth(testedPk).innerText(),'7.000');
  await button('Buka simulasi sanksi manual').click();
  await button('Tambah masa simulasi').click();
  assert.equal(await dialog.getByLabel('Salin dasar bunga dari butir berbukti',{exact:true}).count(),0);
  await dialog.getByRole('button',{name:'Tutup',exact:true}).click();
  const workbookXml=(book,name)=>{
    const xml=decodeText(book.get('xl/workbook.xml').data);
    const id=xml.match(new RegExp('<sheet name="'+name+'" sheetId="(\\d+)"'))[1];
    return decodeText(book.get('xl/worksheets/sheet'+id+'.xml').data);
  };
  await button('KKP').click();
  const closedKkp=await downloadBook('Excel semua KKP');
  for(const name of ['Temuan Langsung','Temuan Sementara','Daftar TS','Kaskade PPN']){
    assert.doesNotMatch(workbookXml(closedKkp,name),/UJI-PPN-REVISI/);
  }
  assert.match(workbookXml(closedKkp,'INDUK'),/UJI-PPN-REVISI/);
  await button('KKA').click();
  const updatedFinding=await findReview('Penyesuaian hasil uji Januari');
  await updatedFinding.getByRole('cell',{name:'Terjelaskan',exact:true}).waitFor();
  const closedKka=await downloadBook('Excel kertas kerja');
  assert.doesNotMatch(workbookXml(closedKka,'L-8 Temuan langsung'),/UJI-PPN-REVISI/);
  const closedWord=await downloadBook('Word');
  assert.doesNotMatch(decodeText(closedWord.get('word/document.xml').data),/UJI-PPN-REVISI/);
  await (await findReview('Penyesuaian hasil uji Januari')).getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByLabel('Hasil penelaahan').selectOption('Dalam pengujian');
  const reopenedKka=await downloadBook('Excel kertas kerja');
  assert.equal((workbookXml(reopenedKka,'L-8 Temuan langsung').match(/UJI-PPN-REVISI/g)||[]).length,1);
  await button('KKP').click();await menu.click();
  assert.equal(await january.getByRole('cell').nth(testedPk).innerText(),'9.500');
  assert.equal((workbookXml(await downloadBook('Excel simulasi'),'Kaskade PPN').match(/UJI-PPN-REVISI/g)||[]).length,1);
  await button('Buka simulasi sanksi manual').click();
  await button('Tambah masa simulasi').click();
  const eligible=dialog.getByLabel('Salin dasar bunga dari butir berbukti',{exact:true});
  assert.equal(await eligible.getByRole('option').count(),2);
  await eligible.selectOption('0');
  assert.equal(await dialog.getByLabel('Dasar bunga dari hasil pengujian (Rp)',{exact:true}).inputValue(),'2500');
  await dialog.getByRole('button',{name:'Tutup',exact:true}).click();

  await p.goto(new URL('analisis/index.html',worker.url()).href);
  await p.locator('#role').selectOption('AR');
  const annual=await createPackage({meta:{wp},entries:[{
    path:'spt/BADAN/2025/p00_badan-fiktif/induk.json',cap:{lengkap:true,konteks:{npwp:wp.npwp}},
    pages:[{Payload:{FormData:JSON.stringify({MainFormData:{TaxYear:2025,TaxableIncome:600000000,IncomeTaxInAYear:132000000,
      UnderpaymentIncomeTax:100000,AccountingPeriodEnd:'2025-12-31',CurrencyCode:'IDR'}})}}]
  }]});
  await p.locator('#filePkg').setInputFiles({name:'badan-fiktif.zip',mimeType:'application/zip',buffer:Buffer.from(await annual.arrayBuffer())});
  await p.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
  await p.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
  await button('KKP').click();
  const indices=p.getByLabel('Pilih indeks KKP'),workpaper=p.getByRole('table',{name:'Pengujian per indeks'});
  const value=dialog.getByLabel('Nilai setelah pengujian');
  const saveReview=async reference=>{
    await dialog.getByLabel('Dokumen atau rujukan bukti').fill(reference);
    await dialog.getByLabel('Nama penguji').fill('Penguji fiktif');
    await dialog.getByLabel('Penjelasan hasil uji').fill('Dasar hitung pada contoh fiktif.');
    await dialog.getByRole('button',{name:'Simpan hasil uji',exact:true}).click();
  };
  await indices.selectOption('BADAN/B');
  await workpaper.getByRole('row').filter({has:p.getByRole('cell',{name:'Penghasilan kena pajak',exact:true})}).getByRole('button',{name:'Buka'}).click();
  await value.fill('610000999');await saveReview('PKP-FIKTIF');
  await indices.selectOption('BADAN/B.11');await workpaper.getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByText('Hitung PPh dari PKP hasil uji',{exact:true}).click();
  await dialog.getByRole('button',{name:'Salin PKP yang diuji di B'}).click();
  assert.equal(await dialog.getByLabel('PKP hasil uji (Rp)').inputValue(),'610000999');
  const regime=dialog.getByRole('combobox',{name:'Dasar tarif hasil uji'});
  const calculate=dialog.getByRole('button',{name:'Hitung dan gunakan PPh terutang'});
  await regime.selectOption('ordinary');await calculate.click();assert.equal(await value.inputValue(),'134200000');
  await regime.selectOption('facility');await dialog.getByLabel('Peredaran bruto hasil uji (Rp)').fill('6000000000');
  await calculate.click();assert.equal(await value.inputValue(),'80520000');
  assert.equal(await dialog.getByLabel('Pokok berdasarkan pengujian (Rp, opsional)').inputValue(),'');
  await saveReview('TARIF-FIKTIF');
  const [kkp]=await Promise.all([p.waitForEvent('download'),button('Excel KKP ini').click()]);
  const xlsx=await readZip(await readFile(await kkp.path()));
  const kkpXml=decodeText(xlsx.get('xl/worksheets/sheet1.xml').data);
  assert.match(kkpXml,/<v>80520000<\/v>/);
  assert.match(kkpXml,/Pasal 31E.*6\.000\.000\.000/);
  const [workfile]=await Promise.all([p.waitForEvent('download'),button('Unduh berkas kerja').click()]);
  const saved=await readFile(await workfile.path());
  const savedTax=JSON.parse(saved).rows.find(r=>r.document==='TARIF-FIKTIF');
  assert.deepEqual(savedTax.companyTaxInputs,{taxableIncome:610000999,regime:'facility',grossTurnover:6000000000});
  assert.equal(savedTax.principal,null);
  await p.locator('input[type=file][accept=".json"]').setInputFiles({name:'berkas-kerja-fiktif.json',mimeType:'application/json',buffer:saved});
  await button('Ganti isi sesi ini').click();
  await menu.click();
  const reviewedTax=p.getByRole('table',{name:'Pembanding PPh Badan',exact:true}).getByRole('row').filter({hasText:'PPh terutang hasil uji'});
  await reviewedTax.getByRole('cell',{name:'80.520.000',exact:true}).waitFor();
  const [simFile]=await Promise.all([p.waitForEvent('download'),button('Excel simulasi').click()]);
  const simBook=await readZip(await readFile(await simFile.path()));
  const simXml=decodeText(simBook.get('xl/worksheets/sheet1.xml').data);
  assert.match(simXml,/PPh terutang hasil uji.*<v>80520000<\/v>.*KKP B\.11/);

  if(process.env.VERITAX_FIXTURES){
    await p.goto(new URL('analisis/index.html',worker.url()).href);
    await p.locator('#filePkg').setInputFiles(resolve(process.env.VERITAX_FIXTURES,'CONTOH-paket-DEMO-FIKTIF.zip'));
    await p.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
    await nav('Bantuan').click();
    const update={format:'SEDOTAX-REGULASI',versi:'1',tanggal:'2025-12-15',sumber:'Tarif uji Badan',
      tarif:{'2026-01':{kmk:'UJI-BADAN-01',p13_2:1.25},'2026-02':{kmk:'UJI-BADAN-02',p13_2:2.75}}};
    await p.getByLabel('Buka berkas pembaruan tarif').setInputFiles({name:'uji-badan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(update))});
    await preview.getByRole('cell',{name:'UJI-BADAN-01',exact:true}).waitFor();
    await button('Terapkan tarif untuk sesi ini').click();
    await nav('Kertas Kerja').click();await button('KKP').click();
    await p.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
    await menu.click();
    const scenario=p.getByRole('table',{name:'Pembanding PPh Badan',exact:true}).getByRole('row').filter({hasText:'Bunga · skenario dengan asumsi kredit'});
    const checkNote=async(cell,note)=>{
      await cell.filter({hasText:note}).waitFor();
      assert.equal(await cell.getByRole('button').count(),0);
    };
    await checkNote(scenario.getByRole('cell').nth(2),/Isi tanggal rencana ketetapan/);
    await p.getByLabel('Tanggal rencana ketetapan').fill('2026-02-01');await p.getByLabel('Tanggal rencana ketetapan').press('Tab');
    const rateTrace='Tarif 2026-01 · 1,25% per bulan · UJI-BADAN-01 · Tarif uji Badan · 2025-12-15';
    await scenario.getByRole('cell',{name:'13.850.231',exact:true}).waitFor();
    await checkNote(scenario.getByRole('cell').nth(2),rateTrace);
    const simulation=await downloadBook('Excel simulasi');
    const exported=decodeText(simulation.get('xl/worksheets/sheet1.xml').data).match(/<row\b[^>]*>[\s\S]*?<\/row>/g)
      .find(row=>row.includes('Bunga · skenario dengan asumsi kredit'));
    assert.ok(exported.includes('<v>13850231</v>')&&exported.includes(rateTrace));
    await button('Kembali ke daftar indeks').click();await button('TI · Temuan indikatif').click();
    const indicated=p.getByRole('table',{name:'Pembanding ketetapan dari nilai awal',exact:true});
    await indicated.getByRole('cell',{name:'13.850.231',exact:true}).waitFor();
    await checkNote(indicated.getByRole('row').filter({hasText:'PPh Badan'}).getByRole('cell').nth(6),rateTrace);
    const workbook=await downloadBook('Excel temuan indikatif');
    assert.ok(decodeText(workbook.get('xl/worksheets/sheet1.xml').data).includes(rateTrace));
  }
  assert.deepEqual(errors,[]);
  console.log('SIM lulus untuk kaskade PPN, penelaahan KKP dan KKA, tarif umum, fasilitas 31E, berkas kerja serta pembanding B.11.');
}finally{await browser?.close();await rm(profile,{recursive:true,force:true});}
