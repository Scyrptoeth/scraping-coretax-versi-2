import {normalizeId} from '../app-data.js';
import {verifyHomeRowOwners} from '../app-home-plan.js';
import {ledgerTotalsVerified} from '../ledger-coverage.js';
import {ledgerCancellation} from '../ledger-status.js';
import {displayedLedgerId,ledgerAnalysisRow} from './ledger-table.js';
import {captureGridRecords} from './reconciliation-source.js';
import {usesOtherCurrency} from './return-source.js';
import {homeLedgerCovered,ledgerPageCountProven,ledgerRowsEvidence} from './temporary-findings-installments.js';
import {sourceAmount} from './withholding-forms.js';

export function monthlyLedgerSource(pkg,period,failed){
  const path='bukubesar/'+period+'.json',entry=pkg.entries.find(item=>item.path===path&&item.cap.sumber==='bb');
  if(!entry)return {coverage:failed.has(path)?'Gagal ditarik':'Belum tersedia',complete:false,paths:[],records:[]};
  const {cap}=entry,query=cap.payload||{},owner=normalizeId(pkg.manifest.wp?.npwp);
  const [year,month]=period.split('-'),code=month+month+year;
  const grid=captureGridRecords(entry);
  const unverified={coverage:'Sumber belum dapat diverifikasi',complete:false,paths:[path],records:[]};
  if(!owner||!grid||usesOtherCurrency(cap,cap.konteks))return unverified;
  const proof=cap.buktiCakupanBukuBesar;
  const summaryPath=proof?.berkasTotal;
  const hasSummary=summaryPath==='bukubesar-total/'+period+'.json'&&pkg.entries.some(item=>item.path===summaryPath);
  const paths=hasSummary?[path,summaryPath]:[path];
  const fromHome=cap.halamanSumber?.some(page=>page?.pencocokan?.dariBeranda);
  const visibleSelection=fromHome?cap.halamanSumber[0]?.pemilihanBukuBesar:undefined;
  const records=grid.map(record=>{
    const row=ledgerAnalysisRow(record.row),type=String(row.AccountingTypeCode??'').trim().toLowerCase();
    const account=/^\d{6}/.exec(String(row.RevenueCode??''))?.[0]??'';
    const id=displayedLedgerId(row.RecordId),ref=displayedLedgerId(row.ReferenceNumber??row.Referensi);
    const transaction=displayedLedgerId(row['Nomor Transaksi']);
    return {...record,row,account,type,id:id||(!id&&row!==record.row&&transaction&&ref?'tampilan/'+transaction+'/'+ref:''),
      reference:ref||transaction||id,amount:sourceAmount(row.Amount),status:ledgerCancellation(record.row,visibleSelection)};
  });
  try{verifyHomeRowOwners(grid.map(record=>record.row),{source:'bb',wp:owner});}catch{return unverified;}
  if(records.some(({row})=>String(row.PeriodCode)!==code||
    row.TaxpayerAggregateIdentifier&&query.TaxpayerAggregateIdentifier&&
    row.TaxpayerAggregateIdentifier!==query.TaxpayerAggregateIdentifier))return unverified;

  const reported=ledgerRowsEvidence(pkg,entry,owner,year,month,code);
  const hasDisplay=records.some((record,i)=>record.row!==grid[i].row);
  const monthIsBound=records.length>0||Number(cap.konteks?.masa)===Number(month)&&String(cap.konteks?.tahun)===year||
    Array.isArray(query.Filters)&&query.Filters.some(filter=>filter?.PropertyName==='PeriodCode'&&String(filter.Value)===code);
  const complete=!failed.has(path)&&!cap.tidakTersedia&&monthIsBound&&Boolean(reported)&&
    (proof?ledgerTotalsVerified(pkg,entry):
      (fromHome||hasDisplay)?cap.lengkap===true&&homeLedgerCovered(entry,owner,code,records.length):
        ledgerPageCountProven(entry,records.length));
  return {complete,coverage:complete?(records.length?'Lengkap':'Nol terkonfirmasi'):'Sebagian',paths,records};
}
