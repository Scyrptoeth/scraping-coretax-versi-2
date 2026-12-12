import {lookupKbliCorrespondence} from '../kbli-correspondence.js';
import {normalizeId} from '../app-data.js';
import {ledgerCancellation} from '../ledger-status.js';
import {businessAddressPanel} from '../registration-panels.js';
import {distinctDocumentRows} from '../document-rows.js';
import {flatten, ledgerDocumentReference, receiptFields, rowsOf, sptDay, submittedDay, typeNames, worksheet} from './model.js';
import {box, button, card, dataTable, detail, el, exportSheets} from './ui.js';
import {fieldLabel,fieldValue,presentRows,sourceLabel} from './display-fields.js';
import {ledgerAnalysisRow,ledgerDetailLabels,ledgerTypeLabels} from './ledger-table.js';
import {documentDay,generalProfile,profileDay,profileOverview,registryTable} from './profile-overview.js';
import {filingCalendar,lateFilings,submittedReturnRows} from './profile-filing.js';
import {incomingWithholdingRows} from './incoming-withholding.js';
import {relatedParty} from './related-party.js';

const first = rows => rows[0] || {};
const list = value => Array.isArray(value)?value:[];
const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
function date(value) {
  const match = /^(19\d{2}|20\d{2})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  return match ? match[0] : '';
}
const identity = value => {
  const id = String(value ?? '').replace(/[.\s-]/g, '');
  return id && !/^0+$/.test(id) ? id : '';
};
const nameKey = name => String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('id');
const total = values => values.length && values.every(v=>number(v)!==null) ? values.reduce((a,b)=>a+b,0) : null;

export function activeShareholders(registry,asOf) {
  return registry.filter(r=>number(r.Percentage)>0 &&
    (!asOf || ((!date(r.ValidTo) || date(r.ValidTo)>=asOf) && (!date(r.ValidFrom) || date(r.ValidFrom)<=asOf))));
}

// Match exact identifiers first. Name matching requires a unique row on each side.
export function compareShareholders(registry, reported, {hasRegistry, hasReport, asOf}) {
  const active = activeShareholders(registry,asOf);
  const left = active.map(r=>({id:identity(r.PersonNIKTIN),name:r.PersonName,pct:number(r.Percentage)}));
  const right = reported.map(r=>({id:identity(r.TIN),name:r.Name,pct:number(r.PaidInCapitalPercentage)}));
  const used = new Set();
  const matches = (a, items, f) => items.filter(b=>a!=='' && a===b[f]);
  const out=[];
  function result(a,b,status,method) {
    return {Nama:a?.name || b?.name || '', 'NPWP registrasi':a?.id || '', 'NPWP SPT':b?.id || '',
      'Porsi registrasi (%)':a?.pct ?? null,'Porsi SPT (%)':b?.pct ?? null,Status:status,Pencocokan:method};
  }
  for (const a of left) {
    let candidates = matches(a.id,right,'id');
    let method='NPWP',ambiguous=candidates.length>1 || matches(a.id,left,'id').length>1;
    if (!candidates.length && !ambiguous) {
      method='Nama';
      const byName=right.filter(b=>nameKey(a.name) && nameKey(b.name)===nameKey(a.name) && (!a.id || !b.id));
      candidates=byName;
      ambiguous=byName.length>1 || (byName.length>0 && left.filter(l=>nameKey(l.name)===nameKey(a.name)).length>1);
    }
    const b=candidates[0];
    if(ambiguous || (b && used.has(b))) out.push(result(a,null,'Perlu pencocokan','Identitas berulang'));
    else if(!b) out.push(result(a,null,hasReport?'Hanya di registrasi':'Data SPT belum tersedia',''));
    else {
      used.add(b);
      const status=a.pct===null || b.pct===null ? 'Porsi belum tersedia' : Math.abs(a.pct-b.pct)<1e-8?'Cocok':'Porsi berbeda';
      out.push(result(a,b,status,method));
    }
  }
  for(const b of right.filter(b=>!used.has(b))) {
    const repeated=matches(b.id,left,'id').length>0 || left.some(a=>nameKey(a.name) && nameKey(a.name)===nameKey(b.name) && (!a.id || !b.id));
    out.push(result(null,b,repeated?'Perlu pencocokan':hasRegistry?'Hanya di SPT Badan':'Data registrasi belum tersedia',''));
  }
  return {rows:out,registryTotal:hasRegistry?total(left.map(r=>r.pct)):null,reportTotal:hasReport?total(right.map(r=>r.pct)):null};
}

