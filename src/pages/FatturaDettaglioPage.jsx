import { useEffect, useState } from "react"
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
function InvoiceBody({fattura,righe}) {
  const operatori=righeOre(righe), materiali=righeMateriali(righe)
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

        <section className="invoice-section">
          <h3>Ore lavorate</h3>
          <table className="invoice-table invoice-hours">
            <colgroup><col style={{width:"15%"}}/><col/><col style={{width:"19%"}}/><col style={{width:"9%"}}/></colgroup>
            <thead><tr><th>Data</th><th>Descrizione intervento</th><th>Operatore</th><th className="invoice-number">Ore</th></tr></thead>
            <tbody>{operatori.map((o,i)=><tr key={i}>
              <td className="invoice-date">{formattaData(o.data)}</td><td>{o.descrizione||"-"}</td><td>{o.operatore||"Operatore"}</td><td className="invoice-number"><b>{o.ore} h</b></td>
            </tr>)}</tbody>
          </table>
          <div className="invoice-total">Totale ore: <b>{Number(operatori.reduce((n,o)=>n+Number(o.ore||0),0).toFixed(4))} h</b></div>
        </section>

        <section className="invoice-section">
          <h3>Materiali</h3>
          <table className="invoice-table invoice-materials">
            <colgroup><col style={{width:"8%"}}/><col style={{width:"19%"}}/><col/><col style={{width:"33%"}}/></colgroup>
            <thead><tr><th className="invoice-number">Q.tà</th><th>Codice</th><th>Descrizione</th><th>Codice a barre</th></tr></thead>
            <tbody>{materiali.map((m,i)=><tr key={i}>
              <td className="invoice-number">{m.quantita}</td>
              <td className="invoice-code">{m.codice||"-"}</td>
              <td>{m.materiale}</td>
              <td className="invoice-barcode"><BarcodeArticolo value={m.codice}/></td>
            </tr>)}</tbody>
          </table>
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
    if(!data || data.length<500) return rows
  }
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
    const lista=leggiCodaStampa()
    if(!salvaCodaStampa([...lista,String(id)])){alert("Impossibile salvare la lista di stampa in questo browser.");return}
    setInCoda(true)
    navigate("/storico-fatture")
  }
  function stampaPDF() {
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

  return (
    <div style={{ padding: 20 }}>

      <div style={{ marginBottom: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button disabled={!pronta} onClick={accoda} style={{background:"#198754",color:"white",fontWeight:700}}>{inCoda?"✓ Già controllata · Torna allo storico":"✓ Controllata · Aggiungi alla stampa"}</button>
        <button onClick={()=>navigate("/fattura/stampa-multipla")}>Pronte da stampare ({leggiCodaStampa().length})</button>
        <button disabled={!pronta} onClick={stampaPDF}>🖨 Stampa singola / PDF</button>
        <button disabled={!pronta} onClick={esportaExcel}>📥 Excel elegante</button>
        <button onClick={() => navigate("/storico-fatture")}>← Storico fatture</button>
      </div>

      {!pronta && <p role="status">{errore || "Caricamento documento…"}</p>}
      {pronta && <p style={{fontSize:13,color:"#555",margin:"0 0 10px"}}>Controlla il documento e aggiungilo alla lista di stampa quando è pronto. Gli interventi delle fatture già archiviate non si modificano da questa schermata.</p>}
      <div style={{textAlign:"center",fontSize:12,color:"#555",margin:"0 0 8px"}}>Anteprima A4 verticale · Margini laterali 1,5 cm</div>
      <div id="pdf">

        <InvoiceBody fattura={fattura} righe={righe}/>

      </div>

      <InvoiceStyles/>

    </div>
  )
}