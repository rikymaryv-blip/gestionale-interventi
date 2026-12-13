const cmp=new Intl.Collator('it',{numeric:true,sensitivity:'base'}).compare
const upper=v=>String(v||'').trim().toUpperCase()
const rules=[
 [/^CONTATT[IO] AUSILIAR/,'Contatti ausiliari'],[/^TUBO RIGIDO/,'Tubi rigidi'],[/^SCN .*FISSATUBO/,'Fissatubi'],
 [/^PROF\.ALL\./,'Profili in alluminio'],[/^CASS\.AP/,'Cassette da parete'],[/^T1-EN .*CAN\. CABL/,'Canaline di cablaggio'],
 [/^P31-BASE/,'Passerelle P31'],[/^CHIUSINO/,'Chiusini'],[/^COPERTURA BINARIO/,'Coperture binario'],
 [/^MECCANISMO/,'Meccanismi'],[/^PALO /,'Pali'],[/^ETICHETT/,'Etichette'],[/^ADATTAT/,'Adattatori'],
 [/^(PRES\.|ULYSSE PR )IB/,'Prese industriali'],[/^QUADRO /,'Quadri'],[/^SUONERI/,'Suonerie'],[/^TRASMITTENTE /,'Trasmettitori'],
 [/^LAMPADINA |^COREPRO LEDBULB|GOCCIA LED/,'Lampadine LED'],[/^RIPETITORE WIRELESS/,'Ripetitori wireless'],
 [/^TASTO /,'Tasti'],[/^TELAIO /,'Telai'],[/^CONTROPORTA /,'Controporte'],[/^CORNICE /,'Cornici'],

 [/^PRES(?:A|\.)\s*IB\b/,'Prese industriali'],
 [/^PRESA\b/,'Prese'],[/^DEVIATORE\b/,'Deviatori'],[/^PULSANTE\b/,'Pulsanti'],
 [/^INTERRUTTORE\b/,'Interruttori'],[/^ADATTATORE\b/,'Adattatori'],
 [/^COPERCHIO\b/,'Coperchi'],[/^GIUNTO\b/,'Giunti'],[/^PIASTRA\b/,'Piastre'],
 [/^COLLARE\b/,'Collari'],[/^TAPPO\b/,'Tappi'],[/^SUPPORTO\b/,'Supporti'],
 [/^SCHEDA\b/,'Schede elettroniche'],[/^QUADRETTO\b/,'Quadretti']
]
export function family(a){
 const text=upper(a.descrizione)
 const d=text.startsWith(a.codice+" ")?text.slice(a.codice.length+1):text
 let type=String(a.tipo||''),series=upper(a.serie)
 if(/^FAZ-XAA/.test(d))type='Bobine di sgancio'
 if(/^FAZ-XUA/.test(d))type='Sganciatori di minima tensione'
 if(/^FAZ-XAM/.test(d))type='Contatti ausiliari'
 if(/^FAZ-PN-/.test(d))series='FAZ-PN'
 if(/^FAZ-/.test(d)&&series==='FAZ'&&type==='Magnetotermici modulari'){
  const suffix=d.split(' ')[0].match(/-(NA-DC|NA|RT|DC|SP)(?:-|$)/)?.[1]
  if(suffix)series+=' '+suffix
 }
 if(!series&&/^FF[125]/.test(a.codice))series=a.codice.slice(3).match(/^(FG16OR16|FG16R16|FS18OR18|FS17|FROR|H07RN-F)/)?.[1]||''
 if(!type||/^Da (verificare|classificare)/i.test(type))type=rules.find(([re])=>re.test(d))?.[1]||''
 let brand=String(a.produttore||'').trim()
 if(/marca da verificare/i.test(brand)){
  const prefix=upper(a.codice).slice(0,3)
  brand=({BTI:'BTicino',VIW:'Vimar',SNR:'Schneider Electric',CMC:'CAME',EAO:'Eaton',FIS:'Fischer',PHL:'Philips',LDV:'Ledvance'})[prefix]||(/^[A-Z][A-Z0-9]{2}$/.test(prefix)?prefix+' (sigla)':'')
 }
 if(!type||!brand)return null
 return {type,brand,series}
}
function sortKey(a){
 const d=upper(a.descrizione)
 const pole=d.match(/\b([1-4]P(?:\+N)?|[1-4]N)\b/)?.[1]||d.match(/\/([1-4]N?)(?:\b|-)/)?.[1]||''
 const amp=d.match(/\b([BCDKSZ])\s*(\d+(?:[.,]\d+)?)\s*(?:A\b|\/|\b)/)
 return [pole,amp?.[1]||'',Number(amp?.[2].replace(',','.')||0)]
}
function order(a,b){
 const x=sortKey(a),y=sortKey(b)
 return cmp(x[0],y[0])||cmp(x[1],y[1])||x[2]-y[2]||cmp(a.descrizione,b.descrizione)||cmp(a.codice,b.codice)
}
export function organize(rows){
 const groups=new Map(),review=[],seen=new Set()
 for(const a of rows){
  const code=upper(a.codice)
  if(!code||seen.has(code))continue
  seen.add(code)
  const f=family(a)
  if(!f){review.push(a);continue}
  const name=[f.brand,f.type,f.series].filter(Boolean).join(' · ')
  const id=upper(name)
  if(!groups.has(id))groups.set(id,{...f,id,name,rows:[]})
  groups.get(id).rows.push(a)
 }
 for(const g of groups.values())g.rows.sort(order)
 const priority=g=>g.type==='Magnetotermici modulari'?0:g.type==='Magnetotermici differenziali'?1:2
 const carts=[...groups.values()].sort((a,b)=>priority(a)-priority(b)||cmp(a.type,b.type)||cmp(a.brand,b.brand)||cmp(a.series,b.series))
 return {carts,review}
}
