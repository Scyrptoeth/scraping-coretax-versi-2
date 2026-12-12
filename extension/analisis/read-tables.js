import {count,flatten,rowsOf,typeNames,worksheet} from './model.js';
import {box,button,card,dataTable,detail,el,exportSheets,select,toggleSet} from './ui.js';
import {compareDisplayed,fieldLabel,fieldValue,issuedWithholdingFieldLabel,issuedWithholdingFile,presentRows,sourceLabel} from './display-fields.js';
import {sptFieldLabel,sptFieldValue} from './spt-forms.js';
import {standardTables} from './standard-tables.js';
import {rawTableTotals} from './raw-table-totals.js';
import {rowNotes} from './row-notes.js';
import {ledgerSelectionText} from '../ledger-status.js';
import {catalogue} from '../app-data.js';

const amountFormatter=new Intl.NumberFormat('id-ID',{maximumFractionDigits:20});
const sourceGroups=new Map(catalogue.flatMap(([group,sources])=>sources.map(([code])=>[code,group])));
sourceGroups.set('cari2','Profil');
const administrativeOrder=['Buku besar','Profil','Bukti potong','Registrasi','Dokumen','SPT','Tabel lain'];
const administrativeNames={Profil:'Profil WP',SPT:'Daftar SPT'};
const tableGroup=table=>{
  if(!table.entry&&table.family!=='lain')return typeNames[table.family]||'SPT lainnya';
  const code=table.entry?.cap.sumber||table.members?.[0]?.entry.cap.sumber;
  const group=sourceGroups.get(code)||'Tabel lain';
  return table.entry&&code==='sptisi'?'Induk dan lampiran SPT':administrativeNames[group]||group;
};

export function sourceName(entry){
  if(entry.cap?.sumber==='cari2')return 'Pencarian identitas wajib pajak';
  if(entry.cap?.sumber==='bpterbit'&&issuedWithholdingFile(entry.path))return sourceLabel(entry.path);
  return sourceLabel(entry.cap?.label||entry.path);
}
const hasNestedFields=rows=>rows.length===1&&Object.values(rows[0]).some(value=>value&&typeof value==='object');
function sourceRows(entry,showFields=false){
  const rows=rowsOf(entry);
  const isForm=entry.cap.sumber==='sptisi';
  const label=isForm?sptFieldLabel:entry.cap.sumber==='bpterbit'?issuedWithholdingFieldLabel:fieldLabel;
  const value=isForm?sptFieldValue:fieldValue;
  const identity=['info','cari2'].includes(entry.cap.sumber)||entry.path==='profil/informasi-umum.json';
  if(!identity&&!(showFields&&hasNestedFields(rows)))return presentRows(rows,{label,value});
  const out=[];
  for(const r of rows)for(const [path,cell] of flatten(r)){
    const names=path.split('.').map(k=>/^\d+$/.test(k)?'Entri '+(Number(k)+1):label(k));
    out.push({Bagian:names.slice(0,-1).join(' › ')||(identity?'Identitas':'Isian utama'),Isian:names.at(-1),Nilai:value(path,cell)});
  }
  return out;
}
export function sourceResponse(entry,title='Rincian per halaman',wp){
  const contents=box(''),node=detail(title,contents);
  node.ontoggle=()=>{
    if(!node.open||contents.childElementCount)return;
    const rows=entry.pages.flatMap((page,index)=>sourceRows({...entry,pages:[page]},true)
      .map(row=>({'Halaman pengambilan':index+1,...row})));
    contents.append(dataTable(rows,{wp,name:title,incremental:true,compareText:compareDisplayed,
      formatNumber:amountFormatter.format,empty:'Belum ada isian yang dapat dibaca dari sumber ini.'}));
  };
  return node;
}
function ledgerAudit(entry,wp){
  const choices=[...(entry.cap.halamanSumber||[]).map(p=>[p,'Tersimpan']),...(entry.cap.sumberSalinanIdentik||[]).map(p=>[p,'Salinan identik'])];
  const audit=choices.filter(([p])=>p.pemilihanBukuBesar).map(([p,usage])=>{
    const s=p.pemilihanBukuBesar;
    return {Sumber:p.asal||sourceName(entry),Pemakaian:usage,'Sertakan transaksi batal':s.ikutkanBatal?'Ya':'Tidak','Baris sumber':s.barisSumber,
      'Baris terpilih':s.barisTersimpan,'Keterangan penarik':ledgerSelectionText(s)};
  });
  return audit.length?detail('Pemilihan transaksi pada penarik',dataTable(audit,{wp,name:'Cakupan transaksi buku besar'})):null;
}

