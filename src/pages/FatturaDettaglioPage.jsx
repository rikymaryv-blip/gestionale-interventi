import { useEffect, useRef, useState } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { supabase } from "../supabaseClient"
import dayjs from "dayjs"
import ExcelJS from "exceljs"
import { saveAs } from "file-saver"

// Code 128 set B: codici articolo ASCII, checksum modulo 103 e quiet zone.
const barcodePatterns = "212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112".split(",")
function barcodeGeometry(value) {
  const code = String(value ?? "").trim()
  if (!code || !/^[\x20-\x7e]+$/.test(code) || code.length > 32) return null
  const data = [...code].map(c=>c.charCodeAt(0)-32)
  const check = (104 + data.reduce((sum,n,i)=>sum+n*(i+1),0))%103
  let x=10
  const bars=[]
  for(const n of [104,...data,check,106]){
    for(const [i,w] of [...barcodePatterns[n]].entries()){
      const width=Number(w)
      if(i%2===0)bars.push({x,width})
      x+=width
    }
  }
  return {code,bars,width:x+10}
}
function BarcodeArticolo({value}) {
  const g=barcodeGeometry(value)
  if(!g)return <span style={{fontSize:10,color:"#555"}}>{String(value??"").trim()?"Non codificabile":"—"}</span>
  return <svg role="img" aria-label={"Codice a barre "+g.code} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${g.width} 48`} width={Math.min(240,g.width*1.35)} height="36" preserveAspectRatio="none" style={{display:"block",maxWidth:"100%",background:"white"}}>
    <rect width={g.width} height="48" fill="white"/>
    {g.bars.map(b=><rect key={b.x} x={b.x} y="2" width={b.width} height="44" fill="black"/>)}
  </svg>
}
function barcodePng(value) {
  const g=barcodeGeometry(value)
  if(!g)return null
  const canvas=document.createElement("canvas")
  canvas.width=g.width*3;canvas.height=144
  const ctx=canvas.getContext("2d")
  if(!ctx)return null
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle="#000"
  for(const b of g.bars)ctx.fillRect(b.x*3,6,b.width*3,132)
  return {base64:canvas.toDataURL("image/png"),width:Math.min(235,g.width*1.35)}
}

const PRINT_QUEUE_KEY = "220v.fatture.controllate.v1"
export function leggiCodaStampa() {
  try {
    const data = JSON.parse(localStorage.getItem(PRINT_QUEUE_KEY) || "[]")
    return Array.isArray(data) ? [...new Set(data.filter(x=>typeof x==="string" || typeof x==="number").map(String))] : []
  } catch { return [] }
}
export function salvaCodaStampa(ids) {
  try {
    localStorage.setItem(PRINT_QUEUE_KEY, JSON.stringify([...new Set(ids.map(String))]))
    return true
  } catch { return false }
}
function formattaData(data) {
  return data ? dayjs(data).format("DD/MM/YYYY") : "-"
}
function righeOre(righe) {
  return righe.filter(r=>r.ore).sort((a,b)=>String(a.data||"").localeCompare(String(b.data||""))||String(a.operatore||"").localeCompare(String(b.operatore||"")))
}
function righeMateriali(righe) {
  return righe.filter(r=>r.quantita).sort((a,b)=>String(a.materiale||"").localeCompare(String(b.materiale||"")))
}
function totaleOre(righe){
  return Number(righe.reduce((n,r)=>n+Number(r.ore||0),0).toFixed(4))
}
function riepilogoOperatori(righe){
  const map=new Map()
  for(const r of righeOre(righe)){
    const nome=r.operatore||"Operatore"
    map.set(nome,(map.get(nome)||0)+Number(r.ore||0))
  }
  return [...map.entries()].sort(([a],[b])=>a.localeCompare(b,"it")).map(([nome,ore])=>({nome,ore:Number(ore.toFixed(4))}))
}
function raggruppaInterventi(righe){
  const map=new Map()
  for(const r of righe){
    // L'ID è il collegamento effettivo: non fondere interventi distinti dello stesso giorno.
    // Per le vecchie righe senza ID non è possibile ricostruire il collegamento con certezza.
    const key=r.intervento_id!=null?"id:"+String(r.intervento_id):"non-collegato:"+String(r.id??map.size)
    if(!map.has(key))map.set(key,{key,data:r.data,descrizione:r.descrizione||"",cantiere:r.cantiere_stampa||"",nonCollegato:r.intervento_id==null,righe:[]})
    const g=map.get(key)
    if(!g.descrizione&&r.descrizione)g.descrizione=r.descrizione
    if(!g.cantiere&&r.cantiere_stampa)g.cantiere=r.cantiere_stampa
    g.righe.push(r)
  }
  return [...map.values()].sort((a,b)=>String(a.data||"").localeCompare(String(b.data||""))||a.key.localeCompare(b.key,"it",{numeric:true}))
}
function TabellaMateriali({materiali}){
  return <table className="invoice-table invoice-materials">
    <colgroup><col style={{width:"8%"}}/><col style={{width:"19%"}}/><col/><col style={{width:"33%"}}/></colgroup>
    <thead><tr><th className="invoice-number">Q.tà</th><th>Codice</th><th>Descrizione</th><th>Codice a barre</th></tr></thead>
    <tbody>{materiali.map((m,i)=><tr key={m.id??i}>
      <td className="invoice-number">{m.quantita}</td>
      <td className="invoice-code">{m.codice||"-"}</td>
      <td>{m.materiale}</td>
      <td className="invoice-barcode"><BarcodeArticolo value={m.codice}/></td>
    </tr>)}</tbody>
  </table>
}
function InvoiceBody({fattura,righe,onModifica}) {
  const operatori=riepilogoOperatori(righe), interventi=raggruppaInterventi(righe)
  return <article className="invoice-document">
        <header className="invoice-head">
          <div className="invoice-company">
            <strong>F.LLI BATTISTUZZI SNC</strong><br />
            Via S. Giuseppe, 44 · 31015 Conegliano TV<br />
            info@fillibattistuzzi-impianti.com<br />
            Tel: 0438 411691
          </div>
          <div className="invoice-meta">
            
            <div><b>Data documento:</b> {formattaData(fattura?.data)}</div>
            <div><b>Cliente:</b> {fattura?.cliente_nome}</div>
          </div>
        </header>

        <section className="invoice-section invoice-summary">
          <h3>Riepilogo ore lavorate</h3>
          <table className="invoice-table">
            <colgroup><col/><col style={{width:"24%"}}/></colgroup>
            <thead><tr><th>Operatore</th><th className="invoice-number">Totale ore</th></tr></thead>
            <tbody>{operatori.map(o=><tr key={o.nome}><td>{o.nome}</td><td className="invoice-number">{o.ore} h</td></tr>)}</tbody>
            <tfoot><tr><td><b>TOTALE ORE</b></td><td className="invoice-number"><b>{totaleOre(righe)} h</b></td></tr></tfoot>
          </table>
        </section>

        <section className="invoice-section">
          <h3>Dettaglio interventi</h3>
          {interventi.map(g=>{
            const ore=riepilogoOperatori(g.righe), materiali=righeMateriali(g.righe)
            const interventoId=g.righe[0]?.intervento_id
            return <section className="invoice-intervento" key={g.key} id={onModifica&&interventoId!=null?"intervento-stampa-"+interventoId:undefined}>
              <div className="invoice-intervento-head">
                <div className="invoice-intervento-titolo">
                <div className="invoice-intervento-meta">
                  <b className="invoice-intervento-giorno">{formattaData(g.data)}</b>
                  {g.cantiere&&<span className="invoice-cantiere">Cantiere: <b>{g.cantiere}</b></span>}
                  {g.nonCollegato&&<span>Riga storica senza collegamento</span>}
                </div>
                <div className="invoice-intervento-desc">{g.descrizione||"Intervento"}</div>
                </div>
                <div className="invoice-intervento-dettagli">
                <div className="invoice-intervento-info">
                {ore.length>0&&<div className="invoice-operatori" aria-label="Operatori e ore lavorate">
                  {ore.map(o=><div key={o.nome} className="invoice-operatore-riga">
                    <span className="invoice-operatore-nome">{o.nome}</span>
                    <span className="invoice-operatore-ore">{o.ore} h</span>
                  </div>)}
                </div>}
                {!ore.length&&<div className="invoice-intervento-ore">Nessuna ora registrata</div>}
                </div>
                {onModifica&&interventoId!=null&&<button type="button" className="invoice-edit-button" disabled={!!fattura?.pagata} title={fattura?.pagata?"Fattura pagata: modifica bloccata":"Modifica questo intervento"} onClick={()=>onModifica(interventoId)}>✏️ Modifica intervento</button>}
                </div>
              </div>
              {materiali.length>0&&<div className="invoice-material-label">Materiali utilizzati</div>}
              {materiali.length>0?<TabellaMateriali materiali={materiali}/>:<div className="invoice-no-material">Nessun materiale registrato</div>}
            </section>
          })}
          {!interventi.length&&<p>Nessun intervento registrato.</p>}
        </section>

  </article>
}
function InvoiceStyles() {
  return <style>{`
          #pdf { background:white; box-sizing:border-box; margin:0 auto; color:#111; font-family:Arial,sans-serif; }
          @media screen {
            #pdf { width:210mm; max-width:100%; background:transparent; }
            #pdf .invoice-document { box-sizing:border-box; width:100%; min-height:297mm; padding:10mm min(15mm, 8vw); background:white; box-shadow:0 1px 5px #0002; }
            #pdf .invoice-document + .invoice-document { margin-top:16px; }
            #pdf .invoice-barcode svg { width:55mm; max-width:100%; height:8mm; }
            #pdf .invoice-intervento-dettagli { display:flex; align-items:center; gap:12px; justify-content:space-between; flex-wrap:wrap; }
            #pdf .invoice-intervento-info { flex:1 1 200px; min-width:0; }
            #pdf .invoice-edit-button { flex:0 0 auto; margin-left:auto; padding:7px 10px; border:1px solid #1e5290; border-radius:6px; background:#e8f1ff; color:#184b85; font-size:12px; font-weight:600; cursor:pointer; }
            #pdf .invoice-edit-button:disabled { opacity:.5; cursor:not-allowed; }
            #pdf .invoice-intervento { scroll-margin-top:85px; }
          }
          #pdf .invoice-head { display:flex; justify-content:space-between; align-items:flex-start; gap:18px; border-bottom:2px solid #222; padding-bottom:12px; margin-bottom:14px; }
          #pdf .invoice-company { font-size:12px; line-height:1.45; overflow-wrap:anywhere; }
          #pdf .invoice-meta { text-align:right; font-size:12px; line-height:1.45; min-width:35%; }
          #pdf .invoice-meta h2 { font-size:20px; margin:0 0 6px; }
          #pdf .invoice-section { margin:12px 0 0; }
          #pdf .invoice-section h3 { font-size:14px; margin:0 0 5px; }
          #pdf .invoice-table { width:100%; table-layout:fixed; border-collapse:collapse; font-size:12px; }
          #pdf .invoice-table th { text-align:left; border-bottom:1.5px solid #222; padding:5px 4px; background:#f3f4f6; }
          #pdf .invoice-table td { border-bottom:1px solid #d5d5d5; padding:5px 4px; vertical-align:middle; overflow-wrap:anywhere; }
          #pdf .invoice-table .invoice-number { text-align:right; white-space:nowrap; }
          #pdf .invoice-code { font-family:monospace; font-size:11px; }
          #pdf .invoice-total { text-align:right; font-size:12px; margin-top:5px; }
          #pdf .invoice-barcode svg { margin:auto; }
          #pdf .invoice-summary tfoot td { border-top:1.5px solid #222; background:#f3f4f6; }
          #pdf .invoice-intervento { margin:12px 0 0; padding-top:0; }
          #pdf .invoice-intervento-head { break-inside:avoid; page-break-inside:avoid; break-after:avoid; page-break-after:avoid; }
          #pdf .invoice-intervento-meta { display:flex; flex-wrap:wrap; gap:4px 14px; align-items:baseline; font-size:12px; }
          #pdf .invoice-cantiere { font-weight:600; }
          #pdf .invoice-intervento-titolo { background:#f3f4f6; border-top:1.5px solid #222; border-bottom:1px solid #d5d5d5; padding:5px 4px; margin-bottom:5px; box-sizing:border-box; width:100%; }
          #pdf .invoice-intervento-giorno { font-size:15px; font-weight:800; color:#111; }
          #pdf .invoice-intervento-desc { font-weight:800; font-size:15px; line-height:1.35; white-space:pre-wrap; overflow-wrap:anywhere; margin:3px 0 0; color:#111; }
          #pdf .invoice-intervento-ore { font-size:12px; margin:3px 0; overflow-wrap:anywhere; }
          #pdf .invoice-operatori { width:100%; max-width:290px; margin:5px 0 3px; }
          #pdf .invoice-operatore-riga { display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:2px 0; font-size:14px; line-height:1.35; font-weight:700; color:#111; }
          #pdf .invoice-operatore-nome { flex:1; min-width:0; overflow-wrap:anywhere; }
          #pdf .invoice-operatore-ore { min-width:48px; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
          #pdf .invoice-material-label { font-weight:600; font-size:11px; margin-top:5px; }
          #pdf .invoice-no-material { font-size:11px; color:#555; padding:2px 0; }
          @media print {
            @page { size:A4 portrait; margin:10mm 15mm; }
            html,body { margin:0 !important; padding:0 !important; background:white !important; }
            body:has(#pdf) *:has(#pdf) { margin:0 !important; padding:0 !important; width:auto !important; max-width:none !important; min-height:0 !important; height:auto !important; overflow:visible !important; position:static !important; background:white !important; box-shadow:none !important; display:block !important; }
            body:has(#pdf) *:has(#pdf) > :not(:has(#pdf)):not(#pdf) { display:none !important; }
            #pdf { position:static !important; box-sizing:border-box; width:100% !important; max-width:180mm !important; padding:0 !important; margin:0 auto !important; color:black !important; font-family:Arial,sans-serif; }
            #pdf .invoice-head { gap:4mm; padding-bottom:3mm; margin-bottom:4mm; break-inside:avoid; }
            #pdf .invoice-company, #pdf .invoice-meta { font-size:9pt; line-height:1.35; }
            #pdf .invoice-meta h2 { font-size:16pt; margin:0 0 2mm; }
            #pdf .invoice-section { margin-top:3mm; }
            #pdf .invoice-section h3 { font-size:10.5pt; margin:0 0 1.2mm; break-after:avoid; page-break-after:avoid; }
            #pdf .invoice-table { font-size:9pt; line-height:1.25; }
            #pdf .invoice-table th { font-size:8.5pt; padding:1.6mm 1mm; }
            #pdf .invoice-table td { padding:1.3mm 1mm; }
            #pdf .invoice-code { font-size:8.3pt; }
            #pdf .invoice-date { font-size:8.5pt; }
            #pdf .invoice-intervento { margin-top:3mm; padding-top:0; }
            #pdf .invoice-edit-button { display:none !important; }
            #pdf .invoice-intervento-head { display:block; }
            #pdf .invoice-intervento-meta, #pdf .invoice-intervento-ore { font-size:9pt; }
            #pdf .invoice-operatori { max-width:77mm; margin:1.3mm 0 1mm; }
            #pdf .invoice-operatore-riga { font-size:10.5pt; padding:.45mm 0; break-inside:avoid; }
            #pdf .invoice-operatore-ore { min-width:13mm; }
            #pdf .invoice-intervento-titolo { padding:1.3mm 1mm; margin-bottom:1mm; background:#f3f4f6; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            #pdf .invoice-intervento-giorno { font-size:11pt; font-weight:800; }
            #pdf .invoice-intervento-desc { font-size:11pt; font-weight:800; margin:.6mm 0 0; }
            #pdf .invoice-material-label, #pdf .invoice-no-material { font-size:8.5pt; }
            #pdf .invoice-intervento .invoice-table { margin-top:1mm; }
            #pdf .invoice-summary { break-inside:avoid; }
            #pdf .invoice-barcode svg { width:55mm; max-width:100%; height:8mm; }
            #pdf .invoice-total { font-size:9pt; margin-top:1.5mm; break-before:avoid; }
            #pdf .invoice-document + .invoice-document { break-before:page; page-break-before:always; }
            #pdf tr { break-inside:avoid; page-break-inside:avoid; }
            #pdf thead { display:table-header-group; }
          }
`}</style>
}
async function caricaRigheStampa(id) {
  const rows=[]
  for(let offset=0;;offset+=500) {
    const {data,error}=await supabase.from("fatture_righe").select("*").eq("fattura_id",id).order("id").range(offset,offset+499)
    if(error) throw error
    rows.push(...(data||[]))
    if(!data || data.length<500) break
  }
  // Il cantiere non è memorizzato nella copia storica delle righe:
  // recupera il nome dall'intervento collegato, senza alterare ore o materiali storici.
  const ids=[...new Set(rows.filter(r=>r.intervento_id!=null).map(r=>r.intervento_id))]
  const cantieri=new Map()
  for(let p=0;p<ids.length;p+=100){
    const {data,error}=await supabase.from("interventi").select("id,cantieri(nome)").in("id",ids.slice(p,p+100))
    if(error){console.warn("Cantiere non disponibile per la stampa",error.message);continue}
    for(const i of data||[])if(i.cantieri?.nome)cantieri.set(String(i.id),i.cantieri.nome)
  }
  return rows.map(r=>({...r,cantiere_stampa:cantieri.get(String(r.intervento_id))||""}))
}

const PENDING_KEY="220v.fatture.modifica-pendente.v1"
function pendenti(){
  try{const a=JSON.parse(localStorage.getItem(PENDING_KEY)||"[]");return Array.isArray(a)?a.map(String):[]}catch{return []}
}
function segnaPendente(id,val){
  try{localStorage.setItem(PENDING_KEY,JSON.stringify([...new Set([...pendenti().filter(x=>x!==String(id)),...(val?[String(id)]:[])])]));return true}catch{return false}
}
async function datiIntervento(id){
  const [a,b,c,d]=await Promise.all([
    supabase.from("interventi").select("*,clienti(nome)").eq("id",id).single(),
    supabase.from("ore_operatori").select("*").eq("intervento_id",id).order("id"),
    supabase.from("materiali_bollettino").select("*").eq("intervento_id",id).order("id"),
    supabase.from("operatori").select("id,nome").order("nome")
  ])
  for(const x of [a,b,c,d])if(x.error)throw x.error
  return {intervento:a.data,ore:b.data||[],materiali:c.data||[],operatori:d.data||[]}
}
async function verificaScrittura(query,numero){
  const {data,error}=await query.select("id")
  if(error)throw error
  if(!data||data.length!==numero)throw Error("Salvataggio non confermato dal database.")
}
async function aggiornaRighe(tabella,filtro,precedenti,nuove){
  // Mantiene gli ID delle righe esistenti. Inserisce o rimuove solo il necessario.
  for(let n=0;n<Math.min(precedenti.length,nuove.length);n++){
    let q=supabase.from(tabella).update(nuove[n]).eq("id",precedenti[n].id)
    for(const [k,v] of Object.entries(filtro))q=q.eq(k,v)
    await verificaScrittura(q,1)
  }
  if(nuove.length>precedenti.length)await verificaScrittura(supabase.from(tabella).insert(nuove.slice(precedenti.length)),nuove.length-precedenti.length)
  if(precedenti.length>nuove.length){
    const ids=precedenti.slice(nuove.length).map(x=>x.id)
    let q=supabase.from(tabella).delete().in("id",ids)
    for(const [k,v] of Object.entries(filtro))q=q.eq(k,v)
    await verificaScrittura(q,ids.length)
  }
}
function EditorInterventoFattura({fattura,interventoId,onChiudi,onSalvato}){
  const [form,setForm]=useState(null),[operatori,setOperatori]=useState([])
  const [errore,setErrore]=useState(""),[saving,setSaving]=useState(false),[iniziato,setIniziato]=useState(false)
  useEffect(()=>{
    let attiva=true
    datiIntervento(interventoId).then(d=>{
      if(!attiva)return
      if(d.intervento.clienti?.nome!==fattura.cliente_nome)throw Error("Il cliente dell’intervento non coincide con la fattura.")
      setOperatori(d.operatori)
      setForm({data:String(d.intervento.data||"").slice(0,10),descrizione:d.intervento.descrizione||"",ore:d.ore.map(o=>({operatore_id:String(o.operatore_id||""),ore:o.ore})),materiali:d.materiali.map(m=>({codice:m.codice||"",descrizione:m.descrizione||"",quantita:m.quantita??1}))})
    }).catch(e=>{if(attiva)setErrore(e.message||"Intervento non disponibile")})
    return()=>{attiva=false}
  },[interventoId,fattura.cliente_nome])
  const cambia=(campo,val)=>setForm(f=>({...f,[campo]:val}))
  function modificaRiga(campo,index,key,value){setForm(f=>({...f,[campo]:f[campo].map((x,i)=>i===index?{...x,[key]:value}:x)}))}
  function rimuovi(campo,index){setForm(f=>({...f,[campo]:f[campo].filter((_,i)=>i!==index)}))}
  async function salva(){
    if(saving||!form)return
    if(!form.data||!form.descrizione.trim()){setErrore("Inserisci data e descrizione.");return}
    if(form.ore.some(o=>!operatori.some(x=>String(x.id)===String(o.operatore_id))||!Number.isFinite(Number(o.ore))||Number(o.ore)<=0)){setErrore("Controlla operatore e ore di ogni riga.");return}
    if(form.materiali.some(m=>!m.descrizione.trim()&&!m.codice.trim()||m.codice!=="BOLLA"&&(!Number.isFinite(Number(m.quantita))||Number(m.quantita)<=0))){setErrore("Controlla codice, descrizione e quantità dei materiali.");return}
    if(!form.ore.length&&!form.materiali.some(m=>m.codice!=="BOLLA")){setErrore("Mantieni almeno una riga di ore o materiali fatturabili.");return}
    setSaving(true);setErrore("")
    try{
      const {data:f,error:ef}=await supabase.from("fatture").select("*").eq("id",fattura.id).single()
      if(ef||!f||f.pagata)throw Error("Fattura non modificabile o già pagata.")
      const {data:collegamenti,error:ec}=await supabase.from("fatture_righe").select("*").eq("intervento_id",interventoId).order("id")
      if(ec)throw ec
      if(!collegamenti?.length||collegamenti.some(x=>String(x.fattura_id)!==String(f.id)))throw Error("Intervento non collegato in modo univoco a questa fattura. Controlla eventuali doppie fatturazioni.")
      const d=await datiIntervento(interventoId)
      if(d.intervento.clienti?.nome!==f.cliente_nome)throw Error("Il cliente dell’intervento è cambiato.")
      if(!salvaCodaStampa(leggiCodaStampa().filter(x=>x!==String(f.id)))||!segnaPendente(f.id,true))throw Error("Impossibile salvare lo stato della revisione nel browser.")
      setIniziato(true)
      const ore=form.ore.map(o=>({intervento_id:d.intervento.id,operatore_id:d.operatori.find(x=>String(x.id)===String(o.operatore_id)).id,ore:Number(o.ore)}))
      const materiali=form.materiali.map(m=>({intervento_id:d.intervento.id,codice:m.codice.trim(),descrizione:m.descrizione.trim(),quantita:m.codice==="BOLLA"?0:Number(m.quantita)}))
      await verificaScrittura(supabase.from("interventi").update({data:form.data,descrizione:form.descrizione.trim()}).eq("id",interventoId),1)
      await aggiornaRighe("ore_operatori",{intervento_id:interventoId},d.ore,ore)
      await aggiornaRighe("materiali_bollettino",{intervento_id:interventoId},d.materiali,materiali)
      const base={fattura_id:f.id,intervento_id:d.intervento.id,data:form.data,descrizione:form.descrizione.trim()}
      const righeO=ore.map(o=>({...base,operatore:d.operatori.find(x=>String(x.id)===String(o.operatore_id))?.nome||"Operatore",ore:o.ore}))
      const righeM=materiali.map(m=>({...base,codice:m.codice,materiale:m.descrizione,quantita:m.quantita}))
      const vecchieO=collegamenti.filter(x=>x.ore!=null)
      const vecchieM=collegamenti.filter(x=>x.ore==null)
      // Non cancellare l’ultimo collegamento prima di aver salvato l'altro tipo.
      if(righeO.length)await aggiornaRighe("fatture_righe",{fattura_id:f.id,intervento_id:interventoId},vecchieO,righeO)
      if(righeM.length)await aggiornaRighe("fatture_righe",{fattura_id:f.id,intervento_id:interventoId},vecchieM,righeM)
      if(!righeO.length)await aggiornaRighe("fatture_righe",{fattura_id:f.id,intervento_id:interventoId},vecchieO,[])
      if(!righeM.length)await aggiornaRighe("fatture_righe",{fattura_id:f.id,intervento_id:interventoId},vecchieM,[])
      await onSalvato()
      if(!segnaPendente(f.id,false))throw Error("Impossibile chiudere la revisione.")
      onChiudi()
    }catch(e){setErrore("Salvataggio non completato: "+(e.message||"errore")+". Riprova prima di stampare.");}
    finally{setSaving(false)}
  }
  const input={width:"100%",boxSizing:"border-box",padding:7,minWidth:0}
  return <section style={{padding:14,background:"white",border:"1px solid #bbb",borderRadius:8}}>
    <h3>Modifica intervento #{interventoId} · {fattura.cliente_nome}</h3>
    <p>Le modifiche aggiornano l’intervento originale e questa fattura. Il cliente, il cantiere e lo stato di archiviazione non vengono cambiati.</p>
    {errore&&<p role="alert" style={{color:"#a22"}}>{errore}</p>}
    {!form?<p>{errore?"Impossibile aprire l’intervento.":"Caricamento…"}</p>:<fieldset disabled={saving} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <label>Data<input style={input} type="date" value={form.data} onChange={e=>cambia("data",e.target.value)}/></label>
      <label>Descrizione<textarea style={input} rows={4} value={form.descrizione} onChange={e=>cambia("descrizione",e.target.value)}/></label>
      <h4>Operatori e ore</h4>
      {form.ore.map((o,i)=><div key={i} style={{display:"grid",gridTemplateColumns:"minmax(120px,1fr) 85px auto",gap:6,marginBottom:6}}>
        <select aria-label="Operatore" style={input} value={o.operatore_id} onChange={e=>modificaRiga("ore",i,"operatore_id",e.target.value)}><option value="">Scegli operatore</option>{operatori.map(x=><option key={x.id} value={String(x.id)}>{x.nome}</option>)}</select>
        <input aria-label="Ore" style={input} type="number" min="0.01" step="any" value={o.ore} onChange={e=>modificaRiga("ore",i,"ore",e.target.value)}/>
        <button onClick={()=>rimuovi("ore",i)}>Elimina</button>
      </div>)}
      <button onClick={()=>cambia("ore",[...form.ore,{operatore_id:"",ore:1}])}>＋ Operatore</button>
      <h4>Materiali</h4>
      {form.materiali.map((m,i)=><div key={i} style={{borderBottom:"1px solid #ddd",padding:"7px 0",display:"grid",gridTemplateColumns:"minmax(90px,1fr) minmax(140px,2fr) 75px auto",gap:6}}>
        <input aria-label="Codice" placeholder="Codice" style={input} value={m.codice} onChange={e=>modificaRiga("materiali",i,"codice",e.target.value)}/>
        <input aria-label="Descrizione materiale" placeholder="Descrizione" style={input} value={m.descrizione} onChange={e=>modificaRiga("materiali",i,"descrizione",e.target.value)}/>
        <input aria-label="Quantità" style={input} type="number" min="0" step="any" value={m.quantita} onChange={e=>modificaRiga("materiali",i,"quantita",e.target.value)}/>
        <button onClick={()=>rimuovi("materiali",i)}>Elimina</button>
      </div>)}
      <button onClick={()=>cambia("materiali",[...form.materiali,{codice:"",descrizione:"",quantita:1}])}>＋ Materiale</button>
    </fieldset>}
    <div style={{display:"flex",gap:8,flexWrap:"wrap",paddingTop:14}}>
      <button disabled={!form||saving} onClick={salva} style={{background:"#198754",color:"white",fontWeight:700}}>{saving?"Salvataggio…":"Salva intervento e aggiorna fattura"}</button>
      <button disabled={saving||iniziato} onClick={onChiudi}>Annulla / Torna alla fattura</button>
    </div>
    {iniziato&&errore&&<p>Alcune operazioni potrebbero essere già salvate. La stampa di questa fattura è sospesa fino al completamento della revisione.</p>}
  </section>
}

function StampaMultipla() {
  const navigate=useNavigate()
  const [ids,setIds]=useState(leggiCodaStampa)
  const [documenti,setDocumenti]=useState([])
  const [loading,setLoading]=useState(true)
  const [errore,setErrore]=useState("")
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let attiva=true
    setLoading(true);setErrore("");setDocumenti([])
    async function carica(){
      const docs=[]
      for(const id of ids){
        if(pendenti().includes(String(id)))throw Error("Fattura "+id+" in revisione: completare il salvataggio prima della stampa.")
        const {data:f,error}=await supabase.from("fatture").select("*").eq("id",id).single()
        if(error||!f) throw Error("Documento "+id+" non disponibile. Rimuovilo dalla lista oppure riprova.")
        const righe=await caricaRigheStampa(id)
        if(!attiva)return
        docs.push({fattura:f,righe})
      }
      if(attiva){setDocumenti(docs);setLoading(false)}
    }
    carica().catch(e=>{if(attiva){setErrore(e.message||"Errore caricamento documenti");setLoading(false)}})
    return()=>{attiva=false}
  },[ids,retry])
  function rimuovi(id) {
    const next=ids.filter(x=>x!==String(id))
    if(!salvaCodaStampa(next)){alert("Impossibile salvare la lista.");return}
    setIds(next)
  }
  function svuota(){
    if(!window.confirm("Confermi di aver terminato la stampa? I documenti restano nello storico."))return
    if(!salvaCodaStampa([])){alert("Impossibile salvare la lista.");return}
    setIds([])
  }
  const pronta=!loading&&!errore&&ids.length>0&&documenti.length===ids.length
  return <div style={{padding:16}}>
    <h2>Fatture pronte da stampare ({ids.length})</h2>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
      <button onClick={()=>navigate("/storico-fatture")}>← Storico fatture</button>
      <button disabled={!pronta} onClick={()=>window.print()} style={{background:"#198754",color:"white",fontWeight:700}}>🖨 STAMPA TUTTE / PDF ({ids.length})</button>
      <button disabled={!ids.length||loading} onClick={svuota}>Svuota dopo la stampa</button>
      <button disabled={loading} onClick={()=>setRetry(n=>n+1)}>Aggiorna</button>
    </div>
    <p>Un solo dialogo di stampa. Ogni documento inizia su un nuovo foglio. La lista rimane salvata su questo browser finché non la svuoti.</p>
    {ids.map(id=><div key={id} style={{display:"flex",gap:8,alignItems:"center",padding:8,borderBottom:"1px solid #ddd",flexWrap:"wrap"}}><b style={{flex:1}}>#{id} · {documenti.find(d=>String(d.fattura.id)===id)?.fattura.cliente_nome||""}</b><button onClick={()=>navigate("/fattura/"+id)}>Controlla</button><button onClick={()=>rimuovi(id)}>Rimuovi dalla lista</button></div>)}
    {loading&&<p role="status">Caricamento documenti…</p>}
    {errore&&<p role="alert" style={{color:"#a22"}}>{errore}</p>}
    {!ids.length&&<p>Nessun documento in lista. Apri una fattura e aggiungila dopo il controllo.</p>}
    {pronta&&<div id="pdf">{documenti.map(d=><InvoiceBody key={d.fattura.id} {...d}/>)}</div>}
    <InvoiceStyles/>
  </div>
}
export default function FatturaDettaglioPage() {
  const {id}=useParams()
  return id==="stampa-multipla"?<StampaMultipla/>:<FatturaSingola key={id}/>
}
function FatturaSingola() {

  const { id } = useParams()
  const navigate = useNavigate()
  const [errore, setErrore] = useState("")
  const [pronta, setPronta] = useState(false)
  const [inCoda,setInCoda]=useState(()=>leggiCodaStampa().includes(String(id)))
  const [interventoEdit,setInterventoEdit]=useState(null)
  const ritornoIntervento=useRef(null)
  function apriModifica(idIntervento){
    ritornoIntervento.current=idIntervento
    setInterventoEdit(idIntervento)
    window.scrollTo(0,0)
  }
  useEffect(()=>{
    if(interventoEdit==null&&pronta&&ritornoIntervento.current!=null){
      const target=document.getElementById("intervento-stampa-"+ritornoIntervento.current)
      if(target){target.scrollIntoView({block:"start"});ritornoIntervento.current=null}
    }
  },[interventoEdit,pronta])
  const [pending,setPending]=useState(()=>pendenti().includes(String(id)))

  const [fattura, setFattura] = useState(null)
  const [righe, setRighe] = useState([])

  useEffect(() => {
    let attiva = true
    setPronta(false)
    setErrore("")
    load(() => attiva).catch(() => { if (attiva) setErrore("Impossibile caricare il documento. Riprova aggiornando la pagina.") })
    return () => { attiva = false }
  }, [id])

  async function load(attiva) {

    const { data: f, error: erroreFattura } = await supabase
      .from("fatture")
      .select("*")
      .eq("id", id)
      .single()

    const r = await caricaRigheStampa(id)

    if (!attiva()) return
    if (erroreFattura || !f) throw new Error("Documento non disponibile")
    setFattura(f)
    setRighe(r || [])
    setPronta(true)
  }

  function accoda(){
    if(pendenti().includes(String(id))){alert("Completa prima la revisione.");return}
    const lista=leggiCodaStampa()
    if(!salvaCodaStampa([...lista,String(id)])){alert("Impossibile salvare la lista di stampa in questo browser.");return}
    setInCoda(true)
    navigate("/storico-fatture")
  }
  function stampaPDF() {
    if(pendenti().includes(String(id))){alert("Completa prima la revisione.");return}
    window.print()
  }

  function formattaData(data) {
    if (!data) return "-"
    return dayjs(data).format("DD/MM/YYYY")
  }

  const operatori = righe
    .filter(r => r.ore)
    .sort((a, b) => {
      if (a.data === b.data) return String(a.operatore || "").localeCompare(String(b.operatore || ""))
      return String(a.data || "").localeCompare(String(b.data || ""))
    })

  const materiali = righe
    .filter(r => r.quantita)
    .sort((a, b) => String(a.materiale || "").localeCompare(String(b.materiale || "")))

  async function esportaExcel() {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet("Fattura")

    ws.pageSetup = {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2
      }
    }

    ws.columns = [
      { key: "data", width: 14 },
      { key: "descrizione", width: 65 },
      { key: "operatore", width: 24 },
      { key: "ore", width: 10 },
      { key: "qta", width: 10 },
      { key: "codice", width: 22 },
      { key: "materiale", width: 55 },
      { key: "barcode", width: 36 }
    ]

    ws.mergeCells("A1:H1")
    ws.getCell("A1").value = "F.LLI BATTISTUZZI SNC"
    ws.getCell("A1").font = { bold: true, size: 18, color: { argb: "FF1F4E78" } }
    ws.getCell("A1").alignment = { horizontal: "center" }

    ws.mergeCells("A2:H2")
    ws.getCell("A2").value = "FATTURA / RIEPILOGO INTERVENTI"
    ws.getCell("A2").font = { bold: true, size: 15 }
    ws.getCell("A2").alignment = { horizontal: "center" }

    ws.getCell("A4").value = "Data documento:"
    ws.getCell("B4").value = formattaData(fattura?.data)
    ws.getCell("A5").value = "Cliente:"
    ws.getCell("B5").value = fattura?.cliente_nome || "-"

    ws.getCell("A4").font = { bold: true }
    ws.getCell("A5").font = { bold: true }

    let row = 7

    ws.mergeCells(`A${row}:H${row}`)
    ws.getCell(`A${row}`).value = "ORE LAVORATE"
    ws.getCell(`A${row}`).font = { bold: true, color: { argb: "FFFFFFFF" } }
    ws.getCell(`A${row}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } }
    row++

    ws.getRow(row).values = ["Data", "Descrizione", "Operatore", "Ore"]
    for (let c = 1; c <= 4; c++) stileHeader(ws.getRow(row).getCell(c))
    row++

    let ultimaData = ""

    operatori.forEach(o => {
      const dataIt = formattaData(o.data)

      if (ultimaData && ultimaData !== dataIt) {
        row++
      }

      ws.getCell(`A${row}`).value = dataIt
      ws.getCell(`B${row}`).value = o.descrizione || "-"
      ws.getCell(`C${row}`).value = o.operatore || "Operatore"
      ws.getCell(`D${row}`).value = Number(o.ore || 0)

      stileNormale(ws.getCell(`A${row}`), "center")
      stileNormale(ws.getCell(`B${row}`), "left")
      stileNormale(ws.getCell(`C${row}`), "center")
      stileNormale(ws.getCell(`D${row}`), "center")

      ws.getRow(row).height = 32

      ultimaData = dataIt
      row++
    })

    const totaleOre = operatori.reduce((tot, r) => tot + Number(r.ore || 0), 0)

    row++
    ws.mergeCells(`A${row}:C${row}`)
    ws.getCell(`A${row}`).value = "TOTALE ORE"
    ws.getCell(`D${row}`).value = totaleOre
    stileTotale(ws.getCell(`A${row}`))
    stileTotale(ws.getCell(`D${row}`))
    row += 3

    ws.mergeCells(`A${row}:H${row}`)
    ws.getCell(`A${row}`).value = "MATERIALI"
    ws.getCell(`A${row}`).font = { bold: true, color: { argb: "FFFFFFFF" } }
    ws.getCell(`A${row}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } }
    row++

    ws.getRow(row).values = ["", "", "", "", "Qta", "Codice", "Descrizione materiale", "Codice a barre"]
    for (let c = 5; c <= 8; c++) stileHeader(ws.getRow(row).getCell(c))
    row++

    materiali.forEach(m => {
      ws.getCell(`E${row}`).value = Number(m.quantita || 0)
      ws.getCell(`F${row}`).value = m.codice || "-"
      ws.getCell(`G${row}`).value = m.materiale || "-"

      stileNormale(ws.getCell(`E${row}`), "center")
      stileNormale(ws.getCell(`F${row}`), "center")
      stileNormale(ws.getCell(`G${row}`), "left")

      stileNormale(ws.getCell(`H${row}`), "center")
      const barcode=barcodePng(m.codice)
      if(barcode){
        const imageId=wb.addImage({base64:barcode.base64,extension:"png"})
        ws.addImage(imageId,{tl:{col:7.06,row:row-1+0.12},ext:{width:barcode.width,height:36},editAs:"oneCell"})
      }else if(String(m.codice??"").trim()){
        ws.getCell(`H${row}`).value="Non codificabile"
      }
      ws.getRow(row).height = 38
      row++
    })

    ws.pageSetup.printArea = `A1:H${row}`

    const buffer = await wb.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    })

    const nomeFile = `Fattura_${fattura?.id || id}_${fattura?.cliente_nome || "cliente"}.xlsx`
      .replaceAll(" ", "_")
      .replaceAll("/", "-")

    saveAs(blob, nomeFile)
  }

  function stileHeader(cell) {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } }
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
    cell.border = bordo("FF1F4E78")
  }

  function stileNormale(cell, horizontal = "left") {
    cell.alignment = { horizontal, vertical: "middle", wrapText: true }
    cell.border = bordo("FFD0D7DE")
  }

  function stileTotale(cell) {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF198754" } }
    cell.alignment = { horizontal: "center", vertical: "middle" }
    cell.border = bordo("FF198754")
  }

  function bordo(colore) {
    return {
      top: { style: "thin", color: { argb: colore } },
      left: { style: "thin", color: { argb: colore } },
      bottom: { style: "thin", color: { argb: colore } },
      right: { style: "thin", color: { argb: colore } }
    }
  }

  const interventiCollegati=[...new Map(righe.filter(x=>x.intervento_id!=null).map(x=>[String(x.intervento_id),x])).values()]
  if(interventoEdit)return <div style={{padding:12}}><EditorInterventoFattura fattura={fattura} interventoId={interventoEdit} onSalvato={()=>load(()=>true)} onChiudi={()=>{setInterventoEdit(null);setPending(pendenti().includes(String(id)));setInCoda(leggiCodaStampa().includes(String(id)))}}/></div>
  return (
    <div style={{ padding: 20 }}>

      <div style={{ marginBottom: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button disabled={!pronta||pending} onClick={accoda} style={{background:"#198754",color:"white",fontWeight:700}}>{inCoda?"✓ Già controllata · Torna allo storico":"✓ Controllata · Aggiungi alla stampa"}</button>
        <button onClick={()=>navigate("/fattura/stampa-multipla")}>Pronte da stampare ({leggiCodaStampa().length})</button>
        <button disabled={!pronta||pending} onClick={stampaPDF}>🖨 Stampa singola / PDF</button>
        <button disabled={!pronta||pending} onClick={esportaExcel}>📥 Excel elegante</button>
        <button onClick={() => navigate("/storico-fatture")}>← Storico fatture</button>
      </div>

      {!pronta && <p role="status">{errore || "Caricamento documento…"}</p>}
      {pronta && <p style={{fontSize:13,color:"#555",margin:"0 0 10px"}}>Controlla il documento, modifica gli interventi se necessario e aggiungilo alla lista di stampa quando è pronto.</p>}
      {pending&&<p role="alert" style={{color:"#a22"}}>Revisione non completata: riapri l’intervento e salva prima di stampare.</p>}
      {pronta&&fattura?.pagata&&<p>Fattura pagata: gli interventi sono protetti dalle modifiche.</p>}
      {pronta&&pending&&<section style={{background:"#fff",border:"1px solid #d5dbe2",padding:12,borderRadius:8,marginBottom:16}}>
        <h3 style={{marginTop:0}}>Interventi collegati ({interventiCollegati.length})</h3>
        {fattura?.pagata&&<p>Fattura pagata: gli interventi sono protetti dalle modifiche.</p>}
        {interventiCollegati.map(i=><div key={i.intervento_id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderTop:"1px solid #ddd",flexWrap:"wrap"}}><div style={{flex:1,minWidth:180}}><b>{formattaData(i.data)}</b> · {i.descrizione||"Intervento"}</div><button disabled={!!fattura?.pagata} style={{background:"#245c96",color:"white"}} onClick={()=>apriModifica(i.intervento_id)}>✏️ Modifica intervento</button></div>)}
        {!interventiCollegati.length&&<p>Nessun intervento collegato al documento.</p>}
      </section>}
      <div style={{textAlign:"center",fontSize:12,color:"#555",margin:"0 0 8px"}}>Anteprima A4 verticale · Margini laterali 1,5 cm</div>
      {!pending&&<div id="pdf">
        <InvoiceBody fattura={fattura} righe={righe} onModifica={pronta?apriModifica:undefined}/>
      </div>}

      <InvoiceStyles/>

    </div>
  )
}