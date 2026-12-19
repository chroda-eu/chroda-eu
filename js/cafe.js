// The café is rendered in the same 320-pixel coordinates as the game.
// Poses are anchored by their feet. Only whole pixels move between frames.
(async function cafe({palette,swatches,clips}){
  const layer=document.querySelector('#cafe');
  const g=layer.getContext('2d',{alpha:false});
  g.imageSmoothingEnabled=false;
  const room=layer.closest('.scene');
  const menu=document.querySelector('.radio');
  const root=document.documentElement;
  const mod=(a,b)=>a-b*Math.floor(a/b);
  function bitmap(src){
    return new Promise((ok,fail)=>{
      const img=new Image();
      img.onload=()=>ok(img);
      img.onerror=()=>fail(new Error('A café asset could not be loaded.'));
      img.src=src;
    });
  }

  // Title metrics from the game's baked Come Rain Or Fall lettering.
  // Keep the text heading available if the sprite sheet fails to load.
  async function illuminate(){
    const atlas=await bitmap('images/rainy-hours/sign.png');
    const glyphs={
      R:[2,458],a:[951,458],i:[499,610,25],n:[807,610],y:[598,762],
      H:[357,306],o:[878,610],u:[286,762],r:[73,762],s:[144,762]
    };
    const words=['Rainy','Hours'];
    document.querySelectorAll('.neon canvas').forEach((word,index)=>{
      const ctx=word.getContext('2d');
      let pen=0;
      for(const c of words[index]){
        const [x,y,w=69]=glyphs[c];
        ctx.drawImage(atlas,x,y+19,w,90,pen,0,w,90);
        pen+=w;
      }
      ctx.globalCompositeOperation='source-in';
      ctx.fillStyle=palette[53];
      ctx.fillRect(0,0,word.width,word.height);
    });
    document.querySelector('#name').classList.add('lit');
  }
  illuminate().catch(()=>{});
  const [wall,bar,rain,city,radio]=await Promise.all([
    'cafe_background','cafe_table','rain_strip8','skyline','radio'
  ].map(name=>bitmap('images/rainy-hours/'+name+'.png')));
  const sprites=new Map();
  // These five marker colors use the game’s five shade levels for each fabric.
  const colors=palette.map(hex=>Number.parseInt(hex.slice(1),16));
  const inks=[[1,0,1],[0,1,0],[0,1,1],[1,1,0],[1,0,0]];
  async function dress(key,poses,style){
    const map=new Map();
    if(style)style.forEach((row,i)=>{
      swatches[row].forEach((index,n)=>{
        const shade=95+n*40;
        const [red,green,blue]=inks[i];
        map.set(((red<<16)|(green<<8)|blue)*shade,colors[index]);
      });
    });
    for(const name of poses){
      const clip=clips[name];
      const frames=await Promise.all(clip.frames.map(async png=>{
        const src='data:image/png;base64,'+png;
        if(!sprites.has(src))sprites.set(src,bitmap(src));
        const img=await sprites.get(src);
        if(!style)return img;
        const cell=document.createElement('canvas');
        cell.width=img.width;
        cell.height=img.height;
        const ctx=cell.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,0,0);
        const pixels=ctx.getImageData(0,0,cell.width,cell.height), d=pixels.data;
        for(let i=0;i<d.length;i+=4){
          if(!d[i+3])continue;
          const swatch=map.get((d[i]<<16)|(d[i+1]<<8)|d[i+2]);
          if(swatch===undefined)continue;
          d[i]=swatch>>16;
          d[i+1]=(swatch>>8)&255;
          d[i+2]=swatch&255;
        }
        ctx.putImageData(pixels,0,0);
        return cell;
      }));
      sprites.set(key+'.'+name,{...clip,frames});
    }
  }
  // Match Rainy Hours' material rows. One turn selects hair, skin, top,
  // bottom and shoes together. The same selection follows every pose.
  const roll=n=>Math.floor(Math.random()*n);
  const shuffle=arr=>{
    for(let i=arr.length-1;i>0;i--){
      const j=roll(i+1);
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  };
  const skirts=[0,1,2,3,5,0,2,4];
  const trousers=[20,22,20,26,22,20,20,21];
  const shoes=[23,23,25,24,24,25,23,24];
  function look(male,turn){
    const fabric=(turn+(male?3:1))%8;
    return [
      (turn+(male?1:0))%5, 5+turn%3, 8+fabric,
      male?trousers[fabric]:8+skirts[fabric],
      male&&fabric===3?23:shoes[fabric]
    ];
  }
  const staff=[[18,5,17,20,23],[1,7,13,22,23],[0,6,11,21,24]];
  const roster=shuffle(Array.from({length:240},(_,id)=>({
    model:id<120?'M':'F', style:look(id<120,id%120)
  })));
  // Remember only palette/placement choices within this tab. The three
  // front-facing roles each move to a new skin row on the next visit.
  let previousVisit={};
  try{previousVisit=JSON.parse(sessionStorage.getItem('cafe.cast.v2'))||{}}catch{}
  function freshOrder(rows,last){
    if(!Array.isArray(last)||last.length!==rows.length||
      !rows.every(row=>last.includes(row)))return shuffle(rows.slice());
    const changed=last.slice();
    for(let i=changed.length-1;i>0;i--){
      const j=roll(i);
      [changed[i],changed[j]]=[changed[j],changed[i]];
    }
    return changed;
  }
  const fronts=freshOrder([5,6,7],previousVisit.fronts);
  const seatTones=freshOrder([5,6,7],previousVisit.seatTones);
  const fabrics=freshOrder([8,9,10,11,12,13,14,15],previousVisit.fabrics);
  const jackets=fabrics.slice();
  const shiftLook=staff.find(style=>style[1]===fronts[0]);
  // Use the sax player's own skin row as well as the three cast rows.
  // Deal a complete set between repeats. Keep the horn's painted brass.
  const tones=[5,6,7,19];
  let encore=Array.isArray(previousVisit.encore)?
    previousVisit.encore.filter(tone=>tones.includes(tone)):[];
  if(!encore.length){
    encore=shuffle(tones);
    if(encore[0]===(previousVisit.soloTone??19))encore.reverse();
  }
  const soloTone=encore.shift();
  const soloSuit=shuffle([16,9,10,13,14,17].filter(id=>id!==previousVisit.soloSuit))[0];
  const leadLook=[roll(5),soloTone,soloSuit,soloSuit===10?22:20,23];
  const firstModel=previousVisit.firstModel==='M'?'F':
    previousVisit.firstModel==='F'?'M':roll(2)?'M':'F';
  const stoolModels=[firstModel,roll(2)?'M':'F',firstModel==='F'?'M':'F'];
  const listener=previousVisit.listener==='M'?'F':
    previousVisit.listener==='F'?'M':roll(2)?'M':'F';
  const vacant=shuffle([-1,-1,0,1,2].filter(v=>v!==previousVisit.vacant))[0];
  const doubleAct=fronts[2]===7||roll(3)!==0;
  const showLeftPair=roll(4)!==0;
  const fittings=[];
  function guest(name,role,model,skin){
    const fabric=jackets.shift();
    const i=roster.findIndex(person=>(!fabric||person.style[2]===fabric)
      &&(!skin||person.style[1]===skin)&&(!model||person.model===model));
    const {style,model:kind}=roster.splice(i,1)[0];
    const idle=kind==='M'?'man':'woman';
    const poses=role==='seat'?['sit'+kind,'sip'+kind]:
      role==='out'?['walk'+kind]:role==='pass'?['inside'+kind,idle]:[idle];
    fittings.push(dress(name,poses,style));
    return {key:name+'.',kind,idle:name+'.'+idle,phase:Math.random()*5};
  }
  const seated=stoolModels.map((model,i)=>guest('seat'+i,'seat',model,seatTones[i]));
  const audience=[guest('listen1','idle',listener,fronts[1]),guest('listen2','idle',null,fronts[2])];
  const talk=[guest('talk1','idle',null,fronts[2]),guest('talk2','idle',null,fronts[0])];
  const waiting=guest('entry','pass',null,fronts[1]);
  const streetTones=freshOrder([5,6,7],previousVisit.streetTones);
  // A second rack for the street prevents near-identical coats in a row.
  const coats=freshOrder([8,10,11,12,14,15],previousVisit.coats);
  jackets.push(...coats);
  const walkers=Array.from({length:5},(_,i)=>guest('walk'+i,'out',i===0?firstModel:null,streetTones[i%3]));
  await Promise.all([
    dress('bartender',['brew','walk','serve','rest'],shiftLook),
    dress('lead',['sax'],leadLook),
    dress('bar',['notes','highStool']),
    ...fittings
  ]);

  function actor(key,t,x,y,dir=1,scale=1){
    const item=sprites.get(key);
    const img=item.frames[mod(Math.floor(t*item.fps),item.frames.length)];
    g.setTransform(dir*scale,0,0,scale,Math.round(x),Math.round(y));
    g.drawImage(img,-item.x,-item.y);
    g.resetTransform();
  }
  function rect(x,y,w,h,ink,a=1){
    g.globalAlpha=a;
    g.fillStyle=palette[ink];
    g.fillRect(x,y,w,h);
    g.globalAlpha=1;
  }
  function glow(x,y,r,ink,alpha){
    const light=g.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,palette[ink]);
    light.addColorStop(1,palette[ink]+'00');
    g.fillStyle=light;
    g.globalAlpha=alpha;
    g.fillRect(x-r,y-r,2*r,2*r);
    g.globalAlpha=1;
  }
  function shade(x,y,width){
    rect(x-width,y,2*width,2,1,.45);
    rect(x-width+3,y-1,2*width-6,4,1,.34);
  }
  function street(t,flash){
    rect(0,0,320,112,54);
    // Frame the two halves of the supplied skyline through the windows.
    g.drawImage(city,0,70,630,485,3,11,79,61);
    g.drawImage(city,818,34,567,478,243,12,73,62);
    rect(0,65,320,2,56);
    rect(0,67,320,12,18);
    rect(0,0,320,82,54,.15);
    // Pedestrians pass on the street beyond the stage. Their speed and
    // gait are linked so shoes advance with the pavement.
    for(let i=0;i<walkers.length;i++){
      const guest=walkers[i],dir=i%2===0?1:-1;
      const seconds=mod(t-5.8*i+guest.phase*.4,29);
      const dist=seconds*(14+guest.phase);
      const m=dir===1 ? dist-19 : 105-dist;
      if(m < -19 || m>105)continue;
      g.globalAlpha=.53;
      actor(guest.key+'walk'+guest.kind,dist/13,m+(i%3===0?0:234),dir===1 ? 83:87,dir);
      g.globalAlpha=1;
    }
    const frame=Math.floor(12*t)%8;
    g.drawImage(rain,frame*320,0,320,112,0,0,320,112);
    rect(0,0,320,112,54,.28);
    if(flash>0){
      rect(0,0,84,86,23,flash*.32);
      rect(235,0,85,86,23,flash*.26);
      const path=[[56,12],[51,19],[53,20],[49,24],[50,25],[44,34],[45,31],[41,36]];
      g.beginPath();
      g.globalAlpha=Math.min(1,flash*1.45);
      g.lineWidth=1;
      g.strokeStyle=palette[23];
      path.forEach(([x,y],i)=>i?g.lineTo(x+.5,y+.5):g.moveTo(x+.5,y+.5));
      g.stroke();
      g.globalAlpha=1;
      rect(0,65,84,1,23,flash*.7);
      rect(235,65,85,1,23,flash*.57);
    }
    // Condensation trails stop at the sill, behind the indoor guests.
    for(let i=0;i<20;i++){
      const x=(i<10?247:7)+(i*29)%65;
      const step=Math.floor(mod(t*(2+i%4)+i*13,91));
      if(step>57)continue;
      rect(x,16+step,1,2,23,.18);
      if(step>1)rect(x,14+step,1,2,14,.22);
    }
  }
  // All light cones, railings, steam and instruments sit on the same pixel grid.
  function lamps(t){
    for(let i=0;i<60;i++){
      const radius=4+Math.floor(i*.46);
      rect(133-radius,34+i,radius*2,1,51,.142-i*.0018);
    }
    glow(133,35,20,52,.28);
    glow(141,62,47,50,.12);
    rect(132,34,3,1,53);
    for(let step=0;step<5;step++){
      const i=Math.floor(mod(t*5+step*4,20));
      const x=127+Math.round(Math.sin(i*.62+step));
      rect(x,54-i,1,2,53,(20-i)*.012);
    }
  }
  function stage(t){
    // The in-game T1 block is a development marker. This low riser is
    // drawn for the website using only the café's wine and brass swatches.
    rect(260,97,53,6,1);
    rect(263,103,47,1,1);
    rect(264,90,45,11,36);
    rect(261,92,51,9,36);
    rect(259,95,55,5,36);
    rect(260,94,53,4,43);
    rect(262,92,49,5,43);
    rect(264,91,45,4,43);
    rect(265,91,43,1,45);
    rect(262,97,49,1,44);
    rect(262,98,49,1,50);
    rect(264,99,45,2,38);
    rect(268,101,37,1,37);
    for(let i=0;i<49;i++){
      const w=2+Math.floor(i*.46);
      rect(286-w,46+i,2*w,1,53,.13-i*.0005);
    }
    rect(285,0,2,41,1);
    rect(283,40,6,3,16);
    rect(281,42,10,3,17);
    rect(280,44,12,2,2);
    rect(282,46,8,1,52);
    glow(286,46,11,53,.34);
    glow(286,70,30,51,.14);
    shade(286,94,10);
    actor('lead.sax',t,286,95);
    // A few motes in the stage light. The musician's own pose sets the rhythm.
    for(let i=0;i<7;i++){
      const x=286+Math.round(11*Math.sin(i*9+t*.52));
      const y=85-Math.floor(mod(i*7+t*1.7,30));
      rect(x,y,1,1,53,.17+.11*Math.sin(i+t*2));
    }
  }
  // A visit starts mid-service or on a break. The worker always walks
  // to the next position, with a continuous route back to the machine.
  const machine=126,restPoint=231,speed=19,route=[];
  const stools=[156,179,203];
  const stops=[137,160,184];
  const openSeats=[0,1,2].filter(index=>index!==vacant);
  const arrivals=[];
  let cursor=0,lastX=machine;
  function beat(pose,seconds,x=lastX){
    const task={pose,at:cursor,end:cursor+seconds,startX:lastX,x,dir:x<lastX?-1:1};
    cursor+=seconds;
    route.push(task);
    lastX=x;
    return task;
  }
  function go(x){beat('walk',Math.abs(x-lastX)/speed,x)}
  const orders=shuffle(openSeats.slice());
  for(const [j,n] of orders.entries()){
    beat('brew',2.45);
    go(stops[n]);
    arrivals[n]=beat('serve',1.8).at+.46;
    if(j<orders.length-1)go(machine);
  }
  go(restPoint);
  const rest=beat('rest',2*clips.rest.frames.length/clips.rest.fps);
  go(machine);
  const shift=cursor;
  const start=shuffle([-1,...orders].filter(id=>id!==previousVisit.start))[0];
  const initialTime=start<0?rest.at+Math.random()*2.2:arrivals[start]+Math.random()*.6;
  try{
    sessionStorage.setItem('cafe.cast.v2',JSON.stringify({
      fronts,seatTones,fabrics,streetTones,coats,firstModel,listener,vacant,start,soloTone,soloSuit,encore
    }));
  }catch{}
  function service(t){
    const time=mod(t+initialTime,shift);
    const task=route.find(step=>time<step.end)||route[0];
    const dt=time-task.at;
    const x=task.startX+(task.x-task.startX)*dt/(task.end-task.at);
    const y=91+Math.max(0,Math.min(3,(x-218)*.2));
    if(x>=226)shade(Math.round(x),95,8);
    actor('bartender.'+task.pose,dt,x,y,task.dir);
    return time;
  }
  function cup(x,age){
    rect(x-3,72,7,1,30);
    rect(x-2,69,4,3,53);
    rect(x-1,69,2,1,7);
    rect(x+2,70,1,1,29);
    rect(x-2,71,1,1,28);
    if(age>=6)return;
    for(let i=0;i<2;i++){
      const drift=mod(age*7+4*i,9);
      const px=x+Math.round(Math.sin(drift*.7+i));
      rect(px,67-Math.floor(drift),1,2,53,(1-drift/9)*.35);
    }
  }
  const narrowView=matchMedia('(max-width:570px)');
  function counter(t,active){
    // The top of Dani’s counter sheet contains the machine. This split
    // puts it on the rear wall, with the work lane in front of it.
    g.drawImage(bar,0,0,112,23,108,50,112,23);
    const orderTime=service(t);
    g.drawImage(bar,0,23,112,24,108,73,112,24);
    if(active)actor('bar.notes',t,205,64);
    else g.drawImage(radio,205,64);
    for(const [n,x] of stools.entries()){
      shade(x-8,100,10);
      actor('bar.highStool',0,x,100);
      if(!openSeats.includes(n))continue;
      const guest=seated[n],age=mod(orderTime-arrivals[n],shift);
      const sip=mod(age-1.42,6.9+guest.phase*.45);
      const drinking=age<shift-2.2 && sip<1;
      if(!drinking && age<shift-2.2)cup(stops[n],age);
      actor(guest.key+(drinking?'sip':'sit')+guest.kind,sip,x,100);
    }
    function stand(person,x,y,dir){
      shade(x,y,8);
      actor(person.idle,t+person.phase,x,y,dir);
    }
    if(doubleAct){
      stand(audience[0],249,103,1);
      stand(audience[1],267,104,-1);
    }else stand(audience[0],255,102,1);
    if(showLeftPair){
      stand(talk[0],29,98,1);
      stand(talk[1],48,101,-1);
    }else stand(talk[0],35,100,1);
    // The entrance is outside the phone crop, including its walking lane.
    if(narrowView.matches)return;
    const step=mod(t+waiting.phase*2.7,14),side=step<7?1:-1;
    const pos=Math.min(1,(step%7)/3.45);
    const px=Math.round(68+45*(side===1?pos:1-pos));
    if(pos<1){
      shade(px,103,7);
      actor(waiting.key+'inside'+waiting.kind,t,px,103,side);
    }else stand(waiting,px,103,side);
  }
  function paint(t,flash=0){
    street(t,flash);
    g.drawImage(wall,0,0);
    lamps(t);
    stage(t);
    counter(t,menu.classList.contains('audible'));
  }
  const waterfront=makeWaterfront(walkers,sprites,palette);
  let elapsed=0,previous=0,nextFrame=0;
  let seeRoom=true,seeRiver=true;
  const playing=()=>!document.hidden && !root.classList.contains('paused') && !document.querySelector('dialog[open]');
  function draw(){
    const flash=waterfront.update(elapsed);
    if(seeRiver)waterfront.render(elapsed);
    if(seeRoom)paint(elapsed,flash);
  }
  function tick(now){
    if(!playing() || (!seeRoom&&!seeRiver)){previous=0;nextFrame=0;return}
    if(!previous || now-previous>=1000/24-1){
      if(previous)elapsed+=Math.min(.15,(now-previous)/1000);
      previous=now;
      draw();
    }
    nextFrame=requestAnimationFrame(tick);
  }
  function refresh(){
    if(!playing()||(!seeRoom&&!seeRiver)){
      cancelAnimationFrame(nextFrame);
      nextFrame=previous=0;
      wetMix(0);
      hushThunder();
    }else if(!nextFrame)nextFrame=requestAnimationFrame(tick);
  }
  const bank=document.querySelector('#rainy');
  function resize(){waterfront.resize();waterfront.render(elapsed)}
  new ResizeObserver(resize).observe(bank);
  new ResizeObserver(resize).observe(document.querySelector('.mast'));
  narrowView.addEventListener('change',()=>paint(elapsed));
  resize();paint(0);
  room.classList.add('ready');
  new MutationObserver(()=>{draw();refresh()}).observe(root,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>paint(elapsed)).observe(menu,{attributes:true,attributeFilter:['class']});
  if('IntersectionObserver' in window){
    const visible=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.target===room)seeRoom=entry.isIntersecting;
        if(entry.target===bank)seeRiver=entry.isIntersecting;
      }
      draw();refresh();
    },{rootMargin:'64px'});
    visible.observe(room);visible.observe(bank);
  }
  for(const panel of document.querySelectorAll('dialog')){
    new MutationObserver(refresh).observe(panel,{attributes:true,attributeFilter:['open']});
  }
  document.addEventListener('visibilitychange',refresh);
  refresh();
})(cafeArt).catch(error=>{
  document.querySelector('#motion').hidden=true;
  console.warn(error.message);
});
