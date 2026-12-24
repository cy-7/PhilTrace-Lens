import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {apply} from './index.js'
import {createBridge} from './bridge.js'
const packet={concept:'reason',method:'test',current:{unit:'test',count:1,examples:[{id:'P7029.2',source:'Politics',text:'for which reason law is ⟦reason⟧ without desire.'}]}}
test('three registry entries, explicit submit, validate citation, return to original page',async t=>{
 const reg=new Map()
 apply({effect:fn=>t.after(fn()),tools:{register(tool){reg.set(tool.name,tool)}}})
 assert.equal(reg.size,3)
 const call=(name,args)=>reg.get('philtrace_'+name).execute(args)
 const url=new URL(await call('open',{term:'reason'}))
 assert.equal(url.hostname,'127.0.0.1')
 const page=await (await fetch(url)).text();assert.ok(page.includes('语义透镜'))
 const send=new URL('send',url)
 const response=await fetch(send,{method:'POST',body:JSON.stringify(packet),headers:{origin:url.origin,'content-type':'application/json'}})
 assert.equal(response.status,200)
 const {code}=await response.json()
 const got=JSON.parse(await call('read',{code}))
 assert.equal(got.current.examples[0].id,'P7029.2')
 await assert.rejects(call('read',{code:'not-a-code'}))
 await assert.rejects(call('note',{code,summary:'x',limit:'y',ids:'E000'}))
 await call('note',{code,summary:'x',limit:'y',ids:'P7029.2'})
 const note=await (await fetch(new URL('note/'+code,url))).json()
 assert.equal(note.note.summary,'x')
 const other=new URL(await call('open',{term:'justice'}))
 assert.equal((await fetch(new URL('note/'+code,other))).status,404)
})
test('reject third-party origins, undeclared paths, oversized samples',async t=>{
 const b=await createBridge();t.after(()=>b.close())
 const root=new URL(b.open())
 assert.equal((await fetch(new URL('private.txt',root))).status,404)
 const send=(origin,data)=>fetch(new URL('send',root),{method:'POST',body:JSON.stringify(data),headers:{origin,'content-type':'application/json'}})
 assert.equal((await send('https://example.com',packet)).status,403)
 assert.equal((await send(root.origin,{...packet,concept:'x'.repeat(66000)})).status,413)
 assert.equal((await send(root.origin,{})).status,400)
})
