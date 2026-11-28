import { useMemo, useRef, useState } from "react"
import Papa from "papaparse"
import { supabase } from "../supabaseClient"

const PREFIX="AUTO 220V · "
const MARKER="220V_AUTO_ARCHIVIO_V1 | "
const clean=v=>String(v??"").trim()
const norm=v=>clean(v).toUpperCase()
const identity=r=>norm(r.code||r.codice)?"C:"+norm(r.code||r.codice):"D:"+norm(r.desc||r.descrizione)
const batches=(rows,size)=>Array.from({length:Math.ceil(rows.length/size)},(_,i)=>rows.slice(i*size,(i+1)*size))
const sort=(a,b)=>a.localeCompare(b,"it")
const validRows=rows=>rows.filter(r=>r.brand&&r.type&&(r.code||r.desc))
function makeGroups(rows){
 const unique=new Map()
 for(const r of validRows(rows))if(!unique.has(identity(r)))unique.set(identity(r),r)
 const grouped=new Map()
 for(const r of unique.values()){
  const name=PREFIX+r.brand+" – "+r.type
  if(!grouped.has(name))grouped.set(name,{name,brand:r.brand,type:r.type,rows:[]})
  grouped.get(name).rows.push(r)
 }
 return [...grouped.values()].sort((a,b)=>sort(a.name,b.name)).map(g=>({...g,rows:g.rows.sort((a,b)=>sort(a.desc,b.desc))}))
}
async function check(p){const {data,error}=await p;if(error)throw Error(error.message);return data||[]}
async function readAll(query){
 const out=[]
 for(let i=0;i<200;i++){
  const part=await check(query().range(i*500,i*500+499));out.push(...part)
  if(part.length<500)return out
 }
 throw Error("Limite di lettura raggiunto; nessun ulteriore inserimento.")
}
async function importGroups(groups,onProgress){
 const existing=await readAll(()=>supabase.from("bolle_acquisto").select("id,nome_carrello,descrizione_ricerca").eq("tipo","carrello").like("nome_carrello",PREFIX+"%").order("id"))
 const lookup=new Map(), conflicts=new Set()
 for(const e of existing){
  if(lookup.has(e.nome_carrello)||!clean(e.descrizione_ricerca).startsWith(MARKER))conflicts.add(e.nome_carrello)
  lookup.set(e.nome_carrello,e)
 }
 const safe=groups.filter(g=>!conflicts.has(g.name))
 const newGroups=safe.filter(g=>!lookup.has(g.name))
 let created=0,added=0,skipped=0,zero=0
 const priceMap=new Map()
 const codes=[...new Set(safe.flatMap(g=>g.rows.map(r=>r.code).filter(Boolean)))]
 onProgress("Recupero prezzi dai preferiti esistenti…")
 for(const part of batches(codes,80)){
  const prices=await readAll(()=>supabase.from("articoli_preferiti").select("id,codice,prezzo").in("codice",part).order("id"))
  for(const p of prices){const price=Number(p.prezzo);if(Number.isFinite(price)&&price>0)priceMap.set(norm(p.codice),price)}
 }
 onProgress("Creazione dei carrelli mancanti…")
 for(const part of batches(newGroups,30)){
  const inserted=await check(supabase.from("bolle_acquisto").insert(part.map(g=>({nome:g.name,nome_carrello:g.name,data:new Date().toISOString(),tipo:"carrello",usata:false,descrizione_ricerca:MARKER+g.brand+" "+g.type}))).select("id,nome_carrello,descrizione_ricerca"))
  for(const e of inserted)lookup.set(e.nome_carrello,e)
  created+=inserted.length
  if(inserted.length!==part.length)throw Error("Non tutti i carrelli sono stati restituiti dal database. Riprova per completare.")
  onProgress("Carrelli nuovi: "+created+" / "+newGroups.length)
 }
 const ids=safe.map(g=>lookup.get(g.name)?.id).filter(v=>v!=null)
 if(ids.length!==safe.length)throw Error("Mancano ID carrello; importazione interrotta.")
 const present=new Map()
 for(const part of batches(ids,40)){
  const rows=await readAll(()=>supabase.from("bolle_righe").select("id,bolla_id,codice,descrizione,ordine").in("bolla_id",part).order("id"))
  for(const r of rows){
   const id=String(r.bolla_id),p=present.get(id)||{keys:new Set(),order:0}
   p.keys.add(identity(r));p.order=Math.max(p.order,Number(r.ordine)||0);present.set(id,p)
  }
 }
 const pending=[]
 for(const g of safe){
  const id=lookup.get(g.name).id,p=present.get(String(id))||{keys:new Set(),order:0}
  for(const r of g.rows){
   const k=identity(r)
   if(p.keys.has(k)){skipped++;continue}
   p.keys.add(k)
   const price=priceMap.get(norm(r.code))||0
   if(!price)zero++
   pending.push({bolla_id:id,ordine:++p.order,codice:r.code,descrizione:r.desc,quantita:1,prezzo:price,totale:price})
  }
 }
 for(const part of batches(pending,150)){
  await check(supabase.from("bolle_righe").insert(part))
  added+=part.length
  onProgress("Righe inserite: "+added+" / "+pending.length)
 }
 return {created,added,skipped,zero,conflicts:groups.length-safe.length}
}

