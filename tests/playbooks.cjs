const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../ui'),manifest=JSON.parse(fs.readFileSync(path.join(root,'playbooks/manifest.json'),'utf8'));
const discovered=fs.readdirSync(path.join(root,'playbooks')).filter(name=>name.endsWith('.json')&&name!=='manifest.json').sort();
assert.deepEqual(manifest,discovered,'The registry manifest must contain every app playbook.');
const box={console,fetch:async url=>({json:async()=>JSON.parse(fs.readFileSync(path.join(root,url),'utf8'))})};vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(root,'playbooks.js'),'utf8'),box);
const verifier={};vm.createContext(verifier);vm.runInContext(fs.readFileSync(path.join(root,'verifiers.js'),'utf8'),verifier);
const fixtures=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/playbooks.json'),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
assert(scripts.indexOf('playbooks.js')<scripts.indexOf('playbooks/streaming.js'));
assert(scripts.indexOf('playbooks/streaming.js')<scripts.indexOf('streaming.js'));
assert(scripts.indexOf('streaming.js')<scripts.indexOf('task-router.js')&&scripts.indexOf('task-router.js')<scripts.indexOf('requests.js'));
(async()=>{
 const books=await vm.runInContext('playbooksReady',box);assert.equal(books.length,manifest.length);
 const ids=new Set();for(const book of books){
  assert(!ids.has(book.id));ids.add(book.id);assert(book.steps.length);assert(book.steps.every(s=>s.action&&s.end_state));
  assert(book.verifiers.length);assert(book.interruptions.some(x=>/login|launcher/i.test(x)));
  const f=fixtures[book.id];assert(f,'Missing saved fixture for '+book.id);
  const state={...f.success,process:book.processes[0],foreground:true,controls:f.success.controls.map(name=>({name}))};
  assert.equal(verifier.verifyNamedState('window_front','',state),true);
  assert.equal(verifier.verifyNamedState('url_matches',new URL(f.success.url).hostname,state),true);
  assert.equal(verifier.verifyNamedState('ui_present',f.success.controls[0],state),true);
  if(f.success.media)assert.equal(verifier.verifyNamedState('media_title',f.success.media.title,state),true);
  assert.match(f.login,/sign in|log in/i);assert.match(f.popup,/cookie|profile|watching|session|prompt|banner|account/i);
  assert.equal(verifier.verifyNamedState('ui_present','Missing target',{controls:f.missing}),false);
  assert.equal(f.ambiguous.filter(s=>/fairy|maya|hero/i.test(s)).length,2);
  assert(book.interruptions.some(x=>/ambiguous|multiple games|multiple matches/i.test(x)));
 }
 assert.equal(box.matchedPlaybook('Play my last series on Netflix').id,'netflix');
 assert.equal(box.matchedPlaybook('Play a playlist on YouTube Music').id,'youtube-music');
 assert.equal(box.matchedPlaybook('Send a message in Discord').id,'discord');
 assert.equal(box.matchedPlaybook('Search for a website').id,'browser');
 assert.equal(box.matchedPlaybook('Open https://www.netflix.com/browse').id,'netflix');
 console.log('PASS registry load, schema, streaming/music/messaging/browser matches and interruption coverage.');
})().catch(e=>{console.error(e);process.exit(1);});
