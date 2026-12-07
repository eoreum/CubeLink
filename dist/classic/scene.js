export const stationAngles = {A:60,B:120,C:150};
const names = {1:'베이스 회전',2:'집게 조작',3:'왕복 동작',4:'초음파 감지',5:'검사 자세',6:'부품 집기',7:'A → B 이송',8:'A → B → C 분류',9:'반복 순찰',10:'감지 → 검사 → 출고',11:'입고 게이트',12:'3등급 분류',13:'반복 검사',14:'품질 검사',15:'라인 종료 판단'};
const thresholds = {4:20,10:15,11:20,13:20,15:20};
export function stationNames(id) {
  return id === 6 ? ['A'] : id === 7 ? ['A','B'] : [8,10,12,14].includes(id) ? ['A','B','C'] : [];
}
function card(label,value,kind='') {
  const el=document.createElement('span');
  el.className='scene-chip '+kind;
  el.textContent=label+' · '+value;
  return el;
}
export function renderScene(root,id,pose,distance,lab,progress) {
  const heading=document.createElement('b');
  heading.textContent=names[id] || '자유 연습';
  const content=[];
  if (thresholds[id]) {
    const seen=distance<=thresholds[id];
    content.push(card('초음파',distance+' cm',seen?'good':''),card('기준',thresholds[id]+' cm 이하'));
    const range=document.createElement('meter');
    range.min=0;range.max=80;range.low=thresholds[id];range.optimum=0;range.value=distance;
    range.setAttribute('aria-label','센서 거리');
    content.push(range);
  }
  if ([1,3,9].includes(id)) content.push(card('베이스',pose.base+'°'),card('완료 동작',progress));
  if ([2,11,13,15].includes(id)) content.push(card('집게',pose.gripper>=110?'열림':pose.gripper<=60?'닫힘':'대기'));
  if (id===5) content.push(card('아래팔',pose.lower+'° / 목표 75°'),card('위팔',pose.upper+'° / 목표 110°'),card('검사 유지',progress>=3?'완료':'대기'));
  if (id===12||id===14) {
    for(const [angle,label] of [[60,'A'],[120,'B'],[150,'C']]) {
      content.push(card(label,angle+'°',lab?.output.at(-1)===angle?'good':''));
    }
  }
  if (lab) {
    content.push(card('센서 입력',lab.test.input.map((n,i)=>i===lab.cursor-1?'['+n+']':n).join(' → ')+' cm'));
    if (id>=13) content.push(card('집계',lab.counts.join(' / ')));
    if (id===15) content.push(card('종료 판단',lab.parked?'보관 자세':lab.output.at(-1)===150?'재검사':'진행 중',lab.parked?'good':''));
  }
  root.replaceChildren(heading,...content);
}
