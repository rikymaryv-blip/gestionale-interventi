import {useState} from 'react'
import indice from './foto220.json'
import extra from './foto220-extra.json'

const key = codice => String(codice ?? '').trim().toUpperCase()
const numero = codice => indice[key(codice)]
export const fotoSupplementare = codice => extra[key(codice)]?.photo || ''
export const haFoto = codice => Number.isInteger(numero(codice)) || !!fotoSupplementare(codice)
const box = size => ({display:'inline-block',width:size,height:size,flexShrink:0,overflow:'hidden',verticalAlign:'middle',borderRadius:7,background:'white',marginRight:6})

export default function Foto220({codice, size=54, onUnavailable}) {
  const n=numero(codice), remote=fotoSupplementare(codice)
  const [errore,setErrore]=useState(null), [remoteError,setRemoteError]=useState('')
  if(Number.isInteger(n) && errore!==n) return <span style={box(size)}>
    <img alt={'Foto '+codice} loading="lazy" decoding="async" onError={()=>{setErrore(n);if(!remote)onUnavailable?.()}}
      src={'/foto220/v1/'+Math.floor(n/64)+'.webp'}
      style={{width:size*8,height:size*8,maxWidth:'none',maxHeight:'none',display:'block',transform:'translate('+(-(n%8)*12.5)+'%,'+(-Math.floor(n%64/8)*12.5)+'%)'}}/>
  </span>
  if(remote && remoteError!==remote) return <span style={box(size)}>
    <img alt={'Foto '+codice} loading="lazy" decoding="async" referrerPolicy="no-referrer" src={remote}
      onError={()=>{setRemoteError(remote);onUnavailable?.()}} style={{width:size,height:size,objectFit:'contain',display:'block'}}/>
  </span>
  return null
}
