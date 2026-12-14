'use strict';
const paths={
  music:'M6 13V5l9-2v9M6 6l9-2M6 13c0 3-5 4-5 1s5-4 5-1Zm9-1c0 3-5 4-5 1s5-4 5-1Z',
  timer:'M7 2h4M9 2v2M9 7v3l2 1M15 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  notes:'M5 2h8l2 2v12H4V2h1Zm2 5h5m-5 3h5',calendar:'M2 5h14v11H2zM5 2v5m8-5v5M2 9h14',
  screen:'M2 3h14v10H2zM6 16h6m-3-3v3',mic:'M9 2.8a2.25 2.25 0 0 1 2.25 2.25V8.5a2.25 2.25 0 1 1-4.5 0V5.05A2.25 2.25 0 0 1 9 2.8ZM4.4 8.3a4.6 4.6 0 0 0 9.2 0M9 13v2.3m-2.25 0h4.5',
  back:'m10 4-5 5 5 5M5 9h11',collapse:'m5 10 4-4 4 4',send:'M9 14.5v-11m-4.2 4.2L9 3.5l4.2 4.2',
  settings:'M4.5 3.5v4m0 3v4M9 3.5v7m0 3v1M13.5 3.5v2m0 3v6M3 7.5h3v3H3zM7.5 10.5h3v3h-3zM12 5.5h3v3h-3z',
  moon:'M14.8 10.7A6.6 6.6 0 0 1 7.3 3a6.3 6.3 0 1 0 7.5 7.7Z',next:'m7 4 5 5-5 5',prev:'m11 4-5 5 5 5',pause:'M6 3v12m6-12v12',play:'m5 3 9 6-9 6Z'
};
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 18 18"><path d="'+paths[key]+'"/></svg>';}
function iconButton(key,label,action){const b=document.createElement('button');b.type='button';b.innerHTML=icon(key);b.title=label;b.setAttribute('aria-label',label);b.onclick=action;return b;}
// Decorative waveform from the Midnight design. The microphone uses its own live meter.
const greetingSignal = document.querySelector('.moon-signal');
for (const [index, height] of [5,8,7,10,6,9,13,16,12,8,7,10,6,8,13,19,24,17,11,7,9,14,10,8,12,16,11,7,10,6,5,8,7,5,6,4].entries()) {
  const bar = document.createElement('i');
  bar.style.setProperty('--amplitude', height + 'px');
  bar.style.setProperty('--delay', (-index * .13) + 's');
  greetingSignal.append(bar);
}
const back=iconButton('back','Back to '+ASSISTANT_NAME,()=>openFrame('ask'));back.id='back-frame';toolsToggle.before(back);
const frameTitle=document.createElement('strong');frameTitle.id='frame-title';back.after(frameTitle);
new MutationObserver(()=>frameTitle.textContent=selected[0].toUpperCase()+selected.slice(1)).observe(pill,{attributes:true,attributeFilter:['data-page']});
safetyButton.innerHTML=icon('settings');byId('close').innerHTML=icon('collapse');byId('mic').innerHTML=icon('mic');byId('send').innerHTML=icon('send');byId('send').setAttribute('aria-label','Send message');
const micButton=byId('mic');
micButton.removeAttribute('aria-disabled');micButton.title='Start hands-free conversation';micButton.setAttribute('aria-label',micButton.title);

const question=byId('question');question.oninput=()=>byId('send').classList.toggle('ready',!!question.value.trim());
question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();byId('chat-form').requestSubmit();}});
byId('chat-form').addEventListener('submit',()=>setTimeout(question.oninput,0));
let hoverTimer,leaveTimer,peek=false;
const previewSignal = byId('preview-signal').getContext('2d');
const signalColor = previewSignal.createLinearGradient(0,0,480,0);
signalColor.addColorStop(0,'#4686fd');
signalColor.addColorStop(.48,'#bfebff');
signalColor.addColorStop(1,'#346dfa');

