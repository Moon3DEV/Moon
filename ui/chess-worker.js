import { Chess } from './vendor/chess.mjs';
let game;
const prices={p:100,n:320,b:330,r:500,q:900,k:0};
function evaluate(){
  if(game.isCheckmate())return game.turn()==='w'?100000:-100000;
  if(game.isDraw())return 0;
  let score=0;
  for(const row of game.board())for(const p of row)if(p){
    const rank=Number(p.square[1]),file=p.square.charCodeAt(0)-97;
    const bonus=p.type==='p'?(p.color==='w'?rank-2:7-rank)*4:p.type==='n'||p.type==='b'?12-Math.abs(3.5-file)*2-Math.abs(4.5-rank)*2:0;
    score+=(p.color==='b'?1:-1)*(prices[p.type]+bonus);
  }
  return score;
}
function choose(){
  let best=-Infinity,chosen;
  for(const move of game.moves()){
    game.move(move);let score=evaluate();
    if(!game.isGameOver()){
      score=Infinity;
      for(const reply of game.moves()){
        game.move(reply);score=Math.min(score,evaluate());game.undo();
        if(score<=best)break;
      }
    }
    game.undo();if(score>best){chosen=move;best=score;}
  }
  return chosen;
}

self.onmessage=({data})=>{game=new Chess(data);self.postMessage({fen:data,move:choose()});};
