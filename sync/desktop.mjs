import {digest,read,write,applyDraft,b64} from './core.mjs'

import {find,fingerprint} from './changes.mjs'
async function picture(src) {
  const res=await fetch(src)
  if(!res.ok) throw Error('تعذر تحميل صورة من المكتبة')
  const blob=await res.blob()
  if(!/^image\/(png|jpeg|gif|webp)$/.test(blob.type))throw Error('نوع الصورة غير مدعوم')
  return 'data:'+blob.type+';base64,'+b64(new Uint8Array(await blob.arrayBuffer()))
}
export async function snapshot(store) {
  const projects=[]
  for(const project of await store.listProjects()){
    const docs=[],images={}
    for(const meta of await store.listDocuments(project.id)){
      const doc=await store.getDocument(meta.id)
      for(const [src] of JSON.stringify(doc.content).matchAll(/mihbar-asset:\/\/a\/[0-9a-f-]{36}/g)){
        images[src]??=await picture(src)
      }
      docs.push({...doc,base:await digest(doc)})
    }
    const cast=await store.listCharacters(project.id)
    for(const c of cast.characters) if(c.portraitId)c.portrait=await picture('mihbar-asset://a/'+c.portraitId)
    projects.push({...project,...cast,docs,images})
  }
  return projects
}
let active=false
export async function syncDesktop(rpc,device,store,allowed=()=>true) {
  if(active)throw Error('المزامنة جارية بالفعل')
  active=true
  try{return await exchange(rpc,device,store,allowed)}
  finally{active=false}
}
async function exchange(rpc,device,store,allowed) {
  const data=await read(rpc,device)
  const local=await store.listProjects()
  const missing=data.projects.filter(p=>!local.some(x=>x.id===p.id))
  if(missing.length&&device.google&&allowed())await store.recoverLibrary(missing,true)
  else if(missing.length)throw Error('مشروع مفقود محليًا. استعده من السلة أو من نسخة احتياطية قبل المزامنة.')
  let conflicts=0
  for(const p of data.projects){
    for(const d of Object.values(p.drafts||{})){
      if(!allowed())return 0
      if(await applyDraft(store,d,allowed)) conflicts++
    }
  }
  const accepted=new Set(data.accepted||[])
  for(const op of data.queue||[]){
    if(accepted.has(op.uid))continue
    const prior=find(await snapshot(store),op.kind,op.pid,op.id)
    const current=await fingerprint(op.kind,prior)
    const same=current===await fingerprint(op.kind,op.value)
    const conflict=!!prior&&current!==op.base&&!same
    if(!allowed())return 0
    if(!same)await store.acceptMobile(op,conflict,prior||null)
    if(conflict)conflicts++
    accepted.add(op.uid)
  }
  const projects=await snapshot(store)
  if(!allowed())return 0
  if(data.queue?.length||JSON.stringify(projects)!==JSON.stringify(data.projects))
    await write(rpc,device,{projects,rev:data.rev,accepted:[...accepted].slice(-1000)})
  return conflicts
}
