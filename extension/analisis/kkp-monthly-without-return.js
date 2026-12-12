import {normalizeId} from '../app-data.js';
import {sptListContext} from '../app-spt-plan.js';
import {company,confirmedAbsentPeriods} from './indicative-source.js';
import {rowsOf} from './model.js';
import {profileDay} from './profile-overview.js';
import {listedReturns,usesOtherCurrency} from './return-source.js';
import {sourceAmount} from './withholding-forms.js';

// Studio opens N.3 above this annual sales amount. It is a workpaper trigger, not a PKP determination.
const studioSalesTrigger=4800000000;
const comparisons=[
  {type:'PPH2126',filing:'SPT Masa PPh 21/26',ref:'C.2.1',tax:'PPh Pasal 21',topic:'Biaya pegawai',accounts:['5311','5312'],
    note:'Periksa daftar gaji, komponen yang menjadi objek pajak, dan masa pembayaran.'},
  {type:'UNIFIKASI',filing:'SPT Masa PPh Unifikasi',ref:'G.2.1',tax:'PPh Pasal 23',topic:'Biaya bunga, jasa, dan royalti',accounts:['5316','5317','5319'],
    note:'Periksa kontrak dan penerima pembayaran untuk menetapkan objek dan masa pemotongan.'},
  {type:'UNIFIKASI',filing:'SPT Masa PPh Unifikasi',ref:'K.2.1',tax:'PPh Pasal 4 ayat (2)',topic:'Biaya sewa',accounts:['5315'],
    note:'Periksa jenis harta yang disewa, kontrak, dan masa pembayaran.'},
  {type:'PPN',filing:'SPT Masa PPN',ref:'N.3',tax:'PPN',topic:'Penjualan bersih untuk menguji DPP',accounts:['4020'],
    note:'Pemicu pembanding Studio adalah penjualan bersih di atas Rp4,8 miliar. Uji status PKP, jenis penyerahan, dan dasar pengenaan pajak per masa berdasarkan dokumen transaksi.'}
];

function registeredRent(pkg,year,owner){
  const entries=pkg.entries.filter(e=>e.path==='profil/alamat.json'||e.cap?.sumber==='alamat');
  if(entries.length!==1)return [];
  const [entry]=entries,{cap,pages}=entry;
  const references=[entry.path,'data/'+entry.path,'alamat'];
  if(cap?.lengkap!==true||normalizeId(cap.konteks?.npwp)!==owner||!pages?.length||
     pages.some(p=>!p||p.IsSuccessful===false||p.Errors?.length)||Number(cap.payload?.First)>0||cap.payload?.Filters?.length||
     cap.halamanSumber?.some(h=>h?.pencocokan?.morePagesAvailable)||
     pkg.manifest.gagal?.some(f=>references.some(k=>typeof f==='string'?f===k:f?.path===k||f?.sumber===k)))return [];
  const rows=rowsOf(entry);
  if([cap.baris,cap.total,...pages.map(p=>p.Payload?.TotalRecords)].some(count=>count!=null&&count!==rows.length))return [];
  return rows.flatMap((row,i)=>{
    if(![true,'true'].includes(row.LocationIsRented)||[row.TaxpayerTIN,row.TaxpayerTin,row.NPWP].filter(Boolean)
      .some(id=>normalizeId(id)!==owner))return [];
    const start=profileDay(row.RentStartDate),end=profileDay(row.RentEndDate);
    if(start&&start>year+'-12-31'||end&&end<year+'-01-01'||start&&end&&start>end)return [];
    return [{Uraian:'Lokasi tercatat disewa','Mulai sewa':start||null,'Akhir sewa':end||null,
      Keterangan:start&&end?'Tanggal sewa mencakup sebagian atau seluruh tahun pajak.':'Masa sewa belum terkonfirmasi.',
      Sumber:entry.path+' · baris '+(i+1)+' · LocationIsRented, RentStartDate, RentEndDate'}];
  });
}

