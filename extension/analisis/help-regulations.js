import {filterRegulations,regulationUrl} from '../regulation-filters.js';
import {box,button,card,el,field,select} from './ui.js';
import {availableRegulationCatalog,renderRegulationCatalogUpdate} from './help-regulation-update.js';
import {activeRateUpdate,rateForMonth} from './rate-updates.js';
import {rateUpdateTools} from './rate-updates-ui.js';
import {monthlyRates} from './tarif-sanksi.js';

const dateFormat=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});
const rateFormat=new Intl.NumberFormat('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});
const countFormat=new Intl.NumberFormat('id-ID');
const alphabetical=new Intl.Collator('id-ID',{sensitivity:'base'});

function showDate(date){
  const stamp=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(stamp)?dateFormat.format(stamp):'—';
}
function officialLink(value,text){
  const url=regulationUrl(value);
  if(!url)return el('span',text);
  const link=el('a',text);
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  return link;
}
function referenceTable(name,headings,rows){
  const table=el('table');
  table.setAttribute('aria-label',name);
  const head=table.createTHead().insertRow(),body=table.createTBody();
  for(const title of headings){
    const heading=el('th',title);heading.scope='col';head.append(heading);
  }
  for(const row of rows){
    const tr=body.insertRow();
    for(const value of row){
      const cell=tr.insertCell();
      if(value instanceof Node)cell.append(value);
      else if(value.length>48)cell.append(el('span',value,'table-value-text'));
      else cell.textContent=value;
    }
  }
  const region=box('scroll',table);
  region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','Area gulir '+name);
  return region;
}

function regulationReference(records,go){
  const keywords=el('input');
  keywords.type='search';keywords.placeholder='Contoh faktur, natura, atau PMK 15/2025';
  const reviewDate=el('input');
  reviewDate.type='date';
  const years=[...new Set(records.map(record=>record.date.slice(0,4)).filter(year=>/^\d{4}$/.test(year)))].sort().reverse();
  const topics=[...new Set(records.flatMap(record=>record.topics))].sort(alphabetical.compare);
  let year='',topic='';
  const feedback=el('p',null,'hint');
  feedback.setAttribute('role','status');
  const results=box('regulation-results');
  function draw(){
    const chosen=records.filter(record=>{
      if(topic&&!record.topics.includes(topic))return false;
      if(!reviewDate.value)return true;
      const dates=record.localUpdate;
      return dates?.start&&dates.end&&dates.start<=reviewDate.value&&dates.end>=reviewDate.value;
    });
    const matching=filterRegulations(chosen,{keyword:keywords.value,start:year?year+'-01-01':'',end:year?year+'-12-31':''});
    feedback.textContent=countFormat.format(matching.length)+' dari '+countFormat.format(records.length)+' rujukan';
    if(!matching.length){
      results.replaceChildren(el('p','Coba kata kunci lain atau ubah saringan tahun dan topik.','hint'));return;
    }
    const hasRecordedDates=matching.some(record=>record.localUpdate?.start||record.localUpdate?.end);
    const headings=['Nomor','Judul','Ditetapkan','Topik','Status pada sumber'];
    if(hasRecordedDates)headings.push('Mulai berlaku pada berkas','Akhir berlaku pada berkas');
    const rows=matching.map(record=>{
      const number=officialLink(record.url,record.number);
      const title=record.localUpdate?box('stack',el('span',record.title,'table-value-text'),el('small','Pembaruan katalog lokal','hint')):record.title;
      const row=[number,title,showDate(record.date),record.topics.join(' · ')||'—',record.status||'—'];
      if(hasRecordedDates)row.push(showDate(record.localUpdate?.start),showDate(record.localUpdate?.end));
      return row;
    });
    results.replaceChildren(referenceTable('Rujukan peraturan',headings,rows));
  }
  const controls=box('toolbar',field('Cari rujukan',keywords),
    select([['','Semua tahun'],...years],year,value=>{year=value;draw();},'Tahun penetapan'),
    select([['','Semua topik'],...topics],topic,value=>{topic=value;draw();},'Topik rujukan'));
  const hasCompletePeriods=records.some(record=>record.localUpdate?.start&&record.localUpdate.end);
  if(hasCompletePeriods)controls.append(field('Tanggal dalam masa berlaku pada berkas',reviewDate));
  controls.append(button('Buka tab Peraturan',()=>go('peraturan')));
  keywords.oninput=reviewDate.oninput=draw;
  const panel=card('Rujukan peraturan',
    el('p','Saringan tahun memakai tanggal penetapan. Periksa masa berlaku dan perubahan dalam naskah sumber untuk tanggal transaksi atau tindakan yang sedang ditelaah.'),
    hasCompletePeriods?el('p','Saringan tanggal dalam masa berlaku memakai rentang lengkap yang tercatat pada pembaruan katalog lokal.','hint'):null,
    controls,feedback,results);
  draw();return panel;
}

function rateReference(){
  const local=activeRateUpdate();
  const months=[...new Set([...monthlyRates.keys(),...(local?.rates.keys()??[])])].sort().reverse();
  const rows=months.map(month=>{
    const rate=rateForMonth(month);
    const active=local?.rates.has(month);
    return [monthFormat.format(new Date(month+'-01T00:00:00Z')),
      rate?rateFormat.format(rate.basisPoints/100)+'%':'—',
      rate?officialLink(rate.url,rate.decision):'—',
      active?rate?'Pembaruan sesi · '+rate.source:'Tidak dipakai pada sesi ini':'Katalog bawaan'];
  });
  return card('Tarif bunga bulanan',
    el('p','Tarif Pasal 13 ayat (2) yang tersedia untuk simulasi pada sesi ini. Pilih nomor keputusan untuk membuka rujukannya.'),
    referenceTable('Tarif bunga bulanan',['Bulan','Tarif per bulan','Keputusan Menteri Keuangan','Sumber tarif'],rows));
}

export function renderHelpRegulations(root,{go,repaint}){
  root.append(regulationReference(availableRegulationCatalog(),go),rateReference());
  rateUpdateTools(root,repaint);
  renderRegulationCatalogUpdate(root,repaint);
}
