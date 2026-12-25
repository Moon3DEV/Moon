'use strict';
let targetContext=null,lastOpenedTarget=null,awaitingTarget=null,clarifiedTarget=null;
const openTools=new Set();
let subject='',toolBatch={id:null,frames:[]};
function rememberTarget(target,label,site=false,opened=false){
  if(!target||!label)return;
  targetContext={target,label,site,at:Date.now()};
  if(opened)lastOpenedTarget=targetContext;
  subject='window';
}
function recentTarget(){return targetContext;}
function targetDetails(target){
  return [targetContext,lastOpenedTarget].find(item=>item?.target===target);
}
function rememberTool(frame,id){
  if(toolBatch.id!==id)toolBatch={id,frames:[]};
  if(!toolBatch.frames.includes(frame))toolBatch.frames.push(frame);
  openTools.add(frame);subject='tools';
}
function forgetTool(frame){
  openTools.delete(frame);
}
function toolContext(){
  return {subject,open:[...openTools],lastGroup:toolBatch.frames.filter(f=>openTools.has(f)),lastOpened:lastOpenedTarget?.label||''};
}
function followupTarget(words){
  const recent=recentTarget();
  if(!recent)return null;
  const area=/\b(?:on|in|from|using) (?:that same|the same|this same|that|this) (?:screen|window|page|tab|app)\b/i;
  const action=words.replace(area,'').replace(/^[,\s]+/,'').replace(/^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?/i,'');
  if(area.test(words)&&/^(?:play|click|select|put|choose|pause|search|scroll|find|open)\b/i.test(action))return {app:recent.target};
  if(recent.site&&/^(?:youtube|netflix)$/i.test(recent.label)&&/^play (?:the |that |this )?(?:music |song |video |track )/i.test(words)&&!/\b(?:in|on|using) (?:spotify|roblox|minecraft|discord)\b/i.test(words))return {app:recent.target};
  if(recent.site&&/^(?:play|click|select|put|choose|pause|open)\b/i.test(words)&&/\b(there|that|this|shown|showing|on screen)\b/i.test(words))return {app:recent.target};
  if(/^(?:click|press|select|scroll|look for|search for)\b/i.test(words)&&!/\b(?:in|on|using|via) (?!there\b|it\b)(?:the |my )?[\w.-]+/i.test(words))return {app:recent.target};
  if(recent.label.toLowerCase()==='discord'&&messageContract(words))return {app:recent.target};
  return null;
}
function resumeTarget(text){
  const pending=awaitingTarget;
  if(!pending)return null;
  if(pending.at&&Date.now()-pending.at>=90000){awaitingTarget=null;return null;}
  if(/^(?:no|no thanks|nope|not now|leave it)$/i.test(text)){
    awaitingTarget=null;
    return {error:'Okay, I won’t use an app for that request.'};
  }
  if(/^(?:yes|sure|ok(?:ay)?|go ahead|do it|it|that one|this one)$/i.test(text))
    return {error:'Which app should I use? Please give me its name.'};
  // “Continue” belongs to the task-resume path, never to an app-name answer.
  if(/^(?:continue|go on|resume(?: the task)?)$/i.test(text))return null;
  const opened=/^(?:(?:use|in|on) )?(?:the|that) (?:one|window|app|page|tab|browser) (?:that )?you (?:just )?(?:opened|launched)$/i.test(text);
  const same=/^(?:(?:use|in|on) )?(?:that|this|the same|that same) (?:one|window|app|page|tab|browser|screen)$/i.test(text);
  if(opened||same){
    const item=opened?lastOpenedTarget:recentTarget();
    if(!item)return {error:'I don’t have a window from that action. What was its name?'};
    text=item.target;
  }else if(!/^[\p{L}\d ._-]{1,50}$/u.test(text)||/^(?:open|close|send|play|cancel|stop|show|create|move|put|all|what|how|can|could|tell|pause|resume|skip|check|read|inspect|look|focus|search|find|type|click|press|delete|launch|switch|help|fix|why|where|when)\b/i.test(text)){
    awaitingTarget=null;return null;
  }
  // “My web browser” is the browser chosen in Settings.
  if(/^(?:(?:my|the|default) )?(?:(?:web|internet) )?browser$/i.test(text.trim()))text=(globalThis.moonBrowser?.name||'Opera GX');
  awaitingTarget=null;
  clarifiedTarget={task:pending.task,app:text.trim()};
  return {...clarifiedTarget,remaining:pending.remaining||[]};
}
function showControlState(app,stage,detail){
  jobLabel.textContent=assistantName()+' · '+app;
  jobDetail.textContent=stage+' · '+detail;
  statusText(jobDetail.textContent);
}
function toolName(value){
  let name=value.toLowerCase().replace(/\b(?:a|an|the|new|my|your|please|tabs?|windows?|frames?|tools?|for|of)\b/g,' ').trim().replace(/\s+/g,' ');
  if(/^(?:(?:music|media) )?player$/.test(name))name='music';
  if(name==='chessboard'||name==='chess board')name='chess';
  return frameNames.find(frame=>frame.toLowerCase()===name)?.toLowerCase();
}
function detachedRequest(text){
  const m=/^(?:and )?(?:create|open|make|spawn|show|send|put|move) (.+?)(?: (?:over )?(?:on|to) (?:my |the )?(other|second|first|third|current|this|[1-9]) (?:screen|monitor|display))?$/i.exec(text);
  if(!m||!m[2]&&!/\b(tab|window)\b/i.test(m[1]))return null;
  const frame=toolName(m[1]);return frame?{frame,display:({second:'2',first:'1',third:'3',this:'current'})[m[2]]||m[2]||'current'}:null;
}
function toolGroupRequest(text){
  const frames=frameNames.map(n=>n.toLowerCase());
  const open=/^(?:open|create|show|bring up|launch) (.+?)(?: (?:on|to) (?:my |the )?(other|second|first|third|current|this|[1-9]) (?:screen|monitor|display))?$/i.exec(text);
  if(open){
    const all=/^(?:every|all(?: of)?)(?: (?:your|the|five|5|available|built-in))* (?:tabs?|frames?|tools?|windows?)(?: (?:that )?(?:you|she) (?:have|has|can (?:make|open)))?$/i;
    const parts=open[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/i);
    let selected;
    if(all.test(open[1]))selected=frames;
    else if(parts.length>1&&parts.every(name=>toolName(name)))selected=[...new Set(parts.map(toolName))];
    if(selected){
      const display=({second:'2',first:'1',third:'3',this:'current'})[open[2]]||open[2]||'current';
      return {steps:selected.map(frame=>plannedStep('move-display',frame+'|'+display))};
    }
  }
  // Match the entire command so exceptions and browser-tab requests stay intact.
  const front=/^((?:all |both )?(?:the |those |your )?(?:(?:five|5|four|4|three|3|two|2) )?(?:tabs|tools|frames|windows))[, ]+(?:(?:can|could|would) you )?(?:please )?close (?:them|those)(?: all)?$/i.exec(text);
  const tail=/^(?:please )?(?:close|dismiss) (.+)$/i.exec(text);
  const object=(front?.[1]||tail?.[1]||'').toLowerCase();
  if(!object)return null;
  const possessive=/\b(?:your|built-in)\b/.test(object);
  const group=/^(?:(?:all|both|of|the|your|those|these|built-in|five|5|four|4|three|3|two|2) )*(?:tabs|windows|frames|tools)(?: (?:that )?you (?:just )?opened)?$/.test(object);
  const pronoun=/^(?:(?:all|both) (?:of )?)?(?:them|those|these)(?: all)?$/.test(object);
  if((group||pronoun)&&(subject==='tools'||possessive)){
    const count=/\b(five|5|four|4|three|3|two|2|both)\b/.exec(object)?.[1];
    const n=({five:5,four:4,three:3,two:2,both:2})[count]||Number(count);
    let selected=pronoun||/those|these|you (?:just )?opened/.test(object)?toolBatch.frames:[...openTools];
    if(n&&toolBatch.frames.length===n)selected=toolBatch.frames;
    else if(n&&selected.length!==n)return {reply:'I have '+openTools.size+' open tool tabs'+(openTools.size?' · '+[...openTools].join(', '):'')+'. Which should I close?'};
    return {closeTools:selected};
  }
  const named=toolName(object);
  if(named&&(/\b(?:tab|frame|tool|player)\b/.test(object)||subject==='tools'&&toolBatch.frames.includes(named)))return {closeTools:[named]};
  return null;
}
async function closeToolGroup(frames){
  let closed=0;busy(true);
  try{
    for(const frame of frames){
      if(await native('close_tool_frame',{frame}))closed++;
      forgetTool(frame);if(typeof recordAction==='function')recordAction('Dismiss '+frame,'Checked tool window');
    }
    turn('assistant',closed?'Closed '+closed+' tool '+(closed===1?'tab.':'tabs.'):'Those tool tabs are already closed.');
  }catch(err){turn('assistant','Closed '+closed+' tool tabs. '+String(err.message||err));}
  finally{busy(false);}
}
function bulkCloseRequest(words){
  const match=/^(?:close|quit)\s+(?:everything|all(?:\s+(?:open|running))?\s+(?:apps|applications|windows)|all(?=\s+(?:except|but|apart|other)))\b(.*)$/i.exec(words);
  if(!match)return null;
  const rest=match[1].replace(/^[\s,]+|[\s,.!?]+$/g,'');
  if(!rest)return {keep:[]};
  const clause=/^(?:and\s+)?(?:but\s+(?:not|keep)|except(?:\s+for)?|other than|apart from|excluding|besides)\s+(.+)$/i.exec(rest);
  if(!clause)return {error:'Which apps should stay open?'};
  return {keep:clause[1].split(/\s*,\s*|\s+and\s+/i).map(s=>s.trim()).filter(Boolean)};
}
function closePreview(windows,keep){
  const norm=s=>s.toLowerCase().replace(/[^\p{L}\d]/gu,'');
  const self=['yourself','you','sophie','sophia','moon',norm(assistantName())];
  const names=keep.map(raw=>({raw,key:norm(raw)}));
  const matched=new Set(self);
  function matches(key,w){
    if(!key)return false;
    if(/^(?:(?:my|the|default|web|internet)*)browser$/.test(key))return w.browser;
    if(key==='chatgpt'&&norm(w.process)==='codex')return true;
    return norm(w.process).includes(key)||norm(w.title).includes(key);
  }
  const close=windows.filter(win=>{
    const protectedBy=names.filter(n=>matches(n.key,win));
    for(const n of protectedBy)matched.add(n.key);
    return !protectedBy.length;
  });
  const missing=names.filter(n=>!matched.has(n.key)).map(n=>n.raw);
  return {close,missing};
}
async function closeGroup(request,invoke=native){
  if(request.error){turn('assistant',request.error);return;}
  const id=++jobId;let count=0;busy(true);
  try{
    if(!await consent('Manage windows')||id!==jobId)return;
    const list=JSON.parse(await invoke('launch',{operation:'list-windows',target:'visible',confirmed:true}));
    const {close,missing}=closePreview(list,request.keep);
    if(missing.length){turn('assistant','I couldn’t identify '+missing.join(', ')+' among the open windows. All windows are still open.');return;}
    if(!close.length){turn('assistant','Everything open is on your keep list.');return;}
    const detail=close.map(w=>w.process+' · '+w.title).join('\n');
    if(id!==jobId||!await agentQuestion('Close '+close.length+' window'+(close.length===1?'':'s')+'?',detail)||id!==jobId)return;
    if(agentDry.checked){turn('assistant','Dry run complete. All windows are still open.');return;}
    for(const win of close){
      if(id!==jobId)return;
      showWork(count,close.length,'Closing '+win.title);
      await invoke('launch',{operation:'close-listed',target:JSON.stringify([win.token,win.title]),confirmed:true});count++;
    }
    turn('assistant','Closed '+count+' window'+(count===1?'':'s')+'.');
  }catch(error){turn('assistant','Closed '+count+'. '+String(error.message||error));}
  finally{clearWork();busy(false);}
}

