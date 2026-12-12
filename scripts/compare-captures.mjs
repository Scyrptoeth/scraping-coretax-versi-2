import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {checkIdentity,forms,normalizeId,sources} from '../extension/app-data.js';
import {homeWithholdingGroup,verifyHomeRowOwners} from '../extension/app-home-plan.js';
import {withholdingKinds} from '../extension/app-package-entries.js';
import {inPeriod,matchedSptDocument,matchSptVersions,observedSptFailures,periodOf,planSptDetails,rangeIsValid,readSptListRow,sptListContext} from '../extension/app-spt-plan.js';
import {completeView,filteredSptSource} from '../extension/app-spt-snapshots.js';
import {captureTiming,readPackage} from '../extension/archive/package.js';
import {submittedDirectoryProof} from '../extension/archive/submitted-directory.js';
import {dashboardLedgerMetrics} from '../extension/analisis/dashboard-metrics.js';
import {indexPackage,rowsOf,sptDay,submittedDay,submittedListMetadata} from '../extension/analisis/model.js';
import {ledgerAnalysisRow} from '../extension/analisis/ledger-table.js';
import {ledgerCancellation} from '../extension/ledger-status.js';
import {withholdingCoverageVerified} from '../extension/withholding-coverage.js';
import {vatSnapshot} from '../extension/analisis/vat-snapshot.js';
import {displayedVatInvoice,vatCustomsParts,vatInvoiceParts} from '../extension/analisis/vat-invoice.js';
import {fieldLabel,fieldValue} from '../extension/analisis/display-fields.js';
import {documentDay,generalProfile,profileDay,profileLoginDay,profileRisk,profileSupervision} from '../extension/analisis/profile-overview.js';
import {sourceAmount,withholdingSnapshot} from '../extension/analisis/withholding-forms.js';
import {ledgerPageCountProven} from '../extension/analisis/temporary-findings-installments.js';
import {relatedParty} from '../extension/analisis/related-party.js';
import {distinctDocumentRows} from '../extension/document-rows.js';

function rowKey(row){
  return JSON.stringify(row,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}

function readableRows(entry){
  if(!entry.pages.length||entry.pages.some(p=>p==null||p.IsSuccessful===false||p.Errors?.length||p.Payload===null))return null;
  return rowsOf(entry);
}

function rowCounts(rows){
  const counts=new Map();
  for(const row of rows){
    const key=rowKey(row);
    counts.set(key,(counts.get(key)||0)+1);
  }
  return counts;
}

function matchedRows(first,second){
  const available=rowCounts(second);
  let matched=0;
  for(const [key,count] of rowCounts(first))matched+=Math.min(count,available.get(key)??0);
  return matched;
}

function comparisonCounts(reference,candidate,first,second){
  const matched=matchedRows(first,second);
  return {acuan:reference.length,pembanding:candidate.length,cocok:matched,
    berbedaAcuan:first.length-matched,berbedaPembanding:second.length-matched,
    belumDapatDipasangkanAcuan:reference.length-first.length,belumDapatDipasangkanPembanding:candidate.length-second.length};
}

function comparableReturns(rows){
  const records=[];
  for(const row of rows){
    const {type,period,revision,typeConflict}=sptListContext(row);
    if(!type||!period||revision===null||typeConflict)continue;
    const receipts=[row.BpsNo,row['Nomor Bukti Penerimaan']].map(value=>String(value??'').trim())
      .filter(value=>value&&!/^[-–—]+$/.test(value));
    if(new Set(receipts).size>1)continue;
    records.push({key:rowKey([type,period.label,revision,receipts[0]??'']),row});
  }
  return records;
}

const listFields=[
  ['Status SPT',row=>registrationText(fieldValue('ReturnSheetStatusCode',row.ReturnSheetStatusCode))],
  ['Batas sumber',row=>sptDay(row.ExpectedReturnDate)],
  ['Tanggal penerimaan',row=>sptDay(row.ReceiptDate)],
  ['Tanggal lapor di pemutar',submittedDay]
];
function compareReturnLists(reference,candidate){
  const first=comparableReturns(reference),second=comparableReturns(candidate);
  const a=Map.groupBy(first,record=>record.key),b=Map.groupBy(second,record=>record.key);
  const pairs=[];
  let ambiguous=0;
  for(const [key,left] of a){
    const right=b.get(key);
    if(!right)continue;
    if(left.length!==1||right.length!==1){ambiguous++;continue;}
    pairs.push([submittedListMetadata(left[0].row),submittedListMetadata(right[0].row)]);
  }
  const isian=listFields.map(([nama,getValue])=>{
    const counts={cocok:0,berbeda:0,hanyaAcuan:0,hanyaPembanding:0,keduanyaBelumTersedia:0};
    for(const [a,b] of pairs){
      const x=getValue(a),y=getValue(b);
      if(!x&&!y)counts.keduanyaBelumTersedia++;
      else if(!x)counts.hanyaPembanding++;
      else if(!y)counts.hanyaAcuan++;
      else if(x===y)counts.cocok++;
      else counts.berbeda++;
    }
    return {nama,...counts};
  });
  return {rows:comparisonCounts(reference,candidate,first.map(r=>r.key),second.map(r=>r.key)),
    fields:{pasangan:pairs.length,kelompokAmbigu:ambiguous,isian}};
}

const returnListPaths={sptdaftar:'spt/daftar.json',sptarsip:'spt/daftar-arsip.json'};

function comparableDocuments(rows){
  const field=value=>{
    const text=String(value??'').trim();
    return /^[-–—]+$/.test(text)?'':text;
  };
  return rows.flatMap(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row))return [];
    // The number visible in the Coretax document list is the letter number.
    const number=field(row.LetterNumber??row['NOMOR DOKUMEN']);
    const title=field(row.DocumentTitle??row['JUDUL DOKUMEN']);
    if(!number||!title)return [];
    return [[number,title,field(row.CaseNumber??row['NOMOR KASUS'])]];
  });
}

function unnumberedDocumentMetadata(rows){
  // The metadata may repeat and does not establish a document's identity.
  const withoutLetter=rows.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
    !registrationText(row.LetterNumber??row['NOMOR DOKUMEN']));
  const comparable=withoutLetter.flatMap(row=>{
    const title=registrationText(row.DocumentTitle??row['JUDUL DOKUMEN']);
    const issued=documentDay(row.DocumentDate??row['TANGGAL DOKUMEN']);
    const created=documentDay(row.CreationDate??row.CreationDatetime??row['TANGGAL PEMBUATAN']);
    if(!title||!issued||!created)return [];
    const creator=registrationText(row.CreationUser??row['PENGGUNA PEMBUATAN']);
    const caseNumber=registrationText(row.CaseNumber??row['NOMOR KASUS']);
    return [[title,issued,created,creator,caseNumber]];
  });
  return {withoutLetter,comparable};
}

function compareUnnumberedDocumentMetadata(reference,candidate){
  const first=unnumberedDocumentMetadata(reference),second=unnumberedDocumentMetadata(candidate);
  const firstKeys=rowCounts(first.comparable),secondKeys=rowCounts(second.comparable);
  return {...comparisonCounts(first.withoutLetter,second.withoutLetter,first.comparable,second.comparable),
    kombinasiIsianCocok:[...firstKeys.keys()].filter(key=>secondKeys.has(key)).length};
}

function displayedAmount(value){
  if(typeof value==='number')return sourceAmount(value);
  const text=String(value??'').trim();
  if(!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(text))return null;
  return sourceAmount(text.replaceAll('.','').replace(',','.'));
}

function registrationText(value){
  if(!['string','number'].includes(typeof value))return null;
  const text=String(value).normalize('NFC').trim().replace(/\s+/gu,' ');
  return text&&!/^[-–—]+$/.test(text)?text:null;
}

