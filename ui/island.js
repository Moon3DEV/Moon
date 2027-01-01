'use strict';
const paths={
  music:'M6 13V5l9-2v9M6 6l9-2M6 13c0 3-5 4-5 1s5-4 5-1Zm9-1c0 3-5 4-5 1s5-4 5-1Z',
  timer:'M7 2h4M9 2v2M9 7v3l2 1M15 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  notes:'M5 2h8l2 2v12H4V2h1Zm2 5h5m-5 3h5',calendar:'M2 5h14v11H2zM5 2v5m8-5v5M2 9h14',
  screen:'M2 3h14v10H2zM6 16h6m-3-3v3',mic:'M9 2.8a2.25 2.25 0 0 1 2.25 2.25V8.5a2.25 2.25 0 1 1-4.5 0V5.05A2.25 2.25 0 0 1 9 2.8ZM4.4 8.3a4.6 4.6 0 0 0 9.2 0M9 13v2.3m-2.25 0h4.5',
  back:'m10 4-5 5 5 5M5 9h11',collapse:'m4.5 11 4.5-4.5 4.5 4.5',expand:'m4.5 7 4.5 4.5L13.5 7',send:'M9 15V3m-5 5 5-5 5 5',
  grid:'M2 3q0-1 1-1h4v5H2ZM11 2h4q1 0 1 1v4h-5ZM2 11h5v5H3q-1 0-1-1ZM11 11h5v4q0 1-1 1h-4Z',
  settings:'M2 4h3m4 0h7M2 9h8m4 0h2M2 14h2m4 0h8M9 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  skip:'M3 3v12l9-6ZM14 3h1.7v12H14Z',
  detach:'M10 2h6v6M16 2 8 10M6 4H4q-2 0-2 2v8q0 2 2 2h8q2 0 2-2v-2',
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
const musicLink=iconButton('music','Music',()=>openMusic());
musicLink.id='quick-music';
toolsToggle.innerHTML=icon('grid');
toolsToggle.setAttribute('aria-label','Quick access');
toolsToggle.before(ondeNav);
ondeNav.append(back,musicLink,gamesLink,toolsToggle,safetyButton);
ondeNav.id='quick-links';
ondeNav.setAttribute('role','group');
ondeNav.setAttribute('aria-label','Shortcuts');
toolsToggle.setAttribute('aria-controls','tools-tabs');
ondeNav.addEventListener('click',event=>{
  if(pill.dataset.preview==='ready')mode('open');
  if(event.target.closest('button')===safetyButton)toolsToggle.setAttribute('aria-expanded','false');
},true);
const micButton=byId('mic');
micButton.removeAttribute('aria-disabled');micButton.title='Start hands-free conversation';micButton.setAttribute('aria-label',micButton.title);

const question=byId('question');question.oninput=()=>byId('send').classList.toggle('ready',!!question.value.trim());
question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();byId('chat-form').requestSubmit();}});
byId('chat-form').addEventListener('submit',()=>setTimeout(question.oninput,0));
let hoverTimer,leaveTimer,peek=false,hoverAt=null;
// The card shown under the mouse follows the edge: upright on the left or right, level at the top or bottom.
// In a corner it follows the arm being pointed at, the one along the edge or the one down the side.
function hoverStands(){
  const dock=islandDock();
  if(!dock.includes('-'))return islandSide();
  if(!hoverAt)return false;
  const box=pill.getBoundingClientRect(),[x,y]=hoverAt;
  const across=dock.endsWith('left')?x-box.left:box.right-x,down=islandUp()?box.bottom-y:y-box.top;
  return down>across;
}
function clearMusicPeek(){
  peek=false;
  clearTimeout(hoverTimer);clearTimeout(leaveTimer);
  pill.removeAttribute('data-music-peek');
}
function openMusic(){clearMusicPeek();openFrame('music');}
function canPreviewMusic(){
  return window.currentTrack?.playing&&!listening&&!question.value&&!fileAttachment&&!screenImage&&
    !window.sophiaBusy&&!pill.matches('[data-activity],[data-watching],[data-working]');
}
function showMidnight(voice) {
  if (window.sophiaBusy || pill.matches('[data-activity], [data-working], [data-watching]') ||
      question.value || fileAttachment || screenImage || document.querySelector('dialog[open]')) return false;
  const stands=hoverStands();
  openFrame('ask',false);
  pill.toggleAttribute('data-standing',stands);
  pill.dataset.preview = voice ? 'voice' : 'ready';
  expandedFrame.inert = voice;
  byId('midnight-preview').inert = !voice;
  byId('preview-title').textContent = voice ? 'Listening…' : 'Ready';
  byId('preview-main').removeAttribute('title');
  byId('preview-main').setAttribute('aria-label', 'Open ' + assistantName());
  window.moonSurface?.refresh();
  return true;
}
// An incoming task takes precedence over the decorative preview and exposes Stop.
new MutationObserver(() => {
  if (pill.matches('[data-activity],[data-watching]')) {
    if(pill.matches('[data-preview],[data-music-peek]')){
      clearMusicPeek();
      openFrame('ask',false);
    }
    if(toolsToggle.getAttribute('aria-expanded')==='true')toolsToggle.click();
  } else if (pill.matches('[data-preview][data-working]')) {
    peek=false;
    mode('open');
  }
}).observe(pill,{attributes:true,attributeFilter:['data-activity','data-working','data-watching']});