export default function CarrelliAutomatici({archiveRows,connected}){
 const [csvRows,setCsvRows]=useState([]),[csvInfo,setCsvInfo]=useState(""),[brand,setBrand]=useState(""),[query,setQuery]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[expanded,setExpanded]=useState(""),[show,setShow]=useState(false)
 const guard=useRef(false)
 const rows=csvRows.length?csvRows:archiveRows
 const groups=useMemo(()=>makeGroups(rows),[rows])
 const brands=[...new Set(groups.map(g=>g.brand))].sort(sort)
 const visible=groups.filter(g=>(!brand||g.brand===brand)&&norm(g.name).includes(norm(query)))
 const chosen=brand?groups.filter(g=>g.brand===brand):groups
 const itemCount=groups.reduce((n,g)=>n+g.rows.length,0)
 async function readCSV(file){
  if(!file)return
  try{
   const parsed=Papa.parse(await file.text(),{header:true,delimiter:";",skipEmptyLines:"greedy",transformHeader:h=>h.replace(/^\uFEFF/,"").trim()})
   const headers=parsed.meta.fields||[]
   if(!["Marca / sigla","Tipologia","Descrizione originale","Codice originale"].every(h=>headers.includes(h)))throw Error("Seleziona il CSV classificato 220V, non un listino generico.")
   if(parsed.errors.length)throw Error("CSV non valido: "+parsed.errors[0].message)
   const valid=validRows(parsed.data.map(r=>({brand:clean(r["Marca / sigla"]),type:clean(r.Tipologia),desc:clean(r["Descrizione originale"]),code:clean(r["Codice originale"]),family:clean(r["Famiglia / serie"])})))
   if(!valid.length)throw Error("Nessuna riga valida.")
   setCsvRows(valid);setCsvInfo(valid.length+" righe caricate dal file");setMessage("")
  }catch(e){setCsvInfo(String(e.message||e))}
 }
 async function run(list){
  if(guard.current||!list.length)return
  const n=list.reduce((t,g)=>t+g.rows.length,0)
  if(!window.confirm("Creare o completare "+list.length+" carrelli automatici ("+n+" articoli)? I carrelli personali restano invariati. Quantità iniziale 1; prezzi mancanti a zero, da verificare prima della fatturazione."))return
  guard.current=true;setBusy(true);setMessage("Verifica carrelli esistenti…")
  try{
   const work=async()=>importGroups(list,setMessage)
   const result=navigator.locks?await navigator.locks.request("220v-auto-carrelli",{ifAvailable:true},lock=>{if(!lock)throw Error("Importazione già attiva in un'altra scheda.");return work()}):await work()
   setMessage("Completato: "+result.created+" carrelli nuovi, "+result.added+" righe aggiunte, "+result.skipped+" già presenti, "+result.zero+" nuovi articoli con prezzo da verificare, "+result.conflicts+" carrelli in conflitto non modificati. Apri Materiali → Carrelli.")
  }catch(e){setMessage("Importazione interrotta: "+String(e.message||e)+". Le righe già salvate restano presenti; ripeti la creazione per completare senza reinserirle.")}
  finally{guard.current=false;setBusy(false)}
 }
 const button={padding:"9px 13px",borderRadius:8,border:"1px solid #b9c9dd",cursor:"pointer"}
 return <section style={{border:"1px solid #b9c9dd",borderRadius:10,padding:12,margin:"14px 0"}}>
  <button type="button" onClick={()=>setShow(v=>!v)} style={{...button,width:"100%",textAlign:"left",background:"#e8f1ff",color:"#173653",fontWeight:700}}>🛒 Carrelli automatici per marca e tipologia {show?"▲":"▼"}</button>
  {show&&<div style={{marginTop:12}}><p>Genera carrelli reali nel gestionale dalla classificazione completa, senza modificare i carrelli personali. Gli articoli con tipologia da verificare rimangono in gruppi dedicati.</p>
   <p>{csvRows.length?csvInfo:connected?archiveRows.length+" righe dall'estensione 220V":"Carica il CSV classificato oppure collega l'estensione 3.0."}</p>
   <label>In alternativa, importa il file CSV classificato: <input disabled={busy} type="file" accept=".csv,text/csv" onChange={e=>readCSV(e.target.files?.[0])}/></label>
   {csvInfo&&!csvRows.length&&<p role="alert">{csvInfo}</p>}
   <h3>{groups.length} carrelli · {itemCount} articoli</h3>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <select value={brand} disabled={busy} onChange={e=>{setBrand(e.target.value);setExpanded("")}} style={{...button,minWidth:160}}><option value="">Tutte le marche</option>{brands.map(b=><option key={b}>{b}</option>)}</select>
    <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Filtra nome carrello" style={button}/>
    <button disabled={busy||!chosen.length} style={{...button,background:"#1976d2",color:"white"}} onClick={()=>run(chosen)}>{busy?"Creazione in corso…":brand?"Crea tutti per "+brand:"Crea tutti i "+groups.length+" carrelli"}</button>
   </div>
   <p style={{fontSize:13}}>Quantità proposta: 1. I prezzi positivi vengono recuperati dai preferiti; i prezzi non disponibili restano a zero e vanno verificati prima di fatturare. Non avviare da più computer contemporaneamente.</p>
   {message&&<p role="status" style={{padding:10,background:"#fff3cd",borderRadius:8}}>{message}</p>}
   <div style={{maxHeight:480,overflow:"auto"}}>{visible.map(g=><div key={g.name} style={{borderBottom:"1px solid #ddd",padding:"7px 0"}}>
    <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><button style={{...button,flex:1,textAlign:"left",background:"#fff"}} onClick={()=>setExpanded(expanded===g.name?"":g.name)}>{g.brand} · {g.type} ({g.rows.length}) {expanded===g.name?"▲":"▼"}</button><button style={button} disabled={busy} onClick={()=>run([g])}>Crea / completa</button></div>
    {expanded===g.name&&<ul>{g.rows.map(r=><li key={identity(r)}>{r.desc} <small>{r.code}</small></li>)}</ul>}
   </div>)}</div>
  </div>}
 </section>
}