const registryValue=(native,visible,normalize=registrationText)=>row=>normalize(row[native]??row[visible]);
const registryField=(label,native,visible,normalize)=>[label,registryValue(native,visible,normalize)];
const registryDay=(label,native,visible)=>registryField(label,native,visible,v=>profileDay(v)||null);
const registryDateFields=[registryDay('Awal berlaku','ValidFrom','Tanggal Mulai'),registryDay('Akhir berlaku','ValidTo','Tanggal Berakhir')];
const relatedIdentity=row=>{
  const number=registrationText(relatedParty(row).id)?.replace(/[ .-]/g,'');
  return /^\d{15,16}$/.test(number??'')?number:null;
};
const bankAccount=row=>{
  const number=row.BankAccountNumber??row['Nomor Rekening Bank']??row['Nomor Rekening'];
  return typeof number==='string'&&/^\d+$/.test(number.trim())?number.trim():null;
};
const addressKey=row=>{
  const fields=[registryValue('AddressDetail','Detail Alamat')(row),registryValue('PostalCode','Kode Pos')(row)];
  return fields.every(Boolean)?rowKey(fields):null;
};
const taxTypeKey=row=>registrationText(fieldValue('TaxTypeCode',row.TaxTypeCode??row['Jenis Pajak']));
const flagLabels={
  'djp online user':'Djp_Online','validasi surat elektronik':'Email_Validation','validasi nomor telepon':'Phone_Validation',
  'sedang dilakukan permintaan klarifikasi spop pbb':'IS_UNDER_LBTAX_CLARIFICATION',
  'wajib pajak telah mengikuti program pengampunan pajak':'IS_UNDER_TAX_AMNESTY',
  'validasi kata sandi':'Password_Validation','apakah sedang dilakukan pemeriksaan akibat spt lb?':'IS_UNDER_AUDIT',
  'apakah sedang dilakukan pengawasan?':'IS_UNDER_SUPERVISORY'
};
const knownFlagKinds=new Set(Object.values(flagLabels));
function flagKind(row){
  const code=registrationText(row.FlagType);
  if(code)return knownFlagKinds.has(code)?code:null;
  const label=registrationText(row['Jenis Bendera'])?.toLowerCase();
  return Object.hasOwn(flagLabels,label)?flagLabels[label]:null;
}
const flagAppointment=registryValue('AppointmentNumber','Nomor Penunjukan');
const flagDocument=registryValue('DocumentNumber','Nomor Dokumen');
const flagCase=registryValue('CaseNumber','Nomor Kasus');

function visibleDate(value){
  const text=registrationText(value);
  if(!text||/^(?:(?:000[01]|1900)-01-01(?:T00:00:00(?:\.0+)?(?:Z|[+-]\d\d:\d\d)?)?|01-01-(?:000[01]|1900))$/.test(text))return '';
  return profileDay(text)||null;
}
function comparableFlags(rows){
  return rows.flatMap(row=>{
    const kind=flagKind(row);
    if(typeof kind!=='string'||!kind)return [];
    const dates=[visibleDate(row.ValidFrom??row['Berlaku sejak']),visibleDate(row.ValidTo??row['Tanggal Berakhir']),
      visibleDate(row.AppointmentDate??row['Tanggal Penunjukan'])];
    if(dates.some(date=>date===null))return [];
    return [[kind,flagAppointment(row),flagDocument(row),flagCase(row),...dates]];
  });
}
function comparableRegistrationDates(rows){
  return rows.flatMap(row=>{
    const registered=row.TaxStatusCode==='Registered'||!row.TaxStatusCode&&row['Kelompok pendaftaran']==='Terdaftar untuk Jenis Pajak Berikut';
    const dates=[profileDay(row.RegistrationDate??row['Tanggal Pendaftaran']),profileDay(row.TransactionStartDate??row['Tanggal Mulai Transaksi'])];
    return registered&&dates.every(Boolean)?[dates]:[];
  });
}
const registryRules={
  alamat:{key:addressKey,fields:[registryField('RT','Rt','RT'),registryField('RW','Rw','RW'),...registryDateFields]},
  pihak:{key:relatedIdentity,fields:[
    ['Nama pihak terkait',row=>registrationText(relatedParty(row).name)],
    ['Peran',row=>relatedParty(row).role||null],['Jabatan',row=>relatedParty(row).job||null],
    ['Awal berlaku',row=>profileDay(relatedParty(row).from)||null],
    ['Akhir berlaku',row=>profileDay(relatedParty(row).to)||null]]},
  bank:{key:bankAccount,fields:[registryField('Kode bank','BankCode','Kode Bank'),
    registryField('Nama pemilik rekening','Name','Nama Pemilik Rekening'),...registryDateFields]},
  nomorlain:{key:registryValue('IdentificationNumber','Nomor Identifikasi'),fields:[
    ['Jenis identitas',row=>{
      const type=registrationText(row.IdentificationNumberType??row.Tipe);
      return type==='EXTID_010'||type?.toLowerCase()==='npwp 15 digit'?'NPWP 15 digit':null;
    }],...registryDateFields]},
  pbb:{key:registryValue('TaxObjectNumber','NOP',v=>{
    const number=registrationText(v)?.replace(/[ .-]/g,'');
    return /^\d{18}$/.test(number??'')?number:null;
  }),fields:[registryField('Nama objek','TaxObjectName','Nama Objek Pajak'),
    ['Luas objek',r=>Object.hasOwn(r,'PropertySize')?sourceAmount(r.PropertySize):displayedAmount(r['Luas Objek Pajak'])],
    registryDay('Tanggal pendaftaran','RegistrationDate','Tanggal Pendaftaran')]},
  flag:{key:flagAppointment,fields:[['Jenis penanda',flagKind],['Nomor kasus',flagCase],
    ['Nomor dokumen',flagDocument],registryDay('Tanggal penunjukan','AppointmentDate','Tanggal Penunjukan'),
    registryDay('Awal berlaku','ValidFrom','Berlaku sejak'),registryDay('Akhir berlaku','ValidTo','Tanggal Berakhir')]},
  jenispajak:{key:taxTypeKey,fields:[registryDay('Tanggal pendaftaran','RegistrationDate','Tanggal Pendaftaran'),
    registryDay('Mulai transaksi','TransactionStartDate','Tanggal Mulai Transaksi'),
    registryDay('Tanggal permohonan','RequestedDate','Tanggal Permohonan')]}
};
const profileFields=[
  ['NPWP','UniqueIdentificationNumber',value=>normalizeId(value)||null],['Nama','Name'],['Nama dagang','TradingName'],
  ['Jenis WP','TaxpayerType'],['Status WP','TaxpayerStatus'],['Bentuk hukum','LegalStatus'],['Email utama','PrimaryEmailAddress'],
  ['Tanggal pendaftaran','RegistrationDate',profileDay],['Tanggal aktivasi','ActivationDate',profileDay],
  ['Nomor akta perubahan','DeedOfChangeDocument'],['Tanggal perubahan','DateOfChange',profileDay],
  ['Profil risiko','RiskProfileCode',profileRisk],['Seksi pengawasan','SupervisionCode',profileSupervision]
].map(([label,key,normalize])=>[label,row=>{
  const value=generalProfile(row)[key];
  return registrationText(normalize?normalize(value):fieldValue(key,value));
}]);

function compareRegistry(source,reference,candidate){
  let pairs,fields;
  if(source==='info'||source==='login'){
    pairs=reference.length===1&&candidate.length===1?[[reference[0],candidate[0]]]:[];
    fields=source==='info'?profileFields:[['Tanggal login terakhir',r=>profileLoginDay(r)||null]];
  }else{
    if(!Object.hasOwn(registryRules,source))return null;
    const rule=registryRules[source];
    const a=Map.groupBy(reference,rule.key),b=Map.groupBy(candidate,rule.key);
    pairs=[...a].flatMap(([key,left])=>key&&left.length===1&&b.get(key)?.length===1?[[left[0],b.get(key)[0]]]:[]);
    fields=rule.fields;
  }
  const isian=fields.map(([nama,value])=>{
    let cocok=0,berbeda=0,belumDapatDibandingkan=0;
    for(const [a,b] of pairs){
      const x=value(a),y=value(b);
      if(x==null||y==null)belumDapatDibandingkan++;
      else if(x===y)cocok++;
      else berbeda++;
    }
    return {nama,cocok,berbeda,belumDapatDibandingkan};
  });
  return {pasangan:pairs.length,belumBerpasanganAcuan:reference.length-pairs.length,
    belumBerpasanganPembanding:candidate.length-pairs.length,isian};
}

