import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readPackage} from '../extension/archive/package.js';
import {indexPackage} from '../extension/analisis/model.js';
import {benchmarkAnalysis,benchmarkSheet,kkaBenchmarkAppendix,validateBenchmark} from '../extension/analisis/benchmark-work.js';

const wp={nama:'WP Fiktif',npwp:'0000000000000017'};
function sample({sales=100000,profit=10000,tax=2000,partial=false,owner=wp.npwp,dup=false,taxable,currency='IDR'}={}){
  const data={L1cFormData:{L1cTreeData:[['4020',sales],['4300',25000],['4500',12000]].map(([AccountCode,Amount])=>({Data:{AccountCode,Amount}})),
    L1cTreeTotalRow:{Amount:profit}},MainFormData:{IncomeTaxInAYear:tax,TaxableIncome:taxable,CurrencyCode:currency}};
  const entry={path:'spt/BADAN/2025/p01_b/induk.json',cap:{lengkap:!partial,konteks:{npwp:owner,bagian:'induk',
    spt:{recordId:'b',tahun:2025,pemb:1,jenis:'ICT_RCITR',masa:'01122025'}}},pages:[{Payload:{FormData:JSON.stringify(data)}}]};
  const registry={path:'profil/klu.json',pages:[{Payload:{Data:[{TradeClassificationCode:'25111',ValidFrom:'2024-01-01',IsMainEconomicCode:true}]}}]};
  return indexPackage({manifest:{wp},entries:[registry,entry,...(dup?[{...entry,path:'spt/BADAN/2025/p01_duplicate/induk.json'}]:[])],report:{valid:true}});
}
const ref=(metric,target,more={})=>({name:'Uji',year:2020,source:'Contoh fiktif halaman 3',klu:'251',metric,target,...more});
test('computes six ratios from the selected return, after-tax margin, and independent CTTOR and NPM scenarios',()=>{
  const pkg=sample(),list=[ref('CTTOR',3),ref('NPM',12,{taxRate:20,taxRateSource:'Asumsi fiktif'}),
    ref('CTTOR',1,{name:'Bawah'}),ref('GPM',30),ref('CTTOR',4,{klu:'252'})];
  const r=benchmarkAnalysis(pkg,2025,list);
  assert.deepEqual(r.ratios.map(x=>x['WP (%)']),[2,8,10,25,12,20]);
  assert.deepEqual(r.scenarios.map(x=>x['PPh tambahan simulasi (Rp)']),[1000,1000,0,null,null]);
  assert.equal(r.scenarios[3]['Selisih (poin persen)'],5);assert.match(r.scenarios[4].Keterangan,/di luar/);
  assert.match(r.ratios[1]['Isian pembilang'],/TreeTotalRow.*IncomeTaxInAYear/);
  assert.ok(benchmarkSheet(pkg,'2025',list).rows.some(row=>row.includes('Asumsi fiktif')));
  assert.equal(benchmarkSheet(pkg,'2024'),null);
});
test('computes NPM tax differences on the same verified taxable base under Pasal 17 and 31E',()=>{
  const pkg=sample({taxable:1500}),rate={taxRate:20,taxRateSource:'Asumsi gross-up fiktif'};
  const ordinary=ref('NPM',12,{...rate,taxRegime:'ordinary'});
  const facility=ref('NPM',12,{...rate,name:'Fasilitas',taxRegime:'facility',grossTurnover:9600000000,grossTurnoverSource:'Rekap omzet fiktif'});
  const list=[ordinary,facility,{...ordinary,target:7,name:'Margin di bawah'}];
  const get=(p=pkg,refs=list)=>benchmarkAnalysis(p,2025,refs).scenarios;
  assert.deepEqual(get().map(row=>row['PPh tambahan simulasi (Rp)']),[1100,825,0]);
  const [a,b]=get();
  assert.deepEqual([a['PKP sumber (Rp)'],a['PKP simulasi dibulatkan (Rp)'],a['PPh pembanding sebelum simulasi (Rp)'],a['PPh pembanding setelah simulasi (Rp)']],[1500,6000,220,1320]);
  assert.equal(b['Berkas dan isian PKP'],'spt/BADAN/2025/p01_b/induk.json · MainFormData.TaxableIncome');
  const kka=kkaBenchmarkAppendix(pkg,2025,list);
  assert.ok(kka.rows.some(row=>row[0]==='Fasilitas · NPM'&&row[2].includes('Pasal 31E · Rekap omzet fiktif')));
  assert.ok(kka.workbook.rows.some(row=>row.includes(9600000000)&&row.includes(825)));
  for(const p of [sample(),sample({taxable:1500,currency:'USD'})]){
    assert.equal(get(p)[0]['PPh tambahan simulasi (Rp)'],null);
    assert.match(get(p)[0].Keterangan,/PKP rupiah/);
  }
  pkg.forms[0].laterListed=true;
  assert.equal(get()[0]['PPh tambahan simulasi (Rp)'],null);
  assert.throws(()=>validateBenchmark([{...facility,grossTurnover:50000000001}]),/Rp50 miliar/);
  assert.throws(()=>validateBenchmark([{...facility,grossTurnoverSource:''}]),/rujukannya/);
});
test('preserves explicit zero and losses, missing financial values, integrity and version limits',()=>{
  const zero=benchmarkAnalysis(sample({profit:-7000,tax:0}),2025,[ref('CTTOR',2)]);
  assert.deepEqual(zero.ratios.map(r=>Number.isFinite(r['WP (%)'])?Math.round(r['WP (%)']):null),[0,-7,-7,25,12,null]);
  assert.equal(zero.scenarios[0]['PPh tambahan simulasi (Rp)'],2000);
  for(const pkg of [sample({partial:true}),sample({owner:'0000000000000080'}),sample({dup:true}),{...sample(),report:{valid:false}}]){
    const result=benchmarkAnalysis(pkg,'2025',[ref('CTTOR',3)]);
    assert.ok(result.ratios.every(r=>r['WP (%)']===null));assert.equal(result.scenarios[0]['PPh tambahan simulasi (Rp)'],null);
  }
  assert.equal(benchmarkAnalysis(sample({sales:0}),2025).ratios[0]['WP (%)'],null);
  assert.equal(benchmarkAnalysis(sample({tax:null}),2025).ratios[1]['WP (%)'],null);
});
test('KKA appendix summarizes only the saved scenarios and keeps their numeric sources in the workbook',()=>{
  const pkg=sample(),references=[ref('CTTOR',1,{name:'Uji nol'}),
    ref('NPM',12,{name:'Uji NPM',taxRate:20,taxRateSource:'Asumsi fiktif'}),
    ref('CTTOR',4,{name:'Uji luar cakupan',klu:'252'})];
  const result=kkaBenchmarkAppendix(pkg,2025,references);
  assert.equal(result.workbook.name,result.title);
  assert.deepEqual(result.rows.find(r=>r[0]==='CTTOR'),['CTTOR','2%','PPh terutang terhadap penjualan (CTTOR)']);
  assert.match(result.rows.find(r=>r[0].startsWith('Uji nol'))[1],/Rp 0$/);
  assert.match(result.rows.find(r=>r[0].startsWith('Uji NPM'))[2],/Contoh fiktif halaman 3.*Asumsi fiktif/);
  assert.doesNotMatch(result.rows.find(r=>r[0].startsWith('Uji luar cakupan'))[1],/Rp/);
  assert.deepEqual(result.workbook.rows,benchmarkSheet(pkg,2025,references).rows);
  assert.ok(result.workbook.rows.some(r=>r[0]==='Uji NPM'&&r.includes(1000)));
});
test('KKA benchmark leaves the scope explicit when the reference or company return is missing',()=>{
  const noReferences=kkaBenchmarkAppendix(sample(),2025);
  assert.equal(noReferences.rows.find(r=>r[0]==='Acuan sektoral')[1],'Belum diisi');
  assert.ok(noReferences.workbook.rows.every(r=>r[0]!=='Uji'));
  assert.equal(kkaBenchmarkAppendix(sample(),2024),null);
  const incomplete=kkaBenchmarkAppendix(sample({partial:true}),2025,[ref('CTTOR',2)]);
  assert.equal(incomplete.rows.find(r=>r[0]==='CTTOR')[1],'Belum tersedia');
  assert.doesNotMatch(incomplete.rows.find(r=>r[0]==='Uji · CTTOR')[1],/Rp/);
});
test('imports references atomically and requires documentation for assumptions without counting alternative scenarios twice',()=>{
  assert.deepEqual(validateBenchmark(),[]);const a=ref('CTTOR',0);assert.deepEqual(validateBenchmark([a]),[a]);
  for(const bad of [null,{},[a,a],[ref('NPM',2)],[ref('NPM',2,{taxRate:100,taxRateSource:'Ilustrasi'})],
    [ref('NPM',2,{taxRate:22})],[ref('CTTOR',NaN)],[ref('GPM',3,{source:' '})],[ref('PPM',4,{klu:1})]])assert.throws(()=>validateBenchmark(bad));
});

