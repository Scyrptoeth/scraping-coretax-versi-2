import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {home,list,origin,wp,launchHomeFixture} from './scraper-home-fixture.mjs';
import {menu,report,url as reportUrl} from './scraper-home-withholding-fixture.mjs';

const {ctx,routes,blocked,close}=await launchHomeFixture();
try{
  const registration=origin+'/registration/id-ID/',owner=list.split('/').at(-1);
  const profile=registration+'general-information/'+owner,documents=registration+'documents/'+owner;
  routes.set(list,routes.get(list).replace('</ul>',`<li><a href="${profile}">Informasi Umum Wajib Pajak</a></li></ul>`));
  routes.set(profile,`<dl><dt>NPWP</dt><dd>${wp}</dd></dl><a href="${documents}">Dokumen</a>
    <button role="tab" aria-controls="sertifikat" aria-selected="false"
      onclick="this.setAttribute('aria-selected','true');document.getElementById('sertifikat').hidden=false">Sertifikat elektronik</button>
    <section id="sertifikat" role="tabpanel" hidden><table><thead><tr><th>Jenis Sertifikat</th><th>Berlaku dari</th>
    <th>Berlaku sampai</th><th>Status</th></tr></thead><tbody><tr><td colspan="4">Tidak ada data</td></tr></tbody></table></section>`);
  const row=n=>`<tr><td>UJI-${n}</td><td>2025-01-02</td><td>Dokumen simulasi ${n}</td><td>Contoh</td></tr>`;
  function documentPage(hold,{withNext=true}={}){
    const table=`<div class="p-datatable"><table><thead><tr>`+
      ['NOMOR DOKUMEN','TANGGAL DOKUMEN','JUDUL DOKUMEN','JENIS DOKUMEN'].map(text=>`<th>${text}</th>`).join('')+
      `</tr></thead><tbody>${row(1)}</tbody></table><div class="p-paginator">`+
      '<span class="p-paginator-current">Menampilkan 1 sampai 1 dari 2 baris</span>';
    if(!withNext)return table+'</div></div>';
    return table+'<button aria-label="Halaman berikutnya">Berikutnya</button></div></div><script>'+
      'document.querySelector(".p-paginator button").onclick=function(){'+(hold?
        'document.querySelector(".p-datatable").setAttribute("aria-busy","true");':
        `document.querySelector("tbody").innerHTML=${JSON.stringify(row(2))};`+
        'document.querySelector(".p-paginator-current").textContent="Menampilkan 2 sampai 2 dari 2 baris";this.disabled=true;')+
      '};</script>';
  }
  routes.set(documents,documentPage(true));
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const source=await ctx.newPage();await source.goto(home);
  const ui=await ctx.newPage();await ui.goto(new URL('/app.html',worker.url()).href);
  await ui.locator('#ids').fill(wp);
  await ui.locator('#officer').fill('Petugas simulasi');
  await ui.locator('#year-start').selectOption('2025');
  await ui.locator('#year-end').selectOption('2025');
  for(const id of ['month-start','month-end'])await ui.locator('#'+id).selectOption('01');
  async function selectSource(...ids){
    for(const input of await ui.locator('#sources input').all())await input.setChecked(ids.includes(await input.inputValue()));
  }
  await selectSource('dokumen');
  await ui.locator('#consent').check();
  const spawned=[];
  ctx.on('page',page=>spawned.push(page));
  await ui.locator('#start').click();
  await source.locator('.p-datatable[aria-busy=true]').waitFor({timeout:12000});
  await ui.locator('#status').getByText(/1 halaman dan 1 baris terbaca.*Menunggu halaman berikutnya/).waitFor();
  await ui.locator('#stop').click();
  await ui.waitForFunction(()=>document.querySelector('#stop').hidden,undefined,{timeout:4000});
  assert.equal(source.url(),home);
  await ui.locator('#status').getByText(/Kemajuan tersimpan dan dapat dilanjutkan/).waitFor({timeout:4000});
  await ui.getByRole('button',{name:'Simpan hasil sementara',exact:true}).click();
  async function downloadEntry(path,column){
    await ui.getByRole('table',{name:'Tarikan terakhir per WP',exact:true}).getByRole('button',{name:'Unduh paket',exact:true}).click();
    const [download]=await Promise.all([ui.waitForEvent('download'),ui.locator('#package-dialog button[value=ok]').click()]);
    const pkg=await readPackage(await readFile(await download.path()));
    assert.ok(pkg.report.valid);
    const entry=pkg.entries.find(entry=>entry.path===path);
    return {rows:entry.pages.flatMap(page=>page.Payload.Data.map(row=>row[column])),cap:entry.cap,manifest:pkg.manifest};
  }
  const downloadDocuments=()=>downloadEntry('profil/dokumen.json','NOMOR DOKUMEN');
  const partial=await downloadDocuments();
  assert.deepEqual(partial.rows,['UJI-1']);
  assert.equal(partial.cap.lengkap,false);
  assert.match(partial.cap.catatan.join(' '),/Pembacaan dihentikan setelah 1 halaman/);
  routes.set(documents,documentPage(false));
  await ui.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true}).click();
  await ui.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor();
  const complete=await downloadDocuments();
  assert.deepEqual(complete.rows,['UJI-1','UJI-2']);
  assert.equal(complete.cap.lengkap,true);
  assert.doesNotMatch(complete.cap.catatan.join(' '),/Pembacaan dihentikan/);

  routes.set(documents,documentPage(true,{withNext:false}));
  await selectSource('dokumen','sertel');
  await ui.locator('#start').click();
  const resume=ui.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true});
  await ui.locator('#stop').waitFor();
  await ui.waitForFunction(()=>document.querySelector('#stop').hidden,undefined,{timeout:18000});
  await ui.locator('#status').getByText(/(?:Hasil sebagian tersimpan|Tarikan selesai) untuk NPWP/).waitFor({timeout:18000});
  assert.match(await ui.locator('#status').innerText(),/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/);
  await resume.waitFor();
  await ui.getByRole('button',{name:'Akhiri antrean',exact:true}).waitFor();
  const paginated=await downloadDocuments();
  assert.deepEqual(paginated.rows,['UJI-1']);
  assert.equal(paginated.cap.lengkap,false);
  assert.equal(paginated.manifest.eksekusi.pembacaanCoretax.at(-1).status,'Sebagian');
  assert.ok(paginated.manifest.cek.some(check=>check.kode==='SUMBER-TARIKAN'&&/halaman sumber yang belum terbaca/.test(check.pesan)));
  routes.set(documents,documentPage(false));
  await resume.click();
  await ui.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:18000});
  const recovered=await downloadDocuments();
  assert.deepEqual(recovered.rows,['UJI-1','UJI-2']);
  assert.equal(recovered.cap.lengkap,true);
  assert.deepEqual(recovered.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);
  assert.doesNotMatch(recovered.manifest.cek.map(check=>check.pesan).join(' '),/halaman sumber yang belum terbaca/);
  await ui.locator('#log').getByText(/1 sumber lengkap dari tarikan tersimpan dipakai kembali/).waitFor();
  assert.equal(await resume.count(),0);

  const availableReport=report.replace('else if(!jenis.textContent.startsWith("BP 26")){','else{')
    .replace('.replace("Januari "+tahun.value,"Januari "+(Number(tahun.value)-1))','')
    .replace('<div id="opts" role="listbox" hidden>','<div id="opts" role="listbox" hidden><button role="option">BPCY</button>');
  routes.set(home,routes.get(home)+menu);
  routes.set(reportUrl,availableReport.replace('next.onclick=()=>show(2);',
    'next.onclick=()=>next.closest(".p-datatable").setAttribute("aria-busy","true");')
    .replace('go.onclick=()=>{','go.onclick=()=>{mount();const host=body.closest(".p-datatable");host.setAttribute("aria-busy","true");')
    .replace('},50);};</script>','host.removeAttribute("aria-busy");},900);};</script>'));
  await source.reload();
  await selectSource('bplawan');
  await ui.locator('#start').click();
  await ui.locator('#status').getByText(/Bukti potong BPPU 2025.*Menunggu hasil\. Sisa batas tunggu/).waitFor();
  await source.locator('.p-datatable[aria-busy=true]').waitFor({timeout:16000}).catch(async error=>{
    throw Error([source.url(),await ui.locator('#status').innerText(),await ui.locator('#log').innerText()].join('\n'),{cause:error});
  });
  await ui.locator('#status').getByText(/Bukti potong BPPU 2025.*1 halaman dan 1 baris terbaca.*Menunggu halaman berikutnya.*Sisa batas tunggu/).waitFor();
  await ui.locator('#stop').click();
  await ui.waitForFunction(()=>document.querySelector('#stop').hidden,undefined,{timeout:4000});
  assert.equal(source.url(),home);
  await ui.locator('#status').getByText(/Kemajuan tersimpan dan dapat dilanjutkan/).waitFor({timeout:4000});
  await ui.getByRole('button',{name:'Simpan hasil sementara',exact:true}).click();
  await ui.locator('#status').getByText(/berkas sementara disimpan/).waitFor();
  const downloadSlips=()=>downloadEntry('bukti-potong-lawan/2025/BPPU.json','Nomor Bukti Pemotongan/Pemungutan');
  const partialSlips=await downloadSlips();
  assert.deepEqual(partialSlips.rows,['BUKTI-1']);
  assert.equal(partialSlips.cap.lengkap,false);
  assert.match(partialSlips.cap.catatan.join(' '),/Pembacaan dihentikan setelah 1 halaman/);
  const completeReport=availableReport.replace('next.onclick=()=>show(2);',
    'next.onclick=()=>{const host=next.closest(".p-datatable");host.setAttribute("aria-busy","true");'+
    'setTimeout(()=>{show(2);host.removeAttribute("aria-busy");},600);};');
  routes.set(reportUrl,completeReport);
  await ui.getByRole('button',{name:'Lanjutkan NPWP '+wp,exact:true}).click();
  await ui.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:65000});
  const completeSlips=await downloadSlips();
  assert.deepEqual(completeSlips.rows,['BUKTI-1','BUKTI-2']);
  assert.equal(completeSlips.cap.lengkap,true);
  assert.doesNotMatch(completeSlips.cap.catatan.join(' '),/Pembacaan dihentikan/);
  assert.equal(await resume.count(),0);

  routes.set(reportUrl,availableReport.replace('aria-label="Halaman berikutnya" disabled>Berikut</button>',
    'aria-label="Kontrol simulasi" disabled>Kontrol</button>'));
  await ui.locator('#start').click();
  await ui.locator('#stop').waitFor();
  await ui.locator('#status').getByText(/Hasil sebagian tersimpan.*Pilih Lanjutkan NPWP/).waitFor({timeout:45000});
  const missingSlips=await downloadSlips();
  assert.deepEqual(missingSlips.rows,['BUKTI-1']);
  assert.equal(missingSlips.cap.lengkap,false);
  assert.equal(missingSlips.manifest.eksekusi.pembacaanCoretax.at(-1).status,'Sebagian');
  routes.set(reportUrl,completeReport);
  await resume.click();
  await ui.locator('#status').getByText(/Tarikan selesai untuk NPWP/).waitFor({timeout:45000});
  const recoveredSlips=await downloadSlips();
  assert.deepEqual(recoveredSlips.rows,['BUKTI-1','BUKTI-2']);
  assert.equal(recoveredSlips.cap.lengkap,true);
  assert.deepEqual(recoveredSlips.manifest.eksekusi.pembacaanCoretax.map(attempt=>attempt.status),['Sebagian','Selesai']);
  assert.ok(recoveredSlips.manifest.cek.some(check=>check.kode==='SUMBER-TARIKAN'&&/NPMP.*NPWP pemotong/.test(check.pesan)));
  assert.equal(await resume.count(),0);
  assert.equal(spawned.length,0);
  assert.deepEqual(blocked,[]);
  console.log('Dokumen WP dan laporan bukti potong dapat dilanjutkan setelah dihentikan atau saat halaman berikutnya belum tersedia. Sumber lengkap dipakai kembali, tanpa membuka tab tambahan.');
}finally{await close();}
