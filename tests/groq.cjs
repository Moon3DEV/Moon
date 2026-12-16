'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=name=>fs.readFileSync(path.join(__dirname,'../ui',name),'utf8');
const html=ui('index.html'),fields=new Map(),storage=new Map(),calls=[];
const byId=id=>{
  assert.ok(html.includes('id="'+id+'"'),id);
  if(!fields.has(id))fields.set(id,{value:'',defaultValue:id==='groq-model'?'qwen/qwen3.8-27b':'',hidden:true,options:[],replaceChildren(...rows){this.options=rows;}});
  return fields.get(id);
};
let saved=false,failure='';
const context=vm.createContext({byId,provider:{value:'groq'},isClaude:()=>false,claudeModel:{value:'claude-example'},localModel:{value:'local-example'},
  Option:class{constructor(name,value){this.name=name;this.value=value;}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  native:async(command,args)=>{
    calls.push([command,args]);if(failure&&command.startsWith('groq_'))throw Error(failure);
    if(command==='groq_save_key')saved=true;if(command==='groq_forget_key')saved=false;
    if(command==='groq_has_key')return saved;if(command==='groq_models')return [{id:'a/one',name:'a/one'}];
    return false;
  }});
vm.runInContext(ui('chatgpt.js'),context);vm.runInContext(ui('groq.js'),context);
(async()=>{
  context.initGroq();await context.groqKeyState();
  assert.match(byId('groq-state').textContent,/No saved key/);assert.equal(byId('groq-forget').hidden,true);
  const ai=()=>JSON.parse(JSON.stringify(context.selectedAI()));
  assert.deepEqual(ai(),{permission:'Groq API',request:{cloud:true,bridge:false,chatgpt:false,model:'qwen/qwen3.8-27b',groq:true}});
  byId('groq-key').value='gsk_example0123456789';await byId('groq-save').onclick();
  assert.equal(byId('groq-key').value,'','The key is cleared from the page once saved');
  assert.equal(byId('groq-forget').hidden,false);assert(![...storage.values()].join().includes('gsk_'),'The key never enters page storage');
  await byId('groq-load').onclick();assert.equal(byId('groq-models').hidden,false);
  byId('groq-models').value='a/one';byId('groq-models').onchange();
  assert.equal(ai().request.model,'a/one');assert.equal(storage.get('moon-groq-model'),'a/one');
  failure='Groq rejected the key.';byId('groq-key').value='typed';await byId('groq-save').onclick();
  assert.match(byId('groq-state').textContent,/rejected/);assert.equal(byId('groq-key').value,'typed');
  await byId('groq-load').onclick();assert.equal(byId('groq-load').disabled,false);failure='';
  await byId('groq-forget').onclick();assert.equal(saved,false);
  for(const name of ['device','claude','code','chatgpt']){context.provider.value=name;assert.equal('groq' in ai().request,false,name);}
  assert(html.indexOf('src="groq.js"')<html.indexOf('src="sophia.js"'));
  const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/main.rs'),'utf8');
  for(const command of new Set(calls.map(c=>c[0]).filter(c=>c.startsWith('groq_'))))assert(native.includes('groq::'+command),command);
  console.log('PASS Groq settings, key handling, model choice, failure and provider isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
