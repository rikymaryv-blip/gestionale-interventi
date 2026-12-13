import {useState} from "react"
import products from "./acti9.json"

const key="220v.acti9.prices.v1"
const euro=new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"})
const green={background:"#006c52",color:"white",padding:"9px 12px",border:0,borderRadius:7,cursor:"pointer"}
function parse(text){
 const rows=JSON.parse(text)
 if(!Array.isArray(rows)||rows.length!==products.length)throw Error()
 const prices={}
 for(const a of products){
  const r=rows.find(x=>x["Codice Sonepar"]===a.codice)
  const net=r["Prezzo netto"],reserved=r["Prezzo riservato"]
  if(![net,reserved??net].every(v=>Number.isFinite(v)&&v>0)||r.Data!=="2026-12-13")throw Error()
  prices[a.codice]={net,reserved}
 }
 return prices
}
function cached(){try{return parse(localStorage.getItem(key))}catch{return null}}
import Catalogo220 from './Catalogo220'
export default function Acti9({onCatalogPick,...props}){
 return <><Catalogo220 {...props} onPick={onCatalogPick||props.onPick}/><Schneider {...props}/></>
}
function Schneider({expanded=false,action,onPick,board,requirePrice,disabled}){
 const [prices,setPrices]=useState(cached)
 const [filter,search]=useState("")
 const [qty,setQty]=useState({})
 const [note,status]=useState("")
 async function load(file){
  if(!file)return
  try{
   const text=await file.text(), next=parse(text)
   localStorage.setItem(key,JSON.stringify(products.map(({codice})=>({"Codice Sonepar":codice,"Prezzo netto":next[codice].net,"Prezzo riservato":next[codice].reserved??null,Data:"2026-12-13"}))))
   setPrices(next);status("10 prezzi caricati su questo dispositivo.")
  }catch{status("Caricamento non riuscito. Scegli Prezzi_220V.json e verifica che la memoria locale sia attiva.")}
 }
 const list=products.filter(a=>filter.trim().toUpperCase().split(/\s+/).every(t=>
  (a.codice+" "+a.descrizione+" C"+a.amp+" "+a.w+"M "+a.breaking+"KA").includes(t)))
 return <details id="schneider" open={expanded||undefined} style={{boxSizing:"border-box",width:"100%",flexBasis:"100%",margin:"10px 0",padding:12,borderRadius:10,background:"#f1faf6",color:"#143931",border:"1px solid #acd8c9",textAlign:"left",fontSize:14}}>
  <summary style={{cursor:"pointer",fontWeight:750}}>Schneider Electric · Acti9 · 10 articoli</summary>
  <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginTop:10}}>
   <input placeholder="Codice, C16, 2M, 30mA…" aria-label="Cerca Schneider" value={filter} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault()}} style={{padding:9,flex:"1 1 180px",minWidth:0,maxWidth:"100%"}}/>
   {!board&&(prices?<button type="button" onClick={()=>{localStorage.removeItem(key);setPrices(null);status("")}}>Rimuovi prezzi locali</button>:<label style={green}>Carica prezzi<input hidden type="file" accept=".json" onChange={e=>{load(e.target.files[0]);e.target.value=""}}/></label>)}
  </div>
  {!board&&<p style={{fontSize:12}}>{prices?"13/12/2026 · Prezzo riservato se disponibile, altrimenti netto. Importi per pezzo.":"Apri Prezzi_220V.json da Carica prezzi. I prezzi restano in questo browser."}</p>}
  {disabled&&<p>Seleziona un cliente e attendi la fine del salvataggio.</p>}
  <div role="status" style={{fontWeight:600}}>{note}</div>
  <div style={{maxHeight:"50vh",overflowY:"auto"}}>
  {!list.length&&<p>Nessun articolo trovato.</p>}
  {list.map(a=>{
   const code=a.codice,p=prices?.[code],cost=p?.reserved??p?.net,n=Number(qty[code]??1)
   const blocked=disabled||(requirePrice&&!cost)||!Number.isInteger(n)||n<1||n>9999
   return <div key={code} style={{background:"white",borderRadius:8,padding:10,margin:"7px 0",display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
    <a target="_blank" rel="noreferrer" href={a.foto}><img loading="lazy" src={a.foto} width="66" height="66" alt={code.slice(3)} style={{objectFit:"contain"}}/></a>
    <div style={{flex:"1 1 180px",lineHeight:1.55}}><strong>{code}</strong> · {code.slice(3)}<br/>{a.descrizione}<br/>
    <b>{a.w} {a.w===1?"modulo":"moduli"}</b> · {a.breaking} kA · {a.volt} · <a target="_blank" rel="noreferrer" href={a.pdf}>Scheda PDF</a>
    {!board&&p&&<div><b>{euro.format(cost)}</b>{p.reserved?" riservato · netto "+euro.format(p.net):" netto"}</div>}</div>
    {onPick&&<div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
    {!board&&<input aria-label={"Quantità "+code} style={{width:60,padding:6}} type="number" min="1" max="9999" value={qty[code]??1} onChange={e=>setQty({...qty,[code]:e.target.value})}/>}
    <button type="button" disabled={blocked} style={{...green,opacity:blocked?.5:1}} onClick={()=>{if(onPick({...a,prezzo_netto:cost},n)!==false)status(code+(board?" · Dati compilati. Premi Salva dati.":" · "+n+" pz aggiunti alla bozza."))}}>{action}</button></div>}
   </div>
  })}
  </div>
 </details>
}
