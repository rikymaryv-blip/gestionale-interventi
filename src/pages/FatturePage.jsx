import { useEffect, useRef, useState } from "react"
import dayjs from "dayjs"
import { supabase } from "../supabaseClient"
import { useNavigate } from "react-router-dom"
import InterventiPage from "./InterventiPage"
import { leggiCodaStampa, salvaCodaStampa } from "./FatturaDettaglioPage"

const campiIntervento = `
  id,data,descrizione,archiviato,cliente_id,clienti(nome),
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
const TUTTI_CLIENTI=Symbol("tutti")
const chiaveCliente=i=>i.cliente_id!=null?"id:"+String(i.cliente_id):"senza:"+String(i.clienti?.nome||"Senza nome")
const nomeCliente=lista=>lista[0]?.clienti?.nome||"Senza nome"
export default function FatturePage() {
  const [clientiMap, setClientiMap] = useState({})
  const [selezionati, setSelezionati] = useState({})
  const [loading, setLoading] = useState(false)
  const [reviewCliente, setReviewCliente] = useState(null)
  const [interventoEdit, setInterventoEdit] = useState(null)
  const [erroreCaricamento, setErroreCaricamento] = useState(false)
  const [creazione, setCreazione] = useState(false)
  const [progresso,setProgresso]=useState("")
  const inSalvataggio=useRef(false)
  const [coda,setCoda]=useState(leggiCodaStampa)
  const [avviso,setAvviso]=useState("")
  const [giaFatturati,setGiaFatturati]=useState(0)
  const [ricerca,setRicerca]=useState("")
  const [mese,setMese]=useState("")
  const nelMese=i=>!mese||String(i.data||"").slice(0,7)===mese
  function cambiaMese(val){
    if(val===mese)return
    setMese(val)
    setSelezionati({})
    setAvviso("")
  }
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
        const key=chiaveCliente(i)
        if(!map[key])map[key]=[]
        map[key].push(i)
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
    const lista = (clientiMap[cliente] || []).filter(nelMese)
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

  const gruppiDelMese=Object.entries(clientiMap).map(([key,items])=>[key,items.filter(nelMese)]).filter(([,items])=>items.length>0)
  const gruppiSelezionati=gruppiDelMese.map(([key,items])=>({
    key,nome:nomeCliente(items),lista:items.filter(i=>(selezionati[key]||[]).includes(i.id))
  })).filter(g=>g.lista.length)
  const gruppiReview=reviewCliente===TUTTI_CLIENTI?gruppiSelezionati:gruppiSelezionati.filter(g=>g.key===reviewCliente)
  const review=gruppiReview.flatMap(g=>g.lista.map(i=>({...i,gruppoKey:g.key,nomeCliente:g.nome})))
  const totaleSelezionati=gruppiSelezionati.reduce((n,g)=>n+g.lista.length,0)
  const visibili=gruppiDelMese.filter(([,items])=>nomeCliente(items).toLowerCase().includes(ricerca.trim().toLowerCase()))
  function selezionaVisibili(){
    setSelezionati(old=>({...old,...Object.fromEntries(visibili.map(([key,items])=>[key,items.map(i=>i.id)]))}))
  }
  async function verificaGruppo(gruppo){
    const ids=gruppo.lista.map(i=>i.id),freschi=[]
    for(let p=0;p<ids.length;p+=100){
      const {data,error}=await supabase.from("interventi").select(campiIntervento).in("id",ids.slice(p,p+100))
      if(error)throw error
      freschi.push(...(data||[]))
    }
    const collegati=await collegatiAFatture(ids)
    if(freschi.length!==ids.length||collegati.size||freschi.some(i=>i.archiviato||chiaveCliente(i)!==gruppo.key||!i.cliente_id||!i.clienti?.nome||i.clienti.nome!==gruppo.nome))
      throw Error("Interventi non più disponibili, già fatturati o con cliente non valido: "+gruppo.nome+". Rivedi la selezione.")
    const firma=i=>JSON.stringify([i.data,i.descrizione,(i.ore_operatori||[]).map(o=>JSON.stringify([o.operatore_id,o.ore,o.operatori?.nome])).sort(),(i.materiali_bollettino||[]).map(m=>JSON.stringify([m.codice,m.descrizione,m.quantita])).sort()])
    if(freschi.some(i=>firma(i)!==firma(gruppo.lista.find(v=>v.id===i.id))))throw Error("I dati di "+gruppo.nome+" sono cambiati dopo il controllo. Verifica nuovamente.")
    if(freschi.some(i=>!righeDaIntervento(i,null).length))throw Error(gruppo.nome+": un intervento non contiene ore o materiali fatturabili. Correggilo o escludilo.")
    return freschi
  }
  async function creaFatture(mettiInStampa=true){
    if(inSalvataggio.current||loading||erroreCaricamento||interventoEdit||!gruppiReview.length)return
    if(!mettiInStampa&&gruppiReview.length!==1)return
    const gruppi=gruppiReview
    inSalvataggio.current=true
    setCreazione(true);setAvviso("")
    let fatturaId=null,completate=0,archiviatiTot=0,clienteCorrente=""
    try{
      // Controlla tutti i clienti prima di creare il primo documento.
      for(const [index,g] of gruppi.entries()){
        setProgresso("Verifica "+(index+1)+"/"+gruppi.length+" · "+g.nome)
        await verificaGruppo(g)
      }
      // Una fattura distinta per ogni cliente, senza mescolare gli interventi.
      for(const [index,g] of gruppi.entries()){
        clienteCorrente=g.nome;fatturaId=null
        setProgresso("Salvataggio "+(index+1)+"/"+gruppi.length+" · "+g.nome)
        const freschi=await verificaGruppo(g),ids=freschi.map(i=>i.id)
        const {data:fattura,error}=await supabase.from("fatture").insert({cliente_nome:g.nome,data:new Date().toISOString()}).select().single()
        if(error||!fattura)throw error||Error("Creazione fattura non confermata.")
        fatturaId=fattura.id
        const righe=freschi.flatMap(i=>righeDaIntervento(i,fatturaId))
        const {error:er}=await supabase.from("fatture_righe").insert(righe)
        if(er)throw er
        const {count,error:ec}=await supabase.from("fatture_righe").select("id",{count:"exact",head:true}).eq("fattura_id",fatturaId)
        if(ec||count!==righe.length)throw ec||Error("Salvataggio righe non confermato.")
        for(let p=0;p<ids.length;p+=100){
          const blocco=ids.slice(p,p+100)
          const {data:archiviati,error:ea}=await supabase.from("interventi").update({archiviato:true}).in("id",blocco).select("id")
          if(ea||archiviati?.length!==blocco.length)throw ea||Error("Archiviazione non confermata per tutti gli interventi.")
        }
        completate++;archiviatiTot+=ids.length
        setClientiMap(old=>Object.fromEntries(Object.entries(old).map(([key,items])=>[key,items.filter(i=>!ids.includes(i.id))]).filter(([,items])=>items.length)))
        setSelezionati(old=>({...old,[g.key]:(old[g.key]||[]).filter(id=>!ids.includes(id))}))
        if(mettiInStampa){
          const next=[...new Set([...leggiCodaStampa(),String(fatturaId)])]
          if(!salvaCodaStampa(next))throw Error("Fattura salvata, ma lista di stampa non aggiornata. Aprila dallo storico.")
          setCoda(next)
        }
        if(!mettiInStampa){navigate("/fattura/"+fatturaId);return}
        fatturaId=null
      }
      setReviewCliente(null)
      setAvviso("✓ "+completate+" fatture salvate e aggiunte alla stampa · "+archiviatiTot+" interventi archiviati.")
      await load(true)
    }catch(e){
      console.error(e)
      setAvviso(completate+" fatture salvate. Operazione interrotta"+(clienteCorrente?" · "+clienteCorrente:"")+". "+(fatturaId?"Controlla la fattura #"+fatturaId+" nello storico prima di riprovare. ":"")+(e.message||"Errore durante il salvataggio."))
      await load(true)
    }finally{inSalvataggio.current=false;setCreazione(false);setProgresso("")}
  }

  async function chiudiEditor() {
    setInterventoEdit(null)
    await load(true)
  }

  if (interventoEdit) return <div style={{padding:12}}>
    <p style={{background:"#eaf2ff",padding:10,borderRadius:8}}>Modifica intervento per il riepilogo di {review.find(i=>i.id===interventoEdit)?.nomeCliente||"fatturazione"}. Salva e chiudi per tornare alla verifica.</p>
    <InterventiPage key={interventoEdit} incorporato interventoId={interventoEdit} onChiudi={chiudiEditor} />
  </div>

  if (reviewCliente !== null) return <div style={{padding:16}}>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:15}}>
      <button disabled={creazione} onClick={()=>setReviewCliente(null)}>← Selezione interventi</button>
      <button disabled={creazione||loading} onClick={()=>load(true)}>Aggiorna</button>
      <b style={{flex:1}}>CONTROLLO PRIMA DELLA FATTURAZIONE</b>
    </div>
    <div style={{background:"white",padding:16,border:"1px solid #ccc",borderRadius:8}}>
      <h2 style={{marginTop:0}}>{reviewCliente===TUTTI_CLIENTI?"Controllo fatture di tutti i clienti":gruppiReview[0]?.nome||"Controllo fattura"}</h2>
      {mese&&<p><b>Periodo interventi:</b> {new Date(Number(mese.slice(0,4)),Number(mese.slice(5,7))-1,1).toLocaleDateString("it-IT",{month:"long",year:"numeric"})}</p>}
      <p>Anteprima non definitiva · {gruppiReview.length} fatture separate · {review.length} interventi · {review.reduce((sum,i)=>sum+(i.ore_operatori||[]).reduce((n,o)=>n+Number(o.ore||0),0),0)} ore</p>
      <p style={{color:"#555"}}>Controlla ogni intervento. Puoi correggere descrizione, data, operatori, ore e materiali prima di creare la fattura.</p>
      {avviso&&<p role="status">{avviso}</p>}
      {progresso&&<p role="status" style={{fontWeight:700}}>{progresso}</p>}
      {loading&&<p role="status">Aggiornamento interventi…</p>}
      {erroreCaricamento&&<p role="alert">Dati non aggiornati: premi Aggiorna prima di confermare.</p>}
      {!review.length&&!loading&&<p>Nessun intervento selezionato. Torna alla selezione.</p>}
      {gruppiReview.map(g=><div key={g.key} style={{margin:"16px 0"}}><h3 style={{background:"#e8eef5",padding:10,borderRadius:6}}>{g.nome} · {g.lista.length} interventi</h3>{review.filter(i=>i.gruppoKey===g.key).map(i=><section key={i.id} style={{border:"1px solid #d5dbe2",borderRadius:8,margin:"14px 0",padding:12}}>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"space-between",alignItems:"center"}}>
          <b>{dayjs(i.data).format("DD/MM/YYYY")} · Intervento #{i.id}</b>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}><button disabled={loading||creazione||erroreCaricamento} onClick={()=>setInterventoEdit(i.id)} style={{background:"#245c96",color:"white"}}>✏️ Modifica intervento</button><button disabled={loading||creazione} onClick={()=>toggleIntervento(i.gruppoKey,i.id)}>Escludi</button></div>
        </div>
        <p style={{whiteSpace:"pre-wrap"}}>{i.descrizione||"—"}</p>
        <b>Ore lavorate</b>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13,margin:"6px 0 12px"}}><thead><tr style={{textAlign:"left",background:"#f3f4f6"}}><th style={{padding:5}}>Operatore</th><th style={{padding:5,textAlign:"right"}}>Ore</th></tr></thead><tbody>{(i.ore_operatori||[]).map((o,j)=><tr key={j} style={{borderBottom:"1px solid #ddd"}}><td style={{padding:5}}>{o.operatori?.nome||"Operatore"}</td><td style={{padding:5,textAlign:"right"}}>{o.ore}</td></tr>)}</tbody></table>
        <b>Materiali</b>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13,margin:"6px 0"}}><thead><tr style={{textAlign:"left",background:"#f3f4f6"}}><th style={{padding:5}}>Q.tà</th><th style={{padding:5}}>Codice</th><th style={{padding:5}}>Descrizione</th></tr></thead><tbody>{(i.materiali_bollettino||[]).filter(m=>Number(m.quantita)>0).map((m,j)=><tr key={j} style={{borderBottom:"1px solid #ddd"}}><td style={{padding:5}}>{m.quantita}</td><td style={{padding:5,overflowWrap:"anywhere"}}>{m.codice||"—"}</td><td style={{padding:5}}>{m.descrizione||"—"}</td></tr>)}</tbody></table></div>
      </section>)}</div>)}
    </div>
    <div style={{position:"sticky",bottom:0,background:"#f3f4f6",padding:"12px 0",display:"flex",gap:8,flexWrap:"wrap"}}>
      <button disabled={creazione} onClick={()=>setReviewCliente(null)}>← Torna alla selezione</button>
      <button disabled={!review.length||loading||creazione||erroreCaricamento} onClick={()=>creaFatture(true)} style={createButton}>{creazione?(progresso||"Salvataggio…"):"✓ Conferma e metti in stampa ("+gruppiReview.length+" fatture)"}</button>
      {gruppiReview.length===1&&<button disabled={!review.length||loading||creazione||erroreCaricamento} onClick={()=>creaFatture(false)}>Conferma e apri anteprima PDF</button>}
    </div>
  </div>

  return (
    <div style={{ padding: 20 }}>
      <h2>💰 Fatture da preparare</h2>
      <p>{gruppiDelMese.length} clienti · {gruppiDelMese.reduce((n,[,l])=>n+l.length,0)} interventi da fatturare {mese?"nel mese selezionato":""}</p>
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

      <div style={{display:"flex",gap:12,alignItems:"end",flexWrap:"wrap",padding:12,border:"1px solid #d5dbe2",borderRadius:8,background:"#fff"}}>
        <label style={{display:"flex",flexDirection:"column",gap:5,fontWeight:600}}>Mese degli interventi
          <input type="month" value={mese} onChange={e=>cambiaMese(e.target.value)} disabled={loading||creazione} style={{padding:8,fontSize:15}}/>
        </label>
        <button disabled={loading||creazione||!mese} onClick={()=>cambiaMese("")} style={smallButton}>Tutti i mesi</button>
        <label style={{display:"flex",flexDirection:"column",gap:5,flex:"1 1 200px",fontWeight:600}}>Cliente
          <input placeholder="Cerca cliente..." value={ricerca} onChange={e=>setRicerca(e.target.value)} style={{padding:8,width:"100%",boxSizing:"border-box"}}/>
        </label>
        <div style={{flexBasis:"100%",fontSize:12,color:"#555"}}>{mese?"Seleziona e fattura soltanto gli interventi del mese scelto. Cambiando mese la selezione si azzera.":"Tutti i periodi visibili. Scegli un mese per limitare la fatturazione."}</div>
      </div>
      {loading && <p>Caricamento interventi...</p>}

      {!loading && visibili.length === 0 && (
        <p>Nessun intervento da fatturare con i filtri selezionati.</p>
      )}

      <div style={{position:"sticky",top:0,zIndex:5,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"12px 0",background:"#f3f4f6"}}>
        <button disabled={loading||erroreCaricamento||!visibili.length} onClick={selezionaVisibili}>Seleziona tutti i clienti visibili</button>
        <button disabled={loading||!totaleSelezionati} onClick={()=>setSelezionati({})}>Deseleziona tutti</button>
        <b>{gruppiSelezionati.length} clienti · {totaleSelezionati} interventi selezionati</b>
        <button disabled={!totaleSelezionati||loading||erroreCaricamento} onClick={()=>setReviewCliente(TUTTI_CLIENTI)} style={createButton}>👁 Controlla tutti i selezionati</button>
      </div>
      {!loading && visibili.map(([cliente,lista]) => {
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
            <h3>{nomeCliente(lista)}</h3>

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
