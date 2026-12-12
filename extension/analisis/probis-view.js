import {typeNames} from './model.js';
import {box,button,card,detail,el,field,select} from './ui.js';
import {probisProfileLabel,relatedProbisProfiles} from './probis-profiles.js';
import {packageChecks} from './testing-programs.js';

const directory='https://putusan3.mahkamahagung.go.id/direktori/index/kategori/pajak-2.html';

function sourceLink({title,url}) {
  const anchor=el('a',title);
  anchor.href=url;
  anchor.target='_blank';
  anchor.rel='noopener noreferrer';
  return anchor;
}

function list(items) {
  const ul=el('ul');
  ul.append(...items.map(item=>el('li',item)));
  return ul;
}

function labelledList(items,cls) {
  const dl=el('dl',null,cls);
  for(const [label,text] of items)dl.append(box('',el('dt',label),el('dd',text)));
  return dl;
}

export function probisSignals(scope,forms) {
  if(!scope)return null;
  const types=[...new Set(forms.filter(form=>form.year===scope.year).map(form=>typeNames[form.type]||'Jenis SPT lainnya'))];
  const evidence=scope.source?.guide;
  const panel=box('probis-notes',el('p',evidence?
    'KLU dari paket · '+evidence.code:'KLU utama untuk tahun ini belum dapat ditentukan dari paket.'));
  panel.append(el('p',types.length?'Jenis SPT terbaca · '+types.join(', '):'Paket belum memuat formulir SPT yang dapat dibaca untuk tahun ini.'),
    el('p','Gunakan data ini untuk memilih bahan yang akan diperiksa. Penentuan kegiatan dan temuan memerlukan bukti transaksi.','hint'));
  return detail('Data Coretax dan SPT · '+scope.year,panel);
}

function leadBrowser(leads) {
  const query=el('input'),status=el('p',null,'hint'),results=box('probis-leads');
  query.type='search';query.placeholder='Misalnya stok atau faktur';
  status.setAttribute('aria-live','polite');
  const statuses=[...new Set(leads.map(item=>item.status))];
  const taxes=[...new Set(leads.flatMap(item=>item.tax.split(' dan ')))];
  const statusFilter=select([['','Semua status'],...statuses],'',render,'Status sumber');
  const taxFilter=select([['','Semua jenis'],...taxes],'',render,'Jenis pajak untuk modus');
  query.addEventListener('input',render);
  function render(){
    const state=statusFilter.querySelector('select').value,tax=taxFilter.querySelector('select').value;
    const terms=query.value.toLocaleLowerCase('id').trim().split(/\s+/).filter(Boolean);
    const items=leads.filter(item=>(!state||item.status===state)&&(!tax||item.tax.split(' dan ').includes(tax))&&
      terms.every(term=>[item.title,item.tax,item.evidence,item.source?.title||''].join(' ').toLocaleLowerCase('id').includes(term)));
    status.textContent=items.length?items.length+' dari '+leads.length+' butir':'Tidak ada modus yang cocok dengan saringan.';
    results.replaceChildren(...items.map(item=>box('probis-lead',
      box('probis-lead-title',el('h3',item.title),el('span',item.status,'probis-source-status')),
      el('p',item.tax,'hint'),el('p',item.evidence),item.source&&sourceLink(item.source))));
  }
  render();
  return box('probis-notes',el('p','Butir di bawah membantu memilih transaksi dan dokumen untuk ditelusuri.','hint'),
    box('probis-filters',statusFilter,taxFilter,field('Cari modus',query)),status,results);
}

