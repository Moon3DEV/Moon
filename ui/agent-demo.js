'use strict';
function appIsDiscordDry(target,text){return target.toLowerCase()==='discord'&&!!messageContract(text);}
function demoShot(title,body){
  const c=document.createElement('canvas');c.width=640;c.height=240;const g=c.getContext('2d');g.fillStyle='#101a29';g.fillRect(0,0,640,240);g.fillStyle='#a1bfdf';g.font='16px system-ui';g.fillText('DISCORD  /  SIMULATION',20,36);g.font='bold 24px system-ui';g.fillStyle='#f3f6fb';g.fillText(title,20,94,596);g.font='18px system-ui';g.fillText(body,20,159,596);return c.toDataURL('image/jpeg',.6).split(',')[1];
}
async function runDiscordDry(goal,id){
  const message=messageContract(goal);if(!message)throw Error('Specify a recipient and message.');
  const scope={goal,app:'discord',message},r=message.recipient,t=message.text;
  const scenes=[
    ['Home','Open quick switcher',[],'key',{key:'Ctrl+K'},'Quick switcher visible'],
    ['Quick switcher','Search conversations',[],'type',{text:r},'Search results for '+r],
    ['Quick switcher',r,[{name:r,role:'ListItem'}],'control',{name:r},'Direct message with '+r],
    ['@'+r,'Message @'+r,[{name:'Message @'+r,focused:true}],'type',{text:t},'Draft visible in the recipient’s composer'],
    ['@'+r,t,[{name:'Message @'+r,focused:true}],'send',{},'Message visible in the simulated conversation'],
    ['@'+r,t,[{name:t}],'done',{},'Dry run complete. No Discord message was sent.']
  ];
  let stage=0;agentRunning=true;const check=()=>{if(id!==jobId)throw Error('Dry run stopped.');};
  try{
    turn('assistant','Discord dry run · find '+r+', draft the message, approve, then verify.');
    const answer=await agentLoop(scope,{
      check,observe:async()=>{const [title,body,controls]=scenes[stage];return {title,controls,image:demoShot(title,body)};},
      decide:async()=>{const [,body,,tool,args,expected]=scenes[stage];return {tool,arguments:args,expected,verified:stage>0,evidence:body};},
      feed:(i,a)=>showWork(i,scenes.length,a.expected),
      act:async a=>{if(a.tool==='send'&&!await agentQuestion('Simulate sending?', 'Recipient: '+r+'\nMessage: '+t+'\nDry run · no external delivery.'))throw Error('Simulation cancelled.');check();stage++;return 'simulated';},
      log:async(action,result,obs)=>saveStep('Dry run · '+action,result,await thumbnail(obs.image))
    });turn('assistant',answer);
  }finally{agentRunning=false;}
}
byId('agent-demo').onclick=async()=>{
  dialog.close();openFrame('ask',false);busy(true);const id=++jobId;
  try{await runDiscordDry("Open Discord, find Maya, and tell her I'll be late",id);}catch(e){turn('assistant',e.message);}finally{clearWork();busy(false);}
};