function namedBrowserRequest(text){
  const browsers='(Opera GX|Opera|Edge|Chrome|Brave)';
  const first=new RegExp('^(?:on|in|using) '+browsers+'[, ]+(?:open|visit|go to) (.+)$','i').exec(text);
  const last=new RegExp('^(?:open|visit|go to) (.+?) (?:in|on|using) '+browsers+'$','i').exec(text);
  const generic=/^(?:open|visit|go to|show me|bring up) (.+?)(?: (?:in|on|using) (?:(?:my|the|default|current) )?(?:(?:web|internet) )?browser)?$/i.exec(text);
  if(!first&&!last&&!generic)return null;
  if(generic){
    const site=generic[1].trim();
    if(!Object.hasOwn(websites,site.toLowerCase())&&!/^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/[^\s]*)?$/i.test(site))return null;
    // "Open Roblox" means the experience/app route. Only send it to the
    // website when the user explicitly names a browser.
    if(site.toLowerCase()==='roblox'&&!generic[2])return null;
    return plannedStep('navigate',site);
  }
  const site=(first?first[2]:last[1]).trim(),browser=first?first[1]:last[2];
  if(!Object.hasOwn(websites,site.toLowerCase())&&!/^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/[^\s]*)?$/i.test(site))return null;
  return plannedStep('navigate',site);
}

