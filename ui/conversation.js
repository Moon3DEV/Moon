'use strict';
if(/^(sophia|moon)$/i.test(localStorage.getItem('assistant-display')||''))localStorage.removeItem('assistant-display');
function assistantName(){return localStorage.getItem('assistant-display')||ASSISTANT_NAME;}
const nickname=byId('display-name'),motion=byId('movement'),inputDevice=byId('input-device');
const preference=byId('remember-fact');
function applyIdentity(){
  const name=assistantName();
  for(const label of document.querySelectorAll('.moon-greeting-name'))label.textContent=name;
  byId('compact-name').textContent=name;
  for(const home of document.querySelectorAll('.onde-nav > button:first-child')){
    home.title=name;
    home.setAttribute('aria-label',name);
  }
  question.placeholder='Message '+name+'…';question.setAttribute('aria-label',question.placeholder);
  byId('quit').textContent='Quit '+name;nickname.value=name;
  pill.setAttribute('aria-label',name+' desktop companion');
}
window.addEventListener('sophia-preferences-changed',e=>{
  if(!e.detail?.key||e.detail.key==='assistant-display'){nickname.value=assistantName();applyIdentity();}
  if(!e.detail?.key||e.detail.key==='island-movement')motion.value=localStorage.getItem('island-movement')||'horizontal';
});
nickname.onchange=()=>{localStorage.setItem('assistant-display',nickname.value.trim()||ASSISTANT_NAME);applyIdentity();};
preference.value=localStorage.getItem('assistant-memory')||'';
preference.onchange=()=>localStorage.setItem('assistant-memory',preference.value.trim());
motion.value=localStorage.getItem('island-movement')||'horizontal';
motion.onchange=()=>localStorage.setItem('island-movement',motion.value);segmented(motion);
byId('center-island').onclick=()=>native('center_island').catch(e=>statusText(String(e)));
applyIdentity();
async function loadInputs(){
  try{const {devices}=await native('microphones');inputDevice.replaceChildren(new Option('Windows default input','-1'));
    devices.forEach((name,i)=>inputDevice.add(new Option(name,String(i))));
    inputDevice.value=String(devices.indexOf(localStorage.getItem('mic-name')));
  }catch{inputDevice.value='-1';}
}
dropdown(inputDevice);inputDevice.onchange=()=>{localStorage.setItem('mic-name',inputDevice.selectedOptions[0].text);if(listening)stopListening();};
dialog.addEventListener('toggle',()=>{if(dialog.open)loadInputs();});loadInputs();

