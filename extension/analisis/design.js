import {icons} from '../app-icons.js';
import {box, button, el, select} from './ui.js';
import {count, periodFacts, typeNames} from './model.js';

const find = selector => document.querySelector(selector);
const menuIcons = {
  muat:'PackageOpen', ringkas:'ChartNoAxesCombined', probis:'Building2', profil:'IdCard',
  spt:'Files', kerja:'ClipboardCheck', peraturan:'LibraryBig', tabel:'Database',
  bantuan:'CircleHelp', impor:'Upload'
};

function icon(name,size=18){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
  svg.innerHTML=icons[name]||'';
  return svg;
}

export function init(searchMenu,preferences){
  const search = button('',searchMenu,'tools');
  const settings = button('Tampilan',preferences,'');
  const shortcut = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  search.replaceChildren(el('span','Cari cepat'),el('kbd',shortcut));
  search.setAttribute('aria-label','Cari cepat, '+shortcut);
  search.title = 'Cari cepat ('+shortcut+')';
  settings.prepend(icon('Eye',17));
  find('.ins-tools').replaceChildren(search,settings);
  find('footer').prepend(icon('LockKeyhole',15));
}

function navigation(state){
  const nav = find('#navigation');
  for(const item of nav.querySelectorAll('button[data-key]')){
    const name = menuIcons[item.dataset.key];
    if(name)item.prepend(icon(name,17));
  }
  const current = nav.querySelector('[aria-current=page]');
  if(current && nav.scrollWidth>nav.clientWidth){
    const bounds=current.getBoundingClientRect();
    if(bounds.x<0 || bounds.right>nav.clientWidth)
      nav.scrollLeft = current.offsetLeft - (nav.clientWidth-current.offsetWidth)/2;
  }
  find('#taxpayer').disabled = !state.pkg;
  find('#taxpayer').title = find('#taxpayer').selectedOptions[0]?.label || '';
}

function shortcut(label,name,action){
  const link = button(label,action,'ins-shortcut');
  link.prepend(icon(name,20));
  link.append(icon('ArrowUpRight',16));
  return link;
}

function importPanel(root,state){
  const drop = root.querySelector('.package-import');
  if(!drop)return;
  const picker = drop.querySelector('.upload');
  picker.prepend(icon('Upload',18));
  const title = drop.querySelector('h2');
  const note = drop.querySelector('.hint');
  root.querySelector('.package-import-options button').prepend(icon('Activity',15));
  if(!state.pkg){
    note.textContent='Seret satu atau beberapa berkas ZIP atau SEDOTAX ke sini, atau pilih dari perangkat Anda.';
    const art = box('ins-art',box('ins-folder',box('ins-sheet'),box('ins-paper'),box('ins-cover',icon('LockKeyhole',30))));
    art.setAttribute('aria-hidden','true');
    const privacy = box('ins-private',icon('ShieldCheck',18),'Berkas tetap di perangkat Anda.');
    const help = drop.querySelector('a');
    const start = box('ins-start',title,note,picker,privacy);
    drop.prepend(start,art);
    if(help){
      help.className = 'ins-shortcut';
      help.prepend(icon('CloudDownload',20));
      help.append(icon('ArrowUpRight',16));
      drop.append(box('ins-links',shortcut('Panduan awal','LibraryBig',()=>state.go('bantuan','mulai')),
        shortcut('Coba paket latihan','Play',()=>state.go('bantuan','demo')),help));
    }
    return;
  }
  title.textContent = 'Tambah paket';
  note.textContent = 'Seret berkas ZIP atau SEDOTAX ke sini.';
  const quality = root.firstElementChild;
  const list = root.lastElementChild;
  quality.classList.add('ins-quality');
  list.classList.add('ins-sessions');
  const activeIndex = [...state.packages.values()].indexOf(state.pkg);
  const current = list.querySelectorAll('.listrow')[activeIndex]?.querySelector('button');
  if(current){
    current.replaceChildren(icon('Check',15),'Aktif');
    current.disabled=true;
    current.className='ins-current';
  }
  const {wp,periode} = state.pkg.manifest;
  const go = button('Buka dasbor',()=>state.go('ringkas'),'ins-cta');
  go.append(icon('ArrowRight'));
  const identity = box('ins-profile',
    el('h2',wp?.nama||state.pkg.fileName),
    el('p',[wp?.npwp&&'NPWP '+wp.npwp,periode].filter(Boolean).join(' · ')));
  root.prepend(box('ins-active',icon('IdCard',28),identity,go));
  const firstNote = quality.querySelector('.notice');
  firstNote.prepend(icon(state.pkg.report.valid?'ShieldCheck':'Activity'));
  const sidebar = box('ins-side',list,drop,root.querySelector('.package-import-options'));
  root.append(box('ins-columns',quality,sidebar));
}

