import assert from 'node:assert/strict';
import test from 'node:test';
import {reconcileIssuedReturns} from '../extension/analisis/bt01.js';
import {indexPackage} from '../extension/analisis/model.js';

const wp='0000000000000051',taxpayer='fiktif-wp',year='2025',period='2025-01';
const scope={sumber:['bpterbit','sptdaftar','sptisi'],jenisSpt:['ICT_WTR','ICT_WITR'],
  periode:{from:{y:2025,m:1},to:{y:2025,m:12}}};
function grid(path,rows,cap){
  return {path,cap:{lengkap:true,baris:rows.length,halaman:1,total:rows.length,...cap},
    pages:[{IsSuccessful:true,Payload:{Data:rows,TotalRecords:rows.length}}]};
}
function issue(number,extra){
  return {WitholderTin:wp,TaxPeriodCode:'01012025',FiscalYear:'2025',WithholdingSlipsNumber:number,
    WithholdingSlipsStatus:'NORMAL',EmployeeTin:'0000000000000025',TaxObjectCode:'24-104-01',
    TaxBase:1000,IncomeTax:20,...extra};
}
function issued(rows,cap={},kind='BPPU'){
  return grid('bukti-potong-terbit/'+period+'/'+kind+'.json',rows,{sumber:'bpterbit',...cap});
}
function annex(rows,{part='d1-bpu',type='UNIFIKASI',version=0,cap={}}={}){
  const id='fiktif'+version;
  return grid('spt/'+type+'/'+period+'/p'+version+'_'+id+'/'+part+'.json',rows,
    {sumber:'sptisi',konteks:{npwp:wp,bagian:part,spt:{npwp:wp,recordId:id,tahun:2025,pemb:version,masa:'01012025'}},...cap});
}
function directory(versions,complete=true){
  return grid('spt/daftar.json',versions.map(version=>({RecordId:'fiktif'+version,TaxpayerAggregateIdentifier:taxpayer,
    ReturnSheetTypeCode:'ICT_WTR',ReturnSheetModel:version===0?'Normal':String(version),ReturnSheetStatusCode:'SUBMITTED',TaxPeriodCode:'01012025'})),
  {sumber:'sptdaftar',lengkap:complete,konteks:{npwp:wp},payload:{TaxpayerAggregateIdentifier:taxpayer,First:0,Filters:[],isArchieved:false}});
}
function group(entries,kind='BPPU',gagal=[]){
  const pkg=indexPackage({entries,manifest:{wp:{npwp:wp},opsi:scope,gagal},report:{valid:true}});
  return reconcileIssuedReturns(pkg,year).find(g=>g.summary['Jenis bukti']===kind);
}

test('BT-01 compares the latest monthly annex in both directions while retaining source status and row references',()=>{
  const active=issue(' bp-1 '),unmatched=issue('B-2',{TaxBase:5000,IncomeTax:100});
  const older=annex([{WithholdingSlipsNumber:'B-2'}]);
  const latest=annex([{WithholdingSlipsNumber:'BP-1'},{WithholdingSlipsNumber:'S-2'},{WithholdingSlipsNumber:'S-2'}],{version:1});
  const {summary:r,details}=group([issued([active,{...active},unmatched,
    issue('BP-1',{WithholdingSlipsStatus:'AMENDMENT',TaxBase:2000,IncomeTax:40}),
    issue('X',{WithholdingSlipsStatus:'AMENDED'}),issue('Y',{WithholdingSlipsStatus:'DELETED'})]),older,latest,directory([0,1])]);
  assert.equal(r.Hasil,'Ada selisih');
  assert.equal(r['Pembetulan SPT'],1);
  assert.equal(r.Cocok,2);
  assert.equal(r['Hanya di bukti terbitan'],1);
  assert.equal(r['Hanya di lampiran SPT'],1);
  assert.equal(r['DPP bukti yang belum cocok'],5000);
  assert.equal(r['PPh bukti yang belum cocok'],100);
  assert.equal(r['Lampiran SPT'],latest.path);
  assert.equal(details.filter(row=>row.Hasil==='Tidak berlaku').length,2);
  assert.equal(details.filter(row=>row.Hasil==='Bukti berulang').length,1);
  assert.deepEqual(details.filter(row=>row.Hasil==='Cocok').map(row=>[row['Baris bukti'],row['Baris lampiran']]),[[1,1],[4,1]]);
});

