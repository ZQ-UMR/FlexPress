<template>
 <view class="app-shell">
  <view class="topbar"><view class="brand"><view class="brand-mark">F</view><view><text class="brand-name">FlexPress</text><text class="brand-caption">柔性压力监测</text></view></view><view class="connection-pill" :class="{online:fresh&&source==='real',demo:source==='demo'}"><view class="status-dot"></view><text>{{source==='demo'?'演示模式':fresh?'实时接收':phase==='connected'?'等待数据':'未连接'}}</text></view></view>
  <view class="intro"><view><text class="eyebrow">WEARABLE SENSOR LAB · 第四组</text><text class="page-title">把每一次按压，<text class="accent">看得见。</text></text><text class="page-subtitle">蓝牙实时采集 · 电阻与按压响应曲线 · 标定压力 · 三维动态响应</text></view><button class="text-button" :disabled="joystick" @click="showSettings=!showSettings">{{joystick?'摇杆联调模式':showSettings?'收起设置':'标定与设置'}} ↗</button></view>
  <view v-if="source==='demo'" id="demo-banner" class="notice demo-notice"><text>演示数据</text><text>当前数值由程序生成，不是传感器实测。三维峰面仅表示单点响应。</text></view>
  <view v-if="joystick" id="joystick-banner" class="notice demo-notice"><text>摇杆联调</text><text>当前为VRx实测电压与位置比例，不是电阻或压力。推动一个轴观察曲线。</text></view>
  <view v-if="lastError" class="notice error-notice"><text>采集提示</text><text>{{lastError}}</text></view>
  <view class="metrics">
   <view class="metric-card"><text class="metric-label">{{joystick?"摇杆电压":"当前电阻"}}</text><view class="metric-number"><text id="resistance-value">{{fresh?(joystick?latest.voltage.toFixed(3):(latest.resistance/1000).toFixed(3)):'—'}}</text><text class="unit">{{joystick?"V":"kΩ"}}</text></view><text class="metric-foot">{{fresh?(joystick?'VRx → ADS1115 A0':source==='demo'?'演示样本 · 非蓝牙实测':'蓝牙有效采样 · 实测'):'等待有效数据'}}</text></view>
   <view class="metric-card"><text class="metric-label">{{joystick?"摇杆位置":"按压响应"}}</text><view class="metric-number"><text id="response-value">{{fresh?responseValue:'—'}}</text><text class="unit">%</text></view><text class="metric-foot">{{joystick?'中位通常约50%':'|ΔR| / R₀ · '+(baseline?'R₀ '+baseline.toFixed(1)+' Ω':'等待零点')}}</text></view>
   <view class="metric-card"><text class="metric-label">采样点</text><view class="metric-number"><text id="sample-count">{{sampleCount}}</text><text class="unit">个</text></view><text class="metric-foot">有效样本 · 本次采集</text></view>
   <view class="metric-card"><text class="metric-label">测试时长</text><view class="metric-number"><text id="session-duration">{{sessionDuration.toFixed(1)}}</text><text class="unit">s</text></view><text class="metric-foot">{{sampleCount?'首末有效样本间隔':'等待有效样本'}}</text></view>
  </view>
  <view class="session-strip"><text>接收频率 {{fresh?rate.toFixed(1):'—'}} Hz · {{frames}}帧</text><text v-if="!joystick">压力 {{fresh?pressureValue:'—'}} kPa · {{pressureHint}}</text><text v-else>摇杆联调 · 不换算电阻或压力</text></view>
  <view class="workspace">
   <view class="visual-column">
    <view class="view-toolbar"><view class="segmented"><button id="resistance-curve" :class="{selected:metric==='resistance'}" @click="selectMetric('resistance')">{{joystick?'电压曲线':'电阻曲线'}}</button><button v-if="!joystick" id="response-curve" :class="{selected:metric==='response'}" @click="selectMetric('response')">按压响应</button><button id="pressure-curve" :disabled="joystick" :class="{selected:metric==='pressure'}" @click="selectMetric('pressure')">压力曲线</button><button v-if="joystick" id="position-curve" :class="{selected:metric==='position'}" @click="selectMetric('position')">位置曲线</button></view><picker :range="['最近15秒','最近30秒','最近60秒']" @change="changeWindow"><view class="window-picker">{{windowSeconds}}s ▾</view></picker></view>
    <view v-if="showPressureGuide" id="pressure-guide" class="pressure-guide"><text>{{pressureGuideText}}</text><button @click="openCalibration">去设置标定</button></view>
    <ResponseVisual :payload="renderPayload" />
    <view id="live-chart-stats" class="live-chart-stats"><view><text>最小值</text><text>{{formatMetricStat(metricStats.min)}}</text></view><view><text>最大值</text><text>{{formatMetricStat(metricStats.max)}}</text></view><view><text>平均值</text><text>{{formatMetricStat(metricStats.mean)}}</text></view></view>
    <text class="metric-explanation">{{chartExplanation}}</text>
   </view>
   <view class="control-column">
    <view class="control-card"><view class="section-heading"><text class="section-number">01</text><text>设备连接</text></view><text class="connection-name">{{source==='demo'?'离线演示':phase==='connected'?deviceName:'连接你的传感器'}}</text><text class="helper">{{stateText}}</text>
     <button id="scan-button" class="primary-button" :disabled="busy||source==='demo'" @click="scan">{{phase==='scanning'?'正在搜索…':phase==='connecting'?'正在连接…':'搜索蓝牙设备'}}</button>
     <view class="button-pair"><button class="secondary-button" :disabled="!canReconnect||busy||source==='demo'" @click="reconnect">重新连接</button><button class="secondary-button" :disabled="phase!=='connected'&&phase!=='scanning'" @click="disconnect">断开连接</button></view>
     <view v-if="devices.length" class="device-list"><view v-for="device in devices" :key="device.deviceId" class="device-row" @click="connect(device)"><view><text>{{device.name}}</text><text class="device-id">{{device.deviceId}}</text></view><text class="device-connect">连接 →</text></view></view>
     <view class="divider"></view><view class="demo-row"><view><text class="small-title">先看看动态效果</text><text class="helper">不用连接硬件，也能预览界面。</text></view><button id="demo-button" class="demo-button" @click="source==='demo'?stopDemo():startDemo()">{{source==='demo'?'退出演示':'进入演示'}}</button></view>
     <view v-if="source==='demo'" class="demo-controls"><view class="demo-switch"><text>自动模拟按压</text><switch :checked="demoAuto" color="#e9b96d" @change="demoAuto=$event.detail.value" /></view><view v-if="!demoAuto"><text class="helper">手动按压力度 {{demoStrength}}%</text><slider id="demo-slider" :value="demoStrength" min="0" max="100" activeColor="#e9b96d" @changing="demoStrength=$event.detail.value" @change="demoStrength=$event.detail.value" /></view></view>
    </view>
    <view class="control-card"><view class="section-heading"><text class="section-number">02</text><text>实验记录</text><view v-if="recording" class="record-dot"></view></view><view class="record-count"><text id="record-count">{{recordCount}}</text><text>条记录</text></view><text v-if="recordCount" class="record-source">{{recordSource==='demo'?'演示记录 · 非实测':recordKind==='joystick'?'摇杆实测记录 · 非压力':'真实设备记录'}}</text><text class="helper">{{recording?'正在记录；切后台或断线时自动结束。':joystick?'保存电压、位置和接收时间；不换算压力。':'保存原始电阻、接收时间和标定后的压力。'}}</text>
     <button id="record-button" class="record-button" :class="{recording}" :disabled="!recording&&!fresh" @click="toggleRecording">{{recording?'■ 结束记录':'● 开始记录'}}</button>
     <view class="button-pair"><button id="export-csv" class="secondary-button" :disabled="!recordCount||recording" @click="exportRecord('csv')">导出CSV</button><button id="export-json" class="secondary-button" :disabled="!recordCount||recording" @click="exportRecord('json')">完整记录JSON</button></view>
     <view class="quality-line"><text>缺失帧 {{lost}}</text><text>异常 {{errors}}</text><text>重复 {{duplicates}}</text></view>
    </view>
    <view class="tip-card"><text class="small-title">关于三维峰面</text><text>{{joystick?"峰高表示摇杆偏离中位的程度；居中较低，两端较高。这是摇杆联调，不是压力测量。":"峰高由单点响应驱动；峰的位置和形状固定，不能判断受压位置。标定前只显示相对电阻变化。"}}</text></view>
   </view>
  </view>
  <view v-if="showSettings&&!joystick" id="settings-panel" class="settings-panel">
   <view class="settings-title"><text>标定与显示设置</text><text class="mini-tag">{{calibrated?calibrationPoints.length+'个标定点已启用':'尚未标定'}}</text></view>
   <view class="settings-grid"><view>
    <text class="small-title">设置基线与显示范围</text><text class="helper">R₀用于相对变化显示，不会修改传感器或电阻测量结果。</text><button class="secondary-button baseline-button" :disabled="!fresh||recording" @click="setBaseline">将当前电阻设为R₀</button><text class="helper">当前基线：{{baseline?baseline.toFixed(1)+' Ω':'尚未建立'}}</text>
    <view class="field-line"><text>峰高满量程电阻变化</text><input type="number" v-model="responseScale" :disabled="recording" /><text>%</text></view><view class="field-line"><text>峰高满量程压力</text><input type="number" v-model="pressureScale" :disabled="recording" /><text>kPa</text></view><text class="helper">这些参数只改变显示高度，不改变测量数据。</text>
   </view><view>
    <text class="small-title">输入真实标定表</text><text class="helper">已知压力 → 对应电阻。格式：[{"rOhm":100000,"pressureKPa":0},…]，至少2点。只在覆盖的阻值范围内插值，不外推。</text>
    <textarea id="calibration-editor" class="calibration-editor" v-model="calibrationText" :disabled="recording" maxlength="12000" />
    <view class="button-pair"><button id="apply-calibration" class="secondary-button" :disabled="recording" @click="applyCalibration">保存并启用标定</button><button class="secondary-button" :disabled="recording||!calibrated" @click="clearCalibration">清除标定</button></view>
    <view class="field-line"><text>当前已知压力</text><input placeholder="输入kPa" type="digit" v-model="knownPressure" :disabled="recording" /><text>kPa</text></view><button class="secondary-button" :disabled="source!=='real'||!fresh||recording" @click="collectCalibration">将当前稳定阻值加入标定表</button><text class="helper">演示模式不能采集标定点；正式标定需已知载荷及有效受压面积。</text>
   </view></view>
  </view>
  <view class="page-footer"><text>FlexPress · ESP32 + ADS1115</text><text>{{source==='demo'?'DEMO / 非实测':'采集时间采用手机接收时间'}}</text></view>
 </view>