function ledgerTransaction(row){
  if(!row||typeof row!=='object')return null;
  const number=String(row.TransactionNumber??row['Nomor Transaksi']??'').trim();
  const amount=Object.hasOwn(row,'Amount')?sourceAmount(row.Amount):displayedAmount(row.Jumlah);
  return number&&!/^[-–—]+$/.test(number)&&amount!==null?[number,amount]:null;
}

function ledgerRows(rows,withReference){
  return rows.flatMap(row=>{
    const transaction=ledgerTransaction(row);
    if(!transaction)return [];
    const reference=String(row.ReferenceNumber??row.Referensi??'').trim();
    if(withReference&&(!reference||/^[-–—]+$/.test(reference)))return [];
    return [withReference?[...transaction,reference]:transaction];
  });
}

function paymentsByBasis(reference,candidate,basis){
  function select(rows){
    const byBasis=rows.filter(payment=>payment.basis===basis);
    const identified=byBasis.flatMap(({row,postingYear})=>{
      const key=ledgerTransaction(row);
      return key?[[...key,row.PeriodCode??'',postingYear]]:[];
    });
    return {rows:identified,unknown:byBasis.length-identified.length};
  }
  function differences(rows,other){
    const available=rowCounts(other);
    const result={baris:0,jumlah:0};
    for(const row of rows){
      const key=rowKey(row),count=available.get(key)||0;
      if(count)available.set(key,count-1);
      else{result.baris++;result.jumlah+=Math.abs(row[1]);}
    }
    return result;
  }
  const a=select(reference),b=select(candidate);
  const hanyaAcuan=differences(a.rows,b.rows);
  return {dasar:basis==='masa'?'Masa pajak bulanan':'Tanggal pembukuan atau transaksi',
    berpasangan:a.rows.length-hanyaAcuan.baris,hanyaAcuan,hanyaPembanding:differences(b.rows,a.rows),
    belumDapatDipasangkanAcuan:a.unknown,belumDapatDipasangkanPembanding:b.unknown};
}

function compareDashboardPayments(reference,candidate,period){
  const from=period.from.y+(period.from.m===1?0:1),to=period.to.y-(period.to.m===12?0:1);
  const result=[];
  for(let year=from;year<=to;year++){
    const a=dashboardLedgerMetrics(reference,year),b=dashboardLedgerMetrics(candidate,year);
    if(!a.payments.sources.length&&!b.payments.sources.length)continue;
    const summary=record=>({baris:record.paid.length,jumlah:record.payments.value,dataSebagian:record.payments.incomplete});
    result.push({tahun:year,acuan:summary(a),pembanding:summary(b),
      berdasarkan:['masa','tanggal'].map(basis=>paymentsByBasis(a.paid,b.paid,basis))});
  }
  return result;
}

function groupLedgerTransactions(rows){
  return Map.groupBy(rows,row=>{
    const transaction=ledgerTransaction(row);
    return transaction?rowKey(transaction):null;
  });
}

function ledgerViewCounts(entry,rows){
  if(entry.cap.halamanSumber?.length!==1)return null;
  const [observation]=entry.cap.halamanSumber,home=observation?.pencocokan?.dariBeranda;
  const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
  const read=count(home?.barisSumber);
  if(!home||observation.metode!=='Dari beranda Coretax'||observation.baris!==rows.length||read===null||read<rows.length)return null;
  return {halamanTerbaca:count(home.jumlahHalaman),barisTerbaca:read,barisTersimpan:rows.length,
    barisTidakTersimpan:read-rows.length,totalPadaTampilan:count(home.totalTampilan),
    masaTidakDikenali:count(home.masaTidakDikenali),masaBelumDikonfirmasi:count(home.barisMasaBelumDikonfirmasi),
    rentangUtuh:home.rentangUtuh??null};
}

function compareDisplayedReferences(ref,own){
  const result={cocokNomorRujukan:0,cocokKolomReferensi:0,berbeda:0,belumDapatDibandingkan:0};
  for(const [id,rows] of own){
    const other=ref.get(id);
    const referenceShown=rows[0]?.Referensi;
    if(!id||rows.length!==1||other?.length!==1||typeof referenceShown!=='string'||!referenceShown.trim()||
       /^[-–—]+$/.test(referenceShown.trim())){
      result.belumDapatDibandingkan+=rows.length;continue;
    }
    const displayed=referenceShown.trim(),raw=other[0];
    if(String(raw.ReferenceNumber??'').trim()===displayed)result.cocokNomorRujukan++;
    else if(typeof raw.Reference==='string'&&raw.Reference.trim()===displayed)result.cocokKolomReferensi++;
    else if(raw.ReferenceNumber||raw.Reference)result.berbeda++;
    else result.belumDapatDibandingkan++;
  }
  return result;
}

function compareLedgerFields(reference,candidate){
  const pairs=[];
  let pairedWithReference=0,ambiguous=0;
  const references=row=>[row.ReferenceNumber,row.Reference,row.Referensi].map(registrationText).filter(Boolean);
  const shareReference=(a,b)=>a.refs.some(ref=>b.refs.includes(ref));
  for(const [id,rows] of candidate){
    const other=reference.get(id);
    if(!id||!other)continue;
    if(rows.length===1&&other.length===1){pairs.push([other[0],rows[0]]);continue;}
    const own=rows.map(row=>({row,refs:references(row)})),ref=other.map(row=>({row,refs:references(row)}));
    let matched=0;
    for(const item of own){
      const possibles=ref.filter(original=>shareReference(original,item));
      if(possibles.length!==1||own.some(candidate=>candidate!==item&&shareReference(possibles[0],candidate)))continue;
      pairs.push([possibles[0].row,item.row]);matched++;
    }
    pairedWithReference+=matched;
    ambiguous+=Math.min(rows.length,other.length)-matched;
  }
  const normalized=pairs.map(pair=>pair.map(ledgerAnalysisRow));
  const fields=[
    ...['PostingDate','TransactionDate','PaymentDueDate','CollectibleDate','ExpirationDate'].map(name=>[name,row=>sptDay(row[name])||null]),
    ...['AmountLeft','CurrencyAmount','CurrencyAmountLeft','ExchangeRate'].map(name=>[name,row=>sourceAmount(row[name])]),
    ...['PeriodCode','RevenueCode','PaymentCode','CurrencyCode','AccountingTypeCode','AccountingTypeDetailCode','TransactionType','TaxObjectNumber']
      .map(name=>[name,row=>registrationText(row[name])]),
    ['CanBeUsed',row=>typeof row.CanBeUsed==='boolean'?row.CanBeUsed:null],
    ['IsCancelled',row=>{const status=ledgerCancellation(row);return status==='unknown'?null:status;}]
  ];
  const isian=fields.map(([name,read])=>{
    const counts={cocok:0,berbeda:0,hanyaAcuan:0,hanyaPembanding:0,keduanyaBelumTersedia:0};
    for(const [ref,own] of normalized){
      const a=read(ref),b=read(own);
      if(a===null&&b===null)counts.keduanyaBelumTersedia++;
      else if(a===null)counts.hanyaPembanding++;
      else if(b===null)counts.hanyaAcuan++;
      else counts[a===b?'cocok':'berbeda']++;
    }
    return {nama:fieldLabel(name),...counts};
  });
  return {pasangan:pairs.length,pasanganDenganRujukan:pairedWithReference,pasanganAmbigu:ambiguous,isian};
}

function compareLedgerTotals(reference,candidate){
  const fields=[['Debit','Debit'],['Credit','Kredit'],['DebitLeft','Debit Tersisa'],['CreditLeft','Kredit Tersisa'],['Balance','Saldo']];
  const amount=(row,native,displayed)=>Object.hasOwn(row,'Balance')?sourceAmount(row[native]):displayedAmount(row[displayed]);
  return ['Total','Filtered'].flatMap(group=>{
    const left=reference.filter(r=>r?.Key===group),right=candidate.filter(r=>r?.Key===group);
    if(!left.length&&!right.length)return [];
    if(left.length!==1||right.length!==1)
      return [{kelompok:group,barisAcuan:left.length,barisPembanding:right.length,angkaDapatDibandingkan:0,angkaCocok:0}];
    let comparable=0,matched=0;
    for(const [native,displayed] of fields){
      const a=amount(left[0],native,displayed),b=amount(right[0],native,displayed);
      if(a===null||b===null)continue;
      comparable++;
      if(a===b)matched++;
    }
    return [{kelompok:group,angkaDapatDibandingkan:comparable,angkaCocok:matched}];
  });
}

