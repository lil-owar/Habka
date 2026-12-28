import {get,set} from 'idb-keyval'
// A browser-bound, non-exportable wrapping key. Never persist plaintext drafts.
let provider
export function useKeyProvider(fn){provider=fn}
async function key() {
  if(provider)return provider()
  let k=await get('habka-wrap')
  if(!k) {
    k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    await set('habka-wrap',k)
  }
  return k
}
export async function load(name='habka-state') {
  const rec=await get(name)
  if(!rec) return null
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},await key(),rec.cipher)
  return JSON.parse(new TextDecoder().decode(raw))
}
let saving=Promise.resolve()
export function persist(state,name='habka-state') {
  const raw=new TextEncoder().encode(JSON.stringify(state))
  saving=saving.catch(()=>{}).then(async()=>{
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),raw)
    await set(name,{iv,cipher})
  })
  return saving
}

