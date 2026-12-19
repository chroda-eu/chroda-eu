'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
let light = get('theme') === 'light';
let paused = reduce.matches;
const shots = all('.shot');
const viewer = $('#viewer');
const rail = $('.rail');
const nav = $('nav');
// Match the game's browser language rules. Manual choices on this website
// are independent of game saves, and all content can run from a local file.
const localeDetails=new Map(languageList.map(([id,...meta])=>[id,meta]));
const latinAmerica=new Set('419 ar bo br bz cl co cr cu do ec gt hn mx ni pa pe pr py sv us uy ve'.split(' '));
function matchLocale(input){
  if(typeof input!=='string')return '';
  const [base,...flags]=input.toLowerCase().replaceAll('_','-').split('-');
  if(base==='zh'){
    if(flags.includes('hant'))return 'zh_TW';
    if(flags.includes('hans'))return 'zh';
    return flags.some(v=>['tw','hk','mo'].includes(v))?'zh_TW':'zh';
  }
  if(base==='pt')return flags.includes('br')?'pt_BR':'pt';
  if(base==='es')return flags.some(v=>latinAmerica.has(v))?'es_419':'es';
  return localeDetails.has(base)?base:'';
}
let language=[get('locale'),...(navigator.languages||[]),navigator.language].map(matchLocale).find(Boolean)||'en';
const msg=key=>copy[language]?.[key]??copy.en[key]??'';
const direction=()=>language==='ar'?-1:1;
const languagePanel=$('#languages');
// Only request artwork that actually exists. Even a failed localized
// download falls back once to the original English file.
const translatedArt={
  ja:{
    'images/games/oocx_en.jpg':'images/games/oocx_ja.jpg',
    'images/games/oopp_en.jpg':'images/games/oopp_ja.jpg',
    'images/games/oocc_en.jpg':'images/games/oocc_ja.jpg'
  }
};
function setArtwork(image,english){
  const path=translatedArt[language]?.[english]||english;
  image.onerror=path===english?null:()=>{
    image.onerror=null;
    image.src=english;
  };
  if(image.getAttribute('src')!==path)image.src=path;
}
const englishShots=all('.shot img').map(image=>image.getAttribute('src'));
function label(selector, text){
  const control=$(selector);
  control.title=text;
  control.setAttribute('aria-label',text);
}
function languagePicker(){
  const grid=$('.language-grid');
  for(const [id,tag,,name] of languageList){
    const option=document.createElement('button');
    option.type='button';
    option.dataset.locale=id;
    option.lang=tag;
    option.dir='auto';
    option.textContent=name;
    option.addEventListener('click',()=>{
      language=id;
      save('locale',id);
      languagePanel.close();
      translate();
      $('#language').focus({preventScroll:true});
    });
    grid.append(option);
  }
  $('#language').onclick=()=>{
    languagePanel.showModal();
    grid.querySelector('[aria-pressed=true]').focus();
  };
  $('#languages .close').onclick=()=>languagePanel.close();
  languagePanel.onclick=e=>{
    if(e.target!==languagePanel)return;
    const r=languagePanel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)languagePanel.close();
  };
}
languagePicker();
const radio=$('.radio');
const audio=$('#music');
const tune=$('#tune');
const receiver=$('#receiver');
const problem=$('#sound-error');
const stations={
  jazz: {frequency:1150,track:'On Hold for You',file:'on-hold-for-you'},
  blues: {frequency:1260,track:'Whiskey on the Mississippi',file:'whiskey-on-the-mississippi'}
};
let station='jazz';
let wantsMusic=false;
let attempt=0;
function radioLabels(){
  const item=stations[station];
  const broadcast=$('#broadcast');
  const channel=key=>stations[key].frequency+' AM · '+msg(key);
  broadcast.textContent=channel(station);
  broadcast.dataset.alternate=channel(station==='jazz'?'blues':'jazz');
  $('.track').textContent=item.track;
  const text=msg(wantsMusic?'pause':'play');
  label('.listen',text);
  label('#sound',text);
  $('#sound').classList.toggle('playing',wantsMusic);
  label('#shut',msg('close'));
  label('#volume',msg('volume'));
  tune.title=msg('tune');
  tune.setAttribute('aria-label',tune.title+', '+$('#broadcast').textContent);
  radio.classList.toggle('on',wantsMusic);
  radio.dataset.station=station;
  for(const key of all('.stations button'))key.setAttribute('aria-pressed',String(key.dataset.station===station));
  problem.textContent=msg('error');
}
const volume=$('#volume'),rainControl=$('#rain-level');
const rainfall=$('#rain-track'),rumble=$('#thunder'),rainButton=$('#weather');
let context;
const gains=new WeakMap();
function nativeLevel(player,value){
  try{player.volume=value;return Math.abs(player.volume-value)<.001}catch{return false}
}
const canMix=nativeLevel(audio,.1)&&nativeLevel(rainfall,.1)&&nativeLevel(rumble,.08);
function setGain(player,value){
  if(gains.has(player))gains.get(player).gain.value=value;
  else if(canMix)player.volume=value;
}
function mobileMixer(){
  // On phones with fixed media volume, set all gains before connecting.
  if(!context){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)throw new Error('Adjustable sound is unavailable.');
    context=new Context();
    for(const element of [audio,rainfall,rumble]){
      const source=context.createMediaElementSource(element);
      const gain=context.createGain();
      gain.gain.value=0;
      source.connect(gain).connect(context.destination);
      gains.set(element,gain);
    }
  }
  return context.resume();
}
const channels=[
  {button:rainButton,level:rainControl,knob:$('#rain-knob')},
  {button:$('#sound'),level:volume,knob:$('#music-knob')}
];
function readLevel(control){
  const value=Number(control.value);
  const {button,knob}=channels.find(item=>item.level===control);
  knob.value=control.value;
  button.parentElement.style.setProperty('--angle',value*2.8+'deg');
  for(const slider of [control,knob]){
    slider.nextElementSibling.textContent=value+'%';
    slider.setAttribute('aria-valuetext',value+'%');
  }
  return value/100;
}
// Silence is a player choice. Section changes and background pauses are not.
const mutedAudio=new Set((get('mutedAudio')||'').split(' ').filter(Boolean));
const soundChoice=$('#sound-choice');
let waitingForMusic=false,radioMode='scene',inCafe=false;
let radioTimer=0,musicFade=0,musicMix=0,musicLevel=readLevel(volume);
function soundHint(){
  const blocked=waitingForRain||(inCafe&&waitingForMusic);
  soundChoice.hidden=mutedAudio.size>0||!blocked||
    radioMode==='manual'||rainMode==='manual';
}
function rememberAudio(channel,on){
  if(on)mutedAudio.delete(channel);
  else mutedAudio.add(channel);
  save('mutedAudio',[...mutedAudio].join(' '));
  if(!on)clearTimeout(radioTimer);
  soundHint();
}
rainControl.value='10';
let rainMode='scene';
let inRainyHours=null,rainActive=false,waitingForRain=false;
// For links into the catalogue, let the browser finish restoring scroll
// before deciding whether the café is on screen.
let restoringPosition=['#games','#about','#press'].includes(location.hash);
let rainAttempt=0,rainFade=0,envelope=0,stormGain=1,rainLevel=readLevel(rainControl);
function wantsRain(){
  return !document.hidden&&(rainMode==='manual'||
    (rainMode==='scene'&&inRainyHours&&(!mutedAudio.size||rainActive)));
}
function rainLabels(){
  const enabled=wantsRain();
  const playing=rainActive&&enabled&&!rainfall.paused;
  label('#weather',msg(playing?'rainOff':'rainOn'));
  label('#rain-level',msg('rainVolume'));
  rainButton.classList.toggle('playing',playing);
  rainButton.classList.toggle('ready',Boolean(enabled&&!playing&&(waitingForRain||rainActive)));
  soundHint();
}
function mixWeather(){
  const level=rainLevel*envelope;
  setGain(rainfall,Math.min(1,level*stormGain));
  setGain(rumble,level*.92);
}
function wetMix(intensity){
  const factor=inRainyHours?1+intensity*.36:1;
  if(factor===stormGain)return;
  stormGain=factor;
  if(rainActive)mixWeather();
}
function hushThunder(){
  if(!rumble.paused)rumble.pause();
}
function stopRain(ready=false){
  ++rainAttempt;
  cancelAnimationFrame(rainFade);
  rainFade=0;
  envelope=0;
  rainActive=false;
  waitingForRain=ready;
  rainfall.pause();
  hushThunder();
  rainLabels();
}
// Fade from the current gain, including when a scroll reverses halfway.
// The user's chosen volume and both dial positions never change here.
function fadeRain(to,duration){
  cancelAnimationFrame(rainFade);
  const from=envelope,start=performance.now();
  function frame(now){
    const t=Math.max(0,Math.min(1,(now-start)/duration));
    envelope=from+(to-from)*t*t*(3-2*t);
    mixWeather();
    rainFade=t<1?requestAnimationFrame(frame):0;
    if(t===1&&to===0)stopRain();
  }
  frame(start);
}
async function startRain(gesture=false){
  if(!wantsRain())return;
  // A blocked start leaves the invitation pending across tab and section
  // changes. Only the sound controls can accept it.
  if(waitingForRain&&!gesture){rainLabels();return}
  if(rainActive){
    rainLabels();
    if(envelope<1)fadeRain(1,650);
    return;
  }
  if(!canMix&&!gesture&&!context){waitingForRain=true;rainLabels();return}
  const token=++rainAttempt;
  waitingForRain=false;
  rainActive=true;
  rainLabels();
  try{
    // Call play in the activation event itself, also on phones that
    // need a Web Audio gain node to keep the opening quiet.
    const mixer=canMix?null:mobileMixer();
    mixWeather();
    if(!rainfall.getAttribute('src')||rainfall.error)rainfall.src='audio/rain.mp3';
    const playback=rainfall.play();
    if(mixer)await Promise.all([mixer,playback]);
    else await playback;
    if(token!==rainAttempt||!wantsRain())return;
    rainLabels();
    fadeRain(1,gesture?470:850);
  }catch(error){
    if(token!==rainAttempt)return;
    stopRain(error.name==='NotAllowedError');
    if(!waitingForRain)console.warn('Rain unavailable:',error.name);
  }
}
function rainSection(inside){
  if(restoringPosition||inRainyHours===inside)return;
  inRainyHours=inside;
  if(!inside)wetMix(0);
  if(rainMode!=='scene'||document.hidden)return;
  if(inside)startRain();
  else{
    rainLabels();
    if(rainActive)fadeRain(0,1250);
  }
}
function thunderSound(){
  if(!inRainyHours||!wantsRain()||!rainActive||rainfall.paused||paused||rumble.readyState<2)return;
  // A delayed download must not produce an extra rumble after the strike.
  mixWeather();
  rumble.currentTime=0;
  rumble.play().catch(()=>{});
}
function chooseRain(on){
  rainMode=on?'manual':'muted';
  rememberAudio('rain',on);
  if(!on){stopRain();return}
  if(!rainLevel){rainControl.value='10';rainLevel=readLevel(rainControl)}
  startRain(true);
}
rainButton.onclick=()=>chooseRain(!(rainActive&&wantsRain()&&!rainfall.paused));
rainControl.oninput=()=>{
  rainLevel=readLevel(rainControl);
  if(rainActive)mixWeather();
};
rainControl.onchange=()=>chooseRain(rainLevel>0);
// Auto-start only while the café is the active section. A radio started
// by the player stays on until they pause it, even outside Rainy Hours.
function canCueRadio(){
  return inCafe&&!document.hidden&&radioMode==='scene'&&!mutedAudio.size&&musicLevel>0;
}
function fadeMusic(to,duration){
  cancelAnimationFrame(musicFade);
  const from=musicMix,start=performance.now();
  function frame(now){
    const t=Math.max(0,Math.min(1,(now-start)/duration));
    musicMix=from+(to-from)*t*t*(3-2*t);
    setGain(audio,musicLevel*musicMix);
    musicFade=t<1?requestAnimationFrame(frame):0;
    if(t===1&&to===0)setPlaying(false);
  }
  frame(start);
}
async function setPlaying(play,gesture=false){
  const automatic=radioMode==='scene';
  if(play&&automatic&&!canCueRadio())return;
  clearTimeout(radioTimer);
  cancelAnimationFrame(musicFade);
  const token=++attempt;
  waitingForMusic=false;
  problem.hidden=true;
  if(play&&!canMix&&!gesture&&!context){
    waitingForMusic=true;
    soundHint();
    return;
  }
  wantsMusic=play;
  radioLabels();
  soundHint();
  if(!play){
    audio.pause();
    musicMix=0;
    setGain(audio,0);
    return;
  }
  try{
    if(!musicLevel){volume.value='10';musicLevel=readLevel(volume)}
    const mixer=canMix?null:mobileMixer();
    musicMix=automatic?0:1;
    setGain(audio,musicLevel*musicMix);
    if(audio.dataset.channel!==station||audio.error){
      audio.src='audio/'+stations[station].file+'.mp3';
      audio.dataset.channel=station;
    }
    const playback=audio.play();
    if(mixer)await Promise.all([mixer,playback]);
    else await playback;
    if(token!==attempt)return;
    if(automatic){
      if(!canCueRadio()){setPlaying(false);return}
      fadeMusic(1,1100);
    }
  }catch(error){
    if(token!==attempt)return;
    setPlaying(false);
    waitingForMusic=automatic&&error.name==='NotAllowedError';
    problem.hidden=waitingForMusic;
    soundHint();
  }
}
function radioSection(inside){
  if(restoringPosition||inside===inCafe)return;
  inCafe=inside;
  clearTimeout(radioTimer);
  soundHint();
  if(radioMode!=='scene')return;
  if(!inside){
    if(wantsMusic&&musicMix>0)fadeMusic(0,850);
    else if(wantsMusic)setPlaying(false);
  }else if(canCueRadio()){
    if(wantsMusic)fadeMusic(1,750);
    // Passing through on a jump to Games should not start a track.
    else radioTimer=setTimeout(()=>{
      if(canCueRadio()&&!waitingForRain&&!waitingForMusic&&!wantsMusic)setPlaying(true);
    },350);
  }
}
function chooseMusic(on){
  radioMode=on?'manual':'muted';
  rememberAudio('radio',on);
  setPlaying(on,true);
}
volume.oninput=()=>{
  musicLevel=readLevel(volume);
  setGain(audio,musicLevel*musicMix);
};
volume.onchange=()=>{if(!musicLevel)chooseMusic(false)};
audio.onplaying=()=>{
  if(!wantsMusic){audio.pause();return}
  problem.hidden=true;
  radio.classList.add('audible');
};
audio.onpause=()=>{
  if(audio.paused&&wantsMusic&&!document.hidden)chooseMusic(false);
};
for(const event of ['pause','waiting','ended','error']){
  audio.addEventListener(event,()=>radio.classList.remove('audible'));
}
audio.onerror=()=>{
  if(!audio.getAttribute('src')||!wantsMusic)return;
  setPlaying(false);
  problem.hidden=false;
};

