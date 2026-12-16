const device=window.TabletDevice;
if(device && new URLSearchParams(location.search).get('mode')==='usb'){
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const serial={async requestPort(){
    device.close();
    await sleep(250);
    device.request();
    await sleep(100);
    for(let i=0;i<600;i++){
      const state=device.state();
      if(state==='ready')break;
      if(!['pending','idle'].includes(state)){device.close();throw Error(state);}
      if(i===599){device.close();throw Error('USB 권한 대기 시간 초과');}
      await sleep(100);
    }
    let active=true;
    return {async open(){},readable:{getReader:()=>({
      async read(){while(active){const data=device.read();if(data==='!')throw Error('USB 수신 중단');if(data)return {value:new TextEncoder().encode(data),done:false};await sleep(25);}return {done:true};},
      cancel(){active=false;},releaseLock(){}
    })},writable:{getWriter:()=>({async write(bytes){if(!device.send(new TextDecoder().decode(bytes)))throw Error('USB 전송 실패');},abort(){},releaseLock(){}})},
    async close(){active=false;device.close();}};
  }};
  Object.defineProperty(navigator,'serial',{value:serial,configurable:true});
}
