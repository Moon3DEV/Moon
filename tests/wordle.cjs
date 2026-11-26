const assert = require('node:assert/strict');
const fs = require('node:fs');
const WordGame = require('../ui/word-engine.js');
global.fetch = () => { throw Error('Network used during local game'); };
let modelCalls = 0;
global.native = () => { modelCalls++; throw Error('Model used during local game'); };

assert.deepEqual(WordGame.grade('abbey','babes'),[1,1,2,2,0]);
const fixture=[
  ['abaa','aaaa',[2,0,2,2]],
  ['abbey','babes',[1,1,2,2,0]],
  ['aabaaa','aaaaaa',[2,2,0,2,2,2]],
  ['aaabaaa','aaaaaaa',[2,2,2,0,2,2,2]],
  ['aaaabaaa','aaaaaaaa',[2,2,2,2,0,2,2,2]]
];
for(const [answer,guess,marks] of fixture)assert.deepEqual(WordGame.grade(answer,guess),marks);
const date='2026-11-25',days=[];
for(const [lang,accent] of [['en','abbey'],['fr','école'],['pt','coração']]){
  for(let length=4;length<=8;length++){
    const words=JSON.parse(fs.readFileSync(__dirname+'/../ui/word-data/'+lang+'-'+length+'.json'));
    assert.ok(words.answers.length>=300);
    const allowed=new Set(words.allowed.map(WordGame.normalize));
    const first=WordGame.daily(words.answers,date,lang,length);
    assert.equal(first,WordGame.daily(JSON.parse(JSON.stringify(words.answers)),date,lang,length));
    days.push(length+':'+WordGame.normalize(first));
    const answer=length===accent.length?accent:first;
    let game={lang,length,answer,rows:[],penalty:0,done:false,won:false};
    assert.equal(WordGame.play(game,'!'.repeat(length),allowed).error,'length');
    const invalid=['zzzzzzzz','qxzxqxzx','yqzyqzqx'].map(w=>w.slice(0,length)).find(w=>!allowed.has(w));
    assert.equal(WordGame.play(game,invalid,allowed).error,'invalid');
    const wrong=words.allowed.map(WordGame.normalize).find(word=>word!==WordGame.normalize(answer));
    game=WordGame.play(game,wrong,allowed).game;
    game=WordGame.play(game,WordGame.normalize(answer),allowed).game;
    assert.equal(game.answer,answer);
    assert.equal(game.won,true);
    assert.equal(game.done,true);
    assert.deepEqual(Object.keys(WordGame.commentPayload(game,1)),['language','length','tries','won','streak']);
    game={...game,rows:[],won:false,done:false};
    for(let turn=0;turn<WordGame.tries[length];turn++)game=WordGame.play(game,wrong,allowed).game;
    assert.equal(game.won,false);
    assert.equal(game.done,true);
  }
}
const english=require('../ui/word-data/en-5.json'),answers=english.answers,played=new Set();
const allowedEnglish=new Set(english.allowed.map(WordGame.normalize));
let current;
for(let game=0;game<answers.length;game++){
  current=WordGame.take(answers,current ? JSON.parse(JSON.stringify(current.bag)) : null);
  assert.equal(current.cycled,false);
  assert.equal(played.has(WordGame.normalize(current.answer)),false);
  played.add(WordGame.normalize(current.answer));
  const round={lang:'en',length:5,answer:current.answer,rows:[],penalty:0,done:false,won:false};
  assert.equal(WordGame.play(round,WordGame.normalize(round.answer),allowedEnglish).game.won,true);
}
const next=WordGame.take(answers,current.bag);
assert.equal(next.cycled,true);assert.notEqual(next.answer,current.answer);
assert.equal(new Set(days).size,days.length);
assert.deepEqual(WordGame.statistics(null,true,1),{games:1,wins:1,streak:1,best:1,distribution:[1,0,0,0,0,0,0,0]});
assert.equal(WordGame.statistics(WordGame.statistics(null,true,1),false,6).streak,0);
assert.equal(modelCalls,0);
console.log('All lengths and languages passed; repeated letters, accented reveals, daily words, wins/losses and 750 saved bag games with zero model calls.');
