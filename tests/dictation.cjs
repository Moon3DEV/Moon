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
  ["Message Maya Smith saying hello",'Maya Smith','hello'],
  ["to: Maya\nSend: Hello, I'm on my way",'Maya',"Hello, I'm on my way"],
  ["To: Maya Smith on Discord Message: hello",'Maya Smith','hello'],
  ["tell maya on discord i'm on my way and send it",'maya',"i'm on my way"],
  ["tell moon on discord Hello, I'm sending this via Sophie and press enter to send it",'moon',"Hello, I'm sending this via Sophie"],
  ["tell maya on discord i'm on my way and press enter",'maya',"i'm on my way"],
  ["tell maya on discord i'm on my way then hit enter",'maya',"i'm on my way"],
  ["tell maya on discord i'm on my way, after you write it just press enter",'maya',"i'm on my way"],
  ["tell maya on discord i'm on my way and then press the enter key to send the message please",'maya',"i'm on my way"],
  ["tell maya on discord open cmd, type ipconfig and press enter",'maya',"open cmd, type ipconfig and press enter"],
  ["tell maya on discord i will send it",'maya',"i will send it"],
  ["tell maya on discord can you send it",'maya',"can you send it"],
  ["let maya know on discord that i'm running late",'maya',"i'm running late"],
  ["write maya on discord i'm running late",'maya',"i'm running late"],
  ["message maya on discord and say i'm running late",'maya',"i'm running late"]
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

// A reply such as "continue" is not a name, and an old question does not linger.
for(const words of ['continue','yes','try again']){
  reset();say("tell my boss on discord i'm ill");say(words);assert.equal(draft(),null,words);
  say('Maya');assert.equal(draft()?.person,'Maya','The question still stands after: '+words);
}
reset();say("tell my boss on discord i'm ill");say('what is the weather like');say('Maya');assert.equal(draft(),null,'Another request drops the question');

// Discord lists every message by its author's name. Only real choices count as people.
const chat=[{name:'Find or start a conversation',role:'Button',x:0,y:0,w:100,h:20},{name:'Maya (direct message), Idle',role:'Hyperlink',x:0,y:50,w:100,h:20},{name:'Maya',role:'Button'},
  {name:'Maya , see you later , 11:41 AM',role:'ListItem'},{name:'Maya , ok , 23:42',role:'ListItem'},{name:'Omar (direct message), Online',role:'Hyperlink'},{name:'Message @Maya',role:'Edit',x:200,y:900,w:500,h:50}];
const who=name=>plain(box.discordRecipients(chat,name)).map(c=>c.name);
assert.deepEqual(who('Maya'),['Maya (direct message), Idle']);assert.deepEqual(who('May'),[],'Part of a name is not a match');
assert.equal(box.discordRecipients([{name:'Maya, maya_one',role:'ListItem'},{name:'Maya, maya_two',role:'ListItem'}],'Maya').length,2,'Two people still need a choice');
assert.equal(box.discordRecipients([{name:'KJ (mensagem direta), Offline',role:'Hyperlink'},{name:'KJ (mensagem direta) · KJ',role:'ListItem'}],'KJ').length,1,'Localized duplicate labels for one Discord conversation are one recipient');
assert.equal(box.discordRecipients([{name:'KJ (mensagem direta), Offline',role:'Hyperlink'},{name:'KJ (mensagem direta) · kj_alt',role:'ListItem'}],'KJ').length,2,'A separately identified Discord username stays ambiguous');
assert.equal(box.discordRecipients([{name:'KJ (mensagem direta), Offline',role:'Hyperlink'},{name:'KJ · kj_alt',role:'ListItem'}],'KJ').length,2,'A direct-message match must not hide a distinct search result');
assert(!plain(box.discordControls(chat,{recipient:'Maya',text:'hi'})).some(c=>/Omar|see you later/.test(c.name)),'Other chats stay on this PC');
// What Discord shows decides the step once the right chat is open.
const scene=(focused,drafted,extra=[])=>box.discordNext({app:'discord',message:{recipient:'maya',text:'hi'},drafted},{controls:[...chat.filter(c=>c.role!=='Edit'),{name:'Message @Maya',role:'Edit',focused},...extra]});
assert.equal(scene(false,false).tool,'control');assert.equal(scene(true,false).arguments.text,'hi');assert.equal(scene(true,true).tool,'send');
assert.equal(scene(true,false,[{name:'Message @Maya',role:'Edit'}]),null,'Two matching boxes are never guessed');
assert.equal(box.discordNext({app:'discord',message:{recipient:'omar',text:'hi'}},{controls:chat}),null,'Another person’s chat is never used');
assert.equal(box.discordNext({app:'discord',message:{recipient:'maya',text:'hi'},drafted:true,sent:true},{controls:chat}),null,'Nothing happens after sending');
const route=action=>plain(box.discordStep(action,{app:'discord',message:{recipient:'Maya',text:'hi'}},{controls:chat}));
assert.deepEqual(route({tool:'control',arguments:{name:'Find or start a conversation'}}),{tool:'key',arguments:{key:'Ctrl+K'}});
assert.deepEqual(route({tool:'click',arguments:{x:50,y:10}}),{tool:'key',arguments:{key:'Ctrl+K'}});
assert.deepEqual(route({tool:'click',arguments:{x:300,y:920}}),{tool:'control',arguments:{name:'Message @Maya'}});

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
// Everyday answers work too, but only directly after the draft is shown.
for(const words of ['yes','Yes.','okay','yes please','go ahead','do it','continue','try again','looks good','press enter','just press enter','hit enter to send it','after you write it, just press enter','write it and press enter','now send it','okay, press send']){
  reset();say('tell maya on discord hi');assert(say(words)?.sendGoal,words);
}
for(const words of ['yes','okay','go ahead','do it','continue','try again']){
  reset();say('tell maya on discord hi');say('what is the weather like');assert(!say(words)?.sendGoal,'Too late: '+words);assert(say('send it')?.sendGoal);
}
for(const words of ["don't send it",'no','cancel','never mind']){reset();say('tell maya on discord hi');assert(!say(words)?.sendGoal,words);assert.equal(draft(),null,words);}
for(const words of ['yes','after you write it, just press enter','press enter']){reset();assert(!say(words)?.sendGoal,'Nothing to send: '+words);}
reset();say('tell maya on discord hi');say('no, say see you at nine');assert.deepEqual(draft(),{person:'maya',text:'see you at nine'});
reset();say('tell maya on discord hi');say('say hello to omar on discord');assert.deepEqual(draft(),{person:'omar',text:'hello'});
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
