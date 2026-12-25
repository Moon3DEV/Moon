'use strict';
// Loads the real page scripts, in the order index.html lists them, on a fake screen with no computer
// behind it. say() submits a message exactly as the chat box does and returns what Moon would have done.
// Nothing is opened, played, sent or asked of an AI: those calls are recorded instead.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
// PHRASE_UI points at another copy of the page, to score an older version with the same phrases.
const ui=process.env.PHRASE_UI||path.join(__dirname,'../ui');
const html=fs.readFileSync(path.join(ui,'index.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)\ssrc="([^"]+)"/g)].filter(m=>!/module/.test(m[1])&&m[2]!=='chess.js')
  .map(m=>new vm.Script(fs.readFileSync(path.join(ui,m[2]),'utf8'),{filename:m[2]}));

// An element that accepts anything. Unknown properties are more of the same; known kinds have plain values.
function fake(own={}){
  const store=Object.assign(Object.create(null),own);
  return new Proxy(function(){},{
    get(_,key){
      if(key in store)return store[key];
      if(key===Symbol.toPrimitive)return ()=>'';
      if(key===Symbol.iterator)return function*(){};
      if(typeof key==='symbol'||key==='then')return undefined;
      if(/^(?:value|textContent|innerHTML|innerText|id|className|title|returnValue|nodeName|tagName)$/.test(key))return '';
      if(key==='length'||/^(?:client|offset|scroll)(?:Width|Height|Top|Left)$/.test(key))return 0;
      if(/^(?:open|hidden|checked|disabled|isConnected)$/.test(key))return false;
      if(/^(?:nextSibling|nextElementSibling|previousElementSibling)$/.test(key))return null;
      if(key==='hasAttribute'||key==='contains'||key==='matches')return ()=>false;
      if(key==='getAttribute'||key==='closest')return ()=>key==='closest'?fake():null;
      if(key==='querySelector')return query=>store['? '+query]??=fake();
      if(key==='querySelectorAll'||key==='getAnimations')return query=>query==='button'?[fake(),fake()]:[];
      if(key==='dataset')return store.dataset={};
      return store[key]=fake();
    },
    set(_,key,value){store[key]=value;return true;},
    has:(_,key)=>key in store,
    deleteProperty(_,key){delete store[key];return true;},
    apply:()=>fake(),construct:()=>fake()
  });
}

// realJobs runs the page's own step runner instead of recording the steps. realScreen does the same for screen checks. policy is what Settings allows.
// native answers a command itself, or returns undefined to leave it. With it, AI requests are the page's own and arrive as "chat".
async function openPage({realJobs=false,realScreen=false,policy={},native=null}={}){
  const ticks=[],elements=new Map(),listeners=[],did=[],problems=[];
  const target=(id,own={})=>fake({...own,addEventListener(type,run,capture){if(type==='submit')listeners.push({id,run,capture:capture===true||capture?.capture===true});},removeEventListener(){}});
  const byId=id=>{if(!elements.has(id))elements.set(id,target(id,{id}));return elements.get(id);};
  const memory=new Map([['agent-dry','false']]);
  const localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,String(value)),removeItem:key=>memory.delete(key),clear:()=>memory.clear(),key:n=>[...memory.keys()][n]??null,get length(){return memory.size;}};
  const document=target('document',{getElementById:byId,querySelector:q=>/^#[\w-]+$/.test(q)?byId(q.slice(1)):/^\.(?:media|game)-options$|:popover-open|:not\(#greeting\)/.test(q)?null:fake(),
    querySelectorAll:q=>/role=tab|transport button/.test(q)?Array.from({length:5},()=>fake()):[],createElement:()=>fake(),createDocumentFragment:()=>fake(),readyState:'loading',hidden:false,activeElement:null,body:fake({dataset:{}}),documentElement:fake({dataset:{},lang:'en'})});
  const invoke=async(command,args={})=>{
    const own=await native?.(command,args);if(own!==undefined)return own;
    if(command==='controls')return {level:'Trusted',enabled:['ChatGPT','Local AI','Open apps','Media','Claude API','Groq API','Screen snapshot','Microphone','Manage windows','Coding assistant'],types:[],history:[],...policy};
    if(command==='skill_registry'||command==='list_playbooks')return [];
    if(command==='desktop'){did.push(['media',args.action]);return {ok:true,title:'the song',volume:50};}
    if(command==='set_browser')return ['Opera GX','opera'];
    if(command==='launch')did.push(['launch',args.operation||'open',args.target]);
    return null;
  };
  const box={document,localStorage,sessionStorage:localStorage,console:{log(){},info(){},debug(){},warn(){},error(){}},
    URL,URLSearchParams,TextDecoder,TextEncoder,Intl,AbortController,Event,structuredClone,crypto:globalThis.crypto,performance,queueMicrotask,
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
    setTimeout:()=>0,clearTimeout(){},setInterval:run=>{ticks.push(run);return 0;},clearInterval(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},
    matchMedia:()=>fake({matches:false}),getComputedStyle:()=>fake(),addEventListener(){},removeEventListener(){},dispatchEvent(){},
    navigator:fake({language:'en-GB',onLine:true}),location:{hash:'',href:'',search:'',protocol:'tauri:'},innerWidth:720,innerHeight:560,devicePixelRatio:1,
    fetch:async url=>{const file=path.join(ui,String(url).replace(/^\.?\//,''));const text=fs.readFileSync(file,'utf8');return {ok:true,json:async()=>JSON.parse(text),text:async()=>text};},
    Option:function(){return fake();},Image:function(){return fake();},Audio:function(){return fake({paused:true});},BroadcastChannel:class{postMessage(){}close(){}},
    __TAURI__:{core:{invoke,Channel:class{}},event:{listen:async()=>()=>{}}}};
  for(const name of ['ResizeObserver','MutationObserver','IntersectionObserver'])box[name]=class{observe(){}disconnect(){}unobserve(){}};
  for(const name of ['HTMLElement','Element','Node','HTMLInputElement','KeyboardEvent','FileReader'])box[name]=class{};
  box.window=box.self=box.globalThis=box;
  vm.createContext(box);
  const run=code=>vm.runInContext(code,box);
  for(const script of scripts)try{script.runInContext(box);}catch(error){problems.push(String(error.stack).split('\n')[0]+' '+error.message);}
  // Record the ends of each path. Everything before them is the page's own code.
  const step=s=>[s.op,s.target,...(s.goal?[s.goal]:[])];
  const {runJob,answerScreen,modelCall,newReplyStream,finishReplyStream}=box;
  Object.assign(box,{
    runJob:async steps=>{for(const s of steps)did.push(['step',...step(s)]);},
    openFrame:name=>did.push(['tool',name]),
    answerScreen:async goal=>{did.push(['screen',box.screenCaptureAction(goal)]);},
    researchWeb:async goal=>{did.push(['web',goal]);},
    showPictures:async topic=>{did.push(['pictures',topic]);},
    closeGroup:async request=>{did.push(['close-others',...(request.keep||[]).map(k=>k.raw||String(k))]);},
    closeAppGroup:async group=>{did.push(['close-group',group.name]);},
    saveOpenAsGroup:async name=>{did.push(['save-group',name]);},
    openWordGame:async()=>{did.push(['tool','wordle']);},openSkills:async()=>{did.push(['skills']);},runSkill:async name=>{did.push(['skill',String(name)]);},
    readDiscordMessage:async raw=>{did.push(['discord',raw]);return 'Ready to send?';},
    selectedAI:()=>({permission:'Groq API',request:{cloud:true,model:'test'}}),
    modelCall:async request=>{did.push(['ai',request.messages.at(-1).content]);return 'An answer.';},
    newReplyStream:()=>null,finishReplyStream:()=>false
  });
  if(realJobs)box.runJob=runJob;
  if(realScreen)box.answerScreen=answerScreen;
  if(native)Object.assign(box,{modelCall,newReplyStream,finishReplyStream});
  const turn=box.turn;
  box.turn=(who,words)=>{if(who==='assistant')did.push(['says',String(words)]);return turn(who,words);};
  await box.loadPlaybooks?.();
  await new Promise(resolve=>setImmediate(resolve));
  async function say(text){
    did.length=0;
    const question=byId('question');question.value=text;
    run('window.sophiaBusy=false');
    let stopped=false,cancelled=false;
    const event={type:'submit',target:byId('chat-form'),currentTarget:byId('chat-form'),submitter:null,get defaultPrevented(){return cancelled;},
      preventDefault(){cancelled=true;},stopPropagation(){stopped=true;},stopImmediatePropagation(){stopped=true;}};
    // The path a real submit takes: capture from the document down, then the form, then back up.
    const way=['document','expanded','p-ask','chat-form'],on=(id,capture)=>listeners.filter(l=>l.id===id&&l.capture===capture);
    const order=[...way.flatMap(id=>on(id,true)),...on('chat-form',false)];
    const pending=[];
    const fire=fn=>{if(!stopped){pending.push(Promise.resolve(fn(event)).catch(error=>did.push(['error',String(error.message||error)])));}};
    for(const l of order)fire(l.run);
    const direct=byId('chat-form').onsubmit;
    if(typeof direct==='function')fire(direct);
    for(const id of ['p-ask','expanded','document'])for(const l of on(id,false))fire(l.run);
    await Promise.all(pending);
    await new Promise(resolve=>setImmediate(resolve));
    return did.map(row=>row.slice());
  }
  // The page's own clocks (timer, reminders), run by hand. Returns what Moon said.
  const tick=()=>{did.length=0;for(const run of ticks)try{run();}catch{}return did.map(row=>row.slice());};
  return {say,run,box,problems,tick};
}
module.exports={openPage};
