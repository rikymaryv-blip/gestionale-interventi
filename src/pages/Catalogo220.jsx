import {organize} from './gruppiMateriali'
import {useEffect,useState,useMemo,useId} from 'react'
import {useLocation} from 'react-router-dom'
import {supabase} from '../supabaseClient'

const storageKey='catalogo-220v-2026'
const store=mode=>new Promise((resolve,reject)=>{
 const request=indexedDB.open(storageKey,1)
 request.onupgradeneeded=()=>request.result.createObjectStore('files')
 request.onerror=()=>reject(request.error)
 request.onsuccess=()=>{
  const db=request.result
  const tx=db.transaction('files',mode===undefined?'readonly':'readwrite')
  const s=tx.objectStore('files')
  const q=mode===undefined?s.get('data'):mode===null?s.delete('data'):s.put(mode,'data')
  tx.oncomplete=()=>{db.close();resolve(q.result)}
  tx.onabort=()=>{db.close();reject(tx.error)}
 }
})
let cache
export const getCatalog=()=>cache??=(store().then(r=>r||[]).catch(()=>[]))
async function update(rows){
 await store(rows)
 cache=Promise.resolve(rows||[])
 window.dispatchEvent(new Event('catalogo220'))
}
export function useCatalog(){
 const [rows,set]=useState([])
 useEffect(()=>{
  let active=true
  function refresh(){getCatalog().then(r=>{if(active)set(r)})}
  refresh();window.addEventListener('catalogo220',refresh)
  return ()=>{active=false;window.removeEventListener('catalogo220',refresh)}
 },[])
 return rows
}
const allowed=(url,host)=>typeof url==='string'&&url.startsWith('https://'+host+'/')
const image=s=>allowed(s,'ita-sonita.mo.cloudinary.net')||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)
const money=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',maximumFractionDigits:5})
const btn={background:'#006851',color:'white',border:0,borderRadius:7,padding:'10px 12px',fontWeight:650,cursor:'pointer',fontSize:14}
const box={padding:10,border:'1px solid #bbcdd7',borderRadius:7,maxWidth:'100%',boxSizing:'border-box',minWidth:0}
const words=a=>[a.codice,a.ref,a.personale,a.descrizione,a.produttore,a.tipo,a.serie,a.gruppo].join(' ').toUpperCase()
const filterText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const matchesFilter=(value,query)=>filterText(query).split(/\s+/).every(word=>filterText(value).includes(word))
function SearchFilter({label,placeholder,value,onChange,options}){
 const id=useId()
 return <div style={{position:'relative',flex:'1 1 210px',minWidth:0}}>
  <input type="text" list={id} autoComplete="off" aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)} style={{...box,width:'100%',paddingRight:value?40:10}}/>
  {value&&<button type="button" aria-label={'Cancella '+label} onClick={()=>onChange('')} style={{position:'absolute',right:5,top:4,bottom:4,border:0,borderRadius:6,background:'transparent',color:'#164e63',fontSize:20,cursor:'pointer',width:32}}>×</button>}
  <datalist id={id}>{options.filter(Boolean).map(x=><option key={x} value={x}/>)}</datalist>
 </div>
}
function decode(text){
 const {format,rows}=JSON.parse(text)
 if(format!=='220v-5014-v1'||!Array.isArray(rows)||rows.length!==4972||new Set(rows.map(a=>a.codice)).size!==rows.length)throw Error()
 return rows.map(a=>{
  if(typeof a.codice!=='string'||!a.codice.trim()||typeof a.descrizione!=='string'||typeof a.produttore!=='string'||a.costo!=null&&(!Number.isFinite(a.costo)||a.costo<=0))throw Error()
  return {...a,tecnica:Array.isArray(a.tecnica)?a.tecnica.filter(t=>typeof t==='string'):[],foto:image(a.foto)?a.foto:null,url:allowed(a.url,'www.sonepar.it')?a.url:null,pdf:allowed(a.pdf,'ita-sonita.mo.cloudinary.net')?a.pdf:null}
 })
}
export async function importCatalog220(file){
 const rows=decode(await file.text());await update(rows);return rows.length
}
function Item({a,action,onPick,requirePrice,disabled,board,notify}){
 const [qty,set]=useState('1'),[manual,price]=useState(''),[unit,um]=useState('PZ')
 const single=a.base==='PZ'||a.base==='M'
 const n=Number(qty),cost=single?a.costo:Number(manual.replace(',','.'))
 const blocked=disabled||!Number.isInteger(n)||n<1||n>9999||(requirePrice&&(!Number.isFinite(cost)||cost<=0))
 async function check(){
  try{
   const {data,error}=await supabase.from('articoli_prezzi').select('codice,prezzo_netto,unita_misura').eq('codice',a.codice).limit(2)
   const r=data?.[0]
   if(error||data.length!==1||!(Number(r.prezzo_netto)>0)||!r.unita_misura)throw Error()
   price(String(r.prezzo_netto));um(r.unita_misura);notify(a.codice+' · Netto dal listino 220V. Controlla importo e unità.')
  }catch{notify(a.codice+' · Nessun netto univoco nel listino 220V. Inserisci il prezzo verificato.')}
 }
 return <article style={{padding:12,borderRadius:9,background:'white',marginTop:8,overflowWrap:'anywhere',lineHeight:1.55}}>
  <div style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
   {a.foto&&<img loading="lazy" referrerPolicy="no-referrer" alt={a.codice} width="72" height="72" style={{objectFit:'contain'}} src={a.foto}/>}
   <div style={{flex:'1 1 190px'}}><strong>{a.codice}</strong> · {a.produttore}<br/>{a.descrizione}<br/>
    {a.ref&&<small>Produttore {String(a.ref)} · </small>}{a.personale&&<small>Personale {String(a.personale)} · </small>}
    {a.moduli&&<b>{a.moduli} mod. DIN {a.tecnica.some(t=>t.includes("nella descrizione"))?"(da verificare)":""} · </b>}
    {a.costo?<span><b>{money.format(a.costo)}</b> {single?'/ '+a.base:'· base Sonepar «per '+a.base+'»'}{a.netto>a.costo?' · netto '+money.format(a.netto):''}</span>:<b style={{color:'#904600'}}>Prezzo da verificare</b>}
   </div>
   {onPick&&<div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap',maxWidth:'100%'}}>
    {requirePrice&&!single&&<div style={{flexBasis:'100%'}}>
     <small>Conferma il costo per singola unità</small><br/>
     <input style={{...box,width:115}} aria-label="Costo unitario" placeholder="€ / unità" inputMode="decimal" value={manual} onChange={e=>price(e.target.value)}/>
     <input style={{...box,width:66}} aria-label="Unità" value={unit} onChange={e=>um(e.target.value.toUpperCase())}/>
     <button type="button" onClick={check}>Cerca nel listino 220V</button>
    </div>}
    {!board&&<input type="number" aria-label={'Quantità '+a.codice} value={qty} min="1" max="9999" style={{...box,width:74}} onChange={e=>set(e.target.value)}/>}
    <button type="button" style={{...btn,opacity:blocked?0.48:1}} disabled={blocked||(requirePrice&&!single&&!unit.trim())} onClick={()=>{
     if(onPick({...a,prezzo_netto:cost,unita_misura:single?a.base:unit},n)!==false)notify(a.codice+(board?' · Controlla e salva i dati.':' · '+n+' aggiunti alla bozza.'))
    }}>{action}</button>
   </div>}
  </div>
  <div style={{display:'flex',flexWrap:'wrap',gap:14,marginTop:5,fontSize:13}}>
   <a target="_blank" rel="noreferrer" href={a.url||'https://www.sonepar.it/catalog/it-it/search/'+encodeURIComponent(a.codice)+'?version=1'}>{a.url?'Apri prodotto':'Cerca su Sonepar'}</a>
   {a.pdf&&<a target="_blank" rel="noreferrer" href={a.pdf}>PDF tecnico</a>}
   {!!a.tecnica.length&&<details><summary style={{cursor:'pointer'}}>Caratteristiche</summary>{a.tecnica.map((t,i)=><div key={i}>{t}</div>)}</details>}
  </div>
 </article>
}
export function MaterialCarts({rows,props}){
 const {carts,review}=useMemo(()=>organize(rows),[rows])
 const [q,setQ]=useState(''),[brand,setBrand]=useState(''),[type,setType]=useState(''),[selected,choose]=useState(''),[limit,more]=useState(24),[note,notify]=useState(''),[inside,find]=useState('')
 const tokens=q.trim().toUpperCase().split(/\s+/)
 const all=[...carts,...(review.length?[{id:'review',name:'Da classificare',rows:review}]:[])]
 const shown=all.filter(g=>matchesFilter(g.type,type)&&matchesFilter(g.brand,brand)&&tokens.every(w=>g.name.toUpperCase().includes(w)||g.rows.some(a=>words(a).includes(w))))
 const count=shown.filter(g=>g.id!=='review').length
 const current=all.find(g=>g.id===selected)
 const set=id=>{choose(id);more(24);notify('');find('')}
 const options=k=>[...new Set(carts.map(g=>g[k]))].sort((a,b)=>a.localeCompare(b,'it'))
 const items=current?.rows.filter(a=>inside.trim().toUpperCase().split(/\s+/).every(w=>words(a).includes(w)))||[]
 const ready=items.filter(a=>a.costo>0&&['PZ','M'].includes(a.base))
 const chip={...btn,background:'white',color:'#164e63',border:'1px solid #aac8d5'}
 const flex={display:'flex',gap:7,flexWrap:'wrap',alignItems:'center',margin:'10px 0'}
 return <div>
 {!current?<><div style={flex}>
 <input aria-label="Cerca carrello per materiale" style={{...box,flex:'1 1 210px'}} placeholder="Es. Schneider IC40N, Vimar Plana…" value={q} onChange={e=>{setQ(e.target.value);more(24)}}/>
 <SearchFilter label="Tipo di materiale" placeholder="Scrivi materiale (es. magnetotermici)" value={type} onChange={v=>{setType(v);more(24)}} options={options('type')}/>
 <SearchFilter label="Marca carrello" placeholder="Scrivi marca (es. ABB)" value={brand} onChange={v=>{setBrand(v);more(24)}} options={options('brand')}/>
 </div><div style={flex}>
 {['Magnetotermici modulari','Magnetotermici differenziali','Blocchi differenziali associabili'].map((x,i)=><button type="button" key={x} style={type===x?btn:chip} onClick={()=>{setType(type===x?'':x);setQ('');more(24)}}>{['Magnetotermici','MT differenziali','Blocchi differenziali'][i]}</button>)}
 <button type="button" style={chip} onClick={()=>{setQ('');setType('');setBrand('');more(24)}}>Azzera</button>
 </div>
 <div style={flex}><b>{count} {count===1?'carrello':'carrelli'}</b><button type="button" style={chip} onClick={()=>set('review')}>Da classificare · {review.length}</button></div>
 {!shown.length&&<p>Nessun carrello trovato. Prova a cambiare marca o materiale.</p>}
 <div style={{maxHeight:'46vh',overflowY:'auto',display:'grid',gap:6,gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))'}}>
 {shown.slice(0,limit).map(g=><button type="button" key={g.id} style={{...chip,textAlign:'left',lineHeight:1.55}} onClick={()=>set(g.id)}><span style={{float:'right',background:'#e3f4ed',padding:'1px 8px',borderRadius:9}}>{g.rows.length}</span>{g.brand||g.name} {g.series&&<strong>· {g.series}</strong>}<br/><small>{g.type}</small></button>)}
 {limit<shown.length&&<button type="button" style={btn} onClick={()=>more(limit+24)}>Altri carrelli</button>}
 </div></>:<>
 <div style={flex}><button type="button" style={chip} onClick={()=>set('')}>← Carrelli</button><b>{current.name} · {items.length} articoli</b></div>
 <div style={flex}><input style={box} placeholder="Filtra nel carrello" value={inside} onChange={e=>{find(e.target.value);more(24)}}/>
 {props.prepare&&selected!=='review'&&items.length>0&&ready.length===items.length&&<button type="button" style={btn} onClick={()=>props.prepare(current.name,items)}>Prepara bozza · {items.length} righe</button>}</div>
 {props.prepare&&selected!=='review'&&<small>{ready.length===items.length?'Una unità per articolo visualizzato. Puoi cambiare le quantità prima di salvare.':(items.length-ready.length)+' prezzi o unità da verificare. Aggiungi le singole righe dopo il controllo.'}</small>}
 {props.disabled&&!props.prepare&&<p>Seleziona prima il cliente.</p>}
 <div role="status">{note}</div>
 <div key={selected} style={{maxHeight:'54vh',overflowY:'auto'}}>
 {items.slice(0,limit).map(a=><Item key={a.codice} a={a} {...props} notify={notify}/>)}
 {limit<items.length&&<button type="button" style={btn} onClick={()=>more(limit+24)}>Altri articoli</button>}
 </div>
 </>}
 </div>
}

