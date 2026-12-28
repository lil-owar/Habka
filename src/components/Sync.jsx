import {useState,useEffect,useRef} from 'react'
import {load,persist} from '../../sync/local.mjs'
import {login,channel,logout} from '../../sync/google.mjs'
import {syncDesktop} from '../../sync/desktop.mjs'
import {store} from '../lib/api'

export function AutoSync({refresh}) {
  useEffect(()=>{
    let visible=true
    async function run(){
      if(!visible||document.hidden||!navigator.onLine)return
      try{
        const device=await load()
        if(!device?.google||!device.automatic||!visible)return
        const count=await syncDesktop(channel(device),device,store,()=>visible)
        if(visible) refresh(count?'تم حفظ نسخ منفصلة للتعديلات المتعارضة':'')
      }catch(e){if(visible)refresh(e.message)}
    }
    const first=setTimeout(run,1500)
    const timer=setInterval(run,60000)
    window.addEventListener('online',run)
    return ()=>{visible=false;clearTimeout(first);clearInterval(timer);window.removeEventListener('online',run)}
  },[])
  return null
}

export function Sync({home,beforeBackup}){
  const [device,set]=useState(),[msg,say]=useState(''),[busy,wait]=useState(false)
  const live=useRef(true)
  useEffect(()=>{
    live.current=true
    load().then(set).catch(()=>say('تعذر فتح بيانات الجهاز'))
    return ()=>{live.current=false}
  },[])
  async function run(work){
    wait(true);say('جارٍ الاتصال…')
    try{await work()}catch(e){say(e.message)}finally{wait(false)}
  }
  async function keep(d){await persist(d);set(d)}
  async function sync(d){
    await beforeBackup()
    const count=await syncDesktop(channel(d),d,store,()=>live.current)
    say(count?'تمت المزامنة. حُفظت التعديلات المتعارضة في صفحات منفصلة.':'تمت المزامنة')
  }
  async function connect(){
    await beforeBackup()
    const d=await login(device?.google?device.id:device?.bound)
    if(!live.current)return
    if(device?.token)await persist(device,'legacy-library')
    await keep(d)
    await sync(d)
  }
  if(!home)return <section dir="rtl">ارجع للمكتبة وافتح الإعدادات منها قبل المزامنة.</section>
  return <section dir="rtl" className="pairing">
    <h3>مزامنة المكتبة</h3>
    <p>اكتب بدون حساب أو إنترنت. تسجيل الدخول يزامن مشاريعك المحلية وصورها مع أجهزتك على نفس الحساب. يُحفظ مفتاح المكتبة في مساحة حبكة الخاصة على Google Drive.</p>
    {device!==undefined&&(device?.google?<><strong dir="ltr">{device.email}</strong>
      <button disabled={busy} onClick={()=>run(()=>sync(device))}>مزامنة الآن</button>
      <label>مزامنة تلقائية كل دقيقة أثناء عرض المكتبة
        <input type="checkbox" disabled={busy} checked={!!device.automatic} onChange={e=>{
          const next={...device,automatic:e.target.checked}
          run(async()=>{await keep(next);say('تم حفظ الإعداد')})
        }}/>
      </label>
      <button disabled={busy} onClick={()=>run(async()=>{
        await logout();await keep({bound:device.id});say('توقفت المزامنة. تظل الملفات على هذا الجهاز.')
      })}>تسجيل الخروج والاحتفاظ بالمكتبة محليًا</button>
    </>:<button disabled={busy} onClick={()=>run(connect)}>تسجيل الدخول باستخدام Google</button>)}
    <p role="status">{msg}</p>
  </section>
}
