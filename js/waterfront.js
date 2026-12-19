// A two-dimensional foreground shares the game's palette and dressed actors.
// The illustration behind it is the original PNG, never a flattened video.
function makeWaterfront(people,sprites,ink){
  const scene=document.querySelector('#rainy');
  const mast=scene.querySelector('.mast');
  const sheet=scene.querySelector('#quay');
  const sky=scene.querySelector('.skyline');
  const ctx=sheet.getContext('2d');
  const mod=(a,b)=>a-b*Math.floor(a/b);
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const drops=Array.from({length:650},()=>({
    x:Math.random(),y:Math.random(),depth:Math.random(),speed:.78+Math.random()*.42
  }));
  // One flow per visit. Walkers keep their own gait and spacing, and
  // adjacent umbrella silhouettes never have to pass through each other.
  const direction=Math.random()<.5?-1:1;
  const wind=Math.random(),pace=15+Math.random()*3;
  const journeys=people.map((character,i)=>({
    character,lane:i%2,jitter:(Math.random()-.5)*.4,angle:Math.random()*Math.PI*2
  }));
  // The river is rendered on a coarse grid. Draw once for the cached
  // glass of each lamp so the animation stays cheap on mobile devices.
  const halo=document.createElement('canvas');
  halo.width=halo.height=64;
  const hg=halo.getContext('2d');
  const grad=hg.createRadialGradient(32,32,1,32,32,32);
  grad.addColorStop(0,ink[53]+'db');grad.addColorStop(.15,ink[51]+'7a');
  grad.addColorStop(.5,ink[50]+'39');grad.addColorStop(1,ink[50]+'00');
  hg.fillStyle=grad;hg.fillRect(0,0,64,64);
  let w=0,h=0,ground=0,fall=0,depth=0,scale=0,lamps=[],pulse=[];
  const paused=()=>document.documentElement.classList.contains('paused');
  function resize(){
    const cssW=scene.clientWidth,cssH=scene.clientHeight;
    // Each source pixel is at least one full CSS pixel. Round up the
    // drawing surface and let the scene clip its last pixel at the edges.
    const density=clamp(window.devicePixelRatio||1,1,3);
    scale=clamp(Math.round(cssW/880*density)/density,1,3);
    w=sheet.width=Math.max(1,Math.ceil(cssW/scale));
    h=sheet.height=Math.max(1,Math.ceil(cssH/scale));
    sheet.style.width=w*scale+'px';
    sheet.style.height=h*scale+'px';
    ctx.imageSmoothingEnabled=false;
    ground=Math.round(mast.offsetHeight/scale);
    lamps=w>540?[Math.round(w*.102),Math.round(w*.898)]:[Math.round(w*.087),Math.round(w*.913)];
    fall=clamp(Math.round(cssW/5.15),106,398);
    depth=ground*scale;
    pulse=[];
    if(light)buildStorm();
  }
  function box(x,y,a,b,color,alpha=1){
    ctx.globalAlpha=alpha;
    ctx.fillStyle=ink[color];
    ctx.fillRect(Math.round(x),Math.round(y),a,b);
  }
  function flare(x,y,r,alpha){
    ctx.globalAlpha=alpha;
    ctx.drawImage(halo,x-r,y-r,r*2,r*2);
  }
  // Keep the arc in a break between rooftops. The original drawing's
  // pavement sits at y=417, and its title area changes with the viewport.
  let nextStorm=2.8+Math.random()*1.25,stormStart=-60;
  let intensity=0,light=0,bolt=[],forks=[],cloud;
  const flickers=[0,1].map((_,i)=>({at:1.75+Math.random()*1.5+i*4.2}));
  function buildStorm(){
    const pan=sky.offsetHeight/810/scale;
    const narrow=window.matchMedia('(max-width:570px)').matches;
    const origin=(w-pan*1438)*(narrow?.59:.5);
    const sites=[{x:335,alt:153,sign:-1},{x:900,alt:50,sign:1},{x:1272,alt:170,sign:1}];
    const visible=sites.filter(site=>origin+site.x*pan>23&&origin+site.x*pan<w-23);
    const outer=visible.filter(site=>Math.abs(origin+site.x*pan-w*.5)>w*.21);
    const pool=outer.length?outer:visible;
    const site=pool[Math.floor(Math.random()*pool.length)]||sites[1];
    const x=clamp(Math.round(origin+site.x*pan),22,w-22);
    const y=ground-Math.round(site.alt*pan);
    const reach=clamp(Math.round(pan*(narrow?212:248)),55,ground*.75);
    const y0=Math.max(2,y-reach),x0=clamp(x+Math.round(site.sign*reach*.22),8,w-9);
    cloud={x:x0,y:y0,r:reach,end:x};
    bolt=[[x0,y0]];forks=[];
    // Longer stepped sections and fine tributaries stay fixed for a
    // complete strike. Redrawing random segments each frame causes shimmer.
    const n=19;
    for(let i=1;i<=n;i++){
      const u=i/n,py=Math.round(y0+(y-y0)*u);
      const bend=Math.sin(u*9)*Math.sin(u*Math.PI)*reach*.077;
      const px=i===n?x:Math.round(x0+(x-x0)*u+bend+(Math.random()-.5)*reach*.099);
      bolt.push([px,py]);
      if(i===4||i===9||i===13){
        const dx=(i===9?1:-1)*site.sign*reach*(.65+Math.random()*.54);
        forks.push([[px,py],[px+dx*.055,py+reach*.06],[px+dx*.1,py+reach*.07],
          [px+dx*.09,py+reach*.12],[px+dx*.16,py+reach*.17],[px+dx*.19,py+reach*.24]]);
      }
    }
  }
  function update(t){
    if(paused()){
      light=intensity=0;
      stormStart=-60;
      wetMix(0);
      return 0;
    }
    if(t>=nextStorm){
      stormStart=t;
      nextStorm=t+15+Math.random()*17;
      buildStorm();
      // One onset for the skyline, the two café windows and the preloaded
      // rumble. Missed strikes never queue up after leaving the tab.
      thunderSound();
    }
    const age=t-stormStart;
    const incoming=clamp(1-(nextStorm-t)/2.7,0,1);
    const leaving=clamp(1-(age-2)/6.5,0,1);
    intensity=Math.max(incoming,leaving);
    light=age>=0&&age<2.1?Math.min(1,.38+age/.20)*Math.exp(-Math.max(0,age-.19)*2.12):0;
    wetMix(intensity);
    return light;
  }
  function stroke(segments,amount,weight=1,tone=23){
    ctx.globalAlpha=clamp(amount,0,1);
    ctx.strokeStyle=ink[tone];
    ctx.lineWidth=weight;
    ctx.beginPath();
    for(let i=0;i<segments.length;i++){
      const [x,y]=segments[i];
      if(i)ctx.lineTo(Math.round(x)+.5,Math.round(y)+.5);
      else ctx.moveTo(Math.round(x)+.5,Math.round(y)+.5);
    }
    ctx.stroke();
  }
  function lightning(t){
    if(!cloud||!light||paused())return;
    const {x,y,r,end}=cloud;
    const haze=ctx.createRadialGradient(x,y+r*.25,0,x,y+r*.25,1.9*r);
    haze.addColorStop(0,ink[23]+'bf');
    haze.addColorStop(.48,ink[22]+'6e');
    haze.addColorStop(1,ink[58]+'00');
    ctx.fillStyle=haze;
    ctx.globalAlpha=light*.8;
    ctx.fillRect(0,0,w,ground);
    const power=clamp((1.05-(t-stormStart))/.74,0,1);
    if(power>.01){
      stroke(bolt,power*.13,10);
      stroke(bolt,power*.26,4);
      stroke(bolt,power,1.7);
      for(const fork of forks)stroke(fork,power*.75);
    }
    // Wet rims along the promenade, with a broken echo in the river.
    const span=Math.round(Math.min(w*.33,r*1.05));
    box(end-span,ground-3,span*2,2,23,light*.42);
    box(end-span*.6,ground+2,Math.round(span*1.2),1,22,light*.4);
    for(let i=0;i<51;i++){
      const width=3+(i*19)%17+Math.floor(i*.38);
      const dx=Math.sin(i*12+t*7)*(3+i*.42);
      box(end-width*.5+dx,ground+5+i,width,1,23,light*.72*(1-i/52));
    }
  }
  function bulb(t,id){
    const cycle=flickers[id];
    let dt=t-cycle.at;
    if(dt>.72){
      cycle.at=t+9+Math.random()*18;
      dt=-1;
    }
    if(paused()||dt<0)return 1;
    // A soft dip in one lamp, never a full-screen flash.
    return 1-.64*Math.exp(-Math.pow((dt-.13)/.095,2))-.25*Math.exp(-Math.pow((dt-.43)/.125,2));
  }
  function lamp(x,t,id){
    const y=ground-55;
    const power=bulb(t,id)*(.96+Math.sin(t*1.6)*.024+Math.sin(t*6+x)*.012);
    // Cast iron, a brass collar and warm glass.
    box(x-1,y+7,2,48,16);box(x-2,ground-12,4,12,16);
    box(x-3,ground-3,6,3,1);box(x-4,ground-1,8,1,1);
    box(x-1,y+11,1,31,56);box(x-2,y+11,4,1,48);
    box(x-3,y+8,6,2,1);box(x-4,y,8,8,1);
    box(x-5,y-1,10,2,16);box(x-3,y-3,6,2,16);
    box(x-1,y-5,2,3,16);box(x-3,y+1,6,6,50,power);
    box(x-2,y+2,4,5,53,power);box(x-1,y+1,1,6,30,power);
    flare(x,y+4,25,power);
    flare(x,y+4,12,power*.53);
    flare(x,ground-1,16,.39*power);
    for(let i=0;i<38;i++){
      const n=(i*7)%17;
      const len=2+Math.floor(n/3);
      box(x-len/2+Math.sin(i*21+t*3)*(1+i/11),ground+5+i,len,1,51,power*(38-i)/69);
    }
  }
  function rain(t){
    const clock=t*.55;
    const count=Math.floor(fall*(1+intensity*.63));
    for(let i=0;i<count;i++){
      const d=drops[i%drops.length],near=d.depth>.77;
      const y=mod(h*d.y+clock*(near?280:170)*d.speed,h);
      const x=mod(w*d.x-y*(near?.205:.155)+t*.7,w);
      const strength=(near?.29:.17)*(1+.38*intensity+.52*light);
      const alpha=strength*(.4+d.depth*.6)*(y>ground?.63:1);
      const len=near?4+Math.round(2*intensity):2;
      box(x,y,1,len,23,alpha);
      if(near)box(x+1,y-len,1,len,23,alpha*.8);
    }
  }
  function pedestrian(j,t,i,count){
    const {character,lane,jitter,angle}=j;
    const span=w+76,slot=span/count;
    const drift=Math.min(11,slot*.065)*Math.sin(t*.41+angle);
    const travel=t*pace+drift;
    const pos=mod((i+.5+jitter)*slot+wind*span+travel,span);
    const x=Math.round(direction===1?pos-38:w+38-pos);
    if(x < -26 || x>w+26)return;
    const y=ground+lane*2-1;
    const {frames,fps,x:ox,y:oy}=sprites.get(character.key+'walk'+character.kind);
    const pic=frames[Math.floor((travel/16+character.phase+5)*fps)%frames.length];
    // Feet stay locked to the wet promenade, while the river breaks
    // the upside-down silhouette into interrupted horizontal strokes.
    ctx.save();
    ctx.transform(direction,0,0,-.68,x,ground+6);
    ctx.globalAlpha=.33;
    for(let i=1;i<=oy;i+=3){
      const size=Math.min(3,oy-i+1);
      const drift=Math.round(Math.sin(i*17+t*4)*(1+i/18));
      // Leave slits of water in the reflected coat and umbrella.
      ctx.drawImage(pic,0,oy-i-size+1,pic.width,size,-ox+drift,1-i-size,pic.width,size-.6);
    }
    ctx.restore();
    box(x-8,y,16,1,1,.48);
    ctx.save();
    ctx.transform(direction,0,0,1,x,y);
    ctx.globalAlpha=1;
    ctx.drawImage(pic,-ox,-oy);
    ctx.restore();
  }
  let time=0,shiftY=0;
  function ripple(x,y,phase,amount,opacity){
    const a=1+Math.round(phase*amount),v=Math.max(1,Math.round(a*.18));
    const fade=(1-phase)*opacity,mid=Math.max(2,Math.round(a*.91));
    box(x-mid*.5,y-v,mid,1,23,fade*.65);box(x-mid*.5,y+v,mid,1,23,fade);
    box(x-a,y,Math.ceil(a*.32),1,23,fade);box(x+a*.7,y,Math.ceil(a*.32),1,23,fade);
  }
  function water(t){
    for(let i=0;i<Math.floor(fall*.4);i++){
      const d=drops[i];
      const x=d.x*w;
      const y=ground+9+d.y*Math.min(125,h-ground-10);
      const phase=mod(d.depth*6+t*d.speed,4);
      if(phase<.86)ripple(x,y,phase/.86,4+d.depth*7,.24);
      if(i%2===0)box(x+3*Math.sin(t*.92+i),ground+6+(i*3)%29,20,1,55,.26);
    }
    pulse=pulse.filter(p=>t-p.at<1.6);
    for(const p of pulse){
      const age=t-p.at;
      if(age<=1.2)ripple(p.x,p.y,age/1.2,32,.65);
      if(age>.26)ripple(p.x,p.y,(age-.26)/1.34,25,.4);
    }
  }
  function onWater(ev){
    if(paused()||ev.target.closest('a,button,input,.radio')||(pulse.length && time-pulse.at(-1).at<.19))return;
    const r=sheet.getBoundingClientRect();
    const x=(ev.clientX-r.left)*w/r.width,y=(ev.clientY-r.top)*h/r.height-shiftY;
    if(y>ground+10 && y<h-9)pulse.push({x,y,at:time});
  }
  scene.addEventListener('pointermove',ev=>{if(ev.pointerType!=='touch')onWater(ev)},{passive:true});
  scene.addEventListener('pointerdown',onWater,{passive:true});
  // The illustration, lamps and figures drift together behind the text.
  function render(t){
    time=t;
    const p=paused()?0:clamp(scrollY/Math.max(1,depth),0,1);
    const offset=Math.round(p*clamp(depth*.08,14,39));
    sky.style.transform='translate3d(0,'+offset+'px,0)';
    ctx.clearRect(0,0,w,h);
    ctx.save();
    rain(t*.75);
    shiftY=Math.round(offset/scale);
    ctx.translate(0,shiftY);
    box(0,ground-3,w,2,8);box(0,ground-2,w,6,3);
    box(0,ground,w,1,5);box(0,ground+3,w,2,1);
    for(let x=10;x<w;x+=37)box(x,ground+1,1,2,1,.71);
    lightning(t);
    lamps.forEach((x,id)=>lamp(x,t,id));
    const count=clamp(Math.floor((w+76)/128),2,journeys.length);
    for(let i=0;i<count;i++)pedestrian(journeys[i],t,i,count);
    water(t);
    ctx.restore();
    ctx.globalAlpha=1;
  }
  return {resize,render,update};
}
