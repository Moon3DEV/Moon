'use strict';
// "Close it" closes the app the last request opened, and nothing else. The page and its step runner are real,
// only the agent that opens the app is made up: it reports the window it ended in, like the real one.
const assert=require('node:assert/strict');
const {openPage}=require('./phrase-page.cjs');
async function talk(first,then,{label='Discord',before=()=>{}}={}){
  const launched=[];
  const page=await openPage({realJobs:true,native:async(command,args)=>{if(command==='launch'){launched.push([args.operation||'open',args.target]);return 'window:1:2';}}});
  page.box.selectedAI=()=>({permission:'Groq API',request:{cloud:true,model:'test'}});
  page.box.runDesktopAgent=async()=>{page.run('rememberTarget')('window:1:2',label);return 'The window is open.';};
  await page.say(first);launched.length=0;before(page);
  const rows=await page.say(then);
  return {launched:launched.filter(row=>row[0]!=='highlight-window'),said:rows.filter(row=>row[0]==='says').map(row=>row[1])};
}
const asks=(run,why)=>{assert.deepEqual(run.launched,[],why);assert.match(run.said.at(-1),/What exactly should I \w+, and in which app/,why);};
(async()=>{
  for(const [first,then] of [['open discord','close it'],['fire up spotify','close it'],['open notepad','close that window']]){
    const run=await talk(first,then);
    assert.deepEqual(run.launched,[['close','window:1:2']],first+' '+JSON.stringify(run));
  }
  asks(await talk('open example.com','close it'),'A website shares its window with other tabs.');
  asks(await talk('open chrome','close it',{label:'chrome'}),'So does a browser.');
  asks(await talk('click save in notepad','close it'),'Used, not opened.');
  asks(await talk('close discord','close it'),'Nothing was opened.');
  asks(await talk('open discord','close it',{before:({run})=>run('targetContext.at-=600000')}),'Opened a while ago.');
  asks(await talk('open discord','close it',{before:({run})=>run("working.task.phase='failed'")}),'It may not be open.');
  console.log('PASS "close it" closes only the app the last request opened.');
})().catch(error=>{console.error(error);process.exitCode=1;});
