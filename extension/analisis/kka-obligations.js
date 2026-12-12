import {checkIdentity,normalizeId} from '../app-data.js';
import {matchedSptDocument,planSptDetails,rangeIsValid} from '../app-spt-plan.js';
import {filteredSptSource} from '../app-spt-snapshots.js';
import {fieldValue} from './display-fields.js';
import {kkaRegistryEntries} from './kka-management.js';
import {filingAccounts,filingCalendar,filingPeriod,submittedReturnRows} from './profile-filing.js';
import {packageLedger} from './profile.js';
import {financialPosition} from './spt-forms.js';
import {returnCodes,rowsOf,sptDay,submittedDay} from './model.js';
import {sourceProblem,usesOtherCurrency} from './return-source.js';
import {sourceAmount,withholdingSnapshot} from './withholding-forms.js';

const title='L-4b Pemenuhan Kewajiban';
const noFiling='Belum tercantum';
const matchedObject='NOP cocok dengan registrasi';
const withholdingCode='ICT_WITR';
const snapshotStatus='Lihat nominal pada cuplikan induk';
const snapshotCountLabel='Masa PPh 21/26 dengan nominal pada cuplikan induk';
const monthCode=month=>String(month).padStart(2,'0');
const key=(code,year,month)=>[code,year,month].join('/');
const sources=paths=>[...new Set(paths.filter(Boolean))].join(' · ');
const stated=value=>value!=null&&String(value).trim()!=='';

function groupRows(rows,getKey){
  const groups=new Map();
  for(const row of rows){
    const id=getKey(row);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(row);
  }
  return groups;
}

function owned(row,owner){
  try{checkIdentity([row],owner);}catch{return false;}
  return [row.TaxpayerTIN,row.TaxpayerTin].filter(stated).every(id=>normalizeId(id)===owner);
}

function objectNumber(row){
  const numbers=[...new Set([row.TaxObjectNumber,row.NOP].filter(stated).map(value=>
    typeof value==='string'?value.replace(/[.\s-]/g,''):''))];
  return numbers.length===1&&/^\d{18}$/.test(numbers[0])&&!/^0+$/.test(numbers[0])?numbers[0]:'';
}

function objectRegistry(pkg,owner){
  const files=kkaRegistryEntries(pkg,'pbb','profil/tanah-bangunan.json').flatMap(entry=>{
    const pages=entry.pages.filter(page=>page?.IsSuccessful!==false&&!page?.Errors?.length);
    return pages.length?[{...entry,pages}]:[];
  });
  return {available:files.length>0,byNumber:groupRows(files.flatMap(entry=>rowsOf(entry).flatMap(row=>{
    const number=owned(row,owner)?objectNumber(row):'';
    return number?[{number,path:entry.path}]:[];
  })),row=>row.number)};
}

function describePropertyFiling(row,year,registry){
  const number=objectNumber(row);
  const paths=registry.byNumber.get(number)||[];
  const status=!number?'NOP belum dapat diperiksa':paths.length?matchedObject:
    registry.available?'NOP belum ditemukan pada berkas registrasi':'Registrasi objek belum tersedia';
  return [year,number||null,row.TaxObjectName||row['Nama Objek Pajak']||null,
    fieldValue('ReturnSheetModel',row.ReturnSheetModel)||null,submittedDay(row)||null,sptDay(row.ExpectedReturnDate)||null,
    status,row['Berkas sumber'],sources(paths.map(item=>item.path))||null];
}

function availablePayments(pkg,owner){
  const relevant=pkg.entries.filter(entry=>entry.cap?.sumber==='bb'||entry.path.startsWith('bukubesar/'));
  const ledger={...pkg,entries:relevant.filter(entry=>!entry.pages.some(page=>page?.Errors?.length)&&
    (!stated(entry.cap?.konteks?.npwp)||normalizeId(entry.cap.konteks.npwp)===owner))};
  return groupRows(packageLedger(ledger).filter(r=>r.AccountingTypeCode==='Payment'&&
    (r['Status pembatalan untuk analisis']==='Aktif'||r.IsCancelled===false&&
      r['Status pembatalan untuk analisis']==='Belum diketahui pada paket lama')&&
    sourceAmount(r.Amount)>0&&(sptDay(r.TransactionDate)||sptDay(r.PostingDate))&&
    !usesOtherCurrency(r)&&owned(r,owner)),
  r=>String(r.PeriodCode)+'/'+String(r.RevenueCode));
}

