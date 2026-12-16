'use strict';
// Runs a dictated message from the microphone text to the Discord send tool, using the
// real request, job and agent code. Only the desktop helper and the model are simulated.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(__dirname+'/../ui/'+name+'.js','utf8');
const plain=value=>JSON.parse(JSON.stringify(value));

async function dictate(heard,person,text,options={}){
  const nodes=new Map(),storage=new Map(),replies=[],questions=[],tools=[];
  const element=()=>({dataset:{},children:[],style:{},checked:false,value:'',open:false,
    addEventListener(type,fn){if(type==='close')this.onclosed=fn;},prepend(){},append(){},remove(){},scrollIntoView(){},setAttribute(){},removeAttribute(){},toggleAttribute(){}});
  const byId=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
  const confirmBox=Object.assign(element(),{showModal(){questions.push(byId('prompt').textContent);setTimeout(()=>{this.returnValue=options.click||'';this.onclosed();});}});
  let submit,stage=0;
  const question=Object.assign(byId('question'),{oninput(){}});
  const window={addEventListener(){},__TAURI__:{core:{Channel:class{}}}};
  const box=vm.createContext({
    AbortController,setTimeout,clearTimeout,setInterval:(fn,ms)=>setInterval(fn,ms).unref(),clearInterval,URL,console,window,byId,question,confirmBox,
    document:{createElement:element,createElementNS:element,querySelector:element,getElementById:byId,addEventListener(type,fn){if(type==='submit')submit=fn;}},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    pill:byId('pill'),originalTask:'',listening:false,dialog:{open:false},launchTarget:'',mediaIntent:'',cleanTimer:0,
    screenImage:'',fileAttachment:null,sequence:0,frameNames:[],numbers:{},activeSkillReport:null,mode(){},openFrame(){},
    busy(on){window.sophiaBusy=on;},statusText(){},turn(role,words){replies.push(words);},assistantName:()=>'Sophie',providerName:()=>'Fixture',
    isClaude:()=>!options.groq,provider:{value:options.groq?'groq':'claude'},claudeModel:{value:'fixture'},consent:async()=>true,wordCommand:()=>null,isVersionQuestion:()=>false,skillRequest:()=>null,
    cleanConversation(){},finishClean(){},stopCurrentActivity:()=>false,lastWindow:'',newestSite:'',providerReady:Promise.resolve(),conversationalIntent:()=>null,
    plannedStep:(op,target)=>({op,target,label:target,kind:'Manage windows'})
  });
  const run=code=>vm.runInContext(code,box);
  const label='Message @'+person,shown=()=>options.unverified?[]:[{name:text,role:'Text'}];
  // The same route through Discord as the built-in dry run.
  const scenes=[
    ['Friends',[{name:'Friends',role:'TabItem'}],'key',{key:'Ctrl+K'}],
    ['Quick switcher',[{name:'Search',role:'Edit',focused:true}],'type',{text:person}],
    ['Quick switcher results',[{name:person,role:'ListItem'}],'control',{name:person}],
    ['@'+person,[{name:label,role:'Edit',focused:true}],'type',{text}],
    ['@'+person+' draft',[{name:label,role:'Edit',focused:true}],'send',{}],
    ['@'+person+' sent',shown(),'done',{}]
  ];
  if(options.busy){
    // A real Discord window: long chat, direct messages and the recipient's chat already open.
    const chat=[{name:'Find or start a conversation',role:'Button'},{name:person+' (direct message), Idle',role:'Hyperlink'},{name:person,role:'Button'},...Array.from({length:60},(_,i)=>({name:person+' , otherchat '+i+' , 11:'+(10+i%50)+' AM',role:'ListItem'}))];
    const field=focused=>({name:label,role:'Edit',focused});
    scenes.splice(0,scenes.length,
      ['@'+person,[...chat,field(false)],'control',{name:options.busy==='link'?person+' (direct message), Idle':label}],
      ['@'+person+' ready',[...chat,field(true)],'type',{text}],['@'+person+' draft',[...chat,field(true)],'send',{}],
      ['@'+person+' sent',[...chat,{name:'Me , '+text+' , 11:59 AM',role:'ListItem'},field(true)],'done',{}]);
  }
  let failures=options.toolErrors||0;
  box.native=async(command,args)=>{
    if(command==='controls')return {level:options.level||'Trusted',enabled:['Manage windows','Screen snapshot',options.groq?'Groq API':'Claude API','Open apps',...(options.noSend?[]:['Send messages'])]};
    if(command==='agent_begin'){assert.equal(args.groq,!!options.groq);return 'lease';}
    if(command!=='agent_tool')return {};
    const state={window:'window:70:80',title:scenes[stage][0],process:'Discord',url:'',width:600,height:500,image:'image-'+stage,controls:scenes[stage][1]};
    if(['bind','observe','resume'].includes(args.tool))return state;
    tools.push({tool:args.tool,recipient:args.args.recipient,text:args.args.text,approved:args.approved});stage++;return {ok:true};
  };
  for(const name of ['chatgpt','dictation','jobs','context','memory','screen-items','agent','task-router','requests'])run(source(name));
  const voice=source('conversation');
  run(voice.slice(voice.indexOf('function normalizeVoice('),voice.indexOf('async function speechPacket(')));
  byId('groq-model').value='fixture';const requests=[];
  box.modelCall=async request=>{requests.push(request);if(failures-->0)throw Error('The Groq model did not return a usable action. Try again or choose another model.');return JSON.stringify({tool:scenes[stage][2],arguments:scenes[stage][3],expected:'Step '+stage,verified:stage>0,evidence:scenes[stage][0]});};
  const say=async words=>{question.value=box.normalizeVoice(words);await submit({target:byId('chat-form'),preventDefault(){},stopImmediatePropagation(){}});};
  await say(heard);
  assert(replies.at(-1).includes(text),'The draft is shown: '+replies.at(-1));assert.equal(tools.length,0,'Nothing happens in Discord before approval');
  await say('send it');
  const sent=()=>tools.filter(t=>t.tool==='send').map(plain);
  return {say,sent,requests,questions,replies,draft:()=>run('working.draft')};
}
(async()=>{
  // Punctuation at the end is what the precise speech engine returns most often.
  for(const [heard,person,text] of [
    ['Tell Maya on Discord are you free?','Maya','are you free?'],
    ["tell maya on discord i'll be late",'maya',"i'll be late"],
    ['Sophie, tell Maya on Discord: Call me back, please.','Maya','Call me back, please.']
  ]){
    const task=await dictate(heard,person,text);
    assert.deepEqual(task.sent(),[{tool:'send',recipient:person,text,approved:true}],heard+' '+task.replies.join(' / '));
    assert.deepEqual(task.questions,[],'No click is needed: '+heard);assert.equal(task.draft(),null);
    await task.say('send it');assert.equal(task.sent().length,1,'A second “send it” does nothing');
  }
  const lost=await dictate('tell maya on discord hi there','maya','hi there',{unverified:true});
  assert.equal(lost.sent().length,1);assert.match(lost.replies.join('\n'),/unverified|could not|couldn’t|not observed/i);
  await lost.say('send it');assert.equal(lost.sent().length,1,'An unconfirmed message is never sent twice');
  const blocked=await dictate('tell maya on discord hi there','maya','hi there',{noSend:true});
  assert.equal(blocked.sent().length,0,'Send messages must be enabled');
  const guarded=await dictate('tell maya on discord hi there','maya','hi there',{level:'Guarded'});
  assert.deepEqual(guarded.questions,['Allow screen access for this task?']);assert.equal(guarded.sent().length,0,'Guarded still needs its click');assert.match(guarded.replies.join(' '),/Screen access cancelled/);
  const allowed=await dictate('tell maya on discord hi there','maya','hi there',{level:'Guarded',click:'yes'});
  assert.deepEqual(allowed.questions,['Allow screen access for this task?']);assert.equal(allowed.sent().length,1);
  const groq=await dictate('tell maya on discord hi there','maya','hi there',{groq:true});
  assert.equal(groq.sent().length,1,groq.replies.join(' / '));assert.deepEqual(groq.questions,[]);
  assert(groq.requests.length>=6&&groq.requests.every(r=>r.groq===true&&r.cloud===true&&r.structuredAction===true&&r.model==='fixture'));
  if(process.env.MOON_TEST_SIZES)console.log('Request characters:',groq.requests.map(r=>r.messages[0].content.length).join(' '),'· images:',groq.requests.filter(r=>r.snapshot).length);
  for(const busy of ['open','link'])for(const person of ['Maya','KJ']){
    const task=await dictate('tell '+person+' on discord hi there',person,'hi there',{groq:true,busy,toolErrors:1});
    assert.equal(task.sent().length,1,busy+' '+person+': '+task.replies.join(' / '));
    assert(task.requests.every(r=>!r.messages[0].content.includes('otherchat ')),'Other messages are not sent to the model');
  }
  console.log('PASS dictated Discord message from speech to one approved send, without a click in Trusted.');
  process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
