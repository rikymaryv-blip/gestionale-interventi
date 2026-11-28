import { useEffect, useMemo, useState } from "react"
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
export default function CarrelliRapidi({selected,getKey,onToggle,onQuantity,existing}){
 const [carts,setCarts]=useState([]),[rows,setRows]=useState([]),[brand,setBrand]=useState(""),[cartId,setCartId]=useState(""),[q,setQ]=useState(""),[itemQ,setItemQ]=useState(""),[loading,setLoading]=useState(true),[rowLoading,setRowLoading]=useState(false),[error,setError]=useState(""),[rowError,setRowError]=useState(""),[retry,setRetry]=useState(0)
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
 const matching=carts.filter(c=>(!brand||c.brand===brand)&&norm(c.name).includes(norm(q)))
 const displayed=rows.filter(r=>norm(r.codice+" "+r.descrizione).includes(norm(itemQ)))
 const already=r=>existing.some(m=>r.codice?norm(m.codice)===norm(r.codice):!m.codice&&norm(m.descrizione)===norm(r.descrizione))
 const selection=r=>selected.find(m=>m.key===getKey(r,"carrello_"+cartId))
 function home(){setBrand("");setCartId("");setQ("");setItemQ("")}
 function chooseBrand(b){setBrand(b);setCartId("");setQ("")}
 function chooseCart(c){setBrand(c.brand);setCartId(String(c.id));setItemQ("")}
 return <section style={{padding:12,border:"1px solid #cbd5e1",borderRadius:12,background:"#f8fafc",marginTop:12,color:"#173653"}}>
  <div style={{fontWeight:800,fontSize:18}}>🛒 Carrelli rapidi</div>
  <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center",margin:"10px 0"}}>
   <button type="button" style={button} onClick={home}>Marche</button>
   {brand&&<><span>›</span><button type="button" style={button} onClick={()=>chooseBrand(brand)}>{brand}</button></>}
   {activeCart&&<span>› {activeCart.type}</span>}
  </div>
  {loading?<p>Caricamento carrelli…</p>:error?<div role="alert">{error} <button type="button" style={button} onClick={()=>setRetry(x=>x+1)}>Riprova</button></div>:!carts.length?<p>Nessun carrello salvato. Creali prima da Materiali → Archivio materiali.</p>:<>
   {!carts.some(c=>c.brand!=="Carrelli personalizzati")&&<p style={{fontSize:13}}>I carrelli automatici non risultano ancora salvati. Puoi usare quelli personalizzati già presenti.</p>}
   {!cartId&&<input style={field} placeholder="Cerca marca o nome carrello…" value={q} onChange={e=>setQ(e.target.value)}/>}
   {!cartId&&!brand&&!q?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:8,marginTop:10,maxHeight:390,overflowY:"auto"}}>
    {brands.map(b=><button type="button" key={b} style={{...button,fontWeight:700}} onClick={()=>chooseBrand(b)}>{b}<small style={{display:"block",fontWeight:400,color:"#64748b"}}>{carts.filter(c=>c.brand===b).length} carrelli</small></button>)}
   </div>:!cartId?<div style={{display:"grid",gap:7,marginTop:10,maxHeight:390,overflowY:"auto"}}>
    {matching.map(c=><button type="button" key={c.id} style={{...button,fontWeight:700}} onClick={()=>chooseCart(c)}>{!brand?c.brand+" · ":""}{c.type} <span style={{float:"right"}}>›</span></button>)}
    {!matching.length&&<p>Nessun carrello trovato.</p>}
   </div>:<>
    <input style={field} value={itemQ} placeholder="Filtra codice o descrizione del materiale…" onChange={e=>setItemQ(e.target.value)}/>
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
