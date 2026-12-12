import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createPackage,readPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {indexPackage} from '../extension/analisis/model.js';
import {buildIndex} from '../extension/analisis/kkp-index.js';
import {sourceLabel} from '../extension/analisis/display-fields.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const fixtures=process.env.VERITAX_FIXTURES;
if(!fixtures)throw Error('Set VERITAX_FIXTURES to the local fictitious reference directory.');
const profile=await mkdtemp(join(tmpdir(),'coretax-kkp-test-')), extension=resolve(process.env.EXTENSION_DIR||'extension');
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension],acceptDownloads:true});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker');
  const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const url=worker.url().slice(0,worker.url().lastIndexOf('/'))+'/analisis/index.html';
  await page.goto(url);
  const names=(await readdir(fixtures)).filter(n=>n.startsWith('CONTOH-')&&n.endsWith('.zip'));assert.equal(names.length,4);
  const checks=new Set();
  const download=async title=>{
    const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:title,exact:true}).click()]);
    return readFile(await file.path());
  };
  for(const name of names){
    const bytes=await readFile(join(fixtures,name)),pkg=indexPackage(await readPackage(bytes));
    const op=pkg.forms.some(f=>f.type==='OP'),year=pkg.forms.find(f=>f.type===(op?'OP':'BADAN')).year;
    const index=buildIndex(pkg,year), group=index.groups.find(g=>g.ref===(op?'B-17':'B.1'));
    assert.ok(group, 'Expected an applicable workpaper in each fictitious package');
    await page.getByRole('navigation').getByRole('button',{name:'Muat paket',exact:true}).click();
    await page.locator('#filePkg').setInputFiles({name,mimeType:'application/zip',buffer:bytes});
    await page.waitForFunction(hash=>document.getElementById('taxpayer')?.value===hash,pkg.report.manifestHash);
    await page.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
    await page.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
    await page.getByRole('button',{name:'KKP',exact:true}).click();
    await page.locator('#crumb').filter({hasText:/^Kertas Kerja › KKP$/}).waitFor();
    await page.getByLabel('Tahun pajak',{exact:true}).selectOption(year);
    const directory=page.getByRole('region',{name:'Daftar indeks KKP'});
    await directory.waitFor();
    assert.equal(await page.locator('#crumb').textContent(),'Kertas Kerja › KKP');
    assert.equal(await directory.locator('button[aria-controls="kkp-current"]').count(),index.groups.length);
    await directory.getByRole('region',{name:'Keluaran'}).getByRole('button',{name:'JD · Jadwal pemeriksaan'}).waitFor();
    const indexButton=directory.getByRole('button').filter({has:page.getByText(group.title,{exact:true})});
    await indexButton.focus();
    assert.ok(await indexButton.evaluate(button=>document.activeElement===button));
    await page.keyboard.press('Enter');
    assert.equal(await indexButton.getAttribute('aria-pressed'),'true');
    const workpaper=page.locator('#kkp-current'), heading=workpaper.getByRole('heading',{name:group.ref+' · '+group.title,exact:true});
    await page.waitForFunction(()=>document.activeElement?.id==='kkp-current-title',undefined,{timeout:5000});
    assert.ok(await heading.evaluate(el=>document.activeElement===el));
    const exportActions=workpaper.getByRole('group',{name:'Ekspor KKP',exact:true});
    const [tableArea,singleExport,fullExport]=await Promise.all([
      workpaper.getByRole('table',{name:'Pengujian per indeks',exact:true}).boundingBox(),
      exportActions.getByRole('button',{name:'Excel KKP ini',exact:true}).boundingBox(),
      exportActions.getByRole('button',{name:'Excel semua KKP',exact:true}).boundingBox()
    ]);
    assert.ok(singleExport.y<tableArea.y&&fullExport.y<tableArea.y,'Exports must appear before the workpaper table');
    await page.getByRole('button',{name:'Kembali ke daftar indeks',exact:true}).click();
    assert.ok(await indexButton.evaluate(b=>b===document.activeElement));
    await page.getByLabel('Pilih indeks KKP').selectOption(group.key);
    const table=page.getByRole('table',{name:'Pengujian per indeks'});
    await table.getByText(group.lines[0].topic,{exact:true}).first().waitFor();
    for(const g of index.groups)checks.add(g.key);
    if(!op){
      await page.getByLabel('Pilih indeks KKP').selectOption('BADAN/B');
      const details=page.getByRole('table',{name:'Rincian dan angka pembanding'});
      for(const code of ['K1','K2','K3','K4'])await details.getByRole('cell',{name:code,exact:true}).waitFor();
      const sheet=await readZip(await download('Excel KKP ini'));
      const xml=decodeText(sheet.get('xl/worksheets/sheet1.xml').data);
      const currency=index.groups.find(g=>g.key==='BADAN/B').support.find(row=>row.Kode==='PKP').Satuan;
      assert.equal(xml.includes('ROUNDDOWN('),currency==='IDR');
      assert.ok(xml.includes('FiscalNetIncomeAfterTax'));
      await page.getByLabel('Pilih indeks KKP').selectOption(group.key);
    }
    if(name==='CONTOH-paket-DEMO-FIKTIF.zip'){
      await page.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
      await page.getByLabel('Pilih indeks KKP').selectOption('UNIFIKASI/G.2.1');
      const source=table.getByRole('cell',{name:/Pasal pajak \/ Dasar pengenaan pajak/}).first();
      await source.waitFor();
      assert.doesNotMatch(await table.innerText(),/TaxArticle|TaxBase/);
      await source.locator('..').getByRole('button',{name:'Buka',exact:true}).click();
      const review=page.getByRole('dialog');
      await review.getByText(/Sumber · .*Pasal pajak \/ Dasar pengenaan pajak/).waitFor();
      assert.doesNotMatch(await review.innerText(),/TaxArticle|TaxBase/);
      await page.keyboard.press('Escape');
      const raw=await readZip(await download('Excel KKP ini'));
      assert.match(decodeText(raw.get('xl/worksheets/sheet1.xml').data),/TaxArticle \/ TaxBase/);
      await page.getByLabel('Tahun pajak',{exact:true}).selectOption('2024');
      const annual=buildIndex(pkg,'2024').groups.find(g=>g.key==='BADAN/B.1').lines[0];
      for(const [key,expected] of [['PPN/N.5','0'],['BADAN/B.1.4',annual.amount.toLocaleString('id-ID')]]){
        await page.getByLabel('Pilih indeks KKP').selectOption(key);
        await table.getByRole('button',{name:'Buka',exact:true}).first().click();
        const dialog=page.getByRole('dialog'),values=dialog.locator('dl[aria-label="Nilai pada isian sumber"] dd');
        await dialog.getByText('Rujukan asli dalam paket',{exact:true}).click();
        await values.first().waitFor();
        assert.deepEqual(await values.allTextContents(),[expected]);
        if(key==='BADAN/B.1.4')await dialog.getByText('Menurut SPT/WP · Tidak tersedia',{exact:true}).waitFor();
        await page.keyboard.press('Escape');
      }
      await page.getByLabel('Tahun pajak',{exact:true}).selectOption(year);
      await page.getByLabel('Pilih indeks KKP').selectOption(group.key);
    }
    if(op){
      const professional=name.includes('PEKERJAAN-BEBAS');
      await page.getByLabel('Tahun pajak',{exact:true}).selectOption(professional?'2025':'2023');
      const cases=professional?[['B-8',1020000000,24],['B-17',81300000,25]]:[['B-17',7000000,1]];
      for(const [ref,expected,n] of cases){
        await page.getByLabel('Pilih indeks KKP').selectOption('OP/'+ref);
        await table.getByRole('cell',{name:expected.toLocaleString('id-ID'),exact:true}).waitFor();
        await table.getByText('Belum diuji',{exact:true}).waitFor();
        const details=page.getByRole('table',{name:'Rincian bukti potong untuk '+ref});
        assert.equal(await details.locator('tbody tr').count(),n);
        await table.getByRole('button',{name:'Buka'}).click();
        const dialog=page.getByRole('dialog'),value=dialog.getByLabel('Nilai setelah pengujian');
        assert.equal(await value.inputValue(),'');
        await dialog.getByRole('button',{name:'Salin nilai awal ke isian pengujian'}).click();
        assert.equal(await value.inputValue(),String(expected));
        await dialog.getByRole('button',{name:'Tutup',exact:true}).click();
        const sheet=await readZip(await download('Excel KKP ini'));
        const xml=decodeText(sheet.get('xl/worksheets/sheet1.xml').data);
        assert.match(xml,new RegExp('<c r="L7"[^>]*><v>'+expected+'</v>'));
        assert.match(xml,/Rincian bukti potong/);
        const book=await readZip(await download('Excel semua KKP'));
        for(const i of [3,4])assert.doesNotMatch(decodeText(book.get('xl/worksheets/sheet'+i+'.xml').data),/<row r="2">/);
      }
      checks.add('tanpa-spt');
    }
    if(op||checks.has('runtime-review'))continue;
    checks.add('runtime-review');
    const line=group.lines[0], tested=line.amount+123;assert.ok(Number.isFinite(line.amount));
    await page.getByRole('button',{name:'Tambah permintaan dokumen'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Jenis dokumen').fill('Perincian uji');
    await dialog.getByLabel('Status dokumen').selectOption('Diterima');
    await dialog.getByLabel('Tanggal permintaan').fill('2025-11-01');
    await dialog.getByLabel('Tenggat menurut surat').fill('2025-12-01');
    await dialog.getByLabel('Nomor atau lokasi bukti').fill('EVID-FIKTIF-025');
    await dialog.getByRole('button',{name:'Simpan dokumen'}).click();
    await page.getByRole('table',{name:'Dokumen indeks terpilih'}).getByText('DOK.1').waitFor();
    await table.getByRole('button',{name:'Buka'}).first().click();
    await dialog.getByLabel('Nilai setelah pengujian').fill(String(tested));
    await dialog.getByLabel('Penjelasan hasil uji').fill('Selisih pengujian fiktif.');
    const entry=pkg.entries.find(e=>e.path===line.source.split(' · ')[0]);
    assert.ok(entry,'Expected an exact package entry for this workpaper amount');
    await dialog.getByText('Rujukan asli dalam paket',{exact:true}).click();
    const cited=dialog.locator('dl[aria-label="Nilai pada isian sumber"] dd');
    await cited.first().waitFor();
    assert.equal(await cited.count(),1,'Show the cited value before opening the source table');
    assert.equal(await cited.textContent(),line.amount.toLocaleString('id-ID',{maximumFractionDigits:20}));
    assert.equal(await dialog.locator('dl[aria-label="Nilai pada isian sumber"] dt[title]').count(),0,'Do not expose internal field names as tooltips');
    const original=dialog.getByText(sourceLabel(entry.path),{exact:true});
    assert.equal(await original.count(),1,'The exact source file must be available inside the review dialog');
    await original.click();
    const response=original.locator('..');
    await response.getByRole('columnheader',{name:'Halaman pengambilan'}).first().waitFor();
    assert.equal(await response.locator('pre').count(),0);
    assert.ok(!(await dialog.innerText()).includes(entry.path),'Keep the package path out of the reader');
    assert.equal(await dialog.getByLabel('Nilai setelah pengujian').inputValue(),String(tested));
    assert.equal(await dialog.getByLabel('Penjelasan hasil uji').inputValue(),'Selisih pengujian fiktif.');
    await dialog.getByText('Rujukan asli dalam paket',{exact:true}).click();
    await dialog.getByLabel('Gunakan rujukan dokumen terkait').selectOption('1');
    await dialog.getByLabel('Nama penguji').fill('Petugas Fiktif');
    await dialog.getByLabel('Klasifikasi hasil yang berbeda').selectOption('verified');
    await dialog.getByRole('button',{name:'Simpan hasil uji'}).click();
    await table.getByText(/DOK.1 · Perincian uji · EVID-FIKTIF-025/).waitFor();
    await page.getByLabel('Ditelaah oleh').fill('Penelaah Fiktif');
    await page.getByLabel('Catatan penelaah').fill('Periksa rujukan pembanding.');
    await page.getByLabel('Keputusan penelaah').selectOption('Revisi');
    await page.getByRole('button',{name:'Buat revisi P1'}).click();
    await page.getByRole('button',{name:'Buat revisi P2'}).waitFor();
    const single=await readZip(await download('Excel KKP ini'));
    assert.match(decodeText(single.get('xl/worksheets/sheet1.xml').data),/EVID-FIKTIF-025/);
    const all=await readZip(await download('Excel semua KKP'));
    assert.match(decodeText(all.get('xl/workbook.xml').data),/<sheets><sheet name="Daftar Isi"/);
    assert.match(decodeText(all.get('xl/worksheets/sheet8.xml').data),/Periksa rujukan pembanding/);
    assert.match(decodeText(all.get('xl/worksheets/sheet9.xml').data),/Isian disunting/);
    assert.match(decodeText(all.get('xl/worksheets/sheet3.xml').data),/EVID-FIKTIF-025/);
    assert.match(decodeText(all.get('xl/worksheets/sheet4.xml').data),/EVID-FIKTIF-025/);
    assert.match(decodeText(all.get('xl/worksheets/sheet5.xml').data),/2025-12-01/);
    const save=await download('Unduh berkas kerja'),parsed=JSON.parse(save);
    const saved=parsed.rows.find(r=>r.kkpLine===line.id);assert.equal(saved.menurutPetugas,tested);
    assert.equal(parsed.indexNotes[group.key].revision,1);assert.equal(parsed.indexDocuments[0].number,1);
    assert.equal(parsed.indexNotes[group.key].decision,'Revisi');assert.ok(parsed.auditLog.length>=3);
    await page.locator('input[type=file][accept=".json"]').setInputFiles({name:'Uji-indeks.json',mimeType:'application/json',buffer:save});
    await page.getByRole('button',{name:'Ganti isi sesi ini'}).click();
    await table.getByText(/DOK.1 · Perincian uji · EVID-FIKTIF-025/).waitFor();
    const refund=index.groups.find(g=>g.key==='BADAN/B').lines.find(l=>Object.hasOwn(l,'refundCode'));
    const legacy={...saved,kkpLine:refund.id,kkpPeriod:refund.period,topik:'B · PPh lebih bayar · '+refund.period,
      sumber:refund.source+' · ARSIP-KODE-002',document:'ARSIP-KODE-002',kkpNote:'Pengujian lama pada isian kode.',
      menurutWp:refund.legacyCodeAmount,menurutPetugas:2,principal:100,evidence:'verified'};
    await page.locator('input[type=file][accept=".json"]').setInputFiles({name:'Berkas-lama.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({...parsed,rows:[...parsed.rows,legacy]}))});
    await page.getByRole('button',{name:'Ganti isi sesi ini'}).click();
    await page.getByLabel('Pilih indeks KKP').selectOption('BADAN/B');
    const refundRow=table.getByRole('row').filter({hasText:'Kode pilihan pengembalian'}).filter({hasText:'ARSIP-KODE-002'});
    await refundRow.getByRole('button',{name:'Buka'}).click();
    await dialog.getByRole('table',{name:'Riwayat pengujian kode pilihan'}).waitFor();
    assert.equal(await dialog.locator('input[type=number]').count(),0);
    await dialog.getByLabel('Catatan penelaahan kode').fill('Arsip telah dicek pada induk.');
    await dialog.getByRole('button',{name:'Simpan telaah kode'}).click();
    const revised=JSON.parse(await download('Unduh berkas kerja')).rows.find(r=>r.kkpLine===refund.id);
    assert.equal(revised.status,'Selesai');assert.equal(revised.principal,null);assert.equal(revised.evidence,'none');
    assert.equal(revised.legacyOptionReview.principal,100);assert.equal(revised.legacyOptionReview.document,'ARSIP-KODE-002');
    await page.getByRole('button',{name:'KKA',exact:true}).click();
    await page.getByRole('heading',{name:'Kertas Kerja Analisis',exact:true}).waitFor();
    await page.getByRole('searchbox',{name:'Cari di tabel Daftar temuan'}).fill('EVID-FIKTIF-025');
    await page.getByRole('table',{name:'Daftar temuan'}).getByRole('button',{name:'Buka',exact:true}).click();
    await dialog.getByText(/^Induk SPT · PPh Badan .*Bukti pengujian DOK\.1 · Perincian uji · EVID-FIKTIF-025$/).waitFor();
    assert.ok(!(await dialog.innerText()).includes(saved.sumber));
    await dialog.getByRole('button',{name:'Tutup',exact:true}).click();
    await page.locator('#role').selectOption('AR');await page.getByRole('button',{name:'Berita acara',exact:true}).click();
    await page.getByRole('button',{name:'SP2DK baru'}).click();
    const withDraft=JSON.parse(await download('Unduh berkas kerja'));
    assert.ok(withDraft.drafts.some(d=>d.findings.some(f=>f.source===saved.sumber&&f.amount==='')));
    await page.locator('#role').selectOption('Pemeriksa');
  }
  assert.ok(checks.has('runtime-review'));assert.ok(checks.has('UNIFIKASI/G'));assert.ok(checks.has('UNIFIKASI/K'));
  assert.ok(checks.has('tanpa-spt'));
  const owner='0000000000000045';
  const form={IncomeTaxes:[{data:{Type:'Tax Article',Name:'Article 22',TotalWithholding:17,TotalIncomeTaxPaid:501}}]};
  const slips=[{TaxArticle:'Pasal 22',TaxBase:910,WithholdingSlipsNumber:'FIKTIF-A'},
    {TaxArticle:'Pasal 22',TaxBase:220,WithholdingSlipsNumber:'FIKTIF-B',IsCancelled:true,WithholdingSlipsStatus:'CANCELLED'}];
  const entries=[['induk',{FormData:JSON.stringify(form)}],['d1-bpu',{Data:slips,TotalRecords:slips.length}]].map(([part,Payload])=>({
    path:'spt/UNIFIKASI/2025-01/p00_uji22/'+part+'.json',cap:{sumber:'sptisi',lengkap:true,
      konteks:{npwp:owner,bagian:part,spt:{recordId:'uji22',jenis:'ICT_WTR',masa:'01012025',pemb:0,tahun:2025}},
      ...(part==='d1-bpu'?{total:slips.length,baris:slips.length}:{})},pages:[{IsSuccessful:true,Payload}]
  }));
  const articleBytes=Buffer.from(await (await createPackage({meta:{wp:{npwp:owner,nama:'Contoh Pasal 22'}},entries})).arrayBuffer());
  const {report}=await readPackage(articleBytes);
  await page.getByRole('navigation').getByRole('button',{name:'Muat paket',exact:true}).click();
  await page.locator('#filePkg').setInputFiles({name:'contoh-pasal-22.zip',mimeType:'application/zip',buffer:articleBytes});
  await page.waitForFunction(hash=>document.getElementById('taxpayer')?.value===hash,report.manifestHash);
  await page.getByRole('navigation').getByRole('button',{name:'Kertas Kerja',exact:true}).click();
  await page.getByRole('button',{name:'KKP',exact:true}).click();
  await page.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
  for(const [ref,value,sourceField] of [['E.2.1',910,'TaxBase'],['E.2.2',17,'TotalWithholding']]){
    await page.getByLabel('Pilih indeks KKP').selectOption('UNIFIKASI/'+ref);
    const table=page.getByRole('table',{name:'Pengujian per indeks'});
    await table.getByRole('cell',{name:String(value),exact:true}).waitFor();
    const sheet=await readZip(await download('Excel KKP ini'));
    const xml=decodeText(sheet.get('xl/worksheets/sheet1.xml').data);
    assert.ok(xml.includes('<v>'+value+'</v>')&&xml.includes(sourceField));
    if(ref==='E.2.1'){
      const detail=page.getByRole('table',{name:'Rincian dan angka pembanding'});
      for(const label of ['DPP bukti Pasal 22 yang tercantum, termasuk bukti dibatalkan','Jumlah DPP Pasal 22 termasuk bukti dibatalkan']){
        const row=detail.getByRole('row').filter({has:page.getByRole('cell',{name:label,exact:true})});
        await row.getByRole('cell',{name:'1.130',exact:true}).waitFor();
      }
      assert.ok(xml.includes('<v>1130</v>'));
    }
  }
  assert.deepEqual(errors,[]);
  const selected=page.getByRole('table',{name:'Pengujian per indeks'}),dialog=page.getByRole('dialog');
  await selected.getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByLabel('Dokumen atau rujukan bukti').fill('Uji Pasal 22');
  await dialog.getByLabel('Nama penguji').fill('Penguji fiktif');
  await dialog.getByRole('button',{name:'Konfirmasi sesuai SPT (sudah diuji)',exact:true}).click();
  await selected.getByText('Sesuai dengan SPT.',{exact:true}).waitFor();
  await selected.getByRole('button',{name:'Buka',exact:true}).click();
  await dialog.getByRole('button',{name:'Kembalikan ke belum diuji'}).click();
  await dialog.getByRole('button',{name:'Pertahankan hasil uji'}).click();
  assert.equal(await dialog.getByLabel('Nama penguji').inputValue(),'Penguji fiktif');
  await dialog.getByRole('button',{name:'Kembalikan ke belum diuji'}).click();
  await dialog.getByRole('button',{name:'Kembalikan baris'}).click();
  await selected.getByText('Belum diuji',{exact:true}).waitFor();
  const cleared=JSON.parse(await download('Unduh berkas kerja'));
  assert.equal(cleared.rows.length,0);assert.equal(cleared.clearedRows.length,1);
  assert.equal(cleared.auditLog.at(-1).action,'reset');
  const demo=await readPackage(await readFile(join(fixtures,'CONTOH-paket-DEMO-FIKTIF.zip')));
  const omitted=indexPackage(demo).forms.find(f=>f.type==='PPN'&&f.period==='2025-12'&&f.latest).parts.get('induk').path;
  const partial=Buffer.from(await (await createPackage({meta:demo.manifest,entries:demo.entries.filter(e=>e.path!==omitted)})).arrayBuffer());
  const partialHash=(await readPackage(partial)).report.manifestHash;
  const menu=page.getByRole('navigation',{name:'Bagian aplikasi'});
  await menu.getByRole('button',{name:'Muat paket',exact:true}).click();
  await page.locator('#filePkg').setInputFiles({name:'cakupan-sebagian.zip',mimeType:'application/zip',buffer:partial});
  await page.waitForFunction(hash=>document.getElementById('taxpayer')?.value===hash,partialHash);
  await menu.getByRole('button',{name:'Kertas Kerja',exact:true}).click();
  await page.getByRole('button',{name:'KKP',exact:true}).click();
  await page.locator('#crumb').filter({hasText:/^Kertas Kerja › KKP$/}).waitFor();
  await page.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
  await page.getByText('1 masa dari 1 jenis SPT masih memerlukan pemeriksaan induk versi terakhir.',{exact:true}).waitFor();
  const coverage=page.getByRole('table',{name:'Induk SPT terakhir yang belum terkonfirmasi',exact:true});
  assert.equal(await coverage.isVisible(),false);
  await page.getByText('Lihat masa dan sumber daftar',{exact:true}).click();
  const missingCells=await coverage.getByRole('row').last().getByRole('cell').allTextContents();
  assert.deepEqual(missingCells,['PPN','12','11','2025-12','Daftar SPT dilaporkan']);
  assert.deepEqual(errors,[]);
  const families=[...checks].filter(k=>k.includes('/')).length;
  console.log('PASS: four reference packages, '+families+' index families, B-8 and B-17 without an annual return, documented correction, revision, Excel, workfile, KKA, SP2DK and a separate Pasal 22 package with a cancelled slip.');
}finally{
  if(browser)await browser.close();
  await rm(profile,{recursive:true,force:true});
}
