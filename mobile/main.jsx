import './key'
import {useMobileImages} from '../src/editor/ImageView'
import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BarcodeScanner,BarcodeFormat} from '@capacitor-mlkit/barcode-scanning'
import {useEditor,EditorContent} from '@tiptap/react'
import {extensions} from '../src/editor/extensions'
import {join,read,write,submit,transport,hash} from '../sync/core.mjs'
import {persist,load} from '../sync/local.mjs'
import '@fontsource/amiri/400.css'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import './style.css'

function Writer({doc,change,back,notice}) {
  const editor=useEditor({extensions,content:doc.content,textDirection:'auto',enableContentCheck:true,
    onContentError:()=>{throw Error('الصفحة تحتاج إصدارًا أحدث')},
    onUpdate:({editor})=>change({content:editor.getJSON()})})
  return <main><header><button onClick={back}>رجوع</button><small>{notice}</small></header>
    <input aria-label="عنوان الصفحة" defaultValue={doc.title} onChange={e=>change({title:e.target.value})}/>
    <EditorContent editor={editor}/>
    {editor&&<footer>{[['عريض','toggleBold'],['مائل','toggleItalic'],['تراجع','undo'],['إعادة','redo']].map(([label,fn])=>
      <button key={fn} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus()[fn]().run()}>{label}</button>)}</footer>}
  </main>
}

function App(){
  const [state,set]=useState(), [notice,msg]=useState(''),[page,show]=useState(null),[busy,wait]=useState(false)
  const lock=useRef(false)
  async function run(fn) {
    if(lock.current)return
    lock.current=true;wait(true)
    try{await fn()}catch(e){msg(e.message || 'تعذر الاتصال')}
    finally{lock.current=false;wait(false)}
  }
  useEffect(()=>{load().then(set).catch(()=>msg('تعذر فتح المكتبة المحلية'))},[])
  async function scan(){
    if(!(await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()).available){
      await BarcodeScanner.installGoogleBarcodeScannerModule()
      msg('جاري تنزيل ماسح الرموز. أعد المحاولة بعد قليل.');return
    }
    const result=await BarcodeScanner.scan({formats:[BarcodeFormat.QrCode]})
    const qr=JSON.parse(result.barcodes[0].rawValue)
    if(qr.app!=='habka1')throw Error('رمز غير صالح')
    const rpc=transport(qr.config),pending=await join(rpc,qr)
    msg('طابق الرمز على الكمبيوتر ثم وافق عليه · '+pending.code)
    for(let i=0;i<40;i++){
      await new Promise(r=>setTimeout(r,1600))
      const device=await pending.collect()
      if(device){
        const next={config:qr.config,device,tag:(await hash(device.token)).slice(0,8),changes:{},data:await read(rpc,device)}
        await persist(next);set(next);msg('تم الربط');return
      }
    }
    msg('انتهت المهلة')
  }
  async function sync(){
    msg('مزامنة…')
    const rpc=transport(state.config)
    const data=await read(rpc,state.device)
    if(data.rev<state.data.rev)throw Error('نسخة أقدم من المحفوظة')
    if(Object.keys(state.changes).length){
      await submit(data,state.changes)
      data.rev=await write(rpc,state.device,data)
    }
    const next={...state,data,changes:{}}
    await persist(next);set(next);msg('تمت المزامنة')
  }
  useEffect(()=>{
    if(!state||page)return
    const refresh=()=>{if(navigator.onLine)run(sync)}
    const timer=setInterval(refresh,60000)
    const wake=()=>{if(!document.hidden)refresh()}
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',refresh)}
  },[page,state])
  if(state===undefined)return <main>{notice||'حبكة…'}</main>
  if(!state)return <main className="welcome"><small>حـبـكـة  /  أندرويد تجريبي</small><h1>كمّل حكايتك</h1>
    <p>على الكمبيوتر، افتح الإعدادات من المكتبة واختَر مزامنة الأجهزة. امسح رمز الربط هنا.</p>
    <button disabled={busy} onClick={()=>run(scan)}>مسح رمز الربط</button><p>{notice}</p></main>
  const {projects}=state.data
  function current(p,d){
    return state.changes[d.id]||Object.values(p.drafts||{}).find(x=>x.id===d.id&&x.tag===state.tag)||d
  }
  if(page){
    const {p,d}=page
    useMobileImages(p.images||{})
    return <Writer doc={current(p,d)} notice={notice} back={()=>{show(null);run(sync)}} change={patch=>{
      const old=current(p,d)
      state.changes[d.id]={...old,...patch,tag:state.tag,uid:old.uid||crypto.randomUUID()}
      msg('جارٍ الحفظ')
      persist(state).then(()=>msg('محفوظ على الهاتف')).catch(()=>msg('تعذّر الحفظ، لا تغلق التطبيق'))
    }}/>
  }
  return <main><header><div>حبكة <small>· {state.tag}</small></div><button disabled={busy} onClick={()=>run(sync)}>مزامنة</button></header>
    <small role="status">{notice}</small><h1>مكتبتي</h1>
    {!projects.length&&<p>زامن مكتبتك من الكمبيوتر أولًا.</p>}
    {projects.map(p=><article key={p.id}><h2>{p.title}</h2>
      {p.docs.map(d=>d.kind==='section'?<h3 key={d.id}>{d.title}</h3>:
        <button className="row" disabled={busy} key={d.id} onClick={()=>{msg('');show({p,d})}}>{current(p,d).title||'صفحة'} <small>{d.docType} {current(p,d)!==d?'•':''}</small></button>)}
      {!!p.characters.length&&<h3>الشخصيات</h3>}
      {p.characters.map(c=><details key={c.id}><summary>{c.portrait&&<img src={c.portrait}/>} {c.name}</summary><p>{c.role} · {c.summary}</p>
        {p.relationships.filter(r=>r.fromId===c.id||r.toId===c.id).map(r=><p key={r.id}>{p.characters.find(x=>x.id===(r.fromId===c.id?r.toId:r.fromId))?.name} · {r.type} {r.description}</p>)}</details>)}
    </article>)}</main>
}
createRoot(document.getElementById('root')).render(<App/>)


