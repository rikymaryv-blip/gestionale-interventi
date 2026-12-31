import React,{useState} from 'react'
import {Link} from 'react-router-dom'
import Papa from 'papaparse'
import dayjs from 'dayjs'
import {supabase} from '../supabaseClient'
import './Preventivi220.css'
const strip=s=>String(s??'').trim()
const number=s=>{let v=strip(s).replace(/€/g,'').replace(/\s/g,'');if(!v)return null;if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');let n=Number(v);return Number.isFinite(n)?n:null}
const date=s=>{let v=strip(s);if(v.includes('/')){let [d,m,y]=v.split('/');v=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!dayjs(v).isValid())throw Error('Data documento non valida: '+s);return v}
function row(c,d,q,p){const codice=strip(c).toUpperCase(),descrizione=strip(d),quantita=number(q),prezzo=number(p);if(!codice||!descrizione||!(quantita>0)||prezzo!==null&&prezzo<0)throw Error('Controlla codice, descrizione, quantità e prezzo: '+codice);return {codice,descrizione,quantita,prezzo}}
export default function SoneparAssistita(){
 const [type,T]=useState('bolla'),[docs,D]=useState([]),[msg,M]=useState(''),[busy,B]=useState(false)
 async function read(files){B(true);M('');D([]);try{
  const out=[]
  for(const file of files){if(file.size>5000000)throw Error('File troppo grande.')
   if(file.name.toLowerCase().endsWith('.json')){if(type!=='carrello')throw Error('Il JSON dell’estensione contiene carrelli, non DDT.');const j=JSON.parse(await file.text());if(j.version!==1||!Array.isArray(j.rows)||!j.rows.length)throw Error('JSON non valido');out.push({tipo:'carrello',nome_carrello:strip(j.name||j.cartName||file.name.replace(/\.json$/i,'')),data:dayjs().format('YYYY-MM-DD'),righe:j.rows.map(r=>row(r.code,r.description,r.qty,r.price))});continue}
   const buffer=await file.arrayBuffer();let content=new TextDecoder('utf-8').decode(buffer);if(content.includes('\uFFFD'))content=new TextDecoder('windows-1252').decode(buffer)
   const parsed=Papa.parse(content,{skipEmptyLines:'greedy'});if(parsed.errors.length)throw Error('CSV non leggibile: '+file.name)
   const [header,...lines]=parsed.data;const h=header.map(s=>strip(s).toLowerCase());const find=re=>h.findIndex(x=>re.test(x));const pi=find(/prezzo.*netto|netto.*unit|prezzo.*unit|unit.*netto/)
   if(type==='bolla'){
    if(h.length<17||!h.some(x=>/ordine/.test(x))||!h.some(x=>/ddt|bolla/.test(x)))throw Error('Usa il CSV storico documenti Sonepar, non il CSV carrello.')
    const grouped=new Map()
    for(const l of lines){const ordine=strip(l[3]);if(!ordine)continue;const ddt=strip(l[12])||'NO_DDT_'+ordine;const k=ordine+'|'+ddt;let d=grouped.get(k);if(!d){d={tipo:'bolla',numero_ordine:ordine,numero_ddt:ddt,data:date(l[0]),creatore_carrello:strip(l[9]),nome_carrello:strip(l[4]),righe:[]};grouped.set(k,d)}d.righe.push(row(l[14],l[13],l[16],pi>=0?l[pi]:null))}
    out.push(...grouped.values())
   }else{
    if(h.length<11||!h.some(x=>/codice|articolo/.test(x))||!h.some(x=>/quant/.test(x)))throw Error('Usa il CSV carrello Sonepar originale o il JSON del connettore.')
    out.push({tipo:'carrello',nome_carrello:strip(lines[0]?.[17])||file.name.replace(/\.csv$/i,''),data:dayjs().format('YYYY-MM-DD'),righe:lines.map(l=>row(l[1],l[6],l[10],pi>=0?l[pi]:null))})
   }
  }
  if(!out.length||out.some(d=>!d.righe.length||d.righe.length>1500))throw Error('Nessuna riga valida o documento troppo grande.')
  D(out.map(d=>({...d,selected:true})));M('Controlla anteprima e prezzi prima dell’importazione. I prezzi non identificabili restano vuoti.')
 }catch(e){M(e.message)}finally{B(false)}}
 async function save(){B(true);M('');let count=0,skip=0;try{
 const {data}=await supabase.auth.getSession();if(!data.session)throw Error('Accedi prima al cloud dei Quadri con il tuo account.')
 for(const d of docs.filter(d=>d.selected)){const {righe,selected,...doc}=d;const {data:result,error}=await supabase.rpc('importa_sonepar_assistita',{p_doc:doc,p_rows:righe});if(error)throw error;if(result==='IMPORTATO')count++;else skip++}
 D([]);M(count+' documenti importati; '+skip+' già presenti, saltati. Consultali in BOLLE o CARRELLI.')
 }catch(e){M(count+' importati, '+skip+' saltati. '+e.message)}finally{B(false)}}
 return <div className="p220"><h2>SONEPAR · IMPORTAZIONE ASSISTITA</h2><a href="https://www.sonepar.it/" target="_blank" rel="noopener noreferrer">APRI PORTALE SONEPAR ↗</a><p>Accedi a Sonepar e scarica i documenti o il carrello; per il carrello puoi utilizzare anche il file JSON prodotto dal connettore 220V. Nessuna password viene richiesta dal gestionale.</p><div className="p220-actions"><button className={type==='bolla'?'p220-primary':''} disabled={busy} onClick={()=>{T('bolla');D([])}}>BOLLE</button><button className={type==='carrello'?'p220-primary':''} disabled={busy} onClick={()=>{T('carrello');D([])}}>CARRELLI</button></div><label>SELEZIONA FILE SONEPAR<input type="file" multiple accept={type==='bolla'?'.csv':'.csv,.json'} disabled={busy} onChange={e=>{read([...e.target.files]);e.target.value=''}}/></label>{msg&&<p role="status" className="p220-status">{msg}</p>}{docs.map((d,i)=><details key={i}><summary><label style={{display:'inline'}}><input type="checkbox" checked={d.selected} onChange={e=>D(old=>old.map((j,k)=>k===i?{...j,selected:e.target.checked}:j))}/> {d.numero_ddt||d.nome_carrello} · {d.righe.length} righe</label></summary>{type==='carrello'&&<label>NOME CARRELLO<input value={d.nome_carrello} onChange={e=>D(old=>old.map((j,k)=>k===i?{...j,nome_carrello:e.target.value}:j))}/></label>}<div className="p220-table"><table><thead><tr><th>Codice</th><th>Descrizione</th><th>Q.tà</th><th>Netto</th></tr></thead><tbody>{d.righe.map((r,j)=><tr key={j}><td>{r.codice}</td><td>{r.descrizione}</td><td>{r.quantita}</td><td>{r.prezzo??'—'}</td></tr>)}</tbody></table></div></details>)}{!!docs.length&&<button className="p220-primary" disabled={busy||!docs.some(d=>d.selected)} onClick={save}>CONFERMA IMPORTAZIONE</button>}<div className="p220-actions"><Link to="/bolle">ARCHIVIO BOLLE</Link><Link to="/carrelli">ARCHIVIO CARRELLI</Link><Link to="/quadri">ACCESSO CLOUD</Link></div></div>
}