export function probisSections(profile,{documents,calculator,classification,classificationLaw,openProfile,openPrograms}) {
  const {guide,details={}}=profile;
  const edition=profile.edition==='KLU Z'?'KLU khusus orang pribadi':profile.edition?'KBLI '+profile.edition:'Panduan kegiatan';
  const overview=card('Proses bisnis',el('p',edition,'hint'),el('h3',probisProfileLabel(profile),'probis-profile-title'),
    profile.detailCode&&profile.detailCode!==profile.code&&el('p','Panduan penelusuran mengikuti cakupan KBLI '+profile.detailCode+'.','hint'),
    details.overview&&el('h3','Gambaran umum'),
    (details.overview||!details.stages?.length)&&el('p',details.overview||guide.flow,'probis-overview'),
    profile.edition&&!details.overview&&el('p','Uraian klasifikasi mengikuti katalog. Langkah penelusuran di bawah memakai panduan umum.','hint'));
  if(details.stages?.length){
    const stages=el('ol',null,'probis-stages');
    for(const step of details.stages){
      const item=el('li');
      if(Array.isArray(step))item.append(el('strong',step[0]),el('p',step[1]));
      else item.textContent=step;
      stages.append(item);
    }
    overview.append(el('h3','Rantai usaha'),stages);
  }
  if(details.context?.length)overview.append(labelledList(details.context,'probis-context'));
  if(details.volume?.length)overview.append(el('h3','Pemicu volume'),list(details.volume));
  if(details.benchmark)overview.append(box('probis-notes',sourceLink(details.benchmark),el('p',details.benchmark.note,'hint')));
  if(details.risks?.length)overview.append(el('h3','Titik rawan'),list(details.risks));
  const topics=card('Titik krusial dan aturan',
    details.topics?.length?list(details.topics):el('p','Identifikasi jenis transaksi, masa, dan dokumen sebelum menelusuri aturan yang berlaku.'),
    ...(details.rules||[]).map(rule=>box('probis-reference',sourceLink(rule),el('p',rule.use,'hint'))));
  const leads=details.leads||[{title:guide.title,tax:'Lintas jenis',status:'Hipotesis',evidence:guide.check}];
  const checks=details.tests||[[guide.title,guide.check]];
  const reviewedCases=details.cases||[];
  const relatedProfiles=relatedProbisProfiles.filter(item=>item.id!==profile.id&&item.guide!==profile.guide);
  return [
    ['process','Proses bisnis',overview],
    ['rules','Titik krusial dan aturan',topics],
    ['leads','Modus ('+leads.length+')',card('Modus',leadBrowser(leads))],
    ['checks','Uji data ('+checks.length+')',card('Uji data',labelledList(checks,'probis-checks'))],
    ['documents','Dokumen',documents],
    ['classification','Padanan dan jebakan kode',card('Padanan dan jebakan kode',
      el('p','Periksa uraian kegiatan dan edisi KBLI. Satu kode lama dapat memiliki lebih dari satu padanan.'),
      details.classificationHint&&el('p',details.classificationHint,'hint'),
      classification)],
    ['klu','Uji KLU utama',calculator],
    ['cases','Putusan ('+reviewedCases.length+')',card('Putusan dan kasus',
      ...reviewedCases.map(item=>box('probis-reference',sourceLink(item),el('p',item.note,'hint'))),
      !reviewedCases.length&&el('p','Belum ada putusan yang diverifikasi untuk profil ini.'),
      sourceLink({title:'Cari perkara pajak di Direktori Putusan MA',url:directory}))],
    ['library','Lintas sektor ('+relatedProfiles.length+')',card('Pustaka lintas sektor',
      ...relatedProfiles.map(item=>box('probis-reference',button(item.title,()=>openProfile(item.id),'probis-text-button'),el('p',item.guide.check,'hint'))))],
    ['standards','Uji standar',card('Uji standar lintas sektor',
      labelledList(packageChecks.map(check=>[check.title,check.check]),'probis-checks'),
      el('p','Catat sumber, masa dan satuan sebelum mempertemukan data dari dua berkas.','hint'),
      box('toolbar',classificationLaw,openPrograms&&button('Buka program pengujian',openPrograms)))],
    ['sources','Catatan sumber',card('Catatan sumber dan cakupan',
      el('p','Uraian proses, modus dan uji data adalah panduan penelusuran Versi 2. Gunakan dokumen yang relevan untuk menilai kegiatan WP.'),
      el('p',details.sourceNote||'Profil ini memakai panduan awal untuk sektor terpilih. Rujukan sektoral terperinci belum tersedia.','hint'))]
  ];
}

export function probisWorkspace(sections) {
  const navigation=el('aside',null,'probis-index');
  navigation.setAttribute('aria-label','Bagian profil Probis');
  navigation.append(el('p','Bagian profil','probis-index-title'));
  const content=box('probis-content');
  for(const [id,label,section] of sections){
    const heading=section.querySelector('h2');
    heading.id='probis-'+id;
    heading.tabIndex=-1;
    navigation.append(button(label,()=>{
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    },'probis-index-link'));
    content.append(section);
  }
  return box('probis-workspace',navigation,content);
}
