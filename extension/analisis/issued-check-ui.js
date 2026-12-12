import {count,worksheet} from './model.js';
import {addProgramTest} from './program-tests.js';
import {sourceResponse} from './read-tables.js';
import {sourceLabel} from './display-fields.js';
import {box,button,card,dataTable,el,exportSheets,select,showDialog} from './ui.js';

export function renderIssuedCheck(target,state,work,report){
  const {pkg,year}=state,wp=pkg.manifest.wp;
  const {code,title,description,groups,origins,coverage,dimension}=report;
  const {column,label,all,groupLabel,missing='Belum tersedia'}=dimension;
  const summaryName='Ringkasan '+code;
  const detailName='Rincian '+code;
  const heading=el('h2',title);
  heading.id=code.toLowerCase().replace('-','')+'-title';heading.tabIndex=-1;
  const panel=card('',heading,el('p',description));
  target.append(panel);
  if(!groups.length){
    panel.append(el('p','Bukti potong terbitan untuk tahun ini belum tersedia dalam paket.','hint'));
    return;
  }

  const filtered=box('stack'),summary=el('p',null,'hint');
  summary.setAttribute('role','status');
  const byRow=new Map(groups.map(group=>[group.summary,group]));
  const entries=new Map(pkg.entries.map(entry=>[entry.path,entry]));
  let month='',chosen='';
  const options=(key,all)=>[['',all],...[...new Set(groups.map(g=>g.summary[key]))].map(value=>[String(value),value??missing])];
  const byMonth=select(options('Masa','Semua masa'),month,value=>{month=value;render();},'Masa pajak');
  const byGroup=select(options(column,all),chosen,value=>{chosen=value;render();},label);
  panel.append(box('toolbar',byMonth,byGroup,button('Excel rekonsiliasi '+code,()=>{
    const selection=selected();
    return exportSheets([
      {name:summaryName,rows:worksheet(selection.map(group=>group.summary))},
      {name:detailName,rows:worksheet(selection.flatMap(group=>group.details))}
    ],'Rekonsiliasi-'+code+'-'+year,wp);
  })),summary,filtered);

  function selected(){
    return groups.filter(({summary:row})=>(!month||row.Masa===month)&&(!chosen||String(row[column])===chosen));
  }
  function render(){
    const selection=selected();
    summary.textContent=count(selection.length)+' kelompok masa dan '+groupLabel;
    filtered.replaceChildren(dataTable(selection.map(group=>group.summary),{wp,name:summaryName,filename:'Ringkasan-'+code+'-'+year,
      hiddenColumns:origins,openRow:openGroup}));
  }
  function openGroup(row){
    const {details}=byRow.get(row);
    const refs=origins.flatMap(key=>{
      const paths=[...new Set(String(row[key]??'').split('\n'))].filter(path=>entries.has(path));
      return paths.map(path=>({path,label:'Buka sumber '+key.toLowerCase()+(paths.length>1?' · '+sourceLabel(path):'')}));
    });
    const group=row.Masa+' · '+(row[column]??missing);
    const body=box('stack',el('h3',group),el('p',row.Hasil),
      el('p',coverage.map(([key,label])=>label+' · '+row[key]).join(' | '),'hint'),report.context?.(row));
    const list=box('toolbar');
    const go=()=>{
      document.getElementById('dialog').close();
      state.go('kerja','daftar-uji');
    };
    if(work.programTests?.[code])list.append(button('Buka '+code+' di Daftar uji KKP',go));
    else if(refs.length)list.append(button('Tambahkan '+code+' ke Daftar uji KKP',()=>{
      const reason=group+' · '+row.Hasil;
      const proof=[...new Set(refs.map(ref=>ref.path))].join('\n');
      addProgramTest(work,code,{reason,proof});
      go();
    }));
    body.append(list,dataTable(details,{wp,name:'Rincian bukti '+code,filename:'Rincian-'+code+'-'+row.Masa+'-'+(row[column]??missing),
      empty:'Belum ada baris yang dapat ditampilkan untuk kelompok ini.'}));
    for(const {path,label} of refs)body.append(sourceResponse(entries.get(path),label,wp));
    showDialog(detailName,body);
  }
  render();
}
