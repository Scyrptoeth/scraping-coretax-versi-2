import {assessLine,completeIndexBook,documentRows,documentStatuses,indexSheets,indexStatus,reviewDecisions,reviewRefundCode,validateIndexDocuments} from './kkp-index.js';
import {probisSourceDetails} from './document-requests-output.js';
import {button,box,card,dataTable,detail,el,exportSheets,field,notice,select,showDialog} from './ui.js';
import {fieldPathLabel,fieldValue,referenceText,sourceLabel,sourceText,userMessage} from './display-fields.js';
import {sourceResponse} from './read-tables.js';
import {count,rowsOf} from './model.js';
import {sptFieldLabel} from './spt-forms.js';
import {clearIndexReview,markEdit,nextIndexDocumentNumber,rowIdentity} from './team-work.js';
import {companyProvisionalSupport} from './kkp-company-without-return.js';
import {calculateCompanyIncomeTax,companyTaxDescription} from './company-income-tax.js';
import {paperLayout} from './paper-ui.js';
import {printOutput} from './drafts.js';
import {bt01Title} from './bt01.js';
import {bt02Title} from './bt02.js';

export const outputMenus={
  bt01:[bt01Title,'bt01-title'],
  bt02:[bt02Title,'bt02-title'],
  ts:['TS · Daftar temuan sementara','temporary-findings-title'],
  tl:['TL · Temuan berbukti langsung dan sanksi','direct-findings-title'],
  ti:['TI · Temuan indikatif','indicative-findings-title'],
  'simulasi-kkp':['SIM · Simulasi ketetapan','assessment-simulation-title'],
  jadwal:['JD · Jadwal pemeriksaan','inspection-schedule-title'],
  dok:['DOK · Permintaan dokumen dan cakupan SP2','document-requests-title']
};
function outputSection(go){
  const section=el('section'),controls=box('kkp-index-outputs');
  section.setAttribute('aria-label','Keluaran');section.append(el('h3','Keluaran'),controls);
  for(const [route,[title]] of Object.entries(outputMenus)){
    const item=button(title,()=>go('kerja',route));item.id='kkp-open-'+route;controls.append(item);
  }
  return section;
}

function indexDirectory(groups,current,reviewed,open,go){
  const directory=el('section',null,'card index-directory');
  directory.setAttribute('aria-label','Daftar indeks KKP');
  directory.append(el('h2','Daftar indeks KKP'));
  const families=new Map();
  for(const group of groups){
    const family=group.tax==='PPh 21/26'&&/^C(?:\.|$)/.test(group.ref)?'PPh Pasal 21':group.tax;
    if(!families.has(family))families.set(family,[]);
    families.get(family).push(group);
  }
  const preferred=['PPh Badan','PPh Orang Pribadi','PPN','PPN non-PKP / Pemungut','PPh Pasal 21','PPh Pasal 22','PPh Pasal 23','PPh Pasal 4 ayat (2)'];
  for(const family of new Set([...preferred,...families.keys()])){
    if(!families.has(family))continue;
    const section=el('section'),tiles=box('index-choices');
    section.setAttribute('aria-label',family);
    section.append(el('h3',family),tiles);
    for(const group of families.get(family)){
      const status=indexStatus(group,reviewed);
      const choice=button('',()=>open(group.key),'index-choice');
      choice.setAttribute('aria-pressed',String(group.key===current.key));
      choice.setAttribute('aria-controls','kkp-current');
      choice.append(el('strong',group.ref),el('span',group.title),el('small',status.state+' · '+status.tested+'/'+group.lines.length));
      tiles.append(choice);
    }
    directory.append(section);
  }
  directory.append(outputSection(go));
  return directory;
}

const sourceNumber=new Intl.NumberFormat('id-ID',{maximumFractionDigits:20});
const indexReference=value=>referenceText(value,sptFieldLabel);
const sourceCell=(key,value)=>/^(?:Sumber(?: |$)|Keterangan$)/.test(key)&&typeof value==='string'?indexReference(value):undefined;

