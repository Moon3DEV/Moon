'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../ui/music-view.js'),'utf8');

function element(){
  const kids=new Map();
  return {hidden:false,textContent:'',children:[],attributes:{},append(...all){this.children.push(...all);},before(){},setAttribute(k,v){this.attributes[k]=v;},toggleAttribute(k,on){this.attributes[k]=on;},removeAttribute(k){delete this.attributes[k];},
    replaceChildren(...all){this.children=all;this.textContent=all.map(e=>e.textContent).join('|');},
    get firstChild(){return this.querySelector('lines');},
    querySelector(name){if(!kids.has(name))kids.set(name,element());return kids.get(name);},
    querySelectorAll(){return [this.querySelector('earlier'),this.querySelector('later')];}};
}
function player(answer){
  const made=[],storage=new Map(),asked=[];let position=0;
  const world={URLSearchParams,AbortController,console,setTimeout:(fn,ms)=>ms===900?setImmediate(fn):0,clearTimeout(){},setInterval(){},
    document:{hidden:false,createElement(){const e=element();made.push(e);return e;},querySelector:()=>panel},
    Image:function(){return element();},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    playbackPosition:()=>position,
    fetch:async url=>{const params=Object.fromEntries(new URL(url).searchParams);asked.push(params);const reply=answer(params,asked.length);return {ok:!reply.status,status:reply.status||200,json:async()=>reply};}};
  const panel=element();world.window=world;
  vm.runInContext(source,vm.createContext(world));
  const [button,box]=made,settle=()=>new Promise(done=>setTimeout(done,20));
  return {world,button,box,asked,storage,settle,lines:box.firstChild,timing:box.querySelector('.lyrics-timing'),
    at(seconds){position=seconds;},async play(track){world.musicView({playing:true,...track},0);await settle();}};
}
const {read,choose}=player(()=>[]).world.lyricsMatch;
const first=(title,artist)=>{const r=read(title,artist).readings[0];return r&&r.title+' / '+r.artist;};
const song=(trackName,artistName,duration,more={})=>({trackName,artistName,duration,syncedLyrics:'[00:01.00] one\n[00:05.00] two',plainLyrics:'one\ntwo',...more});

(async()=>{
  for(const [title,artist,expected] of [
    ['Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)','RickAstleyVEVO','Never Gonna Give You Up / Rick Astley'],
    ['Indila - Dernière Danse (Clip Officiel)','Indila','Dernière Danse / Indila'],
    ['The Weeknd - Blinding Lights (Lyrics)','7clouds','Blinding Lights / The Weeknd'],
    ['Here Comes The Sun - Remastered 2009','The Beatles','Here Comes The Sun / The Beatles'],
    ['Too Little Too Late','JoJo - Topic','Too Little Too Late / JoJo'],
    ['Kygo, Selena Gomez - It Ain\'t Me (Official Lyric Video) ft. Selena Gomez','KygoOfficialVEVO','It Ain\'t Me / Kygo, Selena Gomez'],
    ['Someone Like You | Official Music Video','Adele','Someone Like You / Adele'],
    ['Papaoutai - Stromae','Stromae','Papaoutai / Stromae'],
    ['Lose Yourself [HD]','Eminem','Lose Yourself / Eminem'],
    ['Imagine Dragons - Demo','Imagine Dragons','Demo / Imagine Dragons'],
  ])assert.equal(first(title,artist),expected);
  assert.equal(first('',''),undefined);
  assert.equal(first('(((((','[[['),'((((( / [[[');

  // The song and the artist must both fit. A close length decides between versions.
  const records=[song('Hello','Lionel Richie',296),song('Hello','Adele',367),song('Hello','Adele',296),song('Hello World','Adele',296)];
  let found=choose(records,'Adele - Hello (Official Video)','AdeleVEVO',295);
  assert.equal(found.record,records[2]);assert.ok(found.timed);
  assert.equal(choose(records,'Hello','Beyoncé',296),null);
  assert.equal(choose([song('Hello','Adele',296,{syncedLyrics:null,plainLyrics:null})],'Hello','Adele',296),null);
  // A short intro keeps the timing. A live or sped up version only keeps the words.
  assert.ok(choose(records,'Hello','Adele',306).timed);
  assert.equal(choose([records[2]],'Hello','Adele',330).timed,false);
  assert.equal(choose([records[2]],'Hello (Live at the NRJ Awards)','Adele',296).timed,false);
  assert.equal(choose([records[2]],'Hello (Sped Up)','Adele',296).timed,false);
  assert.equal(choose([records[2]],'Hello','Adele',0).timed,false);
  assert.equal(choose(null,'Hello','Adele',1),null);

  // Nothing is looked up until Lyrics is on. Then the timing can be moved, and is remembered.
  const track={title:'Adele - Hello (Official Video)',artist:'AdeleVEVO',duration:296};
  const p=player(()=>[records[2]]);
  await p.play(track);assert.equal(p.asked.length,0);
  p.at(5.2);p.button.onclick();await p.settle();
  assert.deepEqual(p.asked,[{track_name:'Hello',artist_name:'Adele'}]);
  assert.equal(p.lines.textContent,'one|two|');assert.equal(p.timing.hidden,false);
  p.timing.querySelector('later').onclick();
  assert.equal(p.lines.textContent,'|one|two');assert.equal(p.timing.querySelector('output').textContent,'+0.5 s');
  await p.play({title:'Talk',artist:'Nobody',duration:60});
  assert.equal(p.lines.textContent,'Lyrics unavailable');assert.equal(p.timing.hidden,true);
  await p.play(track);assert.equal(p.timing.querySelector('output').textContent,'+0.5 s');
  p.timing.querySelector('earlier').onclick();assert.equal(p.storage.get('moon-lyrics-timing'),'[]');
  p.storage.set('moon-lyrics-timing','broken');await p.play({...track,duration:297});assert.equal(p.lines.textContent,'one|two|');

  // One short failure is repeated. A longer one says so and is not remembered as "no lyrics".
  const busy=player((params,count)=>count===1?{status:429}:[records[2]]);
  await busy.play(track);busy.button.onclick();await busy.settle();await busy.settle();
  assert.equal(busy.asked.length,2);assert.equal(busy.lines.textContent.includes('one'),true);
  let down=true;const off=player(()=>down?{status:503}:[records[2]]);
  await off.play(track);off.button.onclick();await off.settle();await off.settle();
  assert.match(off.lines.textContent,/did not answer/);
  down=false;off.button.onclick();off.button.onclick();await off.settle();
  assert.equal(off.timing.hidden,false);
  // The small island keeps showing the song and its lyrics while the microphone is on.
  const rules=fs.readFileSync(path.join(__dirname,'../ui/moon-visual.css'),'utf8').split(/\r?\n/).filter(line=>line.startsWith('#pill')&&line.includes('#mini-track'));
  assert.ok(rules.length>=5);assert.deepEqual(rules.filter(line=>line.includes('data-listening')),[]);
  console.log('PASS lyrics: title cleaning, artist and version checks, timing control, retries.');
})().catch(err=>{console.error(err);process.exitCode=1;});
