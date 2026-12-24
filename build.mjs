// Rebuild the browser and DSH entry from the same four texts. No network or model files.
import {readFile,writeFile} from 'node:fs/promises'
import {gzipSync,gunzipSync} from 'node:zlib'
import {useful} from './engine.js'
const file=name=>new URL(name,import.meta.url)
const read=name=>readFile(file(name),'utf8')
const books=JSON.parse(gunzipSync(await readFile(file('books.json.gz'))))

// Positive pointwise mutual information with the 300 most common content words.
// Count context within six places on both sides, excluding the center position.
function distributionalVectors(books){
 const texts=books.map(b=>b.text.toLowerCase().match(/[a-z]+/g))
 const counts=new Map()
 for(const words of texts)for(const w of words)counts.set(w,(counts.get(w)||0)+1)
 const axes=[...counts].filter(([w])=>useful(w)).sort((a,b)=>b[1]-a[1]).slice(0,300)
 const index=new Map(axes.map(([w],i)=>[w,i]))
 const cols=new Uint32Array(300),rows=new Map()
 let total=0
 for(const words of texts){
  for(const [i,w] of words.entries()){
   if(!useful(w)||counts.get(w)<4)continue
   if(!rows.has(w))rows.set(w,new Uint32Array(300))
   const row=rows.get(w)
   for(let j=Math.max(i-6,0);j<=Math.min(i+6,words.length-1);j++){
    const col=index.get(words[j])
    if(i===j||col===undefined)continue
    row[col]++;cols[col]++;total++
   }
  }
 }
 const vectors=Object.create(null)
 for(const [w,row] of rows){
  const n=row.reduce((a,b)=>a+b,0)
  if(!n)continue
  const ppmi=Array.from(row,(c,i)=>c?Math.max(0,Math.log(c*total/(cols[i]*n))):0)
  const peak=Math.max(...ppmi)
  if(peak)vectors[w]=Buffer.from(ppmi.map(v=>Math.round(127*v/peak))).toString('base64')
 }
 return vectors
}
const dict=distributionalVectors(books)
const encoded=gzipSync(JSON.stringify({books,dict}),{level:9}).toString('base64')
const js=(await read('engine.js')).replace(/^export /gm,'')+'\n'+await read('app.js')
const css=await read('style.css')
const html=(await read('page.html')).replace('/*STYLE*/',()=>css).replace('/*JS*/',()=>js).replace('/*DATA*/',()=>JSON.stringify(encoded))
await writeFile(file('PhilTrace-Lens.html'),html)
console.log(books.length,'texts,',Object.keys(dict).length,'vectors,',html.length,'characters')
