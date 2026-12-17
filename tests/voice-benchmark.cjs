'use strict';
const assert=require('node:assert/strict');
const bench=require('../voice/benchmark.cjs');
assert.deepEqual(bench.normalized('Play the music Jane!'),['play','the','music','jane']);
assert.equal(bench.editDistance('can you open Discord','can you open the school'),2);
const score=bench.summarize([
  {expected:'open Discord',text:'Open Discord!',elapsedMs:100},
  {expected:'play the music Jane',text:'music Jane',elapsedMs:200}
]);
assert.equal(score.exact,1);
assert.equal(score.words,6);
assert.equal(score.wer,2/6);
assert.equal(score.medianMs,100);
console.log('PASS local speech benchmark scoring and normalization.');
