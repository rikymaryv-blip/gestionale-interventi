import { useEffect, useId, useMemo, useRef, useState } from "react"
import { supabase } from "../supabaseClient"

const prefix="AUTO 220V · "
const clean=v=>String(v??"").trim()
const norm=v=>clean(v).toLocaleLowerCase("it")
const sort=(a,b)=>a.localeCompare(b,"it")
const button={padding:"11px 12px",border:"1px solid #cbd5e1",borderRadius:9,background:"#fff",color:"#173653",cursor:"pointer",textAlign:"left"}
const field={...button,width:"100%",boxSizing:"border-box",cursor:"text"}
async function all(query){
 const rows=[]
 for(let p=0;p<200;p++){
  const {data,error}=await query().range(p*500,p*500+499)
  if(error)throw Error(error.message)
  rows.push(...(data||[]))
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
 const options=items.filter(x=>matches(x.label,query))
 const chosen=items.find(x=>x.value===value)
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

function ArchivioRapido({selected,getKey,onToggle,onQuantity,existing}){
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
       <div style={{flex:1,minWidth:0,overflowWrap:"anywhere"}}><b>{r.descrizione||"Senza descrizione"}</b><small style={{display:"block",color:"#64748b"}}>{r.codice||"Senza codice"}</small>{used&&<small>✓ Già nell'intervento</small>}</div>
       {!used&&<div style={{display:"flex",gap:6,alignItems:"center"}}>{sel&&<><button type="button" aria-label="Riduci quantità" style={button} onClick={()=>Number(sel.quantita)>1?onQuantity(sel.key,Number(sel.quantita)-1):onToggle(r,"carrello_"+cartId)}>−</button><input type="number" aria-label="Quantità" min="1" step="any" value={sel.quantita} style={{width:56,padding:7}} onChange={e=>onQuantity(sel.key,e.target.value)}/></>}<button type="button" aria-label="Aggiungi materiale" style={{...button,background:"#1976d2",color:"#fff",fontWeight:800}} onClick={()=>sel?onQuantity(sel.key,(Number(sel.quantita)||0)+1):onToggle(r,"carrello_"+cartId)}>+</button></div>}
     </div>})}
     {!displayed.length&&<p>Nessun materiale trovato.</p>}
    </div>}
   </>}
  </>}
 </section>
}


