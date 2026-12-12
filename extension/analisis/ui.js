import {createCsv,createXlsx} from '../archive/table.js';
import {compare, count, selectRows, serialize, worksheet} from './model.js';
import {displayTableValue,fieldLabel,sourceText,userMessage} from './display-fields.js';
import {outputFilename} from './preferences.js';

export function el(tag, content, classes) {
  const element = document.createElement(tag);
  if (content !== undefined && content !== null) element.textContent = content;
  if (classes) element.className = classes;
  return element;
}
export function box(cls, ...children) {
  const node = el('div',null,cls); node.append(...children.filter(Boolean)); return node;
}
export function button(text, action, cls='secondary') {
  const b = el('button',text,cls); b.type='button'; b.addEventListener('click',action); return b;
}
export function select(values, value, onchange, title) {
  const input = el('select');
  input.setAttribute('aria-label',title);
  for (const item of values) {
    const [key,text] = Array.isArray(item) ? item : [item,item];
    const option = el('option',text); option.value=key; input.append(option);
  }
  input.value=value; input.onchange=()=>onchange(input.value);
  const field=el('label',title,'label'); field.append(input); return field;
}
export function field(title, control) {const l=el('label',title,'field');l.append(control);return l;}
export function card(title, ...children) {
  return box('card',title ? el('h2',title) : null,...children);
}
export function detail(title,node) {
  const d=el('details'); d.append(el('summary',title),node);return d;
}
export function toggleSet(values, selected, action) {
  return box('chips',...values.map(([key,title])=>{
    const b=button(title,()=>action(key));b.setAttribute('aria-pressed',String(key===selected));return b;
  }));
}
export function download(blob,name) {
  const url=URL.createObjectURL(blob); const link=el('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
export function notice(message,error=false) {
  const n=document.getElementById('status');
  n.textContent=message?(error?userMessage(message):sourceText(message)):'';
  n.hidden=!message;n.className=error?'notice error':'notice';
}
export function showDialog(title,content) {
  const d=document.getElementById('dialog');document.getElementById('dialog-title').textContent=title;
  document.getElementById('dialog-body').replaceChildren(content); if(!d.open)d.showModal();return d;
}
export function exportSheets(sheets, filename, wp, contentsName) {
  const name=outputFilename(filename,'xlsx',wp);
  return createXlsx({sheets,contentsName}).then(blob=>download(blob,name)).catch(error=>notice('Excel gagal dibuat. '+error.message,true));
}
export function dataTable(rows, {name='Tabel',openRow,decorateRow,rowAction,printRows,summarize,compareText,filename='Tabel',
  empty='Tidak ada baris pada sumber ini.',formatNumber=count,incremental=false,csv=false,wp,
  hiddenColumns=[],displayHeading=fieldLabel,displayCell,renderCell}={}) {
  const root=box('table-panel');
  if (!rows.length) {root.append(el('p',empty,'hint'));return root;}
  const tableName=sourceText(name);
  const search=el('input');search.type='search';search.placeholder='Cari di tabel';
  search.setAttribute('aria-label','Cari di tabel '+tableName);
  const area=box('scroll');area.tabIndex=0;area.setAttribute('role','region');area.setAttribute('aria-label','Area gulir '+tableName);
  const pager=box('pager');const pageSize=incremental?200:50;
  const summaryNotes=summarize?el('p',null,'hint table-summary-notes'):null;
  const originals=new WeakMap(),projections=new WeakMap();
  const hidden=new Set(hiddenColumns),headingsByKey=new Map(),usedHeadings=new Set();
  for(const row of rows)for(const key of Object.keys(row)){
    if(hidden.has(key)||headingsByKey.has(key))continue;
    const base=displayHeading(key)??fieldLabel(key);
    let title=base,number=1;
    while(usedHeadings.has(title))title=base+' ('+(++number)+')';
    headingsByKey.set(key,title);usedHeadings.add(title);
  }
  function project(row){
    if(projections.has(row))return projections.get(row);
    const cells=Object.fromEntries(Object.entries(row).filter(([key])=>!hidden.has(key)).map(([key,value])=>{
      const caption=displayCell?.(key,value,row);
      return [key,caption===undefined?displayTableValue(key,value):caption];
    }));
    projections.set(row,cells);originals.set(cells,row);return cells;
  }
  let index=0,order={key:'',dir:1,compareText},visible=rows,displayed;
  function filteredOriginals(){
    if(!search.value.trim()&&!order.key)return rows;
    displayed??=rows.map(project);
    return selectRows(displayed,search.value,order).map(row=>originals.get(row));
  }
  const tools=box('toolbar',search,button('Excel bagian ini',()=>exportSheets([{name,rows:worksheet(filteredOriginals())}],filename,wp)));
  if(printRows)tools.append(button('Cetak daftar ini (PDF)',()=>printRows(visible)));
  if(csv)tools.append(button('CSV',()=>{
    const values=worksheet(filteredOriginals());
    download(createCsv(values),outputFilename(filename,'csv',wp));
  }));
  root.append(tools,area,pager);
  if(summaryNotes)root.append(summaryNotes);
  function appendRows(body,from,to) {
    const fragment=document.createDocumentFragment();
    for(const original of visible.slice(from,to)){
      const tr=el('tr'),row=project(original);
      if(rowAction){const cell=el('td');cell.append(rowAction.control(original));tr.append(cell);}
      if(openRow){const cell=el('td');cell.append(button('Buka',()=>openRow(original)));tr.append(cell);}
      for(const key of headingsByKey.keys()){
        const td=el('td');const value=row[key];const txt=typeof value==='number'?formatNumber(value):(serialize(value)||'—');
        const control=renderCell?.(key,txt,original);
        if(control)td.append(control);
        else if(txt.length>60||txt.includes('\n'))td.append(el('span',txt,'table-value-text'));
        else td.textContent=txt;
        tr.append(td);
      }
      decorateRow?.(tr,original);
      fragment.append(tr);
    }
    body.append(fragment);
  }
  function appendSummary(table){
    const {values,notes}=summarize(visible);
    summaryNotes.textContent=notes.join(' ');
    summaryNotes.hidden=!notes.length;
    if(!values.size)return;
    const foot=el('tfoot',null,'table-summary'),label=el('tr'),amounts=el('tr');
    const title=el('th');
    title.append(el('span','Subtotal · '+count(visible.length)+' baris'));
    title.colSpan=headingsByKey.size+Number(Boolean(rowAction))+Number(Boolean(openRow));
    label.append(title);
    if(rowAction)amounts.append(el('td'));
    if(openRow)amounts.append(el('td'));
    for(const key of headingsByKey.keys())amounts.append(el('td',values.has(key)?formatNumber(values.get(key)):''));
    foot.append(label,amounts);table.append(foot);
  }
  function render() {
    visible=filteredOriginals();
    const last=Math.max(0,Math.ceil(visible.length/pageSize)-1);index=Math.min(index,last);
    const table=el('table');table.setAttribute('aria-label',tableName);const headings=el('tr');const head=el('thead');const body=el('tbody');
    if(rowAction)headings.append(el('th',rowAction.title));
    if(openRow)headings.append(el('th','Rincian'));
    for(const [key,title] of headingsByKey){
      const th=el('th');th.scope='col';th.setAttribute('aria-sort',order.key===key?(order.dir===1?'ascending':'descending'):'none');
      th.append(button(title+(order.key===key?(order.dir===1?' ↑':' ↓'):''),()=>{order={...order,key,dir:order.key===key?-order.dir:1};index=0;render();},''));headings.append(th);
    }
    head.append(headings);
    appendRows(body,index*pageSize,(index+1)*pageSize);
    table.append(head,body);
    if(summarize)appendSummary(table);
    area.replaceChildren(table);
    if(incremental){
      let shown=Math.min(pageSize,visible.length);
      const progress=el('small');progress.setAttribute('role','status');
      const more=button('Tampilkan 1.000 baris lagi',()=>{
        const end=Math.min(shown+1000,visible.length);
        appendRows(body,shown,end);shown=end;update();
      });
      const all=button('Tampilkan semua',async()=>{
        all.disabled=more.disabled=true;
        while(body.isConnected && shown<visible.length){
          const end=Math.min(shown+500,visible.length);appendRows(body,shown,end);shown=end;update();
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
      });
      function update(){progress.textContent=count(shown)+' dari '+count(visible.length)+' baris ditampilkan';more.hidden=shown>=visible.length;all.hidden=!csv||shown>=visible.length;}
      update();pager.replaceChildren(progress,more,all);return;
    }
    const prev=button('Sebelumnya',()=>{index--;render();});prev.disabled=index===0;
    const next=button('Berikutnya',()=>{index++;render();});next.disabled=index===last;
    pager.replaceChildren(prev,el('small',count(visible.length)+' baris · Halaman '+(index+1)+' dari '+(last+1)),next);
  }
  let timer;
  search.oninput=()=>{index=0;if(incremental){clearTimeout(timer);timer=setTimeout(render,150);}else render();};render();return root;
}
export function namedGroups(rows, key) {
  return [...new Set(rows.map(r=>r[key]).filter(Boolean))].sort(compare);
}
