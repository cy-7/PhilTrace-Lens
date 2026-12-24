import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
const p=await mkdtemp(join(tmpdir(),'philtrace-'))
try{
 const file=join(p,'local.yml')
 await writeFile(file,'- insert:\n    - id: philtrace-lens\n      name: '+JSON.stringify(fileURLToPath(new URL('./index.js',import.meta.url)))+'\n')
 const cmd=process.env.DSH_BIN||'dsh'
 const child=spawn(cmd,['web','--patch',file,...process.argv.slice(2)],{stdio:'inherit'})
 process.exitCode=await new Promise(resolve=>{
  child.on('error',()=>{console.error('未找到可执行的 dsh。请先安装 DeepSeek Harness CLI，或直接用浏览器打开 PhilTrace-Lens.html。');resolve(1)})
  child.on('close',code=>resolve(code??1))
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>child.kill(sig))
 })
}finally{await rm(p,{recursive:true,force:true})}
