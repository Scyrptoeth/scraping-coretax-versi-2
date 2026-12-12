import {checkIdentity, filePage, normalizeId} from './app-data.js';
import {filteredSptSource} from './app-spt-snapshots.js';

// Native directory exports are independent of the renderer. Their metadata
// never grants the live-session provenance used when continuing a saved job.
export function submittedSourceFile(name, text, info) {
  const page = filePage(name, text);
  const records = page.Payload?.Data;
  const entry = /\.json$/i.test(name) && records?.length === 1 ? records[0] : null;
  if (!entry?.cap || !Array.isArray(entry.pages) || info.source !== 'sptdaftar' && entry.cap.sumber !== 'sptdaftar') return [{page}];
  const {cap, pages} = entry;
  const request = cap.payload;
  if (info.source !== 'sptdaftar' || cap.sumber !== 'sptdaftar') {
    throw Error('Pilih Daftar SPT dilaporkan untuk menambahkan berkas daftar ini.');
  }
  if (normalizeId(cap.konteks?.npwp) !== info.wp) {
    throw Error('NPWP pada berkas daftar SPT tidak cocok dengan penugasan.');
  }
  const taxpayer = request?.TaxpayerAggregateIdentifier;
  if (typeof taxpayer !== 'string' || !taxpayer.trim() || request.First !== 0 || request.isArchieved !== false ||
      filteredSptSource(request) || !Number.isSafeInteger(request.Rows) || request.Rows < 1) {
    throw Error('Berkas harus memuat Daftar SPT dilaporkan dari baris pertama tanpa filter tambahan.');
  }
  const total = cap.total;
  if (cap.lengkap !== true || !pages.length || cap.halaman !== pages.length || !Number.isSafeInteger(total) || total < 0 ||
      cap.baris !== total) throw Error('Jumlah halaman atau baris daftar SPT belum lengkap.');

  const seen = new Set();
  for (const item of pages) {
    const rows = item?.Payload?.Data;
    if (item?.IsSuccessful !== true || item.Errors?.length || !Array.isArray(rows) || item.Payload.TotalRecords !== total ||
        rows.length > request.Rows || (!rows.length && !(total === 0 && pages.length === 1))) {
      throw Error('Halaman daftar SPT gagal dibaca atau jumlah barisnya berbeda dari total sumber.');
    }
    checkIdentity(rows, info.wp);
    for (const row of rows) {
      if (row?.TaxpayerAggregateIdentifier != null && row.TaxpayerAggregateIdentifier !== taxpayer) {
        throw Error('Identitas WP pada salah satu baris daftar SPT berbeda.');
      }
      const record = typeof row?.RecordId === 'string' && row.RecordId.trim().toLowerCase();
      if (!record || seen.has(record)) throw Error('Daftar SPT memuat identitas rekaman kosong atau berulang.');
      seen.add(record);
    }
    if (seen.size > total) throw Error('Jumlah baris daftar SPT melebihi total sumber.');
  }
  if (seen.size !== total) throw Error('Ada baris daftar SPT yang belum tersedia di berkas.');
  const proof = total === 0 ? {nolPadaSumber: true, daftarEkspor: true} : undefined;
  return pages.map(page => ({page, proof}));
}
