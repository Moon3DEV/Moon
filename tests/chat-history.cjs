'use strict';
// The real chat memory and request builder, with a fake transport: what the AI receives with each question.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let clock=1000000;
class FakeDate extends Date{static now(){return clock;}}
const storage=new Map(),window={};
const context={window,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,subject:'',toolBatch:{id:null,frames:[]},lastWindow:'',newestSite:'',clarifiedTarget:null,
  clearRequestContext(){},requestBody:value=>String(value||''),requestLead:value=>value,originalTask:'',setInterval(){},toolContext:()=>({lastGroup:[]}),console,Date:FakeDate};
vm.createContext(context);
for(const file of ['dictation','memory'])vm.runInContext(fs.readFileSync(__dirname+'/../ui/'+file+'.js','utf8'),context,{filename:file+'.js'});
const say=(...rows)=>rows.forEach((text,i)=>context.rememberMessage(i%2?'assistant':'user',text));
const fresh=()=>window.sophiaConversationMemory.clear();
// Asks the way the chat box does: the question is remembered first, then sent.
async function ask(text,options={}){
  context.rememberMessage('user',text);let sent;
  await context.modelCall({cloud:true,history:true,messages:[{role:'user',content:options.content||text}],...options.request},async(command,args)=>{if(command==='chat')sent=args;return null;});
  assert.equal(sent.history,undefined,'The switch stays in the page.');
  assert(sent.messages.length<=16&&sent.messages.every(m=>Buffer.byteLength(m.content)<=16384&&m.content.isWellFormed()),'Within what the desktop accepts.');
  assert(sent.messages.every((m,i)=>m.role===(i%2?'assistant':'user')),'User and assistant take turns, starting with the user.');
  return JSON.parse(JSON.stringify(sent.messages));
}
(async()=>{
  say('who won the world cup in 2018?','France.');
  let sent=await ask('and in 2014?');
  assert.deepEqual(sent.slice(0,-1).map(m=>[m.role,m.content]),[['user','who won the world cup in 2018?'],['assistant','France.']]);
  assert(sent.at(-1).content.endsWith('\nand in 2014?'));
  assert(!sent.at(-1).content.includes('France'),'History is not sent twice.');

  // A second try and a document send different words from what was typed. The question still appears once.
  sent=await ask('open the thing',{content:'open the thing\n\nThe previous plan was incomplete.'});
  assert(!sent.slice(0,-1).some(m=>m.content.includes('open the thing')));

  fresh();const long='A long answer. '.repeat(300);
  say('explain black holes',long);
  for(const request of [{},{cloud:false}])assert.equal((await ask('summarize it',{request}))[1]?.content,long,'A long answer is there to summarize.');
  assert.equal((await ask('summarize it',{request:{groq:true}}))[1]?.content,long.slice(0,3000)+'…');

  fresh();say('open discord','Opening Discord.');context.rememberMessage('assistant','Discord is open.');
  assert.equal((await ask('thanks'))[1].content,'Opening Discord.\nDiscord is open.');

  fresh();say('hello','Hi.','a question that was stopped');
  assert.deepEqual((await ask('another question')).slice(0,-1).map(m=>m.content),['hello','Hi.']);

  for(const request of [{},{groq:true},{cloud:false}])for(const text of ['😀'.repeat(6000),'x'+'😀'.repeat(6000),'مرحبا '.repeat(3000)]){
    fresh();for(let i=0;i<9;i++)say(text,text);
    sent=await ask('ok',{request});assert(sent.length>1);
    assert(sent.slice(0,-1).reduce((n,m)=>n+m.content.length,0)<=(request.groq?4500:request.cloud===false?6500:16000));
  }

  fresh();for(let i=0;i<20;i++){say('question '+i,'answer '+i);assert((await ask('next '+i)).length>=Math.min(2*i+3,9),'Never forgets the last few exchanges.');context.rememberMessage('assistant','reply '+i);}

  fresh();say('yesterday','Old answer.');clock+=7*3600000;
  assert.equal((await ask('good morning')).length,1,'A chat from hours ago is over.');

  fresh();say('my secret plan','Noted.');window.sophiaConversationMemory.forget('messages',1);window.sophiaConversationMemory.forget('messages',0);
  assert(!JSON.stringify(await ask('hi')).includes('secret'),'Forgotten messages are not sent.');

  // A message is in one place at a time, so forgetting or editing it there is enough, before or after it is summarized.
  const memory=window.sophiaConversationMemory;
  for(const wait of [2,5,9,12])for(const change of ['forget','edit']){
    fresh();say('remember my secret word','Noted.');
    for(let i=0;i<wait;i++)say('remember step '+i,'Done '+i);
    const state=memory.snapshot(),found=['messages','older','summary'].flatMap(section=>state[section].map((row,i)=>[section,i,row.content??row])).filter(row=>row[2].includes('secret'));
    assert(found.length<=1,'Kept twice after '+wait+' exchanges.');
    if(found.length)assert(change==='forget'?memory.forget(found[0][0],found[0][1]):memory.edit(found[0][0],found[0][1],'changed'));
    for(let i=0;i<12;i++){assert(!JSON.stringify(await ask('later '+i)).includes('secret'),'Forgotten for good.');context.rememberMessage('assistant','Fine '+i);}
  }

  fresh();say('who won the world cup in 2018?','France.');context.rememberMessage('user','check');let plain;
  await context.modelCall({cloud:true,messages:[{role:'user',content:'Is this visible?'}]},async(command,args)=>{if(command==='chat')plain=args;return null;});
  assert.equal(plain.messages.length,1,'Only the chat gets the conversation, not screen checks or tasks.');
  console.log('PASS follow-up questions carry the real conversation, within every size limit.');
})().catch(error=>{console.error(error);process.exitCode=1;});
