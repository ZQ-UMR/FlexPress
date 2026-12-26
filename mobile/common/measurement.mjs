export function validateCalibration(points){
 if(!Array.isArray(points)||points.length<2||points.length>50)throw Error('请提供2~50个标定点');
 if(points.some(p=>!p||typeof p.rOhm!=='number'||typeof p.pressureKPa!=='number'))throw Error('标定字段须为数字，不能留空');
 const s=points.map(p=>({rOhm:p.rOhm,pressureKPa:p.pressureKPa})).sort((a,b)=>a.rOhm-b.rOhm);
 if(s.some(p=>!Number.isFinite(p.rOhm)||p.rOhm<=0||!Number.isFinite(p.pressureKPa)||p.pressureKPa<0))throw Error('电阻须大于0，压力须为非负有限数');
 let direction=0;
 for(let i=1;i<s.length;i++){
  if(s[i].rOhm===s[i-1].rOhm)throw Error('标定点电阻不能重复');
  const d=Math.sign(s[i].pressureKPa-s[i-1].pressureKPa);
  if(!d||(direction&&d!==direction))throw Error('标定关系须单调，不能含重复压力值');
  direction=d;
 }
 return s;
}
export function interpolatePressure(r,points){
 if(!points||points.length<2||!Number.isFinite(r)||r<points[0].rOhm||r>points[points.length-1].rOhm)return null;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(r<=b.rOhm)return a.pressureKPa+(r-a.rOhm)/(b.rOhm-a.rOhm)*(b.pressureKPa-a.pressureKPa);}
 return null;
}
export class MeasurementStore {
 constructor(){this.kind='resistance';this.calibration=[];this.baseline=null;this.rows=[];this.records=[];this.recording=false;this.segment=0;this.latest=null;this.lost=0;this.errors=0;this.source='idle';this.full=false;this.accepted=0;this.startedAt=null;this.lastSampleAt=null;}
 begin(source){this.kind='resistance';this.source=source;this.segment++;this.rows=[];this.latest=null;this.baseline=null;this.lost=0;this.errors=0;this.accepted=0;this.startedAt=null;this.lastSampleAt=null;}
 invalidate(){this.segment++;this.errors++;this.latest=null;}
 setCalibration(points){this.calibration=points.length?validateCalibration(points):[];this.rows=[];this.latest=null;this.segment++;}
 setBaseline(v){if(!Number.isFinite(v)||v<=0)throw Error('没有可用基线');this.baseline=v;this.rows=[];this.segment++;}
 add(frame,now=Date.now()){
  if(this.startedAt===null)this.startedAt=now;
  this.lastSampleAt=now;this.accepted++;
  this.kind=frame.kind==='joystick'?'joystick':'resistance';
  if(this.kind==='joystick'){
   if(frame.missing){this.lost+=frame.missing;this.segment++;}
   const row={time:now,seq:frame.seq,kind:'joystick',resistance:null,voltage:frame.voltage,position:frame.position,response:(frame.position-50)/50,pressure:null,source:this.source,segment:this.segment,status:'JOYSTICK'};
   this.latest=row;this.rows.push(row);if(this.rows.length>1200)this.rows.splice(0,this.rows.length-1200);
   if(this.recording){this.records.push({...row});if(this.records.length>=12000){this.recording=false;this.full=true;}}
   return row;
  }
  if(this.baseline===null&&frame.resistance>0)this.baseline=frame.resistance;
  if(frame.missing){this.lost+=frame.missing;this.segment++;}
  const pressure=this.source==='real'?interpolatePressure(frame.resistance,this.calibration):null;
  const row={time:now,seq:frame.seq,resistance:frame.resistance,response:this.baseline?(frame.resistance-this.baseline)/this.baseline:0,pressure,source:this.source,segment:this.segment,status:this.source==='demo'?'DEMO':(this.calibration.length&&pressure===null?'OUTSIDE_CALIBRATION':'OK')};
  this.latest=row;this.rows.push(row);if(this.rows.length>1200)this.rows.splice(0,this.rows.length-1200);
  if(this.recording){this.records.push({...row});if(this.records.length>=12000){this.recording=false;this.full=true;}}
  return row;
 }
 rate(){const r=this.rows.filter(r=>r.time>=(this.latest?.time||0)-3000&&r.segment===this.segment);return r.length>1?(r.length-1)*1000/(r[r.length-1].time-r[0].time):0;}
 startRecording(){if(!this.latest)throw Error('请先接收数据');this.records=[];this.recording=true;this.full=false;this.recordMetadata={source:this.source,kind:this.kind,baselineOhm:this.kind==='joystick'?null:this.baseline,calibration:this.kind==='joystick'?[]:this.calibration.map(p=>({...p})),timeBasis:'phone arrival time',startedAt:new Date().toISOString()};}
 stopRecording(){this.recording=false;}
 visible(seconds,now=Date.now()){return this.rows.filter(r=>now-r.time<=seconds*1000);}
}
export function recordsCSV(rows){
 const cols=['timestamp_iso','received_ms','sequence','source','resistance_ohm','relative_change','pressure_kPa','status','segment','voltage_V','position_percent'];
 return '\uFEFF'+[cols.join(','),...rows.map(r=>[new Date(r.time).toISOString(),r.time,r.seq,r.source,r.resistance===null?'':r.resistance.toFixed(2),r.kind==='joystick'?'':r.response.toFixed(6),r.pressure===null?'':r.pressure.toFixed(4),r.status,r.segment,r.voltage?.toFixed(3)??'',r.position?.toFixed(1)??''].join(','))].join('\r\n');
}

// 汇总当前蓝牙样本；valueOf用于切换电阻、响应、压力或摇杆指标。
export function summarizeRows(rows,valueOf=row=>row.resistance){
 const values=[];let firstTime=null,lastTime=null;
 for(const row of rows||[]){
  const value=valueOf(row);
  if(value===null||value===undefined||!Number.isFinite(value))continue;
  values.push(value);
  if(Number.isFinite(row.time)){if(firstTime===null)firstTime=row.time;lastTime=row.time;}
 }
 if(!values.length)return {count:0,duration:0,min:null,max:null,mean:null};
 return {count:values.length,duration:firstTime===null?0:Math.max(0,lastTime-firstTime)/1000,min:Math.min(...values),max:Math.max(...values),mean:values.reduce((sum,value)=>sum+value,0)/values.length};
}

