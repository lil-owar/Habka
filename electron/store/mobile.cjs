const {randomUUID}=require('node:crypto')
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)
function mobileMethods({api,run,get,tx}){
  return {
    acceptMobile(op, conflict, expected){
      const {pid,id,kind,uid,value:v,images}=op
      const table={projects:'projects',docs:'documents',characters:'characters',relationships:'relationships'}[kind]
      if(![pid,id,uid].every(uuid)||!['projects','docs','characters','relationships'].includes(kind)
        ||(kind==='projects'&&id!==pid)||v&&v.id!==id)throw Error('Invalid change')
      return tx(()=>{
        run('CREATE TABLE IF NOT EXISTS mobile_receipts(id TEXT PRIMARY KEY)')
        if(get('SELECT id FROM mobile_receipts WHERE id=?',uid))return
        const current=get('SELECT * FROM '+table+' WHERE id=?',id)
        if(current&&(current.deleted_at||kind!=='projects'&&current.project_id!==pid))throw Error('استعد العنصر المحذوف قبل المزامنة')
        if(!!current!==!!expected||current&&expected.updatedAt&&expected.updatedAt!==current.updated_at)throw Error('تغيّر العنصر. أعد المحاولة.')
        if(kind!=='projects'&&!get('SELECT id FROM projects WHERE id=? AND deleted_at IS NULL',pid))throw Error('Missing project')
        const swap=(name,original,replacement)=>run('UPDATE '+name+' SET id=? WHERE id=?',replacement,original)
        const suffix=conflict?' · نسخة الهاتف '+uid.slice(0,8):''
        function image(asset,data){
          if(!uuid(asset)||!/^data:image\/(jpeg|gif|png);base64,/.test(data))throw Error('Invalid image')
          const old=get('SELECT project_id FROM assets WHERE id=?',asset)
          if(old){
            if(old.project_id!==pid)throw Error('Invalid project image')
            return
          }
          const saved=api.importAsset({projectId:pid,bytes:Buffer.from(data.split(',')[1],'base64'),name:'mobile',width:0,height:0})
          swap('assets',saved.id,asset)
        }
        if(!v){
          if(current&&!conflict){
            if(kind==='docs'&&current.kind==='document')api.deleteDocument(id)
            else if(kind==='characters')api.deleteCharacter(id)
            else if(kind==='relationships')api.deleteRelationship(id)
            else throw Error('Unsupported removal')
          }
        }else if(kind==='projects'){
          if(!current)swap(table,api.createProject(v.title).id,id)
          else if(!conflict)api.renameProject(id,v.title)
        }else if(kind==='docs'){
          if(!['notes','manuscript','research'].includes(v.area)||!['document','section'].includes(v.kind)
            ||v.content?.type!=='doc'||v.projectId!==pid)throw Error('Invalid page')
          if(v.parentId&&(!uuid(v.parentId)||v.kind==='section'||!get("SELECT id FROM documents WHERE id=? AND project_id=? AND area=? AND kind='section' AND deleted_at IS NULL",v.parentId,pid,v.area)))throw Error('Invalid parent')
          for(const [url,data] of Object.entries(images||{}))image(url.split('/').pop(),data)
          let dest=id
          if(!current||conflict){
            dest=conflict?randomUUID():id
            const created=api.createDocument({projectId:pid,area:v.area,parentId:v.parentId,kind:v.kind,title:v.title+suffix,content:v.content,docType:v.docType})
            swap(table,created.id,dest)
          }else if((current.parent_id??null)!==(v.parentId??null))run('UPDATE documents SET parent_id=? WHERE id=?',v.parentId??null,id)
          api.saveDocument(dest,{title:v.title+suffix,content:v.content,status:v.status,docType:v.docType})
        }else if(kind==='characters'){
          if(v.portraitId&&v.portrait)image(v.portraitId,v.portrait)
          const dest=conflict?randomUUID():id
          if(!current||conflict)swap(table,api.createCharacter(pid,v.name).id,dest)
          api.saveCharacter(dest,{...v,name:v.name+suffix})
        }else{
          for(const x of [v.fromId,v.toId])if(!get('SELECT id FROM characters WHERE id=? AND project_id=? AND deleted_at IS NULL',x,pid))throw Error('Invalid link')
          if(current&&!conflict)api.saveRelationship(id,v)
          else{
            const link=api.createRelationship({...v,type:v.type+suffix})
            if(!conflict)swap(table,link.id,id)
          }
        }
        run('INSERT INTO mobile_receipts VALUES (?)',uid)
      })
    }
  }
}
module.exports={mobileMethods}