byId('preview-main').onclick = () => openFrame('ask');
byId('preview-close').onclick = () => {
  if(listening)void stopListening().catch(err=>statusText(String(err)));
  mode('idle',true);
};
// Replacing the expanded controls under a stationary pointer must not reopen on Esc.
pill.addEventListener('pointermove',e=>{hoverAt=[e.clientX,e.clientY];});
pill.addEventListener('pointerenter',e=>{
  hoverAt=[e.clientX,e.clientY];
  clearTimeout(leaveTimer);
  if(e.pointerType!=='mouse'||e.buttons||pill.dataset.mode!=='idle')return;
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>{
    if(pull || pill.dataset.mode!=='idle' || !byId('compact').matches(':hover'))return;
    peek=true;
    if(canPreviewMusic()){
      const stands=hoverStands();
      openFrame('music',false);
      pill.toggleAttribute('data-standing',stands);
      pill.setAttribute('data-music-peek','');
      return;
    }
    if((listening&&!microphoneReady)||!showMidnight(microphoneReady))openFrame('ask',false);
  },340);
});
byId('compact').addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
pill.addEventListener('pointerdown',event=>{
  if(pill.hasAttribute('data-music-peek')&&event.target.closest('.transport'))return;
  const wasCollapsed=pill.dataset.mode==='idle';
  peek=false;clearTimeout(hoverTimer);clearTimeout(leaveTimer);
  if(wasCollapsed)pill.removeAttribute('data-music-peek');
});
pill.addEventListener('pointerleave',()=>{
  hoverAt=null;
  if(peek)leaveTimer=setTimeout(()=>{
    if(peek&&!document.querySelector('dialog[open]')&&!question.value&&!window.sophiaBusy){clearMusicPeek();mode('idle');}
  },460);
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
  window.moonPersonality.introduction='Hey, I’m '+assistantName()+'. What can I help you with?';
  if(!listening)byId('personality').textContent=window.moonPersonality.introduction;
  const more=iconButton('expand','Open full player',openMusic);
  more.id='expand-player';
  head.append(more);
  const musicPreview=byId('p-music').querySelector('.track-head');
  musicPreview.addEventListener('click',event=>{
    if(pill.hasAttribute('data-music-peek')&&!event.target.closest('button'))more.click();
  });
  const detach=iconButton('detach','Open in a separate window',async()=>{
    if(window.sophiaBusy||detach.disabled)return;
    const frame=selected;
    detach.disabled=true;
    try{await moveResult(frame+'|current',jobId);}
    catch(error){statusText(String(error.message||error));}
    finally{detach.disabled=false;}
  });
  detach.id='detach-frame';
  head.querySelector('.window-actions').before(detach);
  question.addEventListener('focus',()=>{
    if(toolsToggle.getAttribute('aria-expanded')==='true')toolsToggle.click();
  });
  const inline=document.createElement('div');
  inline.id='inline-track';inline.hidden=true;
  const info=document.createElement('button');
  info.type='button';info.setAttribute('aria-label','Open music player');
  info.onclick=openMusic;
  const art=new Image();art.alt='';
  const song=document.createElement('strong'),artist=document.createElement('small');
  info.append(art,song,artist);
  const pause=iconButton('pause','Pause',()=>transport[2].click());
  const skip=iconButton('skip','Next track',()=>transport[3].click());
  const playerLink=iconButton('detach','Open full player',openMusic);
  const controls=document.createElement('div');
  controls.className='inline-controls';
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Music controls');
  controls.append(pause,skip,playerLink);
  inline.append(info,controls);
  byId('chat-form').before(inline);
  function showInline(){
    const track=window.currentTrack;
    inline.hidden=!track?.playing||!track.title||listening||
      !byId('screen-preview').hidden||pill.matches('[data-activity],[data-working]');
    if(inline.hidden)return;
    pause.disabled=transport[2].disabled;skip.disabled=transport[3].disabled;
    song.textContent=track.title;artist.textContent=track.artist||'';
    art.hidden=!track.cover?.startsWith('data:image/jpeg;base64,');
    if(!art.hidden&&art.src!==track.cover)art.src=track.cover;
  }
  new MutationObserver(showInline).observe(pill,{attributes:true,attributeFilter:['data-listening','data-activity','data-working']});
  new MutationObserver(showInline).observe(musicPreview,{childList:true,subtree:true,attributes:true,attributeFilter:['src','hidden']});
  new MutationObserver(showInline).observe(byId('moon-face-mark'),{attributes:true,attributeFilter:['data-music']});
  new MutationObserver(showInline).observe(byId('p-music').querySelector('.transport'),{attributes:true,subtree:true,attributeFilter:['disabled']});
  const label=document.createElement('strong');
  label.id='sheet-name';
  head.querySelector('.little-moon')?.after(label);
  const title=()=>{
    label.textContent=({
      music:window.currentTrack?.title?(window.currentTrack.playing?'Now playing':'Paused'):'Music',
      wordle:'Wordle',notes:'Notes',chess:'Chess',calculator:'Calculator',timer:'Focus timer'
    })[selected]||'';
  };
  const observeTitle=new MutationObserver(title);
  new MutationObserver(()=>{title();showInline();}).observe(byId('screen-preview'),{attributes:true,attributeFilter:['hidden']});
  observeTitle.observe(transport[2],{attributes:true,attributeFilter:['aria-label']});
  observeTitle.observe(musicPreview,{childList:true,subtree:true});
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
    if(file)takeFile(file).catch(err=>statusText(err.message||String(err)));
  };
  const drop=button('file','Add file',()=>browse.click());
  drop.id='file-drop';
  drop.title='PDF up to 128 MB · Word, text or image up to 20 MB';
  const timerLabel=actions.children[2].lastChild;
  const syncCountdown=()=>{timerLabel.textContent=timerShortcut.hidden?'Timer':timerShortcut.textContent;};
  new MutationObserver(syncCountdown).observe(timerShortcut,{childList:true,attributes:true,attributeFilter:['hidden']});
  syncCountdown();
  const heading=document.createElement('strong');
  heading.textContent='Quick access';
  const preferences=iconButton('settings','Settings',()=>safetyButton.click());
  heading.append(preferences);
  launcher.append(heading,actions,browse);
  byId('tools-tabs').after(launcher);

  const shortcuts=document.createElement('div');
  shortcuts.id='quick-actions';
  const gamesButton=button('grid','Games',()=>gamesLink.click());
  gamesButton.firstElementChild.replaceWith(gamesLink.firstElementChild.cloneNode(true));
  const moreTools=document.createElement('button');
  moreTools.id='other-tools';
  moreTools.type='button';
  moreTools.textContent='All tools';
  moreTools.setAttribute('aria-controls','tools-tabs');
  moreTools.setAttribute('aria-expanded','false');
  moreTools.onclick=()=>moreTools.setAttribute('aria-expanded',String(moreTools.getAttribute('aria-expanded')!=='true'));
  launcher.append(byId('tools-tabs'));
  shortcuts.append(drop,gamesButton,moreTools);
  inline.after(shortcuts);
  toolsToggle.setAttribute('aria-controls','tool-launcher quick-actions');
  micButton.addEventListener('click',()=>{
    if(toolsToggle.getAttribute('aria-expanded')==='true')toolsToggle.click();
  },true);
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

  // Modals live in the top layer. Route their shortcuts through the same buttons
  // after closing the current dialog, including the normal settings save path.
  function addShortcuts(box,current,exit){
    const nav=document.createElement('div');
    nav.className='onde-nav';
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Shortcuts');
    for(const source of ondeNav.children){
      const target=document.createElement('button');
      target.type='button';
      target.title=source.getAttribute('aria-label');
      target.setAttribute('aria-label',target.title);
      target.innerHTML=source.innerHTML;
      if(source===current)target.setAttribute('aria-current','page');
      target.onclick=async()=>{
        if(source===current||box.hasAttribute('data-departing')||nav.inert)return;
        nav.inert=true;
        const forward=()=>{
          nav.inert=false;
          if(pill.dataset.mode==='open'&&!document.querySelector('dialog[open]'))source.click();
        };
        box.addEventListener('close',forward,{once:true});
        if(!await exit()){
          box.removeEventListener('close',forward);
          nav.inert=false;
        }
      };
      nav.append(target);
    }
    box.querySelector('header .little-moon').after(nav);
  }
  addShortcuts(byId('games-dialog'),gamesLink,()=>{byId('games-close').click();return true;});
  addShortcuts(dialog,safetyButton,()=>byId('done').onclick());
  byId('games-close').innerHTML=icon('collapse');
  byId('games-dialog').querySelector('[aria-current]').autofocus=true;
  function showHome(){
    dialog.dataset.view='home';up.hidden=true;
    byId('settings-title').textContent='Settings';
    for(const field of home.querySelectorAll('[data-value]')){
      const select=byId(field.dataset.value);
      field.textContent=select?.selectedOptions?.[0]?.textContent||'';
    }
    if(dialog.open)settingsHead.querySelector('[aria-current]')?.focus({preventScroll:true});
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
  const light=document.createElement('label');
  paths.sun='M9 1v2m0 12v2M1 9h2m12 0h2M3.3 3.3l1.4 1.4m8.6 8.6 1.4 1.4m0-11.4-1.4 1.4m-8.6 8.6-1.4 1.4M13 9a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z';
  light.innerHTML=icon('sun')+'Light appearance<input type="checkbox">';
  light.lastChild.onchange=()=>window.moonSurface.setLight(light.lastChild.checked);
  home.prepend(light);
  const reduce=document.createElement('label');
  reduce.innerHTML=icon('spark')+'Reduce motion<input type="checkbox" aria-label="Reduce motion">';
  light.after(reduce);
  const preference=byId('sophia-motion-level');
  reduce.lastChild.onchange=()=>{
    preference.value=reduce.lastChild.checked?'reduced':'full';
    preference.dispatchEvent(new Event('change'));
  };
  preference.addEventListener('change',()=>preference.nextElementSibling.querySelector('summary').textContent=preference.selectedOptions[0].textContent);
  const resetSettings=()=>{
    light.lastChild.checked=document.body.hasAttribute('data-moonlight');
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
  // Also in the chat: the alert is short, and stays away during quiet hours and full screen apps.
  for(const item of due)turn('assistant','Reminder: '+item.text);
},500);
let fileAttachment=null,conversationPdf=null,fileEpoch=0,launchTarget='';
const fileButton=document.createElement('button');fileButton.id='attached-file';fileButton.hidden=true;fileButton.title='Remove document from this chat';fileButton.onclick=()=>{if(!window.sophiaBusy){setFile(null);statusText(providerName());}};byId('chat-form').before(fileButton);
const docBar=document.createElement('div'),docAction=document.createElement('button');
docBar.style.cssText='order:4;display:flex;align-items:center;gap:6px;max-width:100%;min-width:0;margin:3px 0';
docAction.type='button';
docAction.style.cssText='flex:none;padding:6px 10px;border-radius:12px;background:var(--tile);color:var(--accent);font-size:12px';
fileButton.before(docBar);docBar.append(fileButton,docAction);
fileButton.style.minWidth='0';
function renderFileButton(){
  const file=fileAttachment||conversationPdf;
  docBar.style.display=file?'flex':'none';
  fileButton.hidden=!file;
  fileButton.dataset.pdf=String(!!file?.text);
  fileButton.textContent=file?'×  '+(file.pages?file.pages+' pp · ':'')+file.name:'';
  fileButton.title=file?'Remove '+file.name:'';
  docAction.hidden=!file?.text;
  docAction.textContent=file?.summary?'Save PDF':'Summarize';
}
renderFileButton();
function setFile(file){
  if(file&&typeof entity==='function'){entity('file',file.name);recordAction('Attach file',file.name);}
  fileEpoch++;fileAttachment=file;conversationPdf=file?.text?file:null;renderFileButton();
}
docAction.onclick=()=>{
  if(window.sophiaBusy||!fileAttachment?.text)return;
  if(fileAttachment.summary){void saveDocumentSummary(fileAttachment);return;}
  if(question.value.trim()){statusText('Finish your question first.');return;}
  question.value='Summarize this document.';question.oninput();byId('chat-form').requestSubmit();
};
async function saveDocumentSummary(file){
  if(!file?.summary||window.sophiaBusy)return;
  busy(true);
  try{
    if(!await consent('Open apps','Save this summary as a new PDF in Downloads?','Save summary?')||file!==fileAttachment)return;
    const path=await native('save_summary_pdf',{text:file.summary,confirmed:true});
    file.offer=false;recordAction('Save summary PDF',path);turn('assistant','Saved your summary in '+path);
  }catch(e){turn('assistant',e.message||String(e));}finally{busy(false);}
}
let readingDocument=false;
async function takeFile(file){
  if(window.sophiaBusy||readingDocument){statusText('Please wait for the current request to finish.');return;}
  readingDocument=true;
  try{await readDroppedFile(file);}finally{readingDocument=false;}
}
window.addEventListener('submit',event=>{
  if(event.target!==byId('chat-form'))return;
  if(/^reset(?: sophie| sophia)?$/i.test(question.value.trim())){setFile(null);return;}
  if(readingDocument){
    event.preventDefault();event.stopImmediatePropagation();statusText('Still reading your file. Your question is ready to send when it finishes.');
  }
},true);
byId('agent-reset')?.addEventListener('click',()=>setFile(null));
async function readDroppedFile(file){
  const mime=file.type,ext=file.name.split('.').pop().toLowerCase();
  const pdf=mime==='application/pdf'||ext==='pdf',limit=pdf?128:20;
  if(!file.size||file.size>limit*1024*1024)throw Error('Choose a nonempty file up to '+limit+' MB.');
  setFile(null);
  const epoch=fileEpoch;openFrame('ask',false);
  let item={name:file.name,mime};
  if(pdf){
    const upload=crypto.randomUUID(),chunk=3*1024*1024;
    let extracted;
    for(let offset=0;offset<file.size;offset+=chunk){
      const complete=offset+chunk>=file.size;
      statusText(complete?'Reading PDF text locally…':'Loading PDF · '+Math.floor(100*offset/file.size)+'%');
      const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(Error('Could not read the PDF file.'));r.readAsDataURL(file.slice(offset,offset+chunk));});
      if(epoch!==fileEpoch)return;
      extracted=await native('extract_pdf_text',{data:String(data).split(',')[1],upload,offset,complete});
      if(epoch!==fileEpoch)return;
    }
    item={name:file.name,mime:'application/pdf',...extracted};
  }else if(/^image\/(jpeg|png|webp|gif)$/.test(mime)||['jpg','jpeg','png','webp','gif'].includes(ext)){
    item.mime='image/jpeg';item.data=await pictureForModel(file);
  }else if(ext==='docx'){item.text=await docxText(file);}
  else if(mime.startsWith('text/')||['txt','md','csv','json','log','js','py','rs','yaml','yml'].includes(ext)){item.text=await file.text();}
  else throw Error('Drop a PDF, DOCX, text file, PNG, JPEG, GIF or WebP.');
  if(item.text!==undefined&&!item.text.trim())throw Error('No readable text in this document.');
  if(epoch===fileEpoch){
    if(item.pages){
      item.pageText=item.text.split('\f');
      item.text=item.pageText.map((text,i)=>'[Page '+(i+1)+']\n'+text).join('\n\n');
    }
    clearScreen();setFile(item);
    statusText(item.truncated?'Loaded the first 8 MB of text only':item.empty?item.empty+' pages have no selectable text':item.text?'Ask about this document or tap Summarize. Remove it to resume tasks.':'Image attached');
  }
}
// Pictures are sent as a JPEG no larger than the model reads (2576px on the long edge) and well under
// the API's 5 MB limit: a phone photo is often bigger, and a file's name can disagree with its real type.
async function pictureForModel(file){
  let picture;try{picture=await createImageBitmap(file);}catch{throw Error('Could not read this picture. Try a PNG or JPEG.');}
  try{
    for(const [edge,quality] of [[2576,.9],[2048,.82],[1568,.75],[1024,.7]]){
      const scale=Math.min(1,edge/Math.max(picture.width,picture.height));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(picture.width*scale));canvas.height=Math.max(1,Math.round(picture.height*scale));
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(picture,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
      if(data&&data.length<=3800000)return data;
    }
  }finally{picture.close();}
  throw Error('This picture is too large to send.');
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
      if(v.getUint32(p+24,true)>16000000)throw Error('Word document too large.');
      let input=new Blob([bytes.slice(start,start+size)]).stream();if(v.getUint16(p+10,true)===8)input=input.pipeThrough(new DecompressionStream('deflate-raw'));
      const reader=input.getReader(),chunks=[];let n=0;for(;;){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>16000000){await reader.cancel();throw Error('Word document too large.');}chunks.push(part.value);}
      const xml=new DOMParser().parseFromString(await new Blob(chunks).text(),'application/xml');
      return Array.from(xml.getElementsByTagNameNS('*','p'),el=>el.textContent).join('\n');
    }
    p+=46+length+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  throw Error('Missing Word document text.');
}
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();pill.dataset.drag='';}});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)delete pill.dataset.drag;});
window.addEventListener('drop',e=>{e.preventDefault();delete pill.dataset.drag;if(e.dataTransfer.files[0])takeFile(e.dataTransfer.files[0]).catch(err=>statusText(err.message||String(err)));});
const originalCapture=attachments.onclick;attachments.onclick=async()=>{setFile(null);await originalCapture();};
let streamState;
function newReplyStream(id){
  const channel=new window.__TAURI__.core.Channel();
  const state=streamState={id,node:null,text:'',frame:0,done:false};
  channel.onmessage=part=>{if(id!==sequence||state!==streamState||state.done)return;
    if(!streamState.node){turn('assistant','');streamState.node=byId('transcript').lastChild;}
    state.text+=part;
    if(!state.frame)state.frame=requestAnimationFrame(()=>{
      state.frame=0;
      if(state!==streamState||state.done||id!==sequence)return;
      renderSophieReply(state.node,state.text);
      const transcript=byId('transcript');transcript.scrollTop=transcript.scrollHeight;
    });
  };return channel;
}
function finishReplyStream(id,answer){if(streamState?.id!==id||!streamState.node)return false;streamState.done=true;renderSophieReply(streamState.node,answer);rememberMessage('assistant',answer);return true;}
const aliases={youtube:'https://www.youtube.com',github:'https://github.com',google:'https://www.google.com'};
byId('chat-form').addEventListener('submit',async e=>{
  const raw=question.value.trim();
  if(!/^remind me\b/i.test(raw)||window.sophiaBusy||fileAttachment||screenImage)return;
  const item=parseReminder(raw);
  // Any other wording is for the AI, which can set reminders too, except while it reads a document or the screen.
  if(!item&&selectedAI().request.model&&!conversationPdf&&!window.sophiaScreenShare?.active())return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
  try{if(!item){turn('assistant','Try “remind me tomorrow at 9 am to call Sam”, or use Dated reminders in the control panel.');return;}addReminder(item.at,item.text);turn('assistant','Reminder set for '+new Date(item.at).toLocaleString('en-GB')+'.');
  }catch(err){turn('assistant',String(err.message||err));}finally{busy(false);statusText(providerName());}
},true);



