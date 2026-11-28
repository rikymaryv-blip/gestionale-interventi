import React, { useEffect, useId, useMemo, useRef, useState } from "react"
import { supabase } from "../supabaseClient"

const prefix="AUTO 220V · "
const clean=v=>String(v??"").trim()
const norm=v=>clean(v).toLocaleLowerCase("it")
const sort=(a,b)=>clean(a).localeCompare(clean(b),"it")
const asArray=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object"):[]
const button={padding:"11px 12px",border:"1px solid #cbd5e1",borderRadius:9,background:"#fff",color:"#173653",cursor:"pointer",textAlign:"left"}
const field={...button,width:"100%",boxSizing:"border-box",cursor:"text"}
async function all(query){
 const rows=[]
 for(let p=0;p<200;p++){
  const {data,error}=await query().range(p*500,p*500+499)
  if(error)throw Error(error.message)
  rows.push(...asArray(data))
  if(!data||data.length<500)return rows
 }
 throw Error("Limite di lettura raggiunto.")
}
function category(r){
 const name=clean(r.nome_carrello||r.nome)
 const isAuto=name.startsWith(prefix)
 const raw=isAuto?name.slice(prefix.length):name
 const pos=raw.indexOf(" – ")
 return {...r,name,brand:isAuto&&pos>=0?raw.slice(0,pos):"Carrelli personalizzati",type:isAuto&&pos>=0?raw.slice(pos+3):raw}
}

const matches=(value,query)=>norm(query).split(/\s+/).every(w=>norm(value).includes(w))
function Combo({label,placeholder,items,value,onPick,disabled,inputRef,nextFocus}){
 const uid=useId(),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[cursor,setCursor]=useState(0)
 const options=asArray(items).filter(x=>matches(x.label,query))
 const chosen=asArray(items).find(x=>x.value===value)
 function pick(x){if(!x)return;onPick(x.value);setQuery("");setOpen(false);setCursor(0);nextFocus?.()}
 return <div style={{minWidth:0,position:"relative"}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)){setOpen(false);setQuery("")}}}>
  <label htmlFor={uid} style={{display:"block",fontSize:13,fontWeight:700,marginBottom:5}}>{label}</label>
  <div style={{display:"flex",gap:4}}>
   <input ref={inputRef} id={uid} autoComplete="off" disabled={disabled} role="combobox" aria-expanded={open&&!disabled} aria-autocomplete="list" aria-controls={uid+"-list"} aria-activedescendant={open&&options[cursor]?uid+"-"+cursor:undefined} style={{...field,background:disabled?"#e9edf2":"white",fontWeight:chosen&&!open?700:400}} placeholder={placeholder} value={open?query:chosen?.label||""}
    onFocus={()=>{setOpen(true);setQuery("");setCursor(0)}}
    onChange={e=>{setQuery(e.target.value);setOpen(true);setCursor(0)}}
    onKeyDown={e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setOpen(true);setCursor(i=>Math.max(0,Math.min(options.length-1,i+(e.key==="ArrowDown"?1:-1))))}else if(e.key==="Enter"&&open){e.preventDefault();pick(options[cursor])}else if(e.key==="Escape"){e.preventDefault();setOpen(false);setQuery("")}}}/>
   <button type="button" disabled={disabled} aria-label={"Mostra "+label} style={{...button,padding:"8px 10px"}} onMouseDown={e=>e.preventDefault()} onClick={()=>{if(open){setOpen(false);setQuery("")}else{inputRef.current?.focus();setOpen(true);setQuery("");setCursor(0)}}}>▾</button>
  </div>
  {open&&!disabled&&<div id={uid+"-list"} role="listbox" style={{position:"relative",background:"#fff",border:"1px solid #b9c9dd",borderRadius:8,marginTop:4,maxHeight:240,overflowY:"auto",boxShadow:"0 3px 9px #0001"}}>
   {options.map((x,i)=><button id={uid+"-"+i} role="option" aria-selected={i===cursor} key={x.value} type="button" tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(x)} style={{...button,width:"100%",border:0,borderBottom:"1px solid #e6edf4",borderRadius:0,background:i===cursor?"#e1efff":"white",fontWeight:600}}>{x.label}{x.detail&&<small style={{display:"block",color:"#64748b",fontWeight:400}}>{x.detail}</small>}</button>)}
   {!options.length&&<div style={{padding:12}}>Nessun risultato</div>}
  </div>}
 </div>
}


const civilBrands=new Set(["vimar","bticino","gewiss","ave"])
const OTHER="Altri / serie da verificare", ALL="Tutte le serie"
function civilSeries(brand,row){
 const b=norm(brand),d=String(row.descrizione||"").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
 const c=String(row.codice||"").toUpperCase().trim()
 if(b==="vimar"){
  const n=c.replace(/^VIW/,"")
  if(/EIKON\s*[/,+-]\s*ARKE|ARKE\s*[/,+-]\s*PLANA/.test(d))return "Accessori comuni"
  if(/PLANA\s*UP/.test(d))return "Plana Up"
  if(/ARKE\s*FIT/.test(d))return "Arké Fit"
  if(/^30\d{3}/.test(n))return "Linea"
  if(/^14\d{3}/.test(n))return "Plana"
  if(/^19\d{3}/.test(n))return "Arké"
  if(/^16\d{3}/.test(n))return "Idea"
  if(/^(20|21|22)\d{3}/.test(n))return "Eikon"
  if(/\bPLANA\b/.test(d))return "Plana"
  if(/\bARKE\b/.test(d))return "Arké"
  if(/\bEIKON\b/.test(d))return "Eikon"
  if(/\bIDEA\b/.test(d))return "Idea"
  if(/\b(?:SERIE|PLACCA|SUPPORTO)\s+LINEA\b|\bLED LINEA\b/.test(d))return "Linea"
 }
 if(b==="bticino"){
  if(/\bMATIX\s*GO\b/.test(d))return "MatixGO"
  if(/\bLIVING\s*NOW\b/.test(d))return "Living Now"
  if(/\bLIVINGLIGHT\b|^LL\s*[-.]/.test(d))return "Livinglight"
  if(/\bLIVING\s*INT\b/.test(d))return "Living International"
  if(/\bLIGHT\s*TECH\b/.test(d))return "Light Tech"
  if(/^LIGHT\s*[-.]/.test(d))return "Light"
  if(/\bAXOLUTE\b/.test(d))return "Axolute"
  if(/\bMATIX\b/.test(d))return "Matix"
  if(/\bMAGIC\b/.test(d))return "Magic"
  if(/\bIDROBOX\b/.test(d))return "Idrobox"
  if(/^BTIJ[WBG]\d/.test(c))return "MatixGO"
  if(/^BTIAM\d/.test(c))return "Matix"
 }
 if(b==="ave"){
  if(/\bDOMUS\b/.test(d))return "Domus"
  if(/\bBLANC\b/.test(d))return "Blanc"
  if(/\bYOUNG\s*44\b/.test(d))return "Young 44"
 }
 if(b==="gewiss"){
  if(/\bSYSTEM\b/.test(d))return "System"
  if(/\bCHORUS\s*SMART\b/.test(d))return "Chorusmart"
  if(/\bCHORUS\b/.test(d))return "Chorus"
  if(/\bPLAYBUS\b/.test(d))return "Playbus"
 }
 return OTHER
}

