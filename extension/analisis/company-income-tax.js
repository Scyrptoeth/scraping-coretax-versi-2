const facilityTurnoverLimit=50000000000n;
const facilityTurnoverShare=4800000000n;

export function supportsCompanyTaxYear(year){
  return /^\d{4}$/.test(String(year))&&Number(year)>=2022;
}

export function supportsFacilityTurnover(amount){
  return Number.isSafeInteger(amount)&&amount>0&&amount<=Number(facilityTurnoverLimit);
}

export function calculateCompanyIncomeTax(year,input){
  const {taxableIncome,grossTurnover,regime}=input??{};
  if(!supportsCompanyTaxYear(year))throw Error('Perhitungan ini berlaku mulai tahun pajak 2022.');
  if(!Number.isSafeInteger(taxableIncome)||taxableIncome<0)throw Error('Masukkan PKP hasil uji dalam rupiah utuh.');
  if(!['ordinary','facility'].includes(regime))throw Error('Tetapkan dasar tarif sesuai hasil uji.');
  const rounded=BigInt(taxableIncome)/1000n*1000n;
  let preferred=0n;
  if(regime==='facility'){
    if(!supportsFacilityTurnover(grossTurnover))
      throw Error('Masukkan peredaran bruto yang lebih dari nol sampai Rp50 miliar untuk menghitung fasilitas Pasal 31E.');
    const turnover=BigInt(grossTurnover);
    preferred=turnover<=facilityTurnoverShare?rounded:rounded*facilityTurnoverShare/turnover;
  }
  const regular=rounded-preferred;
  return {taxableIncome,regime,...(regime==='facility'?{grossTurnover}:{}),rounded:Number(rounded),
    preferred:Number(preferred),regular:Number(regular),tax:Number((preferred*11n+regular*22n)/100n)};
}

export function companyTaxDescription(result){
  const money=value=>'Rp'+value.toLocaleString('id-ID');
  const basis=result.regime==='facility'?'Pasal 31E. Peredaran bruto '+money(result.grossTurnover)+
    '. Bagian PKP bertarif 11% '+money(result.preferred)+' dan bagian bertarif 22% '+money(result.regular)+'.':'Pasal 17. Tarif umum 22%.';
  return 'PKP hasil uji '+money(result.taxableIncome)+' dibulatkan menjadi '+money(result.rounded)+'. '+basis+' PPh terutang '+money(result.tax)+'.';
}
