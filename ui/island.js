'use strict';
const paths={
  music:'M6 13V5l9-2v9M6 6l9-2M6 13c0 3-5 4-5 1s5-4 5-1Zm9-1c0 3-5 4-5 1s5-4 5-1Z',
  timer:'M7 2h4M9 2v2M9 7v3l2 1M15 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  notes:'M5 2h8l2 2v12H4V2h1Zm2 5h5m-5 3h5',calendar:'M2 5h14v11H2zM5 2v5m8-5v5M2 9h14',
  screen:'M2 3h14v10H2zM6 16h6m-3-3v3',mic:'M7 4a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0ZM4 8v1a5 5 0 0 0 10 0V8m-5 6v2m-3 0h6',
  back:'m10 4-5 5 5 5M5 9h11',collapse:'m4 11 5-5 5 5',send:'m3 9 12-6-4 12-2-5-6-1Zm6 1 6-7',
  settings:'M2 5h4m4 0h6M2 13h8m4 0h2M10 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  moon:'M14.8 10.7A6.6 6.6 0 0 1 7.3 3a6.3 6.3 0 1 0 7.5 7.7Z',next:'m7 4 5 5-5 5',prev:'m11 4-5 5 5 5',pause:'M6 3v12m6-12v12',play:'m5 3 9 6-9 6Z'
};
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 18 18"><path d="'+paths[key]+'"/></svg>';}
function iconButton(key,label,action){const b=document.createElement('button');b.type='button';b.innerHTML=icon(key);b.title=label;b.setAttribute('aria-label',label);b.onclick=action;return b;}
const identity=document.querySelector('.identity');
identity.replaceChildren();identity.insertAdjacentHTML('afterbegin',icon('moon'));identity.append(ASSISTANT_NAME);
const dot=document.createElement('i');dot.className='status-dot';dot.title='Idle';identity.append(dot);
new MutationObserver(()=>dot.title=pill.hasAttribute('data-working')?'Working':'Idle').observe(pill,{attributes:true,attributeFilter:['data-working']});
const back=iconButton('back','Back to '+ASSISTANT_NAME,()=>openFrame('ask'));back.id='back-frame';identity.before(back);
const frameTitle=document.createElement('strong');frameTitle.id='frame-title';back.after(frameTitle);
new MutationObserver(()=>frameTitle.textContent=selected[0].toUpperCase()+selected.slice(1)).observe(pill,{attributes:true,attributeFilter:['data-page']});
safetyButton.innerHTML=icon('settings');byId('close').innerHTML=icon('collapse');byId('mic').innerHTML=icon('mic');byId('send').innerHTML=icon('send');byId('send').setAttribute('aria-label','Send message');
const micButton=byId('mic');
micButton.removeAttribute('aria-disabled');micButton.title='Start hands-free conversation';micButton.setAttribute('aria-label',micButton.title);

const question=byId('question');question.oninput=()=>byId('send').classList.toggle('ready',!!question.value.trim());
question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();byId('chat-form').requestSubmit();}});
byId('chat-form').addEventListener('submit',()=>setTimeout(question.oninput,0));
let hoverTimer,leaveTimer,peek=false;
byId('compact').addEventListener('pointerenter',e=>{if(e.pointerType!=='mouse')return;clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>{if(!pull&&pill.dataset.mode==='idle'&&byId('compact').matches(':hover')){peek=true;openFrame('ask',false);}},220);});
byId('compact').addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
pill.addEventListener('pointerdown',()=>{peek=false;clearTimeout(leaveTimer)});
pill.addEventListener('pointerenter',()=>clearTimeout(leaveTimer));
pill.addEventListener('pointerleave',()=>{if(peek)leaveTimer=setTimeout(()=>{if(peek&&!dialog.open&&!question.value&&!window.sophiaBusy){peek=false;mode('idle');}},350);});

const syncLevel=segmented(byId('level'));segmented(musicSetting);const syncProvider=segmented(provider);provider.addEventListener('restored',syncProvider);
dialog.addEventListener('click',()=>setTimeout(syncLevel,150));new MutationObserver(syncLevel).observe(byId('switches'),{childList:true});
function dropdown(select){
  const menu=document.createElement('details'),title=document.createElement('summary'),list=document.createElement('div');
  menu.className='dropdown';menu.append(title,list);select.after(menu);select.classList.add('source-control');
  function update(){menu.hidden=select.hidden;title.textContent=select.selectedOptions[0]?.text||select.getAttribute('aria-label')||'Choose';list.replaceChildren();
    for(const opt of select.options){const b=document.createElement('button');b.type='button';b.textContent=opt.text;b.onclick=()=>{select.value=opt.value;select.dispatchEvent(new Event('change'));menu.open=false;update()};list.append(b);}}
  update();new MutationObserver(update).observe(select,{childList:true,attributes:true});
}
dropdown(byId('api-models'));dropdown(byId('kind'));

