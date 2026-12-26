import test from 'node:test';
import assert from 'node:assert/strict';
import {BLEClient} from '../common/ble.mjs';
import {SERVICE_UUID,DATA_UUID} from '../common/protocol.mjs';
function fakeAPI({badService=false}={}){
 const handlers={},calls=[];const api={handlers,calls};
 for(const [name,key] of [['BluetoothDeviceFound','found'],['BLEConnectionStateChange','state'],['BLECharacteristicValueChange','value']]){
  api['on'+name]=fn=>handlers[key]=fn;api['off'+name]=fn=>{if(handlers[key]===fn)delete handlers[key];};
 }
 for(const n of ['openBluetoothAdapter','startBluetoothDevicesDiscovery','stopBluetoothDevicesDiscovery','createBLEConnection','closeBLEConnection','closeBluetoothAdapter'])api[n]=o=>{calls.push(n);o.success({});};
 api.getBLEDeviceServices=o=>{calls.push('services');o.success({services:[{uuid:badService?'wrong':SERVICE_UUID.toUpperCase()}]});};
 api.getBLEDeviceCharacteristics=o=>{calls.push('characteristics');o.success({characteristics:[{uuid:DATA_UUID.toUpperCase(),properties:{notify:true}}]});};
 api.notifyBLECharacteristicValueChange=o=>{calls.push('notify');handlers.value({deviceId:o.deviceId,serviceId:SERVICE_UUID.toUpperCase(),characteristicId:DATA_UUID.toUpperCase(),value:new TextEncoder().encode('R,100,100000\n').buffer});o.success({});};
 return api;
}
test('BLE：先注册监听再订阅，大小写UUID不影响首帧接收',async()=>{
 const api=fakeAPI(),events=[];const c=new BLEClient(e=>events.push(e),{api,permission:async()=>{},supported:()=>true});
 await c.scan();api.handlers.found({devices:[{deviceId:'A',name:'FP_01'},{deviceId:'B',name:'other'}]});assert.equal(c.devices.size,1);
 await c.connect({deviceId:'A',name:'FP_01'});assert.ok(events.some(e=>e.type==='sample'&&e.resistance===100000));assert.equal(c.phase,'connected');
 const count=events.length;api.handlers.value({deviceId:'OTHER',serviceId:SERVICE_UUID,characteristicId:DATA_UUID,value:new TextEncoder().encode('R,101,90000\n').buffer});assert.equal(events.length,count);
 await c.dispose();assert.equal(Object.keys(api.handlers).length,0);
});
test('BLE：错误服务不会显示已连接，失败连接会关闭',async()=>{
 const api=fakeAPI({badService:true}),events=[];const c=new BLEClient(e=>events.push(e),{api,permission:async()=>{},supported:()=>true});
 await c.scan();await assert.rejects(c.connect({deviceId:'A'}),/服务不匹配/);assert.equal(c.phase,'error');assert.equal(c.link,'');assert.ok(api.calls.includes('closeBLEConnection'));await c.dispose();
});
test('BLE：断开与重连重置序号，不混入旧连接数据',async()=>{
 const api=fakeAPI(),events=[];const c=new BLEClient(e=>events.push(e),{api,permission:async()=>{},supported:()=>true});
 await c.scan();await c.connect({deviceId:'A'});api.handlers.state({deviceId:'A',connected:false});assert.equal(c.link,'');assert.equal(c.phase,'disconnected');
 await c.connect({deviceId:'A'});assert.equal(events.filter(e=>e.type==='sample').length,2);await c.dispose();
});
test('BLE：电脑预览不调用手机蓝牙接口或假装连接成功',async()=>{
 const api=fakeAPI();const c=new BLEClient(()=>{},{api,permission:async()=>{},supported:()=>false});await assert.rejects(c.scan(),/电脑浏览器/);assert.equal(api.calls.length,0);await c.dispose();
});
