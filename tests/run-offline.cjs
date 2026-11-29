const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const playbookDir=path.join(__dirname,'../ui/playbooks');
const playbooks=fs.readdirSync(playbookDir).filter(name=>name.endsWith('.json')&&name!=='manifest.json').sort();
fs.writeFileSync(path.join(playbookDir,'manifest.json'),JSON.stringify(playbooks,null,2)+'\n');
const tests=['agent.cjs','routing.cjs','screen-items.cjs','streaming.cjs','cursor-markers.cjs','wordle.cjs','task-router.cjs','playbooks.cjs','verifiers.cjs'];
for(const test of tests){
 console.log(`\nRunning tests/${test}`);
 const result=spawnSync(process.execPath,[`tests/${test}`],{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
console.log('\nAll offline tests passed.');