function sourceRows(entries,withSections=false) {
  return entries.flatMap(entry=>(entry.pages||[]).flatMap((page,i)=>{
    const observations=entry.cap?.halamanSumber;
    const proof=withSections&&observations?.length===entry.pages.length?observations[i]?.pencocokan:null;
    const section=proof?.bacaLangsung?.bagian??proof?.dariBeranda?.bagian;
    return rowsOf({pages:[page]}).map(row=>({...row,'Berkas sumber':entry.path,
      ...(withSections?{'Bagian sumber':section}:{})}));
  }));
}
function emptyRegistry(files) {
  if(!files.length)return 'Berkas sumber belum tersedia di paket.';
  const zero=files.every(({cap,pages})=>cap.lengkap===true&&cap.baris===0&&cap.total===0&&pages.length>0&&
    pages.every(page=>page&&page.IsSuccessful!==false&&!page.Errors?.length&&page.Payload?.TotalRecords===0&&
      Array.isArray(page.Payload.Data)&&page.Payload.Data.length===0));
  return zero?'Sumber mencatat 0 baris.':'Kelengkapan data dari sumber ini belum terkonfirmasi.';
}
function ledgerRows(entries,includeUncertain) {
  const seen=new Set(), monthly=new Set(),statuses=new Map(),conflicts=new Set();
  const records=[];
  for(const e of entries) {
    const hit=/^bukubesar\/(\d{4}-\d{2})\.json$/.exec(e.path);
    if(hit && e.cap?.lengkap===true && e.pages?.every(p=>p.IsSuccessful!==false)) monthly.add(hit[1]);
  }
  for(const entry of [...entries].sort((a,b)=>Number(a.path.includes('setahun'))-Number(b.path.includes('setahun')))){
    for(const [i,page] of entry.pages.entries()){
      const selection=entry.cap?.halamanSumber?.[i]?.pemilihanBukuBesar;
      const copies=(entry.cap?.sumberSalinanIdentik||[]).filter(p=>p.halamanAsal===i+1).map(p=>p.pemilihanBukuBesar);
      for(const raw of rowsOf({pages:[page]})){
        const primary=ledgerCancellation(raw,selection);
        const status=copies.some(s=>ledgerCancellation(raw,s)!==primary)?'unknown':primary;
        const row={...ledgerAnalysisRow(raw),'Berkas sumber':entry.path};
        records.push({row,status,hasSelection:Boolean(selection)||copies.some(Boolean)});
        if(!row.RecordId||status==='unknown')continue;
        if(statuses.has(row.RecordId)&&statuses.get(row.RecordId)!==status)conflicts.add(row.RecordId);
        statuses.set(row.RecordId,status);
      }
    }
  }
  return records.filter(({row,status,hasSelection})=>{
    if(conflicts.has(row.RecordId)||status==='cancelled'||hasSelection&&status==='unknown'&&!includeUncertain)return false;
    if(status==='unknown'&&statuses.has(row.RecordId))return false;
    if(row.RecordId) {
      if(seen.has(row.RecordId)) return false;
      seen.add(row.RecordId);
      return true;
    }
    const p=String(row.PeriodCode ?? ''),month=/^(0[1-9]|1[0-2])\1\d{4}$/.test(p)?p.slice(4)+'-'+p.slice(0,2):'';
    return !(row['Berkas sumber'].includes('setahun') && monthly.has(month));
  }).map(({row,status,hasSelection})=>({...row,'Status pembatalan untuk analisis':status==='active'?'Aktif':
    hasSelection?'Belum diketahui':'Belum diketahui pada paket lama'}));
}
export function packageLedger(pkg,{includeUncertain=false}={}) {
  return ledgerRows(pkg.entries.filter(e=>e.cap?.sumber==='bb'||e.path.startsWith('bukubesar/')),includeUncertain);
}
function relate(pkg) {
  const grouped=new Map();
  function add(group,{id,name,base,tax,path}) {
    const tin=identity(id),label=name||'';
    const key=JSON.stringify([group,tin || nameKey(label) || 'tanpa-identitas:'+path]);
    if(!grouped.has(key)) grouped.set(key,{Jenis:group,NPWP:tin,Nama:label,'Jenis identitas':tin?'Dengan NPWP':label?'Nama saja':'Identitas tidak tersedia',
      Dokumen:0,dpp:[],tax:[],sources:new Set()});
    const g=grouped.get(key);g.Dokumen++;g.dpp.push(base);g.tax.push(tax);g.sources.add(path);
  }
  for(const f of pkg.forms.filter(f=>f.latest)) for(const [part,e] of f.parts) {
    if(f.type==='PPN' && ['a2','b2'].includes(part)) {
      for(const row of rowsOf(e)) add(part==='a2'?'Pembeli PPN':'Pemasok PPN',
        {id:row.TIN,name:row.Name,base:row.TaxBase,tax:row.VAT,path:e.path});
    } else if(f.type==='UNIFIKASI' && /^d1-/.test(part)) {
      for(const row of rowsOf(e)) add('Penerima penghasilan Unifikasi',
        {id:row.TaxIdentificationNumber,name:row.TaxpayerName,base:row.TaxBase,tax:row.IncomeTax,path:e.path});
    }
  }
  for(const row of incomingWithholdingRows(pkg)) add('Pemotong di bukti potong lawan',row);
  return [...grouped.values()].map(({dpp,tax,sources,...row})=>({...row,'Dasar pengenaan':total(dpp),'Pajak pada dokumen':total(tax),'Berkas sumber':[...sources].join('\n')}));
}
function timeline(groups) {
  const rows=[];
  for(const [section,items,fields,parseDay=profileDay] of groups) for(const item of items) for(const [key,visible] of fields) {
    const day=parseDay(item[key]??item[visible]);
    if(day)rows.push({Tanggal:day,Bagian:section,Peristiwa:key,
      Keterangan:item.PersonName||item.ActivityDescription||item.DocumentTitle||item.ActivityName||
        item['JUDUL DOKUMEN']||item['Nama PJ']||item['Jenis Pajak']||item['Jenis TKU']||fieldValue('TaxTypeCode',item.TaxTypeCode)||'',
      'Berkas sumber':item['Berkas sumber']});
  }
  return rows.sort((a,b)=>b.Tanggal.localeCompare(a.Tanggal));
}
export function linkedPaymentGroups(f, ledger) {
    const refs=new Set([f.id,ledgerDocumentReference(f.meta),'SPT-'+f.id].filter(Boolean).map(String));
    const liabilities=ledger.filter(r=>r.AccountingTypeCode==='TaxReturn' && refs.has(String(r.ReferenceNumber)) &&
      number(r.Amount)!==null && r.Amount<0 && r.PeriodCode && r.RevenueCode);
    const grouped=new Map();
    for(const row of liabilities){
      const key=JSON.stringify([row.RevenueCode,row.PeriodCode]);
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(row);
    }
    return [...grouped.values()].map(charges=>{
      const {RevenueCode,PeriodCode}=charges[0];
      const payments=ledger.filter(r=>r.AccountingTypeCode==='Payment' && r.PeriodCode===PeriodCode && r.RevenueCode===RevenueCode);
      return {charges,payments,RevenueCode};
    });
}
export function reconcilePayments(forms, ledger) {
  const rows=[];
  for(const f of forms.filter(f=>f.latest)){
    for(const {charges,payments,RevenueCode} of linkedPaymentGroups(f,ledger)){
      const debit=-total(charges.map(r=>r.Amount)),credit=total(payments.map(r=>r.Amount));
      const status=!payments.length?'Belum ada setoran dalam paket':credit===null?'Nilai setoran belum lengkap':
        credit===debit?'Sesuai':credit<debit?'Kurang setor pada pembanding':'Lebih setor pada pembanding';
      rows.push({Jenis:typeNames[f.type]||f.type,Masa:f.period,Versi:f.version,KAP:RevenueCode,
        'Kewajiban terkait SPT':debit,'Setoran masa dan KAP':credit,Status:status,
        'Berkas sumber':[...new Set([f.key,...charges.concat(payments).map(r=>r['Berkas sumber'])])].join('\n')});
    }
  }
  return rows;
}
const sourceNames={info:'informasi-umum',pihak:'pihak-terkait',bank:'rekening-bank',flag:'flag-wp',jenispajak:'jenis-pajak',alamat:'alamat',klu:'klu',nomorlain:'nomor-identitas-lain',sertel:'sertifikat-elektronik',pbb:'tanah-bangunan',login:'login-terakhir',dokumen:'dokumen'};

