import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {home,launchHomeFixture,origin,wp} from './scraper-home-fixture.mjs';
import {directLookup,directSourceRequests} from '../extension/app-direct-sources.js';
import {mergeDirectRegistration} from '../extension/app-direct-capture.js';
import {directSptParts} from '../extension/app-direct-spt.js';
import {planHomeCapture} from '../extension/app-home-plan.js';
import {forms} from '../extension/app-data.js';
import {readPackage} from '../extension/archive/package.js';
import {withholdingCoverageVerified} from '../extension/withholding-coverage.js';
import {businessAddressPanel,registrationPanels} from '../extension/registration-panels.js';
import {profileSections} from '../extension/analisis/profile.js';

const taxpayerId='00000000-0000-4000-8000-000000000001';
const firstReturn='00000000-0000-4000-8000-000000000004';
const secondReturn='00000000-0000-4000-8000-000000000005';
const sessionKey='cats-angular-clientuser:'+origin+'/identityprovider:cats-angular-client';
const testSession='synthetic-session-for-local-fixture';
const chosenSources=['info','pihak','bank','flag','jenispajak','alamat','klu','nomorlain','sertel','pbb','login','dokumen',
  'sptdaftar','sptarsip','sptbelum','sptisi','bb','bbtotal','bbsaldo','bplawan'];
const types=forms.map(([code])=>code);
const plan=planHomeCapture({wp,period:'2025-01 s.d. 2025-12',sources:chosenSources,types});
const sources=directSourceRequests(plan,taxpayerId);
const lookup=directLookup(wp);
const versions=[firstReturn,secondReturn].map((RecordId,index)=>({RecordId,TaxpayerAggregateIdentifier:taxpayerId,
  ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:String(index),DateOfReceipt:'2025-02-10'}));
const parts=versions.flatMap(version=>directSptParts('VAT_VATR',version.RecordId,wp,2025));
const makeList=(Data,TotalRecords=Data.length)=>({Data,TotalRecords});
const priorRegisteredPanel=mergeDirectRegistration([{
  source:'jenispajak',directKey:'jenispajak',wp,period:plan.period,
  directRequest:{source:'jenispajak',section:'Registered',payload:{TaxStatusCode:'Registered'}},
  directOutcome:{pages:[{IsSuccessful:true,Payload:makeList([])}],complete:true,total:0}
}],types);
assert.equal(priorRegisteredPanel.cap.lengkap,false);
assert.equal(priorRegisteredPanel.cap.total,null);
assert.equal(priorRegisteredPanel.cap.halamanSumber[0].pencocokan.bacaLangsung.total,0);
assert.equal(priorRegisteredPanel.cap.catatan.length,4);

