'use strict';
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
const {tracks,mod,center,slope,pickups,section,roadWidth,shortcuts,shortcutProgress}=Tracks;
const canvas=$('canvas'),c=canvas.getContext('2d'),W=1280,H=720,hor=223;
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
 $('net').textContent=connected?'Online lobby':'Reconnecting…';$('courseName').textContent=t.name;$('courseDesc').textContent=t.subtitle;$('legend').textContent=t.id==='tarpon'?'◆ Pickups · ▰ Jumps · Green dock shortcuts':t.id==='dolphin'?'◆ Pickups · Wide lanes · High speed':'◆ Pickups · ▰ Ramp boosts · Tight corners';$('landmarkList').textContent=t.landmarks.map(l=>l[2]).join(' · ');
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
function line(points,color,w=2){c.strokeStyle=color;c.lineWidth=w;c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke()}
function roof(x,y,w,h,color){poly([[x-w/2-7,y],[x-w*.24,y-h],[x+w*.24,y-h],[x+w/2+7,y]],color,'#334a46',.9);line([[x-w*.24,y-h],[x+w*.24,y-h]],'#ffffff46',2)}
function cabin(x,y,w,h,wall,top,trim='#f9ebcd'){rect(x-w/2,y-h,w,h,wall);poly([[x+w/2,y-h],[x+w/2+13,y-h-9],[x+w/2+13,y-8],[x+w/2,y]],'#1f485b52');roof(x,y-h,w,h*.33,top);for(let xx=x-w*.37;xx<x+w*.4;xx+=w*.25){rect(xx,y-h+8,w*.14,h*.34,'#275b6b');rect(xx-2,y-h+7,w*.16,2,trim)}rect(x-8,y-h*.44,16,h*.44,'#325b60');rect(x-w/2-2,y-4,w+4,4,trim)}
function rail(x,y,w,h,color='#f4edd7'){rect(x-w/2,y-h,w,3,color);rect(x-w/2,y-4,w,3,color);for(let i=-w/2;i<=w/2;i+=12)rect(x+i,y-h,3,h,color)}
function deck(x,y,w,h=13){rect(x-w/2,y-h,w,h,'#ba9566');for(let i=-w/2;i<w/2;i+=11)line([[x+i,y-h],[x+i,y]],'#806b4c',1);rail(x,y-h,w,14,'#d7b383')}
function umbrella(x,y,color){line([[x,y],[x,y-28]],'#f0e2c3',2);poly([[x-20,y-25],[x-12,y-35],[x,y-39],[x+12,y-35],[x+20,y-25]],color);line([[x-20,y-25],[x+20,y-25]],'#f7f1d4',1.5)}
function chair(x,y,color){poly([[x-6,y],[x-6,y-12],[x-10,y-23],[x-4,y-26],[x+3,y-13],[x+11,y-13],[x+11,y-9],[x+6,y-9],[x+6,y]],color);line([[x-10,y-10],[x+11,y-10]],'#f4ddbe',1)}
function tiki(x,y,w,h){for(let xx of [-w*.38,w*.38])rect(x+xx,y-h,5,h,'#815a36');poly([[x-w*.55,y-h],[x-w*.36,y-h-16],[x,y-h-30],[x+w*.36,y-h-16],[x+w*.55,y-h]],'#b69a55','#6d7040',1);for(let i=0;i<9;i++){let xx=x-w*.43+i*w*.105;line([[x,y-h-26],[xx,y-h]],'#826e3f85',1)}}
function fishshape(x,y,s,kind='dolphin'){c.save();c.translate(x,y);c.scale(s,s);poly([[-38,5],[-21,-1],[-8,-19],[12,-23],[26,-15],[43,-10],[27,-6],[13,-8],[-3,1],[-16,10],[-25,16]],kind==='tarpon'?'#a5c8ce':'#628f9d','#284e5a',.7);poly([[2,-18],[7,-36],[16,-21]],kind==='tarpon'?'#adced4':'#628f9d');poly([[-36,5],[-50,-7],[-48,18]],'#7c9eaa');ellipse(26,-12,2,2,'#182f3a');c.restore()}
function boatSprite(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,3,50,7,'#d0f8ef70');poly([[-44,-7],[44,-7],[32,10],[-29,10]],'#f2eddf','#486978');rect(-17,-19,34,12,'#8ac8ce');rect(-14,-28,28,8,'#fff4d5');line([[-14,-28],[-14,-12]],'#e0f2e6');line([[14,-28],[14,-12]],'#e0f2e6');c.restore()}
function mangrove(x,y,s,seed=1){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,0,28,9,'#21514378');for(let i=0;i<7;i++){let xx=(i-3)*8;line([[xx,8],[xx*.45,-17],[0,-37]],i%2?'#5e5c41':'#806c48',2.4)}rect(-4,-49,8,36,'#675b3e');for(let i=0;i<11;i++){let a=Math.sin(i*12.23+seed)*29,b=-41+Math.cos(i*2.8+seed)*14;ellipse(a,b,20+i%3*3,14+i%4*2,['#2d6145','#427d48','#6a9d56','#3c885c'][i%4])}ellipse(-4,-58,17,12,'#75a857');c.restore()}
function streetHouse(x,y,s,seed){c.save();c.translate(x,y);c.scale(s,s);const colors=['#f6cf8d','#a4d7d5','#e7af8f','#ffe9bf','#b9d4a5'];const k=mod(seed,5);cabin(0,0,76+(k%3)*12,37+k*4,colors[k],['#6d8c83','#b75c46','#467a89'][k%3]);if(k%2===0){rect(-39,-35,78,6,'#fae7b9');for(let i=0;i<6;i++)rect(-38+i*13,-35,6,6,'#e66f50')}for(let i=-2;i<=2;i++)ellipse(i*12,-2,7,4,i%2?'#ef7180':'#5d8c46');c.restore()}
function crowd(x,y,s,i){c.save();c.translate(x,y);c.scale(s,s);for(let j=0;j<3;j++){let xx=(j-1)*15;ellipse(xx,0,7,3,'#253b3d65');rect(xx-4,-21,8,13,['#ef785b','#52c9b3','#f3c85d'][mod(i+j,3)]);rect(xx-3,-8,3,8,'#2e4e5d');rect(xx+1,-8,3,8,'#2e4e5d');ellipse(xx,-25,5,5,'#d5a17d');line([[xx-3,-17],[xx-9,-23]],'#d5a17d',2);line([[xx+3,-17],[xx+8,-26]],'#d5a17d',2)}c.restore()}
function streetlamp(x,y,s){c.save();c.translate(x,y);c.scale(s,s);line([[0,0],[0,-73],[12,-76]],'#4d676b',3.2);rect(9,-79,10,6,'#fae7b0');rect(-5,-2,10,3,'#6c7670');c.restore()}
function building(obj,x,y,s){const kind=obj[3],name=obj[2];let top=-90;c.save();c.translate(x,y);c.scale(s,s);
 ellipse(0,4,77,12,'#133d4060');
 switch(kind){
 case 'lighthouse':lighthouse(0,0,1.3);top=-177;break;
 case 'wahoo':deck(0,6,155,14);cabin(-3,-10,132,52,'#f5dcc0','#3d8798');rail(0,-9,140,18);umbrella(-61,-8,'#ec746b');umbrella(65,-8,'#4c9cc6');boatSprite(75,6,.55);top=-91;break;
 case 'theater':ellipse(0,0,78,17,'#e7dca6');ellipse(0,-2,57,12,'#59d8ce');ellipse(0,-3,43,7,'#1e8fa1');cabin(-41,-16,64,34,'#eddd9d','#b46b51');fishshape(29,-13,.62);palm(60,-9,1.1);top=-89;break;
 case 'cheeca':cabin(0,-4,155,88,'#efe5cc','#8e6048');roof(0,-87,160,18,'#ad7657');for(let row=0;row<2;row++){for(let i=-3;i<=3;i++){rect(i*20-6,-69+row*28,12,14,'#416a73');rail(i*20,-50+row*28,15,9,'#f0dec0')}}rail(0,-6,165,13);palm(-83,3,1.1,-1);palm(85,2,1.1);ellipse(-24,10,43,8,'#3fc2d0');top=-120;break;
 case 'morada':ellipse(0,0,88,17,'#f7e4b4');tiki(-40,-3,75,34);tiki(37,-5,65,30);for(let j=0;j<5;j++)chair(-47+j*24,8,['#da6f49','#4eaade','#f7c04e','#4aa782','#f09d73'][j]);palm(-76,-3,1.2,-1);palm(75,-3,1.3);top=-89;break;
 case 'fishco':cabin(0,-9,145,43,'#f0dcc1','#276b70');deck(0,5,173,15);fishshape(-8,-66,.55,'tarpon');boatSprite(-82,9,.5);top=-105;break;
 case 'lazy':cabin(-5,-18,120,44,'#e8dfcf','#b28358');deck(-5,-9,136,12);for(let i=-2;i<=2;i++)rect(i*26,-10,4,18,'#997951');umbrella(-57,-17,'#308cba');umbrella(40,-17,'#308cba');palm(70,3,.9);top=-96;break;
 case 'bud':cabin(-30,-12,105,42,'#f4e5b7','#527b74');deck(0,5,170,14);boatSprite(30,11,.82);boatSprite(-55,13,.65);for(let j=-2;j<=2;j++)rect(j*38,-5,3,19,'#917151');top=-88;break;
 case 'robbie':tiki(-34,-9,88,36);cabin(39,-9,60,32,'#f3cb8b','#865f40');deck(0,7,176,16);boatSprite(65,6,.6);for(let i=0;i<4;i++)crowd(-55+i*30,4,.32,i);top=-90;break;
 case 'hungry':deck(0,8,165,16);cabin(-12,-9,100,43,'#e8cb91','#8b6645');tiki(50,-9,57,28);umbrella(-51,-11,'#e8b74c');umbrella(8,-10,'#4f9a86');top=-93;break;
 case 'habanos':cabin(0,0,120,52,'#ffcf84','#a6523d');rect(-62,-36,124,9,'#5b9f82');for(let i=0;i<8;i++)rect(-61+i*16,-36,8,9,'#e9debf');palm(-69,1,.95,-1);palm(69,1,.95);top=-87;break;
 case 'drc':cabin(-23,-17,103,41,'#e0f0e5','#347993');deck(9,2,165,15);ellipse(51,4,42,11,'#1481a4');ellipse(51,1,36,7,'#40c6d9');fishshape(49,-6,.54);top=-90;break;
 case 'island':ellipse(0,0,82,15,'#f0dbab');for(let i=0;i<5;i++)palm(-56+i*27,-6,1.1,i%2?1:-1);top=-86;break;
 case 'bridge':rect(-80,-14,160,14,'#9cbacc');rail(0,-14,156,13);top=-48;break;
 case 'dolphin':case 'tarpon':ellipse(0,0,72,9,'#caefed');if(kind==='tarpon')deck(-24,-5,92,11);for(let i=0;i<2;i++){let d=Math.sin(time*3+i*1.8),yy=-4-Math.max(0,d)*20;fishshape(-18+i*43,yy,.55,kind)}top=-57;break;
 }
 label(name,0,top,1);c.restore()
}
function label(name,x,y,s){const font=clamp(13,11,18);c.font='800 '+font+'px sans-serif';let width=c.measureText(name).width+18;rect(x-width/2,y-16,width,23,'#163b3e');rect(x-width/2,y+5,width,2,'#d9ff75');text(x,y,name,font,'#fff8dc')}
function pickup(x,y,s,kind){c.save();c.translate(x,y);c.scale(s,s);if(kind==='ramp'){poly([[-20,0],[20,0],[17,-8],[-17,-8]],'#ffce61','#805b31');poly([[-11,-2],[0,-8],[11,-2],[0,-4]],'#fff');}else{ellipse(0,6,15,4,'#09344485');c.translate(0,-15+Math.sin(time*4)*2);poly([[0,-15],[13,0],[0,14],[-13,0]],'#fff6a2','#624f21',1.6);poly([[0,-15],[13,0],[0,3]],'#ffb438');poly([[0,-15],[-13,0],[0,3]],'#f4e1bb');text(0,4,'✦',11,'#855713')}c.restore()}
function kart(x,y,s,color,steer=0,boost=false,shield=false,driver=''){c.save();c.translate(x,y);c.scale(s,s);c.rotate(-steer*.07);ellipse(0,8,42,12,'#10283191');if(boost){poly([[-19,4],[-12,34],[0,16],[12,34],[19,4]],'#ffdf64');poly([[-12,4],[-7,23],[0,12],[7,23],[12,4]],'#ff6b30')}
 for(let side of [-1,1]){ellipse(side*33,-2,11,16,'#14212d');ellipse(side*33,-2,5,10,'#697b83');ellipse(side*26,-39,9,13,'#172b38')}
 poly([[-33,2],[-30,-29],[-18,-46],[18,-46],[30,-29],[33,2],[20,13],[-20,13]],color,'#152f3c',2);poly([[-29,-5],[-17,-37],[0,-47],[17,-37],[29,-5]],'#ffffff22');rect(-20,-21,40,11,'#203d51');ellipse(0,-31,15,14,'#334f65');ellipse(0,-42,13,12,driver==='Quinn'?'#ffe28b':driver==='Jarrett'?'#9cdbff':'#f8f1db');rect(-12,-45,24,7,'#21384b');rect(-29,1,58,8,'#172e3c');rect(-19,3,11,4,'#f86a53');rect(8,3,11,4,'#f86a53');if(shield){c.lineWidth=2.5;c.strokeStyle='#aaffed';c.beginPath();c.ellipse(0,-20,44,50,0,0,Math.PI*2);c.stroke()}c.restore()}
