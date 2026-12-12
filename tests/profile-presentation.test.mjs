import test from 'node:test';
import assert from 'node:assert/strict';
import {profileSections} from '../extension/analisis/profile.js';
import {filingCalendar,lateFilings} from '../extension/analisis/profile-filing.js';

const wp='0000000000000071';
const range={from:{y:2025,m:1},to:{y:2025,m:2}};
const entry=(source,data)=>({path:'profil/'+source+'.json',cap:{sumber:source,konteks:{npwp:wp}},pages:[{Payload:{Data:data}}]});
const pkg={manifest:{wp:{npwp:wp},dibuat:'2025-05-01',opsi:{periode:range}},forms:[],entries:[]};
test('the profile overview uses groups of readable fields, keeps zero, and distinguishes a supported PKP status',()=>{
  const base=entry('info',[{GeneralInformation:{Name:'Perusahaan fiktif',RecordId:'internal-data',NumberofStaff:0,TaxpayerStatus:'ACTIVE',
    TaxablePersonForVATPurposesStatus:0,IsUnderEnforcement:false}}]);
  const registration=entry('jenispajak',[{TaxTypeCode:'VAT_VAT',TaxStatusCode:'Registered',RegistrationDate:'2025-01-02'}]);
  const sections=entries=>profileSections({...pkg,entries}),main=sections([base,registration])[0];
  const rows=main.blocks.flatMap(b=>b.rows),value=label=>rows.find(r=>r.Isian===label)?.Nilai;
  assert.equal(value('Nama'),'Perusahaan fiktif');assert.equal(value('Status WP'),'Aktif');assert.equal(value('Tanggal pengukuhan PKP'),'02-01-2025');
  assert.equal(value('Dalam penagihan'),'Tidak');assert.equal(main.cards.find(r=>r[0]==='Jumlah pegawai')[1],0);
  assert.doesNotMatch(JSON.stringify(rows),/GeneralInformation|RecordId|internal-data/);
  registration.pages[0].Payload.Data[0].DeregistrationDate='2025-03-01';
  assert.equal(sections([base,registration])[0].cards.find(r=>r[0]==='Status PKP')[1],'Belum terkonfirmasi');
  base.pages[0].Payload.Data[0].GeneralInformation.UniqueIdentificationNumber='0000000000000072';
  assert.ok(!JSON.stringify(sections([base])[0].blocks).includes('Perusahaan fiktif'));
});
test('visible Coretax profile feeds the same identity, registration, and bookkeeping groups',()=>{
  const row={'Nama':'Badan fiktif','Nomor Pokok Wajib Pajak':wp,'Jenis Wajib Pajak':'Badan','Status Wajib Pajak':'Aktif',
    'Tanggal Pendaftaran':'7 Agustus 2021','Tanggal Aktivasi':'31 Februari 2023','Tanggal Pendirian':'12 Juli 2019',
    'Periode Pembukuan':'01-12','Mata Uang Pembukuan':'Rupiah','Jumlah Karyawan':0,'Modal Dasar':'Rp0'};
  const rows=profile=>profileSections({...pkg,entries:[entry('info',[profile])]})[0].blocks.flatMap(b=>b.rows);
  const visible=new Map(rows(row).map(r=>[r.Isian,r.Nilai]));
  for(const [label,value] of [['Nama','Badan fiktif'],['NPWP',wp],['Status WP','Aktif'],['Tanggal terdaftar','07-08-2021'],
    ['Tanggal pendirian','12-07-2019'],['Tahun buku','Januari–Desember'],['Mata uang pembukuan','Rupiah'],
    ['Jumlah pegawai menurut data usaha',0],['Modal dasar','Rp0']])assert.equal(visible.get(label),value,label);
  assert.equal(visible.has('Tanggal aktivasi'),false);
  assert.equal(Object.hasOwn(row,'UniqueIdentificationNumber'),false);
  assert.ok(!rows({...row,'Nomor Pokok Wajib Pajak':'0000000000000072'}).some(r=>r.Nilai==='Badan fiktif'));
  assert.ok(!rows({...row,'Nomor Pokok Wajib Pajak':'0000000000000072',GeneralInformation:{UniqueIdentificationNumber:wp,Name:'Badan fiktif'}})
    .some(r=>r.Nilai==='Badan fiktif'));
});
test('profile calendars distinguish missing data, amendments, other years, active payments and the adjusted filing deadline',()=>{
  const normal={ReturnSheetTypeCode:'VAT_VATR',TaxPeriodCode:'01012025',ReturnSheetModel:'Normal',ReturnDate:'2025-03-03',ExpectedReturnDate:'2025-03-01'};
  const amend={...normal,TaxPeriodCode:'02022025',ReturnSheetModel:'Amendment 001'},other={...normal,TaxPeriodCode:'01012024'};
  const pay={AccountingTypeCode:'Payment',IsCancelled:false,PeriodCode:'01012025',RevenueCode:'411211'};
  const result=filingCalendar([normal,amend,other],[pay],range);
  assert.equal(result.length,1);const row=result[0].rows[0];assert.equal(row.Jan,'Tepat, ada setoran');assert.equal(row.Feb,'Hanya pembetulan');assert.equal(row.Mar,null);
  const unpaid=filingCalendar([normal],[{...pay,IsCancelled:true}],range)[0].rows[0];
  assert.equal(unpaid.Jan,'Tepat');assert.equal(unpaid.Feb,'Belum tercantum');
  const late={...normal,ReturnDate:'2025-03-04'};
  const notices=['NoticeOfTaxCollection','TaxReturn'].map(ReferenceType=>({...pay,AccountingTypeCode:'TaxNotice',ReferenceNumber:ReferenceType,ReferenceType}));
  const checked=lateFilings(pkg,[normal,late,amend,other],notices);
  assert.equal(checked.length,1);assert.equal(checked[0]['Terlambat (hari)'],1);
  assert.equal(checked[0]['Potensi denda pada pengujian (Rp)'],null);
  assert.equal(checked[0]['STP pada akun dan masa yang sama'],'NoticeOfTaxCollection');
});
test('identification and property tables keep string identifiers and show each source separately',()=>{
  const sections=profileSections({...pkg,entries:[entry('nomorlain',[{IdentificationNumber:'0012',ValidFrom:'2024-01-01',ValidTo:null}]),
    entry('dokumen',[{DocumentNumber:'0093',DocumentStatus:'APPROVED'}]),entry('pbb',[{TaxObjectNumber:'0051',PropertySize:0}])]});
  const blocks=sections.find(s=>s.id==='identitas').blocks;
  assert.equal(blocks.length,3);assert.equal(blocks[0].rows[0].Nomor,'0012');assert.equal(blocks[0].rows[0].Sampai,null);
  assert.equal(blocks[1].rows.length,0);assert.equal(blocks[2].rows[0]['Nomor dokumen'],'0093');
  assert.equal(blocks[2].rows[0].Status,'Disetujui');
  const property=sections.find(s=>s.id==='pbb').blocks[0].rows[0];assert.equal(property.NOP,'0051');assert.equal(property['Luas objek'],0);
});

