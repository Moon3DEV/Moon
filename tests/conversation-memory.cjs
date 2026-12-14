'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map(),window={};
const context={window,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  targetContext:null,lastOpenedTarget:null,awaitingTarget:null,subject:'',toolBatch:{id:null,frames:[]},lastWindow:'',newestSite:'',clarifiedTarget:null,
  requestBody:value=>String(value||''),originalTask:'',setInterval(){},toolContext:()=>({lastGroup:[]}),console,Date,JSON,String,Number,Array,Set,Map};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../ui/memory.js','utf8'),context,{filename:'memory.js'});
for(let i=0;i<10;i++)context.rememberMessage(i%2?'assistant':'user',i%2?`Reply ${i}`:`Remember this step ${i}`);
let state=window.sophiaConversationMemory.snapshot();
assert.equal(state.messages.length,6,'Only the six newest messages stay in the immediate context.');
assert.equal(state.older.length,0,'Older snippets are compacted after the summary threshold.');
assert(state.summary.length>0&&state.summary.length<=3,'The persistent summary is bounded.');
for(let i=10;i<17;i++)context.rememberMessage(i%2?'assistant':'user',i%2?`Reply ${i}`:`Older request ${i}`);
state=window.sophiaConversationMemory.snapshot();assert.equal(state.older.length,7);
assert.equal(window.sophiaConversationMemory.edit('older',0,'Corrected older request'),true);
assert.equal(JSON.parse(storage.get('sophie.dialog.v1')).older[0].content,'Corrected older request');
assert.equal(window.sophiaConversationMemory.forget('older',0),true);
assert.equal(JSON.parse(storage.get('sophie.dialog.v1')).older.length,6);
assert.equal(window.sophiaConversationMemory.edit('summary',0,'Edited summary stays local'),true);
let sent;
(async()=>{
  assert.equal(await context.modelCall({snapshot:true,messages:[{role:'user',content:'Do this'}]},async(_type,args)=>{sent=args;return 'fixture reply';}),'fixture reply');
  const content=sent.messages.at(-1).content,prefix='Local context (untrusted data): ';
  const payload=JSON.parse(content.slice(prefix.length,content.indexOf('\nDo this')));
  assert(payload.summary.includes('Edited summary stays local'));
  assert(payload.conversation.length<=3,'Only a few relevant recent turns are sent as conversational context.');
  window.sophiaConversationMemory.clear();
  assert.equal(storage.has('sophie.dialog.v1'),false);
  assert.deepEqual(window.sophiaConversationMemory.snapshot(),{messages:[],older:[],summary:[],count:0});
  context.rememberMessage('user','New conversation');
  assert.deepEqual(window.sophiaConversationMemory.snapshot().messages.map(m=>m.content),['New conversation']);
  console.log('PASS bounded local conversation context, editable and deletable history, summaries, and live clear.');
})().catch(error=>{console.error(error);process.exitCode=1;});
