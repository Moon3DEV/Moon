'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

function normalized(text){return String(text||'').toLocaleLowerCase('en-US').normalize('NFKC').replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean);}
function editDistance(left,right){
  const a=normalized(left),b=normalized(right),row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    let diagonal=row[0];row[0]=i;
    for(let j=1;j<=b.length;j++){
      const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));diagonal=old;
    }
  }
  return row[b.length];
}
function parseArgs(argv){
  const args={};
  for(let i=0;i<argv.length;i++){
    if(argv[i]==='--helper')args.helper=argv[++i];
    else if(argv[i]==='--audio')args.audio=argv[++i];
    else if(argv[i]==='--manifest')args.manifest=argv[++i];
    else throw new Error('Unknown argument: '+argv[i]);
  }
  if(!args.helper||!args.audio)throw new Error('Usage: node voice/benchmark.cjs --helper <SophiaVoice.exe> --audio <folder> [--manifest <json>]');
  return args;
}
function run(helper,engine,file){
  const started=process.hrtime.bigint();
  const result=spawnSync(helper,[engine,file],{encoding:'utf8',windowsHide:true,maxBuffer:2_000_000});
  const elapsedMs=Number(process.hrtime.bigint()-started)/1e6;
  const packets=(result.stdout||'').split(/\r?\n/).filter(Boolean).map(line=>{try{return JSON.parse(line);}catch{return null;}}).filter(Boolean);
  const packet=packets.at(-1)||{};
  return {text:packet.text||'',error:packet.error||result.error?.message||(result.status!==0?'exit '+result.status:''),elapsedMs};
}
function summarize(rows){
  const expectedWords=rows.reduce((n,row)=>n+normalized(row.expected).length,0);
  const edits=rows.reduce((n,row)=>n+editDistance(row.expected,row.text),0);
  const ordered=[...rows].sort((a,b)=>a.elapsedMs-b.elapsedMs);
  const exact=rows.filter(row=>normalized(row.expected).join(' ')===normalized(row.text).join(' ')).length;
  return {exact,words:expectedWords,wer:expectedWords?edits/expectedWords:0,medianMs:ordered.length?ordered[Math.floor((ordered.length-1)/2)].elapsedMs:0};
}
function main(){
  const args=parseArgs(process.argv.slice(2)),manifestPath=args.manifest||path.join(__dirname,'benchmark-commands.json');
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  if(manifest.format!=='sophie-speech-benchmark-v1'||!Array.isArray(manifest.commands)||!manifest.commands.length)throw new Error('Invalid benchmark manifest.');
  const records=manifest.commands.map(command=>{
    if(!command.id||!command.expected||!command.speaker)throw new Error('Each command needs id, speaker and expected text.');
    const file=path.resolve(args.audio,command.id+'.wav');
    if(!fs.existsSync(file))throw new Error('Missing local WAV recording: '+file);
    return {...command,file};
  });
  const results={};
  for(const [name,flag] of [['Vosk','--fixture-vosk'],['Parakeet','--fixture-parakeet']]){
    const rows=records.map(command=>({
      id:command.id,speaker:command.speaker,expected:command.expected,
      ...run(args.helper,flag,command.file)
    }));
    results[name]=rows;
  }
  for(const [engine,rows] of Object.entries(results)){
    const available=rows.some(row=>row.text);
    console.log('\n'+engine+(available?'':' · unavailable'));
    if(available){const score=summarize(rows);console.log(`Exact ${score.exact}/${rows.length} · WER ${(100*score.wer).toFixed(1)}% · median cold-start ${score.medianMs.toFixed(0)} ms`);}
    for(const row of rows)console.log(`${row.id} [${row.speaker}] · expected: ${row.expected} · heard: ${row.text||row.error||'(empty)'}`);
  }
  for(const speaker of [...new Set(records.map(row=>row.speaker))]){
    console.log('\nSpeaker '+speaker);
    for(const [engine,rows] of Object.entries(results)){
      const subset=rows.filter(row=>row.speaker===speaker),matched=subset.filter(row=>normalized(row.expected).join(' ')===normalized(row.text).join(' ')).length;
      console.log(`${engine}: ${matched}/${subset.length} exact`);
    }
  }
}
module.exports={normalized,editDistance,summarize};
if(require.main===module)try{main();}catch(error){console.error(error.message);process.exitCode=1;}
