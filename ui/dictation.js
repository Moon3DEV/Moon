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
function finishDictation(name,body,discord){
  const recipient=dictationRecipient(name);
  const text=String(body||'').trim().replace(/^(?:saying|that|and say)\s+/iu,'').replace(/^["“]|["”]$/g,'').trim();
  // "... while I'm away" starts Away mode instead.
  if(!recipient||!text||new RegExp('^'+discordPhrase+'$','iu').test(text)||/^(?:while|when)\s+i(?:['’]m| am)\s+away\b/iu.test(text))return null;
  return {recipient,text,discord};
}

// Saying "send it" after the draft is shown approves that one message, once.
const draftApprovalLimit=120000;
let dictationApproval=null;
function approveDictation(draft){
  const goal='Send a message to '+draft.person+' in Discord saying '+draft.text;
  dictationApproval={goal,recipient:draft.person,text:draft.text};
  return goal;
}
function takeDictationApproval(goal){
  const approval=dictationApproval;dictationApproval=null;
  return approval&&approval.goal===goal?approval:null;
}