function ArchivioRapido({selected:rawSelected,getKey,onToggle,onQuantity,existing:rawExisting}){
 const selected=asArray(rawSelected),existing=asArray(rawExisting)
 const [carts,setCarts]=useState([]),[rows,setRows]=useState([]),[brand,setBrand]=useState(""),[cartId,setCartId]=useState(""),[itemQ,setItemQ]=useState(""),[loading,setLoading]=useState(true),[rowLoading,setRowLoading]=useState(false),[error,setError]=useState(""),[rowError,setRowError]=useState(""),[retry,setRetry]=useState(0)
 const brandRef=useRef(null),typeRef=useRef(null),articleRef=useRef(null),seriesRef=useRef(null),focusArticle=useRef(false)
 const [series,setSeries]=useState(ALL),[seriesIndex,setSeriesIndex]=useState({brand:"",rows:[]}),[seriesLoading,setSeriesLoading]=useState(false),[seriesError,setSeriesError]=useState("")
 const showSeries=civilBrands.has(norm(brand))
 useEffect(()=>{
  let active=true;setLoading(true);setError("")
  all(()=>supabase.from("bolle_acquisto").select("id,nome,nome_carrello").eq("tipo","carrello").order("id")).then(data=>{if(active)setCarts(data.map(category).sort((a,b)=>sort(a.brand,b.brand)||sort(a.type,b.type)))}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}
 },[retry])
 useEffect(()=>{
  let active=true;setRows([]);setRowError("");setItemQ("")
  if(!cartId){setRowLoading(false);return}
  setRowLoading(true)
  all(()=>supabase.from("bolle_righe").select("id,codice,descrizione,ordine").eq("bolla_id",cartId).order("ordine").order("id")).then(data=>{if(active)setRows(data.filter(r=>r.codice||r.descrizione))}).catch(e=>{if(active)setRowError(e.message)}).finally(()=>{if(active)setRowLoading(false)})
  return()=>{active=false}
 },[cartId,retry])
 const brands=useMemo(()=>[...new Set(carts.map(c=>c.brand))].sort(sort),[carts])
 const activeCart=carts.find(c=>String(c.id)===cartId)
 const brandCarts=useMemo(()=>carts.filter(c=>c.brand===brand),[carts,brand])
 useEffect(()=>{
  let active=true;setSeriesError("")
  if(!showSeries){setSeriesLoading(false);return}
  setSeriesLoading(true);setSeriesIndex({brand:"",rows:[]})
  const ids=brandCarts.map(c=>c.id)
  async function load(){
   const out=[]
   for(let i=0;i<ids.length;i+=40){
    const part=await all(()=>supabase.from("bolle_righe").select("id,bolla_id,codice,descrizione").in("bolla_id",ids.slice(i,i+40)).order("id"))
    out.push(...part.map(r=>({...r,series:civilSeries(brand,r)})))
   }
   if(active)setSeriesIndex({brand,rows:out})
  }
  load().catch(e=>{if(active)setSeriesError(e.message)}).finally(()=>{if(active)setSeriesLoading(false)})
  return()=>{active=false}
 },[brand,brandCarts,showSeries,retry])
 const seriesRows=seriesIndex.brand===brand?seriesIndex.rows:[]
 const seriesNames=[...new Set(seriesRows.map(r=>r.series))].sort(sort)
 const matching=brandCarts.filter(c=>!showSeries||series===ALL||seriesRows.some(r=>String(r.bolla_id)===String(c.id)&&r.series===series))
 const displayed=rows.filter(r=>(!showSeries||series===ALL||civilSeries(brand,r)===series)&&matches(r.codice+" "+r.descrizione,itemQ))
 useEffect(()=>{if(cartId&&!rowLoading&&focusArticle.current&&articleRef.current){articleRef.current.focus();focusArticle.current=false}},[cartId,rowLoading])
 const already=r=>existing.some(m=>r.codice?norm(m.codice)===norm(r.codice):!m.codice&&norm(m.descrizione)===norm(r.descrizione))
 const selection=r=>selected.find(m=>m.key===getKey(r,"carrello_"+cartId))
 function home(){setBrand("");setSeries(ALL);setCartId("");setRows([]);setItemQ("");brandRef.current?.focus()}
 function chooseBrand(b){if(b!==brand){setBrand(b);setSeries(ALL);setCartId("");setRows([]);setItemQ("")}setTimeout(()=>(civilBrands.has(norm(b))?seriesRef:typeRef).current?.focus(),0)}
 function chooseSeries(v){if(v!==series){setSeries(v);setCartId("");setRows([]);setItemQ("")}setTimeout(()=>typeRef.current?.focus(),0)}
 function chooseCart(id){if(id!==cartId){setRows([]);setCartId(id);setItemQ("");setRowLoading(true);focusArticle.current=true}else articleRef.current?.focus()}
 return <section style={{padding:12,border:"1px solid #cbd5e1",borderRadius:12,background:"#f8fafc",marginTop:12,color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>🛒 Carrelli rapidi</div>
  <p style={{fontSize:13,margin:"5px 0 12px"}}>Scrivi le prime lettere e scegli un suggerimento. Per le serie civili scegli anche la serie prima della tipologia.</p>
  {loading?<p>Caricamento carrelli…</p>:error?<div role="alert">{error} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>:!carts.length?<p>Nessun carrello salvato. Creali prima da Materiali → Archivio materiali.</p>:<>
   {!carts.some(c=>c.brand!=="Carrelli personalizzati")&&<p style={{fontSize:13}}>I carrelli automatici non risultano ancora salvati. Puoi usare quelli personalizzati già presenti.</p>}
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:10,alignItems:"start"}}>
    <Combo label="1. Marca" placeholder="Scrivi o scegli la marca…" inputRef={brandRef} value={brand} onPick={chooseBrand} items={brands.map(b=>({value:b,label:b,detail:carts.filter(c=>c.brand===b).length+" carrelli"}))}/>
    {showSeries&&<Combo label="2. Serie civile" placeholder={seriesLoading?"Caricamento serie…":"Scegli la serie…"} inputRef={seriesRef} value={series} onPick={chooseSeries} items={[{value:ALL,label:ALL},...seriesNames.map(v=>({value:v,label:v,detail:seriesRows.filter(r=>r.series===v).length+" articoli"}))]}/>}
    <Combo label={showSeries?"3. Tipologia / carrello":"2. Tipologia / carrello"} placeholder={brand?"Scrivi o scegli la tipologia…":"Prima scegli la marca"} inputRef={typeRef} disabled={!brand} value={cartId} onPick={chooseCart} items={matching.map(c=>({value:String(c.id),label:c.type}))}/>
    <div style={{minWidth:0}}>
     <label htmlFor="220v-articolo-rapido" style={{display:"block",fontSize:13,fontWeight:700,marginBottom:5}}>{showSeries?"4. Descrizione articolo":"3. Descrizione articolo"}</label>
     <input id="220v-articolo-rapido" ref={articleRef} style={{...field,background:!activeCart?"#e9edf2":"white"}} disabled={!activeCart||rowLoading} value={itemQ} placeholder={activeCart?"Scrivi descrizione o codice…":"Prima scegli la tipologia"} onChange={e=>setItemQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(displayed.length===1&&!already(displayed[0])){const r=displayed[0],sel=selection(r);if(sel)onQuantity(sel.key,(Number(sel.quantita)||0)+1);else onToggle(r,"carrello_"+cartId)}}}}/>
    </div>
   </div>
   {showSeries&&seriesLoading&&<small>Caricamento delle serie della marca…</small>}
   {showSeries&&seriesError&&<div role="alert">Serie non caricate: {seriesError} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>}
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10,gap:8}}><small>{brand?brand:"Tutte le marche"}{showSeries&&series!==ALL?" › "+series:""}{activeCart?" › "+activeCart.type:""}</small><button type="button" style={button} onClick={home}>Azzera filtri</button></div>
   {activeCart&&<>
    {rowLoading?<p>Caricamento materiali…</p>:rowError?<div role="alert">{rowError} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>:<div style={{display:"grid",gap:6,marginTop:10,maxHeight:450,overflowY:"auto"}}>
     <small>{displayed.length} materiali · Premi + per selezionare</small>
     {displayed.map(r=>{const sel=selection(r),used=already(r);return <div key={r.id} style={{display:"flex",gap:8,alignItems:"center",padding:10,border:"1px solid #cbd5e1",borderRadius:9,background:used?"#dcfce7":sel?"#dbeafe":"#fff"}}>
       <PhotoThumb code={r.codice}/><div style={{flex:1,minWidth:0,overflowWrap:"anywhere"}}><b>{r.descrizione||"Senza descrizione"}</b><small style={{display:"block",color:"#64748b"}}>{r.codice||"Senza codice"}</small>{used&&<small>✓ Già nell'intervento</small>}</div>
       {!used&&<div style={{display:"flex",gap:6,alignItems:"center"}}>{sel&&<><button type="button" aria-label="Riduci quantità" style={button} onClick={()=>Number(sel.quantita)>1?onQuantity(sel.key,Number(sel.quantita)-1):onToggle(r,"carrello_"+cartId)}>−</button><input type="number" aria-label="Quantità" min="1" step="any" value={sel.quantita} style={{width:56,padding:7}} onChange={e=>onQuantity(sel.key,e.target.value)}/></>}<button type="button" aria-label="Aggiungi materiale" style={{...button,background:"#1976d2",color:"#fff",fontWeight:800}} onClick={()=>sel?onQuantity(sel.key,(Number(sel.quantita)||0)+1):onToggle(r,"carrello_"+cartId)}>+</button></div>}
     </div>})}
     {!displayed.length&&<p>Nessun materiale trovato.</p>}
    </div>}
   </>}
  </>}
 </section>
}


