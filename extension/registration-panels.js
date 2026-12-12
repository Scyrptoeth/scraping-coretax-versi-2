export const mainAddressPanel='Alamat';
export const businessAddressPanel='Tempat Kegiatan Usaha/Sub Unit';

export const taxStatusPanels=[
  ['Pending','Pendaftaran Tertunda'],
  ['Registered','Terdaftar untuk Jenis Pajak Berikut'],
  ['Rejected','Permohonan yang Ditolak untuk Jenis Pajak Berikut'],
  ['Withdrawn','Penarikan selama Proses Permintaan untuk Jenis Pajak Berikut'],
  ['Deregistered','Tidak Terdaftar untuk Jenis Pajak Berikut']
];

const panels={
  alamat:[mainAddressPanel,businessAddressPanel],
  jenispajak:taxStatusPanels.map(([,label])=>label)
};

export function registrationPanels(source){
  return Object.hasOwn(panels,source)?panels[source]:[];
}
