import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPackage} from '../extension/archive/package.js';
import {decodeText,readZip} from '../extension/archive/zip.js';
import {specialProbisProfiles} from '../extension/probis-special-catalog.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const ext=process.env.EXTENSION_DIR||fileURLToPath(new URL('../extension/',import.meta.url)),dir=await mkdtemp(join(tmpdir(),'v2-probis-'));
const ctx=await chromium.launchPersistentContext(dir,{channel:'chromium',offline:true,executablePath:process.env.CHROMIUM_PATH||undefined,
  headless:true,viewport:{width:1440,height:900},args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
const wps=[{npwp:'0000000000000011',nama:'WP A Fiktif'},{npwp:'0000000000000012',nama:'WP B Fiktif'}];
async function archive(wp){
  const entries=['2024','2025'].map(y=>({path:'spt/PPN/'+y+'-02/p00_fiktif/induk.json',cap:{sumber:'sptisi',lengkap:true},
    pages:[{Payload:{FormData:JSON.stringify({VATUnderOrOverPaid:{VAT:1}})}}]}));
  const profile=wp===wps[0];
  const main={TradeClassificationCode:profile?'01111':'10110',ActivityDescription:'Kegiatan fiktif',
    IsMainEconomicCode:true,ValidFrom:profile?'2024-01-01':'2025-01-01'};
  const registry=profile?[]:[main];
  entries.push({path:'profil/klu.json',cap:{sumber:'klu',lengkap:true,total:registry.length},pages:[{Payload:{Data:registry}}]});
  if(profile)entries.push({path:'profil/informasi-umum.json',cap:{sumber:'info',lengkap:true},
    pages:[{Payload:{GeneralInformation:{UniqueIdentificationNumber:wp.npwp},MainEconomicCode:main}}]});
  const zip=await createPackage({meta:{wp},entries});
  return {name:wp.npwp+'.zip',mimeType:'application/zip',buffer:Buffer.from(await zip.arrayBuffer())};
}
try{
  const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker'),p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('analisis/index.html',w.url()).href);
  await p.locator('#role').selectOption('AR');
  const nav=n=>p.getByRole('navigation').getByRole('button',{name:n,exact:true}).click();
  const b=n=>p.getByRole('button',{name:n,exact:true});
  const selectWp=wp=>p.locator('#taxpayer').selectOption({label:wp.nama+' · '+wp.npwp});
  const files=await Promise.all(wps.map(archive));
  const load=async()=>{await nav('Muat paket');await p.locator('#filePkg').setInputFiles(files);await p.getByText('2 paket dibuka.').waitFor();};
  async function chooseKlu(code='01111'){
    await nav('Probis');await b('Pilih acuan dari katalog').click();
    await p.getByPlaceholder('Kode atau nama kegiatan').fill(code);
    await p.locator('#screen table tbody tr').first().getByRole('button').first().click();
    await b('Jadikan acuan WP pada sesi ini').click();
    await p.getByRole('heading',{name:'Dokumen untuk penelusuran'}).waitFor();
  }
  const doc='Rekap panen per komoditas';
  async function request(name=doc){
    await p.getByRole('combobox',{name:'Indeks KKP tujuan'}).selectOption({index:1});
    await p.getByRole('checkbox',{name}).check();await b('Tambahkan ke permintaan dokumen').click();
  }
  const list=p.getByRole('table',{name:'Dokumen indeks terpilih',exact:true});
  const download=async name=>{const [d]=await Promise.all([p.waitForEvent('download'),b(name).click()]);return readFile(await d.path());};
  await nav('Probis');assert.equal(await b('Tambahkan ke permintaan dokumen').count(),0);
  const picker=p.getByRole('combobox',{name:'Profil kegiatan',exact:true});
  const searchProfile=p.getByRole('searchbox',{name:'Cari profil',exact:true});
  assert.equal(await picker.inputValue(),'2025:01');
  for(const [group,size] of [['Profil khusus kegiatan usaha',147],['Profil tematik orang pribadi',20],['Golongan pokok KBLI 2025',87],['Rincian KBLI 2025',257],['KLU khusus orang pribadi',18]]){
    assert.equal(await picker.locator('optgroup[label="'+group+'"] option').count(),size);
  }
  await picker.selectOption('2025:02');
  await p.getByText('Rekonsiliasi hasil hutan',{exact:true}).waitFor();
  await picker.selectOption('2025:03');
  await p.getByText('Rekonsiliasi hasil perikanan',{exact:true}).waitFor();
  await searchProfile.fill('lepas digital');
  await searchProfile.press('Enter');
  assert.equal(await picker.inputValue(),'op:digital');
  await p.getByText('Rincian transaksi dan pencairan platform',{exact:true}).waitFor();
  await searchProfile.fill('kode-tidak-tersedia');
  assert.equal(await picker.isDisabled(),true);
  await searchProfile.fill('01262');
  await searchProfile.press('Enter');
  assert.equal(await picker.inputValue(),'2025:01262');
  await p.getByRole('heading',{name:/01262.+KELAPA SAWIT/}).waitFor();
  await p.getByRole('combobox',{name:'Edisi KBLI dalam daftar'}).selectOption('2020');
  await picker.selectOption('2020:01262');
  await searchProfile.clear();
  assert.equal(await picker.inputValue(),'2020:01262');
  await load();await selectWp(wps[0]);await nav('Probis');
  await p.getByText('Berkas registrasi mencatat nol baris',{exact:true}).waitFor();
  await p.getByText(/Profil WP pada paket .*Informasi umum/).waitFor();
  await p.getByText('Jumlah panen, stok, dan penjualan',{exact:true}).first().waitFor();
  await p.getByText('Sumber pemeriksaan · Daftar faktur keluaran bila tersedia').waitFor();
  const sections=p.getByRole('complementary',{name:'Bagian profil Probis'});
  assert.equal(await picker.inputValue(),'2025:01111');
  assert.equal(await picker.locator('optgroup[label="Sesuai acuan WP"] option[value="2025:01111"]').count(),1);
  assert.equal(await sections.getByRole('button').count(),11);
  await p.getByText('Data Coretax dan SPT · 2025',{exact:true}).click();
  await p.getByText('Jenis SPT terbaca · PPN',{exact:true}).waitFor();
  await sections.getByRole('button',{name:'Modus (4)',exact:true}).click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'probis-leads');
  await p.getByRole('combobox',{name:'Status sumber'}).selectOption('Rujukan resmi');
  await p.getByText('1 dari 4 butir',{exact:true}).waitFor();
  await p.getByRole('combobox',{name:'Jenis pajak untuk modus'}).selectOption('PPh');
  await p.getByText('Tidak ada modus yang cocok dengan saringan.',{exact:true}).waitFor();
  await picker.selectOption('2025:10');
  await p.getByText('Pratinjau katalog · acuan WP tetap 01111',{exact:true}).waitFor();
  await p.getByText('Kartu pemakaian bahan baku',{exact:true}).waitFor();
  assert.equal(await p.getByRole('heading',{name:'Rantai usaha',exact:true}).count(),0);
  assert.equal(await sections.getByRole('button').count(),11);
  assert.equal(await b('Tambahkan ke permintaan dokumen').count(),0);
  await b('Pilih KLU untuk profil ini').click();
  const code=await p.locator('#screen tbody tr td:first-child button').first().textContent();
  assert.equal(code.slice(0,2),'10');
  await b('Untuk WP ini').click();
  await picker.selectOption('2025:01');
  const law=p.getByRole('link',{name:'Ketentuan klasifikasi KLU · PER-12/PJ/2022'});
  assert.match(await law.getAttribute('href'),/^https:\/\/www\.pajak\.go\.id\/id\/peraturan\//);
  await chooseKlu();
  const calc=p.locator('.card').filter({has:p.getByRole('heading',{name:'Uji KLU utama',exact:true})}).last();
  for(const [i,code,amount] of [[0,'61101','600'],[1,'01111','400']]){
    await calc.getByLabel('Kode kelompok',{exact:true}).nth(i).fill(code);
    await calc.getByLabel('Peredaran bruto atau penghasilan (Rp)',{exact:true}).nth(i).fill(amount);
  }
  await calc.getByLabel('Rujukan bukti kegiatan').fill('Rincian kegiatan fiktif');
  await calc.getByRole('button',{name:'Hitung',exact:true}).click();
  await calc.getByText(/Kelompok hasil uji · 61101/).waitFor();
  await calc.getByText('Edisi perhitungan · KBLI 2025').waitFor();
  await p.setViewportSize({width:1024,height:850});
  const calcScroll=await calc.locator('details .scroll').evaluateAll(areas=>{
    for(const area of areas)area.scrollLeft=area.scrollWidth;
    return {moves:areas.some(area=>area.scrollLeft>0),pageFits:document.documentElement.scrollWidth===innerWidth};
  });
  assert.deepEqual(calcScroll,{moves:true,pageFits:true});
  await p.setViewportSize({width:1440,height:900});
  await request();
  await p.getByText('1 saran ditambahkan. DOK.1.',{exact:true}).waitFor();await b('Tambahkan ke permintaan dokumen').click();
  await p.getByText('Saran sudah tercatat sebagai DOK.1.',{exact:true}).waitFor();await b('Buka indeks tujuan di KKP').click();
  await list.getByRole('cell',{name:'Jumlah panen, stok, dan penjualan',exact:true}).waitFor();
  assert.equal(await list.locator('tbody tr').count(),1);
  assert.doesNotMatch(await list.innerText(),/PB-PANEN/);
  await list.getByRole('button',{name:'Buka',exact:true}).click();
  await p.getByRole('combobox',{name:'Status dokumen'}).selectOption('Diterima');await b('Simpan dokumen').click();
  await list.getByRole('cell',{name:'Diterima'}).waitFor();
  const workbook=await readZip(await download('Excel daftar dokumen'));
  const sheet=decodeText(workbook.get('xl/worksheets/sheet1.xml').data);
  for(const expected of [doc,'PB-PANEN','01111','Tahun pajak','Edisi klasifikasi','2025','Diterima'])assert.ok(sheet.includes(expected));
  assert.equal((sheet.match(/DOK\.1</g)||[]).length,1);
  const saved=await download('Unduh berkas kerja'),work=JSON.parse(saved);assert.equal(work.indexDocuments[0].probis.klu,'01111');
  assert.deepEqual(work.business.reference,{code:'01111',edition:'2025'});assert.equal(work.business.activity.activities[0].code,'61101');
  const book=await readZip(await download('Excel semua KKP')),xml=decodeText(book.get('xl/workbook.xml').data);
  for(const [name,values] of [['Uji KLU',['61101','2024','Rincian kegiatan fiktif']],['Probis &amp; Modus',['PB-PANEN','01111','DOK.1']]]){
    const n=xml.match(new RegExp('<sheet name="'+name+'" sheetId="(\\d+)"'))[1],part=decodeText(book.get('xl/worksheets/sheet'+n+'.xml').data);
    values.forEach(v=>assert.ok(part.includes(v)));
  }
  await nav('Probis');await p.getByRole('combobox',{name:'Tahun pajak untuk dokumen'}).selectOption('2024');
  assert.equal(await calc.getByLabel('Rujukan bukti kegiatan').inputValue(),'');
  assert.equal(await p.getByRole('button',{name:/Acuan sesi ini/}).count(),0);
  await request();await p.getByText('1 saran ditambahkan. DOK.1.',{exact:true}).waitFor();
  await b('Buka indeks tujuan di KKP').click();
  await list.getByRole('cell',{name:'Profil Coretax (edisi belum diketahui)',exact:true}).waitFor();
  await b('KKA').click();
  for(const [format,entry] of [['Excel kertas kerja','xl/workbook.xml'],['Word','word/document.xml']]){
    const archive=await readZip(await download(format));
    let content=decodeText(archive.get(entry).data);
    if(format.startsWith('Excel')){
      const sheetId=content.match(/<sheet name="L-3b Probis dan Uji Data" sheetId="(\d+)"/)[1];
      content=decodeText(archive.get('xl/worksheets/sheet'+sheetId+'.xml').data);
    }
    for(const expected of ['PB-PANEN',doc,'profil/informasi-umum.json','DOK.1'])assert.ok(content.includes(expected));
  }
  await selectWp(wps[1]);await nav('Probis');
  await p.getByRole('combobox',{name:'Tahun pajak untuk uji KLU'}).selectOption('2025');
  await p.getByText('Pemakaian bahan dan hasil produksi',{exact:true}).first().waitFor();
  await p.getByText('Klasifikasi lapangan usaha',{exact:true}).waitFor();
  await p.getByText('Sumber pemeriksaan · SPT PPh Badan dan lampiran bila tersedia').waitFor();
  await request('Kartu pemakaian bahan baku');await p.getByText('1 saran ditambahkan. DOK.1.',{exact:true}).waitFor();
  await chooseKlu('61101');
  await p.getByText('Penelusuran satu transaksi',{exact:true}).first().waitFor();
  await p.getByText('Panduan umum untuk menelusuri transaksi.').waitFor();
  assert.equal(await p.getByRole('checkbox',{name:'Kartu pemakaian bahan baku'}).count(),0);
  await request('Pesanan atau kontrak transaksi terpilih');
  await p.getByText('1 saran ditambahkan. DOK.2.',{exact:true}).waitFor();
  await p.getByRole('combobox',{name:'Tahun pajak untuk dokumen'}).selectOption('2024');
  assert.equal(await b('Tambahkan ke permintaan dokumen').count(),0);
  await p.reload();await load();await selectWp(wps[0]);await nav('Kertas Kerja');await b('KKP').click();
  await p.locator('#screen input[type=file][accept=".json"]').setInputFiles({name:'kerja-fiktif.json',mimeType:'application/json',buffer:saved});
  await list.getByRole('cell',{name:'Diterima'}).waitFor();await list.getByRole('cell',{name:'01111',exact:true}).waitFor();
  await chooseKlu();await request();await p.getByText('Saran sudah tercatat sebagai DOK.1.',{exact:true}).waitFor();
  await p.getByRole('checkbox',{name:doc}).uncheck();
  await request('Bukti timbang dan serah terima hasil');
  await p.getByText('1 saran ditambahkan. DOK.2.',{exact:true}).waitFor();
  await nav('Muat paket');
  const noKlu=await createPackage({meta:{wp:{npwp:'0000000000000015',nama:'WP Tanpa KLU Fiktif'}},entries:[{
    path:'spt/PPN/2025-02/p00_fiktif/induk.json',cap:{sumber:'sptisi',lengkap:true},
    pages:[{Payload:{FormData:JSON.stringify({VATUnderOrOverPaid:{VAT:1}})}}]
  }]});
  const noKluInput={name:'tanpa-klu.zip',mimeType:'application/zip',buffer:Buffer.from(await noKlu.arrayBuffer())};
  await p.locator('#filePkg').setInputFiles(noKluInput);
  await selectWp({npwp:'0000000000000015',nama:'WP Tanpa KLU Fiktif'});
  await nav('Probis');
  await p.getByText('Pratinjau katalog · belum ada acuan WP',{exact:true}).waitFor();
  await p.getByRole('heading',{name:'Rantai usaha',exact:true}).waitFor();
  await sections.getByRole('button',{name:'Catatan sumber',exact:true}).click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'probis-sources');
  const {width,scroll}=await p.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  assert.equal(scroll,width);
  await sections.getByRole('button',{name:'Uji standar',exact:true}).click();
  await p.getByText('Cocokkan versi SPT yang digunakan',{exact:true}).waitFor();
  await b('Buka program pengujian').click();
  await p.getByRole('table',{name:'Program pengujian'}).waitFor();
  await nav('Probis');
  await p.getByRole('combobox',{name:'Edisi KBLI dalam daftar'}).selectOption('2020');
  await searchProfile.fill('45401');
  await searchProfile.press('Enter');
  await b('Pilih KLU untuk profil ini').click();
  await p.getByRole('dialog').getByRole('heading',{name:/45401.*PERDAGANGAN BESAR SEPEDA MOTOR BARU/}).waitFor();
  await b('Jadikan acuan WP pada sesi ini').click();
  await p.getByText('Acuan pilihan · 45401',{exact:true}).waitFor();
  assert.equal(await picker.inputValue(),'2020:45401');
  const sawit=specialProbisProfiles.find(profile=>profile.referenceId==='K-SAWIT');
  await p.getByRole('combobox',{name:'Edisi KBLI dalam daftar'}).selectOption('2025');
  await searchProfile.fill('01262');
  await picker.selectOption(sawit.id);
  const [firstDocument,firstLabel]=sawit.guide.documents[0];
  await p.getByText(firstLabel,{exact:true}).waitFor();
  assert.equal(await b('Tambahkan ke permintaan dokumen').count(),0);
  await b('Pilih KLU untuk profil ini').click();
  await p.getByPlaceholder('Kode atau nama kegiatan').fill('01262');
  await p.getByRole('table').getByRole('row').filter({hasText:'2025'}).getByRole('button',{name:'01262',exact:true}).click();
  await p.getByRole('dialog').getByText('Profil khusus · '+sawit.title,{exact:true}).waitFor();
  await b('Jadikan acuan WP pada sesi ini').click();
  await p.getByText('Acuan pilihan · 01262',{exact:true}).waitFor();
  assert.equal(await picker.inputValue(),sawit.id);
  await request(firstLabel);
  await p.getByText('1 saran ditambahkan. DOK.1.',{exact:true}).waitFor();
  await request(firstLabel);
  await p.getByText('Saran sudah tercatat sebagai DOK.1.',{exact:true}).waitFor();
  await b('Buka indeks tujuan di KKP').click();
  await list.getByRole('cell',{name:sawit.guide.title,exact:true}).waitFor();
  const specialWork=JSON.parse(await download('Unduh berkas kerja'));
  assert.deepEqual(specialWork.business.reference,{code:'01262',edition:'2025',profile:sawit.id});
  assert.equal(specialWork.indexDocuments[0].probis.check,sawit.guide.documentChecks.get(firstDocument));
  await b('KKA').click();
  const specialWord=await readZip(await download('Word'));
  assert.ok(decodeText(specialWord.get('word/document.xml').data).includes(sawit.guide.code));
  const specialXlsx=await readZip(await download('Excel kertas kerja'));
  const specialSheets=decodeText(specialXlsx.get('xl/workbook.xml').data);
  const specialSheet=specialSheets.match(/<sheet name="L-3b Probis dan Uji Data" sheetId="(\d+)"/)[1];
  assert.ok(decodeText(specialXlsx.get('xl/worksheets/sheet'+specialSheet+'.xml').data).includes(sawit.guide.code));
  await p.reload();
  await p.locator('#filePkg').setInputFiles(noKluInput);
  await p.getByText('1 paket dibuka.',{exact:true}).waitFor();
  await nav('Kertas Kerja');await b('KKP').click();
  await p.locator('#screen input[type=file][accept=".json"]').setInputFiles({
    name:'kerja-sawit-fiktif.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(specialWork))
  });
  await list.getByRole('cell',{name:sawit.guide.title,exact:true}).waitFor();
  await nav('Probis');
  assert.equal(await picker.inputValue(),sawit.id);
  if(process.env.PROBIS_REFERENCE && process.env.PROBIS_CANDIDATE){
    for(const [name,path,hasGuide] of [['acuan',process.env.PROBIS_REFERENCE,true],['hasil lama',process.env.PROBIS_CANDIDATE,false]]){
      await p.goto(new URL('analisis/index.html',w.url()).href);
      await p.locator('#role').selectOption('AR');
      await p.locator('#filePkg').setInputFiles(path);
      await p.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
      await nav('Probis');
      for(const year of ['2023','2024','2025']){
        await p.getByRole('combobox',{name:'Tahun pajak untuk uji KLU'}).selectOption(year);
        const documentPanel=p.locator('.card').filter({has:p.getByRole('heading',{name:'Dokumen untuk penelusuran',exact:true})});
        assert.equal(await documentPanel.getByText('Jumlah panen, stok, dan penjualan',{exact:true}).count(),Number(hasGuide));
        if(hasGuide)await p.getByText(new RegExp('KLU pada sumber untuk '+year+' · 01262')).waitFor();
        await p.getByText(hasGuide?'Berkas registrasi mencatat nol baris':'Berkas riwayat KLU belum tersedia',{exact:true}).waitFor();
        assert.equal(await p.getByText(/Profil WP pada paket .*Informasi umum/).count(),Number(hasGuide));
      }
      console.log('PASS: Probis on '+name+', AR 2023–2025, acuan profil '+(hasGuide?'tersedia':'belum tersedia')+'.');
    }
  }
  assert.deepEqual(errors,[]);console.log('PASS: Probis sector guides and fallback, KKP documents, Word and Excel L-3b, workfile restore and year isolation.');
}finally{await ctx.close();await rm(dir,{recursive:true,force:true});}