let listening=false,microphoneReady=false,listenEpoch=0,starting=false;
const delayVoice=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const meterBars=[...byId('voice-meter').children];
let meterHistory=[0,0,0,0,0];
function updateMeter(level){
  meterHistory=[...meterHistory.slice(1),Math.max(0,Math.min(12,Number(level)||0))];
  if(!level)meterHistory.fill(0);
  document.getElementById('sophia-core')?.style.setProperty('--voice-energy',String(Math.max(0,Math.min(12,Number(level)||0))/12));
  window.moonSurface?.setLevel(Math.max(...meterHistory) / 12);
  meterBars.forEach((bar,i)=>bar.style.setProperty('--level',String((3+meterHistory[i]*1.1)/18)));
}
function indicate(on){
  updateMeter(0);
  microphoneReady=false;
  listening=on;pill.toggleAttribute('data-listening',on);
  if(pill.hasAttribute('data-preview'))byId('preview-title').textContent=on?'Listening…':'Ready';
  byId('personality').textContent=on?'Listening…':window.moonPersonality.introduction;
  window.setSophiaCoreState?.(on?'listening':'idle',on?'Listening · speak naturally':'Ready when you are');
  micButton.setAttribute('aria-pressed',String(on));micButton.title=on?'Stop listening':'Start hands-free conversation';
  micButton.setAttribute('aria-label',micButton.title);
}
async function stopListening(){
  ++listenEpoch;indicate(false);await native('mic_control',{action:'stop'});statusText('Microphone off');
}
function normalizeVoice(text){
  // Keep the question mark or “please” at the end of a dictated message.
  const spoken=text.trim().replace(/^(?:hey[, ]+)?(?:moon|sophia|sophie)[, ]+/i,'').replace(/^please\s+/i,'');
  if(dictatedMessage(requestLead(spoken))?.discord||draftCorrection.test(spoken))return spoken;
  return text.trim().replace(/[.!?]+$/,'').replace(/^(?:hey[, ]+)?(?:moon|sophia|sophie)[, ]+/i,'').replace(/^please\s+/i,'').replace(/\s+please[.!?]?$/i,'')
    .replace(/^(open|launch) (?:your to|you too|you to) (?=(?:and then |then |and )?play\s)/i,'$1 YouTube ').replace(/\bnote pad\b/ig,'Notepad').replace(/\byou tube\b/ig,'YouTube').replace(/\bspot if i\b/ig,'Spotify');
}
async function previewSpokenRequest(words,epoch){
  openFrame('ask',false);question.value=words;question.oninput();
  statusText('Heard: '+words+' · acting in 1 second');
  await delayVoice(1000);
  if(epoch!==listenEpoch||!listening)return false;
  if(question.value.trim()!==words){statusText('Transcript edited. Press Send when ready.');return false;}
  statusText('');return true;
}
async function speechPacket(packet,epoch){
  if(epoch!==listenEpoch||!listening)return;
  if('level' in packet){updateMeter(packet.level);return;}
  if(packet.ended){++listenEpoch;indicate(false);statusText('Microphone disconnected. Check the selected Windows input.');return;}
  if(packet.ready){
    microphoneReady=true;byId('personality').textContent='Listening…';
    byId('speech-engine-status').textContent='Using '+(packet.engine||'Windows speech recognition')+' locally';
    statusText('');
    // Listening never replaces the composer or changes the current panel.
    window.moonSurface?.setLevel(0);
    return;
  }
  if(packet.unclear){
    if(pill.dataset.preview==='voice')mode('open');
    statusText('That was unclear. Say it once more.');
    return;
  }
  if('partial' in packet){statusText(packet.partial||'Listening…');return;}
  if(!packet.text)return;
  try{
    const words=normalizeVoice(packet.text);
    if(/^(stop listening|microphone off|mute microphone)$/i.test(words)){await stopListening();return;}
    if(/^stop watching(?: my screen)?$/i.test(words)){endWatch('Screen watching stopped.');return;}
    if(/^(?:stop|cancel) (?:what you['’]?re doing|what you are doing|the task|the current task)$/i.test(requestBody(words))){
      stopCurrentActivity();return;
    }
    if(!words){statusText('Listening…');return;}
    if(window.sophiaBusy||dialog.open||confirmBox.open||question.value.trim()||fileAttachment||screenImage){
      statusText('Finish the current draft or dialog to send by voice.');return;
    }
    if(!await previewSpokenRequest(words,epoch))return;
    const command=requestBody(words);
    if(timerCommand(command)){question.value='';question.oninput();return;}
    byId('chat-form').requestSubmit();
    await delayVoice(50);
    while(epoch===listenEpoch&&window.sophiaBusy)await delayVoice(120);
  }finally{
    if(epoch===listenEpoch&&listening){await delayVoice(100);if(epoch===listenEpoch&&listening)await native('mic_control',{action:'resume'}).catch(()=>{indicate(false);statusText('Microphone could not resume. Reconnect your input and try again.');});}
  }
}
micButton.onclick=async()=>{
  if(listening){await stopListening();return;}
  if(starting||window.sophiaBusy)return;starting=true;
  const requested=listenEpoch;
  try{
    if(!await consent('Microphone')||requested!==listenEpoch)return;
    const epoch=++listenEpoch;indicate(true);peek=false;byId('personality').textContent='Starting microphone…';statusText('Opening microphone…');
    const updates=new window.__TAURI__.core.Channel();updates.onmessage=p=>speechPacket(p,epoch).catch(e=>statusText(String(e)));
    await native('listen',{device:inputDevice.value===''?-1:Number(inputDevice.value),confirmed:true,updates});
  }catch(e){indicate(false);statusText(String(e));}finally{starting=false;}
};
window.addEventListener('sophia-stop',()=>{++listenEpoch;indicate(false);});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&listening){void stopListening();}},true);

const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,fifteen:15,twenty:20,thirty:30,sixty:60};
byId('chat-form').addEventListener('submit',e=>{
  const words=question.value.trim();
  const match=/^(?:set |start )?(?:a |the )?(?:timer (?:for )?)?(\d+|[a-z]+)[ -](seconds?|secs?|minutes?|mins?|hours?|hrs?)(?: timer)?[.!]?$/i.exec(words);
  const count=match&&(Number(match[1])||numbers[match[1].toLowerCase()]);
  const attach=/^(attach screen|capture screen|look at my screen)$/i.test(words);
  if(!attach&&!(count>0&&count<=9999))return;
  if(window.sophiaBusy)return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();
  if(attach){attachments.onclick();return;}
  changeTimer('start',count*1000*(match[2][0].toLowerCase()==='h'?3600:match[2][0].toLowerCase()==='m'?60:1));openFrame('timer',false);
},true);
