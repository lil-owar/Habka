import './key'
import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Capacitor} from '@capacitor/core'
import {App as NativeApp} from '@capacitor/app'
import {login,logout,channel} from '../sync/google.mjs'
import {ArrowRight,BookOpen,NotebookPen,Users,Network,Settings,Search,Plus,RefreshCw,Library,Trash2,ChevronLeft,CloudOff,Feather,Share2,Cloud,BookMarked,Pencil} from 'lucide-react'

import {stage,materialize,newState,exchange} from '../sync/changes.mjs'
import {persist,load} from '../sync/local.mjs'
import {setLanguage} from '../src/lib/i18n'
import {Writer,Sheet,words,textOf,wordFile} from './tools'
import {Profile,avatar,MapView} from './people'
import '@fontsource/amiri/400.css'
import '@fontsource/amiri/700.css'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/literata/400.css'
import '@fontsource/eb-garamond/400.css'
import '@fontsource/lora/400.css'
import '@fontsource/inter/400.css'
import '../src/content.css'
import './style.css'

setLanguage('ar')
const tabs=[['manuscript','الفصول',BookOpen],['notes','ملاحظات',NotebookPen],['research','أبحاث',BookMarked],['cast','الشخصيات',Users],['map','الخريطة',Network]]
const uuid=()=>crypto.randomUUID()
const names={projects:'مشروع',manuscript:'فصل',notes:'ملاحظة',research:'بحث',cast:'شخصية',section:'قسم'}
const count=p=>p.docs.reduce((n,d)=>n+words(d),0)

