import { Fi, WM, EM, jL } from './engine.js?v=6';
import { missions as basicMissions, home, storage, stations, cargoStep } from './missions.js?v=6';

import { advancedBlocks, advancedMissions, createCaseState, processAdvanced, caseFeedback } from './advanced.js?v=6';

import { renderScene, stationNames, stationAngles } from './scene.js?v=6';

Fi.defineBlocksWithJsonArray(advancedBlocks);
const missions = [...basicMissions.slice(0,-1), ...advancedMissions.map(mission=>({
  ...mission, goals:mission.cases.map(test=>['센서 '+test.input.join(' → ')+' cm'])
})),basicMissions.at(-1)];
let labState, successReported = false;

const byId = id => document.getElementById(id);
const joints = { 6:'base', 9:'lower', 10:'upper', 11:'gripper' };
const labels = { base:'베이스', lower:'아래팔', upper:'위팔', gripper:'집게' };

const choose = byId('mission'), run = byId('run'), stop = byId('stop');
const distance = byId('distance'), status = byId('status');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let pose = { ...home }, simulator, editor, active = 0, running = false;
let ready = false, progress = 0, generation = 0;
let cargoLocation = 'A';
const key = index => 'cubelink-missions-v1-' + missions[index].id;
const completedKey = 'cubelink-missions-completed';
let completed = new Set();
try { completed = new Set(JSON.parse(localStorage.getItem(completedKey) || '[]')); } catch {}
function drawCompletion() {
  byId('completion').textContent = completed.size + ' / ' + missions.filter(m => m.goals.length).length + ' 완료';
  for (const [index, option] of [...choose.options].entries()) {
    const mission = missions[index];
    const label = (completed.has(mission.id) ? '✓ ' : '') + mission.name;
    option.text = label;
    const button = byId('mission-buttons').children[index];
    button.textContent = label;
    button.setAttribute('aria-pressed', String(index === active));
  }
}
function drawScene() {
  const id=missions[active].id;
  renderScene(byId('mission-scene'),id,pose,Number(distance.value),labState,progress);
  const sorted=Object.keys(stationAngles).find(name=>stationAngles[name]===labState?.output.at(-1));
  simulator?.setScene(stationNames(id),missions[active].cargo ? cargoLocation : sorted);
}
function drawCargo() {
  drawScene();
  const rack = byId('cargo');
  rack.hidden = !missions[active].cargo;
  if (rack.hidden) return;
  for (const item of rack.querySelectorAll('[data-station]')) {
    const name = item.dataset.station;
    item.classList.toggle('occupied', cargoLocation === name);
    item.textContent = name + ' · ' + stations[name] + '°' + (cargoLocation === name ? ' · 부품' : '');
  }
  byId('cargo-state').textContent = cargoLocation === 'held' ? '집게가 부품을 들고 있습니다.' :
    cargoLocation === 'dropped' ? '부품을 떨어뜨렸습니다.' : cargoLocation + ' 작업대에 부품이 있습니다.';
}
const storageGet = index => { try { return localStorage.getItem(key(index)) || ''; } catch { return ''; } };

