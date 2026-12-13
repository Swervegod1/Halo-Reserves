import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {service} from './service.mjs'
import {bank} from './bank.mjs'
const env=process.env
process.umask(0o077)
const dir=join(homedir(),'.halo-polarity')
mkdirSync(dir,{recursive:true})
if(!/^[a-f0-9]{64}$/.test(env.POLARITY_KEY||''))throw Error('Set POLARITY_KEY per docs/POLARITY.md')
const app=service(join(dir,'education.sqlite'),Buffer.from(env.POLARITY_KEY,'hex'))
const [command,...args]=process.argv.slice(2)
if(command){
 if(command==='approve'&&bank.some(q=>[q.status,q.accessibility,q.cultural,q.linguistic].some(v=>v!=='approved')))throw Error('Draft bank cannot be approved')
 console.log(JSON.stringify(command==='export'?bank:app.admin(env.REVIEWER,command,...args),null,2))
 app.close()
}else{
 const hash=x=>createHash('sha256').update(x).digest('hex')
 const users=new Map((env.POLARITY_TOKENS||'').split(',').filter(t=>/^[a-f0-9]{64}$/.test(t)).map(t=>[hash(t),hash(t)]))
 if(!users.size)throw Error('Set POLARITY_TOKENS')
 const host='127.0.0.1:4782',counts=new Map()
 setInterval(()=>counts.clear(),60000).unref()
 createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  const fail=status=>{res.statusCode=status;res.end('{}')}
  try{
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)return fail(403)
   if(['/', '/client.js'].includes(req.url)&&req.method==='GET'){
    res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
    return res.end(readFileSync(new URL(req.url==='/'?'index.html':'client.js',import.meta.url)))
   }
   const owner=users.get(hash((req.headers.authorization||'').replace(/^Bearer /,'')))
   const n=(counts.get(owner)||0)+1
   counts.set(owner,n)
   if(n>180)return fail(429)
   if(!owner)return fail(401)
   if(!req.url.startsWith('/v1/polarity/'))return fail(404)
   let body=''
   req.setEncoding('utf8')
   for await(const chunk of req){body+=chunk;if(body.length>4096)return fail(413)}
   const data=JSON.parse(body||'{}')
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['answer','consent','pos'].includes(k)))return fail(400)
   const result=app.request(owner,req.method,req.url.slice(13),data)
   res.setHeader('Content-Type','application/json')
   res.end(JSON.stringify(result))
  }catch(e){fail(e.status||(e instanceof SyntaxError?400:500))}
 }).listen(4782,'127.0.0.1',()=>console.log('http://'+host))
}
