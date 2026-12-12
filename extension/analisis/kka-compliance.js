import {directLaw} from './direct-finding-calendar.js';
import {filingAndPaymentReport} from './formal-compliance.js';
import {installmentPaymentChecks} from './kka-installment-payments.js';
import {compare} from './model.js';

export function kkaCompliance(pkg,year,paymentChecks=[]){
  const title='L-4a Kepatuhan Formal';
  const {rows:detail,filings,directoryGaps}=filingAndPaymentReport(pkg,year);
  const counts=new Map();
  for(const [type,,,,,,status] of filings){
    if(!counts.has(type))counts.set(type,{total:0,onTime:0,late:0,unknown:0});
    const count=counts.get(type);
    count.total++;
    if(status==='Tepat')count.onTime++;
    else if(status==='Lewat batas')count.late++;
    else count.unknown++;
  }
  const summary=[['Pelaporan atau setoran','Jumlah','Dalam batas','Lewat batas','Tanggal belum lengkap']];
  for(const [type,count] of [...counts].sort(([a],[b])=>compare(a,b))){
    const comparable=count.total>count.unknown;
    summary.push([type,count.total,comparable?count.onTime:null,comparable?count.late:null,count.unknown]);
  }
  if(!counts.size)summary.push(['SPT normal belum tercantum dalam paket',null,null,null,null]);
  for(const [type,total] of directoryGaps)summary.push(['Masa '+type+' tanpa SPT pada daftar lengkap',total,null,null,null]);
  function paymentSummary(label,payments){
    const count=payments.length,late=payments.filter(payment=>payment.days>0).length;
    return [label,count||null,count?count-late:null,count?late:null,null];
  }
  const installments=installmentPaymentChecks(pkg,year),payments=[...paymentChecks,...installments];
  summary.push(paymentSummary('Setoran kas yang dapat dipasangkan',paymentChecks));
  if(!paymentChecks.length)summary.push(['Cakupan setoran terkait SPT normal','Belum dapat dinilai',null,null,null]);
  if(installments.length)summary.push(paymentSummary('Setoran angsuran PPh Pasal 25 yang dapat dinilai',installments));
  const relieved=payments.filter(payment=>payment.relief).length;
  if(relieved)summary.push(['Setoran dalam rentang relaksasi',relieved,null,null,null]);
  const paymentDetails=[['Ketepatan setoran kas yang dapat diperiksa'],
    ['Jenis pajak','Masa','KAP','KJS','Referensi','Tanggal transaksi','Batas setelah penyesuaian','Hari setelah batas',
      'Jumlah yang dialokasikan (Rp)','Rujukan relaksasi','Bukti pembanding','Berkas sumber'],
    ...payments.map(r=>[r.kind,r.period,r.account,r.code,r.reference,r.date,r.due,r.days,r.applied,r.relief,r.proof||'Setoran dan kewajiban SPT normal',r.source])];
  if(payments.length)paymentDetails.push(['Dasar tanggal pembanding',directLaw.coretax],['Kalender 2025',directLaw.holidays2025],['Kalender 2026',directLaw.holidays2026]);
  else paymentDetails.push(['Setoran dan kewajiban belum dapat dipasangkan untuk menilai ketepatan.']);
  const notes=[
    ['Tahun pajak',String(year)],
    ['Batas lapor memakai tanggal yang tercantum pada sumber dan penyesuaian akhir pekan. Periksa hari libur dan relaksasi yang berlaku.'],
    ['Jumlah dan status mengikuti baris yang terbaca dalam paket. Masa yang belum tercantum perlu dicocokkan dengan daftar pelaporan.'],
    ['Ringkasan memisahkan setoran yang dipasangkan ke kewajiban SPT normal dan pembayaran angsuran PPh Pasal 25 yang dapat diperiksa.']
  ];
  return {title,rows:summary,workbook:{name:title,rows:[[title],...notes,[],...summary,[],...paymentDetails,[],...detail]}};
}
