'use strict';
const mailProvider=byId('mail-provider');
mailProvider.value=localStorage.getItem('mail-provider')||'gmail';
mailProvider.onchange=()=>localStorage.setItem('mail-provider',mailProvider.value);
segmented(mailProvider);
const websites={roblox:'https://www.roblox.com',netflix:'https://www.netflix.com',instagram:'https://www.instagram.com/',reddit:'https://www.reddit.com/',gmail:'https://mail.google.com/',outlook:'https://outlook.live.com/mail/',...aliases};
// "+10|call mom" (minutes from now) or "2026-12-24T09:00|call mom" (local time).
function reminderRequest(target){
  const [,when,text]=/^\s*([^|]+?)\s*\|\s*(\S.*)$/.exec(target)||[];
  let at=NaN;
  if(/^\+\d+(?:\.\d+)?$/.test(when||''))at=Date.now()+Number(when)*60000;
  else if(/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::00)?$/.test(when||'')){const date=new Date(when);if(date.getDate()===Number(when.slice(8,10)))at=date.getTime();}
  if(!(at>Date.now()&&at<Date.now()+2*366*86400000))throw Error('When should I remind you, and about what?');
  return {at,text:text.trim()};
}
// The whole plan is checked before any step runs. A message draft is a question, so nothing may follow it.
function userGoalExcerpt(goal,request){
  if(typeof goal!=='string'||!goal.trim()||goal.length>512||/[\u0000-\u001f]/.test(goal))return false;
  if(!/^(?:open|launch|type|write|enter|click|press|send|message|play|pause|resume|set|add|create|search|navigate|visit|run|close|focus|download|save|copy|delete|move|select|choose|pick|start|stop|switch to|go to|go on|find|locate|upload|attach|install|connect|join|edit|rename|scroll|refresh|reload|toggle|turn on|turn off|save as|fill|submit|post|buy|order|make|opening|typing|writing|sending|playing|searching|downloading|saving|uploading|read|check|inspect|look|describe|tell me|what|why|who|whose|when|where|which|how)\b/i.test(goal.trim()))return false;
  const words=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  const source=words(request),excerpt=words(goal);let next=0;
  if(!source.length||!excerpt.length)return false;
  for(const word of excerpt){const found=source.indexOf(word,next);if(found<0)return false;next=found+1;}
  return true;
}
function plannedSteps(rows,request=''){
  if(rows.some((row,i)=>row.operation==='message'&&i<rows.length-1))throw Error('I can prepare one message at a time. Which one first?');
  return rows.map(row=>{
    const step=plannedStep(row.operation,row.target);
    if(step.op==='interact'&&userGoalExcerpt(row.goal,request))step.goal=row.goal.trim();
    return step;
  });
}
function openTargetHasFollowupAction(target){
  return /(?:\s+|[,;]\s+)(?:(?:and\s+)?(?:then\s+)?)?(?:write|type|enter|click|press|send|play|pause|set|add|create|read|search|navigate|visit|run|import|export|close|focus|open|launch|go|download|save|copy|delete|move|select|start|stop|check|look|find|use|make)\b/i.test(target);
}
function websiteAddressTarget(target){
  const value=String(target||'').trim();
  if(/^(?:https?:\/\/|www\.)/i.test(value))return true;
  return /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}(?::\d+)?(?:[/?#][^\s]*)?$/i.test(value)&&!/\.(?:exe|lnk|bat|cmd|ps1)$/i.test(value);
}
function plannedStep(operation,target){
  if(['timer','media','game'].includes(operation))target=target.trim().toLowerCase();
  if((operation==='open'||operation==='interact'&&!String(target||'').includes('|'))&&openTargetHasFollowupAction(target))throw Error('The app target includes another action. Keep only the app or window name there, then put the requested action in a separate step.');
  const step=(op,kind,label,value=target)=>({op,kind,label,target:value});
  if(operation==='close-frame'){
    const key=toolName(target);
    if(!key||!openTools.has(key))throw Error('That tool tab is already closed.');
    return step('close-frame',null,'Close '+key,key);
  }
  if(operation==='frame'||operation==='open'&&frameNames.some(n=>n.toLowerCase()===target.toLowerCase())){
    const name=target.toLowerCase().replace(/^chess puzzles$/,'chess');if(!frameNames.some(n=>n.toLowerCase()===name))throw Error('Unknown Moon frame.');
    return {...step('frame',null,'Show '+name,name),puzzles:target.toLowerCase()==='chess puzzles'};
  }
  if(['calculate','graph','clock','usage'].includes(operation))return step(operation,null,'Show '+operation);
  if(operation==='pictures')return step('pictures','Open apps','Find pictures');
  if(operation==='media'){if(!/^(?:next|previous|pause|resume|volume-(?:up|down|set-(?:100|\d{1,2})))$/.test(target))throw Error('Unknown player action.');return step('media','Media',target);}
  // Moon's own tools, checked here before any step runs. They ask for nothing the typed commands do not.
  if(operation==='timer')target=target.replace(/^(\d+(?:\.\d+)?)\s*min(?:ute)?s?$/,'$1');
  if(operation==='timer'){
    if(!/^(?:stop|pause|resume)$/.test(target)&&!(/^\d+(?:\.\d+)?$/.test(target)&&Number(target)>0&&Number(target)<=1440))throw Error('Set a timer for up to 24 hours.');
    return step('timer',null,/^\d/.test(target)?'Set a timer':target+' timer');
  }
  if(operation==='note')return step('note',null,'Add a note');
  if(operation==='reminder'){reminderRequest(target);return step('reminder',null,'Set a reminder');}
  if(operation==='message'){
    const split=target.indexOf('|');if(split<1||!target.slice(split+1).trim())throw Error('Who should I message, and what should I say?');
    return step('message',null,'Write a message draft');
  }
  if(operation==='game'){if(!['wordle','snake','minesweeper','typing'].includes(target))throw Error('I don’t have that game.');return step('game',null,'Open '+target);}
  if(['type-field','press-control'].includes(operation))return step('interact','Manage windows','Inspect requested window',target.split('|')[0]);
  // A model sometimes returns "opera | <description>" in the target field.
  // Never run the appended prose. Execution keeps the original user goal.
  if(operation==='interact'&&target.includes('|')){
    const name=target.split('|',1)[0].trim();
    if(!/^(?:opera(?: gx)?|(?:google )?chrome|(?:microsoft )?edge|brave|spotify|discord|window:\d+:\d+)$/i.test(name))throw Error('Use one app name for this step.');
    target=/^(?:opera(?: gx)?|(?:google )?chrome|(?:microsoft )?edge|brave)$/i.test(name)?(globalThis.moonBrowser?.name||'Opera GX'):name;
  }
  if(operation==='interact'||operation==='move-display')return step(operation,'Manage windows',operation==='interact'?'Inspect '+target:'Move window');
  if(operation==='read-page')return step('read-page','Open apps','Read visible text on '+new URL(target).hostname);
  if(operation==='join')return step('join','Open apps','Request Roblox join · '+target);
  if(operation==='netflix')return step('interact','Manage windows','Continue watching on Netflix',(globalThis.moonBrowser?.name||'Opera GX'));
  if(operation==='inbox'){
    const provider=['gmail','outlook'].includes(target.toLowerCase())?target.toLowerCase():mailProvider.value;
    return step('inbox','Open apps','Check '+(provider==='gmail'?'Gmail':'Outlook')+' for unread mail',provider);
  }
  if(operation==='type-field'||operation==='press-control')return step(operation,'Manage windows',operation==='type-field'?'Type in '+target.split('|')[0]:'Click '+target.split('|').slice(1).join('|'));
  if(operation==='navigate'||(operation==='open'&&target.toLowerCase()!=='roblox'&&(Object.hasOwn(websites,target.toLowerCase())||websiteAddressTarget(target)))){
    const url=new URL(websites[target.toLowerCase()]||(/^https?:\/\//i.test(target)?target:'https://'+target));
    if(!['https:','http:'].includes(url.protocol)||!url.host.includes('.')||url.username||url.password)throw Error('Give me a website address.');
    return step('navigate','Open apps','Visit '+url.hostname,url.href);
  }
  return desktopStep(operation,target);
}
let recentGame='';
function netflixContinueRequest(text){
  text=text.replace(/^(?:hey[, ]+)?((?:open|launch|visit) netflix)(?: for me)?\s+(?:on|in|as)\s+/i,'$1, go on ');
  const parts=/^(?:(?:open|launch|visit|go to|go on) netflix[\s,]+(?:(?:and|then)\s+)?)?(?:go (?:on|to)|open|use|select|switch to) (?:my |the )?(?:netflix )?(.+?)(?:\s+(?:and|then)\s+|,\s*)(?:play|resume|continue|put on) (.+)$/i.exec(text);
  if(!parts||!/^(?:what (?:i|he|she) (?:was|is) watching|(?:my |the )?(?:last|latest|recent|most recent) (?:show|series?|episode|thing)(?: (?:i|he|she) (?:watched|was watching))?|continue watching)$/i.test(parts[2]))return null;
  if(!/\bnetflix\b/i.test(text))return null;
  const profile=parts[1].replace(/^(?:profile|account)\s+/i,'').replace(/\s+(?:profile|account)$/i,'').trim();
  return profile&&profile!==parts[1]&&!/[|]/.test(profile)?profile:null;
}
function conversationalIntent(text){
  const netflixProfile=netflixContinueRequest(text);
  if(netflixProfile)return [plannedStep('netflix',netflixProfile)];
  if(/\broblox\b/i.test(text)&&/\b(?:click|press|tap)\b/i.test(text)&&/\bbutton\b/i.test(text))return [plannedStep('interact','Roblox')];
  const mention=/^(?:there['’]s |there is )?(?:a |the )?roblox (?:game|experience) (?:that is )?(?:called|named) ([^.!?]+)$/i.exec(text);
  if(mention)recentGame=mention[1].trim();
  const join=/^(?:(?:no|like)[,\s]+)*(?:(?:there['’]s|there is|i mean|it['’]s|the game is|it is)\s+)?(?:a |the )?roblox (?:game|experience) (?:that is |that['’]s |which is )?(?:called|named)\s+(.+?)[.,!?]*\s+(?:(?:can|could|would|will) you (?:please )?)?(?:join|play|enter) (?:it|that(?: game)?|the game)$/i.exec(text);
  if(join){recentGame=join[1].replace(/^["“]|["”]$/g,'');return [plannedStep('join',recentGame)];}
  if(/^(?:join|play|enter) (?:it|that game|that experience)$/i.test(text))return [plannedStep('join',recentGame)];
  const netflix=/^(?:(?:open|launch) my (?:web\s*)?browser[\s,;]+(?:(?:and|then) )?)?(?:(?:go (?:on|to)|open|visit) netflix[\s,;]+(?:(?:and|then) )?)?(?:go (?:on|to)|select|use|open) (?:my |the )?(?:netflix )?(?:profile|account) (.+?)[,\s]+(?:(?:and|then) )+(?:put(?: on)?|play|resume|continue|go (?:on|to)) (?:what i was watching|my last show)$/i.exec(text);
  if(netflix)return [plannedStep('netflix',netflix[1].trim())];
  if(/^(?:check|read|open|look (?:at|in)|go (?:on|to)) (?:my |the )?(?:(?:gmail|outlook) )?(?:emails?|mail|inbox)\b/i.test(text)&&/\b(?:new|unread|check|read)\b/i.test(text))return [plannedStep('inbox',/\boutlook\b/i.test(text)?'outlook':/\bgmail\b/i.test(text)?'gmail':'default')];
  if(/^(?:go (?:on|to)|open|visit) (?:my |the )?(?:emails?|mail|inbox)$/i.test(text))return [plannedStep('navigate',mailProvider.value)];
  const type=/^(?:type|write) ["“](.+?)["”] (?:into|in) (?:the )?(.+?) (?:field |box )?in (.+)$/i.exec(text);
  if(type&&!type.slice(1).some(s=>s.includes('|')))return [plannedStep('type-field',[type[3],type[2],type[1]].join('|'))];
  if(/^(?:(?:go (?:on|to)|open) (?:my )?instagram (?:and |then )?(?:check|read|tell me)|(?:check|read) (?:my )?instagram (?:messages|inbox|dms))/i.test(text))return [plannedStep('read-page','https://www.instagram.com/direct/inbox/')];
  const page=/^(?:read (?:the (?:text|page) (?:on|at) )?|(?:open|visit|go to) )((?:https:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/[^\s]*)?)(?: and (?:read (?:it|the page)|tell me what(?:['’]s| is) (?:there|on it)))?$/i.exec(text);
  if(page && (/^read /i.test(text)||/\band\b/.test(text)))return [plannedStep('read-page',/^https:/.test(page[1])?page[1]:'https://'+page[1])];
  const social=/^(?:go (?:on|to)|open|visit) (?:my )?instagram(?: (?:dms|messages|inbox))?$/i.exec(text);
  if(social)return [plannedStep('navigate',/ (?:dms|messages|inbox)$/i.test(text)?'https://www.instagram.com/direct/inbox/':'instagram')];
  return null;
}


