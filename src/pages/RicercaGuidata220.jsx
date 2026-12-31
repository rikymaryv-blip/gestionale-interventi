import {useEffect,useMemo,useRef,useState} from "react"
import Foto220,{haFoto} from "./Foto220"
import "./RicercaGuidata220.css"
import {useCatalog,importCatalog220} from "./Catalogo220"
import {text,norm,cmp,uniq,labels,fromFull,mergeRows,matchQuery,rowMatch,typeMatch,uniqueValues,typesOf,guessFamily,fieldsFor} from "./ricercaAdattiva220"

const SITE="https://catalogo-220v-ambienti-nsefj7.riky-maryv.chatgpt.site"
const STORAGE="220v.guidedCatalog.v1"
const FORMAT="220v-guided-materials-v1"
const safePhoto=value=>{try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="ita-sonita.mo.cloudinary.net"?u.href:""}catch{return ""}}
function validate(raw){
 if(raw?.format!==FORMAT||!Array.isArray(raw.rows)||!Array.isArray(raw.envs)||raw.rows.length>20000||raw.envs.length>200)throw Error("Archivio non valido.")
 const rows=raw.rows.map(r=>{
  const id=text(r.id),code=text(r.code).toUpperCase(),description=text(r.description)
  if(!id||!code||code==="BOLLA"||code.length>120||!description||description.length>1000)throw Error("Articolo non valido.")
  const attributes=Object.fromEntries(Object.entries(r.attributes||{}).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)&&typeof v==="string"&&v.length<=160))
  attributes.brand=text(r.brand)||attributes.brand||"Non indicato"
  return {id,code,description,brand:attributes.brand,group:text(r.group),manufacturer:text(r.manufacturer),purchase:["yes","no"].includes(r.purchase)?r.purchase:"unknown",unit:text(r.unit),multiplier:text(r.multiplier),packLabel:text(r.packLabel),photo:safePhoto(r.photo),attributes,fields:uniq((Array.isArray(r.fields)?r.fields:[]).filter(k=>typeof k==="string"&&Object.hasOwn(attributes,k)))}
 })
 const ids=new Set(rows.map(r=>r.id))
 if(ids.size!==rows.length)throw Error("Righe duplicate nell’archivio.")
 const envs=raw.envs.map(a=>({id:text(a.id),name:text(a.name),carts:(Array.isArray(a.carts)?a.carts:[]).map(c=>({id:text(c.id),name:text(c.name),ids:uniq((Array.isArray(c.ids)?c.ids:[]).filter(id=>ids.has(id)))})).filter(c=>c.id&&c.name&&c.ids.length)})).filter(a=>a.id&&a.name&&a.carts.length)
 if(new Set(envs.map(a=>a.id)).size!==envs.length||envs.some(a=>new Set(a.carts.map(c=>c.id)).size!==a.carts.length))throw Error("Carrelli duplicati nell’archivio.")
 const names=Object.fromEntries(Object.entries(raw.labels||{}).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)&&typeof v==="string"&&v.length<=100))
 return {format:FORMAT,updatedAt:text(raw.updatedAt),rows,envs,labels:names}
}
function cached(){try{return validate(JSON.parse(localStorage.getItem(STORAGE)||"null"))}catch{return null}}
function ProductPhoto({row}){
 const [failed,setFailed]=useState(false)
 if((safePhoto(row.photo)||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.photo))&&!failed)return <img className="rg-photo" src={row.photo} alt={"Foto "+row.code} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
 if(haFoto(row.code))return <Foto220 codice={row.code} size={66}/>
 return <span className="rg-photo rg-no-photo">FOTO NON DISPONIBILE</span>
}
const uniqueCodes=rows=>[...new Map(rows.map(r=>[r.code,r])).values()]
const qnum=v=>Number(String(v).replace(",","."))
export default function RicercaGuidata220({onInsert,onClose,disabled,existing=[]}){
 const [data,setData]=useState(cached),[env,setEnv]=useState(""),[cart,setCart]=useState(""),[filters,setFilters]=useState({}),[q,setQ]=useState(""),[only,setOnly]=useState(false),[selected,setSelected]=useState({}),[limit,setLimit]=useState(40),[message,setMessage]=useState(""),[merge,setMerge]=useState(false),[expanded,setExpanded]=useState({})
 const [familyFilter,setFamilyFilter]=useState(null),[catalogBusy,setCatalogBusy]=useState(false)
 const complete=useCatalog()
 const fullRows=useMemo(()=>complete.map(fromFull).filter(Boolean),[complete])
 const other=useRef(null),nonce=useRef(null)
 const accept=raw=>{
  try{const parsed=validate(raw);setData(parsed);let saved=true;try{localStorage.setItem(STORAGE,JSON.stringify(parsed))}catch{saved=false}
   setEnv("");setCart("");setFilters({});setFamilyFilter(null);setQ("");setSelected({});setLimit(40);setExpanded({})
   setMessage((parsed.rows.length?"Catalogo collegato · "+uniqueCodes(parsed.rows).length+" articoli.":"Catalogo collegato, ma non contiene carrelli attivi.")+(saved?"":" Memoria piena: disponibile solo in questa sessione."));return true
  }catch(e){setMessage("Collegamento non riuscito: "+e.message);return false}
 }
 useEffect(()=>{
  const receive=e=>{
   if(e.origin!==SITE||e.source!==other.current||!nonce.current||e.data?.type!=="220v-guided-catalog"||e.data?.nonce!==nonce.current)return
   if(accept(e.data.payload)){e.source.postMessage({type:"220v-guided-ack",nonce:nonce.current},SITE);nonce.current=null}
  }
  window.addEventListener("message",receive)
  return ()=>window.removeEventListener("message",receive)
 },[])
 function connect(){
  if(selectedCount&&!confirm("Aggiornare i carrelli? Le spunte non ancora inserite verranno azzerate."))return
  const n=crypto.randomUUID();nonce.current=n;other.current=window.open(SITE+"/#collega-interventi="+n,"220v-collega-catalogo")
  if(!other.current){setMessage("Consenti l’apertura di nuove schede, oppure importa il file JSON dal catalogo.");return}
  setMessage("Nella nuova scheda premi COLLEGA ORA, poi torna qui. Se il collegamento è bloccato, usa SALVA CATALOGO JSON.")
 }
 async function file(e){
  const f=e.target.files?.[0];e.target.value="";if(!f)return
  if(selectedCount&&!confirm("Importare il nuovo catalogo? Le spunte non ancora inserite verranno azzerate."))return
  try{if(f.size>15000000)throw Error("File troppo grande.");const raw=JSON.parse(await f.text());if(raw.format==="220v-5014-v1"){setCatalogBusy(true);try{const n=await importCatalog220(f);setEnv("");setCart("");setSelected({});reset();setMessage("Archivio completo collegato · "+n+" articoli. I carrelli esistenti sono conservati.")}finally{setCatalogBusy(false)}}else accept(raw)}catch(err){setMessage("Importazione non riuscita: "+err.message)}
 }
 const currentEnv=data?.envs.find(a=>a.id===env)
 const currentCart=currentEnv?.carts.find(c=>c.id===cart)
 const byId=useMemo(()=>new Map((data?.rows||[]).map(r=>[r.id,r])),[data])
 const all=useMemo(()=>mergeRows(fullRows,data?.rows||[]),[fullRows,data])
 const base=useMemo(()=>{
  if(!currentEnv)return all
  const ids=currentCart?.ids||uniq(currentEnv.carts.flatMap(c=>c.ids))
  const guided=ids.map(id=>byId.get(id)).filter(Boolean)
  const codes=new Set(guided.map(r=>r.code))
  return mergeRows(fullRows.filter(r=>codes.has(r.code)),guided)
 },[all,currentEnv,currentCart,byId,fullRows])
 const queried=useMemo(()=>base.filter(r=>(!only||r.purchase==="yes")&&matchQuery(r,q)),[base,q,only])
 const families=useMemo(()=>typesOf(queried),[queried])
 const automatic=useMemo(()=>guessFamily(q,queried),[q,queried])
 const familyText=familyFilter?.value??automatic
 const familyRows=useMemo(()=>queried.filter(r=>!familyText||(familyFilter?.exact||familyFilter===null?norm(r.family)===norm(familyText):typeMatch(r.family,familyText))),[queried,familyText,familyFilter])
 // Quando un produttore identifica una sola famiglia, adatta anche i filtri alla famiglia rimanente.
 const brandRows=filters.brand?.value?familyRows.filter(r=>rowMatch(r,'brand',filters.brand)):familyRows
 const narrowed=brandRows.length&&typesOf(brandRows).length===1?brandRows:familyRows
 const fieldKeys=useMemo(()=>{const keys=fieldsFor(narrowed);return typesOf(familyRows).length>1&&filters.brand?.value?uniq(["brand",...keys]):keys},[narrowed,familyRows,filters.brand])
 const activeFilters=Object.entries(filters).filter(([k])=>fieldKeys.includes(k))
 const filtered=familyRows.filter(r=>activeFilters.every(([k,v])=>rowMatch(r,k,v)))
 const results=uniqueCodes(filtered)
 const selectedRows=Object.values(selected),selectedCount=selectedRows.length
 const existingCodes=new Set(existing.map(m=>text(m.codice).toUpperCase()))
 const valid=selectedRows.every(r=>Number.isFinite(qnum(r.qty))&&qnum(r.qty)>0&&qnum(r.qty)<=1000000)
 function reset(){setFilters({});setFamilyFilter(null);setQ("");setExpanded({});setLimit(40)}
 function query(value){setQ(value);setFamilyFilter(null);setFilters({});setExpanded({});setLimit(40)}
 function typeFamily(value,exact=false){setFamilyFilter({value,exact});setFilters({});setExpanded({});setLimit(40)}
 function chooseEnv(id){setEnv(id);setCart("");reset()}
 function chooseCart(id){setCart(id);reset()}
 function setFilter(k,value,exact=false){setFilters(prev=>({...prev,[k]:{value,exact}}));setLimit(40)}
 function toggle(r){setSelected(prev=>{const next={...prev};if(next[r.code])delete next[r.code];else next[r.code]={...r,qty:"1"};return next})}
 function qty(r,v){setSelected(prev=>({...prev,[r.code]:{...(prev[r.code]||r),qty:v}}))}
 function submit(){
  if(disabled||!selectedCount||!valid)return
  const rows=selectedRows.map(r=>({codice:r.code,descrizione:r.description,quantita:qnum(r.qty)}))
  if(onInsert(rows,merge)!==false){setSelected({});setMessage("Materiali aggiunti. Salva l’intervento per registrarli.");onClose?.()}
 }
 return <section className="rg-shell" aria-label="Ricerca guidata 220V" onKeyDown={e=>{if(e.key==="Enter"&&e.target.tagName==="INPUT")e.preventDefault()}}>
  <header className="rg-header"><div><strong>RICERCA GUIDATA 220V</strong><small>ARCHIVIO COMPLETO · AMBIENTI DI LAVORO · CARRELLI</small></div><button type="button" className="rg-btn rg-light" onClick={()=>{if(!selectedCount||confirm("Chiudere e annullare le spunte non inserite?"))onClose?.()}}>CHIUDI</button></header>
  <div className="rg-tools">
   <button type="button" className="rg-btn rg-primary" onClick={connect}>{data?"AGGIORNA DAI MIEI AMBIENTI":"COLLEGA I MIEI AMBIENTI DI LAVORO"}</button>
   <label className="rg-btn rg-light rg-file">{catalogBusy?"CARICAMENTO...":complete.length?"IMPORTA CATALOGO JSON":"CARICA ARCHIVIO COMPLETO (JSON)"}<input disabled={catalogBusy} type="file" accept=".json,application/json" onChange={file}/></label>
   <span className="rg-muted">{all.length.toLocaleString("it-IT")} CODICI UNICI{complete.length?" · "+complete.length.toLocaleString("it-IT")+" NELL’ARCHIVIO COMPLETO":""}{data?" · "+data.envs.length+" AMBIENTI":""}</span>
  </div>
  {message&&<p className="rg-msg" role="status">{message}</p>}
  {!complete.length&&<p className="rg-empty">Per cercare anche nei materiali non inseriti nei carrelli, carica una sola volta il file Catalogo_220V.json (4.972 articoli). Se lo avevi già caricato nel gestionale su questo browser, viene recuperato automaticamente.</p>}
  {!all.length?<p className="rg-empty">Carica l’archivio completo o collega i tuoi ambienti di lavoro per iniziare.</p>:<>
   <div className="rg-context"><label>AMBITO DI RICERCA<select value={currentEnv?.id||""} onChange={e=>chooseEnv(e.target.value)}><option value="">TUTTI I MATERIALI ({all.length.toLocaleString("it-IT")})</option>{(data?.envs||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{currentEnv&&<label>CARRELLO<select value={currentCart?.id||""} onChange={e=>chooseCart(e.target.value)}><option value="">TUTTI I CARRELLI</option>{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</div>
   <div className="rg-layout">
    <div className="rg-panel">
     <div className="rg-title"><h3>{currentCart?.name||(currentEnv?"RICERCA NEI CARRELLI":"RICERCA MATERIALI")}</h3><button type="button" className="rg-btn rg-light" onClick={reset}>AZZERA</button></div>
     <label className="rg-filter">CERCA CODICE O DESCRIZIONE<input type="search" value={q} placeholder="SCRIVI..." onChange={e=>query(e.target.value)}/></label>
     {(families.length>1||familyFilter!==null)&&<div className="rg-filter"><label>TIPO DI MATERIALE<input type="search" value={familyText} placeholder="SCRIVI O SCEGLI..." onChange={e=>typeFamily(e.target.value)}/></label><div className="rg-chips">{families.filter(f=>familyFilter===null||familyFilter.exact||typeMatch(f,familyText)).slice(0,expanded.family?undefined:8).map(f=><button type="button" className={"rg-chip"+(norm(familyText)===norm(f)?" rg-active":"")} key={f} onClick={()=>typeFamily(f,true)}>{f}</button>)}{families.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,family:!p.family}))}>{expanded.family?"MENO":"ALTRI TIPI"}</button>}{familyText&&<button type="button" className="rg-chip" onClick={()=>typeFamily("")}>TUTTI I TIPI</button>}</div></div>}
     {fieldKeys.map(k=>{
      const compatible=familyRows.filter(r=>activeFilters.every(([key,v])=>key===k||rowMatch(r,key,v)))
      const opts=uniqueValues(compatible.map(r=>r.attributes[k])).sort(cmp.compare)
      const typed=filters[k]?.value||"",shown=opts.filter(v=>!typed||rowMatch({attributes:{[k]:v}},k,{value:typed})),list=expanded[k]?shown:shown.slice(0,8)
      // Non mostrare campi privi di valori; un filtro attivo resta sempre modificabile.
      if(!opts.length&&!typed)return null
      const label=labels[k]||data?.labels?.[k]||k
      return <div key={k} className="rg-filter"><label>{label.toUpperCase()}<input aria-label={label} type="search" autoComplete="off" placeholder="SCRIVI O SCEGLI..." value={typed} onChange={e=>setFilter(k,e.target.value)}/></label><div className="rg-chips">{list.map(v=><button type="button" className={"rg-chip"+(filters[k]?.exact&&typed===v?" rg-active":"")} aria-pressed={!!filters[k]?.exact&&typed===v} key={v} onClick={()=>setFilter(k,typed===v&&filters[k]?.exact?"":v,true)}>{v}</button>)}{shown.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,[k]:!p[k]}))}>{expanded[k]?"MENO":"ALTRI "+(shown.length-8)}</button>}</div></div>
     })}
    </div>
    <div className="rg-panel rg-results"><div className="rg-title"><h3>MATERIALI TROVATI</h3><strong className="rg-count">{results.length} ARTICOLI</strong></div>
     <label className="rg-check"><input type="checkbox" checked={only} onChange={e=>{setOnly(e.target.checked);setLimit(40)}}/> SOLO GIÀ ACQUISTATI</label>
     <div className="rg-tools"><button type="button" className="rg-btn rg-light" onClick={()=>setSelected(p=>{const next={...p};for(const r of results)if(!next[r.code])next[r.code]={...r,qty:"1"};return next})} disabled={!results.length}>SPUNTA RISULTATI</button><button type="button" className="rg-btn rg-light" onClick={()=>setSelected({})} disabled={!selectedCount}>DESELEZIONA</button></div>
     {!results.length&&<p className="rg-empty">Nessun materiale corrispondente. Azzera i filtri.</p>}
     {results.slice(0,limit).map(r=><article key={r.code} className={"rg-product"+(selected[r.code]?" rg-selected":"")}><input type="checkbox" aria-label={"Seleziona "+r.code} checked={!!selected[r.code]} onChange={()=>toggle(r)}/><ProductPhoto row={r}/><div className="rg-desc"><strong>{r.code}</strong><b>{uniq([r.brand,...(r.fields||[]).filter(k=>k!=="brand").map(k=>r.attributes[k]).filter(Boolean)]).slice(0,5).join(" · ")}</b><span>{r.description}</span>{(r.packLabel||r.multiplier||r.unit)&&<small>{[r.packLabel,r.multiplier,r.unit].filter(Boolean).join(" · ")}</small>}<span className={"rg-badge "+(r.purchase==="yes"?"rg-yes":"")}>{r.purchase==="yes"?"GIÀ ACQUISTATO":r.purchase==="no"?"NON ACQUISTATO":"ACQUISTO DA VERIFICARE"}</span>{existingCodes.has(r.code)&&<small className="rg-muted">GIÀ NELL’INTERVENTO</small>}</div><label className="rg-qty">Q.TÀ<input type="number" min="0.001" max="1000000" step="any" inputMode="decimal" aria-label={"Quantità "+r.code} value={selected[r.code]?.qty??"1"} onChange={e=>qty(r,e.target.value)} onFocus={e=>e.target.select()}/></label></article>)}
     {results.length>limit&&<button className="rg-btn rg-light" type="button" onClick={()=>setLimit(n=>n+40)}>MOSTRA ALTRI MATERIALI</button>}
    </div>
   </div>
   {selectedCount>0&&<div className="rg-summary"><strong>{selectedCount} MATERIALI SELEZIONATI</strong><div className="rg-picked">{selectedRows.map(r=><div key={r.code}><span><b>{r.code}</b> {r.description}</span><input type="number" step="any" min="0.001" aria-label={"Quantità selezionata "+r.code} value={r.qty} onChange={e=>qty(r,e.target.value)}/><button type="button" className="rg-chip" aria-label={"Togli "+r.code} onClick={()=>toggle(r)}>×</button></div>)}</div><label className="rg-check"><input type="checkbox" checked={merge} onChange={e=>setMerge(e.target.checked)}/> SOMMA LE QUANTITÀ DEI CODICI GIÀ PRESENTI</label><p className="rg-muted">Indica i pezzi o metri effettivamente utilizzati. Non vengono moltiplicati automaticamente per la confezione.</p><button type="button" className="rg-btn rg-green" disabled={disabled||!valid} onClick={submit}>INSERISCI NELL’INTERVENTO</button>{!valid&&<p className="rg-msg">Controlla le quantità.</p>}</div>}
  </>}
 </section>
}
