import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join,resolve} from 'node:path';
import {readPackage,sha256} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {sourceLabel} from '../extension/analisis/display-fields.js';

const workspace=resolve('.local/qa-2026-12-10-bt02');
assert.ok(process.env.BT02_PACKAGE,'Isi BT02_PACKAGE dengan ZIP tarikan yang akan diuji.');
const zipPath=resolve(process.env.BT02_PACKAGE);
const studioPath=resolve(process.env.BT02_STUDIO_RESULT||join(workspace,'studio/hasil-studio-bt02-tarikan-baru.json'));
const output=resolve(process.env.BT02_OUTPUT||join(workspace,'v2'));
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const code='BT-02',year='2025';
const title='BT-02 · Rekonsiliasi setoran bukti potong';
const sourceBytes=await readFile(zipPath);
const packageHash=await sha256(sourceBytes);
const pkg=await readPackage(sourceBytes);
assert.equal(pkg.report.valid,true,'Paket uji harus lolos pemeriksaan integritas.');
const studio=JSON.parse(await readFile(studioPath,'utf8')).find(report=>report.file===basename(zipPath));
assert.equal(studio?.version,'1.78.0','Hasil Studio untuk paket yang sama belum tersedia.');
assert.equal(studio.zipSHA256,packageHash,'Hasil Studio harus berasal dari ZIP yang identik.');
assert.equal(studio.role,'AR');
assert.equal(String(studio.year),year);
const periodFor=group=>year+'-'+String(group.month).padStart(2,'0');
const selectGroup=studio.groups.find(g=>g.flagged&&g.activeRows&&g.paymentRows)
  ||studio.groups.find(g=>Number(g.month)===12&&g.kap==='411124'&&g.activeRows&&g.paymentRows)
  ||studio.groups.find(g=>g.activeRows&&g.paymentRows);
assert.ok(selectGroup,'Skenario peramban memerlukan satu kelompok dengan bukti dan setoran.');
const period=periodFor(selectGroup),kap=selectGroup.kap;

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const profile=await mkdtemp(join(tmpdir(),'scv2-bt02-browser-'));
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
const cell=(parent,name)=>parent.getByRole('cell',{name,exact:true});
const listRow=page=>screen(page).getByRole('table',{name:'Daftar uji KKP',exact:true}).getByRole('row').filter({has:cell(page,code)});

async function load(page,base){
  await page.goto(base);
  await page.locator('#role').selectOption('AR');
  await page.locator('#filePkg').setInputFiles(zipPath);
  await page.locator('#taxpayer option').filter({hasText:/Bintang Keramik/i}).waitFor({state:'attached'});
  await page.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
}

async function download(page,name,suffix){
  const [file]=await Promise.all([page.waitForEvent('download'),button(screen(page),name).click()]);
  assert.ok(file.suggestedFilename().endsWith(suffix));
  return readFile(await file.path());
}

async function workbook(page,bytes){
  const files=await readZip(bytes);
  assert.ok([...files.values()].every(file=>file.crcOk),'Bagian Excel gagal pemeriksaan CRC.');
  const main=decodeText(files.get('xl/workbook.xml').data);
  const sheets=[...main.matchAll(/<sheet name="([^"]+)" sheetId="(\d+)"/g)]
    .map(([,name,id])=>[name,decodeText(files.get('xl/worksheets/sheet'+id+'.xml').data)]);
  return page.evaluate(items=>Object.fromEntries(items.map(([name,xml])=>{
    const document=new DOMParser().parseFromString(xml,'application/xml');
    if(document.querySelector('parsererror'))throw Error('Berkas Excel berisi XML yang cacat.');
    const rows=[...document.querySelectorAll('row')].map(row=>{
      const values=[];
      for(const cell of row.querySelectorAll('c')){
        const column=cell.getAttribute('r').match(/^[A-Z]+/)[0];
        const index=[...column].reduce((value,letter)=>value*26+letter.charCodeAt(0)-64,0)-1;
        values[index]=cell.querySelector('is t')?.textContent??cell.querySelector('v')?.textContent??'';
      }
      return values;
    });
    return [name,rows];
  })),sheets);
}

