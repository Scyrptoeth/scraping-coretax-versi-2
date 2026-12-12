import {kbli} from './catalog-data.js';
import {lookupKbliCorrespondence} from './kbli-correspondence.js';
import {publicGuide} from './probis-guide.js';
import {kluAttachment,kluZ} from './klu-z.js';
import {codeTitle,hierarchicalKlu,percentage} from './klu-calculator.js';
import {availableRegulationCatalog} from './analisis/help-regulation-update.js';
import {emptyFilters,filterRegulations,regulationCells,regulationColumns,regulationTypes} from './regulation-filters.js';
import {rowsOf} from './analisis/model.js';
import {sourceText,userMessage} from './analisis/display-fields.js';
import {el, box, button, field, select, card, detail, download, showDialog, toggleSet, notice} from './analisis/ui.js';
import {defaultProbisProfile,getProbisProfile,profileForCode,probisProfileLabel} from './analisis/probis-profiles.js';
import {probisPicker} from './analisis/probis-picker.js';
import {specialProbisCodeHint} from './probis-special-catalog.js';
import {probisSections,probisSignals,probisWorkspace} from './analisis/probis-view.js';
import {createXlsx} from './archive/table.js';
import {createDocx} from './archive/document.js';
import {activityResult,taxpayerKinds} from './analisis/business-work.js';
export {activityResult} from './analisis/business-work.js';

const sourceKBLI = 'https://klasifikasi.web.bps.go.id/app/kbli';
const sourceKLU = 'https://www.pajak.go.id/id/peraturan/klasifikasi-lapangan-usaha-wajib-pajak-2';
const levels = ['Semua tingkat','Kategori','Golongan pokok','Golongan','Subgolongan','Kelompok'];
const assigned = new WeakMap();
const normalize = text => String(text ?? '').toLocaleLowerCase('id').trim();

function link(label, url) {
  const a = el('a', label);
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}

function exportBar(title, headings, items) {
  const rows = [headings, ...items];
  async function save(format) {
    try {
      const file = format === 'xlsx' ? await createXlsx({sheets:[{name:'Hasil',rows}]})
        : await createDocx({title,tables:[{title:'Hasil pencarian',rows}]});
      download(file, title + '.' + format);
    } catch (error) { notice(error.message, true); }
  }
  return box('toolbar',button('Excel',()=>save('xlsx')),button('Word',()=>save('docx')),
    button('Cetak / PDF',()=>{
      const table=el('table');
      for(const [index,values] of rows.entries()){
        const tr=el('tr');
        for(const text of values) tr.append(el(index ? 'td' : 'th',text));
        table.append(tr);
      }
      const body=box('print-catalog',el('h1',title),table);
      const dialog=document.getElementById('dialog'),wasOpen=dialog?.open;
      if(wasOpen)dialog.close();
      document.body.append(body); document.body.classList.add('print-catalog-active');
      try { window.print(); } finally { body.remove();document.body.classList.remove('print-catalog-active');if(wasOpen)dialog.showModal(); }
    }));
}

function registryList(container, config) {
  const search = el('input'); search.type='search';search.placeholder=config.placeholder;
  search.value=config.query || '';
  const results=box('card'), filters=box('toolbar',field('Kata kunci',search));
  const values=Object.fromEntries(config.filters.map(f=>[f.key,f.initial || '']));
  let page=0;
  for (const f of config.filters) filters.append(select(f.options,values[f.key],value=>{
    values[f.key]=value; page=0; render();
  },f.label));
  for (const f of config.dates || []) {
    const input=el('input'); input.type='date';
    input.oninput=()=>{values[f.key]=input.value;page=0;render();};
    filters.append(field(f.label,input));
  }
  function render() {
    const terms=normalize(search.value).split(/\s+/).filter(Boolean);
    const rows=config.rows.filter(row=>config.filter(row,values) && terms.every(term=>row.lookup.includes(term)));
    const size=30, last=Math.max(0,Math.ceil(rows.length/size)-1);
    page=Math.min(page,last);
    const table=el('table'), header=el('tr'), thead=el('thead'), tbody=el('tbody');
    for(const col of config.columns) header.append(el('th',col));
    thead.append(header); table.append(thead,tbody);
    for(const row of rows.slice(page*size,(page+1)*size)) {
      const tr=el('tr');
      row.cells.forEach((value,i)=>{const td=el('td');td.append(i===0?button(value,()=>config.open(row)):document.createTextNode(value));tr.append(td);});
      tbody.append(tr);
    }
    const prev=button('Sebelumnya',()=>{page--;render();});prev.disabled=page===0;
    const next=button('Berikutnya',()=>{page++;render();});next.disabled=page>=last;
    results.replaceChildren(el('p',rows.length.toLocaleString('id-ID')+' hasil'),
      ...(rows.length?[exportBar(config.title,config.columns,rows.map(r=>r.cells)),box('scroll',table),
        box('pager',prev,el('span',`Halaman ${page+1} dari ${last+1}`),next)]:[el('p','Coba kata kunci lain atau longgarkan filter.')]));
  }
  search.oninput=()=>{page=0;render();};
  container.append(filters,results);render();
}

