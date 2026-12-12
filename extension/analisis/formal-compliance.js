import {afterWeekend,receiptFields,returnCodes,sptDay,submittedDay,typeNames} from './model.js';
import {inPeriod,rangeIsValid} from '../app-spt-plan.js';
import {fieldValue} from './display-fields.js';
import {packageLedger} from './profile.js';
import {filingPeriod,submittedReturnRows} from './profile-filing.js';
import {confirmedAbsentPeriods} from './indicative-source.js';
import {listedReturns} from './return-source.js';

const months=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const monthlyIncomeTax=new Set(['411121','411124','411125','411126']);
const namesByCode=new Map(Object.entries(returnCodes).map(([type,code])=>[code,typeNames[type]]));
const directoryTypes=['PPN','PPH2126','UNIFIKASI','PPN-PEMUNGUT','BADAN','OP'];
function lateDays(date,due){
  return date&&due?Math.max(0,(Date.parse(date)-Date.parse(due))/86400000):null;
}

export function filingAndPaymentRows(pkg,year){
  return filingAndPaymentReport(pkg,year).rows;
}

export function filingAndPaymentReport(pkg,year){
  const forms=pkg.forms.filter(f=>f.year===String(year));
  const rows=[['Pelaporan SPT normal'],['Jenis SPT','Masa','BPE','Tanggal lapor','Batas sumber','Batas setelah akhir pekan','Ketepatan','Terlambat (hari)',
    'Berkas asal','Nomor penerimaan dokumen','Nomor pada BpsNo','Dasar pelaporan']];
  function addFiling(type,period,meta,day,due,source,basis){
    const numbers=receiptFields(meta),adjusted=afterWeekend(due);
    rows.push([type,period,numbers.BPE,day,due,adjusted,
      !day||!adjusted?'Belum dinilai':day>adjusted?'Lewat batas':'Tepat',lateDays(day,adjusted),source,
      numbers['Nomor penerimaan dokumen'],numbers['Nomor pada BpsNo'],basis]);
  }
  const normal=forms.filter(f=>f.version===0),matched=new Set(normal.map(f=>f.listedRow).filter(Boolean));
  for(const f of normal){
    addFiling(typeNames[f.type]||f.type,f.period,f.meta,f.reportDate,f.dueDate,f.reportSource,
      f.listedRow?'Daftar pelaporan dan rekaman SPT':'Rekaman SPT');
  }
  for(const {row,meta} of submittedReturnRows(pkg)){
    if(meta.ReturnSheetModel!=='Normal'||matched.has(row))continue;
    const period=filingPeriod(meta);
    if(period?.year!==Number(year))continue;
    const label=period.month?year+'-'+String(period.month).padStart(2,'0'):String(year);
    const code=meta.ReturnSheetTypeCode;
    const type=namesByCode.get(code)??fieldValue('ReturnSheetTypeCode',code);
    addFiling(type,label,meta,submittedDay(meta),sptDay(meta.ExpectedReturnDate),meta['Berkas sumber'],'Daftar pelaporan');
  }
  const filings=rows.slice(2);
  const directory=filingDirectoryMatrix(pkg,String(year));
  if(directory.rows.length){
    rows.push([],['Versi pada daftar SPT dilaporkan'],
      ['Jika ada pembetulan, sel menunjukkan versi tertinggi yang terbaca. Cakupan rekaman SPT ditampilkan pada tabel berikutnya.'],
      ['Jenis SPT',...months,'Tahunan','Berkas daftar SPT'],...directory.rows);
  }
  rows.push([],['Versi SPT yang tersedia dalam paket'],['Jenis SPT',...months]);
  const kindPeriods=new Map();
  for(const f of forms){
    if(!kindPeriods.has(f.type))kindPeriods.set(f.type,new Map());
    const periods=kindPeriods.get(f.type);
    periods.set(f.period,Math.max(periods.get(f.period)??0,f.version));
  }
  for(const [type,periods] of kindPeriods){
    if(periods.has(String(year))){rows.push([typeNames[type]||type,'Tahunan · '+version(periods.get(String(year)))]);continue;}
    rows.push([typeNames[type]||type,...months.map((_,m)=>version(periods.get(year+'-'+String(m+1).padStart(2,'0'))))]);
  }
  rows.push([],['Setoran pada buku besar untuk masa terpilih'],['KAP','KJS','Kode masa','Tanggal transaksi','Tanggal pembukuan','Jumlah','Batas pada sumber','Hari setelah batas sumber','Referensi','Berkas asal']);
  const ledger=packageLedger(pkg).filter(r=>/^\d{8}$/.test(r.PeriodCode)&&String(r.PeriodCode).slice(-4)===String(year));
  const toCheck=[];
  for(const r of ledger.filter(r=>r.AccountingTypeCode==='Payment')){
    const period=String(r.PeriodCode);
    const date=sptDay(r.TransactionDate),due=sptDay(r.DueDate)||sptDay(r.PaymentDueDate);
    rows.push([r.RevenueCode,r.PaymentCode,period,date,sptDay(r.PostingDate),r.Amount,due,lateDays(date,due),r.ReferenceNumber??r.Referensi,r['Berkas sumber']]);
    const month=Number(period.slice(0,2));
    if(Number(year)<2025||period.slice(0,2)!==period.slice(2,4)||month<1||month>12||
        !monthlyIncomeTax.has(String(r.RevenueCode))||String(r.PaymentCode)!=='100')continue;
    const nominal=new Date(Date.UTC(Number(year),month,15)).toISOString().slice(0,10);
    const days=lateDays(date,due||nominal);
    if(days>0)toCheck.push([r.RevenueCode,r.PaymentCode,period,date,due||nominal,days,r.Amount,
      due?'Batas yang tercantum pada sumber':'Tanggal 15 sebelum penyesuaian hari libur',r['Berkas sumber']]);
  }
  rows.push([],['Setoran masa PPh yang perlu diperiksa tanggalnya'],['Periksa hari kerja berikutnya jika tanggal 15 jatuh pada hari libur, serta relaksasi yang berlaku untuk WP.'],
    ['KAP','KJS','Kode masa','Tanggal transaksi','Tanggal pembanding','Hari setelah pembanding','Jumlah','Dasar pembanding','Berkas asal'],...toCheck);
  rows.push([],['Sisa kewajiban dan status yang tercatat'],['Kode masa','Tipe','KAP','Referensi','Jumlah kewajiban','Sisa kewajiban','Status pada sumber','Berkas asal']);
  for(const r of ledger){
    if(!Number.isFinite(r.Amount)||r.Amount>=0)continue;
    const flags=[[r.IsUnderObjection,'Sedang keberatan'],[r.IsLegallyBound,'Berkekuatan hukum tetap']];
    const status=flags.filter(([flag])=>flag===true).map(([,name])=>name).join(' · ');
    if(!(Number.isFinite(r.AmountLeft)&&r.AmountLeft<0)&&!status)continue;
    rows.push([String(r.PeriodCode),r.AccountingTypeCode,r.RevenueCode,r.ReferenceNumber??r.Referensi,-r.Amount,
      Number.isFinite(r.AmountLeft)?-r.AmountLeft:null,status,r['Berkas sumber']]);
  }
  return {rows,filings,directoryGaps:directory.gaps};
}

