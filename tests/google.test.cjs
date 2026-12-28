const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')

test('Google RPC enforces account isolation, stale writes and incremental encrypted downloads',async()=>{
 const {PGlite}=await import('@electric-sql/pglite')
 const {cloud,clearCloud}=await import('../sync/cloud.mjs')
 const {fresh}=await import('../sync/core.mjs')
 const db=new PGlite()
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
 create function auth.jwt() returns jsonb language sql as $$ select '{"app_metadata":{"provider":"google"}}'::jsonb $$;
 grant usage on schema auth to authenticated;`)
 await db.exec(fs.readFileSync('sync/google.sql','utf8'))
 const a=crypto.randomUUID(),b=crypto.randomUUID()
 await db.query('insert into auth.users values ($1),($2)',[a,b])
 const calls=[]
 const rpc=async(op,args={})=>{
   calls.push([op,args])
   return (await db.query('select public.habka_google($1,$2::jsonb) as result',[op,JSON.stringify(args)])).rows[0].result
 }
 await db.exec('set role anon')
 await assert.rejects(rpc('head'))
 await db.exec("set role authenticated;set test.uid='"+a+"'")
 const dev={id:a,file:'firstDriveKey',key:fresh()}
 await rpc('init',{file:dev.file})
 const client=cloud(rpc,dev)
 const photo='data:image/png;base64,'+'a'.repeat(22000)
 await client.push({rev:0,projects:[{photo,title:'اختبار'}]})
 assert.ok(!JSON.stringify(calls).includes('اختبار'))
 clearCloud()
 const data=await client.pull()
 assert.equal(data.projects[0].photo,photo)
 data.projects[0].title='تغيير'
 await client.push(data)
 assert.equal(Object.keys(calls.at(-1)[1].changed).length,0)
 await client.pull()
 assert.equal(calls.at(-1)[0],'head')
 await assert.rejects(rpc('write',{rev:1,manifest:'bad',changed:{},removed:[]}))
 await db.exec("set test.uid='"+b+"'")
 assert.equal(await rpc('head'),null)
 assert.equal(await rpc('read',{cached:[]}),null)
 await assert.rejects(rpc('write',{rev:2,manifest:'x',changed:{},removed:[]}))
 }finally{await db.close();clearCloud()}
})
