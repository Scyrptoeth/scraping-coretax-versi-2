import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join,resolve} from 'node:path';
import {readPackage,sha256} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {indexPackage,rowsOf} from '../extension/analisis/model.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const workspace=resolve('.local/qa-2026-12-10-bt01');
const zipPath=resolve(process.env.BT01_PACKAGE||join(workspace,'studio/Bintang-BT01-2025-versi2.zip'));
const studioPath=resolve(process.env.BT01_STUDIO_RESULT||join(workspace,'studio/hasil-studio-bt01.json'));
const output=resolve(process.env.BT01_OUTPUT||join(workspace,'v2'));
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const period='2025-01',kind='BP21',code='BT-01',year='2025';
const title='BT-01 · Rekonsiliasi bukti potong terbitan';
const sourceBytes=await readFile(zipPath);
const pkg=indexPackage(await readPackage(sourceBytes));
assert.equal(pkg.report.valid,true,'Paket aktual harus lolos pemeriksaan integritas.');
const studio=JSON.parse(await readFile(studioPath,'utf8')).find(report=>report.file===basename(zipPath));
assert.equal(studio?.version,'1.78.0','Hasil Studio untuk paket yang sama belum tersedia.');
assert.equal(studio.role,'AR');
assert.equal(String(studio.year),year);
const issuedPath='bukti-potong-terbit/'+period+'/'+kind+'.json';
const issuedEntry=pkg.entries.find(entry=>entry.path===issuedPath);
assert.ok(issuedEntry,'Berkas bukti potong aktual belum tersedia.');
const version=pkg.forms.find(form=>form.type==='PPH2126'&&form.period===period&&form.latest);
assert.equal(version?.version,1,'WP uji perlu memiliki pembetulan Januari 2025.');
const annexPath=version.parts.get('l3-bp21')?.path;
assert.ok(annexPath,'Lampiran pembetulan yang sesuai belum tersedia.');
const slipNumber=String(rowsOf(issuedEntry)[0]?.WithholdingSlipsNumber??'');
assert.ok(slipNumber,'Nomor bukti potong aktual belum tersedia.');

const profile=await mkdtemp(join(tmpdir(),'scv2-bt01-browser-'));
let browser;
const errors=[],external=[];
function monitor(page){
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(new URL(request.url()).origin);});
  return page;
}
const screen=page=>page.locator('#screen');
const nav=(page,name)=>page.getByRole('navigation',{name:'Bagian aplikasi'}).getByRole('button',{name,exact:true});
const button=(parent,name)=>parent.getByRole('button',{name,exact:true});
const list=page=>screen(page).getByRole('table',{name:'Daftar uji KKP',exact:true});
const cell=(parent,name)=>parent.getByRole('cell',{name,exact:true});
const listRow=page=>list(page).getByRole('row').filter({has:cell(page,code)});
const testRow=(table,page,period,kind)=>table.getByRole('row').filter({has:cell(page,period)}).filter({has:cell(page,kind)});

async function load(page,base){
  await page.goto(base);
  await page.locator('#role').selectOption('AR');
  await page.locator('#filePkg').setInputFiles(zipPath);
  await page.locator('#taxpayer option').filter({hasText:/Bintang Keramik/i}).waitFor({state:'attached'});
  await page.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
}

async function download(page,name,expectedSuffix){
  const [file]=await Promise.all([page.waitForEvent('download'),button(screen(page),name).click()]);
  assert.ok(file.suggestedFilename().endsWith(expectedSuffix));
  return readFile(await file.path());
}

async function workbook(page,bytes){
  const files=await readZip(bytes);
  assert.ok([...files.values()].every(file=>file.crcOk),'Bagian Excel gagal pemeriksaan CRC.');
  const main=decodeText(files.get('xl/workbook.xml').data);
  const metadata=[...main.matchAll(/<sheet name="([^"]+)" sheetId="(\d+)"/g)];
  const sheets=metadata.map(([,name,id])=>[name,decodeText(files.get('xl/worksheets/sheet'+id+'.xml').data)]);
  return page.evaluate(items=>Object.fromEntries(items.map(([name,xml])=>{
    const document=new DOMParser().parseFromString(xml,'application/xml');
    if(document.querySelector('parsererror'))throw Error('Berkas Excel berisi XML yang cacat.');
    const rows=[...document.querySelectorAll('row')].map(row=>{
      const values=[];
      for(const cell of row.querySelectorAll('c')){
        const col=cell.getAttribute('r').match(/^[A-Z]+/)[0];
        const index=[...col].reduce((n,letter)=>n*26+letter.charCodeAt(0)-64,0)-1;
        values[index]=cell.querySelector('is t')?.textContent??cell.querySelector('v')?.textContent??'';
      }
      return values;
    });
    return [name,rows];
  })),sheets);
}

