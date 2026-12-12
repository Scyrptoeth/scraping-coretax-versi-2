import {normalizeId} from '../app-data.js';

export const vatInvoiceParts = new Set(['a2','b2','b3']);
export const vatCustomsParts = new Set(['a1','b1']);
const headerKey = name => name.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
const numberColumn = /^(?:documentnumber|taxinvoicenumber|invoicenumber|nomorfaktur(?:pajak)?|nomordokumen|taxinvoicespecialdocumentsreturnnotecancellationnotenumber)$/;
const customsNumberColumns = {
  a1:/^(?:documentnumber|nomordokumen|nomordokumentertentu|specialdocuments?number|nomorpeb|nopeb)$/,
  b1:/^(?:documentnumber|nomordokumen|nomordokumentertentu|specialdocuments?number|nomorpib|nopib)$/
};
const baseColumn = /^(?:taxbase|sellingpricetaxbase|dpp|dasarpengenaanpajak|hargajualdpp)(?:rp|rupiah)?$/;
const otherBaseColumn = /^(?:othertaxbase(?:taxbase)?|dppnilailain|dasarpengenaanpajaknilailain)(?:rp|rupiah)?$/;
const vatColumn = /^(?:vat|ppn|pajakpertambahannilai)(?:rp|rupiah)?$/;
const luxuryColumn = /^(?:stlg|ppnbm|pajakpenjualanatasbarangmewah)(?:rp|rupiah)?$/;
const partyColumns = {
  a2:{id:/^(?:tin|taxidentificationnumber|npwp|buyertin|npwppembeli)$/,
    name:/^(?:name|nama|buyername|namapembeli|nameoftaxablegoodsbuyerintangibletaxablegoodsrecipienttaxableservicesrecipient)$/},
  b2:{id:/^(?:tin|taxidentificationnumber|npwp|sellertin|npwppenjual|npwppemasok)$/,
    name:/^(?:name|nama|sellername|namapenjual|namapemasok|nameofsellerofgoodsintangibletaxablegoodsrecipienttaxableservicesrecipient)$/}
};
const statusColumn=/^(?:status|invoicestatus|documentstatus|statusfaktur(?:pajak)?|statusdokumen)$/;

function rupiah(value) {
  if(typeof value==='number')return Number.isFinite(value)?value:null;
  const text=String(value??'').trim().replace(/^−/,'-');
  let normalized;
  if(/^[+-]?\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(text))normalized=text.replaceAll('.','').replace(',','.');
  else if(/^[+-]?\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(text))normalized=text.replaceAll(',','');
  else if(/^[+-]?\d+(?:[.,]\d{1,2})?$/.test(text))normalized=text.replace(',','.');
  else return null;
  const amount=Number(normalized);
  return Number.isFinite(amount)?amount:null;
}

function invoiceNumber(value) {
  const text=typeof value==='string'?value.trim():'';
  return text && !/^(?:[-–—]+|0+|n\/?a|null|undefined)$/i.test(text)?text:null;
}

function field(row,pattern,read) {
  const matching=Object.keys(row).filter(name=>pattern.test(headerKey(name)));
  if(matching.length!==1)return null;
  const [column]=matching,value=read(row[column]);
  return value===null?null:{column,value};
}

export function isDisplayedVatInvoice(entry) {
  const context=entry?.cap?.konteks,owner=normalizeId(context?.npwp||context?.spt?.npwp);
  return Boolean(owner&&!/^0+$/.test(owner)&&context?.cuplikanTampilan===true&&context.spt?.jenis==='VAT_VATR'&&
    (vatInvoiceParts.has(context.bagian)||vatCustomsParts.has(context.bagian)));
}

export function displayedVatInvoice(entry,row) {
  if(!row||typeof row!=='object'||Array.isArray(row)||!isDisplayedVatInvoice(entry))return null;
  const number=customsNumberColumns[entry.cap.konteks.bagian]||numberColumn;
  return {number:field(row,number,invoiceNumber),base:field(row,baseColumn,rupiah),vat:field(row,vatColumn,rupiah),
    otherBase:field(row,otherBaseColumn,rupiah),luxury:field(row,luxuryColumn,rupiah)};
}

export function displayedVatPartner(entry,row) {
  const invoice=displayedVatInvoice(entry,row),party=partyColumns[entry?.cap?.konteks?.bagian];
  if(!party||!invoice)return null;
  const id=field(row,party.id,value=>typeof value==='string'?normalizeId(value):null);
  const name=field(row,party.name,value=>typeof value==='string'&&value.trim()?value.trim():null);
  const statuses=[...new Set(Object.entries(row).filter(([column])=>statusColumn.test(headerKey(column)))
    .map(([,value])=>String(value??'').trim().toUpperCase()).filter(Boolean)
    .map(value=>value==='AKTIF'?'ACTIVE':value))];
  return {...invoice,id:id&&!/^0+$/.test(id.value)?id:null,name,status:statuses.length>1?'UNKNOWN':statuses[0]||''};
}
