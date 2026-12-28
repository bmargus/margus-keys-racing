'use strict';
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
const {tracks,mod,center,slope,pickups}=Tracks;
const canvas=$('canvas'),c=canvas.getContext('2d'),W=1280,H=720,hor=223,road=38;
let token=null;try{token=sessionStorage.getItem('mkr-session')}catch(e){}
let state=null,pollBusy=false,actionBusy=false,connected=false,lastResponse=0,pad=null,padIndex=null,padSig='',previousPad='',raw=0,filtered=0,rest=0,paused=false,mouse=0,mouseDown=false,mouseItem=false,keyboard=new Set(),last=performance.now(),time=0,visuals=new Map(),raceKey=-1,localName='Guest',uiKey='',lastThrottle=0,controlsOpen=true;
const cfg={source:'controller',auto:true,autoItem:true,gain:100,dead:10,smooth:200,assist:35,axis:'0',throttle:'0',itemBtn:'1',invert:false};
const configIds=Object.keys(cfg),hostIds=['track','laps','bots','skill','pace'];
function my(){return state?.racers?.find(r=>r.id===state.me)}
function player(){return state?.humans?.find(p=>p.id===state.me)}
function getTrack(){return tracks.find(t=>t.id===state?.track)||tracks[0]}
function opts(){let s={};for(const id of configIds)s[id]=$(id).type==='checkbox'?$(id).checked:$(id).type==='range'?Number($(id).value):$(id).value;return s}
function labels(){const s=opts();$('gainOut').value=s.gain+'%';$('deadOut').value=s.dead+'%';$('smoothOut').value=s.smooth+' ms';$('assistOut').value=s.assist+'%';$('throttle').disabled=s.auto;$('itemBtn').disabled=s.autoItem;$('pause').textContent=paused?'Resume my kart':'Pause my kart'}
function saveProfile(){try{localStorage.setItem('mkr-profile-'+localName,JSON.stringify(opts()))}catch(e){}}
function loadProfile(){let s=cfg;try{s={...cfg,...JSON.parse(localStorage.getItem('mkr-profile-'+localName)||'{}')}}catch(e){}for(const id of configIds){if($(id).type==='checkbox')$(id).checked=s[id];else $(id).value=s[id]}filtered=rest=0;labels()}
for(const id of configIds)$(id).addEventListener('input',()=>{if(['source','axis'].includes(id)){filtered=rest=0;keyboard.clear()}labels();saveProfile()});
$('reset').onclick=()=>{for(const id of configIds){if($(id).type==='checkbox')$(id).checked=cfg[id];else $(id).value=cfg[id]}filtered=rest=0;labels();saveProfile()};
$('center').onclick=()=>{rest=pad?.axes[Number($('axis').value)]||0;filtered=0};
$('pause').onclick=()=>{paused=!paused;keyboard.clear();labels()};
$('settingsToggle').onclick=()=>{controlsOpen=!controlsOpen;$('controlPanel').hidden=!controlsOpen};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.view').requestFullscreen()}catch(e){}};
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(/INPUT|SELECT|BUTTON|TEXTAREA/.test(document.activeElement?.tagName))return;if(['arrowleft','arrowright','arrowup','a','d','w',' ','b','escape'].includes(k)){keyboard.add(k);if($('source').value==='keyboard')e.preventDefault();if(k==='escape'&&!e.repeat){paused=!paused;labels()}}});
window.addEventListener('keyup',e=>keyboard.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keyboard.clear();mouseDown=false;mouseItem=false});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state?.phase==='racing'){paused=true;labels()}});
canvas.addEventListener('pointermove',e=>{let r=canvas.getBoundingClientRect();mouse=clamp((e.clientX-r.left-r.width/2)/(r.width*.30),-1,1)});
canvas.addEventListener('pointerleave',()=>{mouse=0;mouseDown=false;mouseItem=false});canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('pointerdown',e=>{if(e.button===2)mouseItem=true;else mouseDown=true;document.activeElement?.blur()});window.addEventListener('pointerup',e=>{if(e.button===2)mouseItem=false;else mouseDown=false});
function pads(){let list=[];try{list=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected)}catch(e){}const sig=list.map(p=>p.id+':'+p.index).join('|');if(sig!==padSig){padSig=sig;$('padSelect').replaceChildren(...list.map(p=>new Option(p.id,p.index)));$('padSelectRow').hidden=list.length<2}
 pad=list.find(p=>p.index===padIndex)||list[0]||null;padIndex=pad?.index??null;if(pad)$('padSelect').value=padIndex;
 const key=pad?pad.id+':'+pad.index:'';if(key!==previousPad){rest=filtered=0;previousPad=key}
 $('padDot').classList.toggle('ok',!!pad);$('padText').textContent=pad?pad.id:'Waiting for controller · press a button';
}
$('padSelect').onchange=()=>{padIndex=Number($('padSelect').value);rest=filtered=0};
function meter(id,v){$(id).style.left=(50+Math.min(v,0)*50)+'%';$(id).style.width=(Math.abs(v)*50)+'%'}
let command={steer:0,throttle:0,item:false,assist:.35,paused:true};
function input(dt){const s=opts();let keyboardMode=s.source==='keyboard',mouseMode=s.source==='mouse',device=s.source==='controller';let v=keyboardMode?Number(keyboard.has('arrowright')||keyboard.has('d'))-Number(keyboard.has('arrowleft')||keyboard.has('a')):mouseMode?mouse:((pad?.axes[Number(s.axis)]||0)-rest)*(s.invert?-1:1);raw=clamp(v,-1,1);let d=s.dead/100,target=clamp(Math.sign(raw)*Math.max(0,Math.abs(raw)-d)/(1-d)*s.gain/100,-1,1);filtered=s.smooth?mix(filtered,target,1-Math.exp(-dt/(s.smooth/1000))):target;meter('raw',raw);meter('filtered',filtered);
 const throttle=s.auto?1:keyboardMode?Number(keyboard.has('arrowup')||keyboard.has('w')):mouseMode?Number(mouseDown):Number(!!pad?.buttons[Number(s.throttle)]?.pressed);
 const item=s.autoItem?!!my()?.item:keyboardMode?keyboard.has(' '):mouseMode?mouseItem:!!pad?.buttons[Number(s.itemBtn)]?.pressed;
 command={steer:filtered,throttle,item,assist:s.assist/100,paused:paused||document.hidden||(device&&!pad)};
}
function showError(text){$('joinError').textContent=text;$('lobbyError').textContent=text}
async function request(endpoint,d){const r=await fetch('/api/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});const data=await r.json();if(!r.ok){let err=new Error(data.error||'Network error');err.status=r.status;throw err}return data}
function session(t){token=t;try{t?sessionStorage.setItem('mkr-session',t):sessionStorage.removeItem('mkr-session')}catch(e){}}
function ingest(s){state=s;connected=true;lastResponse=performance.now();if(s.raceId!==raceKey){raceKey=s.raceId;visuals.clear();paused=false;filtered=0;labels()}const name=player()?.name;if(name&&name!==localName){localName=name;loadProfile()}
 if(s.phase==='lobby')paused=false;
 renderUI()}
async function join(name){if(actionBusy)return;actionBusy=true;showError('');try{let r=await request('join',{name,token});session(r.token);ingest(r.state)}catch(e){showError(e.message)}finally{actionBusy=false}}
for(const b of document.querySelectorAll('[data-name]'))b.onclick=()=>join(b.dataset.name);
$('guestForm').onsubmit=e=>{e.preventDefault();join($('guest').value)};
async function action(endpoint,extra={}){if(!token||actionBusy)return;actionBusy=true;showError('');try{const s=await request(endpoint,{token,...extra});if(endpoint==='leave'){session(null);state=null;uiKey='';renderUI()}else{ingest(s);if(endpoint==='start')document.activeElement?.blur()}}catch(e){showError(e.message)}finally{actionBusy=false}}
$('start').onclick=()=>action('start');$('leave').onclick=()=>action('leave');$('again').onclick=()=>action('lobby');
for(const id of hostIds)$(id).addEventListener('change',()=>{let a={};for(const k of hostIds)a[k]=$(k).value;action('config',a)});
async function poll(){if(pollBusy||actionBusy)return;pollBusy=true;try{let s;if(token)s=await request('poll',{token,input:command});else{s=await fetch('/api/state',{cache:'no-store'}).then(r=>r.json())}ingest(s)}catch(e){connected=false;if(e.status===401){session(null);state=null;uiKey='';renderUI();showError('Session expired. Please rejoin.')}}finally{pollBusy=false}}
setInterval(poll,90);
function element(tag,cls,value){let e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e}
function ordering(){return [...(state?.racers||[])].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.z-a.z)}
function renderUI(){let s=state,t=getTrack(),p=player(),host=!!p&&s.host===s.me,phase=s?.phase||'lobby',racing=!!p&&['countdown','racing'].includes(phase),r=my();
 $('net').textContent=connected?'Online lobby':'Reconnecting…';$('courseName').textContent=t.name;$('courseDesc').textContent=t.subtitle;$('landmarkList').textContent=t.landmarks.map(l=>l[2]).join(' · ');
 $('overlay').hidden=racing;$('joinPanel').hidden=!!p;$('lobbyPanel').hidden=!p||phase!=='lobby';$('resultPanel').hidden=!p||phase!=='results';$('raceHUD').hidden=!racing;$('countdown').hidden=!racing||phase!=='countdown';if(phase==='countdown')$('countdown').textContent=Math.max(1,Math.ceil(s.countdown));
 $('hostPanel').hidden=racing;$('start').disabled=!host||!p;$('again').disabled=!host;$('hostNote').textContent=host?'You are the host. Computer racers fill open spots (maximum eight).':'The first racer hosts the lobby. All players open the same link.';
 for(const id of hostIds){$(id).disabled=!host||phase!=='lobby';if(s&&document.activeElement!==$(id))$(id).value=String(s[id])}
 if(p&&phase==='lobby'){const key=JSON.stringify([p.name,s.host,s.humans,s.bots]);if(key!==uiKey){uiKey=key;$('welcome').textContent='Welcome, '+p.name;$('lobbyMsg').textContent=host?'Choose a course. Friends can join from their own computers.':'Waiting for the host to start the race.';let root=$('lobbyRacers');root.replaceChildren();for(const h of s.humans){let d=element('div','chip',h.name+' ');d.append(element('small','',h.id===s.host?'HOST':h.connected?'READY':'AWAY'));root.append(d)}let n=Math.min(s.bots,8-s.humans.filter(h=>h.connected).length);if(n>0)root.append(element('div','chip',n+' computer racer'+(n===1?'':'s')))}}
 if(racing&&r){let order=ordering();$('position').textContent=(order.findIndex(a=>a.id===r.id)+1)+'/'+order.length;$('lap').textContent='LAP '+Math.min(s.laps,Math.max(1,Math.floor(r.z/t.length)+1))+' / '+s.laps;$('speed').textContent=Math.round(r.speed*.62);$('item').textContent=r.item?r.item+' '+(opts().autoItem?'(auto)':'ready'):'No power-up';$('item').classList.toggle('held',!!r.item);$('trackTitle').textContent=t.name;$('notice').textContent=paused?'KART PAUSED':opts().source==='controller'&&!pad?'CONNECT CONTROLLER':r.finish!==null?'FINISHED — waiting for racers':r.noticeTime>0?r.notice:''}
 if(p&&phase==='results'){const key='results'+s.raceId;if(uiKey!==key){uiKey=key;let list=$('resultsList');list.replaceChildren();const order=ordering();$('resultTitle').textContent=order[0]?.id===s.me?'You win, '+p.name+'!': 'Race complete!';for(const [i,r] of order.entries()){let row=element('div','resultrow');row.append(element('b','',String(i+1)),element('strong','',r.name+(r.bot?' · CPU':'')),element('span','',r.finish===null?'DNF':r.finish.toFixed(1)+' s'));list.append(row)}$('resultMsg').textContent=host?'Ready for another race?':'Waiting for the host to return to the lobby.'}}
 if(!p&&phase!=='lobby')$('joinError').textContent='Race underway. You can join when the next lobby opens.'
}
function poly(points,fill,stroke,line=1){c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}}
function ellipse(x,y,rx,ry,fill){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill()}
function rect(x,y,w,h,fill){if(w<=0||h<=0)return;c.fillStyle=fill;c.fillRect(x,y,w,h)}
function text(x,y,txt,size,color='#fff',align='center',weight=800){c.font=weight+' '+size+'px -apple-system,BlinkMacSystemFont,Arial,sans-serif';c.textAlign=align;c.fillStyle=color;c.fillText(txt,x,y)}
function gradient(x,y,x2,y2,stops){let g=c.createLinearGradient(x,y,x2,y2);for(const [v,s] of stops)g.addColorStop(v,s);return g}
function palm(x,y,s,flip=1){c.save();c.translate(x,y);c.scale(s*flip,s);poly([[-2,0],[3,0],[12,-42],[7,-57],[3,-55],[5,-41]],'#8e6c48','#624d34');for(let i=0;i<6;i++){let a=-Math.PI+i*Math.PI/5;c.save();c.translate(6,-55);c.rotate(a);poly([[0,0],[13,-5],[31,0],[38,7],[19,4],[7,3]],i%2?'#287c58':'#46a75b');c.restore()}ellipse(6,-54,5,4,'#a07a47');c.restore()}
function lighthouse(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,2,24,5,'#fff6d6');c.strokeStyle='#ebede4';c.lineWidth=2.5;for(const xx of [-19,19]){c.beginPath();c.moveTo(xx,0);c.lineTo(xx*.37,-87);c.stroke();for(let i=0;i<4;i++){let a=-i*20,b=a-20,xx1=xx*(1+i*-.15),xx2=xx*(1+(i+1)*-.15);c.beginPath();c.moveTo(xx1,a);c.lineTo(-xx2,b);c.stroke()}}rect(-9,-98,18,98,'#edf0e8');rect(-14,-103,28,8,'#3d4b50');rect(-10,-119,20,16,'#f6efca');rect(-13,-121,26,3,'#263a44');poly([[-15,-121],[0,-131],[15,-121]],'#243742');c.restore()}
function building(obj,x,y,s){const kind=obj[3],name=obj[2];c.save();c.translate(x,y);c.scale(s,s);
 if(kind==='lighthouse'){lighthouse(0,0,1.4);label(name,0,-192,1);c.restore();return}
 if(kind==='island'){ellipse(0,0,82,15,'#dcc79c');for(let i=0;i<5;i++)palm(-56+i*27,-6,1.1,i%2?1:-1)}
 else if(kind==='dolphin'||kind==='tarpon'){ellipse(0,0,72,9,'#caefed');for(let i=0;i<2;i++){let a=-20+i*42;poly([[a-18,-9],[a-5,-29],[a+14,-33],[a+28,-19],[a+9,-23],[a-3,-12],[a-11,-3]],'#507f95');poly([[a+3,-27],[a+1,-40],[a+12,-31]],'#507f95')}}
 else if(kind==='bridge'){rect(-80,-14,160,14,'#9cbacc');for(let i=-75;i<80;i+=30)rect(i,-28,5,28,'#faf5d9');rect(-78,-29,156,5,'#faf5d9')}
 else {let palette=kind==='resort'?['#e8e5d6','#cdbf9f','#537d75']:kind==='park'?['#f6e6ac','#e4bf70','#2b9f9d']:kind==='marina'?['#d2d8d0','#98bec0','#3c798a']:['#fff2c5','#e9a771','#3c9e9f'];const ww=kind==='resort'?150:124,hh=kind==='resort'?73:45;
 ellipse(0,5,ww*.69,12,'#143b3c70');rect(-ww*.5,-hh,ww,hh,palette[0]);poly([[ww*.5,-hh],[ww*.66,-hh-12],[ww*.66,-12],[ww*.5,0]],palette[1]);poly([[-ww*.56,-hh],[0,-hh-28],[ww*.59,-hh],[ww*.23,-hh+5]],palette[2]);poly([[0,-hh-28],[ww*.66,-hh-12],[ww*.59,-hh]],'#1b6572');
 const count=kind==='resort'?5:3;for(let i=0;i<count;i++){let xx=-ww*.4+i*(ww*.8/count);rect(xx,-hh+9,ww*.14,kind==='resort'?21:17,'#285568');rect(xx+2,-hh+11,ww*.11,5,'#84d3d5')};rect(-9,-23,18,23,'#4a6d6b');rect(-ww*.52,-6,ww*1.05,6,'#aa845b');if(kind==='marina'){rect(-ww*.68,0,ww*1.35,10,'#a98357');for(let i=0;i<4;i++)rect(-ww*.62+i*ww*.4,-15,4,26,'#9b7953');poly([[-50,5],[42,5],[56,-7],[-28,-7]],'#f3f6dc','#456c75');rect(-14,-15,23,9,'#386675')}
 if(kind==='park'){ellipse(0,1,ww*.32,9,'#21b5c5');ellipse(0,0,ww*.25,5,'#85f0dc')}
 palm(-ww*.64,1,.95,-1);palm(ww*.65,0,1.06,1);
 }
 label(name,0,kind==='resort'?-123:kind==='island'?-85:-95,1);c.restore()
}
function label(name,x,y,s){const font=clamp(13,11,18);c.font='800 '+font+'px sans-serif';let width=c.measureText(name).width+18;rect(x-width/2,y-16,width,23,'#163b3e');rect(x-width/2,y+5,width,2,'#d9ff75');text(x,y,name,font,'#fff8dc')}
function pickup(x,y,s,kind){c.save();c.translate(x,y);c.scale(s,s);if(kind==='ramp'){poly([[-20,0],[20,0],[17,-8],[-17,-8]],'#ffce61','#805b31');poly([[-11,-2],[0,-8],[11,-2],[0,-4]],'#fff');}else{ellipse(0,6,15,4,'#09344485');c.translate(0,-15+Math.sin(time*4)*2);poly([[0,-15],[13,0],[0,14],[-13,0]],'#fff6a2','#624f21',1.6);poly([[0,-15],[13,0],[0,3]],'#ffb438');poly([[0,-15],[-13,0],[0,3]],'#f4e1bb');text(0,4,'✦',11,'#855713')}c.restore()}
function kart(x,y,s,color,steer=0,boost=false,shield=false,driver=''){c.save();c.translate(x,y);c.scale(s,s);c.rotate(-steer*.07);ellipse(0,8,42,12,'#10283191');if(boost){poly([[-19,4],[-12,34],[0,16],[12,34],[19,4]],'#ffdf64');poly([[-12,4],[-7,23],[0,12],[7,23],[12,4]],'#ff6b30')}
 for(let side of [-1,1]){ellipse(side*33,-2,11,16,'#14212d');ellipse(side*33,-2,5,10,'#697b83');ellipse(side*26,-39,9,13,'#172b38')}
 poly([[-33,2],[-30,-29],[-18,-46],[18,-46],[30,-29],[33,2],[20,13],[-20,13]],color,'#152f3c',2);poly([[-29,-5],[-17,-37],[0,-47],[17,-37],[29,-5]],'#ffffff22');rect(-20,-21,40,11,'#203d51');ellipse(0,-31,15,14,'#334f65');ellipse(0,-42,13,12,driver==='Quinn'?'#ffe28b':driver==='Jarrett'?'#9cdbff':'#f8f1db');rect(-12,-45,24,7,'#21384b');rect(-29,1,58,8,'#172e3c');rect(-19,3,11,4,'#f86a53');rect(8,3,11,4,'#f86a53');if(shield){c.lineWidth=2.5;c.strokeStyle='#aaffed';c.beginPath();c.ellipse(0,-20,44,50,0,0,Math.PI*2);c.stroke()}c.restore()}
