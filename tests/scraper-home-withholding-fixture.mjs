import {origin,other,wp} from './scraper-home-fixture.mjs';

export const title='Daftar Bukti Pemotongan atau Pemungutan yang Diterima Wajib Pajak';
export const url=origin+'/report-native/id-ID/withholding-slips/withholding-report-008';
export const menu='<button onclick="reports.hidden=false">Laporan</button><nav id="reports" style="opacity:0" hidden><a href="'+url+'">'+title+'</a></nav>';
const names=['BPPU','Penyetoran Sendiri','BP 21 – Bukti Pemotongan Selain Pegawai Tetap','BP 26 – Bukti Pemotongan Wajib Pajak Luar Negeri',
  'BP A1 – Bukti Pemotongan A1 Masa Pajak Terakhir','BP A2 – Bukti Pemotongan A1 Masa Pajak Terakhir'];
const columns=['NPWP Penerima Penghasilan','Nama Penerima Penghasilan','Masa Pajak','Nomor Bukti Pemotongan/Pemungutan','NPWP Pemotong'];
const empty='<tr class="p-datatable-emptymessage"><td colspan="5">Tidak ada data yang ditemukan.</td></tr>';
export const report='<h1>'+title+'</h1><input id="NpwpPenerimaPenghasilan"><input id="NpwpPemotong"><input id="NomorBuktiPotong">'+
  '<div formcontrolname="JenisBuktiPotong"><span class="p-dropdown-label">Pilih Jenis</span><button class="p-dropdown-trigger" onclick="opts.hidden=false">Pilih</button></div>'+
  '<div id="opts" role="listbox" hidden>'+names.map(n=>'<button role="option">'+n+'</button>').join('')+'</div>'+
  '<p-calendar><input readonly placeholder="Pilih Tahun Pajak"><button aria-label="Open calendar" onclick="yrs.hidden=false">Tahun</button></p-calendar>'+
  '<div id="yrs" hidden>'+[2023,2024,2025].map(year=>'<button class="p-yearpicker-year">'+year+'</button>').join('')+'</div><button id="go" disabled>Cari</button>'+
  '<template id="resultTemplate"><div class="p-datatable"><table id="hasil"><thead><tr>'+columns.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+empty+
  '</tbody></table><div class="p-paginator"><button id="first" aria-controls="hasil" aria-label="Halaman pertama" disabled>Awal</button>'+
  '<span class="p-paginator-current">Menampilkan 0 sampai 0 dari 0 baris</span><button id="next" aria-controls="hasil" aria-label="Halaman berikutnya" disabled>Berikut</button></div></div></template>'+
  '<script>const jenis=document.querySelector(".p-dropdown-label"),tahun=document.querySelector("[readonly]");let body,range;'+
  'function mount(){if(body?.isConnected)return;document.body.append(resultTemplate.content.cloneNode(true));body=document.querySelector("tbody");range=document.querySelector(".p-paginator-current");'+
  'next.onclick=()=>show(2);first.onclick=()=>show(1);};'+
  'function ready(){go.disabled=!(NpwpPenerimaPenghasilan.value&&tahun.value&&jenis.textContent!=="Pilih Jenis")};'+
  'opts.onclick=e=>{jenis.textContent=e.target.textContent;opts.hidden=true;ready()}; yrs.onclick=e=>{tahun.value=e.target.textContent;yrs.hidden=true;ready()};'+
  'function row(owner,month,n){return "<tr>"+[owner,"Nama simulasi",month+" "+(tahun.value||"2025"),"BUKTI-"+n,"'+other+'"].map(x=>"<td>"+x+"</td>").join("")+"</tr>"};'+
  'function show(n){let month=n===1?"Januari":"Februari";body.innerHTML=row("'+wp+'",month,n);range.textContent="Menampilkan "+n+" sampai "+n+" dari 2 baris";first.disabled=n===1;next.disabled=n===2};'+
  'function single(markup){body.innerHTML=markup;range.textContent="Menampilkan 1 sampai 1 dari 1 baris";first.disabled=next.disabled=true}'+
  'go.onclick=()=>{if(jenis.textContent!=="BPPU")mount();setTimeout(()=>{if(jenis.textContent==="BPPU"){mount();show(1);}'+
  'else if(jenis.textContent.startsWith("BP 21")){single(row("'+wp+'","Januari",1));}'+
  'else if(jenis.textContent.startsWith("BP A2")){single(row("'+wp+'","Januari",3).replace("Januari "+tahun.value,"Januari "+(Number(tahun.value)-1)));}'+
  'else if(!jenis.textContent.startsWith("BP 26")){body.innerHTML='+JSON.stringify(empty)+';range.textContent="Menampilkan 0 sampai 0 dari 0 baris";first.disabled=next.disabled=true;}},50);};</script>';