function compareSelection(first,second){
  if(!Array.isArray(first)||!Array.isArray(second))return 'Tidak dapat dipastikan';
  return isDeepStrictEqual(new Set(first),new Set(second))?'Sama':'Berbeda';
}

function captureScope(pkg){
  const options=pkg.manifest.opsi??{};
  if(!Array.isArray(options.sumber))return null;
  const selected=new Set(options.sumber),entriesBySource=Map.groupBy(pkg.entries,e=>e.cap.sumber);
  const perSumber=[...selected].filter(id=>Object.hasOwn(sources,id)).map(id=>{
    const entries=entriesBySource.get(id)??[];
    const complete=entries.filter(e=>e.cap.lengkap===true);
    const partial=entries.filter(e=>e.cap.lengkap===false).length;
    const visibleDirectory=id==='sptdaftar'?submittedDirectoryProof(entries.find(e=>e.path==='spt/daftar.json'),pkg.manifest.wp?.npwp):null;
    return {sumber:sources[id],berkas:entries.length,ditandaiLengkap:complete.length,ditandaiSebagian:partial,
      statusTidakTercatat:entries.length-complete.length-partial,
      lengkapNolBaris:complete.filter(e=>e.cap.total===0&&readableRows(e)?.length===0).length,
      ...(id==='sptisi'?{tampilanUtuh:entries.filter(completeView).length}:{}),
      ...(id==='sptdaftar'?{tampilanUtuh:visibleDirectory?1:0}:{}),
      halaman:entries.reduce((count,e)=>count+e.pages.length,0)};
  }).sort((a,b)=>a.sumber.localeCompare(b.sumber,'id'));
  return {sumberDipilih:selected.size,jenisSptDipilih:Array.isArray(options.jenisSpt)?new Set(options.jenisSpt).size:null,
    gagalMenurutManifest:Array.isArray(pkg.manifest.gagal)?pkg.manifest.gagal.length:null,perSumber};
}

function sharedPeriod(first,second){
  const month=value=>value.y*12+value.m;
  const from=month(first.from)>month(second.from)?first.from:second.from;
  const to=month(first.to)<month(second.to)?first.to:second.to;
  return rangeIsValid({from,to})?{from,to}:null;
}

function rowsInPeriod(rows,range){
  return rows.filter(row=>{
    const {type,period}=sptListContext(row);
    const annual=isAnnualReturn(type);
    return period&&inPeriod(period,annual,range);
  });
}

const isAnnualReturn=type=>type==='ICT_RCITR'||type==='ICT_PITR';
const sptSlot=doc=>rowKey([doc.type,doc.period,doc.revision]);
const snapshotComparisons=new Map([
  ['VAT_VATR',{label:'PPN',read:vatSnapshot}],
  ['ICT_WITR',{label:'PPh2126',read:withholdingSnapshot}]
]);

function indexedSptParts(pkg,wp,period){
  const indexes=pkg.entries.filter(e=>e.cap.sumber==='sptdaftar'&&e.path==='spt/daftar.json');
  const linked=pkg.entries.filter(e=>e.cap.sumber==='sptisi'&&e.cap.konteks?.spt?.dariTautanDaftar);
  const {documents,counts}=planSptDetails({wp,period,items:[...indexes,...linked],strictReceipts:true});
  const daftar={konteksBelumLengkap:counts.missing,konflikIdentitas:counts.conflicts,jenisBelumDikenali:counts.unknown,
    diLuarPilihanJenis:counts.excludedType,diLuarPeriode:counts.outside,barisBerulang:counts.duplicateRows,
    halamanGagal:counts.failedIndexPages};
  const versions=new Map(documents.map(doc=>[sptSlot(doc),doc]));
  const formNumbers=new Map();
  for(const row of indexes.flatMap(e=>readableRows(e)??[])){
    if(typeof row?.RecordId!=='string'||typeof row.ReturnSheetNumber!=='string')continue;
    if(!formNumbers.has(row.RecordId))formNumbers.set(row.RecordId,new Set());
    formNumbers.get(row.RecordId).add(row.ReturnSheetNumber);
  }
  const parts=[],unscoped=[];
  for(const entry of pkg.entries.filter(e=>e.cap.sumber==='sptisi')){
    const context=entry.cap.konteks,spt=context?.spt;
    const annual=isAnnualReturn(spt?.jenis),observed=periodOf(spt?.masa,annual);
    if(!observed){unscoped.push(entry);continue;}
    if(!inPeriod(observed,annual,period))continue;
    if(entry.cap.cuplikanSpt?.utama&&entry.cap.cuplikanSpt.utama!==entry.path)continue;
    const formNumber=formNumbers.get(spt.recordId);
    // An SPT form number in a native package is different from its receipt number.
    const identified=formNumber?.size===1&&formNumber.has(spt.nomor)
      ?{...entry,cap:{...entry.cap,konteks:{...context,spt:{...spt,nomor:''}}}}
      :entry;
    parts.push({entry,doc:matchedSptDocument(identified,wp,versions),part:String(context.bagian??'').trim().toLowerCase()});
  }
  const needsSnapshotForms=parts.some(({entry,doc,part})=>part==='induk'&&snapshotComparisons.has(doc?.type)&&entry.cap.konteks.cuplikanTampilan===true);
  const snapshotForms=new Map(needsSnapshotForms?indexPackage(pkg).forms.filter(form=>form.parts.get('induk')?.cap.konteks?.cuplikanTampilan===true)
    .map(form=>[form.parts.get('induk').path,form]):[]);
  return {parts,unscoped:unscoped.length,versions,daftar,snapshotForms,failures:observedSptFailures(indexes,wp,versions)};
}

function submittedObservations(pkg,wp,period){
  const slots=new Map();
  let readable=false;
  for(const index of pkg.entries.filter(e=>e.path==='spt/daftar.json'&&e.cap.sumber==='sptdaftar'&&normalizeId(e.cap.konteks?.npwp)===wp)){
    for(const [i,page] of index.pages.entries()){
      const rows=readableRows({pages:[page]});
      if(!rows)continue;
      readable=true;
      const proof=index.cap.halamanSumber?.length===index.pages.length?index.cap.halamanSumber[i]?.pencocokan:null;
      const pageNumber=proof?.ownerEvidence==='Panel WP pada SPT Dilaporkan'&&proof.indexScope==='Daftar SPT lintas masa'&&
        Number.isSafeInteger(proof.nomorHalamanSumber)&&proof.nomorHalamanSumber>0?proof.nomorHalamanSumber:null;
      for(const row of rows){
        try{checkIdentity([row],wp);}catch{continue;}
        const data=readSptListRow(row,wp,true);
        if(!data.type||!data.period||data.revision===null||!inPeriod(data.period,isAnnualReturn(data.type),period))continue;
        const slot=sptSlot({...data,period:data.period.label});
        if(!slots.has(slot))slots.set(slot,[]);
        slots.get(slot).push({numbered:Boolean(data.record||data.receipt),conflict:data.conflict,pageNumber});
      }
    }
  }
  return {slots,readable};
}

function directoryEvidence(observed,slot,hasVersion,hasCounterpart){
  const rows=observed.slots.get(slot)??[],pages=[...new Set(rows.map(row=>row.pageNumber).filter(Boolean))].sort((a,b)=>a-b);
  let status;
  if(!observed.readable)status='Daftar belum dapat dibaca';
  else if(!rows.length)status='Baris belum ditemukan pada daftar yang terbaca';
  else if(rows.length>1)status='Beberapa baris untuk jenis, masa, dan pembetulan ini';
  else if(rows[0].conflict)status='Identitas bertentangan pada baris daftar';
  else if(!rows[0].numbered&&!hasVersion)status='Baris ditemukan, nomor dokumen belum tersedia';
  else if(hasVersion&&hasCounterpart)status='Identitas dokumen belum cocok antarpaket';
  else status=hasVersion?'Identitas versi ditemukan':'Identitas dokumen belum dapat diverifikasi';
  return {status,baris:observed.readable?rows.length:null,...(pages.length?{halaman:pages}:{})};
}