export function registeredCorrespondence(code){
  const fields={};
  for(const edition of ['2020','2025']){
    const result=lookupKbliCorrespondence(edition,String(code??''));
    if(result.known)fields['Padanan KBLI '+result.toEdition+' jika kode sumber KBLI '+edition]=result.matches.map(r=>r.code).join(', ');
  }
  return fields;
}
export function annualBusinessCodes(registry, years, captured) {
  const primary=registry.filter(r=>r.IsMainEconomicCode===true && r.TradeClassificationCode && date(r.ValidFrom));
  const current=new Set(primary.filter(r=>captured && date(r.ValidFrom)<=captured && (!date(r.ValidTo)||date(r.ValidTo)>=captured)).map(r=>r.TradeClassificationCode));
  return [...new Set(years)].sort().reverse().flatMap(year=>{
    const matches=primary.filter(r=>date(r.ValidFrom)<=year+'-12-31' && (!date(r.ValidTo) || date(r.ValidTo)>=year+'-01-01'));
    const codes=new Set(matches.map(r=>r.TradeClassificationCode));
    return matches.map(r=>({'Tahun SPT':year,KLU:r.TradeClassificationCode,Uraian:r.ActivityDescription,
      Mulai:date(r.ValidFrom),Akhir:date(r.ValidTo),Catatan:codes.size>1?'Beberapa KLU utama dalam tahun ini':
      current.size===1 && !current.has(r.TradeClassificationCode)?'Berbeda dari KLU utama pada tanggal paket':'',
      'Berkas sumber':r['Berkas sumber']}));
  });
}

