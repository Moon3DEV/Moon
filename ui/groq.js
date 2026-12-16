'use strict';
// Groq keeps its own key and model. The key goes straight to Windows Credential Manager.
async function groqKeyState(message=''){
  const field=byId('groq-key'),label=byId('groq-state');
  try{
    const [saved,portable]=await Promise.all([native('groq_has_key'),native('portable_mode').catch(()=>false)]);
    byId('groq-forget').hidden=!saved;
    field.placeholder=saved?'Enter a new key to replace the saved one':'Groq API key';
    label.textContent=message||(portable?(saved?'Key active for this session':'Enter a key for this session'):(saved?'Key saved in Windows Credential Manager':'No saved key'));
  }catch(error){label.textContent=String(error);}
}
async function storeGroqKey(){
  const field=byId('groq-key');
  await native('groq_save_key',{key:field.value});
  field.value='';await groqKeyState();
}
function initGroq(){
  const model=byId('groq-model'),list=byId('groq-models'),label=byId('groq-state');
  model.value=localStorage.getItem('moon-groq-model')||model.defaultValue;
  model.onchange=()=>localStorage.setItem('moon-groq-model',model.value.trim());
  byId('groq-save').onclick=()=>storeGroqKey().catch(error=>{label.textContent=String(error);});
  byId('groq-forget').onclick=async()=>{
    try{await native('groq_forget_key');byId('groq-key').value='';await groqKeyState();}
    catch(error){label.textContent=String(error);}
  };
  byId('groq-load').onclick=async()=>{
    const button=byId('groq-load');button.disabled=true;label.textContent='Loading models…';
    try{
      const models=await native('groq_models');if(!models.length)throw Error('No models available.');
      list.replaceChildren(new Option('Choose a model…',''),...models.map(m=>new Option(m.name,m.id)));
      list.hidden=false;list.value=model.value;label.textContent='Models loaded';
    }catch(error){label.textContent=String(error);}
    finally{button.disabled=false;}
  };
  list.onchange=()=>{if(list.value){model.value=list.value;model.onchange();}};
}
