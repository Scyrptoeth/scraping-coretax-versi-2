import {count} from './model.js';
import {programTestStatuses,saveProgramTest} from './program-tests.js';
import {programForCode} from './testing-programs.js';
import {box,button,card,dataTable,el,field,notice,select,showDialog} from './ui.js';

function editProgramTest(state,work,program,test){
  const form=el('form'),status=select(programTestStatuses,test.status,update,'Status uji');
  const choice=status.querySelector('select'),reason=el('textarea'),proof=el('textarea');
  const reconciliation=['BT-01','BT-02'].includes(program.code);
  reason.value=test.reason;proof.value=test.proof;
  proof.placeholder='Contoh nomor DOK, halaman lampiran, atau nomor dokumen';
  function update(){
    reason.required=choice.value==='Tidak relevan';
    proof.required=choice.value==='Selesai';
  }
  update();
  const save=el('button','Simpan hasil uji');save.type='submit';
  const finish=message=>{
    document.getElementById('dialog').close();
    state.repaint();notice(message);
  };
  const message=el('p',null,'error');message.setAttribute('role','alert');
  form.onsubmit=event=>{
    event.preventDefault();
    try{saveProgramTest(work,program.code,{status:choice.value,reason:reason.value.trim(),proof:proof.value.trim()});}
    catch(error){message.textContent=error.message;return;}
    finish('Hasil uji tersimpan pada sesi ini. Unduh berkas kerja untuk membawanya ke sesi lain.');
  };
  const remove=()=>{
    showDialog('Keluarkan prosedur dari daftar uji?',box('stack',el('p',program.code+' · '+program.title),
      el('p','Status, alasan, dan rujukan bukti untuk prosedur ini akan dilepas dari daftar uji tahun aktif.'),
      box('toolbar',button('Kembali',()=>showDialog('Ubah hasil uji',form)),button('Keluarkan prosedur',()=>{
        saveProgramTest(work,program.code,null);finish('Prosedur dikeluarkan dari daftar uji.');
      }))));
  };
  form.append(box('stack',el('h3',program.code+' · '+program.title),el('p',program.check),
    el('p','Data yang diperlukan · '+program.data,'hint'),program.index?el('p','Indeks acuan · '+program.index,'hint'):null),
    box('formgrid',status,field('Alasan atau catatan uji',reason),field('Rujukan bukti',proof)),message,
    box('toolbar',save,reconciliation?button('Buka rekonsiliasi '+program.code,()=>{
      document.getElementById('dialog').close();
      state.go(...program.route);
    }):null,button('Keluarkan dari daftar',remove)));
  showDialog('Ubah hasil uji',form);
}

export function renderProgramTestList(target,state,work){
  const wp=state.pkg.manifest.wp;
  const picked=Object.entries(work.programTests||{}).filter(([,test])=>test!==null);
  const rows=picked.map(([code,test])=>{
    const program=programForCode(code);
    return {Kode:code,Prosedur:program.title,Tahap:program.stage,Status:test.status,Alasan:test.reason,'Rujukan bukti':test.proof};
  });
  const heading=el('h2','Daftar uji · '+state.year);heading.id='program-test-list-title';heading.tabIndex=-1;
  const summary=programTestStatuses.map(status=>status+' '+count(rows.filter(row=>row.Status===status).length)).join(' · ');
  const panel=card('',heading,el('p',[wp?.nama,wp?.npwp].filter(Boolean).join(' · ')),
    rows.length?el('p',summary,'hint'):null,
    box('toolbar',button('Pilih dari Program pengujian',()=>state.go('bantuan','program')),button('Kembali ke daftar indeks',()=>state.go('kerja','kkp'))),
    dataTable(rows,{wp,name:'Daftar uji KKP',filename:'Daftar-uji-'+state.year,
      empty:'Belum ada prosedur yang dipilih untuk WP dan tahun ini.',
      openRow:row=>editProgramTest(state,work,programForCode(row.Kode),work.programTests[row.Kode]),
      displayCell:(name,value)=>name==='Alasan'||name==='Rujukan bukti'?value:undefined}));
  target.append(panel);
}
