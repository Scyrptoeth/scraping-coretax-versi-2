import assert from 'node:assert/strict';
import test from 'node:test';
import {rawTableTotals} from '../extension/analisis/raw-table-totals.js';

test('raw table totals retain presented attachment names and sum all filtered rows',()=>{
  const periods=Array.from({length:683},(_,index)=>({
    Masa:'Januari 2025',Pembetulan:0,'Nomor dokumen':`000${index}`,'Dasar pengenaan pajak':100,
    'DPP nilai lain':80,PPN:11,PPnBM:0,'Tarif pajak':11,Tahun:2025,'Kode transaksi':1
  }));
  assert.deepEqual(rawTableTotals(periods),{values:new Map([
    ['Dasar pengenaan pajak',68_300],['DPP nilai lain',54_640],['PPN',7_513],['PPnBM',0]
  ]),notes:[]});
  const assets=[
    {Masa:'2025','Harga perolehan':700_000_000,'Nilai buku awal tahun':475_000_000,'Nilai penyusutan fiskal tahun ini':100_000_000},
    {Masa:'2025','Harga perolehan':500_000_000,'Nilai buku awal tahun':375_000_000,'Nilai penyusutan fiskal tahun ini':50_000_000}
  ];
  assert.deepEqual(rawTableTotals(assets).values,new Map([
    ['Harga perolehan',1_200_000_000],['Nilai buku awal tahun',850_000_000],['Nilai penyusutan fiskal tahun ini',150_000_000]
  ]));
  assert.deepEqual(rawTableTotals([
    {'Luas tanah':5_000,'Luas bangunan (m²)':3_500,'Nomor objek pajak':'001'},
    {'Luas tanah':1_200,'Luas bangunan (m²)':600,'Nomor objek pajak':'002'}
  ]).values,new Map([['Luas tanah',6_200],['Luas bangunan (m²)',4_100]]));
});

test('raw subtotals distinguish blanks, zero, signed and unambiguous decimal amounts',()=>{
  const result=rawTableTotals([
    {'Induk › DPP (Rp)':'1.234,50','PPnBM':'0','Luas objek pajak':'0.125','PPH':0.1},
    {'Induk › DPP (Rp)':'−1,000.50','PPnBM':null,'Luas objek pajak':'0,125','PPH':0.2},
    {'Induk › DPP (Rp)':'−234','Luas objek pajak':'25.000','PPH':'—'},
    {'Induk › DPP (Rp)':null,'Luas objek pajak':null}
  ]);
  assert.deepEqual(result.values,new Map([['Induk › DPP (Rp)',0],['PPnBM',0],['Luas objek pajak',0.25],['PPH',0.3]]));
  assert.match(result.notes.join(' '),/angka yang tersedia dan dapat dibaca/);
  assert.deepEqual(rawTableTotals([{PPN:null,PPnBM:'',DPP:'—'}]),{values:new Map(),notes:[]});
  assert.deepEqual(rawTableTotals([]),{values:new Map(),notes:[]});
});

test('raw subtotals keep incompatible currencies out and allow explicit currency units',()=>{
  const rows=[
    {'Mata uang':'IDR',DPP:1,'DPP (USD)':3,'Luas tanah':5,'Jumlah dalam mata uang asal':1},
    {'Mata uang':'USD',DPP:2,'DPP (USD)':4,'Luas tanah':6,'Jumlah dalam mata uang asal':2},
    {'Mata uang':null,DPP:0,'Luas tanah':0}
  ];
  const result=rawTableTotals(rows);
  assert.deepEqual(result.values,new Map([['DPP (USD)',7],['Luas tanah',11]]));
  assert.match(result.notes.join(' '),/mata uang/);
  assert.deepEqual(rawTableTotals([{DPP:1,'Mata uang':'Rp'},{DPP:2,'Mata uang':'Rupiah Indonesia'}]).values,new Map([['DPP',3]]));
  assert.equal(rawTableTotals([{DPP:1,'Mata uang':'IDR'},{DPP:2}]).values.size,0);
  assert.equal(rawTableTotals([{DPP:1,'Mata uang':'UNK'}]).values.size,0);
  assert.equal(rawTableTotals([{'Jumlah dalam mata uang asal':1}]).values.size,0);
});

test('raw subtotals avoid summing overlapping periods, stock balances or different SPT versions',()=>{
  const samePeriod=[
    {Masa:'Januari 2025',Pembetulan:0,PPN:1},
    {Masa:'Januari 2025',Pembetulan:1,PPN:2},
    {Masa:'Februari 2025',Pembetulan:1,PPN:3}
  ];
  assert.equal(rawTableTotals(samePeriod).values.size,0);
  assert.match(rawTableTotals(samePeriod).notes[0],/Pilih satu versi SPT/);
  assert.deepEqual(rawTableTotals(samePeriod.slice(1)).values,new Map([['PPN',5]]));
  const differentYears=[
    {Masa:'2024','Harga perolehan':100,'Nilai buku awal tahun':75,'Nilai penyusutan fiskal tahun ini':20},
    {Masa:'2025','Harga perolehan':100,'Nilai buku awal tahun':55,'Nilai penyusutan fiskal tahun ini':20}
  ];
  assert.deepEqual(rawTableTotals(differentYears).values,new Map([['Nilai penyusutan fiskal tahun ini',40]]));
  assert.match(rawTableTotals(differentYears).notes[0],/Pilih satu tahun pajak/);
  const balanceRows=[
    {Periode:'2025-01',Saldo:100,Debit:20,Kredit:0,'Sisa debit':20},
    {Periode:'2025-setahun',Saldo:93,Debit:35,Kredit:7,'Sisa debit':5}
  ];
  assert.equal(rawTableTotals(balanceRows).values.size,0);
});

test('raw subtotals include signed transaction amounts and guard repeated IDs and numeric precision',()=>{
  const transactions=[
    {'Nomor transaksi':'001','ID rekaman':'a',Jumlah:14,'Sisa jumlah':7,Saldo:2},
    {'Nomor transaksi':'002','ID rekaman':'b',Jumlah:-4,'Sisa jumlah':1,Saldo:5}
  ];
  assert.deepEqual(rawTableTotals(transactions).values,new Map([['Jumlah',10],['Sisa jumlah',8]]));
  assert.equal(rawTableTotals([...transactions,{...transactions[0]}]).values.size,0);
  assert.match(rawTableTotals([...transactions,{...transactions[0]}]).notes[0],/transaksi tercantum lebih dari sekali/);
  const unidentified=[
    {'Nomor transaksi':'001','Berkas sumber':'Buku besar · 2025-01',Jumlah:9},
    {'Nomor transaksi':'001','Berkas sumber':'Buku besar · 2025-setahun',Jumlah:9}
  ];
  assert.equal(rawTableTotals(unidentified).values.size,0);
  assert.match(rawTableTotals(unidentified).notes[0],/buku besar tahunan dan bulanan/);
  assert.deepEqual(rawTableTotals([{...unidentified[0],'Berkas sumber':'Buku besar · 2024-01'},unidentified[1]]).values,new Map([['Jumlah',18]]));
  const unsafe=rawTableTotals([{DPP:Number.MAX_SAFE_INTEGER,PPN:1},{DPP:1,PPN:2}]);
  assert.deepEqual(unsafe.values,new Map([['PPN',3]]));
  assert.match(unsafe.notes[0],/ketelitian angka/);
});
