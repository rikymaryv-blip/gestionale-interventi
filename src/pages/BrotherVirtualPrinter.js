import React, { useState } from "react"

// PT-P710BT/TZe, 180 dpi raster reference: 70, 112 and 128 printable dots.
// A single label must be at least 25 mm long. The simulated 2 mm end
// allowance is a planning choice, not a measured printer feed/cut offset.
export const BROTHER_TAPES = {12: 9.9, 18: 15.8, 24: 18.1}
const MIN_LENGTH = 25
const END_ALLOWANCE = 2
const mm = x => Math.round(x * 100) / 100
const fmt = x => String(mm(x)).replace(".", ",")
const h = React.createElement

export function buildBrotherJob(board, tape, scope, chosenId) {
  const pitch = Number(board.mm)
  const cols = Number(board.cols)
  const rows = Number(board.rows)
  if (!(pitch >= 10 && pitch <= 30) || !Number.isInteger(cols) || cols < 1 || cols > 48 || !Number.isInteger(rows) || rows < 1 || rows > 12 || !BROTHER_TAPES[tape]) {
    return {strips: [], error: "CONTROLLA DIMENSIONI QUADRO E NASTRO."}
  }
  const devices = [...(board.devices || [])].sort((a,b) => a.r-b.r || a.c-b.c)
  const valid = d => Number.isInteger(d.r) && d.r >= 0 && d.r < rows && Number.isInteger(d.c) && d.c >= 0 && Number.isInteger(d.w) && d.w > 0 && d.c+d.w <= cols
  if (devices.some(d => !valid(d))) return {strips: [], error: "CONTROLLA POSIZIONI E MODULI DEI DISPOSITIVI."}
  const text = d => String(d.name || "").trim().toUpperCase()
  const cell = (d, w) => ({id: d?.id || null, text: d ? text(d) : "", width: mm(w * pitch), modules: w})
  const strips = []
  const makeStrip = (r, cells) => {
    const target = mm(cells.reduce((sum,c) => sum+c.width,0))
    const length = mm(Math.max(MIN_LENGTH, target + 2 * END_ALLOWANCE))
    strips.push({row: r+1, cells, target, length, left: END_ALLOWANCE, right: mm(length-target-END_ALLOWANCE)})
  }
  if (scope === "single") {
    const d = devices.find(d => d.id === chosenId)
    if (d && text(d)) makeStrip(d.r,[cell(d,d.w)])
  } else {
    for (let r=0; r<rows; r++) {
      const row = devices.filter(d => d.r === r)
      if (!row.some(d => text(d))) continue
      const cells = []
      let pos = 0
      for (const d of row) {
        if (d.c < pos) return {strips: [], error: "DISPOSITIVI SOVRAPPOSTI: CONTROLLA IL FRONTE QUADRO."}
        if (d.c > pos) cells.push(cell(null,d.c-pos))
        cells.push(cell(d,d.w))
        pos = d.c+d.w
      }
      if (pos < cols) cells.push(cell(null,cols-pos))
      makeStrip(r,cells)
    }
  }
  return {strips, tape, printable: BROTHER_TAPES[tape], pitch, scope,
    labels: strips.reduce((n,s) => n+s.cells.filter(c=>c.text).length,0),
    plannedLength: mm(strips.reduce((n,s)=>n+s.length,0)),
    unnamed: devices.filter(d=>!text(d)).length,
    error: ""}
}

const SAMPLE = {name:"QUADRO DIMOSTRATIVO",mm:18,rows:1,cols:6,devices:[
  {id:"demo-1",r:0,c:0,w:1,name:"LUCI"},
  {id:"demo-2",r:0,c:1,w:2,name:"PRESE CUCINA"},
  {id:"demo-3",r:0,c:4,w:2,name:"CLIMATIZZATORE"}
]}
const box = {border:"1px solid #9ebde0",borderRadius:8,padding:12,margin:"12px 0",background:"#fff"}
const notice = {background:"#fff4d8",color:"#684c00",borderRadius:6,padding:8,fontSize:13}
const small = {display:"block",fontSize:12,color:"#546679",margin:"5px 0"}
const ppx = 96/25.4
const field = (label,control) => h("label",null,label,control)
const option = (value,label) => h("option",{key:value,value},label)

