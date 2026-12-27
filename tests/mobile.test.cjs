const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID:id}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {openStore}=require('../electron/store/index.cjs')
test('phone works disconnected, queues changes, handles interrupted receipt and conflicts',async()=>{
  const c=await import('../sync/core.mjs')
  const {newState,stage,exchange,materialize}=await import('../sync/changes.mjs')
  const {syncDesktop}=await import('../sync/desktop.mjs')
  let remote={rev:0,payload:null}
  const rpc=async(op,a)=>{
    if(op==='read')return remote
    assert.equal(a.rev,remote.rev)
    remote={rev:a.rev+1,payload:a.payload}
    return remote.rev
  }
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'habka-mobile-'))
  const s=openStore(root),original=global.fetch
  try{
    const owner=c.owner()
    let phone={...newState(),device:owner}
    const pid=id(),doc=id(),one=id(),two=id(),rel=id(),photo=id()
    const image=fs.readFileSync('assets/icon.png')
    global.fetch=async()=>new Response(image,{headers:{'Content-Type':'image/png'}})
    const edit=(kind,value)=>stage(phone,kind,pid,value.id,value)
    edit('projects',{id:pid,title:'كتاب'})
    edit('docs',{id:doc,projectId:pid,title:'فصل',kind:'document',area:'manuscript',docType:'Chapter',status:'Draft',parentId:null,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'تجربة'}]}]}})
    edit('characters',{id:one,projectId:pid,name:'ليلى',portraitId:photo,portrait:'data:image/png;base64,'+image.toString('base64'),fields:{notes:'ملاحظة'},tags:['أ']})
    edit('characters',{id:two,projectId:pid,name:'ثان'})
    edit('relationships',{id:rel,projectId:pid,fromId:one,toId:two,type:'صداقة'})
    assert.equal(materialize(phone)[0].docs[0].title,'فصل')
    phone=await exchange(phone,rpc)
    assert.equal(Object.keys(phone.pending).length,5)
    await assert.rejects(syncDesktop(async(op,a)=>{if(op==='write')throw Error('offline');return rpc(op,a)},owner,s),/offline/)
    await syncDesktop(rpc,owner,s)
    assert.equal(s.listDocuments(pid).length,1)
    assert.deepEqual(fs.readFileSync(s.getAsset(photo).path),image)
    assert.equal(s.listCharacters(pid).relationships[0].type,'صداقة')
    phone=await exchange(phone,rpc)
    assert.equal(Object.keys(phone.pending).length,0)
    const p=materialize(phone)[0]
    edit('characters',{...p.characters[0],name:'جديد'})
    edit('docs',{...p.docs[0],title:'هاتف'})
    s.saveDocument(doc,{title:'كمبيوتر'})
    phone=await exchange(phone,rpc)
    assert.equal(await syncDesktop(rpc,owner,s),1)
    assert.equal(s.getDocument(doc).title,'كمبيوتر')
    assert.equal(s.listDocuments(pid).length,2)
    assert.equal(s.listCharacters(pid).characters[0].name,'جديد')
    phone=await exchange(phone,rpc)
    stage(phone,'relationships',pid,rel,null)
    phone=await exchange(phone,rpc)
    await syncDesktop(rpc,owner,s)
    assert.equal(s.listCharacters(pid).relationships.length,0)
    assert.equal(s.listCharacters(pid).characters.length,2)
  }finally{global.fetch=original;s.close();fs.rmSync(root,{recursive:true,force:true})}
})
