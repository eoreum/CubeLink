const variables = ['처리 수', '정상 수', '불량 수'];
export const advancedBlocks = [
  {type:'lab_if',message0:'만약 %1 %2 %3 이면',args0:[
    {type:'field_dropdown',name:'SOURCE',options:[['센서 거리 (cm)','distance'],...variables.map((name,i)=>[name,String(i)])]},
    {type:'field_dropdown',name:'OP',options:[['≤','le'],['≥','ge'],['=','eq']]},
    {type:'field_number',name:'VALUE',value:20,min:0,max:999,precision:1}
  ],message1:'실행 %1',args1:[{type:'input_statement',name:'DO'}],
  message2:'아니면 %1',args2:[{type:'input_statement',name:'ELSE'}],
  previousStatement:null,nextStatement:null,colour:185},
  ...['set','add'].map(kind=>({
    type:'lab_'+kind,message0:kind==='set'?'변수 %1 값을 %2 로 정하기':'변수 %1 에 %2 더하기',
    args0:[{type:'field_dropdown',name:'VAR',options:variables.map((name,i)=>[name,String(i)])},
      {type:'field_number',name:'VALUE',value:kind==='set'?0:1,min:-99,max:999,precision:1}],
    previousStatement:null,nextStatement:null,colour:28
  })),
  {type:'lab_read',message0:'다음 부품의 센서값 읽기',previousStatement:null,nextStatement:null,colour:43}
];

const scenario = (input, expected, counts, parked=false) => ({input,expected,counts,parked});
export const advancedMissions = [
  {id:11,name:'11 · 입고 게이트',note:'센서가 20cm 이하면 집게를 닫고, 초과하면 여세요. 같은 프로그램을 두 거리로 검사합니다.',
    cases:[scenario([20],['닫기']),scenario([35],['열기'])],required:['branch']},
  {id:12,name:'12 · 3등급 분류',note:'거리 10cm 이하는 베이스 60°, 11~25cm는 120°, 26cm 이상은 150°로 보내세요. 조건 블록 안에 조건 블록을 넣어 세 갈래로 나누세요.',
    cases:[scenario([10],[60]),scenario([25],[120]),scenario([26],[150])],required:['branch']},
  {id:13,name:'13 · 반복 검사와 집계',note:'처리 수를 0으로 초기화하세요. 횟수 반복 블록 안에서 부품 3개의 센서값을 한 개씩 읽고, 20cm 이하마다 집게를 닫고 처리 수를 1 올리세요. 나머지는 집게를 여세요.',
    cases:[scenario([12,33,20],['닫기','열기','닫기'],[2,0,0]),scenario([31,29,10],['열기','열기','닫기'],[1,0,0])],
    required:['read','branch','set','add','repeat']},
  {id:14,name:'14 · 품질 검사 라인',note:'4개 부품을 읽으세요. 15cm 이하면 정상으로 세고 베이스 60°, 16~30cm면 재검사 위치 120°, 31cm 이상은 불량으로 세고 150°로 보냅니다. 정상 수와 불량 수는 각각 0으로 시작하세요.',
    cases:[scenario([15,22,31,9],[60,120,150,60],[0,2,1]),scenario([30,32,44,16],[120,150,150,120],[0,0,2])],
    required:['read','branch','set','add','repeat']},
  {id:15,name:'15 · 자동 라인 종료 판단',note:'5개를 읽어 20cm 이하면 정상 수를 올리고 집게를 닫으세요. 초과하면 불량 수를 올리고 집게를 여세요. 검사가 끝났을 때 정상 수가 3 이상이면 보관 자세로, 3 미만이면 베이스 150°로 돌려 재검사 신호를 보내세요.',
    cases:[
      scenario([11,20,30,12,40],['닫기','닫기','열기','닫기','열기'],[0,3,2],true),
      scenario([40,20,32,50,11],['열기','닫기','열기','열기','닫기',150],[0,2,3])
    ],required:['read','branch','set','add','repeat','variable-condition']}
];

export function createCaseState(test) {
  return { test, cursor:0, distance:test.input[0], counts:[0,0,0], output:[], used:new Set(), parked:false, parkedAt:-1 };
}

export function processAdvanced(state, command) {
  const {kind} = command;
  state.used.add(kind);
  if (command.repeats?.some(loop=>loop.count>1)) state.used.add('repeat');
  switch (kind) {
    case 'read':
      if (state.cursor >= state.test.input.length) throw new Error('준비된 부품을 모두 읽었습니다. 반복 횟수를 확인하세요.');
      state.distance = state.test.input[state.cursor++];
      break;
    case 'branch': {
      if (command.source !== 'distance') state.used.add('variable-condition');
      const value = command.source === 'distance' ? state.distance : state.counts[Number(command.source)];
      const pass = command.op === 'le' ? value <= command.value : command.op === 'ge' ? value >= command.value : value === command.value;
      return pass ? command.yes : command.no;
    }
    case 'set': state.counts[command.variable] = command.value; break;
    case 'add': state.counts[command.variable] += command.value; break;
    case 'servo': if (command.pin === 6) state.output.push(command.angle); break;
    case 'gripper': state.output.push(command.action === 'CLOSE' ? '닫기' : '열기'); break;
    case 'storage': state.parked = true; state.parkedAt = state.output.length; break;
  }
}

export function caseFeedback(mission,state) {
  const {test,used,counts,output,cursor,parked,parkedAt}=state;
  if (mission.required.includes('read') && cursor !== test.input.length) return '모든 부품을 한 개씩 읽어 주세요.';
  if (JSON.stringify(output) !== JSON.stringify(test.expected)) return '동작 기록 ' + (output.join(' → ') || '없음') + ' · 목표 ' + test.expected.join(' → ');
  if (test.counts && test.counts.some((value,i)=>counts[i]!==value)) return '처리 수·정상 수·불량 수를 확인하세요. 현재 ' + counts.join(' / ');
  if (parked !== test.parked || (parked && parkedAt !== output.length)) return '최종 보관 자세 조건을 확인하세요.';
  if (mission.required.some(kind=>!used.has(kind))) return '미션에 지정된 조건·변수·반복 블록을 실행 경로에 넣어 주세요.';
  return '';
}
