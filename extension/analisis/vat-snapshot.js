import {normalizeId} from '../app-data.js';

const sales=/^harga jual(?:\s*\/\s*penggantian\s*\/\s*nilai ekspor)?(?:\s*\((?:rp\.?|rupiah)\))?$/i;
const tax=/^(?:ppn|pajak pertambahan nilai)(?:\s*\((?:rp\.?|rupiah)\))?$/i;
const dpp=/^(?:dpp|dasar pengenaan pajak)(?:\s*\((?:rp\.?|rupiah)\))?$/i;
const deliveries=/^jumlah seluruh penyerahan(?: barang dan jasa)?\s*\(i\.a\s*\+\s*i\.b\)$/i;
const fields=[
  ['TotalDeliveryOfGoodsAndServices.SellingPrice','Harga jual seluruh penyerahan',deliveries,sales],
  ['I.C.DPP','DPP jumlah seluruh penyerahan',deliveries,dpp],
  ['OutputTaxMustBeSelfCollected.VAT','Pajak keluaran dipungut sendiri',/^pajak keluaran yang harus dipungut sendiri(?:\s*\(i\.a\.2\s*\+\s*i\.a\.3\s*\+\s*i\.a\.4\s*\+\s*i\.a\.5\))?$/i,tax],
  ['InputTaxCanBeCalculated.VAT','Pajak masukan dapat diperhitungkan',/^pajak masukan yang dapat diperhitungkan\s*\(ii\.g\)$/i,tax],
  ['VATUnderOrOverPaid.VAT','PPN kurang atau lebih bayar',/^ppn kurang atau \(lebih\) bayar(?:\s*\(iii\.a\s*-\s*iii\.b\s*-\s*iii\.c\s*-\s*iii\.d\))?$/i,tax]
];

function amount(value){
  if(typeof value==='number')return Number.isFinite(value)?value:null;
  const text=String(value??'').trim().replace(/^−/,'-');
  if(!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(text))return null;
  const number=Number(text.replaceAll('.','').replace(',','.'));
  return Number.isFinite(number)?number:null;
}

export function readVatSnapshotValues(rows){
  if(!Array.isArray(rows))return [];
  const labels=rows.filter(row=>row?.Tabel==='Isian berlabel'&&Number.isSafeInteger(row.Baris)&&row.Baris>0&&typeof row.Kolom==='string');
  return fields.flatMap(([key,label,caption,measure])=>{
    const matching=labels.filter(row=>{
      const parts=row.Kolom.split(' · ');
      return parts.filter(value=>caption.test(value)).length===1&&parts.filter(value=>measure.test(value)).length===1&&
        parts.filter(value=>[sales,tax,dpp].some(unit=>unit.test(value))).length===1;
    });
    if(matching.length!==1)return [];
    const [row]=matching,value=amount(row['Isian pada formulir']);
    return value===null?[]:[{key,label,value,source:'Isian berlabel, baris '+row.Baris+' · '+row.Kolom}];
  });
}

export function hasVatSummaryValues(rows){
  return readVatSnapshotValues(rows).length===fields.length;
}

export function vatSnapshot(form,wp){
  const entry=form.parts.get('induk'),context=entry?.cap?.konteks,spt=context?.spt;
  const owner=normalizeId(wp?.npwp),[year,month]=String(form.period).split('-');
  if(form.type!=='PPN'||context?.cuplikanTampilan!==true||context.bagian!=='induk'||spt?.jenis!=='VAT_VATR'||
    !owner||/^0+$/.test(owner)||normalizeId(context.npwp)!==owner||(spt.npwp&&normalizeId(spt.npwp)!==owner)||
    !/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(form.period)||![form.period,month+month+year].includes(spt.masa)||String(spt.tahun??year)!==year||
    spt.pemb==null||Number(spt.pemb)!==form.version||entry.path!==form.key+'/induk.json'||
    (spt.recordId?spt.recordId!==form.id:!/^cuplikan-[a-f0-9]{64}$/i.test(form.id)||!/[^\s–—-]/.test(spt.nomor??'')))return [];
  const [page]=entry.pages;
  if(entry.pages.length!==1||!page||page.IsSuccessful===false||page.Errors?.length)return [];
  return readVatSnapshotValues(page.Payload?.Data).map(value=>({...value,path:entry.path}));
}
