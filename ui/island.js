'use strict';
const paths={
  music:'M6 13V5l9-2v9M6 6l9-2M6 13c0 3-5 4-5 1s5-4 5-1Zm9-1c0 3-5 4-5 1s5-4 5-1Z',
  timer:'M7 2h4M9 2v2M9 7v3l2 1M15 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  notes:'M5 2h8l2 2v12H4V2h1Zm2 5h5m-5 3h5',calendar:'M2 5h14v11H2zM5 2v5m8-5v5M2 9h14',
  screen:'M2 3h14v10H2zM6 16h6m-3-3v3',mic:'M9 2.8a2.25 2.25 0 0 1 2.25 2.25V8.5a2.25 2.25 0 1 1-4.5 0V5.05A2.25 2.25 0 0 1 9 2.8ZM4.4 8.3a4.6 4.6 0 0 0 9.2 0M9 13v2.3m-2.25 0h4.5',
  back:'m10 4-5 5 5 5M5 9h11',collapse:'m5 10 4-4 4 4',send:'M3 3l12 6-12 6 2-6zM5 9h9',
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
// Keep the original controls and permission handlers behind the shared navigation.
const ondeNav=document.createElement('div');
ondeNav.className='onde-nav';
const gamesLink=byId('games-shortcut');
for(const [button,key,title] of [[back,'ask',localStorage.getItem('assistant-display')||ASSISTANT_NAME],[gamesLink,'games','Games']]){
  button.innerHTML='<svg aria-hidden="true"><use href="#'+key+'"/></svg>';
  button.title=title;
  button.setAttribute('aria-label',title);
}
const musicLink=iconButton('music','Music',()=>openFrame('music'));
const timerLink=iconButton('timer','Timer',()=>openFrame('timer'));
musicLink.id='quick-music';
timerLink.id='quick-timer';
toolsToggle.textContent='•••';
toolsToggle.setAttribute('aria-label','More tools');
ondeNav.append(back,musicLink,gamesLink,timerLink,safetyButton);
toolsToggle.before(ondeNav);
ondeNav.id='quick-links';
ondeNav.setAttribute('role','group');
ondeNav.setAttribute('aria-label','Shortcuts');
toolsToggle.setAttribute('aria-controls','tools-tabs');
ondeNav.addEventListener('click',event=>{
  if(event.target.closest('button')&&toolsToggle.getAttribute('aria-expanded')==='true')toolsToggle.click();
});
const micButton=byId('mic');
micButton.removeAttribute('aria-disabled');micButton.title='Start hands-free conversation';micButton.setAttribute('aria-label',micButton.title);

const question=byId('question');question.oninput=()=>byId('send').classList.toggle('ready',!!question.value.trim());
question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();byId('chat-form').requestSubmit();}});
byId('chat-form').addEventListener('submit',()=>setTimeout(question.oninput,0));
let hoverTimer,leaveTimer,peek=false;
function showMidnight(voice) {
  if (window.sophiaBusy || pill.matches('[data-activity], [data-working], [data-watching]') ||
      question.value || fileAttachment || screenImage || document.querySelector('dialog[open]')) return false;
  openFrame('ask',false);
  pill.dataset.preview = voice ? 'voice' : 'ready';
  expandedFrame.inert = true;
  byId('midnight-preview').inert = false;
  byId('preview-title').textContent = voice ? 'Listening…' : 'Ready';
  byId('preview-main').title = 'Click to write · drag to move';
  byId('preview-main').setAttribute('aria-label', 'Open ' + assistantName());
  window.moonSurface?.refresh();
  return true;
}
// An incoming task takes precedence over the decorative preview and exposes Stop.
new MutationObserver(() => {
  if (pill.hasAttribute('data-preview') && pill.matches('[data-activity], [data-working], [data-watching]')) {
    peek = false;
    mode('open');
  }
}).observe(pill,{attributes:true,attributeFilter:['data-activity','data-working','data-watching']});

