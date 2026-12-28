import {hash,read,write} from './core.mjs'

export function find(projects,kind,pid,id) {
  const project=projects.find(p=>p.id===pid)
  if(kind==='projects')return project
  return project?.[kind]?.find(x=>x.id===id)
}
export async function fingerprint(kind,item) {
  if(!item)return null
  const fields={
    projects:['title'],docs:['title','content','docType','status','parentId'],
    characters:['name','alias','role','summary','tags','fields','portraitId','x','y'],
    relationships:['fromId','toId','type','description','directed']
  }
  return hash(JSON.stringify(fields[kind].map(k=>item[k]??null)))
}
export function blankProject(id,title) {
  return {id,title,sections:['notes','research','characters'],docs:[],characters:[],relationships:[],images:{}}
}
export function newState(){
  return {data:{rev:0,projects:[]},pending:{},history:{},trash:[]}
}
// Only a desktop acknowledgement may remove changes from local storage.
// An older desktop can still read pages, but cannot silently discard edits.
export function materialize(state){
  const projects=state.data.projects.map(p=>({...p,docs:[...p.docs],characters:[...p.characters],
    relationships:[...p.relationships],images:{...p.images}}))
  const incoming=(state.data.queue||[]).filter(op=>!state.pending[op.id])
  for(const op of [...incoming,...Object.values(state.pending)]){
    const {kind,id,pid,value}=op
    const p=projects.find(x=>x.id===pid)
    if(kind==='projects'){
      if(!p)projects.push(blankProject(id,value.title))
      else p.title=value.title
      continue
    }
    if(!p)continue
    const i=p[kind].findIndex(x=>x.id===id)
    if(!value){if(i!==-1)p[kind].splice(i,1);continue}
    if(i===-1)p[kind].push(value)
    else p[kind][i]=value
    Object.assign(p.images,op.images)
  }
  return projects
}

export function stage(state,kind,pid,id,value,images={}){
  const prev=state.pending[id]
  const item=find(state.data.projects,kind,pid,id)
  if(!value&&!item&&!prev?.sent){
    delete state.pending[id]
    return
  }
  state.pending[id]={kind,pid,id,uid:crypto.randomUUID(),value,
    images:{...prev?.images,...images},before:prev?prev.before:item&& (kind==='projects'?{title:item.title}:item),
    sent:prev?.sent}
}
export async function exchange(state,rpc){
  const data=await read(rpc,state.device)
  if(data.rev<state.data.rev)throw Error('النسخة على الخادم أقدم من نسخة الجهاز')
  const pending={...state.pending}
  const ack=new Set(data.accepted||[])
  const queue=[...(data.queue||[])]
  let dirty=false
  for(const [id,op] of Object.entries(pending)){
    if(ack.has(op.uid)){delete pending[id];continue}
    if(queue.some(x=>x.uid===op.uid))continue
    const {kind,pid,value,images,uid}=op
    const last=op.sent
    const before=last&&(ack.has(last.uid)||queue.some(x=>x.uid===last.uid))?last.value:op.before
    const base=await fingerprint(kind,before)
    queue.push({id,kind,pid,value,images,uid,base})
    pending[id]={...op,sent:{uid,value}}
    dirty=true
  }
  if(dirty){
    data.queue=queue
    data.rev=await write(rpc,state.device,data)
  }
  if(!state.device.google)delete data.queue
  return {...state,data,pending}
}

