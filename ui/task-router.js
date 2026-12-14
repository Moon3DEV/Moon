'use strict';

// Normalize whole commands only. Keep quoted text, names and multi-step goals intact.
function normalizeTaskText(text){
  const words=text.trim().replace(/\s+/g,' ');
  const simple=words.replace(/^(?:hey |ok |okay )?(?:could|can|would) (?:you|u|youu) (?:please )?/i,'')
    .replace(/\b(?:thje|hte|teh)\b/gi,'the').replace(/\b(?:scren|screeen)\b/gi,'screen')
    .replace(/\b(?:volum|volme)\b/gi,'volume').replace(/\b(?:pasue|puase)\b/gi,'pause');
  if(/^(?:(?:pause|resume|skip|unpause) (?:it|this|that|the music)|(?:turn |raise |lower )?(?:the )?volume(?: up| down)?|(?:open|show) (?:the |my )?(?:calculator|calc|notes|timer)|(?:read|check|describe|see) (?:my |the )?(?:screen|popup|error message))$/i.test(simple))return simple;
  if(/^(?:put (?:some |the )?music on|put on (?:some |the )?music|i (?:want|would like) to listen to (?:some )?music)$/i.test(words))return 'play some music';
  const correction=/^(?:no|actually|wait|i mean)[, ]+(?:i meant )?((?:pause|resume|skip) (?:it|this|that)|(?:open|show) (?:my |the )?(?:notes|timer|calculator)|(?:next|previous) (?:song|track))$/i.exec(words);
  return correction?.[1]||text;
}
function localTaskFields(text){
  return {
    frame:typeof requestedFrame==='function'&&requestedFrame(text),
    exp:typeof arithmeticRequest==='function'&&arithmeticRequest(text),
    playback:typeof playbackRequest==='function'&&playbackRequest(text),
    screen:typeof screenRequest==='function'&&screenRequest(text)
  };
}
function decideRequest(text,raw,command){
  const goal=text===command?raw:text;
  const offer=inspectionOffer;
  inspectionOffer=null;
  if(offer&&Date.now()-offer.at<90000&&dialogue.messages.at(-1)?.content===offer.question){
    if(/^(?:no|no thanks|no thank you)$/i.test(text))return {kind:'memory',goal,remembered:{reply:'Okay. You can paste the error message here.'}};
    const consentToInspect=/^(?:yes|sure|ok(?:ay)?|go ahead|do it|do it for me)(?:[, ]+please)?(?:[, ]+(?:on )?((?:(?:my|the) )?(?:(?:first|second|third|other) (?:screen|monitor|display)|(?:screen|monitor|display) (?:one|two|three|[123]))))?$/i.exec(text);
    if(consentToInspect){
      const inspect='Read the visible error on '+(consentToInspect[1]||'my screen')+' and explain what may be wrong. Ask if you need more information.';
      return {kind:'local',goal:inspect,local:{screen:true}};
    }
  }
  const local=localTaskFields(text);
  // A local operation already has a permission and execution path. Only an
  // explicit player reference should follow a previously bound media window.
  const bound=working.screenSubject?.window&&['video','song','playlist','mix','live'].includes(working.screenSubject.type)&&/^(?:pause|resume|unpause|play) (?:it|that|this)$/i.test(text);
  const remembered=memoryIntent(raw,text,!!local.playback||!!local.screen||!!local.frame||!!local.exp||!!bound);
  if(remembered)return {kind:'memory',goal,remembered};
  if(bound)return {kind:'memory',goal,remembered:{observe:working.screenSubject.window}};
  if(/^(?:what does (?:that|it|this) mean|explain (?:that|your last (?:reply|answer))|say that more simply)$/i.test(text)){
    const last=dialogue.messages.at(-1);
    if(working.at&&last?.role==='assistant')return {kind:'explain',goal,reply:short(last.content,1200)};
    return {kind:'memory',goal,remembered:{reply:'Which message or phrase would you like me to explain?'}};
  }
  if(/^(?:my (?:pc|computer|laptop)(?: is|['\u2019]s) (?:acting (?:weird|strange|up)|slow|not working)|my (?:pc|computer|laptop) isn['\u2019]?t working|something (?:is|went) wrong with my (?:computer|pc|laptop))$/i.test(text)){
    const question='Would you like me to look at your screen for an error? You can also paste the message here.';
    working.aliasOffer=null;
    inspectionOffer={question,at:Date.now()};
    return {kind:'memory',goal,remembered:{reply:question}};
  }
  if(/^why (?:isn['\u2019]?t|is not) (?:this|that|it) working$/i.test(text))
    return {kind:'memory',goal,remembered:{reply:working.task?.phase==='failed'&&working.task.error?
      'The last task stopped because '+short(working.task.error,220):'Which app or step is giving you trouble?'}};
  if(/^(?:make (?:it|this|that) (?:smaller|bigger)|do (?:it|that) for me)$/i.test(text))
    return {kind:'memory',goal,remembered:{reply:/^make/i.test(text)?'Do you mean the window, the text size, or the page zoom?':'Which action would you like me to take?'}};
  if(Object.values(local).some(Boolean))return {kind:'local',goal,local};
  if(webResearchRequest(text))return {kind:'research',goal};
  const resolved=window.sophiaMemory?.resolveText(text)||text;
  return routeTaskRequest(resolved,goal,local);
}

function routeTaskRequest(text, raw=text, fields=localTaskFields(text)){
  const local=Object.values(fields).some(Boolean)||
    /^(?:graph|plot|draw (?:the |a )?graph|show me (?:a |the )?graph|show (?:me )?(?:some |a |an )?(?:pictures?|photos?|images?))/i.test(text)||
    /^(?:(?:show|open|check|display|graph)(?: me)? (?:my |the )?)?(?:token|api|claude) (?:usage|spend|costs?)/i.test(text)||
    /^(?:what(?:['’]s| is) (?:the |my )?(?:current |local )?time|what time is it|check (?:my |the )?(?:pc )?clock|tell me (?:the |my )?time)/i.test(text);
  if(local)return {kind:'local',goal:raw,local:fields};
  const stream=typeof parseStreamingTask==='function'?parseStreamingTask(raw):null;
  if(stream)return {kind:'playbook',playbook:stream.app,task:stream,goal:raw,target:'Opera GX'};
  // Simple website-opening requests are deterministic. Resolve them before
  // app playbooks or the vision agent can turn them into a screen-reading task.
  const directWebsite=typeof namedBrowserRequest==='function'?namedBrowserRequest(text):null;
  if(directWebsite)return {kind:'desktop',route:{step:directWebsite},goal:raw};
  const followup=/^(?:play|pause|resume|skip|next|previous|continue|go on|that|the other one|the first one|the second one|it)\b/i.test(text);
  const book=typeof matchedPlaybook==='function'?matchedPlaybook(raw)||(followup&&typeof working!=='undefined'&&working.playbook?playbookRegistry.find(row=>row.id===working.playbook):null):null;
  const desktop=routeDesktopRequest(text,raw);
  if(desktop)return {kind:'desktop',route:desktop,goal:raw,playbook:book?.id||null};
  const intent=conversationalIntent(text);
  if(intent)return {kind:'intent',steps:intent,goal:raw,playbook:book?.id||null};
  // Preserve explicit multi-step requests before handing a whole message to
  // one app's agent. A playbook match on the first app must not swallow later
  // actions such as opening YouTube and then focusing Notepad.
  if(typeof workflowSteps==='function'){
    try{const steps=workflowSteps(text);if(steps)return {kind:'workflow',steps,goal:raw,playbook:book?.id||null};}
    catch(error){
      const opened=/^(?:open|launch|start|focus|switch to)\s+(.+?)(?:\s+(?:and|then)\b|[,;]|$)/i.exec(text);
      return {kind:'general-agent',playbook:book?.id||null,goal:raw,target:book?playbookTarget(book):opened?.[1]?.trim()||interpretation?.target_app||recentTarget()?.target||'active',fallbackReason:String(error.message||error)};
    }
  }
  if(book&&book.id!=='roblox'&&/\b(open|visit|search|find|play|pause|resume|next|skip|click|scroll|watch|stream)\b/i.test(text))
    return {kind:'playbook',playbook:book.id,goal:raw,target:playbookTarget(book)};
  if(book)return {kind:'playbook',playbook:book.id,goal:raw,target:playbookTarget(book)};
  if(/\b(open|launch|find|search|play|pause|resume|click|press|type|scroll|read|check|close|focus|send|message|join|enter|watch|look at)\b/i.test(text)){
    return {kind:'general-agent',playbook:book?.id||null,goal:raw,target:interpretation?.target_app||recentTarget()?.target||'active'};
  }
  return {kind:'general',goal:raw};
}

async function dispatchTaskRoute(route){
  if(!route)return false;
  const continuing=route.resume===true&&!!working.task&&working.task.phase!=='complete'&&working.task.goal;
  if(!continuing)working.counters={steps:0,images:0,tokens:0,estimatedTokens:0,tokenSource:'pending'};
  working.task={goal:route.goal,app:route.playbook||route.route?.step?.target||route.route?.steps?.[0]?.target||route.steps?.[0]?.target||null,
    parameters:route.task?{profile:route.task.profile||'',title:route.task.title||'',query:route.task.query||''}:{},phase:continuing?'resuming':'routed',lastResults:continuing?working.task?.lastResults||[]:[]};storeWorking();
  saveStep('Router decision',route.playbook?'Matched playbook · '+route.playbook:route.kind==='general'?'General agent':'Built-in route · '+route.kind,'',null,{method:'router',playbook:route.playbook||null});
  working.playbook=route.playbook&&route.playbook!=='streaming'?route.playbook:null;
  if(route.playbook&&route.playbook!=='streaming'){
    working.playbook=route.playbook;storeWorking();
  }
  if(route.kind==='playbook'){
    if(!route.task){
      const step=plannedStep('interact',route.target);step.goal=route.goal;
      await runJob([step]);return true;
    }
    // The old streaming adapter is still useful where its native bridge is
    // available. It records its failure and hands the same task to the agent.
    await runStreaming(route.task,null,async(command,args)=>{
      if(command==='launch'&&args.operation==='stream-netflix')
        throw Error('The legacy streaming bridge is unavailable; using the general browser agent.');
      return native(command,args);
    });
    return true;
  }
  if(route.kind==='desktop'){
    const r=route.route;
    if(r.reply){turn('assistant',r.reply);return true;}
    if(r.closeTools){await closeToolGroup(r.closeTools);return true;}
    if(r.steps){await runJob(r.steps);return true;}
    if(r.bulk){await closeGroup(r.bulk);return true;}
    if(r.ask){awaitingTarget={task:route.goal,at:Date.now(),remaining:[]};storeWorking();turn('assistant',r.ask);return true;}
    if(r.step){await runJob([r.step]);return true;}
  }
  if(route.kind==='intent'){cancelWorkflow();await runJob(route.steps);return true;}
  if(route.kind==='workflow'){await runJob(route.steps);return true;}
  if(route.kind==='general-agent'){
    if(route.playbook)working.playbook=route.playbook;
    if(route.fallbackReason)saveStep('Router fallback','Request parser could not express the complete task · general agent selected · '+route.fallbackReason,'',null,{method:'router',fallback:'general-agent'});
    const step=plannedStep('interact',route.target);step.goal=route.goal;
    await runJob([step]);return true;
  }
  if(route.kind==='invalid'){turn('assistant',String(route.error?.message||route.error));return true;}
  return false;
}