// Retry blocked playback directly within the button gesture. Ordinary
// clicks, including language changes, never answer the sound prompt.
$('#sound-enable').onclick=()=>{
  if(mutedAudio.size||!inRainyHours)return;
  if(!rainActive&&rainMode==='scene')startRain(true);
  if(canCueRadio()&&!wantsMusic)setPlaying(true,true);
};
$('#stay-muted').onclick=()=>{
  chooseRain(false);
  chooseMusic(false);
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    stopRain(waitingForRain);
    radioSection(false);
    if(wantsMusic)setPlaying(false);
  }else{
    wayfinding();
    if(!rainActive&&wantsRain())startRain();
  }
});

// The rotary controls and the radio's full sliders edit the same values.
for(const {button,level,knob} of channels){
  const mixer=button.parentElement;
  let drag=null,ignoreClick=false,hide;
  function show(){
    clearTimeout(hide);
    mixer.classList.remove('dismissed');
    mixer.classList.add('peek');
    hide=setTimeout(()=>mixer.classList.remove('peek'),2550);
  }
  function dismiss(){
    clearTimeout(hide);
    mixer.classList.remove('peek');
    mixer.classList.add('dismissed');
  }
  function adjust(value,commit=false){
    level.value=String(Math.max(0,Math.min(100,Math.round(value))));
    level.oninput();
    if(commit)level.onchange();
    show();
  }
  knob.oninput=()=>adjust(knob.value);
  knob.onchange=()=>adjust(knob.value,true);
  mixer.onpointerenter=()=>mixer.classList.remove('dismissed');
  mixer.onpointerleave=event=>{
    if(event.pointerType==='mouse'&&!drag)mixer.classList.remove('peek');
  };
  mixer.onfocusin=()=>mixer.classList.remove('dismissed');
  mixer.onfocusout=event=>{if(!mixer.contains(event.relatedTarget))dismiss()};
  mixer.onkeydown=event=>{
    if(event.key==='Escape'){button.focus({preventScroll:true});dismiss();return}
    if(event.target!==button)return;
    const n=Number(level.value);
    const next={ArrowDown:n-5,ArrowLeft:n-5,ArrowUp:n+5,ArrowRight:n+5,Home:0,End:100};
    if(Object.hasOwn(next,event.key)){
      event.preventDefault();
      adjust(next[event.key],true);
    }
  };
  button.onpointerdown=event=>{
    if(event.button!==0||!event.isPrimary)return;
    ignoreClick=false;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,start:Number(level.value),moved:false};
    button.setPointerCapture(event.pointerId);
  };
  button.onpointermove=event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const x=event.clientX-drag.x,y=drag.y-event.clientY;
    if(!drag.moved&&Math.hypot(x,y)<5)return;
    drag.moved=true;
    mixer.classList.add('adjusting');
    adjust(drag.start+(Math.abs(y)>Math.abs(x)?y:x)*.67);
  };
  button.onpointerup=event=>{
    if(!drag||drag.id!==event.pointerId)return;
    if(drag.moved){
      ignoreClick=true;
      level.onchange();
      show();
    }
    drag=null;
    mixer.classList.remove('adjusting');
  };
  button.onlostpointercapture=()=>{
    if(drag?.moved)adjust(drag.start);
    drag=null;
    mixer.classList.remove('adjusting');
  };
  button.addEventListener('click',event=>{
    if(ignoreClick&&event.detail){event.stopImmediatePropagation();ignoreClick=false;return}
    ignoreClick=false;
    show();
  },true);
  document.addEventListener('pointerdown',event=>{if(!mixer.contains(event.target))dismiss()});
}
function openTuner(open){
  if(!open&&receiver.hidden)return;
  receiver.hidden=!open;
  tune.setAttribute('aria-expanded',String(open));
  if(mobileRadio.matches)scheduleNav();
  else if(open&&!radioHome.classList.contains('floating')){
    // Leave the close button visible when the player was opened mid-scroll.
    const edge=receiver.getBoundingClientRect().top;
    const top=header.getBoundingClientRect().bottom+12;
    if(edge<top)window.scrollBy({top:edge-top,behavior:'instant'});
  }
}
$('#sound').onclick=$('.listen').onclick=()=>chooseMusic(!wantsMusic);
tune.onclick=()=>openTuner(receiver.hidden);
$('#shut').onclick=()=>{openTuner(false);tune.focus()};
for(const key of all('.stations button')){
  key.onclick=()=>{
    if(station===key.dataset.station)return;
    station=key.dataset.station;
    if(wantsMusic)chooseMusic(true);
    else radioLabels();
  };
}
document.addEventListener('click',e=>{if(!radio.contains(e.target))openTuner(false)});
radio.addEventListener('focusout',e=>{if(e.relatedTarget && !radio.contains(e.relatedTarget))openTuner(false)});
radio.addEventListener('keydown',e=>{if(e.key==='Escape'){openTuner(false);tune.focus()}});
function controls(){
  root.classList.toggle('light',light);
  root.classList.toggle('paused',paused);
  if(paused)rumble.pause();
  scheduleNav();
  label('#display',msg('display'));
  $('#motion span').textContent=msg(paused?'resume':'freeze');
  $('#theme span').textContent=msg(light?'dark':'light');
}
const jacket=$('#sleeve');
const filters=$('.filters'),shelf=$('.shelf');
let choices=all('.filters button'),sleeves=all('.game');
function showRecord(link){
  setArtwork(jacket,link.dataset.cover);
  for(const record of sleeves)record.classList.toggle('selected',record===link);
}
function pickSeries(button){
  for(const option of choices)option.setAttribute('aria-pressed',String(option===button));
  let n=0;
  for(const item of sleeves){
    item.hidden=item.dataset.family!==button.dataset.key;
    if(item.hidden)continue;
    item.querySelector('.number').textContent=String(++n).padStart(2,'0');
    if(n===1)showRecord(item);
  }
  shelf.classList.toggle('long-series',n>5);
  $('.turntable').dataset.series=button.dataset.key;
}
function bindCatalogue(){
  for(const choice of choices)choice.onclick=()=>pickSeries(choice);
  for(const record of sleeves){
    record.onpointerenter=()=>showRecord(record);
    record.onfocus=()=>showRecord(record);
  }
  pickSeries(choices.find(b=>b.getAttribute('aria-pressed')==='true')||choices[0]);
}
bindCatalogue();