function summaryRecords(sheet){
  assert.ok(sheet?.length>1);
  const headerIndex=sheet.findIndex(row=>row.includes('Masa')&&row.includes('Jenis bukti'));
  assert.ok(headerIndex>=0,'Judul kolom ringkasan BT-01 tidak tersedia.');
  const headings=sheet[headerIndex];
  return sheet.slice(headerIndex+1)
    .map(row=>Object.fromEntries(headings.map((key,index)=>[key,row[index]??''])))
    .filter(record=>/^\d{4}-\d{2}$/.test(record.Masa)&&record['Jenis bukti']);
}

function compareSummary(sheet){
  const records=summaryRecords(sheet);
  assert.equal(records.length,studio.groups.length,'Jumlah kelompok di Excel berbeda dari Studio.');
  let confirmedZeros=0;
  for(const group of studio.groups){
    const month=year+'-'+String(group.month).padStart(2,'0');
    const hits=records.filter(row=>row.Masa===month&&row['Jenis bukti']===group.kind);
    const scope=month+' '+group.kind;
    assert.equal(hits.length,1,scope);
    const row=hits[0];
    for(const [header,expected] of [
      ['Pembetulan SPT',group.annex?.version],
      ['Cocok',group.matched],
      ['Hanya di bukti terbitan',group.inIssuedOnly],
      ['Hanya di lampiran SPT',group.inAnnexOnly]
    ])assert.equal(row[header],expected===null||expected===undefined?'':String(expected),scope+' · '+header);
    if(group.issuedAvailability==='ada'&&group.issuedRows===0&&group.annex?.complete&&group.annex.rows===0){
      assert.equal(row.Hasil,'Nol terkonfirmasi',scope);
      confirmedZeros++;
    }
  }
  return {groups:records.length,confirmedZeros};
}