const allCodes=Object.entries(kbli).flatMap(([year,records])=>Object.entries(records).map(([code,title])=>({
  year,code,title,cells:[code,title,year,levels[code.length]],lookup:normalize(code+' '+title+' '+year)
}))).sort((a,b)=>b.year.localeCompare(a.year)||a.code.localeCompare(b.code));
const zEdition='KLU Z';
const zRecords=Object.fromEntries(Object.values(kluZ).map(r=>[r.code,{...r,year:zEdition,
  cells:[r.code,r.title,zEdition,levels[r.code.length]],lookup:normalize(r.code+' '+r.title+' '+zEdition+' PER-12/PJ/2022')}]));
const businessCodes=[...allCodes,...Object.values(zRecords)];

function calculator(scope) {
  const previous=scope?.business?.activity;
  const entries=box(''),kind=select(taxpayerKinds,previous?.kind||taxpayerKinds[0],()=>{out.textContent='';},'Jenis WP');
  const edition=select([['auto','Otomatis dari kode dan uraian'],['2020','KBLI 2020'],['2025','KBLI 2025']],previous?.edition||'auto',()=>{out.textContent='';},'Edisi KBLI untuk uji');
  const out=box('stack');out.setAttribute('role','status');
  function add(initial={}) {
    const code=el('input'),name=el('input'),amount=el('input');amount.inputMode='numeric';
    code.value=initial.code||'';name.value=initial.name||'';amount.value=initial.amount||'';
    code.maxLength=5;code.placeholder='Misalnya 28221';
    const row=box('probis-activity',field('Kode kelompok',code),field('Nama kegiatan (opsional)',name),field('Peredaran bruto atau penghasilan (Rp)',amount));
    row.append(button('Hapus baris',()=>{row.remove();out.textContent='';}));entries.append(row);
  }
  function readActivities(){
    return [...entries.children].map(row=>{
      const [code,name,amount]=row.querySelectorAll('input');
      return {code:code.value.trim().toUpperCase(),name:name.value.trim(),amount:amount.value.trim()};
    }).filter(r=>r.code||r.name||r.amount);
  }
  function run(){
    const activities=readActivities();
    const taxpayerKind=kind.querySelector('select').value;
    if(taxpayerKind!=='WP dengan beberapa kegiatan'){
      out.replaceChildren(el('p',activityResult([],taxpayerKind)));return;
    }
    if(activities.length && activities.every(a=>!a.code && a.name)){
      out.replaceChildren(el('p',activityResult(activities,taxpayerKind)),
        el('p','Lengkapi kode kelompok setiap kegiatan untuk menghitung KLU secara berjenjang.'));return;
    }
    const result=hierarchicalKlu(activities,edition.querySelector('select').value);
    out.replaceChildren(el('p',result.message));
    if(result.edition&&result.steps.length)out.append(el('p','Edisi perhitungan · KBLI '+result.edition));
    if(!result.steps.length)return;
    out.append(el('p','Total nilai kegiatan · Rp'+result.total.toLocaleString('id-ID')));
    for(const step of result.steps){
      const node=el('details');node.open=true;
      node.append(el('summary',step.title+(step.winner?' · '+step.winner:'')));
      if(step.note)node.append(el('p',step.note));
      const table=el('table'),head=el('tr');
      for(const label of ['Kode atau cabang','Nilai (Rp)',step.divisionShare?'Persen dari golongan pokok':'Persen dari total'])head.append(el('th',label));
      table.append(head);
      for(const {code,amount} of step.candidates){
        const tr=el('tr'),title=codeTitle(code,result.edition);
        for(const value of [title?code+' · '+title:code,amount.toLocaleString('id-ID'),percentage(amount,step.base)])tr.append(el('td',value));
        table.append(tr);
      }
      node.append(box('scroll',table));out.append(node);
    }
  }
  if(previous?.activities.length)previous.activities.forEach(add);else{add();add();}
  entries.oninput=()=>{out.textContent='';};
  const saveControls=[],evidence=el('input'),conclusion=el('textarea');
  function saveResult(){
    try{
      scope.saveBusiness('activity',{kind:kind.querySelector('select').value,edition:edition.querySelector('select').value,
        activities:readActivities(),evidence:evidence.value.trim(),conclusion:conclusion.value.trim()});
      return true;
    }catch(e){notice(e.message,true);return false;}
  }
  if(scope){
    evidence.value=previous?.evidence||'';conclusion.value=previous?.conclusion||'';
    saveControls.push(box('stack',field('Rujukan bukti kegiatan',evidence),field('Simpulan petugas atas KLU',conclusion),
      button('Simpan uji KLU ke kertas kerja',()=>{
        if(saveResult()){run();notice('Uji KLU tersimpan pada kertas kerja tahun '+scope.year+'.');}
      })));
    if(previous)run();
  }
  return card('Uji KLU utama',el('p','Masukkan kode kelompok KBLI atau KLU Z dan nilai bruto tiap kegiatan pada tahun sebelumnya. Gabungkan tahap kegiatan yang terintegrasi. Periksa ketentuan keluarga serta pusat dan cabang.'),
    box('probis-filters',scope&&select(scope.years,scope.year,scope.changeYear,'Tahun pajak untuk uji KLU'),kind,edition),
    scope&&el('p','Tahun nilai kegiatan · '+(Number(scope.year)-1),'hint'),entries,
    box('toolbar',button('Tambah kegiatan',()=>{add();out.textContent='';}),button('Hitung',()=>{run();if(scope)saveResult();})),
    out,...saveControls,box('toolbar',link('Contoh perhitungan berjenjang dalam lampiran DJP',kluAttachment+'#page=6'),
      link('Baca Pasal 4 dan 5 PER-12/PJ/2022',sourceKLU)));
}


