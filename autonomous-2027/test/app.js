'use strict';
const el=id=>document.getElementById(id);
const ops={forever:'계속 반복',end:'프로그램 종료',emergency:'비상정지',track:'검은선 따라가기',park:'정렬 후 후진 주차',forward:'전진',back:'후진',left:'좌회전',right:'우회전',motors:'좌우 모터',speed:'속도 설정',wait:'대기',stop:'정지',repeat:'반복',if:'조건'};
const checks={elapsed:'실행 시간 이상(초)',front:'앞 거리 이하(cm)',rear:'뒤 거리 이하(cm)',left:'왼쪽 검정',center:'가운데 검정',right:'오른쪽 검정',all:'세 센서 검정',red:'빨간불',yellow:'노란불',green:'초록불'};
for(const [op,name] of Object.entries(ops))Blockly.Blocks[op]={init(){
 const row=this.appendDummyInput().appendField(name), num=(val,min,max,step)=>new Blockly.FieldNumber(val,min,max,step);
 if(op==='if'){row.appendField(new Blockly.FieldDropdown(Object.entries(checks).map(([k,v])=>[v,k])),'test').appendField(num(20,0,300,1),'n');this.appendStatementInput('body').appendField('맞으면');this.appendStatementInput('alt').appendField('아니면');}
 else if(op==='forever'){this.appendStatementInput('body');}
 else if(op==='end'||op==='emergency'){}
 else if(op==='repeat'){row.appendField(num(3,1,150,1),'n').appendField('회');this.appendStatementInput('body');}
 else if(op==='speed'){row.appendField(num(50,0,100,1),'n').appendField('%');}
 else{if(op==='motors')row.appendField(num(40,-100,100,1),'l').appendField(num(40,-100,100,1),'r');row.appendField(num(1,.1,30,.1),'n').appendField('초');}
 this.setPreviousStatement(true);this.setNextStatement(true);this.setColour(['if','repeat','forever'].includes(op)?205:op==='stop'?0:158);
 this.setTooltip(op==='if'?'거리 조건은 옆의 수치를 사용합니다.':name);
}};
const ws=Blockly.inject('blocks',{toolbox:{kind:'flyoutToolbox',contents:Object.keys(ops).map(type=>({kind:'block',type}))},media:'media/',sounds:false,trashcan:true,scrollbars:true,zoom:{controls:true,startScale:.83}});
new ResizeObserver(()=>Blockly.svgResize(ws)).observe(el('blocks'));
let m=1,w=world(m),runner=null,state=null,timer=null,socket=null,identity='',confirmed=false,arming=false,live=null,seen=0,retry=null,desired='',armedAt=0;
const real=()=>el('mode').selectedIndex===1;
function status(t){el('status').textContent=t;}
function build(nodes){
 ws.clear();
 function chain(list,conn){
  for(const node of list){const block=ws.newBlock(node.op);
   for(const key of ['n','l','r','test'])if(node[key]!==undefined&&block.getField(key))block.setFieldValue(String(node[key]),key);
   block.initSvg();block.render();if(conn)conn.connect(block.previousConnection);else block.moveBy(18,18);
   for(const k of ['body','alt'])if(node[k])chain(node[k],block.getInput(k).connection);
   conn=block.nextConnection;
  }
 }
 chain(nodes,null);if(ws.scrollCenter)ws.scrollCenter();
}
function read(block){
 const out=[];while(block){const node={op:block.type};for(const k of ['n','l','r','test'])if(block.getField(k))node[k]=k==='test'?block.getFieldValue(k):Number(block.getFieldValue(k));
 for(const k of ['body','alt'])if(block.getInput(k))node[k]=read(block.getInputTargetBlock(k));out.push(node);block=block.getNextBlock();}
 return out;
}
function draw(){
 const ctx=el('map').getContext('2d');ctx.setTransform(3,0,0,3,0,0);ctx.fillStyle='#e2eeeb';ctx.fillRect(0,0,240,160);
 ctx.fillStyle='#fff';ctx.fillRect(0,52,240,56);
 paintCourse(ctx,m);
 if([11,12,13,14,20].includes(m)){ctx.strokeStyle='#253937';ctx.lineWidth=3.6;ctx.beginPath();for(let x=0;x<=240;x++)ctx.lineTo(x,lane(w,x));ctx.stroke();}
 if(m===13||m===14){ctx.fillStyle='#253937';ctx.fillRect(96,m===14?40:70,6,m===14?80:20);}
 if(m===19){ctx.strokeStyle='#18765e';ctx.strokeRect(17,69,37,22);}
 for(const o of obstacles(w)){ctx.fillStyle='#cb713d';ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,7);ctx.fill();}
 let s=sense(w);if(s.signal){ctx.fillStyle=['','#c42742','#e6ac22','#158457'][s.signal];ctx.beginPath();ctx.arc(80,57,4,0,7);ctx.fill();}
 ctx.strokeStyle='#2b9989';ctx.lineWidth=.9;ctx.beginPath();for(const [x,y] of w.path)ctx.lineTo(x,y);ctx.stroke();
 ctx.strokeStyle='#43948f';ctx.lineWidth=.6;ctx.setLineDash([2,2]);ctx.beginPath();
 for(const [angle,range] of [[w.a,s.front],[w.a+Math.PI,s.rear]]){ctx.moveTo(w.x,w.y);ctx.lineTo(w.x+Math.cos(angle)*(5+range),w.y+Math.sin(angle)*(5+range));}ctx.stroke();ctx.setLineDash([]);
 ctx.save();ctx.translate(w.x,w.y);ctx.rotate(w.a);ctx.fillStyle='#124a51';ctx.fillRect(-5,-4,10,8);ctx.fillStyle='#f4da70';ctx.fillRect(3,-3,2,6);ctx.restore();
 el('map').hidden=real();s=real()?live:s;
 el('tele').textContent=s?'앞 '+s.front+' cm · 뒤 '+s.rear+' cm · 라인 '+s.line.toString(2).padStart(3,'0')+' · '+['신호 없음','빨강','노랑','초록'][s.signal]+' · 모터 좌/우 '+(real()?[s.l,s.r]:(w.motors||[0,0])).join('/')+'% · '+(real()?(confirmed?'무선 연결':'연결 대기'):'시뮬레이션'):'차량 센서 수신 대기';
}
let paused=false;
function halt(msg){
 paused=false;el('pause').textContent='일시정지';
 if(socket?.readyState===1)socket.send('STOP');clearInterval(timer);timer=null;runner=null;arming=false;if(msg)status(msg);
}
function disconnect(){desired='';clearTimeout(retry);halt();if(socket){socket.onclose=null;socket.close();socket=null;}identity='';confirmed=false;live=null;}
function link(){
 clearTimeout(retry);if(!desired||!real()||document.hidden)return;
 if(window.CarTablet&&!CarTablet.useWifi()){status('차량 Wi-Fi 연결 대기');retry=setTimeout(link,1600);return;}
 if(location.protocol==='https:'&&!window.CarTablet){status('차량 Wi-Fi에 접속한 뒤 Safari에서 http://192.168.4.1 을 여세요.');return;}
 const sock=new WebSocket('ws://192.168.4.1:81');socket=sock;confirmed=false;live=null;
 const handshake=setTimeout(()=>{if(socket===sock&&!confirmed)sock.close();},3000);
 sock.onmessage=e=>{
  if(socket!==sock)return;const p=e.data.split(' ');
  if(p[0]==='CL1'){if(p[1]!==desired){disconnect();status('차량 번호가 다릅니다. Wi-Fi를 확인하세요.');return;}
   identity=p[1];confirmed=true;clearTimeout(handshake);status('차량 연결됨 · 실행 대기');return;}
  if(!confirmed)return;
  if(p[0]==='ARMED'&&arming){arming=false;armedAt=performance.now();startTicks();return;}
  if(p[0]==='S'&&p.length===8){const a=p.slice(1).map(Number);if(!a.every(Number.isFinite))return;
   live={front:a[0],rear:a[1],line:a[2],signal:a[3],l:a[4],r:a[5]};seen=performance.now();
   if(timer&&!a[6]&&seen-armedAt>300)halt('차량 보호 정지 · 다시 실행하세요.');draw();}
 };
 sock.onerror=()=>status('차량 Wi-Fi를 확인하세요.');
 sock.onclose=()=>{clearTimeout(handshake);if(socket!==sock)return;socket=null;confirmed=false;live=null;halt('연결 끊김 · 정지');draw();if(desired)retry=setTimeout(link,1600);};
}
function startTicks(){
 let ticks=0;timer=setInterval(()=>{
  try{if(++ticks>1800)throw Error('3분 실행 한도');
  if(real()&&(!confirmed||performance.now()-seen>420))throw Error('센서 응답 지연');
  state.sensor=real()?{...live,elapsed:(performance.now()-armedAt)/1000}:sense(w);const result=runner.next();
  if(result.done){const ok=!real()&&passed(w);halt(real()?'실차 실행 종료 · 교사가 결과를 확인하세요.':ok?'미션 성공':'미션 종료 · 목표를 다시 확인하세요.');
   if(ok){localStorage.setItem('pass'+m,'1');labels();}return;}
  if(real())socket.send(result.value.command||'D '+result.value.join(' '));else{advance(w,result.value);draw();if(w.hit)halt('충돌 · 블록을 수정하세요.');}
  }catch(err){halt(err.message);}
 },100);
}
function labels(){for(let i=0;i<20;i++)el('mission').options[i].text=(localStorage.getItem('pass'+(i+1))?'✓ ':'')+(i+1)+'. '+names[i];}
names.forEach(()=>el('mission').add(new Option()));labels();
function selectMission(){halt();m=el('mission').selectedIndex+1;w=world(m);el('goal').textContent=descriptions[m-1];build([]);draw();status('블록을 연결한 뒤 실행하세요.');}
el('mission').onchange=selectMission;el('sample').onclick=()=>{halt();build([{op:'forward',n:1}]);status('전진 시간을 바꾸거나 블록을 이어 보세요.');;};
el('save').onclick=()=>{try{localStorage.setItem('carProgram'+m,JSON.stringify(Blockly.serialization.workspaces.save(ws)));status('이 태블릿에 저장했습니다.');}catch(e){status(e.message);}};
el('load').onclick=()=>{halt();const data=localStorage.getItem('carProgram'+m);if(data){Blockly.serialization.workspaces.load(JSON.parse(data),ws);status('저장한 블록을 불러왔습니다.');}else status('저장된 프로그램이 없습니다.');};
el('run').onclick=()=>{if(paused){paused=false;el('pause').textContent='일시정지';startTicks();status('실행 중');return;}if(timer||arming)return;const top=ws.getTopBlocks(true);if(top.length!==1){status('시작할 블록 묶음을 하나로 연결하세요.');return;}
 state={speed:50,budget:10000};runner=program(read(top[0]),state);
 if(real()){if(!confirmed||!live||performance.now()-seen>420){halt('먼저 차량 연결과 센서 수신을 확인하세요.');return;}
 arming=true;socket.send('ARM '+identity);setTimeout(()=>{if(arming)halt('실행 승인 시간 초과');},800);}
 else{w=world(m);startTicks();}status('실행 중');};