const catalogoPlana=[{"group":"Comandi","code":"14000","description":"Interruttore unipolare 10 AX"},{"group":"Comandi","code":"14001","description":"Interruttore unipolare 16 AX"},{"group":"Comandi","code":"14004","description":"Deviatore 10 AX"},{"group":"Comandi","code":"14005","description":"Deviatore 16 AX"},{"group":"Comandi","code":"14013","description":"Invertitore 16 AX"},{"group":"Comandi","code":"14008","description":"Pulsante NO 10 A"},{"group":"Comandi","code":"14010","description":"Pulsante NC 10 A"},{"group":"Comandi","code":"14052","description":"Pulsante a tirante NO 10 A"},{"group":"Comandi","code":"14053","description":"Pulsante a tirante NC 10 A"},{"group":"Prese","code":"14201","description":"Presa italiana P11 10 A"},{"group":"Prese","code":"14203","description":"Presa bipasso P17/11 10/16 A"},{"group":"Prese","code":"14208","description":"Presa Schuko standard tedesco 16 A"},{"group":"Prese","code":"14209","description":"Presa P30 16 A"},{"group":"Prese","code":"14210","description":"Presa universale 16 A"},{"group":"Prese","code":"14211","description":"Presa universale P40 a filo 16 A"},{"group":"Prese speciali","code":"14300.01","description":"Presa TV-RD-SAT diretta"},{"group":"Prese speciali","code":"14300.10","description":"Presa TV-RD-SAT passante 10 dB"},{"group":"Prese speciali","code":"14303","description":"Presa TV-FM-SAT diretta 3 uscite"},{"group":"Prese speciali","code":"14339.13","description":"Presa RJ45 Netsafe Cat.6 UTP"},{"group":"Prese speciali","code":"14337.6","description":"Presa RJ45 Cat.6 UTP con portello"},{"group":"Prese speciali","code":"14320","description":"Presa RJ11 6/4"},{"group":"Prese speciali","code":"14292.AC","description":"Alimentatore USB A+C 12 W 5 V"},{"group":"Comandi speciali","code":"14015","description":"Interruttore bipolare 16 AX"},{"group":"Comandi speciali","code":"14060","description":"Commutatore bipolare 10 AX con frecce e OFF centrale"},{"group":"Comandi speciali","code":"14062","description":"Due pulsanti NO interbloccati con frecce"},{"group":"Comandi speciali","code":"14066","description":"Due pulsanti NO indipendenti"},{"group":"Comandi speciali","code":"14058","description":"Due pulsanti indipendenti NO e NC con simboli ON/OFF"},{"group":"Comandi speciali","code":"14068.B","description":"Pulsante NO 10 A con sede spia diffusore bianco"},{"group":"Comandi speciali","code":"14050","description":"Pulsante NO 10 A con targhetta illuminabile"},{"group":"Comandi speciali","code":"14056.33","description":"Pulsante NO+NC simbolo OFF"},{"group":"Comandi speciali","code":"14056.34","description":"Pulsante NO+NC simbolo ON"},{"group":"Comandi speciali","code":"14063","description":"Commutatore fan-coil 10 AX"},{"group":"Comandi speciali","code":"14083.CU","description":"Interruttore bipolare a chiave unificata 000"},{"group":"Supporti","code":"14601","description":"Supporto 1 modulo con griffe"},{"group":"Supporti","code":"14602","description":"Supporto 2 moduli con griffe interasse 71 mm"},{"group":"Supporti","code":"14612","description":"Supporto 2 moduli centrali con viti"},{"group":"Supporti","code":"14613","description":"Supporto 3 moduli con viti"},{"group":"Supporti","code":"14614","description":"Supporto 4 moduli con viti"},{"group":"Supporti","code":"14617","description":"Supporto 7 moduli con viti"},{"group":"Supporti","code":"14619","description":"Supporto 6 moduli 3+3 con viti"},{"group":"Supporti","code":"14626","description":"Supporto 1 modulo per pannelli"},{"group":"Placche","code":"14641.01","description":"Placca 1 modulo bianca"},{"group":"Placche","code":"14642.01","description":"Placca 2 moduli bianca"},{"group":"Placche","code":"14652.01","description":"Placca 2 moduli centrali bianca"},{"group":"Placche","code":"14653.01","description":"Placca 3 moduli bianca"},{"group":"Placche","code":"14654.01","description":"Placca 4 moduli bianca"},{"group":"Placche","code":"14657.01","description":"Placca 7 moduli bianca"},{"group":"Coprifori","code":"14041","description":"Copriforo 1 modulo bianco"},{"group":"Coprifori","code":"14042","description":"Copriforo 2 moduli bianco"},{"group":"Tasti","code":"14021","description":"Tasto 1 modulo neutro illuminabile"},{"group":"Tasti","code":"14022","description":"Tasto 2 moduli neutro illuminabile"},{"group":"Tasti","code":"14023","description":"Tasto 3 moduli neutro illuminabile"},{"group":"Tasti","code":"14021.C","description":"Tasto 1 modulo simbolo campanello"},{"group":"Tasti","code":"14021.L","description":"Tasto 1 modulo simbolo luce"},{"group":"Tasti","code":"14021.P","description":"Tasto 1 modulo simbolo chiave"},{"group":"Tasti","code":"14026","description":"Tasto 1 modulo con diffusore"},{"group":"Tasti","code":"14027","description":"Tasto 2 moduli con diffusore"},{"group":"Tasti","code":"14029","description":"Tasto 1 modulo con targhetta"},{"group":"Spie e LED","code":"14386.B","description":"Spia diffusore bianco"},{"group":"Spie e LED","code":"14387.R","description":"Spia prismatica rossa"},{"group":"Spie e LED","code":"00936.250.W","description":"Unità LED 250 V 0,35 W bianca"},{"group":"Spie e LED","code":"00936.250.R","description":"Unità LED 250 V 0,35 W rossa"},{"group":"Spie e LED","code":"00936.250.G","description":"Unità LED 250 V 0,35 W verde"},{"group":"Spie e LED","code":"00936.250.A","description":"Unità LED 250 V 0,35 W ambra"},{"group":"Spie e LED","code":"00936.250.B","description":"Unità LED 250 V 0,35 W azzurra"},{"group":"Spie e LED","code":"00935.W","description":"Unità LED 12-24 V 0,1 W bianca"},{"group":"Spie e LED","code":"00935.R","description":"Unità LED 12-24 V 0,1 W rossa"},{"group":"Accessori","code":"14044","description":"Passacavo con serracavo bianco"},{"group":"Accessori","code":"14337.C","description":"Adattatore RJ45 Keystone con portello bianco"},{"group":"Accessori","code":"14801","description":"Contenitore IP40 1 modulo"},{"group":"Accessori","code":"14802","description":"Contenitore IP40 2 moduli"},{"group":"Accessori","code":"14803","description":"Contenitore IP40 3 moduli"},{"group":"Accessori","code":"14804","description":"Contenitore IP40 4 moduli"},{"group":"Accessori","code":"14903","description":"Contenitore IP55 3 moduli"},{"group":"Accessori","code":"14943.01","description":"Calotta IP55 3 moduli bianca"},{"group":"Accessori","code":"14784","description":"Scatola da tavolo 4 moduli bianca"}]
const gruppiPlana=[...new Set(catalogoPlana.map(r=>r.group))]
function CatalogoGuidato({selected,getKey,onToggle,onQuantity,existing}){
 const [marca,setMarca]=useState(""),[serie,setSerie]=useState(""),[gruppo,setGruppo]=useState(""),[query,setQuery]=useState("")
 const [dbCodes,setDbCodes]=useState({}),[codeLoading,setCodeLoading]=useState(true),[codeError,setCodeError]=useState(false)
 const marcaRef=useRef(null),serieRef=useRef(null),gruppoRef=useRef(null),articoloRef=useRef(null)
 useEffect(()=>{
  let active=true
  async function load(){
   const known={}
   const codes=catalogoPlana.map(r=>"VIW"+r.code)
   for(let i=0;i<codes.length;i+=40){
    const part=codes.slice(i,i+40)
    for(const table of ["articoli_preferiti","bolle_righe"]){
     const result=await all(()=>supabase.from(table).select("id,codice").in("codice",part).order("id"))
     for(const r of result)known[r.codice.slice(3)]=r.codice
    }
   }
   if(active)setDbCodes(known)
  }
  load().catch(()=>{if(active)setCodeError(true)}).finally(()=>{if(active)setCodeLoading(false)})
  return()=>{active=false}
 },[])
 const matching=catalogoPlana.filter(r=>r.group===gruppo&&matches(r.code+" "+r.description,query))
 const row=r=>({codice:dbCodes[r.code]||r.code,descrizione:"PLANA – "+r.description})
 const fonte="catalogo_vimar_plana"
 const selection=r=>selected.find(m=>m.key===getKey(row(r),fonte))
 const already=r=>existing.some(m=>[norm(r.code),norm("VIW"+r.code)].includes(norm(m.codice)))
 function setBrand(v){setMarca(v);setSerie("");setGruppo("");setQuery("");setTimeout(()=>serieRef.current?.focus(),0)}
 function setSeries(v){setSerie(v);setGruppo("");setQuery("");setTimeout(()=>gruppoRef.current?.focus(),0)}
 function setGroup(v){setGruppo(v);setQuery("");setTimeout(()=>articoloRef.current?.focus(),0)}
 function add(r){if(codeLoading||already(r))return;const s=selection(r);if(s)onQuantity(s.key,(Number(s.quantita)||0)+1);else onToggle(row(r),fonte)}
 return <section style={{background:"#f8fafc",border:"1px solid #cbd5e1",borderRadius:12,padding:12,marginTop:10,color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>Cataloghi produttori</div>
  <small>Primo carrello: Vimar Plana bianca · 76 articoli · 10 sottocarrelli. Selezione preliminare da verificare sulle schede originali.</small>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,190px),1fr))",gap:10,margin:"14px 0",alignItems:"start"}}>
   <Combo label="1. Marca" placeholder="Scrivi Vimar…" items={[{value:"Vimar",label:"Vimar"}]} value={marca} onPick={setBrand} inputRef={marcaRef}/>
   <Combo label="2. Serie" placeholder="Scrivi Plana…" items={marca?[{value:"Plana",label:"Plana bianca"}]:[]} disabled={!marca} value={serie} onPick={setSeries} inputRef={serieRef}/>
   <Combo label="3. Sottocarrello" placeholder="Scrivi comandi, prese…" disabled={!serie} items={serie?gruppiPlana.map(g=>({value:g,label:g,detail:catalogoPlana.filter(r=>r.group===g).length+" articoli"})):[]} value={gruppo} onPick={setGroup} inputRef={gruppoRef}/>
   <div><label htmlFor="catalogo-articolo" style={{display:"block",fontSize:13,fontWeight:700,marginBottom:5}}>4. Descrizione articolo</label><input id="catalogo-articolo" ref={articoloRef} style={{...field,background:gruppo?"white":"#e9edf2"}} disabled={!gruppo} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Es. deviatore, 16 A, 14005" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(matching.length===1)add(matching[0])}}}/></div>
  </div>
  {!marca&&<button type="button" onClick={()=>{setMarca("Vimar");setSerie("Plana");setGruppo("");setQuery("");setTimeout(()=>gruppoRef.current?.focus(),0)}} style={{...button,background:"#e1efff",fontWeight:700}}>Apri direttamente PLANA ›</button>}
  {serie&&!gruppo&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:6}}>{gruppiPlana.map(g=><button type="button" style={button} key={g} onClick={()=>setGroup(g)}>{g}</button>)}</div>}
  {gruppo&&<>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",margin:"8px 0"}}><b>{gruppo} · {matching.length} articoli</b><button type="button" style={button} onClick={()=>{setGruppo("");setQuery("")}}>Cambia sottocarrello</button></div>
   {codeLoading&&<small>Verifica dei codici nell'archivio…</small>}
   {codeError&&<small>Archivio non raggiungibile: uso i codici produttore, non quelli del grossista.</small>}
   <div style={{display:"grid",gap:6,maxHeight:440,overflowY:"auto"}}>
    {matching.map(r=>{const sel=selection(r),used=already(r);return <div key={r.code} style={{padding:10,border:"1px solid #cbd5e1",borderRadius:9,background:used?"#dcfce7":sel?"#dbeafe":"white",display:"flex",alignItems:"center",gap:8}}>
     <div style={{flex:1,minWidth:0,overflowWrap:"anywhere"}}><b>{r.description}</b><small style={{display:"block",color:"#64748b"}}>Vimar {r.code}{dbCodes[r.code]?" · "+dbCodes[r.code]:" · codice grossista da verificare"}</small><a target="_blank" rel="noreferrer" href={"https://www.vimar.com/it/it/catalog/product/index/code/"+encodeURIComponent(r.code)} style={{fontSize:12,color:"#125aa1"}}>Scheda Vimar</a>{used&&<small style={{display:"block"}}>✓ Già nell'intervento</small>}</div>
     {!used&&<div style={{display:"flex",gap:4,alignItems:"center"}}>{sel&&<><button type="button" aria-label="Riduci quantità" style={button} onClick={()=>Number(sel.quantita)>1?onQuantity(sel.key,Number(sel.quantita)-1):onToggle(row(r),fonte)}>−</button><input type="number" aria-label="Quantità" min="1" value={sel.quantita} style={{width:48,padding:7}} onChange={e=>onQuantity(sel.key,e.target.value)}/></>}<button type="button" disabled={codeLoading} aria-label="Aggiungi articolo" style={{...button,background:"#1976d2",color:"white",fontWeight:800}} onClick={()=>add(r)}>+</button></div>}
    </div>})}
    {!matching.length&&<p>Nessun articolo corrispondente. Prova un'altra descrizione.</p>}
   </div>
  </>}
 </section>
}
export default function CarrelliRapidi(props){
 const [mode,setMode]=useState("catalogo")
 return <div style={{marginTop:10}}>
  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
   {[["catalogo","Cataloghi produttori"],["archivio","Archivio e carrelli esistenti"]].map(([key,label])=><button key={key} type="button" style={{...button,flex:1,background:mode===key?"#173653":"white",color:mode===key?"white":"#173653",fontWeight:700,textAlign:"center"}} onClick={()=>setMode(key)}>{label}</button>)}
  </div>
  <div hidden={mode!=="catalogo"}><CatalogoGuidato {...props}/></div>
  {mode==="archivio"&&<ArchivioRapido {...props}/>}
 </div>
}