// The browser Moon uses for websites and web music: Opera GX, Chrome, Edge, Brave or the Windows default
// (Settings → Desktop agent). Rust opens, browses and reads pages in it; globalThis.moonBrowser
// ({name, process}) tells the rest of the page which one, so its windows are recognised. Opera GX until set.
window.moonBrowser={name:'Opera GX',process:'opera'};
(()=>{
  const choice=document.createElement('select');choice.id='agent-browser';
  for(const [value,label] of [['Opera GX','Opera GX'],['Chrome','Chrome'],['Edge','Edge'],['Brave','Brave'],['default','Windows default']])choice.add(new Option(label,value));
  const row=document.createElement('label');row.append('Browser for websites and music ',choice);
  byId('agent-dry')?.closest('label')?.after(row);
  const apply=async()=>{
    localStorage.setItem('agent-browser',choice.value);
    if(!native)return;
    try{const [name,process]=await native('set_browser',{choice:choice.value});window.moonBrowser={name,process};}
    catch(error){console.error(error);}
  };
  choice.value=localStorage.getItem('agent-browser')||'Opera GX';
  if(!choice.value)choice.value='Opera GX';
  choice.onchange=apply;apply();
})();

// Settings → Controls: a keybind that mutes and unmutes the microphone from anywhere in Windows.
// Click the button, then press one key or a combination (Ctrl, Alt, Shift or Win with a key).
// Esc cancels; Backspace or Delete clears it. Rust holds the hotkey and calls moonMicHotkey().
window.moonMicHotkey=()=>micButton.click();
(()=>{
  const keyName=event=>{
    const named={32:'Space',19:'Pause',20:'Caps Lock',33:'Page Up',34:'Page Down',35:'End',36:'Home',37:'Left',38:'Up',39:'Right',40:'Down',45:'Insert',145:'Scroll Lock'};
    if(named[event.keyCode])return named[event.keyCode];
    if(/^F\d{1,2}$/.test(event.key))return event.key;
    if(/^Numpad/.test(event.code))return 'Num '+event.code.slice(6);
    return event.key.length===1?event.key.toUpperCase():event.key;
  };
  const label=bind=>bind?[bind.mods&2&&'Ctrl',bind.mods&1&&'Alt',bind.mods&4&&'Shift',bind.mods&8&&'Win',bind.name].filter(Boolean).join(' + '):'Not set';
  const heading=document.createElement('h2');heading.textContent='Controls';
  const button=document.createElement('button');button.id='mic-keybind';button.type='button';
  const row=document.createElement('label');row.append('Mute or unmute microphone ',button);
  const note=document.createElement('small');note.id='mic-keybind-note';note.setAttribute('aria-live','polite');
  const voice=[...document.querySelectorAll('#settings-frames h2')].find(h=>/^Voice/.test(h.textContent));
  if(voice)voice.before(heading,row,note);else byId('settings-frames')?.append(heading,row,note);
  let saved=null;try{saved=JSON.parse(localStorage.getItem('mic-keybind')||'null');}catch{}
  const apply=async(bind,quiet=false)=>{
    note.textContent='';
    if(native)try{await native('set_mic_hotkey',{modifiers:bind?.mods||0,key:bind?.key||0});}
    catch(error){note.textContent=String(error?.message||error);button.textContent=label(saved);return false;}
    saved=bind;
    if(bind)localStorage.setItem('mic-keybind',JSON.stringify(bind));else localStorage.removeItem('mic-keybind');
    button.textContent=label(bind);
    if(!quiet)note.textContent=bind?'Press '+label(bind)+' anywhere to mute or unmute.':'Keybind cleared.';
    return true;
  };
  let listening=false;
  button.onclick=()=>{
    if(listening)return;
    listening=true;button.textContent='Press a key…';button.setAttribute('aria-pressed','true');
    note.textContent='Esc cancels. Backspace clears.';
    const stop=()=>{listening=false;button.removeAttribute('aria-pressed');removeEventListener('keydown',take,true);button.removeEventListener('blur',cancel);};
    const cancel=()=>{stop();button.textContent=label(saved);note.textContent='';};
    const take=event=>{
      event.preventDefault();event.stopPropagation();
      if([16,17,18,91,92].includes(event.keyCode))return; // wait for the key that goes with the modifiers
      const mods=(event.altKey?1:0)|(event.ctrlKey?2:0)|(event.shiftKey?4:0)|(event.metaKey?8:0);
      if(event.key==='Escape'&&!mods){cancel();return;}
      stop();
      if((event.key==='Backspace'||event.key==='Delete')&&!mods){apply(null);return;}
      apply({mods,key:event.keyCode,name:keyName(event)});
    };
    addEventListener('keydown',take,true);button.addEventListener('blur',cancel);
  };
  button.textContent=label(saved);
  if(saved)apply(saved,true);
})();

