'use strict';
// Credentials are managed only by the native account command.
function selectedAI(){
  const chatgpt=provider.value==='chatgpt',bridge=provider.value==='code',groq=provider.value==='groq';
  const cloud=chatgpt||groq||isClaude();
  const permission=chatgpt?'ChatGPT':groq?'Groq API':bridge?'Coding assistant':cloud?'Claude API':'Local AI';
  const model=chatgpt?byId('chatgpt-model').value:groq?byId('groq-model').value.trim():bridge?'default':(cloud?claudeModel:localModel).value.trim();
  return {permission,request:{cloud,bridge,chatgpt,model,...(groq?{groq:true}:{})}};
}
let accountPending=false;
async function chatGPTAccount(action){
  if(accountPending||!native)return;
  const status=byId('chatgpt-status'),models=byId('chatgpt-model');
  const buttons=['chatgpt-login','chatgpt-refresh','chatgpt-disconnect'].map(byId);
  accountPending=true;
  buttons.forEach(b=>b.disabled=true);
  models.disabled=true;
  status.textContent=action==='login'?'Finish signing in in your browser…':'Checking connection…';
  try{
    let result=await native('chatgpt_account',{action});
    if(action==='status'&&result.connected)result=await native('chatgpt_account',{action:'models'});
    models.replaceChildren();
    if(action==='disconnect')localStorage.removeItem('moon-chatgpt-model');
    if(!result.connected){status.textContent='Disconnected';return;}
    const saved=localStorage.getItem('moon-chatgpt-model');
    for(const entry of result.models)models.add(new Option(entry.name||entry.id,entry.id));
    if(result.models.some(m=>m.id===saved))models.value=saved;
    status.textContent='Connected · Uses your ChatGPT plan or credits. Manage usage in ChatGPT settings.';
    if(action==='login'&&!localStorage.getItem('moon-plan-notice')){
      const notice=byId('chatgpt-notice');
      // Browser sign-in may have collapsed the island while we were waiting.
      if(!notice.open){
        if(pill.dataset.mode!=='open'||pill.hasAttribute('data-preview'))mode('open');
        notice.showModal();
      }
    }
  }catch(error){
    models.replaceChildren();
    status.textContent=String(error);
  }finally{
    buttons.forEach(b=>b.disabled=false);
    models.disabled=!models.value;
    accountPending=false;
  }
}
function initChatGPT(){
  for(const [id,action] of [['login','login'],['refresh','models'],['disconnect','disconnect']])
    byId('chatgpt-'+id).onclick=()=>chatGPTAccount(action);
  byId('chatgpt-model').onchange=e=>localStorage.setItem('moon-chatgpt-model',e.target.value);
  byId('chatgpt-accept').onclick=()=>{
    localStorage.setItem('moon-plan-notice','1');
    byId('chatgpt-notice').close();
  };
}