const catalogoPlana=[{"group":"Comandi","code":"14000","description":"Interruttore unipolare 10 AX"},{"group":"Comandi","code":"14001","description":"Interruttore unipolare 16 AX"},{"group":"Comandi","code":"14004","description":"Deviatore 10 AX"},{"group":"Comandi","code":"14005","description":"Deviatore 16 AX"},{"group":"Comandi","code":"14013","description":"Invertitore 16 AX"},{"group":"Comandi","code":"14008","description":"Pulsante NO 10 A"},{"group":"Comandi","code":"14010","description":"Pulsante NC 10 A"},{"group":"Comandi","code":"14052","description":"Pulsante a tirante NO 10 A"},{"group":"Comandi","code":"14053","description":"Pulsante a tirante NC 10 A"},{"group":"Prese","code":"14201","description":"Presa italiana P11 10 A"},{"group":"Prese","code":"14203","description":"Presa bipasso P17/11 10/16 A"},{"group":"Prese","code":"14208","description":"Presa Schuko standard tedesco 16 A"},{"group":"Prese","code":"14209","description":"Presa P30 16 A"},{"group":"Prese","code":"14210","description":"Presa universale 16 A"},{"group":"Prese","code":"14211","description":"Presa universale P40 a filo 16 A"},{"group":"Prese speciali","code":"14300.01","description":"Presa TV-RD-SAT diretta"},{"group":"Prese speciali","code":"14300.10","description":"Presa TV-RD-SAT passante 10 dB"},{"group":"Prese speciali","code":"14303","description":"Presa TV-FM-SAT diretta 3 uscite"},{"group":"Prese speciali","code":"14339.13","description":"Presa RJ45 Netsafe Cat.6 UTP"},{"group":"Prese speciali","code":"14337.6","description":"Presa RJ45 Cat.6 UTP con portello"},{"group":"Prese speciali","code":"14320","description":"Presa RJ11 6/4"},{"group":"Prese speciali","code":"14292.AC","description":"Alimentatore USB A+C 12 W 5 V"},{"group":"Comandi speciali","code":"14015","description":"Interruttore bipolare 16 AX"},{"group":"Comandi speciali","code":"14060","description":"Commutatore bipolare 10 AX con frecce e OFF centrale"},{"group":"Comandi speciali","code":"14062","description":"Due pulsanti NO interbloccati con frecce"},{"group":"Comandi speciali","code":"14066","description":"Due pulsanti NO indipendenti"},{"group":"Comandi speciali","code":"14058","description":"Due pulsanti indipendenti NO e NC con simboli ON/OFF"},{"group":"Comandi speciali","code":"14068.B","description":"Pulsante NO 10 A con sede spia diffusore bianco"},{"group":"Comandi speciali","code":"14050","description":"Pulsante NO 10 A con targhetta illuminabile"},{"group":"Comandi speciali","code":"14056.33","description":"Pulsante NO+NC simbolo OFF"},{"group":"Comandi speciali","code":"14056.34","description":"Pulsante NO+NC simbolo ON"},{"group":"Comandi speciali","code":"14063","description":"Commutatore fan-coil 10 AX"},{"group":"Comandi speciali","code":"14083.CU","description":"Interruttore bipolare a chiave unificata 000"},{"group":"Supporti","code":"14601","description":"Supporto 1 modulo con griffe"},{"group":"Supporti","code":"14602","description":"Supporto 2 moduli con griffe interasse 71 mm"},{"group":"Supporti","code":"14612","description":"Supporto 2 moduli centrali con viti"},{"group":"Supporti","code":"14613","description":"Supporto 3 moduli con viti"},{"group":"Supporti","code":"14614","description":"Supporto 4 moduli con viti"},{"group":"Supporti","code":"14617","description":"Supporto 7 moduli con viti"},{"group":"Supporti","code":"14619","description":"Supporto 6 moduli 3+3 con viti"},{"group":"Supporti","code":"14626","description":"Supporto 1 modulo per pannelli"},{"group":"Placche","code":"14641.01","description":"Placca 1 modulo bianca"},{"group":"Placche","code":"14642.01","description":"Placca 2 moduli bianca"},{"group":"Placche","code":"14652.01","description":"Placca 2 moduli centrali bianca"},{"group":"Placche","code":"14653.01","description":"Placca 3 moduli bianca"},{"group":"Placche","code":"14654.01","description":"Placca 4 moduli bianca"},{"group":"Placche","code":"14657.01","description":"Placca 7 moduli bianca"},{"group":"Coprifori","code":"14041","description":"Copriforo 1 modulo bianco"},{"group":"Coprifori","code":"14042","description":"Copriforo 2 moduli bianco"},{"group":"Tasti","code":"14021","description":"Tasto 1 modulo neutro illuminabile"},{"group":"Tasti","code":"14022","description":"Tasto 2 moduli neutro illuminabile"},{"group":"Tasti","code":"14023","description":"Tasto 3 moduli neutro illuminabile"},{"group":"Tasti","code":"14021.C","description":"Tasto 1 modulo simbolo campanello"},{"group":"Tasti","code":"14021.L","description":"Tasto 1 modulo simbolo luce"},{"group":"Tasti","code":"14021.P","description":"Tasto 1 modulo simbolo chiave"},{"group":"Tasti","code":"14026","description":"Tasto 1 modulo con diffusore"},{"group":"Tasti","code":"14027","description":"Tasto 2 moduli con diffusore"},{"group":"Tasti","code":"14029","description":"Tasto 1 modulo con targhetta"},{"group":"Spie e LED","code":"14386.B","description":"Spia diffusore bianco"},{"group":"Spie e LED","code":"14387.R","description":"Spia prismatica rossa"},{"group":"Spie e LED","code":"00936.250.W","description":"Unità LED 250 V 0,35 W bianca"},{"group":"Spie e LED","code":"00936.250.R","description":"Unità LED 250 V 0,35 W rossa"},{"group":"Spie e LED","code":"00936.250.G","description":"Unità LED 250 V 0,35 W verde"},{"group":"Spie e LED","code":"00936.250.A","description":"Unità LED 250 V 0,35 W ambra"},{"group":"Spie e LED","code":"00936.250.B","description":"Unità LED 250 V 0,35 W azzurra"},{"group":"Spie e LED","code":"00935.W","description":"Unità LED 12-24 V 0,1 W bianca"},{"group":"Spie e LED","code":"00935.R","description":"Unità LED 12-24 V 0,1 W rossa"},{"group":"Accessori","code":"14044","description":"Passacavo con serracavo bianco"},{"group":"Accessori","code":"14337.C","description":"Adattatore RJ45 Keystone con portello bianco"},{"group":"Accessori","code":"14801","description":"Contenitore IP40 1 modulo"},{"group":"Accessori","code":"14802","description":"Contenitore IP40 2 moduli"},{"group":"Accessori","code":"14803","description":"Contenitore IP40 3 moduli"},{"group":"Accessori","code":"14804","description":"Contenitore IP40 4 moduli"},{"group":"Accessori","code":"14903","description":"Contenitore IP55 3 moduli"},{"group":"Accessori","code":"14943.01","description":"Calotta IP55 3 moduli bianca"},{"group":"Accessori","code":"14784","description":"Scatola da tavolo 4 moduli bianca"}]