export function profileSections(pkg) {
  const wp=normalizeId(pkg.manifest.wp?.npwp);
  const files=Object.fromEntries(Object.entries(sourceNames).map(([k,v])=>[k,pkg.entries.filter(e=>(e.cap?.sumber===k || e.path==='profil/'+v+'.json')&&
      (!wp||!e.cap?.konteks?.npwp||normalizeId(e.cap.konteks.npwp)===wp))]));
  const input=Object.fromEntries(Object.entries(files).map(([key,entries])=>[key,sourceRows(entries,key==='alamat')]));
  input.dokumen=distinctDocumentRows(input.dokumen);
  if(wp)input.info=input.info.filter(r=>{
    const ids=[generalProfile(r).UniqueIdentificationNumber,r['Nomor Pokok Wajib Pajak']].filter(Boolean);
    return ids.every(id=>normalizeId(id)===wp);
  });
  const forms=pkg.forms||[], latest=forms.filter(f=>f.latest);
  const annual=latest.filter(f=>f.type==='BADAN').sort((a,b)=>b.period.localeCompare(a.period));
  const op=latest.filter(f=>f.type==='OP'), general=generalProfile(first(input.info));
  const isOp=['ta001','orang pribadi'].includes(String(general.TaxpayerType??'').trim().toLowerCase()) ||
    (!general.TaxpayerType && (general.TaxpayerCategory==='I_IN'||(op.length>0 && !annual.length)));
  const last=annual[0], body=first(rowsOf(last?.parts.get('induk'))), owned=body.ListOfOwnership;
  const sections=[];
  const reg='Identitas dan registrasi', related='Pihak terkait', obligations='Kewajiban dan kepatuhan', payment='Pembayaran dan tagihan', assets='Harta dan objek pajak';
  function add(id,group,title,rows,note='',refs=[]) {sections.push({id,group,title,rows,note,refs});}
  const fpaths=names=>names.flatMap(name=>files[name].map(f=>f.path));
  const summary=[];
  for(const key of ['info','flag','login']) for(const row of input[key]) {
    const {'Berkas sumber':path,...data}=row;
    for(const [Isian,Nilai] of flatten(data)) summary.push({Isian,Nilai,'Berkas sumber':path});
  }
  add('utama',reg,'Profil utama',summary,'',fpaths(['info','flag','login']));
  const overview=profileOverview(input,pkg.manifest);
  Object.assign(sections[0],{cards:overview.cards,blocks:overview.groups,
    count:overview.groups.reduce((sum,block)=>sum+block.rows.length,0),refs:fpaths(['info','flag','login','jenispajak','bank','alamat','klu'])});
  add('identitas',reg,'Identitas lain, sertifikat dan dokumen',[...input.nomorlain,...input.sertel,...input.dokumen],'',fpaths(['nomorlain','sertel','dokumen']));
  sections.at(-1).blocks=[['nomorlain','Nomor identitas lain'],['sertel','Sertifikat elektronik'],['dokumen','Dokumen WP di Coretax']]
    .map(([key,title])=>({title,rows:registryTable(key,input[key],presentRows),empty:emptyRegistry(files[key])}));
  const validDates=[['ValidFrom'],['ValidTo']];
  add('waktu',reg,'Garis waktu',timeline([
    ['KLU',input.klu,validDates],['Alamat',input.alamat,[['ValidFrom','Tanggal Mulai'],['ValidTo','Tanggal Berakhir']]],
    ['Pihak terkait',input.pihak,[['ValidFrom','Tanggal Mulai'],['ValidTo','Tanggal Berakhir']]],
    ['Jenis pajak',input.jenispajak,[['RegistrationDate','Tanggal Pendaftaran'],['DeregistrationDate','Tanggal Pencabutan Pendaftaran']]],
    ['Dokumen',input.dokumen,[['DocumentDate','TANGGAL DOKUMEN']],documentDay]
  ]));
  add('cabang',reg,'Cabang dan tempat kegiatan usaha',input.alamat.filter(row=>row.TypeOfAddress==='TKU'||row.ActivityType==='BRNCH'||
    row['Bagian sumber']===businessAddressPanel),'Rincian mengikuti tabel tempat kegiatan usaha atau kode lokasi yang tercatat pada sumber.',fpaths(['alamat']));
  add('alamat',reg,'Histori alamat',input.alamat,'',fpaths(['alamat']));
  const mainCode=first(input.info).MainEconomicCode;
  const klu=input.klu.length||!mainCode?.TradeClassificationCode?input.klu:[{...mainCode,'Berkas sumber':first(input.info)['Berkas sumber']}];
  add('klu',reg,'Klasifikasi lapangan usaha',klu.map(r=>({...r,...registeredCorrespondence(r.TradeClassificationCode)})),
    'Tanggal berlaku mengikuti registrasi. Padanan dapat berbeda menurut edisi KBLI.',input.klu.length?fpaths(['klu']):fpaths(['klu','info']));
  add('klu-tahun',reg,'KLU utama per tahun SPT',annualBusinessCodes(klu,forms.map(f=>f.year),date(pkg.manifest.dibuat)),
    'Baris ditampilkan jika paket memuat SPT tahun bersangkutan dan KLU utama dengan tanggal mulai registrasi.');
  add('kewajiban',reg,'Registrasi jenis pajak',input.jenispajak,'',fpaths(['jenispajak']));
  if(!isOp){
    const cmp=compareShareholders(input.pihak,list(owned?.ListOfShareholders),{
      hasRegistry:files.pihak.length>0 && files.pihak.every(e=>e.cap?.lengkap!==false),
      hasReport:Array.isArray(owned?.ListOfShareholders),asOf:date(pkg.manifest.dibuat)});
    const pct=v=>v===null?'belum tersedia':v.toLocaleString('id-ID')+'%'+(Math.abs(v-100)>1e-8?' (periksa total)':'');
    add('saham',related,'Pemegang saham',cmp.rows,'Porsi registrasi '+pct(cmp.registryTotal)+'. Porsi SPT '+(last?.period || '')+' '+pct(cmp.reportTotal)+'.',
      [...fpaths(['pihak']),...(last?.parts.has('induk')?[last.parts.get('induk').path]:[])]);
    add('pengurus',related,'Direksi dan komisaris',input.pihak.filter(r=>['Direksi','Komisaris'].includes(relatedParty(r).role)||
      /^C_LC_(DI|CO)_/.test(r.RelatedPersonType??'')),'Mencakup riwayat jabatan yang tertera pada sumber.',fpaths(['pihak']));
    add('penyertaan',related,'Penyertaan modal dan subsidiari',list(owned?.InvestmentList).map(r=>({...r,'Tahun SPT':last.period,'Berkas sumber':last.parts.get('induk').path})));
    add('tahun-buku',reg,'Histori tahun buku',annual.map(f=>{const main=first(rowsOf(f.parts.get('induk'))).MainFormData||{};return {'Tahun SPT':f.year,Versi:f.version,Awal:date(main.AccountingPeriodStart),Akhir:date(main.AccountingPeriodEnd),'Berkas sumber':f.parts.get('induk')?.path};}));
  }
  add('pihak',related,'Daftar pihak terkait',input.pihak,'',fpaths(['pihak']));
  add('relasi',related,'Relasi transaksi',relate(pkg),'PPN dan Unifikasi memakai versi terakhir tiap masa dalam paket. Rekap memisahkan sumber serta identitas yang tersedia.');
  const led=packageLedger(pkg);
  const ledgerNote=pkg.entries.some(e=>e.cap?.lengkap===false&&(e.cap.sumber==='bb'||e.path.startsWith('bukubesar/')))?
    'Rincian buku besar dalam paket ini belum lengkap. Hasil mengikuti transaksi yang tersedia.':'';
  const filed=submittedReturnRows(pkg).map(({meta})=>meta);
  const dates=filed.map(row=>{
    const reported=submittedDay(row), deadline=sptDay(row.ExpectedReturnDate);
    return {Jenis:row.ReturnSheetTypeCode==='LBT_LBTR'?'SPT PBB':fieldValue('ReturnSheetTypeCode',row.ReturnSheetTypeCode),
      Masa:fieldValue('TaxPeriodCode',row.TaxPeriodCode),'Versi SPT':fieldValue('ReturnSheetModel',row.ReturnSheetModel),...receiptFields(row),'Tanggal lapor':reported,'Batas pada sumber':deadline,
      'Posisi tanggal':row.ReturnSheetModel!=='Normal'?'Pembetulan atau jenis lain':!reported||!deadline?'Belum dapat dibandingkan':reported>deadline?'Lewat tanggal pada sumber':'Dalam tanggal pada sumber','Berkas sumber':row['Berkas sumber']};
  });
  add('lapor',obligations,'Pemenuhan pelaporan',dates,'Perbandingan memakai tanggal yang disimpan dalam paket. Masa tanpa data memerlukan pemeriksaan ketersediaan sumber.');
  const calendar=filingCalendar(filed,led,pkg.manifest.opsi?.periode);
  if(calendar.length)Object.assign(sections.at(-1),{blocks:[...calendar,{title:'Rincian pelaporan dalam berkas',fold:true,rows:readableRows(dates)}],
    note:'Kalender memakai SPT normal per masa. Batas yang jatuh pada Sabtu atau Minggu digeser ke Senin. “Ada setoran” berarti buku besar memuat pembayaran untuk masa dan jenis pajak itu. Periksa alokasinya sebelum menyimpulkan pelunasan.',
    count:calendar.reduce((n,b)=>n+b.rows.length,0)});
  add('terlambat',obligations,'Pengawasan keterlambatan lapor',dates.filter(r=>r['Posisi tanggal']==='Lewat tanggal pada sumber'),'Cocokkan hari libur, pengecualian dan STP sebelum menilai sanksi.');
  const late=lateFilings(pkg,filed,led);
  Object.assign(sections.at(-1),{count:late.length,blocks:[{title:'SPT normal yang melewati batas lapor',rows:late},
    {title:'Rincian berdasarkan tanggal batas asli, semua masa',fold:true,rows:readableRows(sections.at(-1).rows)}],
    note:'Perbandingan mengikuti periode paket dan menyesuaikan Sabtu atau Minggu. Periksa hari libur, relaksasi, dan STP sebelum menilai sanksi Pasal 7 KUP. Potensi denda hanya ditampilkan bila pengujian memiliki bukti yang cukup.'});
  add('bank',payment,'Rekening bank',input.bank,'',fpaths(['bank']));
  add('tagihan',payment,'Sisa tagihan',led.filter(r=>number(r.AmountLeft)!==null && r.AmountLeft<0),ledgerNote);
  add('kredit',payment,'Saldo kredit dan pengembalian',led.filter(r=>r.AccountingTypeCode==='Refund'||number(r.AmountLeft)>0),ledgerNote);
  const deposits=led.filter(r=>r.AccountingTypeCode==='Payment');
  add('pembayaran',payment,'Rincian pembayaran',deposits,ledgerNote);
  const grouped=new Map();
  for(const r of deposits){const y=date(r.PostingDate).slice(0,4),tax=r.RevenueCode ?? '',way=r.AccountingTypeDetailCode ?? '',k=JSON.stringify([y,tax,way]);
    if(!grouped.has(k))grouped.set(k,{Tahun:y,KAP:tax,Cara:way,values:[]});
    grouped.get(k).values.push(r.Amount);
  }
  add('rekap-bayar',payment,'Ikhtisar pembayaran',[...grouped.values()].map(({values,...r})=>({...r,Transaksi:values.length,Nilai:total(values)})),ledgerNote);
  add('pemenuhan-bayar',payment,'Pemenuhan pembayaran',reconcilePayments(forms,led),
    ['Kewajiban yang merujuk SPT versi terakhir dibandingkan dengan setoran pada KAP dan masa yang sama. Periksa alokasi pembayaran.',
      ledgerNote].filter(Boolean).join(' '));
  add('pbk',payment,'Pemindahbukuan',led.filter(r=>r.AccountingTypeDetailCode==='BT'||/^Balance Transfer/.test(r.ReferenceType)),ledgerNote);
  add('produk-hukum',payment,'Produk hukum',led.filter(r=>r.AccountingTypeCode==='TaxNotice'||['NoticeOfTaxCollection','TaxAssessment'].includes(r.ReferenceType)),ledgerNote);
  add('pbb',reg,'Objek pajak (PBB)',input.pbb,'',fpaths(['pbb']));
  sections.at(-1).blocks=[{title:'Daftar objek PBB',rows:registryTable('pbb',input.pbb,presentRows)}];
  if(!isOp){
    add('harta',assets,'Harta SPT Badan',annual.flatMap(f=>sourceRows([...f.parts].filter(([p])=>/^l9-\d/.test(p)).map(([,e])=>e)).map(r=>({'Tahun SPT':f.year,...r}))));
  } else {
    const group='SPT orang pribadi', base=op.map(f=>({f,r:first(rowsOf(f.parts.get('induk')))}));
    add('op-rezim',group,'Isian rezim per tahun',base.map(({f,r})=>({'Tahun SPT':f.year,'Sumber penghasilan':r.SourceOfIncome,'Metode pembukuan':r.TypeOfBookKeeping,'Penghasilan neto usaha atau pekerjaan bebas':r.NetIncomeFromBusinessProfession,'Berkas sumber':f.parts.get('induk')?.path})));
    add('op-ringkas',group,'Ringkasan SPT OP',base.map(({f,r})=>({'Tahun SPT':f.year,Versi:f.version,'Penghasilan neto':r.AnnualNetIncome,'Penghasilan kena pajak':r.TaxableIncome,'PPh terutang':r.IncomeTaxPayable,'Kurang/(lebih) bayar':r.UnderOrOverPaymentTax,'Berkas sumber':f.parts.get('induk')?.path})));
    const partRows=re=>op.flatMap(f=>sourceRows([...f.parts].filter(([part])=>re.test(part)).map(([,e])=>e)).map(r=>({'Tahun SPT':f.year,...r})));
    add('op-penghasilan',group,'Penghasilan dan bukti potong',partRows(/^(l1-d|l1-e|l2-a)$/));
    const debts=base.flatMap(({f,r})=>list(r.PitrL1Form?.ListDebtAtTheEndOfTaxYear).map(row=>({'Tahun SPT':f.year,Jenis:'Utang',...row,'Berkas sumber':f.parts.get('induk').path})));
    add('op-harta',group,'Harta dan utang',[...partRows(/^l1-a[1-6]$/).map(r=>({...r,Jenis:'Harta'})),...debts]);
    add('op-keluarga',group,'Keluarga dan PTKP',base.flatMap(({f,r})=>[
      {'Tahun SPT':f.year,Isian:'Status PTKP',Nilai:r.TaxExemptionType,'Berkas sumber':f.parts.get('induk')?.path},
      ...rowsOf(f.parts.get('keluarga')).flatMap(x=>list(x.FamilyMembers)).map(member=>({'Tahun SPT':f.year,...member,'Berkas sumber':f.parts.get('keluarga').path})),
      ...list(r.PitrL1Form?.ListDependantsFamilyMembers).map(member=>({'Tahun SPT':f.year,...member,'Berkas sumber':f.parts.get('induk')?.path}))
    ]));
    add('op-riwayat',group,'Riwayat SPT Tahunan OP',forms.filter(f=>f.type==='OP').map(f=>({Jenis:typeNames.OP,Tahun:f.year,Versi:f.version,'Tanggal lapor':f.reportDate ?? submittedDay(f.meta),...receiptFields(f.meta),Sumber:f.key})));
  }
  return sections;
}

