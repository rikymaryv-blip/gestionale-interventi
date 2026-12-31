import {text,norm,uniq,cmp,enrich,matchQuery} from './ricercaAdattiva220'

export const scopes=[['all','TUTTO'],['bolle','BOLLE'],['carrelli','CARRELLI'],['preferiti','PREFERITI'],['catalogo','CATALOGO']]
export const scopeLabel=Object.fromEntries(scopes)
export const materialKey=(r)=>{
 const code=text(r?.code??r?.codice).toUpperCase(),desc=text(r?.description??r?.descrizione)
 return code&&code!=='BOLLA'?'COD:'+code:code==='BOLLA'?'':'DES:'+norm(desc)
}
const validMaterial=r=>materialKey(r)!==''&&materialKey(r)!=='DES:'
// Sigle Sonepar già riconosciute nel catalogo 220V. Per le altre si usa il produttore effettivo del catalogo/listino.
const knownBrands={VIW:'Vimar',SNR:'Schneider Electric',EAO:'Eaton',BTI:'BTicino',CMC:'CAME',CEM:'Cembre',LEG:'Legrand',GEW:'Gewiss',PHL:'Philips',FIS:'Fischer',FSC:'Fischer',FIN:'Finder',LDV:'Ledvance',HIK:'Hikvision',ITW:'Italweber',QBX:'Qubix',PAL:'Palazzoli',BEG:'Beghelli',AVE:'AVE',ABB:'ABB',LOV:'Lovato',OBO:'OBO Bettermann',THE:'Theben',DDR:'Delta Dore',HAG:'Hager',PHC:'Phoenix Contact',ORB:'Orbis',TCI:'TCI',BYD:'BYD',DEH:'DEHN',WAG:'Wago',PMP:'PM Flex'}
export const isCatalogDoc=f=>f.tipo==='carrello'&&f.categoria_carrello==='CATALOGO_220V'
export const sourceType=f=>isCatalogDoc(f)?'catalogo':f.tipo==='carrello'?'carrelli':'bolle'
export const docName=f=>text(f.nome_carrello)||text(f.nome)|| (f.numero_ddt?'DDT '+text(f.numero_ddt):f.numero_ordine?'ORDINE '+text(f.numero_ordine):'SENZA TITOLO')
export const docDate=f=>text(f.data).slice(0,10)
const created=f=>text(f.created_at)||docDate(f)
export const byImport=(a,b)=>created(b).localeCompare(created(a))||text(b.id).localeCompare(text(a.id))
const byDate=(a,b)=>docDate(b).localeCompare(docDate(a))||byImport(a,b)
const orderLine=(a,b)=>(a.ordine==null?Number.MAX_SAFE_INTEGER:Number(a.ordine))-(b.ordine==null?Number.MAX_SAFE_INTEGER:Number(b.ordine))||text(a.id).localeCompare(text(b.id))
export const lineItem=r=>({key:materialKey(r),code:text(r.codice??r.code).toUpperCase(),description:text(r.descrizione??r.description),originalQty:r.quantita,ordine:r.ordine,id:r.id})
export function makeArchive(headers,lines,prefs){
 const byDoc=new Map();for(const line of lines){if(!validMaterial(line))continue;const id=text(line.bolla_id);if(!byDoc.has(id))byDoc.set(id,[]);byDoc.get(id).push(lineItem(line))}
 const documents=headers.map(h=>({...h,kind:sourceType(h),title:docName(h),creator:text(h.creatore_carrello),typeCart:/^\[220V:(CLIENTE|IMPORTAZIONE|IMPORTATA)\] /.test(text(h.descrizione_ricerca))?'cliente':'fisso',items:(byDoc.get(text(h.id))||[]).sort(orderLine)})).filter(d=>d.items.length).sort(byDate)
 const favorites=[...prefs].sort((a,b)=>text(b.ultimo_utilizzo).localeCompare(text(a.ultimo_utilizzo))).filter(validMaterial).map(lineItem)
 return {documents,favorites}
}
// Catalog families are saved in the database; references are the original document and line IDs.
export function gateMotorType(description,code=''){
 const d=norm(description)
 if(/interrat|underg|\bfrog(?:-x)?\b|superfrog/.test(d))return 'INTERRATI'
 if(/articol|\b(?:ferni|stylo|fast70)\b/.test(d))return 'A BRACCIO ARTICOLATO (A LIBRO)'
 if(/telescop|\bats\d*/.test(d))return 'TELESCOPICI'
 if(/scorrevo|sliding|\b(?:bxv|bkv|bks|bkx|bx)\d|^cmc801ms-/i.test(d+' '+code)||/^CMC801MS-/i.test(code))return 'SCORREVOLI'
 if(/piston|battente|\b(?:axo|axi|ati|krono)\b/.test(d))return 'A PISTONE / BATTENTE'
 return 'ALTRI / DA VERIFICARE'
}
export function catalogFromArchive(archive,safePhoto){
 const envs=new Map(),rows=[]
 for(const doc of archive.documents.filter(isCatalogDoc)){
  const name=text(doc.insieme_carrello)||'CATALOGO', id='db:'+name
  if(!envs.has(id))envs.set(id,{id,name,carts:[]})
  const env=envs.get(id),carts=new Map()
  const split=name==='MOTORI CANCELLO'&&doc.title==='CAME - MOTORI',kit=name==='MOTORI CANCELLO'&&doc.title==='CAME - KIT'
  const metadata=new Map((Array.isArray(doc.raw_json?.archivio_220v)?doc.raw_json.archivio_220v:[]).map(r=>[text(r.code).toUpperCase(),r]))
  const chapter=name.match(/^\d+\b/)?.[0]||'db'
  for(const line of doc.items){
   if(!line.code)continue
   const m=metadata.get(line.code)||{},brand=text(m.brand)||(name==='MOTORI CANCELLO'&&doc.title.startsWith('CAME - ')?'CAME':'')
   const motorType=(split||kit)?gateMotorType(line.description,line.code):''
   const cartName=split?'MOTORI '+motorType:doc.title
   if(!carts.has(cartName))carts.set(cartName,{id:'db:'+doc.id+(split?':'+motorType:''),name:cartName,ids:[]})
   const cart=carts.get(cartName),id=chapter+':db:'+line.id,group=name+' · '+cartName
   const purchase=m.purchased==='Già acquistato'?'yes':m.purchased==='Non acquistato'?'no':'unknown'
   rows.push({id,code:line.code,description:line.description||line.code,brand,group,manufacturer:text(m.manufacturer_code),type:cartName,purchase,unit:text(m.unit),multiplier:text(m.multiplier),photo:safePhoto(m.photo),attributes:{...(m.attributes||{}),brand,device:doc.title,...(motorType?{type:motorType}:{})},fields:[]})
   cart.ids.push(id)
  }
  env.carts.push(...[...carts.values()].filter(c=>c.ids.length))
 }
 return {rows,envs:[...envs.values()].filter(e=>e.carts.length).sort((a,b)=>cmp.compare(a.name,b.name))}
}
export function latestMaterials(archive,n=50){
 const out=[],seen=new Set();for(const doc of archive.documents.filter(d=>d.kind==='bolle').sort(byImport)){for(const line of doc.items){if(seen.has(line.key))continue;seen.add(line.key);out.push({line,doc});if(out.length>=n)return out}}return out
}
function inferredType(d){const t=norm(d);if(/^cap[io]cord|^puntalin/.test(t))return 'Capicorda';if(/^lampadin|corepro led|goccia led|ledbulb/.test(t))return 'Lampadine LED';if(/magnetoterm.*differenz/.test(t))return 'Magnetotermici differenziali';if(/magnetoterm/.test(t))return 'Magnetotermici modulari';if(/^(?:tubo|guaina).*corrugat|^tubo flex/.test(t))return 'Tubi corrugati';if(/^tubo rigid/.test(t))return 'Tubi rigidi';if(/^pressacav/.test(t))return 'Pressacavi';if(/^scatol/.test(t))return 'Scatole, cassette e derivazione';return 'Da verificare'}
export function makeIndex(catalog,archive,brands=new Map()){
 const records=new Map(),origins=new Map(),aliases=new Map(),prefixes=new Map()
 for(const row of catalog){const k=materialKey(row);if(!k||k==='DES:')continue;records.set(k,{...row,key:k});origins.set(k,new Set(['catalogo']));aliases.set(k,new Set([row.search]));const p=row.code.slice(0,3),b=text(row.brand);if(b&&!/\(sigla\)|verificare|non indicato/i.test(b)&&p.length===3){if(!prefixes.has(p))prefixes.set(p,new Set());prefixes.get(p).add(b)}}
 const foundBrand=line=>{const code=line.code,prefix=code.slice(0,3),c=prefixes.get(prefix);return text(brands.get(code))||knownBrands[prefix]||(c?.size===1?[...c][0]:'')}
 function add(line,origin){
  const k=line.key;let r=records.get(k);const brand=foundBrand(line)
  if(!r){r=enrich({id:'fonte:'+k,key:k,code:line.code,description:line.description||line.code,brand,group:'',manufacturer:'',type:inferredType(line.description),purchase:'unknown',unit:'',photo:'',attributes:{},fields:[]});records.set(k,r);origins.set(k,new Set());aliases.set(k,new Set())}
  origins.get(k).add(origin);aliases.get(k).add(norm([line.code,line.description,brand].join(' ')))
  if(origin==='bolle')r.purchase='yes'
  if((!r.brand||/\(sigla\)|verificare|non indicato/i.test(r.brand))&&brand){r.brand=brand;r.attributes={...r.attributes,brand};if(!r.fields.includes('brand'))r.fields=['brand',...r.fields]}
 }
 // La descrizione di una riga non catalogata è la più recentemente importata, non una scelta casuale.
 for(const doc of [...archive.documents].sort(byImport))for(const line of doc.items)add(line,doc.kind)
 for(const line of archive.favorites)add(line,'preferiti')
 for(const [key,r] of records){const src=[...origins.get(key)];const joined=norm([r.search,...aliases.get(key)].join(' '));records.set(key,{...r,key,origins:src,search:joined})}
 return records
}
export const textMatch=(value,query)=>{const a=norm(value);return norm(query).split(' ').every(s=>a.includes(s))}
export function filterDocs(docs,scope,{name='',creator='',dateFrom='',dateTo='',cartType=''}={}){
 return docs.filter(d=>d.kind===scope&&textMatch([d.title,d.nome,d.nome_carrello,d.numero_ddt,d.numero_ordine,d.descrizione_ricerca,d.insieme_carrello,d.categoria_carrello].join(' '),name)&&textMatch(d.creator,creator)&&(!dateFrom||docDate(d)>=dateFrom)&&(!dateTo||(docDate(d)&&docDate(d)<=dateTo))&&(!cartType||d.kind!=='carrelli'||d.typeCart===cartType))
}
export function docsWithMatches(docs,allowed){
 return docs.map(doc=>({...doc,matches:doc.items.filter(r=>allowed.has(r.key))})).filter(doc=>doc.matches.length)
}
export function rowsForDocs(docs,index){
 const keys=new Set();const out=[];for(const doc of docs)for(const item of doc.items){if(keys.has(item.key))continue;const row=index.get(item.key);if(!row)continue;keys.add(item.key);out.push(row)}return out
}
export function filterByQuery(rows,q){return rows.filter(r=>matchQuery(r,q))}
export function sortByLabels(values){return uniq(values.filter(Boolean)).sort(cmp.compare)}
