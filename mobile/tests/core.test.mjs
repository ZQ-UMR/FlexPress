import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameParser} from '../common/protocol.mjs';
import {MeasurementStore,validateCalibration,interpolatePressure,recordsCSV,summarizeRows} from '../common/measurement.mjs';
const bytes=s=>new TextEncoder().encode(s);
test('协议：分包、粘包、CRLF、WAIT和65535回绕',()=>{
 const p=new FrameParser();assert.deepEqual(p.push(bytes('WAIT\nR,655')),[]);
 const events=p.push(bytes('35,100000\r\nR,0,99900\n'));
 assert.equal(events.length,2);assert.equal(events[0].resistance,100000);assert.equal(events[1].seq,0);assert.equal(events[1].missing,0);
});
test('协议：重复帧不当作新采样，丢帧可计算',()=>{
 const p=new FrameParser();p.push(bytes('R,10,100000\n'));
 assert.equal(p.push(bytes('R,10,100000\n'))[0].type,'duplicate');
 assert.equal(p.push(bytes('R,13,100000\n'))[0].missing,2);
 assert.equal(p.push(bytes('R,12,100000\n'))[0].code,'ORDER');
});
test('协议：设备错误、错误二进制假设及非法数值不会变成压力',()=>{
 const p=new FrameParser();assert.equal(p.push(bytes('ERR,SUPPLY\n'))[0].code,'SUPPLY');
 for(const line of ['R,65536,10\n','R,1,NaN\n','R,1,-1\n','R,1,10000001\n','hello\n'])assert.equal(p.push(bytes(line))[0].type,'error');
});
test('协议：超长帧丢到换行后恢复',()=>{
 const p=new FrameParser();assert.equal(p.push(bytes('x'.repeat(200)))[0].type,'error');
 assert.equal(p.push(bytes('\nR,1,100000\n'))[0].resistance,100000);
});
const decreasing=[{rOhm:100000,pressureKPa:0},{rOhm:80000,pressureKPa:10},{rOhm:60000,pressureKPa:30}];
test('标定：升序排序、下降阻值关系、分段插值和边界',()=>{
 const p=validateCalibration(decreasing);assert.equal(interpolatePressure(90000,p),5);assert.equal(interpolatePressure(70000,p),20);assert.equal(interpolatePressure(100000,p),0);
 assert.equal(interpolatePressure(110000,p),null);assert.equal(interpolatePressure(50000,p),null);
});
test('标定：不允许空值、字符串、负值、重复或非单调点',()=>{
 for(const points of [[],[{rOhm:1,pressureKPa:0}], [{rOhm:1,pressureKPa:null},{rOhm:2,pressureKPa:1}], [{rOhm:'1',pressureKPa:0},{rOhm:2,pressureKPa:1}], [{rOhm:-1,pressureKPa:0},{rOhm:2,pressureKPa:1}], [{rOhm:1,pressureKPa:0},{rOhm:1,pressureKPa:1}], [{rOhm:1,pressureKPa:0},{rOhm:2,pressureKPa:2},{rOhm:3,pressureKPa:1}]])assert.throws(()=>validateCalibration(points));
});
test('计量：没有标定时只给电阻；演示数据永不换算真实压力',()=>{
 const s=new MeasurementStore();s.begin('real');assert.equal(s.add({seq:0,resistance:90000},0).pressure,null);
 s.setCalibration(decreasing);assert.equal(s.add({seq:1,resistance:90000},50).pressure,5);
 s.begin('demo');assert.equal(s.add({seq:2,resistance:90000},100).pressure,null);
 assert.equal(s.latest.status,'DEMO');
});
test('记录：20Hz时间、错误处断开、基线与原始电阻均保留',()=>{
 const s=new MeasurementStore();s.begin('real');s.add({seq:0,resistance:100000},1000);s.startRecording();
 for(let i=1;i<=300;i++)s.add({seq:i,resistance:99000},1000+50*i);
 assert.equal(s.rate(),20);assert.equal(s.records.length,300);assert.equal(s.records[0].response,-.01);assert.equal(s.records[0].resistance,99000);
 const previous=s.segment;s.invalidate();assert.equal(s.latest,null);s.add({seq:302,resistance:98000,missing:1},16100);assert.ok(s.latest.segment>previous);assert.equal(s.lost,1);
 const csv=recordsCSV(s.records);assert.ok(csv.includes(',real,99000.00,-0.010000,,OK,'));
});
test('记录：容量有界，到上限自动停止而不覆盖旧记录',()=>{
 const s=new MeasurementStore();s.begin('demo');s.add({seq:0,resistance:100000},0);s.startRecording();
 for(let i=1;i<=12010;i++)s.add({seq:i,resistance:100000},i*50);
 assert.equal(s.rows.length,1200);assert.equal(s.records.length,12000);assert.equal(s.recording,false);assert.equal(s.full,true);assert.equal(s.records[0].seq,1);
});
test('实时统计：采样点、测试时长和电阻统计来自有效样本',()=>{
 const s=new MeasurementStore();s.begin('real');
 s.add({seq:0,resistance:100000},1000);s.add({seq:1,resistance:90000},2000);s.add({seq:2,resistance:80000},3000);
 const summary=summarizeRows(s.rows);
 assert.equal(s.accepted,3);assert.equal((s.lastSampleAt-s.startedAt)/1000,2);
 assert.deepEqual([summary.count,summary.duration,summary.min,summary.max,summary.mean],[3,2,80000,100000,90000]);
 const response=summarizeRows(s.rows,row=>Math.abs(row.response)*100);
 assert.deepEqual([response.min,response.max,response.mean],[0,20,10]);
});
test('实时统计：无有效数值时保持为空，不制造零值或压力',()=>{
 const empty=summarizeRows([]);assert.deepEqual(empty,{count:0,duration:0,min:null,max:null,mean:null});
 const pressure=summarizeRows([{time:1,resistance:100000,pressure:null}],row=>row.pressure);
 assert.equal(pressure.count,0);assert.equal(pressure.mean,null);
});
