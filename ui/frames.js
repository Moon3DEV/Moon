'use strict';
const frameNames=['Calculator','Music','Timer','Notes','Chess'];
const musicSetting=byId('music-mode'),help=byId('music-help');
let timerReturnToChat=false,timerReturnTicket=0;
function timerLengthLabel(milliseconds){
  let seconds=Math.max(1,Math.round(milliseconds/1000));
  const parts=[];
  for(const [size,label] of [[3600,'hour'],[60,'minute'],[1,'second']]){
    const count=Math.floor(seconds/size);seconds%=size;
    if(count)parts.push(count+' '+label+(count===1?'':'s'));
  }
  return parts.join(' and ');
}
window.addEventListener('sophie-timer-started',event=>{
  timerReturnToChat=selected==='ask';
  if(!timerReturnToChat)return;
  const ticket=++timerReturnTicket;
  queueMicrotask(()=>{if(ticket===timerReturnTicket)timerReturnToChat=false;});
  if(!window.sophiaBusy)turn('assistant','Timer set for '+timerLengthLabel(Number(event.detail?.duration)||0)+'.');
});
function openFrame(name,focus=true){
  if(name==='timer'&&!focus&&timerReturnToChat){timerReturnToChat=false;return;}
  for(const d of document.querySelectorAll('dialog[open]'))d.close('cancel');
  delete pill.dataset.autoMusic;mode('open');selectTab(name,false,true);if(name==='music'&&focus)approveManualMusic();
  if(focus){const field={ask:'question',calculator:'expression',notes:'note',music:'back-frame'}[name];if(field)byId(field).focus();}
}
function frameRequest(words){
  const key=words.toLowerCase().replace(/[.,!?]/g,'').trim().replace(/^(?:moon\s+)?(?:please\s+)?(?:(?:open|show|bring up)\s+(?:me\s+)?(?:the\s+)?)?/,'').replace(/\s+please$/,'').trim();
  if(!frameNames.some(n=>n.toLowerCase()===key))return false;
  openFrame(key);return true;
}
byId('chat-form').addEventListener('submit',e=>{
  if(!window.sophiaBusy&&frameRequest(byId('question').value)){e.preventDefault();e.stopImmediatePropagation();byId('question').value='';}
},true);
for(const name of [...frameNames,'Type']){const b=document.createElement('button');b.textContent=name;b.onclick=()=>openFrame(name==='Type'?'ask':name.toLowerCase());byId('frame-links').append(b);}
// Keep optional tools in configuration. The conversation itself is just text.
const attachments=byId('capture'),captureScreen=attachments.onclick;attachments.textContent='Attach screen';attachments.onclick=async()=>{dialog.close();openFrame('ask');await captureScreen()};
byId('settings-frames').append(attachments);
const quit=byId('quit');quit.textContent='Quit '+ASSISTANT_NAME;byId('quit-slot').append(quit);
function updateOverlay(){if(dialog.open||confirmBox.open)pill.dataset.overlay=dialog.open?'settings':'confirm';else delete pill.dataset.overlay;}
new MutationObserver(()=>{updateOverlay();followAnimation();}).observe(dialog,{attributes:true,attributeFilter:['open']});
dialog.addEventListener('close',updateOverlay);confirmBox.addEventListener('close',updateOverlay);
new MutationObserver(() => {
  const hasContent = !!document.querySelector('#transcript > :not(#greeting)');
  pill.toggleAttribute('data-conversation', hasContent);
  // A choice list can arrive without a preceding text message.
  if (hasContent && pill.hasAttribute('data-preview')) mode('open');
}).observe(byId('transcript'), {childList:true});
new MutationObserver(()=>{pill.toggleAttribute('data-feedback',!!byId('status').textContent&& !['Local Ollama','Claude API','On-device basics'].includes(byId('status').textContent));}).observe(byId('status'),{childList:true,subtree:true});
let pendingTrack=false,lastTrack='',watching=false,autoClose=0,monitorEpoch=0,nextRetry=0,monitorQueue=Promise.resolve();
function pinMusic(){clearTimeout(autoClose);autoClose=0;}
pill.addEventListener('pointerdown',pinMusic);pill.addEventListener('keydown',pinMusic);

