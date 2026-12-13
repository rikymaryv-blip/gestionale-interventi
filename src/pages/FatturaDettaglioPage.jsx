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
export default function FatturaDettaglioPage() {

  const { id } = useParams()
  const navigate = useNavigate()

  const [fattura, setFattura] = useState(null)
  const [righe, setRighe] = useState([])

  useEffect(() => {
    load()
  }, [])

  async function load() {

    const { data: f } = await supabase
      .from("fatture")
      .select("*")
      .eq("id", id)
      .single()

    const { data: r } = await supabase
      .from("fatture_righe")
      .select("*")
      .eq("fattura_id", id)

    setFattura(f)
    setRighe(r || [])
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
        <button onClick={stampaPDF}>📄 PDF</button>
        <button onClick={esportaExcel}>📥 Excel elegante</button>
        <button onClick={() => navigate(-1)}>← Indietro</button>
      </div>

      <div id="pdf" style={{
        maxWidth: 800,
        margin: "auto",
        background: "white",
        padding: 30
      }}>

        <div style={{ marginBottom: 20 }}>
          <b>F.LLI BATTISTUZZI SNC</b><br />
          Via S. Giuseppe, 44<br />
          31015 Conegliano TV<br /><br />
          info@fillibattistuzzi-impianti.com<br />
          Tel: 0438 411691
        </div>

        <h2 style={{ textAlign: "center" }}>FATTURA</h2>

        <br />

        <div><b>Data documento:</b> {formattaData(fattura?.data)}</div>
        <div><b>Cliente:</b> {fattura?.cliente_nome}</div>

        <br />

        <div>
          <b>Ore lavorate</b>

          {operatori.map((o, i) => {
            const dataPrec = i > 0 ? operatori[i - 1]?.data : null
            const spazio = dataPrec && dataPrec !== o.data

            return (
              <div key={i} style={{
                display: "grid",
                gridTemplateColumns: "110px 1fr 180px 70px",
                gap: 10,
                marginTop: spazio ? 18 : 6,
                borderBottom: "1px solid #ddd",
                paddingBottom: 5
              }}>
                <span>{formattaData(o.data)}</span>
                <span>{o.descrizione || "-"}</span>
                <span>{o.operatore || "Operatore"}</span>
                <b>{o.ore} h</b>
              </div>
            )
          })}
        </div>

        <br />

        <div>
          <b>Materiali</b>

          <table style={{
            width: "100%",
            marginTop: 10,
            borderCollapse: "collapse"
          }}>
            <thead>
              <tr style={{
                textAlign: "left",
                borderBottom: "2px solid #000"
              }}>
                <th style={{ width: 60 }}>Qta</th>
                <th style={{ width: 145 }}>Codice</th>
                <th>Descrizione</th>
                <th style={{ width: 220 }}>Codice a barre</th>
              </tr>
            </thead>

            <tbody>
              {materiali.map((m, i) => (
                <tr key={i} style={{
                  borderBottom: "1px solid #ddd"
                }}>
                  <td>{m.quantita}</td>
                  <td style={{ fontFamily: "monospace" }}>
                    {m.codice || "-"}
                  </td>
                  <td>{m.materiale}</td>
                  <td style={{padding:"5px 0 5px 8px"}}><BarcodeArticolo value={m.codice}/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>

      <style>
        {`
          @media print {
            @page { size: A4 landscape; margin: 10mm; }
            #pdf tr { break-inside: avoid; page-break-inside: avoid; }
            #pdf thead { display: table-header-group; }
            #pdf { box-sizing: border-box; max-width: none !important; padding: 0 !important; margin: 0 !important; color: black !important; }
            body * {
              visibility: hidden;
            }

            #pdf, #pdf * {
              visibility: visible;
            }

            #pdf {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
          }
        `}
      </style>

    </div>
  )
}