import BoardPhoto220 from "./BoardPhoto220"
import {BoardExtra,BoardTransfer} from "./BoardMaterialsExtra"
import {useCatalog} from "./Catalogo220"
import Acti9 from "./Acti9"
import React,{useState,useEffect,useLayoutEffect,useRef} from "react"
import "./QuadriStudio.css"
import BrotherVirtualPrinter from "./BrotherVirtualPrinter"
import { supabase } from "../supabaseClient"
const TYPES=["Magnetotermico","Differenziale","Magnetotermico differenziale","Orologio digitale","Orologio analogico","Relè","Contattore","Sezionatore","Scaricatore","Spia luminosa","Portafusibile"]
const COMPOSITE="Magnetotermico + blocco Vigi"
TYPES.push(COMPOSITE,"Blocco Vigi","Trasformatore","Alimentatore","Morsettiera","Strumento di misura","Dispositivo libero","Temporizzatore","Relè luce scale")
const KEY="220v.studio.quadri.v1", uid=()=>crypto.randomUUID()

const upper=v=>String(v??"").toUpperCase()
const customerName=v=>upper(v).trim().replace(/\s+/g," ")
function customerIdentity(b,boards){
 if(!b)return ""
 if(b.clienteId)return "id:"+String(b.clienteId)
 const name=customerName(b.cliente);if(!name)return ""
 const ids=[...new Set(boards.filter(a=>customerName(a.cliente)===name&&a.clienteId).map(a=>String(a.clienteId)))]
 return ids.length===1?"id:"+ids[0]:"name:"+name
}
function sameCustomer(a,b,boards){const all=[...boards,a,b].filter(Boolean),key=customerIdentity(a,all);return !!key&&key===customerIdentity(b,all)}
function boardSource(b){
 const devices=b?.devices||[],main=devices.find(d=>d.id===b?.mainId)||devices.find(d=>d.feed==="rete"||String(d.feed||"").startsWith("board:"))
 return main?.feed||b?.initialFeed||""
}
function boardLabel(b){return [b?.name||"QUADRO DA COMPILARE",b?.cantiere].filter(Boolean).join(" · ")}
function feedingBoards(boards,current){
 if(!current)return []
 return boards.filter(b=>{
  if(b.id===current.id||!b.name?.trim()||!sameCustomer(b,current,boards))return false
  let x=b,seen=new Set(current.id?[current.id]:[])
  while(x){if(seen.has(x.id)||!sameCustomer(x,current,boards))return false;seen.add(x.id);const f=boardSource(x);if(!String(f).startsWith("board:"))return true;x=boards.find(y=>y.id===f.slice(6));if(!x)return false}
  return false
 })
}
function boardGroups(boards){
 const groups=new Map()
 for(const b of boards){const key=customerIdentity(b,boards)||"unknown",g=groups.get(key)||{key,cliente:customerName(b.cliente)||"CLIENTE NON ASSEGNATO",clienteId:key.startsWith("id:")?key.slice(3):"",boards:[]};if(g.cliente==="CLIENTE NON ASSEGNATO"&&b.cliente)g.cliente=customerName(b.cliente);g.boards.push(b);groups.set(key,g)}
 return [...groups.values()].sort((a,b)=>a.cliente.localeCompare(b.cliente,"it"))
}
function sourceLabel(b,boards){const f=boardSource(b);if(f==="rete")return "ENEL";if(String(f).startsWith("board:")){const source=boards.find(a=>a.id===f.slice(6));return source?upper(source.name||"QUADRO A MONTE"):"QUADRO A MONTE NON DISPONIBILE"}return "DA DEFINIRE"}
function dependentBoards(boards,id){return boards.filter(b=>b.id!==id&&(boardSource(b)==="board:"+id||(b.devices||[]).some(d=>d.feed==="board:"+id)))}
const poleCount=p=>p==="1P+N"?2:Number(p)||2
const poleLabel=p=>(p==="1P+N"||p==="3P+N")?p:p?p+"P":""
const ordered=ds=>[...ds].sort((a,b)=>a.r-b.r||a.c-b.c)
const MAIN_TYPES=["Sezionatore","Magnetotermico","Magnetotermico differenziale","Differenziale",COMPOSITE]
const BRANDS=["SCHNEIDER ELECTRIC","EATON","BTICINO","ABB","HAGER","GEWISS","SIEMENS","LEGRAND","THEBEN","MISTO"]

