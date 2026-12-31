import {useEffect,useState} from 'react'
import {supabase} from '../supabaseClient'
import {makeArchive,latestMaterials,isCatalogDoc} from './fontiMateriali220'

const HEADER='id,data,created_at,tipo,nome,nome_carrello,numero_ddt,numero_ordine,creatore_carrello,descrizione_ricerca,insieme_carrello,categoria_carrello'
const LINE='id,bolla_id,codice,descrizione,quantita,ordine'
const PREF='id,codice,descrizione,ultimo_utilizzo,unita_misura'
const size=1000
const empty={documents:[],favorites:[]}
let shared=null,flight=null,brandFlight=null
const brandCache=new Map(),brandChecked=new Set()
async function allPages(table,columns,setup=q=>q){
 const make=(from,count=false)=>setup(supabase.from(table).select(columns,count?{count:'exact'}:undefined)).order('id',{ascending:true}).range(from,from+size-1)
 const first=await make(0,true);if(first.error)throw first.error
 const rows=first.data||[];if(rows.length<size)return rows
 if(first.count==null){for(let start=size;;start+=size){const r=await make(start);if(r.error)throw r.error;rows.push(...(r.data||[]));if(!r.data||r.data.length<size)break}return rows}
 const offsets=[];for(let start=size;start<first.count;start+=size)offsets.push(start)
 const chunks=[];let next=0;await Promise.all(Array.from({length:Math.min(3,offsets.length)},async()=>{while(next<offsets.length){const i=next++,r=await make(offsets[i]);if(r.error)throw r.error;chunks[i]=r.data||[]}}));return rows.concat(...chunks)
}
async function recentArchive(){
 const headers=[],lines=[]
 for(let offset=0;;offset+=30){
  const h=await supabase.from('bolle_acquisto').select(HEADER).or('tipo.is.null,tipo.neq.carrello').order('created_at',{ascending:false,nullsFirst:false}).order('id',{ascending:false}).range(offset,offset+29)
  if(h.error)throw h.error;if(!h.data?.length)break;headers.push(...h.data)
  const ids=h.data.map(d=>d.id);lines.push(...await allPages('bolle_righe',LINE,q=>q.in('bolla_id',ids)))
  const archive=makeArchive(headers,lines,[]);if(latestMaterials(archive).length>=50||h.data.length<30)return archive
 }
 return makeArchive(headers,lines,[])
}
async function loadArchive(){
 const [headers,lines,prefs]=await Promise.all([allPages('bolle_acquisto',HEADER),allPages('bolle_righe',LINE),allPages('articoli_preferiti',PREF)])
 const catalogIds=headers.filter(isCatalogDoc).map(h=>h.id)
 // Only load metadata for catalog families; never load complete Sonepar documents here.
 const meta=new Map()
 if(catalogIds.length){try{for(const r of await allPages('bolle_acquisto','id,raw_json',q=>q.eq('categoria_carrello','CATALOGO_220V')))meta.set(r.id,r.raw_json)}catch(err){console.warn('Metadati catalogo non disponibili',err)}}
 return makeArchive(headers.map(h=>meta.has(h.id)?{...h,raw_json:meta.get(h.id)}:h),lines,prefs)
}
// Recupera le marche esatte quando sono disponibili nel listino già accessibile al gestionale.
// La ricerca funziona anche senza listino, con le marche del catalogo collegato e le sigle note.
async function brandsFor(archive){
 if(brandFlight)await brandFlight.catch(()=>{})
 const codes=[...new Set([...archive.documents.flatMap(d=>d.items),...archive.favorites].map(r=>r.code).filter(c=>c&&c.length<=100))].filter(c=>!brandChecked.has(c))
 if(!codes.length)return new Map(brandCache)
 const chunks=[];for(let i=0;i<codes.length;i+=160)chunks.push(codes.slice(i,i+160));let next=0
 brandFlight=Promise.all(Array.from({length:Math.min(5,chunks.length)},async()=>{while(next<chunks.length){const c=chunks[next++];const r=await supabase.from('articoli_listino').select('codice,produttore').in('codice',c);if(r.error)throw r.error;for(const x of r.data||[])if(x.produttore)brandCache.set(String(x.codice).trim().toUpperCase(),x.produttore);for(const code of c)brandChecked.add(code)}})).finally(()=>{brandFlight=null})
 await brandFlight;return new Map(brandCache)
}
function getArchive(force=false){
 if(flight)return flight
 if(!force&&shared&&Date.now()-shared.time<30000)return Promise.resolve(shared.archive)
 flight=loadArchive().then(archive=>{shared={archive,time:Date.now(),brands:null};return archive}).finally(()=>{flight=null});return flight
}
export default function useFontiMateriali220(){
 const [archive,setArchive]=useState(shared?.archive||empty),[recent,setRecent]=useState(null),[brands,setBrands]=useState(shared?.brands||new Map(brandCache)),[loading,setLoading]=useState(true),[brandLoading,setBrandLoading]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0)
 useEffect(()=>{
  let alive=true;setLoading(true);setError('');setRecent(null)
  recentArchive().then(r=>{if(alive)setRecent(r)}).catch(()=>{})
  getArchive(true).then(async a=>{if(!alive)return;setArchive(a);setLoading(false);if(shared?.archive===a&&shared.brands){setBrands(shared.brands);return}setBrandLoading(true);try{const b=await brandsFor(a);if(shared?.archive===a)shared.brands=b;if(alive)setBrands(b)}catch(err){if(alive)setError('Marche del listino non disponibili: uso catalogo e descrizioni già presenti.')}finally{if(alive)setBrandLoading(false)}}).catch(err=>{if(alive){setError('Impossibile aggiornare tutte le fonti. '+(err?.message||'Riprova.'));setLoading(false)}})
  return ()=>{alive=false}
 },[revision])
 return {archive,recent,brands,loading,brandLoading,error,refresh:()=>setRevision(r=>r+1)}
}
