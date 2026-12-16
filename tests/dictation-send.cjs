'use strict';
// Runs a dictated message from the microphone text to the Discord send tool, using the
// real request, job and agent code. Only Discord and the model are simulated. This Discord reacts
// to each action like the real one, so a wrong step leaves it unchanged.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(__dirname+'/../ui/'+name+'.js','utf8');
const plain=value=>JSON.parse(JSON.stringify(value));

async function dictate(heard,person,text,options={}){
  const nodes=new Map(),storage=new Map(),replies=[],questions=[],tools=[];
  const element=()=>({dataset:{},children:[],style:{},checked:false,value:'',open:false,
    addEventListener(type,fn){if(type==='close')this.onclosed=fn;},prepend(){},append(){},remove(){},scrollIntoView(){},setAttribute(){},removeAttribute(){},toggleAttribute(){}});
  const byId=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
  const confirmBox=Object.assign(element(),{showModal(){questions.push(byId('prompt').textContent);setTimeout(()=>{this.returnValue=options.click||'';this.onclosed();});}});
  let submit;const resubmitted=[];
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
    cleanConversation(){},finishClean(){},stopCurrentActivity:()=>false,lastWindow:'',newestSite:'',providerReady:Promise.resolve(),conversationalIntent:()=>null,websites:{},matchedPlaybook:()=>null,
    plannedStep:(op,target)=>({op,target,label:target,kind:'Manage windows'})
  });
  byId('chat-form').requestSubmit=()=>resubmitted.push(question.value);
  const run=code=>vm.runInContext(code,box);
  const app=options.app||{};
  const owner=options.owner||person,away=owner==='Omar'?'Nina':'Omar',label='Message @'+owner;
  const discord={chat:null,focus:'',search:'',box:'',messages:[...(app.history||[])],caption:0,...app};
  const controls=()=>{
    const rows=[{name:'Find or start a conversation',role:'Button'},{name:away+' (direct message), Online',role:'Hyperlink'}];
    if(!app.unlisted)rows.push({name:owner+' (direct message), Idle',role:'Hyperlink'});
    if(discord.focus==='search'){rows.push({name:'Quick switcher',role:'Edit',focused:true});if(!app.noSearchResult&&discord.search.toLowerCase()===owner.toLowerCase())for(let i=0;i<(app.twins||1);i++)rows.push({name:owner+(app.twins?', account_'+i:''),role:'ListItem'});}
    else if(discord.chat)rows.push({name:discord.chat,role:'Button'},...Array.from({length:60},(_,i)=>({name:discord.chat+' , otherchat '+i+' , 11:'+(10+i%50)+' AM',role:'ListItem'})),
      ...discord.messages.map(words=>({name:'Me , '+words+' , 11:59 AM',role:'ListItem'})),{name:'Message @'+discord.chat,role:'Edit',focused:discord.focus==='box'});
    return rows;
  };
  const act=(tool,args)=>{
    if(tool==='key'){if(args.key==='Ctrl+K'){discord.focus='search';discord.search='';}return;}
    if(tool==='control'){
      if(controls().filter(c=>c.name===args.name).length!==1)throw Error('Cannot click a unique visible control.');
      if(/^Message @/.test(args.name)){discord.focus='box';return;}
      discord.chat=args.name.replace(/ \(direct message\).*|, account_.*/,'');discord.focus=app.slowFocus?'':'box';return;
    }
    if(tool==='type'){
      if(discord.focus==='search'){discord.search+=args.text;return;}
      assert.equal(discord.focus,'box','Typing needs a focused field');assert.equal(args.recipient.toLowerCase(),discord.chat.toLowerCase(),'Typed into the wrong chat');
      if(!args.text.startsWith(discord.box))throw Error('There is already other text in that message box. I left it alone. Please clear it first.');
      if(app.interrupted){app.interrupted=false;discord.box=args.text.slice(0,4);discord.focus='';throw Error('Cannot verify the focused composer.');}
      discord.box=args.text;return;
    }
    if(tool==='send'){
      assert.equal(args.recipient.toLowerCase(),discord.chat.toLowerCase());assert.equal(discord.box,args.text,'Only the exact draft may be sent');
      discord.box='';if(!options.unverified)discord.messages.push(args.text);
    }
  };
  box.native=async(command,args)=>{
    if(command==='controls')return {level:options.level||'Trusted',enabled:['Manage windows','Screen snapshot',options.groq?'Groq API':'Claude API','Open apps',...(options.noSend?[]:['Send messages'])]};
    if(command==='agent_begin'){assert.equal(args.groq,!!options.groq);return 'lease';}
    if(command!=='agent_tool')return {};
    if(args.tool==='observe'&&app.renames){app.renames--;throw Error('The target window changed while I read it.');}
    const state={window:'window:70:80',title:discord.chat?'@'+discord.chat+' - Discord':'Friends - Discord',process:'Discord',url:'',width:600,height:500,image:'same-image',controls:controls()};
    if(['bind','observe','resume'].includes(args.tool))return state;
    tools.push({tool:args.tool,recipient:args.args.recipient,text:args.args.text,approved:args.approved});act(args.tool,args.args);return {ok:true};
  };
  for(const name of ['chatgpt','dictation','jobs','desktop-assist','context','memory','screen-items','agent','task-router','requests'])run(source(name));
  const voice=source('conversation');
  run(voice.slice(voice.indexOf('function normalizeVoice('),voice.indexOf('async function speechPacket(')));
  byId('groq-model').value='fixture';const requests=[];
  // A sensible model, unless a test replaces it with one that makes real mistakes.
  const sensible=()=>{
    if(discord.focus==='search')return discord.search?{tool:'control',arguments:{name:owner}}:{tool:'type',arguments:{text:person}};
    if(discord.chat&&discord.chat.toLowerCase()===person.toLowerCase())return discord.focus!=='box'?{tool:'control',arguments:{name:label}}:discord.box===text?{tool:'send',arguments:{}}:{tool:'type',arguments:{text}};
    return {tool:'key',arguments:{key:'Ctrl+K'}};
  };
  box.modelCall=async request=>{
    requests.push(request);
    if(request.messages[0].content.includes('"recipient"')&&request.messages[0].content.includes('User request:'))return options.reads;
    const action=(options.model||sensible)(discord,label);
    if(action instanceof Error)throw action;
    return JSON.stringify({expected:'Next step',...action});
  };
  const say=async words=>{question.value=box.normalizeVoice(words);await submit({target:byId('chat-form'),preventDefault(){},stopImmediatePropagation(){}});};
  await say(heard);
  if(options.only)return {resubmitted:()=>resubmitted,say,replies,requests,tools,questions,draft:()=>run('working.draft')};
  assert(replies.at(-1).includes(text),'The draft is shown: '+replies.at(-1));assert.equal(tools.length,0,'Nothing happens in Discord before approval');
  await say('send it');
  const sent=()=>tools.filter(t=>t.tool==='send').map(plain);
  return {say,sent,requests,questions,replies,discord,tools,draft:()=>run('working.draft')};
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
  assert(groq.requests.length>=5&&groq.requests.every(r=>r.groq===true&&r.cloud===true&&r.structuredAction===true&&r.model==='fixture'));
  if(process.env.MOON_TEST_SIZES)console.log('Request characters:',groq.requests.map(r=>r.messages[0].content.length).join(' '),'· images:',groq.requests.filter(r=>r.snapshot).length);
  // A busy, already open chat. Other people's messages are not sent to the model.
  const open=extra=>({chat:'Maya',focus:'box',...extra}),hello="Hello, I'm sending this via Sophie";
  const message=async(options,heard='tell maya on discord '+hello)=>dictate(heard,'maya',hello,{groq:true,owner:'Maya',...options});
  const delivered=(task,why)=>{
    assert.equal(task.sent().length,1,why+': '+task.replies.join(' / '));assert.deepEqual(plain(task.discord.messages.slice(-1)),[hello],why);
    assert.match(task.replies.at(-1),/^Sent to maya on Discord/,why);assert(task.requests.every(r=>!r.messages[0].content.includes('otherchat ')),why);
    assert(!task.replies.some(r=>/say “continue”/i.test(r)),why);assert.deepEqual(task.questions,[],why);
  };
  // The user's own words from the failed attempts.
  delivered(await message({app:open()},'tell maya on discord '+hello+' and press enter to send it'),'press enter to send it');
  const click=(d,label)=>({tool:'control',arguments:{name:label}});
  // Real mistakes by the model. Each one used to stop the task.
  for(const [why,model] of Object.entries({
    'clicks the message box again and again':click,
    'presses Enter instead of sending':(d,label)=>d.box?{tool:'key',arguments:{key:'Enter'}}:click(d,label),
    'says it is done too early':()=>({tool:'done',arguments:{}}),
    'only waits':()=>({tool:'wait',arguments:{ms:50}}),
    'gives up':()=>({tool:'blocked',arguments:{}}),
    'returns a tool error':()=>Error('The Groq model did not return a usable action. Try again or choose another model.'),
    'adds unknown arguments':()=>({tool:'type',arguments:{text:hello,enter:true}}),
    'writes its own words':()=>({tool:'type',arguments:{text:'Buy now'}}),
    'leaves the task':()=>({tool:'navigate',arguments:{url:'https://example.com'}})
  })){
    delivered(await message({model,app:open()}),why+', chat open');
    delivered(await message({model,app:open({focus:''})}),why+', box not active');
    delivered(await message({model,app:{chat:'Omar',focus:'box'}}),why+', another chat open');
    delivered(await message({model,app:{unlisted:true}}),why+', person not in the list');
  }
  delivered(await message({app:open({box:hello})}),'the text is already there');
  delivered(await message({app:open({box:'Hel'})}),'part of the text is already there');
  delivered(await message({app:open({interrupted:true})}),'typing was interrupted');
  delivered(await message({app:open({renames:1})}),'the window title changed');
  delivered(await message({app:{slowFocus:true}}),'the chat opens without focus');
  delivered(await message({app:open({history:[hello]})}),'the same words were sent before');
  // Someone else's unfinished text is never replaced or sent.
  const busyBox=await message({app:open({box:'my own note'})});
  assert.equal(busyBox.sent().length,0);assert.equal(busyBox.discord.box,'my own note');assert.match(busyBox.replies.at(-1),/didn’t send it.*other text.*still here/);
  busyBox.discord.box='';await busyBox.say('after you write it, just press enter');delivered(busyBox,'just press enter retries the same message');
  await busyBox.say('yes');assert.equal(busyBox.sent().length,1,'A finished message is never sent again');
  const twins=await message({app:{unlisted:true,twins:2}});
  assert.equal(twins.sent().length,0,'Two people with one name are never guessed');
  assert.match(twins.replies.at(-1),/Multiple recipient matches.*account_0.*account_1/i,'Ambiguous candidates are named so the user can choose an exact account');
  assert.equal(twins.draft()?.text,hello,'The exact message remains available after ambiguity');
  const absent=await message({app:{unlisted:true,noSearchResult:true}});
  assert.equal(absent.sent().length,0,'A missing account never receives the message');
  assert.match(absent.replies.at(-1),/Discord recipient not found.*exact username/i,'An absent result is reported with the next useful step');
  assert.equal(absent.draft()?.text,hello,'The message remains available when the account is not listed');
  await absent.say('maya_alt');assert.equal(absent.draft()?.person,'maya_alt','A supplied exact username updates the preserved draft');
  assert.equal(absent.sent().length,0,'Supplying the missing username still requires separate send approval');
  const hidden=await message({unverified:true,app:open()});
  for(const words of ['yes','continue','try again','press enter','send it'])await hidden.say(words);
  assert.equal(hidden.sent().length,1,'An unseen delivery is never repeated');
  // Wording that Sophie does not know is read by the model and shown as a draft.
  const free=await message({only:true,reads:'Sure! {"recipient":"maya","text":"are you free tonight?"}'},'go to maya on discord and ask if she is free tonight then press enter');
  assert.match(free.replies.at(-1),/maya · “are you free tonight\?”/);assert.equal(free.tools.length,0,'Reading a request never sends');
  const invented=await message({only:true,reads:'{"recipient":"Omar","text":"hi"}'},'shoot her a discord message saying hi');
  assert.match(invented.replies.at(-1),/Who should receive/);assert.equal(invented.draft(),null,'The model cannot choose the person');
  const other=await message({only:true,resubmit:true,reads:'{"recipient":"","text":""}'},'write down my discord ideas somewhere');
  assert.equal(other.draft(),null);assert.deepEqual(other.resubmitted(),['write down my discord ideas somewhere'],'Other requests carry on as usual');
  const missing=await message({only:true,reads:'{"recipient":"maya","text":""}'},'i want to write something to maya on discord');
  assert.match(missing.replies.at(-1),/What should I say to maya/);await missing.say("I'll be late");assert.match(missing.replies.at(-1),/“I'll be late”/);
  console.log('PASS dictated Discord message from speech to one approved send, without a click in Trusted.');
  process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