function filingDirectoryMatrix(pkg,year){
  const rows=[],gaps=[];
  if(pkg.report?.valid===false)return {rows,gaps};
  const opts=pkg.manifest?.opsi,range=opts?.periode;
  const inScope=(month,annual)=>!rangeIsValid(range)||
    inPeriod({year:Number(year),first:month,last:month},annual,range);
  if(!inScope(1,true))return {rows,gaps};
  const dir={...pkg,entries:pkg.entries.filter(entry=>!entry.pages.some(page=>page?.Errors?.length))};
  for(const type of directoryTypes){
    const code=returnCodes[type],annual=type==='BADAN'||type==='OP';
    const listed=listedReturns(dir,year,code);
    if(!listed.size&&!opts?.jenisSpt?.includes(code))continue;
    const absent=annual?new Set():confirmedAbsentPeriods(pkg,year,type);
    const paths=new Set(absent.size?['spt/daftar.json']:[]);
    function cell(period){
      const records=listed.get(period)||[];
      for(const record of records)paths.add(record.path);
      if(!records.length)return absent.has(period)?'Tidak ada pada daftar lengkap':'Belum dapat dipastikan';
      if(records.some(record=>record.version===null))return 'Versi belum diketahui';
      return version(Math.max(...records.map(record=>record.version)));
    }
    const monthly=months.map((_,i)=>annual||!inScope(i+1,false)?null:cell(year+'-'+String(i+1).padStart(2,'0')));
    if(absent.size)gaps.push([typeNames[type],absent.size]);
    const annualCell=annual?cell(year):null;
    rows.push([typeNames[type],...monthly,annualCell,[...paths].join(' · ')||null]);
  }
  return {rows,gaps};
}

function version(value){
  if(value===undefined)return 'Tidak tercantum';
  return value===0?'Normal':'P'+value;
}
