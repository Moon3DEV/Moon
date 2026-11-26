'use strict';
function requestedFrame(text){
  const name=text.replace(/^(?:(?:open|show|use|bring up|pull up|go to|launch|start)\s+(?:me\s+)?)/i,'')
    .replace(/^(?:your|you['’]?re|my|the|a|our)\s+/i,'').replace(/\s+(?:frame|tool|please)$/i,'');
  if(/^(?:(?:let['’]?s|let us|i want to|can we) )?(?:play|start) (?:a game of )?chess(?: together| with (?:me|you))?$/i.test(text))return 'chess';
  return frameNames.find(n=>n.toLowerCase()===name.toLowerCase())?.toLowerCase();
}
function arithmeticRequest(text){
  const match=/^(?:calculate|compute|what is|what['’]s|how much is|(?:use |open )?(?:your |the |you['’]re )?calculator(?: for| to calculate)?)\s+(.+)$/i.exec(text);
  if(!match)return null;
  const exp=match[1].toLowerCase().replace(/\b(multiplied by|times|divided by|over|plus|minus|point|zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty)\b/g,w=>({'multiplied by':'*',times:'*','divided by':'/',over:'/',plus:'+',minus:'-',point:'.',zero:'0'}[w]??numbers[w]));
  return /^[\d\s.()+*/×÷−-]+$/.test(exp)&&/[0-9]/.test(exp)?exp:null;
}
function playbackRequest(text){
  if(/^(?:skip|next|previous|go back)$/i.test(text))return /previous|back/i.test(text)?'previous':'next';
  if(/^(?:change|skip|switch)(?: (?:my|the|this|current|to the next))? (?:music|song|track)(?: please)?$|^next (?:song|track)$/i.test(text))return 'next';
  if(/^(?:previous|last) (?:song|track)$/i.test(text))return 'previous';
  const noun='(?:(?:the|my|current|this)\\s+)*(?:netflix(?: (?:show|movie|video|episode|playback))?|playback|music|video|show|movie|song|track|player)';
  const pause=new RegExp('^(?:pause(?: '+noun+')?|put '+noun+' (?:in|on) pause)$','i').test(text);
  if(!pause&&!new RegExp('^(?:resume|unpause|continue playing)(?: '+noun+')?$','i').test(text))return null;
  return (/netflix/i.test(text)?'netflix-':'')+(pause?'pause':'resume');
}
function screenRequest(text){
  if(/^(?:what (?:is|can you see) on my (?:pc|desktop)|what am i looking at|what do you see on my desktop)$/i.test(text))return true;
  return /^(?:(?:look at|check|inspect|describe|read|see) (?:what['’]s on |what is on )?(?:(?:my|the|this) )?(?:pc |computer )?screen\b|what(?:['’]s| is| can you see) on (?:my|the) (?:pc |computer )?screen\b|what (?:do|can) you see on my screen\b)/i.test(text);
}
function webResearchRequest(text){
  const explicit=/^(?:search (?:the web|online|the internet)(?: for)?|look up|research|find(?: me)?|search for|recommend(?: me)?|suggest(?: me)?)\s+(.+)$/i.exec(text);
  if(!explicit)return false;
  if(/^(?:search (?:the web|online|the internet)|research|recommend|suggest)\b/i.test(text))return true;
  const subject=explicit[1];
  return !/\b(?:my (?:files?|folders?|downloads|emails?|messages?|contacts?)|(?:on|in) (?:my|this|that|the current) (?:pc|computer|screen|window|tab|folder)|(?:in|on) (?:discord|spotify|my desktop)|(?:on|in) (?:this|that) (?:page|app))\b/i.test(subject)
    && !/^(?:the )?(?:button|field|menu|file|folder|contact|discord|roblox|minecraft|spotify)$/i.test(subject)
    && !/^(?:that|this|it)\b/i.test(subject);
}
async function researchWeb(raw){
  const id=++sequence;
  busy(true);statusText('Searching the web…');
  try{
    await providerReady;
    if(id!==sequence)return;
    if(!isClaude()||!claudeModel.value.trim())throw Error('Select a Claude API model with web search in AI & usage.');
    if(!await consent('Claude API','Claude will receive this request and can search the public web. Searches and model usage are billed to your API key.')||id!==sequence)return;
    statusText('Searching the web…');
    const result=await native('chat',{model:claudeModel.value.trim(),cloud:true,confirmed:true,webSearch:true,
      messages:[{role:'user',content:raw}],stream:new window.__TAURI__.core.Channel()});
    if(id!==sequence)return;
    turn('assistant',result.answer);
    const links=document.createElement('div');links.className='research-sources';links.setAttribute('aria-label','Search sources');
    for(const source of result.sources){
      const button=document.createElement('button');button.type='button';button.textContent=source.title;
      button.title=source.url;
      button.onclick=()=>runJob([plannedStep('navigate',source.url)]);
      links.append(button);
    }
    byId('transcript').append(links);links.scrollIntoView({block:'nearest'});
  }catch(err){if(id===sequence)turn('assistant',String(err.message||err));}
  finally{if(id===sequence){busy(false);statusText(providerName());}}
}
async function answerScreen(raw,id){
  await providerReady;
  if(!isClaude()||!claudeModel.value.trim())throw Error('Choose a vision-capable Claude model in AI & usage to read the screen.');
  if(!await consent('Screen snapshot')||id!==sequence)return;
  const shot=await native('desktop',{action:'screen',confirmed:true});
  if(id!==sequence)return;
  screenImage=shot.image;
  try{
    if(!await consent('Claude API')||id!==sequence)return;
    const answer=await modelCall({model:claudeModel.value.trim(),cloud:true,confirmed:true,snapshot:shot.image,desktopTools:false,messages:[{role:'user',content:raw}],stream:newReplyStream(id)});
    if(id===sequence&&!finishReplyStream(id,answer))turn('assistant',answer);
  }finally{clearScreen();}
}
document.addEventListener('submit',async e=>{
  if(e.target!==byId('chat-form')||window.sophiaBusy)return;
  const raw=question.value.trim(),text=requestBody(raw);
  expireWorking();interpretation=understand(raw);originalTask=raw;clearTimeout(cleanTimer);
  if(fileAttachment||screenImage){rememberMessage('user',raw);storeWorking();return;}
  const game=wordCommand(text);
  if(game){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();
    await openWordGame(game);return;
  }
  const skill=skillRequest(text);
  const reportQuestion=activeSkillReport && /^(?:why is (?:this|that) a warning\b|(?:about|explain|summarize) (?:this|the|my|last) (?:skills? |checkup |components )?report\b)/i.test(text);
  if(skill||reportQuestion){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();
    if(reportQuestion){const report=activeSkillReport;await openSkills();showSkillReport(report);await summarizeSkill(report,raw);}
    else if(skill.blocked){turn('assistant','Skills can only run approved collectors. Custom commands are blocked.');}
    else if(skill.gallery)await openSkills();
    else await runSkill(skill.skill,'chat');
    return;
  }
  if(webResearchRequest(text)){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();
    cancelWorkflow();cleanConversation();rememberMessage('user',raw);turn('user',raw);
    await researchWeb(raw);return;
  }
  const remembered=memoryIntent(raw,text);
  rememberMessage('user',raw);
  if(remembered){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
    if(remembered.reply){turn('assistant',remembered.reply);return;}
    if(remembered.selection){const s=remembered.selection;originalTask=s.goal+' (selected visible item: '+s.pick+')';clarifiedTarget={task:originalTask,app:s.target};try{await runJob([plannedStep('interact',s.target)]);}finally{clarifiedTarget=null;}return;}
    if(remembered.windowStep){await runJob([remembered.windowStep]);return;}
    if(remembered.resumePlan){const p=remembered.resumePlan;originalTask=p.goal;interpretation=understand(p.goal);await runJob(p.steps,p.next);return;}
    if(remembered.repeat){originalTask=remembered.repeat.goal;interpretation=understand(originalTask);await runJob(remembered.repeat.steps);return;}
    if(remembered.sendGoal){originalTask=remembered.sendGoal;await runJob([plannedStep('interact','Discord')]);return;}
    if(remembered.assumption)turn('assistant',remembered.assumption);
    await runJob([plannedStep('interact',remembered.observe)]);return;
  }
  storeWorking();
  if(/^(?:how (?:do|can|would|could) (?:i|you)|explain how|what (?:would|will) happen if|what does it mean to)\b/i.test(text))return;
  const buddyRequest=/^(show yourself|hide yourself|go to sleep|wake up)(?:[, ]+(?:moon|sophia|sophie))?$/i.exec(requestBody(text.replace(/^(?:(?:no|okay|actually|i mean)[, ]+)+/i,'')));
  if(buddyRequest){e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();try{await setBuddy(buddyRequest[1].toLowerCase());}catch(err){turn('assistant',String(err));}return;}
  const resume=resumeTarget(text);
  if(resume){e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);if(resume.error){turn('assistant',resume.error);return;}originalTask=resume.task;try{await runJob([plannedStep('interact',resume.app),...resume.remaining]);}finally{clarifiedTarget=null;}return;}
  const activeFrame=requestedFrame(text);
  const isSelection=pendingJob && !activeFrame && !/^(?:open|show|change|skip|what|close|create|send|move|put|let['’]?s|take control)\b/i.test(text);
  if(isSelection){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);answerPendingJob(raw);return;
  }
  if(pendingJob)cancelWorkflow();
  cleanConversation();
  const take=()=>{e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();};
  if(/^(?:(?:show|open|check|display|graph)(?: me)? (?:my |the )?)?(?:token|api|claude) (?:usage|spend|costs?)(?: graph)?$/i.test(text)){take();usageFrame();return;}
  if(/^(?:what(?:['’]s| is) (?:the |my )?(?:current |local )?time|what time is it|check (?:my |the )?(?:pc )?clock|tell me (?:the |my )?time)(?: right now| now| on my (?:pc|computer))?$/i.test(text)){take();turn('assistant',localClock());return;}
  if(/^(?:take control of|take over|control|use) my (?:pc|computer|desktop)$/i.test(text)){take();if(await consent('Manage windows')){await native('guide',{on:true});turn('assistant','Ready. What should I do?');setTimeout(()=>{if(!window.sophiaBusy)native('guide',{on:false});},30000);}return;}
  const netflixProfile=netflixContinueRequest(text);
  const route=netflixProfile?{step:plannedStep('interact','Opera GX')}:routeDesktopRequest(text,raw);
  if(route){
    take();turn('user',raw);
    if(route.reply)turn('assistant',route.reply);
    else if(route.closeTools)await closeToolGroup(route.closeTools);
    else if(route.steps)await runJob(route.steps);
    else if(route.bulk)await closeGroup(route.bulk);
    else if(route.ask){awaitingTarget={task:raw,at:Date.now(),remaining:[]};storeWorking();turn('assistant',route.ask);}
    else await runJob([route.step]);
    return;
  }
  const picture=/^(?:(?:no|actually|i mean)[, ]+)*(?:(?:show|find|get|display)(?: me)? )?(?:(?:some|a|an|real|actual) )*(?:(?:pictures?|photos?|images?) ){1,2}(?:of|for) (.{1,160})$/i.exec(text);
  if(picture){e.preventDefault();e.stopImmediatePropagation();await showPictures(picture[1]);return;}
  const graph=/^(?:graph|plot|draw (?:the |a )?(?:graph|plot) of|show me (?:a |the )?graph of)\s+(.+)$/i.exec(text);
  const science=/^(?:calculate|compute|what is|what['’]s)\s+(.+)$/i.exec(text);
  let formula=graph?spokenMath(graph[1]):null;
  if(science&&!formula){const typed=spokenMath(science[1]);try{mathExpression(typed);formula=typed;}catch{}}
  if(formula){e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();openFrame('calculator');byId('expression').value=graph?'y='+formula.replace(/^y\s*=\s*/,''):formula;renderCalculation();return;}
  const intent=conversationalIntent(text);
  if(intent){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
    if(pendingJob && intent[0].op==='join' && intent[0].target){answerPendingJob(intent[0].target);return;}
    cancelWorkflow();await runJob(intent);return;
  }
  if(pendingJob){
    e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);answerPendingJob(raw);return;
  }
  if(/[,;]|\b(?:then|and)\s+(?:go|open|enter|join|click|visit|pause|resume|close)\b/i.test(text) && !/^(?:go (?:on|to)|open|use|select) (?:my |the )?(?:netflix )?(?:account|profile) /i.test(text)){
    let steps;try{steps=workflowSteps(text);}catch(err){if(hasPlanner()){e.preventDefault();e.stopImmediatePropagation();await byId('chat-form').onsubmit(e);return;}e.preventDefault();e.stopImmediatePropagation();turn('assistant',err.message);return;}
    if(steps && hasPlanner() && steps.some(s=>s.op==='open' && /\b(?:and|where|with|which|to find|so that)\b/i.test(s.target))){e.preventDefault();e.stopImmediatePropagation();await byId('chat-form').onsubmit(e);return;}
    if(steps && (!hasPlanner() || !steps.some(s=>s.op==='open' && s.target.split(/\s+/).length>5))){e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);await runJob(steps);return;}
  }
  const frame=requestedFrame(text),exp=arithmeticRequest(text),playback=playbackRequest(text),screen=screenRequest(text);
  const profile=/^(?:go (?:on|to)|open|use|select) (?:my |the )?(?:netflix )?(?:account|profile) (.+?) (?:and |then )+(?:go (?:on|to)|resume|play|continue) (?:what i was watching|my (?:last )?show)$/i.exec(text);
  const netflix=!!profile||/^(?:resume|continue|play|open) (?:what i was watching|my last show|continue watching) on netflix$/i.test(text);
  const click=/^(?:click|press) (?:the )?(.+?) (?:button |link )?in (.+)$/i.exec(text);
  if(!frame&&!exp&&!playback&&!screen&&!netflix&&!click)return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();
  if(frame){openFrame(frame);if(selected===frame)recordAction('Show '+frame,'Frame visible');return;}
  if(exp){openFrame('calculator');byId('expression').value=exp;byId('calc-form').requestSubmit();return;}
  turn('user',raw);const id=++sequence;busy(true);
  try{
    if(playback){
      mediaIntent=playback.replace('-',' ');if(!await consent('Media')||id!==sequence)return;
      const response=await native('desktop',{action:playback,confirmed:true});if(id!==sequence)return;
      if(!response.ok)throw Error(response.error||'The player declined the playback request.');
      turn('assistant',(playback==='next'?'Skipped to':playback==='previous'?'Switched to':playback.endsWith('pause')?'Paused':'Resumed')+' '+(response.title||'playback')+'.');finishClean();
    }else if(screen){await answerScreen(raw,id);}
    else if(click){
      const label=click[1],app=click[2];if(/[|]/.test(label+app))throw Error('Use a button label and window name.');
      launchTarget='Press “'+label+'” in '+app;
      if(!await agentPermission('Manage windows')||id!==sequence)return;
      await runJob([plannedStep('interact',app)]);

    }else{
      const name=profile?.[1]||'';if(/[|]/.test(name))throw Error('Use the profile name shown on Netflix.');
      launchTarget='Open Netflix'+(name?' as '+name:'')+' and play the first available Continue Watching title';
      if(!await consent('Open apps')||id!==sequence)return;
      await runJob([plannedStep('interact','Opera GX')]);
    }
  }catch(err){if(id===sequence)turn('assistant',String(err.message||err));}finally{if(id===sequence){busy(false);statusText(providerName());}}
},true);