test('profile separates a proved empty certificate register from a missing or partial source',()=>{
  const blocks=entries=>profileSections({...pkg,entries}).find(section=>section.id==='identitas').blocks;
  const certificate=entry('sertel',[]);
  Object.assign(certificate.cap,{lengkap:true,baris:0,total:0});
  Object.assign(certificate.pages[0].Payload,{TotalRecords:0});
  assert.equal(blocks([certificate])[1].empty,'Sumber mencatat 0 baris.');
  assert.equal(blocks([])[1].empty,'Berkas sumber belum tersedia di paket.');
  certificate.pages[0].IsSuccessful=false;
  assert.equal(blocks([certificate])[1].empty,'Kelengkapan data dari sumber ini belum terkonfirmasi.');
  const shownCertificate=entry('sertel',[{'Jenis Sertifikat':'Sertifikat fiktif','Berlaku dari':'2 Mei 2024',Status:'Expired'}]);
  const shownDocument=entry('dokumen',[{'NOMOR DOKUMEN':'0017','TANGGAL DOKUMEN':'3 Januari 2024','JUDUL DOKUMEN':'Surat uji','NOMOR KASUS':'0043'}]);
  const [,certs,docs]=blocks([shownCertificate,shownDocument]);
  assert.deepEqual(certs.rows[0],{'Jenis sertifikat':'Sertifikat fiktif','Berlaku dari':'02-05-2024',Status:'Kedaluwarsa','Berkas sumber':shownCertificate.path});
  assert.deepEqual(docs.rows[0],{Tanggal:'03-01-2024',Judul:'Surat uji','Nomor surat':'0017','Nomor kasus':'0043','Berkas sumber':shownDocument.path});
});

test('visible document dates are read as day, month and year in the register and timeline',()=>{
  const docs=entry('dokumen',[
    {'TANGGAL DOKUMEN':'03/01/2024','JUDUL DOKUMEN':'Surat uji'},
    {'TANGGAL DOKUMEN':'31/04/2024','JUDUL DOKUMEN':'Tanggal tidak sah'}
  ]);
  const sections=profileSections({...pkg,entries:[docs]});
  assert.deepEqual(sections.find(s=>s.id==='identitas').blocks[2].rows.map(r=>r.Tanggal),['03-01-2024',null]);
  assert.deepEqual(sections.find(s=>s.id==='waktu').rows.map(r=>[r.Tanggal,r.Keterangan,r['Berkas sumber']]),[
    ['2024-01-03','Surat uji',docs.path]
  ]);
});

test('registration display date and current group support PKP and registration timeline',()=>{
  const registration={'Jenis Pajak':'PPN','Kelompok pendaftaran':'Terdaftar untuk Jenis Pajak Berikut',
    'Tanggal Pendaftaran':'02-01-2025'};
  const location={'Jenis TKU':'Kantor Pusat','Tanggal Mulai':'03-01-2025','Tanggal Berakhir':''};
  const entries=[entry('jenispajak',[registration]),entry('alamat',[location])];
  const sections=profileSections({...pkg,entries});
  assert.equal(sections[0].cards.find(r=>r[0]==='Status PKP')[1],'PKP sejak 02-01-2025');
  assert.deepEqual(sections.find(s=>s.id==='waktu').rows.map(r=>[r.Tanggal,r.Keterangan,r['Berkas sumber']]),[
    ['2025-01-03','Kantor Pusat','profil/alamat.json'],['2025-01-02','PPN','profil/jenispajak.json']
  ]);
  registration['Tanggal Pencabutan Pendaftaran']='30-04-2025';
  assert.equal(profileSections({...pkg,entries})[0].cards.find(r=>r[0]==='Status PKP')[1],'Belum terkonfirmasi');
});
