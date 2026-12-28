'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {tracks,mod,curve,pickups,onShortcut,shortcuts}=require('./public/tracks');
const colors=['#ffad32','#70baff','#ff6d76','#83e2a9','#c5a3ff','#ffe66d','#fd99dc','#e7f4ff'],bots=['Pelican Pete','Captain Coral','Mango Max','Reef Rider','Tiki Tess','Marina Moe','Sunset Sam'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),num=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
const game={phase:'lobby',track:'islamorada',laps:2,bots:3,skill:'normal',pace:1,racers:[],host:null,countdown:0,elapsed:0,raceId:0,finishDeadline:null};
const humans=new Map();let serial=0;
function connected(p){return Date.now()-p.last<6500}
function activeHumans(){return [...humans.values()].filter(p=>connected(p))}
function hostCheck(){if(!humans.has(game.host)||!connected(humans.get(game.host)))game.host=activeHumans()[0]?.id||null}
function track(){return tracks.find(t=>t.id===game.track)||tracks[0]}
function settings(d={}){return {assist:clamp(num(d.assist,.25),0,1),auto:d.auto!==false}}
function cleanInput(d={}){return {steer:clamp(num(d.steer,0),-1,1),throttle:clamp(num(d.throttle,0),0,1),item:!!d.item,assist:clamp(num(d.assist,.25),0,1),paused:!!d.paused}}
function newRacer(p,i,bot=false){return {id:p.id,name:p.name,color:colors[i],bot,z:-i*12,x:i%2===0?-.44:.44,speed:0,steer:0,item:null,boost:0,slow:0,shield:0,jump:0,finish:null,hits:0,used:0,notice:'',noticeTime:0,lastItem:false,lastPickup:-1,botLane:(i%3-1)*.52,botSeed:i}}
function snapshot(p){hostCheck();return {me:p?.id||null,host:game.host,phase:game.phase,track:game.track,laps:game.laps,bots:game.bots,skill:game.skill,pace:game.pace,countdown:game.countdown,elapsed:game.elapsed,raceId:game.raceId,humans:[...humans.values()].map(h=>({id:h.id,name:h.name,connected:connected(h)})),racers:game.racers.map(({id,name,color,bot,z,x,speed,steer,item,boost,slow,shield,jump,finish,hits,used,notice,noticeTime})=>({id,name,color,bot,z,x,speed,steer,item,boost,slow,shield,jump,finish,hits,used,notice,noticeTime}))}}
function begin(){const people=activeHumans();if(!people.length)throw Error('Join the lobby first.');game.raceId++;game.racers=people.map((p,i)=>newRacer(p,i));for(let i=0;i<Math.min(game.bots,8-people.length);i++)game.racers.push(newRacer({id:'bot'+i,name:bots[i]},game.racers.length,true));game.phase='countdown';game.countdown=3.5;game.elapsed=0;game.finishDeadline=null}
function lobby(){game.phase='lobby';game.racers=[];game.countdown=0;game.elapsed=0;game.finishDeadline=null;for(const p of humans.values())p.input=cleanInput()}
function useItem(r){if(!r.item)return;let item=r.item;r.item=null;r.used++;if(item==='Turbo'){r.boost=2.8;r.notice='TURBO!'}else if(item==='Shield'){r.shield=7;r.notice='BUBBLE SHIELD'}else{let ahead=game.racers.filter(o=>o!==r&&o.finish===null&&o.z>r.z&&o.z-r.z<260).sort((a,b)=>a.z-b.z)[0];if(ahead&&!ahead.shield){ahead.slow=2;ahead.notice='SEA SPLASH!';ahead.noticeTime=2;r.notice='SPLASH HIT!'}else{r.boost=1.2;r.notice='SEA BREEZE!'}}r.noticeTime=2}
function tick(dt){const now=Date.now();for(const [id,p] of humans){if(now-p.last>90000&&game.phase==='lobby')humans.delete(id)}hostCheck();if(game.phase==='lobby')return;if(!activeHumans().length&&[...humans.values()].every(p=>now-p.last>30000)){lobby();return}
 if(game.phase==='countdown'){game.countdown-=dt;if(game.countdown<=0){game.countdown=0;game.phase='racing'}return}if(game.phase!=='racing')return;game.elapsed+=dt;
 const t=track(),total=t.length*game.laps;
 for(const r of game.racers){if(r.finish!==null)continue;const p=humans.get(r.id);let input=p&&connected(p)?p.input:cleanInput({paused:true});if(r.bot){const difficulty=game.skill==='easy'?.77:game.skill==='hard'?1.03:.92;const route=shortcuts(t,r.z);const lane=game.skill==='hard'&&route?route.side*1.12:r.botLane+Math.sin(r.z/420+r.botSeed*2)*.23;input={steer:clamp((lane-r.x)*1.7+clamp(curve(t,r.z)*145,-.4,.4),-1,1),throttle:difficulty,assist:.35,item:r.item!==null&&(r.botSeed+Math.floor(game.elapsed))%3===0,paused:false}}
 const old=r.z;let itemPressed=!!input.item;if(itemPressed&&!r.lastItem)useItem(r);r.lastItem=itemPressed;
 r.boost=Math.max(0,r.boost-dt);r.slow=Math.max(0,r.slow-dt);r.shield=Math.max(0,r.shield-dt);r.jump=Math.max(0,r.jump-dt);r.noticeTime=Math.max(0,r.noticeTime-dt);
 let throttle=input.paused?0:input.throttle,scale=game.pace*t.pace,shortcut=onShortcut(t,r.z,r.x),off=Math.abs(r.x)>1.03&&!shortcut,boost=r.boost>0?1.27:1,slow=r.slow>0?.6:1;
 let max=108*scale*throttle*boost*slow*(off?.52:1)*(shortcut?1.15:1);r.speed+=(max-r.speed)*(1-Math.exp(-dt*(throttle>0?1.5:2.8)));let v=r.speed/(108*scale);
 let steer=input.paused?0:input.steer;const drift=clamp(curve(t,r.z)*220,-.6,.6)*(1-input.assist);let correction=input.assist*.7*(Math.abs(r.x)>.55&&!shortcut&&Math.abs(steer)<.45?-r.x:0);r.steer=steer;
 r.x=clamp(r.x+(steer*1.25-drift*v+correction)*dt*Math.min(1,v*2),-1.48,1.48);r.z+=r.speed*dt*(shortcut?1.12:1);if(shortcut&&r.noticeTime<.3){r.notice="DOCK SHORTCUT!";r.noticeTime=.7}
 if(r.z>=0){const from=Math.max(0,Math.floor(old/t.length)),to=Math.floor(r.z/t.length);for(let lap=from;lap<=to;lap++){for(const [i,pick] of pickups(t).entries()){const at=lap*t.length+pick.z;if(old<at&&r.z>=at&&Math.min(...pick.lanes.map(x=>Math.abs(x-r.x)))<.24){let idx=lap*100+i;if(idx===r.lastPickup)continue;r.lastPickup=idx;if(pick.kind==='ramp'){r.boost=1.35;r.jump=.85;r.notice='RAMP BOOST!';r.noticeTime=1.8}else if(!r.item){r.item=['Turbo','Shield','Splash'][(i+r.botSeed+lap)%3];r.hits++;r.notice=r.item+' collected';r.noticeTime=1.8}}}}}
 if(r.z>=total){r.z=total;r.finish=game.elapsed;r.speed=0;r.notice='FINISHED!';r.noticeTime=8;if(!r.bot&&game.finishDeadline===null)game.finishDeadline=game.elapsed+70}
 }
 if(game.racers.every(r=>r.finish!==null)||game.elapsed>600||(game.finishDeadline!==null&&game.elapsed>game.finishDeadline)){game.phase='results'}
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
async function body(req){let chunks=[],n=0;for await(const chunk of req){n+=chunk.length;if(n>16384)throw Error('Request too large');chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString()||'{}')}
const files={'/':['index.html','text/html; charset=utf-8'],'/game.js':['game.js','application/javascript'],'/tracks.js':['tracks.js','application/javascript'],'/styles.css':['styles.css','text/css']};
const server=http.createServer(async(req,res)=>{let url=new URL(req.url,'http://localhost');try{
 if(url.pathname==='/health')return json(res,200,{ok:true});
 if(req.method==='GET'&&files[url.pathname]){let [f,mime]=files[url.pathname];res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return fs.createReadStream(path.join(__dirname,'public',f)).pipe(res)}
 if(req.method==='GET'&&url.pathname==='/api/state')return json(res,200,snapshot(null));
 if(req.method!=='POST'||!url.pathname.startsWith('/api/'))return json(res,404,{error:'Not found'});
 let d=await body(req),p=[...humans.values()].find(p=>p.token===d.token);
 if(url.pathname==='/api/join'){if(p){p.last=Date.now();return json(res,200,{token:p.token,state:snapshot(p)})}if(game.phase!=='lobby')throw Error('Race in progress. Wait for the next lobby.');let name=String(d.name||'').trim().replace(/\s+/g,' ').slice(0,24);if(!name)throw Error('Enter a racer name.');for(const [id,h] of humans){if(!connected(h)&&Date.now()-h.last>15000)humans.delete(id)}if([...humans.values()].some(h=>h.name.toLowerCase()===name.toLowerCase()))throw Error('That name is already in use.');if(humans.size>=8)throw Error('The eight racer slots are full.');p={id:'human'+(++serial),name,token:crypto.randomBytes(24).toString('hex'),last:Date.now(),input:cleanInput()};humans.set(p.id,p);hostCheck();return json(res,200,{token:p.token,state:snapshot(p)})}
 if(!p)return json(res,401,{error:'Your session expired. Please rejoin.'});p.last=Date.now();hostCheck();
 if(url.pathname==='/api/poll'){p.input=cleanInput(d.input);return json(res,200,snapshot(p))}
 if(url.pathname==='/api/leave'){humans.delete(p.id);hostCheck();if(!humans.size)lobby();return json(res,200,{ok:true})}
 if(p.id!==game.host)return json(res,403,{error:'Only the lobby host can do that.'});
 if(url.pathname==='/api/config'){if(game.phase!=='lobby')throw Error('Return to the lobby before changing the course.');if(tracks.some(t=>t.id===d.track))game.track=d.track;game.laps=clamp(Math.round(num(d.laps,2)),1,3);game.bots=clamp(Math.round(num(d.bots,3)),0,7);game.skill=['easy','normal','hard'].includes(d.skill)?d.skill:'normal';game.pace=clamp(num(d.pace,1),.55,1.25)}
 else if(url.pathname==='/api/start'){if(game.phase!=='lobby')throw Error('A race is already in progress.');begin()}
 else if(url.pathname==='/api/lobby')lobby();else throw Error('Unknown action');
 return json(res,200,snapshot(p))
 }catch(e){return json(res,400,{error:e.message||'Request failed'})}});
let interval;
function start(port=process.env.PORT||3000){interval=setInterval(()=>tick(.05),50);server.on('close',()=>clearInterval(interval));return server.listen(port,()=>console.log('Margus Keys Racing listening on '+server.address().port))}
if(require.main===module)start();
module.exports={start,tick,game,humans,server};
