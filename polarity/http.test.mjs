import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'
test('local API and isolation over HTTP',{timeout:15000},async()=>{
 const key=()=>randomBytes(32).toString('hex')
 const a=key(),b=key(),home=mkdtempSync(tmpdir()+'/halo-')
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{...process.env,HOME:home,POLARITY_KEY:key(),POLARITY_TOKENS:a+','+b}})
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server unavailable')})])
  const url='http://127.0.0.1:4782/'
  const get=(p,t=a,data,headers={})=>fetch(url+'v1/polarity/'+p,{method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers:{Authorization:'Bearer '+t,...headers}})
  assert.equal((await fetch(url)).status,200)
  assert.equal((await get('history','invalid')).status,401)
  assert.equal((await get('history',a,null,{Origin:'https://example.org'})).status,403)
  assert.equal((await get('sessions',a,{consent:true,xp:20})).status,400)
  const {id}=await (await get('sessions',a,{consent:true})).json()
  const path='sessions/'+id
  assert.equal((await get(path,b)).status,404)
  for(let pos=1;pos<=20;pos++){
   const q=await (await get(path)).json()
   assert.equal(q.pos,pos)
   assert.equal(q.es.length,5)
   assert.equal((await get(path+'/answers',a,{pos,answer:q.choices[0]})).status,200)
  }
  assert.equal((await (await get(path+'/complete',a,{})).json()).award.amount,0)
  assert.equal((await get(path+'/results',b)).status,404)
  for(let i=0;i<181;i++)await (await get('history',b)).text()
  assert.equal((await get('history',b)).status,429)
 }finally{
  child.kill()
  rmSync(home,{recursive:true,force:true})
 }
})
