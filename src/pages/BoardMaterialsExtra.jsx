import React,{useState} from 'react'
import {boardMaterials,queueBoardTransfer} from './quadriMateriali220'
import {useNavigate} from 'react-router-dom'
export function BoardExtra({board,onChange}){
 const [desc,D]=useState(''),[code,C]=useState(''),[qty,Q]=useState('1')
 const list=board.materialiExtra||[]
 function add(){if(!desc.trim()||!Number.isFinite(Number(qty))||Number(qty)<=0)return;onChange([...list,{id:crypto.randomUUID(),codice:code.trim().toUpperCase(),descrizione:desc.trim().toUpperCase(),quantita:Number(qty)}]);D('');C('');Q('1')}
 return <section style={{background:'white',border:'1px solid #b5c5d3',borderRadius:8,padding:12,margin:'12px 0'}}><h3>MORSETTI E MATERIALI SENZA MODULI</h3><div className="qfields"><label>CODICE (FACOLTATIVO)<input value={code} onChange={e=>C(e.target.value)}/></label><label>DESCRIZIONE<input value={desc} onChange={e=>D(e.target.value)} placeholder="MORSETTO PASSANTE 2,5 mm²"/></label><label>QUANTITÀ<input type="number" min="0.01" value={qty} onChange={e=>Q(e.target.value)}/></label></div><button className="qprimary" onClick={add} disabled={!desc.trim()||!(Number(qty)>0)}>＋ AGGIUNGI</button>{list.map(m=><div key={m.id} className="qbar"><span style={{flex:1}}>{m.codice} {m.descrizione} × {m.quantita}</span><button onClick={()=>onChange(list.filter(x=>x.id!==m.id))}>Elimina</button></div>)}<small>Questi materiali entrano nella distinta senza occupare moduli nel fronte quadro.</small></section>
}
export function BoardTransfer({boards}){
 const navigate=useNavigate(),[msg,M]=useState('')
 const rows=boardMaterials(boards)
 function transfer(destination){try{queueBoardTransfer(boards,destination);navigate(destination==='preventivi'?'/preventivi':'/interventi')}catch(e){M(e.message)}}
 if(!boards.length)return null
 return <details style={{background:'white',border:'1px solid #b5c5d3',padding:10,borderRadius:8,margin:'8px 0'}}><summary><b>DISTINTA MATERIALI · {boards.length} QUADRI · {rows.length} VOCI</b></summary>{rows.map((r,i)=><div key={i} style={{display:'flex',justifyContent:'space-between',gap:10,borderBottom:'1px solid #ddd',padding:4}}><span>{r.codice} {r.descrizione}</span><b>× {r.quantita}</b></div>)}<div className="qbar"><button className="qprimary" onClick={()=>transfer('interventi')}>INSERISCI IN INTERVENTO</button><button className="qprimary" onClick={()=>transfer('preventivi')}>INSERISCI IN PREVENTIVO</button></div>{msg&&<p role="alert">{msg}</p>}</details>
}
