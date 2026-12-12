import assert from 'node:assert/strict';
import test from 'node:test';
import {kkaObligationsAppendix} from '../extension/analisis/kka-obligations.js';
import {indexPackage} from '../extension/analisis/model.js';

const owner='0000000000000071',other='0000000000000072';
const vat='VAT_VATR',pph21='ICT_WITR',annual='ICT_RCITR';
const entry=(path,sumber,data,npwp=owner)=>({path,cap:{sumber,lengkap:true,konteks:{npwp}},
  pages:[{Payload:{Data:data}}]});
const record=(id,type,month,info={})=>({RecordId:id,ReturnSheetTypeCode:type,TaxPeriodCode:month,
  ReturnSheetModel:'Normal',ReturnDate:'2025-03-03',ExpectedReturnDate:'2025-03-01',...info});
const main=(type,period,id,body,version=0,wp=owner)=>entry(
  `spt/${type}/${period}/p${version}_${id}/induk.json`,'sptisi',[body],wp);
const payment=(id,period,amount,cap,info={})=>({RecordId:id,PeriodCode:period,Amount:amount,RevenueCode:cap,
  AccountingTypeCode:'Payment',IsCancelled:false,TransactionDate:'2025-03-01',...info});
function fixture(entries){
  return indexPackage({manifest:{wp:{npwp:owner},opsi:{periode:{from:{y:2024,m:11},to:{y:2025,m:6}}}},
    entries,report:{valid:true}});
}
const lookup=(report,type,period)=>report.workbook.rows.find(row=>row[1]===type&&row[2]===period);

test('KKA L-4b preserves the filing period, scope, latest return and matching payment evidence independently',()=>{
  const daftar=entry('spt/daftar.json','sptdaftar',[
    record('ppn-n',vat,'02022025'),
    record('ppn-a',vat,'02022025',{ReturnSheetModel:'Amendment 1'}),
    record('late',vat,'03032025',{ReturnDate:'2025-03-10'}),
    record('amend',vat,'04042025',{ReturnSheetModel:'Amendment 1',ReturnDate:'0001-01-01'}),
    record('outside',vat,'07072025'),
    record('alternate',pph21,'02022025'),
    record('annual',annual,'01122024',{ReturnDate:'2025-04-20',ExpectedReturnDate:'2025-04-30'})
  ]);
  const active=entry('bukubesar/2025-02.json','bb',[
    payment('matching','02022025',5,'411211'),
    payment('reversed','02022025',10,'411121',{IsCancelled:true}),
    payment('zero','02022025',0,'411121'),
    payment('other-account','02022025',10,'411211',{TaxpayerTIN:other})
  ]);
  const result=kkaObligationsAppendix(fixture([
    daftar,active,main('PPN','2025-02','ppn-n',{VATUnderOrOverPaid:{VAT:500}}),
    main('PPN','2025-02','ppn-a',{VATUnderOrOverPaid:{VAT:0}},1),
    main('PPH2126','2025-02','alternate',{A21IncomeTaxWithheld:12}),
    main('BADAN','2024','annual',{MainFormData:{UnderpaymentIncomeTax:-12}})
  ]),'2025');
  const rows=result.workbook.rows,head=rows.findIndex(r=>r[0]==='Tahun 2025');
  const matrix=rows[head+2];
  assert.equal(matrix[0],'PPN');
  assert.equal(matrix[1],'Belum tercantum');
  assert.match(matrix[2],/^Tepat · Nihil · Ada setoran sejenis$/);
  assert.match(matrix[3],/^Terlambat · Induk versi terakhir belum terverifikasi$/);
  assert.match(matrix[4],/^Hanya pembetulan · Induk versi terakhir belum terverifikasi$/);
  assert.equal(matrix[7],null);
  assert.equal(matrix[12],null);
  const feb=lookup(result,'PPN','2025-02');
  assert.deepEqual(feb.slice(3,9),['Tepat','Nihil',0,'PPN kurang/(lebih) bayar','Ada setoran sejenis','spt/daftar.json']);
  assert.match(feb[9],/p1_ppn-a/);
  assert.equal(feb[10],'bukubesar/2025-02.json');
  const withheld=lookup(result,'PPh 21/26','2025-02');
  assert.equal(withheld[4],'Angka pemotongan pada induk');
  assert.equal(withheld[7],'Setoran sejenis belum terlihat');
  assert.equal(withheld[10],'');
  const annualRow=lookup(result,'PPh Badan','2024');
  assert.equal(annualRow[4],'Lebih bayar');
  assert.equal(annualRow[5],-12);
  assert.match(annualRow[3],/^Tepat · 20-04-2025$/);
  assert.deepEqual(result.rows.find(r=>r[0]==='Ada setoran sejenis'),['Ada setoran sejenis',1]);
});

