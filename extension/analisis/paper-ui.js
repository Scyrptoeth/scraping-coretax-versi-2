import {displayTableValue,referenceText,sourceText} from './display-fields.js';
import {count} from './model.js';
import {sptFieldLabel} from './spt-forms.js';
import {box,el} from './ui.js';

export function paperLayout(aside,body){
  aside.classList.add('work-aside');
  body.classList.add('work-body');
  return box('work-spread',aside,body);
}

export function buildPaperPreview(spec,{reader=true}={}){
  const paper=el('article',null,'paper-preview');
  const read=value=>reader?sourceText(String(value??'')):String(value??'');
  if(spec.coverLines?.length){
    paper.append(box('paper-letterhead',...spec.coverLines.map(line=>el('p',read(line)))));
  }
  paper.append(el('h2',spec.title));
  if(spec.summaryLines?.length){
    paper.append(box('paper-overview',el('h3','Ikhtisar'),...spec.summaryLines.map(line=>el('p',read(line)))));
  }
  for(const line of spec.paragraphs??[])paper.append(el('p',read(line)));
  let section=paper, current='';
  for(const part of spec.tables??[]){
    if(part.section&&part.section!==current){
      current=part.section;
      section=el('section');
      section.append(el('h3',read(current),'paper-section-title'));
      paper.append(section);
    }
    const table=el('table'), head=el('thead'), body=el('tbody');
    const viewport=box('paper-table',table);
    viewport.tabIndex=0;
    viewport.setAttribute('role','region');
    viewport.setAttribute('aria-label','Area gulir '+read(part.title));
    table.setAttribute('aria-label',read(part.title));
    table.append(head,body);
    for(const [index,cells] of part.rows.entries()){
      const row=el('tr');
      for(const [column,value] of cells.entries()){
        const heading=part.rows[0][column]||'';
        const columnReference=/^(?:Sumber|Berkas sumber|Rujukan|Keterangan)(?:\s|$)/i.test(heading);
        let cell=value;
        if(index&&reader){
          cell=columnReference&&typeof value==='string'?referenceText(value,sptFieldLabel):displayTableValue(heading,value);
        }
        const text=typeof cell==='number'?count(cell):index&&reader&&(cell==null||cell==='')?'—':read(cell);
        const node=el(index===0?'th':'td',text);
        if(index===0)node.scope='col';
        if(typeof value==='number')node.classList.add('paper-number');
        row.append(node);
      }
      (index===0?head:body).append(row);
    }
    section.append(el(section===paper?'h3':'h4',read(part.title),'paper-table-title'),viewport);
  }
  return paper;
}
