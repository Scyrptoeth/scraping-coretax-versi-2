import assert from 'node:assert/strict';
import test from 'node:test';
import {kbli} from '../extension/catalog-data.js';
import {regulations} from '../extension/regulation-data.js';
import {regulationDetails} from '../extension/regulation-details.js';
import {regulationJdih} from '../extension/regulation-jdih.js';
import {regulationSupplement} from '../extension/regulation-supplement.js';
import {regulationCatalog} from '../extension/regulation-corpus.js';
import {filterRegulations,prepareRegulations,regulationCells,regulationKey,regulationUrl} from '../extension/regulation-filters.js';
import {activityResult} from '../extension/catalog.js';
import {defaultProbisProfile,probisProfileGroups,profileForCode} from '../extension/analisis/probis-profiles.js';

test('BPS editions retain their published hierarchy, leading zeroes and complete multiline names',()=>{
  for(const [year,expected] of [['2020',[21,88,245,567,1789]],['2025',[22,87,257,519,1559]]]){
    const keys=Object.keys(kbli[year]);
    assert.deepEqual([1,2,3,4,5].map(n=>keys.filter(k=>k.length===n).length),expected);
    for(const key of keys.filter(k=>k.length>2)) assert.ok(kbli[year][key.slice(0,-1)],key);
  }
  assert.equal(kbli['2025']['01111'],'PERTANIAN JAGUNG');
  assert.match(kbli['2025']['10295'],/DENGAN FERMENTASI$/);
  assert.match(kbli['2020']['99000'],/INTERNASIONAL LAINNYA$/);
});

test('Probis groups the shared KBLI catalogue and leaves ambiguous Coretax codes without an inferred edition',()=>{
  const groups=Object.fromEntries(probisProfileGroups({edition:'2025',query:'',selected:defaultProbisProfile}));
  assert.equal(groups['Golongan pokok KBLI 2025'].length,87);
  assert.equal(groups['Rincian KBLI 2025'].length,257);
  assert.equal(groups['Profil khusus kegiatan usaha'].length,147);
  assert.equal(groups['Profil tematik orang pribadi'].length,20);
  assert.equal(groups['KLU khusus orang pribadi'].length,18);
  for(const [edition,code] of [['2025','01262'],['2020','45401']]){
    const found=probisProfileGroups({edition,query:code}).flatMap(([,profiles])=>profiles).filter(p=>p.edition);
    assert.deepEqual(found.map(profile=>profile.id),[edition+':'+code]);
    assert.equal(found[0].title,kbli[edition][code]);
  }
  const ambiguous=profileForCode('68111','Registrasi Coretax','Uraian dari paket');
  assert.equal(ambiguous.edition,undefined);
  assert.equal(ambiguous.title,'Uraian dari paket');
  assert.equal(profileForCode('68111','2020').edition,'2020');
  assert.equal(profileForCode('01262','Profil Coretax').id,'2025:01262');
  const matched=profileForCode('01111','2025');
  const options=probisProfileGroups({edition:'2025',query:'01111',matched,selected:matched});
  assert.equal(options[0][0],'Sesuai acuan WP');
  assert.equal(options.flatMap(([,profiles])=>profiles).filter(p=>p.id==='2025:01111').length,1);
  const sawit=profileForCode('01262','2025');
  const matches=Object.fromEntries(probisProfileGroups({edition:'2025',query:'',matched:sawit,selected:sawit}));
  assert.ok(matches['Profil khusus terkait kode WP'].some(profile=>profile.referenceId==='K-SAWIT'));
});

test('published regulation metadata links directly to official documents',()=>{
  assert.ok(regulations.length>0);
  assert.equal(new Set(regulations.map(r=>r[5])).size,regulations.length);
  for(const r of regulations){
    assert.equal(r.length,6); assert.ok(r.every(Boolean));
    assert.equal(new URL(r[5]).origin,'https://www.pajak.go.id');
    assert.match(r[3],/^\d{4}-\d{2}-\d{2}$/);
  }
});