const empty={type:'doc',content:[{type:'paragraph'}]}
function App(){
  const [state,set]=useState(),[notice,msg]=useState(''),[busy,wait]=useState(false)
  const [pid,choose]=useState(''),[tab,go]=useState('manuscript'),[page,show]=useState(null)
  const [sheet,popup]=useState(''),[query,search]=useState(''),[title,type]=useState('')
  const lock=useRef(false),seq=useRef(0),last=useRef(null),current=useRef()
  current.current=state
  const projects=state?materialize(state):[]
  const p=projects.find(x=>x.id===pid)
  const close=()=>{popup('');type('')}
  const nav=fn=>{fn();search('');window.scrollTo(0,0)}
  async function run(fn){
    if(lock.current)return
    lock.current=true;wait(true)
    try{await fn()}catch(e){msg(navigator.onLine?e.message:'بدون إنترنت · التعديلات على الجهاز')}
    finally{lock.current=false;wait(false)}
  }
  function commit(next){
    const n=++seq.current
    current.current=next;set({...next});msg('جارٍ الحفظ…')
    persist(next).then(()=>{if(n===seq.current)msg('محفوظ على الهاتف')})
      .catch(()=>{if(n===seq.current)msg('تعذر الحفظ · لا تغلق التطبيق')})
  }
  async function synchronize(s=current.current){
    if(!s.device||!navigator.onLine){msg('المكتبة محلية');return}
    const n=++seq.current
    msg('مزامنة…')
    const next=await exchange(s,channel(s.device))
    if(seq.current!==n)return
    await persist(next)
    if(seq.current!==n)return
    set(next);current.current=next
    msg(Object.keys(next.pending).length?'تم الرفع · بانتظار مزامنة الكمبيوتر':'تمت المزامنة')
  }
  useEffect(()=>{load().then(s=>{if(s?.device&&!s.device.google){s={...s,legacy:s.device,device:null}};set(s||newState());if(s?.device&&navigator.onLine)run(()=>synchronize(s))})
    .catch(()=>msg('تعذّر فتح المكتبة المشفّرة'))},[])
  useEffect(()=>{
    if(!state?.device||page||sheet)return
    const sync=()=>{if(!document.hidden&&navigator.onLine)run(()=>synchronize())}
    const t=setInterval(sync,60000)
    window.addEventListener('online',sync)
    document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(t);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync)}
  },[!!state?.device,page,sheet])
  function back(){
    const dialog=document.querySelector('dialog[open]')
    if(dialog){dialog.dispatchEvent(new Event('cancel',{cancelable:true}));return}
    if(page){nav(()=>show(null));last.current=null;if(state.device&&navigator.onLine)run(()=>synchronize());return}
    if(pid){nav(()=>choose(''));return}
    NativeApp.minimizeApp()
  }
  useEffect(()=>{
    if(!Capacitor.isNativePlatform())return
    const listener=NativeApp.addListener('backButton',()=>{if(!lock.current)back()})
    return ()=>{listener.then(x=>x.remove())}
  },[page,pid,sheet,!!state?.device])
  async function signIn(){
    const device=await login(state.device?.id||state.bound)
    const rpc=channel(device)
    const remote=await rpc.pull()
    const next={...state,device,bound:device.id,data:remote,pending:{...state.pending}}
    delete next.config
    for(const p of state.data.projects){
      if(remote.projects.some(x=>x.id===p.id))continue
      const local=materialize(state).find(x=>x.id===p.id)
      if(!local)continue
      const additions={}
      const init={data:{projects:[]},pending:additions}
      stage(init,'projects',p.id,p.id,{id:p.id,title:local.title})
      for(const kind of ['docs','characters','relationships']){
        for(const x of local[kind])stage(init,kind,p.id,x.id,x,kind==='docs'?
          Object.fromEntries(Object.entries(local.images).filter(([src])=>JSON.stringify(x.content).includes(src))):{})
      }
      for(const id of Object.keys(additions))delete next.pending[id]
      next.pending={...additions,...next.pending}
    }
    await persist(next);set(next);current.current=next
    await synchronize(next);close()
  }
  async function signOut(){
    await logout()
    const next={...state,bound:state.device.id,device:null}
    await persist(next);set(next);current.current=next;msg('تم تسجيل الخروج والمكتبة متاحة محليًا')
  }
  if(!state)return <main>{notice||'حبكة…'}</main>
  const save=(kind,value,images)=>{
    const s=current.current
    stage(s,kind,kind==='projects'?value.id:value.projectId,value.id,value,images)
    commit(s)
  }
  function create(kind){
    const id=uuid(),name=title.trim()
    if(!name)return
    if(kind==='projects'){
      save(kind,{id,title:name});choose(id);go('manuscript')
    }else if(kind==='cast'){
      save('characters',{id,projectId:pid,name,alias:'',role:'',summary:'',fields:{},tags:[],portraitId:null,x:null,y:null})
      show({kind:'characters',id})
    }else if(kind==='rename'){
      save('projects',{id:pid,title:name})
    }else{
      const area=kind==='section'?tab:kind
      save('docs',{id,projectId:pid,area,parentId:null,kind:kind==='section'?'section':'document',
        title:name,status:'Draft',docType:area==='notes'?'Note':area==='research'?'Research':'Chapter',content:empty})
      if(kind!=='section')show({kind:'docs',id})
    }
    close();search('');window.scrollTo(0,0)
  }
  function remove(kind,x){
    if(!confirm('نقل إلى سلة الهاتف؟'))return
    const images=state.pending[x.id]?.images||{}
    const links=kind==='characters'?p.relationships.filter(r=>[r.fromId,r.toId].includes(x.id)):[]
    state.trash.unshift({kind,x,images,links})
    for(const r of links)stage(state,'relationships',pid,r.id,null)
    stage(state,kind,pid,x.id,null)
    if(page?.id===x.id)show(null)
    commit(state)
  }
  function restore(entry){
    const {kind,x,links,images}=entry
    const id=state.pending[x.id]&&!state.pending[x.id].sent?x.id:uuid()
    stage(state,kind,x.projectId,id,{...x,id},images)
    for(const r of links){
      const rid=uuid()
      stage(state,'relationships',x.projectId,rid,{...r,id:rid,fromId:r.fromId===x.id?id:r.fromId,toId:r.toId===x.id?id:r.toId})
    }
    state.trash=state.trash.filter(t=>t!==entry);commit(state)
  }
  const item=page&&p?.[page.kind].find(x=>x.id===page.id)
  if(item&&page.kind==='characters')return <main><Profile c={item} p={p} back={back} save={save} remove={remove} notice={notice}/></main>
  if(item)return <main><Writer key={item.id} doc={item} project={p} back={back} notice={notice} size={state.size||23}
    remove={()=>remove('docs',item)} history={state.history[item.id]||[]} change={(patch,images)=>{
      const s=current.current, old=s.pending[item.id]?.value||item
      if(patch.content&&(!last.current||Date.now()-last.current>180000)){
        const h=s.history[item.id]||[]
        s.history[item.id]=[{content:old.content,at:Date.now()},...h].slice(0,10);last.current=Date.now()
      }
      save('docs',{...old,...patch},images)
    }}/></main>
  const q=query.trim().toLowerCase(),matches=(...str)=>str.join(' ').toLowerCase().includes(q)
  const docs=p?.docs.filter(d=>q?matches(d.title,textOf(d.content)):d.area===tab)||[]
  const cast=p?.characters.filter(c=>matches(c.name,c.alias,c.role,c.summary,...Object.values(c.fields)))||[]
  const open=c=>nav(()=>show({kind:'characters',id:c.id}))
  const docRow=d=><button className="row" key={d.id} onClick={()=>nav(()=>show({kind:'docs',id:d.id}))}>
    <Feather/><span className="grow">{d.title||'صفحة'}<small>{words(d)} كلمة · {d.docType} {state.pending[d.id]?'•':''}</small></span><ChevronLeft/></button>
  const settings=<button aria-label="الإعدادات" onClick={()=>popup('settings')}><Settings/></button>
  return <main>
    <header>
      {p?<button aria-label="المكتبة" onClick={back}><ArrowRight/></button>:<strong className="brand"><Feather/> حبكة</strong>}
      <span className="grow"/>
      <button disabled={busy} aria-label="مزامنة" onClick={()=>state.device?run(()=>synchronize()):popup('settings')}>
        {state.device?<RefreshCw className={busy?'spin':''}/>:<Cloud/>}</button>
      {settings}
    </header>
    <div className="status" role="status">{notice||(state.device?'مكتبة مرتبطة':'مكتبة محلية · بدون حساب')}</div>
    <div inert={busy}>
      <div className="headline"><h1>{p?p.title:'مكتبتي'}</h1>
        {p&&<button aria-label="تعديل الاسم" onClick={()=>{type(p.title);popup('rename')}}><Pencil/></button>}</div>
      <small>{p?p.docs.filter(x=>x.kind==='document').length+' صفحة · '+count(p)+' كلمة':projects.length+' مشروع · '+projects.reduce((n,x)=>n+count(x),0)+' كلمة'}</small>
      {projects.length>0&&<label className="search"><Search/><input type="search" placeholder={p?'بحث في الصفحات والشخصيات':'بحث عن مشروع'} value={query} onChange={e=>search(e.target.value)}/></label>}
      {!p?<>{!projects.length&&<article className="welcome"><BookOpen size={55}/><h2>كل حكاية تبدأ بصفحة</h2><p>اكتب بدون حساب. تسجيل الدخول يزامن المكتبة ويحفظ مفتاحها في مساحة حبكة على Google Drive.</p>
        {!state.device&&<button onClick={()=>run(signIn)}>تسجيل الدخول باستخدام Google</button>}</article>}
        {projects.filter(x=>matches(x.title)).map((x,i)=><button className="book" key={x.id} onClick={()=>nav(()=>{choose(x.id);go('manuscript')})}>
          <span className={'cover color'+i%4}><Feather/><i>حـبـكـة</i></span>
          <span className="grow"><b>{x.title}</b><small>{x.docs.length} صفحة · {x.characters.length} شخصية</small><small>{count(x)} كلمة</small></span><ChevronLeft/></button>)}
        <button className="primary add" onClick={()=>popup('projects')}><Plus/> مشروع جديد</button>
      </>:<>
        <div className="group"><h2>{q?'نتائج البحث':tabs.find(x=>x[0]===tab)[1]}</h2><span className="grow"/>
          {tab==='manuscript'&&!q&&<button onClick={()=>popup('section')}>+ قسم</button>}
          {!q&&tab!=='map'&&<button className="primary" onClick={()=>popup(tab)}><Plus/>{names[tab]}</button>}</div>
        {q||tab!=='map'?<>
          {docs.filter(d=>q||!d.parentId||!docs.some(x=>x.id===d.parentId)).map(d=>d.kind==='section'?<div key={d.id}><h3>{d.title}</h3>{docs.filter(x=>!q&&x.parentId===d.id).map(docRow)}</div>:docRow(d))}
          {(q||tab==='cast')&&cast.map(c=><button className="row" key={c.id} onClick={()=>open(c)}>{avatar(c)}<span className="grow">{c.name}<small>{c.role||c.alias}</small></span><ChevronLeft/></button>)}
          {!docs.length&&!(q||tab==='cast'?cast.length:0)&&<p className="empty">{q?'لا توجد نتائج':'ابدأ بإضافة '+names[tab]+' من الزر أعلاه'}</p>}
        </>:<MapView p={p} open={open} save={save}/>}
        <nav>{tabs.map(([key,label,Symbol])=><button className={tab===key?'active':''} key={key} onClick={()=>nav(()=>go(key))}><Symbol/>{label}</button>)}</nav>
      </>}
    </div>
    {sheet&&<Sheet title={sheet==='settings'?'الإعدادات':sheet==='trash'?'سلة الهاتف':sheet==='rename'?'تعديل العنوان':names[sheet]+' جديد'} close={close}>
      {sheet==='settings'?<fieldset disabled={busy}>
        <small role="status">{notice}</small><p>تسجيل الدخول اختياري. تتم مزامنة المكتبة المحلية مع نفس حساب Google.</p>
        {state.device?<><strong>{state.device.email}</strong><p>{Object.keys(state.pending).length} تعديل بانتظار تأكيد الكمبيوتر</p>
          <button className="primary" disabled={busy} onClick={()=>run(()=>synchronize())}><RefreshCw/> مزامنة الآن</button><button onClick={()=>run(signOut)}>تسجيل الخروج والاحتفاظ بالملفات</button></>:
          <button className="primary" disabled={busy} onClick={()=>run(signIn)}>تسجيل الدخول باستخدام Google</button>}
        <label>حجم خط الكتابة · {state.size||23}<input type="range" min="16" max="36" value={state.size||23} onChange={e=>commit({...state,size:Number(e.target.value)})}/></label>
        <button onClick={()=>{document.body.classList.toggle('night');localStorage.theme=document.body.className}}>تبديل المظهر الفاتح والداكن</button>
        {p&&<button onClick={()=>wordFile(p.title,p.docs.filter(x=>x.area==='manuscript')).catch(()=>msg('تعذر التصدير'))}><Share2/> تصدير نص الفصول إلى Word</button>}
        <button onClick={()=>popup('trash')}><Trash2/> سلة الهاتف · {state.trash.length}</button>
      </fieldset>:sheet==='trash'?<>{!state.trash.length&&<p>السلة فارغة</p>}{state.trash.map(entry=><div className="row" key={entry.x.id}>{entry.x.name||entry.x.title||entry.x.type}<button onClick={()=>restore(entry)}>استرجاع</button></div>)}</>:
        <form onSubmit={e=>{e.preventDefault();create(sheet)}}><input autoFocus placeholder="اكتب الاسم" value={title} onChange={e=>type(e.target.value)}/><button className="primary" disabled={!title.trim()}>حفظ</button></form>}
    </Sheet>}
  </main>
}
document.body.className=localStorage.theme||''
createRoot(document.getElementById('root')).render(<App/>)
