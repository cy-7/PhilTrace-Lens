'use strict'
const $=id=>document.getElementById(id)
const el=(tag,t,cls)=>{const n=document.createElement(tag);n.textContent=t??'';if(cls)n.className=cls;return n}
const btn=(t,fn,cls)=>{const b=el('button',t,cls);b.onclick=fn;return b}
const txt=(id,t)=>$(id).textContent=t
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const ctx=$('map').getContext('2d'),modal=$('modal')
const host=/^\/[0-9a-f]{32}\/$/.test(location.pathname)&&location.protocol==='http:'&&location.hostname==='127.0.0.1'
let books,encode,hasVectors,term,points=[],focus,inside=[],model,signature,frame,timer,anim,drag,space=false,manual=null,side=1
let w,h,r,unit,small,sequence=0
const camera={x:0,y:0,k:1},lens={x:0,y:0},imports=[],cache=new Map(),notes=new Map(),pending=new Map()
let toastTimer
function toast(t){txt('status',t);$('status').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('status').hidden=true,3600)}
function format(p){return p.b.author+'  /  '+p.b.title+'  ·  L. '+p.line}
function excerpt(p,n){
 const f=document.createDocumentFragment(),l=p.b.text.slice(Math.max(p.lo,p.a-n),p.a),m=p.b.text.slice(p.a,p.z),after=p.b.text.slice(p.z,Math.min(p.hi,p.z+n))
 f.append((p.a-p.lo>n?'…':'')+l,el('b',m),after+(p.hi-p.z>n?'…':''))
 return f
}
function show(title,...items){
 $('reader').hidden=true;$('menu').hidden=true
 txt('heading',title);$('content').replaceChildren(...items);if(!modal.open)modal.showModal();modal.scrollTop=0
}
function close(){modal.close();$('reader').hidden=true;paintSoon()}
$('dismiss').onclick=close;$('closeReader').onclick=close
modal.onclick=e=>{if(e.target===modal&& !modal.matches(':hover'))close()}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu,#more'))$('menu').hidden=true})
$('more').onclick=()=>$('menu').hidden=!$('menu').hidden
function resize(){
 w=innerWidth;h=innerHeight;small=w<=760
 const d=devicePixelRatio||1
 $('map').width=w*d;$('map').height=h*d;ctx.setTransform(d,0,0,d,0,0)
 r=small?Math.min(102,w*.255,h*.128):clamp(h*.15,96,126)
 unit=Math.min(w*.36,h*.46)
 if(focus)home(false)
}
function home(reset=true){
 cancelAnimationFrame(anim)
 if(reset)camera.k=1
 lens.x=w*(small?.5:.415);lens.y=h*(small?.29:.515)
 camera.x=lens.x-focus.x*unit*camera.k;camera.y=lens.y-focus.y*unit*camera.k
 manual=null;side=1;paint()
}
function updateSource(){
 txt('source',format(focus)+(focus.approx?'  ·  近似定位':'')+'   ↗')
 $('excerpt').replaceChildren(excerpt(focus,48))
 const peers=points.filter(p=>p.b===focus.b&&p.lo===focus.lo&&p.hi===focus.hi)
 const i=(peers.indexOf(focus)+1)%peers.length
 $('sibling').hidden=peers.length<2
 if(peers.length>1){
  txt('sibling','切换到同句第 '+(i+1)+' 处 ↗')
  $('sibling').onclick=()=>{close();select(peers[i])}
 }
}
function select(p,snap=false){
 focus=p;updateSource();manual=null;cancelAnimationFrame(anim)
 if(snap)return home()
 const x=clamp(p.sx,r+14,w-r-14),y=small?clamp(p.sy,r+56,h*.37):clamp(p.sy,r+65,h-r-79)
 const start=performance.now(),dx=x-lens.x,dy=y-lens.y,px=x-p.sx,py=y-p.sy
 const ox=lens.x,oy=lens.y,cx=camera.x,cy=camera.y
 function move(t){
  const f=1-(1-clamp((t-start)/245,0,1))**3
  lens.x=ox+dx*f;lens.y=oy+dy*f;camera.x=cx+px*f;camera.y=cy+py*f
  paint()
  if(f<1)anim=requestAnimationFrame(move)
 }
 anim=requestAnimationFrame(move)
}
function position(){
 const note=$('note'),nw=note.offsetWidth,nh=note.offsetHeight
 let x,y
 if(manual)({x,y}=manual)
 else if(small){x=(w-nw)/2;y=lens.y<h*.53?Math.min(h-nh-62,lens.y+r+20):60}
 else{
  const gap=r+28
  if(side===1&&lens.x+gap+nw>w-14&&lens.x>w*.52)side=-1
  if(side===-1&&lens.x-gap-nw<14&&lens.x<w*.48)side=1
  x=side===1?lens.x+gap:lens.x-gap-nw
  y=lens.y-r-nh*.34
 }
 x=clamp(x,12,w-nw-12);y=clamp(y,small?55:68,h-nh-(small?57:81))
 if(!manual&&focus.sx>x-10&&focus.sx<x+nw+10&&focus.sy>y-10&&focus.sy<y+nh+10){
  if(!small&&side===1&&lens.x-r-nw>28)x=lens.x-r-nw-22
  else if(!small&&side===-1&&lens.x+r+nw<w-28)x=lens.x+r+22
  else if(focus.sy+nh+95<h)y=focus.sy+18
  else if(focus.sy>nh+85)y=focus.sy-nh-18
 }
 note.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';note.style.left=note.style.top='0'
 const ax=clamp(lens.x,x,x+nw),ay=clamp(lens.y-42,y+18,y+nh-18)
 const d=Math.hypot(ax-lens.x,ay-lens.y)
 if(d>r&&$('reader').hidden){
  ctx.beginPath();ctx.moveTo(lens.x+(ax-lens.x)*r/d,lens.y+(ay-lens.y)*r/d);ctx.lineTo(ax,ay);ctx.strokeStyle='#888b80';ctx.lineWidth=.9;ctx.stroke()
 }
}
function circle(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI)}
function paint(){
 if(!focus)return
 ctx.clearRect(0,0,w,h)
 const next=[]
 for(const p of points){
  const x=p.sx=camera.x+p.x*unit*camera.k,y=p.sy=camera.y+p.y*unit*camera.k
  const d=(x-lens.x)**2+(y-lens.y)**2
  if(d<=r*r)next.push(p)
  if(p===focus||x<-5||x>w+5||y<-5||y>h+5)continue
  circle(x,y,2.55);ctx.fillStyle=d<=r*r?'#555955bf':'#55595583';ctx.fill()
 }
 circle(lens.x,lens.y,r);ctx.fillStyle='#fffefa1a';ctx.fill();ctx.strokeStyle='#474b43';ctx.lineWidth=1.15;ctx.stroke()
 for(let i=0;i<4;i++){
  const a=Math.PI*i/2,dx=Math.cos(a),dy=Math.sin(a)
  ctx.beginPath();ctx.moveTo(lens.x+dx*(r-4),lens.y+dy*(r-4));ctx.lineTo(lens.x+dx*(r+5),lens.y+dy*(r+5));ctx.lineWidth=1;ctx.stroke()
 }
 circle(focus.sx,focus.sy,6.6);ctx.fillStyle='#ee6b25';ctx.fill();ctx.strokeStyle='#fffdf6';ctx.lineWidth=2;ctx.stroke()
 inside=next
 const key=term+'|'+(inside.includes(focus)?focus.id:'')+'|'+next.map(p=>p.id).join(',')
 $('back').hidden=next.includes(focus)
 txt('scale',Math.round(camera.k*100)+'%')
 if(key!==signature){
  signature=key
  txt('count',next.length+' 词例  ·  '+new Set(next.map(p=>p.b)).size+' 部文本  ›')
  $('refs').replaceChildren();clearTimeout(timer)
  if(!next.length||notes.has(key))renderNote()
  else{
   const paper=$('note')
   if(!paper.classList.contains('busy')){
    paper.style.height=Math.max(small?192:258,paper.offsetHeight)+'px'
    paper.classList.add('busy')
   }
   txt('kicker','本地线索  /  '+term);txt('title','正在核对圈内原文')
   txt('alt','');txt('body','当前范围包含 '+next.length+' 个词例。')
   timer=setTimeout(()=>{renderNote();paint()},160)
  }
 }
 position()
}
function paintSoon(){cancelAnimationFrame(frame);frame=requestAnimationFrame(paint)}
function renderNote(){
 $('note').classList.remove('busy');$('note').style.height=''
 const n=notes.get(signature)
 const {title,alt,body}=n?{title:'选区批注',alt:'',body:n.summary+' '+n.limit}:explain(inside,focus)
 txt('kicker',n?'DSH 回写  ·  已读 '+n.size+' 例':(pending.has(signature)?'本地线索  ·  等待 DSH':'本地线索  /  '+term))
 txt('title',title);txt('alt',alt);txt('body',body)
 $('refs').replaceChildren()
 if(n)n.ids.forEach((id,i)=>{const p=inside.find(q=>q.id===id);if(p)$('refs').append(btn('引文 '+(i+1),()=>read(p.b,p)))})
}
function zoom(f){
 cancelAnimationFrame(anim)
 const k=clamp(camera.k*f,.12,80)
 for(const a of ['x','y'])camera[a]=lens[a]+(camera[a]-lens[a])*k/camera.k
 camera.k=k;paintSoon()
}
$('map').onwheel=e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1)*(e.ctrlKey?.012:.0018),-.7,.7)))}
$('plus').onclick=()=>zoom(1.3);$('minus').onclick=()=>zoom(1/1.3);$('scale').onclick=()=>home()
$('back').onclick=$('locate').onclick=()=>home(false)
function hits(x,y){
 return points.filter(p=>Math.hypot(x-p.sx,y-p.sy)<9).sort((a,b)=>Math.hypot(x-a.sx,y-a.sy)-Math.hypot(x-b.sx,y-b.sy))
}
const map=$('map')
map.onpointerdown=e=>{
 if(!focus||e.button!==0)return
 cancelAnimationFrame(anim);map.setPointerCapture(e.pointerId)
 const x=e.clientX,y=e.clientY,obj=!space&&Math.hypot(x-lens.x,y-lens.y)<=r+6?lens:camera
 drag={x,y,obj,ox:obj.x,oy:obj.y,moved:false,id:e.pointerId}
}
map.onpointermove=e=>{
 const x=e.clientX,y=e.clientY
 if(!drag){map.style.cursor=space?'grab':hits(x,y).length?'pointer':Math.hypot(x-lens.x,y-lens.y)<=r+6?'move':'grab';return}
 if(drag.id!==e.pointerId)return
 const dx=x-drag.x,dy=y-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<4)return
 drag.moved=true
 const o=drag.obj
 o.x=o===lens?clamp(drag.ox+dx,10,w-10):drag.ox+dx
 o.y=o===lens?clamp(drag.oy+dy,55,h-54):drag.oy+dy
 if(manual&&o===lens){manual.x+=o.x-drag.ox;manual.y+=o.y-drag.oy;drag.x=x;drag.y=y;drag.ox=o.x;drag.oy=o.y}
 paintSoon()
}
map.onpointercancel=()=>drag=null
map.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const chosen=!drag.moved&&!space&&hits(e.clientX,e.clientY);drag=null
 if(!chosen?.length)return
 if(chosen.length>1&&Math.hypot(chosen[1].sx-e.clientX,chosen[1].sy-e.clientY)<Math.hypot(chosen[0].sx-e.clientX,chosen[0].sy-e.clientY)+3)return evidence(chosen,'选择相邻词例')
 select(chosen[0])
}
$('kicker').onpointerdown=e=>{
 const box=$('note').getBoundingClientRect(),dx=e.clientX-box.x,dy=e.clientY-box.y
 $('kicker').setPointerCapture(e.pointerId)
 $('kicker').onpointermove=e=>{manual={x:e.clientX-dx,y:e.clientY-dy};paintSoon()}
 $('kicker').onlostpointercapture=()=>$('kicker').onpointermove=null
}
onkeydown=e=>{
 if(e.key==='Escape'){close();$('menu').hidden=true;return}
 if(!focus||modal.open||!$('reader').hidden||e.metaKey||e.ctrlKey)return
 if(e.code==='Space'){space=true;e.preventDefault()}
 if(['+','='].includes(e.key))zoom(1.25)
 if(e.key==='-')zoom(.8)
 if(e.key==='0')home()
 if(e.key==='Enter'&&e.target===document.body)read(focus.b,focus)
 if(e.key.startsWith('Arrow')){
  const o=e.shiftKey?lens:camera
  o.x+=(e.key==='ArrowLeft'?-24:e.key==='ArrowRight'?24:0);o.y+=(e.key==='ArrowUp'?-24:e.key==='ArrowDown'?24:0)
  if(o===lens){o.x=clamp(o.x,10,w-10);o.y=clamp(o.y,55,h-54)}
  paintSoon();e.preventDefault()
 }
}
onkeyup=e=>{if(e.code==='Space')space=false}
onblur=()=>{space=false;drag=null}
onresize=resize

