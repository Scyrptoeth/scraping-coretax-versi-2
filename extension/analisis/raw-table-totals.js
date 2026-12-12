const area=/^luas (?:tanah|bangunan|objek(?: pajak)?)(?:\s*\((?:m2|m²|meter persegi)\))?$/;
const assetStock=new Set(['harga perolehan','nilai buku awal','nilai buku awal tahun']);
const taxAmounts=new Set([
  'dasar pengenaan pajak','dpp','dpp nilai lain','ppn','ppn nilai lain','ppnbm','pph','pph dipotong','pph dipungut',
  'pph dipotong/dipungut','pph yang dipotong/dipungut','pajak masukan','pajak keluaran','harga jual',
  'harga jual/penggantian','penghasilan bruto','penghasilan neto','nilai penyusutan fiskal tahun ini',
  'laba sebelum pajak','penghasilan neto fiskal setelah pajak','jumlah penghasilan yang dikenai pajak',
  'penghasilan kena pajak','pph terutang setahun','jumlah pph luar negeri','angsuran pph',
  'pph kurang/(lebih) bayar','pph yang harus dibayar',
  'pph 21 dipotong','pph 26 dipotong','pph 21 ditanggung pemerintah','jumlah dipotong atau dipungut',
  'jumlah pph disetor','pembayaran dengan sp2d','jumlah ditunda','jumlah dalam mata uang asal'
]);
const transactionAmounts=new Set(['jumlah','sisa jumlah','debit','kredit','nilai transaksi','jumlah transaksi','jumlah pada dasar kurs boi','sisa dalam mata uang asal']);
const transactionColumns=new Set(['nomor transaksi','id transaksi','tanggal transaksi','tanggal pembukuan','jenis pembukuan','jenis transaksi']);
const currencyColumns=new Set(['mata uang','mata uang asal','mata uang transaksi','kode mata uang']);
const currencyAliases={RP:'IDR',RUPIAH:'IDR','RUPIAH INDONESIA':'IDR','DOLAR AMERIKA SERIKAT':'USD'};
const knownCurrencies=new Set(Intl.supportedValuesOf('currency'));
const labelName=label=>label.toLocaleLowerCase('id').trim().replace(/\s*\((?:sumber|\d+)\)$/,'').split(' › ').at(-1).replace(/\s*\/\s*/g,'/');
const missing=value=>value===null||value===undefined||typeof value==='string'&&/^(?:\s|[–—-])*$/u.test(value);
const transactionId=row=>missing(row['ID rekaman'])?row['ID transaksi']:row['ID rekaman'];

function columnRule(label,transactions){
  const name=labelName(label);
  if(area.test(name))return {kind:'area'};
  if(transactions&&name==='jumlah rincian')return {kind:'count'};
  const [,base,unit]=/^(.*?)(?:\s*\((rp|rupiah|[a-z]{3})\))?$/.exec(name);
  const currency=currencyCode(unit);
  if(unit&&!currency)return null;
  if(assetStock.has(base))return {kind:'asset',currency};
  if(taxAmounts.has(base)||transactions&&transactionAmounts.has(base)){
    return {kind:base.endsWith('mata uang asal')?'original':'amount',currency};
  }
  return null;
}