test('KKA L-4b withholds a prior filing position when the latest version, ownership, or package trust cannot be verified',()=>{
  const list=entry('spt/daftar.json','sptdaftar',[
    record('jan-old',vat,'01012025'),record('jan-amend',vat,'01012025',{ReturnSheetModel:'Amendment 1'}),
    record('feb',vat,'02022025',{ReturnDate:'0001-01-01'}),
    record('unknown',vat,'03032025',{TaxpayerIdentificationNumber:other})
  ]);
  const packageData=fixture([
    list,main('PPN','2025-01','jan-old',{VATUnderOrOverPaid:{VAT:999}}),
    main('PPN','2025-02','feb',{TIN:other,VATUnderOrOverPaid:{VAT:17}}),
    entry('bukubesar/2025-01.json','bb',[payment('wrong','01012025',5,'411211')],other)
  ]);
  const result=kkaObligationsAppendix(packageData,'2025');
  assert.deepEqual(lookup(result,'PPN','2025-01').slice(4,8),
    ['Induk versi terakhir belum terverifikasi',null,null,'Setoran sejenis belum terlihat']);
  assert.deepEqual(lookup(result,'PPN','2025-02').slice(3,6),
    ['Tanggal belum lengkap','Induk belum dapat dibandingkan',null]);
  assert.equal(lookup(result,'PPN','2025-03'),undefined);
  assert.match(kkaObligationsAppendix({...packageData,report:{valid:false}},'2025').rows.at(-1)[0],/belum cukup/);
});

test('KKA L-4b reports PPh 21/26 snapshot amounts separately from positions on complete returns',()=>{
  const linked='00000000-0000-4000-8000-000000000017';
  const list=entry('spt/daftar.json','sptdaftar',[
    record('original',pph21,'02022025'),record('amended',pph21,'02022025',{ReturnSheetModel:'Amendment 1'}),
    record('stale',pph21,'03032025'),record('missing-latest',pph21,'03032025',{ReturnSheetModel:'Amendment 1'}),
    record('foreign',pph21,'04042025'),record(undefined,pph21,'05052025'),record('failing',pph21,'06062025')
  ]);
  function snapshot(month,id,revision,balance,{npwp=owner,dariTautanDaftar=false}={}){
    const data=[
      [1,1,'Uraian'],[1,2,'Jumlah (Rp)'],
      [2,1,'PPh Pasal 21 yang kurang (lebih) disetor (1-2-3)'],[2,2,balance],
      [3,1,'PPh Pasal 26 yang kurang (lebih) disetor (1-2-3)'],[3,2,'0']
    ].map(([Baris,Kolom,value])=>({Tabel:2,Baris,Kolom,'Isian pada formulir':value}));
    const source=entry(`spt/PPH2126/2025-${month}/p0${revision}_${id}/induk.json`,'sptisi',data,npwp);
    source.cap.lengkap=false;
    Object.assign(source.cap.konteks,{cuplikanTampilan:true,bagian:'induk',
      spt:{jenis:pph21,recordId:id,pemb:revision,masa:month+month+'2025',npwp,dariTautanDaftar}});
    return source;
  }
  const amended=snapshot('02','amended',1,'12.345'),unidentified=snapshot('05',linked,0,'-100',{dariTautanDaftar:true});
  const failed=snapshot('06','failing',0,'8');
  failed.pages[0].Errors=['Gagal pada uji'];
  const report=kkaObligationsAppendix(fixture([
    list,snapshot('02','original',0,'999'),amended,snapshot('03','stale',0,'999'),
    snapshot('04','foreign',0,'777',{npwp:other}),unidentified,failed
  ]),'2025');
  const section=report.workbook.rows.findIndex(row=>row[0]==='Rincian nominal cuplikan induk PPh 21/26');
  assert.ok(section>=0);
  const details=report.workbook.rows.slice(section+3);
  assert.deepEqual(details.map(row=>row.slice(0,4)),[
    ['2025-02',1,'PPh 21 · Kurang atau lebih bayar',12345],['2025-02',1,'PPh 26 · Kurang atau lebih bayar',0],
    ['2025-05',0,'PPh 21 · Kurang atau lebih bayar',-100],['2025-05',0,'PPh 26 · Kurang atau lebih bayar',0]
  ]);
  assert.deepEqual(details[0].slice(4),['Tabel 2 · Baris 2 · Kolom 2 (Jumlah Rp)',amended.path]);
  assert.deepEqual(lookup(report,'PPh 21/26','2025-02').slice(4,6),['Lihat nominal pada cuplikan induk',null]);
  assert.deepEqual(report.rows.find(row=>row[0]==='Masa PPh 21/26 dengan nominal pada cuplikan induk'),
    ['Masa PPh 21/26 dengan nominal pada cuplikan induk',2]);
});

