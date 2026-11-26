'use strict';

const WordGame=(()=>{
  const tries={4:5,5:6,6:6,7:7,8:8};
  const normalize=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function grade(answer,guess){
    const result=Array(answer.length).fill(0),remaining=new Map();
    for(let i=0;i<answer.length;i++){
      if(answer[i]===guess[i])result[i]=2;
      else remaining.set(answer[i],(remaining.get(answer[i])||0)+1);
    }
    for(let i=0;i<guess.length;i++){
      if(!result[i]&&remaining.get(guess[i])){
        result[i]=1;
        remaining.set(guess[i],remaining.get(guess[i])-1);
      }
    }
    return result;
  }
  function take(words,bag,avoid=true,random=Math.random){
    if(!words.length)throw Error('No answer words.');
    if(!avoid)return {answer:words[Math.floor(random()*words.length)],bag,cycled:false};
    let cycled=false;
    if(bag?.order?.length!==words.length||bag.position>=words.length||
       (bag?.order&& !Number.isInteger(bag.position))){
      cycled=!!bag?.order?.length;
      const order=[...words];
      for(let i=order.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      if(order.length>1&&normalize(order[0])===normalize(bag?.last||'')){
        [order[0],order[1]]=[order[1],order[0]];
      }
      bag={order,position:0,last:bag?.last};
    }
    const answer=bag.order[bag.position];
    return {answer,bag:{...bag,position:bag.position+1,last:answer},cycled};
  }
  function daily(words,date,lang,length){
    const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
    let salt=2166136261;
    for(const c of lang+length)salt=Math.imul(salt^c.charCodeAt(0),16777619)>>>0;
    return words[(day+salt)%words.length];
  }
  function play(game,guess,allowed){
    if(game.done)return {error:'finished'};
    const plain=normalize(guess);
    if(!/^[a-z]+$/.test(plain)||plain.length!==game.length)return {error:'length'};
    if(!allowed.has(plain))return {error:'invalid'};
    const answer=normalize(game.answer),marks=grade(answer,plain);
    const rows=[...game.rows,{guess:plain,marks}];
    const won=plain===answer,done=won||rows.length+game.penalty>=tries[game.length];
    return {game:{...game,rows,won,done}};
  }
  function statistics(saved,won,used){
    const games=(saved?.games||0)+1,wins=(saved?.wins||0)+Number(won);
    const streak=won?(saved?.streak||0)+1:0;
    const distribution=[...(saved?.distribution||Array(8).fill(0))];
    if(won)distribution[used-1]++;
    return {games,wins,streak,best:Math.max(saved?.best||0,streak),distribution};
  }
  function commentPayload(game,streak){
    return {language:game.lang,length:game.length,tries:game.rows.length+game.penalty,won:game.won,streak};
  }
  return {tries,normalize,grade,take,daily,play,statistics,commentPayload};
})();
if(typeof module!=='undefined')module.exports=WordGame;
