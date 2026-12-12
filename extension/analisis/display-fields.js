import {ledgerTransactionLabels,ledgerTypeLabels} from './ledger-table.js';
import {relatedParty} from './related-party.js';
import {withholdingPartName} from './withholding-forms.js';

// Presentation only. Source identifiers remain available in the original response.
const labels={
  GeneralInformation:'Identitas wajib pajak',GeneralInformatioinData:'Identitas wajib pajak',TaxpayerIdentity:'Identitas',
  MainFormData:'Induk',TaxableIncome:'Penghasilan kena pajak',IncomeTaxInAYear:'PPh terutang setahun',
  NetIncomeBeforeTax:'Laba sebelum pajak',Assets:'Aset',LiabilitiesAndEquity:'Liabilitas dan ekuitas',
  TaxpayerEconomic:'Kegiatan usaha',TaxpayerEconomicData:'Kegiatan usaha',MainAddress:'Alamat utama',MainAddressDatas:'Rincian alamat utama',
  MainEconomicCode:'Kegiatan usaha utama',MainBankAccount:'Rekening utama',ExecutiveOfficer:'Pengurus',
  TaxpayerFinancialInformationReporter:'Pelaporan informasi keuangan',ListActiveTaxpayerFlag:'Penanda aktif',Parties:'Pihak terkait',
  ContactData:'Kontak',RecordId:'ID rekaman',RecordID:'ID rekaman',RelatedRecordId:'ID rekaman terkait',AggregateIdentifier:'ID kelompok rekaman',
  AggregateVersion:'Versi rekaman',UniqueIdentificationNumber:'Nomor identitas wajib pajak',TaxpayerAggregateIdentifier:'ID internal wajib pajak',
  Name:'Nama',TaxpayerName:'Nama wajib pajak',TradingName:'Nama dagang',TaxpayerType:'Jenis wajib pajak',TaxpayerStatus:'Status wajib pajak',
  TaxpayerCategory:'Kategori wajib pajak',LegalStatus:'Bentuk hukum',MainActivity:'Kegiatan utama',Nationality:'Kewarganegaraan',
  PreferredLanguage:'Bahasa pilihan',TaxRegion:'Kantor wilayah',TaxOffice:'Kantor pelayanan pajak',TaxOfficeCode:'Kode KPP',
  IsSelectable:'Dapat dipilih',IsUnderEnforcement:'Dalam tindakan penegakan hukum',SupervisionCode:'Kode pengawasan',SupervisorySection:'Seksi pengawasan',
  RegistrationDate:'Tanggal terdaftar',ActivationDate:'Tanggal aktivasi',LastUpdatedDate:'Terakhir diperbarui',ValidFrom:'Berlaku sejak',ValidTo:'Berlaku sampai',
  AddressDetail:'Rincian alamat',FullAddress:'Alamat lengkap',City:'Kota atau kabupaten',District:'Kecamatan',SubDistrict:'Kelurahan atau desa',
  Province:'Provinsi',Country:'Negara',CountryOfOrigin:'Negara asal',PostalCode:'Kode pos',CountryCode:'Kode negara',PassportNumber:'Nomor paspor',
  TaxIdentificationNumberOrigin:'Nomor identitas pajak asal',IdentificationNumber:'Nomor identitas',IdentificationNumberType:'Jenis identitas',
  BankAccountNumber:'Nomor rekening',BankCode:'Kode bank',BankAccType:'Jenis rekening',IsMainBankAccount:'Rekening utama',Email:'Email',PhoneNumber:'Nomor telepon',
  TIN:'NPWP',TaxpayerTIN:'NPWP wajib pajak',TaxIdentificationNumber:'Nomor identitas pajak',BranchId:'Identitas cabang',
  PersonName:'Nama pihak terkait',PersonNIKTIN:'NIK atau NPWP pihak terkait',PersonRole:'Jabatan',RelatedPersonType:'Jenis pihak terkait',
  Percentage:'Persentase',TaxObjectNumber:'Nomor objek pajak',TaxObjectName:'Nama objek pajak',PropertyTypeCode:'Jenis objek',PropertySize:'Luas objek',
  LandArea:'Luas tanah',BuildingArea:'Luas bangunan',
  TaxPeriodCode:'Masa pajak',PeriodCode:'Masa pajak',TaxPeriod:'Masa pajak',TaxYear:'Tahun pajak',FiscalYear:'Tahun pajak',
  ReturnSheetTypeCode:'Jenis SPT',ReturnSheetStatusCode:'Status pelaporan',ReturnSheetModel:'Model SPT',ReturnSheetVersionCode:'Versi SPT',
  ChannelCode:'Saluran pelaporan',ExpectedReturnDate:'Batas pelaporan',ReturnDate:'Tanggal lapor',ReceiptDate:'Tanggal diterima',
  BpsNo:'Nomor bukti penerimaan',DocumentReceiptNumber:'Nomor penerimaan dokumen',DocumentTitle:'Judul dokumen',DocumentTypeName:'Jenis dokumen',
  DocumentTypeCode:'Kode jenis dokumen',DocumentStatus:'Status dokumen',DocumentNumber:'Nomor dokumen',DocumentDate:'Tanggal dokumen',FileName:'Nama berkas',
  CreationDate:'Tanggal dibuat',Description:'Uraian',Remarks:'Keterangan',Notes:'Catatan',Status:'Status',Index:'Urutan',Action:'Tindakan',
  GroupType:'Kelompok',CodeOfAsset:'Kode harta',GroupAssetType:'Jenis harta',MonthYearAcquisition:'Bulan dan tahun perolehan',AcquisitionPrice:'Harga perolehan',
  RemainingBeginningValue:'Nilai buku awal tahun',MethodCommercial:'Metode komersial',MethodFiscal:'Metode fiskal',FiscalYearValue:'Nilai penyusutan fiskal tahun ini',
  TaxBase:'Dasar pengenaan pajak',OtherTaxBase:'DPP nilai lain',IncomeTax:'PPh',TaxBaseUsd:'Dasar pengenaan pajak (USD)',IncomeTaxUsd:'PPh (USD)',
  TaxRate:'Tarif pajak',VAT:'PPN',STLG:'PPnBM',PPnBM:'PPnBM',SellingPrice:'Harga jual',GrossIncome:'Penghasilan bruto',TaxArticle:'Pasal pajak',
  DocumentNumberByBuyerInfor:'Nomor dokumen dari pembeli',TaxInvoiceCode:'Kode faktur pajak',TransactionCode:'Kode transaksi',SP2DNumber:'Nomor SP2D',
  InvoiceRecordId:'ID rekaman faktur',TableSource:'Asal data',TaxObject:'Objek pajak',TaxObjectCode:'Kode objek pajak',PlaceOfBusinessID:'Identitas tempat usaha',
  WithholdingSlipsNumber:'Nomor bukti potong',WithholdingSlipsDate:'Tanggal bukti potong',WithholdingNumber:'Nomor pemotongan',WithholdingDate:'Tanggal pemotongan',
  TaxCertificate:'Surat keterangan pajak',TaxCertificateCode:'Kode surat keterangan pajak',TaxObjectReferenceCode:'Kode rujukan objek pajak',
  WithholdingSlipsStatus:'Status bukti potong',WitholderTin:'NPWP pemotong',WitholderName:'Nama pemotong',WitholderTinName:'Identitas pemotong',
  EmployeeName:'Nama pegawai',EmployeeTin:'NPWP pegawai',EmployeeTinName:'Identitas pegawai',IsReportedToTaxReturn:'Sudah dilaporkan dalam SPT',
  IncomePeriod:'Masa penghasilan',IncomePeriodStart:'Awal masa penghasilan',IncomePeriodEnd:'Akhir masa penghasilan',PaymentMethod:'Cara pembayaran',
  Balance:'Saldo',Debit:'Debit',Credit:'Kredit',DebitLeft:'Sisa debit',CreditLeft:'Sisa kredit',Key:'Kelompok saldo',Amount:'Jumlah',AmountLeft:'Sisa jumlah',
  TransactionDate:'Tanggal transaksi',PostingDate:'Tanggal pembukuan',PaymentDueDate:'Tanggal jatuh tempo',IsCancelled:'Dibatalkan',CanBeUsed:'Dapat digunakan',
  CurrencyCode:'Mata uang',CurrencyAmount:'Jumlah dalam mata uang asal',ExchangeRate:'Kurs',PaymentCode:'Kode setoran',AccountCode:'Kode akun',
  TransactionNumber:'Nomor transaksi',RevenueCode:'Kode penerimaan',RevenueCodeDescription:'Uraian penerimaan',ReferenceNumber:'Nomor rujukan',ReferenceType:'Jenis rujukan',
  AccountingTypeCode:'Jenis pembukuan',AccountingTypeDetailCode:'Rincian pembukuan',OriginalReferenceDate:'Tanggal rujukan awal',OriginalReferenceNumber:'Nomor rujukan awal'
};
Object.assign(labels,{
  WithholdingslipsAggregateIdentifier:'ID bukti potong',WithholdingSlipsAggregateIdentifier:'ID bukti pemotongan',IncomeTaxStatus:'Status PPh',
  TransactionAggregateIdentifier:'ID transaksi',NotDisputedAmountLeft:'Sisa yang tidak disengketakan',AmountBoi:'Jumlah pada dasar kurs BOI',
  AmountBoiLeft:'Sisa pada dasar kurs BOI',CurrencyAmountLeft:'Sisa dalam mata uang asal',ExchangeRateBoi:'Kurs BOI',PostponedAmount:'Jumlah ditunda',
  ReferenceDocumentCode:'Kode dokumen rujukan',UnderInstallmentOrSuspension:'Dalam angsuran atau penundaan',ClosedInstallmentOrSuspension:'Angsuran atau penundaan selesai',
  UnderSppss:'Dalam proses SPPSS',UnderDistressWarrant:'Dalam proses surat paksa',UnderSeizure:'Dalam penyitaan',UnderDebtWriteOff:'Dalam proses penghapusan piutang',
  MaxInterestReached:'Batas bunga tercapai',HasNoticeOfInterest:'Ada pemberitahuan bunga',AccountingRuleCode:'Kode aturan pembukuan',
  TaxpayerAccountingDetails:'Rincian transaksi',TaxpayerOffice:'KPP wajib pajak',TaxpayerRegion:'Wilayah wajib pajak',IsUnderObjection:'Dalam proses keberatan',
  WasUnderObjection:'Pernah diajukan keberatan',IsLegallyBound:'Berkekuatan hukum',LegallyBindingDate:'Tanggal berkekuatan hukum',
  PostponedTransaction:'Transaksi ditunda',ObjectionWasRejected:'Keberatan ditolak',ObjectionWithdrawalWasAccepted:'Pencabutan keberatan diterima',
  IsUnderAppeal:'Dalam proses banding',WasUnderAppeal:'Pernah diajukan banding',IsUnderJudicialReview:'Dalam peninjauan kembali',WasUnderJudicialReview:'Pernah diajukan peninjauan kembali',
  TransactionType:'Jenis transaksi',RelatedToAudit:'Terkait pemeriksaan',HeaderRecordId:'ID transaksi induk',ReconciledRecordId:'ID transaksi pasangan',
  CurrencyCodeDefault:'Mata uang bawaan',HeaderExchangeRate:'Kurs transaksi induk',HeaderAccountingTypeCode:'Jenis pembukuan induk',HeaderAccountingTypeDetailCode:'Rincian pembukuan induk',
  TypeOfAddress:'Jenis alamat',AreaCode:'Kode wilayah',LocationIsRented:'Lokasi disewa',ActivityName:'Nama kegiatan',ActivityType:'Jenis kegiatan',
  EconomicCode:'Kode kegiatan usaha',PicNationality:'Kewarganegaraan penanggung jawab',PicNikTin:'NIK atau NPWP penanggung jawab',PicName:'Nama penanggung jawab',
  VatRefundRetailStore:'Toko pengembalian PPN',FreeTradeStore:'Toko perdagangan bebas',SpecialEconomicZone:'Kawasan ekonomi khusus',IsBondedStockpileZone:'Kawasan penimbunan berikat',
  VirtualOffice:'Kantor virtual',SupervisionName:'Unit pengawasan',CanBeSelect:'Dapat dipilih',Rt:'RT',Rw:'RW',Subdistrict:'Kelurahan atau desa',
  CaseAggregateIdentifier:'ID kasus',CaseNumber:'Nomor kasus',CaseSubProcessIdentifier:'ID tahapan kasus',IsDisabled:'Dinonaktifkan',CreationDatetime:'Waktu dibuat',CreationUser:'Pembuat',
  IsDownloaded:'Sudah diunduh',VersionNumber:'Nomor versi',BusinessProcessCreator:'Proses asal dokumen',DocumentClassification:'Klasifikasi dokumen',
  UnitCode:'Kode unit',UnitName:'Nama unit',WetSignNeeded:'Memerlukan tanda tangan basah',GenerateDocumentType:'Jenis dokumen yang dibuat',ApprovalType:'Jenis persetujuan',
  MinimumSignature:'Jumlah minimal tanda tangan',SignNeeded:'Memerlukan tanda tangan',DocumentOriginality:'Keaslian dokumen',IsBorrowed:'Sedang dipinjam',
  DocumentTypeConfigurationAggregateIdentifier:'ID pengaturan jenis dokumen',LanguageId:'Bahasa',LetterNumber:'Nomor surat',IsPhysicalAvailable:'Dokumen fisik tersedia',
  IsRelatedToPersonEntity:'Terkait orang atau badan',FileFormat:'Format berkas',TimesSigned:'Jumlah tanda tangan',IsPortal:'Dari portal',IsDeleted:'Dihapus',
  DocumentTypeConfigurationName:'Nama jenis dokumen',SignedProgressStatus:'Status penandatanganan',SignedReturnMessage:'Pesan hasil penandatanganan',
  UserAccessDocumentCode:'Kode akses dokumen',CreatedByNip18:'NIP pembuat',DocumentCaseStatus:'Status kasus dokumen',IsSuccessful:'Berhasil',
  ArchiveDate:'Tanggal arsip',TaxMonth:'Bulan pajak',NadineDocumentId:'ID dokumen NADINE',AssessmentType:'Jenis ketetapan',DocumentDescription:'Uraian dokumen',WetSigned:'Sudah ditandatangani basah',
  FlagType:'Jenis penanda',FlagValue:'Nilai penanda',ValidForTaxOfficer:'Berlaku untuk petugas pajak',AppointmentNumber:'Nomor penunjukan',AppointmentDate:'Tanggal penunjukan',TaxReturnType:'Jenis SPT',
  RequestedDate:'Tanggal permohonan',RejectedDate:'Tanggal penolakan',TransactionStartDate:'Tanggal mulai transaksi',DeregistrationDate:'Tanggal pencabutan registrasi',TaxStatusCode:'Status registrasi pajak',
  RelatedPersonRecordId:'ID pihak terkait',BusinessRoleType:'Peran dalam usaha',IsRelatedPerson:'Merupakan orang terkait',IsRelatedTaxPayer:'Merupakan wajib pajak terkait',IsExternalData:'Berasal dari sumber luar',RelatedPersonSubType:'Rincian jenis hubungan',
  SubSector:'Subsektor',Sector:'Sektor',BusinessPermitNumber:'Nomor izin usaha',BusinessPermitDate:'Tanggal izin usaha',ObjectPermitNumber:'Nomor izin objek',
  ObjectPermitDate:'Tanggal izin objek',PermittingAgency:'Pemberi izin',TaxObjectArea:'Luas objek pajak',ObjectAddress:'Alamat objek',GeometricData:'Data geometri',
  EarthType:'Jenis tanah',ActivityStatus:'Status kegiatan',SupervisionSectionCode:'Kode seksi pengawasan',RegistrationCaseNumber:'Nomor kasus pendaftaran',RegistrationCaseIdentifier:'ID kasus pendaftaran',Coordinate:'Koordinat',
  EnteredDate:'Tanggal perekaman',SubmitTimestamp:'Waktu penyampaian',TotalDeclaredAmount:'Jumlah yang dilaporkan',BpsSource:'Sumber bukti penerimaan',ReturnSheetNumber:'Nomor SPT',
  PrefillStatus:'Status pengisian awal',PrefillLastUpdated:'Pembaruan terakhir isian awal',PrefillStart:'Awal pengisian',PrefillEnd:'Akhir pengisian',IdentityUser:'Identitas pengguna',
  CreationDateEvent:'Tanggal pembuatan catatan',NameCore:'Nama pengguna Coretax',OfficerName:'Nama petugas',IsMigrated:'Hasil migrasi',IsLatest:'Versi terakhir',
  SubmitInProgressStatus:'Status proses penyampaian',ProofOfReceipt:'Bukti penerimaan',DocumentFormNumber:'Nomor formulir',DocumentFormAggregateIdentifier:'ID formulir',
  DocumentFormSignStatus:'Status tanda tangan formulir',BookkeepingPeriod:'Periode pembukuan',DocumentReceiptAggregateIdentifier:'ID bukti penerimaan',
  DateNoticeOfLateFilling:'Tanggal pemberitahuan keterlambatan',DateOfReceipt:'Tanggal penerimaan',Key:'Kelompok saldo',Detail:'Rincian',Version:'Versi',Address:'Alamat',
  CountryOfOrigin:'Negara asal',NumberOfStaff:'Jumlah pegawai',ForecastedAnnualTurnover:'Perkiraan peredaran bruto setahun',ForecastedAnnualProfit:'Perkiraan laba setahun'
});
Object.assign(labels,{
  CollectibleDate:'Tanggal dapat ditagih',ExpirationDate:'Tanggal kedaluwarsa',WorkingPaperRecordId:'ID kertas kerja',AssessmentCode:'Kode ketetapan',EwsCode:'Kode peringatan dini',
  InstallmentOrSuspensionCase:'Kasus angsuran atau penundaan',ReprimandLetterIssuanceDate:'Tanggal surat teguran',IssuedSppssDate:'Tanggal penerbitan SPPSS',SppssCase:'Kasus SPPSS',
  IssuedDistressWarrantDate:'Tanggal penerbitan surat paksa',IssuedDistressWarrantPresentationDate:'Tanggal pemberitahuan surat paksa',DistressWarrantCase:'Kasus surat paksa',
  SeizureOrderCase:'Kasus perintah sita',DebtWriteOffCase:'Kasus penghapusan piutang',PreviousReferenceNumber:'Nomor rujukan sebelumnya',
  TaxTypeLevel1:'Kelompok pajak tingkat 1',TaxTypeLevel2:'Kelompok pajak tingkat 2',TaxTypeLevel3:'Kelompok pajak tingkat 3',DisputeNumber:'Nomor sengketa',
  ExtraordinaryLegalActionReceiveDate:'Tanggal penerimaan upaya hukum luar biasa',LegallyBoundDate:'Tanggal berkekuatan hukum',IsRecommendation:'Merupakan rekomendasi',
  Reference:'Rujukan',NOTCIssued:'Pemberitahuan NOTC diterbitkan',
  LandLordNik:'NIK pemilik tempat',LandLordName:'Nama pemilik tempat',RentStartDate:'Mulai sewa',RentEndDate:'Akhir sewa',ActivityDescriptionByTaxpayer:'Uraian kegiatan menurut wajib pajak',
  EconomicCodeRemark:'Keterangan kode kegiatan',PicNik:'NIK penanggung jawab',PicTin:'NPWP penanggung jawab',PicRole:'Peran penanggung jawab',BondedStockpileZone:'Kawasan penimbunan berikat',
  DecreeNumberDateValidFrom:'Keputusan berlaku sejak',DecreeNumberDateValidTo:'Keputusan berlaku sampai',DecreeNumber:'Nomor keputusan',PlaceOfBusinessActivity:'Tempat kegiatan usaha',
  PlaceOfBusinessActivityEconomicCode:'Kode kegiatan di tempat usaha',NameOfPlaceOfBusinessActivity:'Nama tempat kegiatan usaha',SupervisionCodeGi:'Kode unit pengawasan',FullAddressDetail:'Alamat lengkap',IsVatAddress:'Alamat untuk PPN',
  DocumentTypeConfigurationId:'ID pengaturan jenis dokumen',FileExtensions:'Ekstensi berkas',NumberingFormat:'Format penomoran',RoomName:'Nama ruangan',RackNumber:'Nomor rak',SequenceNumber:'Nomor urut',
  ExternalIdentificationNumber:'Nomor identitas eksternal',DocumentSignees:'Penanda tangan dokumen',DocumentRecipientNIP:'NIP penerima dokumen',DocumentDrafterNIP:'NIP penyusun dokumen',
  DocumentViewerNIP:'NIP pembaca dokumen',DocumentApproverNIP:'NIP pemberi persetujuan',BlockNumber:'Nomor blok',PhysicalDocStatus:'Status dokumen fisik',ScannedDate:'Tanggal pemindaian',
  BusinessProcess:'Proses bisnis',TaxpayerUniqueIdentifier:'ID wajib pajak',UnitCodePhysicalLocation:'Kode unit penyimpanan',UnitPhysicalName:'Nama unit penyimpanan',PhysicalLocationAggregateIdentifier:'ID lokasi penyimpanan',
  UploadedByTaxpayerAggregateIdentifier:'ID wajib pajak pengunggah',IsWaterMark:'Memiliki tanda air',DocumentCategory:'Kategori dokumen',DocumentTemplateIdentifier:'ID templat dokumen',
  EsignatureType:'Jenis tanda tangan elektronik',ErrorMessage:'Pesan kesalahan',IsEws:'Terkait peringatan dini',MapRequestNumber:'Nomor permintaan MAP',
  DeregistrationRemark:'Keterangan pencabutan registrasi',DeregistrationRemarks:'Catatan pencabutan registrasi',RegistrationChangeReasonCode:'Kode alasan perubahan registrasi',
  BenefitialOwner:'Pemilik manfaat',PasporNumber:'Nomor paspor',TypeOfRelatedTaxpayer:'Jenis wajib pajak terkait',TypeOfCommisioner:'Jenis komisaris',TypeOfDirectors:'Jenis direksi',
  ClassificationOfShares:'Kelas saham',TypeOfShareholder:'Jenis pemegang saham',TinFromOriginCountry:'Nomor pajak di negara asal',NationalityOfShareholder:'Kewarganegaraan pemegang saham',
  ShareholderNationality:'Kewarganegaraan pemegang saham',LastName:'Nama belakang',IdNumber:'Nomor identitas',FirstName:'Nama depan',UndevidedInheritance:'Warisan belum terbagi',
  DeRegistrationDate:'Tanggal pencabutan registrasi',DeRegistrationCaseNumber:'Nomor kasus pencabutan registrasi',DeRegistrationCaseIdentifier:'ID kasus pencabutan registrasi',
  AssessmentDate:'Tanggal ketetapan',LetterAppendix:'Lampiran surat',RejectionReason:'Alasan penolakan',ProcessRequeststatus:'Status proses permohonan',RejectionNumber:'Nomor penolakan',
  RejectionNo:'Nomor penolakan',CanRecreate:'Dapat dibuat kembali',UserNamePortal:'Nama pengguna portal',NamePortal:'Nama di portal',UserNameCore:'Nama pengguna Coretax',OfficerID:'ID petugas',SignedBy:'Penanda tangan'
});
function processLabel(key){
  const m=/^(IsUnderExOfficioNonObjection|IsUnderNonObjection|WasUnderNonObjection|IsNonObjection|DecisionRejected)Art(?:ist)?(361[ABCD]|19Pbb|20Pbb|16KUP)(First|Second)?(RequestedDate|SubmissionExpired|RequestRejected)?$/.exec(key);
  if(!m)return '';
  const article=m[2].startsWith('361')?'Pasal 36 ayat (1) huruf '+m[2][3].toLowerCase():'Pasal '+m[2].replace(/Pbb$/,' PBB').replace(/KUP$/,' KUP');
  const stage={RequestedDate:'Tanggal permohonan',SubmissionExpired:'Batas pengajuan sudah lewat',RequestRejected:'Permohonan ditolak'}[m[4]]||
    {IsUnderExOfficioNonObjection:'Sedang diproses secara jabatan',IsUnderNonObjection:'Sedang diproses',WasUnderNonObjection:'Pernah diproses',IsNonObjection:'Status permohonan',DecisionRejected:'Keputusan penolakan'}[m[1]];
  return stage+' · '+article+({First:' · pertama',Second:' · kedua'}[m[3]]||'');
}
const formTypes={VAT_VATR:'SPT Masa PPN',VAT_VATTRNTEVATC:'SPT Masa PPN pemungut',ICT_WITR:'SPT Masa PPh Pasal 21/26',
  ICT_WTR:'SPT Masa PPh Unifikasi',ICT_RCITR:'SPT Tahunan PPh Badan',ICT_PITR:'SPT Tahunan PPh Orang Pribadi',LBT_LBTR:'SPT PBB'};