const missionButtons = byId('mission-buttons');
missionButtons.replaceChildren();
for (const [index, mission] of missions.entries()) {
  choose.add(new Option(mission.name, index));
  const button = document.createElement('button');
  button.type = 'button';
  button.classList.toggle('advanced-mission', Boolean(mission.cases));
  button.onclick = () => {
    if (choose.disabled) return;
    choose.value = index;
    byId('mission-list').open = false;
    openMission(index);
  };
  missionButtons.append(button);
}
drawCompletion();
for (const [type, name] of Object.entries({servo:'관절',gripper:'집게',delay:'기다리기',repeat:'횟수 반복',forever:'계속 반복',distance:'거리 기다리기',lab_if:'만약 / 아니면',lab_set:'변수 정하기',lab_add:'변수 더하기',lab_read:'다음 부품 읽기'})) {
  const button = document.createElement('button');
  button.textContent = '+ ' + name;
  button.onclick = () => editor?.insertQuickBlock(type);
  button.dataset.lab = String(type.startsWith("lab_"));
  byId('quick').append(button);
}
function drawGoals() {
  drawScene();
  byId('goals').replaceChildren(...missions[active].goals.map(([label], index) => {
    const item = document.createElement('li');
    if (index === progress) item.classList.add('current');
    item.textContent = (index < progress ? '✓ ' : (index+1) + '. ') + label;
    item.classList.toggle('done', index < progress);
    return item;
  }));
}
function setPose(next, immediate = false) {
  pose = next;
  simulator?.setPose(next, immediate);
  drawScene();
  byId('angles').replaceChildren(...Object.entries(next).map(([joint, value]) => {
    const element = document.createElement('span');
    element.textContent = labels[joint] + ' ' + value + '°';
    return element;
  }));
}
async function openMission(index) {
  choose.disabled = true;
  run.disabled = true;
  await editor?.dispose();
  active = index;
  drawCompletion();
  labState = undefined;
  const advanced = Boolean(missions[index].cases);
  byId('lab').hidden = !advanced;
  distance.disabled = advanced;
  byId('lab').textContent = '실행하면 여러 센서 입력으로 같은 프로그램을 검사합니다.';
  for (const button of byId('quick').children) {
    if (button.dataset.lab === 'true') button.hidden = !advanced;
  }
  progress = 0;
  cargoLocation = 'A';
  drawCargo();
  setPose({...home}, true);
  byId('title').textContent = missions[index].name;
  byId('description').textContent = missions[index].note;
  drawGoals();
  const project = EM(missions[index].name, storageGet(index) || '<xml xmlns="https://developers.google.com/blockly/xml"><block type="cubelink_start" x="30" y="30"></block></xml>', 'web-' + index);
  project.advanced = advanced;
  editor = WM(byId('workspace'), project, { save: record => localStorage.setItem(key(index), record.workspaceXml) },
    state => { byId('save').textContent = ({ saved:'이 브라우저에 저장됨',error:'저장 실패',editing:'편집 중',saving:'저장 중' })[state]; });
  choose.disabled = false;
  run.disabled = !ready;
}
function score(command) {
  const goal = missions[active].goals[progress];
  if (goal?.[1]?.(pose, command)) {
    progress += 1;
    drawGoals();
  }
}
async function delay(ms, token) {
  const until = performance.now() + ms;
  while (token === generation && performance.now() < until) await pause(Math.min(50, until-performance.now()));
}
function showLabState(state) {
  distance.value = state.distance;
  distance.oninput();
  byId('lab').textContent = '부품 읽기 ' + state.cursor + '/' + state.test.input.length
    + ' · 처리 수 ' + state.counts[0] + ' · 정상 수 ' + state.counts[1] + ' · 불량 수 ' + state.counts[2]
    + ' · 동작 ' + (state.output.join(' → ') || '대기');
}

