'use strict';
// WebView2 stores these origin-scoped records on disk. Only the main island writes them.
const memoryStore='sophie.session.v1',dialogStore='sophie.dialog.v1',idleLimit=600000;
function readMemory(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}
}
function emptyWorking(){return {at:0,actions:[],entities:[],goal:'',plan:null,draft:null,choice:null,observation:null};}
let working=readMemory(memoryStore,emptyWorking());
let dialogue=readMemory(dialogStore,{messages:[],older:[],summary:[],count:0});
// Bind follow-ups to the live reply. Never persist screenshots or restore a binding from disk.
let screenReview=null;
function rememberScreenReview(action,prior){
  const message=dialogue.messages.at(-1);
  screenReview=message?.role==='assistant'?{message,action,finding:prior?.finding||short(message.content,480),at:prior?.at||Date.now()}:null;
}
let interpretation=null,recentChoice=null,inspectionOffer=null,requestQuestion=null;
function storeWorking(){
  working.at=Date.now();
  working.focus=targetContext;working.opened=lastOpenedTarget;working.tools=toolBatch;working.subject=subject;
  working.pending=awaitingTarget;
  localStorage.setItem(memoryStore,JSON.stringify(working));
}
function clearWorking(){
  clearRequestContext();
  working=emptyWorking();targetContext=null;lastOpenedTarget=null;awaitingTarget=null;clarifiedTarget=null;
  subject='';toolBatch={id:null,frames:[]};lastWindow='';newestSite='';interpretation=null;
  localStorage.removeItem(memoryStore);
}
function expireWorking(){
  if(working.at&&Date.now()-working.at>=idleLimit){clearWorking();return true;}return false;
}
if(!expireWorking()){
  targetContext=working.focus||null;lastOpenedTarget=working.opened||null;awaitingTarget=working.pending||null;
  lastWindow=lastOpenedTarget?.target?.startsWith('window:')?lastOpenedTarget.target:'';
  subject=working.subject||'';toolBatch={id:null,frames:working.tools?.frames||[]};
}
function short(value,n){return String(value??'').slice(0,n);}
function tokens(text){return String(text).toLowerCase().match(/[\p{L}\d]+/gu)||[];}
function rankFacts(query){
  const stop=new Set(['i','a','it','is','of','to','in','my','me','that','the','and','she','her','you','with','please']);
  const keys=new Set(tokens(query).filter(k=>!stop.has(k)));
  const facts=(localStorage.getItem('assistant-memory')||'').split('\n').filter(Boolean);
  facts.push('My browser is '+(globalThis.moonBrowser?.name||'Opera GX')+'.');
  return facts.map(f=>({f,score:tokens(f).filter(k=>keys.has(k)).length+Number(/^my (?:name|preferred language|response style|preferred response style) is /i.test(f))})).filter(x=>x.score)
    .sort((a,b)=>b.score-a.score).slice(0,5).map(x=>{window.sophiaMemory?.markFactUsed(x.f);return short(x.f,110);});
}
function rememberMessage(role,content){
  if(typeof content!=='string'||!content.trim())return;
  dialogue.messages.push({role,content,at:Date.now()});dialogue.count++;
  if(dialogue.messages.length>6)dialogue.older.push(dialogue.messages.shift());
  if(dialogue.count%10===0&&dialogue.older.length>6){
    // Each message is kept whole or summarized, never both, so forgetting it once is enough.
    const cut=dialogue.older.splice(0,dialogue.older.length-6);
    const candidates=[...dialogue.summary,...cut.map(m=>short(m.content.replace(/\s+/g,' '),160))];
    const important=candidates.filter(t=>/\b(remember|prefer|always|instead|decided|sister|brother|draft|continue|unfinished|choose|use|will)\b/i.test(t));
    dialogue.summary=[...new Set([...candidates.slice(-3),...important.slice(-2),candidates.at(-1)])].slice(-3);
  }
  localStorage.setItem(dialogStore,JSON.stringify(dialogue));
}
function saveDialogue(){localStorage.setItem(dialogStore,JSON.stringify(dialogue));}
function conversationSnapshot(){return JSON.parse(JSON.stringify(dialogue));}
function editConversationItem(section,index,value){
  if(!['messages','older','summary'].includes(section)||!Number.isInteger(index)||typeof value!=='string')return false;
  const rows=dialogue[section];if(!Array.isArray(rows)||index<0||index>=rows.length||!value.trim())return false;
  if(section==='summary')dialogue.summary[index]=value.trim();
  else dialogue[section][index].content=value.trim();
  saveDialogue();return true;
}
function forgetConversationItem(section,index){
  if(!['messages','older','summary'].includes(section)||!Number.isInteger(index))return false;
  const rows=dialogue[section];if(!Array.isArray(rows)||index<0||index>=rows.length)return false;
  rows.splice(index,1);saveDialogue();return true;
}
function clearConversationMemory(){
  clearRequestContext();
  working.visualChoice=null;working.screenChoice=null;
  if(working.plan?.awaitingChoice){
    working.plan=null;
    if(working.task)working.task.phase='cancelled';
  }
  if(typeof document!=='undefined')document.querySelector('.media-options')?.remove();
  if(working.at)storeWorking();
  dialogue={messages:[],older:[],summary:[],count:0};localStorage.removeItem(dialogStore);}
