import assert from 'node:assert/strict';
import {test} from 'node:test';
import {submittedSourceFile} from '../extension/app-spt-data-file.js';
import {selectSptListRows} from '../extension/app-package-entries.js';

const wp = '0000000000000051';
const taxpayer = '00000000-0000-4000-8000-000000000051';
const info = {wp, source: 'sptdaftar'};
const row = id => ({RecordId: id, TaxpayerAggregateIdentifier: taxpayer, TaxpayerIdentificationNumber: wp,
  ReturnSheetTypeCode: 'VAT_VATR', TaxPeriodCode: '01012025', ReturnSheetModel: 'Normal'});
const result = (data, total) => ({IsSuccessful: true, Errors: null, Payload: {Data: data, TotalRecords: total}});

function example() {
  return {cap: {sumber: 'sptdaftar', konteks: {npwp: wp}, payload: {First: 0, Rows: 2,
    TaxpayerAggregateIdentifier: taxpayer, isArchieved: false, Filters: {}}, lengkap: true, total: 3, baris: 3, halaman: 2},
  pages: [result([row('1'), row('2')], 3), result([row('3')], 3)]};
}
const open = (data, scope = info) => submittedSourceFile('daftar-spt.json', JSON.stringify(data), scope);

test('preserves structured response pages and leaves earlier file inputs available', () => {
  const source = example();
  assert.deepEqual(open(source).map(item => item.page), source.pages);
  assert.deepEqual(open(source.pages[0]), [{page: source.pages[0]}]);
  assert.deepEqual(submittedSourceFile('daftar-spt.csv', 'RecordId,TaxPeriodCode\n1,01012025', info),
    [{page: {Payload: {Data: [{RecordId: '1', TaxPeriodCode: '01012025'}]}}}]);
});

test('rejects a different owner, source or archive flag before accepting native pages', () => {
  assert.throws(() => open(example(), {...info, wp: '0000000000000099'}), /NPWP/);
  assert.throws(() => open(example(), {...info, source: 'sptarsip'}), /Daftar SPT dilaporkan/);
  const source = example();
  source.pages[1].Payload.Data[0].TaxpayerAggregateIdentifier = 'other';
  assert.throws(() => open(source), /Identitas WP/);
  source.cap.payload.isArchieved = true;
  assert.throws(() => open(source), /tanpa filter/);
});

test('rejects gaps, repeated records, and unsuccessful or filtered responses', () => {
  const duplicate = example();
  duplicate.pages[1] = result([row('1')], 3);
  assert.throws(() => open(duplicate), /berulang/);
  const partial = example();
  partial.pages = [partial.pages[0]];
  partial.cap.halaman = 1;
  assert.throws(() => open(partial), /belum tersedia/);
  const failed = example();
  failed.pages[1].IsSuccessful = false;
  assert.throws(() => open(failed), /gagal dibaca/);
  const filtered = example();
  filtered.cap.payload.Filters = {type: 'VAT_VATR'};
  assert.throws(() => open(filtered), /tanpa filter/);
});

test('an explicit empty export can be packaged without verifier claims from a browser', () => {
  const source = example();
  Object.assign(source.cap, {total: 0, baris: 0, halaman: 1});
  source.pages = [result([], 0)];
  const [item] = open(source);
  assert.deepEqual(item.proof, {nolPadaSumber: true, daftarEkspor: true});
  assert.ok(selectSptListRows({...info, ...item}, ['VAT_VATR']));
});