export function renderDataTables(target,state){
  const pkg=state.pkg,wp=pkg.manifest.wp;
  if(!pkg.entries.length){target.append(card('Data mentah',el('p','Paket ini belum memuat tabel.')));return;}
  const standard=standardTables(pkg),files=pkg.entries.map(entry=>({id:entry.path,title:sourceName(entry),entry,
    rows:()=>sourceRows(entry)}));
  const index=new Map([...standard,...files].map(t=>[t.id,t]));
  let current=index.get(state.selectedEntry)||standard[0]||files[0];
  let mode=current.entry?'files':'standard';
  let showFlags=false;
  const latestOnly=new Set();
  const prepared=new Map();
  function tableData(t){
    const withFlags=Boolean(t.hasFlagDetails&&showFlags);
    const cached=prepared.get(t);
    if(cached?.withFlags===withFlags)return cached;
    const rows=t.rows(withFlags),columns=new Set();
    for(const row of rows)for(const key of Object.keys(row))columns.add(key);
    const record={rows,columnCount:columns.size,withFlags};
    if(!t.entry)prepared.set(t,record);
    return record;
  }
  const summary=({rows,columnCount})=>count(rows.length)+' baris · '+count(columnCount)+' kolom';
  const query=el('input');query.type='search';query.placeholder='Cari bagian atau berkas';query.setAttribute('aria-label',query.placeholder);
  const list=el('section',null,'data-navigation'),rail=box('rail data-rail'),panel=card(''),top=card(''),picker=box('data-picker');
  const topActions=box('data-mode-actions');
  rail.setAttribute('role','group');rail.setAttribute('aria-label','Daftar tabel dan berkas');
  list.append(box('data-list-search',query),picker,rail);
  top.classList.add('data-mode');
  top.append(el('h2','Data mentah'),topActions);
  const groups=[...new Set([...standard.filter(t=>t.family!=='lain').map(tableGroup),...administrativeOrder.map(g=>administrativeNames[g]||g),'Induk dan lampiran SPT'])];
  let shown;
  function choose(table,focus=false){
    current=table;state.selectedEntry=table.id;render();
    if(focus)rail.querySelector('button[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function switchMode(value){
    if(mode===value)return;
    mode=value;query.value='';rail.scrollTop=0;renderActions();choose(mode==='standard'?standard[0]:files[0]);
  }
  function openSource(table){
    mode='files';query.value='';rail.scrollTop=0;renderActions();choose(table,true);
  }
  function renderActions(){
    const tables=mode==='files'?files:standard;
    topActions.replaceChildren(toggleSet([...(standard.length?[['standard','Tabel data standar']]:[]),['files','Berkas sumber']],mode,switchMode),
      box('toolbar',button(mode==='files'?'Excel semua berkas':'Excel semua tabel',()=>{
        exportSheets(tables.map(t=>({name:t.title,rows:worksheet(tableData(t).rows)})),mode==='files'?'Berkas-sumber':'Tabel-data-standar',wp);
      }),button('Cetak / PDF',()=>window.print())));
  }
  function render(){
    const tables=mode==='files'?files:standard;
    const wanted=query.value.trim().toLocaleLowerCase('id');
    const matches=tables.filter(t=>(t.title+' '+t.id).toLocaleLowerCase('id').includes(wanted));
    const scrollTop=rail.scrollTop;
    rail.replaceChildren();picker.replaceChildren();
    if(!matches.length){shown=null;panel.replaceChildren(el('p','Tidak ada tabel atau berkas yang cocok.'));return;}
    if(!matches.includes(current)){current=matches[0];state.selectedEntry=current.id;}
    picker.append(select(matches.map(t=>[t.id,t.title]),current.id,id=>choose(index.get(id)),'Pilih tabel'));
    const grouped=new Map();
    for(const t of matches){
      const group=tableGroup(t);
      if(!grouped.has(group))grouped.set(group,[]);
      grouped.get(group).push(t);
    }
    for(const group of groups){
      if(!grouped.has(group))continue;
      rail.append(el('h3',group));
      for(const t of grouped.get(group)){
        const b=button('',()=>choose(t,true),'secondary');
        b.append(el('span',t.title));
        b.setAttribute('aria-pressed',String(t===current));b.setAttribute('aria-label',t.title);
        if(!t.entry)b.append(el('small',summary(tableData(t))));
        rail.append(b);
      }
    }
    rail.scrollTop=scrollTop;
    const t=current,data=tableData(t);
    if(shown===data&&panel.hasChildNodes())return;
    shown=data;
    const {rows}=data;
    const name=t.entry?sourceLabel(t.entry.path):t.title;
    const captions=[summary(data),t.entry?'Berkas sumber':count(t.members.length)+' berkas sumber'];
    const issuedFile=t.entry?.cap.sumber==='bpterbit'&&issuedWithholdingFile(t.entry.path);
    if(issuedFile)captions.push(t.entry.cap.lengkap===true?'Ditandai lengkap':'Cakupan perlu diperiksa');
    panel.replaceChildren(el('h2',t.title),el('p',captions.join(' · '),'hint data-table-caption'));
    if(t.note)panel.append(el('p',t.note,'hint'));
    if(t.hasFlagDetails){
      const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=showFlags;
      checkbox.onchange=()=>{showFlags=checkbox.checked;render();};
      const label=el('label');label.append(checkbox,document.createTextNode(' Tampilkan setiap penanda hukum dan penagihan'));panel.append(label);
    }
    const summarize=!t.entry&&!['buku-rincian','sumber:bb','sumber:bbtotal','sumber:bbsaldo','sumber:bpterbit'].includes(t.id)?rawTableTotals:undefined;
    const renderCell=t.id==='sumber:bpterbit'?(key,caption,row)=>{
      const source=key==='Berkas sumber'&&index.get(row[key]);
      if(source?.entry)return button(caption,()=>openSource(source),'table-source-button');
    }:undefined;
    const opts={wp,name,filename:t.title,incremental:true,csv:true,summarize,compareText:compareDisplayed,
      formatNumber:amountFormatter.format,renderCell,rowAction:t.origin?rowNotes(pkg,t,rows):undefined};
    const tableHost=box('data-table-content');
    function renderTable(){
      const latest=latestOnly.has(t);
      const visibleRows=latest?rows.filter(row=>row['Versi terakhir']==='Ya'):rows;
      const empty=latest?'Tidak ada baris untuk versi terakhir SPT.':issuedFile&&t.entry.cap.lengkap!==true?
        'Belum ada baris yang tersimpan. Cakupan berkas perlu diperiksa.':undefined;
      tableHost.replaceChildren(dataTable(visibleRows,{...opts,empty}));
    }
    if(!t.entry&&t.family!=='lain'&&rows.some(row=>row['Versi terakhir']==='Tidak')){
      panel.append(box('data-table-scope',select([['all','Semua versi'],['latest','Versi terakhir per masa']],latestOnly.has(t)?'latest':'all',value=>{
        if(value==='latest')latestOnly.add(t);else latestOnly.delete(t);
        renderTable();
      },'Versi SPT')));
    }
    renderTable();panel.append(tableHost);
    if(t.entry){
      const audit=ledgerAudit(t.entry,wp);if(audit)panel.append(audit);
      if(t.entry.pages.length>1||hasNestedFields(rowsOf(t.entry)))panel.append(sourceResponse(t.entry,undefined,wp));
    }else{
      const filesList=box('toolbar');
      const sources=detail('Lihat berkas sumber',filesList);
      sources.ontoggle=()=>{
        if(!sources.open||filesList.childElementCount)return;
        for(const {entry} of t.members){
          filesList.append(button(sourceName(entry),()=>openSource(index.get(entry.path))));
        }
      };
      panel.append(sources);
    }
  }
  query.oninput=()=>{rail.scrollTop=0;render();};
  target.append(top,box('split data-split',list,panel));
  renderActions();render();
}
