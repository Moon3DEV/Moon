'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=name=>fs.readFileSync(path.join(__dirname,'../ui',name),'utf8');
const html=ui('index.html');
const fields=new Map(),storage=new Map(),actions=[];
const byId=id=>{
  assert.ok(html.includes('id="'+id+'"'),id);
  if(!fields.has(id))fields.set(id,{value:'',open:false,replaceChildren(){this.value='';},add(opt){if(!this.value)this.value=opt.value;},showModal(){this.open=true;},close(){this.open=false;}});
  return fields.get(id);
};
let connected=false,unavailable=false;
const context=vm.createContext({
  pill:{dataset:{mode:'idle'},hasAttribute:()=>false},
  mode(name){context.pill.dataset.mode=name;},
  byId,provider:{value:'chatgpt'},isClaude:()=>context.provider.value==='claude',claudeModel:{value:'claude-example'},localModel:{value:'local-example'},
  Option:class{constructor(name,value){this.name=name;this.value=value;}},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  native:async(cmd,{action})=>{
    assert.equal(cmd,'chatgpt_account');actions.push(action);
    if(unavailable)throw Error('Unavailable');
    if(action==='login')connected=true;
    if(action==='disconnect')connected=false;
    return {connected,models:[{id:'one'},{id:'two'}]};
  }
});
vm.runInContext(ui('chatgpt.js'),context);
(async()=>{
  context.initChatGPT();
  await context.chatGPTAccount('status');
  assert.equal(context.selectedAI().request.model,'');
  await byId('chatgpt-login').onclick();
  assert.equal(context.pill.dataset.mode,'open','The notice must be visible after browser sign-in collapses the island');
  assert.ok(byId('chatgpt-notice').open);
  byId('chatgpt-accept').onclick();
  assert.equal(context.selectedAI().permission,'ChatGPT');
  assert.equal(context.selectedAI().request.model,'one');
  byId('chatgpt-model').onchange({target:{value:'two'}});
  await context.chatGPTAccount('status');
  assert.equal(context.selectedAI().request.model,'two');
  assert.deepEqual(actions,['status','login','status','models']);
  unavailable=true;
  await byId('chatgpt-refresh').onclick();
  assert.equal(context.selectedAI().request.model,'');
  assert.match(byId('chatgpt-status').textContent,/Unavailable/);
  unavailable=false;
  await byId('chatgpt-disconnect').onclick();
  assert.equal(storage.has('moon-chatgpt-model'),false);
  assert.equal(context.selectedAI().request.model,'');
  for(const [provider,permission,model] of [['device','Local AI','local-example'],['claude','Claude API','claude-example'],['code','Coding assistant','default']]){
    context.provider.value=provider;
    const ai=context.selectedAI();
    assert.equal(ai.permission,permission);assert.equal(ai.request.model,model);assert.equal(ai.request.chatgpt,false);
  }
  console.log('PASS simulated ChatGPT settings, model restore, failure, disconnect and provider isolation.');
})().catch(err=>{console.error(err);process.exitCode=1;});
