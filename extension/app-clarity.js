import './app-main.js';
import {readCaptureId} from './app-data.js';
import {icons} from './app-icons.js';

const $ = id => document.getElementById(id);
const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const icon = (name, size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const steps = ['Penugasan','Cakupan data','Cara menarik','Konfirmasi'];
const descriptions = [
  'Tentukan satu wajib pajak dan lengkapi identitas petugas sesuai penugasan.',
  'Pilih masa pajak, jenis SPT, dan sumber data yang ingin Anda sertakan.',
  'Gunakan beranda Coretax atau tambahkan tabel dan berkas yang sudah tersedia.',
  'Periksa kembali identitas WP dan cakupan data sebelum memulai penarikan.'
];
const text = (id,value) => {$(id).textContent=value};
const show = (id,visible) => {$(id).hidden=!visible};
const listen = (id,fn) => $(id)?.addEventListener('click',fn);
const emit = (node,name) => node.dispatchEvent(new Event(name,{bubbles:true}));
const picked = key => all('#'+key+' input:checked');
const isBusy = () => !$('pause').hidden;
const formSteps = ['penugasan','data-yang-ditarik','cara-menarik','tarik-data'];

for(const node of all('i[data-icon]')) node.outerHTML=icon(node.dataset.icon, Number(node.dataset.size));
const manifest=globalThis.chrome?.runtime?.getManifest?.();
if(manifest) text('app-version','Scraping Coretax V2 · '+manifest.version);

const categories = ['UserRound','Contact','Files','FileText','LibraryBig','ClipboardCheck','Sheet'];
all('#sources .group').forEach((group,i)=>{
  const box=document.createElement('details');
  const label=document.createElement('summary');
  label.innerHTML=icon(categories[i],17)+'<strong>'+group.firstChild.textContent+'</strong><small></small>'+icon('ChevronDown',17);
  group.firstChild.remove();
  const items=document.createElement('div');
  items.className='group-options';
  items.append(...group.childNodes);
  box.append(label,items);
  group.append(box);
});
let currentStep=0;
const stepError = (i) => {
  if(i===0){
    try{if(!readCaptureId($('ids').value))return ['ids','Masukkan satu NPWP untuk melanjutkan.'];}
    catch(e){return ['ids',e.message];}
    if(!$('officer').value.trim())return ['officer','Isi nama penarik untuk berita acara.'];
    const letter=$('letter').value.trim();
    if(letter && $('basis').value!=='RUTIN' && (letter.length<6 || !/\d/.test(letter)))return ['letter','Nomor surat perlu memuat angka dan sedikitnya 6 karakter.'];
  }
  if(i===1){
    if(months() < 1)return ['month-end','Masa akhir tidak boleh mendahului masa awal.'];
    if(!picked('sources').length)return ['sources','Pilih sedikitnya satu sumber data.'];
    if(picked('sources').some(n=>n.value.startsWith('spt'))&&!picked('forms').length)return ['forms','Pilih sedikitnya satu jenis SPT.'];
  }
};
const months = () => (+$('year-end').value- +$('year-start').value)*12 + +$('month-end').value- +$('month-start').value +1;
function displayMonth(edge) {
  return $('month-'+edge).selectedOptions[0].textContent.slice(0,3)+' '+$('year-'+edge).value;
}
function sync() {
  const invalid = !$('ids').validity.valid;
  const active = isBusy();
  $('ids').setAttribute('aria-invalid',String(invalid));
  $('id-status').classList.toggle('issue',invalid);
  const npwp = invalid ? '' : readCaptureId($('ids').value);
  text('company-id',npwp||'Isi NPWP pada penugasan');
  text('dates',months()<1?'Periksa periode':months()===1?displayMonth('start'):displayMonth('start')+' – '+displayMonth('end'));
  for (const [key,part,total,unit] of [['forms','form-count','type-total','jenis'],['sources','source-count','source-total','sumber']]){
    const selected=picked(key).length;
    const max=all('#'+key+' input').length;
    text(part, selected+' / '+max);
    text(total,selected+' dari '+max+' '+unit);
    document.querySelector('[data-select="'+key+'"]').textContent=selected===max?'Hapus pilihan':'Pilih semua';
  }
  for(const group of all('.group')){
    const chosen=all('input:checked',group).length;
    group.querySelector('small').textContent=chosen+' / '+all('input',group).length;
    group.classList.toggle('none',chosen===0);
  }
  for(const id of ['reset','next','back']) $(id).disabled=active;
  $('reset').disabled=active||$('ids').readOnly;
  $('tarik-data').classList.toggle('busy',active);
  for(const btn of all('[data-step]')) btn.disabled=active;
  if(active && currentStep!==3) step(3,false,true);
}
function notify(msg){
  text('notice',msg);
  setTimeout(()=>{if($('notice').textContent===msg)text('notice','');},5200);
}
function showExtra(on){
  show('extra',on);
  $('more').setAttribute('aria-expanded',String(on));
  $('more').innerHTML=icon(on?'ChevronDown':'Plus',16)+'Detail penugasan <span>(opsional)</span>';
}
listen('more',()=>showExtra($('extra').hidden));
function step(index, scroll=true, restoring=false) {
  if(!restoring && index>currentStep)for(let i=0;i<index;i++){
    const error=stepError(i);
    if(error){
      step(i,false);
      if(error[0]==='letter')showExtra(true);
      const target=$(error[0]);
      const field=target.querySelector('input')||target;
      const group=field.closest('details');
      if(group)group.open=true;
      field.focus();
      notify(error[1]);return;
    }
  }
  currentStep=index;
  formSteps.forEach((section,i)=>show(section,i===index));
  text('guide-title',steps[index]);
  text('guide-description',descriptions[index]);
  show('back',index>0);
  show('reset',index===0);
  show('next',index<3);
  for(const [i,item] of all('[data-step]').entries()){
    item.classList.toggle('done',i<index);
    item.firstChild.innerHTML=i<index?icon('Check',17):i+1;
    if(index===i)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  }
  if(index<3) $('next').querySelector('span').textContent='Lanjut ke '+steps[index+1].toLowerCase();
  if(scroll) sync();
  if(scroll){
    const heading=$('guide-title');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}
function closeMenus(){
  show('tools-menu',false);$('tools').setAttribute('aria-expanded','false');
}
function go(name) {
  closeMenus();
  if(name!=='capture') text('notice','');
  for(const page of all('.screen')) page.hidden=page.id!=='page-'+name;
  for(const item of all('nav [data-page]')) {
    if(item.dataset.page===name)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
}
for(const el of all('[data-page]'))el.onclick=()=>go(el.dataset.page);
for(const el of all('[data-step]'))el.onclick=()=>step(+el.dataset.step);
for(const el of all('[data-select]'))el.onclick=()=>{
  const group=$(el.dataset.select);
  const check=!!group.querySelector('input:not(:checked)');
  for(const input of all('input',group)) input.checked=check;
  emit(group,'change');
};
listen('back',()=>step(currentStep-1));
listen('next',()=>step(currentStep+1));
listen('tools',()=>{show('tools-menu',$('tools-menu').hidden);$('tools').setAttribute('aria-expanded',String(!$('tools-menu').hidden));});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});
document.addEventListener('click',e=>{if(!e.target.closest('#tools,#tools-menu'))closeMenus();});

listen('reset',()=>{
  for(const key of ['ids','officer','letter','date','nip']) $(key).value='';
  for(const key of ['role','basis']) $(key).selectedIndex=0;
  $('consent').checked=false;
  emit($('basis'),'change');
  emit($('ids'),'input');
  emit($('consent'),'change');
  showExtra(false);
  $('ids').focus();
});
for(const event of ['change','input']) $('workspace').addEventListener(event,()=>queueMicrotask(sync));
const state = new MutationObserver(sync);
state.observe($('id-status'),{childList:true});
state.observe($('pause'),{attributes:true,attributeFilter:['hidden']});
state.observe($('queue'),{childList:true});
new MutationObserver(()=>{
  if($('preview-box').children.length) $('preview-box').scrollIntoView({block:'start'});
}).observe($('preview-box'),{childList:true});

function labelCells(container){
  for(const table of all('table',container)){
    const labels=all('thead th',table).map(cell=>cell.textContent);
    for(const row of all('tbody tr',table)){
      Array.from(row.cells).forEach((cell,i)=>{cell.dataset.label=labels[i];});
    }
  }
}
new MutationObserver(()=>{
  labelCells($('results'));
  const count=all('#results .capture-table:first-child tbody tr').length;
  text('result-count',count);
  show('result-count',count>0);
  show('view-result',count>0);
}).observe($('results'),{childList:true});
step(0,false);
go('capture');
sync();