function evidence(list,title='圈内原文'){
 const rows=el('div'),more=btn('再看 50 条',append)
 let i=0
 function append(){
  for(const p of list.slice(i,i+50)){
   const b=btn('',()=>{close();select(p)},'row')
   const q=el('div');q.append(excerpt(p,69));b.append(el('small',format(p)+'  ·  '+p.id),q);rows.append(b)
  }
  i+=50;more.hidden=i>=list.length
 }
 append();show(title+'  ·  '+list.length,el('small','点选任一例即可在地图定位。'),rows,more)
}
$('count').onclick=()=>evidence(inside)
$('read').onclick=$('source').onclick=()=>read(focus.b,focus)
function read(book,p=null,at=p?.a??0){
 close();$('reader').hidden=false
 const pass=$('passage'),text=book.text
 let start=Math.max(0,at-1150),end=Math.min(text.length,at+1850)
 while(start>0&&!/\s/.test(text[start-1]))start--
 while(end<text.length&&!/\s/.test(text[end]))end++
 const candidates=points.filter(q=>q.b===book)
 const active=candidates.filter(q=>q.a>=start&&q.z<=end)
 const meta=$('meta')
 meta.replaceChildren(el('h2',book.title),el('small',book.author+'  ·  '+book.version),el('small',p?'L. '+p.line+'   ·   '+p.id+'   ·   字符 ['+(book.offset+p.a)+', '+(book.offset+p.z)+')':'拖选英文词或短语，或双击一个词'))
 pass.replaceChildren()
 let cursor=start
 const add=(a,z)=>{
  if(a<z){
   // Display paragraph spacing without altering the length used by Range.
   const piece=text.slice(a,z).replace(/([.!?][”’"]?)(\s*\n\s*\n\s*)|\s/g,
    (m,end,space)=>end?end+'\n'+' '.repeat(space.length-1):' ')
   pass.append(document.createTextNode(piece))
  }
 }
 for(const q of active){
  add(cursor,q.a)
  const mark=el('mark',text.slice(q.a,q.z).replace(/\s/g,' '),q===p?'active':'')
  mark.dataset.id=q.id
  mark.onclick=()=>{if(getSelection().isCollapsed){close();select(q)}}
  pass.append(mark);cursor=q.z
 }
 add(cursor,end)
 const prev=btn('前一段',()=>read(book,null,Math.max(0,start-340))),next=btn('后一段',()=>read(book,null,Math.min(text.length,end+350)))
 prev.disabled=!start;next.disabled=end===text.length
 const pick=btn('选词上图',()=>{},'action')
 const hint=el('small','点高亮词上图，或拖选新词')
 function update(){
  const sel=getSelection()
  if(!sel.rangeCount||!pass.contains(sel.anchorNode)||!pass.contains(sel.focusNode)||sel.isCollapsed){pick.hidden=true;hint.hidden=false;return}
  const range=sel.getRangeAt(0),pre=document.createRange()
  pre.selectNodeContents(pass);pre.setEnd(range.startContainer,range.startOffset)
  const a=start+pre.toString().length+sel.toString().search(/\S|$/),target=termOf(sel.toString())
  hint.hidden=true;pick.hidden=false;pick.disabled=!valid(target)
  pick.textContent=pick.disabled?'请选择英文词':'查看 '+target.slice(0,19)+' ↗'
  pick.onclick=()=>activate(target,{book,a})
 }
 pick.hidden=true
 pass.onpointerup=()=>setTimeout(update,5)
 pass.ondblclick=()=>setTimeout(update,5)
 pass.onkeyup=update
 $('paging').replaceChildren(prev,hint,pick,next)
 pass.scrollTop=0
 requestAnimationFrame(()=>{
  const mark=pass.querySelector('.active')
  if(mark)pass.scrollTop=mark.offsetTop-pass.offsetTop-pass.clientHeight*.43
  else if(at)pass.scrollTop=pass.scrollHeight*(at-start)/(end-start)-pass.clientHeight/3
 })
}
function library(){
 const items=[...imports,...books].map(b=>{
  const link=btn('',()=>read(b,focus?.b===b?focus:null),'row')
  link.append(el('small',b.author+'  ·  '+b.version),el('div',b.title))
  return link
 })
 show('选读文本',el('small','打开作品，选中原文中的英文词或短语。'),...items,btn('＋ 导入文本',importer,'action'))
}
$('library').onclick=$('shelf').onclick=library
function importer(){
 const name=el('input'),input=el('textarea'),file=el('input'),error=el('p')
 name.placeholder='文献题名（可选）';input.placeholder='把英文段落粘贴到这里…'
 file.type='file';file.accept='.txt,.md,.markdown'
 file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size>2000000){error.textContent='请选择 2 MB 以内的文本';return}name.value=f.name;input.value=await f.text()}
 const submit=btn('打开并选词',async()=>{
  const text=input.value
  if(!/[a-z]/i.test(text)||text.length>2e6){error.textContent='请输入 200 万字符以内的英文文本。';return}
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  const key='I'+Array.from(new Uint8Array(bytes).slice(0,8),x=>x.toString(16).padStart(2,'0')).join('')
  let b=imports.find(b=>b.key===key)
  if(!b){b=indexBook({key,title:name.value.trim().slice(0,100)||'未命名文本 '+(imports.length+1),author:'本机导入',version:'本次会话',first:1,offset:0,text});imports.unshift(b)}
  read(b)
 },'action')
 show('导入英文文本',el('small','仅在本页内存处理，刷新即清除。支持 TXT、Markdown 和粘贴。'),file,name,input,error,submit)
}
$('import').onclick=importer
function change(){
 const input=el('input'),err=el('p')
 input.value=term||'';input.placeholder='英文单词或固定短语'
 const go=()=>{const t=termOf(input.value);if(!valid(t)){err.textContent='请填写英文单词或短语。';return}activate(t)}
 input.onkeydown=e=>{if(e.key==='Enter')go()}
 show('更换研究词',input,btn('查看地图',go,'action'),err,...['reason','justice','liberty','human nature','experience','law'].map(t=>btn(t,()=>activate(t))))
 input.select()
}
$('word').onclick=change
$('reset').onclick=()=>activate('reason',null,true)
function activate(t,target,example=false){
 $('menu').hidden=true
 const id=++sequence
 if(!valid(t))return
 if(!cache.has(t))toast('正在检索经典文本…')
 setTimeout(()=>{
  if(id!==sequence)return
  let m=cache.get(t)
  const extra=imports.flatMap(b=>locate(b,t))
  const hits=m?m.points:books.flatMap(b=>locate(b,t))
  function fail(msg){
   $('status').hidden=true
   show('暂时无法建图',el('p',msg),btn('换词',change),btn('选读文本',library),btn('返回示例',()=>activate('reason')));return
  }
  if(hits.length+extra.length>5000)return fail('命中超过 5000 处，请改用更具体的短语。')
  if(!m){
   const source=hits.length>=2?hits:extra.length+hits.length>=2?[...hits,...extra]:[]
   if(!source.length)return fail('“'+t+'” 尚无足够用例。请尝试其他词，或导入包含更多用例的段落。')
   m=fit(source,encode)
   if(m.points.length<2)return fail('缺少可编码的上下文。')
   cache.set(t,m)
   if(cache.size>5)cache.delete(cache.keys().next().value)
  }
  const ids=new Set(m.points.map(p=>p.id))
  const next=[...m.points,...extra.filter(p=>!ids.has(p.id)&&m.project(p))]
  for(const p of next)p.hint=clue(p)
  const chosen=target?next.find(p=>p.b===target.book&&p.a===target.a):
   (t==='reason'&&next.find(p=>p.b.key.startsWith('P')&&p.line===7029&&p.left[0]==='is'))||next[Math.floor(next.length/2)]
  if(!chosen)return fail('该选区没有完整词形或缺少上下文。请在原文中选中完整的词。')
  close();$('status').hidden=true
  const same=t===term&&model===m&&!example
  term=t;model=m;points=next;signature=null
  $('word').firstChild.textContent=t;txt('total',next.length+' 处')
  if(same){paint();select(chosen)}else select(chosen,true)
  try{history.replaceState(null,'','#'+encodeURIComponent(t))}catch{}
  if(chosen.approx)toast('近似定位 · 按原始上下文向量的近邻投影，底图不变')
 },24)
}
$('info').onclick=()=>show('方法与操作',
 el('p','拖圈移动透镜，拖圈外平移地图。按空格可从圈内拖动地图。滚轮以圈心为锚点，加减键也能缩放。方向键移动地图，配合 Shift 移动透镜。点击百分比恢复初始视野。'),
 el('p','一处命中对应一个点。灰点可点选，橘点标记当前原文。拖动浮框顶部可调整位置。点击词例数逐条核对。'),
 el('p',(hasVectors?'四部作品的词语共现向量与':'')+'左右搭配共同编码目标前后各 16 词。用 '+model.landmarks+' 个参照点建立近邻图，其余按近邻加权近似定位。二维距离只供探索。'),
 el('p','本地线索由原句搭配规则和邻词频率产生，不能代替释义考证。原文位置按未改写的 UTF-16 字符计，从 0 起。'),
 ...books.map(b=>el('p',b.file+' · '+b.key+' · L. '+b.first+'–'+(b.first+b.lines.length-1)))
)