export const taxTypes={VAT_VAT:'PPN',ICT_WIT:'PPh Pasal 21/26',ICT_WT:'PPh Unifikasi',
  ICT_RCIT:'PPh Badan',ICT_PIT:'PPh Orang Pribadi',LBT_LBT:'PBB'};
const isTaxType=key=>key==='TaxTypeCode'||key==='TaxType'||/^(?:kode )?jenis pajak$/i.test(key);
const sourceColumns={'jenis spt':'ReturnSheetTypeCode','jenis surat pemberitahuan pajak':'ReturnSheetTypeCode',
  'status spt':'ReturnSheetStatusCode','model spt':'ReturnSheetModel','kanal':'ChannelCode','masa pajak':'TaxPeriodCode'};
const flagNames={IS_UNDER_AUDIT:'Dalam pemeriksaan',IS_UNDER_TAX_AMNESTY:'Mengikuti amnesti pajak',
  IS_UNDER_LBTAX_CLARIFICATION:'Dalam klarifikasi PBB',IS_UNDER_SUPERVISORY:'Dalam pengawasan',Djp_Online:'DJP Online',
  Email_Validation:'Validasi email',Phone_Validation:'Validasi telepon',Password_Validation:'Validasi kata sandi',PKP:'PKP'};
export const profileFlagLabel=value=>Object.hasOwn(flagNames,value)?flagNames[value]:'Penanda lain';
const enums={ReturnSheetTypeCode:formTypes,TaxReturnType:formTypes,FlagType:flagNames,ChannelCode:{TAXPAYER_PORTAL:'Portal Wajib Pajak'},
  ReturnSheetStatusCode:{SUBMITTED:'Dilaporkan',DRAFT:'Konsep'},TaxpayerType:{TA002:'Badan',TA001:'Orang pribadi'},
  TaxpayerStatus:{ACTIVE:'Aktif',INACTIVE:'Tidak aktif'},AccountingTypeCode:{Payment:'Pembayaran',Liability:'Kewajiban'},
  ReferenceType:{...formTypes,NoticeOfTaxCollection:'Surat tagihan pajak',TaxAssessment:'Surat ketetapan pajak',TaxReturn:'Surat pemberitahuan'},
  TransactionType:ledgerTransactionLabels,
  DocumentStatus:{APPROVED:'Disetujui',REJECTED:'Ditolak',DRAFT:'Konsep'},HeaderAccountingTypeCode:{Payment:'Pembayaran',Liability:'Kewajiban'},
  GroupType:{'Other Group':'Kelompok lainnya',Permanent:'Permanen','Non-permanent':'Tidak permanen'},
  MethodCommercial:{GL:'Garis lurus'},MethodFiscal:{GL:'Garis lurus'}};