test('KKA L-4b traces SPOP versions by exact NOP in scoped taxpayer records',()=>{
  const pbb='LBT_LBTR',nop='011010000100001001',otherNop='011010000100001002';
  const daftar=entry('spt/daftar.json','sptdaftar',[
    record('normal',pbb,'01122025',{TaxObjectNumber:'01.10.100.001.000.0100-1',TaxObjectName:'Objek fiktif'}),
    record('revision',pbb,'01122025',{NOP:nop,ReturnSheetModel:'Amendment 1'}),
    record('unmatched',pbb,'01122025',{NOP:otherNop}),
    record('ambiguous',pbb,'01122025',{NOP:otherNop,TaxObjectNumber:nop}),
    record('incorrect-type',pbb,'01122025',{TaxObjectNumber:Number(nop)}),
    record('foreign',pbb,'01122025',{NOP:nop,TaxpayerTIN:other}),
    record('outside',pbb,'01122023',{NOP:nop})
  ]);
  const registry=entry('profil/tanah-bangunan.json','pbb',[
    {NOP:nop},{TaxObjectNumber:otherNop,TaxpayerIdentificationNumber:other}
  ]);
  const foreignRegistry=entry('profil/tanah-bangunan-lain.json','pbb',[{NOP:otherNop}],other);
  function objects(report){
    const rows=report.workbook.rows,index=rows.findIndex(row=>row[0]==='Rincian SPOP per objek');
    assert.ok(index>=0);
    return rows.slice(index+3);
  }
  const report=kkaObligationsAppendix(fixture([daftar,registry,foreignRegistry]),'2025');
  const detail=objects(report);
  assert.equal(detail.length,5);
  assert.deepEqual(detail[0],[2025,nop,'Objek fiktif','Normal','2025-03-03','2025-03-01',
    'NOP cocok dengan registrasi','spt/daftar.json','profil/tanah-bangunan.json']);
  assert.deepEqual(detail[1].slice(1,4),[nop,null,'Pembetulan 1']);
  assert.deepEqual(detail[2].slice(6),['NOP belum ditemukan pada berkas registrasi','spt/daftar.json',null]);
  assert.deepEqual(detail.slice(3).map(row=>[row[1],row[6]]),[[null,'NOP belum dapat diperiksa'],[null,'NOP belum dapat diperiksa']]);
  assert.deepEqual(report.rows.slice(-2),[['Rekaman SPOP pada daftar pelaporan',5],['Rekaman SPOP dengan NOP yang cocok',2]]);
  const without=kkaObligationsAppendix(fixture([daftar,foreignRegistry]),'2025');
  assert.equal(objects(without)[0][6],'Registrasi objek belum tersedia');
  assert.deepEqual(without.rows.at(-1),['Rekaman SPOP dengan NOP yang cocok',null]);
});