function position(pkg,form,owner){
  const entry=form?.parts.get('induk');
  if(!form||sourceProblem(pkg,form,'induk',entry))return {status:'Induk versi terakhir belum terverifikasi',source:entry?.path};
  const values=rowsOf(entry),body=values[0],main=body?.MainFormData||{};
  if(values.length!==1||usesOtherCurrency(body,main,entry.cap,entry.cap?.konteks)||
    !owned(body,owner)||[body.TIN,main.TIN].filter(stated).some(id=>normalizeId(id)!==owner)||
    [body.TaxPeriodYear,body.TaxYear,main.TaxYear].filter(stated).some(year=>String(year)!==form.year)||
    form.period.includes('-')&&stated(body.TaxPeriodMonth)&&Number(body.TaxPeriodMonth)!==Number(form.period.slice(5)))
    return {status:'Induk belum dapat dibandingkan',source:entry.path};
  const {amount,basis,status,kind}=financialPosition(form,pkg.manifest.wp);
  const described=amount===null?'Angka pada induk belum tersedia':
    kind==='reported-payment'?'Angka setoran tercantum pada induk':
    kind==='withholding'?'Angka pemotongan pada induk':status;
  return {status:described,amount,basis,source:entry.path};
}

function verifiedWithholdingSnapshots(pkg,owner) {
  const period=pkg.manifest.opsi?.periode;
  const forms=(pkg.forms||[]).filter(form=>form.latest&&form.type==='PPH2126'&&
    form.parts.get('induk')?.cap.konteks?.cuplikanTampilan===true);
  if(!forms.length||!rangeIsValid(period))return new Map();
  const failures=new Set((Array.isArray(pkg.manifest.gagal)?pkg.manifest.gagal:[])
    .map(f=>typeof f==='string'?f:f?.path));
  const items=pkg.entries.filter(e=>(e.cap?.sumber==='sptdaftar'&&e.cap.payload?.isArchieved!==true||
    e.cap?.sumber==='sptisi'&&e.cap.konteks?.spt?.jenis===withholdingCode)&&
    !failures.has(e.path)&&!failures.has('data/'+e.path));
  const {documents}=planSptDetails({wp:owner,period,items,types:[withholdingCode],strictReceipts:true});
  const bySlot=new Map(documents.map(doc=>[JSON.stringify([doc.type,doc.period,doc.revision]),doc]));
  return new Map(forms.flatMap(form=>{
    const entry=form.parts.get('induk'),{cap}=entry;
    if(!items.includes(entry)||usesOtherCurrency(cap,cap.konteks)||filteredSptSource(cap.payload)||
      cap.halamanSumber?.some(page=>page.pencocokan?.filterTampilan)||!matchedSptDocument(entry,owner,bySlot))return [];
    const fields=withholdingSnapshot(form,pkg.manifest.wp).filter(field=>Number.isFinite(field.value));
    return fields.length?[[form.period,{form,fields,source:entry.path}]]:[];
  }));
}

