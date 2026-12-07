import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const bridge = fs.readFileSync(new URL('../dist/native-serial.js', import.meta.url), 'utf8');
function load(mode, device) {
  const navigator = {};
  vm.runInNewContext(bridge, {window:{TabletDevice:device}, navigator, location:{search:'?mode='+mode},URLSearchParams,TextDecoder,TextEncoder,setTimeout});
  return navigator.serial;
}
test('simulation cannot open native USB',()=>assert.equal(load('sim',{}),undefined));
test('OTG permission retry, byte stream, disconnect and reopen',async()=>{
  let state='denied',opened=0,closed=0;
  const sent=[];
  const device={request(){opened++;},state:()=>state,read:()=>'U,18\n',send:line=>{sent.push(line);return true;},close(){closed++;}};
  const serial=load('usb',device);
  await assert.rejects(serial.requestPort(),/denied/);
  state='ready';
  const port=await serial.requestPort();
  await port.open();
  const reader=port.readable.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value),'U,18\n');
  await port.writable.getWriter().write(new TextEncoder().encode('P\n'));
  await reader.cancel();
  assert.equal((await reader.read()).done,true);
  await port.close();
  await (await serial.requestPort()).close();
  assert.deepEqual(sent,['P\n']);assert.equal(opened,3);assert.equal(closed,3);
});