// Ordered by specificity. Both typed and finalized microphone input enter here.
function routeDesktopRequest(text,raw){
  const appGroup=appGroupRequest(text);
  if(appGroup)return appGroup;
  const sequence=/^(?:open|visit|launch|go (?:on|to))\s+(?:my\s+)?(youtube|spotify)(?:,? (?:and then |then |and )?|,\s*)(play .+)$/i.exec(text);
  if(sequence&&typeof itemIntent==='function'&&itemIntent(sequence[2])){
    const spotify=/spotify/i.test(sequence[1]);
    return {steps:[plannedStep(spotify?'open':'navigate',sequence[1]),{...plannedStep('interact',spotify?'Spotify':'active'),goal:sequence[2]}]};
  }
  const group=toolGroupRequest(text);
  if(group)return group;
  const bulk=bulkCloseRequest(text);
  if(bulk)return {bulk};
  const detached=detachedRequest(text);
  if(detached)return {step:plannedStep('move-display',detached.frame+'|'+detached.display)};
  const move=otherDisplay(text);
  if(move)return {step:move};
  const namedSite=namedBrowserRequest(text);
  if(namedSite)return {step:namedSite};
  // A browser asked for by name is that browser, whichever one Settings uses for websites.
  const browser=/^(?:open|launch|start)(?: up)? (?:google )?(chrome|edge|brave|opera(?: gx)?)$/i.exec(text);
  if(browser)return {step:plannedStep('open',browser[1])};
  const site=/^(?:(?:open|visit|show me|bring up) )?(youtube|instagram|netflix)(?: and (?:show (?:it to )?me|bring it (?:to the front|up)))?$/i.exec(text);
  if(site)return {step:plannedStep('navigate',site[1])};
  const app=agentIntent(text);
  if(app)return {step:plannedStep('interact',app.app)};
  if(messageContract(raw)&&/^(?:send|message)\b/i.test(text))return {ask:'Which app should I use for this message?'};
  return null;
}

