// Offsets are half-open UTF-16 indices. Keep CRLF and original line breaks intact.
export const tidy=s=>s.replace(/\s+/g,' ').trim()
export const termOf=s=>tidy(s).toLowerCase()
export const valid=s=>/^[a-z]+(?:[-'’ ][a-z]+)*$/.test(s)&&s.length<=72
const stop=new Set('the and but for nor yet with from their which there that its this these those then than was were are had has have can could should would may might will shall also one some any all his her our such who them him not only upon into when how what more other most been being about every thus same must well they does you did very much said man men may now'.split(' '))
export const useful=w=>w.length>2&&!stop.has(w)
function upper(arr,x){
 let l=0,r=arr.length
 while(l<r){const m=(l+r)>>1;if(arr[m]<=x)l=m+1;else r=m}
 return l
}
export function indexBook(b){
 b.lines=[0,...Array.from(b.text.matchAll(/\n/g),m=>m.index+1)]
 b.tokens=[];b.starts=[];b.breaks=[0]
 for(const m of b.text.matchAll(/[a-zA-Z]+|[.?!]+[”’"')\]]*(?=\s|$)/g)){
   if(/[a-z]/i.test(m[0])){b.tokens.push(m[0].toLowerCase());b.starts.push(m.index)}
   else if(!/\b(mr|dr|prof|mrs|e\.g|i\.e|viz|etc|[A-Z])$/i.test(b.text.slice(Math.max(0,m.index-7),m.index))) b.breaks.push(m.index+m[0].length)
 }
 b.breaks.push(b.text.length)
 return b
}
export function locate(b,term){
 if(!valid(term))throw Error('请输入英文单词或短语')
 const re=new RegExp('(?<![a-zA-Z0-9])'+term.replaceAll(' ','\\s+')+'(?![a-zA-Z0-9])','gi')
 const out=[]
 for(const m of b.text.matchAll(re)){
  if(out.length>5000)break
  const a=m.index,z=a+m[0].length
  const i=upper(b.starts,a)-1,j=upper(b.starts,z-1),s=upper(b.breaks,a)
  if(b.starts[i]!==a || b.starts[j-1]+b.tokens[j-1].length!==z)continue
  const lo=b.breaks[s-1],hi=b.breaks[s]
  const left=b.tokens.slice(Math.max(0,i-16),i).reverse(),right=b.tokens.slice(j,j+16)
  out.push({b,a,z,lo,hi,term,id:b.key+'-'+(b.offset+a)+'-'+(z-a),line:b.first+upper(b.lines,a)-1,left,right})
 }
 return out
}
export function quote(p,n=135){
 return tidy(p.b.text.slice(Math.max(p.lo,p.a-n),p.a)+'⟦'+p.b.text.slice(p.a,p.z)+'⟧'+p.b.text.slice(p.z,Math.min(p.hi,p.z+n)))
}
export function makeEncoder(books,dict){
 const counts=new Map(),vectors=new Map()
 let length=0
 for(const b of books)for(const w of b.tokens){counts.set(w,(counts.get(w)||0)+1);length++}
 function vec(w){
  if(!Object.hasOwn(dict,w))return null
  if(!vectors.has(w)){
   const bytes=Int8Array.from(atob(dict[w]),c=>c.charCodeAt(0))
   const norm=Math.hypot(...bytes)
   if(!norm)return null
   vectors.set(w,Float32Array.from(bytes,x=>x/norm))
  }
  return vectors.get(w)
 }
 return p=>{
  const sparse=new Map(),dense=new Float32Array(300)
  const add=(k,w)=>sparse.set(k,(sparse.get(k)||0)+w)
  for(const [side,list] of [['<',p.left],['>',p.right]]){
   list.forEach((w,i)=>{
    const weight=(useful(w)?1:.23)*Math.min(1.3,Math.log(1+length/(counts.get(w)||1))/7)/Math.pow(i+1,.61)
    const v=vec(w)
    if(v)for(let j=0;j<300;j++)dense[j]+=v[j]*weight
    add(w,weight)
    if(i<3)add(side+i+w,[1.08,.56,.29][i])
    if(!i&&list.length>1)add(side+list.slice(0,2).join(' '),1.16)
   })
  }
  const norm=Math.hypot(...sparse.values()),dn=Math.hypot(...dense)
  if(!norm)return null
  for(const [k,w] of sparse)sparse.set(k,w/norm)
  if(dn)for(let j=0;j<300;j++)dense[j]/=dn
  return {sparse,dense,dn}
 }
}
export function cosine(a,b){
 let score=0,dot=0
 for(const [k,v] of a.sparse)score+=v*(b.sparse.get(k)||0)
 if(!a.dn||!b.dn)return score
 for(let i=0;i<a.dense.length;i++)dot+=a.dense[i]*b.dense[i]
 return .56*score+.44*dot
}
// Neighbour graph layout. Only the similarity graph influences the fitted geometry.
function layout(landmarks){
 let seed=202612
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const n=landmarks.length,xy=landmarks.map(()=>[rand()*14-7,rand()*14-7])
 const sims=Array.from({length:n},()=>new Float32Array(n))
 for(let i=0;i<n;i++)for(let j=0;j<i;j++)sims[i][j]=sims[j][i]=cosine(landmarks[i].v,landmarks[j].v)
 const edges=sims.map((row,i)=>Array.from(row,(_,j)=>j).filter(j=>j!==i).sort((a,b)=>row[b]-row[a]).slice(0,14))
 let order=Array.from({length:n},(_,i)=>i)
 for(let epoch=0;epoch<200;epoch++){
  const rate=.48*(1-epoch/205)
  for(let i=n-1;i>0;i--){const j=Math.floor(rand()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  for(const i of order){
   const a=xy[i],near=edges[i]
   for(let k=0;k<near.length;k++){
    const j=near[k],b=xy[j]
    if(k&&rand()>Math.exp(12*(sims[i][j]-sims[i][near[0]]))*.75+.09)continue
    const dx=a[0]-b[0],dy=a[1]-b[1],f=rate/(1+dx*dx+dy*dy)
    a[0]-=f*dx;a[1]-=f*dy;b[0]+=f*dx;b[1]+=f*dy
    for(let t=0;t<5;t++){
     const c=xy[Math.floor(rand()*n)],x=a[0]-c[0],y=a[1]-c[1],d=x*x+y*y
     const h=rate*Math.min(3,2/((.04+d)*(1+d)))
     a[0]+=x*h;a[1]+=y*h
    }
   }
  }
 }
 const mx=xy.reduce((s,a)=>s+a[0],0)/n,my=xy.reduce((s,a)=>s+a[1],0)/n
 const scale=1/(Math.sqrt(xy.reduce((s,[x,y])=>s+(x-mx)**2+(y-my)**2,0)/n)||1)
 landmarks.forEach((p,i)=>{p.x=(xy[i][0]-mx)*scale;p.y=(xy[i][1]-my)*scale})
}
export function fit(points,encode){
 const validPoints=points.filter(p=>(p.v=encode(p)))
 const n=Math.min(900,validPoints.length)
 const base=Array.from({length:n},(_,i)=>validPoints[Math.floor(i*validPoints.length/n)])
 if(n)layout(base)
 function project(p){
  if(!p.v)p.v=encode(p)
  if(!p.v||n<2)return false
  const nearest=base.map(q=>[cosine(p.v,q.v),q]).sort((a,b)=>b[0]-a[0]).slice(0,7)
  let x=0,y=0,sum=0
  for(const [s,q] of nearest){
   const w=Math.exp(22*(s-nearest[0][0]))
   x+=w*q.x;y+=w*q.y;sum+=w
  }
  p.x=x/sum;p.y=y/sum;p.approx=true
  return true
 }
 for(const p of validPoints)if(p.x===undefined)project(p)
 return {points:validPoints,project,landmarks:n}
}


// Pattern evidence is independent of map position. Abstain on unmatched contexts.
const senses={
 link:['从前文引出结论','therefore · 因此（整句衔接）','承接前面的叙述，把它当作下一判断的根据'],
 ground:['说明理由或根据','ground · 依据','引出或追问某个判断、行动的根据'],
 faculty:['判断与行动中的理性','rational faculty · 理性能力','把理性看作人能运用的判断能力，或行动所遵循的准则'],
 norm:['衡量行动的理性准则','right reason · 正确的理性判断','用理性为行动或情感提供衡量标准'],
 claim:['权利的正当性','a right to · 享有某种权利','说明谁可以正当地提出某种要求'],
 liberty:['行动的自由','freedom to · 有做某事的自由','讨论行动者可以做什么，以及这种自由的范围'],
 virtue:['作为德性一部分的正义','virtue · 德性（相关概念）','限定了讨论的范围，作者只考察正义作为一种具体德性的含义'],
 distribution:['分配中的正义','distributive justice · 分配正义','关心共同体中的利益或负担应当如何分配'],
 just:['正义的要求','justice · 正义','把正义放在德性、法律或公正的讨论中'],
 cause:['产生结果的原因','cause and effect · 因果关系','把原因和它所产生的结果联系起来'],
 law:['规范与约束','law · 法律或法则','讨论人的行为在什么规则之下受到约束'],
 experience:['从经验取得依据','from experience · 从经验中','把经验作为形成或检验判断的依据']
}
export function clue(p){
 const l=tidy(p.b.text.slice(Math.max(p.lo,p.a-80),p.a)).toLowerCase()
 const r=tidy(p.b.text.slice(p.z,Math.min(p.hi,p.z+80))).toLowerCase()
 const hit=(key,phrase)=>({key,phrase,...Object.fromEntries(['title','alt','meaning'].map((k,i)=>[k,senses[key][i]]))})
 const before=rx=>l.match(rx)?.[0],after=rx=>r.match(rx)?.[0]
 let a
 if(p.term==='reason'){
  if((a=before(/\bfor (?:which|this|that|the same)($)/)))return hit('link',a+' reason')
  if((a=after(/^(?:why|for|to)\b/)))return hit('ground','reason '+a)
  if((a=before(/\b(?:a|any|little|no|some|every|another|without|the only|sufficient|good|much|more|strong|great|what|by)\b$/)))return hit('ground',a+' reason')
  if((a=before(/\b(?:right|correct|straight|practical)$/)))return hit('norm',a+' reason')
  if((a=after(/^(?:without (?:desire|passion)|itself|alone|and (?:passion|instinct|appetite|desire)|or (?:custom|passion))\b/)))return hit('faculty','reason '+a)
  if((a=before(/\b(?:human|pure|our|his|their|my|according to|contrary to|conformable to|obedient to|agreeable to|accordance with|exercise of|use of|dictates of|endowed with|possessed of|has|have|obey|governed by|guided by|faculty of)$/)))return hit('faculty',a+' reason')
 }
 if(p.term==='right'&&/^to\b/.test(r)&&/\b(a|the|his|their|our)$/.test(l))return hit('claim','right to')
 if(p.term==='liberty'&&/^(?:of|to)\b/.test(r))return hit('liberty','liberty '+p.right[0])
 if(p.term==='justice'&&/^,?\s*in the sense in which it is a part of virtue/.test(r))return hit('virtue','justice … a part of virtue')
 if(p.term==='justice'&&l.endsWith('distributive'))return hit('distribution','distributive justice')
 if(p.term==='justice'&&(a=before(/\b(?:distributive|legal|natural|political|administration of|rules of|principles of|virtue of)$/)))return hit('just',a+' justice')
 if(p.term==='cause'&&/^and effect/.test(r))return hit('cause','cause and effect')
 if(p.term==='law'&&(a=before(/\b(?:by|under|against|according to|established by|civil|positive|natural)$/)))return hit('law',a+' law')
 if(p.term==='experience'&&(a=before(/\b(?:from|by|upon|through)$/)))return hit('experience',a+' experience')
 return null
}
export function sample(rows,focus,max=8){
 const picked=[]
 if(!rows.length)return picked
 const groups=new Map()
 for(const p of rows){
  const k=p.hint?.key||'unknown'
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push(p)
 }
 if(rows.includes(focus))picked.push(focus)
 // Choose central examples per construction, then cover least similar contexts.
 for(const g of [...groups.values()].sort((a,b)=>b.length-a.length)){
  if(picked.length>=max||picked.some(p=>g.includes(p)))continue
  const pool=g.filter((_,i)=>i%Math.ceil(g.length/32)===0)
  const ranked=pool.map(p=>[pool.reduce((s,q)=>s+cosine(p.v,q.v),0),p]).sort((a,b)=>b[0]-a[0])
  picked.push(ranked[0][1])
 }
 const pool=rows.filter((_,i)=>i%Math.ceil(rows.length/240)===0)
 while(picked.length<max){
  let best=null,min=Infinity
  for(const p of pool)if(!picked.includes(p)){
   const s=Math.max(...picked.map(q=>cosine(p.v,q.v)))
   if(s<min){min=s;best=p}
  }
  if(!best)break
  picked.push(best)
 }
 return picked
}
export function explain(rows,focus){
 if(!rows.length)return {title:'圈内暂无词例',alt:'',body:'移动透镜或缩小地图，看看相邻的用法。'}
 const here=rows.includes(focus)?focus:null
 const counts=new Map(),freq=new Map()
 const bump=(m,k)=>m.set(k,(m.get(k)||0)+1)
 for(const p of rows){
  if(p.hint)bump(counts,p.hint.key)
  for(const w of new Set([...p.left.slice(0,5),...p.right.slice(0,5)]))if(useful(w)&&w!==p.term)bump(freq,w)
 }
 const sort=m=>[...m].sort((a,b)=>b[1]-a[1])
 const words=sort(freq).filter(([,n])=>n>=Math.min(2,rows.length)).slice(0,3).map(([w])=>w)
 const ranked=sort(counts)
 const p=here||rows[0],h=p.hint
 const key=ranked[0]?.[0]
 const different=ranked.find(([k])=>!([key,k].every(x=>['faculty','norm'].includes(x))||[key,k].every(x=>['ground','link'].includes(x))||k===key))
 const mixed=different&&p.term==='reason'
 const unit=k=>{
  const forms=new Map()
  for(const q of rows)if(q.hint?.key===k)bump(forms,q.hint.phrase)
  const [form]=sort(forms)[0]
  return rows.find(q=>q.hint?.key===k&&q.hint.phrase===form).hint
 }
 const lead=key&&unit(key)
 const pair=rows.length>1
 let title=mixed?(key==='link'&&ranked[0][1]>rows.length/2?'从理由引出结论':'理性与理由'):lead?.title||'从上下文辨认用法'
 let alt=mixed?(key==='link'?'therefore · 因此（整个短语）':'理性能力 · 理由或根据'):lead?.alt||(words.length?'邻词  ·  '+words.join('  ·  '):p.term)
 let body=''
 if(mixed){
  const [a,b]=[lead,unit(different[0])]
  const describe=c=>{
   if(c.phrase==='without reason')return '“without reason” 则表示某种做法缺乏根据'
   if(c.phrase==='reason to')return '“reason to …” 则引出做某件事的理由'
   if(c.phrase==='our reason')return '“our reason” 指人用来判断的理性能力'
   if(c.key==='ground')return '“'+c.phrase+'” 关涉某个说法或行动有何根据'
   if(c.key==='link')return '“'+c.phrase+'” 承接前文，引出结论'
   if(c.key==='norm')return '“'+c.phrase+'” 强调衡量行动的准则'
   return '“'+c.phrase+'” 中的理性是一种判断能力或行动准则'
  }
  const amount=rows.filter(q=>q.hint?.phrase===a.phrase).length
  body=(amount>rows.length/2?'有 '+amount+' 处用 ':'')+describe(a)+'。'+describe(b)+'。'
 }else if(lead){
  body='“'+lead.phrase+'” '+lead.meaning+'。'
  if(pair&&ranked[0][1]<rows.length)body+=(ranked[0][1]===1?'圈内只有这一处符合该线索。':'有 '+ranked[0][1]+' 处呈现类似线索，其余用例需逐句核对。')
 }else{
  const snippet=quote(p,34).replace(/[⟦⟧]/g,'')
  body=pair&&words.length?'这些用例附近反复出现 '+words.join('、')+'。':''
  body+=(here?'选中的原文':'圈内一例')+'写道 “'+snippet+'”。'+(pair?'仅凭邻词还不能认定它们同义。':'只有这一例，需结合前后文判断。')
 }
 if(h&&here){
  if(h.key==='link'&&mixed&&h.phrase===lead.phrase){
   if(/\breason without desire\b/i.test(p.b.text.slice(p.z,p.hi)))body+='同句后一个 reason 受 without desire 限定，谈的是理性。'
  }else if(h.phrase==='reason without desire'){
   const noun=tidy(p.b.text.slice(Math.max(p.lo,p.a-24),p.a)).match(/(\w+)\s+is$/i)?.[1]
   if(noun)body+=(noun.toLowerCase()==='law'?'选句把法律':'选句把 '+noun+' ')+'说成不受欲望左右的理性。'
   if(!mixed&&/for which reason\s+\w+\s+is\s+$/i.test(p.b.text.slice(Math.max(p.lo,p.a-48),p.a)))body+='同句前面的 for which reason 则可整体读作“因此”。'
  }else if(mixed||h.key!==key||h.phrase!==lead.phrase)body+='选中的 “'+h.phrase+'” 在这里'+h.meaning+'。'
  if(h.key==='link'&&h.phrase==='for which reason'&&!mixed)body+='可以把整个短语读作“因此”，单独替换这个名词会改变句法。'
 }
 if(here&&!h&&lead)body+='选中处尚无明确的句式线索。'
 if(!mixed&&lead&&pair&&ranked[0][1]<rows.length/2)title=lead.title+'（部分）'
 if(!mixed&&lead&&here&&h&&h.key!==key&&p.term==='justice'){title=h.title;alt=h.alt}
 return {title,alt,body}
}

