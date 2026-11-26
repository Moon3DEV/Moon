import {Chess} from './vendor/chess.mjs';
// Starting positions from legal games. Vary the placement of a flank pawn and
// reflect the board, then verify the exact distance against every legal defense.
const lines=[
'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'];
const seeds=[[],[],[]],memo=new Map();
for(const line of lines){
  const g=new Chess(),moves=line.split(' ');
  for(let i=0;i<moves.length;i++){
    const depth=(moves.length-i+1)/2;
    if(g.turn()==='w'&&Number.isInteger(depth)&&depth<=3)seeds[depth-1].push(g.fen());
    g.move(moves[i]);
  }
}
seeds[2]=['k7/p2p4/2K4n/8/8/Q7/1P1B4/2R5 w - - 0 1','k7/p2p4/2K4n/8/7Q/8/1P1B4/2R5 w - - 0 1','1k6/p2p4/2K4n/8/2Q5/8/1P1B4/2R5 w - - 0 1','k7/p2p4/2K4n/8/8/6Q1/1P1B4/2R5 w - - 0 1'];
function variant(fen,mirror,file){
  const g=new Chess(fen);
  if(file){const pawn=g.get(file+'2');if(pawn?.type==='p'&&!g.get(file+'3')){g.remove(file+'2');g.put(pawn,file+'3');}}
  const rows=g.fen().split(' ')[0].split('/');
  return rows.map(r=>mirror?[...r].reverse().join(''):r).join('/')+' w - - 0 1';
}
// Search internal legal moves to avoid serializing SAN at every node.
function forced(g,plies){
  const k=g.hash()+':'+plies;if(memo.has(k))return memo.get(k);
  if(plies===0)return g.turn()==='b'&&g.isCheck()&&g.isCheckmate();
  const white=g.turn()==='w',moves=g._moves();
  let win=!white;
  if(!moves.length)win=!white&&g.isCheck();
  else if(!plies)win=false;
  else for(const move of moves){
    g._makeMove(move);const child=forced(g,plies-1);g._undoMove();
    if(child===white){win=white;break;}
  }
  memo.set(k,win);return win;
}
function solutions(g,depth){
  const answers={};
  for(const m of g._moves()){
    const san=g._moveToSan(m,g._moves());g._makeMove(m);
    if(forced(g,2*depth-2)){
      let reply=null,longest=-1;
      const defenses=g._moves();
      for(const d of defenses){
        const label=g._moveToSan(d,defenses);g._makeMove(d);
        let dist=1;while(dist<depth-1&&!forced(g,2*dist-1))dist++;
        g._undoMove();if(dist>longest){longest=dist;reply=label;}
      }
      answers[san]=reply;
    }
    g._undoMove();
  }
  return answers;
}
self.onmessage=({data})=>{
  memo.clear();let position=data.fen,key=null,exhausted=false,depth=data.mate;
  if(!position){
    const options=[...new Set(seeds[depth-1].flatMap(f=>[false,true].flatMap(m=>['','a','b','g','h'].map(p=>variant(f,m,p)))))];
    const used=new Set(data.used);
    for(let i=options.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[options[i],options[j]]=[options[j],options[i]];}
    options.sort((a,b)=>Number(used.has(a))-Number(used.has(b)));
    for(const f of options){const g=new Chess(f);if(depth>1&&forced(g,2*depth-3))continue;if(forced(g,2*depth-1)){key=position=f;exhausted=used.has(f);break;}}
  }
  const game=new Chess(position);
  if(data.fen){depth=1;while(depth<3&&!forced(game,2*depth-1))depth++;}
  self.postMessage({id:data.id,key,exhausted,fen:position,mate:depth,solutions:solutions(game,depth)});
};