function citedValues(entry,fields){
  const direct=[...new Set(fields)].filter(field=>/^\w+(?:\.\w+|\[\d+\])*$/.test(field));
  if(!direct.length)return null;
  const rows=rowsOf(entry);
  if(rows.length!==1)return null;
  const list=el('dl',null,'kkp-source-values');
  list.setAttribute('aria-label','Nilai pada isian sumber');
  for(const field of direct){
    const keys=field.replace(/\[(\d+)\]/g,'.$1').split('.');
    const value=keys.reduce((parent,key)=>parent!==null&&typeof parent==='object'&&Object.hasOwn(parent,key)?parent[key]:undefined,rows[0]);
    if(!['number','string','boolean'].includes(typeof value)||value==='')continue;
    const name=keys.at(-1),displayed=fieldValue(name,value);
    list.append(el('dt',fieldPathLabel(field)),el('dd',typeof displayed==='number'?sourceNumber.format(displayed):sourceText(displayed)));
  }
  return list.childElementCount?box('kkp-source-preview',el('strong','Nilai pada isian sumber'),list):null;
}

function sourceReferences(line,pkg){
  const body=box('kkp-source'),panel=detail('Rujukan asli dalam paket',body);
  panel.ontoggle=()=>{
    if(!panel.open)return;
    panel.ontoggle=null;
    const references=new Map();
    for(const source of line.source.split(/\r?\n| \+ (?=\S+\.json · )/)){
      const terms=source.split(' · ').map(s=>s.trim());
      terms.forEach((path,i)=>{
        if(!references.has(path))references.set(path,[]);
        references.get(path).push(terms[i+1]||'');
      });
    }
    const entries=pkg.entries.filter(entry=>references.has(entry.path));
    if(!entries.length)body.append(el('p',indexReference(line.source)||'Belum ada rujukan dalam paket.'));
    for(const entry of entries){
      const node=citedValues(entry,references.get(entry.path));
      if(node)body.append(node);
      body.append(sourceResponse(entry,sourceLabel(entry.path),pkg.manifest.wp));
    }
  };
  return panel;
}

function editRefundCode(line,work,repaint,pkg){
  const wp=pkg.manifest.wp;
  const i=work.rows.findIndex(r=>r.kkpLine===line.id),saved=work.rows[i];
  const form=el('form'),reference=el('input'),note=el('textarea'),officer=el('input'),status=el('p',null,'error');
  status.setAttribute('role','alert');
  const originalReference=sourceText(saved?.document||'');
  reference.value=originalReference;note.value=saved?.kkpNote||'';officer.value=saved?.petugas||'';
  form.append(el('p','Kode pada induk · '+(line.refundCode??'Tidak tercantum')),el('p','Sumber · '+indexReference(line.source)),sourceReferences(line,pkg));
  const old=saved?.legacyOptionReview;
  if(old){
    form.append(el('h3','Riwayat pengujian dari berkas lama'),el('p',saved.simpulan),
      el('p','Angka berikut hanya menunjukkan isian pada berkas lama. Periksa kembali draf yang sudah disimpan apabila memakai pengujian ini.'),
      dataTable([{'Butir lama':old.topik,'Menurut WP (lama)':old.menurutWp,'Menurut petugas (lama)':old.menurutPetugas,
        'Pokok (lama)':old.principal,'Klasifikasi lama':({verified:'Berbukti berdasarkan dokumen',indicative:'Indikatif',none:'Hanya lembar pengujian'})[old.evidence],'Status lama':old.status,'Telaah lama':old.review,
        'Rujukan bukti':old.document,Sumber:old.sumber,Catatan:old.kkpNote,Petugas:old.petugas,Fakta:old.fakta,Simpulan:old.simpulan}],
      {wp,name:'Riwayat pengujian kode pilihan'}));
  }
  const save=el('button','Simpan telaah kode');save.type='submit';
  form.append(field('Dokumen atau rujukan bukti',reference),field('Catatan penelaahan kode',note),field('Nama penelaah',officer),status,save);
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const documentReference=reference.value===originalReference?saved?.document||'':reference.value;
      const row=reviewRefundCode(line,{document:documentReference,note:note.value,officer:officer.value},old);
      markEdit(work,'rows',rowIdentity(row),saved,row);
      if(i<0)work.rows.push(row);else work.rows[i]=row;
      document.getElementById('dialog').close();repaint();notice('Telaah kode pilihan tersimpan.');
    }catch(error){status.textContent=userMessage(error);}
  };
  showDialog('Telaah kode pilihan pengembalian',form);
}

