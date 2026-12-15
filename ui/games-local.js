'use strict';

function snakeStep(state,direction,random=Math.random){
  if(state.gameOver||state.paused)return state;
  const reverse={up:'down',down:'up',left:'right',right:'left'},dir=direction&&direction!==reverse[state.direction]?direction:state.direction;
  const vectors={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},[dx,dy]=vectors[dir]||vectors[state.direction];
  const head={x:state.snake[0].x+dx,y:state.snake[0].y+dy},eating=head.x===state.food.x&&head.y===state.food.y;
  const body=eating?state.snake:state.snake.slice(0,-1),hit=head.x<0||head.y<0||head.x>=state.size||head.y>=state.size||body.some(p=>p.x===head.x&&p.y===head.y);
  if(hit)return {...state,direction:dir,gameOver:true};
  const snake=[head,...state.snake.slice(0,eating?undefined:-1)],score=state.score+(eating?1:0);
  let food=state.food;
  if(eating){const free=[];for(let y=0;y<state.size;y++)for(let x=0;x<state.size;x++)if(!snake.some(p=>p.x===x&&p.y===y))free.push({x,y});food=free.length?free[Math.min(free.length-1,Math.floor(random()*free.length))]:null;}
  return {...state,snake,direction:dir,food,score,gameOver:!food&&eating};
}

function createMineBoard(width,height,mineCount,firstIndex,random=Math.random){
  const total=width*height;if(!Number.isInteger(width)||!Number.isInteger(height)||total<4||total>1200||!Number.isInteger(mineCount)||mineCount<1||mineCount>=total||!Number.isInteger(firstIndex)||firstIndex<0||firstIndex>=total)throw Error('Invalid Minesweeper board.');
  const eligible=Array.from({length:total},(_,i)=>i).filter(i=>i!==firstIndex);
  for(let i=eligible.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[eligible[i],eligible[j]]=[eligible[j],eligible[i]];}
  const cells=Array(total).fill(0);for(const index of eligible.slice(0,mineCount))cells[index]=-1;
  for(let i=0;i<total;i++)if(cells[i]!==-1){const x=i%width,y=Math.floor(i/width);let count=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<width&&ny<height&&cells[ny*width+nx]===-1)count++;}cells[i]=count;}
  return {width,height,mineCount,firstIndex,cells,opened:Array(total).fill(false),flags:Array(total).fill(false),lost:false,won:false};
}

function revealMineCells(board,index){
  if(!board||!Number.isInteger(index)||index<0||index>=board.cells.length||board.flags[index]||board.opened[index]||board.won||board.lost)return {opened:[],lost:!!board?.lost};
  if(board.cells[index]===-1){board.opened[index]=true;board.lost=true;return {opened:[index],lost:true};}
  const queue=[index],opened=[];
  while(queue.length){const i=queue.pop();if(board.opened[i]||board.flags[i]||board.cells[i]===-1)continue;board.opened[i]=true;opened.push(i);if(board.cells[i]!==0)continue;const x=i%board.width,y=Math.floor(i/board.width);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<board.width&&ny<board.height){const n=ny*board.width+nx;if(!board.opened[n]&&!board.flags[n])queue.push(n);}}}
  board.won=board.opened.filter(Boolean).length===board.cells.length-board.mineCount;
  return {opened,lost:false,won:board.won};
}

