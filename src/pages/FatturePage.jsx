import { useEffect, useState } from "react"
import dayjs from "dayjs"
import { supabase } from "../supabaseClient"
import { useNavigate } from "react-router-dom"
import InterventiPage from "./InterventiPage"

export default function FatturePage() {
  const [clientiMap, setClientiMap] = useState({})
  const [selezionati, setSelezionati] = useState({})
  const [loading, setLoading] = useState(false)
  const [reviewCliente, setReviewCliente] = useState(null)
  const [interventoEdit, setInterventoEdit] = useState(null)
  const [erroreCaricamento, setErroreCaricamento] = useState(false)
  const [creazione, setCreazione] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    load()
  }, [])

  async function load(mantieniSelezione = false) {
    setLoading(true)
    setErroreCaricamento(false)

    const { data, error } = await supabase
      .from("interventi")
      .select(`
        id,
        data,
        descrizione,
        archiviato,
        clienti(nome),
        ore_operatori(
          ore,
          operatore_id,
          operatori(nome)
        ),
        materiali_bollettino(
          codice,
          descrizione,
          quantita
        )
      `)
      .or("archiviato.is.null,archiviato.eq.false")
      .order("data", { ascending: true })

    setLoading(false)

    if (error) {
      console.error("ERRORE LOAD:", error)
      setErroreCaricamento(true)
      alert("Errore caricamento interventi")
      return
    }

    const map = {}

    data?.forEach((i) => {
      const nome = i.clienti?.nome || "Senza nome"

      if (!map[nome]) map[nome] = []
      map[nome].push(i)
    })

    setClientiMap(map)
    setSelezionati(old => mantieniSelezione === true ? Object.fromEntries(Object.entries(map).map(([nome, lista]) => [nome, (old[nome] || []).filter(id => lista.some(i => i.id === id))])) : {})
  }

  async function getNomeOperatore(id) {
    if (!id) return "Operatore"

    const { data } = await supabase
      .from("operatori")
      .select("nome")
      .eq("id", id)
      .single()

    return data?.nome || "Operatore"
  }

  function toggleIntervento(cliente, id) {
    setSelezionati((prev) => {
      const attuali = prev[cliente] || []

      const nuovi = attuali.includes(id)
        ? attuali.filter((x) => x !== id)
        : [...attuali, id]

      return {
        ...prev,
        [cliente]: nuovi,
      }
    })
  }

  function selezionaTuttiCliente(cliente) {
    const lista = clientiMap[cliente] || []
    const tuttiId = lista.map((i) => i.id)

    setSelezionati((prev) => ({
      ...prev,
      [cliente]: tuttiId,
    }))
  }

  function deselezionaTuttiCliente(cliente) {
    setSelezionati((prev) => ({
      ...prev,
      [cliente]: [],
    }))
  }

  async function creaFattura(cliente) {
    if (creazione || loading || erroreCaricamento || interventoEdit) return
    const listaCompleta = clientiMap[cliente] || []
    const idsSelezionati = selezionati[cliente] || []

    const lista = listaCompleta.filter((i) => idsSelezionati.includes(i.id))

    if (lista.length === 0) {
      alert("Seleziona almeno un intervento da fatturare")
      return
    }

    const conferma = window.confirm(
      `Vuoi creare la fattura per ${lista.length} interventi di ${cliente}?`
    )

    if (!conferma) return
    setCreazione(true)
    try {

    const { data: fattura, error } = await supabase
      .from("fatture")
      .insert([
        {
          cliente_nome: cliente,
          data: new Date().toISOString(),
        },
      ])
      .select()
      .single()

    if (error || !fattura) {
      console.error(error)
      alert("Errore creazione fattura. Controlla che la tabella fatture esista.")
      return
    }

    for (const i of lista) {
      for (const o of i.ore_operatori || []) {
        const nomeOperatore = await getNomeOperatore(o.operatore_id)

        const { error: erroreRigaOre } = await supabase
          .from("fatture_righe")
          .insert({
            fattura_id: fattura.id,
            intervento_id: i.id,
            data: i.data,
            descrizione: i.descrizione,
            operatore: nomeOperatore,
            ore: o.ore,
          })

        if (erroreRigaOre) {
          console.error(erroreRigaOre)
          alert("Errore salvataggio righe ore: " + erroreRigaOre.message)
          return
        }
      }

      for (const m of i.materiali_bollettino || []) {
        const { error: erroreRigaMateriale } = await supabase
          .from("fatture_righe")
          .insert({
            fattura_id: fattura.id,
            intervento_id: i.id,
            data: i.data,
            descrizione: i.descrizione,
            codice: m.codice || "",
            materiale: m.descrizione || "",
            quantita: m.quantita || 0,
          })

        if (erroreRigaMateriale) {
          console.error(erroreRigaMateriale)
          alert("Errore salvataggio righe materiali: " + erroreRigaMateriale.message)
          return
        }
      }
    }

    const { error: erroreArchivio } = await supabase
      .from("interventi")
      .update({ archiviato: true })
      .in(
        "id",
        lista.map((i) => i.id)
      )

    if (erroreArchivio) {
      console.error(erroreArchivio)
      alert("Fattura creata, ma errore archiviazione interventi: " + erroreArchivio.message)
      return
    }

    alert("✅ Fattura salvata")

    navigate(`/fattura/${fattura.id}`)
    } catch (e) {
      console.error(e)
      alert("Errore creazione fattura. Controlla lo storico prima di riprovare.")
    } finally { setCreazione(false) }
  }

  const review = (clientiMap[reviewCliente] || []).filter(i => (selezionati[reviewCliente] || []).includes(i.id))
  async function chiudiEditor() {
    setInterventoEdit(null)
    await load(true)
  }

  if (interventoEdit) return <div style={{padding:12}}>
    <p style={{background:"#eaf2ff",padding:10,borderRadius:8}}>Modifica intervento per il riepilogo di {reviewCliente}. Salva e chiudi per tornare alla verifica.</p>
    <InterventiPage key={interventoEdit} incorporato interventoId={interventoEdit} onChiudi={chiudiEditor} />
  </div>

  if (reviewCliente !== null) return <div style={{padding:16}}>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:15}}>
      <button disabled={creazione} onClick={()=>setReviewCliente(null)}>← Selezione interventi</button>
      <button disabled={creazione||loading} onClick={()=>load(true)}>Aggiorna</button>
      <b style={{flex:1}}>CONTROLLO PRIMA DELLA FATTURAZIONE</b>
    </div>
    <div style={{background:"white",padding:16,border:"1px solid #ccc",borderRadius:8}}>
      <h2 style={{marginTop:0}}>{reviewCliente}</h2>
      <p>Anteprima non definitiva · {review.length} interventi · {review.reduce((sum,i)=>sum+(i.ore_operatori||[]).reduce((n,o)=>n+Number(o.ore||0),0),0)} ore</p>
      <p style={{color:"#555"}}>Controlla ogni intervento. Puoi correggere descrizione, data, operatori, ore e materiali prima di creare la fattura.</p>
      {loading&&<p role="status">Aggiornamento interventi…</p>}
      {erroreCaricamento&&<p role="alert">Dati non aggiornati: premi Aggiorna prima di confermare.</p>}
      {!review.length&&!loading&&<p>Nessun intervento selezionato. Torna alla selezione.</p>}
      {review.map(i=><section key={i.id} style={{border:"1px solid #d5dbe2",borderRadius:8,margin:"14px 0",padding:12}}>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"space-between",alignItems:"center"}}>
          <b>{dayjs(i.data).format("DD/MM/YYYY")} · Intervento #{i.id}</b>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}><button disabled={loading||creazione||erroreCaricamento} onClick={()=>setInterventoEdit(i.id)} style={{background:"#245c96",color:"white"}}>✏️ Modifica intervento</button><button disabled={loading||creazione} onClick={()=>toggleIntervento(reviewCliente,i.id)}>Escludi</button></div>
        </div>
        <p style={{whiteSpace:"pre-wrap"}}>{i.descrizione||"—"}</p>
        <b>Ore lavorate</b>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13,margin:"6px 0 12px"}}><thead><tr style={{textAlign:"left",background:"#f3f4f6"}}><th style={{padding:5}}>Operatore</th><th style={{padding:5,textAlign:"right"}}>Ore</th></tr></thead><tbody>{(i.ore_operatori||[]).map((o,j)=><tr key={j} style={{borderBottom:"1px solid #ddd"}}><td style={{padding:5}}>{o.operatori?.nome||"Operatore"}</td><td style={{padding:5,textAlign:"right"}}>{o.ore}</td></tr>)}</tbody></table>
        <b>Materiali</b>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13,margin:"6px 0"}}><thead><tr style={{textAlign:"left",background:"#f3f4f6"}}><th style={{padding:5}}>Q.tà</th><th style={{padding:5}}>Codice</th><th style={{padding:5}}>Descrizione</th></tr></thead><tbody>{(i.materiali_bollettino||[]).filter(m=>Number(m.quantita)>0).map((m,j)=><tr key={j} style={{borderBottom:"1px solid #ddd"}}><td style={{padding:5}}>{m.quantita}</td><td style={{padding:5,overflowWrap:"anywhere"}}>{m.codice||"—"}</td><td style={{padding:5}}>{m.descrizione||"—"}</td></tr>)}</tbody></table></div>
      </section>)}
    </div>
    <div style={{position:"sticky",bottom:0,background:"#f3f4f6",padding:"12px 0",display:"flex",gap:8,flexWrap:"wrap"}}>
      <button disabled={creazione} onClick={()=>setReviewCliente(null)}>← Torna alla selezione</button>
      <button disabled={!review.length||loading||creazione||erroreCaricamento} onClick={()=>creaFattura(reviewCliente)} style={createButton}>{creazione?"Salvataggio…":"Conferma e apri anteprima di stampa"}</button>
    </div>
  </div>

  return (
    <div style={{ padding: 20 }}>
      <h2>💰 Fatture</h2>

      <div style={{ marginBottom: 15 }}>
        <button onClick={() => navigate("/storico-fatture")} style={topButton}>
          📜 Vai allo Storico
        </button>

        <button onClick={()=>load(true)} style={topButton}>
          🔄 Aggiorna interventi
        </button>
      </div>

      {loading && <p>Caricamento interventi...</p>}

      {!loading && Object.keys(clientiMap).length === 0 && (
        <p>Nessun intervento da fatturare</p>
      )}

      {Object.keys(clientiMap).map((cliente) => {
        const lista = clientiMap[cliente]
        const idsSelezionati = selezionati[cliente] || []
        const listaSelezionata = lista.filter((i) =>
          idsSelezionati.includes(i.id)
        )

        const totaleOre = listaSelezionata.reduce(
          (tot, i) =>
            tot +
            (i.ore_operatori || []).reduce(
              (t, o) => t + Number(o.ore || 0),
              0
            ),
          0
        )

        const totaleMateriali = listaSelezionata.reduce(
          (tot, i) =>
            tot +
            (i.materiali_bollettino || []).reduce(
              (t, m) => t + Number(m.quantita || 0),
              0
            ),
          0
        )

        return (
          <div key={cliente} style={cardCliente}>
            <h3>{cliente}</h3>

            <div style={{ marginBottom: 10 }}>
              <strong>Selezionati:</strong> {listaSelezionata.length} /{" "}
              {lista.length}
            </div>

            <div>👷 Ore selezionate: {totaleOre}</div>
            <div>📦 Materiali selezionati: {totaleMateriali}</div>

            <div style={{ marginTop: 10, marginBottom: 10 }}>
              <button
                onClick={() => selezionaTuttiCliente(cliente)}
                style={smallButton}
              >
                ✅ Seleziona tutti
              </button>

              <button
                onClick={() => deselezionaTuttiCliente(cliente)}
                style={smallButton}
              >
                ❌ Deseleziona
              </button>
            </div>

            <hr />

            {lista.map((i) => {
              const checked = idsSelezionati.includes(i.id)

              return (
                <div key={i.id} style={rigaIntervento}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleIntervento(cliente, i.id)}
                    style={{ width: 20, height: 20 }}
                  />

                  <div>
                    <div>
                      📅 {dayjs(i.data).format("DD/MM/YYYY")} -{" "}
                      {i.descrizione}
                    </div>

                    <small>
                      Ore:{" "}
                      {(i.ore_operatori || []).reduce(
                        (t, o) => t + Number(o.ore || 0),
                        0
                      )}{" "}
                      | Materiali:{" "}
                      {(i.materiali_bollettino || []).reduce(
                        (t, m) => t + Number(m.quantita || 0),
                        0
                      )}
                    </small>
                  </div>
                </div>
              )
            })}

            <br />

            <button disabled={!listaSelezionata.length||loading||erroreCaricamento} onClick={() => setReviewCliente(cliente)} style={createButton}>
              👁 Controlla fattura con selezionati
            </button>
          </div>
        )
      })}
    </div>
  )
}

const topButton = {
  marginRight: 10,
  padding: "8px 12px",
  borderRadius: 6,
  border: "1px solid #ccc",
  cursor: "pointer",
}

const cardCliente = {
  border: "1px solid #ccc",
  marginTop: 15,
  padding: 15,
  borderRadius: 8,
  background: "#fff",
}

const rigaIntervento = {
  display: "flex",
  alignItems: "flex-start",
  gap: 10,
  padding: "8px 0",
  borderBottom: "1px solid #eee",
}

const smallButton = {
  marginRight: 8,
  padding: "7px 10px",
  borderRadius: 6,
  border: "1px solid #ccc",
  cursor: "pointer",
}

const createButton = {
  background: "#198754",
  color: "white",
  border: "none",
  padding: "10px 14px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: "bold",
}