function requestPanel(row,scope){
  const guide=publicGuide(row.code,row.profile),status=el('p');status.setAttribute('role','status');
  const years=select(scope.years,scope.year,scope.changeYear,'Tahun pajak untuk dokumen');
  const panel=card('Dokumen untuk penelusuran',years,el('p',guide.title),el('p',guide.check));
  if(guide.first===null)panel.append(el('p','Panduan umum untuk menelusuri transaksi.'));
  if(guide.coretaxSources.length)panel.append(el('p','Sumber pemeriksaan · '+guide.coretaxSources.join(', ')));
  panel.append(link('Ketentuan klasifikasi KLU · PER-12/PJ/2022',sourceKLU));
  if(!scope.groups.length){
    panel.append(el('p','Pada tahun ini belum ada indeks KKP yang dapat menerima dokumen.'));
    return panel;
  }
  let target='';
  const picker=select([['','Pilih indeks'],...scope.groups.map(g=>[g.key,g.ref+' · '+g.title])],'',v=>{target=v;update();},'Indeks KKP tujuan');
  const choices=guide.documents.map(([id,label])=>{
    const input=el('input');input.type='checkbox';input.addEventListener('change',update);
    return {id,input,control:field(label,input)};
  });
  const add=button('Tambahkan ke permintaan dokumen',()=>{
    try{
      const result=scope.add(row,target,choices.filter(c=>c.input.checked).map(c=>c.id));
      status.textContent=result.added.length+' saran ditambahkan. '+result.numbers.map(n=>'DOK.'+n).join(', ')+'.';
      if(!result.added.length)status.textContent='Saran sudah tercatat sebagai '+result.numbers.map(n=>'DOK.'+n).join(', ')+'.';
      open.hidden=false;
    }catch(e){status.textContent=userMessage(e,'Permintaan dokumen belum tersimpan. Periksa indeks tujuan dan dokumen yang dipilih.');}
  });
  const open=button('Buka indeks tujuan di KKP',()=>scope.open(target));
  function update(){add.disabled=!target || !choices.some(c=>c.input.checked);open.hidden=true;status.textContent='';}
  update();panel.append(picker,...choices.map(c=>c.control),add,status,open);
  return panel;
}

