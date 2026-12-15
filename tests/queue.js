const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync('assets/' + name + '.js','utf8');
const runtime = read('runtime').split('appearance();show(sessions.find')[0];
const noop = () => {};
const timers = [];
const cur = {uid:'a',messages:[]};
const ctx = vm.createContext({
  $:()=>({}), modal:{close:noop}, sheet:{}, state:{}, document:{addEventListener:noop},
  localStorage:{engineering:'1'}, settings:{}, input:{}, sessions:[cur], cur,
  online:true, busy:false, pending:[], setTimeout:fn=>timers.push(fn),setInterval:noop,
  notice:noop, save:noop, sizeInput:noop, update:noop, request:noop, transmit:noop, draw:noop, scroll:noop
});
const run = src => vm.runInContext(src,ctx);
run(read('access')+'\n'+runtime);
assert.equal(run('takeAccess().dual && takeAccess().auto'),true);
const msg = packet=>ctx.receive({uid:'a',...packet});
const send = qid=>ctx.dispatchMessage({qid,text:'hello'});
send('first');
msg({t:'started',qid:'first',runId:'r1',text:'hello'});
assert.equal(ctx.busy,true);
msg({t:'end',qid:'first',runId:'r1'});
assert.equal(ctx.busy,false); // No final status snapshot
send('second');
msg({t:'runs',runs:{a:{qid:'second',runId:'r2'}},queues:{}});
msg({t:'end',qid:'first',runId:'r1'});
assert.equal(ctx.busy,true); // Late completion cannot clear the next turn
msg({t:'runs',runs:{},queues:{}});
assert.equal(ctx.busy,false);
send('no-ack');
timers.forEach(fn=>fn());
assert.equal(ctx.busy,false);
assert.equal(cur.draft,'hello');
send('rejected');
msg({t:'rejected',qid:'rejected',text:'full'});
assert.equal(ctx.busy,false);
assert.equal(cur.draft,'hello\nhello');
console.log('PASS missing status, late end, reconnect, draft recovery, engineering defaults');