function sptNoteVersion(context){
  const {jenis,masa,pembetulan}=context??{},annual=isAnnualReturn(jenis),range=periodOf(masa,annual);
  if(!forms.some(([code])=>code===jenis)||!range||masa!==range.label||!Number.isSafeInteger(pembetulan)||pembetulan<0)return null;
  return {slot:sptSlot({type:jenis,period:masa,revision:pembetulan}),range,annual};
}

function sptReadingIssues(pkg,period){
  const bySlot=new Map(),deferred=new Map();
  let withoutContext=0;
  const checks=Array.isArray(pkg.manifest.cek)?pkg.manifest.cek:[];
  for(const [index,note] of checks.entries()){
    if(note?.kode==='ANTREAN-SPT'&&Array.isArray(note.versiSpt)){
      for(const context of note.versiSpt){
        const version=sptNoteVersion(context);
        if(!version||!inPeriod(version.range,version.annual,period))continue;
        if(!deferred.has(version.slot))deferred.set(version.slot,[]);
        deferred.get(version.slot).push(index+1);
      }
      continue;
    }
    if(note?.kode!=='SPT-TAMPILAN')continue;
    const version=sptNoteVersion(note.konteksSpt);
    const {formulirTerverifikasi,bagianTerbaca,halamanTerbaca}=note.konteksSpt??{};
    if(!version||typeof formulirTerverifikasi!=='boolean'||
       ![bagianTerbaca,halamanTerbaca].every(n=>Number.isSafeInteger(n)&&n>=0)||
       bagianTerbaca>halamanTerbaca||!formulirTerverifikasi&&halamanTerbaca>0){
      withoutContext++;continue;
    }
    if(!inPeriod(version.range,version.annual,period))continue;
    const {slot}=version;
    if(!bySlot.has(slot))bySlot.set(slot,[]);
    bySlot.get(slot).push({formulirTerverifikasi,bagianTerbaca,halamanTerbaca,nomorCatatan:index+1});
  }
  return {bySlot,deferred,withoutContext};
}

function sameListedVersion(first,second){
  if(matchSptVersions(first,second))return true;
  if(first.key!==second?.key||Boolean(first.recordId)===Boolean(second.recordId))return false;
  const [native,visible]=first.recordId?[first,second]:[second,first];
  const fields=visible.receiptFields??{};
  // The official list's visible receipt column corresponds to BpsNo.
  return Object.keys(fields).length===1&&Boolean(fields.label&&fields.label===native.receiptFields?.bps);
}

function withholdingRecord(row){
  if(!row||typeof row!=='object'||Array.isArray(row))return null;
  return {row,number:registrationText(row.WithholdingNumber??row.WithholdingSlipsNumber??row['NOMOR BUKTI POTONG']),
    code:registrationText(row.TaxObjectCode??row['KODE OBJEK PAJAK']),
    gross:Object.hasOwn(row,'GrossIncome')?sourceAmount(row.GrossIncome):displayedAmount(row['PENGHASILAN BRUTO (Rp)']),
    tax:Object.hasOwn(row,'IncomeTax')?sourceAmount(row.IncomeTax):displayedAmount(row['PAJAK PENGHASILAN (Rp)'])};
}

function comparableWithholding(records){
  return records.flatMap(({number,code,gross,tax})=>number&&code&&gross!==null&&tax!==null?[[number,code,gross,tax]]:[]);
}

function compareWithholdingStatus(first,second){
  const status=row=>{
    const value=registrationText(row.Status??row.STATUS)?.toUpperCase();
    return value==='PEMBETULAN'?'AMENDMENT':value;
  };
  if(![...first,...second].some(({row})=>Object.hasOwn(row,'Status')||Object.hasOwn(row,'STATUS')))return null;
  const groups=rows=>Map.groupBy(rows.filter(r=>r.number&&r.code&&r.gross!==null&&r.tax!==null),
    r=>rowKey([r.number,r.code,r.gross,r.tax]));
  const left=groups(first),right=groups(second);
  const result={pasanganUnik:0,kelompokAmbigu:0,cocok:0,berbeda:0,hanyaAcuan:0,hanyaPembanding:0,keduanyaKosong:0};
  for(const [key,a] of left){
    const b=right.get(key);
    if(!b)continue;
    if(a.length!==1||b.length!==1){result.kelompokAmbigu++;continue;}
    result.pasanganUnik++;
    const x=status(a[0].row),y=status(b[0].row);
    if(x&&y)result[x===y?'cocok':'berbeda']++;
    else result[x?'hanyaAcuan':y?'hanyaPembanding':'keduanyaKosong']++;
  }
  return result;
}

function compareUnnumberedEmployeeRows(first,second){
  function key({row,code}){
    const recipient=normalizeId(row.TIN??row['NIK/NPWP']);
    const site=registrationText(row.PlaceOfBusinessID??row['ID TEMPAT KEGIATAN USAHA']);
    const revenue=registrationText(row.RevenueCode??row['KAP-KJS']);
    return recipient&&!/^0+$/.test(recipient)&&site&&code&&revenue?rowKey([recipient,site,code,revenue]):null;
  }
  const a=first.filter(record=>!record.number),b=second.filter(record=>!record.number);
  if(!a.length&&!b.length)return null;
  const left=Map.groupBy(a,key),right=Map.groupBy(b,key);
  const amounts=groups=>[...groups].flatMap(([id,rows])=>id===null?[]:
    rows.flatMap(({gross,tax})=>gross!==null&&tax!==null?[[id,gross,tax]]:[]));
  const pairs=[...left].filter(([id,rows])=>id!==null&&rows.length===1&&right.get(id)?.length===1).length;
  return {...comparisonCounts(a,b,amounts(left),amounts(right)),pasanganUnik:pairs};
}

function compareNumberedRowsWithMissingTax(first,second){
  const countMissing=rows=>rows.filter(row=>row.number&&row.tax===null).length;
  const pphBelumTerbacaAcuan=countMissing(first),pphBelumTerbacaPembanding=countMissing(second);
  if(!pphBelumTerbacaAcuan&&!pphBelumTerbacaPembanding)return null;
  const groups=rows=>Map.groupBy(rows.filter(row=>row.number&&row.code),row=>rowKey([row.number,row.code]));
  const a=groups(first),b=groups(second);
  const result={pphBelumTerbacaAcuan,pphBelumTerbacaPembanding,pasanganUnik:0,brutoCocok:0,brutoBerbeda:0,
    brutoBelumTerbaca:0,pphBelumTerbacaKeduaPaket:0};
  for(const [key,left] of a){
    const right=b.get(key);
    if(left.length!==1||right?.length!==1)continue;
    const [x,y]=[left[0],right[0]];
    if(x.tax!==null&&y.tax!==null)continue;
    result.pasanganUnik++;
    if(x.tax===null&&y.tax===null)result.pphBelumTerbacaKeduaPaket++;
    if(x.gross===null||y.gross===null)result.brutoBelumTerbaca++;
    else if(x.gross===y.gross)result.brutoCocok++;
    else result.brutoBerbeda++;
  }
  return result;
}