function sky(t,camz){const colors=t.sky;rect(0,0,W,hor+4,gradient(0,0,0,hor,[[0,colors[0]],[.65,colors[1]],[1,colors[2]]]));ellipse(t.id==='tarpon'?191:1080,95,t.id==='tarpon'?47:39,t.id==='tarpon'?47:39,'#fff1b4');for(let i=0;i<8;i++){let x=mod(65+i*185-camz*.043,1450)-85,y=66+27*Math.sin(i*3.1);ellipse(x,y,55,9,'#ffffff98');ellipse(x+30,y-7,28,15,'#ffffffa8');ellipse(x-20,y-3,32,12,'#ffffff96')}rect(0,hor,W,H-hor,gradient(0,hor,0,H,[[0,t.id==='tarpon'?'#4e9989':'#239ab9'],[.34,t.color],[1,t.id==='tarpon'?'#276e6c':'#1193ac']]));const islands=t.id==='tarpon'?18:t.id==='dolphin'?4:10;for(let i=0;i<islands;i++){let x=mod(i*203-camz*.055,1500)-100;ellipse(x,hor+2,t.id==='tarpon'?70:43+Math.sin(i)*20,t.id==='tarpon'?15:5+Math.sin(i*3)*3,t.id==='tarpon'?'#3e7153':'#4b8e77');if(t.id==='tarpon'){for(let k=0;k<4;k++)ellipse(x-24+k*18,hor-7,22,10,'#346d4d')}}for(let i=0;i<42;i++){let y=hor+18+(i*29%470),x=mod(i*213+Math.sin(time*.7+i)*30,1380)-50;rect(x,y,15+(y-hor)*.13,1.6,'#d9ffff50')}}
function pontoon(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,4,55,5,'#daf8ee60');poly([[-46,0],[45,0],[36,11],[-45,11]],'#5d767d');rect(-40,-13,80,15,'#282f35');rect(-35,-9,70,5,'#879198');for(let i of [-28,6]){rect(i,-34,2,20,'#eef5dd');rect(i+28,-34,2,20,'#eef5dd');rect(i-3,-35,36,4,'#232f36')}rect(42,0,10,15,'#151d25');c.restore()}
function peary(x,y,s){c.save();c.translate(x,y);c.scale(s,s);ellipse(0,-13,13,7,'#f5f1dc');ellipse(12,-18,7,8,'#fff9e7');poly([[7,-22],[9,-34],[14,-24],[19,-33],[19,-21]],'#fff9e7');rect(-10,-9,3,9,'#fff9e7');rect(8,-9,3,9,'#fff9e7');ellipse(18,-17,2,2,'#273b45');c.strokeStyle='#fdf5dc';c.lineWidth=4;c.beginPath();c.moveTo(-12,-15);c.quadraticCurveTo(-25,-16,-25,-25);c.stroke();c.restore()}
function scene(dt){
 const t=getTrack(),r=my(),live=state?.phase==='racing'||state?.phase==='countdown'||state?.phase==='results',target=r||{id:'preview',z:35+time*10,x:0,steer:0,speed:30,color:'#ffad32'};
 const id=target.id;let camera=visuals.get(id);if(!camera||Math.abs(camera.z-target.z)>500||camera.track!==t.id){camera={z:target.z,x:target.x,steer:target.steer,track:t.id};visuals.set(id,camera)}
 const m=1-Math.exp(-dt*12);camera.z=mix(camera.z,target.z,m);camera.x=mix(camera.x,target.x,m);camera.steer=mix(camera.steer,target.steer,m);
 const viewerZ=camera.z-38,camX=center(t,camera.z)+camera.x*roadWidth(t,camera.z)*.72,heading=slope(t,camera.z),here=section(t,camera.z);
 function pp(z,lateral=0,alt=0){const d=z-viewerZ;if(d<11)return null;const k=415/d;return {x:W/2+(center(t,z)-camX-heading*(z-camera.z)+lateral)*k,y:hor+(40-alt)*k,k}}
 function strip(z,z2,l,r,l2,r2,color,alt=0){let a=pp(z,l,alt),b=pp(z,r,alt),d=pp(z2,r2,alt),e=pp(z2,l2,alt);if(a&&b&&d&&e)poly([[a.x,a.y],[b.x,b.y],[d.x,d.y],[e.x,e.y]],color)}
 sky(t,viewerZ);
 if(t.id!=='dolphin'&&(here==='beach'||here==='marina'||here==='dock'||here==='wood')){lighthouse(1070,hor+27,.65);pontoon(1050,hor+112,.6)}
 if(t.id==='dolphin'){for(let i=0;i<3;i++){let x=mod(160+i*425+time*12,1230)+25,y=hor+50+i*27;ellipse(x,y+5,34,4,'#cbf8f860');fishshape(x,y-10-Math.max(0,Math.sin(time*2+i*2))*23,.65+i*.05)}pontoon(1150,hor+109,.47)}
 const slices=106,step=11;for(let i=slices;i>=2;i--){
  const z=viewerZ+i*step,z2=z+step+.12,a=pp(z),b=pp(z2);if(!a||!b)continue;
  const w=roadWidth(t,z),w2=roadWidth(t,z2),n=Math.floor(z/28),kind=section(t,z),isBridge=kind==='bridge',wood=kind==='wood'||kind==='dock',forest=kind==='mangrove',village=kind==='village'||kind==='resort'||kind==='marina';
  let margin=isBridge?8:forest?39:wood?16:village?85:38,margin2=margin+(isBridge||wood?0:Math.sin(z*.011)*7);
  let shoulder=isBridge?'#c4d2ce':forest?(n%2?'#375c3d':'#3b6543'):wood?'#9b7b53':village?(n%2?'#709557':'#789c5e'):(n%2?'#f2d9a3':'#edd4a0');
  strip(z,z2,-w-margin,w+margin,-w2-margin2,w2+margin2,shoulder);
  if(village){for(let side of [-1,1]){strip(z,z2,side*(w+4),side*(w+16),side*(w2+4),side*(w2+16),n%2?'#d9cdc0':'#d0c3b4');strip(z,z2,side*(w+17),side*(w+21),side*(w2+17),side*(w2+21),'#819258')}}
  const surface=wood?(n%2?'#a98152':'#b28c5f'):forest?(n%2?'#4f5c55':'#525f59'):isBridge?(n%2?'#849ca4':'#8ba1a7'):(n%2?'#4a5763':'#4e5b66');
  strip(z,z2,-w,w,-w2,w2,surface);
  const route=shortcuts(t,z);if(route){let side=route.side,k=shortcutProgress(t,z),k2=shortcutProgress(t,z2);strip(z,z2,side*w*.78,side*w*(1+.47*k),side*w2*.78,side*w2*(1+.47*k2),'#bd985f');strip(z,z2,side*w*.79,side*w*.83,side*w2*.79,side*w2*.83,'#aaff9c');strip(z,z2,side*w*(.96+.43*k),side*w*(1+.47*k),side*w2*(.96+.43*k2),side*w2*(1+.47*k2),'#78dca4')}
  for(let side of [-1,1]){
   if(route&&route.side===side)continue;
   const edge=isBridge?'#f0f5ee':wood?'#e8c592':forest?'#dfcc98':(n%2?'#fbf4da':'#d7775f');
   strip(z,z2,side*(w-.5),side*(w+(isBridge?2.2:2.8)),side*(w2-.5),side*(w2+(isBridge?2.2:2.8)),edge)
  }
  if(wood){if(i%2===0){const p=pp(z,-w),q=pp(z,w);line([[p.x,p.y],[q.x,q.y]],'#72543c88',clamp(a.k*.5,.5,3))}}
  else if(isBridge){for(let side of [-1,1]){strip(z,z2,side*w*.48,side*(w*.48+.75),side*w2*.48,side*(w2*.48+.75),n%3===1?'#8ba1a7':'#e9f2eb')}strip(z,z2,-1.5,-.3,-1.5,-.3,'#f4d16a');strip(z,z2,.3,1.5,.3,1.5,'#f4d16a')}
  else if(n%3!==1)strip(z,z2,-.65,.65,-.65,.65,'#e6dcb7');
  if(isBridge||wood){const railColor=isBridge?'#f3f6e6':'#c6a077',alt=isBridge?5.5:4;for(const sign of [-1,1]){const a0=pp(z,sign*(w+5)),a1=pp(z,sign*(w+5),alt),b1=pp(z2,sign*(w2+5),alt);line([[a1.x,a1.y],[b1.x,b1.y]],railColor,clamp(a.k*.75,1,7));if(i%3===0)line([[a0.x,a0.y],[a1.x,a1.y]],railColor,clamp(a.k*.75,1,7))}}
  if(mod(z,t.length)<18){for(let j=0;j<12;j++)if((j+Math.floor(mod(z,t.length)/8))%2===0)strip(z,z2,-w+j*w/6,-w+(j+1)*w/6,-w2+j*w2/6,-w2+(j+1)*w2/6,'#f3f3dc')}
 }
 const objects=[],base=Math.floor(viewerZ/t.length)-1;
 for(let lap=base;lap<=base+3;lap++){
  const gateZ=lap*t.length+8;if(gateZ>viewerZ+19&&gateZ<viewerZ+650)objects.push({z:gateZ,kind:'finishArch'});
  for(let obj of t.landmarks){let z=lap*t.length+obj[0];if(z>viewerZ+18&&z<viewerZ+980)objects.push({z,kind:'landmark',obj})}
  for(const p of pickups(t)){let z=lap*t.length+p.z;if(z>viewerZ+19&&z<viewerZ+630)for(const lane of p.lanes)objects.push({z,kind:'pickup',lane,p})}
  for(const sh of t.shortcuts){let z=lap*t.length+sh.start-15;if(z>viewerZ+19&&z<viewerZ+520)objects.push({z,kind:'sign',side:sh.side})}
 }
 const startJ=Math.ceil(viewerZ/36);
 for(let j=startJ;j*36<viewerZ+690;j++){
  const z=j*36;if(z<viewerZ+20)continue;const kind=section(t,z),side=j%2?1:-1,route=shortcuts(t,z);
  // Reserve open sightlines around named attractions.
  const landmarkNear=t.landmarks.some(o=>Math.abs(mod(z,t.length)-o[0])<38&&o[1]===side);
  if(kind==='village'||kind==='resort'||kind==='marina'){
   if(j%3===0&&!landmarkNear)objects.push({z,kind:'house',side,seed:j});
   if(j%2===0)objects.push({z:z+4,kind:'lamp',side:-side});
   if(j%3!==0)objects.push({z:z+8,kind:'palm',side});
   if(j%5===0)objects.push({z:z+5,kind:'crowd',side});
   if(j%17===0)objects.push({z:z+9,kind:'dog',side});
  }else if(kind==='mangrove'){
   if(!route||route.side!==side)objects.push({z,kind:'mangrove',side,seed:j});
   if(!route||route.side!==-side)objects.push({z:z+14,kind:'mangrove',side:-side,seed:j+5});
  }else if(kind==='dock'||kind==='wood'){
   if(j%3===0)objects.push({z,kind:'boat',side});
   if(j%5===0)objects.push({z:z+5,kind:'tiki',side});
   if(j%4===0)objects.push({z:z+3,kind:'crowd',side});
  }else if(kind==='coast'||kind==='beach'){
   if(j%3===0)objects.push({z,kind:'palm',side});if(j%7===0)objects.push({z:z+7,kind:'umbrella',side})
  }else if(kind==='bridge'&&j%5===0)objects.push({z,kind:'fish',side});
 }
 for(const other of state?.racers||[]){if(other.id===id||!live)continue;let v=visuals.get(other.id);if(!v||Math.abs(v.z-other.z)>500){v={z:other.z,x:other.x};visuals.set(other.id,v)}v.z=mix(v.z,other.z,m);v.x=mix(v.x,other.x,m);if(v.z>viewerZ+19&&v.z<viewerZ+900)objects.push({z:v.z,kind:'kart',v,other})}
 objects.push({z:camera.z,kind:'me'});objects.sort((a,b)=>b.z-a.z);
 for(const o of objects){
  const w=roadWidth(t,o.z);let p,k;
  if(o.kind==='finishArch'){const a=pp(o.z,-w-4),b=pp(o.z,w+4),u=pp(o.z,-w-4,13),v=pp(o.z,w+4,13);if(a&&b&&u&&v){const color=t.id==='tarpon'?'#b88e54':t.id==='dolphin'?'#e6f6ed':'#176d78';line([[a.x,a.y],[u.x,u.y]],color,clamp(a.k*1.7,2,16));line([[b.x,b.y],[v.x,v.y]],color,clamp(a.k*1.7,2,16));const ht=clamp(a.k*3.2,5,34);rect(u.x,u.y-ht,v.x-u.x,ht,color);if(a.k>1)text((u.x+v.x)/2,u.y-ht*.24,t.short.toUpperCase(),clamp(a.k*1.4,7,22),t.id==='dolphin'?'#125c73':'#fff6cc');for(let j=0;j<12;j++){let xx=u.x+(v.x-u.x)*j/12;rect(xx,u.y,v.x>u.x?(v.x-u.x)/12:0,ht*.23,j%2?'#f5f2dd':'#203944')}}}
  else if(o.kind==='landmark'){const side=o.obj[1];p=pp(o.z,side*(w+(o.obj[3]==='lighthouse'?100:45)));if(p)building(o.obj,p.x,p.y,clamp(p.k*.24,.16,2))}
  else if(o.kind==='pickup'){p=pp(o.z,o.lane*w);if(p)pickup(p.x,p.y,clamp(p.k*.19,.15,1.7),o.p.kind)}
  else if(o.kind==='kart'){p=pp(o.z,o.v.x*w);if(p){k=clamp(p.k*.15,.15,1.5);kart(p.x,p.y-Math.sin(Math.PI*(o.other.jump||0)/.85)*35*k,k,o.other.color,o.other.steer,o.other.boost>0,o.other.shield>0,o.other.name);if(k>.26)text(p.x,p.y-61*k,o.other.name,clamp(k*13,11,19),'#fff')}}
  else if(o.kind==='me'){p=pp(camera.z,camera.x*w);if(p)kart(p.x,p.y-Math.sin(Math.PI*(target.jump||0)/.85)*58,1.45,target.color,camera.steer,target.boost>0,target.shield>0,target.name)}
  else{
   const offsets={palm:21,house:47,lamp:7,crowd:16,dog:12,mangrove:18,boat:42,tiki:32,umbrella:30,fish:64,sign:16};p=pp(o.z,(o.side||1)*(w+(offsets[o.kind]||20)));if(!p)continue;k=clamp(p.k*.24,.12,2.5);
   switch(o.kind){
    case 'palm':palm(p.x,p.y,k*1.3,o.side);break;
    case 'house':streetHouse(p.x,p.y,k,o.seed);break;
    case 'lamp':streetlamp(p.x,p.y,k);break;
    case 'crowd':crowd(p.x,p.y,k*.9,Math.floor(o.z));break;
    case 'dog':peary(p.x,p.y,k);break;
    case 'mangrove':mangrove(p.x,p.y,k*1.35,o.seed);break;
    case 'boat':boatSprite(p.x,p.y,k);break;
    case 'tiki':c.save();c.translate(p.x,p.y);c.scale(k,k);tiki(0,0,100,38);c.restore();break;
    case 'umbrella':c.save();c.translate(p.x,p.y);c.scale(k,k);umbrella(0,0,'#e9a74f');chair(-16,0,'#f7a65e');chair(17,0,'#50b5b7');c.restore();break;
    case 'fish':fishshape(p.x,p.y-Math.max(0,Math.sin(time*2+o.z))*20,k*.8);break;
    case 'sign':c.save();c.translate(p.x,p.y);c.scale(k,k);rect(-2,-44,4,44,'#e3c893');rect(-44,-58,88,27,'#184e4c');text(0,-40,'DOCK '+(o.side===1?'→':'←'),13,'#bbff9b');c.restore();break;
   }
  }
 }
 if(r&&live){let total=t.length*state.laps;rect(W-212,H-40,190,8,'#062d3d');for(const a of state.racers){let x=W-212+clamp(a.z/total,0,1)*190;ellipse(x,H-36,a.id===r.id?5:3,a.id===r.id?5:3,a.color)}text(W-22,H-48,'RACE PROGRESS',11,'#fff','right')}
}
function frame(now){const dt=clamp((now-last)/1000,0,.06);last=now;time+=dt;pads();input(dt);scene(dt);if(performance.now()-lastResponse>2500&&connected){connected=false;$('net').textContent='Reconnecting…'}requestAnimationFrame(frame)}
loadProfile();renderUI();poll();requestAnimationFrame(frame);