try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,acceptDownloads:true,
    executablePath:process.env.CHROMIUM_PATH,viewport:{width:1366,height:768},
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker');
  const base=new URL('analisis/index.html',worker.url()).href;
  const page=monitor(await browser.newPage());
  await load(page,base);
  await nav(page,'Kertas Kerja').click();
  await button(screen(page),'KKP').click();
  await button(screen(page),title).click();
  await screen(page).getByRole('heading',{name:title,exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#/kerja/bt01');
  await screen(page).getByRole('combobox',{name:'Tahun pajak',exact:true}).selectOption(year);
  const summary=screen(page).getByRole('table',{name:'Ringkasan BT-01',exact:true});
  const monthFilter=screen(page).getByRole('combobox',{name:'Masa pajak',exact:true});
  const kindFilter=screen(page).getByRole('combobox',{name:'Jenis bukti potong',exact:true});
  await monthFilter.selectOption(period);
  await kindFilter.selectOption('BPNR');
  const emptyGroup=testRow(summary,page,period,'BPNR');
  await cell(emptyGroup,'Nol terkonfirmasi').first().waitFor();
  assert.equal(await summary.locator('tbody tr').count(),1);
  const filteredExcel=await download(page,'Excel rekonsiliasi BT-01','.xlsx');
  const filteredSheets=await workbook(page,filteredExcel);
  const only=summaryRecords(filteredSheets['Ringkasan BT-01']);
  assert.equal(only.length,1,'Ekspor harus mengikuti filter masa dan jenis bukti.');
  assert.equal(only[0].Masa,period);
  assert.equal(only[0]['Jenis bukti'],'BPNR');
  assert.equal(only[0].Hasil,'Nol terkonfirmasi');
  assert.equal(only[0].Cocok,'0');
  await monthFilter.selectOption('');
  await kindFilter.selectOption('');

  const firstGroup=testRow(summary,page,period,kind);
  await firstGroup.waitFor();
  assert.ok(await cell(firstGroup,'Cocok').count()>0,'Bukti BP21 yang ada pada lampiran terakhir harus tampil cocok.');
  await button(firstGroup,'Buka').click();
  const modal=page.getByRole('dialog');
  await modal.getByRole('heading',{name:'Rincian BT-01',exact:true}).waitFor();
  const detail=modal.getByRole('table',{name:'Rincian bukti BT-01',exact:true});
  await cell(detail,'Cocok').waitFor();
  for(const label of ['Buka sumber bukti terbitan','Buka sumber lampiran SPT']){
    const disclosure=modal.locator('summary').filter({hasText:label});
    await disclosure.click();
    const sourceTable=disclosure.locator('..').getByRole('table');
    await sourceTable.waitFor();
    const captured=await sourceTable.locator('tbody td').allTextContents();
    assert.ok(captured.includes(slipNumber),label+' harus membuka baris dengan nomor bukti sumber yang sama.');
  }
  await page.keyboard.press('Escape');

  const reportExcel=await download(page,'Excel rekonsiliasi BT-01','.xlsx');
  const reportSheets=await workbook(page,reportExcel);
  const verified=compareSummary(reportSheets['Ringkasan BT-01']);
  assert.ok(reportSheets['Rincian BT-01']?.length>1);
  const selectedRows=Object.values(reportSheets).flat().filter(row=>row.includes(period)&&row.includes(kind));
  assert.ok(selectedRows.some(row=>row.includes(issuedPath)&&row.includes(annexPath)),
    'Excel BT-01 harus memuat rujukan bukti terbit dan lampiran SPT untuk kelompok yang diperiksa.');

  await button(firstGroup,'Buka').click();
  await button(modal,'Tambahkan BT-01 ke Daftar uji KKP').click();
  await screen(page).getByRole('heading',{name:'Daftar uji · '+year,exact:true}).waitFor();
  await cell(listRow(page),'Belum diuji').waitFor();
  await button(listRow(page),'Buka').click();
  const proof=modal.getByLabel('Rujukan bukti');
  const savedProof=await proof.inputValue();
  assert.ok(savedProof.includes(issuedPath)&&savedProof.includes(annexPath),'Daftar uji tidak membawa kedua rujukan bukti.');
  const review='Uji luring BT-01 pada pembetulan Januari 2025. Telaah dokumen lanjutan diperlukan.';
  const status='Menunggu bukti';
  await modal.getByRole('combobox',{name:'Status uji',exact:true}).selectOption(status);
  await modal.getByLabel('Alasan atau catatan uji').fill(review);
  await button(modal,'Simpan hasil uji').click();
  await cell(listRow(page),status).waitFor();
  const work=await download(page,'Unduh berkas kerja','.json');
  const saved=JSON.parse(work.toString('utf8'));
  assert.equal(saved.tahun,year);
  assert.equal(saved.paket,pkg.report.manifestHash);
  assert.deepEqual(saved.programTests[code],{status,reason:review,proof:savedProof});
  await page.close();

  const reopened=monitor(await browser.newPage());
  await load(reopened,base);
  await reopened.goto(base+'#/kerja/daftar-uji');
  await screen(reopened).getByRole('heading',{name:'Daftar uji · '+year,exact:true}).waitFor();
  await screen(reopened).getByText('Belum ada prosedur yang dipilih untuk WP dan tahun ini.',{exact:true}).waitFor();
  await screen(reopened).locator('input[type=file][accept=".json"]').setInputFiles({
    name:'Berkas-kerja-uji-luring-BT-01.json',mimeType:'application/json',buffer:work
  });
  await cell(listRow(reopened),status).waitFor();
  await cell(listRow(reopened),review).waitFor();
  const inList=await listRow(reopened).getByRole('cell').allTextContents();
  assert.ok(inList.some(text=>text.includes(issuedPath)&&text.includes(annexPath)),
    'Kedua rujukan harus tampil setelah berkas kerja dibuka ulang.');
  const listExcel=await download(reopened,'Excel bagian ini','.xlsx');
  const listSheets=await workbook(reopened,listExcel);
  const excelEntry=listSheets['Daftar uji KKP']?.find(row=>row.includes(code));
  assert.ok(excelEntry?.includes(status)&&excelEntry.includes(review)&&excelEntry.includes(savedProof),
    'Excel Daftar uji tidak mempertahankan status, catatan, dan kedua rujukan.');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);

  await mkdir(output,{recursive:true,mode:0o700});
  const workName='Berkas-kerja-uji-luring-BT-01.json';
  const reportName='Rekonsiliasi-BT-01-2025.xlsx';
  const listName='Daftar-uji-KKP-BT-01-2025.xlsx';
  await Promise.all([
    writeFile(join(output,workName),work,{mode:0o600}),
    writeFile(join(output,reportName),reportExcel,{mode:0o600}),
    writeFile(join(output,listName),listExcel,{mode:0o600})
  ]);
  const evidence={peran:'AR',tahun:year,masa:period,jenis:kind,pembetulan:version.version,
    hashPaket:await sha256(sourceBytes),hashManifest:pkg.report.manifestHash,
    kelompokDibandingkanDenganStudio:verified.groups,nolTerkonfirmasi:verified.confirmedZeros,
    filterEksporDiperiksa:true,isiRincianExcel:reportSheets['Rincian BT-01'].length-1,
    statusDaftarUji:status,rujukanTerbawa:2,berkasKerjaDibukaUlang:true,permintaanJaringan:0};
  await writeFile(join(output,'bukti-alur-bt01.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
  console.log('BT-01 aktual lulus. Rekonsiliasi, pembetulan SPT, rujukan sumber, Daftar uji KKP, buka ulang, dan kedua ekspor Excel terverifikasi.');
}finally{
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