// A single separator before three digits can represent a decimal or thousands.
function decimalText(value){
  if(typeof value==='number')return Number.isFinite(value)?String(value):null;
  if(typeof value!=='string')return null;
  const text=value.trim().replace(/^−/u,'-');
  if(/^[+-]?[1-9]\d{0,2}[.,]\d{3}$/.test(text))return null;
  if(/^[+-]?(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?$/.test(text))return text.replaceAll('.','').replace(',','.');
  if(/^[+-]?(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(text))return text.replaceAll(',','');
  return null;
}

function decimalParts(text){
  if(text===null||Math.abs(Number(text))>Number.MAX_SAFE_INTEGER)return null;
  const [,sign,whole,fraction='',exponent='0']=/^([+-]?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text);
  const coefficient=BigInt(sign+whole+fraction);
  return {coefficient,scale:fraction.length-Number(exponent)};
}

const align=(value,scale)=>value.coefficient*10n**BigInt(scale-value.scale);

function safeTotal(sum,scale){
  const value=Number(sum+'e'+(-scale));
  if(!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)return null;
  const roundTrip=decimalParts(String(value)),comparisonScale=Math.max(scale,roundTrip.scale);
  return align({coefficient:sum,scale},comparisonScale)===align(roundTrip,comparisonScale)?value:null;
}

function currencyCode(value){
  if(typeof value!=='string')return null;
  const key=value.trim().toUpperCase();
  return Object.hasOwn(currencyAliases,key)?currencyAliases[key]:(knownCurrencies.has(key)?key:null);
}

function hasRepeatedVersions(rows){
  const versions=new Map();
  for(const row of rows){
    if(missing(row.Masa)||missing(row.Pembetulan))continue;
    const key=JSON.stringify([row['Jenis SPT'],row.Masa]);
    const version=String(row.Pembetulan);
    if(versions.has(key)&&versions.get(key)!==version)return true;
    versions.set(key,version);
  }
  return false;
}

function hasUnidentifiedOverlap(rows,source){
  if(!source)return false;
  const annual=new Set(),monthly=new Set(),unidentified=new Set();
  for(const row of rows){
    const files=String(row[source]??'');
    for(const [,year,period] of files.matchAll(/(?:^|, )Buku besar · (\d{4})-(setahun|\d{2})(?=,|$)/g)){
      if(period==='setahun')annual.add(year);
      else monthly.add(year);
      if(missing(transactionId(row)))unidentified.add(year);
    }
  }
  return [...unidentified].some(year=>annual.has(year)&&monthly.has(year));
}

/** Subtotals of the full filtered result, keyed by the table's presented column names. */
export function rawTableTotals(rows){
  const values=new Map(),notes=new Set();
  const columns=new Set();
  for(const row of rows)for(const key of Object.keys(row))columns.add(key);
  const labels=[...columns].map(key=>[key,labelName(key)]);
  const currencies=labels.filter(([,label])=>currencyColumns.has(label)).map(([key])=>key);
  const transactions=labels.some(([,label])=>transactionColumns.has(label));
  const repeatedVersions=hasRepeatedVersions(rows);
  const periods=new Set(rows.map(row=>row.Masa).filter(value=>!missing(value)));
  const transactionIds=new Set();
  const repeatedTransactions=transactions&&rows.some(row=>{
    const id=transactionId(row);
    if(missing(id))return false;
    if(transactionIds.has(id))return true;
    transactionIds.add(id);
    return false;
  });
  const ledgerSource=[...columns].filter(key=>/^Berkas sumber(?: \(paket\))*$/.test(key)).sort((a,b)=>b.length-a.length)[0];
  const overlappingTransactions=transactions&&!repeatedTransactions&&hasUnidentifiedOverlap(rows,ledgerSource);
  let partial=false;
  for(const column of columns){
    const rule=columnRule(column,transactions);
    if(!rule)continue;
    let sum=0n,scale=0,count=0,unreadable=false;
    const units=new Set();
    for(const row of rows){
      const value=row[column];
      const number=decimalParts(decimalText(value));
      if(!number){
        if(!missing(value))unreadable=true;
        continue;
      }
      const commonScale=Math.max(scale,number.scale);
      sum=align({coefficient:sum,scale},commonScale)+align(number,commonScale);
      scale=commonScale;
      count++;
      if(rule.kind==='area'||rule.kind==='count')continue;
      if(rule.currency)units.add(rule.currency);
      else if(currencies.length){
        const rowUnits=currencies.map(key=>row[key]).filter(value=>!missing(value));
        if(rowUnits.length)for(const code of rowUnits)units.add(currencyCode(code));
        else units.add(null);
      }else if(rule.kind==='original')units.add(null);
    }
    if(!count){
      if(unreadable)notes.add('Sebagian isian memiliki format angka yang perlu diperiksa.');
      continue;
    }
    if(rule.kind!=='area'&&repeatedVersions){
      notes.add('Pilih satu versi SPT untuk setiap masa agar angka dari pembetulan yang berbeda tidak terhitung bersama.');
      continue;
    }
    if(rule.kind==='asset'&&periods.size>1){
      notes.add('Pilih satu tahun pajak untuk melihat subtotal harga perolehan dan nilai buku awal.');
      continue;
    }
    if(rule.kind!=='area'&&repeatedTransactions){
      notes.add('Sebagian transaksi tercantum lebih dari sekali. Angka transaksi perlu diperiksa sebelum dijumlahkan.');
      continue;
    }
    if(rule.kind!=='area'&&overlappingTransactions){
      notes.add('Sebagian transaksi pada buku besar tahunan dan bulanan belum bisa dibedakan. Jumlah gabungan belum dapat dipastikan.');
      continue;
    }
    if(units.size>1||units.has(null)){
      notes.add('Subtotal tersedia untuk kolom dengan satu mata uang yang bisa dipastikan.');
      continue;
    }
    const total=safeTotal(sum,scale);
    if(total===null){
      notes.add('Sebagian subtotal melebihi ketelitian angka yang dapat ditampilkan.');
      continue;
    }
    values.set(column,total);
    if(count<rows.length)partial=true;
  }
  if(partial)notes.add('Subtotal memakai angka yang tersedia dan dapat dibaca pada hasil saringan.');
  return {values,notes:[...notes]};
}