function incomingWithholdingGroup(pkg,year,kind,wp){
  const path='bukti-potong-lawan/'+year+'/'+kind+'.json';
  const files=pkg.entries.filter(entry=>entry.path===path&&entry.cap.sumber==='bplawan');
  const unavailable=status=>({rows:null,summary:{status,baris:null}});
  const failures=Array.isArray(pkg.manifest.gagal)?pkg.manifest.gagal:[];
  if(!files.length)return unavailable(failures.some(f=>f?.sumber==='bplawan'&&f.path===path)?'Belum dapat diperiksa':'Belum tersedia');
  if(files.length!==1)return unavailable('Beberapa berkas');
  const entry=files[0],{konteks:ctx={},payload:query={}}=entry.cap;
  const owners=[ctx.npwp,query.IncomeRecipientTin].filter(registrationText);
  if(!owners.length||owners.some(owner=>normalizeId(owner)!==wp)||
    [ctx.tahun,String(query.TaxYear??'').slice(0,4)].filter(registrationText).some(value=>String(value)!==String(year))||
    [ctx.jenis,query.WithholdingSlipsType].filter(registrationText).some(value=>value!==kind))
    return unavailable('Identitas sumber belum cocok');
  const rows=readableRows(entry);
  if(!rows||failures.some(f=>[path,'data/'+path].includes(typeof f==='string'?f:f?.path)))
    return unavailable('Isi belum dapat dibaca');
  try{verifyHomeRowOwners(rows,{source:'bplawan',wp});}catch{return unavailable('Identitas sumber belum cocok');}
  if(rows.some(row=>homeWithholdingGroup(row,kind)?.tahun!==year))
    return unavailable('Identitas sumber belum cocok');
  const filtered=filteredSptSource(query)||[query.TaxPeriod,query.WithholderTin,query.WithholdingSlipsNumber,query.WithholdingSlipsStatus]
    .some(value=>registrationText(value));
  const proven=entry.cap.buktiCakupanBuktiPotong?withholdingCoverageVerified(entry,wp):ledgerPageCountProven(entry,rows.length);
  const complete=!filtered&&proven;
  const partial=filtered||entry.cap.lengkap===false||entry.cap.halamanSumber?.some(page=>page.pencocokan?.morePagesAvailable);
  const status=complete?(rows.length?'Lengkap':'Kosong terkonfirmasi'):partial?'Sebagian':'Kelengkapan belum terkonfirmasi';
  return {rows,summary:{status,baris:rows.length}};
}

function comparableIncomingWithholding(rows){
  return rows.flatMap(row=>{
    const number=registrationText(row.WithholdingSlipsNumber??row.WithholdingSlipNumber??row['Nomor Bukti Pemotongan/Pemungutan']);
    const period=periodOf(row.TaxPeriodCode??row['Masa Pajak'],true);
    const issuer=normalizeId(row.WitholderTin??row.WithholderTin??row['NPWP Pemotong']);
    const code=registrationText(row.TaxObjectCode??row['Kode Objek Pajak']);
    const base=Object.hasOwn(row,'TaxBase')?sourceAmount(row.TaxBase):displayedAmount(row['Dasar Pengenaan Pajak (Rp)']??row['Dasar Pengenaan Pajak']);
    const tax=Object.hasOwn(row,'IncomeTax')?sourceAmount(row.IncomeTax):displayedAmount(row['Pajak Penghasilan (Rp)']??row['Pajak Penghasilan']);
    return number&&period&&issuer&&!/^0+$/.test(issuer)&&code&&base!==null&&tax!==null
      ?[[number,period.label,issuer,code,base,tax]]:[];
  });
}

function compareIncomingWithholding(reference,candidate,wp,period){
  const from=period.from.y+(period.from.m===1?0:1),to=period.to.y-(period.to.m===12?0:1);
  const result=[];
  for(let year=from;year<=to;year++)for(const kind of withholdingKinds){
    const a=incomingWithholdingGroup(reference,year,kind,wp),b=incomingWithholdingGroup(candidate,year,kind,wp);
    result.push({tahun:year,jenis:kind,acuan:a.summary,pembanding:b.summary,
      ...(a.rows&&b.rows?{nilaiSejenis:comparisonCounts(a.rows,b.rows,comparableIncomingWithholding(a.rows),comparableIncomingWithholding(b.rows))}:{})});
  }
  return result;
}

function compareIndukSnapshot(a,b,formsA,formsB,wp,read){
  const snapshotA=a.entry.cap.konteks?.cuplikanTampilan===true,snapshotB=b.entry.cap.konteks?.cuplikanTampilan===true;
  if(snapshotA===snapshotB)return null;
  const visible=snapshotA?a:b,native=snapshotA?b:a;
  const form=(snapshotA?formsA:formsB).get(visible.entry.path);
  const fields=form?read(form,{npwp:wp}).filter(field=>Number.isFinite(field.value)):[];
  const reference=native.entry.cap.lengkap===true?readableRows(native.entry):null;
  const counts={isian:fields.length,cocok:0,berbeda:0,padananBelumTersedia:0};
  const rincian=fields.map(field=>{
    const value=reference?.length===1?field.key.split('.').reduce((parent,key)=>parent?.[key],reference[0]):null;
    const status=!Number.isFinite(value)?'padananBelumTersedia':value===field.value?'cocok':'berbeda';
    counts[status]++;
    return {isian:field.label,hasil:{cocok:'Cocok',berbeda:'Berbeda',padananBelumTersedia:'Padanan angka belum tersedia'}[status]};
  });
  return {cuplikanPada:snapshotA?'Acuan':'Pembanding',...counts,rincian};
}

function comparableVatInvoices(entry,rows,includeTax){
  return rows.flatMap(row=>{
    const visible=displayedVatInvoice(entry,row);
    const number=registrationText(visible?visible.number?.value:row.DocumentNumber??row.TaxInvoiceNumber??row.InvoiceNumber);
    const base=visible?visible.base?.value:sourceAmount(row.TaxBase);
    const tax=visible?visible.vat?.value:sourceAmount(row.VAT);
    if(!number||!Number.isFinite(base)||includeTax&&!Number.isFinite(tax))return [];
    return [includeTax?[number,base,tax]:[number,base]];
  });
}

function sectionCoverage(parts,rows,failure){
  const coverage={berkas:parts.length,halaman:parts.reduce((count,{entry})=>count+entry.pages.length,0),
    barisTersimpan:rows?.length??null,kosongTerkonfirmasi:false};
  if(!parts.length)return failure?{...coverage,status:'Gagal dibaca',...(failure.reason?{keterangan:failure.reason}:{}),
    sumberCatatan:failure.source}:{...coverage,status:'Berkas yang cocok belum tersedia'};
  if(parts.length>1)return {...coverage,status:'Beberapa berkas'};
  if(!rows)return {...coverage,status:'Isi belum dapat dibaca'};
  const {entry}=parts[0],{cap}=entry,proof=cap.halamanSumber||[];
  const totals=new Set(proof.map(page=>page.pencocokan?.rentangTampilan?.total).filter(n=>Number.isSafeInteger(n)&&n>0));
  if(totals.size===1)coverage.totalMenurutTampilan=[...totals][0];
  if(filteredSptSource(cap.payload)||Number(cap.payload?.First)>0||proof.some(p=>p?.pencocokan?.filterTampilan)||
    proof.at(-1)?.pencocokan?.morePagesAvailable===true||Number.isSafeInteger(cap.total)&&cap.total>rows.length||coverage.totalMenurutTampilan>rows.length)
    return {...coverage,status:'Sebagian'};
  if(cap.lengkap===true)return {...coverage,status:'Lengkap menurut paket',kosongTerkonfirmasi:rows.length===0};
  if(completeView(entry))return {...coverage,status:'Tampilan utuh',kosongTerkonfirmasi:rows.length===0};
  return {...coverage,status:'Kelengkapan belum terkonfirmasi'};
}

