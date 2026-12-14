'use strict';
const assert=require('node:assert/strict');
const {isVersionQuestion,versionAnswer}=require('../ui/version-answer.js');

for(const phrase of ['Which version are you?','What version are you running?','Sophie, which version is she?','which version she is?','what is your app version?','tell me the version number'])assert.equal(isVersionQuestion(phrase),true,phrase);
for(const phrase of ['What version is this song?','Which version should I install?'])assert.equal(isVersionQuestion(phrase),false,phrase);
assert.equal(versionAnswer('Sophie','0.44.16'),"I'm Sophie, running Moon version 0.44.16.");
assert.match(versionAnswer('Sophie',''),/can't read the installed Moon version/);
console.log('Verified installed-version questions use Moon’s native package version and do not confuse unrelated version questions.');
