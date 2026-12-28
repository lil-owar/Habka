// Recovery is deliberately restricted to a clean profile. Keep the original
// record IDs so subsequent phone drafts still target the same pages.
const { countText } = require('./text.cjs')
const { randomUUID } = require('node:crypto')
const { sniffImage } = require('./references.cjs')
const fs = require('node:fs')
const path = require('node:path')

function recoveryMethods({get,run,tx,stamp,root}) {
  return {
    recoverLibrary(projects,append=false) {
      return tx(()=>{
        if(!append&&get('SELECT id FROM projects LIMIT 1')) throw Error('Recovery requires an empty library')
        const at=stamp()
        for(const p of projects){
          if(!/^[a-f0-9-]{36}$/.test(p.id)) throw Error('Invalid project')
          run('INSERT INTO projects(id,title,created_at,updated_at,sections,character_peek) VALUES(?,?,?,?,?,?)',
            p.id,p.title,at,at,p.sections.join(','),Number(!!p.characterPeek))
          const saved=new Set()
          function image(id,data){
            if(saved.has(id))return
            const buf=Buffer.from(data.split(',')[1],'base64')
            const type=sniffImage(buf)
            if(!type)throw Error('Invalid picture')
            const file=path.join(p.id,randomUUID()+'.'+type[1])
            const full=path.join(root,'assets',file)
            fs.mkdirSync(path.dirname(full),{recursive:true})
            fs.writeFileSync(full,buf,{flag:'wx'})
            run('INSERT INTO assets VALUES (?,?,?,?,?,?,?,?,?,?)',id,p.id,file,'image',type[0],0,0,0,'',at)
            saved.add(id)
          }
          for(const [src,data] of Object.entries(p.images))image(src.split('/').pop(),data)
          for(const d of p.docs){
            if(d.content?.type!=='doc')throw Error('Invalid page')
            const {words,chars}=countText(d.content)
            run('INSERT INTO documents VALUES (?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,NULL)',d.id,p.id,d.kind,d.area,d.title,
              d.docType,d.status,JSON.stringify(d.content),words,chars,d.position,d.createdAt,d.updatedAt)
          }
          for(const d of p.docs)if(d.parentId){
            if(!p.docs.some(x=>x.id===d.parentId&&x.kind==='section'&&x.id!==d.id))throw Error('Invalid section')
            run('UPDATE documents SET parent_id=? WHERE id=?',d.parentId,d.id)
          }
          for(const c of p.characters){
            if(c.portraitId)image(c.portraitId,c.portrait)
            run('INSERT INTO characters VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)',c.id,p.id,c.name,c.alias,c.role,c.summary,
              c.portraitId,JSON.stringify(c.tags),JSON.stringify(c.fields),c.position,c.x,c.y,c.createdAt,c.updatedAt)
          }
          for(const r of p.relationships)run('INSERT INTO relationships VALUES (?,?,?,?,?,?,?,?,?)',
            r.id,p.id,r.fromId,r.toId,r.type,r.description,Number(r.directed),at,at)
        }
      })
    },
  }
}
module.exports={recoveryMethods}
