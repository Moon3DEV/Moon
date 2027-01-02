'use strict';

function isMediaChoice(pending){
  if(pending?.kind==='media')return true;
  const mediaTypes=new Set(['song','video','playlist','mix','live']);
  return pending?.kind==='item'&&Array.isArray(pending.items)&&pending.items.length>0&&pending.items.every(item=>mediaTypes.has(item.type));
}

// Keep full evidence and numbered options in history. The transcript already
// has interactive cards, so avoid repeating the same list above them.
function mediaDisplayText(value){
  const text=String(value??'');
  const pending=typeof working!=='undefined'?working.visualChoice:null;
  if(isMediaChoice(pending)&&pending.names?.length){
    const lines=text.split(/\r?\n/);
    const start=lines.findIndex(line=>/^1\. /.test(line));
    if(start>0&&pending.names.every((name,i)=>{
      const line=lines[start+i]||'';
      return line.startsWith((i+1)+'. ')&&line.includes(name);
    })){
      const rest=lines.slice(start+pending.names.length);
      if(!rest.length||rest.join('').trim()==='Which one? Reply with its number or title.')
        return lines.slice(0,start).join('\n').replace(/^I can see these \d+ music options\. Pick one and I’ll click it:$/,'Which one should I play?');
    }
  }
  const verified=/^(Playing [^\n]+?”\.) Picked “.+?” because .+?\. Verified: .*playback position advanced\.(.*?) Output volume level is not available\.(.*)$/.exec(text);
  if(!verified)return text;
  return verified[1]+verified[2].replace(' Not muted.','')+verified[3];
}

function renderMediaChoices(){
  const pending=typeof working!=='undefined'?working.visualChoice:null;
  if(!isMediaChoice(pending)||!Array.isArray(pending.names)||!pending.names.length)return;

  // A voice request can begin from the compact island. Put the actual choices
  // in view instead of leaving them in the hidden Ask transcript.
  if(pill.dataset.mode!=='open'||pill.dataset.page!=='ask')openFrame('ask',false);

  const transcript=byId('transcript');transcript.querySelector('.media-options')?.remove();
  const list=document.createElement('div');list.className='media-options';list.setAttribute('role','group');list.setAttribute('aria-label','Visible music choices');
  let choosing=false;
  pending.names.forEach((name,index)=>{
    const item=pending.items?.[index]||{},button=document.createElement('button');button.type='button';button.className='media-choice';
    button.title=name;
    button.setAttribute('aria-label','Choose '+(index+1)+': '+name);
    const number=document.createElement('span');number.className='media-choice-number';number.textContent=String(index+1);
    const text=document.createElement('span');text.className='media-choice-text';
    const title=document.createElement('strong');title.textContent=item.title||name;text.append(title);
    const detail=[item.channel,item.duration].filter(Boolean).join(' · ');
    if(detail){const small=document.createElement('small');small.textContent=detail;text.append(small);}
    button.append(number,text);
    button.addEventListener('click',()=>{
      if(choosing||working.visualChoice!==pending)return;
      choosing=true;
      for(const row of list.children)row.disabled=true;
      let waited=0;
      const submit=()=>{
        if(working.visualChoice!==pending||list.isConnected===false)return;
        if(window.sophiaBusy){if(waited++<150){setTimeout(submit,100);return;}choosing=false;for(const row of list.children)row.disabled=false;statusText('Sophie is still finishing the current step. Choose again when she is ready.');return;}
        question.value=String(index+1);question.oninput?.();byId('chat-form').requestSubmit();
      };
      submit();
    });
    list.append(button);
  });
  transcript.append(list);list.scrollIntoView({block:'nearest'});
}