export function kkaObligationsAppendix(pkg,year){
  const selected=String(year),owner=normalizeId(pkg.manifest?.wp?.npwp);
  const trusted=owner&&!/^0+$/.test(owner)&&pkg.report?.valid!==false;
  const directoryPackage={...pkg,entries:pkg.entries.filter(entry=>!entry.pages.some(page=>page?.Errors?.length))};
  const filed=trusted?submittedReturnRows(directoryPackage).map(({meta})=>meta).filter(row=>owned(row,owner)):[];
  const directory=groupRows(filed,row=>{
    const p=filingPeriod(row);
    return p?key(row.ReturnSheetTypeCode,p.year,p.month):'';
  });
  const latest=new Map((pkg.forms||[]).filter(form=>form.latest).map(form=>
    [key(returnCodes[form.type],form.year,Number(form.period.slice(5))),form]));
  const payments=trusted?availablePayments(pkg,owner):new Map();
  const snapshots=trusted?verifiedWithholdingSnapshots(directoryPackage,owner):new Map();
  const registry=trusted&&filed.some(row=>row.ReturnSheetTypeCode==='LBT_LBTR')?objectRegistry(pkg,owner):null;
  const details=[],propertyDetails=[],snapshotDetails=[],counts=new Map();
  const bump=name=>counts.set(name,(counts.get(name)||0)+1);
  function describe(status,{code,type,year:taxYear,month}){
    if(status===noFiling){
      if(String(taxYear)===selected)bump(status);
      return status;
    }
    const slot=key(code,taxYear,month),digits=monthCode(month);
    const period=month?taxYear+'-'+digits:String(taxYear);
    const documents=directory.get(slot)||[];
    const isPropertyFiling=code==='LBT_LBTR';
    if(isPropertyFiling)propertyDetails.push(...documents.map(row=>describePropertyFiling(row,taxYear,registry)));
    const snapshot=code===withholdingCode?snapshots.get(period):null;
    if(snapshot)for(const field of snapshot.fields)
      snapshotDetails.push([period,snapshot.form.version,field.label,field.value,field.source,field.path]);
    const state=isPropertyFiling?{status:'Lihat rincian SPOP per objek'}:
      snapshot?{status:snapshotStatus,source:snapshot.source}:position(pkg,latest.get(slot),owner);
    const accounts=month?(filingAccounts[code]||[]):[];
    const observed=accounts.flatMap(account=>payments.get(digits+digits+taxYear+'/'+account)||[]);
    const payment=observed.length?'Ada setoran sejenis':accounts.length?
      'Setoran sejenis belum terlihat':'KAP dan masa pembanding belum ditentukan';
    const filing=isPropertyFiling&&documents.length>1?'Beberapa rekaman objek PBB':
      documents.filter(row=>row.ReturnSheetModel==='Normal').length>1?'Periksa beberapa SPT normal':status;
    if(String(taxYear)===selected){
      bump(filing.split(' · ')[0]);
      if(observed.length)bump('Ada setoran sejenis');
      if(snapshot)bump(snapshotCountLabel);
    }
    details.push([taxYear,type,period,filing,state.status,state.amount??null,state.basis??null,payment,
      sources(documents.map(row=>row['Berkas sumber'])),state.source??null,sources(observed.map(row=>row['Berkas sumber']))]);
    return filing+' · '+state.status+(observed.length?' · '+payment:'');
  }
  const calendar=filingCalendar(filed,[],pkg.manifest?.opsi?.periode,describe);
  const summary=[['Status pada tahun '+selected,'Jumlah']];
  for(const name of ['Tepat','Terlambat','Tanggal belum lengkap','Hanya pembetulan','Periksa beberapa SPT normal',
    'Beberapa rekaman objek PBB','Model belum diketahui',noFiling,'Ada setoran sejenis',snapshotCountLabel]){
    if(counts.has(name))summary.push([name,counts.get(name)]);
  }
  if(summary.length===1)summary.push(['Daftar SPT belum cukup untuk membentuk matriks tahun ini',null]);
  const selectedObjects=propertyDetails.filter(([taxYear])=>String(taxYear)===selected);
  if(selectedObjects.length){
    summary.push(['Rekaman SPOP pada daftar pelaporan',selectedObjects.length],
      ['Rekaman SPOP dengan NOP yang cocok',registry.available?selectedObjects.filter(row=>row[6]===matchedObject).length:null]);
  }
  const rows=[[title],['Tahun KKA',selected],
    ['Matriks mencakup tahun dan masa pada daftar pelaporan dalam rentang paket. Periksa kewajiban WP untuk masa yang belum tercantum.'],
    ['Ketepatan lapor memakai batas dari sumber dan penyesuaian akhir pekan. Periksa hari libur dan relaksasi yang berlaku.'],
    ['Setoran sejenis berasal dari transaksi aktif berangka positif dengan KAP dan masa yang sama. Periksa alokasinya sebelum memastikan pelunasan.'],[],...summary];
  for(const block of calendar){
    const columns=Object.keys(block.rows[0]);
    rows.push([],[block.title],columns,...block.rows.map(row=>columns.map(column=>row[column])));
  }
  rows.push([],['Rincian sumber matriks'],['Tahun','Jenis SPT','Masa','Status lapor','Posisi pada induk','Nilai pada induk (Rp)',
    'Dasar nilai','Setoran menurut buku besar','Berkas daftar SPT','Berkas induk','Berkas buku besar'],...details);
  if(propertyDetails.length)rows.push([],['Rincian SPOP per objek'],
    ['Tanggal mengikuti daftar SPT. Pencocokan NOP memakai berkas registrasi objek dalam paket.'],
    ['Tahun','NOP','Nama objek pada SPOP','Model SPOP','Tanggal lapor','Jatuh tempo pada daftar SPT',
      'Hasil pencocokan','Berkas daftar SPT','Berkas registrasi objek'],...propertyDetails);
  if(snapshotDetails.length)rows.push([],['Rincian nominal cuplikan induk PPh 21/26'],
    ['Angka mengikuti isian yang terbaca pada versi terakhir di daftar. Cakupan induk masih sebagian. Periksa bukti setoran di buku besar.'],
    ['Masa','Pembetulan','Isian pada induk','Nilai (Rp)','Letak isian','Berkas induk'],...snapshotDetails);
  return {title,rows:summary,workbook:{name:title,rows}};
}