function records(sheet){
  assert.ok(sheet?.length>1);
  const header=sheet.findIndex(row=>row.includes('Masa')&&row.includes('KAP'));
  assert.ok(header>=0,'Kolom Masa dan KAP tidak ditemukan pada lembar Excel.');
  return sheet.slice(header+1).map(row=>Object.fromEntries(sheet[header].map((key,i)=>[key,row[i]??''])));
}

function checkValue(row,group){
  assert.equal(row.Masa,periodFor(group));
  assert.equal(row.KAP,group.kap);
  for(const [label,value] of [['Bukti aktif',group.activeRows],['PPh bukti terbitan',group.taxWithheld],
    ['Setoran buku besar',group.paid],['Selisih',group.delta]]){
    assert.equal(row[label],String(value),row.Masa+' '+row.KAP+' · '+label);
  }
}

try{
  browser=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,offline:true,acceptDownloads:true,
    executablePath:process.env.CHROMIUM_PATH,viewport:{width:1366,height:768},
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker');
  const extensionVersion=await worker.evaluate(()=>chrome.runtime.getManifest().version);
  const base=new URL('analisis/index.html',worker.url()).href;
  const page=monitor(await browser.newPage());
  await load(page,base);
  await nav(page,'Kertas Kerja').click();
  await button(screen(page),'KKP').click();
  await button(screen(page),title).click();
  await screen(page).getByRole('heading',{name:title,exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#/kerja/bt02');
  await screen(page).getByRole('combobox',{name:'Tahun pajak',exact:true}).selectOption(year);
  const summary=screen(page).getByRole('table',{name:'Ringkasan BT-02',exact:true});
  const summaryRow=summary.getByRole('row').filter({has:cell(page,period)}).filter({has:cell(page,kap)});
  const monthFilter=screen(page).getByRole('combobox',{name:'Masa pajak',exact:true});
  const kapFilter=screen(page).getByRole('combobox',{name:'Kode akun pajak (KAP)',exact:true});
  await monthFilter.selectOption(period);
  await kapFilter.selectOption(kap);
  await summaryRow.waitFor();
  assert.equal(await summary.locator('tbody tr').count(),1);
  const filteredSheets=await workbook(page,await download(page,'Excel rekonsiliasi BT-02','.xlsx'));
  const filtered=records(filteredSheets['Ringkasan BT-02']);
  assert.equal(filtered.length,1,'Ekspor harus mengikuti filter masa dan KAP.');
  checkValue(filtered[0],selectGroup);
  const origins=['Bukti terbitan','Buku besar','SPT PPh 21/26'];
  const paths=origins.flatMap(key=>String(filtered[0][key]??'').split('\n').filter(Boolean));
  assert.ok(paths.some(path=>path.startsWith('bukti-potong-terbit/')));
  assert.ok(paths.some(path=>path.startsWith('bukubesar/')));
  assert.ok(paths.every(path=>pkg.entries.some(entry=>entry.path===path)),'Rujukan harus menuju lampiran di ZIP uji.');

  await button(summaryRow,'Buka').click();
  const modal=page.getByRole('dialog');
  await modal.getByRole('heading',{name:'Rincian BT-02',exact:true}).waitFor();
  await modal.getByRole('table',{name:'Rincian bukti BT-02',exact:true}).waitFor();
  const selectedDetails=records(filteredSheets['Rincian BT-02']);
  for(const source of ['Bukti terbitan','Buku besar']){
    const sourcePaths=String(filtered[0][source]).split('\n').filter(Boolean);
    const traced=selectedDetails.find(row=>row.Sumber===source&&Number(row['Nilai dalam uji'])>0);
    assert.ok(traced?.['Berkas sumber']&&Number(traced.Halaman)>0&&Number(traced.Baris)>0,'Rincian harus menunjuk halaman dan baris sumber.');
    const label='Buka sumber '+source.toLowerCase()+(sourcePaths.length>1?' · '+sourceLabel(traced['Berkas sumber']):'');
    const link=modal.getByText(label,{exact:true});
    await link.click();
    await link.locator('..').getByRole('table').waitFor();
  }
  await page.keyboard.press('Escape');

  await monthFilter.selectOption('');
  await kapFilter.selectOption('');
  const reportExcel=await download(page,'Excel rekonsiliasi BT-02','.xlsx');
  const reportSheets=await workbook(page,reportExcel);
  const all=records(reportSheets['Ringkasan BT-02']);
  for(const group of studio.groups){
    const matches=all.filter(row=>row.Masa===periodFor(group)&&row.KAP===group.kap);
    assert.equal(matches.length,1,periodFor(group)+' '+group.kap);
    checkValue(matches[0],group);
  }
  const details=records(reportSheets['Rincian BT-02']);
  assert.ok(selectedDetails.length>=selectGroup.activeRows+selectGroup.paymentRows,'Rincian harus memuat bukti dan pembayaran yang dibandingkan.');
  assert.ok(selectedDetails.some(row=>Object.values(row).some(value=>String(value).startsWith('bukti-potong-terbit/'))));
  assert.ok(selectedDetails.some(row=>Object.values(row).some(value=>String(value).startsWith('bukubesar/'))));
  if(selectGroup.nextCalendarYear){
    assert.equal(selectedDetails.filter(row=>row.Sumber==='Buku besar'&&row['Tanggal pembukuan'].startsWith('2026-')&&
      Number(row['Nilai dalam uji'])>0).length,selectGroup.nextCalendarYear);
  }

  await monthFilter.selectOption(period);
  await kapFilter.selectOption(kap);
  await button(summaryRow,'Buka').click();
  await button(modal,'Tambahkan BT-02 ke Daftar uji KKP').click();
  await screen(page).getByRole('heading',{name:'Daftar uji · '+year,exact:true}).waitFor();
  await cell(listRow(page),'Belum diuji').waitFor();
  await button(listRow(page),'Buka').click();
  const savedProof=await modal.getByLabel('Rujukan bukti').inputValue();
  assert.ok(paths.every(path=>savedProof.split('\n').includes(path)));
  const review='Uji luring BT-02 pada '+period+' · KAP '+kap+'.';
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
    name:'Berkas-kerja-uji-luring-BT-02.json',mimeType:'application/json',buffer:work
  });
  await cell(listRow(reopened),status).waitFor();
  await cell(listRow(reopened),review).waitFor();
  const listExcel=await download(reopened,'Excel bagian ini','.xlsx');
  const listSheets=await workbook(reopened,listExcel);
  const excelEntry=listSheets['Daftar uji KKP']?.find(row=>row.includes(code));
  assert.ok(excelEntry?.includes(status)&&excelEntry.includes(review)&&excelEntry.includes(savedProof),
    'Excel Daftar uji harus mempertahankan status, catatan, dan rujukan.');
  await button(listRow(reopened),'Buka').click();
  await button(reopened.getByRole('dialog'),'Buka rekonsiliasi BT-02').click();
  await screen(reopened).getByRole('heading',{name:title,exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);

  await mkdir(output,{recursive:true,mode:0o700});
  const artifacts=[
    ['Berkas-kerja-uji-luring-BT-02.json',work],
    ['Rekonsiliasi-BT-02-2025.xlsx',reportExcel],
    ['Daftar-uji-KKP-BT-02-2025.xlsx',listExcel],
    ['bukti-alur-bt02.json',JSON.stringify({
      versiExtension:extensionVersion,peran:'AR',tahun:year,masa:period,kap,hashPaket:packageHash,hashManifest:pkg.report.manifestHash,
      kelompokDibandingkanDenganStudio:studio.groups.length,kelompokDalamExcel:all.length,
      filterEksporDiperiksa:true,isiRincianExcel:details.length,statusDaftarUji:status,rujukanTerbawa:paths.length,
      berkasKerjaDibukaUlang:true,permintaanJaringan:0
    },null,2)+'\n']
  ];
  await Promise.all(artifacts.map(([name,bytes])=>writeFile(join(output,name),bytes,{mode:0o600})));
  console.log('BT-02 lulus. Rekonsiliasi dengan Studio, rujukan, Daftar uji KKP, buka ulang, dan kedua ekspor Excel terverifikasi.');
}finally{
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
