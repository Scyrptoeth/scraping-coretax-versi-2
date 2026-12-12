import {analysisFields,findingsFor,findingKey,scopeDefaults,scopeOptions} from './findings.js';
import {getSpecialProbisProcedure,getSpecialProbisProfile} from '../probis-special-catalog.js';
import {publicGuide} from '../probis-guide.js';
import {documentIndexLabel,documentTaxes,requestSource} from './document-requests-output-model.js';
import {reviewStates} from './indication-review.js';
import {programForCode} from './testing-programs.js';
import {count,worksheet} from './model.js';
import {fieldValue,sourceLabel,sourceText} from './display-fields.js';
import {box,el,button,select,detail} from './ui.js';

const keyOf=(group,id)=>JSON.stringify([group,id]);
export const rowIdentity=row=>row.kkpLine?'indeks/'+row.kkpLine:row.teamId;
export function markEdit(work,group,id,before,after){
  if(arguments.length===5&&equal(before,after))return;
  if(group==='rows'&&after?.kkpLine&&work.clearedRows)work.clearedRows=work.clearedRows.filter(line=>line!==after.kkpLine);
  const key=keyOf(group,id),time=new Date().toISOString();
  work.auditLog??=readAudit(undefined,work.editTimes);
  (work.editTimes??={})[key]=time;
  const action=group==='rows'&&before?.kkpLine&&after===null?'reset':
    group==='indexDocuments'&&before&&after===null?'removeDocument':
    group==='programTests'&&before&&after===null?'removeProgramTest':undefined;
  work.auditLog.push({event:crypto.randomUUID(),key,time,...(action?{action}:{})});
}

export function nextIndexDocumentNumber(work){
  const highest=(work.indexDocuments||[]).reduce((n,d)=>Math.max(n,d.number),0);
  const next=(work.removedDocuments||[]).reduce((n,id)=>Math.max(n,id),highest)+1;
  if(!Number.isSafeInteger(next))throw Error('Nomor permintaan dokumen berikutnya melampaui batas.');
  return next;
}

export function clearIndexDocument(work,number){
  const previous=work.indexDocuments.find(d=>d.number===number);
  if(!previous)return;
  work.indexDocuments=work.indexDocuments.filter(d=>d.number!==number);
  (work.removedDocuments??=[]).push(number);
  markEdit(work,'indexDocuments',String(number),previous,null);
}

export function readRemovedDocuments(input,documents){
  if(input===undefined)return [];
  const active=new Set(documents.map(d=>d.number));
  if(!Array.isArray(input)||input.some(n=>!Number.isSafeInteger(n)||n<1||active.has(n))||new Set(input).size!==input.length)
    throw Error('Periksa nomor permintaan dokumen yang dihapus.');
  return input.slice();
}

export function clearIndexReview(work,line){
  const i=work.rows.findIndex(r=>r.kkpLine===line.id);
  if(i<0)return;
  const row=work.rows[i];
  if(Object.hasOwn(line,'refundCode'))throw Error('Riwayat telaah kode pilihan dikelola pada lembar kode.');
  work.rows.splice(i,1);
  (work.clearedRows??=[]).push(line.id);
  markEdit(work,'rows',rowIdentity(row),row,null);
}

export function readClearedRows(ids,rows,index){
  if(ids===undefined)return [];
  const occupied=new Set(rows.map(r=>r.kkpLine));
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!index.byId.has(id)||occupied.has(id)||
    Object.hasOwn(index.byId.get(id),'refundCode'))||new Set(ids).size!==ids.length)
    throw Error('Daftar baris yang dikembalikan ke belum diuji tidak cocok dengan indeks pada paket.');
  return ids.slice();
}

