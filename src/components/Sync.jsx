import {useState,useEffect,useRef} from 'react'
import QRCode from 'qrcode'
import {auth,code,hash,invite,owner,read,transport} from '../../sync/core.mjs'
import {load,persist} from '../../sync/local.mjs'
import {syncDesktop} from '../../sync/desktop.mjs'
import {store} from '../lib/api'

const config={url:import.meta.env.VITE_HABKA_URL,api:import.meta.env.VITE_HABKA_KEY}
const pause=()=>new Promise(resolve=>setTimeout(resolve,1800))

export function AutoSync({refresh}) {
  useEffect(()=>{
    if(!config.url)return
    let visible=true
    async function run(){
      if(!visible||document.hidden||!navigator.onLine)return
      try{
        const device=await load()
        if(!device?.automatic||device.pending||!visible)return
        const count=await syncDesktop(transport(config),device,store,()=>visible)
        if(visible) refresh(count?'تم حفظ نسخ منفصلة للتعديلات المتعارضة':'')
      }catch(e){if(visible) refresh(e.message)}
    }
    const first=setTimeout(run,2000)
    const timer=setInterval(run,60000)
    window.addEventListener('online',run)
    return ()=>{visible=false;clearTimeout(first);clearInterval(timer);window.removeEventListener('online',run)}
  },[])
  return null
}

export function Sync({home,beforeBackup}){
  const [device,setDevice]=useState(),[msg,say]=useState(''),[list,devices]=useState([])
  const [busy,wait]=useState(false),[input,type]=useState(''),[qr,show]=useState(''),[match,prompt]=useState(null)
  const [reveal,display]=useState(false)
  const live=useRef(true)
  useEffect(()=>{
    live.current=true
    load().then(setDevice).catch(()=>say('تعذر فتح بيانات الجهاز'))
    return ()=>{live.current=false}
  },[])
  async function run(work){
    wait(true);say('جارٍ الاتصال…')
    try{await work(transport(config))}
    catch(e){say(e.message);show('');prompt(null)}
    finally{wait(false)}
  }
  async function activate(rpc,useInvite=false) {
    const token=(!useInvite&&input.trim())||await window.mihbar.invitation()
    if(!token)throw Error('النسخة دي مش مرفق معاها دعوة جديدة. افتح النسخة الخاصة بك أو استرجع مكتبتك.')
    if(token.startsWith('H1.')){
      const [,id,secret,key]=token.split('.')
      const restored={id,token:secret,key}
      const data=await read(rpc,restored)
      await rpc('devices',auth(restored))
      const local=await store.listProjects()
      if(local.length&&data.projects.some(p=>!local.some(x=>x.id===p.id)))throw Error('الاسترداد يتطلب مكتبة فارغة. استخدم ملف مستخدم جديد.')
      if(data.projects.length&&!local.length)await store.recoverLibrary(data.projects)
      await persist(restored);setDevice(restored)
      if(data.projects.length&&!local.length)await syncDesktop(rpc,restored,store,()=>live.current)
    }else{
      const a=device?.pending?device:owner()
      await persist({...a,pending:true})
      setDevice({...a,pending:true})
      try{await rpc('claim',{token,id:a.id,ownerHash:await hash(a.token)})}
      catch(e){await rpc('devices',auth(a))}
      const active={id:a.id,token:a.token,key:a.key}
      await persist(active);setDevice(active);display(true)
    }
    type('');say('تم تفعيل المكتبة. احتفظ بمفتاح الاسترداد في مكان آمن.')
  }
  async function refresh(rpc){
    devices(await rpc('devices',auth(device)))
    say('تم تحديث قائمة الأجهزة')
  }
  async function start(rpc){
    prompt(null)
    const offer=await invite(rpc,device,config)
    const end=Date.now()+60000
    show(await QRCode.toDataURL(offer.qr,{width:260,margin:3}))
    say('امسح الرمز في تطبيق حبكة خلال دقيقة')
    while(live.current&&Date.now()<end){
      await pause()
      if(!live.current)return
      const request=await offer.pending()
      if(request){
        show('');say('وافق فقط لو الرمز مطابق لشاشة هاتفك')
        prompt({value:await code(request),approve:()=>offer.approve(request)})
        return
      }
    }
    show('');say('انتهت مهلة الربط')
  }
  if(!home)return <section dir="rtl">ارجع للمكتبة وافتح الإعدادات منها قبل المزامنة.</section>
  if(!config.url)return <section dir="rtl">خدمة المزامنة غير مهيأة لهذا البناء.</section>
  return <section dir="rtl" className="pairing">
    <h3>مزامنة الأجهزة · تجريبي</h3>
    <p>تُرسل نسخة مشفّرة من جميع المشاريع النشطة وصفحاتها وشخصياتها وصورها المضمّنة. الحد ١٢ ميجابايت بعد التشفير. استخدم بيانات تجريبية فقط.</p>
    {device!==undefined&&(!device||device.pending?<><button disabled={busy} onClick={()=>{type('');run(rpc=>activate(rpc,true))}}>تفعيل المزامنة</button>
      <details><summary>استرداد مكتبة سابقة</summary>
      <input aria-label="مفتاح الاسترداد" dir="ltr" type="password" value={input} onChange={e=>type(e.target.value)} placeholder="مفتاح الاسترداد"/>
      <button disabled={busy||!input.trim().startsWith('H1.')} onClick={()=>run(activate)}>استرداد</button></details></>:<>
      <button disabled={busy} onClick={()=>run(async rpc=>{
        await beforeBackup()
        const count=await syncDesktop(rpc,device,store,()=>live.current)
        say(count?'تمت المزامنة. حُفظت التعديلات المتعارضة في صفحات منفصلة.':'تمت المزامنة')
      })}>مزامنة الآن</button>
      <label>مزامنة تلقائية كل دقيقة أثناء عرض المكتبة
        <input type="checkbox" disabled={busy} checked={!!device.automatic} onChange={e=>{
          const next={...device,automatic:e.target.checked}
          run(async()=>{await persist(next);setDevice(next);say('تم حفظ الإعداد')})
        }}/>
      </label>
      <button disabled={busy} onClick={()=>run(start)}>ربط هاتف أندرويد</button>
      {qr&&<img src={qr} alt="رمز الربط" style={{alignSelf:'center',width:240}}/>}
      {match&&<><strong dir="ltr">{match.value}</strong>
        <button disabled={busy} onClick={()=>run(async rpc=>{await match.approve();prompt(null);await refresh(rpc)})}>الرمز مطابق، اسمح بالربط</button>
        <button disabled={busy} onClick={()=>prompt(null)}>رفض</button></>}
      <button disabled={busy} onClick={()=>run(refresh)}>عرض الأجهزة المرتبطة</button>
      {list.map(d=><label key={d.hash}><span dir="ltr">{d.hash.slice(0,8)} · {new Date(d.added).toLocaleDateString()}</span>
        <button disabled={busy} onClick={()=>run(async rpc=>{
          await rpc('revoke',{...auth(device),hash:d.hash});await refresh(rpc)
        })}>فصل الجهاز</button></label>)}
      <button onClick={()=>display(!reveal)}>{reveal?'إخفاء':'عرض'} مفتاح الاسترداد</button>
      {reveal&&<><p>المفتاح يتيح الوصول الكامل للمكتبة. لا تشاركه مع أحد.</p>
      <textarea readOnly dir="ltr" onFocus={e=>e.target.select()} rows={4} value={['H1',device.id,device.token,device.key].join('.')}/></>}
    </>)}
    <p role="status">{msg}</p>
  </section>
}