const prefixByBrand={Vimar:"VIW",BTicino:"BTI",Gewiss:"GEW",AVE:"AVE"}
const seriesByBrand={Vimar:["Plana","Linea","Arké","Arké Fit","Eikon","Idea","Plana Up"],BTicino:["Livinglight","Living Now","MatixGO","Matix","Axolute","Magic","Living International","Light","Light Tech"],Gewiss:["ChoruSmart","Chorus","System","Playbus"],AVE:["Domus","Class","Tekla","Blanc","Young 44"]}
const groupOrder=["Comandi tradizionali","Comandi assiali","Comandi allineati","Meccanismi da completare","Comandi Full Touch","Comandi touch / touchless","Comandi smart / elettronici","Comandi da verificare","Comandi speciali","Prese","Prese speciali","Supporti","Placche","Coprifori","Tasti","Spie e LED","Accessori","Altri materiali"]
const upper=v=>clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase()
function seriesName(brand,r){
 const d=upper(r.descrizione),c=upper(r.codice).replace(new RegExp("^"+prefixByBrand[brand]),"")
 if(brand==="Vimar"&&/^31\d{3}/.test(c))return "Linea"
 if(brand==="BTicino"){
  if(/^K(?:[WGM]\d|\d{4})/.test(c))return "Living Now"
  if(/^(?:JW|JG|JB)4\d{3}/.test(c))return "MatixGO"
  if(/^(?:N|NT|L|LN)4\d{3}/.test(c))return "Livinglight"
  if(/^(?:HC|HS|HD|HA)4\d{3}/.test(c))return "Axolute"
 }
 if(brand==="AVE"){
  if(/^441\d/.test(c))return "Domus"
  if(/^449\d/.test(c))return "Class"
  if(/^445\d/.test(c))return "Tekla"
 }
 if(brand==="Gewiss"&&/CHORU\s*SMART/.test(d))return "ChoruSmart"
 const v=civilSeries(brand,r)
 return v==="Chorusmart"?"ChoruSmart":v
}
function groupName(brand,serie,desc,code,original=""){
 const d=upper(desc),c=upper(code).replace(new RegExp("^"+prefixByBrand[brand]),"")
 if(original==="Comandi speciali")return original
 if(original&&original!=="Comandi")return original
 if(/COPRIFOR|FALSI? POL|TAPPO CIECO/.test(d))return "Coprifori"
 if(/\b(?:TASTO|TASTI|COPRITAST|COVER)/.test(d)&&!/^(?:INTERRUTTORE|DEVIATORE|PULSANTE|INVERTITORE)/.test(d))return "Tasti"
 if(/\bPLAC[CH]/.test(d))return "Placche"
 if(/\bSUPPORT|TELAIO/.test(d))return "Supporti"
 if(/PRESA.*(?:TV|SAT|RJ|DATI|USB|TELEFON)|\bRJ\s?45|\bCAT[ .]?[56]|ALIMENTATORE USB/.test(d))return "Prese speciali"
 if(/\bPRES[AE]\b|SCHUKO|BIPASSO/.test(d))return "Prese"
 if(/^(?:SPIA|UNITA.*LED|LED|LAMPADA DI SEGNALAZIONE)/.test(d))return "Spie e LED"
 if(/(?:INTERRUTT|DEVIAT|INVERTIT|PULSANT|COMAND|COMMUTAT|BASCULANT|ASSIAL|ALLINEAT|^INT\.|^DEV\.|^PULS\.)/.test(d)||original==="Comandi"){
  if(/TOUCHLESS|SFIORAMENTO/.test(d))return "Comandi touch / touchless"
  if(/FULL\s*TOUCH/.test(d))return "Comandi Full Touch"
  if(/CONNESS|SMART|DOMOT|ZIGBEE|BUS\b|ELETTRONIC/.test(d))return "Comandi smart / elettronici"
  if(/MECCANISMO|CORPO.*DA COMPLETARE/.test(d))return "Meccanismi da completare"
  if(/ALLINEAT/.test(d))return "Comandi allineati"
  if(/ASSIAL/.test(d))return "Comandi assiali"
  if(/BASCULANT|TRADIZION/.test(d))return "Comandi tradizionali"
  if(/TIRANT|CHIAVE|FRECCE|INTERBLOCC|FAN.COIL|BIPOLAR|SALITA|DISCESA/.test(d))return "Comandi speciali"
  if(brand==="Vimar"&&serie==="Plana"&&original==="Comandi")return "Comandi tradizionali"
  if(brand==="BTicino"&&serie==="MatixGO"&&/^J[WGB]405[1345]/.test(c))return "Comandi assiali"
  if(brand==="BTicino"&&serie==="MatixGO"&&/^JW400[1345]$/.test(c))return "Comandi tradizionali"
  if(brand==="AVE"&&/AS$/.test(c))return "Comandi assiali"
  return "Comandi da verificare"
 }
 return /CONTENITOR|SCATOLA|CALOTTA|PASSACAVO|ADATTATORE/.test(d)?"Accessori":"Altri materiali"
}
const official=[...catalogoPlana.map(r=>({brand:"Vimar",series:"Plana",code:r.code,description:r.description,group:groupName("Vimar","Plana",r.description,r.code,r.group),source:"Selezione Plana precedente"})),...[["Vimar","Linea","30000.G","Interruttore 1P 10AX allineato nero"],["Vimar","Linea","30000A.C","Interruttore 1P 10AX assiale canapa"],["Vimar","Linea","30020.B","Interruttore 1P 10AX basculante bianco"],["Vimar","Linea","30004.B","Deviatore 1P 10AX allineato bianco"],["Vimar","Linea","30004A.G","Deviatore 1P 10AX assiale nero"],["Vimar","Linea","30024.C","Deviatore 1P 10AX basculante canapa"],["Vimar","Linea","30004","Meccanismo deviatore 1P 10AX da completare con tasto"],["Vimar","Linea","30008A.2G","Pulsante 1P NO 10 A assiale 2 moduli nero"],["Vimar","Linea","31000A.LB","Tasto assiale simbolo luce bianco"],["Vimar","Linea","31000A.CB","Tasto assiale simbolo campanello bianco"],["Vimar","Arké","19004.B","Deviatore 1P 10AX basculante bianco"],["Vimar","Arké","19005.B","Deviatore 1P 16AX basculante bianco"],["Vimar","Arké","19104","Deviatore 1P 10AX assiale grigio"],["Vimar","Arké","19104.2.B","Deviatore 1P 10AX assiale 2 moduli bianco"],["Vimar","Eikon","20105.2.B","Deviatore 1P 16AX assiale 2 moduli bianco"],["Vimar","Idea","16004.B","Deviatore 1P 10AX bianco"],["Vimar","Idea","16005","Deviatore 1P 16AX grigio"],["BTicino","Livinglight","N4053N","Deviatore 1P 10AX assiale bianco"],["BTicino","Living Now","K4003","Deviatore 1P 10AX Full Touch"],["BTicino","Living Now","K4003TL","Deviatore touchless a sfioramento"],["BTicino","Living Now","K4003C","Deviatore connesso"],["BTicino","MatixGO","JW4001","Interruttore basculante 1P 10AX bianco"],["BTicino","MatixGO","JW4003","Deviatore basculante 1P 10AX bianco"],["BTicino","MatixGO","JW4004","Invertitore basculante 1P 10AX bianco"],["BTicino","MatixGO","JW4005","Pulsante basculante NO 10 A bianco"],["BTicino","MatixGO","JG4051","Interruttore assiale 1P 10AX grigio"],["BTicino","MatixGO","JG4053","Deviatore assiale 1P 10AX grigio"],["BTicino","MatixGO","JG4054","Invertitore assiale 1P 10AX grigio"],["BTicino","MatixGO","JG4055","Pulsante assiale NO 10 A grigio"],["Gewiss","ChoruSmart","GW10677","Modulo 1 comando assiale ausiliario 1 modulo"],["Gewiss","ChoruSmart","GW10678","Modulo 1 comando assiale ausiliario 2 moduli"],["Gewiss","ChoruSmart","GW10679","Modulo 2 comandi assiali ausiliari 1 modulo"],["Gewiss","ChoruSmart","GW10680","Modulo 2 comandi assiali ausiliari 2 moduli"],["AVE","Domus","441002","Deviatore tradizionale 1P 16AX"],["AVE","Domus","441001","Interruttore tradizionale 1P 16AX"]].map(([brand,series,code,description])=>({brand,series,code,description,group:groupName(brand,series,description,code),source:"Catalogo produttore"}))]
function CatalogoGuidato({selected:rawSelected,getKey,onToggle,onQuantity,existing:rawExisting}){
 const selected=asArray(rawSelected),existing=asArray(rawExisting)
 const [marca,setMarca]=useState(""),[serie,setSerie]=useState(""),[gruppo,setGruppo]=useState(""),[query,setQuery]=useState("")
 const [db,setDb]=useState({brand:"",rows:[]}),[loading,setLoading]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(0)
 const marcaRef=useRef(null),serieRef=useRef(null),gruppoRef=useRef(null),articoloRef=useRef(null)
 useEffect(()=>{
  let active=true;setError("")
  if(!marca){setLoading(false);return}
  setLoading(true);setDb({brand:"",rows:[]})
  async function load(){
   const found=new Map(),prefix=prefixByBrand[marca]
   for(const table of ["articoli_preferiti","bolle_righe","materiali_bollettino"]){
    try{
     const rows=await all(()=>supabase.from(table).select("id,codice,descrizione").ilike("codice",prefix+"%").order("id"))
     for(const r of rows){const key=upper(r.codice);if(key&&r.descrizione&&!found.has(key))found.set(key,r)}
    }catch(e){if(active)setError("Lettura parziale dell'archivio: "+e.message)}
   }
   if(active)setDb({brand:marca,rows:[...found.values()]})
  }
  load().catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}
 },[marca,retry])
 const items=useMemo(()=>{
  const list=new Map(),prefix=prefixByBrand[marca]||""
  const stock=db.brand===marca?asArray(db.rows):[]
  const index=new Map(stock.map(r=>[upper(r.codice).slice(prefix.length),r]))
  for(const r of official.filter(r=>r.brand===marca)){
   const existing=index.get(upper(r.code))
   list.set(upper(r.code),{...r,dbCode:clean(existing?.codice),dbDescription:clean(existing?.descrizione)})
  }
  for(const r of stock){
   const code=upper(r.codice).slice(prefix.length);if(!code||list.has(code))continue
   const series=seriesName(marca,r)
   list.set(code,{brand:marca,series,code,description:clean(r.descrizione),dbCode:clean(r.codice),dbDescription:clean(r.descrizione),group:groupName(marca,series,r.descrizione,code),source:"Archivio 220V"})
  }
  return [...list.values()].sort((a,b)=>sort(a.description,b.description))
 },[marca,db])
 const seriesList=[...new Set([...(seriesByBrand[marca]||[]),...items.map(r=>clean(r.series)).filter(Boolean)])]
 const inSeries=items.filter(r=>r.series===serie)
 const groups=[...new Set(inSeries.map(r=>r.group))].sort((a,b)=>groupOrder.indexOf(a)-groupOrder.indexOf(b))
 const matching=inSeries.filter(r=>(!gruppo||r.group===gruppo)&&matches(r.code+" "+r.description+" "+r.group,query))
 const row=r=>({codice:clean(r.dbCode||r.code),descrizione:clean(r.dbDescription)||clean(r.series).toUpperCase()+" – "+clean(r.description)})
 const source=r=>"catalogo_"+r.brand+"_"+r.code
 const selection=r=>selected.find(m=>m.key===getKey(row(r),source(r)))||selected.find(m=>[norm(r.code),norm(prefixByBrand[r.brand]+r.code)].includes(norm(m.codice)))
 const already=r=>existing.some(m=>[norm(r.code),norm(prefixByBrand[r.brand]+r.code)].includes(norm(m.codice)))
 function setBrand(v){setMarca(v);setSerie("");setGruppo("");setQuery("");setTimeout(()=>serieRef.current?.focus(),0)}
 function setSeries(v){setSerie(v);setGruppo("");setQuery("");setTimeout(()=>gruppoRef.current?.focus(),0)}
 function setGroup(v){setGruppo(v);setQuery("");setTimeout(()=>articoloRef.current?.focus(),0)}
 function add(r){if(loading||already(r))return;const s=selection(r);if(s)onQuantity(s.key,(Number(s.quantita)||0)+1);else onToggle(row(r),source(r))}
 return <section style={{background:"#f8fafc",border:"1px solid #cbd5e1",borderRadius:12,padding:12,marginTop:10,color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>Cataloghi produttori · Serie civili</div>
  <small>Selezioni da catalogo integrate con i materiali già presenti nel 220V. Le gamme non sono ancora complete; i comandi ambigui restano da verificare.</small>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,190px),1fr))",gap:10,margin:"14px 0",alignItems:"start"}}>
   <Combo label="1. Marca" placeholder="Scrivi o scegli la marca…" items={Object.keys(seriesByBrand).map(v=>({value:v,label:v}))} value={marca} onPick={setBrand} inputRef={marcaRef}/>
   <Combo label="2. Serie" placeholder="Scrivi o scegli la serie…" items={seriesList.map(v=>({value:v,label:v,detail:items.filter(r=>r.series===v).length+" articoli disponibili"}))} disabled={!marca} value={serie} onPick={setSeries} inputRef={serieRef}/>
   <Combo label="3. Sottocarrello" placeholder="Comandi assiali, prese…" disabled={!serie} items={groups.map(g=>({value:g,label:g,detail:inSeries.filter(r=>r.group===g).length+" articoli"}))} value={gruppo} onPick={setGroup} inputRef={gruppoRef}/>
   <div><label htmlFor="catalogo-articolo" style={{display:"block",fontSize:13,fontWeight:700,marginBottom:5}}>4. Descrizione articolo</label><input id="catalogo-articolo" ref={articoloRef} style={{...field,background:serie?"white":"#e9edf2"}} disabled={!serie} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Es. deviatore, 16 A, codice" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(matching.length===1)add(matching[0])}}}/></div>
  </div>
  {!marca&&<div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{["Plana","Linea","Arké","Eikon"].map(v=><button type="button" key={v} onClick={()=>{setMarca("Vimar");setSerie(v);setGruppo("");setQuery("")}} style={{...button,background:"#e1efff",fontWeight:700}}>{v}</button>)}</div>}
  {loading&&<p role="status">Caricamento materiali della marca…</p>}
  {error&&<div role="alert" style={{fontSize:13}}>{error} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>}
  {serie&&!gruppo&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:6}}>{groups.map(g=><button type="button" style={{...button,fontWeight:700}} key={g} onClick={()=>setGroup(g)}>{g}<small style={{display:"block",fontWeight:400}}>{inSeries.filter(r=>r.group===g).length} articoli</small></button>)}</div>}
  {serie&&!loading&&!inSeries.length&&<p>Serie predisposta, nessun articolo ancora disponibile. Il listino di questa serie deve essere completato.</p>}
  {serie&&(gruppo||query)&&<>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",margin:"8px 0",gap:8}}><b>{gruppo||serie} · {matching.length} articoli</b><button type="button" style={button} onClick={()=>{setGruppo("");setQuery("")}}>Cambia sottocarrello</button></div>
   <div style={{display:"grid",gap:6,maxHeight:440,overflowY:"auto"}}>
    {matching.map(r=>{const sel=selection(r),used=already(r);return <div key={r.code} style={{padding:10,border:"1px solid #cbd5e1",borderRadius:9,background:used?"#dcfce7":sel?"#dbeafe":"white",display:"flex",alignItems:"center",gap:8}}>
     <PhotoThumb code={r.dbCode||(prefixByBrand[r.brand]||"")+r.code}/><div style={{flex:1,minWidth:0,overflowWrap:"anywhere"}}><b>{r.description}</b><small style={{display:"block",color:"#64748b"}}>{r.brand} {r.code} · {r.source}{r.dbCode?" · "+r.dbCode:" · codice grossista da verificare"}</small>{r.brand==="Vimar"&&<a target="_blank" rel="noreferrer" href={"https://www.vimar.com/it/it/catalog/product/index/code/"+encodeURIComponent(r.code)} style={{fontSize:12,color:"#125aa1"}}>Scheda Vimar</a>}{used&&<small style={{display:"block"}}>✓ Già nell'intervento</small>}</div>
     {!used&&<div style={{display:"flex",gap:4,alignItems:"center"}}>{sel&&<><button type="button" aria-label="Riduci quantità" style={button} onClick={()=>onQuantity(sel.key,Math.max(1,(Number(sel.quantita)||1)-1))}>−</button><input type="number" aria-label="Quantità" min="1" value={sel.quantita} style={{width:48,padding:7}} onChange={e=>onQuantity(sel.key,e.target.value)}/></>}<button type="button" disabled={loading} aria-label="Aggiungi articolo" style={{...button,background:"#1976d2",color:"white",fontWeight:800}} onClick={()=>add(r)}>+</button></div>}
    </div>})}
    {!matching.length&&<p>Nessun articolo corrispondente. Prova un'altra descrizione.</p>}
   </div>
  </>}
 </section>
}

export class MaterialiErrorBoundary extends React.Component {
 constructor(props){super(props);this.state={error:null}}
 static getDerivedStateFromError(error){return {error}}
 componentDidCatch(error){console.error("220V: ricerca materiali",error)}
 render(){
  if(!this.state.error)return this.props.children
  return <div role="alert" style={{padding:14,margin:"10px 0",border:"1px solid #e8b5a5",borderRadius:10,background:"#fff7ed",color:"#7c2d12"}}>
   <b>Non è stato possibile visualizzare questa lista.</b>
   <div style={{fontSize:13,margin:"8px 0"}}>L'intervento non è stato chiuso. I dati già inseriti rimangono nel modulo.</div>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <button type="button" style={button} onClick={()=>this.setState({error:null})}>Riprova</button>
    {this.props.onFallback&&<button type="button" style={button} onClick={()=>{this.setState({error:null});this.props.onFallback()}}>Torna alla ricerca materiali</button>}
   </div>
   <details style={{marginTop:8,fontSize:12}}><summary>Dettaglio tecnico</summary>{String(this.state.error?.message||"Errore di visualizzazione")}</details>
  </div>
 }
}


const PhotoContext=React.createContext(0)
let photoDatabase
function openPhotos(){
 if(!photoDatabase)photoDatabase=new Promise((resolve,reject)=>{
  const req=indexedDB.open("220v-foto-materiali",1)
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("photos"))req.result.createObjectStore("photos")}
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 }).catch(e=>{photoDatabase=null;throw e})
 return photoDatabase
}
async function photoGet(code){
 const db=await openPhotos()
 return new Promise((resolve,reject)=>{
  const req=db.transaction("photos","readonly").objectStore("photos").get(String(code||"").trim().toUpperCase())
  req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)
 })
}
function PhotoThumb({code}){
 const rev=React.useContext(PhotoContext),[url,setUrl]=useState(""),[large,setLarge]=useState(false),[visible,setVisible]=useState(false)
 const ref=useRef(null)
 useEffect(()=>{
  if(!ref.current)return
  if(typeof IntersectionObserver==="undefined"){setVisible(true);return}
  const obs=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);obs.disconnect()}},{rootMargin:"150px"})
  obs.observe(ref.current);return()=>obs.disconnect()
 },[])
 useEffect(()=>{
  let active=true;setUrl("");setLarge(false)
  if(visible&&code)photoGet(code).then(v=>{if(active)setUrl(v||"")}).catch(()=>{})
  return()=>{active=false}
 },[code,rev,visible])
 return <div ref={ref} style={{width:60,flexShrink:0}}>
  {url?<button type="button" aria-label={"Ingrandisci foto "+code} onClick={()=>setLarge(true)} style={{border:"1px solid #dbe3ec",borderRadius:8,padding:2,background:"white",cursor:"zoom-in",width:60,height:60}}><img src={url} alt={"Foto "+code} style={{width:"100%",height:"100%",objectFit:"contain"}}/></button>:<div style={{fontSize:10,color:"#64748b",textAlign:"center",padding:"12px 0"}}>Foto non disponibile</div>}
  {large&&url&&<div role="dialog" aria-modal="true" aria-label={"Foto "+code} onClick={()=>setLarge(false)} onKeyDown={e=>{if(e.key==="Escape")setLarge(false)}} style={{position:"fixed",inset:0,zIndex:99999,background:"#0009",display:"grid",placeItems:"center",padding:16}}><div onClick={e=>e.stopPropagation()} style={{background:"white",borderRadius:12,padding:16,maxWidth:"min(90vw,540px)",textAlign:"center",color:"#173653"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><b>{code}</b><button type="button" autoFocus style={button} onClick={()=>setLarge(false)}>Chiudi ×</button></div><img src={url} alt={"Foto "+code} style={{maxWidth:"100%",maxHeight:"70vh",width:400,objectFit:"contain",marginTop:10}}/></div></div>}
 </div>
}
function PhotoImporter({onImported}){
 const [msg,setMsg]=useState(""),[busy,setBusy]=useState(false)
 async function load(e){
  const file=e.target.files?.[0];e.target.value="";if(!file)return
  setBusy(true);setMsg("")
  try{
   if(file.size>250*1024*1024)throw Error("File troppo grande: dividi il pacchetto.")
   const data=JSON.parse(await file.text())
   if(data.format!=="220v-foto-v1"||!Array.isArray(data.photos)||!data.photos.length)throw Error("Formato del pacchetto non riconosciuto.")
   const entries=data.photos.map(r=>{
    const code=String(r.code||"").trim().toUpperCase(),image=r.image
    if(!code||code.length>120||typeof image!=="string"||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image))throw Error("Foto o codice non valido.")
    return [code,image]
   })
   const articles=Array.isArray(data.articles)?data.articles.map(r=>({id:clean(r.id),code:clean(r.code),description:clean(r.description),brand:clean(r.brand),group:clean(r.group),series:clean(r.series),personalCode:clean(r.personalCode),personalGroup:clean(r.personalGroup)})):null
   if(articles&&(articles.length>50000||articles.some(r=>!r.id||!r.description)))throw Error("Archivio articoli non valido.")
   const db=await openPhotos()
   await new Promise((resolve,reject)=>{
    const tx=db.transaction("photos","readwrite"),store=tx.objectStore("photos")
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error("Importazione annullata"))
    for(const [code,image] of entries)store.put(image,code)
    if(articles)store.put(articles,"@220V_ARTICLES")
    const req=store.get("@220V_PHOTO_CODES");req.onsuccess=()=>store.put([...new Set([...(Array.isArray(req.result)?req.result:[]),...entries.map(r=>r[0])])],"@220V_PHOTO_CODES")
   })
   setMsg((articles?articles.length+" materiali e ":"")+entries.length+" foto importate. Cerca il materiale per vederle.");onImported()
  }catch(e){setMsg("Importazione non riuscita: "+e.message)}finally{setBusy(false)}
 }
 return <div style={{padding:10,border:"1px solid #cbd5e1",borderRadius:9,margin:"10px 0",background:"#f8fafc",color:"#173653"}}>
  <label style={{fontSize:13,fontWeight:700}}>Importa archivio materiali e foto <input type="file" accept=".json,application/json" disabled={busy} onChange={load} style={{display:"block",marginTop:5,maxWidth:"100%"}}/></label>
  <small>Carica il pacchetto unico 220V (.json). Materiali e foto restano in questo browser; non vengono pubblicati.</small>
  {busy&&<div role="status">Importazione…</div>}{msg&&<div role="status" style={{marginTop:5,fontWeight:600}}>{msg}</div>}
 </div>
}