test('BT-01 distinguishes confirmed empty grids from failed, incomplete, foreign or unrecognized input',()=>{
  const empty=issued([],{},'BPNR'),emptyAnnex=annex([],{part:'d1-bpnr'});
  assert.equal(group([empty,emptyAnnex],'BPNR').summary.Hasil,'Nol terkonfirmasi');
  for(const [value,failures] of [
    [issued([issue('B-1')],{lengkap:false}),[]],
    [issued([issue('B-1',{WitholderTin:'0000000000000099'})]),[]],
    [issued([issue('B-1',{WithholdingSlipsStatus:'OTHER'})]),[]],
    [issued([]),[{path:'data/bukti-potong-terbit/2025-01/BPPU.json'}]]
  ]){
    const {summary}=group([value,annex([{WithholdingSlipsNumber:'S-2'}])],'BPPU',failures);
    assert.equal(summary.Hasil,'Belum dapat dicocokkan');
    assert.equal(summary['Hanya di lampiran SPT'],null);
    assert.equal(summary['PPh bukti yang belum cocok'],null);
  }
  const failure=group([issued([issue('B-1')]),annex([],{cap:{lengkap:false}})]).summary;
  assert.equal(failure.Hasil,'Belum dapat dicocokkan');
  assert.equal(failure['Hanya di bukti terbitan'],null);
});

test('BT-01 separates a listed SPT without a captured annex from confirmed absence and guards missing numbers',()=>{
  const active=issued([issue('B-1')]);
  const listedMissing=group([active,directory([1])]).summary;
  assert.equal(listedMissing['Cakupan SPT'],'Versi SPT belum tersedia');
  assert.equal(listedMissing['Bukti dengan SPT belum ditemukan'],null);
  const newerMissing=group([active,annex([{WithholdingSlipsNumber:'B-1'}]),directory([0,1])]).summary;
  assert.equal(newerMissing['Cakupan SPT'],'Versi terakhir SPT belum terverifikasi');
  assert.equal(newerMissing.Cocok,null);
  const absent=group([active,directory([])]).summary;
  assert.equal(absent.Hasil,'SPT tidak ada pada daftar lengkap');
  assert.equal(absent['Bukti dengan SPT belum ditemukan'],1);
  assert.equal(absent['PPh bukti yang belum cocok'],20);
  const noNumber=group([issued([issue('')]),annex([{WithholdingSlipsNumber:'B-1'}])]).summary;
  assert.equal(noNumber.Hasil,'Perlu diperiksa');
  assert.equal(noNumber['Hanya di lampiran SPT'],null);
  const blankAnnex=group([active,annex([{WithholdingSlipsNumber:''}])]).summary;
  assert.equal(blankAnnex.Hasil,'Belum dapat dicocokkan');
  assert.equal(blankAnnex['Hanya di bukti terbitan'],null);
});

test('BT-01 cancels one counterpart per reported duplicate and accepts BP21 native number aliases',()=>{
  const rows=[
    issue('R-1',{IsReportedToTaxReturn:true}),issue('X-1',{IsReportedToTaxReturn:false}),
    issue('X-2',{IsReportedToTaxReturn:false})
  ];
  const probe=group([issued(rows),annex([{WithholdingSlipsNumber:'R-1'}])]);
  assert.equal(probe.summary.Cocok,1);
  assert.equal(probe.summary['Hanya di bukti terbitan'],1);
  assert.equal(probe.details.find(row=>row.Hasil==='Kembar dengan bukti terlapor')['Nomor bukti'],'X-1');
  const bp21=group([issued([issue('P21')],{},'BP21'),annex([{WithholdingNumber:'P21'}],{
    part:'l3-bp21',type:'PPH2126'})],'BP21').summary;
  assert.equal(bp21.Cocok,1);
});