const fixtures=process.env.VERITAX_FIXTURES,studio=process.env.STUDIO_BENCHMARK_DIR;
test('native Studio complete workbooks agree with all six taxpayer ratios for five fiscal years and sourced CTTOR scenarios',
  {skip:!fixtures||!studio},async()=>{
    const script=`import json,os,sys
from openpyxl import load_workbook
out={}
for fname in os.listdir(sys.argv[1]):
 if not fname.startswith(('umum-','migrasi-')) or not fname.endswith('.xlsx'): continue
 book=load_workbook(os.path.join(sys.argv[1],fname),read_only=True,data_only=True)
 if 'Benchmark & Tax Gap' not in book.sheetnames: continue
 rows=list(book['Benchmark & Tax Gap'].values);ratios={};refs=[]
 def pct(v): return None if v in (None,'–','—','-') else float(str(v).strip('%').replace(',','.'))
 for x in rows:
  if len(x)>2 and x[0] in ('CTTOR','NPM','PPM','GPM','OPM','ETR'):ratios[x[0]]=pct(x[2])
  if len(x)>5 and x[1]=='CTTOR' and str(x[0]).startswith(('DJP nasional','DJP Kanwil','DJP kuartil bawah')):refs.append([x[0],pct(x[3]),x[4]])
 out[fname[:-5]]={'ratios':ratios,'refs':refs}
print(json.dumps(out))`;
    const original=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-c',script,studio],{encoding:'utf8'}));
    let cells=0,gaps=0;
    for(const [id,suffix] of [['umum',''],['migrasi','-BADAN-MIGRASI']]){
      const pkg=indexPackage(await readPackage(await readFile(join(fixtures,'CONTOH-paket-DEMO-FIKTIF'+suffix+'.zip'))));
      for(const y of pkg.years){
        const row=original[id+'-'+y];if(!row){assert.equal(benchmarkAnalysis(pkg,y),null);continue;}
        const {ratios,klu}=benchmarkAnalysis(pkg,y);
        for(const r of ratios){
          const value=r['WP (%)'];assert.equal(value===null?null:Number(value.toFixed(2)),row.ratios[r.Rasio],id+' '+y+' '+r.Rasio);cells++;
        }
        for(const [name,target,expected] of row.refs){
          const refRow=ref('CTTOR',target,{name,klu:klu.code});
          assert.equal(benchmarkAnalysis(pkg,y,[refRow]).scenarios[0]['PPh tambahan simulasi (Rp)'],expected,id+' '+y+' '+name);gaps++;
        }
      }
    }
    assert.equal(cells,30);assert.ok(gaps>=10);
  });
