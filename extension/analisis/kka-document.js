import {count} from './model.js';

const legacyFields={crm:'Posisi dan variabel risiko CRM',visit:'Hasil kunjungan atau konfirmasi',
  response:'Tanggapan atas imbauan',collectability:'Pertimbangan ketertagihan',proposal:'Usulan dan alasan'};

export const analysisGroups=[
  {title:'Kop dan penandatangan',fields:[
    ['overview','Ikhtisar di awal dokumen','choice'],['office','Unit kerja'],['accountRepresentative','Account Representative'],
    ['place','Tempat penandatanganan'],['date','Tanggal KKA','date'],['sectionHeadUnit','Seksi'],
    ['sectionHead','Nama kepala seksi'],['sectionHeadNip','NIP kepala seksi'],
    ['preparerRole','Jabatan penyusun'],['preparer','Nama penyusun'],['preparerNip','NIP penyusun']]},
  {title:'Tabel 3 · Profil CRM',fields:[
    ['nationalRisk','Posisi risiko nasional'],['regionalRisk','Posisi risiko Kanwil'],
    ['officeRisk','Posisi risiko KPP'],['riskScore','Skor CRM'],['riskLevel','Kategori risiko'],
    ['crm',legacyFields.crm,'area']]},
  {title:'Tabel 4 · Variabel CRM',collection:'crmVariables',fields:[['risk','Risiko'],['value','Nilai data']]},
  {title:'Penelitian dan indikasi',fields:[
    ['research','Hasil penelitian tambahan','area'],['indications','Indikasi ketidakpatuhan tambahan','area'],
    ['visit',legacyFields.visit,'area'],['qualitative','Indikator kualitatif','area'],
    ['potentialNotes','Penjelasan atas potensi pokok','area']]},
  {title:'Kemampuan membayar dan ketertagihan',fields:[['collectability',legacyFields.collectability,'area']]},
  {title:'Tabel 6 · Imbauan dan konseling',fields:[['response',legacyFields.response,'area']]},
  {title:'Riwayat surat imbauan',collection:'counseling',fields:[
    ['number','Nomor surat'],['sent','Tanggal surat','date'],['response','Respons WP atau hasil konseling','area'],
    ['amount','Nilai pembetulan (Rp)','number']]},
  {title:'Usulan',fields:[['inspectionCode','Kode pemeriksaan'],['proposal',legacyFields.proposal,'area']]}
];

export const analysisFields=Object.fromEntries(analysisGroups.flatMap(({collection,title,fields})=>
  collection?[[collection,title]]:fields.map(([key,label])=>[key,label])));
export const overviewOptions=[['show','Tampilkan'],['hide','Sembunyikan']];
const repeatedFields=new Map(analysisGroups.filter(g=>g.collection).map(g=>[g.collection,g.fields]));

export function validAnalysisField(key,value){
  if(!Object.hasOwn(analysisFields,key))return false;
  if(key==='overview')return overviewOptions.some(([option])=>option===value);
  const schema=repeatedFields.get(key);
  if(!schema)return typeof value==='string';
  const keys=new Set(schema.map(([field])=>field));
  return Array.isArray(value)&&value.every(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
    Object.keys(row).every(field=>keys.has(field)&&typeof row[field]==='string')&&
    (!keys.has('amount')||!row.amount||Number.isFinite(Number(row.amount))));
}

const sections={
  profile:'I. Profil Wajib Pajak',
  research:'II.A. Penelitian awal',
  analysis:'II.B. Hasil analisis',
  proposal:'III. Usulan',
  signature:'Pengesahan',
  appendices:'Lampiran dan dasar angka'
};
const table=(title,rows,section)=>({title,rows,section});
const manual=(analysis,fields,header)=>[header,...fields.map(key=>[analysisFields[key],analysis[key]||null])];
function repeatRows(analysis,key){
  const fields=repeatedFields.get(key);
  return [fields.map(([,label])=>label),...(analysis[key]||[]).filter(row=>Object.values(row).some(v=>v.trim())).map(row=>
    fields.map(([field,,type])=>type==='number'&&row[field]?.trim()?Number(row[field]):row[field]||null))];
}

