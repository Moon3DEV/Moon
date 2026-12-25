const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const playbookDir=path.join(__dirname,'../ui/playbooks');
const playbooks=fs.readdirSync(playbookDir).filter(name=>name.endsWith('.json')&&name!=='manifest.json').sort();
fs.writeFileSync(path.join(playbookDir,'manifest.json'),JSON.stringify(playbooks,null,2)+'\n');
const tests=['agent.cjs','routing.cjs','request-understanding.cjs','request-flow.cjs','chatgpt.cjs','screen-items.cjs','memory-choice.cjs','conversation-memory.cjs','media-choice-ui.cjs','music-search.cjs','version-answer.cjs','playlist-recovery.cjs','streaming.cjs','cursor-markers.cjs','wordle.cjs','task-router.cjs','playbooks.cjs','verifiers.cjs','reliability.cjs','memory-center.cjs','alerts.cjs','games-local.cjs','appearance.cjs','away.cjs','dictation.cjs','dictation-send.cjs','voice-benchmark.cjs','groq.cjs','updates.cjs','lyrics.cjs','pictures.cjs','phrases.cjs','hover-edge.cjs','chat-history.cjs','ai-tools.cjs','composer-text.cjs','chat-loop.cjs','close-recent.cjs','screen-guide.cjs'];
for(const test of tests){
 console.log(`\nRunning tests/${test}`);
 const result=spawnSync(process.execPath,[`tests/${test}`],{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
console.log('\nAll offline tests passed.');