el('pause').onclick=()=>{
 if(real()){halt('실차 정지 · 다시 실행하면 처음부터 시작합니다.');return;}
 if(paused){el('run').click();return;}
 if(timer){clearInterval(timer);timer=null;paused=true;el('pause').textContent='계속 실행';status('일시정지');}
};
el('finish').onclick=()=>halt('정지 · 다시 실행할 수 있습니다.');
el('reset').onclick=()=>{halt();w=world(m);draw();status('출발 위치로 돌아왔습니다.');};
el('stop').onclick=()=>halt('비상 정지 · 실행 버튼으로 다시 시작하세요.');
el('mode').onchange=()=>{disconnect();el('vehicle').hidden=!real();draw();status(real()?'차량 Wi-Fi와 번호를 선택하세요.':'시뮬레이션 대기');};
el('wifi').onclick=()=>{halt();if(window.CarTablet)CarTablet.wifi();else status('기기 Wi-Fi 설정에서 CubeCar를 선택하세요.');};
el('car').value=localStorage.getItem('carId')||'';
el('connect').onclick=()=>{disconnect();const id=el('car').value.trim().toUpperCase();if(!/^[0-9A-F]{12}$/.test(id)){status('SSID 끝의 12자리를 입력하세요.');return;}localStorage.setItem('carId',id);desired=id;link();};
el('cal').onclick=()=>{if(confirmed&&!timer&&!arming){socket.send('BLACK '+el('black').value);status('검은 바닥에서 라인 표시를 확인하세요.');}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt('화면 이탈 · 정지');else if(desired&&!socket)link();});
selectMission();
