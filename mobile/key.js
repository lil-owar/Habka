import {Capacitor,registerPlugin} from '@capacitor/core'
import {get,set} from 'idb-keyval'
import {useKeyProvider} from '../sync/local.mjs'
if(Capacitor.getPlatform()==='android'){
  const plugin=registerPlugin('HabkaKey')
  let cached
  useKeyProvider(async()=>{
    if(cached)return cached
    const saved=await get('habka-android-wrap')
    const result=await plugin.localKey(saved||{})
    if(!saved)await set('habka-android-wrap',{iv:result.iv,wrapped:result.wrapped})
    cached=await crypto.subtle.importKey('raw',Uint8Array.from(atob(result.key),c=>c.charCodeAt(0)),
      'AES-GCM',false,['encrypt','decrypt'])
    return cached
  })
}
