import { createDocx } from "../archive/document.js";
import { readXlsx } from "../archive/read-table.js";
import {outputFilename} from './preferences.js';
import {sourceText,userMessage} from './display-fields.js';
import {buildPaperPreview,paperLayout} from './paper-ui.js';
import {markEdit} from './team-work.js';
import { box, button, card, detail, download, el, exportSheets, field, notice, select, toggleSet } from "./ui.js";
import { allowedDrafts, blankFinding, draftFindings, draftOutput, draftSheets, draftTitles, importAnswers, missingDraftFields, newDraft, suggestQuestions, visibleFindings } from "./draft-model.js";

export function printOutput(spec) {
  const win = window.open("", "_blank", "popup,width=980,height=720");
  if (!win) { notice("Izinkan jendela cetak untuk membuat PDF.", true); return; }
  win.opener = null;
  win.document.documentElement.lang = "id";
  win.document.title = spec.title;
  win.document.body.append(buildPaperPreview(spec,{reader:true}));
  const run=()=>{
    win.addEventListener("afterprint", () => win.close(), {once:true});
    win.focus();
    win.print();
  };
  if(!win.document.defaultView){run();return;}
  const styles=["viewer.css","paper.css"].map(name=>new Promise(resolve=>{
    const link=win.document.createElement("link");
    link.rel="stylesheet";
    link.href=new URL(name,import.meta.url).href;
    link.onload=link.onerror=resolve;
    win.document.head.append(link);
  }));
  Promise.all(styles).then(run);
}
function safeName(value) { return String(value || "konsep").replace(/[^A-Za-z0-9_-]/g,"-").slice(0,60); }

function editorSection(title,children,open=false){
  const section=detail(title,box('field-stack',...children));
  section.open=open;
  return section;
}

