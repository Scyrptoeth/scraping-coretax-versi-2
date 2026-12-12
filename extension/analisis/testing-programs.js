import {probisPrograms} from '../probis-guide.js';
import {specialProbisProfiles} from '../probis-special-catalog.js';
import {regulationCatalog} from '../regulation-corpus.js';
import {regulationKey} from '../regulation-filters.js';
import {compileProgramGroups,workflowPrograms} from './help-program-data.js';
import {annualGroups,annualMatches} from './help-program-annual.js';
import {periodicGroups,periodicMatches} from './help-program-periodic.js';
import {forensicGroups,forensicMatches} from './help-program-forensics.js';
import {workflowGroups,workflowMatches} from './help-program-workflow.js';
import {compare,count} from './model.js';
import {box,button,card,el,exportSheets,field,select} from './ui.js';

export const packageChecks=[
  {
    code:'SPT-VERSI',tax:'Lintas jenis',title:'Cocokkan versi SPT yang digunakan',
    check:'Kelompokkan daftar SPT menurut jenis dan masa. Bandingkan nomor pembetulan terakhir dengan versi yang digunakan di rekap.',
    data:'Daftar SPT dilaporkan, identitas versi dan masa pajak',place:'SPT → Daftar & isi SPT'
  },
  {
    code:'PPN-FAKTUR',tax:'PPN',title:'Telusuri perubahan faktur pada pembetulan',
    check:'Pasangkan faktur menurut nomor dokumen. Periksa selisih DPP dan PPN serta catat nomor yang kosong atau berulang.',
    data:'Dua versi lampiran faktur untuk masa yang sama',place:'SPT → Bandingkan versi'
  },
  {
    code:'PPN-REKAP',tax:'PPN',title:'Telusuri sumber pajak keluaran bulanan',
    check:'Bandingkan nilai pajak keluaran pada rekap dengan induk SPT masa yang sama. Catat isian yang dipakai jika ada nilai pengganti.',
    data:'Induk SPT Masa PPN dan rekap PPN',place:'SPT → Ringkasan SPT'
  },
  {
    code:'PPH-POTPUT',tax:'PPh',title:'Cocokkan potongan dan pungutan per pasal',
    check:'Pilih satu masa dan satu pasal yang datanya tersedia. Telusuri angka rekap ke bagian SPT asal dan cocokkan jumlahnya.',
    data:'Rekap PPh potong/pungut dan bagian SPT asal',place:'SPT → Ringkasan SPT'
  },
  {
    code:'BT-01',tax:'PPh',title:'Rekonsiliasi bukti potong terbitan',
    check:'Cocokkan nomor bukti yang berlaku dengan lampiran SPT Masa versi terakhir untuk masa dan jenis yang sama. Telusuri selisih ke berkas sumber dan periksa cakupan sebelum menyimpulkan.',
    data:'Bukti potong terbitan dan lampiran SPT Masa PPh 21/26 atau Unifikasi',place:'Kertas Kerja → BT-01',route:['kerja','bt01']
  },
  {
    code:'BT-02',tax:'PPh',title:'Rekonsiliasi setoran bukti potong',
    check:'Bandingkan PPh pada bukti potong terbitan yang berlaku dengan setoran buku besar menurut masa pajak dan kode akun pajak (KAP). Telusuri selisih ke sumber dan telaah catatan transaksi.',
    data:'Bukti potong terbitan dan setoran buku besar',place:'Kertas Kerja → BT-02',route:['kerja','bt02']
  }
];

const knownReferences={
  'REG-FORMAL':['PMK','81 Tahun 2024'],
  'REG-RUJUKAN':['PMK','15 Tahun 2025'],
  'TEL-REVIEW':['SE','SE-08/PJ/2012'],
  'HIT-REKAP':['ND','ND-306/PJ.04/2020']
};
const referenceIndex=new Map(regulationCatalog.map(record=>[record.key,record]));
const packageTabs=new Set(['ringkas','profil','spt','kerja','tabel']);
const sourceLabel=p=>p.coretaxOnly?'Data Coretax saja':'Perlu dokumen atau acuan tambahan';
const comparisonMatches=new Map();
for(const matches of [annualMatches,periodicMatches,forensicMatches,workflowMatches]){
  for(const [code,ids] of Object.entries(matches)){
    const previous=comparisonMatches.get(code)||[];
    comparisonMatches.set(code,[...previous,...ids]);
  }
}
export const supplementaryPrograms=compileProgramGroups([...workflowGroups,...annualGroups,...periodicGroups,...forensicGroups]);

