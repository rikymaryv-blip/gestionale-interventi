import {useCatalog} from "./Catalogo220"
import Acti9 from "./Acti9"
import { useEffect, useMemo, useState } from "react"
import { supabase } from "../supabaseClient"
import CarrelliAutomatici from "./CarrelliAutomatici"

const SOURCE="220v-archivio"
const send=(kind,extra={})=>window.postMessage({source:SOURCE,kind,...extra},window.location.origin)
const clean=v=>String(v??"").trim()
const norm=v=>clean(v).toUpperCase()
const brands={SNR:"Schneider Electric",VIW:"Vimar",BTI:"BTicino",EAO:"Eaton",ABB:"ABB",GEW:"Gewiss",FIN:"Finder",FIS:"Fischer",CEM:"Cembre","3MI":"3M","3FF":"3F Filippi"}
function classify(d){
 const t=norm(d)
 const rules=[[/MAGNETOTERM.*DIFFER|RCBO|ICV40/,"Magnetotermici differenziali"],[/BLOC.*DIFFER|VIGI/,"Blocchi differenziali"],[/DIFFERENZIALE PURO|^IID\b|^PFIM/,"Differenziali puri"],[/MAGNETOTERM|^IC60|^FAZ[- ]/,"Magnetotermici"],[/SCARICATORE|SOVRATENSION/,"Scaricatori"],[/SEZIONATORE/,"Sezionatori"],[/CONTATTOR|TELERUTTOR/,"Contattori"],[/CREPUSCOLAR/,"Crepuscolari"],[/TEMPORIZZATOR/,"Temporizzatori"],[/RELE|RELÈ/,"Relè"],[/NASTRO.*ISOL|TEMFLEX|SCOTCH 23/,"Nastri isolanti"],[/FASCETT/,"Fascette"],[/TASSELLO|DUOPOWER/,"Tasselli"],[/CAPOCORDA/,"Capicorda"],[/PUNTALIN/,"Puntalini"],[/DEVIATOR/,"Deviatori"],[/INVERTITOR/,"Invertitori"],[/PLACCA/,"Placche"],[/COPRIFOR/,"Coprifori"],[/PRESA/,"Prese"],[/PLAFONIER/,"Plafoniere"],[/LAMPAD/,"Lampade"],[/CAVO/,"Cavi elettrici"],[/TUBO|CORRUGATO/,"Tubi"],[/CASSETTA/,"Cassette"],[/CITOFON/,"Citofonia"]]
 return rules.find(([r])=>r.test(t))?.[1]||"Da classificare"
}
const rowFromDb=r=>{const code=clean(r.codice),desc=clean(r.descrizione),prefix=norm(code).slice(0,3);return {id:code||desc,code,desc,brand:brands[prefix]||prefix||"Marca da verificare",type:classify(desc),family:"",status:"Proposta da verificare"}}
const rowFromLocal=r=>({id:clean(r[0]),brand:clean(r[1]),type:clean(r[2]),family:clean(r[3]),desc:clean(r[4]),code:clean(r[5]),status:clean(r[6])})
const key=r=>r.code?"C:"+norm(r.code):"D:"+norm(r.desc)
const labels={none:"Da visionare",sent:"Ricerca inviata",viewed:"Visionato",cart:"Aggiunto al carrello"}
const colors={none:"#fff",sent:"#fff3bf",viewed:"#ffed9c",cart:"#dcfce7"}
const field={padding:10,border:"1px solid #cbd5e1",borderRadius:8,minWidth:0,width:"100%",boxSizing:"border-box"}
const btn={padding:"9px 12px",border:"1px solid #b9c9dd",borderRadius:8,background:"#fff",cursor:"pointer",color:"#173653"}
export default function ArchivioMaterialiPage(){
 const [local,setLocal]=useState([]),[live,setLive]=useState([]),[reviews,setReviews]=useState({}),[connected,setConnected]=useState(false),[tabs,setTabs]=useState([]),[tab,setTab]=useState(""),[msg,setMsg]=useState(""),[loading,setLoading]=useState(true),[errors,setErrors]=useState([])
 const [mode,setMode]=useState("marca"),[brand,setBrand]=useState(""),[type,setType]=useState(""),[family,setFamily]=useState(""),[q,setQ]=useState(""),[filter,setFilter]=useState(""),[page,setPage]=useState(0)
 useEffect(()=>{
  let active=true
  function receive(e){if(e.source!==window||e.origin!==window.location.origin||e.data?.source!=="220v-extension")return;const m=e.data;if(m.kind==="ready"){setConnected(true);if(Array.isArray(m.rows))setLocal(m.rows.map(rowFromLocal));setReviews(m.reviews||{});setTabs(m.tabs||[]);setTab(String(m.selected??""));}if(m.kind==="reviews")setReviews(m.reviews||{});if(m.kind==="response"){setMsg(m.result?.reason|| (m.result?.ok?"Operazione completata":"Operazione non riuscita"));if(m.action==="tabs"||m.action==="select"||m.action==="setup")send("hello")}}
  window.addEventListener("message",receive);send("hello");const timer=setTimeout(()=>send("hello"),1000)
  async function load(table){const out=[];for(let i=0;i<100;i++){const {data,error}=await supabase.from(table).select("id,codice,descrizione").order("id").range(i*500,i*500+499);if(error)throw Error(table+": "+error.message);out.push(...(data||[]));if(!data||data.length<500)return out}throw Error(table+": limite di sicurezza raggiunto")}
  Promise.allSettled(["articoli_preferiti","bolle_righe","materiali_bollettino"].map(load)).then(results=>{if(!active)return;setLive(results.flatMap(r=>r.status==="fulfilled"?r.value:[]).filter(r=>r.codice||r.descrizione).map(rowFromDb));setErrors(results.filter(r=>r.status==="rejected").map(r=>String(r.reason)));setLoading(false)})
  return()=>{active=false;clearTimeout(timer);window.removeEventListener("message",receive)}
 },[])
 const imported=useCatalog()
 const all=useMemo(()=>{const m=new Map();for(const r of live)m.set(key(r),r);for(const r of local)m.set(key(r),r);for(const a of imported){const r={id:a.codice,brand:a.produttore,type:a.tipo,family:a.serie||"",desc:a.descrizione,code:a.codice,status:"",personal:a.personale,ref:a.ref};m.set(key(r),r)}return [...m.values()].sort((a,b)=>a.brand.localeCompare(b.brand,"it")||a.type.localeCompare(b.type,"it")||a.desc.localeCompare(b.desc,"it"))},[live,local,imported])
 const state=r=>reviews["review:"+r.code]?.state||"none"
 const base=all.filter(r=>norm(q).split(/\s+/).every(w=>norm([r.brand,r.type,r.family,r.desc,r.code,r.personal,r.ref].join(" ")).includes(w)))
 const options=(k,rows)=>[...new Set(rows.map(r=>r[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"it"))
 const filtered=base.filter(r=>(!brand||r.brand===brand)&&(!type||r.type===type))
 const found=filtered.filter(r=>(!family||r.family===family)&&(!filter||state(r)===filter))
 const pages=Math.max(1,Math.ceil(found.length/60)),p=Math.min(page,pages-1)
 const select=(value,onChange,list,label)=><select style={field} value={value} onChange={e=>{onChange(e.target.value);setPage(0)}}><option value="">{label}</option>{list.map(v=><option key={v}>{v}</option>)}</select>
 const brandControl=select(brand,v=>{setBrand(v);if(mode==="marca")setType("");setFamily("")},options("brand",base.filter(r=>mode==="marca"||!type||r.type===type)),"Tutte le marche")
 const typeControl=select(type,v=>{setType(v);if(mode==="tipo")setBrand("");setFamily("")},options("type",base.filter(r=>mode==="tipo"||!brand||r.brand===brand)),"Tutte le tipologie")
 function search(r){if(!r.code){setMsg("Articolo senza codice commerciale.");return}if(!connected){navigator.clipboard?.writeText(r.code).then(()=>setMsg("Codice copiato. Incollalo nella ricerca Sonepar."),()=>setMsg("Copia manualmente il codice "+r.code));return}send("search",{code:r.code})}
 return <main style={{color:"#173653",paddingBottom:30}}><header style={{background:"#142e48",color:"white",padding:18,borderRadius:12}}><h2 style={{margin:0}}>220V · Archivio materiali</h2><p style={{margin:"6px 0 0"}}>{all.length.toLocaleString("it-IT")} articoli · {connected?"Estensione Sonepar collegata":"Estensione Sonepar non collegata"}</p></header><Acti9 expanded={location.hash==="#schneider"}/>
 <section style={{margin:"12px 0",padding:12,border:"1px solid #cbd5e1",borderRadius:10}}><b>Secondo monitor · Sonepar</b><div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{connected?<><select style={{...field,width:"auto",maxWidth:"100%"}} value={tab} onChange={e=>{setTab(e.target.value);if(e.target.value)send("select",{id:Number(e.target.value)})}}><option value="">Seleziona finestra Sonepar</option>{tabs.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select><button style={btn} onClick={()=>send("tabs")}>Aggiorna finestre</button><button style={btn} onClick={()=>send("setup")}>Apri Sonepar</button></>:<a href="https://www.sonepar.it/catalog/it-it" target="sonepar220v" rel="noreferrer">Apri Sonepar</a>}</div><p style={{fontSize:13,marginBottom:0}}>{connected?"Sposta Sonepar sul secondo monitor. Il giallo indica ricerca inviata/visionato, il verde un'aggiunta confermata o segnata manualmente. Non è un inventario del carrello in tempo reale.":"Installa l'estensione 3.0 per importare la classificazione completa e inviare i codici direttamente a Sonepar. Senza estensione puoi copiare i codici."}</p>{msg&&<p role="status">{msg}</p>}</section>
 <CarrelliAutomatici archiveRows={local} connected={connected}/>
 {loading&&<p>Caricamento materiali dal database…</p>}{errors.length>0&&<p role="alert">Alcune fonti non sono disponibili: {errors.join("; ")}</p>}
 <div style={{display:"flex",gap:8,margin:"10px 0"}}>{[["marca","Per marca"],["tipo","Per tipologia"]].map(([v,l])=><button key={v} style={{...btn,background:mode===v?"#1976d2":"white",color:mode===v?"white":"#173653"}} onClick={()=>{setMode(v);setBrand("");setType("");setFamily("");setPage(0)}}>{l}</button>)}</div>
 <input style={field} value={q} placeholder="Cerca codice o descrizione…" onChange={e=>{setQ(e.target.value);setPage(0)}}/>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:8,margin:"8px 0"}}>{mode==="marca"?<>{brandControl}{typeControl}</>:<>{typeControl}{brandControl}</>}{select(family,setFamily,options("family",filtered),"Tutte le famiglie")}{select(filter,setFilter,Object.keys(labels),"Tutti gli stati")}</div>
 <p>{found.length} risultati · {all.filter(r=>state(r)==="cart").length} aggiunti</p>
 {found.slice(p*60,p*60+60).map(r=><article key={key(r)} style={{background:colors[state(r)]||"#fff",border:"1px solid #d5deeb",padding:12,borderRadius:8,marginBottom:6,display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><button style={{border:0,background:"transparent",color:"#173653",textAlign:"left",cursor:"pointer",flex:"1 1 240px",padding:0}} onClick={()=>search(r)}><b>{r.desc}</b><div style={{fontSize:13,marginTop:4}}>{r.code} · {r.brand} · {r.type}{r.family?" · "+r.family:""}</div><small>{r.status}</small></button><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}><span style={{fontSize:12}}>{labels[state(r)]}</span><button style={btn} disabled={!r.code} onClick={()=>search(r)}>{connected?"Sonepar":"Copia codice"}</button>{connected&&r.code&&<select aria-label={"Stato "+r.code} style={{...field,width:"auto"}} value={state(r)} onChange={e=>send("manualStatus",{code:r.code,state:e.target.value==="none"?"clear":e.target.value})}><option value="none">Da visionare</option><option value="sent">Ricerca inviata</option><option value="viewed">Visionato</option><option value="cart">Aggiunto al carrello</option></select>}</div></article>)}
 {!found.length&&!loading&&<p>Nessun articolo trovato.</p>}<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:14}}><button style={btn} disabled={p===0} onClick={()=>setPage(p-1)}>Precedente</button><span>Pagina {p+1} di {pages}</span><button style={btn} disabled={p>=pages-1} onClick={()=>setPage(p+1)}>Successiva</button></div></main>
}
