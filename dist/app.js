import {World,Runner,START} from './core.js';
import {missions,STAGES,judge,trials} from './missions.js';
import {createEditor} from './blocks.js';
import {createSimulator} from './simulator.js';
import {mountHardware} from './hardware-ui.js';
const $=id=>document.getElementById(id),safeGet=k=>{try{return localStorage.getItem(k);}catch{return null;}},safeSet=(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}};
let completed=new Set();try{completed=new Set(JSON.parse(safeGet('clms2-completed')||'[]').filter(x=>Number.isInteger(x)&&x>=1&&x<=26));}catch{}
let active=missions[0],world=new World(active),simulator,runner,editor,hint=0,busy=false,aborted=false,trialPass=false,resetArmed=0,clearArmed=0;
let hardware,displayMode='sim'; let editorLoaded=false; let savedTimer;const key=()=>`clms2-workspace-${active.id}`;
const status=text=>{$('status').textContent=text;};
function persist(){if(!editor)return;const ok=safeSet(key(),editor.save());$('save').textContent=ok?'이 기기에 저장됨':'저장 공간 사용 불가 · 파일로 저장하세요';}
function changed(){clearTimeout(savedTimer);trialPass=false;$('save').textContent='편집 중';$('block-count').textContent=editor.count()+' 블록';savedTimer=setTimeout(persist,450);}
function drawProgress(){const n=completed.size;$('completion').textContent=n+' / '+missions.length;$('progress').value=n;for(const option of $('mission').options){const m=missions[Number(option.value)-1];option.textContent=(completed.has(m.id)?'✓ ':'')+String(m.id).padStart(2,'0')+' · '+m.title;}drawGrid();}
function drawGrid(){const root=$('mission-grid');root.replaceChildren();for(const [s,name] of STAGES.entries()){const section=document.createElement('section'),h=document.createElement('h3'),cards=document.createElement('div');cards.className='cards';h.textContent=(s+1)+'단계 · '+name;section.append(h,cards);for(const m of missions.filter(x=>x.stage===s)){const button=document.createElement('button');button.className='mission-card'+(completed.has(m.id)?' done':'')+(active.id===m.id?' active':'');const number=document.createElement('span'),text=document.createElement('div'),b=document.createElement('b'),small=document.createElement('small');number.textContent=completed.has(m.id)?'✓':String(m.id).padStart(2,'0');b.textContent=m.title;small.textContent='★'.repeat(m.difficulty)+' · '+m.minutes+'분';text.append(b,small);button.append(number,text);button.onclick=()=>{if(busy)return;openMission(m.id);$('missions-dialog').close();};cards.append(button);}root.append(section);}}
function draw(){$('distance').disabled=displayMode==='physical';document.querySelector('.scene-badge').textContent=displayMode==='physical'?'실물 명령 자세 · 측정값 아님':'시뮬레이션 전용';simulator?.update(world);$('angles').replaceChildren(...Object.entries(world.pose).map(([k,v],i)=>{const el=document.createElement('span');el.innerHTML=['베이스','하완','상완','그리퍼'][i]+'<b>'+Math.round(v)+'°</b><small>'+['D6 · 10~170°','D9 · 30~170°','D10 · 10~160°','D11 · 50~120°'][i]+'</small>';return el;}));$('distance').value=world.sensor;$('cm').value=world.sensor+' cm';$('timer').textContent=String(Math.floor(world.elapsed/60000)).padStart(2,'0')+':'+String(Math.floor(world.elapsed/1000)%60).padStart(2,'0');
 $('cargo').replaceChildren(...(world.cubes.length?world.cubes.map(c=>{const el=document.createElement('span');el.className='cube-chip '+c.color;el.textContent=['빨강','초록','파랑'][c.id%3]+(active.id===22&&c.defect?' (불량)':'')+' · '+(c.station==='held'?'집는 중':c.station==='floor'?'바닥':c.station+' 작업대');return el;}):[Object.assign(document.createElement('span'),{textContent:'관절과 센서를 먼저 연습해 보세요.'})]));
 $('event-count').textContent=world.events.length;const names={pick:'큐브 집기',release:'큐브 내려놓기',read:'초음파 읽기',sensor:'가상 거리 설정',branch:'거리 조건 선택',stop:'실행 정지',wait:'기다리기'};$('log').replaceChildren(...world.events.filter(x=>names[x.type]).slice(-30).map(e=>{const li=document.createElement('li');li.textContent=names[e.type]+(e.station?' → '+e.station:'')+(e.value!==undefined?' · '+e.value+'cm':'')+(e.id!==undefined?' · 큐브 '+(e.id+1):'');return li;}));
}
function makeRunner(){runner=new Runner(world,{animate:async()=>draw(),onStep:id=>editor.highlight(id)});}
function lock(value){busy=value;hardware?.lock(value);for(const id of ['run','mission','all-missions','clear','import','judge','custom-target'])$(id).disabled=value;document.querySelectorAll('[data-block]').forEach(b=>b.disabled=value);$('stop').disabled=!value;editor.lock(value);$('run').disabled=value||!simulator;}
function resetWorld(sensor=40){displayMode='sim';document.querySelector('.mode').textContent='● 시뮬레이션';runner?.stop();world=new World(active);world.sensor=sensor;makeRunner();trialPass=false;draw();}
function openMission(id){if(busy)return;clearTimeout(savedTimer);if(editorLoaded)persist();active=missions.find(m=>m.id===id)||missions[0];hint=0;resetArmed=clearArmed=0;$('hint').textContent='💡 힌트 0 / 3';$('hint-text').hidden=true;$('mission').value=active.id;$('stage-label').textContent=String(active.stage+1).padStart(2,'0')+' / '+STAGES[active.stage];$('title').textContent=String(active.id).padStart(2,'0')+' · '+active.title;$('meta').textContent='★'.repeat(active.difficulty)+' · 예상 '+active.minutes+'분'+(active.id>24?' · 빠른 학생을 위한 추가 도전':'');$('goal').textContent=$('criteria').textContent=active.goal;$('initial').textContent=active.initial;$('custom-wrap').hidden=active.id!==24;editor.load(safeGet(key()));editorLoaded=true;$('block-count').textContent=editor.count()+' 블록';resetWorld(active.id===15?10:40);status('블록을 연결해 목표에 도전하세요. 실행하면 시작 상태로 돌아갑니다.');drawGrid();}
function assess(){if(trials(active).length>1&&!trialPass)return {pass:false,message:'두 센서 입력을 모두 검사해야 합니다. 실행 버튼으로 전체 검사를 완료하세요.'};return judge(world,{blocks:editor.count(),customTarget:$('custom-target').value});}
function celebrate(result){status(result.message);if(!result.pass)return;const first=!completed.has(active.id);completed.add(active.id);safeSet('clms2-completed',JSON.stringify([...completed]));drawProgress();$('result-text').textContent=active.title+' · '+(first?'첫 성공을 기록했어요!':'다시 성공했어요! 점수는 미션당 한 번만 합산됩니다.');$('result').querySelector('.score').innerHTML=(first?'+100':'완료')+' <small>누적 '+completed.size*100+' POINTS</small>';$('result').showModal();}
for(const m of missions){const option=new Option('',m.id);$('mission').add(option);}editor=createEditor($('workspace'),changed);drawProgress();
$('mission').onchange=()=>openMission(Number($('mission').value));$('all-missions').onclick=()=>{$('missions-dialog').showModal();};
document.querySelectorAll('[data-block]').forEach(b=>b.onclick=()=>{if(!busy)editor.insert(b.dataset.block);});
$('hint').onclick=()=>{hint=Math.min(3,hint+1);$('hint').textContent='💡 힌트 '+hint+' / 3';$('hint-text').hidden=false;$('hint-text').textContent=active.hints.slice(0,hint).map((s,i)=>(i+1)+'. '+s).join(' ');};
$('run').onclick=async()=>{if(busy||!simulator)return;let program;try{program=editor.program();}catch(e){status(e.message);return;}clearTimeout(savedTimer);persist();aborted=false;lock(true);trialPass=false;let all=true;
 try{window.setTabletTwin?.(true);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));for(const [i,value] of trials(active).entries()){if(aborted)return;resetWorld(value);status(trials(active).length>1?`입력 검사 ${i+1}/2 · ${value}cm 실행 중`:'실행 중 · 노란 집기 중심과 큐브 위치를 살펴보세요.');await runner.run(program);if(aborted)return;draw();const result=judge(world,{blocks:editor.count(),customTarget:$('custom-target').value});if(!result.pass){all=false;status((trials(active).length>1?`${value}cm 검사 실패 · `:'')+result.message);break;}}
  if(all){trialPass=true;celebrate(judge(world,{blocks:editor.count(),customTarget:$('custom-target').value}));}
 }catch(e){status('실행을 멈췄어요. '+e.message);}finally{window.setTabletTwin?.(false);lock(false);editor.highlight(null);draw();}
};
$('stop').onclick=async()=>{if(hardware?.isPhysical()){try{status(await hardware.stop());}catch(e){status(e.message);}return;}aborted=true;runner.stop();trialPass=false;draw();status('가상 실행 정지 · 현재 자세를 유지합니다.');};
$('reset').onclick=()=>{if(hardware?.isPhysical()){hardware.stop().catch(e=>status(e.message));status('실물 정지를 요청했습니다. 가상 초기자세로 자동 이동하지 않습니다.');return;}if(busy){aborted=true;runner.stop();status('가상 실행 정지 요청 · 다시 초기화를 누르세요.');return;}resetWorld(active.id===15?10:40);status('가상 재도전 준비 완료 · 실물 자세에는 영향을 주지 않습니다.');};
$('judge').onclick=()=>displayMode==='physical'?status('실물 결과는 관찰로 확인하세요. 가상 판정은 시뮬레이션 실행 후 가능합니다.'):celebrate(assess());$('camera').onclick=()=>simulator?.resetCamera();
$('distance').oninput=()=>{if(displayMode==='physical'){status('실물 실행은 실제 초음파 값을 사용합니다.');return;}world.sensor=Number($('distance').value);draw();};
$('custom-target').onchange=()=>{trialPass=false;status('내 목적지가 '+$('custom-target').value+'로 바뀌었습니다. 다시 실행하세요.');};
$('clear').onclick=()=>{if(Date.now()>clearArmed){clearArmed=Date.now()+4000;status('현재 미션 코드를 지우려면 4초 안에 코드 처음부터를 한 번 더 누르세요.');return;}editor.load('');persist();resetWorld();status('시작하기 블록만 남겼습니다.');clearArmed=0;};
$('export').onclick=()=>{persist();if(window.TabletDevice){window.TabletDevice.save(JSON.stringify({format:'CubeLinkMission2',mission:active.id,xml:editor.save()}));return;}const blob=new Blob([JSON.stringify({format:'CubeLinkMission2',mission:active.id,xml:editor.save()},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='CubeLink-Mission-'+active.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{const file=$('file').files[0];if(!file)return;try{if(file.size>1000000)throw Error('파일은 1MB 이하여야 합니다.');const data=JSON.parse(await file.text());if(data.format!=='CubeLinkMission2'||typeof data.xml!=='string'||data.mission!==active.id)throw Error('현재 미션의 CubeLink 2.0 저장 파일을 선택하세요.');const xml=new DOMParser().parseFromString(data.xml,'text/xml');if(xml.querySelector('parsererror')||[...xml.querySelectorAll('block,shadow')].some(b=>!b.getAttribute('type')?.startsWith('ms_')))throw Error('올바르지 않은 블록 파일입니다.');const backup=editor.save();try{editor.load(data.xml);}catch(e){editor.load(backup);throw e;}persist();resetWorld();status('현재 미션 코드를 불러왔습니다.');}catch(e){status(e.message);}$('file').value='';};
function info(title,html){$('info-title').textContent=title;$('info-body').innerHTML=html;$('info-dialog').showModal();}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('next').onclick=()=>{$('result').close();openMission(active.id===26?1:active.id+1);};
window.addEventListener('beforeunload',()=>persist());
hardware=mountHardware({program:()=>editor.program(),highlight:id=>editor.highlight(id),lock,status,beginPhysical:()=>{displayMode='physical';world=new World({...active,count:0});world.pose={...hardware.usb.pose};document.querySelector('.mode').textContent='● 실시간 제어 · 명령 자세';trialPass=false;draw();},onPose:p=>{displayMode='physical';world.cubes=[];world.pose={...p};document.querySelector('.mode').textContent='● 실시간 제어 · 명령 자세';draw();},onSensor:cm=>{world.sensor=cm;draw();},onElapsed:ms=>{world.elapsed=ms;$('timer').textContent=String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');}});
window.tabletLeave = async () => {
  aborted = true;
  runner.stop();
  if (hardware.isPhysical() && !hardware.usb.ready) throw Error('진행 중인 동작 종료 후 대문을 눌러 주세요.');
  if (hardware.usb.state !== 'disconnected') {
    if (hardware.usb.ready && !hardware.usb.canPark && !confirm('자동 보관을 지원하지 않는 펌웨어입니다. 팔을 받치고 모터 전원을 확인하셨습니까?')) return false;
    if (hardware.usb.ready) await hardware.quiesce();
    if (hardware.usb.ready && hardware.usb.canPark) status('안전 종료 중 · 저장 자세 이동 및 모터 해제 확인');
    await hardware.usb.close(true);
    status('USB 연결 해제 · 안전 종료 절차 완료');
  }
  persist();
  return true;
};
openMission(1);
try{simulator=await createSimulator($('robot'));$('loading').remove();draw();$('run').disabled=false;status('3D 준비 완료 · 첫 미션은 베이스 60° → 120° → 90°입니다.');}catch(e){status('3D를 시작할 수 없습니다. WebGL 사용 가능 여부를 확인하세요. '+e.message);$('loading').textContent='3D 로딩 실패 · 실행 기능을 잠갔습니다.';}
