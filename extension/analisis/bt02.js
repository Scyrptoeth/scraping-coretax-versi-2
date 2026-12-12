import {issuedWithholdingReport} from './issued-withholding-analysis.js';
import {monthlyLedgerSource} from './monthly-ledger-source.js';
import {flatten,rowsOf,sptDay} from './model.js';
import {failedSourcePaths} from './reconciliation-source.js';
import {sourceProblem,usesOtherCurrency} from './return-source.js';

export const bt02Title='BT-02 · Rekonsiliasi setoran bukti potong';
export const bt02Tolerance=1000;
const comparedKinds=['BPPU','BPNR','BPSP','BPCY','BP26'];
const comparedAccounts=new Set(['411122','411124','411127','411128','411129']);
const unassigned='Belum terpetakan';

function accountOf(row){
  const article=String(row.TaxArticle??'').toLowerCase();
  const prefix=String(row.TaxObjectCode??'').trim().slice(0,2);
  if(/\b15\b/.test(article))return '411129';
  if(/4\s*(ayat|section|\()\s*\(?2/.test(article)||/final/.test(article))return '411128';
  if(/\b26\b/.test(article))return '411127';
  if(/\b23\b/.test(article))return '411124';
  if(/\b22\b/.test(article))return '411122';
  if(/\b21\b/.test(article))return '411121';
  return {'21':'411121','22':'411122','24':'411124','27':'411127','28':'411128'}[prefix]??'';
}

function rupiahTotal(records,value){
  let total=0n;
  for(const record of records){
    const amount=value(record);
    if(!Number.isSafeInteger(amount)||amount<0||usesOtherCurrency(record.row))return null;
    total+=BigInt(amount);
  }
  const result=Number(total);
  return Number.isSafeInteger(result)?result:null;
}

function classifyPayments(records){
  const seen=new Map();
  const payments=records.filter(record=>record.type==='payment').map(record=>{
    const {row,id,status,amount}=record;
    if(status==='cancelled')return {...record,state:'cancelled'};
    if(status!=='active'||!id||!Number.isSafeInteger(amount)||usesOtherCurrency(row))
      return {...record,state:'unknown'};
    const signature=JSON.stringify([record.account,amount,row.PaymentCode,row.ReferenceNumber,
      row.TransactionType,row.AccountingTypeDetailCode,row.PostingDate,row.TransactionDate]);
    const previous=seen.get(id),debit=amount<0||/^debit$/i.test(String(row.TransactionType??''));
    const payment={...record,state:'active',debit};
    if(previous){
      if(previous.signature===signature)payment.state='duplicate';
      else payment.state=previous.payment.state='unknown';
    }else seen.set(id,{signature,payment});
    return payment;
  });
  return payments;
}

function carryForward(pkg,period){
  const form=pkg.forms.find(item=>item.type==='PPH2126'&&item.period===period&&item.latest);
  if(!form)return [];
  const entry=form.parts.get('induk');
  if(sourceProblem(pkg,form,'induk',entry))return [];
  const fields=new Set(['A26CarryForward','A26CarryForwardPeriodMonth','A26CarryForwardPeriodYear']);
  return entry.pages.flatMap((page,p)=>rowsOf({...entry,pages:[page]}).flatMap((row,i)=>[...flatten(row)].flatMap(([field,value])=>{
    const key=field.split('.').at(-1);
    return fields.has(key)&&value!=null&&value!==false&&String(value).trim()!==''&&!/^0+(?:[.,]0+)?$/.test(String(value).trim())?
      [{path:entry.path,page:p+1,line:i+1,field,value}]:[];
  })));
}

function outcome(account,issuedComplete,ledgerComplete,count,tax,paid){
  if(!issuedComplete)return 'Bukti terbitan belum dapat dibandingkan';
  if(account===unassigned)return 'KAP bukti terbitan belum dapat dipetakan';
  if(!account)return 'Tidak ada bukti aktif untuk diuji';
  if(tax===null||paid===null||!ledgerComplete)return 'Belum dapat dibandingkan';
  if(!count)return 'Tidak ada bukti aktif untuk diuji';
  const delta=tax-paid;
  if(delta>bt02Tolerance)return 'Indikasi kurang setor';
  if(delta<0)return 'Setoran tercatat melebihi PPh';
  if(delta>0)return 'Selisih dalam toleransi';
  return 'Cocok';
}

const issuedStates={
  inactive:'Tidak berlaku',unknown:'Status bukti belum dikenali',duplicate:'Bukti berulang',
  'reported-copy':'Kembar dengan bukti terlapor'
};
const paymentStates={unknown:'Pembayaran belum dapat diperiksa',cancelled:'Dibatalkan',duplicate:'Rekaman berulang'};

function detail(period,account,source,record,type,reference,treatment,value,contribution){
  return {Masa:period,KAP:account,Sumber:source,'Jenis atau kode':type,'Nomor rujukan':reference||null,
    Perlakuan:treatment,'Nilai sumber':value,'Nilai dalam uji':contribution,
    'Tanggal pembukuan':sptDay(record.row?.PostingDate),'Berkas sumber':record.path,Halaman:record.page,Baris:record.line};
}

export function reconcileIssuedPayments(pkg,year){
  year=String(year);
  const issued=issuedWithholdingReport(pkg,year),failures=failedSourcePaths(pkg);
  const groups=[];
  for(const period of issued.periods){
    const scopes=comparedKinds.map(kind=>[kind,issued.group(period,kind)]);
    const inaccessible=scopes.filter(([,capture])=>!capture.comparable);
    const complete=!inaccessible.length;
    const issuePaths=scopes.flatMap(([,capture])=>capture.path?[capture.path]:[]);
    const source=monthlyLedgerSource(pkg,period,failures);
    const payments=classifyPayments(source.records);
    const unknownAccount=payments.some(payment=>!payment.account&&payment.state!=='cancelled');
    const byAccount=new Map();
    for(const r of scopes.flatMap(([,capture])=>capture.records)){
      const account=accountOf(r.row);
      const key=comparedAccounts.has(account)?account:unassigned;
      if(!byAccount.has(key))byAccount.set(key,[]);
      byAccount.get(key).push(r);
    }
    const accounts=[...byAccount.keys()].filter(account=>byAccount.get(account).some(r=>r.state==='active')).sort();
    for(const account of accounts.length?accounts:[null]){
      const bills=account?byAccount.get(account):[...byAccount.values()].flat();
      const active=bills.filter(r=>r.state==='active');
      const applicable=account&&account!==unassigned;
      const selected=applicable?payments.filter(r=>r.account===account):[];
      const adjustments=applicable?source.records.filter(r=>r.type==='adjustment'&&r.account===account&&r.status!=='cancelled'):[];
      const compensation=account==='411127'?carryForward(pkg,period):[];
      const ledgerComplete=source.complete&&!unknownAccount&&!selected.some(r=>r.state==='unknown');
      const tax=complete?rupiahTotal(active,r=>r.tax):null;
      const paid=applicable&&ledgerComplete?rupiahTotal(selected.filter(r=>r.state==='active'),r=>Math.abs(r.amount)):null;
      const status=outcome(account,complete,ledgerComplete,active.length,tax,paid);
      const delta=tax!==null&&paid!==null&&active.length?tax-paid:null;

      const notes=inaccessible.map(([kind,capture])=>kind+' · '+(capture.complete?'Status bukti belum dapat diperiksa':capture.coverage));
      if(unknownAccount||selected.some(r=>r.state==='unknown'))notes.push('Identitas, status, atau KAP pembayaran belum dapat diverifikasi.');
      if(active.some(r=>!r.number))notes.push('Ada bukti aktif tanpa nomor.');
      if(complete&&tax===null)notes.push('Nilai PPh pada bukti aktif belum dapat dijumlahkan.');
      if(selected.some(r=>r.state==='active'&&r.debit))notes.push('Payment sisi debit ikut dalam pembanding Studio. Periksa kemungkinan pemindahbukuan keluar.');
      if(selected.some(r=>r.state==='active'&&r.row.AccountingTypeDetailCode==='BT'))notes.push('Ada pemindahbukuan pada transaksi Payment. Periksa alokasinya.');
      if(adjustments.length)notes.push('Penyesuaian buku besar tercatat, termasuk kompensasi jika kode rincinya CF. Nilainya tidak masuk total Payment.');
      if(compensation.length)notes.push('Induk SPT PPh 21/26 memuat isian kompensasi PPh 26. Periksa asal dan masa kompensasinya.');
      if(status==='Indikasi kurang setor')notes.push('Bandingkan alokasi setoran, kompensasi, deposit dan dokumen WP sebelum menyimpulkan.');
      const coverage=complete?(scopes.every(([,capture])=>!capture.records.length)?'Nol terkonfirmasi':'Lengkap'):
        (scopes.some(([,capture])=>capture.path)?'Sebagian atau perlu diperiksa':'Belum tersedia');
      const summary={Masa:period,KAP:account,Hasil:status,'Cakupan bukti terbitan':coverage,
        'Cakupan buku besar':source.complete&&!ledgerComplete?'Pembayaran belum dapat diverifikasi':source.coverage,
        'Bukti aktif':complete?active.length:null,'PPh bukti terbitan':tax,'Setoran buku besar':paid,Selisih:delta,
        Catatan:notes.join(' '),'Bukti terbitan':issuePaths.join('\n')||null,'Buku besar':source.paths.join('\n')||null,
        'SPT PPh 21/26':compensation[0]?.path??null};
      const details=[
        ...bills.map(r=>detail(period,account,'Bukti terbitan',r,r.kind,r.row.WithholdingSlipsNumber,
          issuedStates[r.state]||(account===unassigned?'KAP belum terpetakan':'Bukti aktif'),r.tax,
          applicable&&tax!==null&&r.state==='active'?r.tax:null)),
        ...selected.map(r=>detail(period,account,'Buku besar',r,[r.type,r.row.AccountingTypeDetailCode,r.row.PaymentCode].filter(Boolean).join(' · '),
          r.reference,paymentStates[r.state]||(r.debit?'Payment sisi debit':'Payment'),r.amount,
          paid!==null&&r.state==='active'?Math.abs(r.amount):null)),
        ...adjustments.map(r=>detail(period,account,'Buku besar',r,r.row.AccountingTypeDetailCode||'Penyesuaian',r.reference,
          'Catatan penyesuaian',r.amount,null)),
        ...compensation.map(r=>detail(period,account,'SPT PPh 21/26',r,r.field,null,'Catatan kompensasi',r.value,null))
      ];
      groups.push({summary,details});
    }
  }
  return groups;
}