function compareSptParts(reference,candidate,wp,period){
  const acuan=indexedSptParts(reference,wp,period),pembanding=indexedSptParts(candidate,wp,period);
  const comparableVersions=[...acuan.versions].filter(([slot,doc])=>sameListedVersion(doc,pembanding.versions.get(slot)));
  const result={versiAcuan:acuan.versions.size,versiPembanding:pembanding.versions.size,versiCocok:comparableVersions.length,
    berkasTanpaMasaAcuan:acuan.unscoped,berkasTanpaMasaPembanding:pembanding.unscoped,
    pemeriksaanDaftar:{acuan:acuan.daftar,pembanding:pembanding.daftar},bagian:{}};
  const shared=new Set(comparableVersions.map(([slot])=>slot));
  const directory={acuan:submittedObservations(reference,wp,period),pembanding:submittedObservations(candidate,wp,period)};
  const issues={acuan:sptReadingIssues(reference,period),pembanding:sptReadingIssues(candidate,period)};
  for(const [side,issue] of Object.entries(issues))if(issue.withoutContext)
    result.pemeriksaanDaftar[side].catatanTanpaKonteksSpt=issue.withoutContext;
  const versionRows=new Map([...new Map([...acuan.versions,...pembanding.versions])].map(([slot,doc])=>[slot,
    {jenis:doc.type,masa:doc.period,pembetulan:doc.revision,tercatatAcuan:acuan.versions.has(slot),
      tercatatPembanding:pembanding.versions.has(slot),identitasCocok:shared.has(slot),
      indukAcuan:0,indukPembanding:0,indukBerpasangan:0,lampiranAcuan:0,lampiranPembanding:0,lampiranBerpasangan:0,
      bagianBarisSama:0,bagianBarisBerbeda:0,bagianBelumDapatDibandingkan:0,rincianBagian:[]}]));
  const kindOf=item=>item.part==='induk'?'induk':'lampiran';
  const key=item=>item.doc&&rowKey([sptSlot(item.doc),item.part]);
  for(const kind of ['induk','lampiran']){
    const left=acuan.parts.filter(item=>kindOf(item)===kind),right=pembanding.parts.filter(item=>kindOf(item)===kind);
    const a=Map.groupBy(left,key),b=Map.groupBy(right,key);
    const aFailures=new Map([...acuan.failures.values()].filter(item=>kindOf(item)===kind).map(item=>[key(item),item]));
    const bFailures=new Map([...pembanding.failures.values()].filter(item=>kindOf(item)===kind).map(item=>[key(item),item]));
    for(const [items,side] of [[left,'Acuan'],[right,'Pembanding']])for(const item of items){
      if(item.doc)versionRows.get(sptSlot(item.doc))[kind+side]++;
    }
    const summary={acuan:left.length,pembanding:right.length,berpasangan:0,barisSama:0,barisBerbeda:0,
      barisBelumDapatDibandingkan:0,tanpaIdentitasAcuan:a.get(null)?.length??0,tanpaIdentitasPembanding:b.get(null)?.length??0};
    for(const id of new Set([...a.keys(),...b.keys(),...aFailures.keys(),...bFailures.keys()])){
      if(!id)continue;
      const l=a.get(id)||[],r=b.get(id)||[],aFailure=aFailures.get(id),bFailure=bFailures.get(id);
      const item=l[0]??r[0]??aFailure??bFailure;
      const version=versionRows.get(sptSlot(item.doc));
      const berpasangan=l.length===1&&r.length===1&&version.identitasCocok;
      const first=l.length===1?readableRows(l[0].entry):null,second=r.length===1?readableRows(r[0].entry):null;
      const detail={bagian:item.part,berpasangan,acuan:sectionCoverage(l,first,aFailure),pembanding:sectionCoverage(r,second,bFailure)};
      version.rincianBagian.push(detail);
      if(!berpasangan)continue;
      summary.berpasangan++;
      version[kind+'Berpasangan']++;
      if(!first||!second){summary.barisBelumDapatDibandingkan++;version.bagianBelumDapatDibandingkan++;}
      else if(isDeepStrictEqual(rowCounts(first),rowCounts(second))){summary.barisSama++;version.bagianBarisSama++;}
      else {summary.barisBerbeda++;version.bagianBarisBerbeda++;}
      const snapshot=kind==='induk'?snapshotComparisons.get(l[0].doc.type):null;
      if(snapshot){
        const compared=compareIndukSnapshot(l[0],r[0],acuan.snapshotForms,pembanding.snapshotForms,wp,snapshot.read);
        if(compared){
          const aggregate=summary['pencocokanAngkaCuplikan'+snapshot.label]??={berkas:0,berkasTanpaAngka:0,isian:0,cocok:0,berbeda:0,padananBelumTersedia:0};
          aggregate.berkas++;
          if(!compared.isian)aggregate.berkasTanpaAngka++;
          for(const field of ['isian','cocok','berbeda','padananBelumTersedia'])aggregate[field]+=compared[field];
          version['angkaCuplikan'+snapshot.label]=compared;
        }
      }
      if(kind==='lampiran'&&l[0].doc.type==='ICT_WITR'&&first&&second){
        const a=first.map(withholdingRecord).filter(Boolean),b=second.map(withholdingRecord).filter(Boolean);
        const counts=comparisonCounts(first,second,comparableWithholding(a),comparableWithholding(b));
        const aggregate=summary.pencocokanBuktiPotong??={berkas:0};
        aggregate.berkas++;
        for(const [field,count] of Object.entries(counts))aggregate[field]=(aggregate[field]??0)+count;
        if(['l1a','l1b-a1','l2-a1'].includes(item.part)){
          const status=compareWithholdingStatus(a,b);
          if(status){
            (detail.nilaiBuktiPotong??={}).statusBuktiPotong=status;
            const overview=summary.statusBuktiPotong??={berkas:0};
            overview.berkas++;
            for(const [field,count] of Object.entries(status))overview[field]=(overview[field]??0)+count;
          }
        }
        if(counts.cocok!==counts.acuan||counts.cocok!==counts.pembanding){
          const supplemental={
            l1aTanpaNomorBukti:item.part==='l1a'?compareUnnumberedEmployeeRows(a,b):null,
            buktiBernomorDenganPphKosong:compareNumberedRowsWithMissingTax(a,b)
          };
          for(const [label,comparison] of Object.entries(supplemental)){
            if(!comparison)continue;
            (detail.nilaiBuktiPotong??={})[label]=comparison;
            const overview=summary[label]??={berkas:0};
            overview.berkas++;
            for(const [field,count] of Object.entries(comparison))overview[field]=(overview[field]??0)+count;
          }
          const boundary=entry=>{
            const proof=entry.cap.halamanSumber?.at(-1)?.pencocokan;
            return {halaman:entry.pages.length,lengkap:entry.cap.lengkap??null,tampilanUtuh:completeView(entry),
              masihAdaHalaman:proof?.morePagesAvailable??(proof?.akhirTampilan===true?false:null)};
          };
          (summary.selisihBuktiPotong??=[]).push({masa:version.masa,pembetulan:version.pembetulan,bagian:l[0].part,
            baris:counts,cakupanAcuan:boundary(l[0].entry),cakupanPembanding:boundary(r[0].entry)});
        }
      }
      const customs=vatCustomsParts.has(item.part);
      if(l[0].doc.type==='VAT_VATR'&&(customs||vatInvoiceParts.has(item.part))&&first&&second &&
        [l[0],r[0]].some(source=>source.entry.cap.konteks?.cuplikanTampilan===true)){
        const includeTax=item.part!=='a1';
        const counts=comparisonCounts(first,second,comparableVatInvoices(l[0].entry,first,includeTax),comparableVatInvoices(r[0].entry,second,includeTax));
        detail[customs?'nilaiDokumenA1B1':'nilaiFaktur']=counts;
        const aggregate=summary[customs?'pencocokanDokumenA1B1':'pencocokanFakturPPN']??={berkas:0};
        aggregate.berkas++;
        for(const [field,count] of Object.entries(counts))aggregate[field]=(aggregate[field]??0)+count;
      }
    }
    result.bagian[kind]=summary;
  }
  for(const [slot,version] of versionRows){
    const left=issues.acuan.bySlot.get(slot),right=issues.pembanding.bySlot.get(slot);
    if(left||right)version.kendalaPembacaan={acuan:left??[],pembanding:right??[]};
    const deferredReference=issues.acuan.deferred.get(slot),deferredCandidate=issues.pembanding.deferred.get(slot);
    if(deferredReference||deferredCandidate)version.antreanTertunda={acuan:deferredReference??[],pembanding:deferredCandidate??[]};
    if(!version.identitasCocok){
      version.identitasDaftar={
        acuan:directoryEvidence(directory.acuan,slot,version.tercatatAcuan,version.tercatatPembanding),
        pembanding:directoryEvidence(directory.pembanding,slot,version.tercatatPembanding,version.tercatatAcuan)
      };
    }
    version.rincianBagian.sort((a,b)=>a.bagian==='induk'?-1:b.bagian==='induk'?1:a.bagian.localeCompare(b.bagian,'id',{numeric:true}));
  }
  result.perVersi=[...versionRows.values()].sort((a,b)=>a.jenis.localeCompare(b.jenis)||a.masa.localeCompare(b.masa)||a.pembetulan-b.pembetulan);
  return result;
}

