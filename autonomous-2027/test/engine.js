// Distances are centimetres, angles radians and durations seconds.
const DT=.1, TRACK=12, MAX_SPEED=30;
const names=['자동차 전진','자동차 후진','좌회전 및 우회전','속도 조절','사각형 주행','지그재그 주행','장애물 앞 정지','장애물 거리별 감속','장애물 제거 후 출발','장애물 우회','직선 라인트레이싱','곡선 라인트레이싱','정지선 인식','교차로 주행','빨간불 정지','노란불 감속','초록불 출발','후진 장애물 감지','자동 후진 주차','종합 자율주행 챌린지'];
const descriptions=['출발선에서 동쪽으로 25cm 이상 이동하세요.','뒤쪽으로 15cm 이상 이동하세요.','왼쪽과 오른쪽으로 각각 45도 이상 돌고 원래 방향으로 돌아오세요.','두 단계 이상의 전진 속도로 25cm 이동하세요.','네 번 모퉁이를 돌고 출발점 8cm 이내로 돌아오세요.','좌우로 방향을 바꾸며 동쪽으로 30cm 이상 이동하세요.','블록 앞 12~22cm에서 멈추세요.','앞 블록이 40cm 안으로 들어오면 감속하고 20cm 안에서 멈추세요.','앞을 막은 블록이 3초 뒤 사라집니다. 그때까지 기다린 후 출발하세요.','정해진 쪽의 빈 우회로를 확인한 뒤 블록을 돌아 원래 도로로 복귀하세요.','세 센서로 검은 직선을 찾아 50cm 이상 따라가세요.','검은 굽은 길을 따라 50cm 이상 이동하세요.','세 센서가 모두 검정을 만나면 가로 띠에서 정지하세요.','첫 교차로를 직진으로 통과하여 65cm 이상 이동하세요.','3초간 빨간불에서 대기한 뒤 초록불에 15cm 이동하세요.','노란불 구간은 30% 이하로 서행하고 초록불에 속도를 높이세요.','신호가 초록으로 바뀔 때까지 기다렸다가 출발하세요.','후방 블록 12~22cm 앞에서 정지하세요.','주차 칸과 나란히 정렬된 출발점에서 후진해 뒤 벽 12~22cm 앞에 정차하세요.','빨간불 대기, 라인 추종, 전방 장애물 정지를 차례로 수행하세요.'];
function world(m){
 return {m,x:55,y:80,a:0,t:0,path:[[55,80]],len:0,turnL:0,turnR:0,speeds:new Set(),hit:false,
  redMove:false,yellowFast:false,yellowMoved:false,lineHits:0,lineSamples:0,cross:false,minY:80,maxY:80,slowNear:false};
}
function obstacles(w){
 const x=({7:115,8:125,9:81,10:91,18:18,19:12,20:124})[w.m];
 if(!x||(w.m===9&&w.t>=3))return [];
 return [{x,y:80,r:5}];
}
function lane(w,x){return w.m===12?80+6*Math.sin((x-55)/22):80}
function onLine(w,x,y){
 return Math.abs(y-lane(w,x))<1.8 || ([13,14].includes(w.m)&&Math.abs(x-99)<3 && Math.abs(y-80)<(w.m===14?40:10));
}
function ray(w,angle){
 let dx=Math.cos(angle),dy=Math.sin(angle),d=Math.min(dx>1e-6?(240-w.x)/dx:dx< -1e-6?-w.x/dx:1e5,dy>1e-6?(160-w.y)/dy:dy< -1e-6?-w.y/dy:1e5);
 for(const o of obstacles(w)){
  const ox=o.x-w.x,oy=o.y-w.y,along=ox*dx+oy*dy,perp=ox*dy-oy*dx;
  if(along>0&&Math.abs(perp)<=o.r)d=Math.min(d,along-Math.sqrt(o.r*o.r-perp*perp));
 }
 return Math.max(0,Math.floor(d-5));
}
function sense(w){
 let line=0;
 for(const offset of [-3,0,3]){
  let x=w.x+5*Math.cos(w.a)-offset*Math.sin(w.a), y=w.y+5*Math.sin(w.a)+offset*Math.cos(w.a);
  line=line*2+Number(onLine(w,x,y));
 }
 let signal=[15,16,17,20].includes(w.m)?(w.t<3?(w.m===16?2:1):3):0;
 return {elapsed:w.t,front:ray(w,w.a),rear:ray(w,w.a+Math.PI),line,signal};
}
function test(s,k,n){
 switch(k){case 'elapsed':return s.elapsed>=n;case 'front':case 'rear':return s[k]<0||s[k]<=n;
 case 'left':return !!(s.line&4);case 'center':return !!(s.line&2);case 'right':return !!(s.line&1);
 case 'all':return s.line===7;case 'red':return s.signal===1;case 'yellow':return s.signal===2;case 'green':return s.signal===3;default:throw Error('알 수 없는 조건');}
}
function* program(nodes,state={speed:50},depth=0){
 if(depth>16)throw Error('블록 중첩 한도');
 for(const b of nodes){
  if(state.ended)return;
  if(b.op==='end'||b.op==='emergency'){state.ended=true;if(b.op==='emergency')throw Error('비상 정지 블록');return;}
  if(b.op==='forever'){while(!state.ended){yield* program(b.body,state,depth+1);if(!state.ended)yield [0,0];}return;}
  if(--state.budget<0)throw Error('프로그램 연산 한도');
  if(b.op==='if'){yield* program(test(state.sensor,b.test,b.n)?b.body:b.alt,state,depth+1);continue;}
  if(b.op==='repeat'){for(let i=0;i<b.n;i++)yield* program(b.body,state,depth+1);continue;}
  if(b.op==='speed'){state.speed=b.n;continue;}
  if(b.op==='track'||b.op==='park'){
   for(let i=0;i<Math.max(1,Math.round(b.n/DT));i++){
    const s=state.sensor;let pair=[0,0];
    if(b.op==='park'){if(s.rear>20)pair=[-25,-25];}
    else if(s.line!==7 && s.line!==0)pair=(s.line&4)?[18,55]:(s.line&1)?[55,18]:[50,50];
    pair.command=b.op.toUpperCase();yield pair;
   }continue;
  }
  const v=state.speed,pair=({forward:[v,v],back:[-v,-v],left:[-v/2,v/2],right:[v/2,-v/2],wait:[0,0],stop:[0,0],motors:[b.l,b.r]})[b.op];
  if(!pair)throw Error('알 수 없는 블록');
  for(let i=0;i<Math.max(1,Math.round(b.n/DT));i++)yield pair.map(Math.round);
 }
}
function advance(w,cmd){
 const s=sense(w);let [l,r]=cmd;
 if(((l>0||r>0)&&s.front<12)||((l<0||r<0)&&s.rear<12))l=r=0;
 const v=(l+r)*MAX_SPEED/200, da=(l-r)*MAX_SPEED/100/TRACK*DT;
 w.x+=v*DT*Math.cos(w.a+da/2);w.y+=v*DT*Math.sin(w.a+da/2);w.a+=da;w.t=+(w.t+DT).toFixed(2);
 if(v||da){w.len+=Math.abs(v)*DT;w.turnL+=Math.max(0,-da);w.turnR+=Math.max(0,da);w.speeds.add(Math.abs(v));
 w.redMove||=s.signal===1||(w.m===9&&w.t<=3);w.yellowFast||=s.signal===2&&Math.abs(v)>9;
 w.yellowMoved||=s.signal===2&&v>0;w.slowNear||=s.front<=40&&s.front>19&&v>0&&v<9;
 w.lineSamples++;if(s.line)w.lineHits++;if(s.line===7)w.cross=true;}
 w.minY=Math.min(w.minY,w.y);w.maxY=Math.max(w.maxY,w.y);
 w.hit||=w.x<5||w.x>235||w.y<5||w.y>155||obstacles(w).some(o=>Math.hypot(w.x-o.x,w.y-o.y)<o.r+5);
 w.motors=[l,r];w.path.push([w.x,w.y]);
}
function passed(w){
 if(w.hit)return false;
 const d=w.x-55,s=sense(w),near=x=>x>=12&&x<=22,line=w.lineHits/Math.max(1,w.lineSamples)>.83;
 return [d>=25,d<=-15,w.turnL>.78&&w.turnR>.78&&Math.abs(w.a)<.25,d>=25&&w.speeds.size>=2,
 w.len>75&&Math.abs(w.a)>5.8&&Math.hypot(d,w.y-80)<8,w.turnL>.6&&w.turnR>.6&&d>=30&&w.maxY-w.minY>3,
 near(s.front)&&d>15,near(s.front)&&w.slowNear&&w.speeds.size>=2,!w.redMove&&d>=20,d>=53&&Math.abs(w.y-80)<12&&w.maxY-w.minY>15,
 line&&d>=50,line&&d>=50,s.line===7&&d>30,w.cross&&d>=65&&Math.abs(w.y-80)<6,!w.redMove&&d>=15,w.yellowMoved&&!w.yellowFast&&d>=30&&w.speeds.size>1,
 !w.redMove&&d>=15,near(s.rear)&&d< -4,near(s.rear)&&w.x>=22&&w.x<=48&&Math.abs(w.y-80)<4,!w.redMove&&line&&near(s.front)&&d>=30][w.m-1];
}
if(typeof module!=='undefined')module.exports={world,advance,sense,program,passed,names,descriptions};