function sky(t,camz){rect(0,0,W,hor+4,gradient(0,0,0,hor,[[0,'#2176b2'],[.65,'#7cd5e2'],[1,'#e4f3dd']]));ellipse(1075,94,45,45,'#fff1b8');for(let i=0;i<8;i++){let x=mod(65+i*185-camz*.043,1450)-85,y=66+27*Math.sin(i*3.1);ellipse(x,y,55,9,'#ffffff98');ellipse(x+30,y-7,28,15,'#ffffffa8');ellipse(x-20,y-3,32,12,'#ffffff96')}rect(0,hor,W,H-hor,gradient(0,hor,0,H,[[0,'#2099b2'],[.34,t.color],[1,'#087e92']]));for(let i=0;i<14;i++){let x=mod(i*149-camz*.06,1500)-100;ellipse(x,hor+1,48+Math.sin(i)*30,8+Math.sin(i*3)*4,'#357b63')}for(let i=0;i<34;i++){let y=hor+18+(i*29%470),x=mod(i*213+Math.sin(time*.7+i)*30,1380)-50;rect(x,y,15+(y-hor)*.13,1.6,'#d9ffff44')}}
function pontoon(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,4,55,5,'#daf8ee60');poly([[-46,0],[45,0],[36,11],[-45,11]],'#5d767d');rect(-40,-13,80,15,'#282f35');rect(-35,-9,70,5,'#879198');for(let i of [-28,6]){rect(i,-34,2,20,'#eef5dd');rect(i+28,-34,2,20,'#eef5dd');rect(i-3,-35,36,4,'#232f36')}rect(42,0,10,15,'#151d25');c.restore()}
function peary(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,-13,13,7,'#f5f1dc');ellipse(12,-18,7,8,'#fff9e7');poly([[7,-22],[9,-34],[14,-24],[19,-33],[19,-21]],'#fff9e7');rect(-10,-9,3,9,'#fff9e7');rect(8,-9,3,9,'#fff9e7');ellipse(18,-17,2,2,'#273b45');c.strokeStyle='#fdf5dc';c.lineWidth=4;c.beginPath();c.moveTo(-12,-15);c.quadraticCurveTo(-25,-16,-25,-25);c.stroke();c.restore()}
function scene(dt){const t=getTrack(),r=my(),live=state?.phase==='racing'||state?.phase==='countdown'||state?.phase==='results', target=r||{id:'preview',z:160+time*14,x:0,steer:0,speed:30,color:'#ffad32'};const id=target.id;let camera=visuals.get(id);if(!camera||Math.abs(camera.z-target.z)>500){camera={z:target.z,x:target.x,steer:target.steer};visuals.set(id,camera)}const m=1-Math.exp(-dt*12);camera.z=mix(camera.z,target.z,m);camera.x=mix(camera.x,target.x,m);camera.steer=mix(camera.steer,target.steer,m);
 const viewerZ=camera.z-38,camX=center(t,camera.z)+camera.x*road*.72,heading=slope(t,camera.z);
 function pp(z,lateral=0,alt=0){const d=z-viewerZ;if(d<12)return null;const k=415/d;return {x:W/2+(center(t,z)-camX-heading*(z-camera.z)+lateral)*k,y:hor+(40-alt)*k,k}}
 sky(t,viewerZ);lighthouse(1085,hor+36,.65);pontoon(1075,hor+125,.62);
 const slices=110,step=11;for(let i=slices;i>=2;i--){let z=viewerZ+i*step,z2=z+step;let a=pp(z),b=pp(z2);if(!a||!b)continue;let n=Math.floor(z/34),bridge=mod(z,t.length)>t.length*.68&&mod(z,t.length)<t.length*.82;let shore=bridge?road+8:road+36+Math.sin(z*.013)*14;
 const A=pp(z,-shore),B=pp(z,shore),A2=pp(z2,-shore),B2=pp(z2,shore);poly([[A.x,a.y],[B.x,a.y],[B2.x,b.y],[A2.x,b.y]],bridge?'#b8d4c6':n%2?'#e8d29d':'#e0c58f');
 let l=pp(z,-road),rr=pp(z,road),l2=pp(z2,-road),rr2=pp(z2,road);poly([[l.x,a.y],[rr.x,a.y],[rr2.x,b.y],[l2.x,b.y]],n%2?'#55636b':'#59676f');
 for(let side of [-1,1]){let p=pp(z,side*road),q=pp(z,side*(road+3.1)),p2=pp(z2,side*road),q2=pp(z2,side*(road+3.1));poly([[p.x,a.y],[q.x,a.y],[q2.x,b.y],[p2.x,b.y]],n%2?'#f3efdc':'#ef8560')}
 if(n%3!==1){let p=pp(z,-.65),q=pp(z,.65),p2=pp(z2,-.65),q2=pp(z2,.65);poly([[p.x,a.y],[q.x,a.y],[q2.x,b.y],[p2.x,b.y]],'#ede7b4')}
 if(bridge&&i%3===0){for(let sign of [-1,1]){let p=pp(z,sign*(road+6)),q=pp(z2,sign*(road+6));c.strokeStyle='#f2f1d9';c.lineWidth=clamp(a.k*.75,1,6);c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x,p.y-a.k*4);c.lineTo(q.x,q.y-b.k*4);c.stroke()}}
 }
 const objects=[];const base=Math.floor(viewerZ/t.length)-1;for(let lap=base;lap<=base+3;lap++){for(let obj of t.landmarks){let z=lap*t.length+obj[0];if(z>viewerZ+18&&z<viewerZ+950)objects.push({z,kind:'landmark',obj})}for(const p of pickups(t)){let z=lap*t.length+p.z;if(z>viewerZ+19&&z<viewerZ+650)for(const lane of p.lanes)objects.push({z,kind:'pickup',lane,p})}}
 for(let j=Math.ceil(viewerZ/65);j*65<viewerZ+870;j++){const z=j*65;if(z<viewerZ+20)continue;objects.push({z,kind:'palm',side:j%2?1:-1});if(j%17===0)objects.push({z:z+10,kind:'dog'})}
 for(const other of state?.racers||[]){if(other.id===id||!live)continue;let v=visuals.get(other.id);if(!v||Math.abs(v.z-other.z)>500){v={z:other.z,x:other.x};visuals.set(other.id,v)}v.z=mix(v.z,other.z,m);v.x=mix(v.x,other.x,m);if(v.z>viewerZ+19&&v.z<viewerZ+900)objects.push({z:v.z,kind:'kart',v,other})}
 objects.push({z:camera.z,kind:'me'});objects.sort((a,b)=>b.z-a.z);
 for(const o of objects){let p;
 if(o.kind==='landmark'){p=pp(o.z,o.obj[1]*(o.obj[3]==='lighthouse'?105:road+48));if(p)building(o.obj,p.x,p.y,clamp(p.k*.25,.18,1.85))}
 else if(o.kind==='palm'){p=pp(o.z,o.side*(road+17));if(p)palm(p.x,p.y,clamp(p.k*.26,.11,2.9),o.side)}
 else if(o.kind==='dog'){p=pp(o.z,road+8);if(p)peary(p.x,p.y,clamp(p.k*.38,.25,2))}
 else if(o.kind==='pickup'){p=pp(o.z,o.lane*road);if(p)pickup(p.x,p.y,clamp(p.k*.18,.15,1.6),o.p.kind)}
 else if(o.kind==='kart'){p=pp(o.z,o.v.x*road);if(p){const k=clamp(p.k*.15,.15,1.5);kart(p.x,p.y-Math.sin(Math.PI*(o.other.jump||0)/.85)*35*k,k,o.other.color,o.other.steer,o.other.boost>0,o.other.shield>0,o.other.name);if(k>.26)text(p.x,p.y-61*k,o.other.name,clamp(k*13,11,19),'#fff')}}
 else {p=pp(camera.z,camera.x*road);if(p)kart(p.x,p.y-Math.sin(Math.PI*(target.jump||0)/.85)*58,1.45,target.color,camera.steer,target.boost>0,target.shield>0,target.name)}
 }
 if(r&&live){let total=t.length*state.laps;rect(W-212,H-40,190,8,'#062d3d');for(const a of state.racers){let x=W-212+clamp(a.z/total,0,1)*190;ellipse(x,H-36,a.id===r.id?5:3,a.id===r.id?5:3,a.color)}text(W-22,H-48,'RACE PROGRESS',11,'#fff','right')}
}
function frame(now){const dt=clamp((now-last)/1000,0,.06);last=now;time+=dt;pads();input(dt);scene(dt);if(performance.now()-lastResponse>2500&&connected){connected=false;$('net').textContent='Reconnecting…'}requestAnimationFrame(frame)}
loadProfile();renderUI();poll();requestAnimationFrame(frame);
