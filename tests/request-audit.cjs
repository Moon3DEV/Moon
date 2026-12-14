'use strict';
// Offline probe of specific handlers. A miss can still reach a planner or another fallback.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../ui',name+'.js'),'utf8');
const env=vm.createContext({assistantName:()=> 'Sophie',window:{},working:{screenSubject:null},URL,console});
function part(name,start,end){
  const s=src(name),a=s.indexOf(start),b=s.indexOf(end,a+start.length);
  if(a<0||b<a)throw Error('Missing source boundary: '+start);
  vm.runInContext(s.slice(a,b),env,{filename:name+'.js'});
}
for(const [name,key] of [['frames','frameNames'],['conversation','numbers']])
  part(name,'const '+key+'=',';');
part('jobs','function requestBody(','function desktopStep(');
part('requests','function requestedFrame(','async function researchWeb(');
part('agent','function requestedDisplayHint(','function agentDestination(');
vm.runInContext(src('screen-items'),env);
const rows=[];
function test(group,expected,phrases){
  for(const raw of phrases.split('|')){
    const q=env.requestBody(raw);
    let actual;
    if(group==='display'||group==='error'||group==='privacy')
      actual=env.screenRequest(q)?env.screenCaptureAction(raw):'none';
    if(group==='research'||group==='context')
      actual=env.webResearchRequest(q)?'web':'not-web';
    if(group==='media'||group==='volume')actual=env.playbackRequest(q);
    if(group==='utility')actual=env.requestedFrame(q);
    if(group==='math')actual=env.arithmeticRequest(q)?.replace(/\s/g,'');
    if(group==='music')actual=env.itemIntent(raw)?.verb;
    rows.push({group,raw,expected,actual:actual??'none',pass:actual===expected});
  }
}
test('error','screen',"Im having a error on my pc can you see it?|Can you read this popup?|What does this error on my screen mean?|Read the error message on my PC|What's this warning on my desktop?|Look at this dialog please|What is this popup saying?|Sophie, check the error on my screen|Can you see why my installer says it failed here?|Read this error code on screen|Look at the red warning on my monitor|What's this box telling me on my PC?|Can you explain this visible error?|Look at my screen and tell me what went wrong|Read the crash message in front of me|Whats this errror on my scren?|My app crashed can you read the dialog?|What does the blue box on screen say?|Check my desktop for a warning|Do you see the popup on my computer?");
test('error','screen-2','Read the warning on monitor 2|What does this error on my second screen mean?|Check this popup on my other monitor|Can you see the crash on display 2?');
test('display','screen',"Can you see my screen?|Sophie, describe my desktop|Read my screen|What is on my display?|Please check my monitor|Show me what is on my screen|What can you see on my computer?|Look at my PC|Can you inspect my screen now?|What am I looking at on my screen?|Whats on my screen?|Read whats on my scren|Tell me what you see on my desktop|Take a look at my screen|Could you describe the current screen?|What's on my screen right now?");
test('display','screen-2','Read my second screen|Look at the other monitor|Check display 2|What is on my 2nd screen?|Describe screen number 2|Can you see monitor two?');
test('display','screen-3','Describe the third display|Read monitor 3');
test('display','screen-1','View my first monitor|Check screen 1');
test('privacy','none',"Don't read my screen|What is a monitor?|Can you open a screen recording?|Stop looking at my screen|Explain how screen sharing works|How do I fix a black screen?|Buy a monitor|What does error 404 mean?|How do I take a screenshot?|I need a new display|Check my calendar|Screen sharing is off|Search for a new monitor|Read my notes|Do not capture my desktop|How does OCR work?");
test('media','pause','Pause|Pause my music|Can you pause the song?|Put my video on pause|Pause it|Pause playback|Stop the music temporarily|Pause this track');
test('media','resume','Resume|Unpause the video|Resume my song|Continue playing music|Resume it|Unpause|Continue playing the track|Start playing again');
test('media','next','Skip|Next song|Skip this track|Next|Change the music|Skip it|Go to the next song|Next track');
test('media','previous','Previous|Previous track|Last song|Go back one track|Go to the previous song|Previous song please');
test('volume','volume-up','Volume up|Raise the volume|Make it a bit louder|Turn up the sound|Boost my audio|A little louder|Turn my music up|Can you make this louder?');
test('volume','volume-down','Lower my volume|Turn down the music|A bit quieter|Make it slightly quieter|Turn the sound down|Reduce the volume|Lower it a little|Volume down');
test('volume','volume-set-30','Set volume to 30%|Put my sound at 30 percent|Set the volume to thirty percent|Volume 30%|Set system volume to 30|Can you set my volume to 30 percent?');
test('utility','calculator','Open your calculator|Calculator|Show me the calculator|Launch calculator|Bring up my calculator|Open the calc');
test('utility','chess',"Play chess|Let's play chess together|Open chess|Start a game of chess|Chess please|Can we play chess?");
test('utility','notes','Open notes|Show my notes|Notes|Pull up the notes tool|Bring up notes|Can I see my notes?');
test('utility','timer','Show timer|Open my timer|Timer|Use your timer');
test('math','2+3','What is two plus three?|Calculate 2+3|Compute two plus 3|How much is 2 plus 3|Add two and three|2+3');
test('math','12*3','What is 12 times 3?|Calculate 12 multiplied by three|Compute 12*3|What is twelve times three?');
test('research','web','Find me a recipe for dinner|Look up the capital of Belgium|Search the web for concert tickets|Research electric bikes|Search online for laptop reviews|Find me a tutorial on painting|Suggest a travel destination|Search the internet for cloud types|Can you google local news?|Look online for museum hours');
test('context','not-web','Find my downloads|Find my emails|Find this button|Find the menu|Search for my files|Look up this screen|Find the file|Find my contacts|Find the search field on this page|Find my notes|Find my screenshots|Find the warning on my screen');
test('music','play','Play the fairy playlist|Play too little too late|Play the first video|Play a lo fi mix|Play this song|Play the second track');
test('music','find','Find me some music|Do you see the fairy song?|Find a jazz playlist|Can you spot the music video?');
if(new Set(rows.map(r=>r.raw)).size!==rows.length||rows.length<150)throw Error('Check sample coverage');
for(const group of new Set(rows.map(r=>r.group))){
  const s=rows.filter(r=>r.group===group);
  console.log(group,s.filter(r=>r.pass).length+'/'+s.length);
}
console.log('Total',rows.filter(r=>r.pass).length+'/'+rows.length);
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(rows,null,2));