async function execute(commands, token, parentRepeats = []) {
  for (const command of commands) {
    if (token !== generation) return;
    if (labState) {
      if (command.kind === 'forever' || command.kind === 'wait-distance') {
        throw new Error('심화 미션에서는 횟수 반복과 만약 / 아니면 블록을 사용하세요.');
      }
      if (++labState.steps > 200) throw new Error('한 검사의 동작이 200개를 넘었습니다. 반복 범위를 확인하세요.');
      const repeats = [...parentRepeats, ...(command.repeats || [])];
      const branch = processAdvanced(labState, {...command,repeats});
      showLabState(labState);
      if (branch) {
        await execute(branch,token,repeats);
        continue;
      }
      if (['set','add','read'].includes(command.kind)) {
        await delay(100,token);
        continue;
      }
    }
    switch (command.kind) {
      case 'forever':
        while (token === generation) {
          await execute(command.commands, token);
          await delay(40, token);
        }
        break;
      case 'wait':
        await delay(command.durationMs, token);
        if (token === generation) score(command);
        break;
      case 'wait-distance':
        status.textContent = command.distanceCm + ' cm 이하가 되도록 거리 슬라이더를 움직이세요.';
        while (token === generation && Number(distance.value) > command.distanceCm) await pause(60);
        if (token === generation) { score(command); status.textContent = '거리 감지 · 실행 중'; }
        break;
      case 'storage':
      case 'servo':
      case 'gripper': {
        const joint = command.kind === 'gripper' ? 'gripper' : joints[command.pin];
        const angle = command.kind === 'gripper' ? (command.action === 'OPEN' ? 120 : 50) : command.angle;
        const before = pose;
        setPose(command.kind === 'storage' ? {...storage} : {...pose,[joint]:angle});
        await delay(labState ? 420 : Math.max(420, command.durationMs || 0), token);
        if (token !== generation) return;
        if (missions[active].cargo) {
          const result = cargoStep(cargoLocation, before, pose, command);
          cargoLocation = result.location;
          drawCargo();
          if (result.feedback) {
            generation += 1;
            status.textContent = result.feedback;
            return;
          }
          score({...command, ...result});
        } else {
          score(command);
        }
        break;
      }
    }
    if (!successReported && missions[active].goals.length && progress === missions[active].goals.length) {

      if (token === generation) {
        successReported = true;
        completed.add(missions[active].id);
        try { localStorage.setItem(completedKey, JSON.stringify([...completed])); } catch {}
        drawCompletion();
        status.textContent = '미션 성공! 목표 동작을 모두 수행했습니다.';
      }
    }
  }
}
run.onclick = async () => {
  if (running) return;
  const { plan, errors } = editor.createSimulationPlan();
  if (!plan) { status.textContent = errors.join(' '); return; }
  const token = ++generation;
  cargoLocation = 'A';
  drawCargo();
  distance.value = 40;
  distance.oninput();
  progress = 0;
  successReported = false;
  drawGoals();
  setPose({...home}, true);
  running = true;
  choose.disabled = run.disabled = byId('reset').disabled = true;
  stop.disabled = false;
  status.textContent = ['실행 중', ...plan.warnings].join(' · ');
  try {
    const mission = missions[active];
    if (mission.cases) {
      for (const [index,test] of mission.cases.entries()) {
        if (token !== generation) return;
        setPose({...home},true);
        labState = createCaseState(test);
        labState.steps = 0;
        showLabState(labState);
        status.textContent = '검사 ' + (index+1) + '/' + mission.cases.length + ' 실행 중';
        await execute(plan.commands,token);
        if (token !== generation) return;
        const feedback = caseFeedback(mission,labState);
        if (feedback) {
          status.textContent = '검사 '+(index+1)+' · '+feedback;
          return;
        }
        progress++;
        drawGoals();
      }
      completed.add(mission.id);
      try { localStorage.setItem(completedKey,JSON.stringify([...completed])); } catch {}
      drawCompletion();
      status.textContent = '미션 성공! 모든 센서 입력에서 통과했습니다.';
      return;
    }
    await execute(plan.commands, token);
    if (token === generation && !successReported) status.textContent = missions[active].goals.length
      ? '실행 완료 · 아직 남은 목표를 확인하고 블록을 수정해 보세요.' : '자유 연습 실행 완료';
  } catch (error) {
    status.textContent = labState && error instanceof Error ? error.message : '실행 중 오류가 발생했습니다. 블록을 확인한 뒤 다시 실행해 주세요.';
  } finally {
    labState = undefined;
    running = false;
    choose.disabled = run.disabled = byId('reset').disabled = false;
    stop.disabled = true;
  }
};
stop.onclick = () => { generation += 1; setPose({...pose}, true); status.textContent = '실행을 정지했습니다.'; };
byId('reset').onclick = () => { setPose({...home}, true); progress = 0; cargoLocation = 'A'; drawCargo(); drawGoals(); status.textContent = '초기 자세로 돌아왔습니다.'; };
byId('camera').onclick = () => simulator?.resetCamera();
distance.oninput = () => { byId('cm').value = distance.value + ' cm'; drawScene(); };
choose.onchange = () => { openMission(Number(choose.value)); };

