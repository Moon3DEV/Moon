'use strict';
// Scores how Moon understands the phrases in phrases.txt, using the real page (see phrase-page.cjs).
// Run it alone for the full list: node tests/phrases.cjs --all
const fs=require('node:fs'),path=require('node:path');
const {openPage}=require('./phrase-page.cjs');
const low=value=>String(value??'').toLowerCase().trim();

// One short line for everything Moon did with a message.
function outcome(rows){
  const done=rows.filter(row=>row[0]!=='says').map(([kind,...rest])=>{
    if(kind==='step'){
      const [op,target]=rest;
      if(op==='interact')return 'agent '+(target==='Opera GX'?'browser':low(target));
      if(op==='navigate')return 'site '+new URL(target).hostname.replace(/^www\./,'');
      return op==='inbox'?'inbox':op+' '+low(target);
    }
    if(kind==='ai'||kind==='web')return kind;
    if(kind==='screen')return rest[0];
    return kind+' '+low(rest.join(' '));
  });
  if(done.length)return done.join(' + ');
  const said=rows.findLast(row=>row[0]==='says')?.[1]||'';
  const draft=/^Discord draft for (.+?) · “([\s\S]+?)”/.exec(said);
  if(draft)return 'discord '+low(draft[1])+': '+low(draft[2]);
  if(/^Reminder set/.test(said))return 'says reminder';
  return !said?'nothing':/\?/.test(said)?'asks':'says';
}

(async()=>{
  const page=await openPage();
  if(page.problems.length)throw Error('The page did not load cleanly:\n'+page.problems.join('\n'));
  const groups=new Map(),broken=[],better=[],all=process.argv.includes('--all');
  let group='';
  for(const line of fs.readFileSync(path.join(__dirname,'phrases.txt'),'utf8').split(/\r?\n/)){
    if(!line.trim()||line.startsWith('#'))continue;
    const title=/^\[(.+)\]$/.exec(line);
    if(title){groups.set(group=title[1],{right:0,ai:0,wrong:0});continue;}
    // " | " splits the columns. A target such as "discord|other" has no spaces around it.
    const [phrase,wanted,known='']=line.split(' | ').map(part=>part.trim());
    if(!group||!wanted)throw Error('Check this line in phrases.txt: '+line);
    const fresh=await openPage();let now='';
    for(const message of phrase.split('>>'))now=outcome(await fresh.say(message.trim()));
    const result=wanted.split(' / ').includes(now)?'right':now==='ai'?'ai':'wrong';
    groups.get(group)[result]++;
    if(result==='wrong'&&now!==known)broken.push('“'+phrase+'” should be '+wanted+', but is '+now+'.');
    if(result!=='wrong'&&known)better.push(phrase);
    if(all&&result!=='right')console.log((result==='ai'?'left to the AI  ':'wrong           ')+phrase+'  →  '+now+'   (wanted '+wanted+')');
  }
  const total={right:0,ai:0,wrong:0};
  for(const [name,score] of groups){
    for(const key in total)total[key]+=score[key];
    console.log(name.padEnd(24),String(score.right).padStart(3)+' right',String(score.ai).padStart(3)+' left to the AI',String(score.wrong).padStart(3)+' wrong');
  }
  console.log('Total'.padEnd(24),String(total.right).padStart(3)+' right',String(total.ai).padStart(3)+' left to the AI',String(total.wrong).padStart(3)+' wrong');
  if(better.length)console.log('No longer wrong, so remove the last column in phrases.txt: '+better.join('; '));
  if(broken.length){console.error('\nMoon now gets these wrong:\n'+broken.join('\n'));process.exitCode=1;}
  else console.log('PASS '+Object.values(total).reduce((a,b)=>a+b)+' phrases, none newly wrong.');
})().catch(error=>{console.error(error);process.exitCode=1;});