const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const families={PPN:'PPN','PPN-PEMUNGUT':'PPN pemungut',BADAN:'PPh Badan',OP:'PPh Orang Pribadi',PPH2126:'PPh 21/26',UNIFIKASI:'PPh Unifikasi'};
const has=(o,k)=>Object.hasOwn(o,k);
export function fieldLabel(path){
  const text=String(path);
  const key=/^(?:\w+\.)+\w+$/.test(text)&&!(/^[A-Z]+\.\d+$/.test(text))?text.split('.').at(-1):text;
  if(isTaxType(key))return 'Jenis pajak';
  if(has(labels,key))return labels[key];
  const process=processLabel(key);if(process)return process;
  if(/^[a-z]+_[a-z_]+$/.test(key)||/[a-z][A-Z]/.test(key)||/^[A-Z][A-Z0-9_]{7,}$/.test(key))return 'Isian tambahan';
  return key||'Isian tambahan';
}
export function fieldValue(path,value){
  if(value==null||value==='')return value;
  const field=String(path).split('.').at(-1);
  const alias=field.toLowerCase();
  const key=has(sourceColumns,alias)?sourceColumns[alias]:field;
  if(typeof value==='boolean')return value?'Ya':'Tidak';
  if(typeof value==='object')return Array.isArray(value)?value.length+' entri':Object.keys(value).length+' isian';
  if(typeof value==='string'){
    if(key==='RelatedPersonType'&&/^C_[A-Z0-9_]+$/.test(value))return relatedParty({RelatedPersonType:value}).role||'Jenis pihak terkait belum dirinci';
    if(key==='RelatedPersonSubType'&&/^C_[A-Z0-9_]+$/.test(value))return relatedParty({RelatedPersonSubType:value}).job||'Jabatan belum dirinci';
    if(key==='IdentificationNumberType'&&/^EXTID_\d+$/.test(value))return 'Jenis identitas belum dirinci';
    if(key==='ReturnSheetVersionCode'&&has(formTypes,value))return 'Versi belum tercantum';
  }
  if(isTaxType(key)&&typeof value==='string'){
    if(has(taxTypes,value))return taxTypes[value];
    if(/^[A-Z\d]+_[A-Z_\d]+$/.test(value))return 'Uraian jenis pajak belum tersedia';
  }
  if(has(enums,key)&&has(enums[key],value))return enums[key][value];
  if(key==='GroupType'&&typeof value==='string'&&/^Group [1-4]$/.test(value))return 'Kelompok '+value.at(-1);
  if(key==='MonthYearAcquisition'&&typeof value==='string'){
    const match=/^(\d{4})-(0[1-9]|1[0-2])(?:-01(?:T00:00:00(?:\.0+)?(?:Z|\+07:00)?)?)?$/.exec(value);
    if(match)return months[Number(match[2])-1]+' '+match[1];
  }
  if(key==='ReturnSheetModel'&&typeof value==='string')return value.replace(/^(?:Amendment|Pembetulan)\s+0*(\d+)$/i,'Pembetulan $1');
  if(['PeriodCode','TaxPeriodCode','TaxPeriod'].includes(key)){
    const m=/^(0[1-9]|1[0-2])(0[1-9]|1[0-2])((?:19|20)\d{2})$/.exec(value);
    if(m)return months[+m[1]-1]+(m[2]!==m[1]?'–'+months[+m[2]-1]:'')+' '+m[3];
  }
  if(typeof value==='string'&&/(?:Date|DateTime|Datetime|Timestamp|ValidFrom|ValidTo)$/.test(key)){
    const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(.*))?$/.exec(value);
    if(/^000[01]-01-01(?:T00:00:00(?:\.0+)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(value))return 'Tanggal belum ditetapkan';
    if(m){
      const day=value.slice(0,10),date=new Date(day+'T00:00:00Z');
      if(Number.isFinite(date.getTime())&&date.toISOString().startsWith(day+'T')){
        const keepTime=m[4]&&(/(?:DateTime|Datetime|Timestamp)$/.test(key)||!/^00:00:00(?:\.0+)?(?:\+07:00)?$/.test(m[4]));
        const time=keepTime?' · '+m[4].replace(/Z$/,' UTC').replace(/([+-]\d{2}:\d{2})$/,' UTC$1'):'';
        return Number(m[3])+' '+months[+m[2]-1]+' '+m[1]+time;
      }
    }
  }
  if(has(enums,key)&&typeof value==='string'&&/^(?:[A-Z\d]+_[A-Z_\d]+|[A-Z][A-Z\d]{3,}|\w+[a-z][A-Z]\w*)$/.test(value))return 'Pilihan lain pada sumber';
  if(typeof value==='number'&&/(?:Year|Number|Code|NIK|TIN|Identifier)$/.test(key))return String(value);
  return value;
}
function dateOrder(text){
  const match=/^(?:(\d{1,2}) )?(\p{L}+)(?:–(\p{L}+))? (\d{4})(?: · (\d\d:\d\d:\d\d(?:\.\d+)?)(?: UTC([+-]\d\d:\d\d)?)?)?$/u.exec(text);
  if(!match)return null;
  const [,,first,last,year,time,zone]=match;
  const month=months.indexOf(first)+1;
  if(!month||last&&!months.includes(last))return null;
  const day=String(match[1]||'1').padStart(2,'0');
  const offset=zone||(text.endsWith(' UTC')?'Z':'+07:00');
  const stamp=Date.parse(year+'-'+String(month).padStart(2,'0')+'-'+day+'T'+(time||'00:00:00')+offset);
  return Number.isFinite(stamp)?stamp:null;
}
export function compareDisplayed(a,b){
  const left=dateOrder(a),right=dateOrder(b);
  return left!==null&&right!==null?left-right:undefined;
}
export function presentRows(rows,{label=fieldLabel,value=fieldValue,filledOnly=false}={}){
  const keys=new Set(),names=new Map(),used=new Set();
  for(const row of rows)for(const [key,v] of Object.entries(row))if(!filledOnly||v!=null&&v!==''&&(typeof v!=='object'||Object.keys(v).length))keys.add(key);
  for(const key of keys){
    const base=label(key);let n=1,name=base;
    while(used.has(name))name=base+' ('+(++n)+')';
    used.add(name);names.set(key,name);
  }
  return rows.map(row=>Object.fromEntries(Object.entries(row).filter(([k])=>names.has(k)).map(([k,v])=>[names.get(k),value(k,v)])));
}
export function attachmentLabel(type,part){
  const code=String(part).toLowerCase();
  const key=code.replace(/-total$/,'');
  const known=withholdingPartName(type,key);
  const namedCode=/^[a-z][0-9][a-z0-9-]{0,7}$/.test(key)||key==='c'&&['PPN','PPN-PEMUNGUT'].includes(type);
  const name=known?(/^lampiran/i.test(known)?known:'Lampiran '+known):
    (namedCode?'Lampiran '+key.toUpperCase():'Lampiran SPT');
  return code.endsWith('-total')?'Total '+name:name;
}
export function issuedWithholdingFile(path){
  const match=/^(?:data\/)?bukti-potong-terbit\/(\d{4}-(?:0[1-9]|1[0-2]))\/([a-z][a-z\d]{1,7})\.json$/i.exec(String(path||''));
  return match?{period:match[1],kind:match[2].toUpperCase()}:null;
}
const issuedRecipientLabels={EmployeeTin:'NPWP penerima penghasilan',EmployeeName:'Nama penerima penghasilan',
  EmployeeTinName:'Identitas penerima penghasilan'};