export default function Catalogo220(props){
 const rows=useCatalog(),location=useLocation()
 const [q,search]=useState(''),[filter,change]=useState(''),[msg,notify]=useState(''),[limit,more]=useState(25)
 const [brand,select]=useState(''),[busy,wait]=useState(false)
 const tokens=q.trim().toUpperCase().split(/\s+/)
 const list=rows.filter(a=>matchesFilter(a.produttore,brand)&&(!filter||(filter==='price'?!!a.costo:filter==='missing'?!a.costo:filter==='photo'?!!a.foto:filter==='pdf'?!!a.pdf:filter==='tech'?!!a.tecnica.length:!!a.moduli))&&tokens.every(w=>words(a).includes(w)))
 async function load(file){
  if(!file)return
  wait(true)
  try{
   const data=decode(await file.text())
   await update(data);notify('Catalogo pronto. Cerca un codice o una descrizione.')
  }catch{notify('Caricamento non riuscito. Scegli Catalogo_220V.json e verifica lo spazio nel browser.')}
  finally{wait(false)}
 }
 if(props.carts&&rows.length)return <section style={{background:'#edf5f8',color:'#163a50',padding:12,borderRadius:10,marginBottom:15}}><b>Carrelli per materiale</b><MaterialCarts rows={rows} props={props}/></section>
 return <details id={props.carts?"carrelli-materiali":"catalogo220"} open={props.carts||location.hash==='#catalogo220'||undefined} style={{width:'100%',flexBasis:'100%',boxSizing:'border-box',background:'#edf5f8',color:'#163a50',padding:12,margin:'10px 0',borderRadius:10,textAlign:'left',fontSize:14}} onKeyDown={e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()}}>
  <summary style={{cursor:'pointer',fontWeight:750}}>{props.carts?'Carrelli per materiale':'Catalogo 220V'} · {rows.length?rows.length.toLocaleString('it-IT')+' articoli':'Carica archivio completo'}</summary>
  {!!rows.length&&props.action==="Aggiungi"&&<details style={{padding:10,background:"white",marginTop:8}}><summary style={{cursor:"pointer",fontWeight:700}}>Carrelli per materiale</summary><MaterialCarts rows={rows} props={props}/></details>}
  <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center',margin:'12px 0'}}>
   {!rows.length?<><label style={btn}>{busy?'Caricamento…':'Carica catalogo'}<input hidden disabled={busy} type="file" accept=".json,application/json" onChange={e=>{load(e.target.files[0]);e.target.value=''}}/></label><span>Scegli Catalogo_220V.json una volta per browser. Usa un dispositivo personale.</span></>:<>
    <input style={{...box,flex:'1 1 180px'}} placeholder="Codice, marca o descrizione" value={q} onChange={e=>{search(e.target.value);more(25)}}/>
    <SearchFilter label="Marca catalogo" placeholder="Scrivi marca (es. Schneider)" value={brand} onChange={v=>{select(v);more(25)}} options={[...new Set(rows.map(a=>a.produttore))].sort()}/>
    <select aria-label="Disponibilità dati" style={box} value={filter} onChange={e=>{change(e.target.value);more(25)}}><option value="">Tutti</option><option value="price">Con prezzo</option><option value="missing">Prezzo da verificare</option><option value="photo">Con foto</option><option value="pdf">Con PDF tecnico</option><option value="tech">Con caratteristiche</option><option value="modules">Con moduli DIN</option></select>
   </>}
  </div>
  {rows.length>0&&<small>{list.length} risultati · Prezzi Sonepar del 13/12/2026 · Verifica le promozioni prima dell’uso. {props.board?'Verifica i dati prima del salvataggio.':''}</small>}
  {props.disabled&&<p>Seleziona prima un cliente.</p>}
  <div role="status" style={{fontWeight:650}}>{msg}</div>
  <div style={{maxHeight:'55vh',overflowY:'auto'}}>
   {list.slice(0,limit).map(a=><Item key={a.codice} a={a} {...props} notify={notify}/>)}
   {limit<list.length&&<button style={btn} type="button" onClick={()=>more(limit+25)}>Altri 25</button>}
  </div>
  {!!rows.length&&<button type="button" style={{marginTop:12}} onClick={async()=>{if(confirm('Rimuovere il catalogo locale da questo browser?')){await update(null);search("");select("");change("");notify('Catalogo locale rimosso.')}}}>Rimuovi da questo browser</button>}
 </details>
}
