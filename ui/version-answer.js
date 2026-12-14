'use strict';

function isVersionQuestion(text){
  return /^(?:(?:sophie|sophia|moon)[, ]+)?(?:what(?:'s| is) (?:your|the installed|the current|this app's?) (?:app )?version|which version (?:are|is) (?:you|she|sophie|sophia|moon)(?: running| using)?|what version (?:are|is) (?:you|she|sophie|sophia|moon)(?: running| using)?|(?:what|which) version (?:you|she|sophie|sophia|moon) (?:are|is)(?: running| using)?|which version is this|what version is (?:sophie|sophia|moon)|tell me (?:your|the) (?:app )?version(?: number)?|version number)\??$/i.test(String(text||'').trim());
}
function versionAnswer(name,version){
  const assistant=String(name||'Sophie').trim()||'Sophie';
  const installed=String(version||'').trim();
  return installed?`I'm ${assistant}, running Moon version ${installed}.`:`I'm ${assistant}, but I can't read the installed Moon version right now.`;
}

if(typeof module!=='undefined'&&module.exports)module.exports={isVersionQuestion,versionAnswer};
