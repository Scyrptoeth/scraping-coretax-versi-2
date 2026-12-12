import {helpGroups,helpTopics} from './help-topics.js';
import {buildHelpExample,helpExamples} from './help-demo.js';
import {renderTestingPrograms} from './testing-programs.js';
import {renderHelpRegulations} from './help-regulations.js';
import {programPlanOptions} from './work.js';
import {box,button,card,detail,download,el,field,notice} from './ui.js';

function words(value){
  return value.toLocaleLowerCase('id').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
const searchText=new Map(helpTopics.map(topic=>[topic.id,words([
  topic.title,topic.aliases,topic.intro,...(topic.steps||[]),...(topic.sections||[]).flatMap(section=>[section.title,section.text]),
  ...(topic.questions||[]).flat(),...(topic.shortcuts||[]).flat()
].filter(Boolean).join(' '))]));

function renderExamples(root,loadExample){
  const examples=box('help-examples'),actions=[];
  async function use(key,open){
    for(const action of actions)action.disabled=true;
    try{
      const file=await buildHelpExample(key);
      if(open)await loadExample(file);
      else download(file,file.name);
    }catch{notice('Paket latihan belum dapat dibuat. Coba buka kembali topik ini.',true);}
    finally{for(const action of actions)action.disabled=false;}
  }
  for(const example of helpExamples){
    const load=button('Buka contoh '+example.title,()=>use(example.key,true));
    const save=button('Unduh contoh '+example.title,()=>use(example.key,false));
    actions.push(load,save);
    examples.append(el('hr'),box('help-example',el('h3',example.title),el('p',example.description),box('toolbar',load,save)));
  }
  root.append(examples);
}

function articleContent(article,topic,state,loadExample){
  if(topic.intro)article.append(el('p',topic.intro,'help-intro'));
  if(topic.steps){
    const list=el('ol');
    for(const step of topic.steps)list.append(el('li',step));
    article.append(list);
  }
  for(const {title,text} of topic.sections||[])article.append(el('h3',title),el('p',text));
  if(topic.shortcuts){
    const shortcuts=el('dl',null,'help-shortcuts');
    for(const [key,text] of topic.shortcuts)shortcuts.append(el('dt',key),el('dd',text));
    article.append(shortcuts);
  }
  if(topic.questions){
    const questions=box('help-questions');
    for(const [question,answer] of topic.questions)questions.append(detail(question,el('p',answer)));
    article.append(questions);
  }
  if(topic.id==='demo')renderExamples(article,loadExample);
  if(topic.id==='tentang'){
    const version=globalThis.chrome?.runtime?.getManifest?.().version;
    if(version)article.append(el('p','Versi '+version));
  }
  if(topic.actions){
    const available=topic.actions.filter(([, , ,needsPackage])=>!needsPackage||state.pkg);
    if(available.length)article.append(box('toolbar',...available.map(([label,tab,section])=>button(label,()=>state.go(tab,section)))));
    if(available.length<topic.actions.length)article.append(el('p','Muat paket untuk membuka bagian yang memakai data WP.','hint'));
  }
}

export function renderHelp(root,state,{loadExample,focusTopic=false}={}){
  const topic=helpTopics.find(item=>item.id===state.section)||helpTopics[0];
  const search=el('input');search.type='search';search.value=state.helpQuery||'';search.placeholder='Contoh antrean, SPT, atau KKP';
  const topics=el('nav',null,'help-topics');topics.setAttribute('aria-label','Topik Bantuan');
  const result=el('p',null,'hint help-results');result.setAttribute('role','status');
  const aside=el('aside',null,'card help-aside');
  aside.append(field('Cari topik bantuan',search),result,topics);
  function renderTopics(){
    const terms=words(search.value).split(' ').filter(Boolean),groups=[];
    let matches=0;
    for(const group of helpGroups){
      const items=group.topics.filter(item=>terms.every(term=>searchText.get(item.id).includes(term)));
      if(!items.length)continue;
      matches+=items.length;
      const links=el('ul');
      for(const item of items){
        const a=el('a',item.title),row=el('li');
        a.href=item.id==='mulai'?'#/bantuan':'#/bantuan/'+item.id;
        if(item===topic)a.setAttribute('aria-current','page');
        row.append(a);links.append(row);
      }
      groups.push(box('help-topic-group',el('h3',group.title),links));
    }
    topics.replaceChildren(...groups);
    result.textContent=terms.length?(matches?matches+' topik ditemukan.':'Tidak ada topik yang cocok.'):'Pilih topik';
  }
  search.oninput=()=>{state.helpQuery=search.value;state.helpScroll=0;topics.scrollTop=0;renderTopics();};
  topics.onscroll=()=>{state.helpScroll=topics.scrollTop;};
  renderTopics();
  const heading=el('h2',topic.title);heading.id='help-topic-title';heading.tabIndex=-1;
  const content=el('article',null,'help-content');content.setAttribute('aria-labelledby',heading.id);
  if(topic.id==='program'||topic.id==='regulasi'){
    content.classList.add('help-tools');
    // The integrated tools own their headings and controls.
    if(topic.id==='program')renderTestingPrograms(content,{hasPackage:Boolean(state.pkg),plan:programPlanOptions(state)});
    else renderHelpRegulations(content,{go:state.go,repaint:state.repaint});
    const title=content.querySelector('h1,h2');
    if(title){title.id=heading.id;title.tabIndex=-1;}
  }else{
    const article=card('',heading);article.classList.add('help-article');
    articleContent(article,topic,state,loadExample);content.append(article);
  }
  const layout=box('help-layout',aside,content);
  root.append(box('help-page-title',el('h1','Bantuan')),layout);
  topics.scrollTop=state.helpScroll||0;
  const activeLink=topics.querySelector('[aria-current="page"]');
  if(activeLink){
    const link=activeLink.getBoundingClientRect(),list=topics.getBoundingClientRect();
    if(link.bottom>list.bottom)topics.scrollTop+=link.bottom-list.bottom;
    else if(link.top<list.top)topics.scrollTop+=link.top-list.top;
  }
  if(focusTopic){
    content.querySelector('#help-topic-title')?.focus({preventScroll:true});
    if(layout.getBoundingClientRect().top<64)layout.scrollIntoView({block:'start'});
  }
}
