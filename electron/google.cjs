const {ipcMain,shell}=require('electron')
const http=require('node:http')
const redirect='http://127.0.0.1:43829/auth/callback'
function registerGoogle(getWindow){
  ipcMain.handle('sync:google',async(event,address)=>{
    const url=new URL(address)
    if(event.sender!==getWindow()?.webContents||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url.origin)||
       url.pathname!=='/auth/v1/authorize'||url.searchParams.get('redirect_to')!==redirect||
       url.searchParams.get('provider')!=='google'||!url.searchParams.get('code_challenge'))throw Error('Invalid OAuth URL')
    return new Promise((resolve,reject)=>{
      const server=http.createServer((req,res)=>{
        if(req.method!=='GET'||req.headers.host!=='127.0.0.1:43829'||!req.url.startsWith('/auth/callback?')){
          res.writeHead(404);res.end();return
        }
        const code=new URL(req.url,redirect).searchParams.get('code')
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Connection':'close','Referrer-Policy':'no-referrer'})
        res.end('ارجع لتطبيق حبكة لإكمال تسجيل الدخول.')
        getWindow()?.focus()
        finish(code)
      })
      function finish(code){
        clearTimeout(timer);server.close()
        if(code)resolve(code)
        else reject(Error('لم يكتمل تسجيل الدخول'))
      }
      const timer=setTimeout(()=>finish(null),180000)
      server.once('error',()=>finish(null))
      server.listen(43829,'127.0.0.1',()=>shell.openExternal(url.href).catch(()=>finish(null)))
    })
  })
}
module.exports={registerGoogle}
