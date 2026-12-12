import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPackage} from '../extension/archive/package.js';
import {submittedDirectoryProof} from '../extension/archive/submitted-directory.js';
import {home, launchHomeFixture, wp} from './scraper-home-fixture.mjs';

const {ctx, routes, visited, blocked, close} = await launchHomeFixture();
try {
  routes.set(home, '<title>Beranda Coretax fiktif</title><h1>Beranda Coretax fiktif</h1>');
  const homeTab = ctx.pages()[0];
  await homeTab.goto(home);
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const capture = await ctx.newPage();
  await capture.goto(new URL('app.html', worker.url()).href);
  await capture.locator('#ids').fill(wp);
  await capture.locator('#officer').fill('Penguji fiktif');
  for (const id of ['year-start', 'year-end']) await capture.locator('#' + id).selectOption('2025');
  for (const [id, value] of [['month-start', '01'], ['month-end', '12']]) {
    await capture.locator('#' + id).selectOption(value);
  }
  for (const option of await capture.locator('#sources input').all()) {
    await option.setChecked(await option.inputValue() === 'sptdaftar');
  }
  for (const form of await capture.locator('#forms input').all()) await form.check();
  const imports = capture.locator('#manual-sources');
  if (await imports.getAttribute('open') === null) await imports.locator(':scope > summary').click();
  await capture.locator('#source').selectOption('sptdaftar');
  await capture.locator('#consent').check();

  const taxpayer = '00000000-0000-4000-8000-000000000017';
  const row = n => ({RecordId: String(n), TaxpayerAggregateIdentifier: taxpayer, TaxpayerIdentificationNumber: wp,
    ReturnSheetTypeCode: 'VAT_VATR', TaxPeriodCode: '01012025', ReturnSheetModel: n ? 'Amendment ' + n : 'Normal'});
  const response = data => ({IsSuccessful: true, Payload: {Data: data, TotalRecords: 3}});
  const native = {cap: {sumber: 'sptdaftar', konteks: {npwp: wp}, payload: {First: 0, Rows: 2, Filters: {},
    TaxpayerAggregateIdentifier: taxpayer, isArchieved: false}, lengkap: true, total: 3, baris: 3, halaman: 2},
  pages: [response([row(0), row(1)]), response([row(2)])]};
  const upload = async data => {
    await capture.locator('#scope-ok').check();
    await capture.locator('#source-files').setInputFiles({name: 'Daftar-SPT-fiktif.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data))});
  };
  const bad = structuredClone(native);
  bad.pages[1].Payload.Data[0].TaxpayerAggregateIdentifier = 'wrong';
  const startUrls = visited.filter(url => !url.endsWith('/favicon.ico'));
  let tabs = 0;
  ctx.on('page', () => tabs++);
  await upload(bad);
  await capture.locator('#notice').getByText(/Identitas WP pada salah satu baris daftar SPT berbeda/).waitFor();
  await capture.locator('#scope-ok:not(:checked)').waitFor({state: 'attached'});
  assert.equal(await capture.locator('#queue .item').count(), 0);
  await upload(native);
  await capture.locator('#queue .item').nth(1).waitFor();
  assert.equal(await capture.locator('#queue .item').count(), 2);
  await capture.getByRole('button', {name: 'Kemas isi antrean', exact: true}).click();
  await capture.getByRole('button', {name: 'Unduh paket', exact: true}).click();
  const [file] = await Promise.all([capture.waitForEvent('download'), capture.locator('#package-dialog button[value=ok]').click()]);
  const pkg = await readPackage(await readFile(await file.path()));
  const entry = pkg.entries.find(entry => entry.path === 'spt/daftar.json');
  assert.equal(pkg.report.valid, true);
  assert.deepEqual(entry.pages, native.pages);
  assert.ok(entry.cap.halamanSumber.every(page => page.metode === 'Ekspor lokal'));
  assert.equal(submittedDirectoryProof(entry, wp), null);
  assert.equal(homeTab.url(), home);
  assert.equal(tabs, 0);
  assert.deepEqual(visited.filter(url => !url.endsWith('/favicon.ico')), startUrls);
  assert.deepEqual(blocked, []);
  console.log('Data SPT berhalaman menjadi ZIP tanpa membuka atau berpindah halaman Coretax. Identitas berbeda ditolak sebelum antrean berubah.');
} finally {
  await close();
}