function business(container, options) {
  const preferenceKey=options.manifest?'scv2-probis-package-mode':'scv2-probis-catalog-mode';
  let preference='';try{preference=localStorage.getItem(preferenceKey);}catch{}
  let mode=options.openBusinessSearch || options.query?'search':['wp','search'].includes(preference)?preference:'wp';
  let previewId='',catalogProfile=null;
  function switchMode(next,profile=null){
    mode=next;catalogProfile=profile;
    try{localStorage.setItem(preferenceKey,mode);}catch{}
    draw();
    container.querySelector(mode==='search'?'input[type="search"]':'#probis-profile')?.focus();
  }
  function showRecord(row,special) {
    const isZ=row.year===zEdition;
    const editScope=options.requests?.();
    const rows=[[isZ?'Acuan':'Edisi KBLI',isZ?'PER-12/PJ/2022, Lampiran bagian A':row.year],['Kode',row.code],['Nama',row.title]];
    for(let n=isZ?1:2;n<row.code.length;n++){
      const code=row.code.slice(0,n);
      const title=isZ?kluZ[code]?.title:kbli[row.year][code];
      if(title)rows.push([levels[n],code+' · '+title]);
    }
    if(isZ)rows.push(['Halaman lampiran',row.first===row.last?String(row.first):row.first+'–'+row.last]);
    const content=box('stack',...rows.map(([a,b])=>el('p',a+' · '+b)));
    if(!isZ&&row.code.length===5){
      const lookup=lookupKbliCorrespondence(row.year,row.code);
      if(lookup.known){
        const heading='Padanan KBLI '+lookup.toEdition,targets=lookup.matches;
        rows.push([heading,targets.map(item=>item.code+' · '+item.title+' · hlm. '+item.page).join('\n')]);
        content.append(card(heading,...targets.map(item=>button(item.code+' · '+item.title,()=>{
          const other=businessCodes.find(r=>r.year===lookup.toEdition&&r.code===item.code);
          if(other){document.getElementById('dialog').close();showRecord(other,special);}
        })),el('p','Lampiran '+lookup.appendix+' · halaman '+[...new Set(targets.map(item=>item.page))].join(', ')),link('Tabel kesesuaian BPS',lookup.sourceUrl)));
      }
    }
    if(special)content.append(el('p','Profil khusus · '+special.title,'notice'));
    if(!isZ && row.code.length>=2) {
      const {flow,check}=publicGuide(row.code,special?.id);
      content.append(card('Panduan penelusuran awal',el('p',flow),el('p',check),el('small','Sesuaikan langkah ini dengan kegiatan dan bukti yang benar-benar tersedia.')));
    }
    if(options.manifest && row.code.length===5) content.append(button('Jadikan acuan WP pada sesi ini',()=>{
      const profile=special?.id;
      if(editScope){try{editScope.saveBusiness('reference',{code:row.code,edition:row.year,...(profile?{profile}:{})});}catch(e){notice(e.message,true);return;}}
      else assigned.set(options.manifest,{...row,profile});
      previewId='';
      document.getElementById('dialog').close();switchMode('wp');
    }));
    content.append(exportBar(isZ?'Rincian KLU Z':'Rincian KBLI',['Keterangan','Nilai'],rows),
      isZ?link('Buka lampiran resmi DJP',kluAttachment+'#page='+row.first):link('Kamus klasifikasi BPS',sourceKBLI));
    showDialog(row.code+' · '+row.title,content);
  }
  function draw(){
    const panel=box('probis-panel'),modes=toggleSet([['wp','Untuk WP ini'],['search','Cari KLU/KBLI']],mode,switchMode);
    modes.setAttribute('role','group');modes.setAttribute('aria-label','Mode Probis');
    container.replaceChildren(box('probis-page',box('section-switcher probis-heading',el('h1','Proses bisnis dan KLU'),modes),panel));
    if(mode==='search') {
      const catalog=catalogProfile;
      if(catalog)panel.append(box('toolbar',el('strong',probisProfileLabel(catalog)),button('Tampilkan semua kode',()=>switchMode('search'))));
      let records=catalog?.edition?businessCodes.filter(row=>row.year===catalog.edition&&row.code.length===5&&row.code.startsWith(catalog.code)):businessCodes;
      if(catalog?.codeHints?.length){
        const suggested=new Set(businessCodes.filter(row=>row.code.length===5&&specialProbisCodeHint(catalog,row.code,row.year)));
        records=[...suggested,...businessCodes.filter(row=>!suggested.has(row))];
        if(suggested.size)panel.append(el('p','Kode terkait ditampilkan dahulu. Pilih kode yang sesuai dengan kegiatan WP.','hint'));
      }
      const query=catalog?(!catalog.edition&&catalog.code||''):options.query;
      registryList(panel,{title:'Hasil pencarian KLU dan KBLI',placeholder:'Kode atau nama kegiatan',query,rows:records,
        columns:['Kode','Nama kegiatan','Acuan','Tingkat'],filters:catalog?.edition?[]:[
          {key:'year',label:'Acuan klasifikasi',initial:catalog?catalog.edition||'':'current',options:[['current','KBLI 2025 dan KLU Z'],['','Semua acuan'],['2025','KBLI 2025'],['2020','KBLI 2020'],[zEdition,'KLU Z · PER-12/PJ/2022']]},
          {key:'level',label:'Tingkat',initial:kluZ[String(query||'').toUpperCase()]?String(query.length):'5',options:levels.map((v,i)=>[i?String(i):'',v])}],
        filter:(r,v)=>(v.year==='current'?r.year==='2025'||r.year===zEdition:!v.year||r.year===v.year)&&(!v.level||r.code.length===Number(v.level)),
        open:row=>showRecord(row,catalog?.subject?catalog:undefined)});
      return;
    }
    const scope=options.requests?.(),reference=scope?.business?.reference;
    const entries=(options.entries||[]).filter(e=>/(?:^|\/)klu\.json$/i.test(e.path));
    const items=scope?.source?.registry??entries.flatMap(rowsOf).filter(r=>r.TradeClassificationCode);
    const chosenRecord=reference&&businessCodes.find(r=>r.code===reference.code&&r.year===reference.edition);
    const picked=chosenRecord?{...chosenRecord,profile:reference.profile}:!scope&&options.manifest&&assigned.get(options.manifest);
    const registered=scope?.source?.guide;
    const history=scope?.source?.historyStatus||(options.manifest?
      (items.length?'Kode dan periode berikut berasal dari registrasi dalam paket.':'Paket ini belum memuat daftar KLU registrasi.'):
      'Buka paket untuk melihat KLU WP.');
    const registryDetails=box('probis-notes');
    for(const r of items) {
      registryDetails.append(el('p',[r.TradeClassificationCode,r.ActivityDescription,r.IsMainEconomicCode===true?'Utama sesuai registrasi':'',r.ValidFrom?.slice(0,10),r.ValidTo?.slice(0,10)].filter(Boolean).join(' · ')));
      const z=zRecords[String(r.TradeClassificationCode).trim().toUpperCase()];
      if(z)registryDetails.append(button('Lihat '+z.code+' di katalog DJP',()=>showRecord(z)));
    }
    const historyPanel=box('probis-history',el('h3','KLU di paket'),el('p',history));
    if(registered){
      historyPanel.append(el('p','KLU pada sumber untuk '+scope.year+' · '+[registered.code,registered.description].filter(Boolean).join(' · ')),
        el('p',sourceText(registered.basis),'hint'));
      if(!registered.code.startsWith('Z'))historyPanel.append(el('p','Edisi KBLI pada paket belum diketahui.','hint'));
    }
    if(items.length){
      const records=detail('Lihat '+items.length+' baris registrasi',registryDetails);
      records.open=items.length<=3;
      historyPanel.append(records);
    }
    const automatic=registered&&{code:registered.code,year:registered.edition};
    const row=picked||automatic,matched=row&&(getProbisProfile(row.profile)||profileForCode(row.code,row.year,registered?.description));
    const initial=getProbisProfile(previewId)||matched||defaultProbisProfile;
    const selection=el('p',null,'probis-selection');
    const picker=probisPicker({initial,matched,onSelect:renderProfile,openCatalog:button('Pilih acuan dari katalog',()=>switchMode('search'))});
    let viewed=initial;
    const chooseProfileCode=button('Pilih KLU untuk profil ini',()=>{
      const record=viewed.code?.length===5&&businessCodes.find(r=>r.code===viewed.code&&r.year===viewed.edition);
      if(record)showRecord(record);
      else switchMode('search',viewed);
    },'probis-text-button');
    selection.setAttribute('role','status');
    const context=card(null,picker.node,
      selection,options.manifest&&chooseProfileCode,picked&&button('Acuan sesi ini · '+picked.code+' '+picked.title,()=>showRecord(picked,picked.profile?matched:undefined)),
      historyPanel,probisSignals(scope,options.forms||[]));
    const workArea=box(''),calculation=calculator(scope);
    panel.append(context,workArea);
    function renderProfile(profile){
      viewed=profile;previewId=profile.id;
      const coversRow=matched&&(profile===matched||
        profile.edition&&profile.edition===matched.edition&&matched.code.startsWith(profile.code));
      const useRow=coversRow?row:null;
      chooseProfileCode.hidden=Boolean(useRow);
      selection.textContent=useRow?(picked?'Acuan pilihan · ':'Ditampilkan dari KLU paket · ')+useRow.code:
        matched?'Pratinjau katalog · acuan WP tetap '+row.code:'Pratinjau katalog · belum ada acuan WP';
      const documents=scope&&useRow?requestPanel(useRow,scope):card('Dokumen untuk penelusuran',
        ...(profile.guide.documents.map(([,name])=>el('p',name))),
        options.manifest&&!useRow&&el('p','Pilih kode KLU sebagai acuan WP untuk memakai saran dokumen di KKP.','hint'),
        !options.manifest&&el('p','Muat paket untuk memakai saran dokumen di KKP.','hint'));
      const catalogRecord=profile.subject&&useRow?picked:profile.edition&&businessCodes.find(record=>record.code===profile.code&&record.year===profile.edition);
      const classification=catalogRecord?button('Lihat rincian kode '+catalogRecord.code,()=>showRecord(catalogRecord,profile.subject?profile:undefined)):
        button('Telusuri kode KLU',()=>switchMode('search',profile));
      const sections=probisSections(profile,{documents,calculator:calculation,classification,openProfile:picker.show,
        classificationLaw:link('Klasifikasi kegiatan · PER-12/PJ/2022',sourceKLU),openPrograms:options.openPrograms});
      workArea.replaceChildren(probisWorkspace(sections));
    }
    renderProfile(initial);
  }
  draw();
}

