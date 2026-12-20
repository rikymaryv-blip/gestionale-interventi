import {useEffect,useMemo,useRef,useState} from "react"
import {supabase} from "../supabaseClient"
import Foto220,{haFoto} from "./Foto220"
import {getCatalog} from "./Catalogo220"
import "./CarrelliPersonalizzati.css"

const trim=v=>String(v??"").trim()
const norm=v=>trim(v).toUpperCase()
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
const newSection=()=>({id:uid(),title:"",items:[]})
const newCart=()=>({id:uid(),name:"",sections:[newSection()]})
const blank={carts:[],active:null}
const count=c=>c.sections.reduce((n,s)=>n+s.items.length,0)
const realCode=r=>norm(r.sonepar||(!r.code?.startsWith("220V-A")?r.code:""))
const validPhoto=url=>typeof url==="string"&&(url.startsWith("https://ita-sonita.mo.cloudinary.net/")||/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(url))
const photo=url=>validPhoto(url)?url:""
const key=r=>realCode(r)||norm(r.code)
const itemFromLocal=a=>({code:norm(a.codice),sonepar:norm(a.codice),brand:trim(a.produttore),description:trim(a.descrizione),series:trim(a.serie),technical:Array.isArray(a.tecnica)?a.tecnica.join(" · "):"",ref:trim(a.ref),ean:trim(a.ean),personal:trim(a.personale),photo:"",image:photo(a.foto),representative:false})
const fields=r=>[r.code,r.sonepar,r.ref,r.ean,r.personal].map(norm).filter(Boolean)
const matches=(r,q)=>norm([r.code,r.sonepar,r.ref,r.brand,r.series,r.technical,r.description,r.personal,r.ean].join(" ")).includes(q)
const overlaps=(a,b)=>key(a)===key(b)||(a.ref&&b.ref&&norm(a.ref)===norm(b.ref)&&a.brand&&b.brand&&norm(a.brand)===norm(b.brand))
export function insertItems(cart,sectionId,items){
 const used=cart.sections.flatMap(s=>s.items),added=[]
 for(const item of items){if(item.code&&!used.some(x=>overlaps(x,item))&&!added.some(x=>overlaps(x,item)))added.push(item)}
 return {added:added.length,skipped:items.length-added.length,cart:{...cart,sections:cart.sections.map(s=>s.id===sectionId?{...s,items:[...s.items,...added]}:s)}}
}
const DB="220v-carrelli-personalizzati-v1"
function memory(action,k,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1)
  req.onupgradeneeded=()=>req.result.createObjectStore("records")
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction("records",action==="get"?"readonly":"readwrite"),store=tx.objectStore("records")
   const op=action==="get"?store.get(k):store.put(value,k)
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error("Memoria non disponibile"))}
  }
 })
}
function parseArchive(a){
 if(a?.format!=="220v-carrelli-archive-v1"||!Array.isArray(a.rows)||!Array.isArray(a.chapters)||a.rows.length<1||a.rows.length>20000||!a.photos||typeof a.photos!=="object")throw Error("Archivio non valido.")
 const rows=a.rows.map(r=>({code:norm(r.code),sonepar:norm(r.sonepar),brand:trim(r.brand),description:trim(r.description),series:trim(r.series),technical:trim(r.technical),ref:trim(r.ref),chapter:norm(r.chapter),chapterName:norm(r.chapterName),sub:norm(r.sub),photo:trim(r.photo),representative:!!r.representative,ean:trim(r.ean),personal:trim(r.personal)}))
 const chapters=a.chapters.map(c=>({code:norm(c.code),name:norm(c.name),count:Number(c.count)}))
 const valid=rows.every(r=>r.code&&r.description&&r.chapter)&&new Set(rows.map(r=>r.code)).size===rows.length&&new Set(chapters.map(c=>c.code)).size===chapters.length&&chapters.every(c=>/^220V-C\d+$/.test(c.code)&&c.name&&rows.filter(r=>r.chapter===c.code).length===c.count)&&rows.every(r=>chapters.some(c=>c.code===r.chapter))
 if(!valid)throw Error("Codici o conteggio capitoli non validi.")
 return {format:a.format,rows,chapters,photos:Object.fromEntries(Object.entries(a.photos).filter(([,v])=>validPhoto(v)))}
}
function validCarts(s){
 if(!s||!Array.isArray(s.carts))throw Error("Backup non valido.")
 const clean=s.carts.map(c=>{
  if(!c||typeof c.id!=="string"||!Array.isArray(c.sections)||!c.sections.length)throw Error("Carrello non valido.")
  return {id:c.id,name:norm(c.name),sections:c.sections.map(y=>{
   if(!y||typeof y.id!=="string"||!Array.isArray(y.items)||y.items.some(i=>!i||typeof i.code!=="string"||!i.code||typeof i.description!=="string"))throw Error("Lista materiali non valida.")
   return {id:y.id,title:norm(y.title),items:y.items.map(i=>({...i,code:norm(i.code),image:photo(i.image)}))}
  })}
 })
 if(new Set(clean.map(c=>c.id)).size!==clean.length)throw Error("Carrelli duplicati.")
 return {carts:clean,active:clean.some(x=>x.id===s.active)?s.active:null}
}
function saveFile(name,data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"})),a=document.createElement("a")
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)
}
async function findDatabase(code){
 const jobs=[supabase.from("articoli_prezzi").select("codice,descrizione,produttore,ean").eq("codice",code).limit(5),
 supabase.from("articoli_prezzi").select("codice,descrizione,produttore,ean").eq("ean",code).limit(5),
 supabase.from("articoli_preferiti").select("codice,descrizione").eq("codice",code).limit(5),
 supabase.from("bolle_righe").select("codice,descrizione").eq("codice",code).limit(5)]
 const found=await Promise.allSettled(jobs),rows=new Map()
 for(const f of found){if(f.status!=="fulfilled"||f.value.error)continue;for(const x of (f.value.data||[])){if(x.codice&&x.descrizione&&!rows.has(norm(x.codice)))rows.set(norm(x.codice),{code:norm(x.codice),sonepar:norm(x.codice),description:trim(x.descrizione),brand:trim(x.produttore),ean:trim(x.ean)})}}
 if(!rows.size&&found.every(f=>f.status==="rejected"||f.value.error))throw Error("Listino non raggiungibile. Riprova.")
 return [...rows.values()]
}
function ProductPhoto({item,archive,local}){
 const actual=local.get(realCode(item)),exact=photo(actual?.image||item.image)
 const packPhoto=photo(archive?.photos?.[item.photo])
 const useSprite=!exact&&(!packPhoto||item.representative)&&haFoto(realCode(item))
 const url=exact||(!useSprite?packPhoto:"")
 const [failed,setFailed]=useState("")
 if(url&&failed!==url)return <div className="cp-photo"><img loading="lazy" decoding="async" referrerPolicy="no-referrer" src={url} alt={"Foto "+item.code} onError={()=>setFailed(url)}/>{!exact&&item.representative&&<span>FOTO SERIE</span>}</div>
 if(haFoto(realCode(item)))return <div className="cp-photo"><Foto220 codice={realCode(item)} size={58}/></div>
 return <div className="cp-photo cp-no-photo">FOTO<br/>N.D.</div>
}
const CODE128_PATTERNS=["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"]
function PrintBarcode({code}){
 const value=String(code||"")
 if(!value||[...value].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)>126))return null
 const data=[...value].map(c=>c.charCodeAt(0)-32)
 const check=(104+data.reduce((sum,n,i)=>sum+n*(i+1),0))%103
 const pattern=[104,...data,check,106].map(n=>CODE128_PATTERNS[n]).join("")
 let x=10;const bars=[]
 for(let i=0;i<pattern.length;i++){const w=Number(pattern[i]);if(i%2===0)bars.push(<rect key={i} x={x} y="0" width={w} height="32"/>);x+=w}
 return <svg className="cp-barcode" aria-label={"Codice a barre "+value} viewBox={"0 0 "+(x+10)+" 32"} role="img" fill="black" preserveAspectRatio="xMidYMid meet">{bars}</svg>
}
function swap(arr,i,j){if(j<0||j>=arr.length)return arr;const a=[...arr];[a[i],a[j]]=[a[j],a[i]];return a}
export default function CarrelliPersonalizzatiPage(){
 const [state,setState]=useState(blank),[archive,setArchive]=useState(null),[localRows,setLocalRows]=useState([]),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(""),[sectionId,setSectionId]=useState(""),[query,setQuery]=useState(""),[notice,setNotice]=useState(""),[choices,setChoices]=useState([]),[busy,setBusy]=useState(false),[searchCarts,setSearchCarts]=useState("")
 const live=useRef(blank),writeQueue=useRef(Promise.resolve()),scanRef=useRef(null),locked=useRef(false),archiveFile=useRef(null),backupFile=useRef(null)
 useEffect(()=>{
  let alive=true
  Promise.all([memory("get","carts"),memory("get","archive")]).then(([s,a])=>{
   if(!alive)return
   const next=s?validCarts(s):blank;live.current=next;setState(next)
   if(a)setArchive(parseArchive(a))
  }).catch(e=>{if(alive)setStorageError("Memoria locale non accessibile: "+e.message)}).finally(()=>{if(alive)setReady(true)})
  const refresh=()=>getCatalog().then(r=>{if(alive)setLocalRows(r.map(itemFromLocal))})
  refresh();window.addEventListener("catalogo220",refresh)
  return ()=>{alive=false;window.removeEventListener("catalogo220",refresh)}
 },[])
 const local=useMemo(()=>new Map(localRows.map(r=>[r.code,r])),[localRows])
 const pool=useMemo(()=>{
  const m=new Map(localRows.map(r=>[key(r),r]))
  for(const a of archive?.rows||[])m.set(key(a),a)
  return [...m.values()]
 },[localRows,archive])
 const cart=state.carts.find(c=>c.id===state.active)
 const section=cart?.sections.find(s=>s.id===sectionId)||cart?.sections[0]
 const selected=section?.id
 const suggestions=useMemo(()=>{
  const q=norm(query)
  return q.length<2?[]:pool.filter(r=>matches(r,q)).sort((a,b)=>Number(fields(b).includes(q))-Number(fields(a).includes(q))).slice(0,7)
 },[query,pool])
 function persist(next){
  live.current=next;setState(next)
  const p=writeQueue.current.catch(()=>{}).then(()=>memory("put","carts",next))
  writeQueue.current=p
  p.then(()=>setStorageError(""),e=>setStorageError("Salvataggio non riuscito: "+e.message))
  return p
 }
 function edit(fn){
  const s=live.current
  return persist({...s,carts:s.carts.map(c=>c.id===s.active?fn(c):c)})
 }
 function open(c){if(locked.current)return;setQuery("");setNotice("");setChoices([]);setSectionId(c.sections[0].id);persist({...live.current,active:c.id}).catch(()=>{})}
 function create(){
  if(locked.current)return
  const c=newCart(),s=live.current;setSectionId(c.sections[0].id);setQuery("");setChoices([]);setNotice("")
  persist({carts:[c,...s.carts],active:c.id}).catch(()=>{})
 }
 function goList(){if(locked.current)return;setNotice("");setChoices([]);persist({...live.current,active:null}).catch(()=>{})}
 function changeTitle(id,title){edit(c=>({...c,sections:c.sections.map(s=>s.id===id?{...s,title:title.toUpperCase()}:s)})).catch(()=>{})}
 function addSection(){
  const s=newSection();edit(c=>({...c,sections:[...c.sections,s]})).catch(()=>{});setSectionId(s.id);setChoices([]);setNotice("Nuovo titolo selezionato.")
  setTimeout(()=>document.getElementById("cp-title-"+s.id)?.focus(),40)
 }
 function deleteSection(id){
  if(cart.sections.length===1){setNotice("Il carrello deve contenere almeno un titolo.");return}
  if(!window.confirm("Eliminare questo titolo e tutti i suoi materiali?"))return
  const remaining=cart.sections.filter(s=>s.id!==id)
  edit(c=>({...c,sections:c.sections.filter(s=>s.id!==id)})).catch(()=>{});if(selected===id)setSectionId(remaining[0].id)
 }
 function changeOrder(i,j){edit(c=>({...c,sections:swap(c.sections,i,j)})).catch(()=>{})}
 function removeItem(id,code){edit(c=>({...c,sections:c.sections.map(s=>s.id===id?{...s,items:s.items.filter(x=>key(x)!==code)}:s)})).catch(()=>{})}
 function moveItem(id,item,dest){if(id===dest)return;edit(c=>({...c,sections:c.sections.map(s=>s.id===id?{...s,items:s.items.filter(x=>key(x)!==key(item))}:s.id===dest?{...s,items:[...s.items,item]}:s)})).catch(()=>{})}
 function reorderItem(id,i,j){edit(c=>({...c,sections:c.sections.map(s=>s.id===id?{...s,items:swap(s.items,i,j)}:s)})).catch(()=>{})}
 function add(items,sectionTarget=selected,cartTarget=cart?.id){
  if(!items.length||!sectionTarget||!cartTarget||live.current.active!==cartTarget)return
  const current=live.current.carts.find(c=>c.id===cartTarget)
  if(!current?.sections.some(s=>s.id===sectionTarget)){setNotice("Seleziona un titolo valido.");return}
  const result=insertItems(current,sectionTarget,items)
  const s=live.current;persist({...s,carts:s.carts.map(c=>c.id===cartTarget?result.cart:c)}).catch(()=>{})
  setNotice(result.added+" ARTICOLI AGGIUNTI"+(result.skipped?" · "+result.skipped+" GIÀ PRESENTI":"")+".")
  setQuery("");setChoices([]);setTimeout(()=>scanRef.current?.focus(),20)
 }
 async function scan(e){
  e?.preventDefault()
  const q=norm(query),target=selected,cid=cart?.id
  if(!q||!target||locked.current)return
  setChoices([])
  const chapter=archive?.chapters.find(c=>c.code===q)
  if(chapter){add(archive.rows.filter(r=>r.chapter===q),target,cid);return}
  if(/^220V-(?:C|A)\d+$/.test(q)&&!archive){setNotice("Carica una volta l'archivio del catalogo per leggere codici di capitolo e codici interni 220V.");return}
  const exact=pool.filter(r=>norm(r.code)===q||norm(r.sonepar)===q)
  const aliases=exact.length?exact:pool.filter(r=>fields(r).includes(q))
  if(aliases.length===1){add(aliases,target,cid);return}
  if(aliases.length>1){setChoices(aliases);setNotice("Più corrispondenze: scegli l'articolo.");return}
  locked.current=true;setBusy(true)
  try{
   const found=await findDatabase(q)
   if(live.current.active!==cid)return
   if(found.length===1)add(found,target,cid)
   else if(found.length>1){setChoices(found);setNotice("Più corrispondenze: scegli l'articolo.")}
   else setNotice("CODICE NON TROVATO: "+q+". Controlla il codice o carica l'archivio.")
  }catch(e){setNotice(e.message)}finally{locked.current=false;setBusy(false)}
 }
 async function importArchive(file){
  if(!file)return
  try{
   let next
   if(/\.xlsx$/i.test(file.name)){
    const XLSX=await import("xlsx"),wb=XLSX.read(await file.arrayBuffer(),{type:"array"})
    const rows=XLSX.utils.sheet_to_json(wb.Sheets.ARCHIVIO,{header:1,defval:""}).slice(7).filter(r=>r[9]).map(r=>({code:r[9],sonepar:r[8]==="DA CONFERMARE"?"":r[8],brand:r[1],chapterName:r[2],sub:r[3],series:r[4],technical:r[5],description:r[6],ref:r[7],chapter:r[10]}))
    const chapters=XLSX.utils.sheet_to_json(wb.Sheets.CAPITOLI,{header:1,defval:""}).slice(7).filter(r=>r[1]).map(r=>({code:r[1],name:r[2],count:r[3]}))
    next=parseArchive({format:"220v-carrelli-archive-v1",rows,chapters,photos:{}})
   }else next=parseArchive(JSON.parse(await file.text()))
   await memory("put","archive",next);setArchive(next);setNotice("ARCHIVIO CARICATO: "+next.rows.length+" ARTICOLI · "+next.chapters.length+" CAPITOLI.")
  }catch(e){setNotice("ARCHIVIO NON CARICATO: "+(e.message||"file non valido"))}
 }
 async function backup(){
  try{await writeQueue.current;saveFile("220V_Carrelli_Backup.json",{format:"220v-carrelli-backup-v1",state:live.current,archive})}
  catch(e){setNotice("Backup non riuscito: "+e.message)}
 }
 async function restore(file){
  if(!file)return
  try{
   const b=JSON.parse(await file.text())
   if(b.format!=="220v-carrelli-backup-v1")throw Error("File non valido.")
   const incoming=validCarts(b.state),current=live.current
   const existing=new Set(current.carts.map(c=>c.id)),newOnes=incoming.carts.map(c=>existing.has(c.id)?{...c,id:uid(),name:(c.name||"BOZZA")+" (COPIA)"}:c)
   if(b.archive){const a=parseArchive(b.archive);await memory("put","archive",a);setArchive(a)}
   await persist({...current,carts:[...current.carts,...newOnes]})
   setNotice(newOnes.length+" CARRELLI RIPRISTINATI. Nessun carrello sovrascritto.")
  }catch(e){setNotice("BACKUP NON RIPRISTINATO: "+e.message)}
 }
 async function save(){
  if(locked.current)return
  if(!cart.name.trim()){setNotice("SCRIVI IL NOME DEL CARRELLO.");document.getElementById("cp-name")?.focus();return}
  if(cart.sections.some(s=>!s.title.trim())){setNotice("DAI UN NOME A OGNI TITOLO.");document.getElementById("cp-title-"+cart.sections.find(s=>!s.title.trim()).id)?.focus();return}
  try{await persist({...live.current,active:null});setNotice("CARRELLO SALVATO: "+cart.name+".")}
  catch(e){setNotice("Salvataggio non riuscito: "+e.message)}
 }
 function removeCart(c){
  if(!window.confirm("Eliminare il carrello "+(c.name||"SENZA NOME")+"?"))return
  const s=live.current;persist({carts:s.carts.filter(x=>x.id!==c.id),active:s.active===c.id?null:s.active}).catch(()=>{})
 }
 if(!ready)return <section className="cp"><h2>CARRELLI PERSONALIZZATI</h2><p>Caricamento…</p></section>
 return <section className="cp">
  <header className="cp-top cp-noprint"><div><div className="cp-kicker">220V / MATERIALI</div><h2>CARRELLI PERSONALIZZATI</h2></div><button className="cp-primary" onClick={cart?goList:create}>{cart?"TUTTI I CARRELLI":"+ NUOVO CARRELLO"}</button></header>
  <div className="cp-tools cp-noprint"><span className="cp-archive-status">{archive?archive.rows.length.toLocaleString("it-IT")+" ARTICOLI · "+archive.chapters.length+" CAPITOLI":localRows.length?localRows.length.toLocaleString("it-IT")+" ARTICOLI CATALOGO": "RICERCA NEL LISTINO 220V"}</span><button onClick={()=>archiveFile.current?.click()}>{archive?"AGGIORNA ARCHIVIO":"CARICA ARCHIVIO"}</button><button onClick={backup}>BACKUP</button><button onClick={()=>backupFile.current?.click()}>RIPRISTINA</button><input ref={archiveFile} type="file" accept=".json,.xlsx" hidden onChange={e=>{importArchive(e.target.files[0]);e.target.value=""}}/><input ref={backupFile} type="file" accept=".json" hidden onChange={e=>{restore(e.target.files[0]);e.target.value=""}}/></div>
  {!archive&&<p className="cp-help cp-noprint">Per i codici dei capitoli e i codici interni 220V, carica una sola volta l'archivio del catalogo. I codici normali funzionano anche dal listino.</p>}
  {storageError&&<div className="cp-error cp-noprint" role="alert">{storageError} · Scarica un backup.</div>}
  {!cart?<div className="cp-noprint">
   {notice&&<p role="status" className="cp-notice">{notice}</p>}
   <input aria-label="Cerca carrello" placeholder="CERCA CARRELLO" value={searchCarts} onChange={e=>setSearchCarts(e.target.value.toUpperCase())}/>
   <div className="cp-list">{state.carts.filter(c=>norm(c.name||"BOZZA SENZA NOME").includes(norm(searchCarts))).map(c=><article key={c.id} className="cp-cartcard"><button className="cp-open" onClick={()=>open(c)}><strong>{c.name||"BOZZA SENZA NOME"}</strong><span>{c.sections.length} TITOLI · {count(c)} ARTICOLI</span></button><button aria-label={"Elimina "+(c.name||"bozza")} className="cp-danger" onClick={()=>removeCart(c)}>ELIMINA</button></article>)}</div>
   {!state.carts.length&&<div className="cp-empty"><strong>NESSUN CARRELLO</strong><p>Crea il primo carrello, aggiungi un titolo e leggi i codici dei materiali.</p><button className="cp-primary" onClick={create}>+ NUOVO CARRELLO</button></div>}
   <p className="cp-help">I carrelli vengono salvati automaticamente su questo dispositivo. Usa BACKUP per conservarli o spostarli su un altro computer.</p>
  </div>:<>
   <div className="cp-editor cp-noprint"><label htmlFor="cp-name">NOME CARRELLO</label><input id="cp-name" placeholder="ES. SCHNEIDER" value={cart.name} onChange={e=>{const name=e.target.value.toUpperCase();edit(c=>({...c,name})).catch(()=>{})}}/><div className="cp-summary"><strong>{count(cart)} ARTICOLI · {cart.sections.length} TITOLI</strong><div><button onClick={()=>window.print()}>STAMPA / PDF</button><button className="cp-primary" onClick={save}>SALVA CARRELLO</button></div></div></div>
   <h1 className="cp-printtitle">{cart.name||"CARRELLO"}</h1>
   {cart.sections.map((s,i)=><article key={s.id} className={"cp-section "+(s.id===selected?"is-selected":"")}>
    <div className="cp-sectionhead"><div className="cp-noprint cp-sectionedit"><input id={"cp-title-"+s.id} aria-label={"Nome titolo "+(i+1)} placeholder="SCRIVI TITOLO" value={s.title} onChange={e=>changeTitle(s.id,e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();setSectionId(s.id);setChoices([]);scanRef.current?.focus()}}}/><button type="button" className={s.id===selected?"cp-active":"cp-select"} onClick={()=>{setSectionId(s.id);setNotice("");setChoices([]);scanRef.current?.focus()}}>{s.id===selected?"SELEZIONATO":"SELEZIONA"}</button><button aria-label="Sposta titolo in alto" disabled={i===0} onClick={()=>changeOrder(i,i-1)}>↑</button><button aria-label="Sposta titolo in basso" disabled={i===cart.sections.length-1} onClick={()=>changeOrder(i,i+1)}>↓</button><button aria-label="Elimina titolo" className="cp-danger" disabled={cart.sections.length===1} onClick={()=>deleteSection(s.id)}>×</button></div><h2 className="cp-printtitle">{s.title||"TITOLO "+(i+1)}</h2><span className="cp-sectioncount">{s.items.length} ART.</span></div>
    {!s.items.length&&<p className="cp-empty-section cp-noprint">Nessun materiale. Seleziona questo titolo e leggi i codici.</p>}
    {s.items.map((item,j)=><div className="cp-item" key={key(item)}>
     <ProductPhoto item={item} archive={archive} local={local}/>
     <div className="cp-itemtext"><strong>{[item.series||item.brand,item.description].filter(Boolean).join(" · ")}</strong>{item.technical&&<div className="cp-technical">{item.technical}</div>}<div className="cp-code">{item.code}{item.ref&&item.ref!==item.code?" · RIF. "+item.ref:""}{item.code.startsWith("220V-A")?" · CODICE INTERNO":""}</div></div>
     <PrintBarcode code={item.code}/><div className="cp-itemactions cp-noprint">{cart.sections.length>1&&<select aria-label={"Sposta "+item.code+" in un altro titolo"} value={s.id} onChange={e=>moveItem(s.id,item,e.target.value)}>{cart.sections.map((t,k)=><option key={t.id} value={t.id}>{t.id===s.id?"SPOSTA…":t.title||"TITOLO "+(k+1)}</option>)}</select>}<button aria-label={"Sposta in alto "+item.code} disabled={j===0} onClick={()=>reorderItem(s.id,j,j-1)}>↑</button><button aria-label={"Sposta in basso "+item.code} disabled={j===s.items.length-1} onClick={()=>reorderItem(s.id,j,j+1)}>↓</button><button className="cp-danger" aria-label={"Elimina "+item.code} onClick={()=>removeItem(s.id,key(item))}>×</button></div>
    </div>)}
   </article>)}
   <div className="cp-scan cp-noprint">
    <div className="cp-scan-head"><label htmlFor="cp-target">AGGIUNGI AL TITOLO</label><select id="cp-target" value={selected||""} onChange={e=>{setSectionId(e.target.value);setChoices([]);scanRef.current?.focus()}}>{cart.sections.map((s,i)=><option key={s.id} value={s.id}>{s.title||"TITOLO "+(i+1)}</option>)}</select><button onClick={addSection}>+ AGGIUNGI TITOLO</button></div>
    <form className="cp-scan-form" onSubmit={scan}><input ref={scanRef} aria-label="Codice articolo o capitolo" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="SCANSIONA O SCRIVI IL CODICE" value={query} onChange={e=>{setQuery(e.target.value.toUpperCase());setChoices([])}}/><button className="cp-primary" type="submit" disabled={busy||!norm(query)}>{busy?"RICERCA…":"AGGIUNGI"}</button></form>
    {notice&&<div role="status" className="cp-notice">{notice}</div>}
    {(choices.length>0||suggestions.length>0)&&<div className="cp-suggestions">{(choices.length?choices:suggestions).map(x=><button type="button" className="cp-result" key={key(x)} disabled={busy} onClick={()=>add([x])}><ProductPhoto item={x} archive={archive} local={local}/><span><b>{x.code}</b><br/>{[x.brand,x.series,x.description].filter(Boolean).join(" · ")}</span><b>+</b></button>)}</div>}
   </div>
   <div className="cp-bottom cp-noprint"><button className="cp-primary" onClick={save}>SALVA CARRELLO</button></div>
  </>}
 </section>
}