const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const series = [
  ['PPN','Penyerahan','Penyerahan PPN'], ['PPN','PPN keluaran'], ['PPN','PPN masukan'],
  ['PPH2126','Bruto','Bruto PPh 21/26'], ['PPH2126','PPh 21 dipotong'], ['PPH2126','PPh 26 dipotong'],
  ['UNIFIKASI','Dipungut/dipotong','PPh Unifikasi dipungut/dipotong'], ['UNIFIKASI','Disetor','PPh Unifikasi disetor']
];

// Only chart values already exposed by the latest available return. Gaps stay distinct from zero.
export function monthlySeries(pkg,year){
  if(!year)return [];
  const facts = periodFacts(pkg,year);
  const options = [];
  for(const [type,field,title=field] of series){
    const values = months.map((_,index)=>{
      const period = year+'-'+String(index+1).padStart(2,'0');
      return facts.find(row=>row.Jenis===typeNames[type] && row.Periode===period)?.[field];
    });
    if(values.some(Number.isFinite))options.push({title,values});
  }
  return options;
}

function comparison({pkg,year}){
  const options=monthlySeries(pkg,year);
  if(!options.length)return;
  const plot = box('ins-plot');
  const ticks = box('ins-scale');
  ticks.setAttribute('aria-hidden','true');
  const readout = el('p',null,'ins-value');
  readout.setAttribute('aria-live','polite');
  function show(key){
    const {values} = options[Number(key)];
    const actual = values.filter(Number.isFinite);
    const high = Math.max(0,...actual), low = Math.min(0,...actual);
    ticks.replaceChildren(el('span',high===low?'':'Rp'+count(high)),el('span','Rp'+count(low)));
    const scale = 100/(high-low||1), axis = high*scale;
    const selected = values.findLastIndex(Number.isFinite);
    plot.replaceChildren();
    function highlight(index){
      readout.replaceChildren(el('span',months[index]+' '+year),el('strong','Rp'+count(values[index])));
      for(const [i,bar] of [...plot.children].entries()){
        if(!bar.disabled)bar.setAttribute('aria-pressed',String(i===index));
      }
    }
    for(const [i,value] of values.entries()){
      const mark = button(months[i],()=>highlight(i),'ins-bar');
      mark.disabled = !Number.isFinite(value);
      const amount = mark.disabled?'Data tidak tersedia':'Rp'+count(value);
      mark.title = months[i]+' '+year+' · '+amount;
      mark.setAttribute('aria-label',mark.title);
      const column = box('ins-column');
      if(mark.disabled)column.textContent='—';
      else {
        const height = Math.abs(value)*scale;
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 28 100');
        svg.setAttribute('preserveAspectRatio','none');
        svg.setAttribute('aria-hidden','true');
        const rect = document.createElementNS(svg.namespaceURI,'rect');
        for(const [attr,v] of Object.entries({x:0,y:value>=0?axis-height:axis,width:28,height,rx:2}))
          rect.setAttribute(attr,String(v));
        svg.append(rect);
        if(value===0)column.textContent='0';
        else column.append(svg);
      }
      mark.prepend(column);
      plot.append(mark);
    }
    highlight(selected);
  }
  show('0');
  const picker = select(options.map(({title},i)=>[String(i),title]),'0',show,'Indikator');
  return box('ins-comparison',box('ins-chart-head',box('',el('h3','Perbandingan per masa'),readout),picker),
    box('ins-chart',ticks,plot),el('p','Angka berasal dari induk SPT versi terakhir yang tersedia. Tanda — berarti data tidak tersedia.','hint'));
}

function dashboard(root,state){
  const heading = root.firstElementChild;
  heading.classList.add('ins-dashboard');
  const summary = heading.nextElementSibling;
  if(!summary?.querySelector(':scope > .grid') || (state.section && state.section!=='ringkasan'))return;
  summary.classList.add('ins-overview');
  summary.querySelector('.notice')?.prepend(icon(state.pkg.report.valid?'ShieldCheck':'Activity',17));
  const chart = comparison(state);
  if(chart)summary.querySelector('.grid').after(chart);
}

export function decorate(state){
  const root = find('#screen');
  document.body.dataset.area = state.tab;
  find('#crumb').classList.toggle('work-path',state.tab==='kerja' && find('#crumb').textContent.includes('›'));
  document.body.classList.toggle('ins-empty',!state.pkg && state.tab==='muat');
  navigation(state);
  if(state.tab==='muat')importPanel(root,state);
  if(state.tab==='ringkas')dashboard(root,state);
}
