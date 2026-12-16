'use strict';
// Reads a spoken or typed "tell Maya on Discord ..." request. Speech arrives with
// little or no punctuation, so the recipient has to be found from the wording.
const discordPhrase='(?:on|in|via|using|through|over)\\s+discord';
const dictationName='(?:my\\s+[\\p{L}-]+|@?[\\p{L}\\d_.-]+)';
const notARecipient=/^(?:me|us|myself|you|i|we|he|she|it|they|i['’]\p{L}+|we['’]\p{L}+|you['’]\p{L}+|he['’]s|she['’]s|it['’]s|they['’]\p{L}+|that|this|these|those|to|a|an|the|on|in|via|using|through|over|and|or|if|when|while|what|how|why|who|where|someone|somebody|everyone|everybody|discord|message|saying|is|are|was|will|can|could|would|not|about)$/iu;

function dictationRecipient(value){
  const name=String(value||'').trim().replace(/^@/,'').replace(/[,:]+$/,'').trim();
  if(!name||name.length>80)return '';
  const words=name.split(/\s+/);
  if(words.length>4||words.some(w=>notARecipient.test(w)))return '';
  return name;
}
function dictatedMessage(raw){
  let words=String(raw||'').trim().replace(/\s+/g,' '),discord=false;
  // "To: Maya  Send: I'll be late"
  const form=/^to\s*:\s*(.+?)[\s,;]+(?:send|message|say|text)\s*:\s*(.+)$/iu.exec(words);
  if(form)return finishDictation(form[1].replace(new RegExp('\\s+'+discordPhrase+'$','iu'),''),form[2],true);
  words=words.replace(/^let\s+(.+?)\s+know\b\s*/iu,'tell $1 ').replace(/^write\s+(?!to\b|an?\b|the\b|it\b|that\b|this\b|down\b|in\b)(?=.+\bdiscord\b)/iu,'message ');
  const take=(pattern,value='')=>{const next=words.replace(pattern,value);if(next!==words){words=next;return true;}return false;};
  if(take(new RegExp('^(?:'+discordPhrase+'|(?:open|go to)\\s+discord)(?:\\s*,\\s*|\\s+)(?:and\\s+)?(?:then\\s+)?','iu')))discord=true;
  let rest='',recipient='',m;
  // "find Maya on Discord and tell her ..."
  m=new RegExp('^find\\s+(.+?)(\\s+'+discordPhrase+')?\\s*,?\\s+and\\s+(?:tell|message|text)\\s+(?:her|him|them)\\s+(.+)$','iu').exec(words);
  if(m){discord=discord||!!m[2];recipient=dictationRecipient(m[1]);rest=m[3];}
  // "say hi to Maya on Discord", but not "send a message to Maya ..."
  if(!m){
    m=new RegExp('^(?:say|send)\\s+(?!(?:an?\\s+)?(?:discord\\s+)?(?:message|dm|text)\\b)(.+)\\s+to\\s+(.+?)\\s+'+discordPhrase+'[.!]?$','iu').exec(words);
    if(m&&dictationRecipient(m[2]))return finishDictation(m[2],m[1],true);
    m=null;
  }
  if(!m){
    const noun='(?:an?\\s+)?(discord\\s+)?(?:message|dm|text)';
    let head=new RegExp('^send\\s+'+noun+'(\\s+'+discordPhrase+')?\\s+to\\s+','iu').exec(words);
    if(!head)head=/^(?:reply|write)\s+to\s+/iu.exec(words)||/^(?:tell|text|message|dm)\s+(?:to\s+)?/iu.exec(words);
    const swapped=head?null:new RegExp('^send\\s+(.+?)\\s+an?\\s+(discord\\s+)?(?:message|dm|text)(?=\\s|,|:)(\\s+'+discordPhrase+')?[\\s,:]+(.+)$','iu').exec(words);
    if(swapped){discord=discord||!!(swapped[2]||swapped[3]);recipient=dictationRecipient(swapped[1]);rest=swapped[4];}
    else{
      if(!head)return null;
      discord=discord||!!(head[1]||head[2]);
      const body=words.slice(head[0].length);
      // The clearest boundary is "<name> on Discord <message>".
      const named=new RegExp('^(.+?)\\s+'+discordPhrase+'(?:\\s*[,:]\\s*|\\s+)(.+)$','iu').exec(body);
      const marked=/^(.+?)(?:\s*:\s*|\s+saying\s+|\s+that\s+|,\s*(?=["“]))(.+)$/iu.exec(body);
      const first=new RegExp('^('+dictationName+')(?:\\s*,\\s*|\\s+)(.+)$','iu').exec(body);
      if(named&&dictationRecipient(named[1])){discord=true;recipient=dictationRecipient(named[1]);rest=named[2];}
      else if(marked&&dictationRecipient(marked[1])&&(/:|saying/i.test(body.slice(marked[1].length,body.length-marked[2].length))||!/\s/.test(marked[1].replace(/^my\s+/i,'')))){recipient=dictationRecipient(marked[1]);rest=marked[2];}
      else if(first){recipient=dictationRecipient(first[1]);rest=first[2];}
    }
  }
  if(!discord){
    const trimmed=rest.replace(new RegExp('\\s+'+discordPhrase+'[.!]?$','iu'),'');
    if(trimmed!==rest){discord=true;rest=trimmed;}
  }
  return finishDictation(recipient,rest,discord);
}
// "... and press enter to send it" tells Sophie what to do. It is not part of the message.
const enterKey='(?:press|hit|click|tap|push)\\s+(?:the\\s+)?(?:enter|return|send)(?:\\s+(?:key|button))?';
const afterWriting='(?:after|once|when)\\s+(?:you(?:[\'’]ve|\\s+have|[\'’]re|\\s+are)?\\s+)?(?:writ(?:e|ing|ten)|wrote|typ(?:e|ed|ing)|finish(?:ed)?|done|that)(?:\\s+(?:it|that|the\\s+message|writing|typing))*';
const sendTail=new RegExp('[\\s,.;]+(?:(?:and|then|and\\s+then)\\s+)?(?:'+afterWriting+'[\\s,]+)?(?:(?:then|just|please)\\s+)*(?:send\\s+(?:it|that|the\\s+message)|'+enterKey+'(?:\\s+(?:to\\s+send|and\\s+send)(?:\\s+(?:it|that|the\\s+message))?)?)(?:\\s+(?:now|please|for\\s+me))*[.!]?$','iu');
function withoutSendTail(value){
  const match=sendTail.exec(value);
  if(!match)return value;
  // "open cmd and press enter" can be the message itself, unless sending is mentioned.
  const clear=/\bsend\b|\b(?:after|once|when)\s+you/i.test(match[0]),joined=/\b(?:and|then|just)\b/i.test(match[0]);
  return clear&&(joined||/\bto\s+send\b|\b(?:after|once|when)\b/i.test(match[0]))||joined&&!/\b(?:type|run|open|press|click|paste|enter)\b/i.test(value.slice(0,match.index))?value.slice(0,match.index).trim():value;
}
function finishDictation(name,body,discord){
  const recipient=dictationRecipient(name);
  // A closing "and send it" is an instruction. The draft is still shown first.
  const text=withoutSendTail(String(body||'').trim().replace(/^(?:saying|that|and say)\s+/iu,'')).replace(/^["“]|["”]$/g,'').trim();
  // "... while I'm away" starts Away mode instead.
  if(!recipient||!text||new RegExp('^'+discordPhrase+'$','iu').test(text)||/^(?:while|when)\s+i(?:['’]m| am)\s+away\b/iu.test(text))return null;
  return {recipient,text,discord};
}

// Replies such as "continue" answer Sophie. They are never someone's name.
const replyCommand=/^(?:continue|go on|go ahead|resume|retry|try again|again|stop|cancel|never ?mind|forget it|wait|help|yes|yeah|yep|no|nope|ok|okay|sure|thanks|thank you|hello|hi|hey|done|next|back|send|send it|clear|undo|skip)$/i;

// Ways to say "send it" while the draft is on screen.
const sendWords=new RegExp('^(?:(?:yes|yeah|yep|yup|sure|ok|okay|perfect|great|good|now|just|please|then|and)[\\s,]+)*(?:'+afterWriting+'[\\s,]+)?(?:(?:then|just|please)\\s+)*(?:(?:write|type)\\s+(?:it|that|the\\s+message)\\s+(?:and|then)\\s+(?:then\\s+)?(?:just\\s+)?)?(?:send(?:\\s+(?:it|that|the\\s+message))?|confirm\\s+draft|'+enterKey+'(?:\\s+(?:to\\s+send|and\\s+send)(?:\\s+(?:it|that|the\\s+message))?)?)(?:\\s+(?:now|please|for\\s+me|on\\s+discord))*$','iu');
// These only count as an answer to the draft Sophie has just shown.
const agreeWords=/^(?:(?:yes|yeah|yep|yup|sure|ok|okay|perfect|great)[\s,]*)+$|^(?:(?:yes|yeah|ok|okay|sure)[\s,]+)?(?:please|go ahead|go for it|do it|go on|continue|resume|try again|retry|again|keep going|looks good|sounds good|that['’]?s (?:right|correct|good|fine|it)|correct|exactly)(?: please)?$/iu;
const refuseWords=/^(?:no|nope|no thanks|don['’]?t|don['’]?t send(?: it)?|do not send(?: it)?|cancel(?: it)?|stop|never ?mind|forget it|discard(?: it)?|delete it)$/iu;

// The people Discord offers for this name. A chat also lists every message and author
// by name, so those are left out. An existing direct message is the clearest match.
function discordRecipientKey(value){return discordRecipientLabels(value).sort().join(' ');}
function discordRecipientLabels(value){
  const statuses=new Set(['online','offline','idle','away','dnd','invisible','ausente','inativo','ocupado','desconectado','disponivel','nao perturbe']);
  return [...new Set(String(value||'').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/\s*\((?:direct message|mensagem direta|mensagem privada|mensaje directo|message directe|message direct)\)\s*/gi,' ')
    .replace(/\s*,\s*(?:online|offline|idle|away|do not disturb|invisible|ausente|inativo|ocupado|desconectado|disponivel|nao perturbe)\s*$/i,'')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0e\ufe0f]/gu,' ')
    .split(/\r?\n|\s*,\s*|\s*[·|]\s*/)
    .map(part=>part.replace(/[^\p{L}\p{N}._@-]+/gu,' ').trim().replace(/^@/,''))
    .map(part=>part.split(/\s+/).filter(word=>word&&!statuses.has(word)).join(' '))
    .filter(Boolean))];
}
function discordNameDistance(left,right){
  const a=Array.from(left),b=Array.from(right);if(Math.abs(a.length-b.length)>1)return 2;
  let i=0,j=0,edits=0;
  while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return edits;
    if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}
  if(i<a.length||j<b.length)edits++;return edits;
}
function discordRecipientSuggestions(controls,recipient){
  const wanted=discordRecipientKey(recipient);if(wanted.length<4||wanted.length>32)return [];
  const close=(controls||[]).filter(c=>/button|listitem|hyperlink/i.test(c.role||''))
    .filter(c=>!/[0-9]{1,2}:[0-9]{2}(?:\s*[ap]\.?m\.?)?\s*$/i.test(c.name||''))
    .filter(c=>discordRecipientLabels(c.name).some(label=>label!==wanted&&label.length>=4&&discordNameDistance(label,wanted)===1));
  return close.filter((row,index)=>close.findIndex(other=>discordRecipientKey(other.name)===discordRecipientKey(row.name))===index).slice(0,3);
}
function discordRecipientDisplayName(value){
  return String(value||'').trim().split(/\r?\n|\s*,\s*|\s*[·|]\s*/)[0]
    .replace(/\s*\((?:direct message|mensagem direta|mensagem privada|mensaje directo|message directe|message direct)\)\s*/gi,' ')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0e\ufe0f]/gu,' ').replace(/[^\p{L}\p{N} ._'@-]+/gu,' ').trim().replace(/^@/,'');
}
function discordRecipients(controls,recipient){
  const wanted=discordRecipientKey(recipient),named=(controls||[]).filter(c=>/button|listitem|hyperlink/i.test(c.role||''))
    .filter(c=>discordRecipientLabels(c.name).includes(wanted))
    .filter(c=>!/\d{1,2}:\d{2}(?:\s*[ap]\.?m\.?)?\s*$/i.test(c.name));
  const direct=named.filter(c=>/\((?:direct message|mensagem direta|mensagem privada|mensaje directo|message directe|message direct)\)/i.test(c.name));
  // UI Automation can expose one account through multiple rows. Collapse only
  // labels with the same normalized identity; never hide a separately named
  // account just because another result is already in direct messages.
  const unique=named.filter((row,index)=>named.findIndex(other=>discordRecipientKey(other.name)===discordRecipientKey(row.name))===index);
  return unique.length===1&&direct.length?unique.filter(row=>discordRecipientKey(row.name)===discordRecipientKey(direct[0].name)):unique;
}
function discordComposer(control,recipient){
  const normalize=value=>String(value||'').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  const name=normalize(control.name),wanted=normalize(recipient).replace(/^@/,'');
  const labels=[
    'message @'+wanted,'message '+wanted,
    'conversar em @'+wanted,'conversar em '+wanted,'conversar com @'+wanted,'conversar com '+wanted,
    'mensagem para @'+wanted,'mensagem para '+wanted,'enviar mensagem para @'+wanted,'enviar mensagem para '+wanted
  ];
  return /edit|text ?box|text ?field/i.test(control.role||'')&&labels.includes(name);
}
const quickSwitcher=/^(?:find or start a conversation|quick switcher|encontre ou comece uma conversa|trouver ou démarrer une conversation|encuentra o empieza una conversación)$/i;
function discordQuickSwitcherField(control){
  return !!control?.focused&&/edit|search ?box|text ?box/i.test(control.role||'')&&quickSwitcher.test(String(control.name||'').trim());
}
function discordMessageField(control){
  const name=String(control?.name||'').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  return /edit|text ?box|text ?field/i.test(control?.role||'')&&/^(?:message\b|conversar\s+(?:em|com)\b|mensagem\s+(?:para|com)\b|enviar\s+mensagem\b|write\s+(?:a\s+)?message\b|send\s+(?:a\s+)?message\b)/i.test(name);
}
function discordSearchReady(controls,previous){
  if((controls||[]).some(discordQuickSwitcherField))return true;
  const focused=(controls||[]).find(c=>c.focused&&/edit|search ?box|text ?box/i.test(c.role||''));
  return previous?.tool==='key'&&previous.arguments?.key==='Ctrl+K'&&!!focused&&!discordMessageField(focused);
}
// Only what this message needs goes to the model, not the rest of the chat.
function discordControls(controls,message){
  const people=discordRecipients(controls,message.recipient);
  return (controls||[]).filter(c=>c.focused||/edit/i.test(c.role||'')||people.includes(c)||quickSwitcher.test(String(c.name||'').trim())||String(c.name||'').includes(message.text));
}
// Opening the switcher by its button or by a point on it is the same as Ctrl+K.
function discordStep(action,scope,obs,previous){
  if(scope.app!=='discord'||!scope.message||!action?.arguments)return action;
  scope.discordSearchReady=discordSearchReady(obs.controls,previous);
  const {tool,arguments:args}=action;
  let name=tool==='control'?args.name:'';
  if(tool==='click')name=(obs.controls||[]).find(c=>args.x>=c.x&&args.x<=c.x+c.w&&args.y>=c.y&&args.y<=c.y+c.h&&(quickSwitcher.test(c.name)||discordComposer(c,scope.message.recipient)||discordRecipients(obs.controls,scope.message.recipient).includes(c)))?.name||'';
  if(quickSwitcher.test(String(name).trim()))return {...action,tool:'key',arguments:{key:'Ctrl+K'}};
  if(tool==='type'&&args.text!==scope.message.text&&discordRecipientKey(args.text)===discordRecipientKey(scope.message.recipient)&&!scope.discordSearchReady)
    return {...action,tool:'key',arguments:{key:'Ctrl+K'},expected:'Opening Discord search before entering the recipient.'};
  return tool==='click'&&name?{...action,tool:'control',arguments:{name}}:action;
}

// The next step that is certain from what Discord shows. Models often click the message
// box again instead of typing or sending, so this replaces any other proposal.
function discordNext(scope,obs,previous,waited=false){
  if(scope.app!=='discord'||!scope.message||scope.sent)return null;
  const {recipient,text}=scope.message,box=(obs.controls||[]).filter(c=>discordComposer(c,recipient));
  if(box.length!==1)return null;
  if(scope.drafted)return {tool:'send',arguments:{},expected:'Sending the message to '+recipient+'.'};
  const clickedComposer=previous?.tool==='control'&&discordComposer({name:previous.arguments?.name,role:'Edit'},recipient);
  if(box[0].focused||clickedComposer&&waited)return {tool:'type',arguments:{text},expected:'Writing your message to '+recipient+'.'};
  if(clickedComposer)return {tool:'wait',arguments:{ms:180},expected:'Waiting for the message box to focus.'};
  return {tool:'control',arguments:{name:box[0].name},expected:'Opening the message box for '+recipient+'.'};
}
// Finds the chat when the model has no usable step.
function discordFind(scope,obs,previous){
  if(scope.app!=='discord'||!scope.message||scope.sent||scope.drafted)return null;
  // The target DM is already open. Never click its recipient row again while
  // the exact-recipient composer is visible; continue at the composer instead.
  if((obs.controls||[]).some(c=>discordComposer(c,scope.message.recipient)))return null;
  const {recipient}=scope.message,people=discordRecipients(obs.controls,recipient);
  if(people.length===1)return {tool:'control',arguments:{name:people[0].name},expected:'Opening the chat with '+recipient+'.'};
  if(people.length)return null;
  const typed=previous?.tool==='type',open=discordSearchReady(obs.controls,previous);
  if(typed)return null;
  return open?{tool:'type',arguments:{text:recipient},expected:'Looking for '+recipient+'.'}:{tool:'key',arguments:{key:'Ctrl+K'},expected:'Opening Discord search.'};
}
function discordTextCount(obs,text){
  // Control names are shortened, so a long message is matched by its beginning.
  return (obs?.controls||[]).filter(c=>!c.focused&&!/edit/i.test(c.role||'')&&String(c.name||'').includes(text.slice(0,100))).length;
}
// Whether the last step worked, judged by Discord itself and not by the model.
function discordConfirmed(previous,obs,scope){
  const {recipient,text}=scope.message,controls=obs.controls||[];
  if(previous.tool==='type')return previous.arguments.text===text?!!scope.drafted:discordRecipients(controls,recipient).length>0;
  if(previous.tool==='control'){
    const composerClick=discordComposer({name:previous.arguments?.name,role:'Edit'},recipient);
    return controls.some(c=>discordComposer(c,recipient)&&(!composerClick||c.focused));
  }
  if(previous.tool==='key')return controls.some(c=>c.focused&&/edit/i.test(c.role||'')&&!discordComposer(c,recipient));
  return true;
}

// Saying "send it" after the draft is shown approves that one message, once.
const draftApprovalLimit=120000;
let dictationApproval=null;
function draftGoal(draft){return 'Send a message to '+draft.person+' in Discord saying '+draft.text;}
function approveDictation(draft){
  const goal=draftGoal(draft);
  dictationApproval={goal,recipient:draft.person,text:draft.text};
  return goal;
}
function takeDictationApproval(goal){
  const approval=dictationApproval;dictationApproval=null;
  return approval&&approval.goal===goal?approval:null;
}