function submit(){
 if(!host)return show('在 DeepSeek Harness 中使用',el('p','当前是离线页面。请在项目目录运行 node start.mjs，并在 DSH 对话里要求调用 philtrace_open，打开返回的地图链接。'))
 if(!inside.length)return toast('圈内暂无可提交的词例')
 const key=signature,rows=inside,selected=sample(rows,focus)
 const examples=selected.map(p=>({id:p.id,source:format(p)+' · '+p.b.version,text:quote(p,230),role:p===focus?'选中':'参照'}))
 const data={concept:term,method:'目标前后文及搭配近邻投影。仅依据标记位置和原句解释。',current:{unit:'occurrences',count:rows.length,breakdown:new Set(rows.map(p=>p.b)).size+' 部文本',examples}}
 const send=btn('确认交给 DSH',async()=>{
  send.disabled=true
  try{
   const result=await fetch('send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
   if(!result.ok)throw Error()
   const {code}=await result.json()
   const field=el('input');field.readOnly=true;field.value=code
   const copy=btn('复制代码',async()=>{field.select();try{await navigator.clipboard.writeText(code);copy.textContent='已复制'}catch{copy.textContent='请按 ⌘C'}})
   show('已提交 '+examples.length+' 个样本',el('p','把代码交给同一 DSH 会话，请它调用 philtrace_read 和 philtrace_note。批注只会显示在原选区。'),field,copy)
   pending.get(key)?.abort()
   const ac=new AbortController();pending.set(key,ac)
   if(signature===key)renderNote()
   watch(key,code,examples.length,ac)
  }catch{send.disabled=false;send.textContent='连接失败，点击重试'}
 },'action')
 show('确认分享范围',el('p','圈内 '+rows.length+' 例，仅分享下列 '+examples.length+' 个原文窗口及出处。交出代码后，片段可能进入模型上下文和宿主记录。'),send,...examples.map(e=>el('p',e.id+' · '+e.source+' '+e.text)))
}
async function watch(key,code,size,ac){
 try{
  for(let i=0;i<900;i++){
   await new Promise(resolve=>setTimeout(resolve,i<20?1000:4000))
   if(ac.signal.aborted)return
   const res=await fetch('note/'+code,{signal:ac.signal})
   if(!res.ok)throw Error()
   const {note}=await res.json()
   if(note){
    notes.set(key,{...note,size})
    if(signature===key){renderNote();paintSoon()}else toast('DSH 批注已保留在原选区')
    return
   }
  }
  throw Error()
 }catch{if(!ac.signal.aborted)toast('DSH 未连接或选区已过期，保留本地线索')}
 finally{if(pending.get(key)===ac){pending.delete(key);if(signature===key){renderNote();paintSoon()}}}
}
$('send').onclick=submit
async function init(){
 resize()
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0))
 const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 books=data.books.map(indexBook);encode=makeEncoder(books,data.dict);hasVectors=!!Object.keys(data.dict).length
 let t='reason';try{t=termOf(decodeURIComponent(location.hash.slice(1)))}catch{}
 activate(valid(t)?t:'reason')
}
init().catch(e=>{console.error(e);txt('title','语料读取失败');txt('body','请用新版 Chrome 或 Safari 打开。')})

