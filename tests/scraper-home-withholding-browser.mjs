import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {home,wp,other,origin,launchHomeFixture} from './scraper-home-fixture.mjs';
import {title,url,menu,report} from './scraper-home-withholding-fixture.mjs';

const {ctx,routes,pendingResources,visited,close}=await launchHomeFixture();
try{
  routes.set(home,routes.get(home)+menu);
  routes.set(url,report);
  const source=await ctx.newPage();await source.goto(home);
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  const probe=await ctx.newPage();await probe.goto(url);
  assert.equal(await probe.locator('table').count(),0);
  const prepare=()=>app.evaluate(async({url,wp,heading})=>{
    const {withholdingReportScreen}=await import('./app-home-withholding.js');
    const [tab]=await chrome.tabs.query({url});
    const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:withholdingReportScreen,
      args:[{step:'prepare',url,wp,year:'2025',kind:'BPPU',label:'BPPU',heading}]});
    return frame.result;
  },{url,wp,heading:title});
  const yearInput=probe.locator('input[placeholder="Pilih Tahun Pajak"]');
  await yearInput.evaluate(el=>el.hidden=true);
  assert.match((await prepare()).waiting,/Isian tahun pajak/);
  await yearInput.evaluate(el=>el.hidden=false);
  await prepare();
  assert.equal(await probe.locator('#NpwpPenerimaPenghasilan').inputValue(),wp);
  const setup=report.split('go.onclick=')[0];
  const cases=[
    ['new synchronous table','go.onclick=()=>{mount();show(1);}',true],
    ['synchronous replacement','mount();go.onclick=()=>show(1);',true],
    ['synchronous table replacement','mount();go.onclick=()=>{document.querySelector(".p-datatable").remove();mount();show(1);}',true],
    ['update existing row','mount();show(1);go.onclick=()=>{body.rows[0].cells[3].textContent="BUKTI-BARU";}',true],
    ['unchanged existing row','mount();show(1);go.onclick=()=>{};',false],
    ['unchanged empty placeholder','go.onclick=()=>mount();',false],
    ['refreshed empty result','mount();go.onclick=()=>{body.innerHTML=body.innerHTML;}',true]
  ];
  for(const [name,action,verified] of cases){
    routes.set(url,setup+action+'</script>');
    await probe.reload();
    let searched=false;
    for(let attempt=0;attempt<12&&!searched;attempt++)searched=Boolean((await prepare())?.searched);
    assert.equal(searched,true,name);
    const check=await app.evaluate(async({url,wp,heading})=>{
      const {withholdingReportScreen}=await import('./app-home-withholding.js');
      const [tab]=await chrome.tabs.query({url});
      return (await chrome.scripting.executeScript({target:{tabId:tab.id},func:withholdingReportScreen,
        args:[{step:'check',url,wp,year:'2025',kind:'BPPU',label:'BPPU',heading}]}))[0].result;
    },{url,wp,heading:title});
    assert.equal(Boolean(check?.verified),verified,name);
  }
  routes.set(url,report);
  await probe.close();
  const result=await app.evaluate(async({home,wp})=>{
    const {collectHomeWithholding}=await import('./app-home-withholding.js');
    const [homeTab]=await chrome.tabs.query({url:home}),tabs=[],entries=[],stages=[];
    try{
      const result=await collectHomeWithholding({ext:chrome,homeTab,wp,period:'2025-06 s.d. 2025-06',onTab:id=>tabs.push(id),onProgress:event=>stages.push(event),
        enqueue:(info,page)=>entries.push({info,page})});
      return {entries,result,stages};
    }finally{for(const tab of tabs)await chrome.tabs.remove(tab);}
  },{home,wp});
  const byKind=new Map(result.entries.map(e=>[e.info.proof.dariBeranda.buktiPotong.jenis,e]));
  assert.deepEqual([...byKind.keys()].sort(),['BP21','BPA1','BPPU','BPSP'],JSON.stringify(result.result.issues));
  const bppu=byKind.get('BPPU');
  assert.deepEqual(bppu.page.Payload.Data.map(r=>r['Nomor Bukti Pemotongan/Pemungutan']),['BUKTI-1','BUKTI-2']);
  assert.equal(bppu.info.proof.dariBeranda.jumlahHalaman,2);
  assert.equal(bppu.info.proof.dariBeranda.cakupanTahun,'2025');
  assert.equal(byKind.get('BPSP').page.Payload.TotalRecords,0);
  assert.deepEqual(result.stages.filter(s=>s.kind==='BPPU').map(s=>s.stage),['Membuka laporan','Mengisi filter','Menunggu hasil','Membaca hasil']);
  assert.ok(!result.stages.some(s=>s.kind==='BP26'&&s.stage==='Membaca hasil'));
  for(const [kind,note] of [['BP26','diperbarui'],['BPA2','tahun'],['BPCY','Pilihan jenis'],['NPMP','NPWP pemotong']]){
    assert.ok(result.result.issues.some(s=>s.includes(kind+' 2025')&&s.includes(note)),JSON.stringify(result.result.issues));
  }
  const yearInputHtml='<input readonly placeholder="Pilih Tahun Pajak">';
  const otherYearInput=yearInputHtml.replace('Pilih Tahun Pajak','Tahun pada tampilan lain');
  const slowSearch=report.replace('go.onclick=()=>{if(jenis.textContent!=="BPPU")mount();setTimeout(()=>{',
    'go.onclick=()=>{mount();const host=body.closest(".p-datatable");host.setAttribute("aria-busy","true");setTimeout(()=>{host.removeAttribute("aria-busy");')
    .replace('},50);};</script>','},15500);};</script>');
  routes.set(url,slowSearch.replace(yearInputHtml,'<script>document.write(sessionStorage.reportRetry?'+JSON.stringify(yearInputHtml)+
    ':'+JSON.stringify(otherYearInput)+');sessionStorage.reportRetry="1";</script>'));
  const beforeRecovered=visited.length;
  const recovered=await app.evaluate(async({home,wp,bppu})=>{
    const {collectHomeWithholding}=await import('./app-home-withholding.js');
    const [homeTab]=await chrome.tabs.query({url:home}),tabs=[];
    const partial={...bppu.info,page:{Payload:{Data:bppu.page.Payload.Data.slice(0,1)}}};
    partial.proof.morePagesAvailable=true;partial.proof.dariBeranda.rentangUtuh=false;
    const replaced=[],waiting=[],done=Object.assign(Error('Stop after the BPPU attempt'),{code:'STOP'});
    try{
      await collectHomeWithholding({ext:chrome,homeTab,wp,period:partial.period,items:[partial],onTab:id=>tabs.push(id),
        onProgress:event=>{
          if(event.kind!=='BPPU')throw done;
          if(event.stage==='Menunggu hasil'&&event.remainingMs!=null)waiting.push(event.remainingMs);
        },
        enqueue:()=>{throw Error('Unexpected new group');},
        replace:(old,info,page)=>{
          if(old.length===1&&old[0]===partial)replaced.push([info.proof.dariBeranda.rentangUtuh,page.Payload.Data.length]);
          throw done;
        }});
    }catch(error){if(error!==done)throw error;
    }finally{for(const id of tabs)await chrome.tabs.remove(id);}
    return {replaced,waiting};
  },{home,wp,bppu});
  assert.deepEqual(recovered.replaced,[[true,2]]);
  assert.ok(recovered.waiting[0]>100000&&recovered.waiting.at(-1)<110000);
  assert.equal(visited.slice(beforeRecovered).filter(address=>address===url).length,2);
  routes.set(url,report.replace('single(row("'+wp+'","Januari",1))','single(row("'+other+'","Januari",1))'));
  const unsafe=await app.evaluate(async({home,wp,prior})=>{
    const {collectHomeWithholding}=await import('./app-home-withholding.js');
    const {reportSource}=await import('./app-data.js');
    const [homeTab]=await chrome.tabs.query({url:home}),period='2025-06 s.d. 2025-06',tabs=[];
    const items=prior.map(({info,page})=>({...info,page,origin:'Dari beranda Coretax',...reportSource(page)}));
    try{
      await collectHomeWithholding({ext:chrome,homeTab,wp,period,items,onTab:id=>tabs.push(id),enqueue:()=>{throw Error('Unexpected entry');}});
    }catch(error){return error.code;}finally{for(const id of tabs)await chrome.tabs.remove(id);}
  },{home,wp,prior:[bppu,byKind.get('BPSP')]});
  assert.equal(unsafe,'IDENTITY');
  routes.set(url,report.replace('placeholder="Pilih Tahun Pajak"','placeholder="Tahun pada tampilan lain"'));
  const beforeMissing=visited.length;
  const unavailable=await app.evaluate(async({home,wp})=>{
    const {collectHomeWithholding}=await import('./app-home-withholding.js');
    const [homeTab]=await chrome.tabs.query({url:home});
    let reloads=0;
    const ext={scripting:chrome.scripting,tabs:{
      get:id=>chrome.tabs.get(id),update:(id,options)=>chrome.tabs.update(id,options),
      reload:id=>{
        if(++reloads>1)throw Object.assign(Error('Report loaded more than twice'),{code:'STOP'});
        return chrome.tabs.reload(id);
      }
    }};
    return collectHomeWithholding({ext,homeTab,wp,reuseTab:true,period:'2023-01 s.d. 2025-12',
      enqueue:()=>{throw Error('No rows should be saved from an unavailable report');}});
  },{home,wp});
  assert.equal(visited.slice(beforeMissing).filter(address=>address===url).length,2);
  assert.equal(unavailable.added.length,0);
  const blocked=unavailable.issues.filter(issue=>issue.includes('21 pilihan'));
  assert.equal(blocked.length,1,JSON.stringify(unavailable.issues));
  assert.match(blocked[0],/Isian tahun pajak belum dapat ditemukan/);
  assert.equal(unavailable.issues.length,4);
  await source.goto(home);
  const pending=origin+'/simulasi-laporan-tertahan.png';
  pendingResources.add(pending);
  routes.set(url,report+'<img src="'+pending+'">');
  await app.locator('#ids').fill(wp);await app.locator('#officer').fill('Petugas simulasi');
  await app.locator('#year-start').selectOption('2023');
  await app.locator('#year-end').selectOption('2025');
  await app.locator('#month-start').selectOption('01');
  await app.locator('#month-end').selectOption('12');
  for(const el of await app.locator('#sources input').all())await el.setChecked((await el.inputValue())==='bplawan');
  let newTabs=0;
  ctx.on('page',()=>newTabs++);
  const startVisit=visited.length;
  await app.locator('#consent').check();await app.locator('#start').click();
  const download=app.getByRole('button',{name:'Unduh paket',exact:true});
  await download.waitFor({timeout:145000});await download.click();
  const [file]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await file.path()));
  assert.ok(pkg.report.valid);
  const years=[2023,2024,2025];
  const paths=pkg.entries.map(e=>e.path).sort();
  assert.deepEqual(paths,years.flatMap(year=>['BP21','BPA1','BPPU','BPSP'].map(k=>`bukti-potong-lawan/${year}/${k}.json`)));
  for(const year of years){
    const file=kind=>pkg.entries.find(e=>e.path.endsWith(`/${year}/${kind}.json`));
    const positive=file('BPPU'),empty=file('BPSP');
    assert.deepEqual(positive.pages[0].Payload.Data.map(row=>row['Masa Pajak']),['Januari '+year,'Februari '+year]);
    assert.equal(positive.cap.lengkap,true);
    assert.equal(positive.cap.total,2);
    assert.equal(empty.pages[0].Payload.TotalRecords,0);
    assert.equal(empty.cap.lengkap,true);
    assert.equal(empty.cap.total,0);
    assert.ok(pkg.manifest.cek.some(item=>item.pesan?.includes('BP26 '+year)));
    assert.ok(pkg.manifest.cek.some(item=>item.pesan?.includes('BPA2 '+year)&&item.pesan.includes('tahun')));
  }
  assert.equal(newTabs,0);
  assert.ok(visited.slice(startVisit).includes(pending));
  const reportLoads=visited.slice(startVisit).filter(address=>address===url).length;
  assert.equal(reportLoads,6,'A refreshed result for the wrong year is rejected without reloading before the next search.');
  assert.equal(source.url(),home);
  await app.goto(new URL('/analisis/index.html',worker.url()).href);
  await app.locator('#role').selectOption('AR');
  await app.locator('#filePkg').setInputFiles(await file.path());
  await app.getByText('Konsisten · Seluruh sidik jari yang diperiksa cocok.').waitFor();
  await app.getByRole('navigation').getByRole('button',{name:'Profil WP',exact:true}).click();
  await app.getByRole('button',{name:/^Relasi transaksi/}).click();
  const table=app.getByRole('table',{name:'Relasi transaksi'});
  await table.getByRole('cell',{name:other,exact:true}).waitFor();
  await app.getByText('Lihat sumber di Data mentah',{exact:true}).click();
  await app.getByRole('button',{name:'BPPU',exact:true}).first().click();
  await app.getByRole('cell',{name:'BUKTI-2',exact:true}).waitFor();
  console.log('Laporan bukti potong: buka laporan '+reportLoads+' kali untuk 2023–2025, tanpa tab tambahan. Dua halaman per tahun, bukti nol, dan penolakan hasil yang tidak cocok teruji.');
}finally{await close();}
