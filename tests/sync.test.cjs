const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
test('private sync: single-use, approval, isolation, stale writes, tamper detection and revocation',async()=>{
  const {PGlite}=await import('@electric-sql/pglite')
  const db=new PGlite()
  try {
    await db.exec('create role anon; create role authenticated;')
    await db.exec(fs.readFileSync('sync/setup.sql','utf8'))
    const c=await import('../sync/core.mjs')
    const a=c.owner(),b=c.owner()
    const allowed=c.fresh()
    await db.query('insert into habka_private.activations values ($1)',[await c.hash(allowed)])
    await db.exec('set role anon')
    const rpc=async(op,args)=>(await db.query('select public.habka_sync($1,$2::jsonb) as data',[op,JSON.stringify(args)])).rows[0].data
    await assert.rejects(db.query('select * from habka_private.vaults'))
    const claim={token:allowed,id:a.id,ownerHash:await c.hash(a.token)}
    await rpc('claim',claim)
    await assert.rejects(rpc('claim',{...claim,id:b.id}))
    await assert.rejects(c.read(rpc,{...b,id:a.id}))
    const i=await c.invite(rpc,a,{})
    const phone=await c.join(rpc,JSON.parse(i.qr))
    assert.equal(await phone.collect(),null)
    await assert.rejects(c.join(rpc,JSON.parse(i.qr)))
    const request=await i.pending()
    assert.equal(await c.code(request),phone.code)
    await i.approve(request)
    await assert.rejects(i.approve(request))
    const d=await phone.collect()
    assert.equal(d.key,a.key)
    await assert.rejects(rpc('devices',c.auth(d)))
    await c.write(rpc,a,{rev:0,projects:[{title:'تجربة'}]})
    assert.equal((await c.read(rpc,d)).projects[0].title,'تجربة')
    await assert.rejects(c.write(rpc,d,{rev:0,projects:[]}))
    const raw=await rpc('read',c.auth(a))
    assert.ok(!raw.payload.includes('تجربة'))
    assert.throws(()=>c.open(raw.payload,b.key))
    await rpc('revoke',{...c.auth(a),hash:request.hash})
    await assert.rejects(c.read(rpc,d))
  } finally {await db.close()}
})
test('simultaneous edits keep both copies, including after retry',async()=>{
  const c=await import('../sync/core.mjs')
  const {openStore}=require('../electron/store/index.cjs')
  const root=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'habka-sync-'))
  const s=openStore(root)
  try {
    const projectId=s.createProject('test').id
    const id=s.createDocument({projectId,title:'one'}).id
    const doc=s.getDocument(id)
    const draft={...doc,title:'phone',base:await c.digest(doc),uid:'abc'}
    s.saveDocument(id,{title:'desktop'})
    await c.applyDraft(s,draft)
    await c.applyDraft(s,draft)
    assert.equal(s.getDocument(id).title,'desktop')
    assert.equal(s.listDocuments(projectId).length,2)
    await c.applyDraft(s,{...draft,base:await c.digest(s.getDocument(id))})
    assert.equal(s.getDocument(id).title,'phone')
  } finally {s.close();fs.rmSync(root,{recursive:true,force:true})}
})
test('clean-profile recovery keeps page IDs, hierarchy, cast, portraits and relationships',async()=>{
  const {snapshot}=await import('../sync/desktop.mjs')
  const {openStore}=require('../electron/store/index.cjs')
  const path=require('node:path')
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'habka-restore-'))
  const a=openStore(path.join(root,'a')),b=openStore(path.join(root,'b'))
  const original=global.fetch
  try {
    const projectId=a.createProject('sample').id
    const parentId=a.createDocument({projectId,kind:'section'}).id
    const doc=a.createDocument({projectId,parentId,title:'title'})
    const x=a.createCharacter(projectId,'A'),y=a.createCharacter(projectId,'B')
    const bytes=fs.readFileSync('assets/icon.png')
    const photo=a.importAsset({projectId,bytes,name:'profile',width:100,height:100})
    a.saveCharacter(x.id,{portraitId:photo.id})
    a.createRelationship({fromId:x.id,toId:y.id,type:'friend'})
    global.fetch=async()=>new Response(bytes,{headers:{'Content-Type':'image/png'}})
    const data=await snapshot(a)
    b.recoverLibrary(data)
    assert.equal(b.getDocument(doc.id).parentId,parentId)
    assert.deepEqual(fs.readFileSync(b.getAsset(photo.id).path),bytes)
    assert.equal(b.listCharacters(projectId).relationships[0].type,'friend')
    assert.throws(()=>b.recoverLibrary(data))
  }finally{global.fetch=original;a.close();b.close();fs.rmSync(root,{recursive:true,force:true})}
})
test('desktop round trip with a pending phone draft and a stale offline draft',async()=>{
  const c=await import('../sync/core.mjs')
  const {syncDesktop}=await import('../sync/desktop.mjs')
  const {openStore}=require('../electron/store/index.cjs')
  const root=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'habka-roundtrip-'))
  const s=openStore(root)
  let remote={rev:0,payload:null}
  const rpc=async(op,args)=>{
    if(op==='read')return remote
    assert.equal(remote.rev,args.rev)
    remote={payload:args.payload,rev:remote.rev+1}
    return remote.rev
  }
  try{
    const a=c.owner(),p=s.createProject('sample')
    const id=s.createDocument({projectId:p.id,title:'Chapter'}).id
    await syncDesktop(rpc,a,s)
    let data=await c.read(rpc,a)
    const doc=data.projects[0].docs[0]
    await c.write(rpc,a,await c.submit(data,{id:{...doc,uid:'a',title:'Edited'}}))
    await syncDesktop(rpc,a,s)
    assert.equal(s.getDocument(id).title,'Edited')
    data=await c.read(rpc,a)
    await c.write(rpc,a,await c.submit(data,{id:{...doc,uid:'b',title:'Offline'}}))
    assert.equal(await syncDesktop(rpc,a,s),1)
    assert.equal(s.listDocuments(p.id).length,2)
    assert.equal((await c.read(rpc,a)).projects[0].docs.length,2)
  }finally{s.close();fs.rmSync(root,{recursive:true,force:true})}
})
