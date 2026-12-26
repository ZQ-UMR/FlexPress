import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameParser} from '../common/protocol.mjs';
import {MeasurementStore,recordsCSV} from '../common/measurement.mjs';
import {BLEClient} from '../common/ble.mjs';
const bytes=s=>new TextEncoder().encode(s);

test('摇杆协议：分包、端点、回绕、非法位置与电压',()=>{
 const p=new FrameParser();assert.deepEqual(p.push(bytes('J,65535,16')),[]);
 const e=p.push(bytes('50,500\nJ,0,0,0\nJ,1,3300,1000\n'));
 assert.equal(e[0].kind,'joystick');assert.equal(e[0].voltage,1.65);assert.equal(e[0].position,50);assert.equal(e[1].missing,0);assert.equal(e[2].position,100);
 for(const line of ['J,2,1650,1001\n','J,2,5000,500\n','J,65536,1650,500\n','J,2,1650,-1\n'])assert.equal(p.push(bytes(line))[0].type,'error');
});
test('摇杆实测不生成电阻或压力，标定表不参与换算',()=>{
 const s=new MeasurementStore();s.setCalibration([{rOhm:1000,pressureKPa:0},{rOhm:2000,pressureKPa:10}]);s.begin('real');
 s.add({kind:'joystick',seq:0,voltage:1.65,position:50},1000);s.startRecording();
 s.add({kind:'joystick',seq:1,voltage:3.3,position:100},1050);
 assert.equal(s.latest.resistance,null);assert.equal(s.latest.pressure,null);assert.equal(s.latest.response,1);assert.equal(s.recordMetadata.kind,'joystick');assert.deepEqual(s.recordMetadata.calibration,[]);
 const columns=recordsCSV(s.records).trim().split(/\r?\n/)[1].split(',');
 assert.equal(columns[4],'');assert.equal(columns[5],'');assert.equal(columns[6],'');assert.equal(columns[9],'3.300');assert.equal(columns[10],'100.0');
});
test('摇杆断帧保留缺失数；恢复电阻模式继续原换算',()=>{
 const s=new MeasurementStore();s.begin('real');s.add({kind:'joystick',seq:0,voltage:0,position:0},1000);
 s.add({kind:'joystick',seq:3,voltage:1,position:30,missing:2},1150);assert.equal(s.lost,2);
 s.begin('real');s.add({seq:0,resistance:100000},2000);assert.equal(s.kind,'resistance');assert.equal(s.latest.resistance,100000);
});
test('发现FP_JOY_01时即使扫描未带服务UUID也列出设备',()=>{
 const c=new BLEClient(()=>{}, {api:{},supported:()=>false});
 c.found({devices:[{deviceId:'J',name:'FP_JOY_01'},{deviceId:'R',name:'FP_01'},{deviceId:'X',name:'other'}]});
 assert.equal(c.devices.size,2);assert.equal(c.devices.get('J').name,'FP_JOY_01');
});
