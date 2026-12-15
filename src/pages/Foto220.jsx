import {useState} from 'react'
import indice from './foto220.json'

const numero = codice => indice[String(codice ?? '').trim().toUpperCase()]
export const haFoto = codice => Number.isInteger(numero(codice))

export default function Foto220({codice, size=54}) {
  const n=numero(codice)
  const [errore,setErrore]=useState(null)
  if(!Number.isInteger(n) || errore===n) return null
  return <span style={{display:'inline-block',width:size,height:size,flexShrink:0,overflow:'hidden',verticalAlign:'middle',borderRadius:7,background:'white',marginRight:6}}>
    <img alt={'Foto '+codice} loading="lazy" decoding="async" onError={()=>setErrore(n)}
      src={'/foto220/v1/'+Math.floor(n/64)+'.webp'}
      style={{width:size*8,height:size*8,maxWidth:'none',maxHeight:'none',display:'block',transform:'translate('+(-(n%8)*12.5)+'%,'+(-Math.floor(n%64/8)*12.5)+'%)'}}/>
  </span>
}
