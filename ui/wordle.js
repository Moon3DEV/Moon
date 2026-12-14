'use strict';

const wordLanguage={en:'English',fr:'French',pt:'Portuguese'};
const wordText=['Language','Letters','Mode','Daily','Unlimited','IT','New game','Hint','Stats','Options','High contrast','Avoid seen words','Hints cost a try','AI comments','Reset word history','Reset stats','Share','Ask for a comment','Loading dictionary…','That word is not in the dictionary.','Enter a full word.','The answer was','words played','Every word played. A new shuffle has started.','Other lengths need at least 300 answer words.','Games','Wins','Streak','Best','Guess distribution','Copied.','Contains','Starts with','Vowels','Technology','No more hints.','Daily puzzle already in progress or complete.','Spot on','Wrong spot','Absent','Share after the game ends.','AI comments today','Confirm reset','Cancel','No word list available.'];
const wordReactions=[
    ['Sharp eyes.','That was quick.','Straight to it.','Clean solve.','Nicely spotted.','Hardly broke a sweat.'],
    ['You found it.','Well played.','Nice deduction.','That came together.','Good instincts.','Solid solve.'],
    ['Right on the edge.','You saved it.','Last try magic.','Just in time.','That was close.','A late winner.'],
    ['The streak lives.','Another one solved.','Keep that run going.','You’re on a roll.','That adds to your streak.','Back-to-back wins.'],
    ['That was a tricky one.','Next round?','You gave it a shot.','A fresh board awaits.','That one slipped by.','There’s always another word.']
  ];
const techWords={
  en:'byte chip disk port unix cache patch linux debug cloud socket kernel script driver backup network program storage runtime protocol firmware database',
  fr:'code port puce pile cache octet linux patch cloud noyaux pilote réseau script module mémoire système serveur stockage logiciel',
  pt:'rede chip byte cabo cache linux porta disco nuvem código núcleo dados módulo script sistema memória arquivo teclado firmware roteador'
};
const wordPanel=document.createElement('section');
wordPanel.id='p-wordle';wordPanel.setAttribute('role','tabpanel');wordPanel.setAttribute('aria-labelledby','t-wordle');wordPanel.hidden=true;
wordPanel.innerHTML=`
  <div class="word-controls"><span id="word-round-info"></span>
    <details id="word-options"><summary data-wt="9"></summary><div id="word-option-body">
      <div class="word-setup">
        <label><span data-wt="0"></span><select id="word-language"></select></label>
        <label><span data-wt="1"></span><select id="word-length"></select></label>
        <label><span data-wt="2"></span><select id="word-mode"></select></label>
      </div>
    </div></details>
  </div>
  <div id="word-board" role="group" aria-label="Wordle" tabindex="0"></div>
  <div id="word-message" role="status" aria-live="polite"></div>
  <div id="word-keys"></div>
  <div class="word-actions"><button id="word-new" data-wt="6"></button><button id="word-hint" data-wt="7"></button><button id="word-share" data-wt="16" hidden></button>
    <details id="word-stats"><summary data-wt="8"></summary><div id="word-stat-body"></div></details></div>`;
