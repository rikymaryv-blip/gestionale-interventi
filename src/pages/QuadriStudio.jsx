import React,{useState,useEffect,useLayoutEffect,useRef} from "react"
import "./QuadriStudio.css"
import { supabase } from "../supabaseClient"
const TYPES=["Magnetotermico","Differenziale","Magnetotermico differenziale","Orologio digitale","Orologio analogico","Relè","Contattore","Sezionatore","Scaricatore","Spia luminosa","Portafusibile"]
const COMPOSITE="Magnetotermico + blocco Vigi"
TYPES.push(COMPOSITE,"Blocco Vigi")
const KEY="220v.studio.quadri.v1", uid=()=>crypto.randomUUID()
const LIBKEY="220v.studio.libreria.v1"
function loadLibrary(){try{const x=JSON.parse(localStorage.getItem(LIBKEY));return Array.isArray(x)?x:[]}catch{return []}}
const configOf=d=>({type:d.type,w:Number(d.w),model:d.model||"",cable:d.cable||"",mt:d.mt,vigi:d.vigi,vigiModel:d.vigiModel||"",vigiSide:d.vigiSide||"destra",amp:d.amp||"",curve:d.curve||"",poles:d.poles||"",rcd:d.rcd||"",breaking:d.breaking||"",articleDescription:d.articleDescription||"",producer:d.producer||""})
const empty=(name="Nuovo quadro")=>({id:uid(),name,rows:3,cols:18,devices:[],last:"rete",mm:18,height:12,paper:"A3",cliente:"",cantiere:""})
function demo(){let q=empty("Quadro di prova");q.devices=[{id:"g",r:0,c:3,w:2,name:"GENERALE QUADRO",type:TYPES[0],feed:"rete",model:"",cable:""},{id:"gg",r:0,c:5,w:2,name:"GENERALE GARAGE",type:TYPES[0],feed:"g",model:"",cable:""},{id:"a",r:1,c:0,w:2,name:"LAVASTOVIGLIE",type:TYPES[0],feed:"g",model:"C16",cable:"3 × 2,5"},{id:"b",r:1,c:2,w:2,name:"FORNO",type:TYPES[0],feed:"g",model:"C16",cable:""},{id:"c",r:1,c:4,w:2,name:"OROLOGIO",type:TYPES[3],feed:"g",model:"",cable:""},{id:"d",r:1,c:6,w:2,name:"RELÈ GARAGE",type:TYPES[5],feed:"gg",model:"",cable:""}];q.last="g";return {boards:[q],id:q.id}}
function load(){try{const a=JSON.parse(localStorage.getItem(KEY));if(a?.boards?.length&&a.boards.some(b=>b.id===a.id))return a}catch{}return demo()}
function graphic(t){return <svg width="100%" height="100%" viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true"><rect x="1" y="1" width="58" height="98" rx="3" fill="#dbe1db" stroke="#85948c"/>{[14,46].map(x=><g key={x}>{[10,90].map(y=><g key={y}><circle cx={x} cy={y} r="5" fill="#9ba6a1" stroke="#788680"/><path d={`M${x-3} ${y+3}l6 -6`} stroke="#586962"/></g>)}</g>)}<rect x="4" y="23" width="52" height="53" rx="2" fill="#fafaf5"/>{t==="Blocco Vigi"?<><rect x="8" y="29" width="44" height="4" fill="#46966b"/><text x="30" y="46" fontSize="12" fontWeight="bold" textAnchor="middle">VIGI</text><rect x="12" y="52" width="36" height="15" rx="3" fill="#d9b746"/><text x="30" y="63" fontSize="8" textAnchor="middle">TEST</text></>:t==="Orologio digitale"?<><rect x="8" y="30" width="44" height="24" rx="3" fill="#94ac91"/><text x="30" y="46" fontSize="12" textAnchor="middle" fill="#20362b">12:00</text><circle cx="18" cy="64" r="4" fill="#61716c"/><circle cx="42" cy="64" r="4" fill="#61716c"/></>:t==="Orologio analogico"?<><circle cx="30" cy="49" r="21" fill="white" stroke="#344842"/><path d="M30 33v16l12 6M30 28v5m0 32v5M9 49h5m32 0h5" stroke="#344842" fill="none" strokeWidth="2"/></>:t==="Relè"||t==="Contattore"?<><rect x="9" y="30" width="42" height="18" rx="2" fill={t==="Relè"?"#a8bdcd":"#344d5c"}/><path d="M10 62h13l15-11m0 11h12" stroke="#344842" fill="none" strokeWidth="2"/><text x="30" y="73" fontSize="8" textAnchor="middle">A1 / A2</text></>:t==="Scaricatore"?<><rect x="10" y="29" width="40" height="37" fill="#cfad53"/><rect x="23" y="35" width="14" height="9" fill="#25804e"/><path d="M34 47l-11 8h8l-5 9" fill="none" stroke="#303b35" strokeWidth="2"/></>:t==="Spia luminosa"?<><circle cx="30" cy="48" r="18" fill="#c74a3e" stroke="#75271d"/><circle cx="25" cy="42" r="6" fill="#f3a295"/></>:t==="Portafusibile"?<><rect x="18" y="29" width="24" height="43" rx="4" fill="#48575b"/><rect x="23" y="34" width="14" height="26" fill="#e1e4dc"/></>:<><rect x="8" y="29" width="44" height="4" fill="#46966b"/><text x="9" y="43" fontSize="8" fill="#333">{t==="Differenziale"?"30mA":t==="Sezionatore"?"I / O":"C16"}</text><rect x="9" y="50" width="42" height="15" rx="3" fill={t==="Sezionatore"?"#be594b":"#384950"}/>{t.includes("ifferenziale")&&<rect x="41" y="67" width="10" height="7" fill="#d7b449"/>}</>}</svg>}
function DeviceGraphic({d}){
 if(d.type!==COMPOSITE)return graphic(d.type)
 const mt=Math.max(1,Number(d.mt)||1),vigi=Math.max(1,Number(d.vigi)||1)
 const parts=d.vigiSide==="sinistra"?[["Blocco Vigi",vigi],["Magnetotermico",mt]]:[["Magnetotermico",mt],["Blocco Vigi",vigi]]
 return <div style={{display:"flex",width:"100%",height:"100%",pointerEvents:"none"}}>{parts.map(([t,n])=><div key={t} style={{width:100*n/(mt+vigi)+"%",height:"100%",minWidth:0}}>{graphic(t)}</div>)}</div>
}
// Misura il testo effettivo, non il numero di caratteri: il contenitore resta in scala.
function FittedLabel({text,max=15,width=44,height=31}){
 // SVG: una riga di testo non può andare a capo per effetto del CSS.
 const words=String(text||"").trim().split(/\s+/).filter(Boolean)
 if(!words.length)return null
 const w=Math.max(1,width),h=Math.max(1,height)
 const ctx=document.createElement("canvas").getContext("2d")
 const measure=(line,size)=>{
   if(!ctx)return line.length*size*.8
   ctx.font="750 "+size+"px Arial, sans-serif"
   return ctx.measureText(line).width
 }
 function layout(size){
   const lines=[]
   let line=""
   for(const word of words){
     const next=line?line+" "+word:word
     if(line&&measure(next,size)>w){lines.push(line);line=word}
     else line=next
   }
   if(line)lines.push(line)
   return {lines,ok:lines.length<=3&&lines.length*size*1.14<=h&&lines.every(l=>measure(l,size)<=w)}
 }
 let lo=0.01,hi=max
 for(let i=0;i<20;i++){
   const mid=(lo+hi)/2
   if(layout(mid).ok)lo=mid
   else hi=mid
 }
 const size=Math.max(.01,Math.floor(lo*100)/100)
 const {lines}=layout(size)
 return <svg className="qfit-svg" viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={words.join(" ")} style={{display:"block",width:"100%",height:"100%",minWidth:0,minHeight:0,flex:"1 1 auto",overflow:"hidden"}}>
   {lines.map((line,i)=><text key={i} x={w/2} y={h/2+(i-(lines.length-1)/2)*size*1.14} textAnchor="middle" dominantBaseline="central" fontFamily="Arial, sans-serif" fontWeight="750" fontSize={size} fill="#111" textLength={Math.min(w,measure(line,size))} lengthAdjust="spacingAndGlyphs" style={{whiteSpace:"pre",wordBreak:"keep-all",overflowWrap:"normal"}}>{line}</text>)}
 </svg>
}
export default function QuadriStudio(){
 const [store,setStore]=useState(load),[tab,T]=useState("front"),[sel,S]=useState([]),[active,A]=useState(null),[move,M]=useState(null),[draft,D]=useState(null),[msg,Msg]=useState(""),[undo,U]=useState([]),[hover,H]=useState(null),[copyOpen,setCopyOpen]=useState(false),[copyId,setCopyId]=useState(""),[copiedFrom,setCopiedFrom]=useState(""),[library,setLibrary]=useState(loadLibrary),[quick,Q]=useState(false),[batch,B]=useState(false),[batchRow,BR]=useState(0),[batchStart,BS]=useState(0),[batchFeed,BF]=useState("rete"),[batchLines,BL]=useState([]),[query,Search]=useState(""),[hits,Hits]=useState([]),[searchStatus,SS]=useState(""),[articleTarget,AT]=useState("model")
 const searchSeq=useRef(0),drag=useRef(null), q=store.boards.find(b=>b.id===store.id), ds=q.devices
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{Msg("Memoria locale non disponibile")}},[store])
 useEffect(()=>{try{localStorage.setItem(LIBKEY,JSON.stringify(library))}catch{Msg("Impossibile salvare la libreria locale")}},[library])
 const by=id=>ds.find(d=>d.id===id),occ=(r,c,skip=[])=>ds.find(d=>!skip.includes(d.id)&&d.r===r&&c>=d.c&&c<d.c+d.w),fits=(r,c,w,skip=[])=>r>=0&&r<q.rows&&c>=0&&c+w<=q.cols&&!Array.from({length:w},(_,i)=>occ(r,c+i,skip)).some(Boolean)
 function commit(patch){U(h=>[...h.slice(-39),store]);setStore(s=>({...s,boards:s.boards.map(b=>b.id===q.id?{...b,...patch}:b)}))}
 function clear(){S([]);A(null);M(null);D(null);H(null);setCopyOpen(false);setCopyId("");setCopiedFrom("");Q(false);B(false);Search("");Hits([]);SS("");searchSeq.current++}
 function plan(id,r,c){const d=by(id);if(!d)return null;if(d.r===r&&d.c===c)return {same:true};if(fits(r,c,d.w,[id]))return {r,c};const t=occ(r,c,[id]);if(t&&t.c===c&&t.w===d.w&&fits(r,c,d.w,[id,t.id])&&fits(d.r,d.c,t.w,[id,t.id]))return {r,c,swap:t.id};return null}
 function put(id,r,c){const p=plan(id,r,c),d=by(id);if(!p){Msg("Posizione non disponibile");return}if(!p.same)commit({devices:ds.map(x=>x.id===id?{...x,r,c}:x.id===p.swap?{...x,r:d.r,c:d.c}:x)});clear();A(id);Msg(p.swap?"Posizioni scambiate":"Dispositivo spostato con tutti i dati")}
 function contiguousFree(r,c,skip=[]){let n=0;while(c+n<q.cols&&!occ(r,c+n,skip))n++;return n}
 function choose(r,c,d,range=false){
   if(batch){Msg("Chiudi l’inserimento fila prima di modificare il quadro.");return}
   if(quick&&!d){S([{r,c}]);Msg("Posizione scelta: seleziona un modello dalla libreria.");return}
   if(quick&&d){Q(false)}
   if(copyOpen){if(d){Msg("Scegli un modulo libero per la copia.");return}copyHere(r,c);return}
   if(move){put(move,r,d?d.c:c);return}
   if(d){A(d.id);S([]);D({...d});Msg("Modifica il dispositivo selezionato qui sotto.");return}
   A(null);D(null)
   if(sel.length&&sel[0].r!==r){S([{r,c}]);Msg("Nuova selezione sulla fila "+(r+1)+".");return}
   if(range&&sel.length){
     const first=Math.min(...sel.map(x=>x.c),c),last=Math.max(...sel.map(x=>x.c),c)
     if(!fits(r,first,last-first+1)){Msg("La selezione non può attraversare dispositivi occupati.");return}
     S(Array.from({length:last-first+1},(_,i)=>({r,c:first+i})));Msg("");return
   }
   const next=sel.some(x=>x.c===c)?sel.filter(x=>x.c!==c):[...sel,{r,c}]
   S(next);Msg("")
 }
 const sorted=sel.map(x=>x.c).sort((a,b)=>a-b), ready=Boolean(sorted.length&&sorted.every((x,i)=>!i||x===sorted[i-1]+1))
 const available=ready?contiguousFree(sel[0].r,sorted[0]):0
 function openCopy(id){
   Q(false);B(false);
   const source=by(id)||by(active)||ds[0]
   if(!source){Msg("Non ci sono ancora dispositivi da copiare.");return}
   M(null);D(null);A(null);H(null);setCopiedFrom("");setCopyId(source.id);setCopyOpen(true)
   Msg("Scegli l’interruttore da copiare, poi tocca il primo modulo libero di destinazione.")
 }
 function copyHere(r,c){
   const source=by(copyId)
   if(!source){Msg("Seleziona un interruttore da copiare.");return}
   if(!fits(r,c,source.w)){Msg("Spazio insufficiente: servono "+source.w+" moduli consecutivi liberi.");return}
   D({...source,id:uid(),r,c,name:""});S([]);A(null);setCopyOpen(false);setCopiedFrom(source.name)
   Msg("Configurazione copiata. Inserisci il nuovo nome e salva.")
   setTimeout(()=>document.getElementById("qdevice-name")?.focus(),50)
 }
 function add(){
   if(!ready)return
   setCopyOpen(false);setCopiedFrom("")
   const prev=q.lastDevice||{}
   const type=TYPES.includes(prev.type)?prev.type:TYPES[0]
   const w=Math.min(available,sorted.length>1?sorted.length:Math.max(1,Number(prev.w)||1))
   const composite=type===COMPOSITE&&w>=2
   D({id:uid(),r:sel[0].r,c:sorted[0],w,name:"",type:type===COMPOSITE&&!composite?TYPES[0]:type,feed:by(q.last)?q.last:"rete",model:prev.model||"",cable:prev.cable||"",amp:prev.amp||"",curve:prev.curve||"",poles:prev.poles||"",rcd:prev.rcd||"",breaking:prev.breaking||"",producer:prev.producer||"",articleDescription:prev.articleDescription||"",mt:composite?Math.min(w-1,Number(prev.mt)||1):1,vigi:composite?w-Math.min(w-1,Number(prev.mt)||1):1,vigiModel:composite?prev.vigiModel||"":"",vigiSide:prev.vigiSide||"destra"});A(null);Msg("")
 }
 const templates=[...library.map(p=>({...p,source:"Preferiti"})),...ds.map(d=>({id:"device:"+d.id,title:d.name,config:configOf(d),source:"Questo quadro"}))]
 function validConfig(c){return c&&TYPES.includes(c.type)&&Number.isInteger(Number(c.w))&&Number(c.w)>0&&(c.type!==COMPOSITE||(Number.isInteger(Number(c.mt))&&Number.isInteger(Number(c.vigi))&&Number(c.mt)>0&&Number(c.vigi)>0&&Number(c.mt)+Number(c.vigi)===Number(c.w)))}
 function remember(){
   if(!draft||!validConfig(draft)){Msg("Completa tipo e numero di moduli prima di memorizzare.");return}
   const suggested=[draft.type,draft.model,draft.amp?draft.amp+" A":"",draft.w+" M"].filter(Boolean).join(" · ")
   const title=prompt("Nome del modello preferito",suggested)
   if(!title?.trim())return
   const cfg=configOf(draft)
   setLibrary(a=>[...a,{id:uid(),title:title.trim(),config:cfg}]);Msg("Modello salvato nella libreria di questo browser.")
 }
 function openQuick(){M(null);D(null);setCopyOpen(false);A(null);B(false);Q(!quick);Msg("Seleziona la posizione libera e poi il modello.")}
 function useTemplate(p){
   if(!ready){Msg("Scegli prima un modulo libero nel fronte quadro.");return}
   const cfg=p.config
   if(!validConfig(cfg)||!fits(sel[0].r,sorted[0],Number(cfg.w))){Msg("Il modello non entra nello spazio disponibile.");return}
   D({...cfg,id:uid(),r:sel[0].r,c:sorted[0],name:"",feed:by(q.last)?q.last:"rete"});Q(false);A(null);setCopiedFrom(p.title);Msg("Modello caricato. Controlla alimentazione e scrivi il nome.")
 }
 function openBatch(){
   if(!templates.length){Msg("Salva prima un modello o inserisci un dispositivo da riutilizzare.");return}
   const r=sel[0]?.r??0,c=sorted[0]??0
   M(null);D(null);A(null);Q(false);setCopyOpen(false);BR(r);BS(c);BF(by(q.last)?q.last:"rete");BL([{id:uid(),name:"",template:templates[0].id}]);B(true);Msg("")
 }
 function batchPlan(){
   let cursor=Number(batchStart);const out=[]
   for(const line of batchLines){
     const t=templates.find(p=>p.id===line.template)
     if(!validConfig(t?.config)||!line.name.trim())return {error:"Compila tutti i nomi e seleziona i modelli.",out}
     const w=Number(t.config.w)
     while(cursor<q.cols&&!fits(Number(batchRow),cursor,w))cursor++
     if(cursor+w>q.cols)return {error:"Spazio insufficiente per "+line.name+". Nessun dispositivo sarà inserito.",out}
     out.push({...t.config,id:line.id,r:Number(batchRow),c:cursor,name:line.name.trim().toUpperCase(),feed:batchFeed})
     cursor+=w
   }
   return {out}
 }
 function insertBatch(){
   const p=batchPlan()
   if(p.error||!p.out.length||!(batchFeed==="rete"||by(batchFeed))){Msg(p.error||"Controlla l’alimentazione.");return}
   commit({devices:[...ds,...p.out],last:batchFeed,lastDevice:configOf(p.out.at(-1))});clear();Msg(p.out.length+" dispositivi inseriti in un’unica operazione.")
 }
 async function searchList(e){
   e?.preventDefault()
   const term=query.trim().replace(/[%_]/g,"")
   if(term.length<2){SS("Scrivi almeno due caratteri.");return}
   const seq=++searchSeq.current;SS("Ricerca in corso…");Hits([])
   try{
     const columns="codice,descrizione,produttore"
     const result=await Promise.all(["codice","descrizione","produttore"].map(col=>supabase.from("articoli_prezzi").select(columns).ilike(col,"%"+term+"%").limit(25)))
     if(seq!==searchSeq.current)return
     if(result.every(x=>x.error)){SS("Listino non accessibile: "+result[0].error.message);return}
     const all=[...new Map(result.flatMap(x=>x.data||[]).map(x=>[x.codice,x])).values()].slice(0,60)
     Hits(all);SS(all.length?all.length+" articoli trovati"+(result.some(x=>x.error)?" (risultati parziali)":""):"Nessun articolo trovato.")
   }catch(e){if(seq===searchSeq.current)SS("Errore di ricerca nel listino")}
 }
 function pickArticle(a){
   const target=draft?.type===COMPOSITE?articleTarget:"model"
   D(d=>d?{...d,[target]:a.codice,...(target==="model"?{articleDescription:a.descrizione||"",producer:a.produttore||""}:{vigiDescription:a.descrizione||""})}:d)
   Hits([]);SS("Codice riportato. Verifica tipo, moduli e caratteristiche sulla scheda tecnica.")
 }
 function changeType(type){
   D(d=>{const room=contiguousFree(d.r,d.c,[d.id]);if(type!==COMPOSITE)return {...d,type};if(room<2){Msg("Per magnetotermico + Vigi servono almeno due moduli contigui liberi.");return d}
     const total=Math.max(2,Math.min(room,Number(d.w)||2)),mt=Math.min(total-1,Math.max(1,Number(d.mt)||Math.ceil(total/2)))
     return {...d,type,w:total,mt,vigi:total-mt,vigiSide:d.vigiSide||"destra",vigiModel:d.vigiModel||""}})
 }
 function changePart(key,value){D(d=>{const n=Number(value);const mt=key==="mt"?n:Number(d.mt),vigi=key==="vigi"?n:Number(d.vigi);return {...d,[key]:value,w:mt+vigi}})}
 function ancestors(id){let a=new Set();while(id&&id!=="rete"&&!a.has(id)){a.add(id);id=by(id)?.feed}return a}
 function submit(e){e.preventDefault();if(!draft.name.trim())return;const composite=draft.type===COMPOSITE,mt=Number(draft.mt),vigi=Number(draft.vigi);if(composite&&(!Number.isInteger(mt)||!Number.isInteger(vigi)||mt<1||vigi<1)){Msg("Indica almeno un modulo per ciascun componente.");return}const w=composite?mt+vigi:Number(draft.w);if(!Number.isInteger(w)||w<1||!fits(draft.r,draft.c,w,[draft.id])){Msg("Non ci sono abbastanza moduli liberi");return}if(draft.feed===draft.id||ancestors(draft.feed).has(draft.id)){Msg("Alimentazione circolare non consentita");return}const d={...draft,w,...(composite?{mt,vigi}:{}),name:draft.name.trim().toUpperCase()};commit({devices:by(d.id)?ds.map(x=>x.id===d.id?d:x):[...ds,d],last:d.feed,lastDevice:configOf(d)});clear();A(d.id);Msg("Salvato · alimentazione ricordata")}
 function remove(){if(!draft||!by(draft.id))return;if(ds.some(d=>d.feed===draft.id)){Msg("Prima cambia alimentazione ai dispositivi collegati");return}if(confirm("Eliminare il dispositivo?")){commit({devices:ds.filter(d=>d.id!==draft.id),last:q.last===draft.id?"rete":q.last});clear()}}
 function newBoard(){const b=empty();U(h=>[...h,store]);setStore(s=>({boards:[...s.boards,b],id:b.id}));clear()}
 function resize(k,v){const n=Number(v);if(!Number.isInteger(n)||n<1||n>(k==="rows"?12:48))return;if(ds.some(d=>k==="rows"?d.r>=n:d.c+d.w>n)){Msg("Sposta prima i dispositivi fuori misura");return}commit({[k]:n});clear()}
 function start(e,d){drag.current=d.id;e.dataTransfer.setData("text/plain",d.id);e.dataTransfer.effectAllowed="move";M(d.id);D(null);S([])}
 function cellEvents(r,c){return {onDragOver:e=>{e.preventDefault();H([r,c]);e.dataTransfer.dropEffect=plan(drag.current,r,c)?"move":"none"},onDrop:e=>{e.preventDefault();const id=drag.current||e.dataTransfer.getData("text/plain");put(id,r,c);drag.current=null;H(null)}}}
 function children(id,seen=[]){return ds.filter(d=>d.feed===id&&!seen.includes(d.id)).sort((a,b)=>a.r-b.r||a.c-b.c).map(d=><li key={d.id}><span className="qnode"><b>{d.name}</b> · {d.type} {d.model}{d.type===COMPOSITE?" + "+(d.vigiModel||"Vigi"):""}<br/><small>{d.cable} · Fila {d.r+1}, M{d.c+1}</small></span><ul>{children(d.id,[...seen,d.id])}</ul></li>)}
 const field=(k,v)=>D(d=>({...d,[k]:v})), used=ds.reduce((a,d)=>a+d.w,0), maxMM=q.paper==="A4"?277:400
 return <div className="qstudio"><div className="qtop"><b>⚡ 220V STUDIO · QUADRI</b><span>V7 · LIBRERIA E INSERIMENTO RAPIDO</span></div><div className="qbar"><select value={store.id} onChange={e=>{setStore(s=>({...s,id:e.target.value}));clear()}}>{store.boards.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button onClick={newBoard}>＋ Nuovo quadro</button><button disabled={!undo.length} onClick={()=>{setStore(undo.at(-1));U(h=>h.slice(0,-1));clear();Msg("Ultima modifica annullata")}}>↶ Annulla</button><button onClick={()=>{T("labels");setTimeout(()=>window.print(),120)}}>Stampa etichette</button></div><details><summary>Impostazioni quadro</summary><div className="qfields"><label>Nome<input key={q.id+"nome"} defaultValue={q.name} onBlur={e=>e.target.value.trim()&&e.target.value!==q.name&&commit({name:e.target.value.trim()})}/></label><label>Cliente<input key={q.id+"cli"} defaultValue={q.cliente} onBlur={e=>commit({cliente:e.target.value})}/></label><label>Cantiere<input key={q.id+"can"} defaultValue={q.cantiere} onBlur={e=>commit({cantiere:e.target.value})}/></label><label>File<input type="number" min="1" max="12" value={q.rows} onChange={e=>resize("rows",e.target.value)}/></label><label>Moduli per fila<input type="number" min="1" max="48" value={q.cols} onChange={e=>resize("cols",e.target.value)}/></label><button onClick={()=>{if(store.boards.length===1){Msg("Crea prima un altro quadro");return}if(confirm("Eliminare questo quadro?")){U(h=>[...h,store]);setStore(s=>{const boards=s.boards.filter(b=>b.id!==q.id);return {boards,id:boards[0].id}});clear()}}}>Elimina quadro</button></div></details><div className="qtabs">{[["front","Fronte quadro"],["schema","Schema unifilare"],["labels","Etichette"]].map(([k,n])=><button key={k} className={tab===k?"on":""} onClick={()=>{T(k);clear()}}>{n}</button>)}</div>
 {tab==="front"&&<><div className="qbar"><span>{used}/{q.rows*q.cols} moduli occupati</span><button className="qprimary" disabled={!ready||copyOpen||batch} onClick={add}>Inserisci dispositivo</button><button className={quick?"qprimary":""} onClick={openQuick}>★ Libreria rapida</button><button className={batch?"qprimary":""} disabled={!templates.length} onClick={()=>batch?clear():openBatch()}>＋ Inserisci fila</button><button className={copyOpen?"qprimary":""} disabled={!ds.length} onClick={()=>copyOpen?clear():openCopy()}>▣ Copia interruttore</button><button disabled={!active||copyOpen} className={move?"qprimary":""} onClick={()=>{M(move?null:active);D(null);Msg("Tocca la destinazione")}}>↔ Sposta / scambia</button><button onClick={clear}>Annulla selezione</button></div>{quick&&<section style={{padding:12,background:"white",border:"1px solid #b8cce0",borderRadius:8}}><h3 style={{margin:"0 0 8px"}}>Libreria interruttori</h3><p className="qhint">{ready?"Destinazione: fila "+(sel[0].r+1)+", modulo "+(sorted[0]+1):"Tocca un modulo libero del quadro per scegliere la destinazione."} · Scegli un modello e scrivi il nome.</p>{!templates.length&&<p>Configura il primo interruttore e premi Salva nei preferiti.</p>}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:8}}>{templates.map(p=><div key={p.id} style={{border:"1px solid #b8cce0",padding:6,borderRadius:6}}><button type="button" disabled={!ready||!fits(sel[0].r,sorted[0],Number(p.config.w))} onClick={()=>useTemplate(p)} style={{width:"100%",whiteSpace:"normal",textAlign:"left"}}><b>{p.title}</b><br/><small>{p.config.w} M · {p.config.type} · {p.source}</small></button>{p.source==="Preferiti"&&<button type="button" onClick={()=>{if(confirm("Rimuovere questo modello dai preferiti?"))setLibrary(a=>a.filter(x=>x.id!==p.id))}} style={{fontSize:11,marginTop:4}}>Rimuovi preferito</button>}</div>)}</div></section>}
 {batch&&<section style={{padding:12,background:"white",border:"2px solid #245fa9",borderRadius:8}}><h3 style={{margin:"0 0 8px"}}>Inserisci più interruttori nella stessa fila</h3><div className="qfields"><label>Fila<select value={batchRow} onChange={e=>BR(Number(e.target.value))}>{Array.from({length:q.rows},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label><label>Parti dal modulo<select value={batchStart} onChange={e=>BS(Number(e.target.value))}>{Array.from({length:q.cols},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label><label>Alimentazione comune<select value={batchFeed} onChange={e=>BF(e.target.value)}><option value="rete">Ingresso quadro</option>{ds.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div><p className="qhint">Gli spazi occupati vengono saltati. Controlla la posizione in anteprima prima di confermare.</p>{batchLines.map((l,i)=><div key={l.id} style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center",marginBottom:8}}><b>{i+1}.</b><input style={{flex:"1 1 140px"}} aria-label="Nome linea" placeholder="Nome linea" value={l.name} onChange={e=>BL(a=>a.map(x=>x.id===l.id?{...x,name:e.target.value}:x))}/><select aria-label="Modello linea" style={{flex:"1 1 160px"}} value={l.template} onChange={e=>BL(a=>a.map(x=>x.id===l.id?{...x,template:e.target.value}:x))}>{templates.map(p=><option key={p.id} value={p.id}>{p.title} · {p.config.w} M</option>)}</select><small>{batchPlan().out.find(d=>d.id===l.id)?("M"+(batchPlan().out.find(d=>d.id===l.id).c+1)+"–"+(batchPlan().out.find(d=>d.id===l.id).c+batchPlan().out.find(d=>d.id===l.id).w)):"—"}</small><button onClick={()=>BL(a=>a.filter(x=>x.id!==l.id))}>✕</button></div>)}<div className="qbar"><button onClick={()=>BL(a=>[...a,{id:uid(),name:"",template:a.at(-1)?.template||templates[0]?.id}])}>＋ Altra linea</button><button className="qprimary" disabled={!!batchPlan().error||!batchLines.length} onClick={insertBatch}>Inserisci tutta la fila</button><button onClick={clear}>Annulla</button></div><p className="qhint">{batchPlan().error||batchPlan().out.length+" dispositivi pronti"}</p></section>}
 {copyOpen&&<div style={{padding:12,border:"2px solid #245fa9",background:"white",borderRadius:8,margin:"10px 0"}}><b>1. Scegli quale interruttore copiare</b><div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",margin:"8px 0"}}><select aria-label="Interruttore da copiare" value={copyId} onChange={e=>{setCopyId(e.target.value);Msg("")}} style={{flex:"1 1 240px",maxWidth:"100%"}}>{[...ds].sort((a,b)=>a.r-b.r||a.c-b.c).map(d=><option key={d.id} value={d.id}>{d.name} · {d.type} · {d.w} M · Fila {d.r+1}, M{d.c+1}</option>)}</select>{ready&&<button className="qprimary" onClick={()=>copyHere(sel[0].r,sorted[0])}>Copia nella selezione</button>}<button onClick={clear}>Annulla</button></div><b>2. Tocca una posizione verde sul quadro</b><p style={{margin:"5px 0"}}>La copia conserva {by(copyId)?.w||0} moduli, tipo, codici, cavo e alimentazione. Dovrai scrivere soltanto il nuovo nome.</p></div>}<div style={{padding:10,border:"1px solid #bdd3e8",background:"#edf5fc",borderRadius:7,margin:"8px 0",lineHeight:1.55}}>{sel.length?<><b>Fila {sel[0].r+1} · {sel.length} moduli selezionati ({sorted.map(n=>n+1).join(", ")})</b>{ready?<><span> · {available} moduli liberi consecutivi. </span><button className="qprimary" onClick={add}>Configura dispositivo</button></>:<div style={{color:"#a12c2c",fontWeight:650}}>Seleziona anche i moduli intermedi per ottenere un unico dispositivo.</div>}</>:<><b>1.</b> Tocca uno o più moduli liberi della stessa fila. <b>2.</b> Premi Inserisci dispositivo. <b>3.</b> Scegli tipo e salva.</>}<div style={{fontSize:12,marginTop:4}}>Tocca di nuovo un modulo per deselezionarlo. Su PC usa Maiusc + clic per selezionare un intervallo.</div><div style={{fontSize:12,marginTop:4}}>Per spostare: trascina oppure premi Sposta / scambia e tocca la destinazione.</div></div><div className="qscroll"><div className="qboard">{Array.from({length:q.rows},(_,r)=><div className="qrail" key={r}><small>{r+1}</small><div className="qgrid" style={{gridTemplateColumns:"repeat("+q.cols+", 24px)"}}>{Array.from({length:q.cols},(_,c)=>{const d=occ(r,c);if(d&&d.c!==c)return null;const p=move?plan(move,r,c):null;const mark=copyOpen?(!d&&by(copyId)&&fits(r,c,by(copyId).w)?" qgreen":" qred"):move?(p?" qgreen":" qred"):"";const hot=hover?.[0]===r&&hover?.[1]===c?" qhot":"";return <React.Fragment key={c}><button type="button" className={(d?"qdev":"qslot")+(active===d?.id&&d||sel.some(x=>x.r===r&&x.c===c)?" qsel":"")+mark+hot} style={{gridColumn:(c+1)+" / span "+(d?.w||1),gridRow:1}} draggable={!!d&&!copyOpen&&!batch&&!quick} onDragStart={d&&!copyOpen&&!batch&&!quick?e=>start(e,d):undefined} onDragEnd={()=>{drag.current=null;M(null);H(null)}} {...cellEvents(r,c)} onClick={e=>choose(r,c,d,e.shiftKey)} aria-pressed={d?active===d.id:sel.some(x=>x.r===r&&x.c===c)} title={d?d.name+" · "+d.type:"Modulo "+(c+1)}>{d?<DeviceGraphic d={d}/>:c+1}</button><div className="qlabel" style={{gridColumn:(c+1)+" / span "+(d?.w||1),gridRow:2}} onClick={e=>choose(r,c,d,e.shiftKey)} title={d?.name||""}><FittedLabel text={d?.name||""} max={14} width={24*(d?.w||1)-4} height={31}/></div></React.Fragment>})}</div></div>)}</div></div>
 {draft&&<form className="qedit" onSubmit={submit}><h3>{copiedFrom?"Copia di "+copiedFrom:by(draft.id)?"Modifica dispositivo":"Nuovo dispositivo"}</h3>{copiedFrom&&<p style={{color:"#23598c",fontWeight:650}}>Tutti i dati sono già compilati: cambia soltanto il nome.</p>}<p style={{margin:"6px 0",color:"#23598c"}}>Fila {draft.r+1}, dal modulo {draft.c+1} · {contiguousFree(draft.r,draft.c,[draft.id])} moduli disponibili</p><div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>{["Magnetotermico",COMPOSITE,"Magnetotermico differenziale","Orologio digitale","Relè"].map(t=><button key={t} type="button" className={draft.type===t?"qprimary":""} onClick={()=>changeType(t)}>{t}</button>)}</div><div className="qfields"><label>Nome / descrizione<input key={draft.id} id="qdevice-name" placeholder={copiedFrom?"Nuovo nome dell’interruttore":""} autoFocus required value={draft.name} onChange={e=>field("name",e.target.value)}/></label><label>Alimentato da<select value={draft.feed} onChange={e=>field("feed",e.target.value)}><option value="rete">Rete / alimentazione esterna</option>{ds.filter(d=>d.id!==draft.id&&!ancestors(d.id).has(draft.id)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Tipo<select value={draft.type} onChange={e=>changeType(e.target.value)}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label><label>{draft.type===COMPOSITE?"Modello magnetotermico":"Modello"}<input value={draft.model} onChange={e=>field("model",e.target.value)} placeholder="Codice produttore"/></label><label>Cavo / sezione<input value={draft.cable} onChange={e=>field("cable",e.target.value)}/></label>{draft.type===COMPOSITE?<><label>Moduli magnetotermico<input required type="number" min="1" max={q.cols} value={draft.mt} onChange={e=>changePart("mt",e.target.value)}/></label><label>Moduli blocco Vigi<input required type="number" min="1" max={q.cols} value={draft.vigi} onChange={e=>changePart("vigi",e.target.value)}/></label><label>Modello blocco Vigi<input value={draft.vigiModel||""} onChange={e=>field("vigiModel",e.target.value)} placeholder="Codice produttore"/></label><label>Posizione Vigi<select value={draft.vigiSide||"destra"} onChange={e=>field("vigiSide",e.target.value)}><option value="destra">A destra del magnetotermico</option><option value="sinistra">A sinistra del magnetotermico</option></select></label></>:<label>Moduli<select value={draft.w} onChange={e=>field("w",Number(e.target.value))}>{Array.from({length:contiguousFree(draft.r,draft.c,[draft.id])},(_,i)=><option key={i+1} value={i+1}>{i+1} moduli</option>)}</select></label>}</div><details><summary>Dati tecnici (se applicabili)</summary><div className="qfields"><label>Corrente nominale (A)<input inputMode="decimal" value={draft.amp||""} onChange={e=>field("amp",e.target.value)}/></label><label>Curva<select value={draft.curve||""} onChange={e=>field("curve",e.target.value)}><option value="">Non indicata</option>{["B","C","D","K","Z"].map(v=><option key={v}>{v}</option>)}</select></label><label>Poli<select value={draft.poles||""} onChange={e=>field("poles",e.target.value)}><option value="">Non indicati</option>{["1P","1P+N","2P","3P","3P+N","4P"].map(v=><option key={v}>{v}</option>)}</select></label><label>Potere di interruzione (kA)<input value={draft.breaking||""} onChange={e=>field("breaking",e.target.value)}/></label><label>Sensibilità differenziale (mA)<input value={draft.rcd||""} onChange={e=>field("rcd",e.target.value)}/></label><label>Produttore<input value={draft.producer||""} onChange={e=>field("producer",e.target.value)}/></label></div></details><div style={{padding:10,background:"white",borderRadius:6,margin:"10px 0"}}><b>Cerca nel listino 220V</b><div className="qbar"><input aria-label="Cerca articolo" value={query} onChange={e=>Search(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")searchList(e)}} placeholder="Codice, descrizione, produttore" style={{flex:"1 1 180px"}}/>{draft.type===COMPOSITE&&<select value={articleTarget} onChange={e=>AT(e.target.value)}><option value="model">Magnetotermico</option><option value="vigiModel">Blocco Vigi</option></select>}<button type="button" onClick={searchList}>Cerca</button></div>{draft.articleDescription&&<small>{draft.articleDescription}</small>}<div className="qhint">{searchStatus}</div>{hits.map(a=><button type="button" key={a.codice} onClick={()=>pickArticle(a)} style={{display:"block",width:"100%",textAlign:"left",margin:"5px 0",whiteSpace:"normal"}}><b>{a.codice}</b> · {a.descrizione} {a.produttore?" · "+a.produttore:""}</button>)}</div><div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap",padding:10,background:"white",borderRadius:6}}><div><b>Totale: {draft.w} moduli</b>{draft.type===COMPOSITE&&<div>{draft.mt} magnetotermico + {draft.vigi} Vigi · un’unica etichetta</div>}{!fits(draft.r,draft.c,Number(draft.w),[draft.id])&&<div style={{color:"#a12c2c"}}>Spazio insufficiente: riduci i moduli o sposta il dispositivo.</div>}</div></div><div className="qbar"><button className="qprimary" disabled={!draft.name.trim()||!Number.isInteger(Number(draft.w))||!fits(draft.r,draft.c,Number(draft.w),[draft.id])||(draft.type===COMPOSITE&&(!Number.isInteger(Number(draft.mt))||!Number.isInteger(Number(draft.vigi))||Number(draft.mt)<1||Number(draft.vigi)<1))}>Salva</button><button type="button" onClick={remember}>★ Salva nei preferiti</button><button type="button" onClick={()=>{D(null);setCopiedFrom("");Hits([]);Search("");SS("");searchSeq.current++}}>Annulla</button>{by(draft.id)&&<button type="button" onClick={()=>openCopy(draft.id)}>▣ Copia questo interruttore</button>}{by(draft.id)&&<button type="button" onClick={remove}>Elimina dispositivo</button>}</div></form>}</>}
 {tab==="schema"&&<div className="qtree"><h3>Alimentazione da rete</h3><ul>{children("rete")}</ul><p className="qhint">Schema logico dei collegamenti, da verificare prima dell'utilizzo esecutivo.</p></div>}
 {tab==="labels"&&<><div className="qfields qnoprint"><label>Larghezza modulo (mm)<input type="number" min="10" max="30" step=".1" value={q.mm} onChange={e=>Number(e.target.value)>0&&commit({mm:Number(e.target.value)})}/></label><label>Altezza (mm)<input type="number" min="6" max="40" step=".5" value={q.height} onChange={e=>Number(e.target.value)>0&&commit({height:Number(e.target.value)})}/></label><label>Formato<select value={q.paper} onChange={e=>commit({paper:e.target.value})}><option>A3</option><option>A4</option></select></label><button onClick={()=>window.print()}>Stampa 100%</button></div><style>{'@page{size:'+q.paper+' landscape;margin:8mm}'}</style><p className="qhint">Stampa al 100%, senza adattamento. Controlla la misura con un righello.</p><div className="qprint">{Array.from({length:q.rows},(_,r)=>{let cells=[];for(let c=0;c<q.cols;){const d=occ(r,c);const w=d?.w||1;cells.push({c,w,name:d?.name||""});c+=w}let strips=[[]],sum=0;cells.forEach(cell=>{if(sum&&sum+cell.w*q.mm>maxMM){strips.push([]);sum=0}strips.at(-1).push(cell);sum+=cell.w*q.mm});return <div key={r}>{strips.map((strip,i)=><div className="qstrip" key={i}>{strip.map(d=><div key={d.c} className="qprintcell" style={{width:d.w*q.mm+"mm",height:q.height+"mm"}}><FittedLabel text={d.name} max={Math.min(24,q.height*2.7)} width={Math.max(1,(d.w*q.mm-1.2)*96/25.4)} height={Math.max(1,(q.height-1.2)*96/25.4)}/></div>)}</div>)}</div>})}</div></>}
 <div className="qstatus" role="status">{msg}</div><p className="qhint">Versione di prova: i quadri sono salvati in questo browser, non ancora nel database condiviso.</p></div>
}
