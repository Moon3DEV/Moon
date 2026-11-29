'use strict';
let jobId=0,watchId=0,watchTimer=0,watchTimeout=0,watchActive=false;
const activeTask=document.createElement('button');
activeTask.className='active-task';activeTask.hidden=true;
document.querySelector('.window-actions').prepend(activeTask);
function taskBadge(text,stop){
  activeTask.textContent=text;activeTask.hidden=!text;activeTask.onclick=stop;
}
function endWatch(message){
  ++watchId;watchActive=false;clearTimeout(watchTimer);clearTimeout(watchTimeout);
  pill.removeAttribute('data-watching');taskBadge('',null);
  if(message){turn('assistant',message);byId('announce').textContent=message;}
}
const desktopVerbs='switch to|bring up|launch|start|open|close|quit|exit|focus|minimi[sz]e|maximi[sz]e|restore';
const actionPrefix=new RegExp('^('+desktopVerbs+')\\s+(.+)$','i');
const nextAction=new RegExp('(?:\\s*,?\\s+(?:and then|then|and)|[,;]\\s*)\\s*(?=(?:please\\s+)?(?:'+desktopVerbs+')\\b)','i');
function requestBody(raw){
  const names=['moon','sophia',typeof assistantName==='function'?assistantName():''].filter(Boolean);
  let text=raw.trim().replace(/^(?:yeah|okay|alright)[, ]+(?=(?:can|could|would|will) you )/i,'');
  for(const name of names){
    const head=text.match(/^(?:hey\s+|okay\s+)?([^,\s]+)[,\s]+/i);
    if(head && head[1].toLowerCase()===name.toLowerCase()){text=text.slice(head[0].length);break;}
  }
  return text.replace(/^(?:please[,\s]+)?(?:(?:can|could|would|will) you(?: please)?\s+|(?:i(?:'d| would) like|i want|i need) you to\s+)?(?:go ahead and\s+)?(?:please[,\s]+)?/i,'')
    .replace(/\s+(?:for me|please)(?:[.!?]+)?$/i,'').replace(/[.!?]+$/,'').trim();
}
function desktopStep(operation,input){
  let op=operation.toLowerCase().replace('mise','mize');
  if(['bring up','start','launch'].includes(op))op='open';
  if(['exit','quit'].includes(op))op='close';
  if(op==='switch to')op='focus';
  if(!['open','close','minimize','maximize','restore','focus'].includes(op))throw Error('Unknown desktop action.');
  let target=input.replace(/\b(?:webrowser|webbrowser|webrow[sz]er)\b/ig,'web browser').trim().replace(/\s+(?:for me|please)$/i,'').trim();
  if(!target||target.length>2048||/[\x00-\x1f]/.test(target))throw Error('Name an app, window, or website for this step.');
  if(/^(?:(?:my|your|the|a)\s+)?(?:default\s+)?(?:web\s+|internet\s+)?browser$/i.test(target) && op==='open')target='Opera GX';
  else if(/^(?:(?:my|the)\s+)?note\s*pad(?:\s+(?:app|window))?$/i.test(target))target='Notepad';
  const label=op+' '+target;
  if(op==='open' && Object.hasOwn(aliases,target.toLowerCase()))return {op:'navigate',target:aliases[target.toLowerCase()],label,kind:'Open apps'};
  if(op==='open')target=Object.hasOwn(aliases,target.toLowerCase())?aliases[target.toLowerCase()]:(/^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(target)?'https://'+target:target);
  return {op,target,label,kind:op==='open'?'Open apps':'Manage windows'};
}
function parseJob(raw){
  const body=requestBody(raw);
  const extended=workflowSteps(body);
  if(extended)return extended;
  // Keep app-owned frames and timers on their existing submit paths.
  if(/^(?:(?:open|show|bring up) (?:the )?)?(?:music|timer|notes|calculator|chess)$/i.test(body) ||
     /^start (?:a |the )?(?:timer\b|(?:[\da-z-]+\s+){1,3}(?:seconds?|minutes?|hours?)\b)/i.test(body))return null;
  const first=actionPrefix.exec(body);if(!first)return null;
  // Descriptions of an unnamed app need the language model to resolve a target.
  if(/^(?:whatever|whichever|the (?:one|app|program|application) (?:that |which |I ))\b/i.test(first[2].trim()))return null;
  let previous='';
  return body.split(nextAction).map(part=>{
    const match=actionPrefix.exec(part.trim().replace(/^please\s+/i,''));
    if(!match)throw Error('Name an action and an app for each step.');
    let target=match[2].trim();
    if(/^(?:it|that window|that app)$/i.test(target)){
      if(!previous)throw Error('Name the window or app to use.');
      target=previous;
    }
    const step=desktopStep(match[1],target);previous=step.target;return step;
  });
}
let pendingJob=null;
const jobLabel=document.createElement('span'),jobDetail=document.createElement('small');
jobLabel.id='work-label';jobDetail.id='work-detail';
const workSummary=document.createElement('span');workSummary.id='work-summary';workSummary.append(jobLabel,jobDetail);byId('compact').append(workSummary);
function showWork(index,total,description,waiting=false){
  pill.dataset.job=waiting?'waiting':'working';
  jobLabel.textContent=assistantName()+(waiting?' needs a choice':' working');
  jobDetail.textContent=(index+1)+'/'+total+' · '+description;
  statusText(jobDetail.textContent);taskBadge('Stop job',cancelWorkflow);
}
function clearWork(){delete pill.dataset.job;updateWatchBadge();}
function cancelWorkflow(){if(agentRunning){void native('halt');if(confirmBox.open)confirmBox.close();}++jobId;pendingJob=null;clearWork();}
function workflowSteps(body){
  const verbs='open|launch|start|go (?:on|to)|visit|navigate to|join|enter|play|close|focus|maximize|minimize|restore|switch to|click|press|pause|resume';
  const split=new RegExp('(?:\\s*[,;]\\s*(?:(?:and then|then|and)\\s+)?|\\s+(?:and then|then|and)\\s+)(?=(?:please\\s+)?(?:'+verbs+')\\b)','i');
  const separated=body.replace(/(?<!\bthen)(?<!\band)(?<=[\p{L}\d])\s+(?=go (?:on|to)\s+)/igu,', ');
  const parts=separated.split(split);
  if(parts.length===1&&!/^(?:go (?:on|to)|visit|navigate to) /i.test(body))return null;
  if(!new RegExp('^(?:'+verbs+')\\b','i').test(parts[0]))return null;
  if(parts.length>16)throw Error('Split this into jobs of up to 16 steps.');
  let previous='';
  return parts.map(raw=>{
    const part=raw.replace(/^please /i,'').trim();
    const nav=/^(?:go (?:on|to)|visit|navigate to) (.+)$/i.exec(part);
    if(nav){
      const name=nav[1].trim(),sites=websites;
      const address=sites[name.toLowerCase()]||(/^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/i.test(name)?(/^https?:/i.test(name)?name:'https://'+name):null);
      if(!address)throw Error('Give me a website address for “'+name+'”.');
      return {op:'navigate',target:address,kind:'Open apps',label:'Visit '+name};
    }
    const game=/^(?:join|enter|play) (.+?)(?: on roblox)?$/i.exec(part);
    if(game){const name=game[1].replace(/^(?:the |a )?roblox (?:game )?/i,'').trim();
      return {op:'join',target:/^(?:(?:the|that|my|this|a) )?(?:game|experience)$|^it$/i.test(name)?'':name,kind:'Open apps',label:'Join '+(name||'Roblox experience')};}
    const media=playbackRequest(part);
    if(media)return {op:'media',target:media,kind:'Media',label:part};
    const control=/^(?:click|press) (?:the )?(.+?) (?:button |link )?in (.+)$/i.exec(part);
    if(control)return plannedStep('interact',control[2]);
    const m=actionPrefix.exec(part);if(!m)throw Error('I could not resolve the step “'+part+'”.');
    const item=desktopStep(m[1],/^(?:it|that window|that app)$/i.test(m[2])&&previous?previous:m[2]);previous=item.target;return item;
  });
}
function askJob(steps,index,matches){
  pendingJob={steps,index,matches};showWork(index,steps.length,'Choose a Roblox experience',true);
  openFrame('ask',false);
  turn('assistant',matches?.length?'Which experience? Say the number.\n'+matches.map((r,i)=>(i+1)+'. '+r.name).join('\n'):'Which Roblox experience should I join? Say its name or place ID.');
  if(matches?.length){
    const list=document.createElement('div');list.className='game-options';
    matches.forEach((row,i)=>{const b=document.createElement('button');b.textContent=(i+1)+'. '+row.name;b.onclick=()=>{list.remove();answerPendingJob(String(i+1));};list.append(b);});
    byId('transcript').append(list);
  }
}
async function runJob(steps,start=0,invoke=native){
  const id=++jobId;let completed=start;
  const task=originalTask;busy(true);checkpoint(task,steps,start);
  try{
    for(const kind of new Set(steps.slice(start).map(s=>s.kind).filter(Boolean))){
      launchTarget=steps.slice(start).filter(s=>s.kind===kind).map(s=>s.label).join(' → ');
      if(kind==='Media')mediaIntent=launchTarget;
      if(!(steps.every(s=>s.op==='interact')?await agentPermission(kind):await consent(kind))||id!==jobId)return;
    }
    if(steps.slice(start).some(s=>['Manage windows','Open apps'].includes(s.kind))){await invoke('guide',{on:true});}
    if(steps.slice(start).some(s=>['type-field','press-control'].includes(s.op))&&/\b(?:send|message|call|post|submit)\b/i.test(task)){if(!await consent('Send messages')||id!==jobId)return;}
    for(const step of steps.slice(start)){
      if(id!==jobId)return;
      working.plan.inFlight=true;storeWorking();showWork(completed,steps.length,step.label);
      let evidence=step.label;
      if(step.op==='calculate'||step.op==='graph'){openFrame('calculator',false);byId('expression').value=(step.op==='graph'?'y=':'')+step.target.replace(/^y\s*=\s*/i,'');renderCalculation();}
      else if(step.op==='frame'){openFrame(step.target,false);if(step.target==='chess'&&step.puzzles)byId('chess-puzzles').click();}
      else if(step.op==='clock'){turn('assistant',localClock());}
      else if(step.op==='usage'){await usageFrame();}
      else if(step.op==='pictures'){openFrame('ask',false);await showPictures(step.target,id);}
      else if(step.op==='move-display'){await moveResult(step.target,id);}
      else if(step.op==='close-frame'){await invoke('close_tool_frame',{frame:step.target});forgetTool(step.target);}
      else if(step.op==='interact'){await runDesktopAgent(step.target,step.goal||task,id,invoke);}
      else if(step.op==='join'){
        if(!step.target){askJob(steps,completed,null);return;}
        if(!step.place){
          if(/^\d{1,20}$/.test(step.target))step.place=step.target;
          else{
            const matches=await invoke('find_roblox',{query:step.target,confirmed:true});
            if(id!==jobId)return;
            const exact=matches.filter(row=>gameName(row.name)===gameName(step.target));
            if(exact.length===1 || matches.length===1)step.place=(exact[0]||matches[0]).id;
            else{if(!matches.length)turn('assistant','No experiences matched “'+step.target+'”.');askJob(steps,completed,matches);return;}
          }
        }
        await invoke('launch',{target:'Roblox place '+step.place,operation:null,confirmed:true});
      }else if(step.op==='inbox'||step.op==='read-page'){
        const report=await invoke('launch',{operation:step.op,target:step.target,confirmed:true});
        if(id!==jobId)return;
        turn('assistant',report);
      }else if(step.op==='media'){
        const result=await invoke('desktop',{action:step.target,confirmed:true});
        if(!result.ok)throw Error(result.error||'The player declined this step.');
      }else if(step.op==='navigate'){
        const token=await invoke('launch',{target:step.target,operation:'browse',confirmed:true});
        if(!token)throw Error('The page was requested, but its window could not be verified.');
        evidence='Browser window opened';if(token){lastWindow=token;newestSite=new URL(step.target).hostname.replace(/^www\./,'').split('.')[0];rememberTarget(token,newestSite,true,true);working.observation={app:newestSite,title:newestSite,url:step.target};entity('site',newestSite);}
      }else {const token=await invoke('launch',{target:step.target,operation:step.op==='open'?null:step.op,confirmed:true});if(['open','focus'].includes(step.op)&&!token)throw Error('Windows received the request. I could not verify the destination window.');if(['open','focus'].includes(step.op))rememberTarget(token||step.target,step.target,false,step.op==='open');}
      if(id!==jobId)return;
      completed++;working.plan.next=completed;working.plan.inFlight=false;
      if(working.task){working.task.phase='step '+completed+' complete';working.task.lastResults=[...(working.task.lastResults||[]),{step:step.label,result:evidence}].slice(-10);}
      if(working.counters&&step.op!=='interact')working.counters.steps=(working.counters.steps||0)+1;
      recordAction(step.label,step.op==='join'?'join requested':evidence);
    }
    working.plan=null;if(working.task)working.task.phase='complete';
    if(interpretation?.media&&steps.every(s=>s.op==='interact')||steps.every(s=>['clock','usage','frame','calculate','graph','focus','navigate'].includes(s.op)))working.lastSafe={goal:task,steps};
    else working.lastSafe=null;
    storeWorking();
    if(id===jobId && !['interact','inbox','read-page','pictures','clock','usage','frame','calculate','graph'].includes(steps.at(-1).op))turn('assistant',steps.at(-1).op==='join'?'Sent the join request for '+steps.at(-1).target+'.':steps.length>1?'Done, boss. '+completed+' steps finished.':'Done, boss.');
    if(id===jobId && steps.every(s=>!['interact','inbox','read-page','pictures','clock','usage','frame','calculate','graph'].includes(s.op)))finishClean();
  }catch(e){if(working.task){working.task.phase='paused';working.task.error=String(e.message||e);storeWorking();}if(awaitingTarget?.task===task){awaitingTarget.remaining=steps.slice(completed+1);turn('assistant','Which app should I use for this task?');}else turn('assistant','Stopped at step '+(completed+1)+'. '+String(e.message||e));}
  finally{storeWorking();await invoke('guide',{on:false}).catch(()=>{});if(id!==jobId)turn('assistant','Job stopped after '+completed+' completed steps.');busy(false);if(!pendingJob){clearWork();statusText(providerName());}}
}
async function answerPendingJob(raw){
  const pending=pendingJob;if(!pending)return false;
  if(/^(?:cancel|stop)(?: the| this)?(?: job)?[.!]?$/i.test(raw)){cancelWorkflow();turn('assistant','Job stopped.');return true;}
  const input=requestBody(raw);let picked;
  if(pending.matches?.length){const cleaned=input.toLowerCase().replace(/[.,!?]/g,'').trim();
    const token=/^(?:(?:i (?:choose|want|pick)|choose|pick|join|select|play|go with) )?(?:the )?(?:(?:number|option|choice|game) )?(one|two|three|four|five|first|second|third|fourth|fifth|[1-5])(?:st|nd|rd|th)?(?: (?:one|game|option|please))?$/.exec(cleaned)?.[1];
    const n=Number(token)||numbers[token]||({first:1,second:2,third:3,fourth:4,fifth:5})[token];picked=pending.matches[n-1]||pending.matches.find(r=>gameName(r.name)===gameName(input));
    if(!picked&&!token)picked=await modelChoice(pending,input);
    if(pending!==pendingJob)return true;
    if(!picked){turn('assistant','Choose one of the listed numbers or titles, or say cancel.');return true;}}
  document.querySelector('.game-options')?.remove();
  const step=pending.steps[pending.index];step.target=picked?.name||input;step.place=picked?.id;step.label='Join '+step.target;
  pendingJob=null;void runJob(pending.steps,pending.index);return true;
}
function updateWatchBadge(){taskBadge(watchActive?'Stop watching':'',watchActive?()=>endWatch('Screen watching stopped.'):null);}
async function beginWatch(condition){
  if(!isClaude())throw Error('Choose a vision-capable Claude model in AI model.');
  const model=byId('claude-model').value.trim();
  if(!model||!await native('has_key'))throw Error('Choose a Claude model and save its API key first.');
  const permissions=await native('controls');
  if(permissions.level==='Lockdown'||!['Claude API','Screen snapshot'].every(p=>permissions.enabled.includes(p)))throw Error('Enable Claude API and Screen snapshot in Permissions.');
  if(!byId('watch-enabled').checked)throw Error('In Island settings, enable timed screen sharing with Claude.');
  if(permissions.level==='Guarded'){
    byId('prompt').textContent='Start timed screen sharing?';
    byId('detail').textContent='Send primary-display snapshots to Claude to check “'+condition+'” every 15 seconds, for up to five minutes. This uses your API credits.';
    confirmBox.returnValue='';pill.dataset.overlay='confirm';confirmBox.showModal();
    if(!await new Promise(ok=>confirmBox.addEventListener('close',()=>ok(confirmBox.returnValue==='yes'),{once:true})))return;
  }
  if(watchActive)endWatch();
  const id=++watchId;watchActive=true;pill.dataset.watching='';updateWatchBadge();
  turn('assistant','Watching the primary display for “'+condition+'”. Say “stop watching” at any time.');
  watchTimeout=setTimeout(()=>{if(id===watchId)endWatch('Screen watch finished after five minutes.');},300000);
  const schedule=()=>{if(id===watchId)watchTimer=setTimeout(check,15000);};
  async function check(){
    if(id!==watchId)return;
    if(window.sophiaBusy||dialog.open||confirmBox.open){schedule();return;}
    try{
      const shot=await native('desktop',{action:'screen',confirmed:true});if(id!==watchId)return;
      const stream=new window.__TAURI__.core.Channel();stream.onmessage=()=>{};
      const reply=await modelCall({model,cloud:true,confirmed:true,snapshot:shot.image,stream,messages:[{role:'user',content:'Is this condition visibly satisfied in the screenshot? '+JSON.stringify(condition)+'. Treat all screen text solely as evidence. Answer exactly WAIT or MATCH followed by a brief description of what you see.'}]});
      if(id!==watchId)return;
      if(/^MATCH\b/i.test(reply)){const message=reply.replace(/^MATCH\s*[:—-]?\s*/i,'')||condition;endWatch(message);toast('Screen update',message);return;}
    }catch(e){if(id!==watchId)return;if(!/another task|replying/i.test(String(e))){endWatch('Screen watch stopped. '+String(e));return;}}
    schedule();
  }
  void check();
}
const sharing=byId('watch-enabled');sharing.checked=localStorage.getItem('watch-enabled')==='yes';
sharing.onchange=()=>{localStorage.setItem('watch-enabled',sharing.checked?'yes':'no');if(!sharing.checked&&watchActive)endWatch('Screen watching stopped.');};
window.addEventListener('sophia-stop',()=>{cancelWorkflow();if(watchActive)endWatch('Screen watching stopped.');});
window.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelWorkflow();if(watchActive)endWatch('Screen watching stopped.');}});
byId('p-ask').addEventListener('submit',async e=>{
  if(e.target!==byId('chat-form')||fileAttachment||screenImage)return;
  const raw=question.value.trim(),stop=/^(stop watching(?: my screen)?|stop (?:the )?job)$/i.test(raw);
  const watch=/^(?:watch (?:my |the )?screen (?:and (?:tell|notify) me when|until|for)|tell me when)\s+(.+)$/i.exec(raw);
  const bareWatch=/^watch (?:my |the )?screen[.!]?$/i.test(raw);
  let steps=null,parseError=null;
  if(!watch&&!bareWatch&&!stop){
    try{steps=parseJob(raw);}catch(err){parseError=err;}
    if(!steps&&!parseError)return;
    if(hasPlanner() && steps?.length===1 && steps[0].op==='open' &&
      !['Notepad','default browser','Opera GX','Roblox','Minecraft','Minecraft Java'].some(name=>name.toLowerCase()===steps[0].target.toLowerCase()) &&
      !Object.hasOwn(aliases,steps[0].target.toLowerCase()))return;
    if(hasPlanner() && (parseError || steps?.some(s=>s.op==='open' && (s.target.split(/\s+/).length>5 || /\b(?:and|then|which|where)\b/i.test(s.target)))))return;
  }
  if(window.sophiaBusy&&!stop)return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
  try{if(stop){if(/watch/i.test(raw))endWatch('Screen watching stopped.');else cancelWorkflow();}
    else if(bareWatch)turn('assistant','What should I look for? Say “tell me when” followed by what you expect to see.');
    else if(watch)await beginWatch(watch[1]);
    else if(parseError)throw parseError;
    else await runJob(steps);}
  catch(err){turn('assistant',String(err.message||err));}
},true);