byId('p-chess').after(wordPanel);
const wordTab=document.createElement('button');wordTab.id='t-wordle';wordTab.type='button';wordTab.setAttribute('role','tab');wordTab.setAttribute('aria-controls','p-wordle');wordTab.setAttribute('aria-selected','false');wordTab.tabIndex=-1;wordTab.innerHTML='<svg aria-hidden="true"><use href="#wordle"></use></svg><span>Wordle</span>';
tabs[0].parentElement.append(wordTab);tabs.push(wordTab);
wordTab.onclick=()=>void openWordGame();
wordTab.addEventListener('keydown',event=>moveTabFocus(event,wordTab));
byId('settings-frames').append(wordButton('Wordle',()=>void openWordGame()));
const wordEl=id=>byId('word-'+id);
const wt=index=>wordText[index];
for(const element of wordPanel.querySelectorAll('[data-wt]'))element.textContent=wt(Number(element.dataset.wt));
const wordSelect=wordEl('language'),wordLength=wordEl('length'),wordMode=wordEl('mode');
wordSelect.replaceChildren(...Object.entries(wordLanguage).map(([key,title])=>new Option(title,key)));
wordMode.replaceChildren(...['daily','unlimited','tech'].map((key,index)=>new Option(wt(3+index),key)));
for(const name of ['options','stats']){
  wordEl(name).addEventListener('toggle',event=>{
    if(event.currentTarget.open)wordEl(name==='options'?'stats':'options').open=false;
  });
}
function wordRead(key,fallback){try{return JSON.parse(localStorage.getItem('wordle:'+key))??fallback;}catch{return fallback;}}
function wordWrite(key,value){localStorage.setItem('wordle:'+key,JSON.stringify(value));}
const wordPrefs={lang:'en',mode:'unlimited',lengths:{},contrast:false,avoid:true,penalty:false,ai:false,...wordRead('preferences',{})};
let wordGame=null,wordAllowed=null,wordBank=null,wordIndex=null,wordRequestId=0,wordInput='',wordMessage='';
const wordBanks=new Map();
const wordOption=(key,label)=>{
  const labelEl=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=wordPrefs[key];
  input.onchange=()=>{wordPrefs[key]=input.checked;wordWrite('preferences',wordPrefs);if(key==='contrast')wordPanel.toggleAttribute('data-contrast',input.checked);};
  labelEl.append(input,document.createTextNode(label));return labelEl;
};
function wordButton(title,action){
  const element=document.createElement('button');element.type='button';element.textContent=title;element.onclick=action;return element;
}
const options=wordEl('option-body');
options.append(wordOption('contrast',wt(10)),wordOption('avoid',wt(11)),wordOption('penalty',wt(12)),wordOption('ai',wt(13)),
  wordButton(wt(14),()=>confirmWordReset('bags')));
const wordCounter=document.createElement('small');options.append(wordCounter);
const wordComment=wordButton(wt(17),()=>void requestWordComment());wordComment.hidden=true;options.append(wordComment);
const wordAiCount=document.createElement('small');options.append(wordAiCount);

function dateWord(){
  const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}
