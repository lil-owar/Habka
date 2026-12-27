import React,{useState} from 'react'
import {Photo,Sheet} from './tools'
import {ArrowRight,Camera,Plus,Trash2,Pencil,Network} from 'lucide-react'

const fields={appearance:'المظهر',personality:'الشخصية',background:'الخلفية',goals:'الأهداف',strengths:'نقاط القوة',fears:'المخاوف',secrets:'الأسرار',notes:'الملاحظات',free:'تفاصيل إضافية'}
export function avatar(c){
  return c?.portrait?<img className="avatar" src={c.portrait} alt=""/>:<span className="avatar">{c?.name?.slice(0,1)||'؟'}</span>
}
export function MapView({p,open,save}){
  const [moving,move]=useState(null)
  const count=p.characters.length
  const width=Math.max(340,Math.ceil(Math.sqrt(count))*170,...p.characters.flatMap(c=>[Math.abs(c.x||0)*2+120,Math.abs(c.y||0)*2+120]))
  const center=width/2
  const pts=p.characters.map((c,i)=>{
    const angle=i*2*Math.PI/count
    const clamp=v=>Math.min(width-55,Math.max(55,v))
    return {c,x:clamp(center+(c.x??Math.cos(angle)*(center-64))),y:clamp(center+(c.y??Math.sin(angle)*(center-64)))}
  })
  return <><p>اضغط على شخصية لفتح ملفها أو اسحبها لتغيير مكانها.</p>
    <div className="map"><div className="sheet" style={{width,height:width}}>
      <svg width={width} height={width}>{p.relationships.map(r=>{
        const a=pts.find(t=>t.c.id===r.fromId),b=pts.find(t=>t.c.id===r.toId)
        return a&&b&&<g key={r.id}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth="1.4"/>
          <text x={(a.x+b.x)/2} y={(a.y+b.y)/2-8} fill="currentColor" textAnchor="middle">{r.type}</text></g>
      })}</svg>
      {pts.map(({c,x,y})=><button className="node" key={c.id} style={{left:x,top:y}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move([e.clientX,e.clientY])}}
        onPointerMove={e=>{if(moving)e.currentTarget.style.translate=(e.clientX-moving[0])+'px '+(e.clientY-moving[1])+'px'}}
        onPointerCancel={e=>{e.currentTarget.style.translate='';move(null)}}
        onPointerUp={e=>{
          if(!moving)return
          const a=e.clientX-moving[0],b=e.clientY-moving[1]
          e.currentTarget.style.translate='';move(null)
          if(Math.hypot(a,b)<5)open(c)
          else save('characters',{...c,x:Math.round(Math.max(55,Math.min(width-55,x+a))-center),y:Math.round(Math.max(55,Math.min(width-55,y+b))-center)})
        }}>{avatar(c)}<b>{c.name}</b></button>)}
    </div></div></>
}
export function Profile({c,p,back,save,remove,notice}){
  const [link,set]=useState(null)
  const patch=data=>save('characters',{...c,...data})
  const peers=p.characters.filter(x=>x.id!==c.id)
  return <>
    <header><button aria-label="رجوع" onClick={back}><ArrowRight/></button><small>{notice}</small><button aria-label="نقل للسلة" onClick={()=>remove('characters',c)}><Trash2/></button></header>
    <div className="profile"><Photo onPick={portrait=>patch({portrait,portraitId:crypto.randomUUID()})}>{avatar(c)}<Camera/></Photo>
      <input className="title" value={c.name} placeholder="اسم الشخصية" onChange={e=>patch({name:e.target.value})}/>
      {c.portrait&&<button onClick={()=>patch({portraitId:null,portrait:null})}>إزالة الصورة</button>}</div>
    <article>
      <label>اللقب<input value={c.alias} onChange={e=>patch({alias:e.target.value})}/></label>
      <label>الدور<input value={c.role} onChange={e=>patch({role:e.target.value})}/></label>
      <label>نبذة<textarea value={c.summary} onChange={e=>patch({summary:e.target.value})}/></label>
      <label>وسوم<input key={c.id} defaultValue={c.tags.join('، ')} onChange={e=>patch({tags:e.target.value.split(/[,،]/).map(x=>x.trim()).filter(Boolean)})}/></label>
    </article>
    <article><header><h2><Network/> العلاقات</h2><button disabled={!peers.length} onClick={()=>set({id:crypto.randomUUID(),projectId:p.id,fromId:c.id,toId:peers[0].id,type:'',description:'',directed:false})}><Plus/> علاقة</button></header>
      {!peers.length&&<p>أضف شخصية ثانية لربطهما.</p>}
      {p.relationships.filter(r=>r.fromId===c.id||r.toId===c.id).map(r=>{
        const peer=peers.find(x=>x.id===(r.fromId===c.id?r.toId:r.fromId))
        return peer&&<button className="row" key={r.id} onClick={()=>set(r)}>{avatar(peer)}<span className="grow">{peer.name}<small>{r.type} · {r.description}</small></span><Pencil/></button>
      })}</article>
    <article><h2>تفاصيل الشخصية</h2>{Object.entries(fields).map(([key,label])=>
      <details key={key}><summary>{label} {c.fields[key]?'•':''}</summary>
      <textarea value={c.fields[key]||''} onChange={e=>patch({fields:{...c.fields,[key]:e.target.value}})}/></details>)}</article>
    {link&&<Sheet close={()=>set(null)} title="علاقة">
      <label>من<select value={link.fromId} onChange={e=>set({...link,fromId:e.target.value})}>{p.characters.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>إلى<select value={link.toId} onChange={e=>set({...link,toId:e.target.value})}>{p.characters.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <input autoFocus placeholder="نوع العلاقة" value={link.type} onChange={e=>set({...link,type:e.target.value})}/>
      <textarea placeholder="وصف العلاقة" value={link.description} onChange={e=>set({...link,description:e.target.value})}/>
      <label><input type="checkbox" checked={link.directed} onChange={e=>set({...link,directed:e.target.checked})}/> في اتجاه واحد</label>
      <button disabled={!link.type.trim()||link.fromId===link.toId} className="primary" onClick={()=>{save('relationships',link);set(null)}}>حفظ العلاقة</button>
      {p.relationships.some(r=>r.id===link.id)&&<button className="danger" onClick={()=>{remove('relationships',link);set(null)}}>حذف العلاقة</button>}
    </Sheet>}
  </>
}
