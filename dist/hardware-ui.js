import {CubeLinkUSB,hardwareStatus,INITIALIZED} from './hardware.js';
import {PhysicalRunner,physicalPreflight} from './hardware-runner.js';
import {LIMITS} from './core.js';
export function mountHardware({program,highlight,lock,status,beginPhysical,onPose,onSensor,onElapsed=()=>{}}){
 const $=id=>document.getElementById(id);let leaving=false,busy=false,physical=false,lastState='disconnected';const lines=[];
 const usb=new CubeLinkUSB({onChange:()=>{render();if(!usb.ready&&physicalRunner?.running)physicalRunner.cancel();},onLine:line=>{lines.push(line);if(lines.length>80)lines.shift();$('hw-log').textContent=lines.join('\n');}});
 const physicalRunner=new PhysicalRunner(usb,{onStep:highlight,onPose,onSensor});
 function render(){const state=usb.state,connected=state!=='disconnected';if(state!==lastState&&['verified','recovery'].includes(state)){const pose=lastState==='verifying'?usb.reportedPose:usb.pose;for(const k of Object.keys(LIMITS))if(Number.isFinite(pose?.[k]))$('hw-start-'+k).value=pose[k];}lastState=state;$('hw-status').textContent=usb.message||'USB 연결 전';$('hw-state').textContent=({disconnected:'연결 전',opening:'포트 선택',verifying:'펌웨어 확인',verified:usb.identity?.safeInit?'정상 연결 · 준비 전':'호환 모드 연결',recovery:'자세 확인 필요',initializing:'초기화 중',ready:usb.autoInitialized?'실물 준비 완료':'호환 모드 준비',stopping:'모터 해제 중',parking:'저장 종료 중',fault:'연결 오류'})[state];
  const automatic=!!usb.identity?.safeInit&&$('hw-power').value==='auto';$('hw-confirm-label').textContent=automatic?'전원을 끈 상태에서 저장자세 90° / 30° / 160° / 90°를 맞추고 팔을 받쳤습니다.':'현재 로봇 자세와 아래 시작각도를 확인했습니다. 자동 초기화 없이 한 축씩 점검합니다.';$('hw-start-pose').hidden=automatic;$('hw-init').textContent=automatic?'확인한 저장자세에서 초기화':'현재 자세 확인 · 호환 제어 준비';$('hw-firmware').textContent=usb.identity?(usb.identity.firmware+' · '+(usb.identity.mode==='protocol2'?'Protocol 2':'Legacy')+(usb.identity.safeInit?' · 안전 초기화 지원':' · 수동 호환 모드')):'연결 후 자동 표시';$('hw-capabilities').textContent=usb.identity?(usb.identity.stop?'모터 해제 지원 확인':'명령 전송 정지만 가능 · 모터 전원은 유지됩니다.'):'지원 기능은 연결 후 확인합니다.';$('hw-emergency').textContent=usb.identity?.stop?'■ 모터 해제':'■ 전송 정지';
  $('hw-connect').disabled=connected||busy||!usb.serial;$('hw-power').disabled=busy||usb.ready;$('hw-init').disabled=busy||!['verified','recovery'].includes(state)||!$('hw-confirm').checked;$('hw-disconnect').disabled=!connected||busy;$('hw-park').disabled=!usb.ready||!usb.canPark||busy;$('hw-manual').disabled=!usb.ready||busy;$('hw-teach').disabled=!usb.ready||busy;$('real-run').disabled=busy||!usb.ready||(!simpleTablet&&!$('hw-trial').checked);$('hw-emergency').disabled=!usb.identity||!usb.writer;
  if(simpleTablet){const navRun=document.querySelector('[data-tablet-run]');if(navRun)navRun.disabled=$('real-run').disabled;const navConnect=document.querySelector('[data-tablet-connect]');if(navConnect){navConnect.disabled=busy||['opening','verifying','initializing'].includes(state);navConnect.textContent=usb.ready?'연결 완료':busy?'연결 처리 중':state==='disconnected'||state==='fault'?'로봇 연결':'다시 연결';}} const readyText=physicalRunner.running?'실시간 실행 중 · 연결된 로봇에 전송':!connected?'실시간 실행: USB 연결 필요':!usb.ready?(simpleTablet&&['verified','recovery'].includes(state)&&usb.identity?.servo?'USB 연결 완료 · 안전 초기화 필요':'실시간 실행: 초기화 또는 현재 자세 확인 필요'):!simpleTablet&&!$('hw-trial').checked?'실시간 실행: 연결 창에서 시험판 안내 확인 필요':busy?'실시간 실행: 다른 작업 진행 중':'실시간 실행 준비 완료';$('realtime-ready').textContent=readyText;$('real-run').title=readyText;$('real-run').textContent=physicalRunner.running?'실시간 실행 중…':'▶ 실시간 실행';
  $('hw-distance').textContent=usb.distance===null?'미수신':usb.distance+' cm'+(Date.now()-usb.distanceAt>1500?' (오래된 값)':'');$('hw-pose').textContent=Object.values(usb.pose).join('° / ')+'°';$('hw-taught').textContent=[...usb.teach.keys()].join(', ')||'저장한 작업대 위치 없음';
  if(!['initializing','verified','recovery'].includes(state))$('hw-confirm').checked=false;
 }
 function setBusy(value){busy=value;lock(value);render();}
 async function action(fn){if(busy)return;setBusy(true);try{await fn();}catch(e){status(e.message);$('hw-status').textContent=e.message;}finally{setBusy(false);}}
 const simpleTablet=!!window.TabletDevice&&new URLSearchParams(location.search).get('mode')==='usb';
 $('hardware').textContent=simpleTablet?'실시간 연결':'USB 실물 연결'; if(simpleTablet){const diagnostic=document.createElement('button');diagnostic.textContent='강사용 진단';diagnostic.onclick=()=>{$('hardware-dialog').showModal();render();};(document.querySelector('.tablet-nav')||$('hardware').parentElement).append(diagnostic);}
 $('hardware').onclick=()=>{if(!simpleTablet){$('hardware-dialog').showModal();render();return;}if(busy)return;if(usb.ready){status('로봇 연결 완료 · 실시간 실행 가능');return;}
 action(async()=>{
   if(usb.state==='fault')await usb.close(false);
   if(usb.state==='disconnected'){await usb.connect();}
   else if(!['verified','recovery'].includes(usb.state))throw Error('연결 처리 중입니다.');
   if(!usb.identity?.safeInit&&usb.state==='verified'){for(let i=0;i<3&&!usb.identity?.safeInit;i++){await usb.write('P');await new Promise(r=>setTimeout(r,600));}}
   if(usb.state==='recovery'){status('안전 복구 필요 · 로봇팔을 받치고 저장 자세 확인');await prepareTabletRun();return;}
   if(usb.state==='verified'&&!usb.identity?.safeInit){status('안전 규격 미확인 · 현재 자세 확인 필요');await prepareTabletRun();return;}
   if(usb.state==='verified'&&usb.identity?.safeInit&&usb.latestGreeting?.state==='SAFE'){
     await usb.initialize(true,{powerMode:'auto'});$('hw-trial').checked=true;onPose({...usb.pose});status(usb.message);
   }else{status('안전 초기화 조건 미확인 · 다시 연결하거나 강사용 진단에서 확인하세요.');}
   render();
 });};
 async function prepareTabletRun(){
 if(usb.ready)return true;
 if(!['verified','recovery'].includes(usb.state)||!usb.identity?.servo)throw Error('로봇 연결과 서보 지원을 확인하세요.');
 const auto=!!usb.identity.safeInit&&$('hw-power').value==='auto';
 const pose={...usb.reportedPose};
 const known=Object.keys(LIMITS).every(k=>Number.isFinite(pose[k])&&pose[k]>=LIMITS[k][0]&&pose[k]<=LIMITS[k][1]);
 if(!auto&&(!known||usb.state==='recovery')){status('안전한 시작 각도를 확인할 수 없습니다. 고급 연결 설정에서 실제 자세를 확인하세요.');$('hardware-dialog').showModal();return false;}
 if(!window.confirm(auto?'교사가 팔을 받치고 저장자세 90° / 30° / 160° / 90° 및 이동 경로가 안전한지 확인하세요. 확인하면 초기화 후 코딩을 실행합니다.':'팔을 받치고 실제 관절이 보고된 각도 '+Object.keys(LIMITS).map(k=>pose[k]+'°').join(' / ')+' 와 같은지 확인하세요.'))return false;
 await usb.initialize(true,{powerMode:$('hw-power').value,pose});
 $('hw-trial').checked=true;onPose({...usb.pose});render();return usb.ready;
 }
 $('hw-connect').onclick=()=>action(async()=>{await usb.connect();for(const k of Object.keys(LIMITS))$('hw-start-'+k).value=usb.reportedPose[k]??90;render();});$('hw-init').onclick=()=>action(async()=>{const pose=Object.fromEntries(Object.keys(LIMITS).map(k=>[k,Number($('hw-start-'+k).value)]));await usb.initialize($('hw-confirm').checked,{powerMode:$('hw-power').value,pose});if(simpleTablet){$('hw-trial').checked=true;$('hardware-dialog').close();}onPose({...usb.pose});status(usb.message);});
 $('hw-power').onchange=()=>{$('hw-confirm').checked=false;render();};$('hw-confirm').onchange=render;$('hw-trial').onchange=render;$('hw-disconnect').onclick=()=>action(async()=>{await usb.close();status(usb.message);});$('hw-park').onclick=()=>action(async()=>{await usb.park();onPose({...usb.pose});status('저장자세 이동·모터 해제 완료');});
 $('hw-emergency').onclick=async()=>{physicalRunner.cancel();try{await usb.emergency();status(usb.message);}catch(e){status(e.message);}render();};
 function range(){const k=$('hw-joint').value,[lo,hi]=LIMITS[k];$('hw-angle').min=lo;$('hw-angle').max=hi;$('hw-angle').value=usb.pose[k];$('hw-range').textContent=lo+'~'+hi+'°';}range();$('hw-joint').onchange=range;
 $('hw-manual').onclick=()=>action(async()=>{physical=true;try{beginPhysical();await usb.moveTo({...usb.pose,[$('hw-joint').value]:Number($('hw-angle').value)},{onPose});status('선택한 관절의 명령 전송 완료 · 실제 방향을 확인하세요.');}finally{physical=false;}});
 $('hw-teach').onclick=()=>{try{usb.record($('hw-station').value,$('hw-level').value);status('현재 명령 자세를 작업대 위치로 저장했습니다.');}catch(e){status(e.message);}render();};
 $('real-run').onclick=()=>action(async()=>{if(simpleTablet){if(!usb.ready)throw Error('초기화가 완료되지 않았습니다.');}else if(!$('hw-trial').checked)throw Error('실물 시험판 안내를 먼저 확인하세요.');const p=program();physicalPreflight(p,usb);physical=true;beginPhysical();if(simpleTablet)window.setTabletTwin?.(true);status('실시간 실행 중 · 현재 블록을 연결된 로봇에 순서대로 전송합니다.');const started=performance.now();let timer;try{const execution=physicalRunner.run(p);render();timer=setInterval(()=>onElapsed(performance.now()-started),100);const done=await execution;status(usb.ready?'실시간 실행 종료 · 연결 유지 · 다시 실행할 수 있습니다.':done?'실시간 실행 완료':'실시간 실행을 정지했습니다.');}catch(e){if(!leaving)await usb.emergency().catch(()=>{});throw e;}finally{clearInterval(timer);onElapsed(performance.now()-started);physical=false;highlight(null);if(simpleTablet)window.setTabletTwin?.(false);}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&physicalRunner.running){physicalRunner.cancel();usb.emergency().catch(()=>{});}});
 window.addEventListener('beforeunload',e=>{if(usb.ready||physicalRunner.running){e.preventDefault();e.returnValue='';}});
 $('hw-notice').textContent=hardwareStatus.reason+(usb.serial?'':' 이 브라우저에서는 USB 시리얼을 사용할 수 없습니다. PC Chrome/Edge로 열어주세요.');render();
 return {usb,async quiesce(){
  leaving=true;
  try {
    physicalRunner.cancel();usb.epoch++;
    const until=Date.now()+2500;
    while(physical||usb.moving){if(Date.now()>until)throw Error('동작 정지 확인 후 다시 시도하세요.');await new Promise(r=>setTimeout(r,25));}
  }finally{leaving=false;}
 },lock(value){busy=value;render();},isPhysical:()=>physical||['initializing','parking'].includes(usb.state),stop:async()=>{physicalRunner.cancel();await usb.emergency();return usb.message;},hasMotor:()=>usb.ready,INITIALIZED};
}