// Compare source paths and separately match SPT versions with their directory evidence.
export function compareCaptures(reference,candidate){
  if(!reference.report.valid||!candidate.report.valid)throw Error('Integritas kedua paket harus terverifikasi.');
  const wp=normalizeId(reference.manifest.wp?.npwp);
  if(!wp||/^0+$/.test(wp)||wp!==normalizeId(candidate.manifest.wp?.npwp))throw Error('Kedua paket harus mencantumkan NPWP yang sama.');
  const period=p=>p.manifest.opsi?.periode;
  const first=period(reference),second=period(candidate);
  const periodsKnown=rangeIsValid(first)&&rangeIsValid(second);
  const differentPeriods=periodsKnown&&!isDeepStrictEqual(first,second);
  const overlap=differentPeriods?sharedPeriod(first,second):null;
  const common=overlap??(periodsKnown&&!differentPeriods?first:null);
  const referenceSelection=reference.manifest.opsi??{},candidateSelection=candidate.manifest.opsi??{};
  const selection={};
  for(const [key,label] of [['sumber','sumberPilihan'],['jenisSpt','jenisSptPilihan']]){
    if(referenceSelection[key]!==undefined||candidateSelection[key]!==undefined)
      selection[label]=compareSelection(referenceSelection[key],candidateSelection[key]);
  }
  const a=new Map(reference.entries.map(e=>[e.path,e])),b=new Map(candidate.entries.map(e=>[e.path,e]));
  const groups=new Map();
  for(const path of new Set([...a.keys(),...b.keys()])){
    const ref=a.get(path),own=b.get(path),id=(ref||own).cap.sumber;
    const source=Object.hasOwn(sources,id)?sources[id]:id==='cari2'?'Identitas WP dari pencarian':'Sumber lain';
    if(!groups.has(source))groups.set(source,{sumber:source,hanyaAcuan:0,hanyaPembanding:0,berpasangan:0,
      kodeSumberBerbeda:0,responsSama:0,barisSama:0,barisBerbeda:0,barisBelumDapatDibandingkan:0});
    const item=groups.get(source);
    if(!own){item.hanyaAcuan++;continue;}
    if(!ref){item.hanyaPembanding++;continue;}
    item.berpasangan++;
    if(ref.cap.sumber!==own.cap.sumber){item.kodeSumberBerbeda++;item.barisBelumDapatDibandingkan++;continue;}
    if(isDeepStrictEqual(ref.pages,own.pages))item.responsSama++;
    const refRows=readableRows(ref),ownRows=readableRows(own);
    if(!refRows||!ownRows)item.barisBelumDapatDibandingkan++;
    else {
      if(isDeepStrictEqual(rowCounts(refRows),rowCounts(ownRows)))item.barisSama++;
      else item.barisBerbeda++;
      if(Object.hasOwn(returnListPaths,id)&&path===returnListPaths[id]){
        const full=compareReturnLists(refRows,ownRows);
        item.pencocokanDaftar=full.rows;
        item.pencocokanIsianDaftar=full.fields;
        if(common){
          const shared=compareReturnLists(rowsInPeriod(refRows,common),rowsInPeriod(ownRows,common));
          item.pencocokanDaftarPeriodeBersama=shared.rows;
          item.pencocokanIsianDaftarPeriodeBersama=shared.fields;
        }
      }
      if(id==='dokumen'&&path==='profil/dokumen.json'){
        item.pencocokanDokumen=comparisonCounts(refRows,ownRows,comparableDocuments(refRows),comparableDocuments(ownRows));
        item.metadataDokumenTanpaNomorSurat=compareUnnumberedDocumentMetadata(refRows,ownRows);
        const refRecords=distinctDocumentRows(refRows),candidateRecords=distinctDocumentRows(ownRows);
        if(refRecords.length!==refRows.length||candidateRecords.length!==ownRows.length){
          item.salinanIdentikDokumen={acuan:refRows.length-refRecords.length,pembanding:ownRows.length-candidateRecords.length};
          item.pencocokanDokumenUnik=comparisonCounts(refRecords,candidateRecords,
            comparableDocuments(refRecords),comparableDocuments(candidateRecords));
          item.metadataDokumenUnikTanpaNomorSurat=compareUnnumberedDocumentMetadata(refRecords,candidateRecords);
        }
      }
      if(path.startsWith('profil/')){
        const registry=compareRegistry(id,refRows,ownRows);
        if(registry)item.pencocokanRegistrasi=registry;
        if(id==='flag')item.pencocokanTampilanPenanda=comparisonCounts(refRows,ownRows,comparableFlags(refRows),comparableFlags(ownRows));
        if(id==='jenispajak')item.pencocokanTanggalJenisPajakTerdaftar=comparisonCounts(refRows,ownRows,
          comparableRegistrationDates(refRows),comparableRegistrationDates(ownRows));
      }
      const ledgerPeriod=/^bukubesar(?:-total)?\/((?:19|20)\d{2}-(?:0[1-9]|1[0-2]|setahun|\d{8}))\.json$/.exec(path)?.[1];
      if(ledgerPeriod&&id==='bb'){
        const referenceGroups=groupLedgerTransactions(refRows),candidateGroups=groupLedgerTransactions(ownRows);
        const readReference=ledgerViewCounts(ref,refRows),readCandidate=ledgerViewCounts(own,ownRows);
        (item.pencocokanBukuBesar??=[]).push({masa:ledgerPeriod,
          nomorDanJumlah:comparisonCounts(refRows,ownRows,ledgerRows(refRows,false),ledgerRows(ownRows,false)),
          termasukNomorRujukan:comparisonCounts(refRows,ownRows,ledgerRows(refRows,true),ledgerRows(ownRows,true)),
          referensiTampilan:compareDisplayedReferences(referenceGroups,candidateGroups),
          pencocokanIsian:compareLedgerFields(referenceGroups,candidateGroups),
          ...(readReference?{pembacaanTampilanAcuan:readReference}:{}),...(readCandidate?{pembacaanTampilanPembanding:readCandidate}:{})});
      }
      if((ledgerPeriod&&id==='bbtotal')||(path==='bukubesar-saldo.json'&&id==='bbsaldo')){
        (item.pencocokanSaldo??=[]).push({masa:ledgerPeriod??'Seluruh periode',baris:compareLedgerTotals(refRows,ownRows)});
      }
    }
  }
  const details=common&&[...reference.entries,...candidate.entries].some(e=>
    e.cap.sumber==='sptisi'||e.cap.sumber==='sptdaftar'&&e.path==='spt/daftar.json')
    ?{rincianSptPeriodeBersama:compareSptParts(reference,candidate,wp,common)}:{};
  const payments=common&&[...a.values(),...b.values()].some(entry=>entry.cap.sumber==='bb')
    ?compareDashboardPayments(reference,candidate,common):[];
  const incoming=common&&[reference,candidate].some(pkg=>
    Array.isArray(pkg.manifest.opsi?.sumber)&&pkg.manifest.opsi.sumber.includes('bplawan')||
    pkg.entries.some(entry=>entry.cap.sumber==='bplawan'))?compareIncomingWithholding(reference,candidate,wp,common):[];
  const acuan=captureScope(reference),pembanding=captureScope(candidate);
  const referenceTiming=captureTiming(reference.manifest.eksekusi),candidateTiming=captureTiming(candidate.manifest.eksekusi);
  return {berkasAcuan:a.size,berkasPembanding:b.size,periodePilihan:periodsKnown?(differentPeriods?'Berbeda':'Sama'):'Tidak dapat dipastikan',
    ...(differentPeriods?{periodeBersama:overlap}:{}),
    ...(acuan||pembanding?{cakupanTarikan:{acuan,pembanding}}:{}),
    ...(referenceTiming||candidateTiming?{durasiTercatat:{acuan:referenceTiming,pembanding:candidateTiming}}:{}),
    ...selection,...details,...(payments.length?{rincianPembayaranDasbor:payments}:{}),
    ...(incoming.length?{rincianBuktiPotongLawan:incoming}:{}),
    perSumber:[...groups.values()].sort((a,b)=>a.sumber.localeCompare(b.sumber,'id'))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const paths=process.argv.slice(2);
    if(paths.length!==2)throw Error('Gunakan node scripts/compare-captures.mjs acuan.zip pembanding.zip');
    const packages=[];
    for(const path of paths){
      try{packages.push(await readPackage(await readFile(path)));}
      catch{throw Error('Berkas tidak dapat dibuka. Pilih dua ZIP CAP-PAKET yang dapat dibaca tanpa kata sandi.');}
    }
    console.log(JSON.stringify(compareCaptures(...packages),null,2));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
