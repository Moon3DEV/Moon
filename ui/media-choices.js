'use strict';

function isMediaChoice(pending){
  if(pending?.kind==='media')return true;
  const mediaTypes=new Set(['song','video','playlist','mix','live']);
  return pending?.kind==='item'&&Array.isArray(pending.items)&&pending.items.length>0&&pending.items.every(item=>mediaTypes.has(item.type));
}

function renderMediaChoices(){
  const pending=typeof working!=='undefined'?working.visualChoice:null;
  if(!isMediaChoice(pending)||!Array.isArray(pending.names)||!pending.names.length)return;

  // A voice request can begin from the compact island. Put the actual choices
  // in view instead of leaving them in the hidden Ask transcript.
  if(pill.dataset.mode!=='open'||pill.dataset.page!=='ask')openFrame('ask',false);

  const transcript=byId('transcript');transcript.querySelector('.media-options')?.remove();
  const list=document.createElement('div');list.className='media-options';list.setAttribute('role','group');list.setAttribute('aria-label','Visible music choices');
  pending.names.forEach((name,index)=>{
    const item=pending.items?.[index]||{},button=document.createElement('button');button.type='button';button.className='media-choice';
    button.setAttribute('aria-label','Choose '+(index+1)+': '+name);
    const number=document.createElement('span');number.className='media-choice-number';number.textContent=String(index+1);
    const text=document.createElement('span');text.className='media-choice-text';
    const title=document.createElement('strong');title.textContent=item.title||name;text.append(title);
    const detail=[item.channel,item.duration].filter(Boolean).join(' · ');
    if(detail){const small=document.createElement('small');small.textContent=detail;text.append(small);}
    button.append(number,text);
    button.addEventListener('click',()=>{
      button.disabled=true;let waited=0;
      const submit=()=>{
        if(!isMediaChoice(working.visualChoice))return;
        if(window.sophiaBusy){if(waited++<150){setTimeout(submit,100);return;}button.disabled=false;statusText('Sophie is still finishing the current step. Choose again when she is ready.');return;}
        question.value=String(index+1);question.oninput?.();byId('chat-form').requestSubmit();
      };
      submit();
    });
    list.append(button);
  });
  transcript.append(list);list.scrollIntoView({block:'nearest'});
}
