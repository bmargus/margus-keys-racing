'use strict';
const assert=require('node:assert/strict');
const {start,server,game,tick,humans}=require('./server');
(async()=>{
 start(0);if(!server.listening)await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 async function post(ep,body){const r=await fetch(base+'/api/'+ep,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()}}
 try{
 for(const p of ['/','/game.js','/tracks.js','/styles.css','/health'])assert.equal((await fetch(base+p)).status,200);
 const a=(await post('join',{name:'Brad'})).data,b=(await post('join',{name:'Jarrett'})).data,g=(await post('join',{name:'Guest racer'})).data;
 assert(a.token&&b.token&&g.token);assert.equal(b.state.humans.length,2);assert.equal((await post('join',{name:'Brad'})).status,400);
 assert.equal((await post('config',{token:b.token,track:'tarpon'})).status,403);
 const conf=await post('config',{token:a.token,track:'tarpon',laps:1,bots:7,skill:'easy',pace:.75});assert.equal(conf.status,200);
 let st=(await post('start',{token:a.token})).data;assert.equal(st.racers.length,8);assert.equal(st.racers.filter(r=>r.bot).length,5);
 assert.equal((await post('join',{name:'Late arrival'})).status,400);
 for(let i=0;i<80;i++)tick(.05);assert.equal(game.phase,'racing');
 const r=game.racers.find(x=>x.id===a.state.me),r2=game.racers.find(x=>x.id===b.state.me);
 assert(r&&r2);await post('poll',{token:a.token,input:{steer:.5,throttle:1,assist:.4}});await post('poll',{token:b.token,input:{steer:-.5,throttle:1}});
 for(let i=0;i<20;i++)tick(.05);assert(r.x>-.44);assert(r2.x<.44);assert(r.speed>0);
 r.item='Turbo';await post('poll',{token:a.token,input:{throttle:1,item:true}});tick(.05);assert(r.boost>0&&r.item===null);
 r.z=2999;r.speed=70;tick(.05);assert(r.finish!==null);for(let o of game.racers){o.finish=2;o.speed=0}tick(.05);assert.equal(game.phase,'results');
 assert.equal((await post('lobby',{token:a.token})).status,200);assert.equal(game.phase,'lobby');
 const resumed=await post('join',{token:a.token,name:'Brad'});assert.equal(resumed.data.token,a.token);
 await post('leave',{token:a.token});assert.notEqual(game.host,a.state.me);assert(!humans.has(a.state.me));
 console.log('PASS: static serving, three human clients, unique names, host permissions, 8-racer cap, late join, countdown, independent inputs, power-ups, finish, lobby, reconnect and host transfer.');
 }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
