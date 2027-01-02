import {useEffect,useMemo,useRef,useState,useId} from "react"
import {createPortal} from "react-dom"
import {supabase} from "../supabaseClient"
import useFontiMateriali220 from "./useFontiMateriali220"
import {scopes,scopeLabel,materialKey,latestMaterials,makeIndex,filterDocs,docsWithMatches,rowsForDocs,docDate,sortByLabels,catalogFromArchive} from "./fontiMateriali220"
import Foto220,{haFoto} from "./Foto220"
import "./RicercaGuidata220.css"
import {useCatalog,importCatalog220} from "./Catalogo220"
import {text,norm,cmp,uniq,labels,fromFull,mergeRows,matchQuery,rowMatch,typeMatch,uniqueValues,typesOf,guessFamily,fieldsFor,matchingFamilies} from "./ricercaAdattiva220"

const SITE="https://catalogo-220v-ambienti-nsefj7.riky-maryv.chatgpt.site"
const STORAGE="220v.guidedCatalog.v1"
const FORMAT="220v-guided-materials-v1"
const safePhoto=value=>{try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="ita-sonita.mo.cloudinary.net"?u.href:""}catch{return ""}}
function validate(raw){
 if(raw?.format!==FORMAT||!Array.isArray(raw.rows)||!Array.isArray(raw.envs)||raw.rows.length>20000||raw.envs.length>200)throw Error("Archivio non valido.")
 const rows=raw.rows.map(r=>{
  const id=text(r.id),code=text(r.code).toUpperCase(),description=text(r.description)
  if(!id||!code||code==="BOLLA"||code.length>120||!description||description.length>1000)throw Error("Articolo non valido.")
  const attributes=Object.fromEntries(Object.entries(r.attributes||{}).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)&&typeof v==="string"&&v.length<=160))
  attributes.brand=text(r.brand)||attributes.brand||"Non indicato"
  return {id,code,description,brand:attributes.brand,group:text(r.group),manufacturer:text(r.manufacturer),purchase:["yes","no"].includes(r.purchase)?r.purchase:"unknown",unit:text(r.unit),multiplier:text(r.multiplier),packLabel:text(r.packLabel),photo:safePhoto(r.photo),attributes,fields:uniq((Array.isArray(r.fields)?r.fields:[]).filter(k=>typeof k==="string"&&Object.hasOwn(attributes,k)))}
 })
 const ids=new Set(rows.map(r=>r.id))
 if(ids.size!==rows.length)throw Error("Righe duplicate nell’archivio.")
 const envs=raw.envs.map(a=>({id:text(a.id),name:text(a.name),carts:(Array.isArray(a.carts)?a.carts:[]).map(c=>({id:text(c.id),name:text(c.name),ids:uniq((Array.isArray(c.ids)?c.ids:[]).filter(id=>ids.has(id)))})).filter(c=>c.id&&c.name&&c.ids.length)})).filter(a=>a.id&&a.name&&a.carts.length)
 if(new Set(envs.map(a=>a.id)).size!==envs.length||envs.some(a=>new Set(a.carts.map(c=>c.id)).size!==a.carts.length))throw Error("Carrelli duplicati nell’archivio.")
 const names=Object.fromEntries(Object.entries(raw.labels||{}).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)&&typeof v==="string"&&v.length<=100))
 return {format:FORMAT,updatedAt:text(raw.updatedAt),rows,envs,labels:names}
}
function cached(){try{return validate(JSON.parse(localStorage.getItem(STORAGE)||"null"))}catch{return null}}
function ProductPhoto({row,size=66}){
 const [failed,setFailed]=useState(false),[fallback,setFallback]=useState(false)
 if(haFoto(row.code)&&!fallback)return <Foto220 codice={row.code} size={size} onUnavailable={()=>setFallback(true)}/>
 if((safePhoto(row.photo)||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.photo))&&!failed)return <img className="rg-photo" src={row.photo} alt={"Foto "+row.code} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
 return <span className="rg-photo rg-no-photo">FOTO NON DISPONIBILE</span>
}
const uniqueCodes=rows=>[...new Map(rows.map(r=>[r.code,r])).values()]
const qnum=v=>Number(String(v).replace(",","."))
const baseDocFilters={name:'',creator:'',dateFrom:'',dateTo:'',cartType:''}
const formatDate=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—'
function SearchField({label,value,onChange,options=[],placeholder='SCRIVI O SCEGLI...'}){
 const id=useId()
 const suggestions=options.filter(v=>norm(v).includes(norm(value))).slice(0,70)
 return <label className="rg-filter">{label}<input type="search" list={id} autoComplete="off" placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value.toUpperCase())}/><datalist id={id}>{suggestions.map(v=><option key={v} value={v}/>)}</datalist></label>
}

/* AMBIENTI DI LAVORO 220V — vista per lavorazione. Non modifica bolle, preferiti o carrelli originali. */
const WORK_FAMILIES = [[1,"MOTORI CANCELLO","^motori cancello$","",["MOTORI INTERRATI","MOTORI A LIBRO","MOTORI SCORREVOLI","MOTORI TELESCOPICI","MOTORI A PISTONE","KIT","COMANDI / TELECOMANDI","FOTOCELLULE","CENTRALINE E SCHEDE","LAMPEGGIANTI","PROTEZIONI E ACCESSORI"]],[2,"TERRE","^terre$","",["PALINE","MORSETTI PER DISPERSORI","MORSETTI DI TERRA SINGOLI","MORSETTI DI TERRA DOPPI","CORDA DI RAME NUDA","CORDA ZINCATA"]],[3,"TUBO FLEX","^tubo flex$","",["TUBO CORRUGATO LEGGERO","TUBO CORRUGATO PESANTE"]],[4,"SCATOLE DERIVAZIONE INCASSO","^scatole (?:di )?derivazione (?:vimar|incasso)$","",["VIMAR – MURATURA STANDARD","VIMAR – MURATURA PROFONDE","VIMAR – CARTONGESSO","VIMAR – COPERCHI","VIMAR – SEPARATORI E ACCESSORI"]],[5,"SCATOLE DERIVAZIONE DA PARETE","^scatole (?:di )?derivazione (?:da esterno|da parete)$","",["PARETI LISCE","CON PASSACAVI"]],[6,"TUBI RIGIDI","^tubo rigid[oi] (?:inset|pvc)$|^tubi rigidi$","",["TUBO RIGIDO PVC – INSET"]],[7,"RACCORDERIA TUBO RIGIDO","^raccorderia tubo rigido(?: ip(?:40|67))?$","",["RACCORDI TUBO-SCATOLA IP67","MANICOTTI IP67","CURVE RIGIDE 90° IP67","RACCORDI TUBO-GUAINA IP67","CURVE FLESSIBILI IP67","RACCORDI TUBO-SCATOLA IP40","MANICOTTI IP40","CURVE RIGIDE 90° IP40","RACCORDI TUBO-GUAINA IP40","CURVE FLESSIBILI IP40"]],[8,"CLIPS DI FISSAGGIO","^clips (?:fissatubo|di fissaggio)","",["OBO – CLIPS APERTE","OBO – CLIPS CHIUSE","FISCHER – CLIPS APERTE","FISCHER – CLIPS CHIUSE"]],[9,"CAPICORDA","^capicorda(?: a pinzare)?$","tubolari.*occhiello|rame.*occhiello",["CAPICORDA IN RAME A PINZARE CON OCCHIELLO"]],[10,"GIUNTE A PINZARE","^giunt[ei] (?:a pinzare|a compressione)","",["GIUNTI IN RAME A COMPRESSIONE"]],[11,"FILO FS17","^cavi elettrici al taglio$|^filo fs17$","\\bfs17\\b",["FILO UNIPOLARE FS17"]],[12,"CAVI ELETTRICI","^cavi elettrici(?: al taglio)?$","^(?!.*(?:\\bfs17\\b|h1z2z2|rete lan|fibra ottica|segnale)).*",["FG16OR16","FG16R16","H07RN-F","FROR","FG16OM16"]],[13,"MAGNETOTERMICI SCHNEIDER","^magnetotermici.*schneider$|^interruttori modulari schneider$","^(?!.*(?:vigi|\\bmtd\\b|differenzial|ic40xa|\\b1p\\b(?!\\+n)|\\b[24]p\\b)).*",["RESI9","ACTI9 iC40A","ACTI9 iC40H","ACTI9 iC40N","C60"]],[14,"MAGNETOTERMICI DIFFERENZIALI SCHNEIDER","^interruttori modulari schneider$|^magnetotermici differenziali(?: schneider)?$","(?:\\bmtd\\b|magnetotermici differenziali).*",["RESI9","ACTI9 iC40","C60 CON BLOCCO VIGI"]],[15,"BLOCCHI VIGI SCHNEIDER","^interruttori modulari schneider$|^blocchi vigi(?: schneider)?$","\\bvigi\\b",["VIGI iC60","VIGI C60","VIGI iC40"]],[16,"DIFFERENZIALI PURI SCHNEIDER","^interruttori modulari schneider$|^differenziali puri(?: schneider)?$","differenziali puri",["RESI9","ACTI9 iID","ID","iC40"]],[17,"SERIE CIVILI VIMAR","^serie civili vimar$|\\bvimar (?:plana|arke|linea|eikon)\\b","",["PLANA","ARKÉ","LINEA","EIKON"]],[18,"SPINE E PRESE VOLANTI CIVILI VIMAR","^spine e prese volanti civili(?: vimar)?$","",["SPINE 10 A","SPINE 16 A","SPINE SCHUKO","PRESE VOLANTI 10 A","PRESE VOLANTI 16 A","PRESE VOLANTI SCHUKO","PRESE VOLANTI BIPASSO 10/16 A"]],[19,"SPINE VOLANTI INDUSTRIALI SCHNEIDER","^spine volanti industriali(?: schneider)?$","",["SPINE VOLANTI IP44","SPINE VOLANTI IP67"]],[20,"PRESE INTERBLOCCATE SCHNEIDER IP65","^prese interbloccate(?: schneider)?(?: ip65)?$","",["PRESE INTERBLOCCATE IP65 DA PARETE","PRESE INTERBLOCCATE IP65 DA INCASSO"]],[21,"ALLARME VIMAR BY-ALARM PLUS","^allarme vimar|^antifurto vimar|^vimar by-alarm plus","",["KIT ANTIFURTO COMPLETI","CENTRALI","TASTIERE","INSERITORI E CHIAVI","SENSORI VOLUMETRICI","SENSORI A TENDA","CONTATTI MAGNETICI","SIRENE INTERNE","SIRENE ESTERNE","MODULI DI ESPANSIONE","INTERFACCE","COMBINATORI TELEFONICI","DISPOSITIVI RADIO","TELECOMANDI","BATTERIE","ALIMENTATORI","ACCESSORI"]],[22,"ANTIFURTO CAME","^antifurto came$","",["KIT ANTIFURTO COMPLETI","CENTRALI","TASTIERE","INSERITORI E CHIAVI","SENSORI VOLUMETRICI","SENSORI A TENDA","SENSORI PERIMETRALI","CONTATTI MAGNETICI","SIRENE INTERNE","SIRENE ESTERNE","MODULI DI ESPANSIONE","INTERFACCE","COMBINATORI TELEFONICI","DISPOSITIVI RADIO","TELECOMANDI","BATTERIE","ALIMENTATORI","ACCESSORI"]],[23,"VIMAR QUID","^(?:vimar quid|quid vimar)","",["QUID PLANA","QUID ARKÉ","QUID LINEA","QUID EIKON"]],[24,"VIMAR IoT","^(?:vimar iot|iot vimar)","",["IoT PLANA","IoT ARKÉ","IoT LINEA","IoT EIKON"]],[25,"VIMAR BY-ME","^(?:vimar by-me|by-me vimar)","",["BY-ME PLANA","BY-ME ARKÉ","BY-ME LINEA","BY-ME EIKON","DISPOSITIVI COMUNI DIN E BUS"]],[26,"LAMPADINE LED","^lampadine led$","",["E27","E14","GU10","GU5.3","G9","G4"]],[27,"FOTOVOLTAICO","^fotovoltaico$|^cavi elettrici al taglio$|^portafusibili e fusibili$","",["CAVO FOTOVOLTAICO ROSSO","CAVO FOTOVOLTAICO NERO","CONNETTORI MASCHIO","CONNETTORI FEMMINA","CONNETTORI DI DERIVAZIONE","SCARICATORI DC","PORTAFUSIBILI SCHNEIDER DC","FUSIBILI gPV","SEZIONATORI DC","FISSAGGI E CLIPS","UTENSILI COMPATIBILI","ETICHETTE"]],[28,"SEZIONATORI SCHNEIDER","^sezionatori schneider$","",["ACTI9 iSW","RESI9"]],[29,"PORTAFUSIBILI E FUSIBILI","^portafusibili e fusibili$","^(?!.*(?:\\bfv\\b|\\bgpv\\b)).*",["PORTAFUSIBILI AC","FUSIBILI AC 10×38","FUSIBILI ALTRI FORMATI"]],[30,"CONTATTORI SCHNEIDER","^contattori schneider$","",["CONTATTORI MODULARI"]],[31,"RELÈ E RELÈ PASSO-PASSO","^rele(?: e rele)? passo-passo(?: schneider)?$|^rele modulari$","",["RELÈ MODULARI","RELÈ PASSO-PASSO","ACCESSORI"]],[32,"TEMPORIZZATORI","^temporizzatori","",["LUCE SCALE","CHIUSURA TEMPORIZZATA","RITARDO ACCENSIONE","RITARDO SPEGNIMENTO","MULTIFUNZIONE","CICLICI"]],[33,"OROLOGI THEBEN","^orologi theben$","",["ANALOGICI","DIGITALI","ASTRONOMICI"]],[34,"CENTRALINI DA INCASSO","^(?:scatole per )?centralini da incasso$","",["VIMAR","BOCCHIOTTI","SCHNEIDER"]],[35,"CENTRALINI DA PARETE","^centralini da parete$","",["VIMAR","BOCCHIOTTI","SCHNEIDER"]],[36,"MORSETTI DA BARRA DIN","^morsetti da barra din$","",["MORSETTI COMPONIBILI","MORSETTI DI TERRA","ACCESSORI"]],[37,"ACCESSORI PER QUADRI ELETTRICI","^accessori per quadri|^pettini schneider","",["BARRE DIN","PETTINI","COPRIMODULI","ETICHETTE","ACCESSORI"]],[38,"SCATOLE PORTAFRUTTI DA INCASSO","^scatole portafrutti (?:vimar|da incasso)$","",["MURATURA","CARTONGESSO"]],[39,"SCATOLE PORTAFRUTTI DA PARETE","^scatole portafrutti da parete$","",["SCATOLE DA PARETE"]],[40,"PRESSACAVI","^pressacavi","",["PASSO METRICO","PASSO PG"]],[41,"CAVIDOTTI","^cavidotti","",["POLIECO Ø40–160"]],[42,"CANALINE PVC","^canaline pvc$","",["CANALINE","RACCORDI E ACCESSORI"]],[43,"PASSERELLE PORTACAVI","^passerelle portacavi$","",["PASSERELLE","ACCESSORI"]],[44,"GUAINE E RACCORDI","^guaine e raccordi$","",["GUAINE","RACCORDI"]],[45,"MORSETTI DI GIUNZIONE","^morsetti (?:volanti e connettori|di giunzione)$","",["MORSETTI A CAPPUCCIO","MORSETTI PASSANTI","MORSETTIERE","CONNETTORI"]],[46,"PUNTALINI PER CAVI","^puntalini(?: per cavi)?$","",["PUNTALINI SEMPLICI","PUNTALINI DOPPI"]],[47,"GUAINE TERMORESTRINGENTI","^guaine termorestringenti$","",["GUAINE TERMORESTRINGENTI"]],[48,"MATERIALI DI CONSUMO","^fissaggio e consumo$|^materiali di consumo$","^(?!.*(?:tasselli|chiodi)).*",["SCHIUMA PER PISTOLA","REGGETTA DI TELA","ALTRI CONSUMABILI"]],[49,"TASSELLI E VITERIA","^fissaggio e consumo$|^tasselli e viteria$","",["TASSELLI FISCHER SX","CHIODI","VITERIA"]],[50,"FASCETTE E NASTRI ISOLANTI","^fascette e nastri isolanti$","",["FASCETTE","NASTRI ISOLANTI"]],[51,"TUBI LED","^tubi led$","",["TUBI LED"]],[52,"PLAFONIERE LED","^plafoniere led$","",["SINGOLE","DOPPIE"]],[53,"FARETTI LED","^faretti led$","",["FARETTI LED"]],[54,"PROIETTORI LED","^proiettori led$","",["PROIETTORI LED"]],[55,"STRISCE LED E ALIMENTATORI","^strisce led","",["STRISCE LED","ALIMENTATORI","ACCESSORI"]],[56,"LAMPADE DI EMERGENZA","^lampade di emergenza$","",["LAMPADE DI EMERGENZA"]],[57,"SENSORI DI MOVIMENTO","^sensori di movimento$","",["INTERNI","ESTERNI"]],[58,"PORTALAMPADE","^portalampade$","",["PORTALAMPADE"]],[59,"VIDEOCITOFONIA VIMAR ELVOX","^videocitofonia vimar elvox$","",["KIT","TARGHE ESTERNE","VIDEOCITOFONI","ALIMENTATORI","DISTRIBUTORI","MODULI","ACCESSORI"]],[60,"VIDEOSORVEGLIANZA","^videosorveglianza$","",["TELECAMERE","REGISTRATORI","ACCESSORI"]],[61,"ANTINCENDIO","^antincendio$","",["CENTRALI","RILEVATORI","SIRENE","MODULI","ACCESSORI"]],[62,"RETE DATI E CABLAGGIO","^rete dati e cablaggio$|^cavi elettrici al taglio$","",["CAVI CAT6","FIBRA OTTICA","RJ45","PATCH CORD","ARMADI RACK","PATCH PANEL","ACCESSORI"]],[63,"ANTENNE TV E SAT","^antenne tv e sat$","",["ANTENNE","CAVI COASSIALI","PARTITORI","DERIVATORI","ACCESSORI"]],[64,"TERMOSTATI E CRONOTERMOSTATI","^termostati e cronotermostati$","",["TERMOSTATI","CRONOTERMOSTATI"]],[65,"RICARICA AUTO ELETTRICHE","^ricarica auto elettriche$","",["WALLBOX","ACCESSORI"]],[66,"ALIMENTATORI E TRASFORMATORI","^alimentatori e trasformatori$","",["ALIMENTATORI","TRASFORMATORI"]],[67,"PRESE VOLANTI INDUSTRIALI SCHNEIDER","^prese volanti industriali(?: schneider)?$","",["PRESE VOLANTI IP44","PRESE VOLANTI IP67"]]]
const WORK_GROUPS = [["CABLAGGIO CENTRALINI",[13,14,15,16,28,29,30,31,32,33,34,35,36,37,11,9,10,46,47]],["IMPIANTI ELETTRICI DA INCASSO",[3,4,38,2,12,11,41,45,34,17]],["IMPIANTI ELETTRICI DA ESTERNO",[6,7,8,5,39,40,42,44,35,12]],["AUTOMAZIONE CANCELLI",[1,41,12,5,40,66]],["SERIE CIVILI",[17,18,38,39]],["ILLUMINAZIONE",[26,51,52,53,54,55,56,57,58]],["ANTIFURTI E SICUREZZA",[21,22,60,61,12]],["DOMOTICA",[23,24,25,64,66]],["FOTOVOLTAICO",[27,2,9]],["VIDEOCITOFONIA",[59,12,66,4,5]],["IMPIANTI INDUSTRIALI",[19,67,20,43,12,9,10,47,40,2,65]],["RETE DATI E TV",[62,63,42,4,5]],["MATERIALI DI CONSUMO",[48,49,50,47,45,46]]]
const WORK_KEY='220v.workGroups.v2'
const WORK_STOCK='220v.ritiroSanVendemiano.v1'
const SERIES_TYPES=['INTERRUTTORI','DEVIATORI','INVERTITORI','PULSANTI','COMANDI ASSIALI','COMANDI ALLINEATI','PRESE ELETTRICHE','PRESE TV/SAT','PRESE RJ45','SPIE','TAPPI','COPRITASTI','SUPPORTI','PLACCHE STANDARD','PLACCHE UP','ACCESSORI']
const IOT_TYPES=['COMANDI ON/OFF','DEVIATORI','COMANDI TAPPARELLE','DIMMER','ATTUATORI E RELÈ','PRESE','TERMOSTATI','GATEWAY','COMANDI WIRELESS','COPRITASTI','ACCESSORI']
const BYME_TYPES=['CENTRALI E GATEWAY','ALIMENTATORI','COMANDI ON/OFF','COMANDI TAPPARELLE','COMANDI SCENARI','ATTUATORI','DIMMER','MODULI I/O','TERMOSTATI E SONDE','SENSORI','CONTROLLO CARICHI','MISURATORI','TOUCH SCREEN','INTERFACCE','COPRITASTI','ACCESSORI']
const workName=s=>norm(s).replace(/^\d+\s*[-–·]?\s+/,'')
const workDefault=()=>({version:2,groups:WORK_GROUPS.map(([name,ids],i)=>({id:'g'+(i+1),name,ids:ids.map(String)})),custom:[]})
function workRead(){try{const p=JSON.parse(localStorage.getItem(WORK_KEY)||'null');return workValidate(p)||workDefault()}catch{return workDefault()}}
function workValidate(p){
 if(p?.version!==2||!Array.isArray(p.groups)||!Array.isArray(p.custom)||p.groups.length>150||p.custom.length>200)return null
 const clean=s=>text(s).slice(0,120), custom=p.custom.filter(x=>typeof x.id==='string'&&/^u[\w-]+$/.test(x.id)&&clean(x.name)).map(x=>({id:x.id,name:clean(x.name).toUpperCase(),plans:Array.isArray(x.plans)?uniq(x.plans.map(clean).filter(Boolean)).slice(0,100):[]}))
 const known=new Set([...WORK_FAMILIES.map(x=>String(x[0])),...custom.map(x=>x.id)])
 const groups=p.groups.filter(x=>typeof x.id==='string'&&clean(x.name)&&Array.isArray(x.ids)).map(x=>({id:clean(x.id),name:clean(x.name).toUpperCase(),ids:uniq(x.ids.map(String).filter(id=>known.has(id)))}))
 if(new Set(groups.map(x=>x.id)).size!==groups.length||new Set(custom.map(x=>x.id)).size!==custom.length)return null
 return {version:2,groups,custom}
}
const workId=()=> 'u'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2))
function workDefs(config){
 return [...WORK_FAMILIES.map(([id,name,pattern,cartPattern,plans])=>({id:String(id),name,pattern,cartPattern,plans})),...config.custom.map(f=>({...f,pattern:'',cartPattern:''}))]
}
function isShelfVerified(stock,code){const v=Number(stock[code]),now=Date.now();return v>now-24*60*60*1000&&v<=now+5*60*1000}
function readStock(){try{return JSON.parse(localStorage.getItem(WORK_STOCK)||'{}')||{}}catch{return {}}}
function workSourceMatch(f,e,c){
 const en=workName(e.name), cn=norm(c.name), exact=en===workName(f.name), id=Number(f.id)
 if(!exact&&(!f.pattern||!new RegExp(f.pattern,'i').test(en)))return false
 if(id===17&&/\b(?:quid|iot|by.me|idea|8000)\b/.test(en+' '+cn))return false
 if([23,24,25].includes(id)&&/\b(?:idea|8000|knx)\b/.test(en+' '+cn))return false
 if(id===27&&en==='cavi elettrici al taglio')return /h1z2z2|fotovoltaico/.test(cn)
 if(id===27&&en==='portafusibili e fusibili')return /fusibili fv|\bgpv\b/.test(cn)&&(!/portafusibil/.test(cn)||/schneider/.test(cn))
 if(id===62&&en==='cavi elettrici al taglio')return /rete lan|fibra ottica/.test(cn)
 if(id===49&&en==='fissaggio e consumo')return /tassell|chiod|viteria/.test(cn)
 if(id===14&&!exact&&!/30\s*ma/.test(cn))return false
 if(id===13&&/(?:\b2p\b|\b4p\b|ic40xa)/.test(cn))return false
 if(id===11&&exact)return true
 if(id===9&&exact)return /occhiello|capicorda/.test(cn)
 if(id===14&&exact)return !/\b[24]p\b/.test(cn)&&!/(?:100|300|500)\s*ma/.test(cn)
 if([15,16].includes(id)&&exact)return true
 return !f.cartPattern||new RegExp(f.cartPattern,'i').test(cn)
}
function workBucket(f,e,c,row){
 const id=Number(f.id),n=norm(c.name),en=workName(e.name),d=norm(row?.description),body=en+' '+n,plans=f.plans
 const pick=re=>plans.find(p=>re.test(norm(p)))
 if(id===1){const rules=[[/interrat/,'MOTORI INTERRATI'],[/articol|a libro/,'MOTORI A LIBRO'],[/scorrevol/,'MOTORI SCORREVOLI'],[/telescop/,'MOTORI TELESCOPICI'],[/piston|battente/,'MOTORI A PISTONE'],[/kit/,'KIT'],[/comandi|telecomand/,'COMANDI / TELECOMANDI'],[/fotocellul/,'FOTOCELLULE'],[/schede|centralin/,'CENTRALINE E SCHEDE'],[/lampeggi/,'LAMPEGGIANTI'],[/protezion|accessor/,'PROTEZIONI E ACCESSORI']];return rules.find(([r])=>r.test(n))?.[1]||c.name}
 if(id===3)return /pesant/.test(n)?plans[1]:/legger/.test(n)?plans[0]:c.name
 if(id===4){if(/cartongesso/.test(n))return plans[2];if(/profond/.test(n))return plans[1];if(/standard/.test(n))return plans[0];if(/coperch/.test(n))return plans[3];if(/separator|viti/.test(n))return plans[4]}
 if(id===5)return /pareti lisce/.test(n)?plans[0]:/passacavi/.test(n)?plans[1]:c.name
 if([6,9,10,11,30,41].includes(id))return plans[0]
 if(id===7){const ip=(body.match(/\bip\s*(40|67)\b/)||[])[1];const k=/tubo.?scatol/.test(n)?'raccordi tubo-scatola':/manicott/.test(n)?'manicotti':/flessibil/.test(n)?'curve flessibili':/curv/.test(n)?'curve rigide':/guaina/.test(n)?'raccordi tubo-guaina':'';return plans.find(p=>norm(p).startsWith(k)&&norm(p).endsWith('ip'+ip))||c.name}
 if(id===8)return plans.find(p=>norm(p).split(' – ').every(v=>n.includes(v)))||c.name
 if([13,14,15,16].includes(id)){
  if(id===15){if(/ic40/.test(n))return 'VIGI iC40';if(/ic60/.test(n))return 'VIGI iC60';if(/\bc60/.test(n))return 'VIGI C60'}
  if(/resi9/.test(n))return 'RESI9'
  if(id===13){if(/ic40a/.test(n)||/ic40.*4500/.test(n))return 'ACTI9 iC40A';if(/ic40h/.test(n)||/ic40.*10000/.test(n))return 'ACTI9 iC40H';if(/ic40n/.test(n)||/ic40.*6000/.test(n))return 'ACTI9 iC40N';if(/(?:i?c60)/.test(n))return 'C60'}
  if(id===14){if(/ic40/.test(n))return 'ACTI9 iC40';if(/(?:i?c60)/.test(n))return 'C60 CON BLOCCO VIGI'}
  if(id===16){if(/\biid\b/.test(n))return 'ACTI9 iID';if(/ic40/.test(n))return 'iC40';if(/\bid\b/.test(n))return 'ID'}
 }
 if(id===26){const a=norm(row?.attributes?.socket);return plans.find(p=>norm(p)===a)||plans.find(p=>n.startsWith(norm(p)))||c.name}
 if(id===27){
  if(/h1z2z2|cavo fotovoltaico/.test(body)){if(/ross[oa]|\bred\b/.test(d+' '+n))return plans[0];if(/ner[oa]|\bblack\b/.test(d+' '+n))return plans[1];return 'CAVO FV – COLORE DA VERIFICARE'}
  if(/portafusib/.test(n))return plans[6];if(/fusibil|gpv/.test(n))return plans[7]
 }
 if(id===62&&/fibra ottica/.test(n))return 'FIBRA OTTICA'
 if(id===62&&/rete lan/.test(n))return 'CAVI CAT6'
 if(id===37&&/pettin/.test(en))return 'PETTINI'
 if(id===28)return /resi9/.test(n)?'RESI9':'ACTI9 iSW'
 if(id===31){if(/accessor/.test(n))return 'ACCESSORI';if(/passo.passo/.test(n))return 'RELÈ PASSO-PASSO'}
 if([17,23,24,25].includes(id)){const series=plans.find(p=>{const s=norm(p).split(' ').at(-1);return s!=='bus'&&new RegExp('\\b'+s+'\\b').test(body)});return series||c.name}
 // Keep the original cart label when a broad planned subtype would be ambiguous.
 return plans.find(p=>n===norm(p)||n.startsWith(norm(p)+' ·')||n.startsWith(norm(p)+' –')||n.startsWith(norm(p)+' '))||c.name
}
function workRowAllowed(f,e,c,r,stock,showUnverified){
 const n=norm(r.description),a=r.attributes||{},id=Number(f.id),code=r.code
 if(id===26&&!showUnverified&&!isShelfVerified(stock,code))return false
 if(id===3&&/\bcon tirafilo\b/.test(n))return false
 if(id===27&&/portafusib/.test(norm(c.name))&&!/schneider/i.test(r.brand||c.name))return false
 if(id===17&&/\b(?:idea|8000)\b/.test(n+' '+norm(r.group)))return false
 if([23,24,25].includes(id)&&/\b(?:idea|8000|knx)\b/.test(n+' '+norm(r.group)))return false
 if(id===9&&a.section){const v=parseFloat(String(a.section).replace(',','.'));if(Number.isFinite(v)&&(v<10||v>185))return false}
 if(id===11&&a.section){const v=parseFloat(String(a.section).replace(',','.'));if(Number.isFinite(v)&&(v<1.5||v>35))return false}
 return true
}
function makeWorkCatalog(config,envs,byId,index,stock,showUnverified){
 const result=new Map()
 for(const f of workDefs(config)){
  const carts=new Map(f.plans.map(p=>[p,{name:p,keys:new Set(),sources:new Set()}]))
  for(const e of envs)for(const c of e.carts){
   if(!workSourceMatch(f,e,c))continue
   for(const id of c.ids){const entry=byId.get(id);if(!entry)continue;const key=materialKey(entry),row=index.get(key);if(!row||!workRowAllowed(f,e,c,row,stock,showUnverified))continue
    const name=workBucket(f,e,c,row);if(!carts.has(name))carts.set(name,{name,keys:new Set(),sources:new Set()})
    const dest=carts.get(name);dest.keys.add(key);dest.sources.add(e.name+' · '+c.name)
   }
  }
  const allKeys=new Set([...carts.values()].flatMap(c=>[...c.keys]))
  result.set(f.id,{...f,carts:[...carts.values()].map(c=>({...c,keys:[...c.keys],sources:[...c.sources]})),keys:[...allKeys]})
 }
 return result
}
// Le tipologie delle serie vengono riconosciute dalla descrizione reale, non dal titolo del carrello.
function seriesDeviceMatches(row,type){
 const d=norm(row?.description), command=/\b(?:interruttor|deviator|invertitor|pulsant|comando|meccanismo|commutator)/.test(d);
 const rules={
 'INTERRUTTORI':/\binterruttor/,'DEVIATORI':/\bdeviator/,'INVERTITORI':/\binvertitor/,'PULSANTI':/\bpulsant/,
 'COMANDI ASSIALI':/\bassial/,'COMANDI ALLINEATI':/\ballineat/,
 'PRESE ELETTRICHE':/\bpresa\b.*(?:2p|10a|16a|schuko|universale|p11|p17|p30)/,
 'PRESE TV/SAT':/\bpresa\b.*(?:\btv\b|\bsat\b|coassial)/,'PRESE RJ45':/\brj45\b/,
 'SPIE':/\bspia|\bspie/,'TAPPI':/\bcoprifor|\btappo/,'COPRITASTI':/\btast[oi]\b|copritast/,
 'SUPPORTI':/\bsupport/,'PLACCHE STANDARD':/\bplacc[ah]/,'PLACCHE UP':/\bplacc[ah].*\bup\b/,
 'COMANDI QUID':/\bquid\b/,'COMANDI ON/OFF':/\b(?:interruttor|comando elettr|comando on)/,
 'COMANDI TAPPARELLE':/\btapparell/,'DIMMER':/\bdimmer/,'ATTUATORI E RELÈ':/\battuat|\brele\b/,
 'ATTUATORI':/\battuat/,'RELÈ':/\brele\b/,'PRESE':/\bpresa\b/,'TERMOSTATI':/\btermostat/,
 'GATEWAY':/\bgateway/,'COMANDI WIRELESS':/\bwireless|\bradio\b/,'CENTRALI E GATEWAY':/\bcentral|\bgateway/,
 'ALIMENTATORI':/\balimentat/,'COMANDI SCENARI':/\bscenar/,'MODULI I/O':/\bmodul.*(?:in\/out|i\/o|ingress|uscit)/,
 'MODULI':/\bmodul/,'TERMOSTATI E SONDE':/\btermostat|\bsond/,'SENSORI':/\bsensor|\brivelator/,
 'CONTROLLO CARICHI':/\bcarichi/,'MISURATORI':/\bmisurator|\bcontator/,'TOUCH SCREEN':/\btouch\s*screen/,
 'INTERFACCE':/\binterfac/,'ACCESSORI':/\baccessor|\badattator|\bpassacavo|\bcalotta|\bserracavo/
 };
 if(type==='PLACCHE STANDARD'&&/\bup\b/.test(d))return false;
 if(['COMANDI ASSIALI','COMANDI ALLINEATI'].includes(type)&&!command)return false;
 return !!rules[type]?.test(d);
}

