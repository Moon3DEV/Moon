'use strict';
// Runs desktop/ComposerText.cs itself. Its rules decide whether Discord's message box is empty, so whether Moon may type and send.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const csc=path.join(process.env.windir||'','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
if(!fs.existsSync(csc)){console.log('SKIP the C# compiler of Windows is not on this computer.');process.exit(0);}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moon-composer-'));
try{
  fs.writeFileSync(path.join(dir,'Check.cs'),String.raw`using System;
class Check{
  static int failures;
  static void Is(bool empty,string draft,string why){
    if(ComposerText.IsEmpty(draft,new[]{"Message @Maya","Conversar com Maya"})!=empty){failures++;Console.Error.WriteLine("FAIL "+why);}
  }
  static int Main(){
    Is(false,"\U0001F44D","one emoji is a message");
    Is(false,"\u2764\uFE0F","a heart is a message");
    Is(false,"\U0001F468\u200D\U0001F469\u200D\U0001F467","a joined emoji is a message");
    Is(false,"???","question marks are a message");
    Is(false,"...","dots are a message");
    Is(false,"hello","words are a message");
    Is(false,"hello Maya","words that are not the placeholder are a message");
    Is(true,"","nothing is empty");
    Is(true," \u00A0\r\n","spacing is empty");
    Is(true,"\uFEFF\n","a zero-width mark is empty");
    Is(true,"\u200B\uFFFC","a zero-width space and an object are empty");
    Is(true,"Message @Maya","the placeholder is empty");
    Is(true,"message @maya\uFEFF","the placeholder with a zero-width mark is empty");
    Is(true,"Conversar com Maya","the Portuguese placeholder is empty");
    return failures;
  }
}`);
  const exe=path.join(dir,'check.exe');
  execFileSync(csc,['/nologo','/target:exe','/out:'+exe,path.join(__dirname,'../desktop/ComposerText.cs'),path.join(dir,'Check.cs')],{stdio:'inherit'});
  execFileSync(exe,{stdio:'inherit'});
  console.log('PASS an emoji or punctuation is a Discord message, and an empty message box is still seen as empty.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