const calls=[];
let bankAttempts=0;
let authorized=true;
let marchBalance=99;
const {ctx,close,routes,visited,blocked}=await launchHomeFixture();
try {
  routes.set(home,'<button class="tw-profilebtn-wide" title="Profil">'+
    '<span class="tw-profile-text"><span class="tw-profile-npwp">PETUGAS-UJI</span><span class="tw-profile-name">Petugas Uji</span></span>'+
    '<span class="tw-profile-imp-chip">Definitif</span></button><script>sessionStorage.setItem('+JSON.stringify(sessionKey)+','+
    JSON.stringify(JSON.stringify({access_token:testSession})) + ');</script>');
  await ctx.route(url=>url.origin===origin&&url.pathname.includes('/api/'),async route=>{
    const browserRequest=route.request(),body=browserRequest.postDataJSON(),path=new URL(browserRequest.url()).pathname;
    const expected=[lookup,...sources,...parts].find(entry=>entry.path===path&&
      Object.entries(entry.body).every(([key,value])=>key==='First'||key==='Rows'&&
        (['bplawan','jenispajak'].includes(entry.source)&&body.Rows===25||
          (entry.source==='dokumen'||entry.part==='b2')&&body.Rows===50)||isDeepStrictEqual(body[key],value)));
    assert.ok(expected,'Unexpected read path or payload for '+path+': '+JSON.stringify(body));
    assert.equal(browserRequest.method(),'POST');
    assert.equal((await browserRequest.allHeaders()).authorization,'Bearer '+testSession);
    calls.push({path,body,source:expected.source});
    if(!authorized){await route.fulfill({status:403,json:{IsSuccessful:false}});return;}
    let Payload;
    switch(expected.source){
      case 'bank':
        if(++bankAttempts===1){await route.fulfill({status:503,json:{IsSuccessful:false}});return;}
        Payload=makeList([{BankAccountNumber:'001'}]);break;
      case 'info':Payload={GeneralInformation:{UniqueIdentificationNumber:wp,AggregateIdentifier:taxpayerId,Name:'Badan Uji'}};break;
      case 'alamat': {
        const business=body.TypeOfAddress==='BUSINESS';
        Payload=makeList(Array.from({length:business?4:1},(_,i)=>({RecordId:'alamat-'+i,
          AggregateIdentifier:taxpayerId,TypeOfAddress:i?'BUSINESS':'MAIN',BranchId:'TKU-'+i})));
        break;
      }
      case 'jenispajak': {
        const {TaxStatusCode:status,First,Rows}=body;
        const count={Pending:10,Registered:11}[status]??0;
        const rows=Array.from({length:count},(_,i)=>({RecordId:status+'-'+i,TaxStatusCode:status,TaxTypeCode:'UJI-'+i}));
        Payload=makeList(rows.slice(First,First+Rows),count);
        break;
      }
      case 'dokumen': {
        const documents=Array.from({length:103},(_,i)=>({RecordId:'dokumen-'+i,
          UniqueIdentificationNumber:wp,TaxpayerAggregateIdentifier:taxpayerId,DocumentTitle:'Dokumen uji'}));
        const records=body.Rows===100?[...documents,...documents.slice(0,5)]:documents.slice().reverse();
        Payload=makeList(records.slice(body.First,body.First+body.Rows),body.First===0?body.Rows:3);
        break;
      }
      case 'sptdaftar':case 'sptarsip':Payload=makeList(versions);break;
      case 'bb': {
        const rows=[{TaxpayerTIN:wp,TaxpayerAggregateIdentifier:taxpayerId,PeriodCode:expected.periodCode,
          RecordId:expected.periodCode,Amount:100,AmountLeft:0,CurrencyCode:'IDR',AccountingTypeCode:'Payment',IsCancelled:false}];
        const needsTotals=['02022025','03032025'].includes(expected.periodCode);
        Payload=needsTotals?makeList(body.First?[]:rows,100):makeList(rows);
        break;
      }
      case 'bbtotal':
        Payload=[{Key:'Filtered',Debit:0,Credit:100,DebitLeft:0,CreditLeft:0,Balance:expected.periodCode==='03032025'?marchBalance:100}];
        break;
      case 'bplawan': {
        const {First:first,Rows:size}=body;
        const count={BPPU:73,BP26:2,BPCY:2}[expected.kind]??0;
        const rows=Array.from({length:count},(_,index)=>({EmployeeTin:wp,WitholderTin:'0000000000000004',
          TaxPeriodCode:'01012025',WithholdingSlipsNumber:'UJI-'+index,WithholdingSlipsStatus:'NORMAL',
          IncomeTax:expected.kind==='BPCY'&&size===25?2:1}));
        const page=rows.slice(first,first+size);
        Payload=makeList(page,expected.kind==='BP21'?10000:first+size+(page.length===size?1:0));
        break;
      }
      default:
        if(expected===lookup)Payload={IsNotTheSameOrganization:false,TooManyResults:false,
          Taxpayers:[{UniqueIdentificationNumber:wp,AggregateIdentifier:taxpayerId,IsSelectable:true,Name:'Badan Uji'}]};
        else if(expected.part==='induk')Payload={TIN:wp,PeriodCode:'01012025',MainFormData:{}};
        else if(expected.part==='b2'){
          const second=body.ReturnSheetRecordId===secondReturn;
          const rows=Array.from({length:second?87:100},(_,i)=>({RecordId:'b2-'+i,
            TaxBase:second&&body.Rows===50&&i===86?20:10,ReturnSheetRecordId:body.ReturnSheetRecordId}));
          Payload=makeList(rows.slice(body.First,body.First+body.Rows),second?86:100);
        }
        else Payload=expected.paged?makeList([]):{Message:'Informasi simulasi'};
    }
    await route.fulfill({json:{IsSuccessful:true,Payload}});
  });

  const source=await ctx.newPage();await source.goto(home);
  let navigations=0;source.on('framenavigated',frame=>{if(frame===source.mainFrame())navigations++;});
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);
  await app.locator('#next').click();
  await app.locator('#year-start').selectOption('2025');await app.locator('#year-end').selectOption('2025');
  assert.equal(await app.locator('#sources input[value=tabelumum]').isChecked(),false);
  await app.locator('#sources input').evaluateAll((inputs,codes)=>inputs.forEach(input=>{
    if(input.checked!==codes.includes(input.value))input.click();
  }),chosenSources);
  await app.locator('[data-step="3"]').click();
  await app.locator('#consent').check();
  const start=app.getByRole('button',{name:'Mulai tarik',exact:true});
  assert.equal(await start.evaluate(button=>button.classList.contains('primary')),true);
  assert.equal(await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).isEnabled(),true);
  await start.click();
  await app.getByText(/Hasil sebagian tersimpan untuk NPWP/).first().waitFor({timeout:120000});
  await app.locator('#view-result').click();
  await app.getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [download]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const result=await readPackage(await readFile(await download.path()));
  assert.equal(result.report.valid,true);
  assert.equal(result.manifest.wp.npwp,wp);
  assert.equal(result.manifest.opsi.sumber.length,20);
  assert.equal(result.manifest.opsi.jenisSpt.length,6);
  assert.equal(new Set(result.entries.map(entry=>entry.cap.sumber)).size,20);
  assert.equal(result.entries.filter(entry=>entry.cap.sumber==='sptisi').length,16);
  assert.equal(result.entries.filter(entry=>entry.cap.sumber==='bb').length,13);
  const address=result.entries.find(entry=>entry.path==='profil/alamat.json');
  assert.equal(address.cap.total,5);
  assert.equal(address.cap.lengkap,true);
  assert.deepEqual(address.cap.halamanSumber.map(page=>page.pencocokan.bacaLangsung.bagian),registrationPanels('alamat'));
  const tax=result.entries.find(entry=>entry.path==='profil/jenis-pajak.json');
  assert.equal(tax.cap.total,21);
  assert.equal(tax.cap.lengkap,true);
  const expectedTaxTotals=[10,10,11,11,0,0,0];
  assert.deepEqual(tax.cap.halamanSumber.map(page=>page.pencocokan.bacaLangsung.total),expectedTaxTotals);
  assert.deepEqual(tax.cap.halamanSumber.map(page=>page.payload.First),[0,10,0,10,0,0,0]);
  assert.equal(tax.cap.halamanSumber[0].pencocokan.bacaLangsung.buktiCakupanHalaman.ukuranPembanding,25);
  assert.deepEqual(tax.pages.slice(-3).map(page=>page.Payload),expectedTaxTotals.slice(-3).map(()=>makeList([])));
  assert.deepEqual(calls.filter(call=>call.source==='jenispajak').map(call=>[call.body.TaxStatusCode,call.body.Rows,call.body.First]),
    [['Pending',10,0],['Pending',10,10],['Pending',25,0],['Pending',25,10],['Registered',10,0],
      ['Registered',10,10],['Rejected',10,0],['Withdrawn',10,0],['Deregistered',10,0]]);
  const b2=result.entries.filter(entry=>entry.path.endsWith('/b2.json'));
  const completeB2=b2.find(entry=>entry.cap.konteks.spt.recordId===firstReturn);
  const partialB2=b2.find(entry=>entry.cap.konteks.spt.recordId===secondReturn);
  assert.equal(completeB2.cap.lengkap,true);
  assert.equal(completeB2.cap.total,100);
  assert.deepEqual(completeB2.cap.buktiCakupanHalaman.pembanding.map(page=>page.awal),[0,50,100]);
  assert.equal(partialB2.cap.lengkap,false);
  assert.equal(partialB2.cap.baris,87);
  assert.match(partialB2.cap.catatan[0],/halaman pembanding belum terkonfirmasi/);
  const profile=profileSections({...result,forms:[]});
  assert.equal(profile.find(section=>section.id==='cabang').rows.length,4);
  assert.equal(profile.find(section=>section.id==='alamat').rows.length,5);
  assert.equal(profile.find(section=>section.id==='cabang').rows[0]['Bagian sumber'],businessAddressPanel);
  assert.equal(profile[0].blocks.flatMap(block=>block.rows).find(row=>row.Isian==='Jenis pajak terdaftar').Nilai,11);
  assert.equal(profile.find(section=>section.id==='identitas').blocks.find(block=>block.title==='Dokumen WP di Coretax').rows.length,103);
  const february=result.entries.find(entry=>entry.path==='bukubesar/2025-02.json');
  assert.equal(february.cap.lengkap,true);
  assert.equal(february.cap.total,null);
  assert.deepEqual(february.cap.buktiCakupanBukuBesar.awalHalaman,[0,1]);
  assert.equal(calls.filter(call=>call.source==='bb'&&call.body.Filters[0].Value==='02022025').length,2);
  const march=result.entries.find(entry=>entry.path==='bukubesar/2025-03.json');
  assert.equal(march.cap.lengkap,false);
  assert.match(march.cap.catatan[0],/Saldo terfilter Coretax berbeda/);
  assert.equal(calls.filter(call=>call.source==='bb'&&call.body.Filters[0].Value==='03032025').length,4);
  assert.deepEqual(calls.filter(call=>call.source==='dokumen').map(call=>[call.body.Rows,call.body.First]),
    [[100,0],[100,100],[100,108],[50,0],[50,50],[50,100],[50,103]]);
  assert.equal(bankAttempts,2);
  assert.equal(result.entries.find(entry=>entry.cap.sumber==='sertel').cap.lengkap,true);
  assert.equal(result.entries.find(entry=>entry.cap.sumber==='bplawan'&&entry.cap.konteks.jenis==='BP21').cap.lengkap,false);
  for(const [kind,rows] of [['BPPU',73],['BP26',2],['BPSP',0]]){
    const entry=result.entries.find(item=>item.path==='bukti-potong-lawan/2025/'+kind+'.json');
    assert.equal(entry.cap.baris,rows);
    assert.equal(withholdingCoverageVerified(entry,wp),true);
  }
  assert.equal(result.entries.find(entry=>entry.path==='bukti-potong-lawan/2025/BPCY.json').cap.lengkap,false);
  assert.equal(result.entries.some(entry=>entry.path.endsWith('/NPMP.json')),false);
  assert.ok(result.manifest.cek.some(check=>check.pesan?.includes('NPMP 2025')));
  assert.ok(result.manifest.gagal.some(failure=>failure.path==='bukti-potong-lawan/2025/NPMP.json'&&failure.sumber==='bplawan'));
  assert.deepEqual(calls.filter(call=>call.source==='bplawan'&&call.body.WithholdingSlipsType==='BPPU').map(call=>[call.body.Rows,call.body.First]),
    [[50,0],[50,50],[50,73],[25,0],[25,50],[25,73]]);
  assert.equal(result.entries.find(entry=>entry.cap.sumber==='dokumen').cap.baris,108);
  const documents=result.entries.find(entry=>entry.cap.sumber==='dokumen');
  assert.equal(documents.cap.lengkap,true);
  assert.deepEqual(documents.cap.buktiCakupanDokumen.awalHalaman,[0,100,108]);
  assert.equal(documents.cap.buktiCakupanDokumen.rekamanUnik,103);
  assert.equal(documents.cap.buktiCakupanDokumen.salinanIdentik,5);
  assert.ok(result.manifest.cek.some(check=>check.kode==='TARIKAN-SEBAGIAN'));
  assert.ok(!JSON.stringify(result).includes(testSession));
  await app.locator('.top-nav [data-page="capture"]').click();
  assert.equal(await app.getByRole('button',{name:/^Lanjutkan NPWP/}).count(),1);
  assert.equal(navigations,0);
  assert.deepEqual(visited.filter(url=>!url.endsWith('/favicon.ico')),[home]);
  assert.deepEqual(blocked,[]);

  authorized=false;
  const previous=calls.length;
  await app.getByRole('button',{name:/^Lanjutkan NPWP/}).click();
  await app.getByText(/Sesi Coretax berakhir atau akses baca ditolak/).first().waitFor();
  assert.equal(calls.length,previous+1,'A denied read must stop without retrying');
  assert.equal(navigations,0);

  authorized=true;
  marchBalance=100;
  const resumedAt=calls.length;
  const marchTotal=sources.find(request=>request.source==='bbtotal'&&request.periodCode==='03032025');
  const freshMarchTotal=source.waitForResponse(response=>new URL(response.url()).pathname===marchTotal.path&&
    response.request().postDataJSON()?.Filters?.[0]?.Value==='03032025'&&response.ok());
  await app.getByRole('button',{name:/^Lanjutkan NPWP/}).click();
  await freshMarchTotal;
  const marchTotals=calls.slice(resumedAt).filter(call=>call.source==='bbtotal'&&call.body.Filters[0].Value==='03032025');
  assert.equal(marchTotals.length,1,'Resuming an incomplete month must refresh its comparison total');
  assert.equal(navigations,0);
  console.log('PASS: 20 sources, six types, two SPT versions, pagination, one retry, partial ZIP and access stop without Coretax page navigation.');
}finally{await close();}
