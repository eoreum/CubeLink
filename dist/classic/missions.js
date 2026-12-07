export const home = { base:90, lower:60, upper:130, gripper:100 };
export const storage = { base:90, lower:30, upper:160, gripper:90 };
export const stations = { A:60, B:120, C:150 };
const at = (pin, angle) => (_pose, event) => event.kind === 'servo' && event.pin === pin && event.angle === angle;
const grip = action => (_pose, event) => event.kind === 'gripper' && event.action === action;
const sensor = cm => (_pose, event) => event.kind === 'wait-distance' && event.distanceCm === cm;
const wait = ms => (_pose, event) => event.kind === 'wait' && event.durationMs >= ms;
const park = ['보관 자세', (_pose, event) => event.kind === 'storage'];
const safeTravel = to => [to + '로 이동', (pose, event) => pose.lower === 60 && at(6,stations[to])(pose,event)];
const goal = (label, condition) => [label, condition];
const transfer = (from, to) => [
  safeTravel(from),
  goal('아래팔 내리기 · 80°',at(9,80)),
  goal(from+'에서 집기',(_pose,event) => event.picked === from),
  goal('아래팔 올리기 · 60°',at(9,60)),
  safeTravel(to),
  goal('아래팔 내리기 · 80°',at(9,80)),
  goal(to+'에 놓기',(_pose,event) => event.placed === to),
  goal('아래팔 올리기 · 60°',at(9,60))
];
const repeated = (pin, angle, cycle) => (_pose,event) =>
  at(pin,angle)(_pose,event) && (event.repeats?.some(item => item.count === 3 && item.cycle === cycle) ?? false);

export const missions = [
  { id:0, name:'01 · 첫 움직임', note:'베이스를 오른쪽으로 돌린 뒤 가운데로 돌아오세요.', goals:[
    goal('베이스 120°',at(6,120)), goal('베이스 90°',at(6,90))] },
  { id:1, name:'02 · 집게 열고 닫기', note:'아래팔을 이동한 다음 집게를 열고 닫으세요.', goals:[
    goal('아래팔 80°',at(9,80)), goal('집게 열기',grip('OPEN')), goal('집게 닫기',grip('CLOSE'))] },
  { id:2, name:'03 · 두 번 왕복', note:'반복 블록 안에 베이스 120°와 90°를 순서대로 연결하세요.', goals:[
    goal('120°',at(6,120)), goal('90°',at(6,90)), goal('다시 120°',at(6,120)), goal('다시 90°',at(6,90))] },
  { id:3, name:'04 · 거리 감지', note:'20 cm 이하까지 기다린 뒤 집게를 닫으세요. 실행 중 거리 슬라이더를 움직여 보세요.', goals:[
    goal('20 cm 이하 감지',sensor(20)), goal('집게 닫기',grip('CLOSE'))] },
  { id:5, name:'05 · 검사 자세', note:'아래팔과 위팔로 검사 자세를 만들고 1초 이상 유지한 뒤 보관 자세로 돌아오세요.', goals:[
    goal('아래팔 75°',at(9,75)), goal('위팔 110°',at(10,110)), goal('1초 이상 정지',wait(1000)), park] },
  { id:6, name:'06 · 부품 집어 올리기', cargo:true, note:'A에 있는 부품을 집으세요. 베이스가 A를 향하고 아래팔이 80°일 때 집게를 닫으면 부품을 잡습니다.', goals:[
    safeTravel('A'), goal('아래팔 80°',at(9,80)), goal('A에서 집기',(_pose,event)=>event.picked==='A'), goal('아래팔 60°로 올리기',at(9,60))] },
  { id:7, name:'07 · A에서 B로 이송', cargo:true, note:'부품을 집어 올려 B로 운반하고 내려놓으세요. 회전할 때는 아래팔을 60°에 두세요.', goals:transfer('A','B') },
  { id:8, name:'08 · 검사 후 분류', cargo:true, note:'A에서 B 검사대로 운반하세요. B에 놓고 1초 이상 기다린 뒤 다시 집어 C에 놓으세요.', goals:[
    ...transfer('A','B'), goal('검사 1초',wait(1000)), ...transfer('B','C').slice(1), park] },
  { id:9, name:'09 · 반복 순찰', note:'횟수 반복 블록을 정확히 3회로 설정하세요. 안쪽에서 60° → 120°로 순찰한 뒤 보관 자세로 돌아오세요.', goals:[
    ...[1,2,3].flatMap(cycle=>[
      goal(cycle+'회차 · 60°',repeated(6,60,cycle)), goal(cycle+'회차 · 120°',repeated(6,120,cycle))
    ]), park] },
  { id:10, name:'10 · 감지부터 출고까지', cargo:true, note:'15 cm 이하를 감지하면 A에서 B로 운반하세요. B에서 1초간 검사한 뒤 C로 출고하고 보관 자세로 돌아오세요.', goals:[
    goal('15 cm 이하 감지',sensor(15)), ...transfer('A','B'), goal('검사 1초',wait(1000)), ...transfer('B','C').slice(1), park] },
  { id:4, name:'자유 연습', note:'원하는 동작을 만드세요. 계속 반복은 정지 버튼으로 끝낼 수 있습니다.', goals:[] }
];

export function cargoStep(location, before, after, event) {
  if (location === 'held' && before.base !== after.base && (before.lower !== 60 || after.lower !== 60)) {
    return { location:'dropped', feedback:'부품이 떨어졌습니다. 아래팔을 60°로 올린 뒤 회전하세요.' };
  }
  if (event.kind !== 'gripper') return { location };
  const station = after.lower === 80 && Object.keys(stations).find(name => stations[name] === after.base);
  if (event.action === 'CLOSE' && station && location === station) return { location:'held', picked:station };
  if (event.action === 'OPEN' && location === 'held') {
    return station ? { location:station, placed:station } :
      { location:'dropped', feedback:'부품이 떨어졌습니다. 작업대에서 아래팔을 80°로 내린 뒤 놓으세요.' };
  }
  return { location };
}
