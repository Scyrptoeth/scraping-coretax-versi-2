import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {home,launchHomeFixture,origin,wp} from './scraper-home-fixture.mjs';
import {directLookup,directSourceRequests} from '../extension/app-direct-sources.js';
import {planHomeCapture} from '../extension/app-home-plan.js';
import {readPackage} from '../extension/archive/package.js';
import {issuedWithholdingKinds,issuedWithholdingPath} from '../extension/issued-withholding.js';

const sessionKey='cats-angular-clientuser:'+origin+'/identityprovider:cats-angular-client';
const ownerId='00000000-0000-4000-8000-000000000001';
const period='02022025',ownerPage='2025-02';
const plan=planHomeCapture({wp,period:'2025-02 s.d. 2025-02',sources:['bpterbit'],types:[]});
const expected=directSourceRequests(plan,ownerId);
assert.equal(expected.length,issuedWithholdingKinds.length);
assert.ok(expected.every(req=>req.body.TaxPeriod===period&&req.body.WithholderTin===wp));
const calls=[];
let wrongIssuer=false;
const {ctx,close,routes,visited}=await launchHomeFixture();

try{
  routes.set(home,'<button class="tw-profilebtn-wide" title="Profil">'+
    '<span class="tw-profile-text"><span class="tw-profile-npwp">PETUGAS-UJI</span><span class="tw-profile-name">Petugas Uji</span></span>'+
    '<span class="tw-profile-imp-chip">Definitif</span></button><script>sessionStorage.setItem('+JSON.stringify(sessionKey)+','+
    JSON.stringify(JSON.stringify({access_token:'synthetic-session-for-issued-test'}))+');</script>');
  await ctx.route(url=>url.origin===origin&&url.pathname.includes('/api/'),async route=>{
    const path=new URL(route.request().url()).pathname,query=route.request().postDataJSON();
    assert.equal(route.request().method(),'POST');
    if(path===directLookup(wp).path){
      await route.fulfill({json:{IsSuccessful:true,Payload:{IsNotTheSameOrganization:false,TooManyResults:false,
        Taxpayers:[{UniqueIdentificationNumber:wp,AggregateIdentifier:ownerId,IsSelectable:true,Name:'Badan Uji'}]}}});
      return;
    }
    assert.equal(path,issuedWithholdingPath);
    assert.equal(query.WithholderTin,wp);
    assert.equal(query.TaxPeriod,period);
    assert.equal(query.IncomeRecipientTin,undefined);
    const {Rows:size,First:first,WithholdingSlipsType:kind}=query;
    assert.ok([100,10].includes(size)&&issuedWithholdingKinds.includes(kind));
    calls.push({kind,size,first});
    const count={BPPU:115,BPA2:1}[kind]??0;
    const rows=Array.from({length:count},(_,i)=>({
      WitholderTin:wrongIssuer&&kind==='BPA2'?'0000000000000008':wp,
      EmployeeTin:'0000000000000009',TaxPeriodCode:period,FiscalYear:2025,
      WithholdingslipsAggregateIdentifier:'00000000-0000-0000-0000-000000000000',
      WithholdingSlipsNumber:'BUKTI-'+Math.floor(i/2),WithholdingSlipsStatus:i%2?'AMENDED':'NORMAL',
      TaxBase:kind==='BPA2'&&size===10?999:1+i,IncomeTax:i
    }));
    if(size===10)rows.reverse();
    await route.fulfill({json:{IsSuccessful:true,Payload:{Data:rows.slice(first,first+size),TotalRecords:first+size}}});
  });
  const source=await ctx.newPage();await source.goto(home);
  let navigations=0;source.on('framenavigated',frame=>{if(frame===source.mainFrame())navigations++;});
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);
  await app.locator('#next').click();
  await app.locator('#year-start').selectOption('2025');await app.locator('#year-end').selectOption('2025');
  await app.locator('#month-start').selectOption('02');await app.locator('#month-end').selectOption('02');
  await app.locator('#sources input').evaluateAll(inputs=>inputs.forEach(input=>{
    if(input.checked!==(input.value==='bpterbit'))input.click();
  }));
  await app.locator('[data-step="3"]').click();
  await app.locator('#consent').check();
  assert.equal(await app.getByRole('button',{name:'Tarik lewat halaman Coretax',exact:true}).isEnabled(),false);
  await app.getByRole('button',{name:'Mulai tarik',exact:true}).click();
  await app.getByText(/Hasil sebagian tersimpan untuk NPWP/).first().waitFor({timeout:120000});
  await app.locator('#view-result').click();
  await app.getByRole('button',{name:'Unduh paket',exact:true}).click();
  const [download]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const result=await readPackage(await readFile(await download.path()));
  assert.equal(result.report.valid,true);
  assert.deepEqual(result.manifest.opsi.sumber,['bpterbit']);
  assert.equal(result.entries.length,9);
  const file=kind=>result.entries.find(entry=>entry.path==='bukti-potong-terbit/'+ownerPage+'/'+kind+'.json');
  const regular=file('BPPU');
  assert.equal(regular.cap.lengkap,true);
  assert.equal(regular.cap.baris,115);
  assert.equal(regular.cap.konteks.masa,2);
  const evidence=regular.cap.buktiCakupanBuktiPotongTerbit;
  assert.deepEqual(evidence.awalHalaman,[0,100,115]);
  assert.equal(evidence.pembanding.at(-1).baris,0);
  assert.equal(evidence.pembanding.at(-1).awal,115);
  assert.equal(file('BPNR').cap.lengkap,true);
  assert.equal(file('BPNR').cap.total,0);
  assert.equal(file('BPA2').cap.lengkap,false);
  assert.equal(file('BPA2').cap.baris,1);
  assert.match(file('BPA2').cap.catatan[0],/ukuran halaman pembanding/);
  assert.equal(calls.filter(call=>call.kind==='BPA2'&&call.size===100&&call.first===0).length,2);
  assert.equal(navigations,0);
  assert.deepEqual(visited.filter(url=>!url.endsWith('/favicon.ico')),[home]);
  wrongIssuer=true;
  await app.locator('.top-nav [data-page="capture"]').click();
  await app.getByRole('button',{name:/^Lanjutkan NPWP/}).click();
  await app.getByText(/NPWP pemotong atau masa pada bukti terbitan berbeda/).first().waitFor();
  assert.equal(navigations,0);
  console.log('PASS: issued scope, paging, independent comparison, confirmed zero, distinct statuses and wrong-issuer stop.');
}finally{await close();}