export function renderCatalog(container, kind, options={}) {
  if(kind==='probis'){ business(container,options);return; }
  container.replaceChildren();
  regulationSearch(container,options.query);
}

const savedRegulationsKey='scv2-regulation-presets';
const regulationCount=new Intl.NumberFormat('id-ID');
const regulationDate=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'UTC'});
const regulationHeaders=['Jenis','Nomor','Tentang','Isi pokok','Ditetapkan','Status pada sumber','Naskah'];
function readRegulationDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return el('span',value||'—');
  const date=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(+date))return el('span',value);
  const node=el('time',regulationDate.format(date));node.dateTime=value;return node;
}
function regulationSource(r){
  const captions={parent:'Buka peraturan induk',publication:'Buka publikasi',local:'Buka naskah dari pembaruan'};
  return r.url?link(captions[r.availability]||'Buka naskah',r.url):
    el('span',r.availability==='internal'?'Dokumen internal':'Belum tersedia','hint');
}
function regulationSearch(container,query) {
  const allRegs=availableRegulationCatalog();
  let saved=[],active='';
  try{
    const stored=JSON.parse(localStorage.getItem(savedRegulationsKey)||'{}');
    if(Array.isArray(stored.presets))saved=stored.presets.filter(p=>typeof p?.name==='string' && p.name && p.filters && typeof p.filters==='object');
    if(!query && typeof stored.active==='string')active=stored.active;
  }catch{}
  const controls={},results=box('regulation-results'),filters=box('regulation-filters');
  const initial=(saved.find(p=>p.name===active)?.filters)||{};
  const values={...emptyFilters};
  for(const k of Object.keys(values))if(typeof initial[k]==='string')values[k]=initial[k];
  if(query)values.keyword=query;
  function changed(key,value){values[key]=value;render();}
  function input(key,label,type,placeholder='') {
    const control=el('input');control.type=type;control.value=values[key];control.placeholder=placeholder;
    control.oninput=()=>changed(key,control.value);
    controls[key]=control;filters.append(field(label,control));
  }
  function choice(key,label,items) {
    const item=select(items,values[key],v=>changed(key,v),label),control=item.querySelector('select');
    if(control.selectedIndex<0){control.selectedIndex=0;values[key]=control.value;}
    controls[key]=control;filters.append(item);
  }
  input('keyword','Kata kunci','search','Nomor, judul, atau kata kunci');
  input('number','Nomor peraturan','search','Contoh 168/2023');
  choice('type','Jenis',[['','Semua jenis'],...regulationTypes(allRegs)]);
  input('start','Tanggal peraturan dari','date');input('end','Tanggal peraturan sampai','date');
  choice('status','Status pada sumber',[['','Semua status'],['active','Aktif atau berlaku'],['changed','Diubah atau dicabut sebagian'],['ended','Dicabut, diganti, atau berakhir'],['other','Lainnya atau belum tercantum']]);
  choice('sort','Urutan',[['newest','Terbaru'],['oldest','Terlama'],['type','Menurut jenis']]);

  function apply(next) {
    for(const [k,control] of Object.entries(controls)){
      control.value=typeof next[k]==='string'?next[k]:emptyFilters[k];
      if(control.tagName==='SELECT'&&control.selectedIndex<0)control.selectedIndex=0;
      values[k]=control.value;
    }
    render();
  }
  const presetName=el('input');presetName.maxLength=80;presetName.placeholder='Nama saringan';
  const presetSelect=el('select');presetSelect.setAttribute('aria-label','Saringan tersimpan');
  const info=el('p','','hint');info.setAttribute('role','status');
  function picker(){
    presetSelect.replaceChildren(new Option('Pilih saringan',''),...saved.map(p=>new Option(p.name,p.name)));
    presetSelect.value=active;presetName.value=active;
  }
  function store(){try{localStorage.setItem(savedRegulationsKey,JSON.stringify({presets:saved,active}));return true;}catch{info.textContent='Penyimpanan lokal tidak tersedia. Saringan hanya digunakan di tab ini.';return false;}}
  presetSelect.onchange=()=>{
    active=presetSelect.value;presetName.value=active;const item=saved.find(p=>p.name===active);
    if(item){apply(item.filters);if(store())info.textContent='Saringan '+active+' diterapkan.';}
    else {apply(emptyFilters);store();}
  };
  const presets=el('details');presets.append(el('summary','Saringan tersimpan'),box('toolbar',field('Buka saringan',presetSelect),field('Nama saringan',presetName),
    button('Simpan atau perbarui',()=>{
      const name=presetName.value.trim();if(!name){info.textContent='Isi nama saringan terlebih dahulu.';return;}
      saved=saved.filter(p=>p.name!==name).concat({name,filters:{...values}});active=name;picker();
      if(store())info.textContent='Saringan '+name+' tersimpan di perangkat ini.';
    }),button('Hapus saringan',()=>{
      if(!active)return;
      saved=saved.filter(p=>p.name!==active);active='';picker();if(store())info.textContent='Saringan terpilih sudah dihapus.';
    })),info);
  function details(r){
    const original=r.url&&/^(?:www\.)?pajak\.go\.id$/.test(new URL(r.url).hostname)&&r.availability==='official'
      ?link('Buka naskah di situs DJP',r.url):regulationSource(r);
    const body=box('stack regulation-detail',el('h3',r.title),
      box('regulation-document-meta',el('span',r.type),readRegulationDate(r.date),el('span',r.status||'Status belum tercantum')),
      original,el('h4','Isi pokok'),el('p',r.summary||(r.url?'Buka naskah untuk membaca ketentuannya.':'Isi dokumen belum tersedia dalam katalog.')));
    if(r.localUpdate){
      body.append(el('h4','Pembaruan katalog lokal'),box('row',el('span',r.localUpdate.source),readRegulationDate(r.localUpdate.date)));
      if(r.localUpdate.start||r.localUpdate.end)body.append(box('row',
        el('span','Mulai berlaku pada berkas'),readRegulationDate(r.localUpdate.start),
        el('span','Akhir berlaku pada berkas'),readRegulationDate(r.localUpdate.end)));
      if(r.base){
        body.append(el('p','Entri bawaan · '+r.base.title),
          box('row',readRegulationDate(r.base.date),el('span',r.base.status||'Status belum tercantum'),regulationSource(r.base)));
      }
    }
    if(r.topics.length)body.append(el('p','Topik · '+r.topics.join(', ')));
    if(r.related.length){
      body.append(el('h4','Peraturan terkait'));
      for(const ref of r.related){
        const other=allRegs.find(item=>item.sourceUrls.includes(ref.url));
        body.append(other?button(ref.label,()=>details(other)):link(ref.label,ref.url));
      }
    }
    body.append(exportBar('Rincian peraturan',regulationColumns,[regulationCells(r)]));
    showDialog(r.number,body);
  }
  function render(){
    if(values.start&&values.end&&values.start>values.end){results.replaceChildren(el('p','Tanggal akhir mendahului tanggal awal. Periksa kembali rentang tanggal.'));return;}
    const rows=filterRegulations(allRegs,values),count=el('p',regulationCount.format(rows.length)+' dari '+regulationCount.format(allRegs.length)+' entri');
    count.setAttribute('role','status');
    results.replaceChildren(box('regulation-results-header',count,rows.length?exportBar('Hasil pencarian peraturan',regulationColumns,rows.map(regulationCells)):null));
    if(!rows.length){results.append(el('p','Coba kata kunci lain atau longgarkan saringan.','hint'));return;}
    const table=el('table'),thead=el('thead'),tr=el('tr'),body=el('tbody');table.setAttribute('aria-label','Daftar peraturan');
    for(const col of regulationHeaders){const th=el('th',col);th.scope='col';tr.append(th);}
    thead.append(tr);table.append(thead,body);
    for(const r of rows){
      const record=el('tr'),number=el('td'),kind=el('td'),date=el('td'),source=el('td');
      kind.append(el('span',r.short,'regulation-type'));
      number.append(button(r.number,()=>details(r),'regulation-number'));
      date.append(readRegulationDate(r.date));source.append(regulationSource(r));
      const status=el('td',r.status||'—','regulation-status');status.dataset.category=r.category;
      const title=el('td',r.title);
      if(r.localUpdate)title.append(el('br'),el('small','Pembaruan katalog lokal','hint'));
      record.append(kind,number,title,el('td',r.summary||r.topics.join(' · ')||'—'),date,status,source);
      record.onclick=e=>{if(!e.target.closest('a,button'))details(r);};
      body.append(record);
    }
    const viewport=box('regulation-viewport',table);
    viewport.tabIndex=0;viewport.setAttribute('role','region');viewport.setAttribute('aria-label','Area gulir daftar peraturan');
    results.append(viewport);
  }
  picker();
  const toolbar=box('regulation-tools',presets,button('Atur ulang',()=>{active='';picker();apply(emptyFilters);store();}));
  const panel=card('',el('h1','Peraturan','regulation-page-title'),
    el('p','Cari menurut nomor, judul, topik, atau tanggal. Pilih nomor untuk membaca rincian dan hubungan antarperaturan.','hint'),filters,toolbar,results);
  panel.classList.add('regulation-catalog');
  container.append(panel);render();
}