export const testingPrograms=[
  ...[...workflowPrograms,...supplementaryPrograms].map(p=>{
    const id=knownReferences[p.code];
    const reference=id?(referenceIndex.get(regulationKey(...id))||{number:id[1]}):undefined;
    return {...p,reference};
  }),
  ...probisPrograms.map(p=>({
    code:p.code,title:p.title,tax:'Lintas jenis',stage:'Sektor',check:p.check,
    data:[...p.documents.map(([,name])=>name),...p.coretaxSources].join(' · '),
    place:'Probis → Untuk WP ini',route:['probis'],coretaxOnly:false
  })),
  ...packageChecks.map(p=>({...p,stage:'Rekonsiliasi',route:p.route??['spt',p.code==='PPN-REKAP'||p.code==='PPH-POTPUT'?'ringkasan':'daftar'],coretaxOnly:true})),
  ...specialProbisProfiles.flatMap(profile=>profile.details.tests.map(([title,check],index)=>({
    code:profile.guide.code+'-'+(index+1),title,tax:'Lintas jenis',stage:'Modus',check,profile:profile.title,codeHints:profile.codeHints,
    data:profile.guide.documents.filter(([id])=>profile.guide.documentChecks.get(id)===check).map(([,name])=>name).join(' · '),
    place:'Probis → Profil khusus',route:['probis'],coretaxOnly:false
  })))
].map(program=>({...program,
  comparisonCodes:[...(program.comparisonCodes||[]),...(comparisonMatches.get(program.code)||[])]
}));

const programsByCode=new Map(testingPrograms.map(program=>[program.code,program]));
export const programForCode=code=>programsByCode.get(code);
const stageNames=[...new Set(testingPrograms.map(p=>p.stage))].sort(compare);
const matchesText=new Map(testingPrograms.map(p=>[p,
  [p.code,p.stage,p.tax,p.profile,p.title,p.check,p.data,p.place,p.index,p.reference?.number,p.reference?.short,
    ...(p.reference?.aliases||[]),...(p.codeHints||[])].join(' ').toLocaleLowerCase('id')
]));
export function findTestingPrograms({query='',stage='',coretaxOnly=false}={}){
  const input=query.toLocaleLowerCase('id').trim();
  const terms=input.split(/\s+/).filter(Boolean);
  const exact=testingPrograms.find(p=>p.code.toLocaleLowerCase('id')===input);
  return (exact?[exact]:testingPrograms).filter(p=>(!stage||p.stage===stage)&&(!coretaxOnly||p.coretaxOnly)
    &&terms.every(term=>matchesText.get(p).includes(term)));
}

function destination(p,hasPackage){
  const [tab,section]=p.route;
  const needsPackage=packageTabs.has(tab)||tab==='muat'&&section==='mutu';
  const link=el('a',p.place);
  link.href=needsPackage&&!hasPackage?'#/muat':'#/'+p.route.map(encodeURIComponent).join('/');
  if(needsPackage&&!hasPackage)link.title='Muat paket untuk membuka '+p.place;
  return link;
}

