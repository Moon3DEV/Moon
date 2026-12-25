'use strict';
// Fixing a problem step by step. The AI's replies are made up. The page, its rules and its permission checks are real.
const assert=require('node:assert/strict');
const {openPage}=require('./phrase-page.cjs');
async function start(replies,{allow=()=>true}={}){
  const looks=[],requests=[],asked=[];
  const page=await openPage({realScreen:true,native:async(command,args)=>{
    if(command==='desktop'){if(args.action.startsWith('screen'))looks.push(args.action);return {ok:true,image:'pixels',displayName:'Screen 1',width:100,height:100,pointer:{x:50,y:50}};}
    if(command==='chat'){requests.push({snapshot:args.snapshot,tools:args.desktopTools,content:args.messages.at(-1).content});return replies[requests.length-1]??'No reply was written.';}
  }});
  page.box.selectedAI=()=>({permission:'Groq API',request:{cloud:true,groq:true,model:'test'}});
  page.box.consent=async kind=>{asked.push(kind);return allow(kind);};
  const say=async words=>{looks.length=0;asked.length=0;const n=requests.length,rows=await page.say(words);
    return {looks:looks.slice(),asked:asked.slice(),requests:requests.slice(n),rows,said:page.run("dialogue.messages.at(-1)?.role==='assistant'?dialogue.messages.at(-1).content:''")};};
  return {page,say,guide:()=>page.run('screenGuide')};
}
const hint=/Say “done”, or tell me what happened, and I’ll look at your screen again\.$/;
(async()=>{
  // Look, fix, one step at a time, until the screen shows that it works.
  let chat=await start(['The error says: disk is full.','Empty the Recycle Bin.','STEP: Open Settings, then Storage.','UNSURE Can you save the file again?','FIXED. The file is saved.','Hello.']);
  let now=await chat.say('check my screen');
  assert.equal(now.looks.length,1);assert.equal(chat.guide(),null,'Looking alone starts nothing.');
  now=await chat.say('help me fix it');
  assert.deepEqual(now.looks,[],'The first step needs no new look.');assert.match(now.said,/^Empty the Recycle Bin\./);assert.match(now.said,hint);
  now=await chat.say('done');
  assert.deepEqual(now.looks,['screen']);assert.deepEqual(now.asked,['Screen snapshot','Groq API']);
  assert.equal(now.requests[0].snapshot,'pixels');assert.equal(now.requests[0].tools,false,'It cannot act on the PC.');
  assert.match(now.requests[0].content,/disk is full/);assert.match(now.requests[0].content,/Empty the Recycle Bin/);
  assert.match(now.said,/^Open Settings, then Storage\./);assert.match(now.said,hint);
  now=await chat.say('it didn’t work, the file still won’t save');
  assert.equal(now.looks.length,1);assert.match(now.requests[0].content,/still won’t save/);assert.match(now.said,/^Can you save the file again\?/);
  now=await chat.say('check again');
  assert.equal(now.said,'The file is saved.');assert.equal(chat.guide(),null);
  now=await chat.say('done');assert.deepEqual(now.looks,[],'The guide is over, so the screen is not read.');

  // One request can ask for the look and the first step. The chosen screen stays the same.
  chat=await start(['STEP Press Retry.','STEP Restart the app.','STEP Look here.']);
  now=await chat.say("there's an error on my second screen, how do I fix it");
  assert.deepEqual(now.looks,['screen-2']);assert.match(now.said,/^Press Retry\./);assert.match(now.said,hint);
  now=await chat.say('I can’t find the Retry button');assert.deepEqual(now.looks,['screen-2']);
  now=await chat.say('look at screen one');assert.deepEqual(now.looks,['screen-1']);assert.match(now.said,/^Look here\./);
  chat=await start(['STEP Press Retry.']);now=await chat.say('fix the error on my screen');assert.match(now.said,/^Press Retry\./);assert.ok(chat.guide());
  // The user can say it is fixed, which needs no AI.
  now=await chat.say('that worked, thanks');
  assert.deepEqual([now.looks.length,now.requests.length],[0,0]);assert.match(now.said,/glad it’s fixed/);assert.equal(chat.guide(),null);

  // A question in between keeps the guide. Another task, "stop", a reset or ten minutes end it.
  const begin=async()=>{const c=await start(['STEP Press Retry.','An answer.','STEP Press OK.']);await c.say('help me fix the error on my screen');assert.ok(c.guide());return c;};
  chat=await begin();now=await chat.say('what is safe mode');assert.deepEqual(now.looks,[]);now=await chat.say('ok done');assert.equal(now.looks.length,1);
  for(const words of ['play lofi','stop','never mind','reset','open notes']){chat=await begin();await chat.say(words);assert.equal(chat.guide(),null,words);assert.deepEqual((await chat.say('done')).looks,[],words);}
  chat=await begin();chat.page.run('screenGuide.at-=700000');assert.deepEqual((await chat.say('done')).looks,[]);
  // Ordinary words during a guide never read the screen.
  for(const words of ['ok','thanks','next','there is a new song I like','I don’t have time today','I see the joke']){
    chat=await begin();assert.deepEqual((await chat.say(words)).looks,[],words);
  }

  // A No to the screen or the AI stops that look. Nothing is sent, and the guide can go on later.
  for(const no of ['Screen snapshot','Groq API']){
    let allowed=true;chat=await start(['STEP Press Retry.','STEP Press OK.'],{allow:kind=>allowed||kind!==no});
    await chat.say('help me fix the error on my screen');allowed=false;
    now=await chat.say('done');assert.equal(now.requests.length,0,no);assert.equal(now.looks.length,no==='Groq API'?1:0,no);
    allowed=true;now=await chat.say('done');assert.equal(now.requests.length,1,no);
  }

  // It stops after eight steps.
  chat=await start(Array.from({length:12},(_,i)=>'STEP Try number '+(i+1)+'.'));
  await chat.say('help me fix the error on my screen');
  for(let i=0;i<8;i++)now=await chat.say('done');
  assert.match(now.said,/8 steps, so I’ll stop/);assert.equal(chat.guide(),null);
  console.log('PASS the screen guide gives one step at a time, looks only when the user answers, and ends when it should.');
})().catch(error=>{console.error(error);process.exitCode=1;});