export function monthlyWithoutReturnGroups(pkg,year){
  year=String(year);
  if(pkg.report?.valid!==true||pkg.forms.some(f=>f.type==='OP'&&f.year===year))return [];
  const annual=company(pkg,year),parent=annual?.form.parts.get('induk'),owner=normalizeId(pkg.manifest.wp?.npwp);
  if(!annual?.calendarYear||normalizeId(parent.cap.konteks?.npwp)!==owner||usesOtherCurrency(parent.cap,parent.cap.konteks,annual.body[annual.l1Key]))return [];
  const matched=sptListContext(annual.form.listedRow);
  const receiptMatch=!matched.typeConflict&&matched.type==='ICT_RCITR'&&matched.period?.label===year&&matched.revision===annual.form.version;
  if(!receiptMatch&&!listedReturns(pkg,year,'ICT_RCITR').get(year)?.some(row=>row.id===annual.form.id&&row.version===annual.form.version))return [];
  const absent=new Set(['PPH2126','UNIFIKASI','PPN'].filter(type=>confirmedAbsentPeriods(pkg,year,type).size===12));
  const groups=[];
  for(const {type,filing,ref,tax,topic,accounts,note} of comparisons){
    if(!absent.has(type))continue;
    const vat=type==='PPN',valueLabel=vat?'Penjualan bersih (Rp)':'Biaya (Rp)';
    const details=accounts.filter(code=>annual.accounts.has(code)).map(code=>{
      const account=annual.accounts.get(code);
      return {Akun:code,Uraian:account.Description||'', [valueLabel]:usesOtherCurrency(account)?null:sourceAmount(account.Amount),
        Sumber:annual.path+' · '+annual.l1Key+' · akun '+code+' · Amount'};
    });
    const amounts=details.map(row=>row[valueLabel]);
    const total=amounts.includes(null)?null:sourceAmount(amounts.reduce((sum,n)=>sum+n,0));
    const hasInitial=total!==null&&total>(vat?studioSalesTrigger:0);
    const rent=ref==='K.2.1'?registeredRent(pkg,year,owner):[];
    const partialCosts=!vat&&total===null&&amounts.some(n=>n>0);
    if(!hasInitial&&!rent.length&&!partialCosts)continue;
    const groupKey=type+'/'+ref,observed=vat?'Penjualan bersih':'Biaya';
    const explanation='Daftar SPT dilaporkan dalam paket tidak memuat '+filing+' untuk Januari–Desember '+year+'. Nol dipakai sebagai pembanding KKP. '+
      (hasInitial?observed+' L1 adalah nilai awal setahun. ':'')+note;
    const coverage=partialCosts?['Sebagian nilai akun L1 belum terbaca dalam rupiah.']:[];
    if(!hasInitial&&rent.length)coverage.push('Registrasi menunjukkan lokasi disewa. Nominal untuk pengujian perlu dikonfirmasi dari kontrak atau bukti pembayaran.');
    const sourceTitle=rent.length?'Sumber daftar, L1 dan registrasi':'Sumber daftar dan '+observed.toLowerCase()+' L1';
    const line={id:(vat?'tanpa-spt-ppn/':'tanpa-spt-potput/')+owner+'/'+year+'/'+ref,groupKey,ref,tax,period:year,version:null,topic,
      amount:0,prefill:hasInitial?Math.round(total):null,partial:!hasInitial,
      source:['spt/daftar.json',...details.map(row=>row.Sumber),...rent.map(row=>row.Sumber)].join('\n'),
      prefillLabel:'Nilai awal dari '+observed.toLowerCase()+' L1',sourceTitle,detailTitle:'Rincian akun L1',
      withoutReturn:true,explanation,coverage,details};
    groups.push({key:groupKey,ref,title:topic+' (tanpa SPT dalam paket)',tax,lines:[line],support:rent});
  }
  return groups;
}
