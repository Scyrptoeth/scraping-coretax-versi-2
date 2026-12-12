import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {readZip,decodeText} from '../extension/archive/zip.js';
import {createPackage,readPackage} from '../extension/archive/package.js';
import {displayedLedgerAmount} from '../extension/analisis/ledger-table.js';
import {indexPackage,rowsOf} from '../extension/analisis/model.js';
import {company} from '../extension/analisis/indicative-source.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const extension=resolve(process.env.EXTENSION_DIR||'extension');
const fixture=join(process.env.VERITAX_FIXTURES||'01-VERITAX_v1.32.0','CONTOH-paket-DEMO-FIKTIF.zip');
const profile=await mkdtemp(join(tmpdir(),'kka-outputs-'));
let browser;
try{
  browser=await chromium.launchPersistentContext(profile,{headless:true,offline:true,channel:'chromium',executablePath:process.env.CHROMIUM_PATH||undefined,
    args:['--disable-background-networking','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const sw=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker'),p=await browser.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  const btn=name=>p.getByRole('button',{name,exact:true});
  const download=async(label)=>{
    const [handle]=await Promise.all([p.waitForEvent('download'),btn(label).click()]);
    return {file:handle.suggestedFilename(),bytes:await readFile(await handle.path())};
  };
  async function exportFile(label){
    const {file,bytes}=await download(label);return {file,zip:await readZip(bytes)};
  }
  const nav=name=>p.getByRole('navigation').getByRole('button',{name,exact:true});
  async function openKka(input=fixture){
    await p.goto(new URL('analisis/index.html',sw.url()).href);await p.locator('#role').selectOption('AR');
    await p.locator('#filePkg').setInputFiles(input);await p.getByText(/Konsisten · Seluruh sidik jari/).waitFor();
    await nav('Kertas Kerja').click();await btn('KKA').click();
    await p.getByLabel('Tahun pajak',{exact:true}).selectOption('2025');
  }
  await openKka();
  await btn('KKP').click();
  const benchmark=p.locator('.card').filter({has:p.getByRole('heading',{name:'Benchmark dan simulasi tax gap',exact:true})});
  await benchmark.getByText('Tambahkan atau impor acuan',{exact:true}).click();
  await benchmark.getByLabel('Nama skenario').fill('Margin badan fiktif');
  await benchmark.getByLabel('Rujukan acuan').fill('Tabel margin uji');
  await benchmark.getByLabel('Rasio acuan').selectOption('NPM');
  await benchmark.getByLabel('Nilai acuan (%)').fill('90');
  await benchmark.getByLabel('Tarif simulasi (%)').fill('22');
  await benchmark.getByLabel('Rujukan tarif').fill('Asumsi laba sebelum pajak');
  await benchmark.getByLabel('Dasar tambahan PPh').selectOption('facility');
  await benchmark.getByLabel('Peredaran bruto Pasal 31E (Rp)',{exact:true}).fill('9600000000');
  await benchmark.getByLabel('Rujukan peredaran bruto').fill('Rekap peredaran fiktif');
  await benchmark.getByRole('button',{name:'Tambahkan acuan',exact:true}).click();
  await benchmark.getByText('Acuan ditambahkan.',{exact:true}).waitFor();
  await btn('KKA').click();
  const panel=p.locator('.paper-preview');
  for(const key of ['4.1','4.2','5.3']){
    const table=panel.getByRole('table',{name:new RegExp('Tabel '+key.replace('.','\\.')+'\\.')});
    await table.waitFor();assert.ok(await table.locator('tbody tr').count()>1);
    assert.doesNotMatch(await table.innerText(),/MainFormData|TransactionDate|PostingDate|TotalDeliveryOfGoodsAndServices/);
  }
  const editor=p.locator('.work-aside');
  await editor.getByLabel('Unit kerja',{exact:true}).fill('Unit Analisis Fiktif');
  await editor.getByLabel('Nama penyusun',{exact:true}).fill('Penyusun Fiktif');
  const variable=editor.locator('details').filter({has:p.getByText('Tabel 4 · Variabel CRM',{exact:true})});
  await variable.locator('summary').click();
  await variable.getByRole('button',{name:'Tambah baris',exact:true}).click();
  await variable.getByLabel('Risiko',{exact:true}).fill('Variabel CRM fiktif');
  await variable.getByLabel('Nilai data').fill('Dokumen pembanding uji');
  const counseling=editor.locator('details').filter({has:p.getByText('Riwayat surat imbauan',{exact:true})});
  await counseling.locator('summary').click();
  await counseling.getByRole('button',{name:'Tambah baris',exact:true}).click();
  await counseling.getByLabel('Nomor surat').fill('IMB-UJI');
  await counseling.getByLabel('Nilai pembetulan (Rp)').fill('0');
  await panel.getByText('Variabel CRM fiktif',{exact:true}).waitFor();
  await panel.getByText('IMB-UJI',{exact:true}).waitFor();
  const tableSign=panel.getByRole('table',{name:'Penyusun dan penelaah',exact:true});
  await tableSign.getByText('Penyusun Fiktif',{exact:true}).waitFor();
  const xlsx=await exportFile('Excel kertas kerja'),docx=await exportFile('Word');
  const main=decodeText(docx.zip.get('word/document.xml').data),rels=decodeText(docx.zip.get('word/_rels/document.xml.rels').data);
  const workbook=decodeText(xlsx.zip.get('xl/workbook.xml').data);
  const worksheets=[...xlsx.zip].filter(([n])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).map(([,e])=>decodeText(e.data));
  for(const value of ['Unit Analisis Fiktif','Penyusun Fiktif','Variabel CRM fiktif','IMB-UJI']){
    assert.ok(main.includes(value));assert.ok(worksheets.some(sheet=>sheet.includes(value)));
  }
  const benchmarkSheet=worksheets.find(xml=>xml.includes('Margin badan fiktif'));
  assert.ok(benchmarkSheet?.includes('MainFormData.TaxableIncome'));
  assert.match(benchmarkSheet,/Rekap peredaran fiktif/);
  assert.match(main,/Margin badan fiktif[\s\S]+Pasal 31E · Rekap peredaran fiktif/);
  const paymentLabel='Setoran kas yang dapat dipasangkan';
  const paymentSheet=worksheets.find(xml=>xml.includes('Ketepatan setoran kas yang dapat diperiksa'));
  assert.ok(paymentSheet?.includes('Jumlah yang dialokasikan (Rp)'));
  const sheetRows=paymentSheet.match(/<row\b[^>]*>[\s\S]*?<\/row>/g);
  const directoryStart=sheetRows.findIndex(row=>row.includes('Versi pada daftar SPT dilaporkan'));
  assert.ok(directoryStart>=0);
  const vatVersions=sheetRows[directoryStart+3];
  assert.match(vatVersions,/>PPN<[^]*>Normal<[^]*>P1<[^]*spt\/daftar\.json/);
  assert.ok(sheetRows.slice(directoryStart+3).some(row=>row.includes('Tidak ada pada daftar lengkap')));
  assert.ok(main.includes('Masa PPN non-PKP / Pemungut tanpa SPT pada daftar lengkap'));
  const excelPaymentRow=paymentSheet.match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes(paymentLabel));
  assert.deepEqual([...excelPaymentRow.matchAll(/<v>(\d+)<\/v>/g)].map(m=>m[1]),['30','16','14']);
  const wordPaymentRow=main.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g).find(row=>row.includes(paymentLabel));
  const wordPaymentCells=[...wordPaymentRow.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(m=>m[1]);
  assert.deepEqual(wordPaymentCells.slice(0,4),[paymentLabel,'30','16','14']);
  const installmentLabel='Setoran angsuran PPh Pasal 25 yang dapat dinilai';
  const excelInstallmentRow=paymentSheet.match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes(installmentLabel));
  assert.deepEqual([...excelInstallmentRow.matchAll(/<v>(\d+)<\/v>/g)].map(m=>m[1]),['10','10','0']);
  const wordInstallmentRow=main.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g).find(row=>row.includes(installmentLabel));
  assert.deepEqual([...wordInstallmentRow.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(m=>m[1]).slice(0,4),
    [installmentLabel,'10','10','0']);
  assert.ok(main.includes('Setoran dalam rentang relaksasi'));
  const attachments=new Map([
    ['KKA_L1_1','L-1 Profil WP'],
    ['KKA_L2B_1','L-2b Pemegang Saham'],['KKA_L2C_1','L-2c Penyertaan'],
    ['KKA_L3A_1','L-3a KLU'],['KKA_L3B_1','L-3b Probis dan Uji Data'],
    ['KKA_L4A_1','L-4a Kepatuhan Formal'],['KKA_L5_1','L-5 Ikhtisar SPT'],['KKA_L6_1','L-6 Hasil analisis'],
    ['KKA_L4B_1','L-4b Pemenuhan Kewajiban'],['KKA_L11_1','L-11 Ketertagihan'],
    ['KKA_L8_1','L-8 Temuan langsung'],['KKA_L9_1','L-9. Temuan indikatif'],['KKA_L10_1','L-10 Pembanding sektoral'],
    ['KKA_L12_1','L-12 Mitra transaksi utama']
  ]);
  const anchors=['KKA_L13_4_1','KKA_L13_4_2','KKA_L13_5_3','KKA_L7_5','KKA_L7_5_1',...attachments.keys()];
  for(const anchor of anchors){
    assert.ok(rels.includes(encodeURIComponent(xlsx.file)+'#'+anchor));
    assert.ok(workbook.includes('name="'+anchor+'"'));
  }
  assert.equal((main.match(/<w:hyperlink /g)||[]).length,anchors.length);
  const definedNames=new Map([...workbook.matchAll(/<definedName name="([^"]+)">(.+?)<\/definedName>/g)]
    .map(([,name,address])=>[name,address.replaceAll('&apos;',"'")]));
  for(const [anchor,sheet] of attachments)assert.equal(definedNames.get(anchor),"'"+sheet+"'!$A$1");
  const initialTitle='L-9 · Nilai awal B.7';
  const indicationSheet=worksheets.find(xml=>xml.includes('Cara hitung dan batas data')&&xml.includes(initialTitle));
  assert.ok(indicationSheet,'L-9 Excel memuat rincian awal B.7');
  assert.match(main,/L-9 · Nilai awal B\.7/);
  for(const xml of [main.slice(main.indexOf(initialTitle)),indicationSheet.slice(indicationSheet.indexOf(initialTitle))]){
    for(const value of ['akun 5314','akun 5321','2294283089','586627942','1173255883','586627941','l9-1-2.json','l11a-2.json']){
      assert.ok(xml.includes(value),value);
    }
  }
  assert.equal(worksheets.filter(xml=>xml.includes('Buka rincian L-13')).length,3);
  assert.equal(worksheets.filter(xml=>xml.includes('Buka rincian L-7')).length,2);
  assert.ok(worksheets.some(xml=>xml.includes('IF(ISNUMBER(')&&xml.includes('L-13')));
  await p.setViewportSize({width:390,height:820});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.setViewportSize({width:1280,height:820});
  const scope=p.getByLabel('Temuan yang dimasukkan',{exact:true});
  const number=text=>Number(text.replaceAll('.',''));
  async function denominator(){
    const table=panel.getByRole('table',{name:/^Tabel 5\.3/});
    return number(await table.getByRole('row').filter({hasText:'Potensi pokok pajak'}).locator('td').nth(1).innerText());
  }
  const audit=p.getByRole('table',{name:'Daftar temuan',exact:true});
  const item=label=>audit.getByRole('row').filter({hasText:label});
  const fac='Fasilitas PPN pada faktur kode 07 atau 08';
  const baseline=await denominator();assert.equal(baseline,5354535550);
  await scope.selectOption('verified');assert.equal(await denominator(),63045480);
  const verifiedWord=await exportFile('Word'),verifiedExcel=await exportFile('Excel kertas kerja');
  const verifiedLinks=decodeText(verifiedWord.zip.get('word/_rels/document.xml.rels').data);
  assert.doesNotMatch(verifiedLinks,/KKA_L9_1/);
  assert.ok(verifiedLinks.includes(encodeURIComponent(verifiedExcel.file)+'#KKA_L8_1'));
  assert.match(verifiedLinks,/KKA_L6_1/);
  assert.doesNotMatch(decodeText(verifiedExcel.zip.get('xl/workbook.xml').data),/KKA_L9_1/);
  assert.ok(!decodeText(verifiedWord.zip.get('word/document.xml').data).includes(initialTitle));
  await scope.selectOption('all');
  const amountColumn=(await audit.locator('thead th').allTextContents()).indexOf('Potensi pokok (Rp)');
  assert.ok(amountColumn>=0);const facilityAmount=number(await item(fac).locator('td').nth(amountColumn).innerText());
  assert.ok(facilityAmount>0);
  await item(fac).getByRole('button',{name:'Buka',exact:true}).click();
  await p.getByLabel('Hasil penelaahan',{exact:true}).selectOption('Terjelaskan');
  assert.equal(await item(fac).count(),0);assert.equal(await denominator(),baseline-facilityAmount);
  const saved=(await download('Unduh berkas kerja')).bytes;
  assert.equal(JSON.parse(saved).indicationReviews['vat-facility'],'explained');
  await p.reload();await openKka();
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),btn('Buka berkas kerja').click()]);
  await picker.setFiles({name:'uji.json',mimeType:'application/json',buffer:saved});
  await p.getByText('Berkas kerja berhasil dimuat.').waitFor();
  await panel.getByText('IMB-UJI',{exact:true}).waitFor();
  assert.equal(JSON.parse(saved).analysis.counseling[0].amount,'0');
  assert.equal(await denominator(),baseline-facilityAmount);
  await btn('KKP').click();await btn('TI · Temuan indikatif').click();
  const review=p.locator('#review-vat-facility');assert.equal(await review.inputValue(),'explained');
  await review.selectOption('retained');await btn('KKA').click();assert.equal(await denominator(),baseline);
  for(const [label,value] of [['Uji pokok nol','0'],['Uji pokok kosong','']]){
    await btn('Tambah butir').click();await p.getByLabel('Butir pengujian',{exact:true}).fill(label);
    await p.getByLabel('Klasifikasi butir').selectOption('indicative');
    await p.getByLabel('Potensi pokok berdasarkan pengujian (Rp)',{exact:true}).fill(value);await btn('Simpan butir').click();
    await p.getByRole('searchbox',{name:'Cari di tabel Daftar temuan'}).fill(label);
    assert.equal(await item(label).locator('td').nth(amountColumn).innerText(),value||'—');
  }
  assert.equal(await denominator(),baseline);
  const original=await readPackage(await readFile(fixture));
  const {npwp}=original.manifest.wp,path='bukti-potong-lawan/2025/BPPU.json';
  const row={'NPWP Penerima Penghasilan':npwp,'Masa Pajak':'Januari 2025','NPWP Pemotong':'0000000000000045',
    'Nama Pemotong':'Pemotong dari tabel uji','Nomor Bukti Pemotongan/Pemungutan':'BUKTI-UJI-1',
    'Dasar Pengenaan Pajak (Rp)':'1.234,50',Status:'Normal'};
  const entry={path,cap:{sumber:'bplawan',lengkap:true,baris:2,total:2,konteks:{npwp,tahun:2025,jenis:'BPPU'}},
    pages:[{Payload:{Data:[row,{...row,'Nomor Bukti Pemotongan/Pemungutan':'BUKTI-UJI-2',Status:''}]}}]};
  const changed=await createPackage({meta:original.manifest,entries:[...original.entries.filter(item=>item.path!==path),entry]});
  await openKka({name:'bukti-potong-fiktif.zip',mimeType:'application/zip',buffer:Buffer.from(await changed.arrayBuffer())});
  const withSlips=await exportFile('Excel kertas kerja'),slipsWord=await exportFile('Word');
  const pivot=decodeText(withSlips.zip.get('xl/workbook.xml').data);
  const sheets=[...withSlips.zip].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name));
  const partners=sheets.map(([,file])=>decodeText(file.data)).find(xml=>xml.includes('Pemotong dari tabel uji'));
  const rankRow=partners?.match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes('Pemotong dari tabel uji'));
  assert.ok(rankRow?.includes('<v>1234.5</v>'));
  assert.ok(rankRow.includes(path));
  assert.match(partners,/1 baris tabel Coretax memerlukan pemeriksaan status, nilai, atau mata uang/);
  assert.match(pivot,/name="KKA_L12_1"/);
  assert.match(decodeText(slipsWord.zip.get('word/document.xml').data),/1 baris tabel Coretax memerlukan pemeriksaan status, nilai, atau mata uang/);
  assert.ok(decodeText(slipsWord.zip.get('word/_rels/document.xml.rels').data).includes(encodeURIComponent(withSlips.file)+'#KKA_L12_1'));
  for(const zip of [process.env.CORETAX_PROFILE_REFERENCE_ZIP,process.env.CORETAX_PROFILE_PARTIAL_ZIP].filter(Boolean)){
    await openKka(zip);
    const {zip:archive}=await exportFile('Excel kertas kerja');
    const sheets=[...archive].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name)).map(([,file])=>decodeText(file.data));
    const registry=sheets.find(xml=>xml.includes('Pengurus dan pihak terkait')&&xml.includes('>Peran<'));
    assert.ok(registry);
    const count=label=>registry.split('>'+label+'<').length-1;
    assert.equal(count('Direksi'),2);
    assert.equal(count('Direktur Utama'),1);
    assert.equal(count('Komisaris Utama'),1);
    assert.equal(count('Wakil'),1);
    assert.equal(count('Karyawan'),1);
    assert.equal(count('Aktif'),7);
    assert.equal(count('profil/pihak-terkait.json'),1);
    const source=await readPackage(await readFile(zip)),isReference=zip===process.env.CORETAX_PROFILE_REFERENCE_ZIP;
    const indexed=indexPackage(source);
    await p.getByLabel('Temuan yang dimasukkan',{exact:true}).selectOption('verified');
    const title='L-8 · Rekonsiliasi kredit dan angsuran PPh Badan',subtotal='Subtotal angsuran PPh Pasal 25 yang terbaca';
    for(const year of ['2023','2024','2025']){
      await p.getByLabel('Tahun pajak',{exact:true}).selectOption(year);
      const excel=await exportFile('Excel kertas kerja'),word=await exportFile('Word');
      const direct=[...excel.zip].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name))
        .map(([,file])=>decodeText(file.data)).find(xml=>xml.includes(title));
      const raw=direct.match(/<row\b[^>]*>[\s\S]*?<\/row>/g);
      const body=decodeText(word.zip.get('word/document.xml').data);
      const amounts=row=>[...row.matchAll(/<v>(-?[\d.]+)<\/v>/g)].map(m=>m[1]);
      const recipientLabel='Penerima penghasilan PPh 21 (orang)';
      const book=decodeText(excel.zip.get('xl/workbook.xml').data);
      const figureSheets=[...book.matchAll(/<sheet name="(?:L-13|Tabel 4\.1\. [^"]*)" sheetId="(\d+)"/g)];
      assert.equal(figureSheets.length,2);
      const reportedRecipients=year==='2023'||year==='2024'?['32']:isReference?['643']:[];
      const recipientRows=figureSheets.map(([,id])=>decodeText(excel.zip.get('xl/worksheets/sheet'+id+'.xml').data)
        .match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes(recipientLabel)));
      for(const row of recipientRows){assert.ok(row);assert.deepEqual(amounts(row),reportedRecipients);}
      if(year!=='2023'){
        const note='27 baris pembetulan dikecualikan dari L1B A1 Desember.';
        assert.ok(recipientRows.every(row=>row.includes(note))&&body.includes(note));
      }
      const ledger=source.entries.filter(e=>new RegExp('^bukubesar/'+year+'-\\d{2}\\.json$').test(e.path));
      const payments=ledger.flatMap(e=>e.pages.flatMap(page=>page.Payload.Data)).filter(r=>isReference?
        r.AccountingTypeCode==='Payment'&&r.IsCancelled===false&&r.RevenueCode==='411126'&&r.PaymentCode==='100':
        r['Jenis Pencatatan']==='Pembayaran'&&r.Dibatalkan==='false'&&r.KAP==='411126'&&r.KJS==='100');
      const expectedPayment=String(payments.reduce((sum,r)=>sum+(isReference?r.Amount:displayedLedgerAmount(r.Jumlah)),0));
      const paymentRow=raw.find(row=>row.includes(subtotal)),monthPath='bukubesar/'+year+'-01.json';
      assert.deepEqual(amounts(paymentRow),[expectedPayment]);
      assert.ok(paymentRow.includes(monthPath));
      assert.match(paymentRow,new RegExp(payments.length+' pembayaran aktif KAP 411126 KJS 100.*0 dari 12 masa terkonfirmasi lengkap'));
      for(const value of [title,subtotal,expectedPayment,monthPath])assert.ok(body.includes(value));
      assert.ok(decodeText(word.zip.get('word/_rels/document.xml.rels').data).includes(encodeURIComponent(excel.file)+'#KKA_L8_1'));
      const figures=[...excel.zip].filter(([name])=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name))
        .map(([,file])=>decodeText(file.data)).find(xml=>xml.includes('Pembayaran tercatat dalam 12 bulan sampai tanggal paket')&&xml.includes('Buka rincian L-13'));
      const rows=figures.match(/<row\b[^>]*>[\s\S]*?<\/row>/g);
      const balanceLabels=['Aset lancar','Utang lancar','Modal kerja','Aset tidak lancar'];
      let balances=balanceLabels.map(()=>[]);
      if(isReference&&year==='2025'){
        const annual=indexed.forms.filter(form=>form.type==='BADAN'&&form.period===year).sort((a,b)=>b.version-a.version)[0];
        const {L1aAssets:assets,L1aLiabilitiesAndEquity:liabilities}=rowsOf(annual.parts.get('induk'))[0].L1aFormData;
        const sumAccounts=(side,first,last)=>Object.entries(side).filter(([key,value])=>key>=first&&key<=last&&Number.isFinite(value))
          .reduce((sum,[,value])=>sum+value,0);
        const current=sumAccounts(assets,'AC1101','AC1499'),fixed=sumAccounts(assets,'AC1501','AC1698');
        const liability=sumAccounts(liabilities,'AC2102','AC2228');
        assert.equal(current+fixed,assets.AC1700);
        assert.equal(liability,liabilities.AC2999);
        balances=[current,liability,current-liability,fixed].map(value=>[String(value)]);
        assert.match(body,/L1aAssets.*rekonsiliasi AC1700/);
        assert.match(body,/L1aLiabilitiesAndEquity.*rekonsiliasi AC2999/);
        assert.ok(decodeText(word.zip.get('word/_rels/document.xml.rels').data).includes(encodeURIComponent(excel.file)+'#KKA_L13_5_3'));
      }
      for(const [i,label] of balanceLabels.entries())assert.deepEqual(amounts(rows.find(row=>row.includes('>'+label+'<'))),balances[i],year+' '+label);
      const cashflow=rows.find(row=>row.includes('>Perkiraan arus kas operasi<'));
      if(isReference&&year==='2024'){
        const [prior,annual]=['2023','2024'].map(y=>company(indexed,y));
        const inventory=statement=>statement.assets.AC1402+statement.assets.AC1403+statement.assets.AC1404;
        assert.deepEqual([inventory(prior),inventory(annual)],[0,0]);
        const receivable=statement=>statement.assets.AC1122+statement.assets.AC1123;
        const payable=statement=>statement.liabilities.AC2102+statement.liabilities.AC2103;
        const expected=annual.body.L1bFormData.L1bTreeTotalRow.Amount-annual.main.IncomeTaxInAYear+annual.accounts.get('5314').Amount
          +receivable(prior)-receivable(annual)+inventory(prior)-inventory(annual)+payable(annual)-payable(prior);
        assert.deepEqual(amounts(cashflow),[String(expected)]);
      }else assert.deepEqual(amounts(cashflow),[]);
      if(year==='2025'){
        if(isReference){
          const [,id]=book.match(/<sheet name="Tabel 4\.2\. [^"]*" sheetId="(\d+)"/);
          const ratioXml=decodeText(excel.zip.get('xl/worksheets/sheet'+id+'.xml').data);
          const receivable=ratioXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g).find(row=>row.includes('>Umur piutang usaha<'));
          assert.deepEqual(amounts(receivable).map(value=>Math.round(Number(value))),[5,8]);
          assert.match(body,/AC1123 kosong pada sumber.*rekonsiliasi AC1700/);
        }
        const full=rows.find(row=>row.includes('Pembayaran tercatat dalam 12 bulan sampai tanggal paket'));
        const partial=rows.find(row=>row.includes('Subtotal pembayaran teramati dalam 12 bulan'));
        const count=isReference?'1513 transaksi pembayaran unik':'354 baris pembayaran dari kolom tampilan';
        assert.deepEqual(amounts(full),[]);
        assert.equal(amounts(partial).length,1);
        assert.ok(partial.includes(count)&&body.includes(count));
        if(!isReference)assert.match(partial,/0 dari 13 bulan kalender terkonfirmasi/);
      }
      if(isReference){
        const label='Bukti PPh 22/23 yang terbaca dari laporan BPPU';
        const path='bukti-potong-lawan/'+year+'/BPPU.json';
        const slips=source.entries.find(e=>e.path===path).pages.flatMap(page=>page.Payload.Data);
        const expected=slips.length?[String(slips.reduce((sum,row)=>sum+row.IncomeTax,0))]:[];
        const row=raw.find(row=>row.includes(label));
        assert.ok(row.includes(path));
        assert.deepEqual(amounts(row),expected);
        assert.match(row,/Cakupan laporan belum terkonfirmasi/);
        for(const value of [label,path,...expected])assert.ok(body.includes(value));
      }
    }
    console.log('KKA L-8 '+(isReference?'acuan':'pembanding')+': subtotal PPh 25, cakupan, dan rujukan Word–Excel 2023–2025 terverifikasi.');
    if(zip===process.env.CORETAX_PROFILE_PARTIAL_ZIP){
      const partialLabel='Penerima unik PPh 21 pada masa yang terbaca (orang)';
      const table=panel.getByRole('table',{name:/Tabel 4\.1/});
      const partial=table.getByRole('row').filter({hasText:partialLabel});
      await partial.waitFor();
      const columns=await table.locator('thead th').allTextContents();
      const cells=await partial.getByRole('cell').allTextContents();
      assert.deepEqual(['2024','2025','Selisih','Perubahan (%)'].map(column=>cells[columns.indexOf(column)]),['—','619','—','—']);
      const rows=sheets.filter(xml=>xml.includes(partialLabel)).map(xml=>xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g)
        .find(row=>row.includes(partialLabel)));
      assert.equal(rows.length,2);
      for(const row of rows){
        assert.match(row,/<v>619<\/v>/);
        assert.match(row,/8\/12 masa.*l1a\.json/);
        assert.doesNotMatch(row,/<c r="[DE]\d+"[^>]*>(?:(?!<\/c>)[\s\S])*<f\b/);
      }
    }
  }
  assert.deepEqual(errors,[]);console.log('KKA AR: tautan Word–Excel, lingkup, penelaahan TI/KKA, pemulihan sesi, pokok nol dan nominal kosong lulus.');
}finally{await browser?.close();await rm(profile,{recursive:true,force:true});}