byId('preview-main').onclick = () => openFrame('ask');
byId('preview-close').onclick = () => {
  if(listening)void stopListening().catch(err=>statusText(String(err)));
  mode('idle',true);
};
// Replacing the expanded controls under a stationary pointer must not reopen on Esc.
pill.addEventListener('pointerenter',e=>{
  clearTimeout(leaveTimer);
  if(e.pointerType!=='mouse'||e.buttons||pill.dataset.mode!=='idle')return;
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>{
    if(pull || pill.dataset.mode!=='idle' || !byId('compact').matches(':hover'))return;
    peek=true;
    if(window.currentTrack?.playing&&!listening&&!question.value&&!window.sophiaBusy&&!pill.hasAttribute('data-activity')){
      openFrame('music',false);
      pill.setAttribute('data-music-peek','');
      return;
    }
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

// Use the same live controls in every presentation. Nothing in this layer
// dispatches native input, confirms a request or sends chat content.
window.addEventListener('DOMContentLoaded',()=>{
  Object.assign(paths,{
    keyboard:'M1 4h16v10H1zM4 7h.1M7 7h.1M10 7h.1M13 7h.1M4 9.5h.1M7 9.5h.1M10 9.5h.1M13 9.5h.1M6 12h6',
    dismiss:'M4 4l10 10M14 4 4 14',
    pencil:'M3 11 12 2l4 4-9 9-5 1zM10 4l4 4',
    file:'M4 1h7l4 4v11H4zM11 1v5h4M7 11h5M9.5 8.5v5',
    calculator:'M3 1h12v16H3zM6 4h6M6 8h1m4 0h1m-6 3h1m4 0h1m-6 3h1m4 0h1',
    guard:'M9 1 16 4v5c0 3-3 6-7 8-4-2-7-5-7-8V4z',
    memory:'M2 5c0-4 14-4 14 0S2 9 2 5v8c0 4 14 4 14 0V5M2 9c0 4 14 4 14 0',
    spark:'M8 1q0 7 7 7-7 0-7 8 0-8-7-8 7 0 7-7zM15 1v4m-2-2h4',
    add:'M9 2v14M2 9h14'
  });
  const button=(name,label,fn)=>{
    const b=iconButton(name,label,fn);
    b.append(document.createTextNode(label));
    return b;
  };
  const head=expandedFrame.querySelector('header');
  const more=iconButton('next','Open full player',()=>{peek=false;pill.removeAttribute('data-music-peek');});
  more.id='expand-player';
  head.append(more);
  const musicPreview=byId('p-music').querySelector('.track-head');
  musicPreview.addEventListener('click',event=>{
    if(!event.target.closest('button'))more.click();
  });
  const lyricKey=iconButton('music','Show or hide lyrics',()=>byId('p-music').querySelector('.lyrics-toggle').click());
  lyricKey.id='header-lyrics';
  lyricKey.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#music"/></svg>';
  head.insertBefore(lyricKey,toolsToggle);
  const inline=document.createElement('div');
  inline.id='inline-track';inline.hidden=true;
  const info=document.createElement('button');
  info.type='button';info.setAttribute('aria-label','Open music player');
  info.onclick=()=>openFrame('music',false);
  const art=new Image();art.alt='';
  const song=document.createElement('strong'),artist=document.createElement('small');
  info.append(art,song,artist);
  const pause=iconButton('pause','Pause',()=>transport[2].click());
  const skip=iconButton('next','Next track',()=>transport[3].click());
  const controls=document.createElement('div');
  controls.className='inline-controls';
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Music controls');
  controls.append(pause,skip);
  inline.append(info,controls);
  byId('chat-form').before(inline);
  function showInline(){
    const track=window.currentTrack;
    inline.hidden=!track?.playing||!track.title||!pill.hasAttribute('data-conversation')||
      !byId('screen-preview').hidden||pill.matches('[data-activity],[data-working]');
    if(inline.hidden)return;
    pause.disabled=transport[2].disabled;skip.disabled=transport[3].disabled;
    song.textContent=track.title;artist.textContent=track.artist||'';
    art.hidden=!track.cover?.startsWith('data:image/jpeg;base64,');
    if(!art.hidden&&art.src!==track.cover)art.src=track.cover;
  }
  new MutationObserver(showInline).observe(pill,{attributes:true,attributeFilter:['data-conversation','data-activity','data-working']});
  new MutationObserver(showInline).observe(musicPreview,{childList:true,subtree:true,attributes:true,attributeFilter:['src','hidden']});
  new MutationObserver(showInline).observe(byId('moon-face-mark'),{attributes:true,attributeFilter:['data-music']});
  new MutationObserver(showInline).observe(byId('p-music').querySelector('.transport'),{attributes:true,subtree:true,attributeFilter:['disabled']});
  const label=document.createElement('strong');
  label.id='sheet-name';
  head.querySelector('.little-moon')?.after(label);
  const title=()=>{
    label.textContent=toolsToggle.getAttribute('aria-expanded')==='true'?'Tools':
      selected==='ask'&&!byId('screen-preview').hidden?'Screen help':
      ({music:'Now playing',wordle:'Wordle',notes:'Notes',chess:'Chess',calculator:'Calculator',timer:'Timer'})[selected]||'';
  };
  const observeTitle=new MutationObserver(title);
  new MutationObserver(()=>{title();showInline();}).observe(byId('screen-preview'),{attributes:true,attributeFilter:['hidden']});
  observeTitle.observe(toolsToggle,{attributes:true,attributeFilter:['aria-expanded']});
  observeTitle.observe(pill,{attributes:true,attributeFilter:['data-page']});
  title();

  // A dedicated launcher keeps optional utilities out of the conversation.
  const launcher=document.createElement('div');
  launcher.id='tool-launcher';
  const actions=document.createElement('div');
  for(const name of ['notes','calculator','timer','screen']){
    actions.append(button(name,name[0].toUpperCase()+name.slice(1),()=>{
      if(name==='screen'){toolsToggle.click();byId('capture').click();}
      else openFrame(name);
    }));
  }
  const browse=document.createElement('input');
  browse.type='file';browse.hidden=true;
  browse.accept='.pdf,.docx,.txt,.md,.csv,.json,.log,.js,.py,.rs,.yaml,.yml,.png,.jpeg,.jpg,.webp';
  browse.onchange=()=>{
    const file=browse.files[0];browse.value='';
    if(file)takeFile(file).catch(err=>statusText(err.message));
  };
  const drop=button('file','Choose or drop a file',()=>browse.click());
  drop.id='file-drop';
  drop.title='Choose or drop a PDF, Word document, text file or image';
  drop.innerHTML=icon('file')+'<span><strong>Choose or drop a file</strong><small>PDF · Word · text · images · up to 20 MB</small></span>';
  launcher.append(actions,drop,browse);
  byId('tools-tabs').after(launcher);
  // Keep the original tabs (and their keyboard navigation) available as a second row.
  const moreTools=document.createElement('details');
  moreTools.id='other-tools';
  moreTools.innerHTML='<summary>All shortcuts</summary>';
  launcher.append(moreTools);
  moreTools.append(byId('tools-tabs'));
  toolsToggle.setAttribute('aria-controls',launcher.id);
  const games=byId('games-menu');
  const minimize=document.createElement('label');
  minimize.id='game-compact';
  minimize.innerHTML='Minimize while gaming<input type="checkbox">';
  const compact=minimize.lastChild;
  compact.checked=localStorage.getItem('compact-fullscreen')==='true';
  compact.onchange=()=>localStorage.setItem('compact-fullscreen',String(compact.checked));
  games.append(minimize);
  window.addEventListener('blur',async()=>{
    if(!compact.checked||!native||window.sophiaBusy||listening||question.value||document.querySelector('dialog[open]'))return;
    if(await native('fullscreen_active').catch(()=>false)===true&&!document.hasFocus()&&compact.checked&&
       !window.sophiaBusy&&!listening&&!question.value&&!document.querySelector('dialog[open]')&&pill.dataset.mode==='open')mode('idle');
  });
  const keyboard=iconButton('keyboard','Type instead',()=>{
    if(listening)void stopListening().catch(err=>statusText(String(err)));
    openFrame('ask');
  });
  keyboard.id='preview-keyboard';
  byId('preview-close').before(keyboard);
  byId('preview-close').innerHTML=icon('dismiss');
  const edit=iconButton('pencil','Edit transcript',()=>{
    // End the listening epoch before editing so the pending timer cannot submit.
    const heard=question.value;
    if(listening)void stopListening().catch(err=>statusText(String(err)));
    statusText('Edit your message, then press Send.');
    question.value=heard;question.focus();question.select();
  });
  const cancel=iconButton('dismiss','Cancel transcript',()=>{
    question.value='';question.oninput();statusText('');
  });
  const review=document.createElement('div');
  review.id='voice-review';review.hidden=true;
  const seconds=document.createElement('span');seconds.textContent='1s';
  review.append(edit,seconds,cancel);
  byId('chat-form').append(review);
  const updateReview=()=>{
    const pending=byId('status').textContent==='Heard: '+question.value+' · acting in 1 second';
    review.hidden=!pending;
    pill.toggleAttribute('data-review',pending&&!window.sophiaBusy&&!fileAttachment&&!screenImage);
  };
  new MutationObserver(updateReview).observe(byId('status'),{childList:true,subtree:true});
  question.addEventListener('input',updateReview);

  // The dialog stays mounted, including the original save/close handlers.
  const home=document.createElement('div');home.id='settings-home';
  const settingsHead=dialog.querySelector('header');
  const up=iconButton('back','All settings',()=>resetSettings());
  up.id='settings-up';settingsHead.insertBefore(up,byId('settings-title'));
  const close=iconButton('collapse','Close settings',()=>byId('done').click());
  close.id='settings-dismiss';settingsHead.append(close);
  settingsHead.after(home);
  function showHome(){
    dialog.dataset.view='home';up.hidden=true;
    byId('settings-title').textContent='Settings';
    for(const field of home.querySelectorAll('[data-value]')){
      const select=byId(field.dataset.value);
      field.textContent=select?.selectedOptions?.[0]?.textContent||'';
    }
    if(dialog.open)home.querySelector('button').focus({preventScroll:true});
  }
  function section(id,name,focus){
    dialog.dataset.view=id;
    byId('settings-title').textContent=name;
    up.hidden=false;
    dialog.querySelector('[data-section="'+id+'"]').click();
    const target=focus&&byId(focus);
    if(target){
      const group=target.closest('details:not(.dropdown)');
      if(group)group.open=true;
      requestAnimationFrame(()=>target.closest('label,details')?.scrollIntoView({block:'start'}));
    }
    up.focus({preventScroll:true});
  }
  for(const [name,key,action,value] of [
    ['Voice','mic',()=>section('frames','Voice and screen','input-device'),'input-device'],
    ['AI & usage','spark',()=>section('ai','AI & usage'),provider.id],
    ['Permissions','guard',()=>section('access','Permissions'),'level'],
    ['Memory','memory',()=>byId('manage-memory').click()],
    ['Island & updates','settings',()=>section('frames','Island & updates')]
  ]){
    const row=button(key,name,action);
    const current=document.createElement('small');
    if(value)current.dataset.value=value;
    row.append(current);row.insertAdjacentHTML('beforeend',icon('next'));
    home.append(row);
  }
  const reduce=document.createElement('label');
  reduce.innerHTML=icon('collapse')+'Reduce motion<input type="checkbox" aria-label="Reduce motion">';
  home.children[4].before(reduce);
  const preference=byId('sophia-motion-level');
  reduce.lastChild.onchange=()=>{
    preference.value=reduce.lastChild.checked?'reduced':'full';
    preference.dispatchEvent(new Event('change'));
  };
  preference.addEventListener('change',()=>preference.nextElementSibling.querySelector('summary').textContent=preference.selectedOptions[0].textContent);
  const resetSettings=()=>{
    reduce.lastChild.checked=preference.value!=='full';
    showHome();
  };
  resetSettings();
  dialog.addEventListener('close',resetSettings);
  dialog.addEventListener('toggle',()=>{if(dialog.open)resetSettings();});
  for(const field of [provider,inputDevice,byId('level')]){
    const sync=()=>{
      const current=home.querySelector('[data-value="'+field.id+'"]');
      if(current)current.textContent=field.selectedOptions[0]?.textContent||'';
    };
    field.addEventListener('change',sync);
    new MutationObserver(sync).observe(field,{childList:true});
  }
  for(const tab of dialog.querySelectorAll('[data-section]')){
    tab.addEventListener('click',()=>{
      if(dialog.dataset.view==='home'){
        dialog.dataset.view=tab.dataset.section;
        up.hidden=false;byId('settings-title').textContent=tab.textContent;
      }
    });
  }

  // Preserve the full text and exact recipient. Never infer an account handle.
  const sendDetails=()=>{
    const detail=byId('detail'),prompt=byId('prompt');
    const match=prompt.textContent==='Send this message?'&&/^Recipient: ([^\r\n]+)\nMessage: ([\s\S]+)$/.exec(detail.textContent);
    confirmBox.toggleAttribute('data-send',!!match);
    if(!match)return;
    const allow=byId('allow'),previous=allow.textContent;
    allow.textContent='Send once';
    confirmBox.addEventListener('close',()=>{
      if(allow.textContent==='Send once')allow.textContent=previous;
    },{once:true});
    const person=document.createElement('strong'),text=document.createElement('span');
    person.textContent=match[1];text.textContent=match[2];
    person.setAttribute('aria-label','Recipient: '+match[1]);
    detail.replaceChildren(person,text);
  };
  new MutationObserver(()=>{if(confirmBox.open)sendDetails();}).observe(confirmBox,{attributes:true,attributeFilter:['open']});
});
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
let fileAttachment=null,conversationPdf=null,fileEpoch=0,launchTarget='';
const fileButton=document.createElement('button');fileButton.id='attached-file';fileButton.hidden=true;fileButton.title='Remove document from this chat';fileButton.onclick=()=>setFile(null);byId('chat-form').before(fileButton);
function renderFileButton(){const file=fileAttachment||conversationPdf;fileButton.hidden=!file;fileButton.dataset.pdf=String(file?.mime==='application/pdf');fileButton.textContent=!file?'':conversationPdf&&!fileAttachment?'PDF conversation · '+file.name+' · Remove':'Remove · '+file.name;fileButton.title=conversationPdf&&!fileAttachment?'Remove the PDF and its conversation context':'Remove attachment';}
function setFile(file){if(file&&typeof entity==='function'){entity('file',file.name);recordAction('Attach file',file.name);}fileEpoch++;fileAttachment=file;conversationPdf=file?.mime==='application/pdf'&&file.text?file:null;renderFileButton();}
async function takeFile(file){
  if(window.sophiaBusy)return;
  const epoch=++fileEpoch;openFrame('ask',false);
  const mime=file.type,ext=file.name.split('.').pop().toLowerCase();
  if(file.size>20*1024*1024)throw Error('Choose a file up to 20 MB.');
  let item={name:file.name,mime};
  if(mime==='application/pdf'||ext==='pdf'){
    const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(Error('Could not read the PDF file.'));r.readAsDataURL(file);});
    const extracted=await native('extract_pdf_text',{data:String(data).split(',')[1]});
    item={name:file.name,mime:'application/pdf',text:extracted.text,pages:extracted.pages,truncated:extracted.truncated};
  }else if(['image/jpeg','image/png','image/webp'].includes(mime)){
    const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(Error('Could not read file.'));r.readAsDataURL(file);});item.data=data.split(',')[1];
  }else if(ext==='docx'){item.text=await docxText(file);}
  else if(mime.startsWith('text/')||['txt','md','csv','json','log','js','py','rs','yaml','yml'].includes(ext)){item.text=await file.text();}
  else throw Error('Drop a PDF, DOCX, text file, PNG, JPEG or WebP.');
  if(item.text!==undefined && (!item.text.trim()||(item.mime!=='application/pdf'&&new TextEncoder().encode(item.text).length>12000)))throw Error('Choose a document with readable text under 12,000 bytes.');
  if(epoch===fileEpoch){clearScreen();setFile(item);statusText(item.mime==='application/pdf'?'PDF text extracted on this PC · ask Sophie a question':'File attached · ask a question');}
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