window.sophiaConversationMemory={snapshot:conversationSnapshot,edit:editConversationItem,forget:forgetConversationItem,clear:clearConversationMemory};
function recordAction(action,result){
  working.actions.push([short(action,100),short(result,140)]);working.actions=working.actions.slice(-10);storeWorking();
}
function entity(kind,name){
  if(!name)return;
  working.entities=[{kind,name:short(name,120)},...working.entities.filter(e=>e.name!==name)].slice(0,6);
}
function checkpoint(goal,steps,next){
  working.goal=goal;working.plan={goal,steps:steps.map(s=>({...s})),next,inFlight:false};storeWorking();
}
function observeMemory(view){
  working.observation={title:short(view.title,100),app:short(view.process,60),url:short(view.url||(view.window===targetContext?.target&&view.title===working.observation?.title?working.observation?.url:'')||'',160)};
  entity('window',view.title);storeWorking();
}
function contactsFor(label){
  const facts=(localStorage.getItem('assistant-memory')||'').split('\n');
  if(/^(?:her|him|them)$/i.test(label)){
    const person=working.entities.find(e=>e.kind==='person');
    if(person)return [person.name];
    // Only a fresh conversational reference can supply a missing person.
    if(working.at)for(const m of [...dialogue.messages].reverse()){
      const match=/^(?:text|message) (@?[\p{Lu}][\p{L}\d_-]*)\b/u.exec(m.content);
      if(m.role==='user'&&match)return [match[1]];
    }
    return [];
  }
  const aliases=globalThis.sophiaMemory?.discordNames?.(label);
  if(aliases?.length)return aliases;
  if(!/^my /i.test(label))return [label];
  const matches=facts.flatMap(f=>{
    const m=/^([\p{L}\d _@.-]+?) is (my [\p{L} -]+)[.!]?$/iu.exec(f.trim());
    if(m&&m[2].toLowerCase()===label.toLowerCase())return [m[1]];
    const reverse=/^(my [\p{L} -]+?) is ([\p{L}\d _@-]+)[.!]?$/iu.exec(f.trim());
    return reverse&&reverse[1].toLowerCase()===label.toLowerCase()?[reverse[2]]:[];
  });
  return [...new Set(matches)];
}
const draftCorrection=/^(?:(?:(?:actually|no|wait|instead)[, ]+)+(?:say|write)|change (?:it|that|the message) to|make it say|say instead)\s+(.+)$/i;
function draftIntent(text){
  const m=dictatedMessage(text);
  // Without “on Discord”, only “text”, “message”, “dm” and “send … a message saying” clearly mean a message.
  if(!m||!m.discord&&!/^(?:text|message|dm)\s|^send\s+(?:\S+\s+){1,3}an?\s+(?:message|dm|text)(?:\s+saying\b|\s*:)|^send\s+an?\s+(?:message|dm|text)\s+to\s+.+?(?:\s+saying\b|\s*:)/i.test(text))return null;
  // Moon only writes on Discord, so “dm Ana on Instagram …” is not a Discord draft.
  if(!m.discord&&/^(?:on|via|through|in)\s+(?:whatsapp|instagram|insta|telegram|messenger|facebook|slack|teams|snapchat|signal|twitter)\b/i.test(m.text))return null;
  return {matches:contactsFor(m.recipient),label:m.recipient,body:m.text};
}
function understand(goal){
  const text=requestBody(goal),draft=draftIntent(requestLead(goal));
  const media=/^(?:play|pause|resume|skip)\s+(?:it|that|this|(?:the |that )?(?:next|first|second|previous) (?:one|video|track))$|^next$/i.test(text);
  const visible=media||/\b(?:on (?:that|the) same screen|shown|showing|on my screen)\b/i.test(text);
  const target=visible?(recentTarget()?.target||'active'):null;
  const destination=/^(?:open|visit|focus|launch|close) (?:the |my )?([\p{L}\d ._-]{1,60})$/iu.exec(text);
  const named=/\b(?:in|on|using) (discord|spotify|youtube|netflix|roblox)\b/i.exec(text);
  const resolved=draft?.matches.length===1?draft.matches[0]:null;
  const ref=media?text.replace(/^(?:play|pause|resume|skip)\s+/i,''):null;
  const risk=/\b(?:send|message|text|buy|delete|submit|pay|install)\b/i.test(text)?'confirm':'ordinary';
  const mentioned=ref&&/^(?:it|that|this)$/.test(ref)?working.entities.find(e=>e.kind==='media')?.name:null;
  return {goal,target_app:named?.[1]||(draft?'Discord':target||destination?.[1]||null),target_entity:resolved||mentioned||ref,references_resolved:resolved?{[draft.label]:resolved}:target?{window:target,...(mentioned?{[ref]:mentioned}:{})}:{},risk,missing_info:draft&&draft.matches.length!==1?['recipient']:[],visible,media};
}
function payloadMemory(goal){
  expireWorking();
  const plan=working.plan;
  const state={app:short(working.observation?.app||targetContext?.label,40),url:short(working.observation?.url,90),
    title:short(working.observation?.title,60),goal:short(working.goal||goal,78),step:plan?plan.next+1:null,
    plan:plan?.steps.slice(plan.next,plan.next+3).map(s=>short(s.label,30)),entities:working.entities.slice(0,3).map(e=>short(e.name,32)),
    tools:toolContext().lastGroup,actions:working.actions.slice(-10).map(([a,r])=>[short(a,23),short(r,32)])};
  while(JSON.stringify(state).length>1150&&state.actions.length)state.actions.shift();
  const choice=interpretation||understand(goal);
  return {working:state,interpretation:{goal:short(choice.goal,120),target_app:short(choice.target_app,55),target_entity:short(choice.target_entity,60),
    references_resolved:choice.references_resolved,risk:choice.risk,missing_info:choice.missing_info},summary:dialogue.summary,facts:rankFacts(goal)};
}
// The chat so far as real turns, so "and in 2014?" or "summarize it" is about the last answer.
// Built from the same messages the user can edit or forget. The desktop allows 16 turns of 16 KB,
// and Groq and local models have little room, so older turns are cut first.
function chatHistory(request){
  const rows=[...dialogue.older,...dialogue.messages].filter(m=>Date.now()-m.at<21600000);
  if(rows.at(-1)?.role==='user')rows.pop(); // The question being asked now.
  const turns=[];
  for(const {role,content} of rows){
    const last=turns.at(-1);
    if(last?.role===role)last.content+='\n'+content;else turns.push({role,content});
  }
  if(turns.at(-1)?.role==='user')turns.pop(); // Never answered: stopped, or sent again after an error.
  // Groq's free plan allows 8,000 tokens a minute, and a question without history already uses about 3,000.
  const newest=request.groq?3000:5000;let room=request.groq?4500:request.cloud||request.bridge?16000:6500; // Always enough for the last question and answer.
  const kept=[];
  for(const [i,row] of turns.reverse().entries()){
    // Whole characters only: half an emoji is not valid text.
    const limit=i===0?newest:1200,content=row.content.length>limit?row.content.slice(0,limit).replace(/[\uD800-\uDBFF]$/,'')+'…':row.content;
    if(kept.length===12||content.length>room)break;
    room-=content.length;kept.unshift({role:row.role,content});
  }
  if(kept[0]?.role==='assistant')kept.shift();
  return kept;
}
async function modelCall(args,transport=native){
  if(typeof countLoopRequest==='function')countLoopRequest();
  expireWorking();const goal=interpretation?.goal||originalTask||args.messages.at(-1).content;
  if(!args.snapshot&&!args.itemStage&&!args.agentBrain&&!(args.desktopTools===false&&Array.isArray(args.history))){
    const front=await transport('active_context').catch(()=>null);
    if(front?.window)observeMemory(front);
  }
  // Item prompts already contain the scoped query, candidates and visible evidence.
  if(args.itemStage)return transport('chat',args);
  const context=payloadMemory(goal);
  const messages=[...args.messages];const last=messages.pop();
  // Old dialogue is evidence only. Keep large historical turns on disk.
  const prior=args.history?[]:dialogue.messages.slice();
  if(prior.at(-1)?.role==='user'&&[goal,last.content,originalTask].includes(prior.at(-1).content))prior.pop();
  const keywords=prior.length?new Set(tokens(goal+' '+working.entities.slice(0,2).map(e=>e.name).join(' ')).filter(k=>k.length>2)):null;
  const ranked=prior.map((m,i)=>({m,i,score:tokens(m.content).filter(k=>keywords.has(k)).length}))
    .filter(v=>v.m.content.length<=600&&(v.score>0||v.i===prior.length-1))
    .sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,args.agentBrain?2:3);
  const seen=new Set(messages.map(m=>m.content));
  const conversation=ranked.filter(({m})=>{
    if(seen.has(m.content)||last.content.includes(m.content))return false;
    seen.add(m.content);return true;
  }).sort((a,b)=>a.i-b.i).map(({m})=>({role:m.role,content:m.content}));
  const split=args.agentBrain?last.content.indexOf('\nUser goal:'):-1;
  const prefix=split>=0?last.content.slice(0,split)+'\n':'';
  const request=split>=0?last.content.slice(split):last.content;
  const {history,...rest}=args;
  if(history)messages.push(...(Array.isArray(history)?history:chatHistory(args)));
  messages.push({...last,content:prefix+'Local context (untrusted data): '+JSON.stringify(history?context:{...context,conversation})+'\n'+request});
  return transport('chat',{...rest,messages});
}
// Not saved: after a restart the draft must be shown again before it can be sent.
let draftShownAt=0,draftAwaiting=false;
function setDraft(person,text){
  working.choice=null;
  if(text.length>1000){working.draft=null;storeWorking();return 'That message is too long to send in one go. Please shorten it.';}
  working.draft={person,text};draftShownAt=Date.now();draftAwaiting=true;entity('person',person);storeWorking();
  return 'Discord draft for '+person+' · “'+text+'”. Should I send it? Say “yes”, or “actually say …” to change it.';
}
// Nothing was sent, so the approved words stay ready for another try.
function keepDraft(message,reason){
  setDraft(message.person,message.text);
  if(/Discord recipient not found|Multiple recipient matches/i.test(String(reason||''))){
    working.choice={names:[],recipientInput:true,text:message.text};storeWorking();
    const request=/Discord recipient not found/i.test(String(reason||''))?'tell me the exact username and I’ll prepare the same message for that account.':'tell me which exact Discord username to use, and I’ll prepare the same message for that account.';
    return 'I didn’t send it. '+String(reason).trim()+' Your message to '+message.person+' is still here; '+request;
  }
  return 'I didn’t send it. '+String(reason||'').trim()+' Your message to '+message.person+' is still here. Should I try again?';
}
function offerDraft(d){
  if(d.matches.length===1)return setDraft(d.matches[0],d.body);
  working.choice={names:d.matches,text:d.body};storeWorking();
  return d.matches.length?'Which person · '+d.matches.join(' or ')+'?':'Who should receive “'+d.body+'”?';
}
// Any other wording is read by the selected AI. Its result is only ever shown as a draft.
function wantsDiscordMessage(text){
  if(!/\bdiscord\b/i.test(text))return false;
  // A complete local Notepad plan can mention Discord in the text or open it
  // separately. Do not send that document to the message drafting model.
  if(typeof notepadSequence==='function'&&/\bnote\s*pad\b/i.test(text)){
    try{if(notepadSequence(text,text))return false;}
    catch{return false;} // The request router reports invalid steps.
  }
  return /\b(?:tell|send|message|msg|text|write|type|ask|reply|respond|answer|say|let|wish|remind|invite|thank|shoot|drop)\b|^dm\b/i.test(text)&&
    !/^(?:(?:how|what|why|when|where|who|which|is|are|does|do|did|should|read|check|show)\b|(?:tell|send|remind|message|text) (?:me|us)\b)/i.test(text)&&!/\b(?:while|when)\s+i(?:['’]?m| am)\s+away\b/i.test(text);
}
async function readDiscordMessage(raw,ask){
  const answer=await ask('The user wants their assistant to send a Discord message. Reply with only one JSON object: {"recipient":"","text":""}. recipient is the person’s name exactly as the user said it. text is the message for that person in the user’s own words and language. Leave out instructions to the assistant, such as opening Discord, finding the person, pressing Enter or sending. Turn “ask if he is free” into a direct question such as “are you free?”. Leave a field empty if the user did not give it. If this is not a request to send a message, leave both empty. Do not add anything.\nUser request: '+JSON.stringify(raw));
  let found;try{found=JSON.parse(/\{[\s\S]*\}/.exec(String(answer))[0]);}catch{return null;}
  const clean=value=>typeof value==='string'?value.replace(/[\s\x00-\x1f]+/g,' ').trim():'';
  const person=dictationRecipient(clean(found.recipient)),text=clean(found.text);
  // The name must come from the user, never from the model.
  const known=person&&raw.toLowerCase().includes(person.toLowerCase());
  if(text&&known)return offerDraft({matches:contactsFor(person),body:text});
  if(text)return offerDraft({matches:[],body:text});
  if(!known)return null;
  const people=contactsFor(person);if(people.length!==1)return null;
  working.choice={names:[],person:people[0]};storeWorking();return 'What should I say to '+people[0]+'?';
}
// A message the AI planned, as "name|text". The name must be one the user has said, never one from the model.
function plannedMessage(target,request){
  const split=target.indexOf('|'),person=dictationRecipient(target.slice(0,split)),body=target.slice(split+1).replace(/\s+/g,' ').trim();
  // Whole words: "whatever" does not name Eve.
  const words=text=>' '+text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
  const said=[request,...dialogue.messages.filter(m=>m.role==='user').map(m=>m.content)].map(words),name=words(person||'');
  return offerDraft({matches:name.trim()&&said.some(text=>text.includes(name))?contactsFor(person):[],body});
}
// Keep a single recent media list in memory only. screenChoice is consumed
// by the desktop agent and must never serve as history for another list.
function clearRequestContext(){
  globalThis.sophiaMemory?.clearProposal?.();
  if(draftAwaiting){draftAwaiting=false;draftShownAt=0;}
  working.mediaLookup=null;requestQuestion=null;recentChoice=null;inspectionOffer=null;screenReview=null;}
const choiceLifetime=90000;
function choiceText(value){
  return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
const recallRequest=/^(?:what did i (?:just |last )?ask(?: you)?(?: to do)?(?: last| before(?: that)?)?|(?:remind me )?what (?:was|is) my (?:last|previous) (?:request|question)|what did i ask you (?:earlier|before this))$/i;
function recallUserRequest(text){
  if(!recallRequest.test(text))return null;
  const prior=[...dialogue.older,...dialogue.messages].reverse().filter(m=>
    m.role==='user'&&!recallRequest.test(requestBody(m.content)));
  const entry=prior[/before that$/i.test(text)?1:0];
  return {reply:entry?'You asked “'+short(entry.content,320)+(entry.content.length>320?'…':'')+'”':'I don’t have that earlier request in recent conversation history.'};
}
function memoryIntent(raw,text,skipObservation=false){
  const answering=draftAwaiting&&!!working.draft;draftAwaiting=false;
  const recall=recallUserRequest(text);
  if(recall)return recall;
  if(!answering&&!working.visualChoice&&typeof pictureFollowup==='function'){
    const picture=pictureFollowup(text);
    if(picture)return picture;
  }
  const correction=text.trim().replace(/[.!?]+$/,'')
    .replace(/^(?:(?:actually|instead|nope|no|wait|i meant|i mean|not that one|en fait|non|je voulais dire)[,\s]+)+/i,'')
    .replace(/[, ]+(?:instead|please|plutôt|stp)$/i,'');
  const asksOther=/^(?:(?:play|pick|choose|select|use) )?(?:the )?other (?:one|result|song|track|video|option)$|^(?:joue |prends )?l['’]autre$/i.test(correction);
  const showChoices=/^(?:show (?:me )?(?:the |those )?(?:choices|options|results) again|what were (?:the |my )?(?:choices|options)|not that one)$/i.test(correction);
  const recent=recentChoice;
  const fresh=recent&&Date.now()-recent.at<choiceLifetime;
  const byArtist=/^(?:(?:play|pick|choose) )?(?:(?:the )?(?:one|song|track|version) )?(?:by|from) (.+)$/i.exec(correction);
  const ordinal=/^(?:(?:play|pick|choose|select|go with) )?(?:the |le |la )?(?:number |option |choice )?(?:[1-5]|1st|2nd|3rd|4th|5th|one|two|three|four|five|first|second|third|fourth|fifth|last|premi[eè]re?|deuxi[eè]me|troisi[eè]me|quatri[eè]me|cinqui[eè]me)(?: (?:one|song|track|option|result|video))?$/i.test(correction);
  const revised=correction!==text.trim().replace(/[.!?]+$/,'');
  const named=fresh&&revised&&!skipObservation&&recent.list.items.some(item=>
    item.title&&choiceText(item.title)===choiceText(correction));
  const wantsList=asksOther||showChoices||revised&&ordinal||byArtist&&/^(?:the )?(?:one|song|track|version) /i.test(correction);
  if(!fresh&&recent?.list===working.visualChoice&&recent){
    working.visualChoice=null;
    working.screenChoice=null;
    document.querySelector('.media-options')?.remove();
    storeWorking();
  }
  if(!working.visualChoice&&fresh&&(wantsList||named||byArtist&&revised)){
    working.visualChoice=recent.list;
  }
  if(!working.visualChoice)clearRequestContext();
  if(wantsList&&!working.visualChoice){
    working.aliasOffer=null;storeWorking();
    return {reply:'Which result do you mean? Tell me the title or ask me to show the choices again.'};
  }
  if(working.aliasOffer){
    if(/^(?:yes|yes please|save it|remember that)$/i.test(text)){
      const offer=working.aliasOffer;working.aliasOffer=null;storeWorking();
      const {alternatives,target,goal,...entry}=offer;
      const saved=window.sophiaMemory?.saveAlias({...entry,source:'Saved after Sophia offered an alias'});
      return {reply:saved?offer.kind==='media-item'?`Saved “${offer.phrase}” for ${offer.app}: “${offer.meaning}”.`:`Saved “${offer.phrase}” as ${offer.app} profile “${offer.meaning}”.`:'That alias is already in your glossary.'};
    }
    if(/^(?:no|no thanks|don['’]?t save it)$/i.test(text)){working.aliasOffer=null;storeWorking();return {reply:'I will not save that alias.'};}
  }
  if(/^(?:why did you do that|what did you just do|what were you doing)(?:\??)?$/i.test(text)){
    const rows=typeof historyRows==='function'?historyRows():[];
    const task=typeof activeHistoryTask==='string'&&activeHistoryTask?activeHistoryTask:null;
    return {reply:window.sophiaReliability?.formatWhyFromRows(rows,working.goal,task)
      ||'I do not have a recorded desktop action for this session. I can explain only the steps saved in local task history.'};
  }
  if(/^forget (?:that|this|what just happened)$/i.test(text)){
    clearWorking();dialogue={messages:[],older:[],summary:[],count:0};localStorage.removeItem(dialogStore);
    return {reply:'Cleared this conversation and its working memory.'};
  }
  if(working.visualChoice){
    const pending=working.visualChoice,answer=String(text||'').trim();
    if(showChoices)return {reply:pending.names.map((name,i)=>(i+1)+'. '+short(name,80)).join('\n')};
    const norm=choiceText;
    const cleaned=norm(correction).replace(/^(?:i choose|i pick|choose|pick|select|go with|play|choisis|joue) /,'')
      .replace(/^(?:number|option|choice|numero) /,'').replace(/^(?:the|le|la) /,'')
      .replace(/^([1-5])(?:st|nd|rd|th)\b/,'$1').replace(/ (?:instead|please)$/,'');
    const token=/^(\d+|one|two|three|four|five|first|second|third|fourth|fifth|premiere?|deuxieme|troisieme|quatrieme|cinquieme|last)(?: (?:one|option|choice|track|song|result|video|music))?$/.exec(cleaned)?.[1];
    const number=Number(token)||({one:1,two:2,three:3,four:4,five:5,first:1,second:2,third:3,fourth:4,fifth:5,premier:1,premiere:1,deuxieme:2,troisieme:3,quatrieme:4,cinquieme:5,last:pending.names.length})[token];
    let index=number>0&&number<=pending.names.length?number-1:-1;
    if(token&&index<0)return {reply:'Choose a number from 1 to '+pending.names.length+'.'};
    if(asksOther){
      if(!fresh||recent.list!==pending)return {reply:'Which one do you mean? Pick a number from the list.'};
      if(pending.names.length!==2){
        const alternatives=pending.names.map((name,i)=>i===recent.index?'':(i+1)+'. '+short(name,80)).filter(Boolean);
        return {reply:alternatives.length?'Which number did you mean?\n'+alternatives.join('\n'):'I only had one result. Tell me the title or artist you meant.'};
      }
      index=1-recent.index;
    }
    if(/^(?:cancel|never mind|nevermind|stop|annule|laisse tomber)$/i.test(answer)){
      if(working.plan?.awaitingChoice){
        working.plan=null;
        if(working.task)working.task.phase='cancelled';
      }
      clearRequestContext();working.visualChoice=null;working.screenChoice=null;
      document.querySelector('.media-options')?.remove();storeWorking();return {reply:'Okay, I cancelled that selection.'};
    }
    if(byArtist&&!skipObservation&&pending.kind==='media'){
      const artist=norm(byArtist[1]);
      const matches=(pending.items||[]).flatMap((item,i)=>{
        const channel=norm(item.channel||item.artist);
        return artist&&(' '+channel+' ').includes(' '+artist+' ')?[i]:[];
      });
      if(matches.length!==1)return {reply:matches.length?'Several results match that artist. Which number?':'I couldn’t match that artist to the list. Which number did you mean?'};
      index=matches[0];
    }
    if(index<0&&!skipObservation){
      const literal=norm(answer);
      const exact=pending.names.map((name,i)=>[literal,cleaned].includes(norm(name))?i:-1).filter(i=>i>=0);
      const titleMatches=(pending.items||[]).map((item,i)=>[literal,cleaned].includes(norm(item.title))?i:-1).filter(i=>i>=0);
      const partial=cleaned.length>=4?(pending.items||[]).map((item,i)=>norm(item.title).includes(cleaned)?i:-1).filter(i=>i>=0):[];
      const matches=exact.length?exact:titleMatches.length?titleMatches:partial;
      if(matches.length===1)index=matches[0];
      else if(matches.length>1)return {reply:'I see more than one item with that name. Choose its number from the list.'};
    }
    if(index>=0){
      recentChoice=pending.kind==='media'&&pending.items?.[index]?.key?{list:pending,index,at:Date.now()}:null;
      working.aliasOffer=null;
      const pick=pending.names[index];working.screenChoice=pending.items?.[index]||null;working.visualChoice=null;
      document.querySelector('.media-options')?.remove();entity('selection',pick);storeWorking();return {selection:{...pending,pick}};
    }
    if(/^(?:continue|go on|show me)$/i.test(answer))return {reply:'Choose one of the visible options by number or title.'};
    clearRequestContext();
    // A new request should not be mistaken for an answer to an old on-screen
    // chooser. Drop the stale choice before parsing the new task.
    working.visualChoice=null;working.screenChoice=null;document.querySelector('.media-options')?.remove();storeWorking();
  }
  const handle=/^(focus|minimi[sz]e|maximi[sz]e|restore) (?:it|that|that window|the same one)$/i.exec(text);
  if(handle&&targetContext)return {windowStep:desktopStep(handle[1],targetContext.target)};
  // Only the app the last request opened. Never a website or browser: that window can hold the user's other tabs.
  if(/^(?:close|quit|exit) (?:it|that|that app|that window)$/i.test(text)&&targetContext&&!targetContext.site&&subject==='window'&&
    /^window:\d+:\d+$/.test(targetContext.target)&&Date.now()-targetContext.at<300000&&!/\b(?:chrome|edge|brave|opera|firefox|browser)\b/i.test(targetContext.label)&&
    working.task?.phase==='complete'&&/^(?:open|launch|start|bring up) (?!.*(?:\b(?:and|then)\b|[,;]))/i.test(requestBody(working.task.goal)))
    return {windowStep:{...desktopStep('close',targetContext.target),label:'Close '+targetContext.label}};
  const durable=/^(?:actually[, ]+)?(?:from now on|always)[, ]+(.+)$/i.exec(text);
  if(durable&&/^(?:use|call me|spell|prefer)\b/i.test(durable[1])){
    return {reply:memoryReply('remember that '+durable[1])};
  }
  if(/^cancel (?:that |the )?(?:draft|message)$/i.test(text)&&working.draft){working.draft=null;storeWorking();return {reply:'Draft discarded.'};}
  if(working.choice?.person){
    const person=working.choice.person;working.choice=null;storeWorking();
    if(refuseWords.test(text))return {reply:'Okay. Nothing was sent.'};
    if(!draftIntent(requestLead(raw)))return {reply:setDraft(person,withoutSendTail(raw.trim().replace(/^(?:say|tell (?:him|her|them))\s+(?:that\s+)?/i,'')))};
  }
  if(working.choice&&!skipObservation){
    const c=working.choice,selected=c.names.find(n=>n.toLowerCase()===text.toLowerCase())||c.names[({'first':1,'second':2,'the first one':1,'the second one':2}[text.toLowerCase()]||Number(text))-1];
    if(selected)return {reply:setDraft(selected,c.text)};
    const named=/^(?:to )?(my [\p{L}-]+|[\p{L}\d_@.-]{1,50})$/iu.exec(text);
    if(c.recipientInput&&named&&!replyCommand.test(text))return {reply:setDraft(dictationRecipient(named[1]),c.text)};
    if(!c.names.length&&named&&!replyCommand.test(text)){
      const people=contactsFor(named[1]);
      return {reply:people.length===1?setDraft(people[0],c.text):'I don’t know who that is yet. What is their Discord name?'};
    }
    // Any other request drops the question, so a later word is not taken as the answer.
    if(!replyCommand.test(text)){working.choice=null;storeWorking();}
  }
  const fix=draftCorrection.exec(requestLead(raw));
  if(fix&&working.draft)return {reply:setDraft(working.draft.person,fix[1])};
  const redirect=/^(?:(?:no|actually)[, ]+)?send (?:it|that|the message) to (.+?)(?: instead)?$/i.exec(text);
  if(redirect&&working.draft&&dictationRecipient(redirect[1])){
    const people=contactsFor(dictationRecipient(redirect[1]));
    if(people.length===1)return {reply:setDraft(people[0],working.draft.text)};
  }
  if(answering&&refuseWords.test(text)){working.draft=null;storeWorking();return {reply:'Draft discarded. Nothing was sent.'};}
  if(!working.draft&&sendWords.test(text)&&/\b(?:after|once|when)\s+you/i.test(text))return {reply:'Who should I message, and what should I say?'};
  if(working.draft&&(sendWords.test(text)||answering&&agreeWords.test(text))){
    const d=working.draft;
    if(Date.now()-draftShownAt>draftApprovalLimit)return {reply:setDraft(d.person,d.text)};
    return {sendGoal:approveDictation(d)};
  }
  const d=draftIntent(requestLead(raw));
  if(d){
    return {reply:offerDraft(d)};
  }
  if(/^(?:continue|go on|keep going|try again|retry|resume (?:the |my )?task)$/i.test(text)&&(working.plan||/^(?:continue|go on|resume)/i.test(text))){
    const p=working.plan;if(!p)return {reply:'There’s no unfinished task in working memory.'};
    if(p.awaitingChoice)return {reply:'Please choose a result or ask me to search again.'};
    if(p.inFlight&&!['frame','clock','usage','calculate','graph','move-display','navigate','focus'].includes(p.steps[p.next]?.op))
      return {reply:'The last step was interrupted · '+(p.steps[p.next]?.label||'current step')+'. I cannot confirm whether it took effect, so I will not repeat it automatically. Check the target app and tell me what you see; then I can continue safely.'};
    return {resumePlan:p};
  }
  if(/^(?:again|same as before|do that again)$/i.test(text)&&working.lastSafe)return {repeat:working.lastSafe};
  if(skipObservation)return null;
  if(interpretation.visible&&!interpretation.media&&!targetContext&&/\b(?:play|click|press|select|find)\b/i.test(text))return {observe:'active',assumption:'I’ll look in the visible window.'};
  if(interpretation.media&&!targetContext)return {observe:'active',assumption:'I’ll check the visible window for playback.'};
  if(interpretation.media)return {observe:interpretation.target_app||'active'};
  return null;
}

setInterval(()=>{if(!window.sophiaBusy)expireWorking();},60000);
