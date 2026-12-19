'use strict';
for(const key of [['agent','never','mouse'],['preferred','browser']].map(parts=>parts.join('-')))localStorage.removeItem(key);
const codingFolder=byId('coding-folder'), codingAgent=byId('coding-agent');
for(const [field,fallback] of [[codingAgent,'Codex'],[codingFolder,'']]){
  field.value=localStorage.getItem(field.id)??fallback;
  localStorage.setItem(field.id,field.value);
  field.onchange=()=>localStorage.setItem(field.id,field.value.trim());
}
segmented(codingAgent);
function memoryReply(words){
  if(/^(?:what(?:'s| is) my (?:web )?browser|which (?:web )?browser do i use)$/i.test(words))
    return 'You use '+(globalThis.moonBrowser?.name||'Opera GX')+'.';
  if(/^what do you remember(?: about me)?$/i.test(words))
    return ['You use '+(globalThis.moonBrowser?.name||'Opera GX')+'.',preference.value].filter(Boolean).join('\n')||'Your memory is empty.';
  const command=/^remember (?:that )?(.+)$/i.exec(words)||/^(.+?)[,.!]?\s+remember (?:it|that|this)$/i.exec(words);
  if(!command)return null;
  const fact=command[1].replace(/[,!.]+$/,'').trim();
  const facts=[...new Set([...preference.value.split('\n').filter(Boolean),fact])].join('\n');
  if(facts.length>2000)return 'Memory is full. Edit your saved preferences in the control panel.';
  preference.value=facts;preference.onchange();return 'I’ll remember that. '+fact;
}

function formatSpend(eur,partial){if(partial&&!eur)return 'Price unavailable';return (partial?'≥ ':'')+new Intl.NumberFormat('en-GB',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:5}).format(eur);}
function usageSummary(rows){
  let input=0,output=0,usd=0,unpriced=false;
  for(const [id,r] of Object.entries(rows)){
    input+=r.input+r.cached+r.created;output+=r.output;
    const haiku55=/^claude-haiku-5-5(?:-|$)/.test(id);
    const rate=haiku55 ? 0.1 : /^claude-haiku-4-5(?:-|$)/.test(id)?1:/^claude-sonnet-4(?:-(?:5|6|\d{8}))?$/.test(id)||/^claude-sonnet-4-[56]-\d{8}$/.test(id)?3:/^claude-opus-4-[567](?:-|$)/.test(id)?5:0;
    if(!rate){unpriced=true;continue;}
    if(haiku55)usd+=4*rate*((r.longInput||0)+5*(r.longOutput||0)+.1*(r.longCached||0)+1.25*(r.longCreated||0))/1e6;
    usd+=rate*(r.input+r.output*5+r.cached*.1+r.created*1.25)/1e6;
  }
  return {input,output,eur:usd/1.0963,unpriced};
}
async function refreshUsage(){
  try{
    const rows=await native('api_usage');renderUsageChart(rows);const {input,output,eur,unpriced}=usageSummary(rows);
    byId('usage-in').textContent=input.toLocaleString('en-GB');byId('usage-out').textContent=output.toLocaleString('en-GB');
    byId('usage-cost').textContent=formatSpend(eur,unpriced);
    byId('usage-note').textContent='Reported Claude API tokens on this PC across updates. Legacy long-context requests use the base tier. Estimate before tax at €1 = $1.0963 (24 Nov 2026). External coding sessions are billed separately.'+(unpriced?' Some models have no price on file.':'');
  }catch{byId('usage-note').textContent='Usage history is unavailable.';}
}
dialog.addEventListener('toggle',()=>{if(dialog.open)refreshUsage();});
document.querySelector('[data-section="ai"]').addEventListener('click',refreshUsage);

function gameName(s){return s.toLowerCase().replace(/^(?:\s*\[[^\]]{1,32}\]\s*)+/g,'').replace(/[^\p{L}\p{N} ]/gu,'').trim().replace(/\s+/g,' ');}
byId('expanded').addEventListener('submit',async e=>{
  if(e.target!==byId('chat-form')||window.sophiaBusy||fileAttachment||screenImage)return;
  const raw=question.value.trim(),words=requestBody(raw);
  const memory=memoryReply(words);
  const game=/^(?:join|play|open|launch) (.+?) (?:on|in) roblox$/i.exec(words)||/^(?:join|play) roblox(?: game)? (.+)$/i.exec(words);
  const bareJoin=/^join (.+)$/i.exec(words);
  const coding=/^(?:ask (codex|claude code) to|(?:code|build|implement) (?:in|with) (codex|claude code)|coding task[: ])\s*(.+)$/i.exec(words);
  const chess=/^(?:open chess|play (?:a game of )?chess(?: with me)?)$/i.test(words);
  if(memory===null && !coding && !game && !chess && !bareJoin)return;
  e.preventDefault();e.stopImmediatePropagation();question.value='';question.oninput();turn('user',raw);
  if(memory!==null){turn('assistant',memory);return;}
  if(chess){openFrame('chess');return;}
  busy(true);
  try{
    if(game){await runJob([plannedStep('join',game[1])]);}
    else if(bareJoin){await runJob([plannedStep('join',bareJoin[1])]);}
    else{
      const requested=coding[1]||coding[2]||codingAgent.value;
      const agent=requested.toLowerCase()==='codex'?'Codex':'Claude Code';
      if(!codingFolder.value.trim())throw Error('Set the coding project folder in the control panel first.');
      if(!await consent('Coding assistant'))return;
      await native('start_coding',{agent,folder:codingFolder.value.trim(),prompt:coding[3],confirmed:true});
      turn('assistant','Opened '+agent+' in '+codingFolder.value+'. Continue in its terminal.');
    }
  }catch(err){turn('assistant',String(err.message||err));}finally{busy(false);}
},true);
