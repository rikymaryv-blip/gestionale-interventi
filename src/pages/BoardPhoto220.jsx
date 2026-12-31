import React,{useState} from 'react'
import {supabase} from '../supabaseClient'
const asInt=(n,min,max)=>n!==null&&n!==''&&Number.isInteger(Number(n))&&Number(n)>=min&&Number(n)<=max?Number(n):null
const text=x=>typeof x==='string'?x.trim().slice(0,250):''
export function normalizePhoto(data,catalog,types){
 const found=[],extras=[],warnings=Array.isArray(data.warnings)?data.warnings.map(text).filter(Boolean):[]
 const rows=asInt(data.rows,1,12)||3,cols=asInt(data.cols,1,48)||18,occupied=new Set()
 const normalized=x=>String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'')
 for(const d of data.devices||[]){
  const model=text(d.model),query=normalized(model)
  const exact=query?catalog.filter(a=>normalized(a.codice)===query||normalized(String(a.codice).slice(3))===query):[]
  const product=exact.length===1?exact[0]:null,r=asInt(d.row,0,rows-1),c=asInt(d.col,0,cols-1),w=asInt(d.width,1,cols)
  const type=types.includes(d.type)&&d.type!=='Magnetotermico + blocco Vigi'?d.type:'Dispositivo libero',desc=text(d.description)||[type,text(d.brand),model].filter(Boolean).join(' ')
  if(type==='Morsettiera'||r===null||c===null||w===null||c+w>cols||Array.from({length:w},(_,i)=>r+':'+(c+i)).some(k=>occupied.has(k))){
   extras.push({id:crypto.randomUUID(),codice:product?.codice||'',descrizione:desc+(model&&!product?' · CODICE LETTO '+model:'')+' · DA VERIFICARE',quantita:1});continue
  }
  for(let i=0;i<w;i++)occupied.add(r+':'+(c+i))
  found.push({id:crypto.randomUUID(),r,c,w,type,name:desc,model:product?.codice||'',articleDescription:product?.descrizione||desc,producer:text(d.brand),amp:text(String(d.amp??'')),poles:text(String(d.poles??'')),curve:text(d.curve),breaking:text(String(d.breaking??'')),ma:text(String(d.ma??'')),rcd:text(d.rcd),feed:'',cable:'',photoReview:true})
 }
 for(const x of (Array.isArray(data.extras)?data.extras:[]).slice(0,100)){const q=asInt(x.quantity,1,1000);extras.push({id:crypto.randomUUID(),codice:'',descrizione:[text(x.description),text(x.model),'DA VERIFICARE'].filter(Boolean).join(' · '),quantita:q||1})}
 return {rows,cols,devices:found,materialiExtra:extras,warnings}
}
async function resize(file){if(!file||!file.type.startsWith('image/')||file.size>25000000)throw Error('Seleziona una foto valida fino a 25 MB.');const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.84)}finally{bitmap.close()}}
export default function BoardPhoto220({clients,session,catalog,types,onCreate,onBack}){
 const [name,N]=useState(''),[client,C]=useState(''),[photo,P]=useState(''),[busy,B]=useState(false),[message,M]=useState(''),[result,R]=useState(null)
 async function file(e){const f=e.target.files?.[0];e.target.value='';if(!f)return;R(null);try{P(await resize(f));M('')}catch(err){M(err.message)}}
 async function scan(){if(!photo||!name.trim()||!client)return;B(true);M('');R(null);try{const {data}=await supabase.auth.getSession();if(!data.session)throw Error('Accedi al cloud per il riconoscimento automatico.');const res=await fetch('/api/foto-quadro',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({image:photo})});const raw=await res.json();if(!res.ok)throw Error(raw.error||'Riconoscimento non disponibile');R(normalizePhoto(raw,catalog,types));M('Verifica i dispositivi riconosciuti: non vengono presunti i collegamenti elettrici.')}catch(err){M(err.message)}finally{B(false)}}
 function create(){const c=clients.find(x=>String(x.id)===client);if(!c||!name.trim()||!result)return;onCreate({name:name.trim().toUpperCase(),cliente:c.nome.toUpperCase(),clienteId:c.id,...result,photoOrigin:true})}
 return <section><h3>CREA QUADRO DA FOTO</h3><div className="qfields"><label>NOME QUADRO<input value={name} onChange={e=>N(e.target.value)}/></label><label>CLIENTE<select value={client} onChange={e=>C(e.target.value)}><option value="">SELEZIONA</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label><label>SCATTA FOTO<input type="file" accept="image/*" capture="environment" onChange={file}/></label><label>CARICA DALLA GALLERIA<input type="file" accept="image/*" onChange={file}/></label></div>{photo&&<img src={photo} alt="Centralino fotografato" style={{maxHeight:320,maxWidth:'100%',objectFit:'contain'}}/>}<p className="qhint">L’immagine viene inviata all’analisi AI su richiesta; potrebbero applicarsi costi AI Gateway. I dati illeggibili, moduli e collegamenti richiedono verifica. Scatta solo una foto in condizioni di sicurezza, senza rimuovere protezioni.</p><div className="qbar"><button className="qprimary" disabled={!session||!photo||!name.trim()||!client||busy} onClick={scan}>{busy?'ANALISI IN CORSO…':'RICONOSCI CENTRALINO'}</button><button onClick={onBack} disabled={busy}>INDIETRO</button></div>{!session&&<p>Accedi al cloud Quadri dalla schermata principale.</p>}{message&&<p role="status">{message}</p>}{result&&<div><b>{result.devices.length} dispositivi modulari · {result.materialiExtra.length} voci da verificare</b><ul>{[...result.devices.map(d=>d.name+' · '+d.w+' M'),...result.materialiExtra.map(d=>d.descrizione+' × '+d.quantita),...result.warnings].map((v,i)=><li key={i}>{v}</li>)}</ul><button className="qprimary" disabled={!result.devices.length&&!result.materialiExtra.length} onClick={create}>CREA BOZZA QUADRO</button></div>}</section>
}