const musicCard = player.closest('.track');
const musicTitle = player.querySelector('h1');
const musicSubtitle = player.querySelector('p');
const musicTitleText = document.createElement('span');
musicTitleText.textContent = musicTitle.textContent;
musicTitle.replaceChildren(musicTitleText);
const measureMusicTitle = new ResizeObserver(() => {
  const width = musicTitle.clientWidth;
  if (!width) return;
  const overflow = Math.ceil(musicTitleText.getBoundingClientRect().width - width);
  musicTitle.toggleAttribute('data-overflow', overflow > 1);
  if (overflow > 1) {
    musicTitle.tabIndex = 0;
    const travel = overflow + 14;
    musicTitle.style.setProperty('--title-travel', `-${travel}px`);
    musicTitle.style.setProperty('--title-duration', `${Math.max(4, travel / 23)}s`);
  } else {
    musicTitle.removeAttribute('tabindex');
  }
});
measureMusicTitle.observe(musicTitle);
measureMusicTitle.observe(musicTitleText);

function renderPlayerTime(){
  updatePlaybackTime(window.currentTrack,window.trackUpdated,byId('song-progress'),byId('elapsed'),byId('total'));
}
setInterval(() => {
  if (selected === 'music' && pill.dataset.mode === 'open' && !document.hidden) renderPlayerTime();
}, 500);
let remoteMusic=false, musicApproved=false;
const playerChannel=new BroadcastChannel('sophie-player');
function publishTrack(){playerChannel.postMessage({track:window.currentTrack||null,sampledAt:window.trackUpdated});}
playerChannel.onmessage=async({data})=>{
  if(data==='ready' && remoteMusic)publishTrack();
  else if(remoteMusic && ['previous','next','toggle'].includes(data)){
    const feedback=await media(data,true);
    if(feedback)playerChannel.postMessage({feedback});
  }
};
window.addEventListener('player-closed',()=>{remoteMusic=false;void restartMusic();});
function showTrack(track){
  if(buddyVisible)localStorage.setItem("buddy-playing",String(!!track?.playing));
  window.sophieFace?.set({music:track?.playing});
  window.currentTrack=track;window.trackUpdated=Number.isFinite(track?.sampledAt)?track.sampledAt:Date.now();
  window.musicView?.(track,window.trackUpdated);
  if(remoteMusic)publishTrack();
  const key=track?.playing?JSON.stringify([track.source,track.title,track.artist]):'';
  const changed=key!==lastTrack;lastTrack=key;
  const title = track?.title || (track?.error ? 'Player unavailable' : track?.playing ? 'Playing' : 'No track playing');
  const subtitle = track?.error || track?.artist || (track?.title ? 'Windows media' : 'Waiting for playback');
  if (musicTitleText.textContent !== title) musicTitle.title = musicTitleText.textContent = title;
  if (musicSubtitle.textContent !== subtitle) musicSubtitle.title = musicSubtitle.textContent = subtitle;
  musicCard.toggleAttribute('data-timeline', Number.isFinite(track?.duration) && track.duration > 0);
  const playLabel = track?.playing ? 'Pause' : 'Play';
  if (transport[2].getAttribute('aria-label') !== playLabel) {
    transport[2].innerHTML = icon(track?.playing ? 'pause' : 'play');
    transport[2].setAttribute('aria-label', playLabel);
  }
  ['previous','toggle','next'].forEach((key, index) => {
    const button = transport[index + 1], disabled = !track?.[key];
    if (button.disabled !== disabled) button.disabled = disabled;
  });
  byId('music-shortcut').hidden=!track?.playing;
  renderPlayerTime();
  if(!key && pill.hasAttribute('data-auto-music') && selected==='music' && !dialog.open){delete pill.dataset.autoMusic;mode('idle');}
  if(!key){pendingTrack=false;return;}
  if(changed)pendingTrack=true;if(!pendingTrack)return;
  const visible=pill.dataset.mode==='open'&&selected==='music';
  if(visible && !dialog.open){pendingTrack=false;animateFrame(player);}
  if(remoteMusic||musicSetting.value!=='auto'||window.sophiaBusy||dialog.open||confirmBox.open)return;
  if(pill.dataset.mode==='idle'){pendingTrack=false;}
}
async function approveManualMusic(){
  if(musicApproved)return;
  const permissions=await native('controls');
  if(permissions.level!=='Guarded'||!permissions.enabled.includes('Media')||selected!=='music')return;
  mediaIntent='read playback and update the music frame';
  if(await consent('Media')){musicApproved=true;restartMusic();}
}
function restartMusic(){
  const epoch=++monitorEpoch;
  monitorQueue=monitorQueue.catch(()=>{}).then(async()=>{
    if(epoch!==monitorEpoch)return;
    watching=false;
    await native('monitor_music',{on:false,confirmed:false,updates:new window.__TAURI__.core.Channel()});
    const p=await native('controls');
    if(epoch!==monitorEpoch)return;
    if(p.level==='Lockdown'||!p.enabled.includes('Media')){showTrack(null);help.textContent='Enable Media under Permissions for live playback.';return;}
    const wanted=remoteMusic||buddyVisible||musicSetting.value==='auto'||(selected==='music'&&pill.dataset.mode==='open');
    if(!wanted){showTrack(null);help.textContent='Updates while the Music frame is open.';return;}
    if(p.level==='Guarded' && !musicApproved){
      showTrack(null);
      help.textContent='Select Automatic to approve playback detection, or choose Trusted in Permissions.';return;
    }
    const channel=new window.__TAURI__.core.Channel();
    channel.onmessage=t=>{
      if(epoch!==monitorEpoch)return;
      if(t?.error){help.textContent=t.error;nextRetry=Date.now()+30000;}
      else nextRetry=0;
      showTrack(t);
    };
    await native('monitor_music',{on:true,confirmed:true,updates:channel});
    watching=true;help.textContent=musicSetting.value==='auto'?'Shows the current track in the island. Hover to open the player.':'Updates while the Music frame is open.';
  }).catch(e=>{if(epoch===monitorEpoch){showTrack({error:String(e)});help.textContent=String(e);}});
  return monitorQueue;
}
musicSetting.value=localStorage.getItem('music-frame')==='manual'?'manual':'auto';
musicSetting.onchange=async()=>{
  if(musicSetting.value==='auto' && (await native('controls')).level==='Guarded'){
    mediaIntent='watch playback for this session';
    try{if(!await consent('Media'))throw Error('Detection cancelled');musicApproved=true;}
    catch(e){musicSetting.value='manual';}
  }
  localStorage.setItem('music-frame',musicSetting.value);restartMusic();
};
window.sophieFace?.set({mood:'idle',music:false});
window.addEventListener('DOMContentLoaded',restartMusic);
window.addEventListener('sophia-stop',()=>{monitorEpoch++;watching=false;musicApproved=false;showTrack(null);});
let manualVisible=false;
new MutationObserver(()=>{
  const visible=pill.dataset.mode==='open'&&selected==='music';
  if(visible!==manualVisible && musicSetting.value==='manual')restartMusic();
  manualVisible=visible;
}).observe(pill,{attributes:true,attributeFilter:['data-page','data-mode']});
setInterval(async()=>{if(watching && Date.now()>=nextRetry && !(await native('now_playing')).active)restartMusic();},5000);

const sectionButtons = [...document.querySelectorAll('[data-section]')];
for (const button of sectionButtons) {
  button.onclick = () => {
    if(button.getAttribute('aria-pressed')==='true')return;
    for (const option of sectionButtons) {
      const active = option === button;
      option.setAttribute('aria-pressed', String(active));
      byId('settings-' + option.dataset.section).hidden = !active;
    }
    dialog.querySelector('.settings-body').scrollTop = 0;
    animateFrame(byId('settings-' + button.dataset.section));
  };
}


