import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {indexBook,makeEncoder,locate,quote,fit,cosine,sample,explain,clue} from './engine.js'
const html=readFileSync(new URL('./PhilTrace-Lens.html',import.meta.url),'utf8')
const {books,dict}=JSON.parse(gunzipSync(Buffer.from(html.match(/payload\s*=\s*"([^"]+)/)[1],'base64')))
books.map(indexBook)
const enc=makeEncoder(books,dict)
const points=books.flatMap(b=>locate(b,'reason'))
const pair=points.filter(p=>p.b===books[0]&&p.line===7029)
const model=fit(points,enc)
points.forEach(p=>p.hint=clue(p))
test('corpus spans preserve CRLF, sentence context, unique stable occurrence IDs',()=>{
 assert.equal(points.length,558)
 assert.equal(new Set(points.map(p=>p.id)).size,points.length)
 for(const p of points)assert.equal(p.b.text.slice(p.a,p.z).toLowerCase(),'reason')
 assert.equal(pair.length,2)
 assert.deepEqual(pair.map(p=>p.a+p.b.offset),[248730,248744])
 assert.equal(pair[0].lo,pair[1].lo)
 assert.ok(quote(pair[1],250).includes('passion influences'))
 assert.equal(pair[0].left[0],'which')
 assert.equal(pair[1].left[0],'is')
 assert.ok(cosine(pair[0].v,pair[1].v)<.99)
})
test('empty, single, and mixed selections use actual evidence and preserve focus in sample',()=>{
 assert.match(explain([],pair[1]).title,/暂无/)
 assert.match(explain([pair[0]],pair[1]).alt,/因此/)
 assert.match(explain([pair[1]],pair[1]).body,/欲望/)
 assert.match(explain(pair,pair[1]).title,/理性与理由/)
 const s=sample(points,pair[1]);assert.equal(s.length,8);assert.equal(s[0],pair[1])
 assert.equal(new Set(s).size,s.length)
})
test('new occurrence does not change fitted coordinates, case and phrase boundaries',()=>{
 const before=points.map(p=>[p.x,p.y])
 const b=indexBook({text:'Reasonable. For which\r\nREASON he acts. Is reason decisive?',key:'I',offset:0,first:1})
 const added=locate(b,'reason')
 assert.equal(added.length,2);assert.equal(locate(b,'for which reason').length,1)
 assert.ok(added.every(p=>model.project(p)&&p.approx&&Number.isFinite(p.x)))
 assert.deepEqual(before,points.map(p=>[p.x,p.y]))
 const again=fit(books.flatMap(b=>locate(b,'reason')),enc)
 assert.deepEqual(before,again.points.map(p=>[p.x,p.y]))
})
test('context-free evidence is not assigned an embedding',()=>{
 assert.equal(enc(locate(indexBook({key:'X',text:'reason',offset:0,first:1}),'reason')[0]),null)
})
