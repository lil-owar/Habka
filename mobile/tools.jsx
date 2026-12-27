import React,{useState,useEffect,useRef} from 'react'
import {useEditor,EditorContent} from '@tiptap/react'
import {extensions} from '../src/editor/extensions'
import {useMobileImages} from '../src/editor/ImageView'
import {findState,setQuery,step,replaceCurrent,replaceAll} from '../src/editor/find'
import {collectNotes,setNote,setFoot} from '../src/editor/notes'
import {HIGHLIGHTS,ERASER} from '../src/lib/highlight'
import {Toolbar} from '../src/components/Toolbar'
import {ArrowRight,Search,Ellipsis,Focus,Minimize2,X,Camera,Share2} from 'lucide-react'
import {Capacitor} from '@capacitor/core'
import {Filesystem,Directory} from '@capacitor/filesystem'
import {Share} from '@capacitor/share'

export function Sheet({title,close,children}){
  const ref=useRef()
  useEffect(()=>{ref.current.showModal()},[])
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <section><header><h2>{title}</h2><button aria-label="إغلاق" onClick={close}><X/></button></header>{children}</section>
  </dialog>
}
export function Photo({onPick,children}){
  const f=useRef()
  return <><button type="button" aria-label="اختيار صورة" onClick={()=>f.current.click()}>{children||<Camera/>}</button>
    <input hidden ref={f} type="file" accept="image/*" onChange={async e=>{
      const file=e.target.files[0];e.target.value=''
      if(!file)return
      try{
        const img=await createImageBitmap(file), canvas=document.createElement('canvas')
        const scale=Math.min(1,1280/Math.max(img.width,img.height))
        canvas.width=Math.max(1,img.width*scale);canvas.height=Math.max(1,img.height*scale)
        const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
        onPick(canvas.toDataURL('image/jpeg',0.85))
      }catch{alert('تعذر قراءة الصورة')}
    }}/></>
}
export function textOf(node){
  return node.text??(node.content||[]).map(textOf).join(node.type==='doc'?'\n':'')
}
export const words=d=>textOf(d.content).trim().split(/\s+/u).filter(Boolean).length
export async function share(blob,name){
  if(Capacitor.isNativePlatform()){
    const data=await new Promise((resolve,reject)=>{
      const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)
    })
    const file=await Filesystem.writeFile({directory:Directory.Cache,path:name.replace(/[^\p{L}\p{N}. -]/gu,'_'),data})
    await Share.share({title:name,files:[file.uri]})
  }else{
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
}
export async function wordFile(title,docs){
  const {Document,Paragraph,TextRun,Packer}=await import('docx')
  const line=(text,bold=false)=>new Paragraph({bidirectional:true,children:[new TextRun({text,bold,rightToLeft:true})]})
  const children=docs.flatMap(d=>[line(d.title,true),...textOf(d.content).split('\n').map(x=>line(x))])
  await share(await Packer.toBlob(new Document({sections:[{children}]})),(title||'Habka')+'.docx')
}
export function Writer({doc,project,change,back,notice,history,remove,size}){
  const [panel,set]=useState(''),[focus,mode]=useState(false),[color,tint]=useState(HIGHLIGHTS[0].color)
  const [query,search]=useState(''),[to,replace]=useState(''),[note,annotate]=useState('')
  const [tick,render]=useState(0)
  const file=useRef(), extra=useRef({}), pics=useRef({...project.images})

  useMobileImages(pics.current)
  const editor=useEditor({extensions,content:doc.content,textDirection:'auto',enableContentCheck:true,
    editorProps:{attributes:{class:'prose',spellcheck:'true'},scrollThreshold:{top:90,bottom:145,left:0,right:0},scrollMargin:{top:90,bottom:155,left:0,right:0}},
    onContentError:({editor})=>{editor.setEditable(false);alert('تنسيق غير مدعوم. افتح الصفحة على الكمبيوتر.')},
    onUpdate:({editor})=>{if(editor.isEditable)change({content:editor.getJSON()},extra.current)},
  })
  if(!editor)return null
  const close=()=>{set('');setQuery(editor,'');search('');annotate('')}
  const notes=collectNotes(editor)
  const openNote=()=>{if(editor.state.selection.empty){alert('حدّد الكلمات أولًا');return}set('تعليق')}
  function act(fn){fn();render(tick+1)}
  return <div className={'writer '+(focus?'focused':'')}>
    <header><button aria-label="رجوع" onClick={back}><ArrowRight/></button>
      <div className="grow"><small>{words(doc)} كلمة · {notice}</small></div>
      <button aria-label="بحث" onClick={()=>set('بحث واستبدال')}><Search/></button>
      <button aria-label="تركيز" onClick={()=>mode(!focus)}>{focus?<Minimize2/>:<Focus/>}</button>
      <button aria-label="خيارات" onClick={()=>set('خيارات الصفحة')}><Ellipsis/></button>
    </header>
    <input className="title" aria-label="عنوان الصفحة" placeholder="عنوان الصفحة" dir="auto" value={doc.title} onChange={e=>change({title:e.target.value})}/>
    <EditorContent editor={editor} style={{fontSize:size}}/>
    <div ref={file} hidden><Photo onPick={data=>{
      const src='mihbar-asset://a/'+crypto.randomUUID()
      extra.current[src]=pics.current[src]=data;useMobileImages(pics.current)
      editor.chain().focus().setImage({src}).run()
    }}/></div>
    {!focus&&<Toolbar editor={editor} onImage={()=>file.current.querySelector('button').click()} onNote={openNote}
      onFootnote={()=>set('حاشية')} pen={editor.isActive('highlight')} color={color} onPen={c=>{
        if(c&&c!==ERASER){tint(c);editor.chain().focus().setHighlight({color:c}).run()}
        else editor.chain().focus().unsetHighlight().run()
      }}/>}
    {panel&&<Sheet title={panel} close={close}>
      {panel==='خيارات الصفحة'&&<>
        <label>حالة الصفحة<select value={doc.status} onChange={e=>change({status:e.target.value})}>
          {['Idea','Draft','Revising','Final'].map((x,i)=><option key={x} value={x}>{['فكرة','مسودة','قيد المراجعة','مكتملة'][i]}</option>)}
        </select></label>
        <label>النوع<input value={doc.docType} onChange={e=>change({docType:e.target.value})}/></label>
        <label>القسم<select value={doc.parentId||''} onChange={e=>change({parentId:e.target.value||null})}><option value="">بدون قسم</option>
          {project.docs.filter(x=>x.kind==='section'&&x.area===doc.area).map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
        <button onClick={()=>set('التعليقات والحواشي')}>التعليقات والحواشي · {notes.notes.length+notes.feet.length}</button>
        <button onClick={()=>set('نسخ محلية سابقة')}>نسخ محلية سابقة · {history.length}</button>
        <button onClick={()=>wordFile(doc.title,[doc]).catch(()=>alert('تعذّر تصدير الملف'))}><Share2/> تصدير النص إلى Word</button>
        <button className="danger" onClick={remove}>نقل للسلة</button>
      </>}
      {panel==='بحث واستبدال'&&<>
        <input placeholder="بحث داخل الصفحة" value={query} onChange={e=>{search(e.target.value);setQuery(editor,e.target.value)}}/>
        <small>{findState(editor).matches.length} نتيجة</small>
        <div className="group"><button onClick={()=>act(()=>step(editor,-1))}>السابق</button><button onClick={()=>act(()=>step(editor,1))}>التالي</button></div>
        <input placeholder="استبدال بـ" value={to} onChange={e=>replace(e.target.value)}/>
        <div className="group"><button onClick={()=>act(()=>replaceCurrent(editor,to))}>استبدال</button>
        <button onClick={()=>{if(confirm('استبدال كل النتائج؟'))act(()=>replaceAll(editor,to))}}>استبدال الكل</button></div></>}
      {['تعليق','حاشية'].includes(panel)&&<><textarea autoFocus value={note} onChange={e=>annotate(e.target.value)}/>
        <button className="primary" disabled={!note.trim()} onClick={()=>{
          if(panel==='تعليق')editor.chain().setMark('comment',{id:crypto.randomUUID(),note}).run()
          else editor.chain().insertContent({type:'footnote',attrs:{text:note}}).run()
          close()
        }}>إضافة</button></>}
      {panel==='التعليقات والحواشي'&&<>
        {notes.notes.map(n=><article key={n.id}><small>{n.quote}</small><p>{n.note}</p>
          <button onClick={()=>{const text=prompt('تعديل التعليق',n.note);if(text)setNote(editor,n.id,text)}}>تعديل</button>
          <button onClick={()=>setNote(editor,n.id,null)}>حذف</button></article>)}
        {notes.feet.map(n=><article key={n.pos}>{n.text}<button onClick={()=>{const v=prompt("تعديل الحاشية",n.text);if(v)setFoot(editor,n.pos,v)}}>تعديل</button><button onClick={()=>setFoot(editor,n.pos,null)}>حذف</button></article>)}</>}
      {panel==='نسخ محلية سابقة'&&history.map((h,i)=><article key={i}><small>{new Date(h.at).toLocaleString('ar-EG')}</small><p>{textOf(h.content).slice(0,130)}</p>
        <button onClick={()=>{if(confirm('استرجاع النص؟')){editor.commands.setContent(h.content);close()}}}>استرجاع</button></article>)}
    </Sheet>}
  </div>
}
