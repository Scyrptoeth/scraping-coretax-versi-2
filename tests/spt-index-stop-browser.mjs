import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {home,list,origin,wp,launchHomeFixture} from './scraper-home-fixture.mjs';

const {ctx,routes,blocked,close}=await launchHomeFixture();
try{
  const original=routes.get(list),rows=original.match(/<tbody>(.*)<\/tbody>/s)[1].match(/<tr>.*?<\/tr>/gs);
  rows.push(rows[1].replaceAll('INDEX-FEB','INDEX-MAR').replace('Februari 2025','Maret 2025'));
  function directory(mode,records=rows){
    const table=original.replace(/<tbody>.*?<\/tbody>/s,'<tbody>'+records[0]+'</tbody>')
      .replace(/<button aria-label="Halaman pertama"[^>]*>[^<]*<\/button>/,'')
      .replace('1 sampai 2 dari 2 baris','1 sampai 1 dari '+records.length+' baris');
    if(mode==='unavailable')return table.replace(/<button aria-label="Halaman berikutnya"[^>]*>[^<]*<\/button>/,'');
    return table+'<script>'+
      'let page=0;const rows='+JSON.stringify(records).replaceAll('<','\\u003c')+';'+
      'const button=document.querySelector(\'[aria-label="Halaman berikutnya"]\');'+
      'button.disabled=false;button.onclick=()=>{page++;if(page==='+(mode==='first-loading'?1:mode==='loading'?2:0)+'){' +
      'document.querySelector(".p-datatable").setAttribute("aria-busy","true");return;}'+
      'document.querySelector("tbody").innerHTML=rows[page];'+
      'document.querySelector(".p-paginator-current").textContent="Menampilkan "+(page+1)+" sampai "+(page+1)+" dari "+rows.length+" baris";'+
      'button.disabled=page===rows.length-1;};</script>';
  }
  const profile=origin+'/registration/id-ID/general-information/'+list.split('/').at(-1);
  const withProfile=table=>table.replace('</ul>','<li><a href="'+profile+'">Informasi Umum Wajib Pajak</a></li></ul>');
  const amendment=rows[1].replaceAll('INDEX-FEB','INDEX-FEB-P1').replace('Normal','Pembetulan 1');
  routes.set(profile,'<dl><dt>NPWP</dt><dd>'+wp+'</dd><dt>Nama Wajib Pajak</dt><dd>Badan simulasi</dd></dl>');
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const source=await ctx.newPage();
  await source.goto(home);
  for(const mode of ['preview','first-stop','stop','unavailable','refresh','timeout']){
    const preview=mode==='preview',refresh=mode==='refresh',timeout=mode==='timeout';
    const unavailable=mode==='unavailable',firstStop=mode==='first-stop',automatic=unavailable||refresh||timeout;
    routes.set(list,directory(refresh?'all':unavailable?'unavailable':firstStop?'first-loading':'loading'));
    const ui=await ctx.newPage();
    await ui.goto(new URL('/app.html',worker.url()).href);
    if(timeout)await ui.clock.install();
    await ui.locator('#ids').fill(wp);
    await ui.locator('#officer').fill('Penguji simulasi');
    await ui.locator('#year-start').selectOption('2025');
    await ui.locator('#year-end').selectOption('2025');
    await ui.locator('#month-start').selectOption('01');
    await ui.locator('#month-end').selectOption('03');
    const sources=refresh?['sptdaftar','info']:['sptdaftar'];
    for(const sourceBox of await ui.locator('#sources input').all())await sourceBox.setChecked(sources.includes(await sourceBox.inputValue()));
    await ui.locator('#consent').check();
    const resume=ui.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true}),status=ui.locator('#status');
    const spawned=[];
    const observe=page=>spawned.push(page);
    ctx.on('page',observe);
    const launch=ui.locator(preview?'#preview':'#start');
    await launch.click();
    if(automatic){
      if(timeout){
        const waiting=status.getByText(/Sisa batas tunggu/);
        await waiting.waitFor();
        await ui.clock.fastForward(121000);
        await ui.locator('#log').getByText(/Mencoba ulang sekali/).waitFor();
        await waiting.waitFor();
        await ui.clock.fastForward(121000);
      }
      await status.getByText(/(?:Hasil sebagian tersimpan|Tarikan selesai) untuk NPWP/).waitFor({timeout:18000});
      assert.match(await status.innerText(),/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/);
    }else{
      await source.locator('.p-datatable[aria-busy=true]').waitFor({timeout:10000}).catch(async error=>{
        throw Error([source.url(),await ui.locator('#preview-read-status').innerText(),await ui.locator('#log').innerText()].join('\n'),{cause:error});
      });
      await ui.locator(preview?'#preview-read-status':'#status').getByText(/Sisa batas tunggu/).waitFor({timeout:5000});
      if(mode==='stop'){
        await ui.locator('#pause').click();
        const paused=await status.innerText();
        assert.match(paused,/Tarikan dijeda/);
        await ui.waitForTimeout(2250);
        assert.equal(await status.innerText(),paused);
        assert.match(await ui.locator('#pause').innerText(),/Lanjutkan/);
        await ui.locator('#pause').click();
        await status.getByText(/Sisa batas tunggu/).waitFor({timeout:5000});
      }
      const stop=ui.locator(preview?'#preview-read-actions button:last-child':'#stop');
      await stop.click();
      await ui.waitForFunction(id=>!document.getElementById(id).disabled,preview?'preview':'start',{timeout:4000});
    }
    assert.equal(source.url(),home);
    if(preview){
      await ui.locator('#preview-box').getByText(/2 halaman daftar dan 2 baris sumber terbaca/).waitFor();
      await ui.getByRole('button',{name:'Kemas isi antrean',exact:true}).click();
    }else if(!automatic)await ui.getByRole('button',{name:'Simpan hasil sementara',exact:true}).click();
    async function downloadIndex(){
      await ui.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
      const [download]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
      const pkg=await readPackage(await readFile(await download.path()));
      assert.equal(pkg.report.valid,true);
      const entry=pkg.entries.find(entry=>entry.path==='spt/daftar.json');
      return {rows:entry.pages.flatMap(p=>p.Payload.Data.map(row=>row['ID SPT'])),
        revisions:entry.pages.flatMap(p=>p.Payload.Data.map(row=>row['Model SPT'])),
        coverage:pkg.manifest.cek.find(check=>check.kode==='DAFTAR-SPT-PRATINJAU').pesan,
        attempts:pkg.manifest.eksekusi?.pembacaanCoretax.map(attempt=>attempt.status),
        latestDuration:pkg.manifest.eksekusi?.pembacaanCoretax.at(-1).durasiMs,
        notes:pkg.manifest.cek.map(check=>check.pesan),sources:pkg.entries.map(e=>e.cap.sumber),
        morePages:entry.cap.halamanSumber.at(-1).pencocokan.morePagesAvailable===true};
    }
    const partial=await downloadIndex();
    assert.deepEqual(partial.rows,refresh?['INDEX-JAN','INDEX-FEB','INDEX-MAR']:
      unavailable||firstStop?['INDEX-JAN']:['INDEX-JAN','INDEX-FEB']);
    if(automatic){
      assert.match(partial.coverage,refresh?/Awal dan akhir tampilan terkonfirmasi/:/Total pada tampilan sumber 3 baris.*Cakupan sebagian/);
      assert.equal(partial.morePages,!refresh);
      assert.deepEqual(partial.attempts,['Sebagian']);
      if(timeout){
        assert.match(partial.coverage,/Coretax belum selesai memuat daftar SPT dalam 2 menit/);
        assert.ok(partial.latestDuration>=240000&&partial.latestDuration<265000);
      }
      await ui.getByRole('button',{name:'Akhiri antrean',exact:true}).waitFor();
      if(unavailable){
        await ui.reload();
        await ui.getByRole('button',{name:'Muat penugasan tersimpan',exact:true}).click();
        await ui.locator('#consent').check();
      }
    }else assert.match(partial.coverage,/Cakupan sebagian\. Pembacaan dihentikan\./);
    if(!preview){
      if(refresh){
        assert.ok(!partial.sources.includes('info'));
        routes.set(list,withProfile(directory('unavailable')));
        await resume.click();
        await ui.locator('#stop').waitFor();
        await ui.waitForFunction(()=>document.querySelector('#stop').hidden,undefined,{timeout:18000});
        assert.match(await status.innerText(),/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/);
        const retained=await downloadIndex();
        assert.deepEqual(retained.rows,partial.rows);
        assert.ok(retained.sources.includes('info'));
        assert.deepEqual(retained.attempts,['Sebagian','Sebagian']);
        assert.match(retained.notes.join(' '),/Daftar tersimpan tetap digunakan dan pembetulan baru mungkin belum tercakup/);
      }
      const latest=refresh?[...rows,amendment]:automatic?[...rows.slice(0,2),amendment]:rows;
      const ready=directory('all',latest);
      routes.set(list,refresh?withProfile(ready):ready);
      await resume.click();
      await status.getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:18000});
      const complete=await downloadIndex();
      const originalRows=['INDEX-JAN','INDEX-FEB','INDEX-MAR'];
      const resolved=refresh?[...originalRows,'INDEX-FEB-P1']:automatic?[...originalRows.slice(0,2),'INDEX-FEB-P1']:originalRows;
      assert.deepEqual(complete.rows,resolved);
      assert.match(complete.coverage,/Awal dan akhir tampilan terkonfirmasi\./);
      assert.equal(complete.morePages,false);
      if(automatic){
        assert.deepEqual(complete.attempts,refresh?['Sebagian','Sebagian','Selesai']:['Sebagian','Selesai']);
        assert.deepEqual(complete.revisions,[...Array(resolved.length-1).fill('Normal'),'Pembetulan 1']);
        assert.doesNotMatch(complete.notes.join(' '),/pembetulan baru mungkin belum tercakup/);
        assert.equal(await resume.count(),0);
      }
    }
    assert.equal(spawned.length,0);
    ctx.off('page',observe);
    await ui.close();
  }
  assert.deepEqual(blocked,[]);
  console.log('Halaman daftar terverifikasi tetap tersimpan saat dihentikan atau melewati satu batas tunggu. Lanjutkan menemukan pembetulan baru, dengan nol tab tambahan.');
}finally{await close();}
