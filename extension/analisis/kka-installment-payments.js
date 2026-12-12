import {normalizeId} from '../app-data.js';
import {directBusinessDay,directRelief,paymentDeadline} from './direct-finding-calendar.js';
import {ledgerAnalysisRow} from './ledger-table.js';
import {rowsOf,sptDay} from './model.js';
import {usesOtherCurrency} from './return-source.js';
import {ledgerRowsEvidence,monthIsComplete} from './temporary-findings-installments.js';

const accounts=new Set(['411125','411126']);
const referenceOf=row=>String(row.ReferenceNumber??row.Referensi??'').trim();
const transactionOf=row=>String(row.RecordId??row.TransactionNumber??row['Nomor Transaksi']??'').trim();
const cash=row=>row.AccountingTypeCode==='Payment'&&row.AccountingTypeDetailCode==='CASH';
const declaration=row=>row.AccountingTypeCode==='OtherTaxReturn'&&row.AccountingTypeDetailCode==='DBP';

export function installmentPaymentChecks(pkg,year) {
  year=String(year);
  const owner=normalizeId(pkg.manifest?.wp?.npwp),cutoff=sptDay(pkg.manifest?.dibuat);
  if(!owner||/^0+$/.test(owner)||pkg.report?.valid!==true||!/^20\d\d$/.test(year))return [];
  const ledger=[];
  for(let i=1;i<=12;i++){
    const month=String(i).padStart(2,'0'),period=year+'-'+month,code=month+month+year;
    const entries=pkg.entries.filter(entry=>entry.path==='bukubesar/'+period+'.json');
    const [entry]=entries;
    if(entries.length!==1||!ledgerRowsEvidence(pkg,entry,owner,year,month,code)||usesOtherCurrency(entry.cap,entry.cap.konteks))continue;
    const complete=monthIsComplete(pkg,entry,owner,year,month,code);
    for(const raw of rowsOf(entry)){
      const row=ledgerAnalysisRow(raw),reference=referenceOf(row);
      if(!accounts.has(String(row.RevenueCode))||String(row.PaymentCode)!=='100'||!reference||/^[-–—]+$/.test(reference))continue;
      ledger.push({row,reference,entry,period,code,complete});
    }
  }
  const payments=[];
  for(const [reference,group] of Map.groupBy(ledger,item=>item.reference)){
    const matches=group.filter(item=>cash(item.row));
    if(matches.length!==1)continue;
    const [{row,entry,period,code,complete}]=matches;
    const [related]=group.filter(item=>item.row!==row);
    const amount=row.Amount,date=sptDay(row.TransactionDate),due=paymentDeadline('PPH25',period),transaction=transactionOf(row);
    const aggregate=entry.cap.payload?.TaxpayerAggregateIdentifier;
    if(!date||!due||cutoff&&date>cutoff||!transaction||!Number.isSafeInteger(amount)||amount<=0||
      group.some(item=>item.period!==period||item.row.PeriodCode!==code||String(item.row.RevenueCode)!==String(row.RevenueCode)||
        item.row.IsCancelled!==false||item.row.AmountLeft!==0||usesOtherCurrency(item.row)||
        item.row.ReferenceType&&item.row.ReferenceType!=='Payment'||
        item.row.TaxpayerAggregateIdentifier&&aggregate&&item.row.TaxpayerAggregateIdentifier!==aggregate||
        [item.row.TaxpayerTIN,item.row.TaxpayerTin,item.row.NPWP,item.row.TIN].filter(Boolean).some(value=>normalizeId(value)!==owner)))continue;
    const dates=group.flatMap(item=>[sptDay(item.row.DueDate),sptDay(item.row.PaymentDueDate)]).filter(Boolean);
    if(dates.some(value=>directBusinessDay(value)!==due))continue;
    // The visible ledger may show one transaction number for both accounting entries.
    const otherTransaction=related&&transactionOf(related.row);
    const paired=group.length===2&&declaration(related.row)&&related.row.Amount===-amount&&
      sptDay(related.row.TransactionDate)===date&&otherTransaction&&(!row.RecordId||row.RecordId!==related.row.RecordId);
    if(!paired&&!(group.length===1&&complete&&row.ReferenceType==='Payment'&&row.RecordId))continue;
    const days=Math.max(0,(Date.parse(date)-Date.parse(due))/86400000);
    const proof=paired?'Setoran dan pelaporan melalui pembayaran':'Pembayaran tunai pada buku besar lengkap';
    const source=entry.path+' · '+[transaction,paired&&otherTransaction!==transaction?otherTransaction:''].filter(Boolean).join(' dan ');
    payments.push({kind:'PPh Pasal 25',period,account:String(row.RevenueCode),code:'100',reference,date,due,days,applied:amount,
      relief:days?directRelief('PPH25',period,'payment',date):'',proof,source});
  }
  return payments;
}
