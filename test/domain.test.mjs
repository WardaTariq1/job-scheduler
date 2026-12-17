import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
delete process.env.APP_API_KEY;
test('domain workflow',async()=>{const app=createApp(':memory:');const call=(path,body={},method='POST')=>app.dispatch(method,'/api/'+path,body);try{
const j=await call('schedule',{name:'Sum',kind:'sum',payload:{values:[2,3]},delaySeconds:0});assert.equal((await call('tick',{limit:2}))[0].output.total,5);assert.equal((await call('jobs',{},'GET'))[0].status,'completed');assert.equal((await call('tick',{limit:2})).length,0);
}finally{app.close();}});
test('health, operation catalogue and HTTP validation',async()=>{const a=createApp(':memory:');await new Promise(r=>a.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+a.server.address().port;try{assert.equal((await fetch(base+'/health').then(r=>r.json())).ok,true);assert.ok(Array.isArray(await fetch(base+'/api/operations').then(r=>r.json())));assert.equal((await fetch(base+'/api/missing')).status,404);assert.equal((await fetch(base+'/')).status,200);}finally{a.close();}});
