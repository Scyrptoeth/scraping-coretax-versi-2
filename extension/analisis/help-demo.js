import {createPackage} from '../archive/package.js';
import {returnCodes} from './model.js';

export const helpExamples=[
  {key:'badan',title:'Badan',description:'Bandingkan dua versi SPT PPN, periksa lampiran faktur, lalu lihat Daftar SPT pada Data mentah.'},
  {key:'badan-migrasi',title:'Badan dengan data migrasi',description:'Bandingkan tahun yang memiliki isi SPT dengan tahun yang hanya memiliki daftar pelaporan. Periksa Rincian mutu data.'},
  {key:'op-pegawai',title:'Orang pribadi · pegawai',description:'Buka SPT Tahunan OP serta data bukti potong. Telusuri penghasilan kerja dan kredit yang tersedia.'},
  {key:'op-usaha',title:'Orang pribadi · pekerjaan bebas',description:'Baca profil usaha dan bukti potong di Dasbor. SPT Tahunan tidak disertakan dalam contoh ini.'}
];

function entry(path,sumber,rows,label){
  return {path,cap:{sumber,label,lengkap:true,baris:rows.length,total:rows.length},pages:[{Payload:{Data:rows}}]};
}
function incomeReturn(type,year,fields,reportDate){
  return {type,period:String(year),version:0,fields,reportDate};
}
function vatReturn(version,dpp){
  const vat=dpp*0.11;
  return {type:'PPN',period:'2025-01',version,reportDate:version?'2025-03-10':'2025-02-20',
    fields:{TotalDeliveryOfGoodsAndServices:{SellingPrice:dpp,VAT:vat},OutputTaxMustBeSelfCollected:{VAT:vat}},
    invoices:[{DocumentNumber:'FAKTUR-LATIHAN-1',DocumentDate:'2025-01-15',Name:'Pelanggan Fiktif',TaxBase:dpp,VAT:vat,STLG:0}]};
}
const badans={MainFormData:{TaxYear:2024,NetIncomeBeforeTax:90_000_000,TaxableIncome:82_000_000,IncomeTaxInAYear:18_040_000}};
const salary={AnnualNetIncome:95_000_000,TaxableIncome:41_000_000,IncomeTaxPayable:2_050_000,
  NetIncomeFromEmployment:95_000_000,TaxExemptionAmountValue:54_000_000,IncomeTaxWhitheldOtherParty:2_050_000,AssetEndTaxYear:120_000_000};

export async function buildHelpExample(key){
  const index=helpExamples.findIndex(example=>example.key===key);
  if(index<0)throw Error('Paket latihan belum dikenali.');
  const [example,individual,migrated]=[helpExamples[index],index>=2,index===1];
  const wp={npwp:String(41+index).padStart(16,'0'),nama:'Contoh Fiktif · '+example.title};
  const entries=[entry('profil/informasi-umum.json','info',[{GeneralInformation:{Name:wp.nama,UniqueIdentificationNumber:wp.npwp,
    TaxpayerType:individual?'TA001':'TA002',TaxpayerStatus:'ACTIVE',IsMigrated:migrated}}],'Informasi umum WP')];
  const economic=individual?['69201','Aktivitas akuntansi']:['47112','Perdagangan eceran'];
  entries.push(entry('profil/klu.json','klu',[{ActivityCode:economic[0],ActivityDescription:economic[1],IsMainEconomicCode:true}],'Klasifikasi lapangan usaha'));
  const returns=[
    [incomeReturn('BADAN',2024,badans,'2025-03-25'),vatReturn(0,20_000_000),vatReturn(1,23_000_000)],
    [incomeReturn('BADAN',2024,badans,'2025-03-25'),incomeReturn('BADAN',2025,null,'2026-03-25')],
    [incomeReturn('OP',2025,salary,'2026-03-05')],[]
  ][index];
  const submitted=[];
  for(const info of returns){
    const {period,type,version,fields,invoices,reportDate}=info;
    const identifier='latihan-'+type.toLowerCase()+'-'+period+'-'+version;
    const base='spt/'+type+'/'+period+'/p'+String(version).padStart(2,'0')+'_'+identifier;
    const [year,month]=period.split('-');
    const time=(month?month+month:'0112')+year;
    submitted.push({RecordId:identifier,TaxpayerTIN:wp.npwp,TaxPeriodCode:time,ReturnSheetTypeCode:returnCodes[type],
      ReturnSheetModel:version?'Amendment '+version:'Normal',ReturnSheetStatusCode:'SUBMITTED',ReturnDate:reportDate});
    if(fields)entries.push(entry(base+'/induk.json','sptisi',[fields],'Induk SPT'));
    if(invoices)entries.push(entry(base+'/a2.json','sptisi',invoices,'Lampiran A2 · Pajak keluaran'));
  }
  if(submitted.length)entries.push(entry('spt/daftar.json','sptdaftar',submitted,'Daftar SPT dilaporkan'));
  if(individual){
    const taxBase=index===2?95_000_000:60_000_000;
    entries.push(entry('bukti-potong-lawan/2025/bpu.json','bplawan',[{
      WithholdingSlipsNumber:'BUKTI-LATIHAN-1',WithholdingSlipsDate:'2025-12-18',WitholderName:'Pemotong Fiktif',TaxpayerTIN:wp.npwp,
      TaxBase:taxBase,IncomeTax:index===2?2_050_000:1_200_000,TaxArticle:index===2?'Article 21':'Article 23'
    }],'Bukti potong dari lawan transaksi'));
  }
  const from=2024+(individual?1:0);
  const sources=[...new Set(entries.map(item=>item.cap.sumber))];
  const blob=await createPackage({meta:{wp,dibuat:'2026-04-10T00:00:00.000Z',periode:from+'-01 s.d. 2025-12',
    penugasan:{jenis:'Latihan memakai data fiktif'},opsi:{sumber:sources,periode:{from:{y:from,m:1},to:{y:2025,m:12}}}},entries});
  return new File([blob],'Contoh-fiktif-'+key+'.zip',{type:'application/zip'});
}
