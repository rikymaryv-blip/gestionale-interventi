import { useEffect, useMemo, useState } from "react"
import InterventiPage from "../../pages/InterventiPage"
import dayjs from "dayjs"
import "dayjs/locale/it"
import { supabase } from "../../supabaseClient"

dayjs.locale("it")

export default function CalendarMonth() {
  const [editor,setEditor] = useState(null)
  const [revisione,setRevisione] = useState(0)

  const [mese, setMese] = useState(() => {
    const meseSalvato = sessionStorage.getItem("calendario_mese")
    return meseSalvato ? dayjs(meseSalvato) : dayjs()
  })
  const [interventi, setInterventi] = useState([])
  const [operatori, setOperatori] = useState([])
  // null = tutti; [] = nessuno. La selezione si conserva tornando dagli interventi.
  const [operatoriFiltro, setOperatoriFiltro] = useState(() => {
    try {
      // Migra il filtro della vecchia sessione; la memoria permanente vale anche dopo la chiusura del browser.
      const precedente = localStorage.getItem("calendario_operatori") ?? sessionStorage.getItem("calendario_operatori")
      const salvati = JSON.parse(precedente ?? "null")
      return Array.isArray(salvati) ? [...new Set(salvati.filter(id => id != null).map(String))] : null
    } catch { return null }
  })
  const [sceltaOperatoriAperta, setSceltaOperatoriAperta] = useState(false)
  const [vistaOre, setVistaOre] = useState("ore")
  const [oreAttese, setOreAttese] = useState(8)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768)
  const [giornoSelezionato, setGiornoSelezionato] = useState(() => {
    const giornoSalvato = sessionStorage.getItem("calendario_giorno")
    if (giornoSalvato) return giornoSalvato

    const meseSalvato = sessionStorage.getItem("calendario_mese")
    return meseSalvato
      ? dayjs(meseSalvato).startOf("month").format("YYYY-MM-DD")
      : dayjs().format("YYYY-MM-DD")
  })

  useEffect(() => {
    const aggiornaMobile = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener("resize", aggiornaMobile)
    return () => window.removeEventListener("resize", aggiornaMobile)
  }, [])

  useEffect(() => {
    caricaOperatori()
  }, [])

  useEffect(() => {
    caricaInterventi()
  }, [mese,revisione])

  useEffect(() => {
    sessionStorage.setItem("calendario_mese", mese.format("YYYY-MM-01"))
  }, [mese])

  useEffect(() => {
    if (giornoSelezionato) {
      sessionStorage.setItem("calendario_giorno", giornoSelezionato)
    }
  }, [giornoSelezionato])

  async function caricaOperatori() {
    const { data, error } = await supabase
      .from("operatori")
      .select("*")
      .order("nome", { ascending: true })

    if (error) {
      console.error("Errore operatori:", error)
      return
    }

    setOperatori(data || [])
  }

  async function caricaInterventi() {
    const inizio = mese.startOf("month").format("YYYY-MM-DD")
    const fine = mese.endOf("month").format("YYYY-MM-DD")

    const { data, error } = await supabase
      .from("interventi")
      .select(`
        id,
        data,
        descrizione,
        archiviato,
        clienti(nome),
        cantieri(nome),
        ore_operatori(
          ore,
          operatori(id, nome)
        ),
        materiali_bollettino(id)
      `)
      .gte("data", inizio)
      .lte("data", fine)
      .order("data", { ascending: true })

    if (error) {
      console.error("Errore interventi:", error)
      return
    }

    setInterventi(data || [])
  }

  const giorniCalendario = useMemo(() => {
    const start = mese.startOf("month")
    const giorniNelMese = mese.daysInMonth()
    const offset = (start.day() + 6) % 7
    const giorni = []

    for (let i = 0; i < offset; i++) giorni.push(null)
    for (let g = 1; g <= giorniNelMese; g++) giorni.push(mese.date(g))

    return giorni
  }, [mese])

  useEffect(() => {
    const valore = JSON.stringify(operatoriFiltro)
    try { localStorage.setItem("calendario_operatori", valore) } catch {}
    try { sessionStorage.setItem("calendario_operatori", valore) } catch {}
  }, [operatoriFiltro])

  function operatoreVisibile(id) {
    return operatoriFiltro === null || operatoriFiltro.includes(String(id))
  }

  const operatoriVisibili = useMemo(() => {
    // Conserva anche operatori presenti nello storico ma non più nell'anagrafica.
    const tutti = new Map(operatori.map(op => [String(op.id), op]))
    interventi.forEach(intervento => (intervento.ore_operatori || []).forEach(riga => {
      if (riga.operatori?.id != null && !tutti.has(String(riga.operatori.id))) {
        tutti.set(String(riga.operatori.id), riga.operatori)
      }
    }))
    return [...tutti.values()].sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "it"))
  }, [operatori, interventi])

  const operatoriScelti = operatoriVisibili.filter(op => operatoreVisibile(op.id))

  function siglaOperatore(id) {
    const indice = operatoriVisibili.findIndex(op => String(op.id) === String(id))
    const nome = operatoriVisibili[indice]?.nome || "Operatore"
    const base = nome.replace(/\s+/g, "").slice(0, 3).toUpperCase()
    const omonimi = operatoriVisibili.filter(op => (op.nome || "Operatore").replace(/\s+/g, "").slice(0, 3).toUpperCase() === base)
    return omonimi.length > 1 ? `${base}${omonimi.findIndex(op => String(op.id) === String(id)) + 1}` : base
  }

  function cambiaOperatore(id) {
    const codice = String(id)
    setOperatoriFiltro(precedenti => {
      const attuali = precedenti === null ? operatoriVisibili.map(op => String(op.id)) : precedenti
      return attuali.includes(codice) ? attuali.filter(x => x !== codice) : [...attuali, codice]
    })
  }

  const orePerData = useMemo(() => {
    const risultato = new Map()
    interventi.forEach(intervento => {
      if (!risultato.has(intervento.data)) risultato.set(intervento.data, new Map())
      const oreGiorno = risultato.get(intervento.data)
      ;(intervento.ore_operatori || []).forEach(riga => {
        if (riga.operatori?.id == null) return
        const id = String(riga.operatori.id)
        const ore = Number(String(riga.ore || 0).replace(",", "."))
        if (Number.isFinite(ore)) oreGiorno.set(id, (oreGiorno.get(id) || 0) + ore)
      })
    })
    return risultato
  }, [interventi])

  function interventiDelGiorno(giorno) {
    if (!giorno) return []
    return interventi.filter(intervento => {
      if (intervento.data !== giorno.format("YYYY-MM-DD")) return false
      if (operatoriFiltro === null) return true
      return intervento.ore_operatori?.some(riga => operatoreVisibile(riga.operatori?.id))
    })
  }

  function riepilogoOperatori(giorno) {
    if (!giorno) return []
    const ore = orePerData.get(giorno.format("YYYY-MM-DD"))
    const controlla = !giorno.startOf("day").isAfter(dayjs().startOf("day")) && giorno.day() !== 0 && giorno.day() !== 6
    return operatoriScelti.map(op => {
      const totale = ore?.get(String(op.id)) || 0
      return { ...op, ore: totale, mancanti: controlla ? Math.max(0, (isMobile ? 8 : oreAttese) - totale) : 0 }
    })
  }

  function oreDelGiorno(giorno) {
    return interventiDelGiorno(giorno).reduce((totale, intervento) => totale +
      (intervento.ore_operatori || []).filter(riga => operatoreVisibile(riga.operatori?.id))
        .reduce((somma, riga) => {
          const ore = Number(String(riga.ore || 0).replace(",", "."))
          return somma + (Number.isFinite(ore) ? ore : 0)
        }, 0), 0)
  }

  function formatoOre(ore) {
    return Number(ore.toFixed(2)).toLocaleString("it-IT")
  }

  function coloreGiorno(giorno) {
    if (!giorno || giorno.startOf("day").isAfter(dayjs().startOf("day"))) return "white"
    const righe = riepilogoOperatori(giorno)
    if (!righe.length || giorno.day() === 0 || giorno.day() === 6) return "white"
    if (righe.some(op => op.mancanti > 0)) return isMobile ? "#ffc9c9" : "#fff3bf"
    return "#d8f5d0"
  }

  function selezionaGiorno(giorno) {
    if (!giorno) return
    setGiornoSelezionato(giorno.format("YYYY-MM-DD"))
  }

  function nuovoInterventoDalCalendario(data = giornoSelezionato) {
    if (!data) return
    setEditor({data,id:null})
  }

  function modificaIntervento(id) {
    setEditor({data:giornoSelezionato,id})
  }

  function aggiornaDopoIntervento(data) {
    if(data && data!==giornoSelezionato){setGiornoSelezionato(data);if(!dayjs(data).isSame(mese,"month"))setMese(dayjs(data))}
    setRevisione(n=>n+1)
  }

  function vaiAlGiornoDopo() {
    if (!giornoSelezionato) return

    const giornoDopo = dayjs(giornoSelezionato).add(1, "day")
    setGiornoSelezionato(giornoDopo.format("YYYY-MM-DD"))

    if (!giornoDopo.isSame(mese, "month")) {
      setMese(giornoDopo)
    }
  }

  function vaiAlGiornoPrima() {
    if (!giornoSelezionato) return

    const giornoPrima = dayjs(giornoSelezionato).subtract(1, "day")
    setGiornoSelezionato(giornoPrima.format("YYYY-MM-DD"))

    if (!giornoPrima.isSame(mese, "month")) {
      setMese(giornoPrima)
    }
  }

  const interventiSelezionati = giornoSelezionato
    ? interventiDelGiorno(dayjs(giornoSelezionato))
    : []

  const totaleOreGiorno = giornoSelezionato
    ? oreDelGiorno(dayjs(giornoSelezionato))
    : 0

  return (
    <div style={{ ...page, ...(isMobile ? pageMobile : {}) }}>
      <h1 style={{ ...title, ...(isMobile ? titleMobile : {}) }}>📅 Calendario interventi</h1>

      <div style={{ ...layout, ...(isMobile ? layoutMobile : {}), ...(editor&&!isMobile?{gridTemplateColumns:"minmax(0, 1fr)"}:{}) }}>
        <div style={{ ...calendarPanel, ...(isMobile ? calendarPanelMobile : {}) }}>
          <div style={topBar}>
            <button
              style={button}
              onClick={() => setMese(mese.subtract(1, "month"))}
            >
              ◀
            </button>

            <h2 style={{ ...monthTitle, ...(isMobile ? monthTitleMobile : {}) }}>{mese.format("MMMM YYYY")}</h2>

            <button
              style={button}
              onClick={() => setMese(mese.add(1, "month"))}
            >
              ▶
            </button>
          </div>

          <button type="button" style={{ ...select, textAlign: "left", cursor: "pointer", minHeight: 44 }}
            aria-expanded={sceltaOperatoriAperta} aria-controls="scelta-operatori-calendario"
            onClick={() => setSceltaOperatoriAperta(!sceltaOperatoriAperta)}>
            Operatori: {operatoriFiltro === null ? "tutti" : `${operatoriScelti.length} selezionati`} ▾
          </button>
          {sceltaOperatoriAperta && (
            <div id="scelta-operatori-calendario" style={operatorPicker}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={button} onClick={() => setOperatoriFiltro(null)}>Tutti</button>
                <button type="button" style={button} onClick={() => setOperatoriFiltro([])}>Nessuno</button>
                <button type="button" style={button} onClick={() => setSceltaOperatoriAperta(false)}>Fatto</button>
              </div>
              <div style={{ maxHeight: 240, overflowY: "auto" }}>
                {operatoriVisibili.map(op => (
                  <label key={op.id} style={operatorLabel}>
                    <input type="checkbox" checked={operatoreVisibile(op.id)} onChange={() => cambiaOperatore(op.id)} style={{ width: 22, height: 22 }} />
                    {op.nome}
                  </label>
                ))}
              </div>
            </div>
          )}
          {!isMobile && <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {[['ore', 'Ore per operatore'], ['mancanti', 'Solo ore mancanti']].map(([valore, testo]) => (
              <button key={valore} type="button" aria-pressed={vistaOre === valore}
                onClick={() => setVistaOre(valore)}
                style={{ ...button, minHeight: 44, background: vistaOre === valore ? "#1976d2" : "white", color: vistaOre === valore ? "white" : "#222" }}>{testo}</button>
            ))}
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, fontSize: 14 }}>
            Ore giornaliere previste
            <input type="number" min="0.5" max="24" step="0.5" value={oreAttese}
              onChange={e => { const n = Number(e.target.value); if (n >= 0.5 && n <= 24) setOreAttese(n) }}
              style={{ width: 64, minHeight: 40, fontSize: 16, boxSizing: "border-box" }} />
          </label>
          <div style={{ fontSize: 12, color: "#555", marginBottom: 10 }}>
            Ore mancanti: lunedì–venerdì fino a oggi. Sono ore non ancora registrate, incluse eventuali ferie o assenze.
          </div>


          </>}
          {isMobile && <div style={{ fontSize: 12, marginBottom: 10 }}>Rosso: almeno un operatore selezionato ha meno di 8 ore. Tocca il giorno per vedere chi.</div>}
          {operatoriScelti.length === 0 && <p>Seleziona almeno un operatore.</p>}
          <div style={weekGrid}>
            {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((g) => (
              <div key={g} style={weekDay}>
                {g}
              </div>
            ))}
          </div>

          <div style={calendarGrid}>
            {giorniCalendario.map((giorno, index) => {
              const riepilogo = giorno ? riepilogoOperatori(giorno) : []
              const righeVisibili = vistaOre === "mancanti" ? riepilogo.filter(op => op.mancanti > 0) : riepilogo
              const giornoControllabile = giorno && !giorno.startOf("day").isAfter(dayjs().startOf("day")) && giorno.day() !== 0 && giorno.day() !== 6
              const selezionato =
                giornoSelezionato === giorno?.format("YYYY-MM-DD")

              return (
                <div
                  key={index}
                  onClick={() => selezionaGiorno(giorno)}
                  onDoubleClick={() =>
                    giorno &&
                    nuovoInterventoDalCalendario(giorno.format("YYYY-MM-DD"))
                  }
                  style={{
                    ...dayCell,
                    ...(isMobile ? dayCellMobile : {}),
                    background: coloreGiorno(giorno),
                    cursor: giorno ? "pointer" : "default",
                    border: selezionato
                      ? "3px solid #1976d2"
                      : "1px solid #ccc",
                  }}
                >
                  {giorno && (
                    <>
                      <div style={{ ...dayNumber, ...(isMobile ? dayNumberMobile : {}) }}>{giorno.date()}</div>
                      {isMobile ? <>
                        <div style={dayInfoMobile}>{oreDelGiorno(giorno) > 0 ? `${formatoOre(oreDelGiorno(giorno))}h` : "–"}</div>
                        {interventiDelGiorno(giorno).length > 0 && <div style={dayInfoMobile}>{interventiDelGiorno(giorno).length} int.</div>}
                      </> : <>
                      {righeVisibili.map(op => (
                        <div key={op.id} title={`${op.nome}: ${formatoOre(op.ore)} ore${op.mancanti > 0 ? `, mancano ${formatoOre(op.mancanti)} ore` : ""}`}
                          style={{ ...operatorDay, ...(isMobile ? { fontSize: 11, padding: "5px 1px", display: "block" } : {}), background: op.mancanti > 0 ? "#ffe3e3" : op.ore >= oreAttese ? "#d8f5d0" : "#f2f2f2", color: op.mancanti > 0 ? "#a61b1b" : "#193c25" }}>
                          <span style={{ overflowWrap: "normal", wordBreak: "normal", whiteSpace: isMobile ? "nowrap" : "normal" }}>{isMobile ? siglaOperatore(op.id) : op.nome}</span>
                          <span style={{ fontWeight: 800, whiteSpace: "nowrap" }}>{vistaOre === "mancanti" ? `−${formatoOre(op.mancanti)}h` : `${formatoOre(op.ore)}h`}</span>
                        </div>
                      ))}
                      {vistaOre === "mancanti" && righeVisibili.length === 0 && (
                        <div style={dayInfo}>{giornoControllabile && riepilogo.length ? "✓" : "–"}</div>
                      )}
                      </>}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div style={{ ...detailsBox, ...(isMobile ? detailsBoxMobile : {}) }}>
          <div style={{ ...detailsHeader, ...(isMobile ? detailsHeaderMobile : {}) }}>
            <div>
              <h2 style={{ margin: 0 }}>
                Interventi del{" "}
                {dayjs(giornoSelezionato).format("DD/MM/YYYY")}
              </h2>
              <div style={summaryLine}>
                Interventi: {interventiSelezionati.length} | Ore: {" "}
                {totaleOreGiorno}
              </div>
            </div>

            <div style={{ ...headerButtons, ...(isMobile ? headerButtonsMobile : {}) }}>
              <button onClick={()=>nuovoInterventoDalCalendario()} style={newButton}>➕ Nuovo intervento</button>
              <button onClick={vaiAlGiornoPrima} style={prevDayButton}>
                ⬅️ Giorno prima
              </button>

              <button onClick={vaiAlGiornoDopo} style={nextDayButton}>
                ➡️ Giorno dopo
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 15 }}>
            {riepilogoOperatori(dayjs(giornoSelezionato)).map(op => (
              <div key={op.id} style={{ ...operatorDay, display: "block", padding: "8px 10px", fontSize: 14, background: op.mancanti > 0 ? "#ffe3e3" : "#eef6ee" }}>
                <strong>{op.nome}: {formatoOre(op.ore)} ore</strong>
                {op.mancanti > 0 && <div style={{ color: "#a61b1b" }}>Mancano {formatoOre(op.mancanti)} ore</div>}
              </div>
            ))}
          </div>

          {interventiSelezionati.length === 0 ? (
            <div style={emptyBox}>
              Nessun intervento in questo giorno.
              <br />
              <button
                onClick={() => nuovoInterventoDalCalendario()}
                style={{ ...newButton, marginTop: 15 }}
              >
                ➕ Crea intervento in questa data
              </button>
            </div>
          ) : (
            interventiSelezionati.map((intervento) => {
              const haMateriale =
                intervento.materiali_bollettino?.length > 0

              return (
                <div key={intervento.id} style={{ ...card, ...(isMobile ? cardMobile : {}) }}>
                  <div style={{ ...cardContent, ...(isMobile ? cardContentMobile : {}) }}>
                    <div style={cardLeft}>
                      <h3 style={cardTitle}>
                        {intervento.clienti?.nome || "Cliente non indicato"}
                      </h3>

                      {intervento.archiviato && (
                        <div style={archivedBadge}>📦 Archiviato / fatturato</div>
                      )}

                      <p>
                        <strong>📅 Data:</strong>{" "}
                        {dayjs(intervento.data).format("DD/MM/YYYY")}
                      </p>

                      <p>
                        <strong>🏗️ Cantiere:</strong>{" "}
                        {intervento.cantieri?.nome || "Non indicato"}
                      </p>

                      <p>
                        <strong>📦 Materiale:</strong>{" "}
                        {haMateriale
                          ? `SI (${intervento.materiali_bollettino.length} righe)`
                          : "NO"}
                      </p>

                      <p>
                        <strong>📝 Descrizione:</strong>{" "}
                        {intervento.descrizione || "Nessuna descrizione"}
                      </p>

                      <strong>👷 Operatori:</strong>

                      {intervento.ore_operatori?.length > 0 ? (
                        <ul>
                          {intervento.ore_operatori
                            .filter(riga => operatoreVisibile(riga.operatori?.id))
                            .map((riga, i) => (
                              <li key={i}>
                                {riga.operatori?.nome || "Operatore"} - {" "}
                                {riga.ore} ore
                              </li>
                            ))}
                        </ul>
                      ) : (
                        <p>Nessun operatore inserito.</p>
                      )}
                    </div>

                    <div style={{ ...cardActions, ...(isMobile ? cardActionsMobile : {}) }}>
                      <button
                        onClick={() => modificaIntervento(intervento.id)}
                        style={modifyButton}
                      >
                        ✏️ Modifica
                      </button>

                      <button
                        onClick={() => nuovoInterventoDalCalendario()}
                        style={newButton}
                      >
                        ➕ Nuovo
                      </button>

                      <button onClick={vaiAlGiornoDopo} style={nextDayButton}>
                        ➡️ Giorno dopo
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
      {editor && <>
        <div style={{position:"fixed",inset:0,background:"rgba(15,23,42,.35)",zIndex:1000}}/>
        <aside role="dialog" aria-modal="true" aria-label="Intervento nel calendario" style={{position:"fixed",top:0,right:0,bottom:0,width:isMobile?"100%":"min(850px, 66vw)",background:"#f7f8fa",boxShadow:"-8px 0 30px #0003",zIndex:1001,overflowY:"auto",overscrollBehavior:"contain",boxSizing:"border-box"}}>
          <InterventiPage key={editor.id||"nuovo-"+editor.data} incorporato interventoId={editor.id} dataIniziale={editor.data} onChiudi={()=>setEditor(null)} onAggiornato={aggiornaDopoIntervento}/>
        </aside>
      </>}
    </div>
  )
}

const page = {
  padding: "12px",
  maxWidth: "1600px",
  margin: "0 auto",
  boxSizing: "border-box",
}

const title = {
  margin: "0 0 10px 0",
}

const layout = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "18px",
  alignItems: "start",
}

const calendarPanel = {
  position: "static",
  minWidth: 0,
  background: "#fff",
  border: "1px solid #ddd",
  borderRadius: "12px",
  padding: "12px",
}

const topBar = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "10px",
}

const monthTitle = {
  textTransform: "capitalize",
  margin: 0,
  fontSize: "22px",
}

const button = {
  padding: "8px 12px",
  borderRadius: "8px",
  border: "1px solid #ccc",
  background: "#f5f5f5",
  cursor: "pointer",
  fontWeight: "bold",
}

const select = {
  width: "100%",
  padding: "10px",
  borderRadius: "8px",
  border: "1px solid #ccc",
  marginBottom: "12px",
  fontSize: "15px",
}

const weekGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: "5px",
  marginBottom: "5px",
}

const weekDay = {
  textAlign: "center",
  fontWeight: "bold",
  padding: "5px",
  fontSize: "13px",
}

const calendarGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: "5px",
}

const dayCell = {
  minHeight: "58px",
  borderRadius: "6px",
  padding: "5px",
  boxSizing: "border-box",
  textAlign: "center",
  fontWeight: "bold",
}

const dayNumber = {
  fontSize: "16px",
  marginBottom: "3px",
}

const dayInfo = {
  fontSize: "12px",
}

const detailsBox = {
  minHeight: 0,
  padding: "18px",
  borderRadius: "12px",
  border: "3px solid #1976d2",
  background: "#fafafa",
}

const detailsHeader = {
  display: "flex",
  justifyContent: "space-between",
  gap: "12px",
  alignItems: "flex-start",
  marginBottom: "15px",
  flexWrap: "wrap",
}

const summaryLine = {
  marginTop: "5px",
  color: "#555",
  fontWeight: "bold",
}

const headerButtons = {
  display: "flex",
  gap: "8px",
  flexWrap: "wrap",
}

const emptyBox = {
  background: "#fff",
  border: "1px solid #ddd",
  borderRadius: "10px",
  padding: "20px",
  fontWeight: "bold",
}

const card = {
  background: "#fff",
  border: "1px solid #ddd",
  borderRadius: "10px",
  padding: "15px",
  marginBottom: "12px",
}

const cardContent = {
  display: "grid",
  gridTemplateColumns: "1fr 170px",
  gap: "15px",
}

const cardLeft = {
  minWidth: 0,
}

const cardTitle = {
  marginTop: 0,
}

const cardActions = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  alignItems: "stretch",
}

const archivedBadge = {
  display: "inline-block",
  background: "#fff3cd",
  color: "#856404",
  border: "1px solid #ffeeba",
  borderRadius: "8px",
  padding: "5px 8px",
  marginBottom: "8px",
  fontWeight: "bold",
}

const newButton = {
  background: "#198754",
  color: "white",
  border: "none",
  padding: "10px 14px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: "bold",
}

const nextDayButton = {
  background: "#6f42c1",
  color: "white",
  border: "none",
  padding: "10px 14px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: "bold",
}

const prevDayButton = {
  background: "#0d6efd",
  color: "white",
  border: "none",
  padding: "10px 14px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: "bold",
}

const modifyButton = {
  background: "#1976d2",
  color: "white",
  border: "none",
  padding: "10px 14px",
  borderRadius: "8px",
  cursor: "pointer",
  fontWeight: "bold",
}

/* Adattamento telefono: su PC la grafica originale resta invariata */
const pageMobile = { padding: "8px", width: "100%", overflowX: "hidden" }
const titleMobile = { fontSize: "22px", lineHeight: 1.2 }
const layoutMobile = { gridTemplateColumns: "1fr", gap: "12px" }
const calendarPanelMobile = { position: "static", top: "auto", width: "100%", padding: "8px", boxSizing: "border-box" }
const monthTitleMobile = { fontSize: "18px", textAlign: "center" }
const dayCellMobile = { minHeight: "52px", padding: "3px 1px" }
const dayNumberMobile = { fontSize: "14px", marginBottom: "2px" }
const dayInfoMobile = { fontSize: "10px", lineHeight: 1.15 }
const detailsBoxMobile = { minHeight: 0, width: "100%", padding: "10px", borderWidth: "2px", boxSizing: "border-box" }
const detailsHeaderMobile = { flexDirection: "column", alignItems: "stretch" }
const headerButtonsMobile = { width: "100%" }
const cardMobile = { padding: "10px" }
const cardContentMobile = { gridTemplateColumns: "1fr", gap: "10px" }
const cardActionsMobile = { flexDirection: "row", flexWrap: "wrap", width: "100%" }

const operatorPicker = { border: "1px solid #ccc", borderRadius: 8, padding: 10, marginBottom: 12, background: "#fff" }
const operatorLabel = { display: "flex", alignItems: "center", gap: 10, padding: "8px 0", minHeight: 44, boxSizing: "border-box", cursor: "pointer" }
const operatorDay = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, borderRadius: 4, padding: "6px 5px", marginTop: 4, fontSize: 13, lineHeight: 1.3, fontWeight: 500 }