export function structureKkaDocument({pkg,year,analysis,role,tables,management,notes,principal,selected,verified,indicative}){
  const {profile,research,analysis:results,proposal,signature,appendices}=sections;
  const header=['Isian','Nilai'];
  const additions=[
    table('Penugasan dan unit kerja',manual(analysis,['office','accountRepresentative','sectionHeadUnit'],header),profile),
    table('Tabel 3. Posisi Risiko CRM',manual(analysis,['nationalRisk','regionalRisk','officeRisk','riskScore','riskLevel','crm'],header),research),
    table('Tabel 4. Variabel CRM',repeatRows(analysis,'crmVariables'),research),
    table('Hasil penelitian dan konfirmasi',manual(analysis,['research','indications','visit','qualitative'],header),research),
    table('Catatan analisis',manual(analysis,['potentialNotes','collectability','response'],header),results),
    table('Tabel 6. Riwayat Imbauan dan Konseling',repeatRows(analysis,'counseling'),results),
    table('Kode dan usulan pemeriksaan',manual(analysis,['inspectionCode','proposal'],header),proposal),
    table('Penyusun dan penelaah',[
      ['Isian','Penyusun','Kepala seksi'],
      ['Nama',analysis.preparer||null,analysis.sectionHead||null],
      ['NIP',analysis.preparerNip||null,analysis.sectionHeadNip||null],
      ['Jabatan atau seksi',analysis.preparerRole||(role==='AR'?'Account Representative':role),analysis.sectionHeadUnit||null],
      ['Tempat',analysis.place||null,null],['Tanggal',analysis.date||null,null]
    ],signature)
  ];
  const sectionFor=title=>{
    if(/^(?:I\.|L-1 |L-2[b-c]|L-3[a-b])/.test(title))return profile;
    if(/^(?:II\.|L-4[a-b]|L-5 |L-10 )/.test(title))return research;
    if(/^(?:Tabel [45]\b|L-6 |L-7 |L-11 )/.test(title))return results;
    if(/^III\./.test(title))return proposal;
    return appendices;
  };
  const grouped=[...tables.filter(t=>!/^II\. Kriteria|^III\. Usulan/.test(t.title))
    .map(t=>({...t,section:sectionFor(t.title)})),...additions];
  if(notes.length)grouped.push(table('Cara membaca dasar angka',[['Keterangan'],...notes.map(note=>[note])],appendices));
  if(management){
    const start=management.rows.findIndex(row=>row[0]==='Peran');
    const rows=start>=0?management.rows.slice(start).filter(row=>row.length>1):[['Keterangan'],[management.rows.findLast(row=>row.length===1)?.[0]]];
    grouped.splice(2,0,table('Pengurus dan pihak terkait yang tercatat',rows,profile));
  }
  const coverLines=['Kertas kerja pengawasan dan analisis',analysis.office].filter(Boolean);
  const identity=pkg.manifest.wp||{};
  const collectability=tables.find(t=>t.title==='L-11 Ketertagihan')?.rows.find(row=>row[0]==='Indikasi dari data paket')?.[1];
  const summaryLines=analysis.overview==='hide'?[]:[
    [identity.nama,identity.npwp,'Tahun Pajak '+year].filter(Boolean).join(' · '),
    principal===null?'Pokok pajak belum dapat dihitung dari data yang tersedia.':'Pokok terisi dalam lingkup ini Rp'+count(principal)+'.',
    selected.length+' butir disertakan · '+verified.length+' berbukti · '+indicative.length+' indikatif.',
    ...(collectability?['Indikasi ketertagihan · '+collectability+'.']:[]),
    analysis.proposal?'Usulan · '+analysis.proposal:'Usulan dapat diisi setelah penelaahan.'
  ];
  return {coverLines,summaryLines,additionalSheets:additions.map(({title,rows})=>({name:title,rows})),
    tables:Object.values(sections).flatMap(section=>grouped.filter(t=>t.section===section))};
}
