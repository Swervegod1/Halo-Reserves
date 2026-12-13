const main=document.querySelector('main'), video=document.querySelector('video'), error=document.querySelector('#error')
let es=false, token='', session='', voice=false, mic, busy=false
const $ = selector=>main.querySelector(selector)
function engraving(){
 const lines=Array.from({length:76},(_,i)=>{
  const t=i/75
  return `<ellipse rx="${89+t*29}" ry="${42+t*29}" transform="rotate(${t*95-90}) translate(${16*Math.sin(t*5)} ${12*Math.cos(t*5)})"/>`
 })
 return `<svg class="orbit" viewBox="-150 -150 300 300" aria-hidden="true">
   <defs><linearGradient id="silver" x2="1" y2="1">
     <stop stop-color="#396990"/><stop offset=".3" stop-color="#dcffff"/>
     <stop offset=".55" stop-color="#4b7792"/><stop offset=".8" stop-color="#8deeff"/>
     <stop offset="1" stop-color="#f4faff"/>
   </linearGradient></defs><g stroke="url(#silver)" stroke-width=".8" fill="none">${lines.join('')}</g></svg>`
}
$('#mark').innerHTML=engraving()
function page(title,html=''){
 main.className=''
 main.innerHTML='<h1 tabindex="-1">'+title+'</h1>'+html
 $('h1').focus()
}
function button(text,fn,style=''){
 const el=document.createElement('button')
 el.className=style;el.textContent=text;el.onclick=()=>execute(fn)
 main.append(el)
}
async function execute(fn){
 if(busy)return
 busy=true;error.textContent=''
 try{await fn()}catch(e){error.textContent=e.message}finally{busy=false}
}
async function api(path,data,method=data?'POST':'GET'){
 const res=await fetch('/v1/polarity/'+path,{method,headers:{Authorization:'Bearer '+token},body:JSON.stringify(data)})
 if(!res.ok)throw Error(res.status===401?'Check your access token.':'Request failed ('+res.status+'). Reopen the session from the dashboard.')
 return res.json()
}
const send=(op,data={})=>api(session+'/'+op,data)
function stop(){
 window.speechSynthesis?.cancel()
 if(mic){mic.onresult=null;mic.abort();mic=null}
}
function closeMedia(){
 stop();video.srcObject?.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true
}
function speak(text){
 stop()
 if(voice&&window.speechSynthesis){const msg=new SpeechSynthesisUtterance(text);msg.lang=es?'es-ES':'en-US';speechSynthesis.speak(msg)}
}
async function dashboard(){
 closeMedia()
 const h=await api('history')
 page('Your learning','<section><small>EDUCATIONAL XP</small><h1>'+h.total+' / 10,000</h1>'+(h.approved?'Reviewed bank · first mastery only':'Draft practice · no XP')+'</section>')
 button('Prepare interview',prepare,'primary')
 button('Learning center',learn)
 button('Lock',()=>location.reload())
 for(const s of h.sessions)button((s.state==='done'?s.score+'/20 · +'+s.amount+' XP · Review':'Resume')+' · '+s.created,()=>join(s.id),'answer')
}
function learn(){
 page('Learning center','<section>Two offers cost $45 plus $8 delivery or $50 delivered. Which saves money?</section>')
 button('Show reasoning',()=>{ $('section').textContent='Compare full costs. $45 + $8 = $53, so the delivered offer saves $3. Try the same comparison with fees or taxes.' })
 button('Dashboard',dashboard)
}
function prepare(){
 page('Before we begin','<section><p>Voluntary practice. Use hypothetical answers only. Encrypted answers remain on this computer for review until deleted after completion. No camera recording. Camera preview stays here.</p><p>Optional browser speech may send audio or text to your browser vendor. Use text to avoid this. Only confirmed text is scored.</p><label><input type="checkbox" id="voice"> Read questions aloud</label><br><label><input type="checkbox" id="consent"> I agree to local assessment and review</label></section>')
 button('Begin',async()=>{
  if(!$('#consent').checked)throw Error('Consent is required to start.')
  voice=$('#voice').checked
  await join((await api('sessions',{consent:true})).id)
 },'primary')
 button('Toggle camera',camera)
 button('Dashboard',dashboard)
}
async function camera(){
 if(video.srcObject)return closeMedia()
 video.srcObject=await navigator.mediaDevices.getUserMedia({video:true,audio:false});video.hidden=false
}
async function join(id){
 session='sessions/'+id
 await render(await send('join'))
}
async function render(q){
 stop()
 if(q.state==='done'||q.ready){
  closeMedia()
  page(q.ready?'Review your answers':q.award.score+' / 20 correct',q.ready?'<p>Dispute any answer before finalizing. Final awards are immutable.</p>':'<section>+'+q.award.amount+' XP · '+q.total+' educational XP total</section>')
  if(q.ready)button('Finalize',async()=>render(await send('complete')),'primary')
  button('Dashboard',dashboard)
  if(!q.ready)button('Delete transcripts',async()=>{
   if(confirm('Delete all answer text? Reviewers will lose access.')){
    await api(session+'/media',undefined,'DELETE');error.textContent='Transcripts deleted.'
   }
  })
  for(const f of q.feedback){
   const p=document.createElement('p')
   p.textContent=f.pos+'. '+f.domain+' · '+f.result+' — '+f.explanation
   main.append(p)
   button('Appeal #'+f.pos,async()=>{await send('appeal',{pos:f.pos});error.textContent='Review requested. Return to dashboard while waiting.'})
  }
  return
 }
 const prompt=es?q.es[0]+' ¿Qué harías y por qué?':q.facts+' '+q.question
 const ticks=Array.from({length:20},(_,i)=>'<i class="'+(i+1===q.pos?'now':i<q.pos?'done':'')+'"></i>')
 page('POLARIS','<small>'+q.domain.toUpperCase()+' · '+q.pos+' / 20</small>')
 $('h1').insertAdjacentHTML('beforebegin','<div class="station"></div>')
 $('.station').append($('h1'),$('small'))
 main.insertAdjacentHTML('beforeend','<div class="ticks" aria-hidden="true">'+ticks.join('')+'</div><progress aria-label="Interview progress" max="20" value="'+q.pos+'"></progress><section class="readout" aria-live="polite">'+engraving()+'<div></div></section><p id="hint" role="status"></p><div class="tools"></div>')
 $('.readout div').lang=es?'es':'en'
 $('.readout div').textContent=prompt
 if(q.unclear)$('#hint').textContent='Could you clarify? '+q.hint+' Choose a reason below or wait for review.'
 speak(prompt)
 button(es?'English':'Español',()=>{es=!es;return render(q)})
 button('Repeat',()=>{voice=true;speak(prompt)})
 button('Simplify',async()=>{const h=await send('clarifications',{pos:q.pos});$('#hint').textContent=es?q.es[4]:h.hint;speak($('#hint').textContent)})
 button('Stop',stop)
 button('Camera',camera)
 async function answer(value){
  stop()
  await send('answers',{pos:q.pos,answer:value})
  await join(q.id)
 }
 $('.tools').append(...main.querySelectorAll('button'))
 for(const [i,choice] of q.choices.entries()){
  button(es?q.es[1+(i+q.offset)%3]:choice,()=>answer(choice),'answer')
  main.lastElementChild.lang=es?'es':'en'
  main.lastElementChild.insertAdjacentHTML('afterbegin','<span aria-hidden="true" class="index">'+('ABC'[i])+'</span>')
 }
 main.insertAdjacentHTML('beforeend','<label>Or give your own reasoning (manual review)<textarea maxlength="1500"></textarea></label>')
 button('Submit text',()=>answer($('textarea').value),'primary')
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 if(Speech)button('Dictate',()=>{
  if(!confirm('Browser speech may send audio to its provider. Continue?'))return
  stop();mic=new Speech();mic.interimResults=true;mic.lang=es?'es-ES':'en-US'
  mic.onresult=e=>{$('textarea').value=e.results[0][0].transcript}
  mic.onerror=()=>{error.textContent='Speech unavailable. Type or choose a response.'}
  mic.start()
 })
 button('Save & exit',dashboard)
}
$('form').onsubmit=e=>{
 e.preventDefault()
 execute(()=>{token=$('input').value.trim();return dashboard()})
}
window.addEventListener('pagehide',closeMedia)
window.addEventListener('offline',()=>{error.textContent='Offline. Reconnect and resume from your dashboard.'})
window.addEventListener('online',()=>execute(dashboard))
