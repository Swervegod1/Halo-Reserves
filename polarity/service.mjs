import {DatabaseSync} from 'node:sqlite'
import {randomUUID,randomBytes,randomInt,createHash,createCipheriv,createDecipheriv} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {bank,domains} from './bank.mjs'
import {evaluate,validate} from './evaluator.mjs'

export const digest=createHash('sha256').update(JSON.stringify(bank)).digest('hex')
function check(ok,status=409){if(!ok)throw Object.assign(Error('Request rejected'),{status})}
export function service(path,secret){
 const db=new DatabaseSync(path)
 db.exec(readFileSync(new URL('migration.sql',import.meta.url),'utf8'))
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const all=(sql,...args)=>db.prepare(sql).all(...args)
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const value=fn();db.exec('COMMIT');return value}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function seal(text,aad){
  const iv=randomBytes(12), c=createCipheriv('aes-256-gcm',secret,iv)
  c.setAAD(Buffer.from(aad))
  return Buffer.concat([iv,c.update(text,'utf8'),c.final(),c.getAuthTag()])
 }
 function open(data,aad){
  const c=createDecipheriv('aes-256-gcm',secret,data.slice(0,12))
  c.setAAD(Buffer.from(aad));c.setAuthTag(data.slice(-16))
  return Buffer.concat([c.update(data.slice(12,-16)),c.final()]).toString()
 }
 transaction(()=>{
  for(const d of domains)run('INSERT OR IGNORE INTO polarity_domains VALUES (?)',d)
  for(const q of bank){
   const key=q.id+'.'+q.version
   run('INSERT OR IGNORE INTO polarity_scenarios VALUES (?,?,?)',q.id,q.domain,q.family)
   run('INSERT OR IGNORE INTO polarity_scenario_versions VALUES (?,?,?,?)',key,q.id,q.version,JSON.stringify(q))
   check(one('SELECT data FROM polarity_scenario_versions WHERE key=?',key).data===JSON.stringify(q))
   run('INSERT OR IGNORE INTO polarity_rubrics VALUES (?,?,?)',key,q.rubric.version,JSON.stringify(q.rubric))
  }
  run('INSERT OR IGNORE INTO polarity_assessment_versions(hash) VALUES (?)',digest)
 })
 function route(owner,method,path,b){
  const total=()=>one('SELECT coalesce(sum(delta),0) xp FROM xp_events WHERE owner=?',owner).xp
  const approved=one('SELECT approved FROM polarity_assessment_versions WHERE hash=?',digest).approved
  if(path==='history'&&method==='GET')return {approved,total:total(),sessions:all('SELECT id,state,created,score,amount FROM polarity_sessions LEFT JOIN polarity_awards ON session=id WHERE polarity_sessions.owner=? ORDER BY polarity_sessions.rowid DESC',owner)}
  if(path==='sessions'&&method==='POST'){
   check(b.consent===true,400)
   const id=randomUUID()
   run('INSERT INTO polarity_sessions(id,owner,bank,eligible) VALUES (?,?,?,?)',id,owner,digest,approved)
   run("INSERT INTO polarity_consent_records(session,policy) VALUES (?,'local-v1')",id)
   for(let i=0;i<20;i++){
    const q=bank[randomInt(10)*20+i]
    run('INSERT INTO polarity_session_questions VALUES (?,?,?)',id,i+1,q.id+'.'+q.version)
   }
   return {id}
  }
  const [root,id,action,...extra]=path.split('/')
  check(root==='sessions'&&id&&!extra.length,404)
  const s=one('SELECT * FROM polarity_sessions WHERE id=? AND owner=?',id,owner)
  check(s,404)
  const op=method+' '+(action||'')
  const rows=()=>all('SELECT pos,result,detail,domain,family,data FROM polarity_session_questions JOIN polarity_scenario_versions USING(key) JOIN polarity_scenarios USING(id) LEFT JOIN polarity_evaluations USING(session,pos) WHERE session=? ORDER BY pos',id)
  const questions=rows()
  const current=questions.find(x=>!x.result||x.result==='REVIEW_REQUIRED')
  const summary=()=>({id,state:s.state,eligible:s.eligible,total:total(),award:one('SELECT score,amount FROM polarity_awards WHERE session=?',id),
   feedback:questions.filter(x=>x.result).map(x=>({pos:x.pos,domain:x.domain,...JSON.parse(x.detail)}))})
  if(op==='DELETE media'){
   check(s.state==='done')
   run('DELETE FROM polarity_answers WHERE session=?',id)
   return {deleted:true}
  }
  if(op==='POST appeal'){
   check(Number.isInteger(b.pos)&&questions[b.pos-1]?.result,400)
   run("INSERT INTO polarity_review_cases(session,pos,reason) VALUES (?,?,'appeal') ON CONFLICT DO UPDATE SET reason='appeal',resolution=NULL WHERE resolution='clarified'",id,b.pos)
   return {queued:true}
  }
  if(op==='GET results'){check(s.state==='done');return summary()}
  if(op==='POST complete'){
   if(s.state==='done')return summary()
   check(!current&&questions.length===20&&!one('SELECT 1 FROM polarity_review_cases WHERE session=? AND resolution IS NULL',id))
   const correct=questions.filter(x=>x.result==='CORRECT')
   const fresh=correct.filter(x=>!one('SELECT 1 FROM mastery WHERE owner=? AND family=?',owner,x.family))
   const amount=s.eligible?Math.min(10000-total(),fresh.length):0
   run("UPDATE polarity_sessions SET state='done' WHERE id=?",id)
   run('INSERT INTO polarity_awards VALUES (?,?,?,?)',id,owner,correct.length,amount)
   if(s.eligible){
    run('INSERT INTO xp_events(award,owner,delta) VALUES (?,?,?)',id,owner,amount)
    for(const x of fresh)run('INSERT INTO mastery VALUES (?,?,?)',owner,x.family,id)
   }
   s.state='done'
   return summary()
  }
  function view(){
   if(s.state==='done')return summary()
   if(!current)return {id,ready:true,feedback:summary().feedback}
   const q=JSON.parse(current.data)
   const choices=[...q.rubric.acceptable,...q.rubric.misconceptions]
   const offset=parseInt(createHash('sha256').update(id+q.id).digest('hex').slice(0,6),16)%3
   return {id,es:q.es,offset,pos:current.pos,eligible:s.eligible,domain:q.domain,facts:q.facts,question:q.question,
    hint:q.clarification,choices:[...choices.slice(offset),...choices.slice(0,offset)],unclear:!!current.result}
  }
  if(op==='GET '||op==='POST join')return view()
  check(current&&b.pos===current.pos&&s.state==='open')
  if(op==='POST clarifications')return {hint:view().hint}
  check(op==='POST answers'&&typeof b.answer==='string'&&b.answer.trim()&&b.answer.length<=1500,400)
  const pos=current.pos,aad=id+'/'+pos
  const history=all('SELECT cipher FROM polarity_answers WHERE session=? AND pos=? ORDER BY id',id,pos).map(x=>open(x.cipher,aad))
  check(history.length<5)
  history.push(b.answer)
  const q=JSON.parse(current.data), detail=evaluate(q,history)
  const result=validate(q,history,detail)
  run('INSERT INTO polarity_answers(session,pos,cipher) VALUES (?,?,?)',id,pos,seal(b.answer,aad))
  run('INSERT INTO polarity_evaluations VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET result=excluded.result,detail=excluded.detail',id,pos,result,JSON.stringify(detail))
  if(result==='REVIEW_REQUIRED')run("INSERT OR IGNORE INTO polarity_review_cases(session,pos,reason) VALUES (?,?,'unclear')",id,pos)
  else run("UPDATE polarity_review_cases SET resolution='clarified' WHERE session=? AND pos=? AND reason='unclear'",id,pos)
  return {result}
 }
 return {request:(...args)=>transaction(()=>route(...args)),close:()=>db.close(),
 admin:(reviewer,command,id,pos,decision)=>transaction(()=>{
  check(reviewer&&reviewer.length>=3)
  if(command==='approve'){
   check(id===digest)
   run('UPDATE polarity_assessment_versions SET approved=1,reviewer=? WHERE hash=?',reviewer,id)
  }
  if(command==='review'){
   const item=one('SELECT * FROM polarity_review_cases JOIN polarity_sessions ON session=id WHERE session=? AND pos=? AND resolution IS NULL',id,pos)
   check(item&&item.owner!==reviewer)
   if(!decision)return all('SELECT cipher FROM polarity_answers WHERE session=? AND pos=? ORDER BY id',id,pos).map(x=>open(x.cipher,id+'/'+pos))
   check(['CORRECT','INCORRECT'].includes(decision))
   run('UPDATE polarity_review_cases SET resolution=? WHERE session=? AND pos=?',reviewer+' '+decision,id,pos)
   if(item.state==='open'){
    const d=JSON.parse(one('SELECT detail FROM polarity_evaluations WHERE session=? AND pos=?',id,pos).detail)
    run('UPDATE polarity_evaluations SET result=?,detail=? WHERE session=? AND pos=?',decision,JSON.stringify({...d,result:decision,matched:[],missing:[],reviewReason:null,explanation:'Independent review: '+decision}),id,pos)
   }
  }
  return {digest,quality:all('SELECT result,count(*) n FROM polarity_evaluations GROUP BY result'),queue:all('SELECT session,pos,key,reason FROM polarity_review_cases JOIN polarity_session_questions USING(session,pos) WHERE resolution IS NULL')}
 })}
}
