(function(root,factory){if(typeof module==='object')module.exports=factory();else root.Tracks=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const tracks=[
 {id:'islamorada',name:'Islamorada Grand Prix',short:'Islamorada',subtitle:'Village streets • resort boulevard • tight corners',length:3600,width:39,pace:0.96,color:'#17beb7',sky:['#267cc3','#8ee2e6','#ffead0'],
  knots:[0,0,105,210,105,-75,-135,-40,105,155,40,-115,-170,-40,62,0],
  sections:[[0,'village'],[390,'resort'],[860,'village'],[1480,'beach'],[1890,'village'],[2520,'marina'],[3020,'beach'],[3330,'village']],
  landmarks:[[200,-1,"Wahoo’s","wahoo"],[560,1,"Theater of the Sea","theater"],[960,-1,"Cheeca Lodge & Spa","cheeca"],[1390,1,"Morada Bay","morada"],[1820,1,"Islamorada Fish Company","fishco"],[2240,-1,"Lazy Days","lazy"],[2700,1,"Bud & Mary’s","bud"],[3090,-1,"Alligator Reef Lighthouse","lighthouse"]],
  items:[[170,'item',[-.65,.05,.65]],[480,'item',[-.54,.54]],[845,'ramp',[-.55,.55]],[1170,'item',[-.6,0,.6]],[1520,'item',[-.6,0,.6]],[1930,'ramp',[0]],[2360,'item',[-.6,0,.6]],[2770,'item',[-.6,0,.6]],[3200,'ramp',[-.6,.6]]],shortcuts:[]},
 {id:'tarpon',name:'Robbie’s Tarpon Run',short:'Tarpon Run',subtitle:'Mangrove tunnels • timber causeways • dock shortcuts',length:3000,width:32,pace:.93,color:'#429c85',sky:['#427e96','#a4d5bf','#f8d9a1'],
  knots:[0,110,160,30,-145,-190,-15,165,180,5,-140,-190,-40,110,75,0],
  sections:[[0,'dock'],[400,'mangrove'],[740,'dock'],[1130,'mangrove'],[1570,'wood'],[1890,'dock'],[2250,'mangrove'],[2690,'wood']],
  landmarks:[[260,-1,"Robbie’s","robbie"],[740,1,"Hungry Tarpon","hungry"],[1280,-1,"Habanos","habanos"],[1870,1,"Tarpon feeding docks","tarpon"],[2450,-1,"Alligator Reef Lighthouse","lighthouse"]],
  items:[[120,'ramp',[0]],[370,'item',[-.55,.55]],[650,'ramp',[-.6,.6]],[975,'item',[-.55,.55]],[1340,'ramp',[0]],[1530,'item',[-.6,0,.6]],[1730,'ramp',[-.55,.55]],[2080,'item',[-.6,0,.6]],[2380,'ramp',[0]],[2750,'item',[-.55,.55]]],shortcuts:[{start:850,end:1100,side:1},{start:2120,end:2380,side:-1}]},
 {id:'dolphin',name:'The Dolphin Dash',short:'Dolphin Dash',subtitle:'Open ocean • long, fast bridges • dolphins offshore',length:3300,width:48,pace:1.10,color:'#22c8dc',sky:['#0d70bc','#6ed8ed','#e8fbff'],
  knots:[0,0,0,18,100,170,170,130,12,-95,-120,-110,-36,0,0,0],
  sections:[[0,'bridge'],[240,'coast'],[710,'bridge'],[1580,'coast'],[1880,'bridge'],[2850,'coast'],[3120,'bridge']],
  landmarks:[[380,1,"Dolphin Research Center","drc"],[1160,-1,"Grassy Key","island"],[2160,1,"Overseas Highway","bridge"],[2790,-1,"Dolphin lagoon","dolphin"]],
  items:[[290,'item',[-.7,0,.7]],[710,'item',[-.7,0,.7]],[1140,'ramp',[0]],[1530,'item',[-.7,0,.7]],[1950,'item',[-.7,0,.7]],[2330,'ramp',[-.65,.65]],[2800,'item',[-.7,0,.7]],[3100,'item',[-.7,0,.7]]],shortcuts:[]}
 ];
 const mod=(v,n)=>((v%n)+n)%n;
 function center(t,z){const n=t.knots.length,k=mod(z,t.length)/t.length*n,i=Math.floor(k),u=k-i;const a=t.knots[mod(i-1,n)],b=t.knots[i],c=t.knots[mod(i+1,n)],d=t.knots[mod(i+2,n)];return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)}
 function slope(t,z){return (center(t,z+1)-center(t,z-1))/2}
 function curve(t,z){return (slope(t,z+8)-slope(t,z-8))/16}
 function section(t,z){const p=mod(z,t.length);let result=t.sections[0][1];for(const [at,name] of t.sections){if(p<at)break;result=name}return result}
 function roadWidth(t,z){const p=mod(z,t.length);return t.width*(1+(.06*Math.sin(p/t.length*Math.PI*2))+(t.id==='tarpon'?.045*Math.sin(p/t.length*Math.PI*10):0))}
 function shortcuts(t,z){const p=mod(z,t.length);return t.shortcuts.find(s=>p>=s.start&&p<=s.end)||null}
 function shortcutProgress(t,z){const s=shortcuts(t,z);if(!s)return 0;const p=mod(z,t.length);return Math.min(1,(p-s.start)/28,(s.end-p)/28)}
 function onShortcut(t,z,x){const s=shortcuts(t,z),blend=shortcutProgress(t,z);return !!s&&blend>.05&&x*s.side>.78&&x*s.side<1.46}
 function pickups(t){return t.items.map(([z,kind,lanes])=>({z,kind,lanes}))}
 return {tracks,mod,center,slope,curve,section,roadWidth,shortcuts,shortcutProgress,onShortcut,pickups};
});
