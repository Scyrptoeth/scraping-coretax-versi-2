import {analysisGroups,overviewOptions} from './kka-document.js';
import {markEdit} from './team-work.js';
import {box,button,card,detail,el,field,select} from './ui.js';

function editField([key,label,kind],value,change,saved){
  if(kind==='choice')return select(overviewOptions,value||'show',v=>{change(key,v);saved();},label);
  const input=el(kind==='area'?'textarea':'input');
  if(kind!=='area')input.type=kind||'text';
  if(kind==='number')input.step='any';
  input.value=value??'';
  input.oninput=()=>change(key,input.value);
  input.onchange=saved;
  return field(label,input);
}

export function kkaEditor(work,update){
  const analysis=work.analysis;
  const panel=card('Isian petugas');
  const set=(key,value)=>{analysis[key]=value;update();};
  const audit=key=>markEdit(work,'analysis',key);
  for(const {title,fields,collection} of analysisGroups){
    const content=box('field-stack');
    const group=detail(title,content);
    if(!collection){
      for(const item of fields)content.append(editField(item,analysis[item[0]],set,()=>audit(item[0])));
    }else{
      const rows=box('paper-repeat-list');
      function renderRows(){
        rows.replaceChildren();
        const current=analysis[collection]||[];
        if(!current.length)rows.append(el('p','Belum ada baris.','hint'));
        current.forEach((row,index)=>{
          const group=el('fieldset',null,'paper-repeat-row field-stack');
          group.append(el('legend','Baris '+(index+1)));
          const setCell=(key,value)=>{row[key]=value;update();};
          for(const item of fields)group.append(editField(item,row[item[0]],setCell,()=>audit(collection)));
          group.append(button('Hapus baris '+(index+1),()=>{
            set(collection,current.filter(r=>r!==row));audit(collection);renderRows();add.focus();
          }));
          rows.append(group);
        });
      }
      const add=button('Tambah baris',()=>{
        set(collection,[...(analysis[collection]||[]),{}]);audit(collection);renderRows();
        rows.lastElementChild?.querySelector('input,textarea')?.focus();
      });
      content.append(rows,add);renderRows();
    }
    panel.append(group);
  }
  panel.querySelector('details').open=true;
  return panel;
}
