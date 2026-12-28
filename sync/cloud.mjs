import {open,seal,hash} from './core.mjs'

const cache=new Map()
export const clearCloud=()=>cache.clear()
const invalid=()=>{throw Error('نسخة المزامنة غير مكتملة. أعد المحاولة دون حذف النسخة المحلية.')}

// Hash each page and picture independently. Only ciphertext goes to Supabase.
async function pack(data,device,previous){
  const pieces={}
  async function piece(item){
    const id=await hash(device.key+JSON.stringify(item))
    pieces[id]=previous[id]||seal({id,item},device.key)
    return id
  }
  async function walk(value){
    if(typeof value==='string'&&value.length>2048)return {ref:await piece(value)}
    if(value===null||typeof value!=='object')return value
    const rows=Array.isArray(value)?value:Object.entries(value)
    const entries=[]
    for(const entry of rows){
      if(Array.isArray(value))entries.push(await walk(entry))
      else if(entry[1]!==undefined)entries.push([entry[0],await walk(entry[1])])
    }
    const result=Array.isArray(value)?entries:{obj:entries}
    if(JSON.stringify(result).length>8192)return {ref:await piece(result)}
    return result
  }
  const tree=await walk(data)
  const manifest=seal({account:device.id,rev:data.rev,tree},device.key)
  if(manifest.length+JSON.stringify(pieces).length+Object.keys(pieces).length*2>60000000)
    throw Error('المكتبة تجاوزت ٦٠ ميجابايت مشفّرة. التعديلات محفوظة محليًا.')
  return {pieces,manifest}
}

function unpack(record,device){
  const {tree,account,rev}=open(record.manifest,device.key)
  if(account!==device.id||rev!==record.rev)invalid()
  const used={}
  function decode(v,depth=0){
    if(depth>128)invalid()
    if(v===null||typeof v!=='object')return v
    if(Array.isArray(v))return v.map(x=>decode(x,depth+1))
    if(v.ref){
      const encrypted=record.pieces[v.ref]
      if(!encrypted)invalid()
      const {id,item}=open(encrypted,device.key)
      if(id!==v.ref)invalid()
      used[id]=encrypted
      return decode(item,depth+1)
    }
    return Object.fromEntries(v.obj.map(([k,x])=>[k,decode(x,depth+1)]))
  }
  const data=decode(tree)
  if(data.rev!==rev||!Array.isArray(data.projects))invalid()
  return {data,pieces:used}
}

export function cloud(rpc,device){
  const index=device.id+':'+device.file
  return {
    async pull(){
      const head=await rpc('head')
      if(head?.file!==device.file)invalid()
      const old=cache.get(index)
      if(old?.data.rev===head.rev)return structuredClone(old.data)
      if(!head.rev)return {projects:[],rev:0}
      const result=await rpc('read',{cached:Object.keys(old?.pieces||{})})
      const row=unpack({...result,pieces:{...old?.pieces,...result.pieces}},device)
      cache.set(index,row)
      return structuredClone(row.data)
    },
    async push(input){
      const data=structuredClone({...input,rev:input.rev+1})
      const old=cache.get(index)
      if(input.rev&&input.rev!==old?.data.rev)invalid()
      const prev=old?.pieces||{}
      const {manifest,pieces}=await pack(data,device,prev)
      const changed=Object.fromEntries(Object.entries(pieces).filter(([id])=>!prev[id]))
      const removed=Object.keys(prev).filter(id=>!pieces[id])
      const rev=await rpc('write',{rev:input.rev,manifest,changed,removed})
      if(rev!==data.rev)invalid()
      cache.set(index,{data,pieces})
      return rev
    }
  }
}