function typingStats(target,entry,elapsedSeconds){
  const expected=Array.from(String(target||'').normalize('NFC')),typed=Array.from(String(entry||'').normalize('NFC'));
  let correct=0;for(let i=0;i<Math.min(expected.length,typed.length);i++)if(expected[i]===typed[i])correct++;
  const seconds=Math.max(0,Number(elapsedSeconds)||0),minutes=seconds/60;
  return {correct,typed:typed.length,accuracy:typed.length?correct/typed.length:0,wpm:minutes?correct/5/minutes:0,complete:typed.length>=expected.length};
}
function appendLocalScore(previous,entry,limit=20){return [...(Array.isArray(previous)?previous:[]),entry].filter(v=>v&&Number.isFinite(v.at)).slice(-Math.max(1,limit));}
function parseLocalGameCommand(text){
  const phrase=String(text||'').trim().replace(/[.!?]+$/,'');
  if(/^(?:(?:play|open|start)(?: a game of)? )?games$/i.test(phrase))return {menu:true};
  const match=/^(?:(?:play|open|start)(?: a game of)?|can we play|let'?s play) (snake|minesweeper|typing(?: speed)?(?: test)?)$/i.exec(phrase);
  if(!match)return null;const name=match[1].toLowerCase();return {local:name==='snake'||name==='minesweeper'?name:'typing'};
}

if(typeof window!=='undefined')window.sophiaLocalGameTools={snakeStep,createMineBoard,revealMineCells,typingStats,appendLocalScore,parseLocalGameCommand};

if(typeof document!=='undefined'){
  const $=id=>document.getElementById(id),dialog=$('games-dialog'),menu=$('games-menu'),stage=$('game-stage'),highKey='mini-games.v1';
  const wordLists={
    en:'quiet river lantern silver meadow gentle morning window cloud little garden candle journey wonder forest pocket winter bright kitchen memory circle morning travel ocean planet ribbon music velvet feather season useful painter signal welcome orange mirror pocket story steady blue careful thunder basket open friend paper planet'.split(' '),
    fr:'bonjour lumière rivière nuage jardin maison fenêtre sourire musique voyage matin étoile calme histoire douceur forêt couleur journée miroir courage famille soleil livre saison sourire jardin promenade tranquille fleur papier rivière plume orange musique'.split(' '),
    pt:'amigo janela caminho estrela nuvem jardim manhã sorriso música viagem floresta livro carinho planeta sombra alegria história viagem rio calma casa futuro leve cidade papel chuva sol planeta caminho verde momento alegria'.split(' ')
  };
  const itWords='array boolean browser cache class cloud component control database desktop event function gateway interface memory network object operator pointer process promise request router schema security server session stream system token variable version window'.split(' ');
  function readScores(){try{return JSON.parse(localStorage.getItem(highKey)||'{}')||{};}catch{return {};}}
  function saveScore(game,language,score){const all=readScores(),key=game+(language?':'+language:'');all[key]=appendLocalScore(all[key],{...score,at:Date.now()});localStorage.setItem(highKey,JSON.stringify(all));return all[key];}
  function bestScore(game,language,compare){const key=game+(language?':'+language:'');const rows=readScores()[key]||[];return rows.reduce((best,row)=>!best||compare(row,best)?row:best,null);}
  function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;}
  const gameNames={chess:'Chess',wordle:'Wordle',snake:'Snake',minesweeper:'Minesweeper',typing:'Typing speed'};
  const gamePaths={
    chess:'M12 3v4m-2-2h4M7.5 9c-2-2-4 0-3 2l3 5h9l3-5c1-2-1-4-3-2-1-3-8-3-9 0ZM7.5 19h9',
    wordle:'M4 5h16M8 5v14m8-14v14M4 19h16',
    snake:'M7 6h8a3.5 3.5 0 0 1 0 7h-5a3 3 0 0 0 0 6h7m1-3 3 3-3 3M5 6h.01',
    minesweeper:'M12 4v3m0 10v3m-8-8h3m10 0h3m-13-5 2 2m6 6 2 2M7 17l2-2m6-6 2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    typing:'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm3 4h.01m3.3 0h.01m3.3 0h.01m3.3 0h.01M7 14h.01m3.3 0H17',
    back:'m14 6-6 6 6 6m-6-6h11',
    close:'m6 6 12 12M18 6 6 18',
    next:'m9 6 6 6-6 6',
    flag:'M6 20V4m1 1h11l-2.7 3L18 11H7',
    mine:'M12 3v4m0 10v4m-9-9h4m10 0h4m-14-5 2 2m6 6 2 2m-10 0 2-2m6-6 2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
  };
  const svgNs='http://www.w3.org/2000/svg';
  function svgNode(tag,attributes={}){
    const node=document.createElementNS(svgNs,tag);
    for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));
    return node;
  }
  function gameIcon(name){
    const svg=svgNode('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
    svg.append(svgNode('path',{d:gamePaths[name]}));
    return svg;
  }
  function disclosure(label){
    const box=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');
    box.className='game-disclosure';summary.textContent=label;box.append(summary,body);
    return {box,body};
  }
  function controlsNote(text){
    const {box,body}=disclosure('Controls');
    const hint=document.createElement('p');hint.textContent=text;body.append(hint);
    return {box,body};
  }
  const gameTitle=$('games-title'),gameClose=$('games-close');
  const back=button('Back to games',()=>{showMenu();menu.querySelector('button').focus();});
  back.id='games-back';back.hidden=true;back.setAttribute('aria-label','Back to games');back.replaceChildren(gameIcon('back'));gameTitle.before(back);
  gameClose.setAttribute('aria-label','Close games');gameClose.replaceChildren(gameIcon('close'));
  const gameGrid=document.createElement('div');gameGrid.className='games-menu-grid';
  for(const [id,title] of Object.entries(gameNames)){
    const launch=button(title,()=>{
      if(id==='chess'){dialog.close();openFrame('chess');return;}
      if(id==='wordle'){dialog.close();void openWordGame();return;}
      openGame(id);
    });
    const name=document.createElement('span');name.textContent=title;
    launch.dataset.localGame=id;launch.replaceChildren(gameIcon(id),name,gameIcon('next'));gameGrid.append(launch);
  }
  menu.replaceChildren(gameGrid);
  let current=null,cleanup=()=>{};
  function stopCurrent(){
    cleanup();cleanup=()=>{};current=null;stage.replaceChildren();stage.hidden=true;menu.hidden=false;
    delete dialog.dataset.game;gameTitle.textContent='Games';back.hidden=true;
  }
  function showMenu(){if(!dialog.open){openFrame('ask',false);dialog.showModal();}stopCurrent();}
  function openGame(name){if(!dialog.open){openFrame('ask',false);dialog.showModal();}stopCurrent();menu.hidden=true;stage.hidden=false;stage.setAttribute('aria-label',gameNames[name]);current=name;
    dialog.dataset.game=name;gameTitle.textContent=gameNames[name];back.hidden=false;
    if(name==='snake')startSnake();else if(name==='minesweeper')startMinesweeper();else if(name==='typing')startTyping();
  }
  window.openLocalGames=showMenu;window.openLocalGame=openGame;
  $('games-shortcut').onclick=showMenu;
  gameClose.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',stopCurrent);dialog.addEventListener('cancel',stopCurrent);

  function startSnake(){
    stage.replaceChildren();
    const toolbar=document.createElement('div');toolbar.className='game-toolbar';
    const scoreLabel=document.createElement('strong'),pause=button('Pause',()=>togglePause());
    const status=document.createElement('p');status.className='game-stage-status';status.setAttribute('role','status');
    const hints=controlsNote('Arrows or WASD steer. Space pauses. Leaving the window pauses the game.');
    const bestLabel=document.createElement('p');hints.body.append(bestLabel);
    toolbar.append(scoreLabel,pause);
    const board=svgNode('svg',{id:'snake-board',viewBox:'0 0 320 320',role:'img','aria-label':'Snake board'});
    const definitions=svgNode('defs'),dots=svgNode('pattern',{id:'snake-dot-grid',patternUnits:'userSpaceOnUse',width:20,height:20});
    dots.append(svgNode('circle',{cx:10,cy:10,r:1,fill:'#2b384b'}));
    definitions.append(dots);
    const body=svgNode('path',{class:'snake-body','stroke-linecap':'round','stroke-linejoin':'round'});
    const head=svgNode('rect',{class:'snake-head',x:-8,y:-8,width:16,height:16,rx:5});
    const eyes=svgNode('path',{class:'snake-eyes',d:'M3-4a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 3-4Zm0 5.6a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 3 1.6Z'});
    const face=svgNode('g');face.append(head,eyes);
    const food=svgNode('circle',{class:'snake-food',r:4.7});
    board.append(definitions,svgNode('rect',{width:320,height:320,fill:'url(#snake-dot-grid)'}),body,face,food);
    stage.append(toolbar,board,status,hints.box);
    const size=16;let state={size,snake:[{x:7,y:8},{x:6,y:8},{x:5,y:8}],direction:'right',food:{x:11,y:7},score:0,gameOver:false,paused:false},nextDirection='right',turnLocked=false,timer=0;
    const best=bestScore('snake','',(a,b)=>a.score>b.score);bestLabel.textContent='Best '+(best?.score||0);
    function draw(){
      const points=state.snake.map(({x,y})=>[(x+.5)*20,(y+.5)*20]);
      body.setAttribute('d',points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '));
      const [x,y]=points[0],angle={right:0,down:90,left:180,up:270}[state.direction];
      face.setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`);
      if(state.food){
        food.removeAttribute('display');
        food.setAttribute('cx',(state.food.x+.5)*20);
        food.setAttribute('cy',(state.food.y+.5)*20);
      }else food.setAttribute('display','none');
      scoreLabel.textContent='Score '+state.score;
      board.setAttribute('aria-label',`Snake board · score ${state.score}${state.paused?', paused':''}`);
    }
    function end(){clearInterval(timer);const prior=bestScore('snake','',(a,b)=>a.score>b.score);if(!prior||state.score>prior.score)saveScore('snake','',{score:state.score});state.gameOver=true;status.textContent='Round over · score '+state.score+'. Press New game to play again.';pause.textContent='New game';}
    function tick(){if(state.paused||state.gameOver)return;state=snakeStep(state,nextDirection);nextDirection=state.direction;turnLocked=false;draw();if(state.gameOver){end();return;}if(state.score&&state.score%4===0){clearInterval(timer);timer=setInterval(tick,Math.max(85,175-state.score*3));}}
    function togglePause(){if(state.gameOver){cleanup();startSnake();return;}state.paused=!state.paused;pause.textContent=state.paused?'Resume':'Pause';status.textContent=state.paused?'Paused':'';draw();}
    function onKey(e){if(!['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d',' '].includes(e.key.toLowerCase()))return;if(document.activeElement?.matches('input,textarea,select'))return;e.preventDefault();const map={arrowup:'up',w:'up',arrowdown:'down',s:'down',arrowleft:'left',a:'left',arrowright:'right',d:'right'};if(map[e.key.toLowerCase()]){const next=map[e.key.toLowerCase()],reverse={up:'down',down:'up',left:'right',right:'left'};if(!turnLocked&&next!==reverse[state.direction]){nextDirection=next;turnLocked=true;}if(state.paused)togglePause();}else togglePause();}
    function lostFocus(){if(current==='snake'&&!state.paused&&!state.gameOver)togglePause();}
    document.addEventListener('keydown',onKey);window.addEventListener('blur',lostFocus);document.addEventListener('visibilitychange',lostFocus);draw();timer=setInterval(tick,175);cleanup=()=>{clearInterval(timer);document.removeEventListener('keydown',onKey);window.removeEventListener('blur',lostFocus);document.removeEventListener('visibilitychange',lostFocus);};
  }

  function startMinesweeper(){
    stage.replaceChildren();const toolbar=document.createElement('div');toolbar.className='game-toolbar';const difficulty=document.createElement('select');difficulty.setAttribute('aria-label','Minesweeper difficulty');for(const [v,t] of [['easy','Easy · 9×9'],['medium','Medium · 16×16'],['hard','Hard · 30×16']])difficulty.add(new Option(t,v));const flagsText=document.createElement('strong'),timeText=document.createElement('small'),restart=button('New game',()=>begin());toolbar.append(difficulty,flagsText,timeText,restart);const boardEl=document.createElement('div');boardEl.id='mine-board';boardEl.setAttribute('role','grid');boardEl.setAttribute('aria-label','Minesweeper board');const status=document.createElement('p');status.className='game-stage-status';status.setAttribute('role','status');
    const hints=controlsNote('Click or press Enter to reveal a tile. Use the arrow keys to move. Press F, right-click, or hold to place a flag.');
    stage.append(toolbar,boardEl,status,hints.box);
    let board=null,started=0,clock=0,flags=0,locked=false,focusIndex=0,pressTimer=0,longPressed=false;
    function dims(){return difficulty.value==='easy'?[9,9,10]:difficulty.value==='medium'?[16,16,40]:[30,16,99];}
    function updateClock(){timeText.textContent=(started?Math.floor((Date.now()-started)/1000):0)+'s';}
    function begin(){
      clearInterval(clock);board=null;started=0;flags=0;locked=false;focusIndex=0;status.textContent='';
      render();
      clock=setInterval(()=>{if(started&&!locked)updateClock();},1000);
    }
    function sizeBoard(){
      const [columns]=dims(),scale=window.devicePixelRatio||1;
      const room=stage.clientWidth||Math.min(window.innerWidth-60,516);
      const size=Math.max(15,Math.min(26,(room-6-2*(columns-1))/columns));
      boardEl.style.setProperty('--mine-cell',Math.floor(size*scale)/scale+'px');
      boardEl.style.gridTemplateColumns=`repeat(${columns},var(--mine-cell))`;
    }
    function render(){
      const [w,h,m]=dims(),tiles=document.createDocumentFragment();
      sizeBoard();flagsText.textContent=`Flags ${flags}/${m}`;updateClock();
      for(let i=0;i<w*h;i++){
        const tile=document.createElement('button'),x=i%w,y=Math.floor(i/w);
        const opened=!!board?.opened[i],flagged=!!board?.flags[i],count=board?.cells[i];
        tile.type='button';tile.setAttribute('role','gridcell');tile.dataset.index=String(i);tile.tabIndex=i===focusIndex?0:-1;
        const state=flagged?'Flagged':opened?(count===-1?'Mine':'Open'):'Covered';
        tile.setAttribute('aria-label',`${state} row ${y+1}, column ${x+1}${opened&&count>=0?', '+count+' nearby':''}`);
        if(opened){
          tile.dataset.open='';
          if(count===-1){tile.dataset.mine='';tile.append(gameIcon('mine'));}
          else if(count>0){tile.dataset.count=count;tile.textContent=String(count);}
        }else if(flagged){tile.dataset.flag='';tile.append(gameIcon('flag'));}
        tile.onclick=()=>act(i,'open');
        tile.oncontextmenu=e=>{e.preventDefault();act(i,'flag');};
        tile.onpointerdown=e=>{if(e.button!==0)return;longPressed=false;pressTimer=setTimeout(()=>{longPressed=true;act(i,'flag');},480);};
        tile.onpointerup=tile.onpointerleave=tile.onpointercancel=()=>clearTimeout(pressTimer);
        tile.addEventListener('click',e=>{if(longPressed){e.preventDefault();e.stopImmediatePropagation();longPressed=false;}},true);
        tile.onkeydown=e=>{
          const next={ArrowLeft:y*w+Math.max(0,x-1),ArrowRight:y*w+Math.min(w-1,x+1),ArrowUp:Math.max(0,y-1)*w+x,ArrowDown:Math.min(h-1,y+1)*w+x}[e.key];
          if(next!==undefined){
            e.preventDefault();focusIndex=next;tile.tabIndex=-1;
            const target=boardEl.querySelector(`[data-index="${next}"]`);
            if(target){target.tabIndex=0;target.focus();}
          }else if(e.key.toLowerCase()==='f'){e.preventDefault();act(i,'flag');}
          else if(e.key===' '||e.key==='Enter'){e.preventDefault();act(i,'open');}
        };
        tiles.append(tile);
      }
      boardEl.replaceChildren(tiles);
    }
    function act(index,action){if(locked)return;const [w,h,m]=dims();if(action==='flag'){if(board?.opened[index])return;if(!board){status.textContent='Reveal one tile before placing flags.';return;}if(!board.flags[index]&&flags>=m)return;board.flags[index]=!board.flags[index];flags+=board.flags[index]?1:-1;focusIndex=index;render();boardEl.querySelector(`[data-index="${index}"]`)?.focus();return;}
      if(!board)board=createMineBoard(w,h,m,index);if(!started)started=Date.now();const result=revealMineCells(board,index);focusIndex=index;if(result.lost){locked=true;clearInterval(clock);status.textContent='Mine hit · press New game to try again.';}else if(board.won){locked=true;clearInterval(clock);const seconds=Math.floor((Date.now()-started)/1000),prior=bestScore('minesweeper',difficulty.value,(a,b)=>a.seconds<b.seconds);saveScore('minesweeper',difficulty.value,{seconds});status.textContent=`Board cleared in ${seconds}s${!prior||seconds<prior.seconds?' · new best':''}.`;}render();boardEl.querySelector(`[data-index="${index}"]`)?.focus();}
    difficulty.onchange=begin;begin();
    const boardSize=new ResizeObserver(sizeBoard);boardSize.observe(stage);
    cleanup=()=>{clearInterval(clock);clearTimeout(pressTimer);boardSize.disconnect();};
  }

  function startTyping(){
    stage.replaceChildren();const toolbar=document.createElement('div');toolbar.className='game-toolbar';const language=document.createElement('select'),duration=document.createElement('select');for(const [v,t] of [['en','English'],['fr','French'],['pt','Portuguese']])language.add(new Option(t,v));for(const v of [15,30,60])duration.add(new Option(v+' seconds',String(v)));language.setAttribute('aria-label','Typing language');duration.setAttribute('aria-label','Test duration');const itLabel=document.createElement('label'),it=document.createElement('input');it.type='checkbox';itLabel.append(it,document.createTextNode('IT terms'));toolbar.append(language,duration,button('Restart',()=>reset()));const prompt=document.createElement('div');prompt.id='typing-prompt';prompt.setAttribute('aria-label','Text to type');const entry=document.createElement('textarea');entry.id='typing-entry';entry.setAttribute('aria-label','Type the shown text');entry.placeholder='Start typing to begin';const stats=document.createElement('div');stats.id='typing-stats';const status=document.createElement('p');status.className='game-stage-status';status.setAttribute('role','status');const history=document.createElement('div');history.className='typing-history';const resetScores=button('Reset scores',()=>{if(confirm('Erase local typing scores?')){const all=readScores();delete all['typing:'+language.value];localStorage.setItem(highKey,JSON.stringify(all));renderHistory();}});
    const details=disclosure('Details');details.body.append(itLabel,history,resetScores);stage.append(toolbar,prompt,entry,stats,status,details.box);
    const metrics=Array.from({length:3},()=>document.createElement('span'));stats.append(...metrics);
    let target='',started=0,finished=false,timer=0;
    function makePrompt(){const list=it.checked?itWords:wordLists[language.value];let seed=Math.floor(Math.random()*list.length);return Array.from({length:78},(_,i)=>list[(seed+i*7)%list.length]).join(' ');}
    function drawPrompt(){prompt.replaceChildren();const typed=Array.from(entry.value.normalize('NFC')),expected=Array.from(target.normalize('NFC'));for(let i=0;i<expected.length;i++){const s=document.createElement('span');s.textContent=expected[i];if(i<typed.length)s.className=expected[i]===typed[i]?'typed-correct':'typed-wrong';else if(i===typed.length)s.className='typed-current';prompt.append(s);}}
    function elapsed(){return started?Math.min(Number(duration.value),(Date.now()-started)/1000):0;}
    function currentStats(){return typingStats(target,entry.value,Math.max(0,elapsed()));}
    function renderStats(){
      const {wpm,accuracy}=currentStats(),time=Math.max(0,Number(duration.value)-Math.floor(elapsed()));
      [Math.round(wpm)+' WPM',Math.round(accuracy*100)+'% accuracy',time+'s'].forEach((value,i)=>{
        if(metrics[i].textContent!==value)metrics[i].textContent=value;
      });
    }
    function renderHistory(){
      history.replaceChildren();const rows=readScores()['typing:'+language.value]||[];
      if(!rows.length){history.textContent='No saved runs yet.';return;}
      const heading=document.createElement('strong');heading.textContent='Recent scores';history.append(heading);
      for(const row of rows.slice(-8).reverse()){
        const line=document.createElement('div'),speed=document.createElement('span'),accuracy=document.createElement('small');
        speed.textContent=Math.round(row.wpm||0)+' WPM';accuracy.textContent=Math.round((row.accuracy||0)*100)+'%';
        line.append(speed,accuracy);history.append(line);
      }
    }
    function reset(){clearInterval(timer);started=0;finished=false;target=makePrompt();entry.value='';entry.disabled=false;drawPrompt();renderStats();renderHistory();status.textContent='';entry.focus();}
    function finish(){if(finished||!started)return;finished=true;entry.disabled=true;clearInterval(timer);const s=currentStats(),rows=saveScore('typing',language.value,{wpm:s.wpm,accuracy:s.accuracy,seconds:Number(duration.value),itMode:it.checked});const best=Math.max(...rows.map(r=>r.wpm||0));status.textContent=`Finished · ${Math.round(s.wpm)} WPM · ${Math.round(s.accuracy*100)}% accuracy${s.wpm>=best?' · personal best':''}`;renderHistory();}
    entry.oninput=()=>{if(finished)return;if(!started){started=Date.now();timer=setInterval(()=>{renderStats();if(elapsed()>=Number(duration.value))finish();},150);}drawPrompt();renderStats();if(currentStats().complete)finish();};
    language.onchange=()=>reset();duration.onchange=()=>reset();it.onchange=()=>reset();reset();cleanup=()=>clearInterval(timer);
  }
}
