'use strict';
let noticeTimer;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], root=$('#content');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pad=n=>String(n).padStart(2,'0'), clock=s=>pad(Math.floor(s/60))+':'+pad(Math.floor(s%60));
const notify=s=>{clearTimeout(noticeTimer);$('#notice').textContent=s;noticeTimer=setTimeout(()=>$('#notice').textContent='',2900)};
async function loadCourse() {
 try {
  const response=await fetch('state',{cache:'no-store'});
  if(!response.ok)throw Error();
  return await response.json();
 } catch {
  root.innerHTML='<section class="paper"><h2>Course unavailable</h2><p>Sign in again or check your connection.</p><a class="action" href="/dashboard/courses">My courses</a></section>';
  return null;
 }
}
const initial=await loadCourse();
if(initial)startCourse(initial);
function startCourse({course:{modules:mods,links:references,photos},csrf,state,detailUrl,examUrl}){
 $('#return').href=detailUrl;
 let queue=Promise.resolve(), flushNotes=()=>{}, stopPlayer=()=>{};
 function send(event) {
  queue=queue.then(async()=>{
   try {
    const response=await fetch('event',{method:'POST',keepalive:true,body:new URLSearchParams({_csrf:csrf,event:JSON.stringify(event)})});
    if(!response.ok)throw Error();
    state=(await response.json()).state;
    $('#warning').hidden=true;
    return true;
   } catch {
    $('#warning').hidden=false;
    $('#warning').textContent='Change not saved. Check your connection and sign in again if needed. Retry the activity before continuing.';
    return false;
   }
  });
  return queue;
 }
 const keys=mods.flatMap(m=>[...m.parts.map(p=>p.key),m.n+'-exercise',m.n+'-check']);
 const available=(m,t)=>keys.indexOf(m.n+'-'+t)<=state.next;
 const lock=(m,t)=>available(m,t)?'href="'+pageLink(m,t)+'"':'aria-disabled="true" title="Finish the previous activity first"';
function on(sel,fn){const t=$(sel);if(t)t.onclick=fn}
function all(sel,fn){$$(sel).forEach((el,k)=>el.onclick=e=>fn(el,k,e))}
function tick(completed,half=false){return `<span class="tick ${completed?'done':half?'half':''}" aria-label="${completed?'Complete':half?'In progress':'Open'}">${completed?'✓':''}</span>`}
const pageLink=(m,t)=>'#module/'+m.n+'/'+t;
const tabs=m=>[...m.parts.map((_,j)=>''+j),'exercise','check'];
const done=(m,part)=>part==='exercise'?!!state.exercises[m.n]:part==='check'?state.quiz[m.n]!==undefined:!!state.media[m.n+'-'+part];
const count=m=>tabs(m).filter(t=>done(m,t)).length;
const complete=m=>count(m)===tabs(m).length;
const finished=()=>mods.filter(complete).length;
const attempts=()=>state.scores;
const passed=()=>state.passed;
const ready=()=>state.next===keys.length;
const pct=()=>Math.round(100*state.next/keys.length);
function pendingLink(m){return pageLink(m,tabs(m).find(t=>!done(m,t))||'0')}
const resume=()=>ready()?(passed()?'#progress':'#exam'):pendingLink(mods.find(m=>!complete(m)));
const download=(file,label)=>`<a href="${file}" class="inline" download>${label} ↓</a>`;
const doc=(file,label)=>`<a href="resources/${file}" target="_blank" rel="noopener">${label} ↗</a>`;
const crumb=(title='')=>`<div class="crumb"><a href="#home">Course overview</a><span>/</span>${esc(title)}</div>`;
const info=()=>`<div class="spread"><h3>Course progress</h3><span class="stat">${pct()}%</span></div>
<progress value="${pct()}" max="100" aria-label="Course progress"></progress>
<p class="small">${finished()} of 10 modules complete</p>`;
function listItem(m){
 let h=complete(m), started=count(m)>0||m.parts.some(x=>state.position[x.key]>0);
 return `<a class="item" ${available(m,'0')?'href="'+pendingLink(m)+'"':'aria-disabled="true"'}><span class="num">${m.n}</span><div><h3>${esc(m.title)}</h3><div class="small">${m.parts.length-1} ${m.parts.length>2?'films':'film'} &nbsp; / &nbsp; ${m.exercise.type==='branch'?'Decision scenario':m.exercise.type==='sort'?'Sequence exercise':'Matching exercise'}${m.figure?' &nbsp; / &nbsp; TechSim':''}</div></div><div class="status">${available(m,'0')?m.mins+' min '+tick(h,started):'Locked'}</div></a>`
}
const examLink=()=>`<a class="item" href="#exam"><span class="num">✓</span><div><h3>Final assessment</h3><div class="small">${passed()?'Passed':state.running?'In progress':ready()?'Ready to start':'Complete all ten modules to start'}</div></div><div class="status">30 min ${tick(passed(),state.running)}</div></a>`;
function home(){
 root.innerHTML=`<section class="hero"><div class="eyebrow">Merchant shipping &nbsp; / &nbsp; C33</div>
 <h1>Engine Room<br>Resource Management</h1>
 <p>Practise engine room watchkeeping, bridge communication and decision-making aboard merchant ships. Includes ERS TechSim 5000 familiarisation.</p>
 <a class="action" href="${resume()}">${state.running?'Resume exam':passed()?'View results':ready()?'View assessment':(state.next || Object.keys(state.position).length)?'Resume course':'Start course'} <span>→</span></a>
 <a class="byline" href="#references">Engine control room · Larry D. Moore</a></section>
 <div class="overview"><section><div class="spread listHead"><h2>Course outline</h2><span class="small">10 modules &nbsp; / &nbsp; 3 h 40 min</span></div><div class="entries">${mods.map(listItem).join('')}${examLink()}</div></section>
 <aside class="side">${info()}<div class="divider"></div>
 <h3>Before you begin</h3><p class="small">Watch at least 90% of each video, complete the exercise and answer all three practice questions. You can revisit completed activities.</p>
 <div class="divider"></div><h3>Learner workbook</h3><p class="small">Ten worksheets with space for your answers. Save a copy after typing into the PDF.</p>
 <div class="block">${download('resources/ERM-workbook.pdf','Download workbook')}</div>
 <div class="divider"></div><h3>Training scope</h3><p class="small">This course covers theory and illustrated examples. Practical simulator competency requires a separate assessment. Follow the vessel’s approved procedures on board.</p>
 <p class="small">Learning time includes 110 minutes of English narration, 50 minutes of activities, 30 minutes of checks and a 30-minute exam.</p>
 </aside></div>`
}
function moduleTop(m,part){
 const label=(t)=>t==='0'?'Lesson':t==='exercise'?'Exercise':t==='check'?'Knowledge check':t==='2'&&['03','05','09'].includes(m.n)?'Case review':'Film'+(m.parts.length>2?' '+t:'');
 const minutes=t=>t==='exercise'?m.practiceMins:t==='check'?3:m.parts[+t].seconds/60;
 return `${crumb('Module '+m.n+' of 10   /   '+m.mins+' min')}<h1>${esc(m.title)}</h1>
 <div class="steps" aria-label="Module activities">${tabs(m).map(t=>`<a ${lock(m,t)} ${part===t?'class="active" aria-current="step"':''}>${tick(done(m,t))}${label(t)} <span>${minutes(t)}m</span></a>`).join('')}</div>`
}
function updateSteps(m,t){const holder=document.createElement('div');holder.innerHTML=moduleTop(m,t);$('.steps')?.replaceWith(holder.querySelector('.steps'))}
const nextFor=(m,t)=>{const a=tabs(m),next=a[a.indexOf(t)+1];if(next)return pageLink(m,next);return !complete(m)?pendingLink(m):ready()?'#exam':pendingLink(mods[+m.n]||mods.find(m=>!complete(m)))};
function foot(m,t){
 let track=tabs(m),prev=track[track.indexOf(t)-1],where=prev?pageLink(m,prev):'#home',next=nextFor(m,t);
 return `<div class="stepfoot"><a class="sub" href="${where}">← ${prev?'Previous':'Overview'}</a><a href="${next}" class="action">${t==='check'?(!complete(m)?'Finish this module':ready()?'Final assessment':'Next module'):t==='exercise'?'Knowledge check':'Continue'} →</a></div>`
}
function fig(m){return m.figure?`<button class="figure" data-zoom="${m.n}"><img src="artwork/tech/${m.n}.svg" alt="Illustrative systems diagram for module ${m.n}"><span>Enlarge training diagram ↗</span></button>`:''}
function kit(m){return `<h3>Module materials</h3><div class="stack small">
<p>${doc(m.n+'-worksheet.pdf',esc(m.sheet))}</p><p>${doc(m.n+'-slides.pdf','Slide handout')}</p><p>${download('resources/'+m.n+'-transcript.txt','English transcript')}</p></div>${fig(m)}`}
function bindZoom(){
 all('[data-zoom]',e=>{document.querySelector('video')?.pause();$('#zoomimage').innerHTML=`<img src="artwork/tech/${e.dataset.zoom}.svg" alt="Expanded teaching schematic">`;$('#zoom').showModal()})
}
function note(m){
 return `<div class="block"><label for="notes"><b>My watch notes</b></label><p class="small">${esc(m.exercise.reflect)}</p>
 <textarea id="notes" rows="4" class="note" maxlength="4000" placeholder="Write an observation or a question…">${esc(state.notes[m.n])}</textarea><p class="fine">Notes are saved to your LMS account. Review them in <a href="#progress">My progress</a>.</p></div>`
}
function bindNote(m){
 const box=$('#notes');if(!box)return;
 let timer,dirty=false;
 flushNotes=()=>{
  clearTimeout(timer);
  if(!dirty)return;
  dirty=false;
  send({key:m.n+'-0',type:'note',text:box.value}).then(ok=>{if(!ok)dirty=true});
 };
 box.oninput=()=>{dirty=true;clearTimeout(timer);timer=setTimeout(flushNotes,600)};
 box.onblur=flushNotes;
}
function playbackControls(v,seconds){
 const playButton=$('#playFilm'), sound=$('#sound'), test=$('#testSound'), sample=$('#sample');
 const time=$('#time'), bar=$('#elapsed'), help=$('#audioHelp'), error=$('#mediaError');
 const stuck=$('#stalledPlayback');
 const silent=()=>v.muted||v.volume===0;
 // Some audio devices keep the browser's playback clock from moving even after "playing".
 function monitor(media){
  let task;
  const stop=()=>clearTimeout(task);
  function watch(){
   stop();
   if(!media.isConnected||media.paused||media.ended||media.muted||!media.volume)return;
   const from=media.currentTime;
   task=setTimeout(()=>{
    if(!media.isConnected||media.paused||media.ended||media.muted||!media.volume)return;
    if(!document.hidden&&!media.seeking&&media.readyState>=2){
     const advanced=media.currentTime-from;
     stuck.hidden=advanced<0||advanced>=1.8*media.playbackRate;
    }
    watch();
   },4000);
  }
  for(const name of ['playing','seeked','volumechange','ratechange'])media.addEventListener(name,watch);
  for(const name of ['pause','emptied','ended','error'])media.addEventListener(name,stop);
 }
 monitor(v);
 monitor(sample);
 function update(){
  const playing=!v.paused&&!v.ended;
  playButton.textContent=playing?'Ⅱ  Pause':v.ended?'▶  Replay':v.currentTime>0?'▶  Resume':'▶  Play';
  sound.textContent=silent()?'Unmute':'Sound on';
  sound.setAttribute('aria-label',silent()?'Unmute video':'Mute video');
  sound.classList.toggle('silent',silent());
  time.textContent=clock(v.currentTime)+' / '+clock(seconds);
  bar.style.width=Math.min(100,v.currentTime/seconds*100)+'%';
 }
 function stopTest(){
  sample.pause();
  test.textContent='Test sound';
 }
 function failure(message){
  if(!v.isConnected)return;
  error.textContent=message;
  error.hidden=false;
  update();
 }
 function start(){
  stopTest();
  stuck.hidden=true;
  if(v.error)v.load();
  v.play().catch(e=>{
   if(e.name!=='AbortError'&&!v.error)failure('Playback could not start. Press Play again or reload the lesson.');
  });
 }
 playButton.onclick=()=>v.paused?start():v.pause();
 sound.onclick=()=>{
  if(silent()){v.muted=false;if(!v.volume)v.volume=0.5}
  else v.muted=true;
  update();
 };
 $('#playSilent').onclick=()=>{
  const at=v.ended?0:v.currentTime;
  v.pause();
  v.muted=true;
  // Discard frames queued behind an unresponsive audio device.
  if($('#cc').getAttribute('aria-pressed')!=='true')$('#cc').click();
  v.load();
  v.currentTime=at;
  help.hidden=true;
  start();
  playButton.focus();
 };
 $('#retryAudio').onclick=()=>{
  v.pause();
  if(silent())sound.click();
  start();
  playButton.focus();
 };
 test.onclick=()=>{
  if(!sample.paused){stopTest();return}
  v.pause();
  stuck.hidden=true;
  help.hidden=false;
  sample.currentTime=0;
  sample.volume=v.volume||0.5;
  test.textContent='Stop test';
  sample.play().catch(e=>{
   if(e.name==='AbortError')return;
   stopTest();
   failure('Sound test unavailable. Check your connection and try again.');
  });
 };
 sample.onended=stopTest;
 $('#closeHelp').onclick=()=>{stopTest();help.hidden=true;test.focus()};
 v.addEventListener('play',()=>{stopTest();help.hidden=true;stuck.hidden=true;update()});
 v.addEventListener('volumechange',()=>{if(silent())stuck.hidden=true});
 v.addEventListener('playing',()=>{error.hidden=true;update()});
 v.addEventListener('waiting',()=>{if(!v.paused)playButton.textContent='Ⅱ  Loading…'});
 for(const name of ['pause','ended','volumechange','seeked','timeupdate'])v.addEventListener(name,update);
 v.onerror=()=>failure('Cannot play this video. Reload the lesson in Chrome or Edge and check your connection.');
 update();
 return start;
}
function play(m,t){
 const p=m.parts[+t], active=state.position[p.key]||0;
 root.innerHTML=moduleTop(m,t)+`<div class="grid"><section><div class="screen">
 <div class="transport">
 <button id="playFilm">▶  Play</button><span id="time"></span>
 <button id="sound">Sound on</button><button id="testSound">Test sound</button>
 </div>
 <div class="timeline" aria-hidden="true"><div id="elapsed"></div></div>
 <div id="audioHelp" class="small" hidden>
 <button id="closeHelp" aria-label="Close sound test">×</button>
 <p>Listen for “This is a fictional exchange…” in the eight-second sample. Your lesson is paused.</p>
 <p>If you hear nothing, check the browser tab, volume mixer and selected speakers or headphones. <a href="media/sound-check.wav" download>Save the WAV sample</a> to try it in a different player.</p>
 </div>
 <audio id="sample" preload="none" src="media/sound-check.wav"></audio>
 <div id="stalledPlayback" class="small" role="status" hidden>
 <p>Playback is slow or stuck. Check your audio output or try headphones, then retry. You can also watch with English captions and no sound.</p>
 <div class="flex"><button id="retryAudio" class="sub">Retry with sound</button><button id="playSilent" class="sub">Play with captions only</button></div>
 </div>
 <div id="mediaError" class="small" role="alert" hidden></div>
 <video preload="metadata" playsinline controls poster="media/${p.key}.jpg" src="media/${p.key}.mp4" aria-label="${esc(p.title)}"></video>
 <div class="filmbar"><div class="flex"><button id="cc" aria-pressed="${state.cc}">CC &nbsp; English</button>
 <button id="back">−10 s</button><button id="fwd">+10 s</button></div>
 <span id="watched" class="viewstat"></span></div></div>
 <div id="playStatus" class="small block" role="status"></div>
 <details id="trans"><summary>English transcript</summary><div class="copy">${p.chapters.map(c=>`<h3>${esc(c.title)}</h3>${c.lines.map(([a,who,s])=>`<button data-seek="${a}"><span class="ts">${clock(a)}</span>${who==='N'?'':'<b>Voice '+who+' &nbsp;</b>'}${esc(s)}</button>`).join('')}`).join('')}</div>
 <div class="stepfoot" style="margin:15px 0">${download('media/'+p.key+'.en.vtt','Captions')}</div></details>
 <div id="continue"></div>${note(m)}</section>
 <aside class="side"><div class="eyebrow" style="margin-bottom:10px">${+t===0?'Learning objective':'Film '+t}</div>
 ${+t===0?'':'<h3>'+esc(p.title)+'</h3>'}<p class="small">${esc(m.objective)}</p>
 <div class="divider"></div><h3>${+t===0?'Slides':'Chapters'}</h3>
 ${p.chapters.map(c=>`<button data-seek="${c.start}" class="chap"><b>${clock(c.start)}</b><span>${esc(c.title)}</span></button>`).join('')}
 <div class="divider"></div>${kit(m)}</aside></div>`;
 const v=$('video'),start=playbackControls(v,p.seconds);let last=-1, lastC=-1;
 let track=v.addTextTrack('captions','English','en');
 for(let [a,b,s] of p.cues){const cue=new VTTCue(a,b,s);track.addCue(cue)}
 const cc=()=>{track.mode=state.cc?'showing':'disabled';$('#cc').setAttribute('aria-pressed',String(state.cc))};
 cc();on('#cc',()=>{state.cc=track.mode!=='showing';cc();send({key:p.key,type:'captions',enabled:state.cc})});
 const seek=a=>{v.currentTime=Math.max(0,Math.min(p.seconds,a))};
 let wasDone=done(m,t),closed=false;
 function refresh(){
  if(!v.isConnected || closed)return;
  $('#watched').textContent=(state.coverage[p.key]||0)+'% watched';
  $('#playStatus').textContent=done(m,t)?'✓ Completed · You can continue to the next activity.':
   (v.ended?'Replay the sections you skipped. ':active&&!v.currentTime?'Resume from '+clock(active)+'. ':'')+'Watch at least 90% to continue. Skipped sections do not count.';
  if(done(m,t)&&!$('#continue').children.length)$('#continue').innerHTML=foot(m,t);
  if(!wasDone && done(m,t)){updateSteps(m,t);notify('Activity complete');wasDone=true}
 }
 function report(type){
  if(closed || !v.isConnected || !v.readyState)return;
  send({key:p.key,type,at:v.currentTime}).then(ok=>{if(ok)refresh()});
 }
 refresh();
 const timer=setInterval(()=>{if(!v.paused&&!v.seeking)report('tick')},4000);
 v.addEventListener('playing',()=>report('play'));
 v.addEventListener('seeking',()=>report('seek'));
 v.addEventListener('seeked',()=>report(v.paused?'seek':'play'));
 v.addEventListener('pause',()=>report('pause'));
 v.addEventListener('ended',()=>report('pause'));
 stopPlayer=()=>{
  clearInterval(timer);
  if(!v.paused)report('pause');
  closed=true;
  v.onerror=null;v.ontimeupdate=null;
  v.pause();v.removeAttribute('src');v.load();
 };
 on('#back',()=>seek(v.currentTime-10));on('#fwd',()=>seek(v.currentTime+10));
 all('[data-seek]',el=>{seek(+el.dataset.seek);start()});
 const btns=$$('.chap'),textLines=$$('.copy button');
 function sync(){if(!v.isConnected)return;
  let s=v.currentTime,ix=p.chapters.findIndex(c=>s>=c.start&&s<c.stop);
  if(lastC!==ix){btns.forEach((b,j)=>b.classList.toggle('now',j===ix));lastC=ix}
  if(Math.floor(s)!==last){
   last=Math.floor(s);
   if($('#trans').open){const l=textLines.filter(el=>+el.dataset.seek<=s).at(-1);textLines.forEach(el=>el.classList.toggle('now',el===l))}
  }
 }
 v.ontimeupdate=sync;sync();
 function loaded(){if(!v.isConnected)return;if(active>1&&active<p.seconds-1)seek(active);cc()}
 if(v.readyState)loaded();else v.addEventListener('loadedmetadata',loaded,{once:true});
 bindZoom();bindNote(m);
}


function choices(arr,sel=-1){
 return arr.map((s,i)=>`<button class="option ${i===sel?'chosen':''}" aria-pressed="${i===sel}" data-choice="${i}"><b>${String.fromCharCode(65+i)}</b><span>${esc(s)}</span></button>`).join('')
}
function fb(s,ok=true,head=ok?'Well done':'Try again'){return `<div class="feedback ${ok?'':'warn'}" role="status"><b>${esc(head)}</b><p>${esc(s)}</p></div>`}
function practice(m){
 let a=m.exercise,step=0,order=[0,1,2,3],corrected=false;const decisions=[];
 root.innerHTML=moduleTop(m,'exercise')+`<div class="grid"><section><div class="paper">
 <div class="eyebrow">${a.type==='branch'?'Decision scenario':a.type==='sort'?'Sequence exercise':'Matching exercise'} &nbsp; / &nbsp; ${m.practiceMins} min</div>
 <h2>${esc(a.title)}</h2><p>${esc(a.intro)}</p><div id="act"></div></div><div id="go"></div>${note(m)}</section>
 <aside class="side">${kit(m)}<div class="divider"></div><p class="small">This is an illustrative exercise. Use your vessel’s approved procedures, operating limits and emergency plan on board.</p></aside></div>`;
 bindZoom();bindNote(m);
 const host=$('#act');
 function draw(){
  $('#go').innerHTML='';
  if(a.type==='branch'){
   const [q,answers,k,feedback]=a.steps[step];
   host.innerHTML=`<div class="divider"></div><div class="tiny">Decision ${step+1} of ${a.steps.length}</div><h3>${esc(q)}</h3>${choices(answers)}<div id="response"></div>`;
   all('[data-choice]',(b,i)=>{
    decisions[step]=i;const ok=i===k;$$('[data-choice]').forEach(x=>{x.disabled=true;x.classList.toggle('chosen',b===x)});
    $('#response').innerHTML=fb(feedback[i],ok,ok?'Decision confirmed':'Consequence')+`<button class="action block" id="advance">${!ok?'Reconsider':step+1<a.steps.length?'Next decision →':'View debrief →'}</button>`;
    on('#advance',()=>{if(ok)step++;else corrected=true; if(step===a.steps.length)finish();else draw();host.scrollIntoView({block:'nearest'})})
   })
  }else if(a.type==='match'){
   host.innerHTML=`<h3>${esc(a.task)}</h3>${a.rows.map(([prompt],i)=>`<label class="assign"><span>${esc(prompt)}</span><select id="response-${i}"><option value="">Choose an answer</option>${a.options.map((x,j)=>`<option value="${j}">${esc(x)}</option>`).join('')}</select></label>`).join('')}
   <button id="submit" class="action block">Check assignments</button><div id="response"></div>`;
   on('#submit',()=>{let miss=0;$$('select').forEach((el,k)=>{let bad=String(a.rows[k][1])!==el.value;el.classList.toggle('bad',bad);el.setAttribute('aria-invalid',String(bad));if(bad)miss++});
   if(!miss)finish();else{corrected=true;$('#response').innerHTML=fb(a.fail,false,(a.rows.length-miss)+' of '+a.rows.length+' correct')}})
  }else{
   host.innerHTML=`<h3>${esc(a.task)}</h3>${order.map((k,i)=>`<div class="spread order"><span>${esc(a.rows[k])}</span><div class="flex" style="flex-wrap:nowrap"><button class="sub" data-row="${i}" data-move="-1" aria-label="Move row ${i+1} up" ${i===0?'disabled':''}>↑</button><button class="sub" data-row="${i}" data-move="1" aria-label="Move row ${i+1} down" ${i===3?'disabled':''}>↓</button></div></div>`).join('')}
   <button class="action block" id="submit">Check sequence</button><div id="response"></div>`;
   all('[data-move]',b=>{let i=+b.dataset.row,j=i+(+b.dataset.move);[order[i],order[j]]=[order[j],order[i]];draw();document.querySelector('[data-row="'+j+'"]:not(:disabled)')?.focus()});
   on('#submit',()=>{if(order.join()===a.correct.join())finish();else{corrected=true;$('#response').innerHTML=fb(a.fail,false)}})
  }
 }
 async function finish(reviewOnly=false){
  const answers=a.type==='sort'?order:a.type==='match'?$$('select').map(el=>Number(el.value)):decisions;
  if(!reviewOnly && !(await send({type:'exercise',key:m.n+'-exercise',answers}))){
   if(host.isConnected)on('#advance',()=>finish());
   return;
  }
  if(!host.isConnected)return;
  updateSteps(m,'exercise');
  let recap=a.type==='match'?a.rows.map(([q,k])=>`<p>${esc(q)}<br><b>${esc(a.options[k])}</b></p>`):a.type==='sort'?a.correct.map(k=>`<p>${esc(a.rows[k])}</p>`):a.steps.map(([,options,k])=>`<p>${esc(options[k])}</p>`);
  host.innerHTML=fb(a.ok,true,corrected?'Completed after review':'Exercise complete')+`<h3>Debrief</h3>${recap.join('')}<button class="sub block" id="retry">Practise again</button>`;
  $('#go').innerHTML=foot(m,'exercise');
  on('#retry',()=>{step=0;corrected=false;order=[0,1,2,3];draw()})
 }
 if(done(m,'exercise'))finish(true);else draw();
}
function check(m){
 const q=m.check;let pos=0,answers=[];
 root.innerHTML=moduleTop(m,'check')+`<div class="grid"><section id="check" class="paper"></section><aside class="side"><h3>Knowledge check</h3><p class="small">Answer all three questions. Review the explanation after each response. These practice results do not affect your final score.</p><div class="divider"></div>${kit(m)}</aside></div>`;
 bindZoom();const host=$('#check');
 function renderCheck(){
  const item=q[pos];host.innerHTML=`<div class="eyebrow">Self-check &nbsp; / &nbsp; ${pos+1} of 3</div><h2 class="ask">${esc(item[0])}</h2>${choices(item.slice(1,4))}<div id="response"></div>`;
  all('[data-choice]',(el,i)=>{
   answers[pos]=i;
   $$('[data-choice]').forEach((b,j)=>{b.disabled=true;b.classList.toggle('chosen',i===j)});
   $('#response').innerHTML=fb(item[5],i===item[4],i===item[4]?'Correct':'Review the answer — '+item[item[4]+1])+`<button class="action block" id="advance">${pos===2?'See result':'Next question'} →</button>`;
   on('#advance',async()=>{
    if(pos<2){pos++;renderCheck();return}
    if(await send({type:'check',key:m.n+'-check',answers}) && host.isConnected){updateSteps(m,'check');result()}
   })
  })
 }
 function result(){
  answers=state.quiz[m.n];
  const correct=q.filter((item,j)=>item[4]===answers[j]).length;
  host.innerHTML=`<div class="eyebrow">Self-check complete</div><h2>${correct} of 3 correct</h2>${q.map((item,k)=>review(item,answers[k],k)).join('')}<button id="retry" class="inline">Try these questions again</button>${foot(m,'check')}`;
  on('#retry',()=>{pos=0;answers=[];renderCheck()})
 }
 if(done(m,'check'))result();else renderCheck()
}
function review(q,pick,i){
 let ok=q[4]===pick;
 return `<div class="review"><h3>${i+1}. ${esc(q[0])}</h3>
 <p class="${ok?'right':'wrong'}"><b>${ok?'Correct':'Your answer'}</b> &nbsp; ${pick==null?'No answer':esc(q[pick+1])}</p>
 ${ok?'':`<p class="right"><b>Correct answer</b> &nbsp; ${esc(q[q[4]+1])}</p>`}
 <p class="small">${esc(q[5])}</p></div>`
}
function library(){
 root.innerHTML=crumb('Library')+`<div class="spread"><h1>Learning materials</h1>${download('resources/ERM-workbook.pdf','Complete workbook')}</div>
 <p class="lead">Each module appears here as you reach it. Open a slide handout or fill in the worksheets in your PDF viewer. Save a local copy to keep your answers.</p>
 <div class="entries spaced">${mods.filter(m=>available(m,'0')).map(m=>`<div class="item"><span class="num">${m.n}</span><div style="width:100%"><h3>${esc(m.title)}</h3>
 <div class="links" style="margin-top:10px">${doc(m.n+'-slides.pdf','Slides')}${doc(m.n+'-worksheet.pdf','Worksheet')}${download('resources/'+m.n+'-transcript.txt','Transcript')}
 ${m.figure?`<button class="inline" data-zoom="${m.n}">View diagram ↗</button>`:''}<a href="${pageLink(m,'0')}">Open lesson →</a></div>
 <div class="links fine" style="margin-top:8px">${m.parts.filter((_,k)=>available(m,String(k))).map((p,j)=>`<a href="${pageLink(m,String(j))}">${j?'Film '+j:'Narrated lesson'} →</a> <a href="media/${p.key}.en.vtt" download>CC ↓</a>`).join('')}</div>
 </div></div>`).join('')}</div>`;
 bindZoom()
}
function examPage(){
 const remaining=Math.max(0,state.limit-attempts().length);
 root.innerHTML=crumb('Final assessment')+`<section class="paper">
 <div class="eyebrow">C33 · Theory</div><h1>Final assessment</h1>
 <p class="lead">30 questions · ${state.minutes} minutes · Pass mark ${state.passMark}%</p>
 <p>${attempts().length} of ${state.limit} attempts used. ${state.running?'The timer is running. It continues if you close this page.':'The timer starts when you open the LMS test and continues if you leave.'}</p>
 <div class="block">${state.canTake?`<a class="action" href="${examUrl}">${state.running?'Resume test':'Start timed test'} →</a>`:
 passed()?'<h3>Assessment passed</h3>':!ready()?`<a class="sub" href="${resume()}">Complete the remaining activities →</a>`:
 `<p>${remaining?'The test is currently unavailable.':'No attempts remaining.'} Contact your instructor.</p>`}</div>
 <p class="block"><a href="${detailUrl}#test-result">View results in the LMS →</a></p></section>`;
}
function progress(){
 root.innerHTML=crumb('My progress')+`<div class="spread"><h1>My progress</h1><button class="sub" id="print">Print summary</button></div>
 <div class="overview"><section class="entries">${mods.map(listItem).join('')}${examLink()}</section>
 <aside class="side">${info()}<p class="small">${state.next} of 45 required activities</p>
 <div class="divider"></div><h3>Final assessment</h3>
 <p class="small">${attempts().length} of ${state.limit} attempts used</p>
 ${attempts().map((a,i)=>`<p>${i+1}. ${a.percent===null?'':a.percent+'% · '}${esc(a.status)}</p>`).join('')}
 <a class="inline block" href="${detailUrl}#test-result">LMS results →</a>
 <div class="divider"></div><h3>Knowledge checks</h3>
 ${mods.filter(m=>state.quiz[m.n]).map(m=>`<p class="small">${esc(m.short)} · ${m.check.filter((q,k)=>q[4]===state.quiz[m.n][k]).length}/3</p>`).join('') || '<p class="small">No completed checks yet.</p>'}
 </aside></div><section class="paper spaced"><h2>My watch notes</h2>
 ${mods.filter(m=>state.notes[m.n]).map(m=>`<h3 class="block">${esc(m.short)}</h3><p class="watchnote">${esc(state.notes[m.n])}</p>`).join('') || '<p>Take notes in a lesson or exercise. They will appear here.</p>'}
 </section>`;
 on('#print',()=>window.print());
}
function credits(){
 root.innerHTML=crumb('References')+`<section class="paper"><div class="eyebrow">Learning resources</div><h1>References &amp; credits</h1>
 <p class="lead">These optional external reading links need an internet connection. Text and dialogue in exercises are original teaching examples. They do not reconstruct recorded conversations.</p>
 <h2 class="spaced">Training and investigations</h2>
 ${Object.entries(references).map(([k,[name,url]])=>`<div class="reference"><a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(name)} ↗</a><p class="small">Modules ${mods.filter(m=>m.refs.includes(k)).map(m=>m.n).join(', ')}</p></div>`).join('')}
 <h2 class="spaced">Illustrations and photographs</h2><p class="lead">The original exercise diagrams use a containership example and illustrative readings. They represent concepts rather than the exact screen layout of an installed simulator. Always check the model with the instructor. Photographs show representative equipment and settings.</p>
 ${photos.map(([,file,author,license])=>`<div class="reference"><a target="_blank" rel="noreferrer" href="https://commons.wikimedia.org/wiki/File:${file}">${esc(file.replaceAll('_',' '))} ↗</a><p class="small">${esc(author)} &nbsp; / &nbsp; ${license==='CC BY 4.0'?'<a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>':esc(license)} &nbsp; / &nbsp; Cropped to fit the lesson</p></div>`).join('')}
 <p class="block">The vessel, bridge and deck illustrations come from the Marine LMS project library. The watch logs, role assignments and radio calls are training examples. The course is independently authored. No endorsement by the manufacturer or a maritime administration is implied.</p>
 <h2 class="spaced">Audio and access</h2><p class="lead">The English narration and example dialogues use locally synthesised voices from <a href="https://github.com/thewh1teagle/kokoro-onnx" target="_blank" rel="noreferrer">Kokoro ONNX</a>. English captions and transcripts are included. Your progress is saved in the LMS.</p></section>`
}
let navigation=0;
async function route(){
 const id=++navigation;
 flushNotes();flushNotes=()=>{};
 root.querySelector('#sample')?.pause();
 stopPlayer();stopPlayer=()=>{};
 $('#zoom').close();
 await queue;
 if(id!==navigation)return;
 let [where,n,part]=(location.hash||'#home').slice(1).split('/');
 let m=mods.find(m=>m.n===n);
 $$('nav a').forEach(el=>el.classList.toggle('selected',el.id==='nav-'+(['progress','library'].includes(where)?where:'home')));
 if(where==='module'&&m&&tabs(m).includes(part)){
  if(!available(m,part)){notify('Complete the previous activity first.');location.replace(resume());return}
  if(part==='check')check(m);else if(part==='exercise')practice(m);else play(m,part)
 }else if(where==='library')library();else if(where==='progress')progress();else if(where==='exam')examPage();else if(where==='references')credits();else home();
 document.title=(root.querySelector('h1,h2')?.innerText.replaceAll('\n',' ')||'Assessment')+' — ERM';
 root.focus({preventScroll:true});window.scrollTo(0,0)
}
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',()=>{flushNotes();stopPlayer()});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
route();
}
