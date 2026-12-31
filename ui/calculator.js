'use strict';
function normalizedMathSource(raw){
  return raw.toLowerCase().replace(/([\d)])\s*x\s*(?=[\d(])/g,'$1*').replace(/^y\s*=/,'').replace(/π/g,'pi').replace(/[×÷−]/g,c=>({'×':'*','÷':'/','−':'-'})[c]).replace(/\s/g,'');
}
function isGraphExpression(raw){return /x/i.test(normalizedMathSource(raw))||/^y\s*=/i.test(raw);}
function mathExpression(raw){
  const src=normalizedMathSource(raw);
  if(!src || src.length>180)throw Error('Enter an expression up to 180 characters.');
  const tokens=src.match(/\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+|sqrt|sin|cos|tan|abs|ln|log|pi|[ex()+*/^%\-]/g)||[];
  if(tokens.join('')!==src)throw Error('Use numbers, x, arithmetic, or functions such as sin(x).');
  let i=0;
  function atom(){
    const t=tokens[i++];let v;
    if(t==='('){v=sum();if(tokens[i++]!==')')throw Error('Close the parenthesis.');}
    else if(t==='x')v=x=>x;
    else if(t==='pi'||t==='e')v=()=>t==='pi'?Math.PI:Math.E;
    else if(t&&/^(sin|cos|tan|sqrt|abs|ln|log)$/.test(t)){
      if(tokens[i]!=='(')throw Error('Use parentheses after '+t+'.');
      const inner=atom(),fn=t==='ln'?Math.log:t==='log'?Math.log10:Math[t];v=x=>fn(inner(x));
    }else if(t&&/^[\d.]/.test(t))v=()=>Number(t);
    else throw Error('Enter a number or function.');
    if(tokens[i]==='%'){i++;const prev=v;v=x=>prev(x)/100;}
    return v;
  }
  function unary(){
    if(tokens[i]==='-'||tokens[i]==='+'){const neg=tokens[i++]==='-',inner=unary();return x=>neg?-inner(x):inner(x);}
    const base=atom();if(tokens[i]!=='^')return base;
    i++;const exp=unary();return x=>Math.pow(base(x),exp(x));
  }
  function product(){let value=unary();while(i<tokens.length){
    const t=tokens[i],implicit=/^(?:x|pi|e|\(|sin|cos|tan|abs|sqrt|ln|log)$/.test(t);
    if(t!=='*'&&t!=='/'&&!implicit)break;
    if(!implicit)i++;const a=value,b=unary();value=t==='/'?x=>a(x)/b(x):x=>a(x)*b(x);
  }return value;}
  function sum(){let value=product();while(tokens[i]==='+'||tokens[i]==='-'){const plus=tokens[i++]==='+',a=value,b=product();value=plus?x=>a(x)+b(x):x=>a(x)-b(x);}return value;}
  const result=sum();if(i!==tokens.length)throw Error('Check the operators and parentheses.');return result;
}
function calculate(raw){const result=mathExpression(raw)(NaN);if(!Number.isFinite(result))throw Error('No finite real result.');return String(Number(result.toPrecision(12)));}
function plotExpression(raw){
  const fn=mathExpression(raw),svg=byId('math-graph'),width=384,height=172,range=10,ox=width/2,oy=height/2;
  const ns='http://www.w3.org/2000/svg';
  function add(tag,attrs,label){const e=document.createElementNS(ns,tag);for(const k of Object.keys(attrs))e.setAttribute(k,attrs[k]);if(label)e.textContent=label;svg.append(e);}
  svg.replaceChildren();svg.setAttribute('viewBox','0 0 384 172');
  const points=Array.from({length:width+1},(_,i)=>fn((i-ox)*range/ox));
  const finite=points.filter(Number.isFinite).map(Math.abs).sort((a,b)=>a-b);
  if(!finite.length)throw Error('No real values in this range.');
  const yrange=Math.max(1,Number((finite[Math.floor((finite.length-1)*.94)]*1.12).toPrecision(2)));
  svg.setAttribute('aria-label',`Graph of ${raw}. X ranges from negative ${range} to ${range}. Y ranges from negative ${yrange} to ${yrange}.`);
  add('path',{class:'axis',d:'M0 '+oy+'h'+width+' M'+ox+' 0v'+height});
  add('path',{class:'ticks',d:`M${width/4} ${oy-3}v6 M${3*width/4} ${oy-3}v6 M${ox-3} ${height/4}h6 M${ox-3} ${3*height/4}h6`});
  let d='',last=null;
  for(let i=0;i<points.length;i++){const y=oy-points[i]/yrange*oy;
    if(!Number.isFinite(y)||y< -height||y>height*2){last=null;continue;}
    d+=(last===null||Math.abs(last-y)>height*.8?'M':'L')+i+' '+y.toFixed(2)+' ';last=y;}
  add('path',{class:'curve',d});
  add('text',{x:7,y:oy-7},'−'+range);
  add('text',{x:width-7,y:oy-7,'text-anchor':'end'},String(range));
  add('text',{x:ox+6,y:13},String(yrange));
  svg.hidden=false;svg.style.display='block';return 'y = '+raw.replace(/^y\s*=/i,'');
}
function renderCalculation(){
  const raw=byId('expression').value.trim(),graph=byId('math-graph');graph.style.display='none';
  try{byId('calc-result').textContent=isGraphExpression(raw)?plotExpression(raw):calculate(raw);}
  catch(e){byId('calc-result').textContent=e.message;}
}
byId('calc-form').onsubmit=e=>{e.preventDefault();renderCalculation();};
const advancedKeys=document.createElement('details');
advancedKeys.id='advanced-keys';
advancedKeys.innerHTML='<summary>Scientific & graph</summary><div></div>';
byId('calc-keys').after(advancedKeys);
for(const k of ['AC','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','=','(',')','^','√','π','x','⌫']){
  const b=document.createElement('button');b.type='button';b.textContent=k;b.setAttribute('aria-label',({'⌫':'Backspace','√':'Square root','=':'Evaluate'})[k]||k);
  b.onclick=()=>{const f=byId('expression');if(k==='='){renderCalculation();return;}
    if(k==='AC'){
      f.value='';byId('calc-result').textContent='';byId('math-graph').style.display='none';f.focus();return;
    }
    if(k==='±'){
      if(f.value)f.value='-('+f.value+')';
      f.focus();return;
    }
    let a=f.selectionStart,z=f.selectionEnd;if(k==='⌫'&&a===z)a=Math.max(0,a-1);
    f.setRangeText(k==='⌫'?'':k==='√'?'sqrt(':k,a,z,'end');f.focus();};
  if(k==='0')b.className='wide-zero';
  ('()^√πx⌫'.includes(k)?advancedKeys.lastChild:byId('calc-keys')).append(b);
}
function spokenMath(s){return s.toLowerCase().replace(/\by (?:equals|is equal to)\s*/,'y=').replace(/\bsquared\b/g,'^2').replace(/\bcubed\b/g,'^3').replace(/\b(?:to the power of)\b/g,'^').replace(/\b(?:multiplied by|times|divided by|over|plus|minus|zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g,w=>({'multiplied by':'*',times:'*','divided by':'/',over:'/',plus:'+',minus:'-',zero:'0'}[w]??numbers[w])).trim();}

