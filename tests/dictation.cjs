'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(__dirname+'/../ui/'+name+'.js','utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
let now=1000000;
class Clock extends Date{static now(){return now;}}
const storage=new Map(),sends=[],questions=[];
const box=vm.createContext({
  console,URL,Date:Clock,setInterval(){},setTimeout,clearTimeout,window:{addEventListener(){}},
  document:{querySelector:()=>null,addEventListener(){}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,clarifiedTarget:null,subject:'',toolBatch:{frames:[]},
  lastWindow:'',newestSite:'',assistantName:()=>'Sophie',recentTarget:()=>null
});
const run=code=>vm.runInContext(code,box);
run(source('dictation'));
const jobs=source('jobs'),agent=source('agent'),voice=source('conversation');
run(jobs.slice(jobs.indexOf('function requestBody('),jobs.indexOf('function desktopStep(')));
run(source('memory'));
run(agent.slice(agent.indexOf('function messageContract('),agent.indexOf('const agentTools=')));
run(voice.slice(voice.indexOf('function normalizeVoice('),voice.indexOf('async function speechPacket(')));

// What Moon would answer to a microphone phrase, through the same cleanup steps.
const say=heard=>{const raw=box.normalizeVoice(heard);box.heard=raw;run('interpretation=understand(heard)');return box.memoryIntent(raw,box.requestBody(raw));};
const draft=()=>{const d=run('working.draft');return d&&plain(d);};
const reset=()=>{run('working=emptyWorking();dictationApproval=null;draftShownAt=0');};

// The recipient and the exact words, as either speech engine might return them.
for(const [heard,person,text] of [
  ["tell maya on discord i'll be late",'maya',"i'll be late"],
  ["Tell Maya on Discord, I'll be late.",'Maya',"I'll be late."],
  ["Tell Maya on Discord: I'll be late.",'Maya',"I'll be late."],
  ["tell maya on discord that i'll be late tonight",'maya',"i'll be late tonight"],
  ["tell maya i'm on my way on discord",'maya',"i'm on my way"],
  ["tell maya i think that works on discord",'maya','i think that works'],
  ["tell maya smith on discord i'm on my way",'maya smith',"i'm on my way"],
  ["on discord tell maya i'm on my way",'maya',"i'm on my way"],
  ["message maya on discord saying i'll be late",'maya',"i'll be late"],
  ["send maya a message on discord saying i'm on my way",'maya',"i'm on my way"],
  ["send a message to maya on discord saying i'm on my way",'maya',"i'm on my way"],
  ["send a message on discord to maya saying i'm on my way",'maya',"i'm on my way"],
  ["send a discord message to maya i'm on my way",'maya',"i'm on my way"],
  ["say happy birthday to maya on discord",'maya','happy birthday'],
  ["reply to maya on discord yes that works",'maya','yes that works'],
  ["find maya on discord and tell her i'm home",'maya',"i'm home"],
  ["Hey Sophie, tell Maya on Discord are you free tomorrow?",'Maya','are you free tomorrow?'],
  ["can you tell maya on discord call me back please",'maya','call me back please'],
  ["tell maya on discord i saw the news on discord",'maya','i saw the news on discord'],
  ["text maya i'm on my way",'maya',"i'm on my way"],
  ["Message Maya Smith saying hello",'Maya Smith','hello']
]){
  reset();const answer=say(heard);
  assert.deepEqual(draft(),{person,text},heard);
  assert(answer.reply.includes(person)&&answer.reply.includes(text),'The draft must be shown: '+heard);
  assert(!answer.sendGoal,'Dictating must never send by itself: '+heard);
}

// Other requests stay out of the message path.
for(const heard of [
  'tell me a joke','tell me about discord','what is on discord','open discord','how do i send a message to maya on discord',
  'find maya on discord','message me on discord later','send a message in discord','message maya on discord',
  'tell jokes about cats','play something on youtube',"message maya on discord while i'm away","reply to maya on discord while i'm away",
  'say hello','send the file to maya'
]){
  reset();const answer=say(heard);assert.equal(draft(),null,heard);assert(!answer?.sendGoal,heard);
}
assert.equal(box.messageContract('tell jokes about cats'),null);
assert.deepEqual(plain(box.messageContract("Open Discord, find Maya, and tell her I'll be late")),{recipient:'Maya',text:"I'll be late"});
assert.notEqual(box.messageContract("send maya a message on discord saying i'm here").recipient,'on discord');

// Nicknames, unknown people and corrections.
storage.set('assistant-memory','Omar is my brother');
reset();say("tell my brother on discord i'm home");assert.deepEqual(draft(),{person:'Omar',text:"i'm home"});
reset();assert.match(say("tell my boss on discord i'm ill").reply,/Who should receive/);assert.equal(draft(),null);
assert(!say('send it')?.sendGoal,'Nothing can be sent before a recipient is known');
assert.deepEqual(say('Maya')&&draft(),{person:'Maya',text:"i'm ill"});
say('actually say are you around?');assert.deepEqual(draft(),{person:'Maya',text:'are you around?'});
assert.match(say('send it to Sofia').reply,/Sofia/);assert.deepEqual(draft(),{person:'Sofia',text:'are you around?'});
say('cancel that message');assert.equal(draft(),null);assert(!say('send it')?.sendGoal);
reset();assert.match(say('tell maya on discord '+'a'.repeat(1001)).reply,/too long/);assert.equal(draft(),null);

// "Send it" approves exactly the message on screen, once.
for(const words of ['send it','Send it.','yes, send it','send it now','Sophie, send it please']){
  reset();say('tell maya on discord saying is better than doing');const goal=say(words)?.sendGoal;
  assert(goal,words);
  assert.equal(box.takeDictationApproval(goal+' '),null,'A different task must not use the approval');
  assert.equal(box.takeDictationApproval(goal),null,'A mismatched attempt uses it up');
  const approval=plain(box.takeDictationApproval(say(words).sendGoal));
  assert.equal(approval.recipient,'maya');assert.equal(approval.text,draft().text);
  assert.equal(box.takeDictationApproval(goal),null,'One approval, one send');
}
for(const words of ['yes','okay','go ahead','do it',"don't send it"]){reset();say('tell maya on discord hi');assert(!say(words)?.sendGoal,words);}
reset();say('tell maya on discord hi');now+=120001;
assert.match(say('send it').reply,/maya.*hi/,'An old draft is shown again first');assert(say('send it').sendGoal);
reset();say('tell maya on discord hi');run('draftShownAt=0');assert(say('send it').reply,'A restored draft is shown again first');

// The real send step: which approvals open the dialog, and what is sent.
const start=agent.indexOf("        const send=a.tool==='send'"),end=agent.indexOf("        if(!dry&&['click','context','move'",start);
const tail=agent.slice(agent.indexOf('        // Forget the draft first'),agent.indexOf('        if(before)await browserContext(before,args.url);'));
assert(start>0&&end>start&&tail);
Object.assign(box,{
  invoke:async()=>({level:'Trusted'}),agentTrusted:{value:''},binding:{process:'Discord',title:'@maya'},protectedEffect:()=>null,
  agentPermission:async kind=>{if(box.denied)throw Error('Enable '+kind+' in Permissions.');},check(){},dry:false,step:1,denied:false,
  agentQuestion:async(title,detail)=>{questions.push(detail);return false;},
  tool:async(name,args,approved)=>{if(name==='send'){sends.push({...args,approved,draft:draft()});throw Error('delivery unverified');}return {};}
});
run('async function sendStep(scope,approval,a={tool:"send",arguments:{}},obs={}){let args={};'+agent.slice(start,end)+tail+'}');
(async()=>{
  reset();say('tell maya on discord hi');
  const approval=box.takeDictationApproval(say('send it').sendGoal),scope={message:{recipient:'maya',text:'hi'}};
  box.denied=true;await assert.rejects(box.sendStep(scope,approval),/Enable Send messages/);assert.equal(sends.length,0);
  box.denied=false;await assert.rejects(box.sendStep(scope,approval),/unverified/);
  assert.equal(questions.length,0,'The spoken approval replaces the click');
  assert.deepEqual(plain(sends[0]),{recipient:'maya',text:'hi',step:1,approved:true,draft:null});
  assert(!say('send it')?.sendGoal,'An unconfirmed delivery must not be sent twice');
  await assert.rejects(box.sendStep(scope,null),/cancelled/);
  await assert.rejects(box.sendStep({message:{recipient:'maya',text:'changed'}},approval),/cancelled/);
  await assert.rejects(box.sendStep({message:{recipient:'omar',text:'hi'}},approval),/cancelled/);
  assert.equal(questions.length,3,'Anything else still asks');assert.equal(sends.length,1);
  const page=fs.readFileSync(__dirname+'/../ui/index.html','utf8');
  assert(page.indexOf('dictation.js')>0&&page.indexOf('dictation.js')<page.indexOf('src="conversation.js"'));
  console.log('PASS Discord dictation: wording, exact text, corrections, spoken approval, single send.');
})().catch(error=>{console.error(error);process.exitCode=1;});
