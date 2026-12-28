(function(root,factory){if(typeof module==='object')module.exports=factory();else root.Tracks=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const tracks=[
 {id:'islamorada',name:'Islamorada Grand Prix',short:'Islamorada',subtitle:'Resort row • turquoise shoreline • reef views',length:3600,curves:[.07,-.05,.08,-.09],color:'#13b4bb',landmarks:[
 [200,-1,"Wahoo’s","restaurant"],[560,1,"Theater of the Sea","park"],[960,-1,"Cheeca Lodge & Spa","resort"],[1390,1,"Morada Bay","restaurant"],[1820,1,"Islamorada Fish Company","restaurant"],[2240,-1,"Lazy Days","restaurant"],[2700,1,"Bud & Mary’s","marina"],[3090,-1,"Alligator Reef Lighthouse","lighthouse"]]},
 {id:'tarpon',name:'Robbie’s Tarpon Run',short:'Tarpon Run',subtitle:'Mangroves • docks • sweeping bridges',length:3000,curves:[.10,-.09,.08,-.06],color:'#19bfae',landmarks:[[260,-1,"Robbie’s","marina"],[740,1,"Hungry Tarpon","restaurant"],[1280,-1,"Habanos","restaurant"],[1870,1,"Tarpon feeding docks","tarpon"],[2450,-1,"Alligator Reef Lighthouse","lighthouse"]]},
 {id:'dolphin',name:'The Dolphin Dash',short:'Dolphin Dash',subtitle:'Grassy Key • open water • long coastal straights',length:3300,curves:[.045,-.04,.08,-.07],color:'#24b6d3',landmarks:[[380,1,"Dolphin Research Center","park"],[1160,-1,"Grassy Key","island"],[2160,1,"Overseas Highway","bridge"],[2790,-1,"Dolphin lagoon","dolphin"]]}
 ];
 const mod=(v,n)=>((v%n)+n)%n;
 // Smooth periodic centerline; units and course layouts are fictional.
 function center(track,z){let t=mod(z,track.length)/track.length*Math.PI*2;return 90*Math.sin(t)+42*Math.sin(2*t+track.curves[0]*10)+18*Math.sin(3*t+track.curves[1]*10)}
 function slope(track,z){return (center(track,z+1)-center(track,z-1))/2}
 function curve(track,z){return (slope(track,z+8)-slope(track,z-8))/16}
 function pickups(track){return Array.from({length:Math.floor(track.length/300)},(_,i)=>({z:180+i*300,lanes:[-.62,0,.62],kind:i%4===2?'ramp':'item'}))}
 return {tracks,mod,center,slope,curve,pickups};
});