function drawFallback(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'robot-3d-canvas';
  canvas.setAttribute('aria-label', '큐브링크 로봇팔 간이 시뮬레이션');
  host.replaceChildren(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  let target = { ...home }, current = { ...home }, orbit = 0;
  let pointerX;
  let workstations = [], objectLocation;
  canvas.onpointerdown = event => { pointerX = event.clientX; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => {
    if (pointerX === undefined) return;
    orbit += (event.clientX - pointerX) * .012;
    pointerX = event.clientX;
  };
  canvas.onlostpointercapture = () => { pointerX = undefined; };
  const radians = degrees => degrees * Math.PI / 180;
  function render() {
    const width = host.clientWidth, height = host.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width*ratio) || canvas.height !== Math.round(height*ratio)) {
      canvas.width = Math.round(width*ratio);
      canvas.height = Math.round(height*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(0,0,width,height);
    const scale = Math.min(width,height) / 225;
    const project = (x,y,z) => [width/2 + (x*Math.cos(orbit)-z*Math.sin(orbit))*scale,
      height*.82 - (y + (z*Math.cos(orbit)+x*Math.sin(orbit))*.34)*scale];
    function line(a,b,color,size) {
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
      ctx.strokeStyle=color; ctx.lineWidth=size*scale; ctx.lineCap='round'; ctx.stroke();
    }
    function disc(point,r,color) {
      ctx.beginPath(); ctx.arc(...point,r*scale,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    }
    for (let i=-100;i<=100;i+=20) {
      line(project(i,0,-100),project(i,0,100),'#293952',.65);
      line(project(-100,0,i),project(100,0,i),'#293952',.65);
    }
    for (const joint of Object.keys(current)) current[joint] += (target[joint]-current[joint])*.17;
    const yaw = radians(current.base - 90);
    const lower = radians(current.lower), upper = radians(current.lower + current.upper - 165);
    const reach = 65*Math.cos(lower), elevation = 18+65*Math.sin(lower);
    const end = reach+57*Math.cos(upper), tip = elevation+57*Math.sin(upper);
    const joint = (r,h,offset=0) => project(r*Math.cos(yaw)-offset*Math.sin(yaw),h,r*Math.sin(yaw)+offset*Math.cos(yaw));
    const shoulder=joint(0,18), elbow=joint(reach,elevation), wrist=joint(end,tip);
    const base=project(0,3,0);
    ctx.beginPath(); ctx.ellipse(...base,28*scale,10*scale,0,0,Math.PI*2); ctx.fillStyle='#394f6a'; ctx.fill();
    line(base,shoulder,'#899dbb',16);
    line(shoulder,elbow,'#7769ee',14);
    line(elbow,wrist,'#55c7dc',11);
    disc(shoulder,7,'#d6ddff'); disc(elbow,6,'#d6ddff'); disc(wrist,5,'#d6ddff');
    const gap = 3+(current.gripper-50)*.13;
    for (const sign of [-1,1]) line(wrist,joint(end+12,tip-7,sign*gap),'#ffbc6e',4);
    function part([x,y]) {
      ctx.fillStyle='#ffc354';
      ctx.fillRect(x-6*scale,y-6*scale,12*scale,12*scale);
      ctx.strokeStyle='#a76018';
      ctx.strokeRect(x-6*scale,y-6*scale,12*scale,12*scale);
    }
    for (const name of workstations) {
      const angle=radians(stationAngles[name]-90);
      const reachAtPickup=65*Math.cos(radians(80))+57*Math.cos(radians(45))+10;
      const heightAtPickup=18+65*Math.sin(radians(80))+57*Math.sin(radians(45))-7;
      const [x,y]=project(reachAtPickup*Math.cos(angle),heightAtPickup-10,reachAtPickup*Math.sin(angle));
      const ground=project(reachAtPickup*Math.cos(angle),0,reachAtPickup*Math.sin(angle));
      line([x,y],ground,'#365471',10);
      ctx.beginPath();ctx.ellipse(...ground,15*scale,6*scale,0,0,Math.PI*2);
      ctx.fillStyle='#2a415c';ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x,y,18*scale,9*scale,0,0,Math.PI*2);
      ctx.fillStyle='#426995';ctx.fill();
      ctx.font='bold 14px system-ui';ctx.fillStyle='#d8eaff';ctx.fillText(name,x-5,y+17);
      if(objectLocation===name)part([x,y-10*scale]);
    }
    if(workstations.length&&objectLocation==='held')part(joint(end+10,tip-7));
    if(workstations.length&&objectLocation==='dropped')part(joint(91,3));
    requestAnimationFrame(render);
  }
  render();
  return {
    setScene(names, location) { workstations=names; objectLocation=location; },
    setPose(next, immediate) { target = { ...next }; if (immediate) current = { ...next }; },
    resetCamera() { orbit = 0; }
  };
}

try {
  await openMission(0);
  const host = byId('robot');
  try {
    simulator = await jL(host, message => { ready = message.includes('준비 완료'); });
  } catch {
    ready = false;
  }
  if (ready) {
    status.textContent = '3D 준비 완료 · 블록을 연결하고 실행하세요.';
  } else {
    simulator?.dispose();
    simulator = drawFallback(host);
    ready = true;
    status.textContent = '간이 모델 모드 · 블록을 연결하고 실행하세요.';
  }
  setPose({...home}, true);
  run.disabled = !ready;
} catch {
  status.textContent = '실습 화면을 초기화하지 못했습니다. 브라우저를 새로고침해 주세요.';
}