function wordPair(){return wordPrefs.lang+':'+wordLength.value;}
function wordSlot(){return wordPair()+':'+wordPrefs.mode+(wordPrefs.mode==='daily'?':'+dateWord():'');}
function wordStatus(message){wordMessage=message;wordEl('message').textContent=message;}
async function wordJson(path){
  const response=await fetch('word-data/'+path+'.json');
  if(!response.ok)throw Error('Dictionary unavailable.');
  return response.json();
}
function wordList(language,length){
  const key=language+'-'+length;
  if(!wordBanks.has(key)){
    const pending=wordJson(key).catch(error=>{wordBanks.delete(key);throw error;});
    wordBanks.set(key,pending);
  }
  return wordBanks.get(key);
}
function wordTech(language,length){
  return techWords[language].split(' ').filter(word=>WordGame.normalize(word).length===length);
}
async function openWordGame(change={}){
  const id=++wordRequestId;
  if(pill.dataset.mode!=='open'||selected!=='wordle'){openFrame('wordle',false);wordEl('board').focus();}
  wordGame=null;wordInput='';wordStatus(wt(18));
  try{
    wordIndex??=await wordJson('index');
    if(id!==wordRequestId)return;
    const language=change.lang||wordPrefs.lang;
    const modeChoice=change.mode||wordPrefs.mode;
    const lengths=[4,5,6,7,8].filter(n=>wordIndex[language]?.[n]>=300&&(modeChoice!=='tech'||wordTech(language,n).length));
    if(!lengths.length)throw Error(wt(45));
    const requested=change.length||wordPrefs.lengths[language]||5;
    const length=lengths.includes(requested)?requested:lengths[0];
    wordPrefs.lang=language;wordPrefs.mode=modeChoice;wordPrefs.lengths[language]=length;wordWrite('preferences',wordPrefs);
    wordSelect.value=language;wordMode.value=modeChoice;
    wordLength.replaceChildren(...lengths.map(n=>new Option(n,n)));wordLength.value=length;
    wordLength.title=lengths.length<5?wt(24):'';
    const bank=await wordList(language,length);
    if(id!==wordRequestId)return;
    wordBank=modeChoice==='tech'?wordTech(language,length):bank.answers;
    wordAllowed=new Set([...bank.allowed,...wordBank].map(WordGame.normalize));
    const slot=wordSlot(),previous=wordRead('round:'+slot,null);
    let notice=lengths.length<5?wt(24):'';
    if(previous&&(!change.fresh||modeChoice==='daily')){
      wordGame=previous;if(change.fresh&&modeChoice==='daily')notice=wt(37);
    }else{
      let answer;
      if(modeChoice==='daily')answer=WordGame.daily(wordBank,dateWord(),language,length);
      else{
        const key='bag:'+slot,selectedWord=WordGame.take(wordBank,wordRead(key,null),wordPrefs.avoid||modeChoice==='tech');
        answer=selectedWord.answer;wordWrite(key,selectedWord.bag);
        if(selectedWord.cycled)notice=wt(23);
      }
      wordGame={slot,lang:language,length,mode:modeChoice,answer,rows:[],hints:0,penalty:0,done:false,won:false};
      wordWrite('round:'+slot,wordGame);
    }
    renderWordBoard();
    wordStatus(wordGame.done?wordGame.reaction+' '+wt(21)+' '+wordGame.answer.toUpperCase()+'.':notice||(modeChoice==='tech'?wt(35):''));
  }catch(error){if(id===wordRequestId)wordStatus(error.message||wt(45));}
}
wordSelect.onchange=()=>void openWordGame({lang:wordSelect.value});
wordLength.onchange=()=>void openWordGame({length:Number(wordLength.value)});
wordMode.onchange=()=>void openWordGame({mode:wordMode.value});
wordEl('new').onclick=()=>void openWordGame({fresh:true});
wordEl('hint').onclick=wordHint;
wordEl('share').onclick=async()=>{
  if(!wordGame?.done){wordStatus(wt(41));return;}
  const score=wordGame.won?wordGame.rows.length+wordGame.penalty:'×';
  const result='Wordle · '+wordLanguage[wordGame.lang]+' · '+wordGame.length+'\n'+score+'/'+WordGame.tries[wordGame.length]+'\n'+
    wordGame.rows.map(row=>row.marks.map(mark=>['⬛','🟨','🟦'][mark]).join('')).join('\n');
  try{await navigator.clipboard.writeText(result);wordStatus(wt(31));}catch(error){wordStatus(String(error));}
};
function renderWordBoard(reveal=false){
  const game=wordGame,board=wordEl('board');if(!game)return;
  const tries=WordGame.tries[game.length];
  wordPanel.toggleAttribute('data-contrast',wordPrefs.contrast);
  wordEl('round-info').textContent=wordMode.selectedOptions[0].text+' · '+game.length+' letters';
  board.style.setProperty('--letters',game.length);board.style.setProperty('--rows',tries);
  const cells=document.createDocumentFragment(),best={};
  for(let row=0;row<tries;row++){
    const guessed=game.rows[row];
    for(let col=0;col<game.length;col++){
      const tile=document.createElement('div');tile.className='word-tile';
      const letter=guessed?.guess[col]||(row===game.rows.length&&!game.done?wordInput[col]:'')||'';
      tile.textContent=letter.toUpperCase();
      if(guessed){
        const mark=guessed.marks[col];tile.dataset.mark=mark;
        tile.setAttribute('aria-label',letter.toUpperCase()+' '+wt(38+(2-mark)));
        best[letter]=Math.max(best[letter]??-1,mark);
        if(reveal&&row===game.rows.length-1){
          tile.style.setProperty('--word-delay',col*30+'ms');tile.classList.add(game.won?'word-win':'word-reveal');
        }
      }else if(row>=tries-game.penalty)tile.dataset.spent='';
      else if(letter)tile.dataset.draft='';
      cells.append(tile);
    }
  }
  board.replaceChildren(cells);
  for(const button of wordEl('keys').querySelectorAll('[data-letter]')){
    const letter=button.dataset.letter;
    if(best[letter]==null)delete button.dataset.mark;else button.dataset.mark=best[letter];
  }
  wordEl('hint').disabled=game.done;wordEl('share').hidden=!game.done;
  wordEl('new').disabled=game.mode==='daily';
  wordComment.hidden=!game.done;
  renderWordStats();
}
function wordKey(key){
  if(!wordGame||wordGame.done)return;
  if(key==='Enter'){
    const result=WordGame.play(wordGame,wordInput,wordAllowed);
    if(result.error){wordStatus(wt(result.error==='length'?20:19));shakeWordBoard();return;}
    wordGame=result.game;wordInput='';wordStatus('');
    if(wordGame.done)finishWordGame();
    else wordWrite('round:'+wordGame.slot,wordGame);
    renderWordBoard(true);
  }else if(key==='Backspace'){wordInput=wordInput.slice(0,-1);renderWordBoard();}
  else if(wordInput.length<wordGame.length){wordInput+=key;renderWordBoard();}
}
function shakeWordBoard(){
  if(document.body.dataset.motionLevel==='full'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    wordEl('board').animate([{translate:'0'},{translate:'-5px'},{translate:'5px'},{translate:'0'}],{duration:200});
  }
}
for(const letters of ['qwertyuiop','asdfghjkl','zxcvbnm']){
  const row=document.createElement('div');row.className='word-key-row';
  if(letters[0]==='z')row.append(wordButton('↵',()=>wordKey('Enter')));
  for(const letter of letters){
    const button=wordButton(letter.toUpperCase(),()=>wordKey(letter));button.dataset.letter=letter;row.append(button);
  }
  if(letters[0]==='z')row.append(wordButton('⌫',()=>wordKey('Backspace')));
  wordEl('keys').append(row);
}
document.addEventListener('keydown',event=>{
  if(selected!=='wordle'||pill.dataset.mode!=='open'||event.altKey||event.ctrlKey||event.metaKey||
      document.querySelector('dialog[open]')||event.target.closest('input,textarea,select,summary,[contenteditable]')||
      (event.key==='Enter'&&event.target.closest('button')))return;
  const key=WordGame.normalize(event.key);
  if(event.key==='Enter'||event.key==='Backspace'||/^[a-z]$/.test(key)){
    event.preventDefault();wordKey(key.length===1?key:event.key);
  }
});
function wordHint(){
  const game=wordGame;if(!game||game.done)return;
  const answer=WordGame.normalize(game.answer),guessed=new Set(game.rows.flatMap(row=>[...row.guess]));
  const next=game.hints||0;
  const unseen=[...answer].find(letter=>!guessed.has(letter));
  const hints=[unseen?wt(32)+' '+unseen.toUpperCase():wt(34)+' '+[...answer].filter(c=>'aeiou'.includes(c)).length,
    wt(33)+' '+answer[0].toUpperCase(),wt(34)+' '+[...answer].filter(c=>'aeiou'.includes(c)).length];
  if(game.mode==='tech')hints.push(wt(35));
  if(next>=hints.length){wordStatus(wt(36));return;}
  game.hints=next+1;
  if(wordPrefs.penalty){
    game.penalty++;
    if(game.rows.length+game.penalty>=WordGame.tries[game.length]){game.done=true;finishWordGame();renderWordBoard();return;}
  }
  wordWrite('round:'+game.slot,game);renderWordBoard();wordStatus(hints[next]);
}
function finishWordGame(){
  const game=wordGame,key='stats:'+game.lang+':'+game.length,used=game.rows.length+game.penalty;
  const stats=WordGame.statistics(wordRead(key,null),game.won,used);
  wordWrite(key,stats);
  const category=!game.won?4:used<=2?0:used===WordGame.tries[game.length]?2:stats.streak>=2?3:1;
  const phrases=wordReactions[category];
  game.reaction=phrases[Math.floor(Math.random()*phrases.length)];
  wordWrite('round:'+game.slot,game);
  wordStatus(game.reaction+' '+wt(21)+' '+game.answer.toUpperCase()+'.');
}
function renderWordStats(){
  const stats=wordRead('stats:'+wordPair(),{games:0,wins:0,streak:0,best:0,distribution:Array(8).fill(0)});
  const body=wordEl('stat-body'),summary=document.createElement('p');
  summary.textContent=wt(25)+' '+stats.games+' · '+wt(26)+' '+(stats.games?Math.round(100*stats.wins/stats.games):0)+'% · '+wt(27)+' '+stats.streak+' · '+wt(28)+' '+stats.best;
  const distribution=document.createElement('div');distribution.className='word-distribution';distribution.setAttribute('aria-label',wt(29));
  stats.distribution.slice(0,WordGame.tries[wordGame.length]).forEach((value,index)=>{
    const bar=document.createElement('meter');bar.min=0;bar.max=Math.max(1,...stats.distribution);bar.value=value;bar.setAttribute('aria-label',String(index+1));
    const row=document.createElement('div');row.append(String(index+1),bar,String(value));distribution.append(row);
  });
  body.replaceChildren(summary,distribution,wordButton(wt(15),()=>confirmWordReset('stats',body)));
  const bag=wordRead('bag:'+wordSlot(),null);
  wordCounter.textContent=wordGame.mode==='daily'?'':(bag?.position||0)+' / '+wordBank.length+' '+wt(22);
  wordAiCount.textContent=wt(42)+' '+wordRead('comments:'+dateWord(),0)+' / 20';
}
function confirmWordReset(kind,parent=options){
  const row=document.createElement('div');row.className='word-reset';
  if(parent.querySelector('.word-reset'))return;
  row.append(wordButton(wt(43),()=>{
    if(kind==='stats')localStorage.removeItem('wordle:stats:'+wordPair());
    else for(const modeChoice of ['unlimited','tech'])localStorage.removeItem('wordle:bag:'+wordPair()+':'+modeChoice);
    row.remove();renderWordStats();
  }),wordButton(wt(44),()=>row.remove()));
  parent.append(row);
}
let wordCommentBusy=false;
async function requestWordComment(){
  const game=wordGame,day='comments:'+dateWord(),count=wordRead(day,0);
  if(!wordPrefs.ai||!game?.done||!isClaude()||wordCommentBusy||count>=20)return;
  wordCommentBusy=true;
  try{
    if(!await consent('Claude API','Send language, length, result, attempts and streak for one short game comment.'))return;
    const streak=wordRead('stats:'+game.lang+':'+game.length,{}).streak||0;
    const payload=WordGame.commentPayload(game,streak),size=Math.ceil(JSON.stringify(payload).length/4);
    wordWrite(day,count+1);renderWordStats();
    const log=wordRead('comment-log',[]);
    wordWrite('comment-log',[...log,{at:Date.now(),estimatedTokens:size}].slice(-100));
    const reply=await native('chat',{model:'claude-haiku-5-5',cloud:true,confirmed:true,wordResult:payload,
      messages:[{role:'user',content:'Comment on this game.'}],stream:new window.__TAURI__.core.Channel()});
    if(wordGame===game&&typeof reply==='string'&&reply.trim())wordStatus(reply.trim()+' '+wt(21)+' '+game.answer.toUpperCase()+'.');
  }catch{}finally{wordCommentBusy=false;}
}
function wordCommand(text){
  const local=window.sophiaLocalGameTools?.parseLocalGameCommand(text);if(local)return local;
  if(/^(?:(?:play|open|start) (?:a game of )?)?(?:wordle|word guess)$/i.test(text))return {};
  if(!wordGame||!['ask','wordle'].includes(selected))return null;
  if(/^new (?:wordle )?game$/i.test(text))return {fresh:true};
  const length=/^([4-8]) letters?$/i.exec(text)?.[1];
  if(length)return {length:Number(length)};
  const language=/^in (english|french|portuguese|français|português)$/i.exec(text)?.[1]?.toLowerCase();
  if(language)return {lang:{english:'en',french:'fr',portuguese:'pt','français':'fr','português':'pt'}[language]};
  return null;
}