export function renderTestingPrograms(root,{hasPackage=false,plan}={}){
  const query=el('input');
  query.type='search';
  query.placeholder='Contoh persediaan, bukti potong, atau sawit';
  const only=el('input');
  only.type='checkbox';
  const filter=el('label');
  filter.append(only,document.createTextNode(' Dapat dilakukan dengan data Coretax saja'));
  const header=['Kode','Tahap','Pajak','Nama','Prosedur','Data yang diperlukan','Indeks KKP','Rujukan','Menu di pemutar'];
  const result=el('p',null,'hint');
  result.setAttribute('role','status');
  const content=box('scroll');
  content.tabIndex=0;
  content.setAttribute('role','region');
  content.setAttribute('aria-label','Area gulir program pengujian');
  const stage=select([['','Semua tahap'],...stageNames],'',render,'Tahap pengujian');
  const stageSelect=stage.querySelector('select');
  let rows=[];
  const planMessage=el('p',null,'hint');
  planMessage.setAttribute('role','status');
  const planTools=plan?box('program-plan-tools',el('p',plan.wp),box('toolbar',
    select(plan.years,plan.year,value=>{plan.setYear(value);planMessage.textContent='';render();},'Tahun daftar uji'),
    button('Buka daftar uji di KKP',plan.open)),planMessage):
    el('p','Pilih paket WP yang lulus pemeriksaan integritas dan tahun pajak untuk menambahkan prosedur ke KKP.','hint');
  function referenceText(p){return p.reference?[p.reference.number,p.reference.url].filter(Boolean).join(' · '):'';}
  const exportButton=button('Unduh hasil ke Excel',()=>{
    const values=rows.map(p=>[p.code,p.stage,p.tax,[p.title,p.profile].filter(Boolean).join(' · '),p.check,
      sourceLabel(p)+' · '+p.data,p.index||'',referenceText(p),p.place]);
    return exportSheets([{name:'Program pengujian',rows:[header,...values]}],'Program pengujian');
  });
  function render(){
    rows=findTestingPrograms({query:query.value,stage:stageSelect.value,coretaxOnly:only.checked});
    exportButton.disabled=!rows.length;
    result.textContent=count(rows.length)+' dari '+count(testingPrograms.length)+' prosedur';
    if(!rows.length){
      content.replaceChildren(el('p','Tidak ada prosedur yang cocok. Ubah kata kunci atau saringan.'));
      return;
    }
    const table=el('table');
    table.setAttribute('aria-label','Program pengujian');
    const heading=table.createTHead().insertRow();
    for(const label of (plan?['Daftar uji',...header]:header)){
      const cell=el('th',label);cell.scope='col';heading.append(cell);
    }
    const body=table.createTBody();
    const selected=plan?.tests()||{};
    for(const p of rows){
      const row=body.insertRow();
      if(plan){
        const cell=row.insertCell();
        const action=button('Tambahkan',()=>{
          if(plan.add(p.code))planMessage.textContent=p.code+' · '+p.title+' masuk daftar uji.';
          cell.textContent='Ditambahkan';
        });
        action.setAttribute('aria-label','Tambahkan '+p.code+' ke daftar uji');
        if(selected[p.code])cell.textContent='Ditambahkan';
        else cell.append(action);
      }
      for(const value of [p.code,p.stage,p.tax])row.insertCell().textContent=value;
      const title=el('span',null,'table-value-text');
      title.append(el('strong',p.title));
      if(p.profile)title.append(el('small','\n'+p.profile,'hint'));
      row.insertCell().append(title);
      row.insertCell().append(el('span',p.check,'table-value-text'));
      const evidence=el('span',null,'table-value-text');
      evidence.append(el('strong',sourceLabel(p)),el('span','\n'+p.data));
      row.insertCell().append(evidence);
      row.insertCell().textContent=p.index||'—';
      const reference=row.insertCell();
      if(p.reference?.url){
        const link=el('a',p.reference.number);
        link.href=p.reference.url;link.target='_blank';link.rel='noopener noreferrer';
        reference.append(link);
      }else reference.textContent=p.reference?.number||'—';
      row.insertCell().append(destination(p,hasPackage));
    }
    content.replaceChildren(table);
  }
  query.oninput=render;only.onchange=render;
  root.append(card('Program pengujian',el('p','Pilih langkah sesuai tahap penelaahan. Kolom Data yang diperlukan menunjukkan apakah paket Coretax cukup untuk uji atau perlu dokumen tambahan. Menu di pemutar mengarahkan Anda ke sumber yang tersedia.','hint'),
    planTools,box('toolbar',field('Cari prosedur',query),stage,filter,exportButton),result,content));
  render();
}
