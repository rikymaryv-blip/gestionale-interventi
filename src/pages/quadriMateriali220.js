export const BOARD_TRANSFER='220v.quadri.transfer.v1'
export const materialCode=m=>String(m.codice||'').trim().toUpperCase()
export function boardMaterials(boards){
 const rows=new Map()
 const add=(code,desc,qty=1)=>{
  const codice=String(code||'').trim().toUpperCase(),descrizione=String(desc||'').trim()
  if(!codice&&!descrizione)return
  const quantita=Number(qty);if(!Number.isFinite(quantita)||quantita<=0)return
  const key=codice?'C:'+codice:'D:'+descrizione.toUpperCase()
  const old=rows.get(key);rows.set(key,{codice,descrizione:old?.descrizione||descrizione,quantita:(old?.quantita||0)+quantita})
 }
 for(const b of boards){
  if(b.enclosure?.code||b.enclosure?.desc)add(b.enclosure?.code,b.enclosure?.desc||'Centralino')
  for(const d of b.devices||[]){
   add(d.model,d.articleDescription||[d.type,d.name,d.amp?d.amp+' A':''].filter(Boolean).join(' '),d.type==='Morsettiera'?Number(d.terminalQty)||1:1)
   if(d.type==='Magnetotermico + blocco Vigi')add(d.vigiModel,d.vigiDescription||'Blocco Vigi')
  }
  for(const m of b.materialiExtra||[])add(m.codice,m.descrizione,m.quantita)
 }
 return [...rows.values()]
}
export function queueBoardTransfer(boards,destination){
 const first=boards[0];if(!first||!first.clienteId)throw Error('Associa il quadro a un cliente dell’anagrafica prima di importare.')
 if(boards.some(b=>String(b.clienteId)!==String(first.clienteId)))throw Error('Seleziona quadri dello stesso cliente.')
 const rows=boardMaterials(boards);if(!rows.length)throw Error('Nessun materiale presente.')
 sessionStorage.setItem(BOARD_TRANSFER,JSON.stringify({destination,clienteId:String(first.clienteId),cliente:first.cliente,cantiere:boards.every(b=>b.cantiere===first.cantiere)?first.cantiere:'',rows,boards:boards.map(b=>b.name),created:Date.now()}))
}
export function readBoardTransfer(destination){
 try{const t=JSON.parse(sessionStorage.getItem(BOARD_TRANSFER));return t?.destination===destination&&Date.now()-t.created<3600000&&Array.isArray(t.rows)?t:null}catch{return null}
}
export function clearBoardTransfer(){sessionStorage.removeItem(BOARD_TRANSFER)}
