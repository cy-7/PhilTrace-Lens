// Local, opt-in handoff. One random workspace per invocation. No file-serving routes.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
const random=()=>randomBytes(16).toString('hex')
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
const invalid=()=>{throw Error('Invalid evidence set')}
function compact(c){
  if(!c || !Number.isSafeInteger(c.count) || c.count<1 || !Array.isArray(c.examples) || !c.examples.length || c.examples.length>10) invalid()
  const examples=c.examples.map(row=>{
    if(!row|| !clean(row.id,50)|| !clean(row.text,1100))invalid()
    return {id:clean(row.id,50),source:clean(row.source,180),text:clean(row.text,1100),topic:clean(row.topic,100),role:clean(row.role,45)}
  })
  return {count:c.count,unit:clean(c.unit,40),breakdown:clean(c.breakdown,600),examples}
}
export async function createBridge(){
  const handles=new Map(), submissions=new Map()
  const html=await readFile(new URL('./PhilTrace-Lens.html',import.meta.url))
  const expiry=()=>Date.now()+60*60*1000
  const prune=()=>{for(const m of [handles,submissions]) for(const [k,v] of m) if(v.until<Date.now())m.delete(k)}
  let origin
  const server=createServer(async(req,res)=>{
    const reply=(status,data,type='text/plain; charset=utf-8')=>{
      res.writeHead(status,{'content-type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',"Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
      res.end(data)
    }
    try{
      prune()
      if('http://'+req.headers.host!==origin || (req.headers.origin && req.headers.origin!==origin))return reply(403,'Invalid origin')
      const [path]=req.url.split('?'),[,secret,action,key]=path.split('/')
      const handle=handles.get(secret)
      if(!handle)return reply(404,'This reading session has expired. Please reopen PhilTrace.')
      if(req.method==='GET' && action==='')return reply(200,html,'text/html; charset=utf-8')
      if(req.method==='POST' && action==='send'){
        if(req.headers.origin!==origin || req.headers['content-type']!=='application/json')return reply(403,'Local UI only')
        let body=''
        req.setEncoding('utf8')
        for await(const part of req){body+=part;if(body.length>65000)return reply(413,'Too large')}
        const data=JSON.parse(body)
        const bundle={concept:clean(data.concept,100),method:clean(data.method,250),current:compact(data.current),pinned:data.pinned?compact(data.pinned):null}
        if(!bundle.concept)return reply(400,'Missing term')
        if(submissions.size>=100)return reply(429,'Too many pending submissions')
        const code=random().slice(0,16)
        submissions.set(code,{secret,bundle,until:expiry(),note:null})
        return reply(200,JSON.stringify({code}),'application/json')
      }
      if(req.method==='GET'&&action==='note'&&submissions.get(key)?.secret===secret){
        return reply(200,JSON.stringify({note:submissions.get(key).note}),'application/json')
      }
      return reply(404,'Unknown operation')
    }catch{return reply(400,'Invalid request')}
  })
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  origin='http://127.0.0.1:'+server.address().port
  server.unref()
  const timer=setInterval(prune,60000);timer.unref()
  const get=code=>{prune();const x=submissions.get(code);if(!x)throw Error('没有此选区或选区已过期，请在地图中重新交给 DSH。');return x}
  return {
    open(term='reason'){prune();if(handles.size>=100)throw Error('Too many open pages')
      const secret=random();handles.set(secret,{until:expiry()})
      return origin+'/'+secret+'/#'+encodeURIComponent(clean(term,72)||'reason')},
    read(code){const item=get(code);item.seen=true;return structuredClone(item.bundle)},
    annotate(code,summary,limit,ids){
      const item=get(code)
      if(!item.seen)throw Error("请先读取选区。")
      const all=[...item.bundle.current.examples,...(item.bundle.pinned?.examples||[])]
      const used=Array.from(new Set(String(ids).split(/[,，\s]+/).filter(Boolean)))
      if(!used.length || used.some(id=>!all.some(e=>e.id===id))) throw Error('引用必须使用本次提供的词例 ID。')
      if(!clean(summary,900)||!clean(limit,650))throw Error('请同时填写候选概括和限制。')
      item.note={summary:clean(summary,900),limit:clean(limit,650),ids:used}
      return '已将候选概括送回原选区，等待研究者核对。'
    },
    close(){handles.clear();submissions.clear();clearInterval(timer);server.close();server.closeAllConnections()}
  }
}