// Use the existing games feed on the website. The HTML is also a complete
// catalogue for local files, slow connections and unavailable feeds.
async function loadCatalogue(){
  const response=await fetch('js/games.json');
  if(!response.ok)return;
  const groups=(await response.json()).filter(group=>group.titles.length);
  if(!groups.length)return;
  const byName=new Map(choices.map(b=>[b.dataset.nameEn||b.textContent,b]));
  const byURL=new Map(sleeves.map(a=>[a.href,a]));
  const buttons=[],records=[];
  for(const [index,group] of groups.entries()){
    const button=byName.get(group.franchise)||document.createElement('button');
    if(!button.textContent)button.textContent=group.franchise;
    button.dataset.key=index;
    buttons.push(button);
    for(const game of group.titles){
      const url='https://store.playstation.com/concept/'+game.concept+'/';
      const link=byURL.get(url)||sleeves[0].cloneNode(true);
      link.href=url;
      link.dataset.family=index;
      link.dataset.cover=game.image;
      if(game.image_ja)translatedArt.ja[game.image]=game.image_ja;
      const title=game.title.replace(group.franchise+': ','');
      const name=link.querySelector('strong');
      if(name.dataset.nameJa)name.dataset.nameEn=title;
      name.textContent=language==='ja'&&name.dataset.nameJa?name.dataset.nameJa:title;
      link.querySelector('small').textContent=button.textContent;
      records.push(link);
    }
  }
  const same=(a,b)=>a.length===b.length&&a.every((node,i)=>node===b[i]);
  if(same(buttons,choices)&&same(records,sleeves))return;
  choices=buttons;
  sleeves=records;
  filters.replaceChildren(...choices);
  shelf.replaceChildren(...sleeves);
  bindCatalogue();
}
if(location.protocol!=='file:')loadCatalogue().catch(()=>{/* Keep the inline catalogue. */});
function translate(){
  const [tag,short,nativeName]=localeDetails.get(language);
  // Respect an explicit menu choice even if the browser usually translates
  // foreign pages. Automatic visitors can still translate the page themselves.
  if(get('locale'))root.setAttribute('translate','no');
  root.lang=tag;
  document.body.lang=tag;
  root.dataset.locale=tag;
  root.dir=direction()<0?'rtl':'ltr';
  document.title='chroda.eu — Rainy Hours · '+msg('playstation');
  $('meta[name=description]').content=msg('intro')+' '+msg('plans');
  for(const node of all('[data-text]'))node.textContent=msg(node.dataset.text);
  for(const node of all('[data-name-ja]')){
    node.dataset.nameEn??=node.textContent;
    node.textContent=language==='ja'?node.dataset.nameJa:node.dataset.nameEn;
  }
  for(const option of all('.language-grid button')){
    option.setAttribute('aria-pressed',String(option.dataset.locale===language));
  }
  for(const a of all('#follow a')){
    const title=a.querySelector('[data-text]').textContent;
    const store=a.querySelector('.compact-label').textContent;
    a.setAttribute('aria-label',title.includes(store)?title:title+' · '+store);
  }
  showRecord($('.game.selected'));
  $('#language span').textContent=short;
  label('#language',msg('language')+' · '+nativeName);
  label('#menu',msg('menu'));
  nav.setAttribute('aria-label',msg('main'));
  $('.filters').setAttribute('aria-label',msg('series'));
  label('#viewer .close',msg('close'));
  label('#languages .close',msg('close'));
  radioLabels();
  rainLabels();
  for(const node of all('[data-dir]')){
    node.setAttribute('aria-label',msg(node.dataset.dir==='1'?'next':'prev'));
  }
  shots.forEach((shot,i)=>{
    const image=shot.querySelector('img');
    setArtwork(image,englishShots[i]);
    image.alt=msg(shot.dataset.photo);
    shot.setAttribute('aria-label',shot.querySelector('.legend').textContent);
    shot.setAttribute('aria-haspopup','dialog');
  });
  controls();
}
const displayButton=$('#display'),displayOptions=$('#display-options');
const appearance=$('.appearance');
function showDisplay(open){
  displayOptions.hidden=!open;
  displayButton.setAttribute('aria-expanded',String(open));
}
displayButton.onclick=event=>{
  const opening=displayOptions.hidden;
  showDisplay(opening);
  if(opening&&event.detail===0)$('#theme').focus({preventScroll:true});
};
appearance.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||displayOptions.hidden)return;
  showDisplay(false);
  displayButton.focus({preventScroll:true});
});
appearance.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!appearance.contains(event.relatedTarget))showDisplay(false);
});
document.addEventListener('click',event=>{
  if(!displayOptions.hidden&&!appearance.contains(event.target))showDisplay(false);
});
$('#theme').onclick=()=>{light=!light;save('theme',light?'light':'dark');controls()};
$('#motion').onclick=()=>{paused=!paused;controls()};
reduce.addEventListener('change',()=>{paused=reduce.matches;controls()});
function menu(show){
  nav.classList.toggle('open',show);
  nav.inert=false;
  scheduleNav();
  $('#menu').setAttribute('aria-expanded',String(show));
}
$('#menu').onclick=event=>{
  const opening=!nav.classList.contains('open');
  menu(opening);
  if(opening && event.detail===0)nav.querySelector('a').focus({preventScroll:true});
};
nav.addEventListener('focusout',event=>{
  if(event.relatedTarget && !nav.contains(event.relatedTarget) && event.relatedTarget!==$('#menu'))menu(false);
});
matchMedia('(max-width:830px)').addEventListener('change',()=>menu(false));
document.addEventListener('click',event=>{if(!event.target.closest('#menu'))menu(false)});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && nav.classList.contains('open')){menu(false);$('#menu').focus()}
});
// Follow the Rainy Hours sections with the same two destinations, with
// short store names for tight layouts and full labels for screen readers.
const header=$('header');
const follow=$('#follow');
const bar=$('header .bar'),brand=$('.brand'),tools=$('header .tools');
const originalButtons=$('.pitch .actions');
const library=$('#games');
const inside=$('#inside');
const about=$('#about');
const pairs=all('.pitch .action').map((link,i)=>{
  const docked=link.cloneNode(true);
  const caption=document.createElement('span');
  caption.className='compact-label';
  caption.dir='ltr';
  caption.setAttribute('aria-hidden','true');
  caption.textContent=i===0?'Steam':'itch.io';
  docked.append(caption);
  // A decorative moving face belongs to the actual link, so both of its
  // layouts keep the same target, accessible name and keyboard behavior.
  const face=document.createElement('span');
  face.className='moving-face';
  face.setAttribute('aria-hidden','true');
  const long=document.createElement('span'),short=document.createElement('span');
  long.className='long-name';
  short.className='short-name';
  for(const part of link.children)long.append(part.cloneNode(true));
  short.append(link.firstElementChild.cloneNode(true),caption.cloneNode(true));
  face.append(long,short);
  docked.append(face);
  follow.append(docked);
  return {link,docked,face,long,short};
});
const unit=t=>Math.max(0,Math.min(1,t));
function smooth(t){const u=unit(t);return u*u*(3-2*u)}
const blend=(a,b,t)=>a+(b-a)*t;
// Use the original dimensions whenever there is room on BOTH sides.
// Localized labels can be much longer than their English equivalents.
function fitsFullPair(area,edge){
  if(innerWidth<=770||area.height>edge-10)return false;
  const [a,b]=pairs.map(({link})=>link.getBoundingClientRect());
  const span=Math.max(a.right,b.right)-Math.min(a.left,b.left);
  const side=Math.max(brand.getBoundingClientRect().width,tools.getBoundingClientRect().width);
  return span+2*(side+8)<=bar.getBoundingClientRect().width;
}
let previousDock=0,previousFrame=0,wasVisible=false;
function dockLinks(edge,visible){
  const area=originalButtons.getBoundingClientRect();
  const stacked=area.height>85;
  const start=edge+(stacked?28:38);
  // Finish as the last button's centre reaches the centre of the bar.
  const lastHeight=stacked?pairs[1].link.getBoundingClientRect().height:area.height;
  const end=edge/2-area.height+lastHeight/2;
  const skip=reduce.matches;
  const target=!visible?0:skip?Number(area.bottom<=edge+1):unit((start-area.top)/(start-end));
  // Track fine touch scrolling directly. Limit the distance per frame for
  // wheel steps that would otherwise skip the entire handoff in one jump.
  const now=performance.now();
  const maxStep=Math.min(34,Math.max(4,now-previousFrame))/190;
  const animate=visible&&wasVisible&&!skip&&!nav.classList.contains('open');
  const progress=animate?previousDock+Math.max(-maxStep,Math.min(maxStep,target-previousDock)):target;
  previousDock=progress;
  previousFrame=now;
  wasVisible=visible;
  if(Math.abs(target-progress)>.0001)scheduleNav();
  const following=progress>0,moving=following&&progress<1&&!nav.classList.contains('open');
  if(following!==header.classList.contains('following')){
    if(following&&!nav.classList.contains('open')){
      const bounds=nav.getBoundingClientRect();
      if(bounds.width)header.style.setProperty('--nav-end',(direction()>0?root.clientWidth-bounds.right:bounds.left)+'px');
    }
    header.classList.toggle('following',following);
    // The menu button stays in both layouts on touch-width screens.
    if(!following&&innerWidth>830)menu(false);
  }
  const aligned=following&&fitsFullPair(area,edge);
  header.classList.toggle('aligned',aligned);
  header.classList.toggle('docking',moving);
  nav.inert=moving&&!nav.classList.contains('open');
  originalButtons.classList.toggle('moved',following);
  if(!moving){
    if(header.style.getPropertyValue('--arrival'))header.style.removeProperty('--arrival');
    return;
  }
  header.style.setProperty('--arrival',smooth(progress).toFixed(4));
  if(aligned){
    // Full-size buttons only travel vertically. Keep their real icons,
    // type, hit targets, gap and borders intact throughout the handoff.
    header.style.setProperty('--slide',((start-end)*(1-progress))+'px');
    return;
  }
  // Finish narrowing before the row can reach the menu and volume dials.
  // Each button tracks its own row, then stops at the bar's centre line.
  const shrink=smooth(progress/(stacked?.38:.55));
  const top=blend(start,end,progress);
  const condensed=shrink>=.14;
  const dimensions=pairs.map(({link,docked})=>({
    origin:link.getBoundingClientRect(),target:docked.getBoundingClientRect(),
    icon:condensed?null:link.firstElementChild.getBoundingClientRect(),
    text:condensed?null:getComputedStyle(link)
  }));
  for(const [i,item] of pairs.entries()){
    const {origin:a,target:b,icon,text}=dimensions[i];
    const x1=b.left+b.width/2,y1=b.top+b.height/2;
    const x=blend(a.left+a.width/2,x1,shrink);
    const y=Math.max(y1,top+a.top-area.top+a.height/2);
    const width=blend(a.width,b.width,shrink),height=blend(a.height,b.height,shrink);
    const style=item.face.style;
    style.width=width+'px';
    style.height=height+'px';
    style.transform='translate(-50%,-50%) translate('+(x-x1)+'px,'+(y-y1)+'px)';
    // A scroll can stop on any frame. Show only one legible caption,
    // keeping the source line breaks until the short name takes over.
    item.long.hidden=condensed;
    item.short.hidden=!condensed;
    if(!condensed){
      const label=item.long.style;
      label.width=(a.width-2)+'px';
      label.fontSize=text.fontSize;
      label.paddingInline=text.paddingInlineStart;
      label.gap=text.columnGap;
      label.transform='translate(-50%,-50%) scale('+Math.min(1,width/a.width,height/a.height)+')';
      item.long.firstElementChild.style.width=icon.width+'px';
      item.long.firstElementChild.style.height=icon.height+'px';
    }
  }
}
const mobileRadio=matchMedia('(max-width:680px), (max-width:1100px) and (max-height:460px)');
const radioHome=$('.radio-home'),sceneTools=$('.scene-tools');
let radioDocked=null,radioSnap=null;
function followRadio(edge,cafeBottom,overGame){
  const home=radioHome.getBoundingClientRect();
  const slot=cafeBottom-12-home.height;
  const visible=overGame&&cafeBottom>edge;
  const limit=Math.min(innerHeight-20-home.height,slot);
  let y=Math.min(home.top+scrollY,limit);
  let atHome=scrollY<=0||home.top>=limit;
  if(visible&&mobileRadio.matches){
    // Scroll with “Step inside” until the capsule reaches the top quarter
    // and its entire space below the café fits. Release at the lower edge.
    const ready=home.top<=innerHeight/4&&cafeBottom<=innerHeight;
    const dock=scrollY>0&&(radioDocked?slot+home.height<=innerHeight:ready);
    // On short screens the original spot can scroll behind the header.
    // Start the slide at that edge without pinning over the café text.
    const origin=Math.max(home.top,edge-home.height);
    const now=performance.now();
    if(reduce.matches||paused||document.hidden)radioSnap=null;
    else if(radioDocked!==null&&dock!==radioDocked){
      const from=radioHome.classList.contains('floating')?radio.getBoundingClientRect().top:origin;
      radioSnap={from,start:now};
    }
    radioDocked=dock;
    y=dock?slot:origin;
    if(radioSnap){
      // Track the destination during a swipe without restarting the slide.
      const t=unit((now-radioSnap.start)/260);
      y=blend(radioSnap.from,y,smooth(t));
      if(t<1)scheduleNav();
      else radioSnap=null;
    }
    if(!dock&&!radioSnap&&home.bottom<=edge&&!receiver.hidden)openTuner(false);
    atHome=!dock&&!radioSnap&&receiver.hidden&&problem.hidden;
  }else radioSnap=radioDocked=null;
  if(!visible||atHome){
    radioHome.classList.remove('floating','opens-below');
    if(!receiver.hidden&&!visible)openTuner(false);
    return;
  }
  const above=y-edge-24,below=innerHeight-y-home.height-24;
  const reverse=above<320&&below>above;
  radioHome.style.setProperty('--radio-y',y+'px');
  radioHome.style.setProperty('--tuner-room',Math.max(0,reverse?below:above)+'px');
  radioHome.classList.toggle('opens-below',reverse);
  radioHome.classList.add('floating');
}
// The slot also follows changes to the station label, font and language.
new ResizeObserver(([entry])=>{
  const box=entry.target.getBoundingClientRect();
  radioHome.style.setProperty('--player-w',box.width+'px');
  radioHome.style.setProperty('--player-h',box.height+'px');
  scheduleNav();
}).observe(radio);
function wayfinding(){
  const edge=header.getBoundingClientRect().bottom;
  const gamesTop=library.getBoundingClientRect().top;
  const atEnd=scrollY+innerHeight>=root.scrollHeight-3;
  const overGame=gamesTop>Math.max(edge+24,innerHeight*.28)&&!atEnd;
  dockLinks(edge,overGame);
  rainSection(overGame);
  const cursor=edge+Math.max(28,innerHeight*.23);
  const cafeBounds=inside.getBoundingClientRect();
  followRadio(edge,cafeBounds.bottom,overGame);
  const target=atEnd||about.getBoundingClientRect().top<=cursor?'#about':
    gamesTop<=cursor?'#games':cafeBounds.top<=cursor?'#inside':'#rainy';
  radioSection(overGame&&target==='#inside'&&cafeBounds.bottom>edge&&!document.hidden);
  for(const a of all('nav a')){
    const active=a.hash===target;
    a.classList.toggle('active',active);
    if(active)a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  }
}
let navFrame;
function scheduleNav(){
  if(navFrame)return;
  navFrame=requestAnimationFrame(()=>{navFrame=0;wayfinding()});
}
window.addEventListener('scroll',scheduleNav,{passive:true});
window.addEventListener('resize',scheduleNav);
window.addEventListener('pageshow',()=>{
  restoringPosition=false;
  scheduleNav();
});
new ResizeObserver(scheduleNav).observe(document.body);
// None of the controls depend on the height of the skyline, so adjusting
// the waterline for the prompt and wrapped text cannot cause a layout loop.
const bank=$('#rainy'),story=$('.story');
const captions=new ResizeObserver(entries=>{
  for(const entry of entries){
    const key=entry.target===story?'--copy-height':entry.target===soundChoice?'--cue-height':'--radio-height';
    bank.style.setProperty(key,Math.ceil(entry.target.getBoundingClientRect().height)+'px');
  }
});
captions.observe(story);
captions.observe(sceneTools);
captions.observe(soundChoice);
translate();
wayfinding();
let current=0;
function slide(i) {
  current=(i+shots.length)%shots.length;
  const source=shots[current].querySelector('img');
  setArtwork($('#still'),englishShots[current]);
  $('#still').alt=source.alt;
  $('#caption').textContent=source.alt;
  $('#count').textContent=(current+1)+' / '+shots.length;
}
shots.forEach((s,i)=>s.onclick=()=>{slide(i);viewer.showModal()});
for(const button of all('[data-dir]')){
  button.onclick=()=>{
    const dir=Number(button.dataset.dir);
    if(viewer.open){slide(current+dir);return}
    const step=Math.abs(shots[1].offsetLeft-shots[0].offsetLeft);
    const max=rail.scrollWidth-rail.clientWidth;
    const pos=Math.abs(rail.scrollLeft);
    const next=dir>0 && pos>=max-2?0:dir<0 && pos<=2?max:(Math.round(pos/step)+dir)*step;
    rail.scrollTo({left:direction()*next,behavior:reduce.matches?'instant':'smooth'});
  };
}
viewer.onkeydown=event=>{
  if(event.key==='ArrowRight')slide(current+direction());
  if(event.key==='ArrowLeft')slide(current-direction());
};
let touch;
viewer.ontouchstart=e=>{touch=e.touches[0].clientX};
viewer.ontouchend=e=>{const distance=e.changedTouches[0].clientX-touch;if(e.changedTouches.length===1 && Math.abs(distance)>50)slide(current-direction()*Math.sign(distance))};
viewer.querySelector('.close').onclick=()=>viewer.close();
viewer.onclick=e=>{
  if(e.target!==viewer)return;
  const rect=viewer.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)viewer.close();
};