// Articoli riscontrati nel catalogo Sonepar Italia; moduli e tipologia da schede Theben.
const THEBEN_CLOCKS=[
 [
  "THE6080101",
  "TR 608 TOP2 S",
  "Orologio digitale",
  1,
  "SETTIMANALE · 1 CANALE · 230–240 V AC",
  "https://www.theben.it/it/tr-608-top2-s-6080101"
 ],
 [
  "THE6100130",
  "TR 610 TOP3",
  "Orologio digitale",
  2,
  "SETTIMANALE · 1 CANALE · 230 V AC",
  "https://www.theben.it/it/tr-610-top3-6100130"
 ],
 [
  "THE6120130",
  "TR 612 TOP3",
  "Orologio digitale",
  2,
  "SETTIMANALE · 2 CANALI · 230 V AC",
  "https://www.theben.it/it/tr-612-top3-6120130"
 ],
 [
  "THE1700130",
  "SELEKTA 170 TOP3",
  "Orologio digitale",
  2,
  "ASTRONOMICO · 1 CANALE · 230 V AC",
  "https://www.theben.it/it/selekta-170-top3-1700130"
 ],
 [
  "THE1800001",
  "SUL 180 A",
  "Orologio analogico",
  1,
  "GIORNALIERO · 1 CANALE · 230–240 V AC · CON RISERVA",
  "https://www.theben.it/it/sul-180-a-1800001"
 ],
 [
  "THE1810011",
  "SUL 181 D",
  "Orologio analogico",
  3,
  "GIORNALIERO · 1 CANALE · 110–230 V AC · CON RISERVA",
  "https://www.theben.it/it/sul-181-d-1810011"
 ]
].map(([codice,series,type,modules,details,url])=>({codice,descrizione:series+" · "+upper(type)+" "+details+" · "+modules+" M",produttore:"THEBEN",brand:"THEBEN",type,series,modules:String(modules),url,ref:codice.slice(3),verifiedClock:true}))
function normalizeBrand(v,c=""){const p=upper(v).trim(),prefix=upper(c).slice(0,3);if(/SCHNEIDER|MERLIN GERIN/.test(p)||prefix==="SNR")return "SCHNEIDER ELECTRIC";if(/EATON|MOELLER/.test(p)||prefix==="EAO")return "EATON";return BRANDS.find(b=>b!=="MISTO"&&p.includes(b))||({BTI:"BTICINO",ABB:"ABB",GEW:"GEWISS",FIN:"FINDER",VIW:"VIMAR",SIE:"SIEMENS",HAG:"HAGER",THE:"THEBEN"})[prefix]||p}
const codeKey=v=>upper(v).replace(/[\s.-]/g,"")
const wordsMatch=(a,v)=>upper(v).trim().split(/\s+/).every(w=>upper([a.codice,a.descrizione,a.brand,a.series].join(" ")).includes(w)||codeKey(a.codice).includes(codeKey(w)))
function enclosureFrom(a){
 const desc=upper(a.descrizione), field=pattern=>(a.tecnica||[]).find(t=>pattern.test(t))?.split(":").slice(1).join(":").trim()||""
 const rev=desc.match(/\(\s*(\d+)\s*X\s*(\d+)\s*\)/), pair=desc.match(/\b(\d+)\s*(?:R|FILE)\s*X?\s*(\d+)\s*M\b/)
 const mod=desc.match(/\b(\d+)\s*(?:MODULI|MOD\.?|M)\b/)
 const dimensions=desc.match(/\b\d{2,4}\s*X\s*\d{2,4}\s*X\s*\d{2,4}\b/)
 const ip=field(/grado di protezione.*:/i)||desc.match(/\bIP\s*[0-9X]{2}\b/)?.[0]||""
 const rows=pair?.[1]||rev?.[2]||"", perRow=pair?.[2]||rev?.[1]||""
 const numericModules=Number(a.moduli)||Number(mod?.[1])||0
 return {code:a.codice,make:a.produttore,desc:a.descrizione,ip,install:/\b(?:PARETE|PAR\.)/.test(desc)?"Parete":/\b(?:INCASSO|INC\.)/.test(desc)?"Incasso":/\bPAVIMENTO\b/.test(desc)?"Pavimento":"",rows,perRow,modules:rows&&perRow?String(Number(rows)*Number(perRow)):numericModules?String(numericModules):"",dims:dimensions?.[0]||"",cls:field(/classe di isolamento.*:/i),photo:a.foto||"",url:a.url||""}
}
function ProductPhoto({item,onPhoto}){
 const [failed,Fail]=useState(false)
 const url=item?.photo||item?.foto||""
 const valid=/^https:\/\/ita-sonita\.mo\.cloudinary\.net\//.test(url)||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url)
 return <div style={{fontSize:12,margin:"4px 0"}}>{valid&&!failed?<img src={url} alt={"Foto "+(item.codice||item.code||"")} onError={()=>Fail(true)} style={{width:75,height:80,objectFit:"contain",background:"white"}}/>:<small>Foto {valid?"non caricata":"non disponibile"}</small>}{(/^https:\/\/www\.sonepar\.it\//.test(item?.url||"")||/^https:\/\/www\.theben\.it\/it\/[a-z0-9-]+$/.test(item?.url||"")||/^SNR[A-Z0-9]+$/i.test(item?.codice||item?.code||""))&&<div><a href={(/^https:\/\/www\.sonepar\.it\//.test(item?.url||"")||/^https:\/\/www\.theben\.it\/it\/[a-z0-9-]+$/.test(item?.url||""))?item.url:"https://www.se.com/it/it/product/"+encodeURIComponent((item.codice||item.code).slice(3))+"/"} target="_blank" rel="noopener noreferrer">Scheda prodotto ↗</a></div>}{onPhoto&&<label style={{display:"block",marginTop:4}}>AGGIUNGI FOTO<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const bitmap=await createImageBitmap(f);const canvas=document.createElement("canvas"),ratio=Math.min(1,360/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const photo=canvas.toDataURL("image/jpeg",.7);onPhoto(photo);Fail(false)}catch{alert("Impossibile leggere la foto. Prova con un JPG.")}}}/></label>}</div>
}
function BoardDetails({board,imported,commit,memory={},onRemember,initialOpen=false}){
 const [open,Open]=useState(initialOpen),[query,Query]=useState(""),[draft,Draft]=useState(board.enclosure||{}),[message,Message]=useState(""),[make,Make]=useState(""),[ip,IP]=useState("")
 const used=(board.devices||[]).reduce((n,d)=>n+(Number(d.w)||0),0), capacity=board.rows*board.cols
 const update=(k,v)=>Draft(d=>({...d,[k]:v}))
 const results=React.useMemo(()=>imported.filter(a=>(!make||a.produttore===make)&&(!ip||upper(enclosureFrom(a).ip).replace(/\s/g,"")===ip)&&/Centralini|Armadi e quadri/i.test(a.tipo||"")&&!/MENSOLA|BINARIO|PIASTRA|ADATTATORE|FLANGIA|PLACCA|ZOCCOLO|MOSTRINA|CENTRALINA/i.test(a.descrizione||"")&&upper(query).trim().split(/\s+/).every(t=>upper([a.codice,a.descrizione,a.produttore].join(" ")).includes(t))).slice(0,60),[imported,query,make,ip])
 function save(){
  const vals=[draft.rows,draft.perRow,draft.modules].filter(v=>v!==undefined&&v!=="")
  if(vals.some(v=>!Number.isInteger(Number(v))||Number(v)<=0)){Message("Controlla i valori dei moduli.");return}
  if(draft.rows&&draft.perRow&&draft.modules&&Number(draft.rows)*Number(draft.perRow)!==Number(draft.modules)){Message("File × moduli per fila non coincide con il totale.");return}
  const data={...draft,code:upper(draft.code).trim()};commit({enclosure:data});if(data.code)onRemember?.(data);Open(false);Message("")
 }
 return <section style={{background:"#fff6d8",border:"1px solid #e1c66c",borderRadius:8,padding:12,margin:"10px 0"}}>
  <div className="qbar"><b style={{flex:1}}>DATI QUADRO</b><button type="button" onClick={()=>{if(!open){Draft(board.enclosure||{});Query("");Make("");IP("");Message("")}Open(!open)}}>{open?"Chiudi":"Modifica / cerca contenitore"}</button></div>
  <div>{board.enclosure?.make||"Marca contenitore da definire"} · {board.enclosure?.code||"Codice da definire"} · {board.enclosure?.ip||"IP da definire"}</div><b>{used} / {capacity} moduli occupati · {capacity-used} liberi</b>
  {board.enclosure?.modules&&Number(board.enclosure.modules)!==capacity&&<p role="alert">Capacità contenitore diversa dalla griglia: verifica le dimensioni. Il fronte quadro non viene ridimensionato automaticamente.</p>}
  {open&&<><div className="qfields"><label>MARCA CONTENITORE<select value={make} onChange={e=>Make(e.target.value)}><option value="">TUTTE</option>{[...new Set(imported.filter(a=>/Centralini|Armadi e quadri/i.test(a.tipo||"")).map(a=>a.produttore).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label><label>GRADO IP<select value={ip} onChange={e=>IP(e.target.value)}><option value="">TUTTI</option>{[...new Set(imported.filter(a=>/Centralini|Armadi e quadri/i.test(a.tipo||"")).map(a=>upper(enclosureFrom(a).ip).replace(/\s/g,"")).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label></div><label>Ricerca contenitore per codice, marca, IP o descrizione<input value={query} onChange={e=>Query(e.target.value)} placeholder="Es. Gewiss IP65 54 M" style={{width:"100%"}}/></label><small>{imported.length?"Catalogo 220V caricato":"Catalogo non caricato: puoi compilare manualmente."}</small><div style={{maxHeight:210,overflowY:"auto"}}>{results.map(a=><button type="button" key={a.codice} style={{display:"block",width:"100%",textAlign:"left",margin:"4px 0"}} onClick={()=>{Draft(d=>({...d,...enclosureFrom(a),...(memory[codeKey(a.codice)]||{}),voltage:d.voltage,current:d.current,notes:d.notes}));Message("")}}><b>{a.codice}</b> {a.descrizione}</button>)}</div>
  {draft.code&&<ProductPhoto key={draft.code} item={draft} onPhoto={v=>update("photo",v)}/>}
  <div className="qfields">{[["code","Codice contenitore"],["make","Marca"],["desc","Descrizione"],["ip","Grado IP"],["install","Installazione (parete/incasso/pavimento)"],["rows","File"],["perRow","Moduli per fila"],["modules","Moduli totali"],["dims","Dimensioni (mm)"],["cls","Classe isolamento"],["voltage","Tensione"],["current","Corrente nominale"],["notes","Note"]].map(([k,label])=><label key={k}>{label}<input value={draft[k]??""} onChange={e=>update(k,e.target.value)}/></label>)}</div>
  <p className="qhint">Dati recuperati dal catalogo, da confermare sulla scheda tecnica. I campi mancanti restano vuoti.</p><div role="status">{message}</div><button type="button" className="qprimary" onClick={save}>SALVA DATI QUADRO</button></>}
 </section>
}
function BoardBom({board}){
 const entries=new Map()
 function add(code,desc,qty=1){if(!String(code||"").trim())return;const key=upper(code).trim(),old=entries.get(key);entries.set(key,{desc:old?.desc||desc,n:(old?.n||0)+qty})}
 add(board.enclosure?.code,board.enclosure?.desc||"Contenitore quadro")
 for(const d of board.devices||[]){add(d.model,d.articleDescription||d.type,terminalQty(d));if(d.type===COMPOSITE)add(d.vigiModel,d.vigiDescription||"Blocco Vigi")}
 return <details style={{margin:"10px 0",background:"white",padding:10,border:"1px solid #b5c5d3",borderRadius:8}}><summary><b>DISTINTA MATERIALI · {entries.size} codici</b></summary>{[...entries].map(([code,a])=><div key={code} style={{display:"flex",gap:10,justifyContent:"space-between",padding:6,borderBottom:"1px solid #ddd"}}><span><b>{code}</b><br/><small>{a.desc}</small></span><b>× {a.n}</b></div>)}</details>
}
function technical(a){
 const t=upper(a.descrizione),p=upper(a.produttore),c=upper(a.codice)
 const brand=normalizeBrand(p||(/\bTHEBEN\b/.test(t)?"THEBEN":""),c)
 let type=({"MAGNETOTERMICI":"Magnetotermico","MAGNETOTERMICI DIFFERENZIALI":"Magnetotermico differenziale","DIFFERENZIALI PURI":"Differenziale","BLOCCHI DIFFERENZIALI":"Blocco Vigi","SEZIONATORI":"Sezionatore","CONTATTORI":"Contattore","SCARICATORI":"Scaricatore","MORSETTI":"Morsettiera","MORSETTI DA BARRA":"Morsettiera","MORSETTIERE":"Morsettiera","TEMPORIZZATORI":"Temporizzatore","RELÈ LUCE SCALE":"Relè luce scale","RELE LUCE SCALE":"Relè luce scale","LUCE SCALE":"Relè luce scale","RELÈ":"Relè","RELE":"Relè"})[upper(a.tipologia)]||""
 if(/BLOC[.\s-]*(?:CO[.\s-]*)?(?:VIGI|DIFF)/.test(t))type="Blocco Vigi"
 else if(/MAGNETOT(?:ERMIC[OI])?[.\s-]*DIFF|MAGN[.\s-]*DIFF|\b(?:MTD|RCBO|ICV40[A-Z]*)\b/.test(t))type="Magnetotermico differenziale"
 else if(/SEZION|INT[.\s-]*VARIO|\bISW(?:-NA)?\b|INT[.\s-]*MANOVRA/.test(t))type="Sezionatore"
 else if(/DIFFERENZIAL|INT[.\s-]*DIFF|\b(?:RCCB|IID|F200)\b/.test(t))type="Differenziale"
 else if(/MAGNETOT|\b(?:MCB|IC40[A-Z]*|IC60[A-Z]*|FAZ|PLS4|PLN4|C120[NH]?)\b/.test(t))type="Magnetotermico"
 else if(/(?:LUCE|LUCI)[.\s-]+SCAL[EA]|ILLUMINAZIONE[.\s-]+SCALE|TEMP[.\s-]*SCAL[EA]/.test(t))type="Relè luce scale"
 else if(/\b(?:TEMPORIZZATOR[EI]|TEMPORIZZAT[OA]|TEMPOR[.]?)\b|REL[ÈE].*RITARD/.test(t))type="Temporizzatore"
 else if(/CONTATTOR|\bCONTATT\./.test(t))type="Contattore"
 else if(/(?:OROLOG(?:IO|I)|ORARI[OI]|PROGRAMMATOR[EI]\s+ORARI[OI])[^\n]*\bDIG(?:IT(?:AL[EI])?)?\b|\bDIGITAL[EI]\b[^\n]*(?:OROLOG(?:IO|I)|ORARI[OI])/.test(t+" "+upper(a.tipologia)))type="Orologio digitale"
 else if(/(?:OROLOG(?:IO|I)|ORARI[OI]|PROGRAMMATOR[EI]\s+ORARI[OI])[^\n]*\b(?:ANALOG(?:IC[OIAE])?|MECCANIC[OIAE]|CAVALIERI)\b|\bANALOGIC[OI]\b[^\n]*(?:OROLOG(?:IO|I)|ORARI[OI])/.test(t+" "+upper(a.tipologia)))type="Orologio analogico"
 else if(/PASSO[ -]*PASSO|\bREL[ÈE](?:\b|[.])|REL[ÈE].*IMPULS/.test(t))type="Relè"
 else if(/SCARICATOR[EI]|\bSPD\b|LIMITATOR[EI]\s+(?:DI\s+)?SOVRATENS|\bSCARIC\./.test(t))type="Scaricatore"
 else if(/PORTAFUSIB/.test(t))type="Portafusibile"
 else if(/\bMORSETT(?:O|IERA|I|IERE)\b|\bMORSETT\.|^\s*MORS[. ]/.test(t))type="Morsettiera"
 const pm=t.match(/\b([13])\s*P\s*\+?\s*N\b/),poles=pm?pm[1]+"P+N":(t.match(/\b([1-4])\s*P(?:OLI)?\b/)||[])[1]||""
 const cm=["Magnetotermico","Magnetotermico differenziale"].includes(type)?t.match(/\b([BCD])\s*(\d{1,3}(?:[.,]\d+)?)\s*A?\b/):null,amps=[...new Set([...t.matchAll(/(?:^|[\s,;/(-])(\d+(?:[.,]\d+)?)\s*A\b/g)].map(m=>Number(m[1].replace(",","."))).filter(n=>n>0&&n<=1600))]
 const amp=cm?Number(cm[2].replace(",",".")):amps.length===1?amps[0]:""
 const k=t.match(/\b(\d+(?:[.,]\d+)?)\s*KA\b/),legacy=[...new Set([...t.matchAll(/\b(4500|6000|10000|15000|20000|25000|36000|50000|70000|100000)\s*A\b/g)].map(m=>Number(m[1])/1000))]
 const ka=k?Number(k[1].replace(",",".")):legacy.length===1&&["Magnetotermico","Magnetotermico differenziale"].includes(type)?legacy[0]:""
 return {...a,brand,type,poles,amp:String(amp),curve:cm?.[1]||"",ka:String(ka).replace(".",","),ma:(t.match(/\b(\d+(?:[.,]\d+)?)\s*MA\b/)||[])[1]||"",diff:(t.match(/\bTIPO\s+(A\s+SI|F\s+SI|AC|A|F|B)\b/)||[])[1]||"",series:(t.match(/\b(?:ICV40[A-Z]*|IC40[A-Z]*|IC60[A-Z]*|C120[A-Z]*|RESI9|ISW(?:-NA)?|ACTI9|FAZ|PLS4|PLN4|F200|VARIO|NSX[M]?)\b/)||[])[0]||"",modules:(t.match(/\b(\d{1,2})\s*(?:MODULI|MOD\.?|M)\b/)||[])[1]||""}
}
function validFeed(devices,id,feed){let seen=new Set([id]),x=feed;while(x&&x!=="rete"&&!String(x).startsWith("board:")){if(seen.has(x))return false;seen.add(x);const d=devices.find(a=>a.id===x);if(!d)return false;x=d.feed}return true}
const NEWKEY="220v.studio.quadri.v2"
const OTHER=["Orologio digitale","Orologio analogico","Relè","Contattore","Scaricatore","Portafusibile","Trasformatore","Spia luminosa","Alimentatore","Morsettiera","Strumento di misura","Dispositivo libero","Temporizzatore","Relè luce scale"]
const ABBR={"Magnetotermico":"MT","Magnetotermico differenziale":"MTD",[COMPOSITE]:"MT + VIGI","Differenziale":"DIFF","Sezionatore":"SEZ","Orologio digitale":"OROLOGIO","Orologio analogico":"OROLOGIO","Relè":"RELÈ","Contattore":"CONT.","Scaricatore":"SPD","Portafusibile":"FUS.","Trasformatore":"TR.","Spia luminosa":"SPIA","Alimentatore":"ALIM.","Morsettiera":"MORS.","Strumento di misura":"MIS.","Dispositivo libero":"LIBERO","Temporizzatore":"TEMP.","Relè luce scale":"LUCE SCALE"}
const AUX_FIELDS={
 "Scaricatore":[["spdClass","TIPO SPD","ES. T1 / T2 / T3"],["spdUc","Uc (V)","TENSIONE MASSIMA CONTINUA"],["spdIn","In SPD (kA)","CORRENTE NOMINALE DI SCARICA"],["spdImax","Imax (kA)","CORRENTE MASSIMA"],["spdIimp","Iimp (kA)","SE PRESENTE"]],
 "Morsettiera":[["terminalKind","TIPO MORSETTO","PASSANTE / PE / N / ALTRO"],["terminalSection","SEZIONE MORSETTO (mm²)","ES. 2,5"],["terminalColor","COLORE","ES. GRIGIO"],["terminalQty","QUANTITÀ MORSETTI","N. PEZZI"]],
 "Contattore":[["coilVoltage","TENSIONE BOBINA","ES. 230 V AC"],["contacts","CONTATTI","ES. 2 NA + 2 NC"],["utilization","CATEGORIA D’IMPIEGO","ES. AC-1 / AC-3"]],
 "Relè":[["coilVoltage","TENSIONE BOBINA","ES. 24 V DC"],["contacts","CONTATTI","ES. 1 NA"],["relayFunction","FUNZIONE RELÈ","ES. PASSO-PASSO"]],
 "Temporizzatore":[["coilVoltage","ALIMENTAZIONE AUSILIARIO","ES. 230 V AC"],["contacts","CONTATTI","ES. 1 SCAMBIO"],["timerRange","CAMPO TEMPI","ES. 1–10 MIN"],["timerFunction","FUNZIONE TEMPORIZZATA","ES. RITARDO ALL’ECCITAZIONE"]],
 "Relè luce scale":[["coilVoltage","ALIMENTAZIONE AUSILIARIO","ES. 230 V AC"],["contacts","CONTATTI","ES. 1 NA"],["timerRange","CAMPO TEMPI","ES. 1–7 MIN"]],
 "Orologio digitale":[["coilVoltage","ALIMENTAZIONE AUSILIARIO","ES. 230 V AC"],["contacts","CONTATTI","ES. 1 SCAMBIO"]],
 "Orologio analogico":[["coilVoltage","ALIMENTAZIONE AUSILIARIO","ES. 230 V AC"],["contacts","CONTATTI","ES. 1 SCAMBIO"]]
}
const AUX_KEYS=[...new Set(Object.values(AUX_FIELDS).flatMap(a=>a.map(x=>x[0])))]
const AUX_CURRENT=["Contattore","Relè","Temporizzatore","Relè luce scale","Orologio digitale","Orologio analogico"]
const auxConfig=(a,type=a?.type)=>Object.fromEntries((AUX_FIELDS[type]||[]).map(([k])=>[k,a?.[k]||""]))
const terminalQty=d=>d.type==="Morsettiera"?(Number.isSafeInteger(Number(d.terminalQty))&&Number(d.terminalQty)>0?Number(d.terminalQty):1):1
const auxSummary=d=>d.type==="Morsettiera"?[terminalQty(d)+" PZ",d.terminalKind,d.terminalSection?d.terminalSection+" mm²":"",d.terminalColor].filter(Boolean).join(" · "):d.type==="Scaricatore"?[d.spdClass,d.spdUc?"Uc "+d.spdUc+" V":"",d.spdIn?"In "+d.spdIn+" kA":"",d.spdImax?"Imax "+d.spdImax+" kA":"",d.spdIimp?"Iimp "+d.spdIimp+" kA":""].filter(Boolean).join(" · "):[d.coilVoltage,d.contacts,d.utilization,d.timerRange,d.timerFunction,d.relayFunction].filter(Boolean).join(" · ")
const QUICK_GROUPS=[["INTERRUTTORI",["Sezionatore","Magnetotermico","Magnetotermico differenziale","Differenziale",COMPOSITE,"Portafusibile"]],["SCARICATORI",["Scaricatore"]],["MORSETTI",["Morsettiera"]],["CONTATTORI",["Contattore"]],["TEMPORIZZATORI",["Temporizzatore"]],["RELÈ",["Relè"]],["LUCE SCALE",["Relè luce scale"]],["OROLOGI",["Orologio digitale","Orologio analogico"]],["ALTRI",["Trasformatore","Spia luminosa","Alimentatore","Strumento di misura","Dispositivo libero"]]]

const empty=(name,rows,cols)=>({id:uid(),name,rows,cols,devices:[],last:"rete",mm:18,height:12,paper:"A3",cliente:"",cantiere:""})
const configOf=d=>({type:d.type,w:Number(d.w),model:d.model||"",cable:d.cable||"",mt:d.mt,vigi:d.vigi,vigiModel:d.vigiModel||"",vigiSide:d.vigiSide||"destra",amp:d.amp||"",curve:d.curve||"",poles:d.poles||"",rcd:d.rcd||"",ma:d.ma||"",series:d.series||"",breaking:d.breaking||"",articleDescription:d.articleDescription||"",producer:d.producer||"",vigiDescription:d.vigiDescription||"",...auxConfig(d)})
const configured=d=>!!String(d.name||"").trim()&&!d.unnamed
function archiveEntry(d,b){return {name:d.name,...configOf(d),feedName:d.feed==="rete"?"ENEL":b.devices.find(x=>x.id===d.feed)?.name||d.sourceFeed||"",board:b.name}}
const signature=a=>JSON.stringify([a.name,a.type,a.w,a.model,a.cable,a.poles,a.amp,a.curve,a.rcd,a.breaking,a.mt,a.vigi,a.vigiModel,a.vigiSide,a.feedName,...AUX_KEYS.map(k=>a[k])])
function combinedArchive(s){const all=[...(s.archive||[]),...(s.boards||[]).flatMap(b=>(b.devices||[]).filter(configured).map(d=>archiveEntry(d,b)))];return [...new Map(all.map(a=>[signature(a),a])).values()].filter(a=>a.name&&Number.isInteger(Number(a.w))&&Number(a.w)>0)}
function load(){try{const a=JSON.parse(localStorage.getItem(NEWKEY));if(a&&Array.isArray(a.boards)&&a.reset20261213v18===true)return a;const old=a||JSON.parse(localStorage.getItem(KEY));return {boards:[],id:null,archive:combinedArchive(old||{}),articleMemory:old?.articleMemory||{},reset20261213:true,reset20261213v18:true}}catch{return {boards:[],id:null,archive:[],articleMemory:{},reset20261213:true,reset20261213v18:true}}}
function graphic(t){return <svg width="100%" height="100%" viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true"><rect x="1" y="1" width="58" height="98" rx="3" fill="#dbe1db" stroke="#85948c"/>{[14,46].map(x=><g key={x}>{[10,90].map(y=><g key={y}><circle cx={x} cy={y} r="5" fill="#9ba6a1" stroke="#788680"/><path d={`M${x-3} ${y+3}l6 -6`} stroke="#586962"/></g>)}</g>)}<rect x="4" y="23" width="52" height="53" rx="2" fill="#fafaf5"/>{t==="Blocco Vigi"?<><rect x="8" y="29" width="44" height="4" fill="#46966b"/><text x="30" y="46" fontSize="12" fontWeight="bold" textAnchor="middle">VIGI</text><rect x="12" y="52" width="36" height="15" rx="3" fill="#d9b746"/><text x="30" y="63" fontSize="8" textAnchor="middle">TEST</text></>:t==="Orologio digitale"?<><rect x="8" y="30" width="44" height="24" rx="3" fill="#94ac91"/><text x="30" y="46" fontSize="12" textAnchor="middle" fill="#20362b">12:00</text><circle cx="18" cy="64" r="4" fill="#61716c"/><circle cx="42" cy="64" r="4" fill="#61716c"/></>:t==="Orologio analogico"?<><circle cx="30" cy="49" r="21" fill="white" stroke="#344842"/><path d="M30 33v16l12 6M30 28v5m0 32v5M9 49h5m32 0h5" stroke="#344842" fill="none" strokeWidth="2"/></>:t==="Relè"||t==="Contattore"?<><rect x="9" y="30" width="42" height="18" rx="2" fill={t==="Relè"?"#a8bdcd":"#344d5c"}/><path d="M10 62h13l15-11m0 11h12" stroke="#344842" fill="none" strokeWidth="2"/><text x="30" y="73" fontSize="8" textAnchor="middle">A1 / A2</text></>:t==="Scaricatore"?<><rect x="10" y="29" width="40" height="37" fill="#cfad53"/><rect x="23" y="35" width="14" height="9" fill="#25804e"/><path d="M34 47l-11 8h8l-5 9" fill="none" stroke="#303b35" strokeWidth="2"/></>:t==="Spia luminosa"?<><circle cx="30" cy="48" r="18" fill="#c74a3e" stroke="#75271d"/><circle cx="25" cy="42" r="6" fill="#f3a295"/></>:t==="Portafusibile"?<><rect x="18" y="29" width="24" height="43" rx="4" fill="#48575b"/><rect x="23" y="34" width="14" height="26" fill="#e1e4dc"/></>:<><rect x="8" y="29" width="44" height="4" fill="#46966b"/><text x="9" y="43" fontSize="8" fill="#333">{t==="Differenziale"?"TEST":t==="Sezionatore"?"I / O":"I / O"}</text><rect x="9" y="50" width="42" height="15" rx="3" fill={t==="Sezionatore"?"#be594b":"#384950"}/>{t.includes("ifferenziale")&&<rect x="41" y="67" width="10" height="7" fill="#d7b449"/>}</>}</svg>}
function DeviceGraphic({d}){
 if(d.type!==COMPOSITE)return graphic(d.type)
 const mt=Math.max(1,Number(d.mt)||1),vigi=Math.max(1,Number(d.vigi)||1)
 const parts=d.vigiSide==="sinistra"?[["Blocco Vigi",vigi],["Magnetotermico",mt]]:[["Magnetotermico",mt],["Blocco Vigi",vigi]]
 return <div style={{display:"flex",width:"100%",height:"100%",pointerEvents:"none"}}>{parts.map(([t,n])=><div key={t} style={{width:100*n/(mt+vigi)+"%",height:"100%",minWidth:0}}>{graphic(t)}</div>)}</div>
}
// Misura il testo effettivo, non il numero di caratteri: il contenitore resta in scala.
function FittedLabel({text,max=15,width=44,height=31}){
 // SVG: una riga di testo non può andare a capo per effetto del CSS.
 const words=String(text||"").trim().split(/\s+/).filter(Boolean)
 if(!words.length)return null
 const w=Math.max(1,width),h=Math.max(1,height)
 const ctx=document.createElement("canvas").getContext("2d")
 const measure=(line,size)=>{
   if(!ctx)return line.length*size*.8
   ctx.font="750 "+size+"px Arial, sans-serif"
   return ctx.measureText(line).width
 }
 function layout(size){
   const lines=[]
   let line=""
   for(const word of words){
     const next=line?line+" "+word:word
     if(line&&measure(next,size)>w){lines.push(line);line=word}
     else line=next
   }
   if(line)lines.push(line)
   return {lines,ok:lines.length<=3&&lines.length*size*1.14<=h&&lines.every(l=>measure(l,size)<=w)}
 }
 let lo=0.01,hi=max
 for(let i=0;i<20;i++){
   const mid=(lo+hi)/2
   if(layout(mid).ok)lo=mid
   else hi=mid
 }
 const size=Math.max(.01,Math.floor(lo*100)/100)
 const {lines}=layout(size)
 return <svg className="qfit-svg" viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={words.join(" ")} style={{display:"block",width:"100%",height:"100%",minWidth:0,minHeight:0,flex:"1 1 auto",overflow:"hidden"}}>
   {lines.map((line,i)=><text key={i} x={w/2} y={h/2+(i-(lines.length-1)/2)*size*1.14} textAnchor="middle" dominantBaseline="central" fontFamily="Arial, sans-serif" fontWeight="750" fontSize={size} fill="#111" textLength={Math.min(w,measure(line,size))} lengthAdjust="spacingAndGlyphs" style={{whiteSpace:"pre",wordBreak:"keep-all",overflowWrap:"normal"}}>{line}</text>)}
 </svg>
}

// Etichette di stampa: misura reale dei caratteri, righe bilanciate e margini interni.
function PrintLabel({text,max=18,width=44,height=31}){
 const words=String(text||"").trim().split(/\s+/).filter(Boolean)
 if(!words.length)return null
 const w=Math.max(1,width),h=Math.max(1,height)
 const font="Arial, Helvetica, sans-serif",weight=700
 const ctx=document.createElement("canvas").getContext("2d")
 const padX=Math.min(5,w*.10),padY=Math.min(2.5,h*.08)
 const innerW=Math.max(.1,w-2*padX),innerH=Math.max(.1,h-2*padY)
 const lineHeight=1.08
 // La misura standard è comune a tutte le caselle della stessa altezza,
 // ed è dimensionata per ospitare due righe senza dover ridurre il testo.
 const standard=Math.min(max,innerH/(2*lineHeight))
 const widths=new Map()
 if(ctx)ctx.font=weight+" 100px "+font
 const measure=line=>{
   if(!widths.has(line))widths.set(line,Math.max(.1,(ctx?ctx.measureText(line).width:line.length*67)/100))
   return widths.get(line)
 }
 let best=null
 function assess(lines){
   const lengths=lines.map(measure),longest=Math.max(...lengths),shortest=Math.min(...lengths)
   const size=Math.min(standard,innerW/longest,innerH/(lines.length*lineHeight))
   // Prima conserva la misura standard, poi sceglie la disposizione più semplice.
   const score=(lines.length-1)+(1-shortest/longest)*.30
   if(!best||size>best.size+1e-6||(Math.abs(size-best.size)<=1e-6&&score<best.score))best={lines,size,score}
 }
 if(words.length<=2){
   // Esattamente due parole: una parola per riga, anche se starebbero insieme.
   assess(words)
 }else{
   assess([words.join(" ")])
   for(let i=1;i<words.length;i++){
     assess([words.slice(0,i).join(" "),words.slice(i).join(" ")])
     for(let j=i+1;j<words.length;j++)assess([words.slice(0,i).join(" "),words.slice(i,j).join(" "),words.slice(j).join(" ")])
   }
 }
 const size=Math.max(.01,Math.floor(best.size*100)/100)
 return <svg className="qfit-svg" viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={words.join(" ")} style={{display:"block",width:"100%",height:"100%",minWidth:0,minHeight:0,overflow:"hidden"}}>
   {best.lines.map((line,i)=><text key={i} x={w/2} y={h/2+(i-(best.lines.length-1)/2)*size*lineHeight} textAnchor="middle" dominantBaseline="central" fontFamily={font} fontWeight={weight} fontSize={size} fill="#111" style={{whiteSpace:"pre"}}>{line}</text>)}
 </svg>
}

function StepNumber({value,onChange,min=1,max=48,step=1,label="Quantità",compact=false}){
 const clamp=v=>Math.min(max,Math.max(min,Number((Math.round(v/step)*step).toFixed(4))))
 const n=Number(value)||min
 const [typed,Typed]=useState(null)
 const buttonStyle={padding:0,minWidth:compact?30:38,width:compact?30:38,minHeight:compact?34:40,height:compact?34:40,fontSize:18,lineHeight:1,display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0,touchAction:"manipulation"}
 function adjust(dir){Typed(null);onChange(clamp(n+dir*step))}
 return <span style={{display:"inline-flex",alignItems:"center",gap:3,verticalAlign:"middle",maxWidth:"100%"}}>
 <button type="button" aria-label={"Diminuisci "+label} title={"Diminuisci "+label} disabled={n<=min} onClick={()=>adjust(-1)} style={buttonStyle}>▼</button>
 <input aria-label={label} type="text" inputMode={step===1?"numeric":"decimal"} value={typed??String(value??min)} onChange={e=>{const v=e.target.value.replace(",",".");Typed(v);const num=Number(v);if(v.trim()&&Number.isFinite(num)&&num>=min&&num<=max&&(step!==1||Number.isInteger(num)))onChange(num)}} onBlur={()=>{if(typed!==null&&typed.trim()&&Number.isFinite(Number(typed)))onChange(clamp(Number(typed)));Typed(null)}} onKeyDown={e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();adjust(e.key==="ArrowUp"?1:-1)}else if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur()}}} style={{width:compact?37:52,minWidth:0,padding:"5px 2px",textAlign:"center",fontWeight:700,fontSize:16,boxSizing:"border-box"}}/>
 <button type="button" aria-label={"Aumenta "+label} title={"Aumenta "+label} disabled={n>=max} onClick={()=>adjust(1)} style={buttonStyle}>▲</button>
 </span>
}

// Segni funzionali per schema unifilare. Morsetti comuni a ±25:
// nessun collegamento ausiliario, di terra o multipolare viene dedotto dal solo tipo.
function SchemaSymbol({type,x,y,upright=false}){
 const mt=type==="Magnetotermico"||type==="Magnetotermico differenziale"||type===COMPOSITE
 const rcd=type==="Differenziale"||type==="Magnetotermico differenziale"||type===COMPOSITE
 const label=(value,cx=0,cy=0,size=8)=><text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontFamily="Arial,sans-serif" fontSize={size} fontWeight="600" fill="#17202a" stroke="none" transform={upright?"rotate(90 "+cx+" "+cy+")":undefined}>{value}</text>
 const block=value=><><path d="M0 -25 V-12 M0 12 V25"/><rect x="-12" y="-12" width="24" height="24" fill="white"/>{label(value)}</>
 // Il contatto fisso ha il segno distintivo; la lama aperta è separata dai dispositivi di sgancio.
 const fixedCross=<path d="M-3.5 -20.5 L3.5 -13.5 M-3.5 -13.5 L3.5 -20.5"/>
 const breaker=<><path d="M0 -25 V-17 M0 -3 L-10 -18 M0 -3 V0"/>{fixedCross}</>
 return <g transform={"translate("+x+","+y+")"} stroke="#17202a" strokeWidth="1.45" fill="none" strokeLinecap="round" strokeLinejoin="round">
 {mt||rcd?<>{breaker}
  {mt&&<><rect x="-9" y="0" width="18" height={rcd?12:20} fill="white"/><path d={rcd?"M-9 6 H9 M0 0 V1 H4 V4.5 H0 V6 M0 6 V7 C5 7 5 10 0 10 V12":"M-9 10 H9 M0 0 V2 H4 V7 H0 V10 M0 10 V12 C6 12 6 18 0 18 V20"}/></>}
  {rcd&&<><rect x="-9" y={mt?12:0} width="18" height={mt?10:21} fill="white" strokeDasharray={type===COMPOSITE?"2 1":undefined}/>{label("ΔI",0,mt?17:10.5,mt?7.5:9)}</>}
  <path d={"M0 "+(rcd?(mt?22:21):20)+" V25"}/>
 </>:type==="Sezionatore"?<><path d="M0 -25 V-14 M-4 -14 H4 M0 14 L-11 -13 M0 14 V25"/><circle cx="0" cy="14" r="1.5" fill="white"/></>
 :type==="Contattore"?<><path d="M0 -25 V-14 M0 14 L-11 -13 M0 14 V25 M0 -17 Q-7 -14 0 -11 Z" /><circle cx="0" cy="14" r="1.5" fill="white"/></>
 :type==="Blocco Vigi"?block("ΔI")
 :type==="Portafusibile"?<><path d="M0 -25 V25"/><rect x="-5.5" y="-14" width="11" height="28" fill="white"/><path d="M0 -14 V14"/></>
 :type==="Spia luminosa"?<><path d="M0 -25 V-12 M0 12 V25"/><circle r="12"/><path d="M-8.5 -8.5 L8.5 8.5 M8.5 -8.5 L-8.5 8.5"/></>
 :String(type).startsWith("Orologio")?<><path d="M0 -25 V-13 M0 13 V25"/><rect x="-12" y="-13" width="24" height="26" fill="white"/><circle r="8"/><path d="M0 -6 V0 H5"/></>
 :type==="Trasformatore"?<><path d="M0 -25 V-17 M0 17 V25"/><circle cy="-7" r="10"/><circle cy="7" r="10"/></>
 :type==="Morsettiera"?<><path d="M0 -25 V-5 M0 5 V25"/><circle r="5" fill="white"/><path d="M-3 3 L3 -3"/></>
 :type==="Strumento di misura"?<><path d="M0 -25 V-12 M0 12 V25"/><circle r="12"/>{label("MIS")}</>
 :block(type==="Scaricatore"?"SPD":type==="Relè"?"K":type==="Temporizzatore"?"T":type==="Relè luce scale"?"LS":type==="Alimentatore"?"ALIM":"D")}
 </g>
}
function SchemaLegend(){
 const entries=["Sezionatore","Magnetotermico","Differenziale","Magnetotermico differenziale",COMPOSITE,"Portafusibile","Contattore","Blocco Vigi","Orologio digitale","Spia luminosa","Trasformatore","Scaricatore","Morsettiera","Relè","Temporizzatore","Relè luce scale"]
 return <details style={{marginTop:8,background:"white",border:"1px solid #c1d1e0",borderRadius:5,padding:7}}>
  <summary style={{fontWeight:650,cursor:"pointer"}}>LEGENDA SIMBOLI ELETTRICI</summary>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:5,marginTop:8}}>{entries.map(type=><div key={type} style={{display:"flex",alignItems:"center",gap:6,borderBottom:"1px solid #e3e8ec",minWidth:0}}><svg viewBox="0 0 65 34" width="65" height="34" aria-hidden="true" style={{flexShrink:0}}><g transform="translate(32.5 17) rotate(-90)"><SchemaSymbol type={type} x={0} y={0} upright/></g></svg><span style={{fontSize:12,fontWeight:600}}>{type}</span></div>)}</div>
  <small style={{display:"block",margin:"8px 0 2px",color:"#526477"}}>Segni grafici indicativi basati sulle convenzioni per schemi unifilari. Ausiliari e SPD sono indicati come blocchi funzionali; verificare i collegamenti reali e i simboli prima dell'uso esecutivo.</small>
 </details>
}
const schemaLines=(value,max=25)=>{const words=upper(value).split(/\s+/).filter(Boolean),out=[];let line="";for(const word of words){if(line&&(line+" "+word).length>max){out.push(line);line=""}while(word.length>max&&!line){out.push(word.slice(0,max));line=word.slice(max);break}if(word.length<=max)line=line?line+" "+word:word}if(line)out.push(line);return out.length?out:[""]}
function UnifilarDrawing({board,boards,onEdit}){
 const [format,Format]=useState("A3"),[detail,Detail]=useState(true),[zoom,Zoom]=useState(1),svgRef=useRef(null)
 const devices=ordered(board.devices||[]),byId=new Map(devices.map(d=>[d.id,d])),groups=new Map(),placed=new Set()
 const external=f=>String(f||"").startsWith("board:")
 function groupName(f){return f==="rete"?"ALIMENTAZIONE ENEL":external(f)?upper(boards.find(b=>"board:"+b.id===f)?.name||"QUADRO A MONTE NON TROVATO"):"ALIMENTAZIONE DA DEFINIRE"}
 function root(d){const seen=new Set([d.id]);let f=d.feed;while(byId.has(f)){if(seen.has(f))return "invalid";seen.add(f);f=byId.get(f).feed}return f==="rete"||external(f)?f:"invalid"}
 for(const d of devices){const f=root(d);if(!groups.has(f))groups.set(f,[]);groups.get(f).push(d)}
 const col=232,level=detail?218:178,margin=40, nodes=[],sources=[],links=[]
 let cursor=0,maxDepth=0
 function layout(d,depth,anc=[]){
  if(placed.has(d.id)||anc.includes(d.id))return null
  placed.add(d.id);const children=devices.filter(a=>a.feed===d.id&&!placed.has(a.id)),parts=children.map(c=>layout(c,depth+1,[...anc,d.id])).filter(Boolean)
  const x=parts.length?(parts[0].x+parts.at(-1).x)/2:margin+col/2+cursor++*col
  const y=122+depth*level;maxDepth=Math.max(maxDepth,depth);const node={d,x,y};nodes.push(node);if(parts.length)links.push({x,y:y+level-52,children:parts.map(p=>({x:p.x,y:p.y-25}))});return node
 }
 for(const [feed,items] of groups){const start=cursor,roots=items.filter(d=>!byId.has(d.feed));let top=roots.map(d=>layout(d,0)).filter(Boolean);for(const d of items)if(!placed.has(d.id)){const n=layout(d,0);if(n)top.push(n)}if(!top.length)continue;const x=(top[0].x+top.at(-1).x)/2;sources.push({x,feed,label:groupName(feed)});links.push({x,y:64,children:top.map(p=>({x:p.x,y:p.y-25})),invalid:feed==="invalid"});if(cursor===start)cursor++}
 const width=Math.max(960,margin*2+Math.max(cursor,1)*col),height=Math.max(570,122+(maxDepth+1)*level+168),footer=height-80
 const unresolved=devices.filter(d=>root(d)==="invalid").length
 function printDrawing(){const svg=svgRef.current;if(!svg)return;const frame=document.createElement("iframe");frame.style.cssText="position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0";document.body.appendChild(frame);const doc=frame.contentDocument;if(!doc){frame.remove();return}const style=doc.createElement("style");style.textContent="@page{size:"+format+" landscape;margin:8mm}html,body{margin:0;background:white}svg{width:100%;height:auto;max-height:"+(format==="A3"?"275":"188")+"mm;display:block}";doc.head.appendChild(style);doc.title=board.name+" - Schema unifilare";const copy=doc.importNode(svg,true);copy.removeAttribute("style");doc.body.appendChild(copy);const win=frame.contentWindow;win.focus();win.addEventListener("afterprint",()=>frame.remove(),{once:true});win.print()}
 const name=(d)=>upper(d.name|| (d.id===board.mainId?"GENERALE QUADRO":d.type+" — DA NOMINARE"))
 return <section style={{background:"#eef2f6",border:"1px solid #d5dfe8",borderRadius:12,padding:12,margin:"10px 0"}}>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",padding:"4px 0 10px"}}><div><h2 style={{margin:0,color:"#172f49",fontSize:21}}>SCHEMA UNIFILARE</h2><small>{upper(board.name)} · {devices.length} DISPOSITIVI</small></div><div style={{display:"flex",gap:6,flexWrap:"wrap"}}><select aria-label="Formato stampa" value={format} onChange={e=>Format(e.target.value)}><option>A3</option><option>A4</option></select><button onClick={()=>Detail(!detail)}>{detail?"DATI ON":"DATI OFF"}</button><button onClick={()=>Zoom(z=>Math.max(.5,z-.15))}>−</button><button onClick={()=>Zoom(z=>Math.min(2,z+.15))}>＋</button><button className="qprimary" onClick={printDrawing}>STAMPA / PDF</button></div></div>
 {unresolved>0&&<p role="alert" style={{background:"#fff2d6",padding:9,borderRadius:6,color:"#744b00"}}>{unresolved} DISPOSITIVI CON ALIMENTAZIONE NON DEFINITA O NON VALIDA. COMPLETARE I DATI PRIMA DELLA STAMPA.</p>}
 <div style={{overflow:"auto",background:"#fff",border:"1px solid #c7d2de",borderRadius:6}}>
 <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 "+width+" "+height} role="img" aria-label="Schema unifilare del quadro" style={{display:"block",width:devices.length?Math.max(740,width*zoom)+"px":"100%",maxWidth:"none",height:"auto",background:"white"}} fontFamily="Arial, Helvetica, sans-serif">
 <rect width={width} height={height} fill="white"/><rect x="14" y="14" width={width-28} height={height-28} stroke="#15283a" strokeWidth="1" fill="none"/>
 <text x="28" y="34" fontSize="11" fill="#64748b">220V / DOCUMENTAZIONE TECNICA</text>
 {!devices.length&&<g textAnchor="middle" fill="#526477"><text x={width/2} y="100" fontSize="18" fontWeight="bold">SCHEMA DA COMPILARE</text><text x={width/2} y="135" fontSize="14">Aggiungi il generale o il primo dispositivo qui sotto.</text><path d={"M"+width/2+" 160 V215"} stroke="#94a3b8" strokeDasharray="5 5"/><rect x={width/2-80} y="215" width="160" height="65" rx="8" fill="#edf4fb" stroke="#94a3b8" strokeDasharray="5 5"/><text x={width/2} y="251" fontSize="14">GENERALE DA DEFINIRE</text></g>}{sources.map(g=><g key={g.feed}><text x={g.x} y="51" fontSize="12" fontWeight="bold" textAnchor="middle" fill={g.feed==="invalid"?"#9b5b00":"#17202a"}>{g.label}</text><circle cx={g.x} cy="64" r="3" fill="#fff" stroke="#17202a"/></g>)}
 {links.map((l,i)=>{const y=l.children[0].y-17,x1=Math.min(l.x,...l.children.map(c=>c.x)),x2=Math.max(l.x,...l.children.map(c=>c.x));return <g key={i} stroke={l.invalid?"#9b5b00":"#17202a"} strokeWidth="1.6" fill="none" strokeDasharray={l.invalid?"5 4":undefined}><path d={"M"+l.x+" "+l.y+" V"+y+" M"+x1+" "+y+" H"+x2}/>{l.children.map((c,j)=><g key={j}><path d={"M"+c.x+" "+y+" V"+c.y}/>{l.children.length>1&&<circle cx={c.x} cy={y} r="2.7" fill="#17202a"/>}</g>)}</g>})}
 {nodes.map(({d,x,y})=>{const children=devices.some(c=>c.feed===d.id&&root(c)!=="invalid"),lines=schemaLines(name(d),26).slice(0,3),typeLine=[ABBR[d.type]||upper(d.type),poleLabel(d.poles),d.amp?(d.curve||"")+d.amp+" A":""].filter(Boolean).join(" · "),spec=[d.breaking?d.breaking+" kA":"",d.ma?d.ma+" mA":"",d.rcd?"TIPO "+d.rcd:""].filter(Boolean).join(" · ");return <g key={d.id} fill="#17202a" textAnchor="middle" style={{cursor:onEdit?"pointer":undefined}} role={onEdit?"button":undefined} tabIndex={onEdit?0:undefined} aria-label={onEdit?"Modifica "+name(d):undefined} onClick={onEdit?()=>onEdit(d.id):undefined} onKeyDown={onEdit?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onEdit(d.id)}}:undefined}>
 <SchemaSymbol type={d.type} x={x} y={y}/>
 <path d={"M"+x+" "+(y+25)+" V"+(y+37)} stroke="#17202a" strokeWidth="1.5" fill="none"/>
 <rect x={x-104} y={y+37} width="208" height={level-89} rx="3" fill="#fff" stroke="#b7c3d0" strokeWidth="0.8"/>
 {lines.map((l,i)=><text key={i} x={x} y={y+54+i*13} fontSize="11.5" fontWeight="bold">{l}</text>)}
 <text x={x} y={y+94} fontSize="11">{typeLine}</text>
 {detail&&<><text x={x} y={y+108} fontSize="10">{spec}</text><text x={x} y={y+121} fontSize="9.5">{[d.producer,d.series].filter(Boolean).join(" · ").slice(0,32)}</text><text x={x} y={y+134} fontSize="10">{d.model?upper(d.model):"ARTICOLO NON ASSEGNATO"}</text><text x={x} y={y+147} fontSize="10">{d.vigiModel?"VIGI: "+upper(d.vigiModel):""}</text><text x={x} y={y+160} fontSize="10">{d.cable?"LINEA: "+upper(d.cable)+( /MM|MM²/i.test(d.cable)?"":" mm²"):"SEZIONE DA DEFINIRE"}</text></>}
 {children?<path d={"M"+x+" "+(y+level-52)+" V"+(y+level-52)} stroke="#17202a"/>:<path d={"M"+(x-4)+" "+(y+32)+" L"+x+" "+(y+37)+" L"+(x+4)+" "+(y+32)} stroke="#17202a" fill="none"/>}
 </g>})}
 <g fontSize="10" fill="#17202a"><rect x="25" y={footer-54} width={width-50} height="48" rx="3" fill="#fff6d8" stroke="#c9b36b"/><text x="35" y={footer-38} fontWeight="bold">DATI QUADRO · {upper(board.enclosure?.make||"")} {upper(board.enclosure?.code||"")}</text><text x="35" y={footer-23}>{[board.enclosure?.ip,board.enclosure?.install,board.enclosure?.dims,board.enclosure?.cls].filter(Boolean).join(" · ")||"CARATTERISTICHE DA DEFINIRE"}</text><text x={width-35} y={footer-23} textAnchor="end">{board.devices.reduce((n,d)=>n+Number(d.w||0),0)} / {board.rows*board.cols} MODULI OCCUPATI</text></g>
 <g fill="#17202a" stroke="#17202a" strokeWidth="0.8"><rect x="25" y={footer} width={width-50} height="48" fill="none"/><path d={"M25 "+(footer+24)+" H"+(width-25)+" M"+(width-270)+" "+footer+" V"+(footer+48)+" M"+(width-95)+" "+footer+" V"+(footer+48)}/></g>
 <g fill="#17202a" fontSize="11"><text x="35" y={footer+16} fontWeight="bold">{upper(board.name)}</text><text x="35" y={footer+40}>{upper(board.cliente||"CLIENTE DA DEFINIRE")} · {upper(board.cantiere||"CANTIERE DA DEFINIRE")}</text><text x={width-260} y={footer+16} fontWeight="bold">SCHEMA UNIFILARE</text><text x={width-260} y={footer+40}>BOZZA DA VERIFICARE</text><text x={width-85} y={footer+16}>REV. 00</text><text x={width-85} y={footer+40}>TAV. 01</text></g>
 <text x="26" y={height-18} fontSize="9" fill="#64748b">SCHEMA DI CONNESSIONE INDICATIVO · SIMBOLI E CARATTERISTICHE DA VALIDARE PRIMA DELL'USO ESECUTIVO</text>
 </svg></div><small style={{display:"block",marginTop:8,color:"#526477"}}>Scorri o usa lo zoom. Stampa in PDF dal dialogo del browser. Per quadri grandi scegliere A3. I dispositivi ausiliari richiedono verifica del collegamento reale.</small>
 </section>
}


function InlineAdd({board,onAdd}){
 const [type,Type]=useState("Magnetotermico"),[poles,Poles]=useState(""),[name,Name]=useState(""),[modules,Modules]=useState(""),[vigiModules,VigiModules]=useState(""),[row,Row]=useState("auto"),[feed,Feed]=useState("")
 return <details open={!board.devices.length} style={{border:"1px solid #b5c5d3",background:"white",borderRadius:8,padding:10,margin:"10px 0"}}><summary style={{fontWeight:700}}>＋ AGGIUNGI DISPOSITIVO ALLO SCHEMA</summary><div className="qfields"><label>Descrizione<input value={name} onChange={e=>Name(upper(e.target.value))} placeholder="ES. GENERALE, LUCI, PRESE"/></label><label>Tipologia<select value={type} onChange={e=>{Type(e.target.value);Modules("")}}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label><label>Poli<select value={poles} onChange={e=>{Poles(e.target.value);Modules("")}}><option value="">DA DEFINIRE</option>{["1","1P+N","2","3","3P+N","4"].map(p=><option key={p} value={p}>{poleLabel(p)}</option>)}</select></label><label>{type===COMPOSITE?"Moduli magnetotermico":"Moduli totali"}<input inputMode="numeric" type="number" min={1} max={board.cols} value={modules} onChange={e=>Modules(e.target.value)} placeholder="DA DEFINIRE"/></label>{type===COMPOSITE&&<label>Moduli blocco Vigi<input inputMode="numeric" type="number" min={1} max={board.cols} value={vigiModules} onChange={e=>VigiModules(e.target.value)} placeholder="DA DEFINIRE"/></label>}<label>Fila<select value={row} onChange={e=>Row(e.target.value)}><option value="auto">PRIMO SPAZIO LIBERO</option>{Array.from({length:board.rows},(_,i)=><option key={i} value={i}>Fila {i+1}</option>)}</select></label><label>Alimentazione<select value={feed} onChange={e=>Feed(e.target.value)}><option value="">DA DEFINIRE</option><option value="rete">ENEL</option>{board.devices.map(d=><option key={d.id} value={d.id}>{d.name||d.type}</option>)}</select></label></div><button className="qprimary" style={{width:"100%"}} onClick={()=>{if(onAdd({type,poles,name,modules,vigiModules,row,feed})){Name("");Modules("");VigiModules("");Feed("")}}}>INSERISCI NELLO SCHEMA</button></details>
}
function InlineCircuit({d,board,boards,catalog,imported,brands,onPatch}){
 const [draft,Draft]=useState(d),[search,Search]=useState(false),[term,Term]=useState("")
 useEffect(()=>Draft(d),[d])
 const set=(k,v)=>Draft(x=>({...x,[k]:v}))
 const save=(k,v)=>{set(k,v);onPatch(d.id,{[k]:v,...(k==="name"?{unnamed:!String(v).trim()}:{}),...(k==="model"?{articleDescription:""}:{})})}
 const input=(key,label,placeholder="DA DEFINIRE")=><label>{label}<input value={draft[key]||""} placeholder={placeholder} onChange={e=>set(key,upper(e.target.value))} onBlur={e=>{const v=upper(e.target.value).trim();if(v!==String(d[key]||""))save(key,v)}}/></label>
 const select=(key,label,values,format=v=>v)=><label>{label}<select value={draft[key]||""} onChange={e=>save(key,e.target.value)}><option value="">DA DEFINIRE</option>{[...new Set([...values,draft[key]].filter(Boolean).map(String))].map(v=><option key={v} value={v}>{format(v)}</option>)}</select></label>
 const base=catalog.filter(a=>a.type===(d.type===COMPOSITE?"Magnetotermico":d.type))
 const filters=[["brand","producer"],["poles","poles"],["amp","amp"],["curve","curve"],["ka","breaking"],["ma","ma"],["diff","rcd"],["series","series"]]
 const match=(a,skip)=>filters.every(([k,f])=>k===skip||(d.type===COMPOSITE&&["ma","diff"].includes(k))||!draft[f]||draft[f]==="MISTO"||String(a[k]||"")===String(draft[f])) 
 const opts=(k)=>[...new Set(base.filter(a=>match(a,k)).map(a=>a[k]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}))
 const found=search?base.filter(a=>match(a)&&wordsMatch(a,term)).slice(0,30):[]
 const choose=a=>{const patch={model:upper(a.codice),articleDescription:a.descrizione||"",producer:a.brand||draft.producer,poles:a.poles||draft.poles,amp:a.amp||draft.amp,curve:a.curve||draft.curve,breaking:a.ka||draft.breaking,series:a.series||draft.series,...(d.type===COMPOSITE?{}:{ma:a.ma||draft.ma,rcd:a.diff||draft.rcd})};onPatch(d.id,patch);Search(false)}
 const photo=imported.find(a=>codeKey(a.codice)===codeKey(d.model||""))
 return <section id={"circuit-"+d.id} style={{background:"white",border:"1px solid #b5c5d3",borderRadius:8,padding:10,margin:"8px 0",scrollMarginTop:15}}><div className="qbar"><b>{d.id===board.mainId?"GENERALE · ":""}{d.name||upper(d.type)}</b><small>FILA {d.r+1} · M{d.c+1} · {d.w} MODULI</small></div><div className="qfields">{input("name","Descrizione")}{select("producer","Marca",brands)}{select("poles","Poli",["1","1P+N","2","3","3P+N","4"],poleLabel)}{select("amp","Ampere",[...opts("amp"),"6","10","13","16","20","25","32","40","50","63","80","100","125"])}{["Magnetotermico","Magnetotermico differenziale",COMPOSITE].includes(d.type)&&<>{select("curve","Curva",["B","C","D",...opts("curve")])}{select("breaking","Potere interruzione (kA)",["4,5","6","10","15",...opts("ka")])}</>}{["Differenziale","Magnetotermico differenziale",COMPOSITE,"Blocco Vigi"].includes(d.type)&&<>{select("ma","Sensibilità (mA)",["10","30","100","300",...opts("ma")])}{select("rcd","Tipo differenziale",["AC","A","F","B",...opts("diff")])}</>}{select("series","Serie",opts("series"))}{input("model","Codice articolo","CERCA O INSERISCI CODICE")}{d.type===COMPOSITE&&<label>Codice blocco Vigi<input list={"inline-vigi-"+d.id} value={draft.vigiModel||""} onChange={e=>set("vigiModel",upper(e.target.value))} onBlur={e=>{const v=upper(e.target.value);if(v!==d.vigiModel){const a=catalog.find(x=>x.type==="Blocco Vigi"&&codeKey(x.codice)===codeKey(v));onPatch(d.id,{vigiModel:v,vigiDescription:a?.descrizione||"",vigiAmp:a?.amp||""})}}}/><datalist id={"inline-vigi-"+d.id}>{catalog.filter(a=>a.type==="Blocco Vigi"&&wordsMatch(a,draft.vigiModel||"")).slice(0,30).map(a=><option key={a.codice} value={a.codice}>{a.descrizione}</option>)}</datalist></label>}<label>Alimentato da<select value={draft.feed||""} onChange={e=>save("feed",e.target.value)}><option value="">DA ASSEGNARE</option>{MAIN_TYPES.includes(d.type)&&<><option value="rete">ENEL</option>{boards.map(b=><option key={b.id} value={"board:"+b.id}>{upper(b.name)}</option>)}</>}{board.devices.filter(a=>a.id!==d.id&&(a.type!=="Scaricatore"||a.id===d.feed)&&validFeed(board.devices,d.id,a.id)).map(a=><option key={a.id} value={a.id}>{a.name||a.type}</option>)}</select></label>{input("cable","Linea / sezione (mm²)")}</div><button className="qprimary" style={{width:"100%",marginTop:8}} onClick={()=>Search(!search)}>{search?"CHIUDI RICERCA":"CERCA ARTICOLO CON QUESTE CARATTERISTICHE"}</button>{search&&<div><input value={term} onChange={e=>Term(e.target.value)} placeholder="Filtra codice o descrizione" style={{width:"100%",marginTop:6}}/><small>{base.length} articoli della tipologia nel catalogo</small>{found.map(a=><button key={a.codice} style={{display:"block",width:"100%",textAlign:"left",whiteSpace:"normal",margin:"5px 0"}} onClick={()=>choose(a)}><b>{a.codice}</b><br/>{a.descrizione}<br/><small>{a.modules?a.modules+" moduli · ":"Ingombro da verificare · "}{a.amp?a.amp+" A":""}</small></button>)}{!found.length&&<p>Nessuna corrispondenza certa: modifica i campi o inserisci il codice manualmente.</p>}</div>}{d.articleDescription&&<small>{d.articleDescription}</small>}{d.model&&photo&&<ProductPhoto key={d.model} item={photo}/>}<p className="qhint">Dati salvati alla scelta o all’uscita dal campo. Verificare scheda tecnica, ingombro e protezioni.</p></section>
}



function CellInput({value,onCommit,...props}){
 const [v,V]=useState(String(value??""));useEffect(()=>V(String(value??"")),[value])
 return <input {...props} value={v} onChange={e=>V(e.target.value)} onBlur={()=>{if(v!==String(value??""))onCommit(v)}} style={{width:"100%",minWidth:0,padding:"5px 3px",fontSize:12}}/>
}
function SheetBoard({board,clients,sites,imported,memory,onPatch}){
 const [query,Query]=useState(""),[search,Search]=useState(false),[make,Make]=useState(""),[ip,IP]=useState("")
 const b=board.enclosure||{}, used=board.devices.reduce((n,d)=>n+Number(d.w||0),0), label={fontSize:10,fontWeight:700,color:"#254c3c",display:"block",margin:"5px 0 2px"}
 const enclosure=(k,v)=>onPatch({enclosure:{...b,[k]:v}})
 const candidates=React.useMemo(()=>imported.filter(a=>/Centralini|Armadi e quadri/i.test(a.tipo||"")&&!/MENSOLA|BINARIO|PIASTRA|ADATTATORE|FLANGIA|PLACCA|ZOCCOLO|MOSTRINA|CENTRALINA/i.test(a.descrizione||"")),[imported])
 const results=React.useMemo(()=>candidates.filter(a=>(!make||a.produttore===make)&&(!ip||upper(enclosureFrom(a).ip).replace(/\s/g,"")===ip)&&upper(query).trim().split(/\s+/).every(t=>upper([a.codice,a.descrizione,a.produttore].join(" ")).includes(t))).slice(0,40),[candidates,make,ip,query])
 const input=(k,name,place="")=><label key={k} style={label}>{name}<CellInput value={b[k]} onCommit={v=>enclosure(k,v)} placeholder={place}/></label>
 return <div style={{background:"#eef8f1",border:"1px solid #8bb49c",borderRadius:5,padding:5,width:"100%",boxSizing:"border-box",height:405,overflowY:"auto",overflowX:"hidden"}}>
 <b style={{fontSize:12,color:"#254c3c"}}>DATI QUADRO</b>
 <label style={label}>NOME QUADRO<CellInput value={board.name} onCommit={v=>onPatch({name:upper(v).trim()})} placeholder="Nome"/></label>
 <label style={label}>CLIENTE<CellInput list="sheet-clients" value={board.cliente} onCommit={v=>{const n=upper(v).trim(),matches=clients.filter(c=>upper(c.nome)===n);onPatch({cliente:n,clienteId:matches.length===1?matches[0].id:"",...(n!==board.cliente?{cantiere:""}:{})})}} placeholder="Cerca cliente"/></label>
 <datalist id="sheet-clients">{clients.map(c=><option key={c.id} value={upper(c.nome)}/>)}</datalist>
 <label style={label}>CANTIERE<CellInput list="sheet-sites" value={board.cantiere} onCommit={v=>onPatch({cantiere:upper(v).trim()})}/></label><datalist id="sheet-sites">{sites.map(c=><option key={c.id} value={upper(c.nome)}/>)}</datalist>
 <label style={label}>MARCA INTERRUTTORI<select value={board.brand||""} onChange={e=>onPatch({brand:e.target.value})} style={{width:"100%",fontSize:12,padding:4}}><option value="">Scegli</option>{[...new Set([...BRANDS,board.brand].filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select></label>
 <button type="button" style={{width:"100%",fontSize:11,padding:"7px 3px",margin:"6px 0",whiteSpace:"normal"}} onClick={()=>Search(v=>!v)}>{search?"CHIUDI RICERCA":"CERCA CONTENITORE"}</button>
 {search&&<div><label style={label}>MARCA<select style={{width:"100%",fontSize:11,padding:3}} value={make} onChange={e=>Make(e.target.value)}><option value="">TUTTE</option>{[...new Set(candidates.map(a=>a.produttore).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label><label style={label}>IP<select style={{width:"100%",fontSize:11,padding:3}} value={ip} onChange={e=>IP(e.target.value)}><option value="">TUTTI</option>{[...new Set(candidates.map(a=>upper(enclosureFrom(a).ip).replace(/\s/g,"")).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label><input value={query} onChange={e=>Query(e.target.value)} placeholder="Codice o descr." style={{width:"100%",fontSize:12,padding:3}}/><small>{results.length} risultati mostrati</small><div style={{maxHeight:165,overflowY:"auto"}}>{results.map(a=><button type="button" key={a.codice} style={{display:"block",width:"100%",fontSize:11,whiteSpace:"normal",textAlign:"left",padding:4,margin:"3px 0"}} onClick={()=>{const data={...enclosureFrom(a),...(memory[codeKey(a.codice)]||{}),voltage:b.voltage,current:b.current,notes:b.notes};onPatch({enclosure:data,...(Number(data.rows)>0&&Number(data.perRow)>0?{rows:Number(data.rows),cols:Number(data.perRow)}:{})});Search(false)}}><b>{a.codice}</b><br/>{a.descrizione}</button>)}</div></div>}
 {input("make","MARCA CONTENITORE")}{input("code","CODICE CONTENITORE")}{input("desc","DESCRIZIONE")}{input("ip","GRADO IP","IP...")}{input("install","INSTALLAZIONE")}
 <label style={label}>FILE<CellInput type="number" min="1" max="12" value={board.rows} onCommit={v=>onPatch({rows:Number(v)})}/></label>
 <label style={label}>MODULI PER FILA<CellInput type="number" min="1" max="48" value={board.cols} onCommit={v=>onPatch({cols:Number(v)})}/></label>
 <small>{used}/{board.rows*board.cols} moduli occupati</small>
 {input("dims","DIMENSIONI (mm)")}{input("cls","CLASSE ISOLAMENTO")}{input("voltage","TENSIONE")}{input("current","CORRENTE NOMINALE")}{input("notes","NOTE")}
 {b.code&&<ProductPhoto key={b.code} item={b} onPhoto={v=>enclosure("photo",v)}/>}
 {b.modules&&Number(b.modules)!==board.rows*board.cols&&<small style={{color:"#a12c2c"}}>Capacità contenitore da verificare.</small>}
 <small>Scorri il riquadro per tutti i dati. Salvataggio all'uscita dal campo.</small></div>
}

// La vista compatta usa una riga per dispositivo, non una colonna per dispositivo.
// I rami partono sempre dal morsetto di uscita del genitore reale.
function compactSchemaLayout(board,boards){
 const devices=ordered(board.devices||[]),by=new Map(devices.map(d=>[d.id,d])),children=new Map(),groups=new Map(),seen=new Set(),rows=[],sources=[],nodes=[]
 for(const d of devices){if(by.has(d.feed)){if(!children.has(d.feed))children.set(d.feed,[]);children.get(d.feed).push(d)}else{const f=d.feed||"";if(!groups.has(f))groups.set(f,[]);groups.get(f).push(d)}}
 const rowH=54
 let maxDepth=0,invalid=0
 function sourceInfo(f){
  if(f==="rete")return {label:"DA ENEL",valid:true}
  if(String(f).startsWith("board:")){const b=(boards||[]).find(a=>"board:"+a.id===f);return b&&b.id!==board.id?{label:"DA: "+upper(b.name||"QUADRO A MONTE"),valid:sameCustomer(b,board,boards)}:{label:"QUADRO A MONTE NON DISPONIBILE",valid:false}}
  return {label:"ARRIVO DA DEFINIRE",valid:false}
 }
 function visit(d,depth,valid){
  if(seen.has(d.id))return null
  seen.add(d.id);maxDepth=Math.max(maxDepth,depth);if(!valid)invalid++
  const n={d,depth,valid,row:rows.length,children:[]};rows.push(n);nodes.push(n)
  for(const c of children.get(d.id)||[]){const child=visit(c,depth+1,valid);if(child)n.children.push(child)}
  return n
 }
 function addGroup(info,roots){
  const g={...info,row:rows.length,children:[]};rows.push(g);sources.push(g)
  for(const d of roots){const n=visit(d,0,info.valid);if(n)g.children.push(n)}
 }
 for(const [f,roots] of groups)addGroup(sourceInfo(f),roots)
 for(const d of devices)if(!seen.has(d.id))addGroup({label:"COLLEGAMENTO CIRCOLARE DA VERIFICARE",valid:false},[d])
 // Lasciamo un corridoio fisso tra il filo e le descrizioni, anche nei quadri a più livelli.
 const labelX=116+maxDepth*66,width=labelX+348,height=Math.max(108,rows.length*rowH),x=n=>68+n.depth*66,y=n=>n.row*rowH+rowH/2
 return {devices,nodes,sources,rows,rowH,labelX,width,height,x,y,invalid}
}
const compactLines=(value,max=40,limit=2)=>{
 const chars=String(value??"").trim().replace(/\s+/g," "),lines=[];let rest=chars
 while(rest&&lines.length<limit){if(rest.length<=max){lines.push(rest);rest="";break}let cut=rest.lastIndexOf(" ",max);if(cut<Math.floor(max*.55))cut=max;lines.push(rest.slice(0,cut));rest=rest.slice(cut).trim()}
 if(rest&&lines.length)lines[lines.length-1]=lines.at(-1).slice(0,max-1)+"…"
 return lines
}

// Tavole tecniche indipendenti dalla vista a schermo. Ogni dispositivo è disegnato
// una sola volta: le distribuzioni successive riportano riferimenti alla tavola a monte.
function technicalPrintPlan(board,boards,format,deviceOrder){
 const {devices,sources,invalid}=compactSchemaLayout(board,boards),slots=format==="A3"?10:7
 const ref=new Map((deviceOrder||devices).map((d,i)=>[d.id,"Q"+(i+1)])),groups=[]
 const designation=id=>ref.get(id)||"Q?"
 function downstream(n){
  if(!n.children.length)return
  groups.push({source:{label:"DA "+designation(n.d.id)+" · "+upper(n.d.name||n.d.type),valid:n.valid,parentId:n.d.id},incoming:null,branches:n.children,parentId:n.d.id})
  n.children.forEach(downstream)
 }
 for(const source of sources){
  const first=source.children[0]
  if(source.children.length===1&&first.children.length){
   groups.push({source,incoming:first,branches:first.children,parentId:first.d.id})
   first.children.forEach(downstream)
  }else{
   groups.push({source,incoming:null,branches:source.children,parentId:null})
   source.children.forEach(downstream)
  }
 }
 if(!groups.length)groups.push({source:{label:"ARRIVO DA DEFINIRE",valid:false},incoming:null,branches:[],parentId:null})
 const pages=[],devicePage=new Map(),outputPage=new Map()
 for(const [gi,g] of groups.entries()){
  const firstPage=pages.length+1,groupPages=[]
  if(g.parentId)outputPage.set(g.parentId,firstPage)
  let offset=0
  do{
   const first=groupPages.length===0,incoming=first?g.incoming:null,capacity=slots-(incoming?1:0),branches=g.branches.slice(offset,offset+capacity),num=pages.length+1
   const page={num,group:gi+1,source:g.source,incoming,branches,parentId:g.parentId,firstPage,previous:first?null:num-1,next:null,valid:g.source.valid}
   if(groupPages.length)groupPages[groupPages.length-1].next=num
   groupPages.push(page);pages.push(page);if(incoming)devicePage.set(incoming.d.id,num);for(const n of branches)devicePage.set(n.d.id,num)
   offset+=branches.length
  }while(offset<g.branches.length)
 }
 return {pages,ref,devicePage,outputPage,invalid,slots,devices}
}
function technicalWrap(value,max){
 const words=String(value??"").trim().replace(/\s+/g," ").split(" ").filter(Boolean),out=[];let line=""
 for(let word of words){
  if(line&&(line+" "+word).length>max){out.push(line);line=""}
  while(word.length>max){out.push(word.slice(0,max));word=word.slice(max)}
  if(word)line=line?line+" "+word:word
 }
 if(line)out.push(line);return out.length?out:["—"]
}
function TechnicalText({value,x,y,w,h,size=2.8,bold=false,align="center",color="#111"}){
 const raw=String(value??"").trim()||"—";let font=size,lines=[],limit=1
 for(;font>=2.15;font-=.15){const max=Math.max(2,Math.floor((w-1.6)/(font*.60)));lines=technicalWrap(raw,max);limit=Math.max(1,Math.floor((h-.7)/(font*1.14)));if(lines.length<=limit)break}
 font=Math.max(2.15,font)
 if(lines.length>limit){lines=lines.slice(0,limit);lines[limit-1]=lines[limit-1].replace(/.$/,"")+"…"}
 const anchor=align==="left"?"start":align==="right"?"end":"middle",tx=align==="left"?x+.8:align==="right"?x+w-.8:x+w/2,ty=y+h/2-(lines.length-1)*font*.57
 return <g fill={color} stroke="none" fontSize={font} fontWeight={bold?700:400} textAnchor={anchor}><title>{raw}</title>{lines.map((l,i)=><text key={i} x={tx} y={ty+i*font*1.14} dominantBaseline="central">{l}</text>)}</g>
}
const printUnit=(v,u)=>v===undefined||v===null||String(v).trim()===""?"":String(v).toLowerCase().endsWith(u.toLowerCase())?String(v):String(v)+" "+u
const sheetNo=n=>String(n).padStart(2,"0")
function TechnicalSheet({board,format,page,plan,date,meta}){
 const big=format==="A3",W=big?404:281,H=big?281:194,startX=4,labelW=35,tableX=startX+labelW
 const all=[...(page.incoming?[page.incoming]:[]),...page.branches],colW=Math.min(56,(W-4-tableX)/Math.max(all.length,1)),endX=tableX+colW*Math.max(all.length,1)
 const cx=i=>tableX+colW*(i+.5),mainY=big?48:32,busY=big?73:49,branchY=big?100:67,scale=big?0.43:0.36,lead=25*scale,tableTop=big?138:94,terminalY=tableTop-9,cartTop=H-29,tableBottom=H-37
 const qn=n=>plan.ref.get(n.d.id)||"Q?",firstIndex=page.incoming?1:0,finishX=page.branches.length?cx(all.length-1):cx(0)
 const sourceFrom=page.previous?("CONTINUA DA TAV. "+sheetNo(page.previous)):page.source.parentId?("DA "+plan.ref.get(page.source.parentId)+" · TAV. "+sheetNo(plan.devicePage.get(page.source.parentId)||1)):page.source.label
 const srcLabel=page.previous&&page.parentId?("CONT. "+plan.ref.get(page.parentId)+" · DA TAV. "+sheetNo(page.previous)):sourceFrom
 const busLabel=page.parentId?"DISTRIBUZIONE "+plan.ref.get(page.parentId):"DISTRIBUZIONE ARRIVO"
 const lineColor="#111",dash=page.valid?undefined:"2 1.4",font=big?3.05:2.7
 const fields=[
  ["RIF.",5,n=>qn(n)],
  ["DESCRIZIONE",12,n=>upper(n.d.name||n.d.type)],
  ["TIPO / POLI",8,n=>[ABBR[n.d.type]||n.d.type,poleLabel(n.d.poles)].filter(Boolean).join(" · ")],
  ["In / CURVA",6,n=>[printUnit(n.d.amp,"A"),n.d.curve?"CURVA "+n.d.curve:""].filter(Boolean).join(" · ")],
  ["POTERE INT.",6,n=>printUnit(n.d.breaking,"kA")],
  ["IΔn / TIPO",7,n=>[printUnit(n.d.ma,"mA"),n.d.rcd?"TIPO "+n.d.rcd:""].filter(Boolean).join(" · ")],
  ["LINEA (mm²)",8,n=>upper(n.d.cable||"")],
  ["MARCA / SERIE",8,n=>[n.d.producer,n.d.series].filter(Boolean).join(" · ")],
  ["ARTICOLO / MT",9,n=>upper(n.d.model||"")],
  ["VIGI / In",8,n=>[n.d.vigiModel,printUnit(n.d.vigiAmp,"A")].filter(Boolean).join(" · ")],
  ...(all.some(n=>auxSummary(n.d))?[["DATI AUSILIARI",12,n=>auxSummary(n.d)]]:[]),
  ["MODULI DIN",5,n=>n.d.w]
 ],weightSum=fields.reduce((n,f)=>n+f[1],0)
 let rowY=tableTop
 const rowData=fields.map(f=>{const h=f[1]*(tableBottom-tableTop)/weightSum,o={f,y:rowY,h};rowY+=h;return o})
 const cartLeft=W*.40,cartMid=W*.76,cartGrid=cartTop+12,boxData=board.enclosure||{}
 const aux=all.some(n=>!["Magnetotermico","Magnetotermico differenziale",COMPOSITE,"Differenziale","Sezionatore","Portafusibile"].includes(n.d.type))
 return <svg data-tavola={page.num} xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 "+W+" "+H} role="img" aria-label={"Tavola "+page.num+" schema elettrico"} fontFamily="Arial, Helvetica, sans-serif" style={{width:"100%",height:"auto",display:"block",background:"white"}}>
  <rect x="0" y="0" width={W} height={H} fill="white"/><rect x="2" y="2" width={W-4} height={H-4} fill="none" stroke="#111" strokeWidth=".42"/>
  <TechnicalText value={"SCHEMA UNIFILARE · "+upper(board.name||"QUADRO")} x={4} y={4} w={W-8} h={8} size={big?4.7:4} bold align="left"/>
  <path d={"M4 13 H"+(W-4)} stroke="#111" strokeWidth=".35"/>
  <TechnicalText value={srcLabel} x={4} y={14} w={W*.58-4} h={8} size={big?3.7:3.1} bold align="left"/>
  {(meta.project||page.next)&&<TechnicalText value={meta.project?"RIF. "+meta.project:"SEGUE TAV. "+sheetNo(page.next)} x={W*.58} y={14} w={W*.42-4} h={8} size={big?3.2:2.8} align="right" bold/>}
  {!all.length?<TechnicalText value="QUADRO DA COMPILARE" x={4} y={35} w={W-8} h={30} size={4} bold/>:<g>
   {page.incoming?<g>
    <path d={"M"+cx(0)+" "+(mainY-lead-7)+" V"+(mainY-lead)} stroke={lineColor} strokeWidth=".38" strokeDasharray={dash} fill="none"/><circle cx={cx(0)} cy={mainY-lead-7} r="1" stroke="#111" strokeWidth=".35" fill="white"/>
    <g transform={"translate("+cx(0)+" "+mainY+") scale("+scale+")"}><SchemaSymbol type={page.incoming.d.type} x={0} y={0}/></g>
    <text x={cx(0)+6.5} y={mainY+1} fontSize={font} fontWeight="bold">{qn(page.incoming)}</text>
    <path d={"M"+cx(0)+" "+(mainY+lead)+" V"+busY+" H"+(page.next?W-10:finishX)} fill="none" stroke={lineColor} strokeWidth=".52" strokeDasharray={dash}/>
   </g>:<g stroke={lineColor} strokeWidth=".46" fill="none" strokeDasharray={dash}>
    <path d={"M12 "+busY+" H"+(page.next?W-10:finishX)}/><path d={"M12 "+(busY-1.4)+" L15 "+busY+" L12 "+(busY+1.4)} strokeDasharray="none"/>
   </g>}
   <text x={page.incoming?cx(0)+3:15} y={busY-3} fontSize={font} fontWeight="bold">{!page.valid?"ARRIVO DA VERIFICARE":busLabel}</text>
   {page.next&&<g><path d={"M"+(W-13)+" "+(busY-1.6)+" L"+(W-10)+" "+busY+" L"+(W-13)+" "+(busY+1.6)} stroke="#111" strokeWidth=".4" fill="none"/><text x={W-7} y={busY-3} textAnchor="end" fontSize={font} fontWeight="bold">→ TAV. {sheetNo(page.next)}</text></g>}
   {page.branches.map((n,j)=>{const xx=cx(j+firstIndex),follow=plan.outputPage.get(n.d.id),isAux=!["Magnetotermico","Magnetotermico differenziale",COMPOSITE,"Differenziale","Sezionatore","Portafusibile"].includes(n.d.type);return <g key={n.d.id}>
    <path d={"M"+xx+" "+busY+" V"+(branchY-lead)} stroke="#111" strokeWidth=".36" strokeDasharray={n.valid?undefined:"2 1.4"} fill="none"/><circle cx={xx} cy={busY} r=".85" fill="#111"/>
    <g transform={"translate("+xx+" "+branchY+") scale("+scale+")"}><SchemaSymbol type={n.d.type} x={0} y={0}/></g>
    <text x={xx+6.5} y={branchY+1} fontSize={font} fontWeight="bold">{qn(n)}</text>
    {n.d.type!=="Scaricatore"&&<path d={"M"+xx+" "+(branchY+lead)+" V"+(terminalY-1)} stroke="#111" strokeWidth=".35" fill="none" strokeDasharray={isAux?"1.2 1":undefined}/>}
    {n.d.type==="Scaricatore"?null:follow?<path d={"M"+(xx-1.5)+" "+(terminalY-3.5)+" L"+xx+" "+(terminalY-.5)+" L"+(xx+1.5)+" "+(terminalY-3.5)} fill="none" stroke="#111" strokeWidth=".4"/>:<rect x={xx-1} y={terminalY-2} width="2" height="2" fill="white" stroke="#111" strokeWidth=".35"/>}
    <TechnicalText value={n.d.type==="Scaricatore"?"DERIVAZIONE SPD":follow?"A TAV. "+sheetNo(follow):isAux?"FUNZIONE":"PARTENZA"} x={xx-colW/2} y={terminalY+1} w={colW} h={7} size={big?2.8:2.5} bold/>
   </g>})}
  </g>}
  <g stroke="#111" strokeWidth=".27" fill="none">
   {rowData.map(({f,y,h},i)=><g key={f[0]}>
    <rect x={startX} y={y} width={endX-startX} height={h} fill={i===0?"#f1f1f1":"white"}/>
    <path d={"M"+tableX+" "+y+" V"+(y+h)}/>
    <TechnicalText value={f[0]} x={startX} y={y} w={labelW} h={h} size={font} bold align="left"/>
    {all.map((n,j)=><g key={n.d.id}><path d={"M"+(tableX+colW*j)+" "+y+" V"+(y+h)}/><TechnicalText value={f[2](n)} x={tableX+colW*j} y={y} w={colW} h={h} size={font} bold={i<2}/></g>)}
   </g>)}
  </g>
  <TechnicalText value={"— DATO NON REGISTRATO · … CONSULTARE LA SCHEDA DISPOSITIVO"+(aux?" · AUSILIARI: COLLEGAMENTI REALI DA VERIFICARE":"")+(page.valid?"":" · ARRIVO NON VALIDATO")} x={4} y={tableBottom+.5} w={W-8} h={6} size={big?2.7:2.3} align="left"/>
  <g stroke="#111" strokeWidth=".35" fill="none"><rect x="4" y={cartTop} width={W-8} height={H-cartTop-4}/><path d={"M"+cartLeft+" "+cartTop+" V"+(H-4)+" M"+cartMid+" "+cartTop+" V"+(H-4)+" M4 "+cartGrid+" H"+(W-4)}/></g>
  <TechnicalText value={"CLIENTE: "+upper(board.cliente||"DA DEFINIRE")} x={5} y={cartTop+.5} w={cartLeft-6} h={6} size={big?3.1:2.7} bold align="left"/>
  <TechnicalText value={"CANTIERE: "+upper(board.cantiere||"DA DEFINIRE")} x={5} y={cartTop+6.5} w={cartLeft-6} h={5} size={big?3:2.6} align="left"/>
  <TechnicalText value={[upper(boxData.make||""),upper(boxData.code||""),upper(boxData.ip||""),boxData.voltage,boxData.current,board.rows+"×"+board.cols+" MODULI"].filter(Boolean).join(" · ")} x={5} y={cartGrid+.5} w={cartLeft-6} h={H-4-cartGrid-1} size={big?3:2.6} align="left"/>
  <TechnicalText value={"QUADRO: "+upper(board.name||"DA DEFINIRE")} x={cartLeft+.6} y={cartTop+.5} w={cartMid-cartLeft-1.2} h={11} size={big?3.5:3} bold align="left"/>
  <TechnicalText value="BOZZA TECNICA · DA VERIFICARE" x={cartLeft+.6} y={cartGrid+.5} w={cartMid-cartLeft-1.2} h={H-4-cartGrid-1} size={big?3.1:2.7} bold align="left"/>
  <TechnicalText value={"TAVOLA "+sheetNo(page.num)+" / "+sheetNo(plan.pages.length)} x={cartMid+.5} y={cartTop+.5} w={W-cartMid-5} h={6.5} size={big?3.7:3.2} bold/>
  <TechnicalText value={format+" · "+date} x={cartMid+.5} y={cartTop+7} w={W-cartMid-5} h={4.5} size={big?3:2.6}/>
  <TechnicalText value={["REV. "+(meta.revision||"—"),"REDATTO DA "+(meta.author||"—")].join(" · ")} x={cartMid+.5} y={cartGrid+.5} w={W-cartMid-5} h={H-4-cartGrid-1} size={big?2.8:2.4}/>
 </svg>
}
function TechnicalPrintLauncher({board,boards,deviceOrder,disabled=false}){
 const [show,Show]=useState(false),[format,Format]=useState("A3"),[meta,Meta]=useState({project:"",revision:"",author:""}),pagesRef=useRef(null)
 const plan=show?technicalPrintPlan(board,boards,format,deviceOrder):null,date=new Date().toLocaleDateString("it-IT")
 useEffect(()=>{if(!show)return;const close=e=>{if(e.key==="Escape")Show(false)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[show])
 function print(){
  if(disabled||!pagesRef.current)return
  const svgs=[...pagesRef.current.querySelectorAll("svg[data-tavola]")];if(!svgs.length)return
  const frame=document.createElement("iframe");frame.style.cssText="position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0";document.body.appendChild(frame)
  const doc=frame.contentDocument,win=frame.contentWindow;if(!doc||!win){frame.remove();return}
  const W=format==="A3"?404:281,H=format==="A3"?281:194,st=doc.createElement("style")
  st.textContent="@page{size:"+format+" landscape;margin:7mm}html,body{margin:0;padding:0;background:white}body{color:black}.tavola{width:"+W+"mm;height:"+H+"mm;margin:0 auto;overflow:hidden;break-after:page;page-break-after:always}.tavola:last-child{break-after:auto;page-break-after:auto}.tavola svg{display:block;width:100%;height:100%}"
  doc.head.appendChild(st);doc.title=board.name+" - Tavole schema unifilare"
  for(const svg of svgs){const sheet=doc.createElement("div");sheet.className="tavola";const copy=doc.importNode(svg,true);copy.removeAttribute("style");sheet.appendChild(copy);doc.body.appendChild(sheet)}
  win.addEventListener("afterprint",()=>frame.remove(),{once:true});win.focus();win.print()
 }
 return <><button type="button" className="qprimary" disabled={disabled} title={disabled?"Salva il dispositivo prima di stampare":undefined} onClick={()=>Show(true)}>TAVOLA / STAMPA</button>
 {show&&<div role="dialog" aria-modal="true" aria-label="Anteprima tavole tecniche" style={{position:"fixed",inset:0,zIndex:3000,display:"flex",flexDirection:"column",background:"#dbe1e6",padding:8,overflow:"hidden"}}>
  <div className="qbar" style={{position:"relative",background:"white",margin:0,padding:10,borderRadius:6,boxShadow:"0 1px 5px #0002",flexShrink:0}}><b style={{flex:1,minWidth:160}}>TAVOLE TECNICHE UNIFILARI</b>
   <select aria-label="Formato tavola" value={format} onChange={e=>Format(e.target.value)}><option value="A3">A3 ORIZZONTALE</option><option value="A4">A4 ORIZZONTALE</option></select>
   <small>{plan.pages.length} {plan.pages.length===1?"tavola":"tavole"}</small><button className="qprimary" onClick={print}>STAMPA / PDF</button><button type="button" onClick={()=>Show(false)}>CHIUDI ✕</button>
  </div>
  <div className="qbar" style={{margin:"6px 0 0",padding:"7px 10px",background:"white",borderRadius:6,flexShrink:0}}>
   {[[ "project","RIFERIMENTO PROGETTO"],["revision","REVISIONE"],["author","REDATTO DA"]].map(([key,label])=><label key={key} style={{display:"grid",gap:3,flex:key==="revision"?"0 1 115px":"1 1 180px",fontSize:11,fontWeight:700}}>{label}<input value={meta[key]} aria-label={label} onChange={e=>Meta(v=>({...v,[key]:upper(e.target.value)}))} placeholder="FACOLTATIVO"/></label>)}
  </div>
  {plan.invalid>0&&<div role="alert" style={{background:"#fff0d6",color:"#855200",padding:8,fontSize:12,flexShrink:0}}>{plan.invalid} dispositivi con alimentazione da verificare. Tavole in bozza.</div>}
  <div ref={pagesRef} style={{flex:1,minHeight:0,overflow:"auto",padding:"12px 0"}}>
   {plan.pages.map(p=><div key={p.num} style={{width:"100%",maxWidth:1250,minWidth:680,margin:"0 auto 16px",background:"white",boxShadow:"0 2px 6px #0003"}}><TechnicalSheet board={board} format={format} page={p} plan={plan} date={date} meta={meta}/></div>)}
  </div>
 </div>}</>
}

function CompactSchema({board,boards,action,deviceOrder,selectedId="",draft=false}){
 const [fit,Fit]=useState(true),svg=useRef(null),diagramScroll=useRef(null)
 const {devices,nodes,sources,rows,rowH,labelX,width,height,x,y,invalid}=compactSchemaLayout(board,boards)
 const indices=new Map((deviceOrder||devices).map((d,i)=>[d.id,i+1]))
 useLayoutEffect(()=>{const box=diagramScroll.current,row=box?.querySelector('[data-current="true"]');if(!box||!row)return;const b=box.getBoundingClientRect(),r=row.getBoundingClientRect();if(r.top<b.top+4)box.scrollTop+=r.top-b.top-8;else if(r.bottom>b.bottom-4)box.scrollTop+=r.bottom-b.bottom+8},[selectedId,fit])
 const name=d=>upper(d.name||(d.id===board.mainId?"GENERALE QUADRO":d.type+" DA NOMINARE"))
 const specs=d=>[ABBR[d.type]||upper(d.type),poleLabel(d.poles),d.amp?(d.curve||"")+d.amp+" A":"",d.breaking?d.breaking+" kA":"",d.ma?d.ma+" mA":"",d.rcd?"TIPO "+d.rcd:"",auxSummary(d),d.cable?"LINEA "+upper(d.cable)+(/MM|MM²/i.test(d.cable)?"":" mm²"):""].filter(Boolean).join(" · ")
 const wire=(children,busX,startX,startY,valid,source=false)=>{
  if(!children.length)return null
  const stroke=valid?"#17202a":"#a15b00",last=y(children.at(-1))
  return <g stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={valid?undefined:"5 3"}>
   <path d={"M"+startX+" "+startY+" H"+busX+" V"+last}/>
   {children.map((c,i)=><g key={c.d.id}><path d={"M"+busX+" "+y(c)+" H"+(x(c)-25)}/>{i<children.length-1&&<circle cx={busX} cy={y(c)} r="2.6" fill={stroke} strokeDasharray="none"/>}</g>)}
   {source&&<circle cx={busX} cy={startY} r="3" fill="white" strokeDasharray="none"/>}
  </g>
 }
 return <div>
  <div className="qbar" style={{margin:"4px 0 8px",gap:6}}><span style={{fontWeight:650,color:"#25496a"}}>{devices.length} DISPOSITIVI</span><button type="button" aria-pressed={fit} onClick={()=>Fit(v=>!v)}>{fit?"100%":"ADATTA"}</button><TechnicalPrintLauncher board={board} boards={boards} deviceOrder={deviceOrder} disabled={draft}/></div>
  {draft&&<div style={{fontSize:11,color:"#815700",margin:"0 0 5px",fontWeight:650}}>ANTEPRIMA MODIFICHE NON SALVATE</div>}
  {invalid>0&&<p role="alert" style={{padding:7,margin:"4px 0 8px",background:"#fff0d6",color:"#855200",borderRadius:5,fontSize:12}}>{invalid} dispositivi con alimentazione da verificare.</p>}
  <div className="qdiagram-scroll" ref={diagramScroll} style={{overflow:"auto",background:"white",border:"1px solid #b5c5d3",borderRadius:6}}>
   <svg ref={svg} xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 "+width+" "+height} role="group" aria-label="Schema unifilare compatto" style={{display:"block",width:fit?"100%":width+"px",maxWidth:fit?width+"px":"none",minWidth:fit?Math.min(width,390)+"px":width+"px",height:"auto",margin:"0 auto"}} fontFamily="Arial, Helvetica, sans-serif">
    <rect width={width} height={height} fill="white"/>
    {nodes.map(n=><g key={"bg-"+n.d.id}><rect x={labelX-8} y={n.row*rowH+1} width={width-labelX+5} height={rowH-2} rx="3" fill={n.d.id===selectedId?"#d1e6ff":n.d.id===board.mainId?"#e6f0fa":n.row%2?"#f6f8fa":"#fff"} stroke={n.d.id===selectedId?"#2467b2":"none"} strokeWidth={n.d.id===selectedId?1.5:0}/><path d={"M"+(labelX-8)+" "+((n.row+1)*rowH-.5)+" H"+(width-3)} stroke="#e0e6eb" strokeWidth=".6"/></g>)}
    {sources.map(g=><g key={"s-"+g.row}>{wire(g.children,24,24,y(g),g.valid,true)}<title>{g.label}</title>{compactLines(g.label,Math.floor((width-42)/7.7),2).map((line,i,lines)=><text key={i} x="36" y={y(g)+4+i*13-(lines.length>1?7:0)} fontSize="12" fontWeight="bold" fill={g.valid?"#204975":"#a15b00"}>{upper(line)}</text>)}</g>)}
    {nodes.map(n=><g key={"w-"+n.d.id}>{n.children.length?wire(n.children,x(n)+34,x(n)+25,y(n),n.valid):n.d.type==="Scaricatore"?null:<path d={"M"+(x(n)+25)+" "+y(n)+" h11 m-5 -4 l5 4 -5 4"} stroke="#17202a" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>}</g>)}
    {nodes.map(n=>{const d=n.d,py=y(n),px=x(n),names=compactLines("Q"+indices.get(d.id)+"  "+name(d),34,2),tech=compactLines(specs(d),47,2),top=py-(names.length+tech.length-1)*6.5;return <g key={d.id} {...(d.id===selectedId?{role:"button",tabIndex:0,style:{cursor:"default"}}:action(d))} data-current={d.id===selectedId?"true":undefined} aria-current={d.id===selectedId?"true":undefined} aria-label={"Modifica Q"+indices.get(d.id)+" "+name(d)}>
     <title>{name(d)+" — "+specs(d)+(d.model?" — "+upper(d.model):"")}</title>
     <rect x={px-27} y={py-22} width="55" height="44" fill="transparent"/>
     <g transform={"translate("+px+" "+py+") rotate(-90)"}><SchemaSymbol type={d.type} x={0} y={0} upright/></g>
     <rect x={labelX-8} y={n.row*rowH+1} width={width-labelX+5} height={rowH-2} fill="transparent"/>
     {names.map((line,i)=><text key={"name-"+i} x={labelX} y={top+i*13+4} fontSize="13" fontWeight="bold" fill="#17202a">{line}</text>)}
     {tech.map((line,i)=><text key={"tech-"+i} x={labelX} y={top+(names.length+i)*13+4} fontSize="11" fill="#33475b">{line}</text>)}
    </g>})}
    {!devices.length&&<text x="18" y="46" fontSize="14" fill="#526477">Aggiungi il generale del quadro per iniziare.</text>}
   </svg>
  </div>
  <small style={{display:"block",color:"#526477",marginTop:6}}>Tocca un dispositivo per modificarlo. Simboli e collegamenti da verificare; ausiliari rappresentati funzionalmente.</small>
 </div>
}

function TechnicalTable({board,boards,onEdit,onCopy,onDetails,editor,boardPanel,onAdd,onFinish}){
 const [view,View]=useState("compact"),svg=useRef(null),press=useRef(null),blocked=useRef(0)
 const scroller=useRef(null),draftId=editor?(editor.draft.id||editor.draft._key):null,live=editor?{...editor.draft,id:draftId}:null,list=ordered(board.devices||[]).map(d=>d.id===draftId?live:d);if(live&&!list.some(d=>d.id===draftId))list.push(live);const by=new Map(list.map(d=>[d.id,d])),arr=[],depth={},seen=new Set()
 function visit(d,level){if(seen.has(d.id))return;seen.add(d.id);arr.push(d);depth[d.id]=level;list.filter(a=>a.feed===d.id).forEach(a=>visit(a,level+1))}
 list.filter(d=>!by.has(d.feed)).forEach(d=>visit(d,0));list.filter(d=>!seen.has(d.id)).forEach(d=>visit(d,0))
 const left=126,col=186,width=left+col*Math.max(1,arr.length),top=108,step=86,ty=Math.max(418,top+Math.max(0,Math.max(0,...Object.values(depth))-1)*step+76),rh=25
 const x=d=>left+col*(arr.indexOf(d)+.5),y=d=>top+Math.max(0,depth[d.id]-1)*step
 const source=f=>f==="rete"?"ENEL":String(f||"").startsWith("board:")?boards.find(b=>"board:"+b.id===f)?.name||"QUADRO DA VERIFICARE":"DA ASSEGNARE"

 const fields=[["DESCRIZIONE",d=>d.name],["ALIMENTATO DA",d=>by.get(d.feed)?.name||source(d.feed)],["TIPO",d=>d.type===COMPOSITE?"MT + VIGI":d.type],["MARCA",d=>d.producer],["POLI",d=>poleLabel(d.poles)],["CORRENTE In (A)",d=>d.amp],["CURVA",d=>d.curve],["POTERE INT. (kA)",d=>d.breaking],["SENSIBILITÀ (mA)",d=>d.ma],["TIPO DIFFERENZIALE",d=>d.rcd],["SERIE",d=>d.series],["CODICE ARTICOLO / MT",d=>d.model],["RICERCA ARTICOLO",()=>""],["FOTO PRODOTTO",()=>""],["CODICE BLOCCO VIGI",d=>d.vigiModel],["In BLOCCO VIGI (A)",d=>d.vigiAmp],["RICERCA VIGI",()=>""],["FOTO VIGI",()=>""],["COMPATIBILITÀ MT/VIGI",()=>""],["MODULI MT",d=>d.type===COMPOSITE?d.mt:""],["MODULI VIGI",d=>d.type===COMPOSITE?d.vigi:""],...Object.values(AUX_FIELDS).flatMap(a=>a).filter((item,i,all)=>all.findIndex(x=>x[1]===item[1])===i).map(([k,label])=>[label,d=>AUX_FIELDS[d.type]?.some(x=>x[1]===label)?d[k]:""]),["MODULI TOTALI",d=>d.type===COMPOSITE?(Number(d.mt)||0)+(Number(d.vigi)||0):d.w],["LINEA (mm²)",d=>d.cable],["AZIONI",()=>"" ]].filter(([k,f],i)=>i<6||["LINEA (mm²)","CODICE ARTICOLO / MT","MODULI TOTALI","AZIONI"].includes(k)||arr.some(d=>f(d))||!!editor?.cells[k])
 const printFields=fields.filter(([k])=>!["RICERCA ARTICOLO","FOTO PRODOTTO","RICERCA VIGI","FOTO VIGI","COMPATIBILITÀ MT/VIGI","AZIONI"].includes(k)),height=ty+rh*printFields.length+73,b=board.enclosure||{},used=arr.reduce((sum,d)=>sum+Number(d.w||0),0)
 const textLine=(v,X,Y,size=10,bold=false,max=23,anchor="middle")=>{const str=String(v??"")||"—",parts=str.length<=max?[str]:[str.slice(0,max),str.slice(max,max*2)+(str.length>max*2?"…":"")];return parts.map((t,i)=><text key={i} x={X} y={Y+i*(size+2)} fontSize={size} fontWeight={bold?700:400} textAnchor={anchor} fill="#17202a">{t}</text>)}
 const cancel=()=>{if(press.current){clearTimeout(press.current.timer);press.current=null}}
 useEffect(()=>{window.addEventListener("pointerup",cancel);window.addEventListener("pointercancel",cancel);window.addEventListener("blur",cancel);return()=>{cancel();window.removeEventListener("pointerup",cancel);window.removeEventListener("pointercancel",cancel);window.removeEventListener("blur",cancel)}},[])
 const action=d=>({onPointerDown:e=>{if(e.button!==0)return;cancel();press.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{cancel();blocked.current=Date.now()+1500;onCopy(d)},4000)}},onPointerMove:e=>{if(press.current&&Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>10)cancel()},onPointerUp:cancel,onPointerCancel:cancel,onContextMenu:e=>e.preventDefault(),onClick:()=>{if(Date.now()>blocked.current)onEdit(d)},style:{cursor:"pointer",userSelect:"none",WebkitTouchCallout:"none"},role:"button",tabIndex:0,onKeyDown:e=>{if(e.key==="Enter")onEdit(d)}})
 useLayoutEffect(()=>{if(scroller.current&&draftId){const i=arr.findIndex(d=>d.id===draftId);if(i>=0)scroller.current.scrollLeft=i*col}},[editor?.draft._key]);

 if(view==="compact")return <section style={{background:"#eef3f8",padding:10,borderRadius:10,margin:"10px 0"}}>
  <div className="qbar" style={{margin:"0 0 8px",gap:6}}><b style={{flex:1,fontSize:16}}>SCHEMA UNIFILARE E DATI DISPOSITIVO</b><button type="button" onClick={()=>View("full")}>FOGLIO COMPLETO</button></div>
  <div className="qsplit">
   <aside className="qsplit-left" aria-label="Schema elettrico del quadro">
    <div style={{fontWeight:700,color:"#25496a",overflowWrap:"anywhere"}}>{upper(board.name)}</div>
    <small style={{display:"block",margin:"2px 0 6px",overflowWrap:"anywhere"}}>{[board.cliente,board.cantiere].filter(Boolean).join(" · ")}</small>
    <CompactSchema key={board.id} board={editor?{...board,devices:list}:board} boards={boards} action={action} deviceOrder={arr} selectedId={draftId||""} draft={!!editor}/>
   </aside>
   <div className="qsplit-right">
    {editor?<div style={{background:"white",padding:12,borderRadius:6,border:"1px solid #b5c5d3"}}>
     <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",paddingBottom:8,borderBottom:"1px solid #dfe6ee"}}>
      <b style={{fontSize:16,color:"#203f61"}}>{editor.draft.name||"NUOVO DISPOSITIVO"}</b><small style={{marginLeft:"auto",fontWeight:650,color:"#526477"}}>{editor.draft.id?"MODIFICA DISPOSITIVO":"NUOVO DISPOSITIVO"}</small>
     </div>
     <div className="qfields" style={{margin:"10px 0",gap:8}}>{fields.filter(([k])=>k!=="AZIONI"&&editor.cells[k]!=null).map(([k])=><div key={k} style={{minWidth:0,gridColumn:["RICERCA ARTICOLO","RICERCA VIGI","FOTO PRODOTTO","FOTO VIGI","COMPATIBILITÀ MT/VIGI"].includes(k)?"1 / -1":undefined}}><label style={{fontSize:11,fontWeight:700,color:"#37506a",marginBottom:3,display:"block"}}>{k}</label>{editor.cells[k]}</div>)}</div>
     {editor.cells["AZIONI"]}
    </div>:<div style={{background:"white",padding:14,border:"1px solid #b5c5d3",borderRadius:6}}><b style={{fontSize:16,color:"#203f61"}}>DATI DISPOSITIVO</b><p style={{margin:"8px 0 0",color:"#526477"}}>{arr.length?"Seleziona un dispositivo nello schema a fianco per visualizzare e modificare i suoi dati.":"Aggiungi il generale del quadro per iniziare."}</p></div>}
    {editor?.error&&<p role="alert" style={{color:"#a12c2c"}}>{editor.error}</p>}
    <details style={{marginTop:8,background:"white",borderRadius:5,padding:7,border:"1px solid #c1d1e0"}}><summary style={{cursor:"pointer",fontWeight:650}}>DATI QUADRO · {used}/{board.rows*board.cols} MODULI</summary><div style={{marginTop:6,maxWidth:520}}>{boardPanel}</div></details>
    <SchemaLegend/>
    <div className="qbar" style={{marginBottom:0}}><button className="qprimary" style={{flex:1,minHeight:44}} onClick={()=>editor?editor.save("add"):onAdd()}>＋ NUOVO DISPOSITIVO</button><button style={{flex:1,minHeight:44,background:"#198754",color:"white"}} onClick={()=>editor?editor.save("finish"):onFinish()}>FINE QUADRO</button></div>
   </div>
  </div>
 </section>
 return <section style={{background:"#eef3f8",padding:10,borderRadius:10,margin:"10px 0"}}>
 <div className="qbar"><b style={{flex:1}}>FOGLIO COMPLETO · {arr.length} DISPOSITIVI</b><button type="button" onClick={()=>View("compact")}>SCHEMA COMPATTO</button><TechnicalPrintLauncher board={board} boards={boards} deviceOrder={arr} disabled={!!editor}/></div>
 <small>Tocca per modificare · usa COPIA nella riga AZIONI per duplicare</small>
 <div ref={scroller} style={{overflowX:"auto",maxWidth:"100%",background:"white",border:"1px solid #bac9d6",borderRadius:6,marginTop:8}}><table style={{borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",width,minWidth:width,fontSize:12,color:"#17202a"}}><colgroup><col style={{width:left}}/>{Array.from({length:Math.max(1,arr.length)},(_,i)=><col key={i} style={{width:col}}/>)}</colgroup><tbody><tr><td style={{position:"sticky",left:0,zIndex:3,background:"white",verticalAlign:"top",padding:3,borderRight:"1px solid #9cabb9"}}>{boardPanel}</td><td colSpan={Math.max(1,arr.length)} style={{padding:0,verticalAlign:"top"}}><div style={{width:width-left,height:ty,overflow:"hidden"}}>
 <svg ref={svg} xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 "+width+" "+height} style={{width:width+"px",marginLeft:-left+"px",maxWidth:"none",height:height+"px",display:"block",fontFamily:"Arial,sans-serif"}}>
 <rect width={width} height={height} fill="white"/><rect x="5" y="5" width={width-10} height={height-10} fill="none" stroke="#17202a"/>
 <text x="16" y="27" fontSize="16" fontWeight="bold" fill="#17202a">{board.name}</text>
 <g onClick={onDetails} style={{cursor:"pointer"}}><rect x="14" y="44" width={left-27} height="252" rx="3" fill="#f3f6f9" stroke="#a9b5c3"/><text x="24" y="64" fontSize="12" fontWeight="bold">DATI QUADRO</text>{[["MARCA",b.make],["ARTICOLO",b.code],["IP",b.ip],["INSTALLAZIONE",b.install],["FILE × MODULI",board.rows+" × "+board.cols],["OCCUPATI / TOTALI",used+" / "+(b.modules||board.rows*board.cols)],["DIMENSIONI",b.dims],["CLASSE",b.cls],["TENSIONE",b.voltage],["CORRENTE NOM.",b.current]].map(([k,v],i)=><g key={k}><text x="24" y={78+i*22} fontSize="8.5" fill="#536575">{k}</text>{textLine(v,24,89+i*22,9.5,true,19,"start")}</g>)}</g>
 {arr.map(d=>{const parent=by.get(d.feed),children=arr.filter(a=>a.feed===d.id&&depth[a.id]===depth[d.id]+1),px=x(d),py=y(d),isRoot=depth[d.id]===0,busY=isRoot?py-42:py+45,returnX=px+col*.36;return <g key={d.id} stroke="#17202a" fill="none" strokeWidth="1.5">
 {!parent&&<><text x={px} y={py-48} textAnchor="middle" stroke="none" fill="#17202a" fontSize="10" fontWeight="bold">{source(d.feed)}</text><path d={"M"+px+" "+(py-40)+" V"+(py-25)} strokeDasharray={d.feed?undefined:"4 3"}/></>}
 {children.length>0?<><path d={isRoot?"M"+px+" "+(py+25)+" V"+(py+53)+" H"+returnX+" V"+busY+" H"+x(children.at(-1)):"M"+px+" "+(py+25)+" V"+busY+" H"+x(children.at(-1))}/>{children.map(c=><g key={c.id}><circle cx={x(c)} cy={busY} r="2.4" fill="#17202a"/><path d={"M"+x(c)+" "+busY+" V"+(y(c)-25)}/></g>)}</>:<><path d={"M"+px+" "+(py+25)+" V"+(ty-10)}/><path d={"M"+(px-4)+" "+(ty-17)+" L"+px+" "+(ty-10)+" L"+(px+4)+" "+(ty-17)}/></>}
 <g {...(d.id===draftId?{}:action(d))}><rect x={px-65} y={py-29} width="130" height="60" fill="transparent" stroke="none"/><SchemaSymbol type={d.type} x={px} y={py}/><text x={px+21} y={py-13} fontSize="10" fill="#17202a" stroke="none">Q{arr.indexOf(d)+1}</text></g>
 </g>})}
 {!arr.length&&<text x={left+120} y="160" fill="#536575" fontSize="15">Premi CREA DISPOSITIVO per iniziare</text>}
 {printFields.map(([k,fn],i)=><g key={k}><rect x="8" y={ty+i*rh} width={width-16} height={rh} fill={i===0?"#dce7ef":i%2?"#f4f7fa":"white"} stroke="#8c9aa8" strokeWidth=".6"/><text x="16" y={ty+i*rh+16} fontWeight="bold" fontSize="10" fill="#17202a">{k}</text>{arr.map(d=><g key={d.id} {...action(d)}><rect x={x(d)-col/2} y={ty+i*rh} width={col} height={rh} fill="transparent" stroke="#8c9aa8" strokeWidth=".6"/>{textLine(fn(d),x(d),ty+i*rh+10,9,i===0,25)}</g>)}</g>)}
 <rect x="8" y={height-64} width={width-16} height="48" stroke="#17202a" fill="none"/><path d={"M125 "+(height-64)+" V"+(height-16)+" M"+(width-175)+" "+(height-64)+" V"+(height-16)} stroke="#17202a"/><text x="22" y={height-34} fontWeight="bold" fontSize="23" fill="#17202a">220V</text>{textLine(board.cliente+" · "+(board.cantiere||""),137,height-46,11,true,80,"start")}<text x="137" y={height-26} fontSize="10">SCHEMA ELETTRICO UNIFILARE · BOZZA TECNICA</text><text x={width-160} y={height-45} fontSize="10">REV. 00 · TAV. 01</text><text x={width-160} y={height-27} fontSize="9">DA VERIFICARE</text>
 </svg></div></td></tr>{fields.map(([k,fn],i)=><tr key={k}><th scope="row" style={{position:"sticky",left:0,zIndex:2,background:i%2?"#e8f0f8":"#dce8f5",textAlign:"left",padding:"8px 6px",fontSize:11,borderRight:"1px solid #a9bacd",borderBottom:"1px solid #c2cdd8",overflowWrap:"anywhere"}}>{k}</th>{(arr.length?arr:[null]).map((d,j)=><td key={d?.id||j} style={{background:d&&d.id===draftId?"#fff8dd":i%2?"#f7f9fb":"white",borderBottom:"1px solid #c2cdd8",borderRight:"1px solid #c2cdd8",padding:5,textAlign:"center",verticalAlign:"middle",overflowWrap:"anywhere"}}>{d&&d.id===draftId?(editor.cells[k]??<span>—</span>):d?k==="AZIONI"?<div style={{display:"flex",gap:4,flexWrap:"wrap",justifyContent:"center"}}><button type="button" onClick={()=>onEdit(d)}>MODIFICA</button><button type="button" onClick={()=>onCopy(d)}>COPIA</button></div>:<button type="button" style={{border:0,background:"transparent",padding:5,width:"100%",whiteSpace:"normal",fontSize:12,color:"#17202a"}} {...action(d)}>{fn(d)||"—"}</button>:"—"}</td>)}</tr>)}</tbody></table></div>{editor?.error&&<p role="alert" style={{color:"#a12c2c"}}>{editor.error}</p>}<small>Compila la colonna gialla. Le intestazioni blu restano ferme. Linee e simboli da verificare.</small><div className="qbar"><button className="qprimary" style={{flex:1,minHeight:44}} onClick={()=>editor?editor.save("add"):onAdd()}>＋ NUOVO DISPOSITIVO</button><button style={{flex:1,minHeight:44,background:"#198754",color:"white"}} onClick={()=>editor?editor.save("finish"):onFinish()}>FINE QUADRO</button></div></section>
}

function quickSeries(brand,series,description){
 const b=normalizeBrand(brand),raw=upper(series).trim(),t=raw+" "+upper(description)
 if(b==="SCHNEIDER ELECTRIC"){
  if(/\bRESI\s*9\b/.test(t))return "RESI9"
  if(/\b(?:I?CV?40[A-Z]*)\b/.test(t))return "C40"
  if(/\b(?:I?C60[A-Z]*)\b/.test(t))return "C60"
  if(/\b(?:I?C120[A-Z]*)\b/.test(t))return "C120"
 }
 if(b==="EATON"){
  const m=t.match(/\b(?:FAZ|PLS[0-9]+|PLN[0-9]+|PFL[0-9]+|PL[0-9]+|PFIM|PFHM|PXF|PFR|PFL|FRBM|FRCD|FRCM|FRCd|PKZM[0-9]*|xPole)\b/i)
  if(m)return upper(m[0])
 }
 return raw
}

function QuickDevicePicker({base,archive,catalog,memory,status,onClose,onChoose}){
 const [name,Name]=useState(base.name||""),[stage,Stage]=useState(0),[category,Category]=useState(base.type==="Sezionatore"?"INTERRUTTORI":""),[picked,Picked]=useState(""),[term,Term]=useState(""),[type,Type]=useState(""),[brand,Brand]=useState(normalizeBrand(base.producer||"")==="MISTO"?"":normalizeBrand(base.producer||"")),[series,Series]=useState(base._quickSeries||""),[amp,Amp]=useState(""),[poles,Poles]=useState(""),[all,All]=useState(false),[limit,Limit]=useState(30)
 const dialog=useRef(null),search=useRef(null),nameField=useRef(null)
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close()}},[])
 useEffect(()=>{if(stage)search.current?.focus();else if(category)nameField.current?.focus()},[stage,category])
 const root=base.type==="Sezionatore",isBreaker=t=>QUICK_GROUPS[0][1].includes(t),allowed=t=>root?MAIN_TYPES.includes(t):TYPES.includes(t)&&t!=="Blocco Vigi"&&(!category||(category==="INTERRUTTORI"?isBreaker(t):!isBreaker(t)))
 const normalized=upper(name).trim().replace(/\s+/g," "),articleMap=React.useMemo(()=>new Map(catalog.map(a=>[codeKey(a.codice),a])),[catalog])
 const templates=React.useMemo(()=>{const map=new Map();for(const a of archive){if(!allowed(a.type)||!a.model)continue;const key=JSON.stringify([a.type,codeKey(a.model),codeKey(a.vigiModel),a.poles,a.amp,a.curve,a.breaking,a.ma,a.rcd,a.w,a.mt,a.vigi,...AUX_KEYS.filter(k=>k!=="terminalQty").map(k=>a[k])]);const old=map.get(key);const names=[...new Set([...(old?.names||[]),upper(a.name).trim().replace(/\s+/g," ")])];map.set(key,{...a,names,key,count:(old?.count||0)+1})}return [...map.values()]},[archive,root,category])
 const matches=React.useMemo(()=>{if(normalized.length<2)return [];const first=normalized.split(" ")[0],rank=a=>a.names.includes(normalized)?3:a.names.some(n=>n.startsWith(normalized+" "))?2:first.length>=3&&a.names.some(n=>n===first||n.startsWith(first+" "))?1:0;return templates.filter(a=>rank(a)>0).sort((a,b)=>rank(b)-rank(a)||b.count-a.count)},[templates,normalized])
 const pickedTemplate=templates.find(a=>a.key===picked),visibleMatches=pickedTemplate&&!matches.some(a=>a.key===picked)?[pickedTemplate,...matches]:matches;
 const existing=React.useMemo(()=>new Set(templates.filter(a=>a.type!==COMPOSITE).map(a=>codeKey(a.model))),[templates])
 const habitual=React.useMemo(()=>{const saved=templates.map(a=>({key:"saved:"+a.key,type:a.type,code:a.model,brand:normalizeBrand(a.producer,a.model),series:quickSeries(normalizeBrand(a.producer,a.model),a.series,a.articleDescription||articleMap.get(codeKey(a.model))?.descrizione),amp:String(a.amp||""),poles:String(a.poles||""),desc:a.articleDescription||articleMap.get(codeKey(a.model))?.descrizione||a.type,description:[a.type,a.poles,a.curve,a.amp? a.amp+" A":"",a.breaking?a.breaking+" kA":"",a.ma?a.ma+" mA":"",a.rcd,a.vigiModel,a.series].filter(Boolean).join(" · "),source:"GIÀ USATO",score:1000+a.count,template:a})),other=catalog.filter(a=>allowed(a.type)&&!existing.has(codeKey(a.codice))&&(a.preferred||a.fixedCart||a.usageCount||memory[codeKey(a.codice)])).map(a=>({key:"code:"+codeKey(a.codice),type:a.type,code:a.codice,brand:normalizeBrand(a.brand,a.codice),series:quickSeries(normalizeBrand(a.brand,a.codice),a.series,a.descrizione),amp:String(a.amp||""),poles:String(a.poles||""),desc:a.descrizione,description:[a.type,a.poles,a.curve,a.amp?a.amp+" A":"",a.ka?a.ka+" kA":"",a.ma?a.ma+" mA":"",a.diff,a.series].filter(Boolean).join(" · "),source:[a.preferred?"PREFERITO":"",a.fixedCart?"CARRELLO FISSO":"",a.usageCount?"ACQUISTATO / UTILIZZATO":"",memory[codeKey(a.codice)]?"GIÀ USATO":""].filter(Boolean).join(" · "),score:(memory[codeKey(a.codice)]?1000:0)+(a.preferred?100:0)+(a.fixedCart?50:0)+Math.min(49,a.usageCount||0),article:a}));return [...saved,...other].sort((a,b)=>b.score-a.score||String(a.brand||"").localeCompare(String(b.brand||""))||String(a.code).localeCompare(String(b.code)))},[templates,catalog,existing,root,category,memory,articleMap])
 const full=React.useMemo(()=>all?catalog.filter(a=>allowed(a.type)).map(a=>({key:"all:"+codeKey(a.codice),type:a.type,code:a.codice,brand:normalizeBrand(a.brand,a.codice),series:quickSeries(normalizeBrand(a.brand,a.codice),a.series,a.descrizione),amp:String(a.amp||""),poles:String(a.poles||""),desc:a.descrizione,description:[a.type,a.poles,a.curve,a.amp?a.amp+" A":"",a.ka?a.ka+" kA":"",a.ma?a.ma+" mA":"",a.diff,a.series].filter(Boolean).join(" · "),source:"CATALOGO",article:a})):[],[all,catalog,root,category])
 const filter=a=>(!brand||a.brand===brand)&&(!series||a.series===series)&&(!type||a.type===type)&&(!amp||a.amp===amp)&&(!poles||a.poles===poles)&&upper(term).trim().split(/\s+/).every(t=>!t||upper([a.code,a.brand,a.desc,a.description,a.template?.names?.join(" ")].join(" ")).includes(t)||codeKey(a.code).includes(codeKey(t)))
 const filtered=React.useMemo(()=>(all?full:habitual).filter(filter),[all,full,habitual,term,type,brand,series,amp,poles])
 const pool=all?full:habitual,distinct=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"it",{numeric:true})),brands=distinct([...pool.map(a=>a.brand),brand,"SCHNEIDER ELECTRIC","EATON"]),byBrand=pool.filter(a=>!brand||a.brand===brand),seriesOptions=distinct([...byBrand.map(a=>a.series),series,...(brand==="SCHNEIDER ELECTRIC"?["C40","RESI9","C60"]:[])]),bySeries=byBrand.filter(a=>!series||a.series===series),typesOptions=distinct(bySeries.map(a=>a.type)),byType=bySeries.filter(a=>!type||a.type===type),amps=distinct([...byType.filter(a=>!poles||a.poles===poles).map(a=>a.amp),amp]),polesOptions=distinct([...byType.filter(a=>!amp||a.amp===amp).map(a=>a.poles),poles]);const matchKeys=new Set(matches.map(a=>"saved:"+a.key)),suggestions=!all?habitual.filter(a=>matchKeys.has(a.key)&&(!type||a.type===type)):[]
 const list=filtered.filter(a=>!suggestions.some(b=>a.key===b.key))
 function choose(row){const a=row?.article,t=row?.template,m=a?(memory[codeKey(a.codice)]||{}):{},data=t?{...configOf(t),photo:memory[codeKey(t.model)]?.photo||"",vigiPhoto:memory[codeKey(t.vigiModel)]?.photo||"",vigiAmp:memory[codeKey(t.vigiModel)]?.amp||""}:a?{type:a.type,model:a.codice,producer:a.brand||base.producer,articleDescription:a.descrizione,photo:m.photo||"",w:m.modules||a.modules||a.moduli||"",poles:m.poles||a.poles||"",amp:m.amp||a.amp||"",curve:m.curve||a.curve||"",breaking:m.breaking||a.ka||"",series:m.series||a.series||"",ma:m.ma||a.ma||"",rcd:m.rcd||a.diff||""}:{};
 const {_quickSeries,...draft}=base;const chosenType=data.type||type||(category==="ALTRO"?"Dispositivo libero":draft.type);onChoose({...draft,...data,...auxConfig(t||m,chosenType),type:chosenType,...(chosenType==="Morsettiera"?{terminalQty:"1",w:"",amp:"",poles:"",breaking:""}:{}),...(chosenType==="Scaricatore"?{amp:"",breaking:"",ma:"",rcd:"",curve:""}:{}),producer:data.producer||brand||(category==="ALTRO"?"":base.producer),name:normalized,feed:base.feed,cable:"",vigiVerified:false})}
 const card=a=><button type="button" key={a.key} onClick={()=>choose(a)} style={{width:"100%",textAlign:"left",whiteSpace:"normal",display:"grid",gap:3,minHeight:52,background:"white",padding:"7px 10px",border:"1px solid #b9c9d8",borderRadius:5}}><span style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><b>{a.code} {a.brand&&"· "+a.brand}</b><small style={{color:"#1e654b",fontWeight:700}}>{a.source}</small></span><span style={{fontWeight:600,fontSize:12}}>{a.description}</span><small style={{color:"#46576a",lineHeight:"1.2"}}>{a.desc}{a.template?.names?.length?" · "+a.template.names.slice(0,3).join(", "):""}</small></button>
 const inputStyle={width:"100%",minWidth:0,boxSizing:"border-box",padding:10,border:"1px solid #aebed0",borderRadius:5,fontSize:15};const changeCategory=v=>{Category(v);Picked("");All(false);Type("");Brand(v==="INTERRUTTORI"?normalizeBrand(base.producer||"")==="MISTO"?"":normalizeBrand(base.producer||""):"");Series(v==="INTERRUTTORI"?base._quickSeries||"":"");Amp("");Poles("");Term("");Limit(30);Stage(0)};const submitName=()=>{if(!normalized||!category)return;const exact=matches.filter(a=>a.names.includes(normalized)),prefix=matches.filter(a=>a.names.some(n=>n.startsWith(normalized+" "))),chosen=templates.find(a=>a.key===picked)||(exact.length===1?exact[0]:!exact.length&&prefix.length===1?prefix[0]:null);if(chosen)choose({template:chosen});else Stage(1)};const changeBrand=v=>{Brand(v);Series("");if(category==="INTERRUTTORI")Type("");Amp("");Poles("");Limit(30)},changeSeries=v=>{Series(v);if(category==="INTERRUTTORI")Type("");Amp("");Poles("");Limit(30)},changeType=v=>{Type(v);Amp("");Poles("");Limit(30)};const select=(label,value,options,change,fmt=v=>v)=><label style={{display:"grid",gap:3,fontSize:11,fontWeight:700,color:"#40566b"}}>{label}<select style={inputStyle} value={value} onChange={e=>change(e.target.value)}><option value="">TUTTI</option>{options.map(v=><option key={v} value={v}>{fmt(v)}</option>)}</select></label>
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();onClose()}} aria-label="Nuovo dispositivo" style={{width:stage?"min(760px, calc(100vw - 24px))":"min(460px, calc(100vw - 24px))",maxHeight:"90dvh",overflow:"auto",padding:18,border:"1px solid #aebed0",borderRadius:10,boxShadow:"0 16px 70px #112c4b50",color:"#162b40",background:"#f4f7fa"}}>
 <div className="qbar" style={{justifyContent:"space-between",marginBottom:14}}><b style={{fontSize:stage?16:19}}>{stage?normalized:"NUOVO DISPOSITIVO"}</b><button type="button" onClick={onClose} aria-label="Chiudi">✕</button></div>
 {!stage?<div style={{display:"grid",gap:10}}>
 <div style={{display:"grid",gridTemplateColumns:root?"1fr":"1fr 1fr",gap:8}}>{(root?["INTERRUTTORI"]:["INTERRUTTORI","ALTRO"]).map(v=><button type="button" className={category===v?"qprimary":""} key={v} onClick={()=>changeCategory(v)} style={{minHeight:50,fontWeight:700}}>{v}</button>)}</div>
 {category&&<form onSubmit={e=>{e.preventDefault();submitName()}} style={{display:"grid",gap:8}}><label htmlFor="quick-device-name"><b>NOME DISPOSITIVO</b></label><input ref={nameField} id="quick-device-name" autoFocus required value={name} onChange={e=>Name(upper(e.target.value))} placeholder={category==="ALTRO"?"ES. LUCE SCALE":"ES. PRESE"} style={inputStyle}/>
 {visibleMatches.length>0&&<div style={{display:"grid",gap:5}}><small style={{fontWeight:700,color:"#215c43"}}>MODELLI GIÀ USATI · puoi completare il nome qui sopra</small>{visibleMatches.slice(0,6).map(a=><button type="button" key={a.key} aria-pressed={picked===a.key} onClick={()=>Picked(a.key===picked?"":a.key)} style={{textAlign:"left",whiteSpace:"normal",background:picked===a.key?"#dcefe5":"white",border:picked===a.key?"2px solid #247a4f":"1px solid #b9c9d8",padding:8,borderRadius:6}}><b>{a.names.slice(0,2).join(" / ")}</b><br/><small>{[a.model,a.producer,a.type,a.poles,a.amp?a.amp+" A":"",a.vigiModel].filter(Boolean).join(" · ")}</small></button>)}</div>}
 <button type="submit" className="qprimary" disabled={!normalized} style={{minHeight:44}}>INVIO → {picked?"USA MODELLO SELEZIONATO":"CONTINUA"}</button>{visibleMatches.length>0&&<button type="button" disabled={!normalized} onClick={()=>{Picked("");Stage(1)}}>SCEGLI UN ALTRO MODELLO</button>}</form>}
 </div>:<>
 <div className="qbar" style={{gap:6,marginBottom:10}}><button type="button" onClick={()=>Stage(0)}>← NOME / CATEGORIA</button><button type="button" className={!all?"qprimary":""} onClick={()=>{All(false);Limit(30)}}>ABITUALI ({habitual.length})</button><button type="button" className={all?"qprimary":""} onClick={()=>{All(true);Limit(30)}}>TUTTO IL CATALOGO</button><button type="button" onClick={()=>choose(null)} style={{marginLeft:"auto"}}>INSERISCI MANUALMENTE</button></div>
 {category==="ALTRO"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(115px,1fr))",gap:5,marginBottom:8}}>{QUICK_GROUPS.slice(1).map(([label,types])=><button type="button" key={label} className={types.includes(type)?"qprimary":""} onClick={()=>{Brand("");Series("");Term("");changeType(types.includes(type)?"":label==="ALTRI"?"Dispositivo libero":types[0])}} style={{minHeight:38,fontSize:12}}>{label}</button>)}</div>}
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:7,marginBottom:8}}>{select("MARCA",brand,brands,changeBrand)}{(category==="INTERRUTTORI"||seriesOptions.length>0)&&select("SERIE",series,seriesOptions,changeSeries)}{select("TIPO",type,distinct([...TYPES.filter(allowed),type]),changeType)}{(category==="INTERRUTTORI"||polesOptions.length>0)&&type!=="Morsettiera"&&select("POLI",poles,polesOptions,v=>{Poles(v);Limit(30)},v=>/^\d$/.test(v)?v+"P":v)}{(category==="INTERRUTTORI"||AUX_CURRENT.includes(type))&&select("CORRENTE In (A)",amp,amps,v=>{Amp(v);Limit(30)},v=>v+" A")}</div>
 {category==="INTERRUTTORI"&&brand==="SCHNEIDER ELECTRIC"&&<div className="qbar" style={{gap:5,margin:"0 0 8px"}}>{["C40","RESI9","C60"].map(v=><button type="button" className={series===v?"qprimary":""} key={v} onClick={()=>changeSeries(series===v?"":v)}>{v}</button>)}</div>}
 <input ref={search} style={inputStyle} value={term} onChange={e=>{Term(e.target.value);Limit(30)}} placeholder="Ricerca codice o descrizione (facoltativa)" aria-label="Cerca dispositivo"/>
 <div style={{fontSize:12,color:"#526477",margin:"8px 0"}}>{status} · {filtered.length} corrispondenze</div>
 {suggestions.length>0&&<div style={{display:"grid",gap:5,marginBottom:13}}><b style={{color:"#215c43",fontSize:13}}>GIÀ USATI CON NOME SIMILE</b>{suggestions.map(card)}</div>}
 <div style={{display:"grid",gap:5}}>{list.slice(0,limit).map(card)}{!filtered.length&&<p style={{fontSize:13,margin:"10px 0"}}>Nessuna corrispondenza con i filtri selezionati. Prova il catalogo completo o cambia serie / corrente.</p>}{list.length>limit&&<button type="button" onClick={()=>Limit(n=>n+30)}>MOSTRA ALTRI {Math.min(30,list.length-limit)}</button>}</div>
 <small style={{display:"block",marginTop:10,color:"#526477"}}>Il modello selezionato apre la scheda da verificare. L’alimentazione resta quella del quadro corrente; la sezione del cavo non viene copiata.</small>
 </>}
 </dialog>
}

function GuidedDevice({initial,board,boards,catalog,imported,memory,onSave,onCancel,onDelete,onCopy,onFinish,renderSheet}){
 const [d,D]=useState(()=>({...initial})),[term,Term]=useState(""),[vt,VT]=useState(""),[error,ErrorMsg]=useState(""),[verified,Verified]=useState(!!initial.vigiVerified)
 const composite=d.type===COMPOSITE,mtType=["Magnetotermico","Magnetotermico differenziale",COMPOSITE].includes(d.type),diffType=["Differenziale","Magnetotermico differenziale",COMPOSITE].includes(d.type),electrical=MAIN_TYPES.includes(d.type)
 const set=(k,v)=>{if(["model","vigiModel","vigiAmp","ma","rcd"].includes(k))Verified(false);D(old=>({...old,[k]:v,...(k==="terminalQty"&&String(old.terminalQty||1)!==String(v)?{w:""}:{})}))}
 const resetField=(k,v)=>{Verified(false);D(old=>({...old,...(k==="producer"&&["Orologio digitale","Orologio analogico"].includes(old.type)?{series:"",poles:"",amp:"",curve:"",breaking:"",ma:"",rcd:""}:{}),[k]:v,model:"",photo:"",articleDescription:"",w:"",mt:"",vigiModel:"",vigiPhoto:"",vigi:"",vigiDescription:"",vigiAmp:"",...Object.fromEntries(AUX_KEYS.map(k=>[k,""])),...(old.type==="Morsettiera"?{terminalQty:old.terminalQty||"1"}:{})}))}
 const types=TYPES.filter(t=>t!=="Blocco Vigi"),base=catalog.filter(a=>a.type===(composite?"Magnetotermico":d.type))
 const filters=[["brand","producer"],["series","series"],...(electrical?[["poles","poles"],["amp","amp"],["curve","curve"],["ka","breaking"],...(!composite?[["ma","ma"],["diff","rcd"]]:[])]:[])]
 const match=(a,skip)=>filters.every(([k,f])=>k===skip||!d[f]||d[f]==="MISTO"||String(a[k]||"")===String(d[f]))
 const options=k=>[...new Set(base.filter(a=>match(a,k)).map(a=>a[k]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}))
 const found=base.filter(a=>match(a)&&wordsMatch(a,term)),raw=term.trim()?catalog.filter(a=>wordsMatch(a,term)&&!found.includes(a)).slice(0,12):[]
 const product=code=>{const key=codeKey(code),a=imported.find(x=>codeKey(x.codice)===key),b=catalog.find(x=>codeKey(x.codice)===key);return a||b?{...b,...a,url:a?.url||b?.url}:undefined}
 const saved=code=>memory[codeKey(code)]||{}
 const moduleValue=a=>(a.verifiedClock?a.modules:"")||saved(a.codice).modules||a.modules||product(a.codice)?.moduli||({"SNRA9P54610":1,"SNRA9P54616":1}[upper(a.codice)])||""
 const showPhoto=(code,custom)=>({...product(code),code,photo:custom||saved(code).photo||product(code)?.foto||""})
 function choose(a){Verified(false);const m=saved(a.codice),w=d.type==="Morsettiera"?"":moduleValue(a);D(old=>({...old,...auxConfig(m,old.type),...(old.type==="Morsettiera"?{terminalQty:old.terminalQty||"1"}:{}),model:a.codice,photo:m.photo||"",articleDescription:a.descrizione,producer:a.brand||old.producer,poles:m.poles||a.poles||old.poles,amp:m.amp||a.amp||old.amp,curve:m.curve||a.curve||old.curve,breaking:m.breaking||a.ka||old.breaking,series:m.series||a.series||old.series,cable:old.cable||"",...(composite?{mt:w,vigiModel:"",vigi:"",vigiAmp:"",vigiDescription:""}:{w,ma:m.ma||a.ma||old.ma,rcd:m.rcd||a.diff||old.rcd}),...(!MAIN_TYPES.includes(old.type)?{curve:"",breaking:"",ma:"",rcd:"",...(old.type==="Scaricatore"||old.type==="Morsettiera"?{amp:""}:{})}:{})}));Term("")}
 const family=v=>upper(v).match(/IC40|IC60|C120|RESI9/)?.[0]||""
 const vigis=composite?catalog.filter(a=>a.type==="Blocco Vigi"&&(!d.producer||a.brand===d.producer)&&(!d.poles||a.poles===d.poles)&&(!d.amp||!a.amp||Number(a.amp)>=Number(d.amp))&&(!family(d.series)||family(a.series)===family(d.series))&&(!d.ma||a.ma===d.ma)&&(!d.rcd||a.diff===d.rcd)&&wordsMatch(a,vt)):[] 
 function chooseVigi(a){Verified(false);const m=saved(a.codice);D(old=>({...old,vigiModel:a.codice,vigiDescription:a.descrizione,vigi:moduleValue(a),vigiPhoto:m.photo||"",vigiAmp:m.amp||a.amp||"",ma:m.ma||a.ma||old.ma,rcd:m.rcd||a.diff||old.rcd}));VT("")}

 const ctl={width:"100%",minWidth:0,boxSizing:"border-box",fontSize:12,padding:"7px 4px",background:"white",border:"1px solid #bdc9d5",borderRadius:4}
 const inp=(k,placeholder="")=><input aria-label={k} style={ctl} value={d[k]??""} onChange={e=>set(k,upper(e.target.value))} placeholder={placeholder}/>
 const sel=(k,values,fmt=v=>v,reset=true)=><select aria-label={k} style={ctl} value={d[k]||""} onChange={e=>reset?resetField(k,e.target.value):set(k,e.target.value)}><option value="">Scegli</option>{[...new Set([...values,d[k]].filter(Boolean).map(String))].map(v=><option key={v} value={v}>{fmt(v)}</option>)}</select>
 const n=["1","1P+N","2"].includes(String(d.poles))?2:String(d.poles)==="3"?3:["3P+N","4"].includes(String(d.poles))?4:0
 const cables=n?[...["1","1,5","2,5","4","6","10","16","25","35","50","70","95","120","150","185","240","300"].map(v=>n+"x"+v),...(n===4?["1x16+3x25","1x16+3x35","1x25+3x50","1x35+3x70","1x50+3x95","1x70+3x120","1x95+3x150","1x95+3x185","1x120+3x240"]:[])]:[]
 function save(action){
  ErrorMsg("")
  if(action==="finish"&&!initial.id&&!d.name?.trim()&&!d.model&&!d.poles&&!d.amp&&!d.cable&&!d.w&&!d.mt){const err=onFinish();if(err!==true)ErrorMsg(err||"Controlla i dati quadro.");return}
  if(!d.name?.trim()||!d.feed){ErrorMsg("Inserisci nome e alimentazione.");return}if(initial._copyFrom&&upper(d.name).trim()===upper(board.devices.find(a=>a.id===initial._copyFrom)?.name||"").trim()){ErrorMsg("Inserisci un nome diverso dall’interruttore originale.");return}
  if(composite&&(!d.model||!d.vigiModel||codeKey(d.model)===codeKey(d.vigiModel))){ErrorMsg("Seleziona entrambi i codici distinti: magnetotermico e blocco Vigi.");return}
  if(composite&&!verified){ErrorMsg("Conferma la compatibilità MT + Vigi sulla scheda tecnica.");return}
  const result=onSave({...d,vigiVerified:composite&&verified},action);if(result!==true)ErrorMsg(result||"Controlla i dati.")
 }
 const cells={
 "DESCRIZIONE":inp("name","ES. GENERALE"),
 "ALIMENTATO DA":<select style={ctl} value={d.feed||""} onChange={e=>set("feed",e.target.value)}><option value="">SCEGLI</option><option value="rete">ENEL</option>{boards.map(b=><option key={b.id} value={"board:"+b.id}>QUADRO: {boardLabel(b)}</option>)}{board.devices.filter(a=>a.id!==d.id&&validFeed(board.devices,d.id,a.id)).map(a=><option key={a.id} value={a.id}>{a.name||a.type}</option>)}</select>,
 "TIPO":<select style={ctl} value={d.type} onChange={e=>{Verified(false);D(old=>({...old,type:e.target.value,model:"",photo:"",vigiModel:"",vigiPhoto:"",w:"",mt:"",vigi:"",amp:"",poles:"",curve:"",breaking:"",ma:"",rcd:"",series:"",vigiAmp:"",articleDescription:"",vigiDescription:"",...Object.fromEntries(AUX_KEYS.map(k=>[k,""])),...(e.target.value==="Morsettiera"?{terminalQty:"1"}:{})}));Term("");VT("")}}>{types.map(t=><option key={t}>{t}</option>)}{d.type==="Blocco Vigi"&&<option>Blocco Vigi</option>}</select>,
 "MARCA":sel("producer",[...options("brand"),...BRANDS]),
 "CODICE ARTICOLO / MT":inp("model","Codice"),
 "RICERCA ARTICOLO":<div><input value={term} onChange={e=>Term(e.target.value)} placeholder="Codice / descrizione" style={ctl}/><button type="button" style={{fontSize:11,padding:4,marginTop:4}} onClick={()=>{Verified(false);D(old=>({...old,producer:"",poles:"",amp:"",curve:"",breaking:"",series:"",ma:"",rcd:"",model:"",photo:"",w:"",mt:"",vigiModel:"",vigi:"",vigiPhoto:"",articleDescription:"",vigiDescription:"",vigiAmp:""}))}}>AZZERA FILTRI</button><small style={{display:"block"}}>{found.length} corrispondenze · {catalog.length} articoli</small><div style={{maxHeight:155,overflowY:"auto"}}>{found.slice(0,25).map(a=><button type="button" key={a.codice} style={{display:"block",width:"100%",fontSize:11,textAlign:"left",whiteSpace:"normal",margin:"3px 0",padding:4}} onClick={()=>choose(a)}><b>{a.codice}</b><br/>{a.descrizione}{moduleValue(a)?" · "+moduleValue(a)+" M":""}</button>)}{!found.length&&<small>Modifica i filtri o inserisci il codice manualmente.</small>}{raw.length>0&&<details><summary>Altri risultati</summary>{raw.map(a=><button type="button" key={a.codice} onClick={()=>{if(a.type===(composite?"Magnetotermico":d.type))choose(a);else ErrorMsg("Il tipo articolo non coincide.")}} style={{width:"100%",textAlign:"left",fontSize:11}}>{a.codice} · {a.descrizione}</button>)}</details>}</div></div>,
 "FOTO PRODOTTO":d.model?<><small>{d.articleDescription}</small><ProductPhoto key={d.model} item={showPhoto(d.model,d.photo)} onPhoto={v=>set("photo",v)}/></>:<small>Seleziona articolo</small>,
 "LINEA (mm²)":<><input aria-label="Linea" list="sheet-lines" value={d.cable||""} onChange={e=>set("cable",upper(e.target.value))} placeholder="Scegli o digita" style={ctl}/><datalist id="sheet-lines">{cables.map(c=><option key={c} value={c}/>)}</datalist>{cables.length>0&&<select aria-label="Suggerimenti linea" style={{...ctl,marginTop:3}} value={cables.includes(d.cable)?d.cable:""} onChange={e=>{if(e.target.value)set("cable",e.target.value)}}><option value="">Suggerimenti senza PE</option>{cables.map(c=><option key={c}>{c}</option>)}</select>}</>,
 "MODULI TOTALI":composite?<b>{(Number(d.mt)||0)+(Number(d.vigi)||0)} M</b>:d.type==="Morsettiera"?<div>{inp("w","Spazio DIN totale (moduli interi)")}<small>Indica lo spazio riservato a tutto il gruppo, arrotondato per eccesso al modulo DIN.</small></div>:inp("w","Moduli DIN"),
 "AZIONI":<div style={{display:"flex",gap:3,flexWrap:"wrap",justifyContent:"center"}}>{initial.id&&<><button type="button" onClick={()=>save("stay")}>SALVA</button><button type="button" onClick={()=>onCopy(d)}>COPIA</button><button type="button" onClick={()=>onDelete(initial.id)}>ELIMINA</button></>}{!initial.id&&<button type="button" onClick={()=>save("stay")}>SALVA</button>}<button type="button" onClick={onCancel}>ANNULLA</button></div>
 }
 if(electrical){cells["POLI"]=sel("poles",options("poles").length?options("poles"):["1","1P+N","2","3","3P+N","4"],poleLabel);cells["CORRENTE In (A)"]=sel("amp",options("amp").length?options("amp"):["6","10","16","20","25","32","40","63","80","100","125"],v=>v+" A")}
 if(AUX_CURRENT.includes(d.type))cells["CORRENTE In (A)"]=inp("amp","Corrente indicata in scheda tecnica")
 if(d.type==="Contattore"||d.type==="Scaricatore")cells["POLI"]=inp("poles","Configurazione / poli")
 for(const [k,label,placeholder] of AUX_FIELDS[d.type]||[]){cells[label]=k==="terminalQty"?<input aria-label={label} type="number" min="1" step="1" style={ctl} value={d[k]??"1"} onChange={e=>set(k,e.target.value)}/>:inp(k,placeholder)}
 if(d.type==="Morsettiera")delete cells["LINEA (mm²)"]
 if(mtType){cells["CURVA"]=sel("curve",options("curve").length?options("curve"):["B","C","D"]);cells["POTERE INT. (kA)"]=sel("breaking",options("ka").length?options("ka"):["4,5","6","10","15"])}
 if(diffType){cells["SENSIBILITÀ (mA)"]=sel("ma",composite?["30","100","300"]:options("ma").length?options("ma"):["30","100","300"],v=>v,!composite);cells["TIPO DIFFERENZIALE"]=sel("rcd",composite?["AC","A","F","B","A SI","F SI"]:options("diff").length?options("diff"):["AC","A","F","B"],v=>v,!composite)}
 if(options("series").length||d.series)cells["SERIE"]=sel("series",options("series"))
 if(composite){cells["CODICE BLOCCO VIGI"]=inp("vigiModel","Codice Vigi");cells["In BLOCCO VIGI (A)"]=inp("vigiAmp","Ampere");cells["MODULI MT"]=inp("mt","Moduli MT");cells["MODULI VIGI"]=inp("vigi","Moduli Vigi");cells["RICERCA VIGI"]=<><input value={vt} onChange={e=>VT(e.target.value)} placeholder="Cerca blocco Vigi" style={ctl}/><div style={{maxHeight:155,overflowY:"auto"}}>{vigis.slice(0,25).map(a=><button type="button" key={a.codice} style={{display:"block",width:"100%",textAlign:"left",fontSize:11,whiteSpace:"normal",padding:4}} onClick={()=>chooseVigi(a)}>{a.codice} · {a.descrizione}</button>)}</div></>;cells["FOTO VIGI"]=d.vigiModel?<ProductPhoto key={d.vigiModel} item={showPhoto(d.vigiModel,d.vigiPhoto)} onPhoto={v=>set("vigiPhoto",v)}/>:null;cells["COMPATIBILITÀ MT/VIGI"]=<label style={{fontSize:11}}><input type="checkbox" checked={verified} onChange={e=>Verified(e.target.checked)}/> Verificata sulle schede tecniche</label>}
 return renderSheet({draft:d,cells,save,error,dirty:JSON.stringify(d)!==JSON.stringify(initial)||verified!==!!initial.vigiVerified})
}


// Archivio privato dei quadri. La cache locale originale non viene cancellata.
const CLOUD_TABLE="quadri_cloud"
const cloudKey=id=>NEWKEY+".cloud."+id
const blankQuadri=()=>({boards:[],id:null,archive:[],articleMemory:{},reset20261213:true,reset20261213v18:true})
const validBoard=b=>!!b&&typeof b.id==="string"&&Array.isArray(b.devices)&&Number.isInteger(b.rows)&&Number.isInteger(b.cols)
function canonicalBoard(value){return JSON.stringify(value,(k,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v)}
function boardHash(b){
 if(!b)return null
 const s=canonicalBoard(b);let a=2166136261,c=5381
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);c=Math.imul(c,33)^s.charCodeAt(i)}
 return s.length+":"+ (a>>>0)+":"+(c>>>0)
}
const rowMeta=r=>({revision:r.revision,deleted:!!r.is_deleted,hash:r.is_deleted?null:boardHash(r.payload)})
function copyCloudBoard(b,reason="COPIA CONFLITTO"){return {...b,id:uid(),name:(b.name||"QUADRO DA COMPILARE")+" · "+reason}}
function readQuadriCache(userId){
 if(!userId)return {store:load(),base:{},imported:{}}
 try{
   const x=JSON.parse(localStorage.getItem(cloudKey(userId)))
   if(x&&Array.isArray(x.store?.boards)&&x.store.boards.every(validBoard))return {store:{...blankQuadri(),...x.store},base:x.base||{},imported:x.imported||{}}
 }catch{}
 return {store:blankQuadri(),base:{},imported:{}}
}
// Pianifica le modifiche con confronto fra ultima revisione nota, cache e cloud.
// Un conflitto mantiene entrambi i quadri; una cancellazione remota non risuscita un vecchio dispositivo.
function reconcileQuadri(local,base,remote,activeId){
 const boards=new Map(local.boards.map(b=>[b.id,b])),nextBase={...base},jobs=[],notices=[]
 let deferred=false
 let active=local.id
 const server=new Map(remote.map(r=>[r.board_id,r]))
 const ids=new Set([...boards.keys(),...Object.keys(base),...server.keys()])
 function applyRemote(id,row){
   if(row.is_deleted){boards.delete(id);if(active===id)active=null}
   else boards.set(id,row.payload)
   nextBase[id]=rowMeta(row)
 }
 function keepCopy(b){const copy=copyCloudBoard(b);boards.set(copy.id,copy);if(active===b.id)active=copy.id;return copy}
 for(const id of ids){
   const b=boards.get(id),known=base[id],row=server.get(id),hash=boardHash(b)
   if(!row){
     if(b)jobs.push({id,payload:b,hash})
     else delete nextBase[id]
     continue
   }
   const remoteMeta=rowMeta(row)
   const remoteHash=remoteMeta.hash
   if(hash===remoteHash){nextBase[id]=remoteMeta;continue}
   if(!known){
     if(b){keepCopy(b);notices.push("Conflitto: conservata una copia locale.")}
     applyRemote(id,row)
     continue
   }
   const changed=hash!==known.hash
   const remoteChanged=row.revision!==known.revision||remoteHash!==known.hash
   if(!changed){
     // Non sostituisce un quadro aperto mentre l'utente sta compilando una colonna.
     if(id===activeId){deferred=true;continue}
     applyRemote(id,row)
   }else if(!remoteChanged&&!row.is_deleted){
     jobs.push({id,payload:b||null,hash,revision:row.revision})
   }else{
     if(b){keepCopy(b);notices.push("Conflitto: conservata una copia locale.")}
     else notices.push("Quadro modificato altrove: eliminazione non applicata.")
     applyRemote(id,row)
   }
 }
 // Anche le copie di conflitto devono essere inserite nel cloud.
 for(const b of boards.values())if(!server.has(b.id)&&!jobs.some(j=>j.id===b.id))jobs.push({id:b.id,payload:b,hash:boardHash(b)})
 const nextBoards=[...boards.values()]
 const changed=active!==local.id||nextBoards.length!==local.boards.length||nextBoards.some((b,i)=>boardHash(b)!==boardHash(local.boards[i]))
 return {store:changed?{...local,boards:nextBoards,id:active}:local,base:nextBase,jobs,notices,deferred}
}
async function cloudRead(userId){
 const all=[]
 for(let offset=0;;offset+=100){
   const {data,error}=await supabase.from(CLOUD_TABLE).select("board_id,payload,revision,is_deleted").eq("owner_id",userId).order("board_id").range(offset,offset+99)
   if(error)throw error
   if((data||[]).some(r=>!r.is_deleted&&(!validBoard(r.payload)||r.payload.id!==r.board_id)))throw Error("Quadro cloud non valido: nessun dato è stato sovrascritto.")
   all.push(...(data||[]))
   if(!data||data.length<100)return all
 }
}
async function cloudWrite(userId,job){
 const row={payload:job.payload,is_deleted:job.payload===null,updated_at:new Date().toISOString()}
 const selection="board_id,payload,revision,is_deleted"
 if(job.revision===undefined){
   const {data,error}=await supabase.from(CLOUD_TABLE).insert({...row,owner_id:userId,board_id:job.id,revision:1}).select(selection).maybeSingle()
   if(error?.code==="23505")return null
   if(error)throw error
   return data
 }
 const {data,error}=await supabase.from(CLOUD_TABLE).update({...row,revision:job.revision+1}).eq("owner_id",userId).eq("board_id",job.id).eq("revision",job.revision).select(selection).maybeSingle()
 if(error)throw error
 return data
}
function useQuadriStore(userId,page){
 const boot=useRef(null)
 if(!boot.current)boot.current=readQuadriCache(userId)
 const [store,setReactStore]=useState(boot.current.store)
 const live=useRef(store),base=useRef(boot.current.base),imported=useRef(boot.current.imported)
 const [status,Status]=useState(userId?"Connessione al cloud…":"Solo su questo dispositivo")
 const [storageError,StorageError]=useState("")
 const [busy,Busy]=useState(false),[notice,Notice]=useState("")
 const [importable,Importable]=useState(()=>userId?load().boards.filter(b=>validBoard(b)&&imported.current[b.id]!==boardHash(b)).length:0)
 const busyRef=useRef(false),mounted=useRef(false),pageRef=useRef(page)
 pageRef.current=page
 const persist=React.useCallback(()=>{
   try{
     if(userId)localStorage.setItem(cloudKey(userId),JSON.stringify({store:live.current,base:base.current,imported:imported.current}))
     else localStorage.setItem(NEWKEY,JSON.stringify(live.current))
     StorageError("")
   }catch{StorageError("Memoria locale piena o non disponibile. Non chiudere la pagina prima della sincronizzazione.")}
 },[userId])
 const setStore=React.useCallback(next=>{
   const value=typeof next==="function"?next(live.current):next
   if(value===live.current)return
   live.current=value;setReactStore(value);persist()
 },[persist])
 const sync=React.useCallback(async()=>{
   if(!userId||busyRef.current||!mounted.current)return
   busyRef.current=true;Busy(true);Status("Sincronizzazione…")
   try{
     const remote=await cloudRead(userId)
     if(!mounted.current)return
     const before=live.current
     const plan=reconcileQuadri(before,base.current,remote,pageRef.current==="board"?before.id:null)
     base.current=plan.base
     if(plan.store!==before)setStore(plan.store);else persist()
     if(plan.notices.length)Notice([...new Set(plan.notices)].join(" "))
     let pending=false
     for(const job of plan.jobs){
       if(!mounted.current)return
       const current=live.current.boards.find(b=>b.id===job.id)
       if(boardHash(current)!==job.hash){pending=true;continue}
       const saved=await cloudWrite(userId,job)
       if(!mounted.current)return
       if(saved){base.current={...base.current,[job.id]:rowMeta(saved)};persist()}
       else pending=true
     }
     if(plan.jobs.length&&live.current.boards.some(b=>base.current[b.id]?.hash!==boardHash(b)))pending=true
     const pendingDeletion=Object.keys(base.current).some(id=>!base.current[id].deleted&&!live.current.boards.some(b=>b.id===id))
     Status(pending||pendingDeletion?"Sincronizzazione in attesa · nuovo tentativo automatico":plan.deferred?"Modifica disponibile nel cloud · torna all’elenco per aggiornarla":"Cloud aggiornato · "+live.current.boards.length+" quadri")
   }catch(e){if(mounted.current)Status("Cloud non disponibile · modifiche conservate sul dispositivo ("+(e?.message||"riprova")+")")}
   finally{busyRef.current=false;if(mounted.current)Busy(false)}
 },[userId,setStore,persist])
 useEffect(()=>{
   mounted.current=true
   if(!userId){persist();return()=>{mounted.current=false}}
   sync()
   const timer=setInterval(sync,20000)
   window.addEventListener("focus",sync);window.addEventListener("online",sync)
   return()=>{mounted.current=false;clearInterval(timer);window.removeEventListener("focus",sync);window.removeEventListener("online",sync)}
 },[userId,sync,persist])
 useEffect(()=>{
   if(!userId)return
   const timer=setTimeout(sync,650)
   return()=>clearTimeout(timer)
 },[userId,store.boards,page,sync])
 function importLocal(){
   const source=load().boards.filter(b=>validBoard(b)&&imported.current[b.id]!==boardHash(b))
   if(!source.length){Importable(0);return}
   if(!window.confirm("Importare "+source.length+" quadri di questo dispositivo nel tuo archivio cloud? Gli originali rimangono salvati."))return
   let added=0
   const boards=[...live.current.boards]
   for(const b of source){
     const hash=boardHash(b),existing=boards.find(x=>x.id===b.id)
     if(!existing){boards.push(b);added++}
     else if(boardHash(existing)!==hash){boards.push(copyCloudBoard(b,"COPIA IMPORTATA"));added++}
     imported.current[b.id]=hash
   }
   setStore(s=>({...s,boards}));persist();Importable(0)
   Notice(added+" quadri importati · gli originali sono rimasti intatti.")
   sync()
 }
 return {store,setStore,status,storageError,busy,notice,importable,importLocal,sync}
}
function QuadriAccess({session,cloud,page}){
 const [open,Open]=useState(false),[email,Email]=useState(""),[password,Password]=useState(""),[message,Message]=useState(""),[working,Working]=useState(false)
 async function enter(mode){
   if(!email.trim()){Message("Inserisci la tua email.");return}
   if(mode==="password"&&!password){Message("Inserisci la password del tuo account.");return}
   Working(true);Message("")
   try{
     const result=mode==="password"?await supabase.auth.signInWithPassword({email:email.trim(),password}):await supabase.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+"/quadri"}})
     if(result.error)throw result.error
     Password("");if(mode==="link")Message("Controlla la tua email e apri il collegamento sullo stesso dispositivo.")
   }catch(e){Message("Accesso non riuscito: "+(e?.message||"riprova"))}
   finally{Working(false)}
 }
 async function exit(){
   if(cloud.busy){Message("Attendi il completamento della sincronizzazione.");return}
   if(!window.confirm("Disconnettere solo questo dispositivo? Gli altri dispositivi resteranno collegati."))return
   Working(true);try{const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error}catch(e){Message(e?.message||"Disconnessione non riuscita")}finally{Working(false)}
 }
 return <section style={{border:"1px solid #b5c5d3",background:"white",borderRadius:8,padding:10,margin:"8px 0"}}>
   {session?<><div className="qbar" style={{margin:0}}><b style={{flex:1}}>☁ {cloud.status}</b><button type="button" disabled={cloud.busy} onClick={cloud.sync}>Aggiorna</button>{page!=="board"&&<button type="button" disabled={working||cloud.busy} onClick={exit}>Disconnetti</button>}</div>{page!=="board"&&<small>Account: {session.user.email||"collegato"}</small>}{cloud.importable>0&&page!=="board"&&<div className="qbar"><button className="qprimary" type="button" disabled={cloud.busy} onClick={cloud.importLocal}>IMPORTA {cloud.importable} QUADRI DA QUESTO DISPOSITIVO</button></div>}</>:<><div className="qbar" style={{margin:0}}><b style={{flex:1}}>Quadri locali · non sincronizzati</b>{page!=="board"&&<button className="qprimary" type="button" onClick={()=>Open(!open)}>{open?"Chiudi":"Accedi al cloud"}</button>}</div>{open&&page!=="board"&&<form onSubmit={e=>{e.preventDefault();enter("password")}}><div className="qfields"><label>Email account<input type="email" autoComplete="email" value={email} onChange={e=>Email(e.target.value)}/></label><label>Password account<input type="password" autoComplete="current-password" value={password} onChange={e=>Password(e.target.value)}/></label></div><div className="qbar"><button type="submit" className="qprimary" disabled={working}>Accedi</button><button type="button" disabled={working} onClick={()=>enter("link")}>Accedi tramite email</button></div><small>Usa lo stesso account su tutti i dispositivi. Dopo l'accesso potrai importare i quadri locali.</small></form>}</>}
   {message&&<p role="status">{message}</p>}{cloud.notice&&<p role="status">{cloud.notice}</p>}{cloud.storageError&&<p role="alert" style={{color:"#a12c2c"}}>{cloud.storageError}</p>}
 </section>
}
export default function QuadriStudio(){
 const [session,Session]=useState(undefined)
 useEffect(()=>{
   let active=true
   supabase.auth.getSession().then(({data})=>{if(active)Session(data?.session||null)}).catch(()=>{if(active)Session(null)})
   const {data}=supabase.auth.onAuthStateChange((_event,next)=>{if(active)Session(next||null)})
   return()=>{active=false;data.subscription.unsubscribe()}
 },[])
 if(session===undefined)return <div className="qstudio">Caricamento quadri…</div>
 return <QuadriWorkspace key={session?.user.id||"local"} session={session}/>
}

function QuadriWorkspace({session}){
 const [page,P]=useState("home")
 const [selectedBoards,SelectBoards]=useState([])
 const cloud=useQuadriStore(session?.user.id,page),{store,setStore}=cloud
 const [tab,T]=useState("front"),[rows,R]=useState(3),[cols,C]=useState(18),[mode,Mode]=useState(""),[pole,Pole]=useState(0),[choice,Choice]=useState(null),[width,W]=useState(2),[mt,MT]=useState(2),[vigi,V]=useState(2),[query,Q]=useState(""),[active,A]=useState(null),[draft,D]=useState(null),[msg,Msg]=useState(""),[undo,U]=useState([]),[hover,H]=useState(null),[queue,Queue]=useState([]),[rowChoices,RC]=useState({}),[lastRow,LR]=useState(0),[quantities,Qty]=useState({}),[newName,NN]=useState(""),[clientName,CN]=useState(""),[clientId,CI]=useState(""),[siteName,SN]=useState(""),[newFeed,NewFeed]=useState(""),[createFromList,CreateFromList]=useState(false),[clients,Clients]=useState([]),[sites,Sites]=useState([]),[clientError,CE]=useState(""),[sheet,Sheet]=useState([]),[articleSearch,AS]=useState(""),[articles,Articles]=useState([]),[articleRow,AR]=useState(null),[articleError,AE]=useState(""),[existingQuery,EQ]=useState(""),[brand,Brand]=useState(""),[mainId,MainId]=useState(""),[catalog,Catalog]=useState([]),[catalogState,CatalogState]=useState(""),[catalogRetry,RetryCatalog]=useState(0),[localCatalog,LocalCatalog]=useState([]),[filterRow,FilterRow]=useState(null),[filters,Filters]=useState({})
 const [guided,Guided]=useState(null),[quick,Quick]=useState(null),[detailsOpen,DetailsOpen]=useState(false)
 const drag=useRef(null), q=store.boards.find(b=>b.id===store.id), ds=q?.devices||[]
 useEffect(()=>{if(page!=="create"&&page!=="board"&&page!=="photo")return;let live=true;async function read(){let all=[];for(let offset=0;;offset+=500){const {data,error}=await supabase.from("clienti").select("id,nome").order("nome").range(offset,offset+499);if(!live)return;if(error){CE("ANAGRAFICHE NON DISPONIBILI: "+error.message);return}all.push(...(data||[]));if(!data||data.length<500)break}Clients(all);CE("")}read().catch(()=>{if(live)CE("ANAGRAFICHE NON DISPONIBILI")});return()=>{live=false}},[page])
 useEffect(()=>{Sites([]);if(!clientId)return;let live=true;supabase.from("cantieri").select("id,nome").eq("cliente_id",clientId).order("nome").then(({data,error})=>{if(live){Sites(data||[]);if(error)CE("CANTIERI NON DISPONIBILI")}});return()=>{live=false}},[clientId])

 useEffect(()=>{if(tab!=="data"&&page!=="board")return;let live=true;function receive(e){if(e.source!==window||e.origin!==window.location.origin||e.data?.source!=="220v-extension")return;const m=e.data;if(m.kind==="ready"&&Array.isArray(m.rows)&&live)LocalCatalog(m.rows.filter(r=>Array.isArray(r)&&r[5]&&r[4]).map(r=>technical({codice:String(r[5]),descrizione:String(r[4]),produttore:String(r[1]||""),tipologia:String(r[2]||""),family:String(r[3]||"")})))}window.addEventListener("message",receive);const hello=()=>window.postMessage({source:"220v-archivio",kind:"hello"},window.location.origin);hello();const timer=setTimeout(hello,1000);return()=>{live=false;clearTimeout(timer);window.removeEventListener("message",receive)}},[page,tab])
 useEffect(()=>{if(page!=="board"&&page!=="photo")return;let live=true;async function readAll(table,fields,order){const out=[];for(let i=0;i<200;i++){const {data,error}=await supabase.from(table).select(fields).order(order).range(i*500,i*500+499);if(error)throw Error(table+": "+error.message);out.push(...(data||[]));if(!live||!data||data.length<500)return out}return out}async function read(){CatalogState("CARICAMENTO ARCHIVIO MATERIALI…");const sources=[["articoli_prezzi","codice,descrizione,produttore","codice"],["articoli_preferiti","id,codice,descrizione","id"],["bolle_righe","id,bolla_id,codice,descrizione","id"],["materiali_bollettino","id,codice,descrizione","id"],["bolle_acquisto","id,tipo,descrizione_ricerca","id"]];const res=await Promise.allSettled(sources.map(([t,f,o])=>readAll(t,f,o)));if(!live)return;const provenance=new Map(),rows=i=>res[i]?.status==="fulfilled"?res[i].value:[],headers=new Map(rows(4).map(b=>[String(b.id),b]));const mark=(a,fn)=>{if(!a.codice)return;const k=codeKey(a.codice),p=provenance.get(k)||{usageCount:0};fn(p);provenance.set(k,p)};for(const a of rows(1))mark(a,p=>p.preferred=true);for(const a of rows(3))mark(a,p=>p.usageCount++);for(const a of rows(2)){const h=headers.get(String(a.bolla_id));if(h?.tipo==="carrello"&&!/^\[220V:(CLIENTE|IMPORTAZIONE|IMPORTATA)\] /.test(String(h.descrizione_ricerca||"")))mark(a,p=>p.fixedCart=true);else if(h&&["bolla","acquisto"].includes(h.tipo))mark(a,p=>p.usageCount++)}const map=new Map();for(const result of res.slice(0,4).reverse())if(result.status==="fulfilled")for(const a of result.value)if(a.codice&&a.descrizione){const key=codeKey(a.codice),old=map.get(key);if(!old||String(a.descrizione).length>=String(old.descrizione).length||a.produttore)map.set(key,{...old,...a,produttore:a.produttore||old?.produttore||""})}Catalog([...map.values()].map(a=>technical({...a,...provenance.get(codeKey(a.codice))})));const errors=res.filter(x=>x.status==="rejected").length;CatalogState(map.size?map.size+" ARTICOLI DAL DATABASE"+(errors?" · "+errors+" FONTI NON DISPONIBILI":""):errors?"ARCHIVIO DATABASE VUOTO O NON DISPONIBILE":"NESSUN ARTICOLO NEL DATABASE");}read().catch(()=>{if(live)CatalogState("ARCHIVIO NON DISPONIBILE")});return()=>{live=false}},[page,tab,catalogRetry])
 const imported=useCatalog()
 const parsedImported=React.useMemo(()=>imported.map(a=>({...technical({...a,tipologia:a.tipo}),modules:a.moduli?String(a.moduli):technical(a).modules})),[imported])
 const mergedCatalog=React.useMemo(()=>{const map=new Map();for(const a of [...THEBEN_CLOCKS,...catalog,...localCatalog,...parsedImported]){const k=codeKey(a.codice),old=map.get(k)||{};map.set(k,{...old,...Object.fromEntries(Object.entries(a).filter(([k,v])=>v!==undefined&&v!==null&&v!==""))})}for(const [k,m] of Object.entries(store.articleMemory||{})){const old=map.get(k)||{codice:k,descrizione:m.description||"Articolo inserito manualmente",type:m.type,brand:m.producer};map.set(k,{...old,...Object.fromEntries(Object.entries({type:m.type,brand:m.producer,poles:m.poles,amp:m.amp,curve:m.curve,ka:m.breaking,series:m.series,ma:m.ma,diff:m.rcd,modules:m.modules}).filter(([k,v])=>v!==undefined&&v!==null&&v!==""))})}for(const a of THEBEN_CLOCKS){const k=codeKey(a.codice),old=map.get(k)||{};map.set(k,{...old,...a})}return [...map.values()]},[catalog,localCatalog,parsedImported,store.articleMemory])
 useEffect(()=>{AE("");Articles([]);const term=articleSearch.trim();if(tab!=="data"||term.length<1)return;const matching=mergedCatalog.filter(a=>wordsMatch(a,term)).sort((a,b)=>Number(codeKey(b.codice)===codeKey(term))-Number(codeKey(a.codice)===codeKey(term))||Number(codeKey(b.codice).startsWith(codeKey(term)))-Number(codeKey(a.codice).startsWith(codeKey(term))));Articles(matching.slice(0,40));if(matching.length||term.length<2)return;let live=true;const timer=setTimeout(async()=>{try{const query=term.replace(/[%_,()]/g," ");const res=await Promise.allSettled([["articoli_prezzi","codice,descrizione,produttore"],["articoli_preferiti","codice,descrizione"],["bolle_righe","codice,descrizione"],["materiali_bollettino","codice,descrizione"]].flatMap(([table,fields])=>["codice","descrizione"].map(k=>supabase.from(table).select(fields).ilike(k,"%"+query+"%").limit(15))));if(!live)return;const rows=res.flatMap(x=>x.status==="fulfilled"?x.value.data||[]:[]);Articles([...new Map(rows.filter(a=>a.codice&&a.descrizione).map(a=>[codeKey(a.codice),technical(a)])).values()].slice(0,40));if(!rows.length)AE("NESSUN CODICE TROVATO NELLE FONTI DISPONIBILI")}catch(e){if(live)AE("RICERCA NON DISPONIBILE")}},250);return()=>{live=false;clearTimeout(timer)}},[articleSearch,tab,catalog,localCatalog])
 const archive=React.useMemo(()=>combinedArchive(store),[store.archive,store.boards]),by=id=>ds.find(d=>d.id===id),occ=(r,c,skip=[])=>ds.find(d=>!skip.includes(d.id)&&d.r===r&&c>=d.c&&c<d.c+d.w)
 const fits=(r,c,w,skip=[])=>!!q&&Number.isInteger(w)&&w>0&&r>=0&&r<q.rows&&c>=0&&c+w<=q.cols&&!Array.from({length:w},(_,i)=>occ(r,c+i,skip)).some(Boolean)
 const used=ds.reduce((a,d)=>a+d.w,0)
 function commit(patch){U(h=>[...h.slice(-39),store]);setStore(s=>({...s,archive:combinedArchive(s),boards:s.boards.map(b=>b.id===q.id?{...b,...patch}:b)}))}
 function reset(){Guided(null);Quick(null);DetailsOpen(false);Mode("");Pole(0);Choice(null);Q("");A(null);D(null);H(null);Queue([]);RC({});LR(0);Qty({});Sheet([]);AS("");AR(null);Msg("")}
 function home(){if(guided&&!window.confirm("Uscire senza salvare la colonna in compilazione?"))return;reset();P("home");T("front")}
 function backToBoards(){if(guided&&!window.confirm("Uscire senza salvare la colonna in compilazione?"))return;reset();EQ("");P("existing");T("front")}
 function create(){if(!newName.trim()||!clientName.trim()){Msg("INSERISCI NOME QUADRO E CLIENTE");return}if(!clientId&&matchingClientIds.length>1){Msg("CI SONO PIÙ CLIENTI CON QUESTO NOME: APRI IL GRUPPO CORRETTO DAI QUADRI ESISTENTI.");return}if(!effectiveFeed||(effectiveFeed!=="rete"&&!newCandidates.some(b=>"board:"+b.id===effectiveFeed))){Msg("SCEGLI DA DOVE È ALIMENTATO IL NUOVO QUADRO");return}const b={...empty(upper(newName.trim()),rows,cols),cliente:customerName(clientName),clienteId:effectiveClientId,cantiere:upper(siteName.trim()),brand:upper(brand),inProgress:true,initialFeed:effectiveFeed};U([]);reset();CI(effectiveClientId);setStore(s=>({...s,boards:[...s.boards,b],id:b.id}));T("schema");P("board");Quick({_key:uid(),type:"Sezionatore",producer:b.brand,feed:effectiveFeed,name:"",poles:"",model:"",w:"",cable:""})}
 function open(id){U([]);setStore(s=>({...s,id}));reset();CI(store.boards.find(b=>b.id===id)?.clienteId||"");T("schema");P("board")}
 function newSheet(group=null){if(guided&&!window.confirm("Uscire senza salvare il dispositivo in compilazione?"))return;reset();NN("");CN(group?.cliente||"");CI(group?.clienteId||"");SN(group?.cantiere||"");Brand(group?.brand||"");NewFeed("");R(3);C(18);CreateFromList(page==="existing"||page==="board");P("newChoice")}
 function changeNewClient(value){const v=upper(value),ids=[...new Set([...clients.map(c=>({cliente:c.nome,clienteId:c.id})),...store.boards].filter(b=>customerName(b.cliente)===customerName(v)&&b.clienteId).map(b=>String(b.clienteId)))];CN(v);CI(ids.length===1?ids[0]:"");SN("");NewFeed("");Msg("")}
 function deleteBoard(id){const linked=dependentBoards(store.boards,id);if(linked.length){Msg("QUADRO UTILIZZATO COME ALIMENTAZIONE. Modifica prima il collegamento di: "+linked.map(boardLabel).join(", "));return}if(!confirm("Eliminare questo quadro? Gli interruttori configurati resteranno in archivio."))return;setStore(s=>({...s,archive:combinedArchive(s),boards:s.boards.filter(b=>b.id!==id),id:s.id===id?null:s.id}));U([]);Msg("Quadro eliminato")}
 function plan(id,r,c){const d=by(id);if(!d)return null;if(d.r===r&&d.c===c)return {same:true};if(fits(r,c,d.w,[id]))return {r,c};const t=occ(r,c,[id]);if(t&&t.c===c&&t.w===d.w&&fits(r,c,d.w,[id,t.id])&&fits(d.r,d.c,t.w,[id,t.id]))return {r,c,swap:t.id};return null}
 function put(id,r,c){const p=plan(id,r,c),d=by(id);if(!p){Msg("Spazio insufficiente nella destinazione.");return}if(!p.same)commit({devices:ds.map(x=>x.id===id?{...x,r,c}:x.id===p.swap?{...x,r:d.r,c:d.c}:x)});A(null);D(null);H(null);Msg(p.swap?"Dispositivi scambiati":"Dispositivo spostato")}
 function select(r,c,d){if(active){if(active===d?.id){A(null);D(null);Msg("");return}put(active,r,d?d.c:c);return}if(d){A(d.id);D(null);Msg("Tocca una posizione libera per spostare oppure usa Modifica dati.")}}

 const itemKey=(type,p=0,entry=null)=>entry?"archive:"+signature(entry):"type:"+type+":"+p
 const rowFor=key=>Math.min(q.rows-1,Math.max(0,Number(rowChoices[key]??lastRow)||0))
 function selectRow(key,v){const row=Number(v);RC(old=>({...old,[key]:row}));LR(row);Queue(old=>old.map(x=>x.key===key?{...x,row}:x));Msg("")}
 function pick(type,p=0,entry=null){
   const key=itemKey(type,p,entry)
   if(queue.some(x=>x.key===key)){Queue(old=>old.filter(x=>x.key!==key));Msg("");return}
   const part1=Number(entry?.mt)||poleCount(p),part2=Number(entry?.vigi)||poleCount(p)
   const w=type===COMPOSITE?part1+part2:Number(entry?.w)||poleCount(p)
   const count=mode==="switch"?Math.max(1,Math.min(q.cols,Number(quantities[key])||1)):1;const ids=Array.from({length:count},()=>uid());Queue(old=>[...old,{id:ids[0],ids,count,key,type,p,entry,row:rowFor(key),w,mt:part1,vigi:part2}])
   Msg("")
 }
 function changeQueued(id,patch){Queue(old=>old.map(x=>x.id===id?{...x,...patch}:x));Msg("")}
 function picker(type,p=0,entry=null){
   const key=itemKey(type,p,entry),index=queue.findIndex(x=>x.key===key)
   return <div style={{display:"flex",alignItems:"center",gap:6,flexShrink:0,flexWrap:"wrap",maxWidth:"100%"}}><select aria-label={"Fila per "+(entry?.name||type)} value={rowFor(key)} onChange={e=>selectRow(key,e.target.value)} style={{padding:"8px 5px",maxWidth:105}}>{Array.from({length:q.rows},(_,i)=><option key={i} value={i}>Fila {i+1}</option>)}</select>{mode==="switch"&&<label style={{fontSize:10,display:"flex",flexDirection:"column",alignItems:"center"}}>Q.TÀ<StepNumber compact label="Quantità" max={q.cols} value={quantities[key]??1} onChange={n=>{Qty(old=>({...old,[key]:n}));Queue(old=>old.map(x=>x.key===key?{...x,count:n,ids:Array.from({length:n},(_,i)=>x.ids?.[i]||uid())}:x))}}/></label>}<button type="button" aria-pressed={index>=0} aria-label={(index>=0?"Deseleziona ":"Seleziona ")+(entry?.name||type)} className={index>=0?"qprimary":""} style={{minWidth:40,minHeight:40}} onClick={()=>pick(type,p,entry)}>{index>=0?index+1:"＋"}</button></div>
 }
 function batchPlan(){
   const out=[],cursors={},occupied=[...ds]
   for(let i=0;i<queue.length;i++){
     const x=queue[i],r=Number(x.row),composite=x.type===COMPOSITE,w=composite?Number(x.mt)+Number(x.vigi):Number(x.w)
     const name=x.entry?.name||x.type
     if(!Number.isInteger(r)||r<0||r>=q.rows||!Number.isInteger(w)||w<1||w>q.cols||(composite&&(!Number.isInteger(Number(x.mt))||!Number.isInteger(Number(x.vigi))||x.mt<1||x.vigi<1)))return {out,error:"Controlla i moduli e la fila di "+name+"."}
     for(let k=0;k<(x.count||1);k++){
     let c=cursors[r]||0
     while(c+w<=q.cols&&occupied.some(d=>d.r===r&&d.c<c+w&&d.c+d.w>c))c++
     if(c+w>q.cols)return {out,error:"Spazio insufficiente in fila "+(r+1)+" per "+name+". Nessun dispositivo verrà inserito."}
     const a=x.entry,matches=a?occupied.filter(d=>configured(d)&&d.name===a.feedName):[],feed=a?(["Ingresso quadro","ENEL"].includes(a.feedName)?"rete":matches.length===1?matches[0].id:""):""
     const d={...(a?configOf(a):{}),producer:normalizeBrand(a?.producer||q.brand||"",a?.model),id:x.ids?.[k]||x.id,r,c,w,type:x.type,poles:a?.poles||String(x.p||""),name:a?.name||"",unnamed:!a,model:a?.model||"",cable:a?.cable||"",feed,sourceFeed:a?.feedName||"",...(composite?{mt:Number(x.mt),vigi:Number(x.vigi),vigiSide:a?.vigiSide||"destra"}:{})}
     out.push(d);occupied.push(d);cursors[r]=c+w
     }
   }
   return {out}
 }
 function insert(){const result=batchPlan();if(result.error||!result.out.length){Msg(result.error||"Seleziona almeno un dispositivo.");return}commit({devices:[...ds,...result.out]});Queue([]);A(null);D(null);Msg(result.out.length+" dispositivi inseriti nelle file scelte, in ordine di selezione.")}
 function start(e,d){drag.current=d.id;e.dataTransfer.setData("text/plain",d.id);e.dataTransfer.effectAllowed="move";A(d.id);D(null)}
 function cellEvents(r,c){return {onDragOver:e=>{e.preventDefault();H([r,c]);e.dataTransfer.dropEffect=plan(drag.current,r,c)?"move":"none"},onDrop:e=>{e.preventDefault();const id=drag.current||e.dataTransfer.getData("text/plain");put(id,r,c);drag.current=null;H(null)}}}
 function removeDevice(){if(!active)return;if(ds.some(d=>d.feed===active)){Msg("Prima modifica l’alimentazione dei dispositivi collegati.");return}if(confirm("Eliminare il dispositivo?")){commit({devices:ds.filter(d=>d.id!==active)});A(null);D(null);Msg("Dispositivo eliminato")}}
 function edit(){const d=by(active);if(d)D({...d})}
 const field=(k,v)=>D(d=>({...d,[k]:["name","model","cable","vigiModel","amp"].includes(k)?upper(v):v}))
 function ancestors(id){const seen=new Set();while(id&&id!=="rete"&&!seen.has(id)){seen.add(id);id=by(id)?.feed}return seen}
 function save(e){e.preventDefault();if(!draft||!draft.name.trim())return;const w=draft.type===COMPOSITE?Number(draft.mt)+Number(draft.vigi):Number(draft.w);if(!fits(draft.r,draft.c,w,[draft.id])){Msg("Spazio insufficiente.");return}if(draft.type===COMPOSITE&&(!Number.isInteger(Number(draft.mt))||!Number.isInteger(Number(draft.vigi))||draft.mt<1||draft.vigi<1)){Msg("Indica i moduli di entrambi i componenti.");return}if(draft.feed&&draft.feed!=="rete"&&!externalBoards.some(b=>"board:"+b.id===draft.feed)&&(!by(draft.feed)||ancestors(draft.feed).has(draft.id))){Msg("Controlla l’alimentazione: collegamento non valido.");return}const d={...draft,w,mt:Number(draft.mt)||undefined,vigi:Number(draft.vigi)||undefined,name:draft.name.trim().toUpperCase(),unnamed:false,sourceFeed:draft.feed?"":draft.sourceFeed};commit({devices:ds.map(x=>x.id===d.id?d:x),last:d.feed||q.last});A(null);D(null);Msg("Dati salvati e archiviati")}
 function tree(id,seen=[]){return ds.filter(d=>d.feed===id&&!seen.includes(d.id)).map(d=><li key={d.id}><span className="qnode"><b>{d.name||ABBR[d.type]||d.type}</b> · {d.type} {d.model}<br/><small>{d.cable}</small></span><ul>{tree(d.id,[...seen,d.id])}</ul></li>)}
 const externalBoards=feedingBoards(store.boards,q)
 const matchingClientIds=[...new Set([...clients.map(c=>({cliente:c.nome,clienteId:c.id})),...store.boards].filter(b=>b.clienteId&&customerName(b.cliente)===customerName(clientName)).map(b=>String(b.clienteId)))]
 const effectiveClientId=clientId||(matchingClientIds.length===1?matchingClientIds[0]:"")
 const newCandidates=feedingBoards(store.boards,{cliente:clientName,clienteId:effectiveClientId})
 const effectiveFeed=newFeed||(!newCandidates.length?"rete":"")
 const groups=boardGroups(store.boards)
 const visibleGroups=groups.map(g=>{const visible=g.boards.filter(b=>customerName([g.cliente,b.name,b.cliente,b.cantiere].join(" ")).includes(customerName(existingQuery))),sitesByName=new Map();for(const b of g.boards){const k=customerName(b.cantiere),site=sitesByName.get(k)||{key:k,cantiere:k,boards:[],visible:[]};site.boards.push(b);if(visible.includes(b))site.visible.push(b);sitesByName.set(k,site)}return {...g,visible,sites:[...sitesByName.values()].filter(a=>a.visible.length).sort((a,b)=>Number(!a.key)-Number(!b.key)||a.key.localeCompare(b.key,"it"))}}).filter(g=>g.visible.length)
 const clientNames=[...new Set([...clients.map(c=>customerName(c.nome)),...store.boards.map(b=>customerName(b.cliente))].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"it"))


 function showData(){if(queue.length){Msg("INSERISCI O ANNULLA PRIMA I DISPOSITIVI SELEZIONATI");return}const a=ordered(ds),eligible=a.filter(d=>MAIN_TYPES.includes(d.type)),m=eligible.find(d=>d.id===q.mainId)||eligible.find(d=>/^(?:GENERALE QUADRO|SEZIONATORE GENERALE|GENERALE)$/.test(upper(d.name).trim()))||(eligible.filter(d=>d.type==="Sezionatore").length===1?eligible.find(d=>d.type==="Sezionatore"):null)||(eligible.length===1?eligible[0]:null);const main=m?.id||"";MainId(main);Sheet(a.map(d=>({...d,name:upper(d.name),model:upper(d.model),amp:String(d.amp||""),cable:upper(d.cable),producer:normalizeBrand(d.producer||q.brand||"",d.model),feed:d.id===main?(d.feed==="rete"||String(d.feed||"").startsWith("board:")?d.feed:(q.initialFeed||(!externalBoards.length?"rete":""))):(a.some(x=>x.id===d.feed&&x.id!==d.id)&&validFeed(a,d.id,d.feed)?d.feed:main)})));AR(null);AS("");FilterRow(null);T("data");Msg(main?"":"SELEZIONA IL DISPOSITIVO GENERALE DEL QUADRO")}
 function selectMain(id){MainId(id);Sheet(old=>{const prev=old.find(d=>d.id===mainId),up=prev?.feed==="rete"||String(prev?.feed||"").startsWith("board:")?prev.feed:(q.initialFeed||(!externalBoards.length?"rete":""));const next=old.map(d=>d.id===id?{...d,feed:up}:d.id===mainId||!d.feed||d.feed==="rete"||String(d.feed).startsWith("board:")?{...d,feed:id}:d);return next.map(d=>validFeed(next,d.id,d.feed)?d:{...d,feed:d.id===id?up:id})});Msg("")}
 function editSheet(id,patch){Sheet(old=>old.map(d=>d.id===id?{...d,...patch}:d))}
 function archiveFor(d){return archive.filter(a=>a.type===d.type&&String(a.poles||"")===String(d.poles||"")&&Number(a.w)===Number(d.w))}
 function chooseName(d,v){const n=upper(v),matches=archiveFor(d).filter(a=>upper(a.name)===n),a=matches.length===1?matches[0]:null;editSheet(d.id,{name:n,...(a?{amp:a.amp||d.amp,model:upper(a.model)||d.model,cable:upper(a.cable)||d.cable,articleDescription:a.articleDescription||"",producer:a.producer||""}:{})})}
 function chooseArticle(d,v,item){const code=upper(v),matches=archive.filter(a=>upper(a.model)===code&&code),amps=[...new Set(matches.map(a=>String(a.amp||"")).filter(Boolean))],sections=[...new Set(matches.map(a=>upper(a.cable)).filter(Boolean))];const desc=item?.descrizione||"";const detected=[...new Set([...desc.matchAll(/(?:^|[\s,;/(-])(\d+(?:[.,]\d+)?)\s*A\b/gi)].map(m=>m[1]))];const amp=amps.length===1?amps[0]:detected.length===1?detected[0]:"";editSheet(d.id,{model:code,amp:amp|| (code===d.model?d.amp:""),cable:sections.length===1?sections[0]:d.cable,articleDescription:upper(desc),producer:upper(item?.produttore),sectionHint:sections.length===1?"DA VERIFICARE":""});AR(null);AS("")}

 function changeFeed(i,v){const chosen=sheet[i];if((v==="rete"||externalBoards.some(b=>"board:"+b.id===v))&&MAIN_TYPES.includes(chosen.type)){MainId(chosen.id);Sheet(old=>{const next=old.map(d=>d.id===chosen.id?{...d,feed:v}:d.id===mainId||!d.feed||d.feed==="rete"||String(d.feed).startsWith("board:")?{...d,feed:chosen.id}:d);return next.map(d=>validFeed(next,d.id,d.feed)?d:{...d,feed:d.id===chosen.id?v:chosen.id})});Msg("");return}let next=sheet.map((d,j)=>j===i?{...d,feed:v}:d);if(!validFeed(next,next[i].id,v)){Msg("COLLEGAMENTO CIRCOLARE NON CONSENTITO");return}if(next[i].id!==mainId)for(let j=i+1;j<next.length;j++){if(next[j].id===mainId||next[j].id===v)continue;const trial=next.map((d,k)=>k===j?{...d,feed:v}:d);if(validFeed(trial,trial[j].id,v))next=trial}Sheet(next)}
 function saveSheet(){if(!mainId||!sheet.some(d=>d.id===mainId&&MAIN_TYPES.includes(d.type))){Msg("SELEZIONA IL GENERALE QUADRO");return}if(!sheet.find(d=>d.id===mainId)?.feed||sheet.some(d=>d.feed&&(d.id===mainId?d.feed!=="rete"&&!externalBoards.some(b=>"board:"+b.id===d.feed):d.feed==="rete"||String(d.feed).startsWith("board:")||!validFeed(sheet,d.id,d.feed)))){Msg("CONTROLLA LE ALIMENTAZIONI");return}const devices=sheet.map(d=>({...d,name:upper(d.name.trim()),unnamed:!d.name.trim(),sourceFeed:String(d.feed||"").startsWith("board:")?externalBoards.find(b=>"board:"+b.id===d.feed)?.name||"":""}));commit({devices,mainId,initialFeed:devices.find(d=>d.id===mainId)?.feed||""});Msg("DATI SALVATI. VERIFICARE AMPERE, SEZIONE E ALIMENTAZIONE PRIMA DELL'USO.");T("front")}
 function openFilters(d){FilterRow(d.id);AR(null);AS("");Filters({brand:normalizeBrand(d.producer||q.brand||""),poles:String(d.poles||""),amp:String(d.amp||"").replace(",","."),curve:d.curve||"",ka:String(d.breaking||"").replace(".",","),ma:d.ma||"",diff:d.rcd||"",series:d.series||"",text:""})}
 const target=sheet.find(d=>d.id===filterRow)
 const relevant=target?mergedCatalog.filter(a=>a.type===(target.type===COMPOSITE?"Magnetotermico":target.type)):[] 
 const filterMatches=(a,skip)=>Object.entries(filters).every(([k,v])=>!v||k===skip||(k==="brand"&&v==="MISTO")||(k==="text"?wordsMatch(a,v):String(a[k]||"")===String(v)))
 const results=target?relevant.filter(a=>filterMatches(a)):[];const allBrands=[...new Set([...BRANDS,...mergedCatalog.map(a=>a.brand).filter(Boolean)])].sort()
 function applyTechnical(d,a){const tech=a.brand!==undefined?a:technical(a);chooseArticle(d,tech.codice,tech);editSheet(d.id,{amp:tech.amp||d.amp,curve:tech.curve||"",breaking:tech.ka||"",rcd:tech.diff||"",ma:tech.ma||"",series:tech.series||"",producer:tech.brand});FilterRow(null)}

 function inlinePatch(id,patch){
  const d=by(id);if(!d)return
  let next={...d,...patch},main=q.mainId
  if(!("model" in patch)&&d.model&&["producer","poles","amp","curve","breaking","ma","rcd","series"].some(k=>k in patch&&String(patch[k])!==String(d[k]||""))){next.model="";next.articleDescription=""}
  if("feed" in patch){const f=patch.feed,source=f==="rete"||String(f).startsWith("board:");if(String(f).startsWith("board:")&&!externalBoards.some(b=>"board:"+b.id===f)){Msg("QUADRO DI ALIMENTAZIONE NON DISPONIBILE");return}if(f&&!validFeed(ds,id,f)){Msg("COLLEGAMENTO CIRCOLARE NON CONSENTITO");return}if(source){if(!MAIN_TYPES.includes(d.type)|| (main&&main!==id)){Msg("VERIFICA IL GENERALE QUADRO: è già presente un generale o il tipo non è compatibile.");return}main=id}else if(main===id)main="";next.sourceFeed=String(f).startsWith("board:")?externalBoards.find(b=>"board:"+b.id===f)?.name||"":""}
  commit({devices:ds.map(x=>x.id===id?next:x),mainId:main});Msg("Dati aggiornati")
 }
 function inlineAdd({type,poles,name,modules,vigiModules,row,feed}){
  const mt=Number(modules),vigi=Number(vigiModules),w=type===COMPOSITE?mt+vigi:mt
  if(type===COMPOSITE&&(!Number.isInteger(mt)||!Number.isInteger(vigi)||mt<1||vigi<1)){Msg("INDICA SEPARATAMENTE I MODULI MT E VIGI");return false}
  if(!Number.isInteger(w)||w<(type===COMPOSITE?2:1)||w>q.cols){Msg("INDICA IL NUMERO DI MODULI REALI DEL DISPOSITIVO");return false}
  if(feed==="rete"&&(!MAIN_TYPES.includes(type)||q.mainId)){Msg("GENERALE GIÀ PRESENTE O TIPO NON COMPATIBILE");return false}
  if(feed&&feed!=="rete"&&!by(feed)){Msg("ALIMENTAZIONE NON DISPONIBILE");return false}
  let pos;for(const r of row==="auto"?Array.from({length:q.rows},(_,i)=>i):[Number(row)]){for(let c=0;c+w<=q.cols;c++)if(fits(r,c,w)){pos={r,c};break}if(pos)break}
  if(!pos){Msg("SPAZIO INSUFFICIENTE NEL QUADRO");return false}
  const id=uid(),d={id,...pos,w,type,poles,name:upper(name),unnamed:!name.trim(),feed,producer:q.brand||"",model:"",cable:"",...(type===COMPOSITE?{mt,vigi,vigiSide:"destra"}:{})}
  commit({devices:[...ds,d],...(feed==="rete"?{mainId:id}:{})});Msg(type===COMPOSITE?"DISPOSITIVO INSERITO: verifica i moduli MT e Vigi nel fronte quadro.":"DISPOSITIVO INSERITO");return true
 }
 function jumpCircuit(id){document.getElementById("circuit-"+id)?.scrollIntoView({behavior:"smooth",block:"start"})}

 function guidedOpen(d=null,copy=false,skipConfirm=false){if(guided&&!skipConfirm&&!window.confirm("Cambiare dispositivo? Le modifiche non salvate saranno perse."))return;const root=ds.find(x=>x.id===q.mainId)||ds.find(x=>x.feed==="rete"||String(x.feed).startsWith("board:"));if(d){Quick(null);Guided({...d,...(copy?{id:undefined,name:"",r:undefined,c:undefined,_copyFrom:d.id}:{}),_key:uid()});return}Guided(null);Quick({_key:uid(),type:root?"Magnetotermico":"Sezionatore",producer:q.brand||"",feed:root?.id||(q.initialFeed==="rete"||externalBoards.some(b=>"board:"+b.id===q.initialFeed)?q.initialFeed:externalBoards.length?"":"rete"),name:"",poles:"",model:"",w:"",cable:""})}
 function guidedSave(d,action="stay"){
  const composite=d.type===COMPOSITE,mt=Number(d.mt),vigi=Number(d.vigi),w=composite?mt+vigi:Number(d.w),id=d.id||uid(),ext=d.feed==="rete"||externalBoards.some(b=>"board:"+b.id===d.feed)
  if(d.type==="Morsettiera"&&(!Number.isSafeInteger(Number(d.terminalQty??1))||Number(d.terminalQty??1)<1))return "Indica il numero intero di morsetti del gruppo.";
  if(d.type==="Scaricatore"&&ds.some(a=>a.feed===id&&a.id!==id))return "Lo scaricatore è rappresentato come derivazione: modifica prima i dispositivi a valle.";
  if(ds.some(a=>a.id===d.feed&&a.type==="Scaricatore"))return "Seleziona il dispositivo a monte, non lo scaricatore.";
  if(!Number.isInteger(w)||w<1||w>q.cols||(composite&&(!Number.isInteger(mt)||!Number.isInteger(vigi)||mt<1||vigi<1)))return "Indica i moduli DIN reali di ogni componente."
  if(!d.feed||(!ext&&!ds.some(a=>a.id===d.feed))||!validFeed(ds,id,d.feed))return "Alimentazione non valida o circolare."
  if(ext&&(!MAIN_TYPES.includes(d.type)||ds.some(a=>a.id!==id&&(a.feed==="rete"||String(a.feed).startsWith("board:")))))return "Il quadro ha già un generale, oppure il dispositivo non è adatto come ingresso."
  let pos;const existing=by(d.id);if(existing&&fits(existing.r,existing.c,w,[id]))pos={r:existing.r,c:existing.c}
  if(!pos)for(let r=0;r<q.rows&&!pos;r++)for(let c=0;c+w<=q.cols;c++)if(fits(r,c,w,[id])){pos={r,c};break}
  if(!pos)return "Spazio insufficiente nel fronte quadro. Verifica le dimensioni."
  if(action==="finish"&&(!q.name?.trim()||!q.cliente?.trim()))return "Compila nome quadro e cliente nel riquadro verde.";
  const {_key,_copyFrom,...rest}=d,device={...rest,...pos,id,w,sourceFeed:String(d.feed).startsWith("board:")?externalBoards.find(b=>"board:"+b.id===d.feed)?.name||"":"",name:upper(d.name).trim(),unnamed:false,model:upper(d.model).trim(),...(d.type==="Morsettiera"?{terminalQty:terminalQty(d)}:{}),...(composite?{mt,vigi,vigiSide:d.vigiSide||"destra"}:{})},devices=existing?ds.map(a=>a.id===id?device:a):[...ds,device]
  const memory={...(store.articleMemory||{})},record=(code,data)=>{if(!code)return;const key=codeKey(code);memory[key]={...memory[key],...Object.fromEntries(Object.entries(data).filter(([k,v])=>v!==undefined&&v!==""))}}
  record(device.model,{type:composite?"Magnetotermico":d.type,producer:d.producer,description:d.articleDescription,photo:d.photo,modules:composite?mt:d.type==="Morsettiera"?undefined:w,poles:d.poles,amp:d.amp,curve:d.curve,breaking:d.breaking,series:d.series,cable:d.cable,...Object.fromEntries(Object.entries(auxConfig(d)).filter(([k])=>k!=="terminalQty")),...(!composite?{ma:d.ma,rcd:d.rcd}:{})})
  if(composite)record(d.vigiModel,{type:"Blocco Vigi",producer:d.producer,poles:d.poles,series:d.series,description:d.vigiDescription,photo:d.vigiPhoto,modules:vigi,amp:d.vigiAmp,ma:d.ma,rcd:d.rcd})
  U(h=>[...h.slice(-39),store]);setStore(s=>({...s,articleMemory:memory,archive:combinedArchive(s),boards:s.boards.map(b=>b.id===q.id?{...b,devices,mainId:ext?id:q.mainId===id?"":q.mainId,initialFeed:ext?d.feed:b.initialFeed,...(action==="finish"?{inProgress:false}:{})}:b)}));if(action==="add"){Guided(null);Quick({_key:uid(),type:"Magnetotermico",producer:QUICK_GROUPS[0][1].includes(d.type)?d.producer||q.brand||"":q.brand||"",_quickSeries:QUICK_GROUPS[0][1].includes(d.type)?quickSeries(d.producer,d.series,d.articleDescription):"",feed:ext?id:(q.mainId||d.feed),name:"",poles:"",model:"",w:"",cable:""})}else Guided(null);Msg(action==="finish"?"QUADRO SALVATO":"Dispositivo salvato. Dati articolo archiviati.");return true
 }
 function guidedDelete(id){if(ds.some(a=>a.feed===id)){Msg("Prima cambia l'alimentazione dei dispositivi collegati.");return}if(window.confirm("Eliminare il dispositivo?")){commit({devices:ds.filter(a=>a.id!==id),mainId:q.mainId===id?"":q.mainId});Guided(null);Msg("Dispositivo eliminato")}}


 function sheetBoardPatch(patch){
  const next={...q,...patch},r=Number(next.rows),c=Number(next.cols)
  if(!Number.isInteger(r)||r<1||r>12||!Number.isInteger(c)||c<1||c>48){Msg("File da 1 a 12 e moduli per fila da 1 a 48.");return}
  if(ds.some(d=>d.r>=r||d.c+d.w>c)){Msg("Il contenitore scelto non contiene i dispositivi presenti: modifica le dimensioni.");return}
  if("cliente" in patch||"clienteId" in patch){const linked=dependentBoards(store.boards,q.id),f=boardSource(q),source=String(f).startsWith("board:")?store.boards.find(b=>b.id===f.slice(6)):null,related=[...linked,...(source?[source]:[])],otherBoards=store.boards.filter(b=>b.id!==q.id);if(related.some(b=>!sameCustomer(b,next,otherBoards))){Msg("Prima modifica l’alimentazione dei quadri collegati, poi cambia cliente.");return}}
  if("clienteId" in patch)CI(patch.clienteId||"")
  if(patch.enclosure?.code){const {voltage,current,notes,...data}=patch.enclosure;setStore(old=>({...old,enclosureMemory:{...old.enclosureMemory,[codeKey(data.code)]:data}}))}
  commit(patch)
 }
 function finishSheet(){if(!q.name?.trim()||!q.cliente?.trim()){Msg("Compila nome quadro e cliente nel riquadro verde.");return "Compila nome quadro e cliente nel riquadro verde."}if(!ds.length){Msg("Inserisci almeno un dispositivo.");return "Inserisci almeno un dispositivo."}commit({inProgress:false});Guided(null);Msg("QUADRO SALVATO");return true}
 const renderSheet=editor=><TechnicalTable board={q} boards={store.boards} onEdit={d=>guidedOpen(d,false,!!editor&&!editor.dirty)} onCopy={d=>guidedOpen(d,true,!!editor&&!editor.dirty)} onDetails={()=>{}} editor={editor} boardPanel={<SheetBoard key={q.id} board={q} clients={clients} sites={sites} imported={imported} memory={store.enclosureMemory||{}} onPatch={sheetBoardPatch}/>} onAdd={()=>guidedOpen()} onFinish={finishSheet}/>

 const tile={display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,minHeight:110,flex:"1 1 125px",whiteSpace:"normal",fontSize:15,textAlign:"center"}
 const shortcuts={display:"flex",flexWrap:"wrap",gap:8,margin:"10px 0"}
 return <div className="qstudio"><style>{`
 div:has(> .qstudio){max-width:none!important}
 .qsplit{display:grid;grid-template-columns:clamp(320px,32vw,510px) minmax(0,1fr);gap:12px;align-items:start}
 .qsplit-left{position:sticky;top:8px;min-width:0;background:#f8fafc;border:1px solid #b5c5d3;border-radius:7px;padding:8px;align-self:start}
 .qsplit-right{min-width:0}
 .qsplit-left .qdiagram-scroll{max-height:calc(100vh - 180px);max-height:calc(100dvh - 180px);min-height:110px}
 @media(max-width:850px){.qsplit{grid-template-columns:minmax(0,1fr);gap:8px}.qsplit-left{position:static}.qsplit-left .qdiagram-scroll{max-height:42vh;max-height:42dvh}}
 `}</style><div className="qtop"><b>⚡ QUADRI 220V</b><span>V25 · TAVOLE TECNICHE E CANTIERI</span></div>
 <QuadriAccess session={session} cloud={cloud} page={page}/>
 {page==="home"&&<div style={{display:"grid",gap:12,maxWidth:560,margin:"24px auto"}}><button className="qprimary" style={{...tile,minHeight:140,fontSize:21}} onClick={()=>newSheet()}><span style={{fontSize:34}}>＋</span>NUOVO QUADRO</button><button style={{...tile,minHeight:140,fontSize:21}} onClick={()=>{P("existing");Msg("")}}><span style={{fontSize:32}}>▤</span>QUADRI ESISTENTI</button></div>}
 {page==="existing"&&<>
  <h3>QUADRI PER CLIENTE E CANTIERE</h3>
  <div className="qbar"><input style={{flex:"1 1 200px",minWidth:0}} placeholder="CERCA CLIENTE, CANTIERE O QUADRO" value={existingQuery} onChange={e=>EQ(upper(e.target.value))}/><button className="qprimary" onClick={()=>newSheet()}>+ NUOVO QUADRO</button></div>
  {!store.boards.length&&<p>Non ci sono ancora quadri salvati.</p>}{store.boards.length>0&&!visibleGroups.length&&<p>Nessun quadro corrisponde alla ricerca.</p>}
  {visibleGroups.map(g=><section key={g.key} style={{border:"1px solid #bdc9ce",borderRadius:10,margin:"14px 0",overflow:"hidden",background:"#f3f6f7"}}>
   <div className="qbar" style={{padding:12,margin:0,background:"#e1e9ed",alignItems:"center"}}><div style={{flex:"1 1 170px",minWidth:0}}><b style={{display:"block",fontSize:17,overflowWrap:"anywhere"}}>{g.cliente}</b><small>{new Set(g.boards.map(b=>customerName(b.cantiere)).filter(Boolean)).size} cantieri · {g.boards.length} {g.boards.length===1?"quadro":"quadri"}{g.visible.length!==g.boards.length?" · "+g.visible.length+" trovati":""}</small></div>{g.key!=="unknown"&&<button onClick={()=>newSheet(g)}>＋ NUOVO CANTIERE / QUADRO</button>}</div>
   <div style={{padding:"0 10px"}}><button onClick={()=>SelectBoards(old=>g.boards.every(b=>old.includes(b.id))?old.filter(id=>!g.boards.some(b=>b.id===id)):[...new Set([...old,...g.boards.map(b=>b.id)])])}>SELEZIONA TUTTI I QUADRI DEL CLIENTE</button><BoardTransfer boards={g.boards.filter(b=>selectedBoards.includes(b.id))}/></div>
   <div style={{display:"grid",gap:10,padding:10}}>
    {g.sites.map(site=><section key={site.key||"unspecified"} style={{background:"white",border:"1px solid #cfdae2",borderRadius:7,overflow:"hidden"}}>
     <div className="qbar" style={{margin:0,padding:"9px 10px",background:"#edf4fb",borderBottom:"1px solid #cfdae2"}}><div style={{flex:"1 1 170px",minWidth:0}}><b style={{display:"block",color:"#24527d",overflowWrap:"anywhere"}}>{site.cantiere||"CANTIERE NON INDICATO"}</b><small>{site.boards.length} {site.boards.length===1?"quadro":"quadri"}{site.visible.length!==site.boards.length?" · "+site.visible.length+" trovati":""}</small></div>{g.key!=="unknown"&&<button className="qprimary" onClick={()=>newSheet({...g,cantiere:site.cantiere})}>＋ AGGIUNGI QUADRO</button>}</div>
     <div style={{display:"grid",gap:6,padding:7}}>{site.visible.map(b=><div key={b.id} className="qbar" style={{padding:4,borderRadius:6,margin:0,flexWrap:"wrap",alignItems:"center",borderBottom:"1px solid #e6eaed"}}><input type="checkbox" aria-label={"Seleziona "+b.name} checked={selectedBoards.includes(b.id)} onChange={e=>SelectBoards(old=>e.target.checked?[...old,b.id]:old.filter(id=>id!==b.id))}/><button onClick={()=>open(b.id)} style={{flex:"1 1 200px",minWidth:0,textAlign:"left",whiteSpace:"normal",overflowWrap:"anywhere",border:0}}><b>{upper(b.name)||"QUADRO DA COMPILARE"}</b><br/><small>{b.rows} file × {b.cols} moduli · {(b.devices||[]).length} dispositivi</small><br/><small style={{color:"#225b76"}}>DA: {sourceLabel(b,store.boards)}</small></button><button onClick={()=>deleteBoard(b.id)}>Elimina</button></div>)}</div>
    </section>)}
   </div>
  </section>)}
  <button onClick={home}>← Indietro</button>
 </>}
 {page==="newChoice"&&<div style={{display:"grid",gap:12,maxWidth:560,margin:"24px auto"}}><h3>NUOVO QUADRO</h3><button className="qprimary" style={tile} onClick={()=>P("create")}>CREAZIONE MANUALE</button><button style={tile} onClick={()=>P("photo")}>📷 SCATTA FOTO CENTRALINO</button><button onClick={home}>← INDIETRO</button></div>}
 {page==="photo"&&<BoardPhoto220 clients={clients} session={session} catalog={mergedCatalog} types={TYPES} onBack={()=>P("newChoice")} onCreate={data=>{const b={...empty(data.name,data.rows,data.cols),...data,inProgress:true,initialFeed:"",mainId:""};U([]);reset();CI(b.clienteId);setStore(old=>({...old,boards:[...old.boards,b],id:b.id}));P("board");T("front");Msg("QUADRO DA FOTO · rivedi posizione, codici e collegamenti prima di utilizzarlo.")}}/>}
 {page==="create"&&<><h3>NUOVO QUADRO</h3><p className="qhint">Scegli il cliente e l’alimentazione: il primo dispositivo sarà un sezionatore già collegato alla sorgente selezionata.</p><div className="qfields"><label>NOME QUADRO<input list="board-names" value={newName} onChange={e=>NN(upper(e.target.value))}/><datalist id="board-names">{[...new Set(store.boards.map(b=>upper(b.name)))].map(n=><option key={n} value={n}/>)}</datalist></label><label>CLIENTE<input list="client-names" value={clientName} onChange={e=>changeNewClient(e.target.value)} placeholder="CERCA CLIENTE"/><datalist id="client-names">{clientNames.filter(n=>n.includes(customerName(clientName))).slice(0,120).map(n=><option key={n} value={n}/>)}</datalist></label><label>CANTIERE<input list="site-names" value={siteName} onChange={e=>SN(upper(e.target.value))}/><datalist id="site-names">{sites.map(c=><option key={c.id} value={upper(c.nome)}/>)}</datalist></label><label>MARCA PRINCIPALE INTERRUTTORI<select value={brand} onChange={e=>Brand(e.target.value)}><option value="">DA SCEGLIERE</option>{BRANDS.map(b=><option key={b} value={b}>{b}</option>)}</select></label></div>{clientError&&<p>{clientError}</p>}<div style={{margin:"12px 0",padding:12,border:"1px solid #9ebde0",borderRadius:8,background:"#edf4fb"}}><label style={{display:"block",fontWeight:700}}>⚡ ALIMENTAZIONE DEL QUADRO<select style={{width:"100%",marginTop:6,display:"block"}} disabled={!clientName.trim()} value={effectiveFeed} onChange={e=>{NewFeed(e.target.value);Msg("")}}><option value="">SCEGLI DA DOVE PRENDE ALIMENTAZIONE</option><option value="rete">ENEL — ALIMENTAZIONE DIRETTA</option>{newCandidates.some(b=>siteName.trim()&&customerName(b.cantiere)===customerName(siteName))&&<optgroup label="QUADRI DELLO STESSO CANTIERE">{newCandidates.filter(b=>siteName.trim()&&customerName(b.cantiere)===customerName(siteName)).map(b=><option key={b.id} value={"board:"+b.id}>{upper(b.name)}</option>)}</optgroup>}{newCandidates.some(b=>!siteName.trim()||customerName(b.cantiere)!==customerName(siteName))&&<optgroup label="ALTRI QUADRI DEL CLIENTE">{newCandidates.filter(b=>!siteName.trim()||customerName(b.cantiere)!==customerName(siteName)).map(b=><option key={b.id} value={"board:"+b.id}>{boardLabel(b)}</option>)}</optgroup>}</select></label><small>{!clientName.trim()?"Indica prima il cliente.":newCandidates.length?"Scegli un quadro dello stesso cliente oppure ENEL per un ingresso indipendente.":"Non risultano altri quadri utilizzabili per questo cliente: ENEL è proposto come ingresso."}</small></div><h3>DIMENSIONI QUADRO</h3><div className="qfields"><label>Numero file<StepNumber label="Numero file" max={12} value={rows} onChange={R}/></label><label>Moduli per fila<StepNumber label="Moduli per fila" value={cols} onChange={C}/></label></div><div className="qbar">{[6,8,12,18,24,36,48].map(n=><button key={n} className={cols===n?"qprimary":""} onClick={()=>C(n)}>{n} M</button>)}</div><div style={{background:"#d3dbd7",padding:10,borderRadius:8,display:"grid",gap:8}}>{Array.from({length:rows},(_,r)=><div key={r} style={{display:"flex",alignItems:"center",gap:6}}><small style={{width:20}}>{r+1}</small><div style={{flex:1,display:"grid",gridTemplateColumns:"repeat("+cols+",minmax(0,1fr))",background:"#aab6b0",padding:3}}>{Array.from({length:cols},(_,c)=><div key={c} style={{height:38,background:"#f7f8f6",border:"1px solid #aeb9b1",display:"grid",placeItems:"center",fontSize:10}}>{cols<=24?c+1:""}</div>)}</div></div>)}</div><div className="qbar"><b>{rows*cols} moduli totali</b></div><div className="qbar"><button onClick={createFromList?backToBoards:home}>← Indietro</button><button className="qprimary" style={{flex:1}} onClick={create}>CONFERMA E CONTINUA →</button></div></>}
 {page==="board"&&q&&<><div className="qbar"><button onClick={backToBoards}>← Quadri</button><b>{q.name}{q.cliente?<small style={{display:"block"}}>{q.cliente}{q.cantiere?" · "+q.cantiere:""}</small>:null}</b>{!guided&&<button className="qprimary" onClick={()=>newSheet(q)}>＋ QUADRO STESSO CANTIERE</button>}<button disabled={!undo.length} onClick={()=>{if(session)setStore(s=>({...s,boards:s.boards.map(b=>b.id===s.id?(undo.at(-1).boards.find(x=>x.id===b.id)||b):b)}));else setStore(undo.at(-1));U(h=>h.slice(0,-1));reset();Msg("Ultima modifica annullata")}}>↶ Annulla</button></div>
 {q.photoOrigin&&<p className="qhint">QUADRO DA FOTO · verifica tutte le caratteristiche e definisci i collegamenti effettivi. Nessun collegamento è stato dedotto.</p>}
 <BoardExtra board={q} onChange={materialiExtra=>commit({materialiExtra})}/><BoardTransfer boards={[q]}/>
 {tab==="front"&&<><div style={{border:"1px solid #9ebde0",borderRadius:8,padding:10,margin:"8px 0",background:"#edf4fb"}}><label style={{fontWeight:700}}>MARCA INTERRUTTORI DEL QUADRO<select value={q.brand||""} onChange={e=>commit({brand:e.target.value})} style={{width:"100%",display:"block",marginTop:4}}><option value="">SCEGLI MARCA</option>{allBrands.map(b=><option key={b} value={b}>{b}</option>)}</select></label><small>Marca proposta per i nuovi interruttori, modificabile per singolo articolo.</small></div><h3 style={{margin:"12px 0"}}>3. Fronte quadro e inserimento multiplo</h3><div style={shortcuts}>{[["switch","▦","SCELTA INTERRUTTORI"],["archive","▤","ARCHIVIO INTERRUTTORI"],["other","⊕","ALTRI DISPOSITIVI"]].map(([m,i,n])=><button key={m} className={mode===m?"qprimary":""} style={tile} onClick={()=>{Mode(mode===m?"":m);Pole(0);Choice(null);A(null);D(null);Q("");Msg("")}}><span style={{fontSize:28}}>{i}</span>{n}</button>)}</div>
 {mode&&<div style={{background:"white",border:"1px solid #b5c5d3",borderRadius:8,padding:12,margin:"10px 0"}}><div className="qbar" style={{marginTop:0}}><b style={{flex:1}}>{mode==="switch"?"Scelta interruttori":mode==="archive"?"Archivio interruttori":"Altri dispositivi"}</b><button onClick={()=>{Mode("");Choice(null)}}>Chiudi ✕</button></div>
 {mode==="switch"&&<><div style={shortcuts}>{[1,"1P+N",2,3,4].map(n=><button key={n} className={pole===n?"qprimary":""} style={{flex:1,minHeight:52,fontSize:18}} onClick={()=>{Pole(n);Choice(null)}}>{poleLabel(n)}</button>)}</div>{pole&&(pole===1?["Magnetotermico","Sezionatore"]:["Magnetotermico","Magnetotermico differenziale",COMPOSITE,"Differenziale","Sezionatore"]).map(t=><div className="qbar" key={t} style={{borderBottom:"1px solid #e1e6eb",paddingBottom:8}}><div style={{width:42,height:55}}><DeviceGraphic d={{type:t,mt:poleCount(pole),vigi:poleCount(pole)}}/></div><b style={{flex:1}}>{t==="Differenziale"?"Differenziale puro":t}</b>{picker(t,pole)}</div>)}</>}
 {mode==="archive"&&<><input value={query} onChange={e=>Q(e.target.value)} placeholder="Cerca nome, articolo, tipologia…" style={{width:"100%"}}/>{!archive.length&&<p>L'archivio si popolerà con gli interruttori che configuri nei quadri.</p>}{archive.filter(a=>[a.name,a.type,a.model,a.cable,a.poles,a.feedName,a.board].join(" ").toLowerCase().includes(query.toLowerCase())).map((a,i)=><div className="qbar" key={signature(a)} style={{borderBottom:"1px solid #dfe6ea",paddingBottom:8}}><div style={{flex:1,minWidth:0}}><b>{a.name}</b><div>{a.type} · {a.poles?a.poles+" poli · ":""}{a.w} M</div><small>Art. {a.model||"—"} · Linea {a.cable||"—"}<br/>Da: {a.feedName||"Da assegnare"}</small></div>{picker(a.type,a.poles||0,a)}</div>)}</>}
 {mode==="other"&&<div>{OTHER.map(t=><div key={t} className="qbar" style={{borderBottom:"1px solid #e1e6eb",paddingBottom:8}}><div style={{flex:1,minWidth:0}}><b>{t==="Relè"?"Relè passo-passo":t}</b></div>{picker(t)}</div>)}</div>}

 </div>}
 {queue.length>0&&<div style={{background:"white",border:"1px solid #9ebde0",borderRadius:8,padding:10,margin:"10px 0"}}><details open><summary style={{fontWeight:700}}>Selezionati ({queue.length}) · ordine di inserimento</summary>{queue.map((x,i)=><div key={x.id} style={{borderBottom:"1px solid #dfe6ea",padding:"8px 0"}}><div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}><b style={{color:"#245fa9"}}>{i+1}.</b><b style={{flex:"1 1 100px"}}>{x.count>1?x.count+" × ":""}{x.entry?.name||x.type}{!x.entry&&x.p?" "+poleLabel(x.p):""}</b><select aria-label="Fila selezionata" value={x.row} onChange={e=>selectRow(x.key,e.target.value)}>{Array.from({length:q.rows},(_,j)=><option key={j} value={j}>Fila {j+1}</option>)}</select><button onClick={()=>Queue(old=>old.filter(d=>d.id!==x.id))} aria-label="Rimuovi dalla selezione">✕</button></div><div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginTop:5}}>{x.type===COMPOSITE?<><label>MT <StepNumber compact label="Moduli magnetotermico" max={q.cols} value={x.mt} onChange={v=>changeQueued(x.id,{mt:v})}/></label><label>Vigi <StepNumber compact label="Moduli Vigi" max={q.cols} value={x.vigi} onChange={v=>changeQueued(x.id,{vigi:v})}/></label></>:<label>Moduli <StepNumber compact label="Numero moduli" max={q.cols} value={x.w} onChange={v=>changeQueued(x.id,{w:v})}/></label>}{batchPlan().out.find(d=>d.id===x.id)&&<small>Posizione: M{batchPlan().out.find(d=>d.id===x.id).c+1}</small>}</div></div>)}</details>{batchPlan().error&&<p role="alert" style={{color:"#a12c2c"}}>{batchPlan().error}</p>}</div>}
 {queue.length>0&&<div style={{position:"sticky",bottom:0,zIndex:6,background:"#edf4fb",border:"1px solid #9ebde0",borderRadius:8,padding:8,display:"flex",gap:6,alignItems:"center",margin:"8px 0"}}><button className="qprimary" style={{flex:1}} disabled={!!batchPlan().error} onClick={insert}>INSERISCI SELEZIONATI ({queue.reduce((n,x)=>n+(x.count||1),0)})</button><button onClick={()=>{Queue([]);Msg("")}}>Annulla</button></div>}
 <div className="qbar"><b>FRONTE QUADRO</b><span>{used}/{q.rows*q.cols} M</span><button className="qprimary" disabled={!ds.length} onClick={showData}>COMPILA DATI →</button><button disabled={!ds.length} onClick={()=>{T("schema");reset()}}>SOLO SCHEMA / STAMPA</button></div><div className="qscroll"><div className="qboard">{Array.from({length:q.rows},(_,r)=><div className="qrail" key={r}><small>{r+1}</small><div className="qgrid" style={{gridTemplateColumns:"repeat("+q.cols+",24px)"}}>{Array.from({length:q.cols},(_,c)=>{const d=occ(r,c);if(d&&d.c!==c)return null;const p=active?plan(active,r,c):null;return <React.Fragment key={c}><button type="button" className={(d?"qdev":"qslot")+(active===d?.id&&d?" qsel":active?(p?" qgreen":""):"")+(hover?.[0]===r&&hover?.[1]===c?" qhot":"")} style={{gridColumn:(c+1)+" / span "+(d?.w||1),gridRow:1}} draggable={!!d} onDragStart={d?e=>start(e,d):undefined} onDragEnd={()=>{drag.current=null;H(null)}} {...cellEvents(r,c)} onClick={()=>select(r,c,d)} title={d?d.name||d.type:"Modulo "+(c+1)}>{d?<DeviceGraphic d={d}/>:c+1}</button><div className="qlabel" style={{gridColumn:(c+1)+" / span "+(d?.w||1),gridRow:2}} onClick={()=>select(r,c,d)}><FittedLabel text={d?.name||(d?((ABBR[d.type]||d.type)+(d.poles?" "+poleLabel(d.poles):"")):"")} max={14} width={24*(d?.w||1)-4} height={31}/></div></React.Fragment>})}</div></div>)}</div></div>
 {active&&by(active)&&<div className="qbar" style={{background:"white",padding:8,borderRadius:6}}><b>{by(active).name||by(active).type}</b><button onClick={edit}>Modifica dati</button><button onClick={()=>{const d=by(active);A(null);D(null);Mode("archive");pick(d.type,d.poles||0,archiveEntry(d,q))}}>Copia</button><button onClick={removeDevice}>Elimina</button><button onClick={()=>{A(null);D(null);Msg("")}}>Annulla selezione</button></div>}
 {draft&&<form className="qedit" onSubmit={save}><h3>Dati dispositivo</h3>{draft.type!==COMPOSITE&&<Acti9 action="Usa nel quadro" board onCatalogPick={a=>{
 const t=technical(a)
 if(!t.type||!MAIN_TYPES.includes(t.type)||t.type!==draft.type){window.alert("Seleziona un dispositivo dello stesso tipo nel quadro. Per gli altri componenti usa Compila dati.");return false}
 const inferred=a.tecnica.some(t=>t.includes("nella descrizione"))
 const w=Number(a.moduli||draft.w)
 if(!fits(draft.r,draft.c,w,[draft.id])){window.alert("Spazio insufficiente per "+w+" moduli");return false}
 if((!a.moduli||inferred)&&!window.confirm("Larghezza da verificare: "+w+" moduli. Controlla i dati tecnici prima di salvare. Proseguire?"))return false
 const ka=a.tecnica.find(x=>/^Potere di interruzione.*(?:Icn|EN 61009).*: [0-9.,]+ kA/.test(x))?.split(": ").pop()?.split(" ")[0]
 D(d=>({...d,model:a.codice,articleDescription:a.descrizione,producer:a.produttore,w,poles:t.poles||d.poles,amp:t.amp,curve:t.curve,breaking:ka?.replace(".",",")||t.ka,rcd:t.diff,ma:t.ma,series:t.series}))
 }} onPick={a=>{
 if(!fits(draft.r,draft.c,a.w,[draft.id])){window.alert("Spazio insufficiente per "+a.w+" moduli");return false}
 D(d=>({...d,model:a.codice,articleDescription:a.descrizione,producer:a.produttore,type:a.rcd?"Magnetotermico differenziale":"Magnetotermico",w:a.w,poles:a.poles,amp:a.amp,curve:"C",breaking:a.breaking,rcd:a.rcd,ma:a.rcd?"30":"",series:a.series}))
 }}/>}<div className="qfields"><label>Nome<input required autoFocus value={draft.name} onChange={e=>field("name",e.target.value)}/></label><label>Alimentato da<select value={draft.feed||""} onChange={e=>field("feed",e.target.value)}><option value="">Da assegnare</option><option value="rete">ENEL</option>{externalBoards.map(b=><option key={b.id} value={"board:"+b.id}>{upper(b.name)}</option>)}{ds.filter(d=>d.id!==draft.id&&!ancestors(d.id).has(draft.id)).map(d=><option key={d.id} value={d.id}>{d.name||d.type}</option>)}</select>{draft.sourceFeed&&!draft.feed&&<small>Alimentazione originale: {draft.sourceFeed}</small>}</label><label>Codice articolo<input value={draft.model||""} onChange={e=>field("model",e.target.value)}/></label><label>Linea / sezione<input value={draft.cable||""} onChange={e=>field("cable",e.target.value)}/></label>{draft.type===COMPOSITE?<><label>Moduli MT<StepNumber label="Moduli magnetotermico" max={q.cols} value={draft.mt} onChange={v=>field("mt",v)}/></label><label>Moduli Vigi<StepNumber label="Moduli Vigi" max={q.cols} value={draft.vigi} onChange={v=>field("vigi",v)}/></label><label>Articolo Vigi<input value={draft.vigiModel||""} onChange={e=>field("vigiModel",e.target.value)}/></label><label>Posizione Vigi<select value={draft.vigiSide||"destra"} onChange={e=>field("vigiSide",e.target.value)}><option>destra</option><option>sinistra</option></select></label></>:<label>Moduli<StepNumber label="Moduli" max={q.cols} value={draft.w} onChange={v=>field("w",v)}/></label>}</div><div className="qbar"><button className="qprimary">Salva dati</button><button type="button" onClick={()=>D(null)}>Annulla</button></div></form>}
 <p className="qhint">Tocca un dispositivo e poi la nuova posizione, oppure trascinalo. Le caratteristiche recuperate dall'archivio devono essere verificate nel nuovo impianto.</p><BoardBom board={q}/><div className="qbar"><button onClick={()=>{T("labels");reset()}}>ETICHETTE / STAMPA</button></div></>}
 {tab==="data"&&<><h3>COMPILAZIONE QUADRO</h3><div className="qfields"><label>GENERALE QUADRO<select value={mainId} onChange={e=>selectMain(e.target.value)}><option value="">SCEGLI IL GENERALE</option>{sheet.filter(d=>MAIN_TYPES.includes(d.type)).map(d=><option key={d.id} value={d.id}>{d.name||upper(d.type)+" DA NOMINARE"}</option>)}</select></label><label>MARCA PRINCIPALE<select value={q.brand||""} onChange={e=>commit({brand:e.target.value})}><option value="">TUTTE</option>{BRANDS.map(b=><option key={b} value={b}>{b}</option>)}</select></label></div><p className="qhint">{upper(q.cliente)} · {upper(q.name)} — SCORRI IL FOGLIO ORIZZONTALMENTE. SEZIONI PROPOSTE DA VERIFICARE.</p><div style={{overflowX:"auto",background:"white",border:"1px solid #b5c5d3",borderRadius:8}}><table style={{borderCollapse:"collapse",minWidth:930,width:"100%"}}><thead><tr>{["FILA","DESCRIZIONE","AMPERE","ARTICOLO","ALIMENTATO DA","SEZIONE FILO (mm²)"].map(h=><th key={h} style={{padding:8,textAlign:"left",background:"#e1ebf5",border:"1px solid #c1cbd4"}}>{h}</th>)}</tr></thead><tbody>{sheet.map((d,i)=><tr key={d.id} style={{background:i%2?"#f1f5f8":"white"}}><td style={{padding:5,border:"1px solid #d5dce1"}}><b>{d.r+1}</b><br/><small>M{d.c+1}</small></td><td style={{padding:5,border:"1px solid #d5dce1",minWidth:185}}><small>{upper(d.type)} {poleLabel(d.poles)}</small><select aria-label="Marca interruttore" value={d.producer||q.brand||""} onChange={e=>editSheet(d.id,{producer:e.target.value})} style={{width:"100%",marginBottom:4}}><option value="">MARCA DA SCEGLIERE</option>{[...new Set([...allBrands,d.producer].filter(Boolean))].map(b=><option key={b} value={b}>{b}</option>)}</select><input list={"names-"+d.id} value={d.name} placeholder="DESCRIZIONE" onChange={e=>chooseName(d,e.target.value)} style={{width:"100%"}}/><datalist id={"names-"+d.id}>{[...new Set([...archiveFor(d).map(a=>upper(a.name)),...archive.map(a=>upper(a.name))])].filter(n=>n.includes(d.name)).slice(0,50).map(n=><option key={n} value={n}/>)}</datalist></td><td style={{padding:5,width:85,border:"1px solid #d5dce1"}}><input list="amps" value={d.amp} inputMode="decimal" onChange={e=>editSheet(d.id,{amp:upper(e.target.value)})} style={{width:75}}/></td><td style={{padding:5,border:"1px solid #d5dce1",minWidth:200}}><input list={"codes-"+d.id} value={d.model} placeholder="CERCA ARTICOLO" onFocus={()=>{AR(d.id);AS(d.model)}} onChange={e=>{const v=upper(e.target.value);editSheet(d.id,{model:v,articleDescription:""});AR(d.id);AS(v)}} style={{width:"100%"}}/><button type="button" className="qprimary" style={{width:"100%",marginTop:4}} onClick={()=>openFilters(d)}>CERCA PER CARATTERISTICHE</button><datalist id={"codes-"+d.id}>{[...new Set(archive.map(a=>upper(a.model)).filter(Boolean))].filter(v=>v.includes(d.model)).slice(0,20).map(v=><option key={v} value={v}/>)}</datalist>{articleRow===d.id&&<div><small>{mergedCatalog.length} ARTICOLI DISPONIBILI · {catalogState}</small>{articleError&&<small>{articleError}</small>}{articles.map(a=><button type="button" key={a.codice} style={{display:"block",width:"100%",fontSize:11,textAlign:"left",whiteSpace:"normal",marginTop:3}} onClick={()=>applyTechnical(d,a)}><b>{upper(a.codice)}</b> {upper(a.descrizione)}</button>)}</div>}{d.articleDescription&&<small>{upper(d.articleDescription)}</small>}{d.model&&imported.find(a=>codeKey(a.codice)===codeKey(d.model))&&<ProductPhoto key={d.model} item={imported.find(a=>codeKey(a.codice)===codeKey(d.model))}/>}
 {d.type===COMPOSITE&&<div style={{borderTop:"1px solid #c1cbd4",paddingTop:6,marginTop:6}}><label>CODICE BLOCCO VIGI<input list={"vigi-"+d.id} value={d.vigiModel||""} placeholder="Cerca codice Vigi" onChange={e=>{const code=upper(e.target.value),a=mergedCatalog.find(x=>x.type==="Blocco Vigi"&&codeKey(x.codice)===codeKey(code));editSheet(d.id,{vigiModel:code,vigiDescription:a?.descrizione||"",ma:a?.ma||"",rcd:a?.diff||"",vigiAmp:a?.amp||""})}} style={{width:"100%"}}/></label><datalist id={"vigi-"+d.id}>{mergedCatalog.filter(a=>a.type==="Blocco Vigi"&&wordsMatch(a,d.vigiModel||"")).slice(0,40).map(a=><option key={a.codice} value={a.codice}>{a.descrizione}</option>)}</datalist><small>{d.vigiDescription||"Verifica compatibilità MT/Vigi"}</small>{d.vigiAmp&&<small> · {d.vigiAmp} A</small>}{d.vigiModel&&imported.find(a=>codeKey(a.codice)===codeKey(d.vigiModel))&&<ProductPhoto key={d.vigiModel} item={imported.find(a=>codeKey(a.codice)===codeKey(d.vigiModel))}/>}<div><small>MT: {d.mt} M · Vigi: {d.vigi} M — verifica ingombro nel fronte quadro.</small></div></div>}</td><td style={{padding:5,border:"1px solid #d5dce1",minWidth:200}}><select value={d.feed||""} onChange={e=>changeFeed(i,e.target.value)} style={{width:"100%"}}><option value="">DA ASSEGNARE</option>{MAIN_TYPES.includes(d.type)&&<><option value="rete">ENEL</option>{externalBoards.map(b=><option key={b.id} value={"board:"+b.id}>{upper(b.name)}</option>)}</>}{d.id!==mainId&&sheet.filter(a=>a.id!==d.id&&(a.name||a.id===mainId||a.id===d.feed)&&validFeed(sheet,d.id,a.id)).map(a=><option key={a.id} value={a.id}>{a.id===mainId?(a.name?"GENERALE QUADRO · "+a.name:"GENERALE QUADRO"):a.name||"DISPOSITIVO DA NOMINARE"}</option>)}</select></td><td style={{padding:5,border:"1px solid #d5dce1",width:120}}><input list="sections" value={d.cable} onChange={e=>editSheet(d.id,{cable:upper(e.target.value),sectionHint:""})} style={{width:100}}/>{d.sectionHint&&<small>{d.sectionHint}</small>}</td></tr>)}</tbody></table></div>{target&&<div style={{position:"fixed",inset:0,zIndex:1000,background:"#0007",display:"flex",alignItems:"center",justifyContent:"center",padding:10}}><div style={{background:"white",color:"#222",borderRadius:10,padding:12,width:"100%",maxWidth:680,maxHeight:"90vh",overflowY:"auto",boxSizing:"border-box"}}><div className="qbar"><b style={{flex:1}}>RICERCA: {target.name||upper(target.type)}</b><button onClick={()=>FilterRow(null)}>CHIUDI ✕</button></div><small>{upper(target.type)} · {mergedCatalog.length} ARTICOLI CARICATI</small><p>{catalogState}{localCatalog.length?" · "+localCatalog.length+" DA ESTENSIONE SONEPAR":""}</p><div className="qbar"><button onClick={()=>RetryCatalog(n=>n+1)}>RICARICA ARCHIVIO</button><button onClick={()=>Filters({text:""})}>AZZERA FILTRI</button></div><div className="qfields">{[["brand","MARCA"],["poles","POLI"],["amp","AMPERE"],...(["Magnetotermico","Magnetotermico differenziale",COMPOSITE].includes(target.type)?[["curve","CURVA"],["ka","POTERE INTERRUZIONE (kA)"]]:[]),...(["Differenziale","Magnetotermico differenziale","Blocco Vigi"].includes(target.type)?[["ma","SENSIBILITÀ (mA)"],["diff","TIPO DIFFERENZIALE"]]:[]),["series","SERIE"],["modules","MODULI"]].map(([key,label])=>{const values=[...new Set([...(key==="brand"?allBrands:relevant.filter(a=>filterMatches(a,key)).map(a=>a[key])),filters[key]].filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));return <label key={key}>{label}<select value={filters[key]||""} onChange={e=>Filters(f=>({...f,[key]:e.target.value}))}><option value="">TUTTI</option>{values.map(v=><option key={v} value={v}>{key==="poles"?poleLabel(v):v}</option>)}</select></label>})}<label>CODICE O DESCRIZIONE<input value={filters.text||""} onChange={e=>Filters(f=>({...f,text:upper(e.target.value)}))}/></label></div><h4>{results.length} CORRISPONDENZE</h4>{results.slice(0,80).map(a=><button key={a.codice} style={{display:"block",width:"100%",textAlign:"left",whiteSpace:"normal",margin:"5px 0",padding:8}} onClick={()=>applyTechnical(target,a)}><b>{upper(a.codice)}</b><br/>{upper(a.descrizione)}<br/><small>{a.brand} · {a.series} · {a.poles?poleLabel(a.poles):"POLI DA VERIFICARE"} · {a.amp?a.amp+" A":"AMPERE DA VERIFICARE"} {a.ka?" · "+a.ka+" kA":""}</small></button>)}{results.length>80&&<p>RESTRINGI I FILTRI PER VEDERE GLI ALTRI RISULTATI.</p>}{!results.length&&<p>NESSUNA CORRISPONDENZA CERTA. MODIFICA I FILTRI O USA LA RICERCA PER CODICE NEL FOGLIO.</p>}<p>DATI ESTRATTI DALLE DESCRIZIONI: VERIFICARE LA SCHEDA TECNICA. NESSUN CODICE ASSEGNATO SENZA CONFERMA.</p></div></div>}<datalist id="amps">{[1,2,4,6,10,13,16,20,25,32,40,50,63,80,100,125,160,200,250].map(n=><option key={n} value={n}/>)}</datalist><datalist id="sections">{["0,75","1","1,5","2,5","4","6","10","16","25","35","50","70","95","120","150","185","240",...[2,3,4,5].flatMap(n=>["1,5","2,5","4","6","10","16","25"].map(v=>n+"×"+v)),...archive.map(a=>upper(a.cable)).filter(Boolean)].filter((v,i,a)=>a.indexOf(v)===i).map(v=><option key={v} value={v}/>)}</datalist><div className="qbar"><button onClick={()=>{T("front");Sheet([])}}>ANNULLA</button><button className="qprimary" style={{flex:1}} onClick={saveSheet}>SALVA DATI → SCHEMA E FRONTE</button></div></>}
 {tab==="schema"&&<>{guided?<GuidedDevice key={guided._key} initial={guided} board={q} boards={externalBoards} catalog={mergedCatalog} imported={imported} memory={store.articleMemory||{}} onSave={guidedSave} onCancel={()=>{if(window.confirm("Annullare le modifiche della colonna?"))Guided(null)}} onCopy={d=>guidedOpen(d,true)} onDelete={guidedDelete} onFinish={finishSheet} renderSheet={renderSheet}/>:renderSheet(null)}{quick&&<QuickDevicePicker key={quick._key} base={quick} archive={archive} catalog={mergedCatalog} memory={store.articleMemory||{}} status={catalogState} onClose={()=>Quick(null)} onChoose={draft=>{Quick(null);Guided(draft)}}/>}<BoardBom board={q}/>{!guided&&<div className="qbar"><button onClick={()=>{reset();T("front")}}>FRONTE QUADRO</button><button onClick={()=>{reset();T("labels")}}>ETICHETTE</button></div>}</>}
 {tab==="labels"&&<><BrotherVirtualPrinter key={q.id} board={q} PrintLabel={PrintLabel}/><h3>STAMPA SU CARTA A4 / A3</h3><div className="qfields"><label>Modulo (mm)<input type="number" min="10" max="30" step=".1" value={q.mm} onChange={e=>Number(e.target.value)>0&&commit({mm:Number(e.target.value)})}/></label><label>Altezza (mm)<input type="number" min="6" max="40" step=".5" value={q.height} onChange={e=>Number(e.target.value)>0&&commit({height:Number(e.target.value)})}/></label><label>Formato<select value={q.paper} onChange={e=>commit({paper:e.target.value})}><option>A3</option><option>A4</option></select></label><button onClick={()=>window.print()}>Stampa 100%</button></div><style>{'@page{size:'+q.paper+' landscape;margin:8mm}'}</style><div className="qprint">{Array.from({length:q.rows},(_,r)=>{let cells=[];for(let c=0;c<q.cols;){const d=occ(r,c),w=d?.w||1;cells.push({c,w,name:d?.name||""});c+=w}let strips=[[]],sum=0;cells.forEach(cell=>{if(sum&&sum+cell.w*q.mm>(q.paper==="A4"?277:400)){strips.push([]);sum=0}strips.at(-1).push(cell);sum+=cell.w*q.mm});return <div key={r}>{strips.map((strip,i)=><div className="qstrip" key={i}>{strip.map(d=><div className="qprintcell" key={d.c} style={{width:d.w*q.mm+"mm",height:q.height+"mm"}}><PrintLabel text={d.name} max={Math.min(22,q.height*1.5)} width={Math.max(1,(d.w*q.mm-1.2)*96/25.4)} height={Math.max(1,(q.height-1.2)*96/25.4)}/></div>)}</div>)}</div>})}</div></>}
 <details style={{marginTop:10}}><summary>Altre funzioni del quadro</summary><div className="qbar"><button onClick={()=>{T("front");reset()}}>Fronte quadro</button><button onClick={()=>{T("schema");reset()}}>Schema unifilare</button><button onClick={()=>{T("labels");reset()}}>Etichette</button></div><div className="qfields"><label>Nome quadro<input key={q.id+"nome"} defaultValue={q.name} onBlur={e=>e.target.value.trim()&&commit({name:upper(e.target.value.trim())})}/></label><label>Cliente<input key={q.id+"cli"} defaultValue={q.cliente} onBlur={e=>{const n=customerName(e.target.value),matches=clients.filter(c=>customerName(c.nome)===n);sheetBoardPatch({cliente:n,clienteId:matches.length===1?matches[0].id:""})}}/></label><label>Cantiere<input key={q.id+"can"} defaultValue={q.cantiere} onBlur={e=>commit({cantiere:e.target.value})}/></label></div></details></>}
 <div className="qstatus" role="status">{msg}</div><p className="qhint">{session?"Archivio cloud del tuo account; controlla lo stato di sincronizzazione. Una cache è conservata su questo dispositivo.":"Quadri e archivio salvati su questo dispositivo. Accedi al cloud per sincronizzarli."}</p></div>
}