test('regulation filters combine keywords, number aliases, date bounds, source status and legal type',()=>{
  const records=prepareRegulations(regulations,regulationDetails);
  assert.equal(records.length,92);
  const entries=filterRegulations(records,{number:'PMK 168/2023',keyword:'orang pribadi',start:'2023-12-29',end:'2023-12-29',type:'Peraturan Menteri Keuangan',status:'active'});
  assert.deepEqual(entries.map(r=>r.number),['168 TAHUN 2023']);
  assert.equal(filterRegulations(records,{number:'168/2023',start:'2023-12-30'}).length,0);
  const amended=filterRegulations(records,{number:'per-11/pj/2025',keyword:'diubah oleh'});
  assert.equal(amended.length,1);assert.match(amended[0].related[0].label,/PER-12\/PJ\/2026/);
  const prior=filterRegulations(records,{status:'changed'});assert.ok(prior.length);assert.ok(prior.every(r=>r.status.includes('sebagian')));
  const ended=filterRegulations(records,{status:'ended'});assert.ok(ended.length);assert.ok(ended.every(r=>!r.status.includes('sebagian')));
  const byType=filterRegulations(records,{sort:'type'});assert.equal(byType[0].short,'UU');
  assert.deepEqual(byType.map(r=>r.typeIndex),byType.map(r=>r.typeIndex).sort((a,b)=>a-b));
  const old=filterRegulations(records,{sort:'oldest'}).map(r=>r.date);assert.deepEqual(old,old.slice().sort());
  assert.ok(regulationDetails.every(d=>records.some(r=>r.url===d.cells[5]&&r.summary&&r.date)));
  const row=regulationCells(amended[0]);assert.equal(row.at(-1),amended[0].url);assert.match(row.at(-2),/https:\/\/www.pajak.go.id\/id\/peraturan\//);
});

test('regulation identities preserve annexes and recognise short official number formats',()=>{
  assert.equal(regulationKey('PMK','PMK 66/2023'),regulationKey('Peraturan Menteri Keuangan','66 TAHUN 2023'));
  assert.equal(regulationKey('PMK','PMK 105/2009'),regulationKey('Peraturan Menteri Keuangan','105/PMK.03/2009'));
  assert.equal(regulationKey('PER','PER-3/PJ/2022'),regulationKey('Peraturan Direktur Jenderal Pajak','PER-03/PJ/2022'));
  assert.notEqual(regulationKey('PER','PER-3/PJ/2022'),regulationKey('PER','PER-3/PJ/2022/LAMP'));
  assert.notEqual(regulationKey('PP','20/2026'),regulationKey('PMK','20/2026'));
  assert.equal(regulationUrl('https://pajak.go.id.dokumen.example/peraturan'),'');
  const official=['66 TAHUN 2023','Natura dan kenikmatan','Peraturan Menteri Keuangan','2023-06-27','Aktif','https://www.pajak.go.id/id/peraturan/uji'];
  const rows=prepareRegulations([official],[
    {cells:['PMK 66/2023','Acuan lain','PMK','','',''],availability:'unverified'},
    {cells:['PER-3/PJ/2022/LAMP','Lampiran e-Faktur','PER','','',''],availability:'unverified'}
  ]);
  assert.equal(rows.length,2);
  assert.equal(filterRegulations(rows,{keyword:'PMK 66/2023'})[0].title,official[1]);
  assert.equal(filterRegulations(rows,{end:'2026-11-21'}).length,1);
  assert.equal(filterRegulations(rows,{sort:'oldest'}).at(-1).number,'PER-3/PJ/2022/LAMP');
});

test('the offline catalog includes all reference identities and distinguishes access to the source',()=>{
  const imported=[...regulationJdih,...regulationSupplement].map(({cells})=>regulationKey(cells[2],cells[0]));
  assert.equal(new Set(imported).size,154);
  const catalog=new Map(regulationCatalog.map(record=>[record.key,record]));
  assert.equal(catalog.size,regulationCatalog.length);
  assert.ok(catalog.size>=200);
  for(const key of imported)assert.ok(catalog.has(key),key);
  for(const record of regulationCatalog){
    assert.ok(record.title&&record.number);
    assert.ok(!record.date||/^\d{4}-\d{2}-\d{2}$/.test(record.date));
    if(['internal','unverified'].includes(record.availability))assert.equal(record.url,'');
    else assert.equal(regulationUrl(record.url),record.url);
  }
  const internal=catalog.get(regulationKey('SE','SE-8/PJ/2026'));
  assert.equal(internal.availability,'internal');
  assert.equal(internal.status,'');
  const annex=catalog.get(regulationKey('PER','PER-17/PJ/2015/LAMP3'));
  assert.ok(annex?.url&&annex.related.length);
});

test('KLU comparison preserves integer precision, ties, zero and statutory exceptions',()=>{
  const rows=[{name:'A',amount:'99999999999999999'},{name:'B',amount:'100000000000000000'}];
  assert.match(activityResult(rows,''),/terbesar: B/);
  assert.match(activityResult([...rows,rows[1]],''),/sama/);
  assert.match(activityResult([{name:'A',amount:'0'}],''),/belum berjalan/);
  assert.match(activityResult([{name:'A',amount:''}],'regular'),/Isi setiap/);
  assert.match(activityResult([],'Badan nirlaba'),/kegiatan/);
  assert.match(activityResult([],'Instansi pemerintah'),/administrasi pemerintahan/);
});
