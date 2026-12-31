import {useEffect,useMemo,useRef,useState,useId} from "react"
import {createPortal} from "react-dom"
import {supabase} from "../supabaseClient"
import useFontiMateriali220 from "./useFontiMateriali220"
import {scopes,scopeLabel,materialKey,latestMaterials,makeIndex,filterDocs,docsWithMatches,rowsForDocs,docDate,sortByLabels,catalogFromArchive} from "./fontiMateriali220"
import Foto220,{haFoto} from "./Foto220"
import "./RicercaGuidata220.css"
import {useCatalog,importCatalog220} from "./Catalogo220"
import {text,norm,cmp,uniq,labels,fromFull,mergeRows,matchQuery,rowMatch,typeMatch,uniqueValues,typesOf,guessFamily,fieldsFor,matchingFamilies} from "./ricercaAdattiva220"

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
 const [failed,setFailed]=useState(false),[fallback,setFallback]=useState(false)
 if(haFoto(row.code)&&!fallback)return <Foto220 codice={row.code} size={66} onUnavailable={()=>setFallback(true)}/>
 if((safePhoto(row.photo)||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.photo))&&!failed)return <img className="rg-photo" src={row.photo} alt={"Foto "+row.code} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
 return <span className="rg-photo rg-no-photo">FOTO NON DISPONIBILE</span>
}
const uniqueCodes=rows=>[...new Map(rows.map(r=>[r.code,r])).values()]
const qnum=v=>Number(String(v).replace(",","."))
const baseDocFilters={name:'',creator:'',dateFrom:'',dateTo:'',cartType:''}
const formatDate=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—'
function SearchField({label,value,onChange,options=[],placeholder='SCRIVI O SCEGLI...'}){
 const id=useId()
 const suggestions=options.filter(v=>norm(v).includes(norm(value))).slice(0,70)
 return <label className="rg-filter">{label}<input type="search" list={id} autoComplete="off" placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/><datalist id={id}>{suggestions.map(v=><option key={v} value={v}/>)}</datalist></label>
}
export default function RicercaGuidata220({onInsert,onClose,disabled,existing=[],initialScope='all'}){
 const [data,setData]=useState(cached),[env,setEnv]=useState(''),[cart,setCart]=useState(''),[filters,setFilters]=useState({}),[q,setQ]=useState(''),[only,setOnly]=useState(false),[selected,setSelected]=useState({}),[limit,setLimit]=useState(50),[message,setMessage]=useState(''),[merge,setMerge]=useState(false),[expanded,setExpanded]=useState({})
 const [scope,setScope]=useState(scopes.some(([k])=>k===initialScope)?initialScope:'all'),[docFilters,setDocFilters]=useState(baseDocFilters),[docId,setDocId]=useState(''),[docLimit,setDocLimit]=useState(25)
 const [familyFilter,setFamilyFilter]=useState(null),[catalogBusy,setCatalogBusy]=useState(false)
 const [saveOpen,setSaveOpen]=useState(false),[saveEnv,setSaveEnv]=useState(''),[saveCart,setSaveCart]=useState(''),[saving,setSaving]=useState(false)
 const complete=useCatalog(),sources=useFontiMateriali220()
 const fullRows=useMemo(()=>complete.map(fromFull).filter(Boolean),[complete])
 const archive=useMemo(()=>{
  if(!sources.recent||sources.recent===sources.archive)return sources.archive
  const docs=new Map(sources.archive.documents.map(d=>[d.id,d]));for(const d of sources.recent.documents)docs.set(d.id,d)
  return {documents:[...docs.values()],favorites:sources.archive.favorites}
 },[sources.archive,sources.recent])
 const cloud=useMemo(()=>catalogFromArchive(archive,safePhoto),[archive])
 const catalog=useMemo(()=>mergeRows(fullRows,[...(data?.rows||[]),...cloud.rows]),[fullRows,data,cloud])
 const envs=useMemo(()=>{const byName=new Map((data?.envs||[]).map(e=>[norm(e.name),e]));for(const e of cloud.envs){const prior=byName.get(norm(e.name)),carts=new Map((prior?.carts||[]).map(c=>[norm(c.name),c]));for(const c of e.carts)carts.set(norm(c.name),c);byName.set(norm(e.name),{...e,carts:[...carts.values()]})}return [...byName.values()].sort((a,b)=>cmp.compare(a.name,b.name))},[data,cloud])
 const index=useMemo(()=>makeIndex(catalog,archive,sources.brands),[catalog,archive,sources.brands])
 const all=useMemo(()=>[...index.values()],[index])
 const selectedRows=Object.values(selected),selectedCount=selectedRows.length
 const other=useRef(null),nonce=useRef(null)
 const accept=raw=>{
  try{const parsed=validate(raw);setData(parsed);let saved=true;try{localStorage.setItem(STORAGE,JSON.stringify(parsed))}catch{saved=false}
   setEnv('');setCart('');setFilters({});setFamilyFilter(null);setQ('');setSelected({});setLimit(50);setExpanded({})
   setMessage((parsed.rows.length?'Catalogo collegato · '+uniqueCodes(parsed.rows).length+' articoli.':'Catalogo collegato, ma non contiene carrelli attivi.')+(saved?'':' Memoria piena: disponibile solo in questa sessione.'));return true
  }catch(e){setMessage('Collegamento non riuscito: '+e.message);return false}
 }
 useEffect(()=>{
  const receive=e=>{if(e.origin!==SITE||e.source!==other.current||!nonce.current||e.data?.type!=='220v-guided-catalog'||e.data?.nonce!==nonce.current)return;if(accept(e.data.payload)){e.source.postMessage({type:'220v-guided-ack',nonce:nonce.current},SITE);nonce.current=null}}
  window.addEventListener('message',receive);const old=document.body.style.overflow;document.body.style.overflow='hidden'
  return ()=>{window.removeEventListener('message',receive);document.body.style.overflow=old}
 },[])
 function connect(){
  if(selectedCount&&!confirm('Aggiornare i carrelli? Le spunte non ancora inserite verranno azzerate.'))return
  const n=crypto.randomUUID();nonce.current=n;other.current=window.open(SITE+'/#collega-interventi='+n,'220v-collega-catalogo')
  if(!other.current){setMessage('Consenti l’apertura di nuove schede, oppure importa il file JSON dal catalogo.');return}
  setMessage('Nella nuova scheda premi COLLEGA ORA, poi torna qui. Se il collegamento è bloccato, usa SALVA CATALOGO JSON.')
 }
 async function file(e){
  const f=e.target.files?.[0];e.target.value='';if(!f)return
  if(selectedCount&&!confirm('Importare il nuovo catalogo? Le spunte non ancora inserite verranno azzerate.'))return
  try{if(f.size>15000000)throw Error('File troppo grande.');const raw=JSON.parse(await f.text());if(raw.format==='220v-5014-v1'){setCatalogBusy(true);try{const n=await importCatalog220(f);setEnv('');setCart('');setSelected({});reset();setMessage('Archivio completo collegato · '+n+' articoli. I carrelli esistenti sono conservati.')}finally{setCatalogBusy(false)}}else accept(raw)}catch(err){setMessage('Importazione non riuscita: '+err.message)}
 }
 const docMode=scope==='bolle'||scope==='carrelli'
 const sourceDocs=useMemo(()=>docMode?archive.documents.filter(d=>d.kind===scope):[],[archive,scope,docMode])
 const candidateDocs=useMemo(()=>docMode?filterDocs(sourceDocs,scope,docFilters):[],[sourceDocs,scope,docFilters,docMode])
 const currentEnv=envs.find(a=>a.id===env),currentCart=currentEnv?.carts.find(c=>c.id===cart)
 const byId=useMemo(()=>new Map([...(data?.rows||[]),...cloud.rows].map(r=>[r.id,r])),[data,cloud])
 const base=useMemo(()=>{
  if(docMode)return rowsForDocs(candidateDocs,index)
  if(scope==='preferiti')return archive.favorites.map(r=>index.get(r.key)).filter(Boolean)
  if(scope==='catalogo'){
   if(!currentEnv)return catalog.map(r=>index.get(materialKey(r))).filter(Boolean)
   const ids=currentCart?.ids||uniq(currentEnv.carts.flatMap(c=>c.ids));return uniq(ids.map(id=>byId.get(id)).filter(Boolean).map(materialKey)).map(key=>index.get(key)).filter(Boolean)
  }
  return all
 },[docMode,candidateDocs,index,scope,archive,catalog,currentEnv,currentCart,byId,all])
 const queried=useMemo(()=>base.filter(r=>(!only||r.purchase==='yes')&&matchQuery(r,q)&&(!/^magnetotermic[oi]$/.test(norm(q))||/^magnetotermici\b/i.test(r.family))),[base,q,only])
 const families=useMemo(()=>typesOf(queried),[queried]),automatic=useMemo(()=>guessFamily(q,queried),[q,queried])
 const familyText=familyFilter?.value??automatic
 const familyOptions=useMemo(()=>matchingFamilies(families,familyText,!!familyFilter?.exact||familyFilter===null),[families,familyText,familyFilter])
 const familyRows=useMemo(()=>queried.filter(r=>!familyText||(familyFilter?.exact||familyFilter===null?norm(r.family)===norm(familyText):typeMatch(r.family,familyText))),[queried,familyText,familyFilter])
 const brandRows=filters.brand?.value?familyRows.filter(r=>rowMatch(r,'brand',filters.brand)):familyRows
 const narrowed=brandRows.length&&typesOf(brandRows).length===1?brandRows:familyRows
 const fieldKeys=useMemo(()=>{const keys=fieldsFor(narrowed,scope==='catalogo'&&!!currentCart);return typesOf(familyRows).length>1&&filters.brand?.value?uniq(['brand',...keys]):keys},[narrowed,familyRows,filters.brand,scope,currentCart])
 const activeFilters=Object.entries(filters).filter(([k,v])=>fieldKeys.includes(k)&&text(v.value))
 const filtered=useMemo(()=>familyRows.filter(r=>activeFilters.every(([k,v])=>rowMatch(r,k,v))),[familyRows,filters,fieldKeys])
 const filteredKeys=useMemo(()=>new Set(filtered.map(r=>r.key)),[filtered])
 const matchingDocs=useMemo(()=>docMode?docsWithMatches(candidateDocs,filteredKeys):[],[docMode,candidateDocs,filteredKeys])
 const openDoc=matchingDocs.find(d=>d.id===docId)
 const hasSearch=!!text(q)||!!familyFilter?.value||activeFilters.length>0||only||Object.values(docFilters).some(Boolean)
 const idleRecent=(scope==='all'||scope==='bolle')&&!hasSearch&&!openDoc
 const actualRecent=useMemo(()=>latestMaterials(sources.recent||archive),[sources.recent,archive])
 const recentRows=useMemo(()=>actualRecent.map(({line,doc})=>{const r=index.get(line.key);return r?{...r,description:line.description||r.description,document:doc,originalQty:line.originalQty}:null}).filter(Boolean),[actualRecent,index])
 const scopedRows=useMemo(()=>{
  if(!openDoc)return filtered
  const byKey=new Map();for(const line of openDoc.matches){const prior=byKey.get(line.key),n=Number(line.originalQty);if(prior){prior.originalQty+=Number.isFinite(n)?n:0;continue}const row=index.get(line.key);if(row)byKey.set(line.key,{...row,description:line.description||row.description,document:openDoc,originalQty:Number.isFinite(n)?n:0})}
  return [...byKey.values()]
 },[openDoc,filtered,index])
 const results=idleRecent?recentRows:scopedRows
 const existingCodes=new Set(existing.map(materialKey))
 const valid=selectedRows.every(r=>Number.isFinite(qnum(r.qty))&&qnum(r.qty)>0&&qnum(r.qty)<=1000000)
 function clearTechnical(){setFilters({});setFamilyFilter(null);setExpanded({});setLimit(50);setDocLimit(25)}
 function reset(){clearTechnical();setQ('');setOnly(false);setDocFilters(baseDocFilters);setDocId('');setEnv('');setCart('')}
 function chooseScope(k){if(k===scope)return;setScope(k);setDocFilters(baseDocFilters);setDocId('');setEnv('');setCart('');clearTechnical()}
 function query(value){setQ(value);clearTechnical()}
 function typeFamily(value,exact=false){setFamilyFilter({value,exact});setFilters({});setExpanded({});setLimit(50);setDocLimit(25)}
 function chooseEnv(id){setEnv(id);setCart('');clearTechnical()}
 function chooseCart(id){setCart(id);clearTechnical()}
 function setFilter(k,value,exact=false){setFilters(prev=>({...prev,[k]:{value,exact}}));setLimit(50);setDocLimit(25)}
 function setDocFilter(k,value){setDocFilters(prev=>({...prev,[k]:value}));setDocId('');setDocLimit(25);setLimit(50)}
 function initialQty(r){return openDoc?.kind==='bolle'&&Number(r.originalQty)>0?String(r.originalQty):'1'}
 function toggle(r){setSelected(prev=>{const next={...prev};if(next[r.key])delete next[r.key];else next[r.key]={...r,qty:initialQty(r)};return next})}
 function qty(r,v){setSelected(prev=>({...prev,[r.key]:{...(prev[r.key]||r),qty:v}}))}
 function selectAll(){if(results.length>150&&!confirm('Selezionare tutti i '+results.length+' materiali trovati?'))return;setSelected(prev=>{const next={...prev};for(const r of results)if(!next[r.key])next[r.key]={...r,qty:initialQty(r)};return next})}
 async function saveCatalogCart(){
  if(saving||sources.loading)return
  const proposed=text(saveEnv),title=text(saveCart).toUpperCase(),existingEnv=envs.find(e=>norm(e.name)===norm(proposed)),name=existingEnv?.name||proposed.toUpperCase()
  if(!name||!title||name.length>100||title.length>120||!selectedCount||!valid||selectedRows.some(r=>!r.code)){setMessage('Indica ambiente, nome carrello e materiali con codice e quantità validi.');return}
  if(existingEnv?.carts.some(c=>norm(c.name)===norm(title))){setMessage('Esiste già un carrello con questo nome nell’ambiente. Scegline un altro.');return}
  setSaving(true);let createdId=null;let linesSaved=false
  try{
   const duplicate=await supabase.from('bolle_acquisto').select('id').eq('tipo','carrello').eq('categoria_carrello','CATALOGO_220V').eq('insieme_carrello',name).eq('nome_carrello',title).limit(1)
   if(duplicate.error)throw duplicate.error
   if(duplicate.data?.length)throw Error('Carrello già presente. Aggiorna il catalogo.')
   const meta=selectedRows.map(r=>({code:r.code,description:r.description,brand:r.brand,unit:r.unit,multiplier:r.multiplier,manufacturer_code:r.manufacturer,photo:safePhoto(r.photo),purchased:r.purchase==='yes'?'Già acquistato':r.purchase==='no'?'Non acquistato':'Da verificare',attributes:r.attributes}))
   const {data:header,error}=await supabase.from('bolle_acquisto').insert({tipo:'carrello',categoria_carrello:'CATALOGO_220V',insieme_carrello:name,nome:title,nome_carrello:title,data:new Date().toISOString().slice(0,10),righe_count:selectedRows.length,descrizione_ricerca:name+' '+title,usata:false,raw_json:{origine:'CATALOGO_220V_GUIDATO',archivio_220v:meta}}).select('id').single()
   if(error)throw error
   createdId=header.id
   const result=await supabase.from('bolle_righe').insert(selectedRows.map((r,i)=>({bolla_id:createdId,ordine:i+1,codice:r.code,descrizione:r.description,quantita:qnum(r.qty)})))
   if(result.error)throw result.error
   linesSaved=true;setSelected({});setSaveOpen(false);setScope('catalogo');setEnv('db:'+name);setCart('db:'+createdId);setQ('');clearTechnical();sources.refresh();setMessage('Carrello salvato online in '+name+' · '+title+'.')
  }catch(err){
   if(createdId&&!linesSaved){const cleanup=await supabase.from('bolle_acquisto').delete().eq('id',createdId).eq('categoria_carrello','CATALOGO_220V');if(cleanup.error){setMessage('Salvataggio non completato. Verificare il carrello vuoto prima di riprovare.');return}}
   setMessage('Salvataggio non riuscito: '+(err?.message||'Riprova.'))
  }finally{setSaving(false)}
 }
 function submit(){if(disabled||!selectedCount||!valid)return;const rows=selectedRows.map(r=>({codice:r.code,descrizione:r.description,quantita:qnum(r.qty)}));if(onInsert(rows,merge)!==false){setSelected({});onClose?.()}}
 const page=<section className="rg-shell rg-fullscreen" role="dialog" aria-modal="true" aria-label="Ricerca materiali 220V" onKeyDown={e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()}}>
  <header className="rg-header"><div><strong>RICERCA MATERIALI 220V</strong><small>BOLLE · CARRELLI · PREFERITI · CATALOGO</small></div><button type="button" className="rg-btn rg-light" onClick={()=>{if(!selectedCount||confirm('Chiudere e annullare le spunte non inserite?'))onClose?.()}}>CHIUDI</button></header>
  <div className="rg-tools rg-sourcebar">{scopes.map(([k,label])=><button type="button" key={k} className={'rg-chip'+(scope===k?' rg-active':'')} aria-pressed={scope===k} onClick={()=>chooseScope(k)}>{label}</button>)}<button type="button" className="rg-btn rg-light rg-refresh" onClick={sources.refresh} disabled={sources.loading}>AGGIORNA</button></div>
  {sources.loading&&<p className="rg-muted" role="status">CARICAMENTO BOLLE, CARRELLI E PREFERITI… {recentRows.length>0?'Gli ultimi materiali sono già disponibili.':''}</p>}
  {sources.brandLoading&&<p className="rg-muted" role="status">Completamento marche dal listino…</p>}
  {sources.error&&<p className="rg-msg" role="status">{sources.error}</p>}
  {message&&<p className="rg-msg" role="status">{message}</p>}
  <details className="rg-config" open={scope==='catalogo'?true:undefined}><summary>CATALOGO E AMBIENTI DI LAVORO · {catalog.length.toLocaleString('it-IT')} CODICI</summary><div className="rg-tools"><button type="button" className="rg-btn rg-primary" onClick={connect}>{data?'AGGIORNA DAI MIEI AMBIENTI':'COLLEGA I MIEI AMBIENTI DI LAVORO'}</button><label className="rg-btn rg-light rg-file">{catalogBusy?'CARICAMENTO...':complete.length?'IMPORTA CATALOGO JSON':'CARICA ARCHIVIO COMPLETO (JSON)'}<input disabled={catalogBusy} type="file" accept=".json,application/json" onChange={file}/></label></div>{cloud.envs.length>0&&<p className="rg-muted">{cloud.envs.length} AMBIENTI SALVATI ONLINE · {uniqueCodes(cloud.rows).length} ARTICOLI · DISPONIBILI SU TUTTI I DISPOSITIVI</p>}{!complete.length&&<p className="rg-muted">Per aggiungere anche l'archivio completo di 4.972 articoli, importa Catalogo_220V.json su questo browser.</p>}{scope==='catalogo'&&<div className="rg-context"><label>AMBIENTE DI LAVORO<select value={currentEnv?.id||''} onChange={e=>chooseEnv(e.target.value)}><option value="">TUTTI I MATERIALI DEL CATALOGO</option>{envs.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{currentEnv&&<label>CARRELLO DEL CATALOGO<select value={currentCart?.id||''} onChange={e=>chooseCart(e.target.value)}><option value="">TUTTE LE TIPOLOGIE</option>{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</div>}{scope==='catalogo'&&currentEnv&&currentEnv.carts.length<=15&&<div className="rg-chips">{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=><button type="button" className={'rg-chip'+(cart===c.id?' rg-active':'')} key={c.id} aria-pressed={cart===c.id} onClick={()=>chooseCart(cart===c.id?'':c.id)}>{c.name}</button>)}</div>}</details>
  <div className="rg-layout">
   <div className="rg-panel">
    <div className="rg-title"><h3>{scope==='all'?'RICERCA MATERIALI':scopeLabel[scope]}</h3><button type="button" className="rg-btn rg-light" onClick={reset}>AZZERA</button></div>
    <label className="rg-filter">CERCA CODICE, DESCRIZIONE O MARCA<input type="search" value={q} placeholder="ES. VIMAR 14210" onChange={e=>query(e.target.value)}/></label>
    {docMode&&<div className="rg-doc-filters">
     <SearchField label={scope==='carrelli'?'NOME CARRELLO / FORNITORE':'NUMERO BOLLA / NOME'} value={docFilters.name} onChange={v=>setDocFilter('name',v)} options={sortByLabels(matchingDocs.map(d=>d.title))}/>
     <SearchField label="CREATORE" value={docFilters.creator} onChange={v=>setDocFilter('creator',v)} options={sortByLabels(matchingDocs.map(d=>d.creator))}/>
     <div className="rg-date-fields"><label>DATA DA<input type="date" value={docFilters.dateFrom} onChange={e=>setDocFilter('dateFrom',e.target.value)}/></label><label>DATA A<input type="date" value={docFilters.dateTo} onChange={e=>setDocFilter('dateTo',e.target.value)}/></label></div>
     {docFilters.dateFrom&&docFilters.dateTo&&docFilters.dateFrom>docFilters.dateTo&&<p className="rg-muted">La data iniziale deve precedere quella finale.</p>}
     {scope==='carrelli'&&<div className="rg-filter"><label>TIPO CARRELLO<select value={docFilters.cartType} onChange={e=>setDocFilter('cartType',e.target.value)}><option value="">TUTTI</option><option value="fisso">FISSI</option><option value="cliente">CLIENTE / IMPORTATI</option></select></label></div>}
    </div>}
    {(families.length>1||familyFilter!==null)&&<div className="rg-filter"><label>TIPO DI MATERIALE<input type="search" value={familyText} placeholder="SCRIVI O SCEGLI..." onChange={e=>typeFamily(e.target.value)}/></label><div className="rg-chips">{familyOptions.slice(0,expanded.family?undefined:8).map(f=><button type="button" className={'rg-chip'+(norm(familyText)===norm(f)?' rg-active':'')} key={f} onClick={()=>typeFamily(f,true)}>{f}</button>)}{familyOptions.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,family:!p.family}))}>{expanded.family?'MENO':'ALTRI TIPI'}</button>}{familyText&&<button type="button" className="rg-chip" onClick={()=>typeFamily('')}>TUTTI I TIPI</button>}</div></div>}
    {fieldKeys.map(k=>{
     const compatible=familyRows.filter(r=>activeFilters.every(([key,v])=>key===k||rowMatch(r,key,v))),opts=uniqueValues(compatible.map(r=>r.attributes[k])).sort(cmp.compare),typed=filters[k]?.value||'',shown=opts.filter(v=>!typed||rowMatch({attributes:{[k]:v}},k,{value:typed})),list=expanded[k]?shown:shown.slice(0,8)
     if(!opts.length&&!typed)return null;const label=labels[k]||data?.labels?.[k]||k
     return <div key={k} className="rg-filter"><label>{label.toUpperCase()}<input aria-label={label} type="search" autoComplete="off" placeholder="SCRIVI O SCEGLI..." value={typed} onChange={e=>setFilter(k,e.target.value)}/></label><div className="rg-chips">{list.map(v=><button type="button" className={'rg-chip'+(filters[k]?.exact&&typed===v?' rg-active':'')} aria-pressed={!!filters[k]?.exact&&typed===v} key={v} onClick={()=>setFilter(k,typed===v&&filters[k]?.exact?'':v,true)}>{v}</button>)}{shown.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,[k]:!p[k]}))}>{expanded[k]?'MENO':'ALTRI '+(shown.length-8)}</button>}</div></div>
    })}
   </div>
   <div className="rg-panel rg-results">
    {docMode&&<div className="rg-document-block"><div className="rg-title"><h3>{scope==='bolle'?'BOLLE TROVATE':'CARRELLI TROVATI'}</h3><strong className="rg-count">{matchingDocs.length} / {sourceDocs.length} {scopeLabel[scope]}</strong></div>
     {openDoc?<div className="rg-open-doc"><button type="button" className="rg-btn rg-light" onClick={()=>setDocId('')}>‹ {scope==='bolle'?'TUTTE LE BOLLE':'TUTTI I CARRELLI'}</button><div><b>{openDoc.title}</b><small>{formatDate(docDate(openDoc))}{openDoc.creator?' · '+openDoc.creator:''} · {openDoc.matches.length}/{openDoc.items.length} RIGHE</small></div>{text(q)||familyFilter?.value||activeFilters.length||only?<button type="button" className="rg-btn rg-light" onClick={()=>{setQ('');setOnly(false);clearTechnical()}}>MOSTRA TUTTO IL DOCUMENTO</button>:null}</div>:<>
      <div className="rg-doc-list">{matchingDocs.slice(0,docLimit).map(d=><button key={d.id} type="button" className="rg-doc-card" onClick={()=>{setDocId(d.id);setLimit(50)}}><span><b>{d.title}</b><small>{formatDate(docDate(d))}{d.creator?' · '+d.creator:''}{d.numero_ddt&&d.title!==d.numero_ddt?' · DDT '+d.numero_ddt:''}</small></span><strong className="rg-count">{d.matches.length}/{d.items.length}</strong></button>)}</div>
      {matchingDocs.length>docLimit&&<button type="button" className="rg-btn rg-light" onClick={()=>setDocLimit(n=>n+25)}>MOSTRA {scope==='bolle'?'ALTRE BOLLE':'ALTRI CARRELLI'}</button>}
      {!matchingDocs.length&&!sources.loading&&<p className="rg-empty">Nessun documento contiene i materiali cercati con questi filtri.</p>}
     </>}
    </div>}
    <div className="rg-title"><h3>{idleRecent?'ULTIMI 50 MATERIALI IMPORTATI DALLE BOLLE':'MATERIALI TROVATI'}</h3><strong className="rg-count">{results.length} ARTICOLI</strong></div>
    <label className="rg-check"><input type="checkbox" checked={only} onChange={e=>{setOnly(e.target.checked);setLimit(50)}}/> SOLO GIÀ ACQUISTATI</label>
    <div className="rg-tools"><button type="button" className="rg-btn rg-light" onClick={selectAll} disabled={!results.length}>SPUNTA RISULTATI</button><button type="button" className="rg-btn rg-light" onClick={()=>setSelected({})} disabled={!selectedCount}>DESELEZIONA</button></div>
    {!results.length&&!sources.loading&&<p className="rg-empty">Nessun materiale corrispondente. Azzera i filtri o cambia fonte.</p>}
    {results.slice(0,limit).map(r=><article key={r.key} className={'rg-product'+(selected[r.key]?' rg-selected':'')}><input type="checkbox" aria-label={'Seleziona '+(r.code||r.description)} checked={!!selected[r.key]} onChange={()=>toggle(r)}/><ProductPhoto row={r}/><div className="rg-desc"><strong>{r.code||'SENZA CODICE'}</strong><b>{uniq([r.brand,...(r.fields||[]).filter(k=>k!=='brand').map(k=>r.attributes[k]).filter(Boolean)]).filter(Boolean).slice(0,5).join(' · ')}</b><span>{r.description}</span>{(r.packLabel||r.multiplier||r.unit)&&<small>{[r.packLabel,r.multiplier,r.unit].filter(Boolean).join(' · ')}</small>}{r.document&&<small>{r.document.title} · {formatDate(docDate(r.document))}{r.originalQty!=null?' · Q.TÀ DOCUMENTO: '+r.originalQty:''}</small>}<div className="rg-origin-list">{r.origins?.map(o=><span className="rg-origin" key={o}>{scopeLabel[o]}</span>)}</div><span className={'rg-badge '+(r.purchase==='yes'?'rg-yes':'')}>{r.purchase==='yes'?'GIÀ ACQUISTATO':r.purchase==='no'?'NON ACQUISTATO':'ACQUISTO DA VERIFICARE'}</span>{onInsert&&existingCodes.has(r.key)&&<small className="rg-muted">GIÀ NELL’INTERVENTO</small>}</div><label className="rg-qty">Q.TÀ<input type="number" min="0.001" max="1000000" step="any" inputMode="decimal" aria-label={'Quantità '+(r.code||r.description)} value={selected[r.key]?.qty??initialQty(r)} onChange={e=>qty(r,e.target.value)} onFocus={e=>e.target.select()}/></label></article>)}
    {results.length>limit&&<button className="rg-btn rg-light" type="button" onClick={()=>setLimit(n=>n+50)}>MOSTRA ALTRI MATERIALI</button>}
   </div>
  </div>
  {selectedCount>0&&<div className="rg-summary rg-selection-sticky"><div className="rg-title"><strong>{selectedCount} MATERIALI SELEZIONATI</strong><button type="button" className="rg-btn rg-light" onClick={()=>setExpanded(p=>({...p,picked:!p.picked}))}>{expanded.picked?'NASCONDI':'VEDI SELEZIONATI'}</button></div>{expanded.picked&&<div className="rg-picked">{selectedRows.map(r=><div key={r.key}><span><b>{r.code}</b> {r.description}</span><input type="number" step="any" min="0.001" aria-label={'Quantità selezionata '+r.code} value={r.qty} onChange={e=>qty(r,e.target.value)}/><button type="button" className="rg-chip" aria-label={'Togli '+r.code} onClick={()=>toggle(r)}>×</button></div>)}</div>}{onInsert&&<label className="rg-check"><input type="checkbox" checked={merge} onChange={e=>setMerge(e.target.checked)}/> SOMMA LE QUANTITÀ DEI CODICI GIÀ PRESENTI</label>}<div className="rg-tools">{onInsert&&<button type="button" className="rg-btn rg-green" disabled={disabled||!valid||saving} onClick={submit}>INSERISCI NELL’INTERVENTO</button>}<button type="button" className="rg-btn rg-primary" disabled={saving||sources.loading} onClick={()=>{setSaveEnv(currentEnv?.name||'');setSaveCart('');setSaveOpen(v=>!v)}}>SALVA COME CARRELLO DEL CATALOGO</button></div>{saveOpen&&<div className="rg-context"><label>AMBIENTE ESISTENTE O NUOVO<input value={saveEnv} onChange={e=>setSaveEnv(e.target.value)} list="rg-envs-save" placeholder="ES. MOTORI CANCELLO" maxLength={100} disabled={saving}/><datalist id="rg-envs-save">{envs.map(e=><option key={e.id} value={e.name}/>)}</datalist></label><label>NOME NUOVO CARRELLO<input value={saveCart} onChange={e=>setSaveCart(e.target.value)} placeholder="ES. MOTORI INTERRATI" maxLength={120} disabled={saving}/></label><button type="button" className="rg-btn rg-primary" disabled={saving||!valid||!text(saveEnv)||!text(saveCart)} onClick={saveCatalogCart}>{saving?'SALVATAGGIO…':'SALVA ONLINE'}</button><button type="button" className="rg-btn rg-light" disabled={saving} onClick={()=>setSaveOpen(false)}>ANNULLA</button></div>}{!valid&&<p className="rg-msg">Controlla le quantità.</p>}</div>}
 </section>
 return createPortal(page,document.body)
}