// Settings → Controls → App groups: one group per line, "name: item, item, item". Items are app
// names, websites or folders. "open my <name>" and "close my <name>" use them (see context.js).
(()=>{
  const box=document.createElement('textarea');box.id='app-groups';box.rows=4;box.maxLength=4000;box.spellcheck=false;
  box.placeholder='work: Discord, Notion, github.com, C:\\Users\\you\\Projects\ngaming: Steam, Discord, twitch.tv';
  const row=document.createElement('label');row.append('App groups · one per line, then say “open my work” or “close my work”',box);
  const note=document.createElement('small');note.id='app-groups-note';note.setAttribute('aria-live','polite');
  const anchor=byId('mic-keybind-note');
  if(anchor)anchor.after(row,note);else byId('settings-frames')?.append(row,note);
  const show=()=>{box.value=Object.entries(appGroups()).map(([name,items])=>name+': '+items.join(', ')).join('\n');};
  box.onchange=()=>{
    const groups={},problems=[];
    for(const [n,line] of box.value.split('\n').entries()){
      if(!line.trim())continue;
      const at=line.indexOf(':');
      const name=at>0?line.slice(0,at).trim():'',items=at>0?line.slice(at+1).split(',').map(item=>item.trim()).filter(Boolean):[];
      if(!name||name.length>40||!items.length){problems.push('Line '+(n+1)+' needs a name, a colon and at least one app.');continue;}
      if(items.some(item=>item.length>260||/[\u0000-\u001f]/.test(item))){problems.push('Line '+(n+1)+' has an item that is too long.');continue;}
      groups[name]=[...new Set(items)].slice(0,12);
    }
    if(Object.keys(groups).length>20)problems.push('Keep it to 20 groups.');
    if(problems.length){note.textContent=problems.join(' ');return;}
    localStorage.setItem('app-groups',JSON.stringify(groups));
    note.textContent=Object.keys(groups).length?'Saved '+Object.keys(groups).join(', ')+'.':'No app groups.';
  };
  addEventListener('app-groups-changed',show);
  // context.js, which reads the groups, loads after this file.
  if(document.readyState==='complete')show();else addEventListener('load',show,{once:true});
})();
