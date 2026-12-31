import React,{useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import dayjs from 'dayjs'
import {supabase} from '../supabaseClient'
import RicercaGuidata220 from './RicercaGuidata220'
import {readBoardTransfer,clearBoardTransfer} from './quadriMateriali220'
import './Preventivi220.css'
const today=()=>dayjs().format('YYYY-MM-DD')
const blank=()=>({cliente_id:'',cantiere_id:'',data:today(),descrizione:'',ore:0,tariffa:0,ricarico:0,materiali:[],stato:'BOZZA'})
const key=m=>String(m.codice||'').trim().toUpperCase()||'DESC:'+String(m.descrizione||'').toUpperCase()
const num=x=>Number(x)||0
const euro=x=>Number(x).toLocaleString('it-IT',{style:'currency',currency:'EUR'})
const round=x=>Math.round((x+Number.EPSILON)*100)/100
const positive=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0
async function getNet(rows){
 const codes=[...new Set(rows.map(m=>String(m.codice||'').trim().toUpperCase()).filter(Boolean))]
 const map=new Map()
 for(let i=0;i<codes.length;i+=100){
  const chunk=codes.slice(i,i+100)
  const results=await Promise.all([supabase.from('articoli_listino').select('codice,prezzo_netto').in('codice',chunk),supabase.from('articoli_prezzi').select('codice,prezzo_netto,aggiornato_il').in('codice',chunk).order('aggiornato_il',{ascending:false}),supabase.from('bolle_righe').select('codice,prezzo,bolle_acquisto!inner(data,tipo)').in('codice',chunk).gt('prezzo',0).limit(3000)])
  for(const [idx,r] of results.entries()){
   let data=r.data||[]
   if(idx===2)data=data.filter(a=>a.bolle_acquisto?.tipo!=='carrello').sort((a,b)=>String(b.bolle_acquisto?.data||'').localeCompare(String(a.bolle_acquisto?.data||'')))
   for(const a of data){const p=idx===2?a.prezzo:a.prezzo_netto,k=String(a.codice).toUpperCase();if(positive(p)&&Number(p)>0&&!map.has(k))map.set(k,{prezzo:Number(p),fonte:idx===2?'BOLLA ACQUISTO':'LISTINO NETTO'})}
  }
 }
 return map
}
export default function Preventivi220(){
 const [session,S]=useState(undefined)
 useEffect(()=>{let alive=true;supabase.auth.getSession().then(({data})=>{if(alive)S(data.session||null)}).catch(()=>{if(alive)S(null)});const {data}=supabase.auth.onAuthStateChange((_,s)=>S(s));return()=>{alive=false;data.subscription.unsubscribe()}},[])
 if(session===undefined)return <p>Caricamento…</p>
 if(!session)return <div className="p220"><h2>PREVENTIVI</h2><p>Accedi con lo stesso account cloud utilizzato per i quadri. I prezzi netti e i preventivi sono riservati al tuo account.</p><Link to="/quadri">ACCEDI AI QUADRI / CLOUD →</Link></div>
 return <Workspace key={session.user.id} user={session.user}/>
}
function Workspace({user}){
 const [saved,Saved]=useState([]),[clients,Clients]=useState([]),[sites,Sites]=useState([]),[form,F]=useState(null),[scope,Scope]=useState(''),[msg,M]=useState(''),[busy,B]=useState(false),[search,Search]=useState(''),[pricing,Pricing]=useState(false),[transfer,T]=useState(()=>readBoardTransfer('preventivi'))
 const [free,Free]=useState({codice:'',descrizione:'',quantita:1,prezzo:''})
 const [printMode,Print]=useState('')
 const update=(k,v)=>F(old=>({...old,[k]:v,stato:'BOZZA'}))
 async function load(){const {data,error}=await supabase.from('preventivi_220v').select('*').eq('owner_id',user.id).order('updated_at',{ascending:false});if(error)M(error.message);else Saved(data||[])}
 useEffect(()=>{load();let live=true;(async()=>{let all=[];for(let i=0;;i+=500){const {data,error}=await supabase.from('clienti').select('id,nome').order('nome').range(i,i+499);if(error){M(error.message);return}all.push(...(data||[]));if(!data||data.length<500)break}if(live)Clients(all)})();return()=>{live=false}},[])
 useEffect(()=>{let live=true;Sites([]);if(form?.cliente_id)supabase.from('cantieri').select('id,nome').eq('cliente_id',form.cliente_id).order('nome').then(({data,error})=>{if(live){Sites(data||[]);if(error)M(error.message)}});return()=>{live=false}},[form?.cliente_id])
 const clientName=id=>clients.find(x=>x.id===id)?.nome||''
 const siteName=id=>sites.find(x=>x.id===id)?.nome||''
 function newForm(){F({...blank(),...(transfer?{cliente_id:transfer.clienteId,descrizione:'QUADRI '+transfer.boards.join(', ')}:{})});Pricing(false);M('')}
 function edit(p){F({...p,materiali:p.materiali||[]});Pricing(false);M('')}
 async function add(rows,merge=false){B(true);M('');try{
  const price=await getNet(rows);F(old=>{if(!old)return old;let materials=[...old.materiali];for(const row of rows){let i=materials.findIndex(m=>key(m)===key(row));if(i>=0){if(merge)materials[i]={...materials[i],quantita:num(materials[i].quantita)+num(row.quantita)};continue}const p=price.get(String(row.codice||'').toUpperCase());materials.push({...row,id:crypto.randomUUID(),prezzo:positive(row.prezzo)?Number(row.prezzo):p?.prezzo??'',fonte:positive(row.prezzo)?'INSERITO':p?.fonte||'DA VERIFICARE',ricarico:null})}return {...old,materiali:materials,stato:'BOZZA'}});M('Materiali inseriti. Controlla i prezzi netti mancanti.')
 return true
 }catch(err){M(err.message);return false}finally{B(false)}}
 function patchRow(i,k,v){F(old=>({...old,stato:'BOZZA',materiali:old.materiali.map((r,j)=>i===j?{...r,[k]:v}:r)}))}
 const missing=form?.materiali.filter(m=>!positive(m.prezzo)).length||0
 const net=form?.materiali.reduce((n,r)=>n+round(num(r.quantita)*num(r.prezzo)),0)||0
 const saleLine=r=>round(num(r.quantita)*num(r.prezzo)*(1+num(r.ricarico??form.ricarico)/100))
 const sale=form?.materiali.reduce((n,r)=>n+saleLine(r),0)||0
 const labor=round(num(form?.ore)*num(form?.tariffa))
 function validate(){if(!form.cliente_id||!form.data||!form.descrizione.trim())throw Error('Compila cliente, data e descrizione.');if(form.cantiere_id&&!sites.some(s=>s.id===form.cantiere_id))throw Error('Controlla il cantiere.');if(form.materiali.some(r=>!r.descrizione?.trim()||!Number.isFinite(Number(r.quantita))||Number(r.quantita)<=0))throw Error('Controlla descrizioni e quantità.');if(!positive(form.ore)||!positive(form.tariffa)||!positive(form.ricarico)||form.materiali.some(r=>r.ricarico!=null&&r.ricarico!==''&&!positive(r.ricarico)))throw Error('Controlla ore, tariffa e ricarichi.')}
 async function save(emit=false){B(true);M('');try{validate();if(emit&&(missing||(num(form.ore)>0&&!num(form.tariffa))))throw Error('Completa i prezzi netti e la tariffa oraria.');const {cliente_id,cantiere_id,data,descrizione,ore,tariffa,ricarico,materiali}=form;const row={cliente_id,cantiere_id:cantiere_id||null,data,descrizione,ore:num(ore),tariffa:num(tariffa),ricarico:num(ricarico),materiali,stato:emit?'EMESSO':form.stato,updated_at:new Date().toISOString()};const q=form.id?supabase.from('preventivi_220v').update(row).eq('id',form.id).eq('owner_id',user.id):supabase.from('preventivi_220v').insert({...row,owner_id:user.id});const {data:record,error}=await q.select().single();if(error)throw error;F(record);await load();M('Preventivo salvato.');return true}catch(e){M(e.message);return false}finally{B(false)}}
 async function print(mode){try{validate();if(missing)throw Error('Completa tutti i prezzi netti prima di stampare.');if(mode==='cliente'&&!(await save(true)))return;Print(mode);setTimeout(()=>window.print(),120)}catch(e){M(e.message)}}
 useEffect(()=>{const done=()=>Print('');window.addEventListener('afterprint',done);return()=>window.removeEventListener('afterprint',done)},[])
 return <div className="p220"><div className="p220-screen"><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0,display:"grid",gap:12}}><h2>PREVENTIVI</h2>{msg&&<p role="status" className="p220-status">{msg}</p>}
 {!form?<><button className="p220-primary" onClick={newForm}>＋ NUOVO PREVENTIVO{transfer?' DA QUADRI':''}</button><input placeholder="CERCA CLIENTE O PREVENTIVO" value={search} onChange={e=>Search(e.target.value)}/><h3>PREVENTIVI SALVATI</h3>{saved.filter(p=>(clientName(p.cliente_id)+' '+p.descrizione).toUpperCase().includes(search.toUpperCase())).map(p=><button className="p220-saved" key={p.id} onClick={()=>edit(p)}><b>{clientName(p.cliente_id)} · {p.descrizione}</b><small>{p.data} · {p.stato}</small></button>)}{!saved.length&&<p>Nessun nuovo preventivo salvato.</p>}</>:<>
 <button disabled={busy} onClick={()=>{if(confirm('Tornare all’elenco? Le modifiche non salvate saranno perse.'))F(null)}}>← PREVENTIVI</button><div className="p220-grid"><label>CLIENTE<select value={form.cliente_id} onChange={e=>F(old=>({...old,cliente_id:e.target.value,cantiere_id:'',stato:'BOZZA'}))}><option value="">SELEZIONA</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label><label>CANTIERE<select value={form.cantiere_id||''} onChange={e=>update('cantiere_id',e.target.value)}><option value="">NESSUN CANTIERE</option>{sites.map(s=><option key={s.id} value={s.id}>{s.nome}</option>)}</select></label><label>DATA DI CREAZIONE<input type="date" value={form.data} onChange={e=>update('data',e.target.value)}/></label><label>TOTALE ORE<input type="number" min="0" step=".25" value={form.ore} onChange={e=>update('ore',e.target.value)}/></label></div><label>DESCRIZIONE LAVORI<textarea value={form.descrizione} onChange={e=>update('descrizione',e.target.value)}/></label>
 <h3>MATERIALI</h3>{transfer&&<section className="p220-status"><b>{transfer.boards.length} QUADRI · {transfer.rows.length} VOCI</b><button disabled={busy||form.cliente_id!==transfer.clienteId} onClick={async()=>{if(transfer.cantiere){const site=sites.find(s=>s.nome.toUpperCase()===transfer.cantiere.toUpperCase());if(site)update('cantiere_id',site.id)}if(await add(transfer.rows,true)){clearBoardTransfer();T(null)}}}>IMPORTA DISTINTA QUADRI</button><button onClick={()=>{clearBoardTransfer();T(null)}}>ANNULLA</button></section>}
 <div className="p220-actions">{[['all','RICERCA MATERIALI'],['bolle','BOLLE'],['carrelli','CARRELLI'],['preferiti','PREFERITI']].map(([s,l])=><button disabled={busy||!form.cliente_id} key={s} onClick={()=>Scope(s)}>{l}</button>)}</div>{scope&&<RicercaGuidata220 initialScope={scope} existing={form.materiali} disabled={busy||!form.cliente_id} onInsert={(rows,merge)=>{add(rows,merge);return true}} onClose={()=>Scope('')}/>}
 <details><summary>＋ INSERIMENTO LIBERO</summary><div className="p220-grid">{[['codice','CODICE'],['descrizione','DESCRIZIONE'],['quantita','QUANTITÀ'],['prezzo','NETTO UNITARIO €']].map(([k,l])=><label key={k}>{l}<input type={k==='quantita'||k==='prezzo'?'number':'text'} min="0" step="any" value={free[k]} onChange={e=>Free(old=>({...old,[k]:e.target.value}))}/></label>)}</div><button disabled={busy||!free.descrizione.trim()||Number(free.quantita)<=0} onClick={()=>{add([{...free,quantita:Number(free.quantita)}],true);Free({codice:'',descrizione:'',quantita:1,prezzo:''})}}>AGGIUNGI</button></details>
 <div className="p220-table"><table><thead><tr><th>ARTICOLO</th><th>Q.TÀ</th><th>NETTO €</th>{pricing&&<th>RICARICO %</th>}<th>TOTALE €</th><th/></tr></thead><tbody>{form.materiali.map((r,i)=><tr key={r.id||i}><td><b>{r.codice}</b><br/>{r.descrizione}<br/><small>{r.fonte}</small></td><td><input aria-label="Quantità" type="number" min=".01" step="any" value={r.quantita} onChange={e=>patchRow(i,'quantita',e.target.value)}/></td><td><input aria-label="Prezzo netto" className={positive(r.prezzo)?'':'p220-required'} type="number" min="0" step="any" value={r.prezzo??''} onChange={e=>{patchRow(i,'prezzo',e.target.value);patchRow(i,'fonte','MANUALE')}}/></td>{pricing&&<td><input aria-label="Ricarico personalizzato" type="number" min="0" step="any" placeholder={String(form.ricarico)} value={r.ricarico??''} onChange={e=>patchRow(i,'ricarico',e.target.value===''?null:e.target.value)}/></td>}<td>{positive(r.prezzo)?euro(pricing?saleLine(r):round(num(r.quantita)*num(r.prezzo))):'DA VERIFICARE'}</td><td><button onClick={()=>update('materiali',form.materiali.filter((_,j)=>j!==i))}>×</button></td></tr>)}</tbody></table></div>
 <p><b>TOTALE NETTO MATERIALI: {euro(net)}</b>{missing>0&&' · '+missing+' prezzi da completare'}</p><div className="p220-actions"><button disabled={busy} onClick={()=>print('netto')}>PDF PREZZI NETTI</button><button className="p220-primary" onClick={()=>Pricing(true)}>ELABORA PREZZI DI VENDITA</button></div>
 {pricing&&<section><div className="p220-grid"><label>RICARICO GENERALE MATERIALI %<input type="number" min="0" step="any" value={form.ricarico} onChange={e=>update('ricarico',e.target.value)}/></label><label>TARIFFA ORARIA €<input type="number" min="0" step="any" value={form.tariffa} onChange={e=>update('tariffa',e.target.value)}/></label></div><small>Lascia vuoto il ricarico della singola riga per usare quello generale.</small><p>Materiali: {euro(sale)} · Manodopera: {euro(labor)}</p><h3>TOTALE IVA ESCLUSA: {euro(sale+labor)}</h3><button disabled={busy} onClick={()=>print('cliente')}>PDF PREVENTIVO CLIENTE</button></section>}
 <button disabled={busy} className="p220-primary" onClick={()=>save()}>SALVA PREVENTIVO</button></>}</fieldset></div>
 {printMode&&form&&<div className="p220-print"><h1>{printMode==='netto'?'DISTINTA PREZZI NETTI – USO INTERNO':'PREVENTIVO'}</h1><p>Cliente: {clientName(form.cliente_id)} · Cantiere: {siteName(form.cantiere_id)}<br/>Data: {form.data}</p><p>{form.descrizione}</p><table><thead><tr><th>Codice / descrizione</th><th>Q.tà</th><th>Prezzo unitario</th><th>Totale</th></tr></thead><tbody>{form.materiali.map((r,i)=><tr key={i}><td>{r.codice} {r.descrizione}</td><td>{r.quantita}</td><td>{euro(printMode==='netto'?num(r.prezzo):num(r.prezzo)*(1+num(r.ricarico??form.ricarico)/100))}</td><td>{euro(printMode==='netto'?round(num(r.quantita)*num(r.prezzo)):saleLine(r))}</td></tr>)}</tbody></table><h3>Materiali: {euro(printMode==='netto'?net:sale)}</h3><p>Ore previste: {form.ore}{printMode==='cliente'?' · Manodopera: '+euro(labor):''}</p>{printMode==='cliente'&&<h2>Totale IVA esclusa: {euro(sale+labor)}</h2>}</div>}</div>
}