// App groups: saved lists of apps, websites and folders that open or close together, by any name
// ("open my work stuff", "close my gaming apps"). Edited in Settings → Controls, or saved from what
// is open ("save what's open as work"). Closing asks each window to close, so apps with unsaved work
// still ask to save. Stored as {name: [items]} in localStorage "app-groups".
function appGroups(){
  try{const groups=JSON.parse(localStorage.getItem('app-groups')||'{}');return groups&&typeof groups==='object'&&!Array.isArray(groups)?groups:{};}
  catch{return {};}
}
const appGroupKey=name=>String(name||'').toLowerCase().replace(/^(?:my|the)\s+/,'')
  .replace(/\s+(?:stuff|apps|things|setup|group|windows|programs)$/,'').replace(/\s+/g,' ').trim();
function findAppGroup(name){
  const key=appGroupKey(name),groups=appGroups();
  const found=key&&Object.keys(groups).find(saved=>appGroupKey(saved)===key);
  return found?{name:found,items:groups[found]}:null;
}
function appGroupRequest(text){
  const save=/^(?:save|remember|keep) (?:what(?:'s|’s| is) open|(?:all )?(?:my )?open (?:apps|windows)|this setup|these apps) as (?:my |a |the )?(.{1,40}?)(?: group)?[.!]*$/i.exec(text);
  if(save)return {saveGroup:save[1].trim()};
  const named=/^(open|launch|start|load|bring up|close|quit|exit|shut down|close down) (?:up )?(?:all (?:of )?)?(?:my|the) (.{1,40}?)[.!]*$/i.exec(text);
  const group=named&&findAppGroup(named[2]);
  if(!group)return null;
  if(/^(?:close|quit|exit|shut)/i.test(named[1]))return {closeApps:group};
  // Websites open in the browser chosen in Settings; apps and folders open as themselves.
  return {steps:group.items.map(item=>plannedStep(/^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/i.test(item)?'navigate':'open',item))};
}
// Whether an open window belongs to a group item: an app by its process or window name, a website
// by a browser window showing it, a folder by its File Explorer window.
function appGroupOwns(item,win){
  const low=value=>String(value||'').toLowerCase(),flat=value=>low(value).replace(/[\s._-]/g,'');
  const title=low(win.title),process=low(win.process);
  if(/^[a-z]:[\\/]/i.test(item)){
    const folder=low(item.replace(/[\\/]+$/,'').split(/[\\/]/).pop());
    return process==='explorer'&&(title===folder||title.startsWith(folder+' - '));
  }
  const site=/^(?:https?:\/\/)?(?:www\.)?([\w-]+)\.[a-z][\w.-]*(?:\/\S*)?$/i.exec(item)?.[1]||(Object.hasOwn(websites,low(item))?low(item):'');
  if(site)return !!win.browser&&title.includes(low(site));
  return flat(process)===flat(item)||title===low(item)||new RegExp('[-–—|] '+low(item).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$').test(title);
}
async function saveOpenAsGroup(name,invoke=native){
  if(!await consent('Manage windows'))return;
  const list=JSON.parse(await invoke('launch',{operation:'list-windows',target:'visible',confirmed:true}));
  const items=[...new Set(list.map(win=>win.browser?(globalThis.moonBrowser?.name||'Opera GX'):win.process).filter(Boolean))].slice(0,12);
  if(!items.length){turn('assistant','Nothing is open to save.');return;}
  const groups=appGroups(),existing=findAppGroup(name);
  if(existing)delete groups[existing.name];
  groups[name]=items;localStorage.setItem('app-groups',JSON.stringify(groups));
  window.dispatchEvent(new Event('app-groups-changed'));
  turn('assistant','Saved '+name+': '+items.join(', ')+'. Say “open my '+name+'” or “close my '+name+'”. Add websites or folders in Settings → Controls.');
}
async function closeAppGroup(group,invoke=native){
  const id=++jobId;let count=0;busy(true);
  try{
    if(!await consent('Manage windows')||id!==jobId)return;
    const list=JSON.parse(await invoke('launch',{operation:'list-windows',target:'visible',confirmed:true}));
    const close=list.filter(win=>group.items.some(item=>appGroupOwns(item,win)));
    if(!close.length){turn('assistant','Nothing from '+group.name+' is open.');return;}
    const detail=close.map(win=>win.process+' · '+win.title+(win.browser?' (the whole browser window)':'')).join('\n');
    if(id!==jobId||!await agentQuestion('Close '+close.length+' window'+(close.length===1?'':'s')+' from '+group.name+'?',detail)||id!==jobId)return;
    if(agentDry.checked){turn('assistant','Dry run complete. All windows are still open.');return;}
    for(const win of close){
      if(id!==jobId)return;
      showWork(count,close.length,'Closing '+win.title);
      await invoke('launch',{operation:'close-listed',target:JSON.stringify([win.token,win.title]),confirmed:true});count++;
    }
    turn('assistant','Closed '+count+' window'+(count===1?'':'s')+' from '+group.name+'. Apps with unsaved work ask before they close.');
  }catch(error){turn('assistant','Closed '+count+'. '+String(error.message||error));}
  finally{clearWork();busy(false);}
}
