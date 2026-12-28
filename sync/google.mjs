import {createClient} from '@supabase/supabase-js'
import {Browser} from '@capacitor/browser'
import {App} from '@capacitor/app'
import {load,persist} from './local.mjs'
import {fresh} from './core.mjs'
import {clearCloud,cloud} from './cloud.mjs'
const url=import.meta.env.VITE_HABKA_URL?.trim(),api=import.meta.env.VITE_HABKA_KEY?.trim()
const desktop=!!window.mihbar
const callback=desktop?'http://127.0.0.1:43829/auth/callback':'app.habka.writer://auth/callback'
let instance
function client(){
  if(!url||!api)throw Error('خدمة Google غير مهيأة في هذا البناء')
  // Keep the OAuth session separate from the offline library and protect it with the same platform key.
  const storage={
    getItem:k=>load('auth:'+k),
    setItem:(k,v)=>persist(v,'auth:'+k),
    removeItem:k=>persist(null,'auth:'+k)
  }
  return instance??=createClient(url,api,{auth:{storage,flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:false,persistSession:true}})
}
async function androidCode(address){
  let handler,timer
  try{
    const reply=new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('انتهت مهلة تسجيل الدخول')),180000)
      handler=App.addListener('appUrlOpen',event=>{
        const target=new URL(event.url)
        if(target.protocol!=='app.habka.writer:'||target.host!=='auth'||target.pathname!=='/callback')return
        const code=target.searchParams.get('code')
        if(code)resolve(code)
        else reject(Error('لم يكتمل تسجيل الدخول'))
      })
    })
    await handler
    await Browser.open({url:address})
    return await reply
  }finally{clearTimeout(timer);await (await handler)?.remove()}
}

function accountRPC(id){
  return async(op,args={})=>{
    const c=client()
    const {data:{session}}=await c.auth.getSession()
    if(session?.user.id!==id)throw Error('أعد تسجيل الدخول بنفس حساب Google')
    const {data,error}=await c.rpc('habka_google',{op,args})
    if(error)throw Error(error.message==='stale'?'وصل تعديل جديد. أعد المزامنة.':'تعذر الوصول للمكتبة. تحقق من الاتصال وتسجيل الدخول.')
    return data
  }
}
export const channel=device=>cloud(accountRPC(device.id),device)

async function drive(token,file,key){
  if(!token)throw Error('أعد تسجيل الدخول واسمح بحفظ مفتاح حبكة في بيانات التطبيق')
  const headers={Authorization:'Bearer '+token}
  const base='https://www.googleapis.com/'
  let response
  if(file){
    if(!/^[\w-]{8,180}$/.test(file))throw Error('ملف غير صالح')
    response=await fetch(base+'drive/v3/files/'+file+'?alt=media',{headers,redirect:'error'})
  }else{
    const boundary=crypto.randomUUID()
    const metadata={name:'Habka Library Key',parents:['appDataFolder']}
    const body=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(metadata),'--'+boundary,
      'Content-Type: application/json','',JSON.stringify({key}),'--'+boundary+'--',''].join('\r\n')
    response=await fetch(base+'upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',
      headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body,redirect:'error'})
  }
  if(!response.ok)throw Error('تعذر فتح مفتاح المكتبة على Google Drive. لم يتم استبدال المكتبة.')
  return response.json()
}
export async function login(boundId){
  const c=client()
  const settings=await fetch(url+'/auth/v1/settings',{headers:{apikey:api}})
  if(!settings.ok||!(await settings.json()).external.google)throw Error('تسجيل Google لم يُفعّل بعد على الخادم. مكتبتك المحلية متاحة.')
  const {data,error}=await c.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback,skipBrowserRedirect:true,
    scopes:'https://www.googleapis.com/auth/drive.appdata',queryParams:{prompt:'select_account'}}})
  if(error)throw error
  const code=desktop?await window.mihbar.google(data.url):await androidCode(data.url)
  const result=await c.auth.exchangeCodeForSession(code)
  const session=result.data.session
  if(result.error||!session)throw Error('تعذر إكمال تسجيل الدخول. حاول مرة أخرى.')
  const {id,email}=session.user
  if(boundId&&boundId!==id){
    await logout()
    throw Error('هذه المكتبة المحلية مرتبطة بحساب آخر. استخدم نفس الحساب لمنع خلط المكتبات.')
  }
  const rpc=accountRPC(id)
  let head=await rpc('head')
  if(!head){
    const created=await drive(session.provider_token,null,fresh())
    head=await rpc('init',{file:created.id})
  }
  const {key}=await drive(session.provider_token,head.file)
  if(!/^[A-Za-z0-9+/]{43}=$/.test(key))throw Error('تعذر التحقق من مفتاح المكتبة')
  return {google:true,id,email,key,file:head.file,automatic:true}
}
export async function logout(){
  clearCloud()
  const {error}=await client().auth.signOut({scope:'local'})
  if(error)throw error
}