</template>
<script>
import {markRaw} from 'vue';
import ResponseVisual from '../../components/ResponseVisual.vue';
import {MeasurementStore,validateCalibration,recordsCSV,summarizeRows} from '../../common/measurement.mjs';
import {BLEClient,bleSupported,describeBLEError} from '../../common/ble.mjs';
import {saveTextFile} from '../../common/export.mjs';
const confirm=content=>new Promise(resolve=>uni.showModal({title:'请确认',content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
export default {
 components:{ResponseVisual},
 data(){return {engine:null,ble:null,source:'idle',phase:'idle',stateText:'给ESP32供电，再搜索FP_01或FP_JOY_01。',measurementKind:'resistance',recordKind:'',deviceName:'ESP32',lastError:'',devices:[],latest:null,sampleCount:0,sessionDuration:0,metricStats:{count:0,duration:0,min:null,max:null,mean:null},now:Date.now(),rate:0,frames:0,lost:0,errors:0,duplicates:0,baseline:null,recording:false,recordCount:0,canReconnect:false,
  calibrationPoints:[],calibrationText:'[]',knownPressure:'',showSettings:false,responseScale:20,pressureScale:20,metric:'resistance',windowSeconds:15,recordSource:'',
  demoAuto:true,demoStrength:0,demoSeq:0,demoStarted:0,demoTimer:null,clockTimer:null,active:true,closed:false,fullReported:false,
  renderPayload:{active:true,points:[],amplitude:0,valid:false,metric:'resistance',windowSeconds:15,source:'idle',now:Date.now()}};},
 computed:{
  joystick(){return this.measurementKind==='joystick';},
  fresh(){return !!this.latest&&this.now-this.latest.time<2000&&(['connected','demo'].includes(this.phase));},
  busy(){return ['scanning','connecting'].includes(this.phase);},
  calibrated(){return this.calibrationPoints.length>=2;},
  responseValue(){if(!this.latest)return'—';if(this.joystick)return this.latest.position.toFixed(1);return Number.isFinite(this.latest.response)?(Math.abs(this.latest.response)*100).toFixed(2):'—';},
  pressureValue(){return Number.isFinite(this.latest?.pressure)?this.latest.pressure.toFixed(2):'—';},
  pressureReady(){return this.calibrated&&this.source==='real';},
  showPressureGuide(){return this.metric==='pressure'&&!this.joystick&&(!this.pressureReady||(this.fresh&&this.latest?.pressure===null));},
  pressureGuideText(){if(this.source==='demo')return'演示数据不换算真实压力；请连接FP_01并设置真实标定表。';if(!this.calibrated)return'压力曲线需要至少2个真实标定点；未标定时可先使用按压响应曲线。';if(this.source!=='real')return'请先连接真实蓝牙设备，压力仅对实测数据生效。';if(this.fresh&&this.latest?.pressure===null)return'当前电阻超出标定范围，压力保持为空，不进行外推。';return'等待真实设备的有效压力样本。';},
  metricUnit(){if(this.joystick)return this.metric==='position'?'%':'V';if(this.metric==='response')return'%';if(this.metric==='pressure')return'kPa';return'kΩ';},
  chartExplanation(){if(this.joystick)return'电压与位置来自摇杆实测帧；采样点和时长按手机接收时间统计。';if(this.metric==='response')return'按压响应 = |R−R₀| / R₀ × 100%，表示相对零点的变化幅度，不是压力（kPa）。';if(this.metric==='pressure')return'压力仅由真实标定表在标定范围内插值；没有有效标定或超出范围时不生成数值。';return'电阻、采样点和测试时长均来自有效采样；时长按首末样本的手机接收时间计算。';},
  pressureHint(){if(this.joystick)return'中位通常约50% · 不换算压力';if(this.source==='demo')return'演示模式不换算真实压力';if(!this.calibrated)return'尚未标定 · 当前只测电阻';if(this.latest?.pressure===null)return'超出标定范围';return'由实测标定表插值得到';}
 },
 onLoad(){
  this.engine=markRaw(new MeasurementStore());this.ble=markRaw(new BLEClient(event=>this.onBLE(event)));
  try{const calibration=uni.getStorageSync('fp:calibration');if(calibration?.length){this.calibrationPoints=validateCalibration(calibration);this.calibrationText=JSON.stringify(this.calibrationPoints,null,2);this.engine.setCalibration(this.calibrationPoints);}}catch{this.lastError='保存的标定表无效，请重新设置';}
  try{const saved=uni.getStorageSync('fp:lastRecord');if(saved?.rows?.length){this.engine.records=saved.rows;this.engine.recordMetadata=saved.metadata;}}catch{}
  this.clockTimer=setInterval(()=>this.refresh(),100);this.refresh();
 },
 onShow(){this.active=true;if(this.source==='demo'&&!this.demoTimer)this.runDemoTimer();this.refresh();},
 onHide(){this.active=false;if(this.recording)this.stopRecording();clearInterval(this.demoTimer);this.demoTimer=null;this.refresh();},
 onUnload(){this.closed=true;this.active=false;clearInterval(this.clockTimer);clearInterval(this.demoTimer);if(this.recording)this.stopRecording();this.ble?.dispose().catch(()=>{});},
 methods:{
  toast(message){uni.showToast({title:String(message).slice(0,70),icon:'none',duration:2500});},
  refresh(){
   if(!this.engine)return;const e=this.engine;this.now=Date.now();this.latest=e.latest?{...e.latest}:null;this.rate=e.rate();this.baseline=e.baseline;this.recording=e.recording;this.recordCount=e.records.length;this.recordSource=e.recordMetadata?.source||'';this.recordKind=e.recordMetadata?.kind||'resistance';this.measurementKind=e.kind;this.lost=e.lost;this.errors=e.errors;
   this.sampleCount=e.accepted;this.sessionDuration=e.startedAt===null?0:Math.max(0,e.lastSampleAt-e.startedAt)/1000;
   const visible=e.visible(this.windowSeconds,this.now),isJoystick=e.kind==='joystick';
   const metricValue=row=>isJoystick?(this.metric==='position'?row.position:row.voltage):this.metric==='response'?(Number.isFinite(row.response)?Math.abs(row.response)*100:null):this.metric==='pressure'?row.pressure:row.resistance===null?null:row.resistance/1000;
   this.metricStats=summarizeRows(visible,metricValue);
   if(e.full&&!this.fullReported){this.fullReported=true;this.persistRecord();this.toast('已达12000条，记录已自动结束，请导出');}
   const pressureMode=!isJoystick&&this.metric==='pressure',responseMode=!isJoystick&&this.metric==='response',usePressure=pressureMode&&Number.isFinite(this.latest?.pressure);
   const amplitude=this.latest?(isJoystick?Math.abs(this.latest.response):usePressure?(this.latest.pressure||0)/Math.max(.001,Number(this.pressureScale)||20):Math.abs(this.latest.response)/Math.max(.01,(Number(this.responseScale)||20)/100)):0;
   this.renderPayload={active:this.active,points:visible,amplitude,valid:this.fresh&&(!pressureMode||this.latest?.pressure!==null),metric:isJoystick?(this.metric==='position'?'position':'voltage'):pressureMode?'pressure':responseMode?'response':'resistance',windowSeconds:this.windowSeconds,source:this.source,now:this.now};
  },
  onBLE(event){
   if(this.closed)return;
   if(event.type==='devices'){this.devices=event.devices;return;}
   if(event.type==='state'){
    this.phase=event.phase;this.stateText=event.message;this.canReconnect=!!this.ble?.lastDevice;
    if(['disconnected','error'].includes(event.phase)){this.engine.latest=null;if(this.engine.recording)this.stopRecording();if(event.phase==='error')this.lastError=event.message;}
   }else if(this.source==='real'){
    if(event.type==='sample'){const kind=event.kind==='joystick'?'joystick':'resistance';if(this.engine.rows.length&&kind!==this.engine.kind){if(this.engine.recording)this.stopRecording();this.engine.begin('real');this.metric='resistance';}this.engine.add(event);this.frames++;this.lastError='';}
    if(event.type==='duplicate')this.duplicates++;
    if(event.type==='error'){this.engine.invalidate();this.lastError=event.message;}
   }
   this.refresh();
  },
  async scan(){
   if(this.busy)return;
   if(!bleSupported()){this.toast('电脑预览不能连接手机BLE，请先进入演示');return;}
   if(this.recording)this.stopRecording();this.phase='scanning';this.engine.begin('real');this.source='real';this.frames=0;this.duplicates=0;this.lastError='';
   try{await this.ble.scan();}catch(e){this.phase='error';this.stateText=describeBLEError(e);this.lastError=this.stateText;}this.refresh();
  },
  async connect(device){this.deviceName=device.name||'ESP32';if(this.phase==='connecting'||this.source==='demo')return;this.phase='connecting';this.lastError='';this.engine.begin('real');this.source='real';this.frames=0;this.duplicates=0;try{await this.ble.connect(device);}catch(e){if(this.source==='real'){this.phase='error';this.lastError=describeBLEError(e);}}this.refresh();},
  async reconnect(){if(this.ble.lastDevice)await this.connect(this.ble.lastDevice);},
  async disconnect(){await this.ble.stopScan();await this.ble.disconnect();this.refresh();},
  async startDemo(){
   if(this.phase==='connected'&&!await confirm('进入演示将断开真实设备，是否继续？'))return;
   if(this.recording)this.stopRecording();
   if(bleSupported()){await this.ble.stopScan();await this.ble.disconnect(false);}
   clearInterval(this.demoTimer);this.source='demo';this.phase='demo';this.stateText='离线演示，不会连接蓝牙或使用标定换算压力。';this.lastError='';this.metric='resistance';this.devices=[];this.frames=0;this.duplicates=0;this.demoSeq=0;this.demoStarted=Date.now();this.engine.begin('demo');this.engine.baseline=100000;this.runDemoTimer();this.refresh();
  },
  runDemoTimer(){
   if(!this.engine||this.demoTimer)return;
   const sample=()=>{const t=(Date.now()-this.demoStarted)/1000,amplitude=this.demoAuto?Math.pow(Math.sin(t*Math.PI/5),4):this.demoStrength/100;
    this.engine.add({seq:this.demoSeq++%65536,resistance:100000*(1-.32*amplitude),missing:0});this.frames++;};sample();this.demoTimer=setInterval(sample,50);
  },
  stopDemo(){if(this.recording)this.stopRecording();clearInterval(this.demoTimer);this.demoTimer=null;this.source='idle';this.phase='idle';this.frames=0;this.duplicates=0;this.stateText='演示已结束，可搜索真实设备。';this.engine.begin('idle');this.refresh();},
  selectMetric(value){this.metric=value;this.refresh();if(value==='pressure'&&this.showPressureGuide)this.toast(this.pressureGuideText);},
  formatMetricStat(value){if(!Number.isFinite(value))return'—';const digits=this.metric==='resistance'&&!this.joystick?3:this.metric==='position'?1:2;return value.toFixed(digits)+' '+this.metricUnit;},
  openCalibration(){this.showSettings=true;this.$nextTick(()=>uni.pageScrollTo({selector:'#settings-panel',duration:250}));},
  changeWindow(e){this.windowSeconds=[15,30,60][Number(e.detail.value)];this.refresh();},
  setBaseline(){try{this.engine.setBaseline(this.latest.resistance);this.refresh();this.toast('当前电阻已设为显示基线');}catch(e){this.toast(e.message);}},
  async toggleRecording(){
   if(this.recording){this.stopRecording();return;}
   if(this.engine.records.length&&!await confirm('开始新记录会替换上次保存的记录，请确认已经导出。'))return;
   try{this.engine.startRecording();this.fullReported=false;this.refresh();}catch(e){this.toast(e.message);}
  },
  persistRecord(){try{if(this.engine.recordMetadata)this.engine.recordMetadata={...this.engine.recordMetadata,endedAt:new Date().toISOString(),quality:{missingFrames:this.engine.lost,errorFrames:this.engine.errors,duplicates:this.duplicates}};uni.setStorageSync('fp:lastRecord',{rows:this.engine.records,metadata:this.engine.recordMetadata});}catch{this.toast('本地保存失败，请及时导出记录');}},
  stopRecording(){this.engine.stopRecording();this.persistRecord();this.refresh();},
  async exportRecord(type){
   if(this.recording||!this.engine.records.length)return;
   const demo=this.engine.recordMetadata?.source==='demo',stamp=new Date().toISOString().replace(/[:.]/g,'-');
   const joystickRecord=this.engine.recordMetadata?.kind==='joystick';const name=`FP_${demo?'DEMO':joystickRecord?'JOYSTICK':'REAL'}_${stamp}.${type}`;
   const content=type==='csv'?recordsCSV(this.engine.records):JSON.stringify({formatVersion:2,device:joystickRecord?'FP_JOY_01':'FP_01',sampleTime:'phone arrival time',metadata:this.engine.recordMetadata,records:this.engine.records},null,2);
   try{await saveTextFile(name,content,type==='csv'?'text/csv':'application/json');this.toast('已保存 '+name);}catch(e){this.toast(e.message||'保存失败');}
  },
  applyCalibration(){
   try{const points=validateCalibration(JSON.parse(this.calibrationText));this.engine.setCalibration(points);this.calibrationPoints=points;uni.setStorageSync('fp:calibration',points);this.calibrationText=JSON.stringify(points,null,2);if(this.source!=='demo')this.metric='pressure';this.refresh();this.toast('标定表已保存；仅对真实数据生效');}catch(e){this.toast(e.message||'标定表格式错误');}
  },
  async clearCalibration(){if(!await confirm('清除当前标定表，停用压力换算？'))return;this.calibrationPoints=[];this.calibrationText='[]';this.engine.setCalibration([]);uni.removeStorageSync('fp:calibration');this.metric='resistance';this.refresh();},
  collectCalibration(){
   if(this.joystick||this.source!=='real'||!this.fresh||this.recording)return;
   const p=Number(this.knownPressure);if(!String(this.knownPressure).trim()||!Number.isFinite(p)||p<0){this.toast('请输入已知压力，单位kPa');return;}
   const rows=this.engine.visible(1).filter(r=>r.segment===this.engine.segment);if(rows.length<5){this.toast('请保持载荷稳定至少一秒');return;}
   const r=rows.reduce((sum,v)=>sum+v.resistance,0)/rows.length;
   if((Math.max(...rows.map(v=>v.resistance))-Math.min(...rows.map(v=>v.resistance)))/r>.05){this.toast('当前阻值变化较大，请保持载荷稳定');return;}
   try{const points=JSON.parse(this.calibrationText);if(!Array.isArray(points))throw Error();points.push({rOhm:Number(r.toFixed(2)),pressureKPa:p});this.calibrationText=JSON.stringify(points,null,2);this.toast('已加入标定点；完成后点击保存启用');}catch{this.toast('请先修正标定表JSON格式');}
  }
 }
};
</script>
<style scoped>
.app-shell{max-width:1180px;margin:0 auto;padding:0 30px 30px;background:radial-gradient(ellipse at 15% 0,rgba(28,79,93,.16),transparent 55%);min-height:100vh}.topbar{display:flex;align-items:center;justify-content:space-between;padding:26px 0;border-bottom:1px solid #1d303c;padding-top:calc(24px + var(--status-bar-height,0px))}.brand{display:flex;align-items:center;gap:11px}.brand-mark{width:35px;height:35px;border:1px solid #7bddb8;border-radius:11px;color:#a5f3d7;font-size:24px;line-height:33px;text-align:center;font-weight:700;box-shadow:inset 0 0 18px #154c49}.brand-name{font-size:19px;font-weight:650;letter-spacing:.3px;display:block}.brand-caption{display:block;font-size:10px;letter-spacing:2px;color:#7896a5;margin-top:3px}.connection-pill{display:flex;align-items:center;gap:7px;color:#92a7b4;font-size:11px;border:1px solid #30414b;padding:8px 12px;border-radius:30px}.status-dot{width:6px;height:6px;background:#70838e;border-radius:50%}.online{color:#6ee6be;border-color:#2b6557}.online .status-dot{background:#6ee6be;box-shadow:0 0 10px #6ee6be}.demo{color:#e8bb78;border-color:#635037}.demo .status-dot{background:#e8bb78}.intro{display:flex;justify-content:space-between;gap:20px;align-items:center;padding:30px 0 24px}.eyebrow{display:block;font-size:10px;letter-spacing:1.9px;color:#728f9f;margin-bottom:10px}.page-title{display:block;font-size:30px;font-weight:600;line-height:1.6;letter-spacing:-.6px}.accent{color:#7ce7c7}.page-subtitle{display:block;color:#819ba9;font-size:12px;margin-top:5px}.text-button{padding:9px 0;font-size:12px;background:transparent;color:#9db5c3;white-space:nowrap}.notice{display:flex;gap:12px;font-size:11px;border-radius:10px;padding:12px 15px;line-height:1.6;margin-bottom:15px}.notice>text:first-child{font-weight:650;white-space:nowrap}.demo-notice{background:#30291d;color:#ddbd89;border:1px solid #54452d}.error-notice{background:#341e24;color:#f1b4b4;border:1px solid #60363e}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:12px}.metric-card{padding:19px 21px;background:linear-gradient(130deg,#112733,#0d1c27);border:1px solid #203440;border-radius:15px}.metric-label{display:block;font-size:11px;color:#8aa6b5}.metric-number{display:flex;align-items:baseline;gap:8px;font-size:30px;font-weight:500;font-variant-numeric:tabular-nums;margin:8px 0}.unit{font-size:12px;color:#7697a9;font-weight:400}.metric-foot{font-size:10px;color:#718f9f}.session-strip{display:flex;justify-content:space-between;gap:12px;color:#7795a5;font-size:10px;line-height:1.7;margin:0 2px 19px}.pressure-guide{display:flex;align-items:center;justify-content:space-between;gap:12px;background:#30291d;border:1px solid #58482e;color:#ddbd89;border-radius:10px;padding:11px 13px;margin-bottom:13px;font-size:11px;line-height:1.6}.pressure-guide button{flex-shrink:0;background:#51432d;color:#f0d2a3;border:1px solid #78623d;border-radius:7px;font-size:10px;padding:7px 10px}.live-chart-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:11px;margin-top:16px}.live-chart-stats>view{background:#0f222d;border:1px solid #243b48;border-radius:11px;padding:12px 15px;min-width:0}.live-chart-stats>view>text:first-child{display:block;color:#718f9f;font-size:10px;margin-bottom:6px}.live-chart-stats>view>text:last-child{display:block;color:#c5d8e1;font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}.metric-explanation{display:block;color:#6f8e9f;font-size:10px;line-height:1.7;margin:10px 3px 0}.workspace{display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:20px}.visual-column{min-width:0}.view-toolbar{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.segmented{display:flex;gap:3px;background:#0f202b;border:1px solid #243845;padding:3px;border-radius:9px}.segmented button{font-size:11px;color:#86a1b0;background:transparent;padding:7px 13px;border-radius:6px}.segmented .selected{background:#254b50;color:#a0ead3}.segmented button[disabled]{opacity:.35}.window-picker{font-size:11px;color:#91aab9;padding:8px 12px;border:1px solid #263d4a;border-radius:8px}.control-column{padding-top:0;display:flex;flex-direction:column;gap:15px}.control-card{background:#10232e;border:1px solid #243b48;border-radius:17px;padding:20px}.section-heading{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;margin-bottom:20px}.section-number{font-size:10px;color:#648494;font-weight:400}.connection-name{display:block;font-size:17px;margin-bottom:9px}.helper{display:block;color:#819cac;font-size:11px;line-height:1.7;margin:7px 0}.primary-button,.record-button{background:#83e8c6;color:#07392e;font-size:12px;font-weight:650;padding:13px 12px;border-radius:9px;margin-top:15px;transition:opacity .2s}.primary-button[disabled],.record-button[disabled]{background:#213b43;color:#668993}.button-pair{display:flex;gap:8px;margin-top:9px}.button-pair>button{flex:1;min-width:0}.secondary-button{font-size:11px;padding:11px 9px;border:1px solid #324b58;border-radius:8px;background:#142b37;color:#bdd0da}.secondary-button[disabled]{opacity:.4;color:#7c929f}.divider{height:1px;background:#29404c;margin:19px 0}.demo-row{display:flex;align-items:center;gap:10px;justify-content:space-between}.small-title{display:block;font-size:12px;font-weight:550;color:#c6d9e3}.demo-button{flex-shrink:0;padding:8px 10px;background:#363025;color:#e5bd81;border:1px solid #5b4b32;border-radius:7px;font-size:10px}.demo-controls{margin-top:12px}.demo-switch{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#c1af91}.demo-switch switch{transform:scale(.65);transform-origin:right center}.record-count{display:flex;align-items:baseline;gap:9px;margin-top:-5px}.record-count>text:first-child{font-size:33px;font-weight:450;letter-spacing:1px}.record-count>text:last-child{font-size:11px;color:#829aaa}.record-button{background:#1b4148;color:#a4ead8;border:1px solid #346166}.record-button.recording{color:#ffc0b5;background:#553431;border-color:#8c5b52}.record-dot{height:6px;width:6px;border-radius:50%;background:#ffa58f;margin-left:auto}.quality-line{display:flex;justify-content:space-between;font-size:9px;color:#6f8c9d;margin-top:16px}.tip-card{font-size:11px;color:#6e90a2;padding:6px 5px;line-height:1.8}.tip-card>text:last-child{display:block;margin-top:7px}.device-list{margin-top:12px}.device-row{padding:11px 0;display:flex;justify-content:space-between;gap:5px;border-bottom:1px solid #29404c;font-size:11px;cursor:pointer}.device-id{display:block;font-size:9px;color:#6e909f;margin-top:4px}.device-connect{color:#86dfc5;white-space:nowrap}.settings-panel{margin-top:25px;padding:24px;background:#10232e;border:1px solid #2c4756;border-radius:18px}.settings-title{display:flex;justify-content:space-between;font-size:17px;margin-bottom:22px}.mini-tag{font-size:10px;color:#a8cbbf;padding:4px 9px;background:#264139;border-radius:20px}.settings-grid{display:grid;grid-template-columns:1fr 1fr;gap:36px}.baseline-button{margin:15px 0;width:100%}.field-line{display:flex;align-items:center;gap:8px;margin:14px 0;font-size:11px;color:#a7bfcc}.field-line>text:first-child{flex:1}.field-line input{width:70px;padding:7px;border:1px solid #365361;background:#091a24;color:#e6f2f6;border-radius:5px;font-size:12px;height:32px}.calibration-editor{box-sizing:border-box;width:100%;height:140px;background:#081923;color:#b6dccd;border:1px solid #34505e;border-radius:8px;padding:10px;font-family:monospace;font-size:11px;line-height:1.5}.page-footer{display:flex;justify-content:space-between;color:#466777;font-size:9px;letter-spacing:.4px;padding:28px 0 5px}button{cursor:pointer}button[disabled]{cursor:default}
@media(max-width:760px){.app-shell{padding:0 16px 25px}.topbar{padding-bottom:18px}.intro{padding:22px 0 20px;align-items:flex-start;gap:7px}.eyebrow{font-size:8px;letter-spacing:1px}.page-title{font-size:23px;letter-spacing:-.5px}.page-subtitle{font-size:10px;line-height:1.7}.text-button{font-size:10px;padding-top:0}.metrics{grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:12px}.session-strip{flex-direction:column;gap:3px;margin-bottom:16px}.live-chart-stats{gap:7px}.live-chart-stats>view{padding:11px 9px}.live-chart-stats>view>text:last-child{font-size:11px}.pressure-guide{font-size:10px;padding:10px;gap:8px}.metric-card{padding:13px 11px;border-radius:11px}.metric-label{font-size:10px}.metric-number{font-size:24px;gap:4px;margin:9px 0}.unit{font-size:10px}.metric-foot{font-size:9px;line-height:1.5;display:block;min-height:26px}.workspace{grid-template-columns:1fr;gap:18px}.control-column{display:grid;grid-template-columns:1fr;gap:13px}.control-card{padding:18px}.settings-grid{grid-template-columns:1fr;gap:25px}.settings-panel{padding:18px}.settings-title{font-size:15px;gap:8px}.notice{font-size:10px;padding:10px;gap:8px}.page-footer{gap:10px;line-height:1.7}.brand-name{font-size:18px}.brand-caption{font-size:9px}.connection-pill{font-size:10px;padding:7px 9px}.section-heading{margin-bottom:15px}.tip-card{padding:3px 5px}}
.record-source{display:block;color:#d3b680;font-size:10px;margin:8px 0}.secondary-button[disabled]{background:#162b36!important;color:#8299a6!important}
.text-button[disabled]{background:transparent!important;color:#819ba9!important}
@media(max-width:760px){.metric-card:first-child .metric-number{font-size:19px;min-height:29px;align-items:center}.metric-card:first-child .metric-number .unit{font-size:9px;letter-spacing:-.3px}}
@media(max-width:370px){.app-shell{padding-left:12px;padding-right:12px}.metric-number{font-size:21px}.intro{display:block}.text-button{margin-top:10px;text-align:left}.unit{font-size:9px}.metric-card:first-child .metric-number{font-size:16px}}
</style>