function companyTaxControl(line,work,saved,apply){
  const pkp=el('input'),turnover=el('input'),result=el('p',null,'hint');
  pkp.inputMode=turnover.inputMode='numeric';result.setAttribute('aria-live','polite');
  let regime=saved?.regime||'';
  pkp.value=saved?.taxableIncome??'';turnover.value=saved?.grossTurnover??'';
  const turnoverField=field('Peredaran bruto hasil uji (Rp)',turnover);
  const basis=select([['','Pilih dasar hasil uji'],['ordinary','Tarif umum Pasal 17 (22%)'],['facility','Fasilitas Pasal 31E']],regime,value=>{
    regime=value;turnoverField.hidden=regime!=='facility';result.textContent='';
  },'Dasar tarif hasil uji');
  turnoverField.hidden=regime!=='facility';
  const pkpId=line.withoutReturn?line.id.replace(/\/tax$/,'/taxable'):
    line.id.replace(/#MainFormData\.IncomeTaxInAYear$/,'#MainFormData.TaxableIncome');
  const tested=work.rows.find(row=>row.kkpLine===pkpId&&row.kkpPeriod===line.period);
  const rupiah=input=>/^\d+$/.test(input.value.trim())?Number(input.value):NaN;
  const calculate=button('Hitung dan gunakan PPh terutang',()=>{
    try{
      const input={taxableIncome:rupiah(pkp),regime,...(regime==='facility'?{grossTurnover:rupiah(turnover)}:{})};
      const outcome=calculateCompanyIncomeTax(line.period,input);
      apply(outcome.tax,input);result.textContent=companyTaxDescription(outcome);
    }catch(error){result.textContent=userMessage(error);}
  });
  return detail('Hitung PPh dari PKP hasil uji',box('stack',
    el('p','Gunakan angka rupiah dan dasar tarif yang telah diperiksa. Peredaran bruto untuk Pasal 31E perlu ditelusuri dari bukti.', 'hint'),
    field('PKP hasil uji (Rp)',pkp),Number.isSafeInteger(tested?.menurutPetugas)&&tested.menurutPetugas>=0?
      button('Salin PKP yang diuji di B',()=>{pkp.value=String(tested.menurutPetugas);result.textContent='';}):null,
    basis,turnoverField,calculate,result));
}

export function editIndexLine(line,work,repaint,pkg){
  if(Object.hasOwn(line,'refundCode'))return editRefundCode(line,work,repaint,pkg);
  const wp=pkg.manifest.wp;
  const saved=work.rows.find(r=>r.kkpLine===line.id), form=el('form'), value=el('input');
  const evidence=el('input'), explanation=el('textarea'), officer=el('input'), principal=el('input'), feedback=el('p',null,'hint');
  const status=el('p',null,'error');status.setAttribute('role','alert');
  value.type=principal.type='number';value.step=principal.step='any';principal.min='0';
  value.value=saved?.menurutPetugas??'';principal.value=saved?.principal??'';
  let originalEvidence=saved?.document||'';
  evidence.value=sourceText(originalEvidence);explanation.value=saved?.kkpNote||'';officer.value=saved?.petugas||'';
  let prefillBasis=saved?.kkpPrefill,companyTaxInputs=saved?.companyTaxInputs;
  let classification=saved?.evidence==='verified'?'verified':'indicative';
  const choose=select([['indicative','Indikatif'],['verified','Berbukti berdasarkan dokumen']],classification,v=>{classification=v;},'Klasifikasi hasil yang berbeda');
  function preview(){
    const delta=value.value===''||line.amount===null?null:value.valueAsNumber-line.amount;
    feedback.textContent=delta===null?'Koreksi belum dapat dihitung.':(line.withoutReturn?'Selisih terhadap pembanding nol ':'Koreksi terhadap SPT ')+count(delta)+'.';
  }
  value.oninput=()=>{prefillBasis=undefined;companyTaxInputs=undefined;preview();};preview();
  const linked=work.indexDocuments.filter(d=>(d.index===line.groupKey||d.index===line.canonicalKey)&&['Diterima','Diterima sebagian'].includes(d.status));
  if(line.withoutReturn){
    form.append(el('p',indexReference(line.explanation)),el('p',(line.prefillLabel||'Nilai awal dari bukti potong')+' · '+(line.prefill===null?'Belum tersedia':count(line.prefill))));
    if(line.observedPrefill){
      const observed=line.observedPrefill;
      form.append(el('p','Subtotal menurut induk SPT Masa PPN · '+count(observed.amount)+' · '+observed.periods.join(', ')),
        button('Salin subtotal '+observed.periods.length+' masa yang tersedia',()=>{
          value.value=String(observed.amount);prefillBasis='observed';preview();
        }));
    }else if(line.prefill!==null)form.append(button('Salin nilai awal ke isian pengujian',()=>{value.value=line.prefill;preview();}));
  }
  if(line.companyTaxCalculator)form.append(companyTaxControl(line,work,companyTaxInputs,(amount,inputs)=>{
    value.value=String(amount);prefillBasis=undefined;companyTaxInputs=inputs;preview();
  }));
  form.append(el('p','Masa '+line.period+' · '+(line.withoutReturn?'Tanpa SPT pada daftar':'P'+line.version)+' · '+line.topic),
    el('p','Sumber · '+indexReference(line.source)),sourceReferences(line,pkg),el('p',(line.withoutReturn?'Pembanding KKP':'Menurut SPT/WP')+' · '+(line.amount===null?'Tidak tersedia':count(line.amount))),
    field('Nilai setelah pengujian',value),feedback,field('Dokumen atau rujukan bukti',evidence),field('Penjelasan hasil uji',explanation),
    field('Nama penguji',officer),choose,field('Pokok berdasarkan pengujian (Rp, opsional)',principal),status);
  if(linked.length)form.append(select([['','Pilih dokumen'],...linked.map(d=>[String(d.number),'DOK.'+d.number+' · '+d.name+' · '+d.status])],'',v=>{
    const d=linked.find(doc=>String(doc.number)===v);
    if(!d)return;
    originalEvidence=['DOK.'+d.number,d.name,d.reference].filter(Boolean).join(' · ');
    evidence.value=sourceText(originalEvidence);
  },'Gunakan rujukan dokumen terkait'));
  const apply=amount=>{
    try{
      const documentReference=evidence.value===sourceText(originalEvidence)?originalEvidence:evidence.value;
      const row=assessLine(line,{value:amount,document:documentReference,note:explanation.value,officer:officer.value,classification,prefillBasis,companyTaxInputs,
        principal:principal.value===''?null:principal.valueAsNumber});
      const i=work.rows.findIndex(r=>r.kkpLine===line.id);
      markEdit(work,'rows',rowIdentity(row),i<0?null:work.rows[i],row);
      if(i<0)work.rows.push(row);else work.rows[i]=row;
      document.getElementById('dialog').close();repaint();notice('Hasil uji indeks tersimpan dalam sesi ini.');
    }catch(e){status.textContent=userMessage(e);}
  };
  const save=el('button','Simpan hasil uji');save.type='submit';
  const confirm=button(line.withoutReturn?'Catat hasil uji nol':'Konfirmasi sesuai SPT (sudah diuji)',()=>{
    prefillBasis=undefined;companyTaxInputs=undefined;apply(line.amount);
  });confirm.disabled=line.amount===null;
  form.append(box('toolbar',save,confirm));form.onsubmit=e=>{e.preventDefault();apply(value.valueAsNumber);};
  if(saved)form.append(button('Kembalikan ke belum diuji',()=>{
    const cancel=button('Pertahankan hasil uji',()=>showDialog('Pengujian '+line.ref,form));
    const clear=button('Kembalikan baris',()=>{
      clearIndexReview(work,line);document.getElementById('dialog').close();repaint();notice('Baris kembali berstatus belum diuji.');
    });
    showDialog('Kembalikan hasil uji baris ini?',box('',
      el('p',line.ref+' · '+line.period+' · '+line.topic),
      el('p','Isian penguji dan koreksi pada baris ini akan dihapus dari sesi. Tindakan tercatat di jejak audit.'),
      box('toolbar',cancel,clear)));
  }));
  showDialog('Pengujian '+line.ref,form);
}

function editDocument(group,index,work,repaint,existing){
  const number=existing?.number??nextIndexDocumentNumber(work);
  const form=el('form'),name=el('input'),date=el('input'),due=el('input'),source=el('input'),error=el('p',null,'error');
  date.type=due.type='date';error.setAttribute('role','alert');
  const originalReference=sourceText(existing?.reference||'');
  name.value=existing?.name||'';name.required=true;date.value=existing?.date||'';due.value=existing?.due||'';source.value=originalReference;
  let state=existing?.status||documentStatuses[0];
  const submit=el('button','Simpan dokumen');submit.type='submit';
  form.append(el('p','Indeks '+group.ref+' · '+group.title),field('Jenis dokumen',name),
    select(documentStatuses,state,v=>{state=v;},'Status dokumen'),field('Tanggal permintaan',date),field('Tenggat menurut surat',due),
    field('Nomor atau lokasi bukti',source),error,submit);
  form.onsubmit=e=>{
    e.preventDefault();
    const reference=source.value===originalReference?existing?.reference||'':source.value;
    const item={...existing,number,index:group.key,name:name.value,status:state,date:date.value,due:due.value,reference};
    const next=existing?work.indexDocuments.map(d=>d.number===number?item:d):[...work.indexDocuments,item];
    try{work.indexDocuments=validateIndexDocuments(next,index);markEdit(work,'indexDocuments',String(number),existing,item);document.getElementById('dialog').close();repaint();}
    catch(err){error.textContent=userMessage(err);}
  };
  showDialog('Permintaan DOK.'+number,form);
}

function indexIdentity(wp,year,group){
  const fields=el('dl',null,'kkp-identity');
  for(const [label,value] of [
    ['Wajib Pajak',wp?.nama],
    ['NPWP',wp?.npwp],
    ['Tahun pajak',year],
    ['Jenis pajak',group.tax]
  ])fields.append(el('dt',label),el('dd',value||'Belum tersedia'));
  return fields;
}

function testConclusion(row){
  if(!row)return 'Belum diuji.';
  return [row.simpulan,row.kkpNote].filter(Boolean).join(' ');
}

function printIndex(wp,year,group,reviewed,meta,procedure){
  const columns=['Masa','Uraian',group.lines.some(line=>line.withoutReturn)?'Pembanding KKP':'Menurut SPT/WP',
    'Menurut petugas','Koreksi','Status'];
  const amounts=group.lines.map(line=>{
    const row=reviewed.get(line.id),value=row?.menurutPetugas??null;
    return [line.period,line.topic,line.amount,value,value===null||line.amount===null?null:value-line.amount,row?.simpulan||'Belum diuji'];
  });
  const notes=group.lines.map(line=>{
    const row=reviewed.get(line.id);
    return [line.period,line.topic,testConclusion(row),indexReference(row?.document||line.source)];
  });
  printOutput({
    title:'Kertas Kerja Pemeriksaan · '+group.ref+' · '+group.title,
    coverLines:['Format SE-08',meta.unit].filter(Boolean),
    paragraphs:['Tahun pajak '+year,[wp?.nama,wp?.npwp].filter(Boolean).join(' · '),procedure,
      ...[['Sumber pengujian',meta.testingSource],['Dasar hukum pengujian',meta.legalBasis],
        ['Catatan penelaah',meta.reviewNote],['Keputusan penelaah',meta.decision]].filter(([,v])=>v).map(row=>row.join(' · '))],
    tables:[
      {title:'Hasil pengujian',rows:[columns,...amounts]},
      {title:'Penjelasan hasil uji',rows:[['Masa','Uraian','Simpulan','Sumber atau rujukan bukti'],...notes]},
      {title:'Penyusunan dan penelaahan',rows:[['Dibuat oleh','Ditelaah oleh'],[meta.preparer,meta.reviewer]]}
    ]
  });
}

export function renderIndex(target,state,work,index){
  const wp=state.pkg.manifest.wp;
  const reviewed=new Map(work.rows.filter(r=>r.kkpLine).map(r=>[r.kkpLine,r]));
  const downloadBook=()=>exportSheets(completeIndexBook(state.pkg,state.year,index,reviewed,work.indexNotes,work.indexDocuments,work.simulation,work),'KKP-Indeks-'+state.year,wp);
  const coverage=[];
  if(index.coverage.length){
    const missing=index.coverage.reduce((total,row)=>total+row['Masa pada daftar']-row['Induk terakhir terkonfirmasi'],0);
    coverage.push(box('kkp-coverage',
      el('p',count(missing)+' masa dari '+count(index.coverage.length)+' jenis SPT masih memerlukan pemeriksaan induk versi terakhir.','hint'),
      detail('Lihat masa dan sumber daftar',dataTable(index.coverage,{wp,name:'Induk SPT terakhir yang belum terkonfirmasi',displayCell:sourceCell}))));
  }
  if(index.snapshots.length)coverage.push(detail('C.2.2 · PPh dipotong yang terlihat pada cuplikan induk',box('stack',
    el('p','Jumlah dihitung jika kedua nilai terlihat pada versi yang sama. Kelengkapan induk dan lampiran masih perlu diperiksa.'),
    dataTable(index.snapshots,{wp,name:'PPh dipotong pada cuplikan induk',displayCell:sourceCell}))));
  if(!index.groups.length){
    target.append(card('Indeks KKP',el('p','Belum ada isian SPT yang dapat dipetakan ke indeks pada tahun ini.'),...coverage,
      button('Excel semua KKP',downloadBook),
      ...index.warnings.map(s=>el('p',indexReference(s),'hint')),outputSection(state.go)));return;
  }
  const group=index.groups.find(g=>g.key===work.activeIndex)||index.groups[0];
  const openIndex=key=>{
    const railOffset=directory.scrollTop;
    work.activeIndex=key;state.repaint();
    document.getElementById('kkp-current-title')?.focus();
    const nextDirectory=target.querySelector('.index-directory');
    if(nextDirectory)nextDirectory.scrollTop=railOffset;
  };
  const directory=indexDirectory(index.groups,group,reviewed,openIndex,state.go);
  const procedure=group.lines.some(line=>line.withoutReturn)
    ?'Uji angka dan dokumen pembanding. Catat bukti yang dipakai untuk setiap hasil uji.'
    :'Bandingkan nilai SPT versi terakhir dengan bukti pengujian pada masa yang sama.';
  const summary=g=>{
    const s=indexStatus(g,reviewed);
    return g.ref+' · '+g.title+' · '+s.state+' ('+s.tested+'/'+g.lines.length+')';
  };
  const selected=select(index.groups.map(g=>[g.key,summary(g)]),group.key,openIndex,'Pilih indeks KKP');
  const meta=work.indexNotes[group.key]||{unit:'',preparer:'',reviewer:'',revision:0};
  function noteField(title,key,tag='input'){
    const input=el(tag);input.value=meta[key]||'';input.oninput=()=>{meta[key]=input.value;work.indexNotes[group.key]=meta;};
    input.onchange=()=>markEdit(work,'indexNotes',group.key);
    return field(title,input);
  }
  const signatures=box('formgrid kkp-signatures',noteField('Unit pemeriksaan (UP2)','unit'),
    noteField('Dibuat oleh','preparer'),noteField('Ditelaah oleh','reviewer'));
  const fieldset=box('formgrid',noteField('Catatan penelaah','reviewNote','textarea'),
    select(reviewDecisions.map(d=>[d,d||'Belum diputuskan']),meta.decision||'',value=>{
      meta.decision=value;work.indexNotes[group.key]=meta;markEdit(work,'indexNotes',group.key);
    },'Keputusan penelaah'));
  const rev=button('Buat revisi P'+(meta.revision+1),()=>{
    if(!meta.reviewer.trim()){notice('Isi nama penelaah sebelum menandai revisi.',true);return;}
    meta.revision++;work.indexNotes[group.key]=meta;markEdit(work,'indexNotes',group.key);state.repaint();
  });
  const byRow=new Map();
  const rowList=group.lines.map(l=>{
    const r=reviewed.get(l.id);
    const row={Masa:l.period,'Versi SPT':l.withoutReturn?'Tanpa SPT pada daftar':'P'+l.version,Uraian:l.topic,
      [l.withoutReturn?'Pembanding KKP':'Menurut SPT/WP']:l.amount,...(l.withoutReturn?{[l.prefillLabel||'Nilai awal dari bukti potong']:l.prefill}:{}),'Menurut petugas':r?.menurutPetugas??null,
      Koreksi:r&&l.amount!==null?r.menurutPetugas-l.amount:null,Status:r?.simpulan||'Belum diuji',Sumber:l.source,
      'Cakupan sumber':l.partial?'Ditandai belum lengkap':'','Rujukan bukti':r?.document||'',
      ...(Object.hasOwn(l,'refundCode')?{'Kode pilihan pengembalian':l.refundCode}:{})};
    byRow.set(row,l);
    return row;
  });
  const valueColumn=[...new Set(rowList.flatMap(Object.keys))].indexOf('Menurut petugas')+1;
  const openRow=row=>editIndexLine(byRow.get(row),work,state.repaint,state.pkg);
  const documents=work.indexDocuments.filter(d=>d.index===group.key);
  const docRows=documents.map(d=>({Nomor:'DOK.'+d.number,Dokumen:d.name,Status:d.status,'Tanggal permintaan':d.date,Tenggat:d.due,Rujukan:d.reference,...probisSourceDetails(d.probis)}));
  const heading=el('h2',group.ref+(meta.revision?' (P'+meta.revision+')':'')+' · '+group.title);
  heading.id='kkp-current-title';heading.tabIndex=-1;
  const back=button('Kembali ke daftar indeks',()=>directory.querySelector('[aria-pressed="true"]')?.focus());
  const exports=box('toolbar',button('Excel KKP ini',()=>exportSheets(
    [indexSheets(group,reviewed,work.indexNotes,work.indexDocuments)],'KKP-'+group.ref+'-'+state.year,wp)),
    button('Excel semua KKP',downloadBook),
    button('Cetak indeks / PDF',()=>printIndex(wp,state.year,group,reviewed,meta,procedure)));
  exports.setAttribute('role','group');exports.setAttribute('aria-label','Ekspor KKP');
  const support=companyProvisionalSupport(group,reviewed);
  const status=indexStatus(group,reviewed);
  const notes=group.lines.filter(l=>reviewed.has(l.id)).map(l=>{
    const r=reviewed.get(l.id);
    return {Masa:l.period,Uraian:l.topic,Simpulan:testConclusion(r),'Rujukan bukti':indexReference(r.document)};
  });
  const pane=card('',box('kkp-sheet-header',el('p','Format SE-08','hint'),heading,
      indexIdentity(wp,state.year,group),el('p',procedure,'hint'),
      el('p',count(status.tested)+' dari '+count(group.lines.length)+' baris sudah diuji. Pilih nilai pada kolom Menurut petugas untuk mencatat hasil uji.','hint')),
    box('section-switcher',box('toolbar',back,selected),exports),
    dataTable(rowList,{wp,name:'Pengujian per indeks',displayCell:sourceCell,
      openRow,decorateRow:(tr,row)=>{
        const line=byRow.get(row);
        if(Object.hasOwn(line,'refundCode'))return;
        const edit=button(row['Menurut petugas']===null?'Isi nilai':sourceNumber.format(row['Menurut petugas']),()=>openRow(row),'secondary kkp-value');
        edit.setAttribute('aria-label',edit.textContent+' · '+line.period+' · '+line.topic);
        tr.cells[valueColumn].replaceChildren(edit);
      }}),
    ...coverage,
    ...(support?.length?[dataTable(support,{wp,name:'Rincian dan angka pembanding',displayCell:sourceCell})]:[]),
    ...group.lines.filter(l=>l.withoutReturn&&(l.details.length||!group.provisionalCompany)).flatMap(l=>[el('p',indexReference(l.explanation)),...l.coverage.map(s=>el('p',indexReference(s),'hint')),
      ...(l.details.length?[dataTable(l.details,{wp,name:l.detailTitle||'Rincian bukti potong untuk '+l.ref,displayCell:sourceCell,incremental:true})]:[])]),
    box('kkp-notes',el('h3','Penjelasan dan dasar hukum'),
      dataTable(notes,{wp,name:'Penjelasan hasil uji',empty:'Belum ada simpulan dari baris yang diuji.'}),
      box('formgrid',noteField('Sumber pengujian','testingSource','textarea'),noteField('Dasar hukum pengujian','legalBasis','textarea')),
      button('Buka katalog peraturan',()=>state.go('peraturan'))),
    el('h3','Penyusunan dan penelaahan'),signatures,fieldset,box('toolbar',rev),
    el('h3','Dokumen pendukung'),button('Tambah permintaan dokumen',()=>editDocument(group,index,work,state.repaint)),
    button('Excel daftar dokumen',()=>exportSheets([{name:'Permintaan Dokumen',rows:documentRows(work.indexDocuments)}],'Daftar-Dokumen-'+state.year,wp)),
    dataTable(docRows,{wp,name:'Dokumen indeks terpilih',empty:'Belum ada permintaan dokumen untuk indeks ini.',
      openRow:r=>editDocument(group,index,work,state.repaint,documents[docRows.indexOf(r)])}),
    ...index.warnings.filter(s=>!group.lines.some(l=>l.coverage?.includes(s))).map(s=>el('p',indexReference(s),'hint')),
    detail('Modus dan uji data di Probis',box('stack',el('p','Buka acuan kegiatan WP untuk memilih prosedur uji dan saran dokumen bagi indeks '+group.ref+'.','hint'),
      button('Buka Probis',()=>state.go('probis')))));
  pane.id='kkp-current';target.append(paperLayout(directory,pane));
}
