import { useEffect, useRef, useState } from "react"
import dayjs from "dayjs"
import { supabase } from "../supabaseClient"
import { useNavigate } from "react-router-dom"
import InterventiPage from "./InterventiPage"
import { leggiCodaStampa, salvaCodaStampa } from "./FatturaDettaglioPage"

const campiIntervento = `
  id,data,descrizione,archiviato,clienti(nome),
  ore_operatori(ore,operatore_id,operatori(nome)),
  materiali_bollettino(codice,descrizione,quantita)
`
async function collegatiAFatture(ids) {
  const collegati=new Set()
  for(let start=0;start<ids.length;start+=100){
    const gruppo=ids.slice(start,start+100)
    for(let offset=0;;offset+=500){
      const {data,error}=await supabase.from("fatture_righe").select("id,intervento_id").in("intervento_id",gruppo).order("id").range(offset,offset+499)
      if(error)throw error
      for(const r of data||[])collegati.add(String(r.intervento_id))
      if(!data||data.length<500)break
    }
  }
  return collegati
}
function righeDaIntervento(i,fatturaId){
  const base={fattura_id:fatturaId,intervento_id:i.id,data:i.data,descrizione:i.descrizione}
  const ore=(i.ore_operatori||[]).filter(o=>Number(o.ore)>0).map(o=>({...base,operatore:o.operatori?.nome||"Operatore",ore:Number(o.ore),codice:null,materiale:null,quantita:null}))
  const materiali=(i.materiali_bollettino||[]).filter(m=>Number(m.quantita)>0).map(m=>({...base,operatore:null,ore:null,codice:m.codice||"",materiale:m.descrizione||"",quantita:Number(m.quantita)}))
  return [...ore,...materiali]
}
export default function FatturePage() {
  const [clientiMap, setClientiMap] = useState({})
  const [selezionati, setSelezionati] = useState({})
  const [loading, setLoading] = useState(false)
  const [reviewCliente, setReviewCliente] = useState(null)
  const [interventoEdit, setInterventoEdit] = useState(null)
  const [erroreCaricamento, setErroreCaricamento] = useState(false)
  const [creazione, setCreazione] = useState(false)
  const inSalvataggio=useRef(false)
  const [coda,setCoda]=useState(leggiCodaStampa)
  const [avviso,setAvviso]=useState("")
  const [giaFatturati,setGiaFatturati]=useState(0)
  const [ricerca,setRicerca]=useState("")
  const navigate = useNavigate()

  useEffect(() => {
    load()
  }, [])

  async function load(mantieniSelezione = false) {
    setLoading(true)
    setErroreCaricamento(false)
    try{
      const data=[]
      for(let offset=0;;offset+=200){
        const {data:pagina,error}=await supabase.from("interventi").select(campiIntervento)
          .or("archiviato.is.null,archiviato.eq.false").order("data",{ascending:true}).order("id").range(offset,offset+199)
        if(error)throw error
        data.push(...(pagina||[]))
        if(!pagina||pagina.length<200)break
      }
      const collegati=await collegatiAFatture(data.map(i=>i.id))
      setGiaFatturati(collegati.size)
      const map=Object.create(null)
      for(const i of data){
        if(collegati.has(String(i.id)))continue
        const nome=i.clienti?.nome||"Senza nome"
        if(!map[nome])map[nome]=[]
        map[nome].push(i)
      }
      setClientiMap(map)
      setSelezionati(old=>mantieniSelezione===true?Object.fromEntries(Object.entries(map).map(([nome,lista])=>[nome,(old[nome]||[]).filter(id=>lista.some(i=>i.id===id))])):{})
      setCoda(leggiCodaStampa())
    }catch(error){
      console.error("ERRORE LOAD:",error)
      setErroreCaricamento(true)
      setAvviso("Impossibile verificare gli interventi già fatturati. Aggiorna prima di continuare.")
    }finally{setLoading(false)}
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

  async function creaFattura(cliente,mettiInStampa=true) {
    if(inSalvataggio.current||loading||erroreCaricamento||interventoEdit)return
    const lista=(clientiMap[cliente]||[]).filter(i=>(selezionati[cliente]||[]).includes(i.id))
    if(!lista.length)return
    inSalvataggio.current=true
    setCreazione(true)
    setAvviso("")
    let fatturaId=null
    try{
      const ids=lista.map(i=>i.id)
      // Nuovo controllo sul database prima di creare il documento.
      const freschi=[]
      for(let p=0;p<ids.length;p+=100){
        const {data,error}=await supabase.from("interventi").select(campiIntervento).in("id",ids.slice(p,p+100))
        if(error)throw error
        freschi.push(...(data||[]))
      }
      const collegati=await collegatiAFatture(ids)
      if(freschi.length!==ids.length||collegati.size||freschi.some(i=>i.archiviato|| (i.clienti?.nome||"Senza nome")!==cliente)){
        throw Error("Uno o più interventi non sono più disponibili o risultano già fatturati. Rivedi la selezione aggiornata.")
      }
      const firma=i=>JSON.stringify([i.data,i.descrizione,(i.ore_operatori||[]).map(o=>JSON.stringify([o.operatore_id,o.ore,o.operatori?.nome])).sort(),(i.materiali_bollettino||[]).map(m=>JSON.stringify([m.codice,m.descrizione,m.quantita])).sort()])
      if(freschi.some(i=>firma(i)!==firma(lista.find(v=>v.id===i.id))))throw Error("Gli interventi sono cambiati dopo il controllo. Verifica nuovamente i dati aggiornati.")
      if(freschi.some(i=>!righeDaIntervento(i,null).length))throw Error("Un intervento non contiene ore o materiali fatturabili. Correggilo o escludilo prima di confermare.")
      const {data:fattura,error}=await supabase.from("fatture").insert({cliente_nome:cliente,data:new Date().toISOString()}).select().single()
      if(error||!fattura)throw error||Error("Creazione fattura non confermata.")
      fatturaId=fattura.id
      const righe=freschi.flatMap(i=>righeDaIntervento(i,fatturaId))
      const {data:scritte,error:er}=await supabase.from("fatture_righe").insert(righe).select("id")
      if(er||scritte?.length!==righe.length)throw er||Error("Salvataggio righe non confermato.")
      const {data:archiviati,error:ea}=await supabase.from("interventi").update({archiviato:true}).in("id",ids).select("id")
      if(ea||archiviati?.length!==ids.length)throw ea||Error("Archiviazione non confermata per tutti gli interventi.")
      // Rimuove immediatamente soltanto gli interventi confermati.
      setClientiMap(old=>Object.fromEntries(Object.entries(old).map(([nome,items])=>[nome,items.filter(i=>!ids.includes(i.id))]).filter(([,items])=>items.length)))
      setSelezionati(old=>({...old,[cliente]:[]}))
      setReviewCliente(null)
      if(mettiInStampa){
        const next=[...new Set([...leggiCodaStampa(),String(fatturaId)])]
        if(salvaCodaStampa(next)){
          setCoda(next)
          setAvviso("✓ "+cliente+": "+ids.length+" interventi archiviati. Fattura aggiunta alle pronte da stampare.")
          await load(true)
        }else{
          alert("Fattura salvata e interventi archiviati, ma non è stato possibile aggiornare la lista di stampa in questo browser.")
          navigate("/fattura/"+fatturaId)
        }
      }else navigate("/fattura/"+fatturaId)
    }catch(e){
      console.error(e)
      setAvviso((fatturaId?"Attenzione: fattura #"+fatturaId+" creata, verifica lo storico prima di riprovare. ":"")+(e.message||"Errore durante il salvataggio."))
      await load(true)
    }finally{inSalvataggio.current=false;setCreazione(false)}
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
      {avviso&&<p role="status">{avviso}</p>}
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
      <button disabled={!review.length||loading||creazione||erroreCaricamento} onClick={()=>creaFattura(reviewCliente,true)} style={createButton}>{creazione?"Salvataggio…":"✓ Conferma, archivia e metti in stampa"}</button>
      <button disabled={!review.length||loading||creazione||erroreCaricamento} onClick={()=>creaFattura(reviewCliente,false)}>Conferma e apri anteprima PDF</button>
    </div>
  </div>

  return (
    <div style={{ padding: 20 }}>
      <h2>💰 Fatture da preparare</h2>
      <p>{Object.keys(clientiMap).length} clienti · {Object.values(clientiMap).reduce((n,l)=>n+l.length,0)} interventi da fatturare</p>
      {avviso&&<p role="status" style={{padding:10,border:"1px solid #ccc",borderRadius:6}}>{avviso}</p>}
      {giaFatturati>0&&<p style={{fontSize:13}}>Esclusi {giaFatturati} interventi già collegati a fatture nello storico, anche se risultano ripristinati.</p>}

      <div style={{ marginBottom: 15 }}>
        <button onClick={() => navigate("/storico-fatture")} style={topButton}>
          📜 Vai allo Storico
        </button>

        <button onClick={()=>navigate("/fattura/stampa-multipla")} style={{...topButton,background:"#198754",color:"white",fontWeight:700}}>🖨 Pronte da stampare ({coda.length})</button>
        <button disabled={loading||creazione} onClick={()=>load(true)} style={topButton}>
          🔄 Aggiorna interventi
        </button>
      </div>

      <input placeholder="Cerca cliente..." value={ricerca} onChange={e=>setRicerca(e.target.value)} style={{padding:8,width:"min(100%,360px)",boxSizing:"border-box"}}/>
      {loading && <p>Caricamento interventi...</p>}

      {!loading && Object.keys(clientiMap).length === 0 && (
        <p>Nessun intervento da fatturare</p>
      )}

      {!loading && Object.keys(clientiMap).filter(nome=>nome.toLowerCase().includes(ricerca.trim().toLowerCase())).map((cliente) => {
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
