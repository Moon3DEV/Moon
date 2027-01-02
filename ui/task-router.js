'use strict';

// Normalize whole commands only. Keep quoted text, names and multi-step goals intact.
function normalizeTaskText(text){
  const words=text.trim().replace(/\s+/g,' ');
  // Correct app names only in command positions, never in messages or editor text.
  const command=words.replace(/^(?:can|could|would) you (?:please )?/i,'');
  const spoken=command.replace(/^(open|launch|visit|go to) (?:you tube|you too|you to|your tube|you tub|youtube\.com)(?=$|[, ]+(?:(?:and then|then|and) )?(?:play|watch) )/i,'$1 YouTube')
    .replace(/^(open|launch) (?:dis cord|disk cord|disco rd|discod)$/i,'$1 Discord')
    .replace(/^(open|launch) (?:note pad|note bad)$/i,'$1 Notepad')
    .replace(/^(?:open|launch|visit|go to) youtube[, ]+(?:(?:and then|then|and) )?(?:watch|play) (.+)$/i,'open YouTube and play $1')
    .replace(/^(play|watch) (.+) on (?:you tube|you too|you to|your tube)$/i,'$1 $2 on YouTube');
  if(spoken!==command&&/^(?:open|launch|visit|go to|play|watch) /i.test(spoken))return spoken;
  // Correct the command prefix without rewriting titles or later instructions.
  const sequence=words.replace(/^(?:(?:hey|ok|okay) )?(?:can|could|would) (?:you|u|youu) (?:please )?/i,'')
    .replace(/^(?:opne|oepn) /i,'open ');
  if(/^(?:open|launch|bring up|switch to|focus|visit|go to) .+? (?:and then|then|and) (?:please )?(?:open|launch|focus|play|search for|switch to|minimize|maximize|restore|click|press|close) /i.test(sequence))
    return sequence.replace(/^open (?:thje|hte|teh) (browser|notepad|calculator) /i,'open the $1 ');
  const simple=words.replace(/^(?:hey |ok |okay )?(?:could|can|would) (?:you|u|youu) (?:please )?/i,'')
    .replace(/\b(?:thje|hte|teh)\b/gi,'the').replace(/\b(?:scren|screeen)\b/gi,'screen')
    .replace(/\b(?:volum|volme)\b/gi,'volume').replace(/\b(?:pasue|puase)\b/gi,'pause');
  if(/^(?:(?:pause|resume|skip|unpause) (?:it|this|that|the music)|(?:turn |raise |lower )?(?:the )?volume(?: up| down)?|(?:open|show) (?:the |my )?(?:calculator|calc|notes|timer)|(?:read|check|describe|see) (?:my |the )?(?:screen|popup|error message))$/i.test(simple))return simple;
  if(/^(?:put (?:some |the )?music on|put on (?:some |the )?music|i (?:want|would like) to listen to (?:some )?music)$/i.test(words))return 'play some music';
  const correction=/^(?:no|actually|wait|i mean)[, ]+(?:i meant )?((?:pause|resume|skip) (?:it|this|that)|(?:open|show) (?:my |the )?(?:notes|timer|calculator)|(?:next|previous) (?:song|track))$/i.exec(words);
  return correction?.[1]||usualWording(text);
}
// Everyday wordings of requests Moon already has a rule for. Only a whole request is reworded, into words the
// rules below know, so its permissions and questions stay the same. Anything else is left as it was said.
const knownApps='discord|spotify|(?:google )?chrome|(?:microsoft )?edge|brave|opera(?: gx)?|firefox|notepad|file explorer|steam|roblox|minecraft';
const knownPlaces='(?:'+knownApps+'|youtube|github|google|gmail|outlook|netflix|instagram|reddit|(?:https?:\\/\\/)?(?:[\\w-]+\\.)+[a-z]{2,}(?:\\/\\S*)?)';
const usualWordings=[
  // Apps and sites
  [new RegExp('^(?:get|bring) ('+knownPlaces+') up$|^(?:fire up|pull up|take me to) (?:the )?('+knownPlaces+')$','i'),(all,a,b)=>'open '+(a||b)],
  [new RegExp('^get rid of ('+knownApps+')$','i'),'close $1'],
  // Music and sound
  [/^(?:stop|turn off) (?:the |this |my )?(?:music|song)$|^stop playing(?: (?:the )?music)?$/i,'pause the music'],
  [/^(?:skip this one|(?:the )?next one)$/i,'skip it'],
  [/^go back to the (?:last|previous) (?:song|track)$/i,'previous song'],
  [/^(?:(?:it|that|this|the (?:music|song|sound|volume))(?:['\u2019]?s| is) )?(?:way |a bit |a little )?too loud$/i,'volume down'],
  [/^(?:(?:it|that|this|the (?:music|song|sound|volume))(?:['\u2019]?s| is) )?(?:way |a bit |a little )?too quiet$/i,'volume up'],
  [/^(?:(?:set|put|turn) )?(?:the )?volume (?:at|to) half$|^half volume$/i,'set the volume to 50'],
  [/^mute(?: (?:it|(?:the )?(?:sound|volume|audio|music|pc|computer)))?$/i,'set the volume to 0'],
  [/^put on some (.+)$/i,'play some $1'],
  [/^i(?: want|['\u2019]d like| would like| wanna)(?: to)? hear (?!(?:about|from|what|why|how|when|where|who|if|whether|your?|a|an|the|more|it|that|this|some|something|everything|anything|my|his|her|their)\b)(.+)$/i,'play $1'],
  [/^i(?: want|['\u2019]d like| would like| wanna)(?: to)? listen to (?!(?:it|that|this|you|me|him|her|them|what|how|music|some music)\b)(.+)$/i,'play $1'],
  [/^show me (?:a |some )?videos? (?:about|of|on) (?!(?:it|this|that|these|those|them)$)(.+)$/i,'find me a video about $1'],
  [/^look up (.+) on youtube$/i,'search youtube for $1'],
  // Pictures and mail
  [/^i(?: want|['\u2019]d like| would like| wanna)(?: to)? see (?:a |an |some )?(?:pictures?|photos?|images?) of (?:an? )?(.+)$/i,'show me pictures of $1'],
  [/^show me what (?!(?:it|this|that|these|those|they|he|she|you|i|we|my|your|his|her|their|our|the)\b)(.+?) looks? like$/i,'show me pictures of $1'],
  [/^(?:do i have|have i got|are there|is there|did i get) (?:any )?(?:new |unread )?(?:e-?mails?|mail)$/i,'check my email'],
];
function usualWording(text){
  for(const [wording,usual] of usualWordings)if(wording.test(text))return text.replace(wording,usual);
  return text;
}
// These start like an order (play, open, press, find) but ask the AI for words.
function asksForWords(text){
  return /^play (?:devil['\u2019]?s advocate|along)\b|^open question\s*[:,\u2014-]|^press release (?:for|about|on|announcing)\b/i.test(text)||
    /^(?:watch out for|look for|find|spot|fix|correct|check(?: for)?)\b[^:]*\b(?:typos?|errors?|mistakes?|grammar|spelling|punctuation)\b[^:]*:\s*\S/i.test(text);
}
// "Take a note: buy milk". With another request behind it, the AI plans both.
function noteRequest(text){
  const note=/^(?:(?:take|make|add|write) (?:me )?a (?:quick )?note(?: to (?:my)?self)?(?:\s*[:,]| (?:that|to|saying)\b)|note(?: down)?\s*:)\s*(\S.*)$/i.exec(text)?.[1];
  return note&&!/\b(?:and|then|also)\s+(?:then\s+)?(?:open|play|set|start|remind|message|send|close|search)\b/i.test(note)?note:null;
}
function compactTimesExpression(text){
  const match=/^(?:(?:calculate|compute|what is|what['’]s|how much is)\s+)?([\d\s.()+*/×÷−x-]+)$/i.exec(String(text||'').trim());
  if(!match)return null;
  const expression=match[1].replace(/([\d)])\s*x\s*(?=[\d(])/gi,'$1*');
  return /[\d]/.test(expression)&&/[+*/×÷−-]/.test(expression)&&/^[\d\s.()+*/×÷−-]+$/.test(expression)?expression:null;
}
function localTaskFields(text){
  return {
    frame:typeof requestedFrame==='function'&&requestedFrame(text),
    exp:(typeof arithmeticRequest==='function'&&arithmeticRequest(text))||compactTimesExpression(text),
    playback:typeof playbackRequest==='function'&&playbackRequest(text),
    screen:typeof screenRequest==='function'&&screenRequest(text)
  };
}
function pictureSearchTopic(text){
  let value=String(text||'').trim();
  if(typeof requestBody==='function')value=requestBody(value);
  value=value.replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
  const match=/^(?:show|find|get|bring up|pull up|look(?: online)? for|search(?: (?:the web|online|the internet))? for)(?: me)?\s+(?:(?:some|a|an|the|real|actual|seamless|tileable)\s+)*(pictures?|photos?|images?|textures?)\s+(?:of|for|about)\s+(.+)$/i.exec(value);
  if(!match)return null;
  let topic=match[2].trim()
    .replace(/\s+(?:and then\s+)?(?:show|display|bring up|pull up)\s+me$/i,'')
    .replace(/\s+(?:online|on the web|on the internet)$/i,'')
    .replace(/[,.!?]+$/,'').trim();
  if(!topic)return null;
  if(/^textures?$/i.test(match[1])&&!/\btextures?\b/i.test(topic))topic+=' texture';
  return topic.slice(0,160);
}
// An incomplete request is not permission to guess a target or capture a screen.
function clarifyRequest(text,goal,pending){
  const reply=message=>({kind:'memory',goal,remembered:{reply:message}});
  function ask(kind,question){
    requestQuestion={kind,question,at:Date.now()};
    working.aliasOffer=null;
    awaitingTarget=null;
    return reply(question);
  }
  function offerInspection(symptom){
    const question='Would you like me to look at your screen for an error? You can also paste the message here.';
    working.aliasOffer=null;
    awaitingTarget=null;
    inspectionOffer={question,symptom,at:Date.now()};
    return reply(question);
  }
  const last=dialogue.messages.at(-1);
  if(pending&&Date.now()-pending.at<90000&&last?.role==='assistant'&&last.content===pending.question){
    if(/^(?:no|no thanks|nope|not now|leave it)$/i.test(text))return reply('Okay, I’ll leave it there.');
    if(pending.kind==='open'){
      const name=text.replace(/^(?:i meant|use|the)\s+/i,'').trim();
      const frame=requestedFrame('open '+name);
      if(frame)return {kind:'local',goal:'Open '+name,local:{frame}};
      // Only resolve known names implicitly. Free text may be a new instruction.
      if(/^(?:notepad|opera(?: gx)?|chrome|edge|brave|firefox|discord|spotify|file explorer|the browser|browser|youtube|gmail|github|google)$/i.test(name)){
        return {kind:'desktop',goal:'Open '+name,route:{step:plannedStep('open',name)}};
      }
      if(/^(?:yes|sure|ok(?:ay)?|that one|it|go ahead|do it)$/i.test(text))
        return ask('open','Which app or website? You can say “Notepad” or “YouTube”.');
    }
    if(pending.kind==='problem'){
      if(/^(?:yes|ok(?:ay)?|sure|look|check|take a look|go ahead|my screen|the screen)$/i.test(text))
        return ask('problem','What went wrong? If the problem is visible, say “check my screen”.');
      if(/^(?:an? )?(?:error|warning|popup|error message|frozen window|it['’]?s frozen)(?: on (?:my |the )?screen)?$/i.test(text))
        return offerInspection(text);
    }
  }
  const reportedIssue=/^(?:(?:i(?:['’]?m| am) (?:getting|having|seeing)|i (?:have|got|keep getting)|there['’]?s) (?:an?|this) (?:error(?: message)?|warning|popup)(?: on my (?:computer|pc|laptop))?|my (?:pc|computer|laptop|screen|app) (?:is frozen|froze|keeps crashing|is not responding))(?:[,.!? ]+can you help(?: me)?)?$/i.test(text);
  if(reportedIssue||/^(?:my (?:pc|computer|laptop)(?: is|['\u2019]s) (?:acting (?:weird|strange|up)|slow|not working)|my (?:pc|computer|laptop) isn['\u2019]?t working|something (?:is|went) wrong with my (?:computer|pc|laptop))$/i.test(text))return offerInspection(text);
  if(/^(?:my )?(?:discord|spotify|youtube|opera(?: gx)?|chrome|edge|notepad|the app|the browser|it) (?:is frozen|froze|keeps crashing|is not responding|won['’]?t open|isn['’]?t responding)$/i.test(text))
    return offerInspection(text);
  if(/^(?:open|launch|bring up|pull up)(?: (?:it|this|that|the app|the website|that one))?$/i.test(text))
    return ask('open','Which app or website should I open?');
  if(/^(?:fix (?:it|that|this)|(?:it|this|that) (?:doesn['’]?t work|isn['’]?t working|is not working|didn['’]?t work)|something['’]?s wrong|something is wrong|help(?: me)?(?: with (?:this|that|it))?)$/i.test(text)){
    const failed=working.task?.phase==='failed'&&working.task.error&&working.at&&Date.now()-working.at<90000;
    return ask('problem',failed?'The last task stopped because '+short(working.task.error,180)+' What do you see now?':
      'What went wrong? Tell me the app and symptom, paste the error, or say “check my screen”.');
  }
  if(/^(?:do it|do that|go ahead|take care of it)$/i.test(text))
    return reply('Which action would you like me to take?');
  if(/^(?:click|press|select)(?: (?:it|that|this|the button))?$/i.test(text))
    return reply('Which button or item should I select, and in which app?');
  if(/^(?:close|delete|remove|send|post|submit)(?: (?:it|this|that))?$/i.test(text)){
    if(/^send/i.test(text))return reply('What should I send, to whom, and in which app?');
    return reply('What exactly should I '+text.split(' ')[0].toLowerCase()+', and in which app?');
  }
  if(/^(?:check|inspect|look at) (?:it|this|that)$/i.test(text)){
    const question='Should I inspect your screen? You can also tell me which app or error you mean.';
    awaitingTarget=null;
    working.aliasOffer=null;
    inspectionOffer={question,symptom:'Something visible needs checking',at:Date.now()};
    return reply(question);
  }
  return null;
}

function decideRequest(text,raw,command){
  const pending=requestQuestion;
  requestQuestion=null;
  const goal=text===command?raw:text;
  if(globalThis.sophiaMemory?.personalRequest&&!(typeof pendingJob!=='undefined'&&pendingJob)&&
     !(typeof draftAwaiting!=='undefined'&&draftAwaiting)&&!working.choice&&!working.aliasOffer&&!working.visualChoice){
    try{
      const personal=globalThis.sophiaMemory.personalRequest(requestBody(raw));
      if(personal){screenReview=null;inspectionOffer=null;return personal;}
    }catch(error){return {kind:'memory',goal,remembered:{reply:error.message||'Unable to update personal memory.'}};}
  }
  const review=screenReview;
  screenReview=null;
  if(review&&Date.now()-review.at<90000&&dialogue.messages.at(-1)===review.message){
    if(/^(?:what did you (?:see|find|notice)|what did (?:the|that) error say)[?.!]*$/i.test(text)&&review.finding)
      return {kind:'memory',goal,remembered:{reply:'From my last screen check: '+review.finding}};
    if(/^(?:what changed(?: on my screen)?|(?:what|how) about now|did that work|is it gone(?: now)?|check again|check (?:it|my screen) again|look again|is (?:it|the error) still there|is it fixed now)[?.!]*$/i.test(text)){
      if(review.action==='screen-pointer')return {kind:'local',goal:'Check what I am pointing at',local:{screen:true},previousFinding:review.finding};
      const target=review.action==='screen'?'my screen':'monitor '+review.action.slice(7);
      return {kind:'local',goal:'Check '+target+' again for the previously reported issue.',local:{screen:true},
        previousFinding:review.finding};
    }
    if(/^(?:fix (?:it|that|this)(?: for me)?|how (?:do|can|should) i fix (?:it|this|that)|what (?:do|should) i do(?: next| now)?|how do i solve this)$/i.test(text))
      return {kind:'explain',goal,review,advice:true,reply:short(review.message.content,1200)};
  }
  const offer=inspectionOffer;
  inspectionOffer=null;
  if(offer&&Date.now()-offer.at<90000&&dialogue.messages.at(-1)?.role==='assistant'&&dialogue.messages.at(-1).content===offer.question){
    if(/^(?:no|nope|not now|no thanks|no thank you)$/i.test(text))return {kind:'memory',goal,remembered:{reply:'Okay. You can paste the error message here.'}};
    const consentToInspect=/^(?:yes|sure|ok(?:ay)?|go ahead|do it|do it for me)(?:[, ]+please)?(?:[, ]+(?:on )?((?:(?:my|the) )?(?:(?:first|second|third|other) (?:screen|monitor|display)|(?:screen|monitor|display) (?:one|two|three|[123]))))?$/i.exec(text);
    if(consentToInspect){
      const inspect='The user reported: '+offer.symptom+'. Look for relevant evidence on '+(consentToInspect[1]||'my screen')+' and explain what may be wrong. Ask if you need more information.';
      return {kind:'local',goal:inspect,local:{screen:true}};
    }
  }
  if(/^(?:what(?: is|['’]s) this,? and what does it do|what(?: is|['’]s) (?:this (?:button|icon) )?under my (?:cursor|mouse|pointer)|what am i hovering (?:over|on)|what am i pointing at|(?:look at|check|read) what(?: is|['’]s) under my (?:cursor|mouse|pointer))[?.!]*$/i.test(text))
    return {kind:'local',goal:'Check what I am pointing at',local:{screen:true}};
  // A short title can correct a failed YouTube search, but only in the same window.
  const lookup=working.mediaLookup;
  working.mediaLookup=null;
  if(lookup&&working.task?.phase==='failed'&&Date.now()-lookup.at<90000&&
      recentTarget()?.target===lookup.window&&!working.visualChoice&&/^window:\d+:\d+$/.test(lookup.window)){
    const title=text.replace(/^(?:no[, ]+)?(?:i meant |the title is |it's called |it’s called )/i,'').trim();
    const explicitTitle=title!==text;
    const terms=new Set(String(lookup.phrase).toLowerCase().split(/\s+/));
    const overlap=title.toLowerCase().split(/\s+/).some(t=>t.length>=4&&terms.has(t)&&!['song','music','play','video','youtube','that','this','from','with'].includes(t));
    if((explicitTitle||overlap&&/^(?:in |on |the |a )/i.test(title))&&/^[\p{L}\d '’.-]{1,90}$/u.test(title)&&
       !/\b(?:then|open|close|send|delete|click|press|stop|cancel|pause|play|instead|search|switch|browser|window|screen)\b/i.test(title)){
      awaitingTarget=null;
      const corrected='play '+title+' on this page';
      return {kind:'workflow',goal:corrected,playbook:'youtube',steps:[{...plannedStep('interact',lookup.window),goal:corrected}]};
    }
  }
  // Resolve named editors before a recent conversation can supply the target.
  const editorPlan=explicitEditorPlan(goal);
  if(editorPlan)return editorPlan;
  const local=localTaskFields(text);
  // A local operation already has a permission and execution path. Only an
  // explicit player reference should follow a previously bound media window.
  const bound=working.screenSubject?.window&&['video','song','playlist','mix','live'].includes(working.screenSubject.type)&&/^(?:pause|resume|unpause|play) (?:it|that|this)$/i.test(text);
  // For short playback follow-ups, the current visible browser page is more
  // reliable than the Windows media session on systems without one (or when
  // the player does not publish a session). Keep system volume on its native path.
  const recent=recentTarget(),browserPlayback=recent?.site&&['pause','resume','next','previous'].includes(local.playback)?recent:null;
  const remembered=memoryIntent(raw,text,!!local.playback||!!local.screen||!!local.frame||!!local.exp||!!bound);
  if(remembered)return {kind:'memory',goal,remembered};
  if(bound)return {kind:'memory',goal,remembered:{observe:working.screenSubject.window}};
  if(browserPlayback)return {kind:'memory',goal,remembered:{observe:browserPlayback.target}};
  if(/^(?:what does (?:that|it|this) mean|explain (?:that|your last (?:reply|answer))|say that more simply)$/i.test(text)){
    const last=dialogue.messages.at(-1);
    if(working.at&&last?.role==='assistant')return {kind:'explain',goal,review:review?.message===last?review:null,reply:short(last.content,1200)};
    return {kind:'memory',goal,remembered:{reply:'Which message or phrase would you like me to explain?'}};
  }
  if(!Object.values(local).some(Boolean)){
    const clarification=clarifyRequest(text,goal,pending);
    if(clarification)return clarification;
  }
  if(/^why (?:isn['\u2019]?t|is not) (?:this|that|it) working$/i.test(text))
    return {kind:'memory',goal,remembered:{reply:working.task?.phase==='failed'&&working.task.error?
      'The last task stopped because '+short(working.task.error,220):'Which app or step is giving you trouble?'}};
  if(/^(?:make (?:it|this|that) (?:smaller|bigger)|do (?:it|that) for me)$/i.test(text))
    return {kind:'memory',goal,remembered:{reply:/^make/i.test(text)?'Do you mean the window, the text size, or the page zoom?':'Which action would you like me to take?'}};
  if(Object.values(local).some(Boolean))return {kind:'local',goal,local};
  if(asksForWords(text))return {kind:'general',goal};
  const note=noteRequest(text);
  if(note)return {kind:'intent',steps:[plannedStep('note',note)],goal};
  const pictureTopic=pictureSearchTopic(text);
  if(pictureTopic)return {kind:'intent',steps:[plannedStep('pictures',pictureTopic)],goal};
  if(webResearchRequest(text))return {kind:'research',goal};
  const resolved=window.sophiaMemory?.resolveText(text)||text;
  return routeTaskRequest(resolved,goal,local);
}

function taskClauses(text,boundary){
  const masked=text.replace(/"[^"]*"|“[^”]*”|‘[^’]*’|(?<!\w)'[^']*'(?!\w)/g,s=>'_'.repeat(s.length));
  if(/["“”‘]|(?:^|\s)'/.test(masked))return null;
  const parts=[];
  let start=0;
  for(const match of masked.matchAll(boundary)){
    parts.push(text.slice(start,match.index).trim());
    start=match.index+match[0].length;
  }
  parts.push(text.slice(start).trim());
  return parts;
}

// Plan a complete sequence before a single-app adapter can consume its tail.
// Only split outside quoted titles. Preserve the user's spelling inside each step.
function appSequence(text,goal){
  if(!/^(?:open|launch|bring up|focus|switch to|visit|go to)\s/i.test(text))return null;
  const boundary=/(?:\s*[,;]\s*(?:(?:and then|then|and|after that)\s+)?|\s+(?:and then|then|and|after that)\s+)(?=(?:please\s+)?(?:open|launch|bring up|visit|go to|switch to|focus|restore|minimi[sz]e|maximi[sz]e|close|play|search for|click|press)\s)/gi;
  const parts=taskClauses(text,boundary);
  if(!parts||parts.length<2)return null;
  const clarify=reply=>({kind:'desktop',goal,route:{reply}});
  if(parts.length>16)return clarify('Please split this into tasks of up to 16 steps.');
  const steps=[];
  let app='',windowName='';
  for(const raw of parts){
    const part=raw.replace(/^please\s+/i,'');
    const command=/^(open|launch|bring up|visit|go to|switch to|focus|restore|minimi[sz]e|maximi[sz]e|close)\s+(.+)$/i.exec(part);
    if(command){
      const verb=command[1].toLowerCase();
      let name=command[2].trim();
      if(/^(?:it|that app|that window|this window)$/i.test(name)){
        if(!windowName)return clarify('Which app or window do you mean by “'+name+'”? Please name it in the request.');
        name=windowName;
      }
      // Leave descriptions, conditions and non-window actions to the full router.
      if(!/^[\p{L}\d][\p{L}\d .+-]{0,64}$/u.test(name)||/\b(and|then|if|unless|before|after|except|or|but|without|to|with|for|all|every)\b/i.test(name))return null;
      const opening=/^(open|launch|bring up)$/.test(verb);
      const site=/^(visit|go to)$/.test(verb);
      if(site&&!Object.hasOwn(websites,name.toLowerCase())&&!name.includes('.'))return null;
      const frame=opening&&requestedFrame(part);
      const step=frame?plannedStep('frame',frame):plannedStep(site?'navigate':opening?'open':verb,name);
      steps.push(step);
      app=/^(open|navigate|focus)$/.test(step.op)?name.toLowerCase():'';
      windowName=/^(open|focus|restore|minimize|maximize)$/.test(step.op)?step.target:'';
      continue;
    }
    const prior=steps.at(-1);
    const bound=prior?.useOpenedWindow||['open','focus'].includes(prior?.op);
    const inherited=prior?.useOpenedWindow?prior.target:windowName;
    const control=/^(?:click|press) (.+?) in (.+)$/i.exec(part);
    if(!control&&/^(?:click|press) /i.test(part)){
      // Inherit only a verified window. Leave conditional or qualified commands intact.
      if(!bound||!inherited||!/^(?:click|press) [\p{L}\d][\p{L}\d .+-]{0,55}$/iu.test(part)||
         /\b(?:if|unless|and|or|after|before|on|in|from|when|without|then|except|until)\b/i.test(part))return null;
      steps.push({...plannedStep('interact',inherited),goal:part,useOpenedWindow:true,label:(inherited==='active'?'Browser':inherited)+' · '+part});
      app='';
      continue;
    }
    if(control){
      const target=/^(it|that app|that window)$/i.test(control[2])?windowName:control[2];
      if(!target)return clarify('Which window contains “'+control[1]+'”? Please name it in the request.');
      const useOpenedWindow=target===windowName&&bound;
      steps.push({...plannedStep('interact',target),goal:part,useOpenedWindow,label:target+' · '+part});
      app='';windowName=target;
      continue;
    }
    if(!/^(?:play|search for) /i.test(part))return null;
    if(app==='roblox'||/\bon roblox$/i.test(part))return null;
    if(!/^(youtube|spotify)$/.test(app)&&/^play /i.test(part)&&!/(?: on | in )/i.test(part))return clarify('Which app should play this? Please include its name in the request.');
    if(!/^(youtube|spotify)$/.test(app)||/\b(?:on|in) (?:youtube|spotify|netflix|opera|chrome)\b/i.test(part))return null;
    // For an explicit new YouTube visit, load named results in the first navigation.
    // Keep references, aliases and relative choices on the ordinary resolver path.
    const named=/^play (?:(?:the |a )?(?:song|video|music|track) (?:(?:called|named|titled) )?)?([\p{L}\d][\p{L}\d '’!-]{1,99})$/iu.exec(parts.length===2?part.replace(/^(play (?:.*? )?)["“]([^"“”]+)["”]$/i,'$1$2'):part);
    if(named)named[1]=named[1].replace(/\bthree d (?=model|print|art|animation|design)/ig,'3D ');
    if(app==='youtube'&&prior.op==='navigate'&&prior.target==='https://www.youtube.com/'&&named&&
       !/\b(?:visible|showing|shown|screen|page|title|thumbnail|my|this|that|it|here|there|first|second|last|next|other|previous|yesterday|earlier|again|some|anything|playlist|mix|random|from|then|if|unless|before|after|without|password|token|secret|email|address|account)\b/i.test(named[1])&&
       !/^(?:a |the )?(?:music|song|video|track)s?$/i.test(named[1])&&
       typeof hasSavedYoutubeTitle==='function'&&!hasSavedYoutubeTitle(named[1])){
      const url=youtubeResultsUrl(named[1]);
      steps[steps.length-1]={...plannedStep('navigate',url),label:'Search YouTube for '+named[1]};
    }
    const target=steps.at(-1).op==='navigate'?'active':windowName;
    steps.push({...plannedStep('interact',target),goal:part,useOpenedWindow:true,label:app+' · '+part});
    app='';
  }
  return {kind:'workflow',steps,goal};
}

// Words that point at something on this computer, so a question can still be about the screen.
const onScreen=/\b(?:screens?|monitors?|windows?|tabs?|pages?|browser|website|desktop|taskbar|buttons?|links?|menu|popup|results?|(?:this|that|the|my) (?:app|file|folder|video|song|playlist))\b/i;
// A question about the world or an app ("why do people watch horror movies", "is Spotify free") is for
// the AI, not for the agent that controls windows. "On YouTube" or "in Discord" still means look there.
function asksTheAI(text){
  return /^(?:what|why|who|whose|when|where|which|how|is|are|was|were|does|did|should|tell me (?:about|why|how|what|who|when|where)|explain)(?:[\u2019\x27]s|[\u2019\x27]re)?\b/i.test(text)
    &&!onScreen.test(text)&&!/\b(?:on|in|from) (?:my |the )?(?:youtube(?: music)?|spotify|netflix|discord|roblox|minecraft|gmail|outlook|instagram|twitch|reddit|disney\+?|prime(?: video)?)\b/i.test(text)
    &&!/\b(?:i|he|she|we) (?:was|were) (?:watching|playing|listening)\b/i.test(text);
}
// Whether the text itself is an order to do something in a window, rather than a sentence that
// happens to contain a word like open, play or message.
function ordersTheComputer(text){
  const verb=/\b(?:open|launch|find|search|play|pause|resume|click|press|type|scroll|read|check|close|focus|send|message|join|enter|watch|look at)\b/i;
  if(!verb.test(text))return false;
  if(onScreen.test(text))return true;
  const order=/^(?:(?:please|now|then|and|so|ok(?:ay)?|hey|just|go ahead and|i (?:want|need) you to|let[\u2019\x27]?s)[, ]+)*(\S+)/i.exec(text);
  // "Check my grammar: …" and "read me a story" ask for words, not for a window.
  return !!order&&(verb.test(order[1])||/^look$/i.test(order[1]))&&!/:\s/.test(text)&&!/^\S+ me (?:a|an|some)\b/i.test(text)&&!/^\S+ \S+ (?:is|are|was|were)\b/i.test(text);
}

// A website address, but not a file name such as notes.txt or node.js.
const siteAddress='(?<![\\w@./-])((?:https?:\\/\\/[^\\s,]+|(?![\\w.-]+\\.(?:txt|pdf|docx?|xlsx?|pptx?|csv|json|xml|md|log|js|ts|py|cs|rs|css|html?|exe|zip|png|jpe?g|gif|mp[34]|wav)(?![\\w./-]))(?:[\\w-]+\\.)+[a-z]{2,}(?:\\/[^\\s,]*)?))(?![\\w@-])';
const siteQuestions=[
  // "Check example.com and say when they open", "go to example.com to see if they deliver".
  new RegExp('^(?:check|open|visit|read|see|go (?:on|to)|look (?:at|on)|have a look at) (?:(?:the|their|my|this) )?(?:(?:website|site|page|shop|store) )?(?:(?:at|on) )?'+siteAddress+'(?: (?:website|site|page))?(?:,? (?:and then|and|then|to)|,) (?:please )?(?:tell me|say|let me know|see|check|find|look for|get(?: me)?|give me|read|summari[sz]e|explain|work out)\\b','i'),
  // "Check if example.com is down".
  new RegExp('^(?:check|see|find out|look up) (?:if|whether|when|what|who|where|how|which|why)\\b.*'+siteAddress,'i'),
];
// Looking something up on a site the user named. A request that also does something there, or tells
// someone else, is not only a question, so it keeps its own route.
function asksAboutSite(text){
  const site=siteQuestions.map(question=>question.exec(text)?.[1]).find(Boolean);
  // YouTube, Netflix and the like have their own steps.
  const book=site&&typeof matchedPlaybook==='function'?matchedPlaybook('open '+site):null;
  return !!site&&(!book||book.id==='browser')&&!/(?:\b(?:and|then)|[,;]) (?:then |please )?(?:click|press|tap|type|write|enter|fill|scroll|play|pause|watch|log ?in|sign (?:in|up)|buy|order|book|add|send|message|text|dm|email|post|share|reply|download|save|open|launch|close|go to|visit|switch|(?:tell|let|give) (?!me\b))/i.test(text);
}
// The chat loop reads the page and answers from it. It is off by default, and needs an AI that may use Moon's tools.
function loopAnswersSite(text){
  return asksAboutSite(text)&&typeof chatLoopOn==='function'&&chatLoopOn()&&!conversationPdf&&!window.sophiaScreenShare?.active()&&!!selectedAI().request.model;
}

// A literal belongs to the user. Never take text from a generated plan or
// break a quoted line at an action word. Leave drafting and editing to the AI.
function notepadLine(part){
  const match=/^(?:open|launch|bring up) (?:the )?note\s*pad(?:\s*[,;]\s*|\s+)(?:(?:and then|then|and)\s+)?(?:please\s+)?(?:write|type|enter)\s+(.+)$/i.exec(part);
  if(!match)return null;
  let value=match[1].trim();
  // In “write that I need…” that introduces the requested sentence rather
  // than belonging to the text itself. Remove only this unambiguous prefix.
  if(/^that\s+(?=(?:i|we|you|he|she|they)\b)/i.test(value))value=value.replace(/^that\s+/i,'');
  const quoted=/^(?:"([^"]+)"|“([^”]+)”|'(.+)'|‘(.+)’)[.!?]?$/.exec(value);
  if(quoted)return quoted.slice(1).find(Boolean);
  if(/^["'“‘]|^(?:me |us |an? |the |some |something |it\b|this\b|that\b|what |about |into |in (?:the|my) )/i.test(value)||
     /\b(?:if|unless|before|after|instead)\b|(?:[,;]|\b(?:and|then|also))\s*(?:then\s+)?(?:\b(?:open|launch|go|visit|play|save|send|post|submit|close|press|click|delete|move|copy|paste|write|type|add|make|set|start|calculate|run|search|email)\b)/i.test(value))return null;
  return value;
}
function notepadCompanionStep(part){
  if(/^(?:open|launch|bring up|visit|go to) (?:www\.)?youtube(?:\.com)?[.!?]?$/i.test(part))
    return plannedStep('navigate','https://www.youtube.com/');
  if(/^(?:open|launch|bring up) /i.test(part)){
    const frame=typeof requestedFrame==='function'&&requestedFrame(part.replace(/[.!?]$/,''));
    if(frame)return plannedStep('frame',frame);
    const app=notepadCompanionApp.exec(part);
    if(app)return plannedStep('open',app[1]);
  }
  const note=/^(?:add|make|take|create) (?:me )?a note(?: for me)?(?: to| saying| that)?\s*[:,]?\s+(.+)$/i.exec(part);
  if(note&&!/\b(?:then|and|also) (?:set|open|send|play|close|remind|start)\b/i.test(note[1]))return plannedStep('note',note[1]);
  const math=/^(?:calculate|compute|(?:make|do) (?:the |a )?(?:calculation|calcule))\s+(.+)$/i.exec(part);
  if(math){
    const expression=compactTimesExpression(math[1].replace(/[.!?]$/,''));
    if(expression){
      if(typeof calculate==='function')calculate(expression);
      return plannedStep('calculate',expression);
    }
  }
  const command=part.replace(/[.!?]$/,'');
  const timer=timerClause.exec(command)||/^(?:set|start|create|make|put|add) (?:a |the )?(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?) timer$/i.exec(command);
  if(timer&&!timer[3])return plannedStep('timer',String(timerMinutes(timer)));
  return null;
}
const notepadCompanionApp=new RegExp('^(?:open|launch|bring up) (?:the )?('+knownApps+')[.!?]?$','i');
const timerClause=/^(?:set|start|create|make|put|add) (?:a |the )?timer (?:for|of|to) (\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)(?:(?:\s*,\s*|\s+(?:and then|then|and)\s+)(.+))?$/i;
function timerMinutes(match){
  const unit=match[2].toLowerCase();
  return Number(match[1])*(unit.startsWith('h')?60:unit.startsWith('s')?1/60:1);
}

function explicitEditorPlan(goal){
  if(typeof plannedStep!=='function'||!goal||!/note\s*pad/i.test(goal))return null;
  const source=(typeof requestLead==='function'?requestLead(goal):goal).trim()
    .replace(/[.,]?\s+(?:don['’]t|do not) send(?: or submit)?(?: it| anything)?[.!]?$/i,'');
  const suffix=/^(?:type|write|enter)\s+(?:exactly\s*:?\s+)?(.+?)\s+(?:in|into)\s+(?:the\s+)?note\s*pad(\+\+)?(?: document| window)?[.!?]?$/i.exec(source);
  const prefix=/^(?:open|launch) (?:the )?note\s*pad(\+\+)?(?: and create a (?:new |blank )?document)?[.,;]?\s+(?:(?:and then|then|and) )?(?:type|write|enter) exactly\s*:?\s+(.+?)(?: and leave the document open[.!]?)?$/i.exec(source);
  if(!suffix&&!prefix)return null;
  const literal=(suffix?suffix[1]:prefix[2]).trim();
  const line=notepadLine('open Notepad write '+literal);
  if(line!==literal&&/^that\s/i.test(literal))return null;
  if(!line||line.length>1500||/[\x00-\x1f\x7f]/.test(line))return null;
  if(suffix?suffix[2]:prefix[1]){
    const app='Notepad++';
    return {kind:'workflow',goal,steps:[plannedStep('open',app),
      {...plannedStep('interact',app),useOpenedWindow:true,
       goal:'In Notepad++ create a new blank document, type exactly '+JSON.stringify(line)+' once and leave it open.'}]};
  }
  // Plain "type ... in Notepad" targets the existing document.
  if(suffix&&!/^(?:type|write|enter)\s+exactly\s*:?\s+/i.test(source))
    return {kind:'workflow',goal,steps:[{...plannedStep('interact','Notepad'),goal}]};
  return {kind:'workflow',goal,steps:[plannedStep('open','Notepad'),
    {op:'type-field',kind:'Manage windows',label:'Write and verify text in Notepad',target:'Notepad||'+line}]};
}

function notepadSequence(text,goal){
  const editorPlan=explicitEditorPlan(text);
  if(editorPlan)return {...editorPlan,goal};
  if(!/\b(?:open|launch|bring up) (?:the )?note\s*pad\b/i.test(text)||!/\b(?:write|type|enter)\b/i.test(text))return null;
  const boundary=/(?:\s*[,;]\s*(?:(?:and then|then|and|after that)\s+)?|\s+(?:and then|then|and|after that)\s+)(?=(?:please\s+)?(?:open|launch|bring up|visit|go to|make|do|add|take|create|set|start|put|calculate|compute)\s)/gi;
  const parts=taskClauses(text,boundary);
  if(!parts)return null;
  const steps=[];
  let wrote=false;
  for(const raw of parts){
    const part=raw.replace(/^please\s+/i,'');
    const line=notepadLine(part);
    if(line!=null){
      if(!line.trim()||line.length>1500||/[\x00-\x1f\x7f]/.test(line))return null;
      steps.push(plannedStep('open','Notepad'),{op:'type-field',kind:'Manage windows',
        label:'Write and verify text in Notepad',target:'Notepad||'+line});
      wrote=true;
    }else{
      const step=notepadCompanionStep(part);
      if(!step)return null;
      steps.push(step);
    }
    if(steps.length>16)throw Error('Split this into jobs of up to 16 steps.');
  }
  return wrote?{kind:'workflow',goal,steps}:null;
}

// Run a leading timer through Moon before routing the rest of a compound task.
// Otherwise a timer-first request falls through to the active-window agent,
// which can mistake the duration for something to search for in the browser.
function timerFirstCompound(text,raw){
  const match=timerClause.exec(text);
  if(!match?.[3])return null;
  const minutes=timerMinutes(match);
  if(!(minutes>0&&minutes<=1440))return {kind:'invalid',goal:raw,error:new Error('Set a timer for up to 24 hours.')};
  const remainder=match[3].trim();
  const next=routeTaskRequest(remainder,remainder,localTaskFields(remainder));
  let restSteps=[];
  if(next.kind==='workflow')restSteps=next.steps;
  else if(next.kind==='intent')restSteps=next.steps;
  else if(next.kind==='desktop'){
    if(next.route?.steps)restSteps=next.route.steps;
    else if(next.route?.step)restSteps=[next.route.step];
  }else if(next.kind==='general-agent'||next.kind==='playbook'){
    const step=plannedStep('interact',next.target||globalThis.moonBrowser?.name||'Opera GX');
    step.goal=remainder;
    restSteps=[step];
  }
  if(!restSteps.length)return null;
  return {kind:'workflow',goal:raw,playbook:next.playbook||null,steps:[plannedStep('timer',String(minutes)),...restSteps]};
}

function routeTaskRequest(text, raw=text, fields=localTaskFields(text)){
  const local=Object.values(fields).some(Boolean)||
    /^(?:graph|plot|draw (?:the |a )?graph|show me (?:a |the )?graph|show (?:me )?(?:some |a |an )?(?:pictures?|photos?|images?))/i.test(text)||
    /^(?:(?:show|open|check|display|graph)(?: me)? (?:my |the )?)?(?:token|api|claude) (?:usage|spend|costs?)/i.test(text)||
    /^(?:what(?:['’]s| is) (?:the |my )?(?:current |local )?time|what time is it|check (?:my |the )?(?:pc )?clock|tell me (?:the |my )?time)/i.test(text);
  if(local)return {kind:'local',goal:raw,local:fields};
  if(asksTheAI(text))return {kind:'general',goal:raw};
  if(typeof plannedStep==='function'){
    // requestBody and speech normalization may strip punctuation or alter spelling.
    const literalSource=typeof requestLead==='function'?requestLead(raw):text;
    try{
      const writing=notepadSequence(literalSource,raw);
      if(writing)return writing;
    }catch(error){return {kind:'invalid',goal:raw,error};}
  }
  const timed=timerFirstCompound(text,raw);
  if(timed)return timed;
  // "Remind me in an hour to close the window" is a reminder, not something to do now.
  if(/^remind me\b/i.test(text))return {kind:'general',goal:raw};
  if(loopAnswersSite(text))return {kind:'general',goal:raw};
  // Without the loop, look in the browser, not in whichever window is in front. "Open example.com and read it" stays a direct step.
  if(asksAboutSite(text)&&!conversationalIntent(text))return {kind:'general-agent',goal:raw,target:globalThis.moonBrowser?.name||'Opera GX'};
  if(typeof plannedStep==='function'&&typeof websites!=='undefined'&&typeof requestedFrame==='function'){
    try{
      const sequence=appSequence(text,raw);
      if(sequence)return sequence;
    }catch(error){return {kind:'invalid',goal:raw,error};}
  }
  const stream=typeof parseStreamingTask==='function'?parseStreamingTask(raw):null;
  if(stream)return {kind:'playbook',playbook:stream.app,task:stream,goal:raw,target:(globalThis.moonBrowser?.name||'Opera GX')};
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
    try{
      const steps=workflowSteps(text);
      if(steps?.some(step=>step.op==='open'&&typeof openTargetHasFollowupAction==='function'&&openTargetHasFollowupAction(step.target)))
        return {kind:'general',goal:raw};
      if(steps)return {kind:'workflow',steps,goal:raw,playbook:book?.id||null};
    }
    catch(error){
      const opened=/^(?:open|launch|start|focus|switch to)\s+(.+?)(?:\s+(?:and|then)\b|[,;]|$)/i.exec(text);
      return {kind:'general-agent',playbook:book?.id||null,goal:raw,target:book?playbookTarget(book):opened?.[1]?.trim()||interpretation?.target_app||recentTarget()?.target||'active',fallbackReason:String(error.message||error)};
    }
  }
  if(book&&book.id!=='roblox'&&/\b(open|visit|search|find|play|pause|resume|next|skip|click|scroll|watch|stream)\b/i.test(text))
    return {kind:'playbook',playbook:book.id,goal:raw,target:playbookTarget(book)};
  if(book)return {kind:'playbook',playbook:book.id,goal:raw,target:playbookTarget(book)};
  if(ordersTheComputer(text)){
    return {kind:'general-agent',playbook:book?.id||null,goal:raw,target:interpretation?.target_app||recentTarget()?.target||'active'};
  }
  return {kind:'general',goal:raw};
}

// Keep the window that the open step actually verified, including when a
// pause saves the pending write. An unrelated Notepad must never receive it.
function bindNotepadLaunch(steps,invoke){
  return async(command,args)=>{
    const plan=working.plan;
    const result=await invoke(command,args);
    if(command==='launch'&&args.operation===null&&args.target==='Notepad'&&plan&&plan===working.plan){
      const index=plan.next+1,write=steps[index];
      if(write?.op==='type-field'&&write.target.startsWith('Notepad||')&&/^window:\d+:\d+$/.test(result)){
        write.target='Notepad|'+result+'|'+write.target.slice('Notepad||'.length);
        plan.steps[index].target=write.target;
      }
    }
    return result;
  };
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
    if(r.closeApps){await closeAppGroup(r.closeApps);return true;}
    if(r.saveGroup){await saveOpenAsGroup(r.saveGroup);return true;}
    if(r.ask){awaitingTarget={task:route.goal,at:Date.now(),remaining:[]};storeWorking();turn('assistant',r.ask);return true;}
    if(r.step){await runJob([r.step]);return true;}
  }
  if(route.kind==='intent'){cancelWorkflow();await runJob(route.steps);return true;}
  if(route.kind==='workflow'){
    const writes=route.steps.some(step=>step.op==='type-field'&&step.target.startsWith('Notepad||'));
    await runJob(route.steps,0,writes?bindNotepadLaunch(route.steps,native):undefined);
    return true;
  }
  if(route.kind==='general-agent'){
    if(route.playbook)working.playbook=route.playbook;
    if(route.fallbackReason)saveStep('Router fallback','Request parser could not express the complete task · general agent selected · '+route.fallbackReason,'',null,{method:'router',fallback:'general-agent'});
    const step=plannedStep('interact',route.target);step.goal=route.goal;
    await runJob([step]);return true;
  }
  if(route.kind==='invalid'){turn('assistant',String(route.error?.message||route.error));return true;}
  return false;
}