function CarrelliDaExcel({articles}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[expanded,setExpanded]=useState(false)
 const guard=useRef(false)
 const groups=useMemo(()=>{
  const map=new Map()
  for(const r of articles){
   const name=clean(r.personalGroup),code=clean(r.code)
   if(!name||!code)continue
   const g=map.get(name)||new Map()
   g.set(upper(code),r);map.set(name,g)
  }
  return [...map.entries()].map(([name,rows])=>({name,rows:[...rows.values()]})).sort((a,b)=>sort(a.name,b.name))
 },[articles])
 async function checked(p){const {data,error}=await p;if(error)throw Error(error.message);return data||[]}
 async function create(){
  if(guard.current||!groups.length)return
  if(!window.confirm("Creare o completare "+groups.length+" carrelli con i nomi della colonna G? Non verranno eliminati materiali o carrelli. Quantità 1; prezzi mancanti da verificare."))return
  guard.current=true;setBusy(true)
  let made=0,added=0,skipped=0,zero=0;const conflicts=[]
  async function run(){
   const carts=await all(()=>supabase.from("bolle_acquisto").select("id,nome,nome_carrello").eq("tipo","carrello").order("id"))
   const codes=[...new Set(groups.flatMap(g=>g.rows.map(r=>r.code)))]
   const prices=new Map()
   for(let i=0;i<codes.length;i+=60){
    const part=await all(()=>supabase.from("articoli_preferiti").select("id,codice,prezzo").in("codice",codes.slice(i,i+60)).order("id"))
    for(const p of part){const price=Number(p.prezzo);if(Number.isFinite(price)&&price>0)prices.set(upper(p.codice),price)}
   }
   for(const g of groups){
    setMessage("Carrello: "+g.name)
    const matches=carts.filter(c=>upper(c.nome_carrello||c.nome)===upper(g.name))
    if(matches.length>1){conflicts.push(g.name);continue}
    let id=matches[0]?.id
    if(id==null){
     const rows=await checked(supabase.from("bolle_acquisto").insert({nome:g.name,nome_carrello:g.name,data:new Date().toISOString(),tipo:"carrello",usata:false,descrizione_ricerca:"220V_IMPORT_EXCEL | "+g.name}).select("id,nome,nome_carrello"))
     if(rows.length!==1)throw Error("Creazione non confermata: "+g.name)
     id=rows[0].id;carts.push(rows[0]);made++
    }
    const current=await all(()=>supabase.from("bolle_righe").select("id,codice,ordine").eq("bolla_id",id).order("id"))
    const seen=new Set(current.map(r=>upper(r.codice)))
    let order=current.reduce((m,r)=>Math.max(m,Number(r.ordine)||0),0)
    const insert=[]
    for(const r of g.rows){
     const key=upper(r.code);if(seen.has(key)){skipped++;continue}
     seen.add(key);const price=prices.get(key)||0;if(!price)zero++
     insert.push({bolla_id:id,ordine:++order,codice:r.code,descrizione:r.description,quantita:1,prezzo:price,totale:price})
    }
    if(insert.length){await checked(supabase.from("bolle_righe").insert(insert));added+=insert.length}
   }
   setMessage("Completato: "+made+" nuovi carrelli, "+added+" materiali aggiunti, "+skipped+" già presenti, "+zero+" prezzi da verificare."+(conflicts.length?" Nomi ambigui non modificati: "+conflicts.join(", "):""))
  }
  try{
   if(navigator.locks)await navigator.locks.request("220v-carrelli-excel",{ifAvailable:true},lock=>{if(!lock)throw Error("Importazione già in corso.");return run()})
   else await run()
  }catch(e){setMessage("Importazione interrotta: "+e.message+". Già salvati: "+made+" carrelli e "+added+" materiali. Puoi riprovare senza reinserire i codici esistenti.")}
  finally{guard.current=false;setBusy(false)}
 }
 if(!groups.length)return null
 return <div style={{border:"1px solid #b9c9dd",borderRadius:9,padding:10,margin:"10px 0",background:"white"}}>
  <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}><b>{groups.length} carrelli Excel · {groups.reduce((n,g)=>n+g.rows.length,0)} materiali</b><button type="button" style={button} onClick={()=>setExpanded(v=>!v)}>{expanded?"Nascondi":"Vedi carrelli"}</button><button type="button" disabled={busy} style={{...button,background:"#1976d2",color:"white",fontWeight:700}} onClick={create}>{busy?"Importazione in corso…":"Crea / completa carrelli nel gestionale"}</button></div>
  {expanded&&<div style={{maxHeight:220,overflowY:"auto",marginTop:8}}>{groups.map(g=><div key={g.name} style={{padding:5,borderBottom:"1px solid #e2e8f0"}}>{g.name} · {g.rows.length} articoli</div>)}</div>}
  {message&&<p role="status">{message}</p>}
 </div>
}