export function renderDrafts(target, state, pkg, work, onSave) {
  const npwp=pkg.manifest.wp?.npwp || "", year=String(state.year ?? "");
  const allowed=allowedDrafts(state.role);
  if (!allowed.length) {
    target.append(card("Berita acara",el("p","Pilih peran AR atau Pemeriksa untuk menyiapkan konsep.")));
    return;
  }
  if (!Array.isArray(work.drafts)) work.drafts=[];
  const scope=() => work.drafts.filter(d=>d && d.npwp===npwp && d.year===year);
  const host=box("drafts"), save=()=>Promise.resolve(onSave?.()).catch(error=>notice(userMessage(error),true));
  const recordEdit=doc=>{markEdit(work,'drafts',doc.id);return save();};
  target.append(host);
  let type=allowed.includes(state.draftType)?state.draftType:allowed[0], active=state.draftId || "";
  function choose(doc) { active=doc.id;type=doc.type;state.draftId=active;state.draftType=type;paint(); }
  function add(source) { const doc=newDraft(type,pkg,year,source,work.rows,work.dispositions);work.drafts.push(doc);recordEdit(doc);choose(doc); }
  function paint() {
    const available=scope().filter(d=>d.type===type);
    const doc=available.find(d=>d.id===active) || available.at(-1);
    const tools=box("toolbar",toggleSet(allowed.map(item=>[item,item]),type,next=>{type=next;state.draftType=type;active="";paint();}),
      button(type+" baru",()=>add(null),""));
    if (available.length) {
      tools.append(select(available.map((d,i)=>[d.id,d.number || type+" "+(i+1)]), doc.id, id=>{active=id;state.draftId=id;paint();},"Pilih konsep"));
    }
    const letters=scope().filter(d=>d.type==="SP2DK");
    if (type==="BAP2DK" && letters.length) {
      tools.append(select([["","Pilih SP2DK"],...letters.map((d,i)=>[d.id,d.number || "SP2DK "+(i+1)])],"",id=>{
        const source=letters.find(d=>d.id===id);
        if(source)add(source);
      },"Buat dari SP2DK"));
    }
    const toolbar=card(draftTitles[type],tools);
    toolbar.classList.add('draft-controls');
    host.replaceChildren(toolbar);
    if(!doc) {host.append(el("p","Belum ada konsep "+type+" untuk WP dan tahun ini.","hint"));return;}
    const ready=el("section",null,"draft-readiness");
    ready.setAttribute("role","status");
    const preview=box("draft-preview");
    const monitoring=el("p",null,"hint");
    let exportButtons;
    const update=()=>{
      const missing=missingDraftFields(doc);
      ready.hidden=!missing.length;
      if(missing.length){
        const list=el("ul");
        for(const problem of missing)list.append(el("li",problem));
        ready.replaceChildren(el("strong","Lengkapi isian sebelum mengunduh konsep"),list);
      }
      for(const action of exportButtons)action.disabled=Boolean(missing.length);
      if(doc.servedDate&&doc.responseDue){
        const days=(Date.parse(doc.responseDue)-Date.parse(doc.servedDate))/86400000;
        monitoring.textContent=days<0?"Periksa kembali urutan tanggal.":"Jarak antara kedua tanggal "+days+" hari kalender.";
      }else monitoring.textContent="";
      preview.replaceChildren(buildPaperPreview(draftOutput(doc),{reader:true}));
    };
    function input(label, item, key, kind="text") {
      const node=el(kind==="area"?"textarea":"input");
      if (kind!=="area") node.type=kind;
      if(kind==="number")node.step="any";
      const original=item[key]??"";
      const displayed=key==="source"?sourceText(original):original;
      node.value=displayed;
      node.oninput=()=>{item[key]=key==="source"&&node.value===displayed?original:node.value;save();update();};
      node.onchange=()=>recordEdit(doc);
      return field(label,node);
    }
    const fileBase=type+"-"+safeName(doc.year)+"-"+safeName(doc.number);
    const word=async (variant="main")=>{
      const name=outputFilename(fileBase+(variant==="main"?"":"-"+variant),"docx",pkg.manifest.wp);
      try { download(await createDocx(draftOutput(doc,variant)),name); }
      catch(e) { notice("Word gagal dibuat. "+userMessage(e),true); }
    };
    exportButtons=[button("Unduh Word",()=>word(),""),button("Cetak / PDF",()=>printOutput(draftOutput(doc,"main"))),
      button("Unduh Excel",()=>exportSheets(draftSheets(doc),fileBase,pkg.manifest.wp))];
    const actions=box("toolbar",...exportButtons);
    if(type==="BAPK")actions.append(button("Surat panggilan (Word)",()=>word("invitation")),button("Naskah tanpa jawaban",()=>word("blank")));
    actions.append(button("Hapus konsep",()=>{
      if(!window.confirm("Hapus konsep "+type+" yang sedang dibuka?"))return;
      work.drafts=work.drafts.filter(d=>d.id!==doc.id);active="";recordEdit(doc);paint();
    }));
    toolbar.append(actions);
    if(type==="BAPK"){
      host.append(card("Isian konsep",box("row",input("Nomor",doc,"number"),input("Tanggal",doc,"date","date"),
        input("Unit kerja",doc,"office"),input("Petugas",doc,"officer"),input("Dasar penugasan",doc,"assignment"),
        input("Penerima",doc,"recipient"),input("Narahubung",doc,"contact")),box("row",input("Tempat",doc,"place"),
        input("Waktu pelaksanaan",doc,"time","datetime-local"),input("Peserta",doc,"participant"),input("Agenda",doc,"agenda")),
        input("Uraian",doc,"narrative","area"),input("Catatan hasil",doc,"conclusion","area"),
        box("row",input("Nomor surat panggilan",doc,"appointmentNumber"),input("Tanggal surat panggilan",doc,"appointmentDate","date"))));
    }
    if(type==="BAPK"){
      const questions=card("Pertanyaan dan jawaban"), file=el("input");file.type="file";file.accept=".xlsx";
      file.onchange=async()=>{
        if(!file.files.length)return;
        try{const n=importAnswers(doc,await readXlsx(file.files[0]));if(n)await recordEdit(doc);paint();notice(n+" jawaban terbaca dari Excel.");}
        catch(error){notice(userMessage(error,"Tidak dapat membaca jawaban dari berkas Excel. Periksa berkas yang dipilih."),true);}
      };
      questions.append(box("toolbar",button("Usulkan pertanyaan dari data",()=>{
        const n=suggestQuestions(doc,pkg,work.rows);if(n)recordEdit(doc);paint();notice(n+" usulan pertanyaan ditambahkan.");
      }),button("Tambah pertanyaan",()=>{
        doc.questions.push({id:crypto.randomUUID(),text:"",answer:"",note:"",source:"Isian petugas",selected:true});recordEdit(doc);paint();
      }),field("Impor jawaban dari Excel",file)));
      for(const [index,q] of doc.questions.entries()){
        const check=el("input");check.type="checkbox";check.checked=q.selected;
        check.onchange=()=>{q.selected=check.checked;recordEdit(doc);update();};
        questions.append(card("Pertanyaan "+(index+1),field("Cetak pertanyaan ini",check),input("Pertanyaan",q,"text","area"),
          input("Jawaban",q,"answer","area"),input("Catatan internal",q,"note"),el("small",sourceText(q.source || "")),
          button("Hapus pertanyaan",()=>{if(!window.confirm("Hapus pertanyaan ini?"))return;doc.questions.splice(index,1);recordEdit(doc);paint();})));
      }
      host.append(questions);
    } else {
      const letter=type==="SP2DK";
      const signingFields=letter?[input("Jabatan penanda tangan",doc,"signatoryTitle"),input("Nama penanda tangan",doc,"signatory")]:
        [input("Kapasitas penanda tangan pihak WP",doc,"wpSignatoryRole"),input("Nama penanda tangan pihak WP",doc,"wpSignatory"),
          input("Jabatan Ketua Tim",doc,"signatoryTitle"),input("Nama Ketua Tim",doc,"signatory"),
          input("Jabatan Supervisor",doc,"supervisorTitle"),input("Nama Supervisor",doc,"supervisor")];
      const identity=card("Isian konsep",
        editorSection("Kop dan identitas konsep",[input("Kantor wilayah",doc,"region"),input("Unit kerja",doc,"office"),
          input("Alamat unit kerja",doc,"officeAddress","area"),input("Nomor",doc,"number"),input("Tanggal",doc,"date","date")],true),
        editorSection("Wajib Pajak",[el("p","NPWP "+doc.npwp),input("Nama WP",doc,"name"),input("Alamat WP",doc,"wpAddress","area"),
          ...(letter?[]:[input("Wakil atau kuasa WP",doc,"representative")]),input("Penerima",doc,"recipient")]),
        editorSection(letter?"Indikasi ketidakpatuhan":"Pelaksanaan dan hasil",[
          ...(letter?[]:[input("Tempat",doc,"place"),input("Waktu pelaksanaan",doc,"time","datetime-local"),
            input("Peserta",doc,"participant"),input("Agenda",doc,"agenda"),input("Kanal penjelasan",doc,"replyChannel")]),
          input("Uraian",doc,"narrative","area"),input("Catatan hasil",doc,"conclusion","area")],true),
        editorSection("Pejabat pendamping dan petugas",[input("Pejabat pendamping",doc,"companion"),
          input("Jabatan pendamping",doc,"companionTitle"),input("Kontak pendamping",doc,"companionContact"),input("Petugas",doc,"officer"),
          input("Jabatan petugas",doc,"officerTitle"),input("Narahubung",doc,"contact"),input("Dasar penugasan",doc,"assignment")]),
        editorSection("Penanda tangan",signingFields));
      identity.classList.add("draft-editor");
      if(!letter)identity.append(editorSection("SP2DK yang dirujuk",doc.related?
        [el("p",[doc.related.number,doc.related.date].filter(Boolean).join(" · ")||"Nomor dan tanggal belum diisi pada SP2DK sumber.","hint")]:
        [input("Nomor SP2DK",doc,"priorLetterNumber"),input("Tanggal SP2DK",doc,"priorLetterDate","date")]));
      if(letter)identity.append(editorSection("Pemantauan penyampaian",[
        el("p","Tanggal ini hanya untuk pemantauan di ruang kerja.","hint"),
        input("Tanggal penyampaian",doc,"servedDate","date"),input("Tenggat tanggapan",doc,"responseDue","date"),monitoring]));
      else identity.append(editorSection("Pemantauan penandatanganan",[
        el("p","Isian ini hanya untuk pemantauan di ruang kerja.","hint"),
        input("Cara penandatanganan",doc,"signatureMethod"),input("Tanggal konsep dikirim ke WP",doc,"sentForSignature","date"),
        input("Tanggal konsep diterima kembali",doc,"signedReturned","date")]));
      const grid=card("Data untuk klarifikasi",input("Masa dan tahun pajak",doc,"researchPeriod"));
      grid.classList.add("draft-findings-editor");
      grid.append(select([["all","Berbukti + indikatif"],["verified","Berbukti saja"]],doc.scope,value=>{
        if(doc.findings.length && !window.confirm("Susun ulang baris temuan dari sumber? Suntingan pada baris, jawaban WP, dan nilai pembahasan akan diganti. Uraian dan catatan konsep tetap tersimpan.")) {
          paint();return;
        }
        const origin=doc.related && scope().find(d=>d.id===doc.related.id && d.type==='SP2DK');
        doc.findings=draftFindings(pkg,year,work.rows,work.dispositions,origin);
        doc.scope=value;recordEdit(doc);paint();
      },"Temuan yang dimasukkan"),button("Tambah baris",()=>{doc.findings.push(blankFinding());doc.scope="all";recordEdit(doc);paint();}));
      const findings=visibleFindings(doc);
      for(const [index,f] of findings.entries()) {
        const section=editorSection("Baris "+(index+1),[input("Jenis",f,"kind"),input("Periode",f,"period"),
          select([["indikatif","Indikatif"],["berbukti","Berbukti"]],f.status,value=>{f.status=value;recordEdit(doc);paint();},"Status"),
          input("Uraian data",f,"detail","area"),input("Rujukan data",f,"source"),input("Nilai penelitian",f,"amount","number"),
          ...(type==="BAP2DK"?[input("Menurut WP",f,"taxpayer","number"),input("Sesudah pembahasan",f,"discussed","number"),
            input("Disetujui",f,"agreed","number")]:[input("Penjelasan atau dasar hukum",f,"explanation","area")]),
          button("Hapus baris",()=>{if(!window.confirm("Hapus baris klarifikasi ini?"))return;doc.findings=doc.findings.filter(r=>r!==f);recordEdit(doc);paint();})
        ],index===0||index===findings.length-1);
        grid.append(section);
      }
      host.append(paperLayout(box("stack",identity,grid),box("stack",ready,preview)));
    }
    update();
    if(type==="BAPK")host.append(preview);
  }
  paint();
}
