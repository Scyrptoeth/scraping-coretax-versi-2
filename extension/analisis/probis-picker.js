import {getProbisProfile,probisProfileGroups,probisProfileLabel} from './probis-profiles.js';
import {box,el,field,select} from './ui.js';

export function probisPicker({initial,matched,onSelect,openCatalog}) {
  const input=el('select'),query=el('input'),status=el('p',null,'hint');
  input.id='probis-profile';
  status.id='probis-profile-count';
  status.setAttribute('role','status');
  input.setAttribute('aria-describedby',status.id);
  query.type='search';
  query.placeholder='Misalnya 01262 atau perikanan';
  const editionField=select([['2025','KBLI 2025'],['2020','KBLI 2020']],
    initial.edition==='2020'?'2020':'2025',render,'Edisi KBLI dalam daftar');
  const edition=editionField.querySelector('select');
  let selected=initial,available=new Map();
  function render(){
    const groups=probisProfileGroups({edition:edition.value,query:query.value,matched,selected});
    available=new Map(groups.flatMap(([,profiles])=>profiles.map(profile=>[profile.id,profile])));
    const children=groups.map(([label,profiles])=>{
      const group=el('optgroup');
      group.label=label;
      for(const profile of profiles){
        const option=el('option',probisProfileLabel(profile));
        option.value=profile.id;
        group.append(option);
      }
      return group;
    });
    if(!available.has(selected.id)){
      const empty=el('option',available.size?'Pilih profil dari hasil pencarian':'Tidak ada profil yang cocok');
      empty.value='';
      empty.disabled=true;
      children.unshift(empty);
    }
    input.replaceChildren(...children);
    input.disabled=available.size===0;
    input.value=available.has(selected.id)?selected.id:'';
    status.textContent=available.size?available.size.toLocaleString('id-ID')+' profil dalam daftar':
      'Ubah kata kunci atau edisi KBLI untuk mencari lagi.';
  }
  function choose(profile){
    selected=profile;
    input.value=profile.id;
    onSelect(profile);
  }
  query.addEventListener('input',render);
  query.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||!available.size)return;
    event.preventDefault();
    const code=query.value.trim().toUpperCase();
    const exact=[...available.values()].find(profile=>profile.code===code&&
      (profile.edition===edition.value||profile.edition==='KLU Z'));
    if(exact)choose(exact);
    else if(available.size===1)choose(available.values().next().value);
    input.focus();
  });
  input.addEventListener('change',()=>{if(available.has(input.value))choose(available.get(input.value));});
  render();
  return {
    node:box('probis-picker',box('probis-picker-main',field('Profil kegiatan',input),openCatalog),
      box('probis-picker-filters',field('Cari profil',query),editionField,status)),
    show(id){
      const profile=getProbisProfile(id);
      if(!profile)return;
      query.value='';
      if(profile.edition==='2020'||profile.edition==='2025')edition.value=profile.edition;
      selected=profile;
      render();
      choose(profile);
      input.focus();
      input.scrollIntoView({block:'nearest'});
    }
  };
}