// The wave and the liquid rim share one clock. Only the visible preview repaints.
let previewFrame = 0, lastPreviewPaint = 0;
function paintMidnight(now) {
  previewFrame = 0;
  if (!pill.hasAttribute('data-preview') || document.hidden) return;
  const animate = document.body.dataset.motionLevel === 'full';
  if (animate) previewFrame = requestAnimationFrame(paintMidnight);
  if (now && now - lastPreviewPaint < 32) return;
  lastPreviewPaint = now;
  const t = animate ? now / 1000 : 1.2;
  const {sin, cos, PI} = Math;
  const live = pill.dataset.preview === 'voice';
  const power = live ? .8 + .2 * Math.max(...meterHistory) / 12 : .4;
  const c = previewSignal;
  c.clearRect(0,0,480,70);
  c.strokeStyle = signalColor;
  c.lineCap = 'round';
  c.lineWidth = 5.8;
  c.beginPath();
  for (let i=0; i<48; i++) {
    const u = i/47;
    const pulse = Math.abs(sin(12*u-t*3.1)+.65*cos(29*u+t*4)+.48*cos(47*u-t*6.8)+.22*sin(i*25.8+t*4.6))/2.35;
    const size = 3 + 31 * power * pulse * sin(u*PI)**.62;
    c.moveTo(4+10*i,35-size);
    c.lineTo(4+10*i,35+size);
  }
  c.stroke();

  let rim = 'M41 .6 H491 A40.4 40.4 0 0 1 531.4 41 V132 Q531.4 173 491 173';
  for (let i=130; i>=0; i--) {
    const u = i/130;
    const wave = (.5+.5*sin(u*67-t*4.2+sin(u*18+t*2.7)*1.8))**1.5;
    const y = 173 + power * sin(u*PI)**1.4 * (4+3*sin(u*21+t*3.9)+wave*(10+5*cos(u*18-t*4.7)));
    rim += ' L'+(41+450*u).toFixed(2)+' '+y.toFixed(2);
  }
  byId('midnight-ripple').setAttribute('d',rim+' Q.6 173 .6 132 V41 A40.4 40.4 0 0 1 41 .6Z');
}
function refreshMidnight() {
  cancelAnimationFrame(previewFrame);
  paintMidnight(0);
}
document.addEventListener('visibilitychange',refreshMidnight);
new MutationObserver(refreshMidnight).observe(document.body,{attributes:true,attributeFilter:['data-motion-level']});

function showMidnight(voice) {
  if (window.sophiaBusy || pill.matches('[data-activity], [data-working], [data-watching]') ||
      question.value || fileAttachment || screenImage || document.querySelector('dialog[open]')) return false;
  openFrame('ask',false);
  pill.dataset.preview = voice ? 'voice' : 'ready';
  expandedFrame.inert = true;
  byId('midnight-preview').inert = false;
  byId('preview-title').textContent = voice ? 'Listening…' : 'Ready';
  byId('preview-main').title = voice ? 'Stop listening · Esc' : 'Click to write · drag to move';
  byId('preview-main').setAttribute('aria-label', voice ? 'Stop listening' : 'Open ' + assistantName());
  refreshMidnight();
  return true;
}
// An incoming task takes precedence over the decorative preview and exposes Stop.
new MutationObserver(() => {
  if (pill.hasAttribute('data-preview') && pill.matches('[data-activity], [data-working], [data-watching]')) {
    peek = false;
    mode('open');
  }
}).observe(pill,{attributes:true,attributeFilter:['data-activity','data-working','data-watching']});

byId('preview-main').onclick = () => {
  if (pill.dataset.preview === 'voice' && listening) {
    void stopListening();
  } else {
    openFrame('ask');
  }
};
byId('preview-close').onclick = () => mode('idle',true);
// Replacing the expanded controls under a stationary pointer must not reopen on Esc.
pill.addEventListener('pointerenter',e=>{
  clearTimeout(leaveTimer);
  if(e.pointerType!=='mouse'||e.buttons||pill.dataset.mode!=='idle')return;
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>{
    if(pull || pill.dataset.mode!=='idle' || !byId('compact').matches(':hover'))return;
    peek=true;
    if((listening&&!microphoneReady)||!showMidnight(microphoneReady))openFrame('ask',false);
  },220);
});
byId('compact').addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
pill.addEventListener('pointerdown',()=>{peek=false;clearTimeout(hoverTimer);clearTimeout(leaveTimer)});
pill.addEventListener('pointerleave',()=>{
  if(peek)leaveTimer=setTimeout(()=>{
    if(peek&&!dialog.open&&!question.value&&!window.sophiaBusy){peek=false;mode('idle');}
  },350);
});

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
dropdown(byId('sophia-theme'));dropdown(byId('sophia-motion-level'));

let reminders=JSON.parse(localStorage.getItem('dated-reminders')||'[]');
function renderReminders(){
  const list=byId('reminders');list.replaceChildren();
  for(const item of reminders){const li=document.createElement('li'),remove=document.createElement('button');li.textContent=new Date(item.at).toLocaleString('en-GB')+' · '+item.text;remove.textContent='Remove';remove.onclick=()=>{reminders=reminders.filter(r=>r.id!==item.id);saveReminders()};li.append(remove);list.append(li);}
}
function saveReminders(){reminders.sort((a,b)=>a.at-b.at);localStorage.setItem('dated-reminders',JSON.stringify(reminders));renderReminders();}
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
renderReminders();
setInterval(()=>{
  const now=Date.now();
  if(!reminders.length||reminders[0].at>now)return;
  const due=reminders.filter(r=>r.at<=now);
  reminders=reminders.filter(r=>r.at>now);
  saveReminders();
  window.sophiaAlerts?.notify('reminder','Reminder',due.map(r=>r.text).join(' · '));
},500);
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


