const roles=new Map([
  ['C_LC_DI','Direksi'],['direktur','Direksi'],['direksi','Direksi'],
  ['C_LC_CO','Komisaris'],['komisaris','Komisaris'],
  ['C_LC_OT','Pihak lain'],['pihak lain','Pihak lain'],['pihak terkait (wp)','Pihak terkait (WP)'],
  ['C_LC_XY','Wakil'],['wakil','Wakil']
]);
const jobs=new Map([
  ['C_LC_CO_CO','Komisaris'],['C_LC_CO_MC','Komisaris Utama'],['C_LC_DI_DI','Direktur'],
  ['C_LC_DI_MD','Direktur Utama'],['C_LC_XY_EM','Karyawan']
]);

export function relatedParty(row){
  const type=String(row.RelatedPersonType??row['Jenis Pihak Terkait']??row['Jenis Orang Terkait']??'').trim();
  const endField=['ValidTo','s.d.','Tanggal Berakhir'].find(key=>Object.hasOwn(row,key));
  return {
    type,role:roles.get(type)??roles.get(type.toLowerCase())??'',
    job:jobs.get(row.RelatedPersonSubType)??String(row['Sub Jenis Orang Terkait']??'').trim(),
    name:row.PersonName??row['Nama Pihak Terkait']??row['Nama PJ'],
    id:row.PersonNIKTIN??row['NPWP/NIK']??row['NIK / NPWP Orang'],
    from:row.ValidFrom??row['Berlaku dari']??row['Tanggal Mulai'],
    to:endField===undefined?undefined:row[endField]
  };
}