function WorkMenu({config,setConfig,catalog,index,choice,onChoose,showUnverified,setShowUnverified,stock,note}){
 const [open,setOpen]=useState({}),[sub,setSub]=useState({}),[seriesCart,setSeriesCart]=useState(''),[manage,setManage]=useState(false),[name,setName]=useState(''),[adding,setAdding]=useState(''),[newFamily,setNewFamily]=useState(''),[plans,setPlans]=useState('')
 const changeGroups=fn=>setConfig(old=>({...old,groups:fn(old.groups)}))
 const findGroup=config.groups.find(g=>g.id===adding)
 function addGroup(){const n=text(name).toUpperCase();if(!n||config.groups.some(g=>norm(g.name)===norm(n)))return;const id=workId();changeGroups(g=>[...g,{id,name:n,ids:[]}]);setName('');setAdding(id);setOpen(p=>({...p,[id]:true}))}
 function renameGroup(g){const n=text(prompt('Nuovo nome ambiente',g.name)).toUpperCase();if(n&&!config.groups.some(x=>x.id!==g.id&&norm(x.name)===norm(n)))changeGroups(v=>v.map(x=>x.id===g.id?{...x,name:n}:x))}
 function linkFamily(id){if(!findGroup||!id)return;changeGroups(v=>v.map(x=>x.id===adding?{...x,ids:uniq([...x.ids,id])}:x))}
 function newSub(){const n=text(newFamily).toUpperCase();if(!findGroup||!n||[...catalog.values()].some(f=>norm(f.name)===norm(n)))return;const id=workId();setConfig(p=>({...p,custom:[...p.custom,{id,name:n,plans:uniq(plans.split(';').map(text).filter(Boolean))}],groups:p.groups.map(g=>g.id===adding?{...g,ids:[...g.ids,id]}:g)}));setNewFamily('');setPlans('')}
 function exportConfig(){const url=URL.createObjectURL(new Blob([JSON.stringify(config,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='220V_Ambienti_Lavoro.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 async function importConfig(e){const f=e.target.files?.[0];e.target.value='';if(!f)return;try{if(f.size>1000000)throw Error();const v=workValidate(JSON.parse(await f.text()));if(!v)throw Error();if(confirm('Sostituire solo l’organizzazione degli ambienti? I materiali non verranno modificati.'))setConfig(v)}catch{alert('File ambienti non valido.')}}
 const panel={background:'white',border:'1px solid #d4e0e5',borderRadius:9,padding:10,margin:'8px 0'}
 const line={display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}
 const heading={flex:'1 1 190px',textAlign:'left',minHeight:46,whiteSpace:'normal'}
 const label={fontWeight:650,fontSize:13}
 const field={width:'100%',padding:10,border:'1px solid #c5d5dd',borderRadius:6,margin:'5px 0',font:'inherit'}
 
const seriesDetail=(id)=>id==='17'?SERIES_TYPES:id==='23'?['COMANDI QUID','RELÈ','MODULI','ACCESSORI']:id==='24'?IOT_TYPES:BYME_TYPES
 const activeGroup=config.groups.find(g=>open[g.id])
 const activeFamily=activeGroup?.ids.map(id=>catalog.get(id)).find(f=>f&&sub[activeGroup.id+':'+f.id])
 const activeId=activeFamily?.id,series=activeFamily?.carts.find(c=>c.name===seriesCart)
 const names={'13':'MAGNETOTERMICI','14':'MTD','15':'BLOCCHI VIGI','16':'DIFFERENZIALI PURI','30':'CONTATTORI','31':'RELÈ'}
 const firstPhoto=keys=>{const rows=keys.map(k=>index.get(k)).filter(Boolean);return rows.find(r=>haFoto(r.code)||safePhoto(r.photo))||rows[0]}
 const tile=(title,keys,onClick,key)=>{const r=firstPhoto(keys);return <button key={key||title} type="button" className="rg-tile" onClick={onClick}><div className="rg-tile-photo">{r?<ProductPhoto key={r.code} row={r} size={168}/>:<span className="rg-tile-placeholder">FOTO DA VERIFICARE</span>}</div><div className="rg-tile-name">{title}<span aria-hidden="true">›</span></div></button>}
 const goBack=()=>{if(choice){onChoose(null);return}if(seriesCart){setSeriesCart('');return}if(activeFamily){setSub({});return}setOpen({});setSub({})}
 return <div className="rg-work-browser">
 <div className="rg-breadcrumb"><h3>{['CATALOGO',activeGroup?.name,activeFamily&&(names[activeId]||activeFamily.name),seriesCart||null].filter(Boolean).join(' / ')}</h3><div className="rg-tools">{(activeGroup||choice)&&<button type="button" className="rg-btn rg-light" onClick={goBack}>INDIETRO</button>}<button type="button" className="rg-btn rg-light" onClick={()=>setManage(v=>!v)}>{manage?'CHIUDI GESTIONE':'GESTISCI'}</button></div></div>
   {manage&&<div style={{...panel,background:'#f0f5f6'}}><p className="rg-muted">Le personalizzazioni dell’organizzazione sono salvate in questo browser. I carrelli salvati online restano condivisi. Puoi esportare/importare la struttura su altri dispositivi senza duplicare i materiali.</p>
   <div style={line}><input style={field} value={name} onChange={e=>setName(e.target.value.toUpperCase())} placeholder="NOME NUOVO AMBIENTE" maxLength={100}/><button type="button" className="rg-btn rg-primary" onClick={addGroup}>CREA AMBIENTE</button></div>
   <label style={label}>AMBIENTE DA ORGANIZZARE<select value={adding} onChange={e=>setAdding(e.target.value)}><option value="">SCEGLI</option>{config.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
   {findGroup&&<><label style={label}>COLLEGA SOTTOAMBIENTE ESISTENTE<select value="" onChange={e=>linkFamily(e.target.value)}><option value="">SCEGLI UNA FAMIGLIA</option>{[...catalog.values()].filter(f=>!findGroup.ids.includes(f.id)).sort((a,b)=>a.name.localeCompare(b.name,'it')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label><p style={label}>OPPURE CREA NUOVO SOTTOAMBIENTE</p><input style={field} maxLength={100} value={newFamily} onChange={e=>setNewFamily(e.target.value.toUpperCase())} placeholder="NOME SOTTOAMBIENTE"/><input style={field} value={plans} onChange={e=>setPlans(e.target.value.toUpperCase())} placeholder="NOMI CARRELLI SEPARATI DA ;"/><button type="button" className="rg-btn rg-primary" onClick={newSub}>CREA E COLLEGA</button></>}
   <div className="rg-tools"><button type="button" className="rg-btn rg-light" onClick={exportConfig}>ESPORTA ORGANIZZAZIONE</button><label className="rg-btn rg-light rg-file">IMPORTA ORGANIZZAZIONE<input type="file" accept=".json,application/json" onChange={importConfig}/></label></div>
  </div>}

 {manage&&activeGroup&&<div className="rg-tools"><button type="button" className="rg-btn" onClick={()=>renameGroup(activeGroup)}>RINOMINA</button><button type="button" className="rg-btn" onClick={()=>{if(confirm('Rimuovere solo il collegamento dell’ambiente? I materiali non saranno eliminati.')){changeGroups(v=>v.filter(x=>x.id!==activeGroup.id));setOpen({});setSub({});onChoose(null)}}}>RIMUOVI AMBIENTE</button>{activeFamily&&<button type="button" className="rg-btn" onClick={()=>{changeGroups(v=>v.map(x=>x.id===activeGroup.id?{...x,ids:x.ids.filter(y=>y!==activeId)}:x));setSub({});onChoose(null)}}>SCOLLEGA SOTTOAMBIENTE</button>}</div>}
 {activeId==='26'&&<label className="rg-check"><input type="checkbox" checked={showUnverified} onChange={e=>setShowUnverified(e.target.checked)}/> VISUALIZZA IN MODALITÀ VERIFICA (NON DISPONIBILITÀ CONFERMATA)</label>}
 {!choice&&(!activeGroup?<div className="rg-tiles">{config.groups.map(g=>tile(g.name,uniq(g.ids.flatMap(id=>catalog.get(id)?.keys||[])),()=>{setOpen({[g.id]:true});setSub({});setSeriesCart('');onChoose(null)},g.id))}</div>:!activeFamily?<div className="rg-tiles">{[...activeGroup.ids].sort((a,b)=>{if(activeGroup.name!=='CABLAGGIO CENTRALINI')return 0;const top=['13','14','15','16','30','31'];return (top.includes(a)?top.indexOf(a):10)-(top.includes(b)?top.indexOf(b):10)}).map(id=>{const f=catalog.get(id);return f?tile(names[id]||f.name,f.keys,()=>{setSub({[activeGroup.id+':'+id]:true});setSeriesCart('');onChoose(null)},id):null})}</div>:series?<><div className="rg-tools"><button type="button" className="rg-btn rg-primary" onClick={()=>onChoose({family:activeId,cart:series.name})}>TUTTI DELLA SERIE</button></div><div className="rg-tiles">{seriesDetail(activeId).map(type=>({type,keys:series.keys.filter(k=>seriesDeviceMatches(index.get(k),type))})).filter(d=>d.keys.length).map(d=>tile(d.type,d.keys,()=>onChoose({family:activeId,cart:series.name,device:d.type}),d.type))}</div><details className="rg-config"><summary>TIPOLOGIE DA VERIFICARE</summary>{seriesDetail(activeId).filter(t=>!series.keys.some(k=>seriesDeviceMatches(index.get(k),t))).map(t=><div key={t}>{t}</div>)}</details></>:<><div className="rg-tools"><button type="button" className="rg-btn rg-primary" onClick={()=>onChoose({family:activeId,cart:''})}>TUTTI I MATERIALI</button></div><div className="rg-tiles">{activeFamily.carts.filter(c=>c.keys.length).map(c=>tile(c.name,c.keys,()=>{if(['17','23','24','25'].includes(activeId)&&activeFamily.plans.includes(c.name))setSeriesCart(c.name);else onChoose({family:activeId,cart:c.name})},c.name))}</div>{activeFamily.carts.some(c=>!c.keys.length)&&<details className="rg-config"><summary>VARIANTI DA VERIFICARE</summary><ul>{activeFamily.carts.filter(c=>!c.keys.length).map(c=><li key={c.name}>{c.name}</li>)}</ul></details>}</>)}
 </div>
}


const PERSONAL_CATALOG_KEY='220v.personalCatalog.v1'
function validatePersonalCatalog(raw){
 if(raw?.version!==1||!Array.isArray(raw.envs)||raw.envs.length>500)throw Error('Struttura non valida.')
 const envIds=new Set(),cartIds=new Set()
 return {version:1,envs:raw.envs.map(e=>{
  const id=text(e.id),name=text(e.name)
  if(!id||!name||name.length>100||envIds.has(id)||!Array.isArray(e.carts))throw Error('Ambiente non valido.')
  envIds.add(id)
  return {id,name,carts:e.carts.map(c=>{
   const id=text(c.id),name=text(c.name)
   if(!id||id.length>500||name.length>150||cartIds.has(id))throw Error('Carrello non valido o duplicato.')
   cartIds.add(id);return {id,name}
  })}
 })}
}
function readPersonalCatalog(){
 try{const value=localStorage.getItem(PERSONAL_CATALOG_KEY);return value?validatePersonalCatalog(JSON.parse(value)):{version:1,envs:[]}}
 catch{return {version:1,envs:[]}}
}
function EditableCatalog({carts,index,loading,onOpen}){
 const [config,setConfig]=useState(readPersonalCatalog),[target,setTarget]=useState(''),[name,setName]=useState(''),[search,setSearch]=useState(''),[source,setSource]=useState('all'),[picked,setPicked]=useState([]),[limit,setLimit]=useState(50),[notice,setNotice]=useState(''),[view,setView]=useState('available')
 const backupInput=useRef(null)
 const lookup=useMemo(()=>new Map(carts.map(c=>[c.id,c])),[carts])
 const assigned=useMemo(()=>new Set(config.envs.flatMap(e=>e.carts.map(c=>c.id))),[config])
 const available=useMemo(()=>carts.filter(c=>!assigned.has(c.id)),[carts,assigned])
 const matches=useMemo(()=>available.filter(c=>(source==='all'||c.source===source)&&norm(c.name+' '+c.origin).includes(norm(search))),[available,source,search])
 const selectedEnv=config.envs.find(e=>e.id===target)
 const readyIds=picked.filter(id=>lookup.has(id)&&!assigned.has(id))
 function save(next,message){
  try{localStorage.setItem(PERSONAL_CATALOG_KEY,JSON.stringify(next));setConfig(next);setNotice(message);return true}
  catch{setNotice('Salvataggio non riuscito: memoria del browser non disponibile. La struttura precedente è rimasta intatta.');return false}
 }
 function createEnv(){
  const title=text(name).toUpperCase()
  if(!title)return
  if(config.envs.some(e=>norm(e.name)===norm(title))){setNotice('Esiste già un ambiente con questo nome.');return}
  const id=crypto.randomUUID()
  if(save({...config,envs:[...config.envs,{id,name:title,carts:[]}]},'Ambiente creato. Seleziona i carrelli da importare.')){setTarget(id);setName('');setView('available')}
 }
 function importCarts(){
  if(!selectedEnv||!readyIds.length)return
  const next={...config,envs:config.envs.map(e=>e.id===target?{...e,carts:[...e.carts,...readyIds.map(id=>({id,name:''}))]}:e)}
  if(save(next,readyIds.length+' carrelli importati in '+selectedEnv.name+'.')){setPicked([]);setView('mine')}
 }
 function renameEnv(e){
  const next=prompt('NUOVO NOME AMBIENTE',e.name)
  if(next===null||!text(next))return
  const title=text(next).toUpperCase().slice(0,100)
  if(config.envs.some(x=>x.id!==e.id&&norm(x.name)===norm(title))){setNotice('Nome già utilizzato.');return}
  save({...config,envs:config.envs.map(x=>x.id===e.id?{...x,name:title}:x)},'Ambiente rinominato.')
 }
 function renameCart(e,c){
  const value=prompt('NUOVO NOME CARRELLO',c.name||lookup.get(c.id)?.name||'')
  if(value===null||!text(value))return
  save({...config,envs:config.envs.map(x=>x.id===e.id?{...x,carts:x.carts.map(y=>y.id===c.id?{...y,name:text(value).toUpperCase().slice(0,150)}:y)}:x)},'Carrello rinominato solo nella tua copia.')
 }
 function removeCart(e,c){
  save({...config,envs:config.envs.map(x=>x.id===e.id?{...x,carts:x.carts.filter(y=>y.id!==c.id)}:x)},'Carrello riportato nell’elenco disponibile.')
 }
 function moveCart(e,c,destination){
  if(!destination||destination===e.id)return
  save({...config,envs:config.envs.map(x=>x.id===e.id?{...x,carts:x.carts.filter(y=>y.id!==c.id)}:x.id===destination?{...x,carts:[...x.carts,c]}:x)},'Carrello spostato.')
 }
 function removeEnv(e){
  if(!confirm('Eliminare solo l’ambiente personalizzato '+e.name+'? I suoi carrelli torneranno disponibili.'))return
  if(save({...config,envs:config.envs.filter(x=>x.id!==e.id)},'Ambiente eliminato. Carrelli recuperabili nell’elenco.')){if(target===e.id)setTarget('')}
 }
 function exportBackup(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(config,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='Catalogo_Modificabile_220V.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 async function restoreBackup(ev){
  const f=ev.target.files?.[0];ev.target.value='';if(!f)return
  try{
   if(f.size>5000000)throw Error('File troppo grande.')
   const next=validatePersonalCatalog(JSON.parse(await f.text()))
   if(!confirm('Sostituire soltanto la struttura del catalogo modificabile con questo backup? Il catalogo originale non verrà modificato.'))return
   if(save(next,'Backup ripristinato.')){setTarget('');setPicked([]);setView('mine')}
  }catch(e){setNotice('Backup non importato: '+e.message)}
 }
 function photo(c){
  if(!c)return null
  const rows=c.keys.map(k=>index.get(k)).filter(Boolean)
  const row=rows.find(r=>haFoto(r.code)||safePhoto(r.photo))||rows[0]
  return row?<ProductPhoto row={row} size={62}/>:null
 }
 function showCart(c,label){if(c)onOpen(c.id,label||c.name)}
 return <div className="rg-panel ec-panel">
  <style>{'.ec-panel{margin:12px 0}.ec-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.ec-top input[type="text"],.ec-top input[type="search"],.ec-top select{flex:1;min-width:160px}.ec-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}.ec-head h3{margin:0}.ec-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.ec-item{display:flex;align-items:center;gap:8px;border:1px solid #d5e0e3;border-radius:10px;padding:8px;min-width:0;background:white}.ec-item input[type="checkbox"]{width:24px;height:24px;flex-shrink:0}.ec-info{min-width:0;flex:1;overflow-wrap:anywhere}.ec-info b{display:block;color:#21647d;font-size:15px}.ec-info small{display:block;color:#627980;margin-top:3px}.ec-item .rg-btn{font-size:12px;min-height:36px;padding:6px 9px;white-space:nowrap;flex-shrink:0}.ec-env{border:1px solid #d5e0e3;border-radius:10px;margin:12px 0;padding:12px}.ec-env summary{font-weight:750;color:#21647d;cursor:pointer;padding:7px}.ec-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.ec-actions select{max-width:100%;min-height:36px}.ec-sub{font-size:13px;color:#627980}.ec-sticky{position:sticky;top:0;background:#f3f8f9;z-index:2;border:1px solid #d5e0e3;border-radius:10px;padding:8px}.ec-sticky select{flex:1;min-width:160px}.ec-photo{flex-shrink:0;width:62px}.ec-panel .rg-btn:disabled{opacity:.5}.ec-item.ec-checked{background:#e8f5f3;border-color:#277d78}@media(max-width:750px){.ec-list{grid-template-columns:1fr}.ec-photo{width:50px}.ec-photo .rg-photo{width:50px!important;height:50px!important}.ec-info b{font-size:14px}.ec-head .rg-btn{font-size:12px}}'}</style>
  <div className="ec-head"><h3>CATALOGO MODIFICABILE</h3><span className="rg-count">{config.envs.length} AMBIENTI · {assigned.size} CARRELLI IMPORTATI</span></div><p className="ec-sub">STRUTTURA SALVATA SU QUESTO DISPOSITIVO · BACKUP DISPONIBILE IN FONDO</p>
  <div className="ec-top"><input type="text" aria-label="Nome nuovo ambiente" placeholder="NOME NUOVO AMBIENTE" maxLength={100} value={name} onChange={e=>setName(e.target.value.toUpperCase())}/><button type="button" className="rg-btn rg-primary" disabled={!text(name)} onClick={createEnv}>CREA AMBIENTE</button></div>
  <div className="rg-tools"><button type="button" className={'rg-chip'+(view==='available'?' rg-active':'')} onClick={()=>setView('available')}>CARRELLI DISPONIBILI ({available.length})</button><button type="button" className={'rg-chip'+(view==='mine'?' rg-active':'')} onClick={()=>setView('mine')}>I MIEI AMBIENTI ({config.envs.length})</button></div>
  {notice&&<p className="rg-msg" role="status">{notice}</p>}
  {view==='available'?<>
    <div className="ec-top"><input type="search" aria-label="Cerca carrello" placeholder="CERCA NOME CARRELLO O AMBIENTE ORIGINALE" value={search} onChange={e=>{setSearch(e.target.value);setLimit(50)}}/><select aria-label="Fonte carrelli" value={source} onChange={e=>{setSource(e.target.value);setLimit(50)}}><option value="all">TUTTI I CARRELLI</option><option value="catalogo">CATALOGO ORIGINALE</option><option value="sonepar">CARRELLI SONEPAR / IMPORTATI</option></select></div>
    <div className="ec-top ec-sticky"><select aria-label="Ambiente di destinazione" value={target} onChange={e=>setTarget(e.target.value)}><option value="">SCEGLI AMBIENTE DI DESTINAZIONE</option>{config.envs.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><button type="button" className="rg-btn rg-green" disabled={!selectedEnv||!readyIds.length||loading} onClick={importCarts}>IMPORTA SELEZIONATI ({readyIds.length})</button>{readyIds.length>0&&<button type="button" className="rg-chip" onClick={()=>setPicked([])}>AZZERA SPUNTE</button>}</div>
    <div className="ec-top"><strong>{matches.length} CARRELLI TROVATI</strong>{matches.length>0&&<button type="button" className="rg-chip" onClick={()=>{const visible=matches.slice(0,limit).map(c=>c.id);setPicked(p=>uniq([...p,...visible]))}}>SPUNTA QUELLI VISIBILI</button>}</div>
    {loading&&<p className="rg-muted">CARICAMENTO ELENCO COMPLETO…</p>}
    <div className="ec-list">{matches.slice(0,limit).map(c=><div key={c.id} className={'ec-item'+(picked.includes(c.id)?' ec-checked':'')}><input type="checkbox" aria-label={'Seleziona carrello '+c.name} checked={picked.includes(c.id)} onChange={()=>setPicked(p=>p.includes(c.id)?p.filter(x=>x!==c.id):[...p,c.id])}/><div className="ec-photo">{photo(c)}</div><div className="ec-info"><b>{c.name}</b><small>{c.origin} · {c.keys.length} ARTICOLI</small></div><button type="button" className="rg-btn rg-light" onClick={()=>showCart(c)}>VEDI</button></div>)}</div>
    {matches.length>limit&&<button type="button" className="rg-btn rg-light" onClick={()=>setLimit(n=>n+50)}>MOSTRA ALTRI CARRELLI</button>}
    {!loading&&!matches.length&&<p className="rg-muted">Nessun carrello disponibile corrispondente.</p>}
   </>:<>
    {!config.envs.length&&<p className="rg-muted">Crea il tuo primo ambiente e importaci i carrelli che vuoi.</p>}
    {config.envs.map(e=><details key={e.id} className="ec-env" open={e.id===target||undefined}><summary>{e.name} · {e.carts.length} CARRELLI</summary><div className="ec-actions"><button type="button" className="rg-btn rg-primary" onClick={()=>{setTarget(e.id);setView('available')}}>AGGIUNGI CARRELLI</button><button type="button" className="rg-btn rg-light" onClick={()=>renameEnv(e)}>RINOMINA AMBIENTE</button><button type="button" className="rg-btn rg-light" onClick={()=>removeEnv(e)}>ELIMINA AMBIENTE</button></div><div className="ec-list">{e.carts.map(c=>{const original=lookup.get(c.id);return <div className="ec-item" key={c.id}><div className="ec-photo">{photo(original)}</div><div className="ec-info"><b>{c.name||original?.name||'CARRELLO NON DISPONIBILE'}</b><small>{original?original.keys.length+' ARTICOLI · '+original.origin:'Il riferimento resta salvato. Aggiorna l’archivio.'}</small><div className="ec-actions"><button type="button" className="rg-btn rg-light" disabled={!original} onClick={()=>showCart(original,c.name)}>VEDI</button><button type="button" className="rg-btn rg-light" onClick={()=>renameCart(e,c)}>RINOMINA</button><button type="button" className="rg-btn rg-light" onClick={()=>removeCart(e,c)}>RIMUOVI</button>{config.envs.length>1&&<select aria-label={'Sposta '+(c.name||original?.name||'carrello')} value="" onChange={ev=>moveCart(e,c,ev.target.value)}><option value="">SPOSTA IN...</option>{config.envs.filter(x=>x.id!==e.id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}</div></div></div>})}</div></details>)}
   </>}
  <details className="rg-config"><summary>BACKUP E RIPRISTINO</summary><p className="ec-sub">La struttura personalizzata è salvata in questo browser. Esporta il backup per conservarla o trasferirla su un altro dispositivo. Gli originali non vengono modificati.</p><div className="rg-tools"><button type="button" className="rg-btn rg-light" onClick={exportBackup}>ESPORTA BACKUP</button><button type="button" className="rg-btn rg-light" onClick={()=>backupInput.current?.click()}>IMPORTA BACKUP</button><input ref={backupInput} type="file" accept=".json,application/json" hidden onChange={restoreBackup}/></div></details>
 </div>
}


/* Independent editable file archive: drafts and published snapshots never write the original catalogue. */
const TREE_KEY='220v.fileArchive.access.v1'
const EMPTY_TREE={version:1,draft:[],published:[]}
const TREE_NOTE_LIMIT=4000
const treeId=()=>crypto.randomUUID()
const treeSecret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
const treeToken=v=>/^[0-9a-f]{64}$/.test(v||'')
function validateTreeNodes(raw){
 if(!Array.isArray(raw)||raw.length>20000)throw Error('Struttura delle cartelle non valida.')
 const ids=new Map()
 const nodes=raw.map(x=>{
  const id=text(x?.id),name=text(x?.name),parent=x?.parent==null?null:text(x.parent)
  if(!id||id.length>120||ids.has(id)||!name||name.length>150||!Array.isArray(x.keys)||x.keys.length>20000)throw Error('Cartella non valida.')
  const keys=uniq(x.keys.map(k=>text(k)).filter(k=>k&&k.length<=250))
  const sourceCartId=text(x.sourceCartId),note=typeof x.note==='string'?x.note.slice(0,TREE_NOTE_LIMIT):'',coverKey=text(x.coverKey)
  const n={id,name,parent,keys,...(sourceCartId&&sourceCartId.length<=500?{sourceCartId}:{}),...(note?{note}:{}),...(coverKey&&coverKey.length<=250?{coverKey}:{})};ids.set(id,n);return n
 })
 const done=new Set()
 for(const n of nodes){
  let cur=n;const seen=new Set()
  while(cur&&!done.has(cur.id)){
   if(seen.has(cur.id))throw Error('Una cartella non può contenere se stessa.')
   seen.add(cur.id)
   if(cur.parent!==null&&!ids.has(cur.parent))throw Error('Cartella padre mancante.')
   cur=cur.parent===null?null:ids.get(cur.parent)
  }
  for(const id of seen)done.add(id)
 }
 return nodes
}
function validateTree(raw){
 if(raw?.version!==1)throw Error('Formato archivio non valido.')
 return {version:1,draft:validateTreeNodes(raw.draft),published:validateTreeNodes(raw.published)}
}
function treeChildren(nodes,id){return nodes.filter(n=>n.parent===id).sort((a,b)=>cmp.compare(a.name,b.name))}
function treeBranch(nodes,id){
 const children=new Map();for(const n of nodes){if(!children.has(n.parent))children.set(n.parent,[]);children.get(n.parent).push(n)}
 const start=nodes.find(n=>n.id===id);if(!start)return []
 const result=[],stack=[start];while(stack.length){const n=stack.pop();result.push(n);stack.push(...(children.get(n.id)||[]))}return result
}
function treePath(nodes,id){
 const map=new Map(nodes.map(n=>[n.id,n])),path=[];let n=map.get(id)
 while(n){path.unshift(n);n=map.get(n.parent)}return path
}
function treeCopy(nodes,id,parent,newName){
 const branch=treeBranch(nodes,id),map=new Map(branch.map(n=>[n.id,treeId()]))
 return branch.map(n=>({...n,id:map.get(n.id),parent:n.id===id?parent:map.get(n.parent),name:n.id===id?(newName||n.name):n.name,keys:[...n.keys]}))
}
/* Publish only the saved copies and their destination path; preserve other unpublished edits. */
function publishSavedCartNodes(draft,published,ids){
 const wanted=new Set(ids),next=[...published],positions=new Map(next.map((n,i)=>[n.id,i]))
 for(const id of ids){
  const path=treePath(draft,id)
  if(!path.length)throw Error('CARTELLA DI DESTINAZIONE NON DISPONIBILE.')
  for(const node of path){
   const idx=positions.get(node.id)
   if(idx!==undefined){if(wanted.has(node.id)){const existing=next[idx];next[idx]={...existing,keys:[...node.keys],...(node.sourceCartId?{sourceCartId:node.sourceCartId}:{}),...(node.note?{note:node.note}:{}),...(node.coverKey?{coverKey:node.coverKey}:{})}}continue}
   const saved=wanted.has(node.id)?{...node,keys:[...node.keys]} :{id:node.id,name:node.name,parent:node.parent,keys:[],...(node.note?{note:node.note}:{}),...(node.coverKey?{coverKey:node.coverKey}:{})}
   positions.set(node.id,next.length);next.push(saved)
  }
 }
 return next
}
/* A saved copy is deletable only when it has no child folders in either view. */
function removePersonalCart(doc,id){
 const published=doc.published.find(n=>n.id===id)
 if(!published||(!published.sourceCartId&&(!published.parent||!published.keys.length)))throw Error('CARRELLO NON DISPONIBILE.')
 if(doc.published.some(n=>n.parent===id)||doc.draft.some(n=>n.parent===id))throw Error('PRIMA SPOSTA LE SOTTOCARTELLE. NON È STATO ELIMINATO NULLA.')
 return {...doc,published:doc.published.filter(n=>n.id!==id),draft:doc.draft.filter(n=>n.id!==id)}
}
/* Move the complete personal folder/cart, keeping both saved and draft contents intact. */
function movePersonalNode(doc,id,parent){
 const published=doc.published.find(n=>n.id===id),draft=doc.draft.find(n=>n.id===id)
 if(!published||!draft)throw Error('AMBIENTE NON DISPONIBILE IN ENTRAMBI GLI ARCHIVI. CONTROLLA CREAZIONE CATALOGO.')
 if(published.parent===parent)throw Error('SCEGLI UNA DESTINAZIONE DIVERSA.')
 for(const nodes of [doc.draft,doc.published]){
  const node=nodes.find(n=>n.id===id)
  const target=nodes.find(n=>n.id===parent)
  if(parent!==null&&(!target||target.sourceCartId))throw Error('SCEGLI UN AMBIENTE O UNA CARTELLA, NON UN CARRELLO.')
  if(treeBranch(nodes,id).some(n=>n.id===parent))throw Error('NON PUOI SPOSTARE UNA CARTELLA DENTRO SE STESSA.')
  if(nodes.some(n=>n.id!==id&&n.parent===parent&&(norm(n.name)===norm(node.name)||node.sourceCartId&&n.sourceCartId===node.sourceCartId)))throw Error('NELLA DESTINAZIONE ESISTE GIÀ UN CARRELLO O UNA CARTELLA UGUALE. NON È STATO SPOSTATO NULLA.')
 }
 return {...doc,draft:doc.draft.map(n=>n.id===id?{...n,parent}:n),published:doc.published.map(n=>n.id===id?{...n,parent}:n)}
}
/* Validate the full selection before saving: the whole move is applied in one archive revision. */
function movePersonalNodes(doc,ids,parent){
 const selected=uniq(ids)
 if(!selected.length)throw Error('SELEZIONA ALMENO UN CARRELLO.')
 const nodes=selected.map(id=>doc.published.find(n=>n.id===id))
 if(nodes.some(n=>!n))throw Error('UN CARRELLO NON È PIÙ DISPONIBILE. AGGIORNA IL CATALOGO.')
 const selectedSet=new Set(selected)
 for(const id of selected)for(const tree of [doc.draft,doc.published]){
  if(treeBranch(tree,id).some(n=>n.id!==id&&selectedSet.has(n.id)))throw Error('NON SELEZIONARE CONTEMPORANEAMENTE UNA CARTELLA E UNA SUA SOTTOCARTELLA.')
 }
 let next=doc
 for(const n of nodes){try{next=movePersonalNode(next,n.id,parent)}catch(e){throw Error(n.name.toUpperCase()+': '+e.message)}}
 return next
}
/* Notes belong to the personal node, not to the underlying article or original cart. */
function savePersonalNodeNote(doc,id,value){
 if(!doc.published.some(n=>n.id===id))throw Error('CARTELLA NON DISPONIBILE.')
 const note=String(value||'').toUpperCase().slice(0,TREE_NOTE_LIMIT).trim()
 const update=nodes=>nodes.map(n=>{if(n.id!==id)return n;const next={...n};if(note)next.note=note;else delete next.note;return next})
 return {...doc,draft:update(doc.draft),published:update(doc.published)}
}
/* An environment cover points to an existing article photo in its own branch. */
function savePersonalNodeCover(doc,id,key){
 const node=doc.published.find(n=>n.id===id)
 if(!node)throw Error('AMBIENTE NON DISPONIBILE.')
 const coverKey=text(key)
 if(coverKey&&(!treeBranch(doc.published,id).some(n=>n.keys.includes(coverKey))||coverKey.length>250))throw Error('LA FOTO NON APPARTIENE PIÙ ALL’AMBIENTE.')
 const update=nodes=>nodes.map(n=>{if(n.id!==id)return n;const next={...n};if(coverKey)next.coverKey=coverKey;else delete next.coverKey;return next})
 return {...doc,draft:update(doc.draft),published:update(doc.published)}
}
function personalNodePhoto(nodes,node,index){
 const keys=uniq(treeBranch(nodes,node.id).flatMap(n=>n.keys)),rows=keys.map(k=>index.get(k)).filter(Boolean)
 const chosen=node.coverKey&&keys.includes(node.coverKey)?index.get(node.coverKey):null
 return chosen&&(haFoto(chosen.code)||safePhoto(chosen.photo))?chosen:rows.find(r=>haFoto(r.code)||safePhoto(r.photo))||rows[0]
}
function treeDownload(filename,payload){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
 a.href=url;a.download=filename.replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
async function treeHash(key){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}
async function treeRequest(key,method='GET',query='',body){
 if(!treeToken(key))throw Error('Codice archivio non valido.')
 const endpoint=supabase.supabaseUrl+'/rest/v1/catalogo_file_personali_220v'+query
 const headers={apikey:supabase.supabaseKey,Authorization:'Bearer '+supabase.supabaseKey,'X-Client-Info':'220v-file/'+key,Accept:'application/json'}
 if(body){headers['Content-Type']='application/json';headers.Prefer='return=representation'}
 const res=await fetch(endpoint,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'})
 if(!res.ok)throw Error('Connessione all’archivio non riuscita ('+res.status+').')
 return res.json()
}
function useFileArchive(active){
 const [doc,setDoc]=useState(EMPTY_TREE),[key,setKey]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[status,setStatus]=useState('')
 const lock=useRef(false),started=useRef(false)
 function adopt(k,row){
  const next=validateTree(row.documento)
  let persisted=true;try{localStorage.setItem(TREE_KEY,k)}catch{persisted=false}
  setKey(k);setDoc(next);setRevision(Number(row.revisione));setReady(true);return persisted
 }
 async function loadArchive(explicit,create=false){
  if(lock.current)return false;lock.current=true;setBusy(true);setStatus('')
  try{
   let k=explicit
   if(!k){try{k=localStorage.getItem(TREE_KEY)}catch{}}
   if(!treeToken(k)){if(!create)throw Error('Inserisci un codice archivio valido.');k=treeSecret();const id=await treeHash(k);const rows=await treeRequest(k,'POST','',{archivio_id:id,documento:EMPTY_TREE,revisione:1});if(!rows?.length)throw Error('Creazione archivio non riuscita.');setStatus(adopt(k,rows[0])?'Archivio online creato.':'Archivio online creato. Copia il codice: il browser non può conservarlo.');return true}
   const rows=await treeRequest(k,'GET','?select=documento,revisione&limit=1')
   if(!rows?.length)throw Error('Archivio non trovato. Controlla il codice di collegamento.')
   setStatus(adopt(k,rows[0])?'Archivio online sincronizzato.':'Archivio online sincronizzato. Copia il codice: il browser non può conservarlo.');return true
  }catch(e){setStatus(e.message||'Archivio non disponibile. Riprova.');return false}
  finally{lock.current=false;setBusy(false)}
 }
 useEffect(()=>{if(active&&!started.current){started.current=true;void loadArchive('',true)}},[active])
 async function save(next,message){
  if(lock.current||!ready||!treeToken(key))return false
  lock.current=true;setBusy(true);setStatus('')
  try{
   const checked=validateTree(next)
   const result=await treeRequest(key,'PATCH','?revisione=eq.'+revision,{documento:checked,revisione:revision+1})
   if(!result?.length)throw Error('Archivio modificato da un altro dispositivo. Premi SINCRONIZZA e riprova; non è stato sovrascritto.')
   setDoc(checked);setRevision(Number(result[0].revisione));setStatus(message||'Salvato online.');return true
  }catch(e){setStatus(e.message||'Salvataggio non riuscito. Riprova.');return false}
  finally{lock.current=false;setBusy(false)}
 }
 return {doc,key,ready,busy,status,save,refresh:()=>loadArchive(key,true),connect:k=>loadArchive(k,false)}
}
function PersonalFolderNote({node,archive}){
 const saved=node.note||''
 const [editing,setEditing]=useState(false),[value,setValue]=useState(saved),[notice,setNotice]=useState(''),[attempted,setAttempted]=useState(false)
 const dirty=value.trim()!==saved
 async function saveNote(){
  if(!archive.ready||archive.busy||!dirty)return
  setAttempted(true);setNotice('')
  let next;try{next=savePersonalNodeNote(archive.doc,node.id,value)}catch(e){setNotice(e.message);return}
  if(await archive.save(next,'NOTA SALVATA ONLINE.')){setEditing(false);setNotice('NOTA SALVATA');setAttempted(false)}
 }
 return <div className="rg-personal-note">
  <style>{'.rg-personal-note{background:#fff;border:1px solid #d5e0e3;border-radius:10px;padding:12px;margin:12px 0}.rg-personal-note-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.rg-personal-note-head strong{color:#21647d;font-size:16px}.rg-personal-note textarea{display:block;width:100%;min-height:110px;box-sizing:border-box;margin:10px 0;padding:10px;border:1px solid #afc0c6;border-radius:8px;background:#fff;color:#172d39;font:inherit;line-height:1.45;resize:vertical;text-transform:uppercase}.rg-personal-note-text{margin:8px 0 2px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45}.rg-personal-note-status{font-size:13px;font-weight:650;color:#21647d}'}</style>
  <div className="rg-personal-note-head"><strong>NOTE</strong>{!editing&&<button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={()=>{setValue(saved);setNotice('');setAttempted(false);setEditing(true)}}>{saved?'MODIFICA NOTA':'AGGIUNGI NOTA'}</button>}</div>
  {!editing&&saved&&<p className="rg-personal-note-text">{saved}</p>}
  {editing&&<><textarea aria-label={'NOTA '+node.name} placeholder="SCRIVI UNA NOTA..." maxLength={TREE_NOTE_LIMIT} value={value} disabled={archive.busy} onChange={e=>{setValue(e.target.value.toUpperCase().slice(0,TREE_NOTE_LIMIT));setNotice('');setAttempted(false)}}/><div className="rg-tools"><button type="button" className="rg-btn rg-green" disabled={!dirty||archive.busy||!archive.ready} onClick={saveNote}>{archive.busy?'SALVATAGGIO…':'SALVA NOTA'}</button><button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={()=>{setValue(saved);setEditing(false);setNotice('');setAttempted(false)}}>ANNULLA</button>{dirty&&<span className="rg-personal-note-status">NOTA DA SALVARE</span>}</div></>}
  {notice&&<p className="rg-personal-note-status" role="status">{notice}</p>}{attempted&&!notice&&archive.status&&<p className="rg-personal-note-status" role="status">{archive.status.toUpperCase()}</p>}{attempted&&archive.status?.includes('altro dispositivo')&&<button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={archive.refresh}>SINCRONIZZA</button>}
 </div>
}
function PersonalFolderCover({node,archive,index}){
 const [open,setOpen]=useState(false),[choice,setChoice]=useState(node.coverKey||''),[limit,setLimit]=useState(24),[notice,setNotice]=useState(''),[attempted,setAttempted]=useState(false)
 const options=useMemo(()=>{
  if(!open)return []
  const nodes=archive.doc.published,branch=treeBranch(nodes,node.id),seen=new Set(),out=[]
  for(const n of branch){
   const key=n.keys.find(k=>{const row=index.get(k);return k===n.coverKey&&row&&(haFoto(row.code)||safePhoto(row.photo))})||n.keys.find(k=>{const row=index.get(k);return row&&(haFoto(row.code)||safePhoto(row.photo))})
   if(key&&!seen.has(key)){seen.add(key);out.push({key,row:index.get(key),name:treePath(nodes,n.id).map(x=>x.name).join(' / ')})}
  }
  return out
 },[open,archive.doc.published,node.id,index])
 const validChoice=!choice||options.some(o=>o.key===choice)||choice===node.coverKey
 async function saveCover(){
  if(!archive.ready||archive.busy||!validChoice||choice===(node.coverKey||''))return
  setAttempted(true);setNotice('')
  let next;try{next=savePersonalNodeCover(archive.doc,node.id,choice)}catch(e){setNotice(e.message);return}
  if(await archive.save(next,'FOTO AMBIENTE SALVATA.')){setOpen(false);setAttempted(false);setNotice('FOTO AMBIENTE SALVATA')}
 }
 return <div className="rg-personal-cover"><style>{'.rg-personal-cover{margin:8px 0}.rg-personal-cover-select{background:#fff;border:1px solid #cbd6da;border-radius:10px;padding:12px;margin:8px 0}.rg-personal-cover-select h3{margin:0 0 8px;color:#21647d}.rg-personal-cover-select .rg-tile-photo{height:clamp(85px,12vw,150px)}.rg-personal-cover-select .rg-tile-name{font-size:clamp(11px,1.4vw,16px)}.rg-personal-cover-select .rg-cover-chosen{outline:2px solid #24846b;background:#e8f5ef}'}</style>
 <div className="rg-tools"><button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={()=>{setOpen(v=>!v);setChoice(node.coverKey||'');setLimit(24);setNotice('');setAttempted(false)}}>{open?'CHIUDI SCELTA FOTO':'SCEGLI FOTO AMBIENTE'}</button>{notice&&!open&&<span className="rg-muted" role="status">{notice}</span>}</div>
 {open&&<div className="rg-personal-cover-select"><h3>SCEGLI LA FOTO DI UN CARRELLO</h3>{!options.length&&<p className="rg-muted">NON CI SONO ANCORA FOTO DISPONIBILI NEI CARRELLI.</p>}<div className="rg-tiles">{options.slice(0,limit).map(o=><button type="button" key={o.key} className={'rg-tile'+(choice===o.key?' rg-cover-chosen':'')} aria-pressed={choice===o.key} aria-label={'SCEGLI FOTO '+o.name} disabled={archive.busy} onClick={()=>{setChoice(o.key);setNotice('')}}><div className="rg-tile-photo"><ProductPhoto row={o.row} size={120}/></div><div className="rg-tile-name">{o.name.split(' / ').slice(-2).join(' / ')}{choice===o.key?<span aria-hidden="true">✓</span>:null}</div></button>)}</div>{options.length>limit&&<button type="button" className="rg-btn rg-light" onClick={()=>setLimit(n=>n+24)}>ALTRE FOTO</button>}<div className="rg-tools"><button type="button" className="rg-btn rg-green" disabled={archive.busy||!validChoice||choice===(node.coverKey||'')} onClick={saveCover}>{archive.busy?'SALVATAGGIO…':'SALVA FOTO AMBIENTE'}</button>{(choice||node.coverKey)&&<button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={()=>setChoice('')}>FOTO AUTOMATICA</button>}<button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={()=>{setOpen(false);setNotice('');setAttempted(false)}}>ANNULLA</button></div>{notice&&<p className="rg-msg" role="status">{notice}</p>}{attempted&&!notice&&archive.status&&<p className="rg-msg" role="status">{archive.status.toUpperCase()}</p>}{attempted&&archive.status?.includes('altro dispositivo')&&<button type="button" className="rg-btn rg-light" disabled={archive.busy} onClick={archive.refresh}>SINCRONIZZA</button>}</div>}
 </div>
}
function FileCatalogEditor({archive,nodeId,onNavigate,carts,index,onPickMaterials,loading}){
 const {doc,key,ready,busy,status,save,refresh,connect}=archive
 const nodes=doc.draft,node=nodes.find(n=>n.id===nodeId),children=treeChildren(nodes,node?.id||null),path=treePath(nodes,node?.id)
 const [newName,setNewName]=useState(''),[cartOpen,setCartOpen]=useState(false),[cartSearch,setCartSearch]=useState(''),[cartSource,setCartSource]=useState('catalogo'),[cartPicked,setCartPicked]=useState([]),[cartLimit,setCartLimit]=useState(30),[itemsLimit,setItemsLimit]=useState(40),[connectCode,setConnectCode]=useState(''),[moveTo,setMoveTo]=useState(''),[notice,setNotice]=useState('')
 const input=useRef(null)
 useEffect(()=>{setNewName('');setCartOpen(false);setCartPicked([]);setItemsLimit(40);setMoveTo('');setNotice('')},[nodeId])
 const branchIds=new Set(node?treeBranch(nodes,node.id).map(n=>n.id):[])
 const cartsFound=carts.filter(c=>(cartSource==='all'||c.source===cartSource)&&norm(c.name+' '+c.origin).includes(norm(cartSearch))),rows=node?.keys.map(k=>index.get(k)).filter(Boolean)||[]
 const changed=JSON.stringify(doc.draft)!==JSON.stringify(doc.published)
 const commit=(draft,msg)=>save({...doc,draft},msg)
 async function create(){
  const title=text(newName).toUpperCase()
  if(!title)return
  if(children.some(n=>norm(n.name)===norm(title))){setNotice('Esiste già una cartella con questo nome.');return}
  const n={id:treeId(),parent:node?.id||null,name:title,keys:[]}
  if(await commit([...nodes,n],node?'Cartella creata.':'File creato.'))onNavigate(n.id)
 }
 async function rename(){
  const value=prompt('NUOVO NOME',node.name);if(value===null||!text(value))return
  const label=text(value).toUpperCase().slice(0,150)
  if(nodes.some(n=>n.id!==node.id&&n.parent===node.parent&&norm(n.name)===norm(label))){setNotice('Nome già utilizzato.');return}
  await commit(nodes.map(n=>n.id===node.id?{...n,name:label}:n),'Nome aggiornato.')
 }
 async function remove(){
  if(!confirm('Eliminare '+node.name+' e le sue sottocartelle solo dalla bozza? Il catalogo originale e la versione pubblicata restano intatti.'))return
  if(await commit(nodes.filter(n=>!branchIds.has(n.id)),'Cartella eliminata dalla bozza.'))onNavigate(node.parent)
 }
 async function duplicate(){
  const siblings=nodes.filter(n=>n.parent===node.parent),base=node.name.slice(0,132);let title=base+' - COPIA',i=2
  while(siblings.some(n=>norm(n.name)===norm(title)))title=base+' - COPIA '+i++
  const copy=treeCopy(nodes,node.id,node.parent,title)
  if(await commit([...nodes,...copy],'Cartella e sottocartelle duplicate.'))onNavigate(copy[0].id)
 }
 async function move(){
  if(!moveTo)return
  const dest=moveTo==='root'?null:moveTo
  if(dest===node.parent||branchIds.has(dest))return
  if(nodes.some(n=>n.parent===dest&&norm(n.name)===norm(node.name))){setNotice('La cartella di destinazione contiene già questo nome.');return}
  if(await commit(nodes.map(n=>n.id===node.id?{...n,parent:dest}:n),'Cartella spostata.'))setMoveTo('')
 }
 async function importCarts(){
  const chosen=carts.filter(c=>cartPicked.includes(c.id)),next=[...nodes],used=new Set(children.map(c=>norm(c.name)))
  if(!node||!chosen.length)return
  for(const c of chosen){
   const base=c.name.slice(0,125);let title=base,i=2
   while(used.has(norm(title)))title=base+' ('+(i++)+')'
   used.add(norm(title));next.push({id:treeId(),parent:node.id,name:title,keys:[...c.keys],sourceCartId:c.id})
  }
  if(await commit(next,chosen.length+' carrelli importati come sottocartelle.')){setCartPicked([]);setCartOpen(false)}
 }
 async function publish(){
  if(!changed)return
  await save({...doc,published:doc.draft.map(n=>({...n,keys:[...n.keys]}))},'Catalogo operativo aggiornato.')
 }
 async function restore(ev){
  const file=ev.target.files?.[0];ev.target.value='';if(!file)return
  try{
   if(file.size>10000000)throw Error('File troppo grande.')
   const raw=JSON.parse(await file.text())
   if(raw?.format!=='220v-file-v1')throw Error('Formato non compatibile.')
   const incoming=validateTreeNodes(raw.nodes),roots=incoming.filter(n=>n.parent===null)
   if(!roots.length)throw Error('Nessun file trovato.')
   const added=[]
   for(const root of roots){let title=root.name,i=2;while([...nodes,...added].some(n=>n.parent===null&&norm(n.name)===norm(title)))title=root.name.slice(0,130)+' ('+(i++)+')';added.push(...treeCopy(incoming,root.id,null,title))}
   if(await commit([...nodes,...added],'File importato nella bozza.'))onNavigate(null)
  }catch(e){setNotice(e.message)}
 }
 async function recoverOld(){
  try{
   const old=readPersonalCatalog(),added=[],lookup=new Map(carts.map(c=>[c.id,c]))
   for(const e of old.envs){let rootName=e.name,i=2;while([...nodes,...added].some(n=>n.parent===null&&norm(n.name)===norm(rootName)))rootName=e.name.slice(0,130)+' ('+(i++)+')';const id=treeId();added.push({id,parent:null,name:rootName,keys:[]});for(const c of e.carts){const original=lookup.get(c.id);added.push({id:treeId(),parent:id,name:c.name||original?.name||'CARRELLO DA RECUPERARE',keys:original?.keys||[],sourceCartId:c.id})}}
   if(!added.length){setNotice('Nessun ambiente del vecchio catalogo modificabile in questo browser.');return}
   if(!confirm('Copiare gli ambienti della versione precedente in nuovi file, senza sostituire quelli esistenti?'))return
   if(await commit([...nodes,...added],'Ambienti precedenti copiati.'))onNavigate(null)
  }catch(e){setNotice(e.message)}
 }
 const root=path[0]
 return <section className="rg-panel tf-editor">
  <style>{'.tf-editor{margin:12px 0}.tf-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.tf-title h3{margin:0}.tf-bread{display:flex;flex-wrap:wrap;gap:5px;margin:12px 0}.tf-bread button{max-width:100%;overflow-wrap:anywhere}.tf-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}.tf-line input[type="text"],.tf-line input[type="search"],.tf-line select{flex:1;min-width:160px}.tf-folders{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.tf-folder{display:flex;align-items:center;gap:10px;border:1px solid #cbd6da;border-radius:10px;background:#fff;padding:14px;text-align:left;color:#21647d;font-weight:700;font-size:16px;min-width:0;cursor:pointer}.tf-folder span{flex:1;min-width:0;overflow-wrap:anywhere}.tf-folder small{font-size:12px;color:#627980}.tf-folder i{font-style:normal;font-size:25px}.tf-separator{border-top:1px solid #e0e9ed;margin:16px 0 8px;padding-top:12px}.tf-cart-row,.tf-item-row{display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid #e3eaed}.tf-cart-row input{width:24px;height:24px;flex-shrink:0}.tf-row-name{flex:1;min-width:0;overflow-wrap:anywhere}.tf-row-name small{display:block;color:#627980}.tf-item-row button{flex-shrink:0}.tf-caption{color:#627980;font-size:13px}.tf-editor button:disabled{opacity:.5}.tf-actions{display:flex;gap:6px;flex-wrap:wrap}.tf-actions select{max-width:100%;min-height:42px}@media(max-width:670px){.tf-folders{grid-template-columns:1fr}.tf-title .rg-btn{font-size:13px}.tf-folder{font-size:14px}}'}</style>
  <div className="tf-title"><h3>ARCHIVIO FILE MATERIALI</h3><button type="button" className="rg-btn rg-green" disabled={!ready||busy||!changed} onClick={publish}>AGGIORNA CATALOGO</button></div>
  <p className="tf-caption">{!ready?'CONNESSIONE ARCHIVIO ONLINE':busy?'SALVATAGGIO IN CORSO…':changed?'BOZZA MODIFICATA · DA PUBBLICARE':'CATALOGO AGGIORNATO'} · {doc.draft.filter(n=>n.parent===null).length} FILE</p>
  {status&&<p className="rg-msg" role="status">{status}</p>}{notice&&<p className="rg-msg" role="status">{notice}</p>}
  {ready&&<><nav className="tf-bread"><button type="button" className="rg-chip" onClick={()=>onNavigate(null)}>TUTTI I FILE</button>{path.map(n=><button type="button" key={n.id} className={'rg-chip'+(n.id===node?.id?' rg-active':'')} onClick={()=>onNavigate(n.id)}>{n.name}</button>)}</nav>
  <div className="tf-line"><input type="text" value={newName} aria-label={node?'Nome nuova cartella':'Nome nuovo file'} maxLength={150} placeholder={node?'NOME NUOVA CARTELLA':'NOME NUOVO FILE'} onChange={e=>setNewName(e.target.value.toUpperCase())}/><button type="button" className="rg-btn rg-primary" disabled={busy||!text(newName)} onClick={create}>{node?'CREA CARTELLA':'CREA FILE'}</button></div>
  {node&&<div className="tf-actions"><button type="button" className="rg-btn rg-primary" disabled={busy} onClick={()=>onPickMaterials(node.id)}>AGGIUNGI MATERIALI</button><button type="button" className="rg-btn rg-primary" disabled={busy} onClick={()=>setCartOpen(v=>!v)}>{cartOpen?'CHIUDI ELENCO CARRELLI':'IMPORTA CARRELLI'}</button><button type="button" className="rg-btn rg-light" disabled={busy} onClick={rename}>RINOMINA</button><button type="button" className="rg-btn rg-light" disabled={busy} onClick={duplicate}>DUPLICA</button><select aria-label="Destinazione spostamento" value={moveTo} onChange={e=>setMoveTo(e.target.value)}><option value="">SPOSTA IN...</option>{node.parent!==null&&<option value="root">TUTTI I FILE</option>}{nodes.filter(n=>!branchIds.has(n.id)&&n.id!==node.parent).map(n=><option key={n.id} value={n.id}>{treePath(nodes,n.id).map(p=>p.name).join(' / ')}</option>)}</select>{moveTo&&<button type="button" className="rg-chip" disabled={busy} onClick={move}>SPOSTA</button>}<button type="button" className="rg-btn rg-light" disabled={busy} onClick={remove}>ELIMINA</button></div>}
  {node&&cartOpen&&<div className="tf-separator"><div className="tf-line"><input type="search" aria-label="Cerca carrelli da importare" value={cartSearch} placeholder="CERCA CARRELLO O AMBIENTE" onChange={e=>{setCartSearch(e.target.value.toUpperCase());setCartLimit(30)}}/><select aria-label="Fonte carrelli" value={cartSource} onChange={e=>{setCartSource(e.target.value);setCartLimit(30)}}><option value="catalogo">CATALOGO ORIGINALE</option><option value="sonepar">CARRELLI SONEPAR</option><option value="all">TUTTI I CARRELLI</option></select></div><div className="tf-line"><strong>{cartsFound.length} CARRELLI</strong><button type="button" className="rg-chip" onClick={()=>setCartPicked(p=>uniq([...p,...cartsFound.slice(0,cartLimit).map(c=>c.id)]))}>SPUNTA VISIBILI</button><button type="button" className="rg-btn rg-green" disabled={busy||loading||!cartPicked.length} onClick={importCarts}>IMPORTA ({cartPicked.length})</button></div>{cartsFound.slice(0,cartLimit).map(c=><label key={c.id} className="tf-cart-row"><input type="checkbox" checked={cartPicked.includes(c.id)} onChange={()=>setCartPicked(p=>p.includes(c.id)?p.filter(k=>k!==c.id):[...p,c.id])}/>{index.get(c.keys[0])&&<ProductPhoto row={index.get(c.keys[0])} size={48}/>}<span className="tf-row-name"><b>{c.name}</b><small>{c.origin} · {c.keys.length} ARTICOLI</small></span></label>)}{cartsFound.length>cartLimit&&<button type="button" className="rg-btn rg-light" onClick={()=>setCartLimit(n=>n+30)}>MOSTRA ALTRI</button>}</div>}
  <div className="tf-folders">{children.map(n=><button type="button" className="tf-folder" key={n.id} onClick={()=>onNavigate(n.id)}><i aria-hidden="true">{node?'📁':'📄'}</i><span>{n.name}<small> · {treeChildren(nodes,n.id).length} CARTELLE · {n.keys.length} MATERIALI</small></span>›</button>)}</div>
  {!children.length&&!node&&<p className="rg-muted">Crea il tuo primo file. Ogni file può contenere tutte le cartelle che vuoi.</p>}
  {node&&<div className="tf-separator"><h3>MATERIALI NELLA CARTELLA ({node.keys.length})</h3>{!node.keys.length&&<p className="rg-muted">Nessun materiale diretto. Puoi creare sottocartelle o aggiungere materiali.</p>}{node.keys.length>rows.length&&<p className="rg-muted">{node.keys.length-rows.length} riferimenti non ancora caricati o non disponibili. Sono conservati.</p>}{rows.slice(0,itemsLimit).map(r=><div key={r.key} className="tf-item-row"><ProductPhoto row={r} size={52}/><span className="tf-row-name"><b>{r.code}</b><small>{r.description}</small></span><button type="button" className="rg-chip" disabled={busy} onClick={()=>commit(nodes.map(n=>n.id===node.id?{...n,keys:n.keys.filter(k=>k!==r.key)}:n),'Materiale rimosso dalla bozza.')}>RIMUOVI</button></div>)}{rows.length>itemsLimit&&<button type="button" className="rg-btn rg-light" onClick={()=>setItemsLimit(n=>n+40)}>MOSTRA ALTRI MATERIALI</button>}</div>}
  <div className="tf-actions tf-separator">{root&&<button type="button" className="rg-btn rg-light" onClick={()=>treeDownload(root.name,{format:'220v-file-v1',nodes:treeBranch(nodes,root.id)})}>ESPORTA FILE</button>}<button type="button" className="rg-btn rg-light" onClick={()=>treeDownload('Archivio_file_220V',{format:'220v-file-v1',nodes})}>ESPORTA TUTTI I FILE</button><button type="button" className="rg-btn rg-light" disabled={busy} onClick={()=>input.current?.click()}>IMPORTA FILE</button><input ref={input} type="file" accept=".json,application/json" hidden onChange={restore}/></div></>}
  <details className="rg-config"><summary>SINCRONIZZA E COLLEGA UN ALTRO DISPOSITIVO</summary><p className="tf-caption">Usa lo stesso codice privato per ritrovare online i file da un altro dispositivo. Conserva il codice: dà accesso al tuo archivio.</p><div className="tf-line"><button type="button" className="rg-btn rg-light" disabled={busy} onClick={refresh}>SINCRONIZZA</button>{key&&<button type="button" className="rg-btn rg-light" onClick={async()=>{try{await navigator.clipboard.writeText(key);setNotice('Codice copiato. Conservalo in un posto sicuro.')}catch{prompt('CODICE PRIVATO ARCHIVIO',key)}}}>COPIA CODICE ARCHIVIO</button>}</div><div className="tf-line"><input type="password" aria-label="Codice archivio esistente" placeholder="INCOLLA CODICE ARCHIVIO" value={connectCode} onChange={e=>setConnectCode(e.target.value.trim())}/><button type="button" className="rg-btn rg-primary" disabled={busy||!treeToken(connectCode)} onClick={async()=>{if(ready&&doc.draft.length&&!confirm('Collegare un altro archivio? Il tuo archivio attuale rimane online: conserva il suo codice per ritrovarlo.'))return;if(await connect(connectCode)){setConnectCode('');onNavigate(null)}}}>COLLEGA ARCHIVIO</button></div>{ready&&<button type="button" className="rg-btn rg-light" disabled={busy||loading} onClick={recoverOld}>RECUPERA IL PRECEDENTE CATALOGO MODIFICABILE</button>}</details>
 </section>
}


/* Fast organization workflow over the originals. Only personal archive nodes are written. */
const CART_BUILDER_KEY='220v.cartBuilder.v1.'
const blankCartSession=()=>({target:'',edits:[]})
function readCartSession(access){
 if(!access)return blankCartSession()
 try{
  const raw=JSON.parse(localStorage.getItem(CART_BUILDER_KEY+access.slice(0,20))||'null')
  if(!raw||!Array.isArray(raw.edits))return blankCartSession()
  return {target:text(raw.target),edits:raw.edits.slice(0,2000).filter(e=>e&&text(e.id)).map(e=>({
   id:text(e.id),name:typeof e.name==='string'?e.name.slice(0,150):null,picked:!!e.picked,
   excluded:uniq(Array.isArray(e.excluded)?e.excluded.filter(k=>typeof k==='string'&&k.length<=250):[]),
   keys:uniq(Array.isArray(e.keys)?e.keys.filter(k=>typeof k==='string'&&k.length<=250):[])
  }))}
 }catch{return blankCartSession()}
}
function PersonalCartBuilder({archive,carts,index,loading,initialGroup,onExit,onCatalog,onEditor}){
 const {doc,key,ready,busy,status,save,refresh}=archive,nodes=doc.draft
 const [session,setSession]=useState(()=>readCartSession(key)),[envName,setEnvName]=useState(''),[group,setGroup]=useState(initialGroup||''),[cartId,setCartId]=useState(''),[selectedOpen,setSelectedOpen]=useState(false),[search,setSearch]=useState(''),[limit,setLimit]=useState(48),[showMoved,setShowMoved]=useState(false),[notice,setNotice]=useState(''),[savedWarning,setSavedWarning]=useState(''),[productSearch,setProductSearch]=useState(''),[productLimit,setProductLimit]=useState(50),[productOnly,setProductOnly]=useState(false),[productFiltersOpen,setProductFiltersOpen]=useState(false),[productFilters,setProductFilters]=useState({}),[showExcluded,setShowExcluded]=useState(false)
 const sessionRef=useRef(session)
 useEffect(()=>{const next=readCartSession(key);sessionRef.current=next;setSession(next);setSavedWarning('')},[key])
 function change(update){
  const next=update(sessionRef.current);sessionRef.current=next;setSession(next)
  if(key){try{localStorage.setItem(CART_BUILDER_KEY+key.slice(0,20),JSON.stringify(next));setSavedWarning('')}catch{setSavedWarning('Le selezioni non ancora spostate non possono essere salvate in questo browser. Spostale prima di chiudere.')}}return next
 }
 const availableCarts=useMemo(()=>carts.filter(c=>c.source==='catalogo'),[carts])
 const lookup=useMemo(()=>new Map(availableCarts.map(c=>[c.id,c])),[availableCarts])
 const groupMap=useMemo(()=>{const map=new Map();for(const c of availableCarts){if(!map.has(c.origin))map.set(c.origin,[]);map.get(c.origin).push(c)}return map},[availableCarts])
 const moved=useMemo(()=>new Set(nodes.map(n=>n.sourceCartId).filter(Boolean)),[nodes])
 const target=nodes.find(n=>n.id===session.target)
 const branch=target?treeBranch(nodes,target.id):[]
 const inserted=branch.filter(n=>n.id!==target?.id&&n.sourceCartId)
 const materialCount=new Set(branch.flatMap(n=>n.keys)).size
 const edits=new Map(session.edits.map(e=>[e.id,e]))
 const queue=session.edits.filter(e=>e.picked&&!moved.has(e.id))
 const queuedMaterials=new Set(queue.flatMap(e=>e.keys)).size
 const queuedExcluded=queue.reduce((n,e)=>n+e.excluded.length,0)
 const cart=lookup.get(cartId),edit=cart?edits.get(cart.id):null
 const excluded=new Set(edit?.excluded||[])
 const kept=cart?cart.keys.filter(k=>!excluded.has(k)):[]
 const rows=kept.map(k=>index.get(k)).filter(Boolean)
 const searched=rows.filter(r=>(!productOnly||r.purchase==='yes')&&matchQuery(r,productSearch))
 const technicalFields=fieldsFor(searched,true)
 const visible=searched.filter(r=>Object.entries(productFilters).every(([k,v])=>!v||!technicalFields.includes(k)||rowMatch(r,k,{value:v,exact:true})))
 const removedKeys=cart?cart.keys.filter(k=>excluded.has(k)):[]
 const filteredCarts=availableCarts.filter(c=>(showMoved||!moved.has(c.id))&&(!group||c.origin===group)&&(!text(search)||norm(c.name+' '+c.origin).includes(norm(search))))
 const showGroups=!group&&!text(search)
 const changed=JSON.stringify(doc.draft)!==JSON.stringify(doc.published)
 function setTarget(id){change(s=>({...s,target:id}));setNotice('')}
 function patchEdit(id,update){
  change(s=>{
   const old=s.edits.find(e=>e.id===id)||{id,name:null,picked:false,excluded:[],keys:[]}
   const updated=typeof update==='function'?update(old):{...old,...update}
   return {...s,edits:[...s.edits.filter(e=>e.id!==id),updated]}
  })
 }
 async function createEnv(){
  const name=text(envName).toUpperCase();if(!name||!ready||busy)return
  const existing=nodes.find(n=>n.parent===null&&norm(n.name)===norm(name))
  if(existing){setTarget(existing.id);setEnvName('');setNotice('Ambiente già esistente: selezionato.');return}
  const id=treeId(),next=[...nodes,{id,parent:null,name,keys:[]}]
  if(await save({...doc,draft:next},'Ambiente creato e salvato online.')){setTarget(id);setEnvName('');setNotice('')}
 }
 function openGroup(name){setGroup(name);setSearch('');setLimit(48);setCartId('');setSelectedOpen(false)}
 function openCart(c){
  setCartId(c.id);setGroup(c.origin);setSelectedOpen(false);setProductSearch('');setProductLimit(50);setProductOnly(false);setProductFiltersOpen(false);setProductFilters({});setShowExcluded(false);setNotice('')
 }
 function backFromCart(){setCartId('');setNotice('')}
 function setExclusions(keys,remove){
  if(!cart||moved.has(cart.id))return
  patchEdit(cart.id,old=>{
   const next=new Set(old.excluded)
   for(const k of keys){if(remove)next.add(k);else next.delete(k)}
   const remaining=cart.keys.filter(k=>!next.has(k))
   return {...old,excluded:[...next],keys:old.picked?remaining:old.keys,picked:old.picked&&remaining.length>0}
  })
 }
 function selectCart(){
  if(!cart||!target||!kept.length||loading||moved.has(cart.id))return
  if(edit?.picked){patchEdit(cart.id,{picked:false});setNotice('Carrello deselezionato. Le esclusioni restano salvate.');return}
  patchEdit(cart.id,old=>({...old,name:text(old.name)||cart.name,picked:true,keys:kept}))
  setNotice('Carrello selezionato. Apri SELEZIONATI per spostarlo o continua a scegliere altri carrelli.')
 }
 async function moveSelected(){
  if(!ready||busy||loading||!target||!queue.length)return
  if(queue.some(e=>!lookup.has(e.id)||!e.keys.length)){setNotice('Un carrello selezionato non è più disponibile. Rimuovilo dalla selezione o aggiorna l’archivio.');return}
  const used=new Set(treeChildren(nodes,target.id).map(n=>norm(n.name))),next=[...nodes]
  for(const e of queue){
   const original=lookup.get(e.id),base=(text(e.name)||original.name).slice(0,132);let title=base,i=2
   while(used.has(norm(title)))title=base+' ('+(i++)+')'
   used.add(norm(title));next.push({id:treeId(),parent:target.id,name:title,keys:uniq(e.keys),sourceCartId:e.id})
  }
  const done=new Set(queue.map(e=>e.id))
  if(await save({...doc,draft:next},queue.length+' carrelli spostati in '+target.name+'. Premi AGGIORNA CATALOGO quando hai finito.')){
   change(s=>({...s,edits:s.edits.filter(e=>!done.has(e.id))}));setSelectedOpen(false);setCartId('');setNotice('')
  }
 }
 async function publish(){
  if(!changed||busy)return
  await save({...doc,published:nodes.map(n=>({...n,keys:[...n.keys]}))},'Catalogo personalizzato aggiornato.')
 }
 function tile(name,keys,count,fn,cardId,subtitle='',selected=false,isMoved=false){
  const r=keys.map(k=>index.get(k)).find(r=>r&&(haFoto(r.code)||safePhoto(r.photo)))||index.get(keys[0])
  return <button type="button" className={'rg-tile cb-tile'+(selected?' cb-selected':'')+(isMoved?' cb-moved':'')} key={cardId} onClick={fn}>
   <div className="rg-tile-photo">{r?<ProductPhoto key={r.code} row={r} size={168}/>:<span className="rg-tile-placeholder">FOTO NON DISPONIBILE</span>}</div>
   <div className="rg-tile-name"><div className="cb-text"><strong>{name}</strong>{subtitle&&<small>{subtitle}</small>}<small>{count}{selected?' · SELEZIONATO ✓':''}{isMoved?' · GIÀ SPOSTATO':''}</small></div><span aria-hidden="true">›</span></div>
  </button>
 }
 const destinations=nodes.map(n=>({id:n.id,path:treePath(nodes,n.id).map(x=>x.name).join(' / ')})).sort((a,b)=>cmp.compare(a.path,b.path))
 return <section className="rg-work-browser cb-shell">
  <style>{'.cb-shell{margin:10px 0}.cb-card{background:white;border:1px solid #cbd6da;border-radius:12px;padding:13px;margin:10px 0;box-shadow:0 2px 6px #17323f0a}.cb-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}.cb-title h3{margin:0;color:#21647d;font-size:clamp(16px,2vw,22px)}.cb-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.cb-controls input[type="text"],.cb-controls input[type="search"],.cb-controls select{flex:1;min-width:170px}.cb-counts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:12px 0}.cb-count{background:#edf5f6;border:1px solid #d5e0e3;padding:10px;border-radius:8px;min-width:0}.cb-count b{display:block;color:#21647d;font-size:clamp(22px,3vw,30px);line-height:1.2}.cb-count small{font-size:clamp(10px,1.3vw,13px);font-weight:700;color:#354b55;overflow-wrap:anywhere}.cb-text{min-width:0;flex:1}.cb-text strong{display:block;font:inherit}.cb-text small{display:block;font-size:12px;font-weight:600;color:#627980;margin-top:5px}.cb-tile.cb-selected{border:2px solid #27856b;background:#e8f5ef}.cb-tile.cb-moved{opacity:.7}.cb-row{display:flex;align-items:center;border-bottom:1px solid #e4ebed;gap:10px;padding:10px 0}.cb-row .cb-text{overflow-wrap:anywhere}.cb-row .rg-btn,.cb-row .rg-chip{flex-shrink:0}.cb-row img{object-fit:contain}.cb-excluded{background:#f8f2f1;padding:8px;border-radius:8px}.cb-queue{border-bottom:1px solid #e5e9ec;padding:12px 0}.cb-queue strong{color:#21647d}.cb-queue small{display:block;color:#627980}.cb-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.cb-summary{position:sticky;bottom:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1px solid #cbd6da;box-shadow:0 -4px 12px #17323f16;border-radius:10px;padding:9px;margin:12px 0}.cb-summary .rg-btn{flex-shrink:0}.cb-hint{font-size:13px;color:#627980;margin:5px 0}.cb-filter-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.cb-filter-grid label{display:block}.cb-filter-grid select{width:100%}.cb-source{font-weight:750;color:#21647d}.cb-row .rg-photo{width:64px!important;height:64px!important}.cb-row .rg-btn{font-size:13px}.cb-progress{color:#1d6c56;font-weight:700}.cb-shell button:disabled{opacity:.5}@media(max-width:650px){.cb-counts{grid-template-columns:repeat(2,minmax(0,1fr))}.cb-count{padding:7px}.cb-row{gap:7px}.cb-row .rg-photo{width:52px!important;height:52px!important}.cb-row .rg-btn{font-size:11px;padding:7px}.cb-filter-grid{grid-template-columns:1fr}.cb-summary{flex-wrap:wrap}.cb-summary .rg-btn{flex:1}.cb-title .rg-btn{font-size:12px}}'}</style>
  <div className="cb-card">
   <div className="cb-title"><h3>CREAZIONE AMBIENTE PERSONALIZZATO</h3><button type="button" className="rg-btn rg-light" onClick={onExit}>TORNA AI CARRELLI ORIGINALI</button></div>
   {!ready?<><p className="rg-muted">{status||'CARICAMENTO ARCHIVIO ONLINE…'}</p><div className="cb-actions"><button type="button" className="rg-btn rg-light" disabled={busy} onClick={refresh}>RIPROVA</button><button type="button" className="rg-btn rg-light" onClick={onEditor}>GESTIONE ARCHIVIO ONLINE</button></div></>:<>
    <div className="cb-controls"><input type="text" aria-label="Nome nuovo ambiente personalizzato" placeholder="NOME NUOVO AMBIENTE" maxLength={150} value={envName} onChange={e=>setEnvName(e.target.value.toUpperCase())}/><button type="button" className="rg-btn rg-primary" disabled={busy||!text(envName)} onClick={createEnv}>CREA AMBIENTE</button></div>
    {destinations.length>0&&<div className="cb-controls"><label htmlFor="cb-destination"><b>AMBIENTE DI DESTINAZIONE</b></label><select id="cb-destination" aria-label="Ambiente di destinazione" disabled={busy} value={target?.id||''} onChange={e=>setTarget(e.target.value)}><option value="">SCEGLI AMBIENTE O CARTELLA</option>{destinations.map(n=><option key={n.id} value={n.id}>{n.path}</option>)}</select></div>}
    {target&&<><div className="cb-counts"><div className="cb-count"><b>{inserted.length}</b><small>CARRELLI INSERITI</small></div><div className="cb-count"><b>{materialCount}</b><small>MATERIALI DISTINTI INSERITI</small></div><div className="cb-count"><b>{queue.length}</b><small>CARRELLI SELEZIONATI</small></div><div className="cb-count"><b>{queuedMaterials}</b><small>MATERIALI DISTINTI DA SPOSTARE</small></div></div><div className="cb-actions"><button type="button" className={'rg-btn '+(selectedOpen?'rg-primary':'rg-green')} onClick={()=>{setSelectedOpen(v=>!v);setCartId('');setNotice('')}}>SELEZIONATI ({queue.length})</button><button type="button" className="rg-btn rg-light" disabled={busy||!changed} onClick={publish}>AGGIORNA CATALOGO</button><button type="button" className="rg-btn rg-light" onClick={onCatalog}>VEDI CATALOGO PERSONALIZZATO</button></div></>}
    {!target&&<p className="cb-hint">Crea o scegli un ambiente prima di selezionare i carrelli.</p>}
    {busy&&<p className="rg-muted" role="status">SALVATAGGIO IN CORSO…</p>}{status&&<p className="cb-progress" role="status">{status}</p>}{status?.includes("altro dispositivo")&&<button type="button" className="rg-btn rg-light" disabled={busy} onClick={refresh}>SINCRONIZZA</button>}{notice&&<p className="rg-msg" role="status">{notice}</p>}{savedWarning&&<p className="rg-msg" role="status">{savedWarning}</p>}
   </>}
  </div>
  {ready&&target&&selectedOpen&&<div className="cb-card">
   <div className="cb-title"><h3>CARRELLI SELEZIONATI ({queue.length})</h3><button type="button" className="rg-btn rg-light" onClick={()=>setSelectedOpen(false)}>CONTINUA A SCEGLIERE</button></div>
   {queue.length===0?<p className="rg-muted">Non hai ancora selezionato carrelli.</p>:<><p className="cb-hint">{queuedMaterials} materiali da spostare · {queuedExcluded} esclusi dalle copie. Destinazione: <b>{treePath(nodes,target.id).map(n=>n.name).join(' / ')}</b></p>
    {queue.map(e=>{const c=lookup.get(e.id);return <div className="cb-queue" key={e.id}><div className="cb-row"><div className="cb-text"><strong>{text(e.name)||c?.name||'CARRELLO NON DISPONIBILE'}</strong><small>{c?.origin||'Aggiorna l’archivio'} · {e.keys.length} MATERIALI · {e.excluded.length} ESCLUSI</small></div><button type="button" className="rg-btn rg-light" disabled={!c} onClick={()=>openCart(c)}>VEDI / MODIFICA</button><button type="button" className="rg-chip" disabled={busy} onClick={()=>patchEdit(e.id,{picked:false})}>TOGLI</button></div></div>})}
    <div className="cb-summary"><strong>{queue.length} CARRELLI → {target.name}</strong><button type="button" className="rg-btn rg-green" disabled={busy||loading||queue.some(e=>!lookup.has(e.id)||!e.keys.length)} onClick={moveSelected}>SPOSTA ({queue.length})</button></div></>}
   </div>}
  {ready&&target&&!selectedOpen&&cart&&<div className="cb-card">
   <div className="cb-title"><h3>{cart.name}</h3><button type="button" className="rg-btn rg-light" onClick={backFromCart}>INDIETRO AI CARRELLI</button></div>
   <p className="cb-source">{cart.origin} · {kept.length} MATERIALI DA CONSERVARE · {removedKeys.length} ESCLUSI</p>
   <div className="cb-controls"><input type="text" aria-label="Nome carrello personalizzato" placeholder="NOME CARRELLO PERSONALIZZATO" maxLength={150} value={edit?.name??cart.name} disabled={moved.has(cart.id)} onChange={e=>patchEdit(cart.id,{name:e.target.value})}/><button type="button" className="rg-btn rg-green" disabled={loading||busy||!kept.length||moved.has(cart.id)} onClick={selectCart}>{moved.has(cart.id)?'GIÀ SPOSTATO':edit?.picked?'✓ SELEZIONATO – TOGLI':'SELEZIONA CARRELLO'}</button></div>
   <p className="cb-hint">Escludi gli articoli che non vuoi nella tua copia. I materiali del carrello originale non vengono cancellati.</p>
   <div className="cb-controls"><input type="search" aria-label="Cerca materiali nel carrello" placeholder="CERCA CODICE, MATERIALE O MARCA" value={productSearch} onChange={e=>{setProductSearch(e.target.value);setProductFilters({});setProductLimit(50)}}/><button type="button" className="rg-btn rg-light" onClick={()=>setProductFiltersOpen(v=>!v)}>{productFiltersOpen?'CHIUDI FILTRI':'FILTRI'}</button></div>
   <div className="cb-actions"><label className="rg-check"><input type="checkbox" checked={productOnly} onChange={e=>{setProductOnly(e.target.checked);setProductFilters({})}}/> SOLO ACQUISTATI</label>{removedKeys.length>0&&<button type="button" className="rg-chip" onClick={()=>setShowExcluded(v=>!v)}>{showExcluded?'NASCONDI ESCLUSI':'VEDI ESCLUSI ('+removedKeys.length+')'}</button>}{(productSearch||productOnly||Object.values(productFilters).some(Boolean))&&<button type="button" className="rg-chip" onClick={()=>{setProductSearch('');setProductOnly(false);setProductFilters({})}}>AZZERA FILTRI</button>}</div>
   {productFiltersOpen&&<div className="cb-filter-grid">{technicalFields.map(k=>{const opts=uniqueValues(searched.map(r=>r.attributes[k])).sort(cmp.compare);return opts.length>0?<label key={k}>{(labels[k]||k).toUpperCase()}<select value={productFilters[k]||''} onChange={e=>{setProductFilters(p=>({...p,[k]:e.target.value}));setProductLimit(50)}}><option value="">TUTTI</option>{opts.map(v=><option key={v} value={v}>{v}</option>)}</select></label>:null})}</div>}
   {showExcluded&&<div className="cb-excluded"><div className="cb-title"><b>ESCLUSI DALLA COPIA ({removedKeys.length})</b><button type="button" className="rg-btn rg-light" disabled={moved.has(cart.id)} onClick={()=>setExclusions(removedKeys,false)}>RIPRISTINA TUTTI</button></div>{removedKeys.map(k=>{const r=index.get(k);return <div key={k} className="cb-row"><div className="cb-text"><b>{r?.code||k}</b><small>{r?.description||'Materiale non ancora caricato'}</small></div><button type="button" className="rg-chip" disabled={moved.has(cart.id)} onClick={()=>setExclusions([k],false)}>RIPRISTINA</button></div>})}</div>}
   <div className="cb-title" style={{marginTop:14}}><strong>{visible.length} MATERIALI VISUALIZZATI SU {kept.length}</strong>{visible.length>1&&!moved.has(cart.id)&&<button type="button" className="rg-btn rg-light" onClick={()=>{if(confirm('Escludere dalla sola copia i '+visible.length+' materiali corrispondenti ai filtri attuali?'))setExclusions(visible.map(r=>r.key),true)}}>ESCLUDI RISULTATI</button>}</div>
   {visible.slice(0,productLimit).map(r=><div className="cb-row" key={r.key}><ProductPhoto row={r} size={64}/><div className="cb-text"><b>{r.code}</b><small>{r.description}</small><small>{r.brand} · {r.purchase==='yes'?'GIÀ ACQUISTATO':r.purchase==='no'?'NON ACQUISTATO':'ACQUISTO DA VERIFICARE'}</small></div><button type="button" className="rg-btn rg-light" aria-label={'Escludi '+(r.code||r.description)} disabled={moved.has(cart.id)} onClick={()=>setExclusions([r.key],true)}>ESCLUDI</button></div>)}
   {!visible.length&&<p className="rg-muted">Nessun materiale corrispondente. Controlla i filtri o ripristina gli esclusi.</p>}
   {visible.length>productLimit&&<button type="button" className="rg-btn rg-light" onClick={()=>setProductLimit(n=>n+50)}>MOSTRA ALTRI MATERIALI</button>}
   <div className="cb-summary"><strong>{kept.length} MATERIALI DA CONSERVARE</strong><button type="button" className="rg-btn rg-green" disabled={loading||busy||!kept.length||moved.has(cart.id)} onClick={selectCart}>{edit?.picked?'✓ SELEZIONATO – TOGLI':'SELEZIONA CARRELLO'}</button>{edit?.picked&&<button type="button" className="rg-btn rg-primary" onClick={()=>{setSelectedOpen(true);setCartId('')}}>VEDI SELEZIONATI ({queue.length})</button>}</div>
  </div>}
  {ready&&target&&!selectedOpen&&!cart&&<>
   <div className="rg-breadcrumb"><h3>{group?'CARRELLI ORIGINALI / '+group:'CARRELLI ORIGINALI'}</h3>{(group||search)&&<button type="button" className="rg-btn rg-light" onClick={()=>openGroup('')}>TUTTI GLI AMBIENTI</button>}</div>
   <div className="cb-controls"><input type="search" aria-label="Cerca carrello originale" placeholder="CERCA NOME CARRELLO O AMBIENTE ORIGINALE" value={search} onChange={e=>{setSearch(e.target.value);setLimit(48)}}/><label className="rg-check"><input type="checkbox" checked={showMoved} onChange={e=>setShowMoved(e.target.checked)}/> MOSTRA GIÀ SPOSTATI</label></div>
   {loading&&<p className="rg-muted">CARICAMENTO CARRELLI ORIGINALI…</p>}
   {showGroups?<div className="rg-tiles">{[...groupMap.keys()].sort(cmp.compare).map(name=>{const list=(groupMap.get(name)||[]).filter(c=>showMoved||!moved.has(c.id));return list.length?tile(name,uniq(list.flatMap(c=>c.keys)),list.length+' CARRELLI',()=>openGroup(name),'group:'+name):null})}</div>:<><p className="cb-hint">{filteredCarts.length} CARRELLI TROVATI</p><div className="rg-tiles">{filteredCarts.slice(0,limit).map(c=>tile(c.name,c.keys,c.keys.length+' MATERIALI',()=>openCart(c),c.id,group?'':c.origin,!!edits.get(c.id)?.picked,moved.has(c.id)))}</div>{filteredCarts.length>limit&&<button type="button" className="rg-btn rg-light" onClick={()=>setLimit(n=>n+48)}>MOSTRA ALTRI CARRELLI</button>}{!loading&&!filteredCarts.length&&<p className="rg-muted">Nessun carrello disponibile corrispondente.</p>}</>}
   {queue.length>0&&<div className="cb-summary"><strong>{queue.length} CARRELLI SELEZIONATI</strong><button type="button" className="rg-btn rg-green" onClick={()=>setSelectedOpen(true)}>VEDI SELEZIONATI ({queue.length})</button></div>}
  </>}
 </section>
}

export default function RicercaGuidata220({onInsert,onClose,disabled,existing=[],initialScope='all'}){
 const [data,setData]=useState(cached),[env,setEnv]=useState(''),[cart,setCart]=useState(''),[filters,setFilters]=useState({}),[q,setQ]=useState(''),[only,setOnly]=useState(false),[selected,setSelected]=useState({}),[limit,setLimit]=useState(50),[message,setMessage]=useState(''),[merge,setMerge]=useState(false),[expanded,setExpanded]=useState({})
 const [scope,setScope]=useState(scopes.some(([k])=>k===initialScope)?initialScope:'all'),[docFilters,setDocFilters]=useState(baseDocFilters),[docId,setDocId]=useState(''),[docLimit,setDocLimit]=useState(25)
 const [familyFilter,setFamilyFilter]=useState(null),[catalogBusy,setCatalogBusy]=useState(false),[filtersOpen,setFiltersOpen]=useState(false),[catalogView,setCatalogView]=useState('guided')
 const [editableCart,setEditableCart]=useState(null)
 const [treeNode,setTreeNode]=useState(null),[treeBrowse,setTreeBrowse]=useState(null),[treePick,setTreePick]=useState(null),[treeAll,setTreeAll]=useState(false)
 const treePreviousSelection=useRef(null)
 const [treeDeleteId,setTreeDeleteId]=useState(null),[treeDeleteNotice,setTreeDeleteNotice]=useState(''),[treeDeleteAttempted,setTreeDeleteAttempted]=useState(false)
 const [treeMoveIds,setTreeMoveIds]=useState([]),[treeMoveTarget,setTreeMoveTarget]=useState(''),[treePickedIds,setTreePickedIds]=useState([])
 const [builderStartGroup,setBuilderStartGroup]=useState('')
 const [personalizing,setPersonalizing]=useState(false),[directReview,setDirectReview]=useState(false),[directName,setDirectName]=useState(''),[directNotice,setDirectNotice]=useState(''),[directShowMoved,setDirectShowMoved]=useState(false)
 const directMode=personalizing&&scope==='catalogo'&&catalogView==='original'
 const treeEditing=scope==='catalogo'&&catalogView==='editor',treeOperational=scope==='catalogo'&&catalogView==='published',treeBuilder=scope==='catalogo'&&catalogView==='builder'
 const fileArchive=useFileArchive(treeEditing||treeOperational||treeBuilder||directMode)
 const treePublished=fileArchive.doc.published,treeBrowseNode=treePublished.find(n=>n.id===treeBrowse),treeBrowseChildren=treeChildren(treePublished,treeBrowseNode?.id||null)
 const treePickedNodes=treeBrowseChildren.filter(n=>treePickedIds.includes(n.id))
 const treeResultKeys=useMemo(()=>!treeBrowseNode?[]:(treeAll||!!text(q)||only)?uniq(treeBranch(treePublished,treeBrowseNode.id).flatMap(n=>n.keys)):treeBrowseNode.keys,[treePublished,treeBrowseNode,treeAll,q,only])
 const [saveOpen,setSaveOpen]=useState(false),[saveEnv,setSaveEnv]=useState(''),[saveCart,setSaveCart]=useState(''),[saving,setSaving]=useState(false)
 const [workTarget,setWorkTarget]=useState(null)
 const [workConfig,setWorkConfigState]=useState(workRead),[workChoice,setWorkChoice]=useState(null),[workNotice,setWorkNotice]=useState(''),[workStock,setWorkStock]=useState(readStock),[showUnverified,setShowUnverified]=useState(false)
 function setWorkConfig(update){setWorkConfigState(old=>{const next=typeof update==='function'?update(old):update;try{localStorage.setItem(WORK_KEY,JSON.stringify(next))}catch{}return next})}
 function confirmStock(row){if(!confirm('Confermi di aver verificato su Sonepar che '+row.code+' è disponibile al ritiro a San Vendemiano?'))return;setWorkStock(old=>{const next={...old,[row.code]:Date.now()};try{localStorage.setItem(WORK_STOCK,JSON.stringify(next))}catch{}return next})}
 const complete=useCatalog(),sources=useFontiMateriali220()
 const fullRows=useMemo(()=>complete.map(fromFull).filter(Boolean),[complete])
 const archive=useMemo(()=>{
  if(!sources.recent||sources.recent===sources.archive)return sources.archive
  const docs=new Map(sources.archive.documents.map(d=>[d.id,d]));for(const d of sources.recent.documents)docs.set(d.id,d)
  return {documents:[...docs.values()],favorites:sources.archive.favorites}
 },[sources.archive,sources.recent])
 const cloud=useMemo(()=>catalogFromArchive(archive,safePhoto),[archive])
 const catalog=useMemo(()=>mergeRows(fullRows,[...(data?.rows||[]),...cloud.rows]),[fullRows,data,cloud])
 const envs=useMemo(()=>{const byName=new Map((data?.envs||[]).map(e=>[norm(e.name),e]));for(const e of cloud.envs){const key=norm(e.name),prior=byName.get(key),cloudNames=new Set(e.carts.map(c=>norm(c.name))),priorCarts=(prior?.carts||[]).filter(c=>c.id.startsWith('db:')||!cloudNames.has(norm(c.name)));const carts=new Map([...priorCarts,...e.carts].map(c=>[c.id,c]));byName.set(key,{...e,carts:[...carts.values()]})}return [...byName.values()].sort((a,b)=>cmp.compare(a.name,b.name))},[data,cloud])
 const index=useMemo(()=>makeIndex(catalog,archive,sources.brands),[catalog,archive,sources.brands])
 const all=useMemo(()=>[...index.values()],[index])
 const selectedRows=Object.values(selected),selectedCount=selectedRows.length
 const other=useRef(null),nonce=useRef(null)
 const accept=raw=>{
  try{const parsed=validate(raw);setData(parsed);let saved=true;try{localStorage.setItem(STORAGE,JSON.stringify(parsed))}catch{saved=false}
   setEnv('');setCart('');setWorkChoice(null);setFilters({});setFamilyFilter(null);setQ('');setSelected({});setLimit(50);setExpanded({})
   setMessage((parsed.rows.length?'Catalogo collegato · '+uniqueCodes(parsed.rows).length+' articoli.':'Catalogo collegato, ma non contiene carrelli attivi.')+(saved?'':' Memoria piena: disponibile solo in questa sessione.'));return true
  }catch(e){setMessage('Collegamento non riuscito: '+e.message);return false}
 }
 useEffect(()=>{
  const receive=e=>{if(e.origin!==SITE||e.source!==other.current||!nonce.current||e.data?.type!=='220v-guided-catalog'||e.data?.nonce!==nonce.current)return;if(accept(e.data.payload)){e.source.postMessage({type:'220v-guided-ack',nonce:nonce.current},SITE);nonce.current=null}}
  window.addEventListener('message',receive);const old=document.body.style.overflow;document.body.style.overflow='hidden'
  return ()=>{window.removeEventListener('message',receive);document.body.style.overflow=old}
 },[])
 function connect(){
  if(selectedCount&&!confirm('Aggiornare i carrelli? Le spunte non ancora inserite verranno azzerate.'))return
  const n=crypto.randomUUID();nonce.current=n;other.current=window.open(SITE+'/#collega-interventi='+n,'220v-collega-catalogo')
  if(!other.current){setMessage('Consenti l’apertura di nuove schede, oppure importa il file JSON dal catalogo.');return}
  setMessage('Nella nuova scheda premi COLLEGA ORA, poi torna qui. Se il collegamento è bloccato, usa SALVA CATALOGO JSON.')
 }
 async function file(e){
  const f=e.target.files?.[0];e.target.value='';if(!f)return
  if(selectedCount&&!confirm('Importare il nuovo catalogo? Le spunte non ancora inserite verranno azzerate.'))return
  try{if(f.size>15000000)throw Error('File troppo grande.');const raw=JSON.parse(await f.text());if(raw.format==='220v-5014-v1'){setCatalogBusy(true);try{const n=await importCatalog220(f);setEnv('');setCart('');setSelected({});reset();setMessage('Archivio completo collegato · '+n+' articoli. I carrelli esistenti sono conservati.')}finally{setCatalogBusy(false)}}else accept(raw)}catch(err){setMessage('Importazione non riuscita: '+err.message)}
 }
 const docMode=scope==='bolle'||scope==='carrelli'
 const sourceDocs=useMemo(()=>docMode?archive.documents.filter(d=>d.kind===scope):[],[archive,scope,docMode])
 const candidateDocs=useMemo(()=>docMode?filterDocs(sourceDocs,scope,docFilters):[],[sourceDocs,scope,docFilters,docMode])
 const currentEnv=envs.find(a=>a.id===env),currentCart=currentEnv?.carts.find(c=>c.id===cart)
 const byId=useMemo(()=>new Map([...(data?.rows||[]),...cloud.rows].map(r=>[r.id,r])),[data,cloud])
 const editableCarts=useMemo(()=>{
  const list=new Map()
  for(const e of envs)for(const c of e.carts){
   const id='catalog:'+c.id,keys=uniq(c.ids.map(id=>byId.get(id)).filter(Boolean).map(materialKey)).filter(k=>index.has(k))
   list.set(id,{id,name:c.name,origin:e.name,source:'catalogo',keys})
  }
  for(const d of archive.documents.filter(d=>d.kind==='carrelli')){
   const id='doc:'+d.id,keys=uniq(d.items.map(x=>x.key)).filter(k=>index.has(k))
   list.set(id,{id,name:d.title,origin:text(d.insieme_carrello)||text(d.categoria_carrello)||'SONEPAR',source:'sonepar',keys})
  }
  return [...list.values()].sort((a,b)=>a.source===b.source?cmp.compare(a.name,b.name)||cmp.compare(a.origin,b.origin):a.source==='catalogo'?-1:1)
 },[envs,byId,index,archive])
 const directNodes=fileArchive.doc.draft
 const [directSession,setDirectSession]=useState(()=>readCartSession(fileArchive.key))
 const directRef=useRef(directSession)
 useEffect(()=>{const next=readCartSession(fileArchive.key);directRef.current=next;setDirectSession(next);setDirectNotice('')},[fileArchive.key])
 const directLookup=useMemo(()=>new Map(editableCarts.filter(c=>c.source==='catalogo').map(c=>[c.id,c])),[editableCarts])
 const directUsed=useMemo(()=>new Set(directNodes.map(n=>n.sourceCartId).filter(Boolean)),[directNodes])
 const directTarget=directNodes.find(n=>n.id===directSession.target)
 const directMoved=new Set(directTarget?directNodes.filter(n=>n.parent===directTarget.id&&n.sourceCartId).map(n=>n.sourceCartId):[])
 const directEdits=new Map(directSession.edits.map(e=>[e.id,e]))
 const directQueue=directSession.edits.filter(e=>e.picked)
 const directEligibleQueue=directQueue.filter(e=>!directMoved.has(e.id))
 const directBlocked=directQueue.length-directEligibleQueue.length
 const directBranch=directTarget?treeBranch(directNodes,directTarget.id):[]
 const directPublishedIds=new Set(fileArchive.doc.published.filter(n=>n.sourceCartId).map(n=>n.id))
 const directPending=directBranch.filter(n=>n.sourceCartId&&!directPublishedIds.has(n.id))
 const directSavedBranch=directTarget?treeBranch(fileArchive.doc.published,directTarget.id):[]
 const directInserted=directSavedBranch.filter(n=>n.sourceCartId).length
 const directMaterialCount=new Set(directSavedBranch.flatMap(n=>n.keys)).size
 const directSaveCount=directEligibleQueue.length+directPending.length
 const directTargetPublished=!!directTarget&&fileArchive.doc.published.some(n=>n.id===directTarget.id)
 const directSource=currentCart?directLookup.get('catalog:'+currentCart.id):null
 const directEdit=directSource?directEdits.get(directSource.id):null
 const directExcluded=new Set(directEdit?.excluded||[])
 const directKept=directSource?directSource.keys.filter(k=>!directExcluded.has(k)):[]
 const directEditable=!!directSource&&fileArchive.ready&&!fileArchive.busy&&!sources.loading&&!directMoved.has(directSource.id)
 function directChange(update){
  const next=update(directRef.current);directRef.current=next;setDirectSession(next)
  if(fileArchive.key){try{localStorage.setItem(CART_BUILDER_KEY+fileArchive.key.slice(0,20),JSON.stringify(next))}catch{setDirectNotice('ATTENZIONE: LE SPUNTE NON SONO SALVABILI IN QUESTO BROWSER. SPOSTA I CARRELLI PRIMA DI CHIUDERE.')}}
 }
 function directPatch(id,update){
  directChange(s=>{const old=s.edits.find(e=>e.id===id)||{id,name:null,picked:false,excluded:[],keys:[]};const next=typeof update==='function'?update(old):{...old,...update};return {...s,edits:[...s.edits.filter(e=>e.id!==id),next]}})
 }
 function directSelect(source,picked){
  if(!source||!fileArchive.ready||fileArchive.busy||sources.loading||directMoved.has(source.id))return
  directPatch(source.id,old=>{const keys=source.keys.filter(k=>!old.excluded.includes(k));return {...old,name:text(old.name)||source.name.toUpperCase(),picked:picked&&keys.length>0,keys}})
 }
 function directSetMaterials(keys,keep){
  if(!directEditable)return
  directPatch(directSource.id,old=>{const excluded=new Set(old.excluded);for(const k of keys){if(keep)excluded.delete(k);else excluded.add(k)}const left=directSource.keys.filter(k=>!excluded.has(k));return {...old,excluded:[...excluded],keys:left,picked:old.picked&&left.length>0}})
 }
 async function directCreateEnv(){
  const name=text(directName).toUpperCase();if(!name||!fileArchive.ready||fileArchive.busy)return
  const old=directNodes.find(n=>n.parent===null&&norm(n.name)===norm(name))
  if(old){directChange(s=>({...s,target:old.id}));setDirectName('');setDirectNotice('AMBIENTE GIÀ ESISTENTE: SELEZIONATO.');return}
  const id=treeId()
  const node={id,parent:null,name,keys:[]}
  if(await fileArchive.save({...fileArchive.doc,draft:[...directNodes,node],published:[...fileArchive.doc.published,node]},'AMBIENTE CREATO IN CATALOGO PERSONALIZZATO / '+name+'.')){directChange(s=>({...s,target:id}));setDirectName('');setDirectNotice('')}
 }
 async function directMove(){
  if(!directTarget||!directSaveCount||!fileArchive.ready||fileArchive.busy||sources.loading)return
  if(directEligibleQueue.some(e=>!directLookup.has(e.id)||!e.keys.length||e.keys.some(k=>!directLookup.get(e.id).keys.includes(k)))){setDirectNotice('UN CARRELLO È CAMBIATO: RIAPRILO E CONFERMALO PRIMA DI SPOSTARLO.');return}
  const used=new Set(treeChildren(directNodes,directTarget.id).map(n=>norm(n.name))),next=[...directNodes]
  for(const e of directEligibleQueue){const c=directLookup.get(e.id),base=(text(e.name)||c.name).toUpperCase().slice(0,132);let title=base,i=2;while(used.has(norm(title)))title=base+' ('+(i++)+')';used.add(norm(title));next.push({id:treeId(),parent:directTarget.id,name:title,keys:uniq(e.keys),sourceCartId:e.id})}
  const done=new Set(directEligibleQueue.map(e=>e.id)),n=directSaveCount
  const ids=[...directPending.map(x=>x.id),...next.slice(directNodes.length).map(x=>x.id)]
  const published=publishSavedCartNodes(next,fileArchive.doc.published,ids)
  const destination=treePath(published,directTarget.id).map(x=>x.name).join(' / ')
  if(await fileArchive.save({...fileArchive.doc,draft:next,published},n+' CARRELLI SALVATI IN CATALOGO PERSONALIZZATO / '+destination+'.')){directChange(s=>({...s,edits:s.edits.filter(e=>!done.has(e.id))}));setDirectReview(false);if(directSource&&done.has(directSource.id))chooseCart('');setDirectNotice('SALVATAGGIO COMPLETATO. PREMI APRI AMBIENTE PER TROVARE I CARRELLI.')}
 }
 function directOpenTarget(){const id=directTarget?.id;switchCatalogView('published');if(id&&directTargetPublished)setTreeBrowse(id)}
 function confirmDirectCart(){if(!directEditable||!directKept.length)return;directSelect(directSource,true);chooseCart('');setDirectNotice('CARRELLO SELEZIONATO. PREMI SALVA CARRELLI PER INSERIRLO NELL’AMBIENTE.');requestAnimationFrame(()=>document.querySelector('.rg-direct-panel')?.scrollIntoView({block:'start'}))}
 function toggleDirectMode(){
  if(directMode){setPersonalizing(false);setDirectReview(false);setDirectNotice('');return}
  if(catalogView!=='original')switchCatalogView('original')
  else if(cart==='__all__')setCart('')
  setPersonalizing(true);setDirectReview(false);setDirectNotice('');setSaveOpen(false);setQ('');setOnly(false);setFiltersOpen(false);clearTechnical()
 }
 const editCart=editableCarts.find(c=>c.id===editableCart?.id)
 const personalMode=scope==='catalogo'&&catalogView==='editable'
 const [stockClock,setStockClock]=useState(Date.now)
 useEffect(()=>{const timer=setInterval(()=>setStockClock(Date.now()),60000);return ()=>clearInterval(timer)},[])
 const pickupDetails=useMemo(()=>{const out=new Map();for(const d of archive.documents){for(const m of Array.isArray(d.raw_json?.archivio_220v)?d.raw_json.archivio_220v:[]){const p=m.pickup_san_vendemiano,k=text(m.code).toUpperCase(),ts=Date.parse(p?.checked_at||'');if(k&&p?.branch==='San Vendemiano (TV)'&&p?.source==='Sonepar'&&Number(p.quantity)>0&&Number.isFinite(ts)&&ts<stockClock+300000&&ts>stockClock-86400000&&ts>(out.get(k)?.time||0))out.set(k,{time:ts,quantity:Number(p.quantity),available_on:p.available_on})}}return out},[archive,stockClock])
 const effectiveWorkStock=useMemo(()=>{const result={...workStock};for(const [k,p] of pickupDetails)result[k]=Math.max(Number(result[k])||0,p.time);return result},[workStock,pickupDetails])
 const workCatalog=useMemo(()=>makeWorkCatalog(workConfig,envs,byId,index,effectiveWorkStock,showUnverified),[workConfig,envs,byId,index,effectiveWorkStock,showUnverified])
 const workFamily=workCatalog.get(workChoice?.family),workCart=workFamily?.carts.find(c=>c.name===workChoice?.cart)
 const linksByCode=useMemo(()=>{const links=new Map();for(const d of archive.documents){for(const m of Array.isArray(d.raw_json?.archivio_220v)?d.raw_json.archivio_220v:[]){try{const u=new URL(m.url);if(u.protocol==='https:'&&u.hostname==='www.sonepar.it'&&u.pathname.startsWith('/catalog/'))links.set(text(m.code).toUpperCase(),u.href)}catch{}}}return links},[archive])
 const stockCheckMode=scope==='catalogo'&&workChoice?.family==='26'&&showUnverified
 const selectable=r=>!(scope==='catalogo'&&workChoice?.family==='26')||isShelfVerified(effectiveWorkStock,r.code)
 const base=useMemo(()=>{
  if(docMode)return rowsForDocs(candidateDocs,index)
  if(scope==='preferiti')return archive.favorites.map(r=>index.get(r.key)).filter(Boolean)
  if(scope==='catalogo'){
   if(treeBuilder)return []
   if(treeEditing)return treePick?all:[]
   if(treeOperational)return treeResultKeys.map(k=>index.get(k)).filter(Boolean)
   if(catalogView==='editable')return editCart?.keys.map(k=>index.get(k)).filter(Boolean)||[]
   if(workChoice&&workFamily){const keys=workCart?.keys||workFamily.keys;const rows=keys.map(key=>index.get(key)).filter(Boolean);if(!workChoice.device)return rows;return rows.filter(r=>seriesDeviceMatches(r,workChoice.device))}
   if(!currentEnv)return all
   const ids=currentCart?.ids||uniq(currentEnv.carts.flatMap(c=>c.ids));return uniq(ids.map(id=>byId.get(id)).filter(Boolean).map(materialKey)).map(key=>index.get(key)).filter(Boolean)
  }
  return all
 },[docMode,candidateDocs,index,scope,archive,catalog,currentEnv,currentCart,byId,all,workChoice,workFamily,workCart,catalogView,editCart,treeEditing,treeOperational,treeBuilder,treePick,treeResultKeys])
 const queried=useMemo(()=>base.filter(r=>(!only||r.purchase==='yes')&&matchQuery(r,q)&&(!/^magnetotermic[oi]$/.test(norm(q))||/^magnetotermici\b/i.test(r.family))),[base,q,only])
 const families=useMemo(()=>typesOf(queried),[queried]),automatic=useMemo(()=>guessFamily(q,queried),[q,queried])
 const familyText=familyFilter?.value??automatic
 const familyOptions=useMemo(()=>matchingFamilies(families,familyText,!!familyFilter?.exact||familyFilter===null),[families,familyText,familyFilter])
 const familyRows=useMemo(()=>queried.filter(r=>!familyText||(familyFilter?.exact||familyFilter===null?norm(r.family)===norm(familyText):typeMatch(r.family,familyText))),[queried,familyText,familyFilter])
 const brandRows=filters.brand?.value?familyRows.filter(r=>rowMatch(r,'brand',filters.brand)):familyRows
 const narrowed=brandRows.length&&typesOf(brandRows).length===1?brandRows:familyRows
 const fieldKeys=useMemo(()=>{const keys=fieldsFor(narrowed,scope==='catalogo'&&!!(currentCart||workChoice||editCart||treeBrowseNode));return typesOf(familyRows).length>1&&filters.brand?.value?uniq(['brand',...keys]):keys},[narrowed,familyRows,filters.brand,scope,currentCart,workChoice,editCart,treeBrowseNode])
 const activeFilters=Object.entries(filters).filter(([k,v])=>fieldKeys.includes(k)&&text(v.value))
 const filtered=useMemo(()=>familyRows.filter(r=>activeFilters.every(([k,v])=>rowMatch(r,k,v))),[familyRows,filters,fieldKeys])
 const filteredKeys=useMemo(()=>new Set(filtered.map(r=>r.key)),[filtered])
 const matchingDocs=useMemo(()=>docMode?docsWithMatches(candidateDocs,filteredKeys):[],[docMode,candidateDocs,filteredKeys])
 const openDoc=matchingDocs.find(d=>d.id===docId)
 const hasSearch=!!text(q)||!!familyFilter?.value||activeFilters.length>0||only||Object.values(docFilters).some(Boolean)
 const idleRecent=(scope==='all'||scope==='bolle')&&!hasSearch&&!openDoc
 const actualRecent=useMemo(()=>latestMaterials(sources.recent||archive),[sources.recent,archive])
 const recentRows=useMemo(()=>actualRecent.map(({line,doc})=>{const r=index.get(line.key);return r?{...r,description:line.description||r.description,document:doc,originalQty:line.originalQty}:null}).filter(Boolean),[actualRecent,index])
 const scopedRows=useMemo(()=>{
  if(!openDoc)return filtered
  const byKey=new Map();for(const line of openDoc.matches){const prior=byKey.get(line.key),n=Number(line.originalQty);if(prior){prior.originalQty+=Number.isFinite(n)?n:0;continue}const row=index.get(line.key);if(row)byKey.set(line.key,{...row,description:line.description||row.description,document:openDoc,originalQty:Number.isFinite(n)?n:0})}
  return [...byKey.values()]
 },[openDoc,filtered,index])
 const results=idleRecent?recentRows:scopedRows
 const existingCodes=new Set(existing.map(materialKey))
 const valid=selectedRows.every(r=>Number.isFinite(qnum(r.qty))&&qnum(r.qty)>0&&qnum(r.qty)<=1000000)
 function clearTechnical(){setFilters({});setFamilyFilter(null);setExpanded({});setLimit(50);setDocLimit(25)}
 function reset(){setTreePickedIds([]);setTreeMoveIds([]);setTreeMoveTarget('');setPersonalizing(false);setDirectReview(false);if(treePick)endTreePick();setEditableCart(null);setCatalogView('guided');setFiltersOpen(false);clearTechnical();setQ('');setOnly(false);setDocFilters(baseDocFilters);setDocId('');setEnv('');setCart('');setWorkChoice(null);setWorkNotice('')}
 function chooseScope(k){if(k===scope)return;setTreePickedIds([]);setTreeMoveIds([]);setTreeMoveTarget('');setPersonalizing(false);setDirectReview(false);if(treePick)endTreePick();setEditableCart(null);setCatalogView('guided');setFiltersOpen(!!text(q));setScope(k);setDocFilters(baseDocFilters);setDocId('');setEnv('');setCart('');setWorkChoice(null);setWorkNotice('');clearTechnical()}
 function query(value){if(text(value)&&!text(q))setFiltersOpen(true);if(!text(value)&&!workChoice&&!cart&&!editableCart&&!treePick&&!treeBrowseNode)setFiltersOpen(false);setQ(value);clearTechnical()}
 function typeFamily(value,exact=false){setFamilyFilter({value,exact});setFilters({});setExpanded({});setLimit(50);setDocLimit(25)}
 function chooseEnv(id){if(directMode){setQ('');setOnly(false);setDirectNotice('');setDirectReview(false)}setFiltersOpen(false);setCatalogView('original');setWorkTarget(null);setWorkChoice(null);setWorkNotice('');setEnv(id);setCart('');clearTechnical()}
 function chooseCart(id){if(directMode){setQ('');setOnly(false);setDirectNotice('');setDirectReview(false)}setFiltersOpen(directMode?false:!!id);setWorkChoice(null);setWorkNotice('');setCart(id);clearTechnical();if(directMode&&id)requestAnimationFrame(()=>document.getElementById('rg-work-results')?.scrollIntoView({block:'start'}))}
 function chooseWork(next){setFiltersOpen(!!next);setCatalogView('guided');setWorkTarget(null);setScope('catalogo');setEnv('');setCart('');setQ('');clearTechnical();setWorkChoice(next);const f=workCatalog.get(next?.family);setWorkNotice(next&&f?f.name+(next.cart?' · '+next.cart:'')+(next.device?' · '+next.device:''):'');if(next)requestAnimationFrame(()=>document.getElementById('rg-work-results')?.scrollIntoView({block:'start',behavior:'smooth'}))}
 function setFilter(k,value,exact=false){setFilters(prev=>({...prev,[k]:{value,exact}}));setLimit(50);setDocLimit(25)}
 function setDocFilter(k,value){setDocFilters(prev=>({...prev,[k]:value}));setDocId('');setDocLimit(25);setLimit(50)}
 function initialQty(r){return openDoc?.kind==='bolle'&&Number(r.originalQty)>0?String(r.originalQty):'1'}
 function toggle(r){if(!selectable(r))return;setSelected(prev=>{const next={...prev};if(next[r.key])delete next[r.key];else next[r.key]={...r,qty:initialQty(r)};return next})}
 function qty(r,v){if(!selectable(r))return;setSelected(prev=>({...prev,[r.key]:{...(prev[r.key]||r),qty:v}}))}
 function selectAll(){if(results.length>150&&!confirm('Selezionare tutti i '+results.length+' materiali trovati?'))return;setSelected(prev=>{const next={...prev};for(const r of results)if(selectable(r)&&!next[r.key])next[r.key]={...r,qty:initialQty(r)};return next})}
 async function saveCatalogCart(){
  if(saving||sources.loading)return
  const proposed=text(saveEnv),title=text(saveCart).toUpperCase(),existingEnv=envs.find(e=>norm(e.name)===norm(proposed)),name=existingEnv?.name||proposed.toUpperCase()
  if(!name||!title||name.length>100||title.length>120||!selectedCount||!valid||selectedRows.some(r=>!r.code)){setMessage('Indica ambiente, nome carrello e materiali con codice e quantità validi.');return}
  if(existingEnv?.carts.some(c=>norm(c.name)===norm(title))){setMessage('Esiste già un carrello con questo nome nell’ambiente. Scegline un altro.');return}
  setSaving(true);let createdId=null;let linesSaved=false
  try{
   const duplicate=await supabase.from('bolle_acquisto').select('id').eq('tipo','carrello').eq('categoria_carrello','CATALOGO_220V').eq('insieme_carrello',name).eq('nome_carrello',title).limit(1)
   if(duplicate.error)throw duplicate.error
   if(duplicate.data?.length)throw Error('Carrello già presente. Aggiorna il catalogo.')
   const meta=selectedRows.map(r=>({code:r.code,description:r.description,brand:r.brand,unit:r.unit,multiplier:r.multiplier,manufacturer_code:r.manufacturer,photo:safePhoto(r.photo),purchased:r.purchase==='yes'?'Già acquistato':r.purchase==='no'?'Non acquistato':'Da verificare',attributes:r.attributes}))
   const {data:header,error}=await supabase.from('bolle_acquisto').insert({tipo:'carrello',categoria_carrello:'CATALOGO_220V',insieme_carrello:name,nome:title,nome_carrello:title,data:new Date().toISOString().slice(0,10),righe_count:selectedRows.length,descrizione_ricerca:name+' '+title,usata:false,raw_json:{origine:'CATALOGO_220V_GUIDATO',archivio_220v:meta}}).select('id').single()
   if(error)throw error
   createdId=header.id
   const result=await supabase.from('bolle_righe').insert(selectedRows.map((r,i)=>({bolla_id:createdId,ordine:i+1,codice:r.code,descrizione:r.description,quantita:qnum(r.qty)})))
   if(result.error)throw result.error
   linesSaved=true;setSelected({});setSaveOpen(false);setScope('catalogo');setCatalogView('original');setWorkChoice(null);setWorkTarget(null);setWorkNotice('');setEnv('db:'+name);setCart('db:'+createdId);setQ('');clearTechnical();sources.refresh();setMessage('Carrello salvato online in '+name+' · '+title+'.')
  }catch(err){
   if(createdId&&!linesSaved){const cleanup=await supabase.from('bolle_acquisto').delete().eq('id',createdId).eq('categoria_carrello','CATALOGO_220V');if(cleanup.error){setMessage('Salvataggio non completato. Verificare il carrello vuoto prima di riprovare.');return}}
   setMessage('Salvataggio non riuscito: '+(err?.message||'Riprova.'))
  }finally{setSaving(false)}
 }
 function submit(){if(disabled||!selectedCount||!valid)return;const rows=selectedRows.map(r=>({codice:r.code,descrizione:r.description,quantita:qnum(r.qty)}));if(onInsert(rows,merge)!==false){setSelected({});onClose?.()}}
 const showResults=directMode?!!directSource&&!directReview:treeBuilder?false:treeEditing?!!treePick:treeOperational?!!treeBrowseNode&&(treeResultKeys.length>0||!treeBrowseChildren.length):personalMode?!!editCart:scope!=='catalogo'||!!workChoice||!!text(q)||only||!!familyFilter?.value||activeFilters.length>0||catalogView==='all'||(catalogView==='original'&&!!currentEnv&&!!cart)
 const switchCatalogView=v=>{setTreePickedIds([]);setTreeMoveIds([]);setTreeMoveTarget('');setTreeDeleteId(null);setTreeDeleteNotice('');setTreeDeleteAttempted(false);setPersonalizing(false);setDirectReview(false);if(treePick)endTreePick();if(v==='editor'||v==='published'||v==='builder'){setOnly(false);setTreeBrowse(null);setTreeAll(false)}setEditableCart(null);setSaveOpen(false);setWorkTarget(null);setFiltersOpen(false);setCatalogView(v);setWorkChoice(null);setEnv('');setCart('');setWorkNotice('');setQ('');clearTechnical()}
 const openEditable=(id,label)=>{setEditableCart({id,label});setQ('');setOnly(false);clearTechnical();setFiltersOpen(true);requestAnimationFrame(()=>document.getElementById('rg-work-results')?.scrollIntoView({block:'start',behavior:'smooth'}))}
 const closeEditable=()=>{setEditableCart(null);setQ('');setOnly(false);setFiltersOpen(false);clearTechnical()}
 function beginTreePick(id){
  treePreviousSelection.current=selected;setSelected({});setTreePick(id);setQ('');setOnly(false);clearTechnical();setFiltersOpen(true)
  requestAnimationFrame(()=>document.getElementById('rg-work-results')?.scrollIntoView({block:'start',behavior:'smooth'}))
 }
 function endTreePick(){setSelected(treePreviousSelection.current||{});treePreviousSelection.current=null;setTreePick(null);setQ('');setOnly(false);setFiltersOpen(false);clearTechnical()}
 async function addTreeSelection(){
  if(!treePick||!selectedCount||fileArchive.busy)return
  const keys=selectedRows.map(r=>r.key).filter(Boolean)
  const next=fileArchive.doc.draft.map(n=>n.id===treePick?{...n,keys:uniq([...n.keys,...keys])}:n)
  if(await fileArchive.save({...fileArchive.doc,draft:next},'Materiali aggiunti alla cartella.'))endTreePick()
 }
 function navigateTree(id){setTreePickedIds([]);setTreeMoveIds([]);setTreeMoveTarget('');setTreeDeleteId(null);setTreeDeleteNotice('');setTreeDeleteAttempted(false);setTreeBrowse(id);setTreeAll(false);setQ('');setOnly(false);clearTechnical();const n=treePublished.find(n=>n.id===id);setFiltersOpen(!!n?.keys.length)}
 function canDeletePersonalCart(n){return !!n&&(!!n.sourceCartId||!!n.parent&&n.keys.length>0)&&!treePublished.some(x=>x.parent===n.id)&&!fileArchive.doc.draft.some(x=>x.parent===n.id)}
 function askDeletePersonalCart(n){if(!canDeletePersonalCart(n)||fileArchive.busy||!fileArchive.ready)return;setTreeMoveIds([]);setTreeMoveTarget('');setTreeDeleteId(n.id);setTreeDeleteNotice('');setTreeDeleteAttempted(false);requestAnimationFrame(()=>document.getElementById('rg-delete-personal-confirm')?.scrollIntoView({block:'nearest'}))}
 async function deletePersonalCart(){
  const n=treePublished.find(x=>x.id===treeDeleteId)
  if(!n||!fileArchive.ready||fileArchive.busy)return
  let next;try{next=removePersonalCart(fileArchive.doc,n.id)}catch(e){setTreeDeleteNotice(e.message);setTreeDeleteId(null);return}
  setTreeDeleteAttempted(true);setTreeDeleteNotice('')
  if(await fileArchive.save(next,'CARRELLO '+n.name+' ELIMINATO DAL CATALOGO PERSONALIZZATO.')){
   setTreeDeleteId(null);setTreePickedIds(prev=>prev.filter(id=>id!==n.id));if(treeBrowse===n.id){setTreeBrowse(n.parent);setTreeAll(false);setQ('');setOnly(false);setFiltersOpen(false);clearTechnical()}
   if(directRef.current.target===n.id)directChange(prev=>({...prev,target:n.parent||''}))
   setTreeDeleteNotice('CARRELLO '+n.name+' ELIMINATO. L’ORIGINALE È INVARIATO.')
  }
 }
 const deletePersonalNode=treePublished.find(n=>n.id===treeDeleteId)
 const movePersonalSelections=treeMoveIds.map(id=>treePublished.find(n=>n.id===id)).filter(Boolean)
 const movePersonalSelection=movePersonalSelections[0]
 const moveExcluded=new Set(treeMoveIds.flatMap(id=>[...treeBranch(treePublished,id),...treeBranch(fileArchive.doc.draft,id)].map(n=>n.id)))
 const moveCurrentParents=new Set(movePersonalSelections.map(n=>n.parent))
 const moveTargets=movePersonalSelection?treePublished.filter(n=>!n.sourceCartId&&!moveExcluded.has(n.id)&&!moveCurrentParents.has(n.id)&&fileArchive.doc.draft.some(d=>d.id===n.id&&!d.sourceCartId)).map(n=>({id:n.id,path:treePath(treePublished,n.id).map(x=>x.name).join(' / ')})).sort((a,b)=>cmp.compare(a.path,b.path)):[]
 function startPersonalMove(ids){
  if(!fileArchive.ready||fileArchive.busy||!ids.length)return
  setTreeDeleteId(null);setTreeDeleteNotice('');setTreeDeleteAttempted(false);setTreeMoveIds(ids);setTreeMoveTarget('')
  requestAnimationFrame(()=>document.getElementById('rg-move-personal-confirm')?.scrollIntoView({block:'start'}))
 }
 function askMovePersonalNode(n){startPersonalMove([n.id])}
 function toggleTreePicked(id,checked){
  if(fileArchive.busy||treeMoveIds.length)return
  setTreePickedIds(prev=>checked?uniq([...prev,id]):prev.filter(k=>k!==id))
 }
 async function confirmMovePersonalNode(){
  const parent=treeMoveTarget==='__ROOT__'?null:treeMoveTarget
  if(!treeMoveIds.length||!treeMoveTarget||!fileArchive.ready||fileArchive.busy)return
  let next;try{next=movePersonalNodes(fileArchive.doc,treeMoveIds,parent)}catch(e){setTreeDeleteNotice(e.message);return}
  const path=parent===null?'CATALOGO PERSONALIZZATO':treePath(next.published,parent).map(x=>x.name).join(' / ')
  const label=treeMoveIds.length===1?movePersonalSelection.name.toUpperCase():treeMoveIds.length+' CARRELLI / CARTELLE'
  setTreeDeleteAttempted(true);setTreeDeleteNotice('')
  if(await fileArchive.save(next,label+' SPOSTATI IN '+path+'.')){
   setTreeMoveIds([]);setTreeMoveTarget('');setTreePickedIds([]);setTreeBrowse(parent);setTreeAll(false);setQ('');setOnly(false);setFiltersOpen(false);clearTechnical()
   setTreeDeleteNotice(label+' SPOSTATI IN '+path+'. TUTTI I MATERIALI, LE NOTE E LE SOTTOCARTELLE SONO CONSERVATI.')
  }
 }
 function treeTile(n){
  const row=personalNodePhoto(treePublished,n,index)
  const tile=<button type="button" className="rg-tile" key={n.id} onClick={()=>navigateTree(n.id)}><div className="rg-tile-photo">{row?<ProductPhoto key={row.code} row={row} size={168}/>:<span style={{fontSize:48}} aria-hidden="true">📁</span>}</div><div className="rg-tile-name">{n.name}<span aria-hidden="true">›</span></div></button>
  return <div key={n.id} className={'rg-personal-cart-card'+(treePickedIds.includes(n.id)?' rg-personal-picked':'')}>{tile}<label className="rg-personal-pick" title={'SELEZIONA '+n.name}><input type="checkbox" aria-label={'SELEZIONA '+n.name} checked={treePickedIds.includes(n.id)} disabled={fileArchive.busy||treeMoveIds.length>0} onChange={e=>toggleTreePicked(n.id,e.target.checked)}/></label><div className="rg-personal-actions"><button type="button" className="rg-btn rg-light" aria-label={'SPOSTA '+n.name} disabled={fileArchive.busy} onClick={()=>askMovePersonalNode(n)}>SPOSTA</button>{canDeletePersonalCart(n)&&<button type="button" className="rg-btn rg-personal-delete" aria-label={'ELIMINA CARRELLO '+n.name} disabled={fileArchive.busy} onClick={()=>askDeletePersonalCart(n)}>ELIMINA CARRELLO</button>}</div></div>
 }
 const treeSearchVisible=(!directMode||!!directSource&&!directReview)&&!treeBuilder&&(!treeEditing||treePick)&&(!treeOperational||treeBrowseNode)
 const browseTile=(name,ids,fn,key)=>{const rows=ids.map(id=>byId.get(id)).filter(Boolean).map(r=>index.get(materialKey(r))).filter(Boolean);const row=rows.find(r=>haFoto(r.code)||safePhoto(r.photo))||rows[0];return <button type="button" key={key} className="rg-tile" onClick={fn}><div className="rg-tile-photo">{row?<ProductPhoto key={row.code} row={row} size={168}/>:<span className="rg-tile-placeholder">FOTO DA VERIFICARE</span>}</div><div className="rg-tile-name">{name}<span aria-hidden="true">›</span></div></button>}
 function directTile(c){
  const source=directLookup.get('catalog:'+c.id),edit=source?directEdits.get(source.id):null,moved=source&&directMoved.has(source.id),used=source&&directUsed.has(source.id)
  if(used&&!directShowMoved&&!edit?.picked)return null
  return <div key={c.id} className={'rg-direct-tile'+(edit?.picked&&!moved?' rg-direct-picked':'')}>{browseTile(c.name,c.ids,()=>chooseCart(c.id),c.id)}<label className="rg-direct-check" title={moved?'GIÀ PRESENTE IN QUESTO AMBIENTE':used?'GIÀ USATO: RIUTILIZZABILE IN UN ALTRO AMBIENTE':'SELEZIONA CARRELLO'}><input type="checkbox" aria-label={'SELEZIONA CARRELLO '+c.name} checked={!!moved||!!edit?.picked} disabled={!!moved||!fileArchive.ready||fileArchive.busy||sources.loading||!source?.keys.length} onChange={e=>directSelect(source,e.target.checked)}/>{moved?'GIÀ PRESENTE QUI':edit?.picked?'SELEZIONATO':used?'GIÀ USATO':''}</label></div>
 }
 function directOpenQueued(e){const c=directLookup.get(e.id),parent=envs.find(n=>n.carts.some(x=>'catalog:'+x.id===e.id));if(!c||!parent)return;chooseEnv(parent.id);chooseCart(parent.carts.find(x=>'catalog:'+x.id===e.id).id);setDirectReview(false)}
 const page=<section className="rg-shell rg-fullscreen" role="dialog" aria-modal="true" aria-label="Ricerca materiali 220V" onKeyDown={e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()}}>
  <style>{`.rg-simple-search{display:flex;align-items:center;gap:8px;margin:12px 0 4px}.rg-simple-search input{flex:1;font-size:clamp(14px,1.8vw,19px)!important;min-height:48px!important}.rg-simple-search button{flex-shrink:0;min-height:48px}.rg-fullscreen .rg-simple-layout{grid-template-columns:1fr!important}.rg-work-browser{margin:12px 0}.rg-breadcrumb{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0}.rg-breadcrumb h3{margin:0;color:#21647d;font-size:clamp(16px,2vw,24px);overflow-wrap:anywhere}.rg-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}.rg-tile{background:white;border:1px solid #cbd6da;border-radius:12px;box-shadow:0 2px 6px #17323f0a;overflow:hidden;padding:0;cursor:pointer;display:flex;flex-direction:column;min-width:0;text-align:left;color:#172d39;font:inherit}.rg-tile:focus-visible{outline:3px solid #21647d}.rg-tile-photo{display:flex;align-items:center;justify-content:center;height:clamp(105px,17vw,220px);width:100%;background:#fff;overflow:hidden;padding:8px}.rg-tile-photo .rg-photo{width:100%!important;height:100%!important;border:0;object-fit:contain}.rg-tile-photo>.rg-no-photo{background:#fff}.rg-tile-placeholder{font-size:12px;color:#627980}.rg-tile-name{font-weight:750;font-size:clamp(13px,1.7vw,20px);padding:13px;border-top:1px solid #edf1f3;width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;line-height:1.25;flex:1;overflow-wrap:anywhere}.rg-tile-name>span{font-size:25px;color:#21647d;flex-shrink:0}.rg-filter-drawer{padding:10px 14px!important}.rg-filter-drawer .rg-filter{padding:8px 0}.rg-catalog-switch .rg-chip{font-size:14px}.rg-fullscreen .rg-product{grid-template-columns:22px 90px minmax(0,1fr) 80px}.rg-fullscreen .rg-product .rg-photo{width:90px;height:90px}.rg-fullscreen .rg-desc{font-size:15px}.rg-fullscreen .rg-desc strong{font-size:14px}.rg-fullscreen .rg-origin-list{display:none}.rg-fullscreen .rg-badge{font-size:11px}.rg-fullscreen .rg-config{margin:8px 0}.rg-fullscreen .rg-results .rg-title{margin-bottom:5px}@media(max-width:650px){.rg-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.rg-tile-name{padding:9px}.rg-fullscreen .rg-product{grid-template-columns:22px 60px minmax(0,1fr) 64px}.rg-fullscreen .rg-product .rg-photo{width:60px;height:60px}.rg-fullscreen .rg-desc{font-size:13px}.rg-breadcrumb{align-items:flex-start}.rg-catalog-switch .rg-chip{font-size:11px;padding:8px}.rg-breadcrumb .rg-btn{font-size:11px;padding:6px;min-height:40px}}`}</style>
   <header className="rg-header"><div><strong>RICERCA MATERIALI 220V</strong></div><button type="button" className="rg-btn rg-light" onClick={()=>{if(!selectedCount||confirm('Chiudere e annullare le spunte non inserite?'))onClose?.()}}>CHIUDI</button></header>
  <div className="rg-tools rg-sourcebar">{scopes.map(([k,label])=><button type="button" key={k} className={'rg-chip'+(scope===k?' rg-active':'')} aria-pressed={scope===k} onClick={()=>chooseScope(k)}>{label}</button>)}<button type="button" className="rg-btn rg-light rg-refresh" onClick={sources.refresh} disabled={sources.loading}>AGGIORNA</button></div>
  {scope==='catalogo'&&<div style={{margin:'10px 0'}}><button type="button" className="rg-btn rg-green" style={{width:'100%',minHeight:54,fontSize:'clamp(14px,1.8vw,20px)',fontWeight:800}} aria-pressed={directMode} onClick={toggleDirectMode}>{directMode?'TERMINA PERSONALIZZAZIONE':'CREA AMBIENTI E CARRELLI PERSONALIZZATI'}</button></div>}
  {directMode&&<><style>{'.rg-direct-panel{background:white;border:1px solid #cbd6da;border-radius:12px;padding:12px;margin:10px 0}.rg-direct-panel .rg-tools{gap:8px;flex-wrap:wrap}.rg-direct-panel input[type=text],.rg-direct-panel select{min-width:0;flex:1;min-height:44px;text-transform:uppercase}.rg-direct-counts{display:flex;flex-wrap:wrap;gap:12px;color:#21647d;font-size:clamp(12px,1.5vw,17px);font-weight:750;margin:10px 0}.rg-direct-tile{position:relative;display:flex;min-width:0}.rg-direct-tile>.rg-tile{width:100%}.rg-direct-picked>.rg-tile{outline:2px solid #24846b;background:#e8f5ef}.rg-direct-check{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:5px;background:#fff;border:1px solid #cbd6da;border-radius:8px;padding:8px;min-width:44px;min-height:44px;font-size:11px;font-weight:750;color:#246854;cursor:pointer;box-shadow:0 2px 6px #17323f22}.rg-direct-check input{width:26px!important;height:26px!important;margin:0;accent-color:#24846b}.rg-direct-row{border-top:1px solid #e1e9ec;padding:10px 0}.rg-direct-row small{display:block;color:#546a75;margin:4px 0}.rg-direct-bottom{position:sticky;bottom:0;z-index:6;background:white;padding:10px;border:1px solid #cbd6da;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;box-shadow:0 -4px 12px #17323f17;flex-wrap:wrap}.rg-direct-bottom .rg-btn{flex:1;min-height:50px}'}</style>
    <div className="rg-direct-panel">
     <div className="rg-title"><h3>PERSONALIZZAZIONE CARRELLI</h3></div>
     {!fileArchive.ready?<><p className="rg-muted">{fileArchive.status||'CARICAMENTO ARCHIVIO ONLINE…'}</p><button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={fileArchive.refresh}>RIPROVA</button></>:<>
      <div className="rg-tools"><input type="text" aria-label="NOME NUOVO AMBIENTE" placeholder="NOME NUOVO AMBIENTE" maxLength={150} value={directName} disabled={fileArchive.busy} onChange={e=>setDirectName(e.target.value.toUpperCase())}/><button type="button" className="rg-btn rg-primary" disabled={fileArchive.busy||!text(directName)} onClick={directCreateEnv}>CREA AMBIENTE</button></div>
      {directNodes.length>0&&<div className="rg-tools"><label htmlFor="rg-direct-target"><b>DESTINAZIONE</b></label><select id="rg-direct-target" value={directTarget?.id||''} disabled={fileArchive.busy} onChange={e=>directChange(s=>({...s,target:e.target.value}))}><option value="">SCEGLI AMBIENTE O CARTELLA</option>{directNodes.map(n=>({id:n.id,path:treePath(directNodes,n.id).map(x=>x.name).join(' / ')})).sort((a,b)=>cmp.compare(a.path,b.path)).map(n=><option key={n.id} value={n.id}>{n.path}</option>)}</select></div>}
      {directTarget&&<><div className="rg-direct-counts"><span>CATALOGO PERSONALIZZATO / {treePath(directNodes,directTarget.id).map(n=>n.name).join(' / ')}</span></div><div className="rg-direct-counts"><span>{directInserted} CARRELLI SALVATI</span><span>{directMaterialCount} MATERIALI</span>{directPending.length>0&&<span>{directPending.length} CARRELLI DA SALVARE</span>}</div></>}
      <div className="rg-tools"><button type="button" className="rg-btn rg-green" style={{minHeight:50,flex:'1 1 220px'}} disabled={!directTarget||!directSaveCount||fileArchive.busy||sources.loading} onClick={directMove}>{fileArchive.busy?'SALVATAGGIO…':'SALVA CARRELLI ('+directSaveCount+')'+(directTarget?' IN '+directTarget.name:'')}</button><button type="button" className="rg-btn rg-light" onClick={()=>setDirectReview(v=>!v)}>{directReview?'CONTINUA A SCEGLIERE':'CARRELLI SELEZIONATI ('+directQueue.length+')'}</button>{directTargetPublished?<button type="button" className="rg-btn rg-primary" disabled={fileArchive.busy} onClick={directOpenTarget}>APRI AMBIENTE</button>:<button type="button" className="rg-btn rg-light" onClick={()=>switchCatalogView('published')}>CATALOGO PERSONALIZZATO</button>}</div>
      {!directTarget&&directQueue.length>0&&<p className="rg-muted">CREA O SCEGLI L’AMBIENTE PER SALVARE I CARRELLI.</p>}{directBlocked>0&&<p className="rg-msg">{directBlocked} CARRELLI SONO GIÀ PRESENTI IN QUESTO AMBIENTE. CAMBIA DESTINAZIONE PER RIUTILIZZARLI O TOGLILI DAI SELEZIONATI.</p>}
      {fileArchive.status&&<p className="rg-muted" role="status">{fileArchive.status.toUpperCase()}</p>}{fileArchive.status?.includes('altro dispositivo')&&<button type="button" className="rg-btn" disabled={fileArchive.busy} onClick={fileArchive.refresh}>SINCRONIZZA</button>}
     </>}
     {directNotice&&<p className="rg-msg" role="status">{directNotice}</p>}
     {directReview&&<><h3>CARRELLI SELEZIONATI ({directQueue.length})</h3>{!directQueue.length?<p className="rg-muted">NESSUN CARRELLO SELEZIONATO.</p>:<>{directQueue.map(e=><div className="rg-direct-row" key={e.id}><div className="rg-tools"><input type="text" aria-label={'NOME CARRELLO '+(directLookup.get(e.id)?.name||'')} value={e.name??directLookup.get(e.id)?.name??''} maxLength={150} onChange={v=>directPatch(e.id,{name:v.target.value.toUpperCase()})} disabled={fileArchive.busy}/><button type="button" className="rg-btn rg-light" disabled={!directLookup.has(e.id)||fileArchive.busy} onClick={()=>directOpenQueued(e)}>MODIFICA</button><button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={()=>directPatch(e.id,{picked:false})}>TOGLI</button></div><small>{e.keys.length} MATERIALI · {e.excluded.length} ESCLUSI · {directLookup.get(e.id)?.origin||'ARCHIVIO DA AGGIORNARE'}{directMoved.has(e.id)?' · GIÀ PRESENTE IN QUESTO AMBIENTE':''}</small></div>)}</>}</>}
    </div></>}
  {sources.loading&&<p className="rg-muted" role="status">CARICAMENTO BOLLE, CARRELLI E PREFERITI… {recentRows.length>0?'Gli ultimi materiali sono già disponibili.':''}</p>}
  {sources.error&&<p className="rg-msg" role="status">{sources.error}</p>}
  {message&&<p className="rg-msg" role="status">{message}</p>}
   {treeSearchVisible&&(!personalMode||editableCart)&&<><div className="rg-simple-search"><input type="search" aria-label="Cerca codice, materiale o marca" value={q} placeholder="CERCA CODICE, MATERIALE O MARCA" onChange={e=>query(e.target.value.toUpperCase())}/><button type="button" className="rg-btn" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}>{filtersOpen?'CHIUDI FILTRI':'FILTRI'}{activeFilters.length?' ('+activeFilters.length+')':''}</button></div>
   <div className="rg-tools"><label className="rg-check"><input type="checkbox" checked={only} onChange={e=>{setOnly(e.target.checked);setLimit(50)}}/> SOLO ACQUISTATI</label>{hasSearch&&<button type="button" className="rg-btn rg-light" onClick={()=>{setQ('');setOnly(false);setDocFilters(baseDocFilters);clearTechnical()}}>AZZERA FILTRI</button>}</div></>}
   {scope==='catalogo'&&<div className="rg-tools rg-catalog-switch">{[['guided','AMBIENTI DI LAVORO'],['original','CARRELLI ORIGINALI'],['editor','CREAZIONE CATALOGO'],['published','CATALOGO PERSONALIZZATO'],['all','TUTTI I MATERIALI']].map(([key,title])=><button type="button" key={key} className={'rg-chip'+(catalogView===key?' rg-active':'')} onClick={()=>switchCatalogView(key)}>{title}</button>)}</div>}
   {treeBuilder&&<PersonalCartBuilder archive={fileArchive} carts={editableCarts} index={index} loading={sources.loading} initialGroup={builderStartGroup} onExit={()=>switchCatalogView('original')} onCatalog={()=>switchCatalogView('published')} onEditor={()=>switchCatalogView('editor')}/>}
   {treeEditing&&<><div hidden={!!treePick}><FileCatalogEditor archive={fileArchive} nodeId={treeNode} onNavigate={setTreeNode} carts={editableCarts} index={index} onPickMaterials={beginTreePick} loading={sources.loading}/></div>{treePick&&<div className="rg-breadcrumb"><h3>AGGIUNGI MATERIALI / {fileArchive.doc.draft.find(n=>n.id===treePick)?.name}</h3><button type="button" className="rg-btn" onClick={()=>{if(!selectedCount||confirm('Annullare le spunte di questa ricerca?'))endTreePick()}}>INDIETRO</button></div>}{treePick&&fileArchive.status&&<p className="rg-msg">{fileArchive.status}</p>}</>}
   {treeOperational&&<div className="rg-work-browser"><style>{'.rg-personal-cart-card{position:relative;display:flex;flex-direction:column;min-width:0;gap:6px}.rg-personal-pick{position:absolute;top:8px;right:8px;width:46px;height:46px;display:grid;place-items:center;background:#fff;border:1px solid #b7c8ce;border-radius:8px;box-shadow:0 2px 6px #17323f22;cursor:pointer;z-index:1}.rg-personal-pick input{width:26px!important;height:26px!important;accent-color:#24846b!important}.rg-personal-picked>.rg-tile{outline:2px solid #24846b;background:#e8f5ef}.rg-personal-bulk{position:sticky;bottom:0;z-index:4;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px;background:white;border:1px solid #cbd6da;border-radius:10px;box-shadow:0 -4px 12px #17323f20;margin:8px 0}.rg-personal-bulk strong{color:#21647d;font-size:clamp(13px,1.7vw,19px)}.rg-personal-bulk .rg-green{flex:1;min-height:44px}.rg-personal-bulk .rg-btn{min-height:44px}.rg-personal-move{scroll-margin-top:85px}.rg-personal-move-list{max-height:140px;overflow:auto;margin:8px 0;font-size:14px;color:#354b55}.rg-personal-cart-card>.rg-tile{width:100%;flex:1}.rg-personal-actions{display:flex;gap:6px;flex-wrap:wrap}.rg-personal-actions .rg-btn{flex:1;min-height:44px;font-size:clamp(11px,1.5vw,15px)}.rg-personal-move{padding:14px;background:white;border:1px solid #cbd6da;border-radius:10px;margin:12px 0}.rg-personal-move select{flex:1;min-width:0;min-height:46px}.rg-personal-move h3{margin:0 0 10px;color:#21647d}.rg-personal-delete{color:#a12727!important;border:1px solid #d5a5a5!important;background:#fff!important;font-weight:750;min-height:44px}.rg-personal-confirm{padding:14px;background:#fff5f4;border:1px solid #d5a5a5;border-radius:10px;margin:12px 0}.rg-personal-confirm h3{margin:0 0 8px;color:#a12727}.rg-personal-confirm .rg-personal-danger{background:#a12727!important;border-color:#a12727!important;color:white!important}.rg-personal-confirm p{margin:6px 0 12px}.rg-personal-cart-card .rg-personal-delete{font-size:clamp(11px,1.5vw,15px)}'}</style><div className="rg-breadcrumb"><h3>{['CATALOGO PERSONALIZZATO',...treePath(treePublished,treeBrowseNode?.id).map(n=>n.name)].join(' / ')}</h3>{treeBrowseNode&&<div className="rg-tools"><button type="button" className="rg-btn rg-primary" disabled={fileArchive.busy} onClick={()=>askMovePersonalNode(treeBrowseNode)}>SPOSTA</button>{canDeletePersonalCart(treeBrowseNode)&&<button type="button" className="rg-btn rg-personal-delete" disabled={fileArchive.busy} onClick={()=>askDeletePersonalCart(treeBrowseNode)}>ELIMINA CARRELLO</button>}<button type="button" className="rg-btn" onClick={()=>navigateTree(treeBrowseNode.parent)}>INDIETRO</button></div>}</div>{treeBrowseNode&&fileArchive.ready&&<PersonalFolderNote key={'note-'+treeBrowseNode.id} node={treeBrowseNode} archive={fileArchive}/>} {treeBrowseNode&&fileArchive.ready&&treeBrowseChildren.length>0&&<PersonalFolderCover key={'cover-'+treeBrowseNode.id} node={treeBrowseNode} archive={fileArchive} index={index}/>}{movePersonalSelection&&<div className="rg-personal-move" id="rg-move-personal-confirm"><h3>SPOSTA {movePersonalSelections.length===1?movePersonalSelection.name.toUpperCase():movePersonalSelections.length+' CARRELLI / CARTELLE'}</h3>{movePersonalSelections.length>1&&<ul className="rg-personal-move-list">{movePersonalSelections.map(n=><li key={n.id}>{n.name}</li>)}</ul>}<div className="rg-tools"><label htmlFor="rg-move-personal-target"><b>AMBIENTE DI DESTINAZIONE</b></label><select id="rg-move-personal-target" value={treeMoveTarget} disabled={fileArchive.busy} onChange={e=>{setTreeMoveTarget(e.target.value);setTreeDeleteNotice('')}}><option value="">SCEGLI AMBIENTE</option>{!moveCurrentParents.has(null)&&<option value="__ROOT__">CATALOGO PERSONALIZZATO (LIVELLO PRINCIPALE)</option>}{moveTargets.map(t=><option key={t.id} value={t.id}>{t.path.toUpperCase()}</option>)}</select></div><div className="rg-tools"><button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={()=>{setTreeMoveIds([]);setTreeMoveTarget('');setTreeDeleteNotice('');setTreeDeleteAttempted(false)}}>ANNULLA</button><button type="button" className="rg-btn rg-green" disabled={!treeMoveTarget||fileArchive.busy} onClick={confirmMovePersonalNode}>{fileArchive.busy?'SPOSTAMENTO…':movePersonalSelections.length>1?'SPOSTA '+movePersonalSelections.length+' SELEZIONATI':'SPOSTA NELL’AMBIENTE'}</button></div></div>}{deletePersonalNode&&<div className="rg-personal-confirm" id="rg-delete-personal-confirm" role="alertdialog" aria-label="CONFERMA ELIMINAZIONE CARRELLO"><h3>ELIMINARE {deletePersonalNode.name}?</h3><p>SARÀ ELIMINATA SOLO LA COPIA PERSONALIZZATA ({deletePersonalNode.keys.length} MATERIALI). IL CARRELLO ORIGINALE RIMANE INVARIATO.</p><div className="rg-tools"><button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={()=>{setTreeDeleteId(null);setTreeDeleteAttempted(false)}}>ANNULLA</button><button type="button" className="rg-btn rg-personal-danger" disabled={fileArchive.busy} onClick={deletePersonalCart}>{fileArchive.busy?'ELIMINAZIONE…':'CONFERMA ELIMINAZIONE'}</button></div></div>}{treeDeleteNotice&&<p className="rg-msg" role="status">{treeDeleteNotice}</p>}{treeDeleteAttempted&&!treeDeleteNotice&&fileArchive.status&&<p className="rg-msg" role="status">{fileArchive.status.toUpperCase()}</p>}{treeDeleteAttempted&&fileArchive.status?.includes('altro dispositivo')&&<button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={fileArchive.refresh}>SINCRONIZZA</button>}{!fileArchive.ready?<p className="rg-muted">{fileArchive.status||'CARICAMENTO CATALOGO ONLINE…'} <button type="button" className="rg-chip" onClick={()=>switchCatalogView('editor')}>CREAZIONE CATALOGO</button></p>:!treePublished.length?<p className="rg-muted">Non hai ancora pubblicato file. Crea la struttura e premi AGGIORNA CATALOGO. <button type="button" className="rg-chip" onClick={()=>switchCatalogView('editor')}>CREAZIONE CATALOGO</button></p>:<>{treeBrowseNode&&treeBrowseChildren.length>0&&<button type="button" className="rg-btn rg-primary" onClick={()=>{setTreeAll(v=>!v);setFiltersOpen(!treeAll);clearTechnical()}}>{treeAll?'MOSTRA SOLO MATERIALI DIRETTI':'TUTTI I MATERIALI DELLA CARTELLA'}</button>}<div className="rg-tiles">{treeBrowseChildren.map(treeTile)}</div>{treeBrowseChildren.length>0&&!movePersonalSelection&&<div className="rg-personal-bulk"><strong>{treePickedNodes.length} SELEZIONATI</strong><button type="button" className="rg-btn rg-light" disabled={fileArchive.busy} onClick={()=>setTreePickedIds(treePickedNodes.length===treeBrowseChildren.length?[]:treeBrowseChildren.map(n=>n.id))}>{treePickedNodes.length===treeBrowseChildren.length?'DESELEZIONA TUTTI':'SELEZIONA TUTTI'}</button><button type="button" className="rg-btn rg-green" disabled={!treePickedNodes.length||fileArchive.busy} onClick={()=>startPersonalMove(treePickedNodes.map(n=>n.id))}>SPOSTA SELEZIONATI ({treePickedNodes.length})</button></div>}</>}</div>}
   {personalMode&&<><div hidden={!!editableCart}><EditableCatalog carts={editableCarts} index={index} loading={sources.loading} onOpen={openEditable}/></div>{editableCart&&<div className="rg-breadcrumb"><h3>CATALOGO MODIFICABILE / {editableCart.label||editCart?.name}</h3><button type="button" className="rg-btn" onClick={closeEditable}>INDIETRO</button></div>}</>}
   {scope==='catalogo'&&catalogView==='guided'&&(!text(q)||workChoice)&&<WorkMenu config={workConfig} setConfig={setWorkConfig} catalog={workCatalog} index={index} choice={workChoice} onChoose={chooseWork} showUnverified={showUnverified} setShowUnverified={setShowUnverified} stock={effectiveWorkStock} note={workNotice}/>}
   {scope==='catalogo'&&catalogView==='original'&&(directMode?!directReview:!text(q))&&<div className="rg-work-browser"><div className="rg-breadcrumb"><h3>{['CARRELLI ORIGINALI',currentEnv?.name,currentCart?.name].filter(Boolean).join(' / ')}</h3>{currentEnv&&<button type="button" className="rg-btn" onClick={()=>cart?chooseCart(''):chooseEnv('')}>INDIETRO</button>}</div>{!currentEnv?<div className="rg-tiles">{envs.map(e=>browseTile(e.name,e.carts.flatMap(c=>c.ids),()=>chooseEnv(e.id),e.id))}</div>:!cart?<>{directMode?<label className="rg-check"><input type="checkbox" checked={directShowMoved} onChange={e=>setDirectShowMoved(e.target.checked)}/> MOSTRA CARRELLI GIÀ SELEZIONATI</label>:<button type="button" className="rg-btn rg-primary" onClick={()=>chooseCart('__all__')}>TUTTI I MATERIALI DELL'AMBIENTE</button>}<div className="rg-tiles">{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=>directMode?directTile(c):browseTile(c.name,c.ids,()=>chooseCart(c.id),c.id))}</div></>:null}</div>}
  {!directMode&&!personalMode&&!treeEditing&&!treeOperational&&!treeBuilder&&<details className="rg-config"><summary>GESTIONE ARCHIVIO E IMPORTAZIONI</summary><div className="rg-tools"><button type="button" className="rg-btn rg-primary" onClick={connect}>{data?'AGGIORNA DAI MIEI AMBIENTI':'COLLEGA I MIEI AMBIENTI DI LAVORO'}</button><label className="rg-btn rg-light rg-file">{catalogBusy?'CARICAMENTO...':complete.length?'IMPORTA CATALOGO JSON':'CARICA ARCHIVIO COMPLETO (JSON)'}<input disabled={catalogBusy} type="file" accept=".json,application/json" onChange={file}/></label></div>{cloud.envs.length>0&&<p className="rg-muted">{cloud.envs.length} AMBIENTI SALVATI ONLINE · {uniqueCodes(cloud.rows).length} ARTICOLI · DISPONIBILI SU TUTTI I DISPOSITIVI</p>}{!complete.length&&<p className="rg-muted">Per aggiungere anche l'archivio completo di 4.972 articoli, importa Catalogo_220V.json su questo browser.</p>}{scope==='catalogo'&&<div className="rg-context"><label>AMBIENTE DI LAVORO<select value={currentEnv?.id||''} onChange={e=>chooseEnv(e.target.value)}><option value="">TUTTI I MATERIALI DEL CATALOGO</option>{envs.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{currentEnv&&<label>CARRELLO DEL CATALOGO<select value={currentCart?.id||''} onChange={e=>chooseCart(e.target.value)}><option value="">TUTTE LE TIPOLOGIE</option>{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</div>}{scope==='catalogo'&&currentEnv&&currentEnv.carts.length<=15&&<div className="rg-chips">{[...currentEnv.carts].sort((a,b)=>cmp.compare(a.name,b.name)).map(c=><button type="button" className={'rg-chip'+(cart===c.id?' rg-active':'')} key={c.id} aria-pressed={cart===c.id} onClick={()=>chooseCart(cart===c.id?'':c.id)}>{c.name}</button>)}</div>}</details>}
  <div className="rg-layout rg-simple-layout" id="rg-work-results" style={{scrollMarginTop:100}}>
    {filtersOpen&&treeSearchVisible&&(!personalMode||editCart)&&<div className="rg-panel rg-filter-drawer"><div className="rg-title"><h3>FILTRI</h3><button type="button" className="rg-btn rg-light" onClick={()=>setFiltersOpen(false)}>CHIUDI FILTRI</button></div>
     {docMode&&<div className="rg-doc-filters">
     <SearchField label={scope==='carrelli'?'NOME CARRELLO / FORNITORE':'NUMERO BOLLA / NOME'} value={docFilters.name} onChange={v=>setDocFilter('name',v)} options={sortByLabels(matchingDocs.map(d=>d.title))}/>
     <SearchField label="CREATORE" value={docFilters.creator} onChange={v=>setDocFilter('creator',v)} options={sortByLabels(matchingDocs.map(d=>d.creator))}/>
     <div className="rg-date-fields"><label>DATA DA<input type="date" value={docFilters.dateFrom} onChange={e=>setDocFilter('dateFrom',e.target.value)}/></label><label>DATA A<input type="date" value={docFilters.dateTo} onChange={e=>setDocFilter('dateTo',e.target.value)}/></label></div>
     {docFilters.dateFrom&&docFilters.dateTo&&docFilters.dateFrom>docFilters.dateTo&&<p className="rg-muted">La data iniziale deve precedere quella finale.</p>}
     {scope==='carrelli'&&<div className="rg-filter"><label>TIPO CARRELLO<select value={docFilters.cartType} onChange={e=>setDocFilter('cartType',e.target.value)}><option value="">TUTTI</option><option value="fisso">FISSI</option><option value="cliente">CLIENTE / IMPORTATI</option></select></label></div>}
    </div>}
    {(families.length>1||familyFilter!==null)&&<div className="rg-filter"><label>TIPO DI MATERIALE<input type="search" value={familyText} placeholder="SCRIVI O SCEGLI..." onChange={e=>typeFamily(e.target.value.toUpperCase())}/></label><div className="rg-chips">{familyOptions.slice(0,expanded.family?undefined:8).map(f=><button type="button" className={'rg-chip'+(norm(familyText)===norm(f)?' rg-active':'')} key={f} onClick={()=>typeFamily(f,true)}>{f}</button>)}{familyOptions.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,family:!p.family}))}>{expanded.family?'MENO':'ALTRI TIPI'}</button>}{familyText&&<button type="button" className="rg-chip" onClick={()=>typeFamily('')}>TUTTI I TIPI</button>}</div></div>}
    {fieldKeys.map(k=>{
     const compatible=familyRows.filter(r=>activeFilters.every(([key,v])=>key===k||rowMatch(r,key,v))),opts=uniqueValues(compatible.map(r=>r.attributes[k])).sort(cmp.compare),typed=filters[k]?.value||'',shown=opts.filter(v=>!typed||rowMatch({attributes:{[k]:v}},k,{value:typed})),list=expanded[k]?shown:shown.slice(0,8)
     if(!opts.length&&!typed)return null;const label=labels[k]||data?.labels?.[k]||k
     return <div key={k} className="rg-filter"><label>{label.toUpperCase()}<input aria-label={label} type="search" autoComplete="off" placeholder="SCRIVI O SCEGLI..." value={typed} onChange={e=>setFilter(k,e.target.value.toUpperCase())}/></label><div className="rg-chips">{list.map(v=><button type="button" className={'rg-chip'+(filters[k]?.exact&&typed===v?' rg-active':'')} aria-pressed={!!filters[k]?.exact&&typed===v} key={v} onClick={()=>setFilter(k,typed===v&&filters[k]?.exact?'':v,true)}>{v}</button>)}{shown.length>8&&<button type="button" className="rg-chip" onClick={()=>setExpanded(p=>({...p,[k]:!p[k]}))}>{expanded[k]?'MENO':'ALTRI '+(shown.length-8)}</button>}</div></div>
    })}
   </div>}
    {showResults&&<div className="rg-panel rg-results">
    {docMode&&<div className="rg-document-block"><div className="rg-title"><h3>{scope==='bolle'?'BOLLE TROVATE':'CARRELLI TROVATI'}</h3><strong className="rg-count">{matchingDocs.length} / {sourceDocs.length} {scopeLabel[scope]}</strong></div>
     {openDoc?<div className="rg-open-doc"><button type="button" className="rg-btn rg-light" onClick={()=>setDocId('')}>‹ {scope==='bolle'?'TUTTE LE BOLLE':'TUTTI I CARRELLI'}</button><div><b>{openDoc.title}</b><small>{formatDate(docDate(openDoc))}{openDoc.creator?' · '+openDoc.creator:''} · {openDoc.matches.length}/{openDoc.items.length} RIGHE</small></div>{text(q)||familyFilter?.value||activeFilters.length||only?<button type="button" className="rg-btn rg-light" onClick={()=>{setQ('');setOnly(false);clearTechnical()}}>MOSTRA TUTTO IL DOCUMENTO</button>:null}</div>:<>
      <div className="rg-doc-list">{matchingDocs.slice(0,docLimit).map(d=><button key={d.id} type="button" className="rg-doc-card" onClick={()=>{setDocId(d.id);setLimit(50)}}><span><b>{d.title}</b><small>{formatDate(docDate(d))}{d.creator?' · '+d.creator:''}{d.numero_ddt&&d.title!==d.numero_ddt?' · DDT '+d.numero_ddt:''}</small></span><strong className="rg-count">{d.matches.length}/{d.items.length}</strong></button>)}</div>
      {matchingDocs.length>docLimit&&<button type="button" className="rg-btn rg-light" onClick={()=>setDocLimit(n=>n+25)}>MOSTRA {scope==='bolle'?'ALTRE BOLLE':'ALTRI CARRELLI'}</button>}
      {!matchingDocs.length&&!sources.loading&&<p className="rg-empty">Nessun documento contiene i materiali cercati con questi filtri.</p>}
     </>}
    </div>}
    <div className="rg-title"><h3>{idleRecent?'ULTIMI 50 MATERIALI IMPORTATI DALLE BOLLE':'MATERIALI TROVATI'}</h3><strong className="rg-count">{results.length} ARTICOLI</strong></div>
    <div className="rg-tools"><button type="button" className="rg-btn rg-light" onClick={directMode?()=>directSetMaterials(results.map(r=>r.key),true):selectAll} disabled={!results.length||(directMode&&!directEditable)}>SPUNTA RISULTATI</button><button type="button" className="rg-btn rg-light" onClick={()=>directMode?directSetMaterials(results.map(r=>r.key),false):setSelected({})} disabled={directMode?!directEditable||!results.some(r=>!directExcluded.has(r.key)):!selectedCount}>{directMode?'DESELEZIONA RISULTATI':'DESELEZIONA'}</button></div>
    {workChoice&&workFamily&&<div className="rg-tools"><p className="rg-muted">{workFamily.name}{workCart?' · '+workCart.name:''}{workChoice.device?' · '+workChoice.device:''}</p>{workChoice.family!=='26'&&<button type="button" className="rg-btn rg-light" onClick={()=>{setWorkTarget({name:workFamily.name,cart:workCart?.name||''});setWorkChoice(null);setWorkNotice('');setScope('all');setQ('');setEnv('');setCart('');clearTechnical()}}>CERCA E COLLEGA MATERIALI</button>}</div>}{workTarget&&<p className="rg-msg">COLLEGAMENTO ASSISTITO A {workTarget.name}{workTarget.cart?' · '+workTarget.cart:''}: cerca, spunta gli articoli e usa SALVA COME CARRELLO DEL CATALOGO.</p>}
    {stockCheckMode&&<p className="rg-msg">MODALITÀ VERIFICA SAN VENDEMIANO: gli articoli non confermati non sono selezionabili. Apri Sonepar e conferma solo la disponibilità effettiva per il ritiro.</p>}
    {!results.length&&!sources.loading&&<p className="rg-empty">{workChoice&&!workFamily?.keys.length?'Carrelli da completare: non sono stati trovati articoli salvati e verificati per questo sottoambiente. I carrelli originali rimangono intatti.':'Nessun materiale corrispondente. Azzera i filtri o cambia fonte.'}</p>}
    {results.slice(0,limit).map(r=><article key={r.key} className={'rg-product'+((directMode?!directExcluded.has(r.key):selected[r.key])?' rg-selected':'')}><input type="checkbox" aria-label={'Seleziona '+(r.code||r.description)} checked={directMode?!directExcluded.has(r.key):!!selected[r.key]} disabled={directMode?!directEditable:!selectable(r)} onChange={e=>directMode?directSetMaterials([r.key],e.target.checked):toggle(r)}/><ProductPhoto row={r}/><div className="rg-desc"><strong>{r.code||'SENZA CODICE'}</strong><b>{uniq([r.brand,...(r.fields||[]).filter(k=>k!=='brand').map(k=>r.attributes[k]).filter(Boolean)]).filter(Boolean).slice(0,5).join(' · ')}</b><span>{r.description}</span>{linksByCode.has(r.code)&&<a href={linksByCode.get(r.code)} target="_blank" rel="noopener noreferrer" style={{color:"#21647d",fontWeight:650}}>SCHEDA SONEPAR</a>}{scope==='catalogo'&&workChoice?.family==='26'&&pickupDetails.has(r.code)&&<small className="rg-muted">RITIRO SAN VENDEMIANO: {pickupDetails.get(r.code).quantity} PZ · {formatDate(pickupDetails.get(r.code).available_on)}</small>}{stockCheckMode&&!isShelfVerified(effectiveWorkStock,r.code)&&<button type="button" className="rg-chip" onClick={()=>confirmStock(r)}>CONFERMA RITIRO SAN VENDEMIANO</button>}{(r.packLabel||r.multiplier||r.unit)&&<small>{[r.packLabel,r.multiplier,r.unit].filter(Boolean).join(' · ')}</small>}{r.document&&<small>{r.document.title} · {formatDate(docDate(r.document))}{r.originalQty!=null?' · Q.TÀ DOCUMENTO: '+r.originalQty:''}</small>}<div className="rg-origin-list">{r.origins?.map(o=><span className="rg-origin" key={o}>{scopeLabel[o]}</span>)}</div><span className={'rg-badge '+(r.purchase==='yes'?'rg-yes':'')}>{r.purchase==='yes'?'GIÀ ACQUISTATO':r.purchase==='no'?'NON ACQUISTATO':'ACQUISTO DA VERIFICARE'}</span>{onInsert&&existingCodes.has(r.key)&&<small className="rg-muted">GIÀ NELL’INTERVENTO</small>}</div>{!directMode&&<label className="rg-qty">Q.TÀ<input type="number" min="0.001" max="1000000" step="any" inputMode="decimal" aria-label={'Quantità '+(r.code||r.description)} disabled={!selectable(r)} value={selected[r.key]?.qty??initialQty(r)} onChange={e=>qty(r,e.target.value)} onFocus={e=>e.target.select()}/></label>}</article>)}
    {results.length>limit&&<button className="rg-btn rg-light" type="button" onClick={()=>setLimit(n=>n+50)}>MOSTRA ALTRI MATERIALI</button>}
   </div>}
  </div>
  {directMode&&directSource&&!directReview&&<div className="rg-direct-bottom"><b>{directKept.length} MATERIALI DA CONSERVARE SU {directSource.keys.length}</b><button type="button" className="rg-btn rg-green" disabled={!directEditable||!directKept.length} onClick={confirmDirectCart}>{directMoved.has(directSource.id)?'GIÀ PRESENTE IN QUESTO AMBIENTE':'CONFERMA CARRELLO ('+directKept.length+' DI '+directSource.keys.length+')'}</button></div>}
  {selectedCount>0&&!directMode&&!treeBuilder&&(!treeEditing||treePick)&&<div className="rg-summary rg-selection-sticky"><div className="rg-title"><strong>{selectedCount} MATERIALI SELEZIONATI</strong><button type="button" className="rg-btn rg-light" onClick={()=>setExpanded(p=>({...p,picked:!p.picked}))}>{expanded.picked?'NASCONDI':'VEDI SELEZIONATI'}</button></div>{expanded.picked&&<div className="rg-picked">{selectedRows.map(r=><div key={r.key}><span><b>{r.code}</b> {r.description}</span><input type="number" step="any" min="0.001" aria-label={'Quantità selezionata '+r.code} value={r.qty} onChange={e=>qty(r,e.target.value)}/><button type="button" className="rg-chip" aria-label={'Togli '+r.code} onClick={()=>toggle(r)}>×</button></div>)}</div>}{onInsert&&!treePick&&<label className="rg-check"><input type="checkbox" checked={merge} onChange={e=>setMerge(e.target.checked)}/> SOMMA LE QUANTITÀ DEI CODICI GIÀ PRESENTI</label>}<div className="rg-tools">{treePick&&<button type="button" className="rg-btn rg-green" disabled={fileArchive.busy} onClick={addTreeSelection}>AGGIUNGI ALLA CARTELLA ({selectedCount})</button>}{onInsert&&!treePick&&<button type="button" className="rg-btn rg-green" disabled={disabled||!valid||saving} onClick={submit}>INSERISCI NELL’INTERVENTO</button>}{!personalMode&&!treeEditing&&!treeOperational&&<button type="button" className="rg-btn rg-primary" disabled={saving||sources.loading} onClick={()=>{setSaveEnv(workFamily?.name||workTarget?.name||currentEnv?.name||'');setSaveCart(workCart?.name||workTarget?.cart||'');setSaveOpen(v=>!v)}}>SALVA COME CARRELLO DEL CATALOGO</button>}</div>{saveOpen&&!personalMode&&!treeEditing&&!treeOperational&&<div className="rg-context"><label>AMBIENTE ESISTENTE O NUOVO<input value={saveEnv} onChange={e=>setSaveEnv(e.target.value.toUpperCase())} list="rg-envs-save" placeholder="ES. MOTORI CANCELLO" maxLength={100} disabled={saving}/><datalist id="rg-envs-save">{envs.map(e=><option key={e.id} value={e.name}/>)}</datalist></label><label>NOME NUOVO CARRELLO<input value={saveCart} onChange={e=>setSaveCart(e.target.value.toUpperCase())} placeholder="ES. MOTORI INTERRATI" maxLength={120} disabled={saving}/></label><button type="button" className="rg-btn rg-primary" disabled={saving||!valid||!text(saveEnv)||!text(saveCart)} onClick={saveCatalogCart}>{saving?'SALVATAGGIO…':'SALVA ONLINE'}</button><button type="button" className="rg-btn rg-light" disabled={saving} onClick={()=>setSaveOpen(false)}>ANNULLA</button></div>}{!valid&&<p className="rg-msg">Controlla le quantità.</p>}</div>}
 </section>
 return createPortal(page,document.body)
}
