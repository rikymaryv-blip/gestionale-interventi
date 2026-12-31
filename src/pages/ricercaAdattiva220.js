// Ricerca locale: i dati tecnici vengono letti dagli archivi dell'utente, non dal codice.
export const text=v=>String(v??'').trim()
export const norm=v=>text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)[.,](?=\d)/g,'$1.').replace(/mm\s*[²2]|mmq/g,'mm2').replace(/\s+/g,' ')
export const uniq=a=>[...new Set(a)]
export const cmp=new Intl.Collator('it',{numeric:true,sensitivity:'base'})
export const labels={brand:'Produttore',diameter:'Diametro',color:'Colore',modules:'Moduli',size:'Dimensioni',type:'Tipologia',series:'Serie',current:'Corrente (A)',poles:'Numero poli',icn:'Potere di interruzione (kA)',diff:'Classe differenziale',sensitivity:'Sensibilità',section:'Sezione (mm²)',hole:'Foro (mm)',kelvin:'Colore luce (K)',watts:'Potenza (W)',lumens:'Resa luminosa (lm)',socket:'Attacco',dimmer:'Dimmerabile',voltage:'Tensione',ip:'Grado IP',curve:'Curva',mounting:'Montaggio',material:'Materiale',length:'Lunghezza',cores:'Numero conduttori',thread:'Filettatura',cableRange:'Diametro cavo',threadtype:'Tipo filettatura',gateWeight:'Peso cancello',leafLength:'Lunghezza anta',frequency:'Frequenza radio',encoder:'Encoder',control:'Tipo comando'}
const profiles={
 'Motori cancello':['brand','type','series','voltage','leafLength','gateWeight','encoder'],
 'Kit cancello':['brand','type','series','voltage','leafLength','gateWeight','encoder'],
 'Comandi cancello':['brand','type','frequency','voltage','mounting','control'],
 'Protezioni cancello':['brand','type','voltage','mounting','length'],
 'Schede cancello':['brand','type','frequency','voltage'],
 'Capicorda':['section','hole'],
 'Lampadine e sorgenti':['socket','watts','lumens','kelvin','dimmer','brand'],
 'Magnetotermici modulari':['brand','series','current','poles','curve','icn','modules'],
 'Magnetotermici differenziali':['brand','series','current','poles','curve','icn','diff','sensitivity','modules'],
 'Differenziali puri':['brand','series','current','poles','diff','sensitivity','modules'],
 'Blocchi differenziali associabili':['brand','series','current','poles','diff','sensitivity','modules'],
 'Tubi corrugati':['brand','diameter','color','type','material'],
 'Tubi rigidi':['brand','diameter','color','material','ip'],
 'Cavidotti':['brand','diameter','color','type','material'],
 'Pressacavi':['brand','threadtype','thread','cableRange','ip','material'],
 'Cavi':['type','section','cores','color','voltage','brand'],
 'Raccorderia':['type','diameter','ip','brand','color','material'],
 'Morsetti':['section','type','current','color','brand','series'],
 'Scatole da frutto':['type','modules','size','mounting','brand'],
 'Scatole di derivazione':['type','size','ip','mounting','brand'],
 'Centralini':['modules','size','ip','mounting','brand'],
 'Prese industriali':['current','poles','voltage','ip','type','brand'],
 'Sezionatori':['current','poles','modules','series','brand'],
 'Fusibili':['current','size','type','voltage','brand'],
 'Portafusibili':['current','size','poles','voltage','brand'],
 'Apparecchi di illuminazione':['type','socket','watts','lumens','kelvin','ip','mounting','brand'],
}
const chapters={1:'Terre',2:'Tubi corrugati',3:'Scatole di derivazione',4:'Scatole da frutto',5:'Fissaggio e consumo',6:'Scatole di derivazione',7:'Tubi rigidi',8:'Centralini',9:'Scatole per centralini',10:'Raccorderia',11:'Raccorderia',12:'Pressacavi',13:'Clips fissatubo',14:'Magnetotermici modulari',15:'Magnetotermici modulari',17:'Lampadine e sorgenti',18:'Sezionatori',19:'Fusibili',21:'Contattori',23:'Temporizzatori',24:'Orologi',25:'Morsetti',26:'Morsetti',27:'Capicorda',29:'Relè passo-passo',31:'Pettini',36:'Cavidotti',41:'Cavi'}
export function familyOf(row){
 const d=norm(row.description),t=norm(row.type||row.group),device=norm(row.attributes?.device), chapter=String(row.id||'').split(':')[0]
 if(/motori cancello|came - (?:motori|kit|comandi|protezioni|schede)/.test(norm(row.group))){
  if(/\bkit\b/.test(t))return 'Kit cancello'
  if(/comandi/.test(t))return 'Comandi cancello'
  if(/protezioni/.test(t))return 'Protezioni cancello'
  if(/schede/.test(t))return 'Schede cancello'
  return 'Motori cancello'
 }
 if(chapter==='16'){
  if(/blocc|vigi/.test(device))return 'Blocchi differenziali associabili'
  if(/puro|salvavita/.test(device))return 'Differenziali puri'
  if(/differenzial|mtd/.test(device))return 'Magnetotermici differenziali'
  return 'Magnetotermici modulari'
 }
 if(chapter==='19'&&/portafusibil/.test(d))return 'Portafusibili'
 if(chapters[chapter])return chapters[chapter]
 if(/^(?:cap[io]cord|puntalin)/.test(d)||/capicord|puntalin/.test(t))return 'Capicorda'
 if(/^(?:lampadin|corepro ledbulb|goccia led|ledbulb)|\b(?:goccia|candela|sfera) led\b/.test(d)||/lampadin/.test(t))return 'Lampadine e sorgenti'
 if(/portalampad/.test(t)||/^portalampad/.test(d))return 'Portalampade'
 if(/plafonier|farett|proiettor|apparecch.*illumin|lampade e sorgenti|emergenza.*lumin/.test(t)||/^(?:plafonier|faretto|proiettore)/.test(d))return 'Apparecchi di illuminazione'
 if(/magnetotermic.*differenz/.test(t))return 'Magnetotermici differenziali'
 if(/magnetotermic/.test(t))return 'Magnetotermici modulari'
 if(/blocchi differenz/.test(t))return 'Blocchi differenziali associabili'
 if(/differenziali puri/.test(t))return 'Differenziali puri'
 if(/pressacav/.test(t)||/^pressacav/.test(d))return 'Pressacavi'
 if(/portafusibil/.test(t)||/^portafusibil/.test(d))return 'Portafusibili'
 if(/fusibil/.test(t))return 'Fusibili'
 if(/sezionator/.test(t))return 'Sezionatori'
 if(/cavidott/.test(d+' '+t))return 'Cavidotti'
 if(/corrugat|tubo flex|\bicta\b/.test(d+' '+t))return 'Tubi corrugati'
 if(/tubo rigid|tubi rigid/.test(d+' '+t))return 'Tubi rigidi'
 if(/raccord|manicott|^curve/.test(t))return 'Raccorderia'
 if(/cavi|unipolari|multipolari/.test(t)&&!/passacav|pressacav/.test(t))return 'Cavi'
 if(/morsett/.test(t))return 'Morsetti'
 if(/scatol/.test(t)&&(/frutt|incasso|pareti cave|cartongesso/.test(d+' '+t))&&!/derivazion/.test(d))return 'Scatole da frutto'
 if(/scatol|cassett/.test(t))return 'Scatole di derivazione'
 if(/centralin/.test(t))return 'Centralini'
 if(/industrial/.test(t)&&/pres[ae]|spin[ae]/.test(t))return 'Prese industriali'
 return row.type&&!/^da (verificare|classificare)/i.test(row.type)?row.type:'Altri materiali'
}
const aliases={Capicorda:'capocorda capicorda capicordo capocordi puntalino puntalini occhiello occhielli terminale terminali', 'Lampadine e sorgenti':'lampadina lampadine lampada led lampade sorgenti luce', 'Tubi corrugati':'tubo flex tubo flessibile corrugato guaina icta fmp', 'Tubi rigidi':'tubo rigido tubi pvc', 'Raccorderia':'raccordo raccordi curva curve manicotto manicotti', 'Scatole da frutto':'scatola portafrutti scatola da frutto scatole incasso', 'Scatole di derivazione':'scatola derivazione cassetta cassette', 'Magnetotermici modulari':'magnetotermico magnetotermici interruttore modulare', 'Magnetotermici differenziali':'magnetotermico differenziale mtd', 'Differenziali puri':'differenziale salvavita puro', 'Portafusibili':'portafusibile portafusibili', 'Fusibili':'fusibile fusibili', 'Pressacavi':'pressacavo pressacavi', 'Morsetti':'morsetto morsettiera morsetti', 'Centralini':'centralino centralini', 'Prese industriali':'presa industriale spina industriale', 'Cavi':'cavo cavi conduttore', 'Apparecchi di illuminazione':'plafoniera faretto proiettore'}
const unitize=(v,u)=>text(v)&&`${text(v).replace(/^(\d+(?:[.,]\d+)?)\s*\.{2,}\s*\1$/,'$1')}${u?' '+u:''}`
const dimensions=(v,u)=>{const a=text(v);return !a?'':a.match(/^[\d.,]+(?:\s*\.\.\.[\d.,]+)?$/)?unitize(a,u):a}
function add(attrs,k,v){if(!text(attrs[k])&&text(v))attrs[k]=text(v)}
function extract(row,technical=[]){
 const a={...row.attributes},f=row.family,d=row.description,g=row.group||'',s=d+' '+g
 const pairs=technical.map(v=>{const i=v.indexOf(':');return [norm(v.slice(0,i)),text(v.slice(i+1))]}).filter(([k,v])=>k&&v)
 const tech=(...keys)=>pairs.find(([k])=>keys.some(x=>k===x))?.[1]||''
 const explicit=(re,u='',source=s)=>dimensions(source.match(re)?.[1],u)
 add(a,'brand',row.brand);add(a,'series',row.series)
 add(a,'type',tech('tipologia'));add(a,'material',tech('materiale','materiale del corpo'));add(a,'color',tech('colore','colore del corpo','colore del rivestimento'))
 add(a,'ip',tech('grado di protezione (ip)')||s.match(/\bIP\s*\d{2}\b/i)?.[0]);add(a,'mounting',tech('tipo di montaggio'))
 add(a,'current',dimensions(tech('corrente nominale','intensita di corrente iec'),'A'));add(a,'voltage',dimensions(tech('tensione nominale','tensione secondo en 60309-2'),'V')||d.match(/\b\d{1,4}\s*[-–]\s*\d{1,4}\s*V(?:AC|DC|CA|CC)?\b/i)?.[0].toUpperCase()||[...d.matchAll(/\b(\d{1,4}(?:[.,]\d+)?)\s*V(?:AC|DC|CA|CC)?\b/gi)].map(m=>m[1].replace(',','.')+' V').filter((v,i,arr)=>arr.indexOf(v)===i).join(' / '))
 add(a,'poles',tech('numero di poli (totale)','numero di poli')||s.match(/\b[1-4]\s*P\s*\+\s*N\b|\b[1-4]P\b/i)?.[0]);add(a,'curve',tech('caratteristica di intervento'));add(a,'diff',tech('tipo di corrente di guasto'));add(a,'sensitivity',dimensions(tech('corrente di guasto nominale'),'A'))
 add(a,'modules',tech('numero moduli din','numero dei moduli in orizzontale (per costruzione modulare)')||row.modules||explicit(/\b(\d+(?:-\d+)?)\s*MOD(?:ULI)?\b/i));add(a,'length',dimensions(tech('lunghezza'),'mm'))
 add(a,'section',dimensions(tech('sezione nominale','sezione nominale del conduttore','sezione conduttore collegabile unifilare'),'mm²')||explicit(/\b(?:SEZ\.?\s*)?(\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?)\s*(?:MMQ|MM²|MM2)\b/i,'mm²'));add(a,'cores',tech('numero di fili'))
 if(/cancello$/.test(f)){
  add(a,'type',row.type);add(a,'frequency',explicit(/\b(\d+(?:[.,]\d+)?)\s*MHZ\b/i,'MHz',d))
  add(a,'mounting',/\b(?:INCASSO|INCASS)\b/i.test(d)?'Incasso':/\b(?:ESTERNO|EXT)\b/i.test(d)?'Esterno':'')
  add(a,'control',/ROLLING CODE/i.test(d)?'Rolling code':/COD(?:ICE)?\.?\s*FISSO/i.test(d)?'Codice fisso':'')
  if(f==='Motori cancello'||f==='Kit cancello'){
   add(a,'gateWeight',explicit(/\b(\d+(?:[.,]\d+)?)\s*KG\b/i,'kg',d))
   add(a,'leafLength',explicit(/\b(\d+(?:[.,]\d+)?)\s*M\b/i,'m',d))
   add(a,'encoder',/\bENC(?:ODER)?\b/i.test(d)?'Presente':'')
   add(a,'series',d.match(/\b(FROG-X|SUPERFROG|FROG|ATS|ATI|AXO|AXI|FAST70|FERNI|STYLO|KRONO|EMEGA|BXV|BKV|BKS|BKX|BX|BY|VER)(?=\b|\d)/i)?.[1]?.toUpperCase())
  }
 }
 if(f==='Capicorda'){
  add(a,'section',explicit(/\bSEZ\.?\s*(\d+(?:[.,]\d+)?)/i,'mm²'))
  add(a,'hole',dimensions(tech('diametro del foro','diametro foro','diametro del foro di fissaggio'),'mm')||explicit(/\b(?:VITE|FORO|OCCHIELLO)\s*(?:M|Ø)?\s*(\d+(?:[.,]\d+)?)(?:\s*MM)?\b/i,'mm')||explicit(/[-/]M(\d+(?:[.,]\d+)?)$/i,'mm',row.code))
 }
 if(f==='Lampadine e sorgenti'||f==='Apparecchi di illuminazione'){
  add(a,'socket',tech('attacco lampada')||s.match(/\b(?:E\s*(?:14|27|40)|GU\s*10|GU\s*5[.,]3|G\s*(?:4|9|13|23|24)|R7S|GX53|B22)\b/i)?.[0].toUpperCase().replace(/\s/g,''))
  add(a,'watts',dimensions(tech('potenza della lampada','potenza totale'),'W')||explicit(/\b(\d+(?:[.,]\d+)?)\s*W\s*LED\b/i,'W')||explicit(/\bLED\s+(\d+(?:[.,]\d+)?)\s*W\b/i,'W')||(!/\b(?:max|equiv|equivalente)\b/i.test(d)&&(d.match(/\b\d+(?:[.,]\d+)?\s*W\b/gi)||[]).length===1?explicit(/\b(\d+(?:[.,]\d+)?)\s*W\b/i,'W',d):''))
  add(a,'lumens',dimensions(tech('flusso luminoso'),'lm')||explicit(/\b(\d+(?:[.,]\d+)?)\s*LM\b/i,'lm',d))
  add(a,'kelvin',dimensions(tech('temperatura di colore correlata','temperatura di colore'),'K')||explicit(/\b(\d{4})\s*K\b/i,'K')||((d.match(/\b([23456])K\b/i)?.[1]||'')?`${d.match(/\b([23456])K\b/i)[1]}000 K`:''))
  add(a,'dimmer',tech('dimmerabile')||(/\bnon\s+dimmerabile\b|\bnon dimm\b/i.test(s)?'No':/\bdimmerabile\b|\bdimm\b/i.test(s)?'Sì':''))
 }
 if(/Tubi|Cavidotti|Raccorderia|Clips/.test(f))add(a,'diameter',dimensions(tech('per diametro del tubo nominale','diametro esterno','diametro interno'),'mm')||explicit(/(?:\b(?:DIA(?:METRO)?|D)\s*\.?|[Øø])\s*(\d+(?:[.,]\d+)?)\b/i,'mm'))
 if(f==='Pressacavi'){add(a,'threadtype',tech('tipo di filettatura'));add(a,'thread',s.match(/\b(?:PG|M)\s*\d+(?:[.,]\d+)?\b/i)?.[0]);add(a,'cableRange',dimensions(tech('per diametro cavo'),'mm'))}
 if(/Magnetotermici|Differenziali|Blocchi/.test(f)){
  const amp=s.match(/\b([BCD])\s*(\d+(?:[.,]\d+)?)\s*(?:A\b|\/|\b)/i);add(a,'curve',amp?.[1]);add(a,'current',amp?amp[2]+' A':explicit(/\b(\d+(?:[.,]\d+)?)\s*A\b/i,'A'));add(a,'icn',dimensions(tech('potere di interruzione nominale icn secondo en 60898','potere di interruzione nominale'),'kA')||explicit(/\b(\d+(?:[.,]\d+)?)\s*KA\b/i,'kA'))
 }
 return Object.fromEntries(Object.entries(a).filter(([,v])=>text(v)))
}
export function enrich(row,technical=[]){
 const family=familyOf(row),base={...row,family},attributes=extract(base,technical)
 const fields=(profiles[family]||uniq(['brand',...row.fields||[],...Object.keys(attributes)])).filter(k=>text(attributes[k]))
 const keywords=[row.code,row.description,row.brand,row.group,row.manufacturer,row.type,row.series,aliases[family],family,...Object.values(attributes),...technical].join(' ')
 return {...base,attributes,fields,search:norm(keywords)}
}
export function fromFull(a){
 const code=text(a.codice).toUpperCase();if(!code||!text(a.descrizione))return null
 return enrich({id:'archivio:'+code,code,description:text(a.descrizione),brand:text(a.produttore),group:text(a.gruppo),manufacturer:text(a.ref),type:text(a.tipo),series:text(a.serie),modules:a.moduli,purchase:'unknown',unit:['PZ','M'].includes(a.base)?a.base:'',packLabel:!['PZ','M'].includes(a.base)?text(a.base):'',photo:text(a.foto),attributes:{},fields:[]},Array.isArray(a.tecnica)?a.tecnica:[])
}
export function mergeRows(full,guided){
 const map=new Map(full.map(r=>[r.code,r]));for(const row of guided){const old=map.get(row.code),r=enrich(row);if(!old){map.set(r.code,r);continue}
  const attrs={...old.attributes,...r.attributes};const out={...old,...r,photo:r.photo||old.photo,attributes:attrs,fields:uniq([...r.fields,...old.fields]),purchase:r.purchase==='yes'||old.purchase==='yes'?'yes':r.purchase!=='unknown'?r.purchase:old.purchase}
  // Mantieni i valori dei carrelli, quelli tecnici mancanti vengono recuperati dall'archivio completo.
  map.set(r.code,{...out,fields:(profiles[r.family]||out.fields).filter(k=>text(attrs[k])),search:norm([old.search,r.search,...Object.values(attrs)].join(' '))})
 }return [...map.values()]
}
export const valueMatch=(value,query)=>{let needle=norm(query);if(!needle)return true;const hay=norm(value);return needle.split(' ').every(t=>hay.includes(t))}
export const rowMatch=(r,k,v)=>{if(!v?.value)return true;const val=r.attributes[k];if(k==='kelvin'&&!v.exact){const kelvin=Number(text(val).match(/^\d{4}/)?.[0]);const alias=kelvin&&kelvin<=3300?'calda':kelvin&&kelvin<=5300?'neutra':kelvin?'fredda':'';return valueMatch(val+' '+alias,v.value)}return v.exact?norm(val)===norm(v.value):valueMatch(val,v.value)}
export const matchQuery=(row,q)=>norm(q).split(' ').every(t=>row.search.includes(t))
export const typeMatch=(family,q)=>valueMatch(family+' '+(aliases[family]||''),q)
export const matchingFamilies=(families,query,exact=false)=>families.filter(f=>!text(query)||(exact?norm(f)===norm(query):typeMatch(f,query)))
export const uniqueValues=values=>[...new Map(values.filter(v=>text(v)).map(v=>[norm(v),v])).values()]
export const typesOf=rows=>uniq(rows.map(r=>r.family)).sort(cmp.compare)
export function guessFamily(q,rows){const n=norm(q),families=typesOf(rows);if(families.length===1)return families[0];if(/^magnetotermic[oi]$/.test(n))return '';const choices=[[/\bcap[io]cord\w*|\bpuntalin\w*/,'Capicorda'],[/\blampadin\w*|\b(?:e14|e27|e40|gu10|gu5[.,]3|g9|g4|r7s)\b/,'Lampadine e sorgenti'],[/\bpressacav\w*/,'Pressacavi'],[/\b(?:tubo flex|corrugat\w*)/,'Tubi corrugati'],[/\bmagnetotermic\w*.*differenzial/,'Magnetotermici differenziali'],[/\bmagnetotermic\w*/,'Magnetotermici modulari']];return choices.find(([re,f])=>re.test(n)&&families.includes(f))?.[1]||''}
export function fieldsFor(rows,scoped=false){const f=typesOf(rows);if(scoped)return uniq(['brand',...f.flatMap(k=>profiles[k]||[]),...rows.flatMap(r=>[...r.fields,...Object.keys(r.attributes)])]).filter(k=>k!=='device'&&rows.some(r=>text(r.attributes[k])));if(f.length!==1)return rows.some(r=>text(r.attributes.brand))?['brand']:[];return (profiles[f[0]]||uniq(['brand',...rows.flatMap(r=>r.fields)])).filter(k=>k!=='device'&&rows.some(r=>text(r.attributes[k])))}