export default function BrotherVirtualPrinter({board, PrintLabel}) {
  const [tape, setTape] = useState([12,18,24].includes(Number(board.height)) ? Number(board.height) : 12)
  const [scope,setScope] = useState("all")
  const [selected,setSelected] = useState("")
  const [demo,setDemo] = useState(false)
  const [result,setResult] = useState(null)
  const target = demo ? SAMPLE : board
  const devices = (target.devices||[]).filter(d=>String(d.name||"").trim()).sort((a,b)=>a.r-b.r||a.c-b.c)
  const sel = devices.some(d=>d.id===selected) ? selected : devices[0]?.id || ""
  const job = buildBrotherJob(target,tape,scope,sel)
  const usable = !job.error && job.labels > 0
  const jobKey = JSON.stringify([demo,tape,scope,sel,job.strips])
  const isCurrent = result && result.key===jobKey
  function simulate() {
    if (!usable) return
    setResult({key:jobKey,labels:job.labels,strips:job.strips.length,length:job.plannedLength})
  }
  function preview(strip,index) {
    const trim = (width,key) => h("div",{key,title:"Margine da rifilare",style:{width:width+"mm",height:tape+"mm",flex:"none",background:"repeating-linear-gradient(45deg,#d9e1e9,#d9e1e9 2px,#eef2f5 2px,#eef2f5 5px)"}})
    return h("div",{key:index,style:{marginBottom:14}},
      h("div",{style:{fontWeight:650,marginBottom:5}},"FILA "+strip.row+" · "+fmt(strip.target)+" mm utili · "+fmt(strip.length)+" mm simulati"),
      h("div",{style:{overflowX:"auto",padding:"7px 0",background:"#e6ebef",borderRadius:5}},
        h("div",{style:{display:"flex",width:"max-content",background:"white",outline:"1px solid #778899",margin:"0 6px"}},
          trim(strip.left,"start"),
          ...strip.cells.map((c,i)=>h("div",{key:i,title:c.text||"SPAZIO LIBERO",style:{position:"relative",display:"flex",alignItems:"center",justifyContent:"center",width:c.width+"mm",height:tape+"mm",flex:"none",outline:"1px dashed #a8b5c3",outlineOffset:-1}},
            h("div",{style:{width:"100%",height:job.printable+"mm"}},
              h(PrintLabel,{text:c.text,max:Math.min(22,job.printable*1.5),width:Math.max(1,c.width*ppx-1.2*ppx),height:Math.max(1,job.printable*ppx)})))),
          trim(strip.right,"end"))))
  }
  return h("section",{style:box,"aria-label":"Brother PT-P710BT – simulazione"},
    h("h3",{style:{margin:"0 0 5px"}},"STAMPANTE BROTHER PT-P710BT"),
    h("p",{style:small},"MODALITÀ VIRTUALE · nessuna stampante connessa, nessuna stampa fisica."),
    h("div",{className:"qbar"},h("button",{type:"button",className:demo?"qprimary":"",onClick:()=>{setDemo(v=>!v);setResult(null)}},demo?"TORNA AL TUO QUADRO":"PROVA CON QUADRO ESEMPIO")),
    demo && h("p",{style:notice},"ESEMPIO DIMOSTRATIVO: non modifica il tuo quadro."),
    h("div",{className:"qfields"},
      field("NASTRO TZe",h("select",{value:tape,onChange:e=>setTape(Number(e.target.value))},...[12,18,24].map(n=>option(n,n+" mm")))),
      field("TIPO DI STAMPA",h("select",{value:scope,onChange:e=>setScope(e.target.value)},option("all","INTERO QUADRO (strisce per fila)"),option("single","ETICHETTA SINGOLA"))),
      scope==="single" && field("DISPOSITIVO",h("select",{value:sel,onChange:e=>setSelected(e.target.value),disabled:!devices.length},devices.length?devices.map(d=>option(d.id,(d.r+1)+" / M"+(d.c+1)+" · "+d.name)):option("","NESSUN DISPOSITIVO NOMINATO")))),
    h("p",{style:small},"PASSO MODULO: "+fmt(Number(target.mm))+" mm · AREA STAMPABILE DEL NASTRO: "+fmt(BROTHER_TAPES[tape])+" mm"),
    job.error && h("p",{role:"alert",style:notice},job.error),
    !job.error && !job.labels && h("p",{style:notice},"Nessuna etichetta nominata. Assegna un nome ai dispositivi o usa il quadro di esempio."),
    job.unnamed>0 && h("p",{style:notice},job.unnamed+" dispositivi senza nome: lasciati senza testo."),
    usable && h("div",null,h("h4",{style:{margin:"10px 0"}},"ANTEPRIMA ETICHETTE"),...job.strips.map(preview),
      h("p",{style:small},job.labels+" ETICHETTE · "+job.strips.length+" STRISCE · "+fmt(job.plannedLength)+" mm DI NASTRO SIMULATI (escluso avanzamento reale)."),
      h("p",{style:notice},"La Brother richiede almeno 25 mm per una stampa singola; per un modulo corto occorre rifilare il nastro o stampare la fila intera. Le zone tratteggiate sono guide di prova, non tagli automatici. L'anteprima a schermo non è una misura calibrata.")),
    h("div",{className:"qbar"},h("button",{type:"button",className:"qprimary",disabled:!usable,onClick:simulate},scope==="single"?"SIMULA STAMPA SINGOLA":"SIMULA STAMPA INTERO QUADRO")),
    isCurrent && h("div",{role:"status",style:{background:"#e8f4ec",border:"1px solid #a2c6af",padding:10,borderRadius:6,color:"#245e3c"}},
      h("b",null,"SIMULAZIONE COMPLETATA"),h("div",null,result.labels+" etichette · "+result.strips+" strisce · "+fmt(result.length)+" mm"),
      h("small",null,"Controllo del lavoro virtuale completato; USB, Bluetooth, driver b-PAC e taglierina non sono stati testati.")),
    h("p",{style:small},"Per una prova su carta al 100%, usa la stampa A4/A3 qui sotto. Il collegamento fisico Windows tramite b-PAC verrà verificato con la stampante.")
  )
}