const cachedSections=new WeakMap();
const rowsWithSource=new Set(['produk-hukum','cabang']);
export function indexedProfileSections(pkg) {
  if(!cachedSections.has(pkg))cachedSections.set(pkg,profileSections(pkg));
  return cachedSections.get(pkg);
}
function readableRows(rows,includeSource=false){
  const data=rows.map(row=>{
    const out={};
    for(const [key,value] of Object.entries(row)){
      if(['RecordId','AggregateIdentifier','AggregateVersion','RelatedPersonRecordId','CaseAggregateIdentifier','TaxpayerAggregateIdentifier'].includes(key)||
        key==='Berkas sumber'&&!includeSource)continue;
      if(value===null||value===''||value===undefined)continue;
      if(key==='Peristiwa')out[key]=fieldLabel(value);
      else if(key==='Sumber'&&typeof value==='string')out[key]=sourceLabel(value);
      else if(key==='Nomor pada BpsNo')out['Nomor bukti lain']=value;
      else out[key]=value;
    }
    return out;
  });
  return presentRows(data,{value:(key,value)=>{
    const labels=key==='AccountingTypeCode'?ledgerTypeLabels:key==='AccountingTypeDetailCode'?ledgerDetailLabels:null;
    return labels&&Object.hasOwn(labels,value)?labels[value]:fieldValue(key,value);
  }});
}
function blockSheets(section){
  const blocks=section.blocks||[{title:section.title,rows:readableRows(section.rows,rowsWithSource.has(section.id))}];
  return blocks.flatMap((block,i)=>[...(i?[[]]:[]),[block.title],...(block.rows.length?worksheet(block.rows):[[block.empty||'Belum ada data.']])]);
}
export function renderProfile(target,state) {
  const wp=state.pkg.manifest.wp;
  const sections=indexedProfileSections(state.pkg), groups=[...new Set(sections.map(s=>s.group))];
  const sectionFromEntry=sections.find(s=>s.refs.includes(state.selectedEntry));
  const active=sections.find(s=>s.id===state.section)||sectionFromEntry||sections[0];
  const panel=card(''),rail=box('rail'),mobile=el('select');
  mobile.setAttribute('aria-label','Bagian profil WP');
  mobile.className='profile-mobile';
  for(const group of groups) {
    const groupOptions=el('optgroup');groupOptions.label=group;mobile.append(groupOptions);
    for(const s of sections.filter(s=>s.group===group)){
      const option=el('option',s.title+' ('+(s.count??s.rows.length)+')');option.value=s.id;groupOptions.append(option);
    }
  }
  function paint() {
    rail.replaceChildren();
    for(const group of groups){
      rail.append(el('strong',group));for(const s of sections.filter(s=>s.group===group)){
        const b=button(s.title+' ('+(s.count??s.rows.length)+')',()=>state.go('profil',s.id),s===active?'':'secondary');
        b.setAttribute('aria-current',s===active?'page':'false');rail.append(b);
      }
    }
    mobile.value=active.id;
    const paths=active.refs.length?active.refs:[...new Set(active.rows.flatMap(r=>String(r['Berkas sumber']||'').split('\n')).filter(Boolean))];
    const entries=new Set(state.pkg.entries.map(e=>e.path));
    const matched=paths.filter(path=>entries.has(path));
    const refs=matched.length?detail('Lihat sumber di Data mentah',box('toolbar',...matched.map(path=>button(sourceLabel(path),()=>{
      state.selectedEntry=path;state.go('tabel');
    })))):null;
    const summary=active.cards && box('grid',...active.cards.map(([name,value])=>box('kpi',el('small',name),
      el('b',value==null || value===''?'—':typeof value==='number'?value.toLocaleString('id-ID'):value))));
    if(summary && active.id==='utama'){
      summary.classList.add('profile-stats');
      const flags=active.cards.findIndex(([name])=>name==='Penanda aktif');
      if(flags>=0)summary.children[flags].classList.add('profile-flags');
    }
    const options={wp,filename:'RAHASIA-Profil-'+active.id,empty:'Belum ada baris yang dapat ditampilkan dari sumber dalam paket ini.',
      hiddenColumns:['Versi data'],displayHeading:key=>key==='Jenis (kode)'?'Jenis identitas':undefined,
      displayCell:(key,value)=>{
        if(key==='Cara'&&value)return ledgerDetailLabels[value]||'Rincian cara belum tersedia';
        if(key==='Jenis wajib pajak terkait'&&/^TY\d+$/i.test(value))return 'Jenis pihak belum dirinci';
        if(key!=='Jenis (kode)')return undefined;
        if(value==='NPWP15')return 'NPWP 15 digit';
        return /^EXTID[_-]\d+$/i.test(value)?'Jenis identitas lain':undefined;
      }};
    const title=box('profile-heading',el('h2',active.title));
    if(active.blocks)title.append(button('Excel bagian ini',()=>exportSheets([{name:active.title,rows:blockSheets(active)}],options.filename,wp)));
    panel.replaceChildren(title,...(summary?[summary]:[]),...(active.note?[el('p',active.note,'hint')]:[]));
    if(active.blocks){
      const area=box(active.id==='utama'?'profile-facts-grid':'profile-blocks');
      for(const block of active.blocks){
        if(block.layout==='facts'){
          const list=el('dl');
          for(const row of block.rows)list.append(el('dt',row.Isian),el('dd',typeof row.Nilai==='number'?row.Nilai.toLocaleString('id-ID'):row.Nilai));
          area.append(box('profile-facts',el('h3',block.title),list));
        }else{
          const table=dataTable(block.rows,{...options,name:block.title,empty:block.empty||options.empty});
          area.append(block.fold?detail(block.title,table):box('profile-block',el('h3',block.title+' ('+block.rows.length+')'),table));
        }
      }
      panel.append(area);
    }else panel.append(dataTable(readableRows(active.rows,rowsWithSource.has(active.id)),{...options,name:active.title}));
    if(refs)panel.append(refs);
  }
  mobile.onchange=()=>state.go('profil',mobile.value);
  const actions=box('toolbar',button('Excel semua bagian',()=>exportSheets(sections.map(s=>({name:s.title,rows:blockSheets(s)})),'RAHASIA-Profil-WP',wp)),button('Cetak / PDF',()=>window.print()));
  paint();target.append(card('Profil WP',actions),box('split',box('profile-navigation',rail,mobile),panel));
}