export function issuedWithholdingFieldLabel(key){
  return Object.hasOwn(issuedRecipientLabels,key)?issuedRecipientLabels[key]:fieldLabel(key);
}
export function sourceLabel(path){
  if(!path)return '';
  const raw=String(path);
  const m=/^(?:data\/)?spt\/([^/]+)\/(\d{4}(?:-\d{2})?)\/p(\d+)_[\w-]+(?:\/([\w-]+)\.json|$)/i.exec(raw);
  if(m){
    const [year,month]=m[2].split('-'),period=month&&months[+month-1]?months[+month-1]+' '+year:year;
    const caption=!m[4]?'Versi SPT':m[4].toLowerCase()==='induk'?'Induk SPT':attachmentLabel(m[1].toUpperCase(),m[4]);
    return [caption,families[m[1].toUpperCase()],period,Number(m[3])?'pembetulan '+Number(m[3]):'normal'].filter(Boolean).join(' · ');
  }
  if(!/\.(?:json|xml|html?|js|mjs)\b/i.test(raw))return raw;
  const p=raw.split(/\.(?:json|xml|html?|js|mjs)\b/i)[0].replace(/^data\//,'');
  if(/^bukubesar(?:-total)?\/\d{4}-(?:\d{2}|setahun)$/.test(p))return (p.startsWith('bukubesar-total')?'Total buku besar':'Buku besar')+' · '+p.split('/').pop();
  const issued=issuedWithholdingFile(p+'.json');
  if(issued){
    const [year,month]=issued.period.split('-');
    return 'Bukti potong terbit '+issued.kind+' · '+months[+month-1]+' '+year;
  }
  const slip=/^bukti-potong-lawan\/(\d{4})\/([a-z\d]{1,8})$/i.exec(p);
  if(slip)return 'Bukti potong '+slip[2].toUpperCase()+' · '+slip[1];
  const names={'profil/cari':'Pencarian identitas wajib pajak','profil/pencarian':'Pencarian identitas wajib pajak','profil/klu':'Klasifikasi lapangan usaha',
    'spt/daftar':'Daftar SPT dilaporkan','spt/daftar-arsip':'Daftar SPT diarsipkan','spt/belum-dilaporkan':'SPT belum dilaporkan',
    manifest:'Keterangan paket',payload:'Berkas sumber',response:'Berkas sumber',data:'Berkas sumber'};
  if(has(names,p))return names[p];
  const leaf=p.split('/').at(-1);
  if(!/^[a-z]{2,}(?:-[a-z]{2,})*$/.test(leaf))return 'Berkas sumber';
  const title=leaf.replace(/-/g,' ');return title.charAt(0).toUpperCase()+title.slice(1);
}

export function fieldPathLabel(value,label=fieldLabel){
  const text=String(value??'');
  const field=text.split('.').filter(part=>part&&!/^\d+$/.test(part)).at(-1);
  if(!field)return '';
  if(/^AC\d{4}$/.test(field))return 'Akun '+field;
  const caption=label(field);
  if(caption!==field)return caption;
  return /[._\[\]{}]/.test(text)?'Isian tambahan':caption;
}

function labelSourceReferences(value,label){
  if(typeof value!=='string')return value;
  return value.replace(/https?:\/\/[^\s,]+|((?:[\w-]+\/)+[\w.-]+\.(?:json|xml|html?|js|mjs)\b|\bmanifest\.json\b|\b(?:data\/)?spt\/[\w-]+\/\d{4}(?:-\d{2})?\/p\d+_[\w-]+(?![\w/-]))(?: · ((?:\w+\[\d+\]|\w+)(?:\.(?:\w+\[\d+\]|\w+))+\b))?/gi,
    (match,path,field)=>path?[sourceLabel(path),field&&label(field)].filter(Boolean).join(' · '):match);
}

export function sourceText(value){
  return labelSourceReferences(value,fieldPathLabel);
}

export function referenceText(value,label=fieldLabel){
  if(typeof value!=='string')return value;
  const describe=label===fieldLabel?fieldPathLabel:label;
  const field=token=>describe(token.replace(/\bbaris\[(\d+)\]/gi,'Baris $1'));
  return labelSourceReferences(value,field)
    .replace(/https?:\/\/[^\s,]+|\bTax Article\b|\b[A-Za-z]\w*(?:\[\d+\])?(?:\.[A-Za-z]\w*(?:\[\d+\])?)*(?!\w)/g,token=>{
      if(/^https?:\/\//i.test(token))return token;
      if(token==='Tax Article')return 'Pasal pajak';
      if(has(ledgerTypeLabels,token))return ledgerTypeLabels[token];
      return has(labels,token)||/[.\[]|[a-z][A-Z]/.test(token)?field(token):token;
    });
}

export function userMessage(error,fallback='Tindakan belum dapat diselesaikan. Coba lagi.'){
  const message=String(error?.message??error??'').trim();
  if(!message)return fallback;
  if(/\b(?:SyntaxError|TypeError|RangeError|ReferenceError|Unexpected (?:token|end)|JSON(?:\.parse)?|Failed to fetch|Cannot read properties|NetworkError|InvalidStateError|DataCloneError)\b/i.test(message)||
     /(?:^|\n)\s*at \S+|^\s*[\[{]/.test(message))return fallback;
  return sourceText(message);
}

export function displayTableValue(key,value){
  if(typeof value==='string'){
    if(/^\s*(?:\{\s*"[^"]+"\s*:|\[\s*\{)/.test(value))return 'Lihat rincian pada data sumber';
    if(/^(?:Letak isian|Isian)(?: pembilang| penyebut)?$/.test(key)){
      return value.replace(/\b\w+(?:\[\d+\])?(?:\.\w+(?:\[\d+\])?)+\b/g,field=>fieldPathLabel(field));
    }
    if(/^(?:Sumber|Asal data|Berkas sumber|Jejak sumber|Berkas tanggal lapor)$/i.test(key)&&/^[\w.-]+\.(?:json|xml|html?|js|mjs)$/i.test(value))return sourceLabel(value);
  }
  return sourceText(fieldValue(key,value));
}
