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

export default function CarrelliRapidi({selected,getKey,onToggle,onQuantity,existing}){
 const [carts,setCarts]=useState([]),[rows,setRows]=useState([]),[brand,setBrand]=useState(""),[cartId,setCartId]=useState(""),[itemQ,setItemQ]=useState(""),[loading,setLoading]=useState(true),[rowLoading,setRowLoading]=useState(false),[error,setError]=useState(""),[rowError,setRowError]=useState(""),[retry,setRetry]=useState(0)
 const brandRef=useRef(null),typeRef=useRef(null),articleRef=useRef(null),focusArticle=useRef(false)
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
 const matching=carts.filter(c=>c.brand===brand)
 const displayed=rows.filter(r=>matches(r.codice+" "+r.descrizione,itemQ))
 useEffect(()=>{if(cartId&&!rowLoading&&focusArticle.current&&articleRef.current){articleRef.current.focus();focusArticle.current=false}},[cartId,rowLoading])
 const already=r=>existing.some(m=>r.codice?norm(m.codice)===norm(r.codice):!m.codice&&norm(m.descrizione)===norm(r.descrizione))
 const selection=r=>selected.find(m=>m.key===getKey(r,"carrello_"+cartId))
 function home(){setBrand("");setCartId("");setRows([]);setItemQ("");brandRef.current?.focus()}
 function chooseBrand(b){if(b!==brand){setBrand(b);setCartId("");setRows([]);setItemQ("")}setTimeout(()=>typeRef.current?.focus(),0)}
 function chooseCart(id){if(id!==cartId){setRows([]);setCartId(id);setItemQ("");setRowLoading(true);focusArticle.current=true}else articleRef.current?.focus()}
 return <section style={{padding:12,border:"1px solid #cbd5e1",borderRadius:12,background:"#f8fafc",marginTop:12,color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>🛒 Carrelli rapidi</div>
  <p style={{fontSize:13,margin:"5px 0 12px"}}>Scrivi le prime lettere e scegli un suggerimento. Dopo la marca passi alla tipologia e poi all'articolo.</p>
  {loading?<p>Caricamento carrelli…</p>:error?<div role="alert">{error} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>:!carts.length?<p>Nessun carrello salvato. Creali prima da Materiali → Archivio materiali.</p>:<>
   {!carts.some(c=>c.brand!=="Carrelli personalizzati")&&<p style={{fontSize:13}}>I carrelli automatici non risultano ancora salvati. Puoi usare quelli personalizzati già presenti.</p>}
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:10,alignItems:"start"}}>
    <Combo label="1. Marca" placeholder="Scrivi o scegli la marca…" inputRef={brandRef} value={brand} onPick={chooseBrand} items={brands.map(b=>({value:b,label:b,detail:carts.filter(c=>c.brand===b).length+" carrelli"}))}/>
    <Combo label="2. Tipologia / carrello" placeholder={brand?"Scrivi o scegli la tipologia…":"Prima scegli la marca"} inputRef={typeRef} disabled={!brand} value={cartId} onPick={chooseCart} items={matching.map(c=>({value:String(c.id),label:c.type}))}/>
    <div style={{minWidth:0}}>
     <label htmlFor="220v-articolo-rapido" style={{display:"block",fontSize:13,fontWeight:700,marginBottom:5}}>3. Descrizione articolo</label>
     <input id="220v-articolo-rapido" ref={articleRef} style={{...field,background:!activeCart?"#e9edf2":"white"}} disabled={!activeCart||rowLoading} value={itemQ} placeholder={activeCart?"Scrivi descrizione o codice…":"Prima scegli la tipologia"} onChange={e=>setItemQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(displayed.length===1&&!already(displayed[0])){const r=displayed[0],sel=selection(r);if(sel)onQuantity(sel.key,(Number(sel.quantita)||0)+1);else onToggle(r,"carrello_"+cartId)}}}}/>
    </div>
   </div>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10,gap:8}}><small>{brand?brand:"Tutte le marche"}{activeCart?" › "+activeCart.type:""}</small><button type="button" style={button} onClick={home}>Azzera filtri</button></div>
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
