import test from 'node:test';
import assert from 'node:assert/strict';
import {regulationCatalog} from '../extension/regulation-corpus.js';
import {filterRegulations,regulationKey} from '../extension/regulation-filters.js';
import {
  readRegulationCatalogUpdate,regulationsWithCatalogUpdate,saveRegulationCatalogUpdate,
  savedRegulationCatalogUpdate,clearRegulationCatalogUpdate
} from '../extension/analisis/help-regulation-update.js';

const fixtureEntry={jenis:'PMK',nomor:'999 TAHUN 2025',judul:'Rujukan fiktif untuk uji katalog',
  ditetapkan:'2025-01-14',berlakuMulai:'2025-01-20',berlakuSampai:'2025-12-31',status:'Aktif',
  topik:['Topik uji'],naskah:'https://jdih.kemenkeu.go.id/dok/contoh-fiktif'};
const fixture=(...peraturan)=>({format:'CORETAX-KATALOG-PERATURAN',versi:1,tanggal:'2026-11-21',sumber:'Data uji',peraturan});

test('Help catalog updates preserve bundled records and identify locally imported references',()=>{
  const base=regulationCatalog.find(record=>record.key===regulationKey('PMK','15/2025'));
  assert.ok(base?.url);
  const replacement={...fixtureEntry,nomor:'PMK 15/2025',judul:'Judul lokal untuk uji perubahan',ditetapkan:'',
    status:'Dicabut',naskah:'https://jdih.kemenkeu.go.id/dok/contoh-pengganti'};
  const update=readRegulationCatalogUpdate(fixture(fixtureEntry,replacement));
  const rows=regulationsWithCatalogUpdate(update);
  const updated=rows.find(record=>record.key===base.key);
  assert.equal(rows.length,regulationCatalog.length+1);
  assert.equal(updated.date,base.date);
  assert.equal(updated.base,base);
  assert.equal(updated.status,'Dicabut');
  assert.ok(updated.sourceUrls.includes(base.url));
  assert.equal(updated.url,replacement.naskah);
  assert.equal(updated.localUpdate.start,fixtureEntry.berlakuMulai);
  assert.equal(updated.localUpdate.source,'Data uji');
  assert.deepEqual(filterRegulations(rows,{keyword:'rujukan fiktif',start:'2025-01-01',type:'PMK'}).map(record=>record.number),['999 TAHUN 2025']);
  assert.equal(filterRegulations(rows,{keyword:'pemeriksaan'}).length>0,true);
  assert.equal(regulationsWithCatalogUpdate(null),regulationCatalog);
});

test('catalog update rejects ambiguous identities, unverified link forms, and invalid source dates',()=>{
  assert.throws(()=>readRegulationCatalogUpdate(fixture(fixtureEntry,{...fixtureEntry,nomor:'PMK 999/2025'})),/lebih dari sekali/);
  for(const naskah of ['http://jdih.kemenkeu.go.id/dok/uji','https://jdih.kemenkeu.go.id.example.org/dok/uji',
    'https://nama@jdih.kemenkeu.go.id/dok/uji','javascript:alert(1)']){
    assert.throws(()=>readRegulationCatalogUpdate(fixture({...fixtureEntry,naskah})),/situs pemerintah/);
  }
  assert.throws(()=>readRegulationCatalogUpdate(fixture({...fixtureEntry,ditetapkan:'2025-02-29'})),/tanggal penetapan/);
  assert.throws(()=>readRegulationCatalogUpdate(fixture({...fixtureEntry,berlakuSampai:'2025-01-19'})),/mendahului/);
  assert.throws(()=>readRegulationCatalogUpdate(fixture({...fixtureEntry,jenis:'jenis lain'})),/jenis dan nomor/);
});

test('saved catalog update is independent of regulation presets and rates and can be removed',()=>{
  const values=new Map([['scv2-regulation-presets','{}'],['scv2-rate-update-v1','{}']]);
  const storage={setItem:(key,value)=>values.set(key,value),getItem:key=>values.get(key),removeItem:key=>values.delete(key)};
  assert.equal(savedRegulationCatalogUpdate(storage),null);
  const raw=fixture(fixtureEntry);
  saveRegulationCatalogUpdate(raw,storage);
  assert.deepEqual(savedRegulationCatalogUpdate(storage),readRegulationCatalogUpdate(raw));
  clearRegulationCatalogUpdate(storage);
  assert.equal(savedRegulationCatalogUpdate(storage),null);
  assert.deepEqual([...values.keys()],['scv2-regulation-presets','scv2-rate-update-v1']);
});
