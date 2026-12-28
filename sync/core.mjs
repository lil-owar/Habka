import nacl from 'tweetnacl'
const bytes = s => new TextEncoder().encode(s)
const parse = a => {
  if (!a) throw Error('تعذّر التحقق من سلامة البيانات')
  return JSON.parse(new TextDecoder().decode(a))
}
export function b64(a) {
  let s = ''
  for (let i=0;i<a.length;i+=8192) s+=String.fromCharCode(...a.subarray(i,i+8192))
  return btoa(s)
}
const decode = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0))
export async function hash(s) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(s))),x=>x.toString(16).padStart(2,'0')).join('')
}
export const fresh = () => b64(nacl.randomBytes(32))
export const owner = () => ({id:crypto.randomUUID(),token:fresh(),key:fresh()})
export function seal(data,key) {
  const nonce=nacl.randomBytes(24)
  return b64(nonce)+b64(nacl.secretbox(bytes(JSON.stringify(data)),nonce,decode(key)))
}
export function open(data,key) {
  return parse(nacl.secretbox.open(decode(data.slice(32)),decode(data.slice(0,32)),decode(key)))
}
export function transport(config) {
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(config.url)||!/^sb_publishable_[\w-]+$/.test(config.api))
    throw Error('راجع إعدادات الاتصال')
  return async (op,args)=>{
    const res=await fetch(config.url+'/rest/v1/rpc/habka_sync',{
      method:'POST',headers:{apikey:config.api,'Content-Type':'application/json'},
      body:JSON.stringify({op,args}),signal:AbortSignal.timeout(25000),redirect:'error',credentials:'omit'
    })
    if(!res.ok) throw Error('تعذر الاتصال بالمكتبة. راجع الصلاحيات أو أعد المزامنة.')
    return res.json()
  }
}
export const auth = ({id,token})=>({id,token})
export async function read(rpc,device) {
  if(rpc.pull)return rpc.pull()
  const {rev,payload}=await rpc('read',auth(device))
  if(!rev && !payload) return {rev:0,projects:[]}
  const data=open(payload,device.key)
  if(data.id!==device.id||data.rev!==rev||!Array.isArray(data.projects)) throw Error('بيانات غير متطابقة')
  return data
}
export function write(rpc,device,data) {
  if(rpc.push)return rpc.push(data)
  const payload=seal({...data,id:device.id,rev:data.rev+1},device.key)
  if(payload.length>12000000) throw Error('تخطت المكتبة حد النسخة التجريبية (12 ميجابايت بعد التشفير)')
  return rpc('write',{...auth(device),rev:data.rev,payload})
}
export async function invite(rpc,device,config) {
  const keys=nacl.box.keyPair(), invite=crypto.randomUUID()
  const args={...auth(device),invite}
  await rpc('invite',args)
  return {
    qr:JSON.stringify({app:'habka1',config,invite,pub:b64(keys.publicKey)}),
    pending:async()=> (await rpc('pending',args)).request,
    approve:async request=>{
      const nonce=nacl.randomBytes(24)
      const box=nacl.box(bytes(JSON.stringify({id:device.id,key:device.key,hash:request.hash})),nonce,decode(request.publicKey),keys.secretKey)
      await rpc('approve',{...args,hash:request.hash,reply:b64(nonce)+b64(box)})
    }
  }
}
export const code=async r=>(await hash(r.publicKey+r.hash)).slice(0,10).toUpperCase()
export async function join(rpc,{invite,pub}) {
  const keys=nacl.box.keyPair(),token=fresh()
  const req={hash:await hash(token),publicKey:b64(keys.publicKey)}
  await rpc('join',{invite,...req})
  return {code:await code(req),collect:async()=>{
    const {reply}=await rpc('collect',{invite,token})
    if(!reply) return null
    const data=parse(nacl.box.open(decode(reply.slice(32)),decode(reply.slice(0,32)),decode(pub),keys.secretKey))
    if(data.hash!==req.hash) throw Error('الجهاز غير مطابق')
    return {id:data.id,key:data.key,token}
  }}
}
export const digest = d=>hash(JSON.stringify([d.title,d.content]))
// Keep an independent draft per phone until the desktop acknowledges it.
export async function submit(data,changes) {
  for(const draft of Object.values(changes)) {
    const p=data.projects.find(p=>p.id===draft.projectId)
    if(!p||!p.docs.some(d=>d.id===draft.id)) throw Error('الصفحة غير موجودة. احتفظ بالمسودة المحلية.')
    p.drafts??={}
    p.drafts[draft.uid]=draft
  }
  return data
}
export async function applyDraft(store,draft,allowed=()=>true) {
  const doc=await store.getDocument(draft.id)
  if(doc.projectId!==draft.projectId || doc.kind!=='document') throw Error('الصفحة غير متطابقة')
  const current=await digest(doc)
  if(current===await digest(draft)) return
  if(current===draft.base) {
    if(!allowed())throw Error('توقفت المزامنة عند فتح المحرر')
    await store.saveDocument(doc.id,{expectedUpdate:doc.updatedAt,title:draft.title,content:draft.content})
    return
  }
  const name=draft.title+' · نسخة الهاتف '+draft.uid.slice(0,8)
  for(const other of await store.listDocuments(doc.projectId)) {
    if(other.title===name && JSON.stringify((await store.getDocument(other.id)).content)===JSON.stringify(draft.content)) return
  }
  if(!allowed())throw Error('توقفت المزامنة عند فتح المحرر')
  await store.createDocument({projectId:doc.projectId,area:doc.area,parentId:doc.parentId,title:name,content:draft.content})
  return true
}