let reminders=JSON.parse(localStorage.getItem('dated-reminders')||'[]');
function renderReminders(){
  const list=byId('reminders');list.replaceChildren();
  for(const item of reminders){const li=document.createElement('li'),remove=document.createElement('button');li.textContent=new Date(item.at).toLocaleString('en-GB')+' · '+item.text;remove.textContent='Remove';remove.onclick=()=>{reminders=reminders.filter(r=>r.id!==item.id);saveReminders()};li.append(remove);list.append(li);}
}
function saveReminders(){reminders.sort((a,b)=>a.at-b.at);localStorage.setItem('dated-reminders',JSON.stringify(reminders));renderReminders();renderNow();}
function addReminder(at,text){if(!Number.isFinite(at)||at<=Date.now()||!text.trim())throw Error('Choose a future date and enter a reminder.');reminders.push({id:crypto.randomUUID(),at,text:text.trim().slice(0,240)});saveReminders();}
function parseReminder(raw){
  const m=/^remind me (.+?) at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+to\s+(.+)$/i.exec(raw.trim());if(!m)return null;
  const day=m[1].toLowerCase(),date=new Date(),hour=Number(m[2]),minute=Number(m[3]||0);
  if(minute>59||hour>(m[4]?12:23)||(m[4]&&hour===0))return null;
  const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  if(day==='tomorrow')date.setDate(date.getDate()+1);
  else if(weekdays.includes(day))date.setDate(date.getDate()+((weekdays.indexOf(day)-date.getDay()+7)%7));
  else if(day!=='today'){if(!/^\d{4}-\d\d-\d\d$/.test(day))return null;const [y,m,d]=day.split('-').map(Number);date.setFullYear(y,m-1,d);if(date.getMonth()!==m-1||date.getDate()!==d)return null;}
  date.setHours(m[4]?hour%12+(m[4].toLowerCase()==='pm'?12:0):hour,minute,0,0);
  if(weekdays.includes(day)&&date.getTime()<=Date.now())date.setDate(date.getDate()+7);
  return {at:date.getTime(),text:m[5]};
}
byId('reminder-form').onsubmit=e=>{e.preventDefault();const f=byId('when');try{addReminder(new Date(f.value).getTime(),byId('reminder-text').value);e.target.reset();}catch(err){f.setCustomValidity(err.message);f.reportValidity();f.setCustomValidity('');}};
let lastNow='';
const timeline=document.createElement('progress');timeline.id='timeline';timeline.setAttribute('aria-label','Track progress');byId('now').after(timeline);
function renderNow(){
  const track=window.currentTrack,live=[];
  timeline.hidden=!track?.playing;if(track?.duration>0){timeline.max=track.duration;timeline.value=playbackPosition(track,window.trackUpdated);}else timeline.removeAttribute('value');
  if(track?.playing)live.push(track.title||'Playing');
  if(deadline)live.push('Timer · '+byId('count').textContent);
  if(reminders.length)live.push('Next · '+new Date(reminders[0].at).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' · '+reminders[0].text);
  const value=live.join('\n')||(document.querySelector('.utterance')?'':window.moonPersonality.introduction);
  if(value!==lastNow){byId('now').textContent=value;lastNow=value;}
  byId('now').hidden=!value;byId('now').classList.toggle('live',!!live.length);

}
renderReminders();renderNow();
setInterval(()=>{const due=reminders.filter(r=>r.at<=Date.now());if(due.length){reminders=reminders.filter(r=>r.at>Date.now());saveReminders();toast('Reminder',due.map(r=>r.text).join(' · '));}renderNow();},500);
let fileAttachment=null,fileEpoch=0,launchTarget='';
const fileButton=document.createElement('button');fileButton.id='attached-file';fileButton.hidden=true;fileButton.title='Remove attachment';fileButton.onclick=()=>setFile(null);byId('chat-form').before(fileButton);
function setFile(file){if(file&&typeof entity==='function'){entity('file',file.name);recordAction('Attach file',file.name);}fileEpoch++;fileAttachment=file;fileButton.hidden=!file;fileButton.textContent=file?'Remove · '+file.name:'';}
async function takeFile(file){
  if(window.sophiaBusy)return;
  const epoch=++fileEpoch;openFrame('ask',false);
  const mime=file.type,ext=file.name.split('.').pop().toLowerCase();
  if(file.size>4*1024*1024)throw Error('Choose a file under 4 MB.');
  let item={name:file.name,mime};
  if(['application/pdf','image/jpeg','image/png','image/webp'].includes(mime)){
    const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(Error('Could not read file.'));r.readAsDataURL(file);});item.data=data.split(',')[1];
  }else if(ext==='docx'){item.text=await docxText(file);}
  else if(mime.startsWith('text/')||['txt','md','csv','json','log','js','py','rs','yaml','yml'].includes(ext)){item.text=await file.text();}
  else throw Error('Drop a PDF, DOCX, text file, PNG, JPEG or WebP.');
  if(item.text!==undefined && (!item.text.trim()||new TextEncoder().encode(item.text).length>12000))throw Error('Choose a document with 1–12,000 bytes of text.');
  if(epoch===fileEpoch){clearScreen();setFile(item);statusText('File attached · ask a question');}
}
async function docxText(file){
  const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
  // Use the ZIP central directory, which includes sizes for streamed Word documents.
  let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)throw Error('Invalid Word document.');
  let p=v.getUint32(end+16,true);
  while(p+46<=end&&v.getUint32(p,true)===0x02014b50){
    const length=v.getUint16(p+28,true),name=new TextDecoder().decode(bytes.slice(p+46,p+46+length));
    if(name==='word/document.xml'){
      const local=v.getUint32(p+42,true),start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true),size=v.getUint32(p+20,true);
      if(v.getUint32(p+24,true)>2000000)throw Error('Word document too large.');
      let input=new Blob([bytes.slice(start,start+size)]).stream();if(v.getUint16(p+10,true)===8)input=input.pipeThrough(new DecompressionStream('deflate-raw'));
      const reader=input.getReader(),chunks=[];let n=0;for(;;){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>2000000){await reader.cancel();throw Error('Word document too large.');}chunks.push(part.value);}
      const xml=new DOMParser().parseFromString(await new Blob(chunks).text(),'application/xml');
      return Array.from(xml.getElementsByTagNameNS('*','p'),el=>el.textContent).join('\n');
    }
    p+=46+length+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  throw Error('Missing Word document text.');
}
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();pill.dataset.drag='';}});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)delete pill.dataset.drag;});
window.addEventListener('drop',e=>{e.preventDefault();delete pill.dataset.drag;if(e.dataTransfer.files[0])takeFile(e.dataTransfer.files[0]).catch(err=>statusText(err.message));});
const originalCapture=attachments.onclick;attachments.onclick=async()=>{setFile(null);await originalCapture();};
let streamState;
function newReplyStream(id){
  const channel=new window.__TAURI__.core.Channel();
  streamState={id,node:null};channel.onmessage=part=>{if(id!==sequence)return;
    if(!streamState.node){turn('assistant','');streamState.node=byId('transcript').lastChild;}
    streamState.node.append(document.createTextNode(part));byId('transcript').scrollTop=byId('transcript').scrollHeight;
  };return channel;
}
function finishReplyStream(id,answer){if(streamState?.id!==id||!streamState.node)return false;streamState.node.textContent=answer;rememberMessage('assistant',answer);return true;}
const aliases={youtube:'https://www.youtube.com',github:'https://github.com',google:'https://www.google.com'};
byId('chat-form').addEventListener('submit',async e=>{
  const raw=question.value.trim();
  if(!/^remind me\b/i.test(raw)||window.sophiaBusy||fileAttachment||screenImage)return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
  try{const item=parseReminder(raw);if(!item){turn('assistant','Try �remind me tomorrow at 9 am to call Sam�, or use Dated reminders in the control panel.');return;}addReminder(item.at,item.text);turn('assistant','Reminder set for '+new Date(item.at).toLocaleString('en-GB')+'.');
  }catch(err){turn('assistant',String(err.message||err));}finally{busy(false);statusText(providerName());}
},true);


