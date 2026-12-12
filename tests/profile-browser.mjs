// Run with VERITAX_FIXTURES pointing to the four local fictitious reference packages.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readPackage} from '../extension/archive/package.js';
import {readZip, decodeText} from '../extension/archive/zip.js';
import {sourceLabel} from '../extension/analisis/display-fields.js';

const fixtureDir=process.env.VERITAX_FIXTURES;
if(!fixtureDir)throw Error('Set VERITAX_FIXTURES to the reference fixture directory.');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=new URL('../extension/',import.meta.url);
const server=createServer(async(req,res)=>{
  try{const file=new URL('.'+new URL(req.url,'http://localhost').pathname,base);
    if(!file.href.startsWith(base.href)) throw Error('Unexpected path');
    res.setHeader('Content-Type',file.pathname.endsWith('.js')?'text/javascript':file.pathname.endsWith('.css')?'text/css':'text/html');
    res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
  const page=await browser.newPage({viewport:{width:1280,height:850},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/analisis/index.html');
  await page.locator('#role').selectOption('AR');
  const nav=t=>page.getByRole('navigation').getByRole('button',{name:t,exact:true});
  const loadPath=async path=>{
    await nav('Muat paket').click();await page.locator('#filePkg').setInputFiles(path);
    await page.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
    await nav('Profil WP').click();await page.getByRole('heading',{name:'Profil utama'}).waitFor();
  };
  const load=stem=>loadPath(resolve(fixtureDir,'CONTOH-paket-DEMO-FIKTIF'+stem+'.zip'));
  await load('');
  await page.getByText('Mata uang belum dapat dikenali',{exact:true}).waitFor();
  assert.doesNotMatch(await page.locator('#screen').innerText(),/\bBO001\b/);
  const showRegistry=()=>page.getByRole('button',{name:/^Identitas lain, sertifikat dan dokumen/}).click();
  await showRegistry();
  const certificate=page.getByRole('table',{name:'Sertifikat elektronik',exact:true});
  await certificate.getByRole('cell',{name:'Kedaluwarsa',exact:true}).waitFor();
  await certificate.getByRole('cell',{name:'Sertifikat elektronik',exact:true}).waitFor();
  assert.doesNotMatch(await certificate.innerText(),/profil\/sertifikat-elektronik\.json/);
  await page.getByRole('button',{name:'Pemegang saham (3)',exact:true}).click();
  const table=page.getByRole('table',{name:'Pemegang saham'});await table.waitFor();assert.equal(await table.locator('tbody tr').count(),3);
  await table.getByText('Hanya di registrasi',{exact:true}).waitFor();
  await table.getByText('Hanya di SPT Badan',{exact:true}).waitFor();
  const received=page.waitForEvent('download');await page.getByRole('button',{name:'Excel semua bagian'}).click();
  const npwp=(await page.locator('#taxpayer option:checked').innerText()).split(' · ').at(-1);
  const d=await received;assert.equal(d.suggestedFilename(),'RAHASIA-Profil-WP-'+npwp+'.xlsx');
  const files=await readZip(await readFile(await d.path()));
  assert.match(decodeText(files.get('xl/workbook.xml').data),/Pemegang saham/);
  assert.ok([...files.keys()].some(key=>key.startsWith('xl/worksheets/')&&decodeText(files.get(key).data).includes('Hanya di registrasi')));
  assert.ok([...files.keys()].some(key=>key.startsWith('xl/worksheets/')&&
    /Kedaluwarsa.*profil\/sertifikat-elektronik\.json/.test(decodeText(files.get(key).data))));
  await load('-BADAN-MIGRASI');
  await showRegistry();
  const certificates=page.locator('.profile-block').filter({has:page.getByRole('heading',{name:'Sertifikat elektronik (0)',exact:true})});
  await certificates.getByText('Sumber mencatat 0 baris.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Pemegang saham (1)',exact:true}).click();await page.getByRole('cell',{name:'Cocok',exact:true}).waitFor();
  await page.setViewportSize({width:390,height:844});
  for(const stem of ['-OP','-OP-PEKERJAAN-BEBAS']){
    await load(stem);await page.getByRole('combobox',{name:'Bagian profil WP'}).selectOption('op-harta');
    await page.getByRole('table',{name:'Harta dan utang'}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Bagian profil WP'}).locator('option[value="saham"]').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  const reference=process.env.CORETAX_PROFILE_REFERENCE_ZIP,candidate=process.env.CORETAX_PROFILE_PARTIAL_ZIP;
  if(reference&&candidate){
    await page.setViewportSize({width:1280,height:850});
    await loadPath(reference);await showRegistry();
    await certificates.getByText('Sumber mencatat 0 baris.',{exact:true}).waitFor();
    const documents=page.getByRole('table',{name:'Dokumen WP di Coretax',exact:true});
    await documents.getByRole('columnheader',{name:'Nomor dokumen',exact:true}).waitFor();
    await documents.getByRole('columnheader',{name:'Nomor surat',exact:true}).waitFor();
    const [handle]=await Promise.all([page.waitForEvent('download'),
      page.locator('.profile-heading').getByRole('button',{name:'Excel bagian ini',exact:true}).click()]);
    const report=await readZip(await readFile(await handle.path()));
    const sheet=decodeText(report.get('xl/worksheets/sheet1.xml').data);
    assert.match(sheet,/Sumber mencatat 0 baris/);
    const exported=sheet.split('profil/dokumen.json').length-1;
    const documentHeading=await page.getByRole('heading',{name:/^Dokumen WP di Coretax \(\d+\)$/}).textContent();
    assert.ok(exported>0);
    assert.equal(exported,Number(/\((\d+)\)$/.exec(documentHeading)?.[1]));
    await loadPath(candidate);await showRegistry();
    await certificates.getByText('Berkas sumber belum tersedia di paket.',{exact:true}).waitFor();
    const candidatePackage=await readPackage(await readFile(candidate));
    const address=candidatePackage.entries.find(e=>e.path==='profil/alamat.json');
    const tku=address?.pages.flatMap((part,i)=>{
      const section=address.cap.halamanSumber?.[i]?.pencocokan?.dariBeranda?.bagian;
      return section==='Tempat Kegiatan Usaha/Sub Unit'?part.Payload?.Data??[]:[];
    })??[];
    if(tku.length){
      await page.getByRole('button',{name:'Cabang dan tempat kegiatan usaha ('+tku.length+')',exact:true}).click();
      const places=page.getByRole('table',{name:'Cabang dan tempat kegiatan usaha',exact:true});
      await places.waitFor();
      assert.equal(await places.locator('tbody tr').count(),tku.length);
      for(const field of ['Jenis TKU','NITKU','Bagian sumber','Berkas sumber'])
        await places.getByRole('columnheader',{name:field,exact:true}).waitFor();
      const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Excel bagian ini',exact:true}).click()]);
      const workbook=await readZip(await readFile(await file.path()));
      const sheet=decodeText(workbook.get('xl/worksheets/sheet1.xml').data);
      assert.match(sheet,/Tempat Kegiatan Usaha\/Sub Unit/);
      assert.match(sheet,/profil\/alamat\.json/);
      assert.ok(tku.every(row=>!row.NITKU||sheet.includes('<is><t xml:space="preserve">'+row.NITKU+'</t></is>')),'NITKU stays text in Excel');
      await page.getByText('Lihat sumber di Data mentah',{exact:true}).click();
      await page.getByRole('button',{name:sourceLabel(address.path),exact:true}).click();
      assert.equal(await page.locator('select[aria-label="Pilih tabel"]').inputValue(),address.path);
      await nav('Profil WP').click();
      await showRegistry();
      console.log('Profil AR: '+tku.length+' tempat kegiatan usaha tertelusur ke Data mentah dan Excel.');
    }
    const savedDocuments=candidatePackage.entries.find(e=>e.path==='profil/dokumen.json');
    const candidateCount=savedDocuments?.pages.reduce((n,p)=>n+((p.Payload??p).Data?.length||0),0)??0;
    const candidateDocuments=page.locator('.profile-block').filter({has:page.getByRole('heading',
      {name:'Dokumen WP di Coretax ('+candidateCount+')',exact:true})});
    if(candidateCount){
      const table=candidateDocuments.getByRole('table',{name:'Dokumen WP di Coretax',exact:true});
      await table.waitFor();
      const firstDate=savedDocuments.pages[0]?.Payload?.Data?.[0]?.['TANGGAL DOKUMEN'];
      if(/^\d{2}\/\d{2}\/\d{4}$/.test(firstDate??'')){
        const date=firstDate.replaceAll('/','-');
        await table.getByRole('cell',{name:date,exact:true}).first().waitFor();
        const [download]=await Promise.all([page.waitForEvent('download'),
          page.locator('.profile-heading').getByRole('button',{name:'Excel bagian ini',exact:true}).click()]);
        const files=await readZip(await readFile(await download.path()));
        assert.ok(decodeText(files.get('xl/worksheets/sheet1.xml').data).includes('>'+date+'<'));
      }
    }else if(!savedDocuments){
      await candidateDocuments.getByText('Berkas sumber belum tersedia di paket.',{exact:true}).waitFor();
    }else{
      await candidateDocuments.getByRole('heading',{name:'Dokumen WP di Coretax (0)',exact:true}).waitFor();
    }
    const registryRows=candidatePackage.entries.find(e=>e.path==='profil/pihak-terkait.json')?.pages.flatMap(p=>p.Payload?.Data??[])??[];
    const officers=registryRows.filter(row=>['Direktur','Komisaris'].includes(row['Jenis Orang Terkait']));
    if(officers.length){
      await page.getByRole('button',{name:'Direksi dan komisaris ('+officers.length+')',exact:true}).click();
      const table=page.getByRole('table',{name:'Direksi dan komisaris',exact:true});
      await table.waitFor();
      assert.equal(await table.locator('tbody tr').count(),officers.length);
      await table.getByRole('cell',{name:officers[0]['Nama PJ'],exact:true}).first().waitFor();
    }
    const legalRows=candidatePackage.entries.filter(e=>e.cap.sumber==='bb').flatMap(entry=>
      entry.pages.flatMap(p=>p.Payload?.Data??[]).filter(row=>String(row['Jenis Pencatatan']).toLowerCase()==='ketetapan pajak'&&
        row['Jenis Transaksi']==='Kredit'&&row.Dibatalkan==='false'&&row['Tanggal Utang Pajak Dapat Ditagih']&&row['Tanggal Daluwarsa'])
        .map(row=>({row,path:entry.path})));
    if(legalRows.length){
      const [{row,path}]=legalRows;
      await page.getByRole('button',{name:/^Produk hukum \(\d+\)$/}).click();
      const legal=page.getByRole('table',{name:'Produk hukum',exact:true});
      for(const label of ['Tanggal dapat ditagih','Tanggal kedaluwarsa','Jenis transaksi','Berkas sumber'])
        await legal.getByRole('columnheader',{name:label,exact:true}).waitFor();
      await page.getByRole('searchbox',{name:'Cari di tabel Produk hukum'}).fill(row['Nomor Transaksi']);
      const dateFormat=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
      const dates=['Tanggal Utang Pajak Dapat Ditagih','Tanggal Daluwarsa'].map(label=>{
        const [day,month,year]=row[label].split('-');
        return dateFormat.format(new Date(year+'-'+month+'-'+day+'T00:00:00Z'));
      });
      for(const label of [...dates,'Kredit',path])await legal.getByRole('cell',{name:label,exact:true}).first().waitFor();
      const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Excel bagian ini',exact:true}).click()]);
      const files=await readZip(await readFile(await download.path()));
      const sheet=decodeText(files.get('xl/worksheets/sheet1.xml').data);
      for(const value of [...dates,'Kredit',path])assert.ok(sheet.includes('>'+value+'<'));
      await page.getByText('Lihat sumber di Data mentah',{exact:true}).click();
      await page.getByRole('button',{name:sourceLabel(path),exact:true}).click();
      assert.equal(await page.locator('select[aria-label="Pilih tabel"]').inputValue(),path);
      console.log('Produk hukum: dua tanggal, jenis transaksi, rujukan dalam Excel, dan pembukaan berkas sumber terverifikasi.');
    }
    console.log('Profil AR: '+exported+' dokumen bersumber di Excel acuan, '+candidateCount+' dokumen pada paket pembanding. Sertifikat kosong pada acuan dan belum tersedia pada pembanding.');
  }
  assert.deepEqual(errors,[]);
  console.log('Profile UI passed: four fictitious packages, corporate shares and workbook, OP assets and mobile menus.');
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
