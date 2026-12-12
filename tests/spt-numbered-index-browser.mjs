import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {launchHomeFixture,home,list,origin,wp} from './scraper-home-fixture.mjs';

const fixture=await launchHomeFixture();
try{
  const {ctx,routes,blocked}=fixture;
  const detail=origin+'/returnsheets/id-ID/simulasi-nomor/target?view=true';
  const target='TARGET-UJI';
  const pages=Array.from({length:6},(_,index)=>Array.from({length:index===5?1:2},(_,offset)=>{
    const selected=index===2&&offset===0;
    const id=selected?target:`HISTORI-${index}-${offset}`;
    const cells=['PPN','SPT Masa PPN',selected?'Januari 2025':'Desember 2024','Normal','Dilaporkan',id,'BPE-'+id];
    const action=selected?`<button id="ViewButton" type="button" onclick="location.href='${detail}'">Lihat SPT</button>`:'';
    return '<tr><td>'+action+'</td>'+cells.map(x=>`<td>${x}</td>`).join('')+'</tr>';
  }).join(''));
  const first=routes.get(list).split('<tbody>')[0];
  routes.set(list,first+'<tbody></tbody></table><div class="p-paginator">'+
    '<button id="firstPage" aria-label="Halaman pertama" onclick="go(1,\'first\')">«</button>'+
    pages.map((_,i)=>`<button type="button" class="p-paginator-page" aria-label="Halaman ${i+1}" data-number="${i+1}" onclick="go(${i+1},'page')">${i+1}</button>`).join('')+
    '<button class="p-paginator-page" aria-label="Hapus" onclick="sessionStorage.bad=true">3</button>'+
    '<span class="p-paginator-current" id="range"></span>'+
    '<button id="nextPage" aria-label="Halaman berikutnya" onclick="go(page+1,\'next\')">›</button></div></div>'+
    `<script>const pages=${JSON.stringify(pages).replaceAll('<','\\u003c')};let page=Number(sessionStorage.getItem('page')||1);`+
    'function paint(){firstPage.disabled=page===1;nextPage.disabled=page===6;'+
    'for(const b of document.querySelectorAll("[data-number]"))b.setAttribute("aria-current",Number(b.dataset.number)===page?"page":"false");'+
    'range.textContent="Menampilkan "+(page*2-1)+" sampai "+Math.min(page*2,11)+" dari 11 baris";}'+
    'function rows(){document.querySelector("tbody").innerHTML=pages[page-1]}'+
    'function go(next,mode){page=next;sessionStorage.page=page;'+
    'const history=JSON.parse(sessionStorage.getItem("simMoves")||"[]");history.push(mode+":"+page);sessionStorage.simMoves=JSON.stringify(history);'+
    'paint();setTimeout(rows,430);}paint();rows();</script>');
  const labels={'NPWP Wajib Pajak':wp,'Jenis SPT':'SPT Masa PPN','Masa Pajak':'Januari 2025',
    'Model SPT':'Normal','ID SPT':target,'Nomor Bukti Penerimaan':'BPE-'+target};
  routes.set(detail,'<main><dl>'+Object.entries(labels).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')+
    '</dl><section aria-label="Induk SPT"><dl><dt>Nilai uji</dt><dd>526</dd></dl></section></main>');
  const source=ctx.pages()[0];await source.goto(home);
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=await ctx.newPage();await app.goto(new URL('/app.html',worker.url()).href);
  await app.locator('#ids').fill(wp);await app.locator('#officer').fill('Penguji simulasi');
  for(const field of ['year-start','year-end'])await app.locator('#'+field).selectOption('2025');
  for(const field of ['month-start','month-end'])await app.locator('#'+field).selectOption('01');
  for(const box of await app.locator('#sources input').all())await box.setChecked(['sptdaftar','sptisi'].includes(await box.inputValue()));
  for(const box of await app.locator('#forms input').all())await box.setChecked((await box.inputValue())==='VAT_VATR');
  let addedTabs=0;
  ctx.on('page',()=>addedTabs++);
  await app.locator('#consent').check();await app.locator('#start').click();
  const result=app.getByRole('button',{name:'Unduh paket',exact:true});
  await result.waitFor({timeout:25000}).catch(async error=>{
    throw Error(await app.locator('#status,#log').allTextContents(),{cause:error});
  });
  assert.equal(source.url(),home);
  assert.equal(addedTabs,0);
  assert.deepEqual(await source.evaluate(()=>JSON.parse(sessionStorage.simMoves)),['next:2','next:3','next:4','next:5','next:6','page:3']);
  assert.equal(await source.evaluate(()=>sessionStorage.bad),undefined);
  await result.click();
  const [archive]=await Promise.all([app.waitForEvent('download'),app.locator('#package-dialog button[value=ok]').click()]);
  const pkg=await readPackage(await readFile(await archive.path()));
  assert.ok(pkg.report.valid);
  assert.equal(pkg.manifest.wp.npwp,wp);
  const forms=pkg.entries.filter(entry=>entry.cap.sumber==='sptisi');
  assert.equal(forms.length,1);
  assert.equal(forms[0].cap.konteks.spt.recordId,target);
  assert.deepEqual(forms[0].pages[0].Payload.Data,[{'Nilai uji':'526'}]);
  assert.deepEqual(blocked,[]);
  console.log('The automatic capture found the verified button-only return with one numbered jump.');
}finally{await fixture.close();}