function RicercaCompleta({selected:rawSelected,getKey,onToggle,onQuantity,existing:rawExisting}){
 const selected=asArray(rawSelected),existing=asArray(rawExisting),rev=React.useContext(PhotoContext)
 const [articles,setArticles]=useState([]),[photoCodes,setPhotoCodes]=useState([]),[query,setQuery]=useState(""),[onlyPhotos,setOnlyPhotos]=useState(false),[brand,setBrand]=useState(""),[personalGroup,setPersonalGroup]=useState(""),[page,setPage]=useState(0),[busy,setBusy]=useState(true),[error,setError]=useState("")
 useEffect(()=>{
  let active=true;setBusy(true);setError("")
  Promise.all([photoGet("@220V_ARTICLES"),photoGet("@220V_PHOTO_CODES")]).then(([a,p])=>{if(active){setArticles(asArray(a));setPhotoCodes(Array.isArray(p)?p:[])}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)})
  return()=>{active=false}
 },[rev])
 const hasPhoto=useMemo(()=>new Set(photoCodes),[photoCodes])
 const brands=useMemo(()=>[...new Set(articles.map(r=>r.brand).filter(Boolean))].sort(sort),[articles])
 const personalGroups=useMemo(()=>[...new Set(articles.filter(r=>!brand||r.brand===brand).map(r=>r.personalGroup).filter(Boolean))].sort(sort),[articles,brand])
 const results=useMemo(()=>{
  const q=upper(query)
  const rank=r=>!q?0:upper(r.personalCode)===q?4:upper(r.code)===q?3:upper(r.personalCode).startsWith(q)?2:0
  return articles.filter(r=>(!brand||r.brand===brand)&&(!personalGroup||r.personalGroup===personalGroup)&&(!onlyPhotos||hasPhoto.has(upper(r.code)))&&q.split(/\s+/).every(w=>upper([r.personalCode,r.personalGroup,r.code,r.description,r.brand,r.group,r.series].join(" ")).includes(w))).sort((a,b)=>rank(b)-rank(a))
 },[articles,query,brand,personalGroup,onlyPhotos,hasPhoto])
 const totalPages=Math.max(1,Math.ceil(results.length/50)),cur=Math.min(page,totalPages-1)
 const row=r=>({codice:r.code,descrizione:r.description})
 const source="archivio_completo"
 const find=r=>selected.find(m=>m.key===getKey(row(r),source))||selected.find(m=>r.code?norm(m.codice)===norm(r.code):!m.codice&&norm(m.descrizione)===norm(r.description))
 const used=r=>existing.some(m=>r.code?norm(m.codice)===norm(r.code):!m.codice&&norm(m.descrizione)===norm(r.description))
 function add(r){if(used(r))return;const s=find(r);if(s)onQuantity(s.key,(Number(s.quantita)||0)+1);else onToggle(row(r),source)}
 return <section style={{padding:12,border:"1px solid #cbd5e1",borderRadius:12,marginTop:10,background:"#f8fafc",color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>Tutti i materiali</div>
  <CarrelliDaExcel articles={articles}/>
  {busy?<p>Caricamento archivio…</p>:error?<p role="alert">Archivio locale non leggibile: {error}</p>:!articles.length?<p role="status">Nessun archivio completo importato. Carica sopra il file materiali + foto 220V. Il solo pacchetto foto non contiene le descrizioni.</p>:<>
   <p style={{margin:"6px 0",fontSize:13}}>{articles.length.toLocaleString("it-IT")} materiali disponibili · {articles.filter(r=>hasPhoto.has(upper(r.code))).length} con foto · {articles.filter(r=>r.personalCode).length} con codice personale</p>
   <input type="search" aria-label="Cerca tutti i materiali" style={{...field,fontSize:16}} value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Cerca codice personale, Sonepar, descrizione…" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(results.length===1)add(results[0])}}}/>
   <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",margin:"8px 0"}}>
    <select aria-label="Filtra marca" style={{...field,width:"auto",maxWidth:"100%"}} value={brand} onChange={e=>{setBrand(e.target.value);setPersonalGroup("");setPage(0)}}><option value="">Tutte le marche</option>{brands.map(b=><option key={b} value={b}>{b}</option>)}</select>
    <select aria-label="Sottocarrello personale" style={{...field,width:"auto",maxWidth:"100%"}} value={personalGroup} onChange={e=>{setPersonalGroup(e.target.value);setPage(0)}}><option value="">Tutti i sottocarrelli personali</option>{personalGroups.map(g=><option key={g} value={g}>{g}</option>)}</select>
    <label style={{fontSize:13}}><input type="checkbox" checked={onlyPhotos} onChange={e=>{setOnlyPhotos(e.target.checked);setPage(0)}}/> Solo materiali con foto</label>
   </div>
   <small>{results.length} risultati · pagina {cur+1}/{totalPages}</small>
   <div style={{display:"grid",gap:6,maxHeight:500,overflowY:"auto",marginTop:6}}>
    {results.slice(cur*50,cur*50+50).map(r=>{const sel=find(r),u=used(r);return <div key={r.id} style={{display:"flex",alignItems:"center",gap:8,border:"1px solid #cbd5e1",borderRadius:9,padding:10,background:u?"#dcfce7":sel?"#dbeafe":"white"}}>
     <PhotoThumb code={r.code}/><div style={{flex:1,minWidth:0,overflowWrap:"anywhere"}}>{r.personalCode&&<div style={{fontWeight:800,color:"#1976d2",fontSize:15}}>{r.personalCode}</div>}<b>{r.description}</b><small style={{display:"block",color:"#64748b"}}>{r.code||"Senza codice"} · {r.brand} · {r.personalGroup||r.series||r.group}</small>{u&&<small>✓ Già nell'intervento</small>}</div>
     {!u&&<div style={{display:"flex",gap:4,alignItems:"center"}}>{sel&&<><button type="button" aria-label="Riduci quantità" style={button} onClick={()=>onQuantity(sel.key,Math.max(1,(Number(sel.quantita)||1)-1))}>−</button><input type="number" aria-label="Quantità" min="1" value={sel.quantita} style={{width:48,padding:7}} onChange={e=>onQuantity(sel.key,e.target.value)}/></>}<button type="button" aria-label="Aggiungi articolo" style={{...button,background:"#1976d2",color:"white",fontWeight:800}} onClick={()=>add(r)}>+</button></div>}
    </div>})}
   </div>
   {!results.length&&<p>Nessun risultato. Prova un altro codice o togli i filtri.</p>}
   {totalPages>1&&<div style={{display:"flex",justifyContent:"space-between",marginTop:8}}><button type="button" style={button} disabled={cur===0} onClick={()=>setPage(cur-1)}>← Precedente</button><button type="button" style={button} disabled={cur===totalPages-1} onClick={()=>setPage(cur+1)}>Successiva →</button></div>}
  </>}
 </section>
}

export default function CarrelliRapidi(props){
 const [mode,setMode]=useState("completo"),[photoRevision,setPhotoRevision]=useState(0)
 return <PhotoContext.Provider value={photoRevision}><div style={{marginTop:10}}>
  <PhotoImporter onImported={()=>setPhotoRevision(n=>n+1)}/>
  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
   {[["completo","Tutti i materiali"],["catalogo","Cataloghi produttori"],["archivio","Archivio e carrelli esistenti"]].map(([key,label])=><button key={key} type="button" style={{...button,flex:1,background:mode===key?"#173653":"white",color:mode===key?"white":"#173653",fontWeight:700,textAlign:"center"}} onClick={()=>setMode(key)}>{label}</button>)}
  </div>
  <MaterialiErrorBoundary key={mode} onFallback={()=>setMode(mode==="completo"?"catalogo":"completo")}>
   {mode==="completo"?<RicercaCompleta {...props}/>:mode==="catalogo"?<CatalogoGuidato {...props}/>:<ArchivioRapido {...props}/>}
  </MaterialiErrorBoundary>
 </div></PhotoContext.Provider>
}