export function identifyRows(rows){
  const seen=new Set(), counts=new Map();
  return rows.map(row=>{
    if(row.kkpLine){
      const key=rowIdentity(row);
      if(seen.has(key))throw Error('Identitas butir indeks digunakan dua kali.');
      seen.add(key);return row;
    }
    const lineage=JSON.stringify([row.topik,row.sumber]);
    const ordinal=(counts.get(lineage)||0)+1;
    counts.set(lineage,ordinal);
    const teamId=row.teamId??'lama/'+JSON.stringify([row.topik,row.sumber,ordinal]);
    if(typeof teamId!=='string'||!teamId||!(teamId.startsWith('lama/')||/^manual\/[a-f0-9-]{36}$/i.test(teamId))||seen.has(teamId))
      throw Error('Identitas butir kerja tidak sah atau digunakan dua kali.');
    seen.add(teamId);return {...row,teamId};
  });
}
function equal(a,b){
  if(a===b)return true;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
const labels={rows:'Butir pengujian',drafts:'Konsep dokumen',analysis:'Isian KKA',dispositions:'Status temuan',
  scopes:'Lingkup temuan',indexNotes:'Telaah indeks',indexDocuments:'Permintaan dokumen',documentScope:'Cakupan SP2',simulation:'Simulasi ketetapan',schedule:'Jadwal pemeriksaan',business:'Probis dan uji KLU',benchmark:'Acuan benchmark',
  indicationReviews:'Telaah indikasi',indicationLoanRate:'Bunga skenario piutang afiliasi',programTests:'Daftar uji'};
const reviewTogether=new Set(['drafts','simulation','schedule','documentScope','indexDocuments','business','benchmark','indicationReviews','indicationLoanRate','programTests']);
function validTime(time){
  return typeof time==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(time)&&
    Number.isFinite(Date.parse(time))&&new Date(time).toISOString()===time;
}
export function readAudit(log,times={}){
  if(log===undefined)return Object.entries(times||{}).map(([key,time])=>({event:'lama/'+key+'/'+time,key,time}));
  if(!Array.isArray(log))throw Error('Format riwayat perubahan tidak dikenali.');
  const seen=new Set();
  return log.map(r=>{
    let pair;try{pair=JSON.parse(r?.key);}catch{/* Reject malformed record keys below. */}
    if(!Array.isArray(pair)||pair.length!==2||!Object.hasOwn(labels,pair[0])||typeof pair[1]!=='string'||
        !validTime(r.time)||typeof r.event!=='string'||seen.has(r.event)||
        !(r.event==='lama/'+r.key+'/'+r.time||/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(r.event)))throw Error('Periksa waktu, identitas butir, dan penanda riwayat perubahan.');
    if(r.action!==undefined&&!(r.action==='reset'&&pair[0]==='rows'&&pair[1].startsWith('indeks/'))&&
        !(r.action==='removeDocument'&&pair[0]==='indexDocuments'&&/^[1-9]\d*$/.test(pair[1]))&&
        !(r.action==='removeProgramTest'&&pair[0]==='programTests'&&pair[1].trim()))
      throw Error('Jenis perubahan pada jejak audit tidak dikenali.');
    seen.add(r.event);return {event:r.event,key:r.key,time:r.time,...(r.action?{action:r.action}:{})};
  });
}
function joinAudit(a,b){
  const events=new Map();
  for(const r of [...readAudit(a.auditLog,a.editTimes),...readAudit(b.auditLog,b.editTimes)]){
    const previous=events.get(r.event);
    if(previous&&(previous.key!==r.key||previous.time!==r.time))throw Error('Dua riwayat memuat penanda perubahan yang sama dengan isi berbeda.');
    if(!previous||r.action)events.set(r.event,r);
  }
  return [...events.values()].sort((x,y)=>x.time.localeCompare(y.time));
}
export function workAuditRows(work,index){
  const known=records(work);
  return readAudit(work.auditLog,work.editTimes).map(r=>{
    const [group,id]=JSON.parse(r.key);
    const record=known.get(r.key)||{group,id};
    return {'Waktu (UTC)':index?fieldValue('Timestamp',r.time):r.time,Bagian:labels[group],Butir:index?recordTitle(record,index):record.title||id,
      Catatan:r.action==='reset'?'Baris dikembalikan ke belum diuji':r.action==='removeDocument'?'Permintaan dokumen dihapus':
        r.action==='removeProgramTest'?'Prosedur dilepas dari daftar uji':r.event.startsWith('lama/')?'Sunting terakhir yang tercatat pada berkas lama':'Isian disunting'};
  });
}
function programTitle(code){
  const program=programForCode(code);
  return program?code+' · '+program.title:code;
}
function records(work){
  const map=new Map();
  function add(group,id,title,value){
    const key=keyOf(group,id);
    if(map.has(key))throw Error('Ditemukan identitas ganda di '+labels[group]+'.');
    map.set(key,{group,id,title,value,time:work.editTimes?.[key]||''});
  }
  for(const r of identifyRows(work.rows||[]))add('rows',rowIdentity(r),r.topik,r);
  for(const id of work.clearedRows||[])add('rows','indeks/'+id,'Belum diuji · '+id,null);
  for(const d of work.drafts||[])add('drafts',d.id,d.type+' · '+(d.number||d.year),d);
  for(const d of work.indexDocuments||[])add('indexDocuments',String(d.number),'DOK.'+d.number+' · '+d.name,d);
  for(const n of work.removedDocuments||[])add('indexDocuments',String(n),'DOK.'+n+' · Dihapus',null);
  for(const [code,test] of Object.entries(work.programTests||{}))add('programTests',code,programTitle(code),test);
  if(work.documentScope)add('documentScope','sp2','Jenis pemeriksaan dan jenis pajak',work.documentScope);
  for(const group of ['analysis','dispositions','indexNotes','scopes','business','indicationReviews']){
    for(const [id,value] of Object.entries(work[group]||{})){
      if(group==='scopes'&&value===scopeDefaults[id]&&!work.editTimes?.[keyOf(group,id)])continue;
      add(group,id,id,value);
    }
  }
  const sim=work.simulation;
  if(sim&&(sim.end||sim.cases?.length||work.editTimes?.[keyOf('simulation','sim')]))add('simulation','sim','Tanggal dan seluruh masa simulasi',sim);
  if(work.schedule)add('schedule','jadwal','Jenis pemeriksaan, tanggal dan hari libur',work.schedule);
  if(work.indicationLoanRate||work.editTimes?.[keyOf('indicationLoanRate','rate')])
    add('indicationLoanRate','rate','Acuan bunga piutang afiliasi',work.indicationLoanRate??null);
  if(work.benchmark?.length||work.editTimes?.[keyOf('benchmark','acuan')])add('benchmark','acuan','Acuan benchmark dan tarif simulasi',work.benchmark||[]);
  return map;
}
export function validateTimes(input,work){
  if(input===undefined)return {};
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Format waktu perubahan tidak dikenali.');
  const known=records({...work,editTimes:input}), valid={};
  for(const [key,time] of Object.entries(input)){
    if(!validTime(time))throw Error('Waktu perubahan atau rujukan butir pada berkas tidak sah.');
    if(known.has(key))valid[key]=time;
  }
  return valid;
}
export function planMerge(current,incoming){
  const local=records(current), received=records(incoming), decisions=[];
  // An older application can discard the persistent ID on export. Relate only an unambiguous pair.
  function byLegacyName(map){
    const groups=new Map();
    for(const [k,r] of map){
      if(r.group!=='rows'||!r.value||r.value.kkpLine)continue;
      const name=JSON.stringify([r.value.topik,r.value.sumber]);
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(k);
    }
    return groups;
  }
  const oldGroups=byLegacyName(local),newGroups=byLegacyName(received);
  for(const [name,currentKeys] of oldGroups){
    const receivedKeys=newGroups.get(name);
    if(currentKeys.length!==1||receivedKeys?.length!==1)continue;
    const currentKey=currentKeys[0],receivedKey=receivedKeys[0];
    if(currentKey===receivedKey||received.has(currentKey)||local.has(receivedKey))continue;
    const here=local.get(currentKey),other=received.get(receivedKey);
    if(!here.id.startsWith('lama/')&&!other.id.startsWith('lama/'))continue;
    received.delete(receivedKey);received.set(currentKey,{...other,id:here.id,value:{...other.value,teamId:here.id}});
  }
  for(const [key,other] of received){
    const here=local.get(key);
    let rule='tambah';
    if(here){
      if(equal(here.value,other.value))rule='sama';
      else if(here.value===null||other.value===null||reviewTogether.has(other.group)||!here.time||!other.time||here.time===other.time)rule='pilih';
      else rule=here.time<other.time?'terbaru':'lokal';
    }
    decisions.push({key,local:here,incoming:other,rule});
  }
  return {local,decisions,auditLog:joinAudit(current,incoming)};
}
export function mergeWork(plan,choices={}){
  const selected=new Map(plan.local);
  for(const d of plan.decisions){
    const choice=choices[d.key];
    if(d.rule==='pilih'&&!['lokal','berkas'].includes(choice))throw Error('Pilih versi untuk tiap isian yang bertentangan.');
    if(d.rule==='tambah'||d.rule==='terbaru'||d.rule==='sama'&&d.incoming.time>d.local.time||d.rule==='pilih'&&choice==='berkas')selected.set(d.key,d.incoming);
  }
  const result={rows:[],clearedRows:[],drafts:[],indexDocuments:[],removedDocuments:[],programTests:{},documentScope:undefined,analysis:{},scopes:{...scopeDefaults},dispositions:{},indicationReviews:{},indicationLoanRate:null,indexNotes:{},business:{},benchmark:[],editTimes:{},simulation:{end:'',cases:[]},schedule:undefined};
  for(const [key,record] of selected){
    const {group,id,value,time}=record, cloned=structuredClone(value);
    if(group==='rows'&&value===null)result.clearedRows.push(id.slice('indeks/'.length));
    else if(group==='indexDocuments'&&value===null)result.removedDocuments.push(Number(id));
    else if(group==='simulation'||group==='schedule'||group==='documentScope'||group==='benchmark'||group==='indicationLoanRate')result[group]=cloned;
    else if(Array.isArray(result[group]))result[group].push(cloned);
    else result[group][id]=cloned;
    if(time)result.editTimes[key]=time;
  }
  result.auditLog=plan.auditLog;
  return result;
}

export function progressReport(pkg,year,work,index){
  const manual=work.rows.filter(r=>!r.kkpLine);
  const indexed=work.rows.filter(r=>r.kkpLine&&!(r.legacyOptionReview&&r.status==='Perlu tindak lanjut'));
  const issues=findingsFor(pkg,String(year),[]);
  const reviewed=issues.filter(f=>Object.hasOwn(work.dispositions,findingKey(f)));
  const summary=[['Kelompok','Sudah dikerjakan','Jumlah','Persentase (%)']];
  const counts=[['Status butir dari paket',reviewed.length,issues.length],['Baris KKP berindeks',indexed.length,index.byId.size],
    ['Butir manual',manual.filter(row=>row.status!=='Belum diuji').length,manual.length]];
  for(const [label,n,total] of counts)summary.push([label,n,total,total?Math.round(100*n/total):null]);
  const total=counts.reduce((n,r)=>n+r[2],0), done=counts.reduce((n,r)=>n+r[1],0);
  const percent=total?Math.round(100*done/total):null;
  summary.push(['Seluruh kelompok',done,total,percent]);
  const rows=work.rows.map(r=>({Butir:r.topik,Status:r.status,Sumber:r.sumber,Petugas:r.petugas,
    'Waktu sunting (UTC)':work.editTimes[keyOf('rows',rowIdentity(r))]||'',Simpulan:r.simpulan}));
  const findings=issues.map(f=>({Butir:f.detail,Masa:f.period,Sumber:f.source,Status:work.dispositions[findingKey(f)]||'Belum diuji'}));
  return {done,total,percent,counts,sheets:[{name:'Kemajuan',rows:summary},{name:'Status butir paket',rows:worksheet(findings)},
    {name:'Isian kertas kerja',rows:worksheet(rows)}]};
}
const indicationTitles={
  'vat-facility':'Fasilitas PPN pada faktur kode 07 atau 08','vat-input-late':'Faktur masukan dikreditkan setelah tiga masa',
  'borrowing-cost':'Biaya pinjaman pada rasio utang terhadap modal','payroll-gap':'Biaya pegawai dibandingkan dengan bruto SPT Masa',
  'rent-gap':'Biaya sewa tanah atau bangunan','related-loan':'Bunga atas piutang kepada pihak berelasi',
  depreciation:'Penyusutan dan amortisasi',entertainment:'Biaya jamuan'
};
function recordTitle({group,id,title,value},index){
  switch(group){
    case 'rows': {
      if(title&&value)return sourceText(title);
      const line=index?.byId.get(id.slice('indeks/'.length));
      return line?[line.ref,line.period,line.topic].join(' · '):'Butir pengujian';
    }
    case 'indexNotes': return index?.groups.find(g=>g.key===id)?.title||'Indeks KKP';
    case 'analysis': return analysisFields[id]||'Catatan KKA';
    case 'business': return id==='reference'?'Acuan Probis':'Kegiatan dan hasil uji KLU';
    case 'scopes': return id==='kkp'?'Lingkup keluaran KKP':'Lingkup keluaran KKA';
    case 'indicationReviews': return indicationTitles[id]||'Telaah indikasi';
    case 'indexDocuments': return sourceText(title||'DOK.'+id);
    case 'programTests': return title||programTitle(id);
    case 'dispositions': {
      let identity;
      try{identity=JSON.parse(id);}catch{return 'Temuan dari paket';}
      if(!Array.isArray(identity))return 'Temuan dari paket';
      const [kind,period,target,description]=identity;
      if(kind!=='kka')return typeof description==='string'?sourceText(description):'Temuan dari paket';
      const line=target==='index'?index?.byId.get(description):undefined;
      if(line)return [line.ref,line.period,line.topic].join(' · ');
      if(target==='filing'&&typeof description==='string')return sourceLabel(description+'/induk.json');
      if(target==='ledger'&&/^\d{4}-\d{2}$/.test(description))return 'Sisa kewajiban pada buku besar · '+description;
      if(target==='ti'&&Object.hasOwn(indicationTitles,description))return indicationTitles[description];
      return 'Temuan KKA tahun '+period;
    }
    default: return sourceText(title)||labels[group];
  }
}

const mergeFields={
  topik:'Butir pengujian',sumber:'Sumber bukti',fakta:'Fakta yang ditemukan',simpulan:'Simpulan',status:'Status',
  reason:'Alasan',proof:'Bukti atau rujukan',
  petugas:'Petugas',menurutWp:'Menurut WP',menurutPetugas:'Menurut petugas',principal:'Pokok (Rp)',evidence:'Klasifikasi atau bukti',
  tax:'Jenis pajak',review:'Hasil penelaahan',document:'Dokumen atau rujukan bukti',kkpNote:'Catatan pengujian',
  kkpPeriod:'Masa pajak',kkpPrefill:'Dasar nilai awal',legacyOptionReview:'Telaah dari berkas lama',
  companyTaxInputs:'Dasar hitung PPh Badan',taxableIncome:'Penghasilan kena pajak',regime:'Dasar tarif',grossTurnover:'Peredaran bruto (Rp)',
  type:'Jenis',year:'Tahun pajak',npwp:'NPWP',name:'Nama',number:'Nomor',date:'Tanggal',office:'Unit kerja',officer:'Petugas',
  assignment:'Dasar penugasan',recipient:'Penerima',contact:'Narahubung',place:'Tempat',time:'Waktu pelaksanaan',
  participant:'Peserta',agenda:'Agenda',narrative:'Uraian',conclusion:'Simpulan',appointmentNumber:'Nomor surat panggilan',
  appointmentDate:'Tanggal surat panggilan',related:'Dokumen terkait',scope:'Lingkup',questions:'Pertanyaan',findings:'Temuan',
  text:'Pertanyaan',answer:'Jawaban',note:'Catatan',source:'Sumber',selected:'Dipilih',kind:'Jenis',detail:'Uraian',
  period:'Masa pajak',amount:'Nilai',taxpayer:'Menurut WP',discussed:'Hasil pembahasan',agreed:'Disetujui',index:'Indeks atau cakupan SP2',
  due:'Tenggat tercatat',received:'Tanggal diterima',reference:'Rujukan',notes:'Catatan',probis:'Asal saran Probis',origin:'Asal saran KKP',
  klu:'KLU acuan',edition:'Edisi klasifikasi',procedure:'Prosedur Probis',check:'Langkah penelusuran',
  unit:'Unit pemeriksaan',preparer:'Penyusun',reviewer:'Penelaah',revision:'Revisi',reviewNote:'Catatan penelaah',decision:'Keputusan penelaah',
  taxes:'Jenis pajak pada SP2',end:'Tanggal rencana ketetapan',cases:'Masa hasil pengujian',article:'Dasar sanksi',
  basis:'Dasar pengujian',transfers:'Kompensasi',to:'Masa penerima kompensasi',spp:'Penyampaian SPP',
  request:'Penyampaian permintaan dokumen',sphp:'Penyampaian SPHP',sphpReceived:'Penerimaan SPHP',
  minutes:'Penandatanganan risalah pembahasan',sealed:'Penyegelan',extensionNotice:'Pemberitahuan perpanjangan',
  extensionMonths:'Perpanjangan (bulan)',extensionBasis:'Dasar perpanjangan',qaEligible:'Syarat permohonan QA terpenuhi',holidays:'Hari libur',
  code:'Kode KLU',profile:'Profil khusus',activities:'Daftar kegiatan',metric:'Rasio',target:'Nilai acuan (%)',taxRate:'Tarif simulasi (%)',
  taxRateSource:'Rujukan tarif',taxRegime:'Dasar tambahan PPh',grossTurnoverSource:'Rujukan peredaran bruto',percent:'Bunga tahunan (%)'
};
const mergeChoices={
  evidence:{none:'Hanya lembar pengujian',verified:'Berbukti berdasarkan dokumen',indicative:'Indikatif'},
  article:{interest:'Bunga Pasal 13 ayat (2)',increase:'Kenaikan PPN atau PPnBM',compare:'Perbandingan bunga dan kenaikan'},
  regime:{ordinary:'Tarif umum Pasal 17',facility:'Fasilitas Pasal 31E'},kkpPrefill:{observed:'Subtotal masa yang tersedia'},
  extensionBasis:{grup:'Pemeriksaan satu grup',transfer:'Transfer pricing'},edition:{auto:'Ikuti edisi KLU yang dipilih'}
};
const workDates=new Set(['date','due','received','time','appointmentDate','end','spp','request','sphp','sphpReceived','minutes','sealed','extensionNotice','holidays']);
function displayMergeValue(value,key,index,parent){
  if(key==='reason'||key==='proof')return value;
  if(key==='index'&&index)return documentIndexLabel(value,index);
  if(key==='profile')return getSpecialProbisProfile(value)?.title||'Profil khusus';
  const options={scope:scopeOptions,indicationReviews:reviewStates,taxes:documentTaxes}[key];
  if(options)return options.find(([code])=>code===value)?.[1]||'Pilihan belum ditetapkan';
  if(parent?.procedure&&(key==='procedure'||key==='document')){
    const guide=getSpecialProbisProcedure(parent.procedure)||publicGuide(parent.klu);
    if(key==='procedure')return guide.title;
    if(key==='document')return guide.documents.find(([id])=>id===value)?.[1]||'Saran dokumen Probis';
  }
  const choices=mergeChoices[key==='taxRegime'?'regime':key];
  if(choices&&Object.hasOwn(choices,value))return choices[value];
  if(typeof value==='number')return count(value);
  return sourceText(fieldValue(key==='time'?'DateTime':workDates.has(key)?'Date':key,value));
}
function mergeValue(record,index){
  if(record.value===null)return el('p',record.group==='indexDocuments'?'Permintaan dihapus.':record.group==='rows'?'Baris dikembalikan ke belum diuji.':
    record.group==='programTests'?'Prosedur dilepas dari daftar uji.':'Belum ada isian.');
  const render=(value,key,parent)=>{
    if(key==='origin')return el('span',requestSource({origin:value}));
    if(Array.isArray(value)){
      if(!value.length)return el('p','Belum ada isian.');
      const list=el('ol');
      for(const item of value){
        const line=el('li');
        line.append(render(item,key,parent));
        list.append(line);
      }
      return list;
    }
    if(typeof value==='object'){
      const list=el('dl',null,'kkp-source-values');
      for(const [field,item] of Object.entries(value)){
        if(!Object.hasOwn(mergeFields,field)||item==null||item===''||(Array.isArray(item)&&!item.length))continue;
        const contents=el('dd');
        contents.append(render(item,field,value));
        list.append(el('dt',mergeFields[field]),contents);
      }
      return list.childElementCount?list:el('span','Belum ada isian.');
    }
    return el('span',displayMergeValue(value,key,index,parent));
  };
  return render(record.value,record.group==='scopes'?'scope':record.group);
}
function mergeVersion(caption,record,index){
  const body=box('');
  const panel=detail(caption+' · '+(fieldValue('Timestamp',record.time)||'tanpa waktu perubahan'),body);
  panel.ontoggle=()=>{
    if(panel.open&&!body.childElementCount)body.append(mergeValue(record,index));
  };
  return panel;
}

export function showMergePreview(plan,dialog,index){
  const choices={}, content=box('stack'), picker=box('stack'),counts={};
  for(const row of plan.decisions)counts[row.rule]=(counts[row.rule]||0)+1;
  content.append(el('p',(counts.tambah||0)+' isian baru, '+(counts.terbaru||0)+' versi berkas lebih baru, '+(counts.lokal||0)+' versi lokal lebih baru, '+(counts.sama||0)+' sama dan '+(counts.pilih||0)+' perlu dipilih.'));
  const summary=el('ul');
  for(const d of plan.decisions){
    const title=labels[d.incoming.group]+' · '+recordTitle(d.incoming,index);
    if(d.rule!=='pilih'){
      summary.append(el('li',title+' · '+({tambah:'ditambahkan',terbaru:'memakai berkas',lokal:'memakai lokal',sama:'sama'}[d.rule])));
      continue;
    }
    const panel=el('details');panel.open=true;panel.append(el('summary',title),
      el('p',reviewTogether.has(d.incoming.group)?'Isian terkait berbeda. Periksa kedua versi sebelum memilih.':
        d.local.time&&d.incoming.time?'Waktu perubahan sama.':'Salah satu atau kedua versi belum memiliki waktu perubahan.'),
      mergeVersion('Lokal',d.local,index),mergeVersion('Berkas',d.incoming,index),
      select([['','Pilih versi'],['lokal','Pertahankan lokal'],['berkas','Pakai versi berkas']],'',v=>{choices[d.key]=v;merge.disabled=plan.decisions.some(r=>r.rule==='pilih'&&!choices[r.key]);},'Versi untuk '+title));
    picker.append(panel);
  }
  const merge=button('Gabungkan isian',()=>dialog.merge(mergeWork(plan,choices)));
  merge.disabled=Boolean(counts.pilih);
  content.append(detail('Rincian penggabungan',summary),picker,el('p','Isian yang hanya terdapat di sesi ini tetap tersedia sesudah penggabungan. Ganti isi sesi ini memuat seluruh isian dari berkas.'),
    box('toolbar',merge,button('Ganti isi sesi ini',dialog.replace)));
  return content;
}
