'use strict';
const classic = location.pathname.includes('/classic/');
const physical = new URLSearchParams(location.search).get('mode') === 'usb';
const home = classic ? '../home.html' : './home.html';
document.body.classList.add('tablet');
if(physical)document.body.classList.add('tablet-live');
window.setTabletTwin=(expanded)=>{document.body.classList.toggle('tablet-twin-full',!!expanded);document.querySelector('.studio')?.classList.toggle('twin-expanded',!!expanded);requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));};
function measureViewport(){const v=window.visualViewport;document.documentElement.style.setProperty('--tablet-vh',(v?.height||window.innerHeight)+'px');document.documentElement.style.setProperty('--tablet-nav-h',(document.querySelector('.tablet-nav')?.getBoundingClientRect().height||48)+'px');}
window.addEventListener('resize',measureViewport);window.visualViewport?.addEventListener('resize',measureViewport);
const nav = document.createElement('nav');
nav.className = 'tablet-nav';
document.body.prepend(nav);
function button(label, action) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = action;
  nav.append(b);return b;
}
let leaving = false;
window.returnHome = async () => {
  if (leaving) return;
  leaving = true;
  const exitButtons=[...nav.querySelectorAll('button')].filter(b=>b.dataset.tabletSafeExit!==undefined||b.textContent.includes('대문'));
  exitButtons.forEach(b=>b.disabled=true);
  try {if ((await window.tabletLeave?.()) !== false) location.replace(home);}
  catch (e) {alert(e.message);}
  finally {leaving = false;exitButtons.forEach(b=>b.disabled=false);}
};
button(physical?'‹ 대문 · 안전 종료':'‹ 대문', window.returnHome);
if (physical) {
  document.querySelector('.mode').textContent='● 실물 제어';
  for(const id of ['run','judge','distance'])document.getElementById(id)?.classList.add('mode-hidden');
  const runButton=button('▶ 실시간 실행',()=>document.getElementById('real-run').click());runButton.dataset.tabletRun='';runButton.disabled=true;
  button('로봇 연결', () => document.getElementById('hardware').click()).dataset.tabletConnect='';
  button('■ 정지', () => document.getElementById('hw-emergency').click());
  const safeExit=button('안전 종료',window.returnHome);safeExit.dataset.tabletSafeExit='';
  button('화면 확대/복귀',()=>{window.setTabletTwin(!document.body.classList.contains('tablet-twin-full'));});
  for(const id of ['real-run','hardware','stop'])document.getElementById(id)?.classList.add('mode-hidden');
  const distance = document.createElement('output'), graph = document.createElement('canvas');
  graph.id='hw-graph'; nav.append(distance,graph);
  const samples=[];
  window.addEventListener('tablet-distance', e=>{
    samples.push(e.detail);if(samples.length>80)samples.shift();
    distance.textContent=e.detail==null?'초음파 미수신':e.detail+' cm';
    const c=graph.getContext('2d');c.clearRect(0,0,graph.width,graph.height);c.beginPath();c.strokeStyle='#69e3bc';c.lineWidth=4;
    samples.forEach((v,i)=>{if(v!=null){const x=i*graph.width/80,y=graph.height*(1-v/400);if(i===0||samples[i-1]==null)c.moveTo(x,y);else c.lineTo(x,y);}});c.stroke();
  });
} else {
  button('▶ 실행',()=>document.getElementById('run').click());
  button('■ 정지',()=>document.getElementById('stop').click());
  button('화면 확대/복귀',()=>window.setTabletTwin(!document.body.classList.contains('tablet-twin-full')));
  for(const id of ['real-run','realtime-ready','hardware']) document.getElementById(id)?.classList.add('mode-hidden');
}
document.querySelector('.brand')?.removeAttribute('href');
let resizeFrame=0;new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));}).observe(document.getElementById('workspace'));
document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea'))setTimeout(()=>e.target.scrollIntoView({block:'nearest'}),220);});

measureViewport();new ResizeObserver(measureViewport).observe(nav);

// Compact tablet layout: move mission details into an accessible disclosure.
const main=document.querySelector('main'),brief=document.querySelector('.brief'),hint=document.getElementById('hint-text');
if(main&&brief){const disclosure=document.createElement('details');disclosure.className='tablet-mission-details';const summary=document.createElement('summary');summary.textContent='미션 설명 · 성공 조건 · 힌트';disclosure.append(summary);brief.before(disclosure);disclosure.append(brief);if(hint)disclosure.append(hint);}
const version=document.createElement('span');version.className='tablet-version';version.textContent='v1.2.14';nav.append(version);
document.body.classList.add('tablet-fit');

// Move existing controls (not copies) so handlers and IDs remain intact.
const studio=document.querySelector('.studio'),sim=studio?.querySelector('.simulation'),coding=studio?.querySelector('.coding');
const portraitSlot=document.createElement('div');portraitSlot.className='tablet-portrait-controls';main?.prepend(portraitSlot);
const side=document.createElement('div');side.className='tablet-side-controls';sim?.prepend(side);
const controlNodes=[nav,document.querySelector('.mission-top'),document.querySelector('.tablet-mission-details'),coding?.querySelector('.panel-bar'),coding?.querySelector('.quick'),document.querySelector('footer')].filter(Boolean);
const landscape=matchMedia('(orientation:landscape) and (min-width:640px)');
function placeControls(){const wide=landscape.matches;document.body.classList.toggle('tablet-side-layout',wide);const target=wide?side:portraitSlot;for(const node of controlNodes){if(!wide&&node.matches('.panel-bar,.quick')){coding.insertBefore(node,document.getElementById('workspace'));}else if(!wide&&node.matches('footer')){main.append(node);}else target.append(node);}measureViewport();requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));}
landscape.addEventListener('change',placeControls);placeControls();
