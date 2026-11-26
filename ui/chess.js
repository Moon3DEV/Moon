import { Chess } from './vendor/chess.mjs';
const game=new Chess();
let selectedSquare=null,replyTimer=0;
// Shared silhouettes keep both armies legible on either square color.
const silhouettes={
  p:'M16 6a4 4 0 1 0 .01 0ZM13 15h6l-1 3 3 6H11l3-6Z',
  n:'M9 24c4-3 8-8 8-12l-6 5-4-2 5-7 4-2 1-3 2 4c6 1 7 9 5 17ZM14 10h1',
  b:'M16 3c2 4 7 7 7 11 0 3-2 5-5 6l3 4H11l3-4c-3-1-5-3-5-6 0-4 5-8 7-11ZM18 8l-4 6',
  r:'M8 5h4v4h2V5h4v4h2V5h4v9l-4 2 1 8H11l1-8-4-2ZM12 15h8',
  q:'M5 9l6 4 1-8 4 7 4-7 1 8 6-4-5 12H10ZM11 24h10',
  k:'M16 3v7m-4-4h8M10 13c-4-6-8 1-4 5l5 6h10l5-6c4-4 0-11-4-5-2-6-10-6-12 0Z'
};
function pieceArt(p){
  return '<svg class="piece '+p.color+'" viewBox="0 0 32 32" aria-hidden="true"><path d="'+silhouettes[p.type]+'"/><path d="M9 25h14l2 3H7Z"/></svg>';
}
let lastMove=null,puzzle=false,waiting=false,incorrect=false,puzzleId=0,answers={},mate=1;
let savedGame='',solver=null;
const get=id=>document.getElementById(id);
function requestPuzzle(position){
  if(!solver){
    solver=new Worker(new URL('./mate-worker.js',import.meta.url),{type:'module'});
    solver.onmessage=({data})=>{
      if(!puzzle||data.id!==puzzleId)return;
      if(data.key!==null){
        game.load(data.fen);
        const used=data.exhausted?[]:JSON.parse(localStorage.getItem('mate-seen')||'[]');
        used.push(data.key);localStorage.setItem('mate-seen',JSON.stringify(used));
      }
      waiting=false;mate=data.mate;answers=data.solutions;render();
    };
    solver.onerror=()=>{get('chess-status').textContent='Puzzle engine unavailable.';};
  }
  waiting=true;incorrect=false;selectedSquare=null;clearTimeout(replyTimer);
  solver.postMessage({id:++puzzleId,mate:Number(get('mate-depth').value),fen:position,used:JSON.parse(localStorage.getItem('mate-seen')||'[]')});render();
}
function chessMode(wantPuzzle){
  if(puzzle===wantPuzzle)return;
  clearTimeout(replyTimer);++puzzleId;
  if(wantPuzzle)savedGame=game.pgn();
  puzzle=wantPuzzle;waiting=incorrect=false;selectedSquare=null;lastMove=null;
  get('mate-depth').hidden=!puzzle;get('chess-play').setAttribute('aria-pressed',String(!puzzle));get('chess-puzzles').setAttribute('aria-pressed',String(puzzle));
  get('reset-chess').textContent=puzzle?'Next puzzle':'New game';
  if(puzzle)requestPuzzle();else{game.reset();if(savedGame)game.loadPgn(savedGame);render();if(game.turn()==='b'&&!game.isGameOver())respond();}
  animateFrame(get('chessboard'));
}
get('chess-play').onclick=()=>chessMode(false);get('chess-puzzles').onclick=()=>chessMode(true);
segmented(get('mate-depth'));
get('mate-depth').onchange=()=>requestPuzzle();
get('chess-undo').onclick=()=>{
  clearTimeout(replyTimer);++puzzleId;
  game.undo();if(game.turn()==='b')game.undo();
  selectedSquare=null;lastMove=null;incorrect=false;
  if(puzzle)requestPuzzle(game.fen());else render();
};
function playMove(move){
  lastMove=game.move(move);selectedSquare=null;
  if(puzzle){
    const san=lastMove.san;
    if(!Object.hasOwn(answers,san)){incorrect=true;render(lastMove);return;}
    if(answers[san]){waiting=true;replyTimer=setTimeout(()=>{lastMove=game.move(answers[san]);requestPuzzle(game.fen());},350);}
  }else if(!game.isGameOver())replyTimer=setTimeout(respond,300);
  render(lastMove);
}
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const engine=new Worker(new URL('./chess-worker.js',import.meta.url),{type:'module'});
function respond(){engine.postMessage(game.fen());}
engine.onmessage=({data})=>{
  if(puzzle||game.turn()!=='b'||game.fen()!==data.fen||!data.move)return;
  lastMove=game.move(data.move);render(lastMove);
};
engine.onerror=()=>{document.getElementById('chess-status').textContent='Chess engine unavailable. Reopen Moon to retry.';};
const promotion=document.createElement('select');
promotion.setAttribute('aria-label','Promote pawn to');
for(const piece of ['q','r','b','n'])promotion.add(new Option(names[piece],piece));
document.getElementById('chess-footer').prepend(promotion);
function render(moved=null){
  const board=document.getElementById('chessboard');board.replaceChildren();
  const legal=selectedSquare?game.moves({square:selectedSquare,verbose:true}):[];
  const inCheck=game.isCheck(),checkedColor=game.turn();
  promotion.hidden=!legal.some(m=>m.promotion);
  for(let rank=8;rank>=1;rank--)for(let file=0;file<8;file++){
    const square='abcdefgh'[file]+rank,p=game.get(square),button=document.createElement('button');
    button.className=(file+rank)%2?'dark':'light';button.dataset.square=square;
    if(p)button.innerHTML=pieceArt(p);
    if(square===lastMove?.from || square===lastMove?.to)button.classList.add('last');
    if(file===0)button.dataset.rank=rank;if(rank===1)button.dataset.file='abcdefgh'[file];
    if(p && square===moved?.to && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      const dx=moved.from.charCodeAt(0)-square.charCodeAt(0),dy=Number(square[1])-Number(moved.from[1]);
      const size=board.clientWidth/8;
      button.firstChild.animate([{transform:'translate('+dx*size+'px,'+dy*size+'px)'},{transform:'none'}],{duration:240,easing:'cubic-bezier(.22,.8,.25,1)'});
      button.style.zIndex='2';
    }
    const destination=legal.find(move=>move.to===square);
    const checked=inCheck&&p?.type==='k'&&p.color===checkedColor;
    button.setAttribute('aria-label',square+(p?' '+(p.color==='w'?'white ':'black ')+names[p.type]:'')+
      (checked?', in check':'')+(destination?(destination.captured?', legal capture':', legal move'):''));
    button.classList.toggle('chosen',square===selectedSquare);
    button.classList.toggle('in-check',checked);
    if(destination){
      const marker=document.createElement('span');
      marker.className=destination.captured?'capture-marker':'move-marker';
      marker.setAttribute('aria-hidden','true');
      button.append(marker);
    }
    button.onclick=()=>{
      if(waiting||incorrect||game.turn()!=='w'||game.isGameOver())return;
      if(destination){playMove({from:selectedSquare,to:square,promotion:promotion.value});}
      else{selectedSquare=p?.color==='w'&&selectedSquare!==square?square:null;render();}
    };
    board.append(button);
  }
  get('chess-undo').disabled=!game.history().length || (puzzle&&waiting);
  document.getElementById('chess-status').textContent=puzzle?(incorrect?'Try again · use Undo':waiting?'Preparing…':game.isCheckmate()?'Checkmate · solved!':'White · mate in '+mate):game.isCheckmate()?(game.turn()==='b'?'You won by checkmate.':'Checkmate.'):game.isDraw()?'Draw.':game.turn()==='b'?'Thinking…':game.isCheck()?'Your king is in check.':'Your move · White';
}
document.getElementById('reset-chess').onclick=()=>{if(puzzle){requestPuzzle();return;}clearTimeout(replyTimer);game.reset();lastMove=null;selectedSquare=null;render();};
render();
